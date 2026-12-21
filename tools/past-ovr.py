# 과거 시즌 OVR 자동 산정 → data/past/{YEAR}-auto.json
#   기준 선수: data/past/{YEAR}-ovr.json 의 ovr (사용자가 직접 정한 값, 그해 잘한 선수들 — 꼭 상위 5명은 아님)
#   나머지: 그해 종합 점수(아래)를 눈금(맨 아래 설명)으로 OVR로 바꾼다
#   종합 점수 (포지션 안 표준 점수 단위)
#     1. 스플릿 점수: 스프링 · 서머 정규 시즌을 따로, 승률 1.4 · KDA 1 · 분당 골드 .8 · 분당 피해량 .6 을 포지션 안에서 표준화
#        경기 수가 적으면 0 쪽으로 당긴다 (20경기 미만이면 경기 수 / 20 배)
#     2. 꾸준함: 두 스플릿 평균 - 두 스플릿 차이 x CONS. 한 스플릿만 뛰었으면 그 점수 x .7 - .3
#     3. 국제전: 그해 MSI · 월즈 승률 (판수 가중)
#     4. 올프로 · MVP, 그해 우승, 이전 경력 우승 (리그 계수 곱함)
#     5. 리그 계수: LCK 기준, LPL 조금 · LEC · LCS · 그 밖의 지역은 더 깎는다 (2022 국제전 성적)
#   기준 선수는 직접 정한 값 그대로. 기준 아닌 선수가 그 포지션 기준 최저값을 넘으면 넘은 만큼의 OVER(절반)만 인정
# 실행: YEAR=2022 python3 tools/past-ovr.py   (data/past/{YEAR}-extra.json 필요: tools/scrape/past-extra.mjs)
import json, os, statistics as st
Y = os.environ.get('YEAR', '2022')
D = f'data/past/{Y}'
LOFF = {'LCK': 0, 'LPL': -.6, 'LEC': -2.2, 'LCS': -2.6}       # 리그 수준 (표준 점수). 그 밖(국제전만 뛴 지역)은 OTHER
OTHER = -3.0
LMUL = {'LCK': 1, 'LPL': 1, 'LEC': .6, 'LCS': .45}         # 상 · 우승의 무게
CONS = .5
OVER = .5                                                  # 기준 아닌 선수가 포지션 기준 최저값을 넘은 만큼 인정하는 비율
SHRINK = -3.0                                              # 경기 수가 적은 선수가 당겨지는 값 (후보급)
AWARD = {'allpro1': .6, 'allpro2': .4, 'allpro3': .25, 'mvp': .3}
WIN_Y = {'worlds': .8, 'msi': .5, 'league': .3}            # 그해 우승
WIN_PAST = {'worlds': .25, 'msi': .15, 'league': .08}      # 이전 경력 우승
PAST_CAP = .8
FLOOR, CEIL = 62, 98                                       # 기준 아닌 선수 범위
MID_OVR = 83                                               # LCK 주전 중간값 (지금 게임 LCK 주전 중간값은 86. 과거 시즌은 조금 짜게)

d = json.load(open(D + '.json', encoding='utf8'))
E = json.load(open(D + '-extra.json', encoding='utf8'))
O = json.load(open(D + '-ovr.json', encoding='utf8'))
fix = {k: v['ovr'] for k, v in O['players'].items() if v.get('ovr') is not None}
# 같은 id가 두 번 있는 경우 (Leaguepedia 링크 대소문자가 달라 두 줄로 잡힌 선수: Clid/clid 등): 지역 리그 쪽, 그다음 경기 많은 쪽 하나만
P = {}
for p in d['players']:
    q = P.get(p['id'])
    if not q or ((p['league'] != 'INTL'), p['g']) > ((q['league'] != 'INTL'), q['g']): P[p['id']] = p
P = list(P.values())
lmul = lambda p: LMUL.get(p['league'], .3)

def split_rows(p, name):
    # 그 선수 리그의 정규 시즌 (예: 'LCK/2022 Season/Spring Season')
    return next((v for k, v in E['splits'].get(p['id'], {}).items() if k.endswith('/' + name + ' Season') and '/' + Y + ' Season/' in k), None)

def zs(vals):
    v = [x for x in vals if x is not None]
    m, sd = (st.mean(v), st.pstdev(v) or 1) if v else (0, 1)
    return lambda x: 0 if x is None else (x - m) / sd

detail = {}
for role in ['TOP', 'JGL', 'MID', 'BOT', 'SUP']:
    ps = [p for p in P if p['role'] == role]
    sc = {p['id']: {} for p in ps}
    for name in ['Spring', 'Summer']:
        rows = {p['id']: split_rows(p, name) for p in ps}
        rows = {k: v for k, v in rows.items() if v and v['g'] >= 3}
        f = lambda v, k: {'wr': v['w'] / v['g'], 'kda': (v['k'] + v['a']) / max(1, v['d']), 'gpm': v['gold'] / v['min'] if v['min'] else None, 'dpm': v['dmg'] / v['min'] if v['min'] else None}[k]
        Z = {k: zs([f(v, k) for v in rows.values()]) for k in ['wr', 'kda', 'gpm', 'dpm']}
        for pid, v in rows.items():
            s = Z['wr'](f(v, 'wr')) * 1.4 + Z['kda'](f(v, 'kda')) + Z['gpm'](f(v, 'gpm')) * .8 + Z['dpm'](f(v, 'dpm')) * .6
            w = min(1, v['g'] / 20)
            sc[pid][name] = s / 2.2 * w + SHRINK * (1 - w)      # / 2.2: 대략 표준편차 1로. 적게 뛰었으면 SHRINK(평균보다 아래) 쪽으로
    for p in ps:
        s = sc[p['id']]
        if len(s) == 2: perf = (s['Spring'] + s['Summer']) / 2 - abs(s['Spring'] - s['Summer']) * CONS
        elif s: perf = list(s.values())[0] * .7 - .3
        else: perf = (p['score'] / 2.2) * min(1, p['g'] / 20) * .7 - .5 + SHRINK * (1 - min(1, p['g'] / 20))   # 정규 시즌 기록이 없는 선수 (국제전만): 전체 기록 점수
        i = p.get('intl') or {}
        intl = min(1, i.get('g', 0) / 15) * (i['w'] / i['g'] - .45) * 1.5 if i.get('g') else 0
        aw = sum(AWARD[a['kind']] for a in E['awards'].get(p['id'], [])) * lmul(p)
        T = E['titles'].get(p['id'], [])
        win = sum(WIN_Y[t['k']] for t in T if t['y'] == int(Y)) * (1 if any(t['k'] != 'league' for t in T if t['y'] == int(Y)) else lmul(p))
        past = min(PAST_CAP, sum(WIN_PAST[t['k']] for t in T if t['y'] < int(Y)))
        lg = LOFF.get(p['league'], OTHER)
        detail[p['id']] = {'perf': perf, 'intl': intl, 'award': aw, 'win': win, 'past': past, 'league': lg, 'c': perf + intl + aw + win + past + lg,
                           'spring': s.get('Spring'), 'summer': s.get('Summer')}

# 눈금 (점수 → OVR), 세 점을 잇는 꺾은선
#   위: 기준 선수 25명 평균 점수 → 그 평균 OVR, 기울기는 기준 선수의 OVR 표준편차 / 점수 표준편차
#   가운데: LCK 주전(40경기 이상) 중간 점수 → MID_OVR (지금 게임의 LCK 주전 중간값과 같은 눈높이)
#   아래: 전체 최저 점수 → FLOOR
xs = [detail[k]['c'] for k in fix if k in detail]; ys = [fix[k] for k in fix if k in detail]
ax, ay = st.mean(xs), st.mean(ys)
slope = st.pstdev(ys) / (st.pstdev(xs) or 1)
mx = st.median([detail[p['id']]['c'] for p in P if p['league'] == 'LCK' and p['g'] >= 40 and p['id'] not in fix])
lo = min(v['c'] for v in detail.values())
def scale(c):
    if c >= ax: return ay + (c - ax) * slope
    if c >= mx: return MID_OVR + (c - mx) * (ay - MID_OVR) / (ax - mx)
    return FLOOR + (c - lo) * (MID_OVR - FLOOR) / (mx - lo)
# 기준 선수로 뽑히지 않은 선수가 그 포지션 기준 최저값을 넘으면 넘은 만큼의 절반만 인정 (기준보다 높을 수는 있지만 드물게)
role = {p['id']: p['role'] for p in P}
rmin = {r: min([fix[k] for k in fix if role.get(k) == r] or [99]) for r in set(role.values())}
out = {}
for pid, x in detail.items():
    if pid in fix: out[pid] = fix[pid]; continue
    v, L = scale(x['c']), rmin[role[pid]]
    if v > L: v = L + (v - L) * OVER
    out[pid] = int(round(min(CEIL, max(FLOOR, v))))
a, b = round(ax, 2), round(slope, 2)
json.dump({'year': int(Y), 'note': '자동 산정 결과 (tools/past-ovr.py). 기준 선수는 직접 정한 값, 나머지는 스플릿별 기록 · 꾸준함 · 국제전 · 올프로 · 우승 · 리그 계수 종합 점수를 기준 선수에 맞춘 눈금으로 바꾼 값',
           'scale': {'anchorScore': a, 'slope': b, 'lckMidScore': round(mx, 2), 'midOvr': MID_OVR, 'low': round(lo, 2)}, 'players': out,
           'detail': {k: {kk: (round(vv, 2) if isinstance(vv, float) else vv) for kk, vv in v.items()} for k, v in detail.items()}},
          open(D + '-auto.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
print(len(out), 'players', f'기준 평균 점수 {a} / LCK 주전 중간 점수 {mx:.2f} → {MID_OVR}')
