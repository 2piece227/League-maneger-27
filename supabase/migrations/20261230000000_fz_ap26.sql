-- 자동 생성: python3 tools/ap26-sql.py — AP26 투표 보상 팩 (투표한 로그인 계정마다 1번 · 1ST ~ 3RD 15장 같은 확률 · Nominated는 안 나온다)
-- ⚠ 20261229000000_fz_lc22.sql을 쓸 거라면 그것을 먼저 실행한다 (둘 다 fz_pick을 바꾼다. 나중에 실행한 쪽이 남는다)
-- ⚠ 이 파일만으로는 아직 받을 수 없다. 출시할 때 아래 한 줄을 실행한다 (닫을 때는 false):
--      create or replace function public.ap26_released() returns boolean language sql stable as $$ select true $$;
-- AP26 카드는 이 팩에서만 나온다: 보통 팩에는 섞이지 않는다 (fz_pick의 apOnly)

insert into public.fz_pool (id, kind, ovr, dev, role, league, cl) values
  ('ap26-zeus', 'ap', 104, 0, 'TOP', 'LCK', 0),
  ('ap26-kiin', 'ap', 102, 0, 'TOP', 'LCK', 0),
  ('ap26-bin-chen-ze-bin', 'ap', 100, 0, 'TOP', 'LPL', 0),
  ('ap26-canyon', 'ap', 104, 0, 'JGL', 'LCK', 0),
  ('ap26-xun', 'ap', 102, 0, 'JGL', 'LPL', 0),
  ('ap26-oner', 'ap', 100, 0, 'JGL', 'LCK', 0),
  ('ap26-chovy', 'ap', 104, 0, 'MID', 'LCK', 0),
  ('ap26-knight-zhuo-ding', 'ap', 102, 0, 'MID', 'LPL', 0),
  ('ap26-faker', 'ap', 100, 0, 'MID', 'LCK', 0),
  ('ap26-viper-park-do-hyeon', 'ap', 104, 0, 'BOT', 'LPL', 0),
  ('ap26-ruler', 'ap', 102, 0, 'BOT', 'LCK', 0),
  ('ap26-peyz', 'ap', 100, 0, 'BOT', 'LCK', 0),
  ('ap26-keria', 'ap', 104, 0, 'SUP', 'LCK', 0),
  ('ap26-on', 'ap', 102, 0, 'SUP', 'LPL', 0),
  ('ap26-duro', 'ap', 100, 0, 'SUP', 'LCK', 0),
  ('ap26-siwoo', 'ap', 95, 0, 'TOP', 'LCK', 0),
  ('ap26-perfect-lee-seung-min', 'ap', 94, 0, 'TOP', 'LCK', 0),
  ('ap26-kanavi', 'ap', 95, 0, 'JGL', 'LCK', 0),
  ('ap26-tarzan-lee-seung-yong', 'ap', 94, 0, 'JGL', 'LPL', 0),
  ('ap26-zeka-kim-geon-woo', 'ap', 95, 0, 'MID', 'LCK', 0),
  ('ap26-showmaker', 'ap', 94, 0, 'MID', 'LCK', 0),
  ('ap26-gumayusi', 'ap', 95, 0, 'BOT', 'LCK', 0),
  ('ap26-smash-shin-geum-jae', 'ap', 94, 0, 'BOT', 'LCK', 0),
  ('ap26-delight', 'ap', 95, 0, 'SUP', 'LCK', 0),
  ('ap26-career', 'ap', 94, 0, 'SUP', 'LCK', 0)
on conflict (id, kind) do update set ovr = excluded.ovr, role = excluded.role, league = excluded.league, cl = excluded.cl;

insert into public.fz_pack_spec (id, spec) values ('ap26-vote', '{"apOnly": 1, "flat": 1, "n": 1, "mid": 101, "k": 3, "only": ["ap26-zeus", "ap26-kiin", "ap26-bin-chen-ze-bin", "ap26-canyon", "ap26-xun", "ap26-oner", "ap26-chovy", "ap26-knight-zhuo-ding", "ap26-faker", "ap26-viper-park-do-hyeon", "ap26-ruler", "ap26-peyz", "ap26-keria", "ap26-on", "ap26-duro"]}') on conflict (id) do update set spec = excluded.spec;

create or replace function public.fz_pick(q jsonb, ups text[]) returns public.fz_pool language plpgsql volatile security definer set search_path = public as $$
declare rc fz_pool; tier text; r float; p float; clw float := (select v::text::float from fz_const where k = 'CL_W');
begin
  if q ? 'mat' then
    r := random(); tier := null;
    for tier, p in select key, value::text::float from jsonb_each(q -> 'mat') loop r := r - p; exit when r <= 0; end loop;
    select * into rc from fz_pool where kind = 'mat' and id like 'mat-' || tier || '-%' order by random() limit 1;
    return rc;
  end if;
  with L as (
    select * from fz_pool c where
      (case when (q ->> 'staff') is not null then c.kind = 'staff' when (q ->> 'iconOnly') is not null then c.kind = 'icon' when (q ->> 'rsOnly') is not null then c.kind = 'rs'
            when (q ->> 'apOnly') is not null then c.kind = 'ap'
            when (q ->> 'live') is not null then c.kind = 'live' else c.kind in ('live', 'rs', 'icon', 'lc') end)
      and (q ->> 'role' is null or c.role = q ->> 'role') and (q ->> 'league' is null or c.league = q ->> 'league')
      and (coalesce((q ->> 'min')::int, 0) = 0 or c.ovr >= (q ->> 'min')::int)
      and (q -> 'only' is null or c.id in (select jsonb_array_elements_text(q -> 'only')))
  ), W as (
    select L.*, case
      when (q ->> 'flat') is not null then 1.0
      when (q ->> 'top') is not null then case when L.kind <> 'staff' and L.id in (select id from L l2 where l2.kind <> 'staff' order by l2.ovr desc limit (q ->> 'top')::int) then 1.0 else 0 end
      else (case when L.kind = 'icon' and (q ->> 'iconOnly') is null then 0.1 else 1 end) * (case when L.cl = 1 then clw else 1 end)
        * (case when L.id = any (ups) then coalesce((q ->> 'pickup')::float, 3) else 1 end)
        * (case when L.kind <> 'icon' and L.ovr >= 90 then coalesce((q ->> 'eMul')::float, 1) else 1 end)
        * (case when L.kind = 'rs' then coalesce((q ->> 'rsMul')::float, 1) else 1 end)
        / (1 + exp(((case when q ? 'field' then 30 + coalesce((L.st ->> (q ->> 'field'))::float, 0) * 3.4 else L.ovr end) - (q ->> 'mid')::float) / (q ->> 'k')::float))
    end w from L
  )
  select id, kind, ovr, dev, role, league, cl, st into rc from W where w > 0 order by ln(random()) / w desc limit 1;
  return rc;
end $$;
revoke all on function public.fz_pick(jsonb, text[]) from public, anon, authenticated;

-- 받은 카드 번호: 응답이 끊겨 화면이 카드를 못 받았을 때 다시 건네주는 데 쓴다
alter table public.ap26_claims add column if not exists cuid int;

-- 예전 방식(화면이 카드를 정해서 보냄)은 닫는다
revoke all on function public.claim_ap26(text) from public, anon, authenticated;

-- 상태: 로그인 · 투표했나 · 출시했나 · 받았나 · 받은 카드(아직 가지고 있으면)
create or replace function public.ap26_gift_state() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid(); C ap26_claims; K fz_cards;
begin
  if u is null then return jsonb_build_object('ok', true, 'member', false, 'voted', false, 'open', ap26_released(), 'got', false); end if;
  select * into C from ap26_claims where user_id = u;
  if C.cuid is not null then select * into K from fz_cards where uid = u and cuid = C.cuid and kind = 'ap' and cid = C.card and st = 'own'; end if;
  return jsonb_build_object('ok', true, 'member', is_member(), 'voted', exists (select 1 from ap26_votes where user_id = u), 'open', ap26_released(), 'got', C.user_id is not null,
    'card', case when K.uid is not null then jsonb_build_object('id', K.cid, 'k', K.kind, 'u', K.cuid, 'o', K.ovr) end);
end $$;

-- 받기: 확인 · 기록 · 뽑기를 한 번에 (중간에 실패하면 전부 없던 일이 된다). 두 번 눌러도 한 장
create or replace function public.ap26_gift() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); L jsonb;
begin
  if not is_member() then return '{"ok": false, "msg": "디스코드 또는 구글로 로그인해 주세요"}'; end if;
  if not ap26_released() then return '{"ok": false, "msg": "아직 받을 수 없습니다"}'; end if;
  if not exists (select 1 from ap26_votes where user_id = u) then return '{"ok": false, "msg": "AP26 투표에 참여한 계정만 받을 수 있습니다"}'; end if;
  perform 1 from fz_wallet where uid = u and cards_in for update;
  if not found then return '{"ok": false, "msg": "판타지 팀을 먼저 만들어 주세요"}'; end if;
  insert into ap26_claims (user_id, card) values (u, '?') on conflict (user_id) do nothing;
  if not found then return '{"ok": false, "got": true, "msg": "이미 받았습니다"}'; end if;
  L := fz_keep(u, fz_draw(u, 'ap26-vote', null));
  if jsonb_array_length(L) <> 1 then raise exception 'AP26 카드를 뽑지 못했습니다'; end if;
  update ap26_claims set card = L -> 0 ->> 'id', cuid = (L -> 0 ->> 'u')::int where user_id = u;
  insert into fz_pack_log (uid, pack, n, src) values (u, 'ap26-vote', 1, 'gift');
  return jsonb_build_object('ok', true, 'cards', L);
end $$;
revoke all on function public.ap26_gift_state(), public.ap26_gift() from public, anon, authenticated;
grant execute on function public.ap26_gift_state(), public.ap26_gift() to authenticated;
