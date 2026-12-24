#!/usr/bin/env python3
"""레거시 모드: data/past/<연도>-*.json(수집 · 산정 결과)을 게임이 읽는 형식으로 바꿔 data/past/<연도>/ 에 쓴다.

게임은 레거시 커리어일 때 data/X 대신 data/past/<연도>/X 를 읽는다 (js/legacy.js).
- teams.json · players.json · cl.json : 같은 구단은 지금 게임의 팀 id를 그대로 쓴다 (로고 · 색 · 재정 연결)
- attributes-auto-v2.json · attributes-auto.json : 2022 기준 능력치 (attrs)
- potential.json : 실제 커리어 정점 잠재력 (past-peak.py)
- season-template.json : 실제 일정. 날짜를 364일(52주) 당기고 baseYear를 하나 줄여서,
  게임의 '첫 시즌'(baseYear+1)이 실제 날짜 그대로 나오게 한다
- brackets.json : 플레이오프 연결표 (bracket-wire.py)
- reputation.json · overrides.json · tenures.json · custom.json · traits.json · loyalty.json · stove-2027.json(없음)
사용: python3 tools/past-build.py   (YEAR=2022 기본)
이어서 꼭: tools/past-rep.py(평판) · tools/scrape/past-sponsors.mjs(스폰서) · tools/scrape/past-photos.py(사진) — 이 파일이 새로 쓰면 그 값이 지워진다
구단 이름 변화는 data/past/team-names.json (손으로 관리)
"""
import json, os, re, datetime, unicodedata

Y = int(os.environ.get('YEAR', '2022'))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = lambda *p: os.path.join(ROOT, 'data', *p)
OUT = D('past', str(Y))
load = lambda p: json.load(open(p, encoding='utf-8'))


def dump(name, obj):
    with open(os.path.join(OUT, name), 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))


os.makedirs(OUT, exist_ok=True)
LIVE_T = load(D('teams.json'))['teams']
LIVE_CL = load(D('cl.json'))
PT = load(D('past', f'{Y}-teams.json'))['teams']
WORLD = load(D('past', f'{Y}.json'))['players']
CL = load(D('past', f'{Y}-cl.json'))['players']
ATTR = load(D('past', f'{Y}-attrs.json'))
POT = load(D('past', f'{Y}-potential.json'))
DEB = load(D('past', f'{Y}-debuts.json'))['players']
SEASON = load(D('past', f'{Y}-season.json'))
BR = load(D('past', f'{Y}-brackets.json'))

# ---------- 팀 id: 같은 구단은 지금 id ----------
MANUAL = {  # 이름이 바뀐 LCK 구단 (2022 → 지금)
    '22-dwg-kia': 'dplus-kia', '22-drx': 'kiwoom-drx', '22-kwangdong-freecs': 'dn-soopers',
    '22-liiv-sandbox': 'bnk-fearx', '22-fredit-brion': 'hanjin-brion',
}
bySp = {t['sourcePage']: t for t in LIVE_T}
byName = {t['name']: t for t in LIVE_T}
liveById = {t['id']: t for t in LIVE_T}
TID, teams = {}, []
SHORT = {'DWG KIA': 'DK', 'Fredit BRION': 'BRO', 'Kwangdong Freecs': 'KDF', 'MAD Lions': 'MAD'}   # 약칭 자리에 전체 이름이 들어온 팀
W = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/'
LOGO = {  # 지금 로고가 새 이름의 것인 팀 → 그해 로고 (Leaguepedia)
    'DRX': W + '8/81/DRXlogo_profile.png/revision/latest?cb=20260114034916', 'DWG KIA': W + '3/32/DWG_KIAlogo_square.png/revision/latest?cb=20221028045526',
    'Fredit BRION': W + '1/14/BRIONlogo_profile.png/revision/latest?cb=20260310005016', 'Kwangdong Freecs': W + '1/16/Kwangdong_Freecslogo_profile.png/revision/latest?cb=20221024190132',
    'MAD Lions': W + 'e/e5/MAD_Lionslogo_profile.png/revision/latest?cb=20230703140254',
}
for t in PT:
    lt = liveById.get(MANUAL.get(t['id'])) or bySp.get(t['sourcePage']) or byName.get(t['name'])
    nid = lt['id'] if lt else t['id']
    TID[t['id']] = nid
    teams.append({
        'id': nid, 'league': t['league'], 'name': t['name'], 'short': SHORT.get(t['name']) or t.get('short') or t['name'][:3].upper(),
        'city': (lt or {}).get('city', ''),
        'logo': LOGO.get(t['name']) or t.get('logo') or (lt or {}).get('logo'),
        'photo': None,
        # overrides.json(색 · 재정 · 성향)는 sourcePage로 찾으므로 같은 구단은 지금 페이지 이름을 쓴다
        'sourcePage': (lt or {}).get('sourcePage') or t['sourcePage'],
        'rosterFrom': f'{Y} 레거시',
    })
teamByName = {t['name']: TID[t['id']] for t in PT}
teamBySp = {t['sourcePage']: TID[t['id']] for t in PT}
NEW = {t['id']: t for t in teams}
# 선수 기록의 팀 이름은 위키 페이지 이름일 때가 있다 ('Rogue (European Team)' · 'Evil Geniuses.NA') — 이름만 비교하면 두 팀 1군이 통째로 빠졌다
team_id = lambda nm: teamByName.get(nm) or teamBySp.get(nm)
START = {   # 시즌 중에 옮긴 선수의 시작(1월) 팀. 기록에는 팀이 하나뿐이라 나중 팀으로 시작했다 — 1월 소속(careers)과 스프링 사진 · 스플릿별 경기 수가 함께 맞는 선수만
    '22-breathe': '22-bilibili-gaming',      # → RNG (BLG 탑이 비어 있었다)
    '22-summit': '22-cloud9',                # → FPX
    '22-zoom': '22-top-esports',             # → UP
    '22-xiaoxiang': '22-edward-gaming',      # → TT
    '22-hoya': '22-dwg-kia',                 # → TT
    '22-chelizi': '22-thundertalk-gaming',   # → LGD
    '22-beichuan': '22-funplus-phoenix',     # → TT
    '22-junjia': '22-anyone-s-legend',       # → EDG
    '22-maple': '22-anyone-s-legend',        # → TSM
    '22-nisqy': '22-fnatic',                 # → MAD
}


EMF = D('past', f'{Y}-emea.json')   # LEC 2군 (tools/scrape/past-emea.mjs)
EM = load(EMF) if os.path.exists(EMF) else {'teams': {}, 'years': {}}
year_rows = lambda yy, L: L + [r for r in EM['years'].get(str(yy), []) if r.get('our')]
# 실명 · 모국어 이름 (tools/scrape/past-names.mjs). 없으면 게임이 가짜 이름을 붙인다
NF = D('past', f'{Y}-names.json')
NAMES = load(NF) if os.path.exists(NF) else {}
# 실제 활동 마지막 해 (그해 뒤 기록 · 지금 게임 데이터)
seenY = {}
for yy in range(Y + 1, 2026):
    f = D('past', f'{yy}-stats.json')
    if os.path.exists(f):
        for r in year_rows(yy, load(f)['players']): seenY[r['link'].lower()] = max(seenY.get(r['link'].lower(), 0), yy)
for q in load(D('players.json'))['players'] + LIVE_CL.get('players', []):
    if q.get('role') != 'COACH' and q.get('sourcePage'): seenY[q['sourcePage'].lower()] = 2026


def contract_end(ovr, age):
    # 계약 만료 추정: 잘하고 어린 선수일수록 길게 (시즌 종료일 11-16)
    n = 2 if (ovr or 0) >= 85 and (age or 30) <= 24 else 1 if (ovr or 0) >= 78 else 0
    return f'{Y + n}-11-16'


def age_of(b):
    if not b: return None
    y, m, d = map(int, b[:10].split('-'))
    return Y - y - ((1, 1) < (m, d))


def real_name(p):
    n = NAMES.get((p.get('link') or p['name']).lower()) or [None, None]
    if len(n) > 2:   # 페이지 이름이 바뀌었거나 소문자로 시작하는 선수는 국적 · 생일도 비어 있었다
        p['nation'] = p.get('nation') or n[2]; p['birth'] = p['birthdate'] = p.get('birth') or p.get('birthdate') or n[3]
    n = [x.replace('&nbsp;', ' ') if x else x for x in n]
    return {'realName': n[0] or p.get('realName'), 'nativeName': n[1] or p.get('nativeName')}


# ---------- 닉네임을 바꾼 선수 ----------
# Leaguepedia 기록은 그때 이름의 페이지로 남아, 같은 사람이 두 명(옛 이름 · 새 이름)으로 들어온다 → 실명 + 생일이 같으면 한 명으로 (시작 연도 이름을 쓰고 이후 기록은 이어받는다)
def who(p):
    n = (NAMES.get((p.get('link') or p.get('name') or '').lower()) or []) + [None] * 4
    a, b = n[0] or p.get('realName'), n[3] or p.get('birth') or p.get('birthdate')
    return (a.lower(), b[:10]) if a and b else None
SAME, first = {}, {}   # 버리는 페이지 → 남기는 선수
for p in sorted([p for p in WORLD + CL if p.get('role') != 'COACH'], key=lambda p: (not (p.get('circuit') or (p.get('league') != 'INTL' and team_id(p.get('team')))), -(p.get('g') or 0))) + DEB:
    w = who(p); l = (p.get('link') or p['name']).lower()
    if not w: continue
    q = first.setdefault(w, p)
    if (q.get('link') or q['name']).lower() == l or q['id'] == p['id']: continue
    SAME[l] = q; print('같은 사람:', p['name'], '→', q['name'])
    seenY[(q.get('link') or q['name']).lower()] = max(seenY.get((q.get('link') or q['name']).lower(), 0), seenY.get(l, 0)) or Y
    if p['id'] != q['id'] and age_of(who(q)[1]) <= 24:
        v = max(POT['players'].get(q['id'], 0), POT['players'].get(p['id'], 0), p.get('pot') or 0)
        if v: POT['players'][q['id']] = max(v, ATTR['players'][q['id']]['ovr'])
drop = lambda L: [p for p in L if (p.get('link') or p['name']).lower() not in SAME]
WORLD, CL, DEB = drop(WORLD), drop(CL), drop(DEB)

# ---------- 1군 선수 ----------
players, seen = [], set()
for p in WORLD:
    tid = TID.get(START.get(p['id'])) or team_id(p.get('team'))
    if not tid or p['role'] not in ('TOP', 'JGL', 'MID', 'BOT', 'SUP') or p['id'] in seen: continue
    seen.add(p['id'])
    a = ATTR['players'].get(p['id'], {})
    players.append({
        'id': p['id'], 'team': tid, 'name': re.sub(r' \(.*\)$', '', p['name']), **real_name(p),
        'role': p['role'], 'nation': p.get('nation'), 'birthdate': p.get('birth'),
        'contractEnd': max(contract_end(a.get('ovr'), age_of(p.get('birth'))), f'{Y + 1}-11-16' if seenY.get((p.get('link') or p['name']).lower(), Y) > Y else ''),
        'photo': p.get('photo'), 'sourcePage': p.get('link') or p['name'],
    })

# ---------- 코치 (tools/scrape/past-coaches.mjs, 능력치는 tools/coach-auto.py --past) ----------
COF = D('past', f'{Y}-coaches.json')
for i, c in enumerate(load(COF)['coaches'] if os.path.exists(COF) else []):
    tid = teamByName.get(c['team']) or teamBySp.get(c['team'])
    pid = f"{str(Y)[2:]}-{re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFKD', c['link']).lower()).strip('-')}"
    if not tid: print('코치 팀 없음:', c['team'], c['link']); continue
    if pid in seen: pid += '-coach'
    if pid in seen: continue
    seen.add(pid)
    players.append({'id': pid, 'team': tid, 'name': c['name'], 'realName': c.get('realName'), 'nativeName': c.get('nativeName'), 'role': 'COACH', 'nation': c.get('nation'),
                    'birthdate': c.get('birth'), 'contractEnd': f'{Y + (2 if c.get("head") else 1)}-11-16', 'photo': c.get('photo'), 'sourcePage': c['link'], **({'headCoach': True} if c.get('head') else {})})

# 감독 = 코칭스태프 첫 번째 (게임의 Manager.headCoach). 이름순이면 코치가 감독으로 나온다
#   위키에 헤드 코치가 둘이거나 없는 팀은 1~2월 합류 기록(RosterChanges)으로 고른다. DRX는 KIM이 2022-02-04에 떠나고 Ssong이 이어받았다
HEAD = {'kiwoom-drx': 'Ssong', 'bnk-fearx': 'Micro', 't1': 'Polt', '22-rogue': 'fredy122', 'bilibili-gaming': 'Dian', 'edward-gaming': 'Maokai', 'lgd-gaming': 'X1ri', '22-royal-never-give-up': 'KenZhu',
        'thundertalk-gaming': 'Heart', '22-evil-geniuses-na': 'Turtle', '22-immortals': 'Invert', '22-golden-guardians': 'Spookz'}
def boss(p):
    h = HEAD.get(p['team']); return p['name'] == h if h else bool(p.get('headCoach'))
co = [p for p in players if p['role'] == 'COACH']; players = [p for p in players if p['role'] != 'COACH'] + sorted(co, key=lambda p: not boss(p))

# ---------- 2군 ----------
SUFFIX = re.compile(r'\s+(Challengers|Youth Team|Youth|Academy|Young Generation|Esports Academy)$', re.I)
liveCl = {t['parent']: t for t in LIVE_CL.get('teams', []) if t.get('parent')}
clTeams, clPlayers, clId = [], [], {}
CL_PARENT = {  # 이름만으로는 1군을 알 수 없는 2군 (2022)
    'Royal Club': '22-royal-never-give-up', 'Joy Dream': '22-jd-gaming', 'Oh My Dream': '22-oh-my-god', 'LNG Academy': '22-lng-esports',
    'V5 87': '22-victory-five', 'CLG Academy': '22-counter-logic-gaming',
}
for p in CL:
    if p['team'] in clId: continue
    base = SUFFIX.sub('', p['team']).strip()
    par = TID.get(CL_PARENT.get(p['team'])) or teamByName.get(EM['teams'].get(p['team'])) or teamByName.get(base) or teamBySp.get(base)
    if not par:  # 'Weibo Gaming Youth Team' 같은 이름: 앞부분이 맞는 1군
        par = next((teamByName[n] for n in sorted(teamByName, key=len, reverse=True) if p['team'].startswith(n)), None)
    if not par: clId[p['team']] = None; continue
    lc = liveCl.get(par); same = lc and (p['team'] not in EM['teams'] or lc['name'] == p['team'])   # LEC 2군은 이름이 자주 바뀌어(G2 Arctic → G2 NORD) 같은 팀일 때만 지금 약칭 · 로고
    cid = (lc['id'] if lc else par + '-cl')
    clId[p['team']] = cid
    clTeams.append({'id': cid, 'name': p['team'], 'short': NEW[par]['short'] + '.C',   # 약칭 · 로고는 그해 1군에서 (지금 2군 것을 쓰면 KIWO · BFX.Y처럼 뒤에 바뀐 이름이 나온다)
                    'logo': NEW[par]['logo'], 'sourcePage': p['team'], 'parent': par, 'circuit': p['circuit']})
def cl_end(p):
    # 2군 계약: 실제로 다음 해에도 뛴 선수는 최소 1년 더, 20세 이하 유망주는 2년 (예전에는 전원 그해 만료라 스토브에 한꺼번에 풀렸다)
    ly = seenY.get((p.get('link') or p['name']).lower(), Y)
    if ly <= Y: return f'{Y}-11-16'
    a = age_of(p.get('birthdate'))
    return f'{Y + (2 if a is not None and a <= 20 else 1)}-11-16'


for p in CL:
    cid = clId.get(p['team'])
    if not cid or p['id'] in seen or p['role'] not in ('TOP', 'JGL', 'MID', 'BOT', 'SUP'): continue
    seen.add(p['id'])
    clPlayers.append({'id': p['id'], 'team': cid, 'name': re.sub(r' \(.*\)$', '', p['name']), **real_name(p),
                      'role': p['role'], 'nation': p.get('nation'), 'birthdate': p.get('birthdate'),
                      'contractEnd': cl_end(p), 'photo': None, 'sourcePage': p.get('link') or p['name']})

# ---------- 수집 뒤에 명단에 더해진 1군 선수: 챔피언 기록 · 경력 채우기 (다시 수집하면 그 값이 우선) ----------
PF, CF = os.path.join(OUT, 'champion-pools.json'), os.path.join(OUT, 'careers.json')
if os.path.exists(PF):
    PO = load(PF); W1 = {p['id']: p for p in WORLD}; n = 0
    for q in players:
        if q['role'] == 'COACH' or PO['pools'].get(q['id']) or not W1[q['id']].get('champs'): continue
        PO['pools'][q['id']] = [{**{k: c[k] for k in ('c', 'g', 'w', 'k', 'd', 'a')}, 'g26': c['g']} for c in W1[q['id']]['champs']]; n += 1   # 이전 기록이 없으면 그해 기록으로
    if n: json.dump(PO, open(PF, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); print('챔피언 기록 채움', n)
if os.path.exists(CF):
    CA, LC = load(CF), load(D('careers.json')); n = 0
    liveId = {q['sourcePage'].lower(): q['id'] for q in load(D('players.json'))['players'] + LIVE_CL.get('players', []) if q.get('sourcePage')}
    for q in players:
        rows = [x for x in LC['teams'].get(liveId.get(q['sourcePage'].lower()), []) if x.get('from') and x['from'] < f'{Y}-01-01']
        if q['role'] == 'COACH' or q['id'] in CA['teams'] or not rows: continue
        CA['teams'][q['id']] = [{**x, 'team': x.get('team') or team_id(x.get('name')), 'to': x['to'] if x.get('to') and x['to'] < f'{Y}-01-01' else None} for x in rows]; n += 1
    if n: json.dump(CA, open(CF, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); print('경력 채움', n)

meta = {'source': f'LM27 레거시 {Y} (tools/past-build.py)', 'season': str(Y), 'legacy': Y}
dump('teams.json', {'meta': meta, 'teams': teams})
dump('players.json', {'meta': meta, 'players': players})
dump('cl.json', {'meta': meta, 'teams': clTeams, 'players': clPlayers})

# ---------- 능력치 · 잠재력 ----------
sheet = {k: {x: v[x] for x in ('t', 'o', 'm', 's', 'ovr')} for k, v in ATTR['players'].items()}
dump('attributes-auto-v2.json', {'_note': f'레거시 {Y} 능력치 ({Y}-attrs.json)', 'scale': ATTR.get('scale'), 'players': sheet})
dump('attributes-auto.json', {'_note': f'레거시 {Y} 능력치', 'scale': ATTR.get('scale'), 'players': sheet})
dump('attributes.json', {'players': {}})
dump('potential.json', {'_note': f'레거시 {Y}: 실제 커리어 정점 (past-peak.py)', 'rand': POT.get('rand', 2), 'players': POT['players']})

# ---------- 일정: 364일 당김 + baseYear−1 ----------
def tok(s):
    if not s or not s.startswith('T:'): return s
    return 'T:' + TID.get(s[2:], s[2:])


def shift(s):
    if not s: return s
    d = datetime.datetime.fromisoformat(s.replace('Z', '+00:00')) if 'T' in s else datetime.date.fromisoformat(s)
    d -= datetime.timedelta(days=364)
    return d.strftime('%Y-%m-%dT%H:%M:%SZ') if 'T' in s else d.isoformat()


INTL = load(D('past', f'{Y}-intl.json'))


def rr(teams, rounds):
    # 원형 방식 리그 일정: 라운드마다 모든 팀이 한 번씩. rounds=2면 진영을 바꿔 한 번 더
    t = list(teams) + ([None] if len(teams) % 2 else [])
    n, out = len(t), []
    for r in range(n - 1):
        out.append([(t[i], t[n - 1 - i]) for i in range(n // 2) if t[i] and t[n - 1 - i]])
        t = [t[0], t[-1]] + t[1:-1]
    return out + [[(b, a) for a, b in rd] for rd in out] if rounds == 2 else out


def intl_slots(e):
    # 국제대회: 경기마다 x = 단계 · 자리 (js/legacy.js가 팀을 채운다). a · b는 비워 둔다
    cfg = INTL.get(e['id'])
    if not cfg: return e['slots']
    st = {x['id']: x for x in cfg['stages']}
    g = st['groups']; G = sorted(g['groups'])
    rounds = {k: rr(g['groups'][k], g.get('rounds', 2)) for k in G}
    out = []
    if e['id'] == 'msi':
        # 조별 리그 6일: 하루에 조마다 한 라운드 (실제 날의 앞 슬롯 시각을 쓴다)
        days = {}
        for x in e['slots']:
            if x['tab'].startswith('Groups'): days.setdefault(x['tab'], []).append(x)
        for d, (tab, L) in enumerate(days.items()):
            pairs = [(k, a, b) for k in G for a, b in rounds[k][d]]
            out += [{**L[i], 'a': None, 'b': None, 'x': {'st': 'g', 'g': k, 'a': a, 'b': b}} for i, (k, a, b) in enumerate(pairs)]
        rum = st['rumble']; rds = rr(rum['teams'], rum.get('rounds', 2))
        R = [x for x in e['slots'] if x['tab'].startswith('Rumble')]
        pairs = [p for rd in rds for p in rd]
        out += [{**R[i], 'x': {'st': 'r', 'a': a, 'b': b}} for i, (a, b) in enumerate(pairs)]
    else:
        # 월즈: Day 1~4 = A~D조 첫 바퀴, Day 5~8 = 둘째 바퀴 (조마다 하루 6경기). 순위 결정전은 치르지 않는다
        for x in e['slots']:
            m = re.match(r'^Day (\d+)$', x['tab'])
            if not m: continue
            k = int(m.group(1)) - 1; grp = G[k % 4]; half = k // 4
            L = [p for rd in rounds[grp][half * 3:half * 3 + 3] for p in rd]
            i = sum(1 for y in out if y['tab'] == x['tab'])
            a, b = L[i]
            out.append({**x, 'x': {'st': 'g', 'g': grp, 'a': a, 'b': b}})
    K = [x for x in e['slots'] if x['tab'] in ('Quarterfinals', 'Semifinals', 'Finals')]
    out += [{**x, 'x': {'st': 'k', 'i': i}} for i, x in enumerate(K)]
    return sorted(out, key=lambda x: x['t'])


ev = []
for e in SEASON['events']:
    if e['id'] in INTL: e = {**e, 'slots': intl_slots(e)}
    e = {**e, 'start': shift(e['start']), 'end': shift(e['end']),
         'slots': [{**s, 't': shift(s.get('t')), 'a': tok(s.get('a')), 'b': tok(s.get('b'))} for s in e['slots']]}
    ev.append(e)
LCK_SEED = ['t1', 'gen-g', 'dplus-kia', 'kt-rolster', 'hanwha-life-esports', 'kiwoom-drx', 'dn-soopers', 'nongshim-redforce', 'bnk-fearx', 'hanjin-brion']
dump('season-template.json', {'meta': {**SEASON['meta'], 'baseYear': Y - 1, 'realYear': Y, 'shift': -364, 'seeds': {'LCK': LCK_SEED}}, 'events': ev})
# 국제대회 토너먼트: 앞 단계 순위 자리(S1 · A1 …)와 승자(W0) — 자리는 js/legacy.js가 채운다
KO = {k: {'m': [x for x in v['stages'] if x['type'] == 'ko'][0]['m'], 'intl': True} for k, v in INTL.items() if isinstance(v, dict) and 'stages' in v}
dump('brackets.json', {'year': Y, 'brackets': {**BR['brackets'], **KO}})
dump('intl.json', {k: v for k, v in INTL.items() if isinstance(v, dict) and 'stages' in v})

# ---------- 평판 · 팀 성향 · 기타 ----------
rep = load(D('reputation.json'))
REP = {'t1': 100, 'gen-g': 95, 'dplus-kia': 92, 'kt-rolster': 75, 'hanwha-life-esports': 72, 'kiwoom-drx': 70,
       'dn-soopers': 62, 'nongshim-redforce': 60, 'bnk-fearx': 58, 'hanjin-brion': 50}   # 검토표 '팀' 탭 (2022 LCK)
CAP = {'t1': 5, 'gen-g': 5, 'dplus-kia': 4, 'kt-rolster': 4, 'hanwha-life-esports': 5, 'kiwoom-drx': 2,
       'dn-soopers': 3, 'nongshim-redforce': 3, 'bnk-fearx': 3, 'hanjin-brion': 1}
teamsRep = {t['id']: REP.get(t['id'], rep['teams'].get(t['id'], 50)) for t in teams}
dump('reputation.json', {**rep, '_note': f'레거시 {Y}: 지금 평판 설정 + {Y} 팀 평판', 'teams': teamsRep, 'players': {}, 'adjust': {},
                         'icon': ['22-faker'], 'franchise': {**rep.get('franchise', {}), 'asOf': f'{Y}-01-01'}})
dump('reputation-auto.json', {'players': {}})
dump('tenures.json', {'join': {}})   # 선수 평판 · 입단일은 tools/past-rep.py가 채운다 (이 도구 다음에 꼭 실행)
# 팀 색깔 태그: 그해 기록으로 (같은 리그 팀끼리 비교해 가장 두드러진 두 가지)
def team_tags():
    by = {}
    for r in load(D('past', f'{Y}-stats.json'))['players']:
        tid = teamByName.get(r['team']) or teamBySp.get(r['team'])
        if tid and r['lvl'] == 'first' and r['min']: 
            c = by.setdefault(tid, {}).get(r['role'])
            if not c or r['g'] > c['g']: by[tid][r['role']] = r
    M = {}
    for role in ('TOP', 'JGL', 'MID', 'BOT', 'SUP'):   # 포지션을 옮겨 빈 자리: 모든 팀 합계(평균)로 채워 그 포지션은 두드러지지 않게
        L = [R[role] for R in by.values() if role in R]; avg = {k: sum(x[k] for x in L) for k in ('g', 'w', 'k', 'd', 'a', 'cs', 'gold', 'dmg', 'vs', 'min', 'tk')}
        for R in by.values():
            if role not in R:
                f = max(x['min'] for x in R.values()) / avg['min']; R[role] = {k: v * f for k, v in avg.items()}
    for tid, R in by.items():
        pm = lambda role, k: R[role][k] / R[role]['min']
        dmg, gold = sum(pm(x, 'dmg') for x in R), sum(pm(x, 'gold') for x in R)
        car = lambda role: pm(role, 'dmg') / dmg + pm(role, 'gold') / gold
        kp = lambda role: (R[role]['k'] + R[role]['a']) / max(1, R[role]['tk'])
        P = list(R.values()); mn = sum(x['min'] for x in P); length = mn / sum(x['g'] for x in P); wr = sum(x['w'] for x in P) / sum(x['g'] for x in P)
        kills, deaths = sum(x['tk'] for x in P) / mn, sum(x['d'] for x in P) / mn * 5
        M[tid] = {'탑 캐리': car('TOP'), '바텀 캐리': car('BOT'), '미드-정글 연계': kp('MID') + kp('JGL') + car('MID') * .5, '시야 장악': sum(pm(x, 'vs') for x in R),
                  '한타 지향': kills + deaths, '초반 주도': kills * 2 + wr * .5 - length / 60, '후반 집중': length, '운영 중심': wr - deaths, '스플릿 운영': pm('TOP', 'cs') - kp('TOP') * 3}
    lg = {t['id']: t['league'] for t in teams}; out = {}
    for tid, m in M.items():
        z = {}
        for k in m:
            v = [M[x][k] for x in M if lg[x] == lg[tid]]; mu = sum(v) / len(v); sd = (sum((a - mu) ** 2 for a in v) / len(v)) ** .5 or 1
            z[k] = (m[k] - mu) / sd
        top = sorted(z, key=lambda k: -z[k]); pick = [top[0]]
        for k in top[1:]:
            if {pick[0], k} not in ({'초반 주도', '후반 집중'}, {'한타 지향', '운영 중심'}, {'탑 캐리', '스플릿 운영'}): pick.append(k); break
        out[tid] = pick
    return out
TAGS = team_tags()
ov = load(D('overrides.json'))
dump('overrides.json', {'_note': f'레거시 {Y}', 'teams': {sp: ({**v, **({'fin': CAP[t['id']]} if t['id'] in CAP else {}), **({'tags': TAGS[t['id']]} if t['id'] in TAGS else {})})
                                                        for t in teams for sp, v in [(t['sourcePage'], ov['teams'].get(t['sourcePage'], {}))]}})

# ---------- 신인 등장 (past-debuts.py) ----------
liveTeams = {t['id']: t for t in LIVE_T}
clIds = {c['id']: c['parent'] for c in clTeams}
liveClParent = {t['id']: t.get('parent') for t in LIVE_CL.get('teams', [])}
ourIds = {t['id'] for t in teams}


ALIAS = {  # 이름이 바뀌었거나 2군 이름이 다른 구단 → 2022 구단
    'Royal Club': '22-royal-never-give-up', 'Joy Dream': '22-jd-gaming', 'LNG Academy': '22-lng-esports', 'Oh My Dream': '22-oh-my-god',
    'Nongshim Esports Academy': '22-nongshim-redforce', 'BRION Challengers': '22-fredit-brion', 'OKSavingsBank BRION Challengers': '22-fredit-brion',
    'FearX': '22-liiv-sandbox', 'FearX Youth': '22-liiv-sandbox', 'MAD Lions KOI': '22-mad-lions', 'KOI (Spanish Team)': '22-mad-lions',
    'Team Heretics': '22-misfits-gaming', 'Karmine Corp': '22-astralis', 'GIANTX': '22-excel-esports', 'Natus Vincere': '22-rogue',
    'Shopify Rebellion': '22-tsm', 'Ninjas in Pyjamas.CN': '22-victory-five', 'NRG': '22-counter-logic-gaming', 'DN Freecs': '22-kwangdong-freecs', 'DN Freecs Challengers': '22-kwangdong-freecs',
    'Movistar KOI': '22-mad-lions', 'LYON (2024 American Team)': '22-immortals', 'Disguised': '22-counter-logic-gaming', 'Dplus Kia': '22-dwg-kia', 'Dplus Kia Challengers': '22-dwg-kia',
    'BNK FEARX': '22-liiv-sandbox', 'BNK FEARX Youth': '22-liiv-sandbox', 'OKSavingsBank BRION': '22-fredit-brion', 'BRION': '22-fredit-brion', 'Shifters': '22-team-bds', 'Sentinels': '22-100-thieves',
}
# 2023년 LEC의 KOI는 로그가 이름을 바꾼 팀 (2024년부터의 KOI는 매드 라이온즈 쪽)
YEAR_ALIAS = {(2023, 'KOI (Spanish Team)'): '22-rogue'}
# 지금 게임의 팀 id → 그 자리를 이어받은 2022 구단
LIVE_ID = {'ninjas-in-pyjamas-cn': '22-victory-five', 'giantx': '22-excel-esports', 'karmine-corp': '22-astralis', 'movistar-koi': '22-mad-lions', 'natus-vincere': '22-rogue', 'shifters': '22-team-bds',
           'team-heretics': '22-misfits-gaming', 'shopify-rebellion': '22-tsm', 'lyon-2024-american-team': '22-immortals', 'disguised': '22-counter-logic-gaming', 'sentinels': '22-100-thieves'}
heir = lambda tid: tid if tid in ourIds else TID.get(LIVE_ID.get(tid))
MAJOR = {'LCK', 'LPL', 'LEC', 'LCS'}
allNames = {**{n: teamByName[n] for n in teamByName}, **{t['name']: t['id'] for t in LIVE_T if t['id'] in ourIds}}


def deb_team(d):
    return map_team(d.get('team') or '', d.get('league'), d.get('teamId'), d.get('year'))


def map_team(nm, league, tid=None, yy=None):
    # 실제 팀 이름 → 게임 팀 (1군 id 또는 2군). 게임에 없는 팀(LDL 독립 팀 등)이면 None
    lv = 'first' if league in MAJOR else 'cl'
    if heir(tid): return heir(tid), lv
    if (int(yy or 0), nm) in YEAR_ALIAS: return TID[YEAR_ALIAS[(int(yy), nm)]], lv
    if tid in clIds: return clIds[tid], 'cl'
    if tid and heir(liveClParent.get(tid)): return heir(liveClParent[tid]), 'cl'
    if nm in ALIAS: return TID[ALIAS[nm]], lv
    if nm in EM['teams']: return teamByName[EM['teams'][nm]], 'cl'
    base = SUFFIX.sub('', nm).strip()
    for cand in (nm, base):
        if cand in allNames: return allNames[cand], lv
    for n in sorted(allNames, key=len, reverse=True):   # 'Bilibili Gaming Junior' → Bilibili Gaming
        if nm.startswith(n + ' ') or nm.startswith(n + '.'): return allNames[n], lv
    return None, lv


debuts, nofit = [], 0
for d in DEB:
    tid, lv = deb_team(d)
    if not tid: nofit += 1
    debuts.append({'id': d['id'], 'name': re.sub(r' \([^)]*\)$', '', d['name']), 'realName': d.get('realName'), 'nativeName': d.get('nativeName'), 'nation': d.get('nation'),
                   'birthdate': d.get('birth'), 'role': d['role'], 'join': d['join'], 'team': tid, 'lvl': lv if tid else None,
                   'ovr': d['ovr'], 'pot': d.get('pot'), 'last': max(int(str(k)[:4]) for k in (d.get('path') or {str(d['year']): 0}))})
# ---------- 실제 이적: 해마다 실제 소속 (스토브리그 때 AI 팀 선수를 그 팀으로) ----------
moves = {}
for yy in range(Y + 1, 2026):
    f = D('past', f'{yy}-stats.json')
    if not os.path.exists(f): continue
    best = {}
    for r in year_rows(yy, load(f)['players']):   # 한 해에 여러 팀이면 가장 많이 뛴 팀
        k = r['link'].lower()
        if k not in best or r.get('g', 0) > best[k].get('g', 0): best[k] = r
    for k, r in best.items():
        tid, lv = map_team(r.get('team') or '', r.get('league'), None, yy)
        moves.setdefault(k, {})[str(yy)] = (tid + (':cl' if lv == 'cl' else '')) if tid else None
liveP = load(D('players.json'))['players']
for q in liveP:
    if q.get('role') != 'COACH' and q.get('sourcePage') and heir(q.get('team')): moves.setdefault(q['sourcePage'].lower(), {})['2026'] = heir(q['team'])
for q in LIVE_CL.get('players', []):
    par = heir(liveClParent.get(q.get('team')))
    if q.get('role') != 'COACH' and q.get('sourcePage') and par: moves.setdefault(q['sourcePage'].lower(), {}).setdefault('2026', par + ':cl')
for k, q in SAME.items():   # 닉네임을 바꾼 뒤의 소속
    for yy, t in moves.pop(k, {}).items(): moves.setdefault((q.get('link') or q['name']).lower(), {}).setdefault(yy, t)
PLAY = [q for q in players if q['role'] != 'COACH'] + clPlayers   # 코치 빼고
idByLink = {(q.get('sourcePage') or '').lower(): q['id'] for q in PLAY}
idByLink.update({(d.get('link') or '').lower(): d['id'] for d in DEB})
# 게임에 없는 독립 2군 팀에서 시작한 선수: 시작 명단에 자리가 없으므로, 실제로 게임 팀에 들어간 해에 신인으로 나온다 (신인 등장표에는 '이미 있던 선수'라 빠져 있다)
for q in CL:
    k = (q.get('link') or q['name']).lower()
    yy = next((y for y in sorted(moves.get(k, {})) if moves[k][y]), None)
    if clId.get(q['team']) or q['id'] in seen or k in idByLink or not yy or q['role'] not in ('TOP', 'JGL', 'MID', 'BOT', 'SUP'): continue
    seen.add(q['id']); idByLink[k] = q['id']; tid = moves[k][yy]
    path = (POT['detail'].get(q['id']) or {}).get('path', {}); ovr = next((v for y, v in path.items() if y[:4] == yy), None) or path.get(str(Y)) or ATTR['players'][q['id']]['ovr']
    debuts.append({'id': q['id'], 'name': re.sub(r' \(.*\)$', '', q['name']), **real_name(q), 'nation': q.get('nation'), 'birthdate': q.get('birthdate'), 'role': q['role'],
                   'join': f'{yy}-01-01', 'team': tid.split(':')[0], 'lvl': 'cl' if tid.endswith(':cl') else 'first', 'ovr': ovr, 'pot': max(ovr, POT['players'].get(q['id']) or ovr), 'last': seenY.get(k, int(yy))})
    print('독립 2군 출신 신인', q['name'], yy, tid, ovr, debuts[-1]['pot'])
debuts.sort(key=lambda d: d['join'])
mvOut = {idByLink[k]: v for k, v in moves.items() if k in idByLink}
dump('moves.json', {'_note': f'레거시 {Y}: 선수별 해마다 실제 소속 (게임 팀 id, 2군은 :cl, 게임에 없는 팀은 null). 그 해 스토브리그 때 AI 팀 선수를 옮긴다', 'moves': mvOut})

dump('debuts.json', {'_note': f'레거시 {Y}: 실제 데뷔 시점에 나오는 선수 (tools/past-debuts.py). team = 게임 팀 id(없으면 FA), lvl first/cl, last = 실제 마지막 활동 해', 'players': debuts})

# ---------- 실제 은퇴 시점: 그해 이후 기록이 없는 선수는 그 시즌을 끝으로 떠난다 ----------
last = {}
for q in PLAY:
    ly = seenY.get((q.get('sourcePage') or '').lower(), Y)
    if ly < 2026: last[q['id']] = ly
last.update({d['id']: d['last'] for d in debuts if d['last'] < 2026})
dump('retire.json', {'_note': f'레거시 {Y}: 선수별 실제 마지막 활동 해 (4대 리그 · 2군 기록 기준). 그 시즌 결산 때 은퇴(다른 지역으로 떠남 포함). 없으면 2026년 이후까지 활동', 'last': last})

# ---------- 병역: 지금 게임 기록(면제 · 군필)을 같은 선수에게 ----------
liveBySp = {}
for q in load(D('players.json'))['players'] + LIVE_CL.get('players', []):
    if q.get('sourcePage'): liveBySp.setdefault(q['id'], q['sourcePage'].lower())
oursBySp = {(q.get('sourcePage') or '').lower(): q['id'] for q in PLAY}
oursBySp.update({(d.get('link') or '').lower(): d['id'] for d in DEB})
cus = load(D('custom.json')); mil = cus.get('military', {})
mp = lambda lid: oursBySp.get(liveBySp.get(lid, lid.lower()))
milOut = {'_note': f'레거시 {Y}: 지금 게임의 면제 · 군필 기록을 같은 선수에게 (실제 역사대로 면제받는다고 본다)',
          'exempt': [x for x in map(mp, mil.get('exempt', [])) if x], 'served': [],   # 군필은 그해 기준으로는 아직 (지금 게임의 Deft 등)
          'exemptNew': [x for x in map(mp, mil.get('exemptNew', [])) if x],
          'why': {mp(k): v for k, v in mil.get('why', {}).items() if mp(k) and mp(k) in set(map(mp, mil.get('exempt', [])))}}

dump('custom.json', {'_note': f'레거시 {Y}', 'freeAgents': [], 'military': milOut, 'stars': {}, 'roles': {}})
if not os.path.exists(os.path.join(OUT, 'loyalty.json')): dump('loyalty.json', {'players': {}})   # tools/loyalty.py <연도>가 채운다

# ---------- 스폰서: 이름이 바뀐 LCK 구단은 지금 모기업 스폰서를 빼고 그해 메인 스폰서를 앞에 ----------
sp = load(D('sponsors.json'))
TITLE = {'dplus-kia': ('KIA', r'^$'), 'bnk-fearx': ('KB Kookmin Bank Liiv', r'BNK|SOOP|FEARX'), 'dn-soopers': ('Kwangdong Pharmaceutical', r'SOOP|DN '),
         'hanjin-brion': ('Fredit', r'Hanjin|HANJIN'), 'kiwoom-drx': (None, r'Kiwoom')}
spT = {}
for t in teams:
    v = sp['teams'].get(t['id'])
    if not v: continue
    L = v.get('sponsors', [])
    if t['id'] in TITLE:
        nm, drop = TITLE[t['id']]
        L = ([{'name': nm}] if nm else []) + [x for x in L if not re.search(drop, str(x.get('name', ''))) or drop == r'^$']
    spT[t['id']] = {**v, 'team': t['name'], 'sponsors': L}
# 그다음 tools/scrape/past-sponsors.mjs가 그해 위키 문서의 명단으로 바꾼다 (꼭 실행)
dump('sponsors.json', {'meta': {**sp.get('meta', {}), 'note': f'레거시 {Y}: 지금 스폰서 명단을 바탕으로, 이름이 바뀐 구단만 그해 메인 스폰서로'}, 'teams': spT})

tr = load(D('traits.json'))
tg = load(D('past', f'{Y}-traits.json'))
defs = tr.get('traits', []) + tg.get('traits', [])   # 그해에만 있는 전용 특성(소년 만화 …)은 지금 게임 목록에 없어 여기서 더한다
unknown = {x for v in tg['give'].values() for x in v} - {x['id'] for x in defs}
if unknown: raise SystemExit(f'정의가 없는 특성: {sorted(unknown)}')   # 예전에는 조용히 빠졌다
dump('traits.json', {**tr, 'giveAll': True, 'traits': defs, 'give': tg['give']})

lostCl = sorted({q['team'] for q in CL if not clId.get(q['team'])}); print('1군이 없는 2군 팀(독립):', lostCl)
print(f'레거시 {Y}: 팀 {len(teams)} · 1군 {len(players)} · 2군 팀 {len(clTeams)} · 2군 {len(clPlayers)} · 일정 {len(ev)}개 대회')
print('팀 id:', {k: v for k, v in TID.items() if not v.startswith('22-')})
miss = [p['id'] for p in PLAY if p['id'] not in sheet]
print('능력치 없는 선수', len(miss), miss[:10])
print(f'실제 이적 기록 {len(mvOut)}명')
print(f'신인 {len(debuts)}명 (팀 없음 {nofit}) · 은퇴 시점 {len(last)}명 · 병역 면제 {len(milOut["exempt"])} 군필 {len(milOut["served"])}')
