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

  // ===================== 공통 도우미 (M · N · O 나머지) =====================
  const RK = (a, k, arr) => arr[Math.min(arr.length, Sim3.rank(a, k)) - 1];            // 랭크별 값
  const byR = (arr, k) => (g, c) => RK(c.a, k || c.key[0], arr);                          // durF · v 용
  const HP = p => CStats.now(p).maxHP;
  const FT = (g, q) => g.fights.find(x => x.mem.has(q));
  const foesOf = (g, a) => g.pl.filter(q => q.side !== a.side && !q.dead && !q.recall);
  const allyOf = (g, a) => g.pl.filter(q => q.side === a.side && !q.dead && !q.recall);
  const st1 = (p, id, t) => !!p.k3 && K.live(p, t).find(x => x.id === id || x.type === id);
  // 0.25초 단위 지역 (런타임 zone은 1초 계기에서만 돈다): at 지점(또는 follow면 시전자) 반경 rad(유닛) 안 적에게 every초마다 fx, 첫 판정은 바로
  const first = c => c.hits.slice().sort((x, y) => D(x, c.a) - D(y, c.a))[0];   // 맞은 대상 중 시전자에게 가장 가까운 (투사체가 처음 닿는) 대상
  const pulse = (g, c, o) => {
    const a = c.a, t0 = K.t(g), at = o.at ? [...o.at] : null, n = Math.round(o.dur / o.every);
    for (let i = 0; i < n; i++) K.later(g, t0 + i * o.every + (o.first || 0), () => {
      if (o.chan && (a.dead || !a.k3 || !a.k3.chan || a.k3.chan.key !== c.key)) return;
      const ctr = at || a.pos, t = K.t(g);
      foesOf(g, a).filter(q => D({ pos: ctr }, q) < o.rad / 150 + .6 && !K.untargetable(q, t)).forEach(q => K.run(g, { ...c, f: FT(g, q) || c.f }, o.fx, q));
    });
  };
  const cleanse = (g, q, air) => { const t = K.t(g); K.clear(q, x => K.CCT[x.type] && x.src && x.src.side !== q.side && (air || !K.CCT[x.type].air)); if (air || !K.live(q, t).some(x => K.CCT[x.type] && K.CCT[x.type].air)) q.cc = Math.min(q.cc || 0, g.t); };
  const unslow = (g, q) => { K.clear(q, x => (x.type === 'ms' && x.v < 0) || (x.type === 'as' && x.v < 0)); q.slow = 0; };

  // 여러 챔피언이 쓰는 전역 계기 (한 번만 등록): 모데카이저 저승(둘만 따로) · 닐라 W 평타 회피(아군 포함) · 나미 E · 밀리오 패시브 강화
  if (typeof Sim3 !== 'undefined' && !Sim3._k3mno) {
    Sim3._k3mno = 1;
    Sim3.hook('take', (g, a, v, ctx) => {
      const t = K.t(g), on = r => r && r.until > t;
      const rv = v.k3 && v.k3.realm, ra = a && a.k3 && a.k3.realm;
      if ((on(rv) && rv.w !== a) || (on(ra) && ra.w !== v)) { ctx.fr = 0; return; }   // 저승: 안과 밖은 서로 못 친다
      if (v.k3 && st1(v, 'nilW', t)) { if (ctx.tag === 'auto') ctx.fr = 0; else ctx.fr *= .85; }   // 근사: 마법 피해 25% 감소 → 스킬 피해 15% 감소
    });
    // 강화 소모 (나미 E · 밀리오 패시브): 평타 1타(ctx.r에 더함) 또는 스킬 하나(맞은 대상 모두)
    const spend = (g, a, list, ctx) => {
      if (!a.k3 || !a.k3.st.length || !list.length) return;
      const t = K.t(g);
      const ne = K.live(a, t).find(x => x.type === 'namiE');
      if (ne && ne.src && !ne.src.dead) {
        for (const v of list) {
          const d = K.amt(ne.src, 'E1', v, 'E'); if (d) { if (ctx) ctx.r.m += d.m || 0; else K.hurt(g, ne.src, v, d, FT(g, v), 'skill:E'); }
          K.add(g, v, 'ms', -RK(ne.src, 'E', [.15, .2, .25, .3, .35]) - (CStats.now(ne.src).ap || 0) * .0005, 1, ne.src, { id: 'namiEs' });
        }
        if (--ne.v <= 0) K.clear(a, x => x === ne);
      }
      const mp = K.live(a, t).find(x => x.type === 'milioP');
      if (mp && mp.src) {
        const m = mp.src, A = K.stat(a) || CStats.now(a), k = m.lvl >= 13 ? .15 : m.lvl >= 7 ? .11 : .07;
        for (const v of list) {
          if (ctx) ctx.r.m += A.ad * k; else K.hurt(g, a, v, { m: A.ad * k }, FT(g, v), 'skill:P');
          if (!m.dead) Sim3.dot(g, m, v, { m: (L(m, 10, 50) + .2 * (CStats.now(m).ap || 0)) / 1.5 }, 1.5, 'milioBurn', 'skill:P');
        }
        K.clear(a, x => x === mp);
      }
    };
    Sim3.hook('hit', (g, a, v, ctx) => spend(g, a, [v], ctx));
    Sim3.hook('skill', (g, a, _, c) => { if (c && c.s && c.s.dmg && c.hits) spend(g, a, c.hits.filter(q => !q.dead), null); });
  }

  // 말파이트: 패시브 화강암 방패(최대 체력 10%, 맞지 않으면 다시) · W 방어력(방패 있으면 3배) + 다음 평타 · 5초 부채꼴 · E 공속 감소 · R 저지 불가 돌진 띄우기
  const malArmor = (g, a) => { const t = K.t(g), on = !!(a.sh && a.sh.until > g.t && a.sh.v > 0); K.add(g, a, 'arm', RK(a, 'W', [.1, .15, .2, .25, .3]) * (on ? 3 : 1), 1.6, a, { id: 'malWp' }); };
  K.def('Malphite', {
    P: {
      init(g, a) { K.st(a).gs = -99; },
      take(g, src, v, ctx) { if (src && src.side !== v.side) K.st(v).gs = K.t(g); },
      tick(g, a) {
        const k = K.st(a), t = K.t(g), cd = a.lvl >= 13 ? 6 : a.lvl >= 7 ? 7 : 8;
        if (t - k.gs >= cd && !(a.sh && a.sh.until > g.t && a.sh.v >= .1)) { Sim3.addShield(g, a, .1, 9999); k.gs = t; }
        malArmor(g, a);
      },
      hit(g, a, v, ctx) {
        const t = K.t(g); if (!st1(a, 'malW2', t)) return;
        const d = K.amt(a, 'W', v); if (!d) return;
        foesOf(g, a).filter(q => q !== v && D(q, v) < 1.8 && !K.untargetable(q, t)).forEach(q => K.hurt(g, a, q, d, ctx.f, 'skill:W'));
        ctx.r.p += d.p || 0;   // 부채꼴은 대상도 맞는다
      },
    },
    dm: { W1: { t: 'p', b: [30, 40, 50, 60, 70], r: [[[20, 20, 20, 20, 20], 'ap'], [[15, 15, 15, 15, 15], 'arm']] } },
    Q: { shape: 'target', r: 625, spd: 1200, hit: 'sure',
      fx: [{ dmg: 'Q' }, { debuff: 'ms', v: (g, c) => -RK(c.a, 'Q', [.2, .25, .3, .35, .4]), dur: 3, id: 'malQ' }],
      after: [{ buff: 'ms', v: (g, c) => (c.hits.length ? RK(c.a, 'Q', [.2, .25, .3, .35, .4]) * .5 : 0), dur: 3 }] },
    W: { shape: 'self', rad: 250, kind: 'self', use: ['buff'], v: .3,
      self: [{ next: { n: 1, add: 'W1', dur: 6 } }, { buff: 'malW2', v: 1, dur: 5 }, { call(g, c) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] },
    E: { shape: 'self', rad: 400, hit: 'sure', fx: [{ dmg: 'E' }, { debuff: 'as', v: (g, c) => -RK(c.a, 'E', [.3, .35, .4, .45, .5]), dur: 3, id: 'malE' }] },
    R: { shape: 'circle', r: 1000, rad: 325, spd: 1500, use: ['engage'],
      self: [{ buff: 'unstop', v: 1, dur: .75 }, { dash: 'point', d: 1000 / 150 }],
      fx: [{ dmg: 'R' }, { cc: 'knockup', dur: 1.5 }],
      bonus(g, a, tg, hits) { return hits.length >= 2 ? .1 * (hits.length - 1) : 0; } },
  });

  // 말자하: 패시브 공허 이동(상태이상 면역 + 피해 90% 감소, 맞으면 0.25초 뒤 사라짐) · Q 침묵 · W 공허충(다른 스킬마다 1마리 더) · E 지속 피해(Q · R이 새로 고침, 죽으면 옮김) · R 제압 채널 + 무효 지대
  const malzE = (g, a, q) => { if (!q.dead && K.mark(q, 'malE', a)) { Sim3.dot(g, a, q, K.scale(K.amt(a, 'E', q), 1 / 4), 4, 'malE', 'skill:E'); K.addMark(g, a, q, 'malE', 0, 1, 4); } };
  K.def('Malzahar', {
    dm: { Rz: { t: 'm', b: [0, 0, 0], r: [[[1, 1.5, 2], 'tmax', { ap: .25 }]] } },   // 무효 지대 0.5초마다
    P: {
      init(g, a) { K.st(a).vs = 0; },
      tick(g, a) {
        const k = K.st(a), t = K.t(g);
        if (t >= k.vs && !st1(a, 'vsDr', t)) { K.add(g, a, 'dr', .9, 9999, a, { id: 'vsDr' }); K.add(g, a, 'unstop', 1, 9999, a, { id: 'vsU' }); }
      },
      take(g, src, v, ctx) {
        if (!src || src.side === v.side) return;
        const k = K.st(v), t = K.t(g), cd = v.lvl >= 17 ? 12 : v.lvl >= 12 ? 18 : v.lvl >= 7 ? 24 : 30;
        k.vs = t + cd;   // 맞을 때마다 다시 센다
        for (const x of K.live(v, t)) if ((x.id === 'vsDr' || x.id === 'vsU') && x.until > t + .25) x.until = t + .25;
      },
      cast(g, a, sk) { if (sk.key !== 'W') K.addStk(g, a, 'swarm', 1, 2); },
      kill(g, a, v) { if (!K.mark(v, 'malE', a)) return; const n = foesOf(g, a).filter(q => q !== v && D(q, v) < 650 / 150 + 1).sort((x, y) => D(x, v) - D(y, v))[0]; if (n) { Sim3.dot(g, a, n, K.scale(K.amt(a, 'E', n), 1 / 4), 4, 'malE', 'skill:E'); K.addMark(g, a, n, 'malE', 1, 1, 4); } },
    },
    Q: { shape: 'circle', r: 900, rad: 200, land: .4, fx: [{ dmg: 'Q' }, { cc: 'silence', dur: 1, durF: byR([1, 1.25, 1.5, 1.75, 2], 'Q') }, { call: (g, c, q) => malzE(g, c.a, q) }] },
    // W 공허충: 1마리 + 쌓인 만큼 (최대 3), 8~10초, 따라다니며 친다
    W: { shape: 'point', r: 450, hit: 'sure', kind: 'self', fx: [],
      self: [{ call(g, c) {
        const a = c.a, n = 1 + K.stk(a, 'swarm'); K.st(a).stk.swarm = { n: 0 };
        K.summon(g, a, { name: 'voidling', n, dur: RK(a, 'W', [8, 8, 9, 9, 10]), follow: 1, rng: 1.2, as: 1, fragile: .05, max: 6,
          dmg: (a, A) => ({ m: L(a, 5, 64.5) + RK(a, 'W', [12, 14, 16, 18, 20]) + .4 * A.bonusAD + .2 * A.ap }) }, c);
      } }],
      when(g, f, a, foes) { const tg = foes.filter(q => D(q, a) < 6).sort((x, y) => D(x, a) - D(y, a))[0]; return tg ? { v: .2 + K.stk(a, 'swarm') * .1, tg, to: [...tg.pos] } : null; } },
    E: { shape: 'target', r: 650, hit: 'sure', fx: [{ dot: 'E', dur: 4, id: 'malE' }, { mark: 'malE', n: 1, max: 1, dur: 4 }] },
    // R 황천의 손아귀: 2.5초 채널 제압 (0.25초마다) · 대상 자리에 무효 지대 5초 (채널이 끊겨도 남는다)
    R: { shape: 'target', r: 700, hit: 'sure', chan: 2.5, every: .25, follow: false,
      fx: [{ cc: 'suppress', dur: 2.5 }, { call: (g, c, q) => malzE(g, c.a, q) },
        { call: (g, c, q) => pulse(g, c, { at: q.pos, rad: 250, dur: 5, every: .5, first: .5, fx: [{ dmg: 'Rz' }] }) }],
      tick: [{ dmg: 'R', x: .1 }],
      dmgEst(g, a, q) { const d = K.amt(a, 'Rz', q); return d ? Sim3.frac(a, q, d) * 8 : 0; },
      bonus(g, a, tg) { return Sim.isCarry(tg) ? .12 : 0; } },
  });

  // 마오카이: 패시브 다음 평타 회복(스킬 쓰거나 스킬 맞으면 쿨 4초 감소) · Q 가까우면 기절 + 밀기 · W 대상 지정 불가 돌진 속박 · E 묘목(밟으면 터짐) · R 가시덩굴 벽(거리 비례 속박)
  K.def('Maokai', {
    P: {
      hit(g, a, v, ctx) { const k = K.st(a), t = K.t(g); if (t >= (k.sap || 0) && a.hp < .95) { k.sap = t + L(a, 30, 20); Sim3.heal(g, a, HP(a) * L(a, .04, .128)); } },
      cast(g, a) { K.st(a).sap = (K.st(a).sap || 0) - 4; },
      take(g, src, v, ctx) { if (src && src.side !== v.side && /^skill/.test(ctx.tag || '')) { const k = K.st(v); if (K.t(g) - (k.sapT || 0) > .5) { k.sapT = K.t(g); k.sap = (k.sap || 0) - 4; } } },
    },
    Q: { shape: 'line', r: 600, w: 220, spd: 1600,
      fx: [{ dmg: 'Q' }, { slow: .99, dur: .25 }, { cc: 'stun', dur: .5, if: (g, c, q) => D(q, c.a) < 2.2 }, { move: 'away', d: 1.5, if: (g, c, q) => D(q, c.a) < 2.2 }] },
    W: { shape: 'target', r: 525, hit: 'sure', kind: 'dash',
      self: [{ buff: 'untarget', v: 1, dur: .4 }, { dash: 'target', d: 525 / 150 + 1, gap: .7 }],
      fx: [{ dmg: 'W' }, { cc: 'root', dur: 1, durF: byR([1, 1.1, 1.2, 1.3, 1.4], 'W') }] },
    // E 묘목: 떨어진 자리에 30초 · 가까이 온 첫 적을 쫓아가 터진다 (근사: 반경 안에 들어오면 즉시 터짐, 덤불 강화 미반영)
    E: { shape: 'circle', r: 1100, rad: 300, hit: 'sure', fx: [],
      after: [{ zone: { rad: 400, dur: 30, every: .5, first: .5, at: 'to', fx: [{ dmg: 'E' }, { slow: .45, dur: 2 }, { call(g, c) { if (c.zone) c.zone.until = 0; } }] } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'E', q)) * .85; } },
    // R 자연의 손아귀: 넓은 벽이 천천히 (근사: 사거리 3000 → 싸움 범위 1500, 전역 저격 아님). 멀리 갈수록 속박이 길다
    R: { shape: 'line', r: 1500, w: 900, spd: 700, use: ['engage'],
      fx: [{ dmg: 'R' }, { call(g, c, q) { K.add(g, q, 'root', 1, .75 + 1.5 * Math.min(1, D(q, c.a) * 150 / 3000), c.a); } }],
      after: [{ buff: 'ms', v: (g, c) => (c.hits.length ? RK(c.a, 'R', [.4, .5, .6]) * .5 : 0), dur: 2 }],
      bonus(g, a, tg, hits) { return (hits.length - 1) * .08; } },
  });

  // 마스터 이: 패시브 4번째 평타 두 번 · Q 일격 필살(대상 지정 불가, 최대 4번 표식) · W 명상(채널 회복 + 피해 감소) · E 우주류 검술(고정 피해) · R 최후의 전사(처치 관여 시 쿨 70% 감소 · 시간 연장)
  K.def('MasterYi', {
    P: {
      hit(g, a, v, ctx) {
        if (ctx.n % 4 === 0) ctx.r.p += ctx.A.ad * .5 * (ctx.crit ? 1 + ctx.A.critX : 1);
        a.cd2.Q = Math.max(K.t(g), (a.cd2.Q || 0) - 1);
        if (st1(a, 'yiE', K.t(g))) { const d = K.amt(a, 'E', v); if (d) ctx.r.t += (d.t || 0) * (ctx.n % 4 === 0 ? 2 : 1); }
      },
      kill(g, a) {
        const t = K.t(g); for (const k of ['Q', 'W', 'E']) if ((a.cd2[k] || 0) > t) a.cd2[k] = t + (a.cd2[k] - t) * .3;
        const r = st1(a, 'yiR', t); if (r) K.live(a, t).filter(x => x.id === 'yiR' || x.id === 'yiRas' || x.id === 'yiRms').forEach(x => { x.until += 7; });
      },
      tick(g, a) { if (st1(a, 'yiR', K.t(g))) unslow(g, a); },
    },
    // 4번 표식을 맞은 대상끼리 나눈다: 한 대상만이면 첫 타 100% + 나머지 3번 25%씩 = 최대 175%
    Q: { shape: 'target', r: 600, hit: 'sure', ct: .9,
      hits(a, to, tg, foes) { if (D(tg, a) > 600 / 150 + 1.3) return []; return [tg, ...foes.filter(q => q !== tg && Sim.dist(q.pos, tg.pos) < 600 / 150).sort((x, y) => Sim.dist(x.pos, tg.pos) - Sim.dist(y.pos, tg.pos)).slice(0, 3)]; },
      self: [{ buff: 'untarget', v: 1, dur: .9 }],
      fx: [{ dmg: 'Q', xf: (g, c) => { const n = Math.max(1, c.hits.length); return (1 + .25 * (4 - n) / n) / 1.75; } }],
      after: [{ call(g, c) { if (c.tg && !c.tg.dead) Sim3.moveToward(g, c.a, c.tg.pos, Math.max(0, D(c.tg, c.a) - .5)); } }],
      bonus(g, a, tg) { return a.hp < .4 ? .1 : 0; } },
    // W 명상: 4초 채널, 0.5초마다 회복(잃은 체력 비례 최대 2배), 처음 0.5초 70% · 그 뒤 45~55% 피해 감소. 끊기면 멈춘다
    W: { shape: 'self', kind: 'self', hit: 'sure', chan: 4, fx: [],
      self: [{ buff: 'dr', v: .7, dur: .5, id: 'yiW0' }, { call(g, c) {
        const a = c.a, t0 = K.t(g), h = { b: [15, 25, 35, 45, 55], r: [[[12.5, 12.5, 12.5, 12.5, 12.5], 'ap']] };
        K.add(g, a, 'dr', RK(a, 'W', [.45, .475, .5, .525, .55]), 4.5, a, { id: 'yiW' });
        for (let i = 1; i <= 8; i++) K.later(g, t0 + i * .5, () => {
          const ch = a.k3 && a.k3.chan; if (a.dead) return;
          if (!ch || ch.key !== 'W') { K.live(a, K.t(g)).filter(x => x.id === 'yiW').forEach(x => { x.until = Math.min(x.until, K.t(g) + .5); }); return; }
          Sim3.heal(g, a, K.healAmt(a, h, a, 'W') * (1 + (1 - a.hp)));
        });
      } }],
      when(g, f, a, foes) { const inc = Sim3.incoming(g, a, foes); return a.hp < .4 && inc > 0 && inc < .12 ? { v: .3, tg: a, to: [...a.pos] } : null; } },
    E: { shape: 'self', kind: 'self', use: ['buff'], v: .3, self: [{ buff: 'yiE', v: 1, dur: 5 }] },
    R: { shape: 'self', kind: 'self', use: ['onFight'], v: .5,
      self: [{ buff: 'yiR', v: 1, dur: 7, id: 'yiR' }, { buff: 'as', v: (g, c) => RK(c.a, 'R', [.25, .45, .65]), dur: 7, id: 'yiRas' }, { buff: 'ms', v: (g, c) => RK(c.a, 'R', [.35, .45, .55]), dur: 7, id: 'yiRms' }, { call: (g, c) => unslow(g, c.a) }],
      when(g, f, a, foes) { const n = foes.filter(q => D(q, a) < 6).length; return n ? { v: .45 + n * .05, tg: a, to: [...a.pos] } : null; } },
  });

  // 멜: 패시브 압도(쌓인 피해가 남은 체력을 넘으면 처형) · 스킬마다 빛 3개 → 다음 평타 추가 투사체 · Q 광휘 연사 · W 반박(무적 + 투사체 되받기) · E 태양 올가미(속박 + 장판) · R 황금 일식(압도 대상 전원)
  const owStack = (g, a, q, n) => {
    if (q.dead || !n) return;
    const s = K.addMark(g, a, q, 'ow', n, 999, 5), A = CStats.now(a), r = a.lvl >= 6 ? Sim3.rank(a, 'R') : 0;
    const stored = [50, 60, 70, 80][r] + .1 * A.ap + (s - 1) * ([2, 3, 4, 5][r] + .0075 * A.ap);
    const sh = q.sh && q.sh.until > g.t ? q.sh.v : 0;
    if (Sim3.frac(a, q, { m: stored }) >= q.hp + sh) { K.takeMark(q, 'ow', a); Sim3.deal(g, a, q, q.hp + sh + .01, FT(g, q), { tag: 'skill:P' }); }
  };
  K.def('Mel', {
    dm: { E: { t: 'm', b: [60, 105, 150, 195, 240], r: [[[60, 60, 60, 60, 60], 'ap']] }, Ef: { t: 'm', b: [16, 32, 48, 64, 80], r: [[[8, 8, 8, 8, 8], 'ap']] },
      Rs: { t: 'm', b: [4, 7, 10], r: [[[3.5, 3.5, 3.5], 'ap']] } },
    P: {
      hit(g, a, v, ctx) { const n = K.stk(a, 'sb'); if (n) { ctx.r.m += n * (L(a, 8, 25) + .01 * ctx.A.ap); K.st(a).stk.sb = { n: 0 }; ctx.sbN = n; } },
      after(g, a, v, ctx) { owStack(g, a, v, 1 + (ctx.sbN || 0)); },
      cast(g, a, sk, hits) { K.addStk(g, a, 'sb', 3, 9, 5); const n = { Q: 3, E: 2, R: 1 }[sk.key] || 0; hits.forEach(q => owStack(g, a, q, n)); },
      // W 반박: 0.75초 동안 받는 피해 없음. 원거리 공격은 되받아 친다 (원래 피해의 40~60% + 주문력 100당 5%, 마법)
      take(g, src, v, ctx) {
        const t = K.t(g); if (!st1(v, 'melW', t) || !src || src.side === v.side) return;
        const raw = ctx.fr * HP(v); ctx.fr = 0;
        if (src.rng >= 5 && !src.dead) K.hurt(g, v, src, { m: raw * (RK(v, 'W', [.4, .45, .5, .55, .6]) + .0005 * (CStats.now(v).ap || 0)) }, FT(g, src), 'skill:W');
      },
    },
    Q: { shape: 'circle', r: 950, rad: 220, spd: 4500, fx: [{ dmg: 'Q', x: .8 }] },   // 근사: 볼트가 범위에 고르게 떨어져 한 대상이 약 80%
    W: { shape: 'self', kind: 'self', hit: 'sure', self: [{ buff: 'melW', v: 1, dur: .75 }, { buff: 'ms', v: .3, dur: 1.5 }],
      when(g, f, a, foes) { const inc = Sim3.incoming(g, a, foes), rg = foes.filter(q => q.rng >= 5 && D(q, a) < q.rng + 1).length; return (inc > .08 && (a.hp < .55 || rg >= 2)) ? { v: .3 + rg * .05, tg: a, to: [...a.pos] } : null; } },
    E: { shape: 'line', r: 1050, w: 160, spd: 1000,
      fx: [{ dmg: 'E' }, { cc: 'root', dur: 1, durF: byR([1.25, 1.5, 1.75, 2, 2.25], 'E') }, { slow: .3, dur: 2 }, { dot: 'Ef', dur: 1.5, x: 1.5, id: 'melEf' }] },
    // R: 압도 표식이 있는 적 모두 (근사: 실제는 전역 — 싸움 밖 저격이 되지 않게 2900으로)
    R: { shape: 'target', r: 2900, hit: 'sure', need0: .2, bonus: (g, a, tg, hits) => (hits.length - 1) * .05, need: a => foesOf(K.g, a).some(q => K.mark(q, 'ow', a)),
      hits(a, to, tg, foes) { return K.mark(tg, 'ow', a) ? foes.filter(q => K.mark(q, 'ow', a)) : []; },
      fx: [{ dmg: 'R' }, { dmg: 'Rs', if: () => true, ifEst: false, xf: (g, c, q) => K.mark(q, 'ow', c.a) }],
      dmgEst(g, a, q) { const n = K.mark(q, 'ow', a), A = CStats.now(a), r = Sim3.rank(a, 'R'); return Sim3.frac(a, q, K.amt(a, 'Rs', q)) * n + Sim3.frac(a, q, { m: [50, 60, 70, 80][r] + .1 * A.ap + n * ([2, 3, 4, 5][r] + .0075 * A.ap) }) * .5; } },
  });

  // 밀리오: 패시브 불타오르기(아군 다음 공격 추가 피해 + 화상) · Q 불꽃 차기(첫 적 밀쳐 기절 → 폭발) · W 모닥불(따라다니며 회복 · 사거리) · E 포옹(보호막 2충전) · R 생명의 숨결(회복 · 정화)
  const fired = (g, m, q) => K.add(g, q, 'milioP', 1, 4, m, { id: 'milioP' });
  K.def('Milio', {
    dm: { Wh: { t: 't', b: [70, 90, 110, 130, 150], r: [[[15, 15, 15, 15, 15], 'ap']] } },
    Q: { shape: 'line', r: 1200, w: 120, spd: 1200, stop: 1, ct: .25,
      fx: [{ cc: 'knockback', dur: 1, d: 1.8 }, { dmg: 'Q' }, { slow: .4, dur: 1.5 },
        { call(g, c, q) { foesOf(g, c.a).filter(x => x !== q && D(x, q) < 1.7 && !K.untargetable(x, K.t(g))).forEach(x => { K.hurt(g, c.a, x, K.amt(c.a, 'Q', x), c.f, 'skill:Q'); K.add(g, x, 'ms', -.4, 1.5, c.a, { id: 'milQ' }); }); } }] },
    // W: 아군에게 6초 — 둘레 아군 회복(0.5초마다 나눠) · 기본 사거리 10~20% (근사: 1초마다)
    W: { shape: 'ally', r: 650, hit: 'sure', kind: 'ally', to: 'ally', use: ['buff'], v: .3,
      self: [{ heal: 'Wh', x: 1 / 6, to: 'ally' }, { call(g, c) {
        const m = c.a, al = c.ally || m, t0 = K.t(g), add = (Math.max(0, (al.rng || 3.6) - 3.6) + 125 / 150) * RK(m, 'W', [.1, .125, .15, .175, .2]);   // 기본 사거리(맵 단위) 비례
        allyOf(g, m).filter(q => D(q, al) < 2.5).forEach(q => fired(g, m, q));
        al.rng += add; K.later(g, t0 + 6, () => { al.rng -= add; });
        for (let i = 1; i < 6; i++) K.later(g, t0 + i, () => { if (m.dead) return; allyOf(g, m).filter(q => D(q, al) < 2.5).forEach(q => Sim3.heal(g, q, K.healAmt(m, 'Wh', q, 'W') / 6)); });
      } }] },
    E: { shape: 'ally', r: 650, hit: 'sure', kind: 'ally', to: 'ally', ammo: { n: 2, re: [15, 14, 13, 12, 11] }, gapA: .5,
      self: [{ shield: { b: [45, 75, 105, 135, 165], r: [[[45, 45, 45, 45, 45], 'ap']] }, dur: 2.5, to: 'ally' }, { buff: 'ms', v: (g, c) => RK(c.a, 'E', [.12, .14, .16, .18, .2]), dur: 2.5, to: 'ally' },
        { call(g, c) { fired(g, c.a, c.ally || c.a); } }] },
    // R: 둘레 아군 회복 + 공중에 뜬 것 말고 상태이상 정화 + 강인함 65% 3초
    R: { shape: 'self', rad: 700, kind: 'self', hit: 'sure', ct: .75,
      self: [{ call(g, c) {
        const m = c.a, h = { b: [150, 250, 350], r: [[[50, 50, 50], 'ap']] };
        allyOf(g, m).filter(q => D(q, m) < 700 / 150 + .6).forEach(q => { Sim3.heal(g, q, K.healAmt(m, h, q, 'R')); cleanse(g, q, false); K.add(g, q, 'ten', .65, 3, m, { id: 'milR' }); fired(g, m, q); });
      } }],
      when(g, f, a, foes, us) {
        const t = K.t(g), al = us.filter(q => !q.dead && D(q, a) < 700 / 150 + .6);
        const cc = al.filter(q => (q.cc || 0) > t + .5 && !(q.k3 && K.live(q, t).some(x => K.CCT[x.type] && K.CCT[x.type].air))).length;
        const low = al.filter(q => q.hp < .4 && Sim3.incoming(g, q, foes) > 0).length;
        return cc + low >= 1 && (cc + low >= 2 || al.some(q => Sim.isCarry(q) && ((q.cc || 0) > t + .5 || q.hp < .35))) ? { v: .3 + (cc + low) * .1, tg: a, to: [...a.pos] } : null;
      } },
  });

  // 미스 포츈: 패시브 사랑의 인사(새 대상 첫 평타 추가 피해 · W 쿨 감소) · Q 한 발에 두 명 · W 활보(공속) · E 총알은 비를 타고(둔화 장판) · R 쌍권총 난사(3초 채널 원뿔)
  K.def('MissFortune', {
    P: {
      hit(g, a, v, ctx) { const k = K.st(a); if (k.lt !== v) { k.lt = v; ctx.r.p += ctx.A.ad * L(a, .5, 1); a.cd2.W = Math.max(K.t(g), (a.cd2.W || 0) - 2); } },
    },
    // Q: 대상 뒤 500 안의 적에게 튕긴다 (첫 대상이 죽으면 두 번째는 치명타)
    Q: { shape: 'target', r: 550, hit: 'sure',
      hits(a, to, tg, foes) { if (D(tg, a) > 550 / 150 + 1.3) return []; const b = foes.filter(q => q !== tg && Sim.dist(q.pos, tg.pos) < 500 / 150 && D(q, a) > D(tg, a) - .5).sort((x, y) => Sim.dist(x.pos, tg.pos) - Sim.dist(y.pos, tg.pos))[0]; return b ? [tg, b] : [tg]; },
      fx: [{ dmg: 'Q', xf: (g, c, q) => (c.hits[0] !== q && c.hits[0] && c.hits[0].dead ? 1 + CStats.now(c.a).critX : 1) }] },
    W: { shape: 'self', kind: 'self', use: ['onFight'], v: .3,
      self: [{ buff: 'as', v: (g, c) => RK(c.a, 'W', [.4, .55, .7, .85, 1]), dur: 4 }, { buff: 'ms', v: .15, dur: 4 }] },
    E: { shape: 'circle', r: 1000, rad: 200, hit: 'sure', fx: [],
      after: [{ call: (g, c) => pulse(g, c, { at: c.to, rad: 250, dur: 2, every: .25, fx: [{ dmg: 'E', x: 1 / 8 }, { slow: .4, dur: .5, id: 'mfE' }] }) }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'E', q)) * .75; },
      bonus(g, a, tg, hits) { return .03 + hits.length * .02; } },
    // R: 0.25초마다 한 파 (데이터는 다 맞은 합계 → 12파로 나눔). 치명타 120%
    R: { shape: 'cone', r: 1450, ang: 34, hit: 'sure', chan: 3, every: .25,
      fx: [], tick: [{ dmg: 'R', x: 1 / 12, xf: (g, c) => 1 + (CStats.now(c.a).crit || 0) * .2 }],
      bonus(g, a, tg, hits) { return (hits.length - 1) * .1 + (hits.some(q => (q.cc || 0) > K.t(g) + 1) ? .1 : 0); } },
  });

  // 오공: 패시브 돌가죽(챔피언 피해마다 방어 · 회복 중첩) · Q 다음 평타 방깎 · W 분신 + 투명 돌진 · E 근두운(최대 3명) · R 회전(2초씩 두 번)
  K.def('MonkeyKing', {
    P: {
      tick(g, a) { const n = K.stk(a, 'ss'); K.add(g, a, 'armF', L(a, 6, 10) * (1 + n), 1.5, a, { id: 'wkP' }); if (!a.dead) Sim3.heal(g, a, HP(a) * .0007 * (1 + n)); },
      hit(g, a) { K.addStk(g, a, 'ss', 1, 5, 5); a.cd2.Q = Math.max(K.t(g), (a.cd2.Q || 0) - .5); },
      cast(g, a, sk, hits) { if (hits.length) K.addStk(g, a, 'ss', 1, 5, 5); },
    },
    Q: { shape: 'self', rad: 250, kind: 'self', use: ['buff'], v: .3,
      self: [{ next: { n: 1, add: 'Q', dur: 5, fx: [{ debuff: 'arm', v: (g, c) => -RK(c.a, 'Q', [.1, .15, .2, .25, .3]), dur: 3, id: 'wkQ' }] } }, { call(g, c) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] },
    // W: 1초 투명(근사: 0.75초 대상 지정 불가) · 300 돌진 · 제자리에 3.25초 분신 (공격력 35~55%로 평타)
    W: { shape: 'point', r: 300, hit: 'sure', kind: 'self', fx: [],
      self: [{ buff: 'untarget', v: 1, dur: .75 }, { summon: { name: 'clone', dur: 3.25, follow: 0, rng: 1.3, fragile: .1, as: (a, A) => A.as, dmg: (a, A) => ({ p: A.ad * RK(a, 'W', [.35, .4, .45, .5, .55]) }) } }, { dash: 'point', d: 2 }],
      when(g, f, a, foes) {
        const th = foes.filter(q => D(q, a) < 3.5);
        if (a.hp < .35 && th.length) return { v: .35, tg: a, to: Sim.toward(a.pos, a.side, 2) };
        return th.length && g.t - (f.t0 || g.t) >= 1 ? { v: .15 + th.length * .03, tg: th[0], to: [...th[0].pos] } : null;
      } },
    E: { shape: 'target', r: 625, hit: 'sure', kind: 'dash',
      hits(a, to, tg, foes) { if (D(tg, a) > 625 / 150 + 1.3) return []; return [tg, ...foes.filter(q => q !== tg && Sim.dist(q.pos, tg.pos) < 1.8).slice(0, 2)]; },
      self: [{ dash: 'target', d: 625 / 150 + 1, gap: .6 }], fx: [{ dmg: 'E' }],
      after: [{ buff: 'as', v: (g, c) => RK(c.a, 'E', [.35, .4, .45, .5, .55]), dur: 5 }] },
    // R 회전: 2초 동안 0.25초마다 (데이터 합계 / 8) · 처음 맞으면 0.6초 띄움 · 8초 안에 한 번 더
    R: { win: 8, gap: 1, cdFirst: 1, stages: [
      { shape: 'self', rad: 315, hit: 'sure', chan: 2, every: .25, fx: [{ cc: 'knockup', dur: .6 }], tick: [{ dmg: 'R', x: 1 / 8 }], self: [{ buff: 'ms', v: .2, dur: 2 }],
        bonus(g, a, tg, hits) { return (hits.length - 1) * .1; } },
      { shape: 'self', rad: 315, hit: 'sure', chan: 2, every: .25, fx: [{ cc: 'knockup', dur: .6 }], tick: [{ dmg: 'R', x: 1 / 8 }], self: [{ buff: 'ms', v: .2, dur: 2 }], need0: .05 },
    ] },
  });

  // 모데카이저: 패시브 어둠의 부상(3중첩 → 주변 매초 피해) · Q 혼자 맞으면 더 · W 불멸(잠재 보호막 → 재시전 회복) · E 죽음의 손아귀(끌기 · 마관) · R 죽음의 세계(둘만 7초, 능력치 10% 빼앗기)
  K.def('Mordekaiser', {
    P: {
      fight(g, a) { K.add(g, a, 'mpenP', RK(a, 'E', [.05, .075, .1, .125, .15]), 60, a, { id: 'morE' }); },
      hit(g, a, v, ctx) { ctx.r.m += .4 * ctx.A.ap; K.addStk(g, a, 'dr', 1, 3, 4); },
      cast(g, a, sk, hits) { if (hits.length && sk.dmg) K.addStk(g, a, 'dr', 1, 3, 4); },
      tick(g, a) {
        const k = K.st(a), t = K.t(g), f = FT(g, a), A = CStats.now(a);
        if (!f) k.pot = Math.max(0, (k.pot || 0) - L(a, 8, 25) * 3);
        if (K.stk(a, 'dr') < 3 || !f) return;
        K.add(g, a, 'ms', L(a, .03, .09), 1.2, a, { id: 'morP' });
        foesOf(g, a).filter(q => D(q, a) < 325 / 150 + .6 && !K.untargetable(q, t)).forEach(q => K.hurt(g, a, q, { m: 5 + .3 * A.ap + L(a, .01, .05) * HP(q) }, f, 'skill:P'));
      },
      // 잠재 보호막: 준 피해 45% + 받은 피해 7.5% (최대 체력 30%까지)
      deal(g, a, v, ctx) { const k = K.st(a); k.pot = Math.min(.3 * HP(a), (k.pot || 0) + ctx.fr * HP(v) * .45); },
      take(g, src, v, ctx) { if (src && src.side !== v.side) { const k = K.st(v); k.pot = Math.min(.3 * HP(v), (k.pot || 0) + ctx.fr * HP(v) * .075); } },
      kill(g, a, v) { if (a.k3.realm && a.k3.realm.w === v) { a.k3.realm.until = 0; } },
      death(g, a) { const r = a.k3 && a.k3.realm; if (r) { r.until = 0; if (r.w.k3 && r.w.k3.realm) r.w.k3.realm.until = 0; } },
    },
    // Q: 0~45(레벨) 추가 · 혼자 맞으면 30~50% 더
    Q: { shape: 'line', r: 625, w: 160, ct: .5,
      fx: [{ dmg: 'Q', xf: (g, c, q) => { const d = K.amt(c.a, 'Q', q); return (1 + (d && d.m ? L(c.a, 0, 45) / d.m : 0)) * (c.hits.length === 1 ? 1 + RK(c.a, 'Q', [.3, .35, .4, .45, .5]) : 1); } }] },
    W: { win: 4, gap: .5, cdFirst: 1, stages: [
      { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g, c) { const k = K.st(c.a), v = (k.pot || 0) / HP(c.a); k.pot = 0; k.wsh = v; if (v > 0) Sim3.addShield(g, c.a, v, 4); } }],
        when(g, f, a, foes) { const k = K.st(a), inc = Sim3.incoming(g, a, foes); return (k.pot || 0) > .08 * HP(a) && (inc > .03 || a.hp < .5) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
      { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g, c) { const a = c.a, k = K.st(a), left = Math.min(k.wsh || 0, a.sh && a.sh.until > g.t ? a.sh.v : 0); if (left > 0) { a.sh.v -= left; Sim3.heal(g, a, left * HP(a) * RK(a, 'W', [.35, .375, .4, .425, .45])); } k.wsh = 0; } }],
        when(g, f, a, foes) { const k = K.st(a), left = Math.min(k.wsh || 0, a.sh && a.sh.until > g.t ? a.sh.v : 0), re = k.re && k.re.W; return left > .03 && (a.hp < .4 || (re && K.t(g) - re.at > 2.5)) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
    ] },
    E: { shape: 'line', r: 700, w: 200, land: .5, fx: [{ dmg: 'E' }, { cc: 'pull', dur: .3, d: 250 / 150 }] },
    // R: 대상과 단둘이 7초 (안과 밖은 서로 피해를 못 준다 — 위 전역 계기) · 대상 최대 체력 10% 회복 · 능력치 10% 빼앗기
    R: { shape: 'target', r: 650, hit: 'sure', ct: .5,
      fx: [{ slow: .75, dur: .5 },
        { call(g, c, q) {
          const a = c.a, t = K.t(g), Q = CStats.now(q);
          K.st(a).realm = { w: q, until: t + 7 }; K.st(q).realm = { w: a, until: t + 7 };
          Sim3.heal(g, a, HP(q) * .1);
          for (const [ty, fl, v] of [['ad', 'adF', Q.ad], ['ap', 'apF', Q.ap], ['arm', 'armF', Q.arm], ['mr', 'mrF', Q.mr]]) { K.add(g, q, ty, -.1, 7, a, { id: 'morR' + ty }); K.add(g, a, fl, (v || 0) * .1, 7, a, { id: 'morR' + fl }); }
        } }],
      dmgEst(g, a, q) { return .1 + (Sim.isCarry(q) ? .1 : 0); },
      bonus(g, a, tg) { return (Sim.isCarry(tg) ? .15 : 0) + (tg.hp < .6 ? .1 : 0); } },
  });

  // 모르가나: 패시브 스킬 피해 18% 회복(W 쿨 감소) · Q 속박 · W 고통의 그림자(잃은 체력 비례 장판) · E 칠흑의 방패(마법 보호막 + 상태이상 면역) · R 영혼의 족쇄(3초 버티면 다시 피해 + 기절)
  K.def('Morgana', {
    dm: { W1: { t: 'm', b: [6, 11.5, 17, 22.5, 28], r: [[[8.5, 8.5, 8.5, 8.5, 8.5], 'ap']] } },
    P: {
      deal(g, a, v, ctx) { if (/^skill/.test(ctx.tag || '') && ctx.fr > 0) { Sim3.heal(g, a, ctx.fr * HP(v) * .18); const t = K.t(g); if ((a.cd2.W || 0) > t) a.cd2.W -= K.cdOf(a, Sim3.kit(a).find(s => s.key === 'W')) * .05; } },
      tick(g, a) { const t = K.t(g); allyOf(g, a).forEach(q => { if (st1(q, 'morgE', t) && !(q.sh && q.sh.until > g.t && q.sh.v > 0)) K.clear(q, x => x.id === 'morgE'); }); },
    },
    Q: { shape: 'line', r: 1300, w: 140, spd: 1200, stop: 1, fx: [{ dmg: 'Q' }, { cc: 'root', dur: 1, durF: byR([2, 2.25, 2.5, 2.75, 3], 'Q') }] },
    W: { shape: 'circle', r: 900, rad: 280, hit: 'sure', fx: [],
      after: [{ call: (g, c) => pulse(g, c, { at: c.to, rad: 280, dur: 5.5, every: .5, fx: [{ dmg: 'W1', xf: (g, c, q) => 1 + 1.7 * (1 - q.hp) }] }) }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'W1', q)) * (1 + 1.7 * (1 - q.hp)) * 6; } },
    // E: 마법 피해만 막는 보호막 (근사: 모든 피해) · 보호막이 남아 있는 동안 상태이상 면역
    E: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally',
      self: [{ shield: { b: [100, 155, 210, 265, 320], r: [[[70, 70, 70, 70, 70], 'ap']] }, dur: 5, to: 'ally' }, { buff: 'unstop', v: 1, dur: 5, to: 'ally', id: 'morgE' }],
      when(g, f, a, foes, us) {
        let best = null;
        for (const q of us.filter(x => !x.dead && D(x, a) < 800 / 150 + 1)) {
          const th = foes.filter(x => D(x, q) < (x.rng < 5 ? 4 : 6)).length; if (!th) continue;
          const v = .15 + th * .07 + (Sim.isCarry(q) ? .1 : 0) + (q.hp < .5 ? .1 : 0) + ((q.cc || 0) > K.t(g) ? -.2 : 0);
          if (!best || v > best.v) best = { v, tg: q, to: [...q.pos], ally: [q] };
        }
        return best && (g.t - (f.t0 || g.t) >= .5 || best.v > .35) ? best : null;
      } },
    R: { shape: 'self', rad: 625, hit: 'sure', ct: .35,
      need: (a, g) => foesOf(g, a).some(q => D(q, a) < 575 / 150 + .5),
      self: [{ buff: 'ms', v: (g, c) => RK(c.a, 'R', [.2, .4, .6]), dur: 3 }],
      fx: [{ dmg: 'R', x: .5 }, { slow: .2, dur: 3, id: 'morR' },
        { delay: 3, if: (g, c, q) => !c.a.dead && D(q, c.a) < 1050 / 150, dmg: 'R', x: .5 },
        { delay: 3, if: (g, c, q) => !c.a.dead && D(q, c.a) < 1050 / 150, cc: 'stun', dur: 1, durF: byR([1.5, 1.75, 2], 'R') }],
      bonus(g, a, tg, hits) { return (hits.length - 1) * .12; } },
  });

  // 나피리: 패시브 무리(소환수, 레벨 따라 2~5마리) · Q 단검 2번(출혈 중이면 남은 출혈 + 추가 피해 · 회복) · W 무리의 부름(대상 지정 불가 · 무리 추가) · E 돌진 · R 사냥개의 추격(처치하면 한 번 더 + 보호막)
  const packN = a => a.lvl >= 16 ? 5 : a.lvl >= 11 ? 4 : a.lvl >= 6 ? 3 : 2;
  const pack = (g, a, n, dur = 9999, tmp) => K.summon(g, a, { name: tmp ? 'pack2' : 'pack', n, dur, follow: 1, rng: 1, as: .85, fragile: .03, max: tmp ? 2 : packN(a),
    dmg: (a, A) => ({ p: 10 + 2 * a.lvl + .1 * A.bonusAD }) }, { key: 'P', tg: null });
  const packs = (a, t) => K.st(a).units.filter(u => (u.name === 'pack' || u.name === 'pack2') && u.until > t && u.hp > 0);
  const naQ = { call(g, c, q) {
    const a = c.a, t = K.t(g), b = K.mark(q, 'naQ', a);
    if (!b) { K.hurt(g, a, q, K.amt(a, 'Q1', q, 'Q'), c.f, 'skill:Q'); Sim3.dot(g, a, q, K.scale(K.amt(a, 'Qb', q, 'Q'), 1 / 5), 5, 'naQ', 'skill:Q'); K.addMark(g, a, q, 'naQ', 1, 1, 5); return; }
    // 이미 출혈: 남은 출혈 즉시 + 추가 피해 (기본 최대 2배 · 계수 최대 3.5배, 잃은 체력 비례) + 회복
    const m = 1 - q.hp, left = Math.max(0, (q.k3.mk['naQ:' + a.c + a.side].until - t) / 5);
    q.dots = (q.dots || []).filter(x => !(x.id === 'naQ' && x.a === a)); K.takeMark(q, 'naQ', a);
    const bb = K.amt(a, { t: 'p', b: [30, 45, 60, 75, 90] }, q, 'Q'), br = K.amt(a, { t: 'p', b: [0], r: [[[40, 40, 40, 40, 40], 'bad']] }, q, 'Q');
    K.hurt(g, a, q, { p: K.amt(a, 'Qb', q, 'Q').p * left + bb.p * (1 + m) + br.p * (1 + 2.5 * m) }, c.f, 'skill:Q');
    Sim3.heal(g, a, K.healAmt(a, { b: [45, 60, 75, 90, 105], r: [[[40, 40, 40, 40, 40], 'bad']] }, a, 'Q'));
  } };
  K.def('Naafiri', {
    dm: { Q1: { t: 'p', b: [35, 40, 45, 50, 55], r: [[[20, 20, 20, 20, 20], 'bad']] }, Qb: { t: 'p', b: [35, 60, 85, 110, 135], r: [[[80, 80, 80, 80, 80], 'bad']] } },
    P: {
      fight(g, a) { const n = packN(a) - packs(a, K.t(g)).filter(u => u.name === 'pack').length; if (n > 0) pack(g, a, n); K.st(a).pk = K.t(g) + (a.lvl >= 11 ? 10 : a.lvl >= 6 ? 20 : 30); },
      tick(g, a) {
        const k = K.st(a), t = K.t(g);
        if (!FT(g, a)) { const n = packN(a) - packs(a, t).filter(u => u.name === 'pack').length; if (n > 0) pack(g, a, n); return; }   // 싸움 밖: 다시 다 모인다 (근사)
        if (t >= (k.pk || 0)) { k.pk = t + (a.lvl >= 11 ? 10 : a.lvl >= 6 ? 20 : 30); if (packs(a, t).filter(u => u.name === 'pack').length < packN(a)) pack(g, a, 1); }
      },
      cast(g, a, sk, hits) {
        const k = K.st(a), t = K.t(g);
        if (hits.length && sk.dmg) k.pk = (k.pk || t) - 4;
        if (sk.key === 'R') { if (k.rRe > t) { Sim3.addShield(g, a, K.healAmt(a, { b: [100, 150, 200], r: [[[150, 150, 150], 'bad']] }, a, 'R') / HP(a), 3); a.cd2.R = k.rCd; a.ultAt = Math.ceil(a.cd2.R); k.rRe = 0; } else k.rAt = t; }
      },
      kill(g, a) { const k = K.st(a), t = K.t(g); if (t - (k.rAt ?? -99) < 7 && !(k.rRe > t)) { k.rCd = a.cd2.R; a.cd2.R = t; k.rRe = t + 12; K.later(g, t + 12, () => { if (k.rRe && k.rRe <= K.t(g) + .01) { a.cd2.R = Math.max(a.cd2.R || 0, k.rCd); k.rRe = 0; } }); } },
    },
    Q: { win: 4, gap: .5, stages: [
      { shape: 'line', r: 900, w: 50, spd: 1700, fx: [naQ], dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * (K.mark(q, 'naQ', a) ? 1.2 : 1); } },
      { shape: 'line', r: 900, w: 50, spd: 1700, free: 1, fx: [naQ], dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * (K.mark(q, 'naQ', a) ? 1.2 : 1); } },
    ] },
    W: { shape: 'self', kind: 'self', hit: 'sure',
      self: [{ buff: 'untarget', v: 1, dur: 1 }, { buff: 'ad', v: .2, dur: 5 }, { buff: 'ms', v: (g, c) => RK(c.a, 'W', [.2, .225, .25, .275, .3]), dur: 5 },
        { delay: 1.25, call(g, c) { if (!c.a.dead) pack(g, c.a, 2, 3.75, 1); } }],
      when(g, f, a, foes) { const n = foes.filter(q => D(q, a) < 5).length; return n && (a.hp < .5 || Sim3.incoming(g, a, foes) > .06 || g.t - (f.t0 || g.t) < 1) ? { v: .3 + n * .03, tg: a, to: [...a.pos] } : null; } },
    E: { shape: 'circle', r: 350, rad: 230, hit: 'sure', kind: 'dash', use: ['escape', 'always'],
      self: [{ dash: 'point', d: 350 / 150 }], fx: [{ dmg: 'E' }] },
    // R: 0.75초 채널 뒤 돌진 (무리도 함께, 한 마리마다 10%) · 처치 관여하면 12초 안에 한 번 더 (보호막)
    R: { shape: 'target', r: 900, hit: 'sure', kind: 'dash', ct: .75,
      fx: [{ delay: .75, dash: 'target', d: 900 / 150 + 1, gap: .6 }, { delay: .75, dmg: 'R', xf: (g, c) => 1 + .1 * packs(c.a, K.t(g)).length }, { delay: .75, slow: .99, dur: .25 }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * (1 + .1 * packs(a, K.t(g)).length); },
      bonus(g, a, tg) { return (Sim.isCarry(tg) ? .1 : 0) + (tg.hp < .5 ? .1 : 0); } },
  });

  // 나미: 패시브 아군 이동 속도 · Q 물방울(띄움 1.5초) · W 밀물 썰물(적 · 아군 번갈아 튕김) · E 축복(아군 다음 3번 추가 피해 + 둔화) · R 해일(띄움 + 둔화)
  const tides = (g, n, q, k = 1) => K.add(g, q, 'ms', .25 * k, 1.5, n, { id: 'namiP' });
  const ebb = (g, c, first, skip) => {
    const a = c.a, mult = 1 - .1 + .001 * (CStats.now(a).ap || 0), seen = new Set([first]);
    let cur = first, k = 1;
    const go = q => { if (q.side === a.side) { Sim3.heal(g, q, K.healAmt(a, 'Wh', q, 'W') * k); tides(g, a, q); } else K.hurt(g, a, q, K.scale(K.amt(a, 'W', q), k), c.f || FT(g, q), 'skill:W'); };
    if (!skip) go(cur);
    for (let i = 0; i < 2; i++) {
      const want = cur.side === a.side ? 'foe' : 'ally';
      const nx = g.pl.filter(q => !q.dead && !q.recall && !seen.has(q) && (want === 'foe' ? q.side !== a.side : q.side === a.side) && D(q, cur) < 725 / 150 + .5 && !K.untargetable(q, K.t(g))).sort((x, y) => (want === 'ally' ? x.hp - y.hp : D(x, cur) - D(y, cur)))[0];
      if (!nx) break; seen.add(nx); k *= mult; cur = nx; go(cur);
    }
  };
  K.def('Nami', {
    dm: { E1: { t: 'm', b: [20, 30, 40, 50, 60], r: [[[20, 20, 20, 20, 20], 'ap']] }, Wh: { t: 't', b: [55, 80, 105, 130, 155], r: [[[40, 40, 40, 40, 40], 'ap']] } },
    Q: { shape: 'circle', r: 850, rad: 200, land: .73, fx: [{ dmg: 'Q' }, { cc: 'knockup', dur: 1.5 }],
      bonus(g, a, tg) { return Sim.isCarry(tg) ? .05 : 0; } },
    W: { modes: {
      hit: { shape: 'target', r: 725, hit: 'sure', fx: [{ call: (g, c, q) => ebb(g, c, q) }], dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'W', q)); } },
      heal: { shape: 'ally', r: 725, hit: 'sure', kind: 'ally', to: 'ally', self: [{ heal: 'Wh', to: 'ally' }, { call: (g, c) => { const q = c.ally || c.a; if (q.side === c.a.side) tides(g, c.a, q); ebb(g, c, q, true); } }] },
    } },
    E: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally', use: ['buff'], v: .3,
      self: [{ call(g, c) { const q = c.ally || c.a; K.add(g, q, 'namiE', 3, 6, c.a, { id: 'namiE' }); tides(g, c.a, q); } }],
      when(g, f, a, foes, us) {
        const near = foes.filter(q => D(q, a) < 9); if (!near.length) return null;
        const q = us.filter(x => !x.dead && D(x, a) < 800 / 150 + 1 && foes.some(y => D(y, x) < x.rng + 1.5)).sort((x, y) => ((y.kind === 'adc' ? 2 : 0) + (y === a ? -1 : 0)) - ((x.kind === 'adc' ? 2 : 0) + (x === a ? -1 : 0)))[0];
        return q ? { v: .3, tg: q, to: [...q.pos], ally: [q] } : null;
      } },
    R: { shape: 'line', r: 2750, w: 500, spd: 850,
      fx: [{ dmg: 'R' }, { cc: 'knockup', dur: .5 }, { call(g, c, q) { K.add(g, q, 'ms', -.7, 2 + 2 * Math.min(1, D(q, c.a) * 150 / 2750), c.a, { id: 'namiR' }); } }],
      after: [{ call(g, c) { allyOf(g, c.a).filter(q => Sim3.seg(c.a.pos, c.to, q.pos) < 2).forEach(q => tides(g, c.a, q, 2)); } }],
      bonus(g, a, tg, hits) { return (hits.length - 1) * .1; } },
  });

  // 노틸러스: 패시브 평타 속박(대상마다 6초) · Q 닻(끌고 다가감 · 기절) · W 보호막 + 평타 범위 피해 · E 역류(3파 · 둔화) · R 폭뢰(대상까지 길에 있는 적도 띄움)
  K.def('Nautilus', {
    dm: { Rp: { t: 'm', b: [150, 275, 400], r: [[[80, 80, 80], 'ap']] } },
    P: {
      hit(g, a, v, ctx) {
        const t = K.t(g);
        if (!K.mark(v, 'nautP', a)) { K.addMark(g, a, v, 'nautP', 1, 1, 6); ctx.r.p += L(a, 14, 116); K.add(g, v, 'root', 1, L(a, .75, 1.5), a, { id: 'nautP' }); }
        if (st1(a, 'nautW', t) && a.sh && a.sh.until > g.t && a.sh.v > 0) {
          foesOf(g, a).filter(q => q === v || (D(q, v) < 1.5 && !K.untargetable(q, t))).forEach(q => { const d = K.amt(a, 'W', q); if (!d) return; K.hurt(g, a, q, K.scale(d, .5), ctx.f, 'skill:W'); K.later(g, t + 1.25, () => { if (!q.dead && !a.dead) K.hurt(g, a, q, K.scale(d, .5), FT(g, q), 'skill:W'); }); });
        }
      },
    },
    Q: { shape: 'line', r: 1150, w: 180, spd: 2000, stop: 1,
      fx: [{ dmg: 'Q' }, { cc: 'stun', dur: 1 },
        { call(g, c, q) { const a = c.a, mid = [(a.pos[0] + q.pos[0]) / 2, (a.pos[1] + q.pos[1]) / 2]; Sim3.moveToward(g, a, mid, Math.max(0, D(q, a) / 2 - .6)); if (!K.is(q, 'unstop', K.t(g))) Sim3.moveToward(g, q, a.pos, Math.max(0, D(q, a) - 1)); } }],
      bonus(g, a, tg) { return Sim.isCarry(tg) ? .08 : 0; } },
    W: { shape: 'self', kind: 'self', use: ['onFight'], v: .3,
      self: [{ shield: { b: [50, 60, 70, 80, 90], r: [[[8, 9, 10, 11, 12], 'hp']] }, dur: 6 }, { buff: 'nautW', v: 1, dur: 6 }, { call(g, c) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] },
    E: { shape: 'self', rad: 400, hit: 'sure',
      fx: [{ dmg: 'E' }, { dmg: 'E', x: .5, if: (g, c, q) => D(q, c.a) < 2.5 }, { debuff: 'ms', v: (g, c) => -RK(c.a, 'E', [.3, .35, .4, .45, .5]) * .7, dur: 1.5, id: 'nautE' }] },
    // R: 대상에게 쫓아가는 폭뢰 (근사: 0.5초 뒤 도착) · 대상 띄움 1/1.5/2초 + 더 큰 피해 · 지나는 길의 적은 띄움 1초 + 기절
    R: { shape: 'target', r: 825, hit: 'sure',
      hits(a, to, tg, foes) { if (D(tg, a) > 825 / 150 + 1.3) return []; return [tg, ...foes.filter(q => q !== tg && Sim3.seg(a.pos, tg.pos, q.pos) < 1.3)]; },
      fx: [{ delay: .5, if: (g, c, q) => q === c.tg, dmg: 'Rp' }, { delay: .5, if: (g, c, q) => q === c.tg, cc: 'knockup', dur: 1, durF: byR([1, 1.5, 2], 'R') },
        { delay: .3, if: (g, c, q) => q !== c.tg, dmg: 'R' }, { delay: .3, if: (g, c, q) => q !== c.tg, cc: 'knockup', dur: 1 }, { delay: .3, if: (g, c, q) => q !== c.tg, cc: 'stun', dur: 1, durF: byR([1, 1.5, 2], 'R') }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'Rp', q, 'R')) * .6; },
      bonus(g, a, tg) { return (Sim.isCarry(tg) ? .12 : 0); } },
  });

  // 니코: 패시브 변장(근사: 싸움 처음엔 변장 — R 기 모으기를 못 봐서 다 맞는다) · Q 꽃(챔피언 맞히면 두 번 더) · W 분신(3번째 평타 강화 · 투명 + 이속) · E 덩굴(맞히면 커져서 뒤 대상은 더 길게) · R 만개(1.25초 뒤 띄우고 착지 피해 + 기절)
  const disg = (a, t) => !!st1(a, 'neekoD', t);
  K.def('Neeko', {
    dm: { Q2: { t: 'm', b: [35, 60, 85, 110, 135], r: [[[25, 25, 25, 25, 25], 'ap']] } },
    P: {
      fight(g, a) { const k = K.st(a), t = K.t(g); if (t >= (k.dg || 0)) K.add(g, a, 'neekoD', 1, 60, a, { id: 'neekoD' }); },
      take(g, src, v) { if (src && src.side !== v.side) K.st(v).dg = K.t(g) + 2; },
      cast(g, a, sk) { if (sk.dmg && sk.key !== 'R') K.clear(a, x => x.id === 'neekoD'); },
      hit(g, a, v, ctx) { if (K.stk(a, 'w') >= 2) { K.st(a).stk.w = { n: 0 }; const d = K.amt(a, 'W', v); if (d) ctx.r.m += d.m || 0; K.add(g, a, 'ms', RK(a, 'W', [.1, .175, .25, .325, .4]), 1, a, { id: 'neekoWp' }); } else K.addStk(g, a, 'w', 1, 2, 4); },
    },
    Q: { shape: 'circle', r: 800, rad: 225,
      fx: [{ dmg: 'Q' }, { delay: .75, if: (g, c, q) => Sim.dist(q.pos, c.to) < 225 / 150 + .8, dmg: 'Q2' }, { delay: 1.5, if: (g, c, q) => Sim.dist(q.pos, c.to) < 225 / 150 + .8, dmg: 'Q2' }] },
    W: { shape: 'self', kind: 'self', hit: 'sure',
      self: [{ buff: 'untarget', v: 1, dur: .5 }, { buff: 'ms', v: (g, c) => RK(c.a, 'W', [.2, .25, .3, .35, .4]), dur: 3 }, { summon: { name: 'decoy', dur: 3, follow: 0 } }],
      when(g, f, a, foes) { const th = foes.filter(q => D(q, a) < q.rng + 2).length; return th && (a.hp < .35 || (a.hp < .6 && th >= 2)) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
    E: { shape: 'line', r: 1000, w: 140, spd: 1300,
      fx: [{ dmg: 'E' }, { cc: 'root', dur: 1, durF: (g, c, q) => (first(c) === q ? RK(c.a, 'E', [.7, .9, 1.1, 1.3, 1.5]) : RK(c.a, 'E', [1.8, 2.1, 2.4, 2.7, 3])) }] },
    // R: 근사 — 변장 중이 아니면 기 모으는 1.25초 동안 일부가 빠져나간다 (확률 70%만 남음)
    R: { shape: 'self', rad: 600, hit: 'sure', ct: 1.5,
      self: [{ call(g, c) { K.st(c.a).rDisg = disg(c.a, K.t(g)); K.later(g, K.t(g) + .5, () => K.clear(c.a, x => x.id === 'neekoD')); } }],
      fx: [{ delay: 1.25, cc: 'knockup', dur: .6, call(g, c, q) {   // cc 표시는 판단용 · 실제 효과는 call
        if (c.a.dead || D(q, c.a) > 600 / 150 + .8 || !(K.st(c.a).rDisg || (q.cc || 0) > K.t(g) || g.r() < .7)) return;
        K.add(g, q, 'knockup', 1, .6, c.a);
        K.later(g, K.t(g) + .5, () => { if (q.dead || c.a.dead) return; K.hurt(g, c.a, q, K.amt(c.a, 'R', q), FT(g, q), 'skill:R'); K.add(g, q, 'stun', 1, .75, c.a); });
      } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * (disg(a, K.t(g)) ? 1 : .75); },
      bonus(g, a, tg, hits) { return (hits.length - 1) * .12 + (disg(a, K.t(g)) ? .1 : 0); } },
  });

  // 닐라: 패시브 아군 회복 · 보호막 나눠 받기(근사: 미반영) · Q 패시브 방관 · 흡혈(치명타 확률 비례) · Q 채찍(치명타 확률만큼 강함 → 평타 범위 4초) · W 회피(평타 무효) · E 돌진 2충전 · R 회전 끌어당김 + 회복
  K.def('Nilah', {
    dm: { Q: { t: 'p', b: [5, 10, 15, 20, 25], r: [[[90, 95, 100, 105, 110], 'ad']] }, Rb: { t: 'p', b: [125, 225, 325], r: [[[100, 100, 100], 'bad']] } },
    P: {
      fight(g, a) { K.add(g, a, 'armPen', .33 * Math.min(1, CStats.now(a).crit || 0), 60, a, { id: 'nilQp' }); },
      deal(g, a, v, ctx) {
        const c = Math.min(1, CStats.now(a).crit || 0), tag = ctx.tag || '';
        let h = 0; if (tag === 'auto' || tag === 'skill:Q') h = .2 * c; else if (tag === 'skill:R') h = .2 + .3 * c;
        if (!h || !(ctx.fr > 0)) return;
        const amt = ctx.fr * HP(v) * h;
        (tag === 'skill:R' ? allyOf(g, a).filter(q => D(q, a) < 450 / 150 + .8) : [a]).forEach(q => { const over = Math.max(0, amt - (1 - q.hp) * HP(q)); Sim3.heal(g, q, amt); if (over > 0) Sim3.addShield(g, q, over / HP(q), 6); });
      },
      hit(g, a, v, ctx) {
        const t = K.t(g); if (!st1(a, 'nilQ', t)) return;
        foesOf(g, a).filter(q => q !== v && D(q, v) < 1.2 && !K.untargetable(q, t)).forEach(q => K.hurt(g, a, q, { p: ctx.A.ad }, ctx.f, 'auto', { auto: true }));
      },
    },
    Q: { shape: 'line', r: 600, w: 150, hit: 'sure',
      fx: [{ dmg: 'Q', xf: (g, c) => 1 + Math.min(1, CStats.now(c.a).crit || 0) }],
      after: [{ if: (g, c) => c.hits.length > 0, buff: 'nilQ', v: 1, dur: 4 }, { if: (g, c) => c.hits.length > 0, buff: 'as', v: (g, c) => L(c.a, .1, .6), dur: 4, id: 'nilQas' }] },
    W: { shape: 'self', kind: 'self', hit: 'sure',
      self: [{ buff: 'nilW', v: 1, dur: 2.25, id: 'nilW' }, { buff: 'ms', v: (g, c) => RK(c.a, 'W', [.15, .175, .2, .225, .25]), dur: 2.25 },
        { call(g, c) { allyOf(g, c.a).filter(q => q !== c.a && D(q, c.a) < 2).forEach(q => K.add(g, q, 'nilW', 1, 1.5, c.a, { id: 'nilW' })); } }],
      when(g, f, a, foes) { const atk = foes.filter(q => D(q, a) < q.rng + 1.2 && (q.kind === 'adc' || q.kind === 'bruiser' || q.kind === 'dive')).length; return atk && (Sim3.incoming(g, a, foes) > .06 || a.hp < .5) ? { v: .25 + atk * .08, tg: a, to: [...a.pos] } : null; } },
    E: { shape: 'target', r: 550, hit: 'sure', kind: 'dash', ammo: { n: 2, re: [26, 22.5, 19, 15.5, 12] }, gapA: .5, use: ['escape', 'always'],
      self: [{ dash: 'behind' }, { call(g, c) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }], fx: [{ dmg: 'E' }],
      bonus(g, a, tg) { return D(tg, a) > a.rng ? .08 : -.05; } },
    // R: 1초 동안 0.25초마다 (데이터 합계 / 4) · 끝에 폭발 + 250 끌어당김
    R: { shape: 'self', rad: 450, hit: 'sure', chan: 1, every: .25,
      fx: [], tick: [{ dmg: 'R', x: .25 }, { slow: .1, dur: 3, id: 'nilR' }],
      end: [{ call(g, c) { const a = c.a; if (a.dead) return; foesOf(g, a).filter(q => D(q, a) < 450 / 150 + .8 && !K.untargetable(q, K.t(g))).forEach(q => { K.hurt(g, a, q, K.amt(a, 'Rb', q, 'R'), FT(g, q), 'skill:R'); K.push(g, a, q, { dir: 'toward', d: 250 / 150 }, c); }); } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'Rb', q, 'R')); },
      bonus(g, a, tg, hits) { return (hits.length - 1) * .1; } },
  });

  // 녹턴: 패시브 칼날(주기 평타 범위 + 회복) · Q 황혼의 길(길 위 공격력 · 이속) · W 주문 보호막(막으면 공속 2배) · E 공포(2초 버티면) · R 피해망상(전장 합류 — 운영 엔진이 쓴다)
  K.def('Nocturne', {
    P: {
      hit(g, a, v, ctx) {
        const k = K.st(a), t = K.t(g);
        if (t >= (k.ub || 0)) {
          k.ub = t + 13; ctx.r.p += ctx.A.ad * .2 * (ctx.crit ? 1 + ctx.A.critX : 1);
          const o = foesOf(g, a).filter(q => q !== v && D(q, v) < 1.6 && !K.untargetable(q, t));
          o.forEach(q => K.hurt(g, a, q, { p: ctx.A.ad * 1.2 }, ctx.f, 'auto', { auto: true }));
          Sim3.heal(g, a, (L(a, 13, 30) + .3 * ctx.A.ap) * (1 + o.length));
        } else k.ub = (k.ub || 0) - 3;
      },
      tick(g, a) {
        const k = K.st(a), t = K.t(g), b = RK(a, 'W', [.3, .35, .4, .45, .5]);
        K.add(g, a, 'as', b, 1.5, a, { id: 'nocWp' });
        if (k.wAt && t < k.wAt + 1.6 && !st1(a, 'nocW', t)) { K.add(g, a, 'as', b, 5, a, { id: 'nocW2' }); k.wAt = 0; }   // 주문 보호막이 막았다
        if (k.wAt && t >= k.wAt + 1.6) k.wAt = 0;
      },
    },
    Q: { shape: 'line', r: 1125, w: 120, spd: 1600,
      fx: [{ dmg: 'Q' }],
      after: [{ if: (g, c) => c.hits.length > 0, buff: 'adF', v: (g, c) => RK(c.a, 'Q', [20, 30, 40, 50, 60]), dur: 5, id: 'nocQ' }, { if: (g, c) => c.hits.length > 0, buff: 'ms', v: (g, c) => RK(c.a, 'Q', [.15, .2, .25, .3, .35]), dur: 5, id: 'nocQm' }] },
    W: { shape: 'self', kind: 'self', hit: 'sure',
      self: [{ buff: 'sshield', v: 1, dur: 1.5, id: 'nocW' }, { call(g, c) { K.st(c.a).wAt = K.t(g); } }],
      when(g, f, a, foes) { const n = foes.filter(q => D(q, a) < 5).length; return n && (g.t - (f.t0 || g.t) < 1.5 || a.hp < .5) ? { v: .2 + n * .04, tg: a, to: [...a.pos] } : null; } },
    E: { shape: 'target', r: 425, hit: 'sure',
      fx: [{ dot: 'E', dur: 2, id: 'nocE' }, { delay: 2, if: (g, c, q) => !c.a.dead && D(q, c.a) < 465 / 150 + 1.5, cc: 'fear', dur: 1, durF: byR([1.25, 1.5, 1.75, 2, 2.25], 'E') },
        { delay: 2, if: (g, c, q) => !c.a.dead && D(q, c.a) < 465 / 150 + 1.5, slow: .9, dur: 1.5, id: 'nocEs' }] },
    // R: 전장 합류 궁 (Sim.ULT_JOIN — 싸움 밖에서도 쓴다). 싸움 안에서는 멀리 있는 대상(후방 딜러)에게 돌진 + 물리 피해 (6초 시야 좁히기는 시야 체계 몫)
    R: { shape: 'target', r: 2500, hit: 'sure', kind: 'init', bonus(g, a, tg) { return (Sim.isCarry(tg) ? .12 : 0) + (Sim.dist(a.pos, tg.pos) > 4 ? .08 : 0); },
      self: [{ buff: 'unstop', v: 1, dur: .5 }, { dash: 'target', d: 2500 / 150, gap: .6 }], fx: [{ dmg: 'R' }] },
  });

  // 누누와 윌럼프: 패시브 프렐요드의 부름(공속 · 이속 나눔) · Q 잡아먹기(회복) · W 눈덩이(굴려서 띄움) · E 눈덩이 세례(3번, 3초 뒤 속박) · R 절대 영도(3초 채널 보호막 → 폭발)
  const nuBoom = (g, a, frac) => {
    if (a.dead || !(frac > 0)) return;
    const t = K.t(g);
    foesOf(g, a).filter(q => D(q, a) < 650 / 150 + .8 && !K.untargetable(q, t)).forEach(q => { K.hurt(g, a, q, K.scale(K.amt(a, 'R', q), frac), FT(g, q), 'skill:R'); K.add(g, q, 'ms', -.5, 3 * frac, a, { id: 'nuR' }); });
  };
  K.def('Nunu', {
    dm: { Er: { t: 'm', b: [20, 30, 40, 50, 60], r: [[[80, 80, 80, 80, 80], 'ap']] } },
    P: {
      deal(g, a, v) {
        const k = K.st(a), t = K.t(g); if (t < (k.cf || 0)) return; k.cf = t + 1;
        const al = allyOf(g, a).filter(q => q !== a && D(q, a) < 700 / 150).sort((x, y) => (CStats.now(y).as || 0) - (CStats.now(x).as || 0))[0];
        [a, al].filter(Boolean).forEach(q => { K.add(g, q, 'as', .2, 4, a, { id: 'nuP' }); K.add(g, q, 'ms', .1, 4, a, { id: 'nuPm' }); });
      },
      hit(g, a, v, ctx) { if (st1(a, 'nuP', K.t(g))) foesOf(g, a).filter(q => q !== v && D(q, v) < 1.5).forEach(q => K.hurt(g, a, q, { p: ctx.A.ad * .3 }, ctx.f, 'auto', { auto: true })); },
      tick(g, a) { const k = K.st(a), t = K.t(g); if (k.nuR && !(a.k3.chan && a.k3.chan.key === 'R')) { const e = Math.max(0, (k.nuL || k.nuR) - k.nuR); k.nuR = 0; if (e < 2.9) nuBoom(g, a, Math.min(1, e / 3)); } },   // 채널이 끊기면 그만큼만 폭발
    },
    Q: { shape: 'target', r: 200, hit: 'sure',
      fx: [{ dmg: 'Q' }],
      after: [{ if: (g, c) => c.hits.length > 0, call(g, c) { Sim3.heal(g, c.a, K.healAmt(c.a, { b: [39, 57, 75, 93, 111], r: [[[54, 54, 54, 54, 54], 'ap'], [[6, 6, 6, 6, 6], 'bhp']] }, c.a, 'Q') * (c.a.hp < .5 ? 1.5 : 1)); } }] },
    // W: 굴리면서 커진다 (근사: 1.5초 굴려 대상에게 — 데이터는 중간쯤 커진 값)
    W: { shape: 'line', r: 1200, w: 180, hit: 'sure', land: 1.5, rad: 250, ct: 1.5, use: ['engage', 'always'],
      self: [{ call(g, c) { unslow(g, c.a); } }, { dash: 'target', d: 8, gap: .8 }],
      fx: [{ dmg: 'W' }, { cc: 'knockup', dur: .65 }, { cc: 'stun', dur: .9 }] },
    E: { win: 3, gap: .5, cdFirst: 0, stages: [
      { shape: 'line', r: 700, w: 250, spd: 2000, fx: [{ dmg: 'E' }, { slow: .3, dur: 1, id: 'nuE' }, { mark: 'snow', n: 1, max: 1, dur: 4 }],
        after: [{ delay: 3, always: 1, call(g, c) { const a = c.a; if (a.dead) return; foesOf(g, a).filter(q => K.mark(q, 'snow', a) && D(q, a) < 3.5).forEach(q => { K.takeMark(q, 'snow', a); K.hurt(g, a, q, K.amt(a, 'Er', q, 'E'), FT(g, q), 'skill:E'); K.add(g, q, 'root', 1, L(a, .5, 1.5), a); }); } }] },
      { shape: 'line', r: 700, w: 250, spd: 2000, free: 1, fx: [{ dmg: 'E' }, { mark: 'snow', n: 1, max: 1, dur: 4 }] },
      { shape: 'line', r: 700, w: 250, spd: 2000, free: 1, fx: [{ dmg: 'E' }, { mark: 'snow', n: 1, max: 1, dur: 4 }] },
    ] },
    R: { shape: 'self', rad: 650, hit: 'sure', chan: 3, every: .25,
      self: [{ shield: { b: [65, 75, 85], r: [[[150, 150, 150], 'ap'], [[30, 40, 50], 'bhp']] }, dur: 3.5 }, { call(g, c) { K.st(c.a).nuR = K.t(g); K.st(c.a).nuL = K.t(g); } }],
      fx: [], tick: [{ call(g, c, q) { const k = K.st(c.a); k.nuL = K.t(g); const e = K.t(g) - (k.nuR || K.t(g)); K.add(g, q, 'ms', -Math.min(.95, .3 + e * .22), .5, c.a, { id: 'nuR' }); } }],
      end: [{ call(g, c) { K.st(c.a).nuR = 0; nuBoom(g, c.a, 1); } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .75; },
      when(g, f, a, foes) {
        const t = K.t(g), n = foes.filter(q => D(q, a) < 650 / 150 + .3), held = n.filter(q => (q.cc || 0) > t + 1 || K.live(q, t).some(x => x.type === 'ms' && x.v <= -.5));
        if (!n.length || (n.length < 2 && !held.length)) return null;
        return { v: .25 + n.length * .1 + held.length * .1, tg: n[0], to: [...a.pos], hits: n };
      } },
  });

  // 올라프: 패시브 잃은 체력 비례 공속 · 흡혈 · Q 도끼(방깎 · 줍기 근사) · W 공속 + 보호막 · E 고정 피해(평타마다 쿨 1초) · R 라그나로크(정화 · 면역 · 공격력, 평타로 연장)
  K.def('Olaf', {
    P: {
      as(a, A, v) { const m = Math.min(1, (1 - a.hp) / .7), b = CStats.of(a.c); return Math.min(2.5, v + ((b && (b.asR || b.as)) || .65) * L(a, .5, 1) * m); },   // 기본 공속에 더하는 추가 공속
      deal(g, a, v, ctx) { if (ctx.tag === 'auto' && ctx.fr > 0) Sim3.heal(g, a, ctx.fr * HP(v) * L(a, .08, .25) * Math.min(1, (1 - a.hp) / .7)); },
      hit(g, a, v) { const t = K.t(g); a.cd2.E = Math.max(t, (a.cd2.E || 0) - 1); const r = st1(a, 'olafR', t); if (r) K.live(a, t).filter(x => x.id === 'olafR' || x.id === 'olafRad').forEach(x => { x.until = Math.max(x.until, t + 2.5); }); },
      tick(g, a) { const b = RK(a, 'R', [10, 15, 20]); if (a.lvl >= 6) { K.add(g, a, 'armF', b, 1.5, a, { id: 'olafRp' }); K.add(g, a, 'mrF', b, 1.5, a, { id: 'olafRm' }); } },
    },
    // Q: 근사 — 도끼 줍기는 싸움 중 대체로 성공 (쿨 3초 감소)
    Q: { shape: 'line', r: 1000, w: 180, spd: 1600,
      fx: [{ dmg: 'Q' }, { debuff: 'ms', v: (g, c) => -RK(c.a, 'Q', [.25, .3, .35, .4, .45]), dur: 2, id: 'olafQ' }, { debuff: 'arm', v: -.2, dur: 4, id: 'olafQa' }],
      after: [{ if: (g, c) => c.hits.length > 0, delay: 1, cdr: { k: 'Q', s: 3 } }] },
    W: { shape: 'self', kind: 'self', use: ['onFight'], v: .3,
      self: [{ buff: 'as', v: (g, c) => RK(c.a, 'W', [.4, .5, .6, .7, .8]), dur: 5 }, { shield: { b: [10, 40, 70, 100, 130], r: [[[17.5, 17.5, 17.5, 17.5, 17.5], 'tmiss']] }, dur: 2.5 }, { call(g, c) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] },
    E: { shape: 'target', r: 325, hit: 'sure',
      fx: [{ dmg: 'E' }, { always: 1, call(g, c, q) { const t = K.t(g); if (q.dead) { const s = Sim3.costOf(c.a, 'E'); if (s) Sim3.heal(g, c.a, s.v); } const r = st1(c.a, 'olafR', t); if (r) K.live(c.a, t).filter(x => x.id === 'olafR' || x.id === 'olafRad').forEach(x => { x.until = Math.max(x.until, t + 2.5); }); } }] },
    R: { shape: 'self', kind: 'self', hit: 'sure',
      self: [{ call: (g, c) => cleanse(g, c.a, true) }, { buff: 'unstop', v: 1, dur: 3, id: 'olafR' }, { buff: 'adF', v: (g, c) => RK(c.a, 'R', [10, 20, 30]) + .25 * CStats.now(c.a).ad, dur: 3, id: 'olafRad' }, { buff: 'ms', v: (g, c) => RK(c.a, 'R', [.2, .45, .7]), dur: 1 }],
      when(g, f, a, foes) { const n = foes.filter(q => D(q, a) < 4).length; return n ? { v: .45 + n * .05, tg: a, to: [...a.pos] } : null; } },
  });

  // 오리아나: 공(위치 · 붙은 아군) · 패시브 평타 마법 피해(같은 대상 중첩) · Q 공 보내기 · W 불협화음(둔화 · 가속) · E 보호(아군에 붙여 보호막 · 방어) · R 충격파(공 둘레 끌어당겨 기절)
  const ball = (a, t) => { const k = K.st(a); const b = k.ball || (k.ball = { on: a, pos: [...a.pos] }); if (b.on && (b.on.dead || b.on.recall)) b.on = a; if (!b.on && Sim.dist(b.pos, a.pos) > 1290 / 150) b.on = a; return b.on ? b.on.pos : b.pos; };
  const nearBall = (a, foes, r) => { const p = ball(a); return foes.filter(q => Sim.dist(q.pos, p) < r / 150 + .8); };
  K.def('Orianna', {
    P: {
      init(g, a) { K.st(a).ball = { on: a, pos: [...a.pos] }; },
      fight(g, a) { const k = K.st(a); if (!k.ball || (k.ball.on == null && Sim.dist(k.ball.pos, a.pos) > 6)) k.ball = { on: a, pos: [...a.pos] }; },
      hit(g, a, v, ctx) { const k = K.st(a); if (k.ow !== v) { k.ow = v; k.st2 = 0; } const b = L(a, 10, 50) + .15 * ctx.A.ap; ctx.r.m += b * (1 + .2 * (k.st2 || 0)); k.st2 = Math.min(2, (k.st2 || 0) + 1); },
      tick(g, a) { const b = K.st(a).ball; if (b && b.on && !b.on.dead) { const v = RK(a, 'E', [6, 12, 18, 24, 30]); K.add(g, b.on, 'armF', v, 1.5, a, { id: 'oriE' }); K.add(g, b.on, 'mrF', v, 1.5, a, { id: 'oriEm' }); } },
    },
    Q: { shape: 'circle', r: 825, rad: 175, spd: 1400,
      hits(a, to, tg, foes) { if (D(tg, a) > 825 / 150 + 1.3) return []; const p = ball(a); return foes.filter(q => Sim.dist(q.pos, to) < 175 / 150 + .8 || Sim3.seg(p, to, q.pos) < .9).sort((x, y) => (x === tg ? -1 : y === tg ? 1 : 0)); },
      fx: [{ dmg: 'Q', first: .7 }],
      after: [{ call(g, c) { K.st(c.a).ball = { on: null, pos: [...c.to] }; } }] },
    W: { shape: 'circle', r: 1300, rad: 225, hit: 'sure',
      hits(a, to, tg, foes) { const p = ball(a); return Sim.dist(tg.pos, p) < 225 / 150 + .8 ? nearBall(a, foes, 225) : []; },
      fx: [{ dmg: 'W' }, { debuff: 'ms', v: (g, c) => -RK(c.a, 'W', [.2, .25, .3, .35, .4]), dur: 2, id: 'oriW' }],
      after: [{ call(g, c) { const p = ball(c.a); allyOf(g, c.a).filter(q => Sim.dist(q.pos, p) < 2.3).forEach(q => K.add(g, q, 'ms', RK(c.a, 'W', [.2, .25, .3, .35, .4]), 2, c.a, { id: 'oriWa' })); } }] },
    // E: 공을 아군(또는 자신)에게 — 지나는 길의 적 피해 · 보호막. R 준비됐으면 적 사이로 들어가는 아군을 고른다
    E: { shape: 'ally', r: 1120, hit: 'sure', kind: 'ally', to: 'ally',
      self: [{ shield: { b: [55, 90, 125, 160, 195], r: [[[45, 45, 45, 45, 45], 'ap']] }, dur: 2.5, to: 'ally' },
        { call(g, c) { const a = c.a, al = c.ally || a, p = ball(a), t = K.t(g); foesOf(g, a).filter(q => Sim3.seg(p, al.pos, q.pos) < 1 && !K.untargetable(q, t)).forEach(q => K.hurt(g, a, q, K.amt(a, 'E', q), c.f, 'skill:E')); K.st(a).ball = { on: al, pos: [...al.pos] }; } }],
      when(g, f, a, foes, us) {
        const R = Sim3.kit(a).find(s => s.key === 'R'), rUp = R && K.ready(g, a, R), cur = ball(a);
        let best = null;
        for (const q of us.filter(x => !x.dead && D(x, a) < 1120 / 150 + 1)) {
          const n = foes.filter(x => D(x, q) < 415 / 150 + .5).length, here = foes.filter(x => Sim.dist(x.pos, cur) < 415 / 150 + .5).length;
          let v = 0;
          if (rUp && n >= 2 && n > here) v = .35 + n * .1;
          const inc = Sim3.incoming(g, q, foes); if (inc > .04 && q.hp < .6) v = Math.max(v, .2 + (Sim.isCarry(q) ? .1 : 0));
          if (v && (!best || v > best.v)) best = { v, tg: q, to: [...q.pos], ally: [q] };
        }
        return best;
      } },
    R: { shape: 'circle', r: 1300, rad: 415, hit: 'sure', ct: .5,
      hits(a, to, tg, foes) { const p = ball(a); return Sim.dist(tg.pos, p) < 415 / 150 + .8 ? nearBall(a, foes, 415) : []; },
      fx: [{ dmg: 'R' }, { cc: 'stun', dur: .75 },
        { call(g, c, q) { const p = ball(c.a), dd = Sim.dist(q.pos, p); if (dd < .3 || K.is(q, 'unstop', K.t(g))) return; Sim3.moveToward(g, q, p, Math.min(325 / 150, dd - .2)); } }],
      bonus(g, a, tg, hits) { return hits.length >= 2 ? .15 * (hits.length - 1) : (K.estDmg(g, a, Sim3.kit(a).find(s => s.key === 'R'), tg) >= tg.hp ? 0 : -.25); } },
  });

  // 오른: 패시브 취약(오른 · 아군의 이동 불가 효과가 터뜨려 최대 체력 피해 + 상태이상 30% 연장. 근사: 1초마다 확인) · 아이템 강화(운영 몫, 미반영) · Q 균열 + 기둥(벽) · W 풀무질(최대 체력 비례 · 취약) · E 돌진(벽 · 기둥에 박으면 띄움) · R 대장장이 신의 부름(정령 두 번)
  const brittle = (g, o, q) => K.add(g, q, 'brittle', 1, 3, o, { id: 'brittle' });
  const popBrittle = (g, o, q) => {
    const t = K.t(g), b = q.k3 && K.live(q, t).find(x => x.type === 'brittle' && x.src && x.src.side !== q.side); if (!b) return;
    K.clear(q, x => x === b); const src = b.src;
    K.hurt(g, src, q, { m: L(src, .1, .18) * HP(q) }, FT(g, q), 'skill:P');
    if ((q.cc || 0) > t) { const add = ((q.cc || 0) - t) * .3; q.cc += add; K.live(q, t).filter(x => K.CCT[x.type] && K.CCT[x.type].hard).forEach(x => { x.until += add; }); }
  };
  const ornnPath = (g, a, to, d) => {   // 목표 쪽으로 d(맵 단위)까지, 벽 · 기둥에 막히면 멈춘다
    const dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], Lh = Math.hypot(dx, dy) || 1, ux = dx / Lh, uy = dy / Lh;
    let s = 0; for (; s < d; s += .25) { if (K.blocked(g, [a.pos[0] + ux * (s + .25), a.pos[1] + uy * (s + .25)])) return { end: [a.pos[0] + ux * s, a.pos[1] + uy * s], wall: true }; }
    return { end: [a.pos[0] + ux * d, a.pos[1] + uy * d], wall: false };
  };
  K.def('Ornn', {
    P: {
      hit(g, a, v, ctx) { const t = K.t(g); if (v.k3 && K.live(v, t).some(x => x.type === 'brittle')) K.push(g, a, v, { dir: 'away', d: .8 }, { foes: [] }); },
      tick(g, a) { const t = K.t(g); foesOf(g, a).forEach(q => { if ((q.cc || 0) > t && q.k3 && K.live(q, t).some(x => x.type === 'brittle' && x.src === a)) popBrittle(g, a, q); }); },
    },
    // Q: 첫 챔피언 200 뒤에서 멈추고 1.125초 뒤 기둥(4초 동안 벽)
    Q: { shape: 'line', r: 750, w: 130, spd: 1800,
      fx: [{ dmg: 'Q' }, { slow: .4, dur: 2, id: 'ornnQ' }],
      after: [{ call(g, c) {
        const a = c.a, h = c.hits.slice().sort((x, y) => D(x, a) - D(y, a))[0], dx = c.to[0] - a.pos[0], dy = c.to[1] - a.pos[1], Lh = Math.hypot(dx, dy) || 1;
        const at = h ? [h.pos[0] + dx / Lh * 1.33, h.pos[1] + dy / Lh * 1.33] : [a.pos[0] + dx / Lh * 5, a.pos[1] + dy / Lh * 5];
        K.later(g, K.t(g) + 1.125, () => { (g.k3w ||= []).push({ at, from: [...a.pos], len: 1.2, until: K.t(g) + 4, side: a.side, ornn: 1 }); });
      } }] },
    W: { shape: 'cone', r: 500, ang: 60, hit: 'sure', ct: .75,
      self: [{ buff: 'unstop', v: 1, dur: .75 }],
      fx: [{ call(g, c, q) { const d = K.amt(c.a, 'W', q), mn = RK(c.a, 'W', [80, 130, 180, 230, 280]); K.hurt(g, c.a, q, (d && d.m > mn) ? d : { m: mn }, c.f, 'skill:W'); } }, { call: (g, c, q) => brittle(g, c.a, q) }],
      after: [{ dash: 'target', d: 1.5, gap: 1 }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'W', q)); } },
    // E: 지나는 적 피해 · 벽(지형 · 기둥 · 다른 벽)에 박으면 둘레 띄움 1.25초 + 같은 피해 (지나며 맞은 적은 한 번만)
    E: { shape: 'line', r: 800, w: 150, hit: 'sure', kind: 'dash',
      hits(a, to, tg, foes) { if (D(tg, a) > 800 / 150 + 1) return []; const P = ornnPath(K.g, a, to, 800 / 150); return foes.filter(q => Sim3.seg(a.pos, P.end, q.pos) < 1.1); },
      self: [{ call(g, c) { const P = ornnPath(g, c.a, c.to, 800 / 150); c.wallHit = P.wall; Sim3.move(g, c.a, P.end); c.a.castUntil = Math.max(c.a.castUntil || 0, K.t(g) + .5); } }],
      fx: [{ dmg: 'E' }],
      after: [{ if: (g, c) => c.wallHit, call(g, c) {
        const a = c.a, t = K.t(g);
        foesOf(g, a).filter(q => D(q, a) < 360 / 150 + .8 && !K.untargetable(q, t)).forEach(q => { if (!c.hits.includes(q)) K.hurt(g, a, q, K.amt(a, 'E', q), c.f, 'skill:E'); K.add(g, q, 'knockup', 1, 1.25, a); popBrittle(g, a, q); });
        if (g.k3w) g.k3w = g.k3w.filter(w => !(w.ornn && Sim.dist(w.at, a.pos) < 2));   // 기둥은 부서진다
      } }],
      bonus(g, a, tg) { const P = ornnPath(g, a, tg.pos, 800 / 150); return P.wall && Sim.dist(P.end, tg.pos) < 360 / 150 + .5 ? .3 : -.05; } },
    // R: 정령이 멀리서 오리온 쪽으로 (근사: 싸움 범위 1500으로) 첫 번째 = 둔화 + 취약 · 재시전 = 머리로 받아 띄움 + 기절 1초(첫 챔피언 뒤 0.5초)
    R: { win: 4, gap: 1.25, cdFirst: 1, stages: [
      { shape: 'line', r: 1500, w: 340, spd: 1000, use: ['engage'],
        fx: [{ dmg: 'R', x: .5 }, { debuff: 'ms', v: (g, c) => -RK(c.a, 'R', [.4, .5, .6]), dur: 2, id: 'ornnR' }, { call: (g, c, q) => brittle(g, c.a, q) }],
        bonus(g, a, tg, hits) { return (hits.length - 1) * .1; } },
      { shape: 'line', r: 900, w: 340, spd: 1200, need0: .05,
        self: [{ dash: 'target', d: 2, gap: 1.5 }],
        fx: [{ dmg: 'R', x: .5 }, { call(g, c, q) { const f1 = first(c) === q; K.add(g, q, 'knockup', 1, f1 ? 1 : .5, c.a); K.add(g, q, 'stun', 1, f1 ? 1 : .5, c.a); popBrittle(g, c.a, q); brittle(g, c.a, q); } }] },
    ] },
  });
})();
