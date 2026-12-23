import sys, re, collections
sys.path.insert(0, 'probe')
import dart_sync as d
from concurrent.futures import ThreadPoolExecutor



fs = d.filings(pblntf_detail_ty='C001', bgn_de='20261004', end_de='20261223')
g = {}
for f in fs:
    g.setdefault(f['corp_code'], []).append(f)

def one(kv):
    out = []
    for o in d.offerings(kv[1])[-1:]:
        if o['off'] or '기업인수' in o['reg'][0]['corp_name'] or '스팩' in o['reg'][0]['corp_name']: return None
        ds = [(x, d.document(x['rcept_no'])) for x in ([x for x in o['reg'] if '발행조건' in x['nm']] + [x for x in o['reg'] if '발행조건' not in x['nm']][-1:])]
        if not ds or not d.is_ipo(ds[0][1]): return None
        tb = next((x for x in (d.unlocks_of(t) for _, t in ds) if x), None)
        out.append(f"## {ds[0][0]['corp_name']} {tb}")
        if not tb:
            for x, t in ds[-1:]:
                ms = [m.start() for m in re.finditer(r'\|\s*(?:상장\s*(?:후|일로부터)?\s*)?1\s*개월[^|]{0,20}\|', t)]
                ms = [a for a in ms if '유통' in t[a - 700:a + 200]]
                out.append(f'   {len(ms)} ' + ' ~~ '.join(t[a - 350:a + 450] for a in (ms[:1] + ms[-1:])))
        for f in o['res'][:1]:
            t = d.document(f['rcept_no']); m = [m.start() for m in re.finditer(r'확약', t)]
            if len(ds[0][0]['corp_name']) == 3 or '엠디' in ds[0][0]['corp_name'] or '데스' in ds[0][0]['corp_name']: out.append(f'   RES {len(m)} ' + (t[m[0] - 300:m[0] + 900] if m else ''))
    return '\n'.join(out)
with ThreadPoolExecutor(8) as p:
    for x in p.map(one, g.items()):
        if x: print(x)
