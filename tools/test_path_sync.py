"""path_sync.py의 계산 규칙 시험."""
import datetime as dt
import path_sync as s

day = lambda d, c, f=1, o=1: {'date': d, 'open': o, 'close': c, 'volume': 1, 'factor': f, 'shares': 1}
start = dt.date(2026, 12, 1)
hist = [day((start + dt.timedelta(days=i)).isoformat(), 100 + i) for i in range(60)]
assert len(s.path(hist, '2026-12-01')['dates']) == 31          # 월말이 20거래일보다 늦으면 월말까지
late = hist[23:]
assert len(s.path(late, '2026-12-24')['dates']) == 21          # 20거래일이 더 늦으면 거기까지
h = [day('2026-12-01', 100), day('2026-12-02', 50, .5), day('2026-12-03', 50, 1, None)]
assert s.path(h, '2026-12-01') == {'dates': ['2026-12-01', '2026-12-02', '2026-12-03'], 'close': [100, 50, 50], 'factor': {'1': .5}, 'stop': [2]}
assert s.month_end('2026-12-24') == dt.date(2026, 12, 31) and s.month_end('2026-02-03') == dt.date(2026, 2, 28)
x = {'listing': '2026-11-20', 'dates': ['d'] * 21, 'close': [1] * 21}
assert s.full(x, dt.date(2026, 12, 30)) and not s.full(x, dt.date(2026, 12, 5)) and not s.full({**x, 'dates': ['d'] * 9}, dt.date(2026, 12, 30))
x = {'name': '가', 'listing': '2026-12-21', 'days': [{'date': '2026-12-21', 'close': 100}, {'date': '2026-12-22', 'close': 90}]}
cal = ['2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24']
assert s.known(x, None, {'date': '2026-12-24', 'close': 80}, cal)['close'] == [100, 90, None, 80]      # 23일이 비면 자리를 남긴다
assert s.known(x, None, {'date': '2026-12-23', 'close': 80}, cal)['close'] == [100, 90, 80, None]
assert s.known(x, None, {'date': '2026-12-23', 'close': 45, 'factor': .5}, cal) is None                      # 기준가가 바뀐 날을 모르면 쓰지 않는다
w = {'releases': [{'dates': ['2026-12-22', '2026-12-23'], 'close': [90, 45], 'open': [1, 1], 'factor': {'1': .5}}]}
assert s.known(x, w, None, cal) == {'dates': cal[1:], 'close': [100, 90, 45, None], 'factor': {'2': .5}}
print('path_sync 시험 통과')
