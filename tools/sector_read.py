"""섹터·테마 초안을 만들 때 읽을 자료를 뽑는다. 회사마다 신고서의 '사업의 내용'에서
사업 개요, 매출 구성, 테마 낱말이 나온 횟수를 모으고 업종코드(회사개황)를 더한다.

분류는 여기서 하지 않는다. 결과는 화면(작업 기록)에만 내고 파일로 남기지 않는다.
사용법: DART_API_KEY=... python3 tools/sector_read.py [회사 이름 ...]   (이름이 없으면 스팩과 철회를 뺀 모든 종목)
"""
import base64
import gzip
import json
import os
import re
import sys
from concurrent.futures import ProcessPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dart_sync import OUT, PAST, DartError, call, document  # noqa: E402

WORDS = ['HBM', 'CXL', '유리기판', '유리 기판', '온디바이스', '엣지 AI', '생성형', 'LLM', 'NPU', '데이터센터', '자율주행', '협동로봇', '휴머노이드',
         '드론', '무인기', '위성', '발사체', '방위산업', '방산', '전고체', 'LFP', 'ESS', '리튬', '수소', '원자력', '원전', 'SMR', '태양광', '풍력',
         '전력기기', '변압기', '조선', '선박', 'LNG', 'ADC', '비만', 'GLP-1', 'CDMO', '오가노이드', '유전체', '엑소좀', '면역항암', '의료 AI', '의료AI',
         '디지털 헬스', '마이크로바이옴', '필러', '보툴리눔', 'K-뷰티', 'K뷰티', '화장품', 'K-푸드', 'K-POP', 'K팝', '웹툰', '게임', '캐릭터', '전기차', '충전',
         '보안', '블록체인', '스테이블코인', '토큰증권', '핀테크', '클라우드', '반려동물', 'OLED', '디스플레이', '스마트팩토리', '스마트팜', '양자']


def business(text):
    """'사업의 내용' 장. 본문 속 언급이 아니라 '1. 사업의 개요'가 바로 이어지는 진짜 제목을 먼저 찾고, 가장 긴 덩어리를 고른다."""
    best, head = '', r'(?:II|Ⅱ)\s*\.\s*사업의\s*내용'
    for m in list(re.finditer(head + r'[\s|]*(?=1\s*\.\s*사업의\s*개요)', text)) or re.finditer(head, text):
        end = re.search(r'(?:III|Ⅲ)\s*\.\s*재무에\s*관한\s*사항', text[m.end():])
        part = text[m.end():m.end() + (end.start() if end else 300000)]
        best = max(best, part, key=len)
    return best


def read(s):
    out = {'id': s['id'], 'name': s['name'], 'url': s['url']}
    try:
        rcp = s['id'][1:]  # 처음 낸 증권신고서. 뒤에 낸 정정 신고서에는 사업의 내용이 빠진 것이 많다.
        biz = business(document(rcp))
        out['size'] = len(biz)
        out['over'] = biz[:3500]
        m = re.search(r'(?:주요\s*제품\s*(?:및|등)|매출\s*(?:구성|현황)|품목별\s*매출)', biz[3500:])
        out['sales'] = biz[3500 + m.start():][:2000] if m else ''
        out['words'] = {w: n for w in WORDS if (n := biz.count(w)) > 2}
        corp = next((f for f in call('list.json', bgn_de=rcp[:8], end_de=rcp[:8], pblntf_ty='C', page_count=100).get('list', []) if f['rcept_no'] == rcp), None)
        if corp:
            c = call('company.json', corp_code=corp['corp_code'])
            out.update(ksic=c.get('induty_code'), corp=c.get('corp_name'), market=c.get('corp_cls'))
    except (DartError, KeyError, ValueError, TypeError) as e:
        out['error'] = str(e)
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
