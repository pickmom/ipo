"""공시 서식을 흉내 낸 자료로 실권주 일정 읽는 규칙을 시험한다."""
import rights_sync as r

T1 = '2027년 01월 21일 ~ 2027년 01월 22일 | 구주주 청약 및 초과청약 | - | 2027년 01월 25일 | 일반공모 청약 공고 | 홈페이지 | 2027년 01월 26일 ~ 01월 27일 | 일반공모 청약 | - | 2027년 01월 29일 | 환불 및 주금납입 | - | 2027년 02월 16일 | 신주상장 예정일 | '
assert r.public_days(T1, '2027-01-22', '2027-01-29') == ('2027-01-26', '2027-01-27')
assert r.one_day(r.near(T1, r.NEW, '2027-01-30', '2027-03-10')) == '2027-02-16'
T2 = '구주주 청약 | 2026-12-18 ~ 2026-12-21 | 실권주 일반공모 청약공고 | 2026-12-22 | 실권주 일반공모 청약 | 2026-12-23 ~ 2026-12-24 | 납입 | 2026-12-29 | '
assert r.public_days(T2, '2026-12-21', '2026-12-29') == ('2026-12-23', '2026-12-24')
# 정정 전의 옛 날짜는 납입일 범위를 벗어나 버려지고, 서로 다른 두 기간이 남으면 비운다
assert r.public_days('2026-09-15 ~ 2026-09-16 | 일반공모 청약 | - | ' + T2, '2026-12-21', '2026-12-29') == ('2026-12-23', '2026-12-24')
assert r.public_days(T2 + '2026-12-24 ~ 2026-12-28 | 일반공모 청약 | - | ', '2026-12-21', '2026-12-29') is None
assert r.fixed_price('확정발행가액 | 9,940원 | Max') == 9940 and r.fixed_price('확정 발행가액 | 9,940원 | 확정 발행가액 | 9,000원 |') is None

f = lambda n, day, nm: {'rcept_no': f'202701{day:02}00000{n}', 'rcept_dt': f'202701{day:02}', 'report_nm': nm, 'corp_name': '가나전자', 'stock_code': '000001'}
R1, R2, OFF = f(1, 2, '증권신고서(지분증권)'), f(2, 18, '[발행조건확정]증권신고서(지분증권)'), f(3, 19, '철회신고서')
docs = {R1['rcept_no']: T1, R2['rcept_no']: '확정 발행가액 | 9,000원 | '}
def api(how, no=R1['rcept_no']):
    return lambda path, **k: {'group': [{'title': '일반사항', 'list': [{'rcept_no': no, 'sbd': '2027년 01월 21일 ~ 2027년 01월 22일', 'pymd': '2027년 01월 29일'}]},
        {'title': '증권의종류', 'list': [{'rcept_no': no, 'slmthn': how, 'slprc': '9,120', 'stkcnt': '100'}]}, {'title': '인수인정보', 'list': [{'rcept_no': no, 'actnmn': '키움증권'}]}]}
go = lambda fs, how='주주배정후 실권주 일반공모', name='가나전자': r.build('1', name, fs, docs.get, api(how))
s = go([R1, R2])
assert (s['subStart'], s['subEnd'], s['refund'], s['listing'], s['price'], s['fixed'], s['brokers'], s['more']) == ('2027-01-26', '2027-01-27', '2027-01-29', '2027-02-16', 9000, True, '키움', 'rights')
s = go([R1]); assert (s['price'], s['fixed'], s['withdrawn'], s['hold']) == (9120, False, False, False)
assert go([R1, OFF])['withdrawn'] and go([{**R1, 'report_nm': '[정정제출요구]증권신고서(지분증권)'}])['hold']
s = go([R1], '일반공모'); assert (s['more'], s['subStart'], s['subEnd']) == ('pub', '2027-01-21', '2027-01-22')
assert go([R1], '제3자배정') is None and go([R1], '주주배정') is None and go([R1], name='하나36호스팩') is None
docs[R1['rcept_no']] = '상장예비심사 신규상장 ' + T1
assert go([R1], '일반공모') is None  # 새로 상장하는 공모주는 dart.json이 맡는다
print('실권주 규칙 시험 통과')
