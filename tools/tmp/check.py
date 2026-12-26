import re,sys,os,json
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,os.path.join(os.path.dirname(__file__),'..'))
import dart_sync as D
fs=D.filings(pblntf_ty='C',bgn_de='20261214',end_de='20261226')
N=['태석광학','제이앤티지','이나인페이','씨아이에스케미칼','비앤비코리아','범한메카텍','피지티','비엔케이']
code={}
for f in fs:
    if any(n in f['corp_name'] for n in N): print('공시',f['corp_name'],f['rcept_dt'],f['rcept_no'],f['report_nm'],f.get('rm')); code[f['corp_name']]=f['corp_code']
for n,c in code.items():
    if '태석' in n:
        j=D.call('estkRs.json',corp_code=c,bgn_de='20261101',end_de='20261226'); print(json.dumps(j.get('group'),ensure_ascii=False)[:2500])
R={'태석광학':'20261215000287','제이앤티지':'20261215000498','이나인페이':'20261221000229','씨아이에스케미칼':'20261216000154','비앤비코리아':'20261223000712','범한메카텍':'20261224000178','피지티':'20261216000283'}
K={'태석광학':['최소청약','최소 청약','20,200원 '],'제이앤티지':['최소청약','최소 청약','매출액은 20','91,1'],'이나인페이':['최소청약','최소 청약'],'씨아이에스케미칼':['최소청약','최소 청약','기술평가 결과','영업손실은','3분기 누적 영업','6,000원','블랙매스'],'비앤비코리아':['최소청약','최소 청약','73.2','31,9','영업이익은','70,000원','미스트','캡슐'],'범한메카텍':['최소청약','최소 청약','공모희망가','28,000원','환매청구권을','64,5','64,6','당기순손실','185.33','이익미실현'],'피지티':['최소청약','최소 청약','47,46','40,14','3분기 누적 매출','영업손실','18,000원']}
with ThreadPoolExecutor(4) as p: T=dict(zip(R,p.map(D.document,R.values())))
for n,t in T.items():
    t=re.sub(r'\s+',' ',t); print('=====',n,len(t))
    for k in ['청약기일 |','수요예측 일시 |']+K[n]:
        at=[m.start() for m in re.finditer(re.escape(k),t)]; print(f'-- {k} ({len(at)})')
        for i in at[:2]: print('   ',t[max(0,i-80):i+170])
