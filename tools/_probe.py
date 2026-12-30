import re, json, sys, os, threading, dart_sync as D
N=['아이엠비디엑스','HD현대마린솔루션','아이씨티케이','시프트업','넥스트바이오메디컬','아이언디바이스','클로봇','E8','엔젤로보틱스','아이에스티이','전진건설로봇','와이제이링크','엠앤씨솔루션']
S={s['name']:s for f in('dart-past','dart') for s in json.load(open(f+'.json'))['stocks'] if not s['withdrawn']}
s=S[N[int(sys.argv[1])]];sq=lambda t:re.sub(r'\s*\|\s*','|',t)
first=s['id'][1:];day=first[:8]
corp=next(f['corp_code'] for k in('C001','C005') for f in D.filings(pblntf_detail_ty=k,bgn_de=day,end_de=day) if f['rcept_no']==first)
o=next(o for o in D.offerings(D.filings(corp_code=corp,pblntf_ty='C',bgn_de=day,end_de='20261229')) if o['reg'][0]['rcept_no']==first)
print('#####',s['name'],s['price'],[f['rcept_no']+f['nm'][:9] for f in o['reg']],flush=True)
def one(f):
    t=D.document(f['rcept_no']);out=[];last=-9999
    for m in re.finditer(r'유통\s*(?:이\s*)?가능',t):
        near=t[max(0,m.start()-260):m.start()+170]
        if m.start()-last<330 or not re.search(r'\d,\d{3},\d{3}\s*주[^|]{0,60}\d%|\d%[^|]{0,50}\d,\d{3},\d{3}\s*주|합계',near): continue
        last=m.start();out.append(f'  {m.start()} '+sq(near))
    print(f'-- {f["rcept_no"]} {f["nm"]} {len(t)}\n'+'\n'.join(out[:9]),flush=True)
def res():
    r=D.result_of(D.document(o['res'][-1]['rcept_no']));print('planned',r.get('planned'),r.get('alloc'),flush=True)
T=[threading.Thread(target=one,args=(f,),daemon=True) for f in o['reg']]+[threading.Thread(target=res,daemon=True)]
[x.start() for x in T];[x.join(100/len(T)) for x in T]
sys.stdout.flush();os._exit(0)
