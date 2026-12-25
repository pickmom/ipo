import datetime as dt, json, re, sys
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, 'tools')
import dart_sync as d
have = {s['id'][1:] for f in ('dart.json', 'dart-past.json') for s in json.load(open(f))['stocks']}
C = {'HB':'00309460','듀켐':'00867034','에스켐':'01383779','인제니아':'02031369','진코스텍':'01158632','탑런':'00814582','테라뷰':'01957282'}
ex = lambda o, s: json.dumps(s, ensure_ascii=False)
for t in range(1, 12):
    try: print('W type', t, [x['report_nm'] for x in d.filings(corp_code=C['인제니아'], pblntf_detail_ty=f'C{t:03}', bgn_de='20260601', end_de='20260901')][:4], flush=True)
    except Exception as e: print('W type', t, repr(e)[:90])
def show(c, only=None):
    out = []
    for o in d.offerings(d.filings(corp_code=c, pblntf_ty='C', bgn_de='20230901', end_de='20261225')):
        rid = o['reg'][0]['rcept_no']
        if rid in have or (only and rid != only): continue
        try:
            s = d.build(o, c, None); out.append('BUILD ' + json.dumps({'corp': c, 's': s, 'nm': o['reg'][-1]['corp_name'], 'rid': rid}, ensure_ascii=False))
        except Exception as e: out.append('W fail ' + c + rid + repr(e)[:200])
    return out
with ThreadPoolExecutor(7) as p:
    for r in p.map(show, C.values()): print(*r, sep='\n', flush=True)
j = d.api('stkdpRs.json', corp_code=C['인제니아'], bgn_de='20260501', end_de='20260901'); print('W dp', json.dumps(j, ensure_ascii=False)[:1500], flush=True)
# 의무보유확약 표는 신규 상장 공모의 발행실적보고서에만 있다
corps = {}
end, begin = dt.date(2026, 12, 25), dt.date(2023, 9, 1)
while end > begin:
    st = max(end - dt.timedelta(days=80), begin)
    for f in d.filings(pblntf_detail_ty='C001', bgn_de=st.strftime('%Y%m%d'), end_de=end.strftime('%Y%m%d')): corps[f['corp_code']] = f['corp_name']
    end = st - dt.timedelta(days=1)
print('W corps', len(corps), flush=True)
def find(c):
    out = []
    try:
        for o in d.offerings(d.filings(corp_code=c, pblntf_ty='C', bgn_de='20230901', end_de='20261225')):
            rid = o['reg'][0]['rcept_no']
            if rid in have or c in C.values(): continue
            t = d.document(o['res'][-1]['rcept_no']) if o['res'] else ''
            if '의무보유' in t or (o['off'] and '상장예비심사' in (d.document(rid) or '')): out.append(f"FOUND {c} {corps[c]} {rid} off {len(o['off'])} res {[x['rcept_dt'] for x in o['res']]} 의무 {'의무보유확약기간별' in t.replace(' ', '')} 균등 {'균등' in t}")
    except Exception as e: out.append(f'W err {c} {corps[c]} {e!r}'[:200])
    return out
with ThreadPoolExecutor(8) as p:
    for r in p.map(find, corps):
        for x in r: print(x, flush=True)
print('W done')
