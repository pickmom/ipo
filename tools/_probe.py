import re, json, sys, os, threading, dart_sync as D
N=['아이씨티케이','아이엠비디엑스','아이언디바이스','클로봇','넥스트바이오메디컬','아이에스티이','시프트업','이엔셀']
S={s['name']:s for f in('dart-past','dart') for s in json.load(open(f+'.json'))['stocks'] if not s['withdrawn']}
s=S[N[int(sys.argv[1])]];sq=lambda t:re.sub(r'\s*\|\s*','|',t)
first=s['id'][1:];day=first[:8]
corp=next(f['corp_code'] for k in('C001','C005') for f in D.filings(pblntf_detail_ty=k,bgn_de=day,end_de=day) if f['rcept_no']==first)
o=next(o for o in D.offerings(D.filings(corp_code=corp,pblntf_ty='C',bgn_de=day,end_de='20261229')) if o['reg'][0]['rcept_no']==first)
print('#####',s['name'],s['price'],flush=True)
def one(f):
    t=D.document(f['rcept_no']);import collections
    c=collections.Counter(m.group(0) for m in re.finditer(r'(?:58,\d{3},\d{3}|8,00\d,\d{3})\s*주?',t))
    print(f'-- {f["rcept_no"]} {f["nm"]} {len(t)}',c.most_common(6),flush=True)
T=[threading.Thread(target=one,args=(f,),daemon=True) for f in o['reg'][-3:]]
[x.start() for x in T];[x.join(100/len(T)) for x in T]
sys.stdout.flush();os._exit(0)
