"""조사용(임시). 상장사의 실권주·일반공모 청약이 DART 공시에 어떻게 적히는지 살펴본다. 파일을 저장하지 않는다."""
import datetime as dt, json, os, re, sys
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
from dart_sync import KST, SHARES, call, document, filings

today = dt.datetime.now(KST).date()
D = lambda d: d.strftime('%Y%m%d')
print('== C 상세유형별 보고서 이름 (최근 60일)')
for k in range(1, 12):
    try:
        fs = filings(pblntf_detail_ty=f'C{k:03d}', bgn_de=D(today - dt.timedelta(days=60)), end_de=D(today))
        c = Counter(re.sub(r'\s+', '', f['report_nm']) for f in fs)
        print(f'C{k:03d}', len(fs), c.most_common(6))
    except Exception as e:
        print(f'C{k:03d}', e)

def span(kind, days):
    end, out = today, []
    begin = today - dt.timedelta(days=days)
    while end > begin:
        s = max(end - dt.timedelta(days=80), begin)
        out += filings(pblntf_detail_ty=kind, bgn_de=D(s), end_de=D(end))
        end = s - dt.timedelta(days=1)
    return out

fs = [f for f in span('C001', 400) + span('C005', 400) if re.search(SHARES, f['report_nm'].replace(' ', '')) and f['stock_code'].strip()]
corps = defaultdict(list)
for f in fs: corps[f['corp_code']].append(f)
print('== 지분증권 신고서를 낸 상장사', len(corps))

def one(item):
    code, l = item
    l.sort(key=lambda f: f['rcept_no'])
    try:
        j = call('estkRs.json', corp_code=code, bgn_de=D(today - dt.timedelta(days=400)), end_de=D(today))
        g = {x['title']: x['list'] for x in j.get('group', [])}
        t = document(l[-1]['rcept_no']) or document(l[0]['rcept_no'])
        return l, g, t, ''
    except Exception as e:
        return l, {}, '', str(e)

with ThreadPoolExecutor(4) as p: res = list(p.map(one, corps.items()))
n = 0
for l, g, t, err in res:
    ks = [k.get('slmthn', '') for k in g.get('증권의종류', [])]
    if err: print('!!', l[-1]['corp_name'], err); continue
    if '상장예비심사' in t and not re.search(r'실권주|구\s*주주', t): continue
    n += 1
    head = [(x.get('sbd'), x.get('pymd'), x.get('sband'), x.get('asand'), x.get('asstd')) for x in g.get('일반사항', [])]
    print(f"\n## {l[-1]['corp_name']} {l[-1]['corp_cls']} {l[-1]['stock_code']} | {l[0]['rcept_dt']}~{l[-1]['rcept_dt']} {len(l)}건 | {l[-1]['report_nm'].strip()} {l[-1]['rcept_no']}")
    print('  API방법', ks, [(k.get('slprc'), k.get('stkcnt')) for k in g.get('증권의종류', [])], '기일', head, '인수', [k.get('actnmn') for k in g.get('인수인정보', [])])
    print('  본문방법', Counter(re.sub(r'\s+', '', m[0]) for m in re.finditer(r'주주\s*배정\s*후\s*실권주\s*일반\s*공모|주주\s*우선\s*공모|일반\s*공모\s*(?:방식|증자)|제\s*3\s*자\s*배정|합병|주식의\s*포괄적\s*교환|분할', t)).most_common(4))
    seen = set()
    for pat in (r'실권주[^|]{0,30}일반\s*공모[^|]{0,12}청약[^|]{0,10}\|', r'일반\s*공모\s*(?:자)?\s*청약[^|]{0,14}\|', r'환불[^|]{0,30}\|', r'신주[^|]{0,14}상장[^|]{0,10}\|', r'확정\s*(?:신주\s*)?발행\s*가액?[^|]{0,8}\|'):
        c = 0
        for m in re.finditer(pat, t):
            s = t[max(0, m.start() - 45):m.end() + 60]
            if not re.search(r'\d', s) or s[40:80] in seen: continue
            seen.add(s[40:80]); print('   ', pat[:8], '>', s); c += 1
            if c == 2: break
print('\n합계', n)

print('== 소액공모')
for k in ('C009', 'C008', 'C007', 'C006', 'C004'):
    try: s = [f for f in span(k, 400) if '소액공모' in f['report_nm'].replace(' ', '')]
    except Exception as e: print(k, e); continue
    if not s: continue
    print(k, len(s), Counter(re.sub(r'\s+', '', f['report_nm']) for f in s).most_common(8), '상장사', sum(f['corp_cls'] in 'YK' for f in s))
    ex = [f for f in s if f['corp_cls'] in 'YK' and '지분증권' in f['report_nm'].replace(' ', '')] or [f for f in s if f['corp_cls'] in 'YK']
    mon = Counter(f['rcept_dt'][:6] for f in ex if '정정' not in f['report_nm']); print('  월별', sorted(mon.items()))
    for f in ex[:12]:
        t = document(f['rcept_no']); i = re.search(r'청약\s*(?:기일|일|기간)', t)
        print('  ', f['corp_name'], f['corp_cls'], f['rcept_dt'], f['report_nm'], f['rcept_no'], '|', t[i.start() - 200:i.start() + 300] if i else t[:200])
