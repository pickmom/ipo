import datetime as dt, json, re, sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, 'tools')
import dart_sync as d
have = {s['id'][1:] for f in ('dart.json', 'dart-past.json') for s in json.load(open(f))['stocks']}
W = r'진코스텍|HB인베|에이치비인베|에스켐|탑런|듀켐|테라뷰|TeraView|인제니아|Ingenia'
end, begin, allf = dt.date(2026, 12, 25), dt.date(2023, 9, 1), {}
while end > begin:
    st = max(end - dt.timedelta(days=80), begin)
    for f in d.filings(pblntf_ty='C', bgn_de=st.strftime('%Y%m%d'), end_de=end.strftime('%Y%m%d')): allf[f['rcept_no']] = f
    end = st - dt.timedelta(days=1)
print('ALL', len(allf)); print(Counter(re.sub(r'^\[[^\]]*\]', '', f['report_nm'].replace(' ', '')) for f in allf.values()).most_common(40))
for f in sorted(allf.values(), key=lambda f: (f['corp_name'], f['rcept_no'])):
    if re.search(W, f['corp_name']): print('W', f['corp_name'], f['corp_code'], f['corp_cls'], f['rcept_dt'], f['report_nm'], f['rcept_no'])
corps = {}
for f in allf.values():
    if re.search(r'증권신고서\((?:지분증권|.*예탁증권)\)', f['report_nm'].replace(' ', '')): corps.setdefault(f['corp_code'], []).append(f)
def one(c):
    fs = [f for f in allf.values() if f['corp_code'] == c]
    out = []
    for o in d.offerings(fs):
        rid = o['reg'][0]['rcept_no']
        if rid in have: continue
        try: t = next((x for x in (d.document(f['rcept_no']) for f in reversed(o['reg'])) if x), '')
        except Exception as e: out.append(f'MISS {fs[0]["corp_name"]} {rid} ERR {e!r}'[:200]); continue
        ipo = '상장예비심사' in t; new = bool(re.search(r'신규\s*상장|기업공개', t)); band = d.band_of(t); hope = len(re.findall(r'희망\s*공모\s*가', t)); dem = '수요예측' in t
        if hope or (ipo and new) or (dem and ipo): out.append(f'MISS {fs[0]["corp_name"]} {rid} regs {len(o["reg"])} last {o["reg"][-1]["report_nm"]} off {len(o["off"])} res {[r["rcept_dt"] for r in o["res"]]} len {len(t)} 예비심사 {ipo} 신규 {new} 희망가 {hope} band {band} is_ipo {d.is_ipo(t)}')
    return out
with ThreadPoolExecutor(6) as p:
    for r in p.map(one, corps):
        for x in r: print(x, flush=True)
