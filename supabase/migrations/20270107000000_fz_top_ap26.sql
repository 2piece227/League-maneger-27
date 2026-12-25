-- TOP 팩(월즈 우승 = 상위 50장 · MSI 우승 = 상위 100장 · TOP 1000)에 AP26 카드도 넣는다 (LC22 · RS27 · ICON은 이미 들어 있다)
--   같은 OVR이 순위 끝에 걸리면 카드 id 순으로 자른다 (게임 화면의 확률표와 같은 기준). 다른 팩의 확률은 그대로
-- 게임(packs.ts cands · odds)과 함께 올린다. 여러 번 실행해도 된다
create or replace function public.fz_pick(q jsonb, ups text[]) returns public.fz_pool language plpgsql volatile security definer set search_path = public as $$
declare rc fz_pool; tier text; r float; p float; clw float := (select v::text::float from fz_const where k = 'CL_W');
  nolc boolean := (q ->> 'lcOnly') is null and (q ->> 'top') is null and lm_today() < coalesce((select (v #>> '{}')::date from fz_const where k = 'LC_JOIN'), 'infinity');
  icons boolean := coalesce((q ->> 'noIcon')::int, 0) = 0;
begin
  if q ? 'mat' then
    r := random(); tier := null;
    for tier, p in select key, value::text::float from jsonb_each(q -> 'mat') loop r := r - p; exit when r <= 0; end loop;
    select * into rc from fz_pool where kind = 'mat' and id like 'mat-' || tier || '-%' order by random() limit 1;
    return rc;
  end if;
  -- 확률을 못 박은 픽업 (fix: 카드 id → 1장당 확률). 안 걸리면 그 선수들을 뺀 나머지에서
  if jsonb_typeof(q -> 'fix') = 'object' then
    r := random();
    for tier, p in select key, value::text::float from jsonb_each(q -> 'fix') loop r := r - p; if r < 0 then select id, kind, ovr, dev, role, league, cl, st into rc from fz_pool where id = tier limit 1; return rc; end if; end loop;
  end if;
  with L as (
    select * from fz_pool c where
      (case when (q ->> 'staff') is not null then c.kind = 'staff' when (q ->> 'iconOnly') is not null then c.kind = 'icon' when (q ->> 'rsOnly') is not null then c.kind = 'rs'
            when (q ->> 'apOnly') is not null then c.kind = 'ap' when (q ->> 'lcOnly') is not null then c.kind = 'lc'
            when (q ->> 'live') is not null then c.kind = 'live' else c.kind in ('live', 'rs', 'icon', 'lc') or (c.kind = 'ap' and (q ->> 'top') is not null) end)
      and (icons or c.kind <> 'icon') and not (nolc and c.kind = 'lc') and (q -> 'wt' is null or q -> 'wt' ? c.id) and (jsonb_typeof(q -> 'fix') is distinct from 'object' or not q -> 'fix' ? c.id)
      and (q ->> 'role' is null or c.role = q ->> 'role') and (q ->> 'league' is null or c.league = q ->> 'league')
      and (coalesce((q ->> 'min')::int, 0) = 0 or c.ovr >= (q ->> 'min')::int)
      and (q -> 'only' is null or c.id in (select jsonb_array_elements_text(q -> 'only')))
  ), W as (
    select L.*, case
      when q ? 'wt' then (q -> 'wt' ->> L.id)::float
      when (q ->> 'flat') is not null then 1.0
      when (q ->> 'top') is not null then case when L.kind <> 'staff' and L.id in (select id from L l2 where l2.kind <> 'staff' order by l2.ovr desc, l2.id collate "C" limit (q ->> 'top')::int) then 1.0 else 0 end
      else (case when L.kind = 'icon' and (q ->> 'iconOnly') is null then 0.1 else 1 end) * (case when L.cl = 1 then clw else 1 end)
        * (case when L.id = any (ups) then coalesce((q ->> 'pickup')::float, 1) else 1 end)
        * (case when L.kind <> 'icon' and L.ovr >= 90 then coalesce((q ->> 'eMul')::float, 1) else 1 end)
        * (case when L.kind = 'rs' then coalesce((q ->> 'rsMul')::float, 1) else 1 end)
        / (1 + exp(((case when q ? 'field' then 30 + coalesce((L.st ->> (q ->> 'field'))::float, 0) * 3.4 else L.ovr end) - (q ->> 'mid')::float) / (q ->> 'k')::float))
    end w from L
  )
  select id, kind, ovr, dev, role, league, cl, st into rc from W where w > 0 order by ln(random()) / w desc limit 1;
  return rc;
end $$;
revoke all on function public.fz_pick(jsonb, text[]) from public, anon, authenticated;
