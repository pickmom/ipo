import re, json, dart_sync as D
from concurrent.futures import ThreadPoolExecutor
S=list({s['id']:s for f in('dart-past','dart') for s in json.load(open(f+'.json'))['stocks'] if not s['spac'] and s.get('listing') and not s['withdrawn']}.values())
rc=lambda x:x['url'][-14:]
sq=lambda t:re.sub(r'\s*\|\s*','|',t)
def flt(s):
    t=D.document(rc(s['check'])); out=[f"##### {s['id']} {s['name']} price {s['price']} listed {s['demand'].get('listed')} len {len(t)}"]
    seen=-999;k=0
    for m in re.finditer(r'유통\s*가능',t):
        near=t[max(0,m.start()-350):m.start()+350]
        if m.start()-seen<700 or not re.search(r'\d{1,3}(,\d{3}){2}',near): continue
        seen=m.start();k+=1;out.append(f'-- {m.start()} '+sq(near))
        if k>=7: break
    # 합계 줄
    for m in list(re.finditer(r'\|\s*(?:합\s*계|총\s*계|소\s*계)\s*\|',t)):
        h=t[max(0,m.start()-5000):m.start()]
        if re.search(r'유통\s*가능',h) and re.search(r'매각\s*제한|유통\s*제한|보호\s*예수|의무\s*보유',h): out.append(f'== {m.start()} '+sq(t[m.start():m.start()+260]))
    return '\n'.join(out[:22])
def rate(s):
    t=D.document(rc(s['check']));return f"##### 경쟁률 {s['id']} {s['name']}\n"+'\n'.join(sq(t[m.start()-900:m.start()+260]) for m in list(re.finditer(r'경쟁률[^|]{0,12}\|',t))[:4])
def lock(s):
    t=D.document(rc(s['result']));return f"##### 최종확약 {s['id']} {s['name']}\n"+'\n'.join(sq(t[m.start()-200:m.start()+1600]) for m in list(re.finditer(r'확약\s*기간|의무\s*보유\s*확약',t))[:3])
jobs=[(flt,s) for s in S if not (s.get('check')or{}).get('floatQty') and s.get('demand')]+[(flt,s) for s in S if s['name'] in('E8','와이제이링크','더본코리아','엠앤씨솔루션','심플랫폼','한국피아이엠','위츠')]
jobs+=[(rate,s) for s in S if s['name'] in('인투셀','아우토크립트','에임드바이오')]+[(lock,s) for s in S if s['name'] in('미트박스','데이원컴퍼니','로킷헬스케어')]
with ThreadPoolExecutor(5) as p:
    for r in p.map(lambda j:j[0](j[1]),jobs): print(r,flush=True)
