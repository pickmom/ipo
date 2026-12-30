"""상장일부터 하루하루의 장마감 주가를 모아 path-prices.json을 만든다. 공모주 통계의 '월간 리포트'가 쓴다.

자료: 금융위원회_주식시세정보 (공공데이터포털). 종목코드는 prices.json에서 이미 확인된 것만 쓴다.
범위: 상장한 다음 달의 마지막 거래일까지. 지난달 상장 종목이 이번 달에 어떻게 움직였는지 보려면 필요하고, 상장 후 20거래일도 그 안에 들어간다.
달의 마지막 거래일은 하루치 전체 시세를 한 번에 받아 채우고, 그래도 빈 날이 있는 종목만 종목별로 묻는다.
factor: 무상증자, 액면분할 같은 일로 거래소가 기준가를 바꾼 비율. 그날부터 곱한다 (lock_sync.py와 같은 규칙).
"""
import datetime as dt
import json
import os
import time
from concurrent.futures import ThreadPoolExecutor

import lock_sync as k
import price_sync as p

OUT = os.path.join(p.ROOT, 'path-prices.json')
START = '2026-01-01'   # 이날부터 상장한 종목만 모은다
AFTER = 20
GIVE_UP = 6
BUDGET = 25 * 60


def month_end(listing):
    a = dt.date.fromisoformat(listing)
    return (a.replace(day=1) + dt.timedelta(days=32)).replace(day=1) - dt.timedelta(days=1)


def span_end(listing):
    return month_end((month_end(listing) + dt.timedelta(days=1)).isoformat())


def until(listing):
    """20거래일이 들어가기에 넉넉한 날. 긴 연휴가 끼어도 되게 45일을 더한다."""
    return max(span_end(listing), dt.date.fromisoformat(listing) + dt.timedelta(days=45))


def path(hist, listing):
    """상장일부터 필요한 날까지만 남긴다. 거래정지일은 전날 값이 들어 있어 stop에 순번을 적는다."""
    end = span_end(listing).isoformat()
    days = [d for i, d in enumerate(hist) if i <= AFTER or d['date'] <= end]
    out = {'dates': [d['date'] for d in days], 'close': [d['close'] for d in days]}
    cut = {str(i): d['factor'] for i, d in enumerate(days) if i and d['factor'] != 1}
    stop = [i for i, d in enumerate(days) if d['open'] is None]
    return {**out, **({'factor': cut} if cut else {}), **({'stop': stop} if stop else {})}


def calendar():
    """거래일 목록. 지수와 이미 받은 모든 종목의 날짜를 모은다."""
    lock, days = p.read('lock-prices.json', {}), set()
    for v in lock.get('index', {}).values():
        days |= set(v)
    for x in lock.get('stocks', []):
        for r in x['releases']:
            days |= set(r['dates'])
    for x in p.read('prices.json', {}).get('stocks', []):
        days |= {d['date'] for d in x['days']}
    days |= {x['date'] for x in p.read('last-prices.json', {}).get('stocks', [])}
    for x in p.read('path-prices.json', {}).get('stocks', []):
        days |= set(x['dates'])
    return sorted(days)


def need(listing, days):
    """상장일부터 있어야 하는 거래일."""
    end = span_end(listing).isoformat()
    return [d for i, d in enumerate(d for d in days if d >= listing) if i <= AFTER or d <= end]


def known(x, lock, last, days):
    """이미 받아 둔 다른 파일(상장 후 5거래일, 보호예수 해제 앞뒤, 최근 장마감)에서 이어 붙인 길.
    빈 날은 건너뛰지 않고 None으로 자리를 남긴다. 건너뛰면 며칠째인지가 틀어지고 앞날 값을 그날 값으로 잘못 읽게 된다."""
    got = {d['date']: (d.get('close'), 1, bool(d.get('halt'))) for d in x['days']}
    for r in (lock or {}).get('releases', []):
        for i, d in enumerate(r['dates']):
            got[d] = (r['close'][i], r.get('factor', {}).get(str(i), 1), r['open'][i] is None)
    if last and last['date'] not in got:
        got[last['date']] = (last['close'], 1, bool(last.get('halt')))
    out = []
    for d in need(x['listing'], days):
        if d not in got or not got[d][0]:
            out.append({'date': d, 'open': 1, 'close': None, 'factor': 1})
            continue
        out.append({'date': d, 'open': None if got[d][2] else 1, 'close': got[d][0], 'factor': got[d][1]})
    # 이어 붙인 길에서 셈한 기준가 비율이 자료에 적힌 것과 다르면, 그 사이에 바뀐 날을 모르는 것이라 쓰지 않는다.
    f, at = 1, {}
    for h in out:
        f *= h['factor']
        at[h['date']] = f
    for r in (lock or {}).get('releases', []):
        if r['dates'][0] in at and abs(at[r['dates'][0]] / r.get('factor', {}).get('0', 1) - r.get('since', 1)) > .001:
            return None
    if last and last['date'] in at and abs(at[last['date']] - last.get('factor', 1)) > .001:
        return None
    return path(out, x['listing']) if out and out[0]['close'] else None


def merge(new, old):
    """새로 이어 붙인 길의 빈 날을 전에 받아 둔 값으로 채운다. 전에 종목별로 다 읽은 길이 있으면 그 기준가 변경도 남긴다."""
    if not old:
        return new
    was = {d: (c, old.get('factor', {}).get(str(i)), i in old.get('stop', [])) for i, (d, c) in enumerate(zip(old['dates'], old['close']))}
    out = {'dates': new['dates'], 'close': list(new['close'])}
    cut, stop = dict(new.get('factor', {})), set(new.get('stop', []))
    for i, d in enumerate(out['dates']):
        c, f, s = was.get(d, (None, None, False))
        if out['close'][i] is None and c is not None:
            out['close'][i] = c
            if f:
                cut[str(i)] = f
            if s:
                stop.add(i)
    return {**out, **({'factor': cut} if cut else {}), **({'stop': sorted(stop)} if stop else {})}


def filled(x):
    return sum(c is not None for c in x['close']) if x else 0


def full(x, today):
    """20거래일이 찼고 상장한 달도 지났으면 더 읽지 않는다. 거래가 끝난 종목은 넉넉한 기간이 지나면 그만 읽는다."""
    late = today - dt.timedelta(days=10)
    if None in x['close']:
        return False
    return len(x['dates']) > AFTER and span_end(x['listing']) < late or until(x['listing']) < late


def month_days(days):
    """달마다 마지막 거래일. 다음 달 거래일이 나와 있을 때만 확정이다."""
    return {a for a, b in zip(days, days[1:]) if a[:7] != b[:7]}


def fill_day(d, keep, last):
    """하루치 전체 시세로 그날이 빈 종목을 채운다. 기준가가 바뀐 적 없는 종목만 채워도 안전하다."""
    empty = {n: x['dates'].index(d) for n, x in keep.items() if d in x['dates'] and x['close'][x['dates'].index(d)] is None and 'factor' not in last.get(n, {'factor': 1})}
    if not empty:
        return 0
    by = {r['srtnCd']: k.num(r['clpr']) for r in p.rows(basDt=d.replace('-', '')) if r.get('mrktCtg') != 'KONEX'}
    done = 0
    for n, i in empty.items():
        if by.get(keep[n]['code']):
            keep[n]['close'][i] = by[keep[n]['code']]
            done += 1
    return done


def main():
    now, t0 = dt.datetime.now(p.KST), time.monotonic()
    today = now.date()
    want = {(p.key_of(x['name']), x['listing']): x for x in p.read('prices.json', {}).get('stocks', []) if x['listing'] >= START and not p.spac_of(x['name'])}   # 결산은 스팩을 빼고 본다
    keep = {(p.key_of(x['name']), x['listing']): x for x in p.read('path-prices.json', {}).get('stocks', [])}
    keep = {n: x for n, x in keep.items() if n in want and x['code'] == want[n]['code']}
    # 자료 쪽이 자주 멈추므로, 이미 받아 둔 파일로 채울 수 있는 만큼은 묻지 않고 채운다.
    days, idx = calendar(), lambda f: {(p.key_of(x['name']), x['listing']): x for x in p.read(f, {}).get('stocks', [])}
    lock, last, short = idx('lock-prices.json'), idx('last-prices.json'), set()
    for n, x in want.items():
        r = known(x, lock.get(n), last.get(n), days)
        if r:
            keep[n] = {'name': x['name'], 'listing': x['listing'], 'code': x['code'], **merge(r, keep.get(n))}
    lost = 0
    for d in sorted(month_days(days), key=lambda d: -sum(d in x['dates'] and x['close'][x['dates'].index(d)] is None for x in keep.values())):
        try:
            got = fill_day(d, keep, last)
            if got:
                print(f'[월말] {d} {got}종목 채움', flush=True)
        except p.PriceError as e:
            print(f'[월말 실패] {d}: {e}', flush=True)
            lost += 1
            if lost > 1:
                break   # 자료 쪽이 멈춘 것으로 보고 다음 실행에 맡긴다
    for n, x in want.items():
        if filled(keep.get(n)) < len(need(x['listing'], days)):
            short.add(n)
    print(f'받아 둔 자료로 다 채운 종목 {len(want) - len(short)}개, 물어볼 종목 {len(short)}개', flush=True)
    todo = sorted((x for n, x in want.items() if n in short and not (n in keep and full(keep[n], today))), key=lambda x: x['listing'], reverse=True)
    tried, bad = {'ok': 0, 'bad': 0}, 0

    def safe(x):
        if not tried['ok'] and tried['bad'] >= GIVE_UP or time.monotonic() - t0 > BUDGET:
            return '다음 실행으로 미룸'
        try:
            end = min(today, until(x['listing'])) + dt.timedelta(days=1)
            got = p.rows(likeSrtnCd=x['code'], beginBasDt=x['listing'].replace('-', ''), endBasDt=end.strftime('%Y%m%d'))
            tried['ok'] += 1
            return k.history([r for r in got if r['srtnCd'] == x['code']], x['listing'])
        except p.PriceError as e:
            tried['bad'] += 1
            return str(e)
    with ThreadPoolExecutor(3) as ex:
        for x, got in zip(todo, ex.map(safe, todo)):
            if not isinstance(got, list):
                bad += 1
                print(f'[실패] {x["name"]}: {got or "상장일 시세가 없음"}', flush=True)
                continue
            r = path(got, x['listing'])
            keep[p.key_of(x['name']), x['listing']] = {'name': x['name'], 'listing': x['listing'], 'code': x['code'], **r}
            print(f'[찾음] {x["name"]} {len(r["dates"])}일 ~{r["dates"][-1]}' + (f' 기준가 변경 {r["factor"]}' if 'factor' in r else ''), flush=True)
    if not keep:
        raise p.PriceError('한 종목도 읽지 못함')
    out = {'checked': now.isoformat(timespec='minutes'), 'source': '금융위원회_주식시세정보 (공공데이터포털)', 'stocks': sorted(keep.values(), key=lambda x: (x['listing'], x['name']))}
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(p.dump(out))
    print(f'저장: {len(keep)}종목, 못 읽은 종목 {bad}개', flush=True)


if __name__ == '__main__':
    try:
        main()
    except p.PriceError as e:
        raise SystemExit(str(e))
