#!/usr/bin/env python3
# LC22 카드 중 사진이 없는 선수의 사진 주소 → data/past/2022-lc-photos.json (Leaguepedia PlayerImages, 2022년에 가장 가까운 사진)
#   실행: python3 tools/scrape/lc22-photos.py && python3 tools/lc22-build.py
#   같은 닉네임의 다른 사람은 넣지 않는다: 위키 문서 이름을 id와 같은 식으로 바꿔 맞을 때만 (괄호 이름이 붙은 문서는 id나 본명도 맞아야)
import json, os, re, time, unicodedata, urllib.parse, urllib.request
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data')
API = 'https://lol.fandom.com/api.php?format=json&'
def get(**q):
    for i in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(API + urllib.parse.urlencode(q), headers={'User-Agent': 'Mozilla/5.0 (compatible; photo-lookup)'}), timeout=40) as r: d = json.load(r)
            if 'error' not in d: return d
            print('다시', d['error'].get('code'))
        except Exception as e: print('다시', e)
        time.sleep(8 * (i + 1))
    raise SystemExit('위키 응답 없음')
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()).strip('-')
P = [p for p in json.load(open(os.path.join(R, 'lc22.json'), encoding='utf8'))['players']]
OLD = os.path.join(R, 'past', '2022-lc-photos.json'); have = json.load(open(OLD))['photos'] if os.path.exists(OLD) else {}
miss = [p for p in P if not p[7] or p[0] in have]
NM = json.load(open(os.path.join(R, 'past', '2022-names.json'), encoding='utf8')); rows = []
for i in range(0, len(miss), 25):
    w = ' OR '.join('PI.Link="%s" OR PI.Link LIKE "%s (%%"' % (p[1], p[1]) for p in miss[i:i + 25])
    for off in range(0, 5000, 500):
        L = get(action='cargoquery', tables='PlayerImages=PI', fields='PI.FileName=f,PI.Link=l,PI.Team=t,PI.SortDate=d', where=w, limit=500, offset=off)['cargoquery']
        rows += [x['title'] for x in L]
        if len(L) < 500: break
    time.sleep(1.5)
print('사진 기록', len(rows)); pick = {}; skip = []
# 누구인지 대조: 위키 선수 표의 생일이 같으면 그 사람, 생일을 모르면 국적 · 라인이 모두 같은 문서가 하나뿐일 때만
links = sorted({r['l'] for r in rows if r.get('l')}); who = {}
for i in range(0, len(links), 40):
    w = ' OR '.join('PR.AllName="%s"' % l.replace('"', '') for l in links[i:i + 40])
    for x in get(action='cargoquery', tables='PlayerRedirects=PR,Players=PL', join_on='PR.OverviewPage=PL.OverviewPage', fields='PR.AllName=l,PL.Birthdate=b,PL.NationalityPrimary=n,PL.Country=c,PL.Role=r,PL.OverviewPage=o', where=w, limit=500)['cargoquery']: who[x['title']['l'].lower()] = x['title']
    time.sleep(1.5)
RO = {'Top': 'TOP', 'Jungle': 'JGL', 'Mid': 'MID', 'Bot': 'BOT', 'Support': 'SUP'}
for p in miss:
    C = [r for r in rows if r['l'].split(' (')[0].lower() == p[1].lower() and r.get('f') and r['l'].lower() in who]
    W = lambda r: who[r['l'].lower()]
    ok = [r for r in C if p[8] and (W(r).get('b') or '')[:10] == p[8]]
    if not ok:
        c = [r for r in C if (not p[8] or not W(r).get('b')) and (W(r).get('n') or W(r).get('c')) == p[3] and RO.get(W(r).get('r')) in (p[2], None)]
        ok = c if len({W(r)['o'] for r in c}) == 1 else []
    if not ok: skip.append((p[0], sorted({r['l'] for r in C}))); continue
    key = lambda r: abs(int((r.get('d') or '2030')[:4]) - 2022) * 12 + abs(int((r.get('d') or '2030-06')[5:7] or 6) - 6)
    pick[p[0]] = min(ok, key=key)['f'].replace('File:', '')
url = {}; F = sorted(set(pick.values()))
for i in range(0, len(F), 40):
    d = get(action='query', prop='imageinfo', iiprop='url', iiurlwidth=640, titles='|'.join('File:' + x for x in F[i:i + 40]))['query']
    back = {n['to']: n['from'] for n in d.get('normalized', [])}
    for g in d['pages'].values():
        if g.get('imageinfo'):
            u = g['imageinfo'][0].get('thumburl') or g['imageinfo'][0]['url']; url[g['title'][5:]] = u; url[back.get(g['title'], g['title'])[5:]] = u
    time.sleep(1.5)
out = {k: url[f] for k, f in pick.items() if f in url}
json.dump({'_note': 'LC22 사진 보충 (tools/scrape/lc22-photos.py)', 'photos': out}, open(OLD, 'w', encoding='utf8'), ensure_ascii=False, indent=0)
print('찾음', len(out), '/', len(miss)); print('못 고름(동명이인)', [s for s in skip if s[1]][:40]); json.dump(pick, open(os.environ.get('LOG', '/dev/null'), 'w'))
