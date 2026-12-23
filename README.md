# 공모주 메이커

공모주 청약 달력, 청약 계획, 가계부. 서버 없이 정적 파일만으로 돌아간다.

- `schedule.json`: 모두가 함께 보는 공모주 일정과 휴일
- `logic.js`: 날짜, 달력 배치, 손익 계산
- `store.js`: 저장소. 가계부 기록은 방문자 각자의 브라우저(localStorage)에만 저장된다.
- `image.js`: 블로그용 한 달 달력 이미지
- `app.js`, `style.css`, `index.html`: 화면
- `manifest.webmanifest`, `sw.js`, `icon-*.png`: 휴대폰 홈 화면 앱. 늘 새 파일을 먼저 받고, 인터넷이 끊겼을 때만 받아 둔 파일을 쓴다.
- `prices.js`, `prices.json`: 종목 상세의 상장 후 5거래일 주가. `prices.json`은 `.github/workflows/prices.yml`이 평일에 금융위원회 주식시세정보(공공데이터포털)를 읽어 만든다. 인증키는 저장소 비밀값 `DATA_GO_KR_KEY`에만 둔다.
