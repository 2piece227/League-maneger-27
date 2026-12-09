"""챔피언별 DPM: 실제 vs 엔진 (초반 0~14분 · 중반 14~25분 · 후반 25분~ · 경기 전체)

입력
  data/champ-dpm.json                 프로 경기 전체 DPM (node tools/scrape/champ-dpm.mjs)
  tools/scrape/out/soloq-games.jsonl  솔랭 타임라인 (node tools/scrape/soloq-games.mjs) → data/soloq-dpm.json 으로 정리해 남긴다
  엔진 결과 JSON                       브라우저에서 LMBench.dpm(N) 이 돌려준 배열
실행
  python3 tools/dpm-compare.py 엔진.json [예전공식엔진.json] > tools/dpm-compare.md
"""
import json, math, os, re, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, *a)
E, M = 14, 25                      # 구간 경계 (분)
MIN_N = 12                         # 챔피언 비교에 쓰는 최소 표본 (양쪽 모두)
ROLES = ['TOP', 'JGL', 'MID', 'BOT', 'SUP']
RIOT_POS = {'TOP': 'TOP', 'JUNGLE': 'JGL', 'MIDDLE': 'MID', 'BOTTOM': 'BOT', 'UTILITY': 'SUP'}

# 챔피언 이름 맞추기: 엔진 · 솔랭은 Data Dragon id(KSante, MonkeyKing), Leaguepedia는 영문 이름(K'Sante, Wukong)
champs = json.load(open(P('data/champions.json'), encoding='utf8'))['champions']
norm = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
ID = {}
for c in champs:
    ID[norm(c['id'])] = c['id']; ID[norm(c.get('nameEn') or c['id'])] = c['id']
ID.update({'nunu': 'Nunu', 'nunuwillump': 'Nunu', 'renataglasc': 'Renata', 'wukong': 'MonkeyKing'})
KO = {c['id']: c.get('name') or c['id'] for c in champs}
cid = lambda s: ID.get(norm(s), s)


class Acc:  # 구간별 피해 · 분 합계
    def __init__(s): s.d = defaultdict(float); s.m = defaultdict(float); s.n = defaultdict(int)
    def add(s, k, dmg, mins): s.d[k] += dmg; s.m[k] += mins; s.n[k] += 1
    def dpm(s, k): return s.d[k] / s.m[k] if s.m[k] else None


def phases(acc, key, d14, d25, end, length):
    """한 선수 한 경기: 누적 피해 3점 + 경기 시간(분)"""
    acc.add((key, 'all'), end, length)
    if length >= E and d14 >= 0: acc.add((key, 'early'), d14, E)
    if length >= M and d25 >= 0:
        acc.add((key, 'mid'), d25 - d14, M - E)
        if length >= M + 2: acc.add((key, 'late'), end - d25, length - M)


# ---------- 솔랭 ----------
def soloq():
    src = P('tools/scrape/out/soloq-games.jsonl')
    acc, games, patch = Acc(), 0, set()
    if os.path.exists(src):
        for line in open(src, encoding='utf8'):
            g = json.loads(line); f = g['f']
            if len(f[0][0]) < 6: continue                        # 피해 칸이 없는 예전 수집분
            games += 1; patch.add('.'.join(g['ver'].split('.')[:2]))
            length = g['dur'] / 60
            for j, p in enumerate(g['p']):
                role = RIOT_POS.get(p['pos'])
                if not role: continue
                at = lambda m: f[m][j][5] if m < len(f) else -1
                end = f[-1][j][5]
                for key in [(cid(p['c']), role), ('*', role)]:
                    phases(acc, key, at(E), at(M), end, length)
        out = {'meta': {'source': 'Riot API 타임라인 · KR 챌린저/그랜드마스터 솔랭', 'patch': sorted(patch), 'games': games,
                        'phases': f'early 0~{E}분 · mid {E}~{M}분 · late {M}분~ · all 경기 전체 (DPM = 챔피언에게 준 피해 ÷ 분)'},
               'champs': {}}
        for (k, ph) in list(acc.n):
            if k[0] == '*': continue
            o = out['champs'].setdefault(k[0] + '|' + k[1], {})
            o[ph] = [acc.n[(k, ph)], round(acc.dpm((k, ph)))]
        out['roles'] = {r: {ph: [acc.n[(('*', r), ph)], round(acc.dpm((('*', r), ph)) or 0)] for ph in ['early', 'mid', 'late', 'all']} for r in ROLES}
        json.dump(out, open(P('data/soloq-dpm.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
        return out
    return json.load(open(P('data/soloq-dpm.json'), encoding='utf8'))


def engine(path):
    acc, rows = Acc(), json.load(open(path))
    for r in rows:
        c, role, d14, d25, end, t = r[:6]
        for key in [(c, role), ('*', role)]: phases(acc, key, d14, d25, end, t / 60)
    return acc, len(rows) // 10


# ---------- 출력 ----------
def main():
    sq = soloq()
    pro = json.load(open(P('data/champ-dpm.json'), encoding='utf8'))
    pro_c = {}
    for k, v in pro['champs'].items():
        c, r = k.split('|'); pro_c[(cid(c), r)] = v
    eng, ng = engine(sys.argv[1])
    old = engine(sys.argv[2]) if len(sys.argv) > 2 else None
    sq_c = {tuple(k.split('|')): v for k, v in sq['champs'].items()}
    pct = lambda a, b: f'{(a / b - 1) * 100:+.0f}%' if a and b else '-'
    PH = [('early', f'초반 0~{E}분'), ('mid', f'중반 {E}~{M}분'), ('late', f'후반 {M}분~'), ('all', '경기 전체')]

    print('# 챔피언별 DPM: 실제 vs 엔진\n')
    print(f'- 실제(솔랭): {sq["meta"]["source"]}, {sq["meta"]["games"]}게임, 패치 {", ".join(sq["meta"]["patch"])}')
    print(f'- 실제(프로): Leaguepedia, {pro["meta"]["from"]} 이후 {pro["meta"]["games"]}게임 (경기 전체 합계만 공개 → 구간 구분 없음)')
    print(f'- 엔진: LCK 대진 {ng}판 (`LMBench.dpm`), DPM 집계는 상대의 실제 최대 체력 기준' + (f' · 예전 공식 {old[1]}판 함께' if old else ''))
    print(f'- DPM = 챔피언에게 준 피해 ÷ 분. 구간 DPM은 그 구간까지 간 경기만 센다 (중반은 {M}분 넘긴 경기, 후반은 {M + 2}분 넘긴 경기)\n')

    print('## 1. 포지션별\n')
    print('| 포지션 | 구간 | 솔랭 | 엔진 | 엔진 차이 |' + (' 예전 공식 | 예전 차이 |' if old else '') + ' 프로 (전체) |')
    print('|---|---|---|---|---|' + ('---|---|' if old else '') + '---|')
    for r in ROLES:
        for ph, name in PH:
            s = sq['roles'][r][ph][1]; e = eng.dpm((('*', r), ph))
            row = f'| {r} | {name} | {s} | {round(e) if e else "-"} | {pct(e, s)} |'
            if old: o = old[0].dpm((('*', r), ph)); row += f' {round(o) if o else "-"} | {pct(o, s)} |'
            row += f' {pro["roles"][r]["dpm"] if ph == "all" else ""} |'
            print(row)
    print()

    # 구간 모양: 초반 DPM ÷ 전체 DPM (스케일과 상관없이 '언제 피해가 나오나')
    print('## 2. 피해가 나오는 시점 (구간 DPM ÷ 경기 전체 DPM)\n')
    print('스케일 차이를 빼고 "언제 피해를 넣나"만 비교한다. 1보다 작으면 그 구간에 평소보다 피해가 적다.\n')
    print('| 포지션 | 솔랭 초반 | 엔진 초반 | 솔랭 중반 | 엔진 중반 | 솔랭 후반 | 엔진 후반 |')
    print('|---|---|---|---|---|---|---|')
    for r in ROLES:
        sa = sq['roles'][r]['all'][1]; ea = eng.dpm((('*', r), 'all'))
        cells = []
        for ph in ['early', 'mid', 'late']:
            e = eng.dpm((('*', r), ph))
            cells += [f'{sq["roles"][r][ph][1] / sa:.2f}', f'{e / ea:.2f}' if e and ea else '-']
        print(f'| {r} | ' + ' | '.join(cells) + ' |')
    print()

    # 챔피언: 각 구간 엔진 ÷ 솔랭, 포지션 평균 차이를 뺀 값(상대 편차)으로 정렬
    print(f'## 3. 챔피언별 (양쪽 모두 {MIN_N}판 이상)\n')
    print('"상대 편차" = 엔진÷솔랭 비율을 같은 포지션 평균 비율로 나눈 값. 포지션 전체 눈금 차이를 빼고 그 챔피언만 얼마나 튀는지 본다.\n')
    rows = []
    for (c, r), v in sq_c.items():
        rec = {'c': c, 'r': r}
        for ph, _ in PH:
            if ph not in v: continue
            n_s, s = v[ph]; n_e = eng.n[((c, r), ph)]; e = eng.dpm(((c, r), ph))
            if n_s < MIN_N or n_e < MIN_N or not e or not s: continue
            base = eng.dpm((('*', r), ph)) / sq['roles'][r][ph][1]
            rec[ph] = (s, round(e), n_s, n_e, (e / s) / base)
        if 'all' in rec: rows.append(rec)
    for rec in rows: rec['pro'] = pro_c.get((rec['c'], rec['r']))
    fmt = lambda x: f'{x[1]} / {x[0]} ({(x[4] - 1) * 100:+.0f}%)' if x else '-'
    print('| 챔피언 | 포지션 | 엔진 판수 | 초반 엔진/솔랭 | 중반 | 후반 | 전체 | 프로 전체 DPM (판수) |')
    print('|---|---|---|---|---|---|---|---|')
    rows.sort(key=lambda x: -abs(math.log(x['all'][4])))
    for x in rows:
        p = x.get('pro'); ps = '%d (%d)' % (p['dpm'], p['g']) if p else '-'
        print(f'| {KO.get(x["c"], x["c"])} | {x["r"]} | {x["all"][3]} | {fmt(x.get("early"))} | {fmt(x.get("mid"))} | {fmt(x.get("late"))} | {fmt(x["all"])} | {ps} |')
    print()

    # 구간별 가장 튀는 챔피언
    print('## 4. 구간별로 가장 튀는 챔피언 (상대 편차 기준, 위 5 · 아래 5)\n')
    for ph, name in PH[:3]:
        L = sorted([x for x in rows if ph in x], key=lambda x: x[ph][4])
        if not L: continue
        hi = ', '.join(f'{KO.get(x["c"], x["c"])}({x["r"]}) {(x[ph][4] - 1) * 100:+.0f}%' for x in L[::-1][:5])
        lo = ', '.join(f'{KO.get(x["c"], x["c"])}({x["r"]}) {(x[ph][4] - 1) * 100:+.0f}%' for x in L[:5])
        print(f'- **{name}** 높음: {hi}')
        print(f'- **{name}** 낮음: {lo}')
    print()


if __name__ == '__main__':
    main()
