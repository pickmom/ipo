"""보호예수 해제일 앞뒤 시세를 읽어 lock-prices.json을 만든다. 해제 5거래일 전부터 10거래일 후까지 16거래일.

자료: 금융위원회_주식시세정보, 금융위원회_지수시세정보 (공공데이터포털).
해제일: 사이트와 같은 계산(releases.js)이고, 그날 장이 쉬었으면 그 뒤 첫 거래일로 본다.
종목코드: prices.json에서 이미 확인된 것만 쓴다.
기준가: 무상증자, 액면분할 같은 일이 있으면 거래소가 그날 기준가를 바꾼다. 기준가(종가 - 대비)가 전날 종가와
        다르면 그 비율을 factor로 적어, 화면과 통계가 실제 등락과 가릴 수 있게 한다.
곧 풀릴 종목은 가장 최근 장마감 주가도 last에 적는다. 화면은 앞으로 30일 안에 풀리는 종목을 보여 준다.
한 종목은 상장일부터 한 번에 읽으므로, 비어 있거나 덜 찬 해제일이 있는 종목만 다시 묻는다.
"""
import datetime as dt
import json
import math
import os
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor

import price_sync as p

OUT = os.path.join(p.ROOT, 'lock-prices.json')
INDEX_API = 'https://apis.data.go.kr/1160100/GetMarketIndexInfoService_V3/getStockMarketIndex_V3'
INDEXES = {'KOSDAQ': '코스닥', 'KOSPI': '코스피'}
START = '2024-01-01'
BEFORE, AFTER = 5, 10
AHEAD = 40         # 이 날수 안에 풀리는 종목은 최근 주가를 받는다. 화면의 30일보다 넉넉하게 잡는다.
GIVE_UP = 6        # 처음부터 잇따라 이만큼 실패하면 자료 쪽이 멈춘 것으로 보고 그만둔다
BUDGET = 40 * 60   # 이 시간이 지나면 새 종목을 묻지 않고 받은 만큼 저장한다. 나머지는 다음 실행이 채운다.


def iso(d):
    return f'{d[:4]}-{d[4:6]}-{d[6:]}'


def num(v):
    return int(float(v or 0))


def history(got, listing):
    """상장일부터의 하루치 목록. 상장일 자료가 없으면 None. factor는 전날 종가에 대한 그날 기준가의 비율."""
    l = sorted((r for r in got if r.get('mrktCtg') != 'KONEX' and iso(r['basDt']) >= listing), key=lambda r: r['basDt'])
    if not l or iso(l[0]['basDt']) != listing:
        return None
    out = []
    for r in l:
        close, traded = num(r['clpr']), bool(num(r['mkp']) and num(r['trqu']))
        base = close - num(r.get('vs'))
        # 0.5%보다 작은 차이는 호가 단위 반올림이라 무시한다.
        f = base / out[-1]['close'] if out and out[-1]['close'] and base > 0 else 1
        out.append({'date': iso(r['basDt']), 'open': num(r['mkp']) if traded else None, 'close': close,
                    'volume': num(r['trqu']), 'factor': 1 if abs(f - 1) < .005 else round(f, 6), 'shares': num(r.get('lstgStCnt'))})
    return out


def window(hist, release):
    """해제일 앞 5거래일, 해제일, 뒤 10거래일. 아직 해제일 시세가 없으면 None."""
    at = next((i for i, d in enumerate(hist) if d['date'] >= release), None)
    if at is None:
        return None
    days = hist[max(0, at - BEFORE):at + AFTER + 1]
    out = {'at': at - max(0, at - BEFORE), 'dates': [d['date'] for d in days], 'open': [d['open'] for d in days],
           'close': [d['close'] for d in days], 'volume': [d['volume'] for d in days]}
    cut = {str(i): d['factor'] for i, d in enumerate(days) if d['factor'] != 1}
    if cut:
        out['factor'] = cut
    # 상장 뒤 이 구간 앞까지 기준가가 바뀐 비율. 공모가와 견줄 때 곱한다.
    before = 1
    for d in hist[1:max(0, at - BEFORE)]:
        before *= d['factor']
    if abs(before - 1) > 1e-9:
        out['since'] = round(before, 6)
    return out


def full(r):
    return len(r['dates']) - r['at'] > AFTER


def targets(stocks, codes, prev, today):
    """해제일이 지났는데 16거래일이 다 차지 않은 해제가 있는 종목."""
    out = []
    for s in stocks:
        k = (p.key_of(s['name']), s['listing'])
        if k not in codes:
            continue
        have = {(r['after'], r['release']): r for r in prev.get(k, {}).get('releases', [])}
        if any(r['date'] < today and not (r['after'], r['date']) in have or
               (r['after'], r['date']) in have and not full(have[r['after'], r['date']]) for r in s['releases']):
            out.append(s)
    return out


def read_stock(s, code, today):
    end = min(today, dt.date.fromisoformat(max(r['date'] for r in s['releases'])) + dt.timedelta(days=45))
    got = p.rows(likeSrtnCd=code, beginBasDt=s['listing'].replace('-', ''), endBasDt=(end + dt.timedelta(days=1)).strftime('%Y%m%d'))
    hist = history([r for r in got if r['srtnCd'] == code], s['listing'])
    if not hist:
        return None
    rel = [{'after': r['after'], 'release': r['date'], **w} for r in s['releases'] if (w := window(hist, r['date']))]
    first = min((r['dates'][0] for r in rel), default='9')
    cuts = [d for d in hist if d['factor'] != 1 and d['date'] >= first]
    return rel, cuts


def soon(stocks, codes, last, today, newest):
    """곧 풀리는데 최근 주가가 없거나 newest(지수로 확인한 마지막 거래일)보다 오래된 종목. 스팩은 화면에 없어 뺀다."""
    end, out = (today + dt.timedelta(days=AHEAD)).isoformat(), []
    for s in stocks:
        k = (p.key_of(s['name']), s['listing'])
        if k not in codes or p.spac_of(s['name']) or not any(today.isoformat() <= d <= end for d in s['dates']):
            continue
        if not newest or last.get(k, {}).get('date', '') < newest:
            out.append(s)
    return out


def read_last(s, code, today):
    """가장 최근 거래일의 장마감 주가. factor는 상장 뒤 기준가가 바뀐 비율을 모두 곱한 값으로, 공모가와 견줄 때 쓴다."""
    got = p.rows(likeSrtnCd=code, beginBasDt=s['listing'].replace('-', ''), endBasDt=(today + dt.timedelta(days=1)).strftime('%Y%m%d'))
    return last_of(history([r for r in got if r['srtnCd'] == code], s['listing']))


def last_of(hist):
    if not hist or not hist[-1]['close']:
        return None
    f = math.prod(d['factor'] for d in hist[1:])
    out = {'date': hist[-1]['date'], 'close': hist[-1]['close']}
    if abs(f - 1) > 1e-9:
        out['factor'] = round(f, 6)
    if hist[-1]['open'] is None:
        out['halt'] = True
    return out


def read_index(today):
    """{코스닥, 코스피: {날짜: 종가}}. 활용 신청이 안 되어 있으면 읽지 못한다."""
    out = {}
    for k, name in INDEXES.items():
        got = p.rows(api=INDEX_API, idxNm=name, beginBasDt=START.replace('-', ''), endBasDt=(today + dt.timedelta(days=1)).strftime('%Y%m%d'))
        out[k] = {iso(r['basDt']): float(r['clpr']) for r in got if r['idxNm'] == name}
    return out


def dump(out):
    """종목마다 한 줄씩 적어 바뀐 종목만 기록에 남게 한다."""
    slim = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
    head = {k: v for k, v in out.items() if k not in ('index', 'last', 'stocks')}
    idx = ',\n'.join(f'{slim(k)}:{slim(v)}' for k, v in out['index'].items())
    return json.dumps(head, ensure_ascii=False)[:-1] + ', "index": {\n' + idx + '\n}, "last": [\n' + ',\n'.join(map(slim, out['last'])) + '\n], "stocks": [\n' + ',\n'.join(map(slim, out['stocks'])) + '\n]}\n'


def main():
    now, t0 = dt.datetime.now(p.KST), time.monotonic()
    today = now.date()
    stocks = json.loads(subprocess.run(['node', os.path.join(p.ROOT, 'tools', 'releases.js')], capture_output=True, text=True, check=True).stdout)
    codes = {(p.key_of(x['name']), x['listing']): x for x in p.read('prices.json', {}).get('stocks', [])}
    old = p.read('lock-prices.json', {})
    last = {(p.key_of(x['name']), x['listing']): x for x in old.get('last', [])}
    keep = {(p.key_of(x['name']), x['listing']): x for x in old.get('stocks', [])}
    lost = [s['name'] for s in stocks if s['listing'] < today.isoformat() and (p.key_of(s['name']), s['listing']) not in codes]
    if lost:
        print('종목코드를 몰라 건너뜀:', ', '.join(lost), flush=True)

    index = old.get('index', {})
    try:
        index = {k: {**index.get(k, {}), **v} for k, v in read_index(today).items()}
        print('지수:', {k: len(v) for k, v in index.items()}, flush=True)
    except p.PriceError as e:
        print('지수를 읽지 못함:', e, flush=True)

    newest = max((d for v in index.values() for d in v), default='')
    near = soon(stocks, codes, last, today, newest)
    todo, bad = targets(stocks, codes, keep, today.isoformat()), 0
    print(f'최근 주가를 읽을 종목 {len(near)}개, 해제 앞뒤를 읽을 종목 {len(todo)}개', flush=True)

    tried = {'ok': 0, 'bad': 0}

    def safe(s, read=read_stock):
        if not tried['ok'] and tried['bad'] >= GIVE_UP:
            return '자료 쪽이 응답하지 않아 다음으로 미룸'
        if time.monotonic() - t0 > BUDGET:
            return '시간이 다 되어 다음으로 미룸'
        try:
            got = read(s, codes[p.key_of(s['name']), s['listing']]['code'], today)
            tried['ok'] += 1
            return got
        except p.PriceError as e:
            tried['bad'] += 1
            return str(e)
    with ThreadPoolExecutor(3) as ex:
        for s, got in zip(near, ex.map(lambda s: safe(s, read_last), near)):
            if not isinstance(got, dict):
                bad += 1
                print(f'[최근 주가 실패] {s["name"]}: {got or "상장일 시세가 없음"}', flush=True)
                continue
            last[p.key_of(s['name']), s['listing']] = {'name': s['name'], 'listing': s['listing'], **got}
            print(f'[최근 주가] {s["name"]} {got["date"]}' + (f' 기준가 변경 x{got["factor"]}' if 'factor' in got else ''), flush=True)
        for s, got in zip(todo, ex.map(safe, todo)):
            if not isinstance(got, tuple):
                bad += 1
                print(f'[실패] {s["name"]}: {got or "상장일 시세가 없음"}', flush=True)
                continue
            rel, cuts = got
            k = (p.key_of(s['name']), s['listing'])
            if rel:
                keep[k] = {'name': s['name'], 'listing': s['listing'], 'code': codes[k]['code'], 'market': codes[k]['market'], 'releases': rel}
            late = [f'{r["after"]} {r["release"]}->{r["dates"][r["at"]]}' for r in rel if r['dates'][r['at']] != r['release']]
            print(f'[찾음] {s["name"]} ' + ', '.join(f'{r["after"]} {len(r["dates"])}일' for r in rel)
                  + (f' / 해제일이 쉬는 날: {late}' if late else '')
                  + ''.join(f' / 기준가 변경 {d["date"]} x{d["factor"]} 주식수 {d["shares"]:,}' for d in cuts), flush=True)
    if bad and bad == len(near) + len(todo):
        raise p.PriceError(f'{bad}종목 모두 읽지 못함')
    # 상장일이나 해제일 계산이 바뀌어 더는 쓰지 않는 줄은 뺀다.
    live = {(p.key_of(s['name']), s['listing']): {(r['after'], r['date']) for r in s['releases']} for s in stocks}
    for k, x in list(keep.items()):
        x['releases'] = [r for r in x['releases'] if (r['after'], r['release']) in live.get(k, ())]
        if not x['releases']:
            del keep[k]
    ahead = {(p.key_of(s['name']), s['listing']) for s in stocks if any(d >= today.isoformat() for d in s['dates'])}
    last = {k: x for k, x in last.items() if k in ahead}
    out = {'checked': now.isoformat(timespec='minutes'), 'source': '금융위원회_주식시세정보, 금융위원회_지수시세정보 (공공데이터포털)',
           'index': index, 'last': sorted(last.values(), key=lambda x: (x['listing'], x['name'])), 'stocks': sorted(keep.values(), key=lambda x: (x['listing'], x['name']))}
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(dump(out))
    print(f'저장: {len(keep)}종목, 해제 {sum(len(x["releases"]) for x in keep.values())}건, 못 읽은 종목 {bad}개', flush=True)


if __name__ == '__main__':
    try:
        main()
    except p.PriceError as e:
        raise SystemExit(str(e))
