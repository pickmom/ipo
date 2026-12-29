"""상장사의 실권주·일반공모 청약 일정을 DART 공시에서 읽어 rights.json을 만든다.

공모주 일정(dart.json)과 파일을 따로 둔다. 통계, 종목 수, 투자기록에 섞이지 않게 하려는 것이다.
원칙은 dart_sync.py와 같다. 공시에 적힌 값만 쓰고, 못 찾거나 서로 맞지 않으면 비워 둔다.
"""
import datetime as dt
import json
import os
import re
import signal
import sys
import zipfile
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

from dart_sync import FOREIGN, KST, ROOT, SHARES, DartError, broker, call, dates, document, filings, is_ipo, is_spac, listing_of, num, short_name

OUT = os.path.join(ROOT, 'rights.json')
LOOKBACK = 200  # 첫 신고서부터 신주 상장까지. 정정 요구로 여러 달 밀리는 일이 잦다
RULES = 2  # 읽는 규칙을 바꾸면 올린다
SOON, LATE = 5, 25  # 새 주식은 보통 납입 두 주 뒤에 상장한다. 이 범위를 벗어난 날짜는 다른 일정일 수 있어 쓰지 않는다
LIMIT = 120  # 한 회사를 읽는 데 쓰는 시간(초). 넘으면 건너뛰고 다음 실행 때 다시 읽는다

DAY = r'(?:20\d\d\s*[년.\-/]\s*)?\d{1,2}\s*[월.\-/]\s*\d{1,2}\s*일?\.?\s*(?:\([월화수목금토일]\))?'
RANGE = rf'{DAY}(?:\s*[~∼～\-–,]\s*(?:{DAY}|\d{{1,2}}\s*일?))?'
SUB = r'(?:일반\s*공모|일반\s*청약자?|일반인)\s*(?:자)?\s*(?:의\s*)?청약\s*(?:기간|기일|일정|일)?\s*(?:\([^)|]*\))?\s*(?!\s*(?:결과\s*)?공고)'
NEW = r'(?:신주|주권|주식)[^|]{0,14}(?:상장|유통)[^|]{0,16}'


def plus(day, n):
    return (dt.date.fromisoformat(day) + dt.timedelta(days=n)).isoformat()


def near(text, label, lo, hi):
    """label이 적힌 칸의 바로 앞이나 뒤 칸에서 lo~hi 안에 드는 날짜(시작, 끝)를 센다. 일정표는 회사마다 '날짜 | 내용'과 '내용 | 날짜'로 갈린다."""
    got = Counter()
    for m in re.finditer(label, text):
        a = re.search(rf'({RANGE})\s*\|\s*(?:실권주\s*(?:및\s*단수주\s*)?)?$', text[max(0, m.start() - 80):m.start()])
        b = re.match(rf'[^|\d]{{0,20}}\|?\s*({RANGE})', text[m.end():m.end() + 80])
        for x in (a, b):
            ds = x and (dates(x[1]) or dates(lo[:4] + '년 ' + x[1]))
            if ds and len(ds) <= 2 and lo <= ds[0] <= ds[-1] <= hi:
                got[(ds[0], ds[-1])] += 1
    return got


def public_days(text, holders, pay):
    """실권주 일반공모 청약일. 기존 주주 청약이 끝난 뒤부터 납입일까지에서 이틀짜리 기간을 찾는다. 하루짜리는 공고일일 때가 많아 쓰지 않는다."""
    got = {k: n for k, n in near(text, SUB, plus(holders, 1), pay).items() if k[0] != k[1]}
    if len(got) == 1:
        return next(iter(got))
    return None


def one_day(got):
    days = {b for a, b in got if a == b}
    return days.pop() if len(days) == 1 else ''


def fixed_price(text):
    """'확정 발행가액 | 9,940원' 칸의 값이 하나로 모일 때만 확정가로 본다."""
    found = {num(m[1]) for m in re.finditer(r'확정\s*(?:신주\s*)?발행\s*가액?\s*(?:\([^)|]*\))?\s*\|\s*([\d,]{3,})\s*원', text)}
    return found.pop() if len(found) == 1 else None


def method_of(gen, kinds, text):
    how = re.sub(r'\s', '', kinds.get(gen.get('rcept_no'), {}).get('slmthn') or '')
    if '실권주' in how or '주주우선' in how:
        return 'rights'
    if how == '일반공모':
        return '' if is_ipo(text) else 'pub'
    return ''  # 제3자배정과 주주배정은 일반인이 청약할 수 없다


def build(corp, name, fs, doc=document, api=call):
    """한 회사의 공시 목록에서 가장 최근 공모 하나를 읽는다. 일반 청약이 없는 공모면 None."""
    regs = [f for f in fs if re.search(SHARES, f['report_nm'].replace(' ', ''))]
    if not regs or is_spac(name):
        return None
    j = api('estkRs.json', corp_code=corp, bgn_de=regs[0]['rcept_dt'], end_de=fs[-1]['rcept_dt'])
    g = {x['title']: x['list'] for x in j.get('group', [])}
    if not g.get('일반사항'):
        return None
    gen = max(g['일반사항'], key=lambda x: x['rcept_no'])
    kinds = {x['rcept_no']: x for x in g.get('증권의종류', [])}
    start = next((i for i in range(len(regs) - 1, -1, -1) if not re.match(r'\s*\[', regs[i]['report_nm'])), 0)  # 이번 공모의 첫 신고서
    regs = regs[start:]
    first = doc(regs[0]['rcept_no'])
    more = method_of(gen, kinds, first)
    if not more:
        return None
    holders, pay = dates(gen.get('sbd')), dates(gen.get('pymd'))
    s = {'id': 'e' + regs[0]['rcept_no'], 'name': short_name(name), 'code': regs[-1]['stock_code'].strip(), 'more': more, 'subStart': '', 'subEnd': '', 'refund': '', 'listing': '',
         'price': num(kinds.get(gen['rcept_no'], {}).get('slprc')), 'fixed': False, 'shares': num(kinds.get(gen['rcept_no'], {}).get('stkcnt')), 'brokers': '', 'hold': False, 'withdrawn': False,
         'url': 'https://dart.fss.or.kr/dsaf001/main.do?rcpNo=' + regs[-1]['rcept_no']}
    names = [x.get('actnmn') or '' for x in g.get('인수인정보', []) if x.get('rcept_no') == gen['rcept_no']]
    s['brokers'] = '/'.join(dict.fromkeys(broker(n) for n in names if n.strip(' -') and not re.search(FOREIGN, n)))
    after = [f for f in fs if f['rcept_no'] > regs[0]['rcept_no']]
    s['withdrawn'] = any('철회신고서' in f['report_nm'] for f in after)
    s['hold'] = '정정제출요구' in regs[-1]['report_nm'].replace(' ', '')
    if not holders or not pay:
        return s
    lo, pay = holders[-1], pay[0]
    s['refund'] = pay
    if more == 'pub':
        s['subStart'], s['subEnd'] = holders[0], holders[-1]
    for i, f in enumerate(list(reversed(regs))[:5]):
        t = first if f is regs[0] else doc(f['rcept_no'])
        if i == 0 and '발행조건확정' in f['report_nm'] and f['rcept_dt'] >= plus(holders[0], -8).replace('-', ''):
            p = fixed_price(t)
            if p:
                s['price'], s['fixed'] = p, True
        if not s['subStart']:
            d = public_days(t, lo, pay)
            if d:
                s['subStart'], s['subEnd'] = d
        s['listing'] = s['listing'] or one_day(near(t, NEW, plus(pay, SOON), plus(pay, LATE)))
        if s['subStart'] and s['listing']:
            break
    for f in reversed(after):
        if '증권발행실적' in f['report_nm']:
            day = listing_of(doc(f['rcept_no']), pay)
            s['listing'] = day if day and plus(pay, SOON) <= day <= plus(pay, LATE) else s['listing']
            break
    return s


def too_long(*_):
    raise TimeoutError('시간 초과')


def read_corp(job):
    corp, name, since, today, old = job
    signal.signal(signal.SIGALRM, too_long)
    signal.alarm(LIMIT)
    try:
        fs = sorted(filings(corp_code=corp, pblntf_ty='C', bgn_de=since, end_de=today), key=lambda f: f['rcept_no'])
        seen = f"{RULES}-{fs[-1]['rcept_no']}" if fs else ''
        if old and old['seen'] == seen:
            return corp, name, old, ''
        return corp, name, {'seen': seen, 'item': build(corp, name, fs)}, ''
    except (DartError, KeyError, ValueError, TimeoutError, zipfile.BadZipFile) as e:
        return corp, name, old, str(e) or type(e).__name__
    finally:
        signal.alarm(0)


def main():
    if not os.environ.get('DART_API_KEY', '').strip():
        sys.exit('DART_API_KEY가 없어요.')
    prev = {}
    if os.path.exists(OUT):
        with open(OUT, encoding='utf-8') as f:
            prev = json.load(f)
    read = prev.get('read', {})
    today = dt.datetime.now(KST).date()
    begin, end, corps = today - dt.timedelta(days=LOOKBACK), today, {}
    while end > begin:
        start = max(end - dt.timedelta(days=80), begin)
        for f in filings(pblntf_detail_ty='C001', bgn_de=start.strftime('%Y%m%d'), end_de=end.strftime('%Y%m%d')):
            if f['stock_code'].strip() and re.search(SHARES, f['report_nm'].replace(' ', '')):
                corps[f['corp_code']] = f['corp_name']
        end = start - dt.timedelta(days=1)
    if not corps:
        raise DartError('증권신고서가 한 건도 조회되지 않았어요')
    since = (begin - dt.timedelta(days=200)).strftime('%Y%m%d')
    jobs = [(c, n, since, today.strftime('%Y%m%d'), read.get(c)) for c, n in sorted(corps.items())]
    items, now, failed = {s['id']: s for s in prev.get('items', [])}, {}, []
    with ProcessPoolExecutor(6) as pool:
        for i, (corp, name, r, err) in enumerate(pool.map(read_corp, jobs), 1):
            if err:
                failed.append(name)
            if r:
                now[corp] = {'seen': r['seen'], 'item': r['item']}
                if r['item']:
                    items[r['item']['id']] = r['item']
            print(f"{i}/{len(jobs)} {name}: {(r or {}).get('item') and r['item']['more'] or '-'} {err}", flush=True)
    if len(failed) > max(5, len(jobs) // 4):
        raise DartError(f'{len(jobs)}곳 중 {len(failed)}곳을 읽지 못해 저장하지 않았어요')
    out = {'checked': dt.datetime.now(KST).isoformat(timespec='minutes'), 'failed': failed, 'items': sorted(items.values(), key=lambda s: (s['subStart'] or '9999', s['id'])), 'read': now}
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f"실권주·일반공모 {len(items)}건 저장, 읽지 못한 회사 {', '.join(failed) or '없음'}")


if __name__ == '__main__':
    try:
        main()
    except DartError as e:
        sys.exit(f'DART 확인 실패: {e}')
