# 레거시 모드: 완전히 리메이크된 챔피언의 리메이크 전 자료 → data/past/old-champs.json · assets/champions/spell/old/*.webp
#   이름 · 설명 · 아이콘 · 기본 능력치 · 재사용 대기 · 마나는 리메이크 직전 패치의 Data Dragon. 스킬 동작 · 피해 식은 next/src/engine/combat/kits-old.ts
#   date: 리메이크가 나온 날. 게임 날짜가 그 전이면 옛 챔피언으로 바꾼다 (next/src/legacy/reworks.ts)
# 실행: python3 tools/past-rework.py   (pip install pillow)
import json, os, io, urllib.request
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'data-script/1.0'}), timeout=60).read()
LIST = {'Udyr': ('2022-08-17', '12.15.1', ['JGL', 'TOP']), 'AurelionSol': ('2023-02-08', '13.1.1', ['MID']), 'Skarner': ('2024-04-03', '14.6.1', ['JGL'])}
# 피해 표 (data/skill-dmg.json과 같은 형식 — 엔진의 피해 예상 · 화면용)
DMG = {
    'Udyr': {'Q': {'t': 'p', 'b': [30, 60, 90, 120, 150], 'r': [[[120, 127.5, 135, 142.5, 150], 'ad']]}, 'R': {'t': 'm', 'b': [115, 230, 345, 460, 575], 'r': [[[160] * 5, 'ap']]}},
    'AurelionSol': {'Q': {'t': 'm', 'b': [70, 110, 150, 190, 230], 'r': [[[65] * 5, 'ap']]}, 'R': {'t': 'm', 'b': [150, 250, 350], 'r': [[[70] * 3, 'ap']]}},
    'Skarner': {'Q': {'t': 'p', 'b': [0], 'r': [[[15] * 5, 'ad'], [[1, 1.5, 2, 2.5, 3], 'tmax']]}, 'E': {'t': 'm', 'b': [40, 65, 90, 115, 140], 'r': [[[20] * 5, 'ap']]}, 'R': {'t': 'm', 'b': [40, 120, 200], 'r': [[[100] * 3, 'ap'], [[120] * 3, 'ad']]}},
}
FX = {
    'Udyr': {'Q': [{'s': 'self'}], 'W': [{'s': 'self'}], 'E': [{'s': 'self', 'cc': 'stun'}], 'R': [{'r': 325, 'rad': 325, 's': 'aura', 'ult': 1}]},
    'AurelionSol': {'Q': [{'r': 1075, 'w': 210, 'spd': 850, 's': 'line', 'cc': 'stun'}], 'W': [{'r': 600, 'rad': 650, 's': 'aura'}], 'E': [{'s': 'self'}], 'R': [{'r': 1500, 'w': 240, 'spd': 4500, 's': 'line', 'cc': 'slow', 'ult': 1}]},
    'Skarner': {'Q': [{'r': 350, 'rad': 350, 's': 'aura'}], 'W': [{'s': 'self'}], 'E': [{'r': 980, 'w': 140, 'spd': 1500, 's': 'line', 'cc': 'slow'}], 'R': [{'r': 350, 's': 'target', 'cc': 'stun', 'ult': 1}]},
}
num = lambda s: [float(x) if '.' in x else int(x) for x in s.split('/')]
out = {}
os.makedirs(os.path.join(ROOT, 'assets/champions/spell/old'), exist_ok=True)
def icon(ver, group, full, name):
    im = Image.open(io.BytesIO(get(f'https://ddragon.leagueoflegends.com/cdn/{ver}/img/{group}/{full}'))).convert('RGB')
    f = f'assets/champions/spell/old/{name}.webp'; im.save(os.path.join(ROOT, f), quality=82); return f
base = json.load(open(os.path.join(ROOT, 'data/champ-base.json'), encoding='utf8'))['champs']
for c, (date, ver, pos) in LIST.items():
    x = json.loads(get(f'https://ddragon.leagueoflegends.com/cdn/{ver}/data/ko_KR/champion/{c}.json'))['data'][c]; s = x['stats']
    spells = [{'key': k, 'name': q['name'], 'desc': q['description'], 'cooldown': q['cooldownBurn'], 'cost': q['costBurn'], 'icon': icon(ver, 'spell', q['image']['full'], f'{c}_{k}')} for k, q in zip('QWER', x['spells'])]
    sk = {}
    for k, q in zip('QWER', x['spells']):
        F = FX[c][k][0]
        sk[k] = {'name': q['id'], 'cd': num(q['cooldownBurn']), 'cost': num(q['costBurn']), 'resource': 'MANA', 'targeting': 'Auto', 'range': F.get('r'), 'radius': F.get('rad'), 'width': F.get('w'), 'angle': None, 'dmg': None}
    out[c] = {
        'date': date, 'patch': ver, 'title': x['title'], 'positions': pos,
        'stats': {'hp': s['hp'], 'hpPerLevel': s['hpperlevel'], 'mp': s['mp'], 'mpPerLevel': s['mpperlevel'], 'armor': s['armor'], 'armorPerLevel': s['armorperlevel'], 'mr': s['spellblock'], 'mrPerLevel': s['spellblockperlevel'],
                  'ad': s['attackdamage'], 'adPerLevel': s['attackdamageperlevel'], 'as': s['attackspeed'], 'asPerLevel': s['attackspeedperlevel'], 'range': s['attackrange'], 'ms': s['movespeed']},
        'passive': {'name': x['passive']['name'], 'desc': x['passive']['description'], 'icon': icon(ver, 'passive', x['passive']['image']['full'], f'{c}_P')},
        'spells': spells,
        'base': {**{k: base[c][k] for k in ('res', 'type')}, 'hp': s['hp'], 'hpL': s['hpperlevel'], 'hp5': s['hpregen'], 'hp5L': s['hpregenperlevel'], 'mp': s['mp'], 'mpL': s['mpperlevel'], 'mp5': s['mpregen'], 'mp5L': s['mpregenperlevel'],
                 'arm': s['armor'], 'armL': s['armorperlevel'], 'mr': s['spellblock'], 'mrL': s['spellblockperlevel'], 'ad': s['attackdamage'], 'adL': s['attackdamageperlevel'], 'as': s['attackspeed'], 'asL': s['attackspeedperlevel'], 'asR': s['attackspeed'],
                 'range': s['attackrange'], 'ms': s['movespeed'], 'sk': sk},
        'dmg': DMG[c], 'fx': FX[c],
    }
    print(c, ver, out[c]['stats'])
json.dump({'meta': {'source': 'Riot Data Dragon (리메이크 직전 패치)'}, 'champs': out}, open(os.path.join(ROOT, 'data/past/old-champs.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
