/* =========================================================
   Supabase 연결 설정
   - 두 값을 채우면 예약이 Supabase DB에 저장됩니다.
   - 비워 두면 예전처럼 이 브라우저에만 저장되는 시안 모드로 동작합니다.
   - 여기에는 공개용 키(anon / publishable)만 넣습니다.
     service_role · secret 키는 절대 넣지 마세요. (DB 전체 권한)
   ========================================================= */
window.BM_CONFIG = {
  SUPABASE_URL: "https://gvxqgttxrqxdiivluazl.supabase.co",           // 서울 리전 프로젝트
  SUPABASE_ANON_KEY: "sb_publishable_iUkbvV9Eu-zAmDfQAPxjIg_tkNW27pU", // 공개용(publishable) 키
};
