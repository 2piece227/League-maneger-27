// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — core.ts에서 나눈 구역 (4단계 정리). 속성 순서는 core.ts의 corePart이 정한다
import { DMath } from '../../../core/dmath';
import { part } from '../../types';
import type { Game, MatchPlayer, Fight, Dict } from '../../types';

export const junglePart = (env: Dict) => {
  const { Sim, Sim2, Sim3, Rift, Vision, JunglePet, Spells, Kits, Skills, Patch, CStats, Draft, Stats, Coach, Style, Player, Cond, Lines, Rivalry, Schedule, Season, Traits, Mastery, Champions } = env;
  return part({
    // ---------- 정글러 ----------
    // 첫 정글: 버프에서 시작해 6캠프 → 바위게 → 갱 또는 캠프. 갱은 상대 라이너에게 실제로 걸어가서 건다
    jungle(g: Game, p: MatchPlayer, m: number, dep: number = 0) {
      const ck = (n: string) => (p.side === 'B' ? 'b' : 'r') + n, own = (n: string) => Rift.pos(ck(n)), s = g.side[p.side], v3 = g.camps;
      const camp = (n: string) => ({ pos: own(n), wait: 15, camp: ck(n) });
      if (!p.jq.length) {
        if (g.t < 90) p.jq = [{ pos: own(s!.jstart === 'top' ? 'JB' : 'JD'), wait: 99, until: 90 }];
        else if (!p.cleared && p.tac === 'gank' && s!.focus) {
          // 초반 갱킹 + 공략 라인: 그 라인 쪽 세 캠프만 돌고 3레벨에 바로 그 라인으로 (풀캠프를 다 돌고 4~5분에야 첫 갱을 가던 문제)
          const L = Rift.lane(s!.focus, .5), near = Rift.CAMPS.slice().sort((a: string, b: string) => this.dist(own(a), L) - this.dist(own(b), L)).slice(0, 3).reverse();
          p.jq = near.map(camp); p.cleared = true; p.l3 = true;
        } else if (!p.cleared) {
          const order = s!.jstart === 'top' ? ['JB', 'JG', 'JW', 'JR', 'JD', 'JK'] : ['JD', 'JK', 'JR', 'JW', 'JB', 'JG'];
          p.jq = order.map(camp);
          const cr = s!.jstart === 'top' ? (p.side === 'B' ? 'CRb' : 'CRt') : (p.side === 'B' ? 'CRt' : 'CRb');
          p.jq.push({ pos: Rift.pos(cr), wait: 10, kind: 'crab', camp: cr });
          p.cleared = true;
        } else {
          const gankRate = (this.V35 ? this.GANKP35 : .35) + p.st.early * .3 + (p.tac === 'gank' ? .25 : 0) - (p.tac === 'farm' ? .2 : 0) - (p.tac === 'invade' ? .1 : 0);
          const plan = p.l3; p.l3 = false;   // 3레벨 갱: 세 캠프를 돈 직후 한 번은 반드시 공략 라인으로
          if (m < 15 && (plan || g.r() < gankRate)) {
            const L = ['top', 'mid', 'bot'].map((l) => { const e = g.pl.find((q: MatchPlayer) => q.side !== p.side && !q.dead && !q.recall && this.LANE_OF[q.role] === l && q.role !== 'SUP' && this.distLane(q.pos, l) < 6 && this.dist(q.pos, this.fountain(q.side)) > 40); return { l, e, w: e ? (1.3 - e.hp) + g.r() * .6 + (this.V35 && l === 'bot' ? this.GANKB35 : 0) + (s!.focus === l ? (plan ? 5 : .5) + (p.tac === 'gank' ? .4 : 0) : 0) : 0 }; }).sort((a, b) => b.w - a.w)[0];   // 라커룸 · 팀 지시의 공략 라인을 먼저
            if (plan && L!.e && L!.l === s!.focus) this.line(g, 'gankPlan', { p: p.name, lane: this.laneKo(L!.l) });
            // 상대 서폿이 시야를 깔아 둔 쪽(바텀·미드)은 동선이 들켜 갱을 접기도 한다
            const seen = L!.e && this.wardOn(g, this.other(p.side), L!.l) && g.r() < .35;
            if (L!.e && !seen) { p.jq = [{ kind: 'gank', e: L!.e, lane: L!.l, pos: L!.e.pos, left: 6 }]; if (g.r() < .45 && g.t - (g.gankT || -999) > 75 && (g.gankT = g.t)) (L!.e.hp < .6 ? this.line(g, 'gankLow', { p: p.name, lane: this.laneKo(L!.l), e: L!.e.name, hp: Math.round(L!.e.hp * 100) }) : this.line(g, 'gankLook', { p: p.name, lane: this.laneKo(L!.l), dir: ' 갱킹 각을' })); }
            else if (L!.e && seen && g.r() < .6 && g.t - (g.gankT || -999) > 75 && (g.gankT = g.t)) this.line(g, 'gankSeen', { p: p.name, lane: this.laneKo(L!.l) });
          }
          // 카정: 상대 정글 안쪽이 아닌 강가 쪽 캠프로 들어간다
          const foe = (n: string) => Rift.pos((p.side === 'B' ? 'r' : 'b') + n);
          if (!p.jq.length && (p.tac === 'invade' || (p.fx || {}).invade) && m < 15 && g.r() < (g.side[this.other(p.side)]!.ins.vision === 'home' ? .2 : .4) * ((p.fx || {}).invade || 1) * (p.tac === 'invade' ? 1 : .5)) {   /* 상대가 자기 정글 시야를 잡고 있으면 카정이 어렵다 */ const fk = (n: string) => (p.side === 'B' ? 'r' : 'b') + n, opts = ['JW', 'JR'].filter((n) => !v3 || Sim3.campUp(g, fk(n), 10)), pick = opts[g.r() < .5 ? 0 : opts.length - 1];
            if (pick) { p.jq = [{ pos: foe(pick), wait: 15, invade: true, camp: fk(pick) }]; p.invades = (p.invades || 0) + 1; } }
          // 오브젝트 중심: 생성 75초 전부터 그쪽 강가에서 시야를 잡고 기다린다
          const nextObj = ['drag', 'grubs', 'herald'].find((o) => { const ob = g.obj[o]; return ob.at && (!ob.until || g.t < ob.until) && ob.at - g.t > 0 && ob.at - g.t <= 75; });
          if (!p.jq.length && p.tac === 'obj' && nextObj) p.jq = [{ pos: this.objWait(nextObj, p.side), wait: 20, kind: 'setup' }];
          if (!p.jq.length && v3) {
            // v3: 살아 있는(또는 20초 안에 나오는) 우리 캠프 중 가까운 두 곳. 바위게가 있으면 하나 끼운다. 다 비었으면 가장 먼저 나오는 곳으로 가서 기다린다
            const up = Rift.CAMPS.filter((n: string) => Sim3.campUp(g, ck(n), 20)).map((n: string) => [n, this.dist(p.pos, own(n)) + (g.r() - .5) * 4]).sort((a: any, b: any) => a[1] - b[1]).map((x: (number | string)[]) => x[0]);   // 흔들림은 캠프마다 한 번 (비교 함수 안에서 무작위를 뽑으면 비교 횟수가 브라우저마다 달라 경기가 갈렸다)
            p.jq = up.slice(0, 2).map(camp);
            const cr = ['CRt', 'CRb'].filter((k) => Sim3.campUp(g, k) && this.dist(p.pos, Rift.pos(k)) < 30)[0];
            if (cr && m < 20 && g.r() < .5) p.jq.unshift({ pos: Rift.pos(cr), wait: 10, kind: 'crab', camp: cr });
            if (!p.jq.length) { const n = Rift.CAMPS.slice().sort((a: string, b: string) => g.camps[ck(a)].at - g.camps[ck(b)].at)[0]; p.jq = [{ ...camp(n), w8: true }]; }
          }
          if (!p.jq.length) p.jq = this.shuffle(Rift.CAMPS.slice(), g.r).slice(0, 2).map(camp);
        }
      }
      const head = p.jq[0];
      if (head.kind === 'gank') {
        // 대상이 죽었거나 귀환했거나 너무 오래 걸리면 포기
        if (head.e.dead || head.e.recall || --head.left < 0 || this.dist(head.e.pos, this.fountain(head.e.side)) < 40) { p.jq = []; return p.pos; }   // 본진까지는 쫓아가지 않는다
        head.pos = this.toward(head.e.pos, p.side, 2);
        // 상대가 포탑 밑에 있으면 기다린다. 오래 노렸으면 가끔 다이브
        if (this.danger(g, p.side, head.e.pos)) { if (m >= 4 && head.left <= 3 && g.r() < .3) head.dive = true; else if (!head.dive) return this.safeTo(g, p, head.pos); }
        if (this.dist(p.pos, head.pos) < 6) {
          this.gankHit(g, p, head);
          return p.pos;
        }
        return head.pos;
      }
      if (head.until && g.t >= head.until) { p.jq.shift(); return this.jungle(g, p, m); }
      if (v3 && head.camp && !head.until && head.kind !== 'setup') {
        // v3: 캠프 상태 · 챔피언별 정글링 속도 (Sim3.campWork). 죽은 캠프는 멀리서도 미리 거른다 (시야 밖이어도 타이머는 정글러가 안다)
        if (!head.w8 && !Sim3.campUp(g, head.camp, 25) || (head.kind === 'crab' && !Sim3.campUp(g, head.camp, 10))) { p.jq.shift(); return dep < 3 ? this.jungle(g, p, m, dep + 1) : p.pos; }
        if (this.dist(p.pos, head.pos) < 3 && Sim3.campWork(g, p, head.camp, m, head.w8)) { p.jq.shift(); return dep < 3 ? this.jungle(g, p, m, dep + 1) : p.pos; }   // 다 잡았으면 바로 다음 캠프로 (10초를 서 있지 않는다)
        return head.pos;
      }
      if (this.dist(p.pos, head.pos) < 3) {
        head.wait -= 10;
        if (head.wait <= 0) p.jq.shift();
        if (!head.until) { p.cs += head.kind ? (head.kind === 'crab' ? 1 : 0) : 3.6; p.gold += head.kind === 'setup' ? 0 : head.kind ? 40 : 45; if (head.kind !== 'setup') this.gainXp(p, (head.kind === 'crab' ? 150 : 165) * (1 + m * .025)); }   // 캠프 하나 약 7 CS (실제 10분 정글 CS 약 60) · 경험치는 그 자리에서 캠프를 잡을 때만
      }
      return head.pos;
    },
  });
};
