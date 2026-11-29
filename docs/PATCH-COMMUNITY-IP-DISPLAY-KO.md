# PayKR 댓글 부분 IP 표시 패치 v0.3

## 표시 방식
- 닉네임 바로 옆에 회색의 작은 글씨로 부분 IP를 표시합니다.
- IPv4는 앞의 두 옥텟만 표시합니다. 예: `123.111`
- IPv6는 앞의 48비트에 해당하는 세 그룹만 표시합니다. 예: `2001:db8:abcd`
- 전체 IP 주소는 댓글 테이블에 저장하거나 공개 API로 반환하지 않습니다.
- Cloudflare Worker가 신뢰된 `CF-Connecting-IP` 헤더에서 접두부를 계산합니다. 브라우저 입력값은 사용하지 않습니다.
- 삭제된 댓글은 닉네임과 IP 접두부를 모두 숨깁니다.
- v3 이전 댓글은 과거 IP 접두부를 복원할 수 없으므로 IP 표시가 비어 있습니다. 신규 댓글/답글부터 표시됩니다.

## DB 변경
- Turso 스키마를 3에서 4로 올립니다.
- `comments.ip_prefix` 컬럼을 추가합니다. 기존 데이터는 유지하고, 과거 IP 접두부는 추정하거나 채우지 않습니다.
- 원본 IP는 저장하지 않습니다. 기존 `ip_key`는 속도 제한/중복 방지용 HMAC 값으로 계속 사용합니다.

## 적용
1. 운영 Turso DB 백업
2. 저장소 루트에 패치 적용 및 GitHub Push
3. GitHub Actions `PayKR Turso community setup`에서 `mode=init`
4. `mode=check`에서 `Turso community schema 4: connected; 7 tables verified.` 확인
5. `workers/community`에서 `npx wrangler@4 deploy`
6. 저장소 루트에서 `node scripts/pwa-assets.mjs` 및 `node scripts/check.mjs` 실행 후 Pages 배포

## 개인정보 안내
부분 IP도 네트워크 대역을 드러낼 수 있고 이용자 간 동일 대역 여부를 비교할 수 있습니다. 공개 전에 개인정보처리방침/댓글 작성 안내에 부분 IP가 공개된다는 사실을 명시해야 합니다. 이 패치는 전체 IP를 공개하지 않으며, 부분 IP만 저장합니다.

운영 DB와 Cloudflare Worker는 이 패치 생성 과정에서 변경하지 않았습니다.
