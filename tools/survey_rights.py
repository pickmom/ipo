"""조사용(임시). 상장사의 실권주·일반공모 청약일을 공시에서 읽어 보고 얼마나 읽히는지 센다. 파일을 저장하지 않는다."""
import datetime as dt, os, re, sys
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
from dart_sync import KST, SHARES, broker, call, dates, document, filings, is_spac, num

today = dt.datetime.now(KST).date()
D = lambda d: d.strftime('%Y%m%d')
SINCE = D(today - dt.timedelta(days=500))
DAY = r'(?:20\d\d\s*[년.\-/]\s*)?\d{1,2}\s*[월.\-/]\s*\d{1,2}\s*일?\.?\s*(?:\([월화수목금토일]\))?'
RANGE = rf'{DAY}(?:\s*[~∼～\-–]\s*(?:{DAY}|\d{{1,2}}\s*일?))?'
SUB = r'(?:실권주\s*(?:및\s*단수주\s*)?)?(?:일반\s*공모|일반\s*청약자?|일반인)\s*(?:자)?\s*(?:의\s*)?청약\s*(?:기간|기일|일정|일)?\s*(?:\([^)|]*\))?\s*'

def span(kind, days):
    end, begin, out = today, today - dt.timedelta(days=days), []
    while end > begin:
        s = max(end - dt.timedelta(days=80), begin)
        out += filings(pblntf_detail_ty=kind, bgn_de=D(s), end_de=D(end)); end = s - dt.timedelta(days=1)
    return out

def near(t, label, lo, hi):
    """label이 적힌 칸의 바로 앞이나 뒤 칸에서 lo~hi 안에 드는 날짜를 모은다."""
    got = defaultdict(int)
    for m in re.finditer(label, t):
        a = re.search(rf'({RANGE})\s*\|\s*$', t[max(0, m.start() - 70):m.start()])
        b = re.match(rf'[^|\d]{{0,20}}\|?\s*({RANGE})', t[m.end():m.end() + 80])
        for x in (a, b):
            if not x: continue
            ds = dates(x[1])
            if not ds and lo: ds = dates(lo[:4] + '년 ' + x[1])
            if ds and len(ds) <= 2 and lo <= ds[0] <= ds[-1] <= hi:
                got[(ds[0], ds[-1])] += 1; break
    return dict(got)

def one(item):
    corp, l = item; name = l[-1]['corp_name']
    try:
        fs = sorted((f for f in filings(corp_code=corp, pblntf_ty='C', bgn_de=SINCE, end_de=D(today))), key=lambda f: f['rcept_no'])
        regs = [f for f in fs if re.search(SHARES, f['report_nm'].replace(' ', ''))]
        off = [f for f in fs if '철회' in f['report_nm']]; res = [f for f in fs if '증권발행실적' in f['report_nm']]
        j = call('estkRs.json', corp_code=corp, bgn_de=SINCE, end_de=D(today)); g = {x['title']: x['list'] for x in j.get('group', [])}
        out = []
        kinds = {x['rcept_no']: x for x in g.get('증권의종류', [])}
        for gen in g.get('일반사항', []) or [{}]:
            rno = gen.get('rcept_no', ''); how = re.sub(r'\s', '', kinds.get(rno, {}).get('slmthn', ''))
            docs = [f for f in reversed(regs) if not rno or f['rcept_no'] <= rno] or list(reversed(regs))
            if not gen and not regs: continue
            t = document(docs[0]['rcept_no']); first = t if len(docs) == 1 else document(docs[-1]['rcept_no'])
            ipo = '상장예비심사' in first and not re.search(r'실권주|구\s*주주', first)
            if ipo or is_spac(name): return []
            if not how:
                m = re.search(r'주주\s*배정\s*후\s*실권주\s*일반\s*공모|주주\s*우선\s*공모|주주\s*배정|일반\s*공모|제\s*3\s*자\s*배정', first); how = '본문:' + (re.sub(r'\s', '', m[0]) if m else '?')
            sbd, pay = dates(gen.get('sbd', '')), dates(gen.get('pymd', ''))
            lo = sbd[0] if sbd else ''; hi = pay[0] if pay else '9999'
            sub, lst, used = {}, {}, 0
            if '실권주' in how or '우선' in how:
                for i, f in enumerate(docs[:5]):
                    t = t if i == 0 else document(f['rcept_no'])
                    if not sub: sub = near(t, SUB, lo, hi); used = i
                    if not lst and pay: lst = near(t, r'(?:신주|주권|주식)[^|]{0,12}상장[^|]{0,14}', hi, (dt.date.fromisoformat(hi) + dt.timedelta(days=40)).isoformat())
                    if sub and lst: break
            else:
                sub = {(sbd[0], sbd[-1]): 9} if sbd else {}
                for i, f in enumerate(docs[:5]):
                    t = t if i == 0 else document(f['rcept_no'])
                    if pay: lst = near(t, r'(?:신주|주권|주식)[^|]{0,12}상장[^|]{0,14}', hi, (dt.date.fromisoformat(hi) + dt.timedelta(days=40)).isoformat())
                    if lst: break
            k = kinds.get(rno, {})
            out.append((sbd[0] if sbd else l[-1]['rcept_dt'], f"{name}|{l[-1]['corp_cls']}|{l[-1]['stock_code']}|{how}|가 {k.get('slprc')}|수 {k.get('stkcnt')}|주주 {'~'.join(sbd)}|일반 {sub} (앞 {used}번째 신고서)|납입 {''.join(pay)}|상장 {lst}|{'/'.join(sorted({broker(x.get('actnmn')) for x in g.get('인수인정보', []) if x.get('rcept_no') == rno}))}|신고서 {len(regs)} 철회 {len(off)} 실적 {len(res)}|{rno or regs[-1]['rcept_no']}"))
        return out
    except Exception as e:
        return [('0', f'!! {name} {type(e).__name__} {e}')]

CODES = '119830 114810 000490 105550 115180 009730 207940 042940 338220 078590 038880 247540 290650 210980 199800 320000 047920 053950 354200 255220 012200 220100 032800 466100 321370 208640 187660 052710 061970 348340 009830 008830 000660 004710 011080 356860 012340 147760 327260 462350 060900 065650 011790 424870 016670 328130 355690 002990 199550 050110 010640 062970 091810 100250 095910 010170 082800 300120 092040 079950 368600 121850 093240 018880 429270 340930 412350 418620 226330 389140 315640 140670 376930 008970 396270 185490'.split()

if __name__ == '__main__':
    k = int(os.environ.get('SHARD', 0)); CODES = CODES[k::6]
    corps = defaultdict(list)
    for f in span('C001', 400):
        if re.search(SHARES, f['report_nm'].replace(' ', '')) and f['stock_code'].strip() in CODES: corps[f['corp_code']].append(f)
    with ProcessPoolExecutor(6) as p: rows = sorted(x for r in p.map(one, corps.items()) for x in r)
    for _, x in rows: print('@', x, flush=True)
    print('@합계', len(rows))
    # 거래소 공시에 실권주 청약 결과(남은 주식 수)가 따로 올라오는지
    if k: sys.exit()
    c = [f for s in range(0, 60, 30) for f in filings(pblntf_ty='I', bgn_de=D(today - dt.timedelta(days=s + 29)), end_de=D(today - dt.timedelta(days=s))) if '청약결과' in f['report_nm'].replace(' ', '')]
    for f in c[:25]:
        try: t = document(f['rcept_no'])[:700]
        except Exception as e: t = str(e)
        print('@결과', f['corp_name'], f['rcept_dt'], f['report_nm'], '|', t)
