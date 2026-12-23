import sys, re, collections
sys.path.insert(0, 'tools')
import dart_sync as d
from concurrent.futures import ThreadPoolExecutor
NAMES = ['인터엑스', '제논', '엔키화이트햇', '다비오', '데스틴파워', 'KTE', '이노보테라퓨틱스', '엠디에스코리아']
for kw in ({'pblntf_detail_ty': 'C001'}, {'pblntf_detail_ty': 'C001', 'sort': 'crp'}):
    j = d.call('list.json', bgn_de='20261004', end_de='20261223', page_no=1, page_count=100, **kw)
    print(kw, j.get('total_count'), j.get('total_page'), len(j['list']))
    fs = d.filings(bgn_de='20261004', end_de='20261223', **kw)
    print(' got', len(fs), 'uniq', len({f['rcept_no'] for f in fs}), 'corps', len({f['corp_code'] for f in fs}), {n: [(f['rcept_no'], f['report_nm'], f['corp_code'], f['rm']) for f in fs if f['corp_name'] == n][:9] for n in NAMES})
codes = {'인터엑스': '', '제논': '01950720', '엔키화이트햇': '01795859'}
for n, c in codes.items():
    if c:
        fs = d.filings(corp_code=c, pblntf_ty='C', bgn_de='20260701', end_de='20261223')
        print(n, [(f['rcept_no'], f['report_nm'], f['rm']) for f in fs], len(d.offerings(fs)))
        j = d.call('estkRs.json', corp_code=c, bgn_de='20260801', end_de='20261223')
        for t, rows in d.groups(j).items():
            if t.replace(' ', '') in ('일반사항', '증권의종류', '인수인정보'):
                print('  ', t, [{k: r.get(k) for k in ('rcept_no', 'sbd', 'pymd', 'slprc', 'actnmn')} for r in rows])
W = [(r'1\.\s*공모\s*개요', 700, 4), (r'확정\s*공모\s*가액[^\d|]{0,40}[\d,]{3,}\s*원', 120, 6), (r'(?:매각\s*제한|의무\s*보유|유통\s*제한)[^|]{0,20}기간', 2500, 3)]
def show(r):
    t = d.document(r); out = [f'##### {r} {len(t)} {t[:90]}']
    for p, n, k in W:
        ms = list(re.finditer(p, t)); out.append(f'-- {p[:20]} x{len(ms)}')
        out += [f'@{m.start()} ' + t[max(0, m.start() - 120):m.start() + n] for m in ms[:k]]
    return '\n'.join(out)
with ThreadPoolExecutor(6) as p:
    for x in p.map(show, ['20261211000401', '20261130001191', '20261208000137', '20261211000512', '20261210000521', '20261130001296', '20261208000291', '20261214000462']):
        print(x)
