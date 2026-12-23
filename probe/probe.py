# 규칙을 만들 때 쓸 원문 조각을 모아 압축해 찍는다 (시험용, 합치기 전에 지운다)
import sys, re, json, lzma, base64
sys.path.insert(0, 'tools')
import dart_sync as d
from concurrent.futures import ThreadPoolExecutor
A = [s for f in ('dart.json', 'dart-past.json') for s in json.load(open(f))['stocks'] if not s['withdrawn'] and s['subStart'] and s['subStart'] < '2026-12-23']
corps = {}
import datetime as dt
b, end = dt.date(2023, 9, 1), dt.date(2026, 12, 23)
while b < end:
    e = min(end, b + dt.timedelta(days=80))
    for f in d.filings(pblntf_detail_ty='C001', bgn_de=b.strftime('%Y%m%d'), end_de=e.strftime('%Y%m%d')): corps[f['rcept_no']] = f['corp_code']
    b = e + dt.timedelta(days=1)
def one(s):
    try:
        o = next(o for o in d.offerings(d.filings(corp_code=corps[s['id'][1:]], pblntf_ty='C', bgn_de='20230901', end_de='20261223')) if 'd' + o['reg'][0]['rcept_no'] == s['id'])
        fx = [f for f in o['reg'] if '발행조건확정' in f['nm']]
        t = d.document(fx[-1]['rcept_no']) if fx else ''
        prev = [f for f in o['reg'] if f not in fx]
        full = next((x for x in (d.document(f['rcept_no']) for f in reversed(prev)) if len(x) > 100000), '')
        r = d.document(o['res'][-1]['rcept_no']) if o['res'] else ''
        return {'id': s['id'], 'name': s['name'], 'spac': s['spac'], 'fx': len(fx), 'nres': len(o['res']), 'fix': t[:400000], 'full': full, 'res': r[:60000]}
    except Exception as e: return {'id': s['id'], 'name': s['name'], 'err': repr(e)}
A = [s for s in A if not s['spac']][int(sys.argv[1])::10]
with ThreadPoolExecutor(2) as p: out = list(p.map(one, A))
z = base64.b64encode(lzma.compress(json.dumps(out, ensure_ascii=False).encode(), preset=6)).decode()
for i in range(0, len(z), 4000): print('Z:' + z[i:i + 4000])
