-- =========================================================
-- 청주 바른몸한의원 · 치료 후기 (Supabase)
-- schema.sql 을 먼저 실행한 뒤, 이 파일을 SQL Editor 에 붙여 넣고 Run.
-- 여러 번 실행해도 안전합니다.
--
-- 원칙
--  · 환자는 후기를 '보낼' 수만 있습니다. 한의원이 승인해야 홈페이지에 보입니다.
--  · 공개되는 정보: 가린 이름(김*희) · 별점 · 키워드 · 본문 · 사진 · 날짜
--  · 사진은 비공개 저장소에 두고, 승인된 후기의 사진만 읽을 수 있습니다.
--  · 같은 곳(접속 주소)에서 1시간에 3건까지만 보낼 수 있습니다.
-- =========================================================

-- ---------- 표 ----------
create table if not exists public.reviews (
  id           uuid primary key default gen_random_uuid(),
  author       text not null check (char_length(author) between 1 and 20),      -- 가린 이름
  rating       smallint not null check (rating between 1 and 5),
  body         text not null check (char_length(body) between 10 and 1000),
  keywords     text[] not null default '{}' check (cardinality(keywords) <= 5),
  concern      text check (concern is null or char_length(concern) <= 40),
  photos       text[] not null default '{}' check (cardinality(photos) <= 4),   -- 저장소 경로 u/<uuid>.jpg
  lang         text not null default 'ko' check (lang in ('ko', 'en', 'ja')),
  status       text not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  client_hash  text,                                                              -- 도배 방지용 (원래 주소는 저장 안 함)
  created_at   timestamptz not null default now(),
  approved_at  timestamptz
);
create index if not exists reviews_status_created_idx on public.reviews (status, created_at desc);

alter table public.reviews enable row level security;
revoke all on public.reviews from anon;
grant select, update, delete on public.reviews to authenticated;

drop policy if exists "admin all reviews" on public.reviews;
create policy "admin all reviews" on public.reviews
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- 환자: 후기 보내기 ----------
create or replace function public.submit_review(
  p_name text, p_rating int, p_body text,
  p_keywords text[] default '{}', p_concern text default null,
  p_photos text[] default '{}', p_lang text default 'ko', p_consent boolean default false
) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  v_name   text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_len    int  := char_length(v_name);
  v_author text;
  v_body   text := trim(coalesce(p_body, ''));
  v_kw     text[] := coalesce(p_keywords, '{}');
  v_photos text[] := coalesce(p_photos, '{}');
  v_hash   text := md5(coalesce(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1), '') || 'bm-review');
  allowed_kw text[] := array['kind', 'explain', 'careful', 'clean', 'comfort', 'wait', 'access', 'revisit'];
  allowed_concern text[] := array['pain', 'disc', 'sports', 'traffic', 'industrial', 'herbal-insurance', 'diet', 'growth', 'fertility', 'gongjindan', 'etc'];
  p text;
begin
  if not coalesce(p_consent, false) then return json_build_object('ok', false, 'error', 'consent'); end if;
  if v_len < 1 or v_len > 30 then return json_build_object('ok', false, 'error', 'name'); end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then return json_build_object('ok', false, 'error', 'rating'); end if;
  if char_length(v_body) < 10 or char_length(v_body) > 1000 then return json_build_object('ok', false, 'error', 'body'); end if;
  if cardinality(v_kw) > 5 or not (v_kw <@ allowed_kw) then return json_build_object('ok', false, 'error', 'invalid'); end if;
  if p_concern is not null and not (p_concern = any(allowed_concern)) then return json_build_object('ok', false, 'error', 'invalid'); end if;
  if cardinality(v_photos) > 4 then return json_build_object('ok', false, 'error', 'invalid'); end if;
  foreach p in array v_photos loop
    if p !~ '^u/[0-9a-f-]{36}\.(jpg|png|webp)$'
       or not exists (select 1 from storage.objects o where o.bucket_id = 'review-photos' and o.name = p) then
      return json_build_object('ok', false, 'error', 'photo');
    end if;
  end loop;

  -- 도배 방지
  if (select count(*) from public.reviews r where r.client_hash = v_hash and r.created_at > now() - interval '1 hour') >= 3
     or (select count(*) from public.reviews r where r.status = 'pending') >= 300 then
    return json_build_object('ok', false, 'error', 'tooMany');
  end if;

  -- 이름 가리기: 홍길동 → 홍*동, 김희 → 김*, Jane Doe → J******e
  v_author := case
    when v_len = 1 then v_name
    when v_len = 2 then left(v_name, 1) || '*'
    else left(v_name, 1) || repeat('*', least(v_len - 2, 6)) || right(v_name, 1)
  end;

  insert into public.reviews (author, rating, body, keywords, concern, photos, lang, client_hash)
  values (v_author, p_rating, v_body, v_kw, p_concern, v_photos,
          case when p_lang in ('en', 'ja') then p_lang else 'ko' end, v_hash);
  return json_build_object('ok', true);
end $$;

-- ---------- 모두: 승인된 후기 읽기 ----------
create or replace function public.public_reviews(p_limit int default 60, p_before timestamptz default null)
returns table (id uuid, author text, rating smallint, body text, keywords text[], concern text, photos text[], created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.author, r.rating, r.body, r.keywords, r.concern, r.photos, r.created_at
  from public.reviews r
  where r.status = 'approved' and (p_before is null or r.created_at < p_before)
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 60), 1), 100);
$$;

create or replace function public.review_summary() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'count', (select count(*) from public.reviews where status = 'approved'),
    'avg', (select round(avg(rating)::numeric, 1) from public.reviews where status = 'approved'),
    'keywords', coalesce((select json_object_agg(k, n) from (
        select k, count(*) n from public.reviews r, unnest(r.keywords) k
        where r.status = 'approved' group by k) s), '{}'::json)
  );
$$;

-- 승인된 후기에 붙은 사진인지 (사진 읽기 규칙에서 사용)
create or replace function public.is_public_review_photo(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.reviews r where r.status = 'approved' and p_name = any(r.photos));
$$;

revoke all on function public.submit_review(text, int, text, text[], text, text[], text, boolean) from public;
revoke all on function public.public_reviews(int, timestamptz) from public;
revoke all on function public.review_summary() from public;
revoke all on function public.is_public_review_photo(text) from public;
grant execute on function public.submit_review(text, int, text, text[], text, text[], text, boolean) to anon, authenticated;
grant execute on function public.public_reviews(int, timestamptz) to anon, authenticated;
grant execute on function public.review_summary() to anon, authenticated;
grant execute on function public.is_public_review_photo(text) to anon, authenticated;

-- ---------- 사진 저장소 (비공개, 1장 최대 2MB) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-photos', 'review-photos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "review photo upload" on storage.objects;
create policy "review photo upload" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'review-photos' and name ~ '^u/[0-9a-f-]{36}\.(jpg|png|webp)$');

drop policy if exists "review photo read approved" on storage.objects;
create policy "review photo read approved" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'review-photos' and public.is_public_review_photo(name));

drop policy if exists "review photo admin" on storage.objects;
create policy "review photo admin" on storage.objects
  for all to authenticated
  using (bucket_id = 'review-photos' and public.is_admin())
  with check (bucket_id = 'review-photos' and public.is_admin());
