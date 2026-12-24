# 레거시 모드: 그해 1월 1일 기준 선수 평판 · 팀 평판 · 입단일 → data/past/{YEAR}/reputation.json · reputation-auto.json · tenures.json
#   비어 있으면 게임이 OVR로 최대 30까지만 줘서 페이커도 30이었다. 기준 선수(PLAYERS)는 손으로, 나머지는 그 기준에 맞춰 기록으로 추정
#   평판 = 인지도 + 프랜차이즈(지금 팀 1년마다 +3, 최대 15) 합계
# 실행: python3 tools/past-rep.py 2022 [--report]   (tools/past-build.py · past-pools.mjs 다음)
import json, math, os, sys
import numpy as np
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); Y = int(sys.argv[1]); P = os.path.join(ROOT, 'data/past', str(Y))
L = lambda f: json.load(open(os.path.join(P, f), encoding='utf8'))
def dump(f, d): json.dump(d, open(os.path.join(P, f), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
# 2022년 1월 기준 (2021 월즈까지의 성적 · 인기)
TEAMS = {'22-royal-never-give-up': 90, 'edward-gaming': 92, '22-funplus-phoenix': 84, 'top-esports': 84, 'invictus-gaming': 84, 'jd-gaming': 78, 'weibo-gaming': 74, 'team-we': 74,
         'lng-esports': 68, 'bilibili-gaming': 66, 'lgd-gaming': 60, 'oh-my-god': 60, '22-rare-atom': 60, '22-victory-five': 55, 'thundertalk-gaming': 46, 'anyone-s-legend': 46, 'ultra-prime': 45,
         'g2-esports': 90, 'fnatic': 88, '22-mad-lions': 76, '22-rogue': 70, 'team-vitality': 66, '22-misfits-gaming': 58, 'sk-gaming': 54, '22-excel-esports': 52, '22-astralis': 48, '22-team-bds': 46,
         '22-tsm': 76, 'cloud9': 76, 'team-liquid': 76, '22-100-thieves': 72, '22-evil-geniuses-na': 64, '22-counter-logic-gaming': 60, 'flyquest': 56, 'dignitas': 52, '22-immortals': 50, '22-golden-guardians': 48}
PLAYERS = {'Faker': 100, 'Deft': 90, 'ShowMaker': 94, 'Canyon': 90, 'Chovy': 88, 'Ruler': 84, 'BeryL': 80, 'Bdd': 80, 'Peanut': 80, 'Teddy': 76, 'Keria': 76, 'Nuguri': 80, 'Kiin': 72, 'Canna': 60,
           'Doran': 60, 'Lehends': 64, 'Gumayusi': 62, 'Oner': 58, 'Zeus': 46, 'Pyosik': 56, 'Kingen': 50, 'Zeka': 40, 'Rascal': 62, 'Cuzz': 62, 'Delight': 34,
           'TheShy': 94, 'Rookie': 92, 'Viper': 86, 'Scout': 87, 'Meiko': 85, 'JackeyLove': 88, 'Xiaohu': 86, 'Flandre': 74, 'knight': 84, 'Doinb': 90, 'Kanavi': 72, 'caPs': 94, 'Uzi': 95, 'Jankos': 86, 'Perkz': 88, 'Bjergsen': 88, 'CoreJJ': 78}
R, CA = L('reputation.json'), L('careers.json')
POOL = L('champion-pools.json')['pools']; AT = L('attributes-auto-v2.json'); AT = AT.get('players', AT)
cl = L('cl.json'); parent = {t['id']: t['parent'] for t in cl['teams']}
rows = [dict(p, lvl='first') for p in L('players.json')['players'] if p['role'] != 'COACH'] + [dict(p, lvl='cl') for p in cl['players'] if p['role'] != 'COACH']
R['teams'].update({k: v for k, v in TEAMS.items() if k in R['teams']})
join = {}
for p in rows:
    e = next((x for x in CA['teams'].get(p['id'], []) if x['team'] == p['team'] and not x['to'] and x['from'] <= f'{Y}-01-01'), None)
    if e: join[p['id']] = e['from']
yrs = lambda d: max(0, Y - int(d[:4]) - (int(d[5:7]) - 1) / 12)
def feats(p):
    t = CA['titles'].get(p['id'], []); first = min([x['from'] for x in CA['teams'].get(p['id'], [])] or [f'{Y}-01-01'])
    o = (AT.get(p['id']) or {}).get('ovr') or 72
    return [1, max(70, o) - 80, math.log1p(sum(e['g'] for e in POOL.get(p['id'], []))), min(9, yrs(first)),
            min(3, sum(x['k'] == 'worlds' for x in t) * 1.5 + sum(x['k'] == 'intl' for x in t)), math.sqrt(sum(x['k'] == 'league' for x in t))]
tf = lambda p: R['teams'].get(p['team'] if p['lvl'] == 'first' else parent.get(p['team']), 50)
TEAM = .2   # 팀 평판 1점당
A = [p for p in rows if p['lvl'] == 'first' and p['name'] in PLAYERS]
X = np.array([feats(p) for p in A], float); y = np.array([PLAYERS[p['name']] - TEAM * (tf(p) - 70) for p in A], float)
w = np.linalg.solve(X.T @ X + np.diag([0, 1, 1, 1, 1, 1]) * 2., X.T @ y); w[1:] = np.maximum(w[1:], 0)
auto, fixed, rep = {}, {p['id']: PLAYERS[p['name']] for p in A}, []
for p in rows:
    v = float(np.array(feats(p)) @ w) + TEAM * (tf(p) - 70)
    if p['lvl'] == 'cl': v = min(30, v * .6)
    v = round(max(8, min(95, v)))
    if p['id'] not in fixed: auto[p['id']] = v
    rep.append((p['team'], p['name'], p['lvl'], fixed.get(p['id'], v), v, p['id'] in fixed))
R['players'] = fixed; R['_note'] = f'레거시 {Y}: {Y}년 1월 기준 (tools/past-rep.py)'; R.pop('_adjustNote', None)
dump('reputation.json', R); dump('reputation-auto.json', {'_note': 'tools/past-rep.py', 'players': auto}); dump('tenures.json', {'join': join})
print(len(fixed), '기준 ·', len(auto), '추정 · 입단일', len(join), '· 못 찾은 기준', set(PLAYERS) - {p['name'] for p in A})
if '--report' in sys.argv:
    print('w', np.round(w, 2)); by = {}
    for t, n, l, v, a, f in rep:
        if l == 'first': by.setdefault(t, []).append(f'{n}{v}' + (f'({a})' if f else ''))
    for t in by: print(t, R['teams'][t], ' '.join(by[t]))
