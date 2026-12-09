# 몽글 달무티 적용

방 목록이 적용된 기존 프로젝트용 업데이트입니다.
1. 압축 안의 파일들을 C:\project\pdf_page_editor_render_split에 같은 경로로 합칩니다.
2. PowerShell에서 아래 두 줄을 실행합니다.

```powershell
cd C:\project\pdf_page_editor_render_split
powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy-dalmuti.ps1
```

설치·테스트·보안 검사가 성공해야 커밋 및 푸시합니다. 다른 작업의 파일이 이미 스테이징되어 있으면 함께 커밋하지 않도록 중단합니다.
3. Render에서 pdf-page-editor와 mongle-game-server 모두 배포 완료를 확인합니다.
4. 아케이드에서 몽글 달무티를 선택하거나 /dalmuti-game.html을 엽니다.

먼저 AI 3명과 연습하기 → 게임 시작으로 익혀보세요.
세부 규칙·온라인 편의 설정·검증 내용은 DALMUTI_README.md에 있습니다.
전체 Node 테스트 132개 통과, npm audit 취약점 0건, 실제 브라우저 4개 세션에서 3판 경기 완료를 확인했습니다.
Windows 자체 실행 검증은 하지 않았습니다. 이 ZIP을 전달하는 시점에 실제 사이트에는 직접 배포하지 않았습니다.
