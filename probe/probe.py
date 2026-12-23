import sys, re, json
sys.path.insert(0, 'tools')
import dart_sync as d
from concurrent.futures import ThreadPoolExecutor
A = {s['name']: s for f in ('dart.json', 'dart-past.json') for s in json.load(open(f))['stocks']}
def one(n):
    s = A[n]; code = next(f['corp_code'] for f in d.filings(pblntf_detail_ty='C001', bgn_de=s['url'][-14:-6], end_de=s['url'][-14:-6]) if f['rcept_no'] == s['url'][-14:])
    o = next(o for o in d.offerings(d.filings(corp_code=code, pblntf_ty='C', bgn_de='20230901', end_de='20261223')) if 'd' + o['reg'][0]['rcept_no'] == s['id'])
    out = [f'##### {n}']
    fx = [f for f in o['reg'] if '발행조건확정' in f['nm']]
    if fx:
        t = d.document(fx[-1]['rcept_no']); m = [x.start() for x in re.finditer(r'미\s*확약\s*\|', t)]
        a = max(0, (m[0] if m else 0) - 5500); out.append('DEMAND ' + t[a:a + 7500])
    if o['res']: out.append('RESULT ' + d.document(o['res'][-1]['rcept_no'])[:14000])
    return '\n'.join(out)
with ThreadPoolExecutor(6) as p:
    for x in p.map(one, ['인터엑스', '엔키화이트햇', '엠디에스코리아', '에이피알', '더본코리아', '유캐스트']): print(x)
