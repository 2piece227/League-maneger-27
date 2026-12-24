# 레거시 모드: 그해 프로 경기 포지션 비율(data/past/era/<연도>/draft-model.json의 roles) 다시 만들기
#   그해 거의 안 나온 챔피언은 한두 판의 예외 픽이 100%로 잡혀 문도 = 서폿(1판), 신지드 = 서폿, 아이번 = 미드로 나왔다
#   → 40판보다 적으면 그 시절 원래 포지션(BASE)에 PRIOR판을 더해 섞고, 5판도 안 되는 예외 포지션은 뺀다. 40판이 넘으면 실제 비율 그대로
# 실행: python3 tools/past-roles.py [연도 …]
import json, os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); R5 = ('TOP', 'JGL', 'MID', 'BOT', 'SUP'); PRIOR = 8
C = json.load(open(os.path.join(ROOT, 'data/champions.json'), encoding='utf8'))['champions']
# 지금 포지션(champions.json) 가운데 나중에 생긴 것을 뺀 그 시절 포지션 (다른 챔피언은 지금과 같다)
BASE = {'Brand': ['SUP', 'MID'], 'Teemo': ['TOP'], 'Zac': ['JGL'], 'Talon': ['MID', 'JGL'], 'Qiyana': ['MID', 'JGL'], 'Karthus': ['JGL', 'BOT'], 'Taric': ['SUP'], 'Skarner': ['JGL'], 'Udyr': ['JGL'], 'Pantheon': ['TOP', 'MID', 'SUP', 'JGL'],
        'Zyra': ['SUP'], 'Zed': ['MID', 'JGL'], 'Elise': ['JGL'], 'Velkoz': ['MID', 'SUP'], 'Swain': ['MID', 'SUP', 'BOT'], 'Warwick': ['JGL', 'TOP'], 'Heimerdinger': ['TOP', 'MID', 'SUP'], 'Morgana': ['SUP', 'JGL'], 'Quinn': ['TOP'],
        'Neeko': ['MID', 'TOP'], 'Naafiri': ['MID'], 'TwistedFate': ['MID'], 'Malphite': ['TOP'], 'Akshan': ['MID', 'TOP'], 'Olaf': ['JGL', 'TOP'], 'Diana': ['JGL', 'MID'], 'Rumble': ['TOP', 'MID', 'JGL'], 'Vladimir': ['MID', 'TOP'],
        'Kled': ['TOP'], 'Kayn': ['JGL'], 'Shaco': ['JGL', 'SUP'], 'Ziggs': ['MID', 'BOT'], 'Shen': ['TOP', 'SUP'], 'Yasuo': ['MID', 'TOP', 'BOT'], 'Lillia': ['JGL', 'TOP'], 'Evelynn': ['JGL'], 'Annie': ['MID'], 'Cassiopeia': ['MID']}
for Y in sys.argv[1:] or ('2022', '2023', '2024', '2025'):
    d = os.path.join(ROOT, 'data/past/era', Y); M = json.load(open(os.path.join(d, 'draft-model.json'), encoding='utf8')); S = json.load(open(os.path.join(d, 'champ-stats.json'), encoding='utf8'))['champs']; ch = []
    for c in C:
        n = c['nameEn']; t = {r: (((S.get(n) or {}).get('roles') or {}).get(r) or {}).get('g', 0) for r in R5}; g = sum(t.values())
        if (c['releaseDate'] or '9') > f'{Y}-12-20': continue
        if g < 40:
            base = [r for r in BASE.get(c['id'], c['positions'])]
            t = {r: (v if v >= 5 or r in base else 0) + (PRIOR / len(base) if r in base else 0) for r, v in t.items()}
        s = sum(t.values()); v = {r: round(x / s, 3) for r, x in t.items() if x / s >= .05}
        if v != M['roles'].get(n): ch.append(f"{c['id']}{g}:{'/'.join(sorted(v, key=lambda r: -v[r]))}")
        M['roles'][n] = v
    json.dump(M, open(os.path.join(d, 'draft-model.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':')); print(Y, len(ch), ' '.join(ch))
