# 과거 시즌 신인 등장표 → data/past/{YEAR}-debuts.json
#   신인 = 시작 연도({YEAR}) 자료(1군 · 2군 기록, 로스터)에 없고, 그 뒤 해에 처음 나온 선수
#     2023~2025: data/past/{해}-stats.json (1군 LCK · LPL · LEC · LCS, 2군 LCK CL · LDL · NA Academy)
#     2026: 지금 게임 선수(data/players.json · cl.json) 중 그 전 해 기록에 없는 선수
#   첫 OVR = 데뷔 해 기록 OVR ({YEAR} 눈금, tools/past-peak.py 와 같은 식). 2026 데뷔는 지금 게임 OVR
#   잠재력 = 실제 커리어 정점 (데뷔 해 · 그 뒤 해 기록 OVR · 지금 게임 OVR 중 최고, 10경기 미만 해는 뺌)
#     2026 데뷔는 지금 게임 잠재력(data/potential.json)의 성장 폭을 LIVE_K(.75)배로 줄여 쓴다, 없으면 비워 두고 게임이 지금처럼 굴린다
#     데뷔 해 1월 1일 기준 25세 이상이면 잠재력 없음(성장 없음). 생년월일 없으면 기록만 본다
#   등장 시점: 데뷔 해 첫 경기가 1~4월이면 그해 1월 1일(스프링 전), 5월 이후면 6월 1일(서머 전)
#   from: 'rookie'(프로 첫 경기가 데뷔 해) / 'other'(그 전에 다른 리그 · 지역에서 뛰었거나 복귀)
# 실행: YEAR=2022 python3 tools/past-debuts.py --cand   (후보 목록)
#       YEAR=2022 node tools/scrape/past-debuts.mjs      (생일 · 첫 경기 날짜)
#       YEAR=2022 python3 tools/past-debuts.py           (등장표)
import json, os, re, sys, importlib.util
from collections import Counter

HERE = os.path.dirname(__file__)
spec = importlib.util.spec_from_file_location('past_peak', os.path.join(HERE, 'past-peak.py'))
pk = importlib.util.module_from_spec(spec); spec.loader.exec_module(pk)
Y, PD, ROOT, J = pk.Y, pk.PD, pk.ROOT, pk.J
LAST = pk.LIVE_YEAR   # 2026 = 지금 게임 자료
ROLES = {'TOP', 'JGL', 'MID', 'BOT', 'SUP'}
LIVE_K = .75   # 2026 데뷔 잠재력 성장 폭 비율

world = {s['link'].lower() for s in J(os.path.join(PD, f'{Y}-stats.json'))['players']}
for f in (f'{Y}.json', f'{Y}-cl.json'):
    world |= {(p.get('link') or '').lower() for p in J(os.path.join(PD, f))['players']} - {''}

# 지금 게임 자료는 링크가 Leaguepedia와 다르게 적힌 경우가 있어(예: 'Thanatos' ↔ 'Thanatos (Park Seung-kyu)') 이름 + 포지션으로도 거른다
bare = lambda s: re.sub(r'\s*\(.*\)$', '', s or '').strip().lower()
WORLD_NR = set()
for f in (f'{Y}.json', f'{Y}-cl.json'):
    WORLD_NR |= {(bare(p.get('link') or p.get('name')), p.get('role')) for p in J(os.path.join(PD, f))['players']}
cand = {}
for y in range(Y + 1, LAST):
    for s in J(os.path.join(PD, f'{y}-stats.json'))['players']:
        l = s['link'].lower()
        if l in world or l in cand or s.get('role') not in ROLES: continue
        cand[l] = {'link': s['link'], 'year': y, 'team': s['team'], 'league': s['league'], 'lvl': s['lvl'], 'role': s['role'], 'g': s['g']}
TEAMS = {t['id']: t for t in J(os.path.join(ROOT, 'teams.json'))['teams']}
CLT = {t['id']: t for t in J(os.path.join(ROOT, 'cl.json'))['teams']}
OUR_CL = {'LCK Challengers League': 'LCK Challengers League', 'LoL Development League': 'LoL Development League', 'WSCI-LPL Regional Qualifier': 'LoL Development League'}   # 시작 연도 자료와 같은 범위 (유럽 2군은 2022 자료에도 없어 뺀다)
LIVE = {}
for f, lvl in (('players.json', 'first'), ('cl.json', 'cl')):
    for p in J(os.path.join(ROOT, f))['players']:
        role = (p.get('role') or '').split(',')[0].upper().replace('SUPPORT', 'SUP')
        l = (p.get('sourcePage') or '').lower()
        if role not in ROLES or not l: continue
        LIVE[l] = p
        if l in world or l in cand: continue
        if any((bare(l), role) in WORLD_NR for _ in [0]) or any(bare(c['link']) == bare(l) and c['role'] == role for c in cand.values()): continue
        t = TEAMS.get(p.get('team')) or {}
        if lvl == 'cl':
            t = CLT.get(p.get('team')) or {}
            if t.get('circuit') not in OUR_CL: continue
            t = {'name': t.get('name'), 'league': OUR_CL[t['circuit']]}
        cand[l] = {'link': p['sourcePage'], 'year': LAST, 'team': t.get('name') or p.get('team'), 'teamId': p.get('team'),
                   'league': t.get('league'), 'lvl': lvl, 'role': role, 'liveId': p['id']}

if '--cand' in sys.argv:
    json.dump({'year': Y, 'players': list(cand.values())}, open(os.path.join(PD, f'{Y}-debut-cand.json'), 'w', encoding='utf8'), ensure_ascii=False)
    print(f'후보 {len(cand)}명', dict(sorted(Counter(c["year"] for c in cand.values()).items())))
    sys.exit()

INFO = J(os.path.join(PD, f'{Y}-debut-info.json'))['players']
POT = J(os.path.join(ROOT, 'potential.json'))['players']
taken = set(J(os.path.join(PD, f'{Y}-attrs.json'))['players'])
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
def age_on(bd, y):
    yy, m, d = map(int, bd[:10].split('-'))
    return y - yy - ((1, 1) < (m, d))

out = []
for l, c in cand.items():
    f = INFO.get(l, {})
    y = c['year']
    lp = LIVE.get(l)
    bd = f.get('birth') or (lp or {}).get('birthdate')
    if y < LAST:
        ovr = pk.YEARS[y][l][0]
        path = {str(yy): pk.YEARS[yy][l][0] for yy in pk.YEARS if yy >= y and l in pk.YEARS[yy] and (yy == y or pk.YEARS[yy][l][2] >= pk.MIN_G)}
        if l in pk.live: path[f'{LAST}(지금 게임)'] = pk.live[l]
        best = max((v, k) for k, v in path.items())
        pot, by = best
    else:
        ovr = pk.live.get(l)
        if ovr is None: continue
        path = {f'{LAST}(지금 게임)': ovr}
        pot, by = POT.get(c['liveId']), '지금 게임 잠재력' if c['liveId'] in POT else None
        # 지금 게임 잠재력은 2군 기록으로 추정한 값이라 실제 정점보다 후하다 → 성장 폭을 LIVE_K 만큼 줄여 2023~2025 신인(최고 93)과 비슷하게
        if pot is not None: pot = round(ovr + max(0, pot - ovr) * LIVE_K)
    if bd and age_on(bd, y) > pk.MAX_AGE: pot, by = None, '25세 이상'
    if pot is not None: pot = min(99, max(pot, ovr))
    sf = f.get('scopeFirst')
    join = f'{y}-06-01' if sf and int(sf[5:7]) >= 5 else f'{y}-01-01'
    cf = f.get('careerFirst')
    base = f'{str(Y)[2:]}-{slug(f.get("name") or c["link"])}'
    pid, n = base, 2
    while pid in taken: pid, n = f'{base}-{n}', n + 1
    taken.add(pid)
    out.append({'id': pid, 'link': c['link'], 'name': f.get('name') or (lp or {}).get('name') or c['link'], 'realName': f.get('realName') or (lp or {}).get('realName'),
                'nativeName': f.get('nativeName') or (lp or {}).get('nativeName'), 'nation': f.get('nation') or (lp or {}).get('nation'), 'birth': bd,
                'role': c['role'], 'year': y, 'join': join, 'debutGame': sf, 'team': c['team'], 'teamId': c.get('teamId'), 'league': c['league'], 'lvl': c['lvl'],
                'ovr': ovr, 'pot': pot, 'potBy': by, 'path': path, 'from': 'other' if cf and cf < f'{y}-01-01' else 'rookie', 'liveId': c.get('liveId')})
out.sort(key=lambda p: (p['year'], p['join'], -(p['pot'] or p['ovr'])))
json.dump({'year': Y, 'rand': pk.RAND, 'note': f'{Y} 시작 과거 모드의 신인 등장표 (tools/past-debuts.py). join 날짜에 실제 데뷔 팀이 먼저 데려간다. 잠재력은 세이브마다 ±{pk.RAND}. {LAST + 1}년부터는 지금 게임처럼 생성 신인',
           'players': out}, open(os.path.join(PD, f'{Y}-debuts.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(f'신인 {len(out)}명')
for y in range(Y + 1, LAST + 1):
    ps = [p for p in out if p['year'] == y]
    print(y, len(ps), '| 진짜 신인', sum(p['from'] == 'rookie' for p in ps), '| 잠재력 90+', sum((p['pot'] or 0) >= 90 for p in ps),
          '|', ', '.join(f"{p['name']}({p['league'][:3] if p['league'] else '?'} {p['ovr']}→{p['pot']})" for p in sorted(ps, key=lambda p: -(p['pot'] or 0))[:12]))
