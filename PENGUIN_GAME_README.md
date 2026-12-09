# 몽글 펭귄파티 v1.0.0

기존 PDF 사이트/몽글 아케이드에 추가하는 2~6인 온라인 카드 게임입니다. Node 22와 기존 ws 의존성을 사용하며 DB와 외부 이미지/폰트 의존성은 없습니다. 자체 CSS 펭귄 그림을 사용합니다.

## 설치 및 배포
ZIP 내용을 C:\project\pdf_page_editor_render_split 최상위에 풀어 폴더를 합치세요.
```powershell
cd C:\project\pdf_page_editor_render_split
node install-penguin-game.cjs
node --test game-server/test/penguin.test.cjs game-server/test/penguin-socket.test.cjs
git add frontend/penguin-core.js frontend/penguin-game.html frontend/penguin-game.css frontend/penguin-game.js frontend/arcade.html game-server/penguin-service.cjs game-server/server.cjs game-server/test/penguin.test.cjs game-server/test/penguin-socket.test.cjs install-penguin-game.cjs PENGUIN_GAME_README.md PENGUIN_GAME_CHANGELOG.md PENGUIN_GAME_TEST.md
git commit -m "몽글 펭귄파티 6인 온라인 카드 게임 추가"
git push origin main
```
Render의 프런트엔드와 mongle-game-server를 모두 배포하세요. 서버 재시작으로 진행 중인 방이 초기화됩니다. 진입 주소: https://pdf-page-editor.onrender.com/penguin-game.html

설치기는 현재 server.cjs의 정적 파일 목록, WebSocket 라우팅, 서비스 시작/종료를 연결하고 arcade.html에 카드를 추가합니다. 기존 파일 전체를 교체하지 않습니다. 변경 전 파일은 .before-penguin 확장자로 백업하며 같은 설치기를 반복 실행해도 중복 추가되지 않습니다. 구조가 다른 경우 자동 변경을 중단합니다.
기존 frontend/block-online-config.js의 BLOCK_ONLINE_SERVER를 재사용합니다. 서버 ALLOWED_ORIGINS에 https://pdf-page-editor.onrender.com이 포함되어야 합니다. 서버 인스턴스 1개로 운영하세요(방은 메모리에 저장).

## 사용
닉네임 → 방 만들기/코드 입장 → 모두 준비 → 방장 시작. 내 손패의 색을 선택하면 합법적인 위치만 초록색 점선과 +로 활성화됩니다. 다른 빈자리는 비활성 표시됩니다. 자리 클릭으로 카드를 놓습니다. 위층 자리에는 두 받침 카드가 허용하는 기호를 표시하며 마우스를 올리거나 키보드로 초점을 맞추면 받침 카드도 강조됩니다.

색 이름과 기호: 산호 ♥ / 숲 ♣ / 햇살 ★ / 라일락 ◆ / 바다 ●. 색이 비슷하게 보여도 기호와 이름으로 구분합니다. 손패는 색별 묶음과 장수로 표시하며 상대 손패의 색은 전송하지 않습니다. 색상 이름만 자체 테마로 바꿨으며 바다 카드가 8장, 나머지 각 7장입니다.

## 규칙
아래층은 양 끝에만 확장하며 최대 8장입니다. 위층은 바로 아래 이웃한 두 카드 중 하나와 같은 색만 놓습니다. 2인은 8장을 제외하고 각 14장, 아래층 7장입니다. 5인은 남는 한 장을 바닥에 놓습니다.
차례에 합법적인 카드가 없으면 자동으로 해당 라운드를 마치며 남은 장수만큼 벌점이 더해집니다. 손패를 다 쓰면 기존 벌점에서 최대 2점을 뺍니다(최소 0). 인원수만큼 라운드 진행 후 최저 벌점 승리, 공동 우승 가능. 시작 참가자는 라운드마다 순환합니다.
참고 규칙서: https://gamers-hq.de/media/pdf/36/1a/4e/PenguinParty_rule_KR_ol.pdf

## 온라인 편의 규칙
- 한 차례 90초. 시간 초과 시 서버가 가능한 카드 하나를 자동 배치합니다.
- 같은 탭의 세션 정보로 자동 재접속. 연결 끊김 후 60초가 지나면 기권입니다.
- 진행 중 나가기 역시 기권이며 이후 라운드에 복귀하지 않고 우승에서 제외됩니다. 남은/이후 배분 손패는 벌점 처리됩니다.
- 방장 연결이 끊기면 연결된 참가자에게 방장 권한을 넘깁니다.
- 모든 참가자가 나간 빈 방은 일정 시간 뒤 삭제됩니다. 로그인/DB/영구 전적/싱글 AI는 포함하지 않습니다.

## 설치 범위
기준 저장소: yeesam99/pdf-page-editor, main 968c597. PDF API 변경은 없습니다. 배포 자체는 자동 수행하지 않았습니다.
