"""증권신고서에서 주식 발행 내역, 기존 투자자의 취득 단가, 주식매수선택권 행사가격이 적힌 부분을 뽑는다.
공시에 적힌 글만 뽑고 계산은 하지 않는다. 결과는 작업 기록에만 나온다.

사용법: DART_API_KEY=... python3 tools/capital_read.py [회사 이름 ...]   (이름이 없으면 스팩과 철회를 뺀 상장 종목)
FULL=1이면 문서 전체를 낸다.
"""
import base64
import gzip
import json
import os
import re
import signal
import sys
from concurrent.futures import ProcessPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dart_sync import OUT, PAST, DartError, document  # noqa: E402

KEYS = r'행사 ?가(?:격|액)|취득 ?(?:단가|가액|가격)|투자 ?단가|주당 ?(?:발행|취득|전환|인수)|발행 ?단가|전환 ?가(?:격|액)|증자 ?현황|괴리율|액면 ?분할|무상 ?증자'


class Late(BaseException):
    """dart_sync의 다시 부르기가 삼키지 않도록 일반 오류와 따로 둔다."""


def late(*_):
    raise Late('90초 넘게 걸림')


def windows(text, before=500, after=1500):
    out, end = [], -1
    for m in re.finditer(KEYS, text):
        a, b = max(0, m.start() - before), m.start() + after
        if a <= end:
            out[-1][1] = b
        else:
            out.append([a, b])
        end = b
    return [[a, text[a:b]] for a, b in out]


def read(s, again=2):
    signal.signal(signal.SIGALRM, late)
    signal.alarm(90)
    out = {'id': s['id'], 'name': s['name']}
    try:
        text = document(s['id'][1:])
        out['size'] = len(text)
        out['text' if os.environ.get('FULL') else 'parts'] = text if os.environ.get('FULL') else windows(text)
    except (DartError, Late) as e:
        signal.alarm(0)
        if again:
            return read(s, again - 1)
        out['error'] = str(e)
    signal.alarm(0)
    return out


def main():
    by = {}
    for path in (PAST, OUT):
        with open(path, encoding='utf-8') as f:
            by.update((s['id'], s) for s in json.load(f)['stocks'])
    part, parts = map(int, os.environ.get('PART', '0/1').split('/'))
    names = set(sys.argv[1:])
    todo = [s for s in by.values() if (s['name'] in names if names else not s['spac'] and not s['withdrawn'] and s.get('listing'))][part::parts]
    with ProcessPoolExecutor(4) as ex:
        got = list(ex.map(read, todo))
    print(len(got), '개, 오류:', [(g['name'], g['error']) for g in got if 'error' in g], '본문 없음:', [g['name'] for g in got if not g.get('size')])
    data = base64.b64encode(gzip.compress(json.dumps(got, ensure_ascii=False).encode(), 9)).decode()
    print('BEGIN')
    for i in range(0, len(data), 4000):
        print(data[i:i + 4000])
    print('END')


if __name__ == '__main__':
    main()
