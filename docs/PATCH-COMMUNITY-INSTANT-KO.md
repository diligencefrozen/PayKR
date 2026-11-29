# 결제 제보 즉시 공개 관련 운영 참고

결제 성공/실패 제보의 즉시 공개 동작은 현재 `workers/community/src/index.mjs`에서 `status='published'`로 저장하도록 구현되어 있습니다.

이전 v0.1 패치에서 안내한 schema 2 절차는 최신 댓글 스레드 패치 v0.3에서 schema 4로 확장되었습니다. 현재 적용 절차와 검증 기준은 `PATCH-COMMUNITY-THREADS-KO.md`를 따르세요.

운영 화면에서 결제 제보가 계속 검토 대기로 표시되면 운영 Cloudflare Worker가 최신 소스인지 확인하고 재배포해야 합니다. 프런트엔드 문구만 바꾸는 것으로는 DB 상태나 Worker 동작이 바뀌지 않습니다.
