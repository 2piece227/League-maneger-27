#!/usr/bin/env python3
# 실제 경력(data/careers.json)으로 선수 충성도(1~20)를 계산해 data/loyalty.json 에 쓴다 — 1.1.0 새 커리어(econV2)의 계약 성향(js/persona.js)이 쓴다
#   기준일(게임 시작 2026-11-16) 이전 기록만 본다 (그 뒤 스토브 이동은 미래 일)
#   지금 팀 근속(최대 8년 · 친정 복귀는 예전 기간 절반) · 거친 1군 팀 수 · 한 팀 평균 근속 · 원클럽(1군 팀 하나 + 근속 4년 이상)
import json, re, os, sys
from datetime import date
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAST = sys.argv[1] if len(sys.argv) > 1 else ''   # python3 tools/loyalty.py 2022 → 레거시 자료 (data/past/2022/, 기준일 1월 1일)
DIR = os.path.join(ROOT, 'data', *(['past', PAST] if PAST else []))
AS_OF = date(int(PAST), 1, 1) if PAST else date(2026, 11, 16)
SUB = re.compile(r'academy|rookies|challengers|youth|\bjr\b|\b2\b', re.I)
d = json.load(open(os.path.join(DIR, 'careers.json'), encoding='utf-8'))
def dt(s): return date.fromisoformat(s[:10]) if s else None
out = {}
for pid, rows in d.get('teams', {}).items():
    L = []
    for r in rows:
        a, b = dt(r.get('from')), dt(r.get('to'))
        if not a or a > AS_OF or not r.get('team') or SUB.search(r.get('name') or ''): continue   # 게임 속 1군 구단(team id가 있는 기록)만 — 2군 · 국가대표 · 옛 이름 기록은 빼고
        b = min(b or AS_OF, AS_OF)
        if b <= a: continue
        L.append((r.get('team') or r.get('name'), a, b))
    if not L: continue
    cur = [x for x in L if x[2] == AS_OF]
    # 지금 팀 근속: 지금 계약 기간 전체 + 예전에 같은 팀에 있던 기간의 절반 (친정 복귀)
    tenure = ((cur[0][2] - cur[0][1]).days + .5 * sum((b - a).days for t, a, b in L if t == cur[0][0] and (a, b) != (cur[0][1], cur[0][2]))) / 365 if cur else 0
    clubs = len({t for t, a, b in L})
    total = sum((b - a).days for t, a, b in L) / 365
    avg = total / clubs
    v = 7 + min(8, tenure) * .9
    v += 4 if clubs == 1 and tenure >= 4 else 0
    v += 1 if clubs <= 2 else -2 if clubs >= 5 else -1 if clubs == 4 else 0
    v += 1 if avg >= 3 else -1.5 if avg < 1.2 else 0
    out[pid] = max(3, min(20, round(v)))
json.dump({'meta': {'source': 'data/careers.json', 'asOf': str(AS_OF), 'n': len(out)}, 'players': dict(sorted(out.items()))}, open(os.path.join(DIR, 'loyalty.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), {k: out.get(k) for k in ['faker', 'showmaker', 'keria', 'oner', 'chovy', 'zeus', 'gumayusi', 'canyon', 'kiin', 'ruler', 'peyz', 'smash-shin-geum-jae', 'doran-choi-hyeon-jun', 'deft', 'bdd', 'viper']})
