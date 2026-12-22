# 과거 시즌 잠재력 = 실제 커리어 정점 → data/past/{YEAR}-potential.json
#   과거 모드는 결과를 아는 시점이라, 지금 게임처럼 2군 성적으로 추정하지 않고 그 선수가 실제로 도달한 최고 수준을 쓴다
#   정점 = 그해 OVR, 그 뒤 해마다의 기록 OVR (data/past/{해}-stats.json, 같은 눈금), 지금 게임(2027 카드)의 OVR 중 가장 높은 값
#     해마다의 기록 OVR: tools/past-attr.py 와 같은 지표 · 리그 안 표준화 · 리그 등급 보정, 눈금은 {YEAR} 것 그대로 (팀 명성 · 꾸준함 · 상은 뺌)
#     10경기 미만인 해는 보지 않는다
#   대상: 그해 1월 1일 기준 24세 이하 (지금 게임도 24세까지만 성장 여지가 있다)
#   손으로 정한 값(MANUAL)이 있으면 그 값. 게임은 세이브마다 ±RAND 를 붙인다 (지금 게임 2군 잠재력은 ±3)
# 실행: YEAR=2022 python3 tools/past-attr.py && YEAR=2022 python3 tools/past-peak.py
import json, math, os
from datetime import date

Y = int(os.environ.get('YEAR', '2022'))
ROOT = os.path.join(os.path.dirname(__file__), '..', 'data')
PD = os.path.join(ROOT, 'past')
J = lambda f: json.load(open(f, encoding='utf8'))
LG = J(os.path.join(ROOT, 'leagues.json'))
A = J(os.path.join(PD, f'{Y}-attrs.json'))
SC = A['scale']
RAND = 2
MAX_AGE = 24
MIN_G = 10
MANUAL = {2022: {'22-peyz': 99, '22-lucid': 97}}.get(Y, {})
TIER_EXTRA = {'NA Academy League': {'tier': 5, 'off': -22, 'scale': .6, 'cap': 66}}
LIVE_YEAR = 2026   # 지금 게임 데이터(2027 카드)는 2026 시즌 기록 기준

# ---------- 해마다 기록 OVR (past-attr.py 와 같은 식) ----------
KEYS = ['kda', 'kp', 'dth', 'cspm', 'gsh', 'dpm', 'vspm', 'ksh', 'wr']
W = {'TOP': {'kda': .25, 'gsh': .25, 'dpm': .15, 'dth': .1, 'kp': .05, 'wr': .2},
     'JGL': {'kda': .25, 'kp': .24, 'gsh': .14, 'dth': .1, 'dpm': .05, 'wr': .22},
     'MID': {'kda': .25, 'gsh': .15, 'dpm': .25, 'kp': .1, 'dth': .05, 'wr': .2},
     'BOT': {'kda': .2, 'gsh': .2, 'dpm': .25, 'dth': .1, 'kp': .05, 'wr': .2},
     'SUP': {'kda': .2, 'kp': .25, 'vspm': .2, 'dth': .1, 'wr': .25}}
PRIOR, FEW = 25, 40
def metrics(s):
    m = max(s['min'], 1)
    return {'kda': (s['k'] + s['a']) / max(s['d'], 1), 'kp': (s['k'] + s['a']) / max(s['tk'], 1), 'dth': s['d'] / m,
            'cspm': s['cs'] / m, 'gsh': s['gold'] / max(s['tg'], 1), 'dpm': s['dmg'] / m, 'vspm': s['vs'] / m,
            'ksh': s['k'] / max(s['tk'], 1), 'wr': s['w'] / max(s['g'], 1)}
def fit(rs):
    mu = {k: sum(r['m'][k] for r in rs) / len(rs) for k in KEYS}
    sd = {k: math.sqrt(sum((r['m'][k] - mu[k]) ** 2 for r in rs) / len(rs)) or 1 for k in KEYS}
    return mu, sd
def intl_bonus(s):
    i = s.get('intl')
    if not i or i['g'] < 5: return 0
    return min(i['g'], 80) / 80 * .9 + (i['w'] / i['g'] - .5) * 2 * min(i['g'], 40) / 40
EMF = os.path.join(PD, f'{Y}-emea.json')
EM = J(EMF)['years'] if os.path.exists(EMF) else {}   # LEC 2군 선수의 해마다 유럽 지역 리그 기록 (tools/scrape/past-emea.mjs)
def year_ovr(y):
    f = os.path.join(PD, f'{y}-stats.json')
    if not os.path.exists(f): return {}
    ps = J(f)['players']; have = {s['link'].lower() for s in ps}; ps += [s for s in EM.get(str(y), []) if s['link'].lower() not in have]
    rows = [{'s': s, 'm': metrics(s), 'role': s['role'], 'lg': s['league'], 'lvl': s['lvl']} for s in ps if s.get('role') in W]
    for r in rows: r['tier'] = (LG['leagues'].get(r['lg']) if r['lvl'] == 'first' else LG['circuits'].get(r['lg']) or TIER_EXTRA.get(r['lg'])) or LG['default']
    pool = {role: fit([r for r in rows if r['role'] == role and r['s']['g'] >= 15 and r['tier']['tier'] <= 3]) for role in W}
    fits = {}
    out = {}
    for r in rows:
        if r['lg'] == 'EMEA Masters' and not r['s'].get('our'): continue   # 표준화에만 쓴다
        key = (r['role'], r['lg'])
        if key not in fits:
            rs = [x for x in rows if x['role'] == r['role'] and x['lg'] == r['lg'] and x['s']['g'] >= 15]
            fits[key] = fit(rs) if len(rs) >= 8 else pool[r['role']]
        mu, sd = fits[key]
        g = r['s']['g']
        z = {k: ((g * r['m'][k] + PRIOR * mu[k]) / (g + PRIOR) - mu[k]) / sd[k] for k in KEYS}
        z['dth'] = -z['dth']
        pi = sum(w * z[k] for k, w in W[r['role']].items()) + intl_bonus(r['s']) - .8 * max(0, 1 - g / FEW)
        v = max(40, min(r['tier']['cap'], round(SC['a'] + SC['b'] * pi * r['tier']['scale'] + r['tier']['off'])))
        out[r['s']['link'].lower()] = (v, r['lg'], g)   # 정점에는 MIN_G 경기 이상인 해만 쓴다 (아래)
    return out
YEARS = {y: year_ovr(y) for y in range(Y + 1, LIVE_YEAR)}

# ---------- 지금 게임(2027 카드) OVR ----------
T_ = ['mechanics', 'laning', 'farming', 'reflex']; O_ = ['mapAwareness', 'rotation', 'objective', 'vision', 'teamfight']; M_ = ['composure', 'focus']
S_ = {'TOP': ['splitPush', 'durability'], 'JGL': ['pathing', 'smite'], 'MID': ['roaming', 'crack'], 'BOT': ['lateCarry', 'survival'], 'SUP': ['engage', 'protect']}
SKIP = {'JGL': ['laning'], 'SUP': ['farming']}
REF = {'TOP': 19.34, 'JGL': 19.65, 'MID': 19.67, 'BOT': 19.39, 'SUP': 19.80}
def sheet_ovr(x, role):
    a = {**dict(zip(T_, x['t'])), **dict(zip(O_, x['o'])), **dict(zip(M_, x['m'])), **dict(zip(S_[role], x['s']))}
    sk = SKIP.get(role, [])
    avg = lambda ks: sum(a[k] for k in ks if k not in sk) / len([k for k in ks if k not in sk])
    return round((.4 * avg(T_) + .3 * avg(O_) + .1 * avg(M_) + .2 * avg(S_[role])) / REF[role] * 99)
live = {}
manual = J(os.path.join(ROOT, 'attributes.json'))['players']
auto = J(os.path.join(ROOT, 'attributes-auto-v2.json'))['players']
fix = {k: v for k, v in LG.get('fix', {}).items() if not k.startswith('_')}
for p in J(os.path.join(ROOT, 'players.json'))['players'] + J(os.path.join(ROOT, 'cl.json'))['players']:
    if p.get('role') not in S_ or not p.get('sourcePage'): continue
    v = sheet_ovr(manual[p['id']], p['role']) if p['id'] in manual else fix.get(p['id']) or (auto.get(p['id']) or {}).get('ovr')
    if v: live[p['sourcePage'].lower()] = v

# ---------- 정점 ----------
BASE = {p['id']: p for p in J(os.path.join(PD, f'{Y}.json'))['players']}
CL = {p['id']: p for p in J(os.path.join(PD, f'{Y}-cl.json'))['players']}
ST = {s['link'].lower(): s for s in J(os.path.join(PD, f'{Y}-stats.json'))['players']}
def age_on(bd):
    y, m, d = map(int, bd[:10].split('-'))
    return Y - y - ((1, 1) < (m, d))
if __name__ == '__main__':   # tools/past-debuts.py 가 위 함수 · 표를 가져다 쓴다
  out, detail = {}, {}
  for pid, x in A['players'].items():
      p = CL.get(pid) or BASE.get(pid) or {}
      bd = p.get('birthdate') or p.get('birth')
      link = (p.get('link') or '').lower()
      if not link: continue
      # 생년월일이 없는 선수(LDL 등)는 나이 대신 실제 기록만 본다: 이후에 더 잘했으면 오르고, 아니면 지금 OVR 그대로
      if bd and age_on(bd) > MAX_AGE: continue
      cand = [(x['ovr'], str(Y))] + [(YEARS[y][link][0], str(y)) for y in YEARS if link in YEARS[y] and YEARS[y][link][2] >= MIN_G] + ([(live[link], f'{LIVE_YEAR}(지금 게임)')] if link in live else [])
      best = max(cand)
      v = MANUAL.get(pid, best[0])
      out[pid] = min(99, max(x['ovr'], v))
      detail[pid] = {'by': '직접' if pid in MANUAL else best[1], 'path': {c[1]: c[0] for c in cand}}
      if not bd: detail[pid]['noBirth'] = 1
  json.dump({'year': Y, 'rand': RAND, 'note': f'잠재력(최고 OVR) = 실제 커리어 정점 (tools/past-peak.py). {Y}년 1월 1일 기준 {MAX_AGE}세 이하(생년월일 없으면 기록만 봄). 게임은 세이브마다 ±{RAND}',
             'players': out, 'detail': detail}, open(os.path.join(PD, f'{Y}-potential.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
  print(f'잠재력 {len(out)}명 (해마다 기록: {", ".join(f"{y} {len(v)}명" for y, v in YEARS.items())} · 지금 게임 {len(live)}명)')
