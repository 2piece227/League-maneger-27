// Kit3 명세: 리메이크 전 챔피언 (레거시 모드) — 우디르(~2022-08) · 아우렐리온 솔(~2023-02) · 스카너(~2024-04)
//   여기서는 Kit3.OLD에 담아 두기만 한다. 게임 날짜가 리메이크 전이면 legacy/reworks.ts가 Kit3.S로 옮긴다 (지금 게임에는 영향 없음)
//   이름 · 재사용 대기 · 기본 능력치: data/past/old-champs.json (리메이크 직전 패치 Data Dragon). 피해 식은 그때 값
import { def } from './def';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const ENV = ['Sim', 'Sim3', 'CStats', 'Kit3'] as const;

export const install = (env: Dict) => {
  const { Sim, Sim3, CStats, Kit3 } = env;
  const K = Kit3, D = (a: MatchPlayer, b: MatchPlayer): number => Sim.dist(a.pos, b.pos), T = (g: Game): number => K.t(g);
  const L = (a: MatchPlayer, x: number, y: number) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));
  const maxHP = (q: MatchPlayer): number => CStats.now(q).maxHP;
  const fOf = (g: Game, q: MatchPlayer): Fight | undefined => g.fights.find((x) => x.mem.has(q));
  const near = (g: Game, a: MatchPlayer, at: number[], r: number) => g.pl.filter((q) => q.side !== a.side && !q.dead && !q.recall && Sim.dist(q.pos, at) < r && !K.untargetable(q, T(g)));
  const hurt = (g: Game, a: MatchPlayer, q: MatchPlayer, d: Dict, key: string) => { if (!q.dead) K.hurt(g, a, q, d, fOf(g, q), 'skill:' + key); };
  const reset = (a: MatchPlayer) => { a.atkT = Math.max(a.atkT || 0, 1); };
  const OLD: Dict = {};

  // ================= 우디르 (정령의 수호자) =================
  //  궁극기 없이 태세 4개 (1레벨부터 R). 태세마다 첫 평타 · 세 번째 평타마다 효과: 호랑이 2초 지속 피해 · 거북이 회복 · 곰 기절 · 불사조 정면 화염
  const ORD = ['R', 'W', 'E', 'Q'];   // 불사조 정글
  const RK: Dict = {};
  const urank = (a: MatchPlayer, key: string): number => {
    const lvl = Math.max(1, Math.min(18, a.lvl || 1));
    if (!RK[lvl]) { const r: Dict = { Q: 0, W: 0, E: 0, R: 0 }; for (let l = 1; l <= lvl; l++) { const cap = l <= 4 ? 1 : Math.min(5, Math.ceil(l / 2)), k = ORD.find((x) => r[x] < cap); if (k) r[k]++; } RK[lvl] = r; }
    return Math.max(1, RK[lvl][key]);
  };
  const ub = (a: MatchPlayer, key: string, arr: number[]): number => arr[Math.min(arr.length, urank(a, key)) - 1]!;
  const st = (a: MatchPlayer, s: string) => K.st(a).form === s;
  const enter = (s: string) => ({ call(g: Game, c: Dict) { const k = K.st(c.a); k.form = s; k.uN = 0; reset(c.a); } });
  OLD.Udyr = {
    rLvl: 1, rFree: 1,
    P: {
      // 원숭이의 민첩성: 태세를 바꿀 때마다 5초 동안 공속 10% · 이속 (3번까지). 태세끼리 1.5초
      cast(g: Game, a: MatchPlayer, sk: Dict) {
        const t = T(g), n = K.addStk(g, a, 'monk', 1, 3, 5);
        K.add(g, a, 'as', .1 * n, 5, a, { id: 'udyrMonk' }); K.add(g, a, 'ms', .015 * n, 5, a, { id: 'udyrMonkMs' });
        ORD.forEach((x) => { if (x !== sk.key) a.cd2[x] = Math.max(a.cd2[x] || 0, t + 1.5); });
      },
      hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: Dict) {
        const k = K.st(a), f = k.form; if (!f) return;
        if (f === 'E') { if (!K.mark(v, 'udyrE', a)) { K.add(g, v, 'stun', 1, 1, a); K.addMark(g, a, v, 'udyrE', 1, 1, 6); } return; }
        const third = (k.uN = (k.uN || 0) + 1) % 3 === 1; if (!third) return;
        if (f === 'Q') Sim3.dot(g, a, v, { p: (ub(a, 'Q', [30, 60, 90, 120, 150]) + ub(a, 'Q', [1.2, 1.275, 1.35, 1.425, 1.5]) * ctx.A.ad) / 2 }, 2, 'udyrTiger', 'skill:Q');
        else if (f === 'W') Sim3.heal(g, a, .025 * maxHP(a));
        else if (f === 'R') near(g, a, v.pos, 1.8).forEach((q) => hurt(g, a, q, { m: ub(a, 'R', [40, 80, 120, 160, 200]) + .6 * ctx.A.ap }, 'R'));
      },
    },
    Q: { shape: 'self', kind: 'self', hit: 'sure', fx: [], self: [enter('Q'), { call(g: Game, c: Dict) { K.add(g, c.a, 'as', ub(c.a, 'Q', [.3, .4, .5, .6, .7]), 5, c.a, { id: 'udyrQ' }); } }],
      when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { return !st(a, 'Q') && foes.some((q) => D(q, a) < a.rng + .6) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
    W: { shape: 'self', kind: 'self', hit: 'sure', fx: [], self: [enter('W'), { call(g: Game, c: Dict) { Sim3.addShield(g, c.a, (ub(c.a, 'W', [60, 95, 130, 165, 200]) + .5 * K.stat(c.a).ap) / maxHP(c.a), 5); } }],
      when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { return !st(a, 'W') && a.hp < .7 && Sim3.incoming(g, a, foes) > 0 ? { v: .4 + (1 - a.hp) * .2, tg: a, to: [...a.pos] } : null; } },
    E: { shape: 'self', kind: 'self', hit: 'sure', fx: [], use: ['fled'], self: [enter('E'), { call(g: Game, c: Dict) { K.add(g, c.a, 'ms', ub(c.a, 'E', [.3, .35, .4, .45, .5]), 2.5, c.a, { id: 'udyrE' }); } }],
      when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.reduce((x: MatchPlayer | null, q) => !x || D(q, a) < D(x, a) ? q : x, null); return n && D(n, a) < 7 && !st(a, 'E') && !K.mark(n, 'udyrE', a) ? { v: .46, tg: a, to: [...a.pos] } : null; } },
    R: { shape: 'self', rad: 325, kind: 'self', hit: 'sure', fx: [],
      dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, { m: ub(a, 'R', [115, 230, 345, 460, 575]) + 1.6 * K.stat(a).ap }) * .6; },
      self: [enter('R'), { call(g: Game, c: Dict) { const a = c.a; for (let i = 0; i < 4; i++) K.later(g, T(g) + .25 + i, () => { if (!a.dead) near(g, a, a.pos, 325 / 150 + .8).forEach((q) => hurt(g, a, q, { m: ub(a, 'R', [15, 25, 35, 45, 55]) + .25 * K.stat(a).ap }, 'R')); }); } }],
      when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q) => D(q, a) < 325 / 150 + .8).length; return n && !st(a, 'R') ? { v: .36 + n * .04, tg: a, to: [...a.pos] } : null; } },
  };

  // ================= 아우렐리온 솔 (별의 창조자) =================
  //  둘레를 도는 별 3개가 닿는 적에게 마법 피해 · W 별을 멀리(3초, 더 세게) · Q 커지는 별(기절) · R 직선 밀쳐내기. E는 먼 거리 비행이라 교전에서는 쓰지 않는다
  const wide = (a: MatchPlayer, t: number) => (K.st(a).asW || 0) > t;
  const star = (a: MatchPlayer, k: number): Dict => ({ m: (L(a, 12, 100) + [5, 10, 15, 20, 25][Math.min(5, Sim3.rank(a, 'W')) - 1]! + .25 * K.stat(a).ap) * k });
  OLD.AurelionSol = {
    P: {
      // 별이 한 바퀴 도는 동안 고리(안쪽 325 · W 650) 근처의 적은 약 1.1초마다 한 번 맞는다. W 동안은 1.4배 피해 · 더 빨리 돈다
      tick(g: Game, a: MatchPlayer) {
        const t = T(g), k = K.st(a), w = wide(a, t); if (a.dead || t < (k.asT || 0)) return;
        const R = w ? 650 / 150 : 325 / 150, hit = near(g, a, a.pos, R + 1.1).filter((q) => D(q, a) > R - 2.2 && fOf(g, q)); if (!hit.length) return;
        k.asT = t + (w ? .8 : 1.1); hit.forEach((q) => { hurt(g, a, q, star(a, w ? 1.4 : 1), w ? 'W' : 'P'); K.add(g, q, 'ms', -.1, 1, a, { id: 'asStar' }); });
      },
    },
    Q: { shape: 'line', r: 1075, w: 210, spd: 850, fx: [{ dmg: { t: 'm', b: [70, 110, 150, 190, 230], r: [[[65, 65, 65, 65, 65], 'ap']] } }, { cc: 'stun', dur: 1.1 }] },
    W: { shape: 'self', rad: 650, kind: 'self', hit: 'sure', fx: [], self: [{ call(g: Game, c: Dict) { const k = K.st(c.a); k.asW = T(g) + 3; k.asT = 0; } }],
      dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, star(a, 1.4)) * 3; },
      when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q) => D(q, a) < 650 / 150 + 1.1).length; return n && !wide(a, T(g)) ? { v: .3 + n * .06, tg: a, to: [...a.pos] } : null; } },
    E: { shape: 'self', kind: 'self', hit: 'sure', fx: [], when() { return null; } },
    R: { shape: 'line', r: 1500, w: 240, spd: 4500, ct: .35, use: ['fled'], fx: [{ dmg: { t: 'm', b: [150, 250, 350], r: [[[70, 70, 70], 'ap']] } }, { slow: .5, dur: 2 },
      { call(g: Game, c: Dict, q: MatchPlayer) { if (D(q, c.a) < 5.5) K.push(g, c.a, q, { dir: 'away', d: 2.5 }, c); } }] },
  };

  // ================= 스카너 (수정 선봉장) =================
  //  수정 첨탑(오브젝트 근처 공속 · 이속) · Q 갈퀴(충전되면 추가 마법 피해) · W 보호막 + 이속 · E 균열(둔화 · 표식 → 다음 평타 기절) · R 꿰뚫기(제압하고 끌고 간다)
  OLD.Skarner = {
    dm: { Q2: { t: 'm', b: [0], r: [[[15, 15, 15, 15, 15], 'ad'], [[30, 30, 30, 30, 30], 'ap'], [[1, 1.5, 2, 2.5, 3], 'tmax']] },
      Ea: { t: 'p', b: [30, 50, 70, 90, 110], r: [] }, R1: { t: 'm', b: [20, 60, 100], r: [[[50, 50, 50], 'ap']] }, Rp: { t: 'p', b: [0], r: [[[60, 60, 60], 'ad']] } },
    P: {
      // 첨탑은 정글 · 오브젝트 둘레에만 있다 → 교전의 절반쯤으로 보고 공속 · 이속을 절반만
      fight(g: Game, a: MatchPlayer) { K.add(g, a, 'as', L(a, .2, .75), 12, a, { id: 'skarSpire' }); K.add(g, a, 'ms', .1, 12, a, { id: 'skarSpireMs' }); },
      hit(g: Game, a: MatchPlayer, v: MatchPlayer) {
        a.cd2.Q = Math.max(T(g), (a.cd2.Q || 0) - .25);
        if (K.mark(v, 'skarE', a)) { K.takeMark(v, 'skarE', a); hurt(g, a, v, K.amt(a, 'Ea', v, 'E'), 'E'); K.add(g, v, 'stun', 1, 1.25, a); }
      },
    },
    Q: { shape: 'self', rad: 350, hit: 'sure', fx: [{ dmg: 'Q' }, { if: (g: Game, c: Dict) => K.stk(c.a, 'skarQ') > 0, dmg: 'Q2', rk: 'Q' }], after: [{ call(g: Game, c: Dict) { if (c.hits.length) K.addStk(g, c.a, 'skarQ', 1, 1, 5); } }] },
    W: { shape: 'self', kind: 'self', hit: 'sure', fx: [], self: [{ shield: { b: [0], r: [[[10, 11, 12, 13, 14], 'hp'], [[80, 80, 80, 80, 80], 'ap']] }, rk: 'W', dur: 6 }, { buff: 'ms', v: .2, dur: 6 }] },
    E: { shape: 'line', r: 980, w: 140, spd: 1500, use: ['engage'], fx: [{ dmg: 'E' }, { slow: .4, dur: 2.5 }, { mark: 'skarE', n: 1, dur: 5 }] },
    R: { shape: 'target', r: 350, hit: 'sure', ct: .25, use: ['engage'], fx: [{ dmg: 'R1', rk: 'R' }, { dmg: 'Rp', rk: 'R' }, { cc: 'suppress', dur: 1.75 }, { delay: 1.75, dmg: 'R1', rk: 'R' }, { delay: 1.75, dmg: 'Rp', rk: 'R' }],
      after: [{ call(g: Game, c: Dict) {
        const a = c.a, q = c.hits[0]; if (!q) return; const b = Sim.fountain(a.side), d = Sim.dist(a.pos, b) || 1, go = (p: number[], r: number) => [p[0]! + (b[0] - p[0]!) / d * r, p[1]! + (b[1] - p[1]!) / d * r];
        Sim3.move(g, a, go(a.pos, 3)); if (!q.dead) Sim3.move(g, q, go(q.pos, 3));
      } }] },
  };
  def(Kit3, { OLD });
};
