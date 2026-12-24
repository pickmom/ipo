import sys, re; sys.path.insert(0, 'tools')
import dart_sync as d
R = {'한화6':'20261023000488','하나에어로':'20261113000458','케이엔알':'20240229001864','유라클':'20240809000621','한화5':'20250314001137','이지스':'20251205000422','채비':'20260424000220'}
def show(n, t):
    for m in list(re.finditer(r'청약\s*및\s*배정\s*현황', t))[:2]: print('##', n, len(t), t[m.start():m.start() + 1700].replace('\n', ' '))
    for m in list(re.finditer(r'균등', t))[:4]: print('EQ', n, t[max(0, m.start() - 150):m.start() + 350].replace('\n', ' '))
for n, r in R.items(): show(n, d.document(r))
for w, a, b in (('엠앤씨솔루션','20241201','20250131'),('스트라드비젼','20260601','20260731')):
    fs = [f for f in d.filings(bgn_de=a, end_de=b, pblntf_ty='C') if w in f['corp_name'] or '엠앤씨' in f['corp_name'] or '비젼' in f['corp_name']]
    for f in fs:
        print('F', f['corp_name'], f['rcept_dt'], f['report_nm'], f['rcept_no'])
        if '실적' in f['report_nm']: show(f['corp_name'], d.document(f['rcept_no']))
