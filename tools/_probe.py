import re, dart_sync as D
IDS='20241002000203 20250305000408 20251205000544 20260522000571 20260617000168 20261016000158 20261030000396'.split()
for i in IDS:
    t=D.document(i); print('=====',i,flush=True)
    for m in re.finditer(r'기간별\s*수요\s*예측\s*참여\s*내역',t):
        print('--',m.start(),re.sub(r'\s*\|\s*','|',t[m.start():m.start()+7500]))
