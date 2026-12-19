# 과거 시즌 OVR 자동 산정 → data/past/{YEAR}-auto.json
#   기준 선수: data/past/{YEAR}-ovr.json 의 ovr (사용자가 직접 정한 값, 포지션별 상위 5명)
#   나머지: 그해 기록 참고값(suggest) + 리그 수준 보정을 쓰되, 기준 선수보다 높아지지 않게 포지션별 상한(기준 선수 최저값 - 1) 아래로 눌러 담는다
#     상한 - BAND 까지는 그대로, 그 위는 [상한 - BAND, 상한] 구간에 순서를 지켜 압축한다
# 실행: YEAR=2022 python3 tools/past-ovr.py
import json, os
Y = os.environ.get('YEAR', '2022')
D = f'data/past/{Y}'
BAND = 4
# 리그 수준 보정: 기록 참고값은 리그 안 비교라 약한 리그 선수가 높게 나온다 (예: LCS 서포터 97)
LEAGUE = {'LCK': 0, 'LPL': 0, 'LEC': -3, 'LCS': -5}
sug = lambda p: p['suggest'] + LEAGUE.get(p['league'], 0)
d = json.load(open(D + '.json', encoding='utf8'))
O = json.load(open(D + '-ovr.json', encoding='utf8'))
fix = {k: v['ovr'] for k, v in O['players'].items() if v.get('ovr') is not None}
P = d['players']
out = {}
for role in ['TOP', 'JGL', 'MID', 'BOT', 'SUP']:
    ps = [p for p in P if p['role'] == role]
    anc = [fix[p['id']] for p in ps if p['id'] in fix]
    cap = (min(anc) - 1) if anc else 99
    free = [p for p in ps if p['id'] not in fix]
    smax = max([sug(p) for p in free] or [cap])
    lo = cap - BAND
    for p in ps:
        if p['id'] in fix: out[p['id']] = fix[p['id']]; continue
        s = sug(p)
        if s > lo: s = lo + (s - lo) * BAND / max(smax - lo, BAND) if smax > cap else s
        out[p['id']] = int(round(min(s, cap)))
json.dump({'year': int(Y), 'note': '자동 산정 결과 (tools/past-ovr.py). 기준 선수는 직접 정한 값, 나머지는 기록 참고값을 포지션별 상한 아래로 눌러 담은 값', 'players': out},
          open(D + '-auto.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
print(len(out), 'players')
