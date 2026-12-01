# 몽글 물풍선 1.0.0

자체 그래픽을 사용하는 2~6인 온라인 물풍선 대전입니다. 기존 몽글 게임 서버(ws 의존성)를 사용합니다.

## 적용
압축 파일을 프로젝트 최상위에 풀어 frontend와 game-server 폴더를 합칩니다. 기존 파일을 백업하고 아래 명령을 실행합니다.

```powershell
cd C:\project\pdf_page_editor_render_split
node install-water-game.cjs
node --test game-server/test/water.test.cjs
git add game-server/water-core.cjs game-server/water-service.cjs game-server/server.cjs game-server/test/water.test.cjs frontend/water-game.html frontend/water-game.js frontend/arcade.html install-water-game.cjs WATER_GAME_README.md
git commit -m "몽글 물풍선 6인 온라인 대전 추가"
git push origin main
```

설치 스크립트가 현재 server.cjs에 서비스와 정적 파일을 연결하고 arcade.html에 카드를 추가합니다. 반복 실행해도 중복 추가하지 않습니다. 서버 구조 확인 오류가 발생하면 임의로 서버 전체를 덮어쓰지 말고 현재 소스를 확인하세요.

Render 프런트엔드와 mongle-game-server를 모두 새 커밋으로 배포하세요. 주소는 /water-game.html 입니다. 기존 block-online-config.js의 BLOCK_ONLINE_SERVER를 사용합니다. 게임 서버의 ALLOWED_ORIGINS에는 프런트엔드의 정확한 출처(예: https://pdf-page-editor.onrender.com)가 있어야 합니다. 추가 npm 의존성이나 DB는 없습니다.

## 게임
- 닉네임 입력 → 방 만들기 → 6자리 코드 공유 → 다른 참가자 입장 → 방장 시작.
- 방향키/WASD 이동, Space 물풍선, Shift 갇혔을 때 탈출(한 판에 한 번).
- 모바일 방향 버튼과 물풍선/탈출 버튼 제공.
- 3초 카운트다운, 3분 경기. 마지막 생존자 승리, 시간 종료 시 여러 명 생존하면 무승부.
- 물풍선은 약 2.2초 뒤 십자로 폭발합니다. 벽에서 멈추고 상자를 부수며 다른 물풍선을 연쇄 폭발시킵니다.
- 물줄기에 맞으면 5초간 갇힙니다. 상대가 닿거나 시간이 지나면 탈락합니다.
- B: 설치 개수, R: 물줄기 길이, S: 이동 속도 아이템.
- 재경기마다 상자와 아이템 배치가 새로 정해집니다.
- 새로고침 시 같은 탭에서 재접속을 시도합니다. 연결 끊김 30초 이후 탈락 처리됩니다.

## 확인 및 범위
Node 문법 검사와 자동 테스트 5개(스폰, 장애물/물줄기, 연쇄폭발/탈출, 승패, 실제 WebSocket 6인 입장 및 7인 거절)를 통과했습니다. 브라우저 화면과 실제 Render 다중 사용자 플레이는 배포 후 확인해야 합니다.

온라인 개인전만 포함합니다. 혼자 플레이/AI/팀전/영구 전적은 없습니다. 서버 재시작 시 방과 진행 중 경기는 초기화됩니다. Render 인스턴스는 1개로 운영하세요. 기존 게임 서버와 PDF 서버 코드를 통째로 교체하지 않는 추가 패키지입니다.
