-- AP26 (ALL-PRO 26) 선수 투표 — 라인별 1~3명. 결과 상위 3명씩 15명이 AP26 카드가 된다
--   · 계정: 랭킹과 같은 익명 계정 (계정 하나에 한 표, 마감 전까지 바꿀 수 있음)
--   · 투표한 계정은 AP26 출시 때 판타지에서 AP26 카드 1장을 무작위로 받는다 (게임이 내 투표 줄을 확인)
--   · 집계는 공개하지 않는다: 관리자가 SQL Editor에서  select * from public.ap26_tally();
--   · 마감: 아래 ap26_open()의 날짜를 바꿔 다시 실행
-- 적용: Supabase 대시보드 → SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다)

create table if not exists public.ap26_votes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  picks jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ap26_votes enable row level security;
drop policy if exists "ap26: read own vote" on public.ap26_votes;
create policy "ap26: read own vote" on public.ap26_votes for select using (auth.uid() = user_id);
revoke insert, update, delete on public.ap26_votes from anon, authenticated;
grant select on public.ap26_votes to authenticated;

-- 투표 기간 (한국 시간 2026-12-31 23:59까지)
create or replace function public.ap26_open() returns boolean language sql stable as $$
  select now() < timestamptz '2027-01-01 00:00:00+09'
$$;

create or replace function public.cast_ap26_vote(p_picks jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r text; arr jsonb; n int; clean jsonb := '{}'::jsonb;
begin
  if uid is null then raise exception '로그인이 필요합니다'; end if;
  if not ap26_open() then raise exception '투표가 마감되었습니다'; end if;
  if jsonb_typeof(p_picks) <> 'object' then raise exception '잘못된 투표'; end if;
  foreach r in array array['TOP', 'JGL', 'MID', 'BOT', 'SUP'] loop
    arr := p_picks -> r;
    if arr is null or jsonb_typeof(arr) <> 'array' then raise exception '% 선수를 골라 주세요', r; end if;
    n := jsonb_array_length(arr);
    if n < 1 or n > 3 then raise exception '%는 1~3명', r; end if;
    if (select count(distinct v) from jsonb_array_elements_text(arr) v) <> n then raise exception '같은 선수를 두 번 골랐습니다'; end if;
    if exists (select 1 from jsonb_array_elements(arr) v where jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') not between 1 and 60) then raise exception '잘못된 선수'; end if;
    clean := clean || jsonb_build_object(r, arr);
  end loop;
  insert into ap26_votes (user_id, picks) values (uid, clean)
  on conflict (user_id) do update set picks = excluded.picks, updated_at = now();
end $$;

-- 집계 (관리자 전용 — 브라우저에서는 못 부른다)
create or replace function public.ap26_tally()
returns table (role text, player text, votes bigint) language sql security definer set search_path = public as $$
  select k as role, p as player, count(*) as votes
  from ap26_votes, jsonb_each(picks) as e(k, v), jsonb_array_elements_text(v) as p
  group by k, p order by k, votes desc
$$;

revoke all on function public.cast_ap26_vote(jsonb), public.ap26_tally() from public, anon, authenticated;
grant execute on function public.cast_ap26_vote(jsonb) to authenticated;
grant execute on function public.ap26_open() to anon, authenticated;
