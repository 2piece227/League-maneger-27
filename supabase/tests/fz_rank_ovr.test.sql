-- 판타지 랭킹 평균 OVR: 서버 카드로 다시 계산하는지
do $$ declare u uuid := gen_random_uuid(); d jsonb; a record; ln jsonb := '[]'; r text; i int := 0; s int := 0; t record;
begin
  insert into auth.users (id) values (u); perform set_config('request.jwt.claim.sub', u::text, true); perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  if auth.uid() is distinct from u then raise exception '실패: 시험 로그인'; end if;
  insert into fz_wallet (uid, coins, cards_in) values (u, 1000, true);
  foreach r in array array['TOP','JGL','MID','BOT','SUP'] loop i := i + 1;
    select * into a from fz_pool where kind = 'live' and role = r order by ovr desc, id limit 1;
    insert into fz_cards (uid, cuid, cid, kind, ovr, lv) values (u, i, a.id, 'live', a.ovr, 1); s := s + a.ovr + 2;
    ln := ln || jsonb_build_array(jsonb_build_array(r, 'live', a.id, 'x', 999, 10, i)); end loop;
  perform submit_score('fz_value', '시험', 't1', 5, jsonb_build_object('ovr', 999, 'n', 5, 'ln', ln));
  select * into t from rankings where user_id = u and board = 'fz_value';
  if (t.detail ->> 'ovr')::numeric <> round(s / 5.0, 1) or jsonb_array_length(t.detail -> 'ln') <> 5 or (select max(q ->> 5) from jsonb_array_elements(t.detail -> 'ln') q) <> '1' then raise exception '실패: 평균 %', t.detail; end if; raise notice '통과: 부풀린 OVR 999 → 서버 값 %', t.detail ->> 'ovr';
  d := fz_line(u, jsonb_build_array(ln -> 0, ln -> 0)); if (d ->> 'ovr')::numeric > 25 or jsonb_array_length(d -> 'ln') <> 1 then raise exception '실패: 중복 %', d; end if; raise notice '통과: 같은 카드 두 번 · 빈 자리는 0 → %', d ->> 'ovr';
  d := fz_line(u, jsonb_build_array(jsonb_set(ln -> 0, '{0}', '"MID"'), jsonb_set(ln -> 1, '{6}', '77'), '5'::jsonb)); if (d ->> 'ovr')::numeric <> 0 then raise exception '실패: 다른 포지션 · 없는 카드 %', d; end if; raise notice '통과: 다른 포지션 · 없는 카드는 안 센다';
  d := fz_line(u, null); if (d ->> 'ovr')::numeric <> round(s / 5.0, 1) then raise exception '실패: 예전 게임 %', d; end if; d := fz_line(u, '[]'); if (d ->> 'ovr')::numeric <> 0 then raise exception '실패: 빈 명단'; end if; raise notice '통과: 명단을 안 보낸 예전 게임 → 가진 카드 최고 5명 · 빈 명단은 0';
  if pg_column_size(t.detail) > 1200 then raise exception '실패: 크기 %', pg_column_size(t.detail); end if; raise notice '통과: 크기 % (한도 2000)', pg_column_size(t.detail);
  if has_function_privilege('authenticated', 'fz_line(uuid,jsonb)', 'execute') then raise exception '실패: 권한'; end if; raise notice '통과: 권한';
end $$;
