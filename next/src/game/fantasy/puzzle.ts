// 이벤트 › 기간 이벤트 › 2026 한 해를 돌아보며 (2026 챔피언 퍼즐): 퀘스트로 조각을 받아 올해 우승팀 그림을 완성한다
//   조각은 무작위 (중복 있음) · 한 판의 중복 3개 = 그 판의 빈 칸 하나. 이벤트 퀘스트만 그 대회의 없는 조각을 확정으로 준다
//   횟수 · 조각 수 · 보상은 서버와 같은 값: supabase/migrations/20270101000000_fz_puz26.sql. 화면은 ui/react/screens/fantasy/FantasyPuzzle.tsx
import type { Dict } from '../../engine/types';
import { openPuzzleOdds, openPuzzleStage, openPuzzleStory } from '../../ui/react';
import { $ } from './env';
import { Fantasy } from './club';
import { FzEvent } from './events';
import { FzDraw } from './draw';
import { PackFX } from './pack-fx';
import { Packs } from './packs';
import { STORY, type PuzzleStory } from './puzzle-story';
import { FzSrv } from './server';
import { Wallet } from './wallet';

export interface PuzzleBoard { name: string; img: string; ar: string; cols: number; rows: number; story: PuzzleStory; special?: 1 }
/** n: 목표 횟수 · pc: 무작위 조각 수 · b: 없는 조각을 확정으로 줄 판 번호 · sp: 월즈(마지막 판) 조각 */
export interface PuzzleQuest { k: 'play' | 'win' | 'pack' | 'up' | 'days' | 'all'; n?: number; lb: string; pc?: number; b?: number; sp?: 1 }
/** 조각 보상: c 코인 · p 팩 id · w 확률(%) */
export interface PuzzlePrize { c?: number; p?: string; w?: number }
export interface PuzzlePull { k: string; isNew: boolean; r?: PuzzlePrize }
type Kind = 'daily' | 'weekly' | 'once';
type BoardId = number | 'sp';
/** 조각 무대의 정리 화면 번호 */
export const PZ_SUM = 99;

const BOARDS: PuzzleBoard[] = [
  { name: '퍼스트 스탠드', img: 'assets/img/puzzle/fs26.webp', ar: '1032 / 671', cols: 2, rows: 2, story: STORY.fs },   // ar: 그림 비율 (판 모양이 그림을 따른다)
  { name: 'EWC', img: 'assets/img/puzzle/ewc26.webp', ar: '1000 / 667', cols: 3, rows: 2, story: STORY.ewc },
  { name: 'MSI', img: 'assets/img/puzzle/msi26.webp', ar: '557 / 359', cols: 3, rows: 3, story: STORY.msi },
  // 마지막 판 월즈 (2×2): 무작위로는 안 나온다. 4-1 = 이벤트 퀘스트를 모두 완료 · 4-2~4-4 = 위 세 판의 완성 보상
  { name: '월즈', img: 'assets/img/puzzle/worlds26.webp', ar: '799 / 533', cols: 2, rows: 2, story: STORY.worlds, special: 1 },
];

Object.assign(FzEvent, {
  PUZ_V: 26,   // 세이브의 퍼즐 기록 번호 (예전 퍼즐판 조각은 쓰지 않는다)
  PTK_OLD: { id: 'puz', name: '행운의 퍼즐판', title: 'LUCKY PUZZLE', until: '2026-12-22', conv: 50 },   // 예전 퍼즐 토큰: 남은 것을 코인으로 바꿔 준다
  // 날짜는 오전 10시에 바뀐다: 12월 24일 10시 ~ 1월 14일 10시 (3주)
  PUZ_EV: { id: 'puz26', name: '2026 한 해를 돌아보며', title: '2026 CHAMPIONS PUZZLE', from: '2026-12-24', until: '2027-01-13',
    daily: [
      { k: 'play', n: 3, lb: '공식 경기 3판 치르기', pc: 1 },
      { k: 'pack', n: 2, lb: '팩 2개 열기', pc: 1 },
    ],
    weekly: [
      { k: 'days', n: 4, lb: '일일 퀘스트 4일 모두 완료', pc: 2 },
      { k: 'win', n: 10, lb: '공식 경기 10승', pc: 2 },
      { k: 'up', n: 10, lb: '강화 10번 시도', pc: 2 },
    ],
    once: [
      { k: 'win', n: 5, lb: '공식 경기 5승', b: 0 },
      { k: 'play', n: 10, lb: '공식 경기 10판 치르기', b: 0 },
      { k: 'pack', n: 15, lb: '팩 15개 열기', b: 1 },
      { k: 'up', n: 15, lb: '강화 15번 시도', b: 1 },
      { k: 'win', n: 20, lb: '공식 경기 20승', b: 2 },
      { k: 'play', n: 40, lb: '공식 경기 40판 치르기', b: 2 },
      { k: 'all', lb: '이벤트 퀘스트 6개 모두 완료', sp: 1 },
    ] } as { id: string; name: string; title: string; from: string; until: string } & Record<Kind, PuzzleQuest[]>,
  PUZ: { boards: BOARDS },
  PUZ_RW: [['plus', 3], ['highlight', 2], ['elite-pick', 1]],   // 판 완성 보상 [팩 id, 개수] (+ 월즈 조각 1개)
  PUZ_SP: { pack: 'icon-sure', n: 1 },   // 월즈 판 완성 보상
  // 새 조각을 하나 맞출 때마다 이 중 하나 [보통 판, 월즈 판]. 판 완성 보상과 같은 팩은 넣지 않는다 (받은 팩 목록에서 섞인다)
  PUZ_PRIZE: [
    [{ c: 1000, w: 35 }, { c: 2000, w: 20 }, { p: 'rookie', w: 20 }, { p: 'mat', w: 17 }, { p: 'staff', w: 5 }, { p: 'pro', w: 3 }],
    [{ p: 'lc-worlds', w: 100 }],   // 월즈 조각은 다른 보상: 2022 월즈 우승 팩
  ] as PuzzlePrize[][],
  DUP_COIN: 100,   // 중복 조각이 나오면 1개당 🪙
  DUP_FILL: 3,   // 한 판의 중복 조각이 이만큼 모이면 원하는 빈 칸 하나를 채운다

  pkLabel(pk: Dict): string { return pk.fixed && pk.role ? `${$.G.ROLE_KO[pk.role] || pk.role} ${pk.name}` : pk.name; },

  // ---------- 판 · 조각 ----------
  /** 세이브의 퍼즐 기록 (예전 퍼즐판 기록이면 새로 만든다) */
  puzP(): Dict { const F = Fantasy.F(); if (!F.puzzle || F.puzzle.v !== this.PUZ_V) F.puzzle = { v: this.PUZ_V, have: {}, rew: {} }; return F.puzzle; },
  puzReg(): PuzzleBoard[] { return BOARDS.filter(B => !B.special); },
  /** 판 bi의 조각 이름들: '1-1' ~ */
  puzKeys(bi: number): string[] { const B = BOARDS[bi]!; return Array.from({ length: B.cols * B.rows }, (_, i) => `${bi + 1}-${i + 1}`); },
  /** 무작위로 나오는 조각 전부 */
  puzAll(): string[] { return this.puzReg().flatMap((_: PuzzleBoard, bi: number) => this.puzKeys(bi)); },
  /** 서버 없이: 새 조각 k의 보상 뽑기 */
  puzRoll(k: string): PuzzlePrize { const L = this.PUZ_PRIZE[BOARDS[+k.split('-')[0]! - 1]!.special ? 1 : 0]!; let x = Math.random() * 100; return L.find((r: PuzzlePrize) => (x -= r.w!) < 0) || L[0]!; },
  puzPrizeName(r: PuzzlePrize): string { return r.p ? this.pkLabel(Packs.mk(r.p)) : `🪙 ${r.c!.toLocaleString()}`; },
  /** 조각 보상으로 받은 팩을 받은 팩 목록에 넣는다 (코인은 서버 · puzPay가 이미 줬다) */
  puzKeep(out: PuzzlePull[]) { const F = Fantasy.F(); out.forEach(o => { if (o.r?.p) (F.gift ||= []).push(o.r.p); }); FzDraw._gv++; this.save(); },
  /** 조각 보상 팩들을 이어서 연다. 못 열면 받은 팩 목록에 그대로 남는다 */
  puzOpenPrizes(ids: string[], after: () => void) {
    const id = ids[0]; if (!id) return after();
    const n = ids.filter(x => x === id).length, next = () => this.puzOpenPrizes(ids.filter(x => x !== id), after), F = Fantasy.F(), drop = () => { for (let i = 0; i < n; i++) { const at = F.gift.indexOf(id); if (at >= 0) F.gift.splice(at, 1); } };
    if (Fantasy.srvNo()) return after();
    if (FzDraw.on() && !Fantasy.admin()) return void FzDraw.ent(id, n, next, drop);
    drop(); this.puzOpenMany(id, n, next);
  },
  /** 서버 없이 할 때 코인 주기 (관리자는 코인이 무한이라 표시만) */
  puzPay(c: number) { if (c && !Fantasy.F().admin) Wallet.gain(c, 'dup'); },
  puzPct(): string { return (100 / this.puzAll().length).toFixed(2) + '%'; },
  puzFull(bi: number): boolean { const H = this.puzP().have; return this.puzKeys(bi).every((k: string) => H[k]); },
  puzSpI(): number { return BOARDS.findIndex(B => B.special); },
  puzSpFull(): boolean { return this.puzFull(this.puzSpI()); },
  /** 한 판의 중복 조각 수 */
  puzDup(H: Record<string, number>, bi: number): number { return this.puzKeys(bi).reduce((n: number, k: string) => n + Math.max(0, (H[k] || 0) - 1), 0); },
  // 퍼즐판 그림: 조각은 직소 퍼즐 모양(볼록 · 오목). 이웃한 두 조각은 같은 경계선을 쓰므로 빈틈없이 맞물린다. 볼록 방향은 판 번호로 고정
  puzGeo(bi: number) {
    const B = BOARDS[bi]!, [W, Hh] = B.ar.split('/').map(Number) as [number, number], cw = W / B.cols, ch = Hh / B.rows, m = Math.min(cw, ch);
    let seed = (bi + 1) * 9301; const rnd = () => (seed = (seed * 16807) % 2147483647) % 2 ? 1 : -1;
    const grid = (rows: number, cols: number) => Array.from({ length: rows }, () => Array.from({ length: cols }, rnd)), hs = grid(B.rows - 1, B.cols), vs = grid(B.rows, B.cols - 1);   // hs[r][c]: r행 아래 경계 · vs[r][c]: c열 오른쪽 경계
    const f = (n: number) => Math.round(n * 10) / 10;
    // (x0,y0)→(x1,y1) 경계. bv: 볼록이 튀어나가는 방향 (없으면 직선)
    const edge = (x0: number, y0: number, x1: number, y1: number, bv: [number, number] | false) => {
      if (!bv) return `L${f(x1)},${f(y1)}`;
      const P = (a: number, k: number) => `${f(x0 + (x1 - x0) * a + bv[0] * k * m)},${f(y0 + (y1 - y0) * a + bv[1] * k * m)}`;
      return `L${P(.36, 0)}C${P(.42, 0)} ${P(.28, .22)} ${P(.5, .22)}C${P(.72, .22)} ${P(.58, 0)} ${P(.64, 0)}L${f(x1)},${f(y1)}`;
    };
    const piece = (r: number, c: number) => { const x = c * cw, y = r * ch;
      return `M${f(x)},${f(y)}` + edge(x, y, x + cw, y, r > 0 && [0, hs[r - 1]![c]!]) + edge(x + cw, y, x + cw, y + ch, c < B.cols - 1 && [vs[r]![c]!, 0])
        + edge(x + cw, y + ch, x, y + ch, r < B.rows - 1 && [0, hs[r]![c]!]) + edge(x, y + ch, x, y, c > 0 && [vs[r]![c - 1]!, 0]) + 'Z'; };
    return { B, W, Hh, cw, ch, m, piece };
  },

  // ---------- 퀘스트 → 조각 ----------
  /** 화면을 열 때: 서버가 센 진행을 받아 온다. 받은 뒤 다시 그리면 또 불리므로 10초에 한 번만 */
  async puzSync(after: () => void) {
    if (!Fantasy.on() || !this.live(this.PUZ_EV.id) || !FzSrv.on() || Fantasy.F().admin || Date.now() - (this._pzAt || 0) < 1e4) return;
    this._pzAt = Date.now(); if (await FzSrv.puzLoad()) after();
  },
  async puzQuest(kind: Kind, i: number, b: HTMLButtonElement, redraw: () => void) {
    const E = this.PUZ_EV, X = this.st(E.id); if (this.mState(E, X, kind, i) !== 'ok' || Fantasy.srvNo()) return;
    let r: { out: PuzzlePull[]; coin: number } | null;
    if (FzSrv.on() && !Fantasy.F().admin) { b.disabled = true; r = await FzSrv.puzQuest(kind, i); }   // 서버가 뽑는다
    else r = this.puzGive(E[kind][i], kind, i, X);
    this.save(); this.badge(); if (!r) return redraw();
    this.puzKeep(r.out); const { out, coin } = r, P = this.puzP(), PL = (P.pulled ||= {}); out.forEach(o => { PL[o.k] = (PL[o.k] || 0) + 1; });   // 받은 기록 (화면용)
    this.puzOpen(out, coin, this.puzNews(), redraw);
  },
  /** 관리자(서버 없이): 조각을 바로 준다 */
  puzGive(m: PuzzleQuest, kind: Kind, i: number, X: Dict): { out: PuzzlePull[]; coin: number } {
    const E = this.PUZ_EV, H = this.puzP().have, any = (L: string[]) => L[Math.floor(Math.random() * L.length)]!, out: PuzzlePull[] = [];
    const add = (k: string) => { out.push(H[k] ? { k, isNew: false } : { k, isNew: true, r: this.puzRoll(k) }); H[k] = (H[k] || 0) + 1; }, miss = (L: string[]) => L.filter(k => !H[k]);
    this.bag(X, kind).got[i] = 1; if (kind === 'daily' && E.daily.every((_: PuzzleQuest, j: number) => X.d.got[j])) X.w.c.days = (X.w.c.days || 0) + 1;
    if (m.sp) add(`${this.puzSpI() + 1}-1`);
    else if (m.b != null) { const a = miss(this.puzKeys(m.b)), b = miss(this.puzAll()); add(any(a.length ? a : b.length ? b : this.puzKeys(m.b))); }
    else for (let n = 0; n < (m.pc || 1); n++) add(any(this.puzAll()));
    const coin = out.reduce((n, o) => n + (o.isNew ? o.r!.c || 0 : this.DUP_COIN), 0); this.puzPay(coin);
    return { out, coin };
  },
  /** 이번에 새로 완성한 판 이름들 (판마다 한 번만 알린다) */
  puzNews(): string[] {
    const P = this.puzP(), told = (P.ann ||= {}), rew = (P.rew ||= {}), out: string[] = [];
    BOARDS.forEach((B, bi) => { const id = B.special ? 'sp' : bi; if (told[id] || rew[id] || !this.puzFull(bi)) return; told[id] = 1; out.push(B.name); });
    return out;
  },
  /**
   * 조각 받기 무대: 0 팩 → 1 흔들림 → 2 조각 공개 → 3~ 새 조각을 하나씩 판에 끼움 (그 조각으로 완성되면 축하 장면) · PZ_SUM 건너뛰었을 때 정리 화면
   * done: 이번에 완성한 판 이름들 · from: 3이면 팩 없이 바로 끼운다
   */
  puzOpen(out: PuzzlePull[], coin: number, done: string[], after: () => void, from = 0) {
    const stage = openPuzzleStage(out, coin, done), ov = stage.el as HTMLElement, fresh = out.filter(o => o.isNew), last = 2 + fresh.length; let st = from, tm: ReturnType<typeof setTimeout>[] = [];
    const later = (f: () => void, ms: number) => { tm.push(setTimeout(() => { if (ov.isConnected) f(); }, ms)); }, stop = () => { tm.forEach(clearTimeout); tm = []; };
    const go = (n: number) => {
      stop(); st = n; if (n) PackFX.sfx(n === 1 ? 'shake' : n === 2 ? 'card' : n <= last ? 'nation' : ''); stage.step(n);
      if (n === 1) later(() => go(2), 1150);
      if (n === 2 && fresh.length) later(() => go(3), 1100 + out.length * 180);
      if (n > 2 && n <= last) {
        const fin = this.puzFin(fresh, n - 3, done); later(() => PackFX.sfx('snap'), 700); if (fin) later(() => PackFX.cheer(), 1100);
        if (n < last) later(() => go(n + 1), fin ? 4400 : 2300);
      }
    };
    ov.onclick = e => {
      const t = e.target as Element, claim = t.closest('.pz-get'), open = t.closest('.pz-open'), packs = out.flatMap(o => o.r?.p || []);
      if (claim || open || t.closest('.pk-close')) {
        stop(); PackFX.stopCheer(); stage.close(); if (done.length) this._pzSub = 'board';   // 완성했으면 퍼즐판 탭으로
        if (open) { after(); return this.puzOpenPrizes(packs, after); }
        if (packs.length) $.UI.toast('조각 보상 팩은 카드팩 상점의 받은 보상 팩에 넣어 두었어요', 3500);
        if (!claim) return after();
        const bi = BOARDS.findIndex(B => B.name === done[0]); after(); return void this.puzClaim(BOARDS[bi]!.special ? 'sp' : bi, after);
      }
      if (t.closest('.pk-skip')) return go(st < 2 ? 2 : PZ_SUM);
      if (st === 0) go(1); else if (st >= 2 && st < last) go(st + 1);
    };
    go(st);
  },
  /** 새 조각 i를 끼우면 그 판이 완성되나 */
  puzFin(fresh: PuzzlePull[], i: number, done: string[]): boolean {
    const b = fresh[i]!.k.split('-')[0]; return done.includes(BOARDS[+b! - 1]!.name) && !fresh.slice(i + 1).some(o => o.k.split('-')[0] === b);
  },
  puzOdds() { openPuzzleOdds(); },

  // ---------- 중복으로 채우기 · 완성 보상 ----------
  /** 고른 빈 칸 k를 중복 조각으로 채운다 (많이 겹친 조각부터 쓴다) */
  async puzFillAt(bi: number, k: string, redraw: () => void) {
    if (Fantasy.srvNo()) return;
    let r: PuzzlePrize;
    if (FzSrv.on() && !Fantasy.F().admin) { const d = await FzSrv.puzFill(k); if (!d) return; r = d.r; }
    else {
      const H: Record<string, number> = this.puzP().have, keys: string[] = this.puzKeys(bi); if (H[k] || this.puzDup(H, bi) < this.DUP_FILL) return;
      for (let n = 0; n < this.DUP_FILL; n++) { const top = keys.reduce((a, b) => (H[b] || 0) > (H[a] || 0) ? b : a); H[top]!--; }
      H[k] = 1; r = this.puzRoll(k); this.puzPay(r.c || 0);
    }
    const won: PuzzlePull = { k, isNew: true, r }; this.puzKeep([won]);
    this._pzPick = null; this.puzOpen([won], r.c || 0, this.puzNews(), redraw, 3);
  },
  /** [획득]: 판 번호 (보상 팩 + 월즈 조각) · 'sp' (월즈 판: 보상 팩). 팩이 바로 열리고, 닫으면 월즈 조각을 끼운다 */
  async puzClaim(bi: BoardId, after: () => void) {
    if (Fantasy.srvNo()) return after();
    const P = this.puzP(), sp = this.puzSpI() + 1; let r: PuzzlePrize = {}, [pack, n]: [string, number] = bi === 'sp' ? [this.PUZ_SP.pack, this.PUZ_SP.n] : this.PUZ_RW[bi];
    if (FzSrv.on() && !Fantasy.F().admin) { const d = await FzSrv.puzClaim(bi); if (!d) return after(); pack = d.pack; n = d.n; r = d.r; }   // 서버가 완성을 확인하고 보상 팩을 정한다
    else { if (P.rew[bi] || !(bi === 'sp' ? this.puzSpFull() : this.puzFull(bi))) return; P.rew[bi] = 1; if (bi !== 'sp') { P.have[`${sp}-${bi + 2}`] = 1; r = this.puzRoll(`${sp}-1`); this.puzPay(r.c || 0); } }
    const won: PuzzlePull = { k: `${sp}-${+bi + 2}`, isNew: true, r }; if (bi !== 'sp') this.puzKeep([won]);
    this.save(); this.puzOpenMany(pack, n, bi === 'sp' ? after : () => { after(); this.puzOpen([won], r.c || 0, this.puzNews(), after, 3); });
  },
  /** 완성한 판의 우승 이야기 */
  puzStory(bi: number) { if (this.puzFull(bi)) openPuzzleStory(BOARDS[bi]!); },
} satisfies Dict & ThisType<Dict>);
