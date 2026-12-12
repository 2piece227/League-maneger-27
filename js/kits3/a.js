// Kit3 명세: A
(() => {
  if (typeof Kit3 === 'undefined') return;
  const K = Kit3, D = (a, b) => Sim.dist(a.pos, b.pos), L = (a, x, y) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));

  // 아지르: 병사(W, 2개 충전 · 10초)가 평타를 대신 · Q 병사 돌진 · E 병사에게 날아감 + 보호막 · R 병사 벽 (셔플: 아군 쪽으로 밀기)
  const sold = (a, t) => K.st(a).units.filter(u => u.name === 'sold' && u.until > t);
  K.def('Azir', {
    P: {
      // 병사 찌르기: 대상이 병사 둘레(2.6)에 있고 아지르가 병사 가까이(6)면 평타 대신 병사가 마법 피해 (두 번째 병사는 25%)
      hit(g, a, v, ctx) {
        const S = sold(a, K.t(g)).filter(u => Sim.dist(u.pos, v.pos) < 2.6 && Sim.dist(u.pos, a.pos) < 6.5); if (!S.length) return;
        const d = K.amt(a, 'W', v); if (!d) return;
        ctx.r = { p: 0, m: (d.m || 0) * (1 + .25 * Math.min(1, S.length - 1)), t: 0 };
      },
    },
    W: { shape: 'point', r: 525, hit: 'sure', kind: 'self', ammo: { n: 2, re: [10, 9, 8, 7, 6] }, gapA: .5, fx: [],
      self: [{ call(g, c) { const tg = c.tg, a = c.a, dx = tg.pos[0] - a.pos[0], dy = tg.pos[1] - a.pos[1], Lh = Math.hypot(dx, dy) || 1, d = Math.min(3.5, Math.max(1, Lh - 1.5));
        K.summon(g, a, { name: 'sold', dur: 10, follow: false, max: 3 }, c); K.st(a).units.slice(-1)[0].pos = Sim.clampP([a.pos[0] + dx / Lh * d, a.pos[1] + dy / Lh * d]); } }],
      when(g, f, a, foes) {
        const t = K.t(g), S = sold(a, t), tg = foes.filter(q => D(q, a) < 3.5 + 2.6 + 1).sort((x, y) => D(x, a) - D(y, a))[0]; if (!tg) return null;
        if (S.filter(u => Sim.dist(u.pos, tg.pos) < 2.6).length >= 2) return null;
        return { v: S.length ? .2 : .35, tg, to: [...tg.pos] };
      } },
    // Q 사막의 진격: 병사들이 지점으로 돌진하며 지나는 적에게 피해 · 둔화
    Q: { shape: 'line', r: 740, w: 140, hit: 'sure', need: a => sold(a, K.t(K.g)).length > 0,
      hits(a, to, tg, foes) { const S = sold(a, K.t(K.g)); return foes.filter(q => S.some(u => Sim3.seg(u.pos, to, q.pos) < 1.3)); },
      fx: [{ dmg: 'Q' }, { slow: .25, dur: 1 }],
      after: [{ call(g, c) { sold(c.a, K.t(g)).forEach((u, i) => { u.pos = Sim.clampP([c.to[0] + i * .6 - .3, c.to[1]]); }); } }] },
    // E 바람의 신: 가장 가까운 병사에게 날아가 보호막 · 처음 맞은 챔피언에게 피해 (도주 · 셔플 진입)
    E: { shape: 'target', r: 1100, hit: 'sure', kind: 'dash', need: a => sold(a, K.t(K.g)).length > 0,
      hits(a, to, tg) { const S = sold(a, K.t(K.g)); return S.some(u => Sim.dist(u.pos, tg.pos) < 2.2) ? [tg] : []; },
      self: [{ shield: { b: [70, 110, 150, 190, 230], r: [[[70, 70, 70, 70, 70], 'ap']] }, dur: 1.5 },
        { call(g, c) { const u = sold(c.a, K.t(g)).sort((x, y) => Sim.dist(x.pos, c.to) - Sim.dist(y.pos, c.to))[0]; if (u) Sim3.move(g, c.a, u.pos); } }],
      fx: [{ dmg: 'E' }],
      use: ['escape', 'finish'] },
    // R 황제의 분열: 병사 벽이 밀어낸다. 방향은 상황 따라 (셔플: 아군 쪽 · 자기 보호 · 딜러 보호 — Sim3.azirDir)
    //  셔플: E가 준비돼 있고 병사가 상대 딜러 뒤에 있으면 먼저 병사로 날아가 뒤에서 민다
    R: { shape: 'self', rad: 375, hit: 'sure', kind: 'init',
      self: [{ call(g, c) {
        const a = c.a, tg = c.tg, t = K.t(g), E = Sim3.kit(a).find(s => s.key === 'E');
        if (!tg || !E || !K.ready(g, a, E) || !Sim.isCarry(tg)) return;
        const al = Sim.alive(g, a.side).filter(x => x !== a && D(x, a) < 12); if (!al.length) return;
        const cx = al.reduce((s, x) => s + x.pos[0], 0) / al.length, cy = al.reduce((s, x) => s + x.pos[1], 0) / al.length, dx = tg.pos[0] - cx, dy = tg.pos[1] - cy, Lh = Math.hypot(dx, dy) || 1;
        const behind = Sim.clampP([tg.pos[0] + dx / Lh * 1.2, tg.pos[1] + dy / Lh * 1.2]);
        if (Sim.dist(behind, a.pos) > 1100 / 150 + 1 || Rift.wall(behind)) return;
        Sim3.move(g, a, behind); a.cd2.E = t + K.cdOf(a, E); c.shuffle = 1;
      } }],
      hits(a, to, tg, foes) { return foes.filter(q => D(q, a) < 3.3 || Sim.dist(q.pos, tg.pos) < 1); },
      fx: [{ dmg: 'R' }, { call(g, c, q) { const m = c.shuffle ? { dir: 'ally' } : Sim3.azirDir(g, c.a, q); K.push(g, c.a, q, { dir: m.dir, from: m.from, d: 3.5, up: .5 }, c); } }],
      bonus(g, a, tg) { return Sim.isCarry(tg) ? .1 : 0; } },
  });

  // 애니비아: 패시브 알(부활) · Q 지나가며 피해 + 터뜨려 기절 · W 얼음벽 · E 냉기 대상 2배 · R 토글 폭풍(마나 · 점점 커짐)
  const chilled = (q, a, t) => !!q.k3 && K.live(q, t).some(x => x.type === 'ms' && x.v < 0 && x.src === a);
  K.def('Anivia', {
    dm: { R: { t: 'm', b: [30, 45, 60], r: [[[12.5, 12.5, 12.5], 'ap']] } },   // 0.5초마다 (다 커지면 3배)
    P: {
      init(g, a) { K.st(a).egg = -999; },
      // 부활: 240초마다 한 번. 알(6초)이 버티면 알 체력으로 — 싸움 한가운데선 자주 깨진다(근처 적 수로 확률)
      tick(g, a) { const k = K.st(a), t = K.t(g); if (t - k.egg > 240 && !K.is(a, 'revive', t)) K.add(g, a, 'revive', .35, 9999, a, { id: 'egg' }); },
      take(g, src, v, ctx) {
        const t = K.t(g), rv = K.live(v, t).find(x => x.type === 'revive'); if (!rv || ctx.fr < v.hp) return;
        const n = g.pl.filter(q => q.side !== v.side && !q.dead && D(q, v) < 5).length;
        if (g.r() < Math.min(.85, n * .22)) K.clear(v, x => x === rv);   // 알이 깨진다
        K.st(v).egg = t;
      },
    },
    Q: { shape: 'line', r: 1075, w: 220, spd: 950,
      fx: [{ dmg: 'Q', x: .45 }, { slow: .4, dur: 1.5 }, { cc: 'stun', dur: 1.25 }, { dmg: 'Q', x: .55 }] },
    // W 결정화: 쫓아오는 적 · 우리 딜러를 무는 적 앞에 벽
    W: { shape: 'point', r: 1000, hit: 'sure', kind: 'self', fx: [],
      self: [{ wall: { len: 4, dur: 5 } }],
      when(g, f, a, foes, us) { const th = foes.find(q => (q.kind === 'dive' || q.kind === 'bruiser') && us.some(x => Sim.isCarry(x) && Sim.dist(x.pos, q.pos) < 4)); return th ? { v: .3, tg: th, to: [...th.pos] } : null; } },
    E: { shape: 'target', r: 600, spd: 1600, hit: 'sure', fx: [{ dmg: 'E', xf: (g, c, q) => (chilled(q, c.a, K.t(g)) ? 2 : 1) }], bonus(g, a, tg) { return chilled(tg, a, K.t(g)) ? .1 : -.05; } },
    R: { shape: 'circle', r: 750, rad: 300, cd: [4, 4, 4], cdFix: 1, kind: 'atk',
      toggle: { rad: 400, at: 'to', every: .5, cost: 40, linger: 1.5, cdOff: 1, fx: [{ dmg: 'R', x: 1.8 }, { slow: .4, dur: .75 }] },
      fx: [{ dmg: 'R' }, { slow: .3, dur: .75 }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * 6; } },
  });
})();
