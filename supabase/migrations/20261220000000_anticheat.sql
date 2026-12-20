-- LM 27 조작 방지 (2.0.4)
--   게임 진행은 각자 브라우저에 저장되므로, 남과 겨루는 값(랭킹 · 코인 기록)은 서버가 다시 확인한다.
--   1) 랭킹 올리기(submit_score): 지난번 기록과 비교해 짧은 시간에 너무 크게 오르거나 앞뒤가 맞지 않으면
--      의심 기록(sec_flags)을 남기고, 확실한 조작이면 그 줄을 랭킹에서 숨긴다 (본인에게는 보인다)
--   2) 게임이 스스로 찾아낸 조작 흔적(콘솔로 코인 · 대련 기록 바꾸기, 손댄 세이브 등)을 report_flag로 받는다
--   3) 코인 기록(log_coins): 짧은 시간에 코인이 너무 크게 늘면 의심 기록
--   4) 관리자: 의심 기록 보기 · 랭킹 숨기기/다시 보이기 · 랭킹 참여 금지/해제
-- 적용: Supabase 대시보드 → SQL Editor에 통째로 붙여 실행 (여러 번 실행해도 된다)
--   먼저 20261207000000_rankings.sql · 20261211000000_admin_log.sql이 적용돼 있어야 한다 (need_admin · lm_who · lm_ip를 쓴다)

-- ---------- 랭킹: 숨김 표시 ----------
alter table public.rankings add column if not exists hidden boolean not null default false;
alter table public.rankings add column if not exists flag text not null default '';
drop policy if exists "rankings: everyone reads" on public.rankings;
drop policy if exists "rankings: visible or mine" on public.rankings;
create policy "rankings: visible or mine" on public.rankings for select using (not hidden or user_id = auth.uid());

-- ---------- 랭킹 참여 금지 ----------
create table if not exists public.rank_bans (
  user_id uuid primary key, reason text not null default '', at timestamptz not null default now(), by_uid uuid
);
alter table public.rank_bans enable row level security;
revoke all on public.rank_bans from anon, authenticated;

-- ---------- 의심 기록 (최신 3000건) ----------
create table if not exists public.sec_flags (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  uid uuid, dev uuid, who text, ip text,
  kind text not null,           -- rank_jump · rank_bad · coin_jump · tamper_coins · tamper_duel · tamper_save · bad_card · client
  level smallint not null default 1,   -- 1 의심 · 2 확실(자동으로 랭킹 숨김)
  detail jsonb not null default '{}'::jsonb check (pg_column_size(detail) <= 4000)
);
create index if not exists sec_flags_uid on public.sec_flags (uid, at desc);
alter table public.sec_flags enable row level security;
revoke all on public.sec_flags from anon, authenticated;
create or replace function public.sec_flags_trim() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from sec_flags where id < (select min(id) from (select id from sec_flags order by id desc limit 3000) t);
  return null;
end $$;
drop trigger if exists sec_flags_trim on public.sec_flags;
create trigger sec_flags_trim after insert on public.sec_flags for each statement execute function public.sec_flags_trim();

create or replace function public.sec_flag(p_uid uuid, p_dev uuid, p_kind text, p_level int, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- 같은 사람 · 같은 종류 · 같은 랭킹은 10분에 한 번만 (기록이 넘치지 않게)
  if exists (select 1 from sec_flags where coalesce(uid::text, dev::text, '') = coalesce(p_uid::text, p_dev::text, '') and kind = p_kind
    and coalesce(detail->>'board', '') = coalesce(p_detail->>'board', '') and at > now() - interval '10 minutes') then return; end if;
  insert into sec_flags (uid, dev, who, ip, kind, level, detail)
  values (p_uid, p_dev, case when p_dev is not null then lm_who(p_dev) else lm_name(p_uid) end, lm_ip(), left(p_kind, 40), greatest(1, least(2, p_level)), coalesce(p_detail, '{}'::jsonb));
end $$;
revoke all on function public.sec_flag(uuid, uuid, text, int, jsonb) from public, anon, authenticated;

-- ---------- 랭킹 올리기 (확인 강화) ----------
--   오를 수 있는 한도 (지난번 기록과 비교, 분 = 지난번 뒤로 지난 시간)
--     판타지 구단 가치: 100만 + 분당 10만      커리어 감독 점수: 3,000 + 분당 200
--     판타지 대련: 승 · 패는 분당 1판 + 2판까지 (대련 한 판은 몇 분 걸린다) · 점수 = 승 × 1000 + 승률(0~999)와 맞아야 한다
--   한도를 넘으면 의심 기록, 10배를 넘거나 앞뒤가 맞지 않으면 확실 → 랭킹에서 숨김
--   게임이 조작 흔적을 찾아 보낸 기록(detail.tp)이 있으면 숨김
create or replace function public.submit_score(p_board text, p_name text, p_team text, p_score bigint, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r record; mins numeric; cap numeric; up numeric; bad text := ''; lvl int := 0; w bigint; l bigint; w0 bigint; l0 bigint;
begin
  if uid is null then raise exception '로그인이 필요합니다'; end if;
  if p_board not in ('fz_value', 'fz_duel', 'career') then raise exception '잘못된 랭킹'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) < 1 or char_length(p_name) > 16 then raise exception '이름은 1~16자'; end if;
  if p_score < 0 or p_score > 100000000000 then raise exception '잘못된 점수'; end if;
  if exists (select 1 from rank_bans where user_id = uid) then return; end if;   -- 참여 금지: 조용히 무시
  select * into r from rankings where user_id = uid and board = p_board;
  if r.updated_at is not null and r.updated_at > now() - interval '20 seconds' then return; end if;
  p_detail := coalesce(p_detail, '{}'::jsonb);

  if p_board = 'fz_duel' then
    w := coalesce((p_detail->>'w')::bigint, -1); l := coalesce((p_detail->>'l')::bigint, -1);
    if w < 0 or l < 0 or w + l = 0 or abs(p_score - (w * 1000 + least(999, round(w::numeric / (w + l) * 999)))) > 1 then bad := 'duel_mismatch'; lvl := 2; end if;
  end if;

  if r.user_id is not null and lvl < 2 then
    mins := greatest(extract(epoch from now() - r.updated_at) / 60, 0.34);
    if p_board = 'fz_duel' then
      w0 := coalesce((r.detail->>'w')::bigint, 0); l0 := coalesce((r.detail->>'l')::bigint, 0);
      cap := floor(mins) + 2;
      if (w - w0) + (l - l0) > cap then bad := 'duel_fast'; lvl := case when (w - w0) + (l - l0) > cap * 5 then 2 else 1 end; end if;
    else
      cap := case p_board when 'fz_value' then 1000000 + mins * 100000 else 3000 + mins * 200 end;
      up := p_score - r.score;
      if up > cap then bad := 'score_jump'; lvl := case when up > cap * 10 then 2 else 1 end; end if;
    end if;
  end if;

  if coalesce(p_detail->>'tp', '') <> '' then bad := 'client:' || left(p_detail->>'tp', 30); lvl := 2; end if;

  if lvl > 0 then
    perform sec_flag(uid, null, case when bad like 'client:%' then 'client' when lvl = 2 then 'rank_bad' else 'rank_jump' end, lvl,
      jsonb_build_object('board', p_board, 'why', bad, 'from', r.score, 'to', p_score, 'detail', p_detail));
  end if;

  insert into rankings (user_id, board, name, team, score, detail, updated_at, hidden, flag)
  values (uid, p_board, p_name, left(coalesce(p_team, ''), 40), p_score, p_detail, now(), lvl = 2, case when lvl = 2 then bad else '' end)
  on conflict (user_id, board) do update set name = excluded.name, team = excluded.team, score = excluded.score, detail = excluded.detail, updated_at = now(),
    hidden = rankings.hidden or excluded.hidden, flag = case when excluded.hidden then excluded.flag else rankings.flag end;   -- 한 번 숨긴 줄은 관리자가 풀 때까지 숨김
end $$;
revoke all on function public.submit_score(text, text, text, bigint, jsonb) from public, anon;
grant execute on function public.submit_score(text, text, text, bigint, jsonb) to authenticated;

-- ---------- 게임이 찾아낸 조작 흔적 ----------
--   p_kind: tamper_coins · tamper_duel · tamper_save · bad_card · tamper_other. 로그인한 계정이면 그 계정의 랭킹을 숨긴다 (bad_card는 기록만)
create or replace function public.report_flag(p_dev uuid, p_kind text, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare k text := left(coalesce(p_kind, ''), 40); hide boolean;
begin
  if k !~ '^(tamper_coins|tamper_duel|tamper_save|bad_card|tamper_other)$' then return; end if;
  hide := k <> 'bad_card';
  perform sec_flag(case when lm_member() then auth.uid() end, p_dev, k, case when hide then 2 else 1 end, coalesce(p_detail, '{}'::jsonb));
  if hide and lm_member() then update rankings set hidden = true, flag = k where user_id = auth.uid() and board like 'fz_%'; end if;
end $$;
revoke all on function public.report_flag(uuid, text, jsonb) from public;
grant execute on function public.report_flag(uuid, text, jsonb) to anon, authenticated;

-- ---------- 코인 기록: 급격히 늘면 의심 기록 (한도: 20만 + 분당 2만) ----------
create or replace function public.log_coins(p_dev uuid, p_coins bigint, p_earned bigint)
returns void language plpgsql security definer set search_path = public as $$
declare o record; mins numeric;
begin
  if p_dev is null or p_coins < 0 or p_earned < 0 or p_coins > 1e12 or p_earned > 1e12 then return; end if;
  select * into o from coin_state where dev = p_dev;
  if o.dev is not null then
    mins := greatest(extract(epoch from now() - o.updated_at) / 60, 0.5);
    if p_coins - o.coins > 200000 + mins * 20000 then
      perform sec_flag(case when lm_member() then auth.uid() end, p_dev, 'coin_jump', 1, jsonb_build_object('from', o.coins, 'to', p_coins, 'min', round(mins, 1)));
    end if;
  end if;
  insert into coin_state (dev, uid, member, who, coins, earned) values (p_dev, case when lm_member() then auth.uid() end, lm_member(), lm_who(p_dev), p_coins, p_earned)
  on conflict (dev) do update set uid = coalesce(excluded.uid, coin_state.uid), member = coin_state.member or excluded.member, who = excluded.who,
    coins = excluded.coins, earned = greatest(coin_state.earned, excluded.earned), updated_at = now();
end $$;
revoke all on function public.log_coins(uuid, bigint, bigint) from public;
grant execute on function public.log_coins(uuid, bigint, bigint) to anon, authenticated;

-- ============================================================================
-- 관리자
-- ============================================================================
-- 의심 기록 + 숨긴 랭킹 + 참여 금지 목록
create or replace function public.admin_flags() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform need_admin();
  return jsonb_build_object(
    'flags', coalesce((select jsonb_agg(jsonb_build_object('at', at, 'uid', uid, 'who', who, 'ip', ip, 'kind', kind, 'level', level, 'detail', detail) order by id desc)
      from (select * from sec_flags order by id desc limit 300) t), '[]'::jsonb),
    'hidden', coalesce((select jsonb_agg(jsonb_build_object('uid', user_id, 'board', board, 'name', name, 'score', score, 'flag', flag, 'at', updated_at) order by updated_at desc)
      from rankings where hidden), '[]'::jsonb),
    'bans', coalesce((select jsonb_agg(jsonb_build_object('uid', user_id, 'name', lm_name(user_id), 'reason', reason, 'at', at) order by at desc) from rank_bans), '[]'::jsonb));
end $$;
revoke all on function public.admin_flags() from public;
grant execute on function public.admin_flags() to authenticated;

-- 랭킹 줄 숨기기 / 다시 보이기 (board가 null이면 그 계정의 모든 줄)
create or replace function public.admin_rank_hide(p_uid uuid, p_board text, p_hide boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform need_admin();
  update rankings set hidden = p_hide, flag = case when p_hide then 'admin' else '' end where user_id = p_uid and (p_board is null or board = p_board);
  return '{"ok": true}';
end $$;
revoke all on function public.admin_rank_hide(uuid, text, boolean) from public;
grant execute on function public.admin_rank_hide(uuid, text, boolean) to authenticated;

-- 랭킹 참여 금지 / 해제 (금지하면 그 계정의 모든 랭킹 줄도 숨긴다)
create or replace function public.admin_rank_ban(p_uid uuid, p_reason text, p_ban boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform need_admin();
  if p_ban then
    insert into rank_bans (user_id, reason, by_uid) values (p_uid, left(coalesce(p_reason, ''), 200), auth.uid()) on conflict (user_id) do update set reason = excluded.reason, at = now();
    update rankings set hidden = true, flag = 'ban' where user_id = p_uid;
  else
    delete from rank_bans where user_id = p_uid;
  end if;
  return '{"ok": true}';
end $$;
revoke all on function public.admin_rank_ban(uuid, text, boolean) from public;
grant execute on function public.admin_rank_ban(uuid, text, boolean) to authenticated;
