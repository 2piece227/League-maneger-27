-- LM 27 랭킹 (판타지 구단 가치 · 판타지 대련 · 커리어 감독 점수)
--   · 계정: 익명 로그인(Authentication → Allow anonymous sign-ins) 또는 디스코드. 둘 다 authenticated 역할
--   · 브라우저는 테이블에 직접 쓰지 못한다. 쓰기는 submit_score() 함수로만 (자기 줄 하나 · 범위 검사 · 20초에 한 번)
--   · 점수는 브라우저 저장에서 계산해 올리므로 조작을 완전히 막을 수는 없다 (팬 게임 · 범위 검사와 관리자 삭제로 대응)
-- 적용: Supabase 대시보드 → SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다)

create table if not exists public.rankings (
  user_id uuid not null references auth.users (id) on delete cascade,
  board text not null check (board in ('fz_value', 'fz_duel', 'career')),
  name text not null check (char_length(name) between 1 and 16),
  team text not null default '' check (char_length(team) <= 40),
  score bigint not null check (score between 0 and 100000000000),
  detail jsonb not null default '{}'::jsonb check (pg_column_size(detail) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (user_id, board)
);
create index if not exists rankings_board_score on public.rankings (board, score desc, updated_at);

alter table public.rankings enable row level security;
drop policy if exists "rankings: everyone reads" on public.rankings;
create policy "rankings: everyone reads" on public.rankings for select using (true);
revoke insert, update, delete on public.rankings from anon, authenticated;
grant select on public.rankings to anon, authenticated;

-- 내 기록 올리기 (없으면 만들고 있으면 바꾼다)
create or replace function public.submit_score(p_board text, p_name text, p_team text, p_score bigint, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); last timestamptz;
begin
  if uid is null then raise exception '로그인이 필요합니다'; end if;
  if p_board not in ('fz_value', 'fz_duel', 'career') then raise exception '잘못된 랭킹'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) < 1 or char_length(p_name) > 16 then raise exception '이름은 1~16자'; end if;
  if p_score < 0 or p_score > 100000000000 then raise exception '잘못된 점수'; end if;
  select updated_at into last from rankings where user_id = uid and board = p_board;
  if last is not null and last > now() - interval '20 seconds' then return; end if;
  insert into rankings (user_id, board, name, team, score, detail, updated_at)
  values (uid, p_board, p_name, left(coalesce(p_team, ''), 40), p_score, coalesce(p_detail, '{}'::jsonb), now())
  on conflict (user_id, board) do update set name = excluded.name, team = excluded.team, score = excluded.score, detail = excluded.detail, updated_at = now();
end $$;

-- 이름 바꾸기 (내 모든 랭킹 줄)
create or replace function public.rename_ranker(p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) < 1 or char_length(p_name) > 16 then raise exception '이름은 1~16자'; end if;
  update rankings set name = p_name where user_id = auth.uid();
end $$;

-- 랭킹에서 빠지기
create or replace function public.leave_ranking()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  delete from rankings where user_id = auth.uid();
end $$;

revoke all on function public.submit_score(text, text, text, bigint, jsonb), public.rename_ranker(text), public.leave_ranking() from public, anon;
grant execute on function public.submit_score(text, text, text, bigint, jsonb), public.rename_ranker(text), public.leave_ranking() to authenticated;
