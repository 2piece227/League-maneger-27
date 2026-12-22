// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — core.ts에서 나눈 구역 (4단계 정리). 속성 순서는 core.ts의 corePart이 정한다
import { DMath } from '../../../core/dmath';
import { part } from '../../types';
import type { Game, MatchPlayer, Fight, Dict, Pt } from '../../types';

export const recallPart = (env: Dict) => {
  const { Sim, Sim2, Sim3, Rift, Vision, JunglePet, Spells, Kits, Skills, Patch, CStats, Draft, Stats, Coach, Style, Player, Cond, Lines, Rivalry, Schedule, Season, Traits, Mastery, Champions } = env;
  return part({

    // ---------- 귀환 ----------
    nextCost(p: MatchPlayer) { const t = p.build.core.find((it: any) => !this.has(p, it.n)); if (!t) return 9999; const part = this.nextPart(p, t, 99999); return Math.min(t.gold - this.owned(p, t).reduce((a: number, x: any) => a + x.gold, 0), part ? Math.max(part.need, 800) : 9999); },
    // 우물 도착: 상점 → 텔레포트가 있으면 자기 라인(아군 쪽 전선)으로만 순간이동
    atBase(g: Game, p: MatchPlayer, m: number) {
      p.pos = [...this.fountain(p.side)] as Pt; p.trail = [p.pos]; p.warp = g.t; p.hp = typeof Kits !== 'undefined' ? Kits.hpCap(p, g) : 1; p.lastBack = g.t; p.hold = null; p.rt = null; p.fled = 0;
      const big0 = p.inv.filter((i: any) => i.gold >= 2500).length; this.shop(g, p); this.refresh(p); p.mpCur = p.mpMax;
      const bigs = p.inv.filter((i: any) => i.gold >= 2500); if (g.t > 0 && bigs.length > big0 && this.isCarry(p) && g.r() < .3) this.line(g, 'item', { p: p.name, i: bigs[bigs.length - 1].ko, n: bigs.length });
      if (!p.tp || g.t < p.tpReady || m < 3 || (g.side[p.side]!.push && g.side[p.side]!.push.until > g.t)) return;
      const lane = this.LANE_OF[p.role], spot = this.laneSpot(g, p, m, lane);
      if (this.dist(this.target(g, p, m), spot) > 12 || this.dist(p.pos, spot) < 45 || this.near(g, this.other(p.side), spot, 6).length > 1) return;
      this.teleport(g, p, spot);
    },
  });
};
