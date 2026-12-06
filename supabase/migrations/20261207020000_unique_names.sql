-- LM 27 이름 중복 막기 (프로필 이름 · 랭킹 표시 이름)
--   · 같은 이름: 대소문자 · 띄어쓰기를 무시하고 비교한다 ("Faker" = "faker" = "Fa ker")
--   · 프로필 이름은 DB에서 유일 (unique index). 랭킹 이름은 함수에서 검사 — 다른 사람의 프로필 이름 · 랭킹 이름과 겹치면 안 된다
--   · 처음 로그인: 디스코드 · 구글 이름이 이미 있거나 금지어면 '이름#1234'처럼 번호를 붙인다
--   · 금지어: public.banned_names (관리자 사칭 · 욕설). 대시보드 Table Editor에서 줄을 추가하면 바로 적용된다
--   · 이미 겹친 이름: 먼저 만든 계정이 그대로 쓰고, 나중 계정은 뒤에 #번호가 붙는다
-- 적용: Supabase 대시보드 → SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다)

-- ---------- 비교용 키 · 금지어 ----------
create or replace function public.name_key(n text) returns text language sql immutable as $$
  select lower(regexp_replace(coalesce(n, ''), '\s', '', 'g'))
$$;

create table if not exists public.banned_names (
  word text primary key,              -- name_key 형태(소문자 · 띄어쓰기 없음)로 넣는다
  exact boolean not null default false -- true: 이름 전체가 이 낱말일 때만 / false: 이름 안에 들어 있기만 해도
);
alter table public.banned_names enable row level security;
revoke all on public.banned_names from anon, authenticated;

insert into public.banned_names (word, exact) values
  -- 운영자 사칭
  ('관리자', false), ('운영자', false), ('운영진', false), ('개발자', false), ('admin', false), ('administrator', false),
  ('moderator', false), ('lm27', false), ('lm27공식', false), ('공식', true), ('official', false), ('gm', true), ('system', true), ('시스템', true),
  ('너무나비통해서울어버린비버통', false), ('비통한비버통', false),
  -- 욕설 · 비하
  ('시발', false), ('씨발', false), ('씨팔', false), ('시바', true), ('ㅅㅂ', false), ('ㅆㅂ', false), ('병신', false), ('ㅂㅅ', true),
  ('좆', false), ('존나', false), ('개새', false), ('새끼', false), ('미친놈', false), ('미친년', false), ('지랄', false), ('엠창', false),
  ('느금', false), ('니애미', false), ('니미', true), ('애미', false), ('애비', false), ('섹스', false), ('fuck', false), ('shit', false),
  ('bitch', false), ('nigger', false), ('nigga', false), ('보지', false), ('자지', false), ('한남', false), ('김치녀', false), ('장애인', false)
on conflict (word) do nothing;

create or replace function public.name_banned(n text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from banned_names b where (b.exact and name_key(n) = b.word) or (not b.exact and position(b.word in name_key(n)) > 0))
$$;

-- 다른 사람이 이미 쓰는 이름인가 (프로필 이름 또는 랭킹 이름)
create or replace function public.name_taken(n text, me uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where name_key(p.name) = name_key(n) and p.id is distinct from me)
      or exists (select 1 from rankings r where name_key(r.name) = name_key(n) and r.user_id is distinct from me)
$$;

-- 겹치지 않는 이름 만들기: base가 비었거나 금지어면 '감독', 쓰는 사람이 있으면 '#번호'를 붙인다 (최대 maxlen자)
create or replace function public.free_name(base text, me uuid, maxlen int) returns text
language plpgsql volatile security definer set search_path = public as $$
declare b text := left(btrim(coalesce(base, '')), maxlen); cand text; i int := 0;
begin
  if char_length(b) < 1 or name_banned(b) then b := '감독'; end if;
  cand := b;
  while name_taken(cand, me) loop
    i := i + 1;
    cand := left(b, maxlen - 5) || '#' || lpad((floor(random() * 10000))::int::text, 4, '0');
    if i > 50 then cand := left(b, maxlen - 9) || '#' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8); exit; end if;
  end loop;
  return cand;
end $$;

-- 사용자가 직접 고른 이름 검사 (겹치거나 금지어면 오류 문구)
create or replace function public.check_name(n text, me uuid, maxlen int) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  n := btrim(coalesce(n, ''));
  if char_length(n) < 1 or char_length(n) > maxlen then raise exception '이름은 1~%자로 지어 주세요', maxlen; end if;
  if name_banned(n) then raise exception '쓸 수 없는 이름입니다'; end if;
  if name_taken(n, me) then raise exception '이미 다른 사람이 쓰는 이름입니다'; end if;
  return n;
end $$;

-- ---------- 이미 겹친 이름 정리 (먼저 만든 계정이 그대로 쓴다) ----------
do $$
declare r record;
begin
  -- 프로필: 같은 키 중 나중에 만든 계정
  for r in select id, name from (select id, name, row_number() over (partition by name_key(name) order by created_at, id) rn from profiles) x where rn > 1 loop
    update profiles set name = '_' where id = r.id;   -- 자기 이름과 겹쳐 보이지 않게 잠깐 비운다
    update profiles set name = free_name(r.name, r.id, 20) where id = r.id;
  end loop;
  -- 금지어 프로필
  for r in select id, name from profiles where name_banned(name) loop
    update profiles set name = free_name('감독', r.id, 20) where id = r.id;
  end loop;
  -- 랭킹: 다른 사람 이름과 겹치거나 금지어인 랭킹 이름은 그 사람 프로필 이름으로 (16자) — 판마다 같은 사람의 줄은 같은 이름이라 괜찮다
  for r in select distinct user_id, name from rankings rk where name_banned(rk.name) or exists (
             select 1 from profiles p where name_key(p.name) = name_key(rk.name) and p.id <> rk.user_id) or exists (
             select 1 from rankings o where name_key(o.name) = name_key(rk.name) and o.user_id <> rk.user_id and o.updated_at < rk.updated_at) loop
    update rankings set name = '_' where user_id = r.user_id;
    update rankings set name = free_name((select name from profiles where id = r.user_id), r.user_id, 16) where user_id = r.user_id;
  end loop;
end $$;

create unique index if not exists profiles_name_unique on public.profiles (public.name_key(name));

-- ---------- 가입: 겹치거나 금지어면 #번호 ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, public.free_name(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '감독'), new.id, 20));
  insert into public.wallets (user_id, tokens) values (new.id, 0) on conflict do nothing;
  return new;
end $$;

-- ---------- 이름 바꾸기 ----------
create or replace function public.set_name(new_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  update profiles set name = check_name(new_name, auth.uid(), 20) where id = auth.uid();
end $$;

create or replace function public.rename_ranker(p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_member() then raise exception '로그인이 필요합니다'; end if;
  update rankings set name = check_name(p_name, auth.uid(), 16) where user_id = auth.uid();
end $$;

-- 랭킹 올리기: 보낸 이름이 겹치거나 금지어면 오류 대신 이미 쓰던 랭킹 이름 → 없으면 겹치지 않는 프로필 이름으로 (자동 올리기가 막히지 않게)
create or replace function public.submit_score(p_board text, p_name text, p_team text, p_score bigint, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); last timestamptz; cur text;
begin
  if not is_member() then raise exception '디스코드 또는 구글로 로그인해야 랭킹에 오릅니다'; end if;
  if p_board not in ('fz_value', 'fz_duel', 'career') then raise exception '잘못된 랭킹'; end if;
  p_name := left(btrim(coalesce(p_name, '')), 16);
  if p_score < 0 or p_score > 100000000000 then raise exception '잘못된 점수'; end if;
  select updated_at into last from rankings where user_id = uid and board = p_board;
  if last is not null and last > now() - interval '20 seconds' then return; end if;
  if char_length(p_name) < 1 or name_banned(p_name) or name_taken(p_name, uid) then
    select name into cur from rankings where user_id = uid order by updated_at desc limit 1;
    p_name := coalesce(cur, free_name((select name from profiles where id = uid), uid, 16));
  end if;
  insert into rankings (user_id, board, name, team, score, detail, updated_at)
  values (uid, p_board, p_name, left(coalesce(p_team, ''), 40), p_score, coalesce(p_detail, '{}'::jsonb), now())
  on conflict (user_id, board) do update set name = excluded.name, team = excluded.team, score = excluded.score, detail = excluded.detail, updated_at = now();
end $$;

-- 브라우저에서 이름을 미리 확인 (이름 바꾸기 창에서 쓴다). null = 써도 됨, 아니면 안 되는 이유
create or replace function public.name_problem(p_name text, p_max int default 16) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  perform check_name(p_name, auth.uid(), least(greatest(coalesce(p_max, 16), 1), 20));
  return null;
exception when others then return sqlerrm;
end $$;

revoke all on function public.name_banned(text), public.name_taken(text, uuid), public.free_name(text, uuid, int), public.check_name(text, uuid, int) from public, anon, authenticated;
grant execute on function public.set_name(text), public.rename_ranker(text), public.submit_score(text, text, text, bigint, jsonb), public.name_problem(text, int) to authenticated;
