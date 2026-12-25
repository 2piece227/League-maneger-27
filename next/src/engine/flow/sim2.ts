// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — 4단계 1차 옮김: 옛 js/engine2.js의 Sim2(판단 · 전투 v2, v3 Sim3가 물려받는 바탕)를 그대로 옮겼다
//   옛 파일 맨 아래의 '엔진에 붙이기'(Sim 함수 17개를 g.v2면 바꾸던 것)는 flow/core.ts의 'v3 한 벌'로 옮겼다
//   주의: 덮어쓰기 표에서 Sim2.act · cast 등이 '안 불림'으로 나와도 kit3.js가 감싸며 원래 함수를 잡아 두고 부르므로 지우면 안 된다
// 경기 엔진 v2 (0.2.0부터 기본). 구버전(Sim)은 지우지 않고 바탕으로 쓰며, 경기(g.v2)마다 판단 · 전투 · 운영을 갈아 끼운다. 구버전으로 돌려 보려면 콘솔에서 Sim.V2 = false
//  그대로 쓰는 것: 맵 · 길찾기 · 웨이브 · 포탑 · 정글 동선 · 오브젝트 진행 · 상점 · 귀환 · 시야 · 해설
//  새로 짠 것:
//   전투  실제 초(0.25초씩 쪼개서) · 실제 스탯 · 평타/스킬/궁/소환사 주문을 하나의 행동 판단으로 (기대 피해 × 명중 − 위험). 재사용 대기는 스킬마다 하나(p.cd2)
//         데이터가 없는 본인 강화(패시브형) 스킬은 쓰지도 · 띄우지도 않는다. 묶기(기절 · 에어본 · 끌기 · 밀기)는 실제로 행동을 막는다
//   궁    전역 궁(이즈리얼 · 징크스 · 애쉬 · 세나 · 드레이븐 · 카서스 등)도 같은 길로: 실제 사거리 · 폭 · 날아가는 시간 · 피해로 맞는지 · 죽는지 정한다 (즉사 판정 없음)
//   예측  누가 이기나를 DPS × 유효 체력(란체스터)으로 계산. tpow를 이 값으로 바꿔 교전 · 다이브 · 오브젝트 · 수비 판단이 모두 같은 기준을 쓴다
//   판단  안개: 보이는(또는 방금 본) 상대만 보고 싸울지 정한다 · 대치가 길어지면 끊는다 · 팀 정비(5초마다)
//   라인전 사거리 차이 · 견제로 체력과 CS가 갈린다
//   능력치 선수 세부 능력치가 행동에 닿는다 (피지컬: 명중 · 반응속도: 회피 · 한타: 대상 선택 · 라인전: 견제 · 성장: 막타 · 침착함: 후퇴 판단 · 생존 · 이니쉬 · 보호 …)
import { DMath } from '../../core/dmath';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict, Pt } from '../types';

export const SIM2_ENV = ["Sim", "CStats", "Skills", "Kits", "Vision", "Rift", "Spells", "Style", "JunglePet"] as const;

/** 라인마다 맨 앞에 남은 건물 */
type Front = { lane: string; st: { kind: string; i?: number; pos: number[] } };

export const sim2Part: any = (env: Dict) => {
  const { Sim, CStats, Skills, Kits, Vision, Rift, Spells, Style, JunglePet } = env;
  return part({
    DT: .25,            // 교전 쪼개기 (초)
    K: .9,              // 전체 피해 배율 (보정용). 1.1 → 0.9: 견제 v2로 주고받는 피해가 늘어 교전 치명도를 낮춤 (DPM 검증 2026-12-09)
    FORM: .6,          // 선수 · 팀 수행력 차이 → 피해 배율 (exp(차이 / EXE_S))
    G: 1.6,             // 예측 승률의 날카로움 (힘 비율^G)
    CC: { stun: 1.25, up: 1, pull: .75, back: .6 },
    R_FREE: { Udyr: 1 },   // R이 궁극기가 아닌 챔피언 (1레벨부터 · 우디르는 네 번째 자세)
    HIT0: { line: .66, cone: .86, circle: .6, global: .5, target: 1, '': 1 },
    // 채널링 피해 (1.0 전 점검 — 미스 포츈 궁 제보): 시전 순간 합계가 다 들어가고 끊기지도 않던 것을 0.25초마다 나눠 넣는다.
    //   시전자가 묶이거나 죽으면 끊기고, 맞는 쪽은 묶여 있지 않으면 범위 밖으로 빠져나간다 (반응속도↑ 빨리 · 시전자 피지컬 · 숙련도↑ 오래 붙잡음)
    TICK: { MissFortune: 'R', Lucian: 'R', Jhin: 'R', Velkoz: 'R', Xerath: 'R', Katarina: 'R', Fiddlesticks: 'W', Yuumi: 'R', Malzahar: 'R' },
    LEAVE: .6,          // 초당 빠져나갈 확률 (보통 선수)
    CH_OFF: .5,         // 싸움 밖(전역 궁 판단)에서 쓴 채널링 스킬: 평균적으로 맞는 몫
    // 숙련도(0~20) → 0~1
    mz(p: MatchPlayer) { return Math.min(1, Math.max(0, (p.m || 0) / 20)); },
    // 스킬 수행 (1.0 전 점검 — '비숙련자가 잡아도 뜬다' 제보): 챔피언 숙련도 · 피지컬 · OVR이 스킬 피해에 직접 닿는다. 보통 선수 ≈ 1, 0.8 ~ 1.15
    sx(p: MatchPlayer) { return Math.max(.8, Math.min(1.15, .93 + (this.mz(p) - .5) * .2 + this.A(p, 'mechanics') * .08 + ((p.ovr || 80) - 80) * .003)); },
    on() { return typeof Sim.V2 === 'boolean' ? Sim.V2 : true; },

    // ---------- 준비 ----------
    init(g: Game) {
      g.v2 = true; g.mem2 = { B: {}, R: {} };
      g.pl.forEach((p: MatchPlayer) => { p.cd2 = {}; p.at2 = this.attrs(p); p.ultAt = 0;
        if (Sim.V35) p.sight = 10 + (this.A(p, 'vision') + this.A(p, 'mapAwareness')) * .75; });   // v3.5: 시야 · 맵 리딩 능력치만큼 보는 거리가 다르다 (8.5 ~ 11.5). 관전 안개도 같은 값을 쓴다
      const raw = g.pl.map((p: MatchPlayer) => this.pp(g, p) + this.teamPP(g, p.side));
      g.pp0 = raw.reduce((a: number, v: number) => a + v, 0) / raw.length;
      g.pl.forEach((p: MatchPlayer) => this.exeOf(g, p));
    },
    // 세부 능력치 (1~20) → −1 ~ 1 (14가 보통)
    attrs(p: MatchPlayer) {
      const a = (p.p && p.p.attributes) || {}, o = {};
      ['physical', 'macro', 'mental', 'role'].forEach((k) => Object.entries(a[k] || {}).forEach(([n, v]: [string, any]) => { (o as Dict)[n] = Math.max(-1, Math.min(1, (v - 14) / 6)); }));
      if (p.fx && p.fx.at) Object.entries(p.fx.at).forEach(([n, v]: [string, any]) => { (o as Dict)[n] = Math.max(-1, Math.min(1.5, ((o as Dict)[n] || 0) + v / 6)); });   // 특성 능력치 보정 (황금의 왼손: 크랙 · 라인전)
      return o;
    },
    A(p: MatchPlayer, k: string) { return (p.at2 && p.at2[k]) || 0; },
    // 개인 수행력 (구버전 ppow에서 실제 스탯으로 이미 들어가는 레벨 · 아이템 · 킬 · 체력을 뺀 것)
    pp(g: Game, p: MatchPlayer) {
      const m = Sim.min(g), ph = m < 22 ? p.curve[0] : m < 30 ? p.curve[1] : p.curve[2];
      let v = p.ovr * .6 + p.m * .4 + (p.sig ? 2 : 0) + p.meta * 3 + (p.patch || 0) + (ph - .5) * Sim.CURVE_W;
      const ld = Sim.lead(g, p.side), fx = p.fx || {};
      if (ld < -3000) v += ((fx.behindOvr || 0) + Math.min(fx.behindScale || 0, -ld / 2000)) * .6;   // 클러치 · 중꺾마
      if (m < 15 && fx.earlyOvr) v += fx.earlyOvr * .6;   // 15분 세체정: 15분까지
      if (m >= 25) v += this.A(p, 'lateCarry') * 1.5;
      return v;
    },
    // 팀 수행력: 그날 컨디션 · 시너지 · 팀합 · 코치 · 조합의 시기
    teamPP(g: Game, k: string) {
      const s = g.side[k], c = s!.comp, m = Sim.min(g);
      let v = s!.form + s!.syn * 8 + (s!.team || 0) + (s!.coach - 10) * .2;
      if (s!.ct && s!.ct.traits.has('comeback-arch') && Sim.lead(g, k) < -2000) v += 1.5;   // 역전의 설계자 (코치 특성)
      v += m < 14 ? (c.early - .4) * 10 : m < 26 ? ((c.fight + c.engage) / 2 - .4) * 9 : (c.late - .4) * 10;
      return v;
    },
    // v3: 실제 스탯 전투라 같은 수행력 차이도 교전마다 쌓여 더 크게 갈린다 — 전력 차이 12 이상에서 약팀 승률이 3~5%(v2 14%)라 '한 번 기울면 끝'(베타 후기). 배율을 누그러뜨린다
    EXE_S3: 150,   // 400판: 2~4천 뒤진 팀 역전 14분 13.5% · 20분 15.5% (LCK 14 · 16%), 전력 차이 12+ 약팀 9.5% (90일 때 3~5%)
    exeOf(g: Game, p: MatchPlayer) { p.exe = DMath.exp((this.pp(g, p) + this.teamPP(g, p.side) - g.pp0) / this.EXE_S3); return p.exe; },
    // 버프: 바론 · 장로 · 드래곤
    buff(g: Game, p: MatchPlayer) {
      const s = g.side[p.side];
      return (Sim.baronOn(g, p) ? 1.12 : 1) * (s!.elderUntil > g.t ? 1.15 : 1) * DMath.exp(Sim.dragPow(s) / 40);
    },
    // 스킬 목록: 실제로 쓸 수 있는 것만 (피해 · 보호막 · 평타 강화 · 묶기 · 이동기). 데이터 없는 본인 강화는 뺀다
    kit(p: MatchPlayer) {
      if (p.k2) return p.k2;
      const C = typeof CStats !== 'undefined', dm = (C && CStats.dmg[p.c]) || {}, sh = (C && CStats.shields[p.c]) || {}, oh = (C && CStats.OH[p.c]) || {};
      return (p.k2 = Skills.of(p.c).map((s: any) => ({ ...s, dmg: !!dm[s.key], sh: !!sh[s.key], oh: oh[s.key] || null }))
        .filter((s: any) => !s.off && (s.dmg || s.sh || s.oh || this.CC[s.cc] || s.cc === 'slow' || ['dash', 'init', 'esc'].includes(s.kind))));   // off: 데이터상 쓰면 안 되는 스킬 (Skills.FIX)
    },
    range(a: MatchPlayer, s: any) {
      const fx = s.fx;
      if (s.kind === 'self' && !fx) return a.rng + 1.2;
      if (!fx) return (({ line: 6, cone: 3.5, circle: 4.5, target: 4, global: 150 }) as Dict)[s.shape] || a.rng + 1;
      if (fx.s === 'global') return fx.w ? 150 : 999;
      if (fx.s === 'aura' || fx.s === 'self') return Math.max(a.rng, (fx.rad || 300) / 150 + 1);
      return Math.min(40, (fx.r || 600) / 150 + 1);
    },
    // 재사용 대기 (실제 초, 현재 랭크 · 스킬 가속: 완성 아이템 하나에 12, 최대 60)
    cdReal(p: MatchPlayer, key: string) {
      const base = Sim.V35 ? key[0]! : key;   // v3.5: 변신 스킬(Q2 · W2 · E2)은 원래 칸의 재사용 대기로 (combat3.ts cdReal 참고)
      const rc = (typeof CStats !== 'undefined' && (CStats.cd(p, key) || CStats.cd(p, base))) || (({ Q: 8, W: 12, E: 12, R: 100 }) as Dict)[base];
      const ah = Math.min(60, p.inv.filter((i: any) => i.gold >= 2500).length * 12) + this.A(p, 'focus') * 3;
      return rc * 100 / (100 + Math.max(0, ah));
    },
    ready(g: Game, a: any, s: any) {
      const t = g.tt ?? g.t;
      if ((a.cd2[s.key] || 0) > t) return false;
      if (s.key === 'R' && ((a.lvl < 6 && !this.R_FREE[a.c]) || Sim.ULT_JOIN.includes(a.c) || (s.shape === 'global' && s.kind === 'dash'))) return false;
      if (a.mpMax && CStats.cost(a, s.key) > a.mpCur) return false;
      return true;
    },
    seg(a: Pt, b: Pt, q: MatchPlayer) { const vx = b[0] - a[0], vy = b[1] - a[1], L = vx * vx + vy * vy || 1, u = Math.max(0, Math.min(1, ((q[0] - a[0]) * vx + (q[1] - a[1]) * vy) / L)); return Sim.dist(q, [a[0] + vx * u, a[1] + vy * u]); },
    isCarry(p: MatchPlayer) { return Sim.isCarry(p); },
    // 자원 쓰기 · 보호막 · 평타 (v3가 같은 이름으로 다시 정의한다)
    pay(a: MatchPlayer, key: string) { if (a.mpMax) a.mpCur = Math.max(0, a.mpCur - CStats.cost(a, key)); },
    // ---- 아래 두 함수는 Kit3 명세가 없는 챔피언일 때만 쓰는 예비 경로 (kit3의 choose · value가 old로 부른다 — 지금은 173명 모두 명세가 있어 안 쓰이지만 동작을 지키려고 남김) ----
    choose(g: Game, f: any, a: any, foes: any, us: any) {
      const low = a.hp < .3 || a.fled === f.id; let best = null;
      for (const s of this.kit(a)) {
        if (!this.ready(g, a, s)) continue;
        const o = this.value(g, f, a, s, foes, us, low); if (!o) continue;
        // 궁은 아낀다: 한타(4인 이상)에서 큰 값일 때 · 작은 싸움은 확실한 마무리나 큰 값일 때만. 한타 · 이니쉬 능력치가 높을수록 제때 쓴다
        const need = s.key === 'R' ? (f.size >= 4 ? .32 - this.A(a, 'teamfight') * .05 - (s.kind === 'init' ? this.A(a, 'engage') * .05 : 0) : .5 - this.A(a, 'crack') * .06) : .03;
        if (o.v >= need && (!best || o.v - (s.key === 'R' ? .1 : 0) > best.v)) best = o;
      }
      return best;
    },
    // 스킬 하나의 가치: 기대 피해(죽일 수 있으면 더) × 명중 + 묶기 + 보호막 − 위험
    value(g: Game, f: any, a: any, s: any, foes: any, us: any, low: any) {
      const fx = s.fx, D = Sim.dist, kind = s.kind, fled = a.fled === f.id;
      if (kind === 'esc' || (fled && kind === 'dash' && !this.CC[s.cc] && !(s.key === 'R' && s.dmg))) {   // 피해 있는 돌진 궁(제드 R 등)은 도주에 쓰지 않는다 (점검: 제드 R 22회 모두 빈 도주)
        if (!low) return null;
        const th = foes.filter((q: MatchPlayer) => D(q.pos, a.pos) < q.rng + 3).length; if (!th) return null;
        return { s, v: .2 + th * .08, to: Sim.toward(a.pos, a.side, Math.min(6, this.range(a, s))), hits: [], esc: true };
      }
      if (kind === 'ally' || (kind === 'self' && !s.dmg && !s.oh)) {
        if (!s.sh) return null;
        const cand = (kind === 'ally' ? us : [a]).filter((q: MatchPlayer) => !q.dead && D(q.pos, a.pos) <= Math.max(6, this.range(a, s)));
        let best = null;
        for (const q of cand) {
          const inc = this.incoming(g, q, foes); if (inc <= 0) continue;
          const sh = CStats.shield(a, s.key, q); if (!sh) continue;
          const v = Math.min(sh.v, inc * Math.max(1, sh.dur)) * (1.2 + this.A(a, 'protect') * .3) + (q.hp < inc * 2 ? .15 : 0) + (this.isCarry(q) && q !== a ? .03 : 0);
          if (!best || v > best.v) best = { s, v, tg: q, to: [...q.pos], hits: [], ally: s.shape === 'circle' || s.shape === 'global' ? us.filter((x: any) => !x.dead) : [q] };
        }
        return best;
      }
      if (fled) return null;
      const R = this.range(a, s), glob = fx && fx.s === 'global';
      const cand = foes.filter((q: MatchPlayer) => D(q.pos, a.pos) <= R + .3 && (glob || Rift.los(a.pos, q.pos))).sort((x: any, y: any) => D(x.pos, a.pos) - D(y.pos, a.pos)).slice(0, 4);
      if (!cand.length) return null;
      const A = s.oh ? CStats.now(a) : null;
      let best = null;
      for (const tg of cand) {
        const to = [...tg.pos];
        let hits = kind === 'self' ? (D(tg.pos, a.pos) <= a.rng + 1.2 ? [tg] : []) : glob && fx.w ? foes.filter((q: MatchPlayer) => this.seg(a.pos, this.past(a.pos, to, R), q.pos) < fx.w / 300 + .8) : Skills.hits(a, s, fx, to, tg, foes, this.seg);
        if (!fx && s.shape === 'target') hits = [tg];
        if (!hits.length) continue;
        let v = 0;
        for (const q of hits) {
          const ph = this.hitP(g, a, fx, q, s);
          let dv = 0;
          if (s.oh && A) { const d = CStats.skillDmg(a, s.key, q); if (d) dv = this.frac(a, q, d) * A.as * s.oh.e * Math.max(2, (s.oh.d || 3) * 2) * .6 * this.mul(g, a, q, true); }
          else if (s.dmg) { const d = CStats.skillDmg(a, s.key, q), fr = d ? this.frac(a, q, d) * this.mul(g, a, q, true) * this.sx(a) * (this.TICK[a.c] === s.key ? .55 : 1) : 0; dv = Math.min(fr, Math.max(0, q.hp)) * (fr >= q.hp ? 1.6 : 1); }
          const cc = this.CC[s.cc] ? this.CC[s.cc] * (s.key === 'R' ? 1.4 : 1) * .2 * (this.isCarry(q) ? 1.2 : 1) * (us.length >= 2 ? 1.15 : .8) : s.cc === 'slow' ? .03 : 0;
          v += ph * (dv * (1 + this.A(a, 'teamfight') * (this.isCarry(q) ? .15 : 0)) + cc);
        }
        if (kind === 'dash' || kind === 'init') {
          const n = foes.filter((q: MatchPlayer) => D(q.pos, to) < 6).length, m2 = us.filter((q: MatchPlayer) => D(q.pos, to) < 8).length;
          v -= Math.max(0, n - m2) * .06 * (a.kind === 'tank' ? .4 : 1) * (1.3 - a.hp);
        }
        if (!best || v > best.v) best = { s, v, tg, to, hits };
      }
      return best;
    },

    // ---------- 피해 ----------
    // 1초 평타 피해 (실제 수치): 평타 + 평타 강화 스킬 + 자잘한 패시브
    autoRaw(a: MatchPlayer, v: MatchPlayer) {
      const A = CStats.now(a); if (!A) return null;
      let auto = A.ad * A.as * (1 + A.crit * (A.critX || .75)), p = 0, m = 0, t = 0;
      const OH = CStats.OH[a.c];
      if (OH) for (const [key, c] of Object.entries(OH) as [string, any][]) {
        if (!CStats.ohOn(a, key)) continue;
        const d = CStats.skillDmg(a, key, v); if (!d) continue;
        const n = A.as * c.e; p += (d.p || 0) * n; m += (d.m || 0) * n; t += (d.t || 0) * n; if (c.rep) auto = 0;
      }
      const ps = 4 * a.lvl + .12 * A.ap + .08 * A.bonusAD;
      if (A.aoB) p += A.aoB * CStats.now(v).maxHP * A.as;
      return { p: p + auto + ps * (1 - A.magic), m: m + ps * A.magic, t };
    },
    // 피해 배율: 수행력 · 버프 · 특성 · 상태 (스킬 뒤 강화 · 취약 · 탈진) · 보호 서폿 곁
    mul(g: Game, a: MatchPlayer, v: MatchPlayer, skill?: boolean) {
      const af = a.fx || {}, vf = v.fx || {}, m = Sim.min(g), t = g.tt ?? g.t;
      const guard = g.pl.some((q: MatchPlayer) => q.side === v.side && q !== v && !q.dead && q.kind === 'ench' && Sim.dist(q.pos, v.pos) < 6) ? .92 - this.A(g.pl.find((q: MatchPlayer) => q.side === v.side && q.kind === 'ench') || v, 'protect') * .04 : 1;
      const kit = v.role === 'BOT' && g.pl.some((q: MatchPlayer) => q.side === v.side && q.role === 'SUP' && !q.dead && (q.fx || {}).adcGuard && Sim.dist(q.pos, v.pos) < 8);
      const sk = af.skirm ? ((f0?: Fight) => f0 && f0.mem.size <= 4 ? af.skirm : 1)(g.fights.find((x) => x.mem.has(a))) : 1;   // 오창섭: 소규모 교전(4명 이하)에서 더 강하다
      return this.K * (a.exe || 1) * (a.ff && a.ff.id === g.fNow ? a.ff.v : 1) * this.buff(g, a) * (af.dmg || 1) * sk * (af.finish && v.hp < .35 ? af.finish : 1) * (af.firstBlood && !g.kills.length ? af.firstBlood : 1)
        * (vf.lateGuard && m >= 25 ? vf.lateGuard : 1) * (kit ? .88 : 1) * guard * (v.role === 'TOP' ? 1 - this.A(v, 'durability') * .05 : 1)
        * (a.km && a.km.until > t ? a.km.v : 1) * (v.vuln && v.vuln.until > t ? v.vuln.v : 1) * ((a.exh || 0) > t ? a.exhV || .6 : 1)
        * (!skill && v.fled ? .7 : 1)
        * (g.side[a.side]!.ct && g.side[a.side]!.ct.traits.has('teamfight') && ((g.fights.find((f) => f.id === g.fNow) || ({} as Dict)).size || 0) >= 8 ? 1.05 : 1);   // 한타 설계자 (코치 특성)
    },
    // 피해 주기: 보호막 → 체력 → 처치 (킬은 그 싸움에서 준 피해 비중대로, 구버전과 같은 기준)
    deal(g: Game, a: MatchPlayer, v: MatchPlayer, fr: number, f?: Fight | null, opt: Dict = {}) {
      if (!(fr > 0) || v.dead) return 0;
      fr *= (v.fx || {}).takeDmg || 1;
      if (opt.floor != null) fr = Math.min(fr, Math.max(0, v.hp - opt.floor));
      if (v.sh && v.sh.until > g.t && v.sh.v > 0) { const ab = Math.min(v.sh.v, fr); v.sh.v -= ab; fr -= ab; a.dmg = (a.dmg || 0) + ab * Sim.hpOf(v); }   // 보호막에 막힌 피해도 '챔피언에게 준 피해'로 센다 (Riot 통계와 같은 기준)
      if (fr <= 0) return 0;
      if (v.hp - fr <= 0 && (v.fx || {}).edge) { if (v.edgeF !== g.fNow) { v.edgeF = g.fNow; v.edgeN = 0; } if (v.edgeN < 2 && g.r() < v.fx.edge) { v.edgeN++; fr = Math.max(0, v.hp - (.02 + g.r() * .05)); if (!g.edgeSaid || g.t - g.edgeSaid > 25) { g.edgeSaid = g.t; Sim.line(g, 'edge', { p: v.name }); } } }   // 줄타기 생존 (도사): 죽을 피해를 한 싸움에 두 번까지 체력 몇 %로 버틴다
      v.hp -= fr; a.dmg = (a.dmg || 0) + fr * Sim.hpOf(v);
      if (typeof Kits !== 'undefined') Kits.vamp(g, a, v, fr);
      v.lastHit = a; v.lastHitT = g.t;
      if (f) { const ctb = f.dmg.get(v) || new Map(); ctb.set(a, (ctb.get(a) || 0) + fr); f.dmg.set(v, ctb); }
      if (v.hp > 0 && v.hp < .2 && g.side[a.side]!.elderUntil > g.t) { v.hp = 0; if (!g.elderSaid || g.t - g.elderSaid > 20) { g.elderSaid = g.t; Sim.line(g, 'elderExec', { p: v.name }); } }
      if (f && !f.dang && f.size >= 6 && v.hp > 0 && v.hp < .25 && this.isCarry(v) && v.role !== 'SUP' && v.fled !== f.id) { f.dang = v; Sim.line(g, 'danger', { p: v.name }); }
      if (v.hp <= 0) this.slay(g, a, v, f, opt.far);
      return fr;
    },
    // 도움 기록: 적에게 건 상태이상 · 아군에게 준 치유 · 보호막 · 강화 (10초 안에 처치가 나오면 어시스트)
    aid(g: Game, a: MatchPlayer, q: MatchPlayer) { (q.aidBy ||= new Map<MatchPlayer, number>()).set(a, g.t); },
    aided(g: Game, q: MatchPlayer, side: string) { return q.aidBy ? [...(q.aidBy as Map<MatchPlayer, number>).entries()].filter(([x, at]) => x.side === side && g.t - at <= 10).map(([x]) => x) : []; },
    slay(g: Game, a: MatchPlayer, v: MatchPlayer, f: Fight | undefined, far?: boolean) {
      let k = a;
      const ctb = f && f.dmg.get(v);
      if (ctb) { const L = [...ctb.entries()].filter(([x]: any) => !x.dead && x.side === a.side), w = ([x, d]: any) => DMath.pow(d, 1.2) * (Sim.KILL_CR[x.kind] || 1), tot = L.reduce((s: number, e: (MatchPlayer | number)[]) => s + w(e), 0); if (tot > 0) { let r = g.r() * tot; for (const e of L) { r -= w(e); if (r <= 0) { k = e[0]; break; } } } }
      // 어시스트 (실제 규칙): 피해를 준 선수 + 10초 안에 상태이상을 건 선수 + 처치한 선수를 돕던 선수. 먼저 죽었어도 받는다 (예전에는 살아 있고 피해를 준 선수만 — 우리 경기만 서포터 어시스트가 적었다)
      const helpers = [...new Set<MatchPlayer>([...(ctb ? [...ctb.keys()] : []), ...this.aided(g, v, k.side), ...this.aided(g, k, k.side)])].filter((x) => x !== k && x.side === k.side);
      v.aidBy = null;
      Sim.kill(g, k, v, helpers, far || Sim.dist(k.pos, v.pos) > 12);
      v.cc = 0; v.castUntil = 0; v.slow = 0;
      if (f) {
        f.kills[k.side]++; (f.kb ||= new Map()).set(k, (f.kb.get(k) || 0) + 1);
        if (f.size >= 5 && f.kills.B + f.kills.R === 1 && this.isCarry(v) && v.role !== 'SUP' && g.t - (g.cutT || -999) > 240 && (g.cutT = g.t)) Sim.line(g, 'cutFirst', { p: v.name });
        if (k.kind === 'dive' && k.flank === f.id && this.isCarry(v) && f.size >= 5 && g.r() < .7) Sim.line(g, 'flank', { a: k.name, v: v.name });
      }
    },
    // 맞을 확률: 모양 · 날아가는 시간 · 폭 · 시전자 피지컬 · 대상 반응속도 · 선수 실력 · 상태
    hitP(g: Game, a: MatchPlayer, fx: any, q: MatchPlayer, s: any) {
      const t = g.tt ?? g.t;
      const base = fx ? (Skills.HIT0[fx.s] ?? 1) : (this.HIT0[(s && s.shape) || ''] ?? 1);
      if (base >= 1 || (q.cc || 0) > t || a.flashEng === g.t) return 1;
      const du = Sim.dist(a.pos, q.pos) * 150, tt = fx && fx.spd ? du / fx.spd : fx && fx.s === 'circle' ? .5 : .25;
      // 먼 거리(날아가는 데 1.2초 넘게): 보고 걸어서 피할 시간이 있다. 3.7초 이상이면 far = 1 (맵을 가로지르는 궁)
      //  예전: 시간 감점이 0.32에서 멈춰 1.2초든 5초든 같았고, 쏘는 쪽 실력 가산이 그대로 붙어 맵 반대편 궁이 3번에 2번 맞았다
      //  far일수록: 추가 감점 · 쏘는 쪽 실력 가산은 줄이고 피하는 쪽 반응은 키운다 · 도망가는 대상은 오히려 잘 피한다
      //  그래도 잘 맞는 대상: 귀환 중 · 채널링 중 · 한타에서 맞붙어 있는 대상 (오래 날아와도 자리가 안 바뀐다)
      const far = tt > 1.2 ? Math.min(1, (tt - 1.2) / 2.5) : 0, skill = 1 - far * .7;
      let h = base - Math.min(.32, tt * .28) - far * .3 + (fx ? Math.min(.15, Math.max(0, ((fx.w || fx.rad || 90) - 90) / 600)) : 0)
        + (((a.ovr || 70) - (q.ovr || 70)) / 200 + this.A(a, 'mechanics') * .1 + (this.mz(a) - .5) * .16) * skill - this.A(q, 'reflex') * .07 * (1 + far)
        + ((q.slow || 0) > g.t ? .15 : 0) + (q.fled ? (far ? -.05 * far : .05) : 0) - (q.kind === 'dive' || q.kind === 'adc' ? .04 : q.kind === 'tank' ? -.05 : 0);
      if (far) h += far * (q.recall ? .45 : (q.castUntil || 0) > t ? .3 : !q.fled && g.fights.some((f) => f.mem.has(q)) ? .15 : 0);
      return Math.max(far ? .05 : .12, Math.min(.97, h));
    },
    // 지금 이 선수가 받는 1초 피해 (대상 최대 체력 대비, 사거리 안 상대의 평타 기준)
    incoming(g: Game, p: MatchPlayer, foes: MatchPlayer[]) {
      if (p._inc && p._inc.t === g.t) return p._inc.v;
      let v = 0;
      for (const q of foes) {
        if (q.dead || (q.cc || 0) > g.t || Sim.dist(q.pos, p.pos) > (q.rng < 5 ? q.rng + 1.6 : q.rng + .5)) continue;
        if (q.hitTo && q.hitTo !== p && !q.hitTo.dead && Sim.dist(q.hitTo.pos, q.pos) <= q.rng + 1) continue;
        v += this.frac(q, p, this.autoRaw(q, p)) * this.mul(g, q, p) * 1.3;   // 스킬 몫
      }
      p._inc = { t: g.t, v }; return v;
    },

    // ---------- 예측: 누가 이기나 (교전을 돌려 보지 않고) ----------
    // 1초 피해(실제 수치, 상대 평균 방어 기준): 평타 + 스킬(재사용 대기마다 한 번, 명중 70%)
    dpsOf(g: Game, a: MatchPlayer, V: any) {
      // 캐시 확인: 예전 문자열 키(3초 칸 | 방어 | 마저)와 같은 비교를 문자열 없이 (NaN끼리도 같다고 본다 — 문자열 비교와 같음)
      const k3 = Math.floor(g.t / 3), ar = V.arm, mr = V.mr, eq = (x: number, y: number) => x === y || (x !== x && y !== y), c = a._dps;
      if (c && c.k3 === k3 && eq(c.ar, ar) && eq(c.mr, mr)) return c.v;
      const A = CStats.now(a); if (!A) return 100;
      const r = this.autoRaw(a, a) || { p: 0, m: 0, t: 0 };
      this.kit(a).forEach((s: any) => { if (!s.dmg || s.oh || (s.key === 'R' && a.lvl < 6)) return; const d = CStats.skillDmg(a, s.key, a); if (!d) return; const n = .7 / this.cdReal(a, s.key) * (s.key === 'R' && (a.cd2.R || 0) > g.t ? 0 : 1); r.p += (d.p || 0) * n; r.m += (d.m || 0) * n; r.t += (d.t || 0) * n; });
      const ea = Math.max(0, V.arm * (1 - A.armPen) - A.leth), em = Math.max(0, V.mr * (1 - A.mpenP) - A.mpen);
      const v = (r.p * 100 / (100 + ea) + r.m * 100 / (100 + em) + r.t) * (a.exe || 1) * this.buff(g, a) * (a.mpMax && a.mpCur < a.mpMax * .1 ? .7 : 1);
      a._dps = { k3, ar, mr, v }; return v;
    },
    ehp(p: MatchPlayer) { const S = CStats.now(p); if (!S) return 1000 * Math.max(.05, p.hp); return Math.max(.05, p.hp) * S.maxHP * (1 + (S.arm + S.mr) / 200) + (p.sh && p.sh.until > (p._g || {}).t ? p.sh.v * S.maxHP : 0); },
    avgDef(ps: MatchPlayer[]) { const L = ps.map((p: MatchPlayer) => CStats.now(p)).filter(Boolean); if (!L.length) return { arm: 60, mr: 50 }; return { arm: Math.round(L.reduce((a: number, s: any) => a + s.arm, 0) / L.length), mr: Math.round(L.reduce((a: number, s: any) => a + s.mr, 0) / L.length) }; },
    strength(g: Game, us: MatchPlayer[], them: MatchPlayer[]) { const V = this.avgDef(them); return { d: us.reduce((a: number, p: MatchPlayer) => a + this.dpsOf(g, p, V), 0), h: us.reduce((a: number, p: MatchPlayer) => a + this.ehp(p), 0) }; },
    pWin(g: Game, A: MatchPlayer[], B: MatchPlayer[], bonus: number = 0) {
      if (!A.length) return 0; if (!B.length) return 1;
      const a = this.strength(g, A, B), b = this.strength(g, B, A), r = (a.d * a.h) / Math.max(1, b.d * b.h) * DMath.exp(bonus);
      return 1 / (1 + DMath.pow(r, -this.G));
    },
    // tpow 대신: 1인당 힘(DPS × 유효 체력)의 로그. 부르는 쪽이 인원 차이(1명당 6)를 따로 더하므로 1인당으로 준다 → 차이/11.5 ≈ G × ln(힘 비율)
    tpow(g: Game, k: string, who?: MatchPlayer[]) {
      const ps = (who || Sim.alive(g, k)).filter((p: MatchPlayer) => !p.dead); if (!ps.length) return 0;
      const foes = Sim.alive(g, Sim.other(k)), s = this.strength(g, ps, foes.length ? foes : ps), n = ps.length;
      return 11.5 * this.G * DMath.log(Math.max(1, s.d * s.h / (n * n)) / 1e5);
    },

    // ---------- 안개: 보이는 상대 · 방금 본 상대 ----------
    see(g: Game) {
      if (typeof Vision === 'undefined' || !Vision.seen) return;
      ['B', 'R'].forEach((k) => { const M = g.mem2[k]; g.pl.forEach((q: MatchPlayer) => { if (q.side !== k && !q.dead && Vision.seen(g, k, q.pos)) M[q.p.id] = { pos: [...q.pos], t: g.t }; }); });
    },
    known(g: Game, k: string, q: MatchPlayer) { if (typeof Vision === 'undefined' || !Vision.seen) return true; const M = g.mem2[k][q.p.id]; return !!M && g.t - M.t <= 6; },

    // v3.5: 이 선수가 알아챘나 — 자기 눈앞이면 바로, 팀원 · 와드가 본 것은 맵 리딩만큼 (2초마다 45~95%)
    notices(g: Game, p: MatchPlayer, q: MatchPlayer) { return this.known(g, p.side, q) && (Sim.dist(p.pos, q.pos) <= (p.sight || 10) || g.r() < .7 + this.A(p, 'mapAwareness') * .25); },

    // ---------- 교전 (1초마다, 안에서 0.25초씩 4번) ----------
    fightTick(g: Game) {
      Sim.T = g.t;
      g.sk = (g.sk || []).filter((e: any) => g.t - e.t < 4);
      this.globalUlts(g);
      if (!g.fights.length) return;
      const S = Sim;
      for (const f of g.fights) {
        g.pl.forEach((p: MatchPlayer) => { if (!f.mem.has(p) && !p.dead && !p.recall && !p.tpCh && !p.fled && S.dist(p.pos, f.at) <= f.r && S.reach(p.pos, f.at, f.r)) f.mem.add(p); });
        const mem = [...f.mem].filter((p: MatchPlayer) => !p.dead && !p.recall && !p.tpCh && S.dist(p.pos, f.at) <= f.r + 6);
        f.mem = new Set(mem);
        const B = mem.filter((p: MatchPlayer) => p.side === 'B' && !p.fled), R = mem.filter((p: MatchPlayer) => p.side === 'R' && !p.fled);
        // 추격: 한쪽이 다 빠졌는데 체력이 바닥난 채 도망가는 상대가 가까우면 잠깐(5초) 쫓는다 — 쫓아가도 질 싸움이 아닐 때만
        let chase = null;
        const CH = S.V35 ? (S.min(g) < 14 ? this.CHE35 : this.CH35) : this.CH3;   // v3: 추격을 조금 더 길게 · 벽 뒤로 막 돌아간 상대도 (보이지 않아도 3칸 안이면)
        if ((!B.length || !R.length) && (B.length || R.length) && g.t - f.t0 <= CH.t0) {
          const k = B.length ? 'B' : 'R', hunters = (k === 'B' ? B : R).filter((p: MatchPlayer) => p.hp > .25);
          const prey = g.pl.filter((q: MatchPlayer) => q.side !== k && q.fled === f.id && !q.dead && !q.recall && q.hp < CH.hp && hunters.some((p: MatchPlayer) => S.dist(p.pos, q.pos) < p.rng + 6 && (Rift.los(p.pos, q.pos) || S.dist(p.pos, q.pos) < p.rng + CH.see) && ((p.dive || 0) > g.t || !S.danger(g, p.side, q.pos, .6))));   // v3: 포탑 아래로 도망간 적은 다이브 허가가 있을 때만
          const help = prey.length && S.alive(g, S.other(k)).filter((q: MatchPlayer) => !q.fled && S.dist(q.pos, prey[0]!.pos) < 14);
          if (hunters.length && prey.length && g.t - (f.chase ||= g.t) <= CH.dur && this.pWin(g, hunters, [...prey, ...help]) > .5) chase = { k, hunters, prey };
        }
        const maxT = S.V35 && S.min(g) >= this.TF35.from && f.size >= this.TF35.n && B.length >= 2 && R.length >= 2 ? this.TF35.max : 25;
        if (!chase && (!B.length || !R.length || g.t - f.t0 > maxT)) { f.quiet++; if (f.quiet >= 2 || g.t - f.t0 > maxT) f.done = true; continue; }
        f.quiet = 0;
        if (chase) chase.hunters.forEach((p: MatchPlayer) => { const t = chase.prey.slice().sort((a, b) => (a.hp - b.hp) + (S.dist(a.pos, p.pos) - S.dist(b.pos, p.pos)) * .05)[0]; p.hold = { to: S.clampP(t!.pos), until: g.t + 2 }; p.dash = g.t + 1; });
        this.summoners(g, f, g.r() < .5 ? mem : mem.slice().reverse());
        const act = mem.filter((p: MatchPlayer) => !p.dead);
        act.forEach((p: MatchPlayer) => { if (!p.ff || p.ff.id !== f.id) p.ff = { id: f.id, v: DMath.exp((g.r() - .5) * this.FORM * (1 - this.A(p, 'composure') * .35 - this.A(p, 'focus') * (Sim.min(g) >= 30 ? .2 : 0))) }; });
        g.fNow = f.id;
        for (let i = 0; i < 4; i++) {
          g.tt = g.t - 1 + (i + 1) * this.DT;
          const ord = act.slice(); for (let j = ord.length - 1; j > 0; j--) { const r = Math.floor(g.r() * (j + 1)); [ord[j], ord[r]] = [ord[r]!, ord[j]!]; }   /* 같은 0.25초 안에서는 순서를 섞는다 (늘 블루가 먼저 치던 편향) */
          for (const p of act) this.step3(g, f, p, i);   // v3: 0.25초마다 조금씩 걷고 → 친다 (예전: 1초어치를 먼저 걷고 그 자리에 서서 4번)
          for (const a of ord) this.act(g, f, a, !!chase);
          if (S.V35) for (const p of act) if (!p.dead && S.dist(p.pos, S.fountain(S.other(p.side))) < S.LASER_R) p.pos = S.offLaser(g, p, p.pos);   // 돌진 스킬 · 점멸도 상대 우물 앞에서 멈춘다 (걸어서 쫓는 것만 막아, 리 신 · 암베사 · 바이가 스킬로 들어갔다)
          for (const p of act) this.mark3(g, p, i);
          if (!mem.some((p: MatchPlayer) => p.side === 'B' && !p.dead) || !mem.some((p: MatchPlayer) => p.side === 'R' && !p.dead)) break;
        }
        g.tt = null; g.fNow = 0;
        this.retreat(g, f);
        const live = mem.filter((p: MatchPlayer) => !p.dead && !p.fled);
        if (live.length) f.at = [live.reduce((a: number, p: MatchPlayer) => a + p.pos[0], 0) / live.length, live.reduce((a: number, p: MatchPlayer) => a + p.pos[1], 0) / live.length];
        if (!chase) S.form(g, f, live);
        mem.forEach((p: MatchPlayer) => { if (!p.dead && ((p.cc || 0) > g.t || (p.castUntil || 0) > g.t)) p.hold = { to: [...p.pos], until: Math.ceil(Math.max(p.cc || 0, p.castUntil || 0)) }; });   // 묶였거나 채널링 중이면 제자리
      }
      g.fights.filter((f) => f.done).forEach((f) => S.fightEnd(g, f));
      g.fights = g.fights.filter((f) => !f.done);
    },
    // 채널링 한 틱: 아직 범위 안에 남은 대상에게 합계의 1/n씩. 묶이지 않은 대상은 틱마다 빠져나갈 수 있다
    chanTick(g: Game, a: any) {
      const c = a.chan, D = Sim.dist;
      c.hit = c.hit.filter((q: MatchPlayer) => {
        if (q.dead || q.recall || D(q.pos, a.pos) > c.R) return false;
        if ((q.cc || 0) > g.tt) return true;
        const lv = this.DT * Math.max(.15, this.LEAVE + this.A(q, 'reflex') * .15 - this.A(a, 'mechanics') * .1 - (this.mz(a) - .5) * .3);
        return g.r() >= lv;
      });
      c.hit.forEach((q: MatchPlayer) => { const d = CStats.skillDmg(a, c.key, q); if (d) this.deal(g, a, q, this.frac(a, q, d) / c.n * this.mul(g, a, q, true) * this.sx(a), c.f, { far: c.far, tag: 'skill:' + c.key }); });
      if (--c.left <= 0 || !c.hit.length) { a.chan = null; if (!c.hit.length) a.castUntil = Math.min(a.castUntil || 0, g.tt + this.DT); }
    },
    RTE35: .15,   // v3.5: 14분 전 혼자 빠지는 체력 (.4면 체력 절반에서 돌아서 싸움이 안 났다)
    CHE35: { t0: 35, hp: 1, see: 3, dur: 9 },   // v3.5 14분 전 추격: 갱 맞은 쪽은 2초 만에 돌아서는데 체력 45% 아래만 쫓아, 거의 다 멀쩡히 걸어 나갔다 (갱 킬 22~30%)
    CH35: { t0: 35, hp: .45, see: 3, dur: 9 },   // v3.5 추격
    CH3: { t0: 35, hp: .3, see: 3, dur: 5 },   // v3 추격: 싸움 시작 뒤 몇 초까지 · 상대 체력 · 벽 뒤 몇 칸 · 최대 몇 초
    FIN3: [1.5, 1],
    RT3: .1,   // 100판 비교: 0.25초 걷기만 넣으면 킬 34.5 → 38.4, 후퇴를 0.1 일찍 하면 35.8                            // v3 마무리: [내 체력 > 받는 피해 × 이만큼, 내 1초 평타 × 이만큼 ≥ 적 체력]
    // v3 걷기 (0.25초): 이번 초 걸음(p.mv3 = 운영 엔진이 정한 목적지 · 1초 이동 거리)을 4번에 나눠, 그때그때 대상과의 거리를 보고 걷는다
    //   · 도망 중 / 옆으로 도는 중 / 보호하는 서폿 / 근접에게 붙은 원거리: 정해 둔 자리로
    //   · 대상이 사거리 밖: 사거리 끝까지 다가간다 · 사거리 안: 그 자리에서 친다
    step3(g: Game, f: Fight, p: MatchPlayer, i: number) {
      const m = p.mv3; if (!m || p.dead || m.n > i) return;
      if (!p.tr4 || p.tr4T !== g.t) { p.tr4 = [[i / 4, [...p.pos], p.hp]]; p.tr4T = g.t; p.deadF = 0; }
      m.n = i + 1;
      if ((p.cc || 0) > g.tt || (p.castUntil || 0) > g.tt || p.chan) return;
      const D = Sim.dist, chasing = f.chase && g.t - f.chase <= (Sim.V35 ? this.CH35 : this.CH3).dur, foes = [...f.mem].filter((q: MatchPlayer) => q.side !== p.side && !q.dead && (q.fled !== f.id || chasing || this.prey35(g, f, p, q)));   // 도망간 적은 추격 판단이 섰을 때만 쫓는다 (진형 · form과 같게)
      let to = m.to;
      if (p.fled !== f.id && !(p.flank === f.id && g.t - f.t0 < 3)) {
        const tg = [p.kind === 'dive' ? p.dt : null, p.hitTo, p.ft].find((q: MatchPlayer) => q && foes.includes(q)) || foes.sort((a: MatchPlayer, b: MatchPlayer) => D(a.pos, p.pos) - D(b.pos, p.pos))[0];
        const reach = p.rng < 5 ? p.rng + 1.2 : p.rng + .3, d = tg ? D(tg.pos, p.pos) : 0;
        const threat = p.rng >= 5 && foes.some((q: MatchPlayer) => q.rng < 5 && D(q.pos, p.pos) < 5.5);
        const twNo = tg && !((p.dive || 0) > g.t) && Sim.danger(g, p.side, tg.pos, .6);   // 다이브 허가(p.dive) 없이 포탑 사거리 안 적에게는 걸어 들어가지 않는다 (미니언이 받아 주면 괜찮다)
        if (!tg || p.kind === 'ench' || threat || twNo) to = m.to;
        else if (d > reach || !Rift.los(p.pos, tg.pos)) { const want = p.rng < 5 ? p.rng - .3 : p.rng - .5, u = [(p.pos[0] - tg.pos[0]) / (d || 1), (p.pos[1] - tg.pos[1]) / (d || 1)]; to = Rift.los(p.pos, tg.pos) ? [tg.pos[0] + u[0]! * want, tg.pos[1] + u[1]! * want] : tg.pos; }
        else to = null;
      }
      if (!to) return;
      if (Sim.V35) to = Sim.offLaser(g, p, to);   // 우물 레이저: 쫓는 대상이 상대 우물 안에 있어도 따라 들어가지 않는다 (safeTo는 m.to만 막아 준다)
      p.budget = m.dv / 4; Sim.walk(p, to, m.dv / 4); p.budget = 0;
    },
    mark3(g: Game, p: MatchPlayer, i: number) { if (p.tr4 && p.tr4T === g.t) { p.tr4.push([(i + 1) / 4, [...p.pos], Math.max(0, p.hp)]); if (p.dead && !p.deadF) p.deadF = (i + 1) / 4; } },
    // 싸움이 일찍 끝났거나(남은 0.25초) 싸움에 못 낀 v3 걸음: 남은 몫을 목적지로
    rest3(g: Game) {
      for (const p of g.pl) {
        const m = p.mv3; if (!m) continue; p.mv3 = null;
        if (p.dead || m.n >= 4) continue;
        p.budget = m.dv * (4 - m.n) / 4; Sim.walk(p, m.to, p.budget); p.budget = 0;
        if (p.tr4 && p.tr4T === g.t) p.tr4.push([1, [...p.pos], Math.max(0, p.hp)]);   // 싸움에 못 꼈으면 tr4 없이 보통 길(trail)로 그린다
      }
    },
    // 한 선수의 0.25초: 스킬 하나(준비된 것 중 가치가 가장 큰 것) + 평타
    act(g: Game, f: Fight, a: MatchPlayer, chasing: boolean) {
      if (a.chan) { if (a.dead || (a.cc || 0) > g.tt || a.chan.f !== f) { a.chan = null; if (!a.dead) a.castUntil = 0; } else this.chanTick(g, a); }   // 묶이면 채널링이 끊긴다
      if (a.dead || a.recall || a.tpCh || (a.cc || 0) > g.tt) return;
      const foes = g.pl.filter((q: MatchPlayer) => q.side !== a.side && !q.dead && !q.recall && !q.tpCh && (f.mem.has(q) || q.fled === f.id));
      if (!foes.length) return;
      const us = [...f.mem].filter((q: MatchPlayer) => q.side === a.side && !q.dead);
      if (!((a.castUntil || 0) > g.tt)) { const o = this.choose(g, f, a, foes, us); if (o) this.cast(g, f, a, o, foes, us); }
      if ((a.castUntil || 0) > g.tt || a.fled === f.id || a.dead) return;
      const v = this.autoTarget(g, f, a, foes); if (!v) return;
      this.autoHit(g, a, v, f, this.DT);
      a.hitTo = v; a.hitAt = g.t;
    },
    // 평타 대상: 사거리 안 · 벽에 안 가린 적 중 — 약한 쪽 · 몸이 약한 쪽 · 한타 지시 · 한타 능력치(딜러를 제대로 노리나) · 치던 대상
    autoTarget(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
      const reach = a.rng < 5 ? a.rng + 1.2 : a.rng + .3, D = Sim.dist;
      const L = foes.filter((q: MatchPlayer) => D(q.pos, a.pos) <= reach && Rift.los(a.pos, q.pos)); if (!L.length) return null;
      const tg = g.side[a.side]!.ins.target, carry = (q: MatchPlayer) => q.role === 'BOT' || q.role === 'MID', tf = this.A(a, 'teamfight');
      const near = (q: MatchPlayer) => Math.max(0, (reach - D(q.pos, a.pos)) / reach);
      const kf = (q: MatchPlayer) => a.kind === 'tank' ? .5 + near(q) * 1.5 : a.kind === 'bruiser' ? .8 + near(q) * .7 : a.kind === 'dive' ? (this.isCarry(q) || q.kind === 'ench' ? 1.7 : .7) : a.kind === 'adc' ? .7 + near(q) : 1;
      const w = (q: MatchPlayer) => (1.4 - q.hp) * Sim.KIND[q.kind].take * kf(q) * (q.fled ? (this.prey35(g, f, a, q) ? 1.2 : .6) : 1) * (q === a.hitTo ? 1.25 : 1)
        * (tg === 'carry' ? (carry(q) ? 1.6 : .75) : tg === 'front' ? (carry(q) ? .8 : 1.25) + near(q) * .5 : 1) * (1 + tf * (this.isCarry(q) ? .25 : -.1));
      return L.sort((x: MatchPlayer, y: MatchPlayer) => w(y) - w(x))[0];
    },
    past(from: Pt, to: Pt, R: number) { const dx = to[0] - from[0], dy = to[1] - from[1], L = DMath.hypot(dx, dy) || 1, r = Math.min(R, 150); return [from[0] + dx / L * r, from[1] + dy / L * r]; },
    move(g: Game, p: MatchPlayer, to: number[]) { const q = Sim.clampP(to); if (Rift.wall(q)) return; p.pos = q; p.warp = g.t; p.trail = [q]; p.dash = g.t + 1; p.rt = null; },
    moveToward(g: Game, p: MatchPlayer, at: Pt, d: number) { if (!(d > .2)) return; const dx = at[0] - p.pos[0], dy = at[1] - p.pos[1], L = DMath.hypot(dx, dy) || 1; this.move(g, p, [p.pos[0] + dx / L * d, p.pos[1] + dy / L * d]); },
    cast(g: Game, f: any, a: any, o: any, foes: any, us: any, far: any) {
      const s = o.s, fx = s.fx, D = Sim.dist, from = [...a.pos], t = g.tt ?? g.t;
      a.cd2[s.key] = t + this.cdReal(a, s.key);
      if (s.key === 'R') a.ultAt = Math.ceil(a.cd2.R);
      this.pay(a, s.key);
      // 이동기: 도주는 본진 쪽으로, 돌진은 대상에게 (붙을 만큼만)
      if (o.esc) this.move(g, a, o.to);
      else if (o.tg && (s.kind === 'dash' || s.kind === 'init' || (fx && (fx.s === 'dash' || fx.s === 'blink')))) this.moveToward(g, a, o.tg.pos, Math.min(this.range(a, s), D(o.tg.pos, a.pos) - 1.5));
      const hit: any = [], miss: any = [];
      (o.hits || []).forEach((q: MatchPlayer) => (g.r() < this.hitP(g, a, fx, q, s) ? hit : miss).push(q));
      if (s.oh) (a.oh ||= {})[s.key] = g.t + Math.max(2, Math.round((s.oh.d || 3) * 2));
      else if (s.dmg && this.TICK[a.c] === s.key && fx && fx.ch && f) {
        // 채널링: 다음 0.25초부터 나눠 넣는다 (act → chanTick). 제압(말자하 궁)은 끝까지 붙잡는다
        a.chan = { key: s.key, hit: hit.filter((q: MatchPlayer) => !q.dead), n: Math.max(1, Math.round(fx.ch / this.DT)), left: Math.max(1, Math.round(fx.ch / this.DT)), f, far, R: this.range(a, s) + 1.5 };
        if (a.c === 'Malzahar') hit.forEach((q: MatchPlayer) => { q.cc = Math.max(q.cc || 0, t + fx.ch); });
      }
      else if (s.dmg) hit.forEach((q: MatchPlayer) => { const d = CStats.skillDmg(a, s.key, q); if (d) this.deal(g, a, q, this.frac(a, q, d) * this.mul(g, a, q, true) * this.sx(a) * (this.TICK[a.c] === s.key ? this.CH_OFF : 1), f || g.fights.find((x) => x.mem.has(q)), { far, tag: 'skill:' + s.key }); });
      // 묶기: 실제로 행동을 막는다 (궁은 더 길게). 끌기 · 밀기는 자리도 바꾼다
      const ccd = this.CC[s.cc];
      if (ccd) hit.forEach((q: MatchPlayer) => {
        if (q.dead) return;
        // 조이 E(수면): 바로 잠들지 않고 졸음 뒤에 잠든다 — 그 사이 빠져나가면 둔화만 (반응속도↑ 잘 피함 · 시전자 숙련도↑ 잘 재움)
        if (a.c === 'Zoe' && s.key === 'E' && g.r() > .5 + (this.mz(a) - .5) * .3 - this.A(q, 'reflex') * .15) { q.slow = Math.max(q.slow || 0, g.t + 2); return; }
        q.cc = Math.max(q.cc || 0, t + ccd * (s.key === 'R' ? 1.4 : 1));
        if (s.cc === 'pull') this.moveToward(g, q, a.pos, Math.min(2.5, D(q.pos, a.pos) - 1.5));
        else if (s.cc === 'back') { const dx = q.pos[0] - a.pos[0], dy = q.pos[1] - a.pos[1], L = DMath.hypot(dx, dy) || 1; this.move(g, q, [q.pos[0] + dx / L * 2, q.pos[1] + dy / L * 2]); }
      });
      if (s.cc === 'slow') hit.forEach((q: MatchPlayer) => { q.slow = Math.max(q.slow || 0, g.t + 2); });
      if (s.kind !== 'ally' && s.kind !== 'esc' && hit.length) a.km = { v: Math.max(a.km && a.km.until > t ? a.km.v : 1, s.kind === 'self' ? 1.15 : 1.05), until: t + 3 };   // 스킬 뒤 평타 강화 (짧게)
      const ally = o.ally || [];
      if (s.sh) (ally.length ? ally : [a]).forEach((q: MatchPlayer) => { const sh = CStats.shield(a, s.key, q); if (sh) this.addShield(g, q, sh.v, Math.max(1, Math.round(sh.dur)), a); });
      if (fx && fx.ch) a.castUntil = t + fx.ch;
      const ix = (q: MatchPlayer) => g.pl.indexOf(q);
      g.sk.push({ t: Sim.fxT(g), i: ix(a), key: s.key, kind: s.kind, shape: s.shape, cc: s.cc, name: s.name, icon: s.icon, form: '', fx, from, to: o.to || [...a.pos], hit: hit.map(ix), miss: miss.map(ix), ally: ally.map(ix), big: !!f && f.size >= 4, far: !!far });
      if (s.key === 'R' && hit.length >= 3 && ccd && g.r() < .6) Sim.line(g, 'ccMulti', { p: a.name, u: s.name, n: hit.length });
      return hit;
    },
    // 소환사 주문 (1초마다): 정화 · 방어막 · 회복 · 점멸(도주 · 이니시 · 마무리) · 점화 · 탈진 · 유체화. 쓰는 기준은 예측 · 받는 피해 · 능력치
    summoners(g: Game, f: Fight, mem: MatchPlayer[]) {
      if (typeof Spells === 'undefined') return;
      const D = Sim.dist;
      for (const p of mem) {
        if (!p.ss || p.dead || p.recall || p.tpCh) continue;
        const foes = g.pl.filter((q: MatchPlayer) => q.side !== p.side && !q.dead && !q.recall && !q.tpCh && (f.mem.has(q) || q.fled === f.id)); if (!foes.length) continue;
        const us = mem.filter((q: MatchPlayer) => q.side === p.side && !q.dead), inc = this.incoming(g, p, foes), sk = .55 + this.A(p, 'reflex') * .2 + this.A(p, 'composure') * .1;
        if ((p.cc || 0) > g.t && Spells.ready(g, p, 'Cleanse') && inc > .06) { p.cc = 0; Spells.use(g, p, 'Cleanse', null, Sim.lt(g, 'cleanse', { p: p.name })); }
        if ((p.cc || 0) > g.t) continue;
        if (p.hp < .4 && inc * 2 >= p.hp) {
          if (Spells.ready(g, p, 'Barrier') && g.r() < sk + .25) { this.addShield(g, p, (95 + 25 * p.lvl) / Spells.maxHP(p), 2, p); Spells.use(g, p, 'Barrier'); }
          else if (Spells.ready(g, p, 'Heal') && g.r() < sk + .25) {
            const amt = 80 + 15.6 * p.lvl, cap = typeof Kits !== 'undefined' ? Kits.hpCap(p, g) : 1; p.hp = Math.min(cap, p.hp + amt / Spells.maxHP(p));
            const al = us.filter((q: MatchPlayer) => q !== p && q.hp < .6 && D(q.pos, p.pos) < 5.5).sort((a: MatchPlayer, b: MatchPlayer) => a.hp - b.hp)[0]; if (al) al.hp = Math.min(1, al.hp + amt / Spells.maxHP(al));
            Spells.use(g, p, 'Heal');
          }
        }
        // 점멸 도주: 1.5초 안에 죽을 만큼 맞고 있거나 도망 중인데 붙어 있으면
        if ((p.fled === f.id || inc * 1.5 >= p.hp) && p.hp < .3 && inc > 0 && Spells.ready(g, p, 'Flash') && g.r() < sk + this.A(p, 'survival') * .1) {
          const home = Sim.fountain(p.side), base = DMath.atan2(home[1] - p.pos[1], home[0] - p.pos[0]);
          let best = null;
          for (const da of [0, -.5, .5, -1, 1]) { const ang = base + da, to = Spells.blinkTo(p.pos, [DMath.cos(ang), DMath.sin(ang)]); if (!to) continue; const over = !Rift.los(p.pos, to), far = foes.reduce((m, q: MatchPlayer) => Math.min(m, D(q.pos, to)), 99), sc = far + (over ? 3 : 0) - Math.abs(da); if (!best || sc > best.sc) best = { to, sc, over }; }
          if (best) { Spells.flash(g, p, best.to, Sim.lt(g, best.over ? 'flashWall' : 'flashEscape', { p: p.name })); p.fled = f.id; Sim.retreat(g, p, 18); continue; }
        }
        if (p.fled) { if (Spells.ready(g, p, 'Ghost') && inc > 0 && g.r() < sk) { p.ghost = g.t + 5; Sim.refresh(p); Spells.use(g, p, 'Ghost'); } continue; }
        // 점멸 이니시: 싸움이 막 열릴 때, 묶는 스킬(궁 우선)이 준비됐고 이길 싸움이면 점멸로 붙어 바로 묶는다
        if (g.t - f.t0 <= 1 && f.size >= 3 && !(f.fe && f.fe[p.side]) && Spells.ready(g, p, 'Flash')) {
          const s = this.kit(p).filter((x: any) => ['stun', 'up', 'pull'].includes(x.cc) && x.kind !== 'self' && this.ready(g, p, x)).sort((x: any, y: any) => +(y.key === 'R') - +(x.key === 'R'))[0];
          if (s && this.pWin(g, us, foes.filter((q: MatchPlayer) => !q.fled)) >= .5 && g.r() < (.4 + this.A(p, 'engage') * .2 + this.A(p, 'crack') * .1) * sk / .55) {
            const R = this.range(p, s), tg = foes.filter((q: MatchPlayer) => { const d = D(q.pos, p.pos); return d > R && d <= R + Spells.FLASH && Rift.los(p.pos, q.pos); }).sort((x, y) => this.isCarry(y) - this.isCarry(x) || D(x.pos, p.pos) - D(y.pos, p.pos))[0];
            const to = tg && Spells.blinkTo(p.pos, [tg.pos[0] - p.pos[0], tg.pos[1] - p.pos[1]], Math.min(Spells.FLASH, D(tg.pos, p.pos) - R + .8));
            if (to) {
              (f.fe ||= {})[p.side] = 1; p.flashEng = g.t;
              const rc = s.cc, hitW = ({ up: '그대로 띄워집니다', stun: '그대로 묶입니다', pull: '그대로 끌려옵니다' } as Dict)[rc];
              Spells.flash(g, p, to, Sim.lt(g, hitW ? 'flashEngage' : 'flashEngageNoHit', { p: p.name, u: s.name, tg: tg.name, hit: hitW }));
              const o = this.value(g, f, p, s, foes, us, false); if (o) this.cast(g, f, p, o, foes, us);
              continue;
            }
          }
        }
        // 점멸 마무리: 내 한 방(준비된 스킬 + 평타 2초)으로 죽는 적이 사거리 바로 밖
        if (Spells.ready(g, p, 'Flash') && p.hp > .25) {
          const reach = p.rng < 5 ? p.rng + 1.2 : p.rng, burst = (q: MatchPlayer) => this.kit(p).filter((x: any) => x.dmg && !x.oh && this.ready(g, p, x)).reduce((a: number, x: any) => a + this.frac(p, q, CStats.skillDmg(p, x.key, q)), 0) * this.mul(g, p, q, true) + this.frac(p, q, this.autoRaw(p, q)) * 2 * this.mul(g, p, q);
          const v = foes.filter((q: MatchPlayer) => { const d = D(q.pos, p.pos); return q.flashChased !== g.t && d > reach && d <= reach + Spells.FLASH && Rift.los(p.pos, q.pos) && burst(q) >= q.hp; }).sort((a, b) => a.hp - b.hp)[0];
          if (v && g.r() < (Spells.ready(g, v, 'Flash') ? .35 : .65) * sk / .55) { const to = Spells.blinkTo(p.pos, [v.pos[0] - p.pos[0], v.pos[1] - p.pos[1]], Math.min(Spells.FLASH, D(v.pos, p.pos) - reach + .6)); if (to) { p.hitTo = v; v.flashChased = g.t; Spells.flash(g, p, to, Sim.lt(g, 'flashChase', { p: p.name, v: v.name })); continue; } }
        }
        // 점화: 고정 피해(5초)로 마무리 각
        if (Spells.ready(g, p, 'Ignite')) {
          const amt = 70 + 20 * p.lvl, v = foes.filter((q: MatchPlayer) => D(q.pos, p.pos) <= 4.5 && Rift.los(p.pos, q.pos) && amt / Spells.maxHP(q) * .8 + this.incoming(g, q, us) * 2 >= q.hp).sort((a, b) => a.hp - b.hp)[0];
          if (v && g.r() < sk + .2) { Spells.use(g, p, 'Ignite', v.pos); this.ignite(g, f, p, v, amt); }
        }
        // 탈진: 우리 딜러를 무는 적 중 가장 아픈 쪽에게
        if (Spells.ready(g, p, 'Exhaust')) {
          const cs = us.filter((q: MatchPlayer) => this.isCarry(q) && q.hp < .7), v = foes.filter((q: MatchPlayer) => D(q.pos, p.pos) <= 4.5 && cs.some((c: MatchPlayer) => D(c.pos, q.pos) < q.rng + 1)).sort((a, b) => this.dpsOf(g, b, CStats.now(p) || { arm: 50, mr: 50 }) - this.dpsOf(g, a, CStats.now(p) || { arm: 50, mr: 50 }))[0];
          if (v && g.r() < sk + this.A(p, 'protect') * .2) { this.exhaust(g, p, v); Spells.use(g, p, 'Exhaust', v.pos, g.r() < .4 ? Sim.lt(g, 'exhaust', { p: p.name, v: v.name }) : null); }
        }
        if (Spells.ready(g, p, 'Ghost') && foes.some((q: MatchPlayer) => q.fled === f.id && q.hp < .3) && g.r() < sk * .6) { p.ghost = g.t + 5; Sim.refresh(p); Spells.use(g, p, 'Ghost'); }
      }
    },
    // 오브젝트 근처에서 밀려 빠지면 그 오브젝트를 잠시 내준다 (v3): 빠졌다가 같은 목적지로 다시 걸어 들어오는 오락가락 방지
    cede(g: Game, k: string, at: number[]) { for (const o of ['drag', 'grubs', 'herald', 'baron']) { const ob = g.obj[o]; if (Sim.objUp(g, o) || (ob.at && ob.at - g.t < 60)) if (Sim.dist(Rift.pos(Sim.PIT[o]), at) < 22) (ob.cede ||= {})[k] = g.t + 45; } },
    // 후퇴 (1초마다): 예측이 크게 밀리면 팀이 빠지고, 받는 피해로 곧 죽을 선수는 혼자라도 빠진다. 본진 안에서는 버틴다
    // v3.5 한타(14분부터 7명 이상): 조금 밀린다고 바로 흩어지지 않는다. 예전에는 4대4 이상의 66%에서 한쪽이 10초 안팎, 1킬쯤에 빠졌다 (5킬 이상 한타 경기당 .6번, LCK 1.7번)
    TF25: { t: 3, pw: .25, hp: .4, out: 2 },   // 25분부터는 질 싸움에서 더 일찍 빠진다 (뒤쪽 큰 싸움이 LCK보다 길고 많이 죽었다)
    TF35: { n: 7, from: 14, t: 6, pw: .08, hp: .2, out: 3, max: 45 },   // max: 한타가 이어지는 최대 시간 (보통 싸움은 25초)
    // v3.5 작은 싸움 (14분부터 6명 이하): 시작하자마자 승률만 보고 돌아서지 않는다. 예전에는 4~6명 싸움의 절반 이상이 킬 없이 6초 만에 흩어졌다
    //   t · pw · out: 위 TF35와 같다 · full · stay: 체력이 이보다 많은 선수는 팀이 빠질 때도 stay 확률로 남는다 (둘 이상 적으면 그대로 빠진다)
    SM35: { t: 4, pw: .14, hp: .3, out: 2, full: .6, stay: .5 },
    PREY35: { hp: .35, reach: 3 },   // 아직 싸움이 이어지는 중에도, 바로 앞에서 빠지는 체력 낮은 적은 마무리하러 간다 (지고 있지 않을 때)
    prey35(g: Game, f: Fight, p: MatchPlayer, q: MatchPlayer) {
      const P = this.PREY35; if (!Sim.V35 || !P || Sim.min(g) < 14 || q.hp >= P.hp || q.recall || p.hp < .35 || (p.side === 'B' ? f.pB ?? .5 : 1 - (f.pB ?? .5)) < .5) return false;
      return Sim.dist(q.pos, p.pos) <= p.rng + P.reach && Rift.los(p.pos, q.pos) && ((p.dive || 0) > g.t || !Sim.danger(g, p.side, q.pos, .6));
    },
    retreat(g: Game, f: Fight) {
      const live = [...f.mem].filter((p: MatchPlayer) => !p.dead && !p.fled), B = live.filter((p: MatchPlayer) => p.side === 'B'), R = live.filter((p: MatchPlayer) => p.side === 'R');
      if (!B.length || !R.length) return;
      const pB = this.pWin(g, B, R), go = new Set<any>(), T = Sim.V35 && Sim.min(g) >= this.TF35.from && f.mem.size >= this.TF35.n ? (Sim.min(g) >= 25 ? this.TF25 : this.TF35) : null, small = Sim.V35 && !T && Sim.min(g) >= this.TF35.from ? this.SM35 : null, Q = T || small;
      f.pB = pB;
      // v3: 거의 죽은 적을 칠 수 있고 나는 한 대 더 버틸 수 있으면 마무리하고 빠진다 (한 틱 남은 적을 두고 돌아서던 것)
      const fin = (q: MatchPlayer, foes: MatchPlayer[]) => this.FIN3 && !(!((q.dive || 0) > g.t) && Sim.danger(g, q.side, q.pos, .6)) && q.hp > this.incoming(g, q, foes) * this.FIN3[0] && foes.some((e: MatchPlayer) => { const d = Sim.dist(e.pos, q.pos), reach = q.rng < 5 ? q.rng + 1.2 : q.rng + .3; if (d > reach + 1 || !Rift.los(q.pos, e.pos)) return false; const A = this.autoRaw(q, e); return !!A && this.frac(q, e, A) * this.mul(g, q, e) * this.FIN3[1] >= e.hp + (e.sh && e.sh.until > g.t ? e.sh.v : 0); });
      for (const [k, us, foes, pw] of [['B', B, R, pB], ['R', R, B, 1 - pB]]) {
        const ag = (({ safe: .06, norm: 0, aggr: -.06 }) as Dict)[g.side[k]!.ins.aggr] || 0;
        const home = ['top', 'mid', 'bot'].some((l) => { const st = Sim.structOf(g, k, l); return /nexus|inhib/.test(st.kind) && Sim.dist(st.pos, f.at) < 18; });
        if (g.t - f.t0 >= (Q ? Q.t : 2) && pw < (Q ? Q.pw : .2) + ag && !home) { us.forEach((q: MatchPlayer) => { if (small && q.hp > small.full && foes.length - us.length < 2 && g.r() < small.stay) return; if (!fin(q, foes) && g.r() < .75 + this.A(q, 'composure') * .15) go.add(q); }); continue; }
        us.forEach((q: MatchPlayer) => {
          const inc = this.incoming(g, q, foes), thr = (Q ? Q.hp : Sim.V35 && Sim.min(g) < 14 ? this.RTE35 : Sim.min(g) < 10 ? .4 : .3) + ag - this.A(q, 'survival') * .05 + this.RT3;   // v3: 도망도 0.25초씩 걸어서 빠지므로(예전엔 1초어치를 한 번에) 조금 일찍 판단
          if (q.hp < thr && (inc * 2 > q.hp || pw < .45) && !home && !fin(q, foes) && g.r() < .65 + this.A(q, 'survival') * .15 + this.A(q, 'composure') * .1) go.add(q);
        });
        // 둘 이상 잘렸고 숫자에서 밀리면 남은 팀원도 빠진다
        const o = Sim.other(k); if (f.kills[o] >= (Q ? Q.out : 2) && us.length < foes.length && !home) us.forEach((q: MatchPlayer) => { if (!fin(q, foes) && g.r() < .75) go.add(q); });
      }
      go.forEach((p: MatchPlayer) => { p.fled = f.id; Sim.retreat(g, p, 18); });
    },
    // 전역 · 초장거리 궁 (1초마다): 보이는 적에게 실제 사거리 · 폭 · 날아가는 시간 · 피해로. 맞고 죽을 만할 때 쓴다
    globalUlts(g: Game) {
      if (g.t < 360) return;
      for (const a of g.pl) {
        if (a.dead || a.recall || a.tpCh || a.lvl < 6 || (a.cc || 0) > g.t || (a.castUntil || 0) > g.t) continue;
        const s = this.kit(a).find((x: any) => x.key === 'R'); if (!s || !s.dmg || !s.fx) continue;
        const fx = s.fx; if (!(fx.s === 'global' || (fx.r || 0) >= 3000) || !this.ready(g, a, s)) continue;
        const myF = g.fights.find((f) => f.mem.has(a)); if (myF) continue;   // 싸움 안에서는 일반 판단으로
        const R = this.range(a, s);
        const foes = g.pl.filter((q: MatchPlayer) => q.side !== a.side && !q.dead && !q.recall && Sim.dist(q.pos, a.pos) <= R && this.known(g, a.side, q) && (typeof Vision === 'undefined' || Vision.seen(g, a.side, q.pos)));
        if (!foes.length) continue;
        let best = null;
        for (const tg of foes) {
          // 맞는 대상: 직선(폭)이면 그 선 위, 범위(반경)면 떨어진 자리 둘레만 — 전역(이름 그대로 모두)만 전원 (예전에는 직스 · 제라스 궁 같은 원형도 보이는 적 전원이 맞았다)
          const hits = fx.w ? foes.filter((q: MatchPlayer) => this.seg(a.pos, this.past(a.pos, tg.pos, R), q.pos) < fx.w / 300 + .8) : fx.s === 'global' ? foes : foes.filter((q: MatchPlayer) => Sim.dist(q.pos, tg.pos) < (fx.rad || 200) / 150 + .8);
          let v = 0;
          for (const q of hits) { const d = CStats.skillDmg(a, 'R', q); if (!d) continue; const fr = this.frac(a, q, d) * this.mul(g, a, q, true) * this.sx(a) * (this.TICK[a.c] === 'R' ? this.CH_OFF : 1), ph = this.hitP(g, a, fx, q, s); v += ph * (fr >= q.hp ? 1 + q.hp : fr * .4); }
          if (!best || v > best.v) best = { s, v, tg, to: [...tg.pos], hits };
        }
        if (!best || best.v < .5 - this.A(a, 'crack') * .05) continue;
        // 날아가는 시간 (엔진 1초 ≈ 실제 2초): 1초 넘게 날아가면 쏘는 순간엔 쿨 · 연출만, 피해 · 판정은 닿을 때 (landTick)
        const fly = fx.spd ? Sim.dist(a.pos, best.tg.pos) * 150 / fx.spd / 2 : 0;
        g.fx.push({ type: 'beam', side: a.side, from: [...a.pos], at: [...best.tg.pos], t: g.t, dur: Math.max(1.6, fly + .8), fly, c: a.c, name: Sim.rName(a) });
        if (fly >= 1) {
          const ph = best.hits.map((q: MatchPlayer) => this.hitP(g, a, fx, q, s));
          this.cast(g, null, a, { ...best, hits: [] }, foes, [], true);
          (g.pend ||= []).push({ at: g.t + fly, a, s, hits: best.hits, ph, to: [...best.tg.pos] });
          continue;
        }
        const k0 = g.kills.length, hit = this.cast(g, null, a, best, foes, [], true);
        if (g.kills.length > k0 && g.t - ((g.ufT ||= {})[a.name] ?? -999) > 150) { g.ufT[a.name] = g.t; Sim.line(g, 'ultFinish', { s: a.name, u: Sim.rName(a), v: g.kills[g.kills.length - 1].v.name }); }
        else if (!hit.length && g.r() < .3) Sim.line(g, 'ultMiss', { p: a.name, u: Sim.rName(a) });
      }
    },

    // 날아가던 전역 궁이 닿는다: 그사이 죽었거나 귀환을 마친 대상은 빠지고, 나머지는 쏠 때 정한 확률로 맞는다 (묶여 있으면 무조건)
    landTick(g: Game) {
      if (!g.pend || !g.pend.length) return;
      const due = g.pend.filter((x: any) => x.at <= g.t); if (!due.length) return;
      g.pend = g.pend.filter((x: any) => x.at > g.t);
      for (const P of due) {
        const { a, s } = P, fx = s.fx, k0 = g.kills.length, hit: any = [];
        P.hits.forEach((q: MatchPlayer, i: number) => { if (q.dead || Sim.dist(q.pos, P.to) > 12) return;   /* 죽었거나 · 귀환을 마쳤거나 · 멀리 벗어났으면 빗나감 */ if ((q.cc || 0) > g.t || g.r() < P.ph[i]) hit.push(q); });
        for (const q of hit) {
          const d = CStats.skillDmg(a, s.key, q); if (d) this.deal(g, a, q, this.frac(a, q, d) * this.mul(g, a, q, true) * this.sx(a) * (this.TICK[a.c] === s.key ? this.CH_OFF : 1), g.fights.find((x) => x.mem.has(q)), { far: true, tag: 'skill:' + s.key });
          if (!q.dead && this.CC[s.cc]) q.cc = Math.max(q.cc || 0, g.t + this.CC[s.cc] * 1.4);
          if (!q.dead && s.cc === 'slow') q.slow = Math.max(q.slow || 0, g.t + 2);
        }
        g.fx.push({ type: hit.length ? 'boom' : 'whiff', side: a.side, at: [...P.to], t: g.t, dur: 1 });
        if (g.kills.length > k0 && g.t - ((g.ufT ||= {})[a.name] ?? -999) > 150) { g.ufT[a.name] = g.t; Sim.line(g, 'ultFinish', { s: a.name, u: Sim.rName(a), v: g.kills[g.kills.length - 1].v.name }); }
        else if (!hit.length && g.r() < .3) Sim.line(g, 'ultMiss', { p: a.name, u: Sim.rName(a) });
      }
    },

    // ---------- 판단 ----------
    // 마주침: 서로 보이는 만큼만 보고 각자 판단한다 (안개). 불리한 쪽은 물러나고, 대치가 길어지면 끊는다 (밀리는 쪽이 멀리 빠지거나 붙는다)
    encounter(g: Game, m: number) {
      const S = Sim;
      if (g.over || g.t < 100) return;
      const busy = new Set(); g.fights.forEach((f) => f.mem.forEach((p: MatchPlayer) => busy.add(p)));
      const ok = (p: MatchPlayer) => !p.recall && !p.tpCh && !p.fled && !busy.has(p) && !(m >= 14 && ['drag', 'baron'].some((o) => S.objTeam(g, p.side, o) && S.dist(p.pos, Rift.pos(S.PIT[o])) < 24));   // v3.5: 드래곤 · 바론 팀 콜 중에는 contact · 둥지 앞 한타가 맡는다
      if (m >= 8) g.pl.forEach((p: MatchPlayer) => { if (p.dead || !ok(p) || p.hold) return; const foes = S.near(g, S.other(p.side), p.pos, 13).filter((q: MatchPlayer) => this.known(g, p.side, q)); if (foes.length < 3) return; const mates = S.near(g, p.side, p.pos, 12); if (this.pWin(g, mates, foes) < .4 && !/nexus|inhib/.test(((S.threat(g, p.side) || {}).st || {}).kind || '')) S.fallBack(g, p, 14); });
      if (S.OVL_ON !== false) { const O = (g.ovl ||= {}), now = {};
        S.alive(g, 'B').forEach((a: MatchPlayer) => { if (ok(a)) S.alive(g, 'R').forEach((b: MatchPlayer) => { if (!ok(b) || S.dist(a.pos, b.pos) > 1.6) return; const key = a.p.id + '|' + b.p.id; (now as Dict)[key] = (O[key] || 0) + 1;
          if ((now as Dict)[key] >= 2 && S.fightAt(g, [(a.pos[0] + b.pos[0]) / 2, (a.pos[1] + b.pos[1]) / 2], 8, { where: '' })) (now as Dict)[key] = 0; }); });
        g.ovl = now; }
      let best: any = null;
      S.alive(g, 'B').forEach((a: MatchPlayer) => { if (ok(a)) S.alive(g, 'R').forEach((b: MatchPlayer) => {
        if (!ok(b)) return;
        const d = S.dist(a.pos, b.pos); if (d > 5.5 || (best && d >= best.d)) return;
        if (a.role === b.role && a.role !== 'JGL' && (m < 14 || ['TOP', 'BOT'].includes(a.role)) && S.distLane(a.pos, S.laneNow(g, a)) < 6) return;
        if (m < 14 && ['BOT', 'SUP'].includes(a.role) && ['BOT', 'SUP'].includes(b.role)) return;
        if (!Rift.los(a.pos, b.pos)) return;
        const face = S.laneFace(a, b);
        if ((a.metAt || 0) > g.t && (b.metAt || 0) > g.t) { if (d < 4.5 && !face) S.standoff(g, [a], [b]); return; }
        best = { a, b, d, face };
      }); });
      if (!best) return;
      const at = [(best.a.pos[0] + best.b.pos[0]) / 2, (best.a.pos[1] + best.b.pos[1]) / 2];
      const A = S.near(g, 'B', at, 12).filter(ok), Bp = S.near(g, 'R', at, 12).filter(ok);
      const tries = best.face ? 0 : Math.max(...[...A, ...Bp].map((p: MatchPlayer) => g.t - (p.metT || -99) < 40 ? p.metN || 0 : 0));
      [...A, ...Bp].forEach((p: MatchPlayer) => { p.metAt = g.t + 12; p.metN = tries + 1; p.metT = g.t; });
      // 각자 보이는 상대로 계산 (포탑 곁이면 유리)
      const tw = (k: string) => ['top', 'mid', 'bot'].some((l) => { const st = S.structOf(g, k, l); return st.kind !== 'nexus' && S.dist(st.pos, at) < 12; }) ? .5 : 0;
      const eB = this.pWin(g, A, Bp.filter((q: MatchPlayer) => this.known(g, 'B', q)), tw('B') - tw('R'));
      const eR = this.pWin(g, Bp, A.filter((q: MatchPlayer) => this.known(g, 'R', q)), tw('R') - tw('B'));
      const home = (k: string) => ['top', 'mid', 'bot'].some((l) => /nexus|inhib/.test(S.structOf(g, k, l).kind) && S.dist(S.structOf(g, k, l).pos, at) < 20);
      const lowB = A.some((p: MatchPlayer) => p.hp < .2), lowR = Bp.some((p: MatchPlayer) => p.hp < .2), kill = ((lowR && !lowB && A.length && A.every((p: MatchPlayer) => p.hp > .5)) || (lowB && !lowR && Bp.length && Bp.every((p: MatchPlayer) => p.hp > .5))) && g.r() < (S.KILLP ?? .6);
      if (!best.face && !kill) {
        let back = false;
        [['B', A, eB], ['R', Bp, eR]].forEach(([k, ps, e]) => { if (e < .3 && !home(k) && g.r() < .8 + ps.reduce((s: number, p: MatchPlayer) => s + this.A(p, 'mapAwareness'), 0) / Math.max(1, ps.length) * .15) { ps.forEach((p: MatchPlayer) => S.fallBack(g, p, 14 + (tries >= 2 ? 6 : 0))); back = true; if (A.length + Bp.length >= 4 && g.r() < .35) S.line(g, 'standoff', { t: g.side[k]!.t.short }); } });
        if (back) return;
      }
      // 대치 끊기: 세 번째 마주침부터는 견제만 하지 않는다 — 비슷하면 붙고, 밀리는 쪽은 멀리 빠진다
      if (!kill && !best.face && tries >= 2) {
        const weak = eB < eR ? ['B', A, eB] : ['R', Bp, eR];
        if (weak[2] < .42 && !home(weak[0])) { weak[1].forEach((p: MatchPlayer) => S.retreat(g, p, 20)); return; }
      } else if (!kill && g.r() > S.MEET * (best.face ? .3 : 1 + tries) * S.agr(g)) { if (!best.face) S.standoff(g, A, Bp); return; }
      const lane = ['top', 'mid', 'bot'].sort((x, y) => S.distLane(at, x) - S.distLane(at, y))[0];
      S.fightAt(g, at, 14, { where: home('B') || home('R') ? '본진' : S.distLane(at, lane) < 6 ? S.laneKo(lane) : '정글' });
    },
    // 라인전 교전 (10초마다): 맞상대끼리 — 예측이 크게 앞서거나 상대 체력이 낮으면 들어간다. 대부분은 견제(laneTick)로 끝난다
    TRADE0: .018, BOT35: 2.5,   // v3.5: 바텀 교전 확률 배율 (LCK 14분 전 킬의 절반이 바텀)
    laning(g: Game, m: number) {
      const S = Sim;
      ['TOP', 'MID'].forEach((role) => {
        const a = S.alive(g, 'B').find((p: MatchPlayer) => p.role === role), b = S.alive(g, 'R').find((p: MatchPlayer) => p.role === role), lane = a ? S.laneNow(g, a) : S.LANE_OF[role];
        if (g.t < 90 || !a || !b || a.tac === 'hold' || b.tac === 'hold' || a.recall || b.recall || a.tpCh || b.tpCh || S.dist(a.pos, b.pos) > 13 || S.distLane(a.pos, lane) > 5 || S.distLane(b.pos, lane) > 5) return;
        const pA = this.pWin(g, [a], [b]), edge = Math.abs(pA - .5), strong = pA > .5 ? a : b, weak = strong === a ? b : a;
        const go = (S.V35 ? this.TRADE35 : this.TRADE0) * S.agr(g) * Math.max((a.fx || {}).trade || 1, (b.fx || {}).trade || 1) * (strong.tac === 'press' ? 1.5 : 1) * (1 + this.A(strong, 'laning') * .3)
          + Math.max(0, edge - .12) * .6 * (weak.hp < .5 ? 1.6 : 1);
        if (g.r() > go) return;
        const press = (a.tac === 'press' ? 3 : 0) - (b.tac === 'press' ? 3 : 0) + ((a.fx || {}).duel || 0) - ((b.fx || {}).duel || 0), muE = (a.mu.wr - .5) * 25;
        S.fightAt(g, [(a.pos[0] + b.pos[0]) / 2, (a.pos[1] + b.pos[1]) / 2], 8, { bonus: { side: 'B', v: press + muE }, onEnd: (f: any) => { if (f.n && g.kills.length > 1) { const w = g.pl.find((x) => x.side === f.wk && x.role === role), l = g.pl.find((x) => x.side !== f.wk && x.role === role); (S.line(g, 'solo', { w: w!.name, l: l!.name, lane: S.laneKo(lane) }), g.r() < .4 && S.line(g, 'soloHype', { w: w!.name })); } } });
      });
      const [bl, rl] = ['B', 'R'].map((k) => S.laneNow(g, g.pl.find((p: MatchPlayer) => p.side === k && p.role === 'BOT')!)), duo = bl === rl ? bl : 'bot';   // 두 팀 바텀 듀오가 지금 만나는 라인 (둘 다 스왑했으면 탑)
      const bb = S.near(g, 'B', Rift.lane(duo, .5), 60).filter((p: MatchPlayer) => ['BOT', 'SUP'].includes(p.role)), rb = S.near(g, 'R', Rift.lane(duo, .5), 60).filter((p: MatchPlayer) => ['BOT', 'SUP'].includes(p.role));
      if (g.t >= 90 && bb.length && rb.length && S.dist(bb[0].pos, rb[0].pos) < 13 && S.distLane(bb[0].pos, duo) < 5) {
        const pB = this.pWin(g, bb, rb), edge = Math.abs(pB - .5), weakHp = Math.min(...(pB > .5 ? rb : bb).map((p: MatchPlayer) => p.hp));
        if (g.r() < (S.V35 ? this.TRADE35 : this.TRADE0) * (S.V35 ? this.BOT35 : .9) * S.agr(g) + Math.max(0, edge - .12) * .6 * (weakHp < .5 ? 1.6 : 1)) S.fightAt(g, [(bb[0].pos[0] + rb[0].pos[0]) / 2, (bb[0].pos[1] + rb[0].pos[1]) / 2], 10, { where: S.laneKo(duo) });
      }
    },
    // 라인 견제 (1초마다, 14분 전): 사거리가 길수록 · 라인전 능력치가 높을수록 자주 친다. 견제로는 죽지 않는다(체력 18% 아래로는 안 깎음) — 마무리는 교전으로
    //   14분 뒤(HARASS_MID): 라인이 섞인 뒤에도 사거리 안의 보이는 적과는 견제를 주고받는다 (사이드 · 오브젝트 대치 · 공성). 포지션 구분 없이, 체력 30% 아래로는 안 깎는다
    // 견제 v2 (DPM 검증 2026-12-09): 확률로 가끔 치던 것을 '쓸 수 있고 쓸 만하면 쓴다'로. 피해량은 쿨타임 · 마나 · 사거리 · 명중이 정한다
    //   스킬: 준비됐고 · 사거리 안이고 · 쓰고 나서도 마나가 reserve 이상 남으면, 견제 의지(w)만큼 쓴다
    //   평타: 막타 치러 들어온 상대가 사거리(+step) 안이면 주고받는다 (원거리는 자주, 근접은 붙어야)
    //   의지: 기본 + 라인전 능력치 + 전술(압박 · 안전) + 체력 우위 + 방금 맞았으면 받아친다 · 체력이 낮으면 거의 안 친다
    //   회복: 포션 (라인전 시작 2개, 귀환하면 1개) — 체력 65% 아래에서 15초 동안 120
    //   14분 뒤: 라인이 섞인 뒤에도 보이는 적과 같은 판단으로 (의지 × mid). 견제로는 죽지 않는다 (floor)
    //   값은 실제 DPM(tools/dpm-compare.md)과 킬 · 경기 시간(tools/validate-engine.md)을 함께 맞춘 것. 교전 배율 K도 같이 낮췄다 (피해는 늘고 덜 죽게)
    LT: { w0: .6, auto: .7, step: 1.5, reserve: .3, mid: 1, floor: .25, floorMid: .3, pots: 2, pot: 120 },
    laneTick(g: Game) {
      Sim.T = g.t;
      const S = Sim, m = S.min(g), late = m >= 14, L = this.LT; if (g.t < 90) return;
      const busy = S.busySet(g), floor = late ? L.floorMid : L.floor;
      for (const p of g.pl) {   // 포션
        if (p.dead) continue;
        if (p.pots == null) p.pots = p.role === 'JGL' ? 0 : L.pots;
        if (m < 14 && S.dist(p.pos, S.fountain(p.side)) < 14) p.pots = Math.max(p.pots, 1);
        if (!(p.potUntil > g.t) && p.pots > 0 && p.hp < .65 && !busy.has(p) && S.dist(p.pos, S.fountain(p.side)) >= 14) { p.pots--; p.potUntil = g.t + 15; }
        if (p.potUntil > g.t) { const st = CStats.now(p); if (st) p.hp = Math.min(typeof Kits !== 'undefined' ? Kits.hpCap(p, g) : 1, p.hp + L.pot / 15 / st.maxHP); }
      }
      for (const a of g.pl) {
        if (a.dead || a.recall || a.tpCh || busy.has(a) || (a.cc || 0) > g.t) continue;
        if (late ? S.dist(a.pos, S.fountain(a.side)) < 20 : (a.role === 'JGL' || !S.inLane(a))) continue;
        const lane = S.laneNow(g, a);
        const foes = g.pl.filter((q: MatchPlayer) => q.side !== a.side && !q.dead && !q.recall && !busy.has(q) && (late || (q.role !== 'JGL' && S.laneNow(g, q) === lane)) && S.dist(q.pos, a.pos) < (late && m < 25 && L.seeMid ? L.seeMid : (L.see || 9)) && Rift.los(a.pos, q.pos)); if (!foes.length) continue;
        const v = foes.sort((x, y) => x.hp - y.hp)[0], d = S.dist(a.pos, v!.pos);
        let w = L.w0 + this.A(a, 'laning') * .15 + (a.tac === 'press' ? .15 : ['safe', 'farm', 'hold'].includes(a.tac) ? -.12 : 0) + (a.hp - v!.hp) * .4
          + ((a.tradeT || -99) >= g.t - 2 ? .25 : 0) + (a.kind === 'arti' || a.kind === 'mage' ? .08 : 0) + ((a.fx || {}).trade ? (a.fx.trade - 1) * .5 : 0);
        if (a.hp < .35) w *= .25;
        if (a.role === 'SUP') w *= a.kind === 'tank' ? L.supTank ?? .8 : .8;   // 탱커 서폿은 이니시 스킬을 견제로 잘 안 쓴다 (v3: supTank)
        if (late) w *= L.mid * (m < 25 && L.mid25 ? L.mid25 : 1);   // mid25 · seeMid: 14~25분 대치 견제 (v3)
        if (w <= 0) continue;
        const cand = this.kit(a).filter((x: any) => x.key !== 'R' && x.dmg && !x.oh && x.kind === 'atk' && this.ready(g, a, x) && Math.min(this.range(a, x), L.maxR || 99) + (L.reach || 0) >= d && (!a.mpMax || a.mpCur - CStats.cost(a, x.key) >= a.mpMax * L.reserve));
        const s = this.pokePick ? this.pokePick(g, a, cand) : cand[0];   // v3: 솔랭에서 자주 쓰는 스킬을 더 자주
        // v3 근접: 사거리 밖에서 치지 않는다 — 이번 초에는 파고들고(hold), 붙은 다음 초에 친다 (멀리서 근접 평타 · 근접 스킬이 날아가 보이던 것)
        const mel = a.rng < 3, lunge = (r0: number) => { const u = [(a.pos[0] - v!.pos[0]) / (d || 1), (a.pos[1] - v!.pos[1]) / (d || 1)], r = Math.max(.5, r0 - .3); a.hold = { to: S.clampP([v!.pos[0] + u[0]! * r, v!.pos[1] + u[1]! * r]), until: g.t + 1 }; a.dash = g.t + 1; };
        if (s && mel && this.range(a, s) < 3 && d > this.range(a, s) + .6) { if (g.r() < w) lunge(this.range(a, s)); continue; }
        if (s && g.r() < w) {
          a.cd2[s.key] = g.t + this.cdReal(a, s.key); this.pay(a, s.key);
          const hits = Skills.hits(a, s, s.fx, [...v!.pos], v, foes, this.seg).filter((q: MatchPlayer) => g.r() < this.hitP(g, a, s.fx, q, s)), ix = (q: MatchPlayer) => g.pl.indexOf(q);
          hits.forEach((q: MatchPlayer) => { const dd = CStats.skillDmg(a, s.key, q); if (dd) { this.deal(g, a, q, this.frac(a, q, dd) * this.mul(g, a, q, true) * this.sx(a), null, { floor, tag: 'lane:' + s.key }); q.tradeT = g.t; } });
          g.sk.push({ t: Sim.fxT(g), i: ix(a), key: s.key, kind: s.kind, shape: s.shape, cc: '', name: s.name, icon: s.icon, form: '', fx: s.fx, from: [...a.pos], to: [...v!.pos], hit: hits.map(ix), miss: [], ally: [], big: false, kit: true });
          continue;
        }
        if (mel && d > a.rng + .6) { if (d <= a.rng + L.step + 2 && g.r() < w * L.auto * .8) lunge(a.rng); continue; }
        if (d <= a.rng + L.step && g.r() < w * L.auto * (a.rng >= 3 ? 1.3 : .8)) {
          this.autoHit(g, a, v, null, .5, { floor }); a.hitTo = v; a.hitAt = g.t; v!.tradeT = g.t;
          if (d <= v!.rng + (v!.rng < 3 ? .6 : L.step) && g.r() < .5 + this.A(v, 'laning') * .2) { this.autoHit(g, v, a, null, .5, { floor }); v!.hitTo = a; v!.hitAt = g.t; }   // 맞받아치기
        }
      }
    },
    HARASS: 1,         // 견제 빈도 배율 (14분 전)
    HARASS_MID: 0,
    // 팀 정비 (5초마다): 싸움 뒤 팀 체력이 바닥이고 근처에 상대가 없으면 다 같이 귀환 (오브젝트가 곧 나오면 기다린다)
    brain(g: Game) {
      const S = Sim, m = S.min(g);
      ['B', 'R'].forEach((k) => {
        this.closeCall(g, k); this.baseCall(g, k);
        const s = g.side[k], us = S.alive(g, k).filter((p: MatchPlayer) => !p.recall && S.dist(p.pos, S.fountain(k)) > 20);
        const was = s!.plan; s!.plan = S.threat(g, k) ? 'DEFEND' : S.finish(g, k) ? 'END' : s!.push && s!.push.until > g.t ? 'SIEGE' : 'MAP';
        if (s!.plan === 'DEFEND' && was !== 'DEFEND') S.alive(g, k).forEach((p: MatchPlayer) => { if (p.recall || p.tpCh || (p.hold && p.hold.until > g.t)) return; p.goal = S.target(g, p, m); p.gl = null; });   // 본진 위기가 시작되면 하던 일(포탑 수비 배정 · 웨이브)을 그 자리에서 접고 돌아온다 (0.3.13)
        if (us.length < 2 || s!.plan !== 'MAP' || g.fights.some((f) => us.some((p: MatchPlayer) => f.mem.has(p)))) return;
        const hp = us.reduce((a: number, p: MatchPlayer) => a + p.hp, 0) / us.length, oom = us.filter((p: MatchPlayer) => p.mpMax && p.mpCur < p.mpMax * .2).length;
        const soon = ['drag', 'baron', 'herald'].some((o) => { const ob = g.obj[o]; return ob && ob.at && (!ob.until || g.t < ob.until) && ob.at - g.t < 40 && ob.at - g.t > -60; });
        const safe = !us.some((p: MatchPlayer) => S.near(g, S.other(k), p.pos, 20).length);
        if (m >= 6 && !soon && safe && (hp < .5 || oom >= 3) && g.t - (s!.reset2 || -99) > 60) { s!.reset = g.t; s!.reset2 = g.t; s!.plan = 'RESET'; }
      });
    },
    CONTACT_GO3: .78,
    EVEN35: .1,    // v3.5: EVEN3 대신 (14~25분 비슷한 힘끼리 붙을 확률)
    GO35: .83,     // v3.5: CONTACT_GO3 대신. 작은 싸움이 끝까지 이어지게 되면서(SM35) .74 → .83: 덜 자주 붙고, 붙으면 결판을 낸다 (킬 수는 그대로)
    CATCH35: { b: .2, t: .15 },   // v3.5: CATCH3 대신
    KILL35: .5,   // v3.5: 빈사 상대를 봤을 때 잡으러 붙을 확률 추가
    EVEN3: 0,   // v3 14~25분: 비슷한 힘끼리 마주쳤을 때 붙을 확률
    CATCH3: { b: .24, t: .24 },   // v3 14분 이후: 밀리는 쪽이 빠지다 잡힐 확률 (기본 · 붙을 수단이 있을 때 추가). .06/.14는 14~25분 킬 6.3 (LCK 11) → 9.5   // v3: 마주쳤을 때 들어가는 기준 승률. .9는 거의 이길 때만 싸워 14~25분 킬이 LCK의 절반(5.1 vs 11.0) → 경기가 늘어졌다
    contact(g: Game) {
      const S = Sim, m = S.min(g); if (g.t < 100 || g.over) return;
      const busy = S.busySet(g), free = (p: MatchPlayer) => !p.dead && !p.recall && !p.tpCh && !p.fled && !busy.has(p) && !((p.cc || 0) > g.t);
      const order = g.r() < .5 ? g.pl : g.pl.slice().reverse();   /* 매초 어느 쪽부터 볼지 섞는다 */
      for (const a of order) {
        if (!free(a) || a.hp < .3 || (a.cT || 0) > g.t || S.danger(g, a.side, a.pos, 0)) continue;
        const foes = g.pl.filter((q: MatchPlayer) => q.side !== a.side && free(q) && S.dist(q.pos, a.pos) <= a.rng + .3 && Rift.los(a.pos, q.pos) && this.known(g, a.side, q)
          && !(m < 14 && S.inLane(a) && S.inLane(q) && S.laneNow(g, a) === S.laneNow(g, q)));   // 라인전 맞상대는 견제(laneTick)에서
        if (!foes.length) continue;
        const v = foes.sort((x, y) => x.hp - y.hp)[0];
        const kill = S.V35 && v!.hp < .3 && a.hp > .5 && !S.danger(g, a.side, v!.pos, .6);   // v3.5: 눈앞의 빈사 상대는 놔주지 않는다
        if (!kill && v!.hold && v!.hold.until > g.t + 1 && S.dist(v!.hold.to, a.pos) > S.dist(v!.pos, a.pos)) continue;   /* 이미 물러나는 중이면 쫓지 않는다 */
        a.cT = g.t + 4;
        this.autoHit(g, a, v, null, .6, { floor: .4 }); a.hitTo = v; a.hitAt = g.t;   /* 한두 대 (견제로는 40% 아래로 안 깎는다) */
        if (S.dist(a.pos, v!.pos) <= v!.rng + .3) this.autoHit(g, v, a, null, .5, { floor: .4 });
        const at = [(a.pos[0] + v!.pos[0]) / 2, (a.pos[1] + v!.pos[1]) / 2];
        const A = S.near(g, a.side, at, 12).filter(free), Bv = S.near(g, v!.side, at, 12).filter(free);
        // v3.5: 드래곤 · 바론 앞에 두 팀이 모였으면 한두 명씩 밀고 당기지 않는다. 셋 이상씩 붙었을 때 한타로 연다
        const oc = m >= 14 && ['drag', 'baron'].find((o) => S.objTeam(g, a.side, o) && S.objTeam(g, v!.side, o) && S.dist(at, Rift.pos(S.PIT[o])) < 24);
        if (oc && A.length >= 2 && Bv.length >= 2) { if (A.length >= 3 && Bv.length >= 3) S.fightAt(g, at, 18, { where: `${S.OBJ[oc]} 앞` }); continue; }
        const home = (k: string) => ['top', 'mid', 'bot'].some((l) => /nexus|inhib/.test(S.structOf(g, k, l).kind) && S.dist(S.structOf(g, k, l).pos, at) < 20);
        const eA = this.pWin(g, A, Bv.filter((q: MatchPlayer) => this.known(g, a.side, q))), eV = this.pWin(g, Bv, A.filter((q: MatchPlayer) => this.known(g, v!.side, q)));
        // 확실히 강한 쪽만 들어간다 (교전 성향 · 이니쉬 능력치). 비슷하면 약한 쪽이 거리를 벌린다 — 사거리 안에서 그냥 서 있지 않는다
        const ag = (k: string) => (({ safe: .05, norm: 0, aggr: -.05 }) as Dict)[g.side[k]!.ins.aggr] || 0, eng = (ps: MatchPlayer[]) => ps.reduce((s: number, q: MatchPlayer) => s + this.A(q, 'engage') + this.A(q, 'crack') * .5, 0) * .02;
        const edge = (us: MatchPlayer[], them: MatchPlayer[]) => us.length > them.length || Math.min(...them.map((q: MatchPlayer) => q.hp)) < .5;   /* 끊기는 인원 우위나 빈사 상대가 있을 때만 (골드 차이만으로는 아니다) */
        const CG = S.V35 ? this.GO35 : this.CONTACT_GO3, goA = eA >= CG + ag(a.side) - eng(A) && edge(A, Bv), goV = eV >= CG + ag(v!.side) - eng(Bv) && edge(Bv, A);
        // v3 14~25분: 비슷한 힘끼리 마주치면 가끔은 그냥 붙는다 (EVEN3) — 프로 중반의 주고받는 교전. 지는 쪽은 싸움 안에서 빠진다
        const EV = S.V35 ? this.EVEN35 : this.EVEN3, even = m >= 14 && m < 25 && EV > 0 && A.length >= 2 && Bv.length >= 2 && Math.abs(eA - eV) < .2 && g.r() < EV;
        if (!goA && !goV && !even) { const [ps, k] = eA < eV ? [A, a.side] : [Bv, v!.side]; if (!home(k)) { ps.forEach((q: MatchPlayer) => S.fallBack(g, q, 12)); this.cede(g, k, at); } continue; }
        if (even && !goA && !goV) { const lane = ['top', 'mid', 'bot'].sort((x, y) => S.distLane(at, x) - S.distLane(at, y))[0]; S.fightAt(g, at, 12, { where: S.distLane(at, lane) < 6 ? S.laneKo(lane) : '정글' }); continue; }
        // 밀리는 쪽은 보자마자 빠진다. 잡히는 건 강한 쪽에 붙을 수단(돌진기 · 묶기)이 준비됐거나 약한 쪽이 맵을 못 볼 때
        { const [hs, ws, wk] = goA ? [A, Bv, v!.side] : [Bv, A, a.side];
          if (!hs.length || !ws.length) continue;   // 앞에서 친 평타로 한쪽이 죽었거나(v3 1타씩) 묶여서 빠진 경우
          if (!home(wk)) {
            const tool = hs.some((q: MatchPlayer) => this.kit(q).some((x: any) => (['dash', 'init'].includes(x.kind) || ['stun', 'up', 'pull'].includes(x.cc)) && this.ready(g, q, x) && this.range(q, x) >= S.dist(q.pos, ws[0].pos)));
            const C3 = m >= 14 ? (S.V35 ? this.CATCH35 : this.CATCH3) : null, catchP = (C3 ? C3.b : .06) + (tool ? (C3 ? C3.t : .14) : 0) - ws.reduce((s2: number, q: MatchPlayer) => s2 + this.A(q, 'mapAwareness'), 0) / Math.max(1, ws.length) * .12 + (ws.some((q: MatchPlayer) => (q.slow || 0) > g.t) ? .15 : 0);
            ws.forEach((q: MatchPlayer) => S.fallBack(g, q, 14)); this.cede(g, wk, at);
            if (g.r() > catchP + (kill && hs.includes(a) ? this.KILL35 : 0)) continue;
          } }
        const lane = ['top', 'mid', 'bot'].sort((x, y) => S.distLane(at, x) - S.distLane(at, y))[0];
        S.fightAt(g, at, 12, { where: home('B') || home('R') ? '본진' : S.distLane(at, lane) < 6 ? S.laneKo(lane) : '정글' });
      }
    },
    // ---------- 팀 운영 (5초마다) ----------
    // 전술은 명령이 아니라 성향: 고른 운영 구도는 '본대를 떠나 사이드에 답하러 가는 문턱'을 움직일 뿐이다.
    //   사이드에서 상대가 우리 포탑을 칠 때(1~2명) — 막을 수 있는 선수를 보낸다 / 못 막으면 반대편에서 이득을 챙긴다(교환) / 정말 가치가 없으면 내준다
    //   점수 = 지킬 건물 가치 × 위급함  vs  보내는 비용(인원 × 이동 시간 × 운영 구도 성향 × 곧 나올 오브젝트)
    SETUP_COST: { five: 2, '14': .8, '131': .65 },
    structVal(st: any) { return st.kind === 'inhib' ? 3.2 : st.kind === 'tower' ? [1, 1.6, 2.3][st.i] : 4; },
    objSoon(g: Game, k: string) { return ['drag', 'baron', 'herald'].some((o) => { const ob = g.obj[o]; return ob && ob.at && (!ob.until || g.t < ob.until) && ob.at - g.t < 60 && (o !== 'baron' || Sim.min(g) >= 20); }); },
    // v3.5 본진 앞 수비: 상대 셋 이상이 억제기 포탑 · 억제기를 치면, 치는 만큼만 막으러 간다 (전원 소집은 쌍둥이 · 넥서스부터 — threat)
    //   예전에는 쌍둥이 · 넥서스 앞에 와야 비상이라 귀환(8초)하는 사이 끝났다. 억제기까지 비상에 넣으면(DEF 2) 전원이 묶여 경기가 늘어진다
    BASE35: { n: 3, r: 18, from: 14, far: 45 },   // n: 공격 인원 · r: 건물에서 거리 · from: 몇 분부터 · far: 이보다 멀면 귀환해서 막는다
    baseCall(g: Game, k: string) {
      const S = Sim, s = g.side[k]!, o = S.other(k), B = this.BASE35, prev = s.bcall; s.bcall = null;
      if (!S.V35 || S.min(g) < B.from || S.threat(g, k) || S.threat(g, o) || S.finish(g, k)) return;
      const deep = S.LANES3.map((lane: string) => ({ lane, st: S.structOf(g, k, lane) })).filter((x: Front) => x.st.kind === 'inhib' || (x.st.kind === 'tower' && x.st.i === 2))
        .map((x: Front) => ({ ...x, n: S.near(g, o, x.st.pos, B.r).filter((q: MatchPlayer) => !q.recall && this.known(g, k, q)).length })).filter((x: Front & { n: number }) => x.n >= B.n)
        .sort((a: Front & { n: number }, b: Front & { n: number }) => b.n - a.n || (a.st.kind === 'inhib' ? -1 : 1))[0];
      if (!deep) return;
      const at = deep.st.pos, busy = S.busySet(g);
      const ids = S.alive(g, k).filter((q: MatchPlayer) => !busy.has(q) || S.dist(q.pos, at) < 20).sort((a: MatchPlayer, b: MatchPlayer) => S.dist(a.pos, at) - S.dist(b.pos, at)).slice(0, deep.n).map((q: MatchPlayer) => q.p.id);
      s.bcall = { lane: deep.lane, at, ids };
      S.alive(g, k).forEach((q: MatchPlayer) => { if (!ids.includes(q.p.id) || (prev && prev.ids.includes(q.p.id)) || q.recall || q.tpCh || busy.has(q) || (q.hold && q.hold.until > g.t)) return; q.goal = this.defSpot(g, q, deep.lane); q.gl = null; });
    },
    // v3.5 본진 싸움 열기 (매초): 쌍둥이 · 넥서스를 막으러 온 선수가 상대를 보고만 있지 않고 해볼 만하면 붙는다
    //   예전에는 셋 이상 살아서 진 경기에서 수비 3명이 체력 92%로 넥서스 옆에 서 있었고, 싸움이 열린 시간은 13%뿐이었다
    STAND35: { nexus: .2, nexusT: .45, min: 3, cd: 10, leave: .65, caught: .15 },   // nexus · nexusT: 붙는 기준 승률 · min: 모이는 인원 · leave: 수비가 이만큼 유리하면 공격 쪽이 물러난다 · caught: 그때 잡힐 확률
    baseStand(g: Game) {
      const S = Sim; if (!S.V35 || S.min(g) < this.BASE35.from) return;
      ['B', 'R'].forEach((k) => {
        const s = g.side[k]!, o = S.other(k), th = S.threat(g, k); if (!th || (s.standT || 0) > g.t) return;
        const at = th.st.pos;
        const busy = S.busySet(g), ok = (q: MatchPlayer) => !q.recall && !q.tpCh && !q.fled && !busy.has(q);
        const atk = S.near(g, o, at, 14).filter((q: MatchPlayer) => ok(q) && this.known(g, k, q)), def = S.near(g, k, at, 16).filter(ok); if (!atk.length || !def.length) return;
        const nx = th.st.kind === 'nexus' && s.nxhp < 1; if (!nx && def.length < Math.min(this.STAND35.min, atk.length)) return;   // 하나씩 나가서 잡히지 않는다: 모인 다음에
        const need = nx ? this.STAND35.nexus : this.STAND35.nexusT;
        const pw = this.pWin(g, def, atk, s.nexusT ? .4 : 0); if (pw < need) return;   // 포탑이 남아 있으면 수비가 유리하다
        s.standT = g.t + this.STAND35.cd;
        // 수비가 되살아나 불리해졌으면 공격 쪽은 남아서 하나씩 잡히지 않고 빠진다 (넥서스가 거의 깨졌으면 끝까지 친다)
        if (pw > this.STAND35.leave && !(nx && s.nxhp < .35)) { g.side[o]!.close = null; atk.forEach((q: MatchPlayer) => S.retreat(g, q, 24)); if (g.r() > this.STAND35.caught) return; }
        S.fightAt(g, this.cen(atk), 14, { where: '본진', dive: k });
      });
    },
    // v3.5 끝내러 가기: 후반 한타를 크게 이기면(상대 둘 이상 사망 · 둘 이상 많음) 가장 많이 뚫린 라인으로 다 같이 간다
    //   예전에는 이기고도 40초 중 건물을 친 시간이 5%뿐이라(나머지는 웨이브 · 사이드) 75초 안에 끝낸 경우가 20%였다
    END35: { from: 25, dead: 2, up: 2, dur: 75, hp: .2, fit: .4, spd: 2.3, bld: 5, keep: .5 },   // dead: 죽은 상대 수 · up: 인원 차이 · dur: 미는 시간 (초) · hp: 이보다 낮으면 빠진다 · fit: 이만큼 성한 선수만 센다 · spd · bld: 걷는 속도(초당 칸) · 건물 하나에 걸리는 시간 · keep: 본진에서 이보다 질 것 같으면 다 같이 뺀다
    closeCall(g: Game, k: string) {
      const S = Sim, s = g.side[k]!, o = S.other(k), E = this.END35; if (!S.V35 || S.min(g) < E.from) return;
      const us = S.alive(g, k), them = S.alive(g, o).length;
      if (s.close && (s.close.until <= g.t || us.length <= them)) s.close = null;
      if (s.close) {
        // 치러 간 자리에서 되살아난 수비에 밀리면 남아서 하나씩 잡히지 않고 같이 뺀다
        const at = S.structOf(g, o, s.close.lane).pos, atk = us.filter((p: MatchPlayer) => S.dist(p.pos, at) < 20), def = S.alive(g, o).filter((p: MatchPlayer) => S.dist(p.pos, at) < 26);
        if (atk.length && def.length && !(g.side[o]!.nxhp < .35) && this.pWin(g, atk, def) < E.keep) { s.close = null; s.push = null; atk.forEach((p: MatchPlayer) => { if (!g.fights.some((f) => f.mem.has(p))) S.retreat(g, p, 24); }); }
      }
      if (s.close || 5 - them < E.dead || us.length < them + E.up || S.threat(g, k)) return;
      if (S.objUp(g, 'baron') && S.LANES3.every((l: string) => S.structOf(g, o, l).kind === 'tower')) return;   // 억제기가 하나도 안 열렸고 바론이 있으면 끝내러 가지 않고 바론부터
      const c = this.cen(us), dep = (st: Front['st']) => st.kind === 'nexus' ? 6 : st.kind === 'nexusT' ? 5 : st.kind === 'inhib' ? 4 : st.i || 0;
      const lane = S.LANES3.map((l: string) => ({ lane: l, st: S.structOf(g, o, l) })).sort((a: Front, b: Front) => dep(b.st) - dep(a.st) || S.dist(a.st.pos, c) - S.dist(b.st.pos, c))[0].lane;
      // 가서 부수는 동안 되살아날 상대까지 세고도 성한 우리 쪽이 많을 때만 (한타를 이기고 달려갔다가 되살아난 수비에 상대 본진에서 잡히던 것 — 25분 뒤 큰 싸움이 LCK 19초 · 우리 51초)
      const fit = us.filter((p: MatchPlayer) => p.hp >= E.fit && !p.recall && !p.tpCh), st = S.structOf(g, o, lane), left = st.kind === 'nexus' ? 1 : st.kind === 'nexusT' ? 2 : st.kind === 'inhib' ? 3 : 4 + (2 - (st.i || 0));
      const eta = g.t + S.dist(st.pos, c) / E.spd + left * E.bld, back = g.pl.filter((p: MatchPlayer) => p.side === o && p.dead && p.dead < eta).length;
      if (fit.length < them + back + 1) return;
      s.close = { lane, until: g.t + E.dur }; s.push = { lane, until: g.t + E.dur };
      us.forEach((p: MatchPlayer) => { if (p.recall || p.tpCh || p.hp < E.hp || g.fights.some((f) => f.mem.has(p))) return; p.goal = S.siegeSpot(g, p, lane); p.gl = null; p.hold = null; });
    },
    closing(g: Game, k: string) { const c = g.side[k]!.close; return Sim.V35 && c && c.until > g.t ? c : null; },
    baseJob(g: Game, p: MatchPlayer) { const c = g.side[p.side]!.bcall; return Sim.V35 && c && c.ids.includes(p.p.id) && !Sim.threat(g, p.side) ? c : null; },
    macro(g: Game) {
      const S = Sim, m = S.min(g); if (m < 12) return;
      (g.r() < .5 ? ['B', 'R'] : ['R', 'B']).forEach((k) => {
        const s = g.side[k], o = S.other(k), prev = s!.asg || {}; s!.asg = {};
        if (S.threat(g, k) || S.finish(g, k) || this.closing(g, k)) return;   // 본진 위기 · 끝낼 기회는 다 같이 (구버전 규칙)
        const busy = S.busySet(g), used = new Set(S.alive(g, k).filter((q: MatchPlayer) => this.baseJob(g, q)));
        // v3: 맡은 수비는 기한(15초)까지 지킨다 — 5초마다 새로 짜면서 빠졌다 들어갔다 하며 맵을 오가던 것 (이상행동 1순위)
        const keep = new Set();
        for (const [id, a] of Object.entries(prev) as [string, any][]) {
          const q = S.alive(g, k).find((x: MatchPlayer) => x.p.id == id), st = S.structOf(g, k, a.lane);
          if (!q || q.recall || q.hp < .3 || a.until <= g.t || used.has(q) || !st || !S.alive(g, o).some((x: MatchPlayer) => !x.recall && S.dist(x.pos, st.pos) < 22)) continue;
          s!.asg[id] = a; used.add(q); keep.add(a.lane);
        }
        for (const lane of S.LANES3) {
          if (keep.has(lane)) continue;
          const st = S.structOf(g, k, lane); if (!st || (st.kind === 'nexus' && lane !== 'mid')) continue;   /* 쌍둥이 · 넥서스도 (넥서스는 한 번만) */
          const atk = S.alive(g, o).filter((q: MatchPlayer) => !q.recall && S.dist(q.pos, st.pos) < 18);
          if (!atk.length || atk.length > 2) continue;   // 3명 이상이면 본대 공성: 수비 규칙(defendSpot) 몫
          const here = S.alive(g, k).filter((q: MatchPlayer) => !q.recall && S.dist(q.pos, st.pos) < 16);
          if (here.length && this.pWin(g, here, atk, .6) >= .5) continue;   // 이미 막고 있다
          const base = /nexus/.test(st.kind);
          const val = this.structVal(st) * (atk.some((q: MatchPlayer) => q.hp > .6) ? 1 : .8);
          const tf = (this.SETUP_COST[s!.ins.setup] ?? 1) * (this.objSoon(g, k) ? 2 : 1) * (s!.push && s!.push.until > g.t ? 1.5 : 1);
          const soonO = this.objSoon(g, k), cands = S.alive(g, k).filter((q: MatchPlayer) => !q.recall && !q.tpCh && !busy.has(q) && !used.has(q) && !here.includes(q) && S.dist(q.pos, st.pos) < 80 && !(soonO && S.objFor(g, q, m)))
            .map((q: MatchPlayer) => ({ q, sc: S.dist(q.pos, st.pos) / 2.4 - this.A(q, 'splitPush') * 10 - this.A(q, 'rotation') * 4 - (['bruiser', 'tank', 'dive'].includes(q.kind) ? 6 : 0) - ((Style.of(q.c) || {}).split || .4) * 10
              + (q.role === 'SUP' ? 18 : q.role === 'JGL' ? 6 : 0) + (prev[q.p.id] && prev[q.p.id].lane === lane ? -25 : 0) }))
            .sort((x: any, y: any) => x.sc - y.sc).map((x: any) => x.q);
          const pick = [];
          for (const c of cands) { pick.push(c); if (this.pWin(g, [...here, ...pick], atk, .6) >= .55 || pick.length >= atk.length + 1) break; }
          const pw = pick.length ? this.pWin(g, [...here, ...pick], atk, .6) : 0, eta = pick.length ? Math.max(...pick.map((q: MatchPlayer) => S.dist(q.pos, st.pos))) / 2.4 : 99;
          const cost = tf * pick.length * (eta > 35 ? 1.6 : 1) * (1 - this.A(pick[0] || {}, 'mapAwareness') * .15);
          if (pick.length && (pw >= .45 || base) && (val * 1.6 >= cost || base)) {   /* 본진은 무조건 */
            pick.forEach((q: MatchPlayer) => { used.add(q); s!.asg[q.p.id] = { lane, kind: 'def', until: g.t + 15 }; q.goal = this.defSpot(g, q, lane); q.hold = null; });
            if (!prev[pick[0].p.id] && g.t - (s!.defSay || -99) > 180 && g.t - (g.waveG || -99) > 45 && g.r() < .5) { s!.defSay = g.t; g.waveG = g.t; const n = pick[0].name; S.line(g, 'towerDef', { p: n, lane: S.laneKo(lane), t: g.side[k]!.t.short }); }
            continue;
          }
          // 막을 수 없으면 반대편에서 이득 (교환): 스플릿 하나가 빠진 만큼 나머지가 숫자에서 앞설 때
          if (m >= 14 && !(s!.push && s!.push.until > g.t) && !this.objSoon(g, k) && !Sim.objUp(g, 'baron')) {
            const rest = S.alive(g, o).filter((q: MatchPlayer) => !atk.includes(q)), us = S.alive(g, k).filter((q: MatchPlayer) => !q.recall && !used.has(q));
            const l2 = S.LANES3.filter((l: string) => l !== lane).map((l: string) => ({ l, st: S.structOf(g, o, l) })).filter((x: any) => !/nexus/.test(x.st.kind)).sort((a2: any, b2: any) => S.dist(a2.st.pos, this.cen(us)) - S.dist(b2.st.pos, this.cen(us)))[0];
            if (l2 && us.length >= 3 && this.pWin(g, us, rest.filter((q: MatchPlayer) => this.known(g, k, q) || g.r() < .6)) >= .5) {
              s!.push = { lane: l2.l, until: g.t + 45 }; s!.trade = g.t;
              if (g.t - (s!.trSay || -99) > 240 && g.r() < .5) { s!.trSay = g.t; S.line(g, 'crossMap', { t: s!.t.short, lane: S.laneKo(l2.l) }); }
            }
          }
        }
      });
    },
    cen(ps: MatchPlayer[]) { return ps.length ? [ps.reduce((a: number, p: MatchPlayer) => a + p.pos[0], 0) / ps.length, ps.reduce((a: number, p: MatchPlayer) => a + p.pos[1], 0) / ps.length] : [50, 50]; },
    defSpot(g: Game, p: MatchPlayer, lane: string) { const st = Sim.structOf(g, p.side, lane), q = Sim.toward(st.pos, p.side, 3); return Sim.clampP([q[0] + p.off[0] * .5, q[1] + p.off[1] * .5]); },
    // ---------- 웨이브 정리 (5초마다, 12분부터) ----------
    //   우리 쪽으로 밀려오는 상대 웨이브는 반드시 누군가 지운다. 라인마다 위험도(웨이브 크기 · 슈퍼 미니언 · 노리는 건물 · 거리)를 보고
    //   가장 알맞은 선수(가까움 · 라인 클리어 · 그 라인 담당 · 서폿은 마지막)를 보낸다. 내부 포탑 · 억제기 · 본진 쪽 웨이브는 오브젝트 · 대치보다 먼저.
    //   예전에는 팀 운영이 상대 챔피언만 보고 웨이브는 보지 않아, 라인전 뒤 미드에 모여 있는 동안 사이드 웨이브가 쌓여 억제기 · 넥서스를 미니언이 깨는 경기가 많았다 (베타 피드백)
    WAVE_R: 34,          // 우리 맨 앞 건물에서 이 거리 안으로 들어온 웨이브를 본다
    // 본진 위기 중 웨이브 일: 위협받는 건물(쌍둥이 · 넥서스) 곁의 웨이브만. 넥서스 · 쌍둥이는 세 라인이 같은 건물을 가리켜
    //   예전에는 '위협 라인 == 웨이브 라인'으로만 걸러, 넥서스가 맞는 동안 멀쩡한 선수가 같은 이름의 라인 바깥 웨이브를 지우러 나갔다 (0.3.13, 베타 제보)
    waveOk(g: Game, k: string, w: any) { const th = Sim.threat(g, k); return !th || (w && Sim.dist(w.p, th.st.pos) < 16); },
    waveSpot(g: Game, p: MatchPlayer, w: any, lane: string) { const L = Rift.L[lane].len, sg = p.side === 'B' ? -1 : 1; return Sim.clampP(Rift.lane(lane, w.s + sg * 2.4 / L)); },
    waveDuty(g: Game) {
      const S = Sim, m = S.min(g); if (m < 12) return;
      ['B', 'R'].forEach((k) => {
        const s = g.side[k], o = S.other(k), prev = s!.wasg || {}; s!.wasg = {};
        if (S.finish(g, k) || this.closing(g, k)) return;   // 끝낼 기회면 다 같이 끝내러 간다
        const busy = S.busySet(g), def = s!.asg || {}, used = new Set(S.alive(g, k).filter((q: MatchPlayer) => this.baseJob(g, q))), amb = s!.amb && s!.amb.until > g.t ? s!.amb.id : null;
        const jobs = [], keep = new Set();
        // v3: 웨이브 정리도 기한(12초)까지는 그 웨이브가 남아 있는 한 그대로 — 목표가 5초마다 맵 반대편으로 바뀌던 것
        for (const [id, a] of Object.entries(prev) as [string, any][]) {
          const q = S.alive(g, k).find((x: MatchPlayer) => x.p.id == id), w = S.frontW(g, a.lane, o);
          if (!q || q.recall || q.hp < .3 || a.until <= g.t || busy.has(q) || used.has(q) || def[id] || !w || w.n < .5 || !this.waveOk(g, k, w)) continue;
          s!.wasg[id] = a; used.add(q); keep.add(a.lane);
        }
        for (const lane of S.LANES3) {
          if (keep.has(lane)) continue;
          const w = S.frontW(g, lane, o); if (!w || w.n < 1.5) continue;
          const st = S.structOf(g, k, lane), d = S.dist(w.p, st.pos); if (d > this.WAVE_R && !w.sup) continue;
          const inner = st.kind !== 'tower' || st.i >= 1, size = w.n * (w.sup ? 1.4 : 1) * (S.buffed(g, o, w.p) ? 1.5 : 1);
          // 이미 지우고 있는 아군 (웨이브 곁 · 싸우는 중이 아님)
          const on = S.alive(g, k).filter((q: MatchPlayer) => !q.recall && !q.tpCh && !busy.has(q) && S.dist(q.pos, w.p) <= 9);
          const clr = on.reduce((a: number, q: MatchPlayer) => a + S.pushRate(g, q, m), 0);
          if (clr * 12 >= size) continue;   // 12초 안에 지울 수 있으면 충분
          if (!this.waveOk(g, k, w)) continue;   // 본진 위기면 본진 앞 웨이브만
          const must = inner || w.sup || size >= 9;   // 안쪽 건물 · 슈퍼 미니언 · 쌓인 웨이브는 반드시
          jobs.push({ lane, w, st, inner, size, must, need: size - clr * 12, pri: this.structVal(st) * (1 + size / 8) * (1 + Math.max(0, this.WAVE_R - d) / this.WAVE_R) });
        }
        jobs.sort((a, b) => b.pri - a.pri);
        const soon = this.objSoon(g, k), push = s!.push && s!.push.until > g.t;
        for (const j of jobs) {
          const enemies = S.alive(g, o).filter((q: MatchPlayer) => !q.recall && S.dist(q.pos, j.w.p) < 16 && this.known(g, k, q));
          let left = j.need;
          const cands = S.alive(g, k).filter((q: MatchPlayer) => !q.recall && !q.tpCh && !busy.has(q) && !used.has(q) && !def[q.p.id] && q.p.id !== amb && S.dist(q.pos, j.w.p) < 90
              && (q.hp > .35 || (j.must && q.hp > .2))
              && (j.must || !((soon || push) && S.objFor(g, q, m))))   // 바깥 포탑 웨이브는 오브젝트 · 공성을 깨면서까지 가지 않는다
            .map((q: MatchPlayer) => ({ q, sc: S.dist(q.pos, j.w.p) / 2.4 - (S.laneNow(g, q) === j.lane && q.role !== 'SUP' ? (S.V35 && m < S.OWN35.until && S.dist(q.pos, j.w.p) < 72 ? S.OWN35.wave : 8) : 0) - (typeof Kits !== 'undefined' ? (Kits.clearOf(q.c, g.t / 60) - 1) * 10 : 0)
              - (['mage', 'arti', 'adc'].includes(q.kind) ? 4 : 0) + (q.role === 'SUP' ? 22 : q.role === 'JGL' ? 6 : 0) - this.A(q, 'rotation') * 4 + (prev[q.p.id] && prev[q.p.id].lane === j.lane ? -20 : 0) }))
            .sort((x: any, y: any) => x.sc - y.sc).map((x: any) => x.q);
          const pick = [];
          for (const c of cands) {
            if (!j.must && S.dist(c.pos, j.w.p) / 2.4 > 30) break;   // 바깥 웨이브는 30초 안에 닿는 선수만
            pick.push(c); left -= S.pushRate(g, c, m) * 12;
            if (left <= 0 || pick.length >= (j.must && j.size >= 14 ? 2 : 1)) break;
          }
          if (!pick.length) continue;
          // 상대가 웨이브 곁에 지키고 있으면 혼자 들어가 죽지 않는다 (안쪽 건물은 우리 포탑을 끼고 받는다)
          if (enemies.length && this.pWin(g, pick, enemies, j.inner ? .4 : 0) < (j.inner ? .3 : .45)) continue;
          pick.forEach((q: MatchPlayer) => { used.add(q); s!.wasg[q.p.id] = { lane: j.lane, kind: 'wave', until: g.t + 12 }; q.goal = this.waveSpot(g, q, j.w, j.lane); q.hold = null; q.gl = null; });
          s!.waveN = (s!.waveN || 0) + 1;
          if (j.must && !prev[pick[0].p.id] && g.t - (s!.waveSay || -99) > 150 && g.t - (g.waveG || -99) > 45 && g.r() < .35) { s!.waveSay = g.t; g.waveG = g.t; S.line(g, 'waveClear', { p: pick[0].name, lane: S.laneKo(j.lane) }); }
        }
      });
    },
    // 목적지: 팀 운영이 맡긴 일이 있으면 그것, 아니면 구버전 운영(포지션 · 운영 구도 성향)
    target(g: Game, p: MatchPlayer, m: number, old: any) {
      const bc = this.baseJob(g, p); if (bc) return this.defSpot(g, p, bc.lane);
      const cl = this.closing(g, p.side); if (cl && p.hp >= this.END35.hp && !Sim.threat(g, p.side)) return Sim.siegeSpot(g, p, cl.lane);
      const a = (g.side[p.side]!.asg || {})[p.p.id];
      if (a && a.until > g.t && !Sim.threat(g, p.side)) return this.defSpot(g, p, a.lane);
      const wv = (g.side[p.side]!.wasg || {})[p.p.id];
      if (wv && wv.until > g.t) {
        const th = Sim.threat(g, p.side), w = Sim.frontW(g, wv.lane, Sim.other(p.side));
        if (w && w.n > .5 && (!th || this.waveOk(g, p.side, w))) return this.waveSpot(g, p, w, wv.lane);
      }
      const amb = g.side[p.side]!.amb; if (amb && amb.id === p.p.id && amb.until > g.t && !Sim.threat(g, p.side)) return amb.at;
      const oc = Sim.objCallSpot(g, p); if (oc) return oc;   // v3.5 드래곤 · 바론 팀 콜은 공성(push)보다 먼저
      return old(g, p, m);
    },
    // ---------- 다이브 ----------
    //   상대가 포탑 아래에 있으면, 포탑 피해까지 넣은 예측으로 확실히 이길 때만 들어간다 (미니언이 포탑을 받아 주면 포탑 몫이 작다)
    //   예전에는 예측값이 커진 만큼 다이브 문턱(0.7)을 쉽게 넘어, 무리한 다이브와 포탑에 죽는 장면이 많았다 — 베타 피드백
    DIVE_NEED: .72,
    towerAt(g: Game, k: string, at: number[]) { return Sim.twList(g, Sim.other(k)).filter((t: any) => Sim.dist(t.pos, at) < Sim.TW_R + 4).sort((a: any, b: any) => Sim.dist(a.pos, at) - Sim.dist(b.pos, at))[0]; },
    diveOk(g: Game, k: string, us: MatchPlayer[], foes: MatchPlayer[], at: number[]) {
      const S = Sim, under = foes.filter((q: MatchPlayer) => S.danger(g, k, q.pos, .6, true));
      if (!under.length && !S.danger(g, k, at, .6, true)) return null;   // 포탑과 상관없는 싸움
      const tw = this.towerAt(g, k, at) || this.towerAt(g, k, under[0] ? under[0].pos : at); if (!tw) return null;
      const tb = (S.tanked(g, tw) ? .3 : .8) * (tw.i >= 1 ? 1.15 : 1);
      const m = S.min(g), ag = (({ safe: .06, norm: 0, aggr: -.06 }) as Dict)[g.side[k]!.ins.aggr] || 0;
      const need = this.DIVE_NEED + ag + (m < 10 ? .08 : 0) - us.reduce((a: number, p: MatchPlayer) => a + this.A(p, 'objective') + this.A(p, 'teamfight'), 0) / Math.max(1, us.length) * .02;
      return this.pWin(g, us, foes, -tb) >= need;
    },
    fightAt(g: Game, at: number[], radius: number, opt: any, old: any) {
      const S = Sim, pick = (k: string) => S.alive(g, k).filter((p: MatchPlayer) => !p.recall && !p.tpCh && !p.fled && S.dist(p.pos, at) <= S.joinR(p, at, radius) && S.reach(p.pos, at, S.joinR(p, at, radius)));
      const A = pick('B'), Bp = pick('R'); if (!A.length || !Bp.length) return old(g, at, radius, opt);
      const dv = {};
      for (const k of ['B', 'R']) {
        const us = k === 'B' ? A : Bp, foes = k === 'B' ? Bp : A, ok = opt.dive === k ? true : this.diveOk(g, k, us, foes, at);
        (dv as Dict)[k] = ok === true;
        if (ok === false && foes.every((q: MatchPlayer) => S.danger(g, k, q.pos, .6, true)) && opt.dive !== S.other(k)) return null;   // 상대가 전부 포탑 아래인데 못 들어가면 싸움이 나지 않는다
      }
      const f = old(g, at, radius, opt); if (f) f.dive = dv;
      return f;
    },
    // 포탑 앞 대치에서 공격 쪽이 들어갈지 (구버전 skirmish의 v2): 포탑까지 넣은 예측으로
    skirmish(g: Game, m: number) {
      const S = Sim; if (g.over || g.t < g.calm || m < 14) return;
      for (const k of (g.r() < .5 ? ['B', 'R'] : ['R', 'B'])) {
        const o = S.other(k);
        for (const lane of Sim.shuffle(S.LANES3.slice(), g.r)) {
          const st = S.structOf(g, o, lane), atk = S.near(g, k, st.pos, 20).filter((q: MatchPlayer) => !q.goal || S.dist(q.goal, st.pos) < 24), def = S.near(g, o, st.pos, 15);
          if (atk.length < 3 || def.length < 1) continue;
          const deep = /nexus/.test(st.kind), ok = this.diveOk(g, k, atk, def, st.pos);
          if (ok === false) continue;
          const pw = this.pWin(g, atk, def), base = deep ? .5 : m >= 28 ? .3 : .18;
          if (g.r() < base * Math.min(1, Math.max(0, (pw - .55) * 4))) {
            S.fightAt(g, S.toward ? [def.reduce((a: number, q: MatchPlayer) => a + q.pos[0], 0) / def.length, def.reduce((a: number, q: MatchPlayer) => a + q.pos[1], 0) / def.length] : st.pos, 18, { where: `${S.laneKo(lane)} 포탑 앞`, dive: ok ? k : undefined });
            return;
          }
        }
      }
    },
    // 포탑 탈출: 다이브 중이 아닌데 체력이 낮은 채 상대 포탑 사거리 안이면, 사거리 밖으로 가장 짧은 방향(포탑 반대편)으로 바로 빠진다
    //   (예전에는 본진 쪽으로 천천히 빠지다 사거리 끝에서 마지막 한두 대를 맞고 처형되는 일이 많았다)
    towerEscape(g: Game) {
      const S = Sim;
      for (const p of g.pl) {
        if (p.dead || p.recall || p.tpCh || (p.cc || 0) > g.t || p.hp > .4 || (p.dive > g.t && p.hp > .25)) continue;
        const tw = S.danger(g, p.side, p.pos, .8, true); if (!tw) continue;
        const d = S.dist(p.pos, tw.pos) || .1, out = S.TW_R + 2.5 - d;
        const to = S.clampP([p.pos[0] + (p.pos[0] - tw.pos[0]) / d * out, p.pos[1] + (p.pos[1] - tw.pos[1]) / d * out]);
        if (S.danger(g, p.side, to, 0, true)) continue;
        p.hold = { to, until: g.t + 3 }; p.dash = g.t + 1; p.dive = 0; p.noDive = g.t + 15; p.pass = g.t + 3;
      }
    },
    // ---------- 강타 ----------
    //   오브젝트 체력이 강타 피해 아래로 내려오면 우리 정글이 강타로 마무리한다. 상대 정글이 둥지 곁(10 안)에 있으면 스틸을 노린다
    //   (우리 강타가 빠졌으면 크게, 아니면 강타 능력치 싸움 · 근처에서 싸우는 중이면 조금 더)
    smiteDmg(p: MatchPlayer) { return [600, 900, 1200][Math.min(2, typeof JunglePet !== 'undefined' ? JunglePet.stage(p) : 0)]; },
    canSmite(g: Game, p: MatchPlayer, pit: number[]) { return p && !p.dead && !p.recall && !p.tpCh && !((p.cc || 0) > g.t) && typeof Spells !== 'undefined' && Spells.ready(g, p, 'Smite') && Sim.dist(p.pos, pit) < 10 && Rift.los(p.pos, pit); },
    objHit(g: Game, o: string, ps: MatchPlayer[], old: any) {
      let d = old(g, o, ps); if (!ps.length || typeof Spells === 'undefined') return d;
      const S = Sim, k = ps[0]!.side, ob = g.obj[o], pit = Rift.pos(S.PIT[o]), R0 = S.objNeed(g, o) - (ob.prog[k] || 0);
      const jg = g.pl.find((q: MatchPlayer) => q.side === k && q.role === 'JGL'), en = g.pl.find((q: MatchPlayer) => q.side !== k && q.role === 'JGL');
      const mine = this.canSmite(g, jg, pit) && R0 <= this.smiteDmg(jg), theirs = this.canSmite(g, en, pit) && R0 <= this.smiteDmg(en);
      if (!mine && !theirs) return d;
      const fight = g.fights.some((f) => S.dist(f.at, pit) < 22);
      if (theirs) {
        const ch = mine ? .06 + this.A(en, 'smite') * .12 - this.A(jg, 'smite') * .06 + (fight ? .06 : 0) : .3 + this.A(en, 'smite') * .2 + (fight ? .1 : 0);
        if (g.r() < ch) { Spells.use(g, en, 'Smite', pit); g._steal = { o, thief: en }; return R0 + 1; }
      }
      if (mine && g.r() < .88 + this.A(jg, 'smite') * .1) {
        Spells.use(g, jg, 'Smite', pit);
        if ((theirs || fight) && g.r() < .6) S.line(g, 'smiteSave', { p: jg!.name, o: S.OBJ[o] });
        return R0 + 1;
      }
      return d;
    },
    objAward(g: Game, o: string, wk: string, t0: any, old: any) { const st = g._steal && g._steal.o === o ? g._steal.thief : null; g._steal = null; return old(g, o, wk, st || t0); },
    // 오브젝트 한타: 구버전은 둥지 앞에서 싸우는 동안 아무도 오브젝트를 치지 않았다. 이제 그 싸움에서 앞서는 쪽은 1~2명(정글 먼저)이 계속 치고, 강타로 마무리를 노린다
    objFight(g: Game) {
      const S = Sim;
      for (const o of ['drag', 'baron', 'herald', 'grubs']) {
        if (!S.objUp(g, o) || g.over) continue;
        const ob = g.obj[o], pit = Rift.pos(S.PIT[o]), f = g.fights.find((x) => S.dist(x.at, pit) < 22); if (!f) continue;
        const mem = [...f.mem].filter((p: MatchPlayer) => !p.dead && !p.fled), B = mem.filter((p: MatchPlayer) => p.side === 'B'), R = mem.filter((p: MatchPlayer) => p.side === 'R'); if (!B.length && !R.length) continue;
        const pB = this.pWin(g, B, R);
        for (const [k, us, pw] of [['B', B, pB], ['R', R, 1 - pB]]) {
          if (pw < .55 && us.length) continue;
          const hs = S.alive(g, k).filter((p: MatchPlayer) => !p.recall && !((p.cc || 0) > g.t) && S.dist(p.pos, pit) < 10 && Rift.los(p.pos, pit)).sort((a: MatchPlayer, b: MatchPlayer) => +(b.role === 'JGL') - +(a.role === 'JGL')).slice(0, 2);
          if (!hs.length) continue;
          ob.prog[k] = (ob.prog[k] || 0) + S.objHit(g, o, hs) * .7; (ob.hitT ||= {})[k] = g.t;
          if (ob.prog[k] >= S.objNeed(g, o)) { S.objAward(g, o, k); break; }
        }
      }
    },
    // ---------- 매복 ----------
    //   혼자 사이드 · 정글에 있는 상대 곁, 상대가 못 보는 부쉬에 정글(중반부터는 서폿도)이 숨어 기다린다. 다가오면 덮친다 (맵 리딩이 좋으면 눈치채고 빠진다)
    ambushPlan(g: Game) {
      const S = Sim, m = S.min(g); if (m < 9 || typeof Vision === 'undefined') return;
      ['B', 'R'].forEach((k) => {
        const s = g.side[k], o = S.other(k);
        if (s!.amb && s!.amb.until > g.t) return; s!.amb = null;
        if (this.objSoon(g, k) || S.threat(g, k) || (s!.push && s!.push.until > g.t)) return;
        const busy = S.busySet(g), ag = (({ safe: .6, norm: 1, aggr: 1.4 }) as Dict)[s!.ins.aggr] || 1;
        const hs = S.alive(g, k).filter((p: MatchPlayer) => (p.role === 'JGL' || (p.role === 'SUP' && m >= 14)) && p.hp > .6 && !p.recall && !busy.has(p) && !(s!.asg || {})[p.p.id] && !S.objFor(g, p, m));
        for (const h of hs) {
          if (g.r() > .25 * ag * (1 + this.A(h, 'pathing') * .4)) continue;
          const vs = S.alive(g, o).filter((v: MatchPlayer) => !v.recall && this.known(g, k, v) && !S.alive(g, o).some((q: MatchPlayer) => q !== v && S.dist(q.pos, v.pos) < 15) && !S.danger(g, k, v.pos, 3) && S.dist(v.pos, h.pos) < 45);
          for (const v of vs) {
            const fo = S.fountain(o), bush = Vision.BUSH.filter(([x, y]: any) => { const b = [x, y], d = S.dist(b, v.pos); return d >= 4 && d <= 12 && !Vision.lit(g, o, b) && !Vision.seen(g, o, b) && S.dist(b, h.pos) < 40; })
              .sort((a: number[], b: number[]) => (S.dist(a, v.pos) + S.dist(a, h.pos) * .3 - (S.dist(a, fo) < S.dist(v.pos, fo) ? 3 : 0)) - (S.dist(b, v.pos) + S.dist(b, h.pos) * .3 - (S.dist(b, fo) < S.dist(v.pos, fo) ? 3 : 0)))[0];
            if (!bush) continue;
            s!.amb = { id: h.p.id, v: v.p.id, at: [bush[0], bush[1]], until: g.t + 30 }; h.goal = s!.amb.at; h.hold = null;
            return;
          }
        }
      });
    },
    ambushTick(g: Game) {
      const S = Sim;
      ['B', 'R'].forEach((k) => {
        const s = g.side[k], a = s!.amb; if (!a) return;
        const h = g.pl.find((p: MatchPlayer) => p.p.id === a.id), v = g.pl.find((p: MatchPlayer) => p.p.id === a.v);
        if (!h || !v || h.dead || v.dead || v.recall || a.until <= g.t || g.fights.some((f) => f.mem.has(h))) { s!.amb = null; return; }
        if (S.dist(h.pos, a.at) > 2.2 || S.dist(v.pos, h.pos) > 7.5 || !Rift.los(h.pos, v.pos)) return;
        if (typeof Vision !== 'undefined' && Vision.seen(g, v.side, h.pos)) { s!.amb = null; return; }   // 들켰다
        s!.amb = null;
        if (g.r() < .12 + this.A(v, 'mapAwareness') * .2) { S.retreat(g, v, 14); return; }   // 눈치채고 빠진다
        v.cc = Math.max(v.cc || 0, g.t + .8); v.slow = g.t + 2; h.hold = { to: [...v.pos], until: g.t + 2 }; h.dash = g.t + 1;
        const f = S.fightAt(g, [(h.pos[0] + v.pos[0]) / 2, (h.pos[1] + v.pos[1]) / 2], 10, { where: '매복' });
        if (f && g.r() < .8) S.line(g, 'ambush', { p: h.name, v: v.name });
      });
    },
    // 매초 (Sim.step 뒤)
    // 웨이브를 맡은 선수는 매초 웨이브를 따라간다 (목적지는 10초마다만 다시 정하므로)
    waveFollow(g: Game) {
      ['B', 'R'].forEach((k) => { const W = g.side[k]!.wasg; if (!W) return;
        for (const id in W) { const a = W[id]; if (a.until <= g.t) continue;
          const p = g.pl.find((q: MatchPlayer) => q.p.id === id && q.side === k); if (!p || p.dead || p.recall || p.tpCh || (p.hold && p.hold.until > g.t)) continue;
          const w = Sim.frontW(g, a.lane, Sim.other(k)); if (!w || w.n <= .5) { delete W[id]; continue; }
          if (!this.waveOk(g, k, w)) { delete W[id]; p.goal = Sim.target(g, p, Sim.min(g)); p.gl = null; continue; }   // 본진이 맞기 시작하면 바깥 웨이브는 버리고 바로 돌아온다 (다음 10초 판단까지 기다리지 않는다)
          const ws = this.waveSpot(g, p, w, a.lane);
          // v3: 앞 웨이브가 죽어 '맨 앞 웨이브'가 멀리 뒤 웨이브로 바뀌면 목적지가 튄다 — 그 자리에 닿기 전엔 크게 튀는 갱신은 미룬다
          if (p.goal && Sim.dist(ws, p.goal) > 6 && Sim.dist(p.pos, p.goal) > 2) continue;
          p.goal = ws; p.gl = null; } });
    },
    // v3: 혼자 상대 진영에 나가 있는 선수의 안전 판단 (2초마다, 14분부터). 실제 선수는 적 정글 · 미드가 안 보이면 깊이 들어가지 않는다
    //   빠진다: 보이는 적 2명 이상이 22 안 · 또는 적 4명 이상이 6초 넘게 안 보임 (근처 아군 15 안에 없을 때만). 빠진 뒤 20초는 다시 판단하지 않는다
    //   예전: 1 대 3 · 1 대 4로 잡혀 죽는 '혼자 끊김'이 후반 죽음의 큰 몫이었다
    isoSafe(g: Game) {
      const S = Sim; if (g.t % 2 || S.min(g) < 14) return;
      const busy = S.busySet(g);
      g.pl.forEach((p: MatchPlayer) => {
        if (p.dead || p.recall || p.tpCh || busy.has(p) || (p.isoT || 0) > g.t) return;
        if (p.hold && !(S.V35 && S.dist(p.hold.to, S.fountain(p.side)) > S.dist(p.pos, S.fountain(p.side)) - 4)) return;   // v3.5: 앞으로 걸어가던 중(웨이브 · 오브젝트)이면 그것보다 먼저 살핀다
        const o = S.other(p.side), own = S.dist(p.pos, S.fountain(o)) > S.dist(p.pos, S.fountain(p.side));
        if (S.V35 && S.dist(p.pos, S.fountain(p.side)) > 20) {
          const see = S.near(g, o, p.pos, 20).filter((q: MatchPlayer) => this.notices(g, p, q)), mates = S.near(g, p.side, p.pos, 15).length;   // mates: 나까지
          // v3.5 빈사: 체력 35% 아래인데 멀쩡한 적이 보이면 먼저 빠진다 (빠진 뒤 귀환은 decideRecalls)
          if (p.hp < .35 && see.some((q: MatchPlayer) => q.hp > p.hp + .1 && S.dist(q.pos, p.pos) < 15)) { S.retreat(g, p, 16); p.isoT = g.t + 8; return; }
          // v3.5 고립: 우리 진영에서도 혼자 있는데 적 둘 이상이 보이면 빠진다 (고립사의 71%가 우리 진영이었다)
          if (own && mates < 2 && see.length >= 2) { S.retreat(g, p, 16); p.isoT = g.t + 12; (g.isoN ||= 0); g.isoN++; return; }
        }
        if (own || p.hold) return;   // 우리 진영이면 괜찮다
        if (S.alive(g, p.side).some((q: MatchPlayer) => q !== p && S.dist(q.pos, p.pos) < 15)) return;
        if (S.threat(g, o) || S.finish(g, p.side)) return;   // 상대 본진을 밀고 있을 때는 다 같이 간다
        const foes = S.alive(g, o), vis = foes.filter((q: MatchPlayer) => this.known(g, p.side, q) && S.dist(q.pos, p.pos) < 22).length, miss = foes.filter((q: MatchPlayer) => !this.known(g, p.side, q)).length;
        if (vis >= 2 || (miss >= 4 && foes.length >= 4)) { S.retreat(g, p, 16); p.isoT = g.t + 20; (g.isoN ||= 0); g.isoN++; }
      });
    },
    tick(g: Game) { this.landTick(g); this.see(g); this.isoSafe(g); this.waveFollow(g); this.towerEscape(g); this.ambushTick(g); this.contact(g); this.baseStand(g); this.objFight(g); if (g.t % 5 === 0) { this.brain(g); this.macro(g); this.waveDuty(g); this.ambushPlan(g); } },
    // 10초마다 (Sim.decide 앞): 수행력 다시 계산 (시기 곡선 · 조합 시기 · 클러치)
    tick10(g: Game) { g.pl.forEach((p: MatchPlayer) => this.exeOf(g, p)); },
  });
};
