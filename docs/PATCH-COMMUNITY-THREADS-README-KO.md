PayKR 댓글 UX 및 스레드 기능 패치 v0.3

적용 방법
1. ZIP 내부의 PayKR-main 폴더 구조를 유지해 저장소 루트에 덮어씁니다.
2. Turso DB를 백업합니다.
3. GitHub Actions > PayKR Turso community setup > mode=init 실행
4. mode=check에서 schema 4 / 7 tables 확인
5. workers/community 폴더에서 npx wrangler@4 deploy
6. 저장소 루트에서 node scripts/pwa-assets.mjs 및 node scripts/check.mjs 실행
7. 프런트엔드 배포

중요
- 운영 DB 마이그레이션과 Cloudflare Worker 배포는 이 패치 파일 생성 과정에서 실행하지 않았습니다.
- 새 댓글/답글은 닉네임과 비밀번호가 필수입니다.
- 비밀번호는 서버에서 해시 처리하며 원문은 저장하지 않습니다.
- 답글은 최대 3단계, 좋아요는 브라우저 식별 토큰 기준 중복 방지됩니다.
- 기존 비밀번호 없는 댓글은 원래 브라우저에서만 관리할 수 있으며, 수정할 때 새 비밀번호를 등록해야 교차 기기 수정이 가능합니다.
