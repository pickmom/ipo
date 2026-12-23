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
        k = [m.start() for m in re.finditer(r'(?:인수인|분석기관|주관회사)의\s*(?:의견|평가의견)|평가기관', full)]
        a = next((x for x in k if x > 60000 and '평가기관' in full[x:x + 1500]), k[-1] if k else 0)
        fs = [m.start() for m in re.finditer(r'재무에\s*관한\s*사항', full)]
        fs = [full[x:x + 9000] for x in fs if '매출' in full[x:x + 5000] or '영업수익' in full[x:x + 5000]][:3]
        r = d.document(o['res'][-1]['rcept_no']) if o['res'] else ''
        return {'id': s['id'], 'name': s['name'], 'spac': s['spac'], 'fx': len(fx), 'nres': len(o['res']), 'fix': t[:400000], 'part1': full[:120000], 'op': full[a:a + 160000], 'len': len(full), 'fs': fs, 'res': r[:60000]}
    except Exception as e: return {'id': s['id'], 'name': s['name'], 'err': repr(e)}
A = [s for s in A if not s['spac']][int(sys.argv[1])::5]
with ThreadPoolExecutor(3) as p: out = list(p.map(one, A))
z = base64.b64encode(lzma.compress(json.dumps(out, ensure_ascii=False).encode(), preset=9 | lzma.PRESET_EXTREME, )).decode()
for i in range(0, len(z), 4000): print('Z:' + z[i:i + 4000])
