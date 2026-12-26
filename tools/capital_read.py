"""증권신고서에서 주식 발행 내역, 기존 투자자의 취득 단가, 주식매수선택권 행사가격이 적힌 부분을 뽑는다.
공시에 적힌 글만 뽑고 계산은 하지 않는다. 결과는 작업 기록에만 나온다.

사용법: DART_API_KEY=... python3 tools/capital_read.py [회사 이름 ...]   (이름이 없으면 스팩과 철회를 뺀 상장 종목)
FULL=1이면 문서 전체를 낸다. LATEST=1이면 처음 낸 신고서 대신 마지막으로 고친 신고서를 읽는다.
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

KEYS = {  # 이름: (찾을 낱말, 앞으로 몇 자, 뒤로 몇 자, 최대 몇 곳)
    'issue': (r'주식 ?발행 ?\(감소\) ?일자|발행 ?\(감소\) ?일자|주당 ?발행 ?\(감소\) ?가액', 200, 7000, 2),
    'option': (r'(?:부여 ?(?:주식)?수(?:량)?|미행사 ?(?:수량|주식)?)[^가-힣]{0,6}(?=.{0,900}행사 ?가(?:격|액))', 500, 4000, 3),
    'broker': (r'인수인의 ?투자 ?내역', 0, 3500, 1),
    'trade': (r'(?:구주|주식) ?(?:양수도|양도|매매)[^|.]{0,60}(?:주당|단가|1주)|주당 ?(?:양수도|양도|매매) ?(?:가|단가|금액)', 300, 900, 4),
}


class Late(BaseException):
    """dart_sync의 다시 부르기가 삼키지 않도록 일반 오류와 따로 둔다."""


def late(*_):
    raise Late('90초 넘게 걸림')


def windows(text):
    out = {}
    for name, (find, before, after, most) in KEYS.items():
        got, end = [], -1
        for m in re.finditer(find, text):
            if m.start() < end:
                continue
            end = m.start() + after
            got.append(text[max(0, m.start() - before):end])
            if len(got) == most:
                break
        out[name] = got
    return out


def read(s, again=2):
    signal.signal(signal.SIGALRM, late)
    signal.alarm(90)
    number = s['url'][-14:] if os.environ.get('LATEST') else s['id'][1:]
    out = {'id': s['id'], 'name': s['name'], 'read': number}
    try:
        text = document(number)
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
