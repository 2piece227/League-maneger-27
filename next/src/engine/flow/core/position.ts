// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — core.ts에서 나눈 구역 (4단계 정리). 속성 순서는 core.ts의 corePart이 정한다
import { DMath } from '../../../core/dmath';
import { part } from '../../types';
import type { Game, MatchPlayer, Fight, Dict } from '../../types';

export const positionPart = (env: Dict) => {
  const { Sim, Sim2, Sim3, Rift, Vision, JunglePet, Spells, Kits, Skills, Patch, CStats, Draft, Stats, Coach, Style, Player, Cond, Lines, Rivalry, Schedule, Season, Traits, Mastery, Champions } = env;
  return part({

    // ---------- 위치 ----------
    // 라인 전선(front)은 실제 웨이브 위치 — js/waves.js. 자기 미니언 뒤에 선다 (원거리는 조금 더 뒤, 버티기 · 안전은 더 뒤)
    laneSpot(g: Game, p: MatchPlayer, m: number, lane: string) {
      const sign = p.side === 'B' ? 1 : -1, back = (p.rng > 5 ? 4 : 2.4) + (['hold', 'safe'].includes(p.tac) ? 1.5 : 0);
      const pt = Rift.lane(lane, this.laneS(g, p.side, lane) - back / Rift.L[lane].len * sign);
      p.gl = lane;   // 라인에 서 있는 동안은 매초 웨이브를 따라간다 (step)
      return (p.glPt = this.clampP(p.role === 'SUP' ? [pt[0] + p.off[0] * .6 + sign, pt[1] + p.off[1] * .6 + sign] : [pt[0] + p.off[0] * .4, pt[1] + p.off[1] * .4]));
    },
    // 상대 구조물 앞: 우리 웨이브가 포탑에 붙어 있을 때만 들어가서 친다. 웨이브가 없으면 사거리 밖에서 기다리고, 수비가 있고 숫자가 모자라면 더 멀리서 대치.
    // 상대가 셋 이상 죽어 수비가 없으면 미니언 없이도 포탑을 맞으면서 친다 (끝내기)
    siegeSpot(g: Game, p: MatchPlayer, lane: string) {
      const o = this.other(p.side), st = this.structOf(g, o, lane), shoot = st.kind === 'tower' || st.kind === 'nexusT';
      const def = this.near(g, o, st.pos, 14).length, atk = this.near(g, p.side, st.pos, 22).length;
      const tanked = shoot && !this.danger(g, p.side, st.pos);
      // 대치: 수비가 둘 이상이고 숫자가 모자랄 때. 웨이브가 포탑에 붙어 있으면 수비보다 적지만 않으면 들어가 친다. 넥서스 앞에서는 물러서지 않는다
      const standoff = def >= 2 && (tanked ? atk < def : atk < def + 2) && !(/nexus/.test(st.kind) && atk >= def - 1);
      const free = shoot && !def && atk >= 3 && g.pl.filter((q: MatchPlayer) => q.side === o && q.dead).length >= 2;   // 한타를 이겨 수비가 없을 때만 미니언 없이 친다
      const open = !shoot || tanked || free;
      if (free && !this.minNear(g, p.side, st.pos, this.TW_R + .5).length) p.dive = g.t + 12;
      const q = this.before(lane, st.pos, p.side, standoff ? 12 : open ? (p.rng > 5 ? 5 : 2.8) : this.TW_R + 2.5);
      return this.clampP([q[0] + p.off[0] * (open && !standoff ? .6 : 1), q[1] + p.off[1] * (open && !standoff ? .6 : 1)]);
    },
    // 뭉쳐서 밀 라인: 이미 많이 밀어 둔 라인 → 상대 포탑 체력이 낮은 라인 → 바텀(드래곤 쪽) · 탑 · 미드 순. 30초는 유지한다
    //   예전에는 항상 미드라 사이드에서 이겨도 미드부터 밀었다 (24경기 중 20경기, 2차 포탑까지 먼저 밀린 라인이 미드 — 베타 피드백)
    // 빈 라인 받기: 라인마다 상대 맨 앞 웨이브가 우리 가장 바깥 건물 22 안으로 들어왔는데 우리 편이 그 근처(18)에 없으면, 그 웨이브에 가장 가까운 라이너 한 명이 간다 (10초마다 다시 본다)
    //   예전에는 중후반에 모두 미드 · 5인 뭉치기에 묶여 사이드 웨이브가 그대로 포탑을 때렸다 (베타 피드백: 131 · 151 · 5인 뭉치기에 매몰)
    catchLane(g: Game, p: MatchPlayer) {
      const s = g.side[p.side], o = this.other(p.side);
      if (s!.catchT !== g.t) {
        const old = s!.catch || {}; s!.catchT = g.t; s!.catch = {};
        for (const l of this.LANES3) {
          const w = this.frontW && this.frontW(g, l, o); if (!w || w.n < 2) continue;
          const st = this.structOf(g, p.side, l); if (!st || st.kind === 'nexus' || this.dist(w.p, st.pos) > 22) continue;
          // v3.5: 받으러 간 사람은 웨이브를 다 지울 때까지 맡는다 (예전에는 곁에 닿는 순간 '이미 우리 편이 있다'며 풀려, 돌아섰다가 다시 가기를 되풀이했다)
          const own = this.V35 && this.STAY35 && old[l] && this.alive(g, p.side).find((q: MatchPlayer) => q.p.id === old[l] && !q.recall && !q.tpCh); if (own) { s!.catch[l] = old[l]; continue; }
          if (this.alive(g, p.side).some((q: MatchPlayer) => this.dist(q.pos, w.p) < 18)) continue;
          const cand = this.alive(g, p.side).filter((q: MatchPlayer) => !['JGL', 'SUP'].includes(q.role) && !q.recall && !q.tpCh && !Object.values(s!.catch).includes(q.p.id) && this.dist(q.pos, w.p) < 70).sort((a: MatchPlayer, b: MatchPlayer) => this.dist(a.pos, w.p) - this.dist(b.pos, w.p))[0];
          if (cand) s!.catch[l] = cand.p.id;
        }
      }
      return Object.entries(s!.catch || {}).find(([, id]: any) => id === p.p.id)?.[0] || null;
    },
    pushLane(g: Game, k: string) {
      const s = g.side[k]; if (s!.grp && s!.grp.until > g.t) return s!.grp.lane;
      const o = g.side[this.other(k)], pref = { bot: 0, top: .05, mid: .35 };   // 미드는 덜 (미드 포탑 앞 한타만 반복되던 문제 — 사이드 공성 · 1-3-1 압박이 실제로 더 많다)
      const lane = ['bot', 'top', 'mid'].map((l) => ({ l, v: o!.towers[l] + (o!.thp[l][3 - o!.towers[l]] ?? 1) * .9 + (pref as Dict)[l] + (o!.ihp[l] <= 0 ? -5 : 0) })).sort((a, b) => a.v - b.v)[0]!.l;
      s!.grp = { lane, until: g.t + 30 }; return lane;
    },
    groupSpot(g: Game, p: MatchPlayer, m: number) {
      const lead = this.lead(g, p.side);
      if (lead > 2500) return this.siegeSpot(g, p, this.pushLane(g, p.side));
      if (lead < -2500) { const st = this.structOf(g, p.side, 'mid'), q = this.before('mid', st.pos, this.other(p.side), 2); return this.clampP([q[0] + p.off[0], q[1] + p.off[1]]); }
      return this.laneSpot(g, p, m, this.pushLane(g, p.side));   // 비슷할 때도 늘 미드에 모여 있지 않고 밀 라인(바텀 우선)에서
    },
  });
};
