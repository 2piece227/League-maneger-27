# 과거 시즌 OVR 자동 산정 → data/past/{YEAR}-auto.json
#   기준 선수: data/past/{YEAR}-ovr.json 의 ovr (사용자가 직접 정한 값, 포지션별 상위 5명)
#   나머지: 그해 기록 참고값(suggest) + 리그 수준 보정을 포지션별로 같은 비율로 옮긴다
#     [포지션 최저 참고값, 기준 아닌 선수 최고 참고값] → [포지션 최저 참고값, 상한] 으로 1차 함수 변환
#     상한 = 기준 선수 최저 OVR - 1 (기준 선수가 그 포지션 상위로 남게). 순서 · 간격 비율은 그대로, 같은 값 몰림 없음
# 실행: YEAR=2022 python3 tools/past-ovr.py
import json, os
Y = os.environ.get('YEAR', '2022')
D = f'data/past/{Y}'
# 리그 수준 보정: 기록 참고값은 리그 안 비교라 약한 리그 선수가 높게 나온다 (예: LCS 서포터 97)
LEAGUE = {'LCK': 0, 'LPL': 0, 'LEC': -3, 'LCS': -5}
sug = lambda p: p['suggest'] + LEAGUE.get(p['league'], 0)
d = json.load(open(D + '.json', encoding='utf8'))
O = json.load(open(D + '-ovr.json', encoding='utf8'))
fix = {k: v['ovr'] for k, v in O['players'].items() if v.get('ovr') is not None}
P = d['players']
out = {}

def lerp(x, x0, x1, y0, y1):
    return y0 if x1 == x0 else y0 + (x - x0) * (y1 - y0) / (x1 - x0)

for role in ['TOP', 'JGL', 'MID', 'BOT', 'SUP']:
    ps = [p for p in P if p['role'] == role]
    anc = [p for p in ps if p['id'] in fix]
    if not anc:
        for p in ps: out[p['id']] = int(round(sug(p)))
        continue
    cap = min(fix[p['id']] for p in anc) - 1
    free = [p for p in ps if p['id'] not in fix]
    floor = min(sug(p) for p in ps)
    top = max([sug(p) for p in free] or [cap])
    for p in ps:
        if p['id'] in fix: out[p['id']] = fix[p['id']]; continue
        out[p['id']] = int(round(lerp(sug(p), floor, top, floor, cap)))
json.dump({'year': int(Y), 'note': '자동 산정 결과 (tools/past-ovr.py). 기준 선수는 직접 정한 값, 나머지는 기록 참고값을 포지션별로 같은 비율로 옮긴 값 (기준 아닌 1위 = 기준 최저 - 1)', 'players': out},
          open(D + '-auto.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
print(len(out), 'players')
