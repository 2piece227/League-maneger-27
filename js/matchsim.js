// 경기 엔진 (임시): 1초 단위 진행. 확률 판정(교전·솔로킬·공성·오브젝트·귀환 결정)은 10초마다 한 번, 이동·귀환·텔레포트는 1초마다. 중계 화면은 js/live.js
// 교전 승률 = 선수 OVR · 챔피언 숙련 · 메타 · 실제 경기 데이터(라인 매치업 · 시간대별 승률 · 시너지)
//   · 조합 성향 · 전술 적합도 · 코치 · 골드 · 버프. 라인전 → 오브젝트 → 한타 → 넥서스.
// 원칙: 모든 사건은 "그 자리에 실제로 있는 선수"끼리만 일어난다. 이동은 라인·정글 길을 따라가고,
//       순간 이동은 귀환 · 부활 · 텔레포트뿐이다. (Sim.audit 을 켜면 이 원칙을 어긴 경우를 기록한다)
// 지형: js/riftwalk.js (맵 이미지에서 뽑은 벽 격자). 이동은 벽을 피해 걷고(Rift.path), 한타는 챔피언 유형별 진형(Sim.form)으로 싸운다
// TODO: 시야 판정, 스킬

// ---------- 맵 (assets/map/rift.webp 기준 %, 블루 = 왼쪽 아래) ----------
const Rift = {
  BLUE: { F: [7, 93], N: [14, 85], T1: [11, 31], T2: [11, 50], T3: [11, 66], M1: [41, 56], M2: [34, 63], M3: [28, 69], B1: [69, 90], B2: [47, 90], B3: [32, 90],
    JB: [29, 45], JG: [18.5, 42.5], JW: [29, 54.5], JR: [46.5, 61], JD: [52.3, 70], JK: [57, 79], RE: [26, 38] },
  NEUTRAL: { TOPC: [13.5, 11.5], BOTC: [87.5, 88.5], MID: [50, 48], BAR: [35.5, 30], DRA: [64.6, 68.2], RVt: [19, 22], RVb: [81, 78], RVtm: [43, 40], RVbm: [57, 57], CRt: [30.8, 35.5], CRb: [69.2, 64.5] },   // CR: 바위게 자리 (바론 둥지 남서 · 용 둥지 북동 강, 실제 협곡 좌표를 옮김)
  MIRN: { TOPC: 'BOTC', BOTC: 'TOPC', MID: 'MID', BAR: 'DRA', DRA: 'BAR', RVt: 'RVb', RVb: 'RVt', RVtm: 'RVbm', RVbm: 'RVtm', CRt: 'CRb', CRb: 'CRt' },
  EDGES: [['F', 'N'], ['N', 'T3'], ['T3', 'T2'], ['T2', 'T1'], ['T1', 'TOPC'], ['N', 'M3'], ['M3', 'M2'], ['M2', 'M1'], ['M1', 'MID'], ['N', 'B3'], ['B3', 'B2'], ['B2', 'B1'], ['B1', 'BOTC'],
    ['T2', 'JG'], ['JG', 'JB'], ['JB', 'JW'], ['JW', 'M2'], ['JB', 'RE'], ['RE', 'T1'], ['RE', 'RVt'], ['RE', 'BAR'], ['JW', 'JR'], ['JR', 'M1'], ['JR', 'JD'], ['JD', 'JK'], ['JK', 'B2'], ['JR', 'RVbm'], ['JD', 'DRA'], ['JK', 'B1']],
  NEDGES: [['RVt', 'TOPC'], ['RVt', 'BAR'], ['BAR', 'RVtm'], ['RVtm', 'MID'], ['MID', 'RVbm'], ['RVbm', 'DRA'], ['DRA', 'RVb'], ['RVb', 'BOTC']],
  LANES: { top: ['bN', 'bT3', 'bT2', 'bT1', 'TOPC', 'rB1', 'rB2', 'rB3', 'rN'], mid: ['bN', 'bM3', 'bM2', 'bM1', 'MID', 'rM1', 'rM2', 'rM3', 'rN'], bot: ['bN', 'bB3', 'bB2', 'bB1', 'BOTC', 'rT1', 'rT2', 'rT3', 'rN'] },
  TOWER: { B: { top: ['bT1', 'bT2', 'bT3'], mid: ['bM1', 'bM2', 'bM3'], bot: ['bB1', 'bB2', 'bB3'] }, R: { top: ['rB1', 'rB2', 'rB3'], mid: ['rM1', 'rM2', 'rM3'], bot: ['rT1', 'rT2', 'rT3'] } },
  INHIB: { B: { top: [11, 73], mid: [24, 74], bot: [27, 89] }, R: { top: [73, 11], mid: [76, 26], bot: [89, 27] } },
  // 사이드 라인 미니언 길 = 맵 그림의 흙길 한가운데 (포탑은 길 옆에 있다). 모서리는 ㄱ자 부쉬 안쪽으로 비스듬히 돈다.
  //  지형 격자가 완전한 점대칭이 아니라서(포탑 받침) 탑 · 바텀을 따로 적는다. 모든 구간은 벽에 막히지 않는다 (Rift.los)
  LPTS: {
    top: () => [[14, 85], [13.75, 67], [13.25, 52], [13.5, 40], [15, 33], [15.3, 26], [15.5, 19.5], [19.5, 15.5], [26, 13.2], [32, 12], [50, 12], [60, 11.5], [66, 11.5], [70, 12], [86, 15]],
    bot: () => [[14, 85], [30, 87], [34, 88.5], [40, 88], [50, 88], [62, 88], [68, 87.25], [74, 86.8], [80.5, 84.5], [84.5, 80.5], [86.3, 75], [87, 68], [87, 48], [87.5, 41], [89.5, 36], [89.5, 32], [86, 15]],
  },
  CAMPS: ['JB', 'JG', 'JW', 'JR', 'JD', 'JK'],   // 캠프 자리: 실제 협곡 좌표를 포탑 · 넥서스 기준 최소제곱으로 맵 그림 좌표로 옮긴 뒤 그림(블루 연못 · 레드 흙바닥 · 두꺼비 연꽃)에 맞춰 다듬음 (2026-12-10)
  // 레드 쪽을 블루의 점대칭으로 두면 그림과 어긋나는 자리 (맵 그림이 완전한 점대칭이 아니다). 칼날부리: 대칭 자리(53.5, 39)가 벽에 걸려 캠프 밖(52.3, 40.8)으로 밀려나던 것 → 그림의 흙바닥 한가운데 (2026-12-16)
  RED: { JR: [53.2, 36] },
  MOUTH: { BAR: [33, 35.5], DRA: [67, 63.5] },   // 둥지 입구 (강 쪽). 둥지는 이쪽으로만 드나든다
  init() {
    if (this.N) return;
    const m = ([x, y]) => [100 - x, 100 - y], N = {}, adj = {};
    Object.entries(this.BLUE).forEach(([k, p]) => { N['b' + k] = p; N['r' + k] = this.RED[k] || m(p); });
    Object.assign(N, this.NEUTRAL);
    this.terrain();
    Object.keys(N).forEach(k => { N[k] = /^[br][TB]\d$/.test(k) ? this.center(N[k], 2) : this.snap(N[k], /F$/.test(k) ? 0 : 2); });   // 사이드 라인 노드는 통로 한가운데로   // 그림과 어긋나 벽에 걸친 노드는 가장 가까운 길 위로
    const link = (a, b) => { const d = DMath.hypot(N[a][0] - N[b][0], N[a][1] - N[b][1]); (adj[a] ||= []).push([b, d]); (adj[b] ||= []).push([a, d]); };
    const bn = k => this.NEUTRAL[k] ? k : 'b' + k, rn = k => this.NEUTRAL[k] ? this.MIRN[k] : 'r' + k;
    this.EDGES.forEach(([a, b]) => { link(bn(a), bn(b)); link(rn(a), rn(b)); });
    this.NEDGES.forEach(([a, b]) => link(a, b));
    this.N = N; this.adj = adj; this.cache = {}; this.L = {}; this.nav();
    Object.keys(this.LANES).forEach(l => { const pts = this.LPTS[l] ? this.LPTS[l]() : this.LANES[l].map(n => N[n]), cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + DMath.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); this.L[l] = { pts, cum, len: cum[cum.length - 1] }; });
  },
  pos(n) { return this.N[n]; },
  // 쌍둥이 포탑: 넥서스에서 본진 입구 쪽 두 개 (블루 기준 하나는 위 · 하나는 오른쪽, 레드는 대칭). 실제 맵 비율 (넥서스 ↔ 포탑 약 4.5)
  //   예전에는 하나가 넥서스 왼쪽 위(맵 가장자리 쪽)에 찍혀 있었다 — 베타 제보
  twin(k, ti) { const [x, y] = this.pos(k === 'B' ? 'bN' : 'rN'), d = ti ? [4.5, -1.5] : [1.5, -4.5], s = k === 'B' ? 1 : -1; return [x + d[0] * s, y + d[1] * s]; },
  // 라인 위의 점 (s=0 블루 넥서스 → 1 레드 넥서스)
  lane(l, s) {
    const L = this.L[l], rest = Math.max(0, Math.min(1, s)) * L.len;
    for (let i = 1; i < L.pts.length; i++) if (rest <= L.cum[i] || i === L.pts.length - 1) { const f = (rest - L.cum[i - 1]) / ((L.cum[i] - L.cum[i - 1]) || 1); return [L.pts[i - 1][0] + (L.pts[i][0] - L.pts[i - 1][0]) * f, L.pts[i - 1][1] + (L.pts[i][1] - L.pts[i - 1][1]) * f]; }
  },
  // 점을 라인에 내린 위치 { s, d(라인까지 거리) }
  proj(l, p) {
    // 가장 가까운 구간만 기억했다가 마지막에 한 번 객체를 만든다 (구간마다 객체를 만들던 것 — 결과는 같다)
    const L = this.L[l], P = L.pts, px = p[0], py = p[1]; let bd = 1e9, bi = 0, bt = 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], vx = b[0] - a[0], vy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((px - a[0]) * vx + (py - a[1]) * vy) / ((vx * vx + vy * vy) || 1)));
      const dx = px - a[0] - vx * t, dy = py - a[1] - vy * t, d = Math.sqrt(dx * dx + dy * dy);
      if (d < bd) { bd = d; bi = i; bt = t; }
    }
    return bi ? { d: bd, s: (L.cum[bi - 1] + bt * (L.cum[bi] - L.cum[bi - 1])) / L.len } : { d: 1e9, s: 0 };
  },
  // ---------- 지형 (js/riftwalk.js: 0.5% 칸, 1 = 벽) ----------
  terrain() {
    const n = RIFT_WALK.n, w = new Uint8Array(n * n), c = new Float32Array(n * n);
    RIFT_WALK.rows.forEach((row, y) => { for (let i = 0; i < row.length; i++) { const h = parseInt(row[i], 16); for (let b = 0; b < 4; b++) w[y * n + i * 4 + b] = (h >> (3 - b)) & 1; } });
    // 벽까지 거리 (칸 단위, 두 번 훑는 근사)
    for (let i = 0; i < n * n; i++) c[i] = w[i] ? 0 : 99;
    const at = (x, y) => x < 0 || y < 0 || x >= n || y >= n ? 0 : c[y * n + x];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (c[i]) c[i] = Math.min(c[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.4, at(x + 1, y - 1) + 1.4); }
    for (let y = n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--) { const i = y * n + x; if (c[i]) c[i] = Math.min(c[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.4, at(x - 1, y + 1) + 1.4); }
    this.G = n; this.W = w; this.C = c; this.K = n / 100; this.snapC = new Map();
  },
  wall(p) { const x = Math.floor(p[0] * this.K), y = Math.floor(p[1] * this.K); return x < 0 || y < 0 || x >= this.G || y >= this.G || this.W[y * this.G + x] === 1; },
  // 두 점 사이가 벽에 막히지 않았나
  los(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.ceil(Math.sqrt(dx * dx + dy * dy) / .2), K = this.K, G = this.G, W = this.W;
    for (let i = 1; i <= n; i++) { const f = i / n, x = Math.floor((a[0] + dx * f) * K), y = Math.floor((a[1] + dy * f) * K); if (x < 0 || y < 0 || x >= G || y >= G || W[y * G + x]) return false; }
    return true;
  },
  // 벽 안(또는 벽에 너무 붙은) 점을 가장 가까운 길 위로. min = 벽에서 떨어져야 하는 칸 수
  snap(p, min = 0) {
    const G = this.G, K = this.K, cx = Math.floor(p[0] * K), cy = Math.floor(p[1] * K), ok = (x, y) => x >= 0 && y >= 0 && x < G && y < G && this.C[y * G + x] > min;
    if (ok(cx, cy)) return p;
    const key = (cy * G + cx) * 8 + min, hit = this.snapC.get(key); if (hit) return hit;
    let best = null, bd = 1e9;
    for (let r = 1; r < 60 && (!best || r <= bd + 1); r++) for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x += (y === cy - r || y === cy + r) ? 1 : 2 * r) {
      if (!ok(x, y)) continue; const d = DMath.hypot(x - cx, y - cy); if (d < bd) { bd = d; best = [(x + .5) / K, (y + .5) / K]; }
    }
    best ||= p; this.snapC.set(key, best); return best;
  },
  // p 근처(r %)에서 벽에서 가장 먼 자리
  center(p, r) {
    const G = this.G, K = this.K, cx = Math.floor(p[0] * K), cy = Math.floor(p[1] * K), R = Math.round(r * K); let best = null, bc = 0;
    for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) { if (x < 0 || y < 0 || x >= G || y >= G) continue; const c = this.C[y * G + x] - DMath.hypot(x - cx, y - cy) * .3; if (c > bc) { bc = c; best = [(x + .5) / K, (y + .5) / K]; } }
    return best || this.snap(p, 2);
  },
  // 길찾기 그물: 이름 있는 노드 + 3% 칸마다 가장 넓은 자리 하나. 서로 보이는(벽에 안 막힌) 가까운 점끼리 잇는다
  nav() {
    const G = this.G, B = 6, D = (a, b) => DMath.hypot(a[0] - b[0], a[1] - b[1]); let P = Object.values(this.N).map(p => [...p]);
    for (let by = 0; by < G; by += B) for (let bx = 0; bx < G; bx += B) {
      let best = -1, bc = 0;
      for (let y = by; y < by + B && y < G; y++) for (let x = bx; x < bx + B && x < G; x++) { const c = this.C[y * G + x]; if (c > bc) { bc = c; best = y * G + x; } }
      if (best < 0) continue; const q = [(best % G + .5) / this.K, (Math.floor(best / G) + .5) / this.K];
      if (!P.some(o => D(o, q) < 1.2)) P.push(q);
    }
    const link = () => { const adj = P.map(() => []); for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const d = D(P[i], P[j]); if (d <= 8 && this.los(P[i], P[j])) { adj[i].push([j, d]); adj[j].push([i, d]); } } return adj; };
    let adj = link();
    // 다른 점과 이어지지 않는 외딴 점은 뺀다
    const seen = new Set([0]), todo = [0]; while (todo.length) { const u = todo.pop(); for (const [v] of adj[u]) if (!seen.has(v)) { seen.add(v); todo.push(v); } }
    if (seen.size < P.length) { P = P.filter((_, i) => seen.has(i)); adj = link(); }
    const bk = new Map(), bkey = p => Math.floor(p[1] / 4) * 32 + Math.floor(p[0] / 4);
    P.forEach((p, i) => { const k = bkey(p); bk.has(k) ? bk.get(k).push(i) : bk.set(k, [i]); });
    this.P = P; this.padj = adj; this.bk = bk; this.rc = new Map();
  },
  // p에서 보이는 가장 가까운 그물 점
  nodeNear(p) {
    const cand = [], bx = Math.floor(p[0] / 4), by = Math.floor(p[1] / 4);
    for (let y = by - 2; y <= by + 2; y++) for (let x = bx - 2; x <= bx + 2; x++) { const l = this.bk.get(y * 32 + x); if (l) for (const i of l) { const q = this.P[i], dx = q[0] - p[0], dy = q[1] - p[1]; cand.push([Math.sqrt(dx * dx + dy * dy), i]); } }
    // 가장 가까운 점이 보이면 바로 (대부분 이 경우) — 아니면 예전처럼 가까운 순으로 정렬해 찾는다. 같은 거리면 먼저 넣은 점 (정렬과 같은 결과)
    let mi = -1; for (let j = 0; j < cand.length; j++) if (mi < 0 || cand[j][0] < cand[mi][0]) mi = j;
    if (mi >= 0 && this.los(p, this.P[cand[mi][1]])) return cand[mi][1];
    cand.sort((a, b) => a[0] - b[0]);
    for (const [, i] of cand) if (this.los(p, this.P[i])) return i;
    return cand.length ? cand[0][1] : -1;
  },
  // 그물 위 최단 경로 (A*, 결과는 기억해 둔다)
  route(a, b) {
    const key = a * 4096 + b, hit = this.rc.get(key); if (hit) return hit;
    const P = this.P, n = P.length, h = i => { const dx = P[i][0] - P[b][0], dy = P[i][1] - P[b][1]; return Math.sqrt(dx * dx + dy * dy); };
    // 작업 배열은 다시 쓴다 (매번 새로 만들던 것 — 같은 초기값으로 채우므로 결과는 같다)
    if (!this._rw || this._rw.n !== n) this._rw = { n, gs: new Float32Array(n), prev: new Int32Array(n), done: new Uint8Array(n) };
    const gs = this._rw.gs.fill(1e9), prev = this._rw.prev.fill(-1), done = this._rw.done.fill(0);
    // 힙: [값, 점] 쌍 대신 두 배열 (비교 · 자리 바꿈 순서는 예전과 똑같다)
    const hk = [h(a)], hv = [a]; gs[a] = 0;
    const sw = (i, j) => { const k = hk[i]; hk[i] = hk[j]; hk[j] = k; const v = hv[i]; hv[i] = hv[j]; hv[j] = v; };
    const push = (k, v) => { let i = hk.push(k) - 1; hv.push(v); while (i > 0) { const q = (i - 1) >> 1; if (hk[q] <= hk[i]) break; sw(q, i); i = q; } };
    const pop = () => { const top = hv[0], lk = hk.pop(), lv = hv.pop(); const L = hk.length; if (L) { hk[0] = lk; hv[0] = lv; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < L && hk[l] < hk[m]) m = l; if (r < L && hk[r] < hk[m]) m = r; if (m === i) break; sw(m, i); i = m; } } return top; };
    while (hk.length) {
      const u = pop(); if (done[u]) continue; done[u] = 1; if (u === b) break;
      for (const [v, w] of this.padj[u]) { const g2 = gs[u] + w; if (g2 < gs[v]) { gs[v] = g2; prev[v] = u; push(g2 + h(v), v); } }
    }
    const out = []; for (let c = b; c >= 0; c = prev[c]) out.push(c); out.reverse();
    if (this.rc.size > 60000) this.rc.clear();   // 결과는 같고 다시 찾는 횟수만 준다 (3만이면 1000판 중 수십 번 비워졌다)
    this.rc.set(key, out); return out;
  },
  // 걸어가는 길 (꺾이는 점들): 바로 보이면 곧장, 아니면 그물을 따라가되 보이는 데까지는 질러간다
  path(start, to) {
    if (this.los(start, to)) return [to];
    // 바로 옆인데 벽 모서리에 살짝 걸린 경우: 그물 점으로 돌아가지 않고 갈 수 있는 데까지만 간다 (제자리에서 지그재그로 뛰던 원인)
    const dd = DMath.hypot(to[0] - start[0], to[1] - start[1]);
    if (dd < 4) { let q = null; for (let f = .2; f < dd; f += .2) { const c = [start[0] + (to[0] - start[0]) * f / dd, start[1] + (to[1] - start[1]) * f / dd]; if (this.wall(c)) break; q = c; } if (!q) return [start]; if (dd < 2.5 || DMath.hypot(to[0] - q[0], to[1] - q[1]) < 1.6) return [q]; }
    const a = this.nodeNear(start), b = this.nodeNear(to); if (a < 0 || b < 0) return [to];
    const pts = this.route(a, b).map(i => this.P[i]); if (this.los(this.P[b], to)) pts.push(to);   // 목적지가 벽 뒤 구석이면 가장 가까운 길목까지만 간다 (두 점 사이를 오가던 원인)
    const out = []; let cur = start, i = 0;
    while (i < pts.length) { let j = Math.min(pts.length - 1, i + 10); while (j > i && !this.los(cur, pts[j])) j--; out.push(pts[j]); cur = pts[j]; i = j + 1; }
    return out;
  },
  // 피해야 할 곳(bad: 상대 포탑 사거리)을 지나지 않는 길. 그물 점 중 bad인 곳은 건너뛰고, 질러갈 때도 중간 점을 확인한다. 없으면 null
  safePath(start, to, bad) {
    const a = this.nodeNear(start), b = this.nodeNear(to); if (a < 0 || b < 0) return null;
    const P = this.P, n = P.length, gs = new Float32Array(n).fill(1e9), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n), h = i => { const dx = P[i][0] - P[b][0], dy = P[i][1] - P[b][1]; return Math.sqrt(dx * dx + dy * dy); };
    const ok = i => i === a || i === b || !bad(P[i]), open = [[h(a), a]]; gs[a] = 0;
    while (open.length) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [, u] = open.splice(bi, 1)[0]; if (done[u]) continue; done[u] = 1; if (u === b) break;
      for (const [v, w] of this.padj[u]) { if (!ok(v)) continue; const g2 = gs[u] + w; if (g2 < gs[v]) { gs[v] = g2; prev[v] = u; open.push([g2 + h(v), v]); } }
    }
    // 끝까지 가는 안전한 길이 없으면 목적지에 가장 가까운 안전한 점까지 (포탑 사거리 가장자리에서 기다린다)
    let end = b; if (!done[b]) { let best = 1e9; end = -1; for (let i = 0; i < n; i++) if (done[i] && h(i) < best) { best = h(i); end = i; } if (end < 0 || end === a) return null; }
    const pts = []; for (let c = end; c >= 0; c = prev[c]) pts.unshift(P[c]); if (end === b && this.los(P[b], to) && !bad(to)) pts.push(to);
    const clear = (x, y) => { if (!this.los(x, y)) return false; const d = DMath.hypot(y[0] - x[0], y[1] - x[1]); for (let f = 1; f < d; f += 1) if (bad([x[0] + (y[0] - x[0]) * f / d, x[1] + (y[1] - x[1]) * f / d])) return false; return true; };
    const out = []; let cur = start, i = 0;
    while (i < pts.length) { let j = Math.min(pts.length - 1, i + 10); while (j > i && !clear(cur, pts[j])) j--; out.push(pts[j]); cur = pts[j]; i = j + 1; }
    return out;
  },
  // 걸어서 가는 거리
  wdist(a, b) { if (this.los(a, b)) return DMath.hypot(a[0] - b[0], a[1] - b[1]); let d = 0, c = a; for (const q of this.path(a, b)) { d += DMath.hypot(q[0] - c[0], q[1] - c[1]); c = q; } return d; },
};

const Sim = {
  PIT: { drag: 'DRA', baron: 'BAR', grubs: 'BAR', herald: 'BAR' },
  OBJ: { drag: '드래곤', grubs: '공허 유충', herald: '전령', baron: '바론' },
  // 오브젝트마다 모이는 포지션 (드래곤은 바텀 쪽 4인, 유충·전령은 탑 쪽, 바론은 5인)
  OBJ_ROLES: { drag: ['JGL', 'MID', 'BOT', 'SUP'], grubs: ['JGL', 'TOP', 'MID'], herald: ['JGL', 'TOP', 'MID', 'SUP'], baron: ['TOP', 'JGL', 'MID', 'BOT', 'SUP'] },
  OBJ_NEED: { drag: 30, grubs: 12, herald: 30, baron: 40 },   // (예전 고정값, 스탯이 없을 때만)
  // 오브젝트 실제 체력 (분에 따라 오른다) · 방어 배율. 치는 선수의 평타 + 스킬 DPS로 깎는다 (예전에는 1초에 1인당 10 고정이라 바론이 1~2초 만에 녹았다)
  objNeed(g, o) {
    if (typeof CStats === 'undefined' || !Object.keys(CStats.base).length) return this.OBJ_NEED[o];
    const m = this.min(g);
    return o === 'baron' ? 12000 + 180 * Math.max(0, m - 20) : o === 'herald' ? 6500 + 120 * Math.max(0, m - 14) : o === 'grubs' ? 2000 + 40 * Math.max(0, m - 6)
      : (this.elder(g) ? 9000 + 150 * Math.max(0, m - 30) : Math.min(6500, 3500 + 110 * Math.max(0, m - 5)));
  },
  // 오브젝트 방어력 · 마법 저항력 (실제 수치)
  OBJ_DEF: { drag: [21, 30], grubs: [20, 20], herald: [60, 50], baron: [120, 70], elder: [120, 70] },
  // 1초(실제 1초) 피해: 평타 + 스킬(재사용 대기마다 한 번, 70%)을 오브젝트 방어로 깎아서. 정글은 강타 몫을 조금 더
  //   (예전에는 '엔진 1초 = 실제 2초' 시절 값 그대로 2배였고 방어도 약하게 깎아, 바론이 2~3초 · 유충이 1초 만에 녹았다 — 베타 피드백)
  objDps(g, p, o) {
    const key = o + '|' + p.lvl + '|' + p.inv.length; if (p._od && p._od.k === key) return p._od.v;
    const A = CStats.now(p); if (!A) return 150;
    let ph = A.ad * A.as * (1 + A.crit * (A.critX || .75)), mg = 0, tr = 0;
    (typeof Skills !== 'undefined' ? Skills.of(p.c) : []).forEach(s => { if (s.key === 'R') return; const d = CStats.skillDmg(p, s.key, p), cd = CStats.cd(p, s.key); if (!d || !cd) return; const n = .7 / (cd * .85); ph += (d.p || 0) * n; mg += (d.m || 0) * n; tr += (d.t || 0) * n; });
    const [arm, mr] = this.OBJ_DEF[o === 'drag' && this.elder(g) ? 'elder' : o];
    const v = ph * 100 / (100 + Math.max(0, arm * (1 - A.armPen) - A.leth)) + mg * 100 / (100 + Math.max(0, mr * (1 - A.mpenP) - A.mpen)) + tr + (p.role === 'JGL' ? 25 + p.lvl * 3 : 0);
    p._od = { k: key, v }; return v;
  },
  objHit(g, o, ps) {
    if (typeof CStats === 'undefined' || !Object.keys(CStats.base).length) return 10 * ps.length;
    if (ps.length) this.objBite(g, o, ps);
    return ps.reduce((a, p) => a + this.objDps(g, p, o) * Math.max(.5, p.hp > .3 ? 1 : .7), 0);
  },
  // 오브젝트도 때린다: 앞에서 받는 선수(앞라인 · 정글 · 체력 많은 쪽)에게, 바론은 산성 웅덩이로 주변에도 조금. 오브젝트에 죽지는 않는다(체력 20% 아래로는 안 깎음)
  objBite(g, o, ps) {
    const m = this.min(g), base = o === 'baron' || (o === 'drag' && this.elder(g)) ? 260 + 10 * Math.max(0, m - 20) : o === 'drag' ? 110 + 7 * m : o === 'herald' ? 150 + 6 * m : 45 + 3 * m;
    const tk = ps.slice().sort((a, b) => ((b.kind === 'tank') - (a.kind === 'tank')) || ((b.role === 'JGL') - (a.role === 'JGL')) || b.hp - a.hp)[0];
    const bite = (p, d) => { const S = CStats.now(p); if (!S) return; const fr = d * 100 / (100 + S.arm) / S.maxHP; p.hp = Math.max(Math.min(p.hp, .2), p.hp - fr); };
    bite(tk, base);
    if (o === 'baron') ps.forEach(p => { if (p !== tk) bite(p, base * .25); });
  },
  LANE_OF: { TOP: 'top', MID: 'mid', BOT: 'bot', SUP: 'bot' },
  DRAGONS: [['화염', 'dragon_infernal'], ['바다', 'dragon_ocean'], ['바람', 'dragon_cloud'], ['대지', 'dragon_mountain'], ['마법공학', 'dragon_hextech'], ['화학공학', 'dragon_chemtech']],
  ICON: { baron: 'baron', herald: 'riftherald', grubs: 'grub', tower: 'tower', inhib: 'inhibitor', nexusT: 'tower', nexus: 'nexus' },
  SPEED: 24,   // 10초 동안 걷는 거리 (맵 %). 1초에 SPEED / 10
  TP_CH: 4, RECALL_CH: 8,
  TRADE: .03,   // 라인 딜교환이 열리는 빈도 (10분 킬이 실제보다 많아 .04 → .03)
  // 교전 성향: 두 팀 평균 (적극적인 팀이 있으면 싸움이 잦다)
  agr(g) { const f = { safe: .7, norm: 1, aggr: 1.35 }; return (f[g.side.B.ins.aggr] + f[g.side.R.ins.aggr]) / 2; },   // 라인 맞상대가 붙어 있을 때 10초마다 딜교환이 시작될 확률
  CLOSE: 3,   // CLOSE: 골드 6천~1만4천 앞설수록 공성이 최대 (1 + CLOSE)배 빨라진다   // 1초 이동으로 바꾸면서 공성 위치 도착이 늦어진 만큼 (검증표의 경기 시간에 맞춘 값)   // 텔레포트 · 귀환 정신집중 (초)
  // 역할별 기본 자리 (같은 팀이 한 점에 겹치지 않게)
  OFF: { TOP: [-2.2, -1.2], JGL: [.4, -2.6], MID: [0, 0], BOT: [2.2, 1.2], SUP: [-.6, 2.4] },
  audit: null, // 배열을 넣으면 원칙 위반을 기록한다 (검사용)

  // 섞기 (피셔-예이츠): sort(() => r() - .5)는 브라우저(자바스크립트 엔진)마다 결과가 달라 같은 시드에서 크롬 · 사파리 · 서버의 경기가 갈렸다 (2026-12-21)
  shuffle(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; },
  rng(seed) { let h = 1779033703 ^ seed.length; for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; } return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; },
  fountain(k) { return Rift.pos(k === 'B' ? 'bF' : 'rF'); },
  min: g => g.t / 60,
  other: k => k === 'B' ? 'R' : 'B',
  dist: (a, b) => { const x = a[0] - b[0], y = a[1] - b[1]; return Math.sqrt(x * x + y * y); },   // Math.hypot보다 빠르다 (자주 불림)
  clampP: p => Rift.snap([Math.max(4, Math.min(96, p[0])), Math.max(4, Math.min(96, p[1]))], 1),   // 벽에서 한 칸은 띄운다 (벽 모서리에 걸려 헤매지 않게)   // 맵 안 + 벽 밖
  alive(g, k) { const P = g.pl, o = []; for (let i = 0; i < P.length; i++) { const p = P[i]; if (p.side === k && !p.dead) o.push(p); } return o; },   // filter와 같은 결과 (자주 불려 콜백 없이)
  gold(g, k) { return g.pl.filter(p => p.side === k).reduce((a, p) => a + p.gold, 0); },
  lead(g, k) { return this.gold(g, k) - this.gold(g, this.other(k)); },
  near(g, k, at, r) { return this.alive(g, k).filter(p => !p.recall && this.dist(p.pos, at) <= r); },
  // at에서 자기 우물 쪽으로 d만큼
  toward(at, k, d) { const f = this.fountain(k), L = this.dist(at, f) || 1; return this.clampP([at[0] + (f[0] - at[0]) / L * d, at[1] + (f[1] - at[1]) / L * d]); },
  // 라인 위 구조물 앞(공격하는 쪽 기준 d만큼 못 미친 곳)
  before(lane, pos, k, d) { const pr = Rift.proj(lane, pos); return Rift.lane(lane, pr.s + (k === 'B' ? -1 : 1) * d / Rift.L[lane].len); },
  distLane(at, lane) { return Rift.proj(lane, at).d; },

  // ---------- 준비 ----------
  create(S, gameNo) {
    this.T = 0;   // 전역 경기 시각: 직전 경기 끝 시각이 남아 있으면 올인 · 유체화 판단이 달라져, 같은 밴픽도 결과가 바뀌었음 (온라인 대련 결과 불일치 원인, 2026-12-10)
    Rift.init();
    const r = this.rng(S.id + ':sim'), g = { t: 0, r, S, over: null, feed: [], comm: [], ev: [], kills: [], fx: [], calm: 0 };
    g.side = {};
    ['B', 'R'].forEach(k => {
      const t = Draft.side(S, k), co = Draft.coach(t), picks = S.picks[k];
      let syn = 0; picks.forEach((a, i) => picks.slice(i + 1).forEach(b => { const q = Stats.synergy(a.role, a.c, b.role, b.c); if (q) syn += q.wr - .5; }));
      g.side[k] = { k, t, coach: Coach.tacticFor(t, S.series && S.series.key, S.series && S.series.bo), ct: Coach.team(t), kills: 0,   // 전술 능력치 (js/coaches.js)
        syn, fit: Draft.fitTotal(S, k) || 50, form: (r() - .5) * 2,   // 그날의 작은 흔들림. 선수 컨디션 · 팀합 · 소통은 js/condition.js
        tac: (S.tactics[k] || {}).team || 'bal', comp: Style.comp(picks.map(x => x.c)),
        towers: { top: 3, mid: 3, bot: 3 }, inhib: { top: 1, mid: 1, bot: 1 }, nexusT: 2, down: 0,
        thp: { top: [1, 1, 1], mid: [1, 1, 1], bot: [1, 1, 1] }, ihp: { top: 1, mid: 1, bot: 1 }, ntp: [1, 1], nxhp: 1,
        drag: [], grubs: 0, herald: 0, baron: 0, baronUntil: 0, push: null, reset: -999, jstart: r() < .5 ? 'top' : 'bot', ins: Draft.insOf(S.tactics[k]) };
      // 공략 라인: 팀 지시, 없으면 라커룸에서 정한 것
      const pl = (k === S.us ? (S.series || {}).plan : S.us ? (S.series || {}).oppPlan : null) || {};
      g.side[k].focus = g.side[k].ins.focus !== 'none' ? g.side[k].ins.focus : pl.focus || null;
    });
    g.pl = [];
    ['B', 'R'].forEach(k => S.picks[k].slice().sort((a, b) => G.ROLES.indexOf(a.role) - G.ROLES.indexOf(b.role)).forEach(x => {
      const hit = x.pid && Player.find(x.pid), p = hit ? hit.p : { id: 'x' + x.role, name: '공석', ovr: 55 }, boost = ((S.series && S.series.boost) || {})[p.id] || 0;   // 라커룸에서 들은 말 (다음 세트만)
      const ms = Draft.mast(p, x.c);
      g.pl.push({ side: k, role: x.role, c: x.c, p, name: p.name, ovr: (p.ovr || 60) + boost + (hit ? Cond.ovr(p) : 0), patch: typeof Patch !== 'undefined' ? (Patch.pow ? Patch.pow(x.c, x.role) : Patch.adj(x.c)) : 0, m: ms.m, sig: ms.sig, meta: Draft.meta(x.c), st: Style.of(x.c), curve: Stats.curve(x.c),
        k: 0, d: 0, a: 0, cs: 0, gold: 500, spent: 0, inv: [], wards: 0, trinket: null, build: Stats.build(x.c, x.role),
        tp: x.role === 'TOP' || (x.role !== 'JGL' && x.role !== 'SUP' && Stats.tp(x.c)), tpReady: 0, lvl: 1, hp: 1, dead: 0, pos: [...this.fountain(k)], trail: null, warp: 0,
        recall: 0, lastBack: 0, jq: [], cleared: false, roam: 0, roamTo: null, off: [this.OFF[x.role][0] * (k === 'B' ? 1 : -1) + (r() - .5), this.OFF[x.role][1] * (k === 'B' ? 1 : -1) + (r() - .5)], goal: null, hold: null, tpCh: null, tac: ((S.tactics[k] || {}).roles || {})[x.role] });
    }));
    ['B', 'R'].forEach(k => { g.side[k].team = Cond.team(g.side[k].t, g.pl.filter(p => p.side === k && !String(p.p.id).startsWith('x')).map(p => p.p)); });   // 팀합 + 소통
    g.pl.forEach(p => { const o = g.pl.find(q => q.side !== p.side && q.role === p.role); p.mu = o ? Stats.matchup(p.role, p.c, o.c) : { wr: .5, gd: 0, g: 0 }; });
    this.traitsIn(g, S);
    // 사거리 · 이동 속도 · 마나: 챔피언별 실제 스탯 (js/champstats.js). 데이터가 없으면 유형 기본값
    g.pl.forEach(p => { p.kind = this.kindOf(p); p.rng = (typeof CStats !== 'undefined' && CStats.range(p)) || this.KIND[p.kind].rng; this.refresh(p); p.mpCur = p.mpMax; });
    g.pl.forEach(p => this.shop(g, p));
    // 드래곤: 첫 두 마리는 서로 다른 속성, 세 번째부터는 같은 속성(협곡 속성)
    const ds = this.shuffle(this.DRAGONS.slice(), r); g.dragSeq = [ds[0], ds[1], ds[2]];
    g.pl.forEach(p => Object.defineProperty(p, '_g', { value: g, enumerable: false, writable: true }));   // 선수 → 경기 (바람 영혼 이동 속도 등). 저장 · 복사에 끼지 않게 숨긴다
    g.obj = { drag: { at: 300, prog: {} }, grubs: { at: 360, prog: {}, until: 840 }, herald: { at: 900, prog: {}, until: 1185 }, baron: { at: 1200, prog: {} } };
    Object.values(g.obj).forEach(ob => this.objGo(g, ob));
    g.wph = { top: r() * 6.283, mid: r() * 6.283, bot: r() * 6.283 };
    g.said = {}; g.fights = []; g.fid = 0; g.core3 = {};
    this.wavesInit(g);   // 미니언 웨이브 · 포탑 (js/waves.js)
    g.caster = Lines.CASTERS[Math.floor(r() * Lines.CASTERS.length)];
    this.draftTalk(g, S);
    const setN = gameNo ? gameNo + '세트' : '경기';
    this.line(g, 'start', { B: g.side.B.t.name, R: g.side.R.t.name, Bs: g.side.B.t.short, Rs: g.side.R.t.short, set: setN });
    // 라이벌전 첫 멘트 (점수가 높을수록 들뜬다)
    const rv = typeof Rivalry !== 'undefined' && Rivalry.of(g.side.B.t.id, g.side.R.t.id);
    if (rv) this.line(g, rv.score >= 4.5 ? 'rivalHot' : 'rivalCalm', { rv: rv.name, desc: rv.desc });
    (g.side.B.tac === g.side.R.tac ? this.line(g, 'tacSame', { tac: Draft.TEAM_TAC[g.side.B.tac].n, comp: this.compTalk(g) }) : this.line(g, 'tacDiff', { Bs: g.side.B.t.short, bt: Draft.TEAM_TAC[g.side.B.tac].n, Rs: g.side.R.t.short, rt: Draft.TEAM_TAC[g.side.R.tac].n, comp: this.compTalk(g) }));
    const lop = g.pl.filter(p => p.side === 'B' && p.mu.g >= 5 && Math.abs(p.mu.wr - .5) >= .08)[0];
    if (lop) { const o = g.pl.find(q => q.side === 'R' && q.role === lop.role), fav = lop.mu.wr > .5 ? lop : o; this.line(g, 'matchup', { role: G.ROLE_KO[lop.role], c: this.cn(fav), n: lop.mu.g, wr: Math.round((fav === lop ? lop.mu.wr : 1 - lop.mu.wr) * 100) }); }
    g.pl.forEach(p => { p.goal = this.target(g, p, 0); });
    return g;
  },
  // 특성 (data/traits.json): 경기 시작 때 정해지는 OVR 보정 · 팀 보정. 경기 중 효과는 tpow · fightTick · laning 등에서 p.fx 로 읽는다
  traitsIn(g, S) {
    const m0 = Schedule.all && S.series && Schedule.all.find(x => x.id === S.series.key), ev = m0 && Schedule.eventOf(m0);
    const big = !!ev && (ev.kind === 'playoffs' || ev.kind === 'intl'), sc = Season.seriesScore(S.series), done = S.series.games.filter(x => x.result).length;
    const decider = (S.series.bo || 1) === 5 && done === 4 && Object.values(sc).every(v => v === 2);
    g.pl.forEach(p => {
      const ids = Traits.cfg ? Traits.of(p.p.id).map(t => t.id) : []; p.fx = {}; ids.forEach(id => Object.assign(p.fx, Traits.byId[id].fx)); p.traits = ids;   // 판타지 카드는 카드 특성 (js/traits.js build)
      let add = (p.fx.ovr || 0) + (big ? p.fx.bigOvr || 0 : 0) + (decider ? p.fx.decider || 0 : 0);
      if (p.fx.mainOvr) { const top3 = Mastery.pool(p.p.id).slice().sort((a, b) => b.g - a.g).slice(0, 3).map(e => e.c); if (top3.includes(p.c)) add += p.fx.mainOvr; }
      if (p.fx.carryTeam) { const mates = g.pl.filter(q => q.side === p.side && q !== p), avg = mates.reduce((a, q) => a + Cond.of(q.p.id), 0) / (mates.length || 1); if (avg < 0) add += p.fx.carryTeam; }
      p.ovr += add;
    });
    // 상대를 위축시키는 특성 (원딜의 신 · LCK 킬러)
    g.pl.forEach(p => {
      const o = g.pl.find(q => q.side !== p.side && q.role === p.role);
      if (!o) return;
      if (p.fx.enemyBotOvr && p.role === 'BOT') o.ovr += p.fx.enemyBotOvr;
      if (p.fx.lckTop && p.role === 'TOP' && g.side[o.side].t.league === 'LCK') o.ovr += p.fx.lckTop;
    });
    // 팀 사기 (마에스트로 · 리더십): 팀에서 가장 큰 것 하나
    ['B', 'R'].forEach(k => { const v = Math.max(0, ...g.pl.filter(p => p.side === k).map(p => p.fx.teamPow || 0)); g.side[k].team = (g.side[k].team || 0) + v; });
  },
  // 오브젝트가 생기면 팀마다 준비되는 시각이 다르다 (시야 정리 · 라인 정리 · 귀환 타이밍). 생성 직후 바로 싸우지 않는다
  objGo(g, ob) {
    if (!ob.at) return;
    const d = () => Math.round(10 + g.r() * g.r() * 170);
    ob.go = { B: ob.at + d(), R: ob.at + d() };
  },
  // 밴픽 해설: 밴이 누구를 노렸나 · 시그니처 · 스왑 픽 · 메타 픽. 엔진이 아는 사실로만
  draftTalk(g, S) {
    const P = k => g.pl.filter(p => p.side === k), cnm = c => (Champions.byId[c] || {}).name || c;
    this.line(g, 'draftOpen');
    // 밴: 상대 한 선수의 주력 챔피언을 두 장 이상 뺐나
    for (const k of ['B', 'R']) {
      const o = this.other(k), bans = (S.bans && S.bans[k]) || [];
      const hit = P(o).map(p => { const top = Mastery.pool(p.p.id).slice().sort((a, b) => b.m - a.m).slice(0, 4).map(e => e.c); return { p, n: bans.filter(c => top.includes(c)), }; }).sort((a, b) => b.n.length - a.n.length)[0];
      if (hit && hit.n.length >= 2) { this.line(g, 'draftBan', { t: g.side[k].t.short, c: hit.n.map(cnm).join(', '), p: hit.p.name }); break; }
    }
    // 스왑 픽: 그 포지션에서 거의 안 쓰는 챔피언
    // (정글 나피리처럼 프로에서 흔한 유연한 픽은 빼고, 원딜 자리에 원딜이 아닌 챔피언처럼 누가 봐도 이상한 픽만)
    const swap = g.pl.find(p => { const ch = Champions.byId[p.c]; return ch && ch.positions && !ch.positions.includes(p.role) && ((p.role === 'BOT' && p.kind !== 'adc') || (p.role === 'SUP' && this.isCarry(p) && p.kind !== 'ench')); });
    if (swap) this.line(g, 'draftSwap', { c: this.cn(swap), role: G.ROLE_KO[swap.role] });
    // 시그니처: 그 선수 손에 맞는 챔피언
    const sig = g.pl.filter(p => p.sig).sort((a, b) => b.m - a.m)[0];
    if (sig) this.line(g, 'draftSig', { p: sig.name, c: this.cn(sig) });
    // 메타 픽
    const hot = g.pl.slice().sort((a, b) => b.meta - a.meta)[0];
    if (hot && hot.meta >= .7 && hot !== sig) this.line(g, 'draftMeta', { c: this.cn(hot), t: g.side[hot.side].t.short });
  },
  compTalk(g) {
    const b = g.side.B.comp, r = g.side.R.comp, B = g.side.B.t.short, R = g.side.R.t.short;
    if (Math.abs(b.early - r.early) > .12) return this.lt(g, 'compEarly', { t: b.early > r.early ? B : R });
    if (Math.abs(b.late - r.late) > .12) return this.lt(g, 'compLate', { t: b.late > r.late ? B : R });
    return this.lt(g, 'compEven');
  },
  // 선수 전투력: OVR + 숙련 + 메타 + 레벨 + 완성 아이템 + 시간대별 실제 승률
  // 챔피언 스탯 갱신 (레벨 · 아이템이 바뀌면): 이동 속도 배율 · 최대 마나
  refresh(p) { const s = typeof CStats !== 'undefined' && CStats.now(p); p.msF = (s ? Math.max(.85, Math.min(1.25, s.ms / 345)) : 1) * (p._g && this.soul(p._g, p.side, '바람') ? 1.08 : 1); /* 바람 영혼: 이동 속도 */ p.mpMax = s ? s.mpMax : 0; if (p.mpCur == null || p.mpCur > p.mpMax) p.mpCur = p.mpMax; p.mp5 = s ? s.mp5 : 0; },
  STAT_K: 15,   // 스탯 피해(체력 비율/초) → 엔진 피해 배율. 예전 유형 배율(deal·take·초반 보정)의 평균과 맞춘 값
  LANE_SKILL: 0,   // 라인전: 맞상대보다 OVR이 1 높을 때마다 10초 골드 (실험: .4는 강팀 승률에 뚜렷한 효과가 없어 보류)
  OVR_X: 0, CURVE_W: 20,   // 전투력: OVR 차이 추가 가중(평균은 그대로, 80 기준 차이만 키운다) · 챔피언 시기 곡선 폭
  ppow(p, m = 15) {
    const ph = m < 22 ? p.curve[0] : m < 30 ? p.curve[1] : p.curve[2], items = p.inv.filter(i => i.gold >= 2000).length;
    return p.ovr * .6 + (p.ovr - 80) * this.OVR_X + p.m * .4 + (p.sig ? 2 : 0) + p.meta * 3 + (p.patch || 0) + p.lvl * .2 + items * .6 + (ph - .5) * this.CURVE_W + Math.min(2.5, p.k * .15) - Math.min(2, p.d * .1) - (1 - p.hp) * 3;
  },
  tpow(g, k, who) {
    const s = g.side[k], ps = (who || this.alive(g, k)), m = this.min(g), c = s.comp;
    if (!ps.length) return 0;
    let v = ps.reduce((a, p) => a + this.ppow(p, m), 0) / ps.length + s.form + s.syn * 8 + (s.team || 0);
    // 클러치 · 중꺾마: 지고 있을 때 오른다 (OVR 환산 → 전투력 0.6배)
    const ld = this.lead(g, k); if (ld < -3000) v += ps.reduce((a, p) => a + ((p.fx || {}).behindOvr || 0) + Math.min(((p.fx || {}).behindScale || 0), -ld / 2000), 0) / ps.length * .6;
    v += m < 14 ? (c.early - .4) * 10 : m < 26 ? ((c.fight + c.engage) / 2 - .4) * 9 : (c.late - .4) * 10;
    v += (s.coach - 10) * .2;   // 전술 적합도 보너스는 없다: 전술은 경기 중 판단(교전·오브젝트·운영·목표·시야)으로만 결과에 닿는다
    v += Math.max(-this.SNOW_MAX, Math.min(this.SNOW_MAX, this.lead(g, k) / 1000 * this.SNOW));   // 스노우볼 (실제: 이긴 팀 골드 +1만, 킬 2배)
    v += 6 * ps.filter(p => this.baronOn(g, p)).length / ps.length;   // 바론 버프는 가진 선수만큼
    v += this.dragPow(s);
    if (s.elderUntil > g.t) v += 8;
    return v;
  },
  // 드래곤: 한 마리마다 작은 보너스(종류별), 네 마리째 영혼은 종류에 따라 (화염 · 마공 피해, 대지 보호막 · 버티기, 바다 회복 — 회복은 decide, 바람 이동 속도 — refresh, 화공 버티기)
  //   예전에는 드래곤 하나하나엔 효과가 없고 영혼도 종류와 상관없이 같은 +4였다
  DRAG_FX: { 화염: [1, 5], 대지: [.8, 4], 바다: [.6, 3], 바람: [.6, 3], 마법공학: [.9, 4.5], 화학공학: [.8, 4] },
  dragPow(s) { const fx = d => this.DRAG_FX[d[0]] || [.8, 4]; let v = s.drag.slice(0, 4).reduce((a, d) => a + fx(d)[0], 0); if (s.drag.length >= 4) v += fx(s.drag[3])[1]; return v; },
  soul(g, k, name) { const s = g.side[k]; return s.drag.length >= 4 && s.drag[3][0] === name; },
  win(g, kA, a, b, bonus = 0) { const d = this.tpow(g, kA, a) - this.tpow(g, this.other(kA), b) + (a.length - b.length) * 6 + bonus; return g.r() < 1 / (1 + DMath.exp(-d / 11.5)); },   // 11.5: 실제 강팀·약팀 승률 곡선에 맞춘 값 (tools/validate-engine.md 참고)

  // ---------- 해설 ----------
  // 중계진 (가상 인물): 캐스터 — 장면을 크게 외친다 / 해설 정민 — 차분한 분석 / 해설 태오 — 텐션 높은 리액션
  // 중계진 (별명으로 부르는 가상 캐릭터): 캐스터 한 명 + 해설 둘. 캐스터는 경기마다 진 · 캐슬 중 하나
  //   진 캐스터: 소리를 길게 끄는 큰 외침 ("끝~났습니다!") / 캐슬 캐스터: 빠르고 시원한 진행
  //   왕자 해설(anal): 차분하게 이유를 짚는다 ("~거든요") / 구름 해설(hype): 급박한 순간 "비상!!"을 외친다
  voice(g, who) { return who === 'cast' ? Lines.CREW[(g && g.caster) || Lines.CASTERS[0]] : Lines.CAST[who] || ''; },
  // 캐스터마다 다른 말: { jin, castle } 중 이번 캐스터 것
  // 궁극기 연출: 전장 어디든 합류하는 궁(텔레포트처럼 정신집중 3초) · 멀리서 도망가는 적을 잡는 궁
  ULT_JOIN: ['Shen', 'TwistedFate', 'Galio', 'Pantheon', 'Nocturne', 'Taliyah'],
  ULT_SNIPE: ['Jinx', 'Ezreal', 'Ashe', 'Senna', 'Draven', 'Karthus'],
  rName(p) { const ch = Champions.byId[p.c]; return ((((ch && ch.spells || []).find(s => s.key === 'R') || {}).name) || '궁극기').split('/')[0].trim(); },
  ultReady(g, p) { return !p.dead && !p.recall && !p.tpCh && g.t >= (p.ultAt || 0) && p.lvl >= 6; },
  useUlt(g, p) { p.ultAt = g.t + (this.min(g) < 14 ? 130 : 90); },
  // 같은 문장: 해설(anal)은 한 경기에 한 번, 캐스터 · 리액션은 두 번까지(90초 넘게 떨어져 있을 때만)
  // 해설이 캐스터의 말을 받아 이유를 붙인다 (실제 중계: "맞습니다", "그렇죠"로 받고 "~거든요"로 설명)
  // 대사는 전부 js/lines.js에 있다. line = 그 키의 문장을 말한다, lt = 문장만 받는다
  line(g, key, v) { const who = Lines.voice(g, key), t = Lines.text(g, key, v, who); if (t) { this.say(g, who, t); if (Lines.L[key].who === 'anal') g.lastAn = who; } return t; },
  lt(g, key, v) { return Lines.text(g, key, v); },
  // 비상!!: 경기가 넘어갈 수 있는 위기에서만, 한 경기 두 번까지
  crisis(g, key, v) { if ((g.bisang || 0) >= 2) return; g.bisang = (g.bisang || 0) + 1; this.line(g, key, v); },
  // 왕자 해설이 캐스터 말을 바로 받을 때만 '네, / 그렇죠.'를 붙인다
  reply(g, key, v) { const who = Lines.voice(g, key), t = Lines.text(g, key, v, who); if (!t) return; const last = g.comm[g.comm.length - 1]; this.say(g, who, (who === 'anal' && last && last.who === 'cast' && g.t - last.t <= 2 && g.r() < .4 ? this.pick(g, Lines.REPLY) : '') + t); g.lastAn = who; },
  say(g, who, text) { if (Lines.OFF) return; const S = (g.said ||= {}), n = S[text] || 0, last = (g.saidT ||= {})[text]; if (n >= (who === 'cast' ? 2 : 1) || (last != null && g.t - last < 90)) return; S[text] = n + 1; g.saidT[text] = g.t; g.comm.push({ t: g.t, who, text, by: this.voice(g, who), key: g.ltKey || null }); g.ltKey = null; },   // 같은 문장은 한 경기에 두 번까지
  clock: t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`,
  pick(g, arr) { return arr[Math.floor(g.r() * arr.length)]; },
  cn: p => Champions.byId[p.c].name,
  laneKo: l => ({ top: '탑', mid: '미드', bot: '바텀' })[l],
  // 받침에 맞는 조사 (이/가, 을/를, 과/와, 은/는, 으로/로). 숫자는 읽는 소리, 영문 약칭은 알파벳 이름, 영문 단어는 끝소리로 판정
  // 받침: 0(영)·1(일)·3(삼)·6(육)·7(칠)·8(팔) / L(엘)·M(엠)·N(엔) / 단어 끝 l·m·n·ng. (으)로는 ㄹ 받침이면 '로'
  josa(word, a, b) {
    const w = String(word ?? ''), last = w.slice(-1), ch = w.charCodeAt(w.length - 1), ro = a === '으로';
    let jong = 0, rieul = false;
    if (ch >= 0xAC00 && ch <= 0xD7A3) { jong = (ch - 0xAC00) % 28; rieul = jong === 8; }
    else if (/[0-9]/.test(last)) { jong = '013678'.includes(last) ? 1 : 0; rieul = '178'.includes(last); }
    else if (/[A-Z]/.test(last) && !/[a-z]/.test(w.slice(-2, -1))) { jong = 'LMN'.includes(last) ? 1 : 0; rieul = last === 'L'; }
    else if (/[a-z]/i.test(last)) { jong = /(l|m|n|ng|ck|[aeiou][kptc])$/i.test(w) ? 1 : 0; rieul = /l$/i.test(w); }   // 끝소리: Paduck(덕) · Peanut(넛) · Top(톱)도 받침
    return w + (jong && !(ro && rieul) ? a : b);
  },
  // 오브젝트 · 구조물 기록: 기록 목록(ev)과 화면 알림(feed)에 함께 남긴다
  mark(g, side, kind, icon, txt) { const st = g._stl; if (st) { g._stl = null; txt = `${Sim.josa(st.name, '이', '가')} ${Sim.josa(String(txt).replace(/ 처치/, ''), '을', '를')} 빼앗았습니다!`; } const e = { t: g.t, side, kind, icon, txt, obj: true, steal: !!st };   /* 강타 스틸: 실제 롤처럼 'OOO이(가) 드래곤을 빼앗았습니다!' */ g.ev.push(e); g.feed.push(e); if (this.OBJ_XP[kind]) this.objXp(g, side, kind); if (this.OBJ_XP[kind]) this.bounty(g, side, kind); },
  // 오브젝트 현상금 (실제 역전 장치): 14분 이후 골드가 1000 이상 뒤진 팀이 오브젝트 · 포탑을 잡으면 격차에 비례한 골드를 팀 전체가 나눠 받는다 (최대 팀 합계 1500)
  //   예전에는 없어서 초반에 조금만 앞서도 그대로 이기는 경기가 많았다 (10분에 앞선 팀 승률 86% — 실제 약 70%) — 베타 피드백
  BOUNTY: { drag: .25, herald: .2, baron: .35, grubs: .06, tower: .15 },
  // 맵 장악 (14분 이후): 킬 · 골드로 크게 앞선 팀은 상대 정글 캠프와 사이드 웨이브를 가져가고, 밀리는 팀은 자기 정글도 마음 놓고 못 먹는다.
  //   예전에는 앞선 팀이 뭉쳐 공성하는 동안 밀리는 팀이 포탑 밑에서 CS를 더 먹어, 20킬 이상 앞서도 골드 차이가 적었다 (베타 제보)
  CTL_K: .5, CTL_MAX: .6,
  ctl(g, k) {
    const o = this.other(k), kd = g.side[k].kills - g.side[o].kills, gl = this.lead(g, k) / 1000;
    const x = Math.max(-1, Math.min(1, (kd / 12 + gl / 8) / 2));   // 킬 12 · 골드 8천 차이면 최대
    return Math.max(.35, 1 + x * (x > 0 ? this.CTL_MAX : this.CTL_K * 1.3));
  },
  // 피해량 집계용 최대 체력: 교전 피해는 '상대 최대 체력 대비 비율'로 오가므로, DPM은 그 비율 × 상대의 실제 최대 체력(레벨 · 아이템 반영)으로 센다.
  //   예전에는 1150 + 레벨×105 로 어림해서 1레벨 피해가 약 2배, 체력 아이템을 두른 탱커에게 준 피해는 약 60%로 잡혔다. DMG_K: 전체 눈금 보정
  DMG_K: 1,
  // 10초마다 체력 회복 (최대 체력 대비). LANE_REGEN: 14분 전 라인에 있을 때 더 (체력 재생 · 포션 · 흡혈 — 견제를 주고받고도 라인에 남는다)
  REGEN: .04, LANE_REGEN: 0,   // .02 → .04: 견제 v2로 주고받는 피해가 늘어 (체력 재생 · 흡혈 · 회복 몫)
  hpOf(v) { const s = typeof CStats !== 'undefined' && v.inv && CStats.now(v); return (s ? s.maxHP : 1150 + (v.lvl || 1) * 105) * this.DMG_K; },
  bounty(g, side, kind) {
    if (this.min(g) < 14) return; const lag = -this.lead(g, side); if (lag < 1000) return;
    const v = Math.min(1500, lag * (this.BOUNTY[kind] || 0)); if (v < 100) return;
    const ps = this.alive(g, side); ps.forEach(p => { p.gold += v / Math.max(1, ps.length); });
    if (v >= 400 && g.r() < .6) this.line(g, 'bounty', { t: g.side[side].t.short, v: Math.round(v / 10) * 10 });
  },
  // ---------- 경험치 (레벨) ----------
  // 레벨은 경험치로만 오른다: 근처에서 죽은 미니언 · 정글 캠프 · 킬과 어시스트 · 오브젝트. 가만히 서 있거나 본진에 있으면 오르지 않는다
  //   (예전에는 경기 시간으로 레벨을 정해서 멈춰 있어도 올랐다 — 베타 제보). 실제 레벨별 누적 경험치
  XP: [0, 280, 660, 1140, 1720, 2400, 3180, 4060, 5040, 6120, 7300, 8580, 9960, 11440, 13020, 14700, 16480, 18360],
  XP_K: 1,
  levelOf(xp) { let l = 1; while (l < 18 && xp >= this.XP[l]) l++; return l; },
  gainXp(p, v) { if (!p || p.dead || !(v > 0)) return; if (p.xp == null) p.xp = this.XP[(p.lvl || 1) - 1]; p.xp += v * this.XP_K; const l = this.levelOf(p.xp); if (l > p.lvl) { p.lvl = l; this.refresh && this.refresh(p); } },
  // 미니언 경험치: 근처(10)에 있는 그 팀 챔피언끼리 나눈다 (둘이면 1.3배를 반씩 — 실제처럼 함께 있으면 조금 손해). 귀환 중 · 본진에 있으면 못 받는다
  minionXp(g, k, at, dn, m) {
    const ps = g.pl.filter(p => p.side === k && !p.dead && !p.recall && !p.tpCh && this.dist(p.pos, at) <= 10); if (!ps.length) return;
    const tot = dn * (49 + m * .45) * (ps.length === 1 ? 1 : ps.length === 2 ? 1.3 : 1.5);
    ps.forEach(p => this.gainXp(p, tot / ps.length));
  },
  OBJ_XP: { drag: 220, grubs: 60, herald: 320, baron: 450 },
  objXp(g, side, kind) { const at = Rift.pos(this.PIT[kind]); g.pl.filter(p => p.side === side && !p.dead && this.dist(p.pos, at) <= 25).forEach(p => this.gainXp(p, this.OBJ_XP[kind] + this.min(g) * 6)); },

  // ---------- 상점: 재료부터 사서 완성한다 · 와드 · 장신구 ----------
  free(p) { return p.gold - p.spent; },
  has(p, n) { return p.inv.some(i => i.n === n); },
  owned(p, it, pool = [...p.inv]) {
    const got = [];
    (it.from || []).forEach(n => { const i = pool.findIndex(x => x.n === n); if (i >= 0) got.push(pool.splice(i, 1)[0]); else { const sub = Stats.it(n); if (sub) got.push(...this.owned(p, sub, pool)); } });
    return got;
  },
  nextPart(p, it, money, pool = [...p.inv]) {
    let best = null;
    (it.from || []).forEach(n => {
      const i = pool.findIndex(x => x.n === n);
      if (i >= 0) { pool.splice(i, 1); return; }
      const sub = Stats.it(n); if (!sub) return;
      const need = sub.gold - this.owned(p, sub, [...pool]).reduce((a, x) => a + x.gold, 0);
      if (need <= money && (!best || sub.gold > best.it.gold)) best = { it: sub, need };
      else if (!best) { const deeper = this.nextPart(p, sub, money, pool); if (deeper) best = deeper; }
    });
    return best;
  },
  slots(p) { return p.inv.length + (p.wards ? 1 : 0); },
  buy(p, it, cost, remove = []) { remove.forEach(x => { const i = p.inv.indexOf(x); if (i >= 0) p.inv.splice(i, 1); }); p.inv.push(it); p.spent += cost; },
  shop(g, p) {
    const b = p.build, m = this.min(g);
    if (!p.trinket) p.trinket = Stats.it('Stealth Ward');
    if (p.role === 'SUP' && m >= 4 && b.trinket) p.trinket = b.trinket;
    if (!p.inv.length && b.start && !p.smite2 && this.free(p) >= b.start.gold) this.buy(p, b.start, b.start.gold);
    // 시작 아이템 정리: 라이너는 핵심 아이템 3개쯤에서 도란 · 인장류를 판다 (칸이 차기 전에도)
    if (p.role !== 'JGL' && p.role !== 'SUP' && b.start && this.has(p, b.start.n) && p.inv.filter(x => x.gold >= 2000 && !x.boots).length >= 3) { const st = p.inv.find(x => x.n === b.start.n); p.inv.splice(p.inv.indexOf(st), 1); p.spent -= Math.round(st.gold * .4); }
    if (p.role === 'SUP' && b.sup && m >= 7 && b.start && this.has(p, b.start.n)) { const i = p.inv.findIndex(x => x.n === b.start.n); p.inv[i] = b.sup; }
    const wmax = ['SUP', 'JGL'].includes(p.role) ? 2 : g.t > 300 ? 1 : 0;
    while (p.wards < wmax && this.free(p) >= 75) { p.wards++; p.spent += 75; }
    for (let guard = 0; guard < 10; guard++) {
      const target = b.core.find(it => !this.has(p, it.n)); if (!target) break;
      const parts = this.owned(p, target), cost = target.gold - parts.reduce((a, x) => a + x.gold, 0);
      if (this.free(p) >= cost) {
        if (this.slots(p) - parts.length >= 6) { const sell = p.inv.find(x => x === b.start && p.role !== 'JGL' && p.role !== 'SUP') || null; if (sell) { p.inv.splice(p.inv.indexOf(sell), 1); p.spent -= Math.round(sell.gold * .4); } else break; }
        this.buy(p, target, cost, parts);
        // (3코어 완성 멘트는 귀환 뒤 아이템 완성 해설이 맡는다 — 같은 순간에 두 번 나오던 문제)
        continue;
      }
      const part = this.nextPart(p, target, this.free(p));
      if (!part || this.slots(p) >= 6) break;
      this.buy(p, part.it, part.need, this.owned(p, part.it));
    }
  },

  // ---------- 처치 · 교전 ----------
  kill(g, killer, victim, assists = [], far = false) {
    if (victim.dead) return;
    if (this.audit && !far && this.dist(killer.pos, victim.pos) > 22) this.audit.push(`${this.clock(g.t)} 먼 거리 처치 ${killer.name}(${killer.pos.map(Math.round)}) → ${victim.name}(${victim.pos.map(Math.round)})`);
    const first = !g.kills.length;
    victim.baronUntil = 0;   // 죽으면 바론 버프가 사라진다
    if (g.v3) Sim3.buffDrop(g, killer, victim);   // 레드 · 블루는 처치한 쪽으로
    victim.dead = g.t + Math.round(g.v3 ? Sim3.respawn(g, victim) : 8 + this.min(g) * 1.3); victim.d++; victim.hp = 0; victim.recall = 0; victim.jq = []; victim.tpCh = null; victim.hold = null; victim.fled = 0;
    // 처치 골드 (실제 규칙): 300 + 현상금(2킬 이상 앞서 있던 상대부터, 최대 700) + 첫 킬 100. 어시스트는 150을 나눠 갖는다 (예전에는 한 명당 120이라 초반 골드가 실제의 약 2배로 벌어졌다 — 베타 피드백)
    killer.k++; killer.gold += 300 + Math.min(700, Math.max(0, victim.k - victim.d - 1) * 100) + (first ? 100 : 0);
    { const as = assists.filter(a => a !== killer && !a.dead); as.forEach(a => { a.a++; a.gold += Math.max(50, 150 / as.length); }); }
    { const kx = 90 + victim.lvl * 28 + Math.max(0, victim.lvl - killer.lvl) * 35, as = assists.filter(a => a !== killer && !a.dead); this.gainXp(killer, kx); as.forEach(a => this.gainXp(a, kx * .55 / Math.max(1, as.length) + 25)); }   // 처치 경험치 (레벨이 높은 상대일수록)
    g.side[killer.side].kills++;
    g.kills.push({ t: g.t, k: killer, v: victim, at: [...victim.pos] });
    g.feed.push({ t: g.t, killer, victim, first });
    if (first) this.line(g, 'firstBlood', { k: killer.name, v: victim.name, t: g.side[killer.side].t.short });
  },
  pickKiller(g, ps) {
    const w = ps.map(p => ({ p, w: ({ MID: 1.3, BOT: 1.5, JGL: 1.1, TOP: 1, SUP: .35 }[p.role]) * (1 + p.st.pick * .5 + p.st.early * .2) }));
    let x = g.r() * w.reduce((a, o) => a + o.w, 0);
    for (const o of w) { x -= o.w; if (x <= 0) return o.p; }
    return w[0].p;
  },
  // 그 자리 근처(radius)에 실제로 있는 선수끼리만 싸운다. 큰 싸움에는 텔레포트가 있는 선수가 날아올 수 있다
  // 합류 반경: 교전 합류(미드·원딜 join)는 +8, 탑 소규모 교전(skirm)은 강가 쪽 싸움에 +6
  joinR(p, at, r) { return r + (p.tac === 'join' ? 8 : p.tac === 'skirm' && p.role === 'TOP' && Rift.proj('top', at).d > 6 ? 6 : 0); },
  // 벽을 돌아서라도 r 안쪽 거리로 닿을 수 있나 (벽 건너편에 있는 선수는 그 자리에 '있는' 게 아니다)
  reach(a, b, r) { return Rift.los(a, b) || Rift.wdist(a, b) <= r * 1.5; },
  // 교전 시작: 그 자리 근처(radius)에 실제로 있는 선수끼리. 결과는 정하지 않는다 — 매초 체력을 주고받으며(fightTick) 정해진다.
  // 큰 싸움에는 텔레포트가 있는 선수가 정신집중(4초) 뒤 합류할 수 있다
  fightAt(g, at, radius, opt = {}) {
    const pick = k => this.alive(g, k).filter(p => !p.recall && !p.tpCh && !p.fled && this.dist(p.pos, at) <= this.joinR(p, at, radius) && this.reach(p.pos, at, this.joinR(p, at, radius)));
    const A = pick('B'), Bp = pick('R');
    if (!A.length || !Bp.length) return null;
    if (g.fights.some(f => this.dist(f.at, at) < 12)) return null;        // 이미 근처에서 싸우는 중
    if (A.length + Bp.length >= 5 && this.min(g) >= 4) ['B', 'R'].forEach(k => this.alive(g, k).filter(p => p.tp && g.t >= p.tpReady && this.dist(p.pos, at) > 40 && !p.recall && !p.tpCh && g.r() < .55).forEach(p => {
      this.teleport(g, p, this.toward(at, k, 6));
      this.line(g, 'tp', { p: p.name });
    }));
    // 전장 어디든 합류하는 궁극기 (쉔 · 트페 · 갈리오 · 판테온 · 녹턴 · 탈리야)
    if (A.length + Bp.length >= 4) g.pl.filter(p => this.ULT_JOIN.includes(p.c) && this.ultReady(g, p) && !A.includes(p) && !Bp.includes(p) && this.dist(p.pos, at) > 30 && g.r() < .5).forEach(p => {
      const to = this.toward(at, p.side, 4); this.useUlt(g, p);
      g.fx.push({ type: 'tp', side: p.side, at: to, from: [...p.pos], t: g.t, dur: 3, c: p.c, name: this.rName(p) }); p.tpCh = { to, at: g.t + 3 }; p.hold = null;
      if (p.c === 'Nocturne') g.fx.push({ type: 'dark', side: p.side, at: to, t: g.t, dur: 4 });   // 녹턴 궁: 상대 시야가 어두워진다
      this.line(g, 'globalUlt', { p: p.name, u: this.rName(p) });
    });
    let bonus = opt.bonus ? (opt.bonus.side === 'B' ? opt.bonus.v : -opt.bonus.v) : 0;
    // 자기 포탑 근처에서 싸우는 쪽이 유리하다
    // (포탑은 실제로 쏘니까 보정은 작게, 억제기 · 넥서스 앞은 예전대로)
    ['B', 'R'].forEach(k => { const near = ['top', 'mid', 'bot'].map(l => this.structOf(g, k, l)).filter(st => st.kind !== 'nexus' && this.dist(st.pos, at) < 12); if (near.length) bonus += (near.some(st => st.kind === 'inhib') ? 6 : 3) * (k === 'B' ? 1 : -1); });
    // 포탑 다이브: 상대가 포탑 밑에 있으면 충분히 유리할 때만 들어간다. 못 들어가는데 상대가 전부 포탑 밑이면 싸움이 안 난다
    const dv = {}, mF = this.min(g);
    for (const k of ['B', 'R']) {
      const us = k === 'B' ? A : Bp, foes = k === 'B' ? Bp : A, o = this.other(k), under = foes.filter(q => this.danger(g, k, q.pos));
      if (!under.length && !this.danger(g, k, at)) { dv[k] = false; continue; }
      const d = this.tpow(g, k, us) - this.tpow(g, o, foes) + (us.length - foes.length) * 6 + (k === 'B' ? bonus : -bonus);
      dv[k] = opt.dive === k || (mF >= 3 && 1 / (1 + DMath.exp(-d / 11.5)) > this.DIVE_P + ({ safe: .1, norm: 0, aggr: -.1 })[g.side[k].ins.aggr]);
      if (!dv[k] && under.length === foes.length && opt.dive !== o) return null;
    }
    g.calm = g.t + 40;
    const f = { id: ++g.fid, at: [...at], r: radius + 4, t0: g.t, bonus, where: opt.where || null, onEnd: opt.onEnd || null, kills: { B: 0, R: 0 }, size: A.length + Bp.length, mem: new Set([...A, ...Bp]), dmg: new Map(), quiet: 0, dive: dv };
    this.form(g, f, [...A, ...Bp]);
    g.fights.push(f);
    g.fx.push({ type: 'fight', at, t: g.t, side: null, dur: 6 });
    f.n0 = { B: A.length, R: Bp.length }; f.lead0 = this.lead(g, 'B');
    if (f.size >= 5) this.sayOpen(g, f, A, Bp);
    return f;
  },
  // 교전 1초: 사거리(7) 안의 상대를 친다. 팀 힘(조합·골드·버프·코치·전술·컨디션: tpow)은 피해 배율로, 개인 실력은 개인 배율로.
  // 체력이 낮고 밀리면 빠진다(뒤쫓기면 맞으면서). 체력이 0이 되면 마지막에 때린 선수가 처치, 피해를 준 선수는 어시스트.
  OFFWAVE: .5, MEET: .09, DEF: 1, BASE_DIVE: .22, FIGHT_K: .135, FIGHT_S: 26, RANGE: 7, SNOW: .25, SNOW_MAX: 4,   // SNOW: 골드 1천 차이당 전투력
  TANK: { TOP: .8, JGL: .85, MID: 1.08, BOT: 1.18, SUP: .9 },
  // 챔피언 유형별 한타 행동: 사거리(맵 %) · 주는 피해 · 받는 피해 · 붙는 속도(돌진기)
  //   tank 앞라인·이니시(먼저 들어가 가까운 적과 부딪힌다) / bruiser 브루저(앞라인 뒤를 따라 붙는다) / dive 암살·돌진(옆으로 돌아 딜러를 문다)
  //   adc 원딜(사거리 끝에서 가까운 적부터, 붙으면 물러난다) / mage 메이지 / arti 포킹(가장 멀리서) / ench 보호형 서폿(우리 딜러 곁)
  KIND: { tank: { rng: 4.5, deal: .75, take: .72, dash: 1.3 }, bruiser: { rng: 4.5, deal: .95, take: .88, dash: 1.2 }, dive: { rng: 4.5, deal: 1.2, take: 1, dash: 1.5 },
    adc: { rng: 7.5, deal: 1.25, take: 1.18, dash: 1 }, mage: { rng: 8, deal: 1.1, take: 1.1, dash: 1 }, arti: { rng: 10, deal: 1, take: 1.15, dash: 1 }, ench: { rng: 7, deal: .5, take: 1, dash: 1 } },
  KIND_KO: { tank: '앞라인', bruiser: '브루저', dive: '암살·돌진', adc: '원거리 딜러', mage: '메이지', arti: '포킹', ench: '보호' },
  kindOf(p) {
    const ch = Champions.byId[p.c] || {}, R = ch.roles || [], has = (...a) => a.some(x => R.includes(x)), melee = ch.attackType !== 'RANGED';
    if (!melee && (has('ENCHANTER') || (p.role === 'SUP' && p.st.peel >= .6 && !has('VANGUARD', 'WARDEN')))) return 'ench';
    if (melee && (has('VANGUARD', 'WARDEN') || (has('TANK') && !has('ASSASSIN')) || p.st.engage >= .9)) return 'tank';
    if (melee && has('ASSASSIN', 'DIVER', 'SKIRMISHER')) return 'dive';
    if (melee) return 'bruiser';
    if (has('MARKSMAN') && p.role !== 'SUP') return 'adc';
    if (has('ARTILLERY') || p.st.poke >= .9) return 'arti';
    return 'mage';
  },
  isCarry: p => p.kind === 'adc' || p.kind === 'mage' || p.kind === 'arti',
  // 한타 진형: 매초 유형에 맞는 자리를 정한다 (이동은 walk가 벽을 피해 간다)
  form(g, f, live) {
    const D = this.dist, cen = ps => [ps.reduce((a, p) => a + p.pos[0], 0) / ps.length, ps.reduce((a, p) => a + p.pos[1], 0) / ps.length];
    const unit = (a, b) => { const d = D(a, b) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
    ['B', 'R'].forEach(k => {
      const us = live.filter(p => p.side === k), foes = live.filter(p => p.side !== k); if (!us.length) return;
      if (!foes.length) { us.forEach(p => { p.hold = { to: g.v3 ? [...p.pos] : this.clampP([f.at[0] + p.off[0], f.at[1] + p.off[1]]), until: g.t + (g.v3 ? 1 : 2) }; }); return; }   // v3: 적이 다 빠지면 싸움 한가운데로 되돌아가지 않고 그 자리에서 잠깐 멈춘다
      const O = cen(us), E = cen(foes), u = unit(O, E), front = us.some(p => p.kind === 'tank' || p.kind === 'bruiser'), taken = [];
      us.forEach((p, i) => {
        // 가장 가까운 적. 방금 보던 적이 비슷하게 가까우면 그대로 본다 (매초 대상이 바뀌며 좌우로 떨지 않게)
        let nf = foes.slice().sort((a, b) => D(a.pos, p.pos) - D(b.pos, p.pos))[0]; if (p.ft && p.ft !== nf && foes.includes(p.ft) && D(p.ft.pos, p.pos) < D(nf.pos, p.pos) + 2) nf = p.ft; p.ft = nf;
        const dn = D(nf.pos, p.pos), K = this.KIND[p.kind];
        // 대상에게 gap만큼 붙는다. 이미 그쯤 붙어 있으면 그 자리를 지킨다 (대상이 한 발 움직일 때마다 앞뒤로 떨지 않게)
        // 근접은 평타 사거리 안쪽에 붙는다
        const stick = (t, gap) => { if (p.rng < 5) gap = Math.min(gap, p.rng - .8); const d0 = D(t.pos, p.pos); if (d0 > gap - 1.4 && d0 < (p.rng < 5 ? p.rng - .3 : gap + .6)) return p.pos; const v = unit(t.pos, p.pos); return [t.pos[0] + v[0] * gap, t.pos[1] + v[1] * gap]; };
        let to;
        if (!Rift.los(p.pos, nf.pos)) to = nf.pos;   // 벽에 가려 있으면 돌아서 들어간다 (둥지는 입구로)
        else if (p.kind === 'tank' || p.kind === 'bruiser') {
          // 앞라인: 가장 가까운 적에게 붙는다. 브루저는 앞라인이 있으면 한 박자 늦게
          to = p.kind === 'bruiser' && front && us.some(q => q.kind === 'tank') && g.t - f.t0 < 2 ? [O[0] + u[0] * 2, O[1] + u[1] * 2] : stick(nf, 3.2);
        } else if (p.kind === 'dive') {
          // 암살·돌진: 앞라인이 부딪히는 동안 옆으로 돌고, 그다음 상대 딜러에게
          let tg = foes.filter(q => this.isCarry(q) || q.kind === 'ench').sort((a, b) => (a.hp - b.hp) + (D(a.pos, p.pos) - D(b.pos, p.pos)) * .03)[0] || nf; if (p.dt && foes.includes(p.dt) && p.dt.hp < tg.hp + .25) tg = p.dt; p.dt = tg;   // 물던 대상을 계속 문다
          if (front && foes.length >= 2 && g.t - f.t0 < 3) { const sg = (g.pl.indexOf(p) % 2 ? 1 : -1); to = [E[0] - u[1] * 6 * sg - u[0] * 1, E[1] + u[0] * 6 * sg - u[1] * 1]; p.flank = f.id; }
          else to = stick(tg, 3.2);
        } else if (p.kind === 'ench') {
          // 보호: 우리 딜러 바로 뒤
          const c = us.filter(q => q !== p && this.isCarry(q)).sort((a, b) => (a.kind === 'adc' ? 0 : 1) - (b.kind === 'adc' ? 0 : 1) || a.hp - b.hp)[0] || us.filter(q => q !== p).sort((a, b) => a.hp - b.hp)[0];
          to = c ? [c.pos[0] - u[0] * 2 + u[1] * 2.4, c.pos[1] - u[1] * 2 - u[0] * 2.4] : stick(nf, p.rng - .8);
        } else {
          // 원거리 딜러: 사거리 끝을 유지한다. 근접이 붙으면 뒤로 빠지면서 친다
          const th = foes.filter(q => q.rng < 5 && D(q.pos, p.pos) < 5.5).sort((a, b) => D(a.pos, p.pos) - D(b.pos, p.pos))[0];
          if (th) { const v = unit(th.pos, p.pos); to = [p.pos[0] + v[0] * 2.4 - u[0] * 1.2, p.pos[1] + v[1] * 2.4 - u[1] * 1.2]; }
          else if (dn > p.rng - .5) to = stick(nf, p.rng - .8);
          else to = [p.pos[0] + u[1] * DMath.sin((g.t + i * 3) / 2) * .8, p.pos[1] - u[0] * DMath.sin((g.t + i * 3) / 2) * .8];
        }
        // 같은 팀끼리 겹쳐 서지 않는다 (3 이상 벌린다)
        for (let n = 0; n < 3; n++) for (const q of taken) { const d = D(to, q); if (d < 3) { const v = d > .05 ? [(to[0] - q[0]) / d, (to[1] - q[1]) / d] : [-u[1] * (i % 2 ? 1 : -1), u[0] * (i % 2 ? 1 : -1)]; to = [q[0] + v[0] * 3, q[1] + v[1] * 3]; } }
        taken.push(to);
        to = this.clampP(to); if (p.hold && p.fmt === f.id && D(p.hold.to, to) < 1.2) to = p.hold.to;   // 조금 바뀐 자리는 무시 (잔떨림)
        p.fmt = f.id; p.hold = { to, until: g.t + 2 }; p.dash = g.t + 1;
        if (f.dive && f.dive[k] && !(p.noDive > g.t)) p.dive = g.t + 2;   // 다이브를 결정한 싸움에서만 포탑 사거리 안으로
      });
    });
  },
  fightTick(g) {
    if (!g.fights.length) return;
    const m = this.min(g);
    g.fights.forEach(f => {
      // 참가자: 근처에 있는 살아 있는 선수 (도망 중이 아닌)
      g.pl.forEach(p => { if (!f.mem.has(p) && !p.dead && !p.recall && !p.tpCh && !p.fled && this.dist(p.pos, f.at) <= f.r && this.reach(p.pos, f.at, f.r)) f.mem.add(p); });
      const mem = [...f.mem].filter(p => !p.dead && !p.recall && !p.tpCh && this.dist(p.pos, f.at) <= f.r + 6);
      f.mem = new Set(mem);
      const side = k => mem.filter(p => p.side === k && !p.fled);
      const B = side('B'), R = side('R');
      // 추격: 한쪽이 모두 빠졌는데 체력이 바닥난 채 도망가는 상대가 가까우면, 성한 쪽이 잠깐(4초) 쫓아가 마무리를 노린다
      //  (예전에는 상대가 빠지는 순간 싸움이 끝나 이긴 쪽도 제자리로 돌아가서, 둘 다 뒤로 빠지는 것처럼 보였다)
      let chase = null;
      if ((!B.length || !R.length) && (B.length || R.length) && g.t - f.t0 <= 24 && this.CHASE !== false) {
        const k = B.length ? 'B' : 'R', hunters = (k === 'B' ? B : R).filter(p => p.hp > .25);
        const prey = g.pl.filter(q => q.side !== k && q.fled === f.id && !q.dead && !q.recall && q.hp < .25 && hunters.some(p => this.dist(p.pos, q.pos) < p.rng + 6 && Rift.los(p.pos, q.pos)));
        if (hunters.length && prey.length && g.t - (f.chase ||= g.t) <= 4) chase = { k, hunters, prey };
      }
      if (!chase && (!B.length || !R.length || g.t - f.t0 > 20)) { f.quiet++; if (f.quiet >= 2 || g.t - f.t0 > 20) f.done = true; return; }
      f.quiet = 0;
      if (chase) chase.hunters.forEach(p => { const t = chase.prey.slice().sort((a, b) => (a.hp - b.hp) + (this.dist(a.pos, p.pos) - this.dist(b.pos, p.pos)) * .05)[0]; p.hold = { to: this.clampP(t.pos), until: g.t + 2 }; p.dash = g.t + 1; });
      const Bp = B.length ? B : chase ? chase.prey : B, Rp = R.length ? R : chase ? chase.prey : R;
      const d = this.tpow(g, 'B', Bp) - this.tpow(g, 'R', Rp) + f.bonus, mult = { B: DMath.exp(d / (2 * this.FIGHT_S)), R: DMath.exp(-d / (2 * this.FIGHT_S)) };
      const avg = (ps) => ps.length ? ps.reduce((a, p) => a + this.ppow(p, m), 0) / ps.length : 0, av = { B: avg(Bp), R: avg(Rp) };
      const early = m < 10 ? .7 : m < 18 ? .9 : 1;                     // 초반은 피해가 낮다 (레벨·아이템)
      const hits = [];
      [...B, ...R].forEach(a => {
        if ((a.cc || 0) > g.t) return;                                   // 기절 · 에어본 · 제압 중에는 못 친다
        const KA = this.KIND[a.kind], near = q => Math.max(0, (a.rng - this.dist(q.pos, a.pos)) / a.rng);
        const reach = a.rng < 5 ? a.rng + 1.6 : a.rng;   // 근접: 1초(실제 약 2초) 동안 따라붙어 치는 거리까지
        const foes = g.pl.filter(q => q.side !== a.side && !q.dead && !q.recall && !q.tpCh && this.dist(q.pos, a.pos) <= reach && (f.mem.has(q) || q.fled === f.id) && Rift.los(a.pos, q.pos));   // 벽 너머로는 못 친다
        if (!foes.length) return;
        // 대상: 체력이 낮고 몸이 약한 쪽을 노린다 (가끔 앞라인)
        // 대상: 한타 목표 지시 — 딜러 노리기(원딜·미드) / 앞라인부터(가까운 적) / 보호(평소대로)
        const tg = g.side[a.side].ins.target, carry = q => q.role === 'BOT' || q.role === 'MID';
        // 유형별 대상: 앞라인·원딜은 가까운 적부터, 암살자는 딜러, 메이지는 약한 쪽
        const kf = q => a.kind === 'tank' ? .5 + near(q) * 1.5 : a.kind === 'bruiser' ? .8 + near(q) * .7 : a.kind === 'dive' ? (this.isCarry(q) || q.kind === 'ench' ? 1.7 : .7) : a.kind === 'adc' ? .7 + near(q) : a.kind === 'ench' ? .6 + near(q) : 1;
        const v = foes.map(q => ({ q, w: (1.4 - q.hp) * this.KIND[q.kind].take * kf(q) * (q.fled ? .6 : 1) * (tg === 'carry' ? (carry(q) ? 1.6 : .75) : tg === 'front' ? (carry(q) ? .8 : 1.25) + near(q) * .5 : 1) + g.r() * .5 })).sort((x, y) => y.w - x.w)[0].q;
        // 보호 지시: 우리 딜러가 받는 피해가 줄고, 대신 우리 딜은 조금 준다
        const peel = (g.side[v.side].ins.target === 'peel' && carry(v) ? .8 : 1) * (tg === 'peel' ? .93 : 1);
        // 특성: 받는 피해(살신성인 ↑ · 불사대마왕 · 빛나는 왕관 ↓) · 주는 피해(온신) · 마무리(킬 캐치) · 퍼블 · 아기 고양이 · 인간 넥서스 · 살신성인 팀 효과
        const af = a.fx || {}, vf = v.fx || {}, kit = v.role === 'BOT' && g.pl.some(q => q.side === v.side && q.role === 'SUP' && !q.dead && (q.fx || {}).adcGuard && this.dist(q.pos, v.pos) < 8);
        const tfx = (af.dmg || 1) * (af.finish && v.hp < .35 ? af.finish : 1) * (af.firstBlood && !g.kills.length ? af.firstBlood : 1) * (vf.takeDmg || 1) * (kit ? .88 : 1) * (vf.lateGuard && m >= 25 ? vf.lateGuard : 1)
          * (mem.some(q => q.side === a.side && (q.fx || {}).teamDmg) ? 1.03 : 1);
        const guard = mem.some(q => q.side === v.side && q !== v && q.kind === 'ench' && !q.dead && this.dist(q.pos, v.pos) < 6) ? .9 : 1;   // 보호형 서폿 곁에서는 덜 아프다
        const sh = typeof CStats !== 'undefined' ? CStats.hit(a, v) : null, base = sh != null ? sh * this.STAT_K : KA.deal * early * this.KIND[v.kind].take;   // 챔피언 스탯 피해 (없으면 유형 배율)
        const dmg = tfx * peel * guard * this.FIGHT_K * base * mult[a.side] * (1 + (this.ppow(a, m) - av[a.side]) / 40) * (.75 + g.r() * .5) * (v.fled ? .55 : 1) * (v.role === 'JGL' ? this.JGL_TAKE : 1) * (typeof Kits !== 'undefined' ? Kits.mul(g, a, v) : 1);
        hits.push([a, v, dmg]); a.hitTo = v; a.hitAt = g.t;   // 중계 화면의 공격선
      });
      hits.forEach(([a, v, dmg]) => {
        if (v.dead) return;
        // 보호막이 먼저 받는다
        if (v.sh && v.sh.until > g.t && v.sh.v > 0) { const ab = Math.min(v.sh.v, dmg); v.sh.v -= ab; dmg -= ab; if (dmg <= 0) return; }
        if (v.hp - dmg <= 0 && (v.fx || {}).edge) { if (v.edgeF !== f.id) { v.edgeF = f.id; v.edgeN = 0; } if (v.edgeN < 2 && g.r() < v.fx.edge) { v.edgeN++; dmg = Math.max(0, v.hp - (.02 + g.r() * .05)); if (!g.edgeSaid || g.t - g.edgeSaid > 25) { g.edgeSaid = g.t; Sim.line(g, 'edge', { p: v.name }); } } }   // 줄타기 생존 (도사): 죽을 피해를 한 싸움에 두 번까지 체력 몇 %로 버틴다
        v.hp -= dmg; a.dmg = (a.dmg || 0) + dmg * this.hpOf(v);   // 챔피언에게 준 피해 (DPM)
        if (v.hp > 0 && v.hp < .2 && g.side[a.side].elderUntil > g.t) { v.hp = 0; if (!g.elderSaid || g.t - g.elderSaid > 20) { g.elderSaid = g.t; this.line(g, 'elderExec', { p: v.name }); } }   // 장로: 체력 20% 아래는 처형
        // 큰 싸움에서 우리 딜러가 죽기 직전: 실제 중계처럼 이름을 반복해서 외친다 (한 싸움에 한 번)
        if (!f.dang && f.size >= 6 && v.hp > 0 && v.hp < .25 && this.isCarry(v) && v.role !== 'SUP' && v.fled !== f.id) { f.dang = v; this.line(g, 'danger', { p: v.name }); }
        if (typeof Kits !== 'undefined') Kits.vamp(g, a, v, dmg);        // 총공세 크산테 모든 피해 흡혈 20%
        const ctb = f.dmg.get(v) || new Map(); ctb.set(a, (ctb.get(a) || 0) + dmg); f.dmg.set(v, ctb); v.lastHit = a; v.lastHitT = g.t;
        if (v.hp <= 0) {
          // 킬 주인: 그 싸움에서 이 상대에게 준 피해(스킬 포함) 비중대로 (예전에는 막타만 봐서 꾸준히 때리는 원딜이 킬을 42%나 가져가고, 스킬로 터뜨린 미드는 16%였다)
          { const L = [...ctb.entries()].filter(([x]) => !x.dead && x.side === a.side), w = ([x, d]) => DMath.pow(d, 1.2) * (this.KILL_CR[x.kind] || 1), tot = L.reduce((s, e) => s + w(e), 0); if (tot > 0) { let r = g.r() * tot; for (const e of L) { r -= w(e); if (r <= 0) { a = e[0]; break; } } } }   // 암살자 · 메이지는 마무리를 잘 가져가고 원딜 · 탱커는 덜 (실제 킬 비중: 원딜 약 33% · 미드 약 25%)
          const helpers = [...ctb.keys()].filter(x => x !== a && !x.dead);
          this.kill(g, a, v, helpers); f.kills[a.side]++; (f.kb ||= new Map()).set(a, (f.kb.get(a) || 0) + 1);
          if (f.size >= 5 && f.kills.B + f.kills.R === 1 && this.isCarry(v) && v.role !== 'SUP' && g.t - (g.cutT || -999) > 240 && (g.cutT = g.t)) this.line(g, 'cutFirst', { p: v.name });
          if (a.kind === 'dive' && a.flank === f.id && this.isCarry(v) && f.size >= 5 && g.r() < .7) this.line(g, 'flank', { a: a.name, v: v.name });
        }
      });
      // 후퇴: 체력이 낮고 밀리면 (숫자 · 남은 체력)
      const thr0 = m < 10 ? .45 : m < 20 ? .35 : .3, AGR = { safe: .08, norm: 0, aggr: -.07 };
      // 양 팀이 같은 순간을 보고 동시에 판단한다 (먼저 판단한 쪽이 불리해지지 않게)
      const snap = { B: B.filter(x => !x.dead), R: R.filter(x => !x.dead) }, hpS = k => snap[k].reduce((a, x) => a + x.hp, 0);
      const go = [...snap.B, ...snap.R].filter(p => { const o = this.other(p.side), thr = thr0 + AGR[g.side[p.side].ins.aggr]; return p.hp < thr && (snap[p.side].length < snap[o].length || hpS(p.side) < hpS(o) * .85 || p.hp < .12) && g.r() < .7; });
      // 팀 단위 후퇴: 이 싸움에서 둘 이상 잘렸고 숫자에서 밀리면 남은 팀원도 빠진다 (실제 한타는 끝까지 다 죽지 않는다)
      ['B', 'R'].forEach(k => { const o = this.other(k); if (f.kills[o] >= 2 && snap[k].length < snap[o].length) snap[k].forEach(p => { if (!go.includes(p) && g.r() < .75) go.push(p); }); });
      go.forEach(p => { p.fled = f.id; this.retreat(g, p, 18); });
      // 멀리서 잡는 궁극기 (징크스 · 이즈리얼 · 애쉬 · 세나 · 드레이븐 · 카서스): 체력이 바닥난 채 도망가는 적
      g.pl.filter(v => v.fled === f.id && !v.dead && v.hp < .22).forEach(v => {
        const s = g.pl.find(p => p.side !== v.side && this.ULT_SNIPE.includes(p.c) && this.ultReady(g, p));
        if (!s || g.r() > .3) return;
        g.fx.push({ type: 'beam', side: s.side, from: [...s.pos], at: [...v.pos], t: g.t, dur: 1.6, c: s.c, name: this.rName(s) });   // 맵을 가로지르는 궁
        this.useUlt(g, s); this.kill(g, s, v, [], true); f.kills[s.side]++;
        (g.t - ((g.ufT ||= {})[s.name] ?? -999) > 150 && (g.ufT[s.name] = g.t, this.line(g, 'ultFinish', { s: s.name, u: this.rName(s), v: v.name })));
      });
      // 서로 붙어 있도록 중심을 참가자 쪽으로
      const live = mem.filter(p => !p.dead && !p.fled);
      if (live.length) f.at = [live.reduce((a, p) => a + p.pos[0], 0) / live.length, live.reduce((a, p) => a + p.pos[1], 0) / live.length];
      if (typeof Skills !== 'undefined') Skills.cast(g, f, mem);   // 스킬 연출 (결과에는 영향 없음)
      if (!chase) this.form(g, f, live);
    });
    g.fights.filter(f => f.done).forEach(f => this.fightEnd(g, f));
    g.fights = g.fights.filter(f => !f.done);
  },
  // ---------- 설명하는 해설: 엔진이 아는 사실(인원 · 텔레포트 · 골드 · 조합 · 시야)을 말로 풀어 준다 ----------
  // 한타가 열릴 때: 누가 먼저 들어가나, 인원이 왜 다른가
  sayOpen(g, f, A, Bp) {
    const where = f.where ? f.where + '에서 ' : '', all = [...A, ...Bp], E = k => { const ps = k === 'B' ? Bp : A; return [ps.reduce((a, p) => a + p.pos[0], 0) / ps.length, ps.reduce((a, p) => a + p.pos[1], 0) / ps.length]; };
    const ini = all.filter(p => p.kind === 'tank' || p.kind === 'dive').sort((a, b) => this.dist(a.pos, E(a.side)) - this.dist(b.pos, E(b.side)))[0];
    const nm = f.size >= 7 ? '한타가' : '교전이';
    const cn = ini && this.cn(ini);
    (ini ? this.line(g, 'fightOpen', { where, nm: nm.slice(0, 2), p: ini.name }) : this.line(g, 'fightPoke', { where }));
    if (A.length === Bp.length || Math.max(A.length, Bp.length) < 4) return;   // 3대2 같은 작은 싸움은 인원 설명을 하지 않는다
    const big = A.length > Bp.length ? 'B' : 'R', small = this.other(big), ins = small === 'B' ? A : Bp;
    const ms = g.pl.filter(p => p.side === small && !ins.includes(p));
    if (ms.length && g.r() < .55 && g.t - (g.outT ?? -999) > 120 && (g.outT = g.t)) this.reply(g, 'outnumber', { big: g.side[big].t.short, small: g.side[small].t.short, n1: Math.max(A.length, Bp.length), n2: Math.min(A.length, Bp.length), miss: ms.map(p => p.name).join(' · ') });
  },
  // 한타가 끝난 뒤: 왜 이겼나 (인원 · 골드 · 조합 · 앞라인)
  sayWhy(g, f, res) {
    if (f.size < 5 || res.n + res.t < 2 || res.n <= res.t || !f.n0) return;   // 맞교환엔 '이긴 이유'가 없다
    const w = res.wk, l = this.other(w), ws = g.side[w].t.short, ls = g.side[l].t.short, ld = w === 'B' ? f.lead0 : -f.lead0, cw = g.side[w].comp, cl = g.side[l].comp;
    const star = f.kb && [...f.kb.entries()].filter(([p]) => p.side === w).sort((a, b) => b[1] - a[1])[0];
    let t, v = { w: ws, l: ls };
    if (f.n0[w] > f.n0[l]) t = 'whyNum';
    else if (f.n0[w] < f.n0[l]) { t = 'whyFewer'; v.c = ['', '한', '두', '세', '네'][Math.min(4, f.n0[l] - f.n0[w])]; }
    else if (g.side[w].baronUntil > g.t || g.side[w].elderUntil > g.t) { t = 'whyBuff'; v.b = g.side[w].elderUntil > g.t ? '장로' : '바론'; }
    else if (ld > 3000) { t = 'whyGold'; v.gk = (ld / 1000).toFixed(1); }
    else if (ld < -2000) { t = star ? 'whyUpset' : 'whyUpsetComp'; v.gk = (-ld / 1000).toFixed(1); v.s = star && star[0].name; }
    else if (cw.engage - cl.engage > .12) t = 'whyEngage';
    else if (cw.fight - cl.fight > .12) t = 'whyComp';
    else { const fr = g.pl.find(p => p.side === w && p.kind === 'tank' && !p.dead); t = fr ? 'whyTank' : 'whyFocus'; v.p = fr && fr.name; }
    if (g.r() < .7) this.reply(g, t, v);   // 매번 이유를 붙이면 같은 말이 쌓인다
  },
  // 오브젝트가 나오기 1분 전
  preObj(g) {
    for (const o of ['drag', 'grubs', 'herald', 'baron']) {
      const ob = g.obj[o]; if (!ob.at || ob.ann === ob.at || ob.at - g.t > 60 || ob.at - g.t <= 40 || (ob.until && g.t >= ob.until)) continue;
      ob.ann = ob.at;
      const B = g.side.B, R = g.side.R, ahead = this.lead(g, 'B') >= 0 ? B : R;
      if (o === 'drag') {
        if (this.elder(g)) { this.line(g, 'preElder'); continue; }
        const s3 = [B, R].find(x => x.drag.length === 3), s2 = [B, R].find(x => x.drag.length === 2);
        (s3 ? this.line(g, 'preSoul', { t: s3.t.short }) : s2 ? this.line(g, 'preDrag3', { t: s2.t.short }) : this.line(g, 'preDrag'));
      } else if (o === 'baron') this.line(g, 'preBaron', { t: ahead.t.short });
      else if (o === 'herald') this.line(g, 'preHerald');
      else this.line(g, 'preGrubs');
    }
  },
  // 흐름 해설 재료: 운영 구도 · 조합 · 사이드
  flow(g, m) {
    const out = [];
    ['B', 'R'].forEach(k => {
      const s = g.side[k], t = s.t.short, top = g.pl.find(p => p.side === k && p.role === 'TOP'), bot = g.pl.find(p => p.side === k && p.role === 'BOT'), o = g.side[this.other(k)];
      if (s.ins.setup === '131') out.push(['split131', { t, a: top.name, b: bot.name }]);
      if (s.ins.setup === 'five' && m >= 18) out.push(['five', { t }]);
      if (top.tac === 'split' && !top.dead) out.push(['topSplit', { p: top.name }]);
      if (s.comp.late - o.comp.late > .12 && this.lead(g, k) < 2000) out.push(['lateComp', { t }]);
      if (s.comp.early - o.comp.early > .12 && m >= 18 && this.lead(g, k) < 2000) out.push(['earlyStall', { t }]);
      if (s.ins.vision === 'deep') out.push(['deepWard', { t }]);
      if (s.ins.aggr === 'aggr') out.push(['aggr', { t }]);
      const carry = g.pl.filter(p => p.side === k && this.isCarry(p)).sort((a, b) => b.gold - a.gold)[0];
      if (carry && carry.k >= 4 && carry.d <= 1 && !(g.fedSaid || {})[carry.name]) out.push(['fed', { p: carry.name, k: carry.k, d: carry.d, c: this.cn(carry) }]);
    });
    out.push(['sideLane', {}], ['vision', {}]);
    const fresh = out.filter(([k, v]) => !(g.said || {})[this.lt(g, k, v)]), [key, v] = this.pick(g, fresh.length ? fresh : out);
    if (key === 'fed') (g.fedSaid ||= {})[v.p] = 1;   // 잘 큰 선수 얘기는 선수마다 한 번
    this.line(g, key, v);
  },
  fightEnd(g, f) {
    g.pl.forEach(p => { if (p.fled === f.id) p.fled = 0; });
    const nB = f.kills.B, nR = f.kills.R;
    const aB = this.alive(g, 'B').filter(p => this.dist(p.pos, f.at) < f.r + 6).length, aR = this.alive(g, 'R').filter(p => this.dist(p.pos, f.at) < f.r + 6).length;
    const wk = nB !== nR ? (nB > nR ? 'B' : 'R') : aB !== aR ? (aB > aR ? 'B' : 'R') : g.r() < .5 ? 'B' : 'R';
    const ace = (nB || nR) && this.alive(g, this.other(wk)).length === 0;
    const res = { wk, n: f.kills[wk], t: f.kills[this.other(wk)], ace, big: f.size >= 6, size: f.size, at: f.at };
    // 이긴 쪽이 숫자가 남으면 가장 가까운 라인으로 밀고 들어간다
    const wl = this.alive(g, wk).filter(p => this.dist(p.pos, f.at) < 30).length, deadL = g.pl.filter(p => p.side !== wk && p.dead).length;
    if (wl >= 3 && deadL >= 2 && this.min(g) >= 10) { const lane = ['top', 'mid', 'bot'].sort((a, b) => this.distLane(f.at, a) - this.distLane(f.at, b))[0]; g.side[wk].push = { lane, until: g.t + (ace ? 110 : 70) }; }
    if (f.onEnd) f.onEnd(res); else this.sayFight(g, res, f.where);
    this.sayWhy(g, f, res);
    if (f.size >= 6 && res.n + res.t >= 2 && g.r() < .25) this.line(g, 'killScore', { Bs: g.side.B.t.short, bk: g.side.B.kills, Rs: g.side.R.t.short, rk: g.side.R.kills });
    if (f.dang && !f.dang.dead && f.dang.fled !== f.id && g.r() < .7) this.line(g, 'survived', { p: f.dang.name });
    // 궁극기 장면: 그 싸움에서 가장 많이 잡은 선수
    const star = f.kb && [...f.kb.entries()].filter(([p]) => p.side === wk).sort((a, b) => b[1] - a[1])[0];
    if (star && star[1] >= 2 && g.r() < .8) {
      const [p] = star, R = this.rName(p);
      this.line(g, res.big ? 'mvpBig' : 'mvpSmall', { p: p.name, c: this.cn(p), u: R });
      if (res.big && g.r() < .45) this.line(g, 'mvpHype', { p: p.name, u: R });
    }
  },
  sayFight(g, f, where) {
    if (!f) return;
    const ws = g.side[f.wk].t.short;
    if (!f.n && !f.t) { if (f.size >= 4 && g.r() < .4) this.line(g, 'fightNone', { where: where ? where + '에서 ' : '' }); return; }
    if (f.ace) {
      this.line(g, 'ace', { t: ws });
      // 억제기가 깨진 채로 전멸하면 본진이 빈다: 경기가 끝날 수 있는 위기
      const ls = g.side[this.other(f.wk)];
      if (Object.values(ls.inhib).some(v => !v) && this.min(g) >= 20) this.crisis(g, 'baseOpenAce', { d: ls.t.short }); else this.line(g, 'aceHype');
    }
    // '대규모 교전'은 킬이 4개 이상 오간 한타에만 (킬 2~3개짜리에 붙던 문제)
    else if (f.big && f.n + f.t >= 4) (f.n === f.t ? this.line(g, 'bigTrade', { n: f.n }) : this.line(g, f.n - f.t >= 3 ? 'bigWin' : 'bigEdge', { t: ws, n: f.n, l: f.t }));
    else if (f.big && f.n + f.t >= 3) this.line(g, f.n === f.t ? 'bigTrade' : f.n - f.t >= 3 ? 'bigWin' : 'bigEdge', { t: ws, n: f.n, l: f.t });
    else if (where === '정글' && f.n && !f.t && f.size <= 4 && g.r() < .6) this.line(g, 'jungleCut', { l: g.side[this.other(f.wk)].t.short });
    else if (where) this.line(g, !f.t ? 'fightWin' : f.n === f.t ? 'fightTrade' : 'fightEdge', { where, t: ws, n: f.n, l: f.t });
  },
  // 텔레포트: 4초 정신집중(도착 지점에 효과) 뒤 도착. 그동안은 제자리
  teleport(g, p, to) {
    to = this.clampP(to);
    g.fx.push({ type: 'tp', side: p.side, at: to, from: [...p.pos], t: g.t, dur: this.TP_CH });
    p.tpCh = { to, at: g.t + this.TP_CH }; p.tpReady = g.t + (this.min(g) < 14 ? 360 : 240); p.hold = null; (p.ssCd ||= {}).Teleport = p.tpReady;   /* 중계 화면의 주문 쿨타임 표시 (예전에는 텔레포트만 늘 준비로 보였다) */
  },
  // 교전 자리로 다가간다 (평소 속도, 몇 초 동안)
  engage(g, p, at, sec = 5) { p.hold = { to: this.clampP([at[0] + p.off[0] * .7, at[1] + p.off[1] * .7]), until: g.t + sec }; },
  // 본진 쪽으로 d만큼 물러난다
  retreat(g, p, d, wait = 0) {
    p.hold = { to: this.toward(p.pos, p.side, d), until: g.t + wait + Math.ceil(d / (this.SPEED / 10)) };
    // v3: 빠진 뒤 25초 동안은 피한 적 쪽으로 다시 걸어 들어가지 않는다 (빠졌다 · 같은 목적지로 돌아왔다 · 또 빠지는 오락가락이 중계에서 가장 이상해 보였다)
    if (this.cur3 && (g.t >= 840 || !this.inLane(p))) { const e = g.pl.filter(q => q.side !== p.side && !q.dead).sort((x, y) => this.dist(x.pos, p.pos) - this.dist(y.pos, p.pos))[0]; if (e && this.dist(e.pos, p.pos) < 16) p.shy = { at: [...e.pos], until: p.hold.until + 25 }; }
  },

  // ---------- 구조물 ----------
  structOf(g, o, lane) {
    const s = g.side[o], nx = Rift.pos(o === 'B' ? 'bN' : 'rN');
    for (let i = 0; i < 3; i++) if (s.thp[lane][i] > 0) return { kind: 'tower', i, pos: Rift.pos(Rift.TOWER[o][lane][i]) };
    if (s.ihp[lane] > 0) return { kind: 'inhib', pos: Rift.INHIB[o][lane] };
    const ti = s.ntp.findIndex(h => h > 0);
    if (ti >= 0) return { kind: 'nexusT', i: ti, pos: Rift.twin(o, ti) };
    return { kind: 'nexus', pos: nx };
  },
  hit(g, k, lane, st, dmg) {
    if (this.min(g) >= 50) dmg *= 1 + (this.min(g) - 50) * .6;   // 50분 뒤: 구조물이 점점 약해져 실제로 밀어서 끝나게 (예전엔 55분에 쌍둥이 포탑이 서 있어도 넥서스가 터졌다 — 베타 제보)
    const o = this.other(k), s = g.side[o], lk = this.laneKo(lane), ks = g.side[k].t.short;
    if (st.kind === 'tower') {
      // 외곽 포탑 방패(14분까지 5장): 뜯길수록 단단해진다
      const pl = st.i === 0 && this.min(g) < 14;
      s.thp[lane][st.i] -= dmg * (pl ? 1 - .07 * (5 - s.plate[lane]) : 1); if (pl) this.plateCheck(g, k, lane, st);
      if (s.thp[lane][st.i] > 0) return;
      s.thp[lane][st.i] = 0; s.towers[lane]--; s.down++;
      const nm = ['외곽 포탑', '내부 포탑', '억제기 포탑'][st.i];
      this.towerGold(g, k, st);
      this.mark(g, k, 'tower', 'tower', `${lk} ${nm} 파괴`); g.fx.push({ type: 'tower', at: st.pos, t: g.t, side: k });
      if (g.r() < .5) this.line(g, st.i === 0 ? 'towerFirst' : 'towerTake', { t: ks, lane: lk, tw: nm });
    } else if (st.kind === 'inhib') {
      s.ihp[lane] -= dmg; if (s.ihp[lane] > 0) return;
      s.ihp[lane] = 0; s.inhib[lane] = 0;
      this.mark(g, k, 'inhib', 'inhibitor', `${lk} 억제기 파괴`); g.fx.push({ type: 'tower', at: st.pos, t: g.t, side: k });
      this.line(g, 'inhib', { t: ks });
    } else if (st.kind === 'nexusT') {
      s.ntp[st.i] -= dmg; if (s.ntp[st.i] > 0) return;
      if (s.nexusT === 2) this.crisis(g, 'nexusTower', { d: g.side[o].t.short });
      s.ntp[st.i] = 0; s.nexusT--; s.down++; this.towerGold(g, k, st); this.mark(g, k, 'nexusT', 'tower', '쌍둥이 포탑 파괴'); g.fx.push({ type: 'tower', at: st.pos, t: g.t, side: k });
    } else { s.nxhp -= dmg; if (s.nxhp <= 0) this.endGame(g, k); }
  },
  // 공성 · 웨이브 · 포탑은 js/waves.js (siegeTick · waves · towers)

  // ---------- 오브젝트 ----------
  // 오브젝트 우선순위 (+1 우선 · 0 · -1 양보)
  objPri(g, k, o) { const x = g.side[k].ins.obj; if (x === 'bal') return 0; const top = o === 'grubs' || o === 'herald' || o === 'baron'; return x === 'top' ? (top ? 1 : -1) : (top ? (o === 'baron' ? 0 : -1) : 1); },
  // 이 팀 쪽 라인에 시야가 있나 (깊은 시야는 늘, 시야 서폿은 와드 동선 뒤 잠시)
  wardOn(g, k, lane) { const s = g.side[k]; return s.ins.vision === 'deep' || (s.ward && s.ward.until > g.t && s.ward.lanes.includes(lane)) || (lane !== 'top' && g.pl.some(p => p.side === k && !p.dead && (p.fx || {}).vision)); },   // 천리안: 바텀·미드는 늘
  elder(g) { return g.side.B.drag.length >= 4 || g.side.R.drag.length >= 4; },
  // 오브젝트가 나오기 전 대기 자리: 둥지 입구에서 강 쪽으로. 둥지가 있는 쪽 팀은 입구 바로 앞, 건너편 팀은 강 건너 자기 정글 입구 (벽 뒤 X, 붙어 서면 생성 전부터 싸움이 난다)
  objWait(o, k, off) {
    const pit = Rift.pos(this.PIT[o]), door = Rift.MOUTH[this.PIT[o]] || pit, dx = door[0] - pit[0], dy = door[1] - pit[1], L = DMath.hypot(dx, dy) || 1, ox = dx / L, oy = dy / L, f = this.fountain(k);
    const mine = (f[0] - door[0]) * ox + (f[1] - door[1]) * oy <= 0, o2 = off || [0, 0];
    const at = d => Rift.snap(this.clampP([door[0] + ox * d + o2[0] * .7, door[1] + oy * d + o2[1] * .7]), 1);
    if (mine) return at(1.5);
    for (let d = 12; d > 5; d -= 1) { const q = at(d); if (Rift.los(q, door)) return q; }   // 건너편 팀: 입구가 보이는(벽에 안 가린) 가장 먼 강가
    return at(5);
  },
  objUp(g, o) { const ob = g.obj[o]; return ob.at && g.t >= ob.at && (!ob.until || g.t < ob.until); },
  baronCall(g, k) {
    if (!this.objUp(g, 'baron')) return false;
    const deadO = g.pl.filter(p => p.side !== k && p.dead).length, deadK = g.pl.filter(p => p.side === k && p.dead).length;
    const m = this.min(g), lead = this.lead(g, k);
    const mine = lead > 7000 || (deadO - deadK >= 3 && lead > -2000) || (m >= 24 && (lead > 3000 || deadO - deadK >= 2)) || (m >= 26 && lead > 2500) || (m >= 31 && lead > -1000) || m >= 35;   // 팽팽한 경기도 26분 이후 앞서면 · 30분 이후 크게 뒤지지 않으면 · 34분 이후면 바론을 노린다
    const contest = this.near(g, this.other(k), Rift.pos('BAR'), 18).length >= 3 && this.lead(g, k) > -6000;
    // v3: 바론은 이유가 있을 때만 (LCK 1.17개 · 바론 팀 승률 높음). 뒤진 팀이 시간만 보고 치던 것(31분 -1000 · 35분 무조건) → 인원 우위나 앞설 때
    //   엔진 1.83개 · 바론 팀 승률 .69 · 22분에 골드 뒤진 팀이 먹기도 했다
    if (g.v3) {
      const up = deadO - deadK;
      const mine3 = lead > 7000 || (up >= 3 && lead > -3000) || (up >= 2 && m >= 22) || (m >= 24 && lead > 3000) || (m >= 27 && lead > 1500 && up >= 0) || (m >= 31 && lead > 0 && up >= 0) || (m >= 38 && up >= 1);
      return mine3 || (contest && (lead > -2500 || up >= 1));
    }
    return mine || contest;
  },
  GRP3: { e: 3, m: 27, lead: 3000 },   // v3 모이기: 원딜 · 서폿이 라인을 떠나는 시간을 e분 당김 · m분이면(또는 골드 lead 차이) 미드도 모인다
  BAN3: 15,   // v3: 포탑에 막힌 목적지 앞에서 기다리는 시간 (초)
  OBJ_SETUP: 75, OBJ_EARLY: 45, OBJ_EARLY_LANER: 30,
  JGL_TAKE: 1,   // 정글이 받는 교전 피해 배율 (데스 비중 33%로 실제 약 20%보다 높다 — .82로 낮춰도 그대로라 원인이 다른 곳: 보류)
  KILL_CR: { mage: 1.45, dive: 1.45, arti: 1.15, bruiser: 1.05, adc: .75, tank: .75, ench: .55 },
  MID_DIVE: .5,   // 14~30분(바론 버프 없을 때) 미드 포탑 앞 이니시 배율 (예전에는 한타 절반이 미드 포탑 앞이었다)   // 오브젝트 생성 몇 초 전부터 자리를 잡나 (예전 60)
  objFor(g, p, m) {
    for (const o of ['drag', 'grubs', 'herald', 'baron']) {
      const ob = g.obj[o]; if (!ob.at || (ob.until && g.t >= ob.until)) continue;
      const pri = this.objPri(g, p.side, o), vis = { deep: 20, norm: 0, home: -20 }[g.side[p.side].ins.vision];
      const go = (ob.go && ob.go[p.side]) || ob.at, early = ((p.role === 'JGL' && p.tac === 'obj') || (p.role === 'MID' && p.tac === 'join') ? 40 : 0) + pri * 30 + vis;   // 우선 오브젝트·깊은 시야는 먼저 자리 잡는다
      const win = m < 14 ? (['TOP', 'MID', 'BOT'].includes(p.role) ? this.OBJ_EARLY_LANER : this.OBJ_EARLY) : this.OBJ_SETUP + early;   // 14분 전에는 라인을 오래 비우지 않는다 (예전에는 교전 중시면 첫 용 2분 30초 전부터 다 모여 라인을 버렸다 — 베타 피드백)
      if (o === 'baron' ? !this.baronCall(g, p.side) || g.t < go - 30 - early : go - g.t > win) continue;
      const roles = m >= 20 && o === 'drag' ? ['JGL', 'MID', 'BOT', 'SUP', p.tac === 'split' ? '' : 'TOP'] : this.OBJ_ROLES[o];
      if (!roles.includes(p.role)) continue;
      if (ob.cede && ob.cede[p.side] > g.t) continue;   // 방금 밀려서 내준 오브젝트
      // 많이 밀리거나 2명 이상 죽었으면 내준다
      const k = p.side, deadK = g.pl.filter(q => q.side === k && q.dead).length, deadO = g.pl.filter(q => q.side !== k && q.dead).length;
      if (o !== 'baron' && (deadK - deadO >= 2 || (1 / (1 + DMath.exp(-(this.tpow(g, k) - this.tpow(g, this.other(k))) / 13)) < (pri > 0 ? .17 : pri < 0 ? .36 : .24)))) continue;   // 우선 오브젝트는 끝까지, 나머지는 쉽게 내준다
      const pit = Rift.pos(this.PIT[o]), spot = [pit[0] + p.off[0], pit[1] + p.off[1]];
      const door = Rift.MOUTH[this.PIT[o]] || pit;
      return g.t >= go ? spot : this.objWait(o, p.side, p.off);             // 준비가 끝나기 전에는 둥지 입구 앞 강가에서 대기 (둥지 뒤 정글 벽 너머가 아니라)
    }
    return null;
  },
  objectives(g, m) {
    for (const o of ['drag', 'grubs', 'herald', 'baron']) {
      if (!this.objUp(g, o) || g.over) continue;
      const ob = g.obj[o], pit = Rift.pos(this.PIT[o]), ready = k => g.t >= ((ob.go && ob.go[k]) || ob.at);
      // 리셋: 치던 팀이 둥지 근처를 모두 떠나 8초가 지나면 체력이 다시 다 찬다 (실제 게임의 어그로 풀림)
      for (const k of ['B', 'R']) { const hp = ob.prog[k] || 0; if (this.near(g, k, pit, 16).length) (ob.hitT ||= {})[k] = g.t; if (hp > 0 && g.t - ((ob.hitT || {})[k] ?? g.t) > 8) { ob.prog[k] = 0; if (hp >= this.objNeed(g, o) * .4 && g.r() < .5) this.line(g, 'objReset', { o: this.OBJ[o], t: g.side[k].t.short }); } }
      const door = Rift.MOUTH[this.PIT[o]] || pit, inPit = k => this.near(g, k, pit, 16).filter(p => this.reach(p.pos, door, 7));   // 둥지 안이나 입구 앞까지 온 선수만 (벽 건너편은 아직 안 온 것)
      const nb = ready('B') ? inPit('B') : [], nr = ready('R') ? inPit('R') : [];
      const hitters = ps => ps.filter(p => Rift.los(p.pos, pit) ? this.dist(p.pos, pit) <= 12 : Rift.wdist(p.pos, pit) <= 12);   // 실제로 몬스터를 치는 선수: 둥지 안 · 벽에 가리지 않은 곳
      let wk = null;
      if (g.fights.some(f => this.dist(f.at, pit) < 22)) continue;          // 둥지 앞에서 싸우는 중에는 못 친다
      if (nb.length && nr.length && !ob.fought) {
        ob.fought = true;                                              // 오브젝트 한타는 생성마다 한 번
        this.fightAt(g, Rift.MOUTH[this.PIT[o]] || pit, 20, { where: `${this.OBJ[o]} 앞` });
        continue;
      } else if (nb.length && nr.length) {
        const db = this.tpow(g, 'B', nb) + nb.length * 6 - this.tpow(g, 'R', nr) - nr.length * 6, k = db > 0 || (db === 0 && g.r() < .5) ? 'B' : 'R';
        this.near(g, this.other(k), pit, 20).forEach(p => this.retreat(g, p, 16)); if (this.cur3) (ob.cede ||= {})[this.other(k)] = g.t + 45;   // v3: 밀린 팀은 45초 동안 이 오브젝트를 내준다 (다시 걸어 들어왔다 또 빠지는 오락가락 방지)
        ob.prog[k] = (ob.prog[k] || 0) + this.objHit(g, o, hitters(k === 'B' ? nb : nr)); (ob.hitT ||= {})[k] = g.t; if (ob.prog[k] >= this.objNeed(g, o)) wk = k;
      } else for (const [k, ps] of [['B', nb], ['R', nr]]) {
        const hs = hitters(ps); if (!hs.length) continue;
        ob.prog[k] = (ob.prog[k] || 0) + this.objHit(g, o, hs); (ob.hitT ||= {})[k] = g.t;
        if (ob.prog[k] >= this.objNeed(g, o)) { wk = k; if (g.r() < .5 && !(o === 'grubs' && (ob.left ?? 3) > 1)) this.line(g, 'objFree', { w: g.side[k].t.short, l: g.side[this.other(k)].t.short, o: this.OBJ[o] }); }
      }
      if (!wk) continue;
      this.objAward(g, o, wk);
    }
  },
  // 오브젝트 처치 보상 (도둑 · 드래곤 · 장로 · 유충 · 전령 · 바론). wk: 마지막 일격을 한 팀. 실제로 가져간 팀을 돌려준다
  objAward(g, o, wk, thief0) {
    const ob = g.obj[o], pit = Rift.pos(this.PIT[o]);
    // 오브젝트 도둑: 상대가 치는 걸 가로챈다
    const thief = thief0 || this.near(g, this.other(wk), pit, 12).find(p => Rift.los(p.pos, pit) && (p.fx || {}).steal && g.r() < p.fx.steal);   /* thief0: 강타 스틸 (v2) */
    if (thief) { (this.line(g, 'steal', { p: thief.name, o: this.OBJ[o] }), this.line(g, 'stealHype', { p: thief.name })); wk = thief.side; g._stl = thief; }
    const s = g.side[wk];
    ob.prog = {}; ob.hitT = {}; if (o !== 'grubs' || (ob.left ?? 3) <= 1) ob.fought = false;
    if (o === 'drag') {
      if (this.elder(g)) {
        // 영혼이 나온 뒤에는 장로 드래곤: 2분 30초 동안 강력한 버프
        s.elder = (s.elder || 0) + 1; s.elderUntil = g.t + 150;
        this.mark(g, wk, 'drag', 'dragon_elder', '장로 드래곤 처치');
        (this.line(g, 'elder', { t: s.t.short }), this.crisis(g, 'elderLost', { d: g.side[this.other(wk)].t.short }));
        ob.at = g.t + 360; this.objGo(g, ob);
      } else {
        const n = g.side.B.drag.length + g.side.R.drag.length, d = g.dragSeq[Math.min(n, 2)]; s.drag.push(d);
        this.mark(g, wk, 'drag', d[1], `${d[0]} 드래곤 처치`);
        if (s.drag.length === 3) this.line(g, 'drag3', { t: s.t.short });
        if (s.drag.length === 4) { (this.line(g, 'soul', { t: s.t.short, d: d[0] }), this.line(g, 'soulWhy', { t: s.t.short })); ob.at = g.t + 360; }
        else ob.at = g.t + 330;
        this.objGo(g, ob);
      }
    } else if (o === 'grubs') {
      // 유충 3마리는 한 마리씩: 상대가 오면 나눠 먹기도 한다
      ob.left = (ob.left ?? 3) - 1; s.grubs++;
      this.mark(g, wk, 'grubs', 'grub', `공허 유충 처치 (${3 - ob.left}/3)`);
      if (ob.left > 0) return wk;
      const o2 = g.side[this.other(wk)];
      if (o2.grubs) this.line(g, 'grubs', { a: s.t.short, an: s.grubs, b: o2.t.short, bn: o2.grubs });
      ob.at = null;
    }
    else if (o === 'herald') { s.herald++; s.heraldReady = g.t + 150; this.mark(g, wk, 'herald', 'riftherald', '전령 처치'); ob.at = null; s.push = { lane: g.r() < .5 ? 'top' : 'mid', until: g.t + 60 }; s.heraldLane = s.push.lane; this.line(g, 'herald', { t: s.t.short, lane: this.laneKo(s.push.lane) }); }
    else {
      s.baron++; s.baronUntil = g.t + 180; g.pl.forEach(p => { if (p.side === wk && !p.dead) p.baronUntil = g.t + 180; });   /* 살아 있던 선수만 (죽으면 사라진다) */ this.mark(g, wk, 'baron', 'baron', '바론 처치'); ob.at = g.t + 420; this.objGo(g, ob);
      // 사람을 잃어 가며 먹은 바론이면 '상처뿐인 바론'
      const hurt = g.pl.filter(p => p.side === wk && p.dead).length >= 2;
      (this.line(g, hurt ? 'baronHurt' : 'baron', { t: s.t.short }), !hurt && g.r() < .5 && this.line(g, 'baronWhy', { l: g.side[this.other(wk)].t.short }));
      s.push = { lane: ['mid', 'bot', 'top'].sort((a, b) => g.side[this.other(wk)].towers[a] - g.side[this.other(wk)].towers[b])[0], until: g.t + 170 };
    }
    s.reset = g.t;   // 오브젝트 뒤에는 다 같이 귀환해서 정비
    return wk;
  },

  // 갱 걸기 (정글 동선 jungle · v3는 매초 Sim3 tick에서도)
  gankHit(g, p, head) {
    if (p.jq[0] === head) p.jq.shift();
    return this.fightAt(g, head.e.pos, 12, { bonus: { side: p.side, v: 6 }, dive: head.dive ? p.side : null, onEnd: f => { if (f.n) (f.wk === p.side ? this.line(g, 'gankKill', { p: p.name, lane: this.laneKo(head.lane) }) : this.line(g, 'gankCounter', { t: g.side[f.wk].t.short })); else if (g.r() < .4) this.line(g, 'gankEscape', { p: p.name }); } });
  },
  // ---------- 정글러 ----------
  // 첫 정글: 버프에서 시작해 6캠프 → 바위게 → 갱 또는 캠프. 갱은 상대 라이너에게 실제로 걸어가서 건다
  jungle(g, p, m, dep = 0) {
    const ck = n => (p.side === 'B' ? 'b' : 'r') + n, own = n => Rift.pos(ck(n)), s = g.side[p.side], v3 = g.v3 && g.camps;
    const camp = n => ({ pos: own(n), wait: 15, camp: ck(n) });
    if (!p.jq.length) {
      if (g.t < 90) p.jq = [{ pos: own(s.jstart === 'top' ? 'JB' : 'JD'), wait: 99, until: 90 }];
      else if (!p.cleared && p.tac === 'gank' && s.focus) {
        // 초반 갱킹 + 공략 라인: 그 라인 쪽 세 캠프만 돌고 3레벨에 바로 그 라인으로 (풀캠프를 다 돌고 4~5분에야 첫 갱을 가던 문제)
        const L = Rift.lane(s.focus, .5), near = Rift.CAMPS.slice().sort((a, b) => this.dist(own(a), L) - this.dist(own(b), L)).slice(0, 3).reverse();
        p.jq = near.map(camp); p.cleared = true; p.l3 = true;
      } else if (!p.cleared) {
        const order = s.jstart === 'top' ? ['JB', 'JG', 'JW', 'JR', 'JD', 'JK'] : ['JD', 'JK', 'JR', 'JW', 'JB', 'JG'];
        p.jq = order.map(camp);
        const cr = s.jstart === 'top' ? (p.side === 'B' ? 'CRb' : 'CRt') : (p.side === 'B' ? 'CRt' : 'CRb');
        p.jq.push({ pos: Rift.pos(cr), wait: 10, kind: 'crab', camp: cr });
        p.cleared = true;
      } else {
        const gankRate = .35 + p.st.early * .3 + (p.tac === 'gank' ? .25 : 0) - (p.tac === 'farm' ? .2 : 0) - (p.tac === 'invade' ? .1 : 0);
        const plan = p.l3; p.l3 = false;   // 3레벨 갱: 세 캠프를 돈 직후 한 번은 반드시 공략 라인으로
        if (m < 15 && (plan || g.r() < gankRate)) {
          const L = ['top', 'mid', 'bot'].map(l => { const e = g.pl.find(q => q.side !== p.side && !q.dead && !q.recall && this.LANE_OF[q.role] === l && q.role !== 'SUP' && this.distLane(q.pos, l) < 6 && this.dist(q.pos, this.fountain(q.side)) > 40); return { l, e, w: e ? (1.3 - e.hp) + g.r() * .6 + (s.focus === l ? (plan ? 5 : .5) + (p.tac === 'gank' ? .4 : 0) : 0) : 0 }; }).sort((a, b) => b.w - a.w)[0];   // 라커룸 · 팀 지시의 공략 라인을 먼저
          if (plan && L.e && L.l === s.focus) this.line(g, 'gankPlan', { p: p.name, lane: this.laneKo(L.l) });
          // 상대 서폿이 시야를 깔아 둔 쪽(바텀·미드)은 동선이 들켜 갱을 접기도 한다
          const seen = L.e && this.wardOn(g, this.other(p.side), L.l) && g.r() < .35;
          if (L.e && !seen) { p.jq = [{ kind: 'gank', e: L.e, lane: L.l, pos: L.e.pos, left: 6 }]; if (g.r() < .45 && g.t - (g.gankT || -999) > 75 && (g.gankT = g.t)) (L.e.hp < .6 ? this.line(g, 'gankLow', { p: p.name, lane: this.laneKo(L.l), e: L.e.name, hp: Math.round(L.e.hp * 100) }) : this.line(g, 'gankLook', { p: p.name, lane: this.laneKo(L.l), dir: ' 갱킹 각을' })); }
          else if (L.e && seen && g.r() < .6 && g.t - (g.gankT || -999) > 75 && (g.gankT = g.t)) this.line(g, 'gankSeen', { p: p.name, lane: this.laneKo(L.l) });
        }
        // 카정: 상대 정글 안쪽이 아닌 강가 쪽 캠프로 들어간다
        const foe = n => Rift.pos((p.side === 'B' ? 'r' : 'b') + n);
        if (!p.jq.length && (p.tac === 'invade' || (p.fx || {}).invade) && m < 15 && g.r() < (g.side[this.other(p.side)].ins.vision === 'home' ? .2 : .4) * ((p.fx || {}).invade || 1) * (p.tac === 'invade' ? 1 : .5)) {   /* 상대가 자기 정글 시야를 잡고 있으면 카정이 어렵다 */ const fk = n => (p.side === 'B' ? 'r' : 'b') + n, opts = ['JW', 'JR'].filter(n => !v3 || Sim3.campUp(g, fk(n), 10)), pick = opts[g.r() < .5 ? 0 : opts.length - 1];
          if (pick) { p.jq = [{ pos: foe(pick), wait: 15, invade: true, camp: fk(pick) }]; p.invades = (p.invades || 0) + 1; } }
        // 오브젝트 중심: 생성 75초 전부터 그쪽 강가에서 시야를 잡고 기다린다
        const nextObj = ['drag', 'grubs', 'herald'].find(o => { const ob = g.obj[o]; return ob.at && (!ob.until || g.t < ob.until) && ob.at - g.t > 0 && ob.at - g.t <= 75; });
        if (!p.jq.length && p.tac === 'obj' && nextObj) p.jq = [{ pos: this.objWait(nextObj, p.side), wait: 20, kind: 'setup' }];
        if (!p.jq.length && v3) {
          // v3: 살아 있는(또는 20초 안에 나오는) 우리 캠프 중 가까운 두 곳. 바위게가 있으면 하나 끼운다. 다 비었으면 가장 먼저 나오는 곳으로 가서 기다린다
          const up = Rift.CAMPS.filter(n => Sim3.campUp(g, ck(n), 20)).map(n => [n, this.dist(p.pos, own(n)) + (g.r() - .5) * 4]).sort((a, b) => a[1] - b[1]).map(x => x[0]);   // 흔들림은 캠프마다 한 번 (비교 함수 안에서 무작위를 뽑으면 비교 횟수가 브라우저마다 달라 경기가 갈렸다)
          p.jq = up.slice(0, 2).map(camp);
          const cr = ['CRt', 'CRb'].filter(k => Sim3.campUp(g, k) && this.dist(p.pos, Rift.pos(k)) < 30)[0];
          if (cr && m < 20 && g.r() < .5) p.jq.unshift({ pos: Rift.pos(cr), wait: 10, kind: 'crab', camp: cr });
          if (!p.jq.length) { const n = Rift.CAMPS.slice().sort((a, b) => g.camps[ck(a)].at - g.camps[ck(b)].at)[0]; p.jq = [{ ...camp(n), w8: true }]; }
        }
        if (!p.jq.length) p.jq = this.shuffle(Rift.CAMPS.slice(), g.r).slice(0, 2).map(camp);
      }
    }
    const head = p.jq[0];
    if (head.kind === 'gank') {
      // 대상이 죽었거나 귀환했거나 너무 오래 걸리면 포기
      if (head.e.dead || head.e.recall || --head.left < 0 || this.dist(head.e.pos, this.fountain(head.e.side)) < 40) { p.jq = []; return p.pos; }   // 본진까지는 쫓아가지 않는다
      head.pos = this.toward(head.e.pos, p.side, 2);
      // 상대가 포탑 밑에 있으면 기다린다. 오래 노렸으면 가끔 다이브
      if (this.danger(g, p.side, head.e.pos)) { if (m >= 4 && head.left <= 3 && g.r() < .3) head.dive = true; else if (!head.dive) return this.safeTo(g, p, head.pos); }
      if (this.dist(p.pos, head.pos) < 6) {
        this.gankHit(g, p, head);
        return p.pos;
      }
      return head.pos;
    }
    if (head.until && g.t >= head.until) { p.jq.shift(); return this.jungle(g, p, m); }
    if (v3 && head.camp && !head.until && head.kind !== 'setup') {
      // v3: 캠프 상태 · 챔피언별 정글링 속도 (Sim3.campWork). 죽은 캠프는 멀리서도 미리 거른다 (시야 밖이어도 타이머는 정글러가 안다)
      if (!head.w8 && !Sim3.campUp(g, head.camp, 25) || (head.kind === 'crab' && !Sim3.campUp(g, head.camp, 10))) { p.jq.shift(); return dep < 3 ? this.jungle(g, p, m, dep + 1) : p.pos; }
      if (this.dist(p.pos, head.pos) < 3 && Sim3.campWork(g, p, head.camp, m, head.w8)) { p.jq.shift(); return dep < 3 ? this.jungle(g, p, m, dep + 1) : p.pos; }   // 다 잡았으면 바로 다음 캠프로 (10초를 서 있지 않는다)
      return head.pos;
    }
    if (this.dist(p.pos, head.pos) < 3) {
      head.wait -= 10;
      if (head.wait <= 0) p.jq.shift();
      if (!head.until) { p.cs += head.kind ? (head.kind === 'crab' ? 1 : 0) : 3.6; p.gold += head.kind === 'setup' ? 0 : head.kind ? 40 : 45; if (head.kind !== 'setup') this.gainXp(p, (head.kind === 'crab' ? 150 : 165) * (1 + m * .025)); }   // 캠프 하나 약 7 CS (실제 10분 정글 CS 약 60) · 경험치는 그 자리에서 캠프를 잡을 때만
    }
    return head.pos;
  },

  // ---------- 위치 ----------
  // 라인 전선(front)은 실제 웨이브 위치 — js/waves.js. 자기 미니언 뒤에 선다 (원거리는 조금 더 뒤, 버티기 · 안전은 더 뒤)
  laneSpot(g, p, m, lane) {
    const sign = p.side === 'B' ? 1 : -1, back = (p.rng > 5 ? 4 : 2.4) + (['hold', 'safe'].includes(p.tac) ? 1.5 : 0);
    const pt = Rift.lane(lane, this.laneS(g, p.side, lane) - back / Rift.L[lane].len * sign);
    p.gl = lane;   // 라인에 서 있는 동안은 매초 웨이브를 따라간다 (step)
    return (p.glPt = this.clampP(p.role === 'SUP' ? [pt[0] + p.off[0] * .6 + sign, pt[1] + p.off[1] * .6 + sign] : [pt[0] + p.off[0] * .4, pt[1] + p.off[1] * .4]));
  },
  // 상대 구조물 앞: 우리 웨이브가 포탑에 붙어 있을 때만 들어가서 친다. 웨이브가 없으면 사거리 밖에서 기다리고, 수비가 있고 숫자가 모자라면 더 멀리서 대치.
  // 상대가 셋 이상 죽어 수비가 없으면 미니언 없이도 포탑을 맞으면서 친다 (끝내기)
  siegeSpot(g, p, lane) {
    const o = this.other(p.side), st = this.structOf(g, o, lane), shoot = st.kind === 'tower' || st.kind === 'nexusT';
    const def = this.near(g, o, st.pos, 14).length, atk = this.near(g, p.side, st.pos, 22).length;
    const tanked = shoot && !this.danger(g, p.side, st.pos);
    // 대치: 수비가 둘 이상이고 숫자가 모자랄 때. 웨이브가 포탑에 붙어 있으면 수비보다 적지만 않으면 들어가 친다. 넥서스 앞에서는 물러서지 않는다
    const standoff = def >= 2 && (tanked ? atk < def : atk < def + 2) && !(/nexus/.test(st.kind) && atk >= def - 1);
    const free = shoot && !def && atk >= 3 && g.pl.filter(q => q.side === o && q.dead).length >= 2;   // 한타를 이겨 수비가 없을 때만 미니언 없이 친다
    const open = !shoot || tanked || free;
    if (free && !this.minNear(g, p.side, st.pos, this.TW_R + .5).length) p.dive = g.t + 12;
    const q = this.before(lane, st.pos, p.side, standoff ? 12 : open ? (p.rng > 5 ? 5 : 2.8) : this.TW_R + 2.5);
    return this.clampP([q[0] + p.off[0] * (open && !standoff ? .6 : 1), q[1] + p.off[1] * (open && !standoff ? .6 : 1)]);
  },
  // 뭉쳐서 밀 라인: 이미 많이 밀어 둔 라인 → 상대 포탑 체력이 낮은 라인 → 바텀(드래곤 쪽) · 탑 · 미드 순. 30초는 유지한다
  //   예전에는 항상 미드라 사이드에서 이겨도 미드부터 밀었다 (24경기 중 20경기, 2차 포탑까지 먼저 밀린 라인이 미드 — 베타 피드백)
  // 빈 라인 받기: 라인마다 상대 맨 앞 웨이브가 우리 가장 바깥 건물 22 안으로 들어왔는데 우리 편이 그 근처(18)에 없으면, 그 웨이브에 가장 가까운 라이너 한 명이 간다 (10초마다 다시 본다)
  //   예전에는 중후반에 모두 미드 · 5인 뭉치기에 묶여 사이드 웨이브가 그대로 포탑을 때렸다 (베타 피드백: 131 · 151 · 5인 뭉치기에 매몰)
  catchLane(g, p) {
    const s = g.side[p.side], o = this.other(p.side);
    if (s.catchT !== g.t) {
      s.catchT = g.t; s.catch = {};
      for (const l of this.LANES3) {
        const w = this.frontW && this.frontW(g, l, o); if (!w || w.n < 2) continue;
        const st = this.structOf(g, p.side, l); if (!st || st.kind === 'nexus' || this.dist(w.p, st.pos) > 22) continue;
        if (this.alive(g, p.side).some(q => this.dist(q.pos, w.p) < 18)) continue;
        const cand = this.alive(g, p.side).filter(q => !['JGL', 'SUP'].includes(q.role) && !q.recall && !q.tpCh && !Object.values(s.catch).includes(q.p.id) && this.dist(q.pos, w.p) < 70).sort((a, b) => this.dist(a.pos, w.p) - this.dist(b.pos, w.p))[0];
        if (cand) s.catch[l] = cand.p.id;
      }
    }
    return Object.entries(s.catch || {}).find(([, id]) => id === p.p.id)?.[0] || null;
  },
  pushLane(g, k) {
    const s = g.side[k]; if (s.grp && s.grp.until > g.t) return s.grp.lane;
    const o = g.side[this.other(k)], pref = { bot: 0, top: .05, mid: .35 };   // 미드는 덜 (미드 포탑 앞 한타만 반복되던 문제 — 사이드 공성 · 1-3-1 압박이 실제로 더 많다)
    const lane = ['bot', 'top', 'mid'].map(l => ({ l, v: o.towers[l] + (o.thp[l][3 - o.towers[l]] ?? 1) * .9 + pref[l] + (o.ihp[l] <= 0 ? -5 : 0) })).sort((a, b) => a.v - b.v)[0].l;
    s.grp = { lane, until: g.t + 30 }; return lane;
  },
  groupSpot(g, p, m) {
    const lead = this.lead(g, p.side);
    if (lead > 2500) return this.siegeSpot(g, p, this.pushLane(g, p.side));
    if (lead < -2500) { const st = this.structOf(g, p.side, 'mid'), q = this.before('mid', st.pos, this.other(p.side), 2); return this.clampP([q[0] + p.off[0], q[1] + p.off[1]]); }
    return this.laneSpot(g, p, m, this.pushLane(g, p.side));   // 비슷할 때도 늘 미드에 모여 있지 않고 밀 라인(바텀 우선)에서
  },
  target(g, p, m) {
    const s = g.side[p.side];
    // 본진이 뚫리고 있으면 하던 일을 멈추고 막으러 간다 · 상대 본진을 치고 있으면 다 같이 끝내러 간다
    const th = this.threat(g, p.side);
    if (th) { const q = this.toward(th.st.pos, p.side, 4); return this.clampP([q[0] + p.off[0], q[1] + p.off[1]]); }
    const ex = this.threat(g, this.other(p.side));
    const gave = ((g.nxW || {})[p.side] || {}).give > g.t;   /* 본진 앞에서 못 들어가고 빠진 뒤 잠시는 다시 오지 않는다 */
    if (ex && m >= 20 && !gave) return this.siegeSpot(g, p, ex.lane);
    if (m >= 20 && !gave) { const fin = this.finish(g, p.side); if (fin) return this.siegeSpot(g, p, fin); }   /* 끝낼 수 있으면 끝내러 간다 */
    if (s.push && s.push.until > g.t) {
      const st = this.structOf(g, this.other(p.side), s.push.lane), deep = st.kind !== 'tower' || st.i === 2;
      if (!(deep && m < 14)) return this.siegeSpot(g, p, s.push.lane);           // 14분 전에는 억제기 쪽까지 밀고 들어가지 않는다
    }
    // 포탑 수비: 상대가 우리 포탑 · 억제기를 공성하는데 지키는 인원이 모자라면 가까운 선수가 간다 (예전에는 본진만 지켜, 싸움을 피한 약팀이 사이드 포탑을 다 털어 이기는 경기가 많았다 — 베타 피드백)
    if (m >= 8) { const df = this.defendSpot(g, p); if (df) return df; }
    const ob = this.objFor(g, p, m); if (ob) return ob;
    if (m < 14) {
      if (p.role === 'JGL') return this.jungle(g, p, m);
      if (p.roam > g.t) return p.roamTo;
      const sideR = 'RVbm', topR = 'RVtm';   // 바텀 쪽 강가 · 탑 쪽 강가
      if (p.role === 'SUP') {
        // 로밍 / 시야 장악(강가·오브젝트 둥지에 와드) / 바텀 고정·원딜 보호(라인을 떠나지 않음)
        if (m >= 3 && g.t % 150 < 10 && !['lane', 'protect'].includes(p.tac)) {
          if (p.tac === 'vision' ? g.r() < .75 : g.r() < (p.tac === 'roam' ? .7 : .3)) {
            p.roam = g.t + 30;
            if (p.tac === 'vision') { p.roamTo = g.r() < .6 ? Rift.pos(sideR) : this.toward(Rift.pos(g.r() < .6 ? 'DRA' : 'BAR'), p.side, 7); g.side[p.side].ward = { until: g.t + 120, lanes: ['bot', 'mid'] }; p.wardTrips = (p.wardTrips || 0) + 1; }
            else { p.roamTo = g.r() < .5 ? this.laneSpot(g, p, m, 'mid') : Rift.pos(sideR); p.roams = (p.roams || 0) + 1; }
            return p.roamTo;
          }
        }
      }
      if (p.role === 'MID' && m >= 3.5 && g.t % 120 < 10 && g.r() < (p.tac === 'roam' ? .55 : p.tac === 'farm' ? .05 : .15) * ((p.fx || {}).roam || 1) * (g.v3 ? 1 + ((p.at2 || {}).roaming || 0) * .4 : 1)) {   // v3: 미드 특화 능력치 '로밍'이 로밍 빈도에 들어간다 (예전엔 어디에도 안 쓰였다)
        // 미드 로밍: 웨이브를 밀어 두고 사이드 라인·강가로
        const to = g.r(); p.roam = g.t + 35; p.roams = (p.roams || 0) + 1;
        p.roamTo = to < .4 ? this.laneSpot(g, p, m, 'bot') : to < .7 ? this.laneSpot(g, p, m, 'top') : Rift.pos(g.r() < .5 ? sideR : topR);
        return p.roamTo;
      }
      if (p.role === 'TOP' && p.tac === 'skirm' && m >= 5 && g.t % 120 < 10 && g.r() < .35) { p.roam = g.t + 25; p.roams = (p.roams || 0) + 1; p.roamTo = Rift.pos('RVt'); return p.roamTo; }
      return this.laneSpot(g, p, m, this.LANE_OF[p.role]);
    }
    if (p.role === 'SUP' && p.tac === 'protect') { const ad = g.pl.find(q => q.side === p.side && q.role === 'BOT' && !q.dead && !q.recall); if (ad && ad.goal) return this.clampP([ad.goal[0] + p.off[0] * .6, ad.goal[1] + p.off[1] * .6]); }   // 원딜 곁을 떠나지 않는다
    if (m >= 14 && !['JGL', 'SUP'].includes(p.role)) { const cl = this.catchLane(g, p); if (cl) return this.laneSpot(g, p, m, cl); }
    // 중후반: 실제 경기처럼 흩어져 있다 (같이 다니는 인원 20분 약 3명, 30분 약 3.4명 — 솔랭 타임라인). 모이는 건 오브젝트·공성·한타 호출 때만
    // 운영 구도 지시: 5인 뭉치기(18분부터 다 같이) / 1-4(탑이 사이드) / 1-3-1(탑·원딜이 양 사이드)
    const lead = this.lead(g, p.side), call = Math.abs(lead) > (this.cur3 ? this.GRP3.lead : 4000) || m >= (this.cur3 ? this.GRP3.m : 30), setup = s.ins.setup, e3 = this.cur3 ? this.GRP3.e : 0;   // v3: 프로는 솔랭보다 일찍 모인다 (14~25분 킬이 LCK의 절반이었다)
    if (p.role === 'TOP' && setup === 'five' && m >= 18 && p.tac !== 'split') return this.groupSpot(g, p, m);
    if (p.role === 'TOP' && (setup === '131' || p.tac === 'split' || m < 28 || !call) && !(p.tac === 'skirm' && m >= 18)) return this.laneSpot(g, p, m, 'top');
    if (p.role === 'BOT' && setup === '131' && m < 36) return this.laneSpot(g, p, m, 'bot');
    if (p.role === 'BOT' && m < (setup === 'five' ? 18 : p.tac === 'join' ? 18 : p.tac === 'safe' ? 26 : 23) - e3) return this.laneSpot(g, p, m, 'bot');
    if (p.role === 'SUP' && m < 23 - e3) { const ad = g.pl.find(q => q.side === p.side && q.role === 'BOT' && !q.dead); return ad && this.LANE_OF.BOT === 'bot' && ad.goal && this.distLane(ad.goal, 'bot') < 8 ? this.clampP([ad.goal[0] + p.off[0] * .7, ad.goal[1] + p.off[1] * .7]) : this.toward(Rift.pos('DRA'), p.side, 9); }
    if (p.role === 'JGL' && m < 28 && !Object.keys(g.obj).some(k => g.obj[k].at && g.obj[k].at - g.t < 90 && (!g.obj[k].until || g.t < g.obj[k].until))) return this.jungle(g, p, m);
    if (p.role === 'MID' && !call) return this.laneSpot(g, p, m, 'mid');
    return this.groupSpot(g, p, m);
  },

  // ---------- 귀환 ----------
  nextCost(p) { const t = p.build.core.find(it => !this.has(p, it.n)); if (!t) return 9999; const part = this.nextPart(p, t, 99999); return Math.min(t.gold - this.owned(p, t).reduce((a, x) => a + x.gold, 0), part ? Math.max(part.need, 800) : 9999); },
  decideRecalls(g, m) {
    g.pl.forEach(p => {
      if (p.dead || p.recall) return;
      const s = g.side[p.side];
      if (this.dist(p.pos, this.fountain(p.side)) < 14) return;
      if (this.near(g, this.other(p.side), p.pos, 14).length) return;            // 적이 근처에 있으면 못 탄다
      if (this.danger(g, p.side, p.pos, 3, true)) return;                        // 상대 포탑 앞에서는 안 탄다 (먼저 빠진다)
      const th = this.threat(g, p.side), rush = th && this.dist(p.pos, th.st.pos) > 45;   // 본진이 위험한데 멀리 있으면 바로 귀환
      const hurt = p.hp < .45 && !g.fights.some(f => this.dist(f.at, p.pos) < 20);   // 싸움 뒤 체력이 없으면 오브젝트를 기다리지 않고 귀환
      const busy = !rush && !hurt && ((s.push && s.push.until > g.t) || this.objFor(g, p, m) || (p.jq[0] && p.jq[0].kind === 'gank') || this.threat(g, this.other(p.side)));
      const money = this.free(p) >= Math.max(m < 14 ? 1250 : 1100, this.nextCost(p)) && g.t - p.lastBack >= (m < 14 ? 180 : 210) && m >= 3.3;
      const reset = g.t - s.reset < 25 && g.t - p.lastBack > 60;
      const oom = p.mpMax && p.mpCur < p.mpMax * .15 && m >= 3;   // 마나가 바닥나면 귀환
      if (p.hp < .25 || rush || (oom && !busy) || (!busy && (reset || (money && g.r() < .35)))) {
        const ch = this.baronOn(g, p) ? Math.ceil(this.RECALL_CH / 2) : this.RECALL_CH;   // 바론 버프: 강화 귀환 (절반, 버프 가진 선수만)
        p.recall = g.t + ch; p.jq = []; p.hold = null;
        g.fx.push({ type: 'recall', side: p.side, at: [...p.pos], t: g.t, dur: ch, empowered: ch < this.RECALL_CH });
      }
    });
  },
  // 우물 도착: 상점 → 텔레포트가 있으면 자기 라인(아군 쪽 전선)으로만 순간이동
  atBase(g, p, m) {
    p.pos = [...this.fountain(p.side)]; p.trail = [p.pos]; p.warp = g.t; p.hp = typeof Kits !== 'undefined' ? Kits.hpCap(p, g) : 1; p.lastBack = g.t; p.hold = null; p.rt = null; p.fled = 0;
    const big0 = p.inv.filter(i => i.gold >= 2500).length; this.shop(g, p); this.refresh(p); p.mpCur = p.mpMax;
    const bigs = p.inv.filter(i => i.gold >= 2500); if (g.t > 0 && bigs.length > big0 && this.isCarry(p) && g.r() < .3) this.line(g, 'item', { p: p.name, i: bigs[bigs.length - 1].ko, n: bigs.length });
    if (!p.tp || g.t < p.tpReady || m < 3 || (g.side[p.side].push && g.side[p.side].push.until > g.t)) return;
    const lane = this.LANE_OF[p.role], spot = this.laneSpot(g, p, m, lane);
    if (this.dist(this.target(g, p, m), spot) > 12 || this.dist(p.pos, spot) < 45 || this.near(g, this.other(p.side), spot, 6).length > 1) return;
    this.teleport(g, p, spot);
  },

  // ---------- 진행 (1초) ----------
  // 매초: 텔레포트 도착 · 부활 · 귀환 완료 · 이동(평소 속도) · 미뤄 둔 처치. 10초마다: 성장 · 사건 판정 · 다음 목적지
  MAX_T: 3900,   // 65분: 이때까지 안 끝나면 골드가 앞선 팀이 이긴다 (드물게 양쪽이 끝내지 못하고 버티면, 시즌 · 스크림 자동 진행이 4000초에서 결과 없이 멈춰 오류가 났다)
  step(g) {
    if (g.over) return;
    if (g.t >= this.MAX_T) return this.endGame(g, this.lead(g, 'B') >= 0 ? 'B' : 'R');
    const prev = this.audit ? g.pl.map(p => [...p.pos]) : null;
    g.t += 1;
    const m = this.min(g), dec = g.t % 10 === 0, v = this.SPEED / 10;
    g.pl.forEach(p => { p.trail = null; p.dv = 0; p.budget = v * (p.msF || 1); if (p.mpMax && !p.dead) p.mpCur = Math.min(p.mpMax, p.mpCur + p.mp5 / 5); });   // 이동 속도 · 마나 회복 (5초당 → 1초)
    g.pl.forEach(p => {
      if (p.tpCh && g.t >= p.tpCh.at) { p.pos = p.tpCh.to; p.trail = [p.pos]; p.warp = g.t; p.tpCh = null; p.rt = null; }
      if (p.dead && g.t >= p.dead) { p.dead = 0; this.atBase(g, p, m); }
      if (p.dead) { if (p.dead - g.t > 0 && this.dist(p.pos, this.fountain(p.side)) > .1) { p.pos = [...this.fountain(p.side)]; p.trail = [p.pos]; p.warp = g.t; } return; }
      if (p.recall && g.t >= p.recall) { p.recall = 0; this.atBase(g, p, m); }
    });
    // 이동: 목적지(10초마다 정함) 또는 잠깐의 교전·후퇴 지점으로, 1초에 SPEED/10. 서 있을 때는 제자리에서 조금씩 움직인다
    g.pl.forEach((p, i) => {
      if (p.dead || p.recall || p.tpCh || p.warp === g.t) return;
      if (p.hold && p.hold.until <= g.t) p.hold = null;
      if (p.gl && !p.hold && !dec) { const ng = this.laneSpot(g, p, m, p.gl), dg = this.dist(ng, p.goal); if (dg > (this.cur3 ? 2.5 : 1.2) && !(this.cur3 && dg > 6 && this.dist(p.pos, p.goal) > 2)) p.goal = ng; }   // v3: 작은 흔들림은 무시, 크게 튀는 갱신은 닿은 뒤에   // 라이너는 웨이브를 따라 움직인다
      let to = p.hold ? p.hold.to : p.goal; if (!to) return;
      // v3: 방금 피한 적 쪽으로 가는 길이면 그 자리에서 기다린다 (거리를 지킨다)
      if (p.shy && !p.hold) { if (p.shy.until <= g.t || g.fights.some(f => f.mem.has(p))) p.shy = null; else { const ds = this.dist(p.pos, p.shy.at); if (ds < 14 && this.dist(to, p.shy.at) < ds) to = p.pos; } }
      // v3: 포탑 사거리에 막혀 포기한 목적지(p.ban)는 15초 동안 그 앞(30초는 제자리에 오래 서 있는 장면이 늘었다)(우리 쪽으로 9칸)에서 기다린다 — 막힘 → 억지 통과 → 밀려남을 되풀이하던 것
      if (this.cur3 && p.ban && !p.hold) { if (p.ban.until <= g.t) p.ban = null; else if (this.dist(to, p.ban.at) < 6) to = p.ban.wait; }
      to = this.safeTo(g, p, to);   // 포탑 사거리 안으로는 웨이브가 있을 때 · 다이브 때만
      if (this.dist(p.pos, to) < 2.5 && !(p.hold && p.fmt && g.fights.some(f => f.id === p.fmt))) to = this.clampP([to[0] + DMath.sin((g.t + i * 13) / 6) * 1.1, to[1] + DMath.cos((g.t + i * 7) / 8) * 1.1]);
      // 싸우지 않는 상대와는 몸이 겹치지 않게: 2.6 안에 들어오면 비켜 간다 (그대로 뚫고 지나가지 않는다)
      if (this.AVOID !== false && !g.fights.some(f => f.mem.has(p))) {
        const e = g.pl.filter(q => q.side !== p.side && !q.dead && !q.recall && !g.fights.some(f => f.mem.has(q)) && this.dist(q.pos, p.pos) < 4).sort((a, b) => this.dist(a.pos, p.pos) - this.dist(b.pos, p.pos))[0];
        const d = e && (this.dist(e.pos, p.pos) || .1), face = e && this.laneMate(p, e);
        // 라인에서 마주 선 상대: 사거리만큼 떨어져 선다 (같은 자리에 겹쳐 서지 않는다) — 모자란 만큼만 한 발 물러난다
        //   라인을 지키고 있을 때만 (목적지가 가까울 때). 다른 곳으로 가는 중이면 아래처럼 비켜 간다 — 둘이 마주 선 채 벽 쪽으로 밀려 몇 분씩 멈추던 원인
        if (e && face && this.dist(to, p.pos) < 6) { if (d < 3.6) to = this.clampP([p.pos[0] + (p.pos[0] - e.pos[0]) / d * (3.8 - d), p.pos[1] + (p.pos[1] - e.pos[1]) / d * (3.8 - d)]); }
        else if (e && d < 3.2) {
          // 비켜 가기: 튕겨 나갔다 돌아오지 않고, 가려던 쪽으로 상대를 끼고 돈다. 목적지가 상대 바로 옆이면 그 자리에 선다 (너무 붙었으면 한 발만 뗀다)
          const ax = (p.pos[0] - e.pos[0]) / d, ay = (p.pos[1] - e.pos[1]) / d, tx = to[0] - p.pos[0], ty = to[1] - p.pos[1], tl = DMath.hypot(tx, ty) || 1;
          if (this.dist(to, e.pos) < 3.2) to = d < 2.7 ? this.clampP([p.pos[0] + ax * (2.9 - d), p.pos[1] + ay * (2.9 - d)]) : p.pos;
          else if (tx * -ax + ty * -ay > 0 || d < 2.7) { const sd = (tx * -ay + ty * ax) >= 0 ? 1 : -1, out = d < 2.7 ? 1 : .25; to = this.clampP([p.pos[0] + (-ay * sd + ax * out) * 3, p.pos[1] + (ax * sd + ay * out) * 3]); }
        }
      }
      const dv = (p.dash >= g.t && p.hold ? v * this.KIND[p.kind].dash : v) * (p.msF || 1); p.budget = dv; p.dv = dv;   // 감사(audit)용: 이번 초에 실제로 허용된 이동 거리 (이동 뒤 가속이 풀려도 오탐하지 않게)
      if (g.v3 && Sim2.MV3 !== false && g.fights.some(f => f.mem.has(p))) { p.mv3 = { to, dv, n: 0 }; return; }   // v3: 싸움 중 걸음은 0.25초 틱 안에서 나눠 걷는다 (Sim2.step3)
      const was = p.pos; this.walk(p, to, dv);
      // 지나가는 길이라도 포탑 사거리는 밟지 않는다. 막히면 사거리를 피해 돌아가는 길로 (예전에는 매초 되돌리기만 해서 몇 분씩 제자리에 서 있었다 — 베타 제보)
      //   두 포탑 사거리 사이에 갇혀 피해 갈 길이 없으면 3초 뒤에는 사거리 가장자리를 스치며 빠져나간다 (4초)
      const blocked = () => !(p.dive > g.t) && !(p.pass > g.t) && !this.danger(g, p.side, was, 0) && this.danger(g, p.side, p.pos, 0);
      if (blocked()) {
        p.pos = was; p.trail = [was]; p.rt = null;
        const sp = Rift.safePath(was, to, q => this.danger(g, p.side, q, 0));
        if (sp && sp.length) { p.rt = { to, pts: sp, safe: true, t: g.t }; p.budget = dv; this.walk(p, to, dv); if (blocked()) { p.pos = was; p.trail = [was]; p.rt = null; } }
        if (this.dist(p.pos, was) < .05 && (p.blk = (p.blk || 0) + 1) >= 3) {
          if (this.cur3 && !p.hold && !this.danger(g, p.side, was, 0)) { const w = this.toward(to, p.side, 9); p.ban = { at: [...to], wait: this.danger(g, p.side, w, 0) ? [...was] : w, until: g.t + this.BAN3 }; }
          else p.pass = g.t + 4;
          p.blk = 0;
        }
      } else p.blk = 0;
    });
    this.fightTick(g);
    if (g.v3 && typeof Sim2 !== 'undefined') Sim2.rest3(g);
    this.waves(g, m); this.towers(g, m); this.heraldTick(g, m); this.inhibTick(g); this.siegeTick(g, m); if (g.over) return;
    if (!g.over) this.objectives(g, m);   // 오브젝트는 매초 깎인다 (예전에는 10초마다 한 번에 깎여 체력이 갑자기 0이 됐다)
    if (g.t % 2 === 0 && !g.over) this.encounter(g, m);
    if (g.t % 4 === 0 && !g.over) this.pickOff(g, m);
    if (dec && !g.over) this.decide(g, m);
    g.fx = g.fx.filter(f => g.t - f.t <= (f.dur || 2));
    if (prev) g.pl.forEach((p, i) => {
      const d = this.dist(prev[i], p.pos);
      if (d > Math.max(p.dv || 0, v * (p.msF || 1) * (p.dash >= g.t - 1 ? this.KIND[p.kind].dash : 1)) + .6 && p.warp !== g.t && !p.dead) this.audit.push(`${this.clock(g.t)} 순간 이동 ${p.name} ${prev[i].map(Math.round)} → ${p.pos.map(Math.round)} (${d.toFixed(1)})`);
      if (!p.dead && Rift.wall(p.pos)) this.audit.push(`${this.clock(g.t)} 벽 안 ${p.name} ${p.pos.map(v => v.toFixed(1))}`);
      if (p.pos[0] < 2 || p.pos[0] > 98 || p.pos[1] < 2 || p.pos[1] > 98) this.audit.push(`${this.clock(g.t)} 맵 밖 ${p.name} ${p.pos.map(Math.round)}`);
      if (!p.dead && m < 12 && dec && this.dist(p.pos, this.fountain(this.other(p.side))) < 22) this.audit.push(`${this.clock(g.t)} 초반 상대 본진 ${p.name} ${p.pos.map(Math.round)}`);
    });
  },
  // 10초마다: 성장 · 사건 · 귀환 판단 · 다음 목적지
  decide(g, m) {
    ['B', 'R'].forEach(k => { const s = g.side[k]; if (s.push && s.push.until <= g.t) { s.push = null; s.reset = g.t; } });
    g.pl.forEach(p => {
      if (p.dead || p.recall) return;
      const lane = this.LANE_OF[p.role], inLane = p.role !== 'JGL' && p.role !== 'SUP' && this.distLane(p.pos, lane) < 6;
      if (p.role === 'SUP') p.gold += 7;
      // 라이너의 CS는 실제 미니언에서 나온다 (js/waves.js csGive). 중후반에 웨이브 곁에 없으면 정글 캠프 · 지나가는 웨이브를 조금 챙긴다
      const cs = p.role === 'SUP' ? .15 : p.role === 'JGL' ? (m < 14 ? 0 : 1) : m >= 14 && !this.minNear(g, this.other(p.side), p.pos, 12).length ? this.OFFWAVE : 0;
      const c = cs * (.85 + g.r() * .3) * ((p.fx || {}).cs || 1) * (m >= 14 && p.role !== 'SUP' ? this.ctl(g, p.side) : 1); p.cs += c; p.gold += 23 + c * 22;
      if (c > 0 && this.dist(p.pos, this.fountain(p.side)) > 20) this.gainXp(p, c * 55);   // 중후반 정글 캠프 · 지나가는 웨이브 (본진에 있으면 없음)
      if (m < 14 && inLane) { p.gold += Math.max(0, p.mu.gd) / 6; const o = g.pl.find(q => q.side !== p.side && q.role === p.role && !q.dead); if (o && this.distLane(o.pos, lane) < 8) p.gold += Math.max(0, p.ovr - o.ovr) * this.LANE_SKILL; }   // 라인전 매치업 이득 (실제 분당 골드 차이) + 실력 차이 (예전에는 챔피언 상성만 봐서 OVR이 훨씬 높아도 라인전에서 앞서지 못했다)
      // 포지션별 경험치 속도(실제 30분 기준 탑·미드 16, 원딜·정글 15, 서폿 13 안팎) + 킬·어시 − 데스. 예전에는 30분이면 모두 18이 됐다
      if (p.xp == null) p.xp = this.XP[(p.lvl || 1) - 1];
      p.lvl = Math.max(p.lvl || 1, this.levelOf(p.xp));   // 경험치로만 (js 위 XP)
      { const cap = typeof Kits !== 'undefined' ? Kits.hpCap(p, g) : 1; if (this.dist(p.pos, this.fountain(p.side)) < 14) p.hp = cap; else p.hp = Math.min(cap, p.hp + (g.v3 ? Sim3.regen(p) : this.REGEN) + (m < 14 && (inLane || (p.role === 'SUP' && this.distLane(p.pos, 'bot') < 6)) ? this.LANE_REGEN : 0) + (this.soul(g, p.side, '바다') ? .06 : 0) + g.side[p.side].drag.filter(d => d[0] === '바다').length * .01); }   // 바다 드래곤 · 영혼: 회복   // 크산테 총공세: 체력 상한 65%
      this.refresh(p);
      // 라인전 견제로 마나를 쓴다 (맞상대가 근처에 있으면 10초에 Q 소모의 0.4배, 1분 40초부터)
      if (p.mpMax && m < 14 && g.t >= 100 && inLane && !(g.v2 && Sim2.LANE2) && this.near(g, this.other(p.side), p.pos, 10).length && typeof CStats !== 'undefined') p.mpCur = Math.max(0, p.mpCur - CStats.cost(p, 'Q') * .4);
      if (p.mpMax && this.dist(p.pos, this.fountain(p.side)) < 14) p.mpCur = p.mpMax;
    });
    // 사건: 공성(넥서스가 깨지면 이 틱의 다른 일은 없다) · 오브젝트 · 라인전 · 근접 교전 · 귀환
    this.preObj(g);
    if (m < 14) this.laning(g, m);
    this.skirmish(g, m); if (g.over) return;
    this.decideRecalls(g, m);
    this.filler(g, m);
    // 시간 제한 없음: 넥서스는 실제로 부숴야만 끝난다 (50분부터 구조물이 점점 약해져 결국 밀린다 — hit())
    // 목적지가 조금만 바뀐 건 무시한다 (10초마다 앞뒤로 왔다 갔다 하지 않게)
    g.pl.forEach(p => { if (p.dead || p.recall) return; p.gl = null; const ng = this.target(g, p, m); if (p.gl && this.dist(ng, p.glPt) > .1) p.gl = null; if (!p.goal || this.dist(ng, p.goal) > 2.5) { if (this.cur3 && p.goalPrev && g.t - p.goalT < 20 && this.dist(ng, p.goalPrev) < 3 && !p.gl) return; p.goalPrev = p.goal; p.goalT = g.t; p.goal = ng; } });   // v3: 20초 안에 바로 전 목적지로 되돌아가는 결정은 미룬다 (A → B → A)
  },
  // 라인전: 맞상대끼리 붙어 있을 때 가끔 솔로킬 (선수 차이 + 실제 매치업 + 압박 전술), 바텀은 2대2
  laning(g, m) {
    ['TOP', 'MID'].forEach(role => {
      const a = this.alive(g, 'B').find(p => p.role === role), b = this.alive(g, 'R').find(p => p.role === role), lane = this.LANE_OF[role];
      if (g.t < 90 || !a || !b || a.tac === 'hold' || b.tac === 'hold' || a.recall || b.recall || a.tpCh || b.tpCh || this.dist(a.pos, b.pos) > 13 || this.distLane(a.pos, lane) > 5 || this.distLane(b.pos, lane) > 5 || g.r() > this.TRADE * this.agr(g) * Math.max((a && a.fx && a.fx.trade) || 1, (b && b.fx && b.fx.trade) || 1)) return;   // 미니언이 만나기(1:30) 전에는 싸움이 없다
      // 라인 딜교환: 1대1 교전 (매치업·압박 전술은 유리함으로). 대부분 체력만 주고받고 빠진다
      const press = (a.tac === 'press' ? 3 : 0) - (b.tac === 'press' ? 3 : 0) + ((a.fx || {}).duel || 0) - ((b.fx || {}).duel || 0), muE = (a.mu.wr - .5) * 25;   // 독고다이 · 라인전 전문가
      this.fightAt(g, [(a.pos[0] + b.pos[0]) / 2, (a.pos[1] + b.pos[1]) / 2], 8, { bonus: { side: 'B', v: press + muE }, onEnd: f => { if (f.n && g.kills.length > 1) { const w = g.pl.find(x => x.side === f.wk && x.role === role), l = g.pl.find(x => x.side !== f.wk && x.role === role); (this.line(g, 'solo', { w: w.name, l: l.name, lane: this.laneKo(lane) }), g.r() < .4 && this.line(g, 'soloHype', { w: w.name })); } } });
    });
    const bb = this.near(g, 'B', Rift.lane('bot', .5), 60).filter(p => ['BOT', 'SUP'].includes(p.role)), rb = this.near(g, 'R', Rift.lane('bot', .5), 60).filter(p => ['BOT', 'SUP'].includes(p.role));
    if (g.t >= 90 && bb.length && rb.length && this.dist(bb[0].pos, rb[0].pos) < 13 && this.distLane(bb[0].pos, 'bot') < 5 && g.r() < this.TRADE * .9 * this.agr(g)) {
      const at = [(bb[0].pos[0] + rb[0].pos[0]) / 2, (bb[0].pos[1] + rb[0].pos[1]) / 2];
      this.fightAt(g, at, 10, { where: '바텀' });
    }
  },
  // 근접 교전: 로밍 · 인베이드 · 중후반 대치에서 적과 붙으면 싸움이 난다
  skirmish(g, m) {
    if (g.over || g.t < g.calm) return;
    // 대치 중 이니시: 포탑 앞에서 버티는 상대에게, 더 강한 쪽이 확률적으로 들어간다
    if (m >= 14) for (const k of (g.r() < .5 ? ['B', 'R'] : ['R', 'B'])) {   // 매번 어느 쪽부터 볼지 섞는다 (늘 블루부터면 블루만 먼저 다이브했다)
      const o = this.other(k);
      for (const lane of (g.r() < .4 ? ['bot', 'top', 'mid'] : g.r() < .5 ? ['top', 'bot', 'mid'] : ['mid', 'bot', 'top'])) {   // 늘 미드부터 보던 순서를 섞는다
        const st = this.structOf(g, o, lane), atk = this.near(g, k, st.pos, 20).filter(q => !q.goal || this.dist(q.goal, st.pos) < 24), def = this.near(g, o, st.pos, 15);   // 그 라인을 실제로 밀러 온 선수만 (오브젝트로 가다 미드 포탑 근처를 지나는 선수는 빼고)
        if (atk.length < 3 || def.length < 1) continue;
        // 본진(억제기 안쪽) 대치는 오래 끌지 않는다: 비슷하면 공격 쪽이 한타를 연다
        const deepS = /nexus/.test(st.kind), d = this.tpow(g, k, atk) - this.tpow(g, o, def) + (atk.length - def.length) * 6 - (deepS ? 0 : 6), p = 1 / (1 + DMath.exp(-d / 13));
        if (g.r() < Math.max(0, p - { safe: .55, norm: .47, aggr: .4 }[g.side[k].ins.aggr] + (deepS ? this.BASE_DIVE : 0)) * (deepS ? 1 : this.min(g) >= 28 ? .8 : .5) * (lane === 'mid' && !deepS && this.min(g) < 30 && !atk.some(q => this.baronOn(g, q)) ? this.MID_DIVE : 1)) {
          const at = [def.reduce((a, q) => a + q.pos[0], 0) / def.length, def.reduce((a, q) => a + q.pos[1], 0) / def.length];
          this.fightAt(g, at, 18, { where: `${this.laneKo(lane)} 포탑 앞`, dive: k });
          return;
        }
      }
    }
  },
  // 마주침: 적과 가까이(5.5) 마주치면 그냥 지나치지 않는다 — 불리한 쪽은 물러나고, 아니면 싸운다 (2초마다 본다)
  // 끊기: 아군 없이 혼자 있는 상대(와드 · 사이드 운영)를 근처 우리 선수 2~3명이 노리러 간다 (8분 이후, 상대 포탑 밖).
  //   교전 성향(신중 · 보통 · 적극)에 따라 빈도가 다르고, 실제로 붙으면 encounter가 싸움을 연다. 예전에는 혼자 와드 박는 서폿을 보고만 있었다 (베타 피드백)
  PICK: { safe: .05, norm: .1, aggr: .17 },
  pickOff(g, m) {
    if (this.PICK_ON === false) return;
    if (m < 10) return;
    if (['baron', 'drag'].some(o => { const ob = g.obj[o]; return ob && ob.at && (!ob.until || g.t < ob.until) && ob.at - g.t <= 45; })) return;   // 오브젝트가 나와 있거나 곧 나오면 끊으러 가지 않는다 (준비가 흐트러져 바론이 줄었다)
    const busy = new Set(); g.fights.forEach(f => f.mem.forEach(p => busy.add(p)));
    for (const k of (g.r() < .5 ? ['B', 'R'] : ['R', 'B'])) {
      const o = this.other(k);
      const lone = this.alive(g, o).filter(v => !v.recall && !v.tpCh && !busy.has(v) && !this.danger(g, k, v.pos, 2) && !this.alive(g, o).some(q => q !== v && this.dist(q.pos, v.pos) < 12));
      for (const v of lone) {
        const hunt = this.alive(g, k).filter(p => !p.recall && !p.tpCh && !busy.has(p) && p.hp > .5 && !(p.hold && p.hold.until > g.t) && this.dist(p.pos, v.pos) < 18 && Rift.los(p.pos, v.pos)).sort((a, b) => this.dist(a.pos, v.pos) - this.dist(b.pos, v.pos)).slice(0, 3);
        if (hunt.length < 2 || g.r() > this.PICK[g.side[k].ins.aggr || 'norm']) continue;
        if ((v.pickT || 0) > g.t) continue; v.pickT = g.t + 60;   // 같은 상대를 계속 쫓지 않는다
        hunt.forEach(p => { p.hold = { to: [...v.pos], until: g.t + 5 }; });
        if (g.r() < .5) this.line(g, 'pickGo', { t: g.side[k].t.short, v: v.name });
        return;
      }
    }
  },
  encounter(g, m) {
    if (g.over || g.t < 100) return;
    const busy = new Set(); g.fights.forEach(f => f.mem.forEach(p => busy.add(p)));
    const ok = p => !p.recall && !p.tpCh && !p.fled && !busy.has(p);
    if (m >= 8) g.pl.forEach(p => { if (p.dead || !ok(p) || p.hold) return; const foes = this.near(g, this.other(p.side), p.pos, 13).length; if (foes < 3) return; const mates = this.near(g, p.side, p.pos, 12).length - 1; if (mates <= 1 && !/nexus|inhib/.test(((this.threat(g, p.side) || {}).st || {}).kind || '')) this.retreat(g, p, 14); });   // 상대 본대 옆을 혼자 지나가지 않는다 (예전에는 상대 본대가 미드 포탑을 미는데 원딜이 그 앞을 지나갔다 — 베타 피드백)
    if (this.OVL_ON !== false) { const O = (g.ovl ||= {}), now = {};
      this.alive(g, 'B').forEach(a => { if (ok(a)) this.alive(g, 'R').forEach(b => { if (!ok(b) || this.dist(a.pos, b.pos) > 1.6) return; const key = a.p.id + '|' + b.p.id; now[key] = (O[key] || 0) + 1;
        if (now[key] >= 2 && this.fightAt(g, [(a.pos[0] + b.pos[0]) / 2, (a.pos[1] + b.pos[1]) / 2], 8, { where: '' })) now[key] = 0; }); });
      g.ovl = now; }
    let best = null;
    this.alive(g, 'B').forEach(a => { if (ok(a)) this.alive(g, 'R').forEach(b => {
      if (!ok(b)) return;
      const d = this.dist(a.pos, b.pos); if (d > 5.5 || (best && d >= best.d)) return;
      if (a.role === b.role && a.role !== 'JGL' && (m < 14 || ['TOP', 'BOT'].includes(a.role)) && this.distLane(a.pos, this.LANE_OF[a.role]) < 6) return;      // 라인 맞상대는 laning에서
      if (m < 14 && ['BOT', 'SUP'].includes(a.role) && ['BOT', 'SUP'].includes(b.role)) return;   // 바텀 2:2는 라인에서만 laning으로
      if (!Rift.los(a.pos, b.pos)) return;
      // 방금 판단을 내린 사이(대치 중)면 붙지 않고 거리를 벌린다
      const face = this.laneFace(a, b);   // 같은 라인에서 마주 선 건 정상적인 대치: 거리를 벌리지 않고, 싸움도 가끔만
      if ((a.metAt || 0) > g.t && (b.metAt || 0) > g.t) { if (d < 4.5 && !face) this.standoff(g, [a], [b]); return; }
      best = { a, b, d, face, touch: d < 3 && !face };
    }); });
    if (!best) return;
    const at = [(best.a.pos[0] + best.b.pos[0]) / 2, (best.a.pos[1] + best.b.pos[1]) / 2];
    const A = this.near(g, 'B', at, 12).filter(ok), Bp = this.near(g, 'R', at, 12).filter(ok);
    const tries = best.face ? 0 : Math.max(...[...A, ...Bp].map(p => g.t - (p.metT || -99) < 40 ? p.metN || 0 : 0));   // 대치가 이어질수록 결국 붙는다
    [...A, ...Bp].forEach(p => { p.metAt = g.t + 12; p.metN = tries + 1; p.metT = g.t; });
    let d = this.tpow(g, 'B', A) - this.tpow(g, 'R', Bp) + (A.length - Bp.length) * 6;
    ['B', 'R'].forEach(k => { if (['top', 'mid', 'bot'].some(l => { const st = this.structOf(g, k, l); return st.kind !== 'nexus' && this.dist(st.pos, at) < 12; })) d += k === 'B' ? 6 : -6; });
    const pB = 1 / (1 + DMath.exp(-d / 11.5)), weak = pB < .5 ? 'B' : 'R', pw = Math.min(pB, 1 - pB), home = ['top', 'mid', 'bot'].some(l => /nexus|inhib/.test(this.structOf(g, weak, l).kind) && this.dist(this.structOf(g, weak, l).pos, at) < 20);
    // 많이 불리하면 물러난다 (본진 안에서는 물러날 곳이 없으니 싸운다)
    // 잡을 수 있는 상황: 한쪽에 체력이 바닥난(20% 미만) 선수가 있고 반대쪽은 모두 성하면(50% 이상) 서로 빠지지 않고 들어간다
    const lowB = A.some(p => p.hp < .2), lowR = Bp.some(p => p.hp < .2), kill = ((lowR && !lowB && A.length && A.every(p => p.hp > .5)) || (lowB && !lowR && Bp.length && Bp.every(p => p.hp > .5))) && g.r() < (this.KILLP ?? .6);
    if (pw < .3 && !home && !best.face && !kill && g.r() < .8) {
      (weak === 'B' ? A : Bp).forEach(p => this.retreat(g, p, 14));
      if (A.length + Bp.length >= 4 && g.r() < .35) this.line(g, 'standoff', { t: g.side[weak].t.short });
      return;
    }
    if (!kill && !best.face && tries >= 3 && pw < .25 && !home) { (weak === 'B' ? A : Bp).forEach(p => this.retreat(g, p, 18)); return; }   // 세 번째 대치: 밀리는 쪽은 멀리 물러난다 (몇 분씩 마주 서 있기만 하던 문제 — 베타 피드백)
    if (!kill && (best.face || tries < 3) && g.r() > this.MEET * (best.face ? .3 : 1 + tries) * this.agr(g)) { if (!best.face) this.standoff(g, A, Bp); return; }   // 서로 견제만 한다 (세 번째부터는 비슷하면 붙는다)
    const lane = ['top', 'mid', 'bot'].sort((x, y) => this.distLane(at, x) - this.distLane(at, y))[0];
    this.fightAt(g, at, 14, { where: home ? '본진' : this.distLane(at, lane) < 6 ? this.laneKo(lane) : '정글' });
  },
  // 대치: 싸우지 않기로 했으면 서로 거리(7.5)를 두고 잠깐 멈춰 선다 (물러났다가 다시 걸어 들어오는 왕복을 없앤다)
  standoff(g, A, Bp) {
    [[A, Bp], [Bp, A]].forEach(([us, foes]) => us.forEach(p => {
      if (p.hold && p.hold.until > g.t + 1) return;
      const e = foes.slice().sort((x, y) => this.dist(x.pos, p.pos) - this.dist(y.pos, p.pos))[0]; if (!e) return;
      const d = this.dist(e.pos, p.pos) || 1, back = Math.max(0, 7.5 - d) * .6;
      p.hold = { to: this.clampP([p.pos[0] + (p.pos[0] - e.pos[0]) / d * back, p.pos[1] + (p.pos[1] - e.pos[1]) / d * back]), until: g.t + 6 };
    }));
  },
  // 라인 위 대치 (후반 미드 대치 포함): 싸움은 가끔만
  laneFace(a, b) { return ['top', 'mid', 'bot'].some(l => this.distLane(a.pos, l) < 5 && this.distLane(b.pos, l) < 5); },
  // 라인 맞상대끼리 라인 위에서 마주 선 것: 사거리만큼 떨어져 선다
  laneMate(a, b) { const ln = p => this.LANE_OF[p.role]; return ['top', 'mid', 'bot'].some(l => ln(a) === l && ln(b) === l && this.distLane(a.pos, l) < 5 && this.distLane(b.pos, l) < 5); },
  // 본진 위협: k팀의 쌍둥이 포탑 · 넥서스 앞에 상대가 둘 이상 와 있나 (억제기까지 넣으면 본진 앞 대치가 길어져 경기가 늘어진다 — DEF 2)
  DEF_R: 14,
  defendSpot(g, p) {
    const k = p.side, o = this.other(k), s = g.side[k];
    if (s.defT !== g.t) {
      s.defT = g.t; s.def = {};
      const used = new Set();
      const depth = l => { const x = this.structOf(g, k, l); return !x ? 0 : x.kind === 'nexus' ? 9 : x.kind === 'nexusT' ? 8 : x.kind === 'inhib' ? 7 : (x.i || 0) + 1; };
      for (const lane of this.LANES3.slice().sort((a, b) => depth(b) - depth(a))) {   // 깊은 건물(넥서스 · 쌍둥이 · 억제기)부터 지킨다 (예전에는 탑부터 봐서 마지막 생존자가 넥서스를 두고 탑으로 갔다)
        const st = this.structOf(g, k, lane); if (!st || (st.kind === 'nexus' && lane !== 'mid')) continue;   // 넥서스는 한 번만 본다 (세 라인 모두 넥서스를 가리킨다)
        const atk = this.near(g, o, st.pos, this.DEF_R).filter(q => !q.recall);
        if (!atk.length) {
          const w = this.frontW && this.frontW(g, lane, o), deep = st.kind === 'inhib' || st.i >= 1;
          if (!deep || !w || w.n < 3 || this.dist(w.p, st.pos) > 14 || this.near(g, k, w.p, 16).length) continue;
          const c = this.alive(g, k).filter(q => q.role !== 'SUP' && !q.recall && !q.tpCh && !used.has(q)).sort((a, b) => this.dist(a.pos, w.p) - this.dist(b.pos, w.p))[0];
          if (c && this.dist(c.pos, w.p) < 70) { used.add(c); s.def[c.p.id] = lane; }   // 억제기 쪽 웨이브는 오브젝트보다 먼저 지운다 (베타 피드백: 미니언이 억제기를 미는데 팀원만 따라갔다)
          continue;
        }
        const here = this.near(g, k, st.pos, 16).filter(q => !q.recall), need = atk.length - here.length; if (need <= 0) continue;
        const cand = this.alive(g, k).filter(q => !q.recall && !q.tpCh && !used.has(q) && !here.includes(q) && this.dist(q.pos, st.pos) < 60 && !(this.objFor(g, q, this.min(g)) && this.dist(q.pos, st.pos) > 25))
          .sort((a, b) => this.dist(a.pos, st.pos) - this.dist(b.pos, st.pos)).slice(0, need);
        if (!cand.length) continue;
        const important = st.kind === 'inhib' || st.kind === 'nexus' || st.kind === 'nexusT' || st.i >= 1;   // 2차 포탑 · 억제기 · 쌍둥이 · 넥서스는 웬만하면 지킨다 (예전에는 넥서스에 혼자 온 상대를 아무도 막지 않았다 — 베타 제보)
        if (!important && this.tpow(g, k, [...here, ...cand]) + (here.length + cand.length - atk.length) * 6 < this.tpow(g, o, atk) - 4) continue;   // 막을 수 없는 바깥 포탑에는 무리하게 가지 않는다
        cand.forEach(q => { used.add(q); s.def[q.p.id] = lane; });
      }
    }
    const lane = s.def && s.def[p.p.id]; if (!lane) return null;
    const st = this.structOf(g, k, lane), q = this.toward(st.pos, k, 3);
    return this.clampP([q[0] + p.off[0] * .5, q[1] + p.off[1] * .5]);
  },
  threat(g, k) {
    const c = (g.thr ||= {}); if (c.t === g.t && c[k] !== undefined) return c[k]; if (c.t !== g.t) { g.thr = { t: g.t }; }
    let best = null;
    if (this.DEF) ['top', 'mid', 'bot'].forEach(lane => {
      const st = this.structOf(g, k, lane); if (st.kind === 'tower' || (st.kind === 'inhib' && this.DEF < 2)) return;
      const n = this.near(g, this.other(k), st.pos, 18).length; if (n < (st.kind === 'inhib' ? 3 : 2)) return;
      if (!best || n > best.n) best = { st, lane, n };
    });
    return (g.thr[k] = best);
  },
  // 끝낼 기회: 상대 본진이 드러난 라인이 있고, 한타에서 이겨 상대가 2명 이하(우리가 2명 이상 많음)이거나 쌍둥이 포탑이 다 깨졌는데 인원이 밀리지 않으면 그 라인.
  //   예전에는 본진 근처에 이미 2명 이상 있어야만 다 같이 갔다. 한타를 이기고도 흩어져 미니언이 넥서스를 끝내는 경기가 많았다 (베타 제보)
  finish(g, k) {
    const c = (g.fin ||= {}); if (c.t !== g.t) { g.fin = { t: g.t }; } if (g.fin[k] !== undefined) return g.fin[k];
    const o = this.other(k), lane = ['mid', 'bot', 'top'].find(l => /nexus/.test(this.structOf(g, o, l).kind));
    const a = this.alive(g, k).length, d = this.alive(g, o).length;
    return (g.fin[k] = lane && ((d <= 2 && a >= d + 2) || (g.side[o].nexusT === 0 && a >= d)) ? lane : null);
  },
  endGame(g, k) {
    if (g.over) return;
    g.over = { win: k, t: g.t };
    const s = g.side[k], nx = Rift.pos(k === 'B' ? 'rN' : 'bN');
    g.fx.push({ type: 'nexus', at: nx, t: g.t, side: k });
    this.mark(g, k, 'nexus', 'nexus', '넥서스 파괴');
    // 시리즈를 끝내는 세트면 시리즈 스코어까지
    const ser = g.S && g.S.series, need = ser && ser.bo > 1 ? Math.ceil(ser.bo / 2) : 0;
    const sc = need && typeof Season !== 'undefined' ? Season.seriesScore(ser) : {}, wN = (sc[s.t.id] || 0) + 1, lN = sc[g.side[this.other(k)].t.id] || 0;
    if (need && wN >= need) this.line(g, 'series', { T: s.t.name, w: wN, l: lN });
    else this.line(g, 'nexus', { T: s.t.name, set: g.S && g.S.game ? g.S.game + '세트' : '경기' });
    // 복기: 한쪽이 크게 앞서다 뒤집힌 경기면 그 얘기를
    const hist = g.leadHist || [], sg = k === 'B' ? 1 : -1, worst = Math.min(0, ...hist.map(v => v * sg));
    if (worst < -4000) this.line(g, 'comeback', { l: g.side[this.other(k)].t.short, gk: (-worst / 1000).toFixed(0) });
    const W = g.pl.filter(p => p.side === k), tot = W.reduce((s, p) => s + (p.dmg || 0), 0) || 1, tk = Math.max(1, W.reduce((s, p) => s + p.k, 0)), pf = p => Season.perfR(p.role, p.k, p.d, p.a, (p.dmg || 0) / tot, (p.k + p.a) / tk);   // 평점과 같은 기준 (포지션 기준)
    const mvp = W.sort((a, b) => pf(b) - pf(a))[0];
    g.over.mvp = mvp;
    this.line(g, 'pog', { p: mvp.name, c: this.cn(mvp), kda: `${mvp.k}/${mvp.d}/${mvp.a}` });
  },
  filler(g, m) {
    // 흐름 해설: 3분 전보다 앞서던 팀의 격차가 크게 줄었거나 뒤집혔을 때
    if (g.t % 60 === 0) {
      (g.leadHist ||= []).push(this.lead(g, 'B'));
      const h = g.leadHist, now = h[h.length - 1], before = h[h.length - 4];
      if (before != null && Math.abs(before) > 3000) {
        const k = before > 0 ? 'B' : 'R', o = this.other(k), ks = g.side[k].t.short, os = g.side[o].t.short, cur = k === 'B' ? now : -now, was = Math.abs(before);
        if (cur < 0) { this.line(g, 'leadFlip', { t: os }); g.leadHist = [now]; return; }
        if (was - cur > 2500) { this.line(g, 'leadCut', { t: ks, was: (was / 1000).toFixed(1), cur: (cur / 1000).toFixed(1) }); g.leadHist = [now]; return; }
      }
    }
    if (g.t % 90 || g.over) return;
    const dg = this.lead(g, 'B'), s = g.side[dg > 0 ? 'B' : 'R'];
    // 골드 차이: 처음 3K를 넘을 때와 그 뒤로 2.5K 넘게 바뀌었을 때만 (90초마다 같은 말을 숫자만 바꿔 반복하지 않게)
    const lastL = g.leadSaid, big = Math.abs(dg) > 3000 && (lastL == null || Math.sign(lastL) !== Math.sign(dg) || Math.abs(dg - lastL) >= 2500);
    if (big) g.leadSaid = dg;
    const os2 = g.side[dg > 0 ? 'R' : 'B'].t.short, gk = (Math.abs(dg) / 1000).toFixed(1);
    // 궁극기가 여럿 빠진 쪽이 있으면 '지금이 턴'
    const ultDown = k => g.pl.filter(p => p.side === k && !p.dead && p.lvl >= 6 && (p.ultAt || 0) > g.t).length, uB = ultDown('B'), uR = ultDown('R');
    if (big) this.line(g, m > 25 ? 'leadBigLate' : 'leadBig', { t: s.t.short, o: os2, gk });
    else if (m >= 8 && Math.abs(uB - uR) >= 2 && g.r() < .5) { const dn = uB > uR ? 'B' : 'R'; this.line(g, 'ultTurn', { d: g.side[dn].t.short, n: Math.max(uB, uR), u: g.side[this.other(dn)].t.short }); }
    else if (m < 10) {
      const lp = g.pl.filter(p => p.side === 'B' && p.role !== 'JGL' && p.role !== 'SUP').sort((a, b) => Math.abs(b.mu.gd) - Math.abs(a.mu.gd))[0];
      const o = lp && g.pl.find(q => q.side === 'R' && q.role === lp.role);
      (lp && Math.abs(lp.mu.gd) > 40 ? this.line(g, 'csLead', { role: G.ROLE_KO[lp.role], p: lp.mu.gd > 0 ? lp.name : o.name }) : this.line(g, 'early'));
    } else if (m < 20 || g.r() < .6) this.flow(g, m);
    else if (!g.fights.length) (Math.abs(dg) < 3000 ? this.line(g, 'lateClose') : this.line(g, 'lateBig', { t: s.t.short, o: os2 }));   // 아직 안 한 말부터
  },

  // ---------- 이동 ----------
  // 짧은 거리를 곧장 다가간다 (교전 중 붙기)
  shift(p, to, maxD) {
    to = this.clampP(to); maxD = Math.min(maxD, p.budget ?? 40); p.budget = (p.budget ?? 40) - Math.min(maxD, this.dist(p.pos, to));
    const d = this.dist(p.pos, to), q = d <= maxD ? to : [p.pos[0] + (to[0] - p.pos[0]) / d * maxD, p.pos[1] + (to[1] - p.pos[1]) / d * maxD];
    p.trail = (p.trail && p.trail.length ? p.trail.slice() : [p.pos]).concat([q]); p.pos = q;
  },
  // 길을 따라 최대 maxD만큼 걷는다 (trail = 이번 틱에 지나간 점). 목적지가 크게 바뀔 때만 길을 다시 찾는다
  // 스킬 · 효과 기록 시각: v3 교전의 0.25초 틱이면 그 틱이 화면에 그려지는 때 (한 초 안의 스킬이 한꺼번에 그려지지 않게)
  fxT(g) { return g.v3 && g.tt != null ? g.tt + 1 : g.t; },
  walk(p, to, maxD = this.SPEED / 10) {
    to = this.clampP(to); maxD = Math.min(maxD, p.budget ?? maxD);
    const trail = p.trail && p.trail.length ? p.trail.slice() : [p.pos];
    const n0 = p.rt ? p.rt.pts.length : 0;
    // 바로 보이면 곧장 간다 (예전 길의 꺾이는 점을 따라가다 목적지를 지나치지 않게). 아니면 목적지가 바뀌었을 때만 길을 다시 찾는다
    if (p.rt && p.rt.safe && n0 && (this.dist(p.rt.to, to) <= 2.5 || (this.cur3 && p.rt.t > (Sim.T ?? 0) - 4 && this.dist(p.rt.to, to) <= 8))) { /* 포탑 사거리를 피해 돌아가는 중 (v3: 4초 동안은 목적지가 조금 움직여도 돌아가는 길을 버리지 않는다 — 곧장 → 막힘 → 돌아감을 매초 번갈아 제자리에서 튀던 것) */ }
    else if (Rift.los(p.pos, to)) p.rt = { to, pts: [to] };
    else if (!p.rt || this.dist(p.rt.to, to) > 1.5 || !n0) p.rt = { to, pts: Rift.path(p.pos, to) };
    let left = maxD, cur = p.pos;
    while (left > 0 && p.rt.pts.length) {
      const q = p.rt.pts[0], d = this.dist(cur, q);
      if (d <= left) { trail.push(q); left -= d; cur = q; p.rt.pts.shift(); }
      else { const f = left / d; cur = [cur[0] + (q[0] - cur[0]) * f, cur[1] + (q[1] - cur[1]) * f]; trail.push(cur); left = 0; }
    }
    if (Rift.wall(cur)) { const q = Rift.snap(cur); cur = this.dist(q, p.pos) <= maxD + .5 ? q : p.pos; trail.push(cur); p.rt = null; }   // 모서리를 스치다 벽 칸에 걸치면 길 위로
    p.pos = cur; p.trail = trail; p.budget = (p.budget ?? maxD) - (maxD - left);
  },
};
