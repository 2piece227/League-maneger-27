-- 3.0.0 상점: 상시 · 기간 팩 · 계정당 횟수 · 픽업 · LC22 (한 묶음으로 끝나고 되돌린다)
begin;
create function pg_temp.ok(b boolean, t text) returns void language plpgsql as $$ begin if b is not true then raise exception '실패: %', t; end if; raise notice '통과: %', t; end $$;
create or replace function public.lm_today() returns date language sql stable as $$ select current_setting('t.day')::date $$;
do $$ declare u uuid := gen_random_uuid(); r jsonb; H jsonb; i int; n int; ups text[]; s jsonb; k text; c fz_pool; x float; a float;
begin
  perform set_config('t.day', '2026-12-24', true); insert into auth.users (id) values (u);
  perform set_config('request.jwt.claim.sub', u::text, true); perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform fz_wallet_reset(); update fz_wallet set coins = 99000000 where uid = u; ups := fz_pickups(); perform pg_temp.ok(ups = array['icon-faker', 'ruler'], '픽업: 페이커 ICON · 룰러');
  foreach k in array array['rookie', 'pro', 'star', 'super', 'elite', 'role', 'league'] loop
    s := fz_spec(k, null); n := 0; for i in 1 .. 250 loop c := fz_pick(s, ups); if c.id is null or c.kind not in ('live', 'rs') or c.ovr < coalesce((s ->> 'min')::int, 0) then n := n + 1; end if; end loop;
    perform pg_temp.ok(n = 0, k || ': 최저 OVR 지킴 · ICON 없음 · LC22 없음'); end loop;
  s := fz_spec('lc22', null); n := 0; for i in 1 .. 250 loop c := fz_pick(s, ups); if c.kind <> 'lc' or c.ovr < 80 then n := n + 1; end if; end loop; perform pg_temp.ok(n = 0, 'LC22 팩은 LC22 80+만');
  s := fz_spec('lc-worlds', null); H := '{}'; for i in 1 .. 1500 loop c := fz_pick(s, ups); H := jsonb_set(H, array[c.id], to_jsonb(coalesce((H ->> c.id)::int, 0) + 1)); end loop;
  perform pg_temp.ok((select count(*) from jsonb_object_keys(H)) = 6 and (H ->> 'lc22-deft')::int between 105 and 200 and (H ->> 'lc22-zeka')::int between 240 and 360, '월즈 우승 팩: ' || H::text);
  s := fz_spec('ap26-mix', null); n := 0; for i in 1 .. 1500 loop c := fz_pick(s, ups); if c.kind <> 'ap' then raise exception 'ap 아님 %', c; end if; if c.ovr >= 104 then n := n + 1; end if; end loop; perform pg_temp.ok(n between 40 and 115, 'AP26: 1ST 5% → 1500번에 ' || n);
  s := fz_spec('pickup', null) || jsonb_build_object('fix', fz_pick_now() -> 'fix'); n := 0; i := 0; for g in 1 .. 4000 loop c := fz_pick(s, ups); if c.id = 'ruler' then n := n + 1; elsif c.id = 'icon-faker' then i := i + 1; elsif c.kind = 'icon' then raise exception '다른 ICON'; end if; end loop;
  perform pg_temp.ok(n between 85 and 155 and i between 7 and 37, '픽업 4000장: 룰러 ' || n || ' · 페이커 ' || i);
  update fz_wallet set pity_p = 29 where uid = u; r := fz_draw(u, 'pickup', null); perform pg_temp.ok(r::text like '%"ruler"%' and (select pity_p from fz_wallet where uid = u) = 0, '픽업 천장 → 룰러');
  update fz_wallet set pity_i = 599 where uid = u; r := fz_draw(u, 'star', null); perform pg_temp.ok(r::text not like '%"icon"%' and (select pity_i from fz_wallet where uid = u) = 599, 'ICON 천장은 스타 팩에서 세지 않음'); r := fz_draw(u, 'pickup', null); perform pg_temp.ok(r::text like '%"icon"%', 'ICON 천장은 픽업 팩에서');
  update fz_wallet set pity_e = 119 where uid = u; r := fz_draw(u, 'star', null); perform pg_temp.ok((r -> 0 ->> 'o')::int >= 90, '90+ 천장');
  r := fz_open('xmas26', null, 1); perform pg_temp.ok((r ->> 'ok')::boolean and jsonb_array_length(r -> 'cards') = 3 and (r ->> 'prot')::int = 3 and (r ->> 'coins')::bigint = 98970000 and r::text like '%"ap"%' and r::text like '%"rs"%', '크리스마스 패키지: 카드 3 · 보호권 3 · 30,000');
  perform pg_temp.ok(not (fz_open('xmas26', null, 1) ->> 'ok')::boolean, '패키지는 계정당 1개'); perform fz_wallet_reset(); update fz_wallet set coins = 9000000 where uid = u; perform pg_temp.ok(not (fz_open('xmas26', null, 1) ->> 'ok')::boolean, '새로 시작해도 1개'); perform pg_temp.ok((select coins from fz_wallet where uid = u) = 9000000, '거절하면 코인 그대로');
  for i in 1 .. 3 loop r := fz_open('lc-worlds', null, 1); if not (r ->> 'ok')::boolean then raise exception '%', r; end if; end loop; perform pg_temp.ok(not (fz_open('lc-worlds', null, 1) ->> 'ok')::boolean and fz_state3() -> 'tot' = '{"xmas26":1,"lc-worlds":3}', '월즈 우승 팩은 3개 · 횟수를 화면에 알려 줌');
  r := fz_open('lc-scout', 'TOP', 1); perform pg_temp.ok((r ->> 'scout')::boolean and jsonb_array_length(r -> 'cards') = 3, 'LC22 스카우트 3장'); r := fz_scout_pick(1); perform pg_temp.ok((r ->> 'ok')::boolean and r #>> '{cards,0,k}' = 'lc', '1장 고르기');
  perform pg_temp.ok(not (fz_open('pickup', null, 10) ->> 'ok')::boolean and not (fz_open('elite', null, 10) ->> 'ok')::boolean, '한도 있는 팩은 10개 묶음 불가'); r := fz_open('elite', null, 1); perform pg_temp.ok((r ->> 'ok')::boolean and not (fz_open('elite', null, 1) ->> 'ok')::boolean, '엘리트 팩 주 1개');
  r := fz_open('pro', null, 10); perform pg_temp.ok(jsonb_array_length(r -> 'cards') = 53, '프로 10개 + 스타 팩'); perform pg_temp.ok(not (fz_open('mega', null, 1) ->> 'ok')::boolean and not (fz_open('top1000', null, 1) ->> 'ok')::boolean, '안 파는 팩은 못 산다');
  perform set_config('t.day', '2026-12-31', true); perform pg_temp.ok(not (fz_open('xmas26', null, 1) ->> 'ok')::boolean and fz_pick_now() is null and array_length(fz_pickups(), 1) = 2, '기간 뒤: 패키지 닫힘 · 픽업 자동');
  perform set_config('t.day', '2027-01-21', true); perform pg_temp.ok((fz_open('lc22', null, 1) ->> 'msg') like '%기간%', 'LC22 팩 판매 끝'); s := fz_spec('star', null); n := 0; for i in 1 .. 300 loop c := fz_pick(s, ups); if c.kind = 'lc' then n := n + 1; end if; end loop; perform pg_temp.ok(n > 60, '상시 팩에 LC22 합류 ' || n || '/300');
  perform pg_temp.ok(not has_function_privilege('authenticated', 'fz_pick(jsonb,text[])', 'execute') and not has_table_privilege('authenticated', 'fz_buys', 'insert'), '권한');
end $$;
rollback;
