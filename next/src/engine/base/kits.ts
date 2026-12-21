// @ts-nocheck — 5단계 1차 옮김: 옛 js/kits.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Kits)를 채운다
//   옛 파일 끝의 '엔진에 붙이기'(Sim 함수 감싸기)는 flow/core.ts의 'v3 한 벌'로 옮겼다
// 챔피언 키트: 사용자가 직접 정한 스킬 운용 (언제 쓰는지 · 색 · 관통 · 고유 자원 · 콤보 · 폼 체인지)
//  수치(피해 · 사거리 · 재사용 · 보호막)는 데이터(js/champstats.js, data/champ-*.json)에서, 운용만 여기서 정한다.
//  키트가 있는 챔피언은 Skills.cast 대신 Kits.cast로 스킬을 고르고, 한타 밖에서도(라인 클리어 · 견제 · 자원 관리) 스킬을 쓴다.
//
//  상황(ctx):  clear 라인 클리어 · poke 견제 · farm 라인이 불리할 때 포탑 밑 미니언 챙기기 · trade 맞딜(라인 교전)
//              tf 한타(4인 이상) · chase 추격 · flee 도주 · pick 암살 · heat 과열 유지(럼블)
//  효과:  p.km 주는 피해 배율 · v.vuln 받는 피해 배율 · v.cc 행동 불가(기절 · 에어본 · 제압) · v.slow 둔화 · 보호막(데이터)
import { DMath } from '../../core/dmath';
import { def } from '../combat/def';

export const ENV = ["Sim", "Sim2", "Rift", "Kits", "Skills", "CStats", "G"] as const;

// 옛 코드가 부르는 다른 엔진 객체. 이 파일이 설치될 때 아직 없는 것(뒤 파일이 만드는 Sim 등)은 나중에 link()로 다시 잇는다
let Sim, Sim2, Rift, Kits, Skills, CStats, G;
export const link = (env) => { ({ Sim, Sim2, Rift, Kits, Skills, CStats, G } = env); };

export const install = (env) => {
  link(env);
  def(Kits, {
    K: {
      // ---------- 럼블: 열기 0~100 (스킬마다 +20), 50 이상 위험 상태(스킬 50% 강화), 100이면 과열(스킬 봉인 · 평타 강화, 1:1 최강) ----------
      Rumble: {
        res: 'heat',
        Q: { shape: 'cone', pierce: true, col: '255,154,60', colHot: '217,86,15', range: 600, clr: .7, use: ['clear', 'poke', 'heat', 'trade', 'tf'] },
        W: { shape: 'self', col: '255,154,60', colHot: '217,86,15', use: ['chase', 'flee', 'heat'] },
        E: { shape: 'line', pierce: false, col: '201,209,219', range: 850, charges: 2, clr: .3, use: ['farm', 'poke', 'heat', 'chase', 'trade'] },
        R: { shape: 'wall', col: '255,138,128', range: 1700, use: ['tf', 'finish'], skill: true },
      },
      // ---------- 암베사: Q 1타를 맞혀야 2타, E는 맞히면 한 번 더. Q · W · E 관통. R 대상에게 기절 + 뒤로 이동 + 능력치 상승 ----------
      Ambessa: {
        Q: { shape: 'cone', pierce: true, col: '255,150,50', range: 475, clr: .5, use: ['trade', 'tf', 'chase', 'flee', 'clear'], next: { key: 'Q', name: '파멸의 일격', shape: 'line', needHit: true } },
        W: { shape: 'self', pierce: true, col: '255,150,50', use: ['trade', 'tf', 'flee', 'chase'] },
        E: { shape: 'circle', pierce: true, col: '201,209,219', range: 350, clr: .4, use: ['trade', 'tf', 'chase', 'flee', 'clear'], next: { key: 'E', shape: 'dash', needHit: true } },
        R: { shape: 'line', col: '235,60,60', range: 1250, use: ['chase', 'pick', 'tf'], ult: 'ambessa' },
      },
      // ---------- 크산테: 기본 ↔ 총공세(R 뒤). Q 3타는 끌어당기며 에어본, W 차징, E 보호막 돌진, R 대상 납치(벽 근처면 벽 끝까지 끌고 가 제압) ----------
      KSante: {
        res: 'allout',
        Q: { shape: 'line', pierce: true, col: '214,184,120', range: 465, clr: .22, use: ['trade', 'clear', 'poke', 'tf', 'chase'] },
        W: { shape: 'line', col: '214,184,120', range: 450, use: ['trade', 'flee', 'tf', 'chase'], charge: true },
        E: { shape: 'dash', col: '214,184,120', range: 250, use: ['trade', 'chase', 'flee', 'tf'] },
        R: { shape: 'target', col: '214,184,120', range: 350, use: ['tf', 'pick', 'trade'], ult: 'ksante' },
      },
    },
    // 챔피언별 라인 클리어 속도 (평타 · 스킬로 웨이브를 정리하는 빠르기, 1 = 보통 · 0.62 ~ 1.4). 스킬 하나의 클리어량은 각 스킬의 clr
    //   값: data/champ-clear.json (tools/clear-auto.py — 광역 범위 · 피해 · 재사용 · 마나를 종합한 등급, 시비르 1.4 최고 · 베인 · 쉔 .62)
    //   데이터를 못 받았을 때만 아래 CLEAR
    CLEAR: { Rumble: 1.2, Ambessa: .95, KSante: .72 },
    clearOf(c, m = 14) {
      // 데이터: [초반(4레벨 · ~6분), 중반(14분), 후반(25분~)] — 사이는 이어서. 메이지 · 성장형은 초반이 느리고 후반이 빠르다
      const d = typeof CStats !== 'undefined' && CStats.clear && CStats.clear[c];
      if (!d) return this.CLEAR[c] ?? 1;
      if (!Array.isArray(d)) return d;
      return m <= 6 ? d[0] : m <= 14 ? d[0] + (d[1] - d[0]) * (m - 6) / 8 : m <= 25 ? d[1] + (d[2] - d[1]) * (m - 14) / 11 : d[2];
    },
    // 직접 설계한 키트 (고유 자원 · 연계 · 폼 체인지 · 한타 운용까지): 럼블 · 크산테 · 암베사
    custom(c) { return !!this.K[c]; },
    // 자동 키트: 직접 설계하지 않은 챔피언도 라인에서 스킬을 쓴다 (클리어 · 견제 · 포탑 밑 챙기기).
    //   데이터(스킬 종류 · 모양 · 사거리 · 피해 유무 · 마나)로 정한다 — 피해가 있는 범위 스킬은 클리어, 사거리가 긴 피해 스킬은 견제, 돌진 · 진입기는 라인에서 아끼고, 본인 · 팀원 강화 · 도주기는 쓰지 않는다.
    //   예전에는 직접 설계한 세 챔피언만 라인에서 스킬을 써서 킬이 다른 챔피언의 2~5배였다 (베타 점검). 한타 운용은 공통 Skills.cast
    _auto: {},
    allout(p) { return !!(p.kit && p.kit.allout > (Sim.T ?? 0)); },
    hpCap(p, g) { return p.kit && p.kit.allout > g.t ? .65 : 1; },
    vamp(g, a, v, dmg) {
      if (!this.allout(a) || a.dead || typeof CStats === 'undefined') return;
      const A = CStats.now(a), V = CStats.now(v); if (!A || !V) return;
      a.hp = Math.min(.65, a.hp + dmg * V.maxHP / A.maxHP * .2);
    },
    ready(g, p, key) {
      const k = this.on(p), d = this.def(p.c)[key]; if (!d) return false;
      if (this.over(p, g)) return false;                                     // 과열 중에는 스킬 봉인
      if (key === 'R' && (p.lvl < 6 || (p.kit.rAt || 0) > g.t)) return false;
      if (d.charges) return k.charges > 0 && g.t >= (k.cd[key] || 0);
      if (key !== 'R' && g.t < (k.cd[key] || 0)) return false;
      if (typeof CStats !== 'undefined' && p.mpMax && !this.allout(p) && CStats.cost(p, key) > p.mpCur) return false;   // 총공세 스킬은 소모 없음
      return true;
    },
    // 1초마다 (Sim.step 뒤): 자원 · 충전 · 콤보 대기열 · 한타 밖 스킬
    tick(g) {
      Sim.T = g.t;
      for (const p of g.pl) {
        if (!this.has(p.c)) continue;
        const k = this.on(p), d = this.def(p.c);
        if (p.dead || p.recall) { k.q = []; if (p.dead) { k.heat = 0; k.stack = 0; k.allout = 0; } continue; }
        // 럼블 열기: 3초 동안 스킬을 안 쓰면 초당 10씩 식는다. 과열이 끝나면 0
        if (d.res === 'heat') { if ((k.over || 0) > 0 && k.over <= g.t) { k.over = 0; k.heat = 0; } else if (!k.over && g.t - k.lastCast > 3) k.heat = Math.max(0, k.heat - 10); }
        if (d.E && d.E.charges && k.charges < d.E.charges && g.t >= k.chT) { k.charges++; k.chT = g.t + this.cdOf(p, 'E'); }
        if (this.busy(g, p)) continue;
        // 한타 밖: 라인에서 클리어 · 견제 · 포탑 밑 챙기기 · 과열 유지
        this.laneCast(g, p);
      }
    },
    // ---------- 한타 안 (Skills.cast에서 키트 챔피언만 넘어온다) ----------
    cast(g, f, p, live) {
      const k = this.on(p), D = Sim.dist;
      if (p.recall || p.tpCh || (p.cc || 0) > g.t) return;
      const foes = live.filter(q => q.side !== p.side && !q.dead), tg0 = p.hitTo && !p.hitTo.dead && foes.includes(p.hitTo) ? p.hitTo : foes.slice().sort((a, b) => D(a.pos, p.pos) - D(b.pos, p.pos))[0];
      // 콤보 대기열 (Q 2타 · E 재사용 · W→Q 등): 조건이 맞으면 바로 이어 쓴다
      if (k.q.length && k.q[0].at <= g.t) {
        const n = k.q.shift(), tg = n.tg && !n.tg.dead ? n.tg : tg0;
        if (tg && D(tg.pos, p.pos) < 9) { this.fire(g, p, n.key, { ctx: 'combo', tg, at: tg.pos, big: f.size >= 4, follow: n, f }); return; }
      }
      if (p.forceR === g.t && this.ready(g, p, 'R') && tg0) { p.forceR = 0; this.fire(g, p, 'R', { ctx: 'pick', tg: tg0, at: tg0.pos, big: true, foes, f }); return; }   // 점멸 이니시 직후 궁
      if (g.r() > .8) return;                                                // 1초에 매번 쓰지는 않는다
      const low = p.hp < .3 || p.fled, size = f.size || f.mem.size;
      const fleeing = tg0 && (tg0.fled || (tg0.hp < .25 && D(tg0.pos, p.pos) > p.rng));
      const ctxs = low ? ['flee'] : fleeing ? ['chase', 'finish', 'pick'] : size >= 4 ? ['tf', 'pick', 'trade'] : ['trade', 'pick'];
      if (p.c === 'Rumble' && !low && k.heat < 100) ctxs.push('heat');
      const order = p.c === 'KSante' ? ['R', 'W', 'Q', 'E'] : ['R', 'E', 'Q', 'W'];   // 크산테: W(돌진 · 총공세 고정 피해)로 열고 Q
      for (const ctx of ctxs) for (const key of order) {
        const s = this.K[p.c][key];
        if (!s || !s.use.includes(ctx) || !this.ready(g, p, key)) continue;
        const tg = this.target(g, p, key, ctx, foes, tg0); if (!tg && !['W'].includes(key) && s.shape !== 'self') continue;
        if (tg && s.range && D(tg.pos, p.pos) > this.R(s.range) + 1) continue;
        if (key === 'R' && !this.ultOk(g, p, ctx, tg, foes, size)) continue;
        this.fire(g, p, key, { ctx, tg, at: tg ? tg.pos : p.pos, big: size >= 4, foes, f });
        return;
      }
    },   // 총공세 중에도 추가 방어 · 마저 계수는 그대로 (줄어든 건 기본 수치)
    // 스킬 한 방의 실제 피해 (물리는 방어력으로 줄고, 고정은 그대로). 엔진 1초 ≈ 실제 2초라 교전 피해와 같은 눈금(× FIGHT_K · STAT_K / 2)으로
    //  d = { p 물리, m 마법, t 고정 } (실제 수치). k: 추가 배율 (럼블 위험 상태 등). floor: 이 아래로는 안 깎는다 (라인 견제)
    SKILL_K: .9,   // 자동 키트 · 평타 강화형 스킬 피해가 더해져 전체 킬이 늘어 맞춘 눈금 (경기당 킬 30대 초반)
    CUSTOM_K: .85,
    deal(g, a, v, d, f, k = 1, floor = 0) {
      if (!d || !v || v.dead || typeof CStats === 'undefined') return 0;
      const A = CStats.now(a), V = CStats.now(v); if (!A || !V) return 0;
      const ea = Math.max(0, V.arm * (1 - A.armPen) - A.leth), em = Math.max(0, V.mr * (1 - A.mpenP) - A.mpen);
      let dmg = ((d.p || 0) * 100 / (100 + ea) + (d.m || 0) * 100 / (100 + em) + (d.t || 0)) / V.maxHP * Sim.FIGHT_K * Sim.STAT_K / 2 * this.SKILL_K * k * ((v.fx || {}).takeDmg || 1) * ((a.exh || 0) > g.t ? .6 : 1);
      if (floor) dmg = Math.min(dmg, Math.max(0, v.hp - floor));
      if (v.sh && v.sh.until > g.t && v.sh.v > 0) { const ab = Math.min(v.sh.v, dmg); v.sh.v -= ab; dmg -= ab; a.dmg = (a.dmg || 0) + ab * Sim.hpOf(v); }
      if (dmg <= 0) return 0;
      v.hp -= dmg; this.vamp(g, a, v, dmg); a.dmg = (a.dmg || 0) + dmg * Sim.hpOf(v);
      f ||= g.fights.find(x => x.mem.has(v));
      if (f) { const ctb = f.dmg.get(v) || new Map(); ctb.set(a, (ctb.get(a) || 0) + dmg); f.dmg.set(v, ctb); }
      v.lastHit = a; v.lastHitT = g.t;
      if (v.hp <= 0) {
        const helpers = f ? [...(f.dmg.get(v) || new Map()).keys()].filter(x => x !== a && !x.dead) : [];
        Sim.kill(g, a, v, helpers, Sim.dist(a.pos, v.pos) > 10); if (f) { f.kills[a.side]++; (f.kb ||= new Map()).set(a, (f.kb.get(a) || 0) + 1); }
      }
      return dmg;
    },   // 탈진: 주는 피해 40% 감소
  });
};
