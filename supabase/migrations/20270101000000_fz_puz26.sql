-- 2026 한 해를 돌아보며 (옛 행운의 퍼즐판 다시 만들기) (2026 챔피언 퍼즐): 토큰 뽑기 → 퀘스트로 조각 받기 (2026-12-22)
--   판: 1 퍼스트 스탠드 4조각 · 2 EWC 6조각 · 3 MSI 9조각 · 4 월즈(마지막 판) 4조각
--   게임 쪽 같은 값: next/src/game/fantasy/puzzle.ts (PUZ_EV · PUZ_RW · PUZ_SP · PUZ_PRIZE · DUP_COIN · DUP_FILL)
--   ⚠ 3.0.0과 함께 적용한다. 다시 실행해도 받은 조각 · 보상은 그대로

-- 퀘스트: n 목표 횟수 · pc 무작위 조각 수 · b 그 판(1~3)의 없는 조각 확정 · sp 월즈 판 조각
alter table public.fz_events add column if not exists once jsonb not null default '[]';
insert into public.fz_events (id, cur, from_d, until_d, conv, daily, weekly, once) values
  ('puz26', 'tok:puz26', '2026-12-24', '2027-01-13', 0,
   '[{"k":"play","n":3,"pc":1},{"k":"pack","n":2,"pc":1}]',
   '[{"k":"days","n":4,"pc":2},{"k":"win","n":10,"pc":2},{"k":"up","n":10,"pc":2}]',
   '[{"k":"win","n":5,"b":1},{"k":"play","n":10,"b":1},{"k":"pack","n":15,"b":2},{"k":"up","n":15,"b":2},{"k":"win","n":20,"b":3},{"k":"play","n":40,"b":3},{"k":"all","sp":1}]')
on conflict (id) do update set from_d = excluded.from_d, until_d = excluded.until_d, daily = excluded.daily, weekly = excluded.weekly, once = excluded.once;

-- 받은 퀘스트: got = { 'd:날짜:번호' · 'w:월요일:번호' · 'o:번호' }. 열을 처음 만들 때 한 번만 예전 퍼즐판 조각을 비운다 (판이 달라 쓸 수 없다)
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'fz_puzzle' and column_name = 'got') then
    alter table public.fz_puzzle add column got jsonb not null default '{}';
    update public.fz_puzzle set have = '{}', rew = '{}';
  end if;
end $$;

-- 예전 통로 닫기: 토큰 사기 · 뽑기 · 조각 쿠폰
drop function if exists public.fz_puz_buy(int);
drop function if exists public.fz_puz_pull(int);
drop function if exists public.fz_puz_coupon(text);
drop function if exists public.fz_puz_fill(int, text);

-- 판 p_b의 조각 이름 · 빈 조각만
create or replace function public.fz_puz_keys(p_b int) returns text[] language sql immutable as $$
  select array_agg(p_b || '-' || i order by i) from generate_series(1, (array[4, 6, 9, 4])[p_b]) i $$;
create or replace function public.fz_puz_miss(p_h jsonb, p_keys text[]) returns text[] language sql immutable as $$
  select array_agg(k) from unnest(p_keys) k where coalesce((p_h ->> k)::int, 0) = 0 $$;

-- 새 조각을 맞췄을 때 보상을 하나 뽑아서 준다: c 코인 · p 팩 (받은 팩에 쌓임) · w 확률(%). 월즈 판(4-)은 2022 월즈 우승 팩
create or replace function public.fz_puz_prize(p_uid uuid, p_k text) returns jsonb language plpgsql security definer set search_path = public as $$
declare x float := random() * 100; r jsonb; L jsonb := case when p_k like '4-%'
  then '[{"p":"lc-worlds","w":100}]'
  else '[{"c":1000,"w":35},{"c":2000,"w":20},{"p":"rookie","w":20},{"p":"mat","w":17},{"p":"staff","w":5},{"p":"pro","w":3}]' end;
begin
  for r in select value from jsonb_array_elements(L) loop x := x - (r ->> 'w')::float; exit when x < 0; end loop;
  if r ? 'c' then perform fz_coins_add(p_uid, (r ->> 'c')::bigint, 'puz', 'puz26:' || p_k); else perform fz_pack_got(p_uid, r ->> 'p', 1, 'puzzle'); end if;
  return r - 'w';
end $$;

-- 퀘스트 진행: 서버 기록으로 센다. p_kind: d 오늘 · w 이번 주 · o 이벤트 시작부터
create or replace function public.fz_puz_prog(p_uid uuid, p_k text, p_kind text) returns int
language plpgsql stable security definer set search_path = public as $$
declare t0 timestamptz; E fz_events;
begin
  select * into E from fz_events where id = 'puz26';
  if p_k = 'days' then   -- 이번 주에 일일 퀘스트를 모두 받은 날
    return (select count(*) from (select split_part(k, ':', 2) d from fz_puzzle p, jsonb_object_keys(p.got) k where p.uid = p_uid and k like 'd:%' and split_part(k, ':', 2)::date >= fz_week()
      group by 1 having count(*) >= jsonb_array_length(E.daily)) t);
  end if;
  if p_kind <> 'o' then return fz_ev_progress(p_uid, 'puz26', p_k, p_kind); end if;
  t0 := (E.from_d::timestamp + interval '10 hours') at time zone 'Asia/Seoul';
  return case p_k
    when 'play' then (select count(*) from fz_matches where uid = p_uid and at >= t0)
    when 'win' then (select count(*) from fz_matches where uid = p_uid and won and at >= t0)
    when 'pack' then (select coalesce(sum(n), 0) from fz_pack_log where uid = p_uid and at >= t0)
    when 'up' then (select count(*) from fz_ups where uid = p_uid and at >= t0)
    else 0 end;
end $$;

-- 화면에 보낼 상태
create or replace function public.fz_puz_view(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare P fz_puzzle; E fz_events; pr jsonb := '{}'; kd text; L jsonb;
begin
  select * into P from fz_puzzle where uid = p_uid; select * into E from fz_events where id = 'puz26';
  foreach kd in array array['d', 'w', 'o'] loop
    L := case kd when 'd' then E.daily when 'w' then E.weekly else E.once end;
    pr := pr || jsonb_build_object(kd, (select jsonb_object_agg(k, fz_puz_prog(p_uid, k, kd)) from (select distinct value ->> 'k' k from jsonb_array_elements(L)) t where k <> 'all'));
  end loop;
  return jsonb_build_object('ok', true, 'rday', fz_rday(), 'week', fz_week(), 'have', coalesce(P.have, '{}'), 'rew', coalesce(P.rew, '{}'), 'got', coalesce(P.got, '{}'), 'prog', pr);
end $$;
create or replace function public.fz_puz_state() returns jsonb
language plpgsql security definer set search_path = public as $$ begin return fz_puz_view(fz_u()); end $$;

-- 퀘스트 보상 받기 → 조각. p_kind: daily · weekly · once
create or replace function public.fz_puz_quest(p_kind text, p_idx int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); E fz_events; P fz_puzzle; L jsonb; m jsonb; kd text; pre text; key text; have int; need int;
  H jsonb; pool text[] := fz_puz_keys(1) || fz_puz_keys(2) || fz_puz_keys(3); src text[]; k text; i int; dn int := 0; nc int := 0; c bigint; pz jsonb; out jsonb := '[]';
begin
  select * into E from fz_events where id = 'puz26';
  if fz_rday() not between E.from_d and E.until_d then return '{"ok": false, "msg": "이벤트 기간이 아니에요"}'; end if;
  kd := case p_kind when 'daily' then 'd' when 'weekly' then 'w' when 'once' then 'o' end;
  L := case kd when 'd' then E.daily when 'w' then E.weekly when 'o' then E.once end;
  m := case when p_idx >= 0 then L -> p_idx end;
  if m is null then return '{"ok": false, "msg": "없는 퀘스트예요"}'; end if;
  pre := case kd when 'd' then 'd:' || fz_rday() || ':' when 'w' then 'w:' || fz_week() || ':' else 'o:' end; key := pre || p_idx;
  insert into fz_puzzle (uid) values (u) on conflict do nothing;
  select * into P from fz_puzzle where uid = u for update;
  if P.got ? key then return '{"ok": false, "msg": "이미 받은 보상이에요"}'; end if;
  if m ->> 'k' = 'all' then
    if (select count(*) from jsonb_object_keys(P.got) g where g like pre || '%') < jsonb_array_length(L) - 1 then return '{"ok": false, "msg": "다른 퀘스트를 먼저 받아야 해요"}'; end if;
  else
    have := fz_puz_prog(u, m ->> 'k', kd); need := (m ->> 'n')::int;
    if have < need then return jsonb_build_object('ok', false, 'msg', format('서버 기록으로는 아직 조건을 채우지 않았어요 (%s / %s)', have, need)); end if;
  end if;
  H := P.have;
  for i in 1 .. coalesce((m ->> 'pc')::int, 1) loop
    src := case when m ? 'sp' then array['4-1'] when m ? 'b' then coalesce(fz_puz_miss(H, fz_puz_keys((m ->> 'b')::int)), fz_puz_miss(H, pool), pool) else pool end;
    k := src[1 + floor(random() * array_length(src, 1))::int];
    if coalesce((H ->> k)::int, 0) > 0 then dn := dn + 1; out := out || jsonb_build_object('k', k, 'isNew', false);
    else pz := fz_puz_prize(u, k); nc := nc + coalesce((pz ->> 'c')::int, 0); out := out || jsonb_build_object('k', k, 'isNew', true, 'r', pz); end if;
    H := jsonb_set(H, array[k], to_jsonb(coalesce((H ->> k)::int, 0) + 1));
  end loop;
  update fz_puzzle set have = H, got = got || jsonb_build_object(key, 1), updated_at = now() where uid = u;
  if dn > 0 then perform fz_coins_add(u, dn * 100, 'dup', 'puz26:' || key); end if;   -- 중복 1개당 100코인
  select coins into c from fz_wallet where uid = u;
  return fz_puz_view(u) || jsonb_build_object('out', out, 'coin', nc + dn * 100, 'coins', c);
end $$;

-- 한 판의 중복 3개로 그 판의 빈 칸 하나 채우기 (많이 겹친 조각부터 쓴다)
create or replace function public.fz_puz_fill(p_k text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); H jsonb; ks text[]; b int; best text; i int; c bigint; pz jsonb;
begin
  for b in 1 .. 3 loop if p_k = any (fz_puz_keys(b)) then ks := fz_puz_keys(b); end if; end loop;
  if ks is null then return '{"ok": false, "msg": "채울 수 없는 칸이에요"}'; end if;
  select have into H from fz_puzzle where uid = u for update; if H is null then return '{"ok": false}'; end if;
  if coalesce((H ->> p_k)::int, 0) > 0 then return '{"ok": false, "msg": "이미 있는 조각이에요"}'; end if;
  if (select coalesce(sum(greatest(0, coalesce((H ->> k)::int, 0) - 1)), 0) from unnest(ks) k) < 3 then return '{"ok": false, "msg": "중복 조각이 모자라요"}'; end if;
  for i in 1 .. 3 loop
    select k into best from unnest(ks) k order by coalesce((H ->> k)::int, 0) desc, k limit 1;
    H := jsonb_set(H, array[best], to_jsonb((H ->> best)::int - 1));
  end loop;
  H := jsonb_set(H, array[p_k], '1');
  update fz_puzzle set have = H, updated_at = now() where uid = u;
  pz := fz_puz_prize(u, p_k); select coins into c from fz_wallet where uid = u;
  return jsonb_build_object('ok', true, 'have', H, 'r', pz, 'coins', c);
end $$;

-- 완성 보상: '0' · '1' · '2' (보상 팩 + 월즈 조각 4-2 ~ 4-4) · 'sp' (월즈 판). 이벤트가 끝나도 완성한 보상은 받을 수 있다
create or replace function public.fz_puz_claim(p_b text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); P fz_puzzle; b int; pk text; n int; c bigint; pz jsonb;
begin
  b := case p_b when '0' then 1 when '1' then 2 when '2' then 3 when 'sp' then 4 end;
  if b is null then return '{"ok": false}'; end if;
  select * into P from fz_puzzle where uid = u for update; if P.uid is null then return '{"ok": false}'; end if;
  if P.rew ? p_b then return '{"ok": false, "msg": "이미 받은 보상이에요"}'; end if;
  if fz_puz_miss(P.have, fz_puz_keys(b)) is not null then return '{"ok": false, "msg": "아직 완성하지 않았어요"}'; end if;
  pk := (array['plus', 'highlight', 'elite-pick', 'icon-sure'])[b]; n := (array[3, 2, 1, 1])[b];
  P.rew := P.rew || jsonb_build_object(p_b, 1); if b < 4 then P.have := jsonb_set(P.have, array['4-' || (b + 1)], '1'); end if;
  update fz_puzzle set rew = P.rew, have = P.have, updated_at = now() where uid = u;
  if b < 4 then pz := fz_puz_prize(u, '4-' || (b + 1)); select coins into c from fz_wallet where uid = u; end if;
  perform fz_pack_got(u, pk, n, 'puzzle');
  return jsonb_build_object('ok', true, 'pack', pk, 'n', n, 'have', P.have, 'rew', P.rew, 'r', pz, 'coins', c);
end $$;

do $$ declare f text; begin
  foreach f in array array['fz_puz_state()', 'fz_puz_quest(text, int)', 'fz_puz_fill(text)', 'fz_puz_claim(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['fz_puz_keys(int)', 'fz_puz_miss(jsonb, text[])', 'fz_puz_prize(uuid, text)', 'fz_puz_prog(uuid, text, text)', 'fz_puz_view(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
