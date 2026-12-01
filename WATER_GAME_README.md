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

## 1.1.0 디자인 업데이트
원작 에셋을 포함하지 않는 자체 Canvas 그래픽입니다. 입체 블록·나무 상자, 얼굴/몸/걷기 동작, 광택 물풍선, 움직이는 물결, 아이템 아이콘, 결과 패널, 모바일 버튼을 개선했습니다. 정적 맵은 캐시하여 매 프레임 재생성을 피합니다.
기존 1.0.0 설치자는 frontend/water-game.html과 frontend/water-game.js를 교체하면 됩니다. 최초 설치자는 위 설치 절차를 실행하세요.
테스트: node --test game-server/test/water.test.cjs game-server/test/water-ui.test.cjs (총 6개). 렌더러 테스트는 모의 Canvas로 실행 경로를 검사하며 실제 브라우저 시각 검증을 대체하지 않습니다.

## 1.2.0 내 물풍선 범위·능력치
- 내가 설치한 물풍선만 옅은 파란 점선으로 직접 폭발 범위를 표시합니다.
- 벽 앞에서 멈추고 상자/다른 물풍선 칸까지 표시합니다. 연쇄 폭발의 추가 범위는 포함하지 않습니다.
- 맵이 바뀌면 표시도 갱신합니다. 설치 당시 물풍선의 사거리를 사용합니다.
- 경기장 위에 물줄기 N칸, 설치 중/최대 개수, 이동속도 단계(기본 1단계)를 표시합니다.
- 기존 설치자는 frontend/water-game.html, frontend/water-game.js를 교체하고 프런트엔드를 배포하세요. 서버 변경은 없습니다.
- 테스트: node --test game-server/test/water.test.cjs game-server/test/water-ui.test.cjs game-server/test/water-preview.test.cjs (9개 통과). 실제 브라우저/Render 검증은 미실시.

## 1.3.0 연속 이동
칸 단위 이동을 연속 좌표로 변경했습니다. 서버는 약 60Hz로 이동을 처리하고 20Hz로 상태를 전달합니다. 내 캐릭터 입력은 클라이언트에서 즉시 예측하고 서버 상태와 보정하며, 다른 캐릭터는 프레임 시간에 따른 보간을 사용합니다. 벽 모서리에서 통로 중심으로 이동을 보조합니다. 이동 속도 수치는 기존과 동일합니다.
서버와 브라우저가 frontend/water-motion.js의 동일한 충돌 로직을 사용합니다. 물풍선은 가장 가까운 칸에 설치하며 설치 시 겹쳐 있던 캐릭터는 빠져나올 수 있지만 재진입할 수 없습니다. 아이템과 물줄기 판정도 연속 좌표에 맞췄습니다.

### 기존 버전에서 업데이트
압축을 프로젝트 루트에 풀고 아래 명령을 실행하세요. 이번에는 게임 서버와 프런트엔드를 모두 배포해야 합니다. 서버 배포 시 진행 중인 방은 초기화됩니다.
```powershell
node install-water-game.cjs
node --test game-server/test/water.test.cjs game-server/test/water-ui.test.cjs game-server/test/water-preview.test.cjs game-server/test/water-motion.test.cjs
git add frontend/water-game.html frontend/water-game.js frontend/water-motion.js game-server/water-core.cjs game-server/water-service.cjs game-server/server.cjs game-server/test/water.test.cjs game-server/test/water-ui.test.cjs game-server/test/water-motion.test.cjs install-water-game.cjs WATER_GAME_README.md WATER_GAME_CHANGELOG.md WATER_GAME_TEST.md
git commit -m "물풍선 연속 이동과 입력 예측 적용"
git push origin main
```
설치 스크립트는 새 이동 모듈의 게임 서버 정적 제공도 연결합니다. 서버의 require 경로 때문에 frontend/water-motion.js도 반드시 함께 배포하세요. 15개 자동 테스트 통과. 실제 네트워크 지연 환경의 조작감과 모바일 플레이는 배포 후 확인이 필요합니다.

## 1.4.0 중앙선 이동·입력 순번 동기화
- 한 칸의 중앙에서 다음 칸 중앙으로 연속 이동합니다. 방향 변경은 진행 중인 칸을 마친 뒤 반영됩니다. 키를 놓으면 현재 목적지 중심에서 정지합니다.
- 각 이동 입력에 순번을 부여합니다. 서버 확인 순번 이전 입력을 버리고 미처리 입력만 서버 좌표 위에 재적용합니다. 과거 서버 좌표로 매번 당기던 보정을 제거했습니다.
- 서버는 시간 예산으로 입력 소비량을 제한합니다. 라운드 식별값으로 이전 경기 입력을 무시합니다.
- 프런트엔드와 게임 서버 모두 배포한 뒤 새로고침해야 합니다. 구버전 서버 접속 시 업데이트 안내를 표시합니다.
- 실제 장애물 변경/피격 등 예측과 서버 판정이 달라지는 경우 위치 정정은 발생할 수 있습니다.

압축을 프로젝트 최상위에 풀고 node install-water-game.cjs 실행 후 기존 1.3.0과 같은 파일 목록으로 커밋/푸시하세요. 18개 자동 테스트 통과. 실제 Render 네트워크에서 체감 검증은 미실시입니다.
