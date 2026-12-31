-- =========================================================
-- 진료 전 설문 (survey.html → 관리자 '설문' 탭 · '통계' 탭 요약)
-- schema.sql(is_admin 함수)을 먼저 실행한 뒤 SQL Editor 에서 Run. 여러 번 실행해도 안전합니다.
--
-- 원칙 (건강에 관한 민감정보)
--  · 환자는 설문을 '보낼' 수만 있습니다. 읽기는 관리자(admins 표에 등록된 계정)만 가능합니다.
--  · 개인정보 동의와 민감정보 동의를 모두 받아야 저장됩니다.
--  · 제출일로부터 6개월이 지나면 매일 새벽 자동 삭제합니다. (개인정보처리방침 제3조)
-- =========================================================

create table if not exists public.surveys (
  id           uuid primary key,                          -- 제출할 때 만든 번호 (같은 설문이 두 번 저장되는 것을 막음)
  survey       text not null check (survey in ('body', 'diet', 'pain', 'car', 'rhin')),
  name         text not null check (char_length(name) between 1 and 40),
  phone        text check (phone is null or phone ~ '^0[0-9]{8,10}$'),
  answers      jsonb not null check (jsonb_typeof(answers) = 'object'),
  summary      text not null check (char_length(summary) between 1 and 12000),   -- 차트에 붙여넣는 요약
  flags        text[] not null default '{}' check (cardinality(flags) <= 20),    -- 확인 필요 표시
  done         boolean not null default false,            -- 차트 입력 완료
  client_hash  text,                                      -- 도배 방지용 변환값 (하루 뒤 지움, 원래 주소는 저장 안 함)
  consent_at   timestamptz not null default now(),
  created_at   timestamptz not null default now()
);
create index if not exists surveys_created_idx on public.surveys (created_at desc);

-- 2027-01 설문 추가(통증 · 교통사고 · 비염): 이미 만들어진 표의 허용 목록도 넓힘
alter table public.surveys drop constraint if exists surveys_survey_check;
alter table public.surveys add constraint surveys_survey_check check (survey in ('body', 'diet', 'pain', 'car', 'rhin'));

alter table public.surveys enable row level security;
revoke all on public.surveys from anon, authenticated;
grant select, delete on public.surveys to authenticated;
grant update (done) on public.surveys to authenticated;

drop policy if exists "admin all surveys" on public.surveys;
create policy "admin all surveys" on public.surveys
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- 환자: 설문 보내기 ----------
create or replace function public.submit_survey(
  p_id uuid, p_survey text, p_name text, p_phone text, p_answers jsonb, p_summary text, p_flags text[],
  p_consent boolean default false, p_consent_health boolean default false
) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  v_name  text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  v_flags text[] := coalesce(p_flags, '{}');
  v_hash  text := md5(coalesce(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1), '') || 'bm-survey');
begin
  if not (coalesce(p_consent, false) and coalesce(p_consent_health, false)) then return json_build_object('ok', false, 'error', 'consent'); end if;
  if p_id is null or p_survey is null or p_survey not in ('body', 'diet', 'pain', 'car', 'rhin') then return json_build_object('ok', false, 'error', 'invalid'); end if;
  if char_length(v_name) < 1 or char_length(v_name) > 40 then return json_build_object('ok', false, 'error', 'name'); end if;
  if v_phone is not null and v_phone !~ '^0[0-9]{8,10}$' then return json_build_object('ok', false, 'error', 'phone'); end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or char_length(p_answers::text) > 30000
     or char_length(coalesce(p_summary, '')) not between 1 and 12000
     or cardinality(v_flags) > 20 or char_length(array_to_string(v_flags, ',')) > 600 then
    return json_build_object('ok', false, 'error', 'invalid');
  end if;

  -- 통신이 끊겨 다시 보낸 경우: 이미 저장됐으면 성공으로 답함
  if exists (select 1 from public.surveys where id = p_id) then return json_build_object('ok', true); end if;

  -- 도배 방지 (한의원 와이파이에서 여러 환자가 함께 쓰므로 넉넉하게)
  if (select count(*) from public.surveys s where s.client_hash = v_hash and s.created_at > now() - interval '1 hour') >= 40
     or (select count(*) from public.surveys s where s.created_at > now() - interval '1 day') >= 500 then
    return json_build_object('ok', false, 'error', 'tooMany');
  end if;

  insert into public.surveys (id, survey, name, phone, answers, summary, flags, client_hash)
  values (p_id, p_survey, v_name, v_phone, p_answers, p_summary, v_flags, v_hash)
  on conflict (id) do nothing;
  return json_build_object('ok', true);
end $$;
revoke all on function public.submit_survey(uuid, text, text, text, jsonb, text, text[], boolean, boolean) from public;
grant execute on function public.submit_survey(uuid, text, text, text, jsonb, text, text[], boolean, boolean) to anon, authenticated;

-- ---------- 관리자: 통계 탭 요약 (이름 없이 숫자만) ----------
create or replace function public.survey_stats(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d int := least(greatest(coalesce(p_days, 30), 1), 366);
  today timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  since timestamptz := (date_trunc('day', now() at time zone 'Asia/Seoul') - make_interval(days => d - 1)) at time zone 'Asia/Seoul';
  res jsonb;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select jsonb_build_object(
    'total',   (select count(*) from public.surveys where created_at >= since),
    'today',   (select count(*) from public.surveys where created_at >= today),
    'todo',    (select count(*) from public.surveys where not done),
    'flagged', (select count(*) from public.surveys where created_at >= since and cardinality(flags) > 0),
    'kinds', coalesce((select jsonb_agg(x) from (select survey, count(*) as n from public.surveys where created_at >= since group by survey order by n desc) x), '[]'),
    'flags', coalesce((select jsonb_agg(x) from (select f as flag, count(*) as n from public.surveys s, unnest(s.flags) f where s.created_at >= since group by f order by n desc, f limit 10) x), '[]')
  ) into res;
  return res;
end $$;
revoke all on function public.survey_stats(int) from public, anon;
grant execute on function public.survey_stats(int) to authenticated;

-- ---------- 자동 삭제: 매일 03:20(KST) = 18:20(UTC) ----------
select cron.unschedule('surveys-retention') where exists (select 1 from cron.job where jobname = 'surveys-retention');
select cron.schedule('surveys-retention', '20 18 * * *',
  $$delete from public.surveys where created_at < now() - interval '6 months'; update public.surveys set client_hash = null where client_hash is not null and created_at < now() - interval '1 day'$$);
