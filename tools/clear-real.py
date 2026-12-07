#!/usr/bin/env python3
# 실제 솔랭 기록(타임라인 1분 CS)으로 챔피언별 시간대 CS 속도 → 라인 클리어 계수의 시기 모양 보정
#   입력: tools/scrape/out/soloq-games.jsonl (node tools/scrape/soloq-games.mjs, 한국 챌린저 · 그랜드마스터)
#   출력: data/clear-real.json { 챔피언: { n, cs: [0~6분, 6~14분, 14~25분 분당 CS], rel: [같은 포지션 평균 대비 배율 3개] } }
#   tools/clear-auto.py 가 이 파일이 있으면 초반 · 후반 모양을 실제 기록 쪽으로 당긴다 (표본이 많을수록 더)
# 실행: python3 tools/clear-real.py [최소 표본, 기본 8]
import json, os, sys
from collections import defaultdict
ROOT = os.path.join(os.path.dirname(__file__), '..')
SRC = os.path.join(ROOT, 'tools', 'scrape', 'out', 'soloq-games.jsonl')
OUT = os.path.join(ROOT, 'data', 'clear-real.json')
MIN_N = int(sys.argv[1]) if len(sys.argv) > 1 else 8
WIN = [(0, 6), (6, 14), (14, 25)]
LANES = {'TOP', 'MIDDLE', 'BOTTOM'}

acc = defaultdict(lambda: [[0, 0] for _ in WIN])   # (champ, pos) → 구간별 [CS 합, 분 합]
pos_acc = defaultdict(lambda: [[0, 0] for _ in WIN])
games = 0
for line in open(SRC, encoding='utf8'):
    try: g = json.loads(line)
    except Exception: continue
    games += 1
    F = g['f']   # 분마다 선수별 [x, y, 골드, 레벨, CS(미니언+정글)] — participantFrames 순서 = participantId 1..10
    for p in g['p']:
        if p['pos'] not in LANES: continue
        i = p['i'] - 1
        for w, (a, b) in enumerate(WIN):
            if len(F) <= b: continue   # 그 구간이 끝나기 전에 끝난 게임은 그 구간을 세지 않는다
            d = F[b][i][4] - F[a][i][4]
            for A in (acc[(p['c'], p['pos'])][w], pos_acc[p['pos']][w]):
                A[0] += d; A[1] += b - a

rate = lambda A: A[0] / A[1] if A[1] else None
pos_rate = {k: [rate(A) for A in v] for k, v in pos_acc.items()}
by_champ = defaultdict(list)
for (c, pos), v in acc.items():
    n = v[0][1] // (WIN[0][1] - WIN[0][0])
    if n < MIN_N: continue
    r = [rate(A) for A in v]
    rel = [round(r[w] / pos_rate[pos][w], 3) if r[w] and pos_rate[pos][w] else None for w in range(len(WIN))]
    by_champ[c].append((n, pos, r, rel))
out = {}
for c, L in by_champ.items():
    n = sum(x[0] for x in L)
    # 여러 포지션이면 표본 수로 가중 평균
    rel = [round(sum(x[0] * x[3][w] for x in L if x[3][w]) / max(1, sum(x[0] for x in L if x[3][w])), 3) for w in range(len(WIN))]
    cs = [round(sum(x[0] * x[2][w] for x in L if x[2][w]) / max(1, sum(x[0] for x in L if x[2][w])), 2) for w in range(len(WIN))]
    out[c.replace("'", '').replace(' ', '')] = {'n': n, 'pos': max(L)[1], 'cs': cs, 'rel': rel}
json.dump({'_note': f'솔랭 {games}게임 (한국 챌린저 · 그랜드마스터). cs: 분당 CS [0~6, 6~14, 14~25분] · rel: 같은 포지션 평균 대비', 'pos': {k: [round(x, 2) for x in v] for k, v in pos_rate.items()}, 'champs': out},
          open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print('게임', games, '챔피언', len(out), '포지션 평균', {k: [round(x, 2) for x in v] for k, v in pos_rate.items()})
if '-v' in sys.argv:
    for c, v in sorted(out.items(), key=lambda kv: -kv[1]['n']):
        print(f"{c:14s} n{v['n']:4d} {v['pos']:7s} CS/분 {v['cs']}  포지션 대비 {v['rel']}")
