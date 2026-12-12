// Kit3 명세: K · L
(() => {
  if (typeof Kit3 === 'undefined') return;
  const K = Kit3, D = (a, b) => Sim.dist(a.pos, b.pos), L = (a, x, y) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));

  // 르블랑: Q 표식(다음 스킬이 터뜨림) · W 돌진 → 다시 쓰면 제자리 · E 사슬(1.5초 버티면 속박) · R 마지막 기본 스킬 따라 쓰기 · 패시브 분신
  const pop = { call(g, c, q) { for (const [m, ref] of [['sig', 'Q'], ['rsig', 'R']]) if (K.mark(q, m, c.a)) { K.takeMark(q, m, c.a); K.hurt(g, c.a, q, K.amt(c.a, ref, q), c.f, 'skill:' + ref[0]); } } };
  const lastB = (a, k) => K.st(a).lastB === k;
  K.def('Leblanc', {
    P: {
      cast(g, a, sk) { if ('QWE'.includes(sk.key)) K.st(a).lastB = sk.key; },
      // 거울 분신: 체력 40% 아래로 떨어지면 잠깐 사라지고 분신이 적을 끈다 (60초)
      take(g, src, v, ctx) { const k = K.st(v), t = K.t(g); if (v.hp >= .4 && v.hp - ctx.fr < .4 && t > (k.mi || 0)) { k.mi = t + 60; K.add(g, v, 'untarget', 1, .6, v); K.add(g, v, 'dr', .25, 2.5, v, { id: 'lbClone' }); } },
    },
    Q: { shape: 'target', r: 700, spd: 2000, hit: 'sure', fx: [pop, { dmg: 'Q', x: .5 }, { mark: 'sig', n: 1, dur: 3.5 }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * .4; } },
    W: { win: 4, stages: [
      { shape: 'circle', r: 600, rad: 260, hit: 'sure', kind: 'dash',
        self: [{ call(g, c) { K.st(c.a).wFrom = [...c.a.pos]; } }, { dash: 'point', d: 4 }],
        hits(a, to, tg, foes) { return Sim.dist(tg.pos, a.pos) < 600 / 150 + 2.5 ? foes.filter(q => Sim.dist(q.pos, tg.pos) < 260 / 150 + .8) : []; },
        fx: [pop, { dmg: 'W' }] },
      { shape: 'self', kind: 'self', hit: 'sure', fx: [], self: [{ call(g, c) { const p = K.st(c.a).wFrom; if (p) Sim3.move(g, c.a, p); } }],
        when(g, f, a, foes) { const p = K.st(a).wFrom; if (!p) return null; const th = foes.filter(q => D(q, a) < 3.5).length; return (a.hp < .5 && th) || (th >= 2 && a.hp < .75) ? { v: .35, tg: a, to: [...p] } : null; } },
    ] },
    E: { shape: 'line', r: 925, w: 110, spd: 1750, stop: 1,
      fx: [pop, { dmg: 'E', x: .4 }, { delay: 1.5, if: (g, c, q) => D(q, c.a) < 865 / 150 + 1.2, call(g, c, q) { K.add(g, q, 'root', 1, 1.5, c.a); K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'E', q), .6), c.f, 'skill:E'); } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'E', q)) * .45; } },
    // R 흉내: 마지막으로 쓴 기본 스킬을 궁극기 피해로
    R: { modes: {
      q: { shape: 'target', r: 700, hit: 'sure', need: a => lastB(a, 'Q'), fx: [pop, { dmg: 'R', x: .5 }, { mark: 'rsig', n: 1, dur: 3.5 }], dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .35; } },
      w: { shape: 'circle', r: 600, rad: 260, hit: 'sure', kind: 'dash', need: a => lastB(a, 'W'), self: [{ dash: 'point', d: 4 }], fx: [pop, { dmg: 'R', x: .65 }] },
      e: { shape: 'line', r: 925, w: 110, spd: 1750, stop: 1, need: a => lastB(a, 'E'),
        fx: [pop, { dmg: 'R', x: .35 }, { delay: 1.5, if: (g, c, q) => D(q, c.a) < 865 / 150 + 1.2, call(g, c, q) { K.add(g, q, 'root', 1, 1.5, c.a); K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'R', q), .5), c.f, 'skill:R'); } }],
        dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .45; } },
    } },
  });

  // 룰루: 픽스 평타 · Q 둔화 창 · W 적 변이 / 아군 가속 · E 아군 보호막 / 적 피해 · R 아군 크게 + 주변 적 띄움
  const big = { b: [300, 450, 600], r: [[[50, 50, 50], 'ap']] };
  K.def('Lulu', {
    P: { hit(g, a, v, ctx) { ctx.r.m += 3 * (5 + 2 * ((a.lvl || 1) - 1)) * .7 + ctx.A.ap * .15; } },
    Q: { shape: 'line', r: 925, w: 120, spd: 1450, fx: [{ dmg: 'Q' }, { slow: .6, dur: 1.5 }] },
    W: { modes: {
      poly: { shape: 'target', r: 650, hit: 'sure', fx: [{ cc: 'polymorph', dur: [1.2, 1.4, 1.6, 1.8, 2] }].map(e => ({ ...e, dur: 1.6 })), use: ['peel'],
        bonus(g, a, tg) { return (tg.kind === 'dive' || tg.kind === 'adc') ? .15 : 0; } },
      buff: { shape: 'ally', r: 650, hit: 'sure', kind: 'ally', to: 'ally', use: ['buff'], v: .3,
        fx: [], self: [{ buff: 'as', v: .35, dur: 4, to: 'ally' }, { buff: 'ms', v: .3, dur: 4, to: 'ally' }] },
    } },
    E: { modes: {
      shield: { shape: 'ally', r: 650, hit: 'sure', kind: 'ally', to: 'ally', self: [{ shield: { b: [75, 115, 155, 195, 235], r: [[[55, 55, 55, 55, 55], 'ap']] }, dur: 2.5, to: 'ally' }] },
      hit: { shape: 'target', r: 650, hit: 'sure', fx: [{ dmg: 'E' }] },
    } },
    R: { shape: 'ally', r: 900, hit: 'sure', kind: 'ally', to: 'ally', use: ['save'], saveHp: .35,
      self: [{ shield: big, dur: 7, to: 'ally' },
        { call(g, c) { const al = c.ally || c.a; g.pl.filter(q => q.side !== c.a.side && !q.dead && Sim.dist(q.pos, al.pos) < 400 / 150 + .8).forEach(q => { K.add(g, q, 'knockup', 1, 1, c.a); K.add(g, q, 'ms', -.5, 2, c.a, { id: 'luluR' }); }); } }] },
  });
})();
