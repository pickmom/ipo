"""섹터·테마 초안을 만들 때 읽을 자료를 뽑는다. 회사마다 신고서의 '사업의 내용'에서
하는 일을 적은 문장, 매출 구성, 테마 낱말이 나온 횟수를 모으고 업종코드(회사개황)를 더한다.

분류는 여기서 하지 않는다. 결과는 화면(작업 기록)에만 내고 파일로 남기지 않는다.
사용법: DART_API_KEY=... python3 tools/sector_read.py [회사 이름 ...]   (이름이 없으면 스팩과 철회를 뺀 모든 종목)
환경변수 FIND에 낱말(정규식)을 넣으면 그 낱말이 나온 문장도 뽑는다.
"""
import base64
import gzip
import json
import os
import re
import signal
import sys
import traceback
from concurrent.futures import ProcessPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dart_sync import OUT, PAST, DartError, call, document  # noqa: E402

WORDS = ['HBM', 'CXL', '유리기판', '유리 기판', '온디바이스', '엣지 AI', '생성형', 'LLM', 'NPU', '데이터센터', '자율주행', '협동로봇', '휴머노이드',
         '드론', '무인기', '위성', '발사체', '방위산업', '방산', '전고체', 'LFP', 'ESS', '리튬', '수소', '원자력', '원전', 'SMR', '태양광', '풍력',
         '전력기기', '변압기', '조선', '선박', 'LNG', 'ADC', '비만', 'GLP-1', 'CDMO', '오가노이드', '유전체', '엑소좀', '면역항암', '의료 AI', '의료AI',
         '디지털 헬스', '마이크로바이옴', '필러', '보툴리눔', 'K-뷰티', 'K뷰티', '화장품', 'K-푸드', 'K-POP', 'K팝', '웹툰', '게임', '캐릭터', '전기차', '충전',
         '보안', '블록체인', '스테이블코인', '토큰증권', '핀테크', '클라우드', '반려동물', 'OLED', '디스플레이', '스마트팩토리', '스마트팜', '양자']


def business(text):
    """'사업의 내용' 장. 제목 바로 뒤에 '1. 사업의 개요'가 오는 곳 가운데 가장 긴 덩어리. 없으면 문서 전체."""
    best = ''
    for m in re.finditer(r'사업의 ?내용[ |]{0,9}1 ?\. ?사업의 ?개요', text):
        end = text.find('재무에 관한 사항', m.end())
        part = text[m.start():end if 0 < end < m.start() + 600000 else m.start() + 300000]
        best = max(best, part, key=len)
    return best if len(best) > 5000 else text


def about(text):
    """'당사는 ~하는 기업입니다'처럼 회사가 하는 일을 스스로 적은 문장들."""
    out = []
    for m in re.finditer(r'(?:당사|동사|회사)는 [^.|]{12,320}?다\.', text):
        t = m[0]
        n = 3 * bool(re.search(r'(?:기업|회사|업체|전문)[^.]{0,12}다\.$', t)) + 2 * bool(re.search(r'영위|주력|주요 (?:사업|제품)', t)) + bool(re.search(r'제조|개발|서비스|플랫폼|공급|판매', t)) + bool(re.search(r'설립', t))
        if n > 2 and not re.search(r'비교|신용평가|상장예비|공모|투자자|위험|소송', t):
            out.append((-n, m.start(), t))
    seen, keep = set(), []
    for n, at, t in sorted(out):
        if t[4:30] not in seen:
            seen.add(t[4:30])
            keep.append(t)
    return keep[:7]


class Late(BaseException):
    """dart_sync의 다시 부르기가 삼키지 않도록 일반 오류와 따로 둔다."""


def late(*_):
    raise Late('40초 넘게 걸림')


def read(s, again=2):
    signal.signal(signal.SIGALRM, late)  # DART가 가끔 응답을 끝내지 않아서 한 회사에 40초까지만 기다린다
    signal.alarm(40)
    out = {'id': s['id'], 'name': s['name'], 'url': s['url']}
    try:
        rcp = s['id'][1:]  # 처음 낸 증권신고서. 뒤에 낸 정정 신고서에는 사업의 내용이 빠진 것이 많다.
        text = document(rcp)
        biz = business(text)
        out['size'] = len(biz)
        out['over'] = biz[:1200] if len(biz) < len(text) else ''
        out['about'] = about(biz)
        out['sales'] = [biz[m.start():m.start() + 700] for m in re.finditer(r'(?:주요 ?(?:제품|상품|서비스)|품목별)[^|.]{0,25}(?:현황|매출|비중)(?!처)', biz) if re.search(r'비[중율]', biz[m.start():m.start() + 300]) and '차이' not in biz[m.start():m.start() + 200]][:2]
        if find := os.environ.get('FIND'):
            out['found'] = [m[0] for m in re.finditer(r'[^.|]{0,160}(?:' + find + r')[^.|]{0,160}', biz) if re.search(r'당사|동사', m[0])][:12]
        out['words'] = {w: n for w in WORDS if (n := biz.count(w)) > 2}
        corp = next((f for f in call('list.json', bgn_de=rcp[:8], end_de=rcp[:8], pblntf_ty='C', page_count=100).get('list', []) if f['rcept_no'] == rcp), None)
        if corp:
            c = call('company.json', corp_code=corp['corp_code'])
            out.update(ksic=c.get('induty_code'), corp=c.get('corp_name'), market=c.get('corp_cls'))
    except (DartError, KeyError, ValueError, TypeError, Late) as e:
        print(s['name'], repr(e), traceback.extract_tb(e.__traceback__)[-1].name, flush=True)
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
    part, parts = map(int, os.environ.get('PART', '0/1').split('/'))  # 여러 작업으로 나눠 읽을 때 쓴다
    names = set(sys.argv[1:])
    todo = [s for s in by.values() if (s['name'] in names if names else not s['spac'] and not s['withdrawn'])][part::parts]
    with ProcessPoolExecutor(4) as ex:
        got = list(ex.map(read, todo))
    print(len(got), '개, 오류:', [(g['name'], g['error']) for g in got if 'error' in g], '본문 없음:', [g['name'] for g in got if not g.get('size')])
    data = base64.b64encode(gzip.compress(json.dumps(got, ensure_ascii=False).encode())).decode()
    print('BEGIN')
    for i in range(0, len(data), 4000):
        print(data[i:i + 4000])
    print('END')


if __name__ == '__main__':
    main()
