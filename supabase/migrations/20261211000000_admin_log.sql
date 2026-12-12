-- ============================================================================
-- 관리자 메뉴 전체 (통계 · 그래프 · 코인/쿠폰 · 로그 · 관리) — 이 파일 하나만 실행하면 된다
-- 적용: Supabase → SQL Editor → New query → 통째로 붙여 Run (여러 번 실행해도 된다)
--       20261208000000_play_member.sql 다음에. 기존 테이블 · 세이브 · 랭킹 · play_stats 데이터는 건드리지 않는다
--
-- 관리자: 맨 아래에 미미미누 · 2Piece가 들어 있다. 그 디스코드 계정으로 게임에 한 번 로그인한 뒤 실행해야 등록된다 (먼저 실행했으면 로그인 뒤 한 번 더)
--
-- 게임 → 서버 (누구나 부름)
--   log_event(...)   경기 · 팩 · 강화 · 쿠폰 · 자원 · 교환 · 온라인 · 접속/나감 한 건 (통계 + 활동 로그)
--   log_hour(...)    시간대별 플레이 초 (시간대 그래프 · 사용 TOP 5)
--   log_coins(...)   지금 가진 코인 · 지금까지 번 코인 (코인 TOP 5)
--   am_banned()      내 IP가 밴인지
-- 서버 → 관리자 화면 (관리자만 — 아니면 오류)
--   admin_dashboard(일수)   통계 · 그래프 · 코인/쿠폰 탭 전부 (0 = 전체 기간)
--   admin_logs()            로그 탭: 최신 100줄
--   admin_bans()            관리 탭: 밴된 IP + 밴/해제 내역
--   admin_ban(ip, 사유) · admin_unban(ip)
-- ============================================================================

-- ---------- 관리자 ----------
create table if not exists public.admins (
  user_id uuid primary key,
  note text not null default '',
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from admins where user_id = auth.uid())
$$;
grant execute on function public.is_admin() to anon, authenticated;

create or replace function public.need_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 볼 수 있습니다' using errcode = '42501'; end if;
end $$;
revoke all on function public.need_admin() from public;

-- ---------- 도우미: 이름 · IP · 로그인 여부 · 오늘 ----------
create or replace function public.lm_today() returns date language sql stable as $$ select (now() at time zone 'Asia/Seoul')::date $$;

create or replace function public.lm_member() returns boolean language sql stable as $$
  select auth.uid() is not null and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;

-- 계정 표시 이름 (디스코드 표시 이름 → 이름 → 아이디)
create or replace function public.lm_name(p_uid uuid) returns text
language sql stable security definer set search_path = public, auth as $$
  select left(coalesce(nullif(u.raw_user_meta_data #>> '{custom_claims,global_name}', ''), nullif(u.raw_user_meta_data ->> 'full_name', ''),
    nullif(u.raw_user_meta_data ->> 'name', ''), nullif(u.raw_user_meta_data ->> 'user_name', ''), '회원'), 32)
  from auth.users u where u.id = p_uid
$$;
revoke all on function public.lm_name(uuid) from public;

create or replace function public.lm_who(p_dev uuid) returns text language sql stable security definer set search_path = public as $$
  select case when lm_member() then coalesce(lm_name(auth.uid()), '회원') else '기기 #' || left(replace(coalesce(p_dev::text, '0000'), '-', ''), 4) end
$$;
revoke all on function public.lm_who(uuid) from public;

-- 요청 보낸 IP (Supabase 앞단이 붙여 주는 헤더)
create or replace function public.lm_ip() returns text language plpgsql stable as $$
declare h json; ip text;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  if h is null then return ''; end if;
  ip := coalesce(nullif(h ->> 'cf-connecting-ip', ''), nullif(h ->> 'x-real-ip', ''), nullif(trim(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1)), ''), '');
  return left(ip, 45);
end $$;

-- ---------- 통계 기록 (경기 · 팩 · 강화 · 쿠폰 · 자원 · 교환 · 온라인) — 120일 보관 ----------
create table if not exists public.stat_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  day date not null,
  dev uuid not null,
  uid uuid,
  member boolean not null default false,
  kind text not null,      -- match · fz_match · online · pack · enhance · coupon · gain · trade
  sub text not null default '',   -- 종류 (match: official/auto/scrim/intl · fz_match/online: win/loss/quit · pack: 팩 id · enhance: ok/fail · coupon: 코드 · gain: 출처)
  n int not null default 1,        -- 개수 (팩 여러 개 등)
  v int not null default 0         -- 값 (경기: 걸린 초 · gain: 코인)
);
create index if not exists stat_events_day on public.stat_events (day, kind);
alter table public.stat_events enable row level security;
revoke all on public.stat_events from anon, authenticated;

-- ---------- 활동 로그 (로그 탭) — 최신 100줄만 남는다 ----------
create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  dev uuid, who text, member boolean not null default false, ip text, mode text, kind text, content text
);
alter table public.activity_log enable row level security;
revoke all on public.activity_log from anon, authenticated;
create or replace function public.activity_log_trim() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from activity_log where id < (select min(id) from (select id from activity_log order by id desc limit 100) t);
  return null;
end $$;
drop trigger if exists activity_log_trim on public.activity_log;
create trigger activity_log_trim after insert on public.activity_log for each statement execute function public.activity_log_trim();

-- ---------- 시간대별 플레이 (그래프: 시간대별 · TOP 5) — 120일 보관 ----------
create table if not exists public.play_hour (
  dev uuid not null, day date not null, hour smallint not null,
  uid uuid, member boolean not null default false, sec int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (dev, day, hour)
);
alter table public.play_hour enable row level security;
revoke all on public.play_hour from anon, authenticated;

-- ---------- 코인 (코인 TOP 5) ----------
create table if not exists public.coin_state (
  dev uuid primary key, uid uuid, member boolean not null default false, who text,
  coins bigint not null default 0, earned bigint not null default 0, updated_at timestamptz not null default now()
);
alter table public.coin_state enable row level security;
revoke all on public.coin_state from anon, authenticated;

-- ---------- 밴 ----------
create table if not exists public.ip_bans (
  ip text primary key, reason text not null, at timestamptz not null default now(), by_uid uuid
);
create table if not exists public.ban_history (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(), type text not null check (type in ('ban', 'unban')), ip text not null, reason text not null default '', by_uid uuid
);
alter table public.ip_bans enable row level security;
alter table public.ban_history enable row level security;
revoke all on public.ip_bans from anon, authenticated;
revoke all on public.ban_history from anon, authenticated;

-- ============================================================================
-- 게임 → 서버
-- ============================================================================

-- 한 건 기록. p_kind:
--   in · out(p_v=머문 초)                     접속 · 나감 (로그만)
--   match(sub official/auto/scrim/intl, v=초)  커리어 경기
--   fz_match(sub win/loss, v=초)               판타지 경기 (온라인 제외)
--   online_start · online(sub win/loss/quit)   온라인 대련 시작 · 끝
--   pack(sub 팩 id, n 개수)  enhance(sub ok/fail)  coupon(sub 코드)  gain(sub 출처, v 코인)  trade(sub 받은 것)
--   p_content: 로그에 보일 한 줄 (예: '팩 개봉 · 프리미엄 팩 · 최고 OVR 92'), p_mode: 커리어 · 판타지
create or replace function public.log_event(p_dev uuid, p_kind text, p_sub text default '', p_n int default 1, p_v int default 0, p_mode text default '', p_content text default '')
returns void language plpgsql security definer set search_path = public as $$
declare mem boolean := lm_member(); u uuid := case when lm_member() then auth.uid() end; k text := left(coalesce(p_kind, ''), 16); s text := left(coalesce(p_sub, ''), 40);
begin
  if p_dev is null or k not in ('in', 'out', 'match', 'fz_match', 'online_start', 'online', 'pack', 'enhance', 'coupon', 'gain', 'trade') then return; end if;
  if k not in ('in', 'out', 'online_start') then
    insert into stat_events (day, dev, uid, member, kind, sub, n, v)
    values (lm_today(), p_dev, u, mem, k, s, least(greatest(coalesce(p_n, 1), 1), 100), least(greatest(coalesce(p_v, 0), 0), 100000000));
  end if;
  insert into activity_log (dev, who, member, ip, mode, kind, content)
  values (p_dev, lm_who(p_dev), mem, lm_ip(), left(coalesce(p_mode, ''), 8), k, left(coalesce(nullif(p_content, ''), k), 120));
  if random() < .01 then
    delete from stat_events where day < lm_today() - 120;
    delete from play_hour where day < lm_today() - 120;
  end if;
end $$;
revoke all on function public.log_event(uuid, text, text, int, int, text, text) from public;
grant execute on function public.log_event(uuid, text, text, int, int, text, text) to anon, authenticated;

-- 시간대별 플레이 초 (같은 시간에 다시 보내면 큰 값만)
create or replace function public.log_hour(p_dev uuid, p_day date, p_hour int, p_sec int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_dev is null or p_day is null or p_day < lm_today() - 1 or p_day > lm_today() + 1 or p_hour not between 0 and 23 or p_sec not between 0 and 3600 then return; end if;
  insert into play_hour (dev, day, hour, uid, member, sec) values (p_dev, p_day, p_hour, case when lm_member() then auth.uid() end, lm_member(), p_sec)
  on conflict (dev, day, hour) do update set sec = greatest(play_hour.sec, excluded.sec), uid = coalesce(excluded.uid, play_hour.uid),
    member = play_hour.member or excluded.member, updated_at = now();
end $$;
revoke all on function public.log_hour(uuid, date, int, int) from public;
grant execute on function public.log_hour(uuid, date, int, int) to anon, authenticated;

-- 지금 코인 · 지금까지 번 코인
create or replace function public.log_coins(p_dev uuid, p_coins bigint, p_earned bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_dev is null or p_coins < 0 or p_earned < 0 or p_coins > 1e12 or p_earned > 1e12 then return; end if;
  insert into coin_state (dev, uid, member, who, coins, earned) values (p_dev, case when lm_member() then auth.uid() end, lm_member(), lm_who(p_dev), p_coins, p_earned)
  on conflict (dev) do update set uid = coalesce(excluded.uid, coin_state.uid), member = coin_state.member or excluded.member, who = excluded.who,
    coins = excluded.coins, earned = greatest(coin_state.earned, excluded.earned), updated_at = now();
end $$;
revoke all on function public.log_coins(uuid, bigint, bigint) from public;
grant execute on function public.log_coins(uuid, bigint, bigint) to anon, authenticated;

-- 내 IP가 밴인지 (사유도)
create or replace function public.am_banned() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('banned', true, 'reason', reason) from ip_bans where ip = lm_ip() and lm_ip() <> ''), '{"banned": false}'::jsonb)
$$;
grant execute on function public.am_banned() to anon, authenticated;

-- ============================================================================
-- 관리자 화면
-- ============================================================================

-- 통계 · 그래프 · 코인/쿠폰 탭 전부. p_days: 1~90 = 최근 며칠, 0 = 전체
create or replace function public.admin_dashboard(p_days int default 1)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d0 date := case when coalesce(p_days, 0) <= 0 then date '1900-01-01' else lm_today() - (p_days - 1) end; out jsonb;
begin
  perform need_admin();
  with
  ps as (select * from play_stats where day >= d0),
  mm as (select ps.dev, ps.member, e.k as mode, sum(e.v::numeric) as sec from ps, jsonb_each_text(ps.m) e(k, v) where e.k in ('career', 'fantasy') group by 1, 2, 3),
  per as (select mode, dev, bool_or(member) as member, sum(sec) as sec from mm group by 1, 2),
  dev_all as (select dev, bool_or(member) as member, sum(sec) as sec from per group by 1),
  se as (select * from stat_events where day >= d0),
  ph as (select * from play_hour where day >= d0)
  select jsonb_build_object(
    'at', now(), 'days', p_days, 'from', case when d0 = date '1900-01-01' then null else d0 end,
    -- 지금 접속: 최근 6분 안에 기록을 보낸 기기
    'online', jsonb_build_object(
      'all', (select count(distinct dev) from play_stats where updated_at > now() - interval '6 minutes'),
      'member', (select count(distinct dev) from play_stats where updated_at > now() - interval '6 minutes' and member)),
    -- 전체 / 모드별: 기기 수 · 초
    'total', (select jsonb_build_object('memberDev', count(*) filter (where member), 'guestDev', count(*) filter (where not member),
      'memberSec', coalesce(sum(sec) filter (where member), 0), 'guestSec', coalesce(sum(sec) filter (where not member), 0)) from dev_all),
    'modes', coalesce((select jsonb_object_agg(mode, x) from (select mode, jsonb_build_object(
      'memberDev', count(*) filter (where member), 'guestDev', count(*) filter (where not member),
      'memberSec', coalesce(sum(sec) filter (where member), 0), 'guestSec', coalesce(sum(sec) filter (where not member), 0)) x from per group by mode) t), '{}'::jsonb),
    -- 화면(라우트)별 초: {route: {member, guest}} — 커리어/판타지 구분은 화면 쪽에서 메뉴로
    'routes', coalesce((select jsonb_object_agg(k, jsonb_build_object('member', coalesce(ms, 0), 'guest', coalesce(gs, 0))) from (
      select e.k, sum(e.v::numeric) filter (where ps.member) as ms, sum(e.v::numeric) filter (where not ps.member) as gs
      from ps, jsonb_each_text(ps.r) e(k, v) group by e.k) t), '{}'::jsonb),
    -- 경기 · 판타지 경기 · 온라인 대련: {kind: {sub: {n, memberDev, guestDev, memberSec, guestSec}}}
    'games', coalesce((select jsonb_object_agg(kind, x) from (select kind, jsonb_object_agg(sub, y) x from (
      select kind, sub, jsonb_build_object('n', sum(n), 'memberDev', count(distinct dev) filter (where member), 'guestDev', count(distinct dev) filter (where not member),
        'memberSec', coalesce(sum(v) filter (where member), 0), 'guestSec', coalesce(sum(v) filter (where not member), 0)) y
      from se where kind in ('match', 'fz_match', 'online') group by kind, sub) a group by kind) b), '{}'::jsonb),
    -- 팩 개봉 · 강화: {sub: {n, memberDev, guestDev}}
    'packs', coalesce((select jsonb_object_agg(sub, jsonb_build_object('n', n, 'memberDev', md, 'guestDev', gd)) from (
      select sub, sum(n) n, count(distinct dev) filter (where member) md, count(distinct dev) filter (where not member) gd from se where kind = 'pack' group by sub) t), '{}'::jsonb),
    'enhance', coalesce((select jsonb_object_agg(sub, jsonb_build_object('n', n, 'memberDev', md, 'guestDev', gd)) from (
      select sub, sum(n) n, count(distinct dev) filter (where member) md, count(distinct dev) filter (where not member) gd from se where kind = 'enhance' group by sub) t), '{}'::jsonb),
    'trades', (select count(*) from se where kind = 'trade'),
    -- 쿠폰 사용 횟수: {코드: 횟수}
    'coupons', coalesce((select jsonb_object_agg(sub, c) from (select upper(sub) sub, count(*) c from se where kind = 'coupon' group by 1) t), '{}'::jsonb),
    -- 시간대별 (0~23시): [{hour, memberSec, guestSec, memberDev, guestDev}]
    'hours', (select jsonb_agg(jsonb_build_object('hour', h, 'memberSec', coalesce(ms, 0), 'guestSec', coalesce(gs, 0), 'memberDev', coalesce(md, 0), 'guestDev', coalesce(gd, 0)) order by h)
      from generate_series(0, 23) h left join (select hour, sum(sec) filter (where member) ms, sum(sec) filter (where not member) gs,
        count(distinct dev) filter (where member) md, count(distinct dev) filter (where not member) gd from ph group by hour) t on t.hour = h),
    -- 날짜별 접속 (선그래프): [{day, dev, memberDev, guestDev, sec}]
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'dev', n, 'memberDev', md, 'guestDev', gd, 'sec', sec) order by day) from (
      select day, count(distinct dev) n, count(distinct dev) filter (where member) md, count(distinct dev) filter (where not member) gd,
        coalesce(sum((select sum(v::numeric) from jsonb_each_text(m) e(k, v) where k in ('career', 'fantasy'))), 0) sec
      from ps group by day) t), '[]'::jsonb),
    -- 사용 TOP 5 (회원은 이름, 비회원은 기기 #)
    'top', coalesce((select jsonb_agg(jsonb_build_object('who', who, 'member', member, 'sec', sec) order by sec desc) from (
      select case when u is not null then coalesce(lm_name(u), '회원') else '기기 #' || left(replace(d, '-', ''), 4) end who, u is not null member, sec from (
        select max(uid::text)::uuid u, min(dev::text) d, sum(sec) sec from ph group by coalesce(uid::text, dev::text) order by 3 desc limit 5) z) t), '[]'::jsonb),
    -- 코인
    'coins', jsonb_build_object(
      'given', (select coalesce(sum(v), 0) from se where kind = 'gain'),
      'event', (select coalesce(sum(v), 0) from se where kind = 'gain' and (sub like 'event%' or sub like 'coupon%' or sub = 'daily')),
      'bySource', coalesce((select jsonb_object_agg(sub, c) from (select sub, sum(v) c from se where kind = 'gain' group by sub) t), '{}'::jsonb),
      'topEarned', coalesce((select jsonb_agg(jsonb_build_object('who', who, 'member', member, 'coins', c) order by c desc) from (
        select case when u is not null then coalesce(lm_name(u), '회원') else '기기 #' || left(replace(d, '-', ''), 4) end who, u is not null member, c from (
          select max(uid::text)::uuid u, min(dev::text) d, sum(v) c from se where kind = 'gain' group by coalesce(uid::text, dev::text) order by 3 desc limit 5) z) t), '[]'::jsonb),
      'topHeld', coalesce((select jsonb_agg(jsonb_build_object('who', coalesce(case when uid is not null then lm_name(uid) end, who), 'member', member, 'coins', coins) order by coins desc) from (
        select * from coin_state order by coins desc limit 5) t), '[]'::jsonb))
  ) into out;
  return out;
end $$;
revoke all on function public.admin_dashboard(int) from public;
grant execute on function public.admin_dashboard(int) to authenticated;

-- 예전 이름 (베타 화면이 부르던 것) — 관리자만
create or replace function public.admin_log(p_days int default 0) returns jsonb
language sql stable security definer set search_path = public as $$ select admin_dashboard(p_days) $$;
revoke all on function public.admin_log(int) from public, anon;
grant execute on function public.admin_log(int) to authenticated;

-- 로그 탭: 최신 100줄
create or replace function public.admin_logs() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform need_admin();
  return coalesce((select jsonb_agg(jsonb_build_object('at', at, 'who', who, 'member', member, 'ip', ip, 'mode', mode, 'kind', kind, 'content', content) order by id desc)
    from (select * from activity_log order by id desc limit 100) t), '[]'::jsonb);
end $$;
revoke all on function public.admin_logs() from public;
grant execute on function public.admin_logs() to authenticated;

-- 관리 탭: 밴 목록 + 내역
create or replace function public.admin_bans() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform need_admin();
  return jsonb_build_object(
    'list', coalesce((select jsonb_agg(jsonb_build_object('ip', ip, 'reason', reason, 'at', at) order by at desc) from ip_bans), '[]'::jsonb),
    'hist', coalesce((select jsonb_agg(jsonb_build_object('type', type, 'ip', ip, 'reason', reason, 'at', at) order by id desc) from (select * from ban_history order by id desc limit 500) t), '[]'::jsonb));
end $$;
revoke all on function public.admin_bans() from public;
grant execute on function public.admin_bans() to authenticated;

create or replace function public.admin_ban(p_ip text, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_ip text := trim(coalesce(p_ip, '')); r text := left(trim(coalesce(p_reason, '')), 200);
begin
  perform need_admin();
  if v_ip !~ '^([0-9]{1,3}\.){3}[0-9]{1,3}$' and v_ip !~* '^[0-9a-f:]{2,45}$' then return '{"ok": false, "msg": "IP 형식이 올바르지 않아요"}'; end if;
  if r = '' then return '{"ok": false, "msg": "사유를 입력해야 밴할 수 있어요"}'; end if;
  if exists (select 1 from ip_bans where ip_bans.ip = v_ip) then return '{"ok": false, "msg": "이미 밴된 IP예요"}'; end if;
  insert into ip_bans (ip, reason, by_uid) values (v_ip, r, auth.uid());
  insert into ban_history (type, ip, reason, by_uid) values ('ban', v_ip, r, auth.uid());
  return '{"ok": true}';
end $$;
revoke all on function public.admin_ban(text, text) from public;
grant execute on function public.admin_ban(text, text) to authenticated;

create or replace function public.admin_unban(p_ip text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_ip text := trim(coalesce(p_ip, ''));
begin
  perform need_admin();
  if not exists (select 1 from ip_bans where ip_bans.ip = v_ip) then return '{"ok": false, "msg": "밴된 IP가 아니에요"}'; end if;
  delete from ip_bans where ip_bans.ip = v_ip;
  insert into ban_history (type, ip, by_uid) values ('unban', v_ip, auth.uid());
  return '{"ok": true}';
end $$;
revoke all on function public.admin_unban(text) from public;
grant execute on function public.admin_unban(text) to authenticated;

-- ============================================================================
-- 관리자 등록: 미미미누 · 2Piece (디스코드 표시 이름 또는 아이디, 대소문자 무시). 사람을 더하려면 array[...]에 이름 추가
--   그 계정으로 게임에 한 번 이상 디스코드 로그인한 뒤여야 찾을 수 있다
--   등록 확인: select a.user_id, u.raw_user_meta_data ->> 'full_name' from admins a join auth.users u on u.id = a.user_id;
-- ============================================================================
insert into public.admins (user_id, note)
select id, '디스코드 관리자' from auth.users
where exists (select 1 from unnest(array['미미미누', '2Piece']) as n(name)
  where lower(n.name) in (lower(raw_user_meta_data #>> '{custom_claims,global_name}'), lower(raw_user_meta_data ->> 'full_name'),
    lower(raw_user_meta_data ->> 'name'), lower(raw_user_meta_data ->> 'user_name'), lower(raw_user_meta_data ->> 'preferred_username')))
on conflict (user_id) do nothing;
