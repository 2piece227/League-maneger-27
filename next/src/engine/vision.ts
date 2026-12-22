// 시야: 와드 설치 · 제거 · 시야 장악률 · 부쉬 — 옛 js/vision.js의 Vision과 같은 결과 (정답지 대조: --next vision)
//  - 장신구(투명 와드): 라이너 · 정글이 와드 자리 근처를 지날 때
//  - 서포터: 서폿 아이템 충전으로 자주 박고, 4분 이후 렌즈로 근처 상대 투명 와드를 지운다
//  - 제어 와드: 산 만큼 박는다(사람당 하나, 상대에게 들키면 부서진다)
//  - 와드 자리: v3는 솔랭 와드 자료(data/ward-spots.json), 팀 지시(깊게 · 보통 · 우리 정글)와 다음 오브젝트에 따라
//   옛 코드와 다른 점: 엔진 함수(Sim) · 맵(Rift) · 아이템(Stats)을 전역에서 찾지 않고 받아서 쓴다. 계산 순서는 그대로
import { DMath } from '../core/dmath';
import type { Pt, LaneName } from './map';

export type Side = 'B' | 'R';
export type WardType = 'stealth' | 'control';
export interface Item { n: string; [k: string]: unknown }
/** 시야가 쓰는 선수 상태 (경기 상태의 일부) */
export interface VPlayer {
  side: Side; role: string; pos: Pt; dead?: boolean; recall?: unknown; tpCh?: unknown;
  trinket?: Item | null; inv: (Item | null)[]; wards: number; build: { sup?: Item; start?: Item };
  wardsPlaced?: number; wardsKilled?: number; supCd?: number; trkCd?: number; lensCd?: number; fx?: { vision?: unknown };
}
export interface Ward { side: Side; type: WardType; at: Pt; t: number; until: number; by: VPlayer }
interface ObjState { at?: number; until?: number }
/** 시야가 쓰는 경기 상태 */
export interface VGame {
  t: number; v3?: boolean; r: () => number; pl: VPlayer[]; wards: Ward[]; vis?: Record<Side, number>;
  side: Record<Side, { ins: { vision: string }; thp: Record<LaneName, number[]>; wardsKilled?: number }>;
  obj: Record<string, ObjState>;
  wv?: Record<LaneName, Record<Side, { n: number; p: Pt }[]>>;
}
/** 와드 자리 자료 한 곳 (data/ward-spots.json) */
export interface WardSpot { at: Pt; n: number; early: number; own?: boolean | number; foe?: boolean | number }

/** 시야가 빌려 쓰는 것 */
export interface VisionEnv {
  Sim: { dist(a: Pt, b: Pt): number; min(g: VGame): number; fountain(k: Side): Pt; toward(at: Pt, k: Side, d: number): Pt; PIT: Record<string, string> };
  Rift: { pos(n: string): Pt; TOWER: Record<Side, Record<LaneName, readonly string[]>> };
  Stats: { it(n: string): Item | null };
}

const LANES: LaneName[] = ['top', 'mid', 'bot'];
const mir = (p: Pt): Pt => [100 - p[0], 100 - p[1]];
const other = (k: Side): Side => k === 'B' ? 'R' : 'B';

// 와드 자리 (맵 %): 강가 · 둥지 입구 · 정글 입구. OWN: 블루 기준 자기 정글 쪽 (레드는 뒤집는다)
const RIVER: Pt[] = [[19, 22], [81, 78], [43, 40], [57, 58], [36, 37], [63, 63], [46, 52], [54, 47], [13, 17], [87, 83], [29, 30], [71, 70], [24, 27], [76, 73], [40, 33], [60, 67], [50, 50], [33, 44], [67, 56]];
const OWN: Pt[] = [[24, 58], [38, 70], [28, 44], [47, 80], [17, 40], [33, 60], [58, 86], [12, 55], [44, 64]];
const LANE_PTS: Record<LaneName, Pt[]> = { top: [[19, 22], [13, 17], [29, 30]], mid: [[43, 40], [57, 58], [46, 52], [54, 47]], bot: [[81, 78], [87, 83], [71, 70]] };
/** 설치 한도: 투명 와드는 한 사람당 3개(넘으면 가장 오래된 것이 사라진다), 제어 와드는 1개 */
const LIMIT: Record<WardType, number> = { stealth: 3, control: 1 };
/** 부쉬 [x, y, 반지름] %, 아래쪽 절반만 적고 위쪽은 점대칭 */
const BUSH0: [number, number, number][] = [[56.5, 57, 1.3], [59.5, 54.5, 1.3], [66.9, 57.9, 1.4], [69.8, 70.6, 1.4], [57, 66.1, 1.3], [83.6, 84.3, 1.8], [87, 80.3, 1.3], [79.5, 88, 1.4],
  [60.5, 82, 1.3], [45.3, 65.5, 1.3], [74.8, 71.4, 1.4], [67.5, 77.2, 1.2], [77.5, 65.9, 1.2]];
const BUSH = BUSH0.concat(BUSH0.map(([x, y, r]) => [100 - x, 100 - y, r] as [number, number, number]));
const BUSH_R2 = BUSH.map(b => DMath.pow(b[2] + .6, 2));   // 몸이 걸치면 안으로 친다

export class Vision {
  static readonly RIVER = RIVER; static readonly OWN = OWN; static readonly LANE_PTS = LANE_PTS; static readonly LIMIT = LIMIT; static readonly BUSH0 = BUSH0;
  readonly BUSH = BUSH;
  /** 솔랭 와드 자리 (없으면 옛 고정 자리) */
  SD: WardSpot[] | null = null;
  private dw = new Map<string, number[] & { sd?: WardSpot[] }>();
  private cv = new Uint8Array(25 * 25);

  constructor(private env: VisionEnv) {}

  spots(g: VGame, k: Side): Pt[] {
    if (g.v3 && this.SD) return this.dataSpots(g, k, this.SD);
    const ins = g.side[k].ins.vision, own = OWN.map(p => k === 'B' ? p : mir(p)), foe = OWN.map(p => k === 'B' ? mir(p) : p);
    return ins === 'deep' ? [...RIVER, ...foe] : ins === 'home' ? [...own, ...RIVER.slice(0, 6)] : [...RIVER, ...own.slice(0, 2)];
  }

  /** v3: 많이 박힌 자리 · 지금 시간대(14분 전후)에 많이 박힌 자리일수록 앞에. 순서는 가중치를 따르는 무작위 */
  private dataSpots(g: VGame, k: Side, SD: WardSpot[]): Pt[] {
    const ins = g.side[k].ins.vision, m = this.env.Sim.min(g), ck = (m < 14 ? 'e' : 'l') + ins;
    let iw = this.dw.get(ck);
    if (!iw || iw.sd !== SD) {
      iw = SD.map(s => 1 / Math.max(s.n * (m < 14 ? s.early * 2 + .05 : (1 - s.early) * 1.4 + .1) * (ins === 'deep' ? (s.foe ? 2 : 1) : ins === 'home' ? (s.own ? 2 : s.foe ? .6 : 1) : 1), 1e-6));
      iw.sd = SD; this.dw.set(ck, iw);
    }
    const w = iw;
    return SD.map((s, i) => ({ at: k === 'B' ? s.at : mir(s.at), key: DMath.pow(g.r(), w[i]!) })).sort((a, b) => b.key - a.key).slice(0, 24).map(x => x.at);
  }

  near(arr: Ward[], at: Pt, r: number): Ward | undefined { return arr.find(w => this.env.Sim.dist(w.at, at) < r); }

  place(g: VGame, p: VPlayer, type: WardType, at: Pt, life?: number): void {
    const own = g.wards.filter(w => w.by === p && w.type === type).sort((a, b) => a.t - b.t);
    if (own.length >= LIMIT[type]) { const old = own[0]; g.wards = g.wards.filter(w => w !== old); }
    g.wards.push({ side: p.side, type, at: [at[0] + (g.r() - .5) * 2, at[1] + (g.r() - .5) * 2], t: g.t, until: type === 'control' ? 1e9 : g.t + life!, by: p });
    p.wardsPlaced = (p.wardsPlaced || 0) + 1;
  }

  /** 사람이 떠나도 남는 시야(와드 · 포탑 · 우물)가 이미 비추는 자리인가 */
  lit(g: VGame, k: Side, at: Pt, exact?: boolean): boolean {
    const { Sim, Rift } = this.env;
    if ((g.wards || []).some(w => w.side === k && Sim.dist(w.at, at) < (w.type === 'control' ? 8 : 9) - (exact ? 0 : 2))) return true;
    if (LANES.some(l => Rift.TOWER[k][l].some((n, i) => g.side[k].thp[l][i]! > 0 && Sim.dist(Rift.pos(n), at) < 10))) return true;
    return Sim.dist(Sim.fountain(k), at) < 16;
  }

  /** 그 자리에 와드를 박으면 새로 밝아지는 비율 (와드 시야 원 안 13점 중 아직 어두운 점) */
  gain(g: VGame, k: Side, at: Pt): number {
    let n = 0, d = 0;
    for (let i = -1; i < 12; i++) { const q: Pt = i < 0 ? at : [at[0] + DMath.cos(i * Math.PI / 6) * 6, at[1] + DMath.sin(i * Math.PI / 6) * 6]; n++; if (!this.lit(g, k, q, true)) d++; }
    return d / n;
  }

  lens(p: VPlayer): boolean { return !!p.trinket && p.trinket.n === 'Oracle Lens'; }
  glaive(p: VPlayer): boolean { return p.inv.some(i => i!.n === 'Umbral Glaive'); }

  kill(g: VGame, w: Ward, by?: VPlayer): void {
    g.wards = g.wards.filter(x => x !== w); const k = other(w.side);
    g.side[k].wardsKilled = (g.side[k].wardsKilled || 0) + 1; if (by) by.wardsKilled = (by.wardsKilled || 0) + 1;
  }

  /** 10초마다 (Sim.decide 뒤) */
  tick(g: VGame, m: number): void {
    const { Sim, Rift, Stats } = this.env;
    if (!g.wards) g.wards = [];
    g.wards = g.wards.filter(w => w.until > g.t);
    const objK = ['drag', 'baron', 'herald', 'grubs'].find(o => { const ob = g.obj[o]!; return ob.at && ob.at - g.t < 90 && ob.at - g.t > -60 && (!ob.until || g.t < ob.until); }), obj = objK && g.obj[objK];
    // 정글은 중반부터 렌즈로 바꾸기도 한다 (우물에서)
    g.pl.forEach(p => { if (p.role === 'JGL' && m >= 8 && !this.lens(p) && Sim.dist(p.pos, Sim.fountain(p.side)) < 14 && g.r() < .5) p.trinket = Stats.it('Oracle Lens') || p.trinket; });
    g.pl.forEach(p => {
      if (p.dead || p.recall || p.tpCh || g.t < 90) return;
      const sp = this.spots(g, p.side);
      // 다음 오브젝트 앞이면 둥지 입구가 먼저
      const pref = objK ? [Sim.toward(Rift.pos(Sim.PIT[objK]!), p.side, 7), ...sp] : sp;
      // 서폿 아이템 퀘스트 완료(7분쯤): 우물에 안 가도 자동으로 바뀐다
      if (p.role === 'SUP' && m >= 7 && p.build.sup && p.build.start && p.inv.some(i => i!.n === p.build.start!.n)) { const i = p.inv.findIndex(x => x!.n === p.build.start!.n); p.inv[i] = p.build.sup; }
      // 새로 밝아지는 면적이 가장 큰 자리 (절반 넘게 겹치면 박지 않는다). 우선 자리(오브젝트 입구 등)는 조금 더 쳐준다
      const cand = pref.filter(s => Sim.dist(s, p.pos) < (p.role === 'SUP' ? 18 : 10)).map((s, i) => ({ s, v: this.gain(g, p.side, s) + (objK && i === 0 ? .2 : 0) - i * .005 })).filter(x => x.v >= .5).sort((a, b) => b.v - a.v);
      const free = cand.length ? cand[0]!.s : null;
      if (!free) return;
      if (p.role === 'SUP' && m >= 2 && g.t >= (p.supCd || 0)) { this.place(g, p, 'stealth', free, 150); p.supCd = g.t + (g.v3 ? 15 + g.r() * 8 : 18 + g.r() * 10); return; }   // v3: 솔랭 서폿은 분당 1.2개
      // 제어 와드: v3는 솔랭 비율대로 서폿이 대부분
      const cP = g.v3 ? ({ SUP: .55, JGL: .1 } as Record<string, number>)[p.role] ?? .05 : .55;
      if (p.wards > 0 && (obj || !g.wards.some(w => w.by === p && w.type === 'control')) && (obj ? !g.v3 || p.role === 'SUP' || g.r() < cP * 1.6 : g.r() < cP)) { this.place(g, p, 'control', free); p.wards--; return; }
      if (!this.lens(p) && g.t >= (p.trkCd || 0)) { this.place(g, p, 'stealth', free, 90); p.trkCd = g.t + (g.v3 && p.role !== 'JGL' ? (m < 10 ? 200 : 150) : (m < 10 ? 120 : 90)) + g.r() * 20; }
    });
    // 제거: 렌즈(재사용 75초, 반경 7)
    g.pl.forEach(q => {
      if (q.dead || q.recall || !this.lens(q) || g.t < (q.lensCd || 0) || m < 4) return;
      const hit = g.wards.filter(w => w.side !== q.side && w.type === 'stealth' && Sim.dist(w.at, q.pos) < 7);
      if (!hit.length) return;
      q.lensCd = g.t + 75; hit.forEach(w => { if (g.r() < .85) this.kill(g, w, q); });
    });
    // 제어 와드는 상대가 근처(4)에 오면 · 투명 와드는 그림자 검 근처(6)나 상대 제어 와드가 드러낸 것(8 안)을 근처(7)에서
    g.wards.slice().forEach(w => {
      const foes = g.pl.filter(q => q.side !== w.side && !q.dead && !q.recall);
      if (w.type === 'control') { const q = foes.find(q => Sim.dist(q.pos, w.at) < 4); if (q && g.r() < .6) this.kill(g, w, q); return; }
      const gl = foes.find(q => this.glaive(q) && Sim.dist(q.pos, w.at) < 6);
      if (gl && g.r() < .7) return this.kill(g, w, gl);
      const ctl = g.wards.some(c => c.side !== w.side && c.type === 'control' && Sim.dist(c.at, w.at) < 8), q = ctl && foes.find(q => Sim.dist(q.pos, w.at) < 7);
      if (q && g.r() < .6) this.kill(g, w, q);
    });
    // 시야 장악률 (30초마다)
    if (g.t % 30 === 0) g.vis = { B: this.cover(g, 'B'), R: this.cover(g, 'R') };
  }

  other(k: Side): Side { return other(k); }

  /** 그 팀의 시야 원 [x, y, r] */
  sources(g: VGame, k: Side): [number, number, number][] {
    const { Sim, Rift } = this.env, out: [number, number, number][] = [];
    g.pl.forEach(p => { if (p.side === k && !p.dead) out.push([p.pos[0], p.pos[1], (p as any).sight || 10]); });
    (g.wards || []).forEach(w => { if (w.side === k) out.push([w.at[0], w.at[1], w.type === 'control' ? 8 : 9]); });
    LANES.forEach(l => Rift.TOWER[k][l].forEach((n, i) => { if (g.side[k].thp[l][i]! > 0) { const q = Rift.pos(n); out.push([q[0], q[1], 11]); } }));
    // 미니언 웨이브도 시야를 준다 (맵 7%)
    if (g.wv) { const wv = g.wv; LANES.forEach(l => wv[l][k].forEach(w => { if (w.n > .05) out.push([w.p[0], w.p[1], 7]); })); }
    const f = Sim.fountain(k); out.push([f[0], f[1], 14]);
    return out;
  }

  /** sources()와 같은 시야 원들 안에 pos가 있나 (목록을 만들지 않고 바로 검사 — 아주 자주 불린다) */
  inSight(g: VGame, k: Side, pos: Pt): boolean {
    const { Sim, Rift } = this.env, px = pos[0], py = pos[1], hit = (x: number, y: number, r: number) => (x - px) * (x - px) + (y - py) * (y - py) < r * r;
    for (const p of g.pl) if (p.side === k && !p.dead && hit(p.pos[0], p.pos[1], (p as any).sight || 10)) return true;
    for (const w of g.wards || []) if (w.side === k && hit(w.at[0], w.at[1], w.type === 'control' ? 8 : 9)) return true;
    const T = Rift.TOWER[k], thp = g.side[k].thp;
    for (const l of LANES) { const L = T[l]; for (let i = 0; i < L.length; i++) if (thp[l][i]! > 0) { const q = Rift.pos(L[i]!); if (hit(q[0], q[1], 11)) return true; } }
    if (g.wv) for (const l of LANES) for (const w of g.wv[l][k]) if (w.n > .05 && hit(w.p[0], w.p[1], 7)) return true;
    const f = Sim.fountain(k); return hit(f[0], f[1], 14);
  }

  /** 시야 장악률: 25×25 칸(2, 6, … 98) 중 시야 원 안인 칸 % */
  cover(g: VGame, k: Side): number {
    const src = this.sources(g, k), N = 25, on = this.cv; on.fill(0); let c = 0;
    for (const [sx, sy, r] of src) {
      const i0 = Math.max(0, Math.ceil((sx - r - 2) / 4)), i1 = Math.min(N - 1, Math.floor((sx + r - 2) / 4)), j0 = Math.max(0, Math.ceil((sy - r - 2) / 4)), j1 = Math.min(N - 1, Math.floor((sy + r - 2) / 4));
      for (let j = j0; j <= j1; j++) { const y = 2 + j * 4; for (let i = i0; i <= i1; i++) { const x = 2 + i * 4; if (!on[j * N + i] && DMath.pow(sx - x, 2) + DMath.pow(sy - y, 2) < r * r) { on[j * N + i] = 1; c++; } } }
    }
    return Math.round(c / (N * N) * 100);
  }

  /** 그 자리가 들어 있는 부쉬 번호 (없으면 -1) */
  bushAt(pos: Pt): number { const px = pos[0], py = pos[1]; for (let i = 0; i < BUSH.length; i++) { const b = BUSH[i]!; if (DMath.pow(b[0] - px, 2) + DMath.pow(b[1] - py, 2) < BUSH_R2[i]!) return i; } return -1; }

  /** k팀이 그 자리를 보나: 시야 원 안 + 부쉬 안이면 같은 부쉬에 있거나(바로 옆 2.5 포함) 그 부쉬에 와드가 있어야 */
  seen(g: VGame, k: Side, pos: Pt): boolean {
    if (!this.inSight(g, k, pos)) return false;
    const b = this.bushAt(pos); if (b < 0) return true;
    return g.pl.some(p => p.side === k && !p.dead && (this.bushAt(p.pos) === b || this.env.Sim.dist(p.pos, pos) < 2.5)) || (g.wards || []).some(w => w.side === k && this.bushAt(w.at) === b);
  }

  /** 갱 회피: 그 라인 강가 근처에 실제로 와드가 있나 (천리안: 바텀 · 미드는 늘) */
  wardOn(g: VGame, k: Side, lane: LaneName): boolean {
    const pts = LANE_PTS[lane] || [];
    if ((g.wards || []).some(w => w.side === k && pts.some(q => this.env.Sim.dist(q, w.at) < 12))) return true;
    return lane !== 'top' && g.pl.some(p => p.side === k && !p.dead && (p.fx || {}).vision);
  }
}
