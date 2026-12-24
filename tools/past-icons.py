# 레거시 모드: 2022년 이후 바뀐 챔피언 아이콘 · 스킬 아이콘 · 큰 그림의 옛 그림 → assets/champions/old/*.webp · data/past/champ-icons.json {챔피언: {칸: [[날짜, 경로], …, [날짜, 0(지금 그림)]]}}
#   그림 비교로 찾는다 (32×32 평균 차이 > 10). 완전히 리메이크된 챔피언의 스킬 아이콘은 past-rework.py가 만든 spell/old를 쓴다
# 실행: python3 tools/past-patches.py <폴더> 다음에 python3 tools/past-icons.py <같은 폴더> [그림 받아 둘 폴더]
import json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageChops, ImageStat
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); DIR = sys.argv[1]; IM = sys.argv[2] if len(sys.argv) > 2 else DIR + '/im'; os.makedirs(IM, exist_ok=True)
OUT = os.path.join(ROOT, 'assets/champions/old'); os.makedirs(OUT, exist_ok=True)
vers = sorted((f[:-5] for f in os.listdir(DIR) if f.endswith('.json') and os.path.exists(f'{DIR}/{f}.d') and [int(x) for x in f[:-5].split('.')[:2]] <= [16, 22]), key=lambda v: [int(x) for x in v.split('.')])
J = {v: json.load(open(f'{DIR}/{v}.json', encoding='utf8'))['data'] for v in vers}; day = {v: open(f'{DIR}/{v}.json.d').read() for v in vers}
def get(u, name):
    f = f'{IM}/{name}'
    if not os.path.exists(f):
        with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'data-script/1.0'}), timeout=60) as r: b = r.read()
        open(f, 'wb').write(b)
    return Image.open(f).convert('RGB')
def pic(v, c, k):
    x = J[v][c]
    u = {'icon': 'champion/' + x['image']['full'], 'P': 'passive/' + x['passive']['image']['full']}.get(k) or 'spell/' + x['spells']['QWER'.index(k)]['image']['full']
    return get(f'https://ddragon.leagueoflegends.com/cdn/{v}/img/{u}', (v + '/img/' + u).replace('/', '_'))
def same(a, b): return a is b or sum(ImageStat.Stat(ImageChops.difference(a.resize((32, 32)), b.resize((32, 32)))).mean) / 3 <= 10
def find(c, k, lo, hi):   # 바뀐 판의 번호들
    if same(pic(vers[lo], c, k), pic(vers[hi], c, k)): return []
    if hi - lo == 1: return [hi]
    m = (lo + hi) // 2; return find(c, k, lo, m) + find(c, k, m, hi)
GONE = {'Udyr', 'AurelionSol', 'Skarner'}
def one(a):
    c, k = a; have = [i for i, v in enumerate(vers) if c in J[v]]
    if not have or have[0] == len(vers) - 1: return c, k, None
    H = find(c, k, have[0], have[-1])
    if not H: return c, k, None
    if k in 'PQWER' and c in GONE: return c, k, None
    o, start = [], have[0]
    for n, h in enumerate(H):
        im = pic(vers[h - 1], c, k); im = im.resize({'icon': (96, 96)}.get(k, (48, 48)), Image.LANCZOS)
        f = f'assets/champions/old/{c}_{k}{n or ""}.webp'; im.save(os.path.join(ROOT, f), quality=82); o.append([day[vers[start]], f]); start = h
    return c, k, o + [[day[vers[start]], 0]]
with ThreadPoolExecutor(12) as ex:
    A = list(ex.map(one, [(c, k) for c in J[vers[-1]] for k in ('icon', 'P', 'Q', 'W', 'E', 'R')]))
    def art(a):   # 큰 그림: 첫 판(12.1)과 지금 우리 그림이 다르면 옛 그림. 바뀐 날은 아이콘이 바뀐 날 (아이콘이 이 그림에서 나온다)
        c, st = a; x = J[vers[0]].get(c)
        if not x: return c, 'splash', None
        im = get(f'https://raw.communitydragon.org/12.1/plugins/rcp-be-lol-game-data/global/default/v1/champion-splashes/uncentered/{x["key"]}/{x["key"]}000.jpg', f'12.1_splash_{c}.jpg').resize((760, 448), Image.LANCZOS)
        if same(im, Image.open(f'{ROOT}/assets/champions/splash/{c}.webp').convert('RGB')): return c, 'splash', None
        f = f'assets/champions/old/{c}_splash.webp'; im.save(os.path.join(ROOT, f), quality=80); return c, 'splash', [[day[vers[0]], f], [st[-1][0], 0]]
    A += list(ex.map(art, [(c, v) for c, k, v in A if v and k == 'icon']))
R = {}
for c, k, v in A:
    if v: R.setdefault(c, {})[k] = v
json.dump(R, open(os.path.join(ROOT, 'data/past/champ-icons.json'), 'w'), separators=(',', ':'))
print(len(R), '챔피언', sum(map(len, R.values())), '칸'); [print(c, {k: [d for d, _ in v[1:]] for k, v in r.items()}) for c, r in R.items()]
