# 몽글 윷놀이 v1.1.0 — 판 위 조작

기존 몽글 윷놀이 v1.0.0이 설치된 프로젝트에 적용하는 UI 업데이트입니다.
기준 커밋: 76a42cefafb601c64010b315884ec163d7b76092

## 변경 사항

- 윷 던지기, 나온 결과 선택, 대기 말 선택을 말판 내부로 이동했습니다.
- 내 말을 선택하면 이동 가능한 목적지가 빛납니다. 목적지를 직접 눌러 이동합니다.
- 완주도 판 위 출발·도착점의 '완주!' 표시를 눌러 진행합니다.
- 말이 선택한 경로를 따라 움직이며, 이동 중에는 중복 조작을 막습니다.
- 개인전은 최대 네 곳, 팀전은 두 곳의 공유 대기 공간을 표시합니다.
- 좁은 화면에 맞춰 조작 요소가 줄어듭니다. 결과가 많으면 결과 영역을 가로로 스크롤합니다.
- 전체·팀 채팅의 2,000자 제한과 게임 규칙은 그대로 유지합니다.

## 적용

1. 프로젝트를 백업한 뒤 ZIP 안의 폴더 구조 그대로 기존 프로젝트에 덮어씁니다.
2. 별도 설치기 실행 없이 아래 명령으로 테스트하고 커밋합니다.
3. Render의 PDF 사이트 프런트엔드 배포 완료 후 새로고침합니다.

```powershell
cd C:\project\pdf_page_editor_render_split
& {
    npm test --prefix game-server
    if ($LASTEXITCODE -ne 0) { throw "테스트 실패" }
    git add frontend/yut-game.html frontend/yut-game.css frontend/yut-game.js qa/yut-dom-check.cjs YUT_BOARD_UPDATE_README.md YUT_BOARD_UPDATE_TEST.md YUT_CHANGELOG.md
    if ($LASTEXITCODE -ne 0) { throw "git add 실패" }
    git commit -m "윷놀이 판 위 조작과 말 이동 연출 개선"
    if ($LASTEXITCODE -ne 0) { throw "커밋 결과 확인 필요" }
    git push origin main
}
```

게임 서버 파일과 통신 규격은 변경하지 않았습니다. 기존 v1.0.0 서버를 그대로 사용합니다.
이 ZIP은 전체 프로젝트가 아니므로 기존 서버·코어 파일을 삭제하지 마세요.

## 배포 후 화면 확인

AI 연습에서 던지기 → 결과 → 대기 말 → 빛나는 목적지 순서로 눌러보세요.
휴대폰에서도 던지기 버튼과 목적지가 겹치지 않는지 확인해주세요.
온라인 개인전/팀전에서 다른 참가자의 이동 연출과 공유 대기 말을 확인해주세요.
실제 브라우저 화면 배치는 이번 환경에서 확인하지 못했습니다.
