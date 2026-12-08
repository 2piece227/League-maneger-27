-- 플레이 통계에 '로그인함' 표시 (로그인 · 비로그인을 나눠 보기 위해)
--   게임(js/playstats.js)이 로그인한 채면 로그인 토큰을 같이 보낸다. 서버는 계정 id는 저장하지 않고 '로그인했나'(member)만 남긴다
--   같은 기기 · 같은 날 한 번이라도 로그인한 채로 보냈으면 member = true
--   이 SQL 전에 쌓인 기록은 모두 member = false (구분할 수 없음)
--   보는 법: supabase/queries/stats-split.sql
-- 적용: SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다). 20261206020000_play_stats.sql 다음에

alter table public.play_stats add column if not exists member boolean not null default false;

create or replace function public.log_play(p_dev uuid, p_day date, p_m jsonb, p_r jsonb, p_mobile boolean, p_ver text)
returns void language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Seoul')::date; mm jsonb := '{}'::jsonb; rr jsonb := '{}'::jsonb; k text; v jsonb; n int := 0;
  mem boolean := auth.uid() is not null and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);   -- 로그인(디스코드 · 구글)한 채로 보냈나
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
  insert into play_stats (dev, day, m, r, mobile, ver, member, updated_at)
  values (p_dev, p_day, mm, rr, coalesce(p_mobile, false), left(coalesce(p_ver, ''), 16), mem, now())
  on conflict (dev, day) do update set m = play_merge(play_stats.m, excluded.m), r = play_merge(play_stats.r, excluded.r),
    mobile = excluded.mobile, ver = excluded.ver, member = play_stats.member or excluded.member, updated_at = now();
end $$;
revoke all on function public.log_play(uuid, date, jsonb, jsonb, boolean, text) from public;
grant execute on function public.log_play(uuid, date, jsonb, jsonb, boolean, text) to anon, authenticated;
