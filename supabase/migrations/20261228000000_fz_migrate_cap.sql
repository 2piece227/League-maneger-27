-- 판타지 처음 옮기기 막기 (2026-12-22): 라이브 세이브의 코인 · 카드 · 보호권 · 토큰을 서버로 처음 옮길 때, 브라우저가 말한 값을 그대로 믿지 않는다
--   라이브(2.x)는 재화가 브라우저에 있어 콘솔로 바꿀 수 있다 → 3.0.0에서 처음 옮길 때 상한까지만 옮긴다
--   · 상한을 넘은 몫은 지우지 않고 보류함(fz_hold)에 원래 값을 남긴다 → 정상 유저면 관리자가 되돌려준다: select fz_hold_release(번호);
--   · 상한은 정상 유저가 걸리지 않게 넉넉히 (사람이 하나하나 확인하지 않도록 — 사용자 결정 2026-12-22). 라이브 기록: 코인 300만 넘게 든 사람 1명 · 그다음이 약 100만 · 강화 성공 가장 많은 사람 68번 · 팩 상위 1% 약 1,100개
--   · 상한보다 적게 고친 값은 여기서 가려낼 수 없다 (옮긴 뒤로는 서버가 정본이라 더 늘릴 수 없다)
--   · 이미 옮긴 지갑은 건드리지 않는다. 다시 실행해도 괜찮다
-- 순서: 20261227000000_fz_puz_hard.sql 다음에. 3.0.0을 라이브에 내기 전에 적용한다

-- 상한 (바꾸려면 이 줄의 숫자를 고쳐 다시 실행)
--   coins 코인 · icon ICON 장수 · rs RS27 장수 · cards 모든 카드 장수(재료 · 스태프 포함) · lv 강화 단계 합계 · prot 보호권 · tok 이벤트 토큰(종류마다)
create or replace function public.fz_cap(p_k text) returns bigint language sql immutable set search_path = public as $$
  select ('{"coins": 3000000, "icon": 100, "rs": 200, "cards": 3000, "lv": 300, "prot": 300, "tok": 10000}'::jsonb ->> p_k)::bigint
$$;
revoke all on function public.fz_cap(text) from public, anon, authenticated;

-- 보류함: what = coins · cards(못 옮긴 카드) · lv(깎인 강화 단계) · prot · tok:이벤트 · puzzle
create table if not exists public.fz_hold (
  id bigint generated always as identity primary key,
  uid uuid not null references auth.users (id) on delete cascade, at timestamptz not null default now(),
  what text not null, detail jsonb not null, done_at timestamptz
);
create index if not exists fz_hold_uid on public.fz_hold (uid);
alter table public.fz_hold enable row level security;   -- 정책 없음: 함수(security definer)로만
revoke all on public.fz_hold from anon, authenticated;

create or replace function public.fz_hold_add(p_uid uuid, p_what text, p_detail jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into fz_hold (uid, what, detail) values (p_uid, p_what, p_detail);
  perform sec_flag(p_uid, null, 'wallet_migrate_big', 1, jsonb_build_object('board', 'migrate:' || p_what, 'hold', true)
    || case when p_what in ('cards', 'lv') then jsonb_build_object('cards', jsonb_array_length(p_detail)) else p_detail end);
end $$;
revoke all on function public.fz_hold_add(uuid, text, jsonb) from public, anon, authenticated;

-- 마감: 이 뒤에 처음 만든 지갑은 옮기기 없이 50,000에서 시작 (카드 옮기기 마감과 같은 날)
create or replace function public.fz_wallet_get(p_init bigint default 50000) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); c bigint; ask bigint; cap bigint; n int;
begin
  if u is null then raise exception '로그인이 필요합니다'; end if;
  select coins into c from fz_wallet where uid = u;
  if c is null then
    ask := greatest(0, coalesce(p_init, 50000));
    cap := case when now() >= timestamptz '2027-01-31 00:00:00+09' then 50000 else fz_cap('coins') end;
    c := least(ask, cap);
    insert into fz_wallet (uid, coins) values (u, c) on conflict (uid) do nothing;
    get diagnostics n = row_count;
    if n > 0 then   -- 동시에 두 번 불려도 처음 만든 쪽만 기록
      insert into fz_ledger (uid, reason, ref, amount, bal) values (u, 'migrate', '', c, c);
      if ask > c then perform fz_hold_add(u, 'coins', jsonb_build_object('ask', ask, 'gave', c, 'n', ask - c)); end if;
    else select coins into c from fz_wallet where uid = u; end if;
  end if;
  return jsonb_build_object('ok', true, 'coins', c);
end $$;

create or replace function public.fz_bal_init(p_prot int, p_tok jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); k text; v numeric; g bigint; n int;
begin
  if u is null or exists (select 1 from fz_bal where uid = u) then return; end if;
  v := greatest(0, coalesce(p_prot, 0)); g := least(v, fz_cap('prot'));
  insert into fz_bal (uid, cur, amt) values (u, 'prot', g) on conflict do nothing;
  get diagnostics n = row_count; if n = 0 then return; end if;
  if v > g then perform fz_hold_add(u, 'prot', jsonb_build_object('ask', v, 'gave', g, 'n', v - g)); end if;
  for k in select unnest(array['rs27', 'puz']) loop
    continue when jsonb_typeof(p_tok -> k) is distinct from 'number';
    v := floor(greatest(0, least((p_tok ->> k)::numeric, 1000000000))); g := least(v, fz_cap('tok'));
    insert into fz_bal (uid, cur, amt) values (u, 'tok:' || k, g) on conflict do nothing;
    if v > g then perform fz_hold_add(u, 'tok:' || k, jsonb_build_object('ask', v, 'gave', g, 'n', v - g)); end if;
  end loop;
  insert into fz_ledger (uid, cur, reason, ref, amount, bal) select u, cur, 'migrate', '', amt, amt from fz_bal where uid = u;
end $$;

-- 퍼즐판: 라이브에 나온 적 없는 이벤트라 옮길 것이 없다 → 빈 판에서 시작 (브라우저가 보낸 조각 · 받은 보상은 보류함에만)
create or replace function public.fz_puz_init(p_have jsonb, p_rew jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); n int;
begin
  if u is null then return; end if;
  insert into fz_puzzle (uid) values (u) on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 and coalesce(p_have, '{}') not in ('{}', 'null') then
    perform fz_hold_add(u, 'puzzle', jsonb_build_object('have', case when length(p_have::text) < 2000 then p_have end, 'rew', case when length(p_rew::text) < 2000 then p_rew end));
  end if;
end $$;

-- 처음 카드 옮기기: 번호가 빠른(먼저 얻은) 카드부터 상한까지
--   · 카드 목록(fz_pool)에 없는 카드 · 장수 상한을 넘은 카드 → 보류 (서버 기록에 없으니 판매 · 강화 · 대련에 못 쓴다)
--   · 강화 단계 합계가 상한을 넘으면 카드는 옮기고 단계만 깎는다
create or replace function public.fz_cards_migrate(p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); L jsonb := '[]'; x jsonb; P fz_pool; W fz_wallet; v_fp text; o uuid; n int := 0; ic int := 0; rs int := 0; lvs int := 0; lv int; g int; cu int; mx int := 0;
  held jsonb := '[]'; cut jsonb := '[]'; why text; seen int[] := '{}';
begin
  if jsonb_typeof(p_cards) = 'array' then L := p_cards; end if;
  perform fz_wallet_get(50000); select * into W from fz_wallet where uid = u for update;
  if W.cards_in then return '{"ok": true, "dup": true}'; end if;
  -- 예전 세이브 전용 통로: 2027-01-31 이후 처음 만든 지갑은 옮기지 않는다
  if W.created_at >= timestamptz '2027-01-31 00:00:00+09' then
    update fz_wallet set cards_in = true, quota = 0 where uid = u;
    perform sec_flag(u, null, 'wallet_migrate_late', 1, jsonb_build_object('cards', jsonb_array_length(L)));
    return '{"ok": false, "msg": "예전 세이브 카드 옮기기 기간이 끝났습니다"}';
  end if;
  -- 지문: 선수 · 스태프 카드(재료 제외)의 카드 id:강화 단계 목록 — 같은 세이브를 다른 계정으로 또 옮기지 못하게
  select md5(coalesce(string_agg((e ->> 'id') || ':' || coalesce(e ->> 'lv', '0'), ',' order by (e ->> 'id'), coalesce(e ->> 'lv', '0')), ''))
    into v_fp from jsonb_array_elements(L) e where coalesce(e ->> 'k', '') <> 'mat';
  select fm.uid into o from fz_migrated fm where fm.fp = v_fp;
  if o is not null and o <> u and jsonb_array_length(L) > 0 then
    update fz_wallet set cards_in = true, quota = 0 where uid = u;
    perform sec_flag(u, null, 'wallet_migrate_copy', 1, jsonb_build_object('cards', jsonb_array_length(L), 'first', o));
    return '{"ok": false, "msg": "이미 다른 계정으로 옮긴 카드입니다"}';
  end if;
  for x in select e from (select e, i from jsonb_array_elements(L) with ordinality t (e, i) where e ->> 'u' ~ '^[0-9]{1,8}$' order by i limit 5000) q order by (e ->> 'u')::int, i loop
    cu := (x ->> 'u')::int; continue when cu = any (seen); seen := seen || cu; mx := greatest(mx, cu);
    lv := case when x ->> 'lv' ~ '^[0-9]{1,2}$' then least((x ->> 'lv')::int, 10) else 0 end;
    select * into P from fz_pool where id = x ->> 'id' and kind = x ->> 'k';
    why := case when P.id is null then 'unknown' when n >= fz_cap('cards') then 'cards'
      when P.kind = 'icon' and ic >= fz_cap('icon') then 'icon' when P.kind = 'rs' and rs >= fz_cap('rs') then 'rs' end;
    if why is not null then
      if jsonb_array_length(held) < 2000 then held := held || jsonb_build_object('u', cu, 'id', left(x ->> 'id', 60), 'k', left(x ->> 'k', 10), 'lv', lv, 'why', why); end if;
      continue;
    end if;
    if P.kind not in ('live', 'icon', 'rs') then lv := 0; end if;   -- 재료 · 스태프는 강화가 없다
    g := least(lv, greatest(0, fz_cap('lv')::int - lvs)); lvs := lvs + g;
    if g < lv then cut := cut || jsonb_build_object('u', cu, 'id', P.id, 'lv', lv, 'gave', g); end if;
    insert into fz_cards (uid, cuid, cid, kind, ovr, dev, lv) values (u, cu, P.id, P.kind, P.ovr, P.dev, g) on conflict do nothing;
    n := n + 1; if P.kind = 'icon' then ic := ic + 1; elsif P.kind = 'rs' then rs := rs + 1; end if;
  end loop;
  if n > 0 then insert into fz_migrated (fp, uid, n) values (v_fp, u, n) on conflict (fp) do nothing; end if;
  -- 다음 번호: 보류한 카드 번호도 비워 둔다 (되돌려줄 때 겹치지 않게)
  update fz_wallet set cards_in = true, quota = 0, next_cuid = greatest(mx, coalesce((select max(cuid) from fz_cards where uid = u), 0)) + 1 where uid = u;
  if held <> '[]' then perform fz_hold_add(u, 'cards', held); end if;
  if cut <> '[]' then perform fz_hold_add(u, 'lv', cut); end if;
  return jsonb_build_object('ok', true, 'n', n, 'held', jsonb_array_length(held), 'cut', jsonb_array_length(cut));
end $$;

-- 관리자: 보류한 것 되돌려주기 (SQL Editor 또는 관리자 계정). 한 번만 된다
--   보기: select h.id, lm_name(h.uid) who, h.what, h.detail, h.at from fz_hold h where done_at is null order by id desc;
--   그 뒤에 새 판타지를 시작했으면 되돌려주지 않는다 (예전 판타지의 것) · 목록에 없는 카드와 퍼즐은 되돌릴 수 없다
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
  end if;
  if n = 0 then return '{"ok": false, "msg": "되돌려줄 수 있는 것이 없습니다"}'; end if;
  update fz_hold set done_at = now() where id = H.id;
  return jsonb_build_object('ok', true, 'n', n);
end $$;
revoke all on function public.fz_hold_release(bigint) from public, anon;
grant execute on function public.fz_hold_release(bigint) to authenticated;   -- 안에서 관리자인지 확인
