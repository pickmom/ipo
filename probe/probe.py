import json, re, sys
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, 'tools')
import dart_sync as d
def one(s):
    out, old = [], {(x['year'], x['est']): x['pct'] for x in s['demand']['margins']}
    for r in dict.fromkeys([re.search(r'rcpNo=(\d+)', s['demand']['url'])[1], s['id'][1:]]):
        try:
            got = d.margins_of(d.document(r), int(s['subStart'][:4]))
        except Exception as e:
            out.append('ERR ' + repr(e)[:80]); continue
        new = {(x['year'], x['est']): x['pct'] for x in got}
        if new and new != old: out.append(json.dumps([[y, p, e] for (y, e), p in new.items()]))
    return '## ' + s['name'] + ' OLD ' + json.dumps([[y, p] for (y, e), p in old.items()]) + ' NEW ' + ' / '.join(out) if out else ''
if __name__ == '__main__':
    ss = [s for f in ('dart.json', 'dart-past.json') for s in json.load(open(f))['stocks'] if s.get('demand', {}).get('margins') and s['subStart']]
    with ProcessPoolExecutor(6) as p:
        for r in p.map(one, ss):
            if r: print(r, flush=True)
    s = next(s for s in ss if s['name'] == '지투지바이오')
    t = d.document(s['id'][1:])
    for m in re.finditer(r'16,749', t): print('G2G', t[max(0, m.start() - 900):m.start() + 60].replace('\n', ' '))
