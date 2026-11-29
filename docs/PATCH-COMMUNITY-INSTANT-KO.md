# PayKR 매장 리뷰 즉시 공개 및 익명 작성 패치

## 기능
- 결제 성공/실패 즉시 공개, 기존 1 브라우저 토큰/매장 1표 갱신 유지. 텍스트 후기 즉시 공개. 매장 정보 오류 제보는 기존 pending 유지.
- 기본 닉네임 ㅇㅇ, 닉네임 뒤 8자리 HMAC 기반 표시코드. IP 원문/일부를 공개하지 않음. 동일 브라우저 저장소의 토큰이 유지되면 표시코드가 유지됨. 유일한 사람을 식별하는 회원 계정이 아니며 드물게 표시코드 충돌 가능.
- 후기 비밀번호 6~64자, 랜덤 Salt + 서버 비밀값으로 HMAC 전처리 + PBKDF2-SHA256 100,000회. 비밀번호/해시/원본 IP/actor_id는 공개 API에 반환하지 않음. ACTOR_SECRET을 변경하면 기존 Kakao 매장 연결과 브라우저 식별 및 신규 비밀번호 인증에 영향이 있으므로 기존 값 유지.
- 비밀번호를 통한 다른 브라우저에서 수정·삭제. 기존 비밀번호 없는 후기는 원래 작성한 브라우저에서 수정하며 최초 비밀번호 설정 후 삭제 가능. 원래 브라우저를 잃어버린 기존 후기는 운영자 문의가 필요.
- 매장당 브라우저 토큰 1개 후기, DB 부분 UNIQUE 인덱스. 삭제 후 24시간 재등록 제한. 삭제 시 공개 본문, 닉네임, 비밀번호 해시 제거, 중복 방지 메타데이터 유지.
- 신규 후기: 브라우저 토큰별 30초 간격, 시간당 10개, 하루(최근 24시간) 30개. IP HMAC 기준 시간당 30개/24시간 100개 및 같은 IP/매장/정규화된 동일 본문 24시간 차단. 공유 IP 이용자는 동일 문구 작성 시 제한될 수 있음. 기존 Worker IP/actor 분당 제한 유지. 결제 투표는 토큰당 매장 1표이며 동일 사람의 여러 기기/VPN까지 완전 구분하지 못함.
- 비밀번호 인증: 같은 후기와 IP 조합에서 10분 동안 5회 시도 후 제한, 성공 시 해당 조합 초기화. 기존 IP/actor 분당 제한 및 후기별 분당 제한 병행. Cloudflare 지역별 rate limit은 근사치, DB 제한은 SQLite 쿼리로 강제. Turnstile은 사이트 키/비밀키 미설정으로 미적용.
- 신고는 1인(브라우저 토큰) 1회, 자동 숨김 없음. 운영자가 필요 시 Turso comment_reports를 조회하고 comments.status를 hidden으로 설정 가능. 별도 관리자 UI 없음.
- 자동 갱신, 한국어/영어 리뷰 UI 유지(다른 언어는 기존처럼 영어 폴백). 기존 언어 감지 패치 포함.
- IP와 본문 비교용 HMAC은 최근 24시간 제한에만 사용. 매일 GitHub Actions prune으로 만료된 키 제거(실행 주기상 최대 약 48시간 보관 가능), 만료 인증 시도도 정리. 별도 개인정보 처리방침에 수집 항목, 보관기간, 삭제 요청 절차 반영 필요.

## 기존 DB 마이그레이션 및 배포 (운영 환경 미실행)
1. Turso DB 백업/스냅샷을 먼저 확보하고 테스트용 pending 행이 있다면 정리한다. init은 기존 pending 결제/후기를 실제 공개한다. 동일 매장+actor 중복 후기는 기존 공개 후기 우선, 그 안에서 최신 1개만 유지하고 나머지는 hidden으로 보존한다. 기존 hidden 행은 그대로 유지한다.
2. 변경 파일 ZIP을 저장소 루트에 덮어쓴다. 기존 `src/config/community.js`와 Cloudflare 비밀값은 건드리지 않는다.
3. GitHub Desktop으로 커밋/Push. Actions > PayKR Turso community setup > Run workflow > main > mode init. 성공 후 mode check로 `Turso community schema 2: connected; 6 tables verified.` 확인. 운영 트래픽이 적은 시간에 수행한다. 기존 Worker가 여전히 동작하는 짧은 전환 구간에서 새 pending 행이 생길 수 있다.
4. 저장소 루트에서 PowerShell: `cd workers/community` 다음 `npx wrangler@4 deploy`. 기존 Worker와 기존 secret을 유지한다. Worker 배포 전에 DB init 성공을 확인한다.
5. 전환 기간에 생성된 pending 기록이 있다면 Turso SQL 콘솔에서 다음을 실행한다 (테스트 데이터 제외 여부를 먼저 확인). 부분 UNIQUE 인덱스가 이미 적용되어 있으므로 동일 매장/actor 중복 활성 후기는 허용되지 않는다.
   ```sql
   UPDATE payment_reports SET status='published' WHERE status='pending';
   UPDATE comments SET status='published' WHERE status='pending';
   ```
6. 저장소 루트에서 `node scripts/pwa-assets.mjs` 및 `node scripts/check.mjs`를 실행한다. 운영 설정이 원본과 다르면 자산 해시가 변경되므로 pwa-assets.js도 커밋/Push한다. 브라우저/PWA 새로고침 및 캐시 업데이트 후 실제 공공데이터/Kakao 매장에서 확인한다. GitHub Pages가 자동 배포된다면 3~4단계 사이에 짧은 리뷰 기능 불일치가 있을 수 있다. 무중단에 가깝게 하려면 백엔드/마이그레이션 파일만 먼저 커밋해 init·Worker 배포 후 나머지 UI/PWA 파일을 커밋한다.
7. GitHub Actions 예약 prune 실행 성공을 확인한다. 운영 DB 직접 쓰기, 실제 Worker 실행시간(특히 무료 플랜의 PBKDF2 CPU 제한), 기기/PWA UI 테스트는 본 패치 작성 환경에서 검증하지 못했다.

## 커밋 메시지
`fix: publish store reviews instantly and prevent anonymous review abuse`

## 검증
Node 22 SQLite 인메모리 DB를 이용한 HTTP 모의 Worker 테스트 및 전체 scripts/check.mjs 실행. 운영 서비스로 실제 쓰기 요청하지 않음.
