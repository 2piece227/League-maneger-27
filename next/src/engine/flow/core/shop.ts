// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — core.ts에서 나눈 구역 (4단계 정리). 속성 순서는 core.ts의 corePart이 정한다
import type { Pt } from '../../types';
import { DMath } from '../../../core/dmath';
import { part } from '../../types';
import type { Game, MatchPlayer, Fight, Dict } from '../../types';

export const shopPart: any = (env: Dict) => {
  const { Sim, Sim2, Sim3, Rift, Vision, JunglePet, Spells, Kits, Skills, Patch, CStats, Draft, Stats, Coach, Style, Player, Cond, Lines, Rivalry, Schedule, Season, Traits, Mastery, Champions } = env;
  return part({

    // ---------- 상점: 재료부터 사서 완성한다 · 와드 · 장신구 ----------
    free(p: MatchPlayer) { return p.gold - p.spent; },
    has(p: MatchPlayer, n: string) { return p.inv.some((i: any) => i.n === n); },
    owned(p: MatchPlayer, it: any, pool: any = [...p.inv]) {
      const got: any = [];
      (it.from || []).forEach((n: string) => { const i = pool.findIndex((x: any) => x.n === n); if (i >= 0) got.push(pool.splice(i, 1)[0]); else { const sub = Stats.it(n); if (sub) got.push(...this.owned(p, sub, pool)); } });
      return got;
    },
    nextPart(p: MatchPlayer, it: any, money: number, pool: any = [...p.inv]) {
      let best: any = null;
      (it.from || []).forEach((n: string) => {
        const i = pool.findIndex((x: any) => x.n === n);
        if (i >= 0) { pool.splice(i, 1); return; }
        const sub = Stats.it(n); if (!sub) return;
        const need = sub.gold - this.owned(p, sub, [...pool]).reduce((a: number, x: any) => a + x.gold, 0);
        if (need <= money && (!best || sub.gold > best.it.gold)) best = { it: sub, need };
        else if (!best) { const deeper = this.nextPart(p, sub, money, pool); if (deeper) best = deeper; }
      });
      return best;
    },
    slots(p: MatchPlayer) { return p.inv.length + (p.wards ? 1 : 0); },
    buy(p: MatchPlayer, it: any, cost: number, remove: any = []) { remove.forEach((x: any) => { const i = p.inv.indexOf(x); if (i >= 0) p.inv.splice(i, 1); }); p.inv.push(it); p.spent += cost; },
    shop(g: Game, p: MatchPlayer) {
      const b = p.build, m = this.min(g);
      if (!p.trinket) p.trinket = Stats.it('Stealth Ward');
      if (p.role === 'SUP' && m >= 4 && b.trinket) p.trinket = b.trinket;
      if (!p.inv.length && b.start && !p.smite2 && this.free(p) >= b.start.gold) this.buy(p, b.start, b.start.gold);
      // 시작 아이템 정리: 라이너는 핵심 아이템 3개쯤에서 도란 · 인장류를 판다 (칸이 차기 전에도)
      if (p.role !== 'JGL' && p.role !== 'SUP' && b.start && this.has(p, b.start.n) && p.inv.filter((x: any) => x.gold >= 2000 && !x.boots).length >= 3) { const st = p.inv.find((x: any) => x.n === b.start.n); p.inv.splice(p.inv.indexOf(st), 1); p.spent -= Math.round(st.gold * .4); }
      if (p.role === 'SUP' && b.sup && m >= 7 && b.start && this.has(p, b.start.n)) { const i = p.inv.findIndex((x: any) => x.n === b.start.n); p.inv[i] = b.sup; }
      const wmax = p.noWard ? 0 : ['SUP', 'JGL'].includes(p.role) ? 2 : g.t > 300 ? 1 : 0;
      while (p.wards < wmax && this.free(p) >= 75) { p.wards++; p.spent += 75; }
      for (let guard = 0; guard < 10; guard++) {
        const target = b.core.find((it: any) => !this.has(p, it.n)); if (!target) break;
        const parts = this.owned(p, target), cost = target.gold - parts.reduce((a: number, x: any) => a + x.gold, 0);
        if (this.free(p) >= cost) {
          if (this.slots(p) - parts.length >= 6) { const sell = p.inv.find((x: any) => x === b.start && p.role !== 'JGL' && p.role !== 'SUP') || null; if (sell) { p.inv.splice(p.inv.indexOf(sell), 1); p.spent -= Math.round(sell.gold * .4); } else if (p.wards) { p.wards = 0; p.noWard = true; } else break; }   // 칸이 차면 제어 와드 자리를 비우고 마지막 아이템을 산다
          this.buy(p, target, cost, parts);
          // (3코어 완성 멘트는 귀환 뒤 아이템 완성 해설이 맡는다 — 같은 순간에 두 번 나오던 문제)
          continue;
        }
        const part = this.nextPart(p, target, this.free(p));
        if (!part || this.slots(p) >= 6) break;
        this.buy(p, part.it, part.need, this.owned(p, part.it));
      }
    },
    // 그 자리 근처(radius)에 실제로 있는 선수끼리만 싸운다. 큰 싸움에는 텔레포트가 있는 선수가 날아올 수 있다
    // 합류 반경: 교전 합류(미드·원딜 join)는 +8, 탑 소규모 교전(skirm)은 강가 쪽 싸움에 +6
    joinR(p: MatchPlayer, at: number[], r: number) { return r + (p.tac === 'join' ? 8 : p.tac === 'skirm' && p.role === 'TOP' && Rift.proj('top', at).d > 6 ? 6 : 0); },
    // 벽을 돌아서라도 r 안쪽 거리로 닿을 수 있나 (벽 건너편에 있는 선수는 그 자리에 '있는' 게 아니다)
    reach(a: number[], b: number[], r: number) { return Rift.los(a, b) || Rift.wdist(a, b) <= r * 1.5; },
    // 교전 1초: 사거리(7) 안의 상대를 친다. 팀 힘(조합·골드·버프·코치·전술·컨디션: tpow)은 피해 배율로, 개인 실력은 개인 배율로.
    // 체력이 낮고 밀리면 빠진다(뒤쫓기면 맞으면서). 체력이 0이 되면 마지막에 때린 선수가 처치, 피해를 준 선수는 어시스트.
    OFFWAVE: .5, MEET: .09, DEF: 1, BASE_DIVE: .22, FIGHT_K: .135, FIGHT_S: 26, RANGE: 7, SNOW: .25, SNOW_MAX: 4,   // SNOW: 골드 1천 차이당 전투력
    TANK: { TOP: .8, JGL: .85, MID: 1.08, BOT: 1.18, SUP: .9 },
    // 챔피언 유형별 한타 행동: 사거리(맵 %) · 주는 피해 · 받는 피해 · 붙는 속도(돌진기)
    //   tank 앞라인·이니시(먼저 들어가 가까운 적과 부딪힌다) / bruiser 브루저(앞라인 뒤를 따라 붙는다) / dive 암살·돌진(옆으로 돌아 딜러를 문다)
    //   adc 원딜(사거리 끝에서 가까운 적부터, 붙으면 물러난다) / mage 메이지 / arti 포킹(가장 멀리서) / ench 보호형 서폿(우리 딜러 곁)
    KIND: { tank: { rng: 4.5, deal: .75, take: .72, dash: 1.3 }, bruiser: { rng: 4.5, deal: .95, take: .88, dash: 1.2 }, dive: { rng: 4.5, deal: 1.2, take: 1, dash: 1.5 },
      adc: { rng: 7.5, deal: 1.25, take: 1.18, dash: 1 }, mage: { rng: 8, deal: 1.1, take: 1.1, dash: 1 }, arti: { rng: 10, deal: 1, take: 1.15, dash: 1 }, ench: { rng: 7, deal: .5, take: 1, dash: 1 } },
    KIND_KO: { tank: '앞라인', bruiser: '브루저', dive: '암살·돌진', adc: '원거리 딜러', mage: '메이지', arti: '포킹', ench: '보호' },
    kindOf(p: MatchPlayer) {
      const ch = Champions.byId[p.c] || {}, R = ch.roles || [], has = (...a: any[]) => a.some((x: string) => R.includes(x)), melee = ch.attackType !== 'RANGED';
      if (!melee && (has('ENCHANTER') || (p.role === 'SUP' && p.st.peel >= .6 && !has('VANGUARD', 'WARDEN')))) return 'ench';
      if (melee && (has('VANGUARD', 'WARDEN') || (has('TANK') && !has('ASSASSIN')) || p.st.engage >= .9)) return 'tank';
      if (melee && has('ASSASSIN', 'DIVER', 'SKIRMISHER')) return 'dive';
      if (melee) return 'bruiser';
      if (has('MARKSMAN') && p.role !== 'SUP') return 'adc';
      if (has('ARTILLERY') || p.st.poke >= .9) return 'arti';
      return 'mage';
    },
    isCarry: (p: MatchPlayer) => p.kind === 'adc' || p.kind === 'mage' || p.kind === 'arti',
    // 한타 진형: 매초 유형에 맞는 자리를 정한다 (이동은 walk가 벽을 피해 간다)
    form(g: Game, f: Fight, live: MatchPlayer[]) {
      const D = this.dist, cen = (ps: MatchPlayer[]) => [ps.reduce((a: number, p: MatchPlayer) => a + p.pos[0], 0) / ps.length, ps.reduce((a: number, p: MatchPlayer) => a + p.pos[1], 0) / ps.length];
      const unit = (a: Pt, b: Pt) => { const d = D(a, b) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
      ['B', 'R'].forEach((k) => {
        const us = live.filter((p: MatchPlayer) => p.side === k), foes = live.filter((p: MatchPlayer) => p.side !== k); if (!us.length) return;
        if (!foes.length) { us.forEach((p: MatchPlayer) => { p.hold = { to: [...p.pos], until: g.t + 1 }; }); return; }   // v3: 적이 다 빠지면 싸움 한가운데로 되돌아가지 않고 그 자리에서 잠깐 멈춘다
        const O = cen(us), E = cen(foes), u = unit(O as Pt, E as Pt), front = us.some((p: MatchPlayer) => p.kind === 'tank' || p.kind === 'bruiser'), taken: any = [];
        us.forEach((p: MatchPlayer, i: number) => {
          // 가장 가까운 적. 방금 보던 적이 비슷하게 가까우면 그대로 본다 (매초 대상이 바뀌며 좌우로 떨지 않게)
          let nf = foes.slice().sort((a: MatchPlayer, b: MatchPlayer) => D(a.pos, p.pos) - D(b.pos, p.pos))[0]; if (p.ft && p.ft !== nf && foes.includes(p.ft) && D(p.ft.pos, p.pos) < D(nf!.pos, p.pos) + 2) nf = p.ft; p.ft = nf;
          const dn = D(nf!.pos, p.pos), K = this.KIND[p.kind];
          // 대상에게 gap만큼 붙는다. 이미 그쯤 붙어 있으면 그 자리를 지킨다 (대상이 한 발 움직일 때마다 앞뒤로 떨지 않게)
          // 근접은 평타 사거리 안쪽에 붙는다
          const stick = (t: MatchPlayer, gap: number) => { if (p.rng < 5) gap = Math.min(gap, p.rng - .8); const d0 = D(t.pos, p.pos); if (d0 > gap - 1.4 && d0 < (p.rng < 5 ? p.rng - .3 : gap + .6)) return p.pos; const v = unit(t.pos, p.pos); return [t.pos[0] + v[0]! * gap, t.pos[1] + v[1]! * gap]; };
          let to;
          if (!Rift.los(p.pos, nf!.pos)) to = nf!.pos;   // 벽에 가려 있으면 돌아서 들어간다 (둥지는 입구로)
          else if (p.kind === 'tank' || p.kind === 'bruiser') {
            // 앞라인: 가장 가까운 적에게 붙는다. 브루저는 앞라인이 있으면 한 박자 늦게
            to = p.kind === 'bruiser' && front && us.some((q: MatchPlayer) => q.kind === 'tank') && g.t - f.t0 < 2 ? [O[0]! + u[0]! * 2, O[1]! + u[1]! * 2] : stick(nf!, 3.2);
          } else if (p.kind === 'dive') {
            // 암살·돌진: 앞라인이 부딪히는 동안 옆으로 돌고, 그다음 상대 딜러에게
            let tg = foes.filter((q: MatchPlayer) => this.isCarry(q) || q.kind === 'ench').sort((a: MatchPlayer, b: MatchPlayer) => (a.hp - b.hp) + (D(a.pos, p.pos) - D(b.pos, p.pos)) * .03)[0] || nf; if (p.dt && foes.includes(p.dt) && p.dt.hp < tg!.hp + .25) tg = p.dt; p.dt = tg;   // 물던 대상을 계속 문다
            if (front && foes.length >= 2 && g.t - f.t0 < 3) { const sg = (g.pl.indexOf(p) % 2 ? 1 : -1); to = [E[0]! - u[1]! * 6 * sg - u[0]! * 1, E[1]! + u[0]! * 6 * sg - u[1]! * 1]; p.flank = f.id; }
            else to = stick(tg!, 3.2);
          } else if (p.kind === 'ench') {
            // 보호: 우리 딜러 바로 뒤
            const c = us.filter((q: MatchPlayer) => q !== p && this.isCarry(q)).sort((a: MatchPlayer, b: MatchPlayer) => (a.kind === 'adc' ? 0 : 1) - (b.kind === 'adc' ? 0 : 1) || a.hp - b.hp)[0] || us.filter((q: MatchPlayer) => q !== p).sort((a: MatchPlayer, b: MatchPlayer) => a.hp - b.hp)[0];
            to = c ? [c.pos[0] - u[0]! * 2 + u[1]! * 2.4, c.pos[1] - u[1]! * 2 - u[0]! * 2.4] : stick(nf!, p.rng - .8);
          } else {
            // 원거리 딜러: 사거리 끝을 유지한다. 근접이 붙으면 뒤로 빠지면서 친다
            const th = foes.filter((q: MatchPlayer) => q.rng < 5 && D(q.pos, p.pos) < 5.5).sort((a: MatchPlayer, b: MatchPlayer) => D(a.pos, p.pos) - D(b.pos, p.pos))[0];
            if (th) { const v = unit(th.pos, p.pos); to = [p.pos[0] + v[0]! * 2.4 - u[0]! * 1.2, p.pos[1] + v[1]! * 2.4 - u[1]! * 1.2]; }
            else if (dn > p.rng - .5) to = stick(nf!, p.rng - .8);
            else to = [p.pos[0] + u[1]! * DMath.sin((g.t + i * 3) / 2) * .8, p.pos[1] - u[0]! * DMath.sin((g.t + i * 3) / 2) * .8];
          }
          // 같은 팀끼리 겹쳐 서지 않는다 (3 이상 벌린다)
          for (let n = 0; n < 3; n++) for (const q of taken) { const d: any = D(to, q); if (d < 3) { const v: any = d > .05 ? [(to[0] - q[0]) / d, (to[1] - q[1]) / d] : [-u[1]! * (i % 2 ? 1 : -1), u[0]! * (i % 2 ? 1 : -1)]; to = [q[0] + v[0] * 3, q[1] + v[1] * 3]; } }
          taken.push(to);
          to = this.clampP(to); if (p.hold && p.fmt === f.id && D(p.hold.to, to) < 1.2) to = p.hold.to;   // 조금 바뀐 자리는 무시 (잔떨림)
          p.fmt = f.id; p.hold = { to, until: g.t + 2 }; p.dash = g.t + 1;
          if (f.dive && f.dive[k] && !(p.noDive > g.t)) p.dive = g.t + 2;   // 다이브를 결정한 싸움에서만 포탑 사거리 안으로
        });
      });
    },
    // 한타가 끝난 뒤: 왜 이겼나 (인원 · 골드 · 조합 · 앞라인)
    sayWhy(g: Game, f: Fight, res: any) {
      if (f.size < 5 || res.n + res.t < 2 || res.n <= res.t || !f.n0) return;   // 맞교환엔 '이긴 이유'가 없다
      const w = res.wk, l = this.other(w), ws = g.side[w]!.t.short, ls = g.side[l]!.t.short, ld = w === 'B' ? f.lead0 : -f.lead0, cw = g.side[w]!.comp, cl = g.side[l]!.comp;
      const star = f.kb && [...f.kb.entries()].filter(([p]: any) => p.side === w).sort((a: any, b: any) => b[1] - a[1])[0];
      let t, v: Dict = { w: ws, l: ls };
      if (f.n0[w] > f.n0[l]) t = 'whyNum';
      else if (f.n0[w] < f.n0[l]) { t = 'whyFewer'; v.c = ['', '한', '두', '세', '네'][Math.min(4, f.n0[l] - f.n0[w])]; }
      else if (g.side[w]!.baronUntil > g.t || g.side[w]!.elderUntil > g.t) { t = 'whyBuff'; v.b = g.side[w]!.elderUntil > g.t ? '장로' : '바론'; }
      else if (ld > 3000) { t = 'whyGold'; v.gk = (ld / 1000).toFixed(1); }
      else if (ld < -2000) { t = star ? 'whyUpset' : 'whyUpsetComp'; v.gk = (-ld / 1000).toFixed(1); v.s = star && star[0].name; }
      else if (cw.engage - cl.engage > .12) t = 'whyEngage';
      else if (cw.fight - cl.fight > .12) t = 'whyComp';
      else { const fr = g.pl.find((p: MatchPlayer) => p.side === w && p.kind === 'tank' && !p.dead); t = fr ? 'whyTank' : 'whyFocus'; v.p = fr && fr.name; }
      if (g.r() < .7) this.reply(g, t, v);   // 매번 이유를 붙이면 같은 말이 쌓인다
    },
    // 오브젝트가 나오기 1분 전
    preObj(g: Game) {
      for (const o of ['drag', 'grubs', 'herald', 'baron']) {
        const ob = g.obj[o]; if (!ob.at || ob.ann === ob.at || ob.at - g.t > 60 || ob.at - g.t <= 40 || (ob.until && g.t >= ob.until)) continue;
        ob.ann = ob.at;
        const B = g.side.B, R = g.side.R, ahead = this.lead(g, 'B') >= 0 ? B : R;
        if (o === 'drag') {
          if (this.elder(g)) { this.line(g, 'preElder'); continue; }
          const s3 = [B, R].find((x) => x!.drag.length === 3), s2 = [B, R].find((x) => x!.drag.length === 2);
          (s3 ? this.line(g, 'preSoul', { t: s3.t.short }) : s2 ? this.line(g, 'preDrag3', { t: s2.t.short }) : B!.drag.length + R!.drag.length ? this.line(g, 'preDragN', { t: (B!.drag.length >= R!.drag.length ? B! : R!).t.short }) : this.line(g, 'preDrag'));
        } else if (o === 'baron') this.line(g, 'preBaron', { t: ahead!.t.short });
        else if (o === 'herald') this.line(g, 'preHerald');
        else this.line(g, 'preGrubs');
      }
    },
    // 텔레포트: 4초 정신집중(도착 지점에 효과) 뒤 도착. 그동안은 제자리
    teleport(g: Game, p: MatchPlayer, to: number[]) {
      to = this.clampP(to);
      g.fx.push({ type: 'tp', side: p.side, at: to, from: [...p.pos], t: g.t, dur: this.TP_CH });
      p.tpCh = { to, at: g.t + this.TP_CH }; p.tpReady = g.t + (this.min(g) < 14 ? 360 : 240); p.hold = null; (p.ssCd ||= {}).Teleport = p.tpReady;   /* 중계 화면의 주문 쿨타임 표시 (예전에는 텔레포트만 늘 준비로 보였다) */
    },
    // v3.5: 마주쳤다가 안 싸우고 빠질 때는 상대 사거리 밖(가장 가까운 상대에서 BACK35)까지만 물러난다.
    //   예전에는 이미 멀어도 늘 12~20칸을 뛰어가 버려, 라인 · 대치에서 멀리 갔다가 되돌아오기를 되풀이했다
    fallBack(g: Game, p: MatchPlayer, d: number) {
      if (this.V35 && this.BACK35) { const e = g.pl.filter((q: MatchPlayer) => q.side !== p.side && !q.dead).reduce((a: number, q: MatchPlayer) => Math.min(a, this.dist(q.pos, p.pos)), 99); d = Math.min(d, Math.max(5, this.BACK35 - e)); }
      this.retreat(g, p, d);
    },
    // 본진 쪽으로 d만큼 물러난다
    retreat(g: Game, p: MatchPlayer, d: number, wait: number = 0) {
      p.hold = { to: this.toward(p.pos, p.side, d), until: g.t + wait + Math.ceil(d / (this.SPEED / 10)) };
      // v3: 빠진 뒤 25초 동안은 피한 적 쪽으로 다시 걸어 들어가지 않는다 (빠졌다 · 같은 목적지로 돌아왔다 · 또 빠지는 오락가락이 중계에서 가장 이상해 보였다)
      if (g.t >= 840 || !this.inLane(p)) { const e = g.pl.filter((q: MatchPlayer) => q.side !== p.side && !q.dead).sort((x, y) => this.dist(x.pos, p.pos) - this.dist(y.pos, p.pos))[0]; if (e && this.dist(e.pos, p.pos) < 16) p.shy = { at: [...e.pos], until: p.hold.until + 25 }; }
    },
  });
};
