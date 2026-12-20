# 과거 시즌 능력치 자동 산정 (1군 + 2군) — 지금 선수용 tools/attr-auto.py 와 같은 방식
#   입력: data/past/{YEAR}-stats.json (tools/scrape/past-stats.mjs), {YEAR}.json, {YEAR}-ovr.json (기준 선수 OVR), {YEAR}-auto.json (꾸준함 · 올프로 · 우승, tools/past-ovr.py)
#         data/leagues.json (리그 등급: 평균 보정 off · 기록 폭 scale · 상한 cap)
#   출력: data/past/{YEAR}-attrs.json (선수별 세부 능력치 · OVR), {YEAR}-cl.json (2군 선수 명단), {YEAR}-potential.json (2군 22세 이하 잠재력)
#   attr-auto.py 와 같은 것: 지표(KDA · 킬 관여 · 데스 · 분당 CS · 골드 비중 · 분당 딜 · 시야 · 킬 비중 · 승률), 리그 안 표준화, 판수 적으면 평균 쪽으로,
#     포지션별 비중, 팀 명성, 국제전 가산, 기준 선수로 눈금(최소제곱, 최소 기울기), 리그 등급 보정, 세부 능력치 배분, 2군 잠재력
#   과거 시즌만 더하는 것: 꾸준함(스프링 · 서머 차이 감점) · 올프로/MVP · 우승 (EXTRA 배), 적게 뛴 선수 감점(FEW),
#     기준 아닌 선수가 포지션 기준 최저값을 넘으면 넘은 만큼의 절반(OVER)
# 실행: YEAR=2022 python3 tools/past-ovr.py && YEAR=2022 python3 tools/past-attr.py
import json, math, os, re, unicodedata
from datetime import date

Y = int(os.environ.get('YEAR', '2022'))
ROOT = os.path.join(os.path.dirname(__file__), '..', 'data')
PD = os.path.join(ROOT, 'past')
J = lambda f: json.load(open(f, encoding='utf8'))
ST = J(os.path.join(PD, f'{Y}-stats.json'))['players']
BASE = J(os.path.join(PD, f'{Y}.json'))['players']
FIX = {k: v['ovr'] for k, v in J(os.path.join(PD, f'{Y}-ovr.json'))['players'].items() if v.get('ovr') is not None}
AUTO = J(os.path.join(PD, f'{Y}-auto.json'))['detail']
LG = J(os.path.join(ROOT, 'leagues.json'))
yy = str(Y)[2:]

# 팀 명성 (검토표 '팀' 탭 적용 명성 등급). 없는 1군 팀은 3(보정 없음), 2군은 2 (지금 게임과 같게)
REP = {2022: {'T1': 5, 'Gen.G': 5, 'DWG KIA': 5, 'KT Rolster': 4, 'Hanwha Life Esports': 3, 'DRX': 3, 'Kwangdong Freecs': 3,
              'Nongshim RedForce': 2, 'Liiv SANDBOX': 2, 'Fredit BRION': 1}}.get(Y, {})
TIER_EXTRA = {'NA Academy League': {'tier': 5, 'off': -22, 'scale': .6, 'cap': 66}}   # leagues.json 에 없는 2군 대회
EXTRA = .5      # 꾸준함 · 올프로 · 우승을 지수에 더하는 배율 (past-ovr.py 의 표준 점수 단위 → 지수 단위)
CONS = .5
FEW = 40        # 이보다 적게 뛰면 감점 (5경기 = -.7, 20경기 = -.4)
OVER = .5

# ---------- 능력치 정의 (js/attributes.js, tools/attr-auto.py 와 같게) ----------
T = ['mechanics', 'laning', 'farming', 'reflex']
O = ['mapAwareness', 'rotation', 'objective', 'vision', 'teamfight']
M = ['composure', 'focus']
S = {'TOP': ['splitPush', 'durability'], 'JGL': ['pathing', 'smite'], 'MID': ['roaming', 'crack'], 'BOT': ['lateCarry', 'survival'], 'SUP': ['engage', 'protect']}
SKIP = {'JGL': ['laning'], 'SUP': ['farming']}
REF = {'TOP': 19.34, 'JGL': 19.65, 'MID': 19.67, 'BOT': 19.39, 'SUP': 19.80}
def raw(a, role):
    sk = SKIP.get(role, [])
    avg = lambda ks: sum(a[k] for k in ks if k not in sk) / len([k for k in ks if k not in sk])
    return .4 * avg(T) + .3 * avg(O) + .1 * avg(M) + .2 * avg(S[role])
ovr = lambda a, role: round(raw(a, role) / REF[role] * 99)

# ---------- 선수 목록: 1군은 {YEAR}.json id, 2군은 새 id ----------
slug = lambda s: re.sub(r'^-|-$', '', re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFKD', str(s or '').lower())))
id1 = {}
for p in BASE:
    k = p['link'].lower()
    if k not in id1 or (p['league'] != 'INTL' and p['g'] > id1[k][1]): id1[k] = (p['id'], p['g'] if p['league'] != 'INTL' else -1)
rows = []
for s in ST:
    if s.get('role') not in S: continue
    # 1군 카드({YEAR}.json)가 있는 선수는 그 id (2군에서 더 많이 뛴 선수도 같은 사람). 없으면 새 id, 다른 사람과 겹치면 리그 · cl을 붙인다
    #   (예: 2022 Hoya(DWG KIA) · HOYA(TT) 가 원본에서 같은 id)
    pid = (id1.get(s['link'].lower()) or (None,))[0] or f"{yy}-{slug(s['link'] if s['lvl'] == 'first' else (s.get('name') or s['link']))}"
    if pid in {r['id'] for r in rows}: pid += '-' + (s['league'].lower() if s['lvl'] == 'first' else 'cl')
    tier = (LG['leagues'].get(s['league']) if s['lvl'] == 'first' else LG['circuits'].get(s['league']) or TIER_EXTRA.get(s['league'])) or LG['default']
    rep = REP.get(s['team'], 3) if s['lvl'] == 'first' else 2
    rows.append({'id': pid, 's': s, 'role': s['role'], 'lvl': s['lvl'], 'lgkey': s['league'], 'tier': tier, 'rep': rep})

# ---------- 지표 · 표준화 (attr-auto.py 와 같게) ----------
def metrics(s):
    m = max(s['min'], 1)
    return {'kda': (s['k'] + s['a']) / max(s['d'], 1), 'kp': (s['k'] + s['a']) / max(s['tk'], 1), 'dth': s['d'] / m,
            'cspm': s['cs'] / m, 'gsh': s['gold'] / max(s['tg'], 1), 'dpm': s['dmg'] / m, 'vspm': s['vs'] / m,
            'ksh': s['k'] / max(s['tk'], 1), 'wr': s['w'] / max(s['g'], 1)}
KEYS = ['kda', 'kp', 'dth', 'cspm', 'gsh', 'dpm', 'vspm', 'ksh', 'wr']
PRIOR = 25
for r in rows: r['m'] = metrics(r['s']) if r['s']['g'] >= 3 else None
def fit(rs):
    mu = {k: sum(r['m'][k] for r in rs) / len(rs) for k in KEYS}
    sd = {k: math.sqrt(sum((r['m'][k] - mu[k]) ** 2 for r in rs) / len(rs)) or 1 for k in KEYS}
    return mu, sd
FIT = {role: fit([r for r in rows if r['role'] == role and r['m'] and r['s']['g'] >= 15 and r['tier']['tier'] <= 3]) for role in S}
FIT_LG = {}
for r in rows:
    key = (r['role'], r['lgkey'])
    if key not in FIT_LG:
        rs = [x for x in rows if x['role'] == r['role'] and x['m'] and x['s']['g'] >= 15 and x['lgkey'] == r['lgkey']]
        FIT_LG[key] = fit(rs) if len(rs) >= 8 else None
for r in rows:
    mu, sd = FIT_LG.get((r['role'], r['lgkey'])) or FIT[r['role']]
    g = r['s']['g']
    r['z'] = {k: ((g * r['m'][k] + PRIOR * mu[k]) / (g + PRIOR) - mu[k]) / sd[k] for k in KEYS} if r['m'] else {k: 0 for k in KEYS}
    r['z']['dth'] = -r['z']['dth']
W = {'TOP': {'kda': .25, 'gsh': .25, 'dpm': .15, 'dth': .1, 'kp': .05, 'wr': .2},
     'JGL': {'kda': .25, 'kp': .24, 'gsh': .14, 'dth': .1, 'dpm': .05, 'wr': .22},
     'MID': {'kda': .25, 'gsh': .15, 'dpm': .25, 'kp': .1, 'dth': .05, 'wr': .2},
     'BOT': {'kda': .2, 'gsh': .2, 'dpm': .25, 'dth': .1, 'kp': .05, 'wr': .2},
     'SUP': {'kda': .2, 'kp': .25, 'vspm': .2, 'dth': .1, 'wr': .25}}
REPW = .12
def intl_bonus(r):
    i = r['s'].get('intl')
    if not i or i['g'] < 5: return 0
    return min(i['g'], 80) / 80 * .9 + (i['w'] / i['g'] - .5) * 2 * min(i['g'], 40) / 40
def extra(r):   # 과거 시즌: 꾸준함 · 올프로/MVP · 우승
    x = AUTO.get(r['id'])
    if not x or r['lvl'] != 'first': return 0
    cons = -abs(x['spring'] - x['summer']) * CONS if x.get('spring') is not None and x.get('summer') is not None else 0
    return (cons + x['award'] + x['win'] + x['past']) * EXTRA
for r in rows:
    r['ex'] = extra(r)
    r['pi'] = sum(w * r['z'][k] for k, w in W[r['role']].items()) + (r['rep'] - 3) * REPW + intl_bonus(r) + r['ex']
    r['pi'] -= .8 * max(0, 1 - r['s']['g'] / FEW)   # 과거 시즌: 적게 뛴 선수 감점 (attr-auto.py 는 기록이 아예 없을 때만 -.8)

# ---------- 기준 선수로 눈금 (attr-auto.py 와 같게: 최소제곱 · 최소 기울기 6 · 리그 보정) ----------
anc = [r for r in rows if r['id'] in FIX]
xs, ys = [r['pi'] for r in anc], [FIX[r['id']] for r in anc]
mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
b = max(sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs), float(os.environ.get('B', 6)))
a = sum(y - b * x - r['tier']['off'] for r, x, y in zip(anc, xs, ys)) / len(anc)
# 과거 시즌: 기준으로 뽑히지 않은 1군 선수가 그 포지션 기준 최저값을 넘으면 넘은 만큼의 OVER(절반)만 인정
rmin = {role: min([FIX[r['id']] for r in anc if r['role'] == role] or [99]) for role in S}
for r in rows:
    if r['id'] in FIX: r['ovr'] = FIX[r['id']]; continue
    v = a + b * r['pi'] * r['tier']['scale'] + r['tier']['off']
    if v > rmin[r['role']]: v = rmin[r['role']] + (v - rmin[r['role']]) * OVER
    r['ovr'] = max(40, min(r['tier']['cap'], round(v)))

# ---------- 세부 능력치 (attr-auto.py 와 같게) ----------
PROFILE = {
    'mechanics': {'kda': .5, 'dpm': .5}, 'laning': {'gsh': .6, 'cspm': .4}, 'farming': {'cspm': 1}, 'reflex': {'dth': .7, 'kda': .3},
    'mapAwareness': {'dth': .6, 'kp': .4}, 'rotation': {'kp': 1}, 'objective': {'wr': .7, 'kp': .3}, 'vision': {'vspm': 1}, 'teamfight': {'dpm': .4, 'kp': .3, 'kda': .3},
    'composure': {'wr': .5, 'kda': .5}, 'focus': {'wr': .6, 'dth': .4},
    'splitPush': {'gsh': .6, 'cspm': .4}, 'durability': {'dth': 1}, 'pathing': {'kp': .5, 'gsh': .5}, 'smite': {'wr': 1},
    'roaming': {'kp': .7, 'ksh': .3}, 'crack': {'dpm': .5, 'ksh': .5}, 'lateCarry': {'dpm': .6, 'gsh': .4}, 'survival': {'dth': 1},
    'engage': {'kp': .7, 'kda': .3}, 'protect': {'dth': .5, 'kda': .5},
}
SPREAD = 1.1
def build(r):
    role, target = r['role'], r['ovr']
    ca = REF[role] * target / 99
    keys = T + O + M + S[role]
    base = {k: sum(w * r['z'].get(m, 0) for m, w in PROFILE[k].items()) * SPREAD for k in keys}
    if role == 'JGL': base['laning'] = None
    if role == 'SUP': base['farming'] = None
    off = 0
    for _ in range(30):
        at = {k: (max(1, min(20, ca + off + v)) if v is not None else 0) for k, v in base.items()}
        d = target / 99 * REF[role] - raw({**at, 'laning': at.get('laning', 0), 'farming': at.get('farming', 0)}, role)
        if abs(d) < .01: break
        off += d
    at = {k: round(v) for k, v in at.items()}
    if role == 'JGL': at['laning'] = max(5, round(ca * .45))
    if role == 'SUP': at['farming'] = max(3, min(12, round(5 + r['z'].get('cspm', 0) * 1.5 + (ca - 17) * .5)))
    for _ in range(6):
        cur = ovr(at, role)
        if cur == target: break
        k = max(O, key=lambda x: at[x]) if cur > target else min(O, key=lambda x: at[x])
        at[k] = max(1, min(20, at[k] + (1 if cur < target else -1)))
    return {'t': [at[k] for k in T], 'o': [at[k] for k in O], 'm': [at[k] for k in M], 's': [at[k] for k in S[role]], 'ovr': ovr(at, role)}

out = {}
for r in rows:
    out[r['id']] = {**build(r), 'lvl': r['lvl'], 'league': r['lgkey'], 'team': r['s']['team'], 'g': r['s']['g'], 'pi': round(r['pi'], 2)}

# ---------- 2군 잠재력 (attr-auto.py 와 같게, 기준일 = 그해 1월 1일) ----------
POT_K, POT_AGE, REFD = 7.5, {16: 11, 17: 10, 18: 8, 19: 6, 20: 5, 21: 3, 22: 2}, date(Y, 1, 1)
def age_on(bd):
    y, m, d = map(int, bd[:10].split('-'))
    return REFD.year - y - ((REFD.month, REFD.day) < (m, d))
pot = {}
for r in rows:
    s = r['s']
    if r['lvl'] != 'cl' or not s.get('birth'): continue
    ag = age_on(s['birth'])
    if ag > 22: continue
    L1 = LG['leagues'].get({'LCK Challengers League': 'LCK', 'LoL Development League': 'LPL', 'NA Academy League': 'LCS'}.get(r['lgkey'], 'LCK'), LG['default'])
    w = s['g'] / (s['g'] + 60)
    v = a + POT_K * r['pi'] * w * L1['scale'] + L1['off'] + POT_AGE.get(ag, POT_AGE[17] if ag < 17 else 0)
    pot[r['id']] = min(99, max(r['ovr'], round(v)))

cl = [{'id': r['id'], 'name': r['s'].get('name') or r['s']['link'], 'realName': r['s'].get('realName'), 'nativeName': r['s'].get('nativeName'), 'role': r['role'],
       'team': r['s']['team'], 'circuit': r['lgkey'], 'nation': r['s'].get('nation'), 'birthdate': r['s'].get('birth'), 'link': r['s']['link'], 'g': r['s']['g']} for r in rows if r['lvl'] == 'cl']
J2 = lambda name, obj: json.dump(obj, open(os.path.join(PD, f'{Y}-{name}.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
J2('attrs', {'year': Y, 'note': '과거 시즌 능력치 (tools/past-attr.py, 지금 선수용 attr-auto.py 와 같은 방식 + 꾸준함 · 올프로 · 우승). 기준 선수는 OVR만 정한 값', 'scale': {'a': round(a, 2), 'b': round(b, 2)}, 'players': out})
J2('cl', {'year': Y, 'note': '2군 선수 명단 (LCK CL · LDL · NA Academy). tools/past-attr.py', 'players': cl})
J2('potential', {'year': Y, 'note': '2군 22세 이하 잠재력 (최고 OVR). tools/past-attr.py, attr-auto.py 와 같은 식 · 기준일 그해 1월 1일', 'players': pot})
print(f'눈금: OVR = {a:.1f} + {b:.2f} x 지수 (기준 {len(anc)}명) / 1군 {sum(r["lvl"] == "first" for r in rows)} · 2군 {len(cl)} · 잠재력 {len(pot)}')
print('기준 선수 (정한 값 / 공식 값):', ', '.join(f"{r['s']['link']} {FIX[r['id']]}/{round(a + b * r['pi'] * r['tier']['scale'] + r['tier']['off'])}" for r in sorted(anc, key=lambda r: -FIX[r['id']])))
