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
    // 라인 배정 계획 (v3.5, 10초마다). 값은 LCK 2026 502경기의 1분 단위 선수 위치에서
    //   라인전 뒤: 탑은 다음 오브젝트의 반대쪽 사이드로 간다 (TOPBOT35: 탑이 바텀으로 갈 확률 — 드래곤이 나와 있을 때 · 드래곤이 먼저일 때 · 전령이나 바론이 먼저일 때).
    //   두 팀 탑은 71%가 같은 라인에 선다 (TOPDIFF35: 팀마다 반대로 갈 확률). 이걸 섞으면 바텀 비율이 25 · 46 · 63%로 LCK와 같다
    //   유충 스왑: 유충(8분) 직전에 바텀 듀오 ↔ 탑. 유충과 탑 방패를 얻고 바텀 방패 · 드래곤을 내준다. 상대도 가끔 맞바꾼다
    //   p: 스왑할 확률 (오브젝트 지시가 드래곤 · 균형 · 탑 쪽) · match: 상대가 따라 바꿀 확률 · min · max: 스왑이 이어지는 시간 (초) · alone: 듀오를 혼자 상대하는 탑의 웨이브 정리 속도
    TOPBOT35: { up: .12, first: .44, top: .7 } as Record<string, number>, TOPDIFF35: .17,
    SWAP35: { from: 400, p: [.09, .15, .28], match: .35, min: 155, max: 205, alone: .1 },
    // 14분부터 until분까지는 라인 담당이 자기 라인을 지킨다: 밀려오는 웨이브는 담당부터 (wave초 가까운 셈), 사이드 담당은 siege보다 먼 다른 라인 공성에 가지 않는다
    //   예전에는 가장 가까운 선수가 아무 웨이브나 받아, 탑 · 미드가 사이드 라인에 있는 시간이 30% 안팎이었다 (LCK 15~18분 70%)
    OWN35: { until: 24, wave: 30, siege: 35 },
    lanePlan(g: Game) {
      if (!this.V35) return;
      const D = g.obj.drag, C = this.SWAP35, ks = ['B', 'R'], H = g.obj.herald, top = Math.min(H.at && g.t < H.until ? H.at : Infinity, g.obj.baron.at || Infinity), ph = this.objUp(g, 'drag') ? 'up' : D.at <= top ? 'first' : 'top';
      if (g.sidePh !== ph) { g.sidePh = ph; const bot = g.r() < this.TOPBOT35[ph]!; ks.forEach((k) => { g.side[k]!.topAt = bot !== (g.r() < this.TOPDIFF35) ? 'bot' : 'top'; }); }
      if (g.objectives) return;   // 예전 시즌에는 유충 스왑이 없다
      if (!g.swapT && g.t >= C.from) { g.swapT = g.t; ks.forEach((k) => { if (g.r() < C.p[this.objPri(g, k, 'grubs') + 1]!) g.side[k]!.swap = { at: g.t + 10 * Math.floor(g.r() * 3), on: 0 }; }); }
      for (const k of ks) {
        const s = g.side[k]!, w = s.swap; if (!w) continue;
        if (!w.on) {
          if (g.t < w.at) continue;
          // 셋 다 살아 있고 탑 · 바텀 바깥 포탑이 모두 있을 때만. 40초 안에 못 바꾸면 접는다
          if (g.t > w.at + 40 || ['top', 'bot'].some((l) => ks.some((x) => g.side[x]!.thp[l][0] <= 0))) { s.swap = null; continue; }
          if (g.pl.some((p: MatchPlayer) => p.side === k && ['TOP', 'BOT', 'SUP'].includes(p.role) && (p.dead || g.fights.some((f) => f.mem.has(p))))) continue;
          w.on = g.t; this.line(g, w.re ? 'swapBack' : 'swapGo', { t: s.t.short });
          const e = g.side[this.other(k)]!; if (!w.re && !e.swap && g.r() < C.match) e.swap = { at: g.t + 20, on: 0, re: 1 };
        } else if (g.t - w.on >= C.max || (g.t - w.on >= C.min && !this.objUp(g, 'grubs'))) s.swap = null;
      }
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
          const far = (q: MatchPlayer) => this.dist(q.pos, w.p) - (this.V35 && this.min(g) < this.OWN35.until && this.laneNow(g, q) === l ? this.OWN35.wave * 2.4 : 0);
          const cand = this.alive(g, p.side).filter((q: MatchPlayer) => !['JGL', 'SUP'].includes(q.role) && !q.recall && !q.tpCh && !Object.values(s!.catch).includes(q.p.id) && this.dist(q.pos, w.p) < 70).sort((a: MatchPlayer, b: MatchPlayer) => far(a) - far(b))[0];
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
