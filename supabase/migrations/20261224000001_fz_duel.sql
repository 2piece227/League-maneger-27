-- LM 27 판타지 온라인 대련 결과 확인 (2.0.4)
--   대련이 끝나면 두 사람이 각자 서버에 결과를 보낸다 (방 코드 + 대련 번호 · 상대 계정 · 내가 이겼나)
--   두 사람의 보고가 서로 맞을 때(한 명은 승 · 한 명은 패)만 서버가 승패를 센다. 맞지 않으면 의심 기록
--   같은 두 사람끼리는 하루 10판까지만 센다 (부계정으로 승수를 쌓지 못하게 · 넘으면 의심 기록)
--   판타지 대련 랭킹은 서버가 센 승패로 올라간다 (브라우저가 보낸 승패는 참고로만)
-- 적용: all-in-one.sql 안에 순서대로

create table if not exists public.fz_duel_rep (key text not null, uid uuid not null, opp uuid not null, win boolean not null, at timestamptz not null default now(), primary key (key, uid));
create table if not exists public.fz_duel_done (key text primary key, a uuid not null, b uuid not null, winner uuid not null, at timestamptz not null default now());
create table if not exists public.fz_duel_tally (uid uuid primary key references auth.users (id) on delete cascade, w int not null default 0, l int not null default 0, updated_at timestamptz not null default now());
alter table public.fz_duel_rep enable row level security; alter table public.fz_duel_done enable row level security; alter table public.fz_duel_tally enable row level security;
revoke all on public.fz_duel_rep, public.fz_duel_done, public.fz_duel_tally from anon, authenticated;

create or replace function public.fz_duel_report(p_key text, p_opp uuid, p_win boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := fz_u(); o fz_duel_rep; n int; w uuid; lo uuid;
begin
  if p_opp is null or p_opp = me or coalesce(p_key, '') = '' or length(p_key) > 120 then return '{"ok": false}'; end if;
  insert into fz_duel_rep (key, uid, opp, win) values (p_key, me, p_opp, p_win) on conflict do nothing;
  select * into o from fz_duel_rep where key = p_key and uid = p_opp;
  if o.key is null then return '{"ok": true, "wait": true}'; end if;   -- 상대 보고를 기다린다
  if o.opp <> me or o.win = p_win then
    perform sec_flag(me, null, 'duel_mismatch', 1, jsonb_build_object('board', 'duel', 'key', p_key, 'me', p_win, 'opp', o.win));
    return '{"ok": false, "msg": "두 사람의 결과가 맞지 않습니다"}';
  end if;
  select count(*) into n from fz_duel_done where ((a = me and b = p_opp) or (a = p_opp and b = me)) and at > now() - interval '1 day';
  if n >= 10 then
    perform sec_flag(me, null, 'duel_pair_many', 1, jsonb_build_object('board', 'duel', 'opp', p_opp, 'n', n));
    return '{"ok": false, "msg": "같은 상대와는 하루 10판까지만 기록됩니다"}';
  end if;
  w := case when p_win then me else p_opp end; lo := case when p_win then p_opp else me end;
  insert into fz_duel_done (key, a, b, winner) values (p_key, me, p_opp, w) on conflict do nothing;
  if not found then return '{"ok": true, "dup": true}'; end if;
  insert into fz_duel_tally (uid, w) values (w, 1) on conflict (uid) do update set w = fz_duel_tally.w + 1, updated_at = now();
  insert into fz_duel_tally (uid, l) values (lo, 1) on conflict (uid) do update set l = fz_duel_tally.l + 1, updated_at = now();
  return jsonb_build_object('ok', true, 'tally', (select jsonb_build_object('w', t.w, 'l', t.l) from fz_duel_tally t where t.uid = me));
end $$;
revoke all on function public.fz_duel_report(text, uuid, boolean) from public, anon;
grant execute on function public.fz_duel_report(text, uuid, boolean) to authenticated;

-- 대련 랭킹은 서버 승패로 (submit_score 앞에서 바꿔 넣는다)
create or replace function public.fz_duel_rank() returns trigger language plpgsql security definer set search_path = public as $$
declare T fz_duel_tally;
begin
  if new.board <> 'fz_duel' then return new; end if;
  if not exists (select 1 from fz_wallet where uid = new.user_id) then return new; end if;   -- 서버 지갑이 없는 계정(메인 · 라이브 코드)은 예전처럼 브라우저 값 그대로
  select * into T from fz_duel_tally where uid = new.user_id;
  if T.uid is null then new.score := 0; new.detail := coalesce(new.detail, '{}') || jsonb_build_object('w', 0, 'l', 0, 'srv', 1); return new; end if;
  new.detail := coalesce(new.detail, '{}') || jsonb_build_object('w', T.w, 'l', T.l, 'srv', 1);
  new.score := T.w * 1000 + least(999, round(T.w::numeric / greatest(T.w + T.l, 1) * 999));
  return new;
end $$;
drop trigger if exists fz_duel_rank on public.rankings;
create trigger fz_duel_rank before insert or update on public.rankings for each row execute function public.fz_duel_rank();
