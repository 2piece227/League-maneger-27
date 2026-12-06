-- AP26 집계: 예전 익명 투표도 센다
--   로그인 SQL(20261206010000_login.sql) 이후로는 로그인 계정만 투표할 수 있으므로, 남아 있는 익명 투표는 모두 그 전 것이다 (더 늘지 않는다)
--   같은 브라우저에서 로그인해 계정이 연결된 투표는 한 표로 센다 (user_id가 같다)
-- 적용: SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다)
create or replace function public.ap26_tally()
returns table (role text, player text, votes bigint) language sql security definer set search_path = public as $$
  select k as role, p as player, count(*) as votes
  from ap26_votes v,
       jsonb_each(v.picks) as e(k, vv), jsonb_array_elements_text(vv) as p
  group by k, p order by k, votes desc
$$;
revoke all on function public.ap26_tally() from public, anon, authenticated;
