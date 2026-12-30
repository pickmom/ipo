import re, json, sys, time, signal, faulthandler, dart_sync as D
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
T=[['d20240129000246', 776.9916], ['d20240206000514', 341.8], ['d20240319000582', 788.0], ['d20240325000947', 5938.0], ['d20240321001952', 900.0], ['d20240503000406', 1204.9], ['d20240520000263', 6272.7], ['d20240530000961', 303.7], ['d20240710000686', 406.0], ['d20240610000370', 1033.0], ['d20240710000438', 288.0], ['d20240826000451', 873.0], ['d20241106000331', 615.0], ['d20250102000182', 456.0], ['d20241213000457', 144.0]]
TWO={'E8':831.2,'와이제이링크':472,'위츠':240,'엠앤씨솔루션':1248}
S={s['id']:s for f in('dart-past','dart') for s in json.load(open(f+'.json'))['stocks']}
jobs=[(S[i],w) for i,w in T]+[(s,TWO[s['name']]) for s in S.values() if s['name'] in TWO and not s['withdrawn']]
n=int(sys.argv[1]);print('jobs',len(jobs));jobs=jobs[n:n+1]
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
faulthandler.dump_traceback_later(70,exit=True)
for j in jobs: print(run(j),flush=True)
if n==0:
    d=D.document('20240614000000') if 0 else D.document(S['d20240419000699']['check']['url'][-14:])
    k=d.find('정정 후',60000)
    for m in re.finditer(r'유통\s*가능',d[74000:]): print('HAN',74000+m.start(),sq(d[74000+m.start()-120:74000+m.start()+60]))
