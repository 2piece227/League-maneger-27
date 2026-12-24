// Kit3 명세: 예전 스킬 동작 (레거시 모드) — 2022년 이후 방식이 바뀐 챔피언의 그 시절 스킬
//   Kit3.VER[챔피언] = [{ until: 바뀐 날, kit(S): 지금 명세 S에서 그 시절과 다른 칸만 }]. 게임 날짜가 until보다 앞이면 legacy/patches.ts가 얹는다 (지금 게임에는 영향 없음)
//   수치: 12.1 패치 게임 파일. 완전히 리메이크된 챔피언(우디르 · 아우렐리온 솔 · 스카너)은 kits-old.ts
import { def } from './def';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const ENV = ['Sim', 'Sim3', 'CStats', 'Kit3'] as const;

export const install = (env: Dict) => {
  const { Sim, Sim3, CStats, Kit3 } = env, K = Kit3;
  const D = (a: MatchPlayer, b: MatchPlayer): number => Sim.dist(a.pos, b.pos), T = (g: Game): number => K.t(g);
  const L = (a: MatchPlayer, x: number, y: number) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));
  const by = (a: MatchPlayer, key: string, v: number[]): number => v[Math.min(v.length, Math.max(1, Sim3.rank(a, key))) - 1]!;
  const hpOf = (q: MatchPlayer): number => CStats.now(q).maxHP;
  const near = (g: Game, a: MatchPlayer, r: number) => g.pl.filter((q) => q.side !== a.side && !q.dead && !q.recall && D(q, a) < r && !K.untargetable(q, T(g)));
  const fOf = (g: Game, q: MatchPlayer) => g.fights.find((x) => x.mem.has(q));
  const five = (v: number) => [v, v, v, v, v];
  const reset = { call(g: Game, c: Dict) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } };
  const VER: Record<string, { until: string; kit: (S: Dict) => Dict }[]> = {};

  // 올라프: 패시브는 공속만 · Q 방어력 감소 없음(도끼를 주우면 4.5초 감소) · W 공속 + 생명력 흡수(보호막 없음) · R 기본 지속 방어, 켜면 6초 (늘어나지 않음)
  VER.Olaf = [{ until: '2022-05-10', kit: (S) => ({
    P: {
      as(a: MatchPlayer, A: Dict, v: number) { const b = CStats.of(a.c); return Math.min(2.5, v + ((b && (b.asR || b.as)) || .65) * Math.min(1, 1 - a.hp)); },
      deal(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: Dict) { if (ctx.tag === 'auto' && ctx.fr > 0 && K.is(a, 'olafW', T(g))) Sim3.heal(g, a, ctx.fr * hpOf(v) * by(a, 'W', [.16, .18, .2, .22, .24]) * (1 + .33 * Math.min(1, 1 - a.hp))); },
      hit(g: Game, a: MatchPlayer) { a.cd2.E = Math.max(T(g), (a.cd2.E || 0) - 1); },
      tick(g: Game, a: MatchPlayer) { if (a.lvl < 6 || K.is(a, 'olafRon', T(g))) return; const b = by(a, 'R', [20, 30, 40]); K.add(g, a, 'armF', b, 1.2, a, { id: 'olafRp' }); K.add(g, a, 'mrF', b, 1.2, a, { id: 'olafRm' }); },
    },
    Q: { ...S.Q, fx: S.Q.fx.slice(0, 2),
      after: [{ call(g: Game, c: Dict) {
        const a = c.a, dx = c.to[0] - a.pos[0], dy = c.to[1] - a.pos[1], l = Sim.dist(a.pos, c.to) || 1, d = Math.min(1000, Math.max(425, l * 150)) / 150;
        const at = Sim.clampP([a.pos[0] + dx / l * d, a.pos[1] + dy / l * d]), land = T(g) + d * 150 / 1600, end = Math.max(land + 1, a.cd2.Q || 0);
        const u = { name: 'axe', pos: [...at], hp: 1, until: end, S: { tank: false }, key: 'axe', acc: 0 }; K.st(a).units.push(u);
        const step = () => { const t = T(g); if (a.dead || t > end) return; if (Sim.dist(a.pos, at) < 1) { u.until = 0; a.cd2.Q = Math.max(t, (a.cd2.Q || 0) - 4.5); return; } K.later(g, t + .25, step); };
        K.later(g, land, step);
      } }] },
    W: { ...S.W, self: [{ buff: 'as', v: (g: Game, c: Dict) => by(c.a, 'W', [.5, .6, .7, .8, .9]), dur: 6 }, { buff: 'olafW', v: 1, dur: 6 }, reset] },
    R: { ...S.R, self: [S.R.self[0], { buff: 'unstop', v: 1, dur: 6, id: 'olafR0' }, { buff: 'olafRon', v: 1, dur: 6 }, { call(g: Game, c: Dict) { K.clear(c.a, (x: Dict) => x.id === 'olafRp' || x.id === 'olafRm'); } },
      { buff: 'adF', v: (g: Game, c: Dict) => by(c.a, 'R', [15, 20, 25]) + .3 * CStats.now(c.a).ad, dur: 6, id: 'olafRad' }, { buff: 'ms', v: (g: Game, c: Dict) => by(c.a, 'R', [.2, .45, .7]), dur: 1 }] },
  }) }];

  // 아리 (12.3 전): 스킬을 9번 맞히면 다음 스킬이 맞힌 수만큼 회복 · 매혹된 적은 아리에게 20% 더 받는다 · R은 처치해도 늘어나지 않고 10초 안에 3번
  VER.Ahri = [{ until: '2022-02-01', kit: (S) => ({
    P: {
      cast(g: Game, a: MatchPlayer, sk: Dict, hits: MatchPlayer[]) {
        const k = K.st(a); if (!hits.length) return;
        if ((k.ahS || 0) >= 9) { k.ahS = 0; hits.forEach(() => Sim3.heal(g, a, L(a, 3, 18) * 2 + .09 * K.stat(a).ap)); } else k.ahS = (k.ahS || 0) + hits.length;
      },
      deal(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: Dict) { if (/^skill/.test(ctx.tag || '') && K.mark(v, 'ahAmp', a)) ctx.fr *= 1.2; },
    },
    E: { ...S.E, fx: [...S.E.fx, { mark: 'ahAmp', n: 1, max: 1, dur: 3 }] },
    R: { ...S.R, win: 10, stages: S.R.stages.map((x: Dict) => ({ ...x, after: [] })) },
  }) }];

  // 스웨인: E는 속박만(끌어오기는 패시브로 10초에 한 번 + 피해) · R은 12초 동안만, 끝날 때 불길 (둔화 없음)
  const swR2 = { t: 'm', b: [200, 300, 400], r: [[[50, 50, 50], 'ap']] };
  VER.Swain = [{ until: '2022-04-26', kit: (S) => ({
    dm: { ...S.dm, RT: { t: 'm', b: [17.5, 25, 32.5], r: [[[7, 7, 7], 'ap']] }, R2: swR2, PP: { t: 'm', b: [20, 40, 60, 80, 100], r: [[five(30), 'ap']] } },
    E: { ...S.E, fx: [S.E.fx[0], S.E.fx[1], { delay: .5, call(g: Game, c: Dict, q: MatchPlayer) {
      const a = c.a, k = K.st(a), t = T(g); if (q.dead || a.dead || !K.is(q, 'root', t) || t < (k.swP || 0) || D(q, a) > 1151 / 150) return;
      k.swP = t + 10; K.push(g, a, q, { dir: 'toward', d: 290 / 150 }, c); K.hurt(g, a, q, { m: L(a, 20, 105) + .3 * K.stat(a).ap }, fOf(g, q), 'skill:P'); Sim3.heal(g, a, L(a, .03, .06) * hpOf(a)); K.addX(g, a, 'hp', 5);
    } }] },
    R: { ...S.R, toggle: { ...S.R.toggle,
      fx: [{ dmg: 'RT' }, { call(g: Game, c: Dict) { Sim3.heal(g, c.a, by(c.a, 'R', [10, 17.5, 25]) + .07 * K.stat(c.a).ap); } }],
      self: [{ call(g: Game, c: Dict) {
        const a = c.a, k = K.st(a), t = T(g); if (t - ((k.togAt || {}).R || t) < 12) return;
        k.tog.R = false; near(g, a, 650 / 150 + .8).forEach((q) => K.hurt(g, a, q, K.amt(a, 'R2', q), c.f, 'skill:R'));
      } }] } },
    R2: { ...S.R2, fx: [{ dmg: 'R2' }] },
  }) }];

  // 탈리야: E 돌이 터져도 기절 없음 (12.9 전) · 가공된 땅 위 Q는 한 발만 (대신 재사용 대기 절반)
  const noStun = { call(g: Game, c: Dict, q: MatchPlayer) { K.clear(q, (x: Dict) => x.id === 'taliE'); } };
  VER.Taliyah = [{ until: '2022-05-10', kit: (S) => ({
    Q: { modes: { ...S.Q.modes, rock: { ...S.Q.modes.rock, stop: 1, rad: undefined, fx: [{ dmg: 'Q', x: 1 / 2.6 }], after: [] } } },
    W: { ...S.W, fx: [...S.W.fx, noStun] },
    E: { ...S.E, after: [S.E.after[0], { zone: { ...S.E.after[1].zone, fx: [...S.E.after[1].zone.fx, noStun] } }] },
  }) }];

  // 시비르: W 다음 평타 3번만 튕긴다(공속 없음) · E 막으면 마나 회복(체력 · 이속 없음) · R 이속 + W 동안 공속 (재사용 대기 감소 없음)
  const sivMana = (g: Game, a: MatchPlayer) => { const k = K.st(a); if (k.sivB) k.sivB.used = 1; if (a.mpMax) a.mpCur = Math.min(a.mpMax, a.mpCur + by(a, 'E', [60, 80, 100, 120, 140])); };
  // 코르키: 특수 배달(꾸러미) — 14.10(2024-05-15)에 없어졌다. 레거시에서는 그대로
  VER.Corki = [{ until: '2024-05-15', kit: (S) => ({ P: { ...S.P, tick(g: Game, a: MatchPlayer) { K.st(a).pkgOn = 1; S.P.tick(g, a); } } }) }];
  VER.Sivir = [{ until: '2022-07-12', kit: (S) => ({
    P: {
      ...S.P,
      hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: Dict) {
        const t = T(g), k = K.st(a), f = ctx.f; K.add(g, a, 'ms', L(a, 35, 55) / 330, 1.5, a, { id: 'sivP' });
        if (!K.is(a, 'sivW', t) || !(k.sivN > 0)) return;
        if (--k.sivN <= 0) K.clear(a, (x: Dict) => x.type === 'sivW' || x.id === 'sivRas');
        const x = by(a, 'W', [.3, .45, .6, .75, .9]) * (ctx.crit ? 1.75 : 1);
        g.pl.filter((q) => q !== v && q.side !== a.side && !q.dead && (!f || f.mem.has(q)) && Sim.dist(q.pos, v.pos) < 450 / 150 + .5).slice(0, 4).forEach((q) => K.hurt(g, a, q, { p: ctx.A.ad * x }, f, 'skill:W'));
      },
      take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: Dict) {
        if (!src || src.side === v.side || !/^(skill|lane):/.test(ctx.tag)) return;
        const t = T(g), ss = K.live(v, t).find((x: Dict) => x.type === 'sshield'), b = K.st(v).sivB;
        if (ss && !ss.blk) { ss.blk = { src, t }; ctx.fr = 0; sivMana(g, v); K.later(g, t + .001, () => K.clear(v, (x: Dict) => x === ss)); return; }
        if (ss && ss.blk) { if (ss.blk.src === src && ss.blk.t === t) ctx.fr = 0; return; }
        if (b && b.until > t && !b.used && !b.seen) { b.used = 1; ctx.fr = 0; sivMana(g, v); }
      },
    },
    W: { ...S.W, self: [{ buff: 'sivW', v: 1, dur: 4.5 }, { call(g: Game, c: Dict) { const a = c.a, t = T(g); K.st(a).sivN = 3; if (K.is(a, 'sivR', t)) K.add(g, a, 'as', by(a, 'R', [.3, .45, .6]), 4.5, a, { id: 'sivRas' }); } }, reset] },
    E: { ...S.E, self: [{ buff: 'sshield', v: 1, dur: 1.5 }, { call(g: Game, c: Dict) {
      const a = c.a, b: Dict = K.st(a).sivB = { until: T(g) + 1.5 };
      K.zone(g, a, { rad: 100, dur: 1.5, every: .25, at: 'self', follow: 1, show: 0, self: [{ always: 1, call(g2: Game) { if (b.used || b.seen || K.is(a, 'sshield', T(g2))) return; b.seen = 1; sivMana(g2, a); } }] }, c);
    } }] },
    R: { ...S.R, self: [{ call(g: Game, c: Dict) { const a = c.a, v = by(a, 'R', [.4, .5, .6]), v2 = v / 2, d = by(a, 'R', [2, 3, 4]); Sim.alive(g, a.side).filter((x: MatchPlayer) => D(x, a) < 1000 / 150 + .8).forEach((x: MatchPlayer) => { K.add(g, x, 'ms', v2, 8, a, { id: 'sivRms' }); K.add(g, x, 'ms', v2, d, a, { id: 'sivRm2' }); }); K.add(g, a, 'sivR', 1, 8, a); } }] },
  }) }];

  // 신드라: 분노의 조각이 없다 — 스킬을 끝까지 올리면 강화 (Q 챔피언 피해 +25% · W 고정 피해 +20%). Q 충전 · E 둔화 · R 처형 없음
  const syn = (a: MatchPlayer, k: string) => Sim3.rank(a, k) >= 5;
  VER.Syndra = [{ until: '2022-10-04', kit: (S) => ({
    P: {},
    Q: { ...S.Q, cd: () => 4, fx: [{ dmg: 'Q', xf: (g: Game, c: Dict) => (syn(c.a, 'Q') ? 1.25 : 1) }] },
    W: { ...S.W, fx: [{ dmg: 'W' }, { if: (g: Game, c: Dict) => syn(c.a, 'W'), call(g: Game, c: Dict, q: MatchPlayer) { const d = K.amt(c.a, 'W', q); if (d) K.hurt(g, c.a, q, { t: .2 * ((d.m || 0) + (d.t || 0)) }, c.f, 'skill:W'); } }, { slow: .25, dur: 1.5 }] },
    E: { ...S.E, fx: S.E.fx.slice(0, 3) },
    R: { ...S.R, fx: S.R.fx.slice(0, 1) },
  }) }];

  // 헤카림: W에 방어력 · 마법 저항력이 없다
  VER.Hecarim = [{ until: '2022-09-20', kit: (S) => ({ W: { ...S.W, self: S.W.self.filter((e: Dict) => e.buff !== 'armF' && e.buff !== 'mrF') } }) }];

  // 잭스: R을 켜면 피해 없이 방어력(30~70 + 추가 공격력 50%) · 마법 저항력(+ 주문력 20%)만, 3타마다 추가 피해는 그대로
  VER.Jax = [{ until: '2023-01-11', kit: (S) => ({ R: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
    self: [{ call(g: Game, c: Dict) { const a = c.a, A = K.stat(a), b = by(a, 'R', [30, 50, 70]); K.add(g, a, 'armF', b + .5 * (A.bonusAD || 0), 8, a, { id: 'jaxRa' }); K.add(g, a, 'mrF', b + .2 * A.ap, 8, a, { id: 'jaxRm' }); } }],
    when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q) => D(q, a) < 4).length; return n ? { v: .4 + .05 * n, tg: a, to: [...a.pos] } : null; } } }) }];

  // 바루스: 처치하면 공격 속도만 (챔피언 40% + 추가 공속 30%)
  VER.Varus = [{ until: '2024-06-25', kit: (S) => ({ P: { ...S.P, kill(g: Game, a: MatchPlayer) { K.add(g, a, 'as', .4, 5, a, { id: 'varP' }); } } }) }];

  // 루시안: 적이 이동 불가가 돼도 추가 마법 피해가 없다
  VER.Lucian = [{ until: '2023-06-13', kit: (S) => ({ P: { ...S.P, hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: Dict) { const cc = v.cc; v.cc = 0; try { S.P.hit(g, a, v, ctx); } finally { v.cc = cc; } } } }) }];

  // 람머스: 평타에 방어력 비례 마법 피해 (공격력이 아니라)
  VER.Rammus = [{ until: '2025-06-10', kit: (S) => ({ P: { ...S.P, hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: Dict) { const t = T(g), A = ctx.A; ctx.r.m += 10 + .1 * (A.arm * (1 + K.sum(a, 'arm', t)) + K.sum(a, 'armF', t)); } } }) }];

  // 니코: R을 준비하는 동안 띄우지 않고 보호막을 얻는다 → 착지할 때 범위 안이면 피해 + 기절 1.25초
  VER.Neeko = [{ until: '2023-05-02', kit: (S) => ({ R: { ...S.R,
    self: [...S.R.self, { call(g: Game, c: Dict) { const a = c.a; K.later(g, T(g) + 1.25, () => { if (!a.dead) Sim3.addShield(g, a, (by(a, 'R', [75, 100, 125]) + .75 * K.stat(a).ap) / hpOf(a), 2); }); } }],
    fx: [{ delay: 1.75, cc: 'stun', dur: 1.25, call(g: Game, c: Dict, q: MatchPlayer) {
      if (c.a.dead || q.dead || D(q, c.a) > 600 / 150 + .8 || !(K.st(c.a).rDisg || (q.cc || 0) > T(g) || g.r() < .6)) return;
      K.hurt(g, c.a, q, K.amt(c.a, 'R', q), fOf(g, q), 'skill:R'); K.add(g, q, 'stun', 1, 1.25, c.a);
    } }] } }) }];

  // 렐 (중간 개편 전): 평타 · 스킬로 방어력 · 마저 10%를 빼앗는다 · Q 보호막 파괴 + 회복 (기절 없음) · W 내려찍기 띄움 1초 · E 자기와 아군 사이의 적을 기절
  const steal = (g: Game, a: MatchPlayer, q: MatchPlayer) => { if (q.dead || q.side === a.side) return; const V = CStats.now(q);
    K.add(g, q, 'arm', -.1, 4, a, { id: 'rellPa' }); K.add(g, q, 'mr', -.1, 4, a, { id: 'rellPm' }); K.add(g, a, 'armF', .1 * V.arm, 4, a, { id: 'rellGa' + q.c }); K.add(g, a, 'mrF', .1 * V.mr, 4, a, { id: 'rellGm' + q.c }); };
  const mate = (g: Game, a: MatchPlayer): MatchPlayer | null => Sim.alive(g, a.side).filter((x: MatchPlayer) => x !== a && D(x, a) < 1500 / 150).sort((x: MatchPlayer, y: MatchPlayer) => D(y, a) - D(x, a))[0] || null;
  VER.Rell = [{ until: '2023-05-31', kit: (S) => ({
    dm: { ...S.dm, Q0: { t: 'm', b: [70, 105, 140, 175, 210], r: [[five(50), 'ap']] }, W0: { t: 'm', b: [70, 105, 140, 175, 210], r: [[five(60), 'ap']] }, E0: { t: 'm', b: [80, 120, 160, 200, 240], r: [[five(30), 'ap']] } },
    P: { as: S.P.as && ((a: MatchPlayer, A: Dict, v: number) => v), hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: Dict) { ctx.r.m += L(a, 8, 16); steal(g, a, v); }, cast(g: Game, a: MatchPlayer, sk: Dict, hits: MatchPlayer[]) { hits.forEach((q) => steal(g, a, q)); } },
    Q: { ...S.Q, r: 700, self: [], fx: [{ call(g: Game, c: Dict, q: MatchPlayer) { if (q.sh) q.sh = null; } }, { dmg: 'Q0', rk: 'Q' }],
      after: [{ call(g: Game, c: Dict) { const a = c.a, v = by(a, 'Q', [10, 15, 20, 25, 30]) + .3 * K.stat(a).ap; if (!c.hits.length) return; [a, mate(g, a)].forEach((x) => { if (x && (x === a || T(g) < (K.st(a).rellT || 0))) Sim3.heal(g, x, v + .05 * (1 - x.hp) * hpOf(x)); }); } }] },
    W: { ...S.W, self: [{ shield: { b: [40, 70, 100, 130, 160], r: [[five(12), 'hp']] }, dur: 4 }, S.W.self[1], S.W.self[2], { buff: 'arm', v: .1, dur: 999, id: 'rellD' }, { buff: 'mr', v: .1, dur: 999, id: 'rellDm' }],
      fx: [{ dmg: 'W0', rk: 'W' }, { cc: 'knockup', dur: 1 }] },
    W2: { ...S.W2, self: S.W2.self.map((e: Dict) => e.next ? { next: { ...e.next, fx: [{ cc: 'stun', dur: 1 }] } } : e) },
    E: { shape: 'self', r: 1500, hit: 'sure', form: '*', use: ['engage'],
      hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const m = mate(K.g, a); return foes.filter((q) => D(q, a) < 250 / 150 + .8 || (m && (D(q, m) < 250 / 150 + .8 || Sim3.seg(a.pos, m.pos, q.pos) < 1.2))); },
      self: [{ call(g: Game, c: Dict) { K.st(c.a).rellT = T(g) + 5; } }],
      fx: [{ dmg: 'E0', rk: 'E' }, { cc: 'stun', dur: .5 }] },
  }) }];

  // 유미 (개편 전): W로 붙은 아군에게 적응형 능력치 · E 회복(보호막 아님) · R 파도 7번, 3번 맞으면 1.75초 속박 (아군 회복 없음)
  VER.Yuumi = [{ until: '2023-03-10', kit: (S) => ({
    dm: { ...S.dm, Q0: { t: 'm', b: [50, 80, 110, 140, 170, 200], r: [[[30, 30, 30, 30, 30, 30], 'ap']] }, Q2: { t: 'm', b: [60, 100, 140, 180, 220, 260], r: [[[40, 40, 40, 40, 40, 40], 'ap']] }, RW: { t: 'm', b: [60, 80, 100], r: [[[20, 20, 20], 'ap']] } },
    P: { ...S.P, tick(g: Game, a: MatchPlayer) {
      S.P.tick(g, a); const k = K.st(a), x = k.tog.W && k.anc; if (!x || x.dead) return; const v = by(a, 'W', [12, 14, 16, 18, 20]), X = CStats.now(x);
      if ((X.ap || 0) > (X.bonusAD || 0)) K.add(g, x, 'apF', v + by(a, 'W', [.12, .14, .16, .18, .2]) * K.stat(a).ap, 1.2, a, { id: 'yuA' }); else K.add(g, x, 'adF', .6 * (v + by(a, 'W', [.12, .14, .16, .18, .2]) * K.stat(a).ap), 1.2, a, { id: 'yuA' });
    } },
    Q: { modes: { solo: { ...S.Q.modes.solo, fx: [{ dmg: 'Q0', rk: 'Q' }] }, att: { ...S.Q.modes.att, fx: [{ dmg: 'Q2', rk: 'Q' }, { slow: .2, dur: 1 }] } } },
    E: { ...S.E, self: [{ call(g: Game, c: Dict) {
      const a = c.a, k = K.st(a), w = (k.tog.W && k.anc && !k.anc.dead && k.anc) || a, A = K.stat(a);
      Sim3.heal(g, w, by(a, 'E', [70, 100, 130, 160, 190]) + .35 * A.ap); K.add(g, w, 'as', by(a, 'E', [.25, .3, .35, .4, .45]), 3, a, { id: 'yuE' }); K.add(g, w, 'ms', .15, 3, a, { id: 'yuEm' });
    } }] },
    R: { ...S.R, chan: 3.3, every: .55, after: [], fx: [{ call(g: Game, c: Dict, q: MatchPlayer) { K.hurt(g, c.a, q, K.amt(c.a, 'RW', q, 'R'), c.f, 'skill:R'); (c.yuN ||= new Map()).set(q, 1); } }],
      tick: [{ call(g: Game, c: Dict, q: MatchPlayer) {
        const M: Map<MatchPlayer, number> = c.yuN ||= new Map(), n = (M.get(q) || 0) + 1; M.set(q, n);
        K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'RW', q, 'R'), n > 1 ? .5 : 1), c.f, 'skill:R'); if (n === 3) K.add(g, q, 'root', 1, 1.75, c.a);
      } }],
      dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'RW', q, 'R')) * 2.5; } },
  }) }];

  def(Kit3, { VER });
};
