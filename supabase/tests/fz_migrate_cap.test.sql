-- fz_migrate_cap 시험 (빈 시험용 Postgres에서만. 실제 서버에서 돌리지 않는다). 끝에 되돌린다
\set ON_ERROR_STOP 1
begin;
create or replace function pg_temp.be(n int) returns uuid language plpgsql as $$ declare u uuid := ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid;
begin insert into auth.users (id) values (u) on conflict do nothing; perform set_config('request.jwt.claim.sub', u::text, true); return u; end $$;
create or replace function pg_temp.ok(c boolean, t text) returns void language plpgsql as $$ begin if c is not true then raise exception '실패: %', t; end if; raise notice '통과: %', t; end $$;
create or replace function pg_temp.deck(k text, cnt int, lv int, u0 int) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('u', u0 + i, 'id', (select id from fz_pool where kind = k order by id offset (i % (select count(*) from fz_pool where kind = k)::int) limit 1), 'k', k, 'o', 99, 'lv', lv)) from generate_series(1, cnt) i $$;
do $$ declare u uuid; r jsonb; h bigint; begin
  -- 정상 유저: 그대로 옮겨진다
  u := pg_temp.be(1); r := fz_wallet_get(120000); perform pg_temp.ok((r ->> 'coins')::int = 120000, '정상 코인 그대로');
  r := fz_wallet_get(999999999); perform pg_temp.ok((r ->> 'coins')::int = 120000, '두 번째 호출은 금액을 안 받는다');
  perform fz_bal_init(12, '{"rs27": 340}'); perform pg_temp.ok((select amt from fz_bal where uid = u and cur = 'prot') = 12 and (select amt from fz_bal where uid = u and cur = 'tok:rs27') = 340, '정상 보호권 · 토큰 그대로');
  r := fz_cards_migrate(pg_temp.deck('live', 40, 1, 0) || pg_temp.deck('icon', 5, 3, 100) || pg_temp.deck('mat', 30, 0, 200) || pg_temp.deck('staff', 10, 0, 300) || pg_temp.deck('rs', 4, 0, 400));
  perform pg_temp.ok((r ->> 'n')::int = 89 and (r ->> 'held')::int = 0 and (r ->> 'cut')::int = 0, '정상 카드 89장 모두');
  perform pg_temp.ok((select sum(lv) from fz_cards where uid = u) = 55, '정상 강화 단계 그대로');
  perform pg_temp.ok((select next_cuid from fz_wallet where uid = u) = 405, '다음 카드 번호');
  perform pg_temp.ok(not exists (select 1 from fz_hold where uid = u) and not exists (select 1 from sec_flags where uid = u), '정상 유저는 보류 · 의심 기록 없음');
  r := fz_cards_migrate(pg_temp.deck('icon', 5, 10, 900)); perform pg_temp.ok((r ->> 'dup')::boolean and (select count(*) from fz_cards where uid = u) = 89, '카드 옮기기는 한 번만');
  -- 같은 세이브를 다른 계정으로
  u := pg_temp.be(2); r := fz_cards_migrate(pg_temp.deck('live', 40, 1, 0) || pg_temp.deck('icon', 5, 3, 100) || pg_temp.deck('mat', 30, 0, 200) || pg_temp.deck('staff', 10, 0, 300) || pg_temp.deck('rs', 4, 0, 400));
  perform pg_temp.ok(not (r ->> 'ok')::boolean and not exists (select 1 from fz_cards where uid = u), '다른 계정으로 복제 거절');
  -- 치트 유저
  u := pg_temp.be(3); r := fz_wallet_get(5000000); perform pg_temp.ok((r ->> 'coins')::int = 3000000, '코인 500만 → 300만');
  perform pg_temp.ok((select (detail ->> 'n')::int from fz_hold where uid = u and what = 'coins') = 2000000, '넘은 200만은 보류');
  perform fz_bal_init(999, '{"rs27": 100000, "puz": "x"}'); perform pg_temp.ok((select amt from fz_bal where uid = u and cur = 'prot') = 300 and (select amt from fz_bal where uid = u and cur = 'tok:rs27') = 10000, '보호권 300 · 토큰 1만까지');
  perform fz_puz_init('{"1-1": 1, "1-2": 1}', '{"a": 1}'); perform pg_temp.ok((select have = '{}' and rew = '{}' from fz_puzzle where uid = u), '퍼즐은 빈 판에서');
  r := fz_cards_migrate(pg_temp.deck('icon', 110, 10, 0) || '[{"u": 277, "id": "icon-fake", "k": "icon", "o": 119, "lv": 10}, {"u": 278, "id": "x", "k": "live", "o": 99, "lv": "abc"}, {"u": "zz", "id": "a", "k": "live"}, {"u": 99999999999, "id": "a", "k": "live"}, {"u": 5, "id": "a", "k": "live"}]'::jsonb);
  perform pg_temp.ok((select count(*) from fz_cards where uid = u) = 100 and (r ->> 'held')::int = 12, 'ICON 100장까지 · 없는 카드는 보류');
  perform pg_temp.ok((select sum(lv) from fz_cards where uid = u) = 300 and (r ->> 'cut')::int = 70, '강화 단계 합계 300까지');
  perform pg_temp.ok((select next_cuid from fz_wallet where uid = u) = 279, '보류한 번호도 비워 둔다');
  perform pg_temp.ok((select count(*) from sec_flags where uid = u and kind = 'wallet_migrate_big') = 6, '의심 기록 종류마다');
  -- 되돌려주기
  select id into h from fz_hold where uid = u and what = 'coins'; r := fz_hold_release(h); perform pg_temp.ok((select coins from fz_wallet where uid = u) = 5000000, '코인 되돌려주기');
  r := fz_hold_release(h); perform pg_temp.ok(not (r ->> 'ok')::boolean and (select coins from fz_wallet where uid = u) = 5000000, '두 번은 안 된다');
  select id into h from fz_hold where uid = u and what = 'cards'; r := fz_hold_release(h); perform pg_temp.ok((r ->> 'n')::int = 10 and (select count(*) from fz_cards where uid = u) = 110, '카드 되돌려주기 (없는 카드는 빼고)');
  select id into h from fz_hold where uid = u and what = 'lv'; r := fz_hold_release(h); perform pg_temp.ok((select min(lv) from fz_cards where uid = u) = 10, '강화 단계 되돌려주기');
  select id into h from fz_hold where uid = u and what = 'prot'; r := fz_hold_release(h); perform pg_temp.ok((select amt from fz_bal where uid = u and cur = 'prot') = 999, '보호권 되돌려주기');
  -- 이상한 값 · 새 판타지
  u := pg_temp.be(4); r := fz_wallet_get(-5); perform pg_temp.ok((r ->> 'coins')::int = 0, '음수 코인 → 0');
  r := fz_cards_migrate(null); perform pg_temp.ok((r ->> 'ok')::boolean and (r ->> 'n')::int = 0, '빈 카드');
  u := pg_temp.be(5); r := fz_wallet_get(9000000); r := fz_wallet_reset(); perform pg_temp.ok((r ->> 'coins')::int = 50000, '새 판타지는 50,000');
  u := pg_temp.be(6); r := fz_wallet_reset(); perform pg_temp.ok((select count(*) from fz_ent where uid = u) = 6 and not exists (select 1 from fz_hold where uid = u), '처음 온 유저: 스타터 팩');
end $$;
-- 권한: 유저가 보류함 · 상한 · 되돌려주기를 직접 못 쓴다
do $$ begin
  perform pg_temp.ok(not has_table_privilege('authenticated', 'fz_hold', 'select') and not has_function_privilege('authenticated', 'fz_hold_add(uuid,text,jsonb)', 'execute')
    and not has_function_privilege('anon', 'fz_hold_release(bigint)', 'execute') and not has_function_privilege('anon', 'fz_wallet_get(bigint)', 'execute') and not has_function_privilege('anon', 'fz_cards_migrate(jsonb)', 'execute')
    and has_function_privilege('authenticated', 'fz_cards_migrate(jsonb)', 'execute') and has_function_privilege('authenticated', 'fz_wallet_get(bigint)', 'execute') and has_function_privilege('authenticated', 'fz_bal_init(int,jsonb)', 'execute'), '권한');
end $$;
rollback;
