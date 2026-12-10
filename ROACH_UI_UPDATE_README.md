# 몽글 블러프 v1.1.0 — 초보자용 화면

바퀴벌레 포커 v1.0.0이 설치된 기존 프로젝트에 덮어쓰는 프런트엔드 업데이트입니다.

## 변경 내용

- 큰 테이블의 높이를 줄이고 조작 영역을 더 가까이 배치했습니다.
- 카드 선택 → 상대 선택 → 말할 동물 선택 → 내용 확인 후 전송 순서로 진행합니다.
- 현재 필요한 선택지만 표시하며, 위의 단계 버튼으로 이전 선택을 바꿀 수 있습니다.
- 같은 동물 카드는 한 칸에 모아 장수를 표시합니다. 누르면 그중 한 장을 선택합니다.
- 마지막 화면에서 '나만 아는 실제 카드'와 '상대에게 할 말'을 구분합니다. 최종 전송 전에는 카드를 내지 않습니다.
- 받는 화면은 '바퀴벌레 맞아요 / 다른 동물이에요'처럼 현재 주장에 맞춰 설명합니다.
- 추리 성공/실패 시 누가 받는지, 몰래 보기 이후에는 반드시 넘겨야 한다는 점을 안내합니다.
- 마지막 수신자 또는 2인전에서 넘길 수 없는 이유를 표시합니다.
- 같은 종류 4장(2인전은 5장)을 받으면 패배한다는 안내를 항상 표시합니다.

## 적용

ZIP 폴더 구조 그대로 기존 프로젝트에 덮어쓰세요. 설치기는 다시 실행하지 않아도 됩니다.
서버와 게임 규칙 변경은 없습니다. 프런트엔드 배포만 필요합니다.

```powershell
cd C:\project\pdf_page_editor_render_split

& {
    node --check frontend/roach-game.js
    if ($LASTEXITCODE -ne 0) { throw "스크립트 검사 실패" }

    git add frontend/roach-game.html frontend/roach-game.css frontend/roach-game.js qa/roach-dom-check.cjs qa/roach-browser-check.py ROACH_UI_UPDATE_*.md
    if ($LASTEXITCODE -ne 0) { throw "git add 실패" }

    git commit -m "바퀴벌레 포커 초보자 단계별 UI 개선"
    if ($LASTEXITCODE -ne 0) { throw "커밋 결과 확인 필요" }

    git push origin main
}
```

배포 후 새로고침하고 AI 연습에서 카드 한 장을 선택해보세요.
상대 선택 단계부터 다른 플레이어의 좌석도 눌러 선택할 수 있습니다.
같은 동물 3장이 보이는 경우 카드 하나를 눌러도 한 장만 보내며, 남은 장수는 자동으로 줄어듭니다.
