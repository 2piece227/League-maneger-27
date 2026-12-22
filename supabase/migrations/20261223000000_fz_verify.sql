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
