#!/usr/bin/env python3
# 챔피언별 라인 클리어 계수 (1 = 보통, 0.6 ~ 1.4) → data/champ-clear.json
#   9레벨 · 14분 무렵(아이템 1.5개) 기준으로 "웨이브(미니언 6마리)를 1초에 얼마나 깎는지"를 계산해 로그 척도로 맞춘다
#   - 스킬: 피해(data/skill-dmg.json, 4랭크) × 맞는 미니언 수(data/skill-fx.json 모양 · 범위 · 폭 · 관통) ÷ 재사용 대기시간
#   - 마나: 스킬을 계속 쓸 때 드는 마나가 9레벨 회복 · 마나통으로 버틸 수 있는 양보다 많으면 그만큼 깎는다
#   - 평타: 공격력 × 공격 속도 (한 마리씩). 많이 가는 템에 히드라(티아맷 계열)가 있으면 평타가 퍼진다
#   - 데이터로 잡히지 않는 것(강화 평타 · 튕기는 공격 · 소환수 · 패시브 광역)은 HAND에서 직접 정한다 — 사용자 기준: 시비르 최고 · 베인 · 쉔 느림 · 세트는 광역기 쿨이 길다(히드라로 조금 나아짐)
# 실행: python3 tools/clear-auto.py  (표를 출력하고 data/champ-clear.json을 쓴다)
import json, math, os, statistics
D = os.path.join(os.path.dirname(__file__), '..', 'data')
L = lambda f: json.load(open(os.path.join(D, f)))
FX, DM, BASE = L('skill-fx.json')['champs'], L('skill-dmg.json')['champs'], L('champ-base.json')['champs']
STATS = L('champ-stats.json')['champs']
CH = {c['id']: c for c in L('champions.json')['champions']}

# 시기별 기준: 초반(라인전 4레벨 · 스킬 2랭크 · 아이템 거의 없음) / 중반(9레벨 · 14분 · 아이템 1.5개) / 후반(16레벨 · 아이템 4개)
PHASES = {
    'early': dict(LV=4, RANK=1, BAD=10, AP=20, ASB=.05, ASB_ADC=.1, HP=470, MANA=.45),   # 라인전 초반은 마나를 아낀다 (견제 · 교전용) → 스킬로 웨이브를 미는 양이 적다
    'mid':   dict(LV=9, RANK=3, BAD=55, AP=140, ASB=.15, ASB_ADC=.4, HP=620, MANA=1),
    'late':  dict(LV=16, RANK=4, BAD=170, AP=420, ASB=.3, ASB_ADC=.9, HP=900, MANA=1.6),
}
P = PHASES['mid']; PH = 'mid'
LV, RANK, MINION_HP = P['LV'], P['RANK'], P['HP']
WAVE = 6
HYDRA = ('Hydra', 'Tiamat', 'Stridebreaker')

# 직접 정한 계수 (우선). 광역기 범위 · 피해 · 재사용 · 마나를 종합한 체감 등급 — 사용자 기준: 시비르 최고 · 베인 · 쉔 느림 · 세트는 광역기 쿨이 길다(히드라로 조금 나아짐)
#   1.40 라인 클리어 그 자체 / 1.25~1.35 광역 메이지 · 포격 / 1.10~1.20 광역 스킬 + 무난 / 1.0 보통 / .85~.95 광역이 약하거나 쿨이 김 / .7~.8 단일 위주 / .6 광역 없음 · 서폿 탱커
#   자동 계산(아래)은 새 챔피언처럼 여기 없는 챔피언에만 쓴다
TIER = {
    1.40: 'Sivir',
    1.32: 'Ziggs Anivia Heimerdinger',
    1.28: 'Azir Taliyah Malzahar Karthus Hwei',
    1.22: 'Viktor Orianna Cassiopeia Brand Jinx Aphelios Rumble Gangplank Mel',
    1.16: 'Xerath Lux Vex Seraphine Zyra AurelionSol Corki Jayce Lillia',
    1.10: 'Syndra Velkoz Swain Vladimir Neeko Ryze KogMaw MissFortune Zeri Kennen Aurora',
    1.05: 'Lissandra Karma Diana TwistedFate Smolder Varus Nilah Mordekaiser Gragas Yasuo Fiddlesticks',
    1.00: 'Ahri Annie Veigar Galio Yone Talon Aatrox Gwen Sion Kayle Shyvana Zilean Chogath Singed',
    .95: 'Sylas Zed Ekko Naafiri Riven Urgot Gnar Illaoi Ambessa Ashe Kaisa Xayah Tristana Twitch Yunara Hecarim',
    .90: 'Akali Katarina Qiyana Irelia Renekton Garen Darius Tryndamere Malphite Olaf Udyr Caitlyn Jhin Graves Nidalee Kayn Belveth Nocturne Amumu Morgana',
    .85: 'Leblanc Kassadin Nasus Kled Ornn Maokai Volibear DrMundo MonkeyKing Zac Sejuani Ezreal Lucian Kalista Samira Akshan Khazix Briar MasterYi',
    .80: 'Zoe Fizz Jax Yorick Teemo Pantheon Draven Warwick Rengar Vi Kindred JarvanIV XinZhao Viego RekSai Evelynn Shaco Sona',
    .76: 'Fiora Camille Sett Trundle Quinn Skarner Elise Senna Nunu',
    .72: 'KSante LeeSin Poppy TahmKench Rammus Nami Lulu',
    .66: 'Pyke Janna Soraka Renata Ivern Bard',
    .62: 'Vayne Shen Nautilus Thresh Leona Alistar Rell Braum Rakan Blitzcrank Taric Yuumi Milio',
}
HAND = {c: v for v, names in TIER.items() for c in names.split()}
# 시기별 모양을 직접 정한 챔피언 [초반 배율, 후반 배율] (중반 값 기준) — 데이터로 안 잡히는 성장형 · 초반형
SHAPE = {
    'Kayle': (.7, 1.35), 'Kassadin': (.75, 1.25), 'Smolder': (.8, 1.3), 'Viktor': (.85, 1.15), 'Azir': (.85, 1.15), 'KogMaw': (.85, 1.2),
    'Vayne': (.9, 1.15), 'Jax': (.85, 1.15), 'Nasus': (.75, 1.2), 'Veigar': (.85, 1.2), 'Ryze': (.85, 1.15), 'Senna': (.9, 1.25), 'Cassiopeia': (.85, 1.15),
    'Aphelios': (.9, 1.15), 'Jinx': (.9, 1.15), 'Gangplank': (.9, 1.1), 'Orianna': (.88, 1.1), 'Ziggs': (.88, 1.08),
    'Renekton': (1.1, .85), 'Draven': (1.1, .9), 'Lucian': (1.05, .95), 'Pantheon': (1.1, .85), 'LeeSin': (1.1, .85), 'Sett': (1.0, 1.05), 'Darius': (1.05, .95),
}
# 사용자 기준: 메이지(마나를 쓰는 마법 피해 챔피언)는 초반에 느리다 → 초반은 중반의 88%를 넘지 않게


def stat(c):
    b = BASE[c]; n = LV - 1
    ad = b['ad'] + b['adL'] * n
    phys = CH.get(c, {}).get('damageType') == 'PHYSICAL_DAMAGE' or (CH.get(c, {}).get('damageType') == 'MIXED_DAMAGE' and ad > 0)
    mag = CH.get(c, {}).get('damageType') in ('MAGIC_DAMAGE', 'MIXED_DAMAGE')
    tags = CH.get(c, {}).get('tags', [])
    bad = P['BAD'] if phys and 'Tank' not in tags else P['BAD'] * .3
    ap = P['AP'] if mag and 'Tank' not in tags else (P['AP'] * .3 if mag else 0)
    adc = 'Marksman' in tags
    asp = b['as'] * (1 + (b['asL'] * n) / 100 + (P['ASB_ADC'] if adc else P['ASB']))
    return dict(ad=ad + bad, bad=bad, ap=ap, asp=min(asp, 1.6), adc=adc, tags=tags)

def ratio_val(r, S):
    v = r[0][min(RANK, len(r[0]) - 1)] if isinstance(r[0], list) else r[0]
    k = r[1]
    if k == 'ap': return v / 100 * S['ap']
    if k == 'ad': return v / 100 * S['ad']
    if k == 'bad': return v / 100 * S['bad']
    if k in ('tmax', 'tmiss', 'tcur'): return v / 100 * MINION_HP * (.5 if k == 'tmiss' else 1)
    return 0

def hits(f):
    s = f.get('s'); n = 1
    if s == 'line':
        n = 1 if f.get('stop') else min(WAVE, 1 + (f.get('w') or 80) / 60)
    elif s in ('circle', 'aura'):
        r = f.get('rad') or 150; n = min(WAVE, max(1, WAVE * (r / 280) ** 2))
    elif s == 'cone':
        n = min(WAVE, 1 + (f.get('w') or 200) / 70)
    elif s == 'dash':
        r = f.get('rad'); n = min(WAVE, max(1, WAVE * (r / 280) ** 2)) if r else 1.5
    elif s in ('target', 'blink'):
        n = 1
    elif s in ('self', 'passive', 'wall', 'global'):
        n = 1
    return n

def calc(c):
    S, b = stat(c), BASE[c]
    sk, dm, fx = b.get('sk', {}), DM.get(c, {}), FX.get(c, {})
    skill = 0; mcost = 0
    for k in 'QWE':
        d = dm.get(k)
        if not d: continue
        cd = (sk.get(k) or {}).get('cd') or [10]
        cd = cd[min(RANK, len(cd) - 1)] if isinstance(cd, list) else cd
        if not cd or cd <= 0: cd = 8
        cd = max(cd * .9, .8)   # 스킬 가속 약간
        base = d['b'][min(RANK, len(d['b']) - 1)] if d['b'] else 0
        dmg = base + sum(ratio_val(r, S) for r in d.get('r', []) if r and len(r) >= 2)
        f = (fx.get(k) or [{}])[0]
        h = hits(f) * (min(f.get('n', 1), 3) if f.get('s') in ('circle', 'line') and f.get('n') else 1)
        eff = min(dmg, MINION_HP) * h   # 한 마리에 넘치는 피해는 버린다
        skill += eff / cd
        cost = (sk.get(k) or {}).get('cost')
        if b.get('res') == 'MANA' and cost:
            cost = cost[min(RANK, len(cost) - 1)] if isinstance(cost, list) else cost
            mcost += (cost or 0) / cd
    if mcost > 0:
        mp = b['mp'] + b['mpL'] * (LV - 1); regen = (b['mp5'] + b.get('mp5L', 0) * (LV - 1)) / 5
        f = min(1, (regen * 1.6 + mp / 50) * P['MANA'] / mcost)
        skill *= f
    aa = S['ad'] * S['asp']
    items = [i[0] for i in (STATS.get(CH.get(c, {}).get('name', '') ) or {}).get('items', [])] if False else []
    st = STATS.get(c) or next((v for k, v in STATS.items() if k.replace("'", '').replace(' ', '').lower() == c.lower()), None)
    hyd = st and any(any(h in it[0] for h in HYDRA) for it in st.get('items', [])[:8])
    if hyd and b.get('type') == 'MELEE': aa *= {'early': 1, 'mid': 1.7, 'late': 2.2}[PH]   # 히드라는 사고 나서부터
    return skill + aa, dict(skill=round(skill), aa=round(aa), hyd=bool(hyd))

def run_phase(name):
    global P, LV, RANK, MINION_HP, PH
    PH = name; P = PHASES[name]; LV, RANK, MINION_HP = P['LV'], P['RANK'], P['HP']
    raw = {c: calc(c)[0] for c in BASE}
    med = statistics.median(raw.values())
    return {c: v / med for c, v in raw.items()}

R = {k: run_phase(k) for k in PHASES}
try: REAL = L('clear-real.json')['champs']
except Exception: REAL = {}
out, rows = {}, []
for c in BASE:
    mid_auto = max(.6, min(1.4, 1 + .42 * math.log2(R['mid'][c])))
    base = HAND.get(c, mid_auto)
    # 시기별 모양: 그 시기 상대 클리어 ÷ 중반 상대 클리어 (부드럽게 · .7 ~ 1.3)
    sh = lambda k: max(.75, min(1.15, (R[k][c] / R['mid'][c]) ** .5))   # 데이터로 정하는 시기 차이는 ±15~25% 안으로
    e, l = sh('early'), sh('late')
    if c in SHAPE: e, l = SHAPE[c]
    # 실제 솔랭 기록(data/clear-real.json, tools/clear-real.py)이 있으면 시기 모양을 그쪽으로 당긴다
    #   CS는 막타 때문에 차이가 줄어 보이므로 배율 차이를 2배로 키워 쓴다. 표본 n이 많을수록 더 믿는다 (n/(n+40))
    r = REAL.get(c)
    if r and all(r['rel']) and c not in SHAPE:   # 손으로 정한 모양(SHAPE)이 우선
        w = r['n'] / (r['n'] + 40)
        re_, rl = (r['rel'][0] / r['rel'][1]) ** 2, (r['rel'][2] / r['rel'][1]) ** 2
        e = e ** (1 - w) * max(.6, min(1.4, re_)) ** w
        l = l ** (1 - w) * max(.6, min(1.4, rl)) ** w
    # 메이지 초반 상한은 실제 기록을 섞은 뒤에 건다: 솔랭 기록은 같은 포지션(미드 = 대부분 메이지) 대비라 메이지끼리만 비교된다
    if c not in SHAPE and BASE[c].get('res') == 'MANA' and CH.get(c, {}).get('damageType') == 'MAGIC_DAMAGE': e = min(e, .88)
    v = [round(max(.5, min(1.5, base * e)), 2), round(base, 2), round(max(.5, min(1.5, base * l)), 2)]
    out[c] = v
    rows.append((base, c, v))
rows.sort(reverse=True)
json.dump({'_note': '챔피언별 라인 클리어 계수 [초반 4레벨, 중반 14분, 후반] (1 = 보통). tools/clear-auto.py 로 만든다 · 중반 값은 TIER(직접 정한 등급), 초반 · 후반은 스킬 데이터로 계산한 시기별 차이',
           'clear': out}, open(os.path.join(D, 'champ-clear.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
if __name__ == '__main__':
    import sys
    if '-q' not in sys.argv:
        for base, c, v in rows:
            print(f"{CH.get(c, {}).get('name', c):8s} {c:14s} 초반 {v[0]:4.2f}  중반 {v[1]:4.2f}  후반 {v[2]:4.2f}")
    print('n', len(out), 'hand', len(HAND))
