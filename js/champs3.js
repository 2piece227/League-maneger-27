// 경기 엔진 v3: 챔피언 메커니즘 (설계: docs/engine-v3-plan.md 2.7)
//  기본은 스킬 데이터 자동 처리. 여기는 데이터로 안 나오는 것만 (패시브 · 중첩 · 튕김 · 소환수)
//  passive를 가진 챔피언은 combat3의 '일반 패시브 보정'을 받지 않는다 (두 번 세지 않게)
const Champs3 = {
  K: {
    // 루시안 패시브(빛의 집행자): 스킬을 쓰면 다음 평타가 두 번 (두 번째는 공격력 50~60%, 치명타 적용)
    Lucian: { passive: 1 },
    // 카이사 패시브(부식 상처): 평타마다 마법 피해 + 4중첩에서 터지면 잃은 체력 15% (+주문력 100당 6%)
    Kaisa: { passive: 1 },
    // 칼리스타 E(뽑아 찢기): 평타마다 창이 박히고 E로 터뜨린다 → 창 하나 몫을 평타에 붙인 기댓값
    Kalista: { passive: 1 },
    // 나피리 패시브(우리가 더 강하다): 사냥개 셋이 같은 대상을 문다
    Naafiri: { passive: 1 },
    // 시비르 W(튕기는 부메랑): 4초 동안 평타가 주변 적 둘에게 튕긴다
    Sivir: {},
    // 진 패시브: 4번째 발은 치명타 + 잃은 체력 15~25%
    Jhin: {},
  },
  // 공격 속도를 바꾸는 챔피언 (combat3 autoHit이 부른다)
  //  진: 공격 속도가 늘지 않고(추가 공속은 공격력으로) 4발 뒤 2.5초 장전 → 실제 초당 약 0.5발
  as(a, A) { return a.c === 'Jhin' ? .5 : A.as; },
  has(c, k) { const x = this.K[c]; return !!(x && x[k]); },
};

(() => {
  if (typeof Sim3 === 'undefined') return;
  const T = g => g.tt ?? g.t;
  Sim3.hook('skill', (g, a, _, ctx) => {
    const t = T(g);
    if (a.c === 'Lucian') a.lucP = t;
    if (a.c === 'Sivir' && ctx.s.key === 'W') a.sivW = t + 4;
  });
  Sim3.hook('hit', (g, a, v, ctx) => {
    const A = CStats.now(a), V = CStats.now(v), r = ctx.r, t = T(g); if (!A || !V) return;
    switch (a.c) {
      case 'Lucian':
        if (a.lucP && t - a.lucP < 3) { a.lucP = 0; r.p += A.ad * (a.lvl >= 13 ? .6 : a.lvl >= 7 ? .55 : .5) * (ctx.crit ? 1 + A.critX : 1); }
        break;
      case 'Kaisa': {
        r.m += 4 + a.lvl * 1.1 + A.ap * .12;
        const st = (v._kai ||= {}), n = st.t > t - 4 ? st.n + 1 : 1; st.t = t; st.n = n;
        if (n >= 4) { st.n = 0; r.m += (1 - v.hp) * V.maxHP * (.15 + A.ap / 100 * .06); }
        break;
      }
      case 'Kalista':
        r.p += (10 + a.lvl * 1.6 + A.ad * .25) * .5;   // 창 하나 (E로 다 터뜨리지 못하는 몫을 빼고 절반)
        break;
      case 'Jhin':
        if ((a._jh = (a._jh || 0) + 1) % 4 === 0) r.p += (ctx.crit ? 0 : A.ad * A.critX * .86) + (1 - v.hp) * V.maxHP * (a.lvl >= 11 ? .25 : a.lvl >= 6 ? .2 : .15);
        break;
      case 'Naafiri':
        r.p += 3 * (12 + a.lvl * 2.4 + A.bonusAD * .12);
        break;
      case 'Sivir':
        if (a.sivW > t && ctx.f) {
          [...ctx.f.mem].filter(q => q.side !== a.side && q !== v && !q.dead && Sim.dist(q.pos, v.pos) < 3.5).slice(0, 2)
            .forEach(q => Sim3.deal(g, a, q, Sim3.frac(a, q, { p: A.ad * .45 }) * Sim3.mul(g, a, q), ctx.f, { tag: 'skill:W' }));
        }
        break;
    }
  });
})();
