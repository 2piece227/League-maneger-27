// Kit3 명세: B · C · D · E
(() => {
  if (typeof Kit3 === 'undefined') return;
  const K = Kit3, D = (a, b) => Sim.dist(a.pos, b.pos), L = (a, x, y) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));

  // 다리우스: 출혈 5중첩 → 녹서스의 힘(공격력) · Q 칼날만 출혈 + 회복 · W 다음 평타 · E 끌기 + 방관 · R 출혈 비례 고정 피해, 처치하면 초기화
  const might = (a, t) => K.st(a).st.some(x => x.id === 'noxian' && x.until > t);
  const bleed = (g, a, v, n = 1) => {
    if (v.dead) return;
    const t = K.t(g), A = CStats.now(a), on = might(a, t);
    const s = K.addMark(g, a, v, 'bleed', on ? 5 : n, 5, 5);
    Sim3.dot(g, a, v, { p: s * (L(a, 13, 30) + .3 * A.bonusAD) / 5 }, 5, 'darP', 'skill:P');
    if (s >= 5 && !on) K.add(g, a, 'adF', L(a, 30, 230), 5, a, { id: 'noxian' });
  };
  K.def('Darius', {
    P: { hit(g, a, v) { bleed(g, a, v); }, fight(g, a) { K.add(g, a, 'armPen', [.15, .2, .25, .3, .35][Sim3.rank(a, 'E') - 1], 30, a, { id: 'darE' }); } },
    // Q 학살: 바깥 칼날(거리 1.4 이상)은 출혈 + 맞힌 챔피언마다 잃은 체력 회복, 안쪽 자루는 35%
    Q: { shape: 'self', rad: 425, hit: 'sure', ct: .75,
      fx: [{ dmg: 'Q', if: (g, c, q) => D(q, c.a) >= 1.4 }, { dmg: 'Q', x: .35, ifEst: false, if: (g, c, q) => D(q, c.a) < 1.4 },
        { call(g, c, q) { if (D(q, c.a) >= 1.4) { bleed(g, c.a, q); c.blade = (c.blade || 0) + 1; } } }],
      after: [{ call(g, c) { const n = Math.min(3, c.blade || 0); if (n) Sim3.heal(g, c.a, (1 - c.a.hp) * CStats.now(c.a).maxHP * .13 * n); } }] },
    W: { shape: 'self', rad: 250, kind: 'self', use: ['buff'], v: .3,
      self: [{ next: { n: 1, add: 'W', fx: [{ slow: .9, dur: 1 }, { call: (g, c, q) => bleed(g, c.a, q) }] } }, { call(g, c) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] },
    E: { shape: 'cone', r: 535, ang: 50, hit: 'sure', ct: .25, fx: [{ cc: 'pull', dur: .3, d: 2.5 }, { slow: .4, dur: 1 }], bonus(g, a, tg) { return D(tg, a) > 2.2 ? .12 : -.2; } },
    // R 녹서스의 단두대: 출혈 1중첩마다 20% (최대 100%). 처치하면 바로 다시 쓸 수 있다
    R: { shape: 'target', r: 460, hit: 'sure', self: [{ dash: 'target', gap: .8 }],
      fx: [{ dmg: 'R', xf: (g, c, q) => 1 + .2 * K.mark(q, 'bleed', c.a) }, { reset: 'R', always: 1, if: (g, c, q) => q.dead }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .2 * K.mark(q, 'bleed', a); } },
  });
})();
