-- LM 27 온라인 계정 · 토큰 · 온라인 카드 · 이적시장 (B 단계: 시장에서 거래되는 카드와 토큰만 서버가 보증)
--   · 개인 플레이(커리어 · 판타지 저장)는 지금처럼 브라우저에 남는다. 서버에는 "계정 소유 카드"와 토큰만 있다
--   · 클라이언트(anon/publishable 키)는 테이블에 직접 쓰지 못한다. 쓰기는 전부 아래 함수(RPC) 또는 Edge Function(service_role)으로만
--   · 실제 돈으로 토큰을 사고팔게 하지 않는다 (Riot "Legal Jibber Jabber" 정책 — 팬 프로젝트)
-- 적용: Supabase 대시보드 → SQL Editor에 통째로 붙여 실행, 또는 `supabase db push`

-- ---------- 테이블 ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '감독' check (char_length(name) between 1 and 20),
  created_at timestamptz not null default now()
);

create table public.wallets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tokens bigint not null default 0 check (tokens >= 0),
  last_daily date                                   -- 마지막 출석 보상 날짜 (한국 시간)
);

create table public.cards (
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
create index cards_owner_idx on public.cards (owner);

create table public.listings (
  id bigint generated always as identity primary key,
  card_id uuid not null unique references public.cards (id) on delete cascade,
  seller uuid not null references auth.users (id) on delete cascade,
  price bigint not null check (price between 1 and 1000000000),
  created_at timestamptz not null default now()
);
create index listings_created_idx on public.listings (created_at desc);

create table public.trades (
  id bigint generated always as identity primary key,
  card_id uuid not null,
  seller uuid,
  buyer uuid,
  price bigint not null,
  fee bigint not null,
  at timestamptz not null default now()
);

create table public.pack_opens (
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

create policy "프로필은 로그인한 누구나 본다" on public.profiles for select to authenticated using (true);
create policy "지갑은 내 것만" on public.wallets for select to authenticated using (user_id = (select auth.uid()));
create policy "카드는 로그인한 누구나 본다" on public.cards for select to authenticated using (true);
create policy "시장 목록은 로그인한 누구나 본다" on public.listings for select to authenticated using (true);
create policy "거래 기록은 내가 낀 것만" on public.trades for select to authenticated using ((select auth.uid()) in (seller, buyer));
create policy "팩 기록은 내 것만" on public.pack_opens for select to authenticated using (user_id = (select auth.uid()));

-- ---------- 가입하면 프로필 · 지갑 생성 ----------
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '감독'), 20));
  insert into public.wallets (user_id, tokens) values (new.id, 0);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- 함수 (RPC) ----------
-- 이름 바꾸기
create function public.set_name(new_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  new_name := btrim(new_name);
  if char_length(new_name) not between 1 and 20 then raise exception '이름은 1~20자'; end if;
  update public.profiles set name = new_name where id = auth.uid();
end $$;

-- 출석 보상: 한국 날짜 기준 하루 한 번
create function public.claim_daily() returns bigint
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
create function public.list_card(p_card uuid, p_price bigint) returns bigint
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
create function public.cancel_listing(p_listing bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.listings;
begin
  select * into l from public.listings where id = p_listing for update;
  if l.id is null or l.seller is distinct from auth.uid() then raise exception '내 등록이 아닙니다'; end if;
  delete from public.listings where id = p_listing;
  update public.cards set locked = false where id = l.card_id;
end $$;

-- 사기: 토큰 이동 · 카드 소유권 이동을 한 트랜잭션에서 (둘 중 하나만 되는 일이 없다). 수수료 5%는 사라진다 (토큰 인플레이션 억제)
create function public.buy_listing(p_listing bigint) returns uuid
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
create function public.grant_pack(p_user uuid, p_pack text, p_cost bigint, p_cards jsonb) returns uuid[]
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
