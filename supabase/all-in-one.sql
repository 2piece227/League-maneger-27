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


-- ============================================================================
-- 20261222000000_fz_events.sql
-- ============================================================================
-- LM 27 판타지 재화 서버 전환 2단계 (카드 제외): 강화 보호권 · 이벤트 토큰 · 퍼즐 · 주간 한도
--   카드는 아직 브라우저에 있다 (팩에서 나온 카드 · 강화 결과 · 판매할 카드는 브라우저가 정한다)
--   서버가 정본: 코인(1단계) · 강화 보호권 · 이벤트 토큰(RS27) · 퍼즐 토큰 · 퍼즐 조각 · 미션 보상 받음 · 이벤트 상점 구매 횟수 · 팩 주간 구매 횟수
--   날짜: 일일 = 한국 시간 오전 10시에 바뀜 (지금 게임과 같음) · 주간 = 한국 시간 월요일 0시에 바뀜 (실제 시간)
--   미션 진행(경기 · 승리 · 팩 · 강화 횟수)은 서버가 확인할 수 없어, 미션마다 기간에 한 번 · 정해진 보상만 준다 (받을 수 있는 양의 상한이 정해진다)
--   규칙에 맞지 않는 요청은 거절하고 의심 기록(sec_flags)에 남긴다
-- 적용: SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다). 20261221000000_fz_wallet.sql 다음에

-- ---------- 날짜 ----------
create or replace function public.fz_rday() returns date language sql stable as $$ select ((now() at time zone 'Asia/Seoul') - interval '10 hours')::date $$;
create or replace function public.fz_week() returns date language sql stable as $$ select date_trunc('week', now() at time zone 'Asia/Seoul')::date $$;   -- 월요일
create or replace function public.fz_week_at() returns timestamptz language sql stable as $$ select (fz_week()::timestamp at time zone 'Asia/Seoul') $$;

-- ---------- 코인 말고 다른 재화 (prot = 강화 보호권 · tok:rs27 = RS27 이벤트 토큰 · tok:puz = 퍼즐 토큰) ----------
create table if not exists public.fz_bal (
  uid uuid not null references auth.users (id) on delete cascade, cur text not null, amt bigint not null default 0 check (amt >= 0),
  primary key (uid, cur)
);
alter table public.fz_bal enable row level security;
revoke all on public.fz_bal from anon, authenticated;
alter table public.fz_ledger add column if not exists cur text not null default 'coin';
create unique index if not exists fz_ledger_once2 on public.fz_ledger (uid, cur, reason, ref) where reason in ('prot_prize', 'ev_settle');

-- 처음 한 번: 세이브에 있던 보호권 · 토큰을 옮긴다 (코인과 같은 방식 — 많으면 의심 기록)
create or replace function public.fz_bal_init(p_prot int, p_tok jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); k text; v bigint;
begin
  if u is null or exists (select 1 from fz_bal where uid = u) then return; end if;
  insert into fz_bal (uid, cur, amt) values (u, 'prot', greatest(0, least(coalesce(p_prot, 0), 999))) on conflict do nothing;
  for k, v in select key, least(greatest(coalesce(value::text::bigint, 0), 0), 100000) from jsonb_each(coalesce(p_tok, '{}'::jsonb)) where key in ('rs27', 'puz') loop
    insert into fz_bal (uid, cur, amt) values (u, 'tok:' || k, v) on conflict do nothing;
  end loop;
  insert into fz_ledger (uid, cur, reason, ref, amount, bal) select u, cur, 'migrate', '', amt, amt from fz_bal where uid = u;
  if coalesce(p_prot, 0) > 50 or exists (select 1 from fz_bal where uid = u and cur like 'tok:%' and amt > 3000) then
    perform sec_flag(u, null, 'wallet_migrate_big', 1, jsonb_build_object('prot', p_prot, 'tok', p_tok));
  end if;
end $$;

-- 재화 더하기 · 빼기 (안에서만 쓴다). 모자라면 false
create or replace function public.fz_bal_add(p_uid uuid, p_cur text, p_d bigint, p_reason text, p_ref text) returns boolean
language plpgsql security definer set search_path = public as $$
declare a bigint;
begin
  insert into fz_bal (uid, cur, amt) values (p_uid, p_cur, 0) on conflict do nothing;
  select amt into a from fz_bal where uid = p_uid and cur = p_cur for update;
  if a + p_d < 0 then return false; end if;
  update fz_bal set amt = a + p_d where uid = p_uid and cur = p_cur;
  insert into fz_ledger (uid, cur, reason, ref, amount, bal) values (p_uid, p_cur, p_reason, left(coalesce(p_ref, ''), 200), p_d, a + p_d);
  return true;
end $$;
revoke all on function public.fz_bal_add(uuid, text, bigint, text, text) from public, anon, authenticated;

-- ---------- 이벤트 정의 (js/fantasy.js FzEvent.EVS · PUZ_EV와 같게) ----------
create table if not exists public.fz_events (
  id text primary key, cur text not null, from_d date not null, until_d date not null, conv int not null default 0,
  daily jsonb not null default '[]', weekly jsonb not null default '[]', shop jsonb not null default '[]', trade jsonb
);
alter table public.fz_events enable row level security;
revoke all on public.fz_events from anon, authenticated;
insert into public.fz_events (id, cur, from_d, until_d, conv, daily, weekly, shop, trade) values
  ('rs27', 'tok:rs27', '2026-12-08', '2026-12-22', 10,
   '[{"k":"play","tok":10},{"k":"win","tok":10},{"k":"pack","tok":10},{"k":"up","tok":10},{"k":"all","pack":"rs27"}]',
   '[{"k":"days","tok":50},{"k":"win","tok":50},{"k":"pack","tok":30},{"k":"all","pack":"rs27-85"}]',
   '[{"id":"p1","tok":60,"lim":5,"pack":"rs27"},{"id":"p2","tok":150,"lim":2,"pack":"rs27-85"},{"id":"p3","tok":400,"once":1,"pack":"rs27-pick"},{"id":"m1","tok":20,"lim":10,"pack":"mat"},{"id":"g1","tok":40,"lim":5,"prot":1}]',
   '[[94,120,3],[88,45,1],[85,30,1],[0,20,0]]'),
  ('puz', 'tok:puz', '2026-12-08', '2026-12-22', 50,
   '[{"k":"play","tok":1},{"k":"win","tok":1},{"k":"pack","tok":1},{"k":"up","tok":1},{"k":"all","tok":2}]',
   '[{"k":"days","tok":5},{"k":"win","tok":3},{"k":"pack","tok":3},{"k":"all","tok":5}]', '[]', null)
on conflict (id) do update set cur = excluded.cur, from_d = excluded.from_d, until_d = excluded.until_d, conv = excluded.conv,
  daily = excluded.daily, weekly = excluded.weekly, shop = excluded.shop, trade = excluded.trade;

create table if not exists public.fz_ev_claims (
  uid uuid not null, ev text not null, kind text not null check (kind in ('d', 'w')), period date not null, idx int not null, at timestamptz not null default now(),
  primary key (uid, ev, kind, period, idx)
);
create table if not exists public.fz_ev_buys (
  uid uuid not null, ev text not null, item text not null, period text not null, n int not null default 0,
  primary key (uid, ev, item, period)
);
create table if not exists public.fz_puzzle (
  uid uuid primary key references auth.users (id) on delete cascade, have jsonb not null default '{}', rew jsonb not null default '{}', updated_at timestamptz not null default now()
);
alter table public.fz_ev_claims enable row level security;
alter table public.fz_ev_buys enable row level security;
alter table public.fz_puzzle enable row level security;
revoke all on public.fz_ev_claims, public.fz_ev_buys, public.fz_puzzle from anon, authenticated;

-- ---------- 팩 주간 구매 한도 (실제 시간 · 월요일 0시) ----------
alter table public.fz_prices add column if not exists lim int;
update public.fz_prices set lim = v.lim from (values ('plus', 10), ('highlight', 5), ('scout', 3), ('mega', 2), ('pickup', 10), ('staff-prem', 5), ('mat-gold', 5)) as v(pack, lim) where fz_prices.pack = v.pack;

-- fz_coin 다시: 팩 구매에 주간 한도 확인을 더한다 (나머지 규칙은 1단계와 같음)
create or replace function public.fz_coin(p_reason text, p_amount bigint, p_ref text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); r text := left(coalesce(p_reason, ''), 20); a bigint := coalesce(p_amount, 0); ref text := left(coalesce(p_ref, ''), 200);
  c bigint; bad text := ''; today date := lm_today(); n int; pr bigint; lm int; k int; lid bigint;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  perform fz_wallet_get(50000);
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
    select price, lim into pr, lm from fz_prices where pack = split_part(ref, ':', 1);
    k := coalesce(nullif(split_part(ref, ':', 2), '')::int, 1);
    if pr is null or k not in (1, 10) or -a <> pr * (case when k = 10 then 9 else 1 end) then bad := '팩 가격';
    elsif lm is not null then
      select count(*) into n from fz_ledger where uid = u and cur = 'coin' and reason = 'pack' and split_part(fz_ledger.ref, ':', 1) = split_part(p_ref, ':', 1) and at >= fz_week_at();
      if n >= lm then return jsonb_build_object('ok', false, 'coins', c, 'msg', '이번 주 구매 한도를 다 썼습니다 (월요일 0시에 초기화)'); end if;
    end if;
  elsif r = 'token' then if -a not in (600, 1800, 2900, 5850) then bad := '토큰 가격'; end if;
  else bad := '모르는 이유';
  end if;
  if bad = '' and a < 0 and c + a < 0 then return jsonb_build_object('ok', false, 'coins', c, 'msg', '코인이 부족합니다'); end if;
  if bad <> '' then
    perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:' || r, 'reason', r, 'amount', a, 'ref', ref, 'why', bad));
    return jsonb_build_object('ok', false, 'coins', c, 'msg', bad);
  end if;
  insert into fz_ledger (uid, reason, ref, amount, bal) values (u, r, ref, a, c + a) on conflict do nothing returning fz_ledger.id into lid;
  if lid is null then return jsonb_build_object('ok', true, 'dup', true, 'coins', c); end if;
  update fz_wallet set coins = c + a, updated_at = now() where uid = u;
  return jsonb_build_object('ok', true, 'coins', c + a);
end $$;

-- ---------- 내 재화 전부 (화면 맞추기) ----------
create or replace function public.fz_state() returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); rd date := fz_rday(); wk date := fz_week();
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  return jsonb_build_object('ok', true, 'rday', rd, 'week', wk,
    'coins', (select coins from fz_wallet where uid = u),
    'inited', exists (select 1 from fz_bal where uid = u),
    'bal', coalesce((select jsonb_object_agg(cur, amt) from fz_bal where uid = u), '{}'::jsonb),
    'claims', coalesce((select jsonb_agg(jsonb_build_object('ev', ev, 'kind', kind, 'idx', idx)) from fz_ev_claims where uid = u and ((kind = 'd' and period = rd) or (kind = 'w' and period = wk))), '[]'::jsonb),
    'buys', coalesce((select jsonb_agg(jsonb_build_object('ev', ev, 'item', item, 'period', period, 'n', n)) from fz_ev_buys where uid = u and period in (wk::text, 'once')), '[]'::jsonb),
    'packs', coalesce((select jsonb_object_agg(p, n) from (select split_part(ref, ':', 1) p, count(*) n from fz_ledger where uid = u and cur = 'coin' and reason = 'pack' and at >= fz_week_at() group by 1) t), '{}'::jsonb),
    'puzzle', coalesce((select jsonb_build_object('have', have, 'rew', rew) from fz_puzzle where uid = u), '{"have": {}, "rew": {}}'::jsonb));
end $$;

-- ---------- 강화 보호권 ----------
--   prize: 대회 순위 보상 (5장까지 · 대회마다 한 번) · use: 강화에 1장 쓰기
create or replace function public.fz_prot(p_reason text, p_n int, p_ref text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); ok boolean;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  if p_reason = 'prize' and p_n between 1 and 5 and coalesce(p_ref, '') <> '' then
    if exists (select 1 from fz_ledger where uid = u and cur = 'prot' and reason = 'prot_prize' and ref = p_ref) then ok := true;
    else ok := fz_bal_add(u, 'prot', p_n, 'prot_prize', p_ref); end if;
  elsif p_reason = 'use' and p_n = 1 then ok := fz_bal_add(u, 'prot', -1, 'prot_use', coalesce(p_ref, ''));
  else
    perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:prot', 'reason', p_reason, 'amount', p_n, 'why', '보호권'));
    ok := false;
  end if;
  return jsonb_build_object('ok', ok, 'prot', (select amt from fz_bal where uid = u and cur = 'prot'));
end $$;

-- ---------- 이벤트 미션 보상 ----------
--   p_kind: 'daily' · 'weekly', p_idx: 미션 번호. 'all' 미션은 같은 기간의 나머지 미션을 다 받은 뒤에만
--   돌려주는 값: { ok, tok(받은 토큰), pack(브라우저가 열 팩 id) }
create or replace function public.fz_ev_claim(p_ev text, p_kind text, p_idx int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); E fz_events; L jsonb; m jsonb; k text := case when p_kind = 'daily' then 'd' else 'w' end; per date; n int;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  select * into E from fz_events where id = p_ev;
  if E.id is null or fz_rday() < E.from_d or fz_rday() > E.until_d then return '{"ok": false, "msg": "진행 중인 이벤트가 아닙니다"}'; end if;
  L := case when k = 'd' then E.daily else E.weekly end; m := L -> p_idx;
  if m is null then return '{"ok": false, "msg": "없는 미션입니다"}'; end if;
  per := case when k = 'd' then fz_rday() else fz_week() end;
  if m ->> 'k' = 'all' then
    select count(*) into n from fz_ev_claims where uid = u and ev = p_ev and kind = k and period = per and idx <> p_idx;
    if n < jsonb_array_length(L) - 1 then return '{"ok": false, "msg": "다른 미션을 먼저 받아야 합니다"}'; end if;
  end if;
  insert into fz_ev_claims (uid, ev, kind, period, idx) values (u, p_ev, k, per, p_idx) on conflict do nothing;
  if not found then return jsonb_build_object('ok', false, 'dup', true, 'msg', '이미 받은 보상입니다'); end if;
  if coalesce((m ->> 'tok')::int, 0) > 0 then perform fz_bal_add(u, E.cur, (m ->> 'tok')::int, 'ev_claim', p_ev || ':' || k || ':' || per || ':' || p_idx); end if;
  return jsonb_build_object('ok', true, 'tok', coalesce((m ->> 'tok')::int, 0), 'pack', m ->> 'pack', 'bal', (select amt from fz_bal where uid = u and cur = E.cur));
end $$;

-- ---------- 이벤트 상점 (토큰으로 사기) ----------
--   lim: 주간(월요일 0시) 한도 · once: 이벤트 기간 한도. 보호권은 서버가 바로 주고, 팩은 id를 돌려준다
create or replace function public.fz_ev_buy(p_ev text, p_item text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); E fz_events; it jsonb; per text; mx int; n int;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  select * into E from fz_events where id = p_ev;
  if E.id is null or fz_rday() < E.from_d or fz_rday() > E.until_d then return '{"ok": false, "msg": "이벤트가 끝났습니다"}'; end if;
  select value into it from jsonb_array_elements(E.shop) where value ->> 'id' = p_item;
  if it is null then return '{"ok": false, "msg": "없는 상품입니다"}'; end if;
  per := case when coalesce((it ->> 'once')::int, 0) > 0 then 'once' else fz_week()::text end;
  mx := coalesce(nullif((it ->> 'once')::int, 0), (it ->> 'lim')::int, 999);
  select coalesce(max(b.n), 0) into n from fz_ev_buys b where uid = u and ev = p_ev and item = p_item and period = per;
  if n >= mx then return jsonb_build_object('ok', false, 'msg', case when per = 'once' then '이벤트 기간 한도를 다 썼습니다' else '이번 주 한도를 다 썼습니다 (월요일 0시에 초기화)' end); end if;
  if not fz_bal_add(u, E.cur, -(it ->> 'tok')::int, 'ev_buy', p_ev || ':' || p_item) then return '{"ok": false, "msg": "이벤트 토큰이 부족합니다"}'; end if;
  insert into fz_ev_buys (uid, ev, item, period, n) values (u, p_ev, p_item, per, 1) on conflict (uid, ev, item, period) do update set n = fz_ev_buys.n + 1;
  if coalesce((it ->> 'prot')::int, 0) > 0 then perform fz_bal_add(u, 'prot', (it ->> 'prot')::int, 'ev_buy', p_ev || ':' || p_item); end if;
  return jsonb_build_object('ok', true, 'pack', it ->> 'pack', 'prot', (it ->> 'prot')::int, 'bal', (select amt from fz_bal where uid = u and cur = E.cur),
    'protBal', (select amt from fz_bal where uid = u and cur = 'prot'));
end $$;

-- ---------- RS27 카드 교환 (카드는 브라우저에 있어 서버가 확인할 수 없다 — 교환표 금액 그대로 · 하루 30번까지) ----------
create or replace function public.fz_ev_trade(p_ev text, p_ovr int, p_how text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); E fz_events; tr jsonb; tk int; pr int; n int; live boolean;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  select * into E from fz_events where id = p_ev; if E.id is null or E.trade is null then return '{"ok": false, "msg": "교환할 수 없습니다"}'; end if;
  live := fz_rday() between E.from_d and E.until_d;
  select count(*) into n from fz_ledger where uid = u and reason = 'ev_trade' and at > now() - interval '1 day';
  if n >= 30 then perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:trade', 'why', '교환이 너무 많음', 'n', n)); return '{"ok": false, "msg": "오늘 교환 한도를 넘었습니다"}'; end if;
  select value into tr from jsonb_array_elements(E.trade) where p_ovr >= (value ->> 0)::int order by (value ->> 0)::int desc limit 1;
  tk := (tr ->> 1)::int; pr := (tr ->> 2)::int;
  if p_how = 'tok' and live then perform fz_bal_add(u, E.cur, tk, 'ev_trade', p_ev || ':' || p_ovr); return jsonb_build_object('ok', true, 'tok', tk, 'bal', (select amt from fz_bal where uid = u and cur = E.cur));
  elsif p_how = 'prot' and pr > 0 then perform fz_bal_add(u, 'prot', pr, 'ev_trade', p_ev || ':' || p_ovr); return jsonb_build_object('ok', true, 'prot', pr, 'protBal', (select amt from fz_bal where uid = u and cur = 'prot'));
  end if;
  return '{"ok": false, "msg": "교환할 수 없습니다"}';
end $$;

-- ---------- 이벤트 끝: 남은 토큰 → 코인 (한 번) ----------
create or replace function public.fz_ev_settle(p_ev text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); E fz_events; t bigint; c bigint;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  select * into E from fz_events where id = p_ev;
  if E.id is null or fz_rday() <= E.until_d then return '{"ok": false}'; end if;
  if exists (select 1 from fz_ledger where uid = u and cur = E.cur and reason = 'ev_settle' and ref = p_ev) then return '{"ok": false, "dup": true}'; end if;
  select coalesce(amt, 0) into t from fz_bal where uid = u and cur = E.cur; t := coalesce(t, 0);
  perform fz_bal_add(u, E.cur, -t, 'ev_settle', p_ev);
  perform fz_wallet_get(50000);
  if t * E.conv > 0 then
    update fz_wallet set coins = coins + t * E.conv, updated_at = now() where uid = u returning coins into c;
    insert into fz_ledger (uid, reason, ref, amount, bal) values (u, 'event', p_ev, t * E.conv, c) on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'tok', t, 'coins', t * E.conv, 'bal', (select coins from fz_wallet where uid = u));
end $$;

-- ---------- 퍼즐 ----------
--   토큰 사기: 코인 → 퍼즐 토큰 (1 · 3 · 5 · 10개 = 600 · 1,800 · 2,900 · 5,850)
create or replace function public.fz_puz_buy(p_n int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); c bigint; price int := case p_n when 1 then 600 when 3 then 1800 when 5 then 2900 when 10 then 5850 end;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  if price is null then return '{"ok": false, "msg": "잘못된 개수"}'; end if;
  perform fz_wallet_get(50000);
  select coins into c from fz_wallet where uid = u for update;
  if c < price then return jsonb_build_object('ok', false, 'msg', '코인이 부족합니다', 'coins', c); end if;
  update fz_wallet set coins = c - price, updated_at = now() where uid = u;
  insert into fz_ledger (uid, reason, ref, amount, bal) values (u, 'token', 'puz:' || p_n, -price, c - price);
  perform fz_bal_add(u, 'tok:puz', p_n, 'puz_buy', p_n::text);
  return jsonb_build_object('ok', true, 'coins', c - price, 'tok', (select amt from fz_bal where uid = u and cur = 'tok:puz'));
end $$;

--   뽑기: 토큰 1개 = 조각 1개 (일반 퍼즐판 3개 × 9조각, 같은 확률). 이미 있는 조각이면 🪙 100
create or replace function public.fz_puz_pull(p_n int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); H jsonb; out jsonb := '[]'; k text; i int; dn int := 0; c bigint;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  if p_n not in (1, 3) then return '{"ok": false, "msg": "잘못된 개수"}'; end if;
  if not exists (select 1 from fz_events where id = 'puz' and fz_rday() between from_d and until_d) then return '{"ok": false, "msg": "퍼즐 이벤트가 끝났습니다"}'; end if;
  if not fz_bal_add(u, 'tok:puz', -p_n, 'puz_pull', p_n::text) then return '{"ok": false, "msg": "퍼즐 토큰이 부족합니다"}'; end if;
  insert into fz_puzzle (uid) values (u) on conflict do nothing;
  select have into H from fz_puzzle where uid = u for update;
  for i in 1 .. p_n loop
    k := (1 + floor(random() * 3))::int || '-' || (1 + floor(random() * 9))::int;
    out := out || jsonb_build_object('k', k, 'isNew', coalesce((H ->> k)::int, 0) = 0);
    if coalesce((H ->> k)::int, 0) > 0 then dn := dn + 1; end if;
    H := jsonb_set(H, array[k], to_jsonb(coalesce((H ->> k)::int, 0) + 1));
  end loop;
  update fz_puzzle set have = H, updated_at = now() where uid = u;
  if dn > 0 then
    perform fz_wallet_get(50000);
    update fz_wallet set coins = coins + dn * 100, updated_at = now() where uid = u returning coins into c;
    insert into fz_ledger (uid, reason, ref, amount, bal) values (u, 'dup', 'puz', dn * 100, c);
  end if;
  return jsonb_build_object('ok', true, 'out', out, 'coin', dn * 100, 'have', H, 'tok', (select amt from fz_bal where uid = u and cur = 'tok:puz'), 'coins', (select coins from fz_wallet where uid = u));
end $$;

--   중복 10개로 빈 칸 하나 채우기 (많이 겹친 조각부터 쓴다)
create or replace function public.fz_puz_fill(p_bi int, p_k text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); H jsonb; d int := 0; i int; best text; left_n int;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  if p_bi not between 0 and 2 or split_part(p_k, '-', 1) <> (p_bi + 1)::text then return '{"ok": false}'; end if;
  select have into H from fz_puzzle where uid = u for update; if H is null then return '{"ok": false}'; end if;
  if coalesce((H ->> p_k)::int, 0) > 0 then return '{"ok": false, "msg": "이미 있는 조각입니다"}'; end if;
  for i in 1 .. 9 loop d := d + greatest(0, coalesce((H ->> ((p_bi + 1) || '-' || i))::int, 0) - 1); end loop;
  if d < 10 then return '{"ok": false, "msg": "중복 조각이 모자랍니다"}'; end if;
  for left_n in 1 .. 10 loop
    best := null;
    for i in 1 .. 9 loop
      if coalesce((H ->> ((p_bi + 1) || '-' || i))::int, 0) > 1 and (best is null or (H ->> ((p_bi + 1) || '-' || i))::int > (H ->> best)::int) then best := (p_bi + 1) || '-' || i; end if;
    end loop;
    H := jsonb_set(H, array[best], to_jsonb((H ->> best)::int - 1));
  end loop;
  H := jsonb_set(H, array[p_k], '1');
  update fz_puzzle set have = H, updated_at = now() where uid = u;
  return jsonb_build_object('ok', true, 'have', H);
end $$;

--   완성 보상: p_b = '0' · '1' · '2' (일반 판: 비밀 조각 4-(번호+2) + 보상 팩) · 'sp' (스페셜 판: 보상 팩)
create or replace function public.fz_puz_claim(p_b text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); P fz_puzzle; bi int; i int; done boolean := true;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  select * into P from fz_puzzle where uid = u for update; if P.uid is null then return '{"ok": false}'; end if;
  if coalesce((P.rew ->> p_b)::int, 0) > 0 then return '{"ok": false, "msg": "이미 받은 보상입니다"}'; end if;
  if p_b = 'sp' then
    for i in 1 .. 4 loop if coalesce((P.have ->> ('4-' || i))::int, 0) = 0 then done := false; end if; end loop;
    if not done then return '{"ok": false, "msg": "아직 완성하지 않았습니다"}'; end if;
    update fz_puzzle set rew = jsonb_set(rew, '{sp}', '1'), updated_at = now() where uid = u;
    return jsonb_build_object('ok', true, 'pack', 'rs-up', 'n', 2);
  end if;
  bi := p_b::int; if bi not between 0 and 2 then return '{"ok": false}'; end if;
  for i in 1 .. 9 loop if coalesce((P.have ->> ((bi + 1) || '-' || i))::int, 0) = 0 then done := false; end if; end loop;
  if not done then return '{"ok": false, "msg": "아직 완성하지 않았습니다"}'; end if;
  update fz_puzzle set rew = jsonb_set(rew, array[p_b], '1'), have = jsonb_set(have, array['4-' || (bi + 2)], '1'), updated_at = now() where uid = u;
  return jsonb_build_object('ok', true, 'pack', (array['rookie', 'role:TOP', 'role:MID'])[bi + 1], 'n', (array[10, 1, 1])[bi + 1]);
end $$;

-- 처음 한 번: 세이브의 퍼즐 조각 · 받은 보상을 옮긴다
create or replace function public.fz_puz_init(p_have jsonb, p_rew jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null or exists (select 1 from fz_puzzle where uid = u) then return; end if;
  insert into fz_puzzle (uid, have, rew) values (u, coalesce(p_have, '{}'::jsonb), coalesce(p_rew, '{}'::jsonb)) on conflict do nothing;
end $$;

do $$ declare f text; begin
  foreach f in array array['fz_state()', 'fz_bal_init(int, jsonb)', 'fz_prot(text, int, text)', 'fz_ev_claim(text, text, int)', 'fz_ev_buy(text, text)', 'fz_ev_trade(text, int, text)',
    'fz_ev_settle(text)', 'fz_puz_buy(int)', 'fz_puz_pull(int)', 'fz_puz_fill(int, text)', 'fz_puz_claim(text)', 'fz_puz_init(jsonb, jsonb)', 'fz_coin(text, bigint, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;


-- ============================================================================
-- 20261223000001_fz_seed.sql
-- ============================================================================
-- 자동 생성: node tools/fz-seed.js (직접 고치지 말 것 — 데이터를 바꾸면 다시 만들어 Supabase에 다시 실행)
-- 판타지 서버 검증 기준: 카드 목록 648장 · 대회 30개 · 경기 자리 863개 · 팩 34종
create table if not exists public.fz_pool (id text not null, kind text not null, ovr int not null, dev int not null default 0, primary key (id, kind));
alter table public.fz_pool add column if not exists role text not null default '';
alter table public.fz_pool add column if not exists league text not null default '';
alter table public.fz_pool add column if not exists cl int not null default 0;
alter table public.fz_pool add column if not exists st jsonb;
create table if not exists public.fz_pack_spec (id text primary key, spec jsonb not null);
create table if not exists public.fz_const (k text primary key, v jsonb not null);
create table if not exists public.fz_tmpl_ev (base text primary key, league text not null, kind text not null, prize_kind text not null, champ text not null default '');
create table if not exists public.fz_tmpl_slot (n int primary key, base text not null, league text not null, dropped int not null default 0);
create table if not exists public.fz_prize_tbl (kind text not null, i int not null, coins int not null, prot int not null, primary key (kind, i));
create table if not exists public.fz_pack_n (id text primary key, n int not null, bulk text not null default '');
create table if not exists public.fz_tmpl_league (league text primary key, teams int not null);
alter table public.fz_pool enable row level security; alter table public.fz_tmpl_ev enable row level security; alter table public.fz_tmpl_slot enable row level security;
alter table public.fz_prize_tbl enable row level security; alter table public.fz_pack_n enable row level security; alter table public.fz_tmpl_league enable row level security; alter table public.fz_pack_spec enable row level security; alter table public.fz_const enable row level security;
revoke all on public.fz_pool, public.fz_tmpl_ev, public.fz_tmpl_slot, public.fz_prize_tbl, public.fz_pack_n, public.fz_tmpl_league, public.fz_pack_spec, public.fz_const from anon, authenticated;
insert into public.fz_pool (id, kind, ovr, dev, role, league, cl, st) values
  ('clear-song-hyeon-min', 'live', 83, 0, 'TOP', 'LCK', 0, null),
  ('raptor-jeon-eo-jin', 'live', 85, 0, 'JGL', 'LCK', 0, null),
  ('vicla', 'live', 83, 0, 'MID', 'LCK', 0, null),
  ('taeyoon-kim-tae-yoon', 'live', 83, 0, 'BOT', 'LCK', 0, null),
  ('kellin', 'live', 86, 0, 'SUP', 'LCK', 0, null),
  ('grizzly', 'live', 73, 0, 'JGL', 'LCK', 1, null),
  ('kangin', 'live', 70, 0, 'TOP', 'LCK', 1, null),
  ('luon', 'live', 70, 0, 'SUP', 'LCK', 1, null),
  ('mg-lee-ji-hoon', 'live', 72, 0, 'MID', 'LCK', 1, null),
  ('slayer-kim-jin-young', 'live', 70, 0, 'BOT', 'LCK', 1, null),
  ('dudu-lee-dong-ju', 'live', 86, 0, 'TOP', 'LCK', 0, null),
  ('sharvel', 'live', 87, 0, 'JGL', 'LCK', 0, null),
  ('clozer', 'live', 80, 0, 'MID', 'LCK', 0, null),
  ('deokdam', 'live', 81, 0, 'BOT', 'LCK', 0, null),
  ('peter-jeong-yoon-su', 'live', 80, 0, 'SUP', 'LCK', 0, null),
  ('ddoiv', 'live', 70, 0, 'JGL', 'LCK', 1, null),
  ('enosh', 'live', 71, 0, 'BOT', 'LCK', 1, null),
  ('flip-kim-sang-wook', 'live', 72, 0, 'MID', 'LCK', 1, null),
  ('lancer', 'live', 69, 0, 'TOP', 'LCK', 1, null),
  ('quantum-son-jeong-hwan', 'live', 71, 0, 'SUP', 'LCK', 1, null),
  ('siwoo', 'live', 91, 0, 'TOP', 'LCK', 0, null),
  ('lucid-choi-yong-hyeok', 'live', 88, 0, 'JGL', 'LCK', 0, null),
  ('showmaker', 'live', 95, 0, 'MID', 'LCK', 0, null),
  ('smash-shin-geum-jae', 'live', 93, 0, 'BOT', 'LCK', 0, null),
  ('career', 'live', 93, 0, 'SUP', 'LCK', 0, null),
  ('garden-seol-jeong-won', 'live', 72, 0, 'MID', 'LCK', 1, null),
  ('jaehyuk', 'live', 70, 0, 'TOP', 'LCK', 1, null),
  ('loopy', 'live', 71, 0, 'SUP', 'LCK', 1, null),
  ('solid-nam-hyeon-seo', 'live', 68, 0, 'JGL', 'LCK', 1, null),
  ('wayne-hwang-seo-hyeon', 'live', 71, 0, 'BOT', 'LCK', 1, null),
  ('kiin', 'live', 99, 0, 'TOP', 'LCK', 0, null),
  ('canyon', 'live', 99, 0, 'JGL', 'LCK', 0, null),
  ('chovy', 'live', 99, 0, 'MID', 'LCK', 0, null),
  ('ruler', 'live', 98, 0, 'BOT', 'LCK', 0, null),
  ('duro', 'live', 95, 0, 'SUP', 'LCK', 0, null),
  ('courage-jeon-hyun-min', 'live', 67, 0, 'JGL', 'LCK', 1, null),
  ('kemish', 'live', 70, 0, 'MID', 'LCK', 1, null),
  ('lumos', 'live', 64, 0, 'SUP', 'LCK', 1, null),
  ('mudai', 'live', 66, 0, 'BOT', 'LCK', 1, null),
  ('ripple', 'live', 71, 0, 'TOP', 'LCK', 1, null),
  ('casting', 'live', 84, 0, 'TOP', 'LCK', 0, null),
  ('gideon', 'live', 81, 0, 'JGL', 'LCK', 0, null),
  ('roamer', 'live', 81, 0, 'MID', 'LCK', 0, null),
  ('teddy', 'live', 85, 0, 'BOT', 'LCK', 0, null),
  ('namgung', 'live', 82, 0, 'SUP', 'LCK', 0, null),
  ('ddahyuk', 'live', 69, 0, 'TOP', 'LCK', 1, null),
  ('dinai', 'live', 70, 0, 'JGL', 'LCK', 1, null),
  ('oddeye', 'live', 76, 0, 'BOT', 'LCK', 1, null),
  ('planb', 'live', 71, 0, 'SUP', 'LCK', 1, null),
  ('tempester', 'live', 70, 0, 'MID', 'LCK', 1, null),
  ('zeus', 'live', 98, 0, 'TOP', 'LCK', 0, null),
  ('kanavi', 'live', 91, 0, 'JGL', 'LCK', 0, null),
  ('zeka-kim-geon-woo', 'live', 95, 0, 'MID', 'LCK', 0, null),
  ('gumayusi', 'live', 96, 0, 'BOT', 'LCK', 0, null),
  ('delight', 'live', 95, 0, 'SUP', 'LCK', 0, null),
  ('bluffing', 'live', 71, 0, 'SUP', 'LCK', 0, null),
  ('cracker-lee-jeong-wook', 'live', 70, 0, 'MID', 'LCK', 1, null),
  ('jackal-lee-su-min', 'live', 72, 0, 'JGL', 'LCK', 1, null),
  ('panther-park-ji-ho', 'live', 73, 0, 'TOP', 'LCK', 1, null),
  ('pyeonsik', 'live', 71, 0, 'BOT', 'LCK', 1, null),
  ('valiant-han-kang-hyun', 'live', 67, 0, 'MID', 'LCK', 1, null),
  ('frog-lee-min-hoi', 'live', 80, 0, 'TOP', 'LCK', 0, null),
  ('willer', 'live', 84, 0, 'JGL', 'LCK', 0, null),
  ('ucal', 'live', 84, 0, 'MID', 'LCK', 0, null),
  ('aiming', 'live', 88, 0, 'BOT', 'LCK', 0, null),
  ('andil', 'live', 78, 0, 'SUP', 'LCK', 0, null),
  ('lazyfeel', 'live', 71, 0, 'BOT', 'LCK', 0, null),
  ('minous', 'live', 71, 0, 'SUP', 'LCK', 0, null),
  ('akaje', 'live', 69, 0, 'MID', 'LCK', 1, null),
  ('rich-lee-jae-won', 'live', 69, 0, 'TOP', 'LCK', 1, null),
  ('winner-woo-joo-sung', 'live', 72, 0, 'JGL', 'LCK', 1, null),
  ('perfect-lee-seung-min', 'live', 93, 0, 'TOP', 'LCK', 0, null),
  ('cuzz', 'live', 89, 0, 'JGL', 'LCK', 0, null),
  ('bdd', 'live', 93, 0, 'MID', 'LCK', 0, null),
  ('fenrir-park-kang-jun', 'live', 73, 0, 'BOT', 'LCK', 0, null),
  ('effort', 'live', 83, 0, 'SUP', 'LCK', 0, null),
  ('jiwoo', 'live', 69, 0, 'BOT', 'LCK', 0, null),
  ('ghost-jang-yong-jun', 'live', 67, 0, 'BOT', 'LCK', 1, null),
  ('hwichan', 'live', 75, 0, 'MID', 'LCK', 1, null),
  ('pollu', 'live', 70, 0, 'SUP', 'LCK', 1, null),
  ('sero', 'live', 68, 0, 'TOP', 'LCK', 1, null),
  ('sylvie', 'live', 71, 0, 'JGL', 'LCK', 1, null),
  ('kingen', 'live', 83, 0, 'TOP', 'LCK', 0, null),
  ('sponge', 'live', 78, 0, 'JGL', 'LCK', 0, null),
  ('scout', 'live', 86, 0, 'MID', 'LCK', 0, null),
  ('diable', 'live', 85, 0, 'BOT', 'LCK', 0, null),
  ('lehends', 'live', 75, 0, 'SUP', 'LCK', 0, null),
  ('calix-syun-hyun-bin', 'live', 78, 0, 'MID', 'LCK', 0, null),
  ('janus-eom-ye-jun', 'live', 73, 0, 'TOP', 'LCK', 1, null),
  ('lucy-hyun-soo-hoon', 'live', 72, 0, 'BOT', 'LCK', 1, null),
  ('mihawk', 'live', 70, 0, 'JGL', 'LCK', 1, null),
  ('pleata', 'live', 74, 0, 'SUP', 'LCK', 1, null),
  ('setab', 'live', 70, 0, 'MID', 'LCK', 1, null),
  ('doran-choi-hyeon-jun', 'live', 83, 0, 'TOP', 'LCK', 0, null),
  ('oner', 'live', 94, 0, 'JGL', 'LCK', 0, null),
  ('faker', 'live', 96, 0, 'MID', 'LCK', 0, null),
  ('peyz', 'live', 99, 0, 'BOT', 'LCK', 0, null),
  ('keria', 'live', 99, 0, 'SUP', 'LCK', 0, null),
  ('painter', 'live', 72, 0, 'JGL', 'LCK', 0, null),
  ('carim', 'live', 75, 0, 'JGL', 'LCK', 1, null),
  ('cloud-moon-hyeon-ho', 'live', 80, 0, 'SUP', 'LCK', 1, null),
  ('cypher', 'live', 70, 0, 'BOT', 'LCK', 1, null),
  ('eclipse-kim-min-jun', 'live', 75, 0, 'BOT', 'LCK', 1, null),
  ('guardian-seong-tae-hyo', 'live', 75, 0, 'TOP', 'LCK', 1, null),
  ('guti-moon-jeong-hwan', 'live', 74, 0, 'MID', 'LCK', 1, null),
  ('haetae', 'live', 78, 0, 'TOP', 'LCK', 1, null),
  ('breathe', 'live', 85, 0, 'TOP', 'LPL', 0, null),
  ('tarzan-lee-seung-yong', 'live', 92, 0, 'JGL', 'LPL', 0, null),
  ('shanks', 'live', 91, 0, 'MID', 'LPL', 0, null),
  ('hope-wang-jie', 'live', 92, 0, 'BOT', 'LPL', 0, null),
  ('kael-kim-jin-hong', 'live', 94, 0, 'SUP', 'LPL', 0, null),
  ('coward', 'live', 67, 0, 'JGL', 'LPL', 1, null),
  ('hran', 'live', 67, 0, 'BOT', 'LPL', 1, null),
  ('jiahao-li-jia-hao', 'live', 67, 0, 'BOT', 'LPL', 1, null),
  ('lime-zhang-xing-che', 'live', 67, 0, 'MID', 'LPL', 1, null),
  ('luxury', 'live', 67, 0, 'SUP', 'LPL', 1, null),
  ('yuanyue', 'live', 67, 0, 'TOP', 'LPL', 1, null),
  ('bin-chen-ze-bin', 'live', 93, 0, 'TOP', 'LPL', 0, null),
  ('xun', 'live', 92, 0, 'JGL', 'LPL', 0, null),
  ('knight-zhuo-ding', 'live', 98, 0, 'MID', 'LPL', 0, null),
  ('viper-park-do-hyeon', 'live', 99, 0, 'BOT', 'LPL', 0, null),
  ('on', 'live', 98, 0, 'SUP', 'LPL', 0, null),
  ('flandre', 'live', 88, 0, 'TOP', 'LPL', 0, null),
  ('wenbo-yang-wen-bo', 'live', 72, 0, 'TOP', 'LPL', 0, null),
  ('chesterbb', 'live', 70, 0, 'BOT', 'LPL', 1, null),
  ('liangchen', 'live', 70, 0, 'TOP', 'LPL', 1, null),
  ('luoyiyu', 'live', 68, 0, 'JGL', 'LPL', 1, null),
  ('sanling', 'live', 66, 0, 'MID', 'LPL', 1, null),
  ('thehank', 'live', 67, 0, 'SUP', 'LPL', 1, null),
  ('zdz', 'live', 82, 0, 'TOP', 'LPL', 0, null),
  ('jiejie', 'live', 84, 0, 'JGL', 'LPL', 0, null),
  ('bulldog-lee-tae-young', 'live', 79, 0, 'MID', 'LPL', 0, null),
  ('leave', 'live', 86, 0, 'BOT', 'LPL', 0, null),
  ('parukia', 'live', 78, 0, 'SUP', 'LPL', 0, null),
  ('sinian', 'live', 68, 0, 'MID', 'LPL', 0, null),
  ('13day', 'live', 69, 0, 'JGL', 'LPL', 1, null),
  ('hui-xu-da', 'live', 68, 0, 'TOP', 'LPL', 1, null),
  ('jerry-zhou-ke-xue', 'live', 74, 0, 'SUP', 'LPL', 1, null),
  ('linn', 'live', 70, 0, 'BOT', 'LPL', 1, null),
  ('theshy', 'live', 83, 0, 'TOP', 'LPL', 0, null),
  ('wei-yan-yang-wei', 'live', 83, 0, 'JGL', 'LPL', 0, null),
  ('rookie', 'live', 87, 0, 'MID', 'LPL', 0, null),
  ('jiaqi', 'live', 83, 0, 'BOT', 'LPL', 0, null),
  ('meiko', 'live', 86, 0, 'SUP', 'LPL', 0, null),
  ('assum', 'live', 81, 0, 'BOT', 'LPL', 0, null),
  ('xiaoxu', 'live', 84, 0, 'TOP', 'LPL', 0, null),
  ('junjia', 'live', 87, 0, 'JGL', 'LPL', 0, null),
  ('hongq', 'live', 89, 0, 'MID', 'LPL', 0, null),
  ('gala', 'live', 86, 0, 'BOT', 'LPL', 0, null),
  ('vampire', 'live', 86, 0, 'SUP', 'LPL', 0, null),
  ('xiaofang', 'live', 78, 0, 'JGL', 'LPL', 0, null),
  ('burdol', 'live', 86, 0, 'TOP', 'LPL', 0, null),
  ('heng', 'live', 82, 0, 'JGL', 'LPL', 0, null),
  ('tangyuan', 'live', 81, 0, 'MID', 'LPL', 0, null),
  ('shaoye', 'live', 76, 0, 'BOT', 'LPL', 0, null),
  ('crisp', 'live', 83, 0, 'SUP', 'LPL', 0, null),
  ('cc-yan-cheng-chao', 'live', 65, 0, 'JGL', 'LPL', 1, null),
  ('fishone', 'live', 65, 0, 'BOT', 'LPL', 1, null),
  ('guts-yan-feng-ying', 'live', 61, 0, 'TOP', 'LPL', 1, null),
  ('mires-dong-ming-xiang', 'live', 67, 0, 'BOT', 'LPL', 1, null),
  ('today', 'live', 61, 0, 'SUP', 'LPL', 1, null),
  ('xiaopaike', 'live', 63, 0, 'MID', 'LPL', 1, null),
  ('yishen', 'live', 62, 0, 'TOP', 'LPL', 1, null),
  ('sheer', 'live', 82, 0, 'TOP', 'LPL', 0, null),
  ('weiwei', 'live', 79, 0, 'JGL', 'LPL', 0, null),
  ('nia-zou-guang-lu', 'live', 86, 0, 'MID', 'LPL', 0, null),
  ('1xn', 'live', 82, 0, 'BOT', 'LPL', 0, null),
  ('missing', 'live', 82, 0, 'SUP', 'LPL', 0, null),
  ('ycx', 'live', 82, 0, 'SUP', 'LPL', 0, null),
  ('5t5', 'live', 67, 0, 'JGL', 'LPL', 1, null),
  ('cyku', 'live', 67, 0, 'MID', 'LPL', 1, null),
  ('ovo', 'live', 67, 0, 'SUP', 'LPL', 1, null),
  ('xinsheng', 'live', 67, 0, 'TOP', 'LPL', 1, null),
  ('hoya', 'live', 83, 0, 'TOP', 'LPL', 0, null),
  ('guwon', 'live', 80, 0, 'JGL', 'LPL', 0, null),
  ('care', 'live', 79, 0, 'MID', 'LPL', 0, null),
  ('photic', 'live', 84, 0, 'BOT', 'LPL', 0, null),
  ('fengyue', 'live', 82, 0, 'SUP', 'LPL', 0, null),
  ('cube-dai-yi', 'live', 79, 0, 'TOP', 'LPL', 0, null),
  ('monki', 'live', 87, 0, 'JGL', 'LPL', 0, null),
  ('karis', 'live', 81, 0, 'MID', 'LPL', 0, null),
  ('about', 'live', 83, 0, 'BOT', 'LPL', 0, null),
  ('erha', 'live', 82, 0, 'SUP', 'LPL', 0, null),
  ('beluga', 'live', 71, 0, 'TOP', 'LPL', 1, null),
  ('relax-zhuang-yu-kai', 'live', 68, 0, 'BOT', 'LPL', 1, null),
  ('teng', 'live', 69, 0, 'SUP', 'LPL', 1, null),
  ('yanxiang', 'live', 69, 0, 'JGL', 'LPL', 1, null),
  ('keshi-li-qing-hua', 'live', 79, 0, 'TOP', 'LPL', 0, null),
  ('junhao', 'live', 83, 0, 'JGL', 'LPL', 0, null),
  ('heru', 'live', 83, 0, 'MID', 'LPL', 0, null),
  ('ahn', 'live', 77, 0, 'BOT', 'LPL', 0, null),
  ('feather', 'live', 77, 0, 'SUP', 'LPL', 0, null),
  ('jiux', 'live', 66, 0, 'TOP', 'LPL', 1, null),
  ('keb', 'live', 67, 0, 'SUP', 'LPL', 1, null),
  ('putaogou', 'live', 67, 0, 'JGL', 'LPL', 1, null),
  ('ryan3', 'live', 67, 0, 'BOT', 'LPL', 1, null),
  ('zuian', 'live', 88, 0, 'TOP', 'LPL', 0, null),
  ('tian', 'live', 84, 0, 'JGL', 'LPL', 0, null),
  ('creme', 'live', 88, 0, 'MID', 'LPL', 0, null),
  ('jackeylove', 'live', 85, 0, 'BOT', 'LPL', 0, null),
  ('zhuo', 'live', 84, 0, 'SUP', 'LPL', 0, null),
  ('bolt-ding-hong', 'live', 64, 0, 'BOT', 'LPL', 1, null),
  ('hanghang', 'live', 65, 0, 'SUP', 'LPL', 1, null),
  ('pool', 'live', 69, 0, 'TOP', 'LPL', 1, null),
  ('sywjj', 'live', 64, 0, 'MID', 'LPL', 1, null),
  ('xby', 'live', 66, 0, 'JGL', 'LPL', 1, null),
  ('zika', 'live', 83, 0, 'TOP', 'LPL', 0, null),
  ('xiaohao', 'live', 88, 0, 'JGL', 'LPL', 0, null),
  ('xiaohu', 'live', 81, 0, 'MID', 'LPL', 0, null),
  ('elk', 'live', 89, 0, 'BOT', 'LPL', 0, null),
  ('jwei', 'live', 81, 0, 'SUP', 'LPL', 0, null),
  ('moham', 'live', 78, 0, 'SUP', 'LPL', 0, null),
  ('0909', 'live', 70, 0, 'MID', 'LPL', 1, null),
  ('later', 'live', 67, 0, 'BOT', 'LPL', 1, null),
  ('wen-liao-wen-wei', 'live', 67, 0, 'TOP', 'LPL', 1, null),
  ('xiaoshen', 'live', 67, 0, 'JGL', 'LPL', 1, null),
  ('ziye', 'live', 67, 0, 'SUP', 'LPL', 1, null),
  ('soboro', 'live', 77, 0, 'TOP', 'LEC', 0, null),
  ('razork', 'live', 76, 0, 'JGL', 'LEC', 0, null),
  ('vladi', 'live', 79, 0, 'MID', 'LEC', 0, null),
  ('upset', 'live', 81, 0, 'BOT', 'LEC', 0, null),
  ('lospa', 'live', 79, 0, 'SUP', 'LEC', 0, null),
  ('brokenblade', 'live', 83, 0, 'TOP', 'LEC', 0, null),
  ('skewmond', 'live', 86, 0, 'JGL', 'LEC', 0, null),
  ('caps', 'live', 83, 0, 'MID', 'LEC', 0, null),
  ('hans-sama', 'live', 82, 0, 'BOT', 'LEC', 0, null),
  ('labrov', 'live', 81, 0, 'SUP', 'LEC', 0, null),
  ('markoon', 'live', 62, 0, 'JGL', 'LEC', 1, null),
  ('rin-khalil-sahraoui', 'live', 62, 0, 'BOT', 'LEC', 1, null),
  ('shelfmade', 'live', 62, 0, 'TOP', 'LEC', 1, null),
  ('toasty', 'live', 62, 0, 'MID', 'LEC', 1, null),
  ('tockimo', 'live', 62, 0, 'SUP', 'LEC', 1, null),
  ('oscarinin', 'live', 76, 0, 'TOP', 'LEC', 0, null),
  ('isma', 'live', 77, 0, 'JGL', 'LEC', 0, null),
  ('jackies', 'live', 77, 0, 'MID', 'LEC', 0, null),
  ('flakked', 'live', 74, 0, 'BOT', 'LEC', 0, null),
  ('jun-yoon-se-jun', 'live', 78, 0, 'SUP', 'LEC', 0, null),
  ('attila', 'live', 60, 0, 'SUP', 'LEC', 1, null),
  ('dyenn', 'live', 60, 0, 'MID', 'LEC', 1, null),
  ('rayito', 'live', 60, 0, 'BOT', 'LEC', 1, null),
  ('th3antonio', 'live', 60, 0, 'TOP', 'LEC', 1, null),
  ('time-tiago-almeida', 'live', 60, 0, 'JGL', 'LEC', 1, null),
  ('canna', 'live', 85, 0, 'TOP', 'LEC', 0, null),
  ('yike', 'live', 82, 0, 'JGL', 'LEC', 0, null),
  ('kyeahoo', 'live', 83, 0, 'MID', 'LEC', 0, null),
  ('caliste', 'live', 86, 0, 'BOT', 'LEC', 0, null),
  ('busio', 'live', 85, 0, 'SUP', 'LEC', 0, null),
  ('kamiloo', 'live', 64, 0, 'MID', 'LEC', 1, null),
  ('looki', 'live', 71, 0, 'BOT', 'LEC', 1, null),
  ('prime-olivier-payet', 'live', 64, 0, 'SUP', 'LEC', 1, null),
  ('tao-xu-hongtao-alessandro', 'live', 63, 0, 'TOP', 'LEC', 1, null),
  ('yukino', 'live', 65, 0, 'JGL', 'LEC', 1, null),
  ('myrwn', 'live', 78, 0, 'TOP', 'LEC', 0, null),
  ('elyoya', 'live', 84, 0, 'JGL', 'LEC', 0, null),
  ('jojopyun', 'live', 81, 0, 'MID', 'LEC', 0, null),
  ('supa', 'live', 80, 0, 'BOT', 'LEC', 0, null),
  ('alvaro-a-lvaro-ferna-ndez', 'live', 81, 0, 'SUP', 'LEC', 0, null),
  ('13', 'live', 65, 0, 'BOT', 'LEC', 1, null),
  ('fresskowy', 'live', 66, 0, 'MID', 'LEC', 1, null),
  ('myrtus', 'live', 64, 0, 'SUP', 'LEC', 1, null),
  ('nightslayer', 'live', 66, 0, 'TOP', 'LEC', 1, null),
  ('xns', 'live', 66, 0, 'JGL', 'LEC', 1, null),
  ('maynter', 'live', 78, 0, 'TOP', 'LEC', 0, null),
  ('rhilech', 'live', 80, 0, 'JGL', 'LEC', 0, null),
  ('poby', 'live', 78, 0, 'MID', 'LEC', 0, null),
  ('samd', 'live', 76, 0, 'BOT', 'LEC', 0, null),
  ('parus', 'live', 78, 0, 'SUP', 'LEC', 0, null),
  ('rooster', 'live', 78, 0, 'TOP', 'LEC', 0, null),
  ('sheo', 'live', 73, 0, 'JGL', 'LEC', 0, null),
  ('nuc', 'live', 76, 0, 'MID', 'LEC', 0, null),
  ('paduck', 'live', 77, 0, 'BOT', 'LEC', 0, null),
  ('stend', 'live', 75, 0, 'SUP', 'LEC', 0, null),
  ('wunder', 'live', 74, 0, 'TOP', 'LEC', 0, null),
  ('skeanz', 'live', 72, 0, 'JGL', 'LEC', 0, null),
  ('slowq', 'live', 80, 0, 'MID', 'LEC', 0, null),
  ('jopa', 'live', 77, 0, 'BOT', 'LEC', 0, null),
  ('mikyx', 'live', 74, 0, 'SUP', 'LEC', 0, null),
  ('tracyn', 'live', 80, 0, 'TOP', 'LEC', 0, null),
  ('daglas', 'live', 80, 0, 'JGL', 'LEC', 0, null),
  ('serin', 'live', 74, 0, 'MID', 'LEC', 0, null),
  ('hype-byeon-jeong-hyeon', 'live', 76, 0, 'BOT', 'LEC', 0, null),
  ('way-han-gil', 'live', 75, 0, 'SUP', 'LEC', 0, null),
  ('batuuu', 'live', 67, 0, 'SUP', 'LEC', 1, null),
  ('lure-shin-jae-yoon', 'live', 70, 0, 'BOT', 'LEC', 1, null),
  ('lurox', 'live', 63, 0, 'JGL', 'LEC', 1, null),
  ('mercy9', 'live', 67, 0, 'MID', 'LEC', 1, null),
  ('papiteero', 'live', 65, 0, 'TOP', 'LEC', 1, null),
  ('naak-nako', 'live', 79, 0, 'TOP', 'LEC', 0, null),
  ('lyncas', 'live', 75, 0, 'JGL', 'LEC', 0, null),
  ('fiesta-an-hyeon-seo', 'live', 76, 0, 'MID', 'LEC', 0, null),
  ('carzzy', 'live', 78, 0, 'BOT', 'LEC', 0, null),
  ('fleshy', 'live', 80, 0, 'SUP', 'LEC', 0, null),
  ('czajek', 'live', 60, 0, 'MID', 'LEC', 1, null),
  ('dawciu', 'live', 60, 0, 'JGL', 'LEC', 1, null),
  ('dekap', 'live', 60, 0, 'SUP', 'LEC', 1, null),
  ('potent', 'live', 60, 0, 'TOP', 'LEC', 1, null),
  ('yakkey', 'live', 60, 0, 'BOT', 'LEC', 1, null),
  ('thanatos-park-seung-gyu', 'live', 75, 0, 'TOP', 'LCS', 0, null),
  ('blaber', 'live', 82, 0, 'JGL', 'LCS', 0, null),
  ('loki-lee-sang-min', 'live', 77, 0, 'MID', 'LCS', 0, null),
  ('tactical', 'live', 81, 0, 'BOT', 'LCS', 0, null),
  ('vulcan-philippe-laflamme', 'live', 81, 0, 'SUP', 'LCS', 0, null),
  ('denathor', 'live', 76, 0, 'TOP', 'LCS', 0, null),
  ('dardoch', 'live', 76, 0, 'JGL', 'LCS', 0, null),
  ('palafox', 'live', 68, 0, 'MID', 'LCS', 0, null),
  ('fbi', 'live', 74, 0, 'BOT', 'LCS', 0, null),
  ('ignar', 'live', 73, 0, 'SUP', 'LCS', 0, null),
  ('exyu', 'live', 71, 0, 'JGL', 'LCS', 0, null),
  ('srtty', 'live', 71, 0, 'TOP', 'LCS', 0, null),
  ('kryra', 'live', 73, 0, 'JGL', 'LCS', 0, null),
  ('callme', 'live', 75, 0, 'MID', 'LCS', 0, null),
  ('sajed', 'live', 73, 0, 'BOT', 'LCS', 0, null),
  ('lyonz', 'live', 71, 0, 'SUP', 'LCS', 0, null),
  ('gakgos', 'live', 79, 0, 'TOP', 'LCS', 0, null),
  ('gryffinn', 'live', 80, 0, 'JGL', 'LCS', 0, null),
  ('quad', 'live', 85, 0, 'MID', 'LCS', 0, null),
  ('massu', 'live', 78, 0, 'BOT', 'LCS', 0, null),
  ('cryogen', 'live', 78, 0, 'SUP', 'LCS', 0, null),
  ('dhokla', 'live', 80, 0, 'TOP', 'LCS', 0, null),
  ('inspired', 'live', 90, 0, 'JGL', 'LCS', 0, null),
  ('saint-kang-sung-in', 'live', 86, 0, 'MID', 'LCS', 0, null),
  ('berserker-kim-min-cheol', 'live', 85, 0, 'BOT', 'LCS', 0, null),
  ('isles', 'live', 82, 0, 'SUP', 'LCS', 0, null),
  ('armao', 'live', 76, 0, 'JGL', 'LCS', 0, null),
  ('kase', 'live', 57, 0, 'JGL', 'LCS', 1, null),
  ('nanini', 'live', 57, 0, 'BOT', 'LCS', 1, null),
  ('starhide', 'live', 57, 0, 'SUP', 'LCS', 1, null),
  ('sweeho', 'live', 57, 0, 'MID', 'LCS', 1, null),
  ('winder', 'live', 57, 0, 'TOP', 'LCS', 1, null),
  ('zhayend', 'live', 57, 0, 'TOP', 'LCS', 1, null),
  ('impact', 'live', 73, 0, 'TOP', 'LCS', 0, null),
  ('hambak', 'live', 77, 0, 'JGL', 'LCS', 0, null),
  ('darkwings', 'live', 77, 0, 'MID', 'LCS', 0, null),
  ('rahel', 'live', 77, 0, 'BOT', 'LCS', 0, null),
  ('huhi', 'live', 78, 0, 'SUP', 'LCS', 0, null),
  ('fudge', 'live', 74, 0, 'TOP', 'LCS', 0, null),
  ('contractz', 'live', 73, 0, 'JGL', 'LCS', 0, null),
  ('zinie', 'live', 76, 0, 'MID', 'LCS', 0, null),
  ('bvoy', 'live', 72, 0, 'BOT', 'LCS', 0, null),
  ('zeyzal', 'live', 76, 0, 'SUP', 'LCS', 0, null),
  ('morgan', 'live', 79, 0, 'TOP', 'LCS', 0, null),
  ('josedeodo', 'live', 83, 0, 'JGL', 'LCS', 0, null),
  ('quid', 'live', 83, 0, 'MID', 'LCS', 0, null),
  ('yeon-sean-sung', 'live', 80, 0, 'BOT', 'LCS', 0, null),
  ('corejj', 'live', 81, 0, 'SUP', 'LCS', 0, null),
  ('hery', 'live', 77, 0, 'TOP', 'LPL', 0, null),
  ('juhan', 'live', 77, 0, 'JGL', 'LPL', 0, null),
  ('haichao', 'live', 77, 0, 'MID', 'LPL', 0, null),
  ('starry', 'live', 77, 0, 'BOT', 'LPL', 0, null),
  ('re0', 'live', 77, 0, 'JGL', 'LPL', 0, null),
  ('sasi-yan-rui', 'live', 77, 0, 'TOP', 'LPL', 0, null),
  ('climber', 'live', 77, 0, 'JGL', 'LPL', 0, null),
  ('saber-song-dai-lin', 'live', 77, 0, 'MID', 'LPL', 0, null),
  ('hena', 'live', 77, 0, 'BOT', 'LPL', 0, null),
  ('xiaoxia', 'live', 77, 0, 'SUP', 'LPL', 0, null),
  ('rs27-haetae', 'rs', 94, 0, 'TOP', 'LCK', 0, null),
  ('rs27-sharvel', 'rs', 94, 0, 'JGL', 'LCK', 0, null),
  ('rs27-calix-syun-hyun-bin', 'rs', 94, 0, 'MID', 'LCK', 0, null),
  ('rs27-jiaqi', 'rs', 94, 0, 'BOT', 'LPL', 0, null),
  ('rs27-cloud-moon-hyeon-ho', 'rs', 94, 0, 'SUP', 'LCK', 0, null),
  ('rs27-painter', 'rs', 89, 0, 'JGL', 'LCK', 0, null),
  ('rs27-eclipse-kim-min-jun', 'rs', 89, 0, 'BOT', 'LCK', 0, null),
  ('rs27-carim', 'rs', 88, 0, 'JGL', 'LCK', 0, null),
  ('rs27-panther-park-ji-ho', 'rs', 88, 0, 'TOP', 'LCK', 0, null),
  ('rs27-hwichan', 'rs', 87, 0, 'MID', 'LCK', 0, null),
  ('rs27-flip-kim-sang-wook', 'rs', 87, 0, 'MID', 'LCK', 0, null),
  ('rs27-bluffing', 'rs', 86, 0, 'SUP', 'LCK', 0, null),
  ('rs27-oddeye', 'rs', 86, 0, 'BOT', 'LCK', 0, null),
  ('rs27-janus-eom-ye-jun', 'rs', 86, 0, 'TOP', 'LCK', 0, null),
  ('rs27-mihawk', 'rs', 85, 0, 'JGL', 'LCK', 0, null),
  ('rs27-valiant-han-kang-hyun', 'rs', 85, 0, 'MID', 'LCK', 0, null),
  ('rs27-fenrir-park-kang-jun', 'rs', 85, 0, 'BOT', 'LCK', 0, null),
  ('rs27-garden-seol-jeong-won', 'rs', 84, 0, 'MID', 'LCK', 0, null),
  ('rs27-jackal-lee-su-min', 'rs', 84, 0, 'JGL', 'LCK', 0, null),
  ('rs27-cracker-lee-jeong-wook', 'rs', 83, 0, 'MID', 'LCK', 0, null),
  ('rs27-lucy-hyun-soo-hoon', 'rs', 82, 0, 'BOT', 'LCK', 0, null),
  ('rs27-lazyfeel', 'rs', 82, 0, 'BOT', 'LCK', 0, null),
  ('rs27-solid-nam-hyeon-seo', 'rs', 81, 0, 'JGL', 'LCK', 0, null),
  ('rs27-grizzly', 'rs', 80, 0, 'JGL', 'LCK', 0, null),
  ('icon-smeb', 'icon', 105, 0, 'TOP', 'LCK', 0, null),
  ('icon-cuvee', 'icon', 104, 0, 'TOP', 'LCK', 0, null),
  ('icon-khan', 'icon', 106, 0, 'TOP', 'LCK', 0, null),
  ('icon-bengi', 'icon', 106, 0, 'JGL', 'LCK', 0, null),
  ('icon-score', 'icon', 105, 0, 'JGL', 'LCK', 0, null),
  ('icon-peanut', 'icon', 107, 0, 'JGL', 'LCK', 0, null),
  ('icon-faker', 'icon', 119, 0, 'MID', 'LCK', 0, null),
  ('icon-kuro', 'icon', 105, 0, 'MID', 'LCK', 0, null),
  ('icon-pawn', 'icon', 107, 0, 'MID', 'LCK', 0, null),
  ('icon-bang', 'icon', 109, 0, 'BOT', 'LCK', 0, null),
  ('icon-pray', 'icon', 112, 0, 'BOT', 'LCK', 0, null),
  ('icon-deft', 'icon', 107, 0, 'BOT', 'LCK', 0, null),
  ('icon-wolf', 'icon', 107, 0, 'SUP', 'LCK', 0, null),
  ('icon-madlife', 'icon', 104, 0, 'SUP', 'LCK', 0, null),
  ('icon-gorilla', 'icon', 106, 0, 'SUP', 'LCK', 0, null),
  ('icon-mata', 'icon', 107, 0, 'SUP', 'LCK', 0, null),
  ('icon-beryl', 'icon', 107, 0, 'SUP', 'LCK', 0, null),
  ('icon-theshy', 'icon', 110, 0, 'TOP', 'LPL', 0, null),
  ('icon-369', 'icon', 104, 0, 'TOP', 'LPL', 0, null),
  ('icon-clearlove', 'icon', 106, 0, 'JGL', 'LPL', 0, null),
  ('icon-mlxg', 'icon', 104, 0, 'JGL', 'LPL', 0, null),
  ('icon-karsa', 'icon', 105, 0, 'JGL', 'LPL', 0, null),
  ('icon-rookie', 'icon', 106, 0, 'MID', 'LPL', 0, null),
  ('icon-doinb', 'icon', 106, 0, 'MID', 'LPL', 0, null),
  ('icon-scout', 'icon', 106, 0, 'MID', 'LPL', 0, null),
  ('icon-cool', 'icon', 104, 0, 'MID', 'LPL', 0, null),
  ('icon-uzi', 'icon', 113, 0, 'BOT', 'LPL', 0, null),
  ('icon-jackeylove', 'icon', 107, 0, 'BOT', 'LPL', 0, null),
  ('icon-ming', 'icon', 107, 0, 'SUP', 'LPL', 0, null),
  ('icon-meiko', 'icon', 108, 0, 'SUP', 'LPL', 0, null),
  ('icon-soaz', 'icon', 103, 0, 'TOP', 'LEC', 0, null),
  ('icon-odoamne', 'icon', 102, 0, 'TOP', 'LEC', 0, null),
  ('icon-wunder', 'icon', 103, 0, 'TOP', 'LEC', 0, null),
  ('icon-jankos', 'icon', 104, 0, 'JGL', 'LEC', 0, null),
  ('icon-diamondprox', 'icon', 100, 0, 'JGL', 'LEC', 0, null),
  ('icon-caps', 'icon', 106, 0, 'MID', 'LEC', 0, null),
  ('icon-xpeke', 'icon', 102, 0, 'MID', 'LEC', 0, null),
  ('icon-froggen', 'icon', 101, 0, 'MID', 'LEC', 0, null),
  ('icon-powerofevil', 'icon', 101, 0, 'MID', 'LEC', 0, null),
  ('icon-rekkles', 'icon', 103, 0, 'BOT', 'LEC', 0, null),
  ('icon-perkz', 'icon', 104, 0, 'BOT', 'LEC', 0, null),
  ('icon-upset', 'icon', 101, 0, 'BOT', 'LEC', 0, null),
  ('icon-yellowstar', 'icon', 102, 0, 'SUP', 'LEC', 0, null),
  ('icon-mikyx', 'icon', 104, 0, 'SUP', 'LEC', 0, null),
  ('icon-hylissang', 'icon', 103, 0, 'SUP', 'LEC', 0, null),
  ('icon-dyrus', 'icon', 100, 0, 'TOP', 'LCS', 0, null),
  ('icon-hauntzer', 'icon', 101, 0, 'TOP', 'LCS', 0, null),
  ('icon-licorice', 'icon', 101, 0, 'TOP', 'LCS', 0, null),
  ('icon-meteos', 'icon', 102, 0, 'JGL', 'LCS', 0, null),
  ('icon-svenskeren', 'icon', 102, 0, 'JGL', 'LCS', 0, null),
  ('icon-xmithie', 'icon', 102, 0, 'JGL', 'LCS', 0, null),
  ('icon-bjergsen', 'icon', 103, 0, 'MID', 'LCS', 0, null),
  ('icon-jensen', 'icon', 102, 0, 'MID', 'LCS', 0, null),
  ('icon-doublelift', 'icon', 103, 0, 'BOT', 'LCS', 0, null),
  ('icon-sneaky', 'icon', 103, 0, 'BOT', 'LCS', 0, null),
  ('icon-zven', 'icon', 103, 0, 'BOT', 'LCS', 0, null),
  ('icon-aphromoo', 'icon', 101, 0, 'SUP', 'LCS', 0, null),
  ('icon-xpecial', 'icon', 100, 0, 'SUP', 'LCS', 0, null),
  ('edo-park-jun-seok', 'staff', 84, 13, 'COACH', 'LCK', 0, '{"draft":17,"manage":16,"tactic":13,"develop":13}'),
  ('lira', 'staff', 71, 12, 'COACH', 'LCK', 0, '{"draft":12,"manage":10,"tactic":14,"develop":12}'),
  ('rather', 'staff', 82, 19, 'COACH', 'LCK', 0, '{"draft":14,"manage":13,"tactic":12,"develop":19}'),
  ('ggoong', 'staff', 77, 12, 'COACH', 'LCK', 0, '{"draft":12,"manage":13,"tactic":14,"develop":12}'),
  ('minit', 'staff', 76, 9, 'COACH', 'LCK', 0, '{"draft":17,"manage":11,"tactic":13,"develop":9}'),
  ('cvmax', 'staff', 98, 20, 'COACH', 'LCK', 0, '{"draft":17,"manage":20,"tactic":19,"develop":20}'),
  ('hachani', 'staff', 79, 12, 'COACH', 'LCK', 0, '{"draft":14,"manage":16,"tactic":13,"develop":12}'),
  ('poohmandu', 'staff', 74, 13, 'COACH', 'LCK', 0, '{"draft":13,"manage":10,"tactic":14,"develop":13}'),
  ('lyn', 'staff', 81, 12, 'COACH', 'LCK', 0, '{"draft":14,"manage":16,"tactic":16,"develop":12}'),
  ('nova-park-chan-ho', 'staff', 85, 16, 'COACH', 'LCK', 0, '{"draft":14,"manage":16,"tactic":15,"develop":16}'),
  ('ryu', 'staff', 97, 19, 'COACH', 'LCK', 0, '{"draft":19,"manage":18,"tactic":19,"develop":19}'),
  ('duke-lee-ho-seong', 'staff', 69, 12, 'COACH', 'LCK', 0, '{"draft":11,"manage":12,"tactic":11,"develop":12}'),
  ('ssong', 'staff', 76, 11, 'COACH', 'LCK', 0, '{"draft":11,"manage":16,"tactic":11,"develop":11}'),
  ('homme', 'staff', 83, 15, 'COACH', 'LCK', 0, '{"draft":16,"manage":12,"tactic":16,"develop":15}'),
  ('mowgli', 'staff', 88, 16, 'COACH', 'LCK', 0, '{"draft":14,"manage":19,"tactic":13,"develop":16}'),
  ('sin-yeon-hyeong-mo', 'staff', 79, 12, 'COACH', 'LCK', 0, '{"draft":19,"manage":12,"tactic":14,"develop":12}'),
  ('joker-cho-jae-eup', 'staff', 82, 16, 'COACH', 'LCK', 0, '{"draft":17,"manage":13,"tactic":11,"develop":16}'),
  ('naehyun', 'staff', 74, 8, 'COACH', 'LCK', 0, '{"draft":14,"manage":15,"tactic":14,"develop":8}'),
  ('saroo', 'staff', 74, 10, 'COACH', 'LCK', 0, '{"draft":15,"manage":14,"tactic":12,"develop":10}'),
  ('museong', 'staff', 78, 16, 'COACH', 'LCK', 0, '{"draft":14,"manage":10,"tactic":15,"develop":16}'),
  ('score', 'staff', 85, 17, 'COACH', 'LCK', 0, '{"draft":14,"manage":17,"tactic":14,"develop":17}'),
  ('sonstar', 'staff', 81, 13, 'COACH', 'LCK', 0, '{"draft":16,"manage":13,"tactic":16,"develop":13}'),
  ('chelly-park-seung-jin', 'staff', 72, 10, 'COACH', 'LCK', 0, '{"draft":16,"manage":13,"tactic":10,"develop":10}'),
  ('crazy-kim-jae-hee', 'staff', 78, 12, 'COACH', 'LCK', 0, '{"draft":14,"manage":13,"tactic":16,"develop":12}'),
  ('dandy', 'staff', 79, 16, 'COACH', 'LCK', 0, '{"draft":14,"manage":11,"tactic":14,"develop":16}'),
  ('easyhoon', 'staff', 77, 15, 'COACH', 'LCK', 0, '{"draft":13,"manage":11,"tactic":15,"develop":15}'),
  ('mata', 'staff', 84, 19, 'COACH', 'LCK', 0, '{"draft":15,"manage":16,"tactic":11,"develop":19}'),
  ('tom-im-jae-hyeon', 'staff', 96, 17, 'COACH', 'LCK', 0, '{"draft":18,"manage":20,"tactic":19,"develop":17}'),
  ('bigwei', 'staff', 91, 16, 'COACH', 'LPL', 0, '{"draft":17,"manage":19,"tactic":16,"develop":16}'),
  ('despa1r', 'staff', 79, 15, 'COACH', 'LPL', 0, '{"draft":9,"manage":18,"tactic":14,"develop":15}'),
  ('teacherma', 'staff', 71, 15, 'COACH', 'LPL', 0, '{"draft":11,"manage":12,"tactic":10,"develop":15}'),
  ('ben', 'staff', 86, 15, 'COACH', 'LPL', 0, '{"draft":17,"manage":15,"tactic":15,"develop":15}'),
  ('chieh', 'staff', 80, 11, 'COACH', 'LPL', 0, '{"draft":14,"manage":15,"tactic":16,"develop":11}'),
  ('daeny', 'staff', 94, 16, 'COACH', 'LPL', 0, '{"draft":20,"manage":17,"tactic":19,"develop":16}'),
  ('zyb', 'staff', 84, 15, 'COACH', 'LPL', 0, '{"draft":19,"manage":14,"tactic":12,"develop":15}'),
  ('liet', 'staff', 74, 9, 'COACH', 'LPL', 0, '{"draft":15,"manage":11,"tactic":15,"develop":9}'),
  ('maokai-yang-ji-song', 'staff', 81, 13, 'COACH', 'LPL', 0, '{"draft":11,"manage":16,"tactic":15,"develop":13}'),
  ('mni', 'staff', 78, 18, 'COACH', 'LPL', 0, '{"draft":11,"manage":15,"tactic":11,"develop":18}'),
  ('chengz', 'staff', 68, 8, 'COACH', 'LPL', 0, '{"draft":11,"manage":12,"tactic":14,"develop":8}'),
  ('fury-lee-jin-yong', 'staff', 75, 13, 'COACH', 'LPL', 0, '{"draft":15,"manage":12,"tactic":12,"develop":13}'),
  ('helper-kwon-yeong-jae', 'staff', 75, 14, 'COACH', 'LPL', 0, '{"draft":15,"manage":9,"tactic":13,"develop":14}'),
  ('kezman', 'staff', 87, 16, 'COACH', 'LPL', 0, '{"draft":16,"manage":17,"tactic":15,"develop":16}'),
  ('tabe', 'staff', 86, 19, 'COACH', 'LPL', 0, '{"draft":11,"manage":16,"tactic":15,"develop":19}'),
  ('xiaobai', 'staff', 79, 14, 'COACH', 'LPL', 0, '{"draft":14,"manage":16,"tactic":12,"develop":14}'),
  ('zoom', 'staff', 77, 17, 'COACH', 'LPL', 0, '{"draft":11,"manage":14,"tactic":12,"develop":17}'),
  ('1874', 'staff', 74, 12, 'COACH', 'LPL', 0, '{"draft":12,"manage":11,"tactic":13,"develop":12}'),
  ('chelizi', 'staff', 65, 12, 'COACH', 'LPL', 0, '{"draft":14,"manage":5,"tactic":10,"develop":12}'),
  ('lvmao', 'staff', 72, 9, 'COACH', 'LPL', 0, '{"draft":11,"manage":11,"tactic":15,"develop":9}'),
  ('xiasu', 'staff', 67, 14, 'COACH', 'LPL', 0, '{"draft":10,"manage":8,"tactic":12,"develop":14}'),
  ('maizijian', 'staff', 74, 14, 'COACH', 'LPL', 0, '{"draft":13,"manage":13,"tactic":9,"develop":14}'),
  ('renzhe', 'staff', 62, 8, 'COACH', 'LPL', 0, '{"draft":13,"manage":9,"tactic":8,"develop":8}'),
  ('694', 'staff', 77, 9, 'COACH', 'LPL', 0, '{"draft":14,"manage":16,"tactic":15,"develop":9}'),
  ('jinjin-jin-guang-hua', 'staff', 81, 15, 'COACH', 'LPL', 0, '{"draft":17,"manage":12,"tactic":12,"develop":15}'),
  ('benny-lien-hsiu-chi', 'staff', 67, 6, 'COACH', 'LPL', 0, '{"draft":12,"manage":11,"tactic":14,"develop":6}'),
  ('noname-zhou-qi-lin', 'staff', 82, 12, 'COACH', 'LPL', 0, '{"draft":16,"manage":12,"tactic":16,"develop":12}'),
  ('bobo-he-wen-bo', 'staff', 80, 15, 'COACH', 'LPL', 0, '{"draft":13,"manage":14,"tactic":14,"develop":15}'),
  ('leo-li-yu-ming', 'staff', 75, 14, 'COACH', 'LPL', 0, '{"draft":11,"manage":14,"tactic":12,"develop":14}'),
  ('poppy-chang-po-hao', 'staff', 81, 16, 'COACH', 'LPL', 0, '{"draft":14,"manage":13,"tactic":13,"develop":16}'),
  ('clearlove', 'staff', 79, 16, 'COACH', 'LPL', 0, '{"draft":16,"manage":13,"tactic":10,"develop":16}'),
  ('shine-shin-dong-wook', 'staff', 73, 11, 'COACH', 'LPL', 0, '{"draft":12,"manage":16,"tactic":12,"develop":11}'),
  ('tselin', 'staff', 73, 14, 'COACH', 'LPL', 0, '{"draft":17,"manage":10,"tactic":8,"develop":14}'),
  ('gaax', 'staff', 67, 10, 'COACH', 'LEC', 0, '{"draft":10,"manage":7,"tactic":14,"develop":10}'),
  ('grabbz', 'staff', 87, 17, 'COACH', 'LEC', 0, '{"draft":18,"manage":13,"tactic":13,"develop":17}'),
  ('odoamne', 'staff', 82, 16, 'COACH', 'LEC', 0, '{"draft":13,"manage":17,"tactic":14,"develop":16}'),
  ('memento', 'staff', 77, 12, 'COACH', 'LEC', 0, '{"draft":13,"manage":16,"tactic":11,"develop":12}'),
  ('perkz', 'staff', 87, 18, 'COACH', 'LEC', 0, '{"draft":19,"manage":16,"tactic":9,"develop":18}'),
  ('rodrigo', 'staff', 84, 15, 'COACH', 'LEC', 0, '{"draft":15,"manage":17,"tactic":14,"develop":15}'),
  ('guilhoto', 'staff', 81, 13, 'COACH', 'LEC', 0, '{"draft":13,"manage":12,"tactic":16,"develop":13}'),
  ('maxlore', 'staff', 69, 13, 'COACH', 'LEC', 0, '{"draft":13,"manage":11,"tactic":9,"develop":13}'),
  ('rhuckz', 'staff', 68, 9, 'COACH', 'LEC', 0, '{"draft":11,"manage":13,"tactic":11,"develop":9}'),
  ('reapered', 'staff', 73, 12, 'COACH', 'LEC', 0, '{"draft":10,"manage":13,"tactic":13,"develop":12}'),
  ('zeph', 'staff', 72, 15, 'COACH', 'LEC', 0, '{"draft":13,"manage":10,"tactic":10,"develop":15}'),
  ('alphari', 'staff', 76, 13, 'COACH', 'LEC', 0, '{"draft":11,"manage":13,"tactic":13,"develop":13}'),
  ('independent', 'staff', 74, 10, 'COACH', 'LEC', 0, '{"draft":15,"manage":13,"tactic":13,"develop":10}'),
  ('melzhet', 'staff', 79, 13, 'COACH', 'LEC', 0, '{"draft":18,"manage":9,"tactic":14,"develop":13}'),
  ('gotoone', 'staff', 67, 11, 'COACH', 'LEC', 0, '{"draft":10,"manage":12,"tactic":11,"develop":11}'),
  ('lopon', 'staff', 70, 12, 'COACH', 'LEC', 0, '{"draft":10,"manage":11,"tactic":14,"develop":12}'),
  ('therock', 'staff', 78, 18, 'COACH', 'LEC', 0, '{"draft":8,"manage":11,"tactic":13,"develop":18}'),
  ('cabochard', 'staff', 71, 14, 'COACH', 'LEC', 0, '{"draft":10,"manage":15,"tactic":8,"develop":14}'),
  ('jujutw0', 'staff', 65, 12, 'COACH', 'LEC', 0, '{"draft":9,"manage":11,"tactic":9,"develop":12}'),
  ('menq', 'staff', 68, 14, 'COACH', 'LEC', 0, '{"draft":8,"manage":8,"tactic":14,"develop":14}'),
  ('striker-yanis-kella', 'staff', 70, 9, 'COACH', 'LEC', 0, '{"draft":13,"manage":10,"tactic":12,"develop":9}'),
  ('baguette-coach', 'staff', 77, 15, 'COACH', 'LEC', 0, '{"draft":15,"manage":14,"tactic":8,"develop":15}'),
  ('duffman', 'staff', 68, 10, 'COACH', 'LEC', 0, '{"draft":10,"manage":13,"tactic":12,"develop":10}'),
  ('own3r-david-rodriguez-de-la-torre', 'staff', 67, 11, 'COACH', 'LEC', 0, '{"draft":13,"manage":11,"tactic":6,"develop":11}'),
  ('hidon', 'staff', 68, 9, 'COACH', 'LEC', 0, '{"draft":12,"manage":15,"tactic":9,"develop":9}'),
  ('mithy', 'staff', 68, 9, 'COACH', 'LEC', 0, '{"draft":14,"manage":8,"tactic":14,"develop":9}'),
  ('nukeduck', 'staff', 77, 12, 'COACH', 'LEC', 0, '{"draft":12,"manage":15,"tactic":10,"develop":12}'),
  ('arvindir', 'staff', 64, 10, 'COACH', 'LEC', 0, '{"draft":13,"manage":9,"tactic":8,"develop":10}'),
  ('garih', 'staff', 67, 11, 'COACH', 'LEC', 0, '{"draft":11,"manage":12,"tactic":9,"develop":11}'),
  ('pad', 'staff', 76, 8, 'COACH', 'LEC', 0, '{"draft":14,"manage":17,"tactic":11,"develop":8}'),
  ('arrow', 'staff', 75, 15, 'COACH', 'LCS', 0, '{"draft":16,"manage":9,"tactic":13,"develop":15}'),
  ('iwdominate', 'staff', 77, 17, 'COACH', 'LCS', 0, '{"draft":15,"manage":11,"tactic":7,"develop":17}'),
  ('veigar-v2', 'staff', 68, 14, 'COACH', 'LCS', 0, '{"draft":8,"manage":14,"tactic":9,"develop":14}'),
  ('yamatocannon', 'staff', 76, 15, 'COACH', 'LCS', 0, '{"draft":14,"manage":12,"tactic":12,"develop":15}'),
  ('emi', 'staff', 66, 10, 'COACH', 'LCS', 0, '{"draft":14,"manage":5,"tactic":13,"develop":10}'),
  ('swiffer', 'staff', 76, 12, 'COACH', 'LCS', 0, '{"draft":11,"manage":13,"tactic":15,"develop":12}'),
  ('ido', 'staff', 76, 12, 'COACH', 'LCS', 0, '{"draft":12,"manage":10,"tactic":16,"develop":12}'),
  ('apollo-apollo-price', 'staff', 67, 13, 'COACH', 'LCS', 0, '{"draft":8,"manage":10,"tactic":11,"develop":13}'),
  ('thinkcard', 'staff', 85, 16, 'COACH', 'LCS', 0, '{"draft":12,"manage":15,"tactic":16,"develop":16}'),
  ('reignover', 'staff', 87, 16, 'COACH', 'LCS', 0, '{"draft":15,"manage":15,"tactic":17,"develop":16}'),
  ('rigby', 'staff', 72, 12, 'COACH', 'LCS', 0, '{"draft":13,"manage":13,"tactic":10,"develop":12}'),
  ('dayos', 'staff', 75, 10, 'COACH', 'LCS', 0, '{"draft":11,"manage":15,"tactic":13,"develop":10}'),
  ('goldenglue', 'staff', 71, 15, 'COACH', 'LCS', 0, '{"draft":10,"manage":12,"tactic":8,"develop":15}'),
  ('damonte', 'staff', 64, 11, 'COACH', 'LCS', 0, '{"draft":9,"manage":9,"tactic":10,"develop":11}'),
  ('reven-seong-sang-hyeon', 'staff', 77, 12, 'COACH', 'LCS', 0, '{"draft":12,"manage":9,"tactic":16,"develop":12}'),
  ('spawn-jake-tiberi', 'staff', 80, 11, 'COACH', 'LCS', 0, '{"draft":17,"manage":13,"tactic":13,"develop":11}'),
  ('spookz', 'staff', 71, 12, 'COACH', 'LCS', 0, '{"draft":13,"manage":13,"tactic":10,"develop":12}'),
  ('yondaime', 'staff', 67, 9, 'COACH', 'LPL', 0, '{"draft":8,"manage":14,"tactic":12,"develop":9}'),
  ('screamm', 'staff', 68, 10, 'COACH', 'LPL', 0, '{"draft":18,"manage":7,"tactic":10,"develop":10}'),
  ('yuzhang', 'staff', 74, 10, 'COACH', 'LPL', 0, '{"draft":11,"manage":14,"tactic":14,"develop":10}'),
  ('mat-bronze-levi', 'mat', 80, 0, 'JGL', 'VCS', 0, null),
  ('mat-bronze-optimus', 'mat', 80, 0, 'MID', 'VCS', 0, null),
  ('mat-bronze-zeros', 'mat', 80, 0, 'TOP', 'VCS', 0, null),
  ('mat-bronze-kiaya', 'mat', 80, 0, 'TOP', 'VCS', 0, null),
  ('mat-bronze-palette', 'mat', 80, 0, 'SUP', 'VCS', 0, null),
  ('mat-bronze-slayder', 'mat', 80, 0, 'BOT', 'VCS', 0, null),
  ('mat-bronze-maple', 'mat', 80, 0, 'MID', 'PCS', 0, null),
  ('mat-bronze-westdoor', 'mat', 80, 0, 'MID', 'PCS', 0, null),
  ('mat-bronze-ziv', 'mat', 80, 0, 'TOP', 'PCS', 0, null),
  ('mat-bronze-swordart', 'mat', 80, 0, 'SUP', 'PCS', 0, null),
  ('mat-bronze-bebe', 'mat', 80, 0, 'BOT', 'PCS', 0, null),
  ('mat-bronze-hanabi', 'mat', 80, 0, 'TOP', 'PCS', 0, null),
  ('mat-bronze-evi', 'mat', 80, 0, 'TOP', 'LJL', 0, null),
  ('mat-bronze-ceros', 'mat', 80, 0, 'MID', 'LJL', 0, null),
  ('mat-bronze-yutapon', 'mat', 80, 0, 'BOT', 'LJL', 0, null),
  ('mat-bronze-steal', 'mat', 80, 0, 'JGL', 'LJL', 0, null),
  ('mat-bronze-brtt', 'mat', 80, 0, 'BOT', 'CBLOL', 0, null),
  ('mat-bronze-robo', 'mat', 80, 0, 'TOP', 'CBLOL', 0, null),
  ('mat-bronze-tinowns', 'mat', 80, 0, 'MID', 'CBLOL', 0, null),
  ('mat-bronze-titan', 'mat', 80, 0, 'BOT', 'CBLOL', 0, null),
  ('mat-bronze-ranger', 'mat', 80, 0, 'JGL', 'CBLOL', 0, null),
  ('mat-bronze-oddie', 'mat', 80, 0, 'JGL', 'LLA', 0, null),
  ('mat-bronze-closer', 'mat', 80, 0, 'JGL', 'TCL', 0, null),
  ('mat-bronze-edward', 'mat', 80, 0, 'SUP', 'LCL', 0, null),
  ('mat-bronze-darien', 'mat', 80, 0, 'TOP', 'LCL', 0, null),
  ('mat-silver-levi', 'mat', 86, 0, 'JGL', 'VCS', 0, null),
  ('mat-silver-optimus', 'mat', 86, 0, 'MID', 'VCS', 0, null),
  ('mat-silver-zeros', 'mat', 86, 0, 'TOP', 'VCS', 0, null),
  ('mat-silver-kiaya', 'mat', 86, 0, 'TOP', 'VCS', 0, null),
  ('mat-silver-palette', 'mat', 86, 0, 'SUP', 'VCS', 0, null),
  ('mat-silver-slayder', 'mat', 86, 0, 'BOT', 'VCS', 0, null),
  ('mat-silver-maple', 'mat', 86, 0, 'MID', 'PCS', 0, null),
  ('mat-silver-westdoor', 'mat', 86, 0, 'MID', 'PCS', 0, null),
  ('mat-silver-ziv', 'mat', 86, 0, 'TOP', 'PCS', 0, null),
  ('mat-silver-swordart', 'mat', 86, 0, 'SUP', 'PCS', 0, null),
  ('mat-silver-bebe', 'mat', 86, 0, 'BOT', 'PCS', 0, null),
  ('mat-silver-hanabi', 'mat', 86, 0, 'TOP', 'PCS', 0, null),
  ('mat-silver-evi', 'mat', 86, 0, 'TOP', 'LJL', 0, null),
  ('mat-silver-ceros', 'mat', 86, 0, 'MID', 'LJL', 0, null),
  ('mat-silver-yutapon', 'mat', 86, 0, 'BOT', 'LJL', 0, null),
  ('mat-silver-steal', 'mat', 86, 0, 'JGL', 'LJL', 0, null),
  ('mat-silver-brtt', 'mat', 86, 0, 'BOT', 'CBLOL', 0, null),
  ('mat-silver-robo', 'mat', 86, 0, 'TOP', 'CBLOL', 0, null),
  ('mat-silver-tinowns', 'mat', 86, 0, 'MID', 'CBLOL', 0, null),
  ('mat-silver-titan', 'mat', 86, 0, 'BOT', 'CBLOL', 0, null),
  ('mat-silver-ranger', 'mat', 86, 0, 'JGL', 'CBLOL', 0, null),
  ('mat-silver-oddie', 'mat', 86, 0, 'JGL', 'LLA', 0, null),
  ('mat-silver-closer', 'mat', 86, 0, 'JGL', 'TCL', 0, null),
  ('mat-silver-edward', 'mat', 86, 0, 'SUP', 'LCL', 0, null),
  ('mat-silver-darien', 'mat', 86, 0, 'TOP', 'LCL', 0, null),
  ('mat-gold-levi', 'mat', 91, 0, 'JGL', 'VCS', 0, null),
  ('mat-gold-optimus', 'mat', 91, 0, 'MID', 'VCS', 0, null),
  ('mat-gold-zeros', 'mat', 91, 0, 'TOP', 'VCS', 0, null),
  ('mat-gold-kiaya', 'mat', 91, 0, 'TOP', 'VCS', 0, null),
  ('mat-gold-palette', 'mat', 91, 0, 'SUP', 'VCS', 0, null),
  ('mat-gold-slayder', 'mat', 91, 0, 'BOT', 'VCS', 0, null),
  ('mat-gold-maple', 'mat', 91, 0, 'MID', 'PCS', 0, null),
  ('mat-gold-westdoor', 'mat', 91, 0, 'MID', 'PCS', 0, null),
  ('mat-gold-ziv', 'mat', 91, 0, 'TOP', 'PCS', 0, null),
  ('mat-gold-swordart', 'mat', 91, 0, 'SUP', 'PCS', 0, null),
  ('mat-gold-bebe', 'mat', 91, 0, 'BOT', 'PCS', 0, null),
  ('mat-gold-hanabi', 'mat', 91, 0, 'TOP', 'PCS', 0, null),
  ('mat-gold-evi', 'mat', 91, 0, 'TOP', 'LJL', 0, null),
  ('mat-gold-ceros', 'mat', 91, 0, 'MID', 'LJL', 0, null),
  ('mat-gold-yutapon', 'mat', 91, 0, 'BOT', 'LJL', 0, null),
  ('mat-gold-steal', 'mat', 91, 0, 'JGL', 'LJL', 0, null),
  ('mat-gold-brtt', 'mat', 91, 0, 'BOT', 'CBLOL', 0, null),
  ('mat-gold-robo', 'mat', 91, 0, 'TOP', 'CBLOL', 0, null),
  ('mat-gold-tinowns', 'mat', 91, 0, 'MID', 'CBLOL', 0, null),
  ('mat-gold-titan', 'mat', 91, 0, 'BOT', 'CBLOL', 0, null),
  ('mat-gold-ranger', 'mat', 91, 0, 'JGL', 'CBLOL', 0, null),
  ('mat-gold-oddie', 'mat', 91, 0, 'JGL', 'LLA', 0, null),
  ('mat-gold-closer', 'mat', 91, 0, 'JGL', 'TCL', 0, null),
  ('mat-gold-edward', 'mat', 91, 0, 'SUP', 'LCL', 0, null),
  ('mat-gold-darien', 'mat', 91, 0, 'TOP', 'LCL', 0, null),
  ('mat-dia-levi', 'mat', 95, 0, 'JGL', 'VCS', 0, null),
  ('mat-dia-optimus', 'mat', 95, 0, 'MID', 'VCS', 0, null),
  ('mat-dia-zeros', 'mat', 95, 0, 'TOP', 'VCS', 0, null),
  ('mat-dia-kiaya', 'mat', 95, 0, 'TOP', 'VCS', 0, null),
  ('mat-dia-palette', 'mat', 95, 0, 'SUP', 'VCS', 0, null),
  ('mat-dia-slayder', 'mat', 95, 0, 'BOT', 'VCS', 0, null),
  ('mat-dia-maple', 'mat', 95, 0, 'MID', 'PCS', 0, null),
  ('mat-dia-westdoor', 'mat', 95, 0, 'MID', 'PCS', 0, null),
  ('mat-dia-ziv', 'mat', 95, 0, 'TOP', 'PCS', 0, null),
  ('mat-dia-swordart', 'mat', 95, 0, 'SUP', 'PCS', 0, null),
  ('mat-dia-bebe', 'mat', 95, 0, 'BOT', 'PCS', 0, null),
  ('mat-dia-hanabi', 'mat', 95, 0, 'TOP', 'PCS', 0, null),
  ('mat-dia-evi', 'mat', 95, 0, 'TOP', 'LJL', 0, null),
  ('mat-dia-ceros', 'mat', 95, 0, 'MID', 'LJL', 0, null),
  ('mat-dia-yutapon', 'mat', 95, 0, 'BOT', 'LJL', 0, null),
  ('mat-dia-steal', 'mat', 95, 0, 'JGL', 'LJL', 0, null),
  ('mat-dia-brtt', 'mat', 95, 0, 'BOT', 'CBLOL', 0, null),
  ('mat-dia-robo', 'mat', 95, 0, 'TOP', 'CBLOL', 0, null),
  ('mat-dia-tinowns', 'mat', 95, 0, 'MID', 'CBLOL', 0, null),
  ('mat-dia-titan', 'mat', 95, 0, 'BOT', 'CBLOL', 0, null),
  ('mat-dia-ranger', 'mat', 95, 0, 'JGL', 'CBLOL', 0, null),
  ('mat-dia-oddie', 'mat', 95, 0, 'JGL', 'LLA', 0, null),
  ('mat-dia-closer', 'mat', 95, 0, 'JGL', 'TCL', 0, null),
  ('mat-dia-edward', 'mat', 95, 0, 'SUP', 'LCL', 0, null),
  ('mat-dia-darien', 'mat', 95, 0, 'TOP', 'LCL', 0, null)
on conflict (id, kind) do update set ovr = excluded.ovr, dev = excluded.dev, role = excluded.role, league = excluded.league, cl = excluded.cl, st = excluded.st;

insert into public.fz_pack_spec (id, spec) values
  ('start-TOP', '{"role":"TOP","n":1,"live":1,"mid":77,"k":2.5}'),
  ('start-JGL', '{"role":"JGL","n":1,"live":1,"mid":77,"k":2.5}'),
  ('start-MID', '{"role":"MID","n":1,"live":1,"mid":77,"k":2.5}'),
  ('start-BOT', '{"role":"BOT","n":1,"live":1,"mid":77,"k":2.5}'),
  ('start-SUP', '{"role":"SUP","n":1,"live":1,"mid":77,"k":2.5}'),
  ('rookie', '{"n":3,"mid":72,"k":3}'),
  ('pro', '{"n":5,"mid":80,"k":3}'),
  ('role', '{"choose":"role","n":3,"mid":80,"k":3}'),
  ('league', '{"choose":"league","n":5,"mid":80,"k":3}'),
  ('plus', '{"n":5,"mid":82,"k":3,"sure":[80],"pity":1,"eMul":2}'),
  ('highlight', '{"n":3,"mid":84,"k":3,"sure":[85],"pity":1,"eMul":2}'),
  ('scout', '{"choose":"role","scout":1,"n":3,"min":80,"mid":86,"k":3,"pity":1,"eMul":2}'),
  ('mega', '{"n":12,"mid":82,"k":3,"sure":[80,80,80],"pity":1,"eMul":2}'),
  ('pickup', '{"n":3,"mid":84,"k":3,"sure":[85],"pity":1,"eMul":2,"pickup":25}'),
  ('staff-start', '{"staff":1,"n":3,"mid":70,"k":3}'),
  ('staff', '{"staff":1,"n":1,"mid":76,"k":3}'),
  ('staff-field', '{"staff":1,"choose":"field","n":1,"mid":80,"k":3}'),
  ('staff-prem', '{"staff":1,"n":3,"mid":82,"k":3,"sure":[80]}'),
  ('icon-sure', '{"iconOnly":1,"n":1,"mid":101,"k":3}'),
  ('worlds', '{"top":50,"n":1,"mid":101,"k":3}'),
  ('msi', '{"top":100,"n":1,"mid":101,"k":3}'),
  ('elite-pick', '{"live":1,"min":90,"flat":1,"scout":1,"n":3,"mid":95,"k":3}'),
  ('adm-top50', '{"top":50,"n":1,"mid":80,"k":3}'),
  ('adm-top100', '{"top":100,"n":1,"mid":80,"k":3}'),
  ('adm-top200', '{"top":200,"n":1,"mid":80,"k":3}'),
  ('adm-top1000', '{"top":1000,"n":1,"mid":80,"k":3}'),
  ('adm-icon', '{"iconOnly":1,"flat":1,"n":1,"mid":101,"k":3}'),
  ('mat', '{"mat":{"bronze":0.7,"silver":0.25,"gold":0.045,"dia":0.005},"n":3}'),
  ('mat-gold', '{"mat":{"gold":0.9,"dia":0.1},"n":1}'),
  ('icon-pick', '{"iconOnly":1,"choose":"league","scout":1,"n":3,"mid":101,"k":3}'),
  ('rs27', '{"rsOnly":1,"n":1,"mid":86,"k":3}'),
  ('rs27-85', '{"rsOnly":1,"min":85,"n":1,"mid":88,"k":3}'),
  ('rs27-pick', '{"rsOnly":1,"min":88,"scout":1,"n":3,"mid":90,"k":3}'),
  ('rs-up', '{"n":3,"mid":84,"k":3,"sure":[85],"rsMul":9,"pity":1,"eMul":2}'),
  ('mat-win', '{"mat":{"bronze":0.75,"silver":0.22,"gold":0.03},"n":1}')
on conflict (id) do update set spec = excluded.spec;

insert into public.fz_const (k, v) values
  ('PITY', '{"e":120,"i":600,"p":30}'),
  ('CL_W', '0.25')
on conflict (k) do update set v = excluded.v;

insert into public.fz_tmpl_ev (base, league, kind, prize_kind, champ) values
  ('lck-cup', 'LCK', 'regular', 'regular', 'plus'),
  ('lck-r12', 'LCK', 'regular', 'regular', 'plus'),
  ('lck-rtm', 'LCK', 'playoffs', 'qual', ''),
  ('lck-r34', 'LCK', 'regular', 'regular', 'plus'),
  ('lck-playin', 'LCK', 'playoffs', 'qual', ''),
  ('lck-po', 'LCK', 'playoffs', 'playoffs', 'icon-sure'),
  ('lpl-s1', 'LPL', 'regular', 'regular', 'plus'),
  ('lpl-s1po', 'LPL', 'playoffs', 'playoffs', 'highlight'),
  ('lpl-s2', 'LPL', 'regular', 'regular', 'plus'),
  ('lpl-s2po', 'LPL', 'playoffs', 'playoffs', 'highlight'),
  ('lpl-s3', 'LPL', 'regular', 'regular', 'plus'),
  ('lpl-gf', 'LPL', 'playoffs', 'playoffs', 'icon-sure'),
  ('lpl-rf', 'LPL', 'playoffs', 'qual', ''),
  ('lec-versus', 'LEC', 'regular', 'regular', 'plus'),
  ('lec-versuspo', 'LEC', 'playoffs', 'playoffs', 'highlight'),
  ('lec-spring', 'LEC', 'regular', 'regular', 'plus'),
  ('lec-springpo', 'LEC', 'playoffs', 'playoffs', 'highlight'),
  ('lec-summer', 'LEC', 'regular', 'regular', 'plus'),
  ('lec-summerpo', 'LEC', 'playoffs', 'playoffs', 'icon-sure'),
  ('lcs-lockin', 'LCS', 'regular', 'regular', 'plus'),
  ('lcs-spring', 'LCS', 'regular', 'regular', 'plus'),
  ('lcs-springpo', 'LCS', 'playoffs', 'playoffs', 'highlight'),
  ('lcs-summer', 'LCS', 'regular', 'regular', 'plus'),
  ('lcs-summerpo', 'LCS', 'playoffs', 'playoffs', 'icon-sure'),
  ('first-stand', 'INTL', 'intl', 'intl', 'elite-pick'),
  ('msi', 'INTL', 'intl', 'intl', 'msi'),
  ('ewc', 'INTL', 'intl', 'intl', 'elite-pick'),
  ('worlds-playin', 'INTL', 'intl', 'qual', ''),
  ('worlds', 'INTL', 'intl', 'intl', 'worlds'),
  ('kespa', 'LCK', 'event', 'event', 'plus')
on conflict (base) do update set league = excluded.league, kind = excluded.kind, prize_kind = excluded.prize_kind, champ = excluded.champ;

insert into public.fz_tmpl_slot (n, base, league, dropped) values
  (0, 'lck-cup', 'LCK', 0),
  (1, 'lck-cup', 'LCK', 0),
  (2, 'lck-cup', 'LCK', 0),
  (3, 'lck-cup', 'LCK', 0),
  (4, 'lck-cup', 'LCK', 0),
  (5, 'lck-cup', 'LCK', 0),
  (6, 'lck-cup', 'LCK', 0),
  (7, 'lck-cup', 'LCK', 0),
  (8, 'lck-cup', 'LCK', 0),
  (9, 'lck-cup', 'LCK', 0),
  (10, 'lck-cup', 'LCK', 0),
  (11, 'lck-cup', 'LCK', 0),
  (12, 'lck-cup', 'LCK', 0),
  (13, 'lck-cup', 'LCK', 0),
  (14, 'lck-cup', 'LCK', 0),
  (15, 'lck-cup', 'LCK', 0),
  (16, 'lck-cup', 'LCK', 0),
  (17, 'lck-cup', 'LCK', 0),
  (18, 'lck-cup', 'LCK', 0),
  (19, 'lck-cup', 'LCK', 0),
  (20, 'lck-cup', 'LCK', 0),
  (21, 'lck-cup', 'LCK', 0),
  (22, 'lck-cup', 'LCK', 0),
  (23, 'lck-cup', 'LCK', 0),
  (24, 'lck-cup', 'LCK', 0),
  (25, 'lck-cup', 'LCK', 0),
  (26, 'lck-cup', 'LCK', 0),
  (27, 'lck-cup', 'LCK', 0),
  (28, 'lck-cup', 'LCK', 0),
  (29, 'lck-cup', 'LCK', 0),
  (30, 'lck-cup', 'LCK', 0),
  (31, 'lck-cup', 'LCK', 0),
  (32, 'lck-cup', 'LCK', 0),
  (33, 'lck-cup', 'LCK', 0),
  (34, 'lck-cup', 'LCK', 0),
  (35, 'lck-cup', 'LCK', 0),
  (36, 'lck-cup', 'LCK', 0),
  (37, 'lck-cup', 'LCK', 0),
  (38, 'lck-cup', 'LCK', 0),
  (39, 'lck-cup', 'LCK', 0),
  (40, 'lck-r12', 'LCK', 0),
  (41, 'lck-r12', 'LCK', 0),
  (42, 'lck-r12', 'LCK', 0),
  (43, 'lck-r12', 'LCK', 0),
  (44, 'lck-r12', 'LCK', 0),
  (45, 'lck-r12', 'LCK', 0),
  (46, 'lck-r12', 'LCK', 0),
  (47, 'lck-r12', 'LCK', 0),
  (48, 'lck-r12', 'LCK', 0),
  (49, 'lck-r12', 'LCK', 0),
  (50, 'lck-r12', 'LCK', 0),
  (51, 'lck-r12', 'LCK', 0),
  (52, 'lck-r12', 'LCK', 0),
  (53, 'lck-r12', 'LCK', 0),
  (54, 'lck-r12', 'LCK', 0),
  (55, 'lck-r12', 'LCK', 0),
  (56, 'lck-r12', 'LCK', 0),
  (57, 'lck-r12', 'LCK', 0),
  (58, 'lck-r12', 'LCK', 0),
  (59, 'lck-r12', 'LCK', 0),
  (60, 'lck-r12', 'LCK', 0),
  (61, 'lck-r12', 'LCK', 0),
  (62, 'lck-r12', 'LCK', 0),
  (63, 'lck-r12', 'LCK', 0),
  (64, 'lck-r12', 'LCK', 0),
  (65, 'lck-r12', 'LCK', 0),
  (66, 'lck-r12', 'LCK', 0),
  (67, 'lck-r12', 'LCK', 0),
  (68, 'lck-r12', 'LCK', 0),
  (69, 'lck-r12', 'LCK', 0),
  (70, 'lck-r12', 'LCK', 0),
  (71, 'lck-r12', 'LCK', 0),
  (72, 'lck-r12', 'LCK', 0),
  (73, 'lck-r12', 'LCK', 0),
  (74, 'lck-r12', 'LCK', 0),
  (75, 'lck-r12', 'LCK', 0),
  (76, 'lck-r12', 'LCK', 0),
  (77, 'lck-r12', 'LCK', 0),
  (78, 'lck-r12', 'LCK', 0),
  (79, 'lck-r12', 'LCK', 0),
  (80, 'lck-r12', 'LCK', 0),
  (81, 'lck-r12', 'LCK', 0),
  (82, 'lck-r12', 'LCK', 0),
  (83, 'lck-r12', 'LCK', 0),
  (84, 'lck-r12', 'LCK', 0),
  (85, 'lck-r12', 'LCK', 0),
  (86, 'lck-r12', 'LCK', 0),
  (87, 'lck-r12', 'LCK', 0),
  (88, 'lck-r12', 'LCK', 0),
  (89, 'lck-r12', 'LCK', 0),
  (90, 'lck-r12', 'LCK', 0),
  (91, 'lck-r12', 'LCK', 0),
  (92, 'lck-r12', 'LCK', 0),
  (93, 'lck-r12', 'LCK', 0),
  (94, 'lck-r12', 'LCK', 0),
  (95, 'lck-r12', 'LCK', 0),
  (96, 'lck-r12', 'LCK', 0),
  (97, 'lck-r12', 'LCK', 0),
  (98, 'lck-r12', 'LCK', 0),
  (99, 'lck-r12', 'LCK', 0),
  (100, 'lck-r12', 'LCK', 0),
  (101, 'lck-r12', 'LCK', 0),
  (102, 'lck-r12', 'LCK', 0),
  (103, 'lck-r12', 'LCK', 0),
  (104, 'lck-r12', 'LCK', 0),
  (105, 'lck-r12', 'LCK', 0),
  (106, 'lck-r12', 'LCK', 0),
  (107, 'lck-r12', 'LCK', 0),
  (108, 'lck-r12', 'LCK', 0),
  (109, 'lck-r12', 'LCK', 0),
  (110, 'lck-r12', 'LCK', 0),
  (111, 'lck-r12', 'LCK', 0),
  (112, 'lck-r12', 'LCK', 0),
  (113, 'lck-r12', 'LCK', 0),
  (114, 'lck-r12', 'LCK', 0),
  (115, 'lck-r12', 'LCK', 0),
  (116, 'lck-r12', 'LCK', 0),
  (117, 'lck-r12', 'LCK', 0),
  (118, 'lck-r12', 'LCK', 0),
  (119, 'lck-r12', 'LCK', 0),
  (120, 'lck-r12', 'LCK', 0),
  (121, 'lck-r12', 'LCK', 0),
  (122, 'lck-r12', 'LCK', 0),
  (123, 'lck-r12', 'LCK', 0),
  (124, 'lck-r12', 'LCK', 0),
  (125, 'lck-r12', 'LCK', 0),
  (126, 'lck-r12', 'LCK', 0),
  (127, 'lck-r12', 'LCK', 0),
  (128, 'lck-r12', 'LCK', 0),
  (129, 'lck-r12', 'LCK', 0),
  (130, 'lck-rtm', 'LCK', 0),
  (131, 'lck-rtm', 'LCK', 0),
  (132, 'lck-rtm', 'LCK', 0),
  (133, 'lck-rtm', 'LCK', 0),
  (134, 'lck-rtm', 'LCK', 0),
  (135, 'lck-r34', 'LCK', 0),
  (136, 'lck-r34', 'LCK', 0),
  (137, 'lck-r34', 'LCK', 0),
  (138, 'lck-r34', 'LCK', 0),
  (139, 'lck-r34', 'LCK', 0),
  (140, 'lck-r34', 'LCK', 0),
  (141, 'lck-r34', 'LCK', 0),
  (142, 'lck-r34', 'LCK', 0),
  (143, 'lck-r34', 'LCK', 0),
  (144, 'lck-r34', 'LCK', 0),
  (145, 'lck-r34', 'LCK', 0),
  (146, 'lck-r34', 'LCK', 0),
  (147, 'lck-r34', 'LCK', 0),
  (148, 'lck-r34', 'LCK', 0),
  (149, 'lck-r34', 'LCK', 0),
  (150, 'lck-r34', 'LCK', 0),
  (151, 'lck-r34', 'LCK', 0),
  (152, 'lck-r34', 'LCK', 0),
  (153, 'lck-r34', 'LCK', 0),
  (154, 'lck-r34', 'LCK', 0),
  (155, 'lck-r34', 'LCK', 0),
  (156, 'lck-r34', 'LCK', 0),
  (157, 'lck-r34', 'LCK', 0),
  (158, 'lck-r34', 'LCK', 0),
  (159, 'lck-r34', 'LCK', 0),
  (160, 'lck-r34', 'LCK', 0),
  (161, 'lck-r34', 'LCK', 0),
  (162, 'lck-r34', 'LCK', 0),
  (163, 'lck-r34', 'LCK', 0),
  (164, 'lck-r34', 'LCK', 0),
  (165, 'lck-r34', 'LCK', 0),
  (166, 'lck-r34', 'LCK', 0),
  (167, 'lck-r34', 'LCK', 0),
  (168, 'lck-r34', 'LCK', 0),
  (169, 'lck-r34', 'LCK', 0),
  (170, 'lck-r34', 'LCK', 0),
  (171, 'lck-r34', 'LCK', 0),
  (172, 'lck-r34', 'LCK', 0),
  (173, 'lck-r34', 'LCK', 0),
  (174, 'lck-r34', 'LCK', 0),
  (175, 'lck-playin', 'LCK', 0),
  (176, 'lck-playin', 'LCK', 0),
  (177, 'lck-playin', 'LCK', 0),
  (178, 'lck-po', 'LCK', 0),
  (179, 'lck-po', 'LCK', 0),
  (180, 'lck-po', 'LCK', 0),
  (181, 'lck-po', 'LCK', 0),
  (182, 'lck-po', 'LCK', 0),
  (183, 'lck-po', 'LCK', 0),
  (184, 'lck-po', 'LCK', 0),
  (185, 'lck-po', 'LCK', 0),
  (186, 'lck-po', 'LCK', 0),
  (187, 'lck-po', 'LCK', 0),
  (188, 'lpl-s1', 'LPL', 0),
  (189, 'lpl-s1', 'LPL', 0),
  (190, 'lpl-s1', 'LPL', 0),
  (191, 'lpl-s1', 'LPL', 0),
  (192, 'lpl-s1', 'LPL', 0),
  (193, 'lpl-s1', 'LPL', 0),
  (194, 'lpl-s1', 'LPL', 0),
  (195, 'lpl-s1', 'LPL', 0),
  (196, 'lpl-s1', 'LPL', 0),
  (197, 'lpl-s1', 'LPL', 0),
  (198, 'lpl-s1', 'LPL', 0),
  (199, 'lpl-s1', 'LPL', 0),
  (200, 'lpl-s1', 'LPL', 0),
  (201, 'lpl-s1', 'LPL', 0),
  (202, 'lpl-s1', 'LPL', 0),
  (203, 'lpl-s1', 'LPL', 0),
  (204, 'lpl-s1', 'LPL', 0),
  (205, 'lpl-s1', 'LPL', 0),
  (206, 'lpl-s1', 'LPL', 0),
  (207, 'lpl-s1', 'LPL', 0),
  (208, 'lpl-s1', 'LPL', 0),
  (209, 'lpl-s1', 'LPL', 0),
  (210, 'lpl-s1', 'LPL', 0),
  (211, 'lpl-s1', 'LPL', 0),
  (212, 'lpl-s1', 'LPL', 0),
  (213, 'lpl-s1', 'LPL', 0),
  (214, 'lpl-s1', 'LPL', 0),
  (215, 'lpl-s1', 'LPL', 0),
  (216, 'lpl-s1', 'LPL', 0),
  (217, 'lpl-s1', 'LPL', 0),
  (218, 'lpl-s1', 'LPL', 0),
  (219, 'lpl-s1', 'LPL', 0),
  (220, 'lpl-s1', 'LPL', 0),
  (221, 'lpl-s1', 'LPL', 0),
  (222, 'lpl-s1', 'LPL', 0),
  (223, 'lpl-s1', 'LPL', 0),
  (224, 'lpl-s1', 'LPL', 0),
  (225, 'lpl-s1', 'LPL', 0),
  (226, 'lpl-s1', 'LPL', 0),
  (227, 'lpl-s1', 'LPL', 0),
  (228, 'lpl-s1', 'LPL', 0),
  (229, 'lpl-s1', 'LPL', 0),
  (230, 'lpl-s1', 'LPL', 0),
  (231, 'lpl-s1', 'LPL', 0),
  (232, 'lpl-s1', 'LPL', 0),
  (233, 'lpl-s1', 'LPL', 0),
  (234, 'lpl-s1', 'LPL', 0),
  (235, 'lpl-s1', 'LPL', 0),
  (236, 'lpl-s1', 'LPL', 0),
  (237, 'lpl-s1', 'LPL', 0),
  (238, 'lpl-s1', 'LPL', 0),
  (239, 'lpl-s1', 'LPL', 0),
  (240, 'lpl-s1', 'LPL', 0),
  (241, 'lpl-s1', 'LPL', 0),
  (242, 'lpl-s1', 'LPL', 0),
  (243, 'lpl-s1po', 'LPL', 0),
  (244, 'lpl-s1po', 'LPL', 0),
  (245, 'lpl-s1po', 'LPL', 0),
  (246, 'lpl-s1po', 'LPL', 0),
  (247, 'lpl-s1po', 'LPL', 0),
  (248, 'lpl-s1po', 'LPL', 0),
  (249, 'lpl-s1po', 'LPL', 0),
  (250, 'lpl-s1po', 'LPL', 0),
  (251, 'lpl-s1po', 'LPL', 0),
  (252, 'lpl-s1po', 'LPL', 0),
  (253, 'lpl-s1po', 'LPL', 0),
  (254, 'lpl-s1po', 'LPL', 0),
  (255, 'lpl-s1po', 'LPL', 0),
  (256, 'lpl-s1po', 'LPL', 0),
  (257, 'lpl-s1po', 'LPL', 0),
  (258, 'lpl-s1po', 'LPL', 0),
  (259, 'lpl-s1po', 'LPL', 0),
  (260, 'lpl-s1po', 'LPL', 0),
  (261, 'lpl-s1po', 'LPL', 0),
  (262, 'lpl-s1po', 'LPL', 0),
  (263, 'lpl-s2', 'LPL', 0),
  (264, 'lpl-s2', 'LPL', 0),
  (265, 'lpl-s2', 'LPL', 0),
  (266, 'lpl-s2', 'LPL', 0),
  (267, 'lpl-s2', 'LPL', 0),
  (268, 'lpl-s2', 'LPL', 0),
  (269, 'lpl-s2', 'LPL', 0),
  (270, 'lpl-s2', 'LPL', 0),
  (271, 'lpl-s2', 'LPL', 0),
  (272, 'lpl-s2', 'LPL', 0),
  (273, 'lpl-s2', 'LPL', 0),
  (274, 'lpl-s2', 'LPL', 0),
  (275, 'lpl-s2', 'LPL', 0),
  (276, 'lpl-s2', 'LPL', 0),
  (277, 'lpl-s2', 'LPL', 0),
  (278, 'lpl-s2', 'LPL', 0),
  (279, 'lpl-s2', 'LPL', 0),
  (280, 'lpl-s2', 'LPL', 0),
  (281, 'lpl-s2', 'LPL', 0),
  (282, 'lpl-s2', 'LPL', 0),
  (283, 'lpl-s2', 'LPL', 0),
  (284, 'lpl-s2', 'LPL', 0),
  (285, 'lpl-s2', 'LPL', 0),
  (286, 'lpl-s2', 'LPL', 0),
  (287, 'lpl-s2', 'LPL', 0),
  (288, 'lpl-s2', 'LPL', 0),
  (289, 'lpl-s2', 'LPL', 0),
  (290, 'lpl-s2', 'LPL', 0),
  (291, 'lpl-s2', 'LPL', 0),
  (292, 'lpl-s2', 'LPL', 0),
  (293, 'lpl-s2', 'LPL', 0),
  (294, 'lpl-s2', 'LPL', 0),
  (295, 'lpl-s2', 'LPL', 0),
  (296, 'lpl-s2', 'LPL', 0),
  (297, 'lpl-s2', 'LPL', 0),
  (298, 'lpl-s2', 'LPL', 0),
  (299, 'lpl-s2', 'LPL', 0),
  (300, 'lpl-s2', 'LPL', 0),
  (301, 'lpl-s2', 'LPL', 0),
  (302, 'lpl-s2', 'LPL', 0),
  (303, 'lpl-s2', 'LPL', 0),
  (304, 'lpl-s2', 'LPL', 0),
  (305, 'lpl-s2', 'LPL', 0),
  (306, 'lpl-s2', 'LPL', 0),
  (307, 'lpl-s2', 'LPL', 0),
  (308, 'lpl-s2', 'LPL', 0),
  (309, 'lpl-s2', 'LPL', 0),
  (310, 'lpl-s2', 'LPL', 0),
  (311, 'lpl-s2', 'LPL', 0),
  (312, 'lpl-s2', 'LPL', 0),
  (313, 'lpl-s2', 'LPL', 0),
  (314, 'lpl-s2', 'LPL', 0),
  (315, 'lpl-s2', 'LPL', 0),
  (316, 'lpl-s2', 'LPL', 0),
  (317, 'lpl-s2', 'LPL', 0),
  (318, 'lpl-s2', 'LPL', 0),
  (319, 'lpl-s2', 'LPL', 0),
  (320, 'lpl-s2', 'LPL', 0),
  (321, 'lpl-s2', 'LPL', 0),
  (322, 'lpl-s2', 'LPL', 0),
  (323, 'lpl-s2', 'LPL', 0),
  (324, 'lpl-s2', 'LPL', 0),
  (325, 'lpl-s2', 'LPL', 0),
  (326, 'lpl-s2', 'LPL', 0),
  (327, 'lpl-s2', 'LPL', 0),
  (328, 'lpl-s2', 'LPL', 0),
  (329, 'lpl-s2', 'LPL', 0),
  (330, 'lpl-s2', 'LPL', 0),
  (331, 'lpl-s2', 'LPL', 0),
  (332, 'lpl-s2', 'LPL', 0),
  (333, 'lpl-s2', 'LPL', 0),
  (334, 'lpl-s2po', 'LPL', 0),
  (335, 'lpl-s2po', 'LPL', 0),
  (336, 'lpl-s2po', 'LPL', 0),
  (337, 'lpl-s2po', 'LPL', 0),
  (338, 'lpl-s2po', 'LPL', 0),
  (339, 'lpl-s2po', 'LPL', 0),
  (340, 'lpl-s2po', 'LPL', 0),
  (341, 'lpl-s2po', 'LPL', 0),
  (342, 'lpl-s2po', 'LPL', 0),
  (343, 'lpl-s2po', 'LPL', 0),
  (344, 'lpl-s2po', 'LPL', 0),
  (345, 'lpl-s2po', 'LPL', 0),
  (346, 'lpl-s2po', 'LPL', 0),
  (347, 'lpl-s2po', 'LPL', 0),
  (348, 'lpl-s2po', 'LPL', 0),
  (349, 'lpl-s2po', 'LPL', 0),
  (350, 'lpl-s2po', 'LPL', 0),
  (351, 'lpl-s2po', 'LPL', 0),
  (352, 'lpl-s3', 'LPL', 0),
  (353, 'lpl-s3', 'LPL', 0),
  (354, 'lpl-s3', 'LPL', 0),
  (355, 'lpl-s3', 'LPL', 0),
  (356, 'lpl-s3', 'LPL', 0),
  (357, 'lpl-s3', 'LPL', 0),
  (358, 'lpl-s3', 'LPL', 0),
  (359, 'lpl-s3', 'LPL', 0),
  (360, 'lpl-s3', 'LPL', 0),
  (361, 'lpl-s3', 'LPL', 0),
  (362, 'lpl-s3', 'LPL', 0),
  (363, 'lpl-s3', 'LPL', 0),
  (364, 'lpl-s3', 'LPL', 0),
  (365, 'lpl-s3', 'LPL', 0),
  (366, 'lpl-s3', 'LPL', 0),
  (367, 'lpl-s3', 'LPL', 0),
  (368, 'lpl-s3', 'LPL', 0),
  (369, 'lpl-s3', 'LPL', 0),
  (370, 'lpl-s3', 'LPL', 0),
  (371, 'lpl-s3', 'LPL', 0),
  (372, 'lpl-s3', 'LPL', 0),
  (373, 'lpl-s3', 'LPL', 0),
  (374, 'lpl-s3', 'LPL', 0),
  (375, 'lpl-s3', 'LPL', 0),
  (376, 'lpl-s3', 'LPL', 0),
  (377, 'lpl-s3', 'LPL', 0),
  (378, 'lpl-s3', 'LPL', 0),
  (379, 'lpl-s3', 'LPL', 0),
  (380, 'lpl-s3', 'LPL', 0),
  (381, 'lpl-s3', 'LPL', 0),
  (382, 'lpl-s3', 'LPL', 0),
  (383, 'lpl-s3', 'LPL', 0),
  (384, 'lpl-s3', 'LPL', 0),
  (385, 'lpl-s3', 'LPL', 0),
  (386, 'lpl-s3', 'LPL', 0),
  (387, 'lpl-s3', 'LPL', 0),
  (388, 'lpl-s3', 'LPL', 0),
  (389, 'lpl-s3', 'LPL', 0),
  (390, 'lpl-s3', 'LPL', 0),
  (391, 'lpl-s3', 'LPL', 0),
  (392, 'lpl-s3', 'LPL', 0),
  (393, 'lpl-s3', 'LPL', 0),
  (394, 'lpl-s3', 'LPL', 0),
  (395, 'lpl-s3', 'LPL', 0),
  (396, 'lpl-s3', 'LPL', 0),
  (397, 'lpl-s3', 'LPL', 0),
  (398, 'lpl-s3', 'LPL', 0),
  (399, 'lpl-s3', 'LPL', 0),
  (400, 'lpl-s3', 'LPL', 0),
  (401, 'lpl-s3', 'LPL', 0),
  (402, 'lpl-s3', 'LPL', 0),
  (403, 'lpl-s3', 'LPL', 0),
  (404, 'lpl-s3', 'LPL', 0),
  (405, 'lpl-s3', 'LPL', 0),
  (406, 'lpl-s3', 'LPL', 0),
  (407, 'lpl-s3', 'LPL', 0),
  (408, 'lpl-s3', 'LPL', 0),
  (409, 'lpl-s3', 'LPL', 0),
  (410, 'lpl-s3', 'LPL', 0),
  (411, 'lpl-s3', 'LPL', 0),
  (412, 'lpl-s3', 'LPL', 0),
  (413, 'lpl-s3', 'LPL', 0),
  (414, 'lpl-s3', 'LPL', 0),
  (415, 'lpl-s3', 'LPL', 0),
  (416, 'lpl-s3', 'LPL', 0),
  (417, 'lpl-s3', 'LPL', 0),
  (418, 'lpl-s3', 'LPL', 0),
  (419, 'lpl-s3', 'LPL', 0),
  (420, 'lpl-gf', 'LPL', 0),
  (421, 'lpl-gf', 'LPL', 0),
  (422, 'lpl-gf', 'LPL', 0),
  (423, 'lpl-gf', 'LPL', 0),
  (424, 'lpl-gf', 'LPL', 0),
  (425, 'lpl-gf', 'LPL', 0),
  (426, 'lpl-gf', 'LPL', 0),
  (427, 'lpl-gf', 'LPL', 0),
  (428, 'lpl-gf', 'LPL', 0),
  (429, 'lpl-gf', 'LPL', 0),
  (430, 'lpl-gf', 'LPL', 0),
  (431, 'lpl-gf', 'LPL', 0),
  (432, 'lpl-gf', 'LPL', 0),
  (433, 'lpl-gf', 'LPL', 0),
  (434, 'lpl-rf', 'LPL', 0),
  (435, 'lpl-rf', 'LPL', 0),
  (436, 'lpl-rf', 'LPL', 0),
  (437, 'lec-versus', 'LEC', 0),
  (438, 'lec-versus', 'LEC', 0),
  (439, 'lec-versus', 'LEC', 0),
  (440, 'lec-versus', 'LEC', 0),
  (441, 'lec-versus', 'LEC', 0),
  (442, 'lec-versus', 'LEC', 0),
  (443, 'lec-versus', 'LEC', 0),
  (444, 'lec-versus', 'LEC', 0),
  (445, 'lec-versus', 'LEC', 0),
  (446, 'lec-versus', 'LEC', 0),
  (447, 'lec-versus', 'LEC', 0),
  (448, 'lec-versus', 'LEC', 0),
  (449, 'lec-versus', 'LEC', 0),
  (450, 'lec-versus', 'LEC', 0),
  (451, 'lec-versus', 'LEC', 0),
  (452, 'lec-versus', 'LEC', 0),
  (453, 'lec-versus', 'LEC', 0),
  (454, 'lec-versus', 'LEC', 0),
  (455, 'lec-versus', 'LEC', 0),
  (456, 'lec-versus', 'LEC', 0),
  (457, 'lec-versus', 'LEC', 0),
  (458, 'lec-versus', 'LEC', 0),
  (459, 'lec-versus', 'LEC', 0),
  (460, 'lec-versus', 'LEC', 0),
  (461, 'lec-versus', 'LEC', 0),
  (462, 'lec-versus', 'LEC', 0),
  (463, 'lec-versus', 'LEC', 0),
  (464, 'lec-versus', 'LEC', 0),
  (465, 'lec-versus', 'LEC', 0),
  (466, 'lec-versus', 'LEC', 0),
  (467, 'lec-versus', 'LEC', 0),
  (468, 'lec-versus', 'LEC', 0),
  (469, 'lec-versus', 'LEC', 0),
  (470, 'lec-versus', 'LEC', 0),
  (471, 'lec-versus', 'LEC', 0),
  (472, 'lec-versus', 'LEC', 0),
  (473, 'lec-versus', 'LEC', 0),
  (474, 'lec-versus', 'LEC', 0),
  (475, 'lec-versus', 'LEC', 0),
  (476, 'lec-versus', 'LEC', 0),
  (477, 'lec-versus', 'LEC', 0),
  (478, 'lec-versus', 'LEC', 0),
  (479, 'lec-versus', 'LEC', 0),
  (480, 'lec-versus', 'LEC', 0),
  (481, 'lec-versus', 'LEC', 0),
  (482, 'lec-versus', 'LEC', 0),
  (483, 'lec-versus', 'LEC', 0),
  (484, 'lec-versus', 'LEC', 0),
  (485, 'lec-versus', 'LEC', 0),
  (486, 'lec-versus', 'LEC', 0),
  (487, 'lec-versus', 'LEC', 0),
  (488, 'lec-versus', 'LEC', 0),
  (489, 'lec-versus', 'LEC', 0),
  (490, 'lec-versus', 'LEC', 0),
  (491, 'lec-versus', 'LEC', 0),
  (492, 'lec-versus', 'LEC', 0),
  (493, 'lec-versus', 'LEC', 0),
  (494, 'lec-versus', 'LEC', 0),
  (495, 'lec-versus', 'LEC', 0),
  (496, 'lec-versus', 'LEC', 0),
  (497, 'lec-versus', 'LEC', 0),
  (498, 'lec-versus', 'LEC', 0),
  (499, 'lec-versus', 'LEC', 0),
  (500, 'lec-versus', 'LEC', 0),
  (501, 'lec-versus', 'LEC', 0),
  (502, 'lec-versus', 'LEC', 0),
  (503, 'lec-versuspo', 'LEC', 0),
  (504, 'lec-versuspo', 'LEC', 0),
  (505, 'lec-versuspo', 'LEC', 0),
  (506, 'lec-versuspo', 'LEC', 0),
  (507, 'lec-versuspo', 'LEC', 0),
  (508, 'lec-versuspo', 'LEC', 0),
  (509, 'lec-versuspo', 'LEC', 0),
  (510, 'lec-versuspo', 'LEC', 0),
  (511, 'lec-versuspo', 'LEC', 0),
  (512, 'lec-versuspo', 'LEC', 0),
  (513, 'lec-versuspo', 'LEC', 0),
  (514, 'lec-versuspo', 'LEC', 0),
  (515, 'lec-versuspo', 'LEC', 0),
  (516, 'lec-versuspo', 'LEC', 0),
  (517, 'lec-spring', 'LEC', 0),
  (518, 'lec-spring', 'LEC', 0),
  (519, 'lec-spring', 'LEC', 0),
  (520, 'lec-spring', 'LEC', 0),
  (521, 'lec-spring', 'LEC', 0),
  (522, 'lec-spring', 'LEC', 0),
  (523, 'lec-spring', 'LEC', 0),
  (524, 'lec-spring', 'LEC', 0),
  (525, 'lec-spring', 'LEC', 0),
  (526, 'lec-spring', 'LEC', 0),
  (527, 'lec-spring', 'LEC', 0),
  (528, 'lec-spring', 'LEC', 0),
  (529, 'lec-spring', 'LEC', 0),
  (530, 'lec-spring', 'LEC', 0),
  (531, 'lec-spring', 'LEC', 0),
  (532, 'lec-spring', 'LEC', 0),
  (533, 'lec-spring', 'LEC', 0),
  (534, 'lec-spring', 'LEC', 0),
  (535, 'lec-spring', 'LEC', 0),
  (536, 'lec-spring', 'LEC', 0),
  (537, 'lec-spring', 'LEC', 0),
  (538, 'lec-spring', 'LEC', 0),
  (539, 'lec-spring', 'LEC', 0),
  (540, 'lec-spring', 'LEC', 0),
  (541, 'lec-spring', 'LEC', 0),
  (542, 'lec-spring', 'LEC', 0),
  (543, 'lec-spring', 'LEC', 0),
  (544, 'lec-spring', 'LEC', 0),
  (545, 'lec-spring', 'LEC', 0),
  (546, 'lec-spring', 'LEC', 0),
  (547, 'lec-spring', 'LEC', 0),
  (548, 'lec-spring', 'LEC', 0),
  (549, 'lec-spring', 'LEC', 0),
  (550, 'lec-spring', 'LEC', 0),
  (551, 'lec-spring', 'LEC', 0),
  (552, 'lec-spring', 'LEC', 0),
  (553, 'lec-spring', 'LEC', 0),
  (554, 'lec-spring', 'LEC', 0),
  (555, 'lec-spring', 'LEC', 0),
  (556, 'lec-spring', 'LEC', 0),
  (557, 'lec-spring', 'LEC', 0),
  (558, 'lec-spring', 'LEC', 0),
  (559, 'lec-spring', 'LEC', 0),
  (560, 'lec-spring', 'LEC', 0),
  (561, 'lec-spring', 'LEC', 0),
  (562, 'lec-springpo', 'LEC', 0),
  (563, 'lec-springpo', 'LEC', 0),
  (564, 'lec-springpo', 'LEC', 0),
  (565, 'lec-springpo', 'LEC', 0),
  (566, 'lec-springpo', 'LEC', 0),
  (567, 'lec-springpo', 'LEC', 0),
  (568, 'lec-springpo', 'LEC', 0),
  (569, 'lec-springpo', 'LEC', 0),
  (570, 'lec-summer', 'LEC', 0),
  (571, 'lec-summer', 'LEC', 0),
  (572, 'lec-summer', 'LEC', 0),
  (573, 'lec-summer', 'LEC', 0),
  (574, 'lec-summer', 'LEC', 0),
  (575, 'lec-summer', 'LEC', 0),
  (576, 'lec-summer', 'LEC', 0),
  (577, 'lec-summer', 'LEC', 0),
  (578, 'lec-summer', 'LEC', 0),
  (579, 'lec-summer', 'LEC', 0),
  (580, 'lec-summer', 'LEC', 0),
  (581, 'lec-summer', 'LEC', 0),
  (582, 'lec-summer', 'LEC', 0),
  (583, 'lec-summer', 'LEC', 0),
  (584, 'lec-summer', 'LEC', 0),
  (585, 'lec-summer', 'LEC', 0),
  (586, 'lec-summer', 'LEC', 0),
  (587, 'lec-summer', 'LEC', 0),
  (588, 'lec-summer', 'LEC', 0),
  (589, 'lec-summer', 'LEC', 0),
  (590, 'lec-summer', 'LEC', 0),
  (591, 'lec-summer', 'LEC', 0),
  (592, 'lec-summer', 'LEC', 0),
  (593, 'lec-summer', 'LEC', 0),
  (594, 'lec-summer', 'LEC', 0),
  (595, 'lec-summer', 'LEC', 0),
  (596, 'lec-summer', 'LEC', 0),
  (597, 'lec-summer', 'LEC', 0),
  (598, 'lec-summer', 'LEC', 0),
  (599, 'lec-summer', 'LEC', 0),
  (600, 'lec-summer', 'LEC', 0),
  (601, 'lec-summer', 'LEC', 0),
  (602, 'lec-summer', 'LEC', 0),
  (603, 'lec-summer', 'LEC', 0),
  (604, 'lec-summer', 'LEC', 0),
  (605, 'lec-summer', 'LEC', 0),
  (606, 'lec-summer', 'LEC', 0),
  (607, 'lec-summer', 'LEC', 0),
  (608, 'lec-summer', 'LEC', 0),
  (609, 'lec-summer', 'LEC', 0),
  (610, 'lec-summer', 'LEC', 0),
  (611, 'lec-summer', 'LEC', 0),
  (612, 'lec-summer', 'LEC', 0),
  (613, 'lec-summer', 'LEC', 0),
  (614, 'lec-summer', 'LEC', 0),
  (615, 'lec-summerpo', 'LEC', 0),
  (616, 'lec-summerpo', 'LEC', 0),
  (617, 'lec-summerpo', 'LEC', 0),
  (618, 'lec-summerpo', 'LEC', 0),
  (619, 'lec-summerpo', 'LEC', 0),
  (620, 'lec-summerpo', 'LEC', 0),
  (621, 'lec-summerpo', 'LEC', 0),
  (622, 'lec-summerpo', 'LEC', 0),
  (623, 'lcs-lockin', 'LCS', 0),
  (624, 'lcs-lockin', 'LCS', 0),
  (625, 'lcs-lockin', 'LCS', 0),
  (626, 'lcs-lockin', 'LCS', 0),
  (627, 'lcs-lockin', 'LCS', 0),
  (628, 'lcs-lockin', 'LCS', 0),
  (629, 'lcs-lockin', 'LCS', 0),
  (630, 'lcs-lockin', 'LCS', 0),
  (631, 'lcs-lockin', 'LCS', 0),
  (632, 'lcs-lockin', 'LCS', 0),
  (633, 'lcs-lockin', 'LCS', 0),
  (634, 'lcs-lockin', 'LCS', 0),
  (635, 'lcs-lockin', 'LCS', 0),
  (636, 'lcs-lockin', 'LCS', 0),
  (637, 'lcs-lockin', 'LCS', 0),
  (638, 'lcs-lockin', 'LCS', 0),
  (639, 'lcs-lockin', 'LCS', 0),
  (640, 'lcs-lockin', 'LCS', 0),
  (641, 'lcs-lockin', 'LCS', 0),
  (642, 'lcs-lockin', 'LCS', 0),
  (643, 'lcs-lockin', 'LCS', 0),
  (644, 'lcs-spring', 'LCS', 0),
  (645, 'lcs-spring', 'LCS', 0),
  (646, 'lcs-spring', 'LCS', 0),
  (647, 'lcs-spring', 'LCS', 0),
  (648, 'lcs-spring', 'LCS', 0),
  (649, 'lcs-spring', 'LCS', 0),
  (650, 'lcs-spring', 'LCS', 0),
  (651, 'lcs-spring', 'LCS', 0),
  (652, 'lcs-spring', 'LCS', 0),
  (653, 'lcs-spring', 'LCS', 0),
  (654, 'lcs-spring', 'LCS', 0),
  (655, 'lcs-spring', 'LCS', 0),
  (656, 'lcs-spring', 'LCS', 0),
  (657, 'lcs-spring', 'LCS', 0),
  (658, 'lcs-spring', 'LCS', 0),
  (659, 'lcs-spring', 'LCS', 0),
  (660, 'lcs-spring', 'LCS', 0),
  (661, 'lcs-spring', 'LCS', 0),
  (662, 'lcs-spring', 'LCS', 0),
  (663, 'lcs-spring', 'LCS', 0),
  (664, 'lcs-spring', 'LCS', 0),
  (665, 'lcs-spring', 'LCS', 0),
  (666, 'lcs-spring', 'LCS', 0),
  (667, 'lcs-spring', 'LCS', 0),
  (668, 'lcs-spring', 'LCS', 0),
  (669, 'lcs-spring', 'LCS', 0),
  (670, 'lcs-spring', 'LCS', 0),
  (671, 'lcs-spring', 'LCS', 0),
  (672, 'lcs-springpo', 'LCS', 0),
  (673, 'lcs-springpo', 'LCS', 0),
  (674, 'lcs-springpo', 'LCS', 0),
  (675, 'lcs-springpo', 'LCS', 0),
  (676, 'lcs-springpo', 'LCS', 0),
  (677, 'lcs-springpo', 'LCS', 0),
  (678, 'lcs-springpo', 'LCS', 0),
  (679, 'lcs-springpo', 'LCS', 0),
  (680, 'lcs-summer', 'LCS', 0),
  (681, 'lcs-summer', 'LCS', 0),
  (682, 'lcs-summer', 'LCS', 0),
  (683, 'lcs-summer', 'LCS', 0),
  (684, 'lcs-summer', 'LCS', 0),
  (685, 'lcs-summer', 'LCS', 0),
  (686, 'lcs-summer', 'LCS', 0),
  (687, 'lcs-summer', 'LCS', 0),
  (688, 'lcs-summer', 'LCS', 0),
  (689, 'lcs-summer', 'LCS', 0),
  (690, 'lcs-summer', 'LCS', 0),
  (691, 'lcs-summer', 'LCS', 0),
  (692, 'lcs-summer', 'LCS', 0),
  (693, 'lcs-summer', 'LCS', 0),
  (694, 'lcs-summer', 'LCS', 0),
  (695, 'lcs-summer', 'LCS', 0),
  (696, 'lcs-summer', 'LCS', 0),
  (697, 'lcs-summer', 'LCS', 0),
  (698, 'lcs-summer', 'LCS', 0),
  (699, 'lcs-summer', 'LCS', 0),
  (700, 'lcs-summer', 'LCS', 0),
  (701, 'lcs-summer', 'LCS', 0),
  (702, 'lcs-summer', 'LCS', 0),
  (703, 'lcs-summer', 'LCS', 0),
  (704, 'lcs-summer', 'LCS', 0),
  (705, 'lcs-summer', 'LCS', 0),
  (706, 'lcs-summer', 'LCS', 0),
  (707, 'lcs-summer', 'LCS', 0),
  (708, 'lcs-summerpo', 'LCS', 0),
  (709, 'lcs-summerpo', 'LCS', 0),
  (710, 'lcs-summerpo', 'LCS', 0),
  (711, 'lcs-summerpo', 'LCS', 0),
  (712, 'lcs-summerpo', 'LCS', 0),
  (713, 'lcs-summerpo', 'LCS', 0),
  (714, 'lcs-summerpo', 'LCS', 0),
  (715, 'lcs-summerpo', 'LCS', 0),
  (716, 'lcs-summerpo', 'LCS', 0),
  (717, 'lcs-summerpo', 'LCS', 0),
  (718, 'first-stand', 'INTL', 0),
  (719, 'first-stand', 'INTL', 0),
  (720, 'first-stand', 'INTL', 0),
  (721, 'first-stand', 'INTL', 0),
  (722, 'first-stand', 'INTL', 0),
  (723, 'first-stand', 'INTL', 0),
  (724, 'first-stand', 'INTL', 0),
  (725, 'first-stand', 'INTL', 0),
  (726, 'first-stand', 'INTL', 0),
  (727, 'first-stand', 'INTL', 0),
  (728, 'first-stand', 'INTL', 0),
  (729, 'first-stand', 'INTL', 0),
  (730, 'first-stand', 'INTL', 0),
  (731, 'msi', 'INTL', 0),
  (732, 'msi', 'INTL', 0),
  (733, 'msi', 'INTL', 0),
  (734, 'msi', 'INTL', 0),
  (735, 'msi', 'INTL', 0),
  (736, 'msi', 'INTL', 0),
  (737, 'msi', 'INTL', 0),
  (738, 'msi', 'INTL', 0),
  (739, 'msi', 'INTL', 0),
  (740, 'msi', 'INTL', 0),
  (741, 'msi', 'INTL', 0),
  (742, 'msi', 'INTL', 0),
  (743, 'msi', 'INTL', 0),
  (744, 'msi', 'INTL', 0),
  (745, 'msi', 'INTL', 0),
  (746, 'msi', 'INTL', 0),
  (747, 'msi', 'INTL', 0),
  (748, 'msi', 'INTL', 0),
  (749, 'msi', 'INTL', 0),
  (750, 'msi', 'INTL', 0),
  (751, 'ewc', 'INTL', 0),
  (752, 'ewc', 'INTL', 0),
  (753, 'ewc', 'INTL', 0),
  (754, 'ewc', 'INTL', 0),
  (755, 'ewc', 'INTL', 0),
  (756, 'ewc', 'INTL', 0),
  (757, 'ewc', 'INTL', 0),
  (758, 'ewc', 'INTL', 0),
  (759, 'ewc', 'INTL', 0),
  (760, 'ewc', 'INTL', 0),
  (761, 'ewc', 'INTL', 0),
  (762, 'ewc', 'INTL', 0),
  (763, 'ewc', 'INTL', 0),
  (764, 'ewc', 'INTL', 0),
  (765, 'ewc', 'INTL', 0),
  (766, 'ewc', 'INTL', 0),
  (767, 'ewc', 'INTL', 0),
  (768, 'ewc', 'INTL', 0),
  (769, 'ewc', 'INTL', 0),
  (770, 'ewc', 'INTL', 0),
  (771, 'ewc', 'INTL', 0),
  (772, 'ewc', 'INTL', 0),
  (773, 'ewc', 'INTL', 0),
  (774, 'ewc', 'INTL', 0),
  (775, 'ewc', 'INTL', 0),
  (776, 'ewc', 'INTL', 0),
  (777, 'ewc', 'INTL', 0),
  (778, 'ewc', 'INTL', 0),
  (779, 'worlds-playin', 'INTL', 1),
  (780, 'worlds-playin', 'INTL', 1),
  (781, 'worlds-playin', 'INTL', 1),
  (782, 'worlds-playin', 'INTL', 1),
  (783, 'worlds-playin', 'INTL', 1),
  (784, 'worlds-playin', 'INTL', 1),
  (785, 'worlds', 'INTL', 0),
  (786, 'worlds', 'INTL', 0),
  (787, 'worlds', 'INTL', 0),
  (788, 'worlds', 'INTL', 0),
  (789, 'worlds', 'INTL', 0),
  (790, 'worlds', 'INTL', 0),
  (791, 'worlds', 'INTL', 0),
  (792, 'worlds', 'INTL', 0),
  (793, 'worlds', 'INTL', 0),
  (794, 'worlds', 'INTL', 0),
  (795, 'worlds', 'INTL', 0),
  (796, 'worlds', 'INTL', 0),
  (797, 'worlds', 'INTL', 0),
  (798, 'worlds', 'INTL', 0),
  (799, 'worlds', 'INTL', 0),
  (800, 'worlds', 'INTL', 0),
  (801, 'worlds', 'INTL', 0),
  (802, 'worlds', 'INTL', 0),
  (803, 'worlds', 'INTL', 0),
  (804, 'worlds', 'INTL', 0),
  (805, 'worlds', 'INTL', 0),
  (806, 'worlds', 'INTL', 0),
  (807, 'worlds', 'INTL', 0),
  (808, 'worlds', 'INTL', 0),
  (809, 'worlds', 'INTL', 0),
  (810, 'worlds', 'INTL', 0),
  (811, 'worlds', 'INTL', 0),
  (812, 'worlds', 'INTL', 0),
  (813, 'worlds', 'INTL', 0),
  (814, 'worlds', 'INTL', 0),
  (815, 'worlds', 'INTL', 0),
  (816, 'worlds', 'INTL', 0),
  (817, 'worlds', 'INTL', 0),
  (818, 'worlds', 'INTL', 0),
  (819, 'worlds', 'INTL', 0),
  (820, 'worlds', 'INTL', 0),
  (821, 'worlds', 'INTL', 0),
  (822, 'worlds', 'INTL', 0),
  (823, 'worlds', 'INTL', 0),
  (824, 'worlds', 'INTL', 0),
  (825, 'kespa', 'LCK', 0),
  (826, 'kespa', 'LCK', 0),
  (827, 'kespa', 'LCK', 0),
  (828, 'kespa', 'LCK', 0),
  (829, 'kespa', 'LCK', 0),
  (830, 'kespa', 'LCK', 0),
  (831, 'kespa', 'LCK', 0),
  (832, 'kespa', 'LCK', 0),
  (833, 'kespa', 'LCK', 0),
  (834, 'kespa', 'LCK', 0),
  (835, 'kespa', 'LCK', 0),
  (836, 'kespa', 'LCK', 0),
  (837, 'kespa', 'LCK', 0),
  (838, 'kespa', 'LCK', 0),
  (839, 'kespa', 'LCK', 0),
  (840, 'kespa', 'LCK', 0),
  (841, 'kespa', 'LCK', 0),
  (842, 'kespa', 'LCK', 0),
  (843, 'kespa', 'LCK', 0),
  (844, 'kespa', 'LCK', 0),
  (845, 'kespa', 'LCK', 0),
  (846, 'kespa', 'LCK', 0),
  (847, 'kespa', 'LCK', 0),
  (848, 'kespa', 'LCK', 0),
  (849, 'kespa', 'LCK', 0),
  (850, 'kespa', 'LCK', 0),
  (851, 'kespa', 'LCK', 0),
  (852, 'kespa', 'LCK', 0),
  (853, 'kespa', 'LCK', 0),
  (854, 'kespa', 'LCK', 0),
  (855, 'kespa', 'LCK', 0),
  (856, 'kespa', 'LCK', 0),
  (857, 'kespa', 'LCK', 0),
  (858, 'kespa', 'LCK', 0),
  (859, 'kespa', 'LCK', 0),
  (860, 'kespa', 'LCK', 0),
  (861, 'kespa', 'LCK', 0),
  (862, 'kespa', 'LCK', 0)
on conflict (n) do update set base = excluded.base, league = excluded.league, dropped = excluded.dropped;

insert into public.fz_prize_tbl (kind, i, coins, prot) values
  ('regular', 0, 50000, 2),
  ('regular', 1, 35000, 1),
  ('regular', 2, 25000, 1),
  ('regular', 3, 15000, 0),
  ('regular', 4, 8000, 0),
  ('playoffs', 0, 80000, 3),
  ('playoffs', 1, 50000, 2),
  ('playoffs', 2, 30000, 1),
  ('playoffs', 3, 20000, 1),
  ('playoffs', 4, 20000, 1),
  ('event', 0, 40000, 2),
  ('event', 1, 25000, 1),
  ('event', 2, 15000, 0),
  ('event', 3, 10000, 0),
  ('event', 4, 10000, 0),
  ('intl', 0, 150000, 5),
  ('intl', 1, 100000, 3),
  ('intl', 2, 60000, 2),
  ('intl', 3, 30000, 1),
  ('intl', 4, 30000, 1),
  ('qual', 0, 30000, 1),
  ('qual', 1, 20000, 1),
  ('qual', 2, 15000, 0),
  ('qual', 3, 10000, 0),
  ('qual', 4, 10000, 0)
on conflict (kind, i) do update set coins = excluded.coins, prot = excluded.prot;

insert into public.fz_pack_n (id, n, bulk) values
  ('start-TOP', 1, ''),
  ('start-JGL', 1, ''),
  ('start-MID', 1, ''),
  ('start-BOT', 1, ''),
  ('start-SUP', 1, ''),
  ('rookie', 3, 'pro'),
  ('pro', 5, 'plus'),
  ('role', 3, ''),
  ('league', 5, ''),
  ('plus', 5, ''),
  ('highlight', 3, ''),
  ('scout', 3, ''),
  ('mega', 12, ''),
  ('pickup', 3, ''),
  ('staff-start', 3, ''),
  ('staff', 1, ''),
  ('staff-field', 1, ''),
  ('staff-prem', 3, ''),
  ('icon-sure', 1, ''),
  ('worlds', 1, ''),
  ('msi', 1, ''),
  ('elite-pick', 3, ''),
  ('adm-top50', 1, ''),
  ('adm-top100', 1, ''),
  ('adm-top200', 1, ''),
  ('adm-top1000', 1, ''),
  ('adm-icon', 1, ''),
  ('mat', 3, ''),
  ('mat-gold', 1, ''),
  ('icon-pick', 3, ''),
  ('rs27', 1, ''),
  ('rs27-85', 1, ''),
  ('rs27-pick', 3, ''),
  ('rs-up', 3, '')
on conflict (id) do update set n = excluded.n, bulk = excluded.bulk;

insert into public.fz_tmpl_league (league, teams) values
  ('LCK', 10),
  ('LPL', 14),
  ('LEC', 10),
  ('LCS', 8)
on conflict (league) do update set teams = excluded.teams;


-- ============================================================================
-- 20261223000000_fz_verify.sql
-- ============================================================================
-- LM 27 판타지 서버 검증 (2.0.4 · 카드 단계 전): 경기 · 대회 · 스크림 보상 · 카드 기록 · 판매 · 교환 · 강화 · 미션
--   기준 데이터(카드 목록 · 대회 · 경기 자리 · 보상표 · 팩 장수)는 20261223000001_fz_seed.sql (node tools/fz-seed.js로 만든다)
--   1) 경기 보상 fz_match_reward: 경기 번호가 그 해 일정에 실제로 있는 자리인지 · 내 리그(또는 국제대회) 경기인지 · 한 해에 한 팀이 치를 수 있는 경기 수 안인지 확인
--      승패는 경기 계산이 브라우저라 서버가 알 수 없다 → 이긴 경기 수가 경기 수를 넘지 않게만 (금액은 승 6,000 · 패 2,000 그대로)
--   2) 대회 보상 fz_prize: 대회 번호가 실제 대회인지 · 내 리그(또는 국제)인지 · 대회마다 한 번 · 금액과 보호권은 서버 보상표로 계산
--   3) 스크림 보상 fz_scrim: 승패 수가 실제 경기 방식(1 · 3 · 5판)에 맞는지 · 하루 30번까지 · 금액은 서버가 계산
--   4) 카드 기록 fz_cards: 서버가 '받을 수 있는 카드 수'(팩 · 보상 · 승리 재료로 늘어난다)를 세고, 그 안에서만 카드를 기록한다. 카드는 서버 목록에 있는 카드만
--      판매 fz_sell: 서버에 기록된 내 카드만 · 판매가는 서버가 계산 (기본 OVR은 서버 목록 · 강화 단계는 서버 기록)
--   5) 교환 fz_trade: 서버에 기록된 내 RS27 카드만 · 교환표는 서버
--   6) 강화 fz_up: 성공 확률을 서버가 계산하고 결과도 서버가 정한다 (재료 · 보호권도 서버에서 빠진다)
--   7) 미션 fz_ev_claim: 서버 기록(경기 · 승리 · 팩 · 강화 · 출석)으로 진행을 세어 조건을 채운 미션만 보상
--   팩에서 나온 카드가 무엇인지(확률)는 아직 브라우저가 정한다 — 카드 수와 카드 종류(서버 목록에 있는지)만 확인 (카드 단계에서 서버 뽑기로)
-- 적용: SQL Editor에 통째로 붙여 실행 (all-in-one.sql 안에 순서대로 들어 있다)

alter table public.fz_wallet add column if not exists league text;
alter table public.fz_wallet add column if not exists quota int not null default 8;     -- 더 기록할 수 있는 카드 수 (새 판타지 = 스타터 8장)
alter table public.fz_wallet add column if not exists cards_in boolean not null default false;   -- 세이브 카드를 처음 옮겼나

create table if not exists public.fz_cards (
  uid uuid not null references auth.users (id) on delete cascade, cuid int not null, cid text not null, kind text not null,
  ovr int not null, dev int not null default 0, lv int not null default 0 check (lv between 0 and 10), st text not null default 'own',
  at timestamptz not null default now(), primary key (uid, cuid)
);
create table if not exists public.fz_matches (uid uuid not null, mid text not null, yr int not null, won boolean not null, at timestamptz not null default now(), primary key (uid, mid));
create table if not exists public.fz_ups (id bigint generated always as identity primary key, uid uuid not null, at timestamptz not null default now(), cuid int, chance numeric, ok boolean);
create table if not exists public.fz_pack_log (id bigint generated always as identity primary key, uid uuid not null, at timestamptz not null default now(), pack text not null, n int not null default 1, src text not null default '');
create index if not exists fz_ups_uid on public.fz_ups (uid, at); create index if not exists fz_pack_log_uid on public.fz_pack_log (uid, at);
alter table public.fz_cards enable row level security; alter table public.fz_matches enable row level security;
alter table public.fz_ups enable row level security; alter table public.fz_pack_log enable row level security;
revoke all on public.fz_cards, public.fz_matches, public.fz_ups, public.fz_pack_log from anon, authenticated;

-- 미션 조건 수(n)를 이벤트 정의에 (js FzEvent와 같게)
update public.fz_events set
  daily = '[{"k":"play","n":1,"tok":10},{"k":"win","n":1,"tok":10},{"k":"pack","n":1,"tok":10},{"k":"up","n":1,"tok":10},{"k":"all","pack":"rs27"}]',
  weekly = '[{"k":"days","n":5,"tok":50},{"k":"win","n":10,"tok":50},{"k":"pack","n":10,"tok":30},{"k":"all","pack":"rs27-85"}]' where id = 'rs27';
update public.fz_events set
  daily = '[{"k":"play","n":1,"tok":1},{"k":"win","n":1,"tok":1},{"k":"pack","n":1,"tok":1},{"k":"up","n":1,"tok":1},{"k":"all","tok":2}]',
  weekly = '[{"k":"days","n":5,"tok":5},{"k":"win","n":10,"tok":3},{"k":"pack","n":10,"tok":3},{"k":"all","tok":5}]' where id = 'puz';

-- ---------- 공통 ----------
create or replace function public.fz_u() returns uuid language plpgsql stable as $$ begin if auth.uid() is null then raise exception '로그인이 필요합니다'; end if; return auth.uid(); end $$;
-- 코인 더하기 (안에서만)
create or replace function public.fz_coins_add(p_uid uuid, p_a bigint, p_reason text, p_ref text) returns bigint
language plpgsql security definer set search_path = public as $$
declare c bigint;
begin
  perform fz_wallet_get(50000);
  update fz_wallet set coins = coins + p_a, updated_at = now() where uid = p_uid returning coins into c;
  insert into fz_ledger (uid, reason, ref, amount, bal) values (p_uid, p_reason, left(p_ref, 200), p_a, c);
  return c;
end $$;
-- 팩을 받았다: 카드 기록 한도 + 팩 기록 (미션 '팩 열기')
create or replace function public.fz_pack_got(p_uid uuid, p_pack text, p_cnt int, p_src text) returns void
language plpgsql security definer set search_path = public as $$
declare n int; bn text; bn_n int := 0;
begin
  select pn.n, pn.bulk into n, bn from fz_pack_n pn where pn.id = split_part(p_pack, ':', 1);
  n := coalesce(n, 3);
  if p_cnt = 10 and coalesce(bn, '') <> '' then select pn.n into bn_n from fz_pack_n pn where pn.id = bn; end if;   -- 10개 묶음 보너스 팩
  update fz_wallet set quota = quota + n * p_cnt + coalesce(bn_n, 0) where uid = p_uid;
  insert into fz_pack_log (uid, pack, n, src) values (p_uid, p_pack, p_cnt, p_src);
end $$;
do $$ begin
  revoke all on function public.fz_coins_add(uuid, bigint, text, text), public.fz_pack_got(uuid, text, int, text) from public, anon, authenticated;
end $$;

-- 내 리그 (판타지 팀의 리그 — 경기 · 대회 보상 확인에 쓴다). 새 판타지 전에는 한 번만 정한다
create or replace function public.fz_league(p_league text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform fz_wallet_get(50000);
  if p_league in ('LCK', 'LPL', 'LEC', 'LCS') then update fz_wallet set league = p_league where uid = fz_u() and league is null; end if;
end $$;

-- 새 판타지: 코인 50,000 · 카드 기록 비우기 · 스타터 8장 · 리그 다시
create or replace function public.fz_wallet_reset() returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); n int;
begin
  insert into fz_wallet (uid, coins) values (u, 50000) on conflict (uid) do update set coins = 50000, updated_at = now();
  update fz_wallet set quota = 8, league = null, cards_in = true where uid = u;
  update fz_cards set st = 'reset' where uid = u and st = 'own';
  delete from fz_cards where uid = u and st = 'reset';
  insert into fz_ledger (uid, reason, ref, amount, bal) values (u, 'reset', '', 0, 50000);
  select count(*) into n from fz_ledger where uid = u and reason = 'reset' and at > now() - interval '1 day';
  if n > 3 then perform sec_flag(u, null, 'wallet_reset_many', 1, jsonb_build_object('n', n)); end if;
  return jsonb_build_object('ok', true, 'coins', 50000);
end $$;

-- ---------- 1) 경기 보상 ----------
--   p_mid: '2027-m123' (해 · 경기 자리 번호). 같은 경기는 한 번
create or replace function public.fz_match_reward(p_mid text, p_won boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); W fz_wallet; my int; sn int; S fz_tmpl_slot; cap int; got int; wins int; c bigint; bad text := ''; y0 int;
begin
  perform fz_wallet_get(50000); select * into W from fz_wallet where uid = u;
  if p_mid !~ '^\d{4}-m\d+$' then bad := '경기 번호 형식';
  else
    my := split_part(p_mid, '-m', 1)::int; sn := split_part(p_mid, '-m', 2)::int;
    select * into S from fz_tmpl_slot where fz_tmpl_slot.n = sn;
    y0 := extract(year from W.created_at at time zone 'Asia/Seoul')::int + 1;   -- 판타지 첫 시즌
    if S.n is null or S.dropped = 1 then bad := '없는 경기 자리';
    elsif W.league is not null and S.league not in (W.league, 'INTL') then bad := '다른 리그 경기';
    elsif my < y0 - 1 or my > y0 + 1 + floor(extract(epoch from now() - W.created_at) / 7200) then bad := '진행할 수 없는 해';   -- 2시간에 한 시즌보다 빠를 수 없다
    end if;
  end if;
  if bad = '' then
    select greatest(ceil(2.0 * count(*) / greatest(coalesce((select teams from fz_tmpl_league where league = coalesce(W.league, 'LCK')), 10), 2))::int, 1) + 40 into cap
      from fz_tmpl_slot where league = coalesce(W.league, 'LCK') and dropped = 0;   -- 리그 경기 몫 + 국제대회 여유
    select count(*), count(*) filter (where won) into got, wins from fz_matches where uid = u and fz_matches.yr = my;
    if got >= cap then bad := '한 해 경기 수를 넘음'; end if;
  end if;
  if bad <> '' then
    perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:match', 'ref', p_mid, 'why', bad));
    return jsonb_build_object('ok', false, 'msg', bad);
  end if;
  insert into fz_matches (uid, mid, yr, won) values (u, p_mid, my, p_won) on conflict do nothing;
  if not found then return jsonb_build_object('ok', true, 'dup', true, 'coins', W.coins); end if;
  c := fz_coins_add(u, case when p_won then 6000 else 2000 end, 'match', p_mid);
  if p_won then update fz_wallet set quota = quota + 1 where uid = u; end if;   -- 승리 재료 카드 1장
  return jsonb_build_object('ok', true, 'coins', c);
end $$;

-- ---------- 2) 대회 보상 ----------
--   p_ev: '2027:lck-cup', p_place: 순위, p_n: 참가 팀 수. 금액 · 보호권 · 우승 보상 팩은 서버 보상표로
create or replace function public.fz_prize(p_ev text, p_place int, p_n int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); W fz_wallet; E fz_tmpl_ev; pi int; T fz_prize_tbl; c bigint; bad text := '';
begin
  perform fz_wallet_get(50000); select * into W from fz_wallet where uid = u;
  select * into E from fz_tmpl_ev where base = split_part(p_ev, ':', 2);
  if p_ev !~ '^\d{4}:' or E.base is null then bad := '없는 대회';
  elsif W.league is not null and E.league not in (W.league, 'INTL') then bad := '다른 리그 대회';
  elsif p_place < 1 or p_n < 2 or p_place > p_n then bad := '순위';
  end if;
  if bad <> '' then perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:prize', 'ref', p_ev, 'why', bad)); return jsonb_build_object('ok', false, 'msg', bad); end if;
  if exists (select 1 from fz_ledger where uid = u and reason = 'prize' and ref = p_ev) then return jsonb_build_object('ok', true, 'dup', true, 'coins', W.coins); end if;
  pi := case when p_place = 1 then 0 when p_place = 2 then 1 when p_place <= 4 then 2 when p_place <= ceil(p_n / 2.0) then 3 else 4 end;
  select * into T from fz_prize_tbl where kind = E.prize_kind and fz_prize_tbl.i = pi;
  if T.kind is null then select * into T from fz_prize_tbl where kind = 'event' and fz_prize_tbl.i = pi; end if;
  c := fz_coins_add(u, T.coins, 'prize', p_ev);
  if T.prot > 0 then perform fz_bal_add(u, 'prot', T.prot, 'prot_prize', p_ev); end if;
  if p_place = 1 and E.champ <> '' then perform fz_pack_got(u, E.champ, 1, 'prize'); end if;
  return jsonb_build_object('ok', true, 'coins', c, 'add', T.coins, 'prot', T.prot, 'gift', case when p_place = 1 then nullif(E.champ, '') end,
    'protBal', (select amt from fz_bal where uid = u and cur = 'prot'));
end $$;

-- ---------- 3) 스크림 보상 (승 800 · 패 300) ----------
create or replace function public.fz_scrim(p_id text, p_w int, p_l int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); c bigint; n int; ok boolean;
begin
  ok := (p_w, p_l) in ((1, 0), (0, 1), (2, 0), (2, 1), (0, 2), (1, 2), (3, 0), (3, 1), (3, 2), (0, 3), (1, 3), (2, 3));
  select count(*) into n from fz_ledger where uid = u and reason = 'scrim' and at > now() - interval '1 day';
  if not ok or n >= 30 or coalesce(p_id, '') = '' then
    perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:scrim', 'ref', p_id, 'w', p_w, 'l', p_l, 'why', case when not ok then '승패 수' else '스크림이 너무 많음' end));
    return '{"ok": false, "msg": "스크림 보상을 받을 수 없습니다"}';
  end if;
  if exists (select 1 from fz_ledger where uid = u and reason = 'scrim' and ref = p_id) then return '{"ok": true, "dup": true}'; end if;
  c := fz_coins_add(u, p_w * 800 + p_l * 300, 'scrim', p_id);
  return jsonb_build_object('ok', true, 'coins', c);
end $$;

-- ---------- 4) 카드 기록 · 판매 ----------
--   p_cards: [{ u: 카드 번호, id: 카드 id, k: 'live'|'icon'|'rs'|'staff'|'mat' }] — 한도 안에서 서버 목록에 있는 카드만 기록
create or replace function public.fz_cards_add(p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); x jsonb; P fz_pool; q int; okn int := 0; bad jsonb := '[]';
begin
  perform fz_wallet_get(50000);
  for x in select * from jsonb_array_elements(coalesce(p_cards, '[]')) loop
    select quota into q from fz_wallet where uid = u for update;
    select * into P from fz_pool where id = x ->> 'id' and kind = x ->> 'k';
    if P.id is null then bad := bad || jsonb_build_object('u', x -> 'u', 'why', '없는 카드');
    elsif q < 1 then bad := bad || jsonb_build_object('u', x -> 'u', 'why', '받을 수 있는 카드 수를 넘음');
    elsif exists (select 1 from fz_cards where uid = u and cuid = (x ->> 'u')::int) then null;   -- 이미 기록 (다시 보내도 괜찮게)
    else
      insert into fz_cards (uid, cuid, cid, kind, ovr, dev) values (u, (x ->> 'u')::int, P.id, P.kind, P.ovr, P.dev);
      update fz_wallet set quota = quota - 1 where uid = u; okn := okn + 1;
    end if;
  end loop;
  if jsonb_array_length(bad) > 0 then perform sec_flag(u, null, 'bad_card', 1, jsonb_build_object('board', 'wallet:cards', 'bad', bad)); end if;
  return jsonb_build_object('ok', jsonb_array_length(bad) = 0, 'added', okn, 'bad', bad, 'quota', (select quota from fz_wallet where uid = u));
end $$;

-- 처음 한 번: 세이브의 카드를 그대로 옮긴다 (많으면 의심 기록 — 관리자가 판단)
create or replace function public.fz_cards_migrate(p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); x jsonb; P fz_pool; n int := 0; ic int := 0;
begin
  perform fz_wallet_get(50000);
  if (select cards_in from fz_wallet where uid = u) then return '{"ok": true, "dup": true}'; end if;
  for x in select * from jsonb_array_elements(coalesce(p_cards, '[]')) loop
    select * into P from fz_pool where id = x ->> 'id' and kind = x ->> 'k';
    insert into fz_cards (uid, cuid, cid, kind, ovr, dev, lv) values (u, (x ->> 'u')::int, x ->> 'id', coalesce(P.kind, x ->> 'k'),
      coalesce(P.ovr, least(coalesce((x ->> 'o')::int, 60), 99)), coalesce(P.dev, 0), least(greatest(coalesce((x ->> 'lv')::int, 0), 0), 10)) on conflict do nothing;
    n := n + 1; if x ->> 'k' = 'icon' then ic := ic + 1; end if;
  end loop;
  update fz_wallet set cards_in = true, quota = 0 where uid = u;   -- 옮긴 뒤로는 새로 받는 것(팩 · 보상)만큼만
  if n > 500 or ic > 20 then perform sec_flag(u, null, 'wallet_migrate_big', 1, jsonb_build_object('cards', n, 'icons', ic)); end if;
  return jsonb_build_object('ok', true, 'n', n);
end $$;

-- 판매가 (js Fantasy.SELL과 같은 식): 재료는 등급별 · 선수 카드는 2^((기본 OVR + 강화 OVR − 60) / 6) × 100 (100 단위 반올림 · 최소 100)
create or replace function public.fz_price(p_kind text, p_cid text, p_ovr int, p_lv int) returns bigint language sql immutable as $$
  select case when p_kind = 'mat' then case split_part(p_cid, '-', 2) when 'bronze' then 1000 when 'silver' then 2000 when 'gold' then 3500 when 'dia' then 6000 else 500 end
    else greatest(100, round(power(2, (p_ovr + (array[0, 2, 4, 6, 8, 11, 13, 15, 18, 21, 25])[p_lv + 1] - 60) / 6.0)) * 100)::bigint end $$;

create or replace function public.fz_sell(p_cuids int[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); s bigint := 0; n int := 0; c bigint; bad int;
begin
  select count(*) into bad from unnest(p_cuids) x where not exists (select 1 from fz_cards where uid = u and cuid = x and st = 'own');
  if bad > 0 or coalesce(array_length(p_cuids, 1), 0) = 0 then
    perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:sell', 'n', array_length(p_cuids, 1), 'missing', bad, 'why', '서버에 없는 카드 판매'));
    return jsonb_build_object('ok', false, 'msg', '서버에 기록되지 않은 카드는 팔 수 없습니다', 'missing', bad);
  end if;
  select coalesce(sum(fz_price(kind, cid, ovr, lv)), 0), count(*) into s, n from fz_cards where uid = u and cuid = any (p_cuids) and st = 'own';
  update fz_cards set st = 'sold' where uid = u and cuid = any (p_cuids) and st = 'own';
  c := fz_coins_add(u, s, 'sell', n || '|' || md5(array_to_string(p_cuids, ',')));
  return jsonb_build_object('ok', true, 'add', s, 'coins', c);
end $$;

-- ---------- 5) RS27 교환 ----------
create or replace function public.fz_trade(p_cuid int, p_how text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); K fz_cards; E fz_events; tr jsonb; tk int; pr int;
begin
  select * into K from fz_cards where uid = u and cuid = p_cuid and st = 'own';
  select * into E from fz_events where id = 'rs27';
  if K.cuid is null or K.kind <> 'rs' then
    perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:trade', 'cuid', p_cuid, 'why', '서버에 없는 RS27 카드'));
    return '{"ok": false, "msg": "서버에 기록되지 않은 카드는 교환할 수 없습니다"}';
  end if;
  select value into tr from jsonb_array_elements(E.trade) where K.ovr >= (value ->> 0)::int order by (value ->> 0)::int desc limit 1;
  tk := (tr ->> 1)::int; pr := (tr ->> 2)::int;
  if p_how = 'tok' and fz_rday() between E.from_d and E.until_d then
    update fz_cards set st = 'traded' where uid = u and cuid = p_cuid;
    perform fz_bal_add(u, E.cur, tk, 'ev_trade', 'rs27:' || p_cuid);
    return jsonb_build_object('ok', true, 'tok', tk, 'bal', (select amt from fz_bal where uid = u and cur = E.cur));
  elsif p_how = 'prot' and pr > 0 then
    update fz_cards set st = 'traded' where uid = u and cuid = p_cuid;
    perform fz_bal_add(u, 'prot', pr, 'ev_trade', 'rs27:' || p_cuid);
    return jsonb_build_object('ok', true, 'prot', pr, 'protBal', (select amt from fz_bal where uid = u and cur = 'prot'));
  end if;
  return '{"ok": false, "msg": "교환할 수 없습니다"}';
end $$;

-- ---------- 6) 강화 (js Fantasy.fill · gauge · chance와 같은 식 · 결과는 서버 난수) ----------
--   p_mats: 재료 카드 번호(1~3장) · p_guard: 보호권 쓰기 · p_staff: 배치한 코치 카드 번호(육성 보너스)
create or replace function public.fz_up(p_cuid int, p_mats int[], p_guard boolean, p_staff int[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); T fz_cards; M fz_cards; g numeric := 0; need int; d int; mul numeric; ch numeric; ok boolean; keep boolean := false; lv0 int; lv1 int; prot boolean := false;
  RATE int[] := array[0, 100, 95, 90, 80, 70, 55, 45, 35, 25, 15]; STEP int[] := array[0, 0, 0, 0, 1, 1, 2, 2, 3, 4, 5];
begin
  select * into T from fz_cards where uid = u and cuid = p_cuid and st = 'own';
  if T.cuid is null or T.kind in ('mat', 'staff') or T.lv >= 10 or coalesce(array_length(p_mats, 1), 0) not between 1 and 3 or p_cuid = any (p_mats)
     or (select count(distinct x) from unnest(p_mats) x) <> array_length(p_mats, 1)
     or exists (select 1 from unnest(p_mats) x where not exists (select 1 from fz_cards where uid = u and cuid = x and st = 'own' and kind <> 'staff')) then
    perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:up', 'cuid', p_cuid, 'mats', p_mats, 'why', '서버에 없는 카드로 강화'));
    return '{"ok": false, "err": true, "msg": "서버에 기록되지 않은 카드로는 강화할 수 없습니다"}';
  end if;
  lv0 := T.lv; need := least(95, T.ovr) + STEP[lv0 + 2];
  for M in select * from fz_cards where uid = u and cuid = any (p_mats) loop
    d := greatest(-11, M.ovr + case when M.cid = T.cid then 5 else 0 end - need);
    g := g + case when d >= 0 then least(50, 34 + 2 * d) else round(34 * power(0.8, -d) * 10) / 10 end;
  end loop;
  g := least(100, round(g * 10) / 10);
  select 1 + coalesce(sum(greatest(0, dev - 8)), 0) * 0.005 into mul from fz_cards where uid = u and cuid = any (coalesce(p_staff[1:3], '{}')) and st = 'own' and kind = 'staff';
  ch := least(100, g * RATE[lv0 + 2] / 100 * mul);
  ok := random() * 100 < ch;
  if p_guard and lv0 > 0 then prot := fz_bal_add(u, 'prot', -1, 'prot_use', p_cuid || ':' || lv0); end if;   -- 보호권은 성공 · 실패 모두 1장 (지금 게임과 같음)
  keep := not ok and prot;
  lv1 := case when ok then lv0 + 1 when keep then lv0 else greatest(0, lv0 - 1) end;
  update fz_cards set lv = lv1 where uid = u and cuid = p_cuid;
  update fz_cards set st = 'used' where uid = u and cuid = any (p_mats);
  insert into fz_ups (uid, cuid, chance, ok) values (u, p_cuid, ch, ok);
  return jsonb_build_object('ok', true, 'success', ok, 'keep', keep, 'lv', lv1, 'chance', ch, 'prot', (select amt from fz_bal where uid = u and cur = 'prot'));
end $$;

-- ---------- 7) 미션: 서버 기록으로 진행을 센다 ----------
create or replace function public.fz_ev_progress(p_uid uuid, p_ev text, p_k text, p_kind text) returns int
language plpgsql stable security definer set search_path = public as $$
declare t0 timestamptz; t1 timestamptz;
begin
  if p_kind = 'd' then t0 := ((fz_rday()::timestamp + interval '10 hours') at time zone 'Asia/Seoul'); t1 := t0 + interval '1 day';
  else t0 := fz_week_at(); t1 := t0 + interval '7 days'; end if;
  return case p_k
    when 'play' then (select count(*) from fz_matches where uid = p_uid and at >= t0 and at < t1)
    when 'win' then (select count(*) from fz_matches where uid = p_uid and won and at >= t0 and at < t1)
    when 'pack' then (select coalesce(sum(n), 0) from fz_pack_log where uid = p_uid and at >= t0 and at < t1)
    when 'up' then (select count(*) from fz_ups where uid = p_uid and at >= t0 and at < t1)
    when 'days' then (select count(distinct period) from fz_ev_claims c where c.uid = p_uid and c.ev = p_ev and c.kind = 'd' and c.period >= fz_week()
      and c.idx = (select jsonb_array_length(daily) - 1 from fz_events where id = p_ev))
    else 0 end;
end $$;
revoke all on function public.fz_ev_progress(uuid, text, text, text) from public, anon, authenticated;

create or replace function public.fz_ev_claim(p_ev text, p_kind text, p_idx int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); E fz_events; L jsonb; m jsonb; k text := case when p_kind = 'daily' then 'd' else 'w' end; per date; n int; have int;
begin
  select * into E from fz_events where id = p_ev;
  if E.id is null or fz_rday() < E.from_d or fz_rday() > E.until_d then return '{"ok": false, "msg": "진행 중인 이벤트가 아닙니다"}'; end if;
  L := case when k = 'd' then E.daily else E.weekly end; m := L -> p_idx;
  if m is null then return '{"ok": false, "msg": "없는 미션입니다"}'; end if;
  per := case when k = 'd' then fz_rday() else fz_week() end;
  if m ->> 'k' = 'all' then
    select count(*) into n from fz_ev_claims where uid = u and ev = p_ev and kind = k and period = per and idx <> p_idx;
    if n < jsonb_array_length(L) - 1 then return '{"ok": false, "msg": "다른 미션을 먼저 받아야 합니다"}'; end if;
  else
    have := fz_ev_progress(u, p_ev, m ->> 'k', k);
    if have < coalesce((m ->> 'n')::int, 1) then return jsonb_build_object('ok', false, 'msg', format('서버 기록으로는 아직 조건을 채우지 않았어요 (%s / %s)', have, coalesce((m ->> 'n')::int, 1))); end if;
  end if;
  insert into fz_ev_claims (uid, ev, kind, period, idx) values (u, p_ev, k, per, p_idx) on conflict do nothing;
  if not found then return jsonb_build_object('ok', false, 'dup', true, 'msg', '이미 받은 보상입니다'); end if;
  if coalesce((m ->> 'tok')::int, 0) > 0 then perform fz_bal_add(u, E.cur, (m ->> 'tok')::int, 'ev_claim', p_ev || ':' || k || ':' || per || ':' || p_idx); end if;
  if m ->> 'pack' is not null then perform fz_pack_got(u, m ->> 'pack', 1, 'ev_claim'); end if;
  return jsonb_build_object('ok', true, 'tok', coalesce((m ->> 'tok')::int, 0), 'pack', m ->> 'pack', 'bal', (select amt from fz_bal where uid = u and cur = E.cur));
end $$;

-- 팩을 주는 다른 곳들도 카드 한도 · 팩 기록에 (이벤트 상점 · 퍼즐 보상)
create or replace function public.fz_ev_buy(p_ev text, p_item text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); E fz_events; it jsonb; per text; mx int; n int;
begin
  select * into E from fz_events where id = p_ev;
  if E.id is null or fz_rday() < E.from_d or fz_rday() > E.until_d then return '{"ok": false, "msg": "이벤트가 끝났습니다"}'; end if;
  select value into it from jsonb_array_elements(E.shop) where value ->> 'id' = p_item;
  if it is null then return '{"ok": false, "msg": "없는 상품입니다"}'; end if;
  per := case when coalesce((it ->> 'once')::int, 0) > 0 then 'once' else fz_week()::text end;
  mx := coalesce(nullif((it ->> 'once')::int, 0), (it ->> 'lim')::int, 999);
  select coalesce(max(b.n), 0) into n from fz_ev_buys b where b.uid = u and b.ev = p_ev and b.item = p_item and b.period = per;
  if n >= mx then return jsonb_build_object('ok', false, 'msg', case when per = 'once' then '이벤트 기간 한도를 다 썼습니다' else '이번 주 한도를 다 썼습니다 (월요일 0시에 초기화)' end); end if;
  if not fz_bal_add(u, E.cur, -(it ->> 'tok')::int, 'ev_buy', p_ev || ':' || p_item) then return '{"ok": false, "msg": "이벤트 토큰이 부족합니다"}'; end if;
  insert into fz_ev_buys (uid, ev, item, period, n) values (u, p_ev, p_item, per, 1) on conflict (uid, ev, item, period) do update set n = fz_ev_buys.n + 1;
  if coalesce((it ->> 'prot')::int, 0) > 0 then perform fz_bal_add(u, 'prot', (it ->> 'prot')::int, 'ev_buy', p_ev || ':' || p_item); end if;
  if it ->> 'pack' is not null then perform fz_pack_got(u, it ->> 'pack', 1, 'ev_buy'); end if;
  return jsonb_build_object('ok', true, 'pack', it ->> 'pack', 'prot', (it ->> 'prot')::int, 'bal', (select amt from fz_bal where uid = u and cur = E.cur),
    'protBal', (select amt from fz_bal where uid = u and cur = 'prot'));
end $$;

-- 팩 구매(fz_coin 'pack')가 성공하면 카드 한도 · 팩 기록 (트리거)
create or replace function public.fz_ledger_pack() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.cur = 'coin' and new.reason = 'pack' then perform fz_pack_got(new.uid, split_part(new.ref, ':', 1), coalesce(nullif(split_part(new.ref, ':', 2), '')::int, 1), 'buy'); end if;
  if new.cur = 'coin' and new.reason = 'reset' then null; end if;
  return null;
end $$;
drop trigger if exists fz_ledger_pack on public.fz_ledger;
drop trigger if exists fz_ledger_pack on public.fz_ledger;
create trigger fz_ledger_pack after insert on public.fz_ledger for each row execute function public.fz_ledger_pack();

-- 퍼즐 완성 보상 팩도 카드 한도에
create or replace function public.fz_puz_claim(p_b text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); P fz_puzzle; bi int; i int; done boolean := true; pk text; n int;
begin
  select * into P from fz_puzzle where uid = u for update; if P.uid is null then return '{"ok": false}'; end if;
  if coalesce((P.rew ->> p_b)::int, 0) > 0 then return '{"ok": false, "msg": "이미 받은 보상입니다"}'; end if;
  if p_b = 'sp' then
    for i in 1 .. 4 loop if coalesce((P.have ->> ('4-' || i))::int, 0) = 0 then done := false; end if; end loop;
    if not done then return '{"ok": false, "msg": "아직 완성하지 않았습니다"}'; end if;
    update fz_puzzle set rew = jsonb_set(rew, '{sp}', '1'), updated_at = now() where uid = u;
    perform fz_pack_got(u, 'rs-up', 2, 'puzzle');
    return jsonb_build_object('ok', true, 'pack', 'rs-up', 'n', 2);
  end if;
  bi := p_b::int; if bi not between 0 and 2 then return '{"ok": false}'; end if;
  for i in 1 .. 9 loop if coalesce((P.have ->> ((bi + 1) || '-' || i))::int, 0) = 0 then done := false; end if; end loop;
  if not done then return '{"ok": false, "msg": "아직 완성하지 않았습니다"}'; end if;
  pk := (array['rookie', 'role:TOP', 'role:MID'])[bi + 1]; n := (array[10, 1, 1])[bi + 1];
  update fz_puzzle set rew = jsonb_set(rew, array[p_b], '1'), have = jsonb_set(have, array['4-' || (bi + 2)], '1'), updated_at = now() where uid = u;
  perform fz_pack_got(u, pk, n, 'puzzle');
  return jsonb_build_object('ok', true, 'pack', pk, 'n', n);
end $$;

-- 예전 통로 닫기: 경기 · 대회 · 스크림 · 판매 · 이벤트 전환은 위 함수로만 (fz_coin으로 오면 거절) · 보호권은 fz_prize · fz_up · 상점 · 교환으로만
create or replace function public.fz_coin(p_reason text, p_amount bigint, p_ref text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); r text := left(coalesce(p_reason, ''), 20); a bigint := coalesce(p_amount, 0); ref text := left(coalesce(p_ref, ''), 200);
  c bigint; bad text := ''; today date := lm_today(); n int; pr bigint; lm int; k int; lid bigint;
begin
  perform fz_wallet_get(50000);
  select coins into c from fz_wallet where uid = u for update;
  if r = 'daily' then if a not in (200, 400) or ref not in (today::text, (today - 1)::text) then bad := '일일보상 날짜 · 금액'; end if;
  elsif r = 'coupon' then
    select coins into pr from fz_coupons where hash = ref and (from_d is null or today >= from_d) and (until_d is null or today <= until_d);
    if pr is null or a <> pr then bad := '쿠폰'; end if;
  elsif r = 'dup' then bad := '예전 통로';   -- 퍼즐 중복 코인은 서버 뽑기(fz_puz_pull)가 직접 준다
  elsif r = 'pack' then
    select price, fz_prices.lim into pr, lm from fz_prices where pack = split_part(ref, ':', 1);
    k := coalesce(nullif(split_part(ref, ':', 2), '')::int, 1);
    if pr is null or k not in (1, 10) or -a <> pr * (case when k = 10 then 9 else 1 end) then bad := '팩 가격';
    elsif lm is not null then
      select count(*) into n from fz_ledger where uid = u and cur = 'coin' and reason = 'pack' and split_part(fz_ledger.ref, ':', 1) = split_part(p_ref, ':', 1) and at >= fz_week_at();
      if n >= lm then return jsonb_build_object('ok', false, 'coins', c, 'msg', '이번 주 구매 한도를 다 썼습니다 (월요일 0시에 초기화)'); end if;
    end if;
  elsif r = 'token' then if -a not in (600, 1800, 2900, 5850) then bad := '토큰 가격'; end if;
  elsif r in ('match', 'prize', 'scrim', 'sell', 'event') then bad := '예전 통로';
  else bad := '모르는 이유';
  end if;
  if bad = '' and a < 0 and c + a < 0 then return jsonb_build_object('ok', false, 'coins', c, 'msg', '코인이 부족합니다'); end if;
  if bad <> '' then
    perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:' || r, 'reason', r, 'amount', a, 'ref', ref, 'why', bad));
    return jsonb_build_object('ok', false, 'coins', c, 'msg', bad);
  end if;
  insert into fz_ledger (uid, reason, ref, amount, bal) values (u, r, ref, a, c + a) on conflict do nothing returning fz_ledger.id into lid;
  if lid is null then return jsonb_build_object('ok', true, 'dup', true, 'coins', c); end if;
  update fz_wallet set coins = c + a, updated_at = now() where uid = u;
  return jsonb_build_object('ok', true, 'coins', c + a);
end $$;
create or replace function public.fz_prot(p_reason text, p_n int, p_ref text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
begin return jsonb_build_object('ok', false, 'msg', '예전 통로', 'prot', (select amt from fz_bal where uid = fz_u() and cur = 'prot')); end $$;
create or replace function public.fz_ev_trade(p_ev text, p_ovr int, p_how text) returns jsonb
language plpgsql security definer set search_path = public as $$ begin return '{"ok": false, "msg": "예전 통로"}'; end $$;

-- 화면 맞추기에 카드 기록 · 한도도 (fz_state를 감싼다)
create or replace function public.fz_state2() returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u();
begin
  return fz_state() || jsonb_build_object('cardsIn', (select cards_in from fz_wallet where uid = u), 'quota', (select quota from fz_wallet where uid = u),
    'league', (select league from fz_wallet where uid = u),
    'cards', coalesce((select jsonb_object_agg(cuid, jsonb_build_object('lv', lv, 'st', st)) from fz_cards where uid = u and st = 'own'), '{}'::jsonb));
end $$;

do $$ declare f text; begin
  foreach f in array array['fz_league(text)', 'fz_wallet_reset()', 'fz_match_reward(text, boolean)', 'fz_prize(text, int, int)', 'fz_scrim(text, int, int)', 'fz_cards_add(jsonb)',
    'fz_cards_migrate(jsonb)', 'fz_sell(int[])', 'fz_trade(int, text)', 'fz_up(int, int[], boolean, int[])', 'fz_ev_claim(text, text, int)', 'fz_ev_buy(text, text)',
    'fz_puz_claim(text)', 'fz_coin(text, bigint, text)', 'fz_prot(text, int, text)', 'fz_ev_trade(text, int, text)', 'fz_state2()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;


-- ============================================================================
-- 20261224000000_fz_draw.sql
-- ============================================================================
-- LM 27 판타지 서버 팩 뽑기 · 구단 가치 랭킹 (2.0.4)
--   팩(상점 · 보상 · 미션 · 퍼즐 · 승리 재료 · 스타터)에서 나오는 카드를 서버가 뽑고 바로 서버 카드 기록에 넣는다
--   확률 · 천장 · 픽업 · 스카우트는 js/packs.js(odds · open)와 같은 식 — 기준(카드 목록 · 팩 정의)은 20261223000001_fz_seed.sql
--   픽업 2명은 서버가 주마다(실제 시간 월요일 0시) 정한다. 천장 · 스카우트 대기도 서버에
--   받을 수 있는 팩(보상 · 미션 · 퍼즐 · 승리 재료 · 스타터)은 서버가 fz_ent에 쌓아 두고, 열 때 하나씩 쓴다
--   판타지 구단 가치 랭킹은 서버 카드 기록으로 서버가 계산한다
-- 적용: all-in-one.sql 안에 순서대로 (20261223000000_fz_verify.sql 다음)

alter table public.fz_wallet add column if not exists pity_e int not null default 0;
alter table public.fz_wallet add column if not exists pity_i int not null default 0;
alter table public.fz_wallet add column if not exists pity_p int not null default 0;
alter table public.fz_wallet add column if not exists next_cuid int not null default 1;
alter table public.fz_wallet add column if not exists scout jsonb;
alter table public.fz_wallet add column if not exists lucky text;
create table if not exists public.fz_ent (uid uuid not null references auth.users (id) on delete cascade, pack text not null, n int not null default 0 check (n >= 0), primary key (uid, pack));
alter table public.fz_ent enable row level security;
revoke all on public.fz_ent from anon, authenticated;

-- 주 번호 (js FzSrv.weekNo와 같음 — 한국 시간 월요일 0시)
create or replace function public.fz_week_no() returns int language sql stable as $$ select floor((floor(extract(epoch from now() + interval '9 hours') / 86400) + 3) / 7)::int $$;
-- 이번 주 픽업 2명: 현역 OVR 88+ 중 (주 번호로 섞어) 앞 2명
create or replace function public.fz_pickups() returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from (select id from fz_pool where kind = 'live' and ovr >= 88 order by md5(id || ':' || fz_week_no()) limit 2) t $$;

-- 팩 정의 + 고르기 ('role:TOP' = 탑 고정 라인 팩 · choose: role/league/field)
create or replace function public.fz_spec(p_pack text, p_choose text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare pid text := split_part(p_pack, ':', 1); fx text := nullif(split_part(p_pack, ':', 2), ''); s jsonb; ch text := coalesce(fx, p_choose);
begin
  select spec into s from fz_pack_spec where fz_pack_spec.id = pid; if s is null then return null; end if;
  if s ->> 'choose' = 'role' then s := s || jsonb_build_object('role', coalesce(case when ch in ('TOP', 'JGL', 'MID', 'BOT', 'SUP') then ch end, 'MID'));
  elsif s ->> 'choose' = 'league' then s := s || jsonb_build_object('league', coalesce(case when ch in ('LCK', 'LPL', 'LEC', 'LCS') then ch end, 'LCK'));
  elsif s ->> 'choose' = 'field' then s := s || jsonb_build_object('field', coalesce(case when ch in ('draft', 'manage', 'tactic', 'develop') then ch end, 'draft')); end if;
  return s || jsonb_build_object('id', pid);
end $$;

-- 카드 1장 뽑기 (js Packs.odds + draw): 무게 = (ICON ×0.1) × (2군 ×CL_W) × (픽업 ×pickup) × (90+ ×eMul) × (RS ×rsMul) / (1 + e^((OVR − mid) / k))
create or replace function public.fz_pick(q jsonb, ups text[]) returns public.fz_pool language plpgsql volatile security definer set search_path = public as $$
declare rc fz_pool; tier text; r float; p float; clw float := (select v::text::float from fz_const where k = 'CL_W');
begin
  if q ? 'mat' then
    r := random(); tier := null;
    for tier, p in select key, value::text::float from jsonb_each(q -> 'mat') loop r := r - p; exit when r <= 0; end loop;
    select * into rc from fz_pool where kind = 'mat' and id like 'mat-' || tier || '-%' order by random() limit 1;
    return rc;
  end if;
  with L as (
    select * from fz_pool c where
      (case when (q ->> 'staff') is not null then c.kind = 'staff' when (q ->> 'iconOnly') is not null then c.kind = 'icon' when (q ->> 'rsOnly') is not null then c.kind = 'rs'
            when (q ->> 'live') is not null then c.kind = 'live' else c.kind in ('live', 'rs', 'icon') end)
      and (q ->> 'role' is null or c.role = q ->> 'role') and (q ->> 'league' is null or c.league = q ->> 'league')
      and (coalesce((q ->> 'min')::int, 0) = 0 or c.ovr >= (q ->> 'min')::int)
      and (q -> 'only' is null or c.id in (select jsonb_array_elements_text(q -> 'only')))
  ), W as (
    select L.*, case
      when (q ->> 'flat') is not null then 1.0
      when (q ->> 'top') is not null then case when L.kind <> 'staff' and L.id in (select id from L l2 where l2.kind <> 'staff' order by l2.ovr desc limit (q ->> 'top')::int) then 1.0 else 0 end
      else (case when L.kind = 'icon' and (q ->> 'iconOnly') is null then 0.1 else 1 end) * (case when L.cl = 1 then clw else 1 end)
        * (case when L.id = any (ups) then coalesce((q ->> 'pickup')::float, 3) else 1 end)
        * (case when L.kind <> 'icon' and L.ovr >= 90 then coalesce((q ->> 'eMul')::float, 1) else 1 end)
        * (case when L.kind = 'rs' then coalesce((q ->> 'rsMul')::float, 1) else 1 end)
        / (1 + exp(((case when q ? 'field' then 30 + coalesce((L.st ->> (q ->> 'field'))::float, 0) * 3.4 else L.ovr end) - (q ->> 'mid')::float) / (q ->> 'k')::float))
    end w from L
  )
  select id, kind, ovr, dev, role, league, cl, st into rc from W where w > 0 order by ln(random()) / w desc limit 1;
  return rc;
end $$;

-- 팩 하나 열기 (js Packs.open): 확정 칸(sure) · 천장(ELITE 120 · ICON 600 · 픽업 30) · 픽업 확정 · 스카우트 중복 없음
create or replace function public.fz_draw(p_uid uuid, p_pack text, p_choose text, p_extra jsonb default '{}') returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s jsonb := fz_spec(p_pack, p_choose) || coalesce(p_extra, '{}'); W fz_wallet; P jsonb := (select v from fz_const where k = 'PITY'); ups text[] := fz_pickups();
  q jsonb; out jsonb := '[]'; c fz_pool; i int; t int; force boolean; el boolean; pe int; pi int; pp int; n int;
begin
  if s is null then raise exception '없는 팩: %', p_pack; end if;
  select * into W from fz_wallet where uid = p_uid for update;
  pe := W.pity_e; pi := W.pity_i; pp := W.pity_p; n := coalesce((s ->> 'n')::int, 1);
  if s ? 'mat' then
    for i in 1 .. n loop c := fz_pick(s, ups); out := out || jsonb_build_object('id', c.id, 'k', c.kind, 'o', c.ovr); end loop;
    return out;
  end if;
  force := (s ->> 'pickup') is not null and pp >= (P ->> 'p')::int - 1;
  for i in 0 .. n - 1 loop
    q := s || jsonb_build_object('min', greatest(coalesce((s ->> 'min')::int, 0), coalesce((s -> 'sure' ->> i)::int, 0)));
    if (s ->> 'pity') is not null then
      if pi >= (P ->> 'i')::int - 1 then q := q || '{"iconOnly": 1, "min": 0}';
      elsif pe >= (P ->> 'e')::int - 1 then q := q || '{"min": 90}';
      elsif pe > (P ->> 'e')::int * .8 then q := q || jsonb_build_object('eMul', coalesce((s ->> 'eMul')::float, 1) + 4 * (pe - (P ->> 'e')::int * .8) / ((P ->> 'e')::int * .2));
      end if;
    end if;
    if force and i = 0 then q := q || jsonb_build_object('only', to_jsonb(ups), 'min', 0); end if;
    c := fz_pick(q, ups);
    if (s ->> 'scout') is not null then
      t := 0; while t < 30 and exists (select 1 from jsonb_array_elements(out) x where x ->> 'id' = c.id and (x ->> 'k' = 'icon') = (c.kind = 'icon')) loop c := fz_pick(q, ups); t := t + 1; end loop;
    end if;
    if c.id is null then continue; end if;
    out := out || jsonb_build_object('id', c.id, 'k', c.kind, 'o', c.ovr);
    if (s ->> 'pity') is not null then el := c.kind = 'icon' or c.ovr >= 90; pe := case when el then 0 else pe + 1 end; pi := case when c.kind = 'icon' then 0 else pi + 1 end; end if;
  end loop;
  if (s ->> 'pickup') is not null then pp := case when exists (select 1 from jsonb_array_elements(out) x where x ->> 'id' = any (ups)) then 0 else pp + 1 end; end if;
  update fz_wallet set pity_e = pe, pity_i = pi, pity_p = pp where uid = p_uid;
  if (s ->> 'scout') is null then select coalesce(jsonb_agg(x order by (x ->> 'o')::int desc), '[]') into out from jsonb_array_elements(out) x; end if;
  return out;
end $$;

-- 뽑은 카드를 서버 카드 기록에 넣고 번호를 붙인다
create or replace function public.fz_keep(p_uid uuid, p_cards jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare x jsonb; nx int; out jsonb := '[]'; P fz_pool;
begin
  for x in select * from jsonb_array_elements(p_cards) loop
    update fz_wallet set next_cuid = greatest(next_cuid, coalesce((select max(cuid) from fz_cards where uid = p_uid), 0) + 1) + 1 where uid = p_uid returning next_cuid - 1 into nx;
    select * into P from fz_pool where id = x ->> 'id' and kind = x ->> 'k';
    insert into fz_cards (uid, cuid, cid, kind, ovr, dev) values (p_uid, nx, P.id, P.kind, P.ovr, P.dev);
    out := out || (x || jsonb_build_object('u', nx));
  end loop;
  return out;
end $$;

do $$ begin
  revoke all on function public.fz_pick(jsonb, text[]), public.fz_draw(uuid, text, text, jsonb), public.fz_keep(uuid, jsonb), public.fz_spec(text, text) from public, anon, authenticated;
end $$;

-- 팩을 받을 수 있게 (보상 · 미션 · 퍼즐 · 상점 토큰 팩) — 사서 바로 여는 팩(src 'buy')은 쌓지 않는다
create or replace function public.fz_pack_got(p_uid uuid, p_pack text, p_cnt int, p_src text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into fz_pack_log (uid, pack, n, src) values (p_uid, p_pack, p_cnt, p_src);
  if p_src <> 'buy' then insert into fz_ent (uid, pack, n) values (p_uid, p_pack, p_cnt) on conflict (uid, pack) do update set n = fz_ent.n + excluded.n; end if;
end $$;
revoke all on function public.fz_pack_got(uuid, text, int, text) from public, anon, authenticated;

-- ---------- 상점에서 사서 열기 ----------
--   p_x: 1 또는 10 (10개 묶음은 9개 값 + 덤 팩). 스카우트는 3장을 서버에 맡겨 두고 fz_scout_pick으로 1장
create or replace function public.fz_open(p_pack text, p_choose text, p_x int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); pr bigint; d jsonb; cards jsonb := '[]'; i int; bn text; s jsonb;
begin
  if p_x not in (1, 10) then return '{"ok": false, "msg": "잘못된 개수"}'; end if;
  select price into pr from fz_prices where pack = p_pack; s := fz_spec(p_pack, p_choose);
  if pr is null or s is null then return '{"ok": false, "msg": "살 수 없는 팩입니다"}'; end if;
  if (s ->> 'scout') is not null and p_x <> 1 then return '{"ok": false, "msg": "스카우트 팩은 1개씩"}'; end if;
  if (s ->> 'scout') is not null and (select scout from fz_wallet where uid = u) is not null then return '{"ok": false, "msg": "먼저 고르지 않은 스카우트 카드를 고르세요"}'; end if;
  d := fz_coin('pack', -(pr * case when p_x = 10 then 9 else 1 end), p_pack || ':' || p_x);
  if not (d ->> 'ok')::boolean then return d; end if;
  for i in 1 .. p_x loop cards := cards || fz_draw(u, p_pack, p_choose); end loop;
  if p_x = 10 then select bulk into bn from fz_pack_n where id = p_pack; if coalesce(bn, '') <> '' then cards := cards || fz_draw(u, bn, null); end if;
    select coalesce(jsonb_agg(x order by (x ->> 'o')::int desc), '[]') into cards from jsonb_array_elements(cards) x; end if;
  if (s ->> 'scout') is not null then update fz_wallet set scout = jsonb_build_object('pack', p_pack, 'cards', cards) where uid = u; return jsonb_build_object('ok', true, 'scout', true, 'cards', cards, 'coins', d -> 'coins', 'pity', (select jsonb_build_object('e', pity_e, 'i', pity_i, 'p', pity_p) from fz_wallet where uid = u)); end if;
  return jsonb_build_object('ok', true, 'cards', fz_keep(u, cards), 'coins', d -> 'coins', 'pity', (select jsonb_build_object('e', pity_e, 'i', pity_i, 'p', pity_p) from fz_wallet where uid = u));
end $$;

-- ---------- 받은 팩 열기 (보상 · 미션 · 퍼즐 · 상점 토큰 팩 · 승리 재료 · 스타터) ----------
create or replace function public.fz_open_ent(p_pack text, p_n int default 1, p_choose text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); have int; cards jsonb := '[]'; i int; s jsonb := fz_spec(p_pack, p_choose); lk text;
begin
  if s is null or coalesce(p_n, 0) < 1 then return '{"ok": false, "msg": "없는 팩입니다"}'; end if;
  select n into have from fz_ent where uid = u and pack = p_pack for update;
  if coalesce(have, 0) < p_n then
    perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:ent', 'pack', p_pack, 'n', p_n, 'have', coalesce(have, 0), 'why', '받지 않은 팩 열기'));
    return '{"ok": false, "msg": "받지 않은 팩입니다"}';
  end if;
  if (s ->> 'scout') is not null and (select scout from fz_wallet where uid = u) is not null then return '{"ok": false, "msg": "먼저 고르지 않은 스카우트 카드를 고르세요"}'; end if;
  update fz_ent set n = n - p_n where uid = u and pack = p_pack;
  select lucky into lk from fz_wallet where uid = u;
  for i in 1 .. p_n loop
    if p_pack = 'start-' || lk then cards := cards || fz_draw(u, p_pack, null, '{"sure": [80]}');   -- 창단 행운 라인: 80+ 확정 (js Fantasy.open의 lucky)
    else cards := cards || fz_draw(u, p_pack, p_choose); end if;
  end loop;
  if (s ->> 'scout') is not null then update fz_wallet set scout = jsonb_build_object('pack', p_pack, 'cards', cards) where uid = u; return jsonb_build_object('ok', true, 'scout', true, 'cards', cards); end if;
  if p_n > 1 then select coalesce(jsonb_agg(x order by (x ->> 'o')::int desc), '[]') into cards from jsonb_array_elements(cards) x; end if;
  return jsonb_build_object('ok', true, 'cards', fz_keep(u, cards));
end $$;

-- 스카우트: 맡겨 둔 3장 중 1장
create or replace function public.fz_scout_pick(p_i int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); S jsonb; x jsonb;
begin
  select scout into S from fz_wallet where uid = u for update;
  if S is null or p_i not between 0 and jsonb_array_length(S -> 'cards') - 1 then return '{"ok": false, "msg": "고를 카드가 없습니다"}'; end if;
  x := S -> 'cards' -> p_i;
  update fz_wallet set scout = null where uid = u;
  return jsonb_build_object('ok', true, 'cards', fz_keep(u, jsonb_build_array(x)));
end $$;

-- ---------- 새 판타지: 스타터 팩 5 + 스태프 스타터 1 · 행운 라인(80+ 확정) · 천장 · 번호 처음부터 ----------
create or replace function public.fz_wallet_reset() returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); n int; lk text := (array['TOP', 'JGL', 'MID', 'BOT', 'SUP'])[1 + floor(random() * 5)::int];
begin
  insert into fz_wallet (uid, coins) values (u, 50000) on conflict (uid) do update set coins = 50000, updated_at = now();
  update fz_wallet set quota = 0, league = null, cards_in = true, pity_e = 0, pity_i = 0, pity_p = 0, next_cuid = 1, scout = null, lucky = lk where uid = u;
  delete from fz_cards where uid = u;
  delete from fz_ent where uid = u;
  insert into fz_ent (uid, pack, n) values (u, 'start-TOP', 1), (u, 'start-JGL', 1), (u, 'start-MID', 1), (u, 'start-BOT', 1), (u, 'start-SUP', 1), (u, 'staff-start', 1);
  insert into fz_ledger (uid, reason, ref, amount, bal) values (u, 'reset', '', 0, 50000);
  select count(*) into n from fz_ledger where uid = u and reason = 'reset' and at > now() - interval '1 day';
  if n > 3 then perform sec_flag(u, null, 'wallet_reset_many', 1, jsonb_build_object('n', n)); end if;
  return jsonb_build_object('ok', true, 'coins', 50000, 'lucky', lk);
end $$;

-- 승리 재료: 이긴 경기마다 재료 팩 1개를 받을 수 있게 (fz_match_reward를 감싼다)
create or replace function public.fz_match_win_ent() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.won then insert into fz_ent (uid, pack, n) values (new.uid, 'mat-win', 1) on conflict (uid, pack) do update set n = fz_ent.n + 1; end if;
  return null;
end $$;
drop trigger if exists fz_match_win_ent on public.fz_matches;
drop trigger if exists fz_match_win_ent on public.fz_matches;
create trigger fz_match_win_ent after insert on public.fz_matches for each row execute function public.fz_match_win_ent();

-- 예전 카드 기록 통로(브라우저가 카드를 보내던 것)는 닫는다 — 이제 카드는 서버가 뽑아 기록한다 (처음 옮기기 fz_cards_migrate만 남김)
create or replace function public.fz_cards_add(p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform sec_flag(fz_u(), null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:cards', 'n', jsonb_array_length(coalesce(p_cards, '[]')), 'why', '서버가 뽑지 않은 카드 기록'));
  return '{"ok": false, "msg": "카드는 서버가 뽑아 기록합니다"}';
end $$;
-- 처음 옮긴 뒤 번호가 겹치지 않게
create or replace function public.fz_cards_migrate(p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); x jsonb; P fz_pool; n int := 0; ic int := 0;
begin
  perform fz_wallet_get(50000);
  if (select cards_in from fz_wallet where uid = u) then return '{"ok": true, "dup": true}'; end if;
  for x in select * from jsonb_array_elements(coalesce(p_cards, '[]')) loop
    select * into P from fz_pool where id = x ->> 'id' and kind = x ->> 'k';
    insert into fz_cards (uid, cuid, cid, kind, ovr, dev, lv) values (u, (x ->> 'u')::int, x ->> 'id', coalesce(P.kind, x ->> 'k'),
      coalesce(P.ovr, least(coalesce((x ->> 'o')::int, 60), 99)), coalesce(P.dev, 0), least(greatest(coalesce((x ->> 'lv')::int, 0), 0), 10)) on conflict do nothing;
    n := n + 1; if x ->> 'k' = 'icon' then ic := ic + 1; end if;
  end loop;
  update fz_wallet set cards_in = true, quota = 0, next_cuid = coalesce((select max(cuid) from fz_cards where uid = u), 0) + 1 where uid = u;
  if n > 500 or ic > 20 then perform sec_flag(u, null, 'wallet_migrate_big', 1, jsonb_build_object('cards', n, 'icons', ic)); end if;
  return jsonb_build_object('ok', true, 'n', n);
end $$;

-- 화면 맞추기: 천장 · 픽업 · 받은 팩 · 스카우트 대기 · 행운 라인도
create or replace function public.fz_state3() returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u();
begin
  return fz_state2() || jsonb_build_object(
    'pity', (select jsonb_build_object('e', pity_e, 'i', pity_i, 'p', pity_p) from fz_wallet where uid = u),
    'pickups', to_jsonb(fz_pickups()), 'weekNo', fz_week_no(),
    'ent', coalesce((select jsonb_object_agg(pack, n) from fz_ent where uid = u and n > 0), '{}'::jsonb),
    'scout', (select scout from fz_wallet where uid = u), 'lucky', (select lucky from fz_wallet where uid = u),
    'nextCuid', (select next_cuid from fz_wallet where uid = u));
end $$;

-- ---------- 판타지 구단 가치 랭킹: 서버 카드 기록으로 서버가 계산 ----------
create or replace function public.submit_score(p_board text, p_name text, p_team text, p_score bigint, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); me uuid := auth.uid(); r record; mins numeric; cap numeric; up numeric; bad text := ''; lvl int := 0; w bigint; l bigint; w0 bigint; l0 bigint; sv bigint;
begin
  if uid is null then raise exception '로그인이 필요합니다'; end if;
  if p_board not in ('fz_value', 'fz_duel', 'career') then raise exception '잘못된 랭킹'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) < 1 or char_length(p_name) > 16 then raise exception '이름은 1~16자'; end if;
  if p_score < 0 or p_score > 100000000000 then raise exception '잘못된 점수'; end if;
  if exists (select 1 from rank_bans where user_id = uid) then return; end if;
  select * into r from rankings where user_id = uid and board = p_board;
  if r.updated_at is not null and r.updated_at > now() - interval '20 seconds' then return; end if;
  p_detail := coalesce(p_detail, '{}'::jsonb);
  if p_board = 'fz_value' and exists (select 1 from fz_wallet fw where fw.uid = me and fw.cards_in) then
    select coalesce(sum(fz_price(kind, cid, ovr, lv)), 0), count(*) into sv, w from fz_cards fc where fc.uid = me and fc.st = 'own' and fc.kind <> 'mat';
    if sv <> p_score then p_detail := p_detail || jsonb_build_object('client', p_score); end if;   -- 브라우저 값은 참고로만
    p_score := sv; p_detail := p_detail || jsonb_build_object('n', w, 'srv', 1);
  end if;
  if p_board = 'fz_duel' then
    w := coalesce((p_detail->>'w')::bigint, -1); l := coalesce((p_detail->>'l')::bigint, -1);
    if w < 0 or l < 0 or w + l = 0 or abs(p_score - (w * 1000 + least(999, round(w::numeric / (w + l) * 999)))) > 1 then bad := 'duel_mismatch'; lvl := 2; end if;
  end if;
  if r.user_id is not null and lvl < 2 and p_board <> 'fz_value' then
    mins := greatest(extract(epoch from now() - r.updated_at) / 60, 0.34);
    if p_board = 'fz_duel' then
      w0 := coalesce((r.detail->>'w')::bigint, 0); l0 := coalesce((r.detail->>'l')::bigint, 0); cap := floor(mins) + 2;
      if (w - w0) + (l - l0) > cap then bad := 'duel_fast'; lvl := case when (w - w0) + (l - l0) > cap * 5 then 2 else 1 end; end if;
    else
      cap := 3000 + mins * 200; up := p_score - r.score;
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
    hidden = rankings.hidden, flag = rankings.flag;
end $$;

do $$ declare f text; begin
  foreach f in array array['fz_open(text, text, int)', 'fz_open_ent(text, int, text)', 'fz_scout_pick(int)', 'fz_wallet_reset()', 'fz_cards_add(jsonb)', 'fz_cards_migrate(jsonb)', 'fz_state3()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  revoke all on function public.submit_score(text, text, text, bigint, jsonb) from public, anon;
  grant execute on function public.submit_score(text, text, text, bigint, jsonb) to authenticated;
end $$;


-- ============================================================================
-- 20261224000001_fz_duel.sql
-- ============================================================================
-- LM 27 판타지 온라인 대련 결과 확인 (2.0.4)
--   대련이 끝나면 두 사람이 각자 서버에 결과를 보낸다 (방 코드 + 대련 번호 · 상대 계정 · 내가 이겼나)
--   두 사람의 보고가 서로 맞을 때(한 명은 승 · 한 명은 패)만 서버가 승패를 센다. 맞지 않으면 의심 기록
--   같은 두 사람끼리는 하루 10판까지만 센다 (부계정으로 승수를 쌓지 못하게 · 넘으면 의심 기록)
--   판타지 대련 랭킹은 서버가 센 승패로 올라간다 (브라우저가 보낸 승패는 참고로만)
-- 적용: all-in-one.sql 안에 순서대로

create table if not exists public.fz_duel_rep (key text not null, uid uuid not null, opp uuid not null, win boolean not null, at timestamptz not null default now(), primary key (key, uid));
create table if not exists public.fz_duel_done (key text primary key, a uuid not null, b uuid not null, winner uuid not null, at timestamptz not null default now());
create table if not exists public.fz_duel_tally (uid uuid primary key references auth.users (id) on delete cascade, w int not null default 0, l int not null default 0, updated_at timestamptz not null default now());
alter table public.fz_duel_rep enable row level security; alter table public.fz_duel_done enable row level security; alter table public.fz_duel_tally enable row level security;
revoke all on public.fz_duel_rep, public.fz_duel_done, public.fz_duel_tally from anon, authenticated;

create or replace function public.fz_duel_report(p_key text, p_opp uuid, p_win boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := fz_u(); o fz_duel_rep; n int; w uuid; lo uuid;
begin
  if p_opp is null or p_opp = me or coalesce(p_key, '') = '' or length(p_key) > 120 then return '{"ok": false}'; end if;
  insert into fz_duel_rep (key, uid, opp, win) values (p_key, me, p_opp, p_win) on conflict do nothing;
  select * into o from fz_duel_rep where key = p_key and uid = p_opp;
  if o.key is null then return '{"ok": true, "wait": true}'; end if;   -- 상대 보고를 기다린다
  if o.opp <> me or o.win = p_win then
    perform sec_flag(me, null, 'duel_mismatch', 1, jsonb_build_object('board', 'duel', 'key', p_key, 'me', p_win, 'opp', o.win));
    return '{"ok": false, "msg": "두 사람의 결과가 맞지 않습니다"}';
  end if;
  select count(*) into n from fz_duel_done where ((a = me and b = p_opp) or (a = p_opp and b = me)) and at > now() - interval '1 day';
  if n >= 10 then
    perform sec_flag(me, null, 'duel_pair_many', 1, jsonb_build_object('board', 'duel', 'opp', p_opp, 'n', n));
    return '{"ok": false, "msg": "같은 상대와는 하루 10판까지만 기록됩니다"}';
  end if;
  w := case when p_win then me else p_opp end; lo := case when p_win then p_opp else me end;
  insert into fz_duel_done (key, a, b, winner) values (p_key, me, p_opp, w) on conflict do nothing;
  if not found then return '{"ok": true, "dup": true}'; end if;
  insert into fz_duel_tally (uid, w) values (w, 1) on conflict (uid) do update set w = fz_duel_tally.w + 1, updated_at = now();
  insert into fz_duel_tally (uid, l) values (lo, 1) on conflict (uid) do update set l = fz_duel_tally.l + 1, updated_at = now();
  return jsonb_build_object('ok', true, 'tally', (select jsonb_build_object('w', t.w, 'l', t.l) from fz_duel_tally t where t.uid = me));
end $$;
revoke all on function public.fz_duel_report(text, uuid, boolean) from public, anon;
grant execute on function public.fz_duel_report(text, uuid, boolean) to authenticated;

-- 대련 랭킹은 서버 승패로 (submit_score 앞에서 바꿔 넣는다)
create or replace function public.fz_duel_rank() returns trigger language plpgsql security definer set search_path = public as $$
declare T fz_duel_tally;
begin
  if new.board <> 'fz_duel' then return new; end if;
  if not exists (select 1 from fz_wallet where uid = new.user_id) then return new; end if;   -- 서버 지갑이 없는 계정(메인 · 라이브 코드)은 예전처럼 브라우저 값 그대로
  select * into T from fz_duel_tally where uid = new.user_id;
  if T.uid is null then new.score := 0; new.detail := coalesce(new.detail, '{}') || jsonb_build_object('w', 0, 'l', 0, 'srv', 1); return new; end if;
  new.detail := coalesce(new.detail, '{}') || jsonb_build_object('w', T.w, 'l', T.l, 'srv', 1);
  new.score := T.w * 1000 + least(999, round(T.w::numeric / greatest(T.w + T.l, 1) * 999));
  return new;
end $$;
drop trigger if exists fz_duel_rank on public.rankings;
drop trigger if exists fz_duel_rank on public.rankings;
create trigger fz_duel_rank before insert or update on public.rankings for each row execute function public.fz_duel_rank();


-- ============================================================================
-- 20261225000000_fz_watch.sql
-- ============================================================================
-- LM 27 판타지 · 커리어 감시 (무료 한도 안에서 서버가 할 수 있는 검사 · 모두 '의심 기록'에만 남기고 보상 · 랭킹은 건드리지 않는다)
--   1) 판타지 경기: 한 해 20경기마다 승률을 보고 전승(20판 이상 100%)이면 기록 · 최근 50경기 49승 이상이면 기록
--   2) 판타지 대회: 대회 보상 8번 이상 중 우승이 90% 이상이면 기록
--   4) 일일보상 금액은 서버가 계산 (fz_coin을 다시 정의: 200 · 주간 개근 날만 400)
--   3) 커리어 랭킹: 점수가 기록(우승 수 · 국제대회 · 승리 · 업적)으로 나올 수 있는 값인지 확인
-- 적용: all-in-one.sql 안에 순서대로 들어 있다

create or replace function public.fz_watch_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; w int; n50 int; w50 int;
begin
  select count(*), count(*) filter (where won) into n, w from fz_matches where uid = new.uid and yr = new.yr;
  if n >= 20 and n % 20 = 0 and w = n then
    perform sec_flag(new.uid, null, 'win_rate', 1, jsonb_build_object('board', 'watch:win:' || new.yr, 'why', 'all_win', 'yr', new.yr, 'n', n, 'w', w));
  end if;
  select count(*), count(*) filter (where won) into n50, w50 from (select won from fz_matches where uid = new.uid order by at desc limit 50) t;
  if n50 = 50 and w50 >= 49 then
    perform sec_flag(new.uid, null, 'win_rate', 1, jsonb_build_object('board', 'watch:win50', 'why', 'win50', 'n', n50, 'w', w50));
  end if;
  return null;
end $$;
drop trigger if exists fz_watch_match on public.fz_matches;
drop trigger if exists fz_watch_match on public.fz_matches;
create trigger fz_watch_match after insert on public.fz_matches for each row execute function public.fz_watch_match();

create or replace function public.fz_watch_prize() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; ch int;
begin
  if new.src <> 'prize' then return null; end if;   -- 우승 선물 팩 = 1위
  select count(*) into n from fz_ledger where uid = new.uid and reason = 'prize';
  select count(*) into ch from fz_pack_log where uid = new.uid and src = 'prize';
  if n >= 8 and ch >= ceil(n * 0.9) then
    perform sec_flag(new.uid, null, 'champ_rate', 1, jsonb_build_object('board', 'watch:champ', 'why', 'champ_rate', 'n', n, 'champ', ch));
  end if;
  return null;
end $$;
drop trigger if exists fz_watch_prize on public.fz_pack_log;
drop trigger if exists fz_watch_prize on public.fz_pack_log;
create trigger fz_watch_prize after insert on public.fz_pack_log for each row execute function public.fz_watch_prize();

create or replace function public.submit_score(p_board text, p_name text, p_team text, p_score bigint, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); me uuid := auth.uid(); r record; mins numeric; cap numeric; up numeric; bad text := ''; lvl int := 0; w bigint; l bigint; w0 bigint; l0 bigint; sv bigint; ct bigint; ci bigint; cw bigint; cg bigint; cc bigint; base bigint;
begin
  if uid is null then raise exception '로그인이 필요합니다'; end if;
  if p_board not in ('fz_value', 'fz_duel', 'career') then raise exception '잘못된 랭킹'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) < 1 or char_length(p_name) > 16 then raise exception '이름은 1~16자'; end if;
  if p_score < 0 or p_score > 100000000000 then raise exception '잘못된 점수'; end if;
  if exists (select 1 from rank_bans where user_id = uid) then return; end if;
  select * into r from rankings where user_id = uid and board = p_board;
  if r.updated_at is not null and r.updated_at > now() - interval '20 seconds' then return; end if;
  p_detail := coalesce(p_detail, '{}'::jsonb);
  if p_board = 'fz_value' and exists (select 1 from fz_wallet fw where fw.uid = me and fw.cards_in) then
    select coalesce(sum(fz_price(kind, cid, ovr, lv)), 0), count(*) into sv, w from fz_cards fc where fc.uid = me and fc.st = 'own' and fc.kind <> 'mat';
    if sv <> p_score then p_detail := p_detail || jsonb_build_object('client', p_score); end if;   -- 브라우저 값은 참고로만
    p_score := sv; p_detail := p_detail || jsonb_build_object('n', w, 'srv', 1);
  end if;
  if p_board = 'fz_duel' then
    w := coalesce((p_detail->>'w')::bigint, -1); l := coalesce((p_detail->>'l')::bigint, -1);
    if w < 0 or l < 0 or w + l = 0 or abs(p_score - (w * 1000 + least(999, round(w::numeric / (w + l) * 999)))) > 1 then bad := 'duel_mismatch'; lvl := 2; end if;
  end if;
  if r.user_id is not null and lvl < 2 and p_board <> 'fz_value' then
    mins := greatest(extract(epoch from now() - r.updated_at) / 60, 0.34);
    if p_board = 'fz_duel' then
      w0 := coalesce((r.detail->>'w')::bigint, 0); l0 := coalesce((r.detail->>'l')::bigint, 0); cap := floor(mins) + 2;
      if (w - w0) + (l - l0) > cap then bad := 'duel_fast'; lvl := case when (w - w0) + (l - l0) > cap * 5 then 2 else 1 end; end if;
    else
      cap := 3000 + mins * 200; up := p_score - r.score;
      if up > cap then bad := 'score_jump'; lvl := case when up > cap * 10 then 2 else 1 end; end if;
    end if;
  end if;
  if p_board = 'career' then   -- 커리어 점수 = 우승 점수(타이틀마다 1,000~100, 50 단위) + 국제대회 30 + 승리 + 업적 포인트 → 기록 서로가 맞는지 (기록만 · 숨기지 않음)
    ct := coalesce((p_detail->>'t')::bigint, 0); ci := coalesce((p_detail->>'i')::bigint, 0); cw := coalesce((p_detail->>'w')::bigint, 0);
    cg := coalesce((p_detail->>'g')::bigint, 0); cc := coalesce((p_detail->>'cp')::bigint, 0); base := cw + ci * 30 + cc;
    if cw > cg or ct < 0 or ci < 0 or cc < 0 or p_score < base or (p_score - base) % 50 <> 0 or p_score - base < ct * 100 or p_score - base > ct * 1000 then
      perform sec_flag(uid, null, 'career_bad', 1, jsonb_build_object('board', 'career', 'why', 'career_mismatch', 'to', p_score, 'detail', p_detail));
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
    hidden = rankings.hidden, flag = rankings.flag;
end $$;

create or replace function public.fz_coin(p_reason text, p_amount bigint, p_ref text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); r text := left(coalesce(p_reason, ''), 20); a bigint := coalesce(p_amount, 0); ref text := left(coalesce(p_ref, ''), 200);
  c bigint; bad text := ''; today date := lm_today(); n int; pr bigint; lm int; k int; lid bigint; rd date; dd date;
begin
  perform fz_wallet_get(50000);
  select coins into c from fz_wallet where uid = u for update;
  if r = 'daily' then   -- 하루 200 · 그 주(월~일) 7일을 다 받는 날(일요일)만 +200 — 금액은 서버가 계산한다 (하루는 오전 10시 기준)
    rd := ((now() at time zone 'Asia/Seoul') - interval '10 hours')::date;
    if ref !~ '^\d{4}-\d{2}-\d{2}$' or ref::date not in (rd, rd - 1) then bad := '일일보상 날짜';
    else
      dd := ref::date;
      select count(distinct fz_ledger.ref) into n from fz_ledger where uid = u and reason = 'daily'
        and fz_ledger.ref in (select to_char(dd - g, 'YYYY-MM-DD') from generate_series(1, 6) g);
      pr := case when extract(isodow from dd) = 7 and n = 6 then 400 else 200 end;
      if a <> pr then
        perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:daily', 'ref', ref, 'amount', a, 'why', '일일보상 금액을 서버 값으로 바꿈'));
        a := pr;
      end if;
    end if;
  elsif r = 'coupon' then
    select coins into pr from fz_coupons where hash = ref and (from_d is null or today >= from_d) and (until_d is null or today <= until_d);
    if pr is null or a <> pr then bad := '쿠폰'; end if;
  elsif r = 'dup' then bad := '예전 통로';   -- 퍼즐 중복 코인은 서버 뽑기(fz_puz_pull)가 직접 준다
  elsif r = 'pack' then
    select price, fz_prices.lim into pr, lm from fz_prices where pack = split_part(ref, ':', 1);
    k := coalesce(nullif(split_part(ref, ':', 2), '')::int, 1);
    if pr is null or k not in (1, 10) or -a <> pr * (case when k = 10 then 9 else 1 end) then bad := '팩 가격';
    elsif lm is not null then
      select count(*) into n from fz_ledger where uid = u and cur = 'coin' and reason = 'pack' and split_part(fz_ledger.ref, ':', 1) = split_part(p_ref, ':', 1) and at >= fz_week_at();
      if n >= lm then return jsonb_build_object('ok', false, 'coins', c, 'msg', '이번 주 구매 한도를 다 썼습니다 (월요일 0시에 초기화)'); end if;
    end if;
  elsif r = 'token' then if -a not in (600, 1800, 2900, 5850) then bad := '토큰 가격'; end if;
  elsif r in ('match', 'prize', 'scrim', 'sell', 'event') then bad := '예전 통로';
  else bad := '모르는 이유';
  end if;
  if bad = '' and a < 0 and c + a < 0 then return jsonb_build_object('ok', false, 'coins', c, 'msg', '코인이 부족합니다'); end if;
  if bad <> '' then
    perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:' || r, 'reason', r, 'amount', a, 'ref', ref, 'why', bad));
    return jsonb_build_object('ok', false, 'coins', c, 'msg', bad);
  end if;
  insert into fz_ledger (uid, reason, ref, amount, bal) values (u, r, ref, a, c + a) on conflict do nothing returning fz_ledger.id into lid;
  if lid is null then return jsonb_build_object('ok', true, 'dup', true, 'coins', c); end if;
  update fz_wallet set coins = c + a, updated_at = now() where uid = u;
  return jsonb_build_object('ok', true, 'coins', c + a);
end $$;

do $$ begin
  revoke all on function public.submit_score(text, text, text, bigint, jsonb) from public, anon;
  grant execute on function public.submit_score(text, text, text, bigint, jsonb) to authenticated;
  revoke all on function public.fz_watch_match() from public, anon, authenticated;
  revoke all on function public.fz_watch_prize() from public, anon, authenticated;
end $$;


-- ============================================================================
-- 20261226000000_fz_secure.sql
-- ============================================================================
-- 판타지 보안 보강 (2026-12-21) — 동료 제보(세이브 조작)를 따라 남은 구멍 두 개를 막는다
--   1) 온라인 대련: 상대에게 보내는 주전 카드(번호 · 카드 · OVR)가 서버 카드 기록과 맞는지 확인 (js/fzduel.js가 상대 팀을 대련 시작 때 확인)
--   2) 처음 카드 옮기기(fz_cards_migrate): 같은 세이브를 새 계정(익명 계정을 새로 받는 등)으로 다시 옮겨 카드를 복제하지 못하게
--      · 옮긴 카드 묶음의 지문(카드 · 강화 단계 목록)을 남기고, 다른 계정이 같은 지문을 옮기려 하면 거절 + 의심 기록
--      · 옮기기는 예전 세이브(서버 카드 기록 전에 시작한 판타지)를 위한 통로라, 2027-01-31 이후 처음 만든 지갑은 옮기지 않는다
--        (그 뒤 새 판타지는 서버가 스타터 팩을 뽑는다 — fz_wallet_reset)
-- 다시 실행해도 괜찮다

-- ---------- 1) 상대 팀 확인 ----------
--   p_cards: [{ u: 카드 번호, id: 카드 id, ovr: 강화 포함 OVR, base: 기본 OVR }] (주전 최대 5장)
--   OVR 기준: 서버 기록 OVR과 지금 카드표(fz_pool) OVR 중 큰 값 (카드표가 고쳐지면 브라우저가 기본 OVR을 다시 계산한다) + 1 여유
create or replace function public.fz_team_check(p_uid uuid, p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x jsonb; C fz_cards; pv int; b int; up int[] := array[0, 2, 4, 6, 8, 11, 13, 15, 18, 21, 25]; bad jsonb := '[]';
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if p_uid is null or not exists (select 1 from fz_wallet where uid = p_uid and cards_in) then return jsonb_build_object('ok', false, 'why', 'no_record'); end if;
  if jsonb_typeof(p_cards) is distinct from 'array' or jsonb_array_length(p_cards) not between 1 and 5 then return jsonb_build_object('ok', false, 'why', 'count'); end if;
  for x in select * from jsonb_array_elements(p_cards) loop
    if coalesce(x ->> 'u', '') !~ '^\d{1,9}$' then bad := bad || jsonb_build_object('u', x -> 'u', 'why', 'num'); continue; end if;
    select * into C from fz_cards where uid = p_uid and cuid = (x ->> 'u')::int and st = 'own';
    if C.uid is null then bad := bad || jsonb_build_object('u', x -> 'u', 'why', 'not_owned'); continue; end if;
    if C.kind not in ('live', 'icon', 'rs') or C.cid is distinct from (x ->> 'id') then bad := bad || jsonb_build_object('u', x -> 'u', 'why', 'card'); continue; end if;
    select ovr into pv from fz_pool where id = C.cid and kind = C.kind;
    b := greatest(C.ovr, coalesce(pv, 0)) + 1;
    if coalesce((x ->> 'base')::numeric, 0) > b or coalesce((x ->> 'ovr')::numeric, 0) > b + up[C.lv + 1] then
      bad := bad || jsonb_build_object('u', x -> 'u', 'why', 'ovr', 'got', x -> 'ovr', 'max', b + up[C.lv + 1]);
    end if;
  end loop;
  if jsonb_array_length(bad) > 0 then perform sec_flag(p_uid, null, 'duel_team_bad', 1, jsonb_build_object('board', 'fz_duel', 'bad', bad, 'by', auth.uid())); end if;
  return jsonb_build_object('ok', jsonb_array_length(bad) = 0, 'bad', bad);
end $$;
revoke all on function public.fz_team_check(uuid, jsonb) from public, anon;
grant execute on function public.fz_team_check(uuid, jsonb) to authenticated;

-- ---------- 2) 처음 카드 옮기기: 복제 막기 ----------
create table if not exists public.fz_migrated (fp text primary key, uid uuid not null, n int not null, at timestamptz not null default now());
alter table public.fz_migrated enable row level security;   -- 정책 없음: 함수(security definer)로만

create or replace function public.fz_cards_migrate(p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); x jsonb; P fz_pool; n int := 0; ic int := 0; v_fp text; o uuid; W fz_wallet;
begin
  perform fz_wallet_get(50000); select * into W from fz_wallet where uid = u;
  if W.cards_in then return '{"ok": true, "dup": true}'; end if;
  -- 예전 세이브 전용 통로: 2027-01-31 이후 처음 만든 지갑은 옮기지 않는다
  if W.created_at >= timestamptz '2027-01-31 00:00:00+09' then
    update fz_wallet set cards_in = true, quota = 0 where uid = u;
    perform sec_flag(u, null, 'wallet_migrate_late', 1, jsonb_build_object('cards', jsonb_array_length(coalesce(p_cards, '[]'))));
    return '{"ok": false, "msg": "예전 세이브 카드 옮기기 기간이 끝났습니다"}';
  end if;
  -- 지문: 선수 · 스태프 카드(재료 제외)의 카드 id:강화 단계 목록
  select md5(coalesce(string_agg((e ->> 'id') || ':' || coalesce(e ->> 'lv', '0'), ',' order by (e ->> 'id'), coalesce(e ->> 'lv', '0')), ''))
    into v_fp from jsonb_array_elements(coalesce(p_cards, '[]')) e where coalesce(e ->> 'k', '') <> 'mat';
  select fm.uid into o from fz_migrated fm where fm.fp = v_fp;
  if o is not null and o <> u and jsonb_array_length(coalesce(p_cards, '[]')) > 0 then
    update fz_wallet set cards_in = true, quota = 0 where uid = u;
    perform sec_flag(u, null, 'wallet_migrate_copy', 1, jsonb_build_object('cards', jsonb_array_length(p_cards), 'first', o));
    return '{"ok": false, "msg": "이미 다른 계정으로 옮긴 카드입니다"}';
  end if;
  for x in select * from jsonb_array_elements(coalesce(p_cards, '[]')) loop
    select * into P from fz_pool where id = x ->> 'id' and kind = x ->> 'k';
    insert into fz_cards (uid, cuid, cid, kind, ovr, dev, lv) values (u, (x ->> 'u')::int, x ->> 'id', coalesce(P.kind, x ->> 'k'),
      coalesce(P.ovr, least(coalesce((x ->> 'o')::int, 60), 99)), coalesce(P.dev, 0), least(greatest(coalesce((x ->> 'lv')::int, 0), 0), 10)) on conflict do nothing;
    n := n + 1; if x ->> 'k' = 'icon' then ic := ic + 1; end if;
  end loop;
  if n > 0 then insert into fz_migrated (fp, uid, n) values (v_fp, u, n) on conflict (fp) do nothing; end if;
  update fz_wallet set cards_in = true, quota = 0, next_cuid = coalesce((select max(cuid) from fz_cards where uid = u), 0) + 1 where uid = u;
  if n > 500 or ic > 20 then perform sec_flag(u, null, 'wallet_migrate_big', 1, jsonb_build_object('cards', n, 'icons', ic)); end if;
  return jsonb_build_object('ok', true, 'n', n);
end $$;


-- ============================================================================
-- 20261228000000_fz_migrate_cap.sql
-- ============================================================================
-- 판타지 처음 옮기기 막기 (2026-12-22): 라이브 세이브의 코인 · 카드 · 보호권 · 토큰을 서버로 처음 옮길 때, 브라우저가 말한 값을 그대로 믿지 않는다
--   라이브(2.x)는 재화가 브라우저에 있어 콘솔로 바꿀 수 있다 → 3.0.0에서 처음 옮길 때 상한까지만 옮긴다
--   · 상한을 넘은 몫은 지우지 않고 보류함(fz_hold)에 원래 값을 남긴다 → 정상 유저면 관리자가 되돌려준다: select fz_hold_release(번호);
--   · 상한은 정상 유저가 걸리지 않게 넉넉히 (사람이 하나하나 확인하지 않도록 — 사용자 결정 2026-12-22). 라이브 기록: 코인 300만 넘게 든 사람 1명 · 그다음이 약 100만 · 강화 성공 가장 많은 사람 68번 · 팩 상위 1% 약 1,100개
--   · 상한보다 적게 고친 값은 여기서 가려낼 수 없다 (옮긴 뒤로는 서버가 정본이라 더 늘릴 수 없다)
--   · 이미 옮긴 지갑은 건드리지 않는다. 다시 실행해도 괜찮다
-- 순서: 20261227000000_fz_puz_hard.sql 다음에. 3.0.0을 라이브에 내기 전에 적용한다

-- 상한 (바꾸려면 이 줄의 숫자를 고쳐 다시 실행)
--   coins 코인 · icon ICON 장수 · rs RS27 장수 · cards 모든 카드 장수(재료 · 스태프 포함) · lv 강화 단계 합계 · prot 보호권 · tok 이벤트 토큰(종류마다)
create or replace function public.fz_cap(p_k text) returns bigint language sql immutable set search_path = public as $$
  select ('{"coins": 3000000, "icon": 100, "rs": 200, "cards": 3000, "lv": 300, "prot": 300, "tok": 10000}'::jsonb ->> p_k)::bigint
$$;
revoke all on function public.fz_cap(text) from public, anon, authenticated;

-- 보류함: what = coins · cards(못 옮긴 카드) · lv(깎인 강화 단계) · prot · tok:이벤트 · puzzle
create table if not exists public.fz_hold (
  id bigint generated always as identity primary key,
  uid uuid not null references auth.users (id) on delete cascade, at timestamptz not null default now(),
  what text not null, detail jsonb not null, done_at timestamptz
);
create index if not exists fz_hold_uid on public.fz_hold (uid);
alter table public.fz_hold enable row level security;   -- 정책 없음: 함수(security definer)로만
revoke all on public.fz_hold from anon, authenticated;

create or replace function public.fz_hold_add(p_uid uuid, p_what text, p_detail jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into fz_hold (uid, what, detail) values (p_uid, p_what, p_detail);
  perform sec_flag(p_uid, null, 'wallet_migrate_big', 1, jsonb_build_object('board', 'migrate:' || p_what, 'hold', true)
    || case when p_what in ('cards', 'lv') then jsonb_build_object('cards', jsonb_array_length(p_detail)) else p_detail end);
end $$;
revoke all on function public.fz_hold_add(uuid, text, jsonb) from public, anon, authenticated;

-- 마감: 이 뒤에 처음 만든 지갑은 옮기기 없이 50,000에서 시작 (카드 옮기기 마감과 같은 날)
create or replace function public.fz_wallet_get(p_init bigint default 50000) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); c bigint; ask bigint; cap bigint; n int;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  select coins into c from fz_wallet where uid = u;
  if c is null then
    ask := greatest(0, coalesce(p_init, 50000));
    cap := case when now() >= timestamptz '2027-01-31 00:00:00+09' then 50000 else fz_cap('coins') end;
    c := least(ask, cap);
    insert into fz_wallet (uid, coins) values (u, c) on conflict (uid) do nothing;
    get diagnostics n = row_count;
    if n > 0 then   -- 동시에 두 번 불려도 처음 만든 쪽만 기록
      insert into fz_ledger (uid, reason, ref, amount, bal) values (u, 'migrate', '', c, c);
      if ask > c then perform fz_hold_add(u, 'coins', jsonb_build_object('ask', ask, 'gave', c, 'n', ask - c)); end if;
    else select coins into c from fz_wallet where uid = u; end if;
  end if;
  return jsonb_build_object('ok', true, 'coins', c);
end $$;

create or replace function public.fz_bal_init(p_prot int, p_tok jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); k text; v numeric; g bigint; n int;
begin
  if u is null or exists (select 1 from fz_bal where uid = u) then return; end if;
  v := greatest(0, coalesce(p_prot, 0)); g := least(v, fz_cap('prot'));
  insert into fz_bal (uid, cur, amt) values (u, 'prot', g) on conflict do nothing;
  get diagnostics n = row_count; if n = 0 then return; end if;
  if v > g then perform fz_hold_add(u, 'prot', jsonb_build_object('ask', v, 'gave', g, 'n', v - g)); end if;
  for k in select unnest(array['rs27', 'puz']) loop
    continue when jsonb_typeof(p_tok -> k) is distinct from 'number';
    v := floor(greatest(0, least((p_tok ->> k)::numeric, 1000000000))); g := least(v, fz_cap('tok'));
    insert into fz_bal (uid, cur, amt) values (u, 'tok:' || k, g) on conflict do nothing;
    if v > g then perform fz_hold_add(u, 'tok:' || k, jsonb_build_object('ask', v, 'gave', g, 'n', v - g)); end if;
  end loop;
  insert into fz_ledger (uid, cur, reason, ref, amount, bal) select u, cur, 'migrate', '', amt, amt from fz_bal where uid = u;
end $$;

-- 퍼즐판: 라이브에 나온 적 없는 이벤트라 옮길 것이 없다 → 빈 판에서 시작 (브라우저가 보낸 조각 · 받은 보상은 보류함에만)
create or replace function public.fz_puz_init(p_have jsonb, p_rew jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); n int;
begin
  if u is null then return; end if;
  insert into fz_puzzle (uid) values (u) on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 and coalesce(p_have, '{}') not in ('{}', 'null') then
    perform fz_hold_add(u, 'puzzle', jsonb_build_object('have', case when length(p_have::text) < 2000 then p_have end, 'rew', case when length(p_rew::text) < 2000 then p_rew end));
  end if;
end $$;

-- 처음 카드 옮기기: 번호가 빠른(먼저 얻은) 카드부터 상한까지
--   · 카드 목록(fz_pool)에 없는 카드 · 장수 상한을 넘은 카드 → 보류 (서버 기록에 없으니 판매 · 강화 · 대련에 못 쓴다)
--   · 강화 단계 합계가 상한을 넘으면 카드는 옮기고 단계만 깎는다
create or replace function public.fz_cards_migrate(p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); L jsonb := '[]'; x jsonb; P fz_pool; W fz_wallet; v_fp text; o uuid; n int := 0; ic int := 0; rs int := 0; lvs int := 0; lv int; g int; cu int; mx int := 0;
  held jsonb := '[]'; cut jsonb := '[]'; why text; seen int[] := '{}';
begin
  if jsonb_typeof(p_cards) = 'array' then L := p_cards; end if;
  perform fz_wallet_get(50000); select * into W from fz_wallet where uid = u for update;
  if W.cards_in then return '{"ok": true, "dup": true}'; end if;
  -- 예전 세이브 전용 통로: 2027-01-31 이후 처음 만든 지갑은 옮기지 않는다
  if W.created_at >= timestamptz '2027-01-31 00:00:00+09' then
    update fz_wallet set cards_in = true, quota = 0 where uid = u;
    perform sec_flag(u, null, 'wallet_migrate_late', 1, jsonb_build_object('cards', jsonb_array_length(L)));
    return '{"ok": false, "msg": "예전 세이브 카드 옮기기 기간이 끝났습니다"}';
  end if;
  -- 지문: 선수 · 스태프 카드(재료 제외)의 카드 id:강화 단계 목록 — 같은 세이브를 다른 계정으로 또 옮기지 못하게
  select md5(coalesce(string_agg((e ->> 'id') || ':' || coalesce(e ->> 'lv', '0'), ',' order by (e ->> 'id'), coalesce(e ->> 'lv', '0')), ''))
    into v_fp from jsonb_array_elements(L) e where coalesce(e ->> 'k', '') <> 'mat';
  select fm.uid into o from fz_migrated fm where fm.fp = v_fp;
  if o is not null and o <> u and jsonb_array_length(L) > 0 then
    update fz_wallet set cards_in = true, quota = 0 where uid = u;
    perform sec_flag(u, null, 'wallet_migrate_copy', 1, jsonb_build_object('cards', jsonb_array_length(L), 'first', o));
    return '{"ok": false, "msg": "이미 다른 계정으로 옮긴 카드입니다"}';
  end if;
  for x in select e from (select e, i from jsonb_array_elements(L) with ordinality t (e, i) where e ->> 'u' ~ '^[0-9]{1,8}$' order by i limit 5000) q order by (e ->> 'u')::int, i loop
    cu := (x ->> 'u')::int; continue when cu = any (seen); seen := seen || cu; mx := greatest(mx, cu);
    lv := case when x ->> 'lv' ~ '^[0-9]{1,2}$' then least((x ->> 'lv')::int, 10) else 0 end;
    select * into P from fz_pool where id = x ->> 'id' and kind = x ->> 'k';
    why := case when P.id is null then 'unknown' when n >= fz_cap('cards') then 'cards'
      when P.kind = 'icon' and ic >= fz_cap('icon') then 'icon' when P.kind = 'rs' and rs >= fz_cap('rs') then 'rs' end;
    if why is not null then
      if jsonb_array_length(held) < 2000 then held := held || jsonb_build_object('u', cu, 'id', left(x ->> 'id', 60), 'k', left(x ->> 'k', 10), 'lv', lv, 'why', why); end if;
      continue;
    end if;
    if P.kind not in ('live', 'icon', 'rs') then lv := 0; end if;   -- 재료 · 스태프는 강화가 없다
    g := least(lv, greatest(0, fz_cap('lv')::int - lvs)); lvs := lvs + g;
    if g < lv then cut := cut || jsonb_build_object('u', cu, 'id', P.id, 'lv', lv, 'gave', g); end if;
    insert into fz_cards (uid, cuid, cid, kind, ovr, dev, lv) values (u, cu, P.id, P.kind, P.ovr, P.dev, g) on conflict do nothing;
    n := n + 1; if P.kind = 'icon' then ic := ic + 1; elsif P.kind = 'rs' then rs := rs + 1; end if;
  end loop;
  if n > 0 then insert into fz_migrated (fp, uid, n) values (v_fp, u, n) on conflict (fp) do nothing; end if;
  -- 다음 번호: 보류한 카드 번호도 비워 둔다 (되돌려줄 때 겹치지 않게)
  update fz_wallet set cards_in = true, quota = 0, next_cuid = greatest(mx, coalesce((select max(cuid) from fz_cards where uid = u), 0)) + 1 where uid = u;
  if held <> '[]' then perform fz_hold_add(u, 'cards', held); end if;
  if cut <> '[]' then perform fz_hold_add(u, 'lv', cut); end if;
  return jsonb_build_object('ok', true, 'n', n, 'held', jsonb_array_length(held), 'cut', jsonb_array_length(cut));
end $$;

-- 관리자: 보류한 것 되돌려주기 (SQL Editor 또는 관리자 계정). 한 번만 된다
--   보기: select h.id, lm_name(h.uid) who, h.what, h.detail, h.at from fz_hold h where done_at is null order by id desc;
--   그 뒤에 새 판타지를 시작했으면 되돌려주지 않는다 (예전 판타지의 것) · 목록에 없는 카드와 퍼즐은 되돌릴 수 없다
create or replace function public.fz_hold_release(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare H fz_hold; x jsonb; P fz_pool; b bigint; n int := 0;
begin
  if not (session_user in ('postgres', 'supabase_admin') or is_admin()) then raise exception '관리자만 할 수 있습니다'; end if;
  select * into H from fz_hold where id = p_id for update;
  if H.id is null then return '{"ok": false, "msg": "없는 번호"}'; end if;
  if H.done_at is not null then return '{"ok": false, "msg": "이미 되돌려준 것"}'; end if;
  if exists (select 1 from fz_ledger where uid = H.uid and reason = 'reset' and at > H.at) then return '{"ok": false, "msg": "그 뒤에 새 판타지를 시작했습니다"}'; end if;
  if H.what = 'coins' then
    update fz_wallet set coins = coins + (H.detail ->> 'n')::bigint, updated_at = now() where uid = H.uid returning coins into b;
    insert into fz_ledger (uid, reason, ref, amount, bal) values (H.uid, 'release', H.id::text, (H.detail ->> 'n')::bigint, b); n := 1;
  elsif H.what = 'prot' or H.what like 'tok:%' then
    update fz_bal set amt = amt + (H.detail ->> 'n')::bigint where uid = H.uid and cur = H.what returning amt into b;
    insert into fz_ledger (uid, cur, reason, ref, amount, bal) values (H.uid, H.what, 'release', H.id::text, (H.detail ->> 'n')::bigint, b); n := 1;
  elsif H.what = 'cards' then
    for x in select * from jsonb_array_elements(H.detail) loop
      select * into P from fz_pool where id = x ->> 'id' and kind = x ->> 'k'; continue when P.id is null;
      insert into fz_cards (uid, cuid, cid, kind, ovr, dev, lv) values (H.uid, (x ->> 'u')::int, P.id, P.kind, P.ovr, P.dev, case when P.kind in ('live', 'icon', 'rs') then (x ->> 'lv')::int else 0 end) on conflict do nothing;
      if found then n := n + 1; end if;
    end loop;
  elsif H.what = 'lv' then
    for x in select * from jsonb_array_elements(H.detail) loop
      update fz_cards set lv = least(10, lv + (x ->> 'lv')::int - (x ->> 'gave')::int) where uid = H.uid and cuid = (x ->> 'u')::int and cid = x ->> 'id' and st = 'own';
      if found then n := n + 1; end if;
    end loop;
  end if;
  if n = 0 then return '{"ok": false, "msg": "되돌려줄 수 있는 것이 없습니다"}'; end if;
  update fz_hold set done_at = now() where id = H.id;
  return jsonb_build_object('ok', true, 'n', n);
end $$;
revoke all on function public.fz_hold_release(bigint) from public, anon;
grant execute on function public.fz_hold_release(bigint) to authenticated;   -- 안에서 관리자인지 확인


-- ============================================================================
-- 20261229000000_fz_lc22.sql
-- ============================================================================
-- 자동 생성: python3 tools/lc22-sql.py — LC22 (레거시 2022) 카드 656장을 서버 뽑기에 넣는다
-- ⚠ 순서: LC22가 들어간 게임(js/lc22.js OPEN: true)을 먼저 배포한 다음에 실행한다. 거꾸로 하면 옛 화면이 받은 LC22 카드를 알아보지 못한다
-- 되돌리기: delete from public.fz_pool where kind = 'lc';  (더는 뽑히지 않는다. 이미 받은 카드 기록은 그대로)
create or replace function public.fz_pick(q jsonb, ups text[]) returns public.fz_pool language plpgsql volatile security definer set search_path = public as $$
declare rc fz_pool; tier text; r float; p float; clw float := (select v::text::float from fz_const where k = 'CL_W');
begin
  if q ? 'mat' then
    r := random(); tier := null;
    for tier, p in select key, value::text::float from jsonb_each(q -> 'mat') loop r := r - p; exit when r <= 0; end loop;
    select * into rc from fz_pool where kind = 'mat' and id like 'mat-' || tier || '-%' order by random() limit 1;
    return rc;
  end if;
  with L as (
    select * from fz_pool c where
      (case when (q ->> 'staff') is not null then c.kind = 'staff' when (q ->> 'iconOnly') is not null then c.kind = 'icon' when (q ->> 'rsOnly') is not null then c.kind = 'rs'
            when (q ->> 'live') is not null then c.kind = 'live' else c.kind in ('live', 'rs', 'icon', 'lc', 'ap') end)
      and (q ->> 'role' is null or c.role = q ->> 'role') and (q ->> 'league' is null or c.league = q ->> 'league')
      and (coalesce((q ->> 'min')::int, 0) = 0 or c.ovr >= (q ->> 'min')::int)
      and (q -> 'only' is null or c.id in (select jsonb_array_elements_text(q -> 'only')))
  ), W as (
    select L.*, case
      when (q ->> 'flat') is not null then 1.0
      when (q ->> 'top') is not null then case when L.kind <> 'staff' and L.id in (select id from L l2 where l2.kind <> 'staff' order by l2.ovr desc limit (q ->> 'top')::int) then 1.0 else 0 end
      else (case when L.kind = 'icon' and (q ->> 'iconOnly') is null then 0.1 else 1 end) * (case when L.cl = 1 then clw else 1 end)
        * (case when L.id = any (ups) then coalesce((q ->> 'pickup')::float, 3) else 1 end)
        * (case when L.kind <> 'icon' and L.ovr >= 90 then coalesce((q ->> 'eMul')::float, 1) else 1 end)
        * (case when L.kind = 'rs' then coalesce((q ->> 'rsMul')::float, 1) else 1 end)
        / (1 + exp(((case when q ? 'field' then 30 + coalesce((L.st ->> (q ->> 'field'))::float, 0) * 3.4 else L.ovr end) - (q ->> 'mid')::float) / (q ->> 'k')::float))
    end w from L
  )
  select id, kind, ovr, dev, role, league, cl, st into rc from W where w > 0 order by ln(random()) / w desc limit 1;
  return rc;
end $$;

create or replace function public.fz_team_check(p_uid uuid, p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x jsonb; C fz_cards; pv int; b int; up int[] := array[0, 2, 4, 6, 8, 11, 13, 15, 18, 21, 25]; bad jsonb := '[]';
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if p_uid is null or not exists (select 1 from fz_wallet where uid = p_uid and cards_in) then return jsonb_build_object('ok', false, 'why', 'no_record'); end if;
  if jsonb_typeof(p_cards) is distinct from 'array' or jsonb_array_length(p_cards) not between 1 and 5 then return jsonb_build_object('ok', false, 'why', 'count'); end if;
  for x in select * from jsonb_array_elements(p_cards) loop
    if coalesce(x ->> 'u', '') !~ '^\d{1,9}$' then bad := bad || jsonb_build_object('u', x -> 'u', 'why', 'num'); continue; end if;
    select * into C from fz_cards where uid = p_uid and cuid = (x ->> 'u')::int and st = 'own';
    if C.uid is null then bad := bad || jsonb_build_object('u', x -> 'u', 'why', 'not_owned'); continue; end if;
    if C.kind not in ('live', 'icon', 'rs', 'lc', 'ap') or C.cid is distinct from (x ->> 'id') then bad := bad || jsonb_build_object('u', x -> 'u', 'why', 'card'); continue; end if;
    select ovr into pv from fz_pool where id = C.cid and kind = C.kind;
    b := greatest(C.ovr, coalesce(pv, 0)) + 1;
    if coalesce((x ->> 'base')::numeric, 0) > b or coalesce((x ->> 'ovr')::numeric, 0) > b + up[C.lv + 1] then
      bad := bad || jsonb_build_object('u', x -> 'u', 'why', 'ovr', 'got', x -> 'ovr', 'max', b + up[C.lv + 1]);
    end if;
  end loop;
  if jsonb_array_length(bad) > 0 then perform sec_flag(p_uid, null, 'duel_team_bad', 1, jsonb_build_object('board', 'fz_duel', 'bad', bad, 'by', auth.uid())); end if;
  return jsonb_build_object('ok', jsonb_array_length(bad) = 0, 'bad', bad);
end $$;

insert into public.fz_pool (id, kind, ovr, dev, role, league, cl) values
  ('lc22-ruler', 'lc', 99, 0, 'BOT', 'LCK', 0),
  ('lc22-gumayusi', 'lc', 97, 0, 'BOT', 'LCK', 0),
  ('lc22-gala', 'lc', 93, 0, 'BOT', 'LPL', 0),
  ('lc22-viper', 'lc', 90, 0, 'BOT', 'LPL', 0),
  ('lc22-photic', 'lc', 91, 0, 'BOT', 'LPL', 0),
  ('lc22-upset', 'lc', 81, 0, 'BOT', 'LEC', 0),
  ('lc22-prince', 'lc', 90, 0, 'BOT', 'LCK', 0),
  ('lc22-hope', 'lc', 89, 0, 'BOT', 'LPL', 0),
  ('lc22-light', 'lc', 89, 0, 'BOT', 'LPL', 0),
  ('lc22-comp', 'lc', 82, 0, 'BOT', 'LEC', 0),
  ('lc22-jackeylove', 'lc', 94, 0, 'BOT', 'LPL', 0),
  ('lc22-deokdam', 'lc', 90, 0, 'BOT', 'LCK', 0),
  ('lc22-danny', 'lc', 81, 0, 'BOT', 'LCS', 0),
  ('lc22-hans-sama', 'lc', 78, 0, 'BOT', 'LCS', 0),
  ('lc22-deft', 'lc', 92, 0, 'BOT', 'LCK', 0),
  ('lc22-flakked', 'lc', 80, 0, 'BOT', 'LEC', 0),
  ('lc22-huanfeng', 'lc', 85, 0, 'BOT', 'LPL', 0),
  ('lc22-aiming', 'lc', 86, 0, 'BOT', 'LCK', 0),
  ('lc22-kepler', 'lc', 72, 0, 'BOT', 'LPL', 0),
  ('lc22-fbi', 'lc', 77, 0, 'BOT', 'LCS', 0),
  ('lc22-unf0rgiven', 'lc', 78, 0, 'BOT', 'LEC', 0),
  ('lc22-berserker', 'lc', 77, 0, 'BOT', 'LCS', 0),
  ('lc22-kaori', 'lc', 65, 0, 'BOT', 'LCS', 0),
  ('lc22-doggo', 'lc', 83, 0, 'BOT', 'LPL', 0),
  ('lc22-neon', 'lc', 78, 0, 'BOT', 'LEC', 0),
  ('lc22-patrik', 'lc', 78, 0, 'BOT', 'LEC', 0),
  ('lc22-uzi', 'lc', 82, 0, 'BOT', 'LPL', 0),
  ('lc22-luger', 'lc', 76, 0, 'BOT', 'LCS', 0),
  ('lc22-betty', 'lc', 83, 0, 'BOT', 'LPL', 0),
  ('lc22-lwx', 'lc', 84, 0, 'BOT', 'LPL', 0),
  ('lc22-johnsun', 'lc', 77, 0, 'BOT', 'LCS', 0),
  ('lc22-able', 'lc', 82, 0, 'BOT', 'LPL', 0),
  ('lc22-teddy', 'lc', 82, 0, 'BOT', 'LCK', 0),
  ('lc22-elk', 'lc', 82, 0, 'BOT', 'LPL', 0),
  ('lc22-ahn-an-shan-ye', 'lc', 80, 0, 'BOT', 'LPL', 0),
  ('lc22-assum', 'lc', 82, 0, 'BOT', 'LPL', 0),
  ('lc22-instinct', 'lc', 62, 0, 'BOT', 'LCS', 0),
  ('lc22-jezu', 'lc', 75, 0, 'BOT', 'LEC', 0),
  ('lc22-kobbe', 'lc', 75, 0, 'BOT', 'LEC', 0),
  ('lc22-carzzy', 'lc', 76, 0, 'BOT', 'LEC', 0),
  ('lc22-hena', 'lc', 78, 0, 'BOT', 'LCK', 0),
  ('lc22-smlz', 'lc', 79, 0, 'BOT', 'LPL', 0),
  ('lc22-tactical', 'lc', 72, 0, 'BOT', 'LCS', 0),
  ('lc22-iboy', 'lc', 80, 0, 'BOT', 'LPL', 0),
  ('lc22-xing', 'lc', 80, 0, 'BOT', 'LPL', 0),
  ('lc22-stay', 'lc', 71, 0, 'BOT', 'LPL', 0),
  ('lc22-puff', 'lc', 80, 0, 'BOT', 'LPL', 0),
  ('lc22-neo', 'lc', 72, 0, 'BOT', 'LCS', 0),
  ('lc22-stixxay', 'lc', 64, 0, 'BOT', 'LCS', 0),
  ('lc22-eric', 'lc', 79, 0, 'BOT', 'LPL', 0),
  ('lc22-ophelia', 'lc', 70, 0, 'BOT', 'LCK', 0),
  ('lc22-rise', 'lc', 71, 0, 'BOT', 'LPL', 0),
  ('lc22-lpc', 'lc', 78, 0, 'BOT', 'LPL', 0),
  ('lc22-samd', 'lc', 80, 0, 'BOT', 'LCK', 0),
  ('lc22-spawn', 'lc', 65, 0, 'BOT', 'LCS', 0),
  ('lc22-ghost', 'lc', 78, 0, 'BOT', 'LCK', 0),
  ('lc22-lost', 'lc', 70, 0, 'BOT', 'LCS', 0),
  ('lc22-xiaoyueji', 'lc', 72, 0, 'BOT', 'LPL', 0),
  ('lc22-vital', 'lc', 72, 0, 'BOT', 'LCK', 0),
  ('lc22-wildturtle', 'lc', 74, 0, 'BOT', 'LCS', 0),
  ('lc22-envyy', 'lc', 77, 0, 'BOT', 'LCK', 0),
  ('lc22-xmatty', 'lc', 74, 0, 'BOT', 'LEC', 0),
  ('lc22-arrow', 'lc', 62, 0, 'BOT', 'LCS', 0),
  ('lc22-ice', 'lc', 69, 0, 'BOT', 'LCK', 0),
  ('lc22-cheoni', 'lc', 68, 0, 'BOT', 'LCK', 0),
  ('lc22-gamin', 'lc', 69, 0, 'BOT', 'LCK', 0),
  ('lc22-wink', 'lc', 72, 0, 'BOT', 'LPL', 0),
  ('lc22-oner', 'lc', 97, 0, 'JGL', 'LCK', 0),
  ('lc22-kanavi', 'lc', 93, 0, 'JGL', 'LPL', 0),
  ('lc22-xlb', 'lc', 85, 0, 'JGL', 'LPL', 0),
  ('lc22-inspired', 'lc', 81, 0, 'JGL', 'LCS', 0),
  ('lc22-peanut', 'lc', 96, 0, 'JGL', 'LCK', 0),
  ('lc22-wei', 'lc', 90, 0, 'JGL', 'LPL', 0),
  ('lc22-santorin', 'lc', 79, 0, 'JGL', 'LCS', 0),
  ('lc22-canyon', 'lc', 95, 0, 'JGL', 'LCK', 0),
  ('lc22-elyoya', 'lc', 82, 0, 'JGL', 'LEC', 0),
  ('lc22-junjia', 'lc', 82, 0, 'JGL', 'LPL', 0),
  ('lc22-jankos', 'lc', 83, 0, 'JGL', 'LEC', 0),
  ('lc22-blaber', 'lc', 77, 0, 'JGL', 'LCS', 0),
  ('lc22-tian', 'lc', 87, 0, 'JGL', 'LPL', 0),
  ('lc22-karsa', 'lc', 85, 0, 'JGL', 'LPL', 0),
  ('lc22-pyosik', 'lc', 88, 0, 'JGL', 'LCK', 0),
  ('lc22-razork', 'lc', 77, 0, 'JGL', 'LEC', 0),
  ('lc22-xun', 'lc', 78, 0, 'JGL', 'LPL', 0),
  ('lc22-jiejie', 'lc', 85, 0, 'JGL', 'LPL', 0),
  ('lc22-malrang', 'lc', 80, 0, 'JGL', 'LEC', 0),
  ('lc22-closer', 'lc', 77, 0, 'JGL', 'LCS', 0),
  ('lc22-clid', 'lc', 84, 0, 'JGL', 'LPL', 0),
  ('lc22-tarzan', 'lc', 85, 0, 'JGL', 'LPL', 0),
  ('lc22-haru', 'lc', 78, 0, 'JGL', 'LEC', 0),
  ('lc22-pridestalkr', 'lc', 71, 0, 'JGL', 'LCS', 0),
  ('lc22-raptor', 'lc', 70, 0, 'JGL', 'LCK', 0),
  ('lc22-sofm', 'lc', 82, 0, 'JGL', 'LPL', 0),
  ('lc22-selfmade', 'lc', 76, 0, 'JGL', 'LEC', 0),
  ('lc22-cuzz', 'lc', 84, 0, 'JGL', 'LCK', 0),
  ('lc22-weiwei', 'lc', 83, 0, 'JGL', 'LPL', 0),
  ('lc22-xiaohao', 'lc', 84, 0, 'JGL', 'LPL', 0),
  ('lc22-beichuan', 'lc', 83, 0, 'JGL', 'LPL', 0),
  ('lc22-croco', 'lc', 83, 0, 'JGL', 'LCK', 0),
  ('lc22-spica', 'lc', 76, 0, 'JGL', 'LCS', 0),
  ('lc22-markoon', 'lc', 79, 0, 'JGL', 'LEC', 0),
  ('lc22-leyan', 'lc', 82, 0, 'JGL', 'LPL', 0),
  ('lc22-xiaopeng', 'lc', 80, 0, 'JGL', 'LPL', 0),
  ('lc22-juhan', 'lc', 84, 0, 'JGL', 'LCK', 0),
  ('lc22-aki', 'lc', 81, 0, 'JGL', 'LPL', 0),
  ('lc22-contractz', 'lc', 71, 0, 'JGL', 'LCS', 0),
  ('lc22-shlatan', 'lc', 74, 0, 'JGL', 'LEC', 0),
  ('lc22-josedeodo', 'lc', 75, 0, 'JGL', 'LCS', 0),
  ('lc22-xerxe', 'lc', 73, 0, 'JGL', 'LCS', 0),
  ('lc22-can', 'lc', 73, 0, 'JGL', 'LPL', 0),
  ('lc22-shad0w', 'lc', 81, 0, 'JGL', 'LPL', 0),
  ('lc22-dread', 'lc', 82, 0, 'JGL', 'LCK', 0),
  ('lc22-youngjae', 'lc', 80, 0, 'JGL', 'LCK', 0),
  ('lc22-river', 'lc', 74, 0, 'JGL', 'LCS', 0),
  ('lc22-beishang', 'lc', 81, 0, 'JGL', 'LPL', 0),
  ('lc22-umti', 'lc', 80, 0, 'JGL', 'LCK', 0),
  ('lc22-h4cker', 'lc', 81, 0, 'JGL', 'LPL', 0),
  ('lc22-sylvie', 'lc', 73, 0, 'JGL', 'LCK', 0),
  ('lc22-exyu', 'lc', 63, 0, 'JGL', 'LCS', 0),
  ('lc22-iconic', 'lc', 63, 0, 'JGL', 'LCS', 0),
  ('lc22-willer', 'lc', 78, 0, 'JGL', 'LCK', 0),
  ('lc22-zanzarah', 'lc', 75, 0, 'JGL', 'LEC', 0),
  ('lc22-ellim', 'lc', 79, 0, 'JGL', 'LCK', 0),
  ('lc22-onfleek', 'lc', 80, 0, 'JGL', 'LCK', 0),
  ('lc22-kenvi', 'lc', 63, 0, 'JGL', 'LCS', 0),
  ('lc22-gilius', 'lc', 75, 0, 'JGL', 'LEC', 0),
  ('lc22-kui', 'lc', 78, 0, 'JGL', 'LPL', 0),
  ('lc22-frigid', 'lc', 69, 0, 'JGL', 'LPL', 0),
  ('lc22-view', 'lc', 84, 0, 'JGL', 'LPL', 0),
  ('lc22-cinkrof', 'lc', 74, 0, 'JGL', 'LEC', 0),
  ('lc22-chieftain', 'lc', 78, 0, 'JGL', 'LPL', 0),
  ('lc22-chovy', 'lc', 97, 0, 'MID', 'LCK', 0),
  ('lc22-knight-zhuo-ding', 'lc', 89, 0, 'MID', 'LPL', 0),
  ('lc22-xiaohu', 'lc', 93, 0, 'MID', 'LPL', 0),
  ('lc22-larssen', 'lc', 82, 0, 'MID', 'LEC', 0),
  ('lc22-bjergsen', 'lc', 81, 0, 'MID', 'LCS', 0),
  ('lc22-dream', 'lc', 73, 0, 'MID', 'LPL', 0),
  ('lc22-rookie', 'lc', 91, 0, 'MID', 'LPL', 0),
  ('lc22-zeka', 'lc', 89, 0, 'MID', 'LCK', 0),
  ('lc22-scout', 'lc', 90, 0, 'MID', 'LPL', 0),
  ('lc22-yagao', 'lc', 89, 0, 'MID', 'LPL', 0),
  ('lc22-faker', 'lc', 99, 0, 'MID', 'LCK', 0),
  ('lc22-caps', 'lc', 83, 0, 'MID', 'LEC', 0),
  ('lc22-angel', 'lc', 86, 0, 'MID', 'LPL', 0),
  ('lc22-vetheo', 'lc', 81, 0, 'MID', 'LEC', 0),
  ('lc22-jensen', 'lc', 78, 0, 'MID', 'LCS', 0),
  ('lc22-showmaker', 'lc', 91, 0, 'MID', 'LCK', 0),
  ('lc22-nisqy', 'lc', 79, 0, 'MID', 'LEC', 0),
  ('lc22-humanoid', 'lc', 80, 0, 'MID', 'LEC', 0),
  ('lc22-doinb', 'lc', 86, 0, 'MID', 'LPL', 0),
  ('lc22-fofo', 'lc', 82, 0, 'MID', 'LPL', 0),
  ('lc22-jojopyun', 'lc', 77, 0, 'MID', 'LCS', 0),
  ('lc22-ucal', 'lc', 83, 0, 'MID', 'LPL', 0),
  ('lc22-vicla', 'lc', 84, 0, 'MID', 'LCK', 0),
  ('lc22-abbedagge', 'lc', 77, 0, 'MID', 'LCS', 0),
  ('lc22-creme', 'lc', 84, 0, 'MID', 'LPL', 0),
  ('lc22-lava', 'lc', 81, 0, 'MID', 'LCK', 0),
  ('lc22-clozer', 'lc', 81, 0, 'MID', 'LCK', 0),
  ('lc22-xiye', 'lc', 78, 0, 'MID', 'LPL', 0),
  ('lc22-nukeduck', 'lc', 77, 0, 'MID', 'LEC', 0),
  ('lc22-fate', 'lc', 82, 0, 'MID', 'LCK', 0),
  ('lc22-perkz', 'lc', 78, 0, 'MID', 'LEC', 0),
  ('lc22-care', 'lc', 82, 0, 'MID', 'LPL', 0),
  ('lc22-toucouille', 'lc', 76, 0, 'MID', 'LCS', 0),
  ('lc22-strive', 'lc', 81, 0, 'MID', 'LPL', 0),
  ('lc22-icon', 'lc', 82, 0, 'MID', 'LPL', 0),
  ('lc22-sertuss', 'lc', 76, 0, 'MID', 'LEC', 0),
  ('lc22-forge', 'lc', 81, 0, 'MID', 'LPL', 0),
  ('lc22-maple', 'lc', 75, 0, 'MID', 'LCS', 0),
  ('lc22-mole', 'lc', 78, 0, 'MID', 'LPL', 0),
  ('lc22-gori', 'lc', 81, 0, 'MID', 'LPL', 0),
  ('lc22-palafox', 'lc', 73, 0, 'MID', 'LCS', 0),
  ('lc22-cryin', 'lc', 82, 0, 'MID', 'LPL', 0),
  ('lc22-reeker', 'lc', 74, 0, 'MID', 'LEC', 0),
  ('lc22-quid', 'lc', 73, 0, 'MID', 'LCK', 0),
  ('lc22-ry0ma', 'lc', 62, 0, 'MID', 'LCS', 0),
  ('lc22-ablazeolive', 'lc', 74, 0, 'MID', 'LCS', 0),
  ('lc22-powerofevil', 'lc', 76, 0, 'MID', 'LCS', 0),
  ('lc22-haichao', 'lc', 71, 0, 'MID', 'LPL', 0),
  ('lc22-blue', 'lc', 72, 0, 'MID', 'LCS', 0),
  ('lc22-bdd', 'lc', 82, 0, 'MID', 'LCK', 0),
  ('lc22-yuekai', 'lc', 78, 0, 'MID', 'LPL', 0),
  ('lc22-shanks', 'lc', 81, 0, 'MID', 'LPL', 0),
  ('lc22-takeover', 'lc', 61, 0, 'MID', 'LCS', 0),
  ('lc22-aria', 'lc', 81, 0, 'MID', 'LCK', 0),
  ('lc22-dajor', 'lc', 74, 0, 'MID', 'LEC', 0),
  ('lc22-fiesta', 'lc', 73, 0, 'MID', 'LCK', 0),
  ('lc22-nuclearint', 'lc', 75, 0, 'MID', 'LEC', 0),
  ('lc22-yeg', 'lc', 78, 0, 'MID', 'LPL', 0),
  ('lc22-keaiduo', 'lc', 73, 0, 'MID', 'LCS', 0),
  ('lc22-karis', 'lc', 77, 0, 'MID', 'LCK', 0),
  ('lc22-captain-luo-fei-yang', 'lc', 72, 0, 'MID', 'LPL', 0),
  ('lc22-jay', 'lc', 77, 0, 'MID', 'LPL', 0),
  ('lc22-keria', 'lc', 99, 0, 'SUP', 'LCK', 0),
  ('lc22-zven', 'lc', 79, 0, 'SUP', 'LCS', 0),
  ('lc22-missing', 'lc', 89, 0, 'SUP', 'LPL', 0),
  ('lc22-kellin', 'lc', 91, 0, 'SUP', 'LCK', 0),
  ('lc22-lehends', 'lc', 95, 0, 'SUP', 'LCK', 0),
  ('lc22-targamas', 'lc', 83, 0, 'SUP', 'LEC', 0),
  ('lc22-ming', 'lc', 93, 0, 'SUP', 'LPL', 0),
  ('lc22-mark', 'lc', 90, 0, 'SUP', 'LPL', 0),
  ('lc22-ppgod', 'lc', 86, 0, 'SUP', 'LPL', 0),
  ('lc22-trymbi', 'lc', 78, 0, 'SUP', 'LEC', 0),
  ('lc22-beryl', 'lc', 91, 0, 'SUP', 'LCK', 0),
  ('lc22-corejj', 'lc', 82, 0, 'SUP', 'LCS', 0),
  ('lc22-vulcan', 'lc', 79, 0, 'SUP', 'LCS', 0),
  ('lc22-meiko', 'lc', 89, 0, 'SUP', 'LPL', 0),
  ('lc22-huhi', 'lc', 78, 0, 'SUP', 'LCS', 0),
  ('lc22-eyla', 'lc', 66, 0, 'SUP', 'LCS', 0),
  ('lc22-poome', 'lc', 74, 0, 'SUP', 'LCS', 0),
  ('lc22-hang', 'lc', 84, 0, 'SUP', 'LPL', 0),
  ('lc22-kaiser', 'lc', 80, 0, 'SUP', 'LEC', 0),
  ('lc22-yaoyao', 'lc', 85, 0, 'SUP', 'LPL', 0),
  ('lc22-iwandy', 'lc', 83, 0, 'SUP', 'LPL', 0),
  ('lc22-hylissang', 'lc', 77, 0, 'SUP', 'LEC', 0),
  ('lc22-crisp', 'lc', 88, 0, 'SUP', 'LPL', 0),
  ('lc22-life', 'lc', 86, 0, 'SUP', 'LCK', 0),
  ('lc22-jerry', 'lc', 73, 0, 'SUP', 'LPL', 0),
  ('lc22-on', 'lc', 83, 0, 'SUP', 'LPL', 0),
  ('lc22-lvmao', 'lc', 84, 0, 'SUP', 'LPL', 0),
  ('lc22-labrov', 'lc', 76, 0, 'SUP', 'LEC', 0),
  ('lc22-chime', 'lc', 64, 0, 'SUP', 'LCS', 0),
  ('lc22-jeonghoon', 'lc', 77, 0, 'SUP', 'LEC', 0),
  ('lc22-snowflower', 'lc', 82, 0, 'SUP', 'LCK', 0),
  ('lc22-mikyx', 'lc', 79, 0, 'SUP', 'LEC', 0),
  ('lc22-zorah', 'lc', 82, 0, 'SUP', 'LPL', 0),
  ('lc22-winsome', 'lc', 74, 0, 'SUP', 'LCS', 0),
  ('lc22-kael', 'lc', 81, 0, 'SUP', 'LCK', 0),
  ('lc22-biofrost', 'lc', 75, 0, 'SUP', 'LCS', 0),
  ('lc22-peter', 'lc', 73, 0, 'SUP', 'LCK', 0),
  ('lc22-cold', 'lc', 81, 0, 'SUP', 'LPL', 0),
  ('lc22-isles', 'lc', 63, 0, 'SUP', 'LCS', 0),
  ('lc22-qiuqiu', 'lc', 79, 0, 'SUP', 'LPL', 0),
  ('lc22-mersa', 'lc', 76, 0, 'SUP', 'LEC', 0),
  ('lc22-hoit', 'lc', 84, 0, 'SUP', 'LCK', 0),
  ('lc22-advienne', 'lc', 75, 0, 'SUP', 'LEC', 0),
  ('lc22-olleh', 'lc', 75, 0, 'SUP', 'LCS', 0),
  ('lc22-erdote', 'lc', 75, 0, 'SUP', 'LEC', 0),
  ('lc22-zhuo', 'lc', 81, 0, 'SUP', 'LPL', 0),
  ('lc22-treatz', 'lc', 76, 0, 'SUP', 'LEC', 0),
  ('lc22-lospa', 'lc', 71, 0, 'SUP', 'LCK', 0),
  ('lc22-aphromoo', 'lc', 74, 0, 'SUP', 'LCS', 0),
  ('lc22-southwind', 'lc', 82, 0, 'SUP', 'LPL', 0),
  ('lc22-jinjiao', 'lc', 80, 0, 'SUP', 'LPL', 0),
  ('lc22-yuyanjia', 'lc', 80, 0, 'SUP', 'LPL', 0),
  ('lc22-moham', 'lc', 80, 0, 'SUP', 'LCK', 0),
  ('lc22-mia', 'lc', 62, 0, 'SUP', 'LCS', 0),
  ('lc22-delight', 'lc', 81, 0, 'SUP', 'LCK', 0),
  ('lc22-miaoniu', 'lc', 69, 0, 'SUP', 'LPL', 0),
  ('lc22-lucas-li-tan-pan-ao', 'lc', 81, 0, 'SUP', 'LPL', 0),
  ('lc22-bible', 'lc', 72, 0, 'SUP', 'LCK', 0),
  ('lc22-shiauc', 'lc', 80, 0, 'SUP', 'LPL', 0),
  ('lc22-shenyi', 'lc', 59, 0, 'SUP', 'LCS', 0),
  ('lc22-vsta', 'lc', 80, 0, 'SUP', 'LCK', 0),
  ('lc22-kedaya', 'lc', 81, 0, 'SUP', 'LPL', 0),
  ('lc22-baut', 'lc', 70, 0, 'SUP', 'LCK', 0),
  ('lc22-limit', 'lc', 74, 0, 'SUP', 'LEC', 0),
  ('lc22-heal-peng-jun-jie', 'lc', 79, 0, 'SUP', 'LPL', 0),
  ('lc22-yursan', 'lc', 60, 0, 'SUP', 'LCS', 0),
  ('lc22-effort', 'lc', 78, 0, 'SUP', 'LCK', 0),
  ('lc22-promisq', 'lc', 74, 0, 'SUP', 'LEC', 0),
  ('lc22-ignar', 'lc', 71, 0, 'SUP', 'LCS', 0),
  ('lc22-destiny', 'lc', 64, 0, 'SUP', 'LCS', 0),
  ('lc22-zeus', 'lc', 99, 0, 'TOP', 'LCK', 0),
  ('lc22-369', 'lc', 94, 0, 'TOP', 'LPL', 0),
  ('lc22-doran', 'lc', 95, 0, 'TOP', 'LCK', 0),
  ('lc22-fudge', 'lc', 76, 0, 'TOP', 'LCS', 0),
  ('lc22-brokenblade', 'lc', 83, 0, 'TOP', 'LEC', 0),
  ('lc22-bin', 'lc', 91, 0, 'TOP', 'LPL', 0),
  ('lc22-bwipo', 'lc', 81, 0, 'TOP', 'LCS', 0),
  ('lc22-flandre', 'lc', 89, 0, 'TOP', 'LPL', 0),
  ('lc22-breathe', 'lc', 89, 0, 'TOP', 'LPL', 0),
  ('lc22-rich', 'lc', 88, 0, 'TOP', 'LPL', 0),
  ('lc22-summit', 'lc', 88, 0, 'TOP', 'LPL', 0),
  ('lc22-odoamne', 'lc', 80, 0, 'TOP', 'LEC', 0),
  ('lc22-ssumday', 'lc', 81, 0, 'TOP', 'LCS', 0),
  ('lc22-impact', 'lc', 80, 0, 'TOP', 'LCS', 0),
  ('lc22-wayward', 'lc', 88, 0, 'TOP', 'LPL', 0),
  ('lc22-nuguri', 'lc', 90, 0, 'TOP', 'LCK', 0),
  ('lc22-kingen', 'lc', 89, 0, 'TOP', 'LCK', 0),
  ('lc22-theshy', 'lc', 92, 0, 'TOP', 'LPL', 0),
  ('lc22-shanji', 'lc', 84, 0, 'TOP', 'LPL', 0),
  ('lc22-alphari', 'lc', 80, 0, 'TOP', 'LEC', 0),
  ('lc22-xiaolaohu', 'lc', 81, 0, 'TOP', 'LPL', 0),
  ('lc22-armut', 'lc', 77, 0, 'TOP', 'LEC', 0),
  ('lc22-xiaoxiang', 'lc', 80, 0, 'TOP', 'LPL', 0),
  ('lc22-wunder', 'lc', 78, 0, 'TOP', 'LEC', 0),
  ('lc22-rascal', 'lc', 87, 0, 'TOP', 'LCK', 0),
  ('lc22-ale', 'lc', 83, 0, 'TOP', 'LPL', 0),
  ('lc22-dhokla', 'lc', 65, 0, 'TOP', 'LCS', 0),
  ('lc22-finn', 'lc', 78, 0, 'TOP', 'LEC', 0),
  ('lc22-jenax', 'lc', 77, 0, 'TOP', 'LEC', 0),
  ('lc22-canna', 'lc', 85, 0, 'TOP', 'LCK', 0),
  ('lc22-irrelevant', 'lc', 76, 0, 'TOP', 'LEC', 0),
  ('lc22-burdol', 'lc', 85, 0, 'TOP', 'LCK', 0),
  ('lc22-hirit', 'lc', 76, 0, 'TOP', 'LEC', 0),
  ('lc22-cube', 'lc', 80, 0, 'TOP', 'LPL', 0),
  ('lc22-zika', 'lc', 82, 0, 'TOP', 'LPL', 0),
  ('lc22-zdz', 'lc', 81, 0, 'TOP', 'LPL', 0),
  ('lc22-hoya', 'lc', 76, 0, 'TOP', 'LCK', 0),
  ('lc22-kiin', 'lc', 83, 0, 'TOP', 'LCK', 0),
  ('lc22-darshan', 'lc', 64, 0, 'TOP', 'LCS', 0),
  ('lc22-vizicsacsi', 'lc', 75, 0, 'TOP', 'LEC', 0),
  ('lc22-solo', 'lc', 73, 0, 'TOP', 'LCS', 0),
  ('lc22-fearness', 'lc', 81, 0, 'TOP', 'LPL', 0),
  ('lc22-huni', 'lc', 74, 0, 'TOP', 'LCS', 0),
  ('lc22-dove', 'lc', 75, 0, 'TOP', 'LCK', 0),
  ('lc22-neny', 'lc', 79, 0, 'TOP', 'LPL', 0),
  ('lc22-sw0rd', 'lc', 78, 0, 'TOP', 'LCK', 0),
  ('lc22-zoom', 'lc', 81, 0, 'TOP', 'LPL', 0),
  ('lc22-biubiu', 'lc', 80, 0, 'TOP', 'LPL', 0),
  ('lc22-chelizi', 'lc', 79, 0, 'TOP', 'LPL', 0),
  ('lc22-philip', 'lc', 61, 0, 'TOP', 'LCS', 0),
  ('lc22-zs', 'lc', 79, 0, 'TOP', 'LPL', 0),
  ('lc22-morgan', 'lc', 80, 0, 'TOP', 'LCK', 0),
  ('lc22-licorice', 'lc', 74, 0, 'TOP', 'LCS', 0),
  ('lc22-whiteknight', 'lc', 75, 0, 'TOP', 'LEC', 0),
  ('lc22-gamsu', 'lc', 61, 0, 'TOP', 'LCS', 0),
  ('lc22-aliez', 'lc', 71, 0, 'TOP', 'LPL', 0),
  ('lc22-fakegod', 'lc', 73, 0, 'TOP', 'LCS', 0),
  ('lc22-adam', 'lc', 74, 0, 'TOP', 'LEC', 0),
  ('lc22-kumo', 'lc', 76, 0, 'TOP', 'LCS', 0),
  ('lc22-dudu', 'lc', 80, 0, 'TOP', 'LCK', 0),
  ('lc22-hoon', 'lc', 60, 0, 'TOP', 'LCS', 0),
  ('lc22-jenkins', 'lc', 62, 0, 'TOP', 'LCS', 0),
  ('lc22-new', 'lc', 80, 0, 'TOP', 'LPL', 0),
  ('lc22-pandac', 'lc', 69, 0, 'TOP', 'LPL', 0),
  ('lc22-agresivoo', 'lc', 74, 0, 'TOP', 'LEC', 0),
  ('lc22-revenge', 'lc', 74, 0, 'TOP', 'LCS', 0),
  ('lc22-tony-top', 'lc', 61, 0, 'TOP', 'LCS', 0),
  ('lc22-demon', 'lc', 71, 0, 'TOP', 'LPL', 0),
  ('lc22-705', 'lc', 69, 0, 'TOP', 'LPL', 1),
  ('lc22-blessing', 'lc', 69, 0, 'SUP', 'LCK', 1),
  ('lc22-clear', 'lc', 74, 0, 'TOP', 'LCK', 1),
  ('lc22-dndn', 'lc', 71, 0, 'TOP', 'LCK', 1),
  ('lc22-feisty', 'lc', 69, 0, 'MID', 'LCK', 1),
  ('lc22-hambak', 'lc', 71, 0, 'JGL', 'LCK', 1),
  ('lc22-jun', 'lc', 77, 0, 'SUP', 'LCK', 1),
  ('lc22-listo', 'lc', 67, 0, 'JGL', 'LCK', 1),
  ('lc22-loopy', 'lc', 69, 0, 'SUP', 'LCK', 1),
  ('lc22-peach', 'lc', 75, 0, 'JGL', 'LCK', 1),
  ('lc22-prove', 'lc', 70, 0, 'SUP', 'LCK', 1),
  ('lc22-seonbi-koo-kwan-mo', 'lc', 71, 0, 'JGL', 'LCK', 1),
  ('lc22-setab', 'lc', 72, 0, 'MID', 'LCK', 1),
  ('lc22-soboro', 'lc', 71, 0, 'TOP', 'LCK', 1),
  ('lc22-ten10', 'lc', 67, 0, 'MID', 'LCK', 1),
  ('lc22-zest', 'lc', 72, 0, 'TOP', 'LCK', 1),
  ('lc22-0909', 'lc', 70, 0, 'MID', 'LPL', 1),
  ('lc22-harder', 'lc', 70, 0, 'MID', 'LPL', 1),
  ('lc22-hery', 'lc', 73, 0, 'TOP', 'LPL', 1),
  ('lc22-invincible', 'lc', 74, 0, 'TOP', 'LPL', 1),
  ('lc22-ke', 'lc', 67, 0, 'SUP', 'LPL', 1),
  ('lc22-bradley', 'lc', 65, 0, 'TOP', 'LCS', 1),
  ('lc22-breezy', 'lc', 63, 0, 'SUP', 'LCS', 1),
  ('lc22-chad', 'lc', 61, 0, 'JGL', 'LCS', 1),
  ('lc22-hyper', 'lc', 59, 0, 'JGL', 'LCS', 1),
  ('lc22-joey', 'lc', 63, 0, 'SUP', 'LCS', 1),
  ('lc22-k1ng', 'lc', 64, 0, 'BOT', 'LCS', 1),
  ('lc22-lider', 'lc', 60, 0, 'MID', 'LCS', 1),
  ('lc22-prismal', 'lc', 60, 0, 'BOT', 'LCS', 1),
  ('lc22-rosethorn', 'lc', 62, 0, 'JGL', 'LCS', 1),
  ('lc22-s0ul', 'lc', 62, 0, 'TOP', 'LCS', 1),
  ('lc22-tenacity', 'lc', 66, 0, 'TOP', 'LCS', 1),
  ('lc22-triple', 'lc', 64, 0, 'MID', 'LCS', 1),
  ('lc22-v1per', 'lc', 62, 0, 'TOP', 'LCS', 1),
  ('lc22-yeon', 'lc', 65, 0, 'BOT', 'LCS', 1),
  ('lc22-bull', 'lc', 72, 0, 'BOT', 'LCK', 1),
  ('lc22-bulldog', 'lc', 73, 0, 'MID', 'LCK', 1),
  ('lc22-castle', 'lc', 71, 0, 'TOP', 'LCK', 1),
  ('lc22-citrus', 'lc', 71, 0, 'JGL', 'LCK', 1),
  ('lc22-courage', 'lc', 69, 0, 'JGL', 'LCK', 1),
  ('lc22-duro', 'lc', 72, 0, 'SUP', 'LCK', 1),
  ('lc22-enosh', 'lc', 67, 0, 'BOT', 'LCK', 1),
  ('lc22-fisher', 'lc', 71, 0, 'MID', 'LCK', 1),
  ('lc22-forest', 'lc', 73, 0, 'JGL', 'LCK', 1),
  ('lc22-goliath', 'lc', 69, 0, 'SUP', 'LCK', 1),
  ('lc22-illlima', 'lc', 72, 0, 'TOP', 'LCK', 1),
  ('lc22-jiwoo', 'lc', 73, 0, 'BOT', 'LCK', 1),
  ('lc22-junwon', 'lc', 68, 0, 'SUP', 'LCK', 1),
  ('lc22-kabbie', 'lc', 71, 0, 'SUP', 'LCK', 1),
  ('lc22-kingdom', 'lc', 67, 0, 'SUP', 'LCK', 1),
  ('lc22-kingkong-byeon-jeong-hyeon', 'lc', 70, 0, 'BOT', 'LCK', 1),
  ('lc22-lody', 'lc', 67, 0, 'JGL', 'LCK', 1),
  ('lc22-loki', 'lc', 67, 0, 'MID', 'LCK', 1),
  ('lc22-lucid', 'lc', 75, 0, 'JGL', 'LCK', 1),
  ('lc22-lukalux', 'lc', 67, 0, 'TOP', 'LCK', 1),
  ('lc22-lure', 'lc', 69, 0, 'BOT', 'LCK', 1),
  ('lc22-mask', 'lc', 74, 0, 'MID', 'LCK', 1),
  ('lc22-meaning', 'lc', 71, 0, 'TOP', 'LCK', 1),
  ('lc22-minit', 'lc', 71, 0, 'SUP', 'LCK', 1),
  ('lc22-noah', 'lc', 74, 0, 'BOT', 'LCK', 1),
  ('lc22-pangsu', 'lc', 72, 0, 'JGL', 'LCK', 1),
  ('lc22-peyz', 'lc', 73, 0, 'BOT', 'LCK', 1),
  ('lc22-photon', 'lc', 75, 0, 'TOP', 'LCK', 1),
  ('lc22-piero', 'lc', 69, 0, 'SUP', 'LCK', 1),
  ('lc22-pleata', 'lc', 73, 0, 'BOT', 'LCK', 1),
  ('lc22-pollu', 'lc', 67, 0, 'SUP', 'LCK', 1),
  ('lc22-pullbae', 'lc', 72, 0, 'MID', 'LCK', 1),
  ('lc22-rahel', 'lc', 73, 0, 'BOT', 'LCK', 1),
  ('lc22-rebel', 'lc', 74, 0, 'SUP', 'LCK', 1),
  ('lc22-roamer', 'lc', 69, 0, 'MID', 'LCK', 1),
  ('lc22-rooster', 'lc', 69, 0, 'TOP', 'LCK', 1),
  ('lc22-sponge', 'lc', 71, 0, 'JGL', 'LCK', 1),
  ('lc22-starlit', 'lc', 69, 0, 'MID', 'LCK', 1),
  ('lc22-thanatos-park-seung-kyu', 'lc', 72, 0, 'TOP', 'LCK', 1),
  ('lc22-tlong', 'lc', 64, 0, 'BOT', 'LCK', 1),
  ('lc22-toland', 'lc', 73, 0, 'MID', 'LCK', 1),
  ('lc22-trigger', 'lc', 72, 0, 'BOT', 'LCK', 1),
  ('lc22-valkyrie', 'lc', 68, 0, 'BOT', 'LCK', 1),
  ('lc22-way', 'lc', 68, 0, 'SUP', 'LCK', 1),
  ('lc22-winner', 'lc', 70, 0, 'JGL', 'LCK', 1),
  ('lc22-winthor', 'lc', 69, 0, 'MID', 'LCK', 1),
  ('lc22-10ng', 'lc', 71, 0, 'MID', 'LPL', 1),
  ('lc22-1in', 'lc', 66, 0, 'SUP', 'LPL', 1),
  ('lc22-1xn', 'lc', 72, 0, 'BOT', 'LPL', 1),
  ('lc22-2y1', 'lc', 71, 0, 'BOT', 'LPL', 1),
  ('lc22-5k', 'lc', 72, 0, 'TOP', 'LPL', 1),
  ('lc22-aspire', 'lc', 72, 0, 'TOP', 'LPL', 1),
  ('lc22-asura', 'lc', 71, 0, 'BOT', 'LPL', 1),
  ('lc22-bafang', 'lc', 75, 0, 'SUP', 'LPL', 1),
  ('lc22-baiyu', 'lc', 66, 0, 'SUP', 'LPL', 1),
  ('lc22-bat-gao-jun', 'lc', 70, 0, 'BOT', 'LPL', 1),
  ('lc22-beige', 'lc', 71, 0, 'JGL', 'LPL', 1),
  ('lc22-bkr', 'lc', 68, 0, 'SUP', 'LPL', 1),
  ('lc22-bowen', 'lc', 68, 0, 'TOP', 'LPL', 1),
  ('lc22-brave', 'lc', 67, 0, 'JGL', 'LPL', 1),
  ('lc22-bulukaka', 'lc', 68, 0, 'MID', 'LPL', 1),
  ('lc22-cerasus', 'lc', 70, 0, 'SUP', 'LPL', 1),
  ('lc22-chips-gong-jia-hao', 'lc', 66, 0, 'BOT', 'LPL', 1),
  ('lc22-clever9', 'lc', 70, 0, 'TOP', 'LPL', 1),
  ('lc22-climber', 'lc', 69, 0, 'JGL', 'LPL', 1),
  ('lc22-clot', 'lc', 66, 0, 'TOP', 'LPL', 1),
  ('lc22-coten', 'lc', 70, 0, 'TOP', 'LPL', 1),
  ('lc22-cyku', 'lc', 71, 0, 'MID', 'LPL', 1),
  ('lc22-daisy', 'lc', 66, 0, 'JGL', 'LPL', 1),
  ('lc22-danny1018', 'lc', 68, 0, 'TOP', 'LPL', 1),
  ('lc22-darwin', 'lc', 72, 0, 'JGL', 'LPL', 1),
  ('lc22-decade', 'lc', 72, 0, 'TOP', 'LPL', 1),
  ('lc22-doing', 'lc', 68, 0, 'MID', 'LPL', 1),
  ('lc22-dt99', 'lc', 67, 0, 'JGL', 'LPL', 1),
  ('lc22-eight-lin-jie', 'lc', 71, 0, 'JGL', 'LPL', 1),
  ('lc22-eisley', 'lc', 69, 0, 'BOT', 'LPL', 1),
  ('lc22-erha', 'lc', 71, 0, 'MID', 'LPL', 1),
  ('lc22-fahai', 'lc', 72, 0, 'SUP', 'LPL', 1),
  ('lc22-fatfish', 'lc', 69, 0, 'JGL', 'LPL', 1),
  ('lc22-feather', 'lc', 70, 0, 'SUP', 'LPL', 1),
  ('lc22-fmj', 'lc', 66, 0, 'BOT', 'LPL', 1),
  ('lc22-forse-xie-kuai', 'lc', 72, 0, 'MID', 'LPL', 1),
  ('lc22-fzy', 'lc', 69, 0, 'SUP', 'LPL', 1),
  ('lc22-fzz', 'lc', 68, 0, 'SUP', 'LPL', 1),
  ('lc22-guang', 'lc', 66, 0, 'SUP', 'LPL', 1),
  ('lc22-haoye', 'lc', 70, 0, 'JGL', 'LPL', 1),
  ('lc22-hoshiyoru', 'lc', 67, 0, 'JGL', 'LPL', 1),
  ('lc22-hungry', 'lc', 70, 0, 'BOT', 'LPL', 1),
  ('lc22-icecoke', 'lc', 70, 0, 'JGL', 'LPL', 1),
  ('lc22-iiann', 'lc', 66, 0, 'SUP', 'LPL', 1),
  ('lc22-insulator', 'lc', 74, 0, 'MID', 'LPL', 1),
  ('lc22-jiang', 'lc', 71, 0, 'BOT', 'LPL', 1),
  ('lc22-jiaqi', 'lc', 72, 0, 'BOT', 'LPL', 1),
  ('lc22-jingyi', 'lc', 68, 0, 'BOT', 'LPL', 1),
  ('lc22-jump', 'lc', 67, 0, 'BOT', 'LPL', 1),
  ('lc22-jwei', 'lc', 73, 0, 'SUP', 'LPL', 1),
  ('lc22-kaixuan', 'lc', 70, 0, 'SUP', 'LPL', 1),
  ('lc22-kartis', 'lc', 73, 0, 'TOP', 'LPL', 1),
  ('lc22-kelin', 'lc', 68, 0, 'BOT', 'LPL', 1),
  ('lc22-l1f', 'lc', 68, 0, 'MID', 'LPL', 1),
  ('lc22-leave', 'lc', 74, 0, 'BOT', 'LPL', 1),
  ('lc22-lele', 'lc', 72, 0, 'SUP', 'LPL', 1),
  ('lc22-lhx', 'lc', 68, 0, 'JGL', 'LPL', 1),
  ('lc22-lhyz', 'lc', 69, 0, 'JGL', 'LPL', 1),
  ('lc22-liweier', 'lc', 72, 0, 'JGL', 'LPL', 1),
  ('lc22-ljun', 'lc', 71, 0, 'SUP', 'LPL', 1),
  ('lc22-lovely-mo-xiong-zi', 'lc', 70, 0, 'JGL', 'LPL', 1),
  ('lc22-lp', 'lc', 67, 0, 'BOT', 'LPL', 1),
  ('lc22-luuuck', 'lc', 67, 0, 'TOP', 'LPL', 1),
  ('lc22-m1kuya', 'lc', 71, 0, 'TOP', 'LPL', 1),
  ('lc22-maggie', 'lc', 72, 0, 'JGL', 'LPL', 1),
  ('lc22-michi', 'lc', 69, 0, 'BOT', 'LPL', 1),
  ('lc22-milkyway', 'lc', 66, 0, 'JGL', 'LPL', 1),
  ('lc22-minghai', 'lc', 68, 0, 'SUP', 'LPL', 1),
  ('lc22-mirror', 'lc', 70, 0, 'MID', 'LPL', 1),
  ('lc22-missia', 'lc', 70, 0, 'SUP', 'LPL', 1),
  ('lc22-mitsuki', 'lc', 69, 0, 'SUP', 'LPL', 1),
  ('lc22-mmy', 'lc', 70, 0, 'SUP', 'LPL', 1),
  ('lc22-monki', 'lc', 73, 0, 'JGL', 'LPL', 1),
  ('lc22-mori', 'lc', 72, 0, 'JGL', 'LPL', 1),
  ('lc22-munian', 'lc', 71, 0, 'TOP', 'LPL', 1),
  ('lc22-mysun', 'lc', 71, 0, 'SUP', 'LPL', 1),
  ('lc22-myths', 'lc', 72, 0, 'TOP', 'LPL', 1),
  ('lc22-naifen', 'lc', 66, 0, 'MID', 'LPL', 1),
  ('lc22-niket', 'lc', 70, 0, 'SUP', 'LPL', 1),
  ('lc22-novice', 'lc', 70, 0, 'MID', 'LPL', 1),
  ('lc22-nuo', 'lc', 67, 0, 'TOP', 'LPL', 1),
  ('lc22-overture', 'lc', 67, 0, 'TOP', 'LPL', 1),
  ('lc22-pinz', 'lc', 75, 0, 'MID', 'LPL', 1),
  ('lc22-pzx', 'lc', 71, 0, 'JGL', 'LPL', 1),
  ('lc22-qing', 'lc', 73, 0, 'MID', 'LPL', 1),
  ('lc22-qingzhi', 'lc', 68, 0, 'MID', 'LPL', 1),
  ('lc22-r1kka', 'lc', 70, 0, 'TOP', 'LPL', 1),
  ('lc22-ranl', 'lc', 70, 0, 'BOT', 'LPL', 1),
  ('lc22-rat-peng-qiao-yu', 'lc', 70, 0, 'BOT', 'LPL', 1),
  ('lc22-realm', 'lc', 71, 0, 'MID', 'LPL', 1),
  ('lc22-relife', 'lc', 70, 0, 'JGL', 'LPL', 1),
  ('lc22-rose-song-wen-ming', 'lc', 66, 0, 'JGL', 'LPL', 1),
  ('lc22-rosielove', 'lc', 71, 0, 'SUP', 'LPL', 1),
  ('lc22-rumiki', 'lc', 66, 0, 'TOP', 'LPL', 1),
  ('lc22-s1aytrue', 'lc', 69, 0, 'SUP', 'LPL', 1),
  ('lc22-shark', 'lc', 70, 0, 'BOT', 'LPL', 1),
  ('lc22-sky', 'lc', 67, 0, 'MID', 'LPL', 1),
  ('lc22-solokill', 'lc', 73, 0, 'TOP', 'LPL', 1),
  ('lc22-steel', 'lc', 70, 0, 'MID', 'LPL', 1),
  ('lc22-such', 'lc', 68, 0, 'BOT', 'LPL', 1),
  ('lc22-suki-mo-zi-peng', 'lc', 68, 0, 'SUP', 'LPL', 1),
  ('lc22-summer', 'lc', 66, 0, 'BOT', 'LPL', 1),
  ('lc22-tangwa', 'lc', 68, 0, 'SUP', 'LPL', 1),
  ('lc22-tangyuan', 'lc', 72, 0, 'MID', 'LPL', 1),
  ('lc22-tiga', 'lc', 67, 0, 'MID', 'LPL', 1),
  ('lc22-today', 'lc', 66, 0, 'BOT', 'LPL', 1),
  ('lc22-torch-li-jia-jie', 'lc', 69, 0, 'TOP', 'LPL', 1),
  ('lc22-tut', 'lc', 71, 0, 'BOT', 'LPL', 1),
  ('lc22-ugly', 'lc', 71, 0, 'BOT', 'LPL', 1),
  ('lc22-uneasy', 'lc', 71, 0, 'BOT', 'LPL', 1),
  ('lc22-unravel-ye-guo-wei', 'lc', 70, 0, 'TOP', 'LPL', 1),
  ('lc22-vergil', 'lc', 68, 0, 'MID', 'LPL', 1),
  ('lc22-wen', 'lc', 71, 0, 'TOP', 'LPL', 1),
  ('lc22-whisper-zhang-yun-hua', 'lc', 70, 0, 'JGL', 'LPL', 1),
  ('lc22-wunai', 'lc', 69, 0, 'SUP', 'LPL', 1),
  ('lc22-wuy', 'lc', 71, 0, 'SUP', 'LPL', 1),
  ('lc22-xhow', 'lc', 68, 0, 'JGL', 'LPL', 1),
  ('lc22-xhun', 'lc', 67, 0, 'MID', 'LPL', 1),
  ('lc22-xiamu', 'lc', 74, 0, 'SUP', 'LPL', 1),
  ('lc22-xiao17', 'lc', 73, 0, 'JGL', 'LPL', 1),
  ('lc22-xiao7', 'lc', 73, 0, 'TOP', 'LPL', 1),
  ('lc22-xiaocaobao', 'lc', 73, 0, 'MID', 'LPL', 1),
  ('lc22-xiaodai', 'lc', 67, 0, 'JGL', 'LPL', 1),
  ('lc22-xiaoxu', 'lc', 72, 0, 'TOP', 'LPL', 1),
  ('lc22-xin', 'lc', 70, 0, 'SUP', 'LPL', 1),
  ('lc22-xingye', 'lc', 72, 0, 'BOT', 'LPL', 1),
  ('lc22-xlc', 'lc', 70, 0, 'SUP', 'LPL', 1),
  ('lc22-xliang', 'lc', 67, 0, 'BOT', 'LPL', 1),
  ('lc22-xqw', 'lc', 71, 0, 'MID', 'LPL', 1),
  ('lc22-xzy', 'lc', 71, 0, 'MID', 'LPL', 1),
  ('lc22-xzz', 'lc', 69, 0, 'MID', 'LPL', 1),
  ('lc22-yanxiang', 'lc', 71, 0, 'JGL', 'LPL', 1),
  ('lc22-yawang', 'lc', 71, 0, 'SUP', 'LPL', 1),
  ('lc22-yekai', 'lc', 71, 0, 'JGL', 'LPL', 1),
  ('lc22-yesjun', 'lc', 69, 0, 'JGL', 'LPL', 1),
  ('lc22-yhp', 'lc', 68, 0, 'BOT', 'LPL', 1),
  ('lc22-ylaht', 'lc', 68, 0, 'BOT', 'LPL', 1),
  ('lc22-youxin', 'lc', 71, 0, 'JGL', 'LPL', 1),
  ('lc22-yskm', 'lc', 68, 0, 'TOP', 'LPL', 1),
  ('lc22-yummy', 'lc', 67, 0, 'MID', 'LPL', 1),
  ('lc22-zap', 'lc', 68, 0, 'BOT', 'LPL', 1),
  ('lc22-zjj', 'lc', 66, 0, 'BOT', 'LPL', 1),
  ('lc22-zzl', 'lc', 67, 0, 'MID', 'LPL', 1),
  ('lc22-zzx', 'lc', 67, 0, 'JGL', 'LPL', 1),
  ('lc22-allorim', 'lc', 59, 0, 'TOP', 'LCS', 1),
  ('lc22-anda', 'lc', 60, 0, 'JGL', 'LCS', 1),
  ('lc22-armao', 'lc', 64, 0, 'JGL', 'LCS', 1),
  ('lc22-array', 'lc', 60, 0, 'BOT', 'LCS', 1),
  ('lc22-bmfx', 'lc', 60, 0, 'BOT', 'LCS', 1),
  ('lc22-busio', 'lc', 62, 0, 'SUP', 'LCS', 1),
  ('lc22-chuz', 'lc', 59, 0, 'MID', 'LCS', 1),
  ('lc22-concept', 'lc', 60, 0, 'TOP', 'LCS', 1),
  ('lc22-copy', 'lc', 62, 0, 'MID', 'LCS', 1),
  ('lc22-damonte', 'lc', 60, 0, 'MID', 'LCS', 1),
  ('lc22-darkwings', 'lc', 62, 0, 'MID', 'LCS', 1),
  ('lc22-diamond', 'lc', 61, 0, 'SUP', 'LCS', 1),
  ('lc22-eclipse', 'lc', 62, 0, 'TOP', 'LCS', 1),
  ('lc22-frostforest', 'lc', 60, 0, 'JGL', 'LCS', 1),
  ('lc22-haeri', 'lc', 66, 0, 'MID', 'LCS', 1),
  ('lc22-insanity', 'lc', 63, 0, 'MID', 'LCS', 1),
  ('lc22-jayj', 'lc', 63, 0, 'SUP', 'LCS', 1),
  ('lc22-jimien', 'lc', 62, 0, 'MID', 'LCS', 1),
  ('lc22-kevy', 'lc', 59, 0, 'JGL', 'LCS', 1),
  ('lc22-lxwrence', 'lc', 59, 0, 'TOP', 'LCS', 1),
  ('lc22-malice', 'lc', 62, 0, 'JGL', 'LCS', 1),
  ('lc22-meech', 'lc', 61, 0, 'BOT', 'LCS', 1),
  ('lc22-perry', 'lc', 59, 0, 'JGL', 'LCS', 1),
  ('lc22-pretty', 'lc', 65, 0, 'MID', 'LCS', 1),
  ('lc22-qit0ng', 'lc', 60, 0, 'SUP', 'LCS', 1),
  ('lc22-rhino', 'lc', 61, 0, 'SUP', 'LCS', 1),
  ('lc22-sheiden', 'lc', 64, 0, 'JGL', 'LCS', 1),
  ('lc22-skytec', 'lc', 61, 0, 'SUP', 'LCS', 1),
  ('lc22-smoothie', 'lc', 61, 0, 'SUP', 'LCS', 1),
  ('lc22-soligo', 'lc', 60, 0, 'MID', 'LCS', 1),
  ('lc22-spirax', 'lc', 63, 0, 'MID', 'LCS', 1),
  ('lc22-srtty', 'lc', 61, 0, 'TOP', 'LCS', 1),
  ('lc22-sword', 'lc', 60, 0, 'SUP', 'LCS', 1),
  ('lc22-tomio', 'lc', 62, 0, 'JGL', 'LCS', 1),
  ('lc22-tomo', 'lc', 63, 0, 'BOT', 'LCS', 1),
  ('lc22-trevor', 'lc', 59, 0, 'SUP', 'LCS', 1),
  ('lc22-v1tal', 'lc', 60, 0, 'TOP', 'LCS', 1),
  ('lc22-violet', 'lc', 59, 0, 'BOT', 'LCS', 1),
  ('lc22-will', 'lc', 64, 0, 'JGL', 'LCS', 1),
  ('lc22-wixxi', 'lc', 61, 0, 'BOT', 'LCS', 1),
  ('lc22-yuuji', 'lc', 63, 0, 'JGL', 'LCS', 1),
  ('lc22-alexx', 'lc', 65, 0, 'JGL', 'LEC', 1),
  ('lc22-alois', 'lc', 67, 0, 'TOP', 'LEC', 1),
  ('lc22-alvaro', 'lc', 66, 0, 'SUP', 'LEC', 1),
  ('lc22-baca', 'lc', 66, 0, 'MID', 'LEC', 1),
  ('lc22-bean-louis-schmitz', 'lc', 66, 0, 'BOT', 'LEC', 1),
  ('lc22-beansu', 'lc', 63, 0, 'SUP', 'LEC', 1),
  ('lc22-carlsen', 'lc', 66, 0, 'TOP', 'LEC', 1),
  ('lc22-chrisberg', 'lc', 66, 0, 'BOT', 'LEC', 1),
  ('lc22-color', 'lc', 66, 0, 'TOP', 'LEC', 1),
  ('lc22-crownie', 'lc', 66, 0, 'BOT', 'LEC', 1),
  ('lc22-czajek', 'lc', 67, 0, 'MID', 'LEC', 1),
  ('lc22-dan', 'lc', 66, 0, 'JGL', 'LEC', 1),
  ('lc22-dehaste', 'lc', 62, 0, 'MID', 'LEC', 1),
  ('lc22-denvoksne', 'lc', 63, 0, 'BOT', 'LEC', 1),
  ('lc22-diplex', 'lc', 66, 0, 'MID', 'LEC', 1),
  ('lc22-dreamer-ace', 'lc', 64, 0, 'SUP', 'LEC', 1),
  ('lc22-eckas', 'lc', 67, 0, 'JGL', 'LEC', 1),
  ('lc22-efias', 'lc', 63, 0, 'SUP', 'LEC', 1),
  ('lc22-emenes', 'lc', 69, 0, 'MID', 'LEC', 1),
  ('lc22-fgg', 'lc', 66, 0, 'SUP', 'LEC', 1),
  ('lc22-fresskowy', 'lc', 65, 0, 'MID', 'LEC', 1),
  ('lc22-gadget', 'lc', 66, 0, 'BOT', 'LEC', 1),
  ('lc22-gaethan', 'lc', 64, 0, 'TOP', 'LEC', 1),
  ('lc22-hadess', 'lc', 62, 0, 'JGL', 'LEC', 1),
  ('lc22-jactroll', 'lc', 67, 0, 'SUP', 'LEC', 1),
  ('lc22-jeskla', 'lc', 67, 0, 'BOT', 'LEC', 1),
  ('lc22-jinjo', 'lc', 64, 0, 'BOT', 'LEC', 1),
  ('lc22-kackos', 'lc', 63, 0, 'TOP', 'LEC', 1),
  ('lc22-kibah', 'lc', 65, 0, 'SUP', 'LEC', 1),
  ('lc22-kikis', 'lc', 64, 0, 'SUP', 'LEC', 1),
  ('lc22-knighter', 'lc', 64, 0, 'MID', 'LEC', 1),
  ('lc22-kryze', 'lc', 69, 0, 'TOP', 'LEC', 1),
  ('lc22-leon', 'lc', 66, 0, 'SUP', 'LEC', 1),
  ('lc22-lilipp', 'lc', 62, 0, 'SUP', 'LEC', 1),
  ('lc22-lucker', 'lc', 68, 0, 'BOT', 'LEC', 1),
  ('lc22-maxi', 'lc', 66, 0, 'JGL', 'LEC', 1),
  ('lc22-mrozku', 'lc', 63, 0, 'MID', 'LEC', 1),
  ('lc22-mystiq', 'lc', 62, 0, 'SUP', 'LEC', 1),
  ('lc22-nite', 'lc', 66, 0, 'MID', 'LEC', 1),
  ('lc22-oscarinin', 'lc', 68, 0, 'TOP', 'LEC', 1),
  ('lc22-phantomles', 'lc', 65, 0, 'MID', 'LEC', 1),
  ('lc22-rabble', 'lc', 68, 0, 'JGL', 'LEC', 1),
  ('lc22-rhuckz', 'lc', 68, 0, 'SUP', 'LEC', 1),
  ('lc22-seal', 'lc', 67, 0, 'SUP', 'LEC', 1),
  ('lc22-sencux', 'lc', 67, 0, 'MID', 'LEC', 1),
  ('lc22-sheo', 'lc', 66, 0, 'JGL', 'LEC', 1),
  ('lc22-sinmivak', 'lc', 70, 0, 'TOP', 'LEC', 1),
  ('lc22-skeanz', 'lc', 70, 0, 'JGL', 'LEC', 1),
  ('lc22-supa', 'lc', 67, 0, 'BOT', 'LEC', 1),
  ('lc22-szygenda', 'lc', 70, 0, 'TOP', 'LEC', 1),
  ('lc22-taxer', 'lc', 66, 0, 'JGL', 'LEC', 1),
  ('lc22-tore', 'lc', 64, 0, 'SUP', 'LEC', 1),
  ('lc22-tynx', 'lc', 64, 0, 'JGL', 'LEC', 1),
  ('lc22-vander', 'lc', 66, 0, 'SUP', 'LEC', 1),
  ('lc22-venzer', 'lc', 65, 0, 'BOT', 'LEC', 1),
  ('lc22-wendel', 'lc', 63, 0, 'SUP', 'LEC', 1),
  ('lc22-woolite', 'lc', 65, 0, 'BOT', 'LEC', 1),
  ('lc22-xico', 'lc', 65, 0, 'MID', 'LEC', 1),
  ('lc22-zamulek', 'lc', 64, 0, 'BOT', 'LEC', 1)
on conflict (id, kind) do update set ovr = excluded.ovr, role = excluded.role, league = excluded.league, cl = excluded.cl;


-- ============================================================================
-- 20261230000000_fz_ap26.sql
-- ============================================================================
-- 자동 생성: python3 tools/ap26-sql.py — AP26 투표 보상 팩 (투표한 로그인 계정마다 1번 · 1ST ~ 3RD 15장 같은 확률 · Nominated는 안 나온다)
-- ⚠ 20261229000000_fz_lc22.sql을 쓸 거라면 그것을 먼저 실행한다 (둘 다 fz_pick을 바꾼다. 나중에 실행한 쪽이 남는다)
-- ⚠ 이 파일만으로는 아직 받을 수 없다. 출시할 때 아래 한 줄을 실행한다 (닫을 때는 false):
--      create or replace function public.ap26_released() returns boolean language sql stable as $$ select true $$;
-- AP26 카드는 이 팩에서만 나온다: 보통 팩에는 섞이지 않는다 (fz_pick의 apOnly)

insert into public.fz_pool (id, kind, ovr, dev, role, league, cl) values
  ('ap26-zeus', 'ap', 104, 0, 'TOP', 'LCK', 0),
  ('ap26-kiin', 'ap', 102, 0, 'TOP', 'LCK', 0),
  ('ap26-bin-chen-ze-bin', 'ap', 100, 0, 'TOP', 'LPL', 0),
  ('ap26-canyon', 'ap', 104, 0, 'JGL', 'LCK', 0),
  ('ap26-xun', 'ap', 102, 0, 'JGL', 'LPL', 0),
  ('ap26-oner', 'ap', 100, 0, 'JGL', 'LCK', 0),
  ('ap26-chovy', 'ap', 104, 0, 'MID', 'LCK', 0),
  ('ap26-knight-zhuo-ding', 'ap', 102, 0, 'MID', 'LPL', 0),
  ('ap26-faker', 'ap', 100, 0, 'MID', 'LCK', 0),
  ('ap26-viper-park-do-hyeon', 'ap', 104, 0, 'BOT', 'LPL', 0),
  ('ap26-ruler', 'ap', 102, 0, 'BOT', 'LCK', 0),
  ('ap26-peyz', 'ap', 100, 0, 'BOT', 'LCK', 0),
  ('ap26-keria', 'ap', 104, 0, 'SUP', 'LCK', 0),
  ('ap26-on', 'ap', 102, 0, 'SUP', 'LPL', 0),
  ('ap26-duro', 'ap', 100, 0, 'SUP', 'LCK', 0),
  ('ap26-siwoo', 'ap', 95, 0, 'TOP', 'LCK', 0),
  ('ap26-perfect-lee-seung-min', 'ap', 94, 0, 'TOP', 'LCK', 0),
  ('ap26-kanavi', 'ap', 95, 0, 'JGL', 'LCK', 0),
  ('ap26-tarzan-lee-seung-yong', 'ap', 94, 0, 'JGL', 'LPL', 0),
  ('ap26-zeka-kim-geon-woo', 'ap', 95, 0, 'MID', 'LCK', 0),
  ('ap26-showmaker', 'ap', 94, 0, 'MID', 'LCK', 0),
  ('ap26-gumayusi', 'ap', 95, 0, 'BOT', 'LCK', 0),
  ('ap26-smash-shin-geum-jae', 'ap', 94, 0, 'BOT', 'LCK', 0),
  ('ap26-delight', 'ap', 95, 0, 'SUP', 'LCK', 0),
  ('ap26-career', 'ap', 94, 0, 'SUP', 'LCK', 0)
on conflict (id, kind) do update set ovr = excluded.ovr, role = excluded.role, league = excluded.league, cl = excluded.cl;

insert into public.fz_pack_spec (id, spec) values ('ap26-vote', '{"apOnly": 1, "flat": 1, "n": 1, "mid": 101, "k": 3, "only": ["ap26-zeus", "ap26-kiin", "ap26-bin-chen-ze-bin", "ap26-canyon", "ap26-xun", "ap26-oner", "ap26-chovy", "ap26-knight-zhuo-ding", "ap26-faker", "ap26-viper-park-do-hyeon", "ap26-ruler", "ap26-peyz", "ap26-keria", "ap26-on", "ap26-duro"]}') on conflict (id) do update set spec = excluded.spec;

create or replace function public.fz_pick(q jsonb, ups text[]) returns public.fz_pool language plpgsql volatile security definer set search_path = public as $$
declare rc fz_pool; tier text; r float; p float; clw float := (select v::text::float from fz_const where k = 'CL_W');
begin
  if q ? 'mat' then
    r := random(); tier := null;
    for tier, p in select key, value::text::float from jsonb_each(q -> 'mat') loop r := r - p; exit when r <= 0; end loop;
    select * into rc from fz_pool where kind = 'mat' and id like 'mat-' || tier || '-%' order by random() limit 1;
    return rc;
  end if;
  with L as (
    select * from fz_pool c where
      (case when (q ->> 'staff') is not null then c.kind = 'staff' when (q ->> 'iconOnly') is not null then c.kind = 'icon' when (q ->> 'rsOnly') is not null then c.kind = 'rs'
            when (q ->> 'apOnly') is not null then c.kind = 'ap'
            when (q ->> 'live') is not null then c.kind = 'live' else c.kind in ('live', 'rs', 'icon', 'lc') end)
      and (q ->> 'role' is null or c.role = q ->> 'role') and (q ->> 'league' is null or c.league = q ->> 'league')
      and (coalesce((q ->> 'min')::int, 0) = 0 or c.ovr >= (q ->> 'min')::int)
      and (q -> 'only' is null or c.id in (select jsonb_array_elements_text(q -> 'only')))
  ), W as (
    select L.*, case
      when (q ->> 'flat') is not null then 1.0
      when (q ->> 'top') is not null then case when L.kind <> 'staff' and L.id in (select id from L l2 where l2.kind <> 'staff' order by l2.ovr desc limit (q ->> 'top')::int) then 1.0 else 0 end
      else (case when L.kind = 'icon' and (q ->> 'iconOnly') is null then 0.1 else 1 end) * (case when L.cl = 1 then clw else 1 end)
        * (case when L.id = any (ups) then coalesce((q ->> 'pickup')::float, 3) else 1 end)
        * (case when L.kind <> 'icon' and L.ovr >= 90 then coalesce((q ->> 'eMul')::float, 1) else 1 end)
        * (case when L.kind = 'rs' then coalesce((q ->> 'rsMul')::float, 1) else 1 end)
        / (1 + exp(((case when q ? 'field' then 30 + coalesce((L.st ->> (q ->> 'field'))::float, 0) * 3.4 else L.ovr end) - (q ->> 'mid')::float) / (q ->> 'k')::float))
    end w from L
  )
  select id, kind, ovr, dev, role, league, cl, st into rc from W where w > 0 order by ln(random()) / w desc limit 1;
  return rc;
end $$;
revoke all on function public.fz_pick(jsonb, text[]) from public, anon, authenticated;

-- 받은 카드 번호: 응답이 끊겨 화면이 카드를 못 받았을 때 다시 건네주는 데 쓴다
alter table public.ap26_claims add column if not exists cuid int;

-- 예전 방식(화면이 카드를 정해서 보냄)은 닫는다
revoke all on function public.claim_ap26(text) from public, anon, authenticated;

-- 상태: 로그인 · 투표했나 · 출시했나 · 받았나 · 받은 카드(아직 가지고 있으면)
create or replace function public.ap26_gift_state() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid(); C ap26_claims; K fz_cards;
begin
  if u is null then return jsonb_build_object('ok', true, 'member', false, 'voted', false, 'open', ap26_released(), 'got', false); end if;
  select * into C from ap26_claims where user_id = u;
  if C.cuid is not null then select * into K from fz_cards where uid = u and cuid = C.cuid and kind = 'ap' and cid = C.card and st = 'own'; end if;
  return jsonb_build_object('ok', true, 'member', is_member(), 'voted', exists (select 1 from ap26_votes where user_id = u), 'open', ap26_released(), 'got', C.user_id is not null,
    'card', case when K.uid is not null then jsonb_build_object('id', K.cid, 'k', K.kind, 'u', K.cuid, 'o', K.ovr) end);
end $$;

-- 받기: 확인 · 기록 · 뽑기를 한 번에 (중간에 실패하면 전부 없던 일이 된다). 두 번 눌러도 한 장
create or replace function public.ap26_gift() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); L jsonb;
begin
  if not is_member() then return '{"ok": false, "msg": "디스코드 또는 구글로 로그인해 주세요"}'; end if;
  if not ap26_released() then return '{"ok": false, "msg": "아직 받을 수 없습니다"}'; end if;
  if not exists (select 1 from ap26_votes where user_id = u) then return '{"ok": false, "msg": "AP26 투표에 참여한 계정만 받을 수 있습니다"}'; end if;
  perform 1 from fz_wallet where uid = u and cards_in for update;
  if not found then return '{"ok": false, "msg": "판타지 팀을 먼저 만들어 주세요"}'; end if;
  insert into ap26_claims (user_id, card) values (u, '?') on conflict (user_id) do nothing;
  if not found then return '{"ok": false, "got": true, "msg": "이미 받았습니다"}'; end if;
  L := fz_keep(u, fz_draw(u, 'ap26-vote', null));
  if jsonb_array_length(L) <> 1 then raise exception 'AP26 카드를 뽑지 못했습니다'; end if;
  update ap26_claims set card = L -> 0 ->> 'id', cuid = (L -> 0 ->> 'u')::int where user_id = u;
  insert into fz_pack_log (uid, pack, n, src) values (u, 'ap26-vote', 1, 'gift');
  return jsonb_build_object('ok', true, 'cards', L);
end $$;
revoke all on function public.ap26_gift_state(), public.ap26_gift() from public, anon, authenticated;
grant execute on function public.ap26_gift_state(), public.ap26_gift() to authenticated;


-- ============================================================================
-- 20261231000000_ap26_close.sql
-- ============================================================================
-- AP26 투표 마감: 2026-12-23 0시(한국 시간). 화면 마감(라이브 js/ap26vote.js END)과 같은 시각 — 서버 적용 2026-12-22
create or replace function public.ap26_open() returns boolean language sql stable as $$
  select now() < timestamptz '2026-12-23 00:00:00+09'
$$;


-- ============================================================================
-- 20270101000000_fz_puz26.sql
-- ============================================================================
-- 2026 한 해를 돌아보며 (옛 행운의 퍼즐판 다시 만들기) (2026 챔피언 퍼즐): 토큰 뽑기 → 퀘스트로 조각 받기 (2026-12-22)
--   판: 1 퍼스트 스탠드 4조각 · 2 EWC 6조각 · 3 MSI 9조각 · 4 월즈(마지막 판) 4조각
--   게임 쪽 같은 값: next/src/game/fantasy/puzzle.ts (PUZ_EV · PUZ_RW · PUZ_SP · PUZ_PRIZE · DUP_COIN · DUP_FILL)
--   ⚠ 3.0.0과 함께 적용한다. 다시 실행해도 받은 조각 · 보상은 그대로

-- 퀘스트: n 목표 횟수 · pc 무작위 조각 수 · b 그 판(1~3)의 없는 조각 확정 · sp 월즈 판 조각
alter table public.fz_events add column if not exists once jsonb not null default '[]';
insert into public.fz_events (id, cur, from_d, until_d, conv, daily, weekly, once) values
  ('puz26', 'tok:puz26', '2026-12-24', '2027-01-13', 0,
   '[{"k":"play","n":3,"pc":1},{"k":"pack","n":2,"pc":1}]',
   '[{"k":"days","n":4,"pc":2},{"k":"win","n":10,"pc":2},{"k":"up","n":10,"pc":2}]',
   '[{"k":"win","n":5,"b":1},{"k":"play","n":10,"b":1},{"k":"pack","n":15,"b":2},{"k":"up","n":15,"b":2},{"k":"win","n":20,"b":3},{"k":"play","n":40,"b":3},{"k":"all","sp":1}]')
on conflict (id) do update set from_d = excluded.from_d, until_d = excluded.until_d, daily = excluded.daily, weekly = excluded.weekly, once = excluded.once;

-- 받은 퀘스트: got = { 'd:날짜:번호' · 'w:월요일:번호' · 'o:번호' }. 열을 처음 만들 때 한 번만 예전 퍼즐판 조각을 비운다 (판이 달라 쓸 수 없다)
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'fz_puzzle' and column_name = 'got') then
    alter table public.fz_puzzle add column got jsonb not null default '{}';
    update public.fz_puzzle set have = '{}', rew = '{}';
  end if;
end $$;

-- 예전 통로 닫기: 토큰 사기 · 뽑기 · 조각 쿠폰
drop function if exists public.fz_puz_buy(int);
drop function if exists public.fz_puz_pull(int);
drop function if exists public.fz_puz_coupon(text);
drop function if exists public.fz_puz_fill(int, text);

-- 판 p_b의 조각 이름 · 빈 조각만
create or replace function public.fz_puz_keys(p_b int) returns text[] language sql immutable as $$
  select array_agg(p_b || '-' || i order by i) from generate_series(1, (array[4, 6, 9, 4])[p_b]) i $$;
create or replace function public.fz_puz_miss(p_h jsonb, p_keys text[]) returns text[] language sql immutable as $$
  select array_agg(k) from unnest(p_keys) k where coalesce((p_h ->> k)::int, 0) = 0 $$;

-- 새 조각을 맞췄을 때 보상을 하나 뽑아서 준다: c 코인 · p 팩 (받은 팩에 쌓임) · w 확률(%). 월즈 판(4-)은 2022 월즈 우승 팩
create or replace function public.fz_puz_prize(p_uid uuid, p_k text) returns jsonb language plpgsql security definer set search_path = public as $$
declare x float := random() * 100; r jsonb; L jsonb := case when p_k like '4-%'
  then '[{"p":"lc-worlds","w":100}]'
  else '[{"c":1000,"w":35},{"c":2000,"w":20},{"p":"rookie","w":20},{"p":"mat","w":17},{"p":"staff","w":5},{"p":"pro","w":3}]' end;
begin
  for r in select value from jsonb_array_elements(L) loop x := x - (r ->> 'w')::float; exit when x < 0; end loop;
  if r ? 'c' then perform fz_coins_add(p_uid, (r ->> 'c')::bigint, 'puz', 'puz26:' || p_k); else perform fz_pack_got(p_uid, r ->> 'p', 1, 'puzzle'); end if;
  return r - 'w';
end $$;

-- 퀘스트 진행: 서버 기록으로 센다. p_kind: d 오늘 · w 이번 주 · o 이벤트 시작부터
create or replace function public.fz_puz_prog(p_uid uuid, p_k text, p_kind text) returns int
language plpgsql stable security definer set search_path = public as $$
declare t0 timestamptz; E fz_events;
begin
  select * into E from fz_events where id = 'puz26';
  if p_k = 'days' then   -- 이번 주에 일일 퀘스트를 모두 받은 날
    return (select count(*) from (select split_part(k, ':', 2) d from fz_puzzle p, jsonb_object_keys(p.got) k where p.uid = p_uid and k like 'd:%' and split_part(k, ':', 2)::date >= fz_week()
      group by 1 having count(*) >= jsonb_array_length(E.daily)) t);
  end if;
  if p_kind <> 'o' then return fz_ev_progress(p_uid, 'puz26', p_k, p_kind); end if;
  t0 := (E.from_d::timestamp + interval '10 hours') at time zone 'Asia/Seoul';
  return case p_k
    when 'play' then (select count(*) from fz_matches where uid = p_uid and at >= t0)
    when 'win' then (select count(*) from fz_matches where uid = p_uid and won and at >= t0)
    when 'pack' then (select coalesce(sum(n), 0) from fz_pack_log where uid = p_uid and at >= t0)
    when 'up' then (select count(*) from fz_ups where uid = p_uid and at >= t0)
    else 0 end;
end $$;

-- 화면에 보낼 상태
create or replace function public.fz_puz_view(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare P fz_puzzle; E fz_events; pr jsonb := '{}'; kd text; L jsonb;
begin
  select * into P from fz_puzzle where uid = p_uid; select * into E from fz_events where id = 'puz26';
  foreach kd in array array['d', 'w', 'o'] loop
    L := case kd when 'd' then E.daily when 'w' then E.weekly else E.once end;
    pr := pr || jsonb_build_object(kd, (select jsonb_object_agg(k, fz_puz_prog(p_uid, k, kd)) from (select distinct value ->> 'k' k from jsonb_array_elements(L)) t where k <> 'all'));
  end loop;
  return jsonb_build_object('ok', true, 'rday', fz_rday(), 'week', fz_week(), 'have', coalesce(P.have, '{}'), 'rew', coalesce(P.rew, '{}'), 'got', coalesce(P.got, '{}'), 'prog', pr);
end $$;
create or replace function public.fz_puz_state() returns jsonb
language plpgsql security definer set search_path = public as $$ begin return fz_puz_view(fz_u()); end $$;

-- 퀘스트 보상 받기 → 조각. p_kind: daily · weekly · once
create or replace function public.fz_puz_quest(p_kind text, p_idx int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); E fz_events; P fz_puzzle; L jsonb; m jsonb; kd text; pre text; key text; have int; need int;
  H jsonb; pool text[] := fz_puz_keys(1) || fz_puz_keys(2) || fz_puz_keys(3); src text[]; k text; i int; dn int := 0; nc int := 0; c bigint; pz jsonb; out jsonb := '[]';
begin
  select * into E from fz_events where id = 'puz26';
  if fz_rday() not between E.from_d and E.until_d then return '{"ok": false, "msg": "이벤트 기간이 아니에요"}'; end if;
  kd := case p_kind when 'daily' then 'd' when 'weekly' then 'w' when 'once' then 'o' end;
  L := case kd when 'd' then E.daily when 'w' then E.weekly when 'o' then E.once end;
  m := case when p_idx >= 0 then L -> p_idx end;
  if m is null then return '{"ok": false, "msg": "없는 퀘스트예요"}'; end if;
  pre := case kd when 'd' then 'd:' || fz_rday() || ':' when 'w' then 'w:' || fz_week() || ':' else 'o:' end; key := pre || p_idx;
  insert into fz_puzzle (uid) values (u) on conflict do nothing;
  select * into P from fz_puzzle where uid = u for update;
  if P.got ? key then return '{"ok": false, "msg": "이미 받은 보상이에요"}'; end if;
  if m ->> 'k' = 'all' then
    if (select count(*) from jsonb_object_keys(P.got) g where g like pre || '%') < jsonb_array_length(L) - 1 then return '{"ok": false, "msg": "다른 퀘스트를 먼저 받아야 해요"}'; end if;
  else
    have := fz_puz_prog(u, m ->> 'k', kd); need := (m ->> 'n')::int;
    if have < need then return jsonb_build_object('ok', false, 'msg', format('서버 기록으로는 아직 조건을 채우지 않았어요 (%s / %s)', have, need)); end if;
  end if;
  H := P.have;
  for i in 1 .. coalesce((m ->> 'pc')::int, 1) loop
    src := case when m ? 'sp' then array['4-1'] when m ? 'b' then coalesce(fz_puz_miss(H, fz_puz_keys((m ->> 'b')::int)), fz_puz_miss(H, pool), pool) else pool end;
    k := src[1 + floor(random() * array_length(src, 1))::int];
    if coalesce((H ->> k)::int, 0) > 0 then dn := dn + 1; out := out || jsonb_build_object('k', k, 'isNew', false);
    else pz := fz_puz_prize(u, k); nc := nc + coalesce((pz ->> 'c')::int, 0); out := out || jsonb_build_object('k', k, 'isNew', true, 'r', pz); end if;
    H := jsonb_set(H, array[k], to_jsonb(coalesce((H ->> k)::int, 0) + 1));
  end loop;
  update fz_puzzle set have = H, got = got || jsonb_build_object(key, 1), updated_at = now() where uid = u;
  if dn > 0 then perform fz_coins_add(u, dn * 100, 'dup', 'puz26:' || key); end if;   -- 중복 1개당 100코인
  select coins into c from fz_wallet where uid = u;
  return fz_puz_view(u) || jsonb_build_object('out', out, 'coin', nc + dn * 100, 'coins', c);
end $$;

-- 한 판의 중복 3개로 그 판의 빈 칸 하나 채우기 (많이 겹친 조각부터 쓴다)
create or replace function public.fz_puz_fill(p_k text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); H jsonb; ks text[]; b int; best text; i int; c bigint; pz jsonb;
begin
  for b in 1 .. 3 loop if p_k = any (fz_puz_keys(b)) then ks := fz_puz_keys(b); end if; end loop;
  if ks is null then return '{"ok": false, "msg": "채울 수 없는 칸이에요"}'; end if;
  select have into H from fz_puzzle where uid = u for update; if H is null then return '{"ok": false}'; end if;
  if coalesce((H ->> p_k)::int, 0) > 0 then return '{"ok": false, "msg": "이미 있는 조각이에요"}'; end if;
  if (select coalesce(sum(greatest(0, coalesce((H ->> k)::int, 0) - 1)), 0) from unnest(ks) k) < 3 then return '{"ok": false, "msg": "중복 조각이 모자라요"}'; end if;
  for i in 1 .. 3 loop
    select k into best from unnest(ks) k order by coalesce((H ->> k)::int, 0) desc, k limit 1;
    H := jsonb_set(H, array[best], to_jsonb((H ->> best)::int - 1));
  end loop;
  H := jsonb_set(H, array[p_k], '1');
  update fz_puzzle set have = H, updated_at = now() where uid = u;
  pz := fz_puz_prize(u, p_k); select coins into c from fz_wallet where uid = u;
  return jsonb_build_object('ok', true, 'have', H, 'r', pz, 'coins', c);
end $$;

-- 완성 보상: '0' · '1' · '2' (보상 팩 + 월즈 조각 4-2 ~ 4-4) · 'sp' (월즈 판). 이벤트가 끝나도 완성한 보상은 받을 수 있다
create or replace function public.fz_puz_claim(p_b text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); P fz_puzzle; b int; pk text; n int; c bigint; pz jsonb;
begin
  b := case p_b when '0' then 1 when '1' then 2 when '2' then 3 when 'sp' then 4 end;
  if b is null then return '{"ok": false}'; end if;
  select * into P from fz_puzzle where uid = u for update; if P.uid is null then return '{"ok": false}'; end if;
  if P.rew ? p_b then return '{"ok": false, "msg": "이미 받은 보상이에요"}'; end if;
  if fz_puz_miss(P.have, fz_puz_keys(b)) is not null then return '{"ok": false, "msg": "아직 완성하지 않았어요"}'; end if;
  pk := (array['plus', 'highlight', 'elite-pick', 'icon-sure'])[b]; n := (array[3, 2, 1, 1])[b];
  P.rew := P.rew || jsonb_build_object(p_b, 1); if b < 4 then P.have := jsonb_set(P.have, array['4-' || (b + 1)], '1'); end if;
  update fz_puzzle set rew = P.rew, have = P.have, updated_at = now() where uid = u;
  if b < 4 then pz := fz_puz_prize(u, '4-' || (b + 1)); select coins into c from fz_wallet where uid = u; end if;
  perform fz_pack_got(u, pk, n, 'puzzle');
  return jsonb_build_object('ok', true, 'pack', pk, 'n', n, 'have', P.have, 'rew', P.rew, 'r', pz, 'coins', c);
end $$;

do $$ declare f text; begin
  foreach f in array array['fz_puz_state()', 'fz_puz_quest(text, int)', 'fz_puz_fill(text)', 'fz_puz_claim(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['fz_puz_keys(int)', 'fz_puz_miss(jsonb, text[])', 'fz_puz_prize(uuid, text)', 'fz_puz_prog(uuid, text, text)', 'fz_puz_view(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;


-- ============================================================================
-- 20270102000000_fz_rank_ovr.sql
-- ============================================================================
-- LM 27 판타지 랭킹: 구단 가치 → 주전 5명 평균 OVR (2026-12-24)
--   순위는 읽을 때 detail.ovr 먼저, 같으면 score(구단 가치)로 정한다 → 예전 기록도 그대로 새 순위에 들어간다
--   detail.ln: 주전 명단 [포지션, 종류, 카드 id, 이름, OVR, 강화, 카드 번호] — 순위표에서 누르면 보인다
--   서버에 카드 기록이 있는 사람은 명단의 OVR · 강화 · 평균을 서버 카드(fz_cards)로 다시 계산한다
-- 적용: 3.0.0과 함께. 여러 번 실행해도 된다 (fz_watch 뒤)

create index if not exists rankings_fz_ovr on public.rankings ((detail -> 'ovr') desc nulls last, score desc) where board = 'fz_value';

-- 명단을 서버 카드로 확인: 내 카드 · 그 포지션 카드만, 포지션마다 한 장. 빈 자리는 0으로 친다
create or replace function public.fz_line(p_uid uuid, p_ln jsonb) returns jsonb language sql stable security definer set search_path = public as $$
  with e as (select v from jsonb_array_elements(case when jsonb_typeof(p_ln) = 'array' then p_ln else '[]' end) v where jsonb_typeof(v) = 'array'),
  x as (   -- 명단을 안 보낸 예전 게임(p_ln null)은 가진 카드 중 포지션별 최고로
    select distinct on (p.role) p.role, e.v, c.ovr + (array[0, 2, 4, 6, 8, 11, 13, 15, 18, 21, 25])[c.lv + 1] o, c.lv, c.kind, c.cid, c.cuid
    from fz_cards c join fz_pool p on p.id = c.cid and p.kind = c.kind left join e on c.cuid::text = e.v ->> 6 and p.role = e.v ->> 0
    where c.uid = p_uid and c.st = 'own' and c.kind not in ('mat', 'staff') and p.role in ('TOP', 'JGL', 'MID', 'BOT', 'SUP') and (p_ln is null or e.v is not null)
    order by p.role, 3 desc
  ) select jsonb_build_object('ovr', round(coalesce(sum(o), 0) / 5.0, 1),
      'ln', coalesce(jsonb_agg(jsonb_build_array(role, kind, cid, left(coalesce(v ->> 3, cid), 24), o, lv, cuid)), '[]')) from x $$;
revoke all on function public.fz_line(uuid, jsonb) from public, anon, authenticated;

create or replace function public.submit_score(p_board text, p_name text, p_team text, p_score bigint, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); me uuid := auth.uid(); r record; mins numeric; cap numeric; up numeric; bad text := ''; lvl int := 0; w bigint; l bigint; w0 bigint; l0 bigint; sv bigint; ct bigint; ci bigint; cw bigint; cg bigint; cc bigint; base bigint;
begin
  if uid is null then raise exception '로그인이 필요합니다'; end if;
  if p_board not in ('fz_value', 'fz_duel', 'career') then raise exception '잘못된 랭킹'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) < 1 or char_length(p_name) > 16 then raise exception '이름은 1~16자'; end if;
  if p_score < 0 or p_score > 100000000000 then raise exception '잘못된 점수'; end if;
  if exists (select 1 from rank_bans where user_id = uid) then return; end if;
  select * into r from rankings where user_id = uid and board = p_board;
  if r.updated_at is not null and r.updated_at > now() - interval '20 seconds' then return; end if;
  p_detail := coalesce(p_detail, '{}'::jsonb);
  if p_board = 'fz_value' and exists (select 1 from fz_wallet fw where fw.uid = me and fw.cards_in) then
    select coalesce(sum(fz_price(kind, cid, ovr, lv)), 0), count(*) into sv, w from fz_cards fc where fc.uid = me and fc.st = 'own' and fc.kind <> 'mat';
    if sv <> p_score then p_detail := p_detail || jsonb_build_object('client', p_score); end if;   -- 브라우저 값은 참고로만
    p_score := sv; p_detail := p_detail || jsonb_build_object('n', w, 'srv', 1);
  end if;
  -- 주전 5명 · 평균 OVR도 서버 카드로 다시 계산 (순위 기준이라 브라우저 값을 믿지 않는다)
  if p_board in ('fz_value', 'fz_duel') and exists (select 1 from fz_wallet fw where fw.uid = me and fw.cards_in) then p_detail := p_detail || fz_line(me, p_detail -> 'ln'); end if;
  if p_board = 'fz_duel' then
    w := coalesce((p_detail->>'w')::bigint, -1); l := coalesce((p_detail->>'l')::bigint, -1);
    if w < 0 or l < 0 or w + l = 0 or abs(p_score - (w * 1000 + least(999, round(w::numeric / (w + l) * 999)))) > 1 then bad := 'duel_mismatch'; lvl := 2; end if;
  end if;
  if r.user_id is not null and lvl < 2 and p_board <> 'fz_value' then
    mins := greatest(extract(epoch from now() - r.updated_at) / 60, 0.34);
    if p_board = 'fz_duel' then
      w0 := coalesce((r.detail->>'w')::bigint, 0); l0 := coalesce((r.detail->>'l')::bigint, 0); cap := floor(mins) + 2;
      if (w - w0) + (l - l0) > cap then bad := 'duel_fast'; lvl := case when (w - w0) + (l - l0) > cap * 5 then 2 else 1 end; end if;
    else
      cap := 3000 + mins * 200; up := p_score - r.score;
      if up > cap then bad := 'score_jump'; lvl := case when up > cap * 10 then 2 else 1 end; end if;
    end if;
  end if;
  if p_board = 'career' then   -- 커리어 점수 = 우승 점수(타이틀마다 1,000~100, 50 단위) + 국제대회 30 + 승리 + 업적 포인트 → 기록 서로가 맞는지 (기록만 · 숨기지 않음)
    ct := coalesce((p_detail->>'t')::bigint, 0); ci := coalesce((p_detail->>'i')::bigint, 0); cw := coalesce((p_detail->>'w')::bigint, 0);
    cg := coalesce((p_detail->>'g')::bigint, 0); cc := coalesce((p_detail->>'cp')::bigint, 0); base := cw + ci * 30 + cc;
    if cw > cg or ct < 0 or ci < 0 or cc < 0 or p_score < base or (p_score - base) % 50 <> 0 or p_score - base < ct * 100 or p_score - base > ct * 1000 then
      perform sec_flag(uid, null, 'career_bad', 1, jsonb_build_object('board', 'career', 'why', 'career_mismatch', 'to', p_score, 'detail', p_detail));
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
    hidden = rankings.hidden, flag = rankings.flag;
end $$;


-- ============================================================================
-- 20270103000000_fz_shop.sql
-- ============================================================================
-- LM 27 판타지 상점 개편 (3.0.0 · 2026-12-24)
--   상시 팩: 최저 OVR로 구분 (프로 75+ · 스타 80+ · 슈퍼스타 85+ · 엘리트 90+ · 라인 · 리그 80+), ICON은 안 나온다
--   기간 팩: 한국 날짜 from_d ~ until_d에만 팔고, total이 있으면 계정당 그 횟수까지 (fz_buys)
--   LC22는 LC_JOIN 날짜부터 상시 팩에 섞인다. 그 전에는 LC22 팩 · TOP 팩에서만
--   픽업: PICKS 기간에는 정한 선수가 못 박은 확률로 나온다. 그 밖의 주는 예전처럼 자동 2명
-- 적용: 3.0.0과 함께 · 20261229 fz_lc22 → 20261230 fz_ap26 → 20270101 fz_puz26 → 20270102 fz_rank_ovr 다음. 여러 번 실행해도 된다
-- <자동> 부분은 node tools/fz-shop-sql.js가 만든다 (게임의 팩 정의와 같게)

alter table public.fz_prices add column if not exists total int;
alter table public.fz_prices add column if not exists from_d date;
alter table public.fz_prices add column if not exists until_d date;
create table if not exists public.fz_buys (uid uuid not null references auth.users (id) on delete cascade, pack text not null, n int not null default 0, primary key (uid, pack));
alter table public.fz_buys enable row level security;
revoke all on public.fz_buys from anon, authenticated;

-- <자동>
insert into public.fz_pack_spec (id, spec) values
  ('start-TOP', '{"role":"TOP","n":1,"live":1,"mid":77,"k":2.5}'),
  ('start-JGL', '{"role":"JGL","n":1,"live":1,"mid":77,"k":2.5}'),
  ('start-MID', '{"role":"MID","n":1,"live":1,"mid":77,"k":2.5}'),
  ('start-BOT', '{"role":"BOT","n":1,"live":1,"mid":77,"k":2.5}'),
  ('start-SUP', '{"role":"SUP","n":1,"live":1,"mid":77,"k":2.5}'),
  ('rookie', '{"n":3,"mid":72,"k":3,"noIcon":1}'),
  ('pro', '{"n":5,"min":75,"mid":75,"k":3,"noIcon":1}'),
  ('star', '{"n":3,"min":80,"mid":80,"k":2.5,"noIcon":1,"pity":1,"eMul":2}'),
  ('super', '{"n":1,"min":85,"mid":85,"k":2.5,"noIcon":1,"pity":1}'),
  ('elite', '{"n":1,"min":90,"mid":90,"k":2,"noIcon":1,"pity":1}'),
  ('role', '{"choose":"role","n":3,"min":80,"mid":80,"k":2.5,"noIcon":1,"pity":1,"eMul":2}'),
  ('league', '{"choose":"league","n":3,"min":80,"mid":80,"k":2.5,"noIcon":1,"pity":1,"eMul":2}'),
  ('plus', '{"n":5,"mid":82,"k":3,"sure":[80],"pity":1,"eMul":2}'),
  ('highlight', '{"n":3,"mid":84,"k":3,"sure":[85],"pity":1,"eMul":2}'),
  ('scout', '{"choose":"role","scout":1,"n":3,"min":80,"mid":86,"k":3,"pity":1,"eMul":2}'),
  ('mega', '{"n":12,"mid":82,"k":3,"sure":[80,80,80],"pity":1,"eMul":2}'),
  ('pickup', '{"n":3,"mid":84,"k":3,"sure":[85],"pity":1,"eMul":2,"pickup":25,"noIcon":1}'),
  ('xmas26', '{"bundle":["ap26-mix","rs27","top1000"],"prot":3,"n":3}'),
  ('lc22', '{"lcOnly":1,"n":3,"min":80,"mid":80,"k":2.5,"pity":1,"eMul":2}'),
  ('lc-scout', '{"lcOnly":1,"choose":"role","scout":1,"n":3,"min":80,"mid":86,"k":3,"pity":1,"eMul":2}'),
  ('lc-worlds', '{"lcOnly":1,"n":1,"wt":{"lc22-deft":10,"lc22-beryl":10,"lc22-zeka":20,"lc22-kingen":20,"lc22-pyosik":20,"lc22-juhan":20}}'),
  ('ap26-mix', '{"apOnly":1,"n":1,"wt":{"ap26-zeus":1,"ap26-canyon":1,"ap26-chovy":1,"ap26-viper-park-do-hyeon":1,"ap26-keria":1,"ap26-kiin":2,"ap26-xun":2,"ap26-knight-zhuo-ding":2,"ap26-ruler":2,"ap26-on":2,"ap26-bin-chen-ze-bin":4,"ap26-oner":4,"ap26-faker":4,"ap26-peyz":4,"ap26-duro":4,"ap26-siwoo":6.5,"ap26-kanavi":6.5,"ap26-zeka-kim-geon-woo":6.5,"ap26-gumayusi":6.5,"ap26-delight":6.5,"ap26-perfect-lee-seung-min":6.5,"ap26-tarzan-lee-seung-yong":6.5,"ap26-showmaker":6.5,"ap26-smash-shin-geum-jae":6.5,"ap26-career":6.5}}'),
  ('top1000', '{"top":1000,"n":1}'),
  ('staff-start', '{"staff":1,"n":3,"mid":70,"k":3}'),
  ('staff', '{"staff":1,"n":1,"mid":76,"k":3}'),
  ('staff-field', '{"staff":1,"choose":"field","n":1,"mid":80,"k":3}'),
  ('staff-prem', '{"staff":1,"n":3,"mid":82,"k":3,"sure":[80]}'),
  ('icon-sure', '{"iconOnly":1,"n":1,"mid":101,"k":3}'),
  ('worlds', '{"top":50,"n":1,"mid":101,"k":3}'),
  ('msi', '{"top":100,"n":1,"mid":101,"k":3}'),
  ('elite-pick', '{"live":1,"min":90,"flat":1,"scout":1,"n":3,"mid":95,"k":3}'),
  ('mat', '{"mat":{"bronze":0.7,"silver":0.25,"gold":0.045,"dia":0.005},"n":3}'),
  ('mat-gold', '{"mat":{"gold":0.9,"dia":0.1},"n":1}'),
  ('icon-pick', '{"iconOnly":1,"choose":"league","scout":1,"n":3,"mid":101,"k":3}'),
  ('rs27', '{"rsOnly":1,"n":1,"mid":86,"k":3}'),
  ('rs27-85', '{"rsOnly":1,"min":85,"n":1,"mid":88,"k":3}'),
  ('rs27-pick', '{"rsOnly":1,"min":88,"scout":1,"n":3,"mid":90,"k":3}'),
  ('rs-up', '{"n":3,"mid":84,"k":3,"sure":[85],"rsMul":9,"pity":1,"eMul":2}')
on conflict (id) do update set spec = excluded.spec;
insert into public.fz_pack_n (id, n, bulk) values
  ('start-TOP', 1, ''),
  ('start-JGL', 1, ''),
  ('start-MID', 1, ''),
  ('start-BOT', 1, ''),
  ('start-SUP', 1, ''),
  ('rookie', 3, 'pro'),
  ('pro', 5, 'star'),
  ('star', 3, ''),
  ('super', 1, ''),
  ('elite', 1, ''),
  ('role', 3, ''),
  ('league', 3, ''),
  ('plus', 5, ''),
  ('highlight', 3, ''),
  ('scout', 3, ''),
  ('mega', 12, ''),
  ('pickup', 3, ''),
  ('xmas26', 3, ''),
  ('lc22', 3, ''),
  ('lc-scout', 3, ''),
  ('lc-worlds', 1, ''),
  ('ap26-mix', 1, ''),
  ('top1000', 1, ''),
  ('staff-start', 3, ''),
  ('staff', 1, ''),
  ('staff-field', 1, ''),
  ('staff-prem', 3, ''),
  ('icon-sure', 1, ''),
  ('worlds', 1, ''),
  ('msi', 1, ''),
  ('elite-pick', 3, ''),
  ('mat', 3, ''),
  ('mat-gold', 1, ''),
  ('icon-pick', 3, ''),
  ('rs27', 1, ''),
  ('rs27-85', 1, ''),
  ('rs27-pick', 3, ''),
  ('rs-up', 3, '')
on conflict (id) do update set n = excluded.n, bulk = excluded.bulk;
delete from public.fz_prices where pack <> 'rs-up';
insert into public.fz_prices (pack, price, lim, total, from_d, until_d) values
  ('rookie', 2000, null, null, null, null),
  ('pro', 10000, null, null, null, null),
  ('star', 30000, null, null, null, null),
  ('super', 40000, null, null, null, null),
  ('elite', 250000, 1, null, null, null),
  ('role', 30000, null, null, null, null),
  ('league', 30000, null, null, null, null),
  ('pickup', 60000, 10, null, null, null),
  ('xmas26', 30000, null, 1, '2026-12-24', '2026-12-28'),
  ('lc22', 30000, null, null, '2026-12-24', '2027-01-20'),
  ('lc-scout', 50000, null, 3, '2026-12-24', '2027-01-20'),
  ('lc-worlds', 60000, null, 3, '2026-12-24', '2027-01-20'),
  ('staff', 8000, null, null, null, null),
  ('staff-field', 15000, null, null, null, null),
  ('staff-prem', 40000, 5, null, null, null),
  ('mat', 6000, null, null, null, null),
  ('mat-gold', 15000, 5, null, null, null)
on conflict (pack) do update set price = excluded.price, lim = excluded.lim, total = excluded.total, from_d = excluded.from_d, until_d = excluded.until_d;
insert into public.fz_const (k, v) values ('PICKS', '[{"from":"2026-12-24","until":"2026-12-30","ids":["icon-faker","ruler"],"fix":{"icon-faker":0.005,"ruler":0.03}}]'), ('LC_JOIN', '"2027-01-21"') on conflict (k) do update set v = excluded.v;
-- </자동>

-- 지금 기간의 정한 픽업 {ids, fix} (없으면 null)
create or replace function public.fz_pick_now() returns jsonb language sql stable security definer set search_path = public as $$
  select x from fz_const c, jsonb_array_elements(c.v) x where c.k = 'PICKS' and lm_today() between (x ->> 'from')::date and (x ->> 'until')::date limit 1 $$;
create or replace function public.fz_pickups() returns text[] language sql stable security definer set search_path = public as $$
  select coalesce((select array_agg(t.x order by t.o) from jsonb_array_elements_text(fz_pick_now() -> 'ids') with ordinality t(x, o)),
    (select array_agg(id) from (select id from fz_pool where kind = 'live' and ovr >= 88 order by md5(id || ':' || fz_week_no()) limit 2) t), '{}') $$;

create or replace function public.fz_pick(q jsonb, ups text[]) returns public.fz_pool language plpgsql volatile security definer set search_path = public as $$
declare rc fz_pool; tier text; r float; p float; clw float := (select v::text::float from fz_const where k = 'CL_W');
  nolc boolean := (q ->> 'lcOnly') is null and (q ->> 'top') is null and lm_today() < coalesce((select (v #>> '{}')::date from fz_const where k = 'LC_JOIN'), 'infinity');
  icons boolean := coalesce((q ->> 'noIcon')::int, 0) = 0;
begin
  if q ? 'mat' then
    r := random(); tier := null;
    for tier, p in select key, value::text::float from jsonb_each(q -> 'mat') loop r := r - p; exit when r <= 0; end loop;
    select * into rc from fz_pool where kind = 'mat' and id like 'mat-' || tier || '-%' order by random() limit 1;
    return rc;
  end if;
  -- 확률을 못 박은 픽업 (fix: 카드 id → 1장당 확률). 안 걸리면 그 선수들을 뺀 나머지에서
  if jsonb_typeof(q -> 'fix') = 'object' then
    r := random();
    for tier, p in select key, value::text::float from jsonb_each(q -> 'fix') loop r := r - p; if r < 0 then select id, kind, ovr, dev, role, league, cl, st into rc from fz_pool where id = tier limit 1; return rc; end if; end loop;
  end if;
  with L as (
    select * from fz_pool c where
      (case when (q ->> 'staff') is not null then c.kind = 'staff' when (q ->> 'iconOnly') is not null then c.kind = 'icon' when (q ->> 'rsOnly') is not null then c.kind = 'rs'
            when (q ->> 'apOnly') is not null then c.kind = 'ap' when (q ->> 'lcOnly') is not null then c.kind = 'lc'
            when (q ->> 'live') is not null then c.kind = 'live' else c.kind in ('live', 'rs', 'icon', 'lc') end)
      and (icons or c.kind <> 'icon') and not (nolc and c.kind = 'lc') and (q -> 'wt' is null or q -> 'wt' ? c.id) and (jsonb_typeof(q -> 'fix') is distinct from 'object' or not q -> 'fix' ? c.id)
      and (q ->> 'role' is null or c.role = q ->> 'role') and (q ->> 'league' is null or c.league = q ->> 'league')
      and (coalesce((q ->> 'min')::int, 0) = 0 or c.ovr >= (q ->> 'min')::int)
      and (q -> 'only' is null or c.id in (select jsonb_array_elements_text(q -> 'only')))
  ), W as (
    select L.*, case
      when q ? 'wt' then (q -> 'wt' ->> L.id)::float
      when (q ->> 'flat') is not null then 1.0
      when (q ->> 'top') is not null then case when L.kind <> 'staff' and L.id in (select id from L l2 where l2.kind <> 'staff' order by l2.ovr desc limit (q ->> 'top')::int) then 1.0 else 0 end
      else (case when L.kind = 'icon' and (q ->> 'iconOnly') is null then 0.1 else 1 end) * (case when L.cl = 1 then clw else 1 end)
        * (case when L.id = any (ups) then coalesce((q ->> 'pickup')::float, 1) else 1 end)
        * (case when L.kind <> 'icon' and L.ovr >= 90 then coalesce((q ->> 'eMul')::float, 1) else 1 end)
        * (case when L.kind = 'rs' then coalesce((q ->> 'rsMul')::float, 1) else 1 end)
        / (1 + exp(((case when q ? 'field' then 30 + coalesce((L.st ->> (q ->> 'field'))::float, 0) * 3.4 else L.ovr end) - (q ->> 'mid')::float) / (q ->> 'k')::float))
    end w from L
  )
  select id, kind, ovr, dev, role, league, cl, st into rc from W where w > 0 order by ln(random()) / w desc limit 1;
  return rc;
end $$;

create or replace function public.fz_draw(p_uid uuid, p_pack text, p_choose text, p_extra jsonb default '{}') returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s jsonb := fz_spec(p_pack, p_choose) || coalesce(p_extra, '{}'); W fz_wallet; P jsonb := (select v from fz_const where k = 'PITY'); ups text[] := fz_pickups();
  q jsonb; out jsonb := '[]'; c fz_pool; i int; t int; force boolean; el boolean; pe int; pi int; pp int; n int; pk jsonb := fz_pick_now(); b text;
begin
  if s is null then raise exception '없는 팩: %', p_pack; end if;
  select * into W from fz_wallet where uid = p_uid for update;
  pe := W.pity_e; pi := W.pity_i; pp := W.pity_p; n := coalesce((s ->> 'n')::int, 1);
  if s ? 'bundle' then   -- 패키지: 안에 든 팩을 하나씩
    for b in select jsonb_array_elements_text(s -> 'bundle') loop out := out || fz_draw(p_uid, b, null); end loop;
    select coalesce(jsonb_agg(x order by (x ->> 'o')::int desc), '[]') into out from jsonb_array_elements(out) x; return out;
  end if;
  if (s ->> 'pickup') is not null and pk is not null then s := s || jsonb_build_object('fix', pk -> 'fix'); end if;
  if s ? 'mat' then
    for i in 1 .. n loop c := fz_pick(s, ups); out := out || jsonb_build_object('id', c.id, 'k', c.kind, 'o', c.ovr); end loop;
    return out;
  end if;
  force := (s ->> 'pickup') is not null and pp >= (P ->> 'p')::int - 1;
  for i in 0 .. n - 1 loop
    q := s || jsonb_build_object('min', greatest(coalesce((s ->> 'min')::int, 0), coalesce((s -> 'sure' ->> i)::int, 0)));
    if (s ->> 'pity') is not null then
      if pi >= (P ->> 'i')::int - 1 and (s ? 'pickup' or not s ? 'noIcon') then q := (q || '{"iconOnly": 1, "min": 0}') - 'fix' - 'noIcon';
      elsif pe >= (P ->> 'e')::int - 1 then q := q || '{"min": 90}';
      elsif pe > (P ->> 'e')::int * .8 then q := q || jsonb_build_object('eMul', coalesce((s ->> 'eMul')::float, 1) + 4 * (pe - (P ->> 'e')::int * .8) / ((P ->> 'e')::int * .2));
      end if;
    end if;
    if force and i = 0 then q := (q || jsonb_build_object('only', (select jsonb_agg(x) from unnest(ups) x where x not like 'icon-%'), 'min', 0)) - 'fix'; end if;   -- 픽업 천장은 현역 선수로
    c := fz_pick(q, ups);
    if (s ->> 'scout') is not null then
      t := 0; while t < 30 and exists (select 1 from jsonb_array_elements(out) x where x ->> 'id' = c.id and (x ->> 'k' = 'icon') = (c.kind = 'icon')) loop c := fz_pick(q, ups); t := t + 1; end loop;
    end if;
    if c.id is null then continue; end if;
    out := out || jsonb_build_object('id', c.id, 'k', c.kind, 'o', c.ovr);
    if (s ->> 'pity') is not null then el := c.kind = 'icon' or c.ovr >= 90; pe := case when el then 0 else pe + 1 end; if s ? 'pickup' or not s ? 'noIcon' then pi := case when c.kind = 'icon' then 0 else pi + 1 end; end if; end if;
  end loop;
  if (s ->> 'pickup') is not null then pp := case when exists (select 1 from jsonb_array_elements(out) x where x ->> 'id' = any (ups) and x ->> 'k' <> 'icon') then 0 else pp + 1 end; end if;
  update fz_wallet set pity_e = pe, pity_i = pi, pity_p = pp where uid = p_uid;
  if (s ->> 'scout') is null then select coalesce(jsonb_agg(x order by (x ->> 'o')::int desc), '[]') into out from jsonb_array_elements(out) x; end if;
  return out;
end $$;

create or replace function public.fz_open(p_pack text, p_choose text, p_x int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); pr bigint; d jsonb; cards jsonb := '[]'; i int; bn text; s jsonb; V fz_prices; have int;
begin
  if p_x not in (1, 10) then return '{"ok": false, "msg": "잘못된 개수"}'; end if;
  select * into V from fz_prices where pack = p_pack; pr := V.price; s := fz_spec(p_pack, p_choose);
  if pr is null or s is null then return '{"ok": false, "msg": "살 수 없는 팩입니다"}'; end if;
  if (s ->> 'scout') is not null and p_x <> 1 then return '{"ok": false, "msg": "스카우트 팩은 1개씩"}'; end if;
  if (s ->> 'scout') is not null and (select scout from fz_wallet where uid = u) is not null then return '{"ok": false, "msg": "먼저 고르지 않은 스카우트 카드를 고르세요"}'; end if;
  if (V.from_d is not null and lm_today() < V.from_d) or (V.until_d is not null and lm_today() > V.until_d) then return '{"ok": false, "msg": "판매 기간이 아닌 팩입니다"}'; end if;
  if p_x <> 1 and (V.lim is not null or V.total is not null) then return '{"ok": false, "msg": "1개씩 살 수 있는 팩입니다"}'; end if;
  if V.total is not null then   -- 계정당 구매 횟수 (판타지를 새로 시작해도 그대로)
    perform 1 from fz_wallet where uid = u for update;
    select n into have from fz_buys where uid = u and pack = p_pack;
    if coalesce(have, 0) >= V.total then return '{"ok": false, "msg": "계정당 구매 횟수를 다 썼습니다"}'; end if;
  end if;
  d := fz_coin('pack', -(pr * case when p_x = 10 then 9 else 1 end), p_pack || ':' || p_x);
  if not (d ->> 'ok')::boolean then return d; end if;
  if V.total is not null then insert into fz_buys (uid, pack, n) values (u, p_pack, 1) on conflict (uid, pack) do update set n = fz_buys.n + 1; end if;
  if s ? 'prot' then perform fz_bal_add(u, 'prot', (s ->> 'prot')::int, 'pack', p_pack); end if;
  for i in 1 .. p_x loop cards := cards || fz_draw(u, p_pack, p_choose); end loop;
  if p_x = 10 then select bulk into bn from fz_pack_n where id = p_pack; if coalesce(bn, '') <> '' then cards := cards || fz_draw(u, bn, null); end if;
    select coalesce(jsonb_agg(x order by (x ->> 'o')::int desc), '[]') into cards from jsonb_array_elements(cards) x; end if;
  if (s ->> 'scout') is not null then update fz_wallet set scout = jsonb_build_object('pack', p_pack, 'cards', cards) where uid = u; return jsonb_build_object('ok', true, 'scout', true, 'cards', cards, 'coins', d -> 'coins', 'pity', (select jsonb_build_object('e', pity_e, 'i', pity_i, 'p', pity_p) from fz_wallet where uid = u)); end if;
  return jsonb_build_object('ok', true, 'prot', (select amt from fz_bal where uid = u and cur = 'prot'), 'cards', fz_keep(u, cards), 'coins', d -> 'coins', 'pity', (select jsonb_build_object('e', pity_e, 'i', pity_i, 'p', pity_p) from fz_wallet where uid = u));
end $$;

create or replace function public.fz_state3() returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u();
begin
  return fz_state2() || jsonb_build_object(
    'tot', coalesce((select jsonb_object_agg(pack, n) from fz_buys where uid = u), '{}'::jsonb),
    'pity', (select jsonb_build_object('e', pity_e, 'i', pity_i, 'p', pity_p) from fz_wallet where uid = u),
    'pickups', to_jsonb(fz_pickups()), 'weekNo', fz_week_no(),
    'ent', coalesce((select jsonb_object_agg(pack, n) from fz_ent where uid = u and n > 0), '{}'::jsonb),
    'scout', (select scout from fz_wallet where uid = u), 'lucky', (select lucky from fz_wallet where uid = u),
    'nextCuid', (select next_cuid from fz_wallet where uid = u));
end $$;

do $$ begin
  revoke all on function public.fz_pick(jsonb, text[]), public.fz_draw(uuid, text, text, jsonb), public.fz_pick_now() from public, anon, authenticated;
  revoke all on function public.fz_open(text, text, int), public.fz_state3() from public, anon;
  grant execute on function public.fz_open(text, text, int), public.fz_state3() to authenticated;
end $$;

-- AP26 카드 공개 (3.0.0): 투표한 사람은 이벤트 화면에서 투표 보상 팩을 한 번 받는다
create or replace function public.ap26_released() returns boolean language sql stable as $$ select true $$;

