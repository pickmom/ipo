"""DART 공시에서 공모주 일정을 읽어 dart.json을 만든다.

OpenDART 인증키는 환경변수 DART_API_KEY로만 받는다. 파일이나 로그에 남기지 않는다.
원칙: 공시에 적힌 값만 쓴다. 못 찾거나 서로 맞지 않는 값은 비워 두고 notes에 이유를 남긴다.
직접 만든 일정(schedule.json)은 읽지도 고치지도 않는다. 합치는 일은 store.js가 한다.
"""
import datetime as dt
import functools
import html
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

API = 'https://opendart.fss.or.kr/api/'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dart.json')
PAST = os.path.join(ROOT, 'dart-past.json')  # 지난 일정. 한 번만 만들고 dart.json과 따로 둔다.
PAST_FROM, PAST_SHOW = '20230901', '2024-01-01'
SHARES = r'증권신고서\((?:지분증권|증권예탁증권)\)'  # 외국 회사는 주식 대신 증권예탁증권(DR)을 상장한다
LOOKBACK = 150  # 증권신고서 첫 제출부터 상장까지 넉넉히 다섯 달
RULES = 11  # 읽는 규칙을 바꾸면 올린다. 그러면 이미 읽은 공시도 다시 읽는다.
KST = dt.timezone(dt.timedelta(hours=9))

BROKERS = {
    '한국투자': '한국', '미래에셋': '미래', '엔에이치투자': 'NH', 'NH투자': 'NH', '케이비': 'KB', 'KB': 'KB', '삼성': '삼성',
    '신한': '신한', '대신': '대신', '하나': '하나', '키움': '키움', '신영': '신영', '비엔케이': 'BNK', 'BNK': 'BNK',
    '아이비케이': 'IBK', 'IBK': 'IBK', '유안타': '유안타', '디비': 'DB', 'DB': 'DB', '하이투자': 'iM', '아이엠': 'iM', 'iM': 'iM',
    '교보': '교보', '유진투자': '유진', '한화투자': '한화', '현대차': '현대차', '에스케이': 'SK', 'SK': 'SK', '메리츠': '메리츠',
    '엘에스': 'LS', 'LS': 'LS', '우리투자': '우리투자', '유화': '유화', '부국': '부국', '한양': '한양', '다올': '다올', '상상인': '상상인',
}


# 외국 증권사 서울지점은 일반 청약을 받지 않아 증권사 칸에 넣지 않는다
FOREIGN = r'유비에스|제이피모간|메릴린치|모간스탠리|골드만|씨티그룹|크레디트|홍콩상하이|맥쿼리|노무라|비엔피|씨엘에스에이|다이와|지점|영업소|리미티드'


class DartError(Exception):
    pass


def fetch(path, **params):
    """인증키가 주소에 들어가므로 오류를 그대로 내보내지 않고 종류만 알린다."""
    q = urllib.parse.urlencode({'crtfc_key': os.environ['DART_API_KEY'].strip(), **params})
    why = ''
    for wait in (0, 3, 10):
        time.sleep(wait or 0.15)
        try:
            with urllib.request.urlopen(API + path + '?' + q, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            why = f'HTTP {e.code}'
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            why = type(getattr(e, 'reason', e)).__name__
    raise DartError(f'{path} 접속 실패 ({why})')


def call(path, **params):
    j = json.loads(fetch(path, **params))
    if j.get('status') == '013':  # 조회된 자료 없음
        return {}
    if j.get('status') != '000':
        raise DartError(f"{path} 응답 {j.get('status')}: {j.get('message')}")
    return j


def filings(**params):
    out, page = [], 1
    while True:
        j = call('list.json', page_no=page, page_count=100, **params)
        out += j.get('list', [])
        if page >= int(j.get('total_page', 1)):
            return out
        page += 1


def to_text(raw):
    for enc in ('utf-8', 'cp949'):
        try:
            t = raw.decode(enc)
            break
        except UnicodeDecodeError:
            t = raw.decode(enc, 'replace')
    t = re.sub(r'(?i)</(td|th|tu|te)>', ' | ', t)
    t = html.unescape(re.sub(r'<[^>]+>', ' ', t))
    return re.sub(r'\s+', ' ', t)


def document(rcept_no):
    raw = fetch('document.xml', rcept_no=rcept_no)
    if not raw.startswith(b'PK'):
        m = re.search(rb'<status>(\d+)</status>', raw)
        code = m[1].decode() if m else '?'
        if code in ('013', '014'):
            return ''
        raise DartError(f'document.xml 응답 {code}')
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        text = ' '.join(to_text(z.read(n)) for n in sorted(z.namelist()))
    return text


def dates(s):
    """'2026년 12월 09일 ~ 10일', '2026.11.17 ~ 2026.11.18'처럼 앞부분이 생략된 날짜도 읽는다."""
    out, y, mo = [], None, None
    for m in re.finditer(r'(?:(20\d\d)\s*[년.\-/]\s*)?(?:(\d{1,2})\s*[월.\-/]\s*)?(\d{1,2})\s*(?:일|(?![\d년월.,]))', s or ''):
        y, mo = m[1] or y, m[2] or mo
        if not (y and mo):
            continue
        try:
            out.append(dt.date(int(y), int(mo), int(m[3])).isoformat())
        except ValueError:
            pass
    return out


def num(s):
    d = re.sub(r'[^\d]', '', str(s or ''))
    return int(d) if d else None


def broker(name):
    n = re.sub(r'주식회사|\(주\)|㈜|\s', '', name or '')
    for k, v in BROKERS.items():
        if n.startswith(k):
            return v
    return re.sub(r'(투자)?증권$', '', n)


def is_spac(name):
    return '기업인수목적' in name or '스팩' in name


def short_name(name):
    return re.sub(r'주식회사|\(주\)|㈜', '', name).replace('기업인수목적', '스팩').strip()


def band_of(text):
    """'희망공모가' 바로 뒤에 나오는 '낮은값 ~ 높은값' 가운데 가장 많이 적힌 짝."""
    c = Counter()
    for m in re.finditer(r'희망\s*공모\s*가', text):
        r = re.search(r'([\d,]{3,})\s*원?\s*[~∼～\-–]\s*([\d,]{3,})\s*원', text[m.end():m.end() + 160])
        if r and 100 <= num(r[1]) < num(r[2]) <= num(r[1]) * 3:
            c[(num(r[1]), num(r[2]))] += 1
    top = c.most_common(2)
    if not top or (len(top) > 1 and top[0][1] == top[1][1]):
        return None
    return top[0][0]


def is_ipo(text, strict=False):
    if strict and len(re.findall(r'구\s*주주|신주\s*인수권\s*증서', text)) > 20:  # 이미 상장한 회사의 주주배정 증자도 상장 이야기를 많이 적는다
        return False
    return '상장예비심사' in text and bool(re.search(r'신규\s*상장|기업공개', text))


def refund_of(text, pay):
    """'환불일(2026년 10월 7일)에 반환'처럼 날짜가 적혀 있으면 그 날짜, '납입일에 환불'이라고만 적혀 있으면 납입일."""
    found = set()
    for m in re.finditer(r'(?:환불|납입)\s*기?일[^가-힣\d]{0,4}(20\d\d\s*[년.\-/]\s*\d{1,2}\s*[월.\-/]\s*\d{1,2}\s*일?)\s*(?:\([월화수목금]\))?[^가-힣\d]{0,3}에\s*(?:반환|환불)', text):
        found.update(dates(m[1])[:1])
    for m in re.finditer(r'환불\s*기?일\s*\|((?:[^|가-힣]*20\d\d\s*[년.\-/][^|]{4,20}\|)+)', text):
        found.add(dates(m[1].split('|')[-2])[-1])  # 정정표는 '전 | 후' 순서라 마지막 칸
    last = (dt.date.fromisoformat(pay) + dt.timedelta(days=7)).isoformat()
    found = {x for x in found if pay <= x <= last}  # 정정 전의 옛 날짜는 버린다
    if found:
        return found.pop() if len(found) == 1 else ''
    return pay if re.search(r'납입\s*기?일[^.]{0,60}(?:환불|반환)|(?:환불|반환)[^.]{0,60}납입\s*기?일', text) else ''


def after_fix(text):
    """정정신고서의 '정정 후' 부분들. 표시가 없으면 전체."""
    parts = re.split(r'정정\s*(전|후)', text)
    return [parts[i + 1] for i in range(1, len(parts) - 1, 2) if parts[i] == '후'] or [text]


def period_of(text):
    """공모개요 표의 청약기일과 납입기일. 정정신고서에는 옛 값이 앞에 나오므로 마지막 표를 쓴다."""
    out = None
    for m in re.finditer(r'청약\s*기일\s*\|\s*납입\s*기일', text):
        cells = [dates(c) for c in text[m.end():m.end() + 260].split('|')]
        cells = [c for c in cells if c]
        if len(cells) >= 2 and 1 <= len(cells[0]) <= 2 and len(cells[1]) == 1:
            out = (cells[0][0], cells[0][-1], cells[1][0])
    return out


def final_price(text):
    """발행조건확정 신고서의 '정정 후' 공모개요 표에서 수량 x 가액 = 총액이 맞는 줄의 가액.
    같은 신고서의 '확정공모가액' 설명에도 같은 값이 있어야 한다."""
    found = set()
    for part in after_fix(text):
        for m in re.finditer(r'([\d,]+)\s*주?\s*\|\s*[\d,.]+\s*원?\s*\|\s*([\d,]+)\s*원?\s*\|\s*([\d,]+)\s*원?\s*\|\s*일반\s*공모', part):
            q, p, total = num(m[1]), num(m[2]), num(m[3])
            if q and p and q * p == total:
                found.add(p)
    if not found:  # 표 모양이 다르면 '1주당 확정공모가액을 8,000원으로 결정' 문장을 본다
        for m in re.finditer(r'확정\s*공모\s*가(?:액|격)?(?:을|를|은|는)?\s*([\d,]+)\s*원으로\s*(?:최종\s*)?(?:결정|확정)', text):
            found.add(num(m[1]))
    if len(found) > 1:  # 고치기 전 값도 섞였으면 '결정한 확정공모가액 10,000원'이라고 못 박은 값만 남긴다
        found = {p for p in found if re.search(rf'결정(?:한|된)\s*확정\s*공모\s*가액(?:인)?\s*{p:,}\s*원', text)}
    if len(found) != 1:
        return None
    p = found.pop()
    return p if re.search(rf'확정\s*(?:공모)?\s*가(?:액|격)?[^|]{{0,250}}?(?<![\d,]){p:,}\s*원', text) else None


def listing_of(text, pay):
    """증권발행실적보고서의 '증권 상장일'. 납입일 뒤 30일 안의 날짜 하나로 모일 때만 쓴다."""
    limit = (dt.date.fromisoformat(pay) + dt.timedelta(days=30)).isoformat() if pay else ''
    found = set()
    for m in re.finditer(r'상장\s*\(?\s*(?:예정)?\s*\)?\s*일|매매\s*개시\s*(?:예정)?\s*일', text):
        ds = dates(text[m.end():m.end() + 60])
        # 해를 한 해 앞으로 잘못 적은 보고서가 있다. 해만 고치면 납입일 뒤 30일 안에 들 때는 바로잡는다.
        for x in (ds[0], f'{int(ds[0][:4]) + 1}{ds[0][4:]}') if ds and pay else ():
            if pay < x <= limit:
                found.add(x)
                break
    return found.pop() if len(found) == 1 else ''


PERIOD = r'(?:(\d+)\s*년)?\s*(?:(\d+)\s*개월)?(?:(15)\s*일)?'


def unlocks_of(text):
    """'상장 후 시점별 유통가능 주식수' 표. 주식수와 비율이 끝까지 맞아떨어지고 마지막이 100%인 표만 쓴다.
    돌려주는 값은 [(상장 뒤 몇 개월, 누적 주식수, 누적 비율)]이고 0개월은 상장일, 0.5는 15일이다."""
    row = re.compile(r'상장\s*(?:(당?일|직후)|(?:일로부터|일\s*이후|일\s*후|이후|후)?\s*' + PERIOD + r')[^|\d]{0,14}\|((?:\s*(?:[\d,.]+\s*[%주]?|-)\s*\|){2,6})')
    tables, cur, end = [], [], -1
    for m in row.finditer(text):
        months = 0 if m[1] else int(m[2] or 0) * 12 + int(m[3] or 0) + (0.5 if m[4] else 0)
        if not m[1] and not months:
            continue
        cells = []
        for c in m[5].split('|')[:-1]:
            c = c.strip(' %주')
            c = re.sub(r'^(\d{1,3}),(\d\d)$', r'\1.\2', c).replace(',', '')
            cells.append(float(c) if re.fullmatch(r'\d+(\.\d+)?', c) else -1)
        if cur and (m.start() - end > 12 or months <= cur[-1][0]):
            cur = []
        if months == 0:
            cur = []
            tables.append((m.start(), cur))
        elif not cur:
            continue
        cur.append((months, cells))
        end = m.end()
    good, sizes = [], None
    for at, rows in tables:
        n = min(len(c) for _, c in rows)
        for a, b in ((a, b) for a in range(n) for b in range(n) if a != b):
            total = rows[-1][1][a]
            v = [(mo, int(c[a]), c[b]) for mo, c in rows]
            if len(v) > 1 and total > 10000 and abs(v[-1][2] - 100) < 0.02 and all(abs(q / total * 100 - p) < 0.06 for _, q, p in v) and all(x[1] <= y[1] for x, y in zip(v, v[1:])):
                good.append((bool(re.search(r'행사\s*(?:를|을)?\s*(?:고려|가정)', text[max(0, at - 250):at])), v))
                break
        else:
            # 끝까지 묶인 물량이 남아 100%로 끝나지 않는 표. 글 속의 전체 주식수 하나로 모든 줄의 비율이 맞을 때만 쓴다.
            sizes = sizes or sorted({num(x) for x in re.findall(r'(?<![\d,])\d{1,3}(?:,\d{3}){2,}(?![\d,])', text)})
            for a, b in ((a, b) for a in range(n) for b in range(n) if a != b):
                v = [(mo, int(c[a]), c[b]) for mo, c in rows]
                if len(v) < 3 or v[-1][1] < 10000 or not 20 < v[-1][2] < 99.9 or any(x[1] > y[1] or x[2] > y[2] for x, y in zip(v, v[1:])):
                    continue
                fit = [z for z in sizes if z > v[-1][1] and all(abs(q / z * 100 - p) < 0.0051 for _, q, p in v)]
                if len(fit) == 1:
                    good.append((bool(re.search(r'행사\s*(?:를|을)?\s*(?:고려|가정)', text[max(0, at - 250):at])), v + [(None, fit[0], 100.0)]))
                    break
    plain = [v for option, v in good if not option]
    return (plain or [v for _, v in good] or [None])[-1]


def float_of(text):
    """주주별 유통가능·매각제한 표의 합계 줄. (전체 주식수, 유통가능 주식수). 유통가능과 매각제한을 더해 전체가 되는 표만 쓴다."""
    out = set()
    for m in re.finditer(r'\|\s*(?:합\s*계|총\s*계|총\s*합\s*계)\s*\|(?:\s*(?:보통주|-)?\s*\|)?\s*([\d,]{7,})\s*주?\s*\|\s*100(?:\.0+)?\s*%?\s*\|\s*([\d,]{5,})\s*주?\s*\|\s*([\d.]+)\s*%?\s*\|\s*([\d,]{5,})\s*주?\s*\|\s*([\d.]+)', text):
        total, a, b = num(m[1]), num(m[2]), num(m[4])
        head = text[max(0, m.start() - 6000):m.start()]
        head = re.findall(r'유통\s*가능\s*(?:물량|주식)[^|]*\||매각\s*제한\s*(?:물량|주식)[^|]*\|', head)
        if total and a and b and a + b == total and len(head) > 1 and abs(a / total * 100 - float(m[3].strip('.'))) < 0.06:
            out.add((total, a if head[-2].startswith('유통') and head[-1].startswith('매각') else b))
    if not out:  # 표 모양이 다르면 '상장예정주식수 100주 중 약 30%에 해당하는 30주는 유통가능' 문장을 본다
        for m in re.finditer(r'상장\s*예정\s*주식\s*수\s*([\d,]{7,})\s*(?:주|DR)', text):
            total, near = num(m[1]), text[m.end():m.end() + 500]
            said = [(num(x[2]), x[1]) for x in re.finditer(r'([\d.]+)\s*%\s*에\s*해당하는\s*([\d,]{5,})\s*(?:주|DR)[^%]{0,30}?유통\s*가능', near)]
            said += [(num(x[1]), x[2]) for x in re.finditer(r'([\d,]{5,})\s*(?:주|DR)\s*\([^)%]{0,20}?([\d.]+)\s*%\s*\)[^%]{0,30}?유통\s*가능', near)]
            out |= {(total, a) for a, pct in said if a < total and abs(a / total * 100 - float(pct.strip('.'))) < 0.06}
    return out.pop() if len(out) == 1 else None


def lockups(table):
    out, prev = [], table[0][1]
    total = table[-1][1]
    for months, qty, _ in table[1:]:
        if months and qty > prev:
            out.append({'months': months, 'qty': qty - prev, 'pct': round((qty - prev) / total * 100, 2)})
            prev = qty
    return {'total': total, 'unlocks': out}


def cells_after(text, at):
    """표에서 at 뒤로 이어지는 숫자 칸들. '-'는 0이다."""
    m = re.compile(r'(?:\s*(?:[\d,.]+(?:\s*:\s*1)?|-)\s*\|)+').match(text, at)
    return [float(re.sub(r':\s*1$|,', '', c.strip()).strip() or 0) if c.strip() != '-' else 0.0 for c in m[0].split('|')[:-1]] if m else []


def term(label):
    """'6개월 확약' → '6개월'. 화면에 쓰는 기간 이름으로 맞춘다."""
    m = re.search(r'(\d+)\s*(개월|년|주일?|일)', label)
    if not m:
        return ''
    n, unit = int(m[1]), m[2]
    if unit.startswith('주'):
        n, unit = n * 7 + (n == 2), '일'  # 2주 확약은 15일 확약과 같은 칸이다
    return f'{n}{unit}'


CELLS = r'((?:\s*(?:[\d,.]+\s*%?|-|)\s*\|)+?)'
HELD = r'(\d+\s*(?:개월|년|주일?|일)|미|확약\s*합계|소\s*계)[^|\d]{0,14}\|'


@functools.lru_cache(4)
def held_tables(text):
    """기간별 확약 표들. [([(기간, 숫자 칸)], 합계 줄의 숫자 칸)]. 미확약은 '없음'이고 줄의 차례는 가리지 않는다."""
    row = re.compile(r'\s*' + HELD + CELLS + r'(?=\s*(?:\d+\s*(?:개월|년|주일?|일)|[가-힣])|$)')
    total = re.compile(r'\s*(?:총?\s*합\s*계|총\s*계|계)\s*\|((?:\s*(?:[\d,.]+\s*%?|-|)\s*\|)+)')
    one = lambda c: 0.0 if c in ('-', '') else float(c) if re.fullmatch(r'\d+(\.\d+)?', c) else -1.0
    nums = lambda s: [one(re.sub(r'[%,\s]', '', c)) for c in s.split('|')[:-1]]
    out, at = [], 0
    for m in re.finditer(r'(?:^|[|)\s])\s*(?=' + HELD + r')', text):
        if m.end() < at:
            continue
        rows, end = [], m.end()
        while True:
            r = row.match(text, end)
            if not r:
                break
            if '계' not in r[1]:
                rows.append(('없음' if r[1] == '미' else term(r[1]), nums(r[2])))
            end = r.end()
        t = total.match(text, end)
        if t and len(rows) > 1 and any(a == '없음' for a, _ in rows):
            v = nums(t[1])
            n = len(rows[0][1])
            if all(len(x) == n for _, x in rows) and len(v) >= n:
                out.append((rows, v[:n]))
        at = max(end, m.end())
    return out


MONTHS = {'년': 12, '개월': 1, '일': 1 / 30}


def by_term(rows):
    """긴 기간부터, 미확약은 맨 뒤로."""
    size = lambda a: -1 if a == '없음' else next(int(re.match(r'\d+', a)[0]) * v for k, v in MONTHS.items() if a.endswith(k))
    return sorted(rows, key=lambda r: -size(r[0]))


def pledges_of(text):
    """의무보유 확약기간별 수요예측 참여내역. (참여 건수, 신청 수량, [(기간, 수량)])
    기간별 숫자를 더한 값이 합계와 맞는 표만 쓰고, 여럿이면 신청 수량이 가장 큰 표를 쓴다."""
    found = {}
    for rows, total in held_tables(text):
        for a, b, step in ((-3, -2, 3), (-2, -1, 2)):  # 마지막 묶음이 합계다: (건수, 수량, 신청가격) 또는 (건수, 수량)
            if len(total) % step or len(total) < step * 2:
                continue
            n, q = total[a], total[b]
            if q > 10000 and 0 < n < q and sum(v[a] for _, v in rows) == n and sum(v[b] for _, v in rows) == q and q >= max(total[1::step]):
                found[q] = (int(n), int(q), by_term([(name, int(v[b])) for name, v in rows]))
    return found[max(found)] if found else None


def digits(v):
    """소수 둘째 자리까지. 아주 작은 값이 0으로 보이지 않게 1 미만은 넷째 자리까지."""
    return round(v, 2 if v >= 1 else 4)


def demand_of(text):
    """발행조건확정 신고서의 수요예측 결과. (기관 경쟁률, 의무보유 확약 비율 %)
    기관 유형별 숫자를 더한 값이 합계 칸과 맞을 때만 쓴다."""
    rates = set()
    for m in re.finditer(r'경쟁률\s*(?:\([^)|]*\))?\s*(?:주\s*\d*\s*\))?\s*\|', text):
        v = cells_after(text, m.end())
        if len(v) >= 5 and v[-1] > 0 and abs(sum(v[:-1]) - v[-1]) <= max(0.1, v[-1] * 0.002):
            rates.add(v[-1])
    p = pledges_of(text)
    return (rates.pop() if len(rates) == 1 else None), digits((1 - dict(p[2]).get('없음', 0) / p[1]) * 100) if p else None


def price_zone(label, low, high):
    """신청가격 분포의 줄 이름을 희망가 범위와 견준 자리. over 상단 초과, top 상단, mid 사이, low 하단, under 하단 미만, none 미제시."""
    s = re.sub(r'[\s,]', '', label)
    if '미제시' in s:
        return 'none'
    ps = [int(x) for x in re.findall(r'(\d{3,7})원?', re.sub(r'\d+(?:\.\d+)?%', '', s))]
    if ps:
        lo, hi = min(ps), max(ps)
        if len(ps) == 1:
            if '초과' in s or '이상' in s:
                return 'over' if lo > high or (lo == high and '초과' in s) else 'top' if lo == high else ''
            if '미만' in s or '이하' in s:
                return 'under' if hi < low or (hi == low and '미만' in s) else 'low' if hi == low else ''
            return 'over' if lo > high else 'under' if hi < low else 'top' if lo == high else 'low' if lo == low else 'mid'
        if lo >= high:
            return 'over'
        if hi <= low:
            return 'under'
        if lo < low or hi > high:
            return ''
        return 'top' if hi == high and '이하' in s else 'low' if lo == low and '이상' in s else 'mid'
    if re.search(r'상단.*초과|상위.*100%초과', s) or s == '상단초과':
        return 'over'
    if re.search(r'하단.*미만|하위.*100%미만', s):
        return 'under'
    if '%' in s or '중간' in s:
        return 'top' if '100%이하' in s and '상' in s else 'low' if '100%이상' in s and '하' in s else 'mid'
    return 'top' if '상단' in s else 'low' if '하단' in s else 'mid' if re.search(r'밴드내|범위내|이내', s) else ''


def bids_of(text, low, high):
    """수요예측 신청가격 분포. (건수, 수량, {자리: [건수, 수량]}). 줄을 더해 합계와 맞는 표만 쓴다."""
    if not low or not high:
        return None
    row = re.compile(r'\|?\s*([^|]{1,60}?)\s*\|((?:\s*(?:[\d,.]+\s*%?|-)\s*\|){2,})')
    best = None
    for at in re.finditer(r'(?:신청|제시)\s*가격\s*(?:별)?\s*분포', text):
        part = text[at.end():at.end() + 12000]
        zones, sums, end = {}, None, None
        for m in row.finditer(part):
            name = re.sub(r'\s', '', m[1])
            vals = [0.0 if c.strip() == '-' else float(re.sub(r'[%,\s]', '', c) or 0) if re.fullmatch(r'\s*\d[\d,]*(\.\d+)?\s*%?\s*', c) else None for c in m[2].split('|')[:-1]]
            share = ['%' in c for c in m[2].split('|')[:-1]]
            if None in vals:
                zones, end = {}, None
                continue
            if re.fullmatch(r'합계|총계|계|총합계', name):
                sums = (vals, share)
                if zones and all(len(v) == len(vals) for v, _ in zones.values()):
                    for a, b in ((-2, -1), (-4, -2), (-3, -2)):  # (건수, 수량)이 놓이는 자리: 끝 두 칸, 비율이 끼어 있거나 수량 뒤에만 비율
                        if len(vals) < -a:
                            continue
                        n, q = vals[a], vals[b]
                        if q > 10000 and 0 < n < q and sum(v[a] for v, _ in zones.values()) == n and sum(v[b] for v, _ in zones.values()) == q:
                            out = {}
                            for v, z in zones.values():
                                if not z and v[b]:
                                    break
                                if z:
                                    c = out.setdefault(z, [0, 0]); c[0] += int(v[a]); c[1] += int(v[b])
                            else:
                                if not best or q > best[1]:
                                    best = (int(n), int(q), out)
                            break
                zones, end = {}, None
                continue
            if end is not None and m.start() - end > 3:
                zones = {}
            zones[len(zones)] = (vals, price_zone(m[1], low, high))
            end = m.end()
    return best


# 기간별 확약 표에 오타가 있거나 줄 이름이 빠져 자동으로 못 읽는 공시. 원문의 표를 사람이 읽어 합계와 맞춰 보았다.
# 이름표(id): (참여 건수, 신청 수량 합계, 미확약 수량, [(기간, 수량)]). 기간별 수량이 합계와 어긋나는 공시는 목록을 비우고 비율만 쓴다.
BY_HAND = {
    'd20240820000291': (2209, 1152033000, 1107263000, [('6개월', 2660000), ('3개월', 36654000), ('1개월', 3356000), ('15일', 2100000)]),  # 한켐
    'd20241206000379': (2241, 2047805000, 1929710000, [('6개월', 39771000), ('3개월', 61488000), ('1개월', 10770000), ('15일', 6066000)]),  # 동방메디컬
    'd20250204000251': (2093, 1147893000, 1085232000, [('6개월', 6526000), ('3개월', 53493000), ('1개월', 230000), ('15일', 2412000)]),  # 씨케이솔루션
    'd20250113000179': (2451, 2361445000, 1895336000, [('6개월', 151337000), ('3개월', 215514000), ('1개월', 84744000), ('15일', 14514000)]),  # 한텍
    'd20250926000717': (1961, 1134010318, 1071312318, [('6개월', 191000), ('3개월', 6421000), ('1개월', 615000), ('15일', 55471000)]),  # 나라스페이스테크놀로지
    'd20260407003401': (2329, 1444988385, 1364455385, []),  # 피스피스스튜디오
    'd20260409002935': (1604, 2001819000, 1946348000, [('6개월', 38712000), ('3개월', 3431000), ('1개월', 2271000), ('15일', 11057000)]),  # 스트라드비젼
    'd20260903000275': (2274, 1873827000, 1320623000, [('6개월', 89938000), ('3개월', 47844000), ('1개월', 72579000), ('15일', 342843000)]),  # 티앤이코리아
    'd20260908000417': (814, 203394000, 203323000, [('15일', 71000)]),  # 바로팜
}

# 유통가능 물량을 자동으로 읽지 못했거나 다른 칸을 읽은 공모. 확정 신고서(없으면 마지막 정정 신고서)의 글과 표를 사람이 읽어 적었다.
# (상장예정주식수, 상장 직후 유통가능 주식수, 그 가운데 우리사주를 뺀 공모 물량)
# 엔젤로보틱스와 아이씨티케이는 신고서에 상장 직후 유통가능 주식수가 한 숫자로 적혀 있지 않아 비워 둔다.
FLOAT_BY_HAND = {
    'd20240213001179': (8503460, 2179270, 1480000),  # 코칩
    'd20240614000294': (10000988, 3613068, 1400000),  # 뱅크웨어글로벌
    'd20241129001313': (35826000, 10459200, 3200000),  # 피아이이
    'd20240305000170': (8192128, 1863221, 1200000),  # 노브랜드
    'd20240621000344': (5530000, 1315789, 973700),  # 티디에스팜
    'd20251001000684': (9272688, 2965913, 1000000),  # 씨엠티엑스
    'd20240129000170': (10867713, 3633550, 1984000),  # 케이엔알시스템
    'd20240502000419': (11901931, 3818178, 2328000),  # 에이치브이엠
    'd20240712000294': (13063433, 4896169, 2460000),  # 아이스크림미디어
    'd20260625000626': (5777556, 2146145, 910000),  # 니어스랩
    'd20240405002873': (12293880, 3592656, 1300000),  # 씨어스
    'd20240715000384': (7785000, 2717000, 1425000),  # M83
    'd20260119000293': (8683200, 3012400, 1800000),  # 에스팀
    'd20231222000680': (7584378, 2794511, 303200),  # 에이피알
    'd20240419000699': (8751446, 2557363, 1523925),  # 한중엔시에스
    'd20240523000440': (9349954, 3111226, 1519796),  # 이엔셀
    'd20260202000606': (10572000, 3344062, 1100000),  # 한패스
    'd20240503000406': (9375694, 2782877, 1285700),  # 이노스페이스
    'd20241213000457': (6851000, 1700000, 1700000),  # 위너스일렉
    'd20240710000686': (15360574, 2462120, 2462120),  # 전진건설로봇
    'd20240530000961': (14965620, 3037960, 2234000),  # 아이빔테크놀로지
    'd20240319000582': (20600665, 3582159, 2400000),  # 제일엠앤에스
    'd20241106000331': (36514642, 13369107, 3467500),  # 아스테라시스
    'd20240206000514': (13992625, 3001543, 2500000),  # 아이엠비디엑스
    'd20240325000947': (44450000, 7120000, 7120000),  # HD현대마린솔루션
    'd20240520000263': (58025720, 10454535, 7250000),  # 시프트업
    'd20240610000370': (8008066, 3563048, 970000),  # 넥스트바이오메디컬
    'd20240710000438': (13653263, 4115351, 2937000),  # 아이언디바이스
    'd20240826000451': (23942906, 6715115, 2887390),  # 클로봇
    'd20250102000182': (8999478, 3399619, 1300000),  # 아이에스티이
    # 아래 넷은 다른 숫자를 읽었던 공모: 매각제한 물량(와이제이링크, E8), 주식매수선택권까지 더한 물량(위츠), 우리사주를 포함한 정정 전 물량(엠앤씨솔루션)
    'd20240820000297': (14221573, 3560000, 3560000),  # 와이제이링크
    'd20240110000596': (9465149, 4156024, 1110000),  # E8
    'd20240912000316': (12416000, 3762000, 3000000),  # 위츠
    'd20241107000305': (9153900, 1920000, 1920000),  # 엠앤씨솔루션
}
# 기관 경쟁률을 읽지 못한 공모
RATE_BY_HAND = {'d20250324000869': 1151.5, 'd20250418000634': 995.34}  # 인투셀, 아우토크립트
# 기관 배정 물량이 모두 미확약인데 표를 읽지 못한 공모: (기관 배정 수량, 우리사주를 뺀 공모 물량)
FREE_BY_HAND = {'d20241212000508': (750000, 1000000), 'd20241104000352': (1020750, 1361000)}  # 미트박스, 데이원컴퍼니


def fill_floats(s):
    """사람이 읽어 적은 유통가능 물량, 기관 경쟁률, 최종 확약을 넣고 상장일 유통 물량을 다시 계산한다."""
    c, r, h = s.get('check'), s.get('result'), FLOAT_BY_HAND.get(s['id'])
    planned = h[2] if h else None
    if c and c.get('rate') is None and s['id'] in RATE_BY_HAND:
        c['rate'] = RATE_BY_HAND[s['id']]
    if r and 'locks' not in r and s['id'] in FREE_BY_HAND:
        qty, planned = FREE_BY_HAND[s['id']]
        r['locks'] = [{'after': '없음', 'qty': qty, 'pct': 100.0}]
    if h and c:
        c['floatQty'], c['floatPct'] = h[1], round(h[1] / h[0] * 100, 2)
        s.setdefault('demand', {'asOf': c['asOf'], 'url': c['url']})['listed'] = h[0]
    if planned and r:
        for k in ('floatQty', 'floatPct', 'holdQty', 'holdPct', 'holdBase'):
            r.pop(k, None)
        r.update(floats(r, planned, s) if r.get('alloc') else {})
    return s


def fill_locks(s):
    """자동으로 읽지 못한 확약 비율만 BY_HAND로 채운다. 읽은 값이 있으면 건드리지 않는다."""
    h, c = BY_HAND.get(s['id']), s.get('check')
    if h and c and c.get('lockPct') is None:
        count, total, free, terms = h
        c['lockPct'] = digits((1 - free / total) * 100)
        m = s.setdefault('demand', {'asOf': c['asOf'], 'url': c['url']})
        m.setdefault('count', count)
        if terms and not m.get('locks'):
            m['locks'] = [{'after': a, 'qty': q, 'pct': round(q / total * 100, 4)} for a, q in [*terms, ('없음', free)]]
    return s


def won(s):
    """'(1,607)', '(-)1,607', '△1,607', '-1,607(-48.5%)'도 읽는다. 못 읽으면 None."""
    s = re.sub(r'\s', '', s)
    m = re.match(r'(\(-\)|[-△▲(]|\(△\)?)?(\d[\d,]*(?:\.\d+)?)', s)
    return None if not m else float(m[2].replace(',', '')) * (-1 if m[1] else 1)


def value_of(texts, low, high):
    """할인 전 주당 평가가액. 함께 적힌 할인율로 희망가 범위가 그대로 나오는 값만 쓴다."""
    for text in texts:
        for part in (' '.join(after_fix(text)), text):
            rates = {tuple(sorted((float(a), float(b)))) for a, b in re.findall(r'(\d+(?:\.\d+)?)\s*%\s*[~∼〜-]\s*(\d+(?:\.\d+)?)\s*%', part)}
            for v in reversed(re.findall(r'(?:평가\s*가\s*액|평가\s*가치|평가\s*가격|주당\s*가치|주당\s*가액)[^|\d]{0,20}\|?\s*([\d,]{4,})\s*(?:원|\|)', part)):
                v = num(v)
                if v and high and v >= high and any(abs((1 - high / v) * 100 - a) < 0.25 and abs((1 - low / v) * 100 - b) < 0.25 for a, b in rates):
                    return v
    return None


def brokers_of(text, more=''):
    """증권사별 일반청약자 배정 물량과 최소 청약 주식수. [{broker, qty, min}]"""
    out, text = {}, ' '.join(after_fix(text))
    for m in re.finditer(r'일반\s*(?:청약자|투자자)\s*(?:\(청약자\))?\s*배정\s*(?:물량|수량)\s*\|', text):
        part = re.split(r'\|\s*주\s*\d*\s*\)\s*\||[\]】]|청약\s*주식\s*수', text[m.end():m.end() + 900].replace('| 주) |', '| - |').replace('| 주1) |', '| - |', 1))[0]
        for name, qty in re.findall(r'([^|]*증권[^|]{0,14})\|\s*([\d,]+)\s*주?\s*\|', part):
            out[broker(name)] = {'broker': broker(name), 'qty': num(qty)}
    for m in re.finditer(r'([가-힣A-Za-z]+(?:투자)?증권)\s*(?:㈜|\(주\)|주식회사)?\s*(?:의)?\s*(?:일반\s*청약자)?\s*청약\s*(?:주식별|주식수별)?\s*(?:청약)?\s*단위\s*[\]】>][^|]*\|\s*청약\s*주식\s*수\s*\|\s*청약\s*단위\s*\|\s*([\d,]+)\s*주?\s*(?:이상|~)', more + ' ' + text):
        if broker(m[1]) in out:
            out[broker(m[1])]['min'] = num(m[2])
    return list(out.values())


RULEBOOK = (  # 규정을 그대로 옮긴 글. 이 종목 이야기가 아니므로 지우고 읽는다.
    r'환매청구권\s*행사\s*가능\s*기간\s*가\.\s*제1항.{0,200}?\d+\s*개월\s*까지\s*2\.',
    r'상장규정」\s*제[^|]{0,60}?(?:에\s*따른|의\s*요건을\s*충족하는)\s*(?:기술성장\s*기업|기업\s*\(이하\s*["“\']?\s*이익\s*미실현\s*기업["”\']?\s*이라\s*한다\))의?\s*상장을\s*위하여\s*주식을\s*인수',
    r'기술성장기업\s*(?:또는\s*제|:\s*모집)', r'상장법인\s*\([^)]*제외[^)]*\)', r'인수회사가\s*일반청약자에게\s*제1항의\s*환매청구권을\s*부여하는\s*경우',
)


def own_words(text):
    for r in RULEBOOK:
        text = re.sub(r, ' ', text)
    return text


def putback_of(texts):
    """일반청약자 환매청구권. (있음/없음, 몇 개월). 부여한다는 말과 안 한다는 말이 함께 있으면 비운다."""
    texts = list(texts)
    for text in texts:
        t = own_words(' '.join(after_fix(text)))
        t = t if '환매청구권' in t else own_words(text)
        no = re.search(r'환매\s*청구권[^.|]{0,80}(?:부여하지\s*(?:않|아니)|미\s*부여|부여되지\s*않)', t) or re.search(r'제10조의3\s*(?:\(환매청구권\))?\s*제\s*1\s*항[^.|]{0,60}(?:존재하지\s*않습|해당하지\s*않(?:습|으므로|아))', t)
        yes = re.search(r'환매\s*청구권[^.|]{0,80}(?<!미)부여\s*(?:합니다|하였습|할\s*예정|하기로|하며)|제10조의3\s*(?:\(환매청구권\))?\s*제\s*1\s*항\s*제\s*\d\s*호에\s*해당하(?:며|는\s*사항이\s*존재하며)', t)
        if yes and not no:
            near = ' '.join(re.findall(r'[^.|]{0,140}환매\s*청구권[^.|]{0,140}', ' '.join([t] + [own_words(x) for x in texts])))
            months = {int(x) for x in re.findall(r'상장일\s*(?:부터|로부터|이후)\s*(\d+)\s*개월', near)}
            return True, months.pop() if len(months) == 1 else None
        if no and not yes:
            return False, None
    return None, None


# 신고서 안에서 기간이 3개월과 6개월로 엇갈려 따로 확인한 종목. 둘 다 이익미실현 기업이라 규정상 3개월이고, 다른 자료도 3개월로 적었다.
# 노머스: 최종 신고서(20241101000247)와 한국경제 2025-01-13. 채비: 신고서 본문과 한국경제 2026-04-21.
PUTBACK_CONFIRMED = {'노머스': {'putbackMonths': 3, 'putbackRate': 90}, '채비': {'putbackMonths': 3, 'putbackRate': 90}}


def putback_terms(texts):
    """환매청구권 조건. 신고서 첫머리의 '일반청약자 환매청구권' 표가 가장 확실하고, 표가 없는 신고서뿐이면 본문의 글로 읽는다.
    putbackMonths: 상장일부터 몇 개월. 표와 세부사항이 서로 다르면 비운다. putbackRate: 공모가의 몇 %. putbackRoll: 마지막 날이 쉬는 날이면 다음 영업일까지."""
    texts, months = list(texts), set()
    has, m = putback_of(texts)
    for text in texts:
        rows = re.findall(r'환매청구권\s*\|\s*부여사유[^\d]{0,60}?행사가격\s*\|(.{0,170})', text)
        if rows:  # 정정 전과 정정 후가 함께 실리면 뒤의 것이 정정 후다
            if re.match(r'(?:\s*-\s*\|){3}', rows[-1]):
                return {'putback': False}
            n = re.search(r'상장\s*(?:일)?\s*(?:부터|로부터|후|이후)\s*(\d+)\s*개월', rows[-1])
            if n:
                has = True
                months.add(int(n[1]))
                break
    if not has:
        return {'putback': has}
    whole = ' '.join(own_words(t) for t in texts)
    detail = re.findall(r'행사\s*가능\s*기간\s*\|\s*상장일\s*(?:부터|로부터)\s*(\d+)\s*개월\s*까지', whole) + re.findall(r'일반청약자의\s*환매청구권은\s*상장일\s*(?:부터|로부터)\s*(\d+)\s*개월\s*까지', whole)
    months |= {int(x) for x in detail}
    if not months and m:
        months = {m}
    rate = {int(x) for x in re.findall(r'권리행사가격은?[^.|]{0,40}?공모가격의(\d+)%', re.sub(r'\s', '', whole))}
    return {'putback': True, 'putbackMonths': months.pop() if len(months) == 1 else None, 'putbackRate': rate.pop() if len(rate) == 1 else None,
            'putbackRoll': True if re.search(r'개월이\s*되는\s*날이\s*비영업일인\s*경우에는\s*다음\s*영업일', whole) else None}


SPECIAL = (('이익미실현', r'이익\s*미실현\s*(?:기업|요건|특례)'), ('성장성 추천', r'성장성\s*추천'), ('기술성장기업', r'기술성장\s*(?:기업|특례)|기술\s*(?:평가)?\s*특례'))


def special_of(text):
    """특례상장 종류. 회사가 스스로 그 요건으로 상장한다고 적은 문장이 있을 때만 쓴다. 특례라는 말이 규정 인용뿐이면 ''."""
    text, own = own_words(text), {}
    for m in re.finditer(r'(?:당사|동사|금번\s*공모)(?:는|의|가)[^.|]{0,260}', text):
        s = m[0]
        if re.search(r'해당하지\s*(?:않|아니)|아닌|않는\s*일반', s) or not re.search(r'상장|적용|해당', s):
            continue
        for name, pat in SPECIAL:
            if re.search(pat, s):
                own[name] = own.get(name, 0) + 1
                break
    if own and max(own.values()) > 1:
        return max(own, key=own.get)
    return None if own or sum(len(re.findall(p, text)) for _, p in SPECIAL) > 3 else ''


GRADES = ('AAA', 'AA', 'A', 'BBB', 'BB', 'B')
GRADE = r'(?<![A-Za-z가-힣0-9\-])["\'“”‘’(]?(AAA|AA|A|BBB|BB|B)["\'“”‘’)]?(?![A-Za-z0-9\-+])'
GRADE_PAIR = GRADE + r'\s*(?:등급)?(?:\s*(?:,|/|및|와|과|·)\s*(?:각각\s*)?' + GRADE + r'\s*(?:등급)?)?'


def grades_of(text):
    """기술평가 등급. 높은 등급부터 적는다. ['A', 'BBB']는 평가기관 두 곳, ['A']는 한 곳에서만 평가받은 회사(소재·부품·장비 등)다.
    회사가 받은 등급을 적은 문장만 보고 신용등급과 상장 요건(A등급 이상일 것)은 뺀다. 문장마다 다르면 절반을 넘는 것만 쓴다."""
    two, one = Counter(), Counter()
    for s in re.split(r'(?<=다)\.|\|', text):
        if not re.search(r'평가\s*기관|기술\s*(?:성|력)?\s*평가|전문\s*평가|평가\s*의견', s) or not re.search(r'통보|부여|취득|획득|수령|받|기반이\s*된', s) or re.search(r'신용\s*등급|회사채|등급["\'”’]?\s*\)?\s*이상', s):
            continue
        t = re.sub(r'\s+', ' ', s)
        found = [m for m in re.finditer(GRADE_PAIR, t) if '등급' in t[m.start():m.end() + 6]]
        pairs = {tuple(sorted((m[1], m[2]), key=GRADES.index)) for m in found if m[2]}
        if pairs:
            if len(pairs) == 1:
                two[pairs.pop()] += 1
        elif len(found) == 2:
            two[tuple(sorted((m[1] for m in found), key=GRADES.index))] += 1
        elif len(found) == 1:
            before = t[:found[0].start()]
            both = re.search(r'(?:모두|각각|동일(?:하게|한))[^,]{0,25}$', before) or re.search(r'(?:2|두|양)\s*개?\s*(?:의\s*)?(?:전문)?\s*(?:평가)?\s*기관[^,]{0,60}$', before)
            (two if both else one)[(found[0][1],) * (2 if both else 1)] += 1
    votes = two or one
    top, n = votes.most_common(1)[0] if votes else (None, 0)
    return list(top) if n * 2 > sum(votes.values()) else None


def model_of(text):
    """기술 대신 사업모델을 평가받은 기술성장기업인지."""
    return any(not re.search(r'해당하지|해당\s*사항|아닌', m[0]) for m in re.finditer(r'(?:당사|동사)(?:는|의)[^.|]{0,200}기술성장\s*기업\s*\(\s*사업\s*모델\s*기업[^.|]{0,120}', text)) or None


CORP = r'㈜|\(주\)|주식회사'


def names_in(s):
    """쉼표로 늘어놓은 회사 이름들. 문장 앞머리가 섞이면 버린다."""
    s = re.sub(r'\b((?:Co|Inc|Ltd|Corp|LLC|PLC)\.?)\s*,\s*((?:Ltd|Inc|LLC)\.?)', r'\1 \2', s)
    s = re.sub(r',\s*((?:Inc|Ltd|LLC|Corp|Co|PLC|S\.A|N\.V)\b\.?)', r' \1', s)
    s = re.sub(r'^.*(?:기준에\s*따라|통해|당행은|당사는|동사는)\s+', '', s)
    s = re.sub(r'(?:(?<=^)|(?<=,)|(?<=, ))([가-힣])\s(?=[가-힣]{2,}(?:\s*,|$))', r'\1', s)  # '케 이씨에스'처럼 줄이 바뀌며 갈라진 이름
    s = re.sub(r'\bN\.\s+V\b', 'N.V', s)
    names = [re.sub(r'\s+', ' ', re.sub(CORP + r'|^\s*[가-힣]{2,6}의\s|^.*상장(?:된|한)\s', ' ', n)).strip(' .\'"“”‘’·-') for n in re.split(r'\s*,\s*|\s+(?:및|와|과)\s+', s)]
    return names if all(1 < len(n) <= 40 and not re.search(r'[|()[\]]|습니다|하여|으로|대한|기업|회사', n) for n in names) else []


def peers_of(text):
    """공모가를 매길 때 견준 비교회사. 'A, B, C 총 3개사를 비교기업으로 선정'처럼 이름 수가 적힌 수와 맞는 문장이나,
    회사별 배수의 평균이 적용 배수와 맞는 표에서만 읽는다."""
    votes = Counter()
    for m in re.finditer(r'(?:(?:총|등|의|\s)\s*)*(\d{1,2})\s*개\s*(?:회사|기업|업체|사)', text):
        n = int(m[1])
        around = text[max(0, m.start() - 160):m.end() + 120]
        if not 1 < n <= 12 or not re.search(r'(?:비교|유사)\s*(?:대상\s*)?(?:기업|회사)', around) or not re.search(r'선정|적용', text[m.end():m.end() + 90] + text[max(0, m.start() - 60):m.start()]):
            continue
        final = 3 if re.search(r'최종|공모가', around) else 1
        head = re.split(r'(?<=다)\.\s*|[|:]|충족하는|결과|최종적으로|최종|고려하여|당사는|동사는|㈜는|기업은|회사는|회사인|기업인|회사로|기업으로', text[max(0, m.start() - 60 * n):m.start()])[-1]
        inner = re.match(r'\s*[(\[]([^()\[\]]{4,300})[)\]]', text[m.end():m.end() + 320])
        # 국내와 해외를 나눠 적은 글은 일부만 읽게 되고, 경쟁회사나 탈락한 회사를 적은 글은 비교회사가 아니다
        if re.search(r'국내|해외|비상장', text[max(0, m.start() - 60 * n):m.end()]) or re.search(r'경쟁|제외', text[max(0, m.start() - 60):m.end() + 90]):
            continue
        for s in (inner[1] if inner else '', head):
            names = names_in(s)
            if len(names) == n and len(set(names)) == n:
                votes[tuple(names)] += final
                break
    if votes:
        best = max(votes, key=lambda k: votes[k])
        if votes[best] >= 3:
            return list(best)
    return []


def margins_of(text, filed):
    """연간 순이익률. 매출과 당기순이익이 함께 있는 표에서 계산하고, 두 표 이상에서 같은 값이 나온 해만 쓴다."""
    seen = {}
    head = re.compile(r'(?:구\s*분|과\s*목|항\s*목|계정\s*과목|사업\s*연도)[^|]{0,20}\|((?:[^|]{0,40}20\d\d[^|]{0,40}\|){2,6})')
    for m in head.finditer(text):
        cols = [c.strip() for c in m[1].split('|')[:-1]]
        body = text[m.end():m.end() + 5000]
        stop = head.search(body)
        body = body[:stop.start()] if stop else body
        cell = r'((?:[^|]{0,40}\|){%d})' % len(cols)
        rev = re.search(r'(?:^|\|)\s*(?:[ⅠI1]\s*\.?\s*)?(?:매출\s*액?|영업\s*수익|수익\s*\(매출액\))\s*(?:\([^|)]*\))?\s*\|' + cell, body)
        net = re.search(r'\|\s*(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX\d]+\s*\.?\s*)?(?:당\s*기|반\s*기|분\s*기)?\s*순\s*(?:이익|손실|손익)\s*(?:\([^|]*\))?\s*\|' + cell, body)
        if not rev or not net:
            continue
        label = net[0].split('|')[1]
        top = m[0] + body[:rev.start()]
        if '온기' in top and re.search(r'반기|분기|누적', top):
            continue  # 한 해가 반기와 온기로 나뉜 표는 제목과 값의 칸이 어긋난다
        for c, r, n in zip(cols, rev[1].split('|'), net[1].split('|')):
            y = re.search(r'(20\d\d)', c)
            if re.search(r'반기|분기|\dQ|LTM|[1-9]\s*월|상반|누적', c) and not re.search(r'12\s*월', c):
                continue
            r, n = won(r), won(n)
            if n and n > 0 and '손실' in label and '이익' not in label:
                continue  # '당기순손실'에 부호 없이 적힌 수는 손실인지 알 수 없다
            if r and n is not None and r > 0:
                est = int(y[1]) >= filed or bool(re.search(r'\dE\b|\(E\)|추정|예상|전망|목표', c))
                k = (int(y[1]), est)
                seen.setdefault(k, {}).setdefault(round(n / r * 100, 1), []).append(r)
    out = []
    for (y, est), vs in sorted(seen.items()):
        best = max(vs, key=lambda v: len(vs[v]))
        if len(vs[best]) > 1 and sum(len(x) == len(vs[best]) for x in vs.values()) == 1:
            out.append({'year': y, 'pct': best, 'est': est})
    done = [x for x in out if not x['est']]
    return done[-3:] + [x for x in out if x['est'] and (not done or x['year'] > done[-1]['year'])][:2]


def result_of(text):
    """증권발행실적보고서의 청약·배정 결과와 기관 확약 배정. 표의 합계가 맞을 때만 쓴다."""
    out = {}
    m = re.search(r'청약\s*및\s*배정\s*현황.{0,400}?최초\s*배정', text)
    rows = {}
    if m:
        for r in re.finditer(r'\|\s*([가-힣A-Za-z][^|\d]{0,24}?)\s*\|(?=\s*(?:[\d,]+|-)\s*\|)', text[m.end():m.end() + 2500]):
            v = cells_after(text, m.end() + r.end())
            name = re.sub(r'\s', '', r[1])
            if len(v) != 10:
                break
            if re.fullmatch(r'합계|총계|계', name):
                rows['계'] = v
                break
            rows[name] = v
    total = rows.pop('계', None)
    if total and rows and sum(v[7] for v in rows.values()) == total[7] > 0:
        who = lambda n: '우리사주' if '우리사주' in n else '기관' if '기관' in n else '일반' if '일반' in n else '인수회사'
        got = {}
        for n, v in rows.items():
            got[who(n)] = got.get(who(n), 0) + v[7]
        gen = next((v for n, v in rows.items() if who(n) == '일반'), None)
        out['planned'] = int(sum(v[0] for n, v in rows.items() if who(n) != '우리사주'))
        out['alloc'] = [{'who': k, 'qty': int(q), 'pct': round(q / total[7] * 100, 2)} for k, q in got.items() if q]
        # 청약 수량은 합계와 맞거나, 금액을 공모가(또는 증거금 절반)로 나눈 값과 맞을 때만 쓴다.
        price = total[8] / total[7]
        near = lambda q, won: q and any(abs(won / q - p) < 1 for p in (price, price / 2))
        if gen and gen[3] == gen[0] and near(gen[2], gen[4]) and not near(gen[3], gen[4]):
            # 청약 건수 칸에 청약 수량을 잘못 적은 공시. 건수는 세부 배정표의 합계 줄에서 읽는다.
            n = re.search(r'계\s*\|\s*([\d,]+)\s*\|\s*' + f'{int(gen[2]):,}' + r'\s*\|', text[m.end():])
            gen = gen[:2] + [num(n[1]) if n else 0, gen[2]] + gen[4:]
        sure = gen and gen[3] and (near(gen[3], gen[4]) or sum(v[3] for v in rows.values()) == total[3])
        if sure and max(gen[0], gen[7]):
            split = [(num(e[1]), num(e[2])) for e in re.finditer(r'균등\s*방식\s*\|\s*([\d,]+)\s*\|[^|]*\|[^|]*\|\s*비례\s*방식\s*\|\s*([\d,]+)\s*\|', text[m.end():])]
            # 다른 쪽 물량이 넘어와 늘었으면 최종 물량으로, 미달이면 처음 물량으로 나눈다. 증권사가 발표하는 경쟁률과 같은 셈이다.
            # 추가 납입이 안 돼 증권사가 떠안은 몫도 일반 청약에 내놓은 물량이다.
            left = got.get('인수회사', 0)
            pool = max([gen[0], gen[7]] + [a + b for a, b in split if gen[7] < a + b <= gen[7] + left])
            out['rate'] = round(gen[3] / pool, 2)
            if gen[2]:
                out['count'] = int(gen[2])
                even = [a for a, b in split if a + b == gen[7]]
                if not even:  # 추가 납입이 모자라 균등 물량이 줄면 증권사마다 주석에 최종 수량을 적는다. 모든 증권사 것이 있을 때만 더한다.
                    last = re.findall(r'최종\s*균등배정\s*(?:주식)?\s*수는\s*([\d,]+)\s*주', text[m.end():])
                    even = [sum(map(num, last))] if last and len(last) == len(re.findall(r'청약단위\s*\|\s*청약건수', text[m.end():])) else []
                if even:
                    out['equalAvg'] = round(even[-1] / gen[2], 2)
        inst = got.get('기관')
        for held, sums in held_tables(text):
            for q in (-2, -1):  # (수량, 비중) 또는 수량만
                got_all = sum(v[q] for _, v in held)
                if inst and len(sums) >= 2 and abs(got_all - inst) <= 2 and abs(sums[q] - inst) <= 2:
                    out['locks'] = [{'after': a, 'qty': int(v[q]), 'pct': round(v[q] / inst * 100, 2)} for a, v in by_term(held) if v[q]]
    return out


def floats(res, planned, s):
    """상장일에 실제로 팔 수 있는 물량. 신고서의 유통가능 물량에서 기관이 확약하고 받은 물량을 뺀 값이다.
    공모주 가운데 바로 팔 수 있는 몫(우리사주 밖의 물량)을 빼면 기존 주주 몫이 남는다."""
    total, free = (s.get('demand') or {}).get('listed'), (s.get('check') or {}).get('floatQty')
    if not total or not free or not planned or 'locks' not in res:
        return {}
    if planned < free == sum(a['qty'] for a in res['alloc']):  # 우리사주까지 더한 공모 물량을 그대로 적은 값이면 기존 주주 몫을 가를 수 없다
        return {}
    hold = free - planned
    qty = hold + sum(a['qty'] for a in res['alloc'] if a['who'] != '우리사주') - sum(a['qty'] for a in res['locks'] if a['after'] != '없음')
    if hold < 0 or not 0 < qty <= total:
        return {}
    return {'floatQty': qty, 'floatPct': round(qty / total * 100, 2), 'holdQty': hold, 'holdPct': round(hold / total * 100, 2), 'holdBase': 'listed'}


def facts_of(final, texts, s, listed):
    """청약 전에 함께 보는 값들. 확정 신고서를 먼저 보고, 없으면 앞선 신고서에서 읽는다."""
    docs = [final] + [x for x in texts() if x != final]
    full = max(docs, key=len)
    out = {'listed': listed}
    if not s['spac']:
        out['value'] = value_of(docs, s['low'], s['high'])
        out['margins'] = margins_of(full, int(s['id'][1:5]))
        out['peers'] = next((x for x in map(peers_of, reversed(docs)) if x), None)
        out['special'] = special_of(full)
        if out['special'] == '기술성장기업':
            out['grades'] = next((x for x in map(grades_of, sorted(docs, key=len, reverse=True)) if x), None)
            out['model'] = model_of(full)
        out.update(putback_terms(docs))
        if out['putback']:
            out.update(PUTBACK_CONFIRMED.get(s['name'], {}))
    out['brokerQty'] = next((x for x in (brokers_of(y, full) for y in docs) if x), None)
    if len(out['brokerQty'] or []) != len(s['brokers'].split('/')):  # 증권사 하나라도 빠졌으면 물량이 모자라 보이므로 쓰지 않는다
        out['brokerQty'] = None
    mins = {b.get('min') for b in out['brokerQty'] or []}
    out['minQty'] = mins.pop() if len(mins) == 1 else None
    return {k: v for k, v in out.items() if v is not None and v != []}


def groups(j):
    g = j.get('group') or j.get('result') or []
    return {x.get('title', ''): x.get('list', []) for x in g if isinstance(x, dict)}


def pick(gs, title, ids):
    """이 공모에 속한 신고서 가운데 가장 늦게 제출된 것의 줄만 고른다."""
    rows = [r for k, v in gs.items() if k.replace(' ', '') == title for r in v if r.get('rcept_no') in ids]
    last = max((r['rcept_no'] for r in rows), default='')
    return [r for r in rows if r['rcept_no'] == last]


def offerings(fs):
    """한 회사의 공시를 공모 건별로 나눈다. 앞 공모가 철회되거나 끝난 뒤의 신고서, 머리표 없는 신고서가 새 공모의 시작이다.
    첫 신고서도 첨부가 더해지면 이름이 '[첨부추가]증권신고서'로 바뀌므로 머리표만으로는 가를 수 없다."""
    out = []
    for f in sorted(fs, key=lambda x: x['rcept_no']):
        nm = f['report_nm'].replace(' ', '')
        kind = 'reg' if re.search(SHARES, nm) else 'off' if '철회신고서' in nm else 'res' if '증권발행실적보고서' in nm else ''
        if not kind:
            continue
        if kind == 'reg' and (not out or not nm.startswith('[') or out[-1]['off'] or out[-1]['res']):
            out.append({'reg': [], 'off': [], 'res': []})
        if out:
            out[-1][kind].append({**f, 'nm': nm})
    return [o for o in out if o['reg']]


def seen_key(o):
    """새 공시가 있는지 가리는 표시. 규칙(RULES)이 바뀌어도 다시 읽는다."""
    return f"{RULES}-" + max(f['rcept_no'] for k in ('reg', 'off', 'res') for f in o[k])


def build(o, corp, old, doc=document, api=call):
    doc = functools.lru_cache(None)(doc)  # 같은 신고서를 여러 규칙이 거듭 읽는다
    first, last = o['reg'][0], o['reg'][-1]
    name, spac, notes = short_name(last['corp_name']), is_spac(last['corp_name']), []
    text, used = '', last
    for used in reversed(o['reg']):  # 가장 최근 원문이 내려받기에 없으면 바로 앞 신고서를 쓴다
        text = doc(used['rcept_no'])
        if text:
            break

    def main_texts():
        """가장 최근 신고서와, 바뀐 부분만이 아니라 전체가 실린 가장 최근 신고서까지만."""
        for t in texts():
            yield t
            if len(t) > 100000 and not (t is text and '발행조건확정' in used['nm']):
                return

    def texts():  # 최근 신고서부터 거꾸로. 발행조건확정 신고서는 바뀐 부분만 실어 앞 신고서도 봐야 한다.
        yield text
        for f in reversed([f for f in o['reg'] if f['rcept_no'] < used['rcept_no']]):
            yield doc(f['rcept_no'])

    if not text:
        raise DartError('신고서 원문이 아직 없어요')
    # 발행조건확정 신고서는 바뀐 부분만 실어 상장 이야기가 없을 수 있으므로 첫 신고서도 본다
    if not spac and not is_ipo(text) and not is_ipo(doc(first['rcept_no']) or '', True):
        return None
    if used is not last:
        notes.append('가장 최근 신고서를 읽지 못해 앞선 신고서를 기준으로 했어요')
    d0 = dt.date.fromisoformat(dates(f"{first['rcept_dt'][:4]}.{first['rcept_dt'][4:6]}.{first['rcept_dt'][6:]}")[0])
    gs = groups(api('stkdpRs.json' if '예탁증권' in first['nm'] else 'estkRs.json', corp_code=corp, bgn_de=(d0 - dt.timedelta(days=LOOKBACK)).strftime('%Y%m%d'), end_de=(d0 + dt.timedelta(days=LOOKBACK)).strftime('%Y%m%d')))
    ids = {f['rcept_no'] for f in o['reg']}
    gen, sec, und = (pick(gs, t, ids) for t in ('일반사항', '증권의종류', '인수인정보'))

    sub = dates(gen[0].get('sbd')) if gen else []
    pay = dates(gen[0].get('pymd')) if gen else []
    # 요약 자료(estkRs)에는 발행조건확정 신고서가 늦게 들어오거나 빠지므로 가장 최근 원문의 표를 먼저 믿는다.
    seen = next((x for x in map(period_of, texts()) if x), None)
    if seen and not (sub and pay and gen[0]['rcept_no'] > used['rcept_no']):
        if sub and pay and (sub[0], sub[-1], pay[0]) != seen and gen[0]['rcept_no'] == last['rcept_no']:
            notes.append('공시 안에서 청약일이 서로 다르게 적혀 있어요')
        sub, pay = [seen[0], seen[1]], [seen[2]]
    if und and not any(re.search(r'[가-힣A-Za-z]', r.get('actnmn') or '') for r in und):
        return None  # 인수 증권사가 없으면 일반 청약을 받지 않는 공모다
    s = {
        'id': 'd' + first['rcept_no'], 'name': name, 'spac': spac, 'withdrawn': bool(o['off']),
        'brokers': '/'.join(dict.fromkeys(broker(r.get('actnmn')) for r in und if r.get('actnmn') and not re.search(FOREIGN, r['actnmn']))),
        'subStart': sub[0] if sub else '', 'subEnd': sub[-1] if sub else '', 'refund': '', 'listing': '',
        'low': None, 'high': None, 'price': None, 'url': 'https://dart.fss.or.kr/dsaf001/main.do?rcpNo=' + last['rcept_no'],
        'updated': '', 'notes': notes,
    }
    if s['subStart'] and (s['subEnd'] < s['subStart'] or (pay and pay[0] <= s['subEnd']) or s['subStart'] < d0.isoformat()):
        notes.append('공시의 청약일과 납입일이 서로 맞지 않아 날짜를 비워 두었어요')
        s['subStart'] = s['subEnd'] = ''
        pay = []
    if not s['withdrawn']:
        if not s['subStart']:
            notes.append('청약일을 공시에서 읽지 못했어요')
        if pay:
            s['refund'] = next((x for x in (refund_of(d, pay[0]) for d in texts()) if x), '')
            if s['refund'] and not pay[0] <= s['refund'] <= (dt.date.fromisoformat(pay[0]) + dt.timedelta(days=7)).isoformat():
                s['refund'] = ''
        if s['subStart'] and not s['refund']:
            notes.append('환불일을 공시에서 확인하지 못했어요')
    if not spac:
        band = next((x for x in map(band_of, texts()) if x), None)
        if band:
            s['low'], s['high'] = band
        elif len(re.findall(r'희망\s*공모\s*가', text)) < 3:
            return None  # 이미 상장한 회사의 증자는 희망공모가액 범위가 없다
        else:
            notes.append('희망가를 공시에서 읽지 못했어요')
    def holders():
        """(해제 표, 전체 주식수, 상장일 유통가능 주식수). 최근 신고서부터 보고, 해제 표가 없으면 주주별 표에서 물량만 읽는다."""
        for t in main_texts():
            table = unlocks_of(t)
            if table:
                return table, table[-1][1], table[0][1]
        total, free = next((x for x in map(float_of, main_texts()) if x), (None, None))
        table = None if total else next((x for x in map(unlocks_of, texts()) if x), None)
        return (table, table[-1][1], table[0][1]) if table else (None, total, free)

    fixed = [f for f in o['reg'] if '발행조건확정' in f['nm']]
    link = lambda f: {'asOf': '-'.join((f['rcept_dt'][:4], f['rcept_dt'][4:6], f['rcept_dt'][6:])), 'url': 'https://dart.fss.or.kr/dsaf001/main.do?rcpNo=' + f['rcept_no']}
    if fixed and not s['withdrawn']:
        # 확정 뒤에 다른 곳만 고친 신고서가 또 나오기도 하므로, 확정 공모가가 적힌 가장 최근 것을 쓴다
        settled = next((f for f in reversed(fixed) if final_price(doc(f['rcept_no']) or '')), fixed[-1])
        final = doc(settled['rcept_no'])
        # 수요예측 표는 나중에 바로잡아 다시 내기도 하므로 가장 최근 것부터 찾는다
        told = [doc(f['rcept_no']) or '' for f in reversed(fixed)]
        newest = lambda read: next((x for x in map(read, told) if x), None)
        if not spac:
            s['price'] = final_price(final)
            if not s['price']:
                notes.append('확정 공모가를 공시에서 읽지 못했어요')
        rate, held = newest(lambda t: demand_of(t)[0]), newest(lambda t: demand_of(t)[1:] if pledges_of(t) else None)
        held = held[0] if held else None
        table, listed, free = (None, None, None) if spac else holders()
        bids, pledges = newest(lambda t: bids_of(t, s['low'], s['high'])), newest(pledges_of)
        if bids and pledges and bids[:2] != pledges[:2]:  # 같은 수요예측을 적은 두 표가 다르면 어느 쪽도 쓰지 않는다
            bids = pledges = held = None
        got = {}
        if bids or pledges:
            got['count'] = (bids or pledges)[0]
        if bids:
            got['prices'] = [{'k': k, 'n': bids[2][k][0], 'pct': round(bids[2][k][1] / bids[1] * 100, 2)} for k in ('over', 'top', 'mid', 'low', 'under', 'none') if k in bids[2]]
        if pledges:
            got['locks'] = [{'after': a, 'qty': q, 'pct': round(q / pledges[1] * 100, 4)} for a, q in pledges[2] if q]
        got.update(facts_of(final, main_texts, s, listed))
        if got:
            s['demand'] = {**got, **link(settled)}
    elif not spac and not s['withdrawn']:  # 수요예측 전에는 신고서에 있는 값만 보여 준다
        (table, listed, free), rate, held = holders(), None, None
        got = facts_of(text, main_texts, s, listed)
        if got:
            s['demand'] = {**got, **link(used)}
    if not s['withdrawn'] and (fixed or not spac):
        if table:
            s['lock'] = lockups(table)
        if free or rate or held is not None:
            s['check'] = {'rate': rate, 'lockPct': held, 'floatPct': table[0][2] if table else round(free / listed * 100, 2) if free else None, 'floatQty': free, **link(settled if fixed else last)}
    if o['res'] and not s['withdrawn']:
        res = result_of(doc(o['res'][-1]['rcept_no']))
        planned = res.pop('planned', None)
        if res:
            s['result'] = {**res, **floats(res, planned, s), **link(o['res'][-1])}
    if o['res'] and not s['withdrawn']:
        for r in reversed(o['res']):
            s['listing'] = listing_of(doc(r['rcept_no']), pay[0] if pay else '')
            if s['listing']:
                break
        if not s['listing']:
            notes.append('상장일을 공시에서 읽지 못했어요')
    # 예전에 읽어 둔 상장일은 그 공모의 일정이 그대로일 때만 이어 쓴다.
    if old and not s['listing'] and old.get('listing') and not s['withdrawn'] and all(old.get(k) == s[k] for k in ('subStart', 'subEnd', 'refund')):
        s['listing'] = old['listing']
        s['notes'] = [n for n in notes if '상장일' not in n]
    same = lambda a: {k: v for k, v in a.items() if k != 'updated'}
    fill_floats(fill_locks(s))
    s['seen'] = seen_key(o)
    s['updated'] = old['updated'] if old and same(old) == same(s) else dt.datetime.now(KST).date().isoformat()
    return s


def read_corp(job):
    """한 회사의 공모들을 읽는다. (회사 이름, 공모주, 공모주가 아닌 것, 오류)"""
    corp, cname, since, today, upto, active, skip, old = job
    got, no = [], []
    try:
        for o in offerings(filings(corp_code=corp, pblntf_ty='C', bgn_de=since, end_de=today)):
            rid = o['reg'][0]['rcept_no']
            if rid in skip or o['reg'][0]['rcept_dt'] > upto or max(f['rcept_dt'] for k in ('reg', 'off', 'res') for f in o[k]) < active:
                continue
            was = old.get('d' + rid)
            s = was if was and was.get('seen') == seen_key(o) and not was['notes'] else build(o, corp, was)
            (got if s else no).append(s or rid)
        return cname, got, no, ''
    except (DartError, KeyError, ValueError, zipfile.BadZipFile) as e:
        if re.search(r'응답 (01[0-2]|020|800|901)', str(e)):
            raise
        return cname, got, no, str(e)


def main(past=False):
    out_path = PAST if past else OUT
    if not os.environ.get('DART_API_KEY', '').strip():
        sys.exit('DART_API_KEY가 없어요. 저장소 Settings > Secrets and variables > Actions에 등록해 주세요.')
    prev = {}
    if os.path.exists(out_path):
        with open(out_path, encoding='utf-8') as f:
            prev = json.load(f)
    skip = set(prev.get('notIpo', []))
    old = {s['id']: s for s in prev.get('stocks', []) if s['id'][1:] not in skip}
    today = dt.datetime.now(KST).date()

    corps = {}
    begin = today - dt.timedelta(days=LOOKBACK)
    end = today
    if past:
        begin, end = dt.datetime.strptime(PAST_FROM, '%Y%m%d').date(), begin
    upto = end.strftime('%Y%m%d')
    while end > begin:  # 회사 지정 없이는 석 달까지만 조회된다
        start = max(end - dt.timedelta(days=80), begin)
        for kind in ('C001', 'C005'):  # 증권예탁증권 신고서는 C005에 들어 있다
            for f in filings(pblntf_detail_ty=kind, bgn_de=start.strftime('%Y%m%d'), end_de=end.strftime('%Y%m%d')):
                if re.search(SHARES, f['report_nm'].replace(' ', '')):
                    corps[f['corp_code']] = f['corp_name']
        end = start - dt.timedelta(days=1)
    if not corps:
        raise DartError('증권신고서가 한 건도 조회되지 않았어요')

    # 공모의 이름표(id)가 첫 신고서 번호라서, 첫 신고서가 빠지지 않게 넉넉히 1년 앞부터 본다.
    since = PAST_FROM if past else (today - dt.timedelta(days=LOOKBACK + 365)).strftime('%Y%m%d')
    active = begin.strftime('%Y%m%d')
    new, failed = dict(old), []

    jobs = [(c, n, since, today.strftime('%Y%m%d'), upto, active, skip, old) for c, n in sorted(corps.items())]
    # 큰 원문을 읽는 데 계산이 많이 들어 여러 프로세스로 나눈다
    with ProcessPoolExecutor(6) as pool:
        for i, (cname, got, no, err) in enumerate(pool.map(read_corp, jobs), 1):
            new.update((s['id'], s) for s in got)
            skip.update(no)
            for rid in no:
                new.pop('d' + rid, None)
            print(f'{i}/{len(corps)} {cname}: 공모주 {len(got)}, 제외 {len(no)} {err}', flush=True)
            if err:
                failed.append(cname)
    if len(failed) > max(3, len(corps) // 4):
        raise DartError(f'{len(corps)}곳 중 {len(failed)}곳을 읽지 못해 저장하지 않았어요')

    if past:
        new = {k: s for k, s in new.items() if max(s['subEnd'], s['listing']) >= PAST_SHOW}
        skip = set()
    stocks = sorted(new.values(), key=lambda s: (s['subStart'] or '9999', s['id']))
    low = since
    out = {'checked': dt.datetime.now(KST).isoformat(timespec='minutes'), 'failed': failed, 'stocks': stocks,
           'notIpo': sorted(x for x in skip if x[:8] >= low)}
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'{len(stocks)}종목 저장, 확인 필요 {sum(bool(s["notes"]) for s in stocks)}종목, 읽지 못한 회사 {len(failed)}곳')


if __name__ == '__main__':
    try:
        main('--past' in sys.argv)
    except DartError as e:
        sys.exit(f'DART 확인 실패: {e}')
