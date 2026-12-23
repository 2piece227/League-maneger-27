-- LM 27 판타지 랭킹: 구단 가치 → 주전 5명 평균 OVR (2026-12-24)
--   순위는 읽을 때 detail.ovr 먼저, 같으면 score(구단 가치)로 정한다 → 예전 기록도 그대로 새 순위에 들어간다
--   detail.ln: 주전 명단 [포지션, 종류, 카드 id, 이름, OVR, 강화, 카드 번호] — 순위표에서 누르면 보인다
--   서버에 카드 기록이 있는 사람은 명단의 OVR · 강화 · 평균을 서버 카드(fz_cards)로 다시 계산한다
-- 적용: 3.0.0과 함께. 여러 번 실행해도 된다 (fz_watch 뒤)

create index if not exists rankings_fz_ovr on public.rankings ((detail -> 'ovr') desc nulls last, score desc) where board = 'fz_value';

-- 명단을 서버 카드로 확인: 내 카드 · 그 포지션 카드만, 포지션마다 한 장. 빈 자리는 0으로 친다
create or replace function public.fz_line(p_uid uuid, p_ln jsonb) returns jsonb language sql stable security definer set search_path = public as $$
  with e as (select v from jsonb_array_elements(case when jsonb_typeof(p_ln) = 'array' then p_ln else '[]' end) v where jsonb_typeof(v) = 'array'),
  x as (   -- 명단을 안 보낸 예전 게임(p_ln null)은 가진 카드 중 포지션별 최고로
    select distinct on (p.role) p.role, e.v, c.ovr + (array[0, 2, 4, 6, 8, 11, 13, 15, 18, 21, 25])[c.lv + 1] o, c.lv, c.kind, c.cid, c.cuid
    from fz_cards c join fz_pool p on p.id = c.cid and p.kind = c.kind left join e on c.cuid::text = e.v ->> 6 and p.role = e.v ->> 0
    where c.uid = p_uid and c.st = 'own' and c.kind not in ('mat', 'staff') and p.role in ('TOP', 'JGL', 'MID', 'BOT', 'SUP') and (p_ln is null or e.v is not null)
    order by p.role, 3 desc
  ) select jsonb_build_object('ovr', round(coalesce(sum(o), 0) / 5.0, 1),
      'ln', coalesce(jsonb_agg(jsonb_build_array(role, kind, cid, left(coalesce(v ->> 3, cid), 24), o, lv, cuid)), '[]')) from x $$;
revoke all on function public.fz_line(uuid, jsonb) from public, anon, authenticated;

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
  -- 주전 5명 · 평균 OVR도 서버 카드로 다시 계산 (순위 기준이라 브라우저 값을 믿지 않는다)
  if p_board in ('fz_value', 'fz_duel') and exists (select 1 from fz_wallet fw where fw.uid = me and fw.cards_in) then p_detail := p_detail || fz_line(me, p_detail -> 'ln'); end if;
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
