import re,sys,os
sys.path.insert(0,os.path.join(os.path.dirname(__file__),'..'))
import dart_sync as D
R={'태석광학':'20261215000287','제이앤티지':'20261215000498','이나인페이':'20261221000229','씨아이에스케미칼':'20261216000154','비앤비코리아':'20261223000712','범한메카텍':'20261224000178','피지티':'20261216000283'}
for n,r in R.items():
    print('=====',n,r)
    try: t=D.document(r)
    except Exception as e: print('ERR',type(e).__name__,e); continue
    t=re.sub(r'\s+',' ',t if isinstance(t,str) else ' '.join(t)); print('길이',len(t))
    for k in ['기술성장기업','기술특례','전문평가기관','평가등급','BBB','A등급','등급을 통보','등급을 획득','등급을 부여','환매청구권','소부장','소재·부품','이익미실현','상장요건','상장 요건']:
        at=[m.start() for m in re.finditer(re.escape(k),t)]
        print(f'-- {k} ({len(at)})')
        for i in at[:2]: print('   ',t[max(0,i-110):i+170])
