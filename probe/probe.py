import re, sys
sys.path.insert(0, 'tools')
import dart_sync as d
for r in ('20240115000350', '20240115000371', '20241105000130'):
    t = d.document(r)
    for m in list(re.finditer(r'확약\s*기간', t))[:8]: print('LK', r, t[max(0, m.start() - 200):m.start() + 1100].replace('\n', ' '))
