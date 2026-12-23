import sys, re, collections, json
sys.path.insert(0, 'probe')
import dart_sync as d
from concurrent.futures import ThreadPoolExecutor
def scan(a, b, far):
    g = collections.defaultdict(list)
    for f in d.filings(pblntf_detail_ty='C001', bgn_de=a, end_de=b): g[f['corp_code']].append(f)
    return [c for c, fs in g.items() if any('증권신고서(지분증권)' in f['report_nm'] for f in fs)], far
def old(c):
    try:
        r = []
        for o in d.offerings(d.filings(corp_code=c, pblntf_ty='C', bgn_de='20231101', end_de='20240731')):
            s = d.build(o, c, None)
            if s: r.append(' '.join(map(str, (s['name'], 'X' if s['withdrawn'] else '', s['brokers'], s['subStart'], s['subEnd'][5:], s['refund'][5:], s['listing'][5:], s['low'], s['high'], s['price'], len(s.get('lock', {}).get('unlocks', [])), s['notes']))))
        return '\n'.join('OLD ' + x for x in r)
    except Exception as e: return f'OLDERR {c} {type(e).__name__} {e}'
def chk(kv):
    fix, res = kv; t = d.document(fix); out = [f'## {fix} {t[:70]}']
    ms = [m.start() for m in re.finditer(r'(?:단순|참여)?\s*경쟁률', t)]
    out.append(f'   rate x{len(ms)} ' + ' ~~ '.join(t[a - 160:a + 200] for a in ms[:5]))
    ms = [m.start() for m in re.finditer(r'미\s*확약', t)]
    out.append(f'   lock x{len(ms)} ' + ' ~~ '.join(t[max(0, a - 500):a + 700] for a in ms[-1:]))
    return '\n'.join(out)
with ThreadPoolExecutor(8) as p:
    cs = scan('20231201', '20240220', 0)[0]
    print('corps', len(cs))
    for x in p.map(old, cs):
        if x: print(x)
    for x in p.map(chk, [('20261211000401', 0), ('20261130001191', 0), ('20261208000137', 0), ('20261211000512', 0), ('20261208000291', 0), ('20261210000521', 0), ('20261117000109', 0)]): print(x)
