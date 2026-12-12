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
  // ---------- 공통 도우미 (K · L 묶음) ----------
  const stkN = (a, n) => { const s = K.st(a).stk[n]; return s && (!s.until || s.until > K.t(K.g || { t: 0 })) ? s.n : 0; };
  const RK = (a, k, arr) => arr[Math.min(arr.length, Sim3.rank(a, k)) - 1];
  const inFight = (g, a) => !!g && g.fights.some(f => f.mem.has(a));
  const fOf = (g, q) => g.fights.find(f => f.mem.has(q));
  const foesOf = (g, a) => g.pl.filter(q => q.side !== a.side && !q.dead && !q.recall);
  const hurtX = (g, a, q, ref, key, x = 1, tag) => K.hurt(g, a, q, K.scale(K.amt(a, ref, q, key), x), fOf(g, q), tag || 'skill:' + key[0]);
  const bAS = a => { const A = CStats.now(a), b = CStats.of(a.c); return A && b ? Math.max(0, A.as / (b.as || .65) - 1) : 0; };
  const lineHits = (a, to, r, w, foes) => { const end = Sim3.past(a.pos, to, r / 150); return foes.filter(q => Sim3.seg(a.pos, end, q.pos) < w / 300 + .8).sort((x, y) => D(x, a) - D(y, a)); };
  const atkReset = { call(g, c) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } };
  // 죽음 유예 (카서스 · 코그모 패시브): 죽을 피해를 받으면 dur초 동안 무적 · 대상 지정 불가, 끝나면 그 피해를 준 쪽 처치로 죽는다
  const zombie = (g, v, src, ctx, dur, lock, end) => {
    const k = K.st(v), t = K.t(g); if (k.zomb || ctx.fr < v.hp || !src || src.side === v.side) return false;
    k.zomb = 1; ctx.fr = Math.max(0, v.hp - .01);
    for (const ty of ['invuln', 'untarget', 'nodie', 'unstop', ...lock]) K.add(g, v, ty, 1, dur, v, { id: 'zomb:' + ty });
    K.later(g, t + dur, () => { if (v.dead) return; if (end) end(); K.clear(v, x => x.id && x.id.startsWith('zomb:')); Sim3.deal(g, src, v, v.hp + .01, fOf(g, v), { tag: 'skill:P' }); });
    return true;
  };

  // 크산테: 패시브 표식(평타가 터뜨림) · Q 2중첩 → 끌어당겨 기절 · W 막으며 돌진 · E 보호막 돌진(아군에게도) · R 날려 보내고 총공세(체력 상한 65% · 방어 → 공격)
  const resB = a => { const A = CStats.now(a), b = CStats.of(a.c), G = CStats.grow(a.lvl); return { arm: Math.max(0, A.arm - (b.arm + b.armL * G)), mr: Math.max(0, A.mr - (b.mr + b.mrL * G)) }; };
  const ksAll = a => !!K.g && K.is(a, 'ksAll', K.t(K.g));
  const ksPct = a => { const r = resB(a); return (1 + (r.arm + r.mr) / 100) / 100; };
  const ksM = { call(g, c, q) { K.addMark(g, c.a, q, 'ksM', 1, 1, 4); } };
  const ksSh = { b: [80, 120, 160, 200, 240], r: [[[15], 'bhp']] };
  K.def('KSante', {
    dm: { W2: { t: 't', b: [36, 60, 84, 108, 132], r: [[[6.4], 'tmax', { barm: 1.6, bmr: 1.6 }]] } },   // 총공세 W 추가 고정 피해 (최대 충전)
    P: {
      hit(g, a, v, ctx) { const V = CStats.now(v); if (K.mark(v, 'ksM', a)) { K.takeMark(v, 'ksM', a); ctx.r.p += 12 + L(a, .01, .02) * V.maxHP; } if (ksAll(a)) ctx.r.p += ksPct(a) * V.maxHP; },
      cast(g, a, sk, hits) { if (ksAll(a) && hits[0] && sk.key[0] !== 'R') K.hurt(g, a, hits[0], { p: ksPct(a) * CStats.now(hits[0]).maxHP }, fOf(g, hits[0]), 'skill:P'); },
      deal(g, a, v, ctx) { if (ksAll(a) && !a.dead) Sim3.heal(g, a, ctx.fr * CStats.now(v).maxHP * .2); },   // 총공세 모든 피해 흡혈 20%
      tick(g, a) { if (ksAll(a)) a.hp = Math.min(a.hp, .65); },
    },
    // Q 은토포 강타: 맞히면 중첩(6초, 2개) → 다음 Q는 충격파(끌어당김 + 0.8초 기절). 재사용 대기는 추가 방어 · 마저로 줄고(가속 무시), 총공세면 33% 더
    Q: { cdFix: 1, ct: .4, cd(a) { const r = resB(a), c = Math.max(2, 3.5 - .0125 * Math.min(120, r.arm + r.mr)); return ksAll(a) ? Math.max(1.33, c * .67) : c; },
      modes: {
        n: { shape: 'line', r: 465, w: 150, need: a => stkN(a, 'ksq') < 2, fx: [{ dmg: 'Q' }, { slow: .8, dur: .5 }, ksM], after: [{ stack: 'ksq', n: 1, max: 2, dur: 6, if: (g, c) => c.hits.length > 0 }, atkReset] },
        wave: { shape: 'line', r: 800, w: 150, spd: 1800, need: a => stkN(a, 'ksq') >= 2,
          fx: [{ dmg: 'Q' }, { cc: 'pull', dur: .65, d: 2 }, { cc: 'stun', dur: .8, delay: .5 }, ksM], after: [{ call(g, c) { K.st(c.a).stk.ksq = { n: 0 }; } }, atkReset] },
      } },
    // W 길잡이: 0.4~1초 모으며 피해 감소 30%(총공세 75%) · 밀려나지 않음 → 돌진하며 피해 · 함께 밀고 기절 (총공세: 기절 대신 추가 고정 피해)
    //  근사: 충전 시간은 0.6초로 고정 (기절 1.1초 · 고정 피해 70%)
    W: { shape: 'line', r: 600, w: 200, ct: .6,
      self: [{ buff: 'dr', v: .3, dur: .75, if: (g, c) => !ksAll(c.a) }, { buff: 'dr', v: .75, dur: .75, id: 'ksW2', if: (g, c) => ksAll(c.a) }, { buff: 'unstop', v: 1, dur: .75 }, { dash: 'target', d: 4, gap: .4 }],
      fx: [{ dmg: 'W' }, { move: 'away', d: 1, if: (g, c) => !ksAll(c.a) }, { cc: 'stun', dur: 1.1, if: (g, c) => !ksAll(c.a) }, { dmg: 'W2', x: .7, if: (g, c) => ksAll(c.a) }, ksM] },
    // E 발놀림: 지점 · 아군에게 돌진 + 보호막 (아군이면 같이). 총공세면 재사용 대기 절반
    E: { cd(a, r) { const c = [10, 9.5, 9, 8.5, 8][r - 1]; return ksAll(a) ? c / 2 : c; },
      modes: {
        ally: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally', use: ['peel'], self: [{ dash: 'ally', d: 6 }, { shield: ksSh, rk: 'E', dur: 2, to: 'ally' }, { shield: ksSh, rk: 'E', dur: 2, if: (g, c) => c.ally && c.ally !== c.a }] },
        go: { shape: 'target', r: 525, hit: 'sure', kind: 'dash', fx: [], self: [{ shield: ksSh, rk: 'E', dur: 2 }, { dash: 'target', d: 3.5, gap: 1 }],
          when(g, f, a, foes) { const tg = foes.filter(q => D(q, a) > a.rng + .3 && D(q, a) < 525 / 150 + a.rng).sort((x, y) => x.hp - y.hp)[0]; return tg && a.hp > .35 ? { v: .18 + (tg.hp < .4 ? .12 : 0), tg, to: [...tg.pos] } : null; } },
      } },
    // R 총공세: 대상을 0.5초 묶고 300유닛 날려 보내며 그 뒤로 점멸 → 0.3초 기절. 뒤에 벽이 있으면 벽 너머로(띄움 + 기절 0.5초 + 추가 타격)
    //  뒤 15초 총공세: 체력 상한 65% · 추가 방어/마저 85% 잃음 · 공속 · 추가 방어구 관통 50% · 모든 피해 흡혈 20% · 기본 스킬 강화 · W 재사용 대기 초기화
    //  근사: 벽 너머로 날리기는 엔진 날리기(벽에 막히면 그 자리)로 · 추가 방어구 관통은 방어구 관통 35%로
    R: { shape: 'target', r: 350, hit: 'sure', ct: .4,
      self: [{ buff: 'unstop', v: 1, dur: .6 }],
      fx: [{ cc: 'root', dur: .5 }, { move: 'away', d: 2, wall: [{ cc: 'knockup', dur: .3 }, { dmg: 'R', x: .5 }, { cc: 'stun', dur: .5, delay: .25 }] },
        { call(g, c, q) { const a = c.a, dx = q.pos[0] - a.pos[0], dy = q.pos[1] - a.pos[1], Lh = Math.hypot(dx, dy) || 1; Sim3.move(g, a, [q.pos[0] - dx / Lh * 1.17, q.pos[1] - dy / Lh * 1.17]); } },
        { dmg: 'R', x: .5 }, { cc: 'stun', dur: .3, delay: .5 }],
      after: [{ buff: 'ksAll', v: 1, dur: 15 }, { buff: 'as', v: (g, c) => RK(c.a, 'R', [.4, .6, .8]), dur: 15 }, { buff: 'armPen', v: .35, dur: 15 },
        { buff: 'armF', v: (g, c) => -.85 * resB(c.a).arm, dur: 15 }, { buff: 'mrF', v: (g, c) => -.85 * resB(c.a).mr, dur: 15 },
        { call(g, c) { const a = c.a; a.hp = Math.min(a.hp, .65); a.mpCur = a.mpMax; a.cd2.W = K.t(g); if (stkN(a, 'ksq') >= 2) a.cd2.Q = K.t(g); K.st(a).stk.ksq = { n: 0 }; } }],
      // 붙잡기 · 딜러 끊기 + 총공세 진입 자체의 가치 (싸움 중 몸이 성할 때)
      bonus(g, a, tg) { return (Sim.isCarry(tg) ? .18 : .05) + (a.hp > .45 ? .12 : 0); } },
  });

  // 카이사: 플라즈마(평타 · W 중첩, 5번째에 잃은 체력 비례) · Q 미사일 6발(진화 12발) · W 공허추적자 · E 과충전(공속 · 진화 시 투명) · R 플라즈마 대상에게 돌진 + 보호막
  //  진화 조건(근사): Q 추가 공격력 100 · W 주문력 100 · E 추가 공속 100% (실제는 아이템 몫만)
  const kaiEvo = (a, k) => { const A = CStats.now(a); return k === 'Q' ? A.bonusAD >= 100 : k === 'W' ? A.ap >= 100 : bAS(a) >= 1; };
  const plasma = (g, a, q, n) => {
    const s = K.mark(q, 'plasma', a), A = K.stat(a); let m = L(a, 4, 24) + L(a, 1, 6) * s + A.ap * (.12 + .03 * Math.min(4, s));
    K.addMark(g, a, q, 'plasR', 1, 1, 4);
    if (s + n >= 5) { K.takeMark(q, 'plasma', a); m += (1 - q.hp) * CStats.now(q).maxHP * (.15 + .06 * A.ap / 100); } else K.addMark(g, a, q, 'plasma', n, 5, 4);
    return m;
  };
  K.def('Kaisa', {
    P: { hit(g, a, v, ctx) { ctx.r.m += plasma(g, a, v, 1); const t = K.t(g); if ((a.cd2.E || 0) > t) a.cd2.E -= .5; } },
    // Q 이케시아 폭우: 미사일이 주변 적에게 고르게 나뉜다. 한 대상에게 첫 발 100%, 다음부터 25% (데이터 값은 6발 단일 대상 합계 = 2.25발)
    Q: { shape: 'self', rad: 600, hit: 'sure',
      fx: [{ dmg: 'Q', xf: (g, c) => { const m = (kaiEvo(c.a, 'Q') ? 12 : 6) / Math.max(1, c.hits.length); return (1 + (m - 1) * .25) / 2.25; } }] },
    W: { shape: 'line', r: 3000, w: 200, spd: 1750, stop: 1, ct: .4,
      fx: [{ call(g, c, q) { K.hurt(g, c.a, q, { m: plasma(g, c.a, q, kaiEvo(c.a, 'W') ? 3 : 2) }, c.f, 'skill:W'); } }, { dmg: 'W' }],
      after: [{ if: (g, c) => c.hits.length > 0 && kaiEvo(c.a, 'W'), call(g, c) { const t = K.t(g); c.a.cd2.W = t + (c.a.cd2.W - t) * .25; } }] },
    E: { shape: 'self', kind: 'self', use: ['buff'], v: .3, ct: .8,
      self: [{ buff: 'ms', v: .6, dur: 1 }, { buff: 'untarget', v: 1, dur: .5, if: (g, c) => kaiEvo(c.a, 'E') }, { buff: 'as', v: (g, c) => RK(c.a, 'E', [.4, .5, .6, .7, .8]), dur: 4, delay: .75 }] },
    // R 사냥본능: 4초 안에 플라즈마가 묻은 적 근처로 돌진 + 보호막 · 평타 초기화. 마무리 · 딜러 물기 · (위험할 때) 자리 옮기기
    R: { shape: 'target', r: 2250, hit: 'sure', kind: 'dash', fx: [],
      self: [{ shield: { b: [70, 90, 110], r: [[[90, 135, 180], 'ad'], [[120], 'ap']] }, rk: 'R', dur: 3 },
        { call(g, c) { const tg = c.tg; if (tg) Sim3.moveToward(g, c.a, tg.pos, Math.max(0, D(tg, c.a) - Math.min(3.2, c.a.rng - .5))); } }, atkReset],
      when(g, f, a, foes) {
        const R = 2250 / 150 + 1, L2 = foes.filter(q => K.mark(q, 'plasR', a) && D(q, a) < R && D(q, a) > a.rng - .5); if (!L2.length) return null;
        const tg = L2.sort((x, y) => x.hp - y.hp)[0];
        if (tg.hp < .3 && a.hp > .25) return { v: .55, tg, to: [...tg.pos] };
        if (f.size >= 4 && Sim.isCarry(tg) && tg.hp < .6 && a.hp > .5) return { v: .4, tg, to: [...tg.pos] };
        return null;
      } },
  });

  // 칼리스타: 뽑아내기 창 중첩(평타 · Q) · Q 처치하면 중첩 옮김 · W 혼의 표식(서약자와 같은 대상을 치면 최대 체력 비례) · E 창 뽑기(처치하면 초기화) · R 서약자 끌어와 던지기(띄움)
  //  근사: 평타 중 짧은 도약(전투 태세)은 없음 · W 감시하는 혼(시야)은 쓰지 않는다 · 혼의 표식은 서약자가 같은 대상을 치고 있으면 칼리스타 평타에 (대상마다 6초에 한 번)
  const oath = (g, a) => { const k = K.st(a); if (!k.oath || k.oath.side !== a.side) k.oath = g.pl.find(q => q.side === a.side && q !== a && q.role === 'SUP') || g.pl.find(q => q.side === a.side && q !== a); return k.oath; };
  const rend = (g, a, q, n = 1) => K.addMark(g, a, q, 'rend', n, 254, 4);
  K.def('Kalista', {
    dm: { E2: { t: 'p', b: [7, 14, 21, 28, 35], r: [[[20, 25, 30, 35, 40], 'ad'], [[20], 'ap']] } },
    P: {
      init(g, a) { oath(g, a); },
      hit(g, a, v, ctx) {
        rend(g, a, v);
        const o = oath(g, a); if (!o || o.dead || D(o, a) > 1100 / 150 || D(o, v) > o.rng + 1 || K.mark(v, 'soulCd', a)) return;
        if (o.hitTo && o.hitTo !== v) return;
        K.addMark(g, a, v, 'soulCd', 1, 1, 6); const d = K.amt(a, 'W', v); if (d) ctx.r.m += d.m || 0;
      },
    },
    Q: { shape: 'line', r: 1200, w: 80, spd: 2400, stop: 1, ct: .25,
      fx: [{ call(g, c, q) {
        const n0 = K.mark(q, 'rend', c.a); hurtX(g, c.a, q, 'Q', 'Q');
        if (!q.dead) { rend(g, c.a, q); return; }
        const nx = foesOf(g, c.a).filter(x => x !== q && Sim3.seg(c.a.pos, Sim3.past(c.a.pos, q.pos, 1200 / 150), x.pos) < .9 && D(x, c.a) > D(q, c.a)).sort((x, y) => D(x, q) - D(y, q))[0];
        if (nx) rend(g, c.a, nx, n0 + 1);
      } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'Q', q)); } },
    W: { shape: 'point', r: 1400, kind: 'self', fx: [], need: () => false },   // 감시하는 혼: 시야만 (교전에 쓰지 않음)
    // E 뽑아내기: 창 1개 = E, 그 뒤 하나마다 E2. 둔화 2초. 처치하면 재사용 대기 초기화
    E: { shape: 'self', rad: 1100, hit: 'sure', ct: .25,
      hits(a, to, tg, foes) { return foes.filter(q => K.mark(q, 'rend', a) && D(q, a) < 1100 / 150 + .8); },
      fx: [{ call(g, c, q) { const n = K.mark(q, 'rend', c.a); if (!n) return; K.takeMark(q, 'rend', c.a); const d1 = K.amt(c.a, 'E', q), d2 = K.amt(c.a, 'E2', q); K.hurt(g, c.a, q, { p: (d1.p || 0) + (d2.p || 0) * (n - 1) }, c.f, 'skill:E'); if (q.dead) c.killed = (c.killed || 0) + 1; } },
        { slow: .25, dur: 2 }],
      after: [{ if: (g, c) => c.killed > 0, call(g, c) { c.a.cd2.E = K.t(g); c.a.mpCur = Math.min(c.a.mpMax || 0, c.a.mpCur + RK(c.a, 'E', [10, 15, 20, 25, 30])); } }],
      when(g, f, a, foes) {
        const hs = foes.filter(q => K.mark(q, 'rend', a) && D(q, a) < 1100 / 150 + .8); if (!hs.length) return null;
        let tot = 0, kill = 0; for (const q of hs) { const n = K.mark(q, 'rend', a), d1 = K.amt(a, 'E', q), d2 = K.amt(a, 'E2', q), fr = Sim3.frac(a, q, { p: (d1.p || 0) + (d2.p || 0) * (n - 1) }) * Sim3.mul(g, a, q, true); tot += Math.min(fr, q.hp); if (fr >= q.hp) kill++; }
        const leaving = hs.some(q => D(q, a) > 1100 / 150 - .5);
        if (kill) return { v: .5 + tot, hits: hs, tg: hs[0], to: [...a.pos] };
        if (tot >= .3 || (leaving && tot > .12) || (a.hp < .3 && tot > .1)) return { v: .2 + tot, hits: hs, tg: hs[0], to: [...a.pos] };
        return null;
      } },
    // R 운명의 부름: 서약자를 1초 동안 데려와 무적 · 대상 지정 불가 → 가까운 적에게 날아가 주변을 띄운다 (1 / 1.5 / 2초). 위험한 서약자를 빼낼 때도
    R: { shape: 'self', kind: 'init', hit: 'sure', fx: [],
      self: [{ call(g, c) {
        const a = c.a, o = oath(g, a), t = K.t(g); if (!o || o.dead) return;
        K.clear(o, x => K.CCT[x.type] && K.CCT[x.type].hard); o.cc = Math.min(o.cc || 0, t);
        K.add(g, o, 'untarget', 1, 1, a, { id: 'kalR' }); K.add(g, o, 'invuln', 1, 1, a, { id: 'kalR' });
        Sim3.move(g, o, a.pos);
        const tg = c.tg && c.tg.side !== a.side ? c.tg : null;
        K.later(g, t + 1, () => {
          if (o.dead) return;
          if (!tg || tg.dead) { Sim3.moveToward(g, o, Sim.fountain(o.side), 4); return; }
          Sim3.moveToward(g, o, tg.pos, Math.max(0, D(tg, o) - 1.2));
          foesOf(g, a).filter(q => D(q, o) < 250 / 150 + 1).forEach(q => K.add(g, q, 'knockup', 1, RK(a, 'R', [1, 1.5, 2]), a, { id: 'kalR' }));
        });
      } }],
      when(g, f, a, foes) {
        const o = oath(g, a); if (!o || o.dead || D(o, a) > 1100 / 150 + 1) return null;
        if (o.hp < .25 && Sim3.incoming(g, o, foes) > 0) return { v: .55, tg: a, to: [...a.pos] };
        const tg = foes.filter(q => D(q, a) < 1200 / 150).sort((x, y) => D(x, a) - D(y, a))[0]; if (!tg || f.size < 4 || o.hp < .45) return null;
        const n = foes.filter(q => D(q, tg) < 2.2).length;
        return { v: .3 + n * .1, tg, to: [...tg.pos] };
      } },
  });

  // 카르마: 1레벨부터 R(만트라) · 패시브(스킬이 챔피언을 맞힐 때마다 R 4초 감소) · Q 폭발(만트라: 폭발 지대 → 터짐) · W 연결 2초 뒤 속박(만트라: 회복 · 더 오래) · E 보호막(만트라: 주변 아군에게도)
  const mr = a => 1 + (a.lvl >= 6) + (a.lvl >= 11) + (a.lvl >= 16);   // 만트라 랭크 (1 · 6 · 11 · 16레벨)
  const MX = (a, arr) => arr[mr(a) - 1];
  const mant = a => !!K.g && K.is(a, 'mantra', K.t(K.g));
  const unMant = { call(g, c) { K.clear(c.a, x => x.type === 'mantra'); } };
  const kHits = (a, to, tg, foes) => { const h = lineHits(a, to, 950, 120, foes)[0]; return h ? foes.filter(q => Sim.dist(q.pos, h.pos) < 280 / 150 + .8) : []; };
  const kSh = { b: [80, 130, 180, 230, 280], r: [[[60], 'ap']] };
  K.def('Karma', {
    rLvl: 1, rFree: 1,
    P: { cast(g, a, sk, hits) { if ('QW'.includes(sk.key[0]) && hits.length) a.cd2.R = Math.max(K.t(g), (a.cd2.R || 0) - 4 * hits.length); } },
    Q: { modes: {
      n: { shape: 'line', r: 950, w: 120, spd: 1700, ct: .25, need: a => !mant(a), hits: kHits, fx: [{ dmg: 'Q' }, { slow: .4, dur: 1.5 }] },
      m: { shape: 'line', r: 950, w: 160, spd: 1700, ct: .25, need: a => mant(a), hits: kHits,
        fx: [{ dmg: 'Q' }, { call(g, c, q) { hurtX(g, c.a, q, { t: 'm', b: [MX(c.a, [40, 100, 160, 220])], r: [[[30], 'ap']] }, 'Q'); } }, { slow: .5, dur: 1.5 },
          { delay: 1.5, if: (g, c, q) => Sim.dist(q.pos, c.to) < 280 / 150 + 1.2, call(g, c, q) { hurtX(g, c.a, q, { t: 'm', b: [MX(c.a, [40, 130, 220, 310])], r: [[[50], 'ap']] }, 'Q'); } }],
        after: [unMant], dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, { t: 'm', b: [MX(a, [80, 230, 380, 530])], r: [[[80], 'ap']] }, q)) * .8; } },
    } },
    // W 집중의 의지: 즉시 절반 → 2초 버티면 절반 더 + 속박
    W: { modes: {
      n: { shape: 'target', r: 675, hit: 'sure', ct: .25, need: a => !mant(a),
        fx: [{ dmg: 'W', x: .5 }, { delay: 2, if: (g, c, q) => D(q, c.a) < 1000 / 150 + 1, call(g, c, q) { hurtX(g, c.a, q, 'W', 'W', .5); K.add(g, q, 'root', 1, RK(c.a, 'W', [1.6, 1.7, 1.8, 1.9, 2]), c.a); c.a.cd2.R = Math.max(K.t(g), (c.a.cd2.R || 0) - 4); } }] },
      m: { shape: 'target', r: 675, hit: 'sure', ct: .25, need: a => mant(a),
        fx: [{ dmg: 'W', x: .5 }, { delay: 2, if: (g, c, q) => D(q, c.a) < 1000 / 150 + 1, call(g, c, q) { hurtX(g, c.a, q, 'W', 'W', .5); K.add(g, q, 'root', 1, RK(c.a, 'W', [1.6, 1.7, 1.8, 1.9, 2]) + MX(c.a, [.5, .75, 1, 1.25]), c.a); kHeal(g, c.a); } }],
        self: [{ call(g, c) { kHeal(g, c.a); } }], after: [unMant],
        bonus(g, a) { return a.hp < .6 ? .15 : 0; } },
    } },
    E: { modes: {
      n: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally', need: a => !mant(a), self: [{ shield: kSh, rk: 'E', dur: 2.5, to: 'ally' }, { buff: 'ms', v: .4, dur: 2, to: 'ally' }] },
      m: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally', need: a => mant(a),
        self: [{ shield: kSh, rk: 'E', dur: 2.5, to: 'ally' }, { call(g, c) { const al = c.ally || c.a; Sim.alive(g, c.a.side).filter(x => Sim.dist(x.pos, al.pos) < 700 / 150 + .8).forEach(x => { const v = K.healAmt(c.a, { b: [MX(c.a, [50, 100, 150, 200])], r: [[[45], 'ap']] }, x, 'R'); Sim3.addShield(g, x, v / CStats.now(x).maxHP, 2.5); K.add(g, x, 'ms', x === al ? .4 : .15, 2, c.a, { id: 'karE' }); }); } }],
        after: [unMant], v: .25 },
    } },
    // R 만트라: 8초 안에 다음 기본 스킬 강화. 싸움 중 쓸 만한 스킬이 있으면 켠다 (위급하면 W · E, 아니면 Q)
    R: { shape: 'self', kind: 'self', hit: 'sure', free: 1, cdFix: 0, cd(a) { return [40, 38, 36, 34][mr(a) - 1]; },
      self: [{ buff: 'mantra', v: 1, dur: 8 }], fx: [],
      when(g, f, a, foes, us) { const t = K.t(g), near = foes.filter(q => D(q, a) < 950 / 150 + 1); if (!near.length) return null; const up = k => (a.cd2[k] || 0) <= t; if (!up('Q') && !up('W') && !up('E')) return null; return { v: .3 + (f.size >= 4 ? .1 : 0), tg: a, to: [...a.pos] }; } },
  });
  function kHeal(g, a) { const A = CStats.now(a); Sim3.heal(g, a, (1 - a.hp) * A.maxHP * (.17 + .01 * A.ap / 100)); }

  // 카서스: 패시브 죽은 뒤 7초 동안 스킬 (무적 · 이동 · 평타 불가) · Q 지연 폭발(혼자 맞으면 2배) · W 고통의 벽(마저 감소 · 둔화) · E 토글 오라 · R 3초 채널 뒤 모든 적 챔피언
  K.def('Karthus', {
    dm: { E: { t: 'm', b: [30, 50, 70, 90, 110], r: [[[20], 'ap']] } },   // 초당 (데이터는 n:3 묶음)
    P: { take(g, src, v, ctx) { zombie(g, v, src, ctx, 7, ['root', 'disarm'], () => { K.st(v).tog.E = false; }); if (K.st(v).zomb && !K.st(v).tog.E) { K.st(v).tog.E = true; K.st(v).togAt = { ...(K.st(v).togAt || {}), E: K.t(g) }; } },
      death(g, a) { K.st(a).zomb = 0; } },
    Q: { shape: 'circle', r: 875, rad: 160, land: .6, ct: .25, fx: [{ dmg: 'Q', xf: (g, c) => (c.hits.length === 1 ? 2 : 1) }] },
    W: { shape: 'circle', r: 1000, rad: 450, ct: .25,
      fx: [{ debuff: 'mr', v: -.25, dur: 5 }, { call(g, c, q) { const s = RK(c.a, 'W', [.4, .5, .6, .7, .8]); K.add(g, q, 'ms', -s, 2.5, c.a, { id: 'karW1' }); K.add(g, q, 'ms', -s / 2, 5, c.a, { id: 'karW2' }); } }],
      bonus(g, a, tg) { return (tg.kind === 'dive' || tg.kind === 'bruiser') && D(tg, a) < 5 ? .12 : 0; } },
    E: { shape: 'self', rad: 550, kind: 'self', hit: 'sure', fx: [],
      toggle: { rad: 550, every: .5, cost: 42, linger: 1.5, fx: [{ dmg: 'E', x: .5 }] },
      when(g, f, a, foes) { const n = foes.filter(q => D(q, a) < 550 / 150 + .8).length; return n ? { v: .2 + n * .05, tg: a, to: [...a.pos] } : null; } },
    // R 진혼곡: 3초 뒤 (그사이 묶이면 끊김). 싸움 밖에서는 엔진 전역 궁 판단(globalUlts)이 쓴다
    R: { shape: 'global', global: 'all', r: 99999, hit: 'sure', ct: 3,
      fx: [{ delay: 3, call(g, c, q) { const a = c.a, t0 = c.t0R; if (a.dead && !K.st(a).zomb) return; if ((a.cc || 0) > t0 + .1 && !K.st(a).zomb) return; if (!q.dead && !q.recall) hurtX(g, a, q, 'R', 'R'); } }],
      self: [{ call(g, c) { c.t0R = K.t(g); } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .85; } },
  });

  // 카사딘: 패시브 마법 피해 10% 감소 · Q 피해 + 마법 보호막 · W 평타 추가 피해(활성: 강화 평타) · E 스킬을 쓸 때마다 재사용 대기 감소 · R 점멸(중첩마다 피해 · 마나 2배)
  //  근사: 마법 피해 10% 감소는 마법 저항력 +12로
  K.def('Kassadin', {
    dm: { W1: { t: 'm', b: [20], r: [[[10], 'ap']] }, W2: { t: 'm', b: [50, 75, 100, 125, 150], r: [[[80], 'ap']] }, R2: { t: 'm', b: [35, 45, 55], r: [[[7], 'ap'], [[1], 'mp']] } },
    P: { init(g, a) { K.add(g, a, 'mrF', 12, 1e7, a, { id: 'voidStone' }); },
      hit(g, a, v, ctx) { if (ctx.emp !== 'W') { const d = K.amt(a, 'W1', v, 'W'); if (d) ctx.r.m += d.m; } },
      cast(g, a, sk) { const t = K.t(g); if (sk.key !== 'E' && (a.cd2.E || 0) > t) a.cd2.E -= .75; } },
    Q: { shape: 'target', r: 650, spd: 1400, hit: 'sure', ct: .25,
      fx: [{ dmg: 'Q' }, { call(g, c, q) { if (q.k3 && q.k3.chan) { q.k3.chan = null; q.castUntil = 0; } if (q.chan) { q.chan = null; q.castUntil = 0; } } }],
      self: [{ shield: { b: [80, 110, 140, 170, 200], r: [[[30], 'ap']] }, rk: 'Q', dur: 1.5 }] },
    W: { shape: 'self', kind: 'self', use: ['buff'], v: .3,
      self: [{ next: { n: 1, add: 'W2', dur: 5, fx: [{ call(g, c) { c.a.mpCur = Math.min(c.a.mpMax, c.a.mpCur + (c.a.mpMax - c.a.mpCur) * RK(c.a, 'W', [.2, .225, .25, .275, .3])); } }] } }, atkReset] },
    E: { shape: 'cone', r: 600, ang: 78, hit: 'sure', ct: .25, fx: [{ dmg: 'E' }, { slow: .7, dur: 1 }] },
    R: { cd: [5, 3.5, 2], need: a => a.mpCur >= CStats.cost(a, 'R') * Math.pow(2, stkN(a, 'rift')),
      modes: {
        go: { shape: 'circle', r: 500, rad: 270, hit: 'sure', kind: 'dash', self: [{ dash: 'point', d: 500 / 150 }],
          fx: [{ dmg: 'R' }, { call(g, c, q) { const n = stkN(c.a, 'rift'); if (n) hurtX(g, c.a, q, 'R2', 'R', n); } }],
          after: [{ call(g, c) { c.a.mpCur = Math.max(0, c.a.mpCur - CStats.cost(c.a, 'R') * (Math.pow(2, stkN(c.a, 'rift')) - 1)); } }, { stack: 'rift', n: 1, max: 4, dur: 15 }],
          dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R2', q, 'R')) * stkN(a, 'rift'); } },
        run: { shape: 'self', kind: 'esc', use: ['escape'], self: [],   // 도주: 엔진 도주 이동(본진 쪽)으로
          after: [{ call(g, c) { c.a.mpCur = Math.max(0, c.a.mpCur - CStats.cost(c.a, 'R') * (Math.pow(2, stkN(c.a, 'rift')) - 1)); } }, { stack: 'rift', n: 1, max: 4, dur: 15 }] },
      } },
  });

  // 카타리나: 단검(Q · W가 떨어뜨림, 주우면 주변 베기 + E 재사용 대기 감소) · Q 튕기는 단검 · W 준비(이속 · 머리 위 단검) · E 순보(단검 · 적 옆으로) · R 죽음의 연꽃(채널: 가까운 3명) · 처치 관여 시 기본 스킬 15초 감소
  const dagger = (g, a, pos, land) => { const t = K.t(g), k = K.st(a); k.units.push({ name: 'dagger', pos: Sim.clampP(pos), hp: 1, until: t + land + 4, land: t + land, S: {}, acc: 0 }); };
  const daggers = (a, t, soon = 0) => K.st(a).units.filter(u => u.name === 'dagger' && u.until > t && u.land <= t + soon);
  const katPick = (g, a, u) => {
    const t = K.t(g); u.until = 0;
    const A = K.stat(a), apr = a.lvl >= 16 ? 1 : a.lvl >= 11 ? .9 : a.lvl >= 6 ? .8 : .7;
    foesOf(g, a).filter(q => D(q, a) < 340 / 150 + .8).forEach(q => K.hurt(g, a, q, { m: L(a, 68, 240) + .6 * A.bonusAD + apr * A.ap }, fOf(g, q), 'skill:P'));
    const sk = Sim3.kit(a).find(s => s.key === 'E'); if (sk && (a.cd2.E || 0) > t) a.cd2.E = Math.max(t, a.cd2.E - K.cdOf(a, sk) * (a.lvl >= 16 ? .96 : a.lvl >= 11 ? .9 : a.lvl >= 6 ? .84 : .78));
  };
  const katTop3 = (g, c, q) => foesOf(g, c.a).filter(x => D(x, c.a) < 550 / 150 + .8).sort((x, y) => D(x, c.a) - D(y, c.a)).slice(0, 3).includes(q);
  K.def('Katarina', {
    dm: { Rm: { t: 'm', b: [25, 37.5, 50], r: [[[19], 'ap']] }, Rp: { t: 'p', b: [0], r: [[[16], 'bad']] } },   // 단검 하나
    P: {
      tick(g, a) { const t = K.t(g); for (const u of daggers(a, t)) if (Sim.dist(u.pos, a.pos) < 1.5) katPick(g, a, u); },
      kill(g, a) { const t = K.t(g); for (const k of ['Q', 'W', 'E']) if ((a.cd2[k] || 0) > t) a.cd2[k] = Math.max(t, a.cd2[k] - 15); },
    },
    // Q 튕기는 칼날: 대상 + 근처 둘. 1초 뒤 대상 너머 350유닛에 단검
    Q: { shape: 'target', r: 625, spd: 1600, hit: 'sure', ct: .25,
      hits(a, to, tg, foes) { if (D(tg, a) > 625 / 150 + 1.3) return []; return [tg, ...foes.filter(q => q !== tg && Sim.dist(q.pos, tg.pos) < 450 / 150).sort((x, y) => Sim.dist(x.pos, tg.pos) - Sim.dist(y.pos, tg.pos)).slice(0, 2)]; },
      fx: [{ dmg: 'Q' }],
      after: [{ call(g, c) { const tg = c.tg; if (!tg) return; const dx = tg.pos[0] - c.a.pos[0], dy = tg.pos[1] - c.a.pos[1], Lh = Math.hypot(dx, dy) || 1; dagger(g, c.a, [tg.pos[0] + dx / Lh * 2.33, tg.pos[1] + dy / Lh * 2.33], 1); } }] },
    W: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
      self: [{ buff: 'ms', v: (g, c) => RK(c.a, 'W', [.5, .6, .7, .8, .9]) * .6, dur: 1.25 }, { call(g, c) { dagger(g, c.a, [...c.a.pos], 1.25); } }],
      when(g, f, a, foes) { const n = foes.filter(q => D(q, a) < 3.5).length; return n ? { v: .25 + n * .05, tg: a, to: [...a.pos] } : null; } },
    // E 순보: 대상 근처 단검이 있으면 그 단검으로 (바로 주워 베기), 없으면 대상 뒤로. 가장 가까운 적에게 피해 · 평타 초기화
    E: { shape: 'target', r: 725, hit: 'sure',
      self: [{ call(g, c) {
        const a = c.a, tg = c.tg, t = K.t(g); if (!tg) return;
        const u = daggers(a, t, .3).filter(x => Sim.dist(x.pos, a.pos) < 725 / 150 + .5 && Sim.dist(x.pos, tg.pos) < 3.2).sort((x, y) => Sim.dist(x.pos, tg.pos) - Sim.dist(y.pos, tg.pos))[0];
        if (u) { Sim3.move(g, a, u.pos); katPick(g, a, u); }
        else { const dx = tg.pos[0] - a.pos[0], dy = tg.pos[1] - a.pos[1], Lh = Math.hypot(dx, dy) || 1; Sim3.move(g, a, [tg.pos[0] + dx / Lh * .7, tg.pos[1] + dy / Lh * .7]); }
      } }, atkReset],
      fx: [{ dmg: 'E' }],
      bonus(g, a, tg) { const t = K.t(g); return daggers(a, t, .3).some(x => Sim.dist(x.pos, tg.pos) < 3.2 && Sim.dist(x.pos, a.pos) < 725 / 150 + .5) ? .2 : 0; } },
    // R 죽음의 연꽃: 2.5초 채널, 0.166초마다 가장 가까운 셋에게 단검 (0.25초 틱에 1.5개) · 치유 감소
    R: { shape: 'self', rad: 550, hit: 'sure', kind: 'atk', chan: 2.5, every: .25, fx: [], dmgEst: () => 0,
      tick: [{ dmg: 'Rm', rk: 'R', x: 1.5, if: katTop3 }, { dmg: 'Rp', rk: 'R', x: 1.5, xf: (g, c) => 1 + .5 * bAS(c.a), if: katTop3 }, { if: katTop3, call(g, c, q) { q.gw = { v: .4, until: g.t + 3 }; } }] },
  });

  // 케일: 레벨 승천(1 열성 공속 중첩 · 6 원거리 525 · 11 불꽃 파도 · 16 사거리 625 · 열성 상시) · Q 둔화 + 방어 · 마저 감소 · W 회복 + 이속 · E 적중 시 추가 피해(활성: 잃은 체력 비례) · R 무적 2.5초 뒤 칼비
  const zeal = a => (a.lvl >= 16 ? 5 : stkN(a, 'zeal'));
  K.def('Kayle', {
    dm: { E: { t: 'm', b: [0], r: [[[8, 8.5, 9, 9.5, 10], 'tmiss', { ap: 1.5 }]] }, E1: { t: 'm', b: [15, 20, 25, 30, 35], r: [[[10], 'bad'], [[20], 'ap']] } },
    P: {
      init(g, a) { K.st(a).rng0 = a.rng; },
      tick(g, a) { const k = K.st(a); a.rng = Math.max(k.rng0 || 3.6, 3.6 + (a.lvl >= 16 ? 500 : a.lvl >= 6 ? 400 : 0) / 150); if (zeal(a) >= 5) K.add(g, a, 'ms', .1, 1.5, a, { id: 'exalt' }); },
      as(a, A, v) { const n = zeal(a); return n ? v * (1 + n * (.06 + .01 * A.ap / 100)) : v; },
      hit(g, a, v, ctx) {
        K.addStk(g, a, 'zeal', 1, 5, 5);
        const e = K.amt(a, 'E1', v, 'E'); if (e) ctx.r.m += e.m;
        if (a.lvl >= 11 && zeal(a) >= 5) { const A = ctx.A, w = { m: (L(a, 20, 41) + .1 * A.bonusAD + .25 * A.ap) * (ctx.crit ? 1 + A.critX : 1) }; ctx.r.m += w.m; foesOf(g, a).filter(q => q !== v && Sim3.seg(a.pos, Sim3.past(a.pos, v.pos, 7), q.pos) < 1.2 && D(q, a) < 9).forEach(q => K.hurt(g, a, q, w, ctx.f, 'skill:P')); }
      },
    },
    Q: { shape: 'line', r: 900, w: 150, spd: 1600, ct: .3,
      fx: [{ dmg: 'Q' }, { slow: .38, dur: 2 }, { debuff: 'arm', v: -.15, dur: 4 }, { debuff: 'mr', v: -.15, dur: 4 }] },
    W: { shape: 'ally', r: 900, hit: 'sure', kind: 'ally', to: 'ally', ct: .25,
      self: [{ heal: { b: [55, 80, 105, 130, 155], r: [[[25], 'ap']] }, rk: 'W', to: 'ally' }, { heal: { b: [55, 80, 105, 130, 155], r: [[[25], 'ap']] }, rk: 'W', if: (g, c) => c.ally && c.ally !== c.a },
        { buff: 'ms', v: (g, c) => RK(c.a, 'W', [.24, .28, .32, .36, .4]), dur: 2, to: 'ally' }, { buff: 'ms', v: .24, dur: 2 }] },
    // E 별빛 주문검: 다음 평타 잃은 체력 비례 (11레벨부터 대상 주변 폭발) · 평타 초기화
    E: { shape: 'self', kind: 'self', use: ['buff'], v: .3,
      self: [{ next: { n: 1, add: 'E', dur: 6, fx: [{ if: (g, c) => c.a.lvl >= 11, call(g, c, q) { foesOf(g, c.a).filter(x => x !== q && D(x, q) < 300 / 150 + .8).forEach(x => hurtX(g, c.a, x, 'E', 'E')); } }] } }, atkReset] },
    // R 신성한 심판: 자신 · 아군 2.5초 무적 → 주변 칼비. 위급한 아군 살리기 · 한타 한가운데에서 자신에게
    R: { shape: 'ally', r: 900, hit: 'sure', kind: 'ally', to: 'ally', ct: .5,
      self: [{ buff: 'invuln', v: 1, dur: 2.5, to: 'ally' },
        { call(g, c) { const al = c.ally || c.a; K.later(g, K.t(g) + 2.5, () => { if (c.a.dead) return; foesOf(g, c.a).filter(q => Sim.dist(q.pos, al.pos) < RK(c.a, 'R', [675, 675, 775]) / 150 + .8).forEach(q => hurtX(g, c.a, q, 'R', 'R')); }); } }],
      when(g, f, a, foes, us) {
        const L2 = us.filter(q => !q.dead && D(q, a) < 900 / 150 + 1 && q.hp < .3 && Sim3.incoming(g, q, foes) > 0).sort((x, y) => (Sim.isCarry(y) - Sim.isCarry(x)) || x.hp - y.hp);
        if (L2.length) return { v: .5, tg: L2[0], to: [...L2[0].pos], ally: [L2[0]] };
        const n = foes.filter(q => D(q, a) < 675 / 150 + .8).length;
        if (f.size >= 4 && n >= 2 && Sim3.incoming(g, a, foes) > .03) return { v: .35 + n * .05, tg: a, to: [...a.pos], ally: [a] };
        return null;
      } },
  });

  // 케인: 변신(라아스트: 스킬 물리 피해 흡혈 · Q 최대 체력 비례 · W 띄움 · R 최대 체력 비례 + 회복 / 그림자 암살자: 싸움 시작 3초 추가 피해 · W 사거리 · R 사거리)
  //  근사: 변신은 8레벨에 상대 근접이 셋 이상이면 라아스트, 아니면 그림자 암살자 (실제: 근접 · 원거리 챔피언에게 준 피해 구슬)
  const kForm = a => K.st(a).form || '';
  K.def('Kayn', {
    dm: { QD: { t: 'p', b: [0], r: [[[65], 'ad'], [[6], 'tmax', { bad: 3.5 }]] }, RD: { t: 'p', b: [0], r: [[[15], 'tmax', { bad: 10 }]] } },
    P: {
      tick(g, a) { const k = K.st(a); if (!k.form && a.lvl >= 8) { const melee = g.pl.filter(q => q.side !== a.side && ((CStats.of(q.c) || {}).range || 500) < 300).length; k.form = melee >= 3 ? 'D' : 'S'; } if (inFight(g, a)) k.lastF = K.t(g); },
      fight(g, a) { const k = K.st(a), t = K.t(g); if (kForm(a) === 'S' && t - (k.lastF ?? -99) > 8) K.add(g, a, 'kaynS', 1, 3, a); },
      deal(g, a, v, ctx) {
        const t = K.t(g); K.addMark(g, a, v, 'kaynR', 1, 1, 3.15);
        if (kForm(a) === 'S' && K.is(a, 'kaynS', t)) ctx.fr *= 1 + L(a, .25, .45);
        if (kForm(a) === 'D' && /^skill/.test(ctx.tag || '') && !a.dead) Sim3.heal(g, a, ctx.fr * CStats.now(v).maxHP * .25);
      },
    },
    // Q 칼날 베기: 돌진하며 한 번 · 휘둘러 한 번 (데이터 값은 두 번 합)
    Q: { shape: 'circle', r: 500, rad: 350, hit: 'sure', kind: 'dash', self: [{ dash: 'point', d: 350 / 150 }],
      fx: [{ dmg: 'Q', x: .5, if: (g, c) => kForm(c.a) !== 'D', ifEst: false }, { dmg: 'Q', x: .5, if: (g, c) => kForm(c.a) !== 'D', ifEst: false }, { dmg: 'QD', x: 2, if: (g, c) => kForm(c.a) === 'D', ifEst: false }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, kForm(a) === 'D' ? K.scale(K.amt(a, 'QD', q, 'Q'), 2) : K.amt(a, 'Q', q)); } },
    W: { shape: 'line', r: 900, w: 180, ct: .4,
      hits(a, to, tg, foes) { return lineHits(a, to, kForm(a) === 'S' ? 900 : 700, 180, foes); },
      fx: [{ dmg: 'W' }, { slow: .7, dur: 1.5 }, { cc: 'knockup', dur: 1, if: (g, c) => kForm(c.a) === 'D' }] },
    // E 그림자 걸음: 이속 · 벽 통과 · 벽에 들어가면 회복 (싸움 중엔 1.5초). 쫓을 때 · 빠질 때
    //  근사: 벽에 들어가는 회복은 쓸 때 바로
    E: { shape: 'self', kind: 'self', hit: 'sure', fx: [], cd(a, r) { return kForm(a) === 'S' ? 10 : [21, 19, 17, 15, 13][r - 1]; },
      self: [{ buff: 'ms', v: (g, c) => (kForm(c.a) === 'S' ? .7 : .4), dur: 1.5 }, { heal: { b: [90, 100, 110, 120, 130], r: [[[45], 'bad']] }, rk: 'E' }],
      when(g, f, a, foes) { const n = foes.filter(q => D(q, a) < 3).length; if (a.hp < .35 && n) return { v: .3, tg: a, to: [...a.pos] }; const run = foes.find(q => q.hp < .3 && D(q, a) > a.rng + 1 && D(q, a) < 8); return run ? { v: .22, tg: a, to: [...a.pos] } : null; } },
    // R 공간 침입: 3초 안에 피해를 준 적 몸속으로 (대상 지정 불가 1.5초) → 나오며 피해 (라아스트: 최대 체력 비례 + 회복)
    R: { shape: 'target', r: 550, hit: 'sure', kind: 'dash',
      hits(a, to, tg) { return K.mark(tg, 'kaynR', a) && D(tg, a) < (kForm(a) === 'S' ? 750 : 550) / 150 + 1.3 ? [tg] : []; },
      self: [{ buff: 'untarget', v: 1, dur: 1.5 }, { dash: 'target', d: 6, gap: 0 }],
      fx: [{ delay: 1.5, always: 1, call(g, c, q) { if (q.dead || c.a.dead) return; if (kForm(c.a) === 'D') { hurtX(g, c.a, q, 'RD', 'R'); Sim3.heal(g, c.a, CStats.now(q).maxHP * (.1125 + .075 * K.stat(c.a).bonusAD / 100)); } else hurtX(g, c.a, q, 'R', 'R'); } }],
      when(g, f, a, foes) {
        const L2 = foes.filter(q => K.mark(q, 'kaynR', a) && D(q, a) < (kForm(a) === 'S' ? 750 : 550) / 150 + 1.3); if (!L2.length) return null;
        const tg = L2.sort((x, y) => x.hp - y.hp)[0], d = K.amt(a, kForm(a) === 'D' ? 'RD' : 'R', tg, 'R'), fr = Sim3.frac(a, tg, d) * Sim3.mul(g, a, tg, true);
        if (fr >= tg.hp * .9) return { v: .6, tg, to: [...tg.pos], hits: [tg] };
        if (a.hp < .3 && Sim3.incoming(g, a, foes) > .04) return { v: .5, tg, to: [...tg.pos], hits: [tg] };
        return null;
      } },
  });

  // 케넨: 폭풍의 표식 3개 → 기절 1.25초(6초 안에 다시면 0.5초) + 기력 25 · Q 표창 · W 평타 5번째 강화(활성: 표식 대상에게) · E 번개 질주(통과 피해 → 공속) · R 폭풍(3초, 0.5초마다 번개)
  const storm = { call(g, c, q) { const a = c.a, n = K.addMark(g, a, q, 'storm', 1, 3, 6); if (n < 3) return; K.takeMark(q, 'storm', a); K.add(g, q, 'stun', 1, K.mark(q, 'stormCd', a) ? .5 : 1.25, a, { id: 'storm' }); K.addMark(g, a, q, 'stormCd', 1, 1, 6); a.en = Math.min(200, (a.en || 0) + 25); } };
  K.def('Kennen', {
    dm: { W2: { t: 'm', b: [35, 45, 55, 65, 75], r: [[[80, 90, 100, 110, 120], 'bad'], [[35], 'ap']] } },
    P: { hit(g, a, v, ctx) { const n = K.addStk(g, a, 'surge', 1, 5); if (n >= 5) { K.st(a).stk.surge = { n: 0 }; const d = K.amt(a, 'W2', v, 'W'); if (d) ctx.r.m += d.m; storm.call(g, { a, f: ctx.f }, v); } } },
    Q: { shape: 'line', r: 1050, w: 100, spd: 1700, stop: 1, ct: .175, fx: [{ dmg: 'Q' }, storm] },
    W: { shape: 'self', rad: 775, hit: 'sure', ct: .25,
      hits(a, to, tg, foes) { const t = K.t(K.g), R = K.is(a, 'kenR', t); return foes.filter(q => D(q, a) < 775 / 150 + .8 && (K.mark(q, 'storm', a) || (R && D(q, a) < 550 / 150 + .8))); },
      fx: [{ dmg: 'W' }, storm] },
    E: { modes: {
      go: { shape: 'line', r: 600, w: 200, hit: 'sure', kind: 'dash', self: [{ dash: 'target', d: 4, gap: -1 }],
        hits(a, to, tg, foes) { return D(tg, a) < 600 / 150 + .5 ? lineHits(a, to, 700, 200, foes) : []; },
        fx: [{ dmg: 'E' }, storm], after: [{ if: (g, c) => c.hits.length > 0, call(g, c) { c.a.en = Math.min(200, (c.a.en || 0) + 40); } },
          { buff: 'as', v: (g, c) => RK(c.a, 'E', [.4, .5, .6, .7, .8]), dur: 4, delay: .75 }, { buff: 'asUncap', v: 1, dur: 4, delay: .75 }] },
      run: { shape: 'self', kind: 'esc', use: ['escape'], self: [{ buff: 'ms', v: 1, dur: 2 }] },
    } },
    // R 번개 폭풍: 3초 동안 0.5초마다 주변 모두에게 번개 (맞을수록 강해짐) · 방어 · 마저. 폭풍만으로는 표식 3개까지(기절 한 번)
    //  근사: 지역은 엔진에서 1초마다 돌아서 1초에 번개 두 개 몫(피해 1/3 · 표식 2개)
    R: { shape: 'self', rad: 550, kind: 'self', hit: 'sure', ct: .25, fx: [],
      self: [{ buff: 'kenR', v: 1, dur: 3 }, { buff: 'armF', v: (g, c) => RK(c.a, 'R', [20, 40, 60]), dur: 3 }, { buff: 'mrF', v: (g, c) => RK(c.a, 'R', [20, 40, 60]), dur: 3 },
        { zone: { rad: 550, dur: 3, every: 1, at: 'self', follow: 1, fx: [{ dmg: 'R', x: 1 / 3 }, { if: (g, c, q) => c.zone.hitN.get(q) <= 2, call(g, c, q) { storm.call(g, c, q); storm.call(g, c, q); } }] } }],
      when(g, f, a, foes) { const n = foes.filter(q => D(q, a) < 550 / 150 + .3).length; if (n >= 2 || (n && f.size <= 3 && foes.some(q => D(q, a) < 3 && q.hp < .5))) return { v: .35 + n * .1, tg: a, to: [...a.pos] }; return null; } },
  });

  // 카직스: 고립된 대상(주변 500 안에 아군 없음) · 패시브 보이지 않는 위협(R · 싸움 시작 시 다음 평타 추가 피해 + 둔화) · R 랭크마다 진화 (근사: 6 Q · 11 E · 16 W)
  const iso = (g, q) => !g.pl.some(x => x.side === q.side && x !== q && !x.dead && Sim.dist(x.pos, q.pos) < 500 / 150);
  const evo = (a, k) => ({ Q: 6, E: 11, W: 16 })[k] <= a.lvl;
  K.def('Khazix', {
    P: {
      tick(g, a) { if (inFight(g, a)) K.st(a).lastF = K.t(g); },
      fight(g, a) { const k = K.st(a), t = K.t(g); if (t - (k.lastF ?? -99) > 6) K.add(g, a, 'unseen', 1, 10, a); },
      hit(g, a, v, ctx) { if (!K.is(a, 'unseen', K.t(g))) return; K.clear(a, x => x.type === 'unseen'); ctx.r.m += L(a, 17, 136) + .5 * ctx.A.bonusAD; K.add(g, v, 'ms', -.25, 2, a, { id: 'khaP' }); },
      kill(g, a) { if (evo(a, 'E')) a.cd2.E = K.t(g); },
    },
    Q: { shape: 'target', r: 375, hit: 'sure', ct: .25,
      fx: [{ dmg: 'Q', xf: (g, c, q) => (iso(g, q) ? 2.1 : 1) }],
      after: [{ if: (g, c) => evo(c.a, 'Q') && c.tg && iso(g, c.tg), call(g, c) { const t = K.t(g); c.a.cd2.Q = t + (c.a.cd2.Q - t) * .55; } }],
      bonus(g, a, tg) { return iso(g, tg) ? .1 : 0; } },
    W: { shape: 'line', r: 1025, w: 140, spd: 1700, stop: 1, ct: .25,
      hits(a, to, tg, foes) { const L2 = evo(a, 'W') ? foes.filter(q => D(q, a) < 1025 / 150 + .5 && Math.abs(Math.atan2(q.pos[1] - a.pos[1], q.pos[0] - a.pos[0]) - Math.atan2(to[1] - a.pos[1], to[0] - a.pos[0])) < .45) : lineHits(a, to, 1025, 140, foes); const h = L2.sort((x, y) => D(x, a) - D(y, a))[0]; return h ? foes.filter(q => Sim.dist(q.pos, h.pos) < 275 / 150 + .8 || (evo(a, 'W') && L2.includes(q))) : []; },
      fx: [{ dmg: 'W' }, { if: (g, c) => evo(c.a, 'W'), call(g, c, q) { K.add(g, q, 'ms', iso(g, q) ? -.6 : -.4, 2, c.a, { id: 'khaW' }); } }],
      after: [{ if: (g, c) => c.hits.some(q => D(q, c.a) < 275 / 150 + .8), heal: { b: [55, 75, 95, 115, 135], r: [[[50], 'ap']] }, rk: 'W' }] },
    E: { shape: 'circle', r: 900, rad: 300, hit: 'sure', use: ['escape', 'always'],
      hits(a, to, tg, foes) { return D(tg, a) < (evo(a, 'E') ? 900 : 700) / 150 + 1 ? foes.filter(q => Sim.dist(q.pos, tg.pos) < 300 / 150 + .8) : []; },
      self: [{ dash: 'target', d: 900 / 150, gap: .6 }], fx: [{ dmg: 'E' }],
      bonus(g, a, tg) { return (iso(g, tg) ? .1 : 0) + (tg.hp < .35 ? .1 : 0); } },
    // R 공허의 습격: 1.25초 투명(근사: 대상 지정 불가) + 이속 · 보이지 않는 위협. 2초 뒤부터 12초 안에 한 번 더
    R: { win: 12, stages: [
      { shape: 'self', kind: 'self', hit: 'sure', fx: [], self: [{ buff: 'untarget', v: 1, dur: 1.25 }, { buff: 'ms', v: .4, dur: 1.25 }, { buff: 'unseen', v: 1, dur: 10 }],
        when(g, f, a, foes) { const n = foes.filter(q => D(q, a) < 6).length; if (!n) return null; return a.hp < .35 ? { v: .45, tg: a, to: [...a.pos] } : foes.some(q => D(q, a) < 5 && (iso(g, q) || q.hp < .5)) ? { v: .35, tg: a, to: [...a.pos] } : null; } },
      { shape: 'self', kind: 'self', hit: 'sure', fx: [], gap: 2, self: [{ buff: 'untarget', v: 1, dur: 1.25 }, { buff: 'ms', v: .4, dur: 1.25 }, { buff: 'unseen', v: 1, dur: 10 }],
        when(g, f, a, foes) { const n = foes.filter(q => D(q, a) < 6).length; return n && (a.hp < .4 || foes.some(q => D(q, a) < 4 && q.hp < .45)) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
    ] },
  });

  // 킨드레드: 사냥 표식(처치 · 정글로 중첩 → 사거리) · Q 도약 화살 3발 + 공속 · W 늑대 지역(늑대가 공격, 안에선 Q 재사용 대기 고정) · E 3타째 늑대 덮치기 · R 양의 안식처(4초 동안 체력 10% 아래로 안 떨어짐 → 회복)
  //  근사: 정글 표식은 225초마다 55%로 하나 · 사냥꾼의 활력(이동 회복)은 없음 · 안식처 문턱은 '죽지 않음 + 10%로 끌어올림'
  const kMarks = a => K.st(a).marks || 0;
  const wolfIn = (a, t) => K.st(a).units.some(u => u.name === 'wolf' && u.until > t && Sim.dist(u.pos, a.pos) < 800 / 150 + .5);
  K.def('Kindred', {
    P: {
      init(g, a) { const k = K.st(a); k.rng0 = a.rng; k.marks = k.marks || 0; k.hunt = 0; k.wolf = 195; },
      tick(g, a) {
        const k = K.st(a), t = g.t, m = kMarks(a);
        a.rng = (k.rng0 || a.rng) + (m >= 4 ? Math.min(250, 75 + 25 * Math.floor((m - 4) / 3)) / 150 : 0);
        if (t >= 120 && t - k.hunt >= 75) { k.hunt = t; const L2 = foesOf(g, a); const q = L2[Math.floor(g.r() * L2.length)]; if (q) K.addMark(g, a, q, 'kinH', 1, 1, 75); }
        if (t >= k.wolf) { k.wolf = t + 225; if (g.r() < .55) k.marks = m + 1; }
      },
      kill(g, a, v) { if (K.mark(v, 'kinH', a)) { K.takeMark(v, 'kinH', a); K.st(a).marks = kMarks(a) + 1; } },
      hit(g, a, v, ctx) {
        if (!K.mark(v, 'kinE', a)) return;
        const n = K.addMark(g, a, v, 'kinE', 1, 4, 4); if (n < 4) return;
        K.takeMark(v, 'kinE', a); hurtX(g, a, v, { t: 'p', b: [80, 110, 140, 170, 200], r: [[[100], 'bad'], [[5 + .5 * kMarks(a)], 'tmiss']] }, 'E');
      },
    },
    // Q 화살 세례: 짧게 도약(멀면 다가가고 가까우면 물러난다) · 가까운 셋에게 화살 · 공속 · 평타 초기화
    Q: { shape: 'self', rad: 600, hit: 'sure', cd(a, r) { return K.g && wolfIn(a, K.t(K.g)) ? RK(a, 'W', [4, 3.5, 3, 2.5, 2]) : 9; },
      hits(a, to, tg, foes) { return foes.filter(q => D(q, a) < a.rng + 2).sort((x, y) => D(x, a) - D(y, a)).slice(0, 3); },
      self: [{ call(g, c) { const a = c.a, tg = c.tg; if (tg && D(tg, a) > a.rng) Sim3.moveToward(g, a, tg.pos, 2); else K.dash(g, a, { dash: 'away', d: 2 }, c); } }, { buff: 'as', v: (g, c) => .35 + .05 * kMarks(c.a), dur: 4 }, atkReset],
      fx: [{ dmg: 'Q' }] },
    W: { shape: 'circle', r: 500, rad: 800, hit: 'sure', kind: 'self', fx: [],
      self: [{ summon: { name: 'wolf', at: 'to', dur: 8.5, follow: false, max: 1, rng: 800 / 150, tank: false, dmg: (a, A, v) => K.amt(a, { t: 'm', b: [25, 30, 35, 40, 45], r: [[[20], 'bad'], [[20], 'ap'], [[1.5 + kMarks(a)], 'tcur']] }, v, 'W'), as: a => .9 * (1 + .25 * bAS(a)) } },
        { call(g, c) { const t = K.t(g), q = RK(c.a, 'W', [4, 3.5, 3, 2.5, 2]); if ((c.a.cd2.Q || 0) > t + q) c.a.cd2.Q = t + q; } }],
      when(g, f, a, foes) { const tg = foes.filter(q => D(q, a) < 500 / 150 + 800 / 150).sort((x, y) => D(x, a) - D(y, a))[0]; if (!tg) return null; const at = D(tg, a) < 500 / 150 ? [...tg.pos] : Sim3.past(a.pos, tg.pos, 500 / 150); return { v: .3, tg, to: at }; } },
    E: { shape: 'target', r: 500, hit: 'sure', ct: .25,
      hits(a, to, tg) { return D(tg, a) < Math.min(750, 500 + 25 * kMarks(a)) / 150 + 1.3 ? [tg] : []; },
      fx: [{ call(g, c, q) { K.add(g, q, 'ms', -(.3 + .05 * K.stat(c.a).ap / 100), 1, c.a, { id: 'kinE' }); K.takeMark(q, 'kinE', c.a); K.addMark(g, c.a, q, 'kinE', 1, 4, 4); } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, { t: 'p', b: [80, 110, 140, 170, 200], r: [[[100], 'bad'], [[5 + .5 * kMarks(a)], 'tmiss']] }, q, 'E')) * .8; } },
    R: { shape: 'self', rad: 535, kind: 'self', hit: 'sure', ct: .25, fx: [],
      self: [{ zone: { rad: 535, dur: 4, every: 1, at: 'to', fx: [{ call: (g, c, q) => keep(g, c.a, q) }], ally: [{ call: (g, c, q) => keep(g, c.a, q) }] } },
        { call(g, c) { const at = [...c.a.pos]; g.pl.filter(q => !q.dead && Sim.dist(q.pos, at) < 535 / 150 + .8).forEach(q => keep(g, c.a, q)); K.later(g, K.t(g) + 4, () => { g.pl.filter(q => !q.dead && Sim.dist(q.pos, at) < 535 / 150 + .8).forEach(q => Sim3.heal(g, q, RK(c.a, 'R', [225, 300, 375]))); }); } }],
      when(g, f, a, foes, us) {
        const L2 = us.filter(q => !q.dead && D(q, a) < 535 / 150 + .5 && q.hp < .22 && Sim3.incoming(g, q, foes) > 0);
        return L2.length ? { v: .5 + .1 * L2.length + (L2.some(q => Sim.isCarry(q)) ? .1 : 0), tg: a, to: [...a.pos] } : null;
      } },
  });
  function keep(g, a, q) { if (q.dead) return; K.add(g, q, 'nodie', 1, 1.25, a, { id: 'kinR' }); if (q.hp < .1) q.hp = .1; }

  // 클레드: 스칼 탑승(스칼 체력이 먼저 깎임 → 0이면 내려 권총 · 용기 100이면 다시 탑승) · Q 덫 줄(1.75초 버티면 끌기) / 내리면 권총(충전 2) · W 폭력 성향(4연타 공속 · 4타 추가) · E 마상 돌격(표식이면 한 번 더) · R 돌격!!!(싸움 안에서만)
  //  근사: 스칼 최대 체력에 추가 체력은 넣지 않는다(클레드 체력이 이미 포함) · 용기는 싸움 밖에서 초당 10 · 내린 상태 이속 · 방어 보너스 없음 · 돌격 충전 시간 60%로 고정
  const skMax = a => L(a, 400, 1400);
  const mount = (g, a, f) => { const k = K.st(a); k.form = ''; k.sk = skMax(a) * f; k.cour = 0; a.cd2.Q = 0; a.cd2.E = 0; };
  K.def('Kled', {
    forms: 1, alt: 'U',
    dm: { Q2: { t: 'p', b: [63, 90, 117, 144, 171], r: [[[117], 'bad']] }, W: { t: 'p', b: [20, 30, 40, 50, 60], r: [[[4.5, 5, 5.5, 6, 6.5], 'tmax', { bad: 2, bhp: .4 }]] },
      R: { t: 'm', b: [0], r: [[[12, 18, 24], 'tmax', { bad: 9 }]] } },   // 최대 충전 기준
    P: {
      init(g, a) { mount(g, a, 1); },
      take(g, src, v, ctx) {
        const k = K.st(v); if (k.form || !src || src.side === v.side || !(ctx.fr > 0)) return;
        const abs = ctx.fr * CStats.now(v).maxHP;
        if (abs < k.sk) { k.sk -= abs; ctx.fr = 0; return; }
        // 스칼이 도망간다: 넘친 피해는 무시 · 0.5초 대상 지정 불가 · 상태이상 해제 · 권총 충전
        ctx.fr = 0; k.sk = 0; k.form = 'U'; k.cour = 0; const t = K.t(g);
        K.clear(v, x => K.CCT[x.type]); v.cc = Math.min(v.cc || 0, t); K.add(g, v, 'untarget', 1, .5, v);
        k.ammo.Q2 = { n: 2, next: 0 }; v.cd2.Q2 = 0; Sim3.moveToward(g, v, Sim.fountain(v.side), 1.5);
      },
      hit(g, a, v, ctx) {
        const k = K.st(a), t = K.t(g);
        if (k.form === 'U') { k.cour += 15; if (k.cour >= 100) mount(g, a, L(a, .4, .7)); }
        const n = stkN(a, 'vt'); if (n > 0) { K.addStk(g, a, 'vt', -1, 4, 4); if (n === 1) { const d = K.amt(a, 'W', v); if (d) ctx.r.p += d.p; } }
        else if ((a.cd2.W || 0) > t) a.cd2.W -= 1.5;   // 재사용 대기는 강화 4타가 끝난 뒤의 평타로만 줄어든다
      },
      as(a, A, v) { return stkN(a, 'vt') > 0 ? Math.min(2.5, v * 2.5) : v; },
      cast(g, a, sk, hits) { if (sk.key === 'Q2' && hits.length) { const k = K.st(a); k.cour += Math.min(25, 15 * hits.length); if (k.cour >= 100) mount(g, a, L(a, .4, .7)); } },
      tick(g, a) { const k = K.st(a); if (inFight(g, a)) return; if (k.form === 'U') { k.cour += 10; if (k.cour >= 100) mount(g, a, 1); } else k.sk = Math.min(skMax(a), k.sk + skMax(a) * .03); },
      death(g, a) { mount(g, a, 1); },
    },
    Q: { shape: 'line', r: 800, w: 90, spd: 1600, stop: 1, ct: .25,
      fx: [{ dmg: 'Q', x: 1 / 3 }, { delay: 1.75, if: (g, c, q) => D(q, c.a) < 800 / 150 + 1 && !K.st(c.a).form, call(g, c, q) { K.push(g, c.a, q, { dir: 'toward', d: 1 }, c); hurtX(g, c.a, q, 'Q', 'Q', 2 / 3); K.add(g, q, 'ms', -RK(c.a, 'Q', [.3, .35, .4, .45, .5]), 2.5, c.a, { id: 'kledQ' }); } }] },
    // Q2 권총(내렸을 때): 원뿔 다섯 발 + 300유닛 뒤로 · 충전 2. 근사: 평균 70% 명중
    Q2: { shape: 'cone', r: 700, ang: 40, hit: 'sure', ct: .25, ammo: { n: 2, re: 9 }, fx: [{ dmg: 'Q2', x: .7 }], self: [{ dash: 'away', d: 2 }] },
    W: { shape: 'self', kind: 'self', form: '*', use: ['buff'], v: .25, noCost: 1, free: 1, cd: [13, 12, 11, 10, 9], self: [{ stack: 'vt', n: 4, max: 4, dur: 4 }] },
    E: { win: 3, stages: [
      { shape: 'line', r: 550, w: 200, hit: 'sure', kind: 'dash', self: [{ dash: 'behind' }],
        fx: [{ dmg: 'E', x: .5 }, { mark: 'joust', n: 1, max: 1, dur: 3 }], after: [{ buff: 'ms', v: .5, dur: 1 }] },
      { shape: 'target', r: 750, hit: 'sure', kind: 'dash', hits: (a, to, tg) => (K.mark(tg, 'joust', a) ? [tg] : []), self: [{ dash: 'behind' }],
        fx: [{ dmg: 'E', x: .5 }, { call(g, c, q) { K.takeMark(q, 'joust', c.a); } }], after: [{ buff: 'ms', v: .5, dur: 1 }] },
    ] },
    R: { shape: 'target', r: 3500, hit: 'sure', need: (a, g) => inFight(g, a), use: ['engage'],
      self: [{ buff: 'unstop', v: 1, dur: 2 }, { dash: 'target', d: 30, gap: .8 }],
      fx: [{ dmg: 'R', x: .6 }, { cc: 'knockback', dur: .3, d: 1 }],
      after: [{ shield: { b: [200, 300, 400], r: [[[300], 'bad']] }, rk: 'R', x: .6, dur: 2 }, { call(g, c) { Sim.alive(g, c.a.side).filter(x => x !== c.a && D(x, c.a) < 8).forEach(x => K.add(g, x, 'ms', .4, 3, c.a, { id: 'kledR' })); } }],
      bonus(g, a, tg) { return D(tg, a) > 5 ? .1 : -.1; } },
  });

  // 코그모: 패시브 죽은 뒤 4초 뒤 폭발(고정 피해) · Q 공속(패시브) · 방어 · 마저 감소 · W 사거리 + 최대 체력 비례 평타 · E 둔화 점액 · R 포격(잃은 체력 비례 · 40% 아래 2배, 쓸수록 마나 +40)
  K.def('KogMaw', {
    dm: { W: { t: 'm', b: [0], r: [[[3, 3.75, 4.5, 5.25, 6], 'tmax', { ap: 1 }]] }, R: { t: 'm', b: [100, 140, 180], r: [[[75], 'bad'], [[35], 'ap']] } },
    P: {
      init(g, a) { K.st(a).rng0 = a.rng; },
      take(g, src, v, ctx) { const at = v.pos; zombie(g, v, src, ctx, 4, ['silence', 'disarm'], () => { foesOf(g, v).filter(q => D(q, v) < 400 / 150 + .8).forEach(q => K.hurt(g, v, q, { t: L(v, 140, 650) }, fOf(g, q), 'skill:P')); }); },
      death(g, a) { K.st(a).zomb = 0; },
      tick(g, a) { const k = K.st(a); if (!K.is(a, 'kogW', K.t(g))) a.rng = k.rng0 || a.rng; },
      as(a, A, v) { const b = CStats.of(a.c); return v + (b.as || .665) * RK(a, 'Q', [.1, .15, .2, .25, .3]); },
      hit(g, a, v, ctx) { if (K.is(a, 'kogW', K.t(g))) { const d = K.amt(a, 'W', v); if (d) ctx.r.m += d.m; } },
    },
    Q: { shape: 'line', r: 1175, w: 140, spd: 1650, stop: 1, ct: .25,
      fx: [{ dmg: 'Q' }, { debuff: 'arm', v: (g, c) => -RK(c.a, 'Q', [.16, .2, .24, .28, .32]), dur: 4 }, { debuff: 'mr', v: (g, c) => -RK(c.a, 'Q', [.16, .2, .24, .28, .32]), dur: 4 }] },
    W: { shape: 'self', kind: 'self', use: ['buff'], v: .4,
      self: [{ buff: 'kogW', v: 1, dur: 8 }, { call(g, c) { const k = K.st(c.a); c.a.rng = (k.rng0 || c.a.rng) + RK(c.a, 'W', [130, 150, 170, 190, 210]) / 150; } }],
      when(g, f, a, foes) { const n = foes.filter(q => D(q, a) < a.rng + 1.4 + 2).length; return n ? { v: .4, tg: a, to: [...a.pos] } : null; } },
    E: { shape: 'line', r: 1200, w: 240, spd: 1400, ct: .25, fx: [{ dmg: 'E' }, { slow: (.4 + .6) / 2, dur: 1.5 }] },
    // R 살아있는 포격: 0.6초 뒤 떨어짐. 중첩(8초)마다 마나 40 더 → 마나가 넉넉할 때만
    R: { shape: 'circle', r: 1300, rad: 240, land: .6, ct: .25, cd: [2, 1.5, 1], need0: .06,   // 궁이지만 재사용 대기 1~2초 포격: 일반 스킬 문턱
      need: a => a.mpCur >= CStats.cost(a, 'R') + 40 * stkN(a, 'kogR') + 80,
      fx: [{ dmg: 'R', xf: (g, c, q) => (q.hp < .4 ? 2 : 1 + .5 * (1 - q.hp)) }],
      after: [{ call(g, c) { c.a.mpCur = Math.max(0, c.a.mpCur - 40 * stkN(c.a, 'kogR')); } }, { stack: 'kogR', n: 1, max: 9, dur: 8 }],
      bonus(g, a, tg) { return tg.hp < .4 ? .1 : -.02 * stkN(a, 'kogR'); } },
  });

  // 리 신: 기력 · 패시브 연타(스킬 뒤 평타 2번 공속 + 기력) · Q 음파 → 공명타(잃은 체력 비례) · W 방호(아군에게 날아가 보호막) → 철갑(흡혈) · E 폭풍 → 무력화(둔화) · R 용의 분노(날려 보내 부딪힌 적도 띄움)
  //  근사: 와드 점프 · R 플래시(인섹)는 '딜러를 우리 쪽으로 차기'를 기계적 숙련 비례 확률로
  K.def('LeeSin', {
    P: {
      cast(g, a) { K.addStk(g, a, 'flurry', 2, 2, 3); },
      as(a, A, v) { return stkN(a, 'flurry') > 0 ? v * 1.4 : v; },
      hit(g, a, v) { const n = stkN(a, 'flurry'); if (!n) return; K.addStk(g, a, 'flurry', -1, 2, 3); const e = a.lvl >= 13 ? 40 : a.lvl >= 7 ? 30 : 20; a.en = Math.min(200, (a.en || 0) + (n === 2 ? e : e / 2)); },
      deal(g, a, v, ctx) { if (K.is(a, 'iron', K.t(g)) && !a.dead) Sim3.heal(g, a, ctx.fr * CStats.now(v).maxHP * RK(a, 'W', [.1, .14, .18, .22, .26])); },
    },
    Q: { win: 3, stages: [
      { shape: 'line', r: 1200, w: 120, spd: 1800, stop: 1, ct: .25, fx: [{ dmg: 'Q' }, { mark: 'sonic', n: 1, max: 1, dur: 3 }] },
      { shape: 'target', r: 1300, hit: 'sure', kind: 'dash', free: 1, hits: (a, to, tg) => (K.mark(tg, 'sonic', a) ? [tg] : []),
        self: [{ dash: 'target', d: 10, gap: .8 }], fx: [{ dmg: 'Q', xf: (g, c, q) => 2 - q.hp }, { call(g, c, q) { K.takeMark(q, 'sonic', c.a); } }],
        bonus(g, a, tg) { return tg.hp < .4 ? .15 : a.hp < .35 ? -.2 : 0; } },
    ] },
    W: { win: 3, stages: [
      { shape: 'ally', r: 700, hit: 'sure', kind: 'ally', to: 'ally', self: [{ dash: 'ally', d: 700 / 150 }, { shield: { b: [70, 115, 160, 205, 250], r: [[[80], 'ap']] }, rk: 'W', dur: 2, to: 'ally' }, { shield: { b: [70, 115, 160, 205, 250], r: [[[80], 'ap']] }, rk: 'W', dur: 2, if: (g, c) => c.ally && c.ally !== c.a }] },
      { shape: 'self', kind: 'self', use: ['buff'], v: .2, free: 1, self: [{ buff: 'iron', v: 1, dur: 4 }] },
    ] },
    E: { win: 3, stages: [
      { shape: 'self', rad: 450, hit: 'sure', ct: .25, fx: [{ dmg: 'E' }, { mark: 'tempest', n: 1, max: 1, dur: 4 }] },
      { shape: 'self', rad: 550, hit: 'sure', free: 1, hits: (a, to, tg, foes) => foes.filter(q => K.mark(q, 'tempest', a) && D(q, a) < 550 / 150 + .8),
        fx: [{ call(g, c, q) { const s = RK(c.a, 'E', [.35, .45, .55, .65, .75]); K.add(g, q, 'ms', -s, 2, c.a, { id: 'leeE1' }); K.add(g, q, 'ms', -s / 2, 4, c.a, { id: 'leeE2' }); K.takeMark(q, 'tempest', c.a); } }] },
    ] },
    R: { shape: 'target', r: 375, hit: 'sure', ct: .25,
      fx: [{ dmg: 'R' }, { call(g, c, q) {
        const a = c.a, ins = Sim.isCarry(q) && Sim.alive(g, a.side).filter(x => x !== a && D(x, a) < 10).length >= 2 && g.r() < .35 + Sim3.A(a, 'mechanics') * .3;
        const bh = Math.max(0, CStats.now(q).maxHP - (CStats.of(q.c).hp + CStats.of(q.c).hpL * CStats.grow(q.lvl)));
        K.push(g, a, q, { dir: ins ? 'ally' : 'away', d: 800 / 150, up: 1, coll: [{ dmg: 'R' }, { call(g2, c2, x) { K.hurt(g2, a, x, { p: bh * RK(a, 'R', [.12, .15, .18]) }, c2.f, 'skill:R'); } }, { cc: 'knockup', dur: 1 }] }, c);
      } }],
      bonus(g, a, tg, hits) { return (Sim.isCarry(tg) ? .1 : 0) + (tg.kind === 'dive' && Sim.alive(g, a.side).some(x => Sim.isCarry(x) && Sim.dist(x.pos, tg.pos) < 3.5) ? .15 : 0); } },
  });

  // 레오나: 햇빛 표식(아군이 치면 추가 마법 피해) · Q 다음 평타 기절 · W 일식(방어 · 마저 → 3초 뒤 폭발, 맞히면 3초 더) · E 천공검(맞힌 챔피언에게 날아가 속박) · R 태양 섬광(가운데 기절 · 가장자리 둔화)
  //  근사: 햇빛은 표식 0.5초 뒤 사거리 안에서 그 대상을 치고 있는 아군이 있으면 터진다
  const sun = { call(g, c, q) { const a = c.a; K.addMark(g, a, q, 'sun', 1, 1, 2.5); K.later(g, K.t(g) + .5, () => { if (q.dead || !K.mark(q, 'sun', a)) return; if (!Sim.alive(g, a.side).some(x => x !== a && D(x, q) < x.rng + .5)) return; K.takeMark(q, 'sun', a); K.hurt(g, a, q, { m: L(a, 32, 151) }, fOf(g, q), 'skill:P'); }); } };
  K.def('Leona', {
    Q: { shape: 'self', kind: 'self', use: ['buff'], v: .35,
      self: [{ next: { n: 1, add: 'Q', dur: 6, fx: [{ cc: 'stun', dur: 1 }, sun] } }, atkReset],
      when(g, f, a, foes) { const tg = foes.filter(q => D(q, a) < a.rng + .8).sort((x, y) => (Sim.isCarry(y) - Sim.isCarry(x)))[0]; return tg ? { v: .35 + (Sim.isCarry(tg) ? .1 : 0), tg: a, to: [...a.pos] } : null; } },
    W: { shape: 'self', kind: 'self', use: ['buff'], v: .3,
      self: [{ buff: 'armF', v: (g, c) => RK(c.a, 'W', [20, 27.5, 35, 42.5, 50]) + .2 * resB(c.a).arm, dur: 3 }, { buff: 'mrF', v: (g, c) => RK(c.a, 'W', [20, 27.5, 35, 42.5, 50]) + .2 * resB(c.a).mr, dur: 3 },
        { delay: 3, call(g, c) { const a = c.a, L2 = foesOf(g, a).filter(q => D(q, a) < 450 / 150 + .8); L2.forEach(q => { hurtX(g, a, q, 'W', 'W'); sun.call(g, c, q); }); if (L2.length) { K.add(g, a, 'armF', RK(a, 'W', [20, 27.5, 35, 42.5, 50]) + .2 * resB(a).arm, 3, a, { id: 'leoW2' }); K.add(g, a, 'mrF', RK(a, 'W', [20, 27.5, 35, 42.5, 50]) + .2 * resB(a).mr, 3, a, { id: 'leoW3' }); } } }] },
    E: { shape: 'line', r: 900, w: 140, spd: 2000, ct: .25,
      fx: [{ dmg: 'E' }, sun, { call(g, c, q) { if (c.leoE) return; c.leoE = 1; const a = c.a, dx = q.pos[0] - a.pos[0], dy = q.pos[1] - a.pos[1], Lh = Math.hypot(dx, dy) || 1; Sim3.moveToward(g, a, q.pos, Math.max(0, Lh - .9)); } }, { cc: 'root', dur: .5 }],
      bonus(g, a, tg) { return Sim.isCarry(tg) ? .08 : 0; } },
    R: { shape: 'circle', r: 1200, rad: 325, land: .625, ct: .25, use: ['engage'],
      fx: [{ dmg: 'R' }, sun, { cc: 'stun', dur: 1.75, if: (g, c, q) => Sim.dist(q.pos, c.to) < 175 / 150 + .7 }, { slow: .8, dur: 1.75, if: (g, c, q) => Sim.dist(q.pos, c.to) >= 175 / 150 + .7 }] },
  });

  // 릴리아: 꿈가루(스킬이 맞히면 3초 지속 피해 + 회복) · 춤추기(스킬 적중마다 이속) · Q 바깥 고리 고정 피해 · W 가운데 3배 · E 굴러가는 씨앗 · R 꿈가루 묻은 적 모두 1.5초 뒤 2초 잠 (깨면 추가 피해)
  //  근사: E 씨앗은 사거리 1600 직선 스킬샷으로
  const dust = { call(g, c, q) { const a = c.a; K.addMark(g, a, q, 'dust', 1, 1, 3); const d = K.amt(a, { t: 'm', b: [0], r: [[[5], 'tmax', { ap: 1.25 }]] }, q); if (d) Sim3.dot(g, a, q, K.scale(d, 1 / 3), 3, 'lilP', 'skill:P'); } };
  K.def('Lillia', {
    dm: { Qm: { t: 'm', b: [35, 45, 55, 65, 75], r: [[[35], 'ap']] }, Qt: { t: 't', b: [35, 45, 55, 65, 75], r: [[[35], 'ap']] } },
    P: { cast(g, a, sk, hits) { if (!hits.length) return; K.addStk(g, a, 'prance', 1, 4, 6.5); K.add(g, a, 'ms', stkN(a, 'prance') * RK(a, 'Q', [.03, .04, .05, .06, .07]), 6.5, a, { id: 'prance' }); const A = K.stat(a); Sim3.heal(g, a, (L(a, 6, 90) + .3 * A.ap) * (1 + .15 * (hits.length - 1))); } },
    Q: { shape: 'self', rad: 485, hit: 'sure', ct: .25,
      fx: [{ dmg: 'Qm' }, { dmg: 'Qt', if: (g, c, q) => D(q, c.a) > 225 / 150 + .4, ifEst: false }, dust], dmgEst(g, a, q) { return D(q, a) > 225 / 150 + .4 ? Sim3.frac(a, q, K.amt(a, 'Qt', q)) : 0; } },
    W: { shape: 'circle', r: 500, rad: 250, ct: .5, self: [{ dash: 'target', d: 350 / 150, gap: 1 }],
      fx: [{ dmg: 'W', xf: (g, c, q) => (Sim.dist(q.pos, c.to) < .9 ? 3 : 1) }, dust] },
    E: { shape: 'line', r: 1600, w: 150, spd: 1200, stop: 1, ct: .4,
      hits(a, to, tg, foes) { const h = lineHits(a, to, 1600, 150, foes)[0]; return h ? foes.filter(q => Sim.dist(q.pos, h.pos) < 1.4) : []; },
      fx: [{ dmg: 'E' }, { slow: .4, dur: 3 }, dust] },
    R: { shape: 'global', r: 99999, hit: 'sure', ct: .4, need: (a, g) => inFight(g, a),
      hits(a, to, tg, foes) { return foes.filter(q => K.mark(q, 'dust', a)); },
      fx: [{ slow: .1, dur: 1.5 }, { delay: 1.5, call(g, c, q) { if (q.dead) return; const a = c.a, t = K.t(g); K.add(g, q, 'sleep', 1, 2, a, { id: 'lilR' });
        const chk = n => K.later(g, t + n * .25, () => { if (q.dead || q.lilW === t) return; if (!K.is(q, 'sleep', K.t(g))) { q.lilW = t; hurtX(g, a, q, 'R', 'R'); } else if (n < 8) chk(n + 1); }); chk(1); } }],
      dmgEst(g, a, q) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .7; },
      when(g, f, a, foes) { const h = foes.filter(q => K.mark(q, 'dust', a)); if (!h.length) return null; if (h.length >= 2 || (f.size >= 4 && h.some(q => Sim.isCarry(q))) || (f.size <= 3 && h[0].hp < .5)) return { v: .35 + .12 * h.length, tg: h[0], to: [...h[0].pos], hits: h }; return null; } },
  });

  // 리산드라: 패시브 얼음 망령(근처 적 챔피언이 죽으면 4초 뒤 터짐) · Q 얼음 파편(관통) · W 서리 고리(속박) · E 얼음 발톱(다시 쓰면 발톱 자리로) · R 적에게 기절 / 자신에게 경직(무적 + 회복) · 둘 다 얼음 지대
  //  근사: 망령은 리산드라가 관여한 처치에서만 생긴다 (가장 가까운 적을 따라가 4초 뒤 폭발)
  const clawAt = (a, t) => { const c = K.st(a).claw; if (!c) return null; const k = Math.min(1, (t - c.t0) / 1.25); return Sim.clampP([c.from[0] + c.dx * k, c.from[1] + c.dy * k]); };
  K.def('Lissandra', {
    P: { kill(g, a, v) { const at = [...v.pos], t = K.t(g); const ch = foesOf(g, a).filter(q => Sim.dist(q.pos, at) < 6).sort((x, y) => Sim.dist(x.pos, at) - Sim.dist(y.pos, at))[0]; if (ch) K.add(g, ch, 'ms', -.25, 4, a, { id: 'thrall' });
      K.later(g, t + 4, () => { const c = ch && !ch.dead ? ch.pos : at; const A = K.stat(a); foesOf(g, a).filter(q => Sim.dist(q.pos, c) < 2).forEach(q => K.hurt(g, a, q, { m: L(a, 120, 520) + .5 * A.ap }, fOf(g, q), 'skill:P')); }); } },
    Q: { shape: 'line', r: 825, w: 150, spd: 2200, ct: .25, fx: [{ dmg: 'Q' }, { call(g, c, q) { K.add(g, q, 'ms', -RK(c.a, 'Q', [.2, .24, .28, .32, .36]), 1.5, c.a, { id: 'lisQ' }); } }] },
    W: { shape: 'self', rad: 275, hit: 'sure', fx: [{ dmg: 'W' }, { cc: 'root', dur: 1.45 }] },
    E: { win: 1.5, stages: [
      { shape: 'line', r: 1050, w: 250, spd: 1200, ct: .25, fx: [{ dmg: 'E' }],
        self: [{ call(g, c) { const a = c.a, dx = c.to[0] - a.pos[0], dy = c.to[1] - a.pos[1], Lh = Math.hypot(dx, dy) || 1; K.st(a).claw = { from: [...a.pos], dx: dx / Lh * 7, dy: dy / Lh * 7, t0: K.t(g) }; } }] },
      { shape: 'self', kind: 'self', hit: 'sure', fx: [], free: 1,
        self: [{ call(g, c) { const p = clawAt(c.a, K.t(g)); if (p) Sim3.move(g, c.a, p); K.st(c.a).claw = null; } }],
        when(g, f, a, foes, us) { const p = clawAt(a, K.t(g)); if (!p || a.hp < .45) return null; const t = K.t(g), up = k => (a.cd2[k] || 0) <= t; const tg = foes.find(q => Sim.dist(q.pos, p) < 2.5); if (!tg || !(up('W') || (a.lvl >= 6 && up('R')))) return null; return { v: .3 + (Sim.isCarry(tg) ? .1 : 0), tg: a, to: p }; } },
    ] },
    R: { modes: {
      foe: { shape: 'target', r: 550, hit: 'sure', ct: .375,
        hits(a, to, tg, foes) { return D(tg, a) < 550 / 150 + 1.3 ? [tg, ...foes.filter(q => q !== tg && Sim.dist(q.pos, tg.pos) < 550 / 150 * .7)] : []; },
        fx: [{ cc: 'stun', dur: 1.5, if: (g, c, q) => q === c.tg }, { dmg: 'R' }, { call(g, c, q) { K.add(g, q, 'ms', -RK(c.a, 'R', [.45, .6, .75]), 2, c.a, { id: 'lisR' }); } }],
        bonus(g, a, tg) { return Sim.isCarry(tg) ? .1 : 0; } },
      self: { shape: 'self', kind: 'self', use: ['save'], saveHp: .3,
        self: [{ buff: 'stasis', v: 1, dur: 2.5 }, { call(g, c) { const a = c.a, A = K.stat(a), mh = 1 - a.hp; a.castUntil = Math.max(a.castUntil || 0, K.t(g) + 2.5);
          const h = (RK(a, 'R', [100, 150, 200]) + .55 * A.ap) * (1 + Math.min(1, mh)); for (let i = 1; i <= 10; i++) K.later(g, K.t(g) + i * .25, () => { if (!a.dead) Sim3.heal(g, a, h / 10); });
          foesOf(g, a).filter(q => D(q, a) < 550 / 150 * .7).forEach(q => { hurtX(g, a, q, 'R', 'R'); K.add(g, q, 'ms', -RK(a, 'R', [.45, .6, .75]), 2, a, { id: 'lisR' }); }); } }] },
    } },
  });

  // 로크 (신챔 · 스킬 데이터 없음 — js/champs3.js DM 추정값 + 한글 설명으로 근사): 패시브 은빛 말뚝(잃은 체력 비례 마법) · Q 대못(표식 → 평타로 터뜨림) · W 영혼 점화(공속 · 이속, 자해 → 끝나면 일부 회복) · E 잿빛 추격(점멸 → 돌진) · R 연옥(속박 · 처형 · 봉인하면 강해짐)
  //  근사: E 피해 · R 속박 1초 · 처형 문턱 15% · 봉인 중첩(평타 +10씩) · W 자해 = W 피해 · 회복 50% 는 모두 추정값
  K.def('Locke', {
    dm: { Q: { t: 'p', b: [90, 135, 180, 225, 270], r: [[[105], 'bad']] }, W: { t: 'p', b: [40, 60, 80, 100, 120], r: [[[50], 'bad']] }, R: { t: 'p', b: [150, 225, 300], r: [[[100], 'bad']] },
      E: { t: 'p', b: [60, 90, 120, 150, 180], r: [[[60], 'bad']] } },
    P: {
      hit(g, a, v, ctx) { ctx.r.m += (L(a, 10, 50) + .1 * ctx.A.bonusAD) * (2 - v.hp) + 10 * stkN(a, 'seal'); if (K.mark(v, 'lockQ', a)) { K.takeMark(v, 'lockQ', a); const d = K.amt(a, 'Q', v); if (d) ctx.r.p += d.p * .3; } },
      take(g, src, v, ctx) { const k = K.st(v); if (K.is(v, 'lockW', K.t(g))) k.wTaken = (k.wTaken || 0) + ctx.fr; },
    },
    Q: { shape: 'line', r: 900, w: 100, spd: 1600, ct: .25, fx: [{ dmg: 'Q' }, { mark: 'lockQ', n: 1, max: 1, dur: 4 }] },
    W: { shape: 'self', kind: 'self', use: ['onFight'], v: .35,
      self: [{ buff: 'as', v: (g, c) => RK(c.a, 'W', [.3, .4, .5, .6, .7]), dur: 5 }, { buff: 'ms', v: .25, dur: 5 }, { buff: 'lockW', v: 1, dur: 5 },
        { call(g, c) { const a = c.a, k = K.st(a), d = K.amt(a, 'W', a); k.wTaken = 0; if (d) { const fr = (d.p || 0) / CStats.now(a).maxHP; a.hp = Math.max(.05, a.hp - fr); k.wTaken = fr; } } },
        { delay: 5, call(g, c) { const a = c.a, k = K.st(a); if (!a.dead && k.wTaken) Sim3.heal(g, a, k.wTaken * .5 * CStats.now(a).maxHP); k.wTaken = 0; } }] },
    E: { shape: 'target', r: 600, hit: 'sure', kind: 'dash', self: [{ dash: 'target', d: 600 / 150, gap: .6 }, atkReset], fx: [{ dmg: 'E' }] },
    R: { shape: 'line', r: 1000, w: 160, spd: 1600, ct: .25,
      fx: [{ dmg: 'R' }, { cc: 'root', dur: 1 }, { execute: .15 }],
      after: [{ call(g, c) { const n = c.hits.filter(q => q.dead).length; if (n) K.addStk(g, c.a, 'seal', n); } }],
      bonus(g, a, tg) { return tg.hp < .35 ? .15 : 0; } },
  });

  // 루시안: 패시브 빛의 사수(스킬 뒤 다음 평타 두 발 · E 재사용 대기 감소) · 경계(묶인 적이면 추가 마법) · Q 관통 광선 · W 십자 폭발(표식 → 이속) · E 돌진(평타 초기화) · R 3초 난사
  K.def('Lucian', {
    dm: { R: { t: 'p', b: [15, 30, 45], r: [[[25], 'ad'], [[15], 'ap']] } },   // 한 발
    P: {
      cast(g, a) { K.st(a).ls = K.t(g) + 3.5; },
      hit(g, a, v, ctx) {
        const k = K.st(a), t = K.t(g), A = ctx.A;
        if (k.ls > t) { k.ls = 0; ctx.r.p += A.ad * (a.lvl >= 13 ? .6 : a.lvl >= 7 ? .55 : .5) * (ctx.crit ? 1 + A.critX : 1); if ((a.cd2.E || 0) > t) a.cd2.E = Math.max(t, a.cd2.E - 4); if ((v.cc || 0) > t) ctx.r.m += 2 * (15 + .2 * A.ad); }
        if (K.mark(v, 'lucW', a)) K.add(g, a, 'ms', .2, 1, a, { id: 'lucW' });
      },
    },
    Q: { shape: 'target', r: 500, hit: 'sure', ct: .3,
      hits(a, to, tg, foes) { if (D(tg, a) > 500 / 150 + 1.3) return []; return lineHits(a, tg.pos, 900, 120, foes); }, fx: [{ dmg: 'Q' }] },
    W: { shape: 'line', r: 900, w: 110, spd: 1600, stop: 1, ct: .25,
      hits(a, to, tg, foes) { const h = lineHits(a, to, 900, 110, foes)[0]; return h ? foes.filter(q => Sim.dist(q.pos, h.pos) < 1.6) : []; },
      fx: [{ dmg: 'W' }, { mark: 'lucW', n: 1, max: 1, dur: 6 }] },
    // E 끈질긴 추격: 멀면 다가가고, 가까우면 옆 · 뒤로 (평타 초기화 → 빛의 사수)
    E: { shape: 'target', r: 425, hit: 'sure', kind: 'dash', fx: [],
      self: [{ call(g, c) { const a = c.a, tg = c.tg; if (tg && D(tg, a) > a.rng - .3) Sim3.moveToward(g, a, tg.pos, Math.min(425 / 150, D(tg, a) - a.rng + 1)); else K.dash(g, a, { dash: 'away', d: 425 / 150 }, c); } }, atkReset],
      when(g, f, a, foes) { const tg = foes.filter(q => D(q, a) < a.rng + 425 / 150).sort((x, y) => x.hp - y.hp)[0]; if (!tg) return null; const melee = foes.some(q => q.rng < 5 && D(q, a) < 2.5); return { v: .2 + (melee ? .12 : 0) + (D(tg, a) > a.rng ? .08 : 0), tg, to: [...tg.pos] }; } },
    // R 정화: 3초 채널, 첫 대상에게 22발(+ 치명타 4%마다 1발) → 0.25초에 약 2발
    R: { shape: 'line', r: 1200, w: 110, spd: 2800, stop: 1, chan: 3, every: .25, fx: [],
      tick: [{ dmg: 'R', x: 2, xf: (g, c) => (22 + Math.floor(K.stat(c.a).crit * 25)) / 24 }] },
  });

  // 럭스: 깨달음 표식(스킬 → 평타 · R이 터뜨림) · Q 빛의 속박(둘까지 2초 속박) · W 프리즘 보호막(갔다 오며 두 번) · E 광휘 특이점(둔화 지대 → 터뜨림) · R 최후의 섬광(맵 단위 직선)
  //  근사: E는 0.75초 뒤 바로 터뜨린다 (실제: 다시 써서 터뜨림)
  const luxM = { mark: 'lux', n: 1, max: 1, dur: 6 };
  const luxPop = { call(g, c, q) { if (!K.mark(q, 'lux', c.a)) return; K.takeMark(q, 'lux', c.a); K.hurt(g, c.a, q, { m: L(c.a, 30, 200) + .3 * K.stat(c.a).ap }, fOf(g, q), 'skill:P'); } };
  const luxW = { b: [40, 55, 70, 85, 100], r: [[[40], 'ap']] };
  K.def('Lux', {
    P: { hit(g, a, v, ctx) { if (!K.mark(v, 'lux', a)) return; K.takeMark(v, 'lux', a); ctx.r.m += L(a, 30, 200) + .3 * ctx.A.ap; } },
    Q: { shape: 'line', r: 1175, w: 140, spd: 1200, ct: .25,
      hits(a, to, tg, foes) { return lineHits(a, to, 1175, 140, foes).slice(0, 2); },
      fx: [{ dmg: 'Q' }, { cc: 'root', dur: 2 }, luxM] },
    W: { shape: 'ally', r: 1150, hit: 'sure', kind: 'ally', to: 'ally', ct: .25,
      self: [{ shield: luxW, rk: 'W', x: 2, dur: 2.5, to: 'ally' }, { shield: luxW, rk: 'W', x: 2, dur: 2.5, if: (g, c) => c.ally && c.ally !== c.a },
        { call(g, c) { const al = c.ally; if (!al || al === c.a) return; Sim.alive(g, c.a.side).filter(x => x !== al && x !== c.a && Sim3.seg(c.a.pos, al.pos, x.pos) < 1.3).forEach(x => Sim3.addShield(g, x, K.healAmt(c.a, luxW, x, 'W') * 2 / CStats.now(x).maxHP, 2.5)); } }] },
    E: { shape: 'circle', r: 1100, rad: 310, spd: 1200, ct: .25,
      fx: [{ slow: .35, dur: 1 }, { dmg: 'E', delay: .75, if: (g, c, q) => Sim.dist(q.pos, c.to) < 310 / 150 + 1.2 }, { slow: .35, dur: 1, delay: .75, if: (g, c, q) => Sim.dist(q.pos, c.to) < 310 / 150 + 1.2 }, { delay: .75, if: (g, c, q) => Sim.dist(q.pos, c.to) < 310 / 150 + 1.2, ...luxM }] },
    // R 최후의 섬광: 1초 뒤 3340유닛 직선. 표식을 터뜨리고 다시 묻힌다. 싸움 밖에서는 엔진 전역 궁 판단(globalUlts)이 쓴다
    R: { shape: 'line', r: 3340, w: 200, ct: 1,
      fx: [luxPop, { dmg: 'R' }, luxM],
      dmgEst(g, a, q) { return K.mark(q, 'lux', a) ? Sim3.frac(a, q, { m: L(a, 30, 200) + .3 * K.stat(a).ap }) : 0; } },
  });
})();
