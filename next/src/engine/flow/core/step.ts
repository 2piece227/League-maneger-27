// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — core.ts에서 나눈 구역 (4단계 정리). 속성 순서는 core.ts의 corePart이 정한다
import { DMath } from '../../../core/dmath';
import { part } from '../../types';
import type { Game, MatchPlayer, Fight, Dict } from '../../types';

export const stepPart: any = (env: Dict) => {
  const { Sim, Sim2, Sim3, Rift, Vision, JunglePet, Spells, Kits, Skills, Patch, CStats, Draft, Stats, Coach, Style, Player, Cond, Lines, Rivalry, Schedule, Season, Traits, Mastery, Champions } = env;
  return part({

    // ---------- 진행 (1초) ----------
    // 매초: 텔레포트 도착 · 부활 · 귀환 완료 · 이동(평소 속도) · 미뤄 둔 처치. 10초마다: 성장 · 사건 판정 · 다음 목적지
    MAX_T: 3900,
    // 마주침: 적과 가까이(5.5) 마주치면 그냥 지나치지 않는다 — 불리한 쪽은 물러나고, 아니면 싸운다 (2초마다 본다)
    // 끊기: 아군 없이 혼자 있는 상대(와드 · 사이드 운영)를 근처 우리 선수 2~3명이 노리러 간다 (8분 이후, 상대 포탑 밖).
    //   교전 성향(신중 · 보통 · 적극)에 따라 빈도가 다르고, 실제로 붙으면 encounter가 싸움을 연다. 예전에는 혼자 와드 박는 서폿을 보고만 있었다 (베타 피드백)
    PICK: { safe: .05, norm: .1, aggr: .17 },
    // v3.5: 보이는 상대만 끊으러 간다 (예전에는 안개 속 상대도 알고 쫓았다)
    pickOff(g: Game, m: number) {
      if (this.PICK_ON === false) return;
      if (m < 10) return;
      if (['baron', 'drag'].some((o) => { const ob = g.obj[o]; return ob && ob.at && (!ob.until || g.t < ob.until) && ob.at - g.t <= 45; })) return;   // 오브젝트가 나와 있거나 곧 나오면 끊으러 가지 않는다 (준비가 흐트러져 바론이 줄었다)
      const busy = new Set(); g.fights.forEach((f) => f.mem.forEach((p: MatchPlayer) => busy.add(p)));
      for (const k of (g.r() < .5 ? ['B', 'R'] : ['R', 'B'])) {
        const o = this.other(k);
        const lone = this.alive(g, o).filter((v: MatchPlayer) => (!this.V35 || Sim2.known(g, k, v)) && !v.recall && !v.tpCh && !busy.has(v) && !this.danger(g, k, v.pos, 2) && !this.alive(g, o).some((q: MatchPlayer) => q !== v && this.dist(q.pos, v.pos) < 12));
        for (const v of lone) {
          const hunt = this.alive(g, k).filter((p: MatchPlayer) => !p.recall && !p.tpCh && !busy.has(p) && p.hp > .5 && !(p.hold && p.hold.until > g.t) && this.dist(p.pos, v.pos) < 18 && Rift.los(p.pos, v.pos)).sort((a: MatchPlayer, b: MatchPlayer) => this.dist(a.pos, v.pos) - this.dist(b.pos, v.pos)).slice(0, 3);
          if (hunt.length < 2 || g.r() > this.PICK[g.side[k]!.ins.aggr || 'norm']) continue;
          if ((v.pickT || 0) > g.t) continue; v.pickT = g.t + 60;   // 같은 상대를 계속 쫓지 않는다
          hunt.forEach((p: MatchPlayer) => { p.hold = { to: [...v.pos], until: g.t + 5 }; });
          if (g.r() < .5) this.line(g, 'pickGo', { t: g.side[k]!.t.short, v: v.name });
          return;
        }
      }
    },
    // 대치: 싸우지 않기로 했으면 서로 거리(7.5)를 두고 잠깐 멈춰 선다 (물러났다가 다시 걸어 들어오는 왕복을 없앤다)
    standoff(g: Game, A: MatchPlayer[], Bp: MatchPlayer[]) {
      [[A, Bp], [Bp, A]].forEach(([us, foes]) => us!.forEach((p: MatchPlayer) => {
        if (p.hold && p.hold.until > g.t + 1) return;
        const e = foes!.slice().sort((x: MatchPlayer, y: MatchPlayer) => this.dist(x.pos, p.pos) - this.dist(y.pos, p.pos))[0]; if (!e) return;
        const d = this.dist(e.pos, p.pos) || 1, back = Math.max(0, 7.5 - d) * .6;
        p.hold = { to: this.clampP([p.pos[0] + (p.pos[0] - e.pos[0]) / d * back, p.pos[1] + (p.pos[1] - e.pos[1]) / d * back]), until: g.t + 6 };
      }));
    },
    // 라인 위 대치 (후반 미드 대치 포함): 싸움은 가끔만
    laneFace(a: MatchPlayer, b: MatchPlayer) { return ['top', 'mid', 'bot'].some((l) => this.distLane(a.pos, l) < 5 && this.distLane(b.pos, l) < 5); },
    // 라인 맞상대끼리 라인 위에서 마주 선 것: 사거리만큼 떨어져 선다
    laneMate(a: MatchPlayer, b: MatchPlayer) { const ln = (p: MatchPlayer) => this.laneNow(p._g, p); return ['top', 'mid', 'bot'].some((l) => ln(a) === l && ln(b) === l && this.distLane(a.pos, l) < 5 && this.distLane(b.pos, l) < 5); },
    // 본진 위협: k팀의 쌍둥이 포탑 · 넥서스 앞에 상대가 둘 이상 와 있나 (억제기까지 넣으면 본진 앞 대치가 길어져 경기가 늘어진다 — DEF 2)
    DEF_R: 14,
    defendSpot(g: Game, p: MatchPlayer) {
      const k = p.side, o = this.other(k), s = g.side[k];
      if (s!.defT !== g.t) {
        s!.defT = g.t; s!.def = {};
        const used = new Set();
        const depth = (l: string) => { const x = this.structOf(g, k, l); return !x ? 0 : x.kind === 'nexus' ? 9 : x.kind === 'nexusT' ? 8 : x.kind === 'inhib' ? 7 : (x.i || 0) + 1; };
        for (const lane of this.LANES3.slice().sort((a: string, b: string) => depth(b) - depth(a))) {   // 깊은 건물(넥서스 · 쌍둥이 · 억제기)부터 지킨다 (예전에는 탑부터 봐서 마지막 생존자가 넥서스를 두고 탑으로 갔다)
          const st = this.structOf(g, k, lane); if (!st || (st.kind === 'nexus' && lane !== 'mid')) continue;   // 넥서스는 한 번만 본다 (세 라인 모두 넥서스를 가리킨다)
          const atk = this.near(g, o, st.pos, this.DEF_R).filter((q: MatchPlayer) => !q.recall);
          if (!atk.length) {
            const w = this.frontW && this.frontW(g, lane, o), deep = st.kind === 'inhib' || st.i >= 1;
            if (!deep || !w || w.n < 3 || this.dist(w.p, st.pos) > 14 || this.near(g, k, w.p, 16).length) continue;
            const c = this.alive(g, k).filter((q: MatchPlayer) => q.role !== 'SUP' && !q.recall && !q.tpCh && !used.has(q)).sort((a: MatchPlayer, b: MatchPlayer) => this.dist(a.pos, w.p) - this.dist(b.pos, w.p))[0];
            if (c && this.dist(c.pos, w.p) < 70) { used.add(c); s!.def[c.p.id] = lane; }   // 억제기 쪽 웨이브는 오브젝트보다 먼저 지운다 (베타 피드백: 미니언이 억제기를 미는데 팀원만 따라갔다)
            continue;
          }
          const here = this.near(g, k, st.pos, 16).filter((q: MatchPlayer) => !q.recall), need = atk.length - here.length; if (need <= 0) continue;
          const cand = this.alive(g, k).filter((q: MatchPlayer) => !q.recall && !q.tpCh && !used.has(q) && !here.includes(q) && this.dist(q.pos, st.pos) < 60 && !(this.objFor(g, q, this.min(g)) && this.dist(q.pos, st.pos) > 25))
            .sort((a: MatchPlayer, b: MatchPlayer) => this.dist(a.pos, st.pos) - this.dist(b.pos, st.pos)).slice(0, need);
          if (!cand.length) continue;
          const important = st.kind === 'inhib' || st.kind === 'nexus' || st.kind === 'nexusT' || st.i >= 1;   // 2차 포탑 · 억제기 · 쌍둥이 · 넥서스는 웬만하면 지킨다 (예전에는 넥서스에 혼자 온 상대를 아무도 막지 않았다 — 베타 제보)
          if (!important && this.tpow(g, k, [...here, ...cand]) + (here.length + cand.length - atk.length) * 6 < this.tpow(g, o, atk) - 4) continue;   // 막을 수 없는 바깥 포탑에는 무리하게 가지 않는다
          cand.forEach((q: MatchPlayer) => { used.add(q); s!.def[q.p.id] = lane; });
        }
      }
      const lane = s!.def && s!.def[p.p.id]; if (!lane) return null;
      const st = this.structOf(g, k, lane), q = this.toward(st.pos, k, 3);
      return this.clampP([q[0] + p.off[0] * .5, q[1] + p.off[1] * .5]);
    },
    threat(g: Game, k: string) {
      const c = (g.thr ||= {}); if (c.t === g.t && c[k] !== undefined) return c[k]; if (c.t !== g.t) { g.thr = { t: g.t }; }
      let best: any = null;
      if (this.DEF) ['top', 'mid', 'bot'].forEach((lane) => {
        const st = this.structOf(g, k, lane); if (st.kind === 'tower' || (st.kind === 'inhib' && this.DEF < 2)) return;
        const n = this.near(g, this.other(k), st.pos, 18).length; if (n < (st.kind === 'inhib' ? 3 : 2)) return;
        if (!best || n > best.n) best = { st, lane, n };
      });
      return (g.thr[k] = best);
    },
    // 끝낼 기회: 상대 본진이 드러난 라인이 있고, 한타에서 이겨 상대가 2명 이하(우리가 2명 이상 많음)이거나 쌍둥이 포탑이 다 깨졌는데 인원이 밀리지 않으면 그 라인.
    //   예전에는 본진 근처에 이미 2명 이상 있어야만 다 같이 갔다. 한타를 이기고도 흩어져 미니언이 넥서스를 끝내는 경기가 많았다 (베타 제보)
    finish(g: Game, k: string) {
      const c = (g.fin ||= {}); if (c.t !== g.t) { g.fin = { t: g.t }; } if (g.fin[k] !== undefined) return g.fin[k];
      const o = this.other(k), lane = ['mid', 'bot', 'top'].find((l) => /nexus/.test(this.structOf(g, o, l).kind));
      const a = this.alive(g, k).length, d = this.alive(g, o).length;
      return (g.fin[k] = lane && ((d <= 2 && a >= d + 2) || (g.side[o]!.nexusT === 0 && a >= d)) ? lane : null);
    },
    endGame(g: Game, k: string) {
      if (g.over) return;
      g.over = { win: k, t: g.t };
      if (env.Kit3) g.pl.forEach((p: MatchPlayer) => { if (p.vgC) env.Kit3.unpossess(g, p); });   // 비에고가 빙의한 채 끝나면 기록 · 기사 · 숙련도에 빌린 챔피언으로 남던 것
      const s = g.side[k], nx = Rift.pos(k === 'B' ? 'rN' : 'bN');
      g.fx.push({ type: 'nexus', at: nx, t: g.t, side: k });
      this.mark(g, k, 'nexus', 'nexus', '넥서스 파괴');
      // 시리즈를 끝내는 세트면 시리즈 스코어까지
      const ser = g.S && g.S.series, need = ser && ser.bo > 1 ? Math.ceil(ser.bo / 2) : 0;
      const sc = need && typeof Season !== 'undefined' ? Season.seriesScore(ser) : {}, wN = (sc[s!.t.id] || 0) + 1, lN = sc[g.side[this.other(k)]!.t.id] || 0;
      if (need && wN >= need) this.line(g, 'series', { T: s!.t.name, w: wN, l: lN });
      else this.line(g, 'nexus', { T: s!.t.name, set: g.S && g.S.game ? g.S.game + '세트' : '경기' });
      // 복기: 한쪽이 크게 앞서다 뒤집힌 경기면 그 얘기를
      const hist = g.leadHist || [], sg = k === 'B' ? 1 : -1, worst = Math.min(0, ...hist.map((v: number) => v * sg));
      if (worst < -4000) this.line(g, 'comeback', { l: g.side[this.other(k)]!.t.short, gk: (-worst / 1000).toFixed(0) });
      const W = g.pl.filter((p: MatchPlayer) => p.side === k), tot = W.reduce((s: number, p: MatchPlayer) => s + (p.dmg || 0), 0) || 1, tk = Math.max(1, W.reduce((s: number, p: MatchPlayer) => s + p.k, 0)), pf = (p: MatchPlayer) => Season.perfR(p.role, p.k, p.d, p.a, (p.dmg || 0) / tot, (p.k + p.a) / tk);   // 평점과 같은 기준 (포지션 기준)
      const mvp = W.sort((a, b) => pf(b) - pf(a))[0];
      g.over.mvp = mvp;
      this.line(g, 'pog', { p: mvp!.name, c: this.cn(mvp), kda: `${mvp!.k}/${mvp!.d}/${mvp!.a}` });
    },
    // 길을 따라 최대 maxD만큼 걷는다 (trail = 이번 틱에 지나간 점). 목적지가 크게 바뀔 때만 길을 다시 찾는다
    // 스킬 · 효과 기록 시각: v3 교전의 0.25초 틱이면 그 틱이 화면에 그려지는 때 (한 초 안의 스킬이 한꺼번에 그려지지 않게)
    fxT(g: Game) { return g.tt != null ? g.tt + 1 : g.t; },
    walk(this: any, p: MatchPlayer, to: number[], maxD: number = this.SPEED / 10) {
      to = this.clampP(to); maxD = Math.min(maxD, p.budget ?? maxD);
      const trail = p.trail && p.trail.length ? p.trail.slice() : [p.pos];
      const n0 = p.rt ? p.rt.pts.length : 0;
      // 바로 보이면 곧장 간다 (예전 길의 꺾이는 점을 따라가다 목적지를 지나치지 않게). 아니면 목적지가 바뀌었을 때만 길을 다시 찾는다
      if (p.rt && p.rt.safe && n0 && (this.dist(p.rt.to, to) <= 2.5 || (p.rt.t > (Sim.T ?? 0) - 4 && this.dist(p.rt.to, to) <= 8))) { /* 포탑 사거리를 피해 돌아가는 중 (v3: 4초 동안은 목적지가 조금 움직여도 돌아가는 길을 버리지 않는다 — 곧장 → 막힘 → 돌아감을 매초 번갈아 제자리에서 튀던 것) */ }
      else if (Rift.los(p.pos, to)) p.rt = { to, pts: [to] };
      else if (!p.rt || this.dist(p.rt.to, to) > 1.5 || !n0) p.rt = { to, pts: Rift.path(p.pos, to) };
      let left = maxD, cur = p.pos;
      while (left > 0 && p.rt.pts.length) {
        const q = p.rt.pts[0], d = this.dist(cur, q);
        if (d <= left) { trail.push(q); left -= d; cur = q; p.rt.pts.shift(); }
        else { const f = left / d; cur = [cur[0] + (q[0] - cur[0]) * f, cur[1] + (q[1] - cur[1]) * f]; trail.push(cur); left = 0; }
      }
      if (Rift.wall(cur)) { const q = Rift.snap(cur); cur = this.dist(q, p.pos) <= maxD + .5 ? q : p.pos; trail.push(cur); p.rt = null; }   // 모서리를 스치다 벽 칸에 걸치면 길 위로
      p.pos = cur; p.trail = trail; p.budget = (p.budget ?? maxD) - (maxD - left);
    },
  });
};
