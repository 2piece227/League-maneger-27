# 레거시 모드: 챔피언 숙련도 채우기 → data/past/{YEAR}/champion-pools.json (tools/scrape/past-pools.mjs 다음에 한 번)
#   그 시절 3시즌 기록은 지금(다전제 · 피어리스가 많은 2024~2026)보다 판수가 절반도 안 돼, 같은 식으로는 모두 숙련도가 낮게 나왔다
#   1) x0: 기록에 남은 챔피언의 더 오래된 경력 · 연습 몫 (경험치). 판수는 그대로 둔다
#   2) 폭: 챔피언이 16개보다 적은 선수는 그 포지션에서 실제로 많이 쓰인 챔피언을 솔랭 연습만 한 것(g 0)으로 더한다. 데뷔 때 아직 없던 챔피언은 빼고
# 실행: python3 tools/past-pools-fill.py 2022
import json, os, sys, random
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); Y = sys.argv[1]; P = os.path.join(ROOT, 'data/past', Y)
L = lambda f: json.load(open(f, encoding='utf8'))
F = os.path.join(P, 'champion-pools.json'); D = L(F); B = D['pools']; N = 16; K = .8
for v in B.values(): v[:] = [{k: x for k, x in e.items() if k not in ('x0', 'solo')} for e in v if e['g'] > 0]   # 다시 돌려도 같게
who = {p['id']: (p['role'], f'{Y}-01-01') for f in ('players', 'cl') for p in L(os.path.join(P, f + '.json'))['players'] if p['role'] != 'COACH'}
who.update({p['id']: (p['role'], p['join']) for p in L(os.path.join(P, 'debuts.json'))['players']})
rel = {c['id']: c.get('releaseDate') or '9999' for c in L(os.path.join(ROOT, 'data/champions.json'))['champions']}
CH = L(os.path.join(ROOT, 'data/champions.json'))['champions']; RO = L(os.path.join(ROOT, f'data/past/era/{Y}/draft-model.json'))['roles']
fits = {(c['id'], r) for c in CH for r in ('TOP', 'JGL', 'MID', 'BOT', 'SUP') if (RO[c['nameEn']].get(r, 0) >= .15 if c['nameEn'] in RO else r in c['positions'])}   # 그해 실제 포지션
fr = {}
for pid, v in B.items():
    if pid in who:
        for e in v: r = fr.setdefault(who[pid][0], {}); r[e['c']] = r.get(e['c'], 0) + e['g']
def perf(e): return max(.6, min(1.4, 1 + ((e['w'] + 5) / (e['g'] + 10) - .5) * 1.6 + max(-.2, min(.2, ((e['k'] + e['a']) / max(1, e['d']) - 3) * .07))))
for pid, v in B.items():
    for e in v: e['x0'] = round(12 + e['g'] * 16 * perf(e) * K)
    if pid not in who: continue
    role, day = who[pid]; have = {e['c'] for e in v}; R = random.Random('pool:' + pid)
    cand = [[c, n ** .8] for c, n in sorted(fr[role].items()) if c not in have and (c, role) in fits and rel.get(c, '9999') <= day and n >= 8]
    i = 0
    while len(v) < N and cand:
        c = R.choices(cand, [x[1] for x in cand])[0]; cand.remove(c); i += 1
        v.append({'c': c[0], 'g': 0, 'w': 0, 'k': 0, 'd': 0, 'a': 0, 'g26': 0, 'solo': max(120, round(420 - i * 24 - R.random() * 60))})
D['meta']['fill'] = '오래된 경력 · 연습 추정 (tools/past-pools-fill.py)'
json.dump(D, open(F, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':')); print(len(B), '명')
