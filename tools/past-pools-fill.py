# 레거시 모드: 챔피언 숙련도 채우기 → data/past/{YEAR}/champion-pools.json (tools/scrape/past-pools.mjs 다음에 한 번)
#   그 시절 3시즌 기록은 지금(다전제 · 피어리스가 많은 2024~2026)보다 판수가 절반도 안 돼, 같은 식으로는 모두 숙련도가 낮게 나왔다
#   1) x0: 기록에 남은 챔피언의 더 오래된 경력 · 연습 몫 (경험치). 판수는 그대로 둔다
#   2) 폭: 챔피언이 16개보다 적은 선수는 그 포지션에서 실제로 많이 쓰인 챔피언을 솔랭 연습만 한 것(g 0)으로 더한다. 데뷔 때 아직 없던 챔피언은 빼고
#   3) 최저선: 기록이 적은 신인은 능력치(OVR)에 맞춰 숙련도를 올린다 (제우스 OVR 99인데 3시즌 19경기라 평균 9였다). 판수는 그대로, 기록이 충분하면 그대로
# 실행: python3 tools/past-pools-fill.py 2022
import json, math, os, sys, random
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
# 숙련도 최저선: 잘하는 챔피언 7개 평균이 OVR 99 = 14.5 · 85 = 11.7 · 80 = 10.7이 되게. 시그니처(18)는 실제 기록으로만
def xp(e): return e.get('x0', 0) + e.get('solo', 30 + e['g'] * 8) * .2 + e['g'] * 16 * perf(e)   # game/mastery.ts xpOf와 같은 식
def lv(e): return min(20, 3.83 * math.log1p(xp(e) / 10))
AT = L(os.path.join(P, 'attributes-auto-v2.json')); AT = AT.get('players', AT); OV = {k: v.get('ovr') for k, v in AT.items()}
OV.update({p['id']: p.get('ovr') for p in L(os.path.join(P, 'debuts.json'))['players']}); up = 0
avg7 = lambda v: sum(sorted(map(lv, v), reverse=True)[:7]) / 7
for pid, v in B.items():
    if not OV.get(pid) or len(v) < 7: continue
    goal = 14.5 - (99 - OV[pid]) * .2
    if avg7(v) >= goal: continue
    up += 1; base = [lv(e) for e in v]; a, b = 0, 12
    def put(d):   # 실제로 쓴 챔피언을 더 많이 올린다
        for e, l in zip(v, base): t = max(l, min(17.4, l + d * (1 if e['g'] else .75))); e['x0'] = e.get('x0', 0) + max(0, math.ceil(10 * math.expm1(t / 3.83) - xp(e))) if t > lv(e) else e.get('x0', 0)
    keep = [e.get('x0', 0) for e in v]
    for _ in range(20):
        m = (a + b) / 2
        for e, k in zip(v, keep): e['x0'] = k
        put(m); a, b = (m, b) if avg7(v) < goal else (a, m)
print('최저선', up, '명')
D['meta']['fill'] = '오래된 경력 · 연습 추정 (tools/past-pools-fill.py)'
json.dump(D, open(F, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':')); print(len(B), '명')
