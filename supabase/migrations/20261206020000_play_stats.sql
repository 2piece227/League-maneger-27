-- 익명 플레이 통계: 사람들이 어느 모드 · 화면을 얼마나 하는지 (운영자용)
--   게임(js/playstats.js)이 기기마다 무작위 번호 하나와 "오늘 모드별 · 화면별 플레이 초"를 5분마다 · 창을 닫을 때 보낸다
--   이름 · 계정 · 세이브 · IP는 저장하지 않는다. 같은 날 다시 보내면 더 큰 값만 남는다 (두 번 세지 않음)
--   보는 법: SQL Editor에서  select * from play_daily;  /  select * from play_modes;  /  select * from play_screens;  (docs/supabase.md)
-- 적용: SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다)

create table if not exists public.play_stats (
  dev uuid not null,
  day date not null,
  m jsonb not null default '{}'::jsonb,     -- 모드별 초 {career, fantasy, online, menu}
  r jsonb not null default '{}'::jsonb,     -- 화면(라우트)별 초
  mobile boolean not null default false,
  ver text not null default '',
  updated_at timestamptz not null default now(),
  primary key (dev, day)
);
create index if not exists play_stats_day on public.play_stats (day);
alter table public.play_stats enable row level security;    -- 정책 없음 = 브라우저에서 직접 읽기 · 쓰기 불가 (log_play로만 쓴다)
revoke all on public.play_stats from anon, authenticated;

-- 두 jsonb {키: 초}를 키마다 큰 값으로 합친다
create or replace function public.play_merge(a jsonb, b jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from (
    select k, max(v) as v from (
      select key as k, value::numeric::int as v from jsonb_each_text(coalesce(a, '{}'::jsonb))
      union all
      select key, value::numeric::int from jsonb_each_text(coalesce(b, '{}'::jsonb))
    ) x group by k
  ) y
$$;

create or replace function public.log_play(p_dev uuid, p_day date, p_m jsonb, p_r jsonb, p_mobile boolean, p_ver text)
returns void language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Seoul')::date; mm jsonb := '{}'::jsonb; rr jsonb := '{}'::jsonb; k text; v jsonb; n int := 0;
begin
  if p_dev is null or p_day is null or p_day < today - 1 or p_day > today + 1 then return; end if;
  if jsonb_typeof(p_m) <> 'object' then return; end if;
  for k, v in select * from jsonb_each(p_m) loop
    if k in ('career', 'fantasy', 'online', 'menu') and jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric between 0 and 86400 then
      mm := mm || jsonb_build_object(k, (v #>> '{}')::numeric::int);
    end if;
  end loop;
  if mm = '{}'::jsonb or (select sum(value::numeric) from jsonb_each_text(mm)) > 86400 then return; end if;
  if jsonb_typeof(p_r) = 'object' then
    for k, v in select * from jsonb_each(p_r) loop
      exit when n >= 80;
      if k ~ '^[a-zA-Z0-9-]{1,40}$' and jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric between 0 and 86400 then
        rr := rr || jsonb_build_object(k, (v #>> '{}')::numeric::int); n := n + 1;
      end if;
    end loop;
  end if;
  insert into play_stats (dev, day, m, r, mobile, ver, updated_at)
  values (p_dev, p_day, mm, rr, coalesce(p_mobile, false), left(coalesce(p_ver, ''), 16), now())
  on conflict (dev, day) do update set m = play_merge(play_stats.m, excluded.m), r = play_merge(play_stats.r, excluded.r),
    mobile = excluded.mobile, ver = excluded.ver, updated_at = now();
end $$;
revoke all on function public.log_play(uuid, date, jsonb, jsonb, boolean, text) from public;
grant execute on function public.log_play(uuid, date, jsonb, jsonb, boolean, text) to anon, authenticated;

-- ---------- 운영자가 보는 표 (SQL Editor 전용 — 브라우저 API로는 못 읽는다) ----------
-- 날짜별: 플레이한 기기 수 · 모드별 시간(시간 단위) · 모바일 비율 · 1인당 평균 분
create or replace view public.play_daily as
select day,
  count(*) as players,
  round(sum(coalesce((m->>'career')::int, 0)) / 3600.0, 1) as career_h,
  round(sum(coalesce((m->>'fantasy')::int, 0)) / 3600.0, 1) as fantasy_h,
  round(sum(coalesce((m->>'online')::int, 0)) / 3600.0, 1) as online_h,
  round(sum(coalesce((m->>'menu')::int, 0)) / 3600.0, 1) as menu_h,
  round(100.0 * count(*) filter (where mobile) / count(*)) as mobile_pct,
  round(avg((select sum(value::numeric) from jsonb_each_text(m))) / 60) as avg_min
from public.play_stats group by day order by day desc;

-- 최근 30일 모드별: 해 본 기기 수 · 총 시간 · 시간 비율
create or replace view public.play_modes as
with x as (select dev, key as mode, value::numeric as sec from public.play_stats, jsonb_each_text(m) where day > (now() at time zone 'Asia/Seoul')::date - 30)
select mode, count(distinct dev) as players, round(sum(sec) / 3600.0, 1) as hours,
  round(100 * sum(sec) / nullif(sum(sum(sec)) over (), 0)) as pct
from x group by mode order by hours desc;

-- 최근 30일 화면별: 총 시간 · 본 기기 수 (많이 쓰는 화면 순)
create or replace view public.play_screens as
with x as (select dev, key as screen, value::numeric as sec from public.play_stats, jsonb_each_text(r) where day > (now() at time zone 'Asia/Seoul')::date - 30)
select screen, count(distinct dev) as players, round(sum(sec) / 3600.0, 1) as hours
from x group by screen order by hours desc;

revoke all on public.play_daily, public.play_modes, public.play_screens from anon, authenticated;
