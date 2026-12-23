"""price_sync.py의 계산 규칙 시험. 아래 숫자는 모두 지어낸 것이다."""
import datetime as dt
import price_sync as p


def row(d, code='900001', name='가나전자', mkt='KOSDAQ', o='1000', v='10'):
    return {'basDt': d, 'srtnCd': code, 'itmsNm': name, 'mrktCtg': mkt, 'mkp': o, 'hipr': '1200', 'lopr': '900', 'clpr': '1100', 'trqu': v, 'trPrc': '11000', 'vs': '100'}


assert p.key_of('가나 제1호기업인수목적 주식회사') == p.key_of('가나제1호스팩')
assert p.pick([row('20261201')], '가나 전자')['srtnCd'] == '900001'
assert p.pick([row('20261201', name='가나전자우')], '가나전자') is None
assert p.pick([row('20261201'), row('20261201', code='900002')], '가나전자') is None
assert p.pick([row('20261201', name='가나스팩12호'), row('20261201', code='900002', name='가나스팩11호')], '가나해피제12호스팩')['srtnCd'] == '900001'
assert p.pick([row('20261201', name='다라스팩12호')], '가나해피제12호스팩') is None
assert p.pick([row('20261201', name='가나스팩12호'), row('20261201', code='900002', name='가나제12호스팩')], '가나해피제12호스팩') is None

h = [row(f'202612{d:02}') for d in (8, 1, 2, 3, 4, 7)]
got = p.first_days(h, '2026-12-01')
assert [x['date'][-2:] for x in got] == ['01', '02', '03', '04', '07']
assert got[0] == {'date': '2026-12-01', 'open': 1000, 'high': 1200, 'low': 900, 'close': 1100, 'volume': 10, 'value': 11000}
assert p.first_days(h + [row('20261130')], '2026-12-01') is None, '전부터 거래된 종목은 쓰지 않는다'
assert p.first_days(h + [row('20261130', mkt='KONEX')], '2026-12-01'), '코넥스에서 옮긴 종목은 쓴다'
assert p.first_days([row('20261202')], '2026-12-01') is None, '상장일 자료가 없으면 비워 둔다'
assert p.day(row('20261201', o='0', v='0')) == {'date': '2026-12-01', 'halt': True}

T = dt.date(2026, 12, 23)
S = lambda n, l, **k: {'name': n, 'listing': l, **k}
assert [s['name'] for s in p.targets([S('가', '2026-12-22'), S('나', '2026-12-23'), S('다', ''), S('라', '2026-12-01', withdrawn=True), S('가', '2026-12-22')], [], T)] == ['가']
assert p.targets([S('가', '2026-10-01')], [{'name': '가', 'listing': '2026-10-01', 'days': [0] * 5}], T) == []
assert p.targets([S('가', '2026-12-10')], [{'name': '가', 'listing': '2026-12-10', 'days': [0] * 5}], T)
print('ok')
