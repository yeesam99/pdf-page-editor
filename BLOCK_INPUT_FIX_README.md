# 몽글 블록 온라인 입력 수정 1.0.0

## 원인과 변경
서버가 12ms 이내 연속 입력을 실행하지 않고 ack를 증가시켰습니다. 클라이언트가 이미 예측한 이동/회전을 처리 완료로 판단해 제거하면서 블록이 되돌아갈 수 있었습니다. 해당 시간 간격 드롭을 제거하고 실제 처리 후 ack를 기록합니다.
기존 WebSocket의 초당 100개 메시지 제한, 중복 순번/이전 라운드 거부는 유지됩니다. 점수전·공격전·팀전에 공통 적용합니다. 게임 전체의 동기화 문제가 모두 해결됐다는 의미는 아닙니다.

## 적용
압축을 프로젝트 루트에 풀고 아래 명령을 실행하세요. 설치 파일은 rooms.cjs의 해당 부분만 수정하므로 다른 게임이나 서버 파일을 교체하지 않습니다.
```powershell
cd C:\project\pdf_page_editor_render_split
node fix-block-input.cjs
node --test game-server/test/block-input-regression.test.cjs game-server/test/rooms.test.cjs game-server/test/battle.test.cjs
git add game-server/rooms.cjs game-server/test/block-input-regression.test.cjs fix-block-input.cjs BLOCK_INPUT_FIX_README.md
git commit -m "온라인 블록 연속 입력 누락과 되돌림 수정"
git push origin main
```
Render의 mongle-game-server를 새 커밋으로 배포하세요. 프런트엔드 배포는 불필요합니다. 서버 재시작 시 진행 중인 방이 초기화됩니다.

## 변경 이력 및 테스트
1.0.0: 입력 드롭 제거, 실제 실행 후 확인 순번 기록.
점수전/공격전/팀전 동시 도착 입력 3개 회귀 테스트와 지연된 상태+미처리 입력 재적용 테스트를 추가했습니다. 기존 방/공격 규칙 테스트 포함 17개 통과. 실제 Render 및 브라우저 플레이는 검증하지 않았습니다.
