import base64, gzip, json, os, re, sys
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
import dart_sync as D
PAT = r'기술\s*(?:성|력)?\s*(?:및\s*사업성\s*)?평가|전문\s*평가|평가\s*등급|미실현|성장성\s*추천|사업\s*모델\s*(?:기반|특례|평가)|사업모델기업|기술성장|기술\s*특례|혁신기술|초격차|유니콘|시장\s*평가\s*우수|환매\s*청구권|제10조의3'
def cut(t):
    sp = []
    for m in re.finditer(PAT, t):
        a, b = max(0, m.start() - 260), m.end() + 320
        if sp and a <= sp[-1][1]: sp[-1][1] = b
        else: sp.append([a, b])
    return [t[a:b] for a, b in sp]
def one(s):
    ids = list(dict.fromkeys([s['id'][1:]] + [re.search(r'rcpNo=(\d+)', u)[1] for u in (s['url'], (s.get('demand') or {}).get('url', s['url']))]))
    out = {}
    for i in ids:
        try: t = D.document(i); out[i] = [len(t), cut(t)]
        except Exception as e: out[i] = [0, [str(e)]]
    return s['name'], out
st = [s for p in (D.OUT, D.PAST) for s in json.load(open(p, encoding='utf-8'))['stocks'] if not s['spac'] and not s['withdrawn']]
with ThreadPoolExecutor(6) as ex: got = dict(ex.map(one, st))
b = base64.b64encode(gzip.compress(json.dumps(got, ensure_ascii=False).encode())).decode()
for i in range(0, len(b), 4000): print('@@' + b[i:i + 4000])
