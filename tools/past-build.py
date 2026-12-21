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
"""
import json, os, re, datetime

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
for t in PT:
    lt = liveById.get(MANUAL.get(t['id'])) or bySp.get(t['sourcePage']) or byName.get(t['name'])
    nid = lt['id'] if lt else t['id']
    TID[t['id']] = nid
    teams.append({
        'id': nid, 'league': t['league'], 'name': t['name'], 'short': t.get('short') or t['name'][:3].upper(),
        'city': (lt or {}).get('city', ''),
        'logo': t.get('logo') or (lt or {}).get('logo'),
        'photo': None,
        # overrides.json(색 · 재정 · 성향)는 sourcePage로 찾으므로 같은 구단은 지금 페이지 이름을 쓴다
        'sourcePage': (lt or {}).get('sourcePage') or t['sourcePage'],
        'rosterFrom': f'{Y} 레거시',
    })
teamByName = {t['name']: TID[t['id']] for t in PT}
teamBySp = {t['sourcePage']: TID[t['id']] for t in PT}
NEW = {t['id']: t for t in teams}


def contract_end(ovr, age):
    # 계약 만료 추정: 잘하고 어린 선수일수록 길게 (시즌 종료일 11-16)
    n = 2 if (ovr or 0) >= 85 and (age or 30) <= 24 else 1 if (ovr or 0) >= 78 else 0
    return f'{Y + n}-11-16'


def age_of(b):
    if not b: return None
    y, m, d = map(int, b[:10].split('-'))
    return Y - y - ((1, 1) < (m, d))


# ---------- 1군 선수 ----------
players, seen = [], set()
for p in WORLD:
    tid = teamByName.get(p.get('team'))
    if not tid or p['role'] not in ('TOP', 'JGL', 'MID', 'BOT', 'SUP') or p['id'] in seen: continue
    seen.add(p['id'])
    a = ATTR['players'].get(p['id'], {})
    players.append({
        'id': p['id'], 'team': tid, 'name': p['name'], 'realName': p.get('realName'), 'nativeName': p.get('nativeName'),
        'role': p['role'], 'nation': p.get('nation'), 'birthdate': p.get('birth'),
        'contractEnd': contract_end(a.get('ovr'), age_of(p.get('birth'))),
        'photo': p.get('photo'), 'sourcePage': p.get('link') or p['name'],
    })

# ---------- 2군 ----------
SUFFIX = re.compile(r'\s+(Challengers|Youth Team|Youth|Academy|Young Generation|Esports Academy)$', re.I)
liveCl = {t['parent']: t for t in LIVE_CL.get('teams', []) if t.get('parent')}
clTeams, clPlayers, clId = [], [], {}
for p in CL:
    if p['team'] in clId: continue
    base = SUFFIX.sub('', p['team']).strip()
    par = teamByName.get(base) or teamBySp.get(base)
    if not par:  # 'Weibo Gaming Youth Team' 같은 이름: 앞부분이 맞는 1군
        par = next((teamByName[n] for n in sorted(teamByName, key=len, reverse=True) if p['team'].startswith(n)), None)
    if not par: clId[p['team']] = None; continue
    lc = liveCl.get(par)
    cid = (lc['id'] if lc else par + '-cl')
    clId[p['team']] = cid
    clTeams.append({'id': cid, 'name': p['team'], 'short': (lc or {}).get('short') or NEW[par]['short'] + '.C',
                    'logo': (lc or {}).get('logo') or NEW[par]['logo'], 'sourcePage': p['team'], 'parent': par, 'circuit': p['circuit']})
for p in CL:
    cid = clId.get(p['team'])
    if not cid or p['id'] in seen or p['role'] not in ('TOP', 'JGL', 'MID', 'BOT', 'SUP'): continue
    seen.add(p['id'])
    clPlayers.append({'id': p['id'], 'team': cid, 'name': p['name'], 'realName': p.get('realName'), 'nativeName': p.get('nativeName'),
                      'role': p['role'], 'nation': p.get('nation'), 'birthdate': p.get('birthdate'),
                      'contractEnd': f'{Y}-11-16', 'photo': None, 'sourcePage': p.get('link') or p['name']})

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


ev = []
for e in SEASON['events']:
    e = {**e, 'start': shift(e['start']), 'end': shift(e['end']),
         'slots': [{**s, 't': shift(s.get('t')), 'a': tok(s.get('a')), 'b': tok(s.get('b'))} for s in e['slots']]}
    ev.append(e)
LCK_SEED = ['t1', 'gen-g', 'dplus-kia', 'kt-rolster', 'hanwha-life-esports', 'kiwoom-drx', 'dn-soopers', 'nongshim-redforce', 'bnk-fearx', 'hanjin-brion']
dump('season-template.json', {'meta': {**SEASON['meta'], 'baseYear': Y - 1, 'realYear': Y, 'shift': -364, 'seeds': {'LCK': LCK_SEED}}, 'events': ev})
dump('brackets.json', {'year': Y, 'brackets': BR['brackets']})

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
dump('tenures.json', {'join': {}})
ov = load(D('overrides.json'))
dump('overrides.json', {'_note': f'레거시 {Y}', 'teams': {sp: ({**v, 'fin': CAP[t['id']]} if t['id'] in CAP else v)
                                                        for t in teams for sp, v in [(t['sourcePage'], ov['teams'].get(t['sourcePage'], {}))]}})
dump('custom.json', {'_note': f'레거시 {Y}', 'freeAgents': [], 'military': {}, 'stars': {}, 'roles': {}})
dump('loyalty.json', {'players': {}})
tr = load(D('traits.json'))
known = {x['id'] for x in tr.get('traits', [])}
tg = load(D('past', f'{Y}-traits.json'))['give']
dump('traits.json', {**tr, 'give': {k: [x for x in v if x in known] for k, v in tg.items() if any(x in known for x in v)}})

print(f'레거시 {Y}: 팀 {len(teams)} · 1군 {len(players)} · 2군 팀 {len(clTeams)} · 2군 {len(clPlayers)} · 일정 {len(ev)}개 대회')
print('팀 id:', {k: v for k, v in TID.items() if not v.startswith('22-')})
miss = [p['id'] for p in players + clPlayers if p['id'] not in sheet]
print('능력치 없는 선수', len(miss), miss[:10])
