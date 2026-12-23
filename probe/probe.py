import sys, re, collections
sys.path.insert(0, 'tools')
import dart_sync as d
from concurrent.futures import ThreadPoolExecutor

W = [(r'(?:유통\s*(?:가능|제한)|의무\s*보유|매각\s*제한|보호\s*예수)[^|]{0,40}(?:기간|주식수)[^|]{0,20}\|', 3500, 1), (r'(?:환불|반환)', 100, 5)]
def show(r):
    t = d.document(r); out = [f'##### {r} {len(t)} {t[:90]}']
    for p, n, k in W:
        ms = list(re.finditer(p, t)); out.append(f'-- {p[:20]} x{len(ms)}: ' + ' / '.join(sorted({m[0][:50] for m in ms})[:30]))
        out += [f'@{m.start()} ' + t[max(0, m.start() - 300):m.start() + n] for m in ms[:k]]
    ms = [m.start() for m in re.finditer(r'상장\s*(?:일로부터|후|일부터)\s*\d+\s*(?:개월|년)\s*\|', t)]
    out.append(f'-- 기간칸 x{len(ms)}: {ms[:60]}')
    if ms: out += ['@@ ' + t[max(0, ms[0] - 1200):ms[0] + 2500]]
    return '\n'.join(out)
with ThreadPoolExecutor(6) as p:
    for x in p.map(show, ['20261118000343', '20261118000136', '20261113001531', '20261211000401', '20261208000137', '20261210000521']):
        print(x)
