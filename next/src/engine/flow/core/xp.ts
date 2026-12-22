// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — core.ts에서 나눈 구역 (4단계 정리). 속성 순서는 core.ts의 corePart이 정한다
import { DMath } from '../../../core/dmath';
import { part } from '../../types';
import type { Game, MatchPlayer, Fight, Dict } from '../../types';

export const xpPart = (env: Dict) => {
  const { Sim, Sim2, Sim3, Rift, Vision, JunglePet, Spells, Kits, Skills, Patch, CStats, Draft, Stats, Coach, Style, Player, Cond, Lines, Rivalry, Schedule, Season, Traits, Mastery, Champions } = env;
  return part({
    // ---------- 경험치 (레벨) ----------
    // 레벨은 경험치로만 오른다: 근처에서 죽은 미니언 · 정글 캠프 · 킬과 어시스트 · 오브젝트. 가만히 서 있거나 본진에 있으면 오르지 않는다
    //   (예전에는 경기 시간으로 레벨을 정해서 멈춰 있어도 올랐다 — 베타 제보). 실제 레벨별 누적 경험치
    XP: [0, 280, 660, 1140, 1720, 2400, 3180, 4060, 5040, 6120, 7300, 8580, 9960, 11440, 13020, 14700, 16480, 18360],
    XP_K: 1,
    levelOf(xp: number) { let l = 1; while (l < 18 && xp >= this.XP[l]) l++; return l; },
    gainXp(p: MatchPlayer, v: number) { if (!p || p.dead || !(v > 0)) return; if (p.xp == null) p.xp = this.XP[(p.lvl || 1) - 1]; p.xp += v * this.XP_K; const l = this.levelOf(p.xp); if (l > p.lvl) { p.lvl = l; this.refresh && this.refresh(p); } },
    // 미니언 경험치: 근처(10)에 있는 그 팀 챔피언끼리 나눈다 (둘이면 1.3배를 반씩 — 실제처럼 함께 있으면 조금 손해). 귀환 중 · 본진에 있으면 못 받는다
    minionXp(g: Game, k: string, at: number[], dn: number, m: number) {
      const ps = g.pl.filter((p: MatchPlayer) => p.side === k && !p.dead && !p.recall && !p.tpCh && this.dist(p.pos, at) <= 10); if (!ps.length) return;
      const tot = dn * (49 + m * .45) * (ps.length === 1 ? 1 : ps.length === 2 ? 1.3 : 1.5);
      ps.forEach((p: MatchPlayer) => this.gainXp(p, tot / ps.length));
    },
    OBJ_XP: { drag: 220, grubs: 60, herald: 320, baron: 450 },
    objXp(g: Game, side: string, kind: string) { const at = Rift.pos(this.PIT[kind]); g.pl.filter((p: MatchPlayer) => p.side === side && !p.dead && this.dist(p.pos, at) <= 25).forEach((p: MatchPlayer) => this.gainXp(p, this.OBJ_XP[kind] + this.min(g) * 6)); },
  });
};
