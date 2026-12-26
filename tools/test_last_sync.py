import datetime as dt
import last_sync as l

x = {'name': '가', 'listing': '2026-01-01', 'code': 'A', 'date': '2026-01-05', 'close': 1000}
row = lambda close, vs, d='20260106', mkp='1', trqu='1': {'basDt': d, 'clpr': str(close), 'vs': str(vs), 'mkp': mkp, 'trqu': trqu}
assert l.step(x, row(1100, 100)) == {**x, 'date': '2026-01-06', 'close': 1100}
half = l.step(x, row(520, 20))
assert half['factor'] == .5 and l.step(half, row(540, 20, '20260107'))['factor'] == .5, '한 번 바뀐 비율은 이어진다'
assert l.step(half, row(270, 10, '20260107'))['factor'] == .25
assert l.step(x, row(1000, 0, mkp='0', trqu='0'))['halt'] is True and 'halt' not in l.step({**x, 'halt': True}, row(1000, 0))
assert l.step(x, row(0, 0)) == x
assert l.days('2026-01-02', dt.date(2026, 1, 7)) == ['20260105', '20260106'] and l.days('2026-01-06', dt.date(2026, 1, 7)) == []
print('최근 주가 시험 통과')
