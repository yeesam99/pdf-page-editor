# v1.1.0 검증 기록

- `npm test --prefix game-server`: 158개 통과, 실패 0개.
- `node --check frontend/yut-game.js`: 통과.
- `git diff --check`: 통과.
- linkedom 기반 `qa/yut-dom-check.cjs`: 판 안 조작 요소, 이동 목적지 클릭, 지름길, 완주 클릭, 4인/팀 대기 공간, 애니메이션 종료와 중복 입력 방지 검증 통과.
- 기존 채팅 Unicode 2,000자/2,001자, IME, 중복 전송 대기, XSS 문자열 처리, 모바일 미확인 표시 테스트 통과.

DOM 검증은 테스트 환경에 별도 설치한 linkedom을 사용했습니다. 제품 의존성에는 추가하지 않았습니다.
Web Animations API는 모의 구현으로 생명주기만 확인했습니다.
실제 브라우저 미리보기에 접근할 수 없어 시각적 배치·실기기 애니메이션 및 실서버 다중 접속은 확인하지 못했습니다.
