// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — core.ts에서 나눈 구역 (4단계 정리). 속성 순서는 core.ts의 corePart이 정한다
import type { DraftState } from '../../../draft/types';
import { DMath } from '../../../core/dmath';
import { part } from '../../types';
import type { Game, MatchPlayer, Fight, Dict, Pt } from '../../types';

export const v3Part = (env: Dict) => {
  const { Sim, Sim2, Sim3, Rift, Vision, JunglePet, Spells, Kits, Skills, Patch, CStats, Draft, Stats, Coach, Style, Player, Cond, Lines, Rivalry, Schedule, Season, Traits, Mastery, Champions } = env;
  return part({

    // ---------- v3 한 벌 (여러 파일이 겹겹이 덮던 것을 한 곳에) ----------
    //   create: 패치 덮어쓰기(patch.js) → 기본 → 와드(vision.js) → 소환사 주문(spells.js) → v2 · v3 준비(engine2.js)
    create(S: DraftState, n: number) {
      try { Patch.overlay(); } catch (e) { console.warn('[patch]', e); }
      const g = ((S: DraftState, gameNo: number) => {
      this.T = 0;   // 전역 경기 시각: 직전 경기 끝 시각이 남아 있으면 올인 · 유체화 판단이 달라져, 같은 밴픽도 결과가 바뀌었음 (온라인 대련 결과 불일치 원인, 2026-12-10)
      Rift.init();
      const r = this.rng(S.id + ':sim'), g = { t: 0, r, tr: this.rng(S.id + ':talk'), S, over: null, feed: [], comm: [], ev: [], kills: [], fx: [], calm: 0 } as unknown as Game;
      if (S.tone0) g.tone = S.tone0; // 서버 다시 돌리기: 브라우저가 남긴 분위기 값을 그대로 씀 (브라우저에는 없음)
      g.side = {};
      ['B', 'R'].forEach((k) => {
        const t = Draft.side(S, k), co = Draft.coach(t), picks = S.picks[k];
        let syn = 0; picks!.forEach((a, i: number) => picks!.slice(i + 1).forEach((b) => { const q = Stats.synergy(a.role, a.c, b.role, b.c); if (q) syn += q.wr - .5; }));
        g.side[k] = { k, t, coach: Coach.tacticFor(t, S.series && S.series.key, S.series && S.series.bo), ct: Coach.team(t), kills: 0,   // 전술 능력치 (js/coaches.js)
          syn, fit: Draft.fitTotal(S, k) || 50, form: (r() - .5) * 2,   // 그날의 작은 흔들림. 선수 컨디션 · 팀합 · 소통은 js/condition.js
          tac: (S.tactics[k] || {}).team || 'bal', comp: Style.comp(picks!.map((x) => x.c)),
          towers: { top: 3, mid: 3, bot: 3 }, inhib: { top: 1, mid: 1, bot: 1 }, nexusT: 2, down: 0,
          thp: { top: [1, 1, 1], mid: [1, 1, 1], bot: [1, 1, 1] }, ihp: { top: 1, mid: 1, bot: 1 }, ntp: [1, 1], nxhp: 1,
          drag: [], grubs: 0, herald: 0, baron: 0, baronUntil: 0, push: null, reset: -999, jstart: r() < .5 ? 'top' : 'bot', ins: Draft.insOf(S.tactics[k]) };
        // 공략 라인: 팀 지시, 없으면 라커룸에서 정한 것
        const pl = (k === S.us ? (S.series || {}).plan : S.us ? (S.series || {}).oppPlan : null) || {};
        g.side[k].focus = g.side[k].ins.focus !== 'none' ? g.side[k].ins.focus : pl.focus || null;
      });
      g.pl = [];
      ['B', 'R'].forEach((k) => S.picks[k]!.slice().sort((a, b) => G.ROLES.indexOf(a.role) - G.ROLES.indexOf(b.role)).forEach((x) => {
        const hit = x.pid && Player.find(x.pid), p = hit ? hit.p : { id: 'x' + x.role, name: '공석', ovr: 55 }, boost = ((S.series && S.series.boost) || {})[p.id] || 0;   // 라커룸에서 들은 말 (다음 세트만)
        const ms = Draft.mast(p, x.c);
        g.pl.push({ side: k, role: x.role, c: x.c, p, name: p.name, ovr: (p.ovr || 60) + boost + (hit ? Cond.ovr(p) : 0), patch: typeof Patch !== 'undefined' ? (Patch.pow ? Patch.pow(x.c, x.role) : Patch.adj(x.c)) : 0, m: ms.m, sig: ms.sig, meta: Draft.meta(x.c), st: Style.of(x.c), curve: Stats.curve(x.c),
          k: 0, d: 0, a: 0, cs: 0, gold: 500, spent: 0, inv: [], wards: 0, trinket: null, build: Stats.build(x.c, x.role),
          tp: x.role === 'TOP' || (x.role !== 'JGL' && x.role !== 'SUP' && Stats.tp(x.c)), tpReady: 0, lvl: 1, hp: 1, dead: 0, pos: [...this.fountain(k)] as Pt, trail: null, warp: 0,
          recall: 0, lastBack: 0, jq: [], cleared: false, roam: 0, roamTo: null, off: [this.OFF[x.role][0] * (k === 'B' ? 1 : -1) + (r() - .5), this.OFF[x.role][1] * (k === 'B' ? 1 : -1) + (r() - .5)], goal: null, hold: null, tpCh: null, tac: ((S.tactics[k] || {}).roles || {})[x.role] });
      }));
      ['B', 'R'].forEach((k) => { g.side[k]!.team = Cond.team(g.side[k]!.t, g.pl.filter((p: MatchPlayer) => p.side === k && !String(p.p.id).startsWith('x')).map((p: MatchPlayer) => p.p)); });   // 팀합 + 소통
      g.pl.forEach((p: MatchPlayer) => { const o = g.pl.find((q: MatchPlayer) => q.side !== p.side && q.role === p.role); p.mu = o ? Stats.matchup(p.role, p.c, o.c) : { wr: .5, gd: 0, g: 0 }; });
      this.traitsIn(g, S);
      // 사거리 · 이동 속도 · 마나: 챔피언별 실제 스탯 (js/champstats.js). 데이터가 없으면 유형 기본값
      g.pl.forEach((p: MatchPlayer) => { p.kind = this.kindOf(p); p.rng = (typeof CStats !== 'undefined' && CStats.range(p)) || this.KIND[p.kind].rng; this.refresh(p); p.mpCur = p.mpMax; });
      g.pl.forEach((p: MatchPlayer) => this.shop(g, p));
      // 드래곤: 첫 두 마리는 서로 다른 속성, 세 번째부터는 같은 속성(협곡 속성)
      const ds = this.shuffle(this.DRAGONS.slice(), r); g.dragSeq = [ds[0], ds[1], ds[2]];
      g.pl.forEach((p: MatchPlayer) => Object.defineProperty(p, '_g', { value: g, enumerable: false, writable: true }));   // 선수 → 경기 (바람 영혼 이동 속도 등). 저장 · 복사에 끼지 않게 숨긴다
      g.obj = { drag: { at: 300, prog: {} }, grubs: this.V35 && !S.objectives ? { at: 480, prog: {}, until: 885 } : { at: 360, prog: {}, until: 840 }, herald: { at: 900, prog: {}, until: 1185 }, baron: { at: 1200, prog: {} } };
      Object.values(g.obj).forEach((ob: any) => this.objGo(g, ob));
      if (this.V35) g.rotT = 730 + r() * 120;   // 바텀 듀오가 미드로 올라가기 시작하는 시각: 포탑이 안 깨져도 14분쯤 (LCK 원딜이 미드에 있는 비율 13분 21% · 14분 53% · 15분 67%)
      g.wph = { top: r() * 6.283, mid: r() * 6.283, bot: r() * 6.283 };
      g.said = {}; g.fights = []; g.fid = 0; g.core3 = {};
      this.wavesInit(g);   // 미니언 웨이브 · 포탑 (js/waves.js)
      g.caster = Lines.CASTERS[Math.floor(r() * Lines.CASTERS.length)];
      this.draftTalk(g, S);
      const setN = gameNo ? gameNo + '세트' : '경기';
      this.line(g, 'start', { B: g.side.B!.t.name, R: g.side.R!.t.name, Bs: g.side.B!.t.short, Rs: g.side.R!.t.short, set: setN });
      // 라이벌전 첫 멘트 (점수가 높을수록 들뜬다)
      const rv = typeof Rivalry !== 'undefined' && Rivalry.of(g.side.B!.t.id, g.side.R!.t.id);
      if (rv) this.line(g, rv.score >= 4.5 ? 'rivalHot' : 'rivalCalm', { rv: rv.name, desc: rv.desc });
      (g.side.B!.tac === g.side.R!.tac ? this.line(g, 'tacSame', { tac: Draft.TEAM_TAC[g.side.B!.tac].n, comp: this.compTalk(g) }) : this.line(g, 'tacDiff', { Bs: g.side.B!.t.short, bt: Draft.TEAM_TAC[g.side.B!.tac].n, Rs: g.side.R!.t.short, rt: Draft.TEAM_TAC[g.side.R!.tac].n, comp: this.compTalk(g) }));
      const lop = g.pl.filter((p: MatchPlayer) => p.side === 'B' && p.mu.g >= 5 && Math.abs(p.mu.wr - .5) >= .08)[0];
      if (lop) { const o = g.pl.find((q: MatchPlayer) => q.side === 'R' && q.role === lop.role), fav = lop.mu.wr > .5 ? lop : o; this.line(g, 'matchup', { role: G.ROLE_KO[lop.role], c: this.cn(fav), n: lop.mu.g, wr: Math.round((fav === lop ? lop.mu.wr : 1 - lop.mu.wr) * 100) }); }
      g.pl.forEach((p: MatchPlayer) => { p.goal = this.target(g, p, 0); });
      return g;
    })(S, n); g.wards = []; g.vis = { B: 0, R: 0 };
      if (g && g.pl) g.pl.forEach((p: MatchPlayer) => Spells.pick(g, p));
      if (g && g.pl) { Sim2.init(g); Sim3.init(g); }   // 3.0.0: 모든 경기가 v3 (v1 · v2 선택 없음)
      const O = S.objectives;   // 그해 오브젝트 규칙 (Draft.make가 경기 입력에 넣는다. 없으면 지금 규칙)
      if (O) {
        g.objectives = O; const h = g.obj.herald;
        if (!O.grubs) { g.obj.grubs.at = null; g.obj.grubs.go = null; }
        h.at = O.herald[0]; h.until = O.herald[1]; this.objGo(g, h);
      }
      return g;
    },
    //   step (1초): v3 준비(Sim3.pre) → 소환사 주문 → 기본 → 라인 스킬(Sim3.laneTick) → v2 · v3 판단(tick)
    step(g: Game) {
      this.cur3 = true; Sim3.pre(g);   // cur3: 게임 쪽(champstats)이 아직 읽는다
      if (!g.over) Spells.tick(g);
      ((g: Game) => {
      if (g.over) return;
      if (g.t >= this.MAX_T) return this.endGame(g, this.lead(g, 'B') >= 0 ? 'B' : 'R');
      const prev = this.audit ? g.pl.map((p: MatchPlayer) => [...p.pos]) : null;
      g.t += 1;
      const m = this.min(g), dec = g.t % 10 === 0, v = this.SPEED / 10;
      g.pl.forEach((p: MatchPlayer) => { p.trail = null; p.dv = 0; p.budget = v * (p.msF || 1); if (p.mpMax && !p.dead) p.mpCur = Math.min(p.mpMax, p.mpCur + p.mp5 / 5); });   // 이동 속도 · 마나 회복 (5초당 → 1초)
      g.pl.forEach((p: MatchPlayer) => {
        if (p.tpCh && g.t >= p.tpCh.at) { p.pos = p.tpCh.to; p.trail = [p.pos]; p.warp = g.t; p.tpCh = null; p.rt = null; }
        if (p.dead && g.t >= p.dead) { p.dead = 0; this.atBase(g, p, m); }
        if (p.dead) { if (p.dead - g.t > 0 && this.dist(p.pos, this.fountain(p.side)) > .1) { p.pos = [...this.fountain(p.side)] as Pt; p.trail = [p.pos]; p.warp = g.t; } return; }
        if (p.recall && g.t >= p.recall) { p.recall = 0; this.atBase(g, p, m); }
      });
      // 이동: 목적지(10초마다 정함) 또는 잠깐의 교전·후퇴 지점으로, 1초에 SPEED/10. 서 있을 때는 제자리에서 조금씩 움직인다
      g.pl.forEach((p: MatchPlayer, i) => {
        if (p.dead || p.recall || p.tpCh || p.warp === g.t) return;
        if (p.hold && p.hold.until <= g.t) p.hold = null;
        if (p.gl && !p.hold && !dec) { const ng = this.laneSpot(g, p, m, p.gl), dg = this.dist(ng, p.goal); if (dg > 2.5 && !(dg > 6 && this.dist(p.pos, p.goal) > 2)) p.goal = ng; }   // v3: 작은 흔들림은 무시, 크게 튀는 갱신은 닿은 뒤에   // 라이너는 웨이브를 따라 움직인다
        let to = p.hold ? p.hold.to : p.goal; if (!to) return;
        // v3: 방금 피한 적 쪽으로 가는 길이면 그 자리에서 기다린다 (거리를 지킨다)
        if (p.shy && !p.hold) { if (p.shy.until <= g.t || g.fights.some((f) => f.mem.has(p))) p.shy = null; else { const ds = this.dist(p.pos, p.shy.at); if (ds < 14 && this.dist(to, p.shy.at) < ds) to = p.pos; } }
        // v3: 포탑 사거리에 막혀 포기한 목적지(p.ban)는 15초 동안 그 앞(30초는 제자리에 오래 서 있는 장면이 늘었다)(우리 쪽으로 9칸)에서 기다린다 — 막힘 → 억지 통과 → 밀려남을 되풀이하던 것
        if (p.ban && !p.hold) { if (p.ban.until <= g.t) p.ban = null; else if (this.dist(to, p.ban.at) < 6) to = p.ban.wait; }
        to = this.safeTo(g, p, to);   // 포탑 사거리 안으로는 웨이브가 있을 때 · 다이브 때만
        if (this.dist(p.pos, to) < 2.5 && !(p.hold && p.fmt && g.fights.some((f) => f.id === p.fmt))) to = this.clampP([to[0] + DMath.sin((g.t + i * 13) / 6) * 1.1, to[1] + DMath.cos((g.t + i * 7) / 8) * 1.1]);
        // 싸우지 않는 상대와는 몸이 겹치지 않게: 2.6 안에 들어오면 비켜 간다 (그대로 뚫고 지나가지 않는다)
        if (this.AVOID !== false && !g.fights.some((f) => f.mem.has(p))) {
          const e = g.pl.filter((q: MatchPlayer) => q.side !== p.side && !q.dead && !q.recall && !g.fights.some((f) => f.mem.has(q)) && this.dist(q.pos, p.pos) < 4).sort((a, b) => this.dist(a.pos, p.pos) - this.dist(b.pos, p.pos))[0];
          const d = e && (this.dist(e.pos, p.pos) || .1), face = e && this.laneMate(p, e);
          // 라인에서 마주 선 상대: 사거리만큼 떨어져 선다 (같은 자리에 겹쳐 서지 않는다) — 모자란 만큼만 한 발 물러난다
          //   라인을 지키고 있을 때만 (목적지가 가까울 때). 다른 곳으로 가는 중이면 아래처럼 비켜 간다 — 둘이 마주 선 채 벽 쪽으로 밀려 몇 분씩 멈추던 원인
          if (e && face && this.dist(to, p.pos) < 6) { if (d < 3.6) to = this.clampP([p.pos[0] + (p.pos[0] - e.pos[0]) / d * (3.8 - d), p.pos[1] + (p.pos[1] - e.pos[1]) / d * (3.8 - d)]); }
          else if (e && d < 3.2) {
            // 비켜 가기: 튕겨 나갔다 돌아오지 않고, 가려던 쪽으로 상대를 끼고 돈다. 목적지가 상대 바로 옆이면 그 자리에 선다 (너무 붙었으면 한 발만 뗀다)
            const ax = (p.pos[0] - e.pos[0]) / d, ay = (p.pos[1] - e.pos[1]) / d, tx = to[0] - p.pos[0], ty = to[1] - p.pos[1], tl = DMath.hypot(tx, ty) || 1;
            if (this.dist(to, e.pos) < 3.2) to = d < 2.7 ? this.clampP([p.pos[0] + ax * (2.9 - d), p.pos[1] + ay * (2.9 - d)]) : p.pos;
            else if (tx * -ax + ty * -ay > 0 || d < 2.7) { const sd = (tx * -ay + ty * ax) >= 0 ? 1 : -1, out = d < 2.7 ? 1 : .25; to = this.clampP([p.pos[0] + (-ay * sd + ax * out) * 3, p.pos[1] + (ax * sd + ay * out) * 3]); }
          }
        }
        const dv = (p.dash >= g.t && p.hold ? v * this.KIND[p.kind].dash : v) * (p.msF || 1); p.budget = dv; p.dv = dv;   // 감사(audit)용: 이번 초에 실제로 허용된 이동 거리 (이동 뒤 가속이 풀려도 오탐하지 않게)
        if (Sim2.MV3 !== false && g.fights.some((f) => f.mem.has(p))) { p.mv3 = { to, dv, n: 0 }; return; }   // v3: 싸움 중 걸음은 0.25초 틱 안에서 나눠 걷는다 (Sim2.step3)
        const was = p.pos; this.walk(p, to, dv);
        // 지나가는 길이라도 포탑 사거리는 밟지 않는다. 막히면 사거리를 피해 돌아가는 길로 (예전에는 매초 되돌리기만 해서 몇 분씩 제자리에 서 있었다 — 베타 제보)
        //   두 포탑 사거리 사이에 갇혀 피해 갈 길이 없으면 3초 뒤에는 사거리 가장자리를 스치며 빠져나간다 (4초)
        const blocked = () => !(p.dive > g.t) && !(p.pass > g.t) && !this.danger(g, p.side, was, 0) && this.danger(g, p.side, p.pos, 0);
        if (blocked()) {
          p.pos = was; p.trail = [was]; p.rt = null;
          const sp = Rift.safePath(was, to, (q: MatchPlayer) => this.danger(g, p.side, q, 0));
          if (sp && sp.length) { p.rt = { to, pts: sp, safe: true, t: g.t }; p.budget = dv; this.walk(p, to, dv); if (blocked()) { p.pos = was; p.trail = [was]; p.rt = null; } }
          if (this.dist(p.pos, was) < .05 && (p.blk = (p.blk || 0) + 1) >= 3) {
            if (!p.hold && !this.danger(g, p.side, was, 0)) { const w = this.toward(to, p.side, 9); p.ban = { at: [...to], wait: this.danger(g, p.side, w, 0) ? [...was] : w, until: g.t + this.BAN3 }; }
            else p.pass = g.t + 4;
            p.blk = 0;
          }
        } else p.blk = 0;
      });
      this.fightTick(g);
      Sim2.rest3(g);
      this.waves(g, m); this.towers(g, m); this.heraldTick(g, m); this.inhibTick(g); this.siegeTick(g, m); if (g.over) return;
      if (!g.over) this.objectives(g, m);   // 오브젝트는 매초 깎인다 (예전에는 10초마다 한 번에 깎여 체력이 갑자기 0이 됐다)
      if (g.t % 2 === 0 && !g.over) this.encounter(g, m);
      if (g.t % 4 === 0 && !g.over) this.pickOff(g, m);
      if (dec && !g.over) this.decide(g, m);
      g.fx = g.fx.filter((f: any) => g.t - f.t <= (f.dur || 2));
      if (prev) g.pl.forEach((p: MatchPlayer, i) => {
        const d = this.dist(prev[i], p.pos);
        if (d > Math.max(p.dv || 0, v * (p.msF || 1) * (p.dash >= g.t - 1 ? this.KIND[p.kind].dash : 1)) + .6 && p.warp !== g.t && !p.dead) this.audit.push(`${this.clock(g.t)} 순간 이동 ${p.name} ${prev[i]!.map(Math.round)} → ${p.pos.map(Math.round)} (${d.toFixed(1)})`);
        if (!p.dead && Rift.wall(p.pos)) this.audit.push(`${this.clock(g.t)} 벽 안 ${p.name} ${p.pos.map((v) => v.toFixed(1))}`);
        if (p.pos[0] < 2 || p.pos[0] > 98 || p.pos[1] < 2 || p.pos[1] > 98) this.audit.push(`${this.clock(g.t)} 맵 밖 ${p.name} ${p.pos.map(Math.round)}`);
        if (!p.dead && m < 12 && dec && this.dist(p.pos, this.fountain(this.other(p.side))) < 22) this.audit.push(`${this.clock(g.t)} 초반 상대 본진 ${p.name} ${p.pos.map(Math.round)}`);
      });
    })(g);
      if (!g.over) Sim3.laneTick(g);
      if (!g.over) Sim3.tick(g);
    },
    //   decide (10초): 수행력 다시 계산(tick10) → 기본 → 시야(Vision.tick) → 정글 펫(skills.js)
    decide(g: Game, m: number) {
      Sim3.tick10(g, m); this.lanePlan(g);
      ((g: Game, m: number) => {
      ['B', 'R'].forEach((k) => { const s = g.side[k]; if (s!.push && s!.push.until <= g.t) { s!.push = null; s!.reset = g.t; } });
      g.pl.forEach((p: MatchPlayer) => {
        if (p.dead || p.recall) return;
        const lane = this.laneNow(g, p), inLane = p.role !== 'JGL' && p.role !== 'SUP' && this.distLane(p.pos, lane) < 6;
        if (p.role === 'SUP') p.gold += 7;
        // 라이너의 CS는 실제 미니언에서 나온다 (js/waves.js csGive). 중후반에 웨이브 곁에 없으면 정글 캠프 · 지나가는 웨이브를 조금 챙긴다
        const cs = p.role === 'SUP' ? .15 : p.role === 'JGL' ? (m < 14 ? 0 : 1) : m >= 14 && !this.minNear(g, this.other(p.side), p.pos, 12).length ? this.OFFWAVE : 0;
        const c = cs * (.85 + g.r() * .3) * ((p.fx || {}).cs || 1) * (m >= 14 && p.role !== 'SUP' ? this.ctl(g, p.side) : 1); p.cs += c; p.gold += 23 + c * 22;
        if (c > 0 && this.dist(p.pos, this.fountain(p.side)) > 20) this.gainXp(p, c * 55);   // 중후반 정글 캠프 · 지나가는 웨이브 (본진에 있으면 없음)
        if (m < 14 && inLane) { p.gold += Math.max(0, p.mu.gd) / 6; const o = g.pl.find((q: MatchPlayer) => q.side !== p.side && q.role === p.role && !q.dead); if (o && this.distLane(o.pos, lane) < 8) p.gold += Math.max(0, p.ovr - o.ovr) * this.LANE_SKILL; }   // 라인전 매치업 이득 (실제 분당 골드 차이) + 실력 차이 (예전에는 챔피언 상성만 봐서 OVR이 훨씬 높아도 라인전에서 앞서지 못했다)
        // 포지션별 경험치 속도(실제 30분 기준 탑·미드 16, 원딜·정글 15, 서폿 13 안팎) + 킬·어시 − 데스. 예전에는 30분이면 모두 18이 됐다
        if (p.xp == null) p.xp = this.XP[(p.lvl || 1) - 1];
        p.lvl = Math.max(p.lvl || 1, this.levelOf(p.xp));   // 경험치로만 (js 위 XP)
        { const cap = typeof Kits !== 'undefined' ? Kits.hpCap(p, g) : 1; if (this.dist(p.pos, this.fountain(p.side)) < 14) p.hp = cap; else p.hp = Math.min(cap, p.hp + Sim3.regen(p) + (m < 14 && (inLane || (p.role === 'SUP' && this.distLane(p.pos, lane) < 6)) ? this.LANE_REGEN : 0) + (this.soul(g, p.side, '바다') ? .06 : 0) + g.side[p.side]!.drag.filter((d: string[]) => d[0] === '바다').length * .01); }   // 바다 드래곤 · 영혼: 회복   // 크산테 총공세: 체력 상한 65%
        this.refresh(p);
        // 라인전 견제 마나는 Sim2.laneTick(라인전 v2)이 맡는다
        if (p.mpMax && this.dist(p.pos, this.fountain(p.side)) < 14) p.mpCur = p.mpMax;
      });
      // 사건: 공성(넥서스가 깨지면 이 틱의 다른 일은 없다) · 오브젝트 · 라인전 · 근접 교전 · 귀환
      this.preObj(g);
      if (m < 14) this.laning(g, m);
      this.skirmish(g, m); if (g.over) return;
      this.decideRecalls(g, m);
      this.filler(g, m);
      // 시간 제한 없음: 넥서스는 실제로 부숴야만 끝난다 (50분부터 구조물이 점점 약해져 결국 밀린다 — hit())
      // 목적지가 조금만 바뀐 건 무시한다 (10초마다 앞뒤로 왔다 갔다 하지 않게)
      g.pl.forEach((p: MatchPlayer) => { if (p.dead || p.recall) return; const gl0 = p.gl; p.gl = null; const ng = this.target(g, p, m);
        // v3.5: 멀리 가던 길에 20초도 안 돼 아까 그 자리로 되돌아가지 않는다 (사이드로 걷다가 돌아서고, 다시 사이드로 가는 헛걸음이 경기당 30번쯤 있었다). 본진 위기 · 드래곤 · 바론 콜은 바로 따른다
        if (this.V35 && this.STAY35 && m >= 14 && p.goalPrev && p.goal && g.t - p.goalT < this.STAY35 && this.dist(ng, p.goalPrev) < 12 && this.dist(ng, p.goal) > 18 && !this.threat(g, p.side) && !this.objCallSpot(g, p)) { p.gl = gl0; return; }
        if (p.gl && this.dist(ng, p.glPt) > .1) p.gl = null; if (!p.goal || this.dist(ng, p.goal) > 2.5) { if (p.goalPrev && g.t - p.goalT < 20 && this.dist(ng, p.goalPrev) < 3 && !p.gl) return; p.goalPrev = p.goal; p.goalT = g.t; p.goal = ng; } });   // v3: 20초 안에 바로 전 목적지로 되돌아가는 결정은 미룬다 (A → B → A)
    })(g, m);
      if (!g.over) Vision.tick(g, m);
      if (!g.over) JunglePet.tick(g);
    },
    //   유체화: 이동 속도 30% (spells.js)
    refresh(p: MatchPlayer) { ((p: MatchPlayer) => { const s = typeof CStats !== 'undefined' && CStats.now(p); p.msF = (s ? Math.max(.85, Math.min(1.25, s.ms / 345)) : 1) * (p._g && this.soul(p._g, p.side, '바람') ? 1.08 : 1); /* 바람 영혼: 이동 속도 */ p.mpMax = s ? s.mpMax : 0; if (p.mpCur == null || p.mpCur > p.mpMax) p.mpCur = p.mpMax; p.mp5 = s ? s.mp5 : 0; })(p); if (p.ghost && p.ghost > (Sim.T ?? 0)) p.msF *= 1.3; },
    // 아래는 판단 엔진(Sim3)으로 넘긴다 (옛 engine2.js가 g.v2면 넘기던 것)
    fightTick(g: Game) { return Sim3.fightTick(g); },
    tpow(g: Game, k: string, who?: MatchPlayer[]) { return Sim3.tpow(g, k, who); },
    encounter(g: Game, m: number) { return Sim3.encounter(g, m); },
    laning(g: Game, m: number) { return Sim3.laning(g, m); },
    skirmish(g: Game, m: number) { return Sim3.skirmish(g, m); },
    ultReady(g: Game, p: MatchPlayer) { return !p.dead && !p.recall && !p.tpCh && p.lvl >= 6 && g.t >= ((p.cd2 || {}).R || 0); },
    target(g: Game, p: MatchPlayer, m: number) { return Sim3.target(g, p, m, (g: Game, p: MatchPlayer, m: number) => {
      const s = g.side[p.side];
      // 본진이 뚫리고 있으면 하던 일을 멈추고 막으러 간다 · 상대 본진을 치고 있으면 다 같이 끝내러 간다
      const th = this.threat(g, p.side);
      if (th) { const q = this.toward(th.st.pos, p.side, 4); return this.clampP([q[0] + p.off[0], q[1] + p.off[1]]); }
      const ex = this.threat(g, this.other(p.side));
      const gave = ((g.nxW || {})[p.side] || {}).give > g.t;   /* 본진 앞에서 못 들어가고 빠진 뒤 잠시는 다시 오지 않는다 */
      if (ex && m >= 20 && !gave) return this.siegeSpot(g, p, ex.lane);
      if (m >= 20 && !gave) { const fin = this.finish(g, p.side); if (fin) return this.siegeSpot(g, p, fin); }   /* 끝낼 수 있으면 끝내러 간다 */
      if (s!.push && s!.push.until > g.t) {
        const st = this.structOf(g, this.other(p.side), s!.push.lane), deep = st.kind !== 'tower' || st.i === 2;
        const stay = this.V35 && m >= 14 && m < this.OWN35.until && ['TOP', 'MID'].includes(p.role) && !['mid', s!.push.lane].includes(this.laneNow(g, p)) && this.dist(p.pos, st.pos) > this.OWN35.siege;   // v3.5: 사이드 담당은 멀리서 공성에 합류하지 않고 자기 라인을 민다
        if (!(deep && m < 14) && !stay) return this.siegeSpot(g, p, s!.push.lane);           // 14분 전에는 억제기 쪽까지 밀고 들어가지 않는다
      }
      // 포탑 수비: 상대가 우리 포탑 · 억제기를 공성하는데 지키는 인원이 모자라면 가까운 선수가 간다 (예전에는 본진만 지켜, 싸움을 피한 약팀이 사이드 포탑을 다 털어 이기는 경기가 많았다 — 베타 피드백)
      if (m >= 8) { const df = this.defendSpot(g, p); if (df) return df; }
      const ob = this.objFor(g, p, m); if (ob) return ob;
      const mine = this.laneNow(g, p);   // v3.5: 바텀 라인전이 끝나면 바텀 듀오가 미드로, 탑 · 미드가 양쪽 사이드로
      if (s!.swap && s!.swap.on && !['JGL', 'MID'].includes(p.role)) return this.laneSpot(g, p, m, mine);   // 유충 스왑 중
      if (m < 14 && (p.role === 'JGL' || (mine === this.LANE_OF[p.role] && !this.laneOver(g, mine)))) {
        if (p.role === 'JGL') return this.jungle(g, p, m);
        if (p.roam > g.t) return p.roamTo;
        const sideR = 'RVbm', topR = 'RVtm';   // 바텀 쪽 강가 · 탑 쪽 강가
        if (p.role === 'SUP') {
          // 로밍 / 시야 장악(강가·오브젝트 둥지에 와드) / 바텀 고정·원딜 보호(라인을 떠나지 않음)
          if (m >= 3 && g.t % 150 < 10 && !['lane', 'protect'].includes(p.tac)) {
            if (p.tac === 'vision' ? g.r() < .75 : g.r() < (p.tac === 'roam' ? .7 : .3)) {
              p.roam = g.t + 30;
              if (p.tac === 'vision') { p.roamTo = g.r() < .6 ? Rift.pos(sideR) : this.toward(Rift.pos(g.r() < .6 ? 'DRA' : 'BAR'), p.side, 7); g.side[p.side]!.ward = { until: g.t + 120, lanes: ['bot', 'mid'] }; p.wardTrips = (p.wardTrips || 0) + 1; }
              else { p.roamTo = g.r() < .5 ? this.laneSpot(g, p, m, 'mid') : Rift.pos(sideR); p.roams = (p.roams || 0) + 1; }
              return p.roamTo;
            }
          }
        }
        if (p.role === 'MID' && m >= 3.5 && g.t % 120 < 10 && g.r() < (p.tac === 'roam' ? .55 : p.tac === 'farm' ? .05 : .15) * ((p.fx || {}).roam || 1) * (1 + ((p.at2 || {}).roaming || 0) * .4)) {   // v3: 미드 특화 능력치 '로밍'이 로밍 빈도에 들어간다 (예전엔 어디에도 안 쓰였다)
          // 미드 로밍: 웨이브를 밀어 두고 사이드 라인·강가로
          const to = g.r(); p.roam = g.t + 35; p.roams = (p.roams || 0) + 1;
          p.roamTo = to < .4 ? this.laneSpot(g, p, m, 'bot') : to < .7 ? this.laneSpot(g, p, m, 'top') : Rift.pos(g.r() < .5 ? sideR : topR);
          return p.roamTo;
        }
        if (p.role === 'TOP' && p.tac === 'skirm' && m >= 5 && g.t % 120 < 10 && g.r() < .35) { p.roam = g.t + 25; p.roams = (p.roams || 0) + 1; p.roamTo = Rift.pos('RVt'); return p.roamTo; }
        return this.laneSpot(g, p, m, this.LANE_OF[p.role]);
      }
      if (p.role === 'SUP' && p.tac === 'protect') { const ad = g.pl.find((q: MatchPlayer) => q.side === p.side && q.role === 'BOT' && !q.dead && !q.recall); if (ad && ad.goal) return this.clampP([ad.goal[0] + p.off[0] * .6, ad.goal[1] + p.off[1] * .6]); }   // 원딜 곁을 떠나지 않는다
      if (!['JGL', 'SUP'].includes(p.role)) { const cl = this.catchLane(g, p); if (cl) return this.laneSpot(g, p, m, cl); }
      // 중후반: 실제 경기처럼 흩어져 있다 (같이 다니는 인원 20분 약 3명, 30분 약 3.4명 — 솔랭 타임라인). 모이는 건 오브젝트·공성·한타 호출 때만
      // 운영 구도 지시: 5인 뭉치기(18분부터 다 같이) / 1-4(탑이 사이드) / 1-3-1(탑·원딜이 양 사이드)
      const lead = this.lead(g, p.side), call = Math.abs(lead) > this.GRP3.lead || m >= this.GRP3.m, setup = s!.ins.setup, e3 = this.GRP3.e;   // v3: 프로는 솔랭보다 일찍 모인다 (14~25분 킬이 LCK의 절반이었다)
      if (p.role === 'TOP' && setup === 'five' && m >= 18 && p.tac !== 'split') return this.groupSpot(g, p, m);
      if (p.role === 'TOP' && (setup === '131' || p.tac === 'split' || m < 28 || !call) && !(p.tac === 'skirm' && m >= 18)) return this.laneSpot(g, p, m, mine);
      if (p.role === 'BOT' && setup === '131' && m < 36) return this.laneSpot(g, p, m, 'bot');
      if (p.role === 'BOT' && m < (setup === 'five' ? 18 : p.tac === 'join' ? 18 : p.tac === 'safe' ? 26 : 23) - e3) return this.laneSpot(g, p, m, mine);
      if (p.role === 'SUP' && m < 23 - e3) { const ad = g.pl.find((q: MatchPlayer) => q.side === p.side && q.role === 'BOT' && !q.dead); return ad && ad.goal && this.distLane(ad.goal, mine) < 8 ? this.clampP([ad.goal[0] + p.off[0] * .7, ad.goal[1] + p.off[1] * .7]) : this.toward(Rift.pos('DRA'), p.side, 9); }
      if (p.role === 'JGL' && m < 28 && !Object.keys(g.obj).some((k) => g.obj[k].at && g.obj[k].at - g.t < 90 && (!g.obj[k].until || g.t < g.obj[k].until))) return this.jungle(g, p, m);
      if (p.role === 'MID' && !call) return this.laneSpot(g, p, m, mine);
      return this.groupSpot(g, p, m);
    }); },
    fightAt(g: Game, at: number[], radius: number, opt: Dict = {}) { return Sim3.fightAt(g, at, radius, opt, (g: Game, at: number[], radius: number, opt: Dict = {}) => {
      const pick = (k: string) => this.alive(g, k).filter((p: MatchPlayer) => !p.recall && !p.tpCh && !p.fled && this.dist(p.pos, at) <= this.joinR(p, at, radius) && this.reach(p.pos, at, this.joinR(p, at, radius)));
      const A = pick('B'), Bp = pick('R');
      if (!A.length || !Bp.length) return null;
      if (g.fights.some((f) => this.dist(f.at, at) < 12)) return null;        // 이미 근처에서 싸우는 중
      if (A.length + Bp.length >= 5 && this.min(g) >= 4) ['B', 'R'].forEach((k) => this.alive(g, k).filter((p: MatchPlayer) => p.tp && g.t >= p.tpReady && this.dist(p.pos, at) > 40 && !p.recall && !p.tpCh && g.r() < .55).forEach((p: MatchPlayer) => {
        this.teleport(g, p, this.toward(at, k, 6));
        this.line(g, 'tp', { p: p.name });
      }));
      // 전장 어디든 합류하는 궁극기 (쉔 · 트페 · 갈리오 · 판테온 · 녹턴 · 탈리야)
      if (A.length + Bp.length >= 4) g.pl.filter((p: MatchPlayer) => this.ULT_JOIN.includes(p.c) && this.ultReady(g, p) && !A.includes(p) && !Bp.includes(p) && this.dist(p.pos, at) > 14 && this.dist(p.pos, at) <= this.ULT_RANGE[p.c]![p.lvl >= 16 ? 2 : p.lvl >= 11 ? 1 : 0]! / 150 && g.r() < .5).forEach((p: MatchPlayer) => {
        const to = this.toward(at, p.side, 4); this.useUlt(g, p);
        g.fx.push({ type: 'tp', side: p.side, at: to, from: [...p.pos], t: g.t, dur: 3, c: p.c, name: this.rName(p) }); p.tpCh = { to, at: g.t + 3 }; p.hold = null;
        if (p.c === 'Nocturne') g.fx.push({ type: 'dark', side: p.side, at: to, t: g.t, dur: 4 });   // 녹턴 궁: 상대 시야가 어두워진다
        this.line(g, 'globalUlt', { p: p.name, u: this.rName(p) });
      });
      let bonus = opt.bonus ? (opt.bonus.side === 'B' ? opt.bonus.v : -opt.bonus.v) : 0;
      // 자기 포탑 근처에서 싸우는 쪽이 유리하다
      // (포탑은 실제로 쏘니까 보정은 작게, 억제기 · 넥서스 앞은 예전대로)
      ['B', 'R'].forEach((k) => { const near = ['top', 'mid', 'bot'].map((l) => this.structOf(g, k, l)).filter((st: any) => st.kind !== 'nexus' && this.dist(st.pos, at) < 12); if (near.length) bonus += (near.some((st: any) => st.kind === 'inhib') ? 6 : 3) * (k === 'B' ? 1 : -1); });
      // 포탑 다이브: 상대가 포탑 밑에 있으면 충분히 유리할 때만 들어간다. 못 들어가는데 상대가 전부 포탑 밑이면 싸움이 안 난다
      const dv = {}, mF = this.min(g);
      for (const k of ['B', 'R']) {
        const us = k === 'B' ? A : Bp, foes = k === 'B' ? Bp : A, o = this.other(k), under = foes.filter((q: MatchPlayer) => this.danger(g, k, q.pos));
        if (!under.length && !this.danger(g, k, at)) { (dv as Dict)[k] = false; continue; }
        const d = this.tpow(g, k, us) - this.tpow(g, o, foes) + (us.length - foes.length) * 6 + (k === 'B' ? bonus : -bonus);
        (dv as Dict)[k] = opt.dive === k || (mF >= 3 && 1 / (1 + DMath.exp(-d / 11.5)) > this.DIVE_P + (({ safe: .1, norm: 0, aggr: -.1 }) as Dict)[g.side[k]!.ins.aggr]);
        if (!(dv as Dict)[k] && under.length === foes.length && opt.dive !== o) return null;
      }
      g.calm = g.t + 40;
      const f: Fight = { id: ++g.fid, at: [...at] as Pt, r: radius + 4, t0: g.t, bonus, where: opt.where || null, onEnd: opt.onEnd || null, kills: { B: 0, R: 0 }, size: A.length + Bp.length, mem: new Set([...A, ...Bp]), dmg: new Map(), quiet: 0, dive: dv };
      this.form(g, f, [...A, ...Bp]);
      g.fights.push(f);
      g.fx.push({ type: 'fight', at, t: g.t, side: null, dur: 6 });
      f.n0 = { B: A.length, R: Bp.length }; f.lead0 = this.lead(g, 'B');
      if (f.size >= 5) this.sayOpen(g, f, A, Bp);
      return f;
    }); },
    objHit(g: Game, o: string, ps: MatchPlayer[]) { return Sim3.objHit(g, o, ps, (g: Game, o: string, ps: MatchPlayer[]) => {
      if (typeof CStats === 'undefined' || !Object.keys(CStats.base).length) return 10 * ps.length;
      if (ps.length) this.objBite(g, o, ps);
      return ps.reduce((a: number, p: MatchPlayer) => a + this.objDps(g, p, o) * Math.max(.5, p.hp > .3 ? 1 : .7), 0);
    }); },
    // 갱 회피: 그 라인 강가 근처에 실제로 와드가 있을 때만 (vision.js). 천리안: 바텀 · 미드는 늘
    wardOn(g: Game, k: string, lane: string) {
      const pts = Vision.LANE_PTS[lane] || [];
      if ((g.wards || []).some((w: any) => w.side === k && pts.some((q: MatchPlayer) => Sim.dist(q, w.at) < 12))) return true;
      return lane !== 'top' && g.pl.some((p: MatchPlayer) => p.side === k && !p.dead && (p.fx || {}).vision);
    },
  });
};
