import re, dart_sync as D
IDS='20241002000203 20250124000579 20250228005603 20250305000408 20251205000544 20260522000571 20260617000168 20261016000158 20261030000396'.split()
for i in IDS:
    t=D.document(i); print('=====',i,len(t),D.demand_of(t),D.pledges_of(t) and D.pledges_of(t)[:2],[(len(r),v) for r,v in D.held_tables(t)])
    last=-9999
    for m in re.finditer(r'(?:미\s*확약|확약\s*없음|미\s*제시)[^|]{0,20}\|',t):
        if m.start()-last<1500: continue
        last=m.start(); print('--',m.start(),t[max(0,m.start()-1500):m.start()+900])
