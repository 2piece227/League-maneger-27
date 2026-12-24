# 레거시 모드: 스킬 피해량 · 계수를 그 시절 패치 값으로 → data/past/champ-damage.json {챔피언: {칸: [[날짜, 피해, 계수], …]}}
#   게임 파일(CommunityDragon이 패치마다 모아 둔 것)의 스킬 계산식을 읽어, 지금 우리 값(data/skill-dmg.json · 엔진 명세의 dm)과 숫자가 똑같은 식을 찾고, 같은 이름의 식의 옛 값을 쓴다
#   짝을 못 찾은 칸은 지금 값 그대로 둔다. 시점은 패치를 띄엄띄엄 골라 한두 패치쯤 늦을 수 있다
#   손으로 고친 칸: Rengar Q — 2022-03부터 2026-02까지 게임 파일이 평타 피해 100%를 계수에 함께 적어 둔다. 우리 값은 추가분만이라 100을 뺐다 (다시 만들면 다시 빼기)
# 실행: python3 tools/past-damage.py <계산식 폴더> <우리 값 dump.json> <Data Dragon 폴더>
import json, os, sys, collections
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); DIR, OURS, DD = sys.argv[1:4]
key = lambda v: [int(x) for x in v.split('.')]; ours = json.load(open(OURS)); NOW = '16.22'
day = {'.'.join(f.split('.')[:2]): open(f'{DD}/{f}').read() for f in os.listdir(DD) if f.endswith('.json.d')}
vers = sorted({f.split('-')[0] for f in os.listdir(DIR)}, key=key)
STAT = {(0, 0): 'ap', (2, 0): 'ad', (2, 2): 'bad', (2, 1): 'basead', (12, 0): 'hp', (12, 2): 'bhp', (1, 0): 'arm', (1, 2): 'barm', (6, 0): 'mr', (6, 2): 'bmr'}
def num(p, s, n):   # 한 조각 → [(종류 또는 None, 랭크별 값)] · 모르는 조각은 예외
    T = p.get('__type'); rk = lambda a: [float(x) for x in (a[1:n + 1] + [a[-1]] * n)[:n]]; dv = lambda k: rk(s['dv'][k])
    st = lambda: STAT[(p.get('mStat', 0), p.get('mStatFormula', 0))]
    if T == 'NamedDataValueCalculationPart': return [(None, dv(p['mDataValue']))]
    if T == 'EffectValueCalculationPart': return [(None, rk(s['ef'][p['mEffectIndex'] - 1]))]
    if T == 'NumberCalculationPart': return [(None, [p.get('mNumber', 0.)] * n)]
    if T == 'StatByCoefficientCalculationPart': return [(st(), [p.get('mCoefficient', 0.)] * n)]
    if T == 'StatByNamedDataValueCalculationPart': return [(st(), dv(p['mDataValue']))]
    if T == 'StatBySubPartCalculationPart': return [(st(), num(p['mSubpart'], s, n)[0][1])]
    if T == 'ProductOfSubPartsCalculationPart':
        a, b = num(p['mPart1'], s, n), num(p['mPart2'], s, n); 
        if len(a) > 1 or len(b) > 1 or (a[0][0] and b[0][0]): raise KeyError
        return [(a[0][0] or b[0][0], [x * y for x, y in zip(a[0][1], b[0][1])])]
    if T == 'SumOfSubPartsCalculationPart': return [y for x in p['mSubparts'] for y in num(x, s, n)]
    raise KeyError(T)
def calc(s, name, n, d=0):
    c = s['ca'][name]
    if c.get('__type') == 'GameCalculationModified':
        r, m = calc(s, c['mModifiedGameCalculation'], n, d + 1) if d < 4 else None, c.get('mMultiplier')
    else:
        L = [y for p in c['mFormulaParts'] for y in num(p, s, n)]; r = collections.defaultdict(lambda: [0.] * n); m = c.get('mMultiplier')
        for k, v in L: r[k] = [a + b for a, b in zip(r[k], v)]
    if m: k = num(m, s, n)[0]; r = {a: [x * y for x, y in zip(v, k[1])] for a, v in r.items()}
    return dict(r)
def calcs(f, n):   # 식 이름 → 값 (계산식 + 이름 붙은 숫자 그 자체)
    o = {}
    for sp, s in f['sp'].items():
        for c in s['ca']:
            try: o[sp, c] = calc(s, c, n)
            except Exception: pass
        for k, v in s['dv'].items():
            if v and k and len(v) > n: o[sp, '#' + k] = {None: [float(x) for x in v[1:n + 1]]}
        for i, v in enumerate(s['ef']):
            if v and len(v) > n: o[sp, '*%d' % i] = {None: [float(x) for x in v[1:n + 1]]}
    return o
rd = lambda x: (lambda y: int(y) if y == int(y) else y)(round(x, 3) if abs(x) < 10 else round(x, 1))
near = lambda a, b: all(abs(x - y) <= .012 * max(1, abs(y)) for x, y in zip(a, b))
def ratio(base, b):   # b = base × k 인 k
    ks = [y / x for x, y in zip(base, b) if x]; return ks[0] if len(ks) == len(b) and ks[0] > 0 and all(abs(k / ks[0] - 1) < .012 for k in ks) else None
out, stat, ex = {}, collections.Counter(), []
for c in ours['dmg'] | ours['dm']:
    F = {}
    for v in vers:
        try: F[v] = json.load(open(f'{DIR}/{v}-{c}.json'))
        except OSError: pass
    if not F: continue
    nm = {v: [str(x).split('/')[-1] for x in (F[v]['names'] or [])] for v in F}; memo = {}
    def C(v, n):
        if (v, n) not in memo: memo[v, n] = calcs(F[v], n)
        return memo[v, n]
    for src in ('dmg', 'dm'):
        for q, e in (ours[src].get(c) or {}).items():
            if not isinstance(e, dict) or not e.get('b') or e.get('t') not in ('p', 'm', 't'): continue
            b, n = e['b'], len(e['b']); R = {x[1]: x for x in e.get('r', []) if len(x) == 2 and x[1] in ('ap', 'ad', 'bad', 'hp', 'bhp')}
            if not any(b): stat['기본 0'] += 1; continue
            best = None
            step = n > 1 and len({round(y - x, 2) for x, y in zip(b, b[1:])}) == 1 and abs(b[0] - (b[1] - b[0])) < 1e-6   # b가 1배수 비례라 아무 비례식과도 맞을 수 있다
            for v in reversed(vers):   # 우리 자료가 어느 패치 값인지 모르므로 최근 패치부터 숫자가 맞는 판을 찾는다
                if v not in F: continue
                slot = nm[v]['QWER'.index(q[0])] if q[0] in 'QWER' and len(nm[v]) > 3 else ''
                for (sp, cn), r in C(v, n).items():
                    k = ratio(r.get(None, [0] * n), b)
                    if k is None: continue
                    own = bool(slot) and (sp == slot or sp.startswith(slot[:len(c) + 1]))
                    if abs(k - 1) > .013 and (not own or step or min(abs(k * d - round(k * d)) for d in (1, 2, 3)) > .02 or k > 12): continue
                    rr = sum(t in r and near([x * k * 100 for x in r[t]], (R[t][0] * n)[:n]) for t in R)
                    sc = (abs(k - 1) < .013) * 4 + own * 3 + rr * 2 + (cn[0] not in '#*') - (len(set(r) - {None} - set(R)) > 0)
                    if best is None or sc > best[0]: best = (sc, sp, cn, k, r, v)
            if not best or best[0] < 5: stat['짝 없음'] += 1; ex.append(f'{c}.{q}'); continue
            _, sp, cn, k, r1, V0 = best; st = []
            for v in vers:
                if v not in F: continue
                if key(v) >= key(V0): break
                r = C(v, n).get((sp, cn))
                if r is None:   # 이름이 바뀐 식: 같은 칸의 식 가운데 값이 가장 가까운 것 (평균 30% 안)
                    sl = nm[v]['QWER'.index(q[0])] if q[0] in 'QWER' and len(nm[v]) > 3 else None; L = []
                    for (s2, c2), x in C(v, n).items():
                        if sl and (s2 == sl or s2.startswith(sl[:len(c) + 1])) and x.get(None) and c2[0] not in '#*' and set(x) == set(r1): L.append((sum(abs(p - w) / max(p, w, 1) for p, w in zip(x[None], r1[None])) / n, c2, x))
                    if L and min(y[0] for y in L) < .3: r = min(L, key=lambda y: y[:2])[2]
                if r is None or None not in r or not any(r[None]): continue
                B = [rd(x * k) for x in r[None]]; rs = [list(x) for x in e.get('r', [])]
                if cn[0] not in '#*':
                    for x in rs:
                        if len(x) == 2 and x[1] in R and x[1] in r and x[1] in r1 and any(r1[x[1]]): x[0] = [rd(y * o1 / o2) if o2 else y for y, o1, o2 in zip((x[0] * n)[:n], r[x[1]], r1[x[1]])]
                        elif len(x) == 2 and x[1] in ('ad', 'bad') and x[1] in r1 and x[1] not in r and ({'ad', 'bad'} - {x[1]}).pop() in r: t = ({'ad', 'bad'} - {x[1]}).pop(); x[0], x[1] = [rd(y * k * 100) for y in r[t]], t
                if near(B, b): B = b
                for x in rs:   # 지금 값과 같으면 우리 표기 그대로
                    y = next((z for z in e.get('r', []) if len(z) == len(x) and z[1:] == x[1:]), None)
                    if y and near((x[0] * n)[:n], (y[0] * n)[:n]): x[0] = y[0]
                if not st or st[-1][1:] != [B, rs]: st.append([day.get(v, '2022-01-04'), B, rs])
            if st and st[-1][1:] != [b, e.get('r', [])]: st.append([day[V0], b, e.get('r', [])])
            if len(st) > 1:
                if any(max(x / y if y else 9 for x, y in zip(s[1], b)) > 2.5 or max(y / x if x else 9 for x, y in zip(s[1], b)) > 2.5 for s in st): stat['이상'] += 1; ex.append(f'!{c}.{q}'); continue
                out.setdefault(c, {})[('=' if src == 'dm' else '') + q] = st; stat['바뀜'] += 1
            else: stat['같음'] += 1
json.dump(out, open(os.path.join(ROOT, 'data/past/champ-damage.json'), 'w'), separators=(',', ':'))
print(len(vers), '시점', dict(stat)); print(' '.join(ex)); 
for c in sys.argv[4:]: print(c, json.dumps(out.get(c)))
