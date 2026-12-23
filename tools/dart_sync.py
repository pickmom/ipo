"""DART 공시에서 공모주 일정을 읽어 dart.json을 만든다.

OpenDART 인증키는 환경변수 DART_API_KEY로만 받는다. 파일이나 로그에 남기지 않는다.
원칙: 공시에 적힌 값만 쓴다. 못 찾거나 서로 맞지 않는 값은 비워 두고 notes에 이유를 남긴다.
직접 만든 일정(schedule.json)은 읽지도 고치지도 않는다. 합치는 일은 store.js가 한다.
"""
import datetime as dt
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
from concurrent.futures import ThreadPoolExecutor

API = 'https://opendart.fss.or.kr/api/'
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'dart.json')
LOOKBACK = 150  # 증권신고서 첫 제출부터 상장까지 넉넉히 다섯 달
KST = dt.timezone(dt.timedelta(hours=9))

BROKERS = {
    '한국투자': '한국', '미래에셋': '미래', '엔에이치투자': 'NH', 'NH투자': 'NH', '케이비': 'KB', 'KB': 'KB', '삼성': '삼성',
    '신한': '신한', '대신': '대신', '하나': '하나', '키움': '키움', '신영': '신영', '비엔케이': 'BNK', 'BNK': 'BNK',
    '아이비케이': 'IBK', 'IBK': 'IBK', '유안타': '유안타', '디비': 'DB', 'DB': 'DB', '하이투자': 'iM', '아이엠': 'iM', 'iM': 'iM',
    '교보': '교보', '유진투자': '유진', '한화투자': '한화', '현대차': '현대차', '에스케이': 'SK', 'SK': 'SK', '메리츠': '메리츠',
    '엘에스': 'LS', 'LS': 'LS', '우리투자': '우리투자', '유화': '유화', '부국': '부국', '한양': '한양', '다올': '다올', '상상인': '상상인',
}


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
    if os.environ.get('DART_DEBUG'):
        explain(rcept_no, text)
    return text


def explain(rcept_no, text):
    """시험 가지에서만 쓴다. 판단에 쓴 문장 주변을 dart-debug.txt에 남긴다."""
    with open(os.path.join(os.path.dirname(OUT), 'dart-debug.txt'), 'a', encoding='utf-8') as f:
        f.write(f'\n##### {rcept_no} {len(text)}자 {text[:150]}\n')
        for p, n in ((r'희망\s*공모\s*가', 4), (r'상장\s*(?:예정)?\s*일|매매\s*개시', 6), (r'환불', 4), (r'청약\s*기일', 2), (r'상장예비심사', 1), (r'확정\s*공모\s*가', 2)):
            for m in list(re.finditer(p, text))[:n]:
                f.write(f'[{m[0]}] {text[max(0, m.start() - 80):m.end() + 160]}\n')
        for m in list(re.finditer(r'유통\s*(?:가능|제한)|의무\s*보유|보호\s*예수', text))[:60:6]:
            f.write(f'<<{m[0]}>> {text[max(0, m.start() - 200):m.end() + 1500]}\n')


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


def is_ipo(text):
    return '상장예비심사' in text and bool(re.search(r'신규\s*상장|기업공개', text))


def refund_on_payment(text):
    return bool(re.search(r'납입\s*기?일[^.]{0,60}(?:환불|반환)|(?:환불|반환)[^.]{0,60}납입\s*기?일', text))


def listing_of(text, pay):
    """증권발행실적보고서의 '증권 상장일'. 납입일 뒤 30일 안의 날짜 하나로 모일 때만 쓴다."""
    limit = (dt.date.fromisoformat(pay) + dt.timedelta(days=30)).isoformat() if pay else ''
    found = set()
    for m in re.finditer(r'상장\s*(?:예정)?\s*일|매매\s*개시\s*(?:예정)?\s*일', text):
        ds = dates(text[m.end():m.end() + 60])
        if ds and pay and pay < ds[0] <= limit:
            found.add(ds[0])
    return found.pop() if len(found) == 1 else ''


def groups(j):
    g = j.get('group') or j.get('result') or []
    return {x.get('title', ''): x.get('list', []) for x in g if isinstance(x, dict)}


def pick(gs, title, ids):
    """이 공모에 속한 신고서 가운데 가장 늦게 제출된 것의 줄만 고른다."""
    rows = [r for k, v in gs.items() if k.replace(' ', '') == title for r in v if r.get('rcept_no') in ids]
    last = max((r['rcept_no'] for r in rows), default='')
    return [r for r in rows if r['rcept_no'] == last]


def offerings(fs):
    """한 회사의 공시를 공모 건별로 나눈다. 정정 표시가 없는 증권신고서가 새 공모의 시작이다."""
    out = []
    for f in sorted(fs, key=lambda x: x['rcept_no']):
        nm = f['report_nm'].replace(' ', '')
        kind = 'reg' if '증권신고서(지분증권)' in nm else 'off' if '철회신고서' in nm else 'res' if '증권발행실적보고서' in nm else ''
        if not kind:
            continue
        if kind == 'reg' and not nm.startswith('['):
            out.append({'reg': [], 'off': [], 'res': []})
        if out:
            out[-1][kind].append({**f, 'nm': nm})
    return [o for o in out if o['reg']]


def build(o, corp, old, doc=document, api=call):
    first, last = o['reg'][0], o['reg'][-1]
    name, spac, notes = short_name(last['corp_name']), is_spac(last['corp_name']), []
    text = doc(last['rcept_no'])
    if not text:
        raise DartError('신고서 원문이 아직 없어요')
    if not spac and not is_ipo(text):
        return None
    d0 = dt.date.fromisoformat(dates(f"{first['rcept_dt'][:4]}.{first['rcept_dt'][4:6]}.{first['rcept_dt'][6:]}")[0])
    gs = groups(api('estkRs.json', corp_code=corp, bgn_de=first['rcept_dt'], end_de=(d0 + dt.timedelta(days=LOOKBACK)).strftime('%Y%m%d')))
    ids = {f['rcept_no'] for f in o['reg']}
    gen, sec, und = (pick(gs, t, ids) for t in ('일반사항', '증권의종류', '인수인정보'))

    sub = dates(gen[0].get('sbd')) if gen else []
    pay = dates(gen[0].get('pymd')) if gen else []
    s = {
        'id': 'd' + first['rcept_no'], 'name': name, 'spac': spac, 'withdrawn': bool(o['off']),
        'brokers': '/'.join(dict.fromkeys(broker(r.get('actnmn')) for r in und if r.get('actnmn'))),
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
        if pay and refund_on_payment(text):
            s['refund'] = pay[0]
        elif s['subStart']:
            notes.append('환불일을 공시에서 확인하지 못했어요')
    if not spac:
        band = band_of(text)
        if not band:
            for f in reversed(o['reg'][:-1]):
                band = band_of(doc(f['rcept_no']))
                if band:
                    break
        if band:
            s['low'], s['high'] = band
        else:
            notes.append('희망가를 공시에서 읽지 못했어요')
        if any('발행조건확정' in f['nm'] for f in o['reg']) and not s['withdrawn']:
            prices = {num(r.get('slprc')) for r in sec} - {None}
            p = prices.pop() if len(prices) == 1 else None
            if p and f'{p:,}' in text:
                s['price'] = p
            else:
                notes.append('확정 공모가를 공시에서 읽지 못했어요')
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
    s['updated'] = old['updated'] if old and same(old) == same(s) else dt.datetime.now(KST).date().isoformat()
    return s


def main():
    if not os.environ.get('DART_API_KEY', '').strip():
        sys.exit('DART_API_KEY가 없어요. 저장소 Settings > Secrets and variables > Actions에 등록해 주세요.')
    prev = {}
    if os.path.exists(OUT):
        with open(OUT, encoding='utf-8') as f:
            prev = json.load(f)
    old = {s['id']: s for s in prev.get('stocks', [])}
    skip = set(prev.get('notIpo', []))
    today = dt.datetime.now(KST).date()

    corps = {}
    end = today
    while (today - end).days < LOOKBACK:  # 회사 지정 없이는 석 달까지만 조회된다
        start = max(end - dt.timedelta(days=80), today - dt.timedelta(days=LOOKBACK))
        for f in filings(pblntf_detail_ty='C001', bgn_de=start.strftime('%Y%m%d'), end_de=end.strftime('%Y%m%d')):
            if '증권신고서(지분증권)' in f['report_nm'].replace(' ', ''):
                corps[f['corp_code']] = f['corp_name']
        end = start - dt.timedelta(days=1)
    if not corps:
        raise DartError('증권신고서가 한 건도 조회되지 않았어요')

    since = (today - dt.timedelta(days=LOOKBACK + 30)).strftime('%Y%m%d')
    new, failed = dict(old), []

    def one(item):
        corp, cname = item
        got, no = [], []
        try:
            for o in offerings(filings(corp_code=corp, pblntf_ty='C', bgn_de=since, end_de=today.strftime('%Y%m%d'))):
                rid = o['reg'][0]['rcept_no']
                if rid in skip:
                    continue
                s = build(o, corp, old.get('d' + rid))
                (got if s else no).append(s or rid)
            return cname, got, no, ''
        except (DartError, KeyError, ValueError, zipfile.BadZipFile) as e:
            if re.search(r'응답 (01[0-2]|020|800|901)', str(e)):
                raise
            return cname, got, no, str(e)

    with ThreadPoolExecutor(6) as pool:
        for i, (cname, got, no, err) in enumerate(pool.map(one, sorted(corps.items())), 1):
            new.update((s['id'], s) for s in got)
            skip.update(no)
            print(f'{i}/{len(corps)} {cname}: 공모주 {len(got)}, 제외 {len(no)} {err}', flush=True)
            if err:
                failed.append(cname)
    if len(failed) > max(3, len(corps) // 4):
        raise DartError(f'{len(corps)}곳 중 {len(failed)}곳을 읽지 못해 저장하지 않았어요')

    stocks = sorted(new.values(), key=lambda s: (s['subStart'] or '9999', s['id']))
    low = (today - dt.timedelta(days=LOOKBACK + 30)).strftime('%Y%m%d')
    out = {'checked': dt.datetime.now(KST).isoformat(timespec='minutes'), 'failed': failed, 'stocks': stocks,
           'notIpo': sorted(x for x in skip if x[:8] >= low)}
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'{len(stocks)}종목 저장, 확인 필요 {sum(bool(s["notes"]) for s in stocks)}종목, 읽지 못한 회사 {len(failed)}곳')


if __name__ == '__main__':
    try:
        main()
    except DartError as e:
        sys.exit(f'DART 확인 실패: {e}')
