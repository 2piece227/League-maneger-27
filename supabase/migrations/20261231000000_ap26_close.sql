-- AP26 투표 마감: 2026-12-23 0시(한국 시간). 화면 마감(라이브 js/ap26vote.js END)과 같은 시각 — 서버 적용 2026-12-22
create or replace function public.ap26_open() returns boolean language sql stable as $$
  select now() < timestamptz '2026-12-23 00:00:00+09'
$$;
