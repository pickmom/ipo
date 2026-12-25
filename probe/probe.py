import json, re, sys
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, 'tools')
import dart_sync as d
C = {'00309460':'20231204000266','00867034':'20241108000555','01383779':'20240927000881','02031369':'20260610000622','01158632':'20260827001060','00814582':'20240830002020','01957282':'20251014000384','01678312':'20240530000961','X':'20241118000189'}
W = ['기준주가','주주배정','구주주','실권주','할인율','신주인수권증서','신규상장','기업공개','희망공모가','권리락','상장예비심사']
def one(a):
    c, rid = a
    out = ['CNT ' + rid + ' ' + json.dumps({w: d.document(rid).replace(' ', '').count(w) for w in W}, ensure_ascii=False)]
    if c == 'X': return out
    for o in d.offerings(d.filings(corp_code=c, pblntf_ty='C', bgn_de='20230901', end_de='20261225')):
        if o['reg'][0]['rcept_no'] == rid: out.append('BUILD ' + json.dumps({'corp': c, 's': d.build(o, c, None)}, ensure_ascii=False))
    return out
with ThreadPoolExecutor(6) as p:
    for r in p.map(one, C.items()): print(*r, sep='\n', flush=True)
for r in ('20241210000172', '20241209000393'):
    t = d.document(r)
    for m in list(re.finditer(r'경쟁률', t))[:12]: print('RT', r, t[max(0, m.start() - 230):m.start() + 230].replace('\n', ' '))
for r in ('20231215000479', '20240104000340', '20260721001229'):
    t = d.document(r)
    for m in list(re.finditer(r'유통\s*가능\s*(?:주식|물량|증권)', t))[:12]: print('FL', r, t[max(0, m.start() - 120):m.start() + 420].replace('\n', ' '))
