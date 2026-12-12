-- 관리자 로그 (베타): 게임 상단바 '관리자 로그' 화면이 읽는 집계
--   모드(커리어 · 판타지)별로 로그인 / 비로그인 기기 수와 총 플레이 시간(초), 그리고 지금 접속 중인 기기 수
--   지금 접속 중 = 최근 6분 안에 통계를 보낸 기기 (게임이 5분마다 보낸다)
--   기기 번호 · 개별 기록은 돌려주지 않고 합계만 돌려준다. 누구나 부를 수 있다 (요청: 그냥 볼 수 있게)
-- 적용: Supabase SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다). 20261208000000_play_member.sql 다음에
create or replace function public.admin_log(p_days int default 0)
returns jsonb language sql stable security definer set search_path = public as $$
  with r as (
    select * from play_stats
    where p_days <= 0 or day >= (now() at time zone 'Asia/Seoul')::date - (p_days - 1)
  ), mm as (
    select r.dev, r.member, k as mode, sum(v::numeric) as sec
    from r, jsonb_each_text(r.m) as e(k, v)
    where k in ('career', 'fantasy') group by r.dev, r.member, k
  ), per as (   -- 같은 기기가 어느 날이라도 로그인했으면 로그인 기기로
    select mode, dev, bool_or(member) as member, sum(sec) as sec from mm group by mode, dev
  )
  select jsonb_build_object(
    'modes', coalesce((select jsonb_object_agg(mode, x) from (
      select mode, jsonb_build_object(
        'memberDev', count(*) filter (where member), 'guestDev', count(*) filter (where not member),
        'memberSec', coalesce(sum(sec) filter (where member), 0), 'guestSec', coalesce(sum(sec) filter (where not member), 0)) as x
      from per group by mode) y), '{}'::jsonb),
    'online', (select count(distinct dev) from play_stats where updated_at > now() - interval '6 minutes'),
    'onlineMember', (select count(distinct dev) from play_stats where updated_at > now() - interval '6 minutes' and member),
    'at', now())
$$;
revoke all on function public.admin_log(int) from public;
grant execute on function public.admin_log(int) to anon, authenticated;

-- 활동 로그: 최신 100줄만 유지 (새 기록이 들어오면 오래된 줄 삭제)
create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  who text, logged boolean, ip text, mode text, content text
);
alter table public.activity_log enable row level security;
create or replace function public.activity_log_trim() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.activity_log
   where id not in (select id from public.activity_log order by id desc limit 100);
  return null;
end $$;
drop trigger if exists activity_log_trim on public.activity_log;
create trigger activity_log_trim after insert on public.activity_log
  for each statement execute function public.activity_log_trim();
