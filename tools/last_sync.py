"""상장한 공모주의 가장 최근 장마감 주가를 읽어 last-prices.json을 만든다. 투자기록의 '보유 중' 화면이 쓴다.

자료: 금융위원회_주식시세정보 (공공데이터포털). 종목코드는 prices.json에서 이미 확인된 것만 쓴다.
평소에는 하루치 전체 시세를 날짜마다 한 번씩만 받아 이어 붙인다. 처음 보는 종목이나 오래 멈췄던 때만 종목별로 상장일부터 읽는다.
factor: 상장 뒤 무상증자, 액면분할 같은 일로 거래소가 기준가를 바꾼 비율을 모두 곱한 값. 공모가와 견줄 때 쓴다.
"""
import datetime as dt
import json
import os
import time
from concurrent.futures import ThreadPoolExecutor

import lock_sync as k
import price_sync as p

OUT = os.path.join(p.ROOT, 'last-prices.json')
GIVE_UP = 6       # 처음부터 잇따라 이만큼 실패하면 자료 쪽이 멈춘 것으로 본다
BUDGET = 20 * 60  # 이 시간이 지나면 받은 만큼 저장하고 나머지는 다음 실행이 채운다
GAP = 14   # 이보다 오래 멈췄으면 이어 붙이지 않고 처음부터 다시 읽는다


def step(x, r):
    """저장된 주가 x에 다음 거래일 시세 r을 이어 붙인다."""
    close, base = k.num(r['clpr']), k.num(r['clpr']) - k.num(r.get('vs'))
    if not close:
        return x
    f = base / x['close'] if base > 0 else 1
    f = x.get('factor', 1) * (1 if abs(f - 1) < .005 else f)
    out = {**{n: x[n] for n in ('name', 'listing', 'code')}, 'date': k.iso(r['basDt']), 'close': close}
    if abs(f - 1) > 1e-9:
        out['factor'] = round(f, 6)
    if not (k.num(r['mkp']) and k.num(r['trqu'])):
        out['halt'] = True
    return out


def days(last, today):
    """마지막으로 받은 날 다음부터 어제까지의 평일."""
    d, out = dt.date.fromisoformat(last) + dt.timedelta(days=1), []
    while d < today:
        if d.weekday() < 5:
            out.append(d.strftime('%Y%m%d'))
        d += dt.timedelta(days=1)
    return out


def main():
    now = dt.datetime.now(p.KST)
    today = now.date()
    want = {(p.key_of(x['name']), x['listing']): x for x in p.read('prices.json', {}).get('stocks', [])}
    keep = {(p.key_of(x['name']), x['listing']): x for x in p.read('last-prices.json', {}).get('stocks', [])}
    keep = {n: x for n, x in keep.items() if n in want and x['code'] == want[n]['code']}
    newest = max((x['date'] for x in keep.values()), default='')
    if newest and (today - dt.date.fromisoformat(newest)).days > GAP:
        keep, newest = {}, ''
    for d in days(newest, today) if newest else []:
        by = {r['srtnCd']: r for r in p.rows(basDt=d) if r.get('mrktCtg') != 'KONEX'}
        # 전체 시세가 반만 올라온 날은 다음 실행에 맡긴다. 쉬는 날은 0건이다.
        if len(by) < 2000:
            print(d, f'{len(by)}건, 건너뜀', flush=True)
            if by:
                break
            continue
        keep = {n: step(x, by[x['code']]) if x['code'] in by and x['date'] < k.iso(d) else x for n, x in keep.items()}
        newest = k.iso(d)
        print(d, f'{len(by)}건', flush=True)

    t0, tried = time.monotonic(), {'ok': 0, 'bad': 0}

    def first(x):
        if not tried['ok'] and tried['bad'] >= GIVE_UP or time.monotonic() - t0 > BUDGET:
            return '다음 실행으로 미룸'
        try:
            got = k.read_last(x, x['code'], today)
            tried['ok'] += 1
            return got
        except p.PriceError as e:
            tried['bad'] += 1
            return str(e)
    todo, bad = sorted((x for n, x in want.items() if n not in keep), key=lambda x: x['listing'], reverse=True), 0
    with ThreadPoolExecutor(3) as ex:
        for x, got in zip(todo, ex.map(first, todo)):
            if not isinstance(got, dict):
                bad += 1
                print(f'[실패] {x["name"]}: {got or "상장일 시세가 없음"}', flush=True)
                continue
            keep[p.key_of(x['name']), x['listing']] = {'name': x['name'], 'listing': x['listing'], 'code': x['code'], **got}
    if not keep:
        raise p.PriceError('한 종목도 읽지 못함')
    # 환매청구권 가격은 상장 직전 거래일과 견준 코스닥지수에 따라 달라진다. 앞 단계(lock_sync.py)가 받아 둔 지수를 여덟 달 치만 옮긴다.
    since = (today - dt.timedelta(days=240)).isoformat()
    index = {d: v for d, v in p.read('lock-prices.json', {}).get('index', {}).get('KOSDAQ', {}).items() if d >= since}
    out = {'checked': now.isoformat(timespec='minutes'), 'source': '금융위원회_주식시세정보 (공공데이터포털)', 'index': index, 'stocks': sorted(keep.values(), key=lambda x: (x['listing'], x['name']))}
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(p.dump(out))
    print(f'저장: {len(keep)}종목, 새로 읽은 종목 {len(todo) - bad}개, 못 읽은 종목 {bad}개, 최근 {max(x["date"] for x in keep.values())}', flush=True)


if __name__ == '__main__':
    try:
        main()
    except p.PriceError as e:
        raise SystemExit(str(e))
