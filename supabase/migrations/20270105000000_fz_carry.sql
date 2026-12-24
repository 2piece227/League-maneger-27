-- 3.0.0으로 옮긴 예전 세이브 고침 (2026-12-24)
--   1) 예전 세이브에 안 열고 둔 받은 보상 팩을 서버로 한 번 옮긴다 ("받지 않은 팩입니다"로 열리지 않던 문제)
--   2) 예전 세이브의 해를 기억한다 (여러 시즌 진행한 세이브의 경기 보상이 "진행할 수 없는 해"로 거절되던 문제)
--   3) 경기 자리 번호를 게임과 똑같이 (게임은 없는 팀의 경기 번호를 건너뛰는데 서버 표는 세고 있었다 → First Stand · MSI · 월즈 일부 · LCS 락인 보상이 거절) · Road to EWC 추가
--   4) 스크림 5:0 · 4:1 인정  5) 승리 재료는 인정된 승리만큼만
-- 순서: 20270104000000_fz_xmas_coupon.sql 다음에. 다시 실행해도 괜찮다. 게임보다 먼저 적용해도 된다
alter table public.fz_wallet add column if not exists y0 int;   -- 예전 세이브를 옮길 때의 시즌
alter table public.fz_wallet add column if not exists carry_at timestamptz;   -- 받은 팩을 옮긴 때 (한 번만 · 새 판타지는 옮길 것이 없다)
update public.fz_wallet w set carry_at = now() where carry_at is null and exists (select 1 from public.fz_ledger l where l.uid = w.uid and l.reason = 'reset');

-- 받은 보상 팩 옮기기: 우승 보상 팩만 · 서버에 이미 있는 몫은 빼고 · 합쳐서 40개까지 (넘은 몫은 보류함)
create or replace function public.fz_carry(p_gifts jsonb, p_year int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); W fz_wallet; x record; need int; g int; tot int := 0; held jsonb := '[]';
begin
  perform fz_wallet_get(50000); select * into W from fz_wallet where uid = u for update;
  if W.carry_at is null then
    if W.created_at < timestamptz '2027-01-31 00:00:00+09' then
      for x in select e as pack, count(*)::int as n from jsonb_array_elements_text(case when jsonb_typeof(p_gifts) = 'array' then p_gifts else '[]' end) e
        where e in (select champ from fz_tmpl_ev where champ <> '') group by e order by e loop
        need := least(x.n, 1000) - coalesce((select n from fz_ent where uid = u and pack = x.pack), 0); continue when need <= 0;
        g := least(need, 40 - tot); tot := tot + g;
        if g > 0 then perform fz_pack_got(u, x.pack, g, 'carry'); end if;
        if g < need then held := held || jsonb_build_object('p', x.pack, 'n', need - g); end if;
      end loop;
    end if;
    update fz_wallet set carry_at = now(), y0 = case when p_year between 2026 and 2125 then p_year end where uid = u;
    if held <> '[]' then perform fz_hold_add(u, 'gift', held); end if;
  end if;
  return jsonb_build_object('ok', true, 'n', tot, 'ent', coalesce((select jsonb_object_agg(pack, n) from fz_ent where uid = u and n > 0), '{}'::jsonb));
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
    'nextCuid', (select next_cuid from fz_wallet where uid = u),
    'carried', (select carry_at is not null from fz_wallet where uid = u));
end $$;

create or replace function public.fz_open_ent(p_pack text, p_n int default 1, p_choose text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); have int; cards jsonb := '[]'; i int; s jsonb := fz_spec(p_pack, p_choose); lk text;
begin
  if s is null or coalesce(p_n, 0) < 1 then return '{"ok": false, "msg": "없는 팩입니다"}'; end if;
  select n into have from fz_ent where uid = u and pack = p_pack for update;
  if p_pack = 'mat-win' and coalesce(p_n, 0) > coalesce(have, 0) then p_n := coalesce(have, 0); end if;   -- 승리 재료: 서버가 인정한 승리만큼만 (일부가 거절돼도 나머지는 받는다)
  if p_n = 0 then return '{"ok": true, "cards": []}'; end if;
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

create or replace function public.fz_wallet_reset() returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); n int; lk text := (array['TOP', 'JGL', 'MID', 'BOT', 'SUP'])[1 + floor(random() * 5)::int];
begin
  insert into fz_wallet (uid, coins) values (u, 50000) on conflict (uid) do update set coins = 50000, updated_at = now();
  update fz_wallet set quota = 0, league = null, cards_in = true, pity_e = 0, pity_i = 0, pity_p = 0, next_cuid = 1, scout = null, lucky = lk, y0 = null, carry_at = now() where uid = u;
  delete from fz_cards where uid = u;
  delete from fz_ent where uid = u;
  insert into fz_ent (uid, pack, n) values (u, 'start-TOP', 1), (u, 'start-JGL', 1), (u, 'start-MID', 1), (u, 'start-BOT', 1), (u, 'start-SUP', 1), (u, 'staff-start', 1);
  insert into fz_ledger (uid, reason, ref, amount, bal) values (u, 'reset', '', 0, 50000);
  select count(*) into n from fz_ledger where uid = u and reason = 'reset' and at > now() - interval '1 day';
  if n > 3 then perform sec_flag(u, null, 'wallet_reset_many', 1, jsonb_build_object('n', n)); end if;
  return jsonb_build_object('ok', true, 'coins', 50000, 'lucky', lk);
end $$;

create or replace function public.fz_match_reward(p_mid text, p_won boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); W fz_wallet; my int; sn int; S fz_tmpl_slot; cap int; got int; wins int; c bigint; bad text := ''; y0 int;
begin
  perform fz_wallet_get(50000); select * into W from fz_wallet where uid = u;
  if p_mid !~ '^\d{4}-m\d+$' then bad := '경기 번호 형식';
  else
    my := split_part(p_mid, '-m', 1)::int; sn := split_part(p_mid, '-m', 2)::int;
    select * into S from fz_tmpl_slot where fz_tmpl_slot.n = sn;
    y0 := extract(year from W.created_at at time zone 'Asia/Seoul')::int + 1;   -- 판타지 첫 시즌 (예전 세이브는 옮길 때의 해 W.y0부터)
    if S.n is null or S.dropped = 1 then bad := '없는 경기 자리';
    elsif W.league is not null and S.league not in (W.league, 'INTL') then bad := '다른 리그 경기';
    elsif my < greatest(y0, coalesce(W.y0, 0)) - 1 or my > greatest(y0, coalesce(W.y0, 0)) + 1 + floor(extract(epoch from now() - W.created_at) / 7200) then bad := '진행할 수 없는 해';   -- 2시간에 한 시즌보다 빠를 수 없다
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

create or replace function public.fz_scrim(p_id text, p_w int, p_l int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); c bigint; n int; ok boolean;
begin
  ok := p_w >= 0 and p_l >= 0 and p_w + p_l between 1 and 5;   -- 스크림은 정한 판 수(1~5판)를 끝까지 한다 (5:0 · 4:1도 있다)
  select count(*) into n from fz_ledger where uid = u and reason = 'scrim' and at > now() - interval '1 day';
  if not ok or n >= 30 or coalesce(p_id, '') = '' then
    perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:scrim', 'ref', p_id, 'w', p_w, 'l', p_l, 'why', case when not ok then '승패 수' else '스크림이 너무 많음' end));
    return '{"ok": false, "msg": "스크림 보상을 받을 수 없습니다"}';
  end if;
  if exists (select 1 from fz_ledger where uid = u and reason = 'scrim' and ref = p_id) then return '{"ok": true, "dup": true}'; end if;
  c := fz_coins_add(u, p_w * 800 + p_l * 300, 'scrim', p_id);
  return jsonb_build_object('ok', true, 'coins', c);
end $$;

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
  elsif H.what = 'gift' then
    for x in select * from jsonb_array_elements(H.detail) loop perform fz_pack_got(H.uid, x ->> 'p', (x ->> 'n')::int, 'carry'); n := n + 1; end loop;
  end if;
  if n = 0 then return '{"ok": false, "msg": "되돌려줄 수 있는 것이 없습니다"}'; end if;
  update fz_hold set done_at = now() where id = H.id;
  return jsonb_build_object('ok', true, 'n', n);
end $$;

-- 보류 기록: 받은 팩도 목록이라 개수로 남긴다
create or replace function public.fz_hold_add(p_uid uuid, p_what text, p_detail jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into fz_hold (uid, what, detail) values (p_uid, p_what, p_detail);
  perform sec_flag(p_uid, null, 'wallet_migrate_big', 1, jsonb_build_object('board', 'migrate:' || p_what, 'hold', true)
    || case when p_what in ('cards', 'lv', 'gift') then jsonb_build_object('cards', jsonb_array_length(p_detail)) else p_detail end);
end $$;

-- 경기 자리: 게임(Schedule.buildSeason)의 번호 그대로 (tools/fz-seed.js도 같은 방식으로 고쳤다)
insert into public.fz_tmpl_ev (base, league, kind, prize_kind, champ) values ('lck-ewcq', 'LCK', 'playoffs', 'qual', '') on conflict (base) do update set league = excluded.league, kind = excluded.kind, prize_kind = excluded.prize_kind, champ = excluded.champ;
delete from public.fz_tmpl_slot;
insert into public.fz_tmpl_slot (n, base, league, dropped)
select g, v.base, v.league, v.dropped from (values
  ('lck-cup', 'LCK', 0, 39, 0),
  ('lck-r12', 'LCK', 40, 129, 0),
  ('lck-rtm', 'LCK', 130, 134, 0),
  ('lck-r34', 'LCK', 135, 174, 0),
  ('lck-playin', 'LCK', 175, 177, 0),
  ('lck-po', 'LCK', 178, 187, 0),
  ('lpl-s1', 'LPL', 188, 242, 0),
  ('lpl-s1po', 'LPL', 243, 262, 0),
  ('lpl-s2', 'LPL', 263, 333, 0),
  ('lpl-s2po', 'LPL', 334, 351, 0),
  ('lpl-s3', 'LPL', 352, 419, 0),
  ('lpl-gf', 'LPL', 420, 433, 0),
  ('lpl-rf', 'LPL', 434, 436, 0),
  ('lec-versus', 'LEC', 437, 481, 0),
  ('lec-versuspo', 'LEC', 482, 495, 0),
  ('lec-spring', 'LEC', 496, 540, 0),
  ('lec-springpo', 'LEC', 541, 548, 0),
  ('lec-summer', 'LEC', 549, 593, 0),
  ('lec-summerpo', 'LEC', 594, 601, 0),
  ('lcs-lockin', 'LCS', 602, 622, 0),
  ('lcs-spring', 'LCS', 623, 650, 0),
  ('lcs-springpo', 'LCS', 651, 658, 0),
  ('lcs-summer', 'LCS', 659, 686, 0),
  ('lcs-summerpo', 'LCS', 687, 696, 0),
  ('first-stand', 'INTL', 697, 709, 0),
  ('msi', 'INTL', 710, 729, 0),
  ('ewc', 'INTL', 730, 757, 0),
  ('worlds-playin', 'INTL', 758, 763, 1),
  ('worlds', 'INTL', 764, 803, 0),
  ('kespa', 'LCK', 804, 841, 0),
  ('lck-ewcq', 'LCK', 842, 855, 0)
) v (base, league, a, b, dropped), generate_series(v.a, v.b) g;

revoke all on function public.fz_hold_add(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.fz_carry(jsonb, int) from public, anon;
grant execute on function public.fz_carry(jsonb, int) to authenticated;
