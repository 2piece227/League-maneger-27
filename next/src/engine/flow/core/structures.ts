// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — core.ts에서 나눈 구역 (4단계 정리). 속성 순서는 core.ts의 corePart이 정한다
import { DMath } from '../../../core/dmath';
import { part } from '../../types';
import type { Game, MatchPlayer, Fight, Dict } from '../../types';

export const structuresPart = (env: Dict) => {
  const { Sim, Sim2, Sim3, Rift, Vision, JunglePet, Spells, Kits, Skills, Patch, CStats, Draft, Stats, Coach, Style, Player, Cond, Lines, Rivalry, Schedule, Season, Traits, Mastery, Champions } = env;
  return part({

    // ---------- 구조물 ----------
    structOf(g: Game, o: string, lane: string) {
      const s = g.side[o], nx = Rift.pos(o === 'B' ? 'bN' : 'rN');
      for (let i = 0; i < 3; i++) if (s!.thp[lane][i] > 0) return { kind: 'tower', i, pos: Rift.pos(Rift.TOWER[o][lane][i]) };
      if (s!.ihp[lane] > 0) return { kind: 'inhib', pos: Rift.INHIB[o][lane] };
      const ti = s!.ntp.findIndex((h: number) => h > 0);
      if (ti >= 0) return { kind: 'nexusT', i: ti, pos: Rift.twin(o, ti) };
      return { kind: 'nexus', pos: nx };
    },
    hit(g: Game, k: string, lane: string, st: any, dmg: number) {
      if (this.min(g) >= 50) dmg *= 1 + (this.min(g) - 50) * .6;   // 50분 뒤: 구조물이 점점 약해져 실제로 밀어서 끝나게 (예전엔 55분에 쌍둥이 포탑이 서 있어도 넥서스가 터졌다 — 베타 제보)
      const o = this.other(k), s = g.side[o], lk = this.laneKo(lane), ks = g.side[k]!.t.short;
      if (st.kind === 'tower') {
        // 외곽 포탑 방패(14분까지 5장): 뜯길수록 단단해진다
        const pl = st.i === 0 && this.min(g) < 14, was = s!.thp[lane][st.i];
        s!.thp[lane][st.i] -= dmg * (pl ? 1 - .07 * (5 - s!.plate[lane]) : 1); if (this.plateNow(g)) this.plateHit(g, k, lane, st, was, s!.thp[lane][st.i]); else if (pl) this.plateCheck(g, k, lane, st);
        if (s!.thp[lane][st.i] > 0) return;
        s!.thp[lane][st.i] = 0; s!.towers[lane]--; s!.down++;
        const nm = ['외곽 포탑', '내부 포탑', '억제기 포탑'][st.i];
        this.towerGold(g, k, st);
        this.mark(g, k, 'tower', 'tower', `${lk} ${nm} 파괴`); g.fx.push({ type: 'tower', at: st.pos, t: g.t, side: k });
        if (g.r() < .5) this.line(g, st.i === 0 ? (s!.down + g.side[k]!.down === 1 ? 'towerFirst' : 'towerOuter') : 'towerTake', { t: ks, lane: lk, tw: nm });
      } else if (st.kind === 'inhib') {
        s!.ihp[lane] -= dmg; if (s!.ihp[lane] > 0) return;
        s!.ihp[lane] = 0; s!.inhib[lane] = 0;
        this.mark(g, k, 'inhib', 'inhibitor', `${lk} 억제기 파괴`); g.fx.push({ type: 'tower', at: st.pos, t: g.t, side: k });
        this.line(g, 'inhib', { t: ks });
      } else if (st.kind === 'nexusT') {
        s!.ntp[st.i] -= dmg; if (s!.ntp[st.i] > 0) return;
        if (s!.nexusT === 2) this.crisis(g, 'nexusTower', { d: g.side[o]!.t.short });
        s!.ntp[st.i] = 0; s!.nexusT--; s!.down++; this.towerGold(g, k, st); this.mark(g, k, 'nexusT', 'tower', '쌍둥이 포탑 파괴'); g.fx.push({ type: 'tower', at: st.pos, t: g.t, side: k });
      } else { s!.nxhp -= dmg; if (s!.nxhp <= 0) this.endGame(g, k); }
    },
  });
};
