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
