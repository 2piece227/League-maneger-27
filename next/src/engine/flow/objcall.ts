// @ts-nocheck — 4단계 1차 옮김: 옛 js/objcall.js(오브젝트 콜)를 그대로 옮겼다. 옛 파일은 Sim 함수 다섯 개를 감싸 덮었는데,
//   여기서는 감싼 기본 판(objForBase · objectivesBase · objAwardBase · objBiteBase · decideRecallsBase, flow/core.ts)을 이름으로 부른다
// 오브젝트 콜 (0.3.1): 팀 단위로 '간다'를 정하고, 정한 뒤에는 끝까지 친다
//  예전 문제 (베타 피드백 · 엔진 계측 18경기):
//   · 바론을 치기 시작한 141번 중 23번만 먹었다 (드래곤 139→79, 전령 61→14). 나머지는 치다가 그냥 떠났다
//     원인 1) 오브젝트가 앞라인 체력을 20%까지 깎는데, 체력 45% 아래면 '오브젝트를 기다리지 않고 귀환', 25% 아래면 무조건 귀환 → 치던 도중 줄줄이 귀환
//     원인 2) 갈지 말지를 선수마다 매초 다시 따져(골드 차 · 죽은 인원 · 전력 비) 조건이 한 번만 흔들려도 발을 돌렸다
//   · 왜 치러 가는지 해설이 없었다
//  이제: 팀이 이유(인원 우위 · 상대 정글 위치 · 골드 · 영혼 · 라인 주도권 · 시간)를 갖고 콜을 하고, 콜한 뒤에는
//   상대가 실제로 더 많이 붙거나 한타에서 밀릴 때만 포기한다 (포기도 해설). 치는 동안은 체력이 깎여도 귀환하지 않는다
import { DMath } from '../../core/dmath';

const OBJS = ['drag', 'grubs', 'herald', 'baron'];
const cm = (ob, k) => ob.cm && ob.cm[k];
const deadN = (g, k) => g.pl.filter(q => q.side === k && q.dead).length;

export const objcallPart = (env) => {
  const { Sim, Sim2, Sim3, Rift, Lines } = env, S = Sim;
  const E = g => (g.v3 && typeof Sim3 !== 'undefined' ? Sim3 : Sim2);
  const spot = (g, p, o) => { const pit = Rift.pos(S.PIT[o]); return [pit[0] + p.off[0], pit[1] + p.off[1]]; };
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
    ocAbort: { who: 'anal', all: ['{t}, 상대가 합류하자 {o:을} 포기하고 빠집니다. 무리하지 않는 판단으로 보입니다.', '{o:은} 여기까지. {t:이} 숫자에서 밀리니까 바로 빠지네요.'], cloud: ['{t} 빠져요! 상대 다 왔어요, {o:은} 포기!', '빠져, 빠져! {o} 욕심내면 안 돼!'] },
    ocAbortLost: { who: 'anal', all: ['앞에서 싸움을 졌어요. {t:은} {o:을} 치던 걸 멈추고 물러날 수밖에 없어 보입니다.'] },
  });
  return {

    // 콜할 때 붙일 이유: 실제로 맞는 것 중 가장 강한 것 하나
    ocWhy(g, k, o) {
      const o2 = this.other(k), m = this.min(g), my = g.side[k], op = g.side[o2], dO = deadN(g, o2) - deadN(g, k), lead = this.lead(g, k);
      if (dO >= 2) return ['ocDead', { n: dO }];
      const jg = g.pl.find(p => p.side === o2 && p.role === 'JGL');
      if (jg && jg.dead) return ['ocJglDead', {}];
      if (o === 'drag' && !this.elder(g) && my.drag.length === 3) return ['ocSoul', { n: 3 }];
      if (o === 'drag' && !this.elder(g) && op.drag.length >= 2) return ['ocDeny', { n: op.drag.length }];
      const pit = Rift.pos(this.PIT[o]);
      if (jg && !jg.recall && this.dist(jg.pos, pit) > 70 && (typeof Sim2 === 'undefined' || !Sim2.known || Sim2.known(g, k, jg))) return ['ocJgl', { p: jg.name }];
      if (lead >= 2500) return ['ocLead', { gk: Math.round(lead / 1000) }];
      if (dO >= 1) return ['ocDead', { n: dO }];
      if (this.objPri(g, k, o) > 0) return ['ocPlan', {}];
      if (o === 'baron' && m >= 30) return ['ocLate', {}];
      return ['ocPrio', {}];
    },

    // 선수 이동: 팀이 콜한 오브젝트면 다른 조건 없이 둥지로 (포기 직후 30초는 다시 가지 않는다)
    objFor(g, p, m) {
      for (const o of OBJS) {
        const ob = g.obj[o]; if (!ob || !cm(ob, p.side) || !this.objUp(g, o)) continue;
        const roles = o === 'baron' || m >= 20 ? null : this.OBJ_ROLES[o];
        if (roles && !roles.includes(p.role) && this.dist(p.pos, Rift.pos(this.PIT[o])) > 30) continue;
        return spot(g, p, o);
      }
      const r = this.objForBase(g, p, m);
      if (!r) return r;
      // 포기 직후에는 같은 오브젝트로 바로 돌아가지 않는다
      for (const o of OBJS) { const ob = g.obj[o]; if (ob && ob.quit && ob.quit[p.side] > g.t) { const pit = Rift.pos(this.PIT[o]); if (this.dist(r, pit) < 20) return null; } }
      return r;
    },

    // 진행: 처음 치기 시작한 팀이 콜 → 해설 · 콜한 팀은 상대가 더 많이 붙거나 싸움에서 밀리면 포기
    objectives(g, m) {
      const before = {};
      OBJS.forEach(o => { const ob = g.obj[o]; if (ob) before[o] = { B: (ob.prog || {}).B || 0, R: (ob.prog || {}).R || 0 }; });
      this.objectivesBase(g, m);
      if (g.over) return;
      for (const o of OBJS) {
        const ob = g.obj[o]; if (!ob) continue;
        if (!this.objUp(g, o)) { ob.cm = null; continue; }
        const pit = Rift.pos(this.PIT[o]);
        for (const k of ['B', 'R']) {
          const now = (ob.prog || {})[k] || 0, was = (before[o] || {})[k] || 0;
          if (!cm(ob, k) && was === 0 && now > 0) {
            (ob.cm ||= {})[k] = { t: g.t };
            const [key, v] = this.ocWhy(g, k, o);
            if (!(o === 'grubs' && (ob.left ?? 3) < 3)) this.line(g, key, Object.assign({ t: g.side[k].t.short, o: this.OBJ[o] }, v));
            continue;
          }
          const c = cm(ob, k); if (!c) continue;
          // 포기 판단: 둥지 근처 상대가 우리보다 2명 이상 많거나, 둥지 앞 싸움에서 크게 밀리거나, 우리가 다 떠났을 때
          const us = this.near(g, k, pit, 22), them = this.near(g, this.other(k), pit, 26);
          const lost = g.fights.some(f => this.dist(f.at, pit) < 22) && us.length && them.length && typeof Sim2 !== 'undefined' && Sim2.pWin && Sim2.pWin(g, us, them) < .3;
          const out = them.length - us.length >= 2 && now < this.objNeed(g, o) * .75;
          const gone = !us.length && g.t - c.t > 25;
          if (lost || out || gone) {
            ob.cm[k] = null; (ob.quit ||= {})[k] = g.t + 30;
            if (!gone) this.line(g, lost ? 'ocAbortLost' : 'ocAbort', { t: g.side[k].t.short, o: this.OBJ[o] });
            us.forEach(p => this.retreat && this.retreat(g, p, 18));
          }
        }
      }
    },
    // 오브젝트를 먹으면 콜도 끝 (engine2.js가 g.v2면 Sim2 · Sim3로 넘기던 것까지 합침)
    objAward(g, o, wk, ...a) { const r = E(g).objAward(g, o, wk, a[0], (...x) => this.objAwardBase(...x)); const ob = g.obj[o]; if (ob) ob.cm = null; return r; },

    // 오브젝트에 맞아도 30% 아래로는 안 깎는다 (예전 20% → 25% 미만이면 무조건 귀환이라 치던 도중 빠졌다)
    objBite(g, o, ps) { const keep = ps.map(p => p.hp); this.objBiteBase(g, o, ps); ps.forEach((p, i) => { if (p.hp < .3) p.hp = Math.min(keep[i], .3); }); },

    // 귀환: 콜한 오브젝트를 치는 중이면 체력이 적어도(15% 이상) 귀환하지 않는다
    decideRecalls(g, m) {
      const hold = [];
      g.pl.forEach(p => {
        if (p.dead || p.recall || p.hp < .15) return;
        const on = OBJS.some(o => { const ob = g.obj[o]; return ob && cm(ob, p.side) && this.objUp(g, o) && this.dist(p.pos, Rift.pos(this.PIT[o])) < 24; });
        if (on) hold.push(p);
      });
      const keep = hold.map(p => [p, p.hp]); keep.forEach(([p]) => { p.hp = Math.max(p.hp, .5); });
      try { this.decideRecallsBase(g, m); } finally { keep.forEach(([p, h]) => { p.hp = h; }); }
    },
  };
};
