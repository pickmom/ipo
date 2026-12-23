# 자산메이커 공모주

공모주 청약 달력과 가계부. 서버 없이 정적 파일만으로 돌아간다.

- `schedule.json`: 모두가 함께 보는 공모주 일정과 휴일
- `logic.js`: 날짜, 달력 배치, 손익 계산
- `store.js`: 저장소. 가계부 기록은 방문자 각자의 브라우저(localStorage)에만 저장된다.
- `app.js`, `style.css`, `index.html`: 화면
<<<<<<< HEAD
- `dart.json`: DART 공시에서 자동으로 읽은 일정. 직접 고치지 않는다.
- `tools/dart_sync.py`: `dart.json`을 만드는 프로그램. GitHub Actions(`.github/workflows/dart.yml`)가 평일 오전 7시, 오후 7시쯤 돌린다. OpenDART 인증키는 저장소 비밀값 `DART_API_KEY`에만 둔다.

직접 만든 일정(`schedule.json`)이 늘 먼저이고 DART는 빈칸과 없는 종목만 채운다. 값이 서로 다르면 종목의 메모에 표시한다.
=======
- `manifest.webmanifest`, `sw.js`, `icon-*.png`: 휴대폰 홈 화면 앱. 늘 새 파일을 먼저 받고, 인터넷이 끊겼을 때만 받아 둔 파일을 쓴다.
>>>>>>> c7e3a5f0e3cb0ef9f52e183c38d590e380e0c8e8
