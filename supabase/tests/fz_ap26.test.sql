-- fz_ap26 시험 (빈 시험용 Postgres에서만. 실제 서버에서 돌리지 않는다). 끝에 되돌린다
\set ON_ERROR_STOP 1
begin;
create or replace function pg_temp.be(n int) returns uuid language plpgsql as $$ declare u uuid := ('00000000-0000-0000-0001-' || lpad(n::text, 12, '0'))::uuid;
begin insert into auth.users (id) values (u) on conflict do nothing; perform set_config('request.jwt.claim.sub', u::text, true); return u; end $$;
create or replace function pg_temp.ok(c boolean, t text) returns void language plpgsql as $$ begin if c is not true then raise exception '실패: %', t; end if; raise notice '통과: %', t; end $$;
do $$ declare u uuid; r jsonb; i int; cnt jsonb := '{}'; q fz_pool; begin
  u := pg_temp.be(1); perform fz_wallet_reset(); insert into ap26_votes (user_id, picks) values (u, '{}');
  execute 'create or replace function public.ap26_released() returns boolean language sql stable as ''select false''';   -- 공개 전 상태부터 (3.0.0부터 기본은 공개)
  r := ap26_gift_state(); perform pg_temp.ok((r ->> 'voted')::boolean and not (r ->> 'open')::boolean and not (r ->> 'got')::boolean, '상태: 투표함 · 출시 전');
  r := ap26_gift(); perform pg_temp.ok(not (r ->> 'ok')::boolean and not exists (select 1 from ap26_claims), '출시 전에는 못 받는다');
  execute 'create or replace function public.ap26_released() returns boolean language sql stable as ''select true''';
  r := ap26_gift(); perform pg_temp.ok((r ->> 'ok')::boolean and jsonb_array_length(r -> 'cards') = 1 and (r -> 'cards' -> 0 ->> 'o')::int >= 100, '출시 뒤 1장 (1ST ~ 3RD)');
  perform pg_temp.ok((select count(*) from fz_cards where uid = u and kind = 'ap') = 1, '서버 카드 기록에 1장');
  perform pg_temp.ok((ap26_gift_state() -> 'card' ->> 'u') = (r -> 'cards' -> 0 ->> 'u') and (ap26_gift_state() ->> 'got')::boolean, '상태가 받은 카드를 알려 준다');
  r := ap26_gift(); perform pg_temp.ok((r ->> 'got')::boolean and (select count(*) from fz_cards where uid = u and kind = 'ap') = 1, '두 번째는 거절');
  r := fz_wallet_reset(); r := ap26_gift(); perform pg_temp.ok((r ->> 'got')::boolean, '새 판타지를 만들어도 다시 못 받는다');
  perform pg_temp.ok(ap26_gift_state() -> 'card' = 'null', '새 판타지에는 예전 카드가 없다');
  u := pg_temp.be(2); perform fz_wallet_reset(); r := ap26_gift(); perform pg_temp.ok(not (r ->> 'ok')::boolean and not exists (select 1 from ap26_claims where user_id = u), '투표 안 한 계정 거절');
  u := pg_temp.be(3); insert into ap26_votes (user_id, picks) values (u, '{}'); r := ap26_gift(); perform pg_temp.ok(not (r ->> 'ok')::boolean and not exists (select 1 from ap26_claims where user_id = u), '판타지 팀이 없으면 기회를 쓰지 않는다');
  for i in 1 .. 6000 loop q := fz_pick(fz_spec('ap26-vote', null), '{}'); cnt := cnt || jsonb_build_object(q.id, coalesce((cnt ->> q.id)::int, 0) + 1); end loop;
  perform pg_temp.ok((select count(*) = 15 and min(value::int) > 310 and max(value::int) < 490 from jsonb_each_text(cnt)), '6000번: 15장이 고르게 (한 장 400번 안팎)');
  perform pg_temp.ok((select bool_and(ovr >= 100) from fz_pool where id in (select jsonb_object_keys(cnt))), 'Nominated는 안 나온다');
  cnt := '{}'; for i in 1 .. 1500 loop q := fz_pick(fz_spec('adm-top100', null), '{}'); cnt := cnt || jsonb_build_object(q.kind, 1); end loop;
  perform pg_temp.ok(not cnt ? 'ap', '보통 팩에는 AP26이 섞이지 않는다');
end $$;
do $$ begin
  perform pg_temp.ok(not has_function_privilege('anon', 'ap26_gift()', 'execute') and has_function_privilege('authenticated', 'ap26_gift()', 'execute') and not has_function_privilege('authenticated', 'claim_ap26(text)', 'execute')
    and not has_function_privilege('authenticated', 'fz_pick(jsonb,text[])', 'execute') and not has_function_privilege('authenticated', 'fz_keep(uuid,jsonb)', 'execute') and not has_table_privilege('authenticated', 'ap26_claims', 'insert'), '권한');
end $$;
rollback;
