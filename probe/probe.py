import json, re, sys
from concurrent.futures import ProcessPoolExecutor
sys.path[:0] = ['tools', 'probe']
import dart_sync as d, old_sync as o
def one(s):
    out = []
    for r in dict.fromkeys([re.search(r'rcpNo=(\d+)', s['demand']['url'])[1], s['id'][1:]]):
        try:
            t = d.document(r)
            a, b = o.margins_of(t, int(s['id'][1:5])), d.margins_of(t, int(s['id'][1:5]))
        except Exception as e:
            out.append('ERR ' + repr(e)[:80]); continue
        if a != b: out.append('BEFORE ' + json.dumps([[x['year'], x['pct']] for x in a]) + ' AFTER ' + json.dumps([[x['year'], x['pct'], x['est']] for x in b]))
    return '## ' + s['name'] + ' SITE ' + json.dumps([[x['year'], x['pct']] for x in s['demand']['margins']]) + ' ' + ' / '.join(out) if out else ''
if __name__ == '__main__':
    ss = [s for f in ('dart.json', 'dart-past.json') for s in json.load(open(f))['stocks'] if s.get('demand', {}).get('margins')]
    with ProcessPoolExecutor(6) as p:
        for r in p.map(one, ss):
            if r: print(r, flush=True)
    s = next(s for s in ss if s['name'] == '지투지바이오')
    t = d.document(s['id'][1:])
    for m in re.finditer(r'\|\s*([^|]{0,14}당\s*기\s*순[^|]{0,14})\|([^가-힣]{0,160})', t):
        if re.search(r'15,?06\d', m[2]): print('G2G', m[1], m[2])
