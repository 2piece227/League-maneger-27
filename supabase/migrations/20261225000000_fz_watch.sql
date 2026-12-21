-- LM 27 판타지 · 커리어 감시 (무료 한도 안에서 서버가 할 수 있는 검사 · 모두 '의심 기록'에만 남기고 보상 · 랭킹은 건드리지 않는다)
--   1) 판타지 경기: 한 해 20경기마다 승률을 보고 전승(20판 이상 100%)이면 기록 · 최근 50경기 49승 이상이면 기록
--   2) 판타지 대회: 대회 보상 8번 이상 중 우승이 90% 이상이면 기록
--   4) 일일보상 금액은 서버가 계산 (fz_coin을 다시 정의: 200 · 주간 개근 날만 400)
--   3) 커리어 랭킹: 점수가 기록(우승 수 · 국제대회 · 승리 · 업적)으로 나올 수 있는 값인지 확인
-- 적용: all-in-one.sql 안에 순서대로 들어 있다

create or replace function public.fz_watch_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; w int; n50 int; w50 int;
begin
  select count(*), count(*) filter (where won) into n, w from fz_matches where uid = new.uid and yr = new.yr;
  if n >= 20 and n % 20 = 0 and w = n then
    perform sec_flag(new.uid, null, 'win_rate', 1, jsonb_build_object('board', 'watch:win:' || new.yr, 'why', 'all_win', 'yr', new.yr, 'n', n, 'w', w));
  end if;
  select count(*), count(*) filter (where won) into n50, w50 from (select won from fz_matches where uid = new.uid order by at desc limit 50) t;
  if n50 = 50 and w50 >= 49 then
    perform sec_flag(new.uid, null, 'win_rate', 1, jsonb_build_object('board', 'watch:win50', 'why', 'win50', 'n', n50, 'w', w50));
  end if;
  return null;
end $$;
drop trigger if exists fz_watch_match on public.fz_matches;
create trigger fz_watch_match after insert on public.fz_matches for each row execute function public.fz_watch_match();

create or replace function public.fz_watch_prize() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; ch int;
begin
  if new.src <> 'prize' then return null; end if;   -- 우승 선물 팩 = 1위
  select count(*) into n from fz_ledger where uid = new.uid and reason = 'prize';
  select count(*) into ch from fz_pack_log where uid = new.uid and src = 'prize';
  if n >= 8 and ch >= ceil(n * 0.9) then
    perform sec_flag(new.uid, null, 'champ_rate', 1, jsonb_build_object('board', 'watch:champ', 'why', 'champ_rate', 'n', n, 'champ', ch));
  end if;
  return null;
end $$;
drop trigger if exists fz_watch_prize on public.fz_pack_log;
create trigger fz_watch_prize after insert on public.fz_pack_log for each row execute function public.fz_watch_prize();

create or replace function public.submit_score(p_board text, p_name text, p_team text, p_score bigint, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); me uuid := auth.uid(); r record; mins numeric; cap numeric; up numeric; bad text := ''; lvl int := 0; w bigint; l bigint; w0 bigint; l0 bigint; sv bigint; ct bigint; ci bigint; cw bigint; cg bigint; cc bigint; base bigint;
begin
  if uid is null then raise exception '로그인이 필요합니다'; end if;
  if p_board not in ('fz_value', 'fz_duel', 'career') then raise exception '잘못된 랭킹'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) < 1 or char_length(p_name) > 16 then raise exception '이름은 1~16자'; end if;
  if p_score < 0 or p_score > 100000000000 then raise exception '잘못된 점수'; end if;
  if exists (select 1 from rank_bans where user_id = uid) then return; end if;
  select * into r from rankings where user_id = uid and board = p_board;
  if r.updated_at is not null and r.updated_at > now() - interval '20 seconds' then return; end if;
  p_detail := coalesce(p_detail, '{}'::jsonb);
  if p_board = 'fz_value' and exists (select 1 from fz_wallet fw where fw.uid = me and fw.cards_in) then
    select coalesce(sum(fz_price(kind, cid, ovr, lv)), 0), count(*) into sv, w from fz_cards fc where fc.uid = me and fc.st = 'own' and fc.kind <> 'mat';
    if sv <> p_score then p_detail := p_detail || jsonb_build_object('client', p_score); end if;   -- 브라우저 값은 참고로만
    p_score := sv; p_detail := p_detail || jsonb_build_object('n', w, 'srv', 1);
  end if;
  if p_board = 'fz_duel' then
    w := coalesce((p_detail->>'w')::bigint, -1); l := coalesce((p_detail->>'l')::bigint, -1);
    if w < 0 or l < 0 or w + l = 0 or abs(p_score - (w * 1000 + least(999, round(w::numeric / (w + l) * 999)))) > 1 then bad := 'duel_mismatch'; lvl := 2; end if;
  end if;
  if r.user_id is not null and lvl < 2 and p_board <> 'fz_value' then
    mins := greatest(extract(epoch from now() - r.updated_at) / 60, 0.34);
    if p_board = 'fz_duel' then
      w0 := coalesce((r.detail->>'w')::bigint, 0); l0 := coalesce((r.detail->>'l')::bigint, 0); cap := floor(mins) + 2;
      if (w - w0) + (l - l0) > cap then bad := 'duel_fast'; lvl := case when (w - w0) + (l - l0) > cap * 5 then 2 else 1 end; end if;
    else
      cap := 3000 + mins * 200; up := p_score - r.score;
      if up > cap then bad := 'score_jump'; lvl := case when up > cap * 10 then 2 else 1 end; end if;
    end if;
  end if;
  if p_board = 'career' then   -- 커리어 점수 = 우승 점수(타이틀마다 1,000~100, 50 단위) + 국제대회 30 + 승리 + 업적 포인트 → 기록 서로가 맞는지 (기록만 · 숨기지 않음)
    ct := coalesce((p_detail->>'t')::bigint, 0); ci := coalesce((p_detail->>'i')::bigint, 0); cw := coalesce((p_detail->>'w')::bigint, 0);
    cg := coalesce((p_detail->>'g')::bigint, 0); cc := coalesce((p_detail->>'cp')::bigint, 0); base := cw + ci * 30 + cc;
    if cw > cg or ct < 0 or ci < 0 or cc < 0 or p_score < base or (p_score - base) % 50 <> 0 or p_score - base < ct * 100 or p_score - base > ct * 1000 then
      perform sec_flag(uid, null, 'career_bad', 1, jsonb_build_object('board', 'career', 'why', 'career_mismatch', 'to', p_score, 'detail', p_detail));
    end if;
  end if;
  if coalesce(p_detail->>'tp', '') <> '' then bad := 'client:' || left(p_detail->>'tp', 30); lvl := 2; end if;
  if lvl > 0 then
    perform sec_flag(uid, null, case when bad like 'client:%' then 'client' when lvl = 2 then 'rank_bad' else 'rank_jump' end, lvl,
      jsonb_build_object('board', p_board, 'why', bad, 'from', r.score, 'to', p_score, 'detail', p_detail));
  end if;
  insert into rankings (user_id, board, name, team, score, detail, updated_at, hidden, flag)
  values (uid, p_board, p_name, left(coalesce(p_team, ''), 40), p_score, p_detail, now(), false, '')
  on conflict (user_id, board) do update set name = excluded.name, team = excluded.team, score = excluded.score, detail = excluded.detail, updated_at = now(),
    hidden = rankings.hidden, flag = rankings.flag;
end $$;

create or replace function public.fz_coin(p_reason text, p_amount bigint, p_ref text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := fz_u(); r text := left(coalesce(p_reason, ''), 20); a bigint := coalesce(p_amount, 0); ref text := left(coalesce(p_ref, ''), 200);
  c bigint; bad text := ''; today date := lm_today(); n int; pr bigint; lm int; k int; lid bigint; rd date; dd date;
begin
  perform fz_wallet_get(50000);
  select coins into c from fz_wallet where uid = u for update;
  if r = 'daily' then   -- 하루 200 · 그 주(월~일) 7일을 다 받는 날(일요일)만 +200 — 금액은 서버가 계산한다 (하루는 오전 10시 기준)
    rd := ((now() at time zone 'Asia/Seoul') - interval '10 hours')::date;
    if ref !~ '^\d{4}-\d{2}-\d{2}$' or ref::date not in (rd, rd - 1) then bad := '일일보상 날짜';
    else
      dd := ref::date;
      select count(distinct fz_ledger.ref) into n from fz_ledger where uid = u and reason = 'daily'
        and fz_ledger.ref in (select to_char(dd - g, 'YYYY-MM-DD') from generate_series(1, 6) g);
      pr := case when extract(isodow from dd) = 7 and n = 6 then 400 else 200 end;
      if a <> pr then
        perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:daily', 'ref', ref, 'amount', a, 'why', '일일보상 금액을 서버 값으로 바꿈'));
        a := pr;
      end if;
    end if;
  elsif r = 'coupon' then
    select coins into pr from fz_coupons where hash = ref and (from_d is null or today >= from_d) and (until_d is null or today <= until_d);
    if pr is null or a <> pr then bad := '쿠폰'; end if;
  elsif r = 'dup' then bad := '예전 통로';   -- 퍼즐 중복 코인은 서버 뽑기(fz_puz_pull)가 직접 준다
  elsif r = 'pack' then
    select price, fz_prices.lim into pr, lm from fz_prices where pack = split_part(ref, ':', 1);
    k := coalesce(nullif(split_part(ref, ':', 2), '')::int, 1);
    if pr is null or k not in (1, 10) or -a <> pr * (case when k = 10 then 9 else 1 end) then bad := '팩 가격';
    elsif lm is not null then
      select count(*) into n from fz_ledger where uid = u and cur = 'coin' and reason = 'pack' and split_part(fz_ledger.ref, ':', 1) = split_part(p_ref, ':', 1) and at >= fz_week_at();
      if n >= lm then return jsonb_build_object('ok', false, 'coins', c, 'msg', '이번 주 구매 한도를 다 썼습니다 (월요일 0시에 초기화)'); end if;
    end if;
  elsif r = 'token' then if -a not in (600, 1800, 2900, 5850) then bad := '토큰 가격'; end if;
  elsif r in ('match', 'prize', 'scrim', 'sell', 'event') then bad := '예전 통로';
  else bad := '모르는 이유';
  end if;
  if bad = '' and a < 0 and c + a < 0 then return jsonb_build_object('ok', false, 'coins', c, 'msg', '코인이 부족합니다'); end if;
  if bad <> '' then
    perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:' || r, 'reason', r, 'amount', a, 'ref', ref, 'why', bad));
    return jsonb_build_object('ok', false, 'coins', c, 'msg', bad);
  end if;
  insert into fz_ledger (uid, reason, ref, amount, bal) values (u, r, ref, a, c + a) on conflict do nothing returning fz_ledger.id into lid;
  if lid is null then return jsonb_build_object('ok', true, 'dup', true, 'coins', c); end if;
  update fz_wallet set coins = c + a, updated_at = now() where uid = u;
  return jsonb_build_object('ok', true, 'coins', c + a);
end $$;

do $$ begin
  revoke all on function public.submit_score(text, text, text, bigint, jsonb) from public, anon;
  grant execute on function public.submit_score(text, text, text, bigint, jsonb) to authenticated;
  revoke all on function public.fz_watch_match() from public, anon, authenticated;
  revoke all on function public.fz_watch_prize() from public, anon, authenticated;
end $$;
