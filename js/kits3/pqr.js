// Kit3 명세: P · Q · R (형식: js/kit3.js 머리말 · docs/kit3-design.md)
(() => {
  if (typeof Kit3 === 'undefined') return;
  const K = Kit3, D = (a, b) => Sim.dist(a.pos, b.pos), L = (a, x, y) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));

  // 뽀삐: 패시브 방패 · Q 두 번 · W 돌진 막기 · E 벽꿍 · R 짧게(가까이 띄움) / 길게(멀리 날림)
  K.def('Poppy', {
    P: {
      // 철의 대사: 주기적으로(16~8초) 다음 평타가 방패를 던져 추가 마법 피해, 떨어진 방패를 주우면 보호막 (싸움 중 70% 줍는다고 어림)
      hit(g, a, v, ctx) {
        const k = K.st(a), t = K.t(g); if (t < (k.pAt || 0)) return;
        k.pAt = t + L(a, 16, 8); ctx.r.m += L(a, 20, 180);
        if (g.r() < .7) Sim3.addShield(g, a, L(a, .11, .2), 3);
      },
    },
    Q: { shape: 'line', r: 430, w: 160, ct: .33,
      fx: [{ dmg: 'Q', x: .5 }, { slow: .3, dur: 1 },
        { dmg: 'Q', x: .5, delay: 1, if: (g, c, q) => Sim.dist(q.pos, c.to) < 2.4 || (q.cc || 0) > K.t(g) }] },
    // W 굳건한 존재감: 이동 속도 + 주변에서 돌진하는 적을 멈춰 띄운다
    W: { shape: 'self', rad: 400, hit: 'sure', kind: 'self',
      self: [{ buff: 'ms', v: .4, dur: 2 }],
      fx: [{ dmg: 'W' }, { cc: 'knockup', dur: .75, if: (g, c, q) => (q.dash || 0) >= g.t }],
      when(g, f, a, foes) { const n = foes.filter(q => D(q, a) < 3.4 && (q.dash || 0) >= g.t); return n.length ? { v: .25 + n.length * .12, tg: n[0], to: [...a.pos], hits: n } : null; } },
    E: { shape: 'target', r: 475, hit: 'sure', self: [{ dash: 'target' }],
      fx: [{ dmg: 'E', x: .5 }, { move: 'away', d: 2.8, wall: [{ cc: 'stun', dur: 1.6 }, { dmg: 'E', x: .5 }] }] },
    R: {
      modes: {
        tap: { shape: 'self', rad: 300, hit: 'sure', ct: .25, fx: [{ dmg: 'R' }, { cc: 'knockup', dur: .5 }], use: ['peel'] },
        full: { shape: 'line', r: 1200, w: 180, spd: 1600, ct: 1, fx: [{ dmg: 'R' }, { move: 'home', d: 9, up: .75 }],
          // 길게: 우리 딜러를 무는 돌진형 · 상대 탱커를 멀리 날려 한타에서 빼낸다
          bonus(g, a, tg) { return (tg.kind === 'dive' || tg.kind === 'tank') ? .2 : 0; } },
      } },
  });

  // 퀸 (자리만 · 다른 묶음에서 채운다)
})();
