-- 개인정보처리방침: 온라인 예약 정보는 예약일로부터 6개월 보관 후 파기
-- 매일 03:00(KST) = 18:00(UTC)에 예약일이 6개월 넘게 지난 예약을 삭제합니다. (pg_cron, 2026-12-20 Supabase에 적용)
-- 삭제된 예약은 복구할 수 없습니다. 보관 기간을 바꾸면 개인정보처리방침(privacy.html, en/, ja/)도 함께 고칩니다.

select cron.schedule(
  'reservations-retention',
  '0 18 * * *',
  $$delete from public.reservations where date < current_date - interval '6 months'$$
);

-- 확인: select jobid, jobname, schedule, active, command from cron.job order by jobid;
-- 끄기: select cron.unschedule('reservations-retention');
