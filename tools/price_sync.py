"""상장한 종목의 첫 5거래일 시세를 읽어 prices.json을 만든다.

자료: 금융위원회_주식시세정보 (공공데이터포털). 다음 영업일 오후 1시 이후에 하루치가 올라온다.
인증키는 환경변수 DATA_GO_KR_KEY로만 받는다. 파일이나 로그에 남기지 않는다.
원칙: 상장일에 처음 거래된 같은 이름의 종목이 정확히 하나일 때만 종목코드를 정한다. 확실하지 않으면 비워 둔다.
"""
import datetime as dt
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request

API = 'https://apis.data.go.kr/1160100/GetStockSecuritiesInfoService_V3/getStockPriceInfo_V3'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'prices.json')
KST = dt.timezone(dt.timedelta(hours=9))
DAYS = 5
RECHECK = 30   # 상장 뒤 이 기간에는 다 모았어도 다시 확인한다 (늦게 올라오거나 고쳐진 날 반영)
SPAN = 45      # 5거래일이 들어가기에 넉넉한 달력 일수
FIELDS = {'open': 'mkp', 'high': 'hipr', 'low': 'lopr', 'close': 'clpr', 'volume': 'trqu', 'value': 'trPrc'}


class PriceError(Exception):
    pass


def key_of(name):
    """store.js의 이름 비교와 같은 규칙."""
    return re.sub(r'주식회사|\(주\)|㈜|\s', '', name.replace('기업인수목적', '스팩')).lower()


def spac_of(name):
    """스팩이면 (앞 두 글자, 호수), 아니면 None."""
    k = key_of(name)
    m = re.search(r'(\d+)호', k)
    return (k[:2], int(m[1])) if '스팩' in k and m else None


def fetch(**params):
    """인증키가 주소에 들어가므로 오류를 그대로 내보내지 않고 종류만 알린다."""
    k = os.environ['DATA_GO_KR_KEY'].strip()
    if '%' in k:  # 인코딩된 키를 넣었어도 두 번 인코딩하지 않는다
        k = urllib.parse.unquote(k)
    q = urllib.parse.urlencode({'serviceKey': k, 'resultType': 'json', **params})
    why = ''
    for wait in (0, 3, 10):
        time.sleep(wait or 0.1)
        try:
            with urllib.request.urlopen(API + '?' + q, timeout=60) as r:
                body = r.read().decode('utf-8', 'replace')
            head = json.loads(body)['response']
            if head['header']['resultCode'] != '00':
                raise PriceError(f"응답 {head['header']['resultCode']}: {head['header'].get('resultMsg')}")
            return head['body']
        except urllib.error.HTTPError as e:
            body = e.read(300).decode('utf-8', 'replace')
            why = f'HTTP {e.code} ' + body.replace(k, '***').replace(urllib.parse.quote(k, safe=''), '***')
            if e.code in (401, 403):
                break
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            why = type(getattr(e, 'reason', e)).__name__
        except (ValueError, KeyError, TypeError):
            why = '알 수 없는 형식의 응답'
    raise PriceError(f'시세 접속 실패 ({why})')


def rows(**params):
    out, page = [], 1
    while True:
        b = fetch(numOfRows=1000, pageNo=page, **params)
        items = b.get('items') or {}
        got = items.get('item') or [] if isinstance(items, dict) else items
        got = [got] if isinstance(got, dict) else got
        out += got
        total = int(b.get('totalCount') or 0)
        if len(out) >= total:
            return out
        if not got:
            raise PriceError(f'{total}건 가운데 {len(out)}건만 받음')
        page += 1


def day(r):
    n = {k: int(float(r[f])) for k, f in FIELDS.items()}
    d = r['basDt']
    out = {'date': f'{d[:4]}-{d[4:6]}-{d[6:]}'}
    # 거래정지일은 시가가 0이고 종가에는 전날 값이 들어 있다.
    return {**out, **n} if n['open'] and n['volume'] else {**out, 'halt': True}


def pick(listed, name):
    """상장일 전체 종목 가운데 이름이 같은 종목이 하나일 때만 고른다. 코넥스는 이전 상장 전 자료라 뺀다."""
    listed = [r for r in listed if r.get('mrktCtg') != 'KONEX']
    same = [r for r in listed if key_of(r['itmsNm']) == key_of(name)]
    if not same and spac_of(name):  # 시세에는 줄인 이름으로 나온다. 예: 신영해피투모로우제12호스팩 -> 신영스팩12호
        same = [r for r in listed if spac_of(r['itmsNm']) == spac_of(name)]
    return same[0] if len({r['srtnCd'] for r in same}) == 1 else None


def first_days(hist, listing):
    """코넥스 시절을 뺀 첫 거래일이 상장일과 같아야 새로 상장한 종목이다."""
    l = sorted((r for r in hist if r.get('mrktCtg') != 'KONEX'), key=lambda r: r['basDt'])
    if not l or l[0]['basDt'] != listing.replace('-', ''):
        return None
    return [day(r) for r in l[:DAYS]]


def targets(stocks, prev, today):
    """상장일이 지난 종목. 이미 다 모은 지 오래된 종목은 다시 묻지 않는다."""
    have = {(key_of(p['name']), p['listing']): p for p in prev}
    out = {}
    for s in stocks:
        k = (key_of(s.get('name') or ''), s.get('listing') or '')
        if s.get('withdrawn') or not k[1] or k[1] >= today.isoformat() or k in out:
            continue
        old = have.get(k)
        age = (today - dt.date.fromisoformat(k[1])).days
        if old and len(old['days']) >= DAYS and age > RECHECK:
            continue
        out[k] = s
    return list(out.values())


def read(name, default):
    try:
        with open(os.path.join(ROOT, name), encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def main():
    now = dt.datetime.now(KST)
    stocks = read('schedule.json', {}).get('stocks', []) + read('dart.json', {}).get('stocks', [])
    prev = read('prices.json', {}).get('stocks', [])
    keep = {(key_of(p['name']), p['listing']): p for p in prev}
    market = {}
    for s in targets(stocks, prev, now.date()):
        name, listing = s['name'], s['listing']
        d = listing.replace('-', '')
        if d not in market:
            market[d] = rows(basDt=d)
        if not market[d]:
            print(f'{name}: {listing} 시세가 아직 올라오지 않음')
            continue
        r = pick(market[d], name)
        if not r:
            print(f'{name}: {listing}에 거래된 같은 이름의 종목이 없거나 여럿임')
            begin = (dt.date.fromisoformat(listing) - dt.timedelta(days=10)).strftime('%Y%m%d')
            first = {}
            for h in rows(likeItmsNm=name[:2], beginBasDt=begin):
                k = (h['itmsNm'], h['srtnCd'])
                first[k] = min(h['basDt'], first.get(k, '9'))
            new = {k: d for k, d in first.items() if d > min(first.values())}
            print('  앞 두 글자가 같고 그 무렵 처음 거래된 종목:', new or '없음')
            continue
        a = dt.date.fromisoformat(listing)
        hist = rows(likeSrtnCd=r['srtnCd'], beginBasDt=(a - dt.timedelta(days=30)).strftime('%Y%m%d'), endBasDt=(a + dt.timedelta(days=SPAN)).strftime('%Y%m%d'))
        got = first_days([h for h in hist if h['srtnCd'] == r['srtnCd']], listing)
        if not got:
            print(f'{name}: 상장일 전에도 거래된 종목({r["srtnCd"]})이라 쓰지 않음')
            continue
        # 상장일의 대비는 공모가 기준이다. 어긋나도 막지는 않고 기록만 남긴다.
        base = int(float(r['clpr'])) - int(float(r.get('vs') or 0))
        note = f', 기준가 {base:,}원과 공모가 {s["price"]:,}원이 다름' if s.get('price') and base != s['price'] else ''
        keep[(key_of(name), listing)] = {'name': name, 'listing': listing, 'code': r['srtnCd'], 'market': r.get('mrktCtg', ''), 'base': base, 'days': got}
        print(f'{name}({r["srtnCd"]}): {len(got)}일치{note}')
    out = {'checked': now.isoformat(timespec='minutes'), 'source': '금융위원회_주식시세정보 (공공데이터포털)', 'stocks': sorted(keep.values(), key=lambda p: (p['listing'], p['name']))}
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write('\n')


if __name__ == '__main__':
    try:
        main()
    except PriceError as e:
        raise SystemExit(str(e))
