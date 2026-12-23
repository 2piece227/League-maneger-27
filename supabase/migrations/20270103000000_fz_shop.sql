-- LM 27 판타지 상점 개편 (3.0.0 · 2026-12-24)
--   상시 팩: 최저 OVR로 구분 (프로 75+ · 스타 80+ · 슈퍼스타 85+ · 엘리트 90+ · 라인 · 리그 80+), ICON은 안 나온다
--   기간 팩: 한국 날짜 from_d ~ until_d에만 팔고, total이 있으면 계정당 그 횟수까지 (fz_buys)
--   LC22는 LC_JOIN 날짜부터 상시 팩에 섞인다. 그 전에는 LC22 팩 · TOP 팩에서만
--   픽업: PICKS 기간에는 정한 선수가 못 박은 확률로 나온다. 그 밖의 주는 예전처럼 자동 2명
-- 적용: 3.0.0과 함께 · 20261229 fz_lc22 → 20261230 fz_ap26 → 20270101 fz_puz26 → 20270102 fz_rank_ovr 다음. 여러 번 실행해도 된다
-- <자동> 부분은 node tools/fz-shop-sql.js가 만든다 (게임의 팩 정의와 같게)

alter table public.fz_prices add column if not exists total int;
alter table public.fz_prices add column if not exists from_d date;
alter table public.fz_prices add column if not exists until_d date;
create table if not exists public.fz_buys (uid uuid not null references auth.users (id) on delete cascade, pack text not null, n int not null default 0, primary key (uid, pack));
alter table public.fz_buys enable row level security;
revoke all on public.fz_buys from anon, authenticated;

-- <자동>
insert into public.fz_pack_spec (id, spec) values
  ('start-TOP', '{"role":"TOP","n":1,"live":1,"mid":77,"k":2.5}'),
  ('start-JGL', '{"role":"JGL","n":1,"live":1,"mid":77,"k":2.5}'),
  ('start-MID', '{"role":"MID","n":1,"live":1,"mid":77,"k":2.5}'),
  ('start-BOT', '{"role":"BOT","n":1,"live":1,"mid":77,"k":2.5}'),
  ('start-SUP', '{"role":"SUP","n":1,"live":1,"mid":77,"k":2.5}'),
  ('rookie', '{"n":3,"mid":72,"k":3,"noIcon":1}'),
  ('pro', '{"n":5,"min":75,"mid":75,"k":3,"noIcon":1}'),
  ('star', '{"n":3,"min":80,"mid":80,"k":2.5,"noIcon":1,"pity":1,"eMul":2}'),
  ('super', '{"n":1,"min":85,"mid":85,"k":2.5,"noIcon":1,"pity":1}'),
  ('elite', '{"n":1,"min":90,"mid":90,"k":2,"noIcon":1,"pity":1}'),
  ('role', '{"choose":"role","n":3,"min":80,"mid":80,"k":2.5,"noIcon":1,"pity":1,"eMul":2}'),
  ('league', '{"choose":"league","n":3,"min":80,"mid":80,"k":2.5,"noIcon":1,"pity":1,"eMul":2}'),
  ('plus', '{"n":5,"mid":82,"k":3,"sure":[80],"pity":1,"eMul":2}'),
  ('highlight', '{"n":3,"mid":84,"k":3,"sure":[85],"pity":1,"eMul":2}'),
  ('scout', '{"choose":"role","scout":1,"n":3,"min":80,"mid":86,"k":3,"pity":1,"eMul":2}'),
  ('mega', '{"n":12,"mid":82,"k":3,"sure":[80,80,80],"pity":1,"eMul":2}'),
  ('pickup', '{"n":3,"mid":84,"k":3,"sure":[85],"pity":1,"eMul":2,"pickup":25,"noIcon":1}'),
  ('xmas26', '{"bundle":["ap26-mix","rs27","top1000"],"prot":3,"n":3}'),
  ('lc22', '{"lcOnly":1,"n":3,"min":80,"mid":80,"k":2.5,"pity":1,"eMul":2}'),
  ('lc-scout', '{"lcOnly":1,"choose":"role","scout":1,"n":3,"min":80,"mid":86,"k":3,"pity":1,"eMul":2}'),
  ('lc-worlds', '{"lcOnly":1,"n":1,"wt":{"lc22-deft":10,"lc22-beryl":10,"lc22-zeka":20,"lc22-kingen":20,"lc22-pyosik":20,"lc22-juhan":20}}'),
  ('ap26-mix', '{"apOnly":1,"n":1,"wt":{"ap26-zeus":1,"ap26-canyon":1,"ap26-chovy":1,"ap26-viper-park-do-hyeon":1,"ap26-keria":1,"ap26-kiin":2,"ap26-xun":2,"ap26-knight-zhuo-ding":2,"ap26-ruler":2,"ap26-on":2,"ap26-bin-chen-ze-bin":4,"ap26-oner":4,"ap26-faker":4,"ap26-peyz":4,"ap26-duro":4,"ap26-siwoo":6.5,"ap26-kanavi":6.5,"ap26-zeka-kim-geon-woo":6.5,"ap26-gumayusi":6.5,"ap26-delight":6.5,"ap26-perfect-lee-seung-min":6.5,"ap26-tarzan-lee-seung-yong":6.5,"ap26-showmaker":6.5,"ap26-smash-shin-geum-jae":6.5,"ap26-career":6.5}}'),
  ('top1000', '{"top":1000,"n":1}'),
  ('staff-start', '{"staff":1,"n":3,"mid":70,"k":3}'),
  ('staff', '{"staff":1,"n":1,"mid":76,"k":3}'),
  ('staff-field', '{"staff":1,"choose":"field","n":1,"mid":80,"k":3}'),
  ('staff-prem', '{"staff":1,"n":3,"mid":82,"k":3,"sure":[80]}'),
  ('icon-sure', '{"iconOnly":1,"n":1,"mid":101,"k":3}'),
  ('worlds', '{"top":50,"n":1,"mid":101,"k":3}'),
  ('msi', '{"top":100,"n":1,"mid":101,"k":3}'),
  ('elite-pick', '{"live":1,"min":90,"flat":1,"scout":1,"n":3,"mid":95,"k":3}'),
  ('mat', '{"mat":{"bronze":0.7,"silver":0.25,"gold":0.045,"dia":0.005},"n":3}'),
  ('mat-gold', '{"mat":{"gold":0.9,"dia":0.1},"n":1}'),
  ('icon-pick', '{"iconOnly":1,"choose":"league","scout":1,"n":3,"mid":101,"k":3}'),
  ('rs27', '{"rsOnly":1,"n":1,"mid":86,"k":3}'),
  ('rs27-85', '{"rsOnly":1,"min":85,"n":1,"mid":88,"k":3}'),
  ('rs27-pick', '{"rsOnly":1,"min":88,"scout":1,"n":3,"mid":90,"k":3}'),
  ('rs-up', '{"n":3,"mid":84,"k":3,"sure":[85],"rsMul":9,"pity":1,"eMul":2}')
on conflict (id) do update set spec = excluded.spec;
insert into public.fz_pack_n (id, n, bulk) values
  ('start-TOP', 1, ''),
  ('start-JGL', 1, ''),
  ('start-MID', 1, ''),
  ('start-BOT', 1, ''),
  ('start-SUP', 1, ''),
  ('rookie', 3, 'pro'),
  ('pro', 5, 'star'),
  ('star', 3, ''),
  ('super', 1, ''),
  ('elite', 1, ''),
  ('role', 3, ''),
  ('league', 3, ''),
  ('plus', 5, ''),
  ('highlight', 3, ''),
  ('scout', 3, ''),
  ('mega', 12, ''),
  ('pickup', 3, ''),
  ('xmas26', 3, ''),
  ('lc22', 3, ''),
  ('lc-scout', 3, ''),
  ('lc-worlds', 1, ''),
  ('ap26-mix', 1, ''),
  ('top1000', 1, ''),
  ('staff-start', 3, ''),
  ('staff', 1, ''),
  ('staff-field', 1, ''),
  ('staff-prem', 3, ''),
  ('icon-sure', 1, ''),
  ('worlds', 1, ''),
  ('msi', 1, ''),
  ('elite-pick', 3, ''),
  ('mat', 3, ''),
  ('mat-gold', 1, ''),
  ('icon-pick', 3, ''),
  ('rs27', 1, ''),
  ('rs27-85', 1, ''),
  ('rs27-pick', 3, ''),
  ('rs-up', 3, '')
on conflict (id) do update set n = excluded.n, bulk = excluded.bulk;
delete from public.fz_prices where pack <> 'rs-up';
insert into public.fz_prices (pack, price, lim, total, from_d, until_d) values
  ('rookie', 2000, null, null, null, null),
  ('pro', 10000, null, null, null, null),
  ('star', 30000, null, null, null, null),
  ('super', 40000, null, null, null, null),
  ('elite', 250000, 1, null, null, null),
  ('role', 30000, null, null, null, null),
  ('league', 30000, null, null, null, null),
  ('pickup', 60000, 10, null, null, null),
  ('xmas26', 30000, null, 1, '2026-12-24', '2026-12-28'),
  ('lc22', 30000, null, null, '2026-12-24', '2027-01-20'),
  ('lc-scout', 50000, null, 3, '2026-12-24', '2027-01-20'),
  ('lc-worlds', 60000, null, 3, '2026-12-24', '2027-01-20'),
  ('staff', 8000, null, null, null, null),
  ('staff-field', 15000, null, null, null, null),
  ('staff-prem', 40000, 5, null, null, null),
  ('mat', 6000, null, null, null, null),
  ('mat-gold', 15000, 5, null, null, null)
on conflict (pack) do update set price = excluded.price, lim = excluded.lim, total = excluded.total, from_d = excluded.from_d, until_d = excluded.until_d;
insert into public.fz_const (k, v) values ('PICKS', '[{"from":"2026-12-24","until":"2026-12-30","ids":["icon-faker","ruler"],"fix":{"icon-faker":0.005,"ruler":0.03}}]'), ('LC_JOIN', '"2027-01-21"') on conflict (k) do update set v = excluded.v;
-- </자동>

-- 지금 기간의 정한 픽업 {ids, fix} (없으면 null)
create or replace function public.fz_pick_now() returns jsonb language sql stable security definer set search_path = public as $$
  select x from fz_const c, jsonb_array_elements(c.v) x where c.k = 'PICKS' and lm_today() between (x ->> 'from')::date and (x ->> 'until')::date limit 1 $$;
create or replace function public.fz_pickups() returns text[] language sql stable security definer set search_path = public as $$
  select coalesce((select array_agg(t.x order by t.o) from jsonb_array_elements_text(fz_pick_now() -> 'ids') with ordinality t(x, o)),
    (select array_agg(id) from (select id from fz_pool where kind = 'live' and ovr >= 88 order by md5(id || ':' || fz_week_no()) limit 2) t), '{}') $$;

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
            when (q ->> 'live') is not null then c.kind = 'live' else c.kind in ('live', 'rs', 'icon', 'lc') end)
      and (icons or c.kind <> 'icon') and not (nolc and c.kind = 'lc') and (q -> 'wt' is null or q -> 'wt' ? c.id) and (jsonb_typeof(q -> 'fix') is distinct from 'object' or not q -> 'fix' ? c.id)
      and (q ->> 'role' is null or c.role = q ->> 'role') and (q ->> 'league' is null or c.league = q ->> 'league')
      and (coalesce((q ->> 'min')::int, 0) = 0 or c.ovr >= (q ->> 'min')::int)
      and (q -> 'only' is null or c.id in (select jsonb_array_elements_text(q -> 'only')))
  ), W as (
    select L.*, case
      when q ? 'wt' then (q -> 'wt' ->> L.id)::float
      when (q ->> 'flat') is not null then 1.0
      when (q ->> 'top') is not null then case when L.kind <> 'staff' and L.id in (select id from L l2 where l2.kind <> 'staff' order by l2.ovr desc limit (q ->> 'top')::int) then 1.0 else 0 end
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

create or replace function public.fz_draw(p_uid uuid, p_pack text, p_choose text, p_extra jsonb default '{}') returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s jsonb := fz_spec(p_pack, p_choose) || coalesce(p_extra, '{}'); W fz_wallet; P jsonb := (select v from fz_const where k = 'PITY'); ups text[] := fz_pickups();
  q jsonb; out jsonb := '[]'; c fz_pool; i int; t int; force boolean; el boolean; pe int; pi int; pp int; n int; pk jsonb := fz_pick_now(); b text;
begin
  if s is null then raise exception '없는 팩: %', p_pack; end if;
  select * into W from fz_wallet where uid = p_uid for update;
  pe := W.pity_e; pi := W.pity_i; pp := W.pity_p; n := coalesce((s ->> 'n')::int, 1);
  if s ? 'bundle' then   -- 패키지: 안에 든 팩을 하나씩
    for b in select jsonb_array_elements_text(s -> 'bundle') loop out := out || fz_draw(p_uid, b, null); end loop;
    select coalesce(jsonb_agg(x order by (x ->> 'o')::int desc), '[]') into out from jsonb_array_elements(out) x; return out;
  end if;
  if (s ->> 'pickup') is not null and pk is not null then s := s || jsonb_build_object('fix', pk -> 'fix'); end if;
  if s ? 'mat' then
    for i in 1 .. n loop c := fz_pick(s, ups); out := out || jsonb_build_object('id', c.id, 'k', c.kind, 'o', c.ovr); end loop;
    return out;
  end if;
  force := (s ->> 'pickup') is not null and pp >= (P ->> 'p')::int - 1;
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
  end loop;
  if (s ->> 'pickup') is not null then pp := case when exists (select 1 from jsonb_array_elements(out) x where x ->> 'id' = any (ups) and x ->> 'k' <> 'icon') then 0 else pp + 1 end; end if;
  update fz_wallet set pity_e = pe, pity_i = pi, pity_p = pp where uid = p_uid;
  if (s ->> 'scout') is null then select coalesce(jsonb_agg(x order by (x ->> 'o')::int desc), '[]') into out from jsonb_array_elements(out) x; end if;
  return out;
end $$;

create or replace function public.fz_open(p_pack text, p_choose text, p_x int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); pr bigint; d jsonb; cards jsonb := '[]'; i int; bn text; s jsonb; V fz_prices; have int;
begin
  if p_x not in (1, 10) then return '{"ok": false, "msg": "잘못된 개수"}'; end if;
  select * into V from fz_prices where pack = p_pack; pr := V.price; s := fz_spec(p_pack, p_choose);
  if pr is null or s is null then return '{"ok": false, "msg": "살 수 없는 팩입니다"}'; end if;
  if (s ->> 'scout') is not null and p_x <> 1 then return '{"ok": false, "msg": "스카우트 팩은 1개씩"}'; end if;
  if (s ->> 'scout') is not null and (select scout from fz_wallet where uid = u) is not null then return '{"ok": false, "msg": "먼저 고르지 않은 스카우트 카드를 고르세요"}'; end if;
  if (V.from_d is not null and lm_today() < V.from_d) or (V.until_d is not null and lm_today() > V.until_d) then return '{"ok": false, "msg": "판매 기간이 아닌 팩입니다"}'; end if;
  if p_x <> 1 and (V.lim is not null or V.total is not null) then return '{"ok": false, "msg": "1개씩 살 수 있는 팩입니다"}'; end if;
  if V.total is not null then   -- 계정당 구매 횟수 (판타지를 새로 시작해도 그대로)
    perform 1 from fz_wallet where uid = u for update;
    select n into have from fz_buys where uid = u and pack = p_pack;
    if coalesce(have, 0) >= V.total then return '{"ok": false, "msg": "계정당 구매 횟수를 다 썼습니다"}'; end if;
  end if;
  d := fz_coin('pack', -(pr * case when p_x = 10 then 9 else 1 end), p_pack || ':' || p_x);
  if not (d ->> 'ok')::boolean then return d; end if;
  if V.total is not null then insert into fz_buys (uid, pack, n) values (u, p_pack, 1) on conflict (uid, pack) do update set n = fz_buys.n + 1; end if;
  if s ? 'prot' then perform fz_bal_add(u, 'prot', (s ->> 'prot')::int, 'pack', p_pack); end if;
  for i in 1 .. p_x loop cards := cards || fz_draw(u, p_pack, p_choose); end loop;
  if p_x = 10 then select bulk into bn from fz_pack_n where id = p_pack; if coalesce(bn, '') <> '' then cards := cards || fz_draw(u, bn, null); end if;
    select coalesce(jsonb_agg(x order by (x ->> 'o')::int desc), '[]') into cards from jsonb_array_elements(cards) x; end if;
  if (s ->> 'scout') is not null then update fz_wallet set scout = jsonb_build_object('pack', p_pack, 'cards', cards) where uid = u; return jsonb_build_object('ok', true, 'scout', true, 'cards', cards, 'coins', d -> 'coins', 'pity', (select jsonb_build_object('e', pity_e, 'i', pity_i, 'p', pity_p) from fz_wallet where uid = u)); end if;
  return jsonb_build_object('ok', true, 'prot', (select amt from fz_bal where uid = u and cur = 'prot'), 'cards', fz_keep(u, cards), 'coins', d -> 'coins', 'pity', (select jsonb_build_object('e', pity_e, 'i', pity_i, 'p', pity_p) from fz_wallet where uid = u));
end $$;

create or replace function public.fz_state3() returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u();
begin
  return fz_state2() || jsonb_build_object(
    'tot', coalesce((select jsonb_object_agg(pack, n) from fz_buys where uid = u), '{}'::jsonb),
    'pity', (select jsonb_build_object('e', pity_e, 'i', pity_i, 'p', pity_p) from fz_wallet where uid = u),
    'pickups', to_jsonb(fz_pickups()), 'weekNo', fz_week_no(),
    'ent', coalesce((select jsonb_object_agg(pack, n) from fz_ent where uid = u and n > 0), '{}'::jsonb),
    'scout', (select scout from fz_wallet where uid = u), 'lucky', (select lucky from fz_wallet where uid = u),
    'nextCuid', (select next_cuid from fz_wallet where uid = u));
end $$;

do $$ begin
  revoke all on function public.fz_pick(jsonb, text[]), public.fz_draw(uuid, text, text, jsonb), public.fz_pick_now() from public, anon, authenticated;
  revoke all on function public.fz_open(text, text, int), public.fz_state3() from public, anon;
  grant execute on function public.fz_open(text, text, int), public.fz_state3() to authenticated;
end $$;

-- AP26 카드 공개 (3.0.0): 투표한 사람은 이벤트 화면에서 투표 보상 팩을 한 번 받는다
create or replace function public.ap26_released() returns boolean language sql stable as $$ select true $$;
