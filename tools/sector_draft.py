"""새로 나온 공모주에 섹터 초안을 붙인다. 이미 sectors.json에 있는 종목은 절대 바꾸지 않는다.

이미 나눠 둔 종목의 신고서 글(sector_train.json)과 섹터를 배워서, 새 종목의 글과 가장 가까운 섹터를 고른다.
미리 재 보니 열 개 중 여덟 개쯤 맞는다. 차이가 뚜렷하지 않으면 sure를 false로 두고, 그 종목은 픽맘이 고를 때까지 방문자에게 보이지 않는다.
픽맘이 사이트에서 고친 값은 Supabase에 있고 언제나 이 초안보다 먼저다. 테마는 자동으로 붙이지 않는다.

사용법: DART_API_KEY=... python3 tools/sector_draft.py
        python3 tools/sector_draft.py --check   (이미 나눠 둔 종목으로 얼마나 맞는지 재기)
"""
import json
import os
import re
import sys

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import make_pipeline
from sklearn.svm import LinearSVC

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from sector_read import read  # noqa: E402

SECTORS, TRAIN = os.path.join(HERE, '..', 'sectors.json'), os.path.join(HERE, 'sector_train.json')
SURE = 0.2  # 1등과 2등의 점수 차이가 이보다 크면 방문자에게도 바로 보인다


def words(x):
    """신고서에서 뽑은 자료(sector_read.read의 결과)를 배울 글 한 줄로 만든다."""
    t = ' '.join([a for a in x['about'] if not re.search('투자일임|수요예측|공시', a)] + x['sales'][:1]) + ' ' + x['over']
    k = x.get('ksic') or ''
    return re.sub(r'[\d,.%()|\-\s]+', ' ', t).strip() + ''.join(f' 업종{k[:n]}' for n in (2, 3, 4) if k)


def model():
    return make_pipeline(TfidfVectorizer(analyzer='char_wb', ngram_range=(2, 4), min_df=2, max_df=.5, sublinear_tf=True), LinearSVC(class_weight='balanced'))


def best(scores, names):
    """줄마다 (고른 섹터, 1등과 2등의 차이)."""
    order = np.argsort(-scores, axis=1)
    return [(str(names[o[0]]), float(s[o[0]] - s[o[1]])) for s, o in zip(scores, order)]


def load(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def fresh(dart, stocks):
    """초안이 필요한 새 종목."""
    return [s for s in dart if not s['spac'] and not s['withdrawn'] and s['id'] not in stocks]


def main():
    data, train = load(SECTORS), load(TRAIN)
    stocks = data['stocks']
    train = [t for t in train if t['id'] in stocks]
    x, y = [t['text'] for t in train], np.array([stocks[t['id']]['sector'] for t in train])

    if '--check' in sys.argv:
        from sklearn.model_selection import StratifiedKFold, cross_val_predict
        names = np.unique(y)
        got = best(cross_val_predict(model(), x, y, cv=StratifiedKFold(5, shuffle=True, random_state=1), method='decision_function'), names)
        sure = [g == t for (g, m), t in zip(got, y) if m >= SURE]
        print(f'전체 {len(y)}종목 중 {sum(g == t for (g, _), t in zip(got, y))}개 맞음, 뚜렷한 {len(sure)}종목 중 {sum(sure)}개 맞음')
        return

    # 뒤늦게 찾아 넣은 지난 종목도 초안을 받도록 두 파일을 함께 본다
    todo = fresh([s for f in ('dart.json', 'dart-past.json') for s in load(os.path.join(HERE, '..', f))['stocks']], stocks)
    print('새 종목:', [s['name'] for s in todo])
    if not todo:
        return
    fit = model().fit(x, y)
    for s in todo:
        old = next((v for v in stocks.values() if v['name'] == s['name']), None)
        if old:  # 같은 회사가 신고서를 다시 낸 경우
            stocks[s['id']] = dict(old)
            continue
        got = read(s)
        if 'about' not in got or not words(got):
            print(s['name'], '글을 읽지 못해 다음에 다시 해요.')
            continue
        [(sector, gap)] = best(fit.decision_function([words(got)]), fit.classes_)
        stocks[s['id']] = {'name': s['name'], 'sector': sector, 'themes': [], 'what': '', 'by': 'auto', 'sure': gap >= SURE}
        print(s['name'], sector, round(gap, 2))
    with open(SECTORS, 'w', encoding='utf-8') as f:
        f.write(json.dumps(data, ensure_ascii=False, indent=1) + '\n')


if __name__ == '__main__':
    main()
