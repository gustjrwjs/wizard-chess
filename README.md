# 마법사의 체스

용암 위 지하 전당에서 두는 3D 체스입니다. 잡힌 기물은 그 자리에서 부서집니다.

- `docs/`: 웹에 올라가는 완성본 (GitHub Pages: `main` 브랜치의 `/docs`)
- `site/`: 게임 원본. 고친 뒤 `npm install && npm run build`로 `docs/`를 다시 만듭니다.
- `web-room.js`: 로그인 없는 온라인 방 (공개 MQTT 메시지 서버 여러 곳을 동시에 사용)
- `npm test`: 체스 규칙과 기보 전송 검사
