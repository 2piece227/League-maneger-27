# 레거시 모드: 달마다의 실제 메타 → data/past/era/{YEAR}/draft-model.json 의 meta_by {'01': {챔피언: 픽+밴 비율}, …}
#   한 해 평균(meta)만 쓰면 리메이크 · 큰 패치 앞뒤가 섞인다 (예: 니코 2023년 5월 14% → 6월 91%, 스카너 2024년 5월 0% → 6월 93%)
#   그달 경기에 앞뒤 달을 조금 섞는다 (경기가 적은 달은 더). 경기가 없는 달은 가장 가까운 달
# 입력: tools/scrape/out/past-{YEAR}-pb.json (YEAR=2022 node tools/scrape/past-champ.mjs)   실행: python3 tools/past-meta.py 2022 2023 2024 2025
import json, os, sys, collections
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
for Y in sys.argv[1:]:
    pb = json.load(open(os.path.join(ROOT, f'tools/scrape/out/past-{Y}-pb.json'), encoding='utf8'))
    f = os.path.join(ROOT, f'data/past/era/{Y}/draft-model.json'); M = json.load(open(f, encoding='utf8'))
    n, cnt = collections.Counter(), collections.defaultdict(collections.Counter)
    for g in pb:
        m = int(g['D'][5:7]); L = {v for k, v in g.items() if k[0] in 'bp' and k[1:].isdigit() and v and v != 'None'}
        n[m] += 1; cnt[m].update(L)
    out = {}
    for m in range(1, 13):
        k = m if n[m] else min(n, key=lambda x: (abs(x - m), x)); w = {k: 1}; side = .15 if n[k] >= 150 else .5
        for o in (k - 1, k + 1):
            if n[o]: w[o] = side
        tot = sum(n[o] * v for o, v in w.items()); c = collections.Counter()
        for o, v in w.items():
            for ch, x in cnt[o].items(): c[ch] += x * v
        out[f'{m:02d}'] = {ch: round(x / tot, 3) for ch, x in sorted(c.items(), key=lambda x: -x[1]) if x / tot >= .002}
    M['meta_by'] = out; json.dump(M, open(f, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print(Y, sum(n.values()), {k: [f'{a} {round(b * 100)}' for a, b in list(v.items())[:4]] for k, v in out.items()})
