# 자산메이커 공모주

공모주 청약 달력과 가계부. 서버 없이 정적 파일만으로 돌아간다.

- `schedule.json`: 모두가 함께 보는 공모주 일정과 휴일
- `logic.js`: 날짜, 달력 배치, 손익 계산
- `store.js`: 저장소. 가계부 기록은 방문자 각자의 브라우저(localStorage)에만 저장된다.
- `app.js`, `style.css`, `index.html`: 화면
- `manifest.webmanifest`, `sw.js`, `icon-*.png`: 휴대폰 홈 화면 앱. 늘 새 파일을 먼저 받고, 인터넷이 끊겼을 때만 받아 둔 파일을 쓴다.
