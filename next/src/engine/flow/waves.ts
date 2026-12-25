// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — 4단계 1차 옮김: 옛 코드를 그대로 옮기고 덮어쓰기만 합쳤다. 정답지 200판 대조 후 타입을 붙인다 (계획 문서 4단계)
// LM 27 — 미니언 웨이브 · 포탑 (js/matchsim.js 의 Sim 에 붙는다)
// 웨이브: 60초부터 30초마다 라인별로 6마리(세 번째마다 대포, 억제기가 깨진 라인은 슈퍼 미니언). 라인을 따라 걸어가 상대 웨이브와 만나면 서로 깎고,
// 근처 챔피언이 정리 속도를 더한다 (라인 주도권 = 매치업 · 실력 · 전술 · 체력). 죽은 미니언은 근처 챔피언의 CS · 골드가 된다 (없으면 그냥 사라진다).
// 상대 웨이브가 없으면 포탑까지 가서 포탑을 친다.
// 포탑:   사거리(TW_R) 안의 미니언을 먼저 쏜다. 미니언이 없거나, 사거리 안에서 아군 챔피언을 때린 적이 있으면 그 챔피언을 쏜다 (맞을수록 아프다).
// 그래서 챔피언은 자기 웨이브가 포탑에 붙어 있을 때만 들어가고, 아니면 사거리 밖에서 기다린다. 다이브는 유리할 때만 한다.
// 방패는 포탑마다 5장(plateHit. 레거시 · v3는 외곽만 14분까지 — plateCheck), 골드는 근처 선수끼리 + 파괴 때 팀 전체 몫. */
//
// 옮기며 바뀐 것: engine2.js가 g.v2면 바꾸던 prio · csGive · siegeGo를 v3에서 실제로 쓰이는 한 벌로 합쳤다 (v1 갈래는 버림)
//   엔진 객체(Sim) · 맵(Rift) · 전투(Sim3 = C) · 스킬(Kits)은 받아서 쓴다
import type { Pt } from '../types';
import { DMath } from '../../core/dmath';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const wavesPart: any = (env: Dict) => {
  const { Sim, Sim2, Rift, Sim3, Kits } = env, C = Sim3;
  return part({
    LANES3: ['top', 'mid', 'bot'],
    TW_R: 7,          // 포탑 사거리 (맵 %)
    TW_DMG: .11,      // 포탑 한 발 (체력 비율, 초반). 같은 챔피언을 계속 쏘면 발마다 +40% (최대 +120%)
    TW_MIN: .45,      // 포탑이 1초에 잡는 미니언 수
    TW_K: 1.6,          // 챔피언이 포탑에 주는 피해 배율 (검증표의 포탑 수 · 경기 시간에 맞춘 값)
    MIN_V: 2.2,       // 미니언 이동 속도 (맵 % / 초)
    MIN_D: .035,      // 미니언 한 마리가 1초에 상대 웨이브를 깎는 양
    MIN_T: .003,      // 미니언 한 마리가 1초에 포탑을 깎는 양
    MIN_G: 19.5,      // 미니언 한 마리 골드 (근접 21 · 원거리 14 · 대포 60 평균)
    TW_OUT: 2.5, G1: .18, G2: .45, PLATE_G: 120, LH: .78, CSK: { TOP: 1.13, MID: 1.17, BOT: 1.26 } as Record<string, number>, PUSH: 1, DIVE_P: .7,

    wavesInit(g: Game) {
      g.wv = { top: { B: [], R: [] }, mid: { B: [], R: [] }, bot: { B: [], R: [] } };
      g.tw = {}; g.twShots = 0; g.twKills = 0; g.twExec = 0; g.plateN = 0;
      ['B', 'R'].forEach((k) => { g.side[k]!.plate = { top: 5, mid: 5, bot: 5 }; });
    },
    busySet(g: Game) { if (g.busyT === g.t) return g.busy; const b = new Set(); g.fights.forEach((f) => f.mem.forEach((p: MatchPlayer) => b.add(p))); g.busy = b; g.busyT = g.t; return b; },
    // 바론 버프: 바론을 잡을 때 살아 있던 선수만(p.baronUntil), 죽으면 사라진다. 미니언은 버프 가진 선수 근처(12)에 있을 때만 강해진다 (예전에는 팀 전체 상시 — 베타 제보)
    baronOn(g: Game, p: MatchPlayer) { return !p.dead && (p.baronUntil || 0) > g.t; },
    buffed(g: Game, k: string, at: number[]) { return g.pl.some((p: MatchPlayer) => p.side === k && this.baronOn(g, p) && (!at || this.dist(p.pos, at) <= 12)); },
    frontW(g: Game, lane: string, k: string) { const W = g.wv[lane][k]; let b = null; for (const w of W) if (w.n > .05 && (!b || (k === 'B' ? w.s > b.s : w.s < b.s))) b = w; return b; },
    // 그 자리 근처에 있는 side 팀 미니언 무리
    minNear(g: Game, side: string, pos: Pt, r: number) { const out = [], px = pos[0], py = pos[1]; for (const l of this.LANES3) for (const w of g.wv[l][side]) { if (!(w.n > .05)) continue; const x = w.p[0] - px, y = w.p[1] - py; if (Math.sqrt(x * x + y * y) <= r) out.push(w); } return out; },   // Sim.dist와 같은 식을 바로 (자주 불림)

    // ---------- 포탑 ----------
    twList(g: Game, k: string) {
      const c = (g.twc ||= {}); if (c.t !== g.t) { g.twc = { t: g.t }; } else if (c[k]) return c[k];
      const s = g.side[k], out: any = [], nx = Rift.pos(k === 'B' ? 'bN' : 'rN');
      this.LANES3.forEach((l: string) => { for (let i = 0; i < 3; i++) if (s!.thp[l][i] > 0) out.push({ key: k + l + i, side: k, pos: Rift.pos(Rift.TOWER[k][l][i]), lane: l, i, hp: s!.thp[l][i] }); });
      s!.ntp.forEach((h: number, ti: number) => { if (h > 0) out.push({ key: k + 'n' + ti, side: k, pos: Rift.twin(k, ti), nt: ti, hp: h }); });
      return (g.twc[k] = out);
    },
    // 포탑이 미니언을 쏘고 있나 (상대 미니언이 사거리 안에 충분히 있나). 웨이브가 거의 다 죽으면 챔피언은 미리 빠진다
    tanked(g: Game, tw: any) { const st = (g.tw[tw.key] ||= { heat: 0 }); if (st.tkT === g.t) return st.tk; st.tkT = g.t; return (st.tk = this.minNear(g, this.other(tw.side), tw.pos, this.TW_R + .5).reduce((a: number, w: any) => a + w.n, 0) >= 2); },
    // k팀 챔피언이 pos에 서면 포탑에 맞나: 맞는 포탑을 돌려준다
    danger(g: Game, k: string, pos: Pt, pad: number = .6, any: boolean = false) { const R = this.TW_R + pad, px = pos[0], py = pos[1]; for (const tw of this.twList(g, this.other(k))) { const x = px - tw.pos[0], y = py - tw.pos[1]; if (Math.sqrt(x * x + y * y) < R && (any || !this.tanked(g, tw))) return tw; } return null; },   // Sim.dist와 같은 식을 바로 (자주 불림)
    // 목적지가 위험한 포탑 사거리 안이면 사거리 밖(오던 쪽)에서 멈춘다. 다이브 중(p.dive)이면 그대로 들어간다
    // 우물 레이저: 상대 우물 반경 안으로는 다이브 중에도 들어가지 않는다 (예전에는 우물까지 쫓아 들어갔다 — 베타 제보)
    LASER_R: 8,
    offLaser(g: Game, p: MatchPlayer, to: number[]) {
      const f = this.fountain(this.other(p.side)), d = this.dist(to, f);
      if (d >= this.LASER_R) return to;
      const from = d > .5 ? to : p.pos, L = this.dist(from, f) || 1;
      return this.clampP([f[0] + (from[0]! - f[0]) / L * (this.LASER_R + 1), f[1] + (from[1]! - f[1]) / L * (this.LASER_R + 1)]);
    },
    safeTo(g: Game, p: MatchPlayer, to: number[]) {
      to = this.offLaser(g, p, to);
      if (p.dive > g.t) return to;
      const tw = this.danger(g, p.side, to, .6, p.shotT > g.t - 4); if (!tw) return to;   // 방금 포탑에 맞았으면 웨이브가 있어도 빠진다
      const from = this.dist(to, tw.pos) > 1.5 ? to : this.dist(p.pos, tw.pos) > 1 ? p.pos : this.fountain(p.side), d = this.dist(from, tw.pos) || 1;   // 목적지 방향 그대로 사거리 밖으로 민다
      return this.clampP([tw.pos[0] + (from[0] - tw.pos[0]) / d * (this.TW_R + 1.8), tw.pos[1] + (from[1] - tw.pos[1]) / d * (this.TW_R + 1.8)]);
    },
    towers(g: Game, m: number) {
      // 우물 레이저: 그래도 안에 들어간 상대는 크게 맞고 밀려난다
      g.pl.forEach((p: MatchPlayer) => { if (p.dead || p.tpCh) return; const f = this.fountain(this.other(p.side)); if (this.dist(p.pos, f) < this.LASER_R) { p.hp = Math.max(.05, p.hp - .35); p.pos = this.offLaser(g, p, p.pos); p.hold = null; } });
      const base = this.TW_DMG * (m < 8 ? 1 : Math.max(.55, 1 - (m - 8) * .027));   // 레벨 · 아이템이 오를수록 포탑이 덜 아프다
      ['B', 'R'].forEach((k) => {
        const o = this.other(k);
        this.twList(g, k).forEach((tw: any) => {
          const st = (g.tw[tw.key] ||= { heat: 0 });
          const foes = g.pl.filter((p: MatchPlayer) => p.side === o && !p.dead && !p.tpCh && this.dist(p.pos, tw.pos) <= this.TW_R);
          const mins = this.minNear(g, o, tw.pos, this.TW_R + .5);
          if (!foes.length && !mins.length) { st.tg = null; st.heat = 0; return; }
          if (st.tg && !foes.includes(st.tg)) { st.tg = null; st.heat = 0; }
          // 어그로: 사거리 안에서 아군 챔피언을 때린 적 (포탑에 가까운 쪽부터)
          if (!st.tg) { const ag = foes.filter((p: MatchPlayer) => p.hitAt === g.t && p.hitTo && p.hitTo.side === k && this.dist(p.hitTo.pos, tw.pos) <= this.TW_R + 4); if (ag.length) st.tg = ag.sort((x, y) => this.dist(x.pos, tw.pos) - this.dist(y.pos, tw.pos))[0]; }
          if (!st.tg && !mins.length) st.tg = foes.sort((x, y) => (['tank', 'bruiser'].includes(y.kind) ? 1 : 0) - (['tank', 'bruiser'].includes(x.kind) ? 1 : 0) || this.dist(x.pos, tw.pos) - this.dist(y.pos, tw.pos))[0];   // 탱킹 공성: 앞라인이 먼저 맞는다
          st.at = g.t;
          if (st.tg) {
            const v = st.tg; st.to = v; g.twShots++;
            v.hp -= base * (1 + .4 * Math.min(3, st.heat)) * this.KIND[v.kind].take; st.heat++;
            if (v.hp <= 0) {
              const lh = v.lastHit && v.lastHit.side === k && g.t - (v.lastHitT || -99) <= 12 ? v.lastHit : this.alive(g, k).filter((q: MatchPlayer) => this.dist(q.pos, v.pos) <= 14).sort((x: MatchPlayer, y: MatchPlayer) => this.dist(x.pos, v.pos) - this.dist(y.pos, v.pos))[0];
              if (lh) { this.kill(g, lh, v, [], true); g.twKills++; const f = g.fights.find((x) => x.mem.has(v)); if (f) f.kills[k]++; if (g.r() < .6) this.line(g, 'towerKill', { v: v.name }); }
              else this.execute(g, v, k);
              st.tg = null; st.heat = 0;
            } else if (!(v.dive > g.t) || v.hp < (this.V35 ? .45 : .35)) { v.dive = 0; v.noDive = g.t + 15; v.shotT = g.t; v.recall = 0; if (!v.hold || this.danger(g, o, v.hold.to)) this.retreat(g, v, 10); }   // 다이브가 아니면 맞는 즉시 빠진다
          } else {
            const w = mins.sort((x: any, y: any) => this.dist(x.p, tw.pos) - this.dist(y.p, tw.pos))[0], dn = Math.min(w.n, this.TW_MIN / (this.buffed(g, o, w.p) ? 2 : 1) / (w.sup ? 1.5 : 1));
            w.n -= dn; st.heat = 0; st.to = w; this.csGive(g, k, w.p, dn, m, true);
          }
        });
      });
    },
    // 포탑 처형: 근처에 상대가 없는데 포탑에 죽었다 (아무도 골드를 받지 않는다)
    execute(g: Game, v: MatchPlayer, k: string) {
      v.dead = g.t + Math.round(8 + this.min(g) * 1.3); v.d++; v.hp = 0; v.recall = 0; v.jq = []; v.tpCh = null; v.hold = null; v.fled = 0; g.twExec++;
      this.mark(g, k, 'exec', 'tower', `포탑이 ${this.josa(v.name, '을', '를')} 처형`);
    },
    // 방패 규칙 (v3.5, 26.1 패치): 방패가 14분에 떨어지지 않고 2차 · 억제기 포탑에도 있다. 깎인 체력 10 · 25 · 45 · 70 · 100%마다 한 장, 파괴 골드(근처 몫)는 방패에 들어 있다
    //   한 장 값: 바깥 포탑 120 → 11분부터 분마다 10씩 줄어 14분 뒤 80, 안쪽은 120 (합계 600). 예전 시즌(레거시)은 옛 규칙
    PLATE_AT: [.9, .75, .55, .3, 0],
    plateNow(g: Game) { return !!this.V35 && !g.objectives; },
    plateHit(g: Game, k: string, lane: string, st: { i: number; pos: Pt }, was: number, now: number) {
      const n = this.PLATE_AT.filter((h: number) => was > h && now <= h).length; if (!n) return;
      if (st.i === 0) g.side[this.other(k)]!.plate[lane] -= n; g.plateN += n;
      const gold = n * (this.PLATE_G - (st.i === 0 ? 10 * Math.max(0, Math.min(4, Math.floor(this.min(g)) - 10)) : 0)), ps = this.alive(g, k).filter((p: MatchPlayer) => this.dist(p.pos, st.pos) <= 14);
      ps.forEach((p: MatchPlayer) => { p.gold += gold / ps.length; });
      if (ps.length && now > 0 && st.i === 0 && g.r() < .25) this.line(g, 'plate', { p: ps.sort((a: MatchPlayer, b: MatchPlayer) => this.dist(a.pos, st.pos) - this.dist(b.pos, st.pos))[0].name, lane: this.laneKo(lane) });
    },
    // 포탑 방패 · 파괴 골드
    plateCheck(g: Game, k: string, lane: string, st: any) {
      const s = g.side[this.other(k)], m = this.min(g); if (st.i !== 0 || m >= 14) return;
      while (s!.plate[lane] > 0 && s!.thp[lane][0] <= (s!.plate[lane] - 1) * .2 + 1e-9) {
        s!.plate[lane]--; g.plateN++;
        const ps = this.alive(g, k).filter((p: MatchPlayer) => this.dist(p.pos, st.pos) <= 14);
        ps.forEach((p: MatchPlayer) => { p.gold += this.PLATE_G / ps.length; });
        if (ps.length && g.r() < .25) this.line(g, 'plate', { p: ps.sort((a: MatchPlayer, b: MatchPlayer) => this.dist(a.pos, st.pos) - this.dist(b.pos, st.pos))[0].name, lane: this.laneKo(lane) });
      }
    },
    towerGold(g: Game, k: string, st: any) {
      const local = st.kind === 'nexusT' || this.plateNow(g) ? 0 : [250, 300, 250][st.i], ps = this.alive(g, k).filter((p: MatchPlayer) => this.dist(p.pos, st.pos) <= 16);
      ps.forEach((p: MatchPlayer) => { p.gold += local! / ps.length; });
      g.pl.forEach((p: MatchPlayer) => { if (p.side === k) p.gold += 50; });
      this.bounty(g, k, 'tower');   // 뒤진 팀이 포탑을 깨면 오브젝트 현상금
    },
    // 구조물에 들어가는 피해의 시간대 보정 (실제 경기에서 이 시간 전에는 안쪽 구조물이 거의 안 깨진다)
    gate(st: any, m: number) {
      const deep = st.kind === 'inhib' || (st.kind === 'tower' && st.i === 2) || st.kind === 'nexusT' || st.kind === 'nexus';
      if ((deep && m < 14) || ((st.kind === 'nexusT' || st.kind === 'nexus') && m < 21)) return 0;
      const V = this.V35 ? Sim3.GATE35 : Sim3.GATE;   // v3 경기: LCK 실제 포탑 시간대(14분 0.2개 · 20분 3.0개 · 25분 5.3개)에 맞춘 값
      if (this.V35 && st.kind === 'tower' && st.i === 0) return V.o8 + (V.out - V.o8) * Math.max(0, Math.min(1, (m - 8) / 6));   // v3.5: 8분부터 14분까지 서서히 (예전에는 14분에 .4 → 3으로 갑자기 뛰어, 14분 전에 깨지는 포탑이 없었다 — LCK 19%)
      if (V && st.kind === 'tower' && st.i === 0) return m < 14 ? V.o14 : V.out;
      if (V && st.kind === 'tower' && st.i === 1 && m >= 14 && m < 25) return V.in25;   // 2차 포탑 25분 전 (LCK 20분 3.0개 · 25분 5.3개)
      return st.kind === 'tower' && st.i === 1 && m < 14 ? .6 : deep && m < 23 ? this.G1 : deep && m < 28 ? (this.V35 ? .8 : this.G2) : st.kind === 'tower' && st.i === 0 && m >= 14 ? this.TW_OUT : 1;   // 방패가 떨어진 외곽 포탑은 무르다
    },
    // 챔피언 한 명이 1초에 구조물에 주는 피해
    ctOf(p: MatchPlayer, m: number) { return (m < 14 ? .009 + .0006 * m : .016 + (m - 14) * .0008) * (({ adc: 1.35, mage: .95, arti: .95, bruiser: 1, dive: 1, tank: .75, ench: .5 }) as Dict)[p.kind]; },
    // 공성 (매초): 구조물 옆에 붙은 챔피언이 친다. 미니언 없이 치면 포탑이 단단하다 (백도어 방지)
    // 포탑 탱킹 공성: 우리 미니언이 없어도 (18분 이후) 인원이 2명 이상 많거나 · 지키는 상대가 없거나 · 바론 버프가 있으면 들어가서 친다.
    //   탱커 · 브루저가 앞장서고(포탑이 먼저 노린다) 체력이 빠지면 물러난다. 예전에는 미니언이 없으면 사거리에 아예 안 들어가서
    //   쌍둥이 포탑 앞에서 미니언만 기다리다 역다이브를 맞았다 (베타 피드백)
    // 라인별 포탑 피해 보정: 바깥 포탑(20분 전) 바텀 1.15 · 탑 1 · 미드 0.7, 2차 포탑(26분 전) 바텀 1.1 · 탑 1.05 · 미드 0.85
    laneK(st: any, lane: string, m: number) { if (st.kind !== 'tower') return 1; if (st.i === 0 && m < 20) return (({ bot: 1.15, top: 1, mid: .7 }) as Dict)[lane] || 1; if (st.i === 1 && m < 26) return (({ bot: 1.1, top: 1.05, mid: .85 }) as Dict)[lane] || 1; return 1; },
    // ---------- 협곡의 전령 ----------
    // 잡은 팀이 상대 포탑 근처 라인에 가면 전령을 깐다(해설: 깔았다) → 라인을 따라 걸어가 포탑에 돌진 (바깥 · 2차 포탑 체력 35%, 그 안쪽 20%).
    //   지키는 선수가 붙으면 전령이 깎이다 쓰러질 수 있다. 들고만 있다가 시간이 다 돼 가면 가까운 라인에 깐다
    HU_SPD: 1.1,
    heraldTick(g: Game, m: number) {
      const H = (g.hu ||= {});
      for (const k of ['B', 'R']) {
        const sd = g.side[k], o = this.other(k);
        if (!H[k] && sd!.heraldReady > g.t) {
          const ps = this.alive(g, k).filter((p: MatchPlayer) => !p.recall && !p.tpCh);
          let pick = null;
          const lanes = sd!.heraldLane && sd!.heraldReady - g.t > 100 ? [sd!.heraldLane] : this.LANES3;   // 처음 50초는 해설이 말한 그 라인에 깐다
          for (const p of ps) for (const l of lanes) { const st = this.structOf(g, o, l); if (st.kind === 'tower' && this.dist(p.pos, st.pos) < 26 && this.distLane(p.pos, l) < 7 && (!pick || this.dist(p.pos, st.pos) < pick.d)) pick = { p, l, d: this.dist(p.pos, st.pos) }; }
          if (!pick && sd!.heraldReady - g.t < 15 && ps.length) { const p = ps[0], l = this.LANES3.slice().sort((a: any, b: any) => this.distLane(p.pos, a) - this.distLane(p.pos, b))[0]; pick = { p, l }; }
          if (pick) {
            sd!.heraldReady = 0;
            H[k] = { lane: pick.l, pos: [...pick.p.pos], hp: 1, t0: g.t };
            this.line(g, 'heraldDrop', { t: sd!.t.short, p: pick.p.name, lane: this.laneKo(pick.l) });
            g.fx.push({ type: 'herald', side: k, at: [...pick.p.pos], t: g.t, dur: 3 });
          }
          continue;
        }
        const h = H[k]; if (!h) continue;
        const st = this.structOf(g, o, h.lane);
        if (!st || st.kind === 'nexus' || g.t - h.t0 > 90) { delete H[k]; continue; }
        const d = this.dist(h.pos, st.pos);
        // 지키는 선수가 붙으면 깎인다
        const def = this.near(g, o, h.pos, 7).filter((p: MatchPlayer) => !p.recall); h.hp -= def.length * .05;
        if (h.hp <= 0) { delete H[k]; this.line(g, 'heraldDown', { t: g.side[o]!.t.short, lane: this.laneKo(h.lane) }); continue; }
        if (d <= 3.5) {
          delete H[k];
          this.hit(g, k, h.lane, st, st.kind === 'tower' && st.i <= 1 ? .35 : .2);
          this.line(g, 'heraldCharge', { t: sd!.t.short, lane: this.laneKo(h.lane) });
          g.fx.push({ type: 'fight', side: k, at: [...st.pos], t: g.t, dur: 2 });
          continue;
        }
        const step = Math.min(d - 3, this.HU_SPD), q = Rift.path ? null : null;
        h.pos = [h.pos[0] + (st.pos[0] - h.pos[0]) / d * step, h.pos[1] + (st.pos[1] - h.pos[1]) / d * step];
      }
    },
    // 억제기 재생성: 깨진 뒤 5분이면 다시 선다 (실제 게임과 같다). 예전에는 다시 서지 않아 슈퍼 미니언이 끝까지 나왔고,
    //   양 팀이 본진에 없어도 미니언이 넥서스를 끝내는 경기가 10~20%였다 (베타 제보)
    INHIB_RE: 300,
    inhibTick(g: Game) {
      if (g.t % 5) return;
      ['B', 'R'].forEach((o) => { const s = g.side[o]; s!.ire ||= {};
        this.LANES3.forEach((l: string) => {
          if (s!.ihp[l] > 0) return;
          s!.ire[l] ??= g.t + this.INHIB_RE;
          if (g.t < s!.ire[l]) return;
          s!.ihp[l] = 1; s!.inhib[l] = 1; delete s!.ire[l];
          if (g.r() < .5) this.line(g, 'inhibUp', { t: s!.t.short, lane: this.laneKo(l) });
        }); });
    },
    BARON_SIEGE3: 1.5,
    BARON_SIEGE35: 2.5,   // v3.5: 바론 뒤 3분 동안 포탑 1.9개 → LCK 3.0개 쪽으로
    CLOSE35: 6, LATE35: 4,   // v3.5: 앞선 팀이 25분부터 더 빨리 끝낸다 (경기 시간 38분 → 실제 LCK 32.6분 쪽으로)
    NEXUS3: 1.8,   // v3: 쌍둥이 포탑 · 넥서스 공성 배율. 1이면 한타 대승(상대 4명 이상 사망) 뒤 끝내는 비율 .42 · 50분 넘는 경기 10% → 1.8에서 .73 · 90% 44분 (LCK 40분)
    siegeTick(g: Game, m: number) {
      const busy = this.busySet(g), seen = new Set();
      const order = ['B', 'R'].flatMap((k) => this.LANES3.map((lane: string) => [k, lane, this.structOf(g, this.other(k), lane)])).sort((x: any, y: any) => (/nexus/.test(y[2].kind) ? 1 : 0) - (/nexus/.test(x[2].kind) ? 1 : 0));
      for (const [k, lane, st] of order) {
        if (g.over) return;
        const key = k + st.kind + (st.i ?? '') + (/nexus/.test(st.kind) ? '' : lane); if (seen.has(key)) continue; seen.add(key);
        const shoot = st.kind === 'tower' || st.kind === 'nexusT', bare0 = shoot && !this.minNear(g, k, st.pos, this.TW_R + .5).length;
        const forced = bare0 && this.siegeGo(g, m, k, st);
        // 우리 미니언이 포탑을 받아 주고 있으면 사거리 안(8)에 선 챔피언도 같이 친다. 예전에는 6.5라 웨이브 뒤에 선 라이너가 경계 밖에서 구경만 했다 (미니언이 붙어 있고 2명 이상 근처일 때 67%가 안 쳤다 — 베타 피드백)
        // 넥서스는 싸우는 중이어도 친다: 수비가 바로 옆 우물에서 계속 살아나, 한 명만 붙어도 공격 쪽 모두가 넥서스를 못 쳤다
        const free = this.V35 && st.kind === 'nexus';
        const atk = this.alive(g, k).filter((p: MatchPlayer) => !p.recall && !p.tpCh && (free || !busy.has(p)) && this.dist(p.pos, st.pos) <= (shoot && !bare0 ? 8 : 6.5)); if (!atk.length) continue;
        const bare = bare0 && !forced;   // 탱킹 공성 중이면 미니언 없이도 제대로 친다
        // v3.5: 본진 건물 앞에 수비가 버티고 있으면 빨리 끝내기 배율(NEXUS3 · CLOSE35 · LATE35)을 수비 비율만큼 뺀다 — 다섯이 막고 있는데 넥서스가 몇 초 만에 녹던 것
        const hold = this.V35 && (st.kind !== 'tower' || st.i === 2) ? Math.min(1, this.alive(g, this.other(k)).filter((q: MatchPlayer) => !q.recall && !q.tpCh && !q.fled && this.dist(q.pos, st.pos) <= 12).length / atk.length) : 0, fast = (v: number) => 1 + (v - 1) * (1 - hold);
        const dmg = atk.reduce((a: number, p: MatchPlayer) => a + this.ctOf(p, m) * (this.dist(p.pos, st.pos) <= 6.5 ? 1 : .5), 0) * (st.kind === 'nexus' ? 1.4 : 1) * fast(/nexus/.test(st.kind) ? this.NEXUS3 : 1) * (bare ? .4 : 1) * (this.buffed(g, k, st.pos) ? Math.max(this.gate(st, m), .8) * (this.V35 ? this.BARON_SIEGE35 : this.BARON_SIEGE3) : this.gate(st, m)) * this.TW_K * fast(1 + Math.max(0, Math.min(1, (this.lead(g, k) - 6000) / 8000)) * (this.V35 ? this.CLOSE35 : this.CLOSE)) * fast(this.V35 && m >= 25 ? this.LATE35 : 1);
        // v3: 바론 버프를 든 공성은 시간 보정(G1 · G2)을 받지 않고 1.5배 — 바론을 잡고도 억제기를 못 깨 경기당 바론 1.9개 · 40분 넘는 경기가 많았다 (LCK 1.2개)
        // 공허 유충: 한 마리당 포탑 피해 +5% (최대 +15%), 전령: 잡은 뒤 처음 닿은 바깥 · 2차 포탑에 돌진 (포탑 체력 30%)
        const sd = g.side[k], grub = st.kind === 'tower' ? 1 + Math.min(3, sd!.grubs || 0) * .05 : 1;
        // 20분 전 라인별 포탑 피해: 바텀 듀오 압박 1.2 · 탑 1 · 미드 0.75 (미드는 라인이 짧아 미니언이 포탑에 먼저 닿아, 첫 포탑 대부분이 미드였다 — 실제는 바텀이 가장 많다)
        const laneK = this.laneK(st, lane, m);
        if (dmg > 0) { atk.forEach((p: MatchPlayer) => { p.hitTw = g.t; p.hitTwAt = st.pos; }); this.hit(g, k, lane, st, dmg * grub * laneK); }
      }
    },
    inLane(p: MatchPlayer) { return p.role !== 'JGL' && this.distLane(p.pos, this.laneNow(p._g, p)) < 8; },
    // 라인전이 끝났나: 14분, 또는 (v3.5) 그 라인의 바깥 포탑이 어느 쪽이든 먼저 깨졌을 때 — 예전에는 모든 라인이 14분에 한꺼번에 끝났다
    laneOver(g: Game, lane: string) { return this.min(g) >= 14 || (!!this.V35 && (g.side.B!.thp[lane][0] <= 0 || g.side.R!.thp[lane][0] <= 0)); },
    // 지금 맡은 라인 (v3.5): 바텀 라인전이 끝나면 바텀 듀오가 미드로 가고, 탑 · 미드가 양쪽 사이드를 나눠 맡는다 (탑이 어느 쪽인지는 lanePlan). 1-3-1은 원딜이 사이드를 맡으므로 그대로
    //   유충 스왑 중(side.swap.on)에는 바텀 듀오 ↔ 탑
    laneNow(g: Game, p: MatchPlayer) {
      const l = this.LANE_OF[p.role], s = g.side[p.side]!; if (!this.V35 || !l) return l;
      if (s.swap && s.swap.on) return l === 'bot' ? 'top' : l === 'top' ? 'bot' : l;
      if (s.ins.setup === '131' || !(g.t >= g.rotT || g.side.B!.thp.bot[0] <= 0 || g.side.R!.thp.bot[0] <= 0)) return l;
      return l === 'bot' ? 'mid' : (l === 'top') === (s.topAt === 'bot') ? 'bot' : 'top';
    },
    // 상대가 유충 스왑으로 올려 보낸 바텀 듀오를 혼자 상대하는 탑: 웨이브에 잘 못 다가간다 (이게 없으면 혼자서도 웨이브를 다 지워, 듀오가 포탑을 칠 틈이 없었다)
    //   스왑한 팀의 탑은 준비하고 내려가 포탑 밑에서 받으므로 그대로 (LCK 스왑 팀이 얻은 탑 방패 · 잃은 바텀 방패 모두 1.04장)
    alone(g: Game, p: MatchPlayer) { const on = (k: string) => !!(g.side[k]!.swap && g.side[k]!.swap.on); return p.role === 'TOP' && on(this.other(p.side)) && !on(p.side) && g.pl.some((q: MatchPlayer) => q.side !== p.side && q.role === 'BOT' && !q.dead && !q.recall && this.dist(q.pos, p.pos) < 16); },
    // 챔피언이 1초에 정리하는 미니언 수
    pushRate(g: Game, p: MatchPlayer, m: number) {
      // 챔피언 차이는 Kits.clearOf(챔피언별 계수)가 맡는다. 여기서는 원딜이 초반엔 약하고 아이템이 붙으면 세지는 시간 흐름만 (예전: 유형별 고정값 메이지 1.2 · 탱커 .85 …)
      const kf = p.kind === 'adc' ? (m < 10 ? .88 : 1.08) : 1;
      return Math.min(.7, .08 + .017 * m) * kf * (this.alone(g, p) ? this.SWAP35.alone : 1) * (typeof Kits !== 'undefined' ? (m < 14 ? 1 + (Kits.clearOf(p.c, m) - 1) * .5 : Kits.clearOf(p.c, m)) : 1) * this.PUSH * (p.role === 'SUP' ? .3 : p.role === 'JGL' ? .6 : 1) * (m < 14 && this.inLane(p) ? 1 + this.prio(g, p, m) * (this.cur3 ? .3 : 1) : 1);   // v3: 주도권이 라인 정리 속도에 주는 몫 절반 (14분 CS 차이 탑 37 · 원딜 33, 프로는 10~15)
    },
    waves(g: Game, m: number) {
      const busy = this.busySet(g), ok = (p: MatchPlayer) => !p.recall && !p.tpCh && !busy.has(p);
      if (g.t >= 60 && (g.t - 60) % 30 === 0) {
        const n = (g.t - 60) / 30, cannon = m < 15 ? n % 3 === 2 : m < 25 ? n % 2 === 1 : true;
        this.LANES3.forEach((l: string) => ['B', 'R'].forEach((k) => { const sup = g.side[this.other(k)]!.ihp[l] <= 0, s = k === 'B' ? .02 : .98; g.wv[l][k].push({ s, n: 6 + (sup ? 4 : cannon ? 1.5 : 0), sup, p: Rift.lane(l, s) }); }));
      }
      this.LANES3.forEach((lane: string) => {
        const L = Rift.L[lane].len, W = g.wv[lane], dv = this.MIN_V / L, gap = 1.6 / L, stop = 2.5 / L;
        if (!W.B.length && !W.R.length) return;
        const lim = { B: Rift.proj(lane, this.structOf(g, 'R', lane).pos).s - stop, R: Rift.proj(lane, this.structOf(g, 'B', lane).pos).s + stop };
        W.B.forEach((w: any) => { w.pp = w.p; }); W.R.forEach((w: any) => { w.pp = w.p; });
        // 이동: 상대 맨 앞 무리나 상대 구조물 앞에서 멈춘다 (어느 쪽이 먼저 움직일지는 번갈아)
        const move = (k: string) => {
          const e = this.frontW(g, lane, this.other(k));
          if (k === 'B') { const cap = Math.min(lim.B, e ? e.s - gap : 9); W.B.forEach((w: any) => { if (w.s < cap) w.s = Math.min(cap, w.s + dv); }); }
          else { const cap = Math.max(lim.R, e ? e.s + gap : -9); W.R.forEach((w: any) => { if (w.s > cap) w.s = Math.max(cap, w.s - dv); }); }
        };
        (g.t % 2 ? ['B', 'R'] : ['R', 'B']).forEach(move);
        // 뒤따라온 무리는 앞 무리에 합쳐진다
        ['B', 'R'].forEach((k) => { const f = this.frontW(g, lane, k); if (!f) return; W[k] = W[k].filter((w: any) => { if (w === f || Math.abs(w.s - f.s) > .9 / L) return true; f.n += w.n; f.sup = f.sup || w.sup; return false; }); });
        W.B.forEach((w: any) => { w.p = Rift.lane(lane, w.s); }); W.R.forEach((w: any) => { w.p = Rift.lane(lane, w.s); });
        const a = this.frontW(g, lane, 'B'), b = this.frontW(g, lane, 'R'), met = a && b && b.s - a.s <= gap * 1.05;
        const pow = (w: any, k: string) => w.n * (w.sup ? 1.4 : 1) * (this.buffed(g, k, w.p) ? 1.5 : 1), loss = { B: 0, R: 0 };
        if (met) { loss.R += pow(a, 'B') * this.MIN_D / (this.buffed(g, 'R', b.p) ? 2 : 1); loss.B += pow(b, 'R') * this.MIN_D / (this.buffed(g, 'B', a.p) ? 2 : 1); }
        // 챔피언의 라인 정리 (상대 맨 앞 무리 근처에 있을 때)
        [['B', b], ['R', a]].forEach(([k, w]) => { if (!w) return; let c = 0; this.alive(g, k).forEach((p: MatchPlayer) => { if (ok(p) && this.dist(p.pos, w.p) <= 9) c += this.pushRate(g, p, m); }); (loss as Dict)[this.other(k)] += c / (w.sup ? 1.5 : 1) / (this.buffed(g, this.other(k), w.p) ? 2 : 1); });   // 슈퍼 미니언 · 바론 미니언은 잘 안 죽는다
        [['B', a], ['R', b]].forEach(([k, w]) => { if (!w || !(loss as Dict)[k]) return; const dn = Math.min(w.n, (loss as Dict)[k]); w.n -= dn; this.csGive(g, this.other(k), w.p, dn, m, false); });
        // 막는 웨이브가 없으면 구조물을 친다
        if (!met) [['B', a], ['R', b]].forEach(([k, w]) => {
          if (!w || w.n <= .05 || g.over || Math.abs(w.s - (lim as Dict)[k]) > .3 / L) return;
          const st = this.structOf(g, this.other(k), lane), dmg = pow(w, k) * this.MIN_T * this.gate(st, m) * this.laneK(st, lane, m);   // 미드는 라인이 짧아 웨이브가 포탑에 더 자주 닿는다 (첫 포탑 대부분이 미드였다)
          if (dmg > 0) this.hit(g, k, lane, st, dmg);
        });
        W.B = W.B.filter((w: any) => w.n > .05); W.R = W.R.filter((w: any) => w.n > .05);
      });
    },
    // k팀 라이너가 설 자리의 기준 (라인 위 s). 우리 웨이브 머리보다 뒤에 서지 않고, 상대 웨이브 머리를 넘어가지 않는다 — 그 사이에서는 서 있던 자리를 지킨다.
    // 그래서 우리 웨이브가 앞서 나가면 따라가고, 상대 웨이브가 밀려오면 그 앞에서 물러난다 (웨이브가 죽을 때마다 앞뒤로 뛰지 않는다). 살아 있는 맨 앞 구조물 사이로 제한
    laneS(g: Game, k: string, lane: string) {
      const L = Rift.L[lane].len, own = this.frontW(g, lane, k), e = this.frontW(g, lane, this.other(k)), sg = k === 'B' ? 1 : -1, mem = (g.wf ||= {});
      let f = mem[lane + k] ?? .5;
      // 두 웨이브가 아직 안 만났으면 만날 자리(가운데)로 조금씩 옮겨 간다 — 예전 교전 자리에 멍하니 서 있지 않게 (1초에 한 번)
      if (own && e && mem[lane + k + 't'] !== g.t && (e.s - own.s) * sg > 2 / L) { mem[lane + k + 't'] = g.t; f += ((own.s + e.s) / 2 - f) * .25; }
      if (e && (f - (e.s - sg * 1.6 / L)) * sg > 0) f = e.s - sg * 1.6 / L;
      if (own && (own.s - f) * sg > 0) f = own.s;
      const hi = Rift.proj(lane, this.structOf(g, 'R', lane).pos).s - .02, lo = Rift.proj(lane, this.structOf(g, 'B', lane).pos).s + .02;
      f = Math.max(Math.max(.12, lo), Math.min(Math.min(.88, hi), f)); mem[lane + k] = f; return f;
    },

    // ---------- v3 한 벌로 합친 것 (옛 waves.js 기본 → engine2.js가 g.v2면 바꾸던 것) ----------
    // 라인 주도권 = 기본값 + 사거리 차이 · 라인전 능력치 (옛 engine2 prioAdj)
    prio(g: Game, p: MatchPlayer, m: number) { return ((g: Game, p: MatchPlayer, m: number, v: number) => {
      if (p.role === 'JGL') return v;
      const key = p.role === 'SUP' ? 'BOT' : p.role, me = p.role === 'SUP' ? (g.pl.find((q: MatchPlayer) => q.side === p.side && q.role === 'BOT') || p) : p, o = g.pl.find((q: MatchPlayer) => q.side !== p.side && q.role === key);
      if (this.V35 && o && this.laneNow(g, me) !== this.laneNow(g, o)) return key === 'BOT' ? .3 : key === 'TOP' ? -.3 : 0;   // 맞상대가 다른 라인에 있다 (유충 스왑: 바텀 듀오 대 탑 혼자)
      if (!o || Math.abs(v) >= .5) return v;
      return Math.max(-.5, Math.min(.5, v + (me.rng - o.rng) * .04 + (C.A(me, 'laning') - C.A(o, 'laning')) * .12));
    })(g, p, m, ((g: Game, p: MatchPlayer, m: number) => {
      if (p.role === 'JGL') return 0;
      if (p.prC && g.t - p.prC.t < 5) return p.prC.v;
      const key = p.role === 'SUP' ? 'BOT' : p.role, me = p.role === 'SUP' ? (g.pl.find((q: MatchPlayer) => q.side === p.side && q.role === 'BOT') || p) : p, o = g.pl.find((q: MatchPlayer) => q.side !== p.side && q.role === key), lane = this.laneNow(g, me);
      const here = (q: MatchPlayer) => !q.dead && !q.recall && this.distLane(q.pos, lane) < 8, tv = (q: MatchPlayer) => q.tac === 'press' ? .2 : ['hold', 'safe', 'farm'].includes(q.tac) ? -.2 : 0;
      const v = !o ? 0 : !here(o) || this.dist(o.pos, me.pos) > 25 ? .5 : !here(me) ? -.5 : Math.max(-.5, Math.min(.5, (me.mu.wr - .5) * 2 + (this.ppow(me, m) - this.ppow(o, m)) / 30 + tv(me) - tv(o) + (me.hp - o.hp) * .4));
      p.prC = { t: g.t, v }; return v;
    })(g, p, m)); },
    // 막타: 미니언이 죽으면 근처(10) 챔피언이 친다. 주도권이 밀리거나 체력이 낮아 상대 곁에 못 서면 덜 먹는다 · 성장 능력치 (옛 engine2.js csGive)
    csGive(g: Game, k: string, at: number[], dn: number, m: number, tower: boolean) {
      const S = this; if (dn <= 0) return;
      S.minionXp(g, k, at, dn, m);
      const busy = S.busySet(g), ps = S.alive(g, k).filter((p: MatchPlayer) => !p.recall && !p.tpCh && !busy.has(p) && S.dist(p.pos, at) <= 10); if (!ps.length) return;
      const main = ps.filter((p: MatchPlayer) => p.role !== 'SUP'), L = main.length ? main : ps, gold = S.MIN_G + m * .25;
      L.forEach((p: MatchPlayer) => {
        const pr = m < 14 && S.inLane(p) ? S.prio(g, p, m) : 0;
        const zoned = m < 14 && p.hp < .4 && g.pl.some((q: MatchPlayer) => q.side !== k && !q.dead && q.role !== 'JGL' && S.dist(q.pos, p.pos) < 7);
        // v3: 실력 차 절반 · 포탑 밑 .9 · 주도권 패널티 .6→.3 — 14분 CS 차이 라인당 26 (같은 라인 시간 · 같은 미니언 수인데 막타율 .83 vs .68, LCK ~12)
        const lh = Math.min(.97, (S.LH + (p.ovr - 75) * .003 + C.A(p, 'farming') * .025) * ((p.fx || {}).cs || 1) * (['farm', 'safe', 'hold'].includes(p.tac) ? 1.05 : 1) * (tower ? .9 + C.A(p, 'farming') * .05 : 1) * (1 + Math.min(0, pr) * .3) * (zoned ? .8 : 1)) * (p.role === 'SUP' ? .5 : 1);
        const c = dn / L.length; p.gold += c * lh * gold; p.cs += c * (p.role === 'SUP' ? lh : Math.min(.97, lh * (S.CSK[p.role] || 1)));   // 골드는 그대로, 막타 수만 실제 프로에 맞춘다 (분당 원딜 7.3 · 탑 7.1로 원딜이 탑과 같던 것 — LCK 원딜 약 9 · 미드 8.5 · 탑 8)
      });
    },
    // 공성 (미니언 없이 포탑을 칠지): 포탑 피해를 넣은 예측으로. 본진 앞은 오래 기다리면 문턱이 내려가고, 90초가 지나도 못 들어가면 빠진다 (옛 engine2.js siegeGo)
    siegeGo(g: Game, m: number, k: string, st: any) {
      const S = this;
      if (m < 14 || !['tower', 'nexusT', 'inhib', 'nexus'].includes(st.kind)) return false;
      if (S.objUp(g, 'baron') && S.baronCall(g, k) && !/nexus/.test(st.kind)) return false;
      const o = S.other(k), nx = /nexus/.test(st.kind), W = (g.nxW ||= {});
      const hpMin = g.pl.filter((q: MatchPlayer) => q.side === o && q.dead).length >= 3 ? .15 : .35;   // v3: 상대가 셋 이상 죽어 있으면 다친 채로도 민다 (한타 대승 뒤 체력 35% 아래라 공성에서 빠져 60초 동안 쌍둥이 포탑 하나만 깨던 것)
      const atk = S.alive(g, k).filter((p: MatchPlayer) => !p.recall && !p.tpCh && S.dist(p.pos, st.pos) <= (nx ? 16 : 14) && p.hp > hpMin), def = S.alive(g, o).filter((p: MatchPlayer) => !p.recall && S.dist(p.pos, st.pos) <= 16);
      if (nx) { if (!W[k] || g.t - W[k].last > 15) W[k] = { t0: g.t }; W[k].last = g.t; }
      const wait = nx ? g.t - W[k].t0 : 0;
      const giveUp = () => { W[k] = { t0: g.t, last: 0, give: g.t + 60 }; S.alive(g, k).filter((p: MatchPlayer) => S.dist(p.pos, st.pos) <= 30).forEach((p: MatchPlayer) => S.retreat(g, p, 24)); };
      if (atk.length < 2) return false;
      // v3.5: 라인 포탑은 상대가 둘 이상 죽고 수비가 없을 때만 미니언 없이 친다. 아니면 웨이브를 기다린다 (예전에는 이길 것 같으면 그냥 몸으로 들어가 '포탑에 꼬라박는다' — 피드백)
      if (S.V35 && st.kind === 'tower' && !Sim2.closing(g, k) && (def.length || atk.length < 3 || g.pl.filter((q: MatchPlayer) => q.side === o && q.dead).length < 2)) return false;
      const tanked = S.minNear(g, k, st.pos, S.TW_R + .5).reduce((a: any, w: any) => a + w.n, 0) >= 2;
      const tw = (tanked ? .25 : .75) * (st.kind === 'nexusT' || st.i >= 1 ? 1.15 : 1);
      const pw = C.pWin(g, atk, def, -tw), ag = (({ safe: .05, norm: 0, aggr: -.05 }) as Dict)[g.side[k]!.ins.aggr] || 0;
      const need = (nx ? .55 : .62) - (nx && wait >= 40 ? .08 : 0) - (g.side[k]!.ct && g.side[k]!.ct.traits.has('macro-god') ? .04 : 0) + ag - atk.reduce((a: number, p: MatchPlayer) => a + C.A(p, 'objective'), 0) / atk.length * .04;
      const go = pw >= need || (!def.length && atk.length >= 3);
      if (!go) { if (nx && (wait >= 90 || (wait >= 15 && pw < .25))) giveUp(); return false; }
      const front = ['tank', 'bruiser', 'dive'];
      atk.forEach((p: MatchPlayer) => { const d = S.dist(p.pos, st.pos) || 1, r = front.includes(p.kind) ? 2.2 : 4.6; p.dive = g.t + 2; p.hold = { to: S.clampP([st.pos[0] + (p.pos[0] - st.pos[0]) / d * r, st.pos[1] + (p.pos[1] - st.pos[1]) / d * r]), until: g.t + 2 }; });
      if (!g.siegeSaid || g.t - g.siegeSaid > 60) { g.siegeSaid = g.t; if (g.r() < .6) S.line(g, 'siegeDive', { t: g.side[k]!.t.short }); }
      return true;
    },
  });
};
