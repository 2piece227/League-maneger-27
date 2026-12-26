-- 픽업 (2026-12-31부터): 배율 ×25 → ×12 · 한 번 뽑은 픽업 선수는 그 픽업 동안 일반 확률로 돌아간다 (둘 다 뽑으면 천장도 쉰다)
--   그 전 날짜에는 예전과 똑같이 움직인다. 시작일 · 배율: fz_const 'PICK2' (화면: next/src/game/fantasy/packs.ts PICK2)
insert into public.fz_const (k, v) values ('PICK2', '{"from": "2026-12-31", "mul": 12}') on conflict (k) do update set v = excluded.v;
alter table public.fz_wallet add column if not exists pick_got jsonb;   -- { k: 픽업 이름표, ids: 뽑은 픽업 선수 }

create or replace function public.fz_pick2() returns jsonb language sql stable security definer set search_path = public as $$
  select v from fz_const where k = 'PICK2' and lm_today() >= (v ->> 'from')::date $$;
-- 지금 픽업의 이름표: 날짜를 정한 픽업은 시작일, 아니면 주 번호
create or replace function public.fz_pick_key() returns text language sql stable security definer set search_path = public as $$
  select coalesce(fz_pick_now() ->> 'from', 'w' || fz_week_no()) $$;
create or replace function public.fz_pick_got(p_uid uuid) returns text[] language sql stable security definer set search_path = public as $$
  select coalesce((select array(select jsonb_array_elements_text(pick_got -> 'ids')) from fz_wallet where uid = p_uid and pick_got ->> 'k' = fz_pick_key() and fz_pick2() is not null), '{}') $$;

create or replace function public.fz_draw(p_uid uuid, p_pack text, p_choose text, p_extra jsonb default '{}') returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s jsonb := fz_spec(p_pack, p_choose) || coalesce(p_extra, '{}'); W fz_wallet; P jsonb := (select v from fz_const where k = 'PITY'); ups text[] := fz_pickups();
  q jsonb; out jsonb := '[]'; c fz_pool; i int; t int; force boolean; el boolean; pe int; pi int; pp int; n int; pk jsonb := fz_pick_now(); b text;
  once jsonb := fz_pick2(); got text[] := '{}'; hit boolean := false; rest boolean;
begin
  if s is null then raise exception '없는 팩: %', p_pack; end if;
  select * into W from fz_wallet where uid = p_uid for update;
  pe := W.pity_e; pi := W.pity_i; pp := W.pity_p; n := coalesce((s ->> 'n')::int, 1);
  if s ? 'bundle' then   -- 패키지: 안에 든 팩을 하나씩
    for b in select jsonb_array_elements_text(s -> 'bundle') loop out := out || fz_draw(p_uid, b, null); end loop;
    select coalesce(jsonb_agg(x order by (x ->> 'o')::int desc), '[]') into out from jsonb_array_elements(out) x; return out;
  end if;
  if (s ->> 'pickup') is not null then
    if pk is not null then s := s || jsonb_build_object('fix', pk -> 'fix'); end if;
    if once is not null then   -- 이미 뽑은 픽업 선수는 픽업에서 뺀다
      s := s || jsonb_build_object('pickup', once -> 'mul'); got := fz_pick_got(p_uid);
      ups := array(select x from unnest(ups) x where x <> all (got));
      if s ? 'fix' then s := s || jsonb_build_object('fix', (s -> 'fix') - got); end if;
    end if;
  end if;
  if s ? 'mat' then
    for i in 1 .. n loop c := fz_pick(s, ups); out := out || jsonb_build_object('id', c.id, 'k', c.kind, 'o', c.ovr); end loop;
    return out;
  end if;
  rest := exists (select 1 from unnest(ups) x where x not like 'icon-%');   -- 천장으로 줄 현역 픽업 선수가 남았나
  force := (s ->> 'pickup') is not null and rest and pp >= (P ->> 'p')::int - 1;
  for i in 0 .. n - 1 loop
    q := s || jsonb_build_object('min', greatest(coalesce((s ->> 'min')::int, 0), coalesce((s -> 'sure' ->> i)::int, 0)));
    if (s ->> 'pity') is not null then
      if pi >= (P ->> 'i')::int - 1 and (s ? 'pickup' or not s ? 'noIcon') then q := (q || '{"iconOnly": 1, "min": 0}') - 'fix' - 'noIcon';
      elsif pe >= (P ->> 'e')::int - 1 then q := q || '{"min": 90}';
      elsif pe > (P ->> 'e')::int * .8 then q := q || jsonb_build_object('eMul', coalesce((s ->> 'eMul')::float, 1) + 4 * (pe - (P ->> 'e')::int * .8) / ((P ->> 'e')::int * .2));
      end if;
    end if;
    if force and i = 0 then q := (q || jsonb_build_object('only', (select jsonb_agg(x) from unnest(ups) x where x not like 'icon-%'), 'min', 0)) - 'fix'; end if;   -- 픽업 천장은 현역 선수로
    c := fz_pick(q, ups);
    if (s ->> 'scout') is not null then
      t := 0; while t < 30 and exists (select 1 from jsonb_array_elements(out) x where x ->> 'id' = c.id and (x ->> 'k' = 'icon') = (c.kind = 'icon')) loop c := fz_pick(q, ups); t := t + 1; end loop;
    end if;
    if c.id is null then continue; end if;
    out := out || jsonb_build_object('id', c.id, 'k', c.kind, 'o', c.ovr);
    if (s ->> 'pity') is not null then el := c.kind = 'icon' or c.ovr >= 90; pe := case when el then 0 else pe + 1 end; if s ? 'pickup' or not s ? 'noIcon' then pi := case when c.kind = 'icon' then 0 else pi + 1 end; end if; end if;
    if (s ->> 'pickup') is not null and c.id = any (ups) then
      if c.kind <> 'icon' then hit := true; end if;
      if once is not null then   -- 같은 팩의 다음 장부터 바로 일반 확률
        got := got || c.id; ups := array_remove(ups, c.id); if s ? 'fix' then s := s || jsonb_build_object('fix', (s -> 'fix') - c.id); end if;
      end if;
    end if;
  end loop;
  if (s ->> 'pickup') is not null then pp := case when hit then 0 when rest then pp + 1 else pp end; end if;
  update fz_wallet set pity_e = pe, pity_i = pi, pity_p = pp, pick_got = case when once is not null and (s ->> 'pickup') is not null then jsonb_build_object('k', fz_pick_key(), 'ids', to_jsonb(got)) else pick_got end where uid = p_uid;
  if (s ->> 'scout') is null then select coalesce(jsonb_agg(x order by (x ->> 'o')::int desc), '[]') into out from jsonb_array_elements(out) x; end if;
  return out;
end $$;

do $$
declare f text; g text;
begin
  f := pg_get_functiondef('public.fz_state3()'::regprocedure);
  if f not like '%pickGot%' then
    g := replace(f, '''weekNo'', fz_week_no(),', '''weekNo'', fz_week_no(), ''pickGot'', to_jsonb(fz_pick_got(u)),');
    if g not like '%pickGot%' then raise exception 'fz_state3 모양이 다릅니다'; end if; execute g;
  end if;
  f := pg_get_functiondef('public.fz_wallet_reset()'::regprocedure);
  if f not like '%pick_got%' then
    g := replace(f, 'pity_p = 0,', 'pity_p = 0, pick_got = null,');
    if g not like '%pick_got%' then raise exception 'fz_wallet_reset 모양이 다릅니다'; end if; execute g;
  end if;
end $$;
revoke all on function public.fz_pick2(), public.fz_pick_key(), public.fz_pick_got(uuid), public.fz_draw(uuid, text, text, jsonb) from public, anon, authenticated;
