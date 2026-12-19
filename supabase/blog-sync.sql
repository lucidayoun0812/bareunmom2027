-- 네이버 블로그 새 글 → 칼럼 임시저장 자동 가져오기 (15분마다)
-- 홈페이지 서버(/api/blog-sync)가 블로그 글을 칼럼 형식으로 바꿔 주고,
-- 이 예약 작업이 새 글만 골라 '임시저장'으로 넣습니다. 발행은 관리자가 확인한 뒤 직접 합니다.

create extension if not exists http with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- 상태 (공개 접근 없음)
create table if not exists public.blog_sync (
  id          int primary key default 1 check (id = 1),
  site        text not null,                 -- 홈페이지 주소 (도메인을 바꾸면 여기도 바꿔 주세요)
  since_logno bigint not null,               -- 이 번호보다 새 블로그 글만 가져옴
  last_run    timestamptz,
  last_result text
);
alter table public.blog_sync enable row level security;
insert into public.blog_sync (site, since_logno)
values ('https://bareunmom2027-5kb9.vercel.app', 224413445284)
on conflict (id) do nothing;

create or replace function public.sync_naver_blog()
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  cfg public.blog_sync; lst jsonb; it jsonb; post jsonb; r extensions.http_response;
  added int := 0; errs int := 0; maxno bigint;
begin
  -- 홈페이지에서 부를 때는 관리자만
  if session_user = 'authenticator' and not public.is_admin() then raise exception 'not allowed'; end if;
  select * into cfg from public.blog_sync where id = 1;
  maxno := cfg.since_logno;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '25000');
  r := extensions.http_get(cfg.site || '/api/blog-sync');
  if r.status <> 200 then
    update public.blog_sync set last_run = now(), last_result = 'list error ' || r.status where id = 1;
    return 'list error';
  end if;
  lst := r.content::jsonb;
  for it in select * from jsonb_array_elements(lst -> 'items') order by (value ->> 'logNo')::bigint loop
    continue when (it ->> 'logNo')::bigint <= cfg.since_logno;
    continue when exists (select 1 from public.columns where slug = 'blog-' || (it ->> 'logNo'));
    begin
      r := extensions.http_get(cfg.site || '/api/blog-sync?logNo=' || (it ->> 'logNo'));
      if r.status <> 200 then errs := errs + 1; continue; end if;
      post := r.content::jsonb;
      insert into public.columns (slug, title, summary, body, category, cover, tags, status, published_at)
      values (post ->> 'slug', post ->> 'title', coalesce(post ->> 'summary', ''), post ->> 'body',
              coalesce(post ->> 'category', 'etc'), post ->> 'cover', '{}', 'draft', null)
      on conflict (slug) do nothing;
      added := added + 1;
      maxno := greatest(maxno, (it ->> 'logNo')::bigint);
    exception when others then errs := errs + 1;
    end;
  end loop;
  -- 가져온 글은 다시 가져오지 않음 (관리자가 지워도)
  update public.blog_sync set since_logno = maxno, last_run = now(),
    last_result = added || '개 가져옴' || case when errs > 0 then ', 실패 ' || errs else '' end where id = 1;
  return added || ' added, ' || errs || ' failed';
end $$;

revoke execute on function public.sync_naver_blog() from public, anon;
grant execute on function public.sync_naver_blog() to authenticated;

select cron.unschedule('naver-blog-sync') where exists (select 1 from cron.job where jobname = 'naver-blog-sync');
select cron.schedule('naver-blog-sync', '*/15 * * * *', 'select public.sync_naver_blog()');
