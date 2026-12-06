-- 로그인 계정(디스코드 · 구글)만 투표 · 랭킹 · AP26 보상 — 브라우저 익명 계정으로 여러 번 투표하거나 보상을 여러 번 받는 것을 막는다
--   · 익명 계정의 예전 투표는 지우지 않는다. 집계(ap26_tally)에만 빠지고, 같은 브라우저에서 로그인하면(계정 연결) 그 투표가 그대로 확정된다
--   · 익명 계정의 랭킹 기록은 지운다 (로그인하면 다시 자동으로 올라간다)
--   · AP26 카드 보상: 계정 하나에 한 번 (ap26_claims). 출시 전까지 ap26_released() = false
-- 적용: Supabase 대시보드 → SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다). 디스코드 · 구글 로그인 설정을 마친 뒤에 실행할 것 (docs/supabase.md)

-- 로그인한 진짜 계정인가 (익명 계정 제외)
create or replace function public.is_member() returns boolean language sql stable as $$
  select auth.uid() is not null and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
$$;
grant execute on function public.is_member() to anon, authenticated;

-- ---------- AP26 투표 ----------
create or replace function public.cast_ap26_vote(p_picks jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r text; arr jsonb; n int; clean jsonb := '{}'::jsonb;
begin
  if not is_member() then raise exception '디스코드 또는 구글로 로그인해야 투표할 수 있습니다'; end if;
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

-- 집계: 로그인 계정의 투표만 (관리자 전용)
create or replace function public.ap26_tally()
returns table (role text, player text, votes bigint) language sql security definer set search_path = public as $$
  select k as role, p as player, count(*) as votes
  from ap26_votes v join auth.users u on u.id = v.user_id and not coalesce(u.is_anonymous, false),
       jsonb_each(v.picks) as e(k, vv), jsonb_array_elements_text(vv) as p
  group by k, p order by k, votes desc
$$;
-- 참고용: 로그인 · 익명 투표 수 (관리자 전용)
create or replace function public.ap26_count()
returns table (members bigint, anonymous bigint) language sql security definer set search_path = public as $$
  select count(*) filter (where not coalesce(u.is_anonymous, false)), count(*) filter (where coalesce(u.is_anonymous, false))
  from ap26_votes v join auth.users u on u.id = v.user_id
$$;

-- ---------- AP26 카드 보상 (계정당 한 번) ----------
create table if not exists public.ap26_claims (
  user_id uuid primary key references auth.users (id) on delete cascade,
  card text not null check (char_length(card) between 1 and 60),
  claimed_at timestamptz not null default now()
);
alter table public.ap26_claims enable row level security;
drop policy if exists "ap26 claims: read own" on public.ap26_claims;
create policy "ap26 claims: read own" on public.ap26_claims for select using (auth.uid() = user_id);
revoke insert, update, delete on public.ap26_claims from anon, authenticated;
grant select on public.ap26_claims to authenticated;

-- AP26 카드가 판타지에 나왔는가 (출시할 때 true로 바꿔 다시 실행)
create or replace function public.ap26_released() returns boolean language sql stable as $$ select false $$;

-- 받기: 투표한 로그인 계정만, 한 번만. 처음이면 true, 이미 받았으면 false
create or replace function public.claim_ap26(p_card text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not is_member() then raise exception '로그인이 필요합니다'; end if;
  if not ap26_released() then raise exception 'AP26 카드가 아직 나오지 않았습니다'; end if;
  if not exists (select 1 from ap26_votes where user_id = auth.uid()) then raise exception 'AP26 투표에 참여한 계정만 받을 수 있습니다'; end if;
  insert into ap26_claims (user_id, card) values (auth.uid(), left(coalesce(p_card, '?'), 60)) on conflict (user_id) do nothing;
  return found;
end $$;

revoke all on function public.cast_ap26_vote(jsonb), public.ap26_tally(), public.ap26_count(), public.claim_ap26(text) from public, anon, authenticated;
grant execute on function public.cast_ap26_vote(jsonb), public.claim_ap26(text) to authenticated;
grant execute on function public.ap26_released() to anon, authenticated;

-- ---------- 랭킹: 로그인 계정만 ----------
create or replace function public.submit_score(p_board text, p_name text, p_team text, p_score bigint, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); last timestamptz;
begin
  if not is_member() then raise exception '디스코드 또는 구글로 로그인해야 랭킹에 오릅니다'; end if;
  if p_board not in ('fz_value', 'fz_duel', 'career') then raise exception '잘못된 랭킹'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) < 1 then p_name := '감독'; end if;
  p_name := left(p_name, 16);
  if p_score < 0 or p_score > 100000000000 then raise exception '잘못된 점수'; end if;
  select updated_at into last from rankings where user_id = uid and board = p_board;
  if last is not null and last > now() - interval '20 seconds' then return; end if;
  insert into rankings (user_id, board, name, team, score, detail, updated_at)
  values (uid, p_board, p_name, left(coalesce(p_team, ''), 40), p_score, coalesce(p_detail, '{}'::jsonb), now())
  on conflict (user_id, board) do update set name = excluded.name, team = excluded.team, score = excluded.score, detail = excluded.detail, updated_at = now();
end $$;
create or replace function public.rename_ranker(p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_member() then raise exception '로그인이 필요합니다'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) < 1 or char_length(p_name) > 16 then raise exception '이름은 1~16자'; end if;
  update rankings set name = p_name where user_id = auth.uid();
end $$;

-- 익명 계정이 올린 예전 랭킹 기록은 지운다
delete from public.rankings r using auth.users u where u.id = r.user_id and coalesce(u.is_anonymous, false);
