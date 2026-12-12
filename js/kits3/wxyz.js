// Kit3 명세: W · X · Y · Z
(() => {
  if (typeof Kit3 === 'undefined') return;
  const K = Kit3, D = (a, b) => Sim.dist(a.pos, b.pos), L = (a, x, y) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));
  const air = (q, t) => !!q.k3 && K.live(q, t).some(x => K.CCT[x.type] && K.CCT[x.type].air);

  // 야스오: 치명타 확률 2배 · 기류 보호막 · Q 2번 찌르고 3번째 회오리(띄움) · W 바람 장막 · E 대상마다 10초 · R 공중에 뜬 적에게만, 방관 · Q 초기화
  K.def('Yasuo', {
    P: {
      hit(g, a, v, ctx) {
        const A = ctx.A, c = A.crit; if (!(c > 0)) return;
        if (ctx.crit) ctx.r.p -= A.ad * A.critX * .1;   // 치명타 피해 10% 감소
        else if (c < 1 && g.r() < (Math.min(1, 2 * c) - c) / (1 - c)) { ctx.crit = true; ctx.r.p += A.ad * A.critX * .9; }
      },
      // 기류: 싸움을 시작할 때 가득 차 있으면 보호막 (실제: 움직이며 채우고 챔피언 피해를 받으면 1초 보호막)
      fight(g, a) { const k = K.st(a), t = K.t(g); if (t - (k.flow ?? -99) > 12) { k.flow = t; Sim3.addShield(g, a, L(a, 115, 525) / CStats.now(a).maxHP, 2); } },
    },
    // Q 강철 폭풍: 공격 속도로 재사용 대기 감소 (4초 → 최소 1.33초). 두 번 맞히면 3번째는 회오리
    Q: { cd(a) { const A = CStats.now(a), b = CStats.of(a.c), bas = Math.max(0, (A.as / (b.as || .7) - 1) * 100); return Math.max(1.33, 4 * (1 - Math.min(.667, bas / 167))); }, cdFix: 1, rk: 'Q',
      modes: {
        stab: { shape: 'line', r: 475, w: 80, hit: 'sure', need: a => K.stk(a, 'q') < 2,
          fx: [{ dmg: 'Q' }], after: [{ stack: 'q', n: 1, max: 2, dur: 6, if: (g, c) => c.hits.length > 0 }] },
        wind: { shape: 'line', r: 1150, w: 180, spd: 1200, need: a => K.stk(a, 'q') >= 2,
          fx: [{ dmg: 'Q' }, { cc: 'knockup', dur: 1 }], after: [{ call(g, c) { K.st(c.a).stk.q = { n: 0 }; } }] },
      } },
    // W 바람 장막: 4초 동안 원거리 공격(평타 · 투사체)을 막는다 → 근처 아군이 원거리 피해를 65% 덜 받는 것으로 어림
    W: { shape: 'self', rad: 600, kind: 'self', hit: 'sure', self: [{ buff: 'wind', v: 1, dur: 4, to: 'allies' }],
      when(g, f, a, foes) { const r = foes.filter(q => q.rng >= 5 && D(q, a) < 9); return r.length >= 1 && (g.t - f.t0 >= 1 || r.length >= 2) ? { v: .2 + r.length * .08, tg: a, to: [...a.pos] } : null; } },
    // E 질풍검: 대상을 지나 돌진, 쓸 때마다 25% 강해짐(최대 4중첩), 같은 대상에게는 10초에 한 번
    E: { shape: 'target', r: 475, hit: 'sure', cd: [.5, .4, .3, .2, .1], cdFix: 1,
      hits: (a, to, tg) => (K.mark(tg, 'yasE', a) ? [] : [tg]),
      self: [{ dash: 'behind' }],
      fx: [{ dmg: 'E', xf: (g, c) => 1 + .25 * K.stk(c.a, 'e') }, { mark: 'yasE', n: 1, dur: 10 }],
      after: [{ stack: 'e', n: 1, max: 4, dur: 5 }],
      bonus(g, a, tg) { return a.hp < .4 && D(tg, a) < 2 ? -.05 : 0; } },
    // R 최후의 숨결: 공중에 뜬 적이 있을 때만. 그 자리로 순간 이동 · 1초 더 띄움 · 15초 동안 추가 방어구 50% 무시(치명타) · 기류 가득 · Q 초기화
    R: { shape: 'target', r: 1400, hit: 'sure',
      hits(a, to, tg, foes) { const t = K.t(K.g); if (!air(tg, t)) return []; return foes.filter(q => air(q, t) && Sim.dist(q.pos, tg.pos) < 2.7 + .8); },
      self: [{ dash: 'behind' }],
      fx: [{ dmg: 'R' }, { cc: 'knockup', dur: 1 }],
      after: [{ buff: 'armPen', v: .3, dur: 15 }, { reset: 'Q' }, { call(g, c) { K.st(c.a).flow = K.t(g); Sim3.addShield(g, c.a, L(c.a, 115, 525) / CStats.now(c.a).maxHP, 2); } }] },
  });

  // 제드: 기력 · 그림자(W, R)가 Q · E를 따라 쓴다 · R 죽음의 표식(3초 뒤 그동안 준 피해 비례) · 패시브 체력 50% 아래 추가 피해
  const shadows = (a, t) => K.st(a).units.filter(u => (u.name === 'shadow' || u.name === 'rshadow') && u.until > t);
  K.def('Zed', {
    P: {
      hit(g, a, v, ctx) { if (v.hp < .5 && !K.mark(v, 'zedP', a)) { K.addMark(g, a, v, 'zedP', 1, 1, 10); ctx.r.m += CStats.now(v).maxHP * (a.lvl >= 17 ? .1 : a.lvl >= 7 ? .08 : .06); } },
      // 죽음의 표식: 표식이 있는 동안 제드가 준 피해를 쌓는다
      deal(g, a, v, ctx) { const m = v.k3 && v.k3.zm; if (m && m.a === a && m.until > K.t(g)) m.d += ctx.fr; },
    },
    // W 살아있는 그림자: 대상 쪽에 그림자 · 다시 쓰면 자리 바꾸기 (도주 · 추격)
    W: { win: 5, stages: [
      { shape: 'point', r: 650, hit: 'sure', kind: 'self', fx: [],
        self: [{ call(g, c) { const tg = c.tg, a = c.a, dx = tg ? tg.pos[0] - a.pos[0] : 0, dy = tg ? tg.pos[1] - a.pos[1] : 0, Lh = Math.hypot(dx, dy) || 1, d = Math.min(4.3, Lh + 1.2);
          K.summon(g, a, { name: 'shadow', dur: 5, follow: false, max: 1 }, { ...c, to: Sim.clampP([a.pos[0] + dx / Lh * d, a.pos[1] + dy / Lh * d]) }); K.st(a).units.slice(-1)[0].pos = Sim.clampP([a.pos[0] + dx / Lh * d, a.pos[1] + dy / Lh * d]); } }],
        when(g, f, a, foes) { const tg = foes.filter(q => D(q, a) < 9).sort((x, y) => x.hp - y.hp)[0]; return tg ? { v: .3, tg, to: [...tg.pos] } : null; } },
      { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g, c) { const s = K.st(c.a).units.find(u => u.name === 'shadow' && u.until > K.t(g)); if (s) { const p0 = [...c.a.pos]; Sim3.move(g, c.a, s.pos); s.pos = p0; } } }],
        when(g, f, a, foes) {
          const s = K.st(a).units.find(u => u.name === 'shadow' && u.until > K.t(g)); if (!s) return null;
          const near = foes.filter(q => D(q, a) < 3).length, nearS = foes.filter(q => Sim.dist(q.pos, s.pos) < 3).length;
          if (a.hp < .35 && nearS < near) return { v: .4, tg: a, to: [...s.pos] };
          const low = foes.find(q => q.hp < .25 && Sim.dist(q.pos, s.pos) < D(q, a) - 1.5); return low ? { v: .25, tg: a, to: [...s.pos] } : null;
        } },
    ] },
    // Q 예리한 표창: 제드와 그림자가 하나씩 — 같은 대상에 두 번째부터 60%
    Q: { shape: 'line', r: 925, w: 100, spd: 1700,
      fx: [{ dmg: 'Q', xf: (g, c, q) => 1 + .6 * Math.min(2, shadows(c.a, K.t(g)).filter(u => Sim.dist(u.pos, q.pos) < 925 / 150 + 1).length) }] },
    // E 그림자 베기: 제드 · 그림자 둘레 (피해는 한 번, 둔화는 그림자가 맞혀야). 챔피언을 맞히면 W 재사용 대기 감소
    E: { shape: 'self', rad: 290, hit: 'sure',
      hits(a, to, tg, foes) { const t = K.t(K.g), S = shadows(a, t); return foes.filter(q => D(q, a) < 2.7 || S.some(u => Sim.dist(u.pos, q.pos) < 2.7)); },
      fx: [{ dmg: 'E' }, { slow: .3, dur: 1.5, if: (g, c, q) => shadows(c.a, K.t(g)).some(u => Sim.dist(u.pos, q.pos) < 2.7) }],
      after: [{ cdr: { k: 'W', s: 2 }, if: (g, c) => c.hits.length > 0 }] },
    // R 죽음의 표식: 대상 뒤로 (0.75초 대상 지정 불가) · 원래 자리에 그림자 · 3초 뒤 그동안 준 피해의 25/40/55% · 다시 쓰면 그림자와 자리 바꾸기
    R: { win: 6, cdFirst: 1, stages: [
      { shape: 'target', r: 625, hit: 'sure', kind: 'dash',
        self: [{ call(g, c) { K.summon(g, c.a, { name: 'rshadow', dur: 6, follow: false, max: 1 }, { ...c, to: [...c.a.pos] }); K.st(c.a).units.slice(-1)[0].pos = [...c.a.pos]; } }, { buff: 'untarget', v: 1, dur: .75 }, { dash: 'behind' }],
        fx: [{ dmg: 'R' }, { call(g, c, q) { K.st(q).zm = { a: c.a, d: 0, until: K.t(g) + 3 }; } },
          { delay: 3, always: 1, call(g, c, q) { const m = q.k3 && q.k3.zm; if (!m || q.dead) return; q.k3.zm = null; const fr = m.d * [.25, .4, .55][Sim3.rank(c.a, 'R') - 1]; if (fr > 0) Sim3.deal(g, c.a, q, fr, g.fights.find(x => x.mem.has(q)), { tag: 'skill:R' }); } }],
        dmgEst(g, a, q) { return .25 + .1 * Sim3.rank(a, 'R'); },   // 표식 동안 Q · E · 평타로 넣는 몫 (최대 체력 비율 어림)
        bonus(g, a, tg) { return (Sim.isCarry(tg) ? .1 : 0) + (tg.hp < .6 ? .1 : 0); } },
      { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g, c) { const s = K.st(c.a).units.find(u => u.name === 'rshadow' && u.until > K.t(g)); if (s) { const p0 = [...c.a.pos]; Sim3.move(g, c.a, s.pos); s.pos = p0; } } }],
        when(g, f, a, foes) { const s = K.st(a).units.find(u => u.name === 'rshadow' && u.until > K.t(g)); if (!s || a.hp > .35) return null; return foes.filter(q => Sim.dist(q.pos, s.pos) < 3).length < foes.filter(q => D(q, a) < 3).length ? { v: .45, tg: a, to: [...s.pos] } : null; } },
    ] },
  });
})();
