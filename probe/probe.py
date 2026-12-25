import json, re, sys
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, 'tools')
import dart_sync as d
NEW = {'00309460':'20231204000266','00867034':'20241108000555','01383779':'20240927000881','02031369':'20260610000622','01158632':'20260827001060','00814582':'20240830002020','01957282':'20251014000384','01760000':'','01000000':''}
def corp_of(rid):
    day = rid[:8]
    for k in ('C001',):
        for f in d.filings(pblntf_detail_ty=k, bgn_de=day, end_de=day):
            if f['rcept_no'] == rid: return f['corp_code']
def one(a):
    c, rid = a
    try:
        c = c or corp_of(rid)
        for o in d.offerings(d.filings(corp_code=c, pblntf_ty='C', bgn_de='20230901', end_de='20261225')):
            if o['reg'][0]['rcept_no'] == rid: return 'BUILD ' + json.dumps({'corp': c, 's': d.build(o, c, None)}, ensure_ascii=False)
    except Exception as e: return f'W fail {rid} {e!r}'[:200]
    return f'W none {c} {rid}'
if __name__ == '__main__':
    L = [(c, r) for c, r in NEW.items() if r] + [('01124188x'[:0], '20241118000189')]
    for f in ('dart.json', 'dart-past.json'):
        for s in json.load(open(f))['stocks']:
            c = s.get('check') or {}
            if not s['spac'] and s.get('result') and (c.get('rate') is None or c.get('floatQty') is None or not s['price']): L.append(('', s['id'][1:]))
    L = list(dict.fromkeys(L)); print('W n', len(L))
    with ProcessPoolExecutor(6) as p:
        for r in p.map(one, L): print(r, flush=True)
