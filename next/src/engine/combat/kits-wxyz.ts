// 타입 검사 켬 (5단계 정리: 경기 상태 Game · 선수 MatchPlayer는 engine/types.ts, 나머지 인자는 아직 any) — 5단계 1차 옮김: 옛 js/kits3/wxyz.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Sim3 · Kit3 · Items3 · Champs3)를 채운다
//   훅 · Kit3.add 등록 순서가 결과를 정하므로, 설치 순서는 옛 index.html 순서 그대로 (engine/combat/index.ts)
// Kit3 명세: W · X · Y · Z
import type { Pt } from '../types';
import { DMath } from '../../core/dmath';
import { def } from './def';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const ENV = ["Sim", "Sim3", "CStats", "Kit3", "G"] as const;

export const install = (env: Dict) => {
  const { Sim, Sim3, CStats, Kit3, G } = env;
  (() => {
    if (typeof Kit3 === 'undefined') return;
    const K = Kit3, D = (a: MatchPlayer, b: MatchPlayer) => Sim.dist(a.pos, b.pos), L = (a: MatchPlayer, x: number, y: number) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));
    const air = (q: MatchPlayer, t: number) => !!q.k3 && K.live(q, t).some((x: any) => K.CCT[x.type] && K.CCT[x.type].air);

    // 야스오: 치명타 확률 2배 · 기류 보호막 · Q 2번 찌르고 3번째 회오리(띄움) · W 바람 장막 · E 대상마다 10초 · R 공중에 뜬 적에게만, 방관 · Q 초기화
    K.def('Yasuo', {
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const A = ctx.A, c = A.crit; if (!(c > 0)) return;
          if (ctx.crit) ctx.r.p -= A.ad * A.critX * .1;   // 치명타 피해 10% 감소
          else if (c < 1 && g.r() < (Math.min(1, 2 * c) - c) / (1 - c)) { ctx.crit = true; ctx.r.p += A.ad * A.critX * .9; }
        },
        // 기류: 싸움을 시작할 때 가득 차 있으면 보호막 (실제: 움직이며 채우고 챔피언 피해를 받으면 1초 보호막)
        fight(g: Game, a: MatchPlayer) { const k = K.st(a), t = K.t(g); if (t - (k.flow ?? -99) > 12) { k.flow = t; Sim3.addShield(g, a, L(a, 115, 525) / CStats.now(a).maxHP, 2); } },
      },
      // Q 강철 폭풍: 공격 속도로 재사용 대기 감소 (4초 → 최소 1.33초). 두 번 맞히면 3번째는 회오리
      Q: { cd(a: MatchPlayer) { const A = CStats.now(a), b = CStats.of(a.c), bas = Math.max(0, (A.as / (b.as || .7) - 1) * 100); return Math.max(1.33, 4 * (1 - Math.min(.667, bas / 167))); }, cdFix: 1, rk: 'Q',
        modes: {
          stab: { shape: 'line', r: 475, w: 80, hit: 'sure', need: (a: MatchPlayer) => K.stk(a, 'q') < 2,
            fx: [{ dmg: 'Q' }], after: [{ stack: 'q', n: 1, max: 2, dur: 6, if: (g: Game, c: any) => c.hits.length > 0 }] },
          wind: { shape: 'line', r: 1150, w: 180, spd: 1200, need: (a: MatchPlayer) => K.stk(a, 'q') >= 2,
            fx: [{ dmg: 'Q' }, { cc: 'knockup', dur: 1 }], after: [{ call(g: Game, c: any) { K.st(c.a).stk.q = { n: 0 }; } }] },
        } },
      // W 바람 장막: 적 쪽으로 350 앞에 폭 320~600 바람 벽을 4초 세운다. 벽을 가로질러 아군에게 날아오는 적 투사체(원거리 평타 · 속도가 있는 스킬)를 막는다 (아래 yasWall)
      W: { shape: 'self', rad: 600, kind: 'self', hit: 'sure',
        self: [{ call(g: Game, c: any) {
          const a = c.a, to = c.tg && c.tg !== a ? c.tg.pos : c.to, dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, ux = dx / Lh, uy = dy / Lh;
          const cx = a.pos[0] + ux * 350 / 150, cy = a.pos[1] + uy * 350 / 150, h = at(a, 'W', [320, 390, 460, 530, 600])! / 150 / 2;
          (g.yasW ||= []).push({ side: a.side, p1: [cx - uy * h, cy + ux * h], p2: [cx + uy * h, cy - ux * h], until: T(g) + 4 });
        } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const r = foes.filter((q: MatchPlayer) => q.rng >= 4.5 && D(q, a) < 9).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a)); return r.length >= 1 && (g.t - f.t0 >= 1 || r.length >= 2) ? { v: .2 + r.length * .08, tg: r[0], to: [...r[0]!.pos] } : null; } },
      // E 질풍검: 대상을 지나 돌진, 쓸 때마다 25% 강해짐(최대 4중첩), 같은 대상에게는 10초에 한 번
      E: { shape: 'target', r: 475, hit: 'sure', cd: [.5, .4, .3, .2, .1], cdFix: 1,
        hits: (a: MatchPlayer, to: number[], tg: MatchPlayer) => (K.mark(tg, 'yasE', a) ? [] : [tg]),
        self: [{ dash: 'behind' }],
        fx: [{ dmg: 'E', xf: (g: Game, c: any) => 1 + .25 * K.stk(c.a, 'e') }, { mark: 'yasE', n: 1, dur: 10 }],
        after: [{ stack: 'e', n: 1, max: 4, dur: 5 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return a.hp < .4 && D(tg, a) < 2 ? -.05 : 0; } },
      // R 최후의 숨결: 공중에 뜬 적이 있을 때만. 그 자리로 순간 이동 · 1초 더 띄움 · 15초 동안 추가 방어구 50% 무시(치명타) · 기류 가득 · Q 초기화
      R: { shape: 'target', r: 1400, hit: 'sure',
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const t = K.t(K.g); if (!air(tg, t)) return []; return foes.filter((q: MatchPlayer) => air(q, t) && Sim.dist(q.pos, tg.pos) < 2.7 + .8); },
        self: [{ dash: 'behind' }],
        fx: [{ dmg: 'R' }, { cc: 'knockup', dur: 1 }],
        after: [{ buff: 'armPen', v: .3, dur: 15 }, { reset: 'Q' }, { call(g: Game, c: any) { K.st(c.a).flow = K.t(g); Sim3.addShield(g, c.a, L(c.a, 115, 525) / CStats.now(c.a).maxHP, 2); } }] },
    });

    // 제드: 기력 · 그림자(W, R)가 Q · E를 따라 쓴다 · R 죽음의 표식(3초 뒤 그동안 준 피해 비례) · 패시브 체력 50% 아래 추가 피해
    const shadows = (a: any, t: any) => K.st(a).units.filter((u: any) => (u.name === 'shadow' || u.name === 'rshadow') && u.until > t);
    K.def('Zed', {
      P: {
        hit(g: Game, a: any, v: any, ctx: any) { if (v.hp < .5 && !K.mark(v, 'zedP', a)) { K.addMark(g, a, v, 'zedP', 1, 1, 10); ctx.r.m += CStats.now(v).maxHP * (a.lvl >= 17 ? .1 : a.lvl >= 7 ? .08 : .06); } },
        // 죽음의 표식: 표식이 있는 동안 제드가 준 피해를 쌓는다
        deal(g: Game, a: any, v: any, ctx: any) { const m = v.k3 && v.k3.zm; if (m && m.a === a && m.until > K.t(g)) m.d += ctx.fr; },
      },
      // W 살아있는 그림자: 대상 쪽에 그림자 · 다시 쓰면 자리 바꾸기 (도주 · 추격)
      W: { win: 5, stages: [
        { shape: 'point', r: 650, hit: 'sure', kind: 'self', fx: [],
          self: [{ call(g: Game, c: any) { const tg = c.tg, a = c.a, dx = tg ? tg.pos[0] - a.pos[0] : 0, dy = tg ? tg.pos[1] - a.pos[1] : 0, Lh = DMath.hypot(dx, dy) || 1, d = Math.min(4.3, Lh + 1.2);
            K.summon(g, a, { name: 'shadow', dur: 5, follow: false, max: 1 }, { ...c, to: Sim.clampP([a.pos[0] + dx / Lh * d, a.pos[1] + dy / Lh * d]) }); K.st(a).units.slice(-1)[0].pos = Sim.clampP([a.pos[0] + dx / Lh * d, a.pos[1] + dy / Lh * d]); } }],
          when(g: Game, f: any, a: any, foes: any) { const tg = foes.filter((q: any) => D(q, a) < 9).sort((x: any, y: any) => x.hp - y.hp)[0]; return tg ? { v: .3, tg, to: [...tg.pos] } : null; } },
        { shape: 'self', kind: 'self', hit: 'sure', fx: [],
          self: [{ call(g: Game, c: any) { const s = K.st(c.a).units.find((u: any) => u.name === 'shadow' && u.until > K.t(g)); if (s) { const p0 = [...c.a.pos]; Sim3.move(g, c.a, s.pos); s.pos = p0; } } }],
          when(g: Game, f: any, a: any, foes: any) {
            const s = K.st(a).units.find((u: any) => u.name === 'shadow' && u.until > K.t(g)); if (!s) return null;
            const near = foes.filter((q: any) => D(q, a) < 3).length, nearS = foes.filter((q: any) => Sim.dist(q.pos, s.pos) < 3).length;
            if (a.hp < .35 && nearS < near) return { v: .4, tg: a, to: [...s.pos] };
            const low = foes.find((q: any) => q.hp < .25 && Sim.dist(q.pos, s.pos) < D(q, a) - 1.5); return low ? { v: .25, tg: a, to: [...s.pos] } : null;
          } },
      ] },
      // Q 예리한 표창: 제드와 그림자가 하나씩 — 같은 대상에 두 번째부터 60%
      Q: { shape: 'line', r: 925, w: 100, spd: 1700,
        fx: [{ dmg: 'Q', xf: (g: Game, c: any, q: any) => 1 + .6 * Math.min(2, shadows(c.a, K.t(g)).filter((u: any) => Sim.dist(u.pos, q.pos) < 925 / 150 + 1).length) }] },
      // E 그림자 베기: 제드 · 그림자 둘레 (피해는 한 번, 둔화는 그림자가 맞혀야). 챔피언을 맞히면 W 재사용 대기 감소
      E: { shape: 'self', rad: 290, hit: 'sure',
        hits(a: any, to: any, tg: any, foes: any) { const t = K.t(K.g), S = shadows(a, t); return foes.filter((q: any) => D(q, a) < 2.7 || S.some((u: any) => Sim.dist(u.pos, q.pos) < 2.7)); },
        fx: [{ dmg: 'E' }, { slow: .3, dur: 1.5, if: (g: Game, c: any, q: any) => shadows(c.a, K.t(g)).some((u: any) => Sim.dist(u.pos, q.pos) < 2.7) }],
        after: [{ cdr: { k: 'W', s: 2 }, if: (g: Game, c: any) => c.hits.length > 0 }] },
      // R 죽음의 표식: 대상 뒤로 (0.75초 대상 지정 불가) · 원래 자리에 그림자 · 3초 뒤 그동안 준 피해의 25/40/55% · 다시 쓰면 그림자와 자리 바꾸기
      R: { win: 6, cdFirst: 1, stages: [
        { shape: 'target', r: 625, hit: 'sure', kind: 'dash',
          self: [{ call(g: Game, c: any) { K.summon(g, c.a, { name: 'rshadow', dur: 6, follow: false, max: 1 }, { ...c, to: [...c.a.pos] }); K.st(c.a).units.slice(-1)[0].pos = [...c.a.pos]; } }, { buff: 'untarget', v: 1, dur: .75 }, { dash: 'behind' }],
          fx: [{ dmg: 'R' }, { call(g: Game, c: any, q: any) { K.st(q).zm = { a: c.a, d: 0, until: K.t(g) + 3 }; } },
            { delay: 3, always: 1, call(g: Game, c: any, q: any) { const m = q.k3 && q.k3.zm; if (!m || q.dead) return; q.k3.zm = null; const fr = m.d * [.25, .4, .55][Sim3.rank(c.a, 'R') - 1]!; if (fr > 0) Sim3.deal(g, c.a, q, fr, g.fights.find((x) => x.mem.has(q)), { tag: 'skill:R' }); } }],
          dmgEst(g: Game, a: any, q: any) { return .25 + .1 * Sim3.rank(a, 'R'); },   // 설계: 쓰는 때 판단용 기대값 — 표식 동안 Q · E · 평타로 넣을 몫 (실제 터짐은 아래 표식이 쌓은 피해로 계산)
          bonus(g: Game, a: any, tg: any) { return (Sim.isCarry(tg) ? .1 : 0) + (tg.hp < .6 ? .1 : 0); } },
        { shape: 'self', kind: 'self', hit: 'sure', fx: [],
          self: [{ call(g: Game, c: any) { const s = K.st(c.a).units.find((u: any) => u.name === 'rshadow' && u.until > K.t(g)); if (s) { const p0 = [...c.a.pos]; Sim3.move(g, c.a, s.pos); s.pos = p0; } } }],
          when(g: Game, f: any, a: any, foes: any) { const s = K.st(a).units.find((u: any) => u.name === 'rshadow' && u.until > K.t(g)); if (!s || a.hp > .35) return null; return foes.filter((q: any) => Sim.dist(q.pos, s.pos) < 3).length < foes.filter((q: any) => D(q, a) < 3).length ? { v: .45, tg: a, to: [...s.pos] } : null; } },
      ] },
    });

    // ---------- 공통 도우미 (W · X · Y · Z 묶음) ----------
    const T = (g: Game) => K.t(g), MH = (p: MatchPlayer) => Sim3.maxHP(p), rk = (a: MatchPlayer, k: string) => Sim3.rank(a, k), at = (a: MatchPlayer, k: string, arr: number[]) => arr[Math.min(arr.length, rk(a, k)) - 1];
    const foesOf = (g: Game, a: MatchPlayer) => g.pl.filter((q) => q.side !== a.side && !q.dead && !q.recall);
    const usOf = (g: Game, a: MatchPlayer) => g.pl.filter((q) => q.side === a.side && !q.dead);
    const melee = (a: MatchPlayer, foes: MatchPlayer[], d: number = 0) => foes.filter((q: MatchPlayer) => !q.dead && q.rng < 4.5 && D(q, a) < q.rng + .8 + d);   // 붙은 근접 적 (rng: 맵 단위 평타 거리, 근접 약 3.9)
    const dealt = (g: Game, a: MatchPlayer, q: MatchPlayer, d: any, f: Fight, tag: string) => { const h0 = q.hp, s0 = q.sh && q.sh.until > g.t ? q.sh.v : 0; K.hurt(g, a, q, d, f, tag); const s1 = q.sh && q.sh.until > g.t ? q.sh.v : 0; return (Math.max(0, h0 - Math.max(0, q.hp)) + Math.max(0, s0 - s1)) * MH(q); };
    const swing = (a: MatchPlayer) => { a.atkT = Math.max(a.atkT || 0, 1); };   // 평타 초기화
    const crit2 = { // 야스오 · 요네: 치명타 확률 2배 · 치명타 피해 10% 감소
      hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const A = ctx.A, c = A.crit; if (!(c > 0)) return; if (ctx.crit) ctx.r.p -= A.ad * A.critX * .1; else if (c < 1 && g.r() < (Math.min(1, 2 * c) - c) / (1 - c)) { ctx.crit = true; ctx.r.p += A.ad * A.critX * .9; } },
    };
    // 야스오 W 바람 벽: 쏜 자리 → 맞는 자리 선분이 벽을 가로지르면, 원거리 평타 · 투사체 스킬(속도 있는 스킬)은 막힌다 (근접 평타 · 지역 · 지속 피해는 그대로)
    const cross = (p: number[], q: number[], r: number[], s: number[]) => { const o = (a: Pt, b: Pt, c: Pt) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); return o(p as Pt, q as Pt, r as Pt) !== o(p as Pt, q as Pt, s as Pt) && o(r as Pt, s as Pt, p as Pt) !== o(r as Pt, s as Pt, q as Pt); };
    const missile = (a: MatchPlayer, tag: string) => {
      if (tag === 'auto') return (a.rng || 0) >= 4.5;
      if (!/^skill:/.test(tag)) return false;
      const k = tag[6]; return Sim3.kit(a).some((s: any) => s.key[0] === k && s.fx && s.fx.spd > 0);
    };
    if (typeof Sim3 !== 'undefined') Sim3.hook('take', (g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) => {
      if (!g.yasW || !g.yasW.length || !a || a.side === v.side || !(ctx.fr > 0)) return;
      const t = T(g); g.yasW = g.yasW.filter((w: any) => w.until > t);
      if (g.yasW.some((w: any) => w.side === v.side && cross(a.pos, v.pos, w.p1, w.p2)) && missile(a, ctx.tag || '')) ctx.fr = 0;
    });
    const asCd = (a: MatchPlayer, base: number, min: number) => { const A = CStats.now(a), b = CStats.of(a.c), bas = Math.max(0, (A.as / (b.as || .7) - 1) * 100); return Math.max(min, base * (1 - Math.min(1 - min / base, bas / 167))); };

    // 워윅: 평타 추가 마법 피해(체력 50% 아래면 회복) · Q 물기(최대 체력 비례 · 회복, 길게 누르면 대상 뒤로) · W 피의 사냥(낮은 체력 대상에게 공속) · E 피해 감소 → 다시 쓰면 공포 · R 도약 후 1.5초 제압 · 흡혈
    const wwOn = (g: Game, a: any, q: any, f: any, k: any = 1) => {
      const A = K.stat(a), d = { m: (L(a, 12, 46) + .15 * A.bonusAD + .1 * A.ap) * k }, x = dealt(g, a, q, d, f, 'skill:P');
      if (a.hp < .5) Sim3.heal(g, a, x * (a.hp < .25 ? 2.5 : 1));
    };
    const wwHowl = (g: Game, a: any) => foesOf(g, a).filter((q) => D(q, a) < 375 / 150 + .8 && !K.untargetable(q, T(g))).forEach((q) => { K.add(g, q, 'fear', 1, 1, a); K.add(g, q, 'ms', -.9, 1, a, { id: 'wwE' }); });
    const wwLeap = (a: any) => { const A = CStats.now(a), t = K.g ? T(K.g) : 0; return 2.5 * (A ? A.ms : 335) * (1 + Math.max(0, K.sum(a, 'ms', t))) / 150; };   // R 도약 거리 (맵 단위)
    const wwBite = { call(g: Game, c: any, q: any) { const x = dealt(g, c.a, q, K.amt(c.a, 'Q', q), c.f, 'skill:Q'); Sim3.heal(g, c.a, x * at(c.a, 'Q', [.25, .375, .5, .625, .75])!); wwOn(g, c.a, q, c.f); } };
    K.def('Warwick', {
      P: {
        hit(g: Game, a: any, v: any, ctx: any) { const A = ctx.A, m = L(a, 12, 46) + .15 * A.bonusAD + .1 * A.ap; ctx.r.m += m; if (a.hp < .5) Sim3.heal(g, a, Sim3.frac(a, v, { m }) * MH(v) * (a.hp < .25 ? 2.5 : 1)); },
        // W 패시브: 체력 50% 아래 대상(또는 W 표식)을 칠 때 공속, 25% 아래면 2배
        as(a: any, A: any, v: any) { const q = a.hitTo; if (!q || q.dead) return v; const b = at(a, 'W', [.7, .8, .9, 1, 1.1]); if (q.hp < .25) return Math.min(2.5, v * (1 + 2 * b!)); if (q.hp < .5 || K.mark(q, 'wwW', a)) return Math.min(2.5, v * (1 + b!)); return v; },
      },
      // Q 야수의 아가리: 짧게 = 물기 · 길게 = 물고 대상 뒤로 뛰어넘기 (도망가는 대상 · 뒤에서 막기)
      Q: { modes: {
        tap: { shape: 'target', r: 365, hit: 'sure', self: [{ dash: 'target', gap: .8 }], fx: [wwBite],
          bonus(g: Game, a: any, tg: any) { return tg.hp < .35 ? -.05 : 0; } },
        hold: { shape: 'target', r: 365, hit: 'sure', self: [{ dash: 'target', gap: .8 }], fx: [wwBite], after: [{ dash: 'behind' }],
          bonus(g: Game, a: any, tg: any) { return tg.hp < .35 && !tg.fled ? .05 : tg.fled ? .1 : -.1; } },
      }, dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'Q', q)); } },
      // W 피의 사냥: 가장 가까운 적 챔피언에게 8초 표식 (낮은 체력처럼 공속)
      W: { shape: 'target', r: 4000, hit: 'sure', kind: 'self', fx: [{ mark: 'wwW', n: 1, max: 1, dur: 8 }],
        when(g: Game, f: any, a: any, foes: any) { const tg = foes.filter((q: any) => D(q, a) < 6).sort((x: any, y: any) => D(x, a) - D(y, a))[0]; return tg ? { v: .3, tg, to: [...tg.pos], hits: [tg] } : null; } },
      // E 원초적 포효: 2.5초 피해 감소 → 다시 쓰거나 끝나면 주변 공포 1초 (둔화 90%)
      E: { win: 2.5, stages: [
        { shape: 'self', rad: 375, kind: 'self', hit: 'sure', fx: [],
          self: [{ buff: 'dr', v: .35, dur: 2.5 }, { call(g: Game, c: any) { const k = K.st(c.a); k.wwE = T(g); const t0 = k.wwE; K.later(g, T(g) + 2.5, () => { if (!c.a.dead && k.wwE === t0 && k.re.E) { k.re.E = null; K.clear(c.a, (x: any) => x.type === 'dr' && x.id === c.a.c + ':drE'); wwHowl(g, c.a); } }); } }],
          when(g: Game, f: any, a: any, foes: any) { const n = foes.filter((q: any) => D(q, a) < 3).length; return n && (a.hp < .75 || n >= 2 || Sim3.incoming(g, a, foes) > .05) ? { v: .3 + n * .05, tg: a, to: [...a.pos] } : null; } },
        { shape: 'self', rad: 375, kind: 'self', hit: 'sure', fx: [], self: [{ call(g: Game, c: any) { K.st(c.a).wwE = -1; K.clear(c.a, (x: any) => x.type === 'dr' && x.id === c.a.c + ':drE'); wwHowl(g, c.a); } }],
          when(g: Game, f: any, a: any, foes: any) { const n = foes.filter((q: any) => D(q, a) < 375 / 150 + .5).length; return n >= 2 || (n && (a.hp < .4 || foes.some((q: any) => q.hp < .3 && D(q, a) < 3))) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
      ] },
      // R 무한의 구속: 도약(약 2.5 × 이동 속도) · 첫 챔피언에서 멈춰 1.5초 제압 · 0.25초마다 피해 · 준 피해 100% 회복 · 평타 효과 3번
      //  도약 거리 = 이동 속도 × 2.5 (지금 이동 속도: 장화 · 아이템 · 가속 버프 포함). 그 직선에서 처음 닿는 챔피언
      R: { shape: 'line', r: 2500, w: 120, spd: 1800, stop: 1, chan: 1.25, every: .25,
        hits(a: any, to: any, tg: any, foes: any) { const R = wwLeap(a), dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, end = [a.pos[0] + dx / Lh * R, a.pos[1] + dy / Lh * R];
          const h = foes.filter((q: any) => Sim3.seg(a.pos, end, q.pos) < 120 / 300 + .8).sort((x: any, y: any) => D(x, a) - D(y, a)); return h.length ? [h[0]] : []; },
        self: [{ buff: 'unstop', v: 1, dur: .5 }, { call(g: Game, c: any) { K.dash(g, c.a, { dash: 'target', d: wwLeap(c.a), gap: .6 }, c); } }],
        fx: [{ cc: 'suppress', dur: 1.5 }, { call(g: Game, c: any, q: any) { Sim3.heal(g, c.a, dealt(g, c.a, q, K.scale(K.amt(c.a, 'R', q), 1 / 6), c.f, 'skill:R')); wwOn(g, c.a, q, c.f, .5); } }],
        tick: [{ call(g: Game, c: any, q: any) { Sim3.heal(g, c.a, dealt(g, c.a, q, K.scale(K.amt(c.a, 'R', q), 1 / 6), c.f, 'skill:R')); wwOn(g, c.a, q, c.f, .5); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'R', q)); },
        bonus(g: Game, a: any, tg: any) { return Sim.isCarry(tg) ? .1 : 0; } },
    });

    // 자야: 깃털(6초 남는다) · 스킬마다 평타 3번 깃털 · Q 깃털 둘 · W 공속 + 평타 25% 더 · E 깃털을 불러들여 지나는 적 피해, 3개 이상이면 속박 · R 1.5초 대상 지정 불가 + 깃털 다섯
    const feaOf = (a: MatchPlayer, t: number) => { const k = K.st(a); return (k.fea = (k.fea || []).filter((x: any) => x.until > t)); };
    const plant = (g: Game, a: MatchPlayer, to: Pt, dist: number, n: number = 1, spread: number = 0) => {
      const t = T(g), dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], a0 = DMath.atan2(dy, dx), F = feaOf(a, t);
      for (let i = 0; i < n; i++) { const an = a0 + (n > 1 ? (i / (n - 1) - .5) * spread : 0); F.push({ pos: Sim.clampP([a.pos[0] + DMath.cos(an) * dist, a.pos[1] + DMath.sin(an) * dist]), until: t + 6 }); }
    };
    const feaOn = (a: MatchPlayer, q: MatchPlayer, t: number) => feaOf(a, t).filter((x: any) => Sim3.seg(x.pos, a.pos, q.pos) < 160 / 300 + .6).length;
    const feaX = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += Math.max(.1, 1 - .1 * i); return s; };   // 같은 대상에게 두 번째 깃털부터 10%씩 덜 들어간다 (최소 10%)
    K.def('Xayah', {
      P: {
        cast(g: Game, a: MatchPlayer, sk: any) { K.addStk(g, a, 'cut', 3, 5, 8); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          if (K.is(a, 'xayW', T(g))) { ctx.r.p *= 1.25; K.add(g, a, 'ms', .3, 1.5, a, { id: 'xayWms' }); }
          if (K.stk(a, 'cut') > 0) { K.addStk(g, a, 'cut', -1, 5, 8); plant(g, a, v.pos, 1000 / 150); }
        },
      },
      Q: { shape: 'line', r: 1100, w: 100, spd: 2400, fx: [{ dmg: 'Q', first: .5 }], after: [{ call(g: Game, c: any) { plant(g, c.a, c.to, 1100 / 150, 2, .12); } }] },
      W: { shape: 'self', rad: 400, kind: 'self', use: ['buff'], v: .3, self: [{ buff: 'as', v: (g: Game, c: any) => at(c.a, 'W', [.35, .4, .45, .5, .55]), dur: 4 }, { buff: 'xayW', v: 1, dur: 4 }] },
      E: { shape: 'self', rad: 1200, hit: 'sure', need: (a: MatchPlayer) => feaOf(a, T(K.g)).length > 0,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const t = T(K.g); return foes.filter((q: MatchPlayer) => feaOn(a, q, t) > 0); },
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { const n = feaOn(c.a, q, T(g)), A = K.stat(c.a); K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'E', q), feaX(n) * (1 + .75 * (A.crit || 0))), c.f, 'skill:E'); if (n >= 3) K.add(g, q, 'root', 1, 1.25, c.a); } }],
        after: [{ call(g: Game, c: any) { K.st(c.a).fea = []; } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'E', q)) * feaX(feaOn(a, q, T(g))); },
        mark(g: Game, a: MatchPlayer, hits: MatchPlayer[]) { return hits.some((q: MatchPlayer) => feaOn(a, q, T(g)) >= 3) ? .15 : 0; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { const n = Math.max(0, ...hits.map((q: MatchPlayer) => feaOn(a, q, T(g)))); return n >= 3 ? .05 : -.05; } },
      // R 폭풍깃: 1.5초 동안 대상 지정 불가(공격 · 스킬 불가) · 1초 뒤 부채꼴 피해 · 깃털 다섯. 위험할 때 피하는 데도 쓴다
      R: { shape: 'cone', r: 1100, ang: 50, spd: 0, ct: 1.5,
        self: [{ buff: 'untarget', v: 1, dur: 1.5 }],
        fx: [{ dmg: 'R', delay: 1 }],
        after: [{ call(g: Game, c: any) { plant(g, c.a, c.to, 1100 / 150, 5, .8); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { const th = foesOf(g, a).filter((q) => D(q, a) < 3).length; return a.hp < .4 && th ? .25 : 0; } },
    });

    const xQc = (a: any, to: any) => Math.min(1.5, Math.max(0, (Sim.dist(a.pos, to) * 150 + 40 - 750) / 700 * 1.5));   // Q 충전 시간: 노린 곳(+40)까지 닿는 만큼
    // 제라스: Q 충전 광선 · W 지연 폭발(중심 66.7% 더 · 큰 둔화) · E 기절(멀리서 맞을수록 길게) · R 의식: 채널링 동안 4 · 5 · 6발 포격 (맵 전체 사거리 5000)
    K.def('Xerath', {
      dm: { R1: { t: 'm', b: [170, 220, 270], r: [[[45, 45, 45], 'ap']] } },
      P: {
        // 마나 쇄도: 16초마다 다음 평타가 마나 회복 (챔피언이면 2배). 처치하면 3.5초 감소
        hit(g: Game, a: any, v: any) { const k = K.st(a), t = T(g); if (t < (k.pAt || 0) || !a.mpMax) return; k.pAt = t + 16; a.mpCur = Math.min(a.mpMax, a.mpCur + L(a, 60, 390)); },
        kill(g: Game, a: any) { const k = K.st(a); k.pAt = (k.pAt || 0) - 3.5; },
      },
      // Q 비전 화살: 충전하는 동안 사거리가 750 → 1450으로 늘어난다(1.5초). 노린 곳에 닿을 만큼만 충전하고 놓으면 0.5초 뒤 광선
      //  광선이 떨어질 때 그 직선 위에 남아 있는 적만 맞는다
      Q: { shape: 'line', r: 1450, w: 145,
        self: [{ call(g: Game, c: any) { c.xq = xQc(c.a, c.to); c.a.castUntil = Math.max(c.a.castUntil || 0, T(g) + c.xq + .5); } }],
        fx: [{ call(g: Game, c: any, q: any) {
          const a = c.a, ch = c.xq ?? xQc(a, c.to), end = Sim3.past(a.pos, c.to, (750 + 700 * ch / 1.5) / 150), from = [...a.pos];
          K.later(g, T(g) + ch + .5, () => { if (!q.dead && !a.dead && Sim3.seg(from, end, q.pos) < 145 / 300 + .8) K.hurt(g, a, q, K.amt(a, 'Q', q), g.fights.find((x) => x.mem.has(q)) || c.f, 'skill:Q'); });
        } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'Q', q)); } },
      W: { shape: 'circle', r: 1000, rad: 275, land: .55,
        fx: [{ dmg: 'W', xf: (g: Game, c: any, q: any) => (Sim.dist(q.pos, c.to) < 1 ? 1.667 : 1) },
          { slow: .25, dur: 2.5, if: (g: Game, c: any, q: any) => Sim.dist(q.pos, c.to) >= 1 },
          { call(g: Game, c: any, q: any) { if (Sim.dist(q.pos, c.to) < 1) K.add(g, q, 'ms', -(at(c.a, 'W', [.6, .65, .7, .75, .8])! + .25) / 2, 2.5, c.a, { id: c.a.c + ':slow' }); } }] },
      E: { shape: 'line', r: 1125, w: 120, spd: 1400, stop: 1,
        fx: [{ dmg: 'E' }, { cc: 'stun', dur: .75, durF: (g: Game, c: any, q: any) => 1 + 2 * Math.min(1, D(q, c.a) * 150 / 1125) }] },
      // R: 4 · 5 · 6발. 첫 발은 바로, 나머지는 0.75초마다 (채널링 3.75초). 발마다 맞을 확률 (묶여 있으면 맞는다)
      //  엔진 한계: 싸움 밖(맵 전체 저격)은 운영 엔진이 한 번에 처리해 채널링이 이어지지 않으므로 두 발이 맞은 것으로
      R: { shape: 'circle', r: 5000, rad: 200, chan: 3.75, every: .75,
        self: [{ call(g: Game, c: any) { K.st(c.a).xb = 1; } }],
        fx: [{ dmg: 'R1' }, { dmg: 'R1', if: (g: Game, c: any) => !!c.far }],
        tick: [{ call(g: Game, c: any, q: any) { const k = K.st(c.a), n = rk(c.a, 'R') + 3, t = T(g); if (k.xbT !== t) { k.xbT = t; k.xb = (k.xb || 0) + 1; } if (k.xb > n) return;
          if ((q.cc || 0) > T(g) || g.r() < .55 + Sim3.A(c.a, 'mechanics') * .1) K.hurt(g, c.a, q, K.amt(c.a, 'R1', q, 'R'), c.f, 'skill:R'); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'R1', q, 'R')) * (rk(a, 'R') + 2) * .55; } },
    });

    // 신 짜오: 3타마다 추가 피해 + 회복 · Q 다음 평타 3번 강화(3번째 띄움 · 다른 스킬 쿨 1초씩) · W 찌르기(둔화 · 도전) · E 돌진(도전 대상은 멀리서) + 공속 · R 도전 대상 빼고 밀어내기 + 멀리서 오는 피해 무시 4초
    const xzDir = (a: MatchPlayer, to: Pt) => { const dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], L2 = DMath.hypot(dx, dy) || 1; return [dx / L2, dy / L2]; };
    const xzSlash = (a: MatchPlayer, to: number[], q: MatchPlayer) => { const u = xzDir(a, to as Pt), dx = q.pos[0] - a.pos[0], dy = q.pos[1] - a.pos[1], L2 = DMath.hypot(dx, dy); return L2 < 450 / 150 + .8 && (L2 < .8 || (u[0]! * dx + u[1]! * dy) / L2 > .5); };   // 앞 120도 · 450
    const xzThrust = (a: MatchPlayer, to: number[], q: MatchPlayer) => Sim3.seg(a.pos, Sim3.past(a.pos, to, 900 / 150), q.pos) < 100 / 300 + .8;
    K.def('XinZhao', {
      dm: { W1: { t: 'p', b: [30, 40, 50, 60, 70], r: [[[30, 30, 30, 30, 30], 'ad']] }, W2: { t: 'p', b: [50, 85, 120, 155, 190], r: [[[90, 90, 90, 90, 90], 'ad'], [[65, 65, 65, 65, 65], 'ap']] } },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a); K.addMark(g, a, v, 'chal', 1, 1, 3);
          k.xn = (k.xn || 0) + 1; if (k.xn < 3) return; k.xn = 0;
          ctx.r.p += ctx.A.ad * (a.lvl >= 16 ? .6 : a.lvl >= 11 ? .45 : a.lvl >= 6 ? .3 : .15);
          Sim3.heal(g, a, MH(a) * (a.lvl >= 11 ? .04 : a.lvl >= 6 ? .035 : .03) + .65 * ctx.A.ap);
        },
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) { if (src && K.is(v, 'xinR', T(g)) && D(src, v) > 450 / 150 + .8) ctx.fr = 0; },
      },
      Q: { shape: 'self', rad: 250, kind: 'self', use: ['buff'], v: .35,
        self: [{ call(g: Game, c: any) { K.st(c.a).xq = 0; swing(c.a); } },
          { next: { n: 3, add: 'Q', dur: 5, fx: [{ cdr: { k: ['W', 'E', 'R'], s: 1 } }, { call(g: Game, c: any, q: MatchPlayer) { const k = K.st(c.a); k.xq = (k.xq || 0) + 1; if (k.xq === 3) K.add(g, q, 'knockup', 1, .75, c.a); } }] } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * 3; } },
      // W 바람이 번개를 가르고: 앞쪽 부채꼴 휘두르기(W1) → 직선 찌르기(W2: 둔화 · 도전). 데이터 W는 둘을 더한 값이라 둘로 나눈 표(W1 + W2 = W)
      W: { shape: 'line', r: 900, w: 100, ct: .5,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return foes.filter((q: MatchPlayer) => xzSlash(a, to, q) || xzThrust(a, to, q)); },
        fx: [{ dmg: 'W1', rk: 'W', if: (g: Game, c: any, q: MatchPlayer) => xzSlash(c.a, c.to, q) },
          { dmg: 'W2', rk: 'W', if: (g: Game, c: any, q: MatchPlayer) => xzThrust(c.a, c.to, q) }, { slow: .5, dur: 1.5, if: (g: Game, c: any, q: MatchPlayer) => xzThrust(c.a, c.to, q) }, { mark: 'chal', n: 1, max: 1, dur: 3, if: (g: Game, c: any, q: MatchPlayer) => xzThrust(c.a, c.to, q) }] },
      E: { shape: 'target', r: 1100, hit: 'sure', kind: 'dash',
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const R = K.mark(tg, 'chal', a) ? 1100 : 650; return D(tg, a) <= R / 150 + 1.3 ? foes.filter((q: MatchPlayer) => Sim.dist(q.pos, tg.pos) < 225 / 150 + .8) : []; },
        self: [{ dash: 'target', d: 8, gap: .8 }],
        fx: [{ dmg: 'E' }, { slow: .3, dur: .5 }, { mark: 'chal', n: 1, max: 1, dur: 3, if: (g: Game, c: any, q: MatchPlayer) => q === c.tg }],
        after: [{ buff: 'as', v: (g: Game, c: any) => at(c.a, 'E', [.4, .45, .5, .55, .6]), dur: 5 }] },
      R: { shape: 'self', rad: 450, hit: 'sure',
        fx: [{ dmg: 'R' }, { cc: 'knockback', dur: .75, d: 4.6, if: (g: Game, c: any, q: MatchPlayer) => !K.mark(q, 'chal', c.a) }],
        after: [{ buff: 'xinR', v: 1, dur: 4 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return hits.length >= 2 ? .1 : 0; } },
    });

    // 요네: 치명타 2배 · 평타 번갈아 마법 반 · Q 두 번 맞히면 3번째 돌진 + 띄움 · W 혼합 피해 + 보호막 · E 영혼 해방(5초 뒤 몸으로 돌아오며 그동안 준 피해 일부를 고정 피해로) · R 직선 끝으로 순간 이동 · 끌어당겨 띄움
    const yRet = (g: Game, a: MatchPlayer) => {
      const k = K.st(a); if (!k.yE) return; const E = k.yE; k.yE = null; k.re.E = null;
      if (!a.dead) Sim3.move(g, a, E.body);
      for (const q of g.pl) { const m = q.k3 && q.k3.ym; if (!m || m.a !== a) continue; q.k3.ym = null; if (!q.dead && m.d > 0) Sim3.deal(g, a, q, m.d, g.fights.find((x) => x.mem.has(q)), { tag: 'skill:E' }); }
    };
    K.def('Yone', {
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { crit2.hit(g, a, v, ctx); if (ctx.n % 2 === 0) { const p = ctx.r.p; ctx.r.p = p * .5; ctx.r.m += p * .5; } },
        // 영혼 해방 중 준 피해의 25~35%를 대상에 쌓아 둔다
        deal(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(a); if (!k.yE || k.yE.until <= T(g) || !(ctx.fr > 0)) return; const s = K.st(v); if (!s.ym || s.ym.a !== a) s.ym = { a, d: 0 }; s.ym.d += ctx.fr * at(a, 'E', [.25, .275, .3, .325, .35])!; },
      },
      Q: { cd(a: MatchPlayer) { return asCd(a, 4, 1.33); }, cdFix: 1, rk: 'Q',
        modes: {
          stab: { shape: 'line', r: 450, w: 80, hit: 'sure', need: (a: MatchPlayer) => K.stk(a, 'q') < 2,
            fx: [{ dmg: 'Q' }], after: [{ stack: 'q', n: 1, max: 2, dur: 6, if: (g: Game, c: any) => c.hits.length > 0 }] },
          storm: { shape: 'line', r: 950, w: 160, spd: 1500, need: (a: MatchPlayer) => K.stk(a, 'q') >= 2, self: [{ dash: 'point', d: 3 }],
            fx: [{ dmg: 'Q' }, { cc: 'knockup', dur: .75 }], after: [{ call(g: Game, c: any) { K.st(c.a).stk.q = { n: 0 }; } }] },
        } },
      W: { shape: 'cone', r: 600, ang: 80, hit: 'sure', cd(a: MatchPlayer) { return asCd(a, 14, 10); }, cdFix: 1,
        fx: [{ dmg: 'W' }],
        after: [{ call(g: Game, c: any) { const n = c.hits.length; if (!n) return; const v = (L(c.a, 40, 90) + .65 * K.stat(c.a).bonusAD) * (2 + .5 * (n - 1)); Sim3.addShield(g, c.a, v / MH(c.a), 1.5); } }] },
      E: { win: 5, cdFirst: 1, stages: [
        { shape: 'self', kind: 'dash', hit: 'sure', fx: [],
          self: [{ call(g: Game, c: any) { (c.foes || []).forEach((q: MatchPlayer) => K.st(q)); const k = K.st(c.a), t = T(g); k.yE = { body: [...c.a.pos], until: t + 5, t0: t }; K.later(g, t + 5, () => { if (k.yE && k.yE.t0 === t) yRet(g, c.a); }); } },
            { dash: 'point', d: 3 }, { buff: 'ms', v: .2, dur: 5 }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const tg = foes.filter((q: MatchPlayer) => D(q, a) < 6.5).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0]; return tg && a.hp > .45 ? { v: .32, tg, to: [...tg.pos] } : null; } },
        { shape: 'self', kind: 'self', hit: 'sure', fx: [], self: [{ call(g: Game, c: any) { yRet(g, c.a); } }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
            const k = K.st(a); if (!k.yE) return null;
            const kill = foes.some((q: MatchPlayer) => q.k3 && q.k3.ym && q.k3.ym.a === a && q.k3.ym.d >= q.hp);
            return a.hp < .3 || kill ? { v: .4, tg: a, to: [...k.yE.body] } : null;
          } },
      ] },
      // R 봉인된 운명: 직선 안 적 모두 · 마지막 챔피언 뒤로 순간 이동 · 0.3초 뒤 끌어당겨 0.75초 띄움
      R: { shape: 'line', r: 1000, w: 225, ct: .75,
        fx: [{ dmg: 'R' }, { cc: 'stun', dur: .3 }, { cc: 'knockup', dur: .75, delay: .3 }],
        after: [{ call(g: Game, c: any) {
          const a = c.a, h = c.hits.filter((q: MatchPlayer) => !q.dead), dx = c.to[0] - a.pos[0], dy = c.to[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1;
          const far = h.length ? Math.max(...h.map((q: MatchPlayer) => D(q, a))) : 1000 / 150;
          Sim3.move(g, a, Sim.clampP([a.pos[0] + dx / Lh * Math.min(1000 / 150, far + 200 / 150), a.pos[1] + dy / Lh * Math.min(1000 / 150, far + 200 / 150)]));
          K.later(g, T(g) + .3, () => h.forEach((q: MatchPlayer) => { if (!q.dead) K.push(g, a, q, { dir: 'toward', d: 5 }, c); }));
        } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return hits.length >= 2 ? .1 : 0; } },
    });

    // 요릭: 무덤(최대 4) → 안개 망령(최대 4) · Q 다음 평타 강화 + 회복(챔피언을 치면 무덤) · Q2 각성(무덤 3개 이상: 망령 일으키기) · W 영혼 행렬(가두기) · E 저주 안개(최대 체력 비례 · 방어력 감소 · 무덤에서 망령) · R 안개의 처녀 + 망령
    //  무덤: Q 강화 평타가 챔피언을 치거나, 라인 · 정글에서 Q로 막타를 치면(웨이브 정리) 그 자리에 생기고 30초 남는다. 각성 · E는 요릭 근처(1000) 무덤만 깨운다
    //  엔진 한계: 망령 · 처녀의 체력은 엔진 공통 소환수 틀(주변 적 수만큼 닳음)로 — 소환수를 노려 치는 판단이 엔진에 없다
    //  엔진 한계: W 벽(부술 수 있는 원형 벽)은 엔진 이동이 스킬 벽을 막지 않아, 벽을 부수고 나오는 시간만큼 1.25초 속박으로
    const grave = (a: MatchPlayer, pos: number[], t: number) => { const k = K.st(a), p: any = [...pos]; p.until = (t ?? (K.g ? T(K.g) : 0)) + 30; (k.gr ||= []).push(p); if (k.gr.length > 4) k.gr.shift(); };
    const gravesNear = (a: MatchPlayer, t: number) => { const k = K.st(a); k.gr = (k.gr || []).filter((p: any) => !(p.until <= t)); return k.gr.filter((p: number[]) => Sim.dist(p, a.pos) < 1000 / 150); };
    const walker = { name: 'walker', hp: 1, max: 4, dur: 30, follow: 1, rng: 1.3, as: .9, fragile: .09, dmg: (a: MatchPlayer, A: any) => ({ p: L(a, 2, 100) + .3 * A.ad }) };
    const raise = (g: Game, a: MatchPlayer, c: any) => { const k = K.st(a), G = gravesNear(a, T(g)); k.gr = k.gr.filter((p: number[]) => !G.includes(p)); G.forEach((p: number[]) => { K.summon(g, a, walker, { ...c, key: 'Q', to: p }); K.st(a).units.slice(-1)[0].pos = [...p]; }); return G.length; };
    K.def('Yorick', {
      dm: { E: { t: 'm', b: [0], r: [[[6, 6.5, 7, 7.5, 8], 'tmax', { ap: 3 }]] } },
      P: {
        // 웨이브 정리에 쓴 Q(엔진 farmTick이 센다)는 막타를 쳐서 무덤을 남긴다
        tick(g: Game, a: MatchPlayer) { const k = K.st(a), n = (a.farmN || {}).Q || 0; if (n > (k.fq ?? n)) grave(a, a.pos, T(g)); k.fq = n; },
        kill(g: Game, a: MatchPlayer, v: MatchPlayer) { if (D(v, a) < 8) grave(a, v.pos, T(g)); },
        death(g: Game, a: MatchPlayer) { K.st(a).gr = []; K.st(a).units = []; },
      },
      Q: { shape: 'self', rad: 250, kind: 'self', use: ['buff'], v: .3,
        self: [{ call(g: Game, c: any) { swing(c.a); } }, { next: { n: 1, add: 'Q', dur: 5, fx: [{ call(g: Game, c: any, q: MatchPlayer) {
          Sim3.heal(g, c.a, L(c.a, 10, 68) + at(c.a, 'Q', [.06, .07, .08, .09, .1])! * (1 - c.a.hp) * MH(c.a)); grave(c.a, q.pos, T(g)); } }] } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'Q', q)); } },
      Q2: { shape: 'self', kind: 'self', hit: 'sure', cd: 1, cdFix: 1, rk: 'Q', noCost: 1, free: 1, fx: [], need: (a: MatchPlayer) => gravesNear(a, K.g ? T(K.g) : 0).length >= 3,
        self: [{ call(g: Game, c: any) { raise(g, c.a, c); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { return foes.some((q: MatchPlayer) => D(q, a) < 6) ? { v: .4, tg: a, to: [...a.pos] } : null; } },
      W: { shape: 'circle', r: 600, rad: 300, land: .75, fx: [{ cc: 'root', dur: 1.25 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return Sim.isCarry(tg) ? .1 : 0; } },
      E: { shape: 'circle', r: 700, rad: 250, land: .5,
        fx: [{ dmg: 'E' }, { slow: .3, dur: 1.5 }, { debuff: 'arm', v: (g: Game, c: any) => -at(c.a, 'E', [.13, .16, .19, .22, .25])!, dur: 4 }, { mark: 'curse', n: 1, max: 1, dur: 4 }],
        after: [{ call(g: Game, c: any) { if (c.hits.length) raise(g, c.a, c); } }] },
      R: { shape: 'circle', r: 600, rad: 200, hit: 'sure', kind: 'self', fx: [],
        self: [{ call(g: Game, c: any) {
          const a = c.a; K.summon(g, a, { name: 'maiden', hp: 1, max: 1, dur: 120, follow: 1, rng: 1.6, as: .8, fragile: .025, dmg: (a2: MatchPlayer, A: any, v: MatchPlayer) => ({ m: [15, 30, 45][rk(a2, 'R') - 1]! + .015 * Sim3.maxHP(v) + .1 * A.ap }) }, { ...c, key: 'R' });
          for (let i = 0; i < rk(a, 'R') + 1; i++) K.summon(g, a, walker, { ...c, key: 'R' });
        } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const tg = foes.filter((q: MatchPlayer) => D(q, a) < 6).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0]; return tg && (f.size >= 4 || foes.length >= 2 || tg.hp < .6) ? { v: .5, tg, to: [...tg.pos] } : null; } },
    });

    // 유나라: 치명타 추가 마법 · Q 평타마다 마법 + 해방 중첩 8 → 5초 해방(공속 · 주변 적에게 퍼짐) · W 염주 · E 가속 / 초월 상태(R 15초): W2 광선 · E2 돌진 · Q 자동 해방
    const yunUp = (g: Game, a: MatchPlayer, t: number) => K.is(a, 'yunQ', t);
    K.def('Yunara', {
      forms: 1, alt: 'T',
      dm: { W2: { t: 'm', b: [50, 200, 350], r: [[[175, 175, 175], 'ad'], [[75, 75, 75], 'ap']] } },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const t = T(g), q = K.amt(a, 'Q', v, 'Q');
          if (ctx.crit) ctx.r.m += ctx.r.p * (.1 + ctx.A.ap / 1000);
          if (q) ctx.r.m += (q.m || 0) * (yunUp(g, a, t) ? 2 : 1);
          if (!yunUp(g, a, t)) K.addStk(g, a, 'un', 2, 8, 6);
          else foesOf(g, a).filter((x) => x !== v && Sim.dist(x.pos, v.pos) < 2.5).forEach((x) => K.hurt(g, a, x, { p: ctx.A.ad * .3 * (ctx.crit ? 1 + ctx.A.critX : 1) }, ctx.f, 'skill:Q', { auto: true }));
        },
      },
      Q: { shape: 'self', rad: 600, kind: 'self', use: ['buff'], v: .35, cd: 1, cdFix: 1, need: (a: MatchPlayer) => K.stk(a, 'un') >= 8,
        self: [{ buff: 'as', v: (g: Game, c: any) => at(c.a, 'Q', [.25, .35, .45, .55, .65]), dur: 5, id: 'yunQas' }, { buff: 'yunQ', v: 1, dur: 5 }, { call(g: Game, c: any) { K.st(c.a).stk.un = { n: 0 }; swing(c.a); } }] },
      W: { shape: 'line', r: 1150, w: 120, spd: 2150, fx: [{ dmg: 'W' }, { slow: .5, dur: 1.5 }] },
      // E 칸메이의 걸음: 유령 + 이동 속도 (적에게 다가갈 때 더) — 붙은 근접 적에게서 벗어나거나 쫓을 때
      E: { shape: 'self', kind: 'self', hit: 'sure', fx: [], self: [{ buff: 'ms', v: (g: Game, c: any) => at(c.a, 'E', [.5, .55, .6, .65, .7]), dur: 2 }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const m = melee(a, foes).length, lo = foes.find((q: MatchPlayer) => q.hp < .3 && D(q, a) > a.rng + .5 && D(q, a) < a.rng + 4); return m || (a.hp < .4 && foes.some((q: MatchPlayer) => D(q, a) < 5)) ? { v: .3, tg: a, to: [...a.pos] } : lo ? { v: .2, tg: a, to: [...a.pos] } : null; } },
      W2: { shape: 'line', r: 1150, w: 160, spd: 3500, rk: 'R', noCost: 1, fx: [{ dmg: 'W2', rk: 'R' }, { slow: .5, dur: 1 }] },
      E2: { shape: 'self', kind: 'dash', hit: 'sure', noCost: 1, fx: [],
        self: [{ call(g: Game, c: any) { const a = c.a, m = melee(a, c.foes || []).length; if (m || a.hp < .4) K.dash(g, a, { dash: 'away', d: 3 }, c); else if (c.tg && c.tg !== a) Sim3.moveToward(g, a, c.tg.pos, Math.max(0, Math.min(3, D(c.tg, a) - a.rng + .5))); swing(a); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const m = melee(a, foes).length, lo = foes.filter((q: MatchPlayer) => q.hp < .35 && D(q, a) > a.rng && D(q, a) < a.rng + 3.5).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0]; return m || a.hp < .4 ? { v: .3, tg: a, to: [...a.pos] } : lo ? { v: .25, tg: lo, to: [...lo.pos] } : null; } },
      // R 초월: 15초 동안 W → W2 · E → E2 · Q 해방 상태. 들어갈 때 · 나올 때 W 쿨 80% 감소 · E 초기화
      R: { shape: 'self', kind: 'self', hit: 'sure', fx: [], use: ['onFight'], v: .45,
        self: [{ call(g: Game, c: any) {
          const a = c.a, t = T(g), cdx = () => { a.cd2.W = t + Math.max(0, (a.cd2.W || 0) - T(g)) * .2; a.cd2.W2 = T(g) + Math.max(0, (a.cd2.W2 || 0) - T(g)) * .2; a.cd2.E = a.cd2.E2 = 0; };
          K.st(a).form = 'T'; K.add(g, a, 'yunQ', 1, 15, a); K.add(g, a, 'as', at(a, 'Q', [.25, .35, .45, .55, .65]), 15, a, { id: 'yunQas' }); cdx();
          K.later(g, t + 15, () => { K.st(a).form = ''; a.cd2.W = T(g) + Math.max(0, (a.cd2.W2 || 0) - T(g)) * .2; a.cd2.E = 0; });
        } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < a.rng + 3).length; return n && (f.size >= 4 || foes.some((q: MatchPlayer) => q.hp < .5)) ? { v: .45, tg: a, to: [...a.pos] } : null; } },
    });

    // 유미: W 아군에게 붙기(대상 지정 불가 · 함께 이동) · Q 붙어 있으면 강화 미사일 · E 보호막 + 공속(붙은 아군에게) · R 5번 파도(적 피해 · 둔화 중첩, 아군 회복) · 패시브 주기적 회복
    //  붙기는 토글 — 0.25초마다(엔진 이동 틱) 아군 자리로 옮기고 대상 지정 불가를 이어 붙인다
    //  엔진 한계: 싸움 밖 이동은 운영 엔진이 선수마다 따로 움직여, 싸움이 끝나면 떨어진다
    const anc = (a: MatchPlayer) => { const k = K.st(a), x = k.anc; return k.tog.W && x && !x.dead ? x : null; };
    const yuHeal = (g: Game, a: MatchPlayer) => { const k = K.st(a), t = T(g); if (t < (k.pAt || 0)) return; k.pAt = t + L(a, 20, 8); const v = L(a, 20, 110) + .25 * K.stat(a).ap; Sim3.heal(g, a, v); const x = anc(a); if (x) Sim3.heal(g, x, v); };
    K.def('Yuumi', {
      dm: { Q2: { t: 'm', b: [80, 140, 200, 260, 320, 380], r: [[[30, 30, 30, 30, 30, 30], 'ap']] } },
      P: {
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if (hits.length) yuHeal(g, a); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (anc(a)) { ctx.miss = true; return; } yuHeal(g, a); },
        tick(g: Game, a: MatchPlayer) { if (!K.st(a).tog.W) K.st(a).anc = null; },
      },
      // 엔진 한계: 붙어 있을 때 마우스로 조종하는 미사일 — 조준 실력(명중 확률)은 엔진 몫이라, 조종해서 거의 맞히는 것으로 보고 대상 지정처럼
      //  혼자일 때는 보통 투사체(빗나갈 수 있음)
      Q: { modes: {
        solo: { shape: 'line', r: 1150, w: 120, spd: 1200, stop: 1, need: (a: MatchPlayer) => !anc(a), fx: [{ dmg: 'Q' }, { slow: .2, dur: 1 }] },
        att: { shape: 'line', r: 1150, w: 120, spd: 1200, stop: 1, hit: 'sure', need: (a: MatchPlayer) => !!anc(a), fx: [{ dmg: 'Q2', rk: 'Q' }, { slow: .55, dur: 1.5 }] },
      } },
      W: { shape: 'ally', kind: 'ally', r: 700, hit: 'sure', cd: 1, cdFix: 1, noCost: 1,
        toggle: { rad: 9000, every: .25, linger: 9999, self: [{ call(g: Game, c: any) {
          const a = c.a, k = K.st(a), x = k.anc;
          if (!x || x.dead) { k.anc = null; k.tog.W = false; K.clear(a, (s: any) => s.id === 'yuW'); return; }
          a.pos = [...x.pos]; K.add(g, a, 'untarget', 1, .5, a, { id: 'yuW' });
        } }] },
        self: [{ call(g: Game, c: any) { const a = c.a, x = c.ally && c.ally !== a ? c.ally : null; if (!x) { K.st(a).tog.W = false; return; } K.st(a).anc = x; a.pos = [...x.pos]; K.add(g, a, 'untarget', 1, .5, a, { id: 'yuW' }); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) {
          if (anc(a)) return null;
          const L2 = us.filter((x: MatchPlayer) => x !== a && !x.dead && D(x, a) < 700 / 150 + 1.5).sort((x: MatchPlayer, y: MatchPlayer) => (Sim.isCarry(y) ? 1 : 0) - (Sim.isCarry(x) ? 1 : 0) || x.hp - y.hp);
          return L2[0] ? { v: .6, tg: L2[0], to: [...L2[0].pos], ally: [L2[0]] } : null;
        } },
      E: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) {
          const a = c.a, w = anc(a) || a, A = K.stat(a);
          Sim3.addShield(g, w, (at(a, 'E', [65, 90, 115, 140, 165])! + .3 * A.ap) / MH(w), 3);
          K.add(g, w, 'as', at(a, 'E', [.25, .275, .3, .325, .35])! + .0008 * A.ap, 3, a, { id: 'yuE' });
          if (w.mpMax) w.mpCur = Math.min(w.mpMax, w.mpCur + at(a, 'E', [20, 24, 28, 32, 36])! * (1 + (1 - w.mpCur / w.mpMax)));
        } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const w = anc(a) || a, inc = Sim3.incoming(g, w, foes); return inc > 0 || foes.some((q: MatchPlayer) => D(q, w) < w.rng + 1.5) ? { v: .3 + Math.min(.2, inc * 2), tg: a, to: [...a.pos] } : null; } },
      // R 마지막 장: 3.5초 채널링 · 0.7초마다 파도 (처음 맞으면 100%, 다음부터 25%) · 둔화 10%씩 최대 50% · 맞은 아군 회복
      R: { shape: 'line', r: 1100, w: 450, spd: 3000, chan: 2.8, every: .7,
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { yuWave(g, c, q, 1); } }],
        after: [{ call(g: Game, c: any) { yuAlly(g, c); } }],
        tick: [{ call(g: Game, c: any, q: MatchPlayer) { yuWave(g, c, q, .25); yuAlly(g, c); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * (.5 + .125 * 4) * .8; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return hits.length >= 2 ? .1 : 0; } },
    });
    function yuWave(g: Game, c: any, q: MatchPlayer, x: number) {
      const k = K.st(q); k.yuR = k.yuR && k.yuR.a === c.a && k.yuR.until > T(g) ? k.yuR : { a: c.a, n: 0 }; k.yuR.n++; k.yuR.until = T(g) + 1.5;
      K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'R', q), .5 * x), c.f, 'skill:R');
      K.add(g, q, 'ms', -Math.min(.5, .1 * k.yuR.n), 1.25, c.a, { id: 'yuR' });
    }
    function yuAlly(g: Game, c: any) {
      const a = c.a, k = K.st(a), t = T(g); if (k.yuH === t) return; k.yuH = t;
      const to = c.to || a.pos, end = Sim3.past(a.pos, to, 1100 / 150), v = [30, 40, 50][rk(a, 'R') - 1]! + .1 * K.stat(a).ap;
      usOf(g, a).forEach((x) => { if (x !== a && Sim3.seg(a.pos, end, x.pos) < 450 / 300 + .8) Sim3.heal(g, x, v * (x === anc(a) ? 1.3 : 1)); });
    }

    // 자헨 (신챔 — 공식 수치가 데이터에 없어 js/champs3.js DM 표 · 스킬 설명으로 정함)
    //  패시브 결심: 챔피언을 치면 중첩 · 중첩당 공격력 · 가득 차면 공격력 더 + 부활 / Q 다음 평타 두 번 + 회복 → 다시 쓰면 다음 평타 띄움 / W 내질러 끌어당김 / E 돌진 후 주변 베기 / R 날아올랐다 내려찍기 + 피해 비례 회복
    //  엔진 한계(데이터 없음): 결심 최대 10중첩 · 중첩당 공격력 1~3 · 가득 차면 2배 + 180초에 한 번 부활(체력 30%) / Q 회복 = Q 피해의 30% / E 피해 표 · R 피해 감소 30% · R 회복 25%는
    //   공식 수치가 공개 데이터(js/champs3.js · data/skill-dmg.json)에 없어 스킬 설명으로 정한 값. 수치가 들어오면 dm · 이 값들만 바꾸면 된다
    //  R은 날아오르는 동안 피해 감소(대상 지정 불가 아님) → 내려찍기
    const zaRes = (g: Game, a: MatchPlayer) => {
      const n = K.addStk(g, a, 'res', 1, 10, 8), full = n >= 10, k = K.st(a), t = T(g);
      K.add(g, a, 'adF', n * L(a, 1, 3) * (full ? 2 : 1), 8, a, { id: 'zaP' });
      if (full && t - (k.zRv ?? -999) > 180 && !K.is(a, 'revive', t)) { k.zRv = t; K.add(g, a, 'revive', .3, 8, a, { id: 'zaRv' }); }
    };
    K.def('Zaahen', {
      dm: {
        Q: { t: 'p', b: [60, 95, 130, 165, 200], r: [[[110, 110, 110, 110, 110], 'bad']] },
        W: { t: 'p', b: [50, 85, 120, 155, 190], r: [[[70, 70, 70, 70, 70], 'bad']] },
        E: { t: 'p', b: [50, 80, 110, 140, 170], r: [[[60, 60, 60, 60, 60], 'bad']] },
        R: { t: 'p', b: [150, 250, 350], r: [[[100, 100, 100], 'bad']] },
      },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer) { zaRes(g, a); },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if (hits.length) zaRes(g, a); },
      },
      Q: { win: 5, stages: [
        { shape: 'self', rad: 250, kind: 'self', use: ['buff'], v: .35,
          self: [{ call(g: Game, c: any) { swing(c.a); } }, { next: { n: 1, add: 'Q', dur: 5, fx: [{ call(g: Game, c: any, q: MatchPlayer) {
            const A = K.stat(c.a); K.hurt(g, c.a, q, { p: A.ad }, c.f, 'auto', { auto: true });
            const d = K.amt(c.a, 'Q', q); if (d) Sim3.heal(g, c.a, Sim3.frac(c.a, q, d) * MH(q) * .3);
          } }] } }],
          dmgEst(g: Game, a: any, q: any) { const A = K.stat(a); return Sim3.frac(a, q, K.amt(a, 'Q', q)) + Sim3.frac(a, q, { p: A.ad }); } },
        { shape: 'self', rad: 250, kind: 'self', hit: 'sure', fx: [],
          self: [{ call(g: Game, c: any) { swing(c.a); } }, { next: { n: 1, add: 'Q', dur: 5, fx: [{ cc: 'knockup', dur: .75 }] } }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < a.rng + 1.5); return n.length ? { v: .3, tg: a, to: [...a.pos] } : null; } },
      ] },
      W: { shape: 'line', r: 900, w: 140, spd: 1600, stop: 1, fx: [{ dmg: 'W' }, { cc: 'pull', dur: .5, d: 2.5 }, { slow: .3, dur: 1 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return D(tg, a) > 2.5 ? .1 : -.1; } },
      E: { shape: 'circle', r: 450, rad: 300, hit: 'sure', kind: 'dash', self: [{ dash: 'point', d: 3 }], fx: [{ dmg: 'E' }] },
      R: { shape: 'circle', r: 600, rad: 350, land: .75, kind: 'atk',
        self: [{ buff: 'dr', v: .3, dur: .75 }, { dash: 'point', d: 4 }],
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { c.zd = (c.zd || 0) + dealt(g, c.a, q, K.amt(c.a, 'R', q), c.f, 'skill:R'); } }],
        after: [{ call(g: Game, c: any) { if (c.zd) Sim3.heal(g, c.a, c.zd * .25); c.zd = 0; } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return .1 + (hits.length >= 2 ? .15 : 0) + (tg.hp < .45 ? .15 : 0) + (a.hp < .5 ? .05 : 0); } },
    });

    // 자크: 스킬이 맞으면 젤리 조각(주우면 최대 체력 4~8% 회복 · W 재사용 대기 1초 감소) · 세포 분열(300초) · Q 늘어나는 주먹(다음 평타가 두 번째 타격) · W 폭발(최대 체력 비례) · E 충전 도약(띄움) · R 네 번 튕기기(첫 번은 밀어냄)
    //  젤리: 스킬이 적을 맞힐 때마다(E는 챔피언마다 하나 더) 대상 둘레 1.5~2.5 칸에 떨어져 6초 남는다. 자크가 닿으면 줍고, 2.5칸 안이면 1초 동안 걸어가 줍는다
    //  세포 분열: 죽을 피해를 받으면 8초 동안 작은 젤리 넷(하나에 최대 체력 12%)으로 갈라진다(정지 · 대상 지정 불가). 근처 적의 평타가 젤리를 깨고,
    //   8초 뒤 남은 젤리 체력 비율만큼(최대 체력 10~50%, 레벨) 되살아난다. 다 깨지면 죽는다 — 젤리 하나의 체력 비율(12%)은 공개 데이터가 없어 정한 값
    //  E: 사거리 1200~1800(랭크) · 충전 0.9~1.3초. 노린 곳까지 닿는 만큼만 충전하고, 날아가는 속도 1350. 띄움은 충전에 따라 0.5~1초
    const goo = (g: Game, a: any, q: any, n: any = 1) => { const k = K.st(a), t = T(g); for (let i = 0; i < n; i++) { const an = g.r() * Math.PI * 2 + i * 2.1, d = 1.5 + ((g.r() + i * .37) % 1); (k.goo ||= []).push({ pos: Sim.clampP([q.pos[0] + DMath.cos(an) * d, q.pos[1] + DMath.sin(an) * d]), until: t + 6 }); } };
    const gooEat = (g: Game, a: any, x: any) => { Sim3.heal(g, a, L(a, .04, .08) * MH(a)); a.cd2.W = Math.max(T(g), (a.cd2.W || 0) - 1); K.st(a).goo = K.st(a).goo.filter((y: any) => y !== x); };
    const zacE = (a: any) => ({ R: at(a, 'E', [1200, 1350, 1500, 1650, 1800]), C: at(a, 'E', [.9, 1, 1.1, 1.2, 1.3]) });
    const zacSplit = (g: Game, v: any, src: any) => {
      const t = T(g), k = K.st(v), M = MH(v), blobs = [.12, .12, .12, .12].map((x) => x * M), tot = blobs.reduce((x: any, y) => x + y, 0);
      k.blob = t; k.split = 1;
      K.add(g, v, 'stasis', 1, 8, v, { id: 'rev:zacP' });   // 경기 화면이 'rev:zacP'를 초록 덩어리 넷으로 그린다
      K.add(g, v, 'untarget', 1, 8, v, { id: 'zacSplitU' }); v.cc = Math.max(v.cc || 0, t + 8);
      let last = src;
      const step = (n: any) => {
        if (v.dead) { k.split = 0; return; }
        const tt = T(g), en = g.pl.filter((q) => q.side !== v.side && !q.dead && !q.recall && D(q, v) < Math.max(3, (q.rng || 1) + 1) && K.canAct(q, tt, 'atk') && !((q.cc || 0) > tt));
        for (const q of en) {   // 0.5초 동안 그 적의 평타 피해 (방어력 · 마저는 자크 것)
          const A = K.stat(q); if (!A) continue; let d = Sim3.frac(q, v, { p: A.ad }) * M * A.as * .5;
          while (d > 0 && blobs.some((x) => x > 0)) { const i = blobs.findIndex((x) => x > 0), h = Math.min(d, blobs[i]!); blobs[i]! -= h; d -= h; last = q; }
        }
        const left = blobs.reduce((x: any, y) => x + Math.max(0, y), 0);
        if (left <= 0 || n >= 16) {
          k.split = 0; K.clear(v, (x: any) => x.id === 'rev:zacP' || x.id === 'zacSplitU'); v.cc = Math.min(v.cc || 0, tt); v.stasis = Math.min(v.stasis || 0, tt);
          if (left <= 0) { Sim3.deal(g, last || src, v, v.hp + 1, g.fights.find((x) => x.mem.has(v)), { tag: 'skill' }); return; }
          v.hp = Math.max(.02, L(v, .1, .5) * left / tot); return;
        }
        K.later(g, tt + .5, () => step(n + 1));
      };
      K.later(g, t + .5, () => step(1));
    };
    // 죽을 피해를 받으면 세포 분열: 엔진 피해(Sim3.deal)를 바깥에서 감싸 부활 · 죽지 않음 처리보다 먼저 본다 (보호막 · 피해 감소를 빼고도 죽을 때만)
    if (typeof Sim3 !== 'undefined') { const deal0 = Sim3.deal; Sim3.deal = function (g: Game, a: MatchPlayer, v: MatchPlayer, fr: number, f: Fight | null | undefined, opt: any) {
      if (v && v.c === 'Zac' && !v.dead && fr > 0 && v.k3 && K.S.Zac) {
        const t = T(g), k = K.st(v), sh = v.sh && v.sh.until > g.t ? v.sh.v : 0, dr = Math.min(.9, K.sum(v, 'dr', t));
        if (!k.split && t - (k.blob ?? -999) > 300 && !K.is(v, 'stasis', t) && !K.is(v, 'revive', t) && !K.is(v, 'nodie', t) && fr * (1 - dr) >= v.hp + sh) { zacSplit(g, v, a); return 0; }
      }
      return deal0.call(this, g, a, v, fr, f, opt);
    }; }
    K.def('Zac', {
      P: {
        init(g: Game, a: any) { K.st(a).blob = -999; },
        tick(g: Game, a: any) {
          const k = K.st(a), t = T(g);
          // 젤리 줍기: 닿아 있으면 바로, 2.5칸 안이면 걸어가서 (1초에 하나)
          k.goo = (k.goo || []).filter((x: any) => x.until > t);
          if (k.split || (a.cc || 0) > t || !k.goo.length) return;
          const x = k.goo.slice().sort((p: any, q: any) => Sim.dist(p.pos, a.pos) - Sim.dist(q.pos, a.pos))[0], d = Sim.dist(x.pos, a.pos);
          if (d < 1) gooEat(g, a, x); else if (d < 2.5 && K.canAct(a, t, 'mv')) { Sim3.move(g, a, x.pos); gooEat(g, a, x); }
        },
        cast(g: Game, a: any, sk: any, hits: any) { if (!hits.length || sk.key === 'R' || sk.key === 'E') return; hits.forEach((q: any) => goo(g, a, q)); },
      },
      Q: { shape: 'line', r: 800, w: 120, spd: 2800, stop: 1,
        fx: [{ dmg: 'Q', x: .5 }, { slow: .4, dur: .5 }],
        after: [{ if: (g: Game, c: any) => c.hits.length > 0, next: { n: 1, dur: 2, fx: [{ dmg: 'Q', x: .5 }, { slow: .4, dur: .5 }, { move: 'toward', d: 2 }] } }, { call(g: Game, c: any) { if (c.hits.length) swing(c.a); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * .5; } },
      W: { shape: 'self', rad: 350, hit: 'sure', fx: [{ dmg: 'W' }] },
      E: { shape: 'circle', r: 1800, rad: 300, kind: 'dash', use: ['engage'],
        hits(a: any, to: any, tg: any, foes: any) { return Sim.dist(a.pos, to) <= zacE(a).R! / 150 + .5 ? foes.filter((q: any) => Sim.dist(q.pos, to) < 300 / 150 + .8) : []; },
        self: [{ call(g: Game, c: any) {
          const a = c.a, E = zacE(a), to = [...c.to], d = Math.min(E.R! / 150, Sim.dist(a.pos, to)), ch = Math.max(.25, E.C! * d * 150 / E.R!), fl = d * 150 / 1350, t = T(g);
          a.castUntil = Math.max(a.castUntil || 0, t + ch + fl);
          K.later(g, t + ch, () => { if (!a.dead && K.canAct(a, T(g), 'dash')) Sim3.moveToward(g, a, to, d); else c.zx = 1; });
          K.later(g, t + ch + fl, () => {
            if (a.dead || c.zx) return; const up = .5 + .5 * ch / E.C!;
            foesOf(g, a).filter((q) => Sim.dist(q.pos, to) < 300 / 150 + .8 && !K.untargetable(q, T(g))).forEach((q) => { K.hurt(g, a, q, K.amt(a, 'E', q), c.f, 'skill:E'); K.add(g, q, 'knockup', 1, up, a); goo(g, a, q, 2); });
          });
        } }],
        fx: [{ dmg: 'E', if: () => false }, { cc: 'knockup', dur: 1, if: () => false }],   // 실제 피해 · 띄움은 착지 때 (위) — 여기는 쓰는 때 판단용
        bonus(g: Game, a: any, tg: any) { return Sim.isCarry(tg) ? .08 : 0; } },
      R: { shape: 'self', rad: 300, hit: 'sure',
        fx: [{ dmg: 'R', x: .4 }, { cc: 'knockback', dur: 1, d: 1.6 }, { slow: .2, dur: 1 }, { call(g: Game, c: any, q: any) { (K.st(c.a).zr ||= new Set()).add(q); goo(g, c.a, q); } }],
        self: [{ call(g: Game, c: any) { K.st(c.a).zr = new Set(); } }, { buff: 'ms', v: .35, dur: 3 }],
        after: [{ zone: { rad: 300, dur: 3.1, every: 1, first: 1, at: 'self', follow: 1, fx: [{ call(g: Game, c: any, q: any) {
          const S = (K.st(c.a).zr ||= new Set()), first = !S.has(q); S.add(q);
          K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'R', q), first ? .4 : .2), c.f, 'skill:R');
          if (first) { K.add(g, q, 'knockback', 1, 1, c.a); K.push(g, c.a, q, { dir: 'away', d: 1.6 }, c); K.add(g, q, 'ms', -.2, 1, c.a, { id: 'zacR' }); }
          goo(g, c.a, q);
        } }] } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .4; } },
    });

    // 제리: 평타 = 약한 전기(체력 낮은 대상 처형) · 충전이 가득하면 강한 한 방 · Q 연사(평타 대신, 재사용 대기 = 1 / 공속) · W 레이저 둔화 · E 돌진 + 번개탄(관통 · 추가 마법) · R 주변 피해 → 과충전(공속 상한 넘김 · Q 연쇄)
    //  엔진 한계: 충전(실제: 움직인 거리 · Q를 쏠 때 쌓임)은 이동 거리당 충전량 공개 수치가 없어, 싸움을 시작할 때 가득 · 5초마다 다시 가득으로
    //  W: 펄스가 적보다 먼저 지형(벽)에 닿으면 사거리 2700 레이저로 퍼져 그 직선의 적 모두에게 치명타 피해
    const zeriAS = (a: MatchPlayer) => { const A = CStats.now(a), t = K.g ? T(K.g) : 0, on = K.is(a, 'zeriR', t); return Math.min(1.5 + (on ? .3 : 0), A.as * (1 + K.sum(a, 'as', t))); };
    // W 경로: 1200 안에서 첫 적보다 벽이 먼저면 레이저(2700, 관통)
    const zeriW = (a: MatchPlayer, to: Pt, foes: MatchPlayer[]) => {
      const g = K.g, dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, ux = dx / Lh, uy = dy / Lh, R = 1200 / 150;
      const on = (q: MatchPlayer, len: number) => Sim3.seg(a.pos, [a.pos[0] + ux * len, a.pos[1] + uy * len], q.pos) < 80 / 300 + .8;
      const first = foes.filter((q: MatchPlayer) => !q.dead && on(q, R)).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0];
      let wall = null; if (g) for (let s2 = .25; s2 <= R; s2 += .25) if (K.isWall(g, [a.pos[0] + ux * s2, a.pos[1] + uy * s2])) { wall = s2; break; }
      if (wall != null && (!first || wall < D(first, a) - .3)) return { laser: true, hits: foes.filter((q: MatchPlayer) => !q.dead && Sim3.seg(a.pos, [a.pos[0] + ux * 2700 / 150, a.pos[1] + uy * 2700 / 150], q.pos) < 100 / 300 + .8) };
      return { laser: false, hits: first ? [first] : [] };
    };
    K.def('Zeri', {
      P: {
        fight(g: Game, a: MatchPlayer) { K.st(a).zc = 0; },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), t = T(g), A = ctx.A;
          if (t >= (k.zc || 0)) { k.zc = t + 5; ctx.r = { p: 0, m: L(a, 75, 160) + 1.1 * A.ap + L(a, .01, .11) * MH(v), t: 0 }; return; }
          if (v.hp * MH(v) < L(a, 60, 150) + .18 * A.ap) { ctx.r = { p: 0, m: 0, t: MH(v) * 2 }; return; }   // 약한 전기: 처형
          // 제리는 평타 대신 Q를 연사한다: 방금 스킬로 Q를 쐈으면 이 평타는 없고, 아니면 이 평타가 Q 한 번 (물리 · 치명타)
          if (t - (k.last.Q ?? -9) < 1 / zeriAS(a)) { ctx.miss = true; return; }
          const q = K.amt(a, 'Q', v); ctx.r = { p: (q.p || 0) * (ctx.crit ? 1 + A.critX : 1), m: 0, t: 0 };
        },
      },
      Q: { shape: 'line', r: 825, w: 80, spd: 2600, noCost: 1, cd(a: MatchPlayer) { return 1 / zeriAS(a); }, cdFix: 1,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const t = T(K.g), end = Sim3.past(a.pos, to, 825 / 150 + 1), h = foes.filter((q: MatchPlayer) => Sim3.seg(a.pos, end, q.pos) < 80 / 300 + .8).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a)); return K.is(a, 'zeriE', t) ? h : h.slice(0, 1); },
        fx: [{ call(g: Game, c: any, q: MatchPlayer) {
          const a = c.a, A = K.stat(a), t = T(g), first = c.hits[0] === q, cx = 1 + (A.crit || 0) * A.critX;
          K.hurt(g, a, q, K.scale(K.amt(a, 'Q', q), cx * (first ? 1 : at(a, 'E', [.8, .85, .9, .95, 1]))!), c.f, 'skill:Q');
          if (first && K.is(a, 'zeriE', t)) K.hurt(g, a, q, K.scale(K.amt(a, 'E', q), 1 + .85 * (A.crit || 0)), c.f, 'skill:E');
          if (first && K.is(a, 'zeriR', t)) foesOf(g, a).filter((x) => x !== q && Sim.dist(x.pos, q.pos) < 650 / 150 && !K.untargetable(x, t)).slice(0, 4).forEach((x) => K.hurt(g, a, x, { p: A.ad * .4 * cx }, c.f, 'skill:Q'));
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { const A = K.stat(a); return Sim3.frac(a, q, K.amt(a, 'Q', q)) * (1 + (A.crit || 0) * A.critX); } },
      W: { shape: 'line', r: 1200, w: 80, spd: 2500,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return zeriW(a, to as Pt, foes).hits; },
        fx: [{ dmg: 'W', xf: (g: Game, c: any) => (zeriW(c.a, c.to, c.foes || []).laser ? 1 + K.stat(c.a).critX : 1) }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -at(c.a, 'W', [.3, .35, .4, .45, .5])!, 2, c.a, { id: c.a.c + ':slow' }); } }] },
      E: { shape: 'self', kind: 'dash', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) { const a = c.a; if (melee(a, c.foes || [], 3).length || a.hp < .4) K.dash(g, a, { dash: 'away', d: 2.4 }, c); else if (c.tg && c.tg !== a && D(c.tg, a) > a.rng - 1) Sim3.moveToward(g, a, c.tg.pos, Math.min(2.4, D(c.tg, a) - a.rng + 1)); a.cd2.Q = 0; swing(a); } },
          { buff: 'zeriE', v: 1, dur: 5 }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const m = melee(a, foes, 3).length, tg = foes.filter((q: MatchPlayer) => D(q, a) < a.rng + 4).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0]; return m || (a.hp < .4 && tg) ? { v: .35, tg: a, to: [...a.pos] } : tg && (f.size >= 4 || tg.hp < .5) ? { v: .25, tg, to: [...tg.pos] } : null; } },
      R: { shape: 'self', rad: 825, hit: 'sure', fx: [{ dmg: 'R' }],
        after: [{ if: (g: Game, c: any) => c.hits.length > 0, call(g: Game, c: any) { K.add(g, c.a, 'zeriR', 1, 5, c.a); K.add(g, c.a, 'as', .3, 5, c.a, { id: 'zeriRas' }); K.add(g, c.a, 'asUncap', 1, 5, c.a); K.add(g, c.a, 'ms', .1, 5, c.a, { id: 'zeriRms' }); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return .15 + (hits.length >= 2 ? .1 : 0); } },
    });

    // 직스: 12초마다 다음 평타 추가 마법 (스킬마다 4~6초 감소) · Q 튕기는 폭탄 · W 폭약(적은 밀어내고, 자기 발밑이면 직스가 튕겨 도망) · E 지뢰밭 · R 메가 폭탄(맵 전체 5000, 중심 밖 65%)
    //  Q: 850 안 노린 곳에 떨어진 뒤 325 · 225를 더 튀어 나간다(최대 1400). 떨어지는 자리마다 보고 적이 있는 첫 자리에서 터진다
    //  E: 지뢰 10개(가운데 1 · 안쪽 고리 3 · 바깥 고리 6)를 10초 깔아 두고, 적 챔피언이 닿은 지뢰가 터진다. 같은 대상에게 두 번째 지뢰부터 40%
    //  엔진 한계: W 포탑 처형은 포탑이 운영 엔진 몫이라 싸움 계층에서는 다루지 않는다
    const zgQ = (a: MatchPlayer, to: Pt, foes: MatchPlayer[]) => {
      const dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, ux = dx / Lh, uy = dy / Lh, d = Lh * 150;
      const d1 = d > 1175 ? Math.min(850, d - 550) : d > 850 ? d - 325 : d, R = 240 / 150 + .8;
      for (const s2 of [d1, d1 + 325, d1 + 550]) { const p = [a.pos[0] + ux * s2 / 150, a.pos[1] + uy * s2 / 150], h = foes.filter((q: MatchPlayer) => !q.dead && Sim.dist(q.pos, p) < R); if (h.length) return { at: p, hits: h }; }
      return { at: null, hits: [] };
    };
    const zgMines = (g: Game, a: MatchPlayer, to: Pt) => {
      const t0 = T(g), M = [[0, 0]]; for (let i = 0; i < 3; i++) M.push([DMath.cos(i * 2.094) * 1, DMath.sin(i * 2.094) * 1]); for (let i = 0; i < 6; i++) M.push([DMath.cos(i * 1.047 + .5) * 2, DMath.sin(i * 1.047 + .5) * 2]);
      const mines = M.map((o) => Sim.clampP([to[0] + o[0]!, to[1] + o[1]!])), cnt = new Map();
      const step = () => {
        const t = T(g); if (a.dead || t > t0 + 10 || !mines.length) return;
        for (let i = mines.length - 1; i >= 0; i--) {
          const q = foesOf(g, a).filter((x) => Sim.dist(x.pos, mines[i]) < 1.05 && !K.untargetable(x, t)).sort((x, y) => Sim.dist(x.pos, mines[i]) - Sim.dist(y.pos, mines[i]))[0]; if (!q) continue;
          mines.splice(i, 1); const n = cnt.get(q) || 0; cnt.set(q, n + 1);
          K.hurt(g, a, q, K.scale(K.amt(a, 'E', q), .2 * (n ? .4 : 1)), g.fights.find((x) => x.mem.has(q)), 'skill:E');
          K.add(g, q, 'ms', -at(a, 'E', [.1, .2, .3, .4, .5])!, 1.5, a, { id: a.c + ':slow' });
        }
        K.later(g, t + .25, step);
      };
      K.later(g, t0 + .25, step);
    };
    K.def('Ziggs', {
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(a), t = T(g); if (t < (k.pAt || 0)) return; k.pAt = t + 12; ctx.r.m += L(a, 20, 160) + .5 * ctx.A.ap; },
        cast(g: Game, a: MatchPlayer) { const k = K.st(a); k.pAt = (k.pAt || 0) - (a.lvl >= 13 ? 6 : a.lvl >= 7 ? 5 : 4); },
      },
      Q: { shape: 'circle', r: 1400, rad: 240, spd: 1700, hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return zgQ(a, to as Pt, foes).hits; }, fx: [{ dmg: 'Q' }] },
      W: { modes: {
        hit: { shape: 'circle', r: 1000, rad: 325, spd: 1750, fx: [{ dmg: 'W' }, { cc: 'knockback', dur: .5, d: 0 }, { move: 'center', d: 3.3 }],
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return melee(a, [tg], 3).length ? .1 : 0; } },
        // 자기 발밑에 터뜨려 주변 적은 밀고 직스는 반대로 튕겨 나간다 (도주)
        flee: { shape: 'self', rad: 325, kind: 'self', use: ['fled'], hit: 'sure', fx: [],
          self: [{ call(g: Game, c: any) { foesOf(g, c.a).filter((q) => D(q, c.a) < 325 / 150 + .8 && !K.untargetable(q, T(g))).forEach((q) => { K.hurt(g, c.a, q, K.amt(c.a, 'W', q), c.f, 'skill:W'); K.add(g, q, 'knockback', 1, .5, c.a); K.push(g, c.a, q, { dir: 'away', d: 3 }, c); }); K.dash(g, c.a, { dash: 'away', d: 825 / 150 }, c); } }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const th = foes.filter((q: MatchPlayer) => D(q, a) < Math.max(3, q.rng + 1)); return th.length && (a.hp < .35 || a.fled === f.id) ? { v: .3 + th.length * .08, tg: a, to: [...a.pos] } : null; } },
      } },
      // 지뢰 하나 = 데이터 E 표의 20% (데이터 E는 한 대상이 받을 수 있는 최대치)
      E: { shape: 'circle', r: 900, rad: 335, spd: 1550, fx: [],
        after: [{ call(g: Game, c: any) { zgMines(g, c.a, c.to); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'E', q)) * .2 * 1.8; } },
      R: { shape: 'circle', r: 5000, rad: 525, spd: 2250, land: 1,
        fx: [{ dmg: 'R', xf: (g: Game, c: any, q: MatchPlayer) => (Sim.dist(q.pos, c.to) < 1.4 ? 1 : .65) }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return hits.length >= 2 ? .1 : 0; } },
    });

    // 질리언: Q 시한 폭탄(3초 뒤 폭발 · 같은 대상에 두 개면 바로 터지며 기절) · W 되감기(Q · E 재사용 대기 10초 감소) · E 적 둔화 / 아군 가속 · R 시간 역행(5초 안에 죽을 피해를 받으면 부활)
    //  엔진 한계: 패시브(경험치 병)는 경험치가 운영 엔진 몫이라 싸움 계층에서는 다루지 않는다
    //  R 부활: 죽을 피해를 받으면 2초 정지(스테이시스) 뒤 회복 — 엔진 공통 부활(revive)과 같은 흐름
    const zBomb = (g: Game, c: any, q: MatchPlayer) => {
      const t = T(g), k = K.st(q);
      if (k.zb && k.zb.a === c.a && k.zb.until > t) { k.zb = null; K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'Q', q), 2), c.f, 'skill:Q'); foesOf(g, c.a).filter((x) => Sim.dist(x.pos, q.pos) < 350 / 150 + .5 && !K.untargetable(x, t)).forEach((x) => K.add(g, x, 'stun', 1, at(c.a, 'Q', [1.1, 1.2, 1.3, 1.4, 1.5]), c.a)); return; }
      const b = k.zb = { a: c.a, until: t + 3 };
      K.later(g, t + 3, () => { if (k.zb !== b || q.dead) return; k.zb = null; K.hurt(g, c.a, q, K.amt(c.a, 'Q', q), g.fights.find((x) => x.mem.has(q)), 'skill:Q'); });
    };
    K.def('Zilean', {
      Q: { shape: 'circle', r: 900, rad: 350, fx: [{ call: zBomb }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * .8 * (q.k3 && q.k3.zb && q.k3.zb.a === a ? 2 : 1); },
        mark(g: Game, a: MatchPlayer, hits: MatchPlayer[]) { return hits.some((q: MatchPlayer) => q.k3 && q.k3.zb && q.k3.zb.a === a) ? .3 : 0; } },
      W: { shape: 'self', kind: 'self', hit: 'sure', fx: [], need: (a: MatchPlayer) => ((a.cd2.Q || 0) > T(K.g)) || ((a.cd2.E || 0) > T(K.g)),
        self: [{ cdr: { k: ['Q', 'E'], s: 10 } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const t = T(g), bombed = foes.some((q: MatchPlayer) => q.k3 && q.k3.zb && q.k3.zb.a === a && q.k3.zb.until > t && D(q, a) < 900 / 150 + 1); return (a.cd2.Q || 0) > t + 1 && (bombed || foes.some((q: MatchPlayer) => D(q, a) < 7)) ? { v: bombed ? .45 : .2, tg: a, to: [...a.pos] } : null; } },
      E: { modes: {
        slow: { shape: 'target', r: 550, hit: 'sure', fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -at(c.a, 'E', [.4, .55, .7, .85, .99])!, 2.5, c.a, { id: c.a.c + ':slow' }); } }],
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { const us = usOf(g, a); return (us.some((x) => x !== a && Sim.isCarry(x) && Sim.dist(x.pos, tg.pos) < 3.5) ? .25 : 0) + (tg.hp < .3 ? .15 : 0) + .05; } },
        haste: { shape: 'ally', r: 550, hit: 'sure', kind: 'ally', fx: [],
          self: [{ call(g: Game, c: any) { const w = c.ally || c.a; K.add(g, w, 'ms', at(c.a, 'E', [.4, .55, .7, .85, .99]), 2.5, c.a, { id: 'zilE' }); } }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) {
            const cand = us.filter((x: MatchPlayer) => !x.dead && D(x, a) < 550 / 150 + 1.3);
            const run = cand.filter((x: MatchPlayer) => x.hp < .35 && foes.some((q: MatchPlayer) => D(q, x) < 3)).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0];
            if (run) return part({ v: .35, tg: run, to: [...run.pos], ally: [run] });
            const go = cand.find((x: MatchPlayer) => x !== a && (x.kind === 'dive' || x.kind === 'bruiser') && foes.some((q: MatchPlayer) => q.hp < .35 && D(q, x) < 6 && D(q, x) > x.rng + .5));
            return go ? { v: .25, tg: go, to: [...go.pos], ally: [go] } : null;
          } },
      } },
      R: { shape: 'ally', r: 900, hit: 'sure', kind: 'ally', use: ['save'], saveHp: .3,
        self: [{ call(g: Game, c: any) { const w = c.ally || c.a, v = ([600, 850, 1100][rk(c.a, 'R') - 1]! + 2 * K.stat(c.a).ap) / MH(w); K.add(g, w, 'revive', Math.min(1, v), 5, c.a, { id: 'zilR' }); } }] },
    });

    // 조이: 스킬 뒤 다음 평타 추가 마법 · Q 별(돌려 보내면 날아간 거리만큼 최대 2.5배) · W 주문 도둑(볼트 셋 · 이동 속도) · E 수면 방울(1.4초 뒤 잠, 잠든 대상의 다음 피해 2배) · R 차원문(0.15초 뒤 앞으로 순간 이동, 1초 뒤 돌아옴)
    //  엔진 한계: W 주문 조각(적의 소환사 주문 · 아이템 사용 · 미니언에서 떨어짐)은 소환사 주문 · 아이템 사용 · 미니언이 싸움 계층에 없어, 조각을 주울 만큼(25초마다) 볼트 셋으로
    //  설계: Q는 선수가 쓰는 연계(첫 발을 뒤로 던졌다가 돌려 보내 날아간 거리를 늘린다) 하나로 — 첫 발로 바로 맞히는 쓰임은 넣지 않음
    const zoeQx = (a: MatchPlayer, q: MatchPlayer) => { const tr = 800 + D(q, a) * 150; return .571 + .857 * Math.min(1, tr / 1600); };
    K.def('Zoe', {
      P: {
        cast(g: Game, a: MatchPlayer) { K.st(a).zp = T(g) + 5; },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(a); if ((k.zp || 0) > T(g)) { k.zp = 0; ctx.r.m += L(a, 16, 130) + .2 * ctx.A.ap; } },
        // 수면 방울: 잠든 대상이 받는 다음 피해 2배 (E 피해만큼까지) — 조이가 넣는 피해
        deal(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const z = v.k3 && v.k3.zsl; if (!z || z.a !== a || z.until <= T(g) || !(ctx.fr > 0)) return; if (!((v.cc || 0) >= T(g) - 1e-6)) { v.k3.zsl = null; return; } v.k3.zsl = null; ctx.fr += Math.min(ctx.fr, z.cap); },
      },
      Q: { win: 1.25, stages: [
        { shape: 'self', kind: 'self', hit: 'sure', fx: [],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const tg = foes.filter((q: MatchPlayer) => D(q, a) < 1600 / 150 + .5).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0]; return tg ? { v: .3, tg: a, to: [...a.pos] } : null; } },
        { shape: 'line', r: 1600, w: 140, spd: 2500, gap: .25, fx: [{ dmg: 'Q', xf: (g: Game, c: any, q: MatchPlayer) => zoeQx(c.a, q) }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * (zoeQx(a, q) - 1); } },
      ] },
      W: { shape: 'self', rad: 525, hit: 'sure', cd: 25, cdFix: 1,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < 525 / 150 + .8).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0]; return n ? [n] : []; },
        self: [{ buff: 'ms', v: (g: Game, c: any) => at(c.a, 'W', [.3, .4, .5, .6, .7]), dur: 2.5 }],
        fx: [{ dmg: 'W' }] },
      E: { shape: 'line', r: 800, w: 100, spd: 1850, stop: 1,
        fx: [{ dmg: 'E' }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -at(c.a, 'E', [.1, .15, .2, .25, .3])!, 1.4, c.a, { id: 'zoeE' }); } },
          { delay: 1.4, call(g: Game, c: any, q: MatchPlayer) { if (q.dead) return; const t = T(g); if (K.add(g, q, 'sleep', 1, 2.25, c.a)) { K.add(g, q, 'mr', -.3, 2.25, c.a, { id: 'zoeEmr' }); K.st(q).zsl = { a: c.a, until: t + 2.25, cap: Sim3.frac(c.a, q, K.amt(c.a, 'E', q)) }; } } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'E', q)) * 1.8; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return Sim.isCarry(tg) ? .1 : 0; } },
      // R 차원문 도약: 사거리 밖(Q · E가 닿지 않는) 대상에게 앞으로 넘어갔다 1초 뒤 제자리
      R: { shape: 'self', kind: 'self', hit: 'sure', need0: .03, fx: [],
        self: [{ ret: 1.1 }, { call(g: Game, c: any) { const a = c.a, tg = c.tg && c.tg !== a ? c.tg : null; if (tg) Sim3.moveToward(g, a, tg.pos, Math.min(575 / 150, D(tg, a))); swing(a); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const t = T(g), q = (a.cd2.Q || 0) <= t + .3, e = (a.cd2.E || 0) <= t + .3; if (!q && !e) return null;
          const tg = foes.filter((x: MatchPlayer) => D(x, a) > 800 / 150 + .3 && D(x, a) < (800 + 575) / 150).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0];
          return tg && a.hp > .35 ? { v: .25, tg, to: [...tg.pos] } : null;
        } },
    });

    // 자이라: 씨앗(패시브 주기 · W 충전 2) · Q 가시(씨앗 → 원거리 식물) · E 뿌리(속박 · 씨앗 → 근접 식물, 둔화) · R 덩굴(2초 뒤 띄움 · 식물 광폭화)
    //  식물 공격: 가시 사수(575) · 덩굴 채찍(400) 모두 레벨 20~100 + 주문력 15% 마법 피해, 8초. 덩굴 채찍 둔화(30% · 2초)는 채찍마다 따로 걸려 겹친다
    //  엔진 한계: 식물 체력은 엔진 공통 소환수 틀(주변 적 수만큼 닳음) — 소환수를 노려 치는 판단이 엔진에 없다
    const seeds = (a: MatchPlayer, t: number) => { const k = K.st(a); return (k.sd = (k.sd || []).filter((x: any) => x.until > t)); };
    const seed = (g: Game, a: MatchPlayer, pos: number[], dur: number = 30) => { const S = seeds(a, T(g)); S.push({ pos: [...pos], until: T(g) + dur }); if (S.length > 8) S.shift(); };
    let zyN = 0;
    const plantS = (kind: string, x: number = 1) => { const id = 'zyLash' + (++zyN % 8); return part({ name: kind, hp: 1, dur: 8, follow: false, rng: kind === 'spit' ? 575 / 150 : 400 / 150, as: 1, fragile: .03, x,
      dmg: (a: MatchPlayer, A: any) => ({ m: L(a, 20, 100) + .15 * A.ap }), on: kind === 'lash' ? [{ slow: .3, dur: 2, id }] : null }); };   // 채찍마다 둔화 id가 달라 겹친다
    const sprout = (g: Game, c: any, kind: string, near: any) => { const t = T(g), S = seeds(c.a, t), keep = []; for (const s of S) { if (near(s.pos)) { K.summon(g, c.a, plantS(kind), { ...c, to: s.pos }); K.st(c.a).units.slice(-1)[0].pos = [...s.pos]; } else keep.push(s); } K.st(c.a).sd = keep; };
    K.def('Zyra', {
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).pAt = 0; },
        tick(g: Game, a: MatchPlayer) { const k = K.st(a), t = T(g); if (t < (k.pAt || 0) || a.recall) return; k.pAt = t + L(a, 13.6, 9.05); seed(g, a, [a.pos[0] + (g.r() - .5) * 3, a.pos[1] + (g.r() - .5) * 3]); },
      },
      Q: { shape: 'circle', r: 800, rad: 220, land: .625, fx: [{ dmg: 'Q' }],
        after: [{ call(g: Game, c: any) { const to = c.to; sprout(g, c, 'spit', (p: number[]) => Sim.dist(p, to) < 300 / 150 + .8); } }] },
      W: { shape: 'point', r: 850, hit: 'sure', kind: 'self', ammo: { n: 2, re: [20, 18, 16, 14, 12] }, gapA: .5, fx: [],
        self: [{ call(g: Game, c: any) { const tg = c.tg, a = c.a, p = tg && tg !== a ? Sim3.past(a.pos, tg.pos, Math.min(850 / 150, D(tg, a))) : a.pos; seed(g, a, p, 60); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const t = T(g), tg = foes.filter((q: MatchPlayer) => D(q, a) < 850 / 150 + .5).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0]; if (!tg) return null;
          if (seeds(a, t).some((s: any) => Sim.dist(s.pos, tg.pos) < 2)) return null;
          const soon = (a.cd2.Q || 0) <= t + .5 || (a.cd2.E || 0) <= t + .5; return soon ? { v: .3, tg, to: [...tg.pos] } : null;
        } },
      E: { shape: 'line', r: 1100, w: 140, spd: 1150,
        fx: [{ dmg: 'E' }, { cc: 'root', dur: 1, durF: (g: Game, c: any) => [1, 1.25, 1.5, 1.75, 2][rk(c.a, 'E') - 1] }],
        after: [{ call(g: Game, c: any) { const a = c.a, end = Sim3.past(a.pos, c.to, 1100 / 150); sprout(g, c, 'lash', (p: number[]) => Sim3.seg(a.pos, end, p) < 140 / 300 + .8); } }] },
      R: { shape: 'circle', r: 700, rad: 500,
        fx: [{ dmg: 'R' }, { delay: 2, call(g: Game, c: any, q: MatchPlayer) { if (!q.dead && Sim.dist(q.pos, c.to) < 500 / 150 + .8) K.add(g, q, 'knockup', 1, 1, c.a); } }],
        mark(g: Game, a: MatchPlayer, hits: MatchPlayer[]) { return hits.length * .2 * (Sim.isCarry(hits[0]) ? 1.2 : 1); },
        after: [{ call(g: Game, c: any) { const t = T(g); K.st(c.a).units.forEach((u: any) => { if ((u.name === 'spit' || u.name === 'lash') && u.until > t && Sim.dist(u.pos, c.to) < 500 / 150 + 1) { u.until = t + 8; u.hp = Math.min(1.5, u.hp * 1.5 + .25); u.S = { ...u.S, x: 1.5 }; } }); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return hits.length >= 2 ? .1 : 0; } },
    });
  })();
};
