"""상장일부터 하루하루의 장마감 주가를 모아 path-prices.json을 만든다. 공모주 통계의 '월간 리포트'가 쓴다.

자료: 금융위원회_주식시세정보 (공공데이터포털). 종목코드는 prices.json에서 이미 확인된 것만 쓴다.
범위: 상장한 달의 마지막 거래일과 상장 후 20거래일(상장일을 뺀 수) 가운데 늦은 날까지.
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


def until(listing):
    """20거래일이 들어가기에 넉넉한 날. 긴 연휴가 끼어도 되게 45일을 더한다."""
    return max(month_end(listing), dt.date.fromisoformat(listing) + dt.timedelta(days=45))


def path(hist, listing):
    """상장일부터 필요한 날까지만 남긴다. 거래정지일은 전날 값이 들어 있어 stop에 순번을 적는다."""
    end = month_end(listing).isoformat()
    days = [d for i, d in enumerate(hist) if i <= AFTER or d['date'] <= end]
    out = {'dates': [d['date'] for d in days], 'close': [d['close'] for d in days]}
    cut = {str(i): d['factor'] for i, d in enumerate(days) if i and d['factor'] != 1}
    stop = [i for i, d in enumerate(days) if d['open'] is None]
    return {**out, **({'factor': cut} if cut else {}), **({'stop': stop} if stop else {})}


def full(x, today):
    """20거래일이 찼고 상장한 달도 지났으면 더 읽지 않는다. 거래가 끝난 종목은 넉넉한 기간이 지나면 그만 읽는다."""
    late = today - dt.timedelta(days=10)
    return len(x['dates']) > AFTER and month_end(x['listing']) < late or until(x['listing']) < late


def main():
    now, t0 = dt.datetime.now(p.KST), time.monotonic()
    today = now.date()
    want = {(p.key_of(x['name']), x['listing']): x for x in p.read('prices.json', {}).get('stocks', []) if x['listing'] >= START}
    keep = {(p.key_of(x['name']), x['listing']): x for x in p.read('path-prices.json', {}).get('stocks', [])}
    keep = {n: x for n, x in keep.items() if n in want and x['code'] == want[n]['code']}
    todo = sorted((x for n, x in want.items() if n not in keep or not full(keep[n], today)), key=lambda x: x['listing'], reverse=True)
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
    if todo and bad == len(todo):
        raise p.PriceError(f'{bad}종목 모두 읽지 못함')
    out = {'checked': now.isoformat(timespec='minutes'), 'source': '금융위원회_주식시세정보 (공공데이터포털)', 'stocks': sorted(keep.values(), key=lambda x: (x['listing'], x['name']))}
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(p.dump(out))
    print(f'저장: {len(keep)}종목, 못 읽은 종목 {bad}개', flush=True)


if __name__ == '__main__':
    try:
        main()
    except p.PriceError as e:
        raise SystemExit(str(e))
