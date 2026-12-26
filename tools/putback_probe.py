"""임시: 환매청구권 조항 원문을 로그로 내어 기간, 가격, 조건을 확인한다."""
import json, os, re
import dart_sync as d
seen = {}
for f in ('dart.json', 'dart-past.json'):
    for s in json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), f)))['stocks']:
        if s.get('spac') or s.get('withdrawn') or not s.get('price') or (s.get('demand') or {}).get('putback') is False:
            continue
        seen.setdefault(s['id'], s)
for s in seen.values():
    for no in dict.fromkeys([s['id'][1:], s['url'][-14:]]):
        try:
            t = d.document(no)
        except d.DartError as e:
            print('@@', s['name'], no, 'ERR', e, flush=True); continue
        spans = []
        for m in re.finditer(r'환매\s*청구권|권리\s*행사\s*가격|100분의\s*90', t):
            a, b = max(0, m.start() - 250), m.end() + 450
            if spans and a <= spans[-1][1]: spans[-1][1] = b
            else: spans.append([a, b])
        print('@@', s['name'], s['listing'], no, len(t), len(spans), flush=True)
        seen_txt = set()
        for a, b in spans:
            x = t[a:b]
            if x[250:500] in seen_txt: continue
            seen_txt.add(x[250:500])
            print('##', x[:3500], flush=True)
