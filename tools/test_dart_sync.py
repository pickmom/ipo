"""실제 공시가 아니라 공시 서식을 흉내 낸 자료로 규칙을 시험한다."""
import dart_sync as d

assert d.dates('2026년 12월 09일 ~ 2026년 12월 10일') == ['2026-12-09', '2026-12-10']
assert d.dates('2026년 12월 9일 ~ 10일') == ['2026-12-09', '2026-12-10']
assert d.dates('2026.11.17 ~ 2026.11.18') == ['2026-11-17', '2026-11-18']
assert d.dates('2026년 12월 31일 ~ 2027년 1월 4일') == ['2026-12-31', '2027-01-04']
assert d.dates('2026-12-14') == ['2026-12-14'] and d.dates('-') == [] and d.dates(None) == []
assert [d.broker(x) for x in ('한국투자증권(주)', '비엔케이투자증권 주식회사', '㈜우리투자증권', '엔에이치투자증권', '가나증권')] == ['한국', 'BNK', '우리투자', 'NH', '가나']
assert d.band_of('희망공모가액 10,000원 ~ 13,000원 희망공모가 밴드 10,000 ~ 13,000원 희망공모가액 9,000원~12,000원') == (10000, 13000)
assert d.band_of('희망공모가액 10,000원 ~ 13,000원 희망공모가액 9,000원~12,000원') is None
assert d.listing_of('나. 증권 상장예정일 | 2026년 12월 21일 | 상장일 : 2026.12.21', '2026-12-14') == '2026-12-21'
assert d.listing_of('상장일 2026년 12월 21일 상장일 2026년 12월 22일', '2026-12-14') == ''
assert d.listing_of('상장일 2026년 12월 01일', '2026-12-14') == ''

f = lambda n, day, nm: {'rcept_no': f'202612{day:02}00000{n}', 'rcept_dt': f'202612{day:02}', 'report_nm': nm, 'corp_name': '인터엑스'}
R1, R2 = f(1, 1, '증권신고서(지분증권)'), f(2, 8, '[발행조건확정]증권신고서(지분증권)')
RES, OFF = f(3, 14, '증권발행실적보고서'), f(4, 9, '철회신고서')
BODY = '상장예비심사 신규상장 희망공모가액 10,000원 ~ 13,000원 확정공모가액 8,000원 초과청약금은 주금납입기일에 환불합니다.'
T = '증권의 종류 | 증권수량 | 액면가액 | 모집(매출)가액 | 모집(매출)총액 | 모집(매출)방법 | 기명식 보통주 | %s | 500 | %s | %s | 일반공모 | 청약기일 | 납입기일 | 청약공고일 | 2026년 12월 %s일 ~ 2026년 12월 %s일 | 2026년 12월 14일 | 2026년 12월 09일 | '
FIX = '(주1) 정정 전 ' + T % ('3,000,000', '10,000', '30,000,000,000', '07', '08') + '(주1) 정정 후 ' + T % ('2,400,000', '8,000', '19,200,000,000', '09', '10') + '협의하여 결정한 확정공모가액인 8,000원 기준입니다. '
docs = {R1['rcept_no']: BODY, R2['rcept_no']: FIX + BODY, RES['rcept_no']: '증권 상장일 2026년 12월 21일'}
def api(path, **k):
    r = {'rcept_no': R2['rcept_no']}
    return {'group': [{'title': '일반사항', 'list': [{**r, 'sbd': '2026년 12월 09일 ~ 2026년 12월 10일', 'pymd': '2026년 12월 14일'}]},
                      {'title': '증권의종류', 'list': [{**r, 'slprc': '8,000'}]},
                      {'title': '인수인정보', 'list': [{**r, 'actnmn': '한국투자증권'}, {**r, 'actnmn': '비엔케이투자증권'}]}]}
go = lambda fs, dd=docs, a=api, old=None: d.build(d.offerings(fs)[-1], '1', old, dd.get, a)
s = go([R1, R2, RES])
assert (s['subStart'], s['subEnd'], s['refund'], s['listing'], s['low'], s['high'], s['price'], s['brokers'], s['notes']) == \
    ('2026-12-09', '2026-12-10', '2026-12-14', '2026-12-21', 10000, 13000, 8000, '한국/BNK', [])
s = go([R1, R2, OFF])
assert s['withdrawn'] and s['refund'] == s['listing'] == '' and s['price'] is None and s['low'] == 10000
# 환불 문구가 없으면 납입일을 환불일로 넘겨짚지 않는다
s = go([R1, R2], {k: v.replace('환불', '') for k, v in docs.items()})
assert s['refund'] == '' and s['notes']
assert d.refund_of('초과 청약증거금이 있는 경우 이를 환불일(2026년 10월 07일)에 반환합니다', '2026-10-07') == '2026-10-07'
assert d.refund_of('초과분은 납입일( 2026년 12월 04일 )에 반환합니다', '2026-12-04') == '2026-12-04'
assert d.period_of(FIX) == ('2026-12-09', '2026-12-10', '2026-12-14')
assert d.final_price(FIX) == 8000 and d.final_price(FIX.replace('19,200,000,000', '19,200,000,001')) is None
assert len(d.offerings([{**R1, 'report_nm': '[첨부추가]증권신고서(지분증권)'}, R2, RES])) == 1
# 유상증자는 싣지 않는다
assert go([R1, R2], {k: '주주배정 유상증자' for k in docs}) is None
# 자료가 비면 날짜도 비운다
s = go([R1, R2], {k: BODY for k in docs}, a=lambda *_, **k: {})
assert s['subStart'] == s['refund'] == '' and s['notes']
assert len(d.offerings([R1, OFF, f(5, 20, '증권신고서(지분증권)')])) == 2
print('DART 읽기 시험 통과')
