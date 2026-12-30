-- 운영자 편지 (계정 하나에 글 + 보상) · 고르는 팩은 하나씩만 열기 (2026-12-30)
create table if not exists public.fz_mail (
  id bigint generated always as identity primary key, uid uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now(), subject text not null, body text not null, gift jsonb not null default '{}', got_at timestamptz
);
create index if not exists fz_mail_uid on public.fz_mail (uid) where got_at is null;
alter table public.fz_mail enable row level security;
revoke all on public.fz_mail from anon, authenticated;

-- 보내기 (대시보드 SQL에서만): p_gift = {"packs": [["elite-pick", 8]], "prot": 10}. 보상은 바로 받은 팩 · 보호권에 들어간다
create or replace function public.fz_mail_send(p_uid uuid, p_subject text, p_body text, p_gift jsonb default '{}') returns bigint
language plpgsql security definer set search_path = public as $$
declare x jsonb; i bigint;
begin
  if not exists (select 1 from fz_wallet where uid = p_uid) then raise exception '판타지 지갑이 없는 계정'; end if;
  for x in select * from jsonb_array_elements(coalesce(p_gift -> 'packs', '[]')) loop
    if fz_spec(x ->> 0, null) is null or (x ->> 1)::int not between 1 and 100 then raise exception '없는 팩 또는 개수: %', x; end if;
  end loop;
  insert into fz_mail (uid, subject, body, gift) values (p_uid, p_subject, p_body, p_gift) returning id into i;
  for x in select * from jsonb_array_elements(coalesce(p_gift -> 'packs', '[]')) loop perform fz_pack_got(p_uid, x ->> 0, (x ->> 1)::int, 'mail'); end loop;
  if coalesce((p_gift ->> 'prot')::bigint, 0) > 0 then perform fz_bal_add(p_uid, 'prot', (p_gift ->> 'prot')::bigint, 'mail', i::text); end if;
  return i;
end $$;
revoke all on function public.fz_mail_send(uuid, text, text, jsonb) from public, anon, authenticated;

-- 받았다고 표시 (자기 편지만)
create or replace function public.fz_mail_ack(p_ids bigint[]) returns void
language sql security definer set search_path = public as $$ update fz_mail set got_at = now() where uid = fz_u() and id = any (p_ids) and got_at is null $$;
revoke all on function public.fz_mail_ack(bigint[]) from public, anon;
grant execute on function public.fz_mail_ack(bigint[]) to authenticated;

-- 상태에 편지를 싣는다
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
    'nextCuid', (select next_cuid from fz_wallet where uid = u),
    'mail', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'subject', subject, 'body', body) order by id) from fz_mail where uid = u and got_at is null), '[]'::jsonb),
    'carried', (select carry_at is not null from fz_wallet where uid = u));
end $$;

-- 3장 중 1장 고르는 팩은 여러 개를 요청해도 하나만 연다 (남은 팩은 그대로 남는다)
create or replace function public.fz_open_ent(p_pack text, p_n int default 1, p_choose text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); have int; cards jsonb := '[]'; i int; s jsonb := fz_spec(p_pack, p_choose); lk text;
begin
  if s is null or coalesce(p_n, 0) < 1 then return '{"ok": false, "msg": "없는 팩입니다"}'; end if;
  if (s ->> 'scout') is not null then p_n := 1; end if;   -- 고르는 팩은 한 번에 하나만 (여러 개를 열면 1장만 받고 나머지가 사라졌다)
  select n into have from fz_ent where uid = u and pack = p_pack for update;
  if p_pack = 'mat-win' and coalesce(p_n, 0) > coalesce(have, 0) then p_n := coalesce(have, 0); end if;   -- 승리 재료: 서버가 인정한 승리만큼만 (일부가 거절돼도 나머지는 받는다)
  if p_n = 0 then return '{"ok": true, "cards": []}'; end if;
  if coalesce(have, 0) < p_n then
    perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:ent', 'pack', p_pack, 'n', p_n, 'have', coalesce(have, 0), 'why', '받지 않은 팩 열기'));
    return '{"ok": false, "msg": "받지 않은 팩입니다"}';
  end if;
  if (s ->> 'scout') is not null and (select scout from fz_wallet where uid = u) is not null then return '{"ok": false, "msg": "먼저 고르지 않은 스카우트 카드를 고르세요"}'; end if;
  update fz_ent set n = n - p_n where uid = u and pack = p_pack;
  select lucky into lk from fz_wallet where uid = u;
  for i in 1 .. p_n loop
    if p_pack = 'start-' || lk then cards := cards || fz_draw(u, p_pack, null, '{"sure": [80]}');   -- 창단 행운 라인: 80+ 확정 (js Fantasy.open의 lucky)
    else cards := cards || fz_draw(u, p_pack, p_choose); end if;
  end loop;
  if (s ->> 'scout') is not null then update fz_wallet set scout = jsonb_build_object('pack', p_pack, 'cards', cards) where uid = u; return jsonb_build_object('ok', true, 'scout', true, 'cards', cards); end if;
  if p_n > 1 then select coalesce(jsonb_agg(x order by (x ->> 'o')::int desc), '[]') into cards from jsonb_array_elements(cards) x; end if;
  return jsonb_build_object('ok', true, 'cards', fz_keep(u, cards));
end $$;
