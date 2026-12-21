// 레거시 모드: 그해 아이템 효과 (지금 아이템 효과 js/items3.js 에 없는 것만 더한다. 능력치는 data/past/<연도>/item-stats.json)
//  레거시 데이터일 때만 js/legacy.js 가 ItemsPast.install(연도)를 부른다 → 지금 커리어 경기에는 아무 영향 없음
//  수치는 그해 패치(2022 = 12.18) 설명을 기준으로 한 어림. 같은 이름 아이템은 items3.js의 지금 효과를 그대로 쓴다
const ItemsPast = {
  installed: 0,
  install(y) {
    if (this.installed || typeof Sim3 === 'undefined' || typeof Items3 === 'undefined') return;
    if (y >= 2021 && y <= 2023) { this.y2022(); this.installed = y; }
  },
  // 2022 (12.18): 신화 아이템 중심
  y2022() {
    const I = Items3, has = (p, n) => p.inv && I.has(p, n), near = (g, p, f, r, foe) => [...f.mem].filter(q => (foe ? q.side !== p.side : q.side === p.side) && !q.dead && Sim.dist(q.pos, p.pos) < r);
    const bonusHP = (p, A) => A.maxHP - (CStats.of(p.c).hp + CStats.of(p.c).hpL * CStats.grow(p.lvl));
    const hit1 = (g, a, v, f, d) => { if (v && !v.dead) Sim3.deal(g, a, v, Sim3.frac(a, v, d) * Sim3.mul(g, a, v, true), f, { tag: 'item' }); };

    // ---------- 평타 ----------
    Sim3.hook('hit', (g, a, v, ctx) => {
      const A = CStats.now(a), V = CStats.now(v), t = I.T(g), r = ctx.r; if (!A || !V) return;
      // 신성한 파괴자: 스킬 뒤 평타 (1.5초) — 대상 최대 체력 12%(원거리 9%) + 그 피해의 일부 회복
      if (a.sbD && a.sbD > t - 10 && has(a, 'Divine Sunderer') && I.cd(a, 'sbD', t, 1.5)) {
        a.sbD = 0; const d = Math.max(I.base(A) * 1.5, V.maxHP * (I.ranged(a) ? .09 : .12)); r.p += d; Sim3.heal(g, a, d * (I.ranged(a) ? .39 : .65) * .5);
      }
      // 드락사르의 황혼검: 챔피언마다 15초에 한 번 추가 물리 피해
      if (has(a, 'Duskblade of Draktharr') && I.cd(a, 'dusk:' + g.pl.indexOf(v), t, 15)) r.p += 75 + A.bonusAD * .3;
      // 밤의 수확자 · 루덴은 스킬 쪽
    });
    // 신성한 파괴자의 주문검 표시 (지금 아이템의 주문검 a.sb와 따로)
    Sim3.hook('skill', (g, a, _, ctx) => {
      const A = CStats.now(a), t = I.T(g), hits = ctx.hits || []; if (!A) return;
      if (has(a, 'Divine Sunderer')) a.sbD = t;
      if (!hits.length) return;
      // 루덴의 폭풍: 10초에 한 번 스킬 적중 시 추가 마법 피해 (대상 + 주변 최대 3명은 어림으로 1.5배)
      if (has(a, "Luden's Tempest") && I.cd(a, 'luden', t, 10)) hit1(g, a, hits[0], ctx.f, { m: (100 + A.ap * .1) * 1.5 });
      // 밤의 수확자: 챔피언마다 45초에 한 번 추가 마법 피해
      if (has(a, 'Night Harvester')) hits.forEach(v => { if (I.cd(a, 'nh:' + g.pl.indexOf(v), t, 45)) hit1(g, a, v, ctx.f, { m: 125 + A.ap * .15 }); });
      // 제국의 명령: 둔화 · 속박을 건 대상에게 아군이 맞히면 추가 피해 (어림: 8초에 한 번 내가 직접)
      if (has(a, 'Imperial Mandate') && I.cd(a, 'mandate', t, 8)) hit1(g, a, hits[0], ctx.f, { m: 90 + 10 * a.lvl });
    });

    // ---------- 피해 배율 ----------
    Sim3.hook('amp', (g, a, v) => {
      let k = 1;
      // 저녁갑주: 내가 건 군중 제어에 맞은 적은 받는 피해 10% 증가 (어림: 같은 싸움에 있는 우리 팀 누군가가 가졌으면 5%)
      const f = g.fights.find(x => x.mem.has(a));
      if (f && [...f.mem].some(q => q.side === a.side && !q.dead && has(q, 'Evenshroud'))) k *= 1.05;
      return k;
    });

    // ---------- 받는 피해 ----------
    Sim3.hook('take', (g, a, v, ctx) => {
      const t = I.T(g); if (!v.inv) return;
      // 부서진 여왕의 왕관: 최근 피해를 받지 않았으면 받는 피해 크게 감소 (어림: 15초에 한 번 그 피해 75% 감소)
      if (has(v, 'Crown of the Shattered Queen') && I.cd(v, 'crown', t, 15)) ctx.fr *= .25;
    });

    // ---------- 1초마다 (싸움 중) ----------
    Sim3.hook('tick', (g, p) => {
      if (!p.inv || !p.inv.length) return;
      const t = g.t, f = g.fights.find(x => x.mem.has(p)); if (!f) return;
      const A = CStats.now(p); if (!A) return;
      const foes = near(g, p, f, 2.5, true), far = near(g, p, f, 6, true), us = near(g, p, f, 6, false);
      const low = L => L.slice().sort((x, y) => x.hp - y.hp)[0];
      // 불타는 아이템: 터보 화공 탱크 · 서리불꽃 건틀릿 (태양불꽃 방패와 같은 방식)
      const burn = has(p, 'Turbo Chemtank') || has(p, 'Frostfire Gauntlet') ? 12 + bonusHP(p, A) * .01 : 0;
      if (burn > 0) foes.forEach(q => hit1(g, p, q, f, { m: burn }));
      if (has(p, 'Frostfire Gauntlet') && foes.length) foes.forEach(q => { q.slow = Math.max(q.slow || 0, t + 1); q.slowV = Math.max(q.slowV || 0, .15); });
      if (!far.length) return;
      // 돌풍: 90초에 한 번 돌진 + 체력이 가장 낮은 적에게 미사일 3발 (낮을수록 강하게)
      if (has(p, 'Galeforce') && I.cd(p, 'gale', t, 90)) { const v = low(far); hit1(g, p, v, f, { p: (180 + A.bonusAD * .45) * (1 + .5 * (1 - v.hp)) }); }
      // 자객의 발톱: 90초에 한 번 돌진 + 물리 피해
      if (has(p, "Prowler's Claw") && I.cd(p, 'claw', t, 90)) hit1(g, p, low(far), f, { p: 75 + A.bonusAD * .3 });
      // 선혈포식자: 15초마다 주변 적에게 기본 공격력 175% + 맞힌 챔피언마다 회복
      if (has(p, 'Goredrinker') && foes.length && I.cd(p, 'gore', t, 15)) { foes.forEach(q => hit1(g, p, q, f, { p: I.base(A) * 1.75 })); Sim3.heal(g, p, (I.base(A) * .25 + (1 - p.hp) * A.maxHP * .1) * foes.length); }
      // 발걸음 분쇄기: 15초마다 주변 적에게 기본 공격력 80% + 둔화
      if (has(p, 'Stridebreaker') && foes.length && I.cd(p, 'stride', t, 15)) foes.forEach(q => { hit1(g, p, q, f, { p: I.base(A) * .8 }); q.slow = Math.max(q.slow || 0, t + 3); q.slowV = Math.max(q.slowV || 0, .4); });
      // 만년서리: 30초마다 가까운 적에게 마법 피해 + 속박 1.5초
      if (has(p, 'Everfrost') && I.cd(p, 'ever', t, 30)) { const v = low(far); hit1(g, p, v, f, { m: 100 + A.ap * .3 }); v.cc = Math.max(v.cc || 0, t + 1.5); }
      // 월석 재생기: 싸움 중 가장 다친 아군 회복 (2초마다 어림)
      if (has(p, 'Moonstone Renewer') && us.length && t % 2 === 0) { const q = low(us); if (q.hp < .95) Sim3.heal(g, q, 45 * (1 + A.hsp)); }
      // 슈렐리아의 군가: 큰 싸움에서 90초에 한 번 주변 아군 짧은 보호 (이동 속도 대신 어림)
      if (has(p, "Shurelya's Battlesong") && f.size >= 6 && I.cd(p, 'shurelya', t, 90)) us.forEach(q => Sim3.addShield(g, q, 60 / Sim3.maxHP(q), 2));
    });
  },
};
