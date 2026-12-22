#!/usr/bin/env python3
# AP26 투표 보상을 서버에 넣는 SQL → supabase/migrations/20261230000000_fz_ap26.sql
#   카드 목록은 js/ap26.js(LIST · NOM · OVR · OVR_OF · TEAM)에서 읽는다 → 명단을 고치면 다시 실행. 실행: python3 tools/ap26-sql.py
import json, os, re
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); M = os.path.join(R, 'supabase', 'migrations')
rd = lambda *p: open(os.path.join(R, *p), encoding='utf8').read()
S = rd('js', 'ap26.js'); ids = lambda t: re.findall(r"'([^']+)'", t)
LIST = {r: ids(re.search(r"^    %s: \[(.*?)\]" % r, S, re.M).group(1)) for r in ('TOP', 'JGL', 'MID', 'BOT', 'SUP')}
NOM = ids(re.search(r"NOM: \[(.*?)\]", S).group(1)); OVR = {int(a): int(b) for a, b in re.findall(r"(\d): (\d+)", re.search(r"^  OVR: \{(.*?)\}", S, re.M).group(1))}
OF = {a or b: int(c) for a, b, c in re.findall(r"(?:'([^']+)'|(\w+)): (\d+)", re.search(r"OVR_OF: \{(.*?)\}", S).group(1))}
TEAM = {p: t for t, L in re.findall(r"'([\w-]+)': \[(.*?)\]", re.search(r"^  TEAM: \{(.*?)\]\s*\},", S, re.M | re.S).group(1) + ']') for p in ids(L)}
P = {p['id']: p for p in json.loads(rd('data', 'players.json'))['players']}; T = {t['id']: t for t in json.loads(rd('data', 'teams.json'))['teams']}
top = [(p, r, OVR[i + 1]) for r, L in LIST.items() for i, p in enumerate(L)]; nom = [(p, P[p]['role'], OF[p]) for p in NOM]
assert len(top) == 15 and all(len(L) == 3 for L in LIST.values()) and all(P[p]['role'] == r for p, r, _ in top), top
q = lambda v: "'" + str(v).replace("'", "''") + "'"
rows = ',\n'.join(f"  ({q('ap26-' + p)}, 'ap', {o}, 0, {q(r)}, {q(T[TEAM[p]]['league'])}, 0)" for p, r, o in top + nom)
spec = json.dumps({'apOnly': 1, 'flat': 1, 'n': 1, 'mid': 101, 'k': 3, 'only': ['ap26-' + p for p, *_ in top]})
A = "c.kind in ('live', 'rs', 'icon')"
pick = [x for x in re.findall(r'create or replace function .*?\nend \$\$;', rd('supabase', 'migrations', '20261224000000_fz_draw.sql'), re.S) if A in x]; assert len(pick) == 1
pick = pick[0].replace("when (q ->> 'live') is not null", "when (q ->> 'apOnly') is not null then c.kind = 'ap'\n            when (q ->> 'live') is not null").replace(A, "c.kind in ('live', 'rs', 'icon', 'lc')"); assert 'apOnly' in pick
open(os.path.join(M, '20261230000000_fz_ap26.sql'), 'w', encoding='utf8').write(f"""-- 자동 생성: python3 tools/ap26-sql.py — AP26 투표 보상 팩 (투표한 로그인 계정마다 1번 · 1ST ~ 3RD {len(top)}장 같은 확률 · Nominated는 안 나온다)
-- ⚠ 20261229000000_fz_lc22.sql을 쓸 거라면 그것을 먼저 실행한다 (둘 다 fz_pick을 바꾼다. 나중에 실행한 쪽이 남는다)
-- ⚠ 이 파일만으로는 아직 받을 수 없다. 출시할 때 아래 한 줄을 실행한다 (닫을 때는 false):
--      create or replace function public.ap26_released() returns boolean language sql stable as $$ select true $$;
-- AP26 카드는 이 팩에서만 나온다: 보통 팩에는 섞이지 않는다 (fz_pick의 apOnly)

insert into public.fz_pool (id, kind, ovr, dev, role, league, cl) values
{rows}
on conflict (id, kind) do update set ovr = excluded.ovr, role = excluded.role, league = excluded.league, cl = excluded.cl;

insert into public.fz_pack_spec (id, spec) values ('ap26-vote', {q(spec)}) on conflict (id) do update set spec = excluded.spec;

{pick}
revoke all on function public.fz_pick(jsonb, text[]) from public, anon, authenticated;

-- 받은 카드 번호: 응답이 끊겨 화면이 카드를 못 받았을 때 다시 건네주는 데 쓴다
alter table public.ap26_claims add column if not exists cuid int;

-- 예전 방식(화면이 카드를 정해서 보냄)은 닫는다
revoke all on function public.claim_ap26(text) from public, anon, authenticated;

-- 상태: 로그인 · 투표했나 · 출시했나 · 받았나 · 받은 카드(아직 가지고 있으면)
create or replace function public.ap26_gift_state() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid(); C ap26_claims; K fz_cards;
begin
  if u is null then return jsonb_build_object('ok', true, 'member', false, 'voted', false, 'open', ap26_released(), 'got', false); end if;
  select * into C from ap26_claims where user_id = u;
  if C.cuid is not null then select * into K from fz_cards where uid = u and cuid = C.cuid and kind = 'ap' and cid = C.card and st = 'own'; end if;
  return jsonb_build_object('ok', true, 'member', is_member(), 'voted', exists (select 1 from ap26_votes where user_id = u), 'open', ap26_released(), 'got', C.user_id is not null,
    'card', case when K.uid is not null then jsonb_build_object('id', K.cid, 'k', K.kind, 'u', K.cuid, 'o', K.ovr) end);
end $$;

-- 받기: 확인 · 기록 · 뽑기를 한 번에 (중간에 실패하면 전부 없던 일이 된다). 두 번 눌러도 한 장
create or replace function public.ap26_gift() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); L jsonb;
begin
  if not is_member() then return '{{"ok": false, "msg": "디스코드 또는 구글로 로그인해 주세요"}}'; end if;
  if not ap26_released() then return '{{"ok": false, "msg": "아직 받을 수 없습니다"}}'; end if;
  if not exists (select 1 from ap26_votes where user_id = u) then return '{{"ok": false, "msg": "AP26 투표에 참여한 계정만 받을 수 있습니다"}}'; end if;
  perform 1 from fz_wallet where uid = u and cards_in for update;
  if not found then return '{{"ok": false, "msg": "판타지 팀을 먼저 만들어 주세요"}}'; end if;
  insert into ap26_claims (user_id, card) values (u, '?') on conflict (user_id) do nothing;
  if not found then return '{{"ok": false, "got": true, "msg": "이미 받았습니다"}}'; end if;
  L := fz_keep(u, fz_draw(u, 'ap26-vote', null));
  if jsonb_array_length(L) <> 1 then raise exception 'AP26 카드를 뽑지 못했습니다'; end if;
  update ap26_claims set card = L -> 0 ->> 'id', cuid = (L -> 0 ->> 'u')::int where user_id = u;
  insert into fz_pack_log (uid, pack, n, src) values (u, 'ap26-vote', 1, 'gift');
  return jsonb_build_object('ok', true, 'cards', L);
end $$;
revoke all on function public.ap26_gift_state(), public.ap26_gift() from public, anon, authenticated;
grant execute on function public.ap26_gift_state(), public.ap26_gift() to authenticated;
""")
print('ok', len(top), len(nom))
