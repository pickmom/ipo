import sys, re; sys.path.insert(0, 'tools')
import dart_sync as d
for n, r in {'이지스':'20251205000422','엠앤씨':'20241210000560'}.items():
    t = d.document(r); i = t.find('세부')
    if n == '이지스':
        print('ZZ', n, t[i:i + 5500].replace('\n', ' '))
    else:
        for m in re.finditer(r'청약단위', t): print('ZZ', n, t[max(0, m.start() - 260):m.start() + 420].replace('\n', ' '))
        for m in re.finditer(r'\|\s*(?:합\s*계|총\s*계|계|소\s*계)\s*\|', t): print('ZZ sum', t[m.start():m.start() + 170].replace('\n', ' '))
        for m in re.finditer(r'주\d\)[^|]*\|[^|]*(?:균등|청약건수)[^|]*', t): print('ZZ note', m[0][:500])
