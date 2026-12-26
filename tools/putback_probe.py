"""임시: 상장 종목 전체의 첫 신고서에서 환매청구권 표를 읽는다."""
import json, os, re
from concurrent.futures import ThreadPoolExecutor
import dart_sync as d
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
seen = {}
for f in ('dart.json', 'dart-past.json'):
    for s in json.load(open(os.path.join(R, f)))['stocks']:
        if not s.get('spac') and not s.get('withdrawn'): seen.setdefault(s['id'], s)
def one(s):
    out = []
    for no in dict.fromkeys([s['url'][-14:], s['id'][1:]]):
        try: t = d.document(no)
        except d.DartError as e: out.append(f'{no} ERR {e}'); continue
        rows = [m[1] for m in re.finditer(r'환매청구권\s*\|\s*부여사유[^¶]{0,60}?행사가격\s*\|(.{0,150})', t)]
        q = re.sub(r'\s+', '', t)
        cl = sorted(set(re.findall(r'(?:일반청약자의환매청구권은|행사가능기간\|?)상장일(?:부터|로부터)(\d+)개월', q)))
        out.append(f'{no} len={len(t)} T={rows} C={cl} R={sorted(set(re.findall("권리행사가격은?[^.]{0,40}?공모가격의([0-9]+)%", q)))}')
    return s, out
with ThreadPoolExecutor(4) as ex:
    for s, out in ex.map(one, seen.values()):
        for o in out: print('@@', s['name'], s.get('listing'), (s.get('demand') or {}).get('putback'), (s.get('demand') or {}).get('putbackMonths'), o, flush=True)
