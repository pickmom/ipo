import datetime as dt, json, re, sys
sys.path.insert(0, 'tools')
import dart_sync as d
have = {s['id'][1:] for f in ('dart.json', 'dart-past.json') for s in json.load(open(f))['stocks']}
W = {'진코스텍':('20260601','20261031'),'인베스트먼트':('20231101','20240201'),'에스켐':('20240901','20241130'),'탑런':('20240801','20241130'),'듀켐':('20240901','20241231'),'테라뷰|TeraView|Teraview':('20250801','20251215'),'인제니아|Ingenia|INGENIA':('20260501','20260831')}
seen = set()
for w, (a, b) in W.items():
    end, begin = dt.datetime.strptime(b, '%Y%m%d').date(), dt.datetime.strptime(a, '%Y%m%d').date()
    fs = []
    while end > begin:
        st = max(end - dt.timedelta(days=80), begin)
        for ty in ('C', 'D', 'E', 'F', 'A', 'B', 'I'):
            if ty != 'C' and '테라뷰' not in w: continue
            fs += [f for f in d.filings(pblntf_ty=ty, bgn_de=st.strftime('%Y%m%d'), end_de=end.strftime('%Y%m%d')) if re.search(w, f['corp_name'])]
        end = st - dt.timedelta(days=1)
    for c in {f['corp_code'] for f in fs}:
        if c in seen: continue
        seen.add(c); g = d.filings(corp_code=c, pblntf_ty='C', bgn_de='20230901', end_de='20261225')
        print('W ====', c, {f['corp_name'] for f in g}, g and g[0]['corp_cls'])
        for f in sorted(g, key=lambda f: f['rcept_no']): print('W', f['rcept_dt'], f['report_nm'], f['rcept_no'], f['corp_name'], flush=True)
        for t in ('C001', 'C002', 'C003', 'C004', 'C005', 'C006', 'C007', 'C008', 'C009', 'C010', 'C011'):
            try: print('W type', t, [x['report_nm'] for x in d.filings(corp_code=c, pblntf_detail_ty=t, bgn_de='20230901', end_de='20261225')][:4])
            except Exception as e: print('W type', t, repr(e)[:80])
        for o in d.offerings(g):
            rid = o['reg'][0]['rcept_no']
            try:
                t = d.document(o['reg'][-1]['rcept_no']); t1 = d.document(rid)
                print('W offer', rid, rid in have, 'len', len(t), len(t1), 'is_ipo', d.is_ipo(t), d.is_ipo(t1), '예비심사', '상장예비심사' in t1, '희망', len(re.findall(r'희망\s*공모\s*가', t)), len(re.findall(r'희망\s*공모\s*가', t1)), 'band', d.band_of(t), d.band_of(t1))
                got = d.build(o, c, None); print('W build', str(got)[:500], flush=True)
            except Exception as e: print('W fail', repr(e)[:300], flush=True)
