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
