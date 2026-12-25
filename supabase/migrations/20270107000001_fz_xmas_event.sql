-- 크리스마스 이벤트 (2026-12-25 18:00 ~ 12-28 24:00 · 한국 시간): 선물 받기 · 산타와 승부하기
--   선물: 계정마다 한 번, TOP 100 팩 1개 + 프로 팩 10개
--   산타와 승부하기: 쉬움 → 보통 → 어려움 순서로 열리고 난이도마다 보상 한 번 (프로 팩 5개 · AP26 1ST~3RD 팩 · TOP 50 팩)
--   보상은 받은 보상 팩(fz_ent)으로 준다 — 응답이 끊겨도 팩은 남는다. 공개 전에는 관리자 계정만 받을 수 있다. 여러 번 실행해도 된다
insert into public.fz_pack_spec (id, spec) values ('xmas-top100', '{"top":100,"n":1}'), ('xmas-top50', '{"top":50,"n":1}') on conflict (id) do update set spec = excluded.spec;
insert into public.fz_pack_spec (id, spec) select 'xmas-ap26', spec from public.fz_pack_spec where id = 'ap26-vote' on conflict (id) do update set spec = excluded.spec;
insert into public.fz_pack_n (id, n, bulk) values ('xmas-top100', 1, ''), ('xmas-top50', 1, ''), ('xmas-ap26', 1, '') on conflict (id) do update set n = excluded.n, bulk = excluded.bulk;

create table if not exists public.fz_xmas (uid uuid primary key references auth.users (id) on delete cascade, gift_at timestamptz, lv int not null default 0, updated_at timestamptz not null default now());
alter table public.fz_xmas enable row level security;
revoke all on public.fz_xmas from public, anon, authenticated;

create or replace function public.fz_xmas_open() returns boolean language sql stable security definer set search_path = public as $$
  select (now() >= timestamptz '2026-12-25 18:00:00+09' or is_admin()) and now() < timestamptz '2026-12-29 00:00:00+09' $$;

create or replace function public.fz_xmas_state() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := fz_u(); X fz_xmas;
begin
  select * into X from fz_xmas where uid = u;
  return jsonb_build_object('ok', true, 'open', fz_xmas_open(), 'gift', X.gift_at is not null, 'lv', coalesce(X.lv, 0));
end $$;

create or replace function public.fz_xmas_gift() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u();
begin
  if not fz_xmas_open() then return '{"ok": false, "msg": "크리스마스 이벤트 기간이 아닙니다"}'; end if;
  perform 1 from fz_wallet where uid = u and cards_in for update;
  if not found then return '{"ok": false, "msg": "판타지 팀을 먼저 만들어 주세요"}'; end if;
  insert into fz_xmas (uid) values (u) on conflict (uid) do nothing;
  update fz_xmas set gift_at = now(), updated_at = now() where uid = u and gift_at is null;
  if not found then return '{"ok": false, "got": true, "msg": "이미 받은 선물입니다"}'; end if;
  perform fz_pack_got(u, 'pro', 10, 'xmas'); perform fz_pack_got(u, 'xmas-top100', 1, 'xmas');
  return '{"ok": true, "packs": [["pro", 10], ["xmas-top100", 1]]}';
end $$;

create or replace function public.fz_xmas_win(p_lv int) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); have int; pk text; cnt int := 1;
begin
  if not fz_xmas_open() then return '{"ok": false, "msg": "크리스마스 이벤트 기간이 아닙니다"}'; end if;
  if p_lv is null or p_lv not between 1 and 3 then return '{"ok": false, "msg": "없는 난이도입니다"}'; end if;
  perform 1 from fz_wallet where uid = u and cards_in for update;
  if not found then return '{"ok": false, "msg": "판타지 팀을 먼저 만들어 주세요"}'; end if;
  insert into fz_xmas (uid) values (u) on conflict (uid) do nothing;
  select lv into have from fz_xmas where uid = u for update;
  if p_lv <= have then return jsonb_build_object('ok', true, 'dup', true, 'lv', have, 'packs', '[]'::jsonb); end if;
  if p_lv > have + 1 then return jsonb_build_object('ok', false, 'lv', have, 'msg', '앞 난이도를 먼저 이겨야 합니다'); end if;
  pk := (array['pro', 'xmas-ap26', 'xmas-top50'])[p_lv]; if p_lv = 1 then cnt := 5; end if;
  update fz_xmas set lv = p_lv, updated_at = now() where uid = u;
  perform fz_pack_got(u, pk, cnt, 'xmas');
  return jsonb_build_object('ok', true, 'lv', p_lv, 'packs', jsonb_build_array(jsonb_build_array(pk, cnt)));
end $$;
revoke all on function public.fz_xmas_open(), public.fz_xmas_state(), public.fz_xmas_gift(), public.fz_xmas_win(int) from public, anon, authenticated;
grant execute on function public.fz_xmas_state(), public.fz_xmas_gift(), public.fz_xmas_win(int) to authenticated;
