-- LM 27 Supabase SQL 전체 (한 번에 붙여 실행용) — supabase/migrations/의 파일들를 실행 순서대로 이어 붙인 것
-- ⚠ 기존 표 · 데이터를 지우지 않는다. 이미 있는 것은 건너뛰거나 새 버전으로 바꾼다 → 이미 쓰던 Supabase에 다시 실행해도 데이터는 그대로
-- 사용: Supabase 대시보드 → SQL Editor → New query → 이 파일 전체를 붙여 넣고 Run (여러 번 실행해도 된다)
-- 만드는 법: python3 tools/sql-all.py (migrations 파일이 원본 — 다시 실행할 수 있게 create table/index/policy/trigger만 바꿔 이어 붙인다)


-- ============================================================================
-- 20261205000000_cloud_init.sql
-- ============================================================================
-- LM 27 온라인 계정 · 토큰 · 온라인 카드 · 이적시장 (B 단계: 시장에서 거래되는 카드와 토큰만 서버가 보증)
--   · 개인 플레이(커리어 · 판타지 저장)는 지금처럼 브라우저에 남는다. 서버에는 "계정 소유 카드"와 토큰만 있다
--   · 클라이언트(anon/publishable 키)는 테이블에 직접 쓰지 못한다. 쓰기는 전부 아래 함수(RPC) 또는 Edge Function(service_role)으로만
--   · 실제 돈으로 토큰을 사고팔게 하지 않는다 (Riot "Legal Jibber Jabber" 정책 — 팬 프로젝트)
-- 적용: Supabase 대시보드 → SQL Editor에 통째로 붙여 실행, 또는 `supabase db push`

-- ---------- 테이블 ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '감독' check (char_length(name) between 1 and 20),
  created_at timestamptz not null default now()
);

create table if not exists public.wallets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tokens bigint not null default 0 check (tokens >= 0),
  last_daily date                                   -- 마지막 출석 보상 날짜 (한국 시간)
);

create table if not exists public.cards (
  id uuid primary key default gen_random_uuid(),
  owner uuid references auth.users (id) on delete set null,
  card_key text not null check (char_length(card_key) <= 80),   -- 카드 종류: 게임 데이터의 카드 id (예: live:faker · icon:faker)
  season text not null default 'live',             -- live · icon · allpro26 …
  ovr smallint not null check (ovr between 1 and 150),
  lvl smallint not null default 0 check (lvl between 0 and 10),  -- 강화 단계
  source text not null,                            -- 어디서 생겼는지 (pack:<팩 id> · daily · admin)
  locked boolean not null default false,           -- 시장에 올라가 있으면 true (그동안 다른 데 못 씀)
  created_at timestamptz not null default now()
);
create index if not exists cards_owner_idx on public.cards (owner);

create table if not exists public.listings (
  id bigint generated always as identity primary key,
  card_id uuid not null unique references public.cards (id) on delete cascade,
  seller uuid not null references auth.users (id) on delete cascade,
  price bigint not null check (price between 1 and 1000000000),
  created_at timestamptz not null default now()
);
create index if not exists listings_created_idx on public.listings (created_at desc);

create table if not exists public.trades (
  id bigint generated always as identity primary key,
  card_id uuid not null,
  seller uuid,
  buyer uuid,
  price bigint not null,
  fee bigint not null,
  at timestamptz not null default now()
);

create table if not exists public.pack_opens (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  pack text not null,
  cost bigint not null,
  cards uuid[] not null,
  at timestamptz not null default now()
);

-- ---------- 행 보안 (RLS): 읽기만 열고, 쓰기는 함수로만 ----------
alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.cards enable row level security;
alter table public.listings enable row level security;
alter table public.trades enable row level security;
alter table public.pack_opens enable row level security;

drop policy if exists "프로필은 로그인한 누구나 본다" on public.profiles;
create policy "프로필은 로그인한 누구나 본다" on public.profiles for select to authenticated using (true);
drop policy if exists "지갑은 내 것만" on public.wallets;
create policy "지갑은 내 것만" on public.wallets for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "카드는 로그인한 누구나 본다" on public.cards;
create policy "카드는 로그인한 누구나 본다" on public.cards for select to authenticated using (true);
drop policy if exists "시장 목록은 로그인한 누구나 본다" on public.listings;
create policy "시장 목록은 로그인한 누구나 본다" on public.listings for select to authenticated using (true);
drop policy if exists "거래 기록은 내가 낀 것만" on public.trades;
create policy "거래 기록은 내가 낀 것만" on public.trades for select to authenticated using ((select auth.uid()) in (seller, buyer));
drop policy if exists "팩 기록은 내 것만" on public.pack_opens;
create policy "팩 기록은 내 것만" on public.pack_opens for select to authenticated using (user_id = (select auth.uid()));

-- ---------- 가입하면 프로필 · 지갑 생성 ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '감독'), 20));
  insert into public.wallets (user_id, tokens) values (new.id, 0);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- 함수 (RPC) ----------
-- 이름 바꾸기
create or replace function public.set_name(new_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  new_name := btrim(new_name);
  if char_length(new_name) not between 1 and 20 then raise exception '이름은 1~20자'; end if;
  update public.profiles set name = new_name where id = auth.uid();
end $$;

-- 출석 보상: 한국 날짜 기준 하루 한 번
create or replace function public.claim_daily() returns bigint
language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Seoul')::date; amount constant bigint := 1000; left_tokens bigint;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  update public.wallets set tokens = tokens + amount, last_daily = today
    where user_id = auth.uid() and (last_daily is null or last_daily < today)
    returning tokens into left_tokens;
  if left_tokens is null then raise exception '오늘은 이미 받았습니다'; end if;
  return left_tokens;
end $$;

-- 시장에 올리기
create or replace function public.list_card(p_card uuid, p_price bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare c public.cards; lid bigint;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  select * into c from public.cards where id = p_card for update;
  if c.id is null or c.owner is distinct from auth.uid() then raise exception '내 카드가 아닙니다'; end if;
  if c.locked then raise exception '이미 시장에 올라가 있습니다'; end if;
  if p_price not between 1 and 1000000000 then raise exception '가격이 올바르지 않습니다'; end if;
  update public.cards set locked = true where id = p_card;
  insert into public.listings (card_id, seller, price) values (p_card, auth.uid(), p_price) returning id into lid;
  return lid;
end $$;

-- 내리기
create or replace function public.cancel_listing(p_listing bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.listings;
begin
  select * into l from public.listings where id = p_listing for update;
  if l.id is null or l.seller is distinct from auth.uid() then raise exception '내 등록이 아닙니다'; end if;
  delete from public.listings where id = p_listing;
  update public.cards set locked = false where id = l.card_id;
end $$;

-- 사기: 토큰 이동 · 카드 소유권 이동을 한 트랜잭션에서 (둘 중 하나만 되는 일이 없다). 수수료 5%는 사라진다 (토큰 인플레이션 억제)
create or replace function public.buy_listing(p_listing bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare l public.listings; fee bigint; paid bigint;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  select * into l from public.listings where id = p_listing for update;
  if l.id is null then raise exception '이미 팔렸거나 내려간 카드입니다'; end if;
  if l.seller = auth.uid() then raise exception '내 카드는 살 수 없습니다'; end if;
  update public.wallets set tokens = tokens - l.price where user_id = auth.uid() and tokens >= l.price returning tokens into paid;
  if paid is null then raise exception '토큰이 모자랍니다'; end if;
  fee := ceil(l.price * 0.05);
  update public.wallets set tokens = tokens + (l.price - fee) where user_id = l.seller;
  update public.cards set owner = auth.uid(), locked = false where id = l.card_id;
  delete from public.listings where id = p_listing;
  insert into public.trades (card_id, seller, buyer, price, fee) values (l.card_id, l.seller, auth.uid(), l.price, fee);
  return l.card_id;
end $$;

-- 팩 열기 전용 (Edge Function이 service_role로만 부른다): 토큰을 빼고 카드를 만든다
create or replace function public.grant_pack(p_user uuid, p_pack text, p_cost bigint, p_cards jsonb) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare ids uuid[] := '{}'; x jsonb; nid uuid; paid bigint;
begin
  update public.wallets set tokens = tokens - p_cost where user_id = p_user and tokens >= p_cost returning tokens into paid;
  if paid is null then raise exception '토큰이 모자랍니다'; end if;
  for x in select * from jsonb_array_elements(p_cards) loop
    insert into public.cards (owner, card_key, season, ovr, source)
      values (p_user, x ->> 'key', coalesce(x ->> 'season', 'live'), (x ->> 'ovr')::smallint, 'pack:' || p_pack)
      returning id into nid;
    ids := ids || nid;
  end loop;
  insert into public.pack_opens (user_id, pack, cost, cards) values (p_user, p_pack, p_cost, ids);
  return ids;
end $$;

-- 실행 권한: 로그인한 사용자는 위 RPC만, grant_pack은 service_role만
revoke execute on all functions in schema public from public, anon;
grant execute on function public.set_name(text), public.claim_daily(), public.list_card(uuid, bigint), public.cancel_listing(bigint), public.buy_listing(bigint) to authenticated;
revoke execute on function public.grant_pack(uuid, text, bigint, jsonb) from authenticated;
grant execute on function public.grant_pack(uuid, text, bigint, jsonb) to service_role;


-- ============================================================================
-- 20261206020000_play_stats.sql
-- ============================================================================
-- 익명 플레이 통계: 사람들이 어느 모드 · 화면을 얼마나 하는지 (운영자용)
--   게임(js/playstats.js)이 기기마다 무작위 번호 하나와 "오늘 모드별 · 화면별 플레이 초"를 5분마다 · 창을 닫을 때 보낸다
--   이름 · 계정 · 세이브 · IP는 저장하지 않는다. 같은 날 다시 보내면 더 큰 값만 남는다 (두 번 세지 않음)
--   보는 법: SQL Editor에서  select * from play_daily;  /  select * from play_modes;  /  select * from play_screens;  (docs/supabase.md)
-- 적용: SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다)

create table if not exists public.play_stats (
  dev uuid not null,
  day date not null,
  m jsonb not null default '{}'::jsonb,     -- 모드별 초 {career, fantasy, online, menu}
  r jsonb not null default '{}'::jsonb,     -- 화면(라우트)별 초
  mobile boolean not null default false,
  ver text not null default '',
  updated_at timestamptz not null default now(),
  primary key (dev, day)
);
create index if not exists play_stats_day on public.play_stats (day);
alter table public.play_stats enable row level security;    -- 정책 없음 = 브라우저에서 직접 읽기 · 쓰기 불가 (log_play로만 쓴다)
revoke all on public.play_stats from anon, authenticated;

-- 두 jsonb {키: 초}를 키마다 큰 값으로 합친다
create or replace function public.play_merge(a jsonb, b jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from (
    select k, max(v) as v from (
      select key as k, value::numeric::int as v from jsonb_each_text(coalesce(a, '{}'::jsonb))
      union all
      select key, value::numeric::int from jsonb_each_text(coalesce(b, '{}'::jsonb))
    ) x group by k
  ) y
$$;

create or replace function public.log_play(p_dev uuid, p_day date, p_m jsonb, p_r jsonb, p_mobile boolean, p_ver text)
returns void language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Seoul')::date; mm jsonb := '{}'::jsonb; rr jsonb := '{}'::jsonb; k text; v jsonb; n int := 0;
begin
  if p_dev is null or p_day is null or p_day < today - 1 or p_day > today + 1 then return; end if;
  if jsonb_typeof(p_m) <> 'object' then return; end if;
  for k, v in select * from jsonb_each(p_m) loop
    if k in ('career', 'fantasy', 'online', 'menu') and jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric between 0 and 86400 then
      mm := mm || jsonb_build_object(k, (v #>> '{}')::numeric::int);
    end if;
  end loop;
  if mm = '{}'::jsonb or (select sum(value::numeric) from jsonb_each_text(mm)) > 86400 then return; end if;
  if jsonb_typeof(p_r) = 'object' then
    for k, v in select * from jsonb_each(p_r) loop
      exit when n >= 80;
      if k ~ '^[a-zA-Z0-9-]{1,40}$' and jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric between 0 and 86400 then
        rr := rr || jsonb_build_object(k, (v #>> '{}')::numeric::int); n := n + 1;
      end if;
    end loop;
  end if;
  insert into play_stats (dev, day, m, r, mobile, ver, updated_at)
  values (p_dev, p_day, mm, rr, coalesce(p_mobile, false), left(coalesce(p_ver, ''), 16), now())
  on conflict (dev, day) do update set m = play_merge(play_stats.m, excluded.m), r = play_merge(play_stats.r, excluded.r),
    mobile = excluded.mobile, ver = excluded.ver, updated_at = now();
end $$;
revoke all on function public.log_play(uuid, date, jsonb, jsonb, boolean, text) from public;
grant execute on function public.log_play(uuid, date, jsonb, jsonb, boolean, text) to anon, authenticated;

-- ---------- 운영자가 보는 표 (SQL Editor 전용 — 브라우저 API로는 못 읽는다) ----------
-- 날짜별: 플레이한 기기 수 · 모드별 시간(시간 단위) · 모바일 비율 · 1인당 평균 분
create or replace view public.play_daily as
select day,
  count(*) as players,
  round(sum(coalesce((m->>'career')::int, 0)) / 3600.0, 1) as career_h,
  round(sum(coalesce((m->>'fantasy')::int, 0)) / 3600.0, 1) as fantasy_h,
  round(sum(coalesce((m->>'online')::int, 0)) / 3600.0, 1) as online_h,
  round(sum(coalesce((m->>'menu')::int, 0)) / 3600.0, 1) as menu_h,
  round(100.0 * count(*) filter (where mobile) / count(*)) as mobile_pct,
  round(avg((select sum(value::numeric) from jsonb_each_text(m))) / 60) as avg_min
from public.play_stats group by day order by day desc;

-- 최근 30일 모드별: 해 본 기기 수 · 총 시간 · 시간 비율
create or replace view public.play_modes as
with x as (select dev, key as mode, value::numeric as sec from public.play_stats, jsonb_each_text(m) where day > (now() at time zone 'Asia/Seoul')::date - 30)
select mode, count(distinct dev) as players, round(sum(sec) / 3600.0, 1) as hours,
  round(100 * sum(sec) / nullif(sum(sum(sec)) over (), 0)) as pct
from x group by mode order by hours desc;

-- 최근 30일 화면별: 총 시간 · 본 기기 수 (많이 쓰는 화면 순)
create or replace view public.play_screens as
with x as (select dev, key as screen, value::numeric as sec from public.play_stats, jsonb_each_text(r) where day > (now() at time zone 'Asia/Seoul')::date - 30)
select screen, count(distinct dev) as players, round(sum(sec) / 3600.0, 1) as hours
from x group by screen order by hours desc;

revoke all on public.play_daily, public.play_modes, public.play_screens from anon, authenticated;


-- ============================================================================
-- 20261207000000_rankings.sql
-- ============================================================================
-- LM 27 랭킹 (판타지 구단 가치 · 판타지 대련 · 커리어 감독 점수)
--   · 계정: 익명 로그인(Authentication → Allow anonymous sign-ins) 또는 디스코드. 둘 다 authenticated 역할
--   · 브라우저는 테이블에 직접 쓰지 못한다. 쓰기는 submit_score() 함수로만 (자기 줄 하나 · 범위 검사 · 20초에 한 번)
--   · 점수는 브라우저 저장에서 계산해 올리므로 조작을 완전히 막을 수는 없다 (팬 게임 · 범위 검사와 관리자 삭제로 대응)
-- 적용: Supabase 대시보드 → SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다)

create table if not exists public.rankings (
  user_id uuid not null references auth.users (id) on delete cascade,
  board text not null check (board in ('fz_value', 'fz_duel', 'career')),
  name text not null check (char_length(name) between 1 and 16),
  team text not null default '' check (char_length(team) <= 40),
  score bigint not null check (score between 0 and 100000000000),
  detail jsonb not null default '{}'::jsonb check (pg_column_size(detail) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (user_id, board)
);
create index if not exists rankings_board_score on public.rankings (board, score desc, updated_at);

alter table public.rankings enable row level security;
drop policy if exists "rankings: everyone reads" on public.rankings;
drop policy if exists "rankings: everyone reads" on public.rankings;
create policy "rankings: everyone reads" on public.rankings for select using (true);
revoke insert, update, delete on public.rankings from anon, authenticated;
grant select on public.rankings to anon, authenticated;

-- 내 기록 올리기 (없으면 만들고 있으면 바꾼다)
create or replace function public.submit_score(p_board text, p_name text, p_team text, p_score bigint, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); last timestamptz;
begin
  if uid is null then raise exception '로그인이 필요합니다'; end if;
  if p_board not in ('fz_value', 'fz_duel', 'career') then raise exception '잘못된 랭킹'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) < 1 or char_length(p_name) > 16 then raise exception '이름은 1~16자'; end if;
  if p_score < 0 or p_score > 100000000000 then raise exception '잘못된 점수'; end if;
  select updated_at into last from rankings where user_id = uid and board = p_board;
  if last is not null and last > now() - interval '20 seconds' then return; end if;
  insert into rankings (user_id, board, name, team, score, detail, updated_at)
  values (uid, p_board, p_name, left(coalesce(p_team, ''), 40), p_score, coalesce(p_detail, '{}'::jsonb), now())
  on conflict (user_id, board) do update set name = excluded.name, team = excluded.team, score = excluded.score, detail = excluded.detail, updated_at = now();
end $$;

-- 이름 바꾸기 (내 모든 랭킹 줄)
create or replace function public.rename_ranker(p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) < 1 or char_length(p_name) > 16 then raise exception '이름은 1~16자'; end if;
  update rankings set name = p_name where user_id = auth.uid();
end $$;

-- 랭킹에서 빠지기
create or replace function public.leave_ranking()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  delete from rankings where user_id = auth.uid();
end $$;

revoke all on function public.submit_score(text, text, text, bigint, jsonb), public.rename_ranker(text), public.leave_ranking() from public, anon;
grant execute on function public.submit_score(text, text, text, bigint, jsonb), public.rename_ranker(text), public.leave_ranking() to authenticated;


-- ============================================================================
-- 20261207010000_ap26_vote.sql
-- ============================================================================
-- AP26 (ALL-PRO 26) 선수 투표 — 라인별 1~3명. 결과 상위 3명씩 15명이 AP26 카드가 된다
--   · 계정: 랭킹과 같은 익명 계정 (계정 하나에 한 표, 마감 전까지 바꿀 수 있음)
--   · 투표한 계정은 AP26 출시 때 판타지에서 AP26 카드 1장을 무작위로 받는다 (게임이 내 투표 줄을 확인)
--   · 집계는 공개하지 않는다: 관리자가 SQL Editor에서  select * from public.ap26_tally();
--   · 마감: 아래 ap26_open()의 날짜를 바꿔 다시 실행
-- 적용: Supabase 대시보드 → SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다)

create table if not exists public.ap26_votes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  picks jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ap26_votes enable row level security;
drop policy if exists "ap26: read own vote" on public.ap26_votes;
drop policy if exists "ap26: read own vote" on public.ap26_votes;
create policy "ap26: read own vote" on public.ap26_votes for select using (auth.uid() = user_id);
revoke insert, update, delete on public.ap26_votes from anon, authenticated;
grant select on public.ap26_votes to authenticated;

-- 투표 기간 (한국 시간 2026-12-31 23:59까지)
create or replace function public.ap26_open() returns boolean language sql stable as $$
  select now() < timestamptz '2027-01-01 00:00:00+09'
$$;

create or replace function public.cast_ap26_vote(p_picks jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r text; arr jsonb; n int; clean jsonb := '{}'::jsonb;
begin
  if uid is null then raise exception '로그인이 필요합니다'; end if;
  if not ap26_open() then raise exception '투표가 마감되었습니다'; end if;
  if jsonb_typeof(p_picks) <> 'object' then raise exception '잘못된 투표'; end if;
  foreach r in array array['TOP', 'JGL', 'MID', 'BOT', 'SUP'] loop
    arr := p_picks -> r;
    if arr is null or jsonb_typeof(arr) <> 'array' then raise exception '% 선수를 골라 주세요', r; end if;
    n := jsonb_array_length(arr);
    if n < 1 or n > 3 then raise exception '%는 1~3명', r; end if;
    if (select count(distinct v) from jsonb_array_elements_text(arr) v) <> n then raise exception '같은 선수를 두 번 골랐습니다'; end if;
    if exists (select 1 from jsonb_array_elements(arr) v where jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') not between 1 and 60) then raise exception '잘못된 선수'; end if;
    clean := clean || jsonb_build_object(r, arr);
  end loop;
  insert into ap26_votes (user_id, picks) values (uid, clean)
  on conflict (user_id) do update set picks = excluded.picks, updated_at = now();
end $$;

-- 집계 (관리자 전용 — 브라우저에서는 못 부른다)
create or replace function public.ap26_tally()
returns table (role text, player text, votes bigint) language sql security definer set search_path = public as $$
  select k as role, p as player, count(*) as votes
  from ap26_votes, jsonb_each(picks) as e(k, v), jsonb_array_elements_text(v) as p
  group by k, p order by k, votes desc
$$;

revoke all on function public.cast_ap26_vote(jsonb), public.ap26_tally() from public, anon, authenticated;
grant execute on function public.cast_ap26_vote(jsonb) to authenticated;
grant execute on function public.ap26_open() to anon, authenticated;


-- ============================================================================
-- 20261206030000_ap26_tally_all.sql
-- ============================================================================
-- AP26 집계: 예전 익명 투표도 센다
--   로그인 SQL(20261206010000_login.sql) 이후로는 로그인 계정만 투표할 수 있으므로, 남아 있는 익명 투표는 모두 그 전 것이다 (더 늘지 않는다)
--   같은 브라우저에서 로그인해 계정이 연결된 투표는 한 표로 센다 (user_id가 같다)
-- 적용: SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다)
create or replace function public.ap26_tally()
returns table (role text, player text, votes bigint) language sql security definer set search_path = public as $$
  select k as role, p as player, count(*) as votes
  from ap26_votes v,
       jsonb_each(v.picks) as e(k, vv), jsonb_array_elements_text(vv) as p
  group by k, p order by k, votes desc
$$;
revoke all on function public.ap26_tally() from public, anon, authenticated;


-- ============================================================================
-- 20261206010000_login.sql
-- ============================================================================
-- 로그인 계정(디스코드 · 구글)만 투표 · 랭킹 · AP26 보상 — 브라우저 익명 계정으로 여러 번 투표하거나 보상을 여러 번 받는 것을 막는다
--   · 익명 계정의 예전 투표는 지우지 않는다. 집계(ap26_tally)에만 빠지고, 같은 브라우저에서 로그인하면(계정 연결) 그 투표가 그대로 확정된다
--   · 익명 계정의 랭킹 기록은 지운다 (로그인하면 다시 자동으로 올라간다)
--   · AP26 카드 보상: 계정 하나에 한 번 (ap26_claims). 출시 전까지 ap26_released() = false
-- 적용: Supabase 대시보드 → SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다). 디스코드 · 구글 로그인 설정을 마친 뒤에 실행할 것 (docs/supabase.md)

-- 로그인한 진짜 계정인가 (익명 계정 제외)
create or replace function public.is_member() returns boolean language sql stable as $$
  select auth.uid() is not null and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
$$;
grant execute on function public.is_member() to anon, authenticated;

-- ---------- AP26 투표 ----------
create or replace function public.cast_ap26_vote(p_picks jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r text; arr jsonb; n int; clean jsonb := '{}'::jsonb;
begin
  if not is_member() then raise exception '디스코드 또는 구글로 로그인해야 투표할 수 있습니다'; end if;
  if not ap26_open() then raise exception '투표가 마감되었습니다'; end if;
  if jsonb_typeof(p_picks) <> 'object' then raise exception '잘못된 투표'; end if;
  foreach r in array array['TOP', 'JGL', 'MID', 'BOT', 'SUP'] loop
    arr := p_picks -> r;
    if arr is null or jsonb_typeof(arr) <> 'array' then raise exception '% 선수를 골라 주세요', r; end if;
    n := jsonb_array_length(arr);
    if n < 1 or n > 3 then raise exception '%는 1~3명', r; end if;
    if (select count(distinct v) from jsonb_array_elements_text(arr) v) <> n then raise exception '같은 선수를 두 번 골랐습니다'; end if;
    if exists (select 1 from jsonb_array_elements(arr) v where jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') not between 1 and 60) then raise exception '잘못된 선수'; end if;
    clean := clean || jsonb_build_object(r, arr);
  end loop;
  insert into ap26_votes (user_id, picks) values (uid, clean)
  on conflict (user_id) do update set picks = excluded.picks, updated_at = now();
end $$;

-- 집계: 로그인 계정의 투표만 (관리자 전용)
create or replace function public.ap26_tally()
returns table (role text, player text, votes bigint) language sql security definer set search_path = public as $$
  select k as role, p as player, count(*) as votes
  from ap26_votes v join auth.users u on u.id = v.user_id and not coalesce(u.is_anonymous, false),
       jsonb_each(v.picks) as e(k, vv), jsonb_array_elements_text(vv) as p
  group by k, p order by k, votes desc
$$;
-- 참고용: 로그인 · 익명 투표 수 (관리자 전용)
create or replace function public.ap26_count()
returns table (members bigint, anonymous bigint) language sql security definer set search_path = public as $$
  select count(*) filter (where not coalesce(u.is_anonymous, false)), count(*) filter (where coalesce(u.is_anonymous, false))
  from ap26_votes v join auth.users u on u.id = v.user_id
$$;

-- ---------- AP26 카드 보상 (계정당 한 번) ----------
create table if not exists public.ap26_claims (
  user_id uuid primary key references auth.users (id) on delete cascade,
  card text not null check (char_length(card) between 1 and 60),
  claimed_at timestamptz not null default now()
);
alter table public.ap26_claims enable row level security;
drop policy if exists "ap26 claims: read own" on public.ap26_claims;
drop policy if exists "ap26 claims: read own" on public.ap26_claims;
create policy "ap26 claims: read own" on public.ap26_claims for select using (auth.uid() = user_id);
revoke insert, update, delete on public.ap26_claims from anon, authenticated;
grant select on public.ap26_claims to authenticated;

-- AP26 카드가 판타지에 나왔는가 (출시할 때 true로 바꿔 다시 실행)
create or replace function public.ap26_released() returns boolean language sql stable as $$ select false $$;

-- 받기: 투표한 로그인 계정만, 한 번만. 처음이면 true, 이미 받았으면 false
create or replace function public.claim_ap26(p_card text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not is_member() then raise exception '로그인이 필요합니다'; end if;
  if not ap26_released() then raise exception 'AP26 카드가 아직 나오지 않았습니다'; end if;
  if not exists (select 1 from ap26_votes where user_id = auth.uid()) then raise exception 'AP26 투표에 참여한 계정만 받을 수 있습니다'; end if;
  insert into ap26_claims (user_id, card) values (auth.uid(), left(coalesce(p_card, '?'), 60)) on conflict (user_id) do nothing;
  return found;
end $$;

revoke all on function public.cast_ap26_vote(jsonb), public.ap26_tally(), public.ap26_count(), public.claim_ap26(text) from public, anon, authenticated;
grant execute on function public.cast_ap26_vote(jsonb), public.claim_ap26(text) to authenticated;
grant execute on function public.ap26_released() to anon, authenticated;

-- ---------- 랭킹: 로그인 계정만 ----------
create or replace function public.submit_score(p_board text, p_name text, p_team text, p_score bigint, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); last timestamptz;
begin
  if not is_member() then raise exception '디스코드 또는 구글로 로그인해야 랭킹에 오릅니다'; end if;
  if p_board not in ('fz_value', 'fz_duel', 'career') then raise exception '잘못된 랭킹'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) < 1 then p_name := '감독'; end if;
  p_name := left(p_name, 16);
  if p_score < 0 or p_score > 100000000000 then raise exception '잘못된 점수'; end if;
  select updated_at into last from rankings where user_id = uid and board = p_board;
  if last is not null and last > now() - interval '20 seconds' then return; end if;
  insert into rankings (user_id, board, name, team, score, detail, updated_at)
  values (uid, p_board, p_name, left(coalesce(p_team, ''), 40), p_score, coalesce(p_detail, '{}'::jsonb), now())
  on conflict (user_id, board) do update set name = excluded.name, team = excluded.team, score = excluded.score, detail = excluded.detail, updated_at = now();
end $$;
create or replace function public.rename_ranker(p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_member() then raise exception '로그인이 필요합니다'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) < 1 or char_length(p_name) > 16 then raise exception '이름은 1~16자'; end if;
  update rankings set name = p_name where user_id = auth.uid();
end $$;

-- 익명 계정이 올린 예전 랭킹 기록은 지운다
delete from public.rankings r using auth.users u where u.id = r.user_id and coalesce(u.is_anonymous, false);


-- ============================================================================
-- 20261208000000_play_member.sql
-- ============================================================================
-- 플레이 통계에 '로그인함' 표시 (로그인 · 비로그인을 나눠 보기 위해)
--   게임(js/playstats.js)이 로그인한 채면 로그인 토큰을 같이 보낸다. 서버는 계정 id는 저장하지 않고 '로그인했나'(member)만 남긴다
--   같은 기기 · 같은 날 한 번이라도 로그인한 채로 보냈으면 member = true
--   이 SQL 전에 쌓인 기록은 모두 member = false (구분할 수 없음)
--   보는 법: supabase/queries/stats-split.sql
-- 적용: SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다). 20261206020000_play_stats.sql 다음에

alter table public.play_stats add column if not exists member boolean not null default false;

create or replace function public.log_play(p_dev uuid, p_day date, p_m jsonb, p_r jsonb, p_mobile boolean, p_ver text)
returns void language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Seoul')::date; mm jsonb := '{}'::jsonb; rr jsonb := '{}'::jsonb; k text; v jsonb; n int := 0;
  mem boolean := auth.uid() is not null and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);   -- 로그인(디스코드 · 구글)한 채로 보냈나
begin
  if p_dev is null or p_day is null or p_day < today - 1 or p_day > today + 1 then return; end if;
  if jsonb_typeof(p_m) <> 'object' then return; end if;
  for k, v in select * from jsonb_each(p_m) loop
    if k in ('career', 'fantasy', 'online', 'menu') and jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric between 0 and 86400 then
      mm := mm || jsonb_build_object(k, (v #>> '{}')::numeric::int);
    end if;
  end loop;
  if mm = '{}'::jsonb or (select sum(value::numeric) from jsonb_each_text(mm)) > 86400 then return; end if;
  if jsonb_typeof(p_r) = 'object' then
    for k, v in select * from jsonb_each(p_r) loop
      exit when n >= 80;
      if k ~ '^[a-zA-Z0-9-]{1,40}$' and jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric between 0 and 86400 then
        rr := rr || jsonb_build_object(k, (v #>> '{}')::numeric::int); n := n + 1;
      end if;
    end loop;
  end if;
  insert into play_stats (dev, day, m, r, mobile, ver, member, updated_at)
  values (p_dev, p_day, mm, rr, coalesce(p_mobile, false), left(coalesce(p_ver, ''), 16), mem, now())
  on conflict (dev, day) do update set m = play_merge(play_stats.m, excluded.m), r = play_merge(play_stats.r, excluded.r),
    mobile = excluded.mobile, ver = excluded.ver, member = play_stats.member or excluded.member, updated_at = now();
end $$;
revoke all on function public.log_play(uuid, date, jsonb, jsonb, boolean, text) from public;
grant execute on function public.log_play(uuid, date, jsonb, jsonb, boolean, text) to anon, authenticated;


-- ============================================================================
-- 20261211000000_admin_log.sql
-- ============================================================================
-- ============================================================================
-- 관리자 메뉴 전체 (통계 · 그래프 · 코인/쿠폰 · 로그 · 관리) — 이 파일 하나만 실행하면 된다
-- 적용: Supabase → SQL Editor → New query → 통째로 붙여 Run (여러 번 실행해도 된다)
--       20261208000000_play_member.sql 다음에. 기존 테이블 · 세이브 · 랭킹 · play_stats 데이터는 건드리지 않는다
--
-- 관리자: 맨 아래에 미미미누 · 2Piece가 들어 있다. 그 디스코드 계정으로 게임에 한 번 로그인한 뒤 실행해야 등록된다 (먼저 실행했으면 로그인 뒤 한 번 더)
--
-- 게임 → 서버 (누구나 부름)
--   log_event(...)   경기 · 팩 · 강화 · 쿠폰 · 자원 · 교환 · 온라인 · 접속/나감 한 건 (통계 + 활동 로그)
--   log_hour(...)    시간대별 플레이 초 (시간대 그래프 · 사용 TOP 5)
--   log_coins(...)   지금 가진 코인 · 지금까지 번 코인 (코인 TOP 5)
--   am_banned()      내 IP가 밴인지
-- 서버 → 관리자 화면 (관리자만 — 아니면 오류)
--   admin_dashboard(일수)   통계 · 그래프 · 코인/쿠폰 탭 전부 (0 = 전체 기간)
--   admin_logs()            로그 탭: 최신 100줄
--   admin_bans()            관리 탭: 밴된 IP + 밴/해제 내역
--   admin_ban(ip, 사유) · admin_unban(ip)
-- ============================================================================

-- ---------- 관리자 ----------
create table if not exists public.admins (
  user_id uuid primary key,
  note text not null default '',
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from admins where user_id = auth.uid())
$$;
grant execute on function public.is_admin() to anon, authenticated;

create or replace function public.need_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 볼 수 있습니다' using errcode = '42501'; end if;
end $$;
revoke all on function public.need_admin() from public;

-- ---------- 도우미: 이름 · IP · 로그인 여부 · 오늘 ----------
create or replace function public.lm_today() returns date language sql stable as $$ select (now() at time zone 'Asia/Seoul')::date $$;

create or replace function public.lm_member() returns boolean language sql stable as $$
  select auth.uid() is not null and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;

-- 계정 표시 이름 (디스코드 표시 이름 → 이름 → 아이디)
create or replace function public.lm_name(p_uid uuid) returns text
language sql stable security definer set search_path = public, auth as $$
  select left(coalesce(nullif(u.raw_user_meta_data #>> '{custom_claims,global_name}', ''), nullif(u.raw_user_meta_data ->> 'full_name', ''),
    nullif(u.raw_user_meta_data ->> 'name', ''), nullif(u.raw_user_meta_data ->> 'user_name', ''), '회원'), 32)
  from auth.users u where u.id = p_uid
$$;
revoke all on function public.lm_name(uuid) from public;

create or replace function public.lm_who(p_dev uuid) returns text language sql stable security definer set search_path = public as $$
  select case when lm_member() then coalesce(lm_name(auth.uid()), '회원') else '기기 #' || left(replace(coalesce(p_dev::text, '0000'), '-', ''), 4) end
$$;
revoke all on function public.lm_who(uuid) from public;

-- 요청 보낸 IP (Supabase 앞단이 붙여 주는 헤더)
create or replace function public.lm_ip() returns text language plpgsql stable as $$
declare h json; ip text;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  if h is null then return ''; end if;
  ip := coalesce(nullif(h ->> 'cf-connecting-ip', ''), nullif(h ->> 'x-real-ip', ''), nullif(trim(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1)), ''), '');
  return left(ip, 45);
end $$;

-- ---------- 통계 기록 (경기 · 팩 · 강화 · 쿠폰 · 자원 · 교환 · 온라인) — 120일 보관 ----------
create table if not exists public.stat_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  day date not null,
  dev uuid not null,
  uid uuid,
  member boolean not null default false,
  kind text not null,      -- match · fz_match · online · pack · enhance · coupon · gain · trade
  sub text not null default '',   -- 종류 (match: official/auto/scrim/intl · fz_match/online: win/loss/quit · pack: 팩 id · enhance: ok/fail · coupon: 코드 · gain: 출처)
  n int not null default 1,        -- 개수 (팩 여러 개 등)
  v int not null default 0         -- 값 (경기: 걸린 초 · gain: 코인)
);
create index if not exists stat_events_day on public.stat_events (day, kind);
alter table public.stat_events enable row level security;
revoke all on public.stat_events from anon, authenticated;

-- ---------- 활동 로그 (로그 탭) — 최신 100줄만 남는다 ----------
create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  dev uuid, who text, member boolean not null default false, ip text, mode text, kind text, content text
);
alter table public.activity_log enable row level security;
revoke all on public.activity_log from anon, authenticated;
create or replace function public.activity_log_trim() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from activity_log where id < (select min(id) from (select id from activity_log order by id desc limit 100) t);
  return null;
end $$;
drop trigger if exists activity_log_trim on public.activity_log;
drop trigger if exists activity_log_trim on public.activity_log;
create trigger activity_log_trim after insert on public.activity_log for each statement execute function public.activity_log_trim();

-- ---------- 시간대별 플레이 (그래프: 시간대별 · TOP 5) — 120일 보관 ----------
create table if not exists public.play_hour (
  dev uuid not null, day date not null, hour smallint not null,
  uid uuid, member boolean not null default false, sec int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (dev, day, hour)
);
alter table public.play_hour enable row level security;
revoke all on public.play_hour from anon, authenticated;

-- ---------- 코인 (코인 TOP 5) ----------
create table if not exists public.coin_state (
  dev uuid primary key, uid uuid, member boolean not null default false, who text,
  coins bigint not null default 0, earned bigint not null default 0, updated_at timestamptz not null default now()
);
alter table public.coin_state enable row level security;
revoke all on public.coin_state from anon, authenticated;

-- ---------- 밴 ----------
create table if not exists public.ip_bans (
  ip text primary key, reason text not null, at timestamptz not null default now(), by_uid uuid
);
create table if not exists public.ban_history (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(), type text not null check (type in ('ban', 'unban')), ip text not null, reason text not null default '', by_uid uuid
);
alter table public.ip_bans enable row level security;
alter table public.ban_history enable row level security;
revoke all on public.ip_bans from anon, authenticated;
revoke all on public.ban_history from anon, authenticated;

-- ============================================================================
-- 게임 → 서버
-- ============================================================================

-- 한 건 기록. p_kind:
--   in · out(p_v=머문 초)                     접속 · 나감 (로그만)
--   match(sub official/auto/scrim/intl, v=초)  커리어 경기
--   fz_match(sub win/loss, v=초)               판타지 경기 (온라인 제외)
--   online_start · online(sub win/loss/quit)   온라인 대련 시작 · 끝
--   pack(sub 팩 id, n 개수)  enhance(sub ok/fail)  coupon(sub 코드)  gain(sub 출처, v 코인)  trade(sub 받은 것)
--   p_content: 로그에 보일 한 줄 (예: '팩 개봉 · 프리미엄 팩 · 최고 OVR 92'), p_mode: 커리어 · 판타지
create or replace function public.log_event(p_dev uuid, p_kind text, p_sub text default '', p_n int default 1, p_v int default 0, p_mode text default '', p_content text default '')
returns void language plpgsql security definer set search_path = public as $$
declare mem boolean := lm_member(); u uuid := case when lm_member() then auth.uid() end; k text := left(coalesce(p_kind, ''), 16); s text := left(coalesce(p_sub, ''), 40);
begin
  if p_dev is null or k not in ('in', 'out', 'match', 'fz_match', 'online_start', 'online', 'pack', 'enhance', 'coupon', 'gain', 'trade') then return; end if;
  if k not in ('in', 'out', 'online_start') then
    insert into stat_events (day, dev, uid, member, kind, sub, n, v)
    values (lm_today(), p_dev, u, mem, k, s, least(greatest(coalesce(p_n, 1), 1), 100), least(greatest(coalesce(p_v, 0), 0), 100000000));
  end if;
  insert into activity_log (dev, who, member, ip, mode, kind, content)
  values (p_dev, lm_who(p_dev), mem, lm_ip(), left(coalesce(p_mode, ''), 8), k, left(coalesce(nullif(p_content, ''), k), 120));
  if random() < .01 then
    delete from stat_events where day < lm_today() - 120;
    delete from play_hour where day < lm_today() - 120;
  end if;
end $$;
revoke all on function public.log_event(uuid, text, text, int, int, text, text) from public;
grant execute on function public.log_event(uuid, text, text, int, int, text, text) to anon, authenticated;

-- 시간대별 플레이 초 (같은 시간에 다시 보내면 큰 값만)
create or replace function public.log_hour(p_dev uuid, p_day date, p_hour int, p_sec int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_dev is null or p_day is null or p_day < lm_today() - 1 or p_day > lm_today() + 1 or p_hour not between 0 and 23 or p_sec not between 0 and 3600 then return; end if;
  insert into play_hour (dev, day, hour, uid, member, sec) values (p_dev, p_day, p_hour, case when lm_member() then auth.uid() end, lm_member(), p_sec)
  on conflict (dev, day, hour) do update set sec = greatest(play_hour.sec, excluded.sec), uid = coalesce(excluded.uid, play_hour.uid),
    member = play_hour.member or excluded.member, updated_at = now();
end $$;
revoke all on function public.log_hour(uuid, date, int, int) from public;
grant execute on function public.log_hour(uuid, date, int, int) to anon, authenticated;

-- 지금 코인 · 지금까지 번 코인
create or replace function public.log_coins(p_dev uuid, p_coins bigint, p_earned bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_dev is null or p_coins < 0 or p_earned < 0 or p_coins > 1e12 or p_earned > 1e12 then return; end if;
  insert into coin_state (dev, uid, member, who, coins, earned) values (p_dev, case when lm_member() then auth.uid() end, lm_member(), lm_who(p_dev), p_coins, p_earned)
  on conflict (dev) do update set uid = coalesce(excluded.uid, coin_state.uid), member = coin_state.member or excluded.member, who = excluded.who,
    coins = excluded.coins, earned = greatest(coin_state.earned, excluded.earned), updated_at = now();
end $$;
revoke all on function public.log_coins(uuid, bigint, bigint) from public;
grant execute on function public.log_coins(uuid, bigint, bigint) to anon, authenticated;

-- 내 IP가 밴인지 (사유도)
create or replace function public.am_banned() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('banned', true, 'reason', reason) from ip_bans where ip = lm_ip() and lm_ip() <> ''), '{"banned": false}'::jsonb)
$$;
grant execute on function public.am_banned() to anon, authenticated;

-- ============================================================================
-- 관리자 화면
-- ============================================================================

-- 통계 · 그래프 · 코인/쿠폰 탭 전부. p_days: 1~90 = 최근 며칠, 0 = 전체
create or replace function public.admin_dashboard(p_days int default 1)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d0 date := case when coalesce(p_days, 0) <= 0 then date '1900-01-01' else lm_today() - (p_days - 1) end; out jsonb;
begin
  perform need_admin();
  with
  ps as (select * from play_stats where day >= d0),
  mm as (select ps.dev, ps.member, e.k as mode, sum(e.v::numeric) as sec from ps, jsonb_each_text(ps.m) e(k, v) where e.k in ('career', 'fantasy') group by 1, 2, 3),
  per as (select mode, dev, bool_or(member) as member, sum(sec) as sec from mm group by 1, 2),
  dev_all as (select dev, bool_or(member) as member, sum(sec) as sec from per group by 1),
  se as (select * from stat_events where day >= d0),
  ph as (select * from play_hour where day >= d0)
  select jsonb_build_object(
    'at', now(), 'days', p_days, 'from', case when d0 = date '1900-01-01' then null else d0 end,
    -- 지금 접속: 최근 6분 안에 기록을 보낸 기기
    'online', jsonb_build_object(
      'all', (select count(distinct dev) from play_stats where updated_at > now() - interval '6 minutes'),
      'member', (select count(distinct dev) from play_stats where updated_at > now() - interval '6 minutes' and member)),
    -- 전체 / 모드별: 기기 수 · 초
    'total', (select jsonb_build_object('memberDev', count(*) filter (where member), 'guestDev', count(*) filter (where not member),
      'memberSec', coalesce(sum(sec) filter (where member), 0), 'guestSec', coalesce(sum(sec) filter (where not member), 0)) from dev_all),
    'modes', coalesce((select jsonb_object_agg(mode, x) from (select mode, jsonb_build_object(
      'memberDev', count(*) filter (where member), 'guestDev', count(*) filter (where not member),
      'memberSec', coalesce(sum(sec) filter (where member), 0), 'guestSec', coalesce(sum(sec) filter (where not member), 0)) x from per group by mode) t), '{}'::jsonb),
    -- 화면(라우트)별 초: {route: {member, guest}} — 커리어/판타지 구분은 화면 쪽에서 메뉴로
    'routes', coalesce((select jsonb_object_agg(k, jsonb_build_object('member', coalesce(ms, 0), 'guest', coalesce(gs, 0))) from (
      select e.k, sum(e.v::numeric) filter (where ps.member) as ms, sum(e.v::numeric) filter (where not ps.member) as gs
      from ps, jsonb_each_text(ps.r) e(k, v) group by e.k) t), '{}'::jsonb),
    -- 경기 · 판타지 경기 · 온라인 대련: {kind: {sub: {n, memberDev, guestDev, memberSec, guestSec}}}
    'games', coalesce((select jsonb_object_agg(kind, x) from (select kind, jsonb_object_agg(sub, y) x from (
      select kind, sub, jsonb_build_object('n', sum(n), 'memberDev', count(distinct dev) filter (where member), 'guestDev', count(distinct dev) filter (where not member),
        'memberSec', coalesce(sum(v) filter (where member), 0), 'guestSec', coalesce(sum(v) filter (where not member), 0)) y
      from se where kind in ('match', 'fz_match', 'online') group by kind, sub) a group by kind) b), '{}'::jsonb),
    -- 팩 개봉 · 강화: {sub: {n, memberDev, guestDev}}
    'packs', coalesce((select jsonb_object_agg(sub, jsonb_build_object('n', n, 'memberDev', md, 'guestDev', gd)) from (
      select sub, sum(n) n, count(distinct dev) filter (where member) md, count(distinct dev) filter (where not member) gd from se where kind = 'pack' group by sub) t), '{}'::jsonb),
    'enhance', coalesce((select jsonb_object_agg(sub, jsonb_build_object('n', n, 'memberDev', md, 'guestDev', gd)) from (
      select sub, sum(n) n, count(distinct dev) filter (where member) md, count(distinct dev) filter (where not member) gd from se where kind = 'enhance' group by sub) t), '{}'::jsonb),
    'trades', (select count(*) from se where kind = 'trade'),
    -- 쿠폰 사용 횟수: {코드: 횟수}
    'coupons', coalesce((select jsonb_object_agg(sub, c) from (select upper(sub) sub, count(*) c from se where kind = 'coupon' group by 1) t), '{}'::jsonb),
    -- 시간대별 (0~23시): [{hour, memberSec, guestSec, memberDev, guestDev}]
    'hours', (select jsonb_agg(jsonb_build_object('hour', h, 'memberSec', coalesce(ms, 0), 'guestSec', coalesce(gs, 0), 'memberDev', coalesce(md, 0), 'guestDev', coalesce(gd, 0)) order by h)
      from generate_series(0, 23) h left join (select hour, sum(sec) filter (where member) ms, sum(sec) filter (where not member) gs,
        count(distinct dev) filter (where member) md, count(distinct dev) filter (where not member) gd from ph group by hour) t on t.hour = h),
    -- 날짜별 접속 (선그래프): [{day, dev, memberDev, guestDev, sec}]
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'dev', n, 'memberDev', md, 'guestDev', gd, 'sec', sec) order by day) from (
      select day, count(distinct dev) n, count(distinct dev) filter (where member) md, count(distinct dev) filter (where not member) gd,
        coalesce(sum((select sum(v::numeric) from jsonb_each_text(m) e(k, v) where k in ('career', 'fantasy'))), 0) sec
      from ps group by day) t), '[]'::jsonb),
    -- 사용 TOP 5 (회원은 이름, 비회원은 기기 #)
    'top', coalesce((select jsonb_agg(jsonb_build_object('who', who, 'member', member, 'sec', sec) order by sec desc) from (
      select case when u is not null then coalesce(lm_name(u), '회원') else '기기 #' || left(replace(d, '-', ''), 4) end who, u is not null member, sec from (
        select max(uid::text)::uuid u, min(dev::text) d, sum(sec) sec from ph group by coalesce(uid::text, dev::text) order by 3 desc limit 5) z) t), '[]'::jsonb),
    -- 코인
    'coins', jsonb_build_object(
      'given', (select coalesce(sum(v), 0) from se where kind = 'gain'),
      'event', (select coalesce(sum(v), 0) from se where kind = 'gain' and (sub like 'event%' or sub like 'coupon%' or sub = 'daily')),
      'bySource', coalesce((select jsonb_object_agg(sub, c) from (select sub, sum(v) c from se where kind = 'gain' group by sub) t), '{}'::jsonb),
      'topEarned', coalesce((select jsonb_agg(jsonb_build_object('who', who, 'member', member, 'coins', c) order by c desc) from (
        select case when u is not null then coalesce(lm_name(u), '회원') else '기기 #' || left(replace(d, '-', ''), 4) end who, u is not null member, c from (
          select max(uid::text)::uuid u, min(dev::text) d, sum(v) c from se where kind = 'gain' group by coalesce(uid::text, dev::text) order by 3 desc limit 5) z) t), '[]'::jsonb),
      'topHeld', coalesce((select jsonb_agg(jsonb_build_object('who', coalesce(case when uid is not null then lm_name(uid) end, who), 'member', member, 'coins', coins) order by coins desc) from (
        select * from coin_state order by coins desc limit 5) t), '[]'::jsonb))
  ) into out;
  return out;
end $$;
revoke all on function public.admin_dashboard(int) from public;
grant execute on function public.admin_dashboard(int) to authenticated;

-- 예전 이름 (베타 화면이 부르던 것) — 관리자만
create or replace function public.admin_log(p_days int default 0) returns jsonb
language sql stable security definer set search_path = public as $$ select admin_dashboard(p_days) $$;
revoke all on function public.admin_log(int) from public, anon;
grant execute on function public.admin_log(int) to authenticated;

-- 로그 탭: 최신 100줄
create or replace function public.admin_logs() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform need_admin();
  return coalesce((select jsonb_agg(jsonb_build_object('at', at, 'who', who, 'member', member, 'ip', ip, 'mode', mode, 'kind', kind, 'content', content) order by id desc)
    from (select * from activity_log order by id desc limit 100) t), '[]'::jsonb);
end $$;
revoke all on function public.admin_logs() from public;
grant execute on function public.admin_logs() to authenticated;

-- 관리 탭: 밴 목록 + 내역
create or replace function public.admin_bans() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform need_admin();
  return jsonb_build_object(
    'list', coalesce((select jsonb_agg(jsonb_build_object('ip', ip, 'reason', reason, 'at', at) order by at desc) from ip_bans), '[]'::jsonb),
    'hist', coalesce((select jsonb_agg(jsonb_build_object('type', type, 'ip', ip, 'reason', reason, 'at', at) order by id desc) from (select * from ban_history order by id desc limit 500) t), '[]'::jsonb));
end $$;
revoke all on function public.admin_bans() from public;
grant execute on function public.admin_bans() to authenticated;

create or replace function public.admin_ban(p_ip text, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_ip text := trim(coalesce(p_ip, '')); r text := left(trim(coalesce(p_reason, '')), 200);
begin
  perform need_admin();
  if v_ip !~ '^([0-9]{1,3}\.){3}[0-9]{1,3}$' and v_ip !~* '^[0-9a-f:]{2,45}$' then return '{"ok": false, "msg": "IP 형식이 올바르지 않아요"}'; end if;
  if r = '' then return '{"ok": false, "msg": "사유를 입력해야 밴할 수 있어요"}'; end if;
  if exists (select 1 from ip_bans where ip_bans.ip = v_ip) then return '{"ok": false, "msg": "이미 밴된 IP예요"}'; end if;
  insert into ip_bans (ip, reason, by_uid) values (v_ip, r, auth.uid());
  insert into ban_history (type, ip, reason, by_uid) values ('ban', v_ip, r, auth.uid());
  return '{"ok": true}';
end $$;
revoke all on function public.admin_ban(text, text) from public;
grant execute on function public.admin_ban(text, text) to authenticated;

create or replace function public.admin_unban(p_ip text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_ip text := trim(coalesce(p_ip, ''));
begin
  perform need_admin();
  if not exists (select 1 from ip_bans where ip_bans.ip = v_ip) then return '{"ok": false, "msg": "밴된 IP가 아니에요"}'; end if;
  delete from ip_bans where ip_bans.ip = v_ip;
  insert into ban_history (type, ip, by_uid) values ('unban', v_ip, auth.uid());
  return '{"ok": true}';
end $$;
revoke all on function public.admin_unban(text) from public;
grant execute on function public.admin_unban(text) to authenticated;

-- ============================================================================
-- 관리자 등록: 미미미누 · 2Piece (디스코드 표시 이름 또는 아이디, 대소문자 무시). 사람을 더하려면 array[...]에 이름 추가
--   그 계정으로 게임에 한 번 이상 디스코드 로그인한 뒤여야 찾을 수 있다
--   등록 확인: select a.user_id, u.raw_user_meta_data ->> 'full_name' from admins a join auth.users u on u.id = a.user_id;
-- ============================================================================
insert into public.admins (user_id, note)
select id, '디스코드 관리자' from auth.users
where exists (select 1 from unnest(array['미미미누', '2Piece']) as n(name)
  where lower(n.name) in (lower(raw_user_meta_data #>> '{custom_claims,global_name}'), lower(raw_user_meta_data ->> 'full_name'),
    lower(raw_user_meta_data ->> 'name'), lower(raw_user_meta_data ->> 'user_name'), lower(raw_user_meta_data ->> 'preferred_username')))
on conflict (user_id) do nothing;


-- ============================================================================
-- 20261220000000_anticheat.sql
-- ============================================================================
-- LM 27 조작 방지 (2.0.4)
--   게임 진행은 각자 브라우저에 저장되므로, 남과 겨루는 값(랭킹 · 코인 기록)은 서버가 다시 확인한다.
--   1) 랭킹 올리기(submit_score): 지난번 기록과 비교해 짧은 시간에 너무 크게 오르거나 앞뒤가 맞지 않으면 의심 기록(sec_flags)만 남긴다
--      자동으로 랭킹에서 빼지 않는다 (억울하게 빠지는 사람이 없게) — 관리자가 관리 탭에서 보고 숨기기 · 참여 금지를 정한다
--   2) 게임이 스스로 찾아낸 조작 흔적(콘솔로 코인 · 대련 기록 바꾸기, 손댄 세이브 등)을 report_flag로 받는다
--   3) 코인 기록(log_coins): 짧은 시간에 코인이 너무 크게 늘면 의심 기록
--   4) 관리자: 의심 기록 보기 · 랭킹 숨기기/다시 보이기 · 랭킹 참여 금지/해제
-- 적용: Supabase 대시보드 → SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다)
--   먼저 20261207000000_rankings.sql · 20261211000000_admin_log.sql이 적용돼 있어야 한다 (need_admin · lm_who · lm_ip를 쓴다)

-- ---------- 랭킹: 숨김 표시 ----------
alter table public.rankings add column if not exists hidden boolean not null default false;
alter table public.rankings add column if not exists flag text not null default '';
drop policy if exists "rankings: everyone reads" on public.rankings;
drop policy if exists "rankings: visible or mine" on public.rankings;
drop policy if exists "rankings: visible or mine" on public.rankings;
create policy "rankings: visible or mine" on public.rankings for select using (not hidden or user_id = auth.uid());

-- ---------- 랭킹 참여 금지 ----------
create table if not exists public.rank_bans (
  user_id uuid primary key, reason text not null default '', at timestamptz not null default now(), by_uid uuid
);
alter table public.rank_bans enable row level security;
revoke all on public.rank_bans from anon, authenticated;

-- ---------- 의심 기록 (최신 3000건) ----------
create table if not exists public.sec_flags (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  uid uuid, dev uuid, who text, ip text,
  kind text not null,           -- rank_jump · rank_bad · coin_jump · tamper_coins · tamper_duel · tamper_save · bad_card · client
  level smallint not null default 1,   -- 1 의심 · 2 확실 (둘 다 기록만 — 숨기기 · 금지는 관리자가)
  detail jsonb not null default '{}'::jsonb check (pg_column_size(detail) <= 4000)
);
create index if not exists sec_flags_uid on public.sec_flags (uid, at desc);
alter table public.sec_flags enable row level security;
revoke all on public.sec_flags from anon, authenticated;
create or replace function public.sec_flags_trim() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from sec_flags where id < (select min(id) from (select id from sec_flags order by id desc limit 3000) t);
  return null;
end $$;
drop trigger if exists sec_flags_trim on public.sec_flags;
drop trigger if exists sec_flags_trim on public.sec_flags;
create trigger sec_flags_trim after insert on public.sec_flags for each statement execute function public.sec_flags_trim();

create or replace function public.sec_flag(p_uid uuid, p_dev uuid, p_kind text, p_level int, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- 같은 사람 · 같은 종류 · 같은 랭킹은 10분에 한 번만 (기록이 넘치지 않게)
  if exists (select 1 from sec_flags where coalesce(uid::text, dev::text, '') = coalesce(p_uid::text, p_dev::text, '') and kind = p_kind
    and coalesce(detail->>'board', '') = coalesce(p_detail->>'board', '') and at > now() - interval '10 minutes') then return; end if;
  insert into sec_flags (uid, dev, who, ip, kind, level, detail)
  values (p_uid, p_dev, case when p_dev is not null then lm_who(p_dev) else lm_name(p_uid) end, lm_ip(), left(p_kind, 40), greatest(1, least(2, p_level)), coalesce(p_detail, '{}'::jsonb));
end $$;
revoke all on function public.sec_flag(uuid, uuid, text, int, jsonb) from public, anon, authenticated;

-- ---------- 랭킹 올리기 (확인 강화) ----------
--   오를 수 있는 한도 (지난번 기록과 비교, 분 = 지난번 뒤로 지난 시간)
--     판타지 구단 가치: 100만 + 분당 10만      커리어 감독 점수: 3,000 + 분당 200
--     판타지 대련: 승 · 패는 분당 1판 + 2판까지 (대련 한 판은 몇 분 걸린다) · 점수 = 승 × 1000 + 승률(0~999)와 맞아야 한다
--   한도를 넘으면 의심(1), 10배를 넘거나 앞뒤가 맞지 않거나 게임이 조작 흔적(detail.tp)을 보냈으면 확실(2) — 둘 다 기록만 (숨기지 않음)
create or replace function public.submit_score(p_board text, p_name text, p_team text, p_score bigint, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r record; mins numeric; cap numeric; up numeric; bad text := ''; lvl int := 0; w bigint; l bigint; w0 bigint; l0 bigint;
begin
  if uid is null then raise exception '로그인이 필요합니다'; end if;
  if p_board not in ('fz_value', 'fz_duel', 'career') then raise exception '잘못된 랭킹'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) < 1 or char_length(p_name) > 16 then raise exception '이름은 1~16자'; end if;
  if p_score < 0 or p_score > 100000000000 then raise exception '잘못된 점수'; end if;
  if exists (select 1 from rank_bans where user_id = uid) then return; end if;   -- 참여 금지: 조용히 무시
  select * into r from rankings where user_id = uid and board = p_board;
  if r.updated_at is not null and r.updated_at > now() - interval '20 seconds' then return; end if;
  p_detail := coalesce(p_detail, '{}'::jsonb);

  if p_board = 'fz_duel' then
    w := coalesce((p_detail->>'w')::bigint, -1); l := coalesce((p_detail->>'l')::bigint, -1);
    if w < 0 or l < 0 or w + l = 0 or abs(p_score - (w * 1000 + least(999, round(w::numeric / (w + l) * 999)))) > 1 then bad := 'duel_mismatch'; lvl := 2; end if;
  end if;

  if r.user_id is not null and lvl < 2 then
    mins := greatest(extract(epoch from now() - r.updated_at) / 60, 0.34);
    if p_board = 'fz_duel' then
      w0 := coalesce((r.detail->>'w')::bigint, 0); l0 := coalesce((r.detail->>'l')::bigint, 0);
      cap := floor(mins) + 2;
      if (w - w0) + (l - l0) > cap then bad := 'duel_fast'; lvl := case when (w - w0) + (l - l0) > cap * 5 then 2 else 1 end; end if;
    else
      cap := case p_board when 'fz_value' then 1000000 + mins * 100000 else 3000 + mins * 200 end;
      up := p_score - r.score;
      if up > cap then bad := 'score_jump'; lvl := case when up > cap * 10 then 2 else 1 end; end if;
    end if;
  end if;

  if coalesce(p_detail->>'tp', '') <> '' then bad := 'client:' || left(p_detail->>'tp', 30); lvl := 2; end if;

  if lvl > 0 then
    perform sec_flag(uid, null, case when bad like 'client:%' then 'client' when lvl = 2 then 'rank_bad' else 'rank_jump' end, lvl,
      jsonb_build_object('board', p_board, 'why', bad, 'from', r.score, 'to', p_score, 'detail', p_detail));
  end if;

  insert into rankings (user_id, board, name, team, score, detail, updated_at, hidden, flag)
  values (uid, p_board, p_name, left(coalesce(p_team, ''), 40), p_score, p_detail, now(), false, '')
  on conflict (user_id, board) do update set name = excluded.name, team = excluded.team, score = excluded.score, detail = excluded.detail, updated_at = now(),
    hidden = rankings.hidden, flag = rankings.flag;   -- 숨김은 관리자만 정한다 (숨긴 줄은 관리자가 풀 때까지 숨김)
end $$;
revoke all on function public.submit_score(text, text, text, bigint, jsonb) from public, anon;
grant execute on function public.submit_score(text, text, text, bigint, jsonb) to authenticated;

-- ---------- 게임이 찾아낸 조작 흔적 ----------
--   p_kind: tamper_coins · tamper_duel · tamper_save · bad_card · tamper_other. 기록만 남긴다 (랭킹은 관리자가 정한다)
create or replace function public.report_flag(p_dev uuid, p_kind text, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare k text := left(coalesce(p_kind, ''), 40); hide boolean;
begin
  if k !~ '^(tamper_coins|tamper_duel|tamper_save|bad_card|tamper_other)$' then return; end if;
  hide := k <> 'bad_card';
  perform sec_flag(case when lm_member() then auth.uid() end, p_dev, k, case when hide then 2 else 1 end, coalesce(p_detail, '{}'::jsonb));
end $$;
revoke all on function public.report_flag(uuid, text, jsonb) from public;
grant execute on function public.report_flag(uuid, text, jsonb) to anon, authenticated;

-- ---------- 코인 기록: 급격히 늘면 의심 기록 (한도: 20만 + 분당 2만) ----------
create or replace function public.log_coins(p_dev uuid, p_coins bigint, p_earned bigint)
returns void language plpgsql security definer set search_path = public as $$
declare o record; mins numeric;
begin
  if p_dev is null or p_coins < 0 or p_earned < 0 or p_coins > 1e12 or p_earned > 1e12 then return; end if;
  select * into o from coin_state where dev = p_dev;
  if o.dev is not null then
    mins := greatest(extract(epoch from now() - o.updated_at) / 60, 0.5);
    if p_coins - o.coins > 200000 + mins * 20000 then
      perform sec_flag(case when lm_member() then auth.uid() end, p_dev, 'coin_jump', 1, jsonb_build_object('from', o.coins, 'to', p_coins, 'min', round(mins, 1)));
    end if;
  end if;
  insert into coin_state (dev, uid, member, who, coins, earned) values (p_dev, case when lm_member() then auth.uid() end, lm_member(), lm_who(p_dev), p_coins, p_earned)
  on conflict (dev) do update set uid = coalesce(excluded.uid, coin_state.uid), member = coin_state.member or excluded.member, who = excluded.who,
    coins = excluded.coins, earned = greatest(coin_state.earned, excluded.earned), updated_at = now();
end $$;
revoke all on function public.log_coins(uuid, bigint, bigint) from public;
grant execute on function public.log_coins(uuid, bigint, bigint) to anon, authenticated;

-- ============================================================================
-- 관리자
-- ============================================================================
-- 의심 기록 + 숨긴 랭킹 + 참여 금지 목록
create or replace function public.admin_flags() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform need_admin();
  return jsonb_build_object(
    'flags', coalesce((select jsonb_agg(jsonb_build_object('at', at, 'uid', uid, 'who', who, 'ip', ip, 'kind', kind, 'level', level, 'detail', detail) order by id desc)
      from (select * from sec_flags order by id desc limit 300) t), '[]'::jsonb),
    'hidden', coalesce((select jsonb_agg(jsonb_build_object('uid', user_id, 'board', board, 'name', name, 'score', score, 'flag', flag, 'at', updated_at) order by updated_at desc)
      from rankings where hidden), '[]'::jsonb),
    'bans', coalesce((select jsonb_agg(jsonb_build_object('uid', user_id, 'name', lm_name(user_id), 'reason', reason, 'at', at) order by at desc) from rank_bans), '[]'::jsonb));
end $$;
revoke all on function public.admin_flags() from public;
grant execute on function public.admin_flags() to authenticated;

-- 랭킹 줄 숨기기 / 다시 보이기 (board가 null이면 그 계정의 모든 줄)
create or replace function public.admin_rank_hide(p_uid uuid, p_board text, p_hide boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform need_admin();
  update rankings set hidden = p_hide, flag = case when p_hide then 'admin' else '' end where user_id = p_uid and (p_board is null or board = p_board);
  return '{"ok": true}';
end $$;
revoke all on function public.admin_rank_hide(uuid, text, boolean) from public;
grant execute on function public.admin_rank_hide(uuid, text, boolean) to authenticated;

-- 랭킹 참여 금지 / 해제 (금지하면 그 계정의 모든 랭킹 줄도 숨긴다)
create or replace function public.admin_rank_ban(p_uid uuid, p_reason text, p_ban boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform need_admin();
  if p_ban then
    insert into rank_bans (user_id, reason, by_uid) values (p_uid, left(coalesce(p_reason, ''), 200), auth.uid()) on conflict (user_id) do update set reason = excluded.reason, at = now();
    update rankings set hidden = true, flag = 'ban' where user_id = p_uid;
  else
    delete from rank_bans where user_id = p_uid;
  end if;
  return '{"ok": true}';
end $$;
revoke all on function public.admin_rank_ban(uuid, text, boolean) from public;
grant execute on function public.admin_rank_ban(uuid, text, boolean) to authenticated;


-- ============================================================================
-- 20261221000000_fz_wallet.sql
-- ============================================================================
-- LM 27 판타지 서버 지갑 (2.0.4 · 재화 서버 전환 1단계: 코인)
--   판타지 코인 잔액은 서버(fz_wallet)가 정본. 게임은 코인이 바뀔 때마다 fz_coin()으로 이유와 금액을 보내고, 서버가 규칙을 확인한 뒤 잔액을 돌려준다
--   게임 화면의 코인은 서버 잔액을 따라간다 (브라우저에서 숫자를 바꿔도 다음 확인 때 서버 잔액으로 돌아간다)
--   규칙에 맞지 않는 요청은 거절하고 의심 기록(sec_flags · 20261220000000_anticheat.sql)에 남긴다
--   계정: 익명 로그인(브라우저마다) 또는 디스코드 · 구글 계정. 계정 하나에 지갑 하나
--   처음 한 번은 그동안 세이브에 있던 코인을 그대로 옮긴다 (500만 넘으면 의심 기록 — 관리자가 판단)
--   관리자 모드(무제한 코인) 판타지는 서버 지갑을 쓰지 않는다
-- 적용: Supabase 대시보드 → SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다). 20261220000000_anticheat.sql 다음에

create table if not exists public.fz_wallet (
  uid uuid primary key references auth.users (id) on delete cascade,
  coins bigint not null default 50000 check (coins >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.fz_wallet enable row level security;
revoke all on public.fz_wallet from anon, authenticated;

-- 장부: 코인이 바뀐 모든 기록 (이유 · 근거 · 금액 · 바뀐 뒤 잔액)
create table if not exists public.fz_ledger (
  id bigint generated always as identity primary key,
  uid uuid not null, at timestamptz not null default now(),
  reason text not null, ref text not null default '', amount bigint not null, bal bigint not null
);
create index if not exists fz_ledger_uid on public.fz_ledger (uid, id desc);
-- 같은 근거로 두 번 받지 않는다 (경기 · 대회 · 스크림 · 일일보상 · 쿠폰 · 이벤트 전환 · 판매)
create unique index if not exists fz_ledger_once on public.fz_ledger (uid, reason, ref) where reason in ('match', 'prize', 'scrim', 'daily', 'coupon', 'event', 'sell');
alter table public.fz_ledger enable row level security;
revoke all on public.fz_ledger from anon, authenticated;

-- 코인 쿠폰 (코드는 정리한 코드의 SHA-256만 — js/coupon.js와 같은 값)
create table if not exists public.fz_coupons (
  hash text primary key, name text not null default '', coins bigint not null check (coins > 0), from_d date, until_d date
);
alter table public.fz_coupons enable row level security;
revoke all on public.fz_coupons from anon, authenticated;
-- 공개 쿠폰 (js/coupon.js LIST의 coins 쿠폰). 새 코인 쿠폰을 만들면 여기에도 한 줄 (해시 = SHA-256(대문자 · 띄어쓰기 없앤 코드))
insert into public.fz_coupons (hash, name, coins) values
  ('7a5968d76bed3dba5b7ea0ea41cfe0150b5ab2e49486822436334ea5e61de0ed', '보상테스트', 1000),
  ('00a31ecdd52de27642c3951c330605c6b7e1f6946acad0d7c4f01fef6310dfb5', '2.0.0업데이트기념 !!!', 2000)
on conflict (hash) do update set name = excluded.name, coins = excluded.coins;

-- 팩 가격 (js/packs.js LIST의 price와 같게. 10개 묶음은 9개 값)
create table if not exists public.fz_prices (pack text primary key, price bigint not null check (price > 0));
alter table public.fz_prices enable row level security;
revoke all on public.fz_prices from anon, authenticated;
insert into public.fz_prices (pack, price) values
  ('rookie', 2000), ('pro', 10000), ('role', 15000), ('league', 20000), ('plus', 40000), ('highlight', 70000), ('scout', 50000), ('mega', 150000),
  ('pickup', 60000), ('staff', 8000), ('staff-field', 15000), ('staff-prem', 40000), ('mat', 6000), ('mat-gold', 15000), ('rs-up', 60000)
on conflict (pack) do update set price = excluded.price;

-- 지갑 열기: 없으면 만든다 (p_init: 지금 세이브의 코인 — 처음 한 번만 쓴다)
create or replace function public.fz_wallet_get(p_init bigint default 50000) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); c bigint;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  select coins into c from fz_wallet where uid = u;
  if c is null then
    c := greatest(0, least(coalesce(p_init, 50000), 1000000000));
    insert into fz_wallet (uid, coins) values (u, c) on conflict (uid) do nothing;
    select coins into c from fz_wallet where uid = u;
    insert into fz_ledger (uid, reason, ref, amount, bal) values (u, 'migrate', '', c, c);
    if c > 5000000 then perform sec_flag(u, null, 'wallet_migrate_big', 1, jsonb_build_object('coins', c)); end if;
  end if;
  return jsonb_build_object('ok', true, 'coins', c);
end $$;

-- 새 판타지 시작: 코인 50,000으로 (하루 3번 넘게 새로 시작하면 의심 기록)
create or replace function public.fz_wallet_reset() returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); n int;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  insert into fz_wallet (uid, coins) values (u, 50000) on conflict (uid) do update set coins = 50000, updated_at = now();
  insert into fz_ledger (uid, reason, ref, amount, bal) values (u, 'reset', '', 0, 50000);
  select count(*) into n from fz_ledger where uid = u and reason = 'reset' and at > now() - interval '1 day';
  if n > 3 then perform sec_flag(u, null, 'wallet_reset_many', 1, jsonb_build_object('n', n)); end if;
  return jsonb_build_object('ok', true, 'coins', 50000);
end $$;

-- 코인 바꾸기. p_amount: 받으면 +, 쓰면 -. p_ref: 근거 (경기 id · 대회 id · 날짜 · 쿠폰 해시 · 팩 id 등)
--   받는 이유와 한도
--     match   경기 1판: 승 6,000 · 패 2,000 (근거 = 경기 id, 한 번)
--     prize   대회 순위 상금: 15만까지 (근거 = 대회 id, 한 번)
--     scrim   스크림: 5,000까지 (근거 = 시리즈, 한 번)
--     daily   일일보상: 200 또는 400(주간 개근) — 근거 = 한국 날짜(오늘 · 어제), 한 번
--     coupon  쿠폰: 서버 쿠폰 목록(fz_coupons)의 금액 그대로, 쿠폰마다 한 번
--     event   이벤트 토큰 전환: 20만까지 (근거 = 이벤트 id, 한 번)
--     sell    카드 판매: 근거 '장수|첫 번호|끝 번호|합' — 1장당 60만까지, 한 번 (카드 서버 보관은 2단계)
--     dup     퍼즐 중복 조각: 1,000까지 · 1분에 30번까지
--   쓰는 이유
--     pack    팩 구매: 근거 '팩 id:개수(1 또는 10)' — 서버 가격표(fz_prices)와 같아야 (10개는 9개 값)
--     token   퍼즐 · 이벤트 토큰 구매: 600 · 1,800 · 2,900 · 5,850 중 하나
--   돌려주는 값: { ok, coins, dup(같은 근거로 이미 받음 — 다시 보내도 안전), msg }
create or replace function public.fz_coin(p_reason text, p_amount bigint, p_ref text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); r text := left(coalesce(p_reason, ''), 20); a bigint := coalesce(p_amount, 0); ref text := left(coalesce(p_ref, ''), 200);
  c bigint; bad text := ''; today date := lm_today(); n int; pr bigint; k int; lid bigint;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  perform fz_wallet_get(50000);   -- 지갑이 없으면 만든다
  select coins into c from fz_wallet where uid = u for update;

  if r = 'match' then if a not in (6000, 2000) or ref = '' then bad := '경기 보상 금액'; end if;
  elsif r = 'prize' then if a <= 0 or a > 150000 or ref = '' then bad := '대회 상금 금액'; end if;
  elsif r = 'scrim' then if a <= 0 or a > 5000 or ref = '' then bad := '스크림 보상 금액'; end if;
  elsif r = 'daily' then if a not in (200, 400) or ref not in (today::text, (today - 1)::text) then bad := '일일보상 날짜 · 금액'; end if;
  elsif r = 'coupon' then
    select coins into pr from fz_coupons where hash = ref and (from_d is null or today >= from_d) and (until_d is null or today <= until_d);
    if pr is null or a <> pr then bad := '쿠폰'; end if;
  elsif r = 'event' then if a <= 0 or a > 200000 or ref = '' then bad := '이벤트 전환 금액'; end if;
  elsif r = 'sell' then
    k := coalesce(nullif(split_part(ref, '|', 1), '')::int, 0);
    if k < 1 or a <= 0 or a > k::bigint * 600000 then bad := '판매 금액'; end if;
  elsif r = 'dup' then
    select count(*) into n from fz_ledger where uid = u and reason = 'dup' and at > now() - interval '1 minute';
    if a <= 0 or a > 1000 or n >= 30 then bad := '중복 조각 코인'; end if;
  elsif r = 'pack' then
    select price into pr from fz_prices where pack = split_part(ref, ':', 1);
    k := coalesce(nullif(split_part(ref, ':', 2), '')::int, 1);
    if pr is null or k not in (1, 10) or -a <> pr * (case when k = 10 then 9 else 1 end) then bad := '팩 가격'; end if;
  elsif r = 'token' then if -a not in (600, 1800, 2900, 5850) then bad := '토큰 가격'; end if;
  else bad := '모르는 이유';
  end if;
  if bad = '' and a < 0 and c + a < 0 then return jsonb_build_object('ok', false, 'coins', c, 'msg', '코인이 부족합니다'); end if;

  if bad <> '' then
    perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:' || r, 'reason', r, 'amount', a, 'ref', ref, 'why', bad));
    return jsonb_build_object('ok', false, 'coins', c, 'msg', bad);
  end if;

  insert into fz_ledger (uid, reason, ref, amount, bal) values (u, r, ref, a, c + a) on conflict do nothing returning fz_ledger.id into lid;
  if lid is null then return jsonb_build_object('ok', true, 'dup', true, 'coins', c); end if;   -- 같은 근거로 이미 받음
  update fz_wallet set coins = c + a, updated_at = now() where uid = u;
  return jsonb_build_object('ok', true, 'coins', c + a);
end $$;

revoke all on function public.fz_wallet_get(bigint), public.fz_wallet_reset(), public.fz_coin(text, bigint, text) from public, anon;
grant execute on function public.fz_wallet_get(bigint), public.fz_wallet_reset(), public.fz_coin(text, bigint, text) to authenticated;

-- 관리자: 한 계정의 지갑 · 최근 장부 200줄
create or replace function public.admin_wallet(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform need_admin();
  return jsonb_build_object('coins', (select coins from fz_wallet where uid = p_uid), 'name', lm_name(p_uid),
    'ledger', coalesce((select jsonb_agg(jsonb_build_object('at', at, 'reason', reason, 'ref', ref, 'amount', amount, 'bal', bal) order by id desc)
      from (select * from fz_ledger where uid = p_uid order by id desc limit 200) t), '[]'::jsonb));
end $$;
revoke all on function public.admin_wallet(uuid) from public;
grant execute on function public.admin_wallet(uuid) to authenticated;

