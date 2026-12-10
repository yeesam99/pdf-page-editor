# 몽글 블러프 v1.0.0 — 바퀴벌레 포커

기존 pdf-page-editor 아케이드에 추가하는 2~6인 온라인 게임입니다.
기준 프로젝트 커밋: 03a9320 (윷놀이 v1.2.0 반영 main).

## 화면과 기능

- 초록색 타원 테이블을 둘러앉는 배치. 내 자리는 항상 아래쪽입니다.
- 좌석별 아바타/색상, 손패 개수, 공개 카드 종류와 개수, 패배 직전 경고.
- 선언·판정·채팅은 해당 참가자의 말풍선으로 표시합니다.
- 손패 선택 → 주장할 동물 → 상대 좌석 또는 이름 버튼 선택 → 건네기.
- 받는 사람은 진짜/거짓말 판단 또는 몰래 보고 넘기기를 선택합니다.
- 카드 전달 애니메이션, 판정 후 2.4초 공개, 내 실제 카드 비공개 표시.
- 2~6인 온라인 방 생성/준비/초대 코드/공개 방 목록/다시하기.
- 나 + AI 1/3/5명으로 오프라인 연습. AI는 자기 손패·자기가 본 카드만으로 판단하는 간단한 연습 상대입니다.
- 전체 채팅 최대 2,000자, 빠른 말풍선, 모바일 채팅 창, 한글 조합 입력 대응.
- 온라인 동작당 45초, 지연·퇴장 자동 진행, 연결 종료 후 60초 재접속 유예.
- 실물 카드 이미지와 로고를 사용하지 않고 CSS/유니코드 아이콘으로 표현했습니다. 아이콘 모양은 OS마다 다를 수 있습니다.

## 규칙

8종류 × 8장으로 진행합니다. 주장이 맞는지 판단에 성공하면 마지막으로 카드를 건넨 사람이, 실패하면 판단한 사람이 공개 카드를 받습니다.
몰래 보기를 선택하면 판단으로 되돌아가지 않고 아직 안 본 다른 사람에게 반드시 넘깁니다.
카드를 받은 사람이 새 카드를 냅니다. 같은 동물 4장이 쌓이거나 새 카드를 내야 할 때 손패가 없으면 패배하고, 나머지는 함께 승리합니다.
2인전은 무작위 10장을 빼고 27장씩 나누며, 넘기기 없이 같은 종류 5장으로 패배합니다.
선공은 온라인에서 무작위로 정합니다. 45초 제한·AI 대체·공개 시간은 웹 버전 진행 편의를 위한 기능입니다.

규칙 확인 자료:
https://www.schmidtspiele.de/files/Onlinespiele/Produkte/40829%20-%20Kakerlakenpoker/40829_Kakerlakenpoker_DE_GB_FR_IT.pdf

## 적용 및 배포

1. ZIP 내용물을 기존 `C:\project\pdf_page_editor_render_split`에 폴더 구조 그대로 덮어씁니다.
2. 아래 PowerShell 명령을 실행합니다. 새 폴더에서 단독 실행하는 패키지가 아닙니다.

```powershell
cd C:\project\pdf_page_editor_render_split

& {
    node install-roach-game.cjs
    if ($LASTEXITCODE -ne 0) { throw "설치 실패" }

    node --test game-server/test/roach.test.cjs game-server/test/roach-socket.test.cjs
    if ($LASTEXITCODE -ne 0) { throw "테스트 실패" }

    git add frontend/roach* frontend/arcade.html game-server/roach*.cjs game-server/server.cjs game-server/test/roach* qa/roach* install-roach-game.cjs ROACH_GAME_*.md
    if ($LASTEXITCODE -ne 0) { throw "git add 실패" }

    git commit -m "몽글 바퀴벌레 포커 온라인 게임 추가"
    if ($LASTEXITCODE -ne 0) { throw "커밋 결과 확인 필요" }

    git push origin main
}
```

설치기는 기존 server.cjs/arcade.html에 필요한 연결만 추가하고 최초 원본을 `.before-roach`로 백업합니다. 두 번 실행해도 중복 추가하지 않습니다. 백업 파일은 커밋할 필요가 없습니다.
연결 지점을 찾지 못하면 쓰기 전에 중단합니다. 오류가 나면 강제로 치환하지 말고 현재 파일을 확인해주세요.

기존 의존성이 없다면 테스트 전 `npm ci --prefix game-server`를 실행하세요. 새 제품 의존성은 없습니다.

**Render의 게임 서버와 프런트엔드를 모두 배포해야 합니다.**
- 게임 서버 Build: `npm ci --prefix game-server`
- 게임 서버 Start: `npm start --prefix game-server`
- 기존 서버 URL/ALLOWED_ORIGINS 설정을 그대로 사용합니다.
- 게임 경로: `/roach-game.html`
- WebSocket 경로: `/roach-ws`
- 게임 서버 `/health` 응답의 `games`에 `roach`가 있는지 확인합니다.
- 연결 실패 시 게임 서버 배포 완료 여부와 브라우저 강력 새로고침을 확인합니다.

## 확인 범위와 운영 특성

테스트 내역은 ROACH_GAME_TEST.md를 참고하세요. 실제 브라우저 화면 배치와 실기기 터치는 이번 환경에서 검증하지 못했습니다.
방·채팅은 서버 메모리에만 저장됩니다. 서버 재시작/재배포 시 진행 중인 방은 사라집니다. 현재 구조는 게임 서버 한 인스턴스를 기준으로 합니다.
AI 연습 중 채팅은 로컬 말풍선 체험용이며, 실제 사람에게 전송되지 않습니다.
