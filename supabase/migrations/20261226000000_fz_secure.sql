-- 판타지 보안 보강 (2026-12-21) — 동료 제보(세이브 조작)를 따라 남은 구멍 두 개를 막는다
--   1) 온라인 대련: 상대에게 보내는 주전 카드(번호 · 카드 · OVR)가 서버 카드 기록과 맞는지 확인 (js/fzduel.js가 상대 팀을 대련 시작 때 확인)
--   2) 처음 카드 옮기기(fz_cards_migrate): 같은 세이브를 새 계정(익명 계정을 새로 받는 등)으로 다시 옮겨 카드를 복제하지 못하게
--      · 옮긴 카드 묶음의 지문(카드 · 강화 단계 목록)을 남기고, 다른 계정이 같은 지문을 옮기려 하면 거절 + 의심 기록
--      · 옮기기는 예전 세이브(서버 카드 기록 전에 시작한 판타지)를 위한 통로라, 2027-01-31 이후 처음 만든 지갑은 옮기지 않는다
--        (그 뒤 새 판타지는 서버가 스타터 팩을 뽑는다 — fz_wallet_reset)
-- 다시 실행해도 괜찮다

-- ---------- 1) 상대 팀 확인 ----------
--   p_cards: [{ u: 카드 번호, id: 카드 id, ovr: 강화 포함 OVR, base: 기본 OVR }] (주전 최대 5장)
--   OVR 기준: 서버 기록 OVR과 지금 카드표(fz_pool) OVR 중 큰 값 (카드표가 고쳐지면 브라우저가 기본 OVR을 다시 계산한다) + 1 여유
create or replace function public.fz_team_check(p_uid uuid, p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x jsonb; C fz_cards; pv int; b int; up int[] := array[0, 2, 4, 6, 8, 11, 13, 15, 18, 21, 25]; bad jsonb := '[]';
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if p_uid is null or not exists (select 1 from fz_wallet where uid = p_uid and cards_in) then return jsonb_build_object('ok', false, 'why', 'no_record'); end if;
  if jsonb_typeof(p_cards) is distinct from 'array' or jsonb_array_length(p_cards) not between 1 and 5 then return jsonb_build_object('ok', false, 'why', 'count'); end if;
  for x in select * from jsonb_array_elements(p_cards) loop
    if coalesce(x ->> 'u', '') !~ '^\d{1,9}$' then bad := bad || jsonb_build_object('u', x -> 'u', 'why', 'num'); continue; end if;
    select * into C from fz_cards where uid = p_uid and cuid = (x ->> 'u')::int and st = 'own';
    if C.uid is null then bad := bad || jsonb_build_object('u', x -> 'u', 'why', 'not_owned'); continue; end if;
    if C.kind not in ('live', 'icon', 'rs') or C.cid is distinct from (x ->> 'id') then bad := bad || jsonb_build_object('u', x -> 'u', 'why', 'card'); continue; end if;
    select ovr into pv from fz_pool where id = C.cid and kind = C.kind;
    b := greatest(C.ovr, coalesce(pv, 0)) + 1;
    if coalesce((x ->> 'base')::numeric, 0) > b or coalesce((x ->> 'ovr')::numeric, 0) > b + up[C.lv + 1] then
      bad := bad || jsonb_build_object('u', x -> 'u', 'why', 'ovr', 'got', x -> 'ovr', 'max', b + up[C.lv + 1]);
    end if;
  end loop;
  if jsonb_array_length(bad) > 0 then perform sec_flag(p_uid, null, 'duel_team_bad', 1, jsonb_build_object('board', 'fz_duel', 'bad', bad, 'by', auth.uid())); end if;
  return jsonb_build_object('ok', jsonb_array_length(bad) = 0, 'bad', bad);
end $$;
revoke all on function public.fz_team_check(uuid, jsonb) from public, anon;
grant execute on function public.fz_team_check(uuid, jsonb) to authenticated;

-- ---------- 2) 처음 카드 옮기기: 복제 막기 ----------
create table if not exists public.fz_migrated (fp text primary key, uid uuid not null, n int not null, at timestamptz not null default now());
alter table public.fz_migrated enable row level security;   -- 정책 없음: 함수(security definer)로만

create or replace function public.fz_cards_migrate(p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); x jsonb; P fz_pool; n int := 0; ic int := 0; v_fp text; o uuid; W fz_wallet;
begin
  perform fz_wallet_get(50000); select * into W from fz_wallet where uid = u;
  if W.cards_in then return '{"ok": true, "dup": true}'; end if;
  -- 예전 세이브 전용 통로: 2027-01-31 이후 처음 만든 지갑은 옮기지 않는다
  if W.created_at >= timestamptz '2027-01-31 00:00:00+09' then
    update fz_wallet set cards_in = true, quota = 0 where uid = u;
    perform sec_flag(u, null, 'wallet_migrate_late', 1, jsonb_build_object('cards', jsonb_array_length(coalesce(p_cards, '[]'))));
    return '{"ok": false, "msg": "예전 세이브 카드 옮기기 기간이 끝났습니다"}';
  end if;
  -- 지문: 선수 · 스태프 카드(재료 제외)의 카드 id:강화 단계 목록
  select md5(coalesce(string_agg((e ->> 'id') || ':' || coalesce(e ->> 'lv', '0'), ',' order by (e ->> 'id'), coalesce(e ->> 'lv', '0')), ''))
    into v_fp from jsonb_array_elements(coalesce(p_cards, '[]')) e where coalesce(e ->> 'k', '') <> 'mat';
  select fm.uid into o from fz_migrated fm where fm.fp = v_fp;
  if o is not null and o <> u and jsonb_array_length(coalesce(p_cards, '[]')) > 0 then
    update fz_wallet set cards_in = true, quota = 0 where uid = u;
    perform sec_flag(u, null, 'wallet_migrate_copy', 1, jsonb_build_object('cards', jsonb_array_length(p_cards), 'first', o));
    return '{"ok": false, "msg": "이미 다른 계정으로 옮긴 카드입니다"}';
  end if;
  for x in select * from jsonb_array_elements(coalesce(p_cards, '[]')) loop
    select * into P from fz_pool where id = x ->> 'id' and kind = x ->> 'k';
    insert into fz_cards (uid, cuid, cid, kind, ovr, dev, lv) values (u, (x ->> 'u')::int, x ->> 'id', coalesce(P.kind, x ->> 'k'),
      coalesce(P.ovr, least(coalesce((x ->> 'o')::int, 60), 99)), coalesce(P.dev, 0), least(greatest(coalesce((x ->> 'lv')::int, 0), 0), 10)) on conflict do nothing;
    n := n + 1; if x ->> 'k' = 'icon' then ic := ic + 1; end if;
  end loop;
  if n > 0 then insert into fz_migrated (fp, uid, n) values (v_fp, u, n) on conflict (fp) do nothing; end if;
  update fz_wallet set cards_in = true, quota = 0, next_cuid = coalesce((select max(cuid) from fz_cards where uid = u), 0) + 1 where uid = u;
  if n > 500 or ic > 20 then perform sec_flag(u, null, 'wallet_migrate_big', 1, jsonb_build_object('cards', n, 'icons', ic)); end if;
  return jsonb_build_object('ok', true, 'n', n);
end $$;
