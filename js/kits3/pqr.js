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

  // ---------- 공통 도우미 (P · Q · R 묶음) ----------
  const rk = (a, k) => Sim3.rank(a, k);
  const near = (foes, a, r) => foes.filter(q => !q.dead && D(q, a) < r);
  const closest = (foes, a) => foes.filter(q => !q.dead).sort((x, y) => D(x, a) - D(y, a))[0] || null;
  // 지점 쪽으로 d만큼 (벽이면 짧게)
  const aheadP = (a, to, d) => { const dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], l = Math.hypot(dx, dy) || 1; return Sim.clampP([a.pos[0] + dx / l * d, a.pos[1] + dy / l * d]); };
  const ahead = (g, a, to, d) => { for (const k of [1, .75, .5, .25]) { const p = aheadP(a, to, d * k); if (!K.blocked(g, p)) { Sim3.move(g, a, p); return; } } };
  // 직선 첫 대상 + 그 둘레 (터지는 투사체)
  const firstOn = (a, to, foes, r, w, rad) => {
    const e = Sim3.past(a.pos, to, r / 150), s = foes.filter(q => !q.dead && Sim3.seg(a.pos, e, q.pos) < w / 300 + .8).sort((x, y) => D(x, a) - D(y, a));
    if (!s.length) return []; return [s[0], ...foes.filter(q => q !== s[0] && !q.dead && Sim.dist(q.pos, s[0].pos) < rad / 150 + .6)];
  };
  const hurtP = (g, c, q, v, key) => K.hurt(g, c.a, q, { p: v }, c.f, 'skill:' + key);

  // 판테온: 패시브 필멸의 의지(5중첩 → 다음 기본 스킬 강화) · Q 짧게 찌르기(쿨 60% 반환) / 길게 던지기 · W 방패 도약 기절 · E 방패 돌격(채널 · 앞쪽 피해 막기) · R 대낙하(합류 궁)
  const mwS = { call(g, c) { c.mw = K.stk(c.a, 'mw') >= 5; } };
  const panLow = (g, c, q) => (q.hp < .2 ? 2 : 1);   // 체력 20% 아래 강화 (155/70 · 230/115)
  const panQ = { if: (g, c) => c.mw, call(g, c, q) { hurtP(g, c, q, (L(c.a, 20, 240) + 1.15 * K.stat(c.a).bonusAD) * (c.hits[0] === q ? 1 : .5) * panLow(g, c, q), 'Q'); } };
  K.def('Pantheon', {
    dm: {
      E1: { t: 'p', b: [0], r: [[[100 / 6, 100 / 6, 100 / 6, 100 / 6, 100 / 6], 'ad']] },   // 방패 돌격 찌르기 0.25초마다 (1.5초 합계 100% AD)
      RQ: { t: 'p', b: [40, 77.5, 115, 152.5, 190], r: [[[115, 115, 115, 115, 115], 'bad'], [[50, 50, 50, 50, 50], 'ap']] },   // R 창 낙하 (Q 랭크)
    },
    P: {
      init(g, a) { K.addStk(g, a, 'mw', 5, 5); },   // 시작 · 귀환 · 부활 때 가득
      hit(g, a) { K.addStk(g, a, 'mw', 1, 5); },
      cast(g, a, sk, hits, ctx) { if (!'QWE'.includes(sk.key)) return; if (ctx.mw) K.st(a).stk.mw = { n: 0 }; else K.addStk(g, a, 'mw', 1, 5); },
      // R 패시브: 방어구 관통 10/20/30%
      fight(g, a) { if (a.lvl >= 6) K.add(g, a, 'armPen', [.1, .2, .3][rk(a, 'R') - 1], 60, a, { id: 'panR' }); },
    },
    Q: { modes: {
      // 0.35초 안에 놓으면 찌르기: 앞 직선 · 재사용 대기 60% 돌려받음
      thrust: { shape: 'line', r: 375, w: 160, hit: 'sure', ct: .25, self: [mwS], fx: [{ dmg: 'Q', xf: panLow }, panQ], after: [{ reset: 'Q', x: .4 }],
        bonus(g, a, tg) { return D(tg, a) < 2.6 ? .05 : -.1; } },
      // 충전해 던지기: 관통 · 첫 대상 뒤로는 50%
      hurl: { shape: 'line', r: 1200, w: 120, spd: 2700, ct: .5, self: [mwS], fx: [{ dmg: 'Q', first: .5, xf: panLow }, panQ],
        bonus(g, a, tg) { return D(tg, a) < 2.6 ? -.1 : 0; } },
    } },
    W: { shape: 'target', r: 600, hit: 'sure', self: [mwS, { dash: 'target', gap: .8 }],
      fx: [{ dmg: 'W' }, { cc: 'stun', dur: 1 },
        // 강화: 다음 평타가 3번 (40~55% AD씩)
        { if: (g, c) => c.mw, call(g, c, q) { hurtP(g, c, q, 3 * L(c.a, .4, .55) * K.stat(c.a).ad, 'W'); } }] },
    // E: 1.5초 채널 — 앞쪽에서 오는 피해 무효(근사: 받는 피해 60% 감소) · 0.25초마다 찌르기 · 끝에 방패 강타. 강화: 끝나면 방어 · 마저 + 이동 속도
    //  근사: 실제로는 상태이상에 끊기지 않지만 엔진 채널은 상태이상에 끊긴다
    E: { shape: 'cone', r: 400, rad: 525, ang: 60, hit: 'sure', chan: 1.5, every: .25, ct: 1.5,
      self: [mwS, { buff: 'dr', v: .6, dur: 1.5, id: 'panE' }], fx: [],
      tick: [{ dmg: 'E1', rk: 'E' }],
      end: [{ call(g, c) {
        const a = c.a; (c.foes || []).filter(q => !q.dead && D(q, a) < 525 / 150 + .8).forEach(q => K.hurt(g, a, q, K.amt(a, 'E', q), c.f, 'skill:E'));
        if (c.mw) { const A = K.stat(a), v = L(a, 5, 30) + .025 * Math.max(0, A.maxHP - CStats.of(a.c).hp); K.add(g, a, 'armF', v, 4, a, { id: 'panEa' }); K.add(g, a, 'mrF', v, 4, a, { id: 'panEm' }); K.add(g, a, 'ms', .6, 1.5, a, { id: 'panEs' }); }
      } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'E', q)); },
      bonus(g, a) { return a.hp < .6 ? .15 : 0; } },
    // R 대낙하: 전장 합류 궁 (Sim.ULT_JOIN — 운영 엔진이 싸움 밖에서 쓴다). 싸움 안에서는 쓰지 않는다
    //  효과(합류 착지로 연결할 것): 2초 준비 → 0.8초 뒤 창 낙하(Q 랭크 물리 피해 + 50% 둔화 2초) → 착지 충격파 마법 피해(가장자리 50%) · 필멸의 의지 가득
    R: { shape: 'circle', r: 5500, rad: 450, hit: 'sure', kind: 'init', need: (a, g) => g.fights.some(f => f.mem.has(a) && f.size >= 4),   // 싸움 안에서는 한타에서 적 뒤쪽에 떨어진다 (합류는 운영 엔진)
      self: [{ buff: 'unstop', v: 1, dur: 4.25 }, { buff: 'untarget', v: 1, dur: 2.25, delay: 2 }],
      fx: [{ dmg: 'RQ', rk: 'Q', delay: 2.8 }, { slow: .5, dur: 2, delay: 2.8 }, { dmg: 'R', delay: 3.6, xf: (g, c, q) => 1 - .5 * Math.min(1, Sim.dist(q.pos, c.to) / 3) }],
      after: [{ delay: 4.25, call(g, c) { Sim3.move(g, c.a, c.to); K.addStk(g, c.a, 'mw', 5, 5); } }] },
  });

  // 파이크: 패시브 회색 체력(받은 피해 일부를 숨어서 회복) · Q 짧게 찌르기 / 길게 갈고리 끌기 · W 잠수(위장 · 이동 속도) · E 유령 돌진(1초 뒤 돌아오며 기절) · R 처형(문턱 이하 처치 · 처치하면 다시)
  const pykeTh = a => { const A = K.stat(a); return L(a, 250, 550) + .8 * A.bonusAD + 1.5 * (A.leth || 0); };
  const pykeGrey = (g, a) => { const k = K.st(a); if (k.grey > 0) { Sim3.heal(g, a, k.grey * Sim3.maxHP(a)); k.grey = 0; } };
  K.def('Pyke', {
    P: {
      // 받은 챔피언 피해의 9%(근처 적 둘 이상이면 40%) 회색 체력 (최대 80 + 800% 추가 AD, 최대 체력 55%) — 보이지 않을 때(W · 싸움 밖) 회복
      //  근사: 추가 체력 → 공격력 변환은 생략 (파이크 아이템에 체력이 거의 없다)
      take(g, src, v, ctx) {
        if (!src || src.side === v.side || !(ctx.fr > 0)) return;
        const k = K.st(v), A = K.stat(v), n = g.pl.filter(q => q.side !== v.side && !q.dead && D(q, v) < 8).length, cap = Math.min(.55, (80 + 8 * A.bonusAD) / A.maxHP);
        k.grey = Math.min(cap, (k.grey || 0) + ctx.fr * (n >= 2 ? .4 : .09));
      },
      tick(g, a) { if (!g.fights.some(f => f.mem.has(a))) pykeGrey(g, a); },
    },
    Q: { modes: {
      stab: { shape: 'target', r: 400, hit: 'sure', ct: .25, fx: [{ dmg: 'Q' }], bonus(g, a, tg) { return D(tg, a) < 2.2 ? .05 : -.2; } },
      // 갈고리: 첫 대상을 끌어오고 90% 둔화 1초. 챔피언을 맞히면 마나 돌려받음
      hook: { shape: 'line', r: 1100, w: 70, spd: 2000, stop: 1, ct: .6,
        fx: [{ dmg: 'Q' }, { cc: 'pull', dur: .4, d: 2.7 }, { slow: .9, dur: 1 }],
        after: [{ if: (g, c) => c.hits.length > 0, call(g, c) { if (c.a.mpMax) c.a.mpCur = Math.min(c.a.mpMax, c.a.mpCur + CStats.cost(c.a, 'Q')); } }],
        bonus(g, a, tg) { return D(tg, a) > 3 ? .1 : -.15; } },
    } },
    // W 유령 잠수: 5초 위장 + 이동 속도 45%(감소). 근사: 위장 = 1.25초 대상 지정 불가. 숨으면 회색 체력 회복
    W: { shape: 'self', kind: 'self', hit: 'sure', fx: [], use: ['fled'],
      self: [{ buff: 'ms', v: .45, dur: 2.5 }, { buff: 'untarget', v: 1, dur: 1.25 }, { call(g, c) { pykeGrey(g, c.a); } }],
      when(g, f, a, foes) {
        const n = near(foes, a, 4).length, k = K.st(a);
        if ((a.hp < .35 || a.fled === f.id) && n) return { v: .4, tg: a, to: Sim.toward(a.pos, a.side, 3), esc: true };
        if ((k.grey || 0) > .12 && n) return { v: .3, tg: a, to: [...a.pos] };
        if (!n && near(foes, a, 9).length && g.t - f.t0 < 3) return { v: .25, tg: a, to: [...a.pos] };   // 숨어서 다가가기
        return null;
      } },
    // E 유령 해류: 지정 방향으로 돌진(550), 1초 뒤 유령이 돌아오며 지나는 적 기절 1.25초(+치명성) · 피해
    E: { shape: 'line', r: 550, w: 110, hit: 'sure', kind: 'dash',
      hits(a, to, tg, foes) { const e = aheadP(a, tg.pos, 550 / 150 + .3); return foes.filter(q => Sim3.seg(a.pos, e, q.pos) < 1.2); },
      self: [{ call(g, c) { c.from = [...c.a.pos]; ahead(g, c.a, c.to, 550 / 150); } }],
      fx: [{ delay: 1, if: (g, c, q) => Sim3.seg(c.from, c.a.pos, q.pos) < 1.3, cc: 'stun', dur: 1.25, durF: (g, c) => 1 + .008 * (K.stat(c.a).leth || 0) },
        { delay: 1, if: (g, c, q) => Sim3.seg(c.from, c.a.pos, q.pos) < 1.3, dmg: 'E' }] },
    // R 심해의 일격: X 자리(0.5초 뒤) — 문턱(250~550 + 80% 추가 AD + 치명성 1.5) 이하 챔피언 처치, 아니면 문턱의 50% 물리 피해. 맞히면 X 가운데로. 처치하면 다시 쓸 수 있다
    R: { shape: 'circle', r: 750, rad: 250, hit: 'sure', land: .5, use: ['finish'],
      fx: [{ call(g, c, q) { const th = pykeTh(c.a); if (q.hp * Sim3.maxHP(q) <= th) { Sim3.deal(g, c.a, q, q.hp + .01, c.f, { tag: 'skill:R' }); if (q.dead) c.ex = (c.ex || 0) + 1; } else hurtP(g, c, q, th * .5, 'R'); } }],
      after: [{ call(g, c) { if (c.hits.length) Sim3.move(g, c.a, c.to); if (c.ex) { c.a.cd2.R = K.t(g); c.a.ultAt = Math.ceil(c.a.cd2.R); } } }],
      dmgEst(g, a, q) { const th = pykeTh(a); return q.hp * Sim3.maxHP(q) <= th ? q.hp * 1.5 + .05 : Sim3.frac(a, q, { p: th * .5 }); } },
  });

  // 키아나: 패시브 왕실 특권(대상마다 첫 피해 추가) · 원소(W로 얻음: 덤불 · 강 · 지형) — 공속 · 추가 마법 피해 · Q가 원소를 써서 강화 · E 돌진 · R 넉백 + 충격파 기절
  //  근사: 원소는 근처 지형을 보지 않고 상황으로 고른다 (도망 = 덤불 · 마무리 = 지형 · 그 외 = 강)
  const qiEl = a => K.st(a).el || '';
  const qiRP = (g, a, q) => { if (q.dead || K.mark(q, 'qiP', a)) return 0; K.addMark(g, a, q, 'qiP', 1, 1, 10); const A = K.stat(a); return L(a, 15, 83) + .3 * A.bonusAD + .3 * A.ap; };
  K.def('Qiyana', {
    P: {
      init(g, a) { K.st(a).el = 'terrain'; },   // W를 배운 뒤 부활하면 지형 원소
      hit(g, a, v, ctx) { ctx.r.p += qiRP(g, a, v); if (qiEl(a)) { const d = K.amt(a, 'W', v); if (d) ctx.r.m += d.m || 0; } },
      cast(g, a, sk, hits, ctx) {
        if (!'QWE'.includes(sk.key)) return;
        const el = ctx.el0 !== undefined ? ctx.el0 : qiEl(a);
        for (const q of hits) { if (q.dead) continue; const b = qiRP(g, a, q); if (b) K.hurt(g, a, q, { p: b }, ctx.f, 'skill:P'); if (el && !q.dead) { const d = K.amt(a, 'W', q); if (d) K.hurt(g, a, q, d, ctx.f, 'skill:W'); } }
      },
      as(a, A, v) { return qiEl(a) ? v * (1 + .05 * rk(a, 'W')) : v; },
    },
    Q: { modes: {
      edge: { shape: 'line', r: 525, w: 140, hit: 'sure', need: a => !qiEl(a), fx: [{ dmg: 'Q', first: .75 }] },
      // 원소의 분노: 원소를 써서 강화 — 강: 속박 0.5초 + 둔화 / 지형: 체력 50% 아래 +60%(두 번째부터 +35%) / 덤불: 투명(근사: 0.75초 대상 지정 불가) + 이동 속도
      wrath: { shape: 'line', r: 925, w: 250, spd: 1600, need: a => !!qiEl(a),
        self: [{ call(g, c) { c.el0 = qiEl(c.a); K.st(c.a).el = ''; } }],
        fx: [{ dmg: 'Q', first: .75, xf: (g, c, q) => (c.el0 === 'terrain' && q.hp < .5 ? (c.hits[0] === q ? 1.6 : 1.8) : 1) },
          { if: (g, c) => c.el0 === 'river', cc: 'root', dur: .5 }, { if: (g, c) => c.el0 === 'river', slow: .2, dur: 1.5 }],
        after: [{ if: (g, c) => c.el0 === 'brush', buff: 'untarget', v: 1, dur: .75 }, { if: (g, c) => c.el0 === 'brush', buff: 'ms', v: .2, dur: 3 }] },
    } },
    // W 지형 변화: 300 돌진 · 원소 얻기 · Q 재사용 대기 초기화 · 왕실 특권 대상 초기화
    W: { shape: 'point', r: 1100, hit: 'sure', kind: 'self', fx: [],
      self: [{ dash: 'point', d: 2 }, { call(g, c) {
        const a = c.a, tg = c.tg && c.tg !== a ? c.tg : null;
        K.st(a).el = a.hp < .35 ? 'brush' : tg && tg.hp < .5 ? 'terrain' : 'river';
        a.cd2.Q = K.t(g); g.pl.forEach(q => { if (q.side !== a.side) K.takeMark(q, 'qiP', a); });
      } }],
      when(g, f, a, foes) { const t = K.t(g), tg = closest(near(foes, a, 8), a); if (!tg) return null; if (qiEl(a) && (a.cd2.Q || 0) <= t + .5) return null; return { v: .3, tg, to: [...tg.pos] }; } },
    E: { shape: 'target', r: 650, hit: 'sure', self: [{ dash: 'target', d: 650 / 150, gap: .6 }], fx: [{ dmg: 'E' }] },
    // R 압도적인 재능: 넉백 375(벽에 박으면 기절 1초) · 지나간 강 · 덤불 · 벽 테두리 충격파 피해 + 기절 0.5~1초
    //  근사: 충격파는 늘 일어난다고 본다 (한타 자리 대부분에 강 · 덤불 · 벽이 있다). 벽에 박힌 대상은 1초, 나머지 0.5초
    R: { shape: 'line', r: 875, w: 280, spd: 2000, use: ['engage'],
      fx: [{ dmg: 'R' }, { cc: 'stun', dur: .5 }, { move: 'away', d: 2.5, up: .3, wall: [{ cc: 'stun', dur: 1 }] }],
      bonus(g, a, tg, hits) { return hits.length >= 2 ? .08 * hits.length : 0; } },
  });

  // 퀸: 패시브 약점 표식(Q · E · R 하늘 공격 · 발러가 주기적으로) — 평타가 터뜨려 추가 피해 + W 공속 · 이동 속도 · Q 실명 새 · W 시야 · E 뛰어오르기(튕겨 물러남) · R 발러와 함께(빠른 이동) → 하늘 공격
  const qv = { mark: 'qv', n: 1, max: 1, dur: 4 };
  K.def('Quinn', {
    dm: { R: { t: 'p', b: [0, 0, 0], r: [[[70, 70, 70], 'ad']] } },
    P: {
      hit(g, a, v, ctx) {
        const k = K.st(a), t = K.t(g); if (K.is(a, 'quinnR', t)) return;   // R 중에는 꺼짐
        let on = K.mark(v, 'qv', a); if (!on && t >= (k.pAt || 0)) { k.pAt = t + 8; on = 1; }   // 발러가 8초마다 표식
        if (!on) return;
        K.takeMark(v, 'qv', a); ctx.r.p += L(a, 10, 95) + L(a, .16, .5) * ctx.A.ad;
        const r = rk(a, 'W'); K.add(g, a, 'as', .15 + .13 * r, 2, a, { id: 'quinnWa' }); K.add(g, a, 'ms', .15 + .05 * r, 2, a, { id: 'quinnWm' });
      },
    },
    // Q 실명 공격: 첫 대상에서 멈춰 둘레 피해 · 첫 대상 표식. 근사: 챔피언 근시(시야 축소)는 한타 효과가 없어 생략
    Q: { shape: 'line', r: 1050, w: 120, spd: 1550, stop: 1,
      hits(a, to, tg, foes) { return firstOn(a, to, foes, 1050, 120, 210); },
      fx: [{ dmg: 'Q' }, { ...qv, if: (g, c, q) => c.hits[0] === q }] },
    // W 예리한 감각: 발러가 주변을 밝힌다 (은신 해제). 싸움 시작에 쓴다
    W: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
      self: [{ call(g, c) { g.pl.filter(q => q.side !== c.a.side && !q.dead && D(q, c.a) < 14).forEach(q => K.clear(q, x => x.type === 'stealth')); } }],
      when(g, f, a, foes) { return near(foes, a, 14).length && g.t - f.t0 < 2 ? { v: .1, tg: a, to: [...a.pos] } : null; } },
    E: { shape: 'target', r: 600, hit: 'sure', self: [{ dash: 'target', gap: .6 }],
      fx: [{ dmg: 'E' }, qv, { move: 'away', d: .6, up: .3 }, { slow: .5, dur: 1 }],
      after: [{ dash: 'away', d: 3.5 }, { call(g, c) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] },
    // R 적진으로: 2초 채널 → 이동 속도 70~130% (싸움 밖에서 다가갈 때) · 다시 쓰면 하늘 공격(주변 70% AD + 표식)
    R: { win: 12, stages: [
      { shape: 'self', kind: 'self', hit: 'sure', chan: 2, fx: [], need0: .05,
        end: [{ buff: 'quinnR', v: 1, dur: 12 }, { buff: 'ms', v: (g, c) => .4 + .3 * rk(c.a, 'R'), dur: 12, id: 'quinnRm' }],
        when(g, f, a, foes) { const n = closest(foes, a), d = n ? D(n, a) : 99; return d > 7 && d < 25 && a.hp > .3 && a.fled !== f.id ? { v: .3, tg: a, to: [...a.pos] } : null; } },
      { shape: 'self', rad: 700, hit: 'sure', gap: 2, need0: .05, fx: [{ dmg: 'R' }, qv],
        self: [{ call(g, c) { K.clear(c.a, x => x.type === 'quinnR' || x.id === 'quinnRm'); } }] },
    ] },
  });

  // 라칸: 패시브 깃털 보호막(주기, 맞힐수록 빨리) · Q 깃털(맞히면 3초 뒤 주변 아군 회복) · W 등장(도약 후 띄움) · E 아군에게 보호막 + 날아가기(5초 안 한 번 더) · R 매혹(이동 속도 · 부딪힌 적 매혹)
  K.def('Rakan', {
    P: {
      init(g, a) { K.st(a).pAt = 0; },
      fight(g, a) { const k = K.st(a), t = K.t(g); if (t < (k.pAt || 0)) return; k.pAt = t + L(a, 40, 14.5); const A = K.stat(a); Sim3.addShield(g, a, (L(a, 30, 225) + .95 * A.ap) / A.maxHP, 60); },
      hit(g, a) { K.st(a).pAt -= 1; },
      cast(g, a, sk, hits) { K.st(a).pAt -= hits.length; },
    },
    // 근사: 아군이 원에 들어오면 바로 회복하는 몫까지 1.5초 뒤 회복으로
    Q: { shape: 'line', r: 900, w: 130, spd: 1850, stop: 1, fx: [{ dmg: 'Q' }],
      after: [{ delay: 1.5, if: (g, c) => c.hits.length > 0, call(g, c) { const a = c.a, v = L(a, 40, 210) + .55 * K.stat(a).ap; Sim.alive(g, a.side).filter(x => D(x, a) < 400 / 150 + .8).forEach(x => Sim3.heal(g, x, v)); } }] },
    W: { shape: 'circle', r: 650, rad: 275, hit: 'sure', use: ['engage'], self: [{ dash: 'point', d: 650 / 150 }],
      fx: [{ delay: .25, if: (g, c, q) => D(q, c.a) < 275 / 150 + .9, dmg: 'W' }, { delay: .25, if: (g, c, q) => D(q, c.a) < 275 / 150 + .9, cc: 'knockup', dur: 1 }] },
    E: { win: 5, stages: [0, 1].map(i => ({
      shape: 'ally', r: 700, hit: 'sure', kind: 'ally', to: 'ally', fx: [], gap: i ? .75 : .5,
      self: [{ shield: { b: [50, 75, 100, 125, 150], r: [[[70, 70, 70, 70, 70], 'ap']] }, dur: 3, to: 'ally' }, { dash: 'ally', d: 700 / 150 }],
      when(g, f, a, foes, us) {
        let best = null;
        for (const q of us) {
          if (q === a || q.dead || D(q, a) > 700 / 150 + .5) continue;
          const inc = Sim3.incoming(g, q, foes); let v = inc > 0 ? .15 + Math.min(.3, inc * 2) : 0;
          if (inc > 0 && Sim.isCarry(q)) v += .05;
          if (a.hp < .35 && near(foes, a, 3).length) v += .2;   // 아군 쪽으로 빠지기
          if (v > 0 && (!best || v > best.v)) best = { v, tg: q, to: [...q.pos], ally: [q] };
        }
        return best;
      } })) },
    // R 황홀한 질주: 4초 이동 속도 75% · 부딪힌 적마다 한 번 피해 + 매혹 1~1.5초 + 둔화 75%
    //  근사: 대상 쪽으로 3만큼 달려들고, 4초 동안 라칸 둘레(1.9)에 닿는 적을 한 번씩 (엔진 이동은 1초 단위)
    R: { shape: 'self', rad: 300, hit: 'sure', kind: 'init', fx: [],
      self: [{ buff: 'ms', v: .75, dur: 4 }, { dash: 'target', d: 3, gap: .3 },
        { zone: { rad: 200, dur: 4, every: 1, at: 'self', follow: 1, once: 1, fx: [{ dmg: 'R' }, { cc: 'charm', dur: 1, durF: (g, c) => [1, 1.25, 1.5][rk(c.a, 'R') - 1] }, { slow: .75, dur: 1.5 }] } }],
      when(g, f, a, foes, us) {
        const n = near(foes, a, 4.5); if (!n.length) return null;
        if (f.size >= 4 && us.filter(q => D(q, a) < 8).length < 2 && foes.length > 1) return null;
        const tg = closest(n, a); return { v: .4 + n.length * .1, tg, to: [...tg.pos] };
      } },
  });

  // 람머스: 패시브 가시 껍질(방어 · 마저 → 공격력) · Q 가시 구르기(부딪히면 밀침 · 기절 · 둔화) · W 웅크리기(방어 · 마저 · 평타 반사) · E 도발 · R 도약 강타(둔화 · 여진, 구르기 중이면 띄움)
  const ramW = (a, t) => K.st(a).st.some(x => x.id === 'ramW' && x.until > t);
  K.def('Rammus', {
    P: {
      hit(g, a, v, ctx) { const A = ctx.A, t = K.t(g); ctx.r.p += .15 * (A.arm * (1 + K.sum(a, 'arm', t)) + K.sum(a, 'armF', t) + A.mr * (1 + K.sum(a, 'mr', t)) + K.sum(a, 'mrF', t)); },
      // W 중 평타를 맞으면 15 + 방어 · 마저 10% 마법 피해
      take(g, src, v, ctx) { if (src && src.side !== v.side && !src.dead && ctx.tag === 'auto' && ramW(v, K.t(g))) { const A = CStats.now(v); K.hurt(g, v, src, { m: 15 + .1 * (A.arm + A.mr) }, null, 'skill:W', { auto: true }); } },
    },
    // Q 가시 구르기: 근사 — 굴러가는 시간 없이 바로 부딪힌다. W를 끝낸다
    Q: { shape: 'circle', r: 1000, rad: 250, hit: 'sure', kind: 'dash',
      hits(a, to, tg, foes) { return D(tg, a) < 1000 / 150 + 1 ? foes.filter(q => Sim.dist(q.pos, tg.pos) < 250 / 150 + .8) : []; },
      self: [{ call(g, c) { K.clear(c.a, x => (x.id || '').startsWith('ramW')); } }, { dash: 'target', d: 7, gap: .8 }],
      fx: [{ dmg: 'Q' }, { cc: 'stun', dur: .4 }, { move: 'away', d: .8, up: .25 }, { debuff: 'ms', v: (g, c) => -(.3 + .1 * rk(c.a, 'Q')), dur: 1.4, id: 'ramQs' }] },
    W: { shape: 'self', kind: 'self', hit: 'sure', fx: [], use: ['buff'], v: .3,
      self: [{ call(g, c) { const a = c.a, r = rk(a, 'W'); K.add(g, a, 'ramW', 1, 7, a, { id: 'ramW' }); K.add(g, a, 'arm', .225 + .075 * r, 7, a, { id: 'ramWa' }); K.add(g, a, 'armF', 22 + 5 * r, 7, a, { id: 'ramWaf' }); K.add(g, a, 'mr', .225 + .075 * r, 7, a, { id: 'ramWm' }); K.add(g, a, 'mrF', 22 + 5 * r, 7, a, { id: 'ramWmf' }); } }] },
    E: { shape: 'target', r: 325, hit: 'sure', fx: [{ cc: 'taunt', dur: 1, durF: (g, c) => 1 + .2 * rk(c.a, 'E') }] },
    R: { shape: 'circle', r: 800, rad: 400, hit: 'sure', kind: 'init', use: ['engage'],
      self: [{ buff: 'unstop', v: 1, dur: .75 }, { dash: 'point', d: 800 / 150 }],
      fx: [{ dmg: 'R' }, { debuff: 'ms', v: (g, c) => -(.2 + .1 * rk(c.a, 'R')), dur: 1.5, id: 'ramR' },
        // 구르기 중(2초 안에 Q)이면 가운데 띄움 + Q 피해
        { if: (g, c) => K.t(g) - (K.st(c.a).last.Q ?? -99) < 2, cc: 'knockup', dur: .75 }, { if: (g, c) => K.t(g) - (K.st(c.a).last.Q ?? -99) < 2, ifEst: false, dmg: 'Q' }],
      after: [{ zone: { rad: 400, dur: 3.5, every: 1, at: 'to', fx: [{ debuff: 'ms', v: (g, c) => -(.2 + .1 * rk(c.a, 'R')), dur: 1.5, id: 'ramR' }] } }] },
  });

  // 렉사이: 분노(평타 · 스킬 적중 25) · 땅 위(Q 여왕의 분노 3타 · W 파고들기 · E 분노 물기) ↔ 땅속(Q2 먹잇감 추적 · W2 솟구치기 띄움 · E2 땅굴) · R 공허 돌진(표식 대상)
  const rsFury = (a, n) => { const k = K.st(a); k.res = Math.min(100, k.res + n); };
  K.def('RekSai', {
    forms: 1, alt: 'B', resMax: 100,
    dm: {
      Q2: { t: 'm', b: [50, 80, 110, 140, 170], r: [[[25, 25, 25, 25, 25], 'bad'], [[70, 70, 70, 70, 70], 'ap']] },
      W2: { t: 'm', b: [30, 55, 80, 105, 130], r: [[[80, 80, 80, 80, 80], 'ap']] },
      ET: { t: 't', b: [100, 135, 170, 205, 240], r: [[[80, 80, 80, 80, 80], 'bad']] },   // 분노 가득: 125% 고정 피해
    },
    P: {
      hit(g, a, v, ctx) {
        rsFury(a, 25); K.addMark(g, a, v, 'prey', 1, 1, 5);
        // 땅속에서 평타 명령 = 솟구치기 (띄움)
        const k = K.st(a); if (k.form === 'B') { k.form = ''; K.clear(a, x => x.id === 'rsB'); a.cd2.W2 = K.t(g) + 1; K.run(g, { g, a, f: ctx.f, key: 'W2', rk: 'W', foes: [], us: [], hits: [v] }, K.S.RekSai.W2.fx, v); }
      },
      // R 패시브: 피해 준 챔피언에 먹잇감 표식 5초 (평타 · 스킬 적중)
      cast(g, a, sk, hits, ctx) { if (hits.length && !ctx.noFury) rsFury(a, 25 * hits.length); hits.forEach(q => { if (!q.dead) K.addMark(g, a, q, 'prey', 1, 1, 5); }); },
      tick(g, a) { if (!g.fights.some(f => f.mem.has(a))) K.st(a).res = Math.max(0, K.st(a).res - 20); },
    },
    Q: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .3, fx: [],
      self: [{ buff: 'as', v: .35, dur: 3 },
        { next: { n: 3, dur: 3, add: 'Q', fx: [{ call(g, c, q) { g.pl.filter(x => x.side !== c.a.side && x !== q && !x.dead && Sim.dist(x.pos, q.pos) < 1.8).forEach(x => K.hurt(g, c.a, x, K.amt(c.a, 'Q', x), null, 'skill:Q')); } }] } },
        { call(g, c) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * 2; } },
    // W 파고들기: 땅속으로 (이동 속도) · 분노를 써서 회복 (근사: 3초에 걸친 회복을 바로)
    W: { shape: 'self', kind: 'self', hit: 'sure', cd: 4, cdFix: 1, fx: [],
      self: [{ form: 'B' }, { buff: 'ms', v: .07, dur: 30, id: 'rsB' },
        { call(g, c) { const k = K.st(c.a); if (k.res > 0) { Sim3.heal(g, c.a, k.res / 100 * L(c.a, .1, .2) * Sim3.maxHP(c.a)); k.res = 0; } } }],
      when(g, f, a, foes) {
        const n = closest(foes, a); if (!n) return null; const d = D(n, a), t = K.t(g);
        if (d > 3 && d < 9 && (a.cd2.E2 || 0) <= t) return { v: .3, tg: a, to: [...a.pos] };   // 땅굴로 파고들기
        if (a.hp < .5 && K.st(a).res >= 60 && d > 2.5) return { v: .25, tg: a, to: [...a.pos] };
        return null;
      } },
    E: { shape: 'target', r: 225, hit: 'sure',
      fx: [{ call(g, c, q) { const k = K.st(c.a); if (k.res >= 100) { K.hurt(g, c.a, q, K.amt(c.a, 'ET', q, 'E'), c.f, 'skill:E'); k.res = 0; c.noFury = 1; } else K.hurt(g, c.a, q, K.amt(c.a, 'E', q), c.f, 'skill:E'); } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.st(a).res >= 100 ? K.amt(a, 'ET', q, 'E') : K.amt(a, 'E', q)); } },
    Q2: { shape: 'line', r: 1500, w: 130, spd: 1950, stop: 1, rk: 'Q',
      hits(a, to, tg, foes) { return firstOn(a, to, foes, 1500, 130, 150); }, fx: [{ dmg: 'Q2' }] },
    // W2 솟구치기: 둘레 피해 + 띄움 1초 (같은 대상은 잠시 다시 안 뜸) · 땅 위로
    W2: { shape: 'self', rad: 220, hit: 'sure', rk: 'W', cd: 1, cdFix: 1,
      hits(a, to, tg, foes) { return foes.filter(q => D(q, a) < 220 / 150 + 1); },
      fx: [{ dmg: 'W2' }, { if: (g, c, q) => !K.mark(q, 'rsUp', c.a), cc: 'knockup', dur: 1 }, { mark: 'rsUp', n: 1, max: 1, dur: 10 }],
      after: [{ form: '' }, { call(g, c) { K.clear(c.a, x => x.id === 'rsB'); } }] },
    // E2 땅굴: 지정 방향으로 돌진 (다가가기 / 빠지기)
    E2: { rk: 'E', modes: {
      go: { shape: 'line', r: 850, hit: 'sure', kind: 'dash', fx: [], self: [{ dash: 'target', d: 850 / 150, gap: .8 }],
        when(g, f, a, foes) { const n = closest(foes, a); if (!n) return null; const d = D(n, a); return d > 2.5 && d < 850 / 150 + 1.5 && a.hp > .35 ? { v: .3, tg: n, to: [...n.pos] } : null; } },
      out: { shape: 'line', r: 850, hit: 'sure', kind: 'dash', fx: [], use: ['fled'], self: [{ dash: 'back', d: 850 / 150 }],
        when(g, f, a, foes) { return a.hp < .3 && near(foes, a, 4).length ? { v: .4, tg: a, to: [...a.pos] } : null; } },
    } },
    // R 공허 돌진: 먹잇감 표식 대상만 · 0.9초 땅속(대상 지정 불가 · 밀어내기 면역) 뒤 덮쳐 피해 · 땅 위로
    R: { shape: 'target', r: 1500, hit: 'sure', kind: 'dash', form: '*',
      hits(a, to, tg) { return K.mark(tg, 'prey', a) && D(tg, a) < 1500 / 150 + 1 ? [tg] : []; },
      self: [{ buff: 'untarget', v: 1, dur: .9 }, { buff: 'unstop', v: 1, dur: .9 }],
      fx: [{ delay: .75, call(g, c, q) { const a = c.a; Sim3.moveToward(g, a, q.pos, Math.max(0, D(q, a) - .6)); K.hurt(g, a, q, K.amt(a, 'R', q), c.f, 'skill:R'); const k = K.st(a); if (k.form === 'B') { k.form = ''; K.clear(a, x => x.id === 'rsB'); a.cd2.W2 = Math.max(a.cd2.W2 || 0, K.t(g) + 1); } } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R', q)); },
      bonus(g, a, tg) { return tg.hp < .45 ? .15 : 0; } },
  });

  // 렐: 패시브 방어 · 마저 깎아 가져오기(5중첩) · Q 보호막 파괴 + 기절 · W 타고(내려찍기 기절 · 띄움, 보호막) ↔ 내림(다시 올라타기: 다음 평타 기절) · E 아군과 함께 이동 속도 + 다음 공격 폭발 · R 자기장 폭풍(끌어당김)
  const rellShred = (g, a, q) => {
    if (q.dead || q.side === a.side) return; const n = K.addMark(g, a, q, 'rellP', 1, 5, 5), V = CStats.now(q);
    K.add(g, q, 'arm', -.03 * n, 5, a, { id: 'rellPa' }); K.add(g, q, 'mr', -.03 * n, 5, a, { id: 'rellPm' });
    K.add(g, a, 'armF', .03 * n * V.arm, 5, a, { id: 'rellGa' + q.c }); K.add(g, a, 'mrF', .03 * n * V.mr, 5, a, { id: 'rellGm' + q.c });
  };
  const rellTilt = (g, a, q, f) => { const k = K.st(a); if (!(k.rellE > K.t(g)) || q.dead) return; k.rellE = 0; K.hurt(g, a, q, K.amt(a, 'E', q), f, 'skill:E'); };
  K.def('Rell', {
    forms: 1, alt: 'D',
    dm: { W2: { t: 'm', b: [10, 25, 40, 55, 70], r: [[[40, 40, 40, 40, 40], 'ap']] } },
    P: {
      hit(g, a, v, ctx) { const A = ctx.A; ctx.r.m += .05 * (A.arm + A.mr); rellShred(g, a, v); rellTilt(g, a, v, ctx.f); },
      cast(g, a, sk, hits) { hits.forEach(q => rellShred(g, a, q)); },
      as(a, A, v) { return K.st(a).form === 'D' ? v * 1.2 : v; },   // 내린 상태: 공속 20%
    },
    Q: { shape: 'line', r: 600, w: 150, form: '*', ct: .35, self: [{ dash: 'target', d: .7, gap: 1.2 }],
      fx: [{ call(g, c, q) { if (q.sh) q.sh = null; } }, { dmg: 'Q' }, { cc: 'stun', dur: .65 }, { call(g, c, q) { rellTilt(g, c.a, q, c.f); } }] },
    // W 내려찍기 (탄 상태): 지점으로 도약 · 보호막 · 기절 0.8 + 띄움 0.4 → 내린 상태 (방어 · 마저 15%)
    W: { shape: 'circle', r: 400, rad: 200, hit: 'sure', use: ['engage'],
      self: [{ shield: { b: [20, 40, 60, 80, 100], r: [[[13, 13, 13, 13, 13], 'hp']] }, dur: 10 }, { dash: 'point', d: 400 / 150 + .5 }, { form: 'D' },
        { buff: 'arm', v: .15, dur: 999, id: 'rellD' }, { buff: 'mr', v: .15, dur: 999, id: 'rellDm' }],
      fx: [{ dmg: 'W' }, { cc: 'stun', dur: .8 }, { cc: 'knockup', dur: .4 }] },
    // W2 올라타기 (내린 상태): 이동 속도 · 다음 평타가 돌진해 추가 마법 피해 + 기절 0.6 + 밀침
    W2: { shape: 'self', kind: 'self', hit: 'sure', rk: 'W', cd: 10, fx: [],
      self: [{ form: '' }, { call(g, c) { K.clear(c.a, x => x.id === 'rellD' || x.id === 'rellDm'); } }, { buff: 'ms', v: .3, dur: 2 },
        { next: { n: 1, dur: 3.5, add: 'W2', fx: [{ cc: 'stun', dur: .6 }, { move: 'away', d: 1 }] } }, { call(g, c) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }],
      when(g, f, a, foes) { const n = closest(foes, a); if (!n) return null; return D(n, a) < 3.5 ? { v: .3, tg: a, to: [...a.pos] } : D(n, a) > 6 ? { v: .1, tg: a, to: [...a.pos] } : null; } },
    E: { shape: 'ally', r: 1200, hit: 'sure', kind: 'ally', to: 'ally', form: '*', use: ['buff'], v: .25, fx: [],
      self: [{ buff: 'ms', v: .25, dur: 3 }, { buff: 'ms', v: .25, dur: 3, to: 'ally' }, { call(g, c) { K.st(c.a).rellE = K.t(g) + 5; } }] },
    // R 자기장 폭풍: 주변 적 끌어당김 → 2초 동안 0.25초마다 피해 + 끌어당김 (근사: 지역은 1초마다)
    R: { shape: 'self', rad: 400, hit: 'sure', kind: 'init', form: '*', use: ['engage'],
      fx: [{ cc: 'pull', dur: .5, d: 1.5 }, { dmg: 'R', x: .25 }],
      after: [{ zone: { rad: 400, dur: 2, every: 1, at: 'self', follow: 1, fx: [{ dmg: 'R', x: .375 }, { move: 'toward', d: .8 }] } }],
      bonus(g, a, tg, hits) { return hits.length >= 2 ? .06 * hits.length : 0; } },
  });

  // 레나타: 패시브 영향력(평타 표식 · 아군이 터뜨림) · Q 악수(속박 → 다시 쓰면 던지기) · W 긴급 구제(공속 · 이속, 죽을 피해에 되살아나 불타기) · E 충성 프로그램(적 피해 · 둔화 / 아군 보호막) · R 적대적 인수(광폭화)
  const levD = (a, q) => (L(a, .01, .02) + .02 * K.stat(a).ap / 100) * Sim3.maxHP(q);
  const renBail = (g, c) => {
    const q = K.who(g, c, 'ally')[0]; if (!q || q.dead) return;
    const t = K.t(g), r = rk(c.a, 'W'), f0 = c.f;
    K.add(g, q, 'as', .075 + .075 * r, 5, c.a, { id: 'renWas' }); K.add(g, q, 'ms', .11 + .04 * r, 5, c.a, { id: 'renWms' });
    K.add(g, q, 'revive', 1, 5, c.a, { id: 'renW' });
    const k = K.st(q); k.renB = 0;
    // 되살아났는지 0.25초마다 확인 → 엔진 부활의 정지 · 지정 불가를 풀고, 최대 체력 10%씩 0.264초마다 불탄다 (근사: 처치 관여로 시간 초기화는 생략)
    for (let i = 1; i <= 20; i++) K.later(g, t + i * .25, () => {
      if (q.dead || k.renB) return; const t2 = K.t(g);
      if (k.st.some(x => x.id === 'renW' && x.type === 'revive' && x.until > t2)) return;
      if (!k.st.some(x => x.type === 'stasis' && x.until > t2)) return;
      k.renB = 1; K.clear(q, x => (x.type === 'stasis' && String(x.id).startsWith('rev:')) || x.id === q.c + ':stasis' || x.id === q.c + ':untarget'); q.stasis = 0;
      const burn = () => {
        if (q.dead) return; q.hp -= .095;
        if (q.hp <= .02) { q.hp = .02; const kl = g.pl.filter(x => x.side !== q.side && !x.dead).sort((x, y) => D(x, q) - D(y, q))[0]; Sim3.deal(g, kl || c.a, q, 1, g.fights.find(x => x.mem.has(q)) || f0, { tag: 'skill:W' }); return; }
        K.later(g, K.t(g) + .25, burn);
      };
      K.later(g, t2 + .25, burn);
    });
  };
  const renBerserk = (g, c, q) => {
    const t = K.t(g), dur = [1.25, 1.75, 2.25][rk(c.a, 'R') - 1];
    // 광폭화: 공속 100% 늘어 가장 가까운 자기 편을 친다 (0.5초마다 평타 몫) — 레나타의 R 피해로 센다
    for (let s = .5; s <= dur + 1e-6; s += .5) K.later(g, t + s, () => {
      if (q.dead) return; const al = g.pl.filter(x => x.side === q.side && x !== q && !x.dead && D(x, q) < q.rng + 1.5).sort((x, y) => D(x, q) - D(y, q))[0]; if (!al) return;
      const Q = CStats.now(q); if (Q) K.hurt(g, c.a, al, { p: Q.ad * Math.min(2.5, Q.as * 2) * .5 }, null, 'skill:R', { auto: true });
    });
  };
  K.def('Renata', {
    P: {
      hit(g, a, v, ctx) { const k = K.st(a); if (k.lev && k.lev !== v) K.takeMark(k.lev, 'lev', a); if (!K.mark(v, 'lev', a)) ctx.r.m += levD(a, v); K.addMark(g, a, v, 'lev', 1, 1, 6); k.lev = v; },
      // 아군이 표식 대상을 치면 터진다. 근사: 1초마다 그 대상을 치고 있는 아군이 있으면 터뜨린다
      tick(g, a) {
        for (const q of g.pl) {
          if (q.side === a.side || q.dead || !K.mark(q, 'lev', a)) continue;
          if (g.pl.some(x => x.side === a.side && x !== a && !x.dead && x.hitTo === q && D(x, q) <= x.rng + 1.5)) { K.takeMark(q, 'lev', a); K.hurt(g, a, q, { m: levD(a, q) }, null, 'skill:P'); }
        }
      },
    },
    Q: { win: 1, stages: [
      { shape: 'line', r: 900, w: 140, spd: 1450, stop: 1, fx: [{ dmg: 'Q' }, { cc: 'root', dur: 1 }, { call(g, c, q) { K.st(c.a).hk = { q, until: K.t(g) + 1 }; } }] },
      // 다시 쓰기: 묶인 대상을 우리 편 쪽으로 던진다 — 지나는 적 피해 + 기절 0.5초
      { shape: 'self', kind: 'self', hit: 'sure', gap: .5,
        hits(a, to, tg) { const h = K.st(a).hk; return h && h.q === tg && h.until > K.t(K.g) && !tg.dead ? [tg] : []; },
        fx: [{ move: 'ally', d: 3.3, coll: [{ dmg: 'Q' }, { cc: 'stun', dur: .5 }] }],
        when(g, f, a) { const h = K.st(a).hk; if (!h || h.until <= K.t(g) || h.q.dead) return null; return { v: .25, tg: h.q, to: [...h.q.pos], hits: [h.q] }; } },
    ] },
    W: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally', use: ['save'], saveHp: .3, fx: [], self: [{ call: renBail }] },
    E: { shape: 'line', r: 800, w: 220, spd: 1450, fx: [{ dmg: 'E' }, { slow: .3, dur: 2 }],
      after: [{ call(g, c) { const a = c.a, v = [50, 65, 80, 95, 110][rk(a, 'E') - 1] + .5 * K.stat(a).ap; Sim.alive(g, a.side).filter(x => x === a || Sim3.seg(a.pos, c.to, x.pos) < 1.6 || D(x, a) < 2.2).forEach(x => Sim3.addShield(g, x, v / Sim3.maxHP(x), 3)); } }] },
    // R 적대적 인수: 광폭화 1.25/1.75/2.25초. 근사: 도발(스스로 행동 못 함) + 0.5초마다 자기 편을 친다
    R: { shape: 'line', r: 2000, w: 500, spd: 650, use: ['engage'],
      fx: [{ cc: 'taunt', dur: 1, durF: (g, c) => [1.25, 1.75, 2.25][rk(c.a, 'R') - 1] }, { call(g, c, q) { renBerserk(g, c, q); } }],
      bonus(g, a, tg, hits) { return hits.length >= 2 ? .1 * hits.length : -.1; } },
  });

  // 레넥톤: 분노(평타 5 · 스킬 적중) — 50 이상이면 다음 기본 스킬 강화 · Q 회복 베기 · W 기절 (강화: 3타 · 보호막 파괴 · 1.5초) · E 자르고(맞히면) 토막내기(강화: 추가 피해 · 방어구 감소) · R 지배자의 분노(체력 · 주변 피해 · 분노)
  const rnF = (a, n) => { const k = K.st(a); k.res = Math.min(100, k.res + n * (a.hp < .5 ? 1.5 : 1)); };
  const rnEmp = { call(g, c) { c.emp = K.st(c.a).res >= 50; } };
  const rnHits = (a, to, tg, foes) => { const e = aheadP(a, to, 3); return foes.filter(q => Sim3.seg(a.pos, e, q.pos) < 1.2); };
  K.def('Renekton', {
    resMax: 100,
    dm: {
      QE: { t: 'p', b: [90, 135, 180, 225, 270], r: [[[140, 140, 140, 140, 140], 'bad']] },
      EE: { t: 'p', b: [30, 45, 60, 75, 90], r: [[[45, 45, 45, 45, 45], 'bad']] },
    },
    P: {
      hit(g, a) { rnF(a, 5); },
      cast(g, a, sk, hits, ctx) {
        const k = K.st(a); if (ctx.emp) { k.res = Math.max(0, k.res - 50); return; }   // 강화 스킬은 분노를 만들지 않는다
        if ('QE'.includes(sk.key)) rnF(a, Math.min(30, 10 * hits.length)); if (sk.key === 'W' && hits.length) rnF(a, 10);
      },
      tick(g, a) { const k = K.st(a); if (!g.fights.some(f => f.mem.has(a))) k.res = Math.max(0, k.res - 4); else if (K.is(a, 'renR', K.t(g))) rnF(a, 5); },
    },
    Q: { shape: 'self', rad: 325, hit: 'sure', self: [rnEmp],
      fx: [{ dmg: 'Q', if: (g, c) => !c.emp }, { dmg: 'QE', rk: 'Q', if: (g, c) => c.emp, ifEst: false }],
      after: [{ call(g, c) { const a = c.a, r = rk(a, 'Q'), n = c.hits.length; if (!n) return; let h = (4 + 8 * r + .17 * K.stat(a).bonusAD) * n, cap = 25 + 25 * r; if (c.emp) { h *= 3; cap *= 4; } Sim3.heal(g, a, Math.min(h, cap)); } }] },
    // W 약자 사냥: 근사 — 다음 평타(2타) 대신 바로 대상에게
    W: { shape: 'target', r: 250, hit: 'sure', self: [rnEmp],
      fx: [{ if: (g, c) => c.emp, call(g, c, q) { q.sh = null; } }, { dmg: 'W', xf: (g, c) => (c.emp ? 1.5 : 1) }, { cc: 'stun', dur: .75, durF: (g, c) => (c.emp ? 2 : 1) }],
      after: [{ call(g, c) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] },
    E: { win: 4, stages: [
      { shape: 'line', r: 450, w: 200, hit: 'sure', kind: 'dash', hits: rnHits,
        self: [{ call(g, c) { ahead(g, c.a, c.to, 3); } }], fx: [{ dmg: 'E' }],
        after: [{ call(g, c) { K.st(c.a).slice = c.hits.length ? K.t(g) + 4 : 0; } }] },
      { shape: 'line', r: 450, w: 200, hit: 'sure', kind: 'dash', gap: .5, hits: rnHits,
        self: [rnEmp, { call(g, c) { if (c.tg && c.tg !== c.a) ahead(g, c.a, c.to, 3); } }],
        fx: [{ dmg: 'E' }, { if: (g, c) => c.emp, ifEst: false, dmg: 'EE', rk: 'E' }, { if: (g, c) => c.emp, debuff: 'arm', v: (g, c) => -(.225 + .025 * rk(c.a, 'E')), dur: 4, id: 'renEarm' }],
        // 토막내기는 자르기가 맞았을 때만. 체력이 낮으면 빠지는 데 쓴다
        when(g, f, a, foes) { if (!(K.st(a).slice > K.t(g))) return null; if (a.hp < .3 && near(foes, a, 4).length) return { v: .35, esc: true, to: Sim.toward(a.pos, a.side, 3), tg: a, hits: [] }; return {}; } },
    ] },
    // R 지배자의 분노: 15초 — 추가 체력(근사: 같은 양의 보호막) · 분노 20 + 초당 5 · 주변 0.5초마다 마법 피해 (근사: 지역은 1초마다 두 번 몫)
    R: { shape: 'self', rad: 375, hit: 'sure', kind: 'self', fx: [],
      self: [{ call(g, c) { const a = c.a; Sim3.addShield(g, a, [300, 500, 700][rk(a, 'R') - 1] / Sim3.maxHP(a), 15); rnF(a, 20); } }, { buff: 'renR', v: 1, dur: 15 },
        { zone: { rad: 375, dur: 15, every: 1, at: 'self', follow: 1, fx: [{ dmg: 'R', x: 1 / 15 }] } }],
      when(g, f, a, foes) { const n = near(foes, a, 4).length; return n && (f.size >= 4 || a.hp < .6) ? { v: .4 + n * .05, tg: a, to: [...a.pos] } : null; } },
  });

  // 렝가: 사나움(기본 스킬 1, 4면 다음 기본 스킬 강화 + 이동 속도) · 덤불 · 은신 도약 · 전리품(처치한 챔피언 수 → 추가 공격력) · Q 흉포함 · W 전투의 포효(회색 체력 회복, 강화: 정화) · E 올가미(강화: 속박) · R 사냥의 전율(이동 속도 · 위장 · 다음 평타)
  const rgFer = a => K.st(a).res >= 4;
  const rgEmp = { call(g, c) { c.emp = rgFer(c.a); } };
  const rgLeap = (g, a, foes) => { const n = closest(foes.filter(q => D(q, a) < 725 / 150 + 1), a); if (!n) return; Sim3.moveToward(g, a, n.pos, Math.max(0, D(n, a) - .7)); };
  K.def('Rengar', {
    resMax: 4,
    P: {
      cast(g, a, sk, hits, ctx) { if (!'QWE'.includes(sk.key)) return; const k = K.st(a); if (ctx.emp) { k.res = 0; K.add(g, a, 'ms', L(a, .3, .5), 1.5, a, { id: 'rgFer' }); } else k.res = Math.min(4, k.res + 1); },
      take(g, src, v, ctx) { const k = K.st(v), t = K.t(g); (k.gr ||= []).push([t, ctx.fr]); if (k.gr.length > 12) k.gr = k.gr.filter(x => t - x[0] < 1.5); },
      kill(g, a, v) { (K.st(a).tro ||= new Set()).add(v.c); },
      // 싸움 시작: 전리품 공격력 · 덤불(근사: 45%) 또는 R 위장이면 가까운 적에게 도약 (+사나움 1)
      fight(g, a, f) {
        const k = K.st(a), n = Math.min(6, (k.tro || new Set()).size), A = CStats.now(a), t = K.t(g);
        if (n && A) K.add(g, a, 'adF', A.bonusAD * n * n / 100, 999, a, { id: 'rgTro' });
        if (K.is(a, 'rgR', t) || g.r() < .45) { const foes = g.pl.filter(q => q.side !== a.side && !q.dead && f.mem.has(q)); const p0 = [...a.pos]; rgLeap(g, a, foes); if (Sim.dist(p0, a.pos) > .3) k.res = Math.min(4, k.res + 1); }
      },
      tick(g, a) { if (!g.fights.some(f => f.mem.has(a))) K.st(a).res = 0; },   // 10초 동안 싸우지 않으면 사나움이 사라진다 (근사: 싸움 밖이면)
      hit(g, a) { const t = K.t(g); if (K.is(a, 'rgR', t)) K.clear(a, x => x.id === 'rgRu'); },
    },
    // Q 흉포함: 다음 평타 2번 공속 40% · 첫 평타 추가 피해 (강화: 30~235 + 30% AD, 공속 50~101% 5초)
    Q: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
      self: [rgEmp, { buff: 'as', v: .4, dur: 3 }, { if: (g, c) => c.emp, buff: 'as', v: (g, c) => L(c.a, .5, 1.01), dur: 5, id: 'rgQe' },
        { call(g, c) { const a = c.a, emp = c.emp; K.st(a).next.push({ n: 1, until: K.t(g) + 3, key: 'Q', fx: [{ call(g2, c2, q) { const d = emp ? { p: L(a, 30, 235) + .3 * K.stat(a).ad } : K.amt(a, 'Q', q); K.hurt(g2, a, q, d, c2.f, 'skill:Q'); } }] }); } },
        { call(g, c) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }],
      when(g, f, a, foes) { return near(foes, a, a.rng + 1.5).length ? { v: rgFer(a) ? .38 : .3, tg: a, to: [...a.pos] } : null; } },
    W: { shape: 'self', rad: 450, hit: 'sure',
      self: [rgEmp, { call(g, c) {
        const a = c.a, k = K.st(a), t = K.t(g), grey = (k.gr || []).filter(x => t - x[0] < 1.5).reduce((s, x) => s + x[1], 0) * .5; k.gr = [];
        if (grey > 0) Sim3.heal(g, a, grey * Sim3.maxHP(a));
        if (c.emp) { K.clear(a, x => ['root', 'silence', 'blind', 'disarm', 'ground', 'ms'].includes(x.type) && x.src && x.src.side !== a.side); a.slow = 0; }   // 강화: 상태이상 정화
      } }],
      fx: [{ dmg: 'W', if: (g, c) => !c.emp }, { if: (g, c) => c.emp, ifEst: false, call(g, c, q) { K.hurt(g, c.a, q, { m: L(c.a, 50, 220) + .8 * K.stat(c.a).ap }, c.f, 'skill:W'); } }],
      bonus(g, a) { return rgFer(a) && (a.hp < .45 || (a.slow || 0) > g.t) ? .3 : rgFer(a) ? -.1 : 0; } },
    E: { shape: 'line', r: 1000, w: 140, spd: 1500, stop: 1, self: [rgEmp],
      fx: [{ dmg: 'E', if: (g, c) => !c.emp }, { if: (g, c) => c.emp, ifEst: false, call(g, c, q) { hurtP(g, c, q, L(c.a, 50, 305) + .8 * K.stat(c.a).bonusAD, 'E'); } },
        { if: (g, c) => !c.emp, debuff: 'ms', v: (g, c) => -(.15 + .15 * rk(c.a, 'E')), dur: 1.75, id: 'rgEs' }, { if: (g, c) => c.emp, cc: 'root', dur: 1.75 }],
      bonus(g, a, tg) { return rgFer(a) && !((tg.cc || 0) > g.t) ? .15 : 0; } },
    // R 사냥의 전율: 이동 속도 40~60% · 위장 (근사: 1초 대상 지정 불가) · 1초 뒤 가까운 적에게 도약 · 다음 평타 100% AD 추가 + 방어력 감소 4초
    R: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
      self: [{ buff: 'ms', v: (g, c) => .3 + .1 * rk(c.a, 'R'), dur: 6, id: 'rgRm' }, { buff: 'rgR', v: 1, dur: 12 }, { buff: 'untarget', v: 1, dur: 1, id: 'rgRu' },
        { delay: 1, call(g, c) { rgLeap(g, c.a, g.pl.filter(q => q.side !== c.a.side && !q.dead && (!c.f || c.f.mem.has(q)))); } },
        { next: { n: 1, dur: 12, fx: [{ call(g, c, q) { hurtP(g, c, q, K.stat(c.a).ad, 'R'); K.add(g, q, 'armF', -(10 + 5 * rk(c.a, 'R')), 4, c.a, { id: 'rgRarm' }); K.clear(c.a, x => x.type === 'rgR' || x.id === 'rgRu'); } }] } }],
      when(g, f, a, foes) { const n = closest(foes, a), d = n ? D(n, a) : 99; if (d > 3 && d < 16) return { v: .5, tg: a, to: [...a.pos] }; return f.size >= 4 && d < 5 && g.t - f.t0 < 2 ? { v: .35, tg: a, to: [...a.pos] } : null; } },
  });

  // 리븐: 패시브 룬 검(스킬마다 충전 → 평타 추가 피해) · Q 날개 꺾기 3번(3번째 띄움) · W 기 폭발 기절 · E 용맹(보호막 돌진) · R 추방자의 검(공격력 · 범위) → 바람 가르기(잃은 체력 비례)
  const rivR = a => K.is(a, 'rivR', K.t(K.g));
  const rivQ = i => ({ shape: 'circle', r: 275, rad: i === 2 ? 250 : 200, hit: 'sure', gap: .3125,
    hits(a, to, tg, foes) { const m = rivR(a) ? 1.3 : 1; return D(tg, a) < 275 / 150 + 1.6 ? foes.filter(q => Sim.dist(q.pos, tg.pos) < (i === 2 ? 250 : 200) / 150 * m + .8) : []; },
    self: [{ dash: 'target', d: 1.5, gap: .8 }],
    fx: i === 2 ? [{ dmg: 'Q', x: 1 / 3 }, { move: 'away', d: .5, up: .75 }] : [{ dmg: 'Q', x: 1 / 3 }],
    after: [{ call(g, c) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] });
  K.def('Riven', {
    dm: { R2: { t: 'p', b: [100, 150, 200], r: [[[60, 60, 60], 'bad']] } },
    P: {
      cast(g, a) { K.addStk(g, a, 'rc', 1, 3, 6); },
      hit(g, a, v, ctx) { if (K.stk(a, 'rc') > 0) { K.addStk(g, a, 'rc', -1, 3, 6); ctx.r.p += L(a, .3, .5) * ctx.A.ad; } },
    },
    Q: { win: 4, stages: [rivQ(0), rivQ(1), rivQ(2)] },
    W: { shape: 'self', rad: 260, hit: 'sure', hits(a, to, tg, foes) { const R = (rivR(a) ? 325 : 260) / 150 + .8; return foes.filter(q => D(q, a) < R); }, fx: [{ dmg: 'W' }, { cc: 'stun', dur: .75 }] },
    E: { shape: 'target', r: 450, hit: 'sure', kind: 'dash', fx: [], use: ['fled'],
      self: [{ shield: { b: [70, 95, 120, 145, 170], r: [[[110, 110, 110, 110, 110], 'bad']] }, dur: 1.5 }, { call(g, c) { if (c.tg && c.tg !== c.a) Sim3.moveToward(g, c.a, c.tg.pos, Math.min(250 / 150, Math.max(0, D(c.tg, c.a) - .8))); } }],
      when(g, f, a, foes) {
        const n = closest(foes, a); if (!n) return null; const d = D(n, a), inc = Sim3.incoming(g, a, foes);
        if ((a.hp < .3 || a.fled === f.id) && d < 4) return { v: .35, esc: true, tg: a, to: Sim.toward(a.pos, a.side, 250 / 150), hits: [] };
        if (a.fled === f.id) return null;
        if (d > 2 && d < (250 + 275) / 150 + 1.5) return { v: .25, tg: n, to: [...n.pos] };   // 붙기 (E → Q)
        if (inc > .04) return { v: .2 + inc * 2, tg: n, to: [...n.pos] };   // 맞받아치기 보호막
        return null;
      } },
    R: { win: 15, cdFirst: 1, stages: [
      { shape: 'self', kind: 'self', hit: 'sure', fx: [], need0: .1, self: [{ buff: 'rivR', v: 1, dur: 15 }, { buff: 'ad', v: .25, dur: 15, id: 'rivRad' }],
        when(g, f, a, foes) { const n = near(foes, a, 4).length; return n && (f.size >= 3 || foes.some(q => q.hp < .5)) ? { v: .5, tg: a, to: [...a.pos] } : null; } },
      // 바람 가르기: 잃은 체력 비례 0~200% (75% 잃으면 최대)
      { shape: 'cone', r: 1100, ang: 50, spd: 1600, gap: .5, need0: .1,
        fx: [{ dmg: 'R2', rk: 'R', est: 0, xf: (g, c, q) => 1 + 2 * Math.min(1, (1 - q.hp) / .75) }],
        dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R2', q, 'R')) * (1 + 2 * Math.min(1, (1 - q.hp) / .75)); },
        when(g, f, a, foes) { const re = K.st(a).re.R; if (re && re.until - K.t(g) < 1.5) return {}; return foes.some(q => D(q, a) < 8 && q.hp < .4) ? {} : null; } },
    ] },
  });

  // 럼블: 열기(기본 스킬 20) — 50 이상 위험 구역(기본 스킬 50% 강화) · 150 과열(4초 스킬 못 씀, 평타 강화 · 공속) · Q 화염방사 3초 · W 보호막 · E 작살 2충전(마저 감소 · 둔화 중첩) · R 이퀄라이저(불바다)
  const rumOH = a => (K.st(a).oh || 0) > K.t(K.g);
  const rumHot = { call(g, c) { c.dz = K.st(c.a).res >= 50 && !rumOH(c.a) ? 1.5 : 1; } };
  K.def('Rumble', {
    resMax: 150,
    P: {
      cast(g, a, sk) { const k = K.st(a), t = K.t(g); k.hAt = t; if (sk.key === 'R') return; k.res = Math.min(150, k.res + 20); if (k.res >= 150) { k.oh = t + 4; K.add(g, a, 'as', L(a, .5, 1.3), 4, a, { id: 'rumOH' }); } },
      tick(g, a) { const k = K.st(a), t = K.t(g); if (k.oh) { if (t >= k.oh) { k.oh = 0; k.res = 0; } else k.res = Math.max(0, k.res - 37.5); return; } if (t - (k.hAt ?? -99) > 4) k.res = Math.max(0, k.res - 10); },
      hit(g, a, v, ctx) { if (rumOH(a)) ctx.r.m += L(a, 5, 40) + .25 * ctx.A.ap + .05 * Sim3.maxHP(v); },
    },
    // Q 화염방사: 3초 동안 앞 부채꼴 (근사: 럼블 둘레 · 1초마다)
    Q: { shape: 'self', kind: 'self', hit: 'sure', need: a => !rumOH(a), fx: [],
      self: [rumHot, { zone: { rad: 500, dur: 3, every: 1, at: 'self', follow: 1, fx: [{ dmg: 'Q', x: 1 / 3, xf: (g, c) => c.dz }] } }],
      when(g, f, a, foes) { const n = near(foes, a, 3.3).length; return n ? { v: .3 + n * .08, tg: a, to: [...a.pos] } : null; } },
    W: { shape: 'self', kind: 'self', hit: 'sure', need: a => !rumOH(a), fx: [], use: ['buff'], v: .25,
      self: [rumHot, { call(g, c) { const a = c.a, r = rk(a, 'W'), A = K.stat(a); Sim3.addShield(g, a, ((-5 + 30 * r) + .3 * A.ap + .04 * A.maxHP) * c.dz / A.maxHP, 1.5); K.add(g, a, 'ms', (.05 + .05 * r) * c.dz, 1.2, a, { id: 'rumW' }); } }] },
    // E 전기 작살: 2충전 (근사: 충전 6초) · 맞을 때마다 마저 감소 · 둔화 중첩 (최대 2)
    E: { shape: 'line', r: 850, w: 120, spd: 2000, stop: 1, need: a => !rumOH(a), ammo: { n: 2, re: 6 }, gapA: .5, self: [rumHot],
      fx: [{ dmg: 'E', x: .5, xf: (g, c) => c.dz },
        { call(g, c, q) { const n = K.addMark(g, c.a, q, 'rumE', 1, 2, 4), r = rk(c.a, 'E'); K.add(g, q, 'mr', -(.08 + .02 * r) * n * c.dz, 4, c.a, { id: 'rumEmr' }); K.add(g, q, 'ms', -Math.min(.9, (.1 + .05 * r) * n * c.dz), 2, c.a, { id: 'rumEs' }); } }] },
    // R 이퀄라이저: 0.75초 뒤 불바다 4.5초 — 0.5초마다 피해 + 35% 둔화 (근사: 선 대신 둥근 지역 · 1초마다 두 번 몫)
    R: { shape: 'circle', r: 1700, rad: 450, hit: 'sure', fx: [],
      after: [{ zone: { rad: 450, dur: 5.25, first: .75, every: 1, at: 'to', fx: [{ dmg: 'R', x: 1 / 3 }, { slow: .35, dur: 1.25 }] } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .6; },
      bonus(g, a, tg, hits) { return hits.length >= 2 ? .1 * hits.length : 0; } },
  });

  // 라이즈: Q 과부하(W · E가 초기화 · 룬 2개면 이동 속도 · 흐름 대상 강화 + 번짐) · W 룬 감옥(흐름이면 속박) · E 주문 흐름(표식 · 번짐) · R 공간 왜곡(2초 뒤 주변 아군과 순간 이동)
  //  근사: 패시브(주문력 → 최대 마나)는 생략, 추가 마나 2% 계수는 최대 마나 1%로
  const ryzeFlux = (a) => (a.lvl >= 6 ? .25 + .25 * rk(a, 'R') : .25);
  K.def('Ryze', {
    dm: {
      Q: { t: 'm', b: [75, 95, 115, 135, 155], r: [[[55, 55, 55, 55, 55], 'ap'], [[1, 1, 1, 1, 1], 'mp']] },
      W: { t: 'm', b: [60, 90, 120, 150, 180], r: [[[70, 70, 70, 70, 70], 'ap'], [[2, 2, 2, 2, 2], 'mp']] },
      E: { t: 'm', b: [60, 90, 120, 150, 180], r: [[[50, 50, 50, 50, 50], 'ap'], [[1, 1, 1, 1, 1], 'mp']] },
    },
    P: { cast(g, a, sk) { if (sk.key === 'W' || sk.key === 'E') { a.cd2.Q = K.t(g); K.addStk(g, a, 'rune', 1, 2, 4); } } },
    Q: { shape: 'line', r: 1000, w: 110, spd: 1700, stop: 1,
      hits(a, to, tg, foes) { const h = firstOn(a, to, foes, 1000, 110, 0).slice(0, 1); if (!h.length) return []; return K.mark(h[0], 'flux', a) ? [h[0], ...foes.filter(q => q !== h[0] && !q.dead && K.mark(q, 'flux', a) && Sim.dist(q.pos, h[0].pos) < 4)] : h; },
      fx: [{ dmg: 'Q', xf: (g, c, q) => (K.mark(q, 'flux', c.a) ? 1 + ryzeFlux(c.a) : 1) }, { call(g, c, q) { K.takeMark(q, 'flux', c.a); } }],
      after: [{ call(g, c) { if (K.stk(c.a, 'rune') >= 2) K.add(g, c.a, 'ms', .24 + .04 * rk(c.a, 'Q'), 2, c.a, { id: 'ryQ' }); K.st(c.a).stk.rune = { n: 0 }; } }],
      bonus(g, a, tg) { return K.mark(tg, 'flux', a) ? .05 : 0; } },
    W: { shape: 'target', r: 550, hit: 'sure',
      fx: [{ dmg: 'W' }, { if: (g, c, q) => !!K.mark(q, 'flux', c.a), cc: 'root', dur: 1.5 }, { if: (g, c, q) => !K.mark(q, 'flux', c.a), slow: .5, dur: 1.5 }, { call(g, c, q) { K.takeMark(q, 'flux', c.a); } }],
      bonus(g, a, tg) { return K.mark(tg, 'flux', a) ? .1 : -.05; } },
    E: { shape: 'target', r: 550, spd: 4000, hit: 'sure',
      fx: [{ dmg: 'E' }, { call(g, c, q) { const R = K.mark(q, 'flux', c.a) ? 3.5 : 350 / 150 + .5; [q, ...(c.foes || []).filter(x => x !== q && !x.dead && Sim.dist(x.pos, q.pos) < R)].forEach(x => K.addMark(g, c.a, x, 'flux', 1, 1, 4)); } }] },
    // R 공간 왜곡: 2초 뒤 발밑 차원문 안의 라이즈와 아군이 지점으로 (0.75초 속박 · 침묵 · 무장 해제 · 지정 불가). 싸움 안에서는 져 가는 싸움에서 빼내기
    R: { shape: 'point', r: 1000, hit: 'sure', kind: 'self', fx: [],
      self: [{ call(g, c) {
        const a = c.a, from = [...a.pos], to = [...c.to], t = K.t(g);
        K.later(g, t + 2, () => {
          if (a.dead || (a.cc || 0) > K.t(g)) return;   // 끊기면 취소
          Sim.alive(g, a.side).filter(x => Sim.dist(x.pos, from) < 250 / 150 + 1).forEach(x => { Sim3.move(g, x, to); for (const ty of ['root', 'silence', 'disarm', 'untarget']) K.add(g, x, ty, 1, .75, a, { id: 'ryR' + ty }); });
        });
      } }],
      when(g, f, a, foes, us) {
        const th = near(foes, a, 5).length; if (!th) return null;
        const hpU = us.reduce((s, x) => s + x.hp, 0), hpF = foes.reduce((s, x) => s + x.hp, 0);
        if (a.hp < .4 || (us.length >= 2 && hpU < hpF * .6)) return { v: .5, tg: a, to: Sim.toward(a.pos, a.side, 1000 / 150) };
        return null;
      } },
  });
})();
