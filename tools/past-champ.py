# 레거시 모드: 그해 프로 경기 챔피언 자료 → data/past/era/{YEAR}/
#   champ-stats.json  챔피언 승률 · 시간대별 승률 · 매치업 · 시너지 · 아이템 빌드 · 주문 (tools/scrape/champ-stats.mjs 와 같은 형식)
#   draft-model.json  밴픽 모델: 학습 가중치는 지금 것 그대로, 메타(픽+밴 비율) · 포지션 · 같이 고르는 조합만 그해 기록으로
#   items.json        아이템 이름 · 가격 · 재료 (그해 월즈 패치 Data Dragon, tools/scrape/items.mjs 와 같은 형식)
#   item-stats.json   아이템 능력치 (Data Dragon 설명의 <stats> 줄에서, tools/scrape/champ-base.mjs 와 같은 단위)
#   + assets/items/<id>.png 없는 아이콘
# 입력: tools/scrape/out/past-{YEAR}-sp.json · past-{YEAR}-pb.json (YEAR=2022 node tools/scrape/past-champ.mjs)
# 실행: YEAR=2022 python3 tools/past-champ.py
import json, os, re, math, collections, urllib.request

YEAR = int(os.environ.get('YEAR', 2022))
PATCH = {2015: '5.18.1', 2016: '6.18.1', 2017: '7.18.1', 2018: '8.19.1', 2019: '9.19.1', 2020: '10.19.1', 2021: '11.19.1', 2022: '12.18.1', 2023: '13.19.1', 2024: '14.18.1', 2025: '15.18.1'}[YEAR]   # 그해 월즈 패치
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUTD = os.path.join(ROOT, 'data/past/era', str(YEAR))   # 연도별(레거시 시작 연도와 상관없이 그해 경기에 쓴다)
os.makedirs(OUTD, exist_ok=True)
SC = os.path.join(ROOT, 'tools/scrape')
sp = json.load(open(os.path.join(SC, f'out/past-{YEAR}-sp.json'), encoding='utf8'))
pb = json.load(open(os.path.join(SC, f'out/past-{YEAR}-pb.json'), encoding='utf8'))
ROLE = {'Top': 'TOP', 'Jungle': 'JGL', 'Mid': 'MID', 'Bot': 'BOT', 'Support': 'SUP'}
ROLES = ['TOP', 'JGL', 'MID', 'BOT', 'SUP']
# Leaguepedia 이름 → Data Dragon 이름 (같은 아이템, 표기만 다름)
ALIAS = {'Navori Quickblades': 'Navori Flickerblade'}   # 2024 중간에 이름이 바뀐 아이템

# ---------- champ-stats ----------
games = {}
for r in sp:
    role = ROLE.get(r.get('R') or '')
    if not role or not r.get('C'): continue
    g = games.setdefault(r['G'], {'len': float(r.get('Len') or 30), 'B': {}, 'R': {}})
    g['B' if r.get('S') == '1' else 'R'][role] = r
champ, mu, syn = {}, {}, {}
def add(o, k, w):
    x = o.setdefault(k, {'g': 0, 'w': 0}); x['g'] += 1; x['w'] += 1 if w else 0; return x
bucket = lambda L: 0 if L < 27 else 1 if L < 33 else 2
n_games = 0
for g in games.values():
    if len(g['B']) < 5 or len(g['R']) < 5: continue
    n_games += 1
    for side in 'BR':
        me, op = g[side], g['R' if side == 'B' else 'B']
        for role, r in me.items():
            win = r.get('W') == 'Yes'
            c = champ.setdefault(r['C'], {'g': 0, 'w': 0, 'roles': {}, 'len': [[0, 0], [0, 0], [0, 0]], 'items': collections.Counter(), 'spells': collections.Counter(), 'k': 0, 'd': 0, 'a': 0})
            c['g'] += 1; c['w'] += 1 if win else 0; add(c['roles'], role, win)
            b = c['len'][bucket(g['len'])]; b[0] += 1; b[1] += 1 if win else 0
            for f, k in (('K', 'k'), ('D', 'd'), ('A', 'a')): c[k] += int(r.get(f) or 0)
            for it in (r.get('I') or '').split(';'):
                it = it.strip()
                if it: c['items'][ALIAS.get(it, it)] += 1
            for s in (r.get('SS') or '').split(','):
                s = s.strip()
                if s: c['spells'][s] += 1
            o = op.get(role)
            if o:
                x = add(mu, f"{role}|{r['C']}|{o['C']}", win)
                x['cs'] = x.get('cs', 0) + (int(r.get('CS') or 0) - int(o.get('CS') or 0)) / g['len']
                x['gd'] = x.get('gd', 0) + (int(r.get('Gold') or 0) - int(o.get('Gold') or 0)) / g['len']
        for a, b2 in (('BOT', 'SUP'), ('JGL', 'MID'), ('JGL', 'TOP'), ('MID', 'SUP')):
            if a in me and b2 in me: add(syn, f"{a}-{b2}|{me[a]['C']}|{me[b2]['C']}", me[a].get('W') == 'Yes')
cs = {'meta': {'source': 'Leaguepedia ScoreboardPlayers+ScoreboardGames', 'year': YEAR, 'games': n_games}, 'champs': {}, 'matchups': {}, 'synergy': {}}
for c, x in champ.items():
    cs['champs'][c] = {'g': x['g'], 'w': x['w'], 'roles': x['roles'], 'len': x['len'],
                       'kda': [round(x['k'] / x['g'], 1), round(x['d'] / x['g'], 1), round(x['a'] / x['g'], 1)],
                       'items': x['items'].most_common(12), 'spells': x['spells'].most_common(4)}
for k, x in mu.items():
    if x['g'] >= 3: cs['matchups'][k] = [x['g'], x['w'], round(x['cs'] / x['g'], 2), round(x['gd'] / x['g'])]
for k, x in syn.items():
    if x['g'] >= 3: cs['synergy'][k] = [x['g'], x['w']]
json.dump(cs, open(os.path.join(OUTD, 'champ-stats.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(f'champ-stats: 경기 {n_games} · 챔피언 {len(cs["champs"])} · 매치업 {len(cs["matchups"])} · 시너지 {len(cs["synergy"])}')

# ---------- draft-model ----------
NONE = {'none', 'loss of ban', ''}
pres, roles, single, pair = collections.Counter(), collections.defaultdict(collections.Counter), collections.Counter(), collections.Counter()
npb = 0
for r in pb:
    picks = {t: [r.get(f'p{t}{i}') or '' for i in range(1, 6)] for t in (1, 2)}
    if any(not p or p.lower() in NONE for t in (1, 2) for p in picks[t]): continue
    npb += 1
    for t in (1, 2):
        for i in range(1, 6):
            for k in ('p', 'b'):
                c = r.get(f'{k}{t}{i}') or ''
                if c.lower() not in NONE: pres[c] += 1
            ro = ROLE.get(r.get(f'r{t}{i}') or '')
            if ro: roles[picks[t][i - 1]][ro] += 1
        p = sorted(picks[t])
        for i in range(5):
            single[p[i]] += 1
            for j in range(i + 1, 5): pair[(p[i], p[j])] += 1
m = json.load(open(os.path.join(ROOT, 'data/draft-model.json'), encoding='utf8'))
meta = {c: round(v / npb, 4) for c, v in pres.items()}
m['meta'] = meta; m['meta_season'] = dict(meta); m['meta_season_year'] = str(YEAR); m['meta_games'] = npb
m['roles'] = {c: {ro: round(v / sum(R.values()), 3) for ro, v in R.items() if v / sum(R.values()) >= .05} for c, R in roles.items()}
m['pairs'] = {}
npair = npb * 2
for (a, b), n in pair.items():
    if n >= 6:
        exp = single[a] * single[b] / (npair * 2.5) + .5; lift = math.log((n + .5) / exp)
        if lift > .3: m['pairs'][a + '|' + b] = round(lift, 3)
if 'by_mode' in m and 'classic' in m['by_mode']: m['by_mode']['fearless'] = m['by_mode']['classic']   # 피어리스 없던 해: 일반 밴픽 가중치
m['source'] = {'games': npb, 'from': f'{YEAR}-01-01', 'to': f'{YEAR}-12-31', 'legacy': True}
json.dump(m, open(os.path.join(OUTD, 'draft-model.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(f'draft-model: 밴픽 {npb}게임 · 메타 {len(meta)} · 조합 {len(m["pairs"])} · 상위', sorted(meta.items(), key=lambda x: -x[1])[:8])

# ---------- items · item-stats (Data Dragon 그해 월즈 패치) ----------
def dd(path):
    f = os.path.join(SC, '.cache', 'dd-' + PATCH + '-' + path.replace('/', '_'))
    if not os.path.exists(f):
        with urllib.request.urlopen(f'https://ddragon.leagueoflegends.com/cdn/{PATCH}/{path}', timeout=60) as r: open(f, 'wb').write(r.read())
    return open(f, 'rb').read()
en = json.loads(dd('data/en_US/item.json'))['data']; ko = json.loads(dd('data/ko_KR/item.json'))['data']
by_name, by_id = {}, {}
for iid, it in en.items():
    if not (it.get('maps') or {}).get('11') or not it.get('gold'): continue
    k = it['name'].lower(); prev = by_name.get(k)
    if prev and (prev['gold'].get('purchasable') or not it['gold'].get('purchasable')) and int(prev['id']) < 10000: continue
    by_name[k] = {'id': iid, **it}; by_id[iid] = {'id': iid, **it}
# 시작 · 서폿 퀘스트 · 와드 (경기 기록의 마지막 아이템 칸에는 잘 안 나온다)
EXTRA = ["Doran's Blade", "Doran's Ring", "Doran's Shield", 'Emberknife', 'Hailblade', "Spellthief's Edge", 'Relic Shield', 'Steel Shoulderguards', 'Spectral Sickle',
         'Frostfang', 'Shard of True Ice', "Targon's Buckler", 'Bulwark of the Mountain', 'Runesteel Spaulders', 'Pauldrons of Whiterock', 'Harrowing Crescent', 'Black Mist Scythe',
         'Gustwalker Hatchling', 'Mosstomper Seedling', 'Scorchclaw Pup', 'World Atlas', 'Runic Compass', 'Bounty of Worlds', 'Celestial Opposition',
         'Control Ward', 'Stealth Ward', 'Oracle Lens', 'Farsight Alteration', 'Health Potion', 'Plated Steelcaps', 'Dark Seal', 'Tear of the Goddess', 'Cull']
used = {n for x in cs['champs'].values() for n, _ in x['items']} | set(EXTRA)
out = {}
def put(name, it):
    if not it or name in out: return
    k = ko.get(it['id'], {})
    out[name] = {'id': it['id'], 'ko': k.get('name') or name, 'gold': it['gold']['total'], 'tags': it.get('tags') or [], 'boots': 'Boots' in (it.get('tags') or []),
                 'from': [by_id[f]['name'] for f in it.get('from') or [] if f in by_id], 'depth': it.get('depth') or 1}
    if 'Mythic' in it.get('description', ''): out[name]['mythic'] = True
    for f in it.get('from') or []:
        if f in by_id: put(by_id[f]['name'], by_id[f])
miss = []
for n in sorted(used):
    it = by_name.get(n.lower())
    if it: put(n, it)
    else: miss.append(n)
json.dump({'meta': {'source': 'Riot Data Dragon', 'version': PATCH}, 'items': out}, open(os.path.join(OUTD, 'items.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
# 능력치: 설명의 <stats> 줄 (예: <attention>60</attention> Attack Damage)
STAT = {'Attack Damage': 'ad', 'Ability Power': 'ap', 'Health': 'hp', 'Armor': 'arm', 'Magic Resist': 'mr', 'Attack Speed': 'as', 'Critical Strike Chance': 'crit',
        'Mana': 'mp', 'Ability Haste': 'ah', 'Lethality': 'leth', 'Armor Penetration': 'armPen', 'Base Health Regen': 'hp5', 'Base Mana Regen': 'mp5',
        'Life Steal': 'ls', 'Omnivamp': 'omni', 'Heal and Shield Power': 'hsp', 'Critical Strike Damage': 'critD'}
ist = {}
for name, o in out.items():
    it = by_id[o['id']]; d = {}
    m2 = re.search(r'<stats>(.*?)</stats>', it.get('description', ''), re.S)
    for v, pc, lab in re.findall(r'<attention>\s*([\d.]+)(%?)\s*</attention>\s*([A-Za-z ]+?)\s*(?=<br>|$)', m2.group(1) if m2 else ''):
        lab = lab.strip(); v = float(v); pct = pc == '%'
        if lab == 'Move Speed': d['msP' if pct else 'ms'] = v
        elif lab == 'Magic Penetration': d['mpenP' if pct else 'mpen'] = v
        elif lab in STAT: d[STAT[lab]] = v
    d = {k: (int(v) if v == int(v) else v) for k, v in d.items() if v}
    ist[name] = d
json.dump({'meta': {'source': 'Riot Data Dragon ' + PATCH + ' (설명의 능력치 줄)'}, 'items': ist}, open(os.path.join(OUTD, 'item-stats.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
# 아이콘
os.makedirs(os.path.join(ROOT, 'assets/items'), exist_ok=True)
got = 0
for o in out.values():
    f = os.path.join(ROOT, 'assets/items', o['id'] + '.png')
    if os.path.exists(f): continue
    open(f, 'wb').write(dd(f'img/item/{o["id"]}.png')); got += 1
print(f'items: {PATCH} · {len(out)}개 (신화 {sum(1 for x in out.values() if x.get("mythic"))}) · 아이콘 새로 {got} · 이름 못 찾음: {", ".join(n for n in miss if n not in EXTRA) or "없음"}')
