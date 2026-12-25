// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — 4단계: 옛 js/objcall.js(오브젝트 콜). 옛 파일은 Sim 함수 다섯 개(objFor · objectives · objAward · objBite · decideRecalls)를 감싸 덮었다
//   4단계 정리: 감싸던 기본 판(core.ts의 …Base)을 각 함수 안에 합쳤다 — 이제 이 다섯 함수는 여기 한 곳에만 있다
// 오브젝트 콜 (0.3.1): 팀 단위로 '간다'를 정하고, 정한 뒤에는 끝까지 친다
//  예전 문제 (베타 피드백 · 엔진 계측 18경기):
//   · 바론을 치기 시작한 141번 중 23번만 먹었다 (드래곤 139→79, 전령 61→14). 나머지는 치다가 그냥 떠났다
//     원인 1) 오브젝트가 앞라인 체력을 20%까지 깎는데, 체력 45% 아래면 '오브젝트를 기다리지 않고 귀환', 25% 아래면 무조건 귀환 → 치던 도중 줄줄이 귀환
//     원인 2) 갈지 말지를 선수마다 매초 다시 따져(골드 차 · 죽은 인원 · 전력 비) 조건이 한 번만 흔들려도 발을 돌렸다
//   · 왜 치러 가는지 해설이 없었다
//  이제: 팀이 이유(인원 우위 · 상대 정글 위치 · 골드 · 영혼 · 라인 주도권 · 시간)를 갖고 콜을 하고, 콜한 뒤에는
//   상대가 실제로 더 많이 붙거나 한타에서 밀릴 때만 포기한다 (포기도 해설). 치는 동안은 체력이 깎여도 귀환하지 않는다
import { DMath } from '../../core/dmath';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

const OBJS = ['drag', 'grubs', 'herald', 'baron'];
type ObjCall = { t: number; go: number };   // 드래곤 · 바론 팀 콜: 모이기 시작한 시각 · 들어간 시각 (0 = 아직)
const cm = (ob: any, k: string) => ob.cm && ob.cm[k];
const deadN = (g: Game, k: string) => g.pl.filter((q: MatchPlayer) => q.side === k && q.dead).length;

export const objcallPart = (env: Dict) => {
  const { Sim, Sim2, Sim3, Rift, Lines, CStats } = env, S = Sim;
  const spot = (g: Game, p: MatchPlayer, o: string) => { const pit = Rift.pos(S.PIT[o]); return [pit[0] + p.off[0], pit[1] + p.off[1]]; };
  Object.assign(Lines.L, {
    ocDead: { who: 'anal', all: ['{t}, 상대 {n}명이 없는 틈을 놓치지 않네요. 바로 {o:으로} 가는 것 같습니다.', '인원 차이가 납니다. {t:이} {o:을} 치러 들어가요.'], cloud: ['{n}명 없어요! {t}, {o} 바로 가요, 바로 가요!'] },
    ocJgl: { who: 'anal', all: ['상대 정글 {p:이} 반대편에서 보였어요. {t}, 지금 {o:을} 치는 게 맞아 보입니다.', '{p:이} 멀리 있는 걸 확인했거든요. {t:이} {o:으로} 향합니다.'], cloud: ['{p} 반대쪽에 찍혔어요! {t}, {o} 쳐요, 쳐요!'] },
    ocJglDead: { who: 'anal', all: ['상대 정글이 없으니 강타 싸움도 없어요. {t}, 편하게 {o:을} 칠 수 있을 것 같고요.'], cloud: ['정글이 없으면 스틸 걱정도 없죠! {t}, {o} 공짜예요!'] },
    ocLead: { who: 'anal', all: ['{t:이} {gk}K 앞선 힘으로 {o:을} 압박합니다. 상대가 막으러 오면 그대로 한타가 될 것 같고요.', '골드가 {gk}K 앞서 있어요. {t} 입장에서는 {o:을} 내놓으라고 시위하는 거죠.'], cloud: ['{gk}K 앞서 있는데 못 칠 이유가 없죠! {t}, {o}!'] },
    ocSoul: { who: 'anal', all: ['{t:은} 드래곤 {n}스택이에요. 결국 이건 무조건 챙겨야 하는 드래곤으로 보입니다.'], cloud: ['{n}스택! {t}, 이 용은 절대 못 줘요!'] },
    ocDeny: { who: 'anal', all: ['상대가 드래곤 {n}스택이라 {t:은} 이걸 내줄 수 없어요. 먼저 자리를 잡는 것 같습니다.'] },
    ocPrio: { who: 'anal', all: ['{t}, 라인을 먼저 밀어 두고 {o:으로} 모입니다. 주도권이 있으니까 먼저 칠 수 있는 것 같고요.', '라인 주도권이 {t} 쪽이에요. {o:을} 먼저 시작합니다.'] },
    ocPlan: { who: 'anal', all: ['{t:은} 처음부터 {o:을} 중요하게 보는 팀이에요. 준비해 둔 대로 가는 것 같습니다.'] },
    ocLate: { who: 'anal', all: ['이 시간대 바론은 누가 먼저 치느냐 싸움이에요. {t:이} 시작합니다.', '{t}, 상대 시야가 비었어요. 바론 치는 것 같습니다.'] },
    swapGo: { who: 'anal', all: ['{t}, 바텀 듀오가 탑으로 올라갑니다. 유충을 노린 라인 스왑이에요.', '{t:이} 탑과 바텀을 바꿨습니다. 유충과 탑 방패를 챙기고, 바텀 쪽은 조금 내주겠다는 거죠.'], cloud: ['스왑이에요, 스왑! {t} 바텀 듀오, 탑으로 갑니다! 유충 먹겠다는 거예요!'] },
    swapBack: { who: 'anal', all: ['{t}도 바로 따라 바꿉니다. 탑에서 바텀 듀오끼리 다시 만나겠네요.', '상대 스왑을 보고 {t}도 바텀 듀오를 탑으로 올립니다.'] },
    ocAbort: { who: 'anal', all: ['{t}, 상대가 합류하자 {o:을} 포기하고 빠집니다. 무리하지 않는 판단으로 보입니다.', '{o:은} 여기까지. {t:이} 숫자에서 밀리니까 바로 빠지네요.'], cloud: ['{t} 빠져요! 상대 다 왔어요, {o:은} 포기!', '빠져, 빠져! {o} 욕심내면 안 돼!'] },
    ocAbortLost: { who: 'anal', all: ['앞에서 붙은 싸움이 불리해요. {t:은} {o:을} 치던 걸 멈추고 물러날 수밖에 없어 보입니다.'] },
  });
  return part({

    // 콜할 때 붙일 이유: 실제로 맞는 것 중 가장 강한 것 하나
    ocWhy(g: Game, k: string, o: string) {
      const o2 = this.other(k), m = this.min(g), my = g.side[k], op = g.side[o2], dO = deadN(g, o2) - deadN(g, k), lead = this.lead(g, k);
      if (dO >= 2) return ['ocDead', { n: dO }];
      const jg = g.pl.find((p: MatchPlayer) => p.side === o2 && p.role === 'JGL');
      if (jg && jg.dead) return ['ocJglDead', {}];
      if (o === 'drag' && !this.elder(g) && my!.drag.length === 3) return ['ocSoul', { n: 3 }];
      if (o === 'drag' && !this.elder(g) && op!.drag.length >= 2) return ['ocDeny', { n: op!.drag.length }];
      const pit = Rift.pos(this.PIT[o]);
      if (jg && !jg.recall && this.dist(jg.pos, pit) > 70 && (typeof Sim2 === 'undefined' || !Sim2.known || Sim2.known(g, k, jg))) return ['ocJgl', { p: jg.name }];
      if (lead >= 2500) return ['ocLead', { gk: Math.round(lead / 1000) }];
      if (dO >= 1) return ['ocDead', { n: dO }];
      if (this.objPri(g, k, o) > 0) return ['ocPlan', {}];
      if (o === 'baron' && m >= 30) return ['ocLate', {}];
      return ['ocPrio', {}];
    },

    // v3.5 드래곤 · 바론 팀 콜 (14분부터): 우리 쪽 강가에 모인 다음 같이 들어가거나, 다 같이 내준다
    //   예전에는 한 명씩 둥지로 걸어가 먼저 만난 둘이 싸우고 흩어졌다 (중반 드래곤 앞 싸움이 보통 2대4 · 9초, 3킬 이상 나온 바론 18% — LCK 57%). 상대가 바론을 쳐도 막으러 가는 규칙이 없었다
    //   from: 몇 분부터 · lead: 나오기 몇 초 전부터 모이나 · stage: 입구에서 우리 쪽으로 떨어진 거리 · need: 이만큼 모이면 들어간다 · wait: 그만큼 안 모여도 min명이면 들어가는 시간 · lose: 이보다 질 것 같으면 내준다 · soul: 상대가 영혼을 앞뒀을 때의 lose · quit: 내준 뒤 다시 안 보는 시간
    OBJ35: { from: 14, lead: 40, stage: 13, need: 4, wait: 20, min: 3, lose: { drag: .33, baron: .1 }, soul: 0, hp: .35, quit: 15 },
    objTeam(g: Game, k: string, o: string): ObjCall | null { const ob = g.obj[o]; return (this.V35 && ob && ob.gp && ob.gp[k]) || null; },
    objMember(g: Game, p: MatchPlayer) { return !p.dead && !p.recall && !p.tpCh && p.hp >= this.OBJ35.hp && !(p.role === 'TOP' && p.tac === 'split') && !Sim2.baseJob(g, p); },
    // 모이는 자리: 둥지 입구에서 우리 본진으로 걸어가는 길을 따라 stage만큼. 직선으로 재면 블루의 드래곤 자리가 벽 뒤 정글이라 둥지까지 34칸(레드 19칸)을 돌아가야 했다
    objStage(k: string, o: string): number[] {
      const C = (this._stage ||= {}) as Record<string, number[]>; if (C[o + k]) return C[o + k]!;
      let q = Rift.MOUTH[this.PIT[o]] as number[], left = this.OBJ35.stage;
      for (const w of Rift.path(q, this.fountain(k))) { const d = this.dist(q, w); if (d >= left) { q = [q[0]! + (w[0] - q[0]!) / d * left, q[1]! + (w[1] - q[1]!) / d * left]; break; } left -= d; q = w; }
      return (C[o + k] = q);
    },
    objSpot35(g: Game, p: MatchPlayer, o: string, c: ObjCall) {
      if (c.go) return spot(g, p, o);
      const q = this.objStage(p.side, o);
      return Rift.snap(this.clampP([q[0] + p.off[0], q[1] + p.off[1]]), 1);
    },
    objCallSpot(g: Game, p: MatchPlayer) { for (const o of ['baron', 'drag']) { const c = this.objTeam(g, p.side, o); if (c && this.objMember(g, p)) return this.objSpot35(g, p, o, c); } return null; },
    objWant(g: Game, k: string, o: string) {
      const e = this.other(k), ob = g.obj[o], us = this.alive(g, k).filter((p: MatchPlayer) => this.objMember(g, p)), them = this.alive(g, e).filter((p: MatchPlayer) => !p.recall && !p.tpCh);
      if (us.length < this.OBJ35.min || this.threat(g, k) || this.finish(g, k) || Sim2.closing(g, k)) return false;
      if (((ob.quit || {})[k] || 0) > g.t) return false;
      if (us.length < them.length - 1 || Sim2.pWin(g, us, them) < (o === 'drag' && g.side[e]!.drag.length === 3 ? this.OBJ35.soul : this.OBJ35.lose[o])) { (ob.quit ||= {})[k] = g.t + this.OBJ35.quit; return false; }   // 질 싸움이면 잠시 내준다
      // 바론은 칠 이유가 있거나(baronCall), 상대가 치고 있는 걸 알 때
      if (o === 'baron' && !this.baronCall(g, k)) {
        const hit = ((ob.prog || {})[e] || 0) > 0 || this.objTeam(g, e, o), seen = this.near(g, e, Rift.pos('BAR'), 20).filter((q: MatchPlayer) => Sim2.known(g, k, q)).length;
        if (!hit || !seen) return false;
      }
      return true;
    },
    objPlan(g: Game, m: number) {
      const C = this.OBJ35; if (!this.V35 || m < C.from) return;
      for (const o of ['drag', 'baron']) {
        const ob = g.obj[o]; if (!ob.at || g.t < ob.at - C.lead) { ob.gp = null; continue; }
        const pit = Rift.pos(this.PIT[o]);
        if (g.fights.some((f) => this.dist(f.at, pit) < 24)) continue;
        for (const k of ['B', 'R']) {
          const G2 = (ob.gp ||= {}), was = G2[k] as ObjCall | null, busy = this.busySet(g);
          const alt = this.objTeam(g, k, o === 'drag' ? 'baron' : 'drag');   // 둘 다 나와 있으면 드래곤부터 — 바론은 이미 들어갔을 때만 먼저 (바론 앞에서 기다리느라 드래곤을 몇 분씩 버려두던 것)
          if ((alt && (o === 'baron' ? !(was && was.go) : alt.go)) || !this.objWant(g, k, o)) { G2[k] = null; continue; }
          const us = this.alive(g, k).filter((p: MatchPlayer) => this.objMember(g, p)), c: ObjCall = was || { t: g.t, go: 0 };
          const st = this.objStage(k, o), here = us.filter((p: MatchPlayer) => this.dist(p.pos, st) < 11 || this.dist(p.pos, pit) < 16).length;
          const late = ((ob.prog || {})[this.other(k)] || 0) > this.objNeed(g, o) * .35;
          const go = !c.go && g.t >= ob.at - 4 && (here >= Math.min(C.need, us.length) || (here >= C.min && (late || !this.near(g, this.other(k), pit, 26).some((q: MatchPlayer) => Sim2.known(g, k, q)) || g.t - Math.max(c.t, ob.at - 4) > C.wait)));
          if (go) c.go = g.t;
          G2[k] = c; if (was && !go) continue;
          const s = g.side[k]!; if (s.push && s.push.until > g.t && !(s.baronUntil > g.t)) s.push = null;
          us.forEach((p: MatchPlayer) => { if (busy.has(p) || (s.wasg || {})[p.p.id] || (s.asg || {})[p.p.id]) return; p.shy = null; p.goal = this.objSpot35(g, p, o, c); p.gl = null; });
        }
      }
    },

    // 그 오브젝트에 모이는 선수인가. v3.5에서는 포지션이 아니라 지금 맡은 라인으로 (드래곤은 미드 · 바텀, 유충 · 전령은 탑 · 미드 라인에 있는 선수)
    objRole(g: Game, p: MatchPlayer, o: string) {
      if (!this.V35 || p.role === 'JGL' || o === 'baron') return this.OBJ_ROLES[o].includes(p.role);
      const l = this.laneNow(g, p);
      if (p.role === 'BOT' && l === 'top') return false;   // 유충 스왑: 원딜은 탑 포탑에 남아 방패를 뜯는다 (LCK 스왑 팀 원딜의 유충 관여 15%)
      if (p.role === 'TOP' && o === 'herald') return false;   // 탑은 전령을 미리 기다리지 않는다. 팀이 치기 시작했을 때 가까우면 간다 (LCK 탑 관여 21%)
      return l === 'mid' ? p.role !== 'SUP' || o !== 'grubs' : l === (o === 'drag' ? 'bot' : 'top') || (p.role === 'SUP' && o === 'herald');
    },

    // 선수 이동: 팀이 콜한 오브젝트면 다른 조건 없이 둥지로 (포기 직후 30초는 다시 가지 않는다)
    objFor(g: Game, p: MatchPlayer, m: number) {
      const T = this.V35 && m >= this.OBJ35.from, tc = this.objCallSpot(g, p); if (tc) return tc;
      for (const o of OBJS) {
        if (T && (o === 'drag' || o === 'baron')) continue;
        const ob = g.obj[o]; if (!ob || !cm(ob, p.side) || !this.objUp(g, o)) continue;
        if (o !== 'baron' && m < 20 && !this.objRole(g, p, o) && this.dist(p.pos, Rift.pos(this.PIT[o])) > 30) continue;
        return spot(g, p, o);
      }
      const r = ((g: Game, p: MatchPlayer, m: number) => {
      for (const o of T ? ['grubs', 'herald'] : ['drag', 'grubs', 'herald', 'baron']) {
        const ob = g.obj[o]; if (!ob.at || (ob.until && g.t >= ob.until)) continue;
        const pri = this.objPri(g, p.side, o), vis = ({ deep: 20, norm: 0, home: -20 } as Dict)[g.side[p.side]!.ins.vision];
        const go = (ob.go && ob.go[p.side]) || ob.at, early = ((p.role === 'JGL' && p.tac === 'obj') || (p.role === 'MID' && p.tac === 'join') ? 40 : 0) + pri * 30 + vis;   // 우선 오브젝트·깊은 시야는 먼저 자리 잡는다
        const win = m < 14 ? (['TOP', 'MID', 'BOT'].includes(p.role) ? this.OBJ_EARLY_LANER : this.OBJ_EARLY) : this.OBJ_SETUP + early;   // 14분 전에는 라인을 오래 비우지 않는다 (예전에는 교전 중시면 첫 용 2분 30초 전부터 다 모여 라인을 버렸다 — 베타 피드백)
        if (o === 'baron' ? !this.baronCall(g, p.side) || g.t < go - 30 - early : go - g.t > win) continue;
        if (m >= 20 && o === 'drag' ? p.role === 'TOP' && p.tac === 'split' : !this.objRole(g, p, o)) continue;
        if (ob.cede && ob.cede[p.side] > g.t) continue;   // 방금 밀려서 내준 오브젝트
        // 많이 밀리거나 2명 이상 죽었으면 내준다
        const k = p.side, deadK = g.pl.filter((q: MatchPlayer) => q.side === k && q.dead).length, deadO = g.pl.filter((q: MatchPlayer) => q.side !== k && q.dead).length;
        if (o !== 'baron' && (deadK - deadO >= 2 || (1 / (1 + DMath.exp(-(this.tpow(g, k) - this.tpow(g, this.other(k))) / 13)) < (pri > 0 ? .17 : pri < 0 ? .36 : .24)))) continue;   // 우선 오브젝트는 끝까지, 나머지는 쉽게 내준다
        const pit = Rift.pos(this.PIT[o]), spot = [pit[0] + p.off[0], pit[1] + p.off[1]];
        const door = Rift.MOUTH[this.PIT[o]] || pit;
        return g.t >= go ? spot : this.objWait(o, p.side, p.off);             // 준비가 끝나기 전에는 둥지 입구 앞 강가에서 대기 (둥지 뒤 정글 벽 너머가 아니라)
      }
      return null;
    })(g, p, m);
      if (!r) return r;
      // 포기 직후에는 같은 오브젝트로 바로 돌아가지 않는다
      for (const o of OBJS) { const ob = g.obj[o]; if (ob && ob.quit && ob.quit[p.side] > g.t) { const pit = Rift.pos(this.PIT[o]); if (this.dist(r, pit) < 20) return null; } }
      return r;
    },

    // 진행: 처음 치기 시작한 팀이 콜 → 해설 · 콜한 팀은 상대가 더 많이 붙거나 싸움에서 밀리면 포기
    objectives(g: Game, m: number) {
      this.objPlan(g, m);
      const before = {};
      OBJS.forEach((o) => { const ob = g.obj[o]; if (ob) (before as Dict)[o] = { B: (ob.prog || {}).B || 0, R: (ob.prog || {}).R || 0 }; });
      ((g: Game, m: number) => {
      for (const o of ['drag', 'grubs', 'herald', 'baron']) {
        if (!this.objUp(g, o) || g.over) continue;
        const ob = g.obj[o], pit = Rift.pos(this.PIT[o]), T = this.V35 && m >= this.OBJ35.from && (o === 'drag' || o === 'baron'), ready = (k: string) => T || g.t >= ((ob.go && ob.go[k]) || ob.at);
        // 리셋: 치던 팀이 둥지 근처를 모두 떠나 8초가 지나면 체력이 다시 다 찬다 (실제 게임의 어그로 풀림)
        for (const k of ['B', 'R']) { const hp = ob.prog[k] || 0; if (this.near(g, k, pit, 16).length) (ob.hitT ||= {})[k] = g.t; if (hp > 0 && g.t - ((ob.hitT || {})[k] ?? g.t) > 8) { ob.prog[k] = 0; if (hp >= this.objNeed(g, o) * .4 && g.r() < .5) this.line(g, 'objReset', { o: this.OBJ[o], t: g.side[k]!.t.short }); } }
        const door = Rift.MOUTH[this.PIT[o]] || pit, inPit = (k: string) => this.near(g, k, pit, 16).filter((p: MatchPlayer) => this.reach(p.pos, door, 7));   // 둥지 안이나 입구 앞까지 온 선수만 (벽 건너편은 아직 안 온 것)
        const nb = ready('B') ? inPit('B') : [], nr = ready('R') ? inPit('R') : [];
        const hitters = (ps: MatchPlayer[]) => ps.filter((p: MatchPlayer) => Rift.los(p.pos, pit) ? this.dist(p.pos, pit) <= 12 : Rift.wdist(p.pos, pit) <= 12);   // 실제로 몬스터를 치는 선수: 둥지 안 · 벽에 가리지 않은 곳
        let wk = null;
        if (g.fights.some((f) => this.dist(f.at, pit) < 22)) continue;          // 둥지 앞에서 싸우는 중에는 못 친다
        if (nb.length && nr.length && (!ob.fought || (T && g.t - ob.foughtT > 20 && nb.length >= 2 && nr.length >= 2))) {
          ob.fought = true; ob.foughtT = g.t;                            // 오브젝트 한타는 생성마다 한 번 (v3.5 팀 콜: 다시 모여 오면 또 붙는다)
          this.fightAt(g, Rift.MOUTH[this.PIT[o]] || pit, 20, { where: `${this.OBJ[o]} 앞` });
          continue;
        } else if (nb.length && nr.length) {
          const db = this.tpow(g, 'B', nb) + nb.length * 6 - this.tpow(g, 'R', nr) - nr.length * 6, k = db > 0 || (db === 0 && g.r() < .5) ? 'B' : 'R';
          this.near(g, this.other(k), pit, 20).forEach((p: MatchPlayer) => this.retreat(g, p, 16)); if (T) { if (ob.gp) ob.gp[this.other(k)] = null; (ob.quit ||= {})[this.other(k)] = g.t + this.OBJ35.quit; } else (ob.cede ||= {})[this.other(k)] = g.t + 45;   // v3: 밀린 팀은 45초 동안 이 오브젝트를 내준다 (다시 걸어 들어왔다 또 빠지는 오락가락 방지)
          ob.prog[k] = (ob.prog[k] || 0) + this.objHit(g, o, hitters(k === 'B' ? nb : nr)); (ob.hitT ||= {})[k] = g.t; if (ob.prog[k] >= this.objNeed(g, o)) wk = k;
        } else for (const [k, ps] of [['B', nb], ['R', nr]]) {
          const hs = hitters(ps); if (!hs.length) continue;
          ob.prog[k] = (ob.prog[k] || 0) + this.objHit(g, o, hs); (ob.hitT ||= {})[k] = g.t;
          if (ob.prog[k] >= this.objNeed(g, o)) { wk = k; if (g.r() < .5 && !(o === 'grubs' && (ob.left ?? 3) > 1)) this.line(g, 'objFree', { w: g.side[k]!.t.short, l: g.side[this.other(k)]!.t.short, o: this.OBJ[o] }); }
        }
        if (!wk) continue;
        this.objAward(g, o, wk);
      }
    })(g, m);
      if (g.over) return;
      for (const o of OBJS) {
        const ob = g.obj[o]; if (!ob) continue;
        if (!this.objUp(g, o)) { ob.cm = null; continue; }
        const pit = Rift.pos(this.PIT[o]);
        for (const k of ['B', 'R']) {
          const now = (ob.prog || {})[k] || 0, was = ((before as Dict)[o] || {})[k] || 0;
          if (!cm(ob, k) && was === 0 && now > 0) {
            (ob.cm ||= {})[k] = { t: g.t };
            const [key, v] = this.ocWhy(g, k, o);
            if (!(o === 'grubs' && (ob.left ?? 3) < 3)) this.line(g, key, Object.assign({ t: g.side[k]!.t.short, o: this.OBJ[o] }, v));
            continue;
          }
          const c = cm(ob, k); if (!c) continue;
          // 포기 판단: 둥지 근처 상대가 우리보다 2명 이상 많거나, 둥지 앞 싸움에서 크게 밀리거나, 우리가 다 떠났을 때
          const us = this.near(g, k, pit, 22), them = this.near(g, this.other(k), pit, 26);
          const lost = g.fights.some((f) => this.dist(f.at, pit) < 22) && us.length && them.length && typeof Sim2 !== 'undefined' && Sim2.pWin && Sim2.pWin(g, us, them) < .3;
          const out = them.length - us.length >= 2 && now < this.objNeed(g, o) * .75;
          const gone = !us.length && g.t - c.t > 25;
          if (lost || out || gone) {
            ob.cm[k] = null; (ob.quit ||= {})[k] = g.t + 30; if (ob.gp) ob.gp[k] = null;
            if (!gone) this.line(g, lost ? 'ocAbortLost' : 'ocAbort', { t: g.side[k]!.t.short, o: this.OBJ[o] });
            us.forEach((p: MatchPlayer) => this.retreat && this.retreat(g, p, 18));
          }
        }
      }
    },
    // 오브젝트를 먹으면 콜도 끝 (engine2.js가 g.v2면 Sim2 · Sim3로 넘기던 것까지 합침)
    objAward(g: Game, o: string, wk: string, ...a: any[]) { const r = Sim3.objAward(g, o, wk, a[0], (g: Game, o: string, wk: string, thief0?: MatchPlayer) => {
      const ob = g.obj[o], pit = Rift.pos(this.PIT[o]);
      // 오브젝트 도둑: 상대가 치는 걸 가로챈다
      const thief = thief0 || this.near(g, this.other(wk), pit, 12).find((p: MatchPlayer) => Rift.los(p.pos, pit) && (p.fx || {}).steal && g.r() < p.fx.steal);   /* thief0: 강타 스틸 (v2) */
      if (thief) { (this.line(g, 'steal', { p: thief.name, o: this.OBJ[o] }), this.line(g, 'stealHype', { p: thief.name })); wk = thief.side; g._stl = thief; }
      const s = g.side[wk];
      ob.prog = {}; ob.hitT = {}; if (o !== 'grubs' || (ob.left ?? 3) <= 1) ob.fought = false;
      if (o === 'drag') {
        if (this.elder(g)) {
          // 영혼이 나온 뒤에는 장로 드래곤: 2분 30초 동안 강력한 버프
          s!.elder = (s!.elder || 0) + 1; s!.elderUntil = g.t + 150;
          this.mark(g, wk, 'drag', 'dragon_elder', '장로 드래곤 처치');
          (this.line(g, 'elder', { t: s!.t.short }), this.crisis(g, 'elderLost', { d: g.side[this.other(wk)]!.t.short }));
          ob.at = g.t + 360; this.objGo(g, ob);
        } else {
          const n = g.side.B!.drag.length + g.side.R!.drag.length, d = g.dragSeq[Math.min(n, 2)]; s!.drag.push(d);
          this.mark(g, wk, 'drag', d[1], `${d[0]} 드래곤 처치`);
          if (s!.drag.length === 3) this.line(g, 'drag3', { t: s!.t.short });
          if (s!.drag.length === 4) { (this.line(g, 'soul', { t: s!.t.short, d: d[0] }), this.line(g, 'soulWhy', { t: s!.t.short })); ob.at = g.t + 360; }
          else ob.at = g.t + (this.V35 ? 300 : 330);   // v3.5: 실제 재생성 5분
          this.objGo(g, ob);
        }
      } else if (o === 'grubs') {
        // 유충 3마리는 한 마리씩: 상대가 오면 나눠 먹기도 한다
        ob.left = (ob.left ?? 3) - 1; s!.grubs++;
        this.mark(g, wk, 'grubs', 'grub', `공허 유충 처치 (${3 - ob.left}/3)`);
        if (ob.left > 0) return wk;
        const o2 = g.side[this.other(wk)];
        if (o2!.grubs) this.line(g, 'grubs', { a: s!.t.short, an: s!.grubs, b: o2!.t.short, bn: o2!.grubs });
        ob.at = null;
      }
      else if (o === 'herald') { s!.herald++; s!.heraldReady = g.t + 150; this.mark(g, wk, 'herald', 'riftherald', '전령 처치'); ob.at = null; s!.push = { lane: g.r() < .5 ? 'top' : 'mid', until: g.t + 60 }; s!.heraldLane = s!.push.lane; this.line(g, 'herald', { t: s!.t.short, lane: this.laneKo(s!.push.lane) }); }
      else {
        s!.baron++; s!.baronUntil = g.t + 180; g.pl.forEach((p: MatchPlayer) => { if (p.side === wk && !p.dead) p.baronUntil = g.t + 180; });   /* 살아 있던 선수만 (죽으면 사라진다) */ this.mark(g, wk, 'baron', 'baron', '바론 처치'); ob.at = g.t + 420; this.objGo(g, ob);
        // 사람을 잃어 가며 먹은 바론이면 '상처뿐인 바론'
        const hurt = g.pl.filter((p: MatchPlayer) => p.side === wk && p.dead).length >= 2;
        (this.line(g, hurt ? 'baronHurt' : 'baron', { t: s!.t.short }), !hurt && g.r() < .5 && this.line(g, 'baronWhy', { l: g.side[this.other(wk)]!.t.short }));
        s!.push = { lane: ['mid', 'bot', 'top'].sort((a, b) => g.side[this.other(wk)]!.towers[a] - g.side[this.other(wk)]!.towers[b])[0], until: g.t + 170 };
      }
      s!.reset = g.t;   // 오브젝트 뒤에는 다 같이 귀환해서 정비
      return wk;
    }); const ob = g.obj[o]; if (ob) ob.cm = null;
      const again = g.objectives && g.objectives.heraldAgain;   // 일찍 잡힌 전령은 한 번 더 (2023년까지)
      if (o === 'herald' && again && !ob.re && g.t < again[0]) { ob.re = 1; ob.at = g.t + again[1]; ob.prog = {}; this.objGo(g, ob); }
      return r; },

    // 오브젝트에 맞아도 30% 아래로는 안 깎는다 (예전 20% → 25% 미만이면 무조건 귀환이라 치던 도중 빠졌다)
    objBite(g: Game, o: string, ps: MatchPlayer[]) { const keep = ps.map((p: MatchPlayer) => p.hp); ((g: Game, o: string, ps: MatchPlayer[]) => {
      const m = this.min(g), base = o === 'baron' || (o === 'drag' && this.elder(g)) ? 260 + 10 * Math.max(0, m - 20) : o === 'drag' ? 110 + 7 * m : o === 'herald' ? 150 + 6 * m : 45 + 3 * m;
      const tk = ps.slice().sort((a: MatchPlayer, b: MatchPlayer) => (+(b.kind === 'tank') - +(a.kind === 'tank')) || (+(b.role === 'JGL') - +(a.role === 'JGL')) || b.hp - a.hp)[0];
      const bite = (p: MatchPlayer, d: number) => { const S = CStats.now(p); if (!S) return; const fr = d * 100 / (100 + S.arm) / S.maxHP; p.hp = Math.max(Math.min(p.hp, .2), p.hp - fr); };
      bite(tk!, base);
      if (o === 'baron') ps.forEach((p: MatchPlayer) => { if (p !== tk) bite(p, base * .25); });
    })(g, o, ps); ps.forEach((p: MatchPlayer, i: number) => { if (p.hp < .3) p.hp = Math.min(keep[i]!, .3); }); },

    // 귀환: 콜한 오브젝트를 치는 중이면 체력이 적어도(15% 이상) 귀환하지 않는다
    decideRecalls(g: Game, m: number) {
      const hold: any = [];
      g.pl.forEach((p: MatchPlayer) => {
        if (p.dead || p.recall || p.hp < .15) return;
        const on = OBJS.some((o) => { const ob = g.obj[o]; return ob && cm(ob, p.side) && this.objUp(g, o) && this.dist(p.pos, Rift.pos(this.PIT[o])) < 24; });
        if (on) hold.push(p);
      });
      const keep: any = hold.map((p: MatchPlayer) => [p, p.hp]); keep.forEach(([p]: any) => { p.hp = Math.max(p.hp, .5); });
      try { ((g: Game, m: number) => {
      g.pl.forEach((p: MatchPlayer) => {
        if (p.dead || p.recall) return;
        const s = g.side[p.side];
        if (this.dist(p.pos, this.fountain(p.side)) < 14) return;
        if (this.near(g, this.other(p.side), p.pos, 14).some((q: MatchPlayer) => !this.V35 || this.dist(q.pos, p.pos) < 5 || Sim2.known(g, p.side, q))) return;            // 적이 근처에 있으면 못 탄다 (v3.5: 안 보이는 적은 모른다)
        if (this.V35 && p.hp >= .25 && (this.finish(g, p.side) || Sim2.closing(g, p.side))) return;   // v3.5: 끝낼 수 있으면 집에 가지 않는다
        if (this.danger(g, p.side, p.pos, 3, true)) return;                        // 상대 포탑 앞에서는 안 탄다 (먼저 빠진다)
        const th = this.threat(g, p.side), bc = Sim2.baseJob(g, p), rush = (th && this.dist(p.pos, th.st.pos) > 45) || (bc && this.dist(p.pos, bc.at) > Sim2.BASE35.far);   // 본진이 위험한데 멀리 있으면 바로 귀환
        const hurt = p.hp < .45 && !g.fights.some((f) => this.dist(f.at, p.pos) < 20);   // 싸움 뒤 체력이 없으면 오브젝트를 기다리지 않고 귀환
        const busy = !rush && !hurt && ((s!.push && s!.push.until > g.t) || this.objFor(g, p, m) || (p.jq[0] && p.jq[0].kind === 'gank') || this.threat(g, this.other(p.side)));
        const money = this.free(p) >= Math.max(m < 14 ? 1250 : 1100, this.nextCost(p)) && g.t - p.lastBack >= (m < 14 ? 180 : 210) && m >= 3.3;
        const reset = g.t - s!.reset < 25 && g.t - p.lastBack > 60;
        const oom = p.mpMax && p.mpCur < p.mpMax * .15 && m >= 3;   // 마나가 바닥나면 귀환
        const weak = this.V35 && hurt && m >= 2 && (p.hp < .35 || g.r() < (m < 14 ? .25 : .6));   // v3.5: 체력이 25~45%여도 돌아간다 (예전에는 25% 아래일 때만 — 피드백)
        if (p.hp < .25 || weak || rush || (oom && !busy) || (!busy && (reset || (money && g.r() < .35)))) {
          const ch = this.baronOn(g, p) ? Math.ceil(this.RECALL_CH / 2) : this.RECALL_CH;   // 바론 버프: 강화 귀환 (절반, 버프 가진 선수만)
          p.recall = g.t + ch; p.jq = []; p.hold = null;
          g.fx.push({ type: 'recall', side: p.side, at: [...p.pos], t: g.t, dur: ch, empowered: ch < this.RECALL_CH });
        }
      });
    })(g, m); } finally { keep.forEach(([p, h]: any) => { p.hp = h; }); }
    },
  });
};
