-- =========================================================
-- 방문 통계 · AI 지표 (관리자 '통계' 탭)
-- - 홈페이지 앞단(middleware.js)이 페이지 요청마다 한 줄씩 기록합니다.
-- - 개인정보(IP · 이름 · 쿠키)는 저장하지 않습니다: 시간, 페이지 주소, 언어, 들어온 경로, 검색 로봇 이름만.
-- - 1년이 지난 기록은 매일 새벽 자동 삭제합니다. (개인정보처리방침 제9조)
-- - 기록용 비밀값은 저장소에 올리지 않습니다. 아래 'CHANGE_ME' 자리에 넣고, 같은 값을 Vercel 환경변수 HIT_KEY에 넣습니다.
-- =========================================================

create table if not exists public.site_hits (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  kind       text not null check (kind in ('view', 'bot')),
  path       text not null,
  lang       text not null default 'ko',
  entry      boolean not null default false,   -- 바깥(검색 · 직접 입력 등)에서 들어온 첫 페이지 = 방문 1회
  src        text,                             -- 들어온 곳 (naver, google, chatgpt …)
  src_group  text,                             -- search · ai · blog · social · direct · other · internal
  bot        text,                             -- 로봇 이름 (ChatGPT-User …)
  bot_group  text                              -- ai_user · ai_search · ai_train · search
);
create index if not exists site_hits_at on public.site_hits (at);
alter table public.site_hits enable row level security;   -- 정책 없음: 아래 함수로만 읽고 씁니다

create table if not exists public.site_hit_key (id int primary key default 1 check (id = 1), key text not null);
alter table public.site_hit_key enable row level security;
-- insert into public.site_hit_key (id, key) values (1, 'CHANGE_ME') on conflict (id) do update set key = excluded.key;

-- 기록 (middleware 전용: 비밀값이 맞을 때만)
create or replace function public.log_hit(p_key text, p_kind text, p_path text, p_lang text, p_entry boolean,
  p_src text, p_src_group text, p_bot text, p_bot_group text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_key is null or p_key <> (select key from public.site_hit_key where id = 1) then return; end if;
  if p_kind not in ('view', 'bot') then return; end if;
  insert into public.site_hits (kind, path, lang, entry, src, src_group, bot, bot_group)
  values (p_kind, left(coalesce(p_path, '/'), 200), left(coalesce(p_lang, 'ko'), 2), coalesce(p_entry, false),
          left(p_src, 40), left(p_src_group, 20), left(p_bot, 40), left(p_bot_group, 20));
end $$;
revoke all on function public.log_hit(text, text, text, text, boolean, text, text, text, text) from public;
grant execute on function public.log_hit(text, text, text, text, boolean, text, text, text, text) to anon, authenticated;

-- 집계 (관리자 전용). p_days: 최근 며칠 (한국 시간 기준, 오늘 포함)
create or replace function public.site_stats(p_days int default 30)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  d int := least(greatest(coalesce(p_days, 30), 1), 366);
  since timestamptz := (date_trunc('day', now() at time zone 'Asia/Seoul') - make_interval(days => d - 1)) at time zone 'Asia/Seoul';
  today timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  res jsonb;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  with h as (select * from public.site_hits where at >= since),
       v as (select * from h where kind = 'view'),
       b as (select * from h where kind = 'bot')
  select jsonb_build_object(
    'days', d,
    'today', jsonb_build_object(
      'visits', (select count(*) from public.site_hits where kind = 'view' and entry and at >= today),
      'views',  (select count(*) from public.site_hits where kind = 'view' and at >= today),
      'ai_refs', (select count(*) from public.site_hits where kind = 'view' and src_group = 'ai' and at >= today),
      'ai_reads', (select count(*) from public.site_hits where kind = 'bot' and bot_group = 'ai_user' and at >= today)),
    'total', jsonb_build_object(
      'visits', (select count(*) from v where entry),
      'views',  (select count(*) from v),
      'ai_refs', (select count(*) from v where src_group = 'ai'),
      'ai_reads', (select count(*) from b where bot_group = 'ai_user'),
      'ai_crawls', (select count(*) from b where bot_group in ('ai_search', 'ai_train'))),
    'daily', coalesce((select jsonb_agg(x order by x.day) from (
        select to_char(g.day, 'YYYY-MM-DD') as day,
               (select count(*) from v where entry and (at at time zone 'Asia/Seoul')::date = g.day) as visits,
               (select count(*) from v where (at at time zone 'Asia/Seoul')::date = g.day) as views,
               (select count(*) from v where src_group = 'ai' and (at at time zone 'Asia/Seoul')::date = g.day) as ai_refs,
               (select count(*) from b where bot_group = 'ai_user' and (at at time zone 'Asia/Seoul')::date = g.day) as ai_reads
        from generate_series((since at time zone 'Asia/Seoul')::date, (now() at time zone 'Asia/Seoul')::date, interval '1 day') as g(day)) x), '[]'),
    'pages', coalesce((select jsonb_agg(x) from (select path, count(*) as n from v group by path order by n desc limit 15) x), '[]'),
    'sources', coalesce((select jsonb_agg(x) from (select src_group as grp, src, count(*) as n from v where entry group by src_group, src order by n desc limit 20) x), '[]'),
    'langs', coalesce((select jsonb_agg(x) from (select lang, count(*) as n from v group by lang order by n desc) x), '[]'),
    'ai_refs', coalesce((select jsonb_agg(x) from (select src, count(*) as n from v where src_group = 'ai' group by src order by n desc) x), '[]'),
    'ai_ref_pages', coalesce((select jsonb_agg(x) from (select path, count(*) as n from v where src_group = 'ai' group by path order by n desc limit 10) x), '[]'),
    'bots', coalesce((select jsonb_agg(x) from (select bot_group as grp, bot, count(*) as n from b group by bot_group, bot order by n desc) x), '[]'),
    'ai_read_pages', coalesce((select jsonb_agg(x) from (select path, count(*) as n from b where bot_group = 'ai_user' group by path order by n desc limit 10) x), '[]')
  ) into res;
  return res;
end $$;
revoke all on function public.site_stats(int) from public;
grant execute on function public.site_stats(int) to authenticated;

-- 1년 지난 기록 자동 삭제: 매일 03:10(KST) = 18:10(UTC)
select cron.unschedule('site-hits-retention') where exists (select 1 from cron.job where jobname = 'site-hits-retention');
select cron.schedule('site-hits-retention', '10 18 * * *', $$delete from public.site_hits where at < now() - interval '1 year'$$);
