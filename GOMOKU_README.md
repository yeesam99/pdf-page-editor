# 몽글 오목 v1.0.0

15×15 자유룰 오목, 2인 온라인 대전 및 서버 연결 없이 실행하는 AI 연습입니다.

## 적용

달무티와 공통 방 목록까지 반영한 yeesam99/pdf-page-editor main `0071472`에서 확인했습니다. ZIP 내용을 프로젝트 최상위에 풀어 폴더를 합치세요. 기존 다른 파일/폴더는 삭제하지 않습니다.
설치기는 기존 game-server/server.cjs, frontend/arcade.html에 필요한 연결만 추가하고 .before-gomoku 백업을 남깁니다. 반복 실행 시 중복 추가하지 않습니다. 서버 구조가 달라 연결 지점을 찾을 수 없으면 쓰기 전에 중단합니다.

PowerShell에서 아래 블록을 한 번에 실행하세요. 각 단계 실패 시 다음 단계로 넘어가지 않습니다.

```powershell
cd C:\project\pdf_page_editor_render_split
& {
    node install-gomoku-game.cjs
    if ($LASTEXITCODE -ne 0) { throw "오목 설치 실패" }

    npm ci --prefix game-server
    if ($LASTEXITCODE -ne 0) { throw "의존성 설치 실패" }

    npm test --prefix game-server
    if ($LASTEXITCODE -ne 0) { throw "테스트 실패" }

    git add frontend/gomoku-core.js frontend/gomoku-game.html frontend/gomoku-game.css frontend/gomoku-game.js frontend/arcade.html game-server/gomoku-service.cjs game-server/server.cjs game-server/test/gomoku.test.cjs game-server/test/gomoku-socket.test.cjs install-gomoku-game.cjs GOMOKU_README.md GOMOKU_CHANGELOG.md GOMOKU_TEST.md qa/gomoku-dom-check.cjs
    if ($LASTEXITCODE -ne 0) { throw "git add 실패" }

    git commit -m "몽글 오목 온라인 대전 및 AI 연습 추가"
    if ($LASTEXITCODE -ne 0) { throw "커밋 실패 또는 커밋할 변경 없음: git status 확인" }

    git push origin main
    if ($LASTEXITCODE -ne 0) { throw "푸시 실패" }
}
```

Render의 pdf-page-editor와 mongle-game-server를 모두 배포하세요. 자동 배포가 꺼져 있다면 최신 커밋을 각각 배포합니다. 서버 재시작 시 메모리의 기존 방이 초기화됩니다.
접속: https://pdf-page-editor.onrender.com/gomoku-game.html 또는 아케이드 로비 → 몽글 오목.

## 규칙과 조작

- 15×15 자유룰: 흑백 모두 가로/세로/대각선으로 **5개 이상** 연결하면 승리합니다. 3·3, 4·4, 장목 금수는 적용하지 않습니다. 렌주룰이 아닙니다.
- 빈 교차점을 한 번 클릭/터치하여 착수합니다. 방향키로 위치를 이동하고 Enter/Space로도 착수할 수 있습니다.
- 마지막 돌에 테두리, 승리한 돌에 민트색 강조, 수순 보기 체크박스를 제공합니다.
- 온라인: 닉네임 → 방 생성 또는 목록/코드 입장 → 두 사람 준비 → 방장 시작. 흑백은 매 경기 무작위이며 흑이 선공입니다.
- 한 수 60초. 시간 초과/기권/진행 중 나가기는 패배입니다. 연결이 끊겨도 시간은 정지하지 않습니다. 같은 탭에서 60초 이내 재접속하면 보드가 복구됩니다. 연결 종료가 60초를 넘으면 패배 처리됩니다.
- 종료 후 방장이 '다시 대기'를 누르면 모두 준비를 다시 하고 새 경기를 시작합니다. 나간 자리에는 새 참가자가 입장할 수 있습니다.
- 온라인에는 되돌리기가 없습니다. 서버가 차례, 좌표, 빈자리, 보드 리비전과 승패를 검증합니다.
- AI 연습: 쉬움/보통, 흑/백 선택, 시간 제한 없음, 내 마지막 착수와 그 이후 AI 착수를 함께 되돌리기. 경기가 끝나면 새 연습을 시작합니다. AI는 주변 후보와 공격/방어 패턴을 평가하며 즉시 승리/패배 방어를 우선합니다. 전문 오목 엔진이나 고급 탐색 AI는 아닙니다.

## 구성과 설정

새 의존성, DB, 외부 이미지/폰트가 필요하지 않습니다. 기존 Node 22 이상 및 ws를 사용합니다.
- frontend/gomoku-core.js: 공유 규칙/AI 엔진
- frontend/gomoku-game.html/.css/.js: 화면과 로컬 연습
- game-server/gomoku-service.cjs: /gomoku-ws 온라인 대전
- 기존 /rooms?game=gomoku 및 공통 방 목록 UI 재사용
- frontend/block-online-config.js의 게임 서버 주소와 ALLOWED_ORIGINS는 기존 설정 사용
- 서버는 메모리 방을 사용하므로 기존처럼 단일 인스턴스로 실행합니다.

AI 연습은 페이지 파일을 불러온 이후 서버 없이 진행합니다. 별도의 설치형/PWA 패키지를 이번에 추가한 것은 아닙니다. 기존 데스크톱 런처 단축키와의 통합은 포함하지 않습니다.
