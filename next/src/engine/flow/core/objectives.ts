// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — core.ts에서 나눈 구역 (4단계 정리). 속성 순서는 core.ts의 corePart이 정한다
import { DMath } from '../../../core/dmath';
import { part } from '../../types';
import type { Game, MatchPlayer, Fight, Dict } from '../../types';

export const objectivesPart = (env: Dict) => {
  const { Sim, Sim2, Sim3, Rift, Vision, JunglePet, Spells, Kits, Skills, Patch, CStats, Draft, Stats, Coach, Style, Player, Cond, Lines, Rivalry, Schedule, Season, Traits, Mastery, Champions } = env;
  return part({
    // 공성 · 웨이브 · 포탑은 js/waves.js (siegeTick · waves · towers)

    // ---------- 오브젝트 ----------
    // 오브젝트 우선순위 (+1 우선 · 0 · -1 양보)
    objPri(g: Game, k: string, o: string) { const x = g.side[k]!.ins.obj; if (x === 'bal') return 0; const top = o === 'grubs' || o === 'herald' || o === 'baron'; return x === 'top' ? (top ? 1 : -1) : (top ? (o === 'baron' ? 0 : -1) : 1); },
    elder(g: Game) { return g.side.B!.drag.length >= 4 || g.side.R!.drag.length >= 4; },
    // 오브젝트가 나오기 전 대기 자리: 둥지 입구에서 강 쪽으로. 둥지가 있는 쪽 팀은 입구 바로 앞, 건너편 팀은 강 건너 자기 정글 입구 (벽 뒤 X, 붙어 서면 생성 전부터 싸움이 난다)
    objWait(o: string, k: string, off?: number[]) {
      const pit = Rift.pos(this.PIT[o]), door = Rift.MOUTH[this.PIT[o]] || pit, dx = door[0] - pit[0], dy = door[1] - pit[1], L = DMath.hypot(dx, dy) || 1, ox = dx / L, oy = dy / L, f = this.fountain(k);
      const mine = (f[0] - door[0]) * ox + (f[1] - door[1]) * oy <= 0, o2 = off || [0, 0];
      const at = (d: number) => Rift.snap(this.clampP([door[0] + ox * d + o2[0]! * .7, door[1] + oy * d + o2[1]! * .7]), 1);
      if (mine) return at(1.5);
      if (this.V35) return at(5);   // v3.5: 두 팀이 입구에서 같은 거리만큼. 예전에는 블루의 바론 · 전령 대기 자리만 자기 블루버프 옆이었다 (둥지까지 18, 레드는 7.5 — 피드백)
      for (let d = 12; d > 5; d -= 1) { const q = at(d); if (Rift.los(q, door)) return q; }   // 건너편 팀: 입구가 보이는(벽에 안 가린) 가장 먼 강가
      return at(5);
    },
    objUp(g: Game, o: string) { const ob = g.obj[o]; return ob.at && g.t >= ob.at && (!ob.until || g.t < ob.until); },
    baronCall(g: Game, k: string) {
      if (!this.objUp(g, 'baron')) return false;
      const deadO = g.pl.filter((p: MatchPlayer) => p.side !== k && p.dead).length, deadK = g.pl.filter((p: MatchPlayer) => p.side === k && p.dead).length;
      const m = this.min(g), lead = this.lead(g, k);
      const contest = this.near(g, this.other(k), Rift.pos('BAR'), 18).length >= 3 && this.lead(g, k) > -6000;
      // v3: 바론은 이유가 있을 때만 (LCK 1.17개 · 바론 팀 승률 높음). 뒤진 팀이 시간만 보고 치던 것(31분 -1000 · 35분 무조건) → 인원 우위나 앞설 때
      //   엔진 1.83개 · 바론 팀 승률 .69 · 22분에 골드 뒤진 팀이 먹기도 했다
      const up = deadO - deadK;
      const mine3 = lead > 7000 || (up >= 3 && lead > -3000) || (up >= 2 && m >= 22) || (m >= 24 && lead > 3000) || (m >= 27 && lead > 1500 && up >= 0) || (m >= 31 && lead > 0 && up >= 0) || (m >= 38 && up >= 1);
      if (this.V35 && up >= 0 && ((m >= 23 && lead > 1500) || (m >= 26 && lead > 0) || m >= 32)) return true;   // v3.5: 팀 콜(objPlan)로 모여서 치므로 앞서기만 해도 건다 (LCK 첫 바론 중앙값 25분 · 경기당 1.3개)
      return mine3 || (contest && (lead > -2500 || up >= 1));
    },
    GRP3: { e: 3, m: 27, lead: 3000 },   // v3 모이기: 원딜 · 서폿이 라인을 떠나는 시간을 e분 당김 · m분이면(또는 골드 lead 차이) 미드도 모인다
    BAN3: 15,   // v3: 포탑에 막힌 목적지 앞에서 기다리는 시간 (초)
    OBJ_SETUP: 75, OBJ_EARLY: 45, OBJ_EARLY_LANER: 30,
    JGL_TAKE: 1,   // 정글이 받는 교전 피해 배율 (데스 비중 33%로 실제 약 20%보다 높다 — .82로 낮춰도 그대로라 원인이 다른 곳: 보류)
    KILL_CR: { mage: 1.45, dive: 1.45, arti: 1.15, bruiser: 1.05, adc: .75, tank: .75, ench: .55 },
    MID_DIVE: .5,

    // 갱 걸기 (정글 동선 jungle · v3는 매초 Sim3 tick에서도)
    gankHit(g: Game, p: MatchPlayer, head: any) {
      if (p.jq[0] === head) p.jq.shift();
      return this.fightAt(g, head.e.pos, 12, { bonus: { side: p.side, v: 6 }, dive: head.dive ? p.side : null, onEnd: (f: any) => { if (f.n) (f.wk === p.side ? this.line(g, 'gankKill', { p: p.name, lane: this.laneKo(head.lane) }) : this.line(g, 'gankCounter', { t: g.side[f.wk]!.t.short })); else if (g.r() < .4) this.line(g, 'gankEscape', { p: p.name }); } });
    },
  });
};
