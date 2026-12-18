-- =========================================================
-- 청주 바른몸한의원 · 예약 DB (Supabase)
-- Supabase 대시보드 → SQL Editor 에 통째로 붙여 넣고 Run.
-- 여러 번 실행해도 안전하게 작성했습니다.
--
-- 보안 원칙
--  · 환자(로그인 안 한 방문자)는 예약 표를 직접 읽거나 쓸 수 없습니다.
--    → 정해진 함수 두 개만 쓸 수 있습니다.
--      taken_slots(날짜)      : 그날 찬 시간만 (이름·전화번호 없음)
--      create_reservation(…)  : 서버에서 규칙을 다시 검사한 뒤 예약 저장
--  · 휴진일은 누구나 읽을 수 있습니다 (개인정보 없음).
--  · admins 표에 등록된 계정만 예약을 보고 바꿀 수 있습니다.
--  · 같은 시간 중복 예약은 DB가 막습니다 (유일 인덱스).
-- =========================================================

-- ---------- 표 ----------
create table if not exists public.reservations (
  id          uuid primary key default gen_random_uuid(),
  date        date not null,
  time        text not null check (time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  name        text not null check (char_length(name) between 1 and 40),
  phone       text not null check (phone ~ '^0[0-9]{8,10}$'),
  visit       text not null default 'first' check (visit in ('first', 'again')),
  concern     text check (concern is null or char_length(concern) <= 40),
  wish        text check (wish is null or char_length(wish) <= 300),
  status      text not null default 'requested' check (status in ('requested', 'confirmed', 'changed', 'canceled')),
  source      text not null default 'web' check (source in ('web', 'phone')),
  consent_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 같은 날짜·시간에 살아 있는 예약은 하나만
create unique index if not exists reservations_one_per_slot
  on public.reservations (date, time)
  where status in ('requested', 'confirmed', 'changed');
create index if not exists reservations_date_idx on public.reservations (date);

create table if not exists public.closed_days (
  date        date primary key,
  reason      text not null default '휴진' check (char_length(reason) <= 50),
  created_at  timestamptz not null default now()
);

create table if not exists public.admins (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);

-- 수정 시각 자동 기록
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists reservations_touch on public.reservations;
create trigger reservations_touch before update on public.reservations
  for each row execute function public.touch_updated_at();

-- ---------- 관리자 확인 ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- 접근 규칙 (RLS) ----------
alter table public.reservations enable row level security;
alter table public.closed_days  enable row level security;
alter table public.admins       enable row level security;

-- 표 권한 (프로젝트 설정과 관계없이 명시. 실제 허용 범위는 아래 RLS 규칙이 정함)
grant usage on schema public to anon, authenticated;
revoke all on public.reservations from anon;
revoke all on public.admins from anon;
revoke insert, update, delete on public.closed_days from anon;
grant select on public.closed_days to anon;
grant select, insert, update, delete on public.reservations to authenticated;
grant select, insert, update, delete on public.closed_days to authenticated;
grant select on public.admins to authenticated;

drop policy if exists "admin all reservations" on public.reservations;
create policy "admin all reservations" on public.reservations
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "anyone reads closed days" on public.closed_days;
create policy "anyone reads closed days" on public.closed_days
  for select to anon, authenticated using (true);

drop policy if exists "admin writes closed days" on public.closed_days;
create policy "admin writes closed days" on public.closed_days
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "see own admin row" on public.admins;
create policy "see own admin row" on public.admins
  for select to authenticated using (user_id = auth.uid());

-- ---------- 진료 규칙 (js/store.js 와 같은 규칙) ----------
-- 평일 09:00~17:30 (12:30~14:00 점심 제외), 토 09:00~12:00, 일·12/25·1/1·휴진일 불가, 30분 단위
create or replace function public.is_valid_slot(p_date date, p_time text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  d   int := extract(dow from p_date);
  m   int;
  md  text := to_char(p_date, 'MM-DD');
begin
  if p_time !~ '^[0-2][0-9]:[0-5][0-9]$' then return false; end if;
  m := split_part(p_time, ':', 1)::int * 60 + split_part(p_time, ':', 2)::int;
  if m % 30 <> 0 then return false; end if;
  if d = 0 or md in ('12-25', '01-01') then return false; end if;
  if exists (select 1 from public.closed_days c where c.date = p_date) then return false; end if;
  if d = 6 then return m >= 540 and m + 30 <= 750; end if;
  return m >= 540 and m + 30 <= 1080 and not (m >= 750 and m < 840);
end $$;

-- ---------- 환자용 함수 ----------
-- 그날 이미 찬 시간 (개인정보 없이 시간만)
create or replace function public.taken_slots(p_date date) returns setof text
language sql stable security definer set search_path = public as $$
  select r.time from public.reservations r
  where r.date = p_date and r.status in ('requested', 'confirmed', 'changed');
$$;

-- 예약 요청 저장 (서버에서 다시 검사)
create or replace function public.create_reservation(
  p_date date, p_time text, p_name text, p_phone text,
  p_visit text default 'first', p_concern text default null, p_wish text default null,
  p_consent boolean default false
) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  now_kst  timestamp := (now() at time zone 'Asia/Seoul');
  today    date := now_kst::date;
  slot_min int;
  v_phone  text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
begin
  if not coalesce(p_consent, false) then return json_build_object('ok', false, 'error', 'consent'); end if;
  if p_date is null or p_date < today or p_date > today + 60 then return json_build_object('ok', false, 'error', 'invalid'); end if;
  if not public.is_valid_slot(p_date, p_time) then return json_build_object('ok', false, 'error', 'invalid'); end if;
  slot_min := split_part(p_time, ':', 1)::int * 60 + split_part(p_time, ':', 2)::int;
  if p_date = today and slot_min < extract(hour from now_kst) * 60 + extract(minute from now_kst) + 30 then
    return json_build_object('ok', false, 'error', 'invalid');
  end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 40 or v_phone !~ '^01[0-9]{8,9}$' then
    return json_build_object('ok', false, 'error', 'invalid');
  end if;
  -- 도배 방지: 같은 번호로 10분 안에 3건 이상, 또는 앞으로 남은 예약 3건 이상이면 거절
  if (select count(*) from public.reservations r where r.phone = v_phone and r.created_at > now() - interval '10 minutes') >= 3
     or (select count(*) from public.reservations r where r.phone = v_phone and r.date >= today and r.status in ('requested', 'confirmed', 'changed')) >= 3 then
    return json_build_object('ok', false, 'error', 'tooMany');
  end if;

  insert into public.reservations (date, time, name, phone, visit, concern, wish, status, source, consent_at)
  values (p_date, p_time, trim(p_name), v_phone,
          case when p_visit = 'again' then 'again' else 'first' end,
          nullif(left(coalesce(p_concern, ''), 40), ''),
          nullif(left(trim(coalesce(p_wish, '')), 300), ''),
          'requested', 'web', now());
  return json_build_object('ok', true);
exception when unique_violation then
  return json_build_object('ok', false, 'error', 'slotTaken');
end $$;

revoke all on function public.taken_slots(date) from public;
revoke all on function public.create_reservation(date, text, text, text, text, text, text, boolean) from public;
revoke all on function public.is_valid_slot(date, text) from public;
grant execute on function public.taken_slots(date) to anon, authenticated;
grant execute on function public.create_reservation(date, text, text, text, text, text, text, boolean) to anon, authenticated;
grant execute on function public.is_admin() to authenticated;
