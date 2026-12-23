import sys, re, collections
sys.path.insert(0, 'probe')
import dart_sync as d
from concurrent.futures import ThreadPoolExecutor



fs = d.filings(pblntf_detail_ty='C001', bgn_de='20261004', end_de='20261223')
g = {}
for f in fs:
    g.setdefault(f['corp_code'], []).append(f)
P = r'구\s*분\s*\|[^|]{0,30}(?:유통\s*가능|유통|주식\s*수)[^|]{0,30}\|'
def one(kv):
    out = []
    for o in d.offerings(kv[1])[-1:]:
        for f in ([x for x in o['reg'] if '발행조건' in x['nm']] + [x for x in o['reg'] if '발행조건' not in x['nm']][-1:]):
            t = d.document(f['rcept_no'])
            if not d.is_ipo(t) and '기업인수' not in f['corp_name']: return None
            ms = [m for m in re.finditer(P, t) if re.search(r'1\s*개월', t[m.end():m.end() + 500]) and '유통' in t[m.start() - 300:m.end() + 50]]
            out.append(f"## {f['corp_name']} {f['nm'][:9]} {len(t)} x{len(ms)} " + ' ~~ '.join(t[m.start() - 60:m.start() + 620] for m in ms[-1:]))
    return '\n'.join(out)
with ThreadPoolExecutor(8) as p:
    for x in p.map(one, g.items()):
        if x: print(x)
r = d.document('20261207000209')
print('== 범한', [r[m.start() - 150:m.end() + 120] for m in re.finditer('환불|반환', r)][:9])
