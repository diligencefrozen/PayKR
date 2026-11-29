PayKR 댓글 UX 및 부분 IP 표시 패치 v0.3

포함 내용
- Instagram 스타일 미니멀 댓글 UI, 3단계 답글, 좋아요, 최신순/좋아요순
- 닉네임 및 비밀번호 필수, 비밀번호 인증 수정/삭제
- 닉네임 옆에 부분 IP 표시: IPv4는 앞 두 옥텟(123.111), IPv6는 앞 세 그룹(/48)
- 원본 IP는 저장하거나 공개하지 않고, Cloudflare CF-Connecting-IP에서 서버가 접두부만 추출
- 삭제 댓글은 IP 접두부 숨김, 기존 댓글은 과거 IP를 알 수 없어 신규 작성분부터 표시
- Turso 스키마 4 마이그레이션

적용 순서
1. 운영 Turso DB 백업
2. ZIP의 폴더 구조를 저장소 루트에 덮어쓰기
3. GitHub Push
4. GitHub Actions > PayKR Turso community setup > mode=init
5. mode=check에서 `Turso community schema 4: connected; 7 tables verified.` 확인
6. `workers/community`에서 `npx wrangler@4 deploy`
7. 저장소 루트에서 `node scripts/pwa-assets.mjs` 및 `node scripts/check.mjs` 실행 후 Pages 배포

주의
- 운영 DB/Worker 배포는 이 패치 생성 과정에서 실행하지 않았습니다.
- 부분 IP도 공개 정보가 되므로 개인정보처리방침 및 댓글 작성 안내에 공개 사실을 고지하세요.
- 자세한 내용은 `docs/PATCH-COMMUNITY-IP-DISPLAY-KO.md`를 확인하세요.
