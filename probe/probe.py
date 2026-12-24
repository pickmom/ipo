import json, re, sys, time
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, 'tools')
import dart_sync as d
# 결과 자료가 비어 있는 종목은 접수번호를 따로 준다
EXTRA = {'엠앤씨솔루션': ('2024-12-10', '20241210000560'), '스트라드비젼': ('2026-06-24', '20260623000422')}
def one(a):
    f, s = a
    r = s.get('result') or {}
    if r: day, no = r['asOf'], re.search(r'rcpNo=(\d+)', r['url'])[1]
    elif s['name'] in EXTRA: day, no = EXTRA[s['name']]
    else: return None
    t0 = time.time()
    try: t = d.document(no)
    except Exception as e: return 'ERR ' + s['name'] + repr(e)[:90]
    t1 = time.time()
    res = d.result_of(t); planned = res.pop('planned', None)
    if not res: return 'EMPTY ' + s['name']
    out = {**res, **d.floats(res, planned, s), 'asOf': day, 'url': 'https://dart.fss.or.kr/dsaf001/main.do?rcpNo=' + no}
    return 'RES ' + json.dumps({'f': f, 'id': s['id'], 'dl': round(t1 - t0, 1), 'cpu': round(time.time() - t1, 1), 'result': out}, ensure_ascii=False)
ss = [(f, s) for f in ('dart.json', 'dart-past.json') for s in json.load(open(f))['stocks']]
with ThreadPoolExecutor(4) as p:
    for r in p.map(one, ss):
        if r: print(r, flush=True)
