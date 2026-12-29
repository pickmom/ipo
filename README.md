# 공모주 메이커

공모주 청약 달력, 청약 계획, 투자기록. 서버 없이 정적 파일만으로 돌아간다.

- `schedule.json`: 모두가 함께 보는 공모주 일정과 휴일
- `logic.js`: 날짜, 달력 배치, 손익 계산
- `store.js`: 저장소. 투자기록은 방문자 각자의 브라우저(localStorage)에만 저장된다.
- `image.js`: 블로그용 한 달 달력 이미지
- `app.js`, `style.css`, `index.html`: 화면
- `dart.json`: DART 공시에서 자동으로 읽은 일정. 직접 고치지 않는다.
- `dart-past.json`: 2024년 1월부터의 지난 일정. 한 번 만들어 두고 그대로 쓴다. 다시 만들려면 이 파일을 지운다.
- `tools/dart_sync.py`: `dart.json`을 만드는 프로그램. GitHub Actions(`.github/workflows/dart.yml`)가 평일 오전 7시, 오후 7시쯤 돌린다. OpenDART 인증키는 저장소 비밀값 `DART_API_KEY`에만 둔다.

직접 만든 일정(`schedule.json`)이 늘 먼저이고 DART는 빈칸과 없는 종목만 채운다. 값이 서로 다르면 종목의 메모에 표시한다.
- `manifest.webmanifest`, `sw.js`, `icon-*.png`: 휴대폰 홈 화면 앱. 늘 새 파일을 먼저 받고, 인터넷이 끊겼을 때만 받아 둔 파일을 쓴다.
- `prices.js`, `prices.json`: 종목 상세의 상장 후 5거래일 주가. `prices.json`은 `.github/workflows/prices.yml`이 평일에 금융위원회 주식시세정보(공공데이터포털)를 읽어 만든다. 인증키는 저장소 비밀값 `DATA_GO_KR_KEY`에만 둔다.
- `returns.js`: 통계 탭의 공모주 통계(균등 배정 수익률). `prices.json`과 발행실적의 1인 평균 균등 배정 수량으로 브라우저에서 계산한다. 시험은 `node tools/test_returns.js`. 바로 가는 주소는 `#returns`.
- `news.js`: 소식 게시판(`#news`)과 첫 화면의 소식 한 줄. 글은 Q&A와 같은 Supabase에 있고 운영자만 쓸 수 있다. 저장소 설정은 `tools/news.sql`, 시험은 `node tools/test_news.js`.
- `posts.js`: 종목 창의 블로그 글 링크(기업분석, 수요예측, 발행실적)와 목록의 📝 표시. 글 번호는 Q&A와 같은 Supabase에 있고 운영자만 연결할 수 있다. 저장소 설정은 `tools/posts.sql`, 시험은 `node tools/test_posts.js`.
- `ranges.js`: 공모주 통계의 조건별 수익률(`#range`, 조건은 `#range/lock`처럼). 조건은 `CONDS`에 한 줄씩 더한다. 시험은 `node tools/test_ranges.js`.
- `trends.js`: 공모주 통계의 월별 추이(`#monthly`), 매도 시점(`#timing`), 배정 수량(`#allot`). 브라우저에서 계산한다. 시험은 `node tools/test_trends.js`.
- `sectors.js`, `sectors.json`: 통계 탭의 섹터별 통계(`#sectors`)와 종목 창의 섹터·테마. `sectors.json`은 초안이고, 운영자가 사이트에서 고친 값은 Q&A와 같은 Supabase에 있으며 늘 초안보다 먼저다. 저장소 설정은 `tools/sectors.sql`, 시험은 `node tools/test_sectors.js`.
- `tools/sector_draft.py`: 새 공모주에 섹터 초안을 붙인다. `.github/workflows/sector-draft.yml`이 DART 일정 확인 뒤마다 돌린다. 이미 있는 종목은 바꾸지 않는다. 배우는 글은 `tools/sector_train.json`, 정확도는 `python3 tools/sector_draft.py --check`로 잰다.
