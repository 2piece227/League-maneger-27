#!/usr/bin/env python3
"""레거시 모드: 사진이 없는 1군 · 2군 · 신인 · 코치의 사진 주소를 채운다 (Leaguepedia PlayerImages)
위키 문서 이름이 정확히 같은 사람만 쓰고, 그 시기(2군 · 1군은 시작 연도 초, 신인은 데뷔 날)에 가장 가까운 사진을 고른다. 없으면 위키 선수 문서의 대표 사진.
실행: YEAR=2022 python3 tools/scrape/past-photos.py   (tools/past-build.py · past-debuts.py 다음)
"""
import json, os, re, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
Y = int(os.environ.get('YEAR', '2022')); R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'past')
API = 'https://lol.fandom.com/api.php?format=json&'
def get(**q):
    for i in range(8):
        try:
            with urllib.request.urlopen(urllib.request.Request(API + urllib.parse.urlencode(q), headers={'User-Agent': 'data-script/1.0'}), timeout=40) as r: d = json.load(r)
            if 'error' not in d: time.sleep(1); return d
            print('다시', d['error'].get('code'), flush=True)
        except Exception as e: print('다시', e, flush=True)
        time.sleep(6 * (i + 1))
    raise SystemExit('위키 응답 없음')
def cargo(**q):
    out = []
    for off in range(0, 20000, 500):
        L = get(action='cargoquery', limit=500, offset=off, **q)['cargoquery']; out += [x['title'] for x in L]
        if len(L) < 500: return out
load = lambda p: json.load(open(os.path.join(R, p), encoding='utf8'))
F = {n: load(f'{Y}/{n}.json') for n in ('players', 'cl', 'debuts')}
link = {p['id']: p['link'] for p in load(f'{Y}-debuts.json')['players']}
need = [(p, p.get('sourcePage') or link.get(p['id']) or p['name'], p.get('join') or f'{Y}-02-01') for n in F for p in F[n]['players'] if not p.get('photo')]
low = lambda s: s.replace('_', ' ').lower()
names = sorted({n for _, n, _ in need}); page, img, rows = {}, {}, {}
quote = lambda L: ','.join('"%s"' % x.replace('"', '') for x in L)
for i in range(0, len(names), 60):
    for x in cargo(tables='PlayerRedirects=PR,Players=PL', join_on='PR.OverviewPage=PL.OverviewPage', fields='PR.AllName=a,PR.OverviewPage=o,PL.Image=i', where=f'PR.AllName IN ({quote(names[i:i + 60])})'):
        page[low(x['a'])] = x['o']; img[x['o']] = x.get('i')
O = sorted(set(page.values()))
for i in range(0, len(O), 60):
    for x in cargo(tables='PlayerImages=PI,PlayerRedirects=PR', join_on='PI.Link=PR.AllName', fields='PI.FileName=f,PR.OverviewPage=o,PI.SortDate=d', where=f'PR.OverviewPage IN ({quote(O[i:i + 60])})'):
        if x.get('f'): rows.setdefault(x['o'], []).append((x.get('d') or '', x['f']))
t = lambda s: int(s[:4]) * 12 + int(s[5:7] or 6) if re.match(r'\d{4}-\d\d', s) else 0
pick = {}
for p, n, day in need:
    o = page.get(low(n)); L = rows.get(o, [])
    f = min(L, key=lambda r: abs(t(r[0]) - t(day)))[1] if L else img.get(o)
    if f: pick[p['id']] = f.replace('File:', '')
url, A = {}, sorted(set(pick.values()))
for i in range(0, len(A), 40):
    d = get(action='query', prop='imageinfo', iiprop='url', iiurlwidth=640, titles='|'.join('File:' + x for x in A[i:i + 40]))['query']; back = {n['to']: n['from'] for n in d.get('normalized', [])}
    for g in d['pages'].values():
        if g.get('imageinfo'): url[back.get(g['title'], g['title'])[5:]] = g['imageinfo'][0].get('thumburl') or g['imageinfo'][0]['url']
for p, _, _ in need: p['photo'] = url.get(pick.get(p['id'])) or None
for n, d in F.items():
    json.dump(d, open(os.path.join(R, str(Y), n + '.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print(n, '사진', sum(bool(p.get('photo')) for p in d['players']), '/', len(d['players']))
print('문서 없음', len([1 for _, n, _ in need if low(n) not in page]), [n for _, n, _ in need if low(n) not in page][:20])
