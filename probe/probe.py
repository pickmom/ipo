import sys, json; sys.path.insert(0, 'tools')
import dart_sync as d
fs = [f for f in d.filings(bgn_de='20260301', end_de='20260525', pblntf_detail_ty='C001') + d.filings(bgn_de='20260301', end_de='20260525', pblntf_ty='C') if '신한제17호' in f['corp_name']]
code = fs[0]['corp_code']
for f in d.filings(corp_code=code, bgn_de='20260101', end_de='20261223'): print(f['rcept_dt'], f['report_nm'], f['rcept_no'])
for f in d.filings(corp_code=code, pblntf_ty='C', bgn_de='20260101', end_de='20261223'):
    if '실적' in f['report_nm']:
        t = d.document(f['rcept_no']); i = t.find('Ⅳ'); print('RES', len(t), t[i:i + 700])
