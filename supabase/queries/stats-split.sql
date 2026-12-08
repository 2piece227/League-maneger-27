-- LM 27 운영자 조회: 로그인 · 익명(비로그인) 나눠 보기
-- 쓰는 법: Supabase 대시보드 → SQL Editor에 보고 싶은 블록 하나만 붙여 실행 (Run)
--   (여러 개를 한꺼번에 실행하면 마지막 결과만 보입니다)
-- 플레이 통계(④~⑥)는 먼저 supabase/migrations/20261208000000_play_member.sql 을 한 번 실행해야 돌아갑니다 (안 하면 column "member" does not exist 오류). 로그인 구분은 그 뒤부터 쌓입니다


-- ① AP26 투표 수: 로그인 / 익명(로그인 도입 전 투표)
select case when coalesce(u.is_anonymous, false) then '익명' else '로그인 · ' || coalesce(u.raw_app_meta_data ->> 'provider', '?') end as "구분",
       count(*) as "투표 수"
from public.ap26_votes v join auth.users u on u.id = v.user_id
group by 1 order by 2 desc;


-- ② AP26 득표: 선수마다 전체 · 로그인 · 익명 나눠서
select k as "포지션", p as "선수",
       count(*) as "전체",
       count(*) filter (where not coalesce(u.is_anonymous, false)) as "로그인",
       count(*) filter (where coalesce(u.is_anonymous, false)) as "익명"
from public.ap26_votes v join auth.users u on u.id = v.user_id,
     jsonb_each(v.picks) as e(k, vv), jsonb_array_elements_text(vv) as p
group by k, p
order by k, "전체" desc;


-- ③ 계정 수: 로그인(디스코드 · 구글) / 익명 계정
select case when coalesce(is_anonymous, false) then '익명' else coalesce(raw_app_meta_data ->> 'provider', '?') end as "구분",
       count(*) as "계정 수",
       count(*) filter (where last_sign_in_at > now() - interval '7 days') as "최근 7일 접속"
from auth.users
group by 1 order by 2 desc;


-- ④ 플레이 통계 일별: 로그인 / 비로그인 기기 수와 플레이 시간
with t as (
  select day, member, (select coalesce(sum(value::numeric), 0) from jsonb_each_text(m)) as sec
  from public.play_stats
)
select day as "날짜",
       count(*) filter (where member) as "로그인 기기",
       count(*) filter (where not member) as "비로그인 기기",
       round(coalesce(sum(sec) filter (where member), 0) / 3600.0, 1) as "로그인 시간(h)",
       round(coalesce(sum(sec) filter (where not member), 0) / 3600.0, 1) as "비로그인 시간(h)",
       round(avg(sec) filter (where member) / 60) as "로그인 평균(분)",
       round(avg(sec) filter (where not member) / 60) as "비로그인 평균(분)"
from t group by day order by day desc;


-- ⑤ 플레이 통계 모드별 (최근 30일): 커리어 · 판타지 · 온라인 · 메뉴를 로그인 / 비로그인으로
with x as (
  select dev, member, key as mode, value::numeric as sec
  from public.play_stats, jsonb_each_text(m)
  where day > (now() at time zone 'Asia/Seoul')::date - 30
)
select mode as "모드",
       count(distinct dev) filter (where member) as "로그인 기기",
       count(distinct dev) filter (where not member) as "비로그인 기기",
       round(coalesce(sum(sec) filter (where member), 0) / 3600.0, 1) as "로그인 시간(h)",
       round(coalesce(sum(sec) filter (where not member), 0) / 3600.0, 1) as "비로그인 시간(h)"
from x group by mode order by sum(sec) desc;


-- ⑥ 플레이 통계 화면별 (최근 30일 · 상위 40개)
with x as (
  select dev, member, key as screen, value::numeric as sec
  from public.play_stats, jsonb_each_text(r)
  where day > (now() at time zone 'Asia/Seoul')::date - 30
)
select screen as "화면",
       count(distinct dev) filter (where member) as "로그인 기기",
       count(distinct dev) filter (where not member) as "비로그인 기기",
       round(coalesce(sum(sec) filter (where member), 0) / 3600.0, 1) as "로그인 시간(h)",
       round(coalesce(sum(sec) filter (where not member), 0) / 3600.0, 1) as "비로그인 시간(h)"
from x group by screen order by sum(sec) desc limit 40;
