import re, json, sys, time, dart_sync as D
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
T=[['d20231222000680', 6986.2], ['d20240129000170', 490.0], ['d20240129000246', 776.9916], ['d20240206000514', 341.8], ['d20240319000582', 788.0], ['d20240213001179', 392.0], ['d20240325000947', 5938.0], ['d20240321001952', 900.0], ['d20240305000170', 260.0], ['d20240405002873', 610.7], ['d20240419000699', 727.0], ['d20240502000419', 687.0], ['d20240503000406', 1204.9], ['d20240520000263', 6272.7], ['d20240530000961', 303.7], ['d20240614000294', 578.0], ['d20240710000686', 406.0], ['d20240610000370', 1033.0], ['d20240621000344', 171.0], ['d20240715000384', 434.7], ['d20240523000440', 476.0], ['d20240712000294', 1566.0], ['d20240710000438', 288.0], ['d20240826000451', 873.0], ['d20241106000331', 615.0], ['d20241129001313', 523.0], ['d20250102000182', 456.0], ['d20241213000457', 144.0], ['d20251001000684', 1794.0], ['d20260119000293', 256.0], ['d20260202000606', 635.4467], ['d20260625000626', 884.17]]
TWO={'E8': 831.2, '와이제이링크': 472, '한켐': 510, '더본코리아': 697, '위츠': 240, '엠앤씨솔루션': 1248, '동방메디컬': 704, '심플랫폼': 941, '한국피아이엠': 230, '리브스메드': 4397}
S={s['id']:s for f in('dart-past','dart') for s in json.load(open(f+'.json'))['stocks']}
jobs=[(S[i],w) for i,w in T]+[(s,TWO[s['name']]) for s in S.values() if s['name'] in TWO and not s['withdrawn']]
jobs=jobs[int(sys.argv[1])::10]
sq=lambda t:re.sub(r'\s*\|\s*','|',t)
def run(j):
    s,w=j
    try:
        first=s['id'][1:];day=first[:8]
        corp=next(f['corp_code'] for k in('C001','C005') for f in D.filings(pblntf_detail_ty=k,bgn_de=day,end_de=day) if f['rcept_no']==first)
        o=next(o for o in D.offerings(D.filings(corp_code=corp,pblntf_ty='C',bgn_de=day,end_de='20261229')) if o['reg'][0]['rcept_no']==first)
        q=w*1e8/s['price'];site=(s.get('check')or{}).get('floatQty')
        out=[f"##### {s['id']} {s['name']} price {s['price']} target {q:.0f} site {site}"]
        texts=[(f['rcept_no'],f['nm'],D.document(f['rcept_no'])) for f in (o['reg'][-4:] if len(o['reg'])<5 else [o['reg'][0]]+o['reg'][-3:])]
        for no,nm,t in reversed(texts):
            c=Counter();ex={};tot=Counter(D.num(m[1]) for m in re.finditer(r'상장\s*예정\s*(?:보통)?\s*주식\s*(?:총)?\s*수[^\d]{0,20}([\d,]{7,})',t))
            for m in re.finditer(r'(?<![\d,])\d{1,3}(?:,\s?\d{3}){1,3}(?![\d,])',t):
                v=D.num(m[0])
                if not(abs(v/q-1)<.012 or v==site): continue
                near=t[max(0,m.start()-700):m.start()+160]
                if '유통' not in near: continue
                c[v]+=1; ex.setdefault(v,sq(t[max(0,m.start()-130):m.start()+90]))
            out.append(f"-- {no} {nm} len {len(t)} total {tot.most_common(3)} cand {c.most_common(4)}")
            for v,_ in c.most_common(2): out.append(f"     {v}: {ex[v]}")
        r=D.document(o['res'][-1]['rcept_no']);out.append('planned '+str(D.result_of(r).get('planned')))
        return '\n'.join(out)
    except Exception as e: return f"##### {s['name']} ERR {type(e).__name__} {e}"
for j in jobs:
    a=time.time();print(run(j),flush=True);print('secs',round(time.time()-a),flush=True)
