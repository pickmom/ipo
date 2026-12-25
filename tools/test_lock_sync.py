"""lock_sync.py의 계산 규칙 시험. 아래 숫자는 모두 지어낸 것이다."""
import json
import lock_sync as k


def row(d, close, vs, o='1', v='10', mkt='KOSDAQ'):
    return {'basDt': d, 'srtnCd': '900001', 'mrktCtg': mkt, 'mkp': o, 'clpr': str(close), 'vs': str(vs), 'trqu': v, 'lstgStCnt': '100'}


days = [f'202601{d:02}' for d in range(1, 31)]
R = [row(d, 1000, 0) for d in days]
assert k.history(R, '2026-01-02')[0]['date'] == '2026-01-02'
assert k.history(R[1:], '2026-01-01') is None, '상장일 자료가 없으면 쓰지 않는다'
assert k.history([row('20251231', 9, 0, mkt='KONEX'), *R], '2026-01-01')[0]['close'] == 1000
h = k.history(list(reversed(R)), '2026-01-01')
w = k.window(h, '2026-01-10')
assert len(w['dates']) == 16 and w['at'] == 5 and w['dates'][5] == '2026-01-10' and k.full(w)
assert 'factor' not in w and 'since' not in w
assert k.window([d for d in h if d['date'] != '2026-01-10'], '2026-01-10')['dates'][5] == '2026-01-11', '쉬는 날이면 뒤 첫 거래일'
assert k.window(h, '2026-01-31') is None, '아직 오지 않은 해제일'
assert k.window(h, '2026-01-03')['at'] == 2, '상장 직후라 앞이 짧은 경우'
assert not k.full(k.window(h, '2026-01-25'))

# 무상증자: 1월 12일 기준가가 절반, 그날 5% 오름
S = [row(d, 1000, 0) if d < '20260112' else row(d, 525, 25 if d == '20260112' else 0) for d in days]
h = k.history(S, '2026-01-01')
assert k.window(h, '2026-01-10')['factor'] == {'7': .5}
later = k.window(h, '2026-01-20')
assert later['since'] == .5 and 'factor' not in later
# 거래정지일은 시가를 비우고 종가는 전날 값
H = k.history([R[0], row('20260102', 1000, 0, o='0', v='0')], '2026-01-01')[1]
assert H['open'] is None and H['close'] == 1000 and H['factor'] == 1

# 최근 주가: 무상증자 비율까지 곱하고, 거래정지면 표시
assert k.last_of(h) == {'date': '2026-01-30', 'close': 525, 'factor': .5}
assert k.last_of(k.history(R, '2026-01-01')) == {'date': '2026-01-30', 'close': 1000}
assert k.last_of(k.history([R[0], row('20260102', 1000, 0, o='0', v='0')], '2026-01-01'))['halt'] is True
assert k.last_of(None) is None
day = k.dt.date(2026, 2, 1)
z = lambda d, name='가': {'name': name, 'listing': '2026-01-01', 'dates': [d]}
known = {('가', '2026-01-01'): {}, ('가1호스팩', '2026-01-01'): {}}
got = lambda d: {('가', '2026-01-01'): {'date': d}}
assert k.soon([z('2026-02-01')], known, {}, day, '2026-01-30') and k.soon([z('2026-03-13')], known, {}, day, '2026-01-30')
assert not k.soon([z('2026-01-31'), z('2026-03-14'), z('2026-02-05', '나'), z('2026-02-05', '가1호스팩')], known, {}, day, '2026-01-30')
assert not k.soon([z('2026-02-05')], known, got('2026-01-30'), day, '2026-01-30'), '이미 받은 날이면 다시 묻지 않는다'
assert k.soon([z('2026-02-05')], known, got('2026-01-29'), day, '2026-01-30') and k.soon([z('2026-02-05')], known, got('2026-01-30'), day, '')

s = {'name': '가', 'listing': '2026-01-01', 'releases': [{'after': '15일', 'date': '2026-01-16'}, {'after': '1개월', 'date': '2026-02-02'}]}
c = {('가', '2026-01-01'): {}}
rel = lambda n: {'after': '15일', 'release': '2026-01-16', 'at': 5, 'dates': [0] * n}
have = lambda n: {('가', '2026-01-01'): {'releases': [rel(n)]}}
assert k.targets([s], c, {}, '2026-01-16') == [], '해제일 시세는 다음 날부터 나온다'
assert k.targets([s], c, {}, '2026-01-17') == [s]
assert k.targets([s], {}, {}, '2026-01-17') == []
assert k.targets([s], c, have(15), '2026-01-30') == [s] and k.targets([s], c, have(16), '2026-01-30') == []
assert k.targets([s], c, have(16), '2026-02-03') == [s]
o = {'checked': 'x', 'index': {'KOSDAQ': {'2026-01-02': 1.5}}, 'last': [{'name': '다'}], 'stocks': [{'name': '가'}, {'name': '나'}]}
assert json.loads(k.dump(o)) == o and json.loads(k.dump({**o, 'index': {}, 'last': [], 'stocks': []}))['stocks'] == []
print('보호예수 해제 앞뒤 시세 시험 통과')
