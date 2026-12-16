-- ============================================================================
-- 관리자 로그 탭 아래 "IP 목록" — 계정(기기)별로 쓴 IP를 줄 수 제한 없이 모아 둔다
-- 적용: Supabase → SQL Editor → New query → 통째로 붙여 Run (여러 번 실행해도 된다)
--       20261211000000_admin_log.sql 다음에. 기존 activity_log(최신 100줄)는 그대로 두고, 들어올 때마다 여기에 따로 쌓는다
--
--   ip_seen 표: 기기 × IP 한 줄 (처음 본 때 · 마지막 본 때 · 이름 · 모드 · 로그인 여부) — 지우지 않는다
--   admin_iplist()  관리자만: {rows: [...], banned: [IP...]}
-- ============================================================================

create table if not exists public.ip_seen (
  dev uuid not null,
  ip text not null,
  who text, member boolean not null default false, mode text,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (dev, ip)
);
alter table public.ip_seen enable row level security;
revoke all on public.ip_seen from anon, authenticated;

-- 로그 한 줄이 들어올 때마다 기기 × IP를 갱신 (이름 · 모드는 최신 값으로)
create or replace function public.ip_seen_add() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.dev is null or coalesce(new.ip, '') = '' then return null; end if;
  insert into ip_seen (dev, ip, who, member, mode, first_at, last_at)
  values (new.dev, new.ip, new.who, new.member, nullif(new.mode, ''), new.at, new.at)
  on conflict (dev, ip) do update set who = coalesce(excluded.who, ip_seen.who), member = ip_seen.member or excluded.member,
    mode = coalesce(excluded.mode, ip_seen.mode), last_at = greatest(ip_seen.last_at, excluded.last_at);
  return null;
end $$;
revoke all on function public.ip_seen_add() from public;
drop trigger if exists ip_seen_add on public.activity_log;
create trigger ip_seen_add after insert on public.activity_log for each row execute function public.ip_seen_add();

-- 지금 남아 있는 로그(최신 100줄)로 한 번 채우기
insert into public.ip_seen (dev, ip, who, member, mode, first_at, last_at)
select dev, ip, (array_agg(who order by id desc))[1], bool_or(member), (array_agg(nullif(mode, '') order by id desc) filter (where coalesce(mode, '') <> ''))[1], min(at), max(at)
from public.activity_log where dev is not null and coalesce(ip, '') <> '' group by dev, ip
on conflict (dev, ip) do nothing;

-- 관리자 화면: 전부 (줄 수 제한 없음)
create or replace function public.admin_iplist() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform need_admin();
  return jsonb_build_object(
    'rows', coalesce((select jsonb_agg(jsonb_build_object('dev', dev, 'ip', ip, 'who', who, 'member', member, 'mode', mode, 'first', first_at, 'last', last_at) order by dev, first_at) from ip_seen), '[]'::jsonb),
    'banned', coalesce((select jsonb_agg(ip) from ip_bans), '[]'::jsonb));
end $$;
revoke all on function public.admin_iplist() from public;
grant execute on function public.admin_iplist() to authenticated;
