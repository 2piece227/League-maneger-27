-- fz_puz26 시험 (빈 시험용 Postgres에서만. 실제 서버에서 돌리지 않는다). 끝에 되돌린다
\set ON_ERROR_STOP 1
begin;
create or replace function pg_temp.be(n int) returns uuid language plpgsql as $$ declare u uuid := ('00000000-0000-0000-0002-' || lpad(n::text, 12, '0'))::uuid;
begin insert into auth.users (id) values (u) on conflict do nothing; perform set_config('request.jwt.claim.sub', u::text, true); return u; end $$;
create or replace function pg_temp.ok(c boolean, t text) returns void language plpgsql as $$ begin if c is not true then raise exception '실패: %', t; end if; raise notice '통과: %', t; end $$;
create or replace function pg_temp.sum(j jsonb) returns int language sql as $$ select coalesce(sum(value::int), 0)::int from jsonb_each_text(j) $$;
do $$ declare u uuid; r jsonb; i int; H jsonb; c0 bigint; cnt jsonb := '{}'; k text; begin
  u := pg_temp.be(1); perform fz_wallet_reset();
  update fz_events set from_d = fz_rday() + 1, until_d = fz_rday() + 21 where id = 'puz26';
  perform pg_temp.ok(fz_puz_quest('daily', 0) ->> 'ok' = 'false', '시작 전에는 못 받는다');
  update fz_events set from_d = fz_rday() where id = 'puz26';
  r := fz_puz_state(); perform pg_temp.ok((r ->> 'ok')::boolean and r -> 'have' = '{}' and (r #>> '{prog,o,win}')::int = 0 and r #> '{prog,w,days}' is not null, '빈 상태');
  perform pg_temp.ok(fz_puz_quest('daily', 0) ->> 'ok' = 'false' and fz_puz_quest('daily', 9) ->> 'ok' = 'false' and fz_puz_quest('daily', -1) ->> 'ok' = 'false' and fz_puz_quest('x', 0) ->> 'ok' = 'false', '조건 미달 · 없는 퀘스트 거절');
  -- 조건만 0으로 낮춰 받기 동작을 본다
  update fz_events set daily = '[{"k":"play","n":0,"pc":1},{"k":"pack","n":0,"pc":1}]', weekly = '[{"k":"days","n":1,"pc":2},{"k":"win","n":0,"pc":2},{"k":"up","n":0,"pc":2}]',
    once = '[{"k":"win","n":0,"b":1},{"k":"play","n":0,"b":1},{"k":"pack","n":0,"b":2},{"k":"up","n":0,"b":2},{"k":"win","n":0,"b":3},{"k":"play","n":0,"b":3},{"k":"all","sp":1}]' where id = 'puz26';
  perform pg_temp.ok(fz_puz_quest('weekly', 0) ->> 'ok' = 'false', '일일을 다 받기 전에는 일수가 안 쌓인다');
  r := fz_puz_quest('daily', 0); perform pg_temp.ok((r ->> 'ok')::boolean and jsonb_array_length(r -> 'out') = 1 and pg_temp.sum(r -> 'have') = 1 and r #> '{out,0,r}' is not null and (r ->> 'coins')::bigint = 50000 + (r ->> 'coin')::int, '일일 1번: 조각 1개 · 조각 보상 ' || (r #>> '{out,0,r}'));
  perform pg_temp.ok(fz_puz_quest('daily', 0) ->> 'ok' = 'false', '같은 날 두 번은 안 된다');
  r := fz_puz_quest('daily', 1); perform pg_temp.ok((r #>> '{prog,w,days}')::int = 1, '일일을 다 받으면 1일');
  r := fz_puz_quest('weekly', 0); perform pg_temp.ok(jsonb_array_length(r -> 'out') = 2 and pg_temp.sum(r -> 'have') = 4, '주간: 조각 2개');
  perform pg_temp.ok(fz_puz_quest('once', 6) ->> 'ok' = 'false', '이벤트 퀘스트를 다 받기 전에는 월즈 조각을 못 받는다');
  for i in 0 .. 5 loop r := fz_puz_quest('once', i); k := r #>> '{out,0,k}'; perform pg_temp.ok((r #>> '{out,0,isNew}')::boolean, '이벤트 퀘스트 ' || i || ': 새 조각 ' || k); end loop;
  r := fz_puz_quest('once', 6); perform pg_temp.ok(r #>> '{out,0,k}' = '4-1' and r #>> '{out,0,r,p}' = 'lc-worlds', '모두 완료: 월즈 조각');
  -- 확정 조각은 그 판에서
  u := pg_temp.be(2); perform fz_wallet_reset(); r := fz_puz_quest('once', 2); perform pg_temp.ok(r #>> '{out,0,k}' like '2-%', 'EWC 퀘스트는 EWC 조각');
  update fz_puzzle set have = '{"1-1":1,"1-2":1,"1-3":1,"1-4":1}' where uid = u; r := fz_puz_quest('once', 0); perform pg_temp.ok((r #>> '{out,0,isNew}')::boolean and r #>> '{out,0,k}' not like '1-%', '완성한 판이면 다른 판의 없는 조각');
  -- 중복 코인
  update fz_puzzle set have = (select jsonb_object_agg(x, 1) from unnest(fz_puz_keys(1) || fz_puz_keys(2) || fz_puz_keys(3)) x) where uid = u; select coins into c0 from fz_wallet where uid = u;
  r := fz_puz_quest('weekly', 1); perform pg_temp.ok((r ->> 'coin')::int = 200 and (r ->> 'coins')::bigint = c0 + 200, '중복 2개 = 200코인');
  -- 중복으로 채우기
  update fz_puzzle set have = '{"2-1":3,"2-2":1}' where uid = u; perform pg_temp.ok(fz_puz_fill('2-3') ->> 'ok' = 'false', '중복 2개로는 못 채운다');
  update fz_puzzle set have = '{"2-1":3,"2-2":2,"1-1":9}' where uid = u; select coins into c0 from fz_wallet where uid = u; r := fz_puz_fill('2-3'); perform pg_temp.ok((r ->> 'coins')::bigint = c0 + coalesce((r #>> '{r,c}')::int, 0) and r ? 'r' and r -> 'have' = '{"2-1":1,"2-2":1,"2-3":1,"1-1":9}', '중복 3개로 채우기 (그 판 것만)');
  perform pg_temp.ok(fz_puz_fill('4-1') ->> 'ok' = 'false' and fz_puz_fill('2-7') ->> 'ok' = 'false' and fz_puz_fill('1-1') ->> 'ok' = 'false' and fz_puz_fill(null) ->> 'ok' = 'false', '월즈 판 · 없는 칸 · 이미 있는 칸 거절');
  -- 완성 보상
  perform pg_temp.ok(fz_puz_claim('0') ->> 'ok' = 'false' and fz_puz_claim('7') ->> 'ok' = 'false', '미완성 · 없는 판 거절');
  update fz_puzzle set have = (select jsonb_object_agg(x, 1) from unnest(fz_puz_keys(1) || fz_puz_keys(2) || fz_puz_keys(3)) x) || '{"4-1":1}' where uid = u;
  perform pg_temp.ok(fz_puz_claim('sp') ->> 'ok' = 'false', '월즈 판은 아직');
  select coins into c0 from fz_wallet where uid = u; r := fz_puz_claim('0'); perform pg_temp.ok((r ->> 'coins')::bigint = c0 + coalesce((r #>> '{r,c}')::int, 0) and r ->> 'pack' = 'plus' and (r ->> 'n')::int = 3 and r #>> '{have,4-2}' = '1', '퍼스트 스탠드 보상');
  perform pg_temp.ok(fz_puz_claim('0') ->> 'ok' = 'false', '보상은 한 번만');
  r := fz_puz_claim('1'); r := fz_puz_claim('2'); r := fz_puz_claim('sp'); perform pg_temp.ok(r ->> 'pack' = 'icon-sure', '월즈 보상');
  perform pg_temp.ok((select jsonb_object_agg(pack, n) from fz_ent where uid = u and pack in ('plus', 'highlight', 'elite-pick', 'icon-sure')) = '{"plus":3,"highlight":2,"elite-pick":1,"icon-sure":1}', '보상 팩이 서버에 쌓인다');
  r := fz_open_ent('plus', 3, null); perform pg_temp.ok((r ->> 'ok')::boolean, '프로 플러스 팩 3개 열기'); r := fz_open_ent('highlight', 2, null); perform pg_temp.ok((r ->> 'ok')::boolean, '하이라이트 팩 2개 열기');
  r := fz_open_ent('icon-sure', 1, null); perform pg_temp.ok((r ->> 'ok')::boolean and r #>> '{cards,0,k}' = 'icon', 'ICON 확정'); r := fz_open_ent('elite-pick', 1, null); perform pg_temp.ok((r ->> 'ok')::boolean and (r ->> 'scout') is not null, 'ELITE 선택');
  -- 조각 보상: 확률대로 나오고, 코인 · 팩이 실제로 쌓이고, 팩이 열린다
  u := pg_temp.be(4); perform fz_wallet_reset(); H := '{}'; c0 := 50000;
  for i in 1 .. 4000 loop r := fz_puz_prize(u, '1-1'); k := coalesce(r ->> 'c', r ->> 'p'); H := jsonb_set(H, array[k], to_jsonb(coalesce((H ->> k)::int, 0) + 1)); c0 := c0 + coalesce((r ->> 'c')::int, 0); end loop;
  perform pg_temp.ok((H ->> '1000')::int between 1280 and 1520 and (H ->> '2000')::int between 690 and 910 and (H ->> 'rookie')::int between 690 and 910 and (H ->> 'mat')::int between 580 and 780 and (H ->> 'staff')::int between 140 and 260 and (H ->> 'pro')::int between 75 and 165, '조각 보상 4000번: ' || H::text);
  perform pg_temp.ok((select coins from fz_wallet where uid = u) = c0 and (select bool_and(n = (H ->> pack)::int) from fz_ent where uid = u and pack in ('rookie', 'mat', 'staff', 'pro')), '코인 · 받은 팩이 뽑힌 만큼');
  perform fz_puz_prize(u, '4-2'); perform pg_temp.ok((select n from fz_ent where uid = u and pack = 'lc-worlds') = 1, '월즈 조각 보상: 2022 월즈 우승 팩');
  foreach k in array array['rookie', 'mat', 'staff', 'pro', 'lc-worlds'] loop r := fz_open_ent(k, 1, null); perform pg_temp.ok((r ->> 'ok')::boolean and jsonb_array_length(r -> 'cards') > 0, k || ' 열기'); end loop;
  -- 고르게 나오나
  update fz_events set weekly = '[{"k":"win","n":0,"pc":1900}]' where id = 'puz26'; u := pg_temp.be(3); perform fz_wallet_reset(); r := fz_puz_quest('weekly', 0); H := r -> 'have';
  perform pg_temp.ok((select count(*) = 19 and min(value::int) > 60 and max(value::int) < 145 from jsonb_each_text(H)), '1900개: 19조각이 고르게 (한 조각 100개 안팎)');
  update fz_events set until_d = fz_rday() - 1, from_d = fz_rday() - 5 where id = 'puz26'; perform pg_temp.ok(fz_puz_quest('daily', 0) ->> 'ok' = 'false' and (fz_puz_claim('0') ->> 'ok')::boolean, '끝난 뒤: 퀘스트는 닫히고 완성 보상은 받는다');
end $$;
do $$ begin
  perform pg_temp.ok(not has_function_privilege('anon', 'fz_puz_quest(text,int)', 'execute') and has_function_privilege('authenticated', 'fz_puz_quest(text,int)', 'execute') and has_function_privilege('authenticated', 'fz_puz_state()', 'execute')
    and not has_function_privilege('authenticated', 'fz_puz_view(uuid)', 'execute') and not has_function_privilege('authenticated', 'fz_puz_prize(uuid,text)', 'execute') and not has_function_privilege('authenticated', 'fz_puz_prog(uuid,text,text)', 'execute') and not has_table_privilege('authenticated', 'fz_puzzle', 'update'), '권한');
  perform pg_temp.ok(to_regprocedure('fz_puz_pull(int)') is null and to_regprocedure('fz_puz_buy(int)') is null and to_regprocedure('fz_puz_coupon(text)') is null, '예전 통로는 없다');
end $$;
rollback;
