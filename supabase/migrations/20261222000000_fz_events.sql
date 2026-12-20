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
