// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — core.ts에서 나눈 구역 (4단계 정리). 속성 순서는 core.ts의 corePart이 정한다
import type { Pt } from '../../types';
import type { DraftState } from '../../../draft/types';
import type { ScheduledMatch } from '../../../types/game';
import { DMath } from '../../../core/dmath';
import { part } from '../../types';
import type { Game, MatchPlayer, Fight, Dict } from '../../types';

export const setupPart = (env: Dict) => {
  const { Sim, Sim2, Sim3, Rift, Vision, JunglePet, Spells, Kits, Skills, Patch, CStats, Draft, Stats, Coach, Style, Player, Cond, Lines, Rivalry, Schedule, Season, Traits, Mastery, Champions } = env;
  return part({
    PIT: { drag: 'DRA', baron: 'BAR', grubs: 'BAR', herald: 'BAR' },
    OBJ: { drag: '드래곤', grubs: '공허 유충', herald: '전령', baron: '바론' },
    // 오브젝트마다 모이는 포지션 (드래곤은 바텀 쪽 4인, 유충·전령은 탑 쪽, 바론은 5인)
    OBJ_ROLES: { drag: ['JGL', 'MID', 'BOT', 'SUP'], grubs: ['JGL', 'TOP', 'MID'], herald: ['JGL', 'TOP', 'MID', 'SUP'], baron: ['TOP', 'JGL', 'MID', 'BOT', 'SUP'] },
    OBJ_NEED: { drag: 30, grubs: 12, herald: 30, baron: 40 },   // (예전 고정값, 스탯이 없을 때만)
    // 오브젝트 실제 체력 (분에 따라 오른다) · 방어 배율. 치는 선수의 평타 + 스킬 DPS로 깎는다 (예전에는 1초에 1인당 10 고정이라 바론이 1~2초 만에 녹았다)
    objNeed(g: Game, o: string) {
      if (typeof CStats === 'undefined' || !Object.keys(CStats.base).length) return this.OBJ_NEED[o];
      const m = this.min(g);
      return o === 'baron' ? 12000 + 180 * Math.max(0, m - 20) : o === 'herald' ? 6500 + 120 * Math.max(0, m - 14) : o === 'grubs' ? 2000 + 40 * Math.max(0, m - 6)
        : (this.elder(g) ? 9000 + 150 * Math.max(0, m - 30) : Math.min(6500, 3500 + 110 * Math.max(0, m - 5)));
    },
    // 오브젝트 방어력 · 마법 저항력 (실제 수치)
    OBJ_DEF: { drag: [21, 30], grubs: [20, 20], herald: [60, 50], baron: [120, 70], elder: [120, 70] },
    // 1초(실제 1초) 피해: 평타 + 스킬(재사용 대기마다 한 번, 70%)을 오브젝트 방어로 깎아서. 정글은 강타 몫을 조금 더
    //   (예전에는 '엔진 1초 = 실제 2초' 시절 값 그대로 2배였고 방어도 약하게 깎아, 바론이 2~3초 · 유충이 1초 만에 녹았다 — 베타 피드백)
    objDps(g: Game, p: MatchPlayer, o: string) {
      const key = o + '|' + p.lvl + '|' + p.inv.length; if (p._od && p._od.k === key) return p._od.v;
      const A = CStats.now(p); if (!A) return 150;
      let ph = A.ad * A.as * (1 + A.crit * (A.critX || .75)), mg = 0, tr = 0;
      (typeof Skills !== 'undefined' ? Skills.of(p.c) : []).forEach((s: any) => { if (s.key === 'R') return; const d = CStats.skillDmg(p, s.key, p), cd = CStats.cd(p, s.key); if (!d || !cd) return; const n = .7 / (cd * .85); ph += (d.p || 0) * n; mg += (d.m || 0) * n; tr += (d.t || 0) * n; });
      const [arm, mr] = this.OBJ_DEF[o === 'drag' && this.elder(g) ? 'elder' : o];
      const v = ph * 100 / (100 + Math.max(0, arm * (1 - A.armPen) - A.leth)) + mg * 100 / (100 + Math.max(0, mr * (1 - A.mpenP) - A.mpen)) + tr + (p.role === 'JGL' ? 25 + p.lvl * 3 : 0);
      p._od = { k: key, v }; return v;
    },
    STAY35: 20,   // v3.5: 새 목적지로 가기 시작하고 이만큼(초)은 아까 자리로 되돌아가지 않는다
    BACK35: 14,   // v3.5: 마주쳤다 빠질 때 상대와 벌리는 거리 (fallBack)
    V35: true,   // 엔진 v3.5 규칙 (2026-12-22). 끄면 v3와 결과가 똑같다 — 정답지 대조(tools/golden)가 끄고 돌린다
    LANE_OF: { TOP: 'top', MID: 'mid', BOT: 'bot', SUP: 'bot' },
    DRAGONS: [['화염', 'dragon_infernal'], ['바다', 'dragon_ocean'], ['바람', 'dragon_cloud'], ['대지', 'dragon_mountain'], ['마법공학', 'dragon_hextech'], ['화학공학', 'dragon_chemtech']],
    ICON: { baron: 'baron', herald: 'riftherald', grubs: 'grub', tower: 'tower', inhib: 'inhibitor', nexusT: 'tower', nexus: 'nexus' },
    SPEED: 24,   // 10초 동안 걷는 거리 (맵 %). 1초에 SPEED / 10
    TP_CH: 4, RECALL_CH: 8,
    TRADE: .03,   // 라인 딜교환이 열리는 빈도 (10분 킬이 실제보다 많아 .04 → .03)
    // 교전 성향: 두 팀 평균 (적극적인 팀이 있으면 싸움이 잦다)
    agr(g: Game) { const f = { safe: .7, norm: 1, aggr: 1.35 }; return ((f as Dict)[g.side.B!.ins.aggr] + (f as Dict)[g.side.R!.ins.aggr]) / 2; },   // 라인 맞상대가 붙어 있을 때 10초마다 딜교환이 시작될 확률
    CLOSE: 3,   // CLOSE: 골드 6천~1만4천 앞설수록 공성이 최대 (1 + CLOSE)배 빨라진다   // 1초 이동으로 바꾸면서 공성 위치 도착이 늦어진 만큼 (검증표의 경기 시간에 맞춘 값)   // 텔레포트 · 귀환 정신집중 (초)
    // 역할별 기본 자리 (같은 팀이 한 점에 겹치지 않게)
    OFF: { TOP: [-2.2, -1.2], JGL: [.4, -2.6], MID: [0, 0], BOT: [2.2, 1.2], SUP: [-.6, 2.4] },
    audit: null, // 배열을 넣으면 원칙 위반을 기록한다 (검사용)

    // 섞기 (피셔-예이츠): sort(() => r() - .5)는 브라우저(자바스크립트 엔진)마다 결과가 달라 같은 시드에서 크롬 · 사파리 · 서버의 경기가 갈렸다 (2026-12-21)
    shuffle(a: any, r: any) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; },
    rng(seed: string) { let h = 1779033703 ^ seed.length; for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; } return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; },
    fountain(k: string) { return Rift.pos(k === 'B' ? 'bF' : 'rF'); },
    min: (g: Game) => g.t / 60,
    other: (k: string) => k === 'B' ? 'R' : 'B',
    dist: (a: Pt, b: Pt) => { const x = a[0] - b[0], y = a[1] - b[1]; return Math.sqrt(x * x + y * y); },   // Math.hypot보다 빠르다 (자주 불림)
    clampP: (p: MatchPlayer) => Rift.snap([Math.max(4, Math.min(96, p[0])), Math.max(4, Math.min(96, p[1]))], 1),   // 벽에서 한 칸은 띄운다 (벽 모서리에 걸려 헤매지 않게)   // 맵 안 + 벽 밖
    alive(g: Game, k: string) { const P = g.pl, o = []; for (let i = 0; i < P.length; i++) { const p = P[i]; if (p!.side === k && !p!.dead) o.push(p); } return o; },   // filter와 같은 결과 (자주 불려 콜백 없이)
    gold(g: Game, k: string) { return g.pl.filter((p: MatchPlayer) => p.side === k).reduce((a: number, p: MatchPlayer) => a + p.gold, 0); },
    lead(g: Game, k: string) { return this.gold(g, k) - this.gold(g, this.other(k)); },
    near(g: Game, k: string, at: number[], r: number) { return this.alive(g, k).filter((p: MatchPlayer) => !p.recall && this.dist(p.pos, at) <= r); },
    // at에서 자기 우물 쪽으로 d만큼
    toward(at: Pt, k: string, d: number) { const f = this.fountain(k), L = this.dist(at, f) || 1; return this.clampP([at[0] + (f[0] - at[0]) / L * d, at[1] + (f[1] - at[1]) / L * d]); },
    // 라인 위 구조물 앞(공격하는 쪽 기준 d만큼 못 미친 곳)
    before(lane: string, pos: number[], k: string, d: number) { const pr = Rift.proj(lane, pos); return Rift.lane(lane, pr.s + (k === 'B' ? -1 : 1) * d / Rift.L[lane].len); },
    distLane(at: number[], lane: string) { return Rift.proj(lane, at).d; },
    // 특성 (data/traits.json): 경기 시작 때 정해지는 OVR 보정 · 팀 보정. 경기 중 효과는 tpow · fightTick · laning 등에서 p.fx 로 읽는다
    traitsIn(g: Game, S: DraftState) {
      const m0 = Schedule.all && S.series && Schedule.all.find((x: ScheduledMatch) => x.id === S.series.key), ev = m0 && Schedule.eventOf(m0);
      const big = !!ev && (ev.kind === 'playoffs' || ev.kind === 'intl'), sc = Season.seriesScore(S.series), done = S.series.games.filter((x: DraftState) => x.result).length;
      const decider = (S.series.bo || 1) === 5 && done === 4 && Object.values(sc).every((v: any) => v === 2);
      g.pl.forEach((p: MatchPlayer) => {
        const ids = Traits.cfg ? Traits.of(p.p.id).map((t: any) => t.id) : []; p.fx = {}; ids.forEach((id: string) => Object.assign(p.fx, Traits.byId[id].fx)); p.traits = ids;   // 판타지 카드는 카드 특성 (js/traits.js build)
        let add = (p.fx.ovr || 0) + (big ? p.fx.bigOvr || 0 : 0) + (decider ? p.fx.decider || 0 : 0);
        if (p.fx.mainOvr) { const top3 = Mastery.pool(p.p.id).slice().sort((a: any, b: any) => b.g - a.g).slice(0, 3).map((e: any) => e.c); if (top3.includes(p.c)) add += p.fx.mainOvr; }
        if (p.fx.carryTeam) { const mates = g.pl.filter((q: MatchPlayer) => q.side === p.side && q !== p), avg = mates.reduce((a: number, q: MatchPlayer) => a + Cond.of(q.p.id), 0) / (mates.length || 1); if (avg < 0) add += p.fx.carryTeam; }
        p.ovr += add;
      });
      // 상대를 위축시키는 특성 (원딜의 신 · LCK 킬러)
      g.pl.forEach((p: MatchPlayer) => {
        const o = g.pl.find((q: MatchPlayer) => q.side !== p.side && q.role === p.role);
        if (!o) return;
        if (p.fx.enemyBotOvr && p.role === 'BOT') o.ovr += p.fx.enemyBotOvr;
        if (p.fx.lckTop && p.role === 'TOP' && g.side[o.side]!.t.league === 'LCK') o.ovr += p.fx.lckTop;
      });
      // 팀 사기 (마에스트로 · 리더십): 팀에서 가장 큰 것 하나
      ['B', 'R'].forEach((k) => { const v = Math.max(0, ...g.pl.filter((p: MatchPlayer) => p.side === k).map((p: MatchPlayer) => p.fx.teamPow || 0)); g.side[k]!.team = (g.side[k]!.team || 0) + v; });
    },
    // 오브젝트가 생기면 팀마다 준비되는 시각이 다르다 (시야 정리 · 라인 정리 · 귀환 타이밍). 생성 직후 바로 싸우지 않는다
    objGo(g: Game, ob: any) {
      if (!ob.at) return;
      const first = this.V35 && ob === (g.obj || {}).drag && ob.at <= 300;   // v3.5 첫 드래곤: 라인 주도권이 날 때까지 서두르지 않는다 (예전 중앙값 6:00 · LCK 7:25)
      const d = () => first ? Math.round(20 + g.r() * 330) : Math.round(10 + g.r() * g.r() * 170);
      ob.go = { B: ob.at + d(), R: ob.at + d() };
    },
    // 밴픽 해설: 밴이 누구를 노렸나 · 시그니처 · 스왑 픽 · 메타 픽. 엔진이 아는 사실로만
    draftTalk(g: Game, S: DraftState) {
      const P = (k: string) => g.pl.filter((p: MatchPlayer) => p.side === k), cnm = (c: string) => (Champions.byId[c] || {}).name || c;
      this.line(g, 'draftOpen');
      // 밴: 상대 한 선수의 주력 챔피언을 두 장 이상 뺐나
      for (const k of ['B', 'R']) {
        const o = this.other(k), bans = (S.bans && S.bans[k]) || [];
        const hit = P(o).map((p: MatchPlayer) => { const top = Mastery.pool(p.p.id).slice().sort((a: any, b: any) => b.m - a.m).slice(0, 4).map((e: any) => e.c); return { p, n: bans.filter((c: string) => top.includes(c)), }; }).sort((a, b) => b.n.length - a.n.length)[0];
        if (hit && hit.n.length >= 2) { this.line(g, 'draftBan', { t: g.side[k]!.t.short, c: hit.n.map(cnm).join(', '), p: hit.p.name }); break; }
      }
      // 스왑 픽: 그 포지션에서 거의 안 쓰는 챔피언
      // (정글 나피리처럼 프로에서 흔한 유연한 픽은 빼고, 원딜 자리에 원딜이 아닌 챔피언처럼 누가 봐도 이상한 픽만)
      const swap = g.pl.find((p: MatchPlayer) => { const ch = Champions.byId[p.c]; return ch && ch.positions && !ch.positions.includes(p.role) && ((p.role === 'BOT' && p.kind !== 'adc') || (p.role === 'SUP' && this.isCarry(p) && p.kind !== 'ench')); });
      if (swap) this.line(g, 'draftSwap', { c: this.cn(swap), role: G.ROLE_KO[swap.role] });
      // 시그니처: 그 선수 손에 맞는 챔피언
      const sig = g.pl.filter((p: MatchPlayer) => p.sig).sort((a, b) => b.m - a.m)[0];
      if (sig) this.line(g, 'draftSig', { p: sig.name, c: this.cn(sig) });
      // 메타 픽
      const hot = g.pl.slice().sort((a, b) => b.meta - a.meta)[0];
      if (hot && hot.meta >= .7 && hot !== sig) this.line(g, 'draftMeta', { c: this.cn(hot), t: g.side[hot.side]!.t.short });
    },
    compTalk(g: Game) {
      const b = g.side.B!.comp, r = g.side.R!.comp, B = g.side.B!.t.short, R = g.side.R!.t.short;
      if (Math.abs(b.early - r.early) > .12) return this.lt(g, 'compEarly', { t: b.early > r.early ? B : R });
      if (Math.abs(b.late - r.late) > .12) return this.lt(g, 'compLate', { t: b.late > r.late ? B : R });
      return this.lt(g, 'compEven');
    },
    STAT_K: 15,   // 스탯 피해(체력 비율/초) → 엔진 피해 배율. 예전 유형 배율(deal·take·초반 보정)의 평균과 맞춘 값
    GANKP35: .65, GANKB35: .3,   // v3.5: 캠프를 돌고 갱을 갈 확률 (예전 .35) · 바텀을 더 노리는 만큼
    LANE_SKILL: 0,   // 라인전: 맞상대보다 OVR이 1 높을 때마다 10초 골드 (실험: .4는 강팀 승률에 뚜렷한 효과가 없어 보류)
    OVR_X: 0, CURVE_W: 20,   // 전투력: OVR 차이 추가 가중(평균은 그대로, 80 기준 차이만 키운다) · 챔피언 시기 곡선 폭
    ppow(p: MatchPlayer, m: number = 15) {
      const ph = m < 22 ? p.curve[0] : m < 30 ? p.curve[1] : p.curve[2], items = p.inv.filter((i: any) => i.gold >= 2000).length;
      return p.ovr * .6 + (p.ovr - 80) * this.OVR_X + p.m * .4 + (p.sig ? 2 : 0) + p.meta * 3 + (p.patch || 0) + p.lvl * .2 + items * .6 + (ph - .5) * this.CURVE_W + Math.min(2.5, p.k * .15) - Math.min(2, p.d * .1) - (1 - p.hp) * 3;
    },
    // 드래곤: 한 마리마다 작은 보너스(종류별), 네 마리째 영혼은 종류에 따라 (화염 · 마공 피해, 대지 보호막 · 버티기, 바다 회복 — 회복은 decide, 바람 이동 속도 — refresh, 화공 버티기)
    //   예전에는 드래곤 하나하나엔 효과가 없고 영혼도 종류와 상관없이 같은 +4였다
    DRAG_FX: { 화염: [1, 5], 대지: [.8, 4], 바다: [.6, 3], 바람: [.6, 3], 마법공학: [.9, 4.5], 화학공학: [.8, 4] },
    dragPow(s: any) { const fx = (d: string[]) => this.DRAG_FX[d[0]!] || [.8, 4]; let v = s.drag.slice(0, 4).reduce((a: number, d: string[]) => a + fx(d)[0], 0); if (s.drag.length >= 4) v += fx(s.drag[3])[1]; return v; },
    soul(g: Game, k: string, name: string) { const s = g.side[k]; return s!.drag.length >= 4 && s!.drag[3][0] === name; },
  });
};
