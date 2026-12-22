// 맵 · 길찾기 — 옛 js/matchsim.js의 Rift와 같은 결과 (test/map.test.ts가 옛 코드와 비교)
//   좌표는 맵 % (0~100, 왼쪽 위가 0). 블루 = 왼쪽 아래, 레드 = 오른쪽 위
//   옛 코드와 다른 점: 전역 객체 하나가 아니라 만들어 쓰는 객체 (경기마다 · 서버에서 따로 만들 수 있다). 계산 순서는 그대로
import { DMath } from '../core/dmath';
import { RIFT_WALK } from '../data/riftwalk';

export type Pt = [number, number];
export type LaneName = 'top' | 'mid' | 'bot';
export interface LaneLine { pts: Pt[]; cum: number[]; len: number }

/** 블루 쪽 노드 (레드는 점대칭, RED에 적힌 것만 따로) */
const BLUE: Record<string, Pt> = {
  F: [7, 93], N: [14, 85], T1: [11, 31], T2: [11, 50], T3: [11, 66], M1: [41, 56], M2: [34, 63], M3: [28, 69], B1: [69, 90], B2: [47, 90], B3: [32, 90],
  JB: [29, 45], JG: [18.5, 42.5], JW: [29, 54.5], JR: [46.5, 61], JD: [52.3, 70], JK: [57, 79], RE: [26, 38],
};
/** 가운데 노드 (CR: 바위게 자리) */
const NEUTRAL: Record<string, Pt> = { TOPC: [13.5, 11.5], BOTC: [87.5, 88.5], MID: [50, 48], BAR: [35.5, 30], DRA: [64.6, 68.2], RVt: [19, 22], RVb: [81, 78], RVtm: [43, 40], RVbm: [57, 57], CRt: [30.8, 35.5], CRb: [69.2, 64.5] };
const MIRN: Record<string, string> = { TOPC: 'BOTC', BOTC: 'TOPC', MID: 'MID', BAR: 'DRA', DRA: 'BAR', RVt: 'RVb', RVb: 'RVt', RVtm: 'RVbm', RVbm: 'RVtm', CRt: 'CRb', CRb: 'CRt' };
const EDGES: [string, string][] = [['F', 'N'], ['N', 'T3'], ['T3', 'T2'], ['T2', 'T1'], ['T1', 'TOPC'], ['N', 'M3'], ['M3', 'M2'], ['M2', 'M1'], ['M1', 'MID'], ['N', 'B3'], ['B3', 'B2'], ['B2', 'B1'], ['B1', 'BOTC'],
  ['T2', 'JG'], ['JG', 'JB'], ['JB', 'JW'], ['JW', 'M2'], ['JB', 'RE'], ['RE', 'T1'], ['RE', 'RVt'], ['RE', 'BAR'], ['JW', 'JR'], ['JR', 'M1'], ['JR', 'JD'], ['JD', 'JK'], ['JK', 'B2'], ['JR', 'RVbm'], ['JD', 'DRA'], ['JK', 'B1']];
const NEDGES: [string, string][] = [['RVt', 'TOPC'], ['RVt', 'BAR'], ['BAR', 'RVtm'], ['RVtm', 'MID'], ['MID', 'RVbm'], ['RVbm', 'DRA'], ['DRA', 'RVb'], ['RVb', 'BOTC']];
const LANES: Record<LaneName, string[]> = { top: ['bN', 'bT3', 'bT2', 'bT1', 'TOPC', 'rB1', 'rB2', 'rB3', 'rN'], mid: ['bN', 'bM3', 'bM2', 'bM1', 'MID', 'rM1', 'rM2', 'rM3', 'rN'], bot: ['bN', 'bB3', 'bB2', 'bB1', 'BOTC', 'rT1', 'rT2', 'rT3', 'rN'] };
/** 사이드 라인 미니언 길 = 맵 그림의 흙길 한가운데. 탑 · 바텀을 따로 적는다 (지형이 완전한 점대칭이 아님) */
const LPTS: Partial<Record<LaneName, () => Pt[]>> = {
  top: () => [[14, 85], [13.75, 67], [13.25, 52], [13.5, 40], [15, 33], [15.3, 26], [15.5, 19.5], [19.5, 15.5], [26, 13.2], [32, 12], [50, 12], [60, 11.5], [66, 11.5], [70, 12], [86, 15]],
  bot: () => [[14, 85], [30, 87], [34, 88.5], [40, 88], [50, 88], [62, 88], [68, 87.25], [74, 86.8], [80.5, 84.5], [84.5, 80.5], [86.3, 75], [87, 68], [87, 48], [87.5, 41], [89.5, 36], [89.5, 32], [86, 15]],
};
/** 레드 쪽을 점대칭으로 두면 그림과 어긋나는 자리 */
const RED: Record<string, Pt> = { JR: [53.2, 36] };

export const MAP = {
  BLUE, NEUTRAL, MIRN, EDGES, NEDGES, LANES, LPTS, RED,
  TOWER: { B: { top: ['bT1', 'bT2', 'bT3'], mid: ['bM1', 'bM2', 'bM3'], bot: ['bB1', 'bB2', 'bB3'] }, R: { top: ['rB1', 'rB2', 'rB3'], mid: ['rM1', 'rM2', 'rM3'], bot: ['rT1', 'rT2', 'rT3'] } },
  INHIB: { B: { top: [11, 73], mid: [24, 74], bot: [27, 89] }, R: { top: [73, 11], mid: [76, 26], bot: [89, 27] } },
  CAMPS: ['JB', 'JG', 'JW', 'JR', 'JD', 'JK'],
  MOUTH: { BAR: [33, 35.5], DRA: [67, 63.5] },   // 둥지 입구 (강 쪽). 둥지는 이쪽으로만 드나든다
} as const;

const hyp = (dx: number, dy: number) => DMath.hypot(dx, dy);

export class Rift {
  /** 이름 있는 노드 → 좌표 */
  N: Record<string, Pt> = {};
  /** 이름 노드끼리의 연결 (노드, 거리) */
  adj: Record<string, [string, number][]> = {};
  /** 라인 (꺾이는 점 · 누적 거리 · 길이) */
  L: Partial<Record<LaneName, LaneLine>> = {};
  // 지형: G = 한 변 칸 수, W = 벽(1), C = 벽까지 거리(칸), K = 칸 / 맵 %
  G = 0; W = new Uint8Array(0); C = new Float32Array(0); K = 0;
  private snapC = new Map<number, Pt>();
  // 길찾기 그물: P = 점, padj = 연결, bk = 4% 칸별 점 번호, rc = 경로 기억
  P: Pt[] = []; padj: [number, number][][] = []; bk = new Map<number, number[]>(); private rc = new Map<number, number[]>();
  private rw: { n: number; gs: Float32Array; prev: Int32Array; done: Uint8Array } | null = null;

  /** lazy: 지도를 바로 만들지 않고 첫 경기(Sim.create)의 init()에서 — 옛 구조와 같게 (경기를 안 보면 메모리 0.5MB를 안 쓴다) */
  constructor(lazy = false) { if (!lazy) this.init(); }

  init(): void {
    if (this.G) return;
    const m = ([x, y]: Pt): Pt => [100 - x, 100 - y], N: Record<string, Pt> = {}, adj: Record<string, [string, number][]> = {};
    for (const [k, p] of Object.entries(BLUE)) { N['b' + k] = p; N['r' + k] = RED[k] || m(p); }
    Object.assign(N, NEUTRAL);
    this.terrain();
    // 사이드 라인 노드는 통로 한가운데로, 그림과 어긋나 벽에 걸친 노드는 가장 가까운 길 위로
    for (const k of Object.keys(N)) N[k] = /^[br][TB]\d$/.test(k) ? this.center(N[k]!, 2) : this.snap(N[k]!, /F$/.test(k) ? 0 : 2);
    const link = (a: string, b: string) => { const d = hyp(N[a]![0] - N[b]![0], N[a]![1] - N[b]![1]); (adj[a] ||= []).push([b, d]); (adj[b] ||= []).push([a, d]); };
    const bn = (k: string) => NEUTRAL[k] ? k : 'b' + k, rn = (k: string) => NEUTRAL[k] ? MIRN[k]! : 'r' + k;
    EDGES.forEach(([a, b]) => { link(bn(a), bn(b)); link(rn(a), rn(b)); });
    NEDGES.forEach(([a, b]) => link(a, b));
    this.N = N; this.adj = adj; this.nav();
    for (const l of Object.keys(LANES) as LaneName[]) {
      const f = LPTS[l], pts: Pt[] = f ? f() : LANES[l].map(n => N[n]!), cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + hyp(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
      this.L[l] = { pts, cum, len: cum[cum.length - 1]! };
    }
  }

  pos(n: string): Pt { return this.N[n]!; }

  /** 쌍둥이 포탑: 넥서스에서 본진 입구 쪽 두 개 */
  twin(k: 'B' | 'R', ti: number): Pt { const [x, y] = this.pos(k === 'B' ? 'bN' : 'rN'), d = ti ? [4.5, -1.5] : [1.5, -4.5], s = k === 'B' ? 1 : -1; return [x + d[0]! * s, y + d[1]! * s]; }

  /** 라인 위의 점 (s=0 블루 넥서스 → 1 레드 넥서스) */
  lane(l: LaneName, s: number): Pt {
    const L = this.L[l]!, rest = Math.max(0, Math.min(1, s)) * L.len;
    for (let i = 1; i < L.pts.length; i++) if (rest <= L.cum[i]! || i === L.pts.length - 1) {
      const a = L.pts[i - 1]!, b = L.pts[i]!, f = (rest - L.cum[i - 1]!) / ((L.cum[i]! - L.cum[i - 1]!) || 1);
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    return undefined as never;   // 옛 코드와 같다: 점이 하나뿐인 라인은 없다
  }

  /** 점을 라인에 내린 위치 { s, d(라인까지 거리) } */
  proj(l: LaneName, p: Pt): { d: number; s: number } {
    const L = this.L[l]!, P = L.pts, px = p[0], py = p[1]; let bd = 1e9, bi = 0, bt = 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1]!, b = P[i]!, vx = b[0] - a[0], vy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((px - a[0]) * vx + (py - a[1]) * vy) / ((vx * vx + vy * vy) || 1)));
      const dx = px - a[0] - vx * t, dy = py - a[1] - vy * t, d = Math.sqrt(dx * dx + dy * dy);
      if (d < bd) { bd = d; bi = i; bt = t; }
    }
    return bi ? { d: bd, s: (L.cum[bi - 1]! + bt * (L.cum[bi]! - L.cum[bi - 1]!)) / L.len } : { d: 1e9, s: 0 };
  }

  // ---------- 지형 (0.5% 칸, 1 = 벽) ----------
  private terrain(): void {
    const n = RIFT_WALK.n, w = new Uint8Array(n * n), c = new Float32Array(n * n);
    RIFT_WALK.rows.forEach((row, y) => { for (let i = 0; i < row.length; i++) { const h = parseInt(row[i]!, 16); for (let b = 0; b < 4; b++) w[y * n + i * 4 + b] = (h >> (3 - b)) & 1; } });
    // 벽까지 거리 (칸 단위, 두 번 훑는 근사)
    for (let i = 0; i < n * n; i++) c[i] = w[i] ? 0 : 99;
    const at = (x: number, y: number) => x < 0 || y < 0 || x >= n || y >= n ? 0 : c[y * n + x]!;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (c[i]) c[i] = Math.min(c[i]!, at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.4, at(x + 1, y - 1) + 1.4); }
    for (let y = n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--) { const i = y * n + x; if (c[i]) c[i] = Math.min(c[i]!, at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.4, at(x - 1, y + 1) + 1.4); }
    this.G = n; this.W = w; this.C = c; this.K = n / 100; this.snapC = new Map();
  }

  /** 벽 안(맵 밖 포함)인가 */
  wall(p: Pt): boolean { const x = Math.floor(p[0] * this.K), y = Math.floor(p[1] * this.K); return x < 0 || y < 0 || x >= this.G || y >= this.G || this.W[y * this.G + x] === 1; }

  /** 두 점 사이가 벽에 막히지 않았나 */
  los(a: Pt, b: Pt): boolean {
    const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.ceil(Math.sqrt(dx * dx + dy * dy) / .2), K = this.K, G = this.G, W = this.W;
    for (let i = 1; i <= n; i++) { const f = i / n, x = Math.floor((a[0] + dx * f) * K), y = Math.floor((a[1] + dy * f) * K); if (x < 0 || y < 0 || x >= G || y >= G || W[y * G + x]) return false; }
    return true;
  }

  /** 벽 안(또는 벽에 너무 붙은) 점을 가장 가까운 길 위로. min = 벽에서 떨어져야 하는 칸 수 */
  snap(p: Pt, min = 0): Pt {
    const G = this.G, K = this.K, cx = Math.floor(p[0] * K), cy = Math.floor(p[1] * K), ok = (x: number, y: number) => x >= 0 && y >= 0 && x < G && y < G && this.C[y * G + x]! > min;
    if (ok(cx, cy)) return p;
    const key = (cy * G + cx) * 8 + min, hit = this.snapC.get(key); if (hit) return hit;
    let best: Pt | null = null, bd = 1e9;
    for (let r = 1; r < 60 && (!best || r <= bd + 1); r++) for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x += (y === cy - r || y === cy + r) ? 1 : 2 * r) {
      if (!ok(x, y)) continue; const d = hyp(x - cx, y - cy); if (d < bd) { bd = d; best = [(x + .5) / K, (y + .5) / K]; }
    }
    best ||= p; this.snapC.set(key, best); return best;
  }

  /** p 근처(r %)에서 벽에서 가장 먼 자리 */
  center(p: Pt, r: number): Pt {
    const G = this.G, K = this.K, cx = Math.floor(p[0] * K), cy = Math.floor(p[1] * K), R = Math.round(r * K); let best: Pt | null = null, bc = 0;
    for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) { if (x < 0 || y < 0 || x >= G || y >= G) continue; const c = this.C[y * G + x]! - hyp(x - cx, y - cy) * .3; if (c > bc) { bc = c; best = [(x + .5) / K, (y + .5) / K]; } }
    return best || this.snap(p, 2);
  }

  /** 길찾기 그물: 이름 있는 노드 + 3% 칸마다 가장 넓은 자리 하나. 서로 보이는 가까운 점끼리 잇는다 */
  private nav(): void {
    const G = this.G, B = 6, D = (a: Pt, b: Pt) => hyp(a[0] - b[0], a[1] - b[1]); let P: Pt[] = Object.values(this.N).map(p => [...p] as Pt);
    for (let by = 0; by < G; by += B) for (let bx = 0; bx < G; bx += B) {
      let best = -1, bc = 0;
      for (let y = by; y < by + B && y < G; y++) for (let x = bx; x < bx + B && x < G; x++) { const c = this.C[y * G + x]!; if (c > bc) { bc = c; best = y * G + x; } }
      if (best < 0) continue; const q: Pt = [(best % G + .5) / this.K, (Math.floor(best / G) + .5) / this.K];
      if (!P.some(o => D(o, q) < 1.2)) P.push(q);
    }
    const link = () => { const adj: [number, number][][] = P.map(() => []); for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const d = D(P[i]!, P[j]!); if (d <= 8 && this.los(P[i]!, P[j]!)) { adj[i]!.push([j, d]); adj[j]!.push([i, d]); } } return adj; };
    let adj = link();
    // 다른 점과 이어지지 않는 외딴 점은 뺀다
    const seen = new Set([0]), todo = [0]; while (todo.length) { const u = todo.pop()!; for (const [v] of adj[u]!) if (!seen.has(v)) { seen.add(v); todo.push(v); } }
    if (seen.size < P.length) { P = P.filter((_, i) => seen.has(i)); adj = link(); }
    const bk = new Map<number, number[]>(), bkey = (p: Pt) => Math.floor(p[1] / 4) * 32 + Math.floor(p[0] / 4);
    P.forEach((p, i) => { const k = bkey(p), l = bk.get(k); if (l) l.push(i); else bk.set(k, [i]); });
    this.P = P; this.padj = adj; this.bk = bk; this.rc = new Map();
  }

  /** p에서 보이는 가장 가까운 그물 점 (없으면 가장 가까운 점, 근처에 점이 없으면 -1) */
  nodeNear(p: Pt): number {
    const cand: [number, number][] = [], bx = Math.floor(p[0] / 4), by = Math.floor(p[1] / 4);
    for (let y = by - 2; y <= by + 2; y++) for (let x = bx - 2; x <= bx + 2; x++) { const l = this.bk.get(y * 32 + x); if (l) for (const i of l) { const q = this.P[i]!, dx = q[0] - p[0], dy = q[1] - p[1]; cand.push([Math.sqrt(dx * dx + dy * dy), i]); } }
    // 가장 가까운 점이 보이면 바로 — 아니면 가까운 순으로 정렬해 찾는다. 같은 거리면 먼저 넣은 점 (안정 정렬)
    let mi = -1; for (let j = 0; j < cand.length; j++) if (mi < 0 || cand[j]![0] < cand[mi]![0]) mi = j;
    if (mi >= 0 && this.los(p, this.P[cand[mi]![1]]!)) return cand[mi]![1];
    cand.sort((a, b) => a[0] - b[0]);
    for (const [, i] of cand) if (this.los(p, this.P[i]!)) return i;
    return cand.length ? cand[0]![1] : -1;
  }

  /** 그물 위 최단 경로 (A*, 결과는 기억해 둔다). 점수는 Float32 — 옛 코드와 같은 반올림 */
  route(a: number, b: number): number[] {
    const key = a * 4096 + b, hit = this.rc.get(key); if (hit) return hit;
    const P = this.P, n = P.length, h = (i: number) => { const dx = P[i]![0] - P[b]![0], dy = P[i]![1] - P[b]![1]; return Math.sqrt(dx * dx + dy * dy); };
    if (!this.rw || this.rw.n !== n) this.rw = { n, gs: new Float32Array(n), prev: new Int32Array(n), done: new Uint8Array(n) };
    const gs = this.rw.gs.fill(1e9), prev = this.rw.prev.fill(-1), done = this.rw.done.fill(0);
    // 힙: 값 배열 · 점 배열 (비교 · 자리 바꿈 순서가 결과를 정하므로 옛 코드 그대로)
    const hk = [h(a)], hv = [a]; gs[a] = 0;
    const sw = (i: number, j: number) => { const k = hk[i]!; hk[i] = hk[j]!; hk[j] = k; const v = hv[i]!; hv[i] = hv[j]!; hv[j] = v; };
    const push = (k: number, v: number) => { let i = hk.push(k) - 1; hv.push(v); while (i > 0) { const q = (i - 1) >> 1; if (hk[q]! <= hk[i]!) break; sw(q, i); i = q; } };
    const pop = () => {
      const top = hv[0]!, lk = hk.pop()!, lv = hv.pop()!, L = hk.length;
      if (L) { hk[0] = lk; hv[0] = lv; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < L && hk[l]! < hk[m]!) m = l; if (r < L && hk[r]! < hk[m]!) m = r; if (m === i) break; sw(m, i); i = m; } }
      return top;
    };
    while (hk.length) {
      const u = pop(); if (done[u]) continue; done[u] = 1; if (u === b) break;
      for (const [v, w] of this.padj[u]!) { const g2 = gs[u]! + w; if (g2 < gs[v]!) { gs[v] = g2; prev[v] = u; push(g2 + h(v), v); } }
    }
    const out: number[] = []; for (let c = b; c >= 0; c = prev[c]!) out.push(c); out.reverse();
    if (this.rc.size > 60000) this.rc.clear();   // 결과는 같고 다시 찾는 횟수만 준다
    this.rc.set(key, out); return out;
  }

  /** 걸어가는 길 (꺾이는 점들): 바로 보이면 곧장, 아니면 그물을 따라가되 보이는 데까지는 질러간다 */
  path(start: Pt, to: Pt): Pt[] {
    if (this.los(start, to)) return [to];
    // 바로 옆인데 벽 모서리에 살짝 걸린 경우: 갈 수 있는 데까지만 간다
    const dd = hyp(to[0] - start[0], to[1] - start[1]);
    if (dd < 4) {
      let q: Pt | null = null; for (let f = .2; f < dd; f += .2) { const c: Pt = [start[0] + (to[0] - start[0]) * f / dd, start[1] + (to[1] - start[1]) * f / dd]; if (this.wall(c)) break; q = c; }
      if (!q) return [start]; if (dd < 2.5 || hyp(to[0] - q[0], to[1] - q[1]) < 1.6) return [q];
    }
    const a = this.nodeNear(start), b = this.nodeNear(to); if (a < 0 || b < 0) return [to];
    const pts = this.route(a, b).map(i => this.P[i]!); if (this.los(this.P[b]!, to)) pts.push(to);   // 목적지가 벽 뒤 구석이면 가장 가까운 길목까지만
    const out: Pt[] = []; let cur = start, i = 0;
    while (i < pts.length) { let j = Math.min(pts.length - 1, i + 10); while (j > i && !this.los(cur, pts[j]!)) j--; out.push(pts[j]!); cur = pts[j]!; i = j + 1; }
    return out;
  }

  /** 피해야 할 곳(bad: 상대 포탑 사거리)을 지나지 않는 길. 없으면 null */
  safePath(start: Pt, to: Pt, bad: (p: Pt) => unknown): Pt[] | null {
    const a = this.nodeNear(start), b = this.nodeNear(to); if (a < 0 || b < 0) return null;
    const P = this.P, n = P.length, gs = new Float32Array(n).fill(1e9), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n), h = (i: number) => { const dx = P[i]![0] - P[b]![0], dy = P[i]![1] - P[b]![1]; return Math.sqrt(dx * dx + dy * dy); };
    const ok = (i: number) => i === a || i === b || !bad(P[i]!), open: [number, number][] = [[h(a), a]]; gs[a] = 0;
    while (open.length) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i]![0] < open[bi]![0]) bi = i;
      const [, u] = open.splice(bi, 1)[0]!; if (done[u]) continue; done[u] = 1; if (u === b) break;
      for (const [v, w] of this.padj[u]!) { if (!ok(v)) continue; const g2 = gs[u]! + w; if (g2 < gs[v]!) { gs[v] = g2; prev[v] = u; open.push([g2 + h(v), v]); } }
    }
    // 끝까지 가는 안전한 길이 없으면 목적지에 가장 가까운 안전한 점까지 (포탑 사거리 가장자리에서 기다린다)
    let end = b; if (!done[b]) { let best = 1e9; end = -1; for (let i = 0; i < n; i++) if (done[i] && h(i) < best) { best = h(i); end = i; } if (end < 0 || end === a) return null; }
    const pts: Pt[] = []; for (let c = end; c >= 0; c = prev[c]!) pts.unshift(P[c]!); if (end === b && this.los(P[b]!, to) && !bad(to)) pts.push(to);
    const clear = (x: Pt, y: Pt) => { if (!this.los(x, y)) return false; const d = hyp(y[0] - x[0], y[1] - x[1]); for (let f = 1; f < d; f += 1) if (bad([x[0] + (y[0] - x[0]) * f / d, x[1] + (y[1] - x[1]) * f / d])) return false; return true; };
    const out: Pt[] = []; let cur = start, i = 0;
    while (i < pts.length) { let j = Math.min(pts.length - 1, i + 10); while (j > i && !clear(cur, pts[j]!)) j--; out.push(pts[j]!); cur = pts[j]!; i = j + 1; }
    return out;
  }

  /** 걸어서 가는 거리 */
  wdist(a: Pt, b: Pt): number { if (this.los(a, b)) return hyp(a[0] - b[0], a[1] - b[1]); let d = 0, c = a; for (const q of this.path(a, b)) { d += hyp(q[0] - c[0], q[1] - c[1]); c = q; } return d; }
}
