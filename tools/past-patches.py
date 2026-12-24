# 레거시 모드: 2022년부터 지금까지 실제 패치마다 챔피언 기본 능력치 · 재사용 대기 · 마나 · 스킬 이름과 설명 → data/past/champ-patches.json
#   게임 날짜에 맞는 값을 next/src/legacy/patches.ts가 얹는다. 날짜 = Data Dragon에 올라온 날 (Last-Modified, 실제 패치 날짜와 같다)
#   Data Dragon의 지금 값과 우리 자료(data/champ-base.json)가 다른 스킬(충전식 등 표기 방식이 다름)은 건드리지 않는다
#   피해량 · 계수는 Data Dragon에 없어서 지금 값 그대로. 방식이 바뀐 스킬은 engine/combat/kits-old.ts
# 실행: python3 tools/past-patches.py [받아 둘 폴더]
import json, os, sys, re, urllib.request, email.utils, difflib
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); DD = 'https://ddragon.leagueoflegends.com'
DIR = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tools/scrape/.cache/dd'); os.makedirs(DIR, exist_ok=True)
def get(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'data-script/1.0'}), timeout=90) as r: return r.read(), r.headers.get('Last-Modified')
CUR = json.load(open(os.path.join(ROOT, 'data/champions.json'), encoding='utf8')); NOWV = CUR['meta']['patch']; key = lambda v: [int(x) for x in v.split('.')]
vers = {}
for v in json.loads(get(DD + '/api/versions.json')[0]):
    if re.fullmatch(r'\d+\.\d+\.\d+', v) and [12, 1] <= key(v)[:2] <= key(NOWV)[:2]: k = '.'.join(v.split('.')[:2]); vers[k] = max(vers.get(k, v), v, key=key)
vers = sorted(vers.values(), key=key)
def load(v):
    f = os.path.join(DIR, v + '.json')
    if not os.path.exists(f) or not os.path.exists(f + '.d'):
        b, d = get(f'{DD}/cdn/{v}/data/ko_KR/championFull.json'); open(f, 'wb').write(b); open(f + '.d', 'w').write(email.utils.parsedate_to_datetime(d).strftime('%Y-%m-%d'))
    return json.load(open(f, encoding='utf8'))['data'], open(f + '.d').read()
with ThreadPoolExecutor(6) as ex: P = list(ex.map(load, vers))
B = json.load(open(os.path.join(ROOT, 'data/champ-base.json'), encoding='utf8'))['champs']
STAT = {'hp': 'hp', 'hpL': 'hpperlevel', 'hp5': 'hpregen', 'hp5L': 'hpregenperlevel', 'mp': 'mp', 'mpL': 'mpperlevel', 'mp5': 'mpregen', 'mp5L': 'mpregenperlevel', 'arm': 'armor', 'armL': 'armorperlevel',
        'mr': 'spellblock', 'mrL': 'spellblockperlevel', 'ad': 'attackdamage', 'adL': 'attackdamageperlevel', 'as': 'attackspeed', 'asL': 'attackspeedperlevel', 'range': 'attackrange', 'ms': 'movespeed'}
nums = lambda s: [float(x) if '.' in x else int(x) for x in str(s).split('/')]
clean = lambda s: re.sub(r'\s+', ' ', re.sub(r'%i:\w+%', '', re.sub(r'<[^>]+>', '', s))).strip()
def full(v, n): return v * n if len(v) == 1 else v
def steps(vals):   # [(날짜, 값)] → 바뀐 때만
    o = []
    for d, v in vals:
        if v is not None and (not o or o[-1][1] != v): o.append([d, v])
    return o
# 한국어 설명이 실제 패치보다 늦게 고쳐졌거나(아리 패시브 12.3) 잘못 적혀 있던 것(카르마 패시브)
LATE = {('Ahri', 'P', '2022-08-09'): '2022-02-01'}; SKIP = {('Karma', 'P')}
out, skip = {}, []
last = P[-1][0]
for c, b in B.items():
    if c not in last: continue
    S = [(d, x[c]) for x, d in P if c in x]; now = last[c]; r = {}
    for k, dk in STAT.items():
        if b.get(k) is None: continue
        st = steps([(d, x['stats'][dk] if k != 'adL' or x['stats'][dk] else None) for d, x in S])   # adL: 요즘 자료는 0으로 비어 있다
        if st and abs(b[k] - st[-1][1]) > .011:   # 자료가 늦게 따라온 칸: 마지막 값만 우리 자료로
            if len(st) == 1 or abs(b[k] / (st[-1][1] or 1) - 1) > .25: skip.append(f'{c}.{k} {b[k]}/{st[-1][1]}'); continue
            st[-1][1] = b[k]
        if len(st) > 1: r[k] = st
    for i, q in enumerate('QWER'):
        s = (b.get('sk') or {}).get(q)
        if not s: continue
        for k, dk in (('cd', 'cooldownBurn'), ('cost', 'costBurn')):
            if not s.get(k): continue
            n = len(s[k]); cur = full(nums(now['spells'][i][dk]), n)
            if len(cur) != n or any(abs(a - e) > .06 for a, e in zip(cur, s[k])): skip.append(f'{c}.{q}.{k}'); continue
            st = steps([(d, (lambda v: v if len(v) == n and (k == 'cost' or min(v) > 0) else None)(full(nums(x['spells'][i][dk]), n))) for d, x in S])
            if len(st) > 1: r[q + '.' + k] = st
    for i, q in enumerate('PQWER'):
        T = lambda x: (lambda y: [y['name'], clean(y['description'])])(x['passive'] if q == 'P' else x['spells'][i - 1])
        st, cur = [], T(now)
        for d, x in S:   # 글자 몇 개 다듬은 것은 빼고 내용이 바뀐 때만
            t = T(x)
            if not st or st[-1][1][0] != t[0] or difflib.SequenceMatcher(None, st[-1][1][1], t[1]).ratio() < .93: st.append([d, t])
        if len(st) > 1 and (c, q) not in SKIP: st[-1][1] = cur; st = [[LATE.get((c, q, x), x), y] for x, y in st]; r[q + '.text'] = st
    if r: out[c] = r
json.dump({'meta': {'source': 'Riot Data Dragon', 'to': NOWV}, 'patches': [['.'.join(v.split('.')[:2]), d] for v, (_, d) in zip(vers, P)], 'champs': out}, open(os.path.join(ROOT, 'data/past/champ-patches.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(vers), '패치', len(out), '챔피언 · 뺀 칸', len(skip), skip[:60])
if '--text' in sys.argv:
    for c, r in out.items():
        for k, v in r.items():
            if k.endswith('.text'): print(c, k[0], ' | '.join(d for d, _ in v[1:]))
