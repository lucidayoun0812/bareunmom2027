-- =========================================================
-- 청주 바른몸한의원 · 원장 의학 칼럼 (Supabase)
-- schema.sql 을 먼저 실행한 뒤, 이 파일을 SQL Editor 에 붙여 넣고 Run.
-- 여러 번 실행해도 안전합니다.
--
-- 원칙
--  · 글은 관리자(원장 · 직원)만 쓰고 고칠 수 있습니다.
--  · 누구나 '발행'된 글만 읽을 수 있습니다. 임시저장 글은 보이지 않습니다.
--  · 칼럼 사진은 공개 저장소에 두며, 올리고 지우는 것은 관리자만 할 수 있습니다.
-- =========================================================

create table if not exists public.columns (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),  -- 주소용 이름
  title         text not null check (char_length(title) between 1 and 120),
  summary       text not null default '' check (char_length(summary) <= 300),
  body          text not null default '' check (char_length(body) <= 40000),  -- 간단한 서식 (## 소제목, **굵게**, - 목록, > 인용, ![](사진))
  category      text not null default 'etc',
  cover         text,                                   -- 대표 사진 주소
  tags          text[] not null default '{}' check (cardinality(tags) <= 10),
  status        text not null default 'draft' check (status in ('draft', 'published')),
  published_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists columns_status_pub_idx on public.columns (status, published_at desc);

create or replace function public.columns_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists columns_touch on public.columns;
create trigger columns_touch before update on public.columns for each row execute function public.columns_touch();

alter table public.columns enable row level security;
grant select on public.columns to anon, authenticated;
grant insert, update, delete on public.columns to authenticated;

drop policy if exists "read published columns" on public.columns;
create policy "read published columns" on public.columns
  for select to anon, authenticated using (status = 'published' and published_at <= now());

drop policy if exists "admin all columns" on public.columns;
create policy "admin all columns" on public.columns
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- 칼럼 사진 (공개, 1장 최대 3MB) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('column-images', 'column-images', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "column image admin" on storage.objects;
create policy "column image admin" on storage.objects
  for all to authenticated
  using (bucket_id = 'column-images' and public.is_admin())
  with check (bucket_id = 'column-images' and public.is_admin());

-- 2026-12-19 · 네이버 블로그에서 옮긴 글: 본문 맨 위 '편집 메모'를 지우기 전에는 발행 불가
alter table public.columns drop constraint if exists columns_no_memo_when_published;
alter table public.columns add constraint columns_no_memo_when_published
  check (status <> 'published' or position('[편집 메모' in body) = 0);
