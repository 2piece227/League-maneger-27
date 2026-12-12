// Kit3 명세: M · N · O
(() => {
  if (typeof Kit3 === 'undefined') return;
  const K = Kit3, D = (a, b) => Sim.dist(a.pos, b.pos), L = (a, x, y) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));

  // 나서스: Q 영구 중첩(막타 · 챔피언 처치) · W 시듦(점점 강한 둔화 + 공속 감소) · E 영혼의 불길(방어력 감소 지역) · R 사막의 분노(체력 · 방어 · 주변 피해 · Q 쿨 절반)
  K.def('Nasus', {
    P: {
      init(g, a) { K.st(a).cs0 = a.cs || 0; },
      // 막타 중첩: Q로 끝내는 미니언 몫 (프로 나서스 15분 약 200중첩 · CS 약 130)
      tick(g, a) { const k = K.st(a), d = (a.cs || 0) - (k.cs0 || 0); if (d > 0) { K.addStk(g, a, 'q', d * 1.5); k.cs0 = a.cs; } },
      hit(g, a, v, ctx) { if (ctx.emp === 'Q') ctx.r.p += K.stk(a, 'q'); },
      kill(g, a, v, me) { if (me && K.st(a).qKill && K.t(g) - K.st(a).qKill < .6) K.addStk(g, a, 'q', 12); },
    },
    Q: { shape: 'self', rad: 250, kind: 'self', use: ['buff'], v: .35,
      cd(a, r) { const b = [7.5, 6.5, 5.5, 4.5, 3.5][r - 1]; return K.g && K.is(a, 'nasR', K.t(K.g)) ? b / 2 : b; },
      self: [{ next: { n: 1, add: 'Q', dur: 5, fx: [{ call(g, c) { K.st(c.a).qKill = K.t(g); } }] } }, { call(g, c) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }],
      dmgEst(g, a, q) { const d = K.amt(a, 'Q', q); return Sim3.frac(a, q, { p: ((d && d.p) || 0) + K.stk(a, 'q') }); } },
    W: { shape: 'target', r: 700, hit: 'sure', fx: [{ slow: .6, dur: 5 }, { debuff: 'as', v: -.35, dur: 5 }],
      bonus(g, a, tg) { return (tg.kind === 'adc' || tg.kind === 'dive') ? .15 : .05; } },
    E: { shape: 'circle', r: 650, rad: 400,
      fx: [{ dmg: 'E', x: .55 }],
      after: [{ zone: { rad: 400, dur: 5, every: 1, at: 'to', fx: [{ dmg: 'E', x: .09 }, { debuff: 'arm', v: -.35, dur: 1.2 }] } }] },
    R: { shape: 'self', rad: 350, kind: 'self', use: ['onFight'], v: .45, hit: 'sure',
      self: [{ buff: 'dr', v: .2, dur: 15 }, { buff: 'arm', v: .3, dur: 15 }, { buff: 'mr', v: .3, dur: 15 }, { buff: 'nasR', v: 1, dur: 15 },
        { zone: { rad: 350, dur: 15, every: 1, at: 'self', follow: 1, fx: [{ dmg: 'R', x: 1 / 15 }] } }],
      when(g, f, a, foes) { const n = foes.filter(q => D(q, a) < 4).length; return n && (f.size >= 4 || a.hp < .7) ? { v: .4 + n * .05, tg: a, to: [...a.pos] } : null; } },
  });

  // 니달리: 사람 ↔ 퓨마 (R, 1레벨부터). 사람 Q 창(멀수록 강함) · W 덫 · E 회복 / 퓨마 Q 잃은 체력 비례 · W 덮치기(사냥 표식이면 멀리) · E 할퀴기. 사냥 표식(Q · W 맞히면)
  const hunt = { mark: 'hunt', n: 1, max: 1, dur: 4 };
  K.def('Nidalee', {
    forms: 1, alt: 'K', rLvl: 1, rFree: 1,
    dm: {
      Q2: { t: 'm', b: [5, 30, 55, 80], r: [[[40, 40, 40, 40], 'ad'], [[75, 75, 75, 75], 'ap']] },
      W2: { t: 'm', b: [55, 95, 135, 175], r: [[[30, 30, 30, 30], 'ap']] },
      E2: { t: 'm', b: [80, 140, 200, 260], r: [[[45, 45, 45, 45], 'ap']] },
    },
    // 사람 Q: 최소 거리 70% · 최대 거리(1300) 200% (데이터는 최대 거리 값)
    Q: { shape: 'line', r: 1500, w: 40, spd: 1300, stop: 1,
      fx: [{ dmg: 'Q', xf: (g, c, q) => (1 + 2 * Math.min(1, Math.max(0, (D(q, c.a) * 150 - 525) / 775))) / 3 }, hunt] },
    W: { shape: 'circle', r: 900, rad: 200, fx: [{ dot: 'W', dur: 4 }, hunt] },
    E: { shape: 'ally', r: 600, hit: 'sure', kind: 'ally', to: 'ally', self: [{ heal: { b: [35, 50, 65, 80, 95], r: [[[27.5, 27.5, 27.5, 27.5, 27.5], 'ap']] }, x: 1.5, to: 'ally' }, { buff: 'as', v: .3, dur: 7, to: 'ally' }] },
    Q2: { shape: 'target', r: 300, hit: 'sure', cd: 6, rk: 'R', free: 1, kind: 'self', use: ['buff'], v: .3,
      self: [{ next: { n: 1, dur: 4, fx: [{ call(g, c, q) { const x = (1 + (1 - q.hp) * 1.5) * (K.mark(q, 'hunt', c.a) ? 1.4 : 1); K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'Q2', q, 'R'), x), c.f, 'skill:Q'); } }] } }, { call(g, c) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'Q2', q, 'R')) * (1 + (1 - q.hp) * 1.5); } },
    W2: { shape: 'circle', r: 375, rad: 200, hit: 'sure', cd: 6, rk: 'R', free: 1, kind: 'dash',
      hits(a, to, tg, foes) { const R = K.mark(tg, 'hunt', a) ? 750 : 375; return Sim.dist(tg.pos, a.pos) < R / 150 + 1.3 ? foes.filter(q => Sim.dist(q.pos, tg.pos) < 200 / 150 + .8) : []; },
      self: [{ dash: 'target', d: 5, gap: .6 }], fx: [{ dmg: 'W2', rk: 'R' }] },
    E2: { shape: 'cone', r: 310, ang: 180, hit: 'sure', cd: 6, rk: 'R', free: 1, fx: [{ dmg: 'E2', rk: 'R' }] },
    // R 퓨마 변신: 붙어 있으면 퓨마(사람 스킬이 돌고 있으면), 멀어지거나 사람 Q가 돌아오면 사람
    R: { shape: 'self', kind: 'self', hit: 'sure', cd: 3, cdFix: 1, free: 1, form: '*', fx: [], self: [{ form: 'toggle' }],
      when(g, f, a, foes) {
        const k = K.st(a), t = K.t(g), n = foes.filter(q => !q.dead).sort((x, y) => D(x, a) - D(y, a))[0]; if (!n) return null;
        const d = D(n, a), qUp = (a.cd2.Q || 0) <= t;
        if (!k.form && (d < 3.2 || (K.mark(n, 'hunt', a) && d < 6)) && !(qUp && d > 2.5)) return { v: .3, tg: a, to: [...a.pos] };
        if (k.form === 'K' && ((d > 4.5 && qUp) || ((a.cd2.Q2 || 0) > t + 1 && (a.cd2.W2 || 0) > t + 1 && (a.cd2.E2 || 0) > t + 1 && qUp && a.hp < .5))) return { v: .3, tg: a, to: [...a.pos] };
        return null;
      } },
  });
})();
