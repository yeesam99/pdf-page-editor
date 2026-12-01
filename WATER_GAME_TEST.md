# 1.2.0 검증
node --check frontend/water-game.js
node --test game-server/test/water.test.cjs game-server/test/water-ui.test.cjs game-server/test/water-preview.test.cjs

9개 통과: 안전 스폰, 물풍선 제한/차단, 연쇄폭발/탈출, 이동/승패, 6인 WebSocket, 렌더러 실행 경로, 서버 폭발 범위 일치, 상자 제거/설치 시 사거리, 다른 물풍선/맵 경계.
렌더러 테스트는 모의 Canvas 사용. 실제 브라우저와 배포 서버 검증은 별도 필요.
수동 확인: 2인 입장 후 내 물풍선만 점선 표시, 상자 파괴 후 범위 변화, 설치 개수 감소/증가, 아이템 획득 시 능력치 변화, 모바일에서 능력치 줄 표시.

## 1.3.0
node --test game-server/test/water.test.cjs game-server/test/water-ui.test.cjs game-server/test/water-preview.test.cjs game-server/test/water-motion.test.cjs
15개 통과. 추가 검증: 60/120프레임 이동거리 일치, 벽/상자 관통 방지, 물풍선 탈출/재진입 차단, 회전 보조, 입력 정지/갇힘, 소수 좌표의 아이템/물줄기 판정. 렌더러 테스트에 로컬 예측 실행 포함.
실제 브라우저의 FPS, WAN 지연/패킷 지연 상황, 모바일 조작감은 미측정.
