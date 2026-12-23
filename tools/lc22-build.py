#!/usr/bin/env python3
# LC22 (레거시 2022 카드) 데이터: data/past/2022/* (레거시 모드 명단) → data/lc22.json
#   챔피언 기록: 2022 시즌까지 최근 3시즌 (data/past/2022-lc-pools.json, tools/scrape/lc22-pools.mjs). 레거시 모드의 champion-pools.json은 2022년 시작 전까지라 카드에 2022 시즌이 빠진다
#     그 기록이 없으면 레거시 모드 기록. 카드마다 세이브에 들어가므로 많이 쓴 챔피언 20개까지
#   1군 · 2군 선수 전원 (코치 제외). OVR · 능력치는 레거시 모드 값 그대로, 2군 카드의 팀은 1군 팀 (LIVE 카드와 같은 방식)

# 실행: python3 tools/lc22-build.py
import json, os, re, collections
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
J = lambda *p: json.load(open(os.path.join(R, *p), encoding='utf8'))
A, B, T = J('past', '2022', 'players.json')['players'], J('past', '2022', 'cl.json'), J('past', '2022', 'teams.json')['teams']
AT, PO, NM = J('past', '2022-attrs.json')['players'], J('past', '2022', 'champion-pools.json')['pools'], J('past', '2022-names.json')
EX = J('past', '2022-lc-photos.json')['photos']   # 레거시 명단에 사진이 없는 선수 (tools/scrape/lc22-photos.py)
TR = J('past', '2022-lc-traits.json')['traits']   # 레거시 모드에서 받은 특성 (tools/lc22-traits.js)
NEW = J('past', '2022-lc-pools.json')['pools']
tid = {t['id'] for t in T}; parent = {t['id']: t['parent'] for t in B['teams']}
rows, seen, who = [], set(), set()
def add(p, team, cl):
    if p['role'] == 'COACH' or p['id'] in seen: return
    rn = p.get('realName') or (NM.get(p['name'].lower()) or [None])[0]; bd = p.get('birthdate') or p.get('birth')
    key = (rn, bd or p['team'])   # 생일을 모르면 같은 팀일 때만 같은 사람으로 본다
    if rn and key in who: return   # 닉네임을 바꾼 같은 사람
    assert team in tid, (p['name'], team)
    seen.add(p['id']); who.add(key) if rn else None
    a = AT.get(p['id'])
    if not a: print('능력치 없음', p['id']); return
    ch = [[e['c'], e['g'], e['w'], e['k'], e['d'], e['a'], e.get('g26', 0)] for e in (NEW.get(p['id']) or PO.get(p['id'], []))[:20]]
    rows.append([p['id'][3:], p['name'], p['role'], p.get('nation') or '', team, a['ovr'], [a[k] for k in 'toms'], (p.get('photo') or EX.get(p['id'][3:]) or '').replace(PH, '~'), bd or '', cl, ch, TR.get(p['id'][3:], [])])
PH = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/'
# 1군 카드의 팀 = 2022 시즌에 가장 많이 뛴 팀 (레거시 모드 명단은 시즌 시작 때 팀이라, 시즌 중에 옮긴 선수가 다르다)
S22 = {p['id']: p['team'] for p in J('past', '2022.json')['players'] if p.get('team') and p.get('league') in ('LCK', 'LPL', 'LEC', 'LCS')}
vote = collections.defaultdict(collections.Counter)
for p in A:
    if p['id'] in S22 and p['role'] != 'COACH': vote[S22[p['id']]][p['team']] += 1
season = {n: c.most_common(1)[0][0] for n, c in vote.items()}; assert len(set(season.values())) == len(season) == len(T), len(season)
moved = []
for p in A:
    t = season.get(S22.get(p['id']), p['team'])
    if t != p['team'] and p['role'] != 'COACH': moved.append(p['name'] + ' ' + p['team'] + ' → ' + t)
    add(p, t, 0)
print('시즌 중 이적:', len(moved), ' · '.join(moved))
for p in B['players']: add(p, parent[p['team']], 1)
teams = {t['id']: [t['name'], t['short'], t['league'], (t['logo'] or '').replace(PH, '~')] for t in T}
f = ['{"_note":"LC22 카드 (tools/lc22-build.py). players: id · 이름 · 라인 · 국적 · 팀 · OVR · 능력치[기술,운영,멘탈,포지션] · 사진 · 생일 · 2군 · 챔피언[이름,판,승,킬,데스,어시,최근] · 특성"', '"ph":' + json.dumps(PH), '"teams":' + json.dumps(teams, ensure_ascii=False, separators=(',', ':')), '"players":[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows) + '\n]}']
open(os.path.join(R, 'lc22.json'), 'w', encoding='utf8').write(',\n'.join(f) + '\n')
print(len(rows), '1군', sum(not r[9] for r in rows), '2군', sum(r[9] for r in rows), '사진 없음', sum(not r[7] and not r[9] for r in rows), sum(not r[7] and r[9] for r in rows), '국적 없음', [r[1] for r in rows if not r[3]], '팀', len({r[4] for r in rows}), '최고', sorted(((r[5], r[1]) for r in rows), reverse=True)[:8])
print('챔피언 기록: 3시즌', sum('22-' + r[0] in NEW for r in rows), '· 레거시', sum('22-' + r[0] not in NEW and '22-' + r[0] in PO for r in rows), '· 없음', sum(not r[10] for r in rows))
N = int(re.search(r'\bN: (\d+)', open(os.path.join(R, '..', 'js', 'lc22.js'), encoding='utf8').read()).group(1)); assert N == len(rows), f'js/lc22.js의 N을 {len(rows)}로'
