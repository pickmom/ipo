import json, re, sys
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, 'tools')
import dart_sync as d
L = json.load(open('probe/c.json'))
def one(x):
    c, rid = x
    try:
        for o in d.offerings(d.filings(corp_code=c, pblntf_ty='C', bgn_de='20230901', end_de='20261225')):
            if o['reg'][0]['rcept_no'] != rid: continue
            s = d.build(o, c, None)
            return f"GOT {o['reg'][0]['corp_name']} {rid} " + (json.dumps(s, ensure_ascii=False)[:500] if s else 'None')
    except Exception as e: return f'GOT {c} {rid} ERR {e!r}'[:200]
for r in ('20240723000178',):
    t = d.document(r)
    for m in list(re.finditer(r'확정\s*공모\s*가|일반\s*공모', t))[:14]: print('IB', t[max(0, m.start() - 200):m.start() + 160].replace('\n', ' '))
for r in ('20261012000149', '20250410003229'):
    t = d.document(r)
    for m in list(re.finditer(r'희망|상장예비심사|모집\s*또는\s*매출', t))[:8]: print('ZZ', r, t[max(0, m.start() - 120):m.start() + 200].replace('\n', ' '))
with ThreadPoolExecutor(6) as p:
    for r in p.map(one, L): print(r, flush=True)
