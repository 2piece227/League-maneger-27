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

  // ---------- 묶음 공용 도우미 ----------
  const RK = (a, k, arr) => arr[Math.min(arr.length, Sim3.rank(a, k)) - 1];
  const MH = q => CStats.now(q).maxHP;
  const NOW = g => K.t(g || K.g);
  const foesOf = (g, a) => g.pl.filter(q => q.side !== a.side && !q.dead && !q.recall);
  const near = (g, a, at, R) => foesOf(g, a).filter(q => Sim.dist(q.pos, at) < R);
  const stkT = (a, name) => { const s = K.st(a).stk[name], t = NOW(); return s && (!s.until || s.until > t) ? s.n : 0; };
  const mk = (q, name, a) => q.k3 && q.k3.mk[name + ':' + a.c + a.side];
  const reset = a => { a.atkT = Math.max(a.atkT || 0, 1); };
  const inFight = (g, a) => g.fights.some(f => f.mem.has(a));
  // 벽(지형)이 가까이 있나: 둘레 12방향 · 1~R(맵 단위)
  const wallNear = (p, R) => { for (let i = 0; i < 12; i++) { const an = i * Math.PI / 6; for (let d = 1; d <= R; d += 1) if (Rift.wall([p[0] + Math.cos(an) * d, p[1] + Math.sin(an) * d])) return true; } return false; };
  // a → q 방향으로 q 뒤에 벽이 있나 (d 맵 단위 안)
  const wallBehind = (g, a, q, d = 2) => { const dx = q.pos[0] - a.pos[0], dy = q.pos[1] - a.pos[1], Lh = Math.hypot(dx, dy) || 1; for (let s = .5; s <= d; s += .5) if (K.blocked(g, [q.pos[0] + dx / Lh * s, q.pos[1] + dy / Lh * s])) return true; return false; };

  // 바드: 패시브 정령(평타 추가 마법 피해 · 둔화, 종 수에 따라) · Q 두 번째 대상이나 벽에 닿으면 둘 다 기절 · W 회복 성소(2개 충전) · E 벽 통로(도주) · R 운명의 소용돌이(적 · 아군 모두 정지)
  //  근사: 종(차임) 수 = 경기 분 × 0.9 (프로 바드 분당 약 1개) · 성소는 놓자마자 먹는다(덜 찬 회복량 × 1.3) · E 통로는 본진 쪽 5칸 도주
  const chimes = g => Math.max(0, Math.min(45, ((g ? g.t : 0) / 60 - 1) * .9));
  K.def('Bard', {
    P: {
      init(g, a) { K.st(a).meep = 1; K.st(a).meepAt = 0; },
      tick(g, a) {
        const k = K.st(a), t = NOW(g), ch = chimes(g), mx = Math.min(9, 1 + Math.floor(ch / 5)), re = Math.max(4, 8 - ch / 10);
        if (k.meep < mx && t - k.meepAt >= re) { k.meep++; k.meepAt = t; }
      },
      hit(g, a, v, ctx) {
        const k = K.st(a); if (!(k.meep >= 1)) return;
        k.meep--; k.meepAt = NOW(g);
        const ch = chimes(g), m = 35 + 10 * Math.floor(ch / 5) + .4 * ctx.A.ap;
        ctx.r.m += m;
        if (ch >= 5) K.add(g, v, 'ms', -Math.min(.75, .25 + .5 * (ch - 5) / 30), 1, a, { id: 'bardP' });
        if (ch >= 15) near(g, a, v.pos, 1.8).forEach(q => { if (q !== v) K.hurt(g, a, q, { m }, ctx.f, 'skill:P'); });
      },
    },
    // Q 우주의 결속: 첫 대상 피해 + 둔화 60%, 뒤 300 유닛 안에 두 번째 대상이나 벽이 있으면 둘 다 기절
    Q: { shape: 'line', r: 850, w: 120, spd: 1500,
      hits(a, to, tg, foes) {
        const dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], Lh = Math.hypot(dx, dy) || 1, end = [a.pos[0] + dx / Lh * 850 / 150, a.pos[1] + dy / Lh * 850 / 150];
        const on = foes.filter(q => Sim3.seg(a.pos, end, q.pos) < 120 / 300 + .8).sort((x, y) => D(x, a) - D(y, a)); if (!on.length) return [];
        const f0 = on[0], e2 = [f0.pos[0] + dx / Lh * 2.4, f0.pos[1] + dy / Lh * 2.4];
        const b = foes.find(q => q !== f0 && Sim3.seg(f0.pos, e2, q.pos) < 1); return b ? [f0, b] : [f0];
      },
      fx: [{ dmg: 'Q' }, { call(g, c, q) {
        const dur = RK(c.a, 'Q', [1, 1.2, 1.4, 1.6, 1.8]), two = c.hits.length >= 2 || wallBehind(g, c.a, q, 2);
        if (two) K.add(g, q, 'stun', 1, dur, c.a, { id: 'bardQ' }); else K.add(g, q, 'ms', -.6, dur, c.a, { id: 'bardQs' });
      } }],
      mark(g, a, hits) { return hits.length >= 2 ? .3 : 0; },
      bonus(g, a, tg) { return wallBehind(g, a, tg, 2) ? .2 : 0; } },
    // W 수호자의 성소: 아군 회복 + 이동 속도 (2개 충전)
    W: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally', ammo: { n: 2, re: 12 }, gapA: .5,
      self: [{ heal: { b: [25, 50, 75, 100, 125], r: [[[30, 30, 30, 30, 30], 'ap']] }, x: 1.3, to: 'ally' }, { buff: 'ms', v: .25, dur: 1.5, to: 'ally' }],
      when(g, f, a, foes, us) { const al = us.filter(q => !q.dead && D(q, a) < 800 / 150 + 1 && q.hp < .7).sort((x, y) => x.hp - y.hp)[0]; return al ? { v: .15 + (1 - al.hp) * .35, tg: al, to: [...al.pos], ally: [al] } : null; } },
    // E 신비한 여정: 지형을 가로지르는 통로 → 위험할 때 빠지는 길
    E: { shape: 'self', kind: 'esc', esc: 1, hit: 'sure', fx: [], use: ['escape'] },
    // R 운명의 소용돌이: 범위 안 모두(적 · 아군 · 본인) 2.5초 정지. 적은 기절 + 무적 → 아군이 모여 들어올 시간 / 물린 아군 살리기
    R: { shape: 'circle', r: 3400, rad: 350, spd: 1200,
      fx: [{ cc: 'stun', dur: 2.5 }, { call(g, c, q) { K.add(g, q, 'stasis', 1, 2.5, c.a, { id: 'bardR' }); K.add(g, q, 'untarget', 1, 2.5, c.a, { id: 'bardRu' }); } }],
      after: [{ call(g, c) { g.pl.filter(q => q.side === c.a.side && !q.dead && Sim.dist(q.pos, c.to) < 350 / 150 + .8).forEach(q => { K.add(g, q, 'stasis', 1, 2.5, c.a, { id: 'bardR' }); K.add(g, q, 'untarget', 1, 2.5, c.a, { id: 'bardRu' }); }); } }],
      when(g, f, a, foes, us) {
        const R = 350 / 150 + .8, reach = 3400 / 150; let best = null;
        const at = c => ({ E: foes.filter(q => Sim.dist(q.pos, c) < R), A: us.filter(q => !q.dead && Sim.dist(q.pos, c) < R) });
        // 살리기: 물린 우리 딜러 자리
        us.filter(q => !q.dead && Sim.isCarry(q) && q !== a && q.hp < .3 && D(q, a) < reach && Sim3.incoming(g, q, foes) > 0).forEach(q => { const h = at(q.pos); const v = .35 + h.E.length * .1; if (!best || v > best.v) best = { v, tg: h.E[0] || q, to: [...q.pos], hits: h.E }; });
        // 묶기: 적 둘 이상, 아군은 안 걸리고, 아군 둘 이상이 따라 들어갈 거리
        foes.filter(q => D(q, a) < reach).forEach(q => { const h = at(q.pos); if (h.E.length < 2 || h.A.length) return; const fol = us.filter(x => x !== a && !x.dead && Sim.dist(x.pos, q.pos) < 9).length; if (fol < 2) return; const v = .14 * h.E.length + (h.E.some(Sim.isCarry) ? .08 : 0); if (!best || v > best.v) best = { v, tg: q, to: [...q.pos], hits: h.E }; });
        return best;
      } },
  });

  // 벨베스: 패시브 스킬마다 공속(라벤더 2중첩) · 처치 관여마다 영구 공속 · 평타 피해 75% / Q 방향별 돌진(충전 4) · W 꼬리(띄움 · Q 하나 돌려받음) · E 제자리 연속 베기(체력 낮은 대상, 잃은 체력 비례) · R 산호를 먹고 진정한 모습 + 2타마다 고정 피해 중첩
  //  근사: Q 4방향 각자의 재사용 대기 → 충전 4개(번갈아 회복) · 진정한 모습의 추가 체력은 회복으로 · 사거리 +75는 빠짐
  const BVE = { call(g, c, q) { const d = K.scale(K.amt(c.a, 'E1', q, 'E'), 1 + 3 * (1 - q.hp)); const fr = Sim3.frac(c.a, q, d); K.hurt(g, c.a, q, d, c.f, 'skill:E'); Sim3.heal(g, c.a, fr * MH(q) * .2); } };
  K.def('Belveth', {
    dm: { E1: { t: 'p', b: [6, 7, 8, 9, 10], r: [[[8, 8, 8, 8, 8], 'ad']] } },
    P: {
      cast(g, a) { K.addStk(g, a, 'dil', 2, 6, 5); },
      hit(g, a, v, ctx) {
        const k = K.st(a);
        if (a.lvl >= 6) {   // R 패시브: 같은 대상 2타마다 고정 피해, 터질 때마다 그 값만큼 커진다 (대상을 바꾸면 처음부터)
          if (k.rTg !== v) { k.rTg = v; k.rN = 0; k.rS = 0; }
          if (++k.rN % 2 === 0) { ctx.r.t += (RK(a, 'R', [6, 8, 10]) + .12 * ctx.A.bonusAD) * (1 + k.rS); k.rS++; }
        }
        ctx.r.p *= .75; ctx.r.m *= .75; ctx.r.t *= .75;
        if (stkT(a, 'dil') > 0) K.addStk(g, a, 'dil', -1, 6, 5);
      },
      as(a, A, v) { const t = NOW(); let k = 1 + (stkT(a, 'dil') > 0 ? L(a, .2, .4) : 0) + K.stk(a, 'lav') * L(a, .0028, .011); if (K.is(a, 'bvTrue', t)) k += RK(a, 'R', [.1, .15, .2]); return Math.min(5, v * k); },
      kill(g, a, v) { K.addStk(g, a, 'lav', 2); if (a.lvl >= 6) K.st(a).coral = { pos: [...v.pos], until: NOW(g) + 15 }; },
    },
    Q: { shape: 'target', r: 450, hit: 'sure', ammo: { n: 4, re: [4, 3.5, 3, 2.5, 2] }, gapA: .75,
      self: [{ dash: 'target', d: 3, gap: .6 }], fx: [{ dmg: 'Q' }], after: [{ call(g, c) { reset(c.a); } }] },
    W: { shape: 'line', r: 715, w: 200, ct: .5,
      fx: [{ dmg: 'W' }, { cc: 'knockup', dur: .75 }, { call(g, c, q) { K.add(g, q, 'ms', -.5, .75 + RK(c.a, 'W', [1.25, 1.5, 1.75, 2, 2.25]), c.a, { id: 'bvW' }); } }],
      after: [{ if: (g, c) => c.hits.length > 0, call(g, c) { const am = K.st(c.a).ammo.Q; if (am && am.n < 4) am.n++; } }] },
    // E 왕실의 소용돌이: 1.5초 제자리(피해 감소 · 흡혈), 0.25초마다 가까운 적 중 체력 비율이 가장 낮은 대상을 벤다 (잃은 체력 0~100% → 피해 1~4배)
    //  첫 베기는 바로(fx), 나머지 5번은 채널(0.25초마다)
    E: { shape: 'self', rad: 500, hit: 'sure', kind: 'self', chan: 1.25, every: .25, follow: false,
      hits(a, to, tg, foes) { const L2 = foes.filter(q => D(q, a) < 500 / 150 + .8).sort((x, y) => x.hp - y.hp); return L2.slice(0, 1); },
      self: [{ buff: 'dr', v: (g, c) => RK(c.a, 'E', [.35, .4, .45, .5, .55]), dur: 1.5 }, { buff: 'ms', v: -.95, dur: 1.5, id: 'bvEroot' }],
      fx: [BVE], tick: [BVE],
      when(g, f, a, foes) { const L2 = foes.filter(q => D(q, a) < 500 / 150 + .5).sort((x, y) => x.hp - y.hp); return L2.length ? { v: .3 + (1 - L2[0].hp) * .2 + (a.hp < .5 ? .1 : 0), tg: L2[0], to: [...a.pos], hits: L2.slice(0, 1) } : null; } },
    // R 끝없는 연회: 처치 관여 자리에 생긴 공허 산호를 먹는다 → 폭발 고정 피해 + 진정한 모습 60초 (공속 · 체력)
    R: { shape: 'circle', r: 600, rad: 500, hit: 'sure', kind: 'self', cd: 1, cdFix: 1,
      need: (a, g) => { const c = K.st(a).coral; return !!c && c.until > NOW(g) && Sim.dist(c.pos, a.pos) < 450 / 150 + 3; },
      self: [{ call(g, c) { const co = K.st(c.a).coral; if (co) Sim3.move(g, c.a, co.pos); } },
        { buff: 'bvTrue', v: 1, dur: 60 }, { heal: { b: [100, 150, 200], r: [[[90, 90, 90], 'ap']] } }],
      fx: [{ dmg: 'R' }, { slow: .5, dur: 1 }],
      after: [{ call(g, c) { K.st(c.a).coral = null; } }],
      when(g, f, a, foes) { const co = K.st(a).coral; if (!co) return null; const h = foes.filter(q => Sim.dist(q.pos, co.pos) < 500 / 150 + .8); return { v: .5 + h.length * .1, tg: h[0] || a, to: [...co.pos], hits: h }; } },
  });

  // 블리츠크랭크: 패시브 체력 30% 아래 마나 보호막 · Q 로켓 손(끌기 + 0.65초 기절) · W 폭주(공속 · 이속, 끝나면 둔화) · E 강철 주먹(다음 평타 띄움) · R 정전기장(평타 표식 1초 뒤 피해 / 사용: 보호막 파괴 · 침묵)
  K.def('Blitzcrank', {
    dm: { E: { t: 'p', b: 0, r: [[[100, 100, 100, 100, 100], 'ad'], [[25, 25, 25, 25, 25], 'ap']] }, R2: { t: 'm', b: [275, 400, 525], r: [[[100, 100, 100], 'ap']] } },
    P: {
      take(g, src, v, ctx) { const k = K.st(v), t = NOW(g); if (v.hp - ctx.fr < .3 && t >= (k.pAt || 0) && v.mpMax) { k.pAt = t + 90; Sim3.addShield(g, v, .35 * (v.mpMax || 0) / MH(v), 10); } },
      // R 패시브: 궁이 돌고 있지 않으면 평타가 1초 뒤 마법 피해
      hit(g, a, v, ctx) { const t = NOW(g); if (a.lvl < 6 || (a.cd2.R || 0) > t) return; K.later(g, t + 1, () => { if (!v.dead && !a.dead) K.hurt(g, a, v, K.amt(a, 'R', v), ctx.f, 'skill:R'); }); },
    },
    Q: { shape: 'line', r: 1079, w: 140, spd: 1800, stop: 1, ct: .25,
      fx: [{ dmg: 'Q' }, { cc: 'stun', dur: .65 }, { move: 'toward', d: 8 }],
      bonus(g, a, tg) { return (Sim.isCarry(tg) ? .15 : 0) - (tg.kind === 'tank' ? .1 : 0); } },
    W: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .3,
      self: [{ buff: 'as', v: (g, c) => RK(c.a, 'W', [.3, .4, .5, .6, .7]), dur: 5 }, { buff: 'ms', v: (g, c) => RK(c.a, 'W', [.6, .65, .7, .75, .8]) * .6, dur: 2.9 },
        { delay: 5, call(g, c) { K.add(g, c.a, 'ms', -.3, 1.5, null, { id: 'blitzWend' }); } }] },
    E: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .35,
      self: [{ next: { n: 1, add: 'E', dur: 5, fx: [{ cc: 'knockup', dur: 1 }] } }, { call(g, c) { reset(c.a); } }] },
    R: { shape: 'self', rad: 600, hit: 'sure',
      fx: [{ call(g, c, q) { q.sh = null; } }, { dmg: 'R2' }, { cc: 'silence', dur: .5 }] },
  });

  // 브랜드: 패시브 불씨(스킬마다 1중첩 · 최대 3, 3중첩이면 2초 뒤 폭발) · Q 불씨 대상 기절 · W 불기둥(불씨 대상 1.25배) · E 번짐(불씨면 범위 2배) · R 튕기는 불덩이(5번, 불씨 대상 우선 · 둔화)
  const blazed = (q, a) => K.mark(q, 'ablaze', a) > 0;
  const blaze = (g, a, q) => {
    if (q.dead) return;
    const t = NOW(g), k = K.st(q), imm = (k.brBoom || 0) > t;
    const n = K.addMark(g, a, q, 'ablaze', 1, imm ? 1 : 3, 4);
    Sim3.dot(g, a, q, { m: MH(q) * .005 * n }, 4, 'brandP', 'skill:P');   // 중첩마다 4초에 최대 체력 2%
    if (n >= 3 && !imm) {
      k.brBoom = t + 6; K.takeMark(q, 'ablaze', a);
      K.later(g, t + 2, () => { if (a.dead) return; const A = K.stat(a); [q, ...near(g, a, q.pos, 600 / 150 + .8).filter(x => x !== q)].forEach(x => { if (x.dead) return; K.hurt(g, a, x, { m: Math.min(MH(x) * (L(a, .08, .12) + .02 * A.ap / 100), 99999) }, null, 'skill:P'); if (x !== q) blaze(g, a, x); }); });
    }
  };
  const BL = { call(g, c, q) { blaze(g, c.a, q); } };
  K.def('Brand', {
    Q: { shape: 'line', r: 1050, w: 120, spd: 1600, stop: 1,
      fx: [{ dmg: 'Q' }, { cc: 'stun', dur: 1.5, if: (g, c, q) => blazed(q, c.a) }, BL],
      bonus(g, a, tg) { return blazed(tg, a) ? .25 : -.05; } },
    W: { shape: 'circle', r: 900, rad: 260, land: .627,
      fx: [{ dmg: 'W', xf: (g, c, q) => (blazed(q, c.a) ? 1.25 : 1) }, BL] },
    E: { shape: 'target', r: 675, hit: 'sure',
      fx: [{ dmg: 'E' }, { call(g, c, q) { const R = (blazed(q, c.a) ? 600 : 300) / 150 + .8; near(g, c.a, q.pos, R).filter(x => x !== q).forEach(x => { K.hurt(g, c.a, x, K.amt(c.a, 'E', x), c.f, 'skill:E'); blaze(g, c.a, x); }); } }, BL] },
    // R 화염폭풍: 대상 → 근처 적(불씨 챔피언 우선) → 없으면 브랜드를 거쳐 되돌아온다. 5번 맞히고 한 번에 데이터 값(3번 합)의 1/3
    R: { shape: 'target', r: 750, hit: 'sure', fx: [],
      after: [{ call(g, c) {
        const a = c.a, R = 600 / 150 + .8; let cur = c.tg;
        for (let i = 0; i < 5 && cur; i++) {
          if (cur !== a && !cur.dead) { const was = blazed(cur, a); K.hurt(g, a, cur, K.scale(K.amt(a, 'R', cur), 1 / 3), c.f, 'skill:R'); if (was && !cur.dead) K.add(g, cur, 'ms', -RK(a, 'R', [.3, .45, .6]), .25, a, { id: 'brandR' }); blaze(g, a, cur); }
          const from = cur, pool = near(g, a, from.pos, R).filter(x => x !== from).sort((x, y) => (blazed(y, a) - blazed(x, a)) || (Sim.dist(x.pos, from.pos) - Sim.dist(y.pos, from.pos)));
          cur = pool[0] || (from !== a && Sim.dist(a.pos, from.pos) < R ? a : null);
          if (cur === a) { const back = near(g, a, a.pos, R)[0]; if (!back) break; }
        }
      } }],
      dmgEst(g, a, q) { const n = near(g, a, q.pos, 600 / 150 + .8).length; return Sim3.frac(a, q, K.amt(a, 'R', q)) / 3 * (n >= 3 ? 1.7 : n === 2 ? 2.5 : 3) + (n >= 2 ? .1 : 0); } },
  });

  // 브라움: 패시브 진탕 펀치(4중첩 기절 — 첫 중첩 뒤 아군 평타도 쌓는다) · Q 얼음 둔화 · W 아군에게 뛰어가 방어 · 마저 · E 방패(첫 공격 무효 · 피해 감소 · 투사체 막기) · R 빙하 균열(첫 대상 멀수록 오래 띄움 + 둔화 지대)
  const conc = (g, br, v) => {
    if (v.dead || br.side === v.side) return;
    const t = NOW(g), k = K.st(v); if ((k.brImm || 0) > t) return;
    const n = K.addMark(g, br, v, 'conc', 1, 4, 4);
    if (n >= 4) { K.takeMark(v, 'conc', br); k.brImm = t + 8; K.hurt(g, br, v, { m: L(br, 26, 196) }, null, 'skill:P'); K.add(g, v, 'stun', 1, L(br, 1.25, 1.75), br, { id: 'braumP' }); }
  };
  if (typeof Sim3 !== 'undefined') {
    // 아군 평타도 중첩을 쌓는다 (브라움이 첫 중첩을 건 대상에게만)
    Sim3.hook('hit', (g, a, v) => { if (!a || a.c === 'Braum' || !v || !v.k3) return; const br = g.pl.find(p => p.c === 'Braum' && p.side === a.side && !p.dead); if (br && K.S.Braum && K.mark(v, 'conc', br) > 0) conc(g, br, v); });
    // E 방패: 뒤에 있는 아군을 노린 원거리 공격(평타 · 투사체)을 몸으로 막는다 — 근사: 원거리 출처의 피해 45% 확률로 막음
    Sim3.hook('take', (g, a, v, ctx) => { if (!a || !v || !v.k3 || v.c === 'Braum' || !(a.rng >= 4)) return; const t = NOW(g), b = K.live(v, t).find(x => x.type === 'braumE'); if (b && b.src && !b.src.dead && Sim.dist(b.src.pos, v.pos) < 3.5 && g.r() < .45) ctx.fr = 0; });
  }
  K.def('Braum', {
    P: { hit(g, a, v, ctx) { if ((K.st(v).brImm || 0) > NOW(g)) ctx.r.m += .2 * L(a, 26, 196); conc(g, a, v); },
      take(g, src, v, ctx) { const k = K.st(v); if (k.brE1 && k.brE1 > NOW(g) && src && src.side !== v.side) { k.brE1 = 0; ctx.fr = 0; } } },
    Q: { shape: 'line', r: 1000, w: 120, spd: 1700, stop: 1,
      fx: [{ dmg: 'Q' }, { slow: .5, dur: 2 }, { call(g, c, q) { conc(g, c.a, q); } }] },
    W: { shape: 'ally', r: 650, hit: 'sure', kind: 'ally', to: 'ally',
      self: [{ dash: 'ally', d: 650 / 150 }, { buff: 'armF', v: (g, c) => RK(c.a, 'W', [20, 25, 30, 35, 40]), dur: 3, to: 'ally', id: 'braumWa' }, { buff: 'mrF', v: (g, c) => RK(c.a, 'W', [20, 25, 30, 35, 40]), dur: 3, to: 'ally', id: 'braumWm' },
        { buff: 'armF', v: (g, c) => RK(c.a, 'W', [20, 25, 30, 35, 40]) * 1.5, dur: 3, id: 'braumWsa' }, { buff: 'mrF', v: (g, c) => RK(c.a, 'W', [20, 25, 30, 35, 40]) * 1.5, dur: 3, id: 'braumWsm' }],
      when(g, f, a, foes, us) { const al = us.filter(q => q !== a && !q.dead && D(q, a) < 650 / 150 + 1.5).map(q => ({ q, n: foes.filter(x => Sim.dist(x.pos, q.pos) < 3.5).length })).filter(x => x.n).sort((x, y) => (Sim.isCarry(y.q) - Sim.isCarry(x.q)) || x.q.hp - y.q.hp)[0]; return al ? { v: .25 + al.n * .08 + (Sim.isCarry(al.q) ? .1 : 0), tg: al.q, to: [...al.q.pos], ally: [al.q] } : null; } },
    E: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
      self: [{ buff: 'dr', v: (g, c) => RK(c.a, 'E', [.35, .4, .45, .5, .55]), dur: 3.5, id: 'braumE' }, { buff: 'braumE', v: 1, dur: 3.5, to: 'allies' }, { buff: 'ms', v: .1, dur: 3.5 },
        { call(g, c) { K.st(c.a).brE1 = NOW(g) + 3.5; } }],
      when(g, f, a, foes, us) { const r = foes.filter(q => q.rng >= 4 && D(q, a) < 9); return r.length && (Sim3.incoming(g, a, foes) > 0 || us.some(x => x !== a && Sim.isCarry(x) && D(x, a) < 3.5)) ? { v: .2 + r.length * .08, tg: a, to: [...a.pos] } : null; } },
    R: { shape: 'line', r: 1250, w: 230, spd: 1400,
      hits(a, to, tg, foes) { const dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], Lh = Math.hypot(dx, dy) || 1, end = [a.pos[0] + dx / Lh * 1250 / 150, a.pos[1] + dy / Lh * 1250 / 150]; return foes.filter(q => Sim3.seg(a.pos, end, q.pos) < 230 / 300 + .8 || D(q, a) < 2.8).sort((x, y) => D(x, a) - D(y, a)); },
      fx: [{ dmg: 'R' }, { cc: 'knockup', dur: .6, durF: (g, c, q) => { if (c.hits[0] !== q) return 1; const mx = RK(c.a, 'R', [1, 1.5, 2]); return (.6 + (mx - .6) * Math.min(1, D(q, c.a) / (1250 / 150))) / .6; } }],
      after: [{ zone: { rad: 350, dur: 4, every: 1, at: 'to', fx: [{ call(g, c, q) { K.add(g, q, 'ms', -RK(c.a, 'R', [.4, .5, .6]), 1, c.a, { id: 'braumR' }); } }] } }] },
  });

  // 브라이어: 패시브 출혈(최대 7중첩) · Q 머리박치기(기절 · 방어 · 마저 감소) · W 광란(돌진 → 공속 · 이속 · 주변 베기) → 다시 쓰면 한 입(잃은 체력 비례 + 회복) · E 비명(1초 충전: 피해 감소 · 회복 → 밀어내고 벽이면 기절) · R 필사의 추격(첫 챔피언에게 날아가 공포 · 혈광증)
  //  근사: 광란 중 '가장 가까운 적만 친다'는 강제 대상은 엔진 대상 고르기에 맡김 · R 사거리 10000 → 2900 (전역 저격처럼 쓰지 않게)
  const bri = (g, a, q) => {
    if (q.dead) return; const A = CStats.now(a); if (!A) return;
    const n = K.addMark(g, a, q, 'bri', 1, 7, 5), b = L(a, 10, 50) + .5 * A.bonusAD, s = L(a, 2.5, 12.5) + .125 * A.bonusAD;
    Sim3.dot(g, a, q, { p: (b + s * (n - 1)) / 5 }, 5, 'briarP', 'skill:P');
  };
  const BR = { call(g, c, q) { bri(g, c.a, q); } };
  const frenzy = (a, t) => K.is(a, 'briF', t);
  K.def('Briar', {
    dm: {
      W2: { t: 'p', b: [5, 20, 35, 50, 65], r: [[[5, 5, 5, 5, 5], 'ad'], [[9, 9, 9, 9, 9], 'tmiss', { bad: 2.5 }]] },
      E1: { t: 'm', b: [80, 115, 150, 185, 220], r: [[[100, 100, 100, 100, 100], 'bad'], [[100, 100, 100, 100, 100], 'ap']] },
      E2: { t: 'm', b: [140, 215, 290, 365, 440], r: [[[240, 240, 240, 240, 240], 'bad'], [[240, 240, 240, 240, 240], 'ap']] },
    },
    P: {
      hit(g, a, v, ctx) {
        bri(g, a, v);
        const t = NOW(g);
        if (frenzy(a, t)) near(g, a, v.pos, 1.6).forEach(q => { if (q !== v) K.hurt(g, a, q, K.amt(a, 'W', q), ctx.f, 'skill:W'); });
        if (K.is(a, 'briR', t)) Sim3.heal(g, a, Sim3.frac(a, v, ctx.r) * MH(v) * RK(a, 'R', [.1, .15, .2]));
      },
    },
    Q: { shape: 'target', r: 475, hit: 'sure', self: [{ dash: 'target', gap: .6 }],
      fx: [{ dmg: 'Q' }, { cc: 'stun', dur: .85 }, { debuff: 'arm', v: (g, c) => -RK(c.a, 'Q', [.1, .125, .15, .175, .2]), dur: 5, id: 'briQa' }, { debuff: 'mr', v: (g, c) => -RK(c.a, 'Q', [.1, .125, .15, .175, .2]), dur: 5, id: 'briQm' }, BR],
      after: [{ call(g, c) { reset(c.a); } }] },
    W: { win: 5, stages: [
      { shape: 'target', r: 500, hit: 'sure', kind: 'dash', fx: [],
        self: [{ dash: 'target', d: 500 / 150, gap: .8 }],
        after: [{ if: (g, c) => near(g, c.a, c.a.pos, 3).length > 0, call(g, c) {
          const a = c.a; K.add(g, a, 'briF', 1, 5, a); K.add(g, a, 'as', RK(a, 'W', [.55, .65, .75, .85, .95]), 5, a, { id: 'briWas' }); K.add(g, a, 'ms', RK(a, 'W', [.24, .33, .42, .51, .6]), 5, a, { id: 'briWms' }); reset(a);
        } }],
        bonus(g, a, tg) { return frenzy(a, NOW(g)) ? -1 : .3; } },
      // 한 입: 다음 평타 잃은 체력 비례 추가 피해 + 최대 체력 5% + 준 피해 24~40% 회복
      { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ next: { n: 1, add: 'W2', dur: 5, fx: [{ call(g, c, q) { const a = c.a; Sim3.heal(g, a, (.05 * MH(a) + RK(a, 'W', [.24, .28, .32, .36, .4]) * Sim3.frac(a, q, K.amt(a, 'W2', q, 'W')) * MH(q)) * (1 + .4 * (1 - a.hp))); } }] } }, { call(g, c) { reset(c.a); } }],
        when(g, f, a, foes) { const n = foes.filter(q => D(q, a) < 2.5); return n.length && frenzy(a, NOW(g)) ? { v: .3 + (1 - a.hp) * .3, tg: a, to: [...a.pos] } : null; } },
    ] },
    // E 소름 끼치는 비명: 1초 충전(피해 35% 감소 · 최대 체력 10~16% 회복) → 직선 피해 · 둔화 · 밀어냄, 벽에 박히면 추가 피해 · 띄움 · 기절
    E: { shape: 'line', r: 600, w: 380, ct: 1, hit: 'sure',
      self: [{ buff: 'dr', v: .35, dur: 1, id: 'briEdr' }, { heal: { b: 0, r: [[[10, 11.5, 13, 14.5, 16], 'hp']] } }],
      fx: [{ dmg: 'E1' }, { slow: .8, dur: .5 }, { move: 'away', d: 575 / 150, wall: [{ dmg: 'E2' }, { cc: 'knockup', dur: .5 }, { cc: 'stun', dur: 1.5 }] }, BR],
      bonus(g, a, tg) { return (wallBehind(g, a, tg, 575 / 150) ? .35 : -.05) + (a.hp < .4 ? .12 : 0); } },
    R: { shape: 'line', r: 2900, w: 320, spd: 2000, stop: 1, kind: 'init', ct: 1,
      self: [{ buff: 'unstop', v: 1, dur: 1.5 }, { call(g, c) { K.clear(c.a, x => K.CCT[x.type] && x.src && x.src.side !== c.a.side); } }],
      fx: [{ call(g, c, q) {
        const a = c.a; Sim3.moveToward(g, a, q.pos, Math.max(0, D(q, a) - .8));
        near(g, a, q.pos, 300 / 150 + .8).filter(x => x !== q).forEach(x => { K.hurt(g, a, x, K.amt(a, 'R', x), c.f, 'skill:R'); K.add(g, x, 'fear', 1, 1.5, a, { id: 'briRf' }); K.add(g, x, 'ms', -.35, 1.5, a, { id: 'briRs' }); bri(g, a, x); });
        const Ab = CStats.now(a), res = .2 * (Ab ? Ab.ad : 0);
        K.add(g, a, 'briR', 1, 8, a); K.add(g, a, 'briF', 1, 8, a); K.add(g, a, 'as', RK(a, 'W', [.55, .65, .75, .85, .95]), 8, a, { id: 'briWas' });
        K.add(g, a, 'ms', RK(a, 'W', [.24, .33, .42, .51, .6]) + RK(a, 'R', [.1, .2, .3]), 8, a, { id: 'briWms' }); K.add(g, a, 'armF', res, 8, a, { id: 'briRa' }); K.add(g, a, 'mrF', res, 8, a, { id: 'briRm' });
      } }, { dmg: 'R' }, BR],
      mark(g, a, hits) { return hits.length ? .15 : 0; },
      bonus(g, a, tg) { return (Sim.isCarry(tg) ? .1 : 0) + (tg.hp < .5 ? .1 : 0); } },
  });

  // 케이틀린: 패시브 헤드샷(6번째 평타, 덫 · 그물 맞은 대상은 바로) · Q 관통(첫 대상 뒤 60%) · W 덫(충전, 밟으면 속박 1.5초) · E 그물(둔화 + 뒤로 점프) · R 1초 조준 뒤 저격(치명타 확률 비례)
  //  근사: 덫은 1초 뒤 그 자리에 남아 있거나 묶여 있으면 밟고, 아니면 20% 확률 (실제는 길목 · 상태이상 위에 깐다) · 최대 덫 수 3~5 → 3
  const hsDmg = (a, A) => A.ad * ((a.lvl >= 13 ? 1.2 : a.lvl >= 7 ? .9 : .6) + 1.4875 * A.crit);
  K.def('Caitlyn', {
    P: {
      hit(g, a, v, ctx) {
        const k = K.st(a), A = ctx.A, tr = mk(v, 'hsT', a), nt = mk(v, 'hsN', a), t = NOW(g);
        if (tr && tr.until > t) { K.takeMark(v, 'hsT', a); ctx.r.p += hsDmg(a, A) + RK(a, 'W', [35, 80, 125, 170, 215]) + .3 * A.bonusAD; ctx.hs = 1; return; }
        if (nt && nt.until > t) { K.takeMark(v, 'hsN', a); ctx.r.p += hsDmg(a, A); ctx.hs = 1; return; }
        k.hsN = (k.hsN || 0) + 1;
        if (k.hsN >= 6) { k.hsN = 0; ctx.r.p += hsDmg(a, A); ctx.hs = 1; }
      },
    },
    Q: { shape: 'line', r: 1250, w: 120, spd: 2200, stop: 0, ct: .625,
      hits(a, to, tg, foes) { return Skills.hits(a, { kind: 'atk' }, { s: 'line', r: 1250, w: 180 }, to, tg, foes, Sim3.seg).sort((x, y) => D(x, a) - D(y, a)); },
      fx: [{ dmg: 'Q', first: .6 }] },
    W: { shape: 'circle', r: 800, rad: 75, hit: 'sure', ammo: { n: 3, re: [30, 25.5, 21, 16.5, 12] }, gapA: .5,
      fx: [{ delay: 1, call(g, c, q) { const t = NOW(g); if (Sim.dist(q.pos, c.to) < 1 || (q.cc || 0) > t || g.r() < .2) { K.add(g, q, 'root', 1, 1.5, c.a, { id: 'caitW' }); K.addMark(g, c.a, q, 'hsT', 1, 1, 3); } } }],
      when(g, f, a, foes) { const t = NOW(g), R = 800 / 150 + 1; const cc = foes.filter(q => D(q, a) < R && ((q.cc || 0) > t + .75 || K.is(q, 'root', t))).sort((x, y) => (y.cc || 0) - (x.cc || 0))[0]; if (cc) return { v: .45, tg: cc, to: [...cc.pos], hits: [cc] }; const n = foes.filter(q => D(q, a) < 4.5).sort((x, y) => D(x, a) - D(y, a))[0]; return n ? { v: .06, tg: n, to: [...n.pos], hits: [n] } : null; } },
    E: { shape: 'line', r: 750, w: 140, spd: 1600, stop: 1, kind: 'atk', use: ['escape', 'kite'],
      self: [{ dash: 'away', d: 390 / 150 }],
      fx: [{ dmg: 'E' }, { slow: .5, dur: 1 }, { call(g, c, q) { K.addMark(g, c.a, q, 'hsN', 1, 1, 1.8); } }] },
    // R 비장의 한 발: 1초 채널 → 대상에게 (끊기면 안 나감). 싸움 밖 저격(엔진 globalUlts)은 채널 없이 바로
    R: { shape: 'target', r: 3500, hit: 'sure', chan: 1, tick: [], use: ['finish'],
      fx: [{ if: (g, c) => !c.f || c.far, ifEst: false, dmg: 'R', xf: (g, c) => 1 + .5 * K.stat(c.a).crit }],
      end: [{ call(g, c) { const q = c.tg; if (q && !q.dead && !(c.f && !c.f.mem.has(q))) K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'R', q), 1 + .5 * K.stat(c.a).crit), c.f, 'skill:R'); } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * (1 + .5 * K.stat(a).crit); } },
  });

  // 카밀: 패시브 적응형 방어(주기적 보호막) · Q 정밀 프로토콜(다시 쓰면 1.5초 뒤 강화: 피해 2배 · 일부 고정 피해) · W 전술적 휩쓸기(바깥쪽 최대 체력 비례 + 회복 · 둔화) · E 갈고리(벽이 있어야, 챔피언에 박으면 기절 · 공속) · R 마법공학 최후통첩(대상 못 빠져나감, 평타 현재 체력 비례)
  //  근사: W 1.1초 휘두르기 → 시전 시간 후 바로 판정 · E 벽 각도 → 12방향 5칸 안에 벽 · R 구역 이탈 막기는 1초마다 되돌리기 + 돌진 불가
  K.def('Camille', {
    dm: {
      W2: { t: 'p', b: 0, r: [[[6, 6.5, 7, 7.5, 8], 'tmax', { bad: 2.5 }]] },
      E: { t: 'p', b: [60, 90, 120, 150, 180], r: [[[75, 75, 75, 75, 75], 'bad']] },
    },
    P: {
      hit(g, a, v, ctx) {
        const k = K.st(a), t = NOW(g);
        if (t >= (k.pAt || 0)) { k.pAt = t + (a.lvl >= 13 ? 10 : a.lvl >= 7 ? 14 : 18); Sim3.addShield(g, a, .2, 2); }
        if (ctx.emp === 'Q' && (k.q2 || 0) > t) { k.q2 = 0; const d = K.amt(a, 'Q', v); ctx.r.p += 2 * ((d && d.p) || 0); const tr = ctx.r.p * L(a, .4, 1); ctx.r.p -= tr; ctx.r.t += tr; }
        const z = k.camZ; if (z && z.tg === v && z.until > t) { const d = K.amt(a, 'R', v); if (d) ctx.r.m += d.m || 0; }
      },
      tick(g, a) { const z = K.st(a).camZ, t = NOW(g); if (!z || z.until <= t || z.tg.dead) return; if (Sim.dist(z.tg.pos, z.at) > 425 / 150) Sim3.move(g, z.tg, [z.at[0] + (z.tg.pos[0] - z.at[0]) * .5, z.at[1] + (z.tg.pos[1] - z.at[1]) * .5]); },
    },
    Q: { win: 3.75, stages: [
      { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .3, fx: [],
        self: [{ next: { n: 1, add: 'Q', dur: 4 } }, { buff: 'ms', v: (g, c) => RK(c.a, 'Q', [.25, .3, .35, .4, .45]), dur: 1 }, { call(g, c) { reset(c.a); } }] },
      { shape: 'self', kind: 'self', hit: 'sure', gap: 1.5, fx: [],
        self: [{ call(g, c) { K.st(c.a).q2 = NOW(g) + 4; } }, { next: { n: 1, dur: 4 } }, { buff: 'ms', v: (g, c) => RK(c.a, 'Q', [.25, .3, .35, .4, .45]), dur: 1 }, { call(g, c) { reset(c.a); } }],
        when(g, f, a, foes) { return foes.some(q => D(q, a) < a.rng + 1.5) ? { v: .35, tg: a, to: [...a.pos] } : null; } },
    ] },
    W: { shape: 'cone', r: 610, ang: 70, hit: 'sure', ct: 1.1,
      fx: [{ dmg: 'W' }, { if: (g, c, q) => D(q, c.a) > 610 / 300, call(g, c, q) { const d = K.amt(c.a, 'W2', q, 'W'), fr = Sim3.frac(c.a, q, d); K.hurt(g, c.a, q, d, c.f, 'skill:W'); Sim3.heal(g, c.a, fr * MH(q)); K.add(g, q, 'ms', -.5, 2, c.a, { id: 'camW' }); } }],
      bonus(g, a, tg) { return D(tg, a) > 610 / 300 ? .1 : -.05; } },
    E: { shape: 'target', r: 1100, hit: 'sure', kind: 'dash',
      need: a => wallNear(a.pos, 5),
      self: [{ dash: 'target', d: 1100 / 150, gap: .6 }],
      fx: [{ dmg: 'E' }, { cc: 'stun', dur: .75 }, { move: 'away', d: .6 }],
      after: [{ buff: 'as', v: (g, c) => RK(c.a, 'E', [.4, .45, .5, .55, .6]), dur: 5, id: 'camEas' }],
      bonus(g, a, tg) { return Sim.isCarry(tg) ? .1 : 0; } },
    R: { shape: 'target', r: 475, hit: 'sure', kind: 'init',
      self: [{ buff: 'untarget', v: 1, dur: .5 }, { dash: 'target', gap: .6 }],
      fx: [{ call(g, c, q) {
        const a = c.a, dur = RK(a, 'R', [2.5, 3.25, 4]);
        K.st(a).camZ = { tg: q, at: [...a.pos], until: NOW(g) + dur };
        K.add(g, q, 'ground', 1, dur, a, { id: 'camR' });
        near(g, a, a.pos, 425 / 150 + .8).filter(x => x !== q).forEach(x => K.push(g, a, x, { dir: 'away', d: 2.5 }, c));
      } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * 4; },
      bonus(g, a, tg) { return (Sim.isCarry(tg) ? .15 : 0) + (tg.hp < .6 ? .05 : 0); } },
  });

  // 카시오페아: 패시브 이동 속도(신발 대신) · Q 독 폭발(0.4초 뒤 · 3초 중독) · W 독기 구름(지면 고정 · 둔화) · E 쌍독니(중독 대상 추가 피해 + 회복) · R 석화의 응시(바라보는 적 기절, 아니면 둔화)
  //  근사: R '나를 바라보는 적' → 60% 확률 · E 회복 = 중독 추가 피해의 13%
  const psn = (q, a) => K.mark(q, 'psn', a) > 0;
  K.def('Cassiopeia', {
    P: { tick(g, a) { K.add(g, a, 'ms', L(a, 4, 72) / 335, 2, a, { id: 'cassP' }); } },
    Q: { shape: 'circle', r: 850, rad: 200, land: .4,
      fx: [{ dot: 'Q', dur: 3 }, { mark: 'psn', n: 1, max: 1, dur: 3 }],
      after: [{ if: (g, c) => c.hits.length > 0, buff: 'ms', v: (g, c) => RK(c.a, 'Q', [.3, .35, .4, .45, .5]) * .5, dur: 3, id: 'cassQms' }] },
    W: { shape: 'circle', r: 700, rad: 300, fx: [],
      after: [{ zone: { rad: 350, dur: 5, every: 1, at: 'to', fx: [{ dmg: 'W', x: .2 }, { debuff: 'ground', dur: 1.1, id: 'cassWg' }, { call(g, c, q) { K.add(g, q, 'ms', -RK(c.a, 'W', [.4, .5, .6, .7, .8]) * .6, 1.1, c.a, { id: 'cassWs' }); } }, { mark: 'psn', n: 1, max: 1, dur: 1.2 }] } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'W', q)) * .5; } },
    E: { shape: 'target', r: 700, hit: 'sure',
      fx: [{ call(g, c, q) {
        const a = c.a, A = K.stat(a); K.hurt(g, a, q, { m: L(a, 52, 120) + .1 * A.ap }, c.f, 'skill:E');
        if (psn(q, a) && !q.dead) { const d = K.amt(a, 'E', q); K.hurt(g, a, q, d, c.f, 'skill:E'); Sim3.heal(g, a, Sim3.frac(a, q, d) * MH(q) * .13); }
      } }],
      dmgEst(g, a, q) { const A = K.stat(a); return Sim3.frac(a, q, { m: L(a, 52, 120) + .1 * A.ap }) + (psn(q, a) ? Sim3.frac(a, q, K.amt(a, 'E', q)) : 0); },
      bonus(g, a, tg) { return psn(tg, a) ? .08 : -.02; } },
    R: { shape: 'cone', r: 825, ang: 80,
      fx: [{ dmg: 'R' }, { call(g, c, q) { if (g.r() < .6) K.add(g, q, 'stun', 1, 2, c.a, { id: 'cassR' }); else K.add(g, q, 'ms', -.4, 2, c.a, { id: 'cassRs' }); } }],
      mark(g, a, hits) { return hits.length * .2; },
      bonus(g, a, tg) { return (tg.kind === 'dive' || Sim.isCarry(tg)) ? .1 : 0; } },
  });

  // 초가스: 패시브 처치 시 회복 · Q 파열(0.627초 뒤 띄움 · 둔화) · W 흉포한 울부짖음(침묵) · E 송곳 가시(다음 3타) · R 포식(고정 피해, 처치하면 영구 중첩: 체력 · 크기)
  //  근사: 미니언 · 몬스터 포식 중첩(최대 6)은 6레벨 뒤 90초마다 1개 · 추가 체력은 같은 몫의 받는 피해 감소로
  const feastHp = a => (stkT(a, 'feast') + stkT(a, 'feastM')) * RK(a, 'R', [80, 120, 160]);
  K.def('Chogath', {
    dm: { R: { t: 't', b: [300, 475, 650], r: [[[50, 50, 50], 'ap'], [[10, 10, 10], 'bhp']] } },
    P: {
      kill(g, a, v, me) { if (me) Sim3.heal(g, a, L(a, 18, 52)); },
      tick(g, a) {
        const k = K.st(a), t = NOW(g);
        if (a.lvl >= 6 && stkT(a, 'feastM') < 6 && t - (k.fmAt ?? (k.fmAt = t)) >= 90) { k.fmAt = t; K.addStk(g, a, 'feastM', 1, 6); }
        const B = feastHp(a); if (B > 0) K.add(g, a, 'dr', B / (MH(a) + B), 2, a, { id: 'choFeast' });
      },
    },
    Q: { shape: 'circle', r: 950, rad: 250, land: .627,
      fx: [{ dmg: 'Q' }, { cc: 'knockup', dur: 1 }, { slow: .6, dur: 1.5, delay: 1 }] },
    W: { shape: 'cone', r: 650, ang: 60, hit: 'sure',
      fx: [{ dmg: 'W' }, { cc: 'silence', dur: 1.6, durF: (g, c) => RK(c.a, 'W', [1.6, 1.7, 1.8, 1.9, 2]) / 1.6 }] },
    E: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .35,
      self: [{ next: { n: 3, dur: 6, fx: [{ dmg: 'E', x: 1 / 3 }, { call(g, c, q) { const n = stkT(c.a, 'feast') + stkT(c.a, 'feastM'); if (n) K.hurt(g, c.a, q, { m: MH(q) * .005 * n }, c.f, 'skill:E'); } }, { slow: .4, dur: 1.5 }] } }, { call(g, c) { reset(c.a); } }] },
    R: { shape: 'target', r: 250, hit: 'sure', use: ['finish'],
      fx: [{ dmg: 'R' }, { always: 1, call(g, c, q) { if (q.dead) K.addStk(g, c.a, 'feast', 1); } }] },
  });

  // 코르키: 패시브 평타 추가 고정 피해 · Q 인광탄 · W 발키리(돌진 + 불타는 길) · E 개틀링(4초 둘레 피해 + 방어 · 마저 감소) · R 미사일 폭격(충전 4, 3번째는 대형 2배 · 평타로 충전 빨라짐)
  //  근사: E 부채꼴 → 둘레 450 · W 불길 3개 → 도착 지점 하나 · 소포(4분마다 W 강화)는 빠짐
  K.def('Corki', {
    P: {
      hit(g, a, v, ctx) {
        ctx.r.t += .2 * ctx.A.ad * (ctx.crit ? 1 + ctx.A.critX : 1);
        const am = K.st(a).ammo.R, t = NOW(g); if (am && am.next > t) am.next = Math.max(t, am.next - (2 + 2 * Math.min(1, ctx.A.crit)));
      },
    },
    Q: { shape: 'circle', r: 825, rad: 275, spd: 1100, fx: [{ dmg: 'Q' }] },
    W: { shape: 'point', r: 600, rad: 200, kind: 'dash', use: ['escape', 'always'], hit: 'sure',
      hits(a, to, tg, foes) { return Sim.dist(tg.pos, a.pos) < 600 / 150 + 1.5 ? foes.filter(q => Sim.dist(q.pos, tg.pos) < 1.8) : []; },
      self: [{ dash: 'point', d: 4 }], fx: [],
      after: [{ zone: { rad: 300, dur: 2.5, every: 1, at: 'to', fx: [{ dmg: 'W', x: 1 / 3 }] } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'W', q)) * .45; },
      bonus(g, a, tg) { return tg.hp < .3 ? .15 : -.08; } },
    E: { shape: 'self', rad: 450, kind: 'self', hit: 'sure', use: ['buff'], v: .4, fx: [],
      self: [{ zone: { rad: 450, dur: 4, every: 1, at: 'self', follow: 1, fx: [{ dmg: 'E', x: .25 }, { debuff: 'armF', v: (g, c) => -RK(c.a, 'E', [8, 11, 14, 17, 20]), dur: 2, id: 'corkiEa' }, { debuff: 'mrF', v: (g, c) => -RK(c.a, 'E', [8, 11, 14, 17, 20]), dur: 2, id: 'corkiEm' }] } }] },
    R: { shape: 'line', r: 1300, w: 80, spd: 2000, stop: 1, ammo: { n: 4, re: [12, 11, 10] }, gapA: 1, need0: .03,
      fx: [{ dmg: 'R', xf: (g, c) => (c.big ? 2 : 1) }, { call(g, c, q) { const R = (c.big ? 300 : 150) / 150 + .6; near(g, c.a, q.pos, R).filter(x => x !== q).forEach(x => K.hurt(g, c.a, x, K.scale(K.amt(c.a, 'R', x), c.big ? 2 : 1), c.f, 'skill:R')); } }],
      self: [{ call(g, c) { const k = K.st(c.a); k.rN = (k.rN || 0) + 1; c.big = k.rN % 3 === 0; } }] },
  });

  // 다이애나: 패시브 공속(스킬 뒤 3배) · 3타마다 범위 베기 / Q 초승달(달빛 표식) · W 보호막 + 구슬 · E 달빛 대상에게 돌진하면 재사용 대기 0.25초 · R 끌어당긴 뒤 1초 뒤 폭발(챔피언 많을수록 강함)
  K.def('Diana', {
    dm: { R2: { t: 'm', b: [35, 60, 85], r: [[[15, 15, 15], 'ap']] } },
    P: {
      cast(g, a) { K.st(a).dCast = NOW(g); },
      as(a, A, v) { const t = NOW(), b = L(a, .15, .35) * (t - (K.st(a).dCast ?? -99) < 5 ? 3 : 1); return Math.min(2.5, v * (1 + b)); },
      hit(g, a, v, ctx) { const k = K.st(a); k.mb = (k.mb || 0) + 1; if (k.mb >= 3) { k.mb = 0; const m = L(a, 20, 220) + .5 * ctx.A.ap; ctx.r.m += m; near(g, a, v.pos, 1.8).forEach(q => { if (q !== v) K.hurt(g, a, q, { m }, ctx.f, 'skill:P'); }); } },
    },
    Q: { shape: 'circle', r: 900, rad: 200, spd: 1900, fx: [{ dmg: 'Q' }, { mark: 'moon', n: 1, max: 1, dur: 3 }] },
    W: { shape: 'self', rad: 300, hit: 'sure',
      self: [{ shield: { b: [45, 60, 75, 90, 105], r: [[[30, 30, 30, 30, 30], 'ap'], [[9, 9, 9, 9, 9], 'bhp']] }, dur: 5 }],
      fx: [{ dmg: 'W' }],
      after: [{ if: (g, c) => c.hits.length > 0, shield: { b: [45, 60, 75, 90, 105], r: [[[30, 30, 30, 30, 30], 'ap'], [[9, 9, 9, 9, 9], 'bhp']] }, dur: 5 }] },
    E: { shape: 'target', r: 825, hit: 'sure', kind: 'dash',
      self: [{ call(g, c) { c.moonT = c.tg && K.mark(c.tg, 'moon', c.a) > 0; } }, { dash: 'target', d: 825 / 150, gap: .4 }],
      fx: [{ dmg: 'E' }],
      after: [{ call(g, c) { foesOf(g, c.a).forEach(q => K.takeMark(q, 'moon', c.a)); if (c.moonT) c.a.cd2.E = NOW(g) + .25; } }],
      bonus(g, a, tg) { return K.mark(tg, 'moon', a) ? .2 : -.05; } },
    R: { shape: 'self', rad: 475, hit: 'sure',
      fx: [{ cc: 'pull', dur: .25, d: 2.5 }, { call(g, c, q) { K.add(g, q, 'ms', -RK(c.a, 'R', [.4, .5, .6]), 2, c.a, { id: 'dianaR' }); } }],
      after: [{ delay: 1, if: (g, c) => c.hits.length > 0, call(g, c) { const n = c.hits.length; near(g, c.a, c.a.pos, 475 / 150 + .8).forEach(q => { K.hurt(g, c.a, q, K.amt(c.a, 'R', q), c.f, 'skill:R'); if (n > 1) K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'R2', q), n - 1), c.f, 'skill:R'); }); } }],
      dmgEst(g, a, q) { const n = near(g, a, a.pos, 475 / 150 + .8).length; return Sim3.frac(a, q, K.amt(a, 'R', q)) + (n > 1 ? Sim3.frac(a, q, K.amt(a, 'R2', q)) * (n - 1) : 0); },
      bonus(g, a, tg, hits) { return (hits.length - 1) * .1; } },
  });

  // 문도 박사: 패시브 주기적으로 첫 상태이상 무시 · 체력 재생 / Q 뼈톱(현재 체력 비례, 최소 피해, 체력 소모 돌려받음) · W 심장 충격기(3초 주변 피해 · 받은 피해 저장 → 터뜨려 회복) · E 둔기 외상(패시브 공격력 · 다음 평타) · R 최대 투여량(잃은 체력 회복 · 이속 · 재생)
  //  근사: W는 3초 끝에 자동으로 터뜨린다 · 패시브 통을 주우면 쿨 15초 감소 → 절반만 줍는다고 7.5초
  K.def('DrMundo', {
    dm: {
      E1: { t: 'p', b: [5, 15, 25, 35, 45], r: [[[7, 7, 7, 7, 7], 'bhp']] },
      W2: { t: 'm', b: [20, 35, 50, 65, 80], r: [[[7, 7, 7, 7, 7], 'bhp']] },
    },
    P: {
      init(g, a) { K.st(a).mpOn = 0; K.st(a).mpAt = 0; },
      tick(g, a) {
        const k = K.st(a), t = NOW(g), on = K.is(a, 'sshield', t);
        if (k.mpOn && !on) { k.mpOn = 0; k.mpAt = t + L(a, 60, 49.4) - 7.5; a.hp = Math.max(.02, a.hp * .96); }
        if (!on && t >= (k.mpAt || 0)) { K.add(g, a, 'sshield', 1, 9999, a, { id: 'mundoP' }); k.mpOn = 1; }
        Sim3.heal(g, a, MH(a) * L(a, .004, .023) / 5);
        K.add(g, a, 'adF', MH(a) * RK(a, 'E', [.02, .022, .024, .026, .028]), 2, a, { id: 'mundoE' });
      },
      take(g, src, v, ctx) { const k = K.st(v), t = NOW(g); if (k.wOn && k.wOn > t) k.grey = (k.grey || 0) + ctx.fr * (t - k.wT0 < .75 ? L(v, .8, .95) : .25); },
    },
    Q: { shape: 'line', r: 1050, w: 120, spd: 2000, stop: 1,
      fx: [{ call(g, c, q) { const a = c.a, d = K.amt(a, 'Q', q); K.hurt(g, a, q, { m: Math.max((d && d.m) || 0, RK(a, 'Q', [80, 130, 180, 230, 280])) }, c.f, 'skill:Q'); const co = Sim3.costOf(a, 'Q'); if (co) Sim3.heal(g, a, co.r === 'HEALTH' ? co.v : co.r === 'CURRENT_HEALTH' ? a.hp * MH(a) * co.v / 100 : 0); } }, { slow: .4, dur: 2 }],
      dmgEst(g, a, q) { const d = K.amt(a, 'Q', q); return Sim3.frac(a, q, { m: Math.max((d && d.m) || 0, RK(a, 'Q', [80, 130, 180, 230, 280])) }); } },
    W: { shape: 'self', rad: 325, kind: 'self', hit: 'sure', fx: [],
      self: [{ call(g, c) { const k = K.st(c.a); k.wOn = NOW(g) + 3; k.wT0 = NOW(g); k.grey = 0; } },
        { zone: { rad: 325, dur: 3, every: 1, at: 'self', follow: 1, fx: [{ dmg: 'W', x: 1 / 3 }] } },
        { delay: 3, call(g, c) { const a = c.a, k = K.st(a); if (a.dead) return; const h = near(g, a, a.pos, 325 / 150 + .8); h.forEach(q => K.hurt(g, a, q, K.amt(a, 'W2', q, 'W'), null, 'skill:W')); Sim3.heal(g, a, (k.grey || 0) * MH(a) * (h.length ? 1 : .5)); k.grey = 0; k.wOn = 0; } }],
      when(g, f, a, foes) { const n = foes.filter(q => D(q, a) < 325 / 150 + .8).length; return n ? { v: .3 + n * .05, tg: a, to: [...a.pos] } : null; } },
    E: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .35,
      self: [{ next: { n: 1, dur: 4, fx: [{ call(g, c, q) { K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'E1', q, 'E'), 1 + .4 * (1 - c.a.hp)), c.f, 'skill:E'); } }] } }, { call(g, c) { reset(c.a); } }] },
    R: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
      self: [{ call(g, c) {
        const a = c.a, n = foes => near(g, a, a.pos, 1200 / 150).length, r3 = Sim3.rank(a, 'R') >= 3 ? .05 * n() : 0, tot = MH(a), mis = (1 - a.hp) * tot;
        Sim3.heal(g, a, mis * (RK(a, 'R', [.15, .2, .25]) + r3));
        const per = tot * (RK(a, 'R', [.1, .2, .3]) + r3) / 10, t0 = NOW(g);
        for (let i = 1; i <= 10; i++) K.later(g, t0 + i, () => { if (!a.dead) Sim3.heal(g, a, per); });
      } }, { buff: 'ms', v: (g, c) => RK(c.a, 'R', [.15, .25, .35]), dur: 10 }],
      when(g, f, a, foes) { const inc = Sim3.incoming(g, a, foes), n = foes.filter(q => D(q, a) < 6).length; return n && (a.hp < .4 || (a.hp < .6 && inc > .15)) ? { v: .5, tg: a, to: [...a.pos] } : null; } },
  });

  // 드레이븐: 패시브 숭배 중첩(도끼 받기 · 막타) → R 처형 문턱 · Q 회전 도끼(다음 평타 강화, 받으면 다시 · 최대 2개, W 초기화) · W 피의 질주 · E 비켜라(밀치기 · 둔화) · R 죽음의 소용돌이(두 번 지나감 · 숭배만큼 처형)
  //  근사: 도끼 받기 = 확률(기본 70% + 기계적 숙련) · R 되돌아오는 두 번째 판정 60% · R 맞힌 적 수 감쇠(하나마다 -8%, 최저 40%)
  const axes = a => K.st(a).next.filter(x => x.key === 'Q' && x.n > 0 && x.until > NOW()).length;
  const giveAxe = (g, a) => { if (axes(a) >= 2) return; K.st(a).next.push({ n: 1, add: 'Q', until: NOW(g) + 5.8, key: 'Q', fx: [CATCH] }); };
  const CATCH = { call(g, c) { const a = c.a, t = NOW(g); K.later(g, t + 2, () => { if (a.dead || !inFight(g, a)) return; if (g.r() < .7 + Sim3.A(a, 'mechanics') * .15) { giveAxe(g, a); a.cd2.W = Math.min(a.cd2.W || 0, NOW(g)); K.addStk(g, a, 'ador', 1); } }); } };
  K.def('Draven', {
    P: {
      init(g, a) { K.st(a).cs0 = a.cs || 0; },
      tick(g, a) { const k = K.st(a), d = (a.cs || 0) - (k.cs0 || 0); if (d > 0) { K.addStk(g, a, 'ador', d); k.cs0 = a.cs; } },
      kill(g, a, v, me) { if (me) K.st(a).stk.ador = { n: 0 }; },
      death(g, a) { const s = K.st(a).stk.ador; if (s) s.n = Math.floor(s.n / 2); },
    },
    Q: { shape: 'self', kind: 'self', hit: 'sure', fx: [], self: [{ call(g, c) { giveAxe(g, c.a); } }],
      when(g, f, a, foes) { return axes(a) < 2 && foes.some(q => D(q, a) < a.rng + 2) ? { v: .35, tg: a, to: [...a.pos] } : null; } },
    W: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .3, fx: [],
      self: [{ buff: 'as', v: (g, c) => RK(c.a, 'W', [.2, .25, .3, .35, .4]), dur: 3 }, { buff: 'ms', v: (g, c) => RK(c.a, 'W', [.5, .55, .6, .65, .7]) * .5, dur: 1.5 }] },
    E: { shape: 'line', r: 1100, w: 260, spd: 1400,
      fx: [{ dmg: 'E' }, { move: 'away', d: .8 }, { call(g, c, q) { K.add(g, q, 'ms', -RK(c.a, 'E', [.2, .25, .3, .35, .4]), 2, c.a, { id: 'dravenE' }); } }],
      bonus(g, a, tg) { return tg.kind === 'dive' && D(tg, a) < 3 ? .12 : 0; } },
    R: { shape: 'global', w: 320, spd: 2000, ct: .5,
      fx: [{ dmg: 'R', x: .5, xf: (g, c, q) => Math.max(.4, 1 - .08 * Math.max(0, c.hits.indexOf(q))) },
        { execute: (g, c, q) => K.stk(c.a, 'ador') / MH(q) },
        { delay: 1.5, if: (g, c, q) => !q.dead && g.r() < .6, call(g, c, q) { K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'R', q), .5), null, 'skill:R'); if (!q.dead && q.hp * MH(q) <= K.stk(c.a, 'ador')) Sim3.deal(g, c.a, q, q.hp + .01, null, { tag: 'skill:R' }); } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .3 + K.stk(a, 'ador') / MH(q); } },
  });

  // 에코: 패시브 공명(3번 맞히면 추가 피해 + 이속) · Q 시간 톱니(나갔다 돌아오며 두 번) · W 평행 시간 교차(패시브: 체력 30% 아래 추가 피해 / 3.25초 뒤 구체, 에코가 들어가면 기절 + 보호막) · E 위상 돌진 · R 시공간 붕괴(4초 전 자리로 돌아가 회복 + 폭발)
  //  근사: W 구체에는 에코가 E로 닿을 거리(2.2칸 + 구체 반경)면 들어간다고 본다 · R 4초 전 기록은 1초 단위
  const res = (g, a, q) => {
    if (q.dead) return; const t = NOW(g), k = K.st(q); if ((k.ekImm || 0) > t) return;
    const n = K.addMark(g, a, q, 'ekP', 1, 3, 4);
    if (n >= 3) { K.takeMark(q, 'ekP', a); k.ekImm = t + 5; K.hurt(g, a, q, { m: L(a, 30, 140) + .9 * K.stat(a).ap }, null, 'skill:P'); K.add(g, a, 'ms', a.lvl >= 16 ? .8 : a.lvl >= 11 ? .7 : a.lvl >= 6 ? .6 : .5, a.lvl >= 11 ? 3 : a.lvl >= 6 ? 2.5 : 2, a, { id: 'ekkoP' }); }
  };
  const RS = { call(g, c, q) { res(g, c.a, q); } };
  const past4 = (a, t) => { const H = K.st(a).hist || []; return H.filter(x => x.t <= t - 3.5).slice(-1)[0] || H[0]; };
  K.def('Ekko', {
    dm: { Q1: { t: 'm', b: [80, 95, 110, 125, 140], r: [[[30, 30, 30, 30, 30], 'ap']] }, Q2: { t: 'm', b: [40, 65, 90, 115, 140], r: [[[60, 60, 60, 60, 60], 'ap']] } },
    P: {
      tick(g, a) { const k = K.st(a), t = NOW(g); (k.hist ||= []).push({ t, pos: [...a.pos], hp: a.hp }); k.hist = k.hist.filter(x => x.t >= t - 5); },
      hit(g, a, v, ctx) { if (v.hp < .3) ctx.r.m += Math.max(15, .03 * (1 + ctx.A.ap / 100) * (1 - v.hp) * MH(v)); res(g, a, v); },
    },
    Q: { shape: 'line', r: 1100, w: 120, spd: 1650,
      fx: [{ dmg: 'Q1', rk: 'Q' }, RS, { call(g, c, q) { K.add(g, q, 'ms', -RK(c.a, 'Q', [.4, .45, .5, .55, .6]), 1.75, c.a, { id: 'ekkoQ' }); } }],
      after: [{ delay: 2, call(g, c) { const a = c.a; if (a.dead) return; const end = c.to; foesOf(g, a).filter(q => Sim3.seg(a.pos, end, q.pos) < 1.2).forEach(q => { K.hurt(g, a, q, K.amt(a, 'Q2', q, 'Q'), null, 'skill:Q'); res(g, a, q); }); } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'Q2', q, 'Q')) * .6; } },
    W: { shape: 'circle', r: 1600, rad: 375, land: 3.25,
      fx: [{ slow: .4, dur: 1.5 }, { call(g, c, q) {
        const a = c.a; if (a.dead) return; const R = 375 / 150;
        if (Sim.dist(a.pos, c.to) > R + 325 / 150 + .8 || !K.canAct(a, NOW(g), 'dash')) return;
        if (Sim.dist(a.pos, c.to) > R) Sim3.moveToward(g, a, c.to, Sim.dist(a.pos, c.to) - R * .5);
        K.add(g, q, 'stun', 1, 2.25, a, { id: 'ekkoW' });
        if (!c.wsh) { c.wsh = 1; Sim3.addShield(g, a, K.healAmt(a, { b: [100, 120, 140, 160, 180], r: [[[150, 150, 150, 150, 150], 'ap']] }, a, 'W') / MH(a), 2); }
      } }],
      mark(g, a, hits) { return hits.length * .18; } },
    E: { shape: 'target', r: 750, hit: 'sure', kind: 'dash',
      self: [{ dash: 'target', d: 750 / 150, gap: .6 }], fx: [{ dmg: 'E' }, RS], after: [{ call(g, c) { reset(c.a); } }],
      bonus(g, a, tg) { return tg.hp < .4 ? .1 : 0; } },
    R: { shape: 'self', rad: 375, kind: 'self', hit: 'sure',
      self: [{ buff: 'untarget', v: 1, dur: .5 }, { buff: 'unstop', v: 1, dur: .5 },
        { call(g, c) { const a = c.a, p = past4(a, NOW(g)); if (!p) return; Sim3.move(g, a, p.pos); const lost = Math.max(0, p.hp - a.hp); Sim3.heal(g, a, K.healAmt(a, { b: [100, 150, 200], r: [[[60, 60, 60], 'ap']] }, a, 'R') * (1 + 3 * lost)); } }],
      fx: [{ dmg: 'R' }, RS],
      when(g, f, a, foes) {
        const p = past4(a, NOW(g)); if (!p) return null;
        const lost = Math.max(0, p.hp - a.hp), hits = foes.filter(q => Sim.dist(q.pos, p.pos) < 375 / 150 + .8);
        let v = hits.reduce((s, q) => s + Math.min(q.hp, Sim3.frac(a, q, K.amt(a, 'R', q))) * (Sim3.frac(a, q, K.amt(a, 'R', q)) >= q.hp ? 1.6 : 1), 0);
        if (a.hp < .3 && lost > .15) v += .4;
        return v >= .25 ? { v, tg: a, to: [...p.pos], hits } : null;
      } },
  });

  // 엘리스: 사람 ↔ 거미 (R, 1레벨부터). 사람 Q 신경독(현재 체력 비례) · W 폭발 거미 · E 고치(기절) / 거미 Q 독니(잃은 체력 비례 돌진) · W 공속 · E 하강(대상 지정 불가 → 대상 뒤로). 새끼 거미(사람 스킬이 맞힐 때 모았다가 거미 폼에서 소환)
  //  근사: 사람 / 거미 사거리 차이(550 ↔ 125)는 엔진 사거리 그대로 · 새끼 거미 피해 = 8~26 (+15% AP)
  const eRk = a => 1 + (a.lvl >= 6) + (a.lvl >= 11) + (a.lvl >= 16);
  const SPL = { name: 'spl', dur: 60, follow: true, rng: .8, fragile: .06,
    as: (a, A) => .7 * (1 + RK(a, 'W', [.05, .1, .15, .2, .25]) + (K.is(a, 'eliseW', NOW()) ? RK(a, 'W', [.6, .75, .9, 1.05, 1.2]) : 0)),
    dmg: (a, A) => ({ m: [8, 14, 20, 26][eRk(a) - 1] + .15 * A.ap }) };
  K.def('Elise', {
    forms: 1, alt: 'S', rLvl: 1, rFree: 1,
    dm: { Q2: { t: 'm', b: [50, 80, 110, 140, 170], r: [[[8, 8, 8, 8, 8], 'tmiss', { ap: 3 }]] } },
    P: {
      init(g, a) { K.st(a).spl = [2, 3, 4, 5][eRk(a) - 1]; },
      cast(g, a, sk, hits) { const k = K.st(a); if (!k.form && 'QWE'.includes(sk.key) && hits.length) k.spl = Math.min([2, 3, 4, 5][eRk(a) - 1], (k.spl || 0) + 1); },
      hit(g, a, v, ctx) { if (K.st(a).form !== 'S') return; const r = eRk(a), A = ctx.A, up = K.is(a, 'eliseE', NOW(g)) ? 1 + RK(a, 'E', [.4, .55, .7, .85, 1]) : 1; ctx.r.m += ([12, 22, 32, 42][r - 1] + .15 * A.ap) * up; Sim3.heal(g, a, ([6, 8, 10, 12][r - 1] + .08 * A.ap) * up); },
    },
    Q: { shape: 'target', r: 575, hit: 'sure', fx: [{ dmg: 'Q' }] },
    W: { shape: 'circle', r: 950, rad: 275, land: 1, fx: [{ dmg: 'W' }] },
    E: { shape: 'line', r: 1100, w: 110, spd: 1600, stop: 1, fx: [{ cc: 'stun', dur: 1.6, durF: (g, c) => RK(c.a, 'E', [1.6, 1.8, 2, 2.2, 2.4]) / 1.6 }],
      bonus(g, a, tg) { return Sim.isCarry(tg) ? .1 : 0; } },
    Q2: { shape: 'target', r: 475, hit: 'sure', free: 1, self: [{ dash: 'target', d: 475 / 150, gap: .5 }], fx: [{ dmg: 'Q2' }] },
    W2: { shape: 'self', kind: 'self', hit: 'sure', free: 1, cd: 6, use: ['buff'], v: .3, fx: [],
      self: [{ buff: 'as', v: (g, c) => RK(c.a, 'W', [.6, .75, .9, 1.05, 1.2]), dur: 3, id: 'eliseWas' }, { buff: 'eliseW', v: 1, dur: 3 }, { call(g, c) { reset(c.a); } }] },
    // 거미 E 하강: 0.6초 떠올라 대상 지정 불가 → 대상 뒤로 내려온다 (위험할 때는 빠지는 데)
    E2: { shape: 'target', r: 750, hit: 'sure', free: 1, cd: [22, 21, 20, 19, 18], kind: 'atk', use: ['escape', 'always'],
      self: [{ buff: 'untarget', v: 1, dur: .75 }, { dash: 'behind' }, { buff: 'eliseE', v: 1, dur: 5 }], fx: [],
      bonus(g, a, tg) { return (tg.hp < .35 ? .3 : 0) + (D(tg, a) > 2.5 ? .1 : -.2); } },
    R: { shape: 'self', kind: 'self', hit: 'sure', cd: 3, cdFix: 1, free: 1, form: '*', fx: [],
      self: [{ form: 'toggle' }, { call(g, c) {
        const a = c.a, k = K.st(a), t = NOW(g);
        if (k.form === 'S') { const n = k.spl || 0; if (n) K.summon(g, a, { ...SPL, n }, c); k.spl = 0; }
        else { const alive = k.units.filter(u => u.name === 'spl' && u.until > t && u.hp > 0); k.spl = alive.length; alive.forEach(u => { u.until = 0; }); }
      } }],
      when(g, f, a, foes) {
        const k = K.st(a), t = NOW(g), n = foes.filter(q => !q.dead).sort((x, y) => D(x, a) - D(y, a))[0]; if (!n) return null;
        const d = D(n, a), hum = ['Q', 'W', 'E'].map(x => (a.cd2[x] || 0) <= t);
        if (!k.form && d < 3.5 && (!hum[0] && !hum[2] || d < 1.8)) return { v: .3, tg: a, to: [...a.pos] };
        if (k.form === 'S' && ((d > 4.5 && (hum[0] || hum[2])) || ((a.cd2.Q2 || 0) > t + 1 && hum[0] && hum[2]))) return { v: .3, tg: a, to: [...a.pos] };
        return null;
      } },
  });

  // 이블린: 패시브 악마의 그늘(전투 밖 위장 · 체력 낮으면 회복) · Q 증오 가시(표식: 다음 3번 추가 피해, 3번 다시 쓰기) · W 유혹(2.5초 지나 터뜨리면 매혹 + 마저 감소) · E 채찍(그늘에서 나온 첫 E는 돌진 강화) · R 마지막 손길(대상 지정 불가 · 체력 30% 아래 2.4배 · 뒤로 순간이동)
  //  근사: 유혹은 2.5초 전에는 터뜨리지 않는다(실제 선수가 기다리는 것) · 강화 E = 싸움마다 첫 E
  const QMk = (q, a) => mk(q, 'evQ', a);
  // Q 다시 쓰기: 가장 가까운 적 쪽 직선 (관통)
  const spikes = (a, foes) => { const n = foes.slice().sort((x, y) => D(x, a) - D(y, a))[0]; if (!n || D(n, a) > 800 / 150 + 1) return []; const dx = n.pos[0] - a.pos[0], dy = n.pos[1] - a.pos[1], Lh = Math.hypot(dx, dy) || 1, end = [a.pos[0] + dx / Lh * 800 / 150, a.pos[1] + dy / Lh * 800 / 150]; return foes.filter(q => Sim3.seg(a.pos, end, q.pos) < 1.2).sort((x, y) => D(x, a) - D(y, a)); };
  const hook = { call(g, c, q) { evHit(g, c.a, q, c.f); } };
  const evHit = (g, a, q, f) => {
    const t = NOW(g), m = QMk(q, a);
    if (m && m.until > t && m.n > 0) { m.n--; K.hurt(g, a, q, K.amt(a, 'QM', q, 'Q'), f, 'skill:Q'); if (m.n <= 0) K.takeMark(q, 'evQ', a); }
    const w = q.k3 && q.k3.evW; if (w && w.a === a && w.until > t) {
      const el = t - w.t0; if (el < 2.5) return;
      q.k3.evW = null; const dur = RK(a, 'W', [1.25, 1.5, 1.75, 2, 2.25]);
      K.add(g, q, 'charm', 1, dur, a, { id: 'evW' }); K.add(g, q, 'ms', -.45, dur, a, { id: 'evWs' }); K.add(g, q, 'mr', -RK(a, 'W', [.35, .375, .4, .425, .45]), 4, a, { id: 'evWm' });
    }
  };
  K.def('Evelynn', {
    dm: {
      Q1: { t: 'm', b: [25, 30, 35, 40, 45], r: [[[25, 25, 25, 25, 25], 'ap']] }, QM: { t: 'm', b: [15, 25, 35, 45, 55], r: [[[25, 25, 25, 25, 25], 'ap']] },
      E2: { t: 'm', b: [80, 120, 160, 200, 240], r: [[[4, 4, 4, 4, 4], 'tmax', { ap: 2.5 }]] },
    },
    P: {
      hit(g, a, v, ctx) { evHit(g, a, v, ctx.f); },
      fight(g, a) { K.st(a).empE = 1; },
      tick(g, a) { if (inFight(g, a)) return; const A = K.stat(a); if (A && a.hp * MH(a) < L(a, 250, 590) + 2.5 * A.ap) Sim3.heal(g, a, L(a, 15, 150)); },
    },
    Q: { win: 4, cdFirst: 1, stages: [
      { shape: 'line', r: 800, w: 60, spd: 2400, stop: 1, fx: [hook, { dmg: 'Q1', rk: 'Q' }, { call(g, c, q) { K.addMark(g, c.a, q, 'evQ', 3, 3, 4); } }],
        dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'QM', q, 'Q')) * 2; } },
      ...[1, 2, 3].map(() => ({ shape: 'line', r: 800, w: 120, hit: 'sure', gap: .25, fx: [hook, { dmg: 'Q1', rk: 'Q' }],
        hits(a, to, tg, foes) { return spikes(a, foes); },
        when(g, f, a, foes) { const h = spikes(a, foes); return h.length ? { v: .3, tg: h[0], to: [...h[0].pos], hits: h } : null; } })),
    ] },
    W: { shape: 'target', r: 1200, hit: 'sure', fx: [{ call(g, c, q) { K.st(q).evW = { a: c.a, t0: NOW(g), until: NOW(g) + 5 }; } }],
      mark(g, a, hits) { return hits.length ? .25 : 0; },
      bonus(g, a, tg) { return Sim.isCarry(tg) ? .1 : 0; } },
    E: { modes: {
      emp: { shape: 'target', r: 450, hit: 'sure', kind: 'dash', need: a => !!K.st(a).empE,
        self: [{ dash: 'target', d: 3, gap: .5 }], fx: [hook, { dmg: 'E2', rk: 'E' }],
        after: [{ buff: 'ms', v: (g, c) => RK(c.a, 'E', [.3, .35, .4, .45, .5]), dur: 2, id: 'evEms' }, { call(g, c) { K.st(c.a).empE = 0; } }] },
      norm: { shape: 'target', r: 210, hit: 'sure', need: a => !K.st(a).empE, fx: [hook, { dmg: 'E' }],
        after: [{ buff: 'ms', v: (g, c) => RK(c.a, 'E', [.3, .35, .4, .45, .5]), dur: 2, id: 'evEms' }] },
    } },
    R: { shape: 'cone', r: 500, ang: 180, hit: 'sure',
      self: [{ buff: 'untarget', v: 1, dur: .5 }],
      fx: [hook, { dmg: 'R', xf: (g, c, q) => (q.hp < .3 ? 2.4 : 1) }],
      after: [{ dash: 'away', d: 700 / 150 }],
      dmgEst(g, a, q) { return q.hp < .3 ? Sim3.frac(a, q, K.amt(a, 'R', q)) * 1.4 : 0; },
      bonus(g, a, tg, hits) { return hits.filter(q => q.hp < .3).length * .15; } },
  });

  // 이즈리얼: 패시브 스킬 적중마다 공속 10% (최대 5) · Q 신비한 화살(맞히면 모든 재사용 대기 1.5초 감소) · W 정수의 흐름(표식 → 다음 평타 · 스킬이 터뜨려 피해 + 마나) · E 비전 이동(뒤로 순간이동 + 가까운 적에게 유도탄, 표식 우선) · R 정조준 일격(전역 직선)
  const wpop = (g, a, q, f, sk) => { if (!K.mark(q, 'ezW', a)) return; K.takeMark(q, 'ezW', a); K.hurt(g, a, q, K.amt(a, 'W', q), f, 'skill:W'); if (sk && a.mpMax) a.mpCur = Math.min(a.mpMax, a.mpCur + 60 + CStats.cost(a, sk)); };
  K.def('Ezreal', {
    P: {
      cast(g, a, sk, hits) { if (hits.length) K.addStk(g, a, 'ezP', hits.length, 5, 6); },
      as(a, A, v) { return Math.min(2.5, v * (1 + .1 * stkT(a, 'ezP'))); },
      hit(g, a, v, ctx) { wpop(g, a, v, ctx.f); },
    },
    Q: { shape: 'line', r: 1200, w: 120, spd: 2000, stop: 1,
      fx: [{ dmg: 'Q' }, { call(g, c, q) { wpop(g, c.a, q, c.f, 'Q'); } }],
      after: [{ if: (g, c) => c.hits.length > 0, cdr: { k: ['Q', 'W', 'E', 'R'], s: 1.5 } }] },
    W: { shape: 'line', r: 1200, w: 160, spd: 1700, stop: 1, fx: [{ mark: 'ezW', n: 1, max: 1, dur: 4 }],
      mark(g, a, hits) { return hits.reduce((s, q) => s + Sim3.frac(a, q, K.amt(a, 'W', q)) * .8, 0); } },
    E: { shape: 'target', r: 1200, hit: 'sure', kind: 'atk', use: ['escape', 'kite'],
      hits(a, to, tg, foes) { const R = 750 / 150 + 475 / 150 + 1; const m = foes.find(q => K.mark(q, 'ezW', a) && D(q, a) < R); return m ? [m] : D(tg, a) < R ? [tg] : []; },
      self: [{ dash: 'away', d: 475 / 150 }],
      fx: [{ dmg: 'E' }, { call(g, c, q) { wpop(g, c.a, q, c.f, 'E'); } }] },
    R: { shape: 'global', w: 320, spd: 2000, ct: 1,
      fx: [{ dmg: 'R' }, { call(g, c, q) { wpop(g, c.a, q, c.f, 'R'); } }],
      bonus(g, a, tg, hits) { return (hits.length - 1) * .1; } },
  });
})();
