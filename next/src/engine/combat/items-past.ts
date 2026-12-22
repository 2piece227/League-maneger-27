// 그해 아이템 효과 (레거시 모드): 지금 아이템 효과(items3.ts)에 없는 것만 더한다. 능력치는 data/past/era/<연도>/item-stats.json
//   createEngine의 itemsYear가 2021~2023일 때만 훅을 단다 → 지금 커리어 경기에는 아무 영향 없음
//   기본 수치는 12.18 · 13.19 게임 데이터 값. 이동 · 은신처럼 엔진에 없는 효과와 조건은 어림. 같은 이름 아이템은 items3의 지금 효과를 그대로 쓴다
import type { MatchPlayer, Fight } from '../types';
import type { Game, Dict } from '../types';

/** y: 지금 쓰는 아이템 자료의 연도 (0 = 지금 자료, 해가 바뀌면 legacy/source.ts가 바꾼다) · on: 신화 효과를 단 엔진인가 */
export const itemsPast = { y: 0, on: false };

// 신화 아이템 지속 효과: 가진 다른 전설 아이템 하나마다 더해지는 능력치 (12.18 · 13.19 게임 데이터의 Mythic… 값)
//  arm/mr/hp/ap/ad/ah/leth/mpen/ms = 고정값 · msP/armPen/mpenP/omni/hsp/hpP = 비율 · as = 공격 속도 %
const MYTHIC: Record<number, Record<string, Dict>> = (() => {
  const both = {
    'Crown of the Shattered Queen': { msP: .01, ap: 8 }, 'Divine Sunderer': { armPen: .03, mpenP: .03 }, 'Duskblade of Draktharr': { ah: 5, ms: 5 }, Eclipse: { armPen: .04, ms: 5 },
    Evenshroud: { arm: 5, mr: 5 }, Everfrost: { ap: 10 }, 'Hextech Rocketbelt': { mpen: 5 }, "Liandry's Anguish": { ah: 5 }, "Luden's Tempest": { mpen: 5 }, 'Night Harvester': { ah: 5 },
    'Locket of the Iron Solari': { arm: 2, mr: 2 }, Riftmaker: { omni: .02, ap: 8 }, "Shurelya's Battlesong": { ah: 5 }, Stridebreaker: { msP: .02 }, 'Trinity Force': { ad: 3, ah: 3, ms: 3 },
  };
  return {
    2022: { ...both, 'Frostfire Gauntlet': { hp: 100 }, Galeforce: { msP: .02 }, Goredrinker: { ah: 7 }, 'Immortal Shieldbow': { ad: 5, hp: 70 }, 'Imperial Mandate': { ap: 15 }, 'Kraken Slayer': { as: 10 },
      'Moonstone Renewer': { hsp: .05 }, "Prowler's Claw": { leth: 5, ms: 5 }, 'Sunfire Aegis': { hp: 50 }, 'Turbo Chemtank': { ah: 5, hp: 50 } },   // 월석: 회복량 +8을 회복 효과로 어림
    2023: { ...both, 'Echoes of Helia': { ah: 5 }, Galeforce: { ad: 5 }, Goredrinker: { hp: 75, ah: 3 }, "Guinsoo's Rageblade": { armPen: .05, mpenP: .06 }, Heartsteel: { hpP: .01 }, 'Iceborn Gauntlet': { hp: 50 },
      'Infinity Edge': { ad: 5 }, "Jak'Sho, The Protean": { arm: 5, mr: 5 }, 'Moonstone Renewer': { hsp: .05 }, 'Navori Quickblades': { ad: 5 }, 'Radiant Virtue': { hp: 75 }, 'Rod of Ages': { ah: 5 }, "Youmuu's Ghostblade": { ad: 7 } },
  };
})();
/** 새로 계산한 능력치 s에 신화 지속 효과를 더한다 (CStats.now가 새 객체를 만들 때 한 번) */
export function mythicStats(p: MatchPlayer, s: Dict, items: Dict | undefined, base: Dict): void {
  const M = MYTHIC[itemsPast.y]; if (!M || !p.inv) return;
  const my = p.inv.find((i: any) => M[i.n]); if (!my) return;
  // 전설 아이템: 장화 · 소모품 · 재료 · 신화 빼고 완성 아이템
  const n = p.inv.filter((i: any) => { const o = items && items[i.n]; return !!o && !o.mythic && !o.boots && o.gold >= 2200 && !(o.tags || []).includes('Consumable'); }).length; if (!n) return;
  const b = M[my.n]!, add = (k: string, v: number | undefined) => { if (v) s[k] = (s[k] || 0) + v * n; };
  add('maxHP', b.hp); add('ad', b.ad); add('bonusAD', b.ad);
  ['ap', 'arm', 'mr', 'ah', 'leth', 'mpen', 'ms', 'armPen', 'mpenP', 'omni', 'hsp'].forEach(k => add(k, b[k]));
  if (b.hpP) s.maxHP *= 1 + b.hpP * n;
  if (b.msP) s.ms *= 1 + b.msP * n;
  if (b.as) s.as = Math.min(2.5, s.as + (base.asR || base.as) * b.as * n / 100);
}

/** 신화 아이템 시대(2021~2023)에 시작한 커리어의 엔진에만 훅을 단다 */
export const installPast = (env: Dict, year: number) => {
  if (year < 2021 || year > 2023) return;
  itemsPast.y = year; itemsPast.on = true;
  const { Sim, Sim3, CStats, Items3: I } = env;
  const has = (p: MatchPlayer, n: string) => p.inv && I.has(p, n), near = (g: Game, p: MatchPlayer, f: Fight, r: number, foe: boolean): any[] => [...f.mem].filter((q: MatchPlayer) => (foe ? q.side !== p.side : q.side === p.side) && !q.dead && Sim.dist(q.pos, p.pos) < r);
  const bonusHP = (p: MatchPlayer, A: any) => A.maxHP - (CStats.of(p.c).hp + CStats.of(p.c).hpL * CStats.grow(p.lvl));
  const hit1 = (g: Game, a: MatchPlayer, v: MatchPlayer, f: Fight, d: Dict) => { if (v && !v.dead) Sim3.deal(g, a, v, Sim3.frac(a, v, d) * Sim3.mul(g, a, v, true), f, { tag: 'item' }); };

  // ---------- 평타 ----------
  Sim3.hook('hit', (g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) => {
    const A = CStats.now(a), V = CStats.now(v), t = I.T(g), r = ctx.r; if (!A || !V) return;
    // 신성한 파괴자: 스킬 뒤 평타 (1.5초) — 기본 공격력 125%(2023: 160%) + 대상 최대 체력 6%(2023: 4%, 원거리 절반) + 그 피해의 55% 회복
    if (a.sbD && a.sbD > t - 10 && has(a, 'Divine Sunderer') && I.cd(a, 'sbD', t, 1.5)) {
      a.sbD = 0; const n = itemsPast.y >= 2023, d = I.base(A) * (n ? 1.6 : 1.25) + V.maxHP * (n ? .04 : .06) * (I.ranged(a) ? .5 : 1); r.p += d; Sim3.heal(g, a, d * .55 * (I.ranged(a) ? .6 : 1));
    }
    // 드락사르의 황혼검 (2022): 챔피언마다 15초에 한 번 추가 물리 피해 (2023은 스킬 피해 증폭 → 아래 amp)
    if (itemsPast.y < 2023 && has(a, 'Duskblade of Draktharr') && I.cd(a, 'dusk:' + g.pl.indexOf(v), t, 15)) r.p += I.ranged(a) ? 55 + A.bonusAD * .25 : 75 + A.bonusAD * .3;
    // 밤의 수확자 · 루덴은 스킬 쪽
  });
  // 신성한 파괴자의 주문검 표시 (지금 아이템의 주문검 a.sb와 따로)
  Sim3.hook('skill', (g: Game, a: MatchPlayer, _: any, ctx: any) => {
    const A = CStats.now(a), t = I.T(g), hits = ctx.hits || []; if (!A) return;
    if (has(a, 'Divine Sunderer')) a.sbD = t;
    if (!hits.length) return;
    // 루덴의 폭풍: 10초에 한 번 스킬 적중 시 추가 마법 피해 (대상 + 주변 최대 3명은 어림으로 1.5배)
    if (has(a, "Luden's Tempest") && I.cd(a, 'luden', t, 10)) hit1(g, a, hits[0], ctx.f, { m: (100 + A.ap * .1) * 1.5 });
    // 밤의 수확자: 챔피언마다 30초에 한 번 추가 마법 피해
    if (has(a, 'Night Harvester')) hits.forEach((v: MatchPlayer) => { if (I.cd(a, 'nh:' + g.pl.indexOf(v), t, 30)) hit1(g, a, v, ctx.f, { m: 125 + A.ap * .15 }); });
    // 제국의 명령: 둔화 · 속박을 건 대상에게 아군이 맞히면 추가 피해 (대상마다 6초에 한 번. 처음 피해 45~75 + 아군 피해 90~150을 한 번에, 스킬의 절반만 둔화 · 속박이라 보고 어림)
    if (has(a, 'Imperial Mandate') && I.cd(a, 'mandate:' + g.pl.indexOf(hits[0]), t, 6)) hit1(g, a, hits[0], ctx.f, { m: (itemsPast.y >= 2023 ? 120 + 60 * (a.lvl - 1) / 17 : 135 + 90 * (a.lvl - 1) / 17) * .5 });
  });

  // ---------- 피해 배율 ----------
  Sim3.hook('amp', (g: Game, a: MatchPlayer, v: MatchPlayer) => {
    let k = 1;
    // 저녁갑주: 내가 건 군중 제어에 맞은 적은 받는 피해 10%(2023: 7%) 증가 (어림: 같은 싸움에 있는 우리 팀 누군가가 가졌으면 그 절반)
    const f = g.fights.find((x) => x.mem.has(a));
    if (f && [...f.mem].some((q) => q.side === a.side && !q.dead && has(q, 'Evenshroud'))) k *= itemsPast.y >= 2023 ? 1.035 : 1.05;
    // 드락사르의 황혼검 (2023): 대상이 다칠수록 스킬 피해 최대 18% 증가 (어림: 평타가 섞이므로 최대 14%)
    if (itemsPast.y >= 2023 && has(a, 'Duskblade of Draktharr')) k *= 1 + .14 * Math.min(1, (1 - v.hp) / .7);
    return k;
  });

  // ---------- 받는 피해 ----------
  Sim3.hook('take', (g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) => {
    const t = I.T(g); if (!v.inv) return;
    // 부서진 여왕의 왕관: 최근 피해를 받지 않았으면 받는 피해 크게 감소 (40초에 한 번 그 피해 75%, 2023은 40% 감소)
    if (has(v, 'Crown of the Shattered Queen') && I.cd(v, 'crown', t, 40)) ctx.fr *= itemsPast.y >= 2023 ? .6 : .25;
  });

  // ---------- 1초마다 (싸움 중) ----------
  Sim3.hook('tick', (g: Game, p: MatchPlayer) => {
    if (!p.inv || !p.inv.length) return;
    const t = g.t, f = g.fights.find((x) => x.mem.has(p)); if (!f) return;
    const A = CStats.now(p); if (!A) return;
    const foes = near(g, p, f, 2.5, true), far = near(g, p, f, 6, true), us = near(g, p, f, 6, false);
    const low = (L: any[]) => L.slice().sort((x, y) => x.hp - y.hp)[0];
    // 불타는 아이템: 터보 화공 탱크 · 서리불꽃 건틀릿 (태양불꽃 방패와 같은 방식)
    const burn = has(p, 'Turbo Chemtank') || has(p, 'Frostfire Gauntlet') ? 12 + bonusHP(p, A) * .01 : 0;
    if (burn > 0) foes.forEach(q => hit1(g, p, q, f, { m: burn }));
    if (has(p, 'Frostfire Gauntlet') && foes.length) foes.forEach(q => { q.slow = Math.max(q.slow || 0, t + 1); q.slowV = Math.max(q.slowV || 0, .15); });
    if (!far.length) return;
    // 돌풍: 110초(2023: 120초)에 한 번 돌진 + 체력이 가장 낮은 적에게 미사일 3발 (낮을수록 강하게)
    if (has(p, 'Galeforce') && I.cd(p, 'gale', t, itemsPast.y >= 2023 ? 120 : 110)) { const v = low(far); hit1(g, p, v, f, { p: (180 + A.bonusAD * .45) * (1 + .5 * Math.min(1, (1 - v.hp) / .7)) }); }
    // 자객의 발톱: 90초에 한 번 돌진 + 물리 피해 (2023: 돌진 · 은신 뒤 첫 평타, 어림 10초)
    if (has(p, "Prowler's Claw") && I.cd(p, 'claw', t, itemsPast.y >= 2023 ? 10 : 90)) hit1(g, p, low(far), f, { p: itemsPast.y >= 2023 ? 85 + A.bonusAD * .55 : 75 + A.bonusAD * .3 });
    // 선혈포식자: 15초마다 주변 적에게 기본 공격력 175% + 맞힌 챔피언마다 회복
    if (has(p, 'Goredrinker') && foes.length && I.cd(p, 'gore', t, 15)) { foes.forEach(q => hit1(g, p, q, f, { p: I.base(A) * 1.75 })); Sim3.heal(g, p, I.base(A) * .2 * foes.length + (1 - p.hp) * A.maxHP * .08); }
    // 발걸음 분쇄기: 15초마다 주변 적에게 기본 공격력 175% + 둔화
    if (has(p, 'Stridebreaker') && foes.length && I.cd(p, 'stride', t, 15)) foes.forEach(q => { hit1(g, p, q, f, { p: I.base(A) * 1.75 }); q.slow = Math.max(q.slow || 0, t + 3); q.slowV = Math.max(q.slowV || 0, .4); });
    // 만년서리: 30초마다 가까운 적에게 마법 피해 + 속박 1초
    if (has(p, 'Everfrost') && I.cd(p, 'ever', t, 30)) { const v = low(far); hit1(g, p, v, f, { m: 100 + A.ap * .3 }); v.cc = Math.max(v.cc || 0, t + 1); }
    // 월석 재생기: 싸움 중 가장 다친 아군 회복 (2초마다 어림)
    if (has(p, 'Moonstone Renewer') && us.length && t % 2 === 0) { const q = low(us); if (q.hp < .95) Sim3.heal(g, q, 60 * (1 + A.hsp)); }
    // 슈렐리아의 군가: 큰 싸움에서 90초에 한 번 주변 아군 짧은 보호 (이동 속도 대신 어림)
    if (has(p, "Shurelya's Battlesong") && f.size >= 6 && I.cd(p, 'shurelya', t, 90)) us.forEach(q => Sim3.addShield(g, q, 60 / Sim3.maxHP(q), 2));
  });
};
