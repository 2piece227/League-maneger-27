-- 행운의 퍼즐판 조정 (2026-12-22): 토큰 가격 3배 · 미션 횟수 올림 · 뽑기 토큰(1개 2 · 3개 5) · 스페셜 조각 쿠폰(계정마다 한 번)
--   게임 쪽 같은 값: js/fantasy.js · next/src/game/fantasy.ts PUZ_EV · PTK_BUY · PUZ.COST, 쿠폰은 js/coupon.js
--   이미 가진 토큰 · 조각 · 받은 미션 보상은 그대로. 다시 실행해도 괜찮다

update public.fz_events set
  daily = '[{"k":"play","n":5,"tok":1},{"k":"win","n":3,"tok":1},{"k":"pack","n":5,"tok":1},{"k":"up","n":5,"tok":1},{"k":"all","tok":2}]',
  weekly = '[{"k":"days","n":6,"tok":5},{"k":"win","n":30,"tok":3},{"k":"pack","n":40,"tok":3},{"k":"all","tok":5}]' where id = 'puz';

-- 토큰 사기: 1 · 3 · 5 · 10개 = 1,800 · 5,400 · 8,700 · 17,550
create or replace function public.fz_puz_buy(p_n int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); c bigint; price int := case p_n when 1 then 1800 when 3 then 5400 when 5 then 8700 when 10 then 17550 end;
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

-- 조각 뽑기: 1개 = 토큰 2 · 3개 = 토큰 5
create or replace function public.fz_puz_pull(p_n int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); H jsonb; out jsonb := '[]'; k text; i int; dn int := 0; c bigint; cost int := case p_n when 1 then 2 when 3 then 5 end;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  if p_n not in (1, 3) then return '{"ok": false, "msg": "잘못된 개수"}'; end if;
  if not exists (select 1 from fz_events where id = 'puz' and fz_rday() between from_d and until_d) then return '{"ok": false, "msg": "퍼즐 이벤트가 끝났습니다"}'; end if;
  if not fz_bal_add(u, 'tok:puz', -cost, 'puz_pull', p_n::text) then return '{"ok": false, "msg": "퍼즐 토큰이 부족합니다"}'; end if;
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

-- 스페셜 퍼즐 조각(4-1) 쿠폰: 계정마다 한 번 (조각이 이미 있으면 사용한 것). 퍼즐 이벤트 기간에만
create or replace function public.fz_puz_coupon(p_hash text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); H jsonb;
begin
  if p_hash is distinct from '3d914f9348c9cc0ff8a79716700b9fcd4d2f3e711608004eb8f138bcba7f14d9' then return '{"ok": false, "msg": "없는 쿠폰입니다."}'; end if;
  if not exists (select 1 from fz_events where id = 'puz' and fz_rday() between from_d and until_d) then return '{"ok": false, "msg": "퍼즐 이벤트가 끝났습니다"}'; end if;
  insert into fz_puzzle (uid) values (u) on conflict do nothing;
  select have into H from fz_puzzle where uid = u for update;
  if coalesce((H ->> '4-1')::int, 0) > 0 then return jsonb_build_object('ok', false, 'used', true, 'msg', '이미 사용한 쿠폰입니다.', 'have', H); end if;
  H := jsonb_set(H, '{4-1}', '1');
  update fz_puzzle set have = H, updated_at = now() where uid = u;
  return jsonb_build_object('ok', true, 'have', H);
end $$;
revoke all on function public.fz_puz_coupon(text) from public, anon;
grant execute on function public.fz_puz_coupon(text) to authenticated;
