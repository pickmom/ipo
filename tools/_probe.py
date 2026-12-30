import re, json, sys, os, threading, dart_sync as D
N=['아이씨티케이','아이엠비디엑스','아이언디바이스','클로봇','엔젤로보틱스','아이에스티이','시프트업','이엔셀']
S={s['name']:s for f in('dart-past','dart') for s in json.load(open(f+'.json'))['stocks'] if not s['withdrawn']}
s=S[N[int(sys.argv[1])]];sq=lambda t:re.sub(r'\s*\|\s*','|',t)
first=s['id'][1:];day=first[:8]
corp=next(f['corp_code'] for k in('C001','C005') for f in D.filings(pblntf_detail_ty=k,bgn_de=day,end_de=day) if f['rcept_no']==first)
o=next(o for o in D.offerings(D.filings(corp_code=corp,pblntf_ty='C',bgn_de=day,end_de='20261229')) if o['reg'][0]['rcept_no']==first)
print('#####',s['name'],s['price'],flush=True)
def one(f):
    t=D.document(f['rcept_no']);out=[];last=-9999
    for m in re.finditer(r'이후 유통물량 출회에 따른 위험|유통가능주식수 및 대규모|상장직?후 유통가능|유통가능\s*(?:주식|물량)?\s*(?:합계|소계)|상장예정주식수?',t):
        if m.start()-last<1800: continue
        w=sq(t[m.start():m.start()+1900])
        if len(re.findall(r'\d,\d{3},\d{3}|\d{3},\d{3}\|',w))<3: continue
        last=m.start();out.append(f'  @{m.start()} '+w)
    print(f'-- {f["rcept_no"]} {f["nm"]} {len(t)}\n'+'\n'.join(out[:5]),flush=True)
T=[threading.Thread(target=one,args=(f,),daemon=True) for f in o['reg'][-3:]]
[x.start() for x in T];[x.join(100/len(T)) for x in T]
sys.stdout.flush();os._exit(0)
