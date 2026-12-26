"""신고서에 나온 비교 회사의 하루 종가를 읽어 작업 기록에 낸다. 저장소에는 아무것도 저장하지 않는다.

회사마다 필요한 기간(청약 마지막 날 앞 100일쯤)만 읽는다. 종가는 증자·분할에 맞춰 고친 값이 아니라서
날마다의 등락률(fltRt)을 함께 낸다. 코스닥·코스피 지수도 같은 방식으로 낸다.
쓰는 법: python3 tools/peer_prices.py 회사=비교회사1,비교회사2 ...   (자료에 비교 회사가 비어 있을 때 더한다)
"""
import base64
import datetime as dt
import gzip
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import price_sync as p
from lock_sync import INDEX_API, INDEXES

SPAN = 100


def windows(days):
    """겹치는 기간을 하나로 묶는다."""
    out = []
    for d in sorted(days):
        a = d - dt.timedelta(days=SPAN)
        if out and a <= out[-1][1]:
            out[-1][1] = d
        else:
            out.append([a, d])
    return out


def span(a, b):
    # endBasDt는 그 날짜를 빼고 준다
    return {'beginBasDt': a.strftime('%Y%m%d'), 'endBasDt': (b + dt.timedelta(days=1)).strftime('%Y%m%d')}


def read(job):
    name, days = job
    try:
        rows = [r for a, b in windows(days) for r in p.rows(itmsNm=name, **span(a, b))]
        return name, {r['basDt']: [int(float(r['clpr'])), float(r['fltRt'])] for r in rows if r['itmsNm'] == name}
    except p.PriceError as e:
        return name, {'error': str(e)}


def main():
    extra = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
    need = {}
    for f in ('dart.json', 'dart-past.json'):
        with open(os.path.join(p.ROOT, f), encoding='utf-8') as fp:
            for s in json.load(fp)['stocks']:
                if s.get('spac') or s.get('withdrawn') or not s.get('subEnd'):
                    continue
                peers = (s.get('demand') or {}).get('peers') or []
                peers = [q if isinstance(q, str) else q.get('name', '') for q in peers]
                for q in peers + [x for x in extra.get(s['name'], '').split(',') if x]:
                    need.setdefault(q, set()).add(dt.date.fromisoformat(s['subEnd']))
    part, parts = map(int, os.environ.get('PART', '0/1').split('/'))
    got = {}
    with ThreadPoolExecutor(4) as ex:
        for name, v in ex.map(read, [(k, need[k]) for k in sorted(need)][part::parts]):
            got[name] = v
            print(len(got), name, len(v), flush=True)
    every = set().union(*need.values())
    for k, name in INDEXES.items() if part == 0 else ():
        rows = p.rows(api=INDEX_API, idxNm=name, **span(min(every) - dt.timedelta(days=SPAN), max(every)))
        got['지수 ' + k] = {r['basDt']: [float(r['clpr']), float(r['fltRt'])] for r in rows if r['idxNm'] == name}
    print(len(got), '개, 없음:', [k for k, v in got.items() if not v], '오류:', [(k, v['error']) for k, v in got.items() if 'error' in v])
    data = base64.b64encode(gzip.compress(json.dumps([got], ensure_ascii=False).encode(), 9)).decode()
    print('BEGIN')
    for i in range(0, len(data), 4000):
        print(data[i:i + 4000])
    print('END')


if __name__ == '__main__':
    main()
