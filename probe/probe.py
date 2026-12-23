import sys, re, collections
sys.path.insert(0, 'probe')
import dart_sync as d
from concurrent.futures import ThreadPoolExecutor


import json
fs = d.filings(pblntf_detail_ty='C001', bgn_de='20261004', end_de='20261223')
g = {}
for f in fs:
    g.setdefault(f['corp_code'], []).append(f)
def one(kv):
    try:
        for o in d.offerings(kv[1]):
            s = d.build(o, kv[0], None)
            if not s: return None
            t = next((t for t in (d.document(f['rcept_no']) for f in reversed(o['reg'])) if len(t) > 300000), '')
            ms = [m.start() for m in re.finditer(r'시점별\s*유통|상장\s*(?:이)?후\s*(?:기간|시점)별', t)]
            ms = ms or [m.start() for m in re.finditer(r'상장\s*후?\s*1\s*개월\s*(?:후|뒤|이후)?\s*\|', t)]
            return json.dumps(s, ensure_ascii=False) + f'\n   LOCK {len(t)} {ms[:5]} ' + (t[ms[-1] - 100:ms[-1] + 800] if ms else '')
    except Exception as e:
        return f"ERR {kv[1][0]['corp_name']} {type(e).__name__} {e}"
with ThreadPoolExecutor(8) as p:
    for x in p.map(one, g.items()):
        if x: print('##', x)
