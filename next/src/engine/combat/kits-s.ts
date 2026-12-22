// 타입 검사 켬 (5단계 정리: 경기 상태 Game · 선수 MatchPlayer는 engine/types.ts, 나머지 인자는 아직 any) — 5단계 1차 옮김: 옛 js/kits3/s.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Sim3 · Kit3 · Items3 · Champs3)를 채운다
//   훅 · Kit3.add 등록 순서가 결과를 정하므로, 설치 순서는 옛 index.html 순서 그대로 (engine/combat/index.ts)
// Kit3 명세: S (형식: js/kit3.js 머리말 · docs/kit3-design.md)
import { DMath } from '../../core/dmath';
import { def } from './def';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict, Pt } from '../types';

export const ENV = ["Sim", "Sim3", "Skills", "CStats", "Champions", "Kit3", "Champs3", "G"] as const;

export const install = (env: Dict) => {
  const { Sim, Sim3, Skills, CStats, Champions, Kit3, Champs3, G } = env;
  (() => {
    if (typeof Kit3 === 'undefined') return;
    const K = Kit3, D = (a: MatchPlayer, b: MatchPlayer) => Sim.dist(a.pos, b.pos), L = (a: MatchPlayer, x: number, y: number) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));
    const T = (g: Game) => K.t(g);
    const rk = (a: MatchPlayer, k: string) => Sim3.rank(a, k), by = (a: MatchPlayer, k: string, arr: number[]) => arr[Math.min(arr.length, rk(a, k)) - 1];
    const mhp = (p: MatchPlayer) => CStats.now(p).maxHP;
    const bHP = (p: MatchPlayer) => { const b = CStats.of(p.c), A = CStats.now(p); return b && A ? Math.max(0, A.maxHP - (b.hp + b.hpL * CStats.grow(p.lvl))) : 0; };
    const bonusAD = (p: MatchPlayer) => (K.stat(p) || {}).bonusAD || 0, ap = (p: MatchPlayer) => (K.stat(p) || {}).ap || 0, ad = (p: MatchPlayer) => (K.stat(p) || {}).ad || 0;
    const hard = (q: MatchPlayer, t: number) => (q.cc || 0) > t + 1e-6 || (!!q.k3 && K.live(q, t).some((x: any) => x.type === 'root' || x.type === 'suppress' || (K.CCT[x.type] || {}).hard));
    const air = (q: MatchPlayer, t: number) => !!q.k3 && K.live(q, t).some((x: any) => (K.CCT[x.type] || {}).air);
    const slowed = (g: Game, q: MatchPlayer) => (q.slow || 0) > g.t || (!!q.k3 && K.live(q, T(g)).some((x: any) => x.type === 'ms' && x.v < 0));
    const foesIn = (g: Game, a: any, f: any) => g.pl.filter((q) => q.side !== a.side && !q.dead && !q.recall && (!f || f.mem.has(q)));
    const near = (g: Game, a: MatchPlayer, at: number[], R: number) => g.pl.filter((q) => q.side !== a.side && !q.dead && !q.recall && Sim.dist(q.pos, at) < R);
    const fwd = (from: Pt, to: Pt, d: number) => { const dx = to[0] - from[0], dy = to[1] - from[1], Lh = DMath.hypot(dx, dy) || 1; return Sim.clampP([from[0] + dx / Lh * d, from[1] + dy / Lh * d]); };
    const reset = { call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } };   // 평타 초기화
    const isCh = (q: MatchPlayer) => !!q && !!q.c;
    const ranged = (p: MatchPlayer) => !!p && ((typeof Champions !== 'undefined' && Champions.byId[p.c]) || {}).attackType === 'RANGED';
    // 싸움 밖 라인 견제(엔진 laneTick)로 쓴 스킬 중 아직 안 본 것: [{ key, hit: [맞은 선수] }] — g.sk에 kit 표시로 남는다
    const lanePokes = (g: Game, a: any) => {
      const k = K.st(a), seen = k.pkSeen ||= new WeakSet(), i = g.pl.indexOf(a), out = [];
      for (const e of g.sk || []) { if (!e.kit || e.i !== i || seen.has(e)) continue; seen.add(e); out.push({ key: e.key, hit: (e.hit || []).map((j: any) => g.pl[j]).filter(isCh) }); }
      return out;
    };
    // 싸움 밖 웨이브 정리(Kit3.farmTick)로 쓴 스킬 횟수가 지난번보다 몇 번 늘었나
    const farmUsed = (a: MatchPlayer, key: string) => { const k = K.st(a), n = (a.farmN || {})[key] || 0, f0 = (k.farm0 ||= {}), d = n - (f0[key] ?? n); f0[key] = n; return Math.max(0, d); };

    // ---------- 엔진 훅 (여러 챔피언이 쓰는 것: 쉔 W 평타 막기 · 세주아니 아군 근접 평타 냉기) ----------
    if (typeof Sim3 !== 'undefined' && !Sim3._k3s) {
      Sim3._k3s = 1;
      Sim3.hook('take', (g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) => { if (ctx.tag === 'auto' && v.k3 && K.is(v, 'shenW', T(g))) ctx.fr = 0; });
      // 세나 E 위장: 평타 · 스킬을 쓰면 풀린다 (1.75초 뒤 다시)
      const unCam = (g: Game, a: MatchPlayer) => { if (a && a.k3 && K.live(a, T(g)).some((s: any) => s.id === 'senE')) { K.st(a).actT = T(g); K.clear(a, (s: any) => s.id === 'senCam'); } };
      Sim3.hook('hit', (g: Game, a: MatchPlayer) => unCam(g, a));
      Sim3.hook('skill', (g: Game, a: MatchPlayer, v: any, c: any) => { if (!(a && a.c === 'Senna' && c && c.s && c.s.key === 'E')) unCam(g, a); });
      Sim3.hook('hit', (g: Game, a: MatchPlayer, v: MatchPlayer) => {
        if (!a || a.c === 'Sejuani' || ranged(a) || v.dead) return;
        const s = g.pl.find((p) => p.c === 'Sejuani' && p.side === a.side && !p.dead && K.S.Sejuani && Sim.dist(p.pos, a.pos) < 1000 / 150 + 1);
        if (s) frost(g, s, v);
      });
    }

    // =====================================================================
    // 사미라: 스타일(서로 다른 공격으로 6중첩) · 근접 칼날 추가 피해 · 묶인 대상 연타 / Q 근접 베기 · 원거리 사격 / W 투사체 막기 2회 베기 / E 돌진 + 공속, 처치 관여 초기화 / R 스타일 6중첩일 때 2초 난사
    const samBlade = (a: MatchPlayer, q: MatchPlayer) => (L(a, 2, 19) + ad(a) * L(a, .035, .105)) * (1 + (1 - q.hp));
    const bladeFx = { call(g: Game, c: any, q: MatchPlayer) { K.hurt(g, c.a, q, { m: samBlade(c.a, q) }, c.f, 'skill:P'); } };
    const style = (g: Game, a: MatchPlayer, type: string) => {
      const k = K.st(a); if (k.styT === type) { if (K.stk(a, 'style')) K.addStk(g, a, 'style', 0, 6, 6); return; }
      k.styT = type; const n = K.addStk(g, a, 'style', 1, 6, 6);
      K.add(g, a, 'ms', n * L(a, .0275, .035), 6, a, { id: 'samStyle' });
    };
    const samCrit = (g: Game, c: any) => { const cr = (K.stat(c.a) || {}).crit || 0; return cr > 0 && g.r() < cr ? 1.25 : 1; };   // Q · R 한 발마다 치명타 판정 (치명타면 125%)
    // 투사체 스킬인가: 그 키의 스킬이 모두 투사체면 예, 섞여 있으면(사미라 Q 근접 · 원거리) 멀리서 온 것만
    const projOf = (src: MatchPlayer, v: MatchPlayer, tag: string) => {
      const key = (tag || '').split(':')[1]; if (!key || !src) return false;
      const L = (Sim3.kit(src) || []).filter((s: any) => s.key[0] === key[0]); if (!L.length) return false;
      const pr = L.filter((s: any) => s.fx && s.fx.spd > 0 && s.fx.s !== 'aura');
      return pr.length === L.length || (pr.length > 0 && D(src, v) > 2.5);
    };
    K.def('Samira', {
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const t = T(g);
          if (D(a, v) < 200 / 150 + .3) ctx.r.m += samBlade(a, v);
          // 묶인 대상: 평타가 0.5초 연타(피해 같음) · 공중이면 0.5초 더 띄움 · 평타 초기화 (대상마다 몇 초에 한 번)
          if (hard(v, t) && !K.mark(v, 'samX', a)) { K.addMark(g, a, v, 'samX', 1, 1, 3); a.atkT = Math.max(a.atkT || 0, 1); if (air(v, t)) K.add(g, v, 'knockup', 1, .5, a, { id: 'samKU' }); }
          style(g, a, 'A');
        },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if (hits.length && 'QWE'.includes(sk.key[0])) style(g, a, sk.key[0]); },
        kill(g: Game, a: any, v: any) { if (K.mark(v, 'samE', a)) a.cd2.E = T(g); },
        // W 칼날 회오리: 적 투사체를 부순다 — 원거리 평타 · 투사체 스킬(스킬 모양에 속도가 있는 것). 지역 · 즉발 스킬은 그대로
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) { if (!src || src.side === v.side || !K.is(v, 'samW', T(g))) return; if (ctx.tag === 'auto' ? ranged(src) : /^(skill|lane):/.test(ctx.tag) && projOf(src, v, ctx.tag)) ctx.fr = 0; },
      },
      Q: { modes: {
        slash: { shape: 'cone', r: 340, ang: 100, hit: 'sure', fx: [{ dmg: 'Q', xf: samCrit }, bladeFx] },
        shot: { shape: 'line', r: 950, w: 120, spd: 2600, stop: 1, fx: [{ dmg: 'Q', xf: samCrit }], bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return D(tg, a) < 340 / 150 + .5 ? -1 : 0; } },
      } },
      W: { shape: 'self', rad: 325, hit: 'sure', ct: .75, self: [{ buff: 'samW', v: 1, dur: .75 }],
        fx: [{ dmg: 'W', x: .5 }, bladeFx, { dmg: 'W', x: .5, delay: .75, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 325 / 150 + .8 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return Sim.alive(g, tg.side).filter((q: MatchPlayer) => ranged(q) && D(q, a) < 6).length * .05; } },
      E: { shape: 'target', r: 600, hit: 'sure', self: [{ dash: 'behind' }],
        fx: [{ mark: 'samE', n: 1, max: 1, dur: 3 }, { dmg: 'E' }, bladeFx],
        after: [{ buff: 'as', v: (g: Game, c: any) => by(c.a, 'E', [.2, .25, .3, .35, .4]), dur: 5 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return .1 + (K.stk(a, 'style') >= 3 ? .08 : 0) + (tg.hp < .3 ? .1 : 0); } },
      // R 지옥불 난사: 0.25초마다 주변 적 모두에게 (10발 / 2초 → 8번에 나눠) · 흡혈 80%. 스타일을 다 쓴다
      R: { shape: 'self', rad: 600, hit: 'sure', need: (a: MatchPlayer) => K.stk(a, 'style') >= 6, need0: .15, chan: 2,   // 스타일로만 열리는 짧은 쿨 궁 → 문턱 낮게
        every: .25, fx: [],
        tick: [{ call(g: Game, c: any, q: any) { const a = c.a, d = K.scale(K.amt(a, 'R', q), .125 * samCrit(g, c)); if (!d) return; K.hurt(g, a, q, d, c.f, 'skill:R'); const A = CStats.now(a); if (A && A.ls) Sim3.heal(g, a, Sim3.frac(a, q, d) * mhp(q) * A.ls * .8); } }],
        end: [{ call(g: Game, c: any) { K.st(c.a).stk.style = { n: 0 }; } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .8; } },
    });

    // =====================================================================
    // 세주아니: 서리 갑옷(피해 안 받으면 방어 · 마저) · 기절시킨 적 '얼음'(다음 공격 최대 체력 10%) / Q 돌진 띄움 / W 두 번 휘두르기 / E 냉기 4중첩 대상 기절 / R 볼라: 425 넘게 날아가면 강화 + 눈보라
    const frost = (g: Game, a: MatchPlayer, v: MatchPlayer) => { if (!K.mark(v, 'frozen', a) && !K.mark(v, 'frostImm', a)) K.addMark(g, a, v, 'frost', 1, 4, 5); };
    const popF = { call(g: Game, c: any, q: MatchPlayer) { if (K.mark(q, 'frozen', c.a)) { K.takeMark(q, 'frozen', c.a); K.hurt(g, c.a, q, { m: .1 * mhp(q) }, c.f, 'skill:P'); } } };
    const frozenOn = (dur: number) => ({ call(g: Game, c: any, q: MatchPlayer) { K.addMark(g, c.a, q, 'frozen', 1, 1, dur); } });
    const sejFA = (g: Game, a: MatchPlayer, dur: number) => {
      const A = CStats.now(a), b = CStats.of(a.c), G = CStats.grow(a.lvl); if (!A || !b) return;
      const ba = Math.max(0, A.arm - (b.arm + b.armL * G)), bm = Math.max(0, A.mr - (b.mr + b.mrL * G));
      K.add(g, a, 'armF', 10 + .75 * ba, dur, a, { id: 'sejFA' }); K.add(g, a, 'mrF', 10 + .75 * bm, dur, a, { id: 'sejFA' });
    };
    const sejFar = (g: Game, c: any, q: MatchPlayer) => D(q, c.a) * 150 >= 425;
    K.def('Sejuani', {
      dm: { R2: { t: 'm', b: [200, 300, 400], r: [[[80, 80, 80], 'ap']] } },
      P: {
        init(g: Game, a: MatchPlayer) { sejFA(g, a, 9999); },
        tick(g: Game, a: MatchPlayer) { const k = K.st(a), t = T(g); if (t - (k.dmgT ?? -99) > L(a, 12, 6) && !K.live(a, t).some((x: any) => x.id === 'sejFA')) sejFA(g, a, 9999); },
        // 챔피언에게 맞으면 갑옷은 3초 뒤 사라진다
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) { if (!src || src.side === v.side || !(ctx.fr > 0)) return; const t = T(g); K.st(v).dmgT = t; K.live(v, t).forEach((x: any) => { if (x.id === 'sejFA') x.until = Math.min(x.until, t + 3); }); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (K.mark(v, 'frozen', a)) { K.takeMark(v, 'frozen', a); ctx.r.m += .1 * mhp(v); } else frost(g, a, v); },
      },
      Q: { shape: 'line', r: 650, w: 150, hit: 'sure', stop: 1, self: [{ dash: 'target', d: 650 / 150, gap: .6 }], fx: [popF, { dmg: 'Q' }, { cc: 'knockup', dur: .5 }] },
      W: { shape: 'cone', r: 600, ang: 70, hit: 'sure',
        fx: [popF, { dmg: 'W', x: 1 / 3 }, { call(g: Game, c: any, q: MatchPlayer) { frost(g, c.a, q); } }, { dmg: 'W', x: 2 / 3, delay: .25, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 600 / 150 + .8 }, { slow: .75, dur: .25, delay: .25 }] },
      // E 영구 동토: 냉기 4중첩인 적만. 냉기를 다 쓰고 8초 동안 다시 안 쌓인다
      E: { shape: 'target', r: 600, hit: 'sure', cd: 1.5, cdFix: 1,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer) { return K.mark(tg, 'frost', a) >= 4 && D(tg, a) <= 600 / 150 + 1.3 ? [tg] : []; },
        fx: [popF, { dmg: 'E' }, { call(g: Game, c: any, q: MatchPlayer) { K.takeMark(q, 'frost', c.a); K.addMark(g, c.a, q, 'frostImm', 1, 1, 8); } }, { cc: 'stun', dur: 1 }, frozenOn(1)], after: [reset] },
      R: { shape: 'line', r: 1300, w: 240, spd: 1600, stop: 1, use: ['engage'],
        fx: [popF, { dmg: 'R', if: (g: Game, c: any, q: MatchPlayer) => !sejFar(g, c, q), ifEst: false }, { dmg: 'R2', if: sejFar },
          { cc: 'stun', dur: 1.5, if: sejFar }, { cc: 'stun', dur: 1, if: (g: Game, c: any, q: MatchPlayer) => !sejFar(g, c, q) },
          { call(g: Game, c: any, q: MatchPlayer) {
            const far = sejFar(g, c, q); K.addMark(g, c.a, q, 'frozen', 1, 1, far ? 1.5 : 1); if (!far) return;
            // 눈보라: 2초 동안 둔화 30% → 터지며 강화 피해 + 둔화 80% (볼라에 맞은 대상 빼고)
            const at = [...q.pos], a = c.a;
            K.zone(g, a, { rad: 450, dur: 2, every: .5, fx: [{ slow: .3, dur: .75, if: (g2: Game, c2: any, x: MatchPlayer) => x !== q }] }, { ...c, to: at });
            K.later(g, T(g) + 2, () => near(g, a, at, 450 / 150 + .8).filter((x) => x !== q).forEach((x) => { K.hurt(g, a, x, K.amt(a, 'R2', x), null, 'skill:R'); K.add(g, x, 'ms', -.8, 1, a, { id: 'sejStorm' }); }));
          } }] },
    });

    // =====================================================================
    // 세나: 안개(평타 · 스킬로 묻히고 다음 공격으로 거둠 → 영혼: 공격력 · 치명타) · 렐릭 캐논 / Q 관통 광선(적 피해 · 아군 회복) / W 1초 뒤 주변 속박 / E 안개(위장 · 이동 속도) / R 전역 광선 (중앙 피해 · 넓은 파동 보호막)
    const souls = (a: MatchPlayer) => K.stk(a, 'soul');
    const senCAMO = 450 / 150;
    const senMist = (g: Game, a: MatchPlayer, z: any) => {
      const t = T(g); if (a.dead) { z.until = 0; return; }
      Sim.alive(g, a.side).forEach((x: MatchPlayer) => {
        const on = K.live(x, t).some((s: any) => s.id === 'senE');
        if (!on && D(x, a) < 400 / 150 + .8 && z.until > t) K.add(g, x, 'ms', .2 + .05 * ap(a) / 100, z.until - t, a, { id: 'senE' });
        if (!K.live(x, t).some((s: any) => s.id === 'senE')) return;
        if (t - (K.st(x).actT ?? -99) >= 1.75 && !g.pl.some((q) => q.side !== x.side && !q.dead && !q.recall && D(q, x) < senCAMO)) K.add(g, x, 'stealth', 1, .3, a, { id: 'senCam' });
        else K.clear(x, (s: any) => s.id === 'senCam');
      });
    };
    const sennaLine = (a: MatchPlayer, tg: MatchPlayer) => Sim3.past(a.pos, tg.pos, 1300 / 150);
    K.def('Senna', {
      P: {
        init(g: Game, a: MatchPlayer) { K.addStk(g, a, 'soul', g.t / 60 * 1.6); },   // 경기 중간에 시작할 때(실험장)만: 그때까지 모았을 영혼 (프로 세나 분당 약 1.6)
        // 안개 망령: 근처(1500)에서 죽은 적 미니언 · 몬스터 — 세나가 잡으면 10%, 아군이 잡으면 28% (대형 미니언 · 몬스터는 늘). CS 증가로 본다
        //  챔피언 망령은 kill, 챔피언 안개는 평타(라인전 평타도 Kit3 평타라 그대로 쌓인다)
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), cs = k.cs0 ||= new Map(); let got = 0;
          for (const x of Sim.alive(g, a.side)) { const c = x.cs || 0, c0 = cs.has(x) ? cs.get(x) : c; cs.set(x, c); if (c > c0 && !x.recall && D(x, a) < 1500 / 150) got += (c - c0) * (x === a ? .1 : .28); }
          const s = K.addStk(g, a, 'soul', Math.min(3, got));
          K.add(g, a, 'adF', .75 * s, 2, a, { id: 'senSoul' });
          if (s >= 20) K.add(g, a, 'crit', .1 * Math.floor(s / 20), 2, a, { id: 'senCrit' });
        },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const t = T(g);
          ctx.r.p += ctx.A.ad * .2;
          if (K.mark(v, 'mist', a)) { K.takeMark(v, 'mist', a); ctx.r.p += v.hp * mhp(v) * L(a, .01, .1); K.addStk(g, a, 'soul', 1); K.addMark(g, a, v, 'mistImm', 1, 1, 3); }
          else if (!K.mark(v, 'mistImm', a)) K.addMark(g, a, v, 'mist', 1, 1, 4);
          a.cd2.Q = Math.max(t, (a.cd2.Q || 0) - 1);
        },
        kill(g: Game, a: MatchPlayer) { K.addStk(g, a, 'soul', 1); },
      },
      // Q 꿰뚫는 어둠: 사거리 안 대상에게 쏘면 뒤로 1300까지 · 적 피해 + 둔화 · 세나와 선 위 아군 회복
      Q: { shape: 'target', r: 700, hit: 'sure',
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { if (D(tg, a) > 700 / 150 + 1.3) return []; const e = sennaLine(a, tg); return foes.filter((q: MatchPlayer) => q === tg || Sim3.seg(a.pos, e, q.pos) < 100 / 300 + .8); },
        fx: [{ dmg: 'Q' }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -(.15 + .15 * bonusAD(c.a) / 100 + .1 * ap(c.a) / 100), by(c.a, 'Q', [1, 1.25, 1.5, 1.75, 2]), c.a, { id: 'senQ' }); } },
          { call(g: Game, c: any, q: MatchPlayer) { if (!K.mark(q, 'mistImm', c.a)) K.addMark(g, c.a, q, 'mist', 1, 1, 4); } }],
        after: [{ call(g: Game, c: any) {
          const a = c.a, e = c.tg ? sennaLine(a, c.tg) : a.pos, h = { b: [40, 55, 70, 85, 100], r: [[[40, 40, 40, 40, 40], 'bad'], [[50, 50, 50, 50, 50], 'ap']] };
          Sim.alive(g, a.side).filter((x: MatchPlayer) => x === a || Sim3.seg(a.pos, e, x.pos) < 1.2).forEach((x: MatchPlayer) => Sim3.heal(g, x, K.healAmt(a, h, x, 'Q')));
        } }] },
      W: { shape: 'line', r: 1300, w: 140, spd: 1200, stop: 1,
        fx: [{ dmg: 'W' }, { delay: 1, always: 1, call(g: Game, c: any, q: MatchPlayer) { const at = [...q.pos], d = by(c.a, 'W', [1.25, 1.5, 1.75, 2, 2.25]); near(g, c.a, at, 280 / 150 + .8).forEach((x) => K.add(g, x, 'root', 1, d, c.a, { id: 'senW' })); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return .03; } },
      // E 검은 안개의 저주: 세나 둘레 안개(지속 6~8초). 세나와 안개에 들어온 아군은 위장 + 이동 속도 20%
      //  위장: 가까운(약 450) 적 챔피언에게만 보이고 그 밖에서는 대상으로 못 잡는다. 평타 · 스킬을 쓰면 풀리고 1.75초 뒤 다시. 세나가 죽으면 끝
      E: { shape: 'self', kind: 'self', hit: 'sure', use: ['fled'], fx: [],
        self: [{ call(g: Game, c: any) {
          const a = c.a, d = by(a, 'E', [6, 6.5, 7, 7.5, 8]);
          K.zone(g, a, { rad: 400, dur: d, every: .25, at: 'self', follow: 1, self: [{ always: 1, call(g2: Game, c2: any) { senMist(g2, a, c2.zone); } }] }, { ...c, key: 'E' });
          senMist(g, a, { until: T(g) + d });
        } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) {
          const th = foes.filter((q: MatchPlayer) => D(q, a) < q.rng + 2.5).length;
          if ((a.hp < .4 || a.fled === f.id) && th) return { v: .3, tg: a, to: [...a.pos] };
          if (f.size >= 4 && g.t - (f.t0 ?? g.t) < 3 && foes.some((q: MatchPlayer) => D(q, a) < 10)) return { v: .2, tg: a, to: [...a.pos] };
          return null;
        } },
      R: { shape: 'global', w: 320, spd: 20000, fx: [{ dmg: 'R' }],
        after: [{ call(g: Game, c: any) {
          const a = c.a, e = Sim3.past(a.pos, c.to, 150), s = { b: [120, 160, 200], r: [[[50, 50, 50], 'ap']] };
          Sim.alive(g, a.side).filter((x: MatchPlayer) => x === a || Sim3.seg(a.pos, e, x.pos) < 4).forEach((x: MatchPlayer) => Sim3.addShield(g, x, (K.healAmt(a, s, x, 'R') + 1.5 * souls(a)) / mhp(x), 3));
        } }] },
    });

    // =====================================================================
    // 세라핀: 메아리(기본 스킬 3번째마다 한 번 더) · 음표(스킬마다 쌓여 다음 평타) / Q 잃은 체력 비례 / W 보호막 (이미 보호막이면 회복) / E 둔화 → 둔화된 적 속박 · 묶인 적 기절 / R 매혹, 챔피언을 맞힐 때마다 더 멀리
    const seraR = [1.25, 1.5, 1.75];
    K.def('Seraphine', {
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).echo = 2; },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[], ctx: any) {
          if (!'QWE'.includes(sk.key)) return;
          const k = K.st(a); K.addStk(g, a, 'note', 1, 4, 6);
          if (ctx.echo) return;
          if ((k.echo ?? 2) >= 2) {
            k.echo = 0; ctx.echo = 1; const sp = sk.k3;
            K.run(g, ctx, sp.self, a); hits.filter((q: MatchPlayer) => !q.dead).forEach((q: MatchPlayer) => K.run(g, ctx, sp.fx, q)); K.run(g, ctx, sp.after, a);
          } else k.echo = (k.echo || 0) + 1;
        },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const n = K.stk(a, 'note'); if (n) { ctx.r.m += n * (L(a, 4, 25) + .04 * ctx.A.ap); K.st(a).stk.note = { n: 0 }; } },
      },
      Q: { shape: 'circle', r: 900, rad: 350, spd: 1300, fx: [{ dmg: 'Q', xf: (g: Game, c: any, q: MatchPlayer) => 1 + .75 * (1 - q.hp) }] },
      W: { shape: 'self', rad: 800, kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) {
          const a = c.a, had = !!(a.sh && a.sh.until > g.t && a.sh.v > 0), al = Sim.alive(g, a.side).filter((x: MatchPlayer) => D(x, a) < 800 / 150 + .8);
          const s = { b: [60, 80, 100, 120, 140], r: [[[20, 20, 20, 20, 20], 'ap']] };
          al.forEach((x: MatchPlayer) => { Sim3.addShield(g, x, K.healAmt(a, s, x, 'W') / mhp(x), 2.5); K.add(g, x, 'ms', x === a ? .2 + .02 * ap(a) / 100 : .08 + .008 * ap(a) / 100, 2.5, a, { id: 'seraW' }); });
          if (had) K.later(g, T(g) + 2.5, () => { const n = al.filter((x: MatchPlayer) => !x.dead && D(x, a) < 800 / 150 + .8).length; al.forEach((x: MatchPlayer) => { if (!x.dead) Sim3.heal(g, x, (1 - x.hp) * mhp(x) * by(a, 'W', [.03, .035, .04, .045, .05])! * n); }); });
        } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) {
          const al = us.filter((x: MatchPlayer) => !x.dead && D(x, a) < 800 / 150 + .8 && Sim3.incoming(g, x, foes) > 0);
          return al.length ? { v: .1 + .08 * al.length + (al.some((x: MatchPlayer) => x.hp < .4) ? .1 : 0), tg: a, to: [...a.pos] } : null;
        } },
      // E 비트 드롭: 이미 둔화 → 속박, 이미 묶임 → 기절 (맞기 전 상태로 판단)
      E: { shape: 'line', r: 1300, w: 140, spd: 1200,
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { (c.eS ||= new Map()).set(q, { s: slowed(g, q), h: hard(q, T(g)) || K.is(q, 'ground', T(g)) }); } },
          { dmg: 'E' },
          { cc: 'root', dur: 1, durF: (g: Game, c: any) => by(c.a, 'E', [1.1, 1.2, 1.3, 1.4, 1.5]), if: (g: Game, c: any, q: MatchPlayer) => (c.eS.get(q) || {}).s && !(c.eS.get(q) || {}).h },
          { cc: 'stun', dur: 1, durF: (g: Game, c: any) => by(c.a, 'E', [1.1, 1.2, 1.3, 1.4, 1.5]), if: (g: Game, c: any, q: MatchPlayer) => (c.eS.get(q) || {}).h },
          { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -.99, by(c.a, 'E', [1.1, 1.2, 1.3, 1.4, 1.5]), c.a, { id: 'seraE' }); } }] },
      // R 앙코르: 챔피언(아군 포함)을 맞힐 때마다 남은 거리가 다시 1200
      R: { shape: 'line', r: 1200, w: 320, spd: 1600,
        hits(a: MatchPlayer, to: Pt, tg: MatchPlayer, foes: MatchPlayer[]) {
          const dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, ux = dx / Lh, uy = dy / Lh, W = 320 / 300 + .6;
          const all = K.g.pl.filter((q: MatchPlayer) => q !== a && !q.dead && !q.recall);
          let end = 1200 / 150, got = new Set(), grew = true;
          while (grew) { grew = false; for (const q of all) { if (got.has(q)) continue; const px = q.pos[0] - a.pos[0], py = q.pos[1] - a.pos[1], pr = px * ux + py * uy, pe = Math.abs(px * uy - py * ux); if (pr > 0 && pr <= end && pe < W) { got.add(q); if (pr + 1200 / 150 > end) { end = pr + 1200 / 150; grew = true; } } } }
          return foes.filter((q: MatchPlayer) => got.has(q));
        },
        fx: [{ dmg: 'R' }, { cc: 'charm', dur: 1, durF: (g: Game, c: any) => by(c.a, 'R', seraR) }, { slow: .6, dur: 2 }] },
    });

    // =====================================================================
    // 세트: 왼 · 오른 주먹 번갈아(오른 주먹 추가 피해) · 잃은 체력 비례 재생 · 투지(받은 피해 저장) / Q 다음 두 평타 최대 체력 비례 / W 투지로 보호막 + 가운데 고정 피해 / E 앞뒤 끌기(양쪽이면 기절) / R 대상을 업어 메치기 (대상 추가 체력 비례)
    K.def('Sett', {
      dm: { Q: { t: 'p', b: [10, 20, 30, 40, 50], r: [[[1, 1.5, 2, 2.5, 3], 'tmax', { ad: 1 }]] } },   // 대상 최대 체력 1~3% (+공격력 100당 1%)
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (ctx.n % 2 === 0) ctx.r.p += L(a, 5, 90) + .55 * ctx.A.bonusAD; },
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), t = T(g);
          if (a.hp < 1) Sim3.heal(g, a, L(a, .15, 2) * (1 - a.hp) * 20);
          if (k.grit && t - (k.gT || 0) > 4) k.grit *= .7;
        },
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) { if (!src || src.side === v.side || !(ctx.fr > 0)) return; const k = K.st(v); k.grit = Math.min(.5 * mhp(v), (k.grit || 0) + ctx.fr * mhp(v)); k.gT = T(g); },
      },
      Q: { shape: 'self', kind: 'self', use: ['buff'], v: .3, self: [{ next: { n: 2, add: 'Q', dur: 5 } }, { buff: 'ms', v: .3, dur: 1.5 }, reset] },
      W: { shape: 'line', r: 790, w: 300, hit: 'sure', ct: .75,
        self: [{ call(g: Game, c: any) { const k = K.st(c.a); c.grit = k.grit || 0; k.grit = 0; if (c.grit > 0) Sim3.addShield(g, c.a, c.grit / mhp(c.a), 3); } }],
        fx: [{ call(g: Game, c: any, q: MatchPlayer) {
          const a = c.a, v = by(a, 'W', [80, 100, 120, 140, 160])! + (c.grit || 0) * (.25 + .25 * bonusAD(a) / 100);
          const mid = Sim3.seg(a.pos, Sim3.past(a.pos, c.to, 790 / 150), q.pos) < .7;
          K.hurt(g, a, q, mid ? { t: v } : { p: v }, c.f, 'skill:W');
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { const v = by(a, 'W', [80, 100, 120, 140, 160])! + (K.st(a).grit || 0) * (.25 + .25 * bonusAD(a) / 100); return Sim3.frac(a, q, { p: v }); },
        bonus(g: Game, a: MatchPlayer) { return (K.st(a).grit || 0) / mhp(a) * .8; } },
      E: { shape: 'self', rad: 490, hit: 'sure', ct: .25,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const dx = tg.pos[0] - a.pos[0], dy = tg.pos[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1; return foes.filter((q: MatchPlayer) => { const px = q.pos[0] - a.pos[0], py = q.pos[1] - a.pos[1]; return Math.abs(px * dx / Lh + py * dy / Lh) < 490 / 150 + .6 && Math.abs(px * dy / Lh - py * dx / Lh) < 280 / 300 + .6; }); },
        fx: [{ call(g: Game, c: any) { if (c.both != null) return; const t = c.tg || c.hits[0], dx = t.pos[0] - c.a.pos[0], dy = t.pos[1] - c.a.pos[1]; const s = c.hits.map((q: MatchPlayer) => (q.pos[0] - c.a.pos[0]) * dx + (q.pos[1] - c.a.pos[1]) * dy); c.both = s.some((x: number) => x > 0) && s.some((x: number) => x < 0); } },
          { dmg: 'E' }, { slow: .7, dur: .5 }, { move: 'toward', d: 3 }, { cc: 'stun', dur: 1, if: (g: Game, c: any) => c.both }] },
      // R 쇼 마무리: 대상 제압 · 600 앞으로 뛰어 메치기. 중심 대상 전체 피해, 주변은 거리 따라 최대 75% 감소 · 모두 둔화 99% 1초
      R: { shape: 'target', r: 400, hit: 'sure',
        fx: [{ cc: 'suppress', dur: .75 }, { call(g: Game, c: any, q: MatchPlayer) {
          const a = c.a, land = fwd(a.pos, q.pos, D(a, q) + 600 / 150);
          const at = K.blocked(g, land) ? fwd(a.pos, q.pos, D(a, q) + 1) : land;
          Sim3.move(g, q, at); Sim3.move(g, a, fwd(at, a.pos, .6));
          const base = by(a, 'R', [200, 300, 400])! + 1.2 * bonusAD(a), bh = by(a, 'R', [.4, .5, .6])! * bHP(q);
          K.hurt(g, a, q, { p: base + bh }, c.f, 'skill:R'); K.add(g, q, 'ms', -.99, 1, a, { id: 'settR' });
          near(g, a, at, 600 / 150 + .8).filter((x) => x !== q).forEach((x) => { const k = Math.max(.25, 1 - Sim.dist(x.pos, at) / 4.8 * .75); K.hurt(g, a, x, { p: (base + bh) * k }, c.f, 'skill:R'); K.add(g, x, 'ms', -.99, 1, a, { id: 'settR' }); });
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, { p: by(a, 'R', [200, 300, 400])! + 1.2 * bonusAD(a) + by(a, 'R', [.4, .5, .6])! * bHP(q) }); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return near(g, a, tg.pos, 4).length * .06 + (tg.kind === 'tank' ? .08 : 0); } },
    });

    // =====================================================================
    // 샤코: 뒤치기(평타 추가 피해) / Q 기만: 순간 이동 + 은신, 다음 평타 강화(뒤치기면 치명타) / W 깜짝 상자(공포 · 속박 후 5초 사격) / E 독 단검(평타 둔화 · 체력 30% 아래 1.5배) / R 환각 분신 (죽거나 끝나면 폭발 + 작은 상자 공포)
    // 뒤치기: 대상이 바라보는 쪽의 반대(등 뒤 120도)에서 칠 때. Q 은신에서 나오며 치는 첫 공격은 대상이 샤코를 못 봐 돌아서지 못한다 → 늘 뒤
    const shacoHid = (g: Game, a: any) => K.live(a, T(g)).some((x: any) => x.id === 'shacoQ');
    const backstab = (g: Game, a: any, v: any) => shacoHid(g, a) || (!!v && K.behind(g, a, v));
    const shacoStealth = { call(g: Game, c: any) { K.add(g, c.a, 'stealth', 1, by(c.a, 'Q', [2.5, 2.75, 3, 3.25, 3.5]), c.a, { id: 'shacoQ' }); } };   // Q 투명: 평타 · E를 쓰면 풀린다 (W · R은 아님)
    const shacoBoom = (g: Game, a: any, u: any) => {
      const at = [...u.pos];
      near(g, a, at, 250 / 150 + 1).forEach((q) => { K.hurt(g, a, q, K.amt(a, 'R', q), null, 'skill:R'); K.add(g, q, 'fear', 1, 1, a, { id: 'shacoR' }); K.add(g, q, 'root', 1, .5, a, { id: 'shacoR2' }); });
    };
    const shacoBox = (a: any, A: any, v: any) => {
      const t = T(K.g), u = K.st(a).units.filter((x: any) => x.name === 'box' && x.until > t).sort((x: any, y: any) => Sim.dist(x.pos, v.pos) - Sim.dist(y.pos, v.pos))[0];
      const n = u ? K.g.pl.filter((q: any) => q.side !== a.side && !q.dead && !q.recall && Sim.dist(q.pos, u.pos) < 300 / 150 + 1.5).length : 1;
      return K.amt(a, n <= 1 ? 'W1' : 'W', v, 'W');
    };
    K.def('Shaco', {
      dm: { W1: { t: 'm', b: [25, 40, 55, 70, 85], r: [[[18, 18, 18, 18, 18], 'ap']] } },
      P: {
        hit(g: Game, a: any, v: any, ctx: any) {
          const t = T(g);
          if (backstab(g, a, v)) ctx.r.p += (L(a, 20, 35) + .3 * ctx.A.bonusAD) * (ctx.crit ? 1 + ctx.A.critX : 1);
          if ((a.cd2.E || 0) <= t) K.add(g, v, 'ms', -by(a, 'E', [.2, .225, .25, .275, .3])!, 2, a, { id: 'shacoE' });
          K.clear(a, (x: any) => x.id === 'shacoQ');
        },
        cast(g: Game, a: any, sk: any) { if (sk.key[0] === 'E') K.clear(a, (x: any) => x.id === 'shacoQ'); },
        tick(g: Game, a: any) {
          const k = K.st(a), u = k.clone; if (!u) return;
          if (u.hp <= 0 || u.until <= T(g) || !k.units.includes(u)) { k.clone = null; if (g.fights.some((f) => f.mem.has(a))) shacoBoom(g, a, u); }
        },
      },
      Q: { modes: {
        go: { shape: 'target', r: 400, hit: 'sure', kind: 'dash', fx: [],
          self: [{ dash: 'behind' }, shacoStealth, reset,
            { next: { n: 1, add: 'Q', dur: 3.5, fx: [{ call(g: Game, c: any, q: any) { if (backstab(g, c.a, q)) K.hurt(g, c.a, q, { p: ad(c.a) * .55 }, c.f, 'auto'); } }] } }],   // 뒤치기면 치명타 155%
          dmgEst(g: Game, a: any, q: any) { const d = K.amt(a, 'Q', q); return d ? Sim3.frac(a, q, { p: (d.p || 0) + ad(a) * 1.55 }) : 0; } },
        // 도주: 멀리 순간 이동 + 투명 (2.5~3.5초, 평타 · E를 쓰기 전까지 대상으로 못 잡는다)
        run: { shape: 'self', kind: 'self', hit: 'sure', use: ['fled'], fx: [], self: [{ dash: 'away', d: 400 / 150 }, shacoStealth],
          when(g: Game, f: any, a: any, foes: any) { const th = foes.filter((q: any) => D(q, a) < q.rng + 2).length; return th && (a.hp < .3 || a.fled === f.id) ? { v: .4, tg: a, to: [...a.pos] } : null; } },
      } },
      W: { shape: 'circle', r: 500, rad: 300, hit: 'sure',
        fx: [{ cc: 'fear', dur: 1, durF: (g: Game, c: any) => by(c.a, 'W', [.5, .75, 1, 1.25, 1.5]) }, { cc: 'root', dur: 1, durF: (g: Game, c: any) => by(c.a, 'W', [.5, .75, 1, 1, 1]) }, { slow: .7, dur: 1.3 }],
        // 상자: 5초 동안 0.5초마다 가까운 적을 쏜다. 둘레에 적이 하나뿐이면 강화 피해 (W1)
        after: [{ summon: { name: 'box', at: 'to', dur: 5, follow: false, dmg: shacoBox, as: 2, rng: 300 / 150, tank: false, rk: 'W' } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'W1', q)) * 10 * .6; } },
      E: { shape: 'target', r: 625, hit: 'sure',
        fx: [{ dmg: 'E', xf: (g: Game, c: any, q: any) => (q.hp < .3 ? 1.5 : 1) }, { call(g: Game, c: any, q: any) { if (backstab(g, c.a, q)) K.hurt(g, c.a, q, { m: (L(c.a, 15, 50) + .1 * ap(c.a)) * (q.hp < .3 ? 1.5 : 1) }, c.f, 'skill:E'); } },
          { call(g: Game, c: any, q: any) { K.add(g, q, 'ms', -by(c.a, 'E', [.2, .225, .25, .275, .3])!, 3, c.a, { id: 'shacoE' }); } }] },
      R: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ buff: 'untarget', v: 1, dur: .5 }, { call(g: Game, c: any) {
          const a = c.a, k = K.st(a);
          K.summon(g, a, { name: 'clone', dur: 18, follow: true, dmg: (p: any, A: any) => ({ p: A.ad * .75 }), as: (p: any, A: any) => A.as, rng: 1.2, fragile: .02 }, c);
          k.clone = k.units.slice(-1)[0];
        } }],
        when(g: Game, f: any, a: any, foes: any) { const n = foes.filter((q: any) => D(q, a) < 6).length; return n && (f.size >= 3 || a.hp < .4) ? { v: .35 + .05 * n, tg: a, to: [...a.pos] } : null; } },
    });

    // =====================================================================
    // 쉔: 기 보호막(스킬 뒤 보호막, 다른 챔피언에 걸면 쿨 감소) · 영혼 검 / Q 검을 불러들여 다음 3타 최대 체력 비례 (검이 챔피언을 지나면 강화 + 공속) / W 검 둘레 평타 막기 / E 돌진 도발 / R 아군 보호막 + 합류 (운영 엔진이 씀)
    const blade = (a: MatchPlayer) => K.st(a).blade || a.pos;
    const shenKi = (g: Game, a: MatchPlayer, other?: boolean) => {
      const k = K.st(a), t = T(g);
      if (t >= (k.kb || 0)) { Sim3.addShield(g, a, (L(a, 47, 120) + .13 * bHP(a)) / mhp(a), 2.5); k.kb = t + 11 - (other ? L(a, 4, 8) : 0); }
      else if (other) k.kb -= L(a, 4, 8);
    };
    const shenEn = { call(g: Game, c: any) { const a = c.a; if (a.enMax) a.en = Math.min(a.enMax, (a.en || 0) + L(a, 30, 50)); } };
    const shenQh = (a: MatchPlayer, foes: MatchPlayer[]) => foes.filter((q: MatchPlayer) => Sim3.seg(blade(a), a.pos, q.pos) < 160 / 300 + .8);
    K.def('Shen', {
      dm: {
        Q: { t: 'm', b: [8.235], r: [[[2, 2.5, 3, 3.5, 4], 'tmax', { ap: 1.5 }], [[176.47], 'lvl']] },
        Q2: { t: 'm', b: [8.235], r: [[[5, 5.5, 6, 6.5, 7], 'tmax', { ap: 2 }], [[176.47], 'lvl']] },
      },
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).blade = [...a.pos]; },
        fight(g: Game, a: MatchPlayer) { K.st(a).blade = [...a.pos]; },   // 엔진 한계: 싸움 밖(라인 · 정글)에서 Q로 검을 어디 두었는지는 운영 엔진이 몰라, 싸움이 시작된 자리에 꽂혀 있다고 본다
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[], ctx: any) { if (sk.key[0] === 'R') return; shenKi(g, a, hits.length > 0 || (ctx.ally && ctx.ally !== a)); },
      },
      Q: { shape: 'self', kind: 'self', hit: 'sure', hits: (a: any, to: any, tg: any, foes: any) => shenQh(a, foes),
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -by(c.a, 'Q', [.25, .3, .35, .4, .45])!, 2, c.a, { id: 'shenQ' }); } }],
        after: [{ call(g: Game, c: any) {
          const a = c.a, k = K.st(a), up = c.hits.length > 0;
          k.next = k.next.filter((x: any) => x.key !== 'Q'); k.next.push({ n: 3, add: up ? 'Q2' : 'Q', until: T(g) + 8, key: 'Q' });
          if (up) K.add(g, a, 'as', .5, 8, a, { id: 'shenQas' });
          k.blade = [...a.pos]; a.atkT = Math.max(a.atkT || 0, 1);
        } }, shenEn],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const h = shenQh(a, foes), inR = foes.filter((q: MatchPlayer) => D(q, a) < a.rng + 1.5);
          return h.length || inR.length ? { v: .25 + .12 * h.length, tg: a, to: [...a.pos], hits: h } : null;
        } },
      W: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) { K.zone(g, c.a, { rad: 350, dur: 1.75, every: .25, ally: [{ buff: 'shenW', v: 1, dur: .5, to: 'target' }] }, { ...c, to: [...blade(c.a)] }); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) {
          const b = blade(a), al = us.filter((x: MatchPlayer) => !x.dead && Sim.dist(x.pos, b) < 350 / 150 + .8);
          const atk = al.filter((x: MatchPlayer) => foes.some((q: MatchPlayer) => D(q, x) < q.rng + .5)).length;
          return atk ? { v: .18 + .1 * atk, tg: a, to: [...b] } : null;
        } },
      E: { shape: 'line', r: 600, w: 120, spd: 800, self: [{ dash: 'target', d: 600 / 150, gap: -.5 }],
        fx: [{ dmg: 'E' }, { cc: 'taunt', dur: 1.5 }], after: [shenEn],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return .08 + (Sim.isCarry(tg) ? .08 : 0) + .04 * hits.length; } },
      // R 단결된 의지: 아군 보호막(잃은 체력 비례 최대 1.6배) · 3초 정신 집중 뒤 그 아군 곁으로. 전장 합류 궁 → 운영 엔진이 싸움 밖에서 쓴다
      R: { shape: 'ally', r: 99999, kind: 'ally', to: 'ally', hit: 'sure', use: ['save'], saveHp: .35, chan: 3, fx: [],   // 싸움 안: 위험한 아군(다른 싸움 포함)에게 보호막 + 합류
        self: [{ call(g: Game, c: any) { const a = c.a, al = c.ally || a, s = { b: [120, 220, 320], r: [[[135, 135, 135], 'ap'], [[15, 15, 15], 'bhp']] }; Sim3.addShield(g, al, K.healAmt(a, s, al, 'R') * (1 + .6 * (1 - al.hp)) / mhp(al), 5); } }],
        end: [{ call(g: Game, c: any) { const al = c.ally; if (al && !al.dead) { Sim3.move(g, c.a, fwd(al.pos, c.a.pos, .8)); K.st(c.a).blade = [...al.pos]; } } }] },
    });

    // =====================================================================
    // 쉬바나: 분노(사람일 때 차고 평타로 +2) 100이면 R 용 변신 (분노가 닳을 때까지) / Q 두 번 물기 + 공속 · 평타마다 쿨 감소 / W 불길(주변 피해 · 평타 추가) / E 화염 숨결 표식(평타 최대 체력 비례), 용이면 폭발 + 불바다 / R 돌진 · 지나간 적을 끌고 감
    const dragon = (a: MatchPlayer) => K.st(a).form === 'D';
    K.def('Shyvana', {
      resMax: 100,
      dm: {
        E2: { t: 'm', b: [156.5, 196.5, 236.5, 276.5, 316.5], r: [[[100, 100, 100, 100, 100], 'bad'], [[90, 90, 90, 90, 90], 'ap'], [[352.9], 'lvl']] },
        EZ: { t: 'm', b: [18.24], r: [[[176.5], 'lvl'], [[7.5], 'bad'], [[10], 'ap']] },
        WT: { t: 'm', b: [10, 15, 20, 25, 30], r: [[[10, 10, 10, 10, 10], 'bad']] },   // W 불길 0.5초마다 (데이터 W는 평타 추가 피해)
      },
      P: {
        init(g: Game, a: MatchPlayer) { const k = K.st(a); if (a.lvl >= 6) { k.res = 100; k.rl = 1; } },
        // 분노: 사람일 때 초당 1~1.5~2 · 평타마다 +2(두 폼 모두). 용 상태는 초당 5씩 닳아 0이 되면 사람으로
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a);
          if (a.lvl >= 6 && !k.rl) { k.rl = 1; k.res = 100; }
          if (k.form === 'D') { k.res -= 5; if (k.res <= 0) { k.res = 0; k.form = ''; } }
          else if (a.lvl >= 6) k.res = Math.min(100, k.res + by(a, 'R', [1, 1.5, 2]));
        },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), t = T(g);
          k.res = Math.min(100, k.res + 2);
          a.cd2.Q = Math.max(t, (a.cd2.Q || 0) - .5);
          if (K.is(a, 'shyW', t)) {
            const d = K.amt(a, 'W', v); if (d) ctx.r.m += d.m || 0;
            // 불길 중 평타: 지속 1초 연장 (최대 4번)
            if ((k.wx || 0) < 4 && k.wz && k.wz.until > t) { k.wx = (k.wx || 0) + 1; k.wz.until += 1; K.live(a, t).forEach((x: any) => { if (x.type === 'shyW') x.until += 1; }); }
          }
          if (K.mark(v, 'shyE', a)) ctx.r.m += (.03 + .01 * ctx.A.bonusAD / 100) * mhp(v);
        },
      },
      Q: { shape: 'self', kind: 'self', use: ['buff'], v: .3,
        self: [{ next: { n: 1, add: 'Q', dur: 6, fx: [{ call(g: Game, c: any, q: MatchPlayer) {
          const a = c.a; K.hurt(g, a, q, { p: .5 * ap(a) }, c.f, 'skill:Q'); K.add(g, a, 'as', by(a, 'Q', [.5, .55, .6, .65, .7]), 3, a, { id: 'shyQas' });
          if (dragon(a)) near(g, a, q.pos, 1.5).filter((x) => x !== q).forEach((x) => K.hurt(g, a, x, K.amt(a, 'Q', x), c.f, 'skill:Q'));
        } }] } }, reset] },
      W: { shape: 'self', rad: 325, hit: 'sure', fx: [],
        // W 불길: 3초 동안 0.5초마다 주변 피해 · 평타마다 1초 연장(최대 +4초)
        self: [{ buff: 'shyW', v: 1, dur: 3 }, { buff: 'ms', v: (g: Game, c: any) => by(c.a, 'W', [.3, .35, .4, .45, .5])! * .6, dur: 3 },
          { call(g: Game, c: any) { const a = c.a, k = K.st(a); K.zone(g, a, { rad: dragon(a) ? 450 : 325, dur: 3, every: .5, at: 'self', follow: 1, fx: [{ dmg: 'WT' }] }, c); k.wz = g.k3z[g.k3z.length - 1]; k.wx = 0; } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'WT', q)) * 10 * .6; } },
      E: { shape: 'line', r: 925, w: 120, spd: 1600, stop: 1,
        fx: [{ dmg: 'E', if: (g: Game, c: any) => !dragon(c.a) }, { dmg: 'E2', if: (g: Game, c: any) => dragon(c.a), ifEst: false }, { mark: 'shyE', n: 1, max: 1, dur: 5 },
          { call(g: Game, c: any, q: MatchPlayer) {
            if (!dragon(c.a)) return; const a = c.a, at = [...q.pos];
            near(g, a, at, 345 / 150 + .8).filter((x) => x !== q).forEach((x) => { K.hurt(g, a, x, K.amt(a, 'E2', x), c.f, 'skill:E'); K.addMark(g, a, x, 'shyE', 1, 1, 5); });
            K.zone(g, a, { rad: 345, dur: 4, every: .5, fx: [{ dmg: 'EZ' }, { mark: 'shyE', n: 1, max: 1, dur: 5 }] }, { ...c, to: at });
          } }] },
      // R 용의 강림: 분노 100 · 사람일 때. 지점으로 돌진(밀려나지 않음) · 지나간 적을 끌고 감 · 용 변신 (추가 체력)
      R: { shape: 'circle', r: 850, rad: 200, hit: 'sure', res: 100, resPay: 0, use: ['engage'], need: (a: MatchPlayer) => !dragon(a),
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const e = Sim.dist(to, a.pos) > 850 / 150 ? fwd(a.pos, to as Pt, 850 / 150) : to; return foes.filter((q: MatchPlayer) => Sim3.seg(a.pos, e, q.pos) < 1.2); },
        self: [{ buff: 'unstop', v: 1, dur: .75 }, { dash: 'point', d: 850 / 150 }, { form: 'D' }, { call(g: Game, c: any) { Sim3.heal(g, c.a, by(c.a, 'R', [150, 250, 350])); } }],
        fx: [{ dmg: 'R' }, { cc: 'knockup', dur: .5 }, { call(g: Game, c: any, q: MatchPlayer) { Sim3.move(g, q, fwd(c.a.pos, q.pos, .8)); } }] },
    });

    // =====================================================================
    // 신지드: 가까운 챔피언을 지나면 이동 속도 / Q 독 구름 토글(2초 중독, 궁 중엔 치유 감소) / W 접착제(이동 불가 · 둔화 지역) / E 머리 위로 던지기 (접착제에 떨어지면 속박) / R 광기의 물약 (25초 능력치)
    const sgCloud = [{ dot: 'Q', dur: 2, id: 'sgQ' }, { call(g: Game, c: any, q: any) { if (K.is(c.a, 'sgR', T(g))) q.gw = { v: .4, until: g.t + 1.5 }; } }];
    K.def('Singed', {
      P: {
        tick(g: Game, a: any) {
          const t = T(g);
          // 유독한 후류: 챔피언(아군 · 적) 곁을 지나면 1중첩(2초, 최대 25) · 중첩마다 이동 속도 25%. 같은 챔피언은 몇 초에 한 번 (3초로)
          const k = K.st(a), sl = k.slip ||= new Map();
          g.pl.forEach((q) => { if (q === a || q.dead || q.recall || D(q, a) >= 2 || (sl.get(q) ?? -99) > t) return; sl.set(q, t + 3); K.addStk(g, a, 'slip', 1, 25, 2); });
          const n = K.stk(a, 'slip'); if (n) K.add(g, a, 'ms', .25 * n, 2, a, { id: 'sgP' });
          if (K.is(a, 'sgR', t)) { const v = by(a, 'R', [5, 12, 19]); Sim3.heal(g, a, v); if (a.mpMax) a.mpCur = Math.min(a.mpMax, a.mpCur + v); }
        },
      },
      Q: { shape: 'self', rad: 300, hit: 'sure', cd: 1, cdFix: 1,
        // 독 구름: 켜 두면 0.5초마다 신지드 자리에 구름(3.25초)을 남긴다. 구름 안 적은 0.25초마다 2초 중독 갱신 (구름 반경은 자료에 없어 200)
        toggle: { rad: 300, every: .5, cost: 13, linger: 2, fx: [],
          self: [{ call(g: Game, c: any) { K.zone(g, c.a, { rad: 200, dur: 3.25, every: .25, fx: sgCloud }, { ...c, key: 'Q', to: [...c.a.pos] }); } }] },
        fx: [{ dot: 'Q', dur: 2, id: 'sgQ' }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * 2; } },
      W: { shape: 'circle', r: 1000, rad: 265, hit: 'sure',
        fx: [{ cc: 'ground', dur: .5 }, { call(g: Game, c: any, q: any) { K.add(g, q, 'ms', -by(c.a, 'W', [.5, .55, .6, .65, .7])!, .5, c.a, { id: 'sgW' }); } }],
        after: [{ call(g: Game, c: any) {
          const a = c.a, at = [...c.to]; K.st(a).wz = { at, until: T(g) + 3 };
          K.zone(g, a, { rad: 265, dur: 3, every: .25, fx: [{ cc: 'ground', dur: .5 }, { call(g2: any, c2: any, q: any) { K.add(g2, q, 'ms', -by(a, 'W', [.5, .55, .6, .65, .7])!, .5, a, { id: 'sgW' }); } }] }, { ...c, to: at });
        } }],
        bonus(g: Game, a: any, tg: any) { return Sim.isCarry(tg) ? .06 : .02; } },
      // E 내던지기: 대상을 싱지드 머리 위로 550 (싱지드 뒤쪽에 떨어진다)
      E: { shape: 'target', r: 125, hit: 'sure',
        fx: [{ dmg: 'E' }, { cc: 'knockup', dur: .7 }, { call(g: Game, c: any, q: any) {
          const a = c.a, d0 = D(a, q), dx = a.pos[0] - q.pos[0], dy = a.pos[1] - q.pos[1], Lh = DMath.hypot(dx, dy) || 1, far = Math.max(1, 550 / 150 - d0);
          let to = Sim.clampP([a.pos[0] + dx / Lh * far, a.pos[1] + dy / Lh * far]);
          if (K.blocked(g, to)) to = Sim.clampP([a.pos[0] + dx / Lh * .8, a.pos[1] + dy / Lh * .8]);
          Sim3.move(g, q, to);
          const w = K.st(a).wz; if (w && w.until > T(g) && Sim.dist(to, w.at) < 265 / 150 + .8) K.add(g, q, 'root', 1, by(a, 'E', [1, 1.25, 1.5, 1.75, 2]), a, { id: 'sgE' });
        } }],
        bonus(g: Game, a: any, tg: any, hits: any) { return Sim.alive(g, a.side).some((x: any) => x !== a && D(x, a) < 5) ? .1 : 0; } },
      R: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ buff: 'apF', v: (g: Game, c: any) => by(c.a, 'R', [25, 60, 95]), dur: 25 }, { buff: 'armF', v: (g: Game, c: any) => by(c.a, 'R', [25, 60, 95]), dur: 25 }, { buff: 'mrF', v: (g: Game, c: any) => by(c.a, 'R', [25, 60, 95]), dur: 25 },
          { buff: 'ms', v: (g: Game, c: any) => by(c.a, 'R', [25, 60, 95])! / 380, dur: 25 }, { buff: 'sgR', v: 1, dur: 25 }],
        when(g: Game, f: any, a: any, foes: any) { const n = foes.filter((q: any) => D(q, a) < 7).length; return n && (f.size >= 3 || a.hp < .6) ? { v: .5, tg: a, to: [...a.pos] } : null; } },
    });

    // =====================================================================
    // 사이온: 죽으면 되살아나 잠깐 더 싸운다 / Q 짧게(둔화) · 길게 모으면(1초 이상) 띄움 + 기절 / W 보호막 → 3초 뒤 터뜨려 최대 체력 비례 / E 첫 대상 둔화 + 방어력 감소 / R 멈출 수 없는 맹공: 멀리서 달려올수록 강함, 부딪힌 자리 기절 · 둔화
    const sionSh = (g: Game, a: MatchPlayer) => !!(a.sh && a.sh.until > g.t && a.sh.v > 0);
    const sionW = (g: Game, a: any) => near(g, a, a.pos, 525 / 150 + .8).forEach((q) => K.hurt(g, a, q, K.amt(a, 'W', q), null, 'skill:W'));
    // R 돌진 시간: 시전 때 이동 속도에서 0.1초마다 +40 (최대 950). 달린 거리 → 걸린 시간 → 피해 · 기절이 3초까지 커진다
    const sionRT = (a: MatchPlayer, d: number) => {
      const x = d * 150, v0 = Math.min(950, (CStats.now(a) || {}).ms || 400), tc = (950 - v0) / 400, xc = v0 * tc + 200 * tc * tc;
      return x <= xc ? (-v0 + Math.sqrt(v0 * v0 + 800 * x)) / 400 : tc + (x - xc) / 950;
    };
    const sionRF = (a: MatchPlayer, d: number) => Math.min(1, sionRT(a, d) / 3);
    const sionRD = (a: MatchPlayer, q: MatchPlayer, k: number) => { const lo = K.amt(a, 'RMIN', q, 'R'), hi = K.amt(a, 'RMAX', q, 'R'); return lo && hi ? { p: lo.p + (hi.p - lo.p) * k } : null; };
    K.def('Sion', {
      dm: {
        Q1: { t: 'p', b: [40, 60, 80, 100, 120], r: [[[40, 50, 60, 70, 80], 'ad']] },
        Q2: { t: 'p', b: [90, 155, 220, 285, 350], r: [[[120, 150, 180, 210, 240], 'ad']] },
        RMIN: { t: 'p', b: [150, 300, 450], r: [[[40, 40, 40], 'bad']] },
        RMAX: { t: 'p', b: [400, 800, 1200], r: [[[80, 80, 80], 'bad']] },
      },
      P: {
        // 죽음을 거부하는 자: 1.5초 뒤 되살아나 최대 체력으로, 0.264초마다 체력이 깎이고(깎는 양이 매번 기본값의 70%씩 늘어남) 0이 되면 끝.
        //  공속 1.75 고정 · 평타에 대상 최대 체력 10% 추가 · 생명력 흡수 100% (흡수로 버티는 시간이 늘어난다). 처치 보상은 원래대로 준다
        //  엔진 한계: 되살아난 몸은 맞을 수 있는 몸(선수)이 아니라 적이 쳐서 일찍 끝낼 수 없다 → 체력 감소 · 흡수로만 끝난다
        death(g: Game, v: MatchPlayer) {
          const M = mhp(v), base = L(v, 2.3, 24.4), z = { rad: 400, dur: 60, every: .25, first: 1.5, ghost: 1,
            self: [{ always: 1, call(g2: Game, c: any) {
              const a = c.a, zz = c.zone; if (zz.zh == null) { zz.zh = M; zz.n = 0; zz.acc = .5; }
              zz.n++; zz.zh -= base * (1 + .7 * (zz.n - 1)) * .25 / .264;
              if (zz.zh <= 0) { zz.until = 0; return; }
              const q = near(g2, a, zz.at, 6).sort((x, y) => Sim.dist(x.pos, zz.at) - Sim.dist(y.pos, zz.at))[0]; if (!q) return;
              if (Sim.dist(q.pos, zz.at) > 1.3) { zz.at = fwd(zz.at, q.pos, Math.min(zz.n <= 10 ? 1 : .65, Sim.dist(q.pos, zz.at) - 1)); return; }   // 죽음의 질주: 처음 2.4초 이동 속도 67% 더
              zz.acc += 1.75 * .25;
              while (zz.acc >= 1 && !q.dead) { zz.acc -= 1; const A = CStats.now(a), fr = K.hurt(g2, a, q, { p: A.ad + .1 * mhp(q) }, null, 'skill:P', {}); zz.zh = Math.min(M, zz.zh + (fr || 0) * mhp(q)); }
            } }] };
          K.zone(g, v, z, { g, a: v, f: null, key: 'P', to: [...v.pos], foes: [], us: [] });
        },
        // W 영혼의 용광로 기본 지속: 처치마다 최대 체력 +4, 챔피언 관여 +15 (CS 증가로 미니언 · 몬스터 처치를 본다)
        tick(g: Game, a: MatchPlayer) { const k = K.st(a), cs = a.cs || 0; if (k.cs0 == null) k.cs0 = cs; if (rk(a, 'W') >= 1 && cs > k.cs0) K.addX(g, a, 'hp', 4 * (cs - k.cs0)); k.cs0 = cs; },
        kill(g: Game, a: MatchPlayer, v: MatchPlayer) { if (isCh(v) && rk(a, 'W') >= 1) K.addX(g, a, 'hp', 15); },
      },
      Q: { modes: {
        tap: { shape: 'line', r: 500, w: 200, hit: 'sure', ct: .25, fx: [{ dmg: 'Q1' }, { slow: .5, dur: .25 }] },
        // 길게: 1.5초 모아 내려친다 (그사이 범위를 벗어나면 빗나감)
        full: { shape: 'line', r: 775, w: 250, rad: 300, hit: 'sure', ct: 1.5, land: 1.5, dodge: .55,   // dodge(v3.5): 모으는 1.5초 동안 걸어서 피할 확률 (묶여 있으면 못 피한다). 예전에는 반드시 맞아 피해의 30%가 Q였다
          fx: [{ dmg: 'Q2', x: .85 }, { cc: 'knockup', dur: .85 }, { cc: 'stun', dur: 1.9 }],
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return hard(tg, T(g)) ? .15 : 0; } },
      } },
      W: { win: 6, stages: [
        { shape: 'self', kind: 'self', hit: 'sure', fx: [],
          self: [{ shield: { b: [60, 75, 90, 105, 120], r: [[[40, 40, 40, 40, 40], 'ap'], [[8, 10, 12, 14, 16], 'hp']] }, rk: 'W', dur: 6 },
            { call(g: Game, c: any) { const a = c.a, t0 = T(g); K.later(g, t0 + 5.9, () => { const r = K.st(a).re.W; if (r && r.t0 === t0 && !a.dead && sionSh(g, a)) { sionW(g, a); K.st(a).re.W = null; a.cd2.W = Math.max(a.cd2.W || 0, t0 + K.cdOf(a, Sim3.kit(a).find((s: any) => s.key === 'W'))); } }); } }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < 5).length; return n ? { v: .25 + .05 * n, tg: a, to: [...a.pos] } : null; } },
        { shape: 'self', rad: 525, hit: 'sure', gap: 3, need: (a: MatchPlayer) => K.g && sionSh(K.g, a), fx: [{ dmg: 'W' }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const h = foes.filter((q: MatchPlayer) => D(q, a) < 525 / 150 + .8); return h.length ? { v: .2 + .1 * h.length, tg: h[0], to: [...a.pos], hits: h } : null; } },
      ] },
      E: { shape: 'line', r: 800, w: 160, spd: 1800, stop: 1,
        fx: [{ dmg: 'E' }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -by(c.a, 'E', [.4, .45, .5, .55, .6])!, 2.5, c.a, { id: 'sionE' }); } }, { debuff: 'arm', v: -.2, dur: 4 }] },
      // R 멈출 수 없는 맹공: 달려 부딪히면 피해 · 둔화 3초 · 기절. 피해(최소 → 최대)와 기절(0.25 → 1.75초)은 달린 시간(3초에 최대)으로
      //  설계: 싸움 안에서는 사거리 1800까지 달려 들어간다. 8초 동안 맵을 가로지르는 돌진은 운영 엔진(합류 궁) 몫
      R: { shape: 'target', r: 1800, hit: 'sure', use: ['engage'],
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return D(tg, a) <= 1800 / 150 + 1 ? foes.filter((q: MatchPlayer) => q === tg || Sim.dist(q.pos, tg.pos) < 400 / 150 + .5) : []; },
        self: [{ call(g: Game, c: any) { c.rf = sionRF(c.a, c.tg ? D(c.tg, c.a) : 0); } }, { buff: 'unstop', v: 1, dur: 2 }, { dash: 'target', d: 13, gap: .8 }],
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.hurt(g, c.a, q, sionRD(c.a, q, c.rf || 0), c.f, 'skill:R'); } }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -by(c.a, 'R', [.4, .45, .5])!, 3, c.a, { id: 'sionR' }); } },
          { cc: 'stun', dur: 1, durF: (g: Game, c: any) => .25 + 1.5 * (c.rf || 0) }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { const d = sionRD(a, q, sionRF(a, D(q, a))); return d ? Sim3.frac(a, q, d) : 0; } },
    });

    // =====================================================================
    // 시비르: 적중하면 이동 속도 / Q 부메랑(돌아오며 한 번 더) / W 튕기는 평타 + 공속 / E 주문 방어막(막으면 회복) / R 사냥 개시 (주변 아군 이동 속도 · 평타마다 기본 스킬 쿨 감소)
    const sivBlock = (g: Game, a: MatchPlayer) => { const k = K.st(a); if (k.sivB) k.sivB.used = 1; K.later(g, T(g) + .25, () => { if (a.dead) return; Sim3.heal(g, a, by(a, 'E', [.6, .65, .7, .75, .8])! * ad(a) + .5 * ap(a)); K.add(g, a, 'ms', L(a, 55, 75) / 330, 1.5, a, { id: 'sivP' }); }); };
    K.def('Sivir', {
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const t = T(g);
          K.add(g, a, 'ms', L(a, 55, 75) / 330, 1.5, a, { id: 'sivP' });
          if (K.is(a, 'sivR', t)) ['Q', 'W', 'E'].forEach((k) => { a.cd2[k] = Math.max(t, (a.cd2[k] || 0) - .5); });
          if (K.is(a, 'sivW', t)) {
            const f = ctx.f, A = ctx.A, x = by(a, 'W', [.4, .425, .45, .475, .5])! * (ctx.crit ? 1.75 : 1);
            g.pl.filter((q) => q !== v && q.side !== a.side && !q.dead && (!f || f.mem.has(q)) && Sim.dist(q.pos, v.pos) < 500 / 150 + .5).slice(0, 4)
              .forEach((q) => K.hurt(g, a, q, { p: A.ad * x }, f, 'skill:W'));
          }
        },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if (hits.length) K.add(g, a, 'ms', L(a, 55, 75) / 330, 1.5, a, { id: 'sivP' }); },
        // E 주문 방어막: 적 스킬 피해도 막는다 (상태이상은 Kit3.add가 막는다). 같은 순간 같은 시전자의 나머지 효과(피해 · 상태이상)도 같이 막힌다
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) {
          if (!src || src.side === v.side || !/^(skill|lane):/.test(ctx.tag)) return;
          const t = T(g), k = K.st(v), ss = K.live(v, t).find((x: any) => x.type === 'sshield'), b = k.sivB;
          if (ss && !ss.blk) { ss.blk = { src, t }; ctx.fr = 0; sivBlock(g, v); K.later(g, t + .001, () => K.clear(v, (x: any) => x === ss)); return; }
          if (ss && ss.blk) { if (ss.blk.src === src && ss.blk.t === t) ctx.fr = 0; return; }
          // 상태이상이 먼저 와서 방어막이 이미 사라졌으면: 이번 틱(아직 못 본 사이) 같은 시전의 피해로 보고 막는다
          if (b && b.until > t && !b.used && !b.seen) { b.used = 1; ctx.fr = 0; sivBlock(g, v); }
        },
      },
      Q: { shape: 'line', r: 1250, w: 180, spd: 1450,
        self: [{ call(g: Game, c: any) { c.qEnd = Sim3.past(c.a.pos, c.to, 1250 / 150); } }],
        fx: [{ dmg: 'Q', xf: (g: Game, c: any) => 1 + .5 * ((K.stat(c.a) || {}).crit || 0) },
          { dmg: 'Q', xf: (g: Game, c: any) => 1 + .5 * ((K.stat(c.a) || {}).crit || 0), delay: .75, est: .6, if: (g: Game, c: any, q: MatchPlayer) => Sim3.seg(c.a.pos, c.qEnd || c.to, q.pos) < 180 / 300 + .6 }] },
      W: { shape: 'self', kind: 'self', use: ['buff'], v: .35, self: [{ buff: 'as', v: (g: Game, c: any) => by(c.a, 'W', [.2, .25, .3, .35, .4]), dur: 4 }, { buff: 'sivW', v: 1, dur: 4 }, reset] },
      // E 주문 방어막: 1.5초 동안 적 스킬 하나(피해 · 상태이상)를 막는다. 막으면 0.25초 뒤 회복 + 패시브 이동 속도
      E: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ buff: 'sshield', v: 1, dur: 1.5 }, { call(g: Game, c: any) {
          const a = c.a, t = T(g), b: Dict = K.st(a).sivB = { until: t + 1.5 };
          // 0.25초마다 방어막이 남아 있는지 본다: 상태이상에 막혀 사라졌으면 회복
          K.zone(g, a, { rad: 100, dur: 1.5, every: .25, at: 'self', follow: 1, show: 0, self: [{ always: 1, call(g2: Game) { if (b.used || b.seen || K.is(a, 'sshield', T(g2))) return; b.seen = 1; b.used = 1; sivBlock(g2, a); } }] }, c);
        } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const th = foes.filter((q: MatchPlayer) => D(q, a) < 6 && ((q.dash || 0) >= g.t || q.kind === 'tank' || q.kind === 'dive' || (q.cc || 0) < g.t && (q.castUntil || 0) > g.t));
          return th.length && (a.hp < .7 || th.some((q: MatchPlayer) => D(q, a) < 3)) ? { v: .22 + .06 * th.length, tg: a, to: [...a.pos] } : null;
        } },
      R: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) { const a = c.a, d = by(a, 'R', [8, 10, 12]), v = by(a, 'R', [.2, .25, .3]); Sim.alive(g, a.side).filter((x: MatchPlayer) => D(x, a) < 1000 / 150 + .8).forEach((x: MatchPlayer) => K.add(g, x, 'ms', v, d, a, { id: 'sivRms' })); K.add(g, a, 'sivR', 1, d, a); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < 10).length; return n && (f.size >= 4 || a.hp < .4) ? { v: .4 + .03 * us.length, tg: a, to: [...a.pos] } : null; } },
    });

    // =====================================================================
    // 스카너: 진동(3중첩이면 최대 체력 비례 지속 피해) / Q 바위: 다음 3타 강화(3번째 최대 체력 8% + 둔화) 또는 던지기 / W 보호막 + 충격파 / E 돌진해 붙잡고 끌고 가기 (벽에 박으면 기절 · 쿨 35% 감소) / R 꿰뚫기 (최대 3명 제압, 끌고 감)
    const quake = (g: Game, a: MatchPlayer, q: MatchPlayer) => {
      if (q.dead) return; const n = K.addMark(g, a, q, 'quake', 1, 3, 4);
      if (n >= 3 && !K.mark(q, 'quakeOn', a)) { K.addMark(g, a, q, 'quakeOn', 1, 1, 4); Sim3.dot(g, a, q, { m: L(a, .05, .09) * mhp(q) / 4 }, 4, 'skarP', 'skill:P'); }
    };
    const quakeFx = { call(g: Game, c: any, q: MatchPlayer) { quake(g, c.a, q); } };
    const rock = (a: MatchPlayer) => K.st(a).rock || 0;
    const rockHit = (g: Game, a: MatchPlayer, q: MatchPlayer, f: Fight | null) => {
      const k = K.st(a), last = rock(a) <= 1; k.rock = Math.max(0, rock(a) - 1);
      [q, ...near(g, a, q.pos, 1.5).filter((x) => x !== q)].forEach((x: MatchPlayer) => {
        K.hurt(g, a, x, K.scale(K.amt(a, 'Q', x), 1 / 3), f, 'skill:Q');
        if (last) { K.hurt(g, a, x, K.amt(a, 'Q3', x), f, 'skill:Q'); K.add(g, x, 'ms', -.4, 1, a, { id: 'skarQ' }); }
      });
    };
    K.def('Skarner', {
      dm: { Q3: { t: 'p', b: [0], r: [[[8, 8, 8, 8, 8], 'tmax']] } },
      P: { hit(g: Game, a: MatchPlayer, v: MatchPlayer) { quake(g, a, v); } },
      Q: { win: 5, cdFirst: 1, stages: [
        { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .35, fx: [],
          self: [{ call(g: Game, c: any) { const k = K.st(c.a); k.rock = 3; k.next = k.next.filter((x: any) => x.key !== 'Q'); k.next.push({ n: 3, until: T(g) + 5, key: 'Q', fx: [{ call(g2: Game, c2: any, q: MatchPlayer) { rockHit(g2, c.a, q, c2.f); } }] }); } },
            { buff: 'as', v: (g: Game, c: any) => by(c.a, 'Q', [.2, .25, .3, .35, .4]), dur: 5 }, reset] },
        // 던지기: 바위가 남아 있으면 첫 적에게 3번째 타격 효과 (멀어진 적)
        { shape: 'line', r: 1000, w: 180, spd: 1600, stop: 1, gap: .5, need: (a: MatchPlayer) => rock(a) > 0,
          fx: [{ dmg: 'Q', x: 1 / 3 }, { dmg: 'Q3' }, { slow: .4, dur: 1 }, quakeFx],
          after: [{ call(g: Game, c: any) { const k = K.st(c.a); k.rock = 0; k.next = k.next.filter((x: any) => x.key !== 'Q'); } }],
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return D(tg, a) > a.rng + .6 ? .15 : -.2; } },
      ] },
      W: { shape: 'self', rad: 600, hit: 'sure', self: [{ shield: { b: [0], r: [[[8, 8, 8, 8, 8], 'hp']] }, rk: 'W', dur: 2.5 }], fx: [{ dmg: 'W' }, { slow: .2, dur: 1 }] },
      E: { shape: 'line', r: 1200, w: 150, spd: 900, stop: 1, use: ['engage'], self: [{ dash: 'target', d: 8, gap: .6 }],
        fx: [{ cc: 'suppress', dur: 1 }, { move: 'ally', d: 3.5, wall: [{ cc: 'stun', dur: 1.1 }, { dmg: 'E' }, { reset: 'E', x: .65 }] }, { call(g: Game, c: any, q: MatchPlayer) { Sim3.move(g, c.a, fwd(q.pos, c.a.pos, .8)); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'E', q)) * .4; } },
      R: { shape: 'line', r: 625, w: 350, hit: 'sure', ct: .25, use: ['engage'],
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const e = Sim3.past(a.pos, to, 625 / 150 + .5); return foes.filter((q: MatchPlayer) => Sim3.seg(a.pos, e, q.pos) < 350 / 300 + .8).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a)).slice(0, 3); },
        fx: [{ dmg: 'R' }, { cc: 'suppress', dur: 1.5 }, quakeFx],
        after: [{ call(g: Game, c: any) {
          const a = c.a; if (!c.hits.length) return; K.add(g, a, 'ms', .4, 1.5, a, { id: 'skarR' });
          const to = fwd(a.pos, Sim.fountain(a.side), 1.5); Sim3.move(g, a, to);
          const tg = c.hits[0]; c.hits.forEach((q: MatchPlayer) => { if (!q.dead) Sim3.move(g, q, fwd(a.pos, tg.pos, 1.3)); });
        } }] },
    });

    // =====================================================================
    // 스몰더: 용 연습 중첩(스킬로 챔피언 적중 · Q 막타) → Q 25 폭발 · 225 화상 + 6.5% 처형 / W 재채기(챔피언 맞으면 폭발) / E 날아오르며 약한 적에게 연사 / R 엄마의 불길 (중앙 1.5배 · 둔화 · 자기 회복)
    const sm = (a: any) => K.stk(a, 'drag');
    const smCrit = (a: any) => (K.stat(a) || {}).crit || 0;
    K.def('Smolder', {
      dm: { W2: { t: 'p', b: [10, 35, 60, 85, 110], r: [[[65, 65, 65, 65, 65], 'bad'], [[80, 80, 80, 80, 80], 'ap']] } },
      P: {
        init(g: Game, a: any) { K.addStk(g, a, 'drag', g.t * .1); },   // 경기 중간에 시작할 때(실험장)만: 그때까지 쌓았을 중첩 (분당 약 6)
        // 싸움 밖: 웨이브 정리에 쓴 Q는 미니언을 잡아 중첩 · 라인 견제 스킬이 챔피언을 맞히면 맞힌 수만큼 (E는 한 번에 1)
        //  엔진 한계: 웨이브 정리는 몇 마리를 잡았는지 몰라 Q 한 번에 1마리(25중첩부터는 폭발로 2마리)로 본다
        tick(g: Game, a: any) {
          const q = farmUsed(a, 'Q'); if (q) K.addStk(g, a, 'drag', q * (sm(a) >= 25 ? 2 : 1));
          lanePokes(g, a).forEach((e) => { if (e.hit.length) K.addStk(g, a, 'drag', e.key === 'E' ? 1 : e.hit.length); });
        },
        cast(g: Game, a: any, sk: any, hits: any) { const n = hits.filter(isCh).length; if (n) K.addStk(g, a, 'drag', n); },
      },
      // Q 초강력 불숨: 치명타 확률 따라 최대 75% 더 · 중첩의 40~70% 추가 마법 피해. 25중첩 폭발 · 125중첩 갈래 불꽃 · 225중첩 화상 + 처형
      //  갈래 불꽃: 맞은 자리에서 2 + 중첩 100당 0.8개(올림)가 부채꼴로 뻗어 끝에서 터진다 → 아직 안 맞은 적에게 50% (갈래 길이는 자료에 없어 500)
      Q: { shape: 'target', r: 550, hit: 'sure',
        hits(a: any, to: any, tg: any, foes: any) { if (D(tg, a) > 550 / 150 + 1.3) return []; return sm(a) >= 25 ? foes.filter((q: any) => q === tg || Sim.dist(q.pos, tg.pos) < 285 / 150 + .5) : [tg]; },
        fx: [{ dmg: 'Q', xf: (g: Game, c: any) => 1 + .75 * smCrit(c.a) }, { call(g: Game, c: any, q: any) { K.hurt(g, c.a, q, { m: (.4 + .3 * smCrit(c.a)) * sm(c.a) }, c.f, 'skill:Q'); } },
          { call(g: Game, c: any, q: any) { if (sm(c.a) < 225 || q.dead) return; Sim3.dot(g, c.a, q, { t: (.025 * bonusAD(c.a) / 100 + .005 * sm(c.a) / 100) * mhp(q) / 3 }, 3, 'smBurn', 'skill:Q'); } },
          { execute: (g: Game, c: any) => (sm(c.a) >= 225 ? .065 : 0) }],
        after: [{ call(g: Game, c: any) {
          const a = c.a, tg = c.tg; if (sm(a) < 125 || !tg || !c.hits.includes(tg)) return;
          const n = Math.ceil(2 + .8 * sm(a) / 100), dx = tg.pos[0] - a.pos[0], dy = tg.pos[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1;
          near(g, a, tg.pos, 500 / 150 + .8).filter((q) => !c.hits.includes(q) && ((q.pos[0] - tg.pos[0]) * dx + (q.pos[1] - tg.pos[1]) * dy) / Lh > 0)
            .sort((x, y) => Sim.dist(x.pos, tg.pos) - Sim.dist(y.pos, tg.pos)).slice(0, n)
            .forEach((q) => { K.hurt(g, a, q, K.scale(K.amt(a, 'Q', q), .5 * (1 + .75 * smCrit(a))), c.f, 'skill:Q'); K.hurt(g, a, q, { m: .5 * (.4 + .3 * smCrit(a)) * sm(a) }, c.f, 'skill:Q'); });
        } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, { m: .5 * sm(a) }); } },
      W: { shape: 'line', r: 1500, w: 115, spd: 2000,
        fx: [{ dmg: 'W' }, { slow: .35, dur: 1.5 }, { call(g: Game, c: any, q: any) { const a = c.a; near(g, a, q.pos, 385 / 150 + .5).forEach((x) => { K.hurt(g, a, x, K.amt(a, 'W2', x), c.f, 'skill:W'); K.hurt(g, a, x, { m: .55 * sm(a) }, c.f, 'skill:W'); }); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'W2', q)) + Sim3.frac(a, q, { m: .55 * sm(a) }); } },
      // E 파닥파닥: 1.25초 비행(이동 속도 75%) · 가장 가깝고 약한 적에게 5발(+중첩 100마다 1발)
      E: { shape: 'self', kind: 'self', hit: 'sure', use: ['fled'], fx: [],
        self: [{ buff: 'ms', v: .75, dur: 1.25 }, { dash: 'away', d: 2.5, if: (g: Game, c: any) => c.a.hp < .45 }],
        after: [{ call(g: Game, c: any) {
          const a = c.a, n = 5 + Math.floor(sm(a) / 100), q = near(g, a, a.pos, 700 / 150 + .8).sort((x, y) => (x.hp + D(x, a) * .05) - (y.hp + D(y, a) * .05))[0]; if (!q) return;
          for (let i = 0; i < n && !q.dead; i++) { K.hurt(g, a, q, K.scale(K.amt(a, 'E', q), 1 / 5), c.f, 'skill:E'); K.hurt(g, a, q, { m: .12 * sm(a) }, c.f, 'skill:E'); }
        } }],
        when(g: Game, f: any, a: any, foes: any) {
          const inR = foes.filter((q: any) => D(q, a) < 700 / 150 + .8); if (!inR.length) return null;
          const th = foes.filter((q: any) => D(q, a) < q.rng + 1).length;
          return { v: .2 + (a.hp < .45 && th ? .2 : 0) + (inR.some((q: any) => q.hp < .25) ? .1 : 0), tg: a, to: [...a.pos] };
        } },
      R: { shape: 'line', r: 4200, w: 600, spd: 1700,
        fx: [{ dmg: 'R', xf: (g: Game, c: any, q: any) => (Sim3.seg(c.a.pos, Sim3.past(c.a.pos, c.to, 4200 / 150), q.pos) < 125 / 300 + .4 ? 1.5 : 1) },
          { slow: .4, dur: 2, if: (g: Game, c: any, q: any) => Sim3.seg(c.a.pos, Sim3.past(c.a.pos, c.to, 4200 / 150), q.pos) < 125 / 300 + .4 }],
        after: [{ heal: { b: [100, 135, 170], r: [[[50, 50, 50], 'bad'], [[75, 75, 75], 'ap']] }, rk: 'R' }] },
    });

    // =====================================================================
    // 소나: 아첼레란도(스킬 가속 중첩) · 파워 코드(기본 스킬 3번 뒤 평타 강화: 마지막 스킬 따라 추가 피해 / 피해 감소 / 둔화) / Q 가까운 두 적 · 다음 평타 / W 자신 + 가장 다친 아군 회복, 주변 보호막 / E 이동 속도 / R 직선 기절
    const sonaAcc = (g: Game, a: any, n: any) => { if (K.stk(a, 'acc') >= 120) { a.cd2.R = Math.max(T(g), (a.cd2.R || 0) - 1.5 * n); return; } const s = K.addStk(g, a, 'acc', n, 120); K.add(g, a, 'ah', Math.min(60, .5 * s), 9999, a, { id: 'sonaAcc' }); };   // 120중첩이면 대신 R 재사용 대기 1.5초 감소
    K.def('Sona', {
      P: {
        init(g: Game, a: any) { sonaAcc(g, a, Math.min(120, g.t / 60 * 3)); },
        // 라인전: 견제 Q가 챔피언을 맞히면 맞힌 수만큼 (엔진 laneTick 기록)
        //  엔진 한계: 라인전 W(다친 아군 회복 · 보호막)는 운영 엔진이 쓰지 않아 시간 비례로 (분당 1.5, 라인에 있을 때)
        tick(g: Game, a: any) {
          lanePokes(g, a).forEach((e) => { if (e.key === 'Q' && e.hit.length) sonaAcc(g, a, e.hit.length); });
          if (K.stk(a, 'acc') < 120 && Sim.inLane && Sim.inLane(a) && !g.fights.some((f) => f.mem.has(a))) sonaAcc(g, a, 1.5 / 60);
        },
        cast(g: Game, a: any, sk: any, hits: any) {
          if (!'QWE'.includes(sk.key)) return; const k = K.st(a);
          K.addStk(g, a, 'chord', 1, 3); k.lastB = sk.key;
          if (sk.key === 'Q' && hits.length) sonaAcc(g, a, hits.filter(isCh).length);
          if (sk.key === 'W') sonaAcc(g, a, 1);
        },
        hit(g: Game, a: any, v: any, ctx: any) {
          const k = K.st(a), t = T(g), A = ctx.A;
          if ((k.qBuf || 0) > t) { k.qBuf = 0; ctx.r.m += by(a, 'Q', [10, 15, 20, 25, 30])! + .1 * A.ap; }
          if (K.stk(a, 'chord') < 3) return;
          k.stk.chord = { n: 0 };
          if (k.lastB === 'Q') ctx.r.m += L(a, 30, 360) + .3 * A.ap;
          else { ctx.r.m += L(a, 20, 240) + .2 * A.ap; if (k.lastB === 'W') K.add(g, v, 'amp', -(.25 + .04 * A.ap / 100), 3, a, { id: 'sonaDim' }); else if (k.lastB === 'E') K.add(g, v, 'ms', -Math.min(.99, .5 + .04 * A.ap / 100), 2, a, { id: 'sonaTempo' }); }
        },
      },
      Q: { shape: 'self', rad: 825, hit: 'sure',
        hits(a: any, to: any, tg: any, foes: any) { return foes.filter((q: any) => D(q, a) < 825 / 150 + .8).sort((x: any, y: any) => D(x, a) - D(y, a)).slice(0, 2); },
        fx: [{ dmg: 'Q' }], after: [{ call(g: Game, c: any) { K.st(c.a).qBuf = T(g) + 5; } }] },
      W: { shape: 'ally', r: 1000, kind: 'ally', to: 'ally', hit: 'sure', fx: [],
        self: [{ heal: { b: [30, 45, 60, 75, 90], r: [[[30, 30, 30, 30, 30], 'ap']] }, rk: 'W', to: 'self' },
          { heal: { b: [30, 45, 60, 75, 90], r: [[[30, 30, 30, 30, 30], 'ap']] }, rk: 'W', to: 'ally', if: (g: Game, c: any) => !!c.ally && c.ally !== c.a },
          { shield: { b: [25, 45, 65, 85, 105], r: [[[25, 25, 25, 25, 25], 'ap']] }, rk: 'W', dur: 1.5, to: 'allies' }] },
      E: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) { const a = c.a; Sim.alive(g, a.side).filter((x: any) => x !== a && D(x, a) < 430 / 150 + 1).forEach((x: any) => K.add(g, x, 'ms', by(a, 'E', [.1, .12, .14, .16, .18])! + .02 * ap(a) / 100, 3, a, { id: 'sonaE2' })); K.add(g, a, 'ms', .2 + .02 * ap(a) / 100, 3, a, { id: 'sonaE' }); } }],
        when(g: Game, f: any, a: any, foes: any) { const th = foes.filter((q: any) => D(q, a) < 4).length; if (a.hp < .5 && th) return { v: .2, tg: a, to: [...a.pos] }; return g.t - (f.t0 ?? g.t) < 2 && foes.some((q: any) => D(q, a) < 10) ? { v: .1, tg: a, to: [...a.pos] } : null; } },
      R: { shape: 'line', r: 900, w: 280, spd: 2400, fx: [{ dmg: 'R' }, { cc: 'stun', dur: 1.5 }] },
    });

    // =====================================================================
    // 소라카: 다친 아군 쪽으로 빨라짐 / Q 별똥별(적중하면 회복 지속) / W 아군 회복 (체력 10% 소모, 회복 지속 중이면 거의 없음) / E 침묵 지역 → 1.5초 뒤 속박 / R 전역: 아군 모두 회복 (싸움 밖에서도 다른 싸움의 아군을 살린다)
    const wish = { b: [150, 250, 350], r: [[[50, 50, 50], 'ap']] };
    const sorakaWish = (g: Game, a: any) => Sim.alive(g, a.side).forEach((x: any) => Sim3.heal(g, x, K.healAmt(a, wish, x, 'R') * (x.hp < .4 ? 1.5 : 1)));
    const sorakaNeed = (g: Game, a: any) => { const tm = Sim.alive(g, a.side).filter((x: any) => g.fights.some((f) => f.mem.has(x))); return { low: tm.filter((x: any) => x.hp < .3).length, miss: tm.reduce((s: any, x: any) => s + (1 - x.hp), 0) }; };
    K.def('Soraka', {
      P: {
        tick(g: Game, a: any) {
          if (Sim.alive(g, a.side).some((x: any) => x !== a && x.hp < .4 && D(x, a) < 10)) K.add(g, a, 'ms', .9, 1, a, { id: 'sorP' });
          // R 소원: 자기 싸움 밖에서 다른 싸움의 아군이 쓰러지려 하면 (싸움 안에서는 일반 판단)
          if (a.dead || a.lvl < 6 || g.fights.some((f) => f.mem.has(a))) return;
          const s = Sim3.kit(a).find((x: any) => x.key === 'R'); if (!s || !K.ready(g, a, s)) return;
          const n = sorakaNeed(g, a); if (n.low >= 1 && (n.low >= 2 || n.miss > 1.2 || g.r() < .6)) K.cast(g, null, a, { s, tg: a, to: [...a.pos], hits: [] }, [], Sim.alive(g, a.side), true);
        },
      },
      Q: { shape: 'circle', r: 800, rad: 265, land: .5, fx: [{ dmg: 'Q' }, { slow: .3, dur: 1.5 }],
        after: [{ call(g: Game, c: any) {
          if (!c.hits.length) return; const a = c.a, t = T(g), h = (by(a, 'Q', [60, 75, 90, 105, 120])! + .3 * ap(a)) / 5;
          K.add(g, a, 'rejuv', 1, 2.5, a); K.add(g, a, 'ms', by(a, 'Q', [.2, .225, .25, .275, .3])! * .6, 2.5, a, { id: 'sorQ' });
          for (let i = 1; i <= 5; i++) K.later(g, t + i * .5, () => { if (!a.dead) Sim3.heal(g, a, h); });
        } }] },
      W: { shape: 'ally', r: 550, kind: 'ally', to: 'ally', hit: 'sure', need: (a: any) => a.hp > .1, fx: [],
        self: [{ heal: { b: [90, 110, 130, 150, 170], r: [[[50, 50, 50, 50, 50], 'ap']] }, rk: 'W', to: 'ally' },
          { call(g: Game, c: any) { const a = c.a, rj = K.is(a, 'rejuv', T(g)); a.hp = Math.max(.05, a.hp - .1 * (rj ? 1 - by(a, 'W', [.8, .85, .9, .95, 1])! : 1)); } }],
        when(g: Game, f: any, a: any, foes: any, us: any) {
          if (a.hp < .2 && !K.is(a, 'rejuv', T(g))) return null;
          const al = us.filter((x: any) => x !== a && !x.dead && D(x, a) < 550 / 150 + 1.5 && x.hp < .8).sort((x: any, y: any) => x.hp - y.hp)[0]; if (!al) return null;
          const amt = K.healAmt(a, { b: [90, 110, 130, 150, 170], r: [[[50, 50, 50, 50, 50], 'ap']] }, al, 'W') / mhp(al);
          return part({ v: Math.min(amt, 1 - al.hp) * 1.4 + (al.hp < .35 ? .12 : 0) + (Sim3.incoming(g, al, foes) > 0 ? .05 : 0), tg: al, to: [...al.pos], ally: [al] });
        } },
      E: { shape: 'circle', r: 925, rad: 260, hit: 'sure',
        fx: [{ dmg: 'E', x: .5 }, { cc: 'silence', dur: 1.5 },
          { delay: 1.5, if: (g: Game, c: any, q: any) => Sim.dist(q.pos, c.to) < 260 / 150 + .8, dmg: 'E', x: .5 },
          { delay: 1.5, if: (g: Game, c: any, q: any) => Sim.dist(q.pos, c.to) < 260 / 150 + .8, cc: 'root', dur: 1, durF: (g: Game, c: any) => by(c.a, 'E', [1, 1.25, 1.5, 1.75, 2]) }] },
      R: { shape: 'self', kind: 'self', hit: 'sure', fx: [], self: [{ call(g: Game, c: any) { sorakaWish(g, c.a); } }],
        when(g: Game, f: any, a: any) { const n = sorakaNeed(g, a); return n.low >= 1 || n.miss > 1.8 ? { v: .3 + .15 * n.low + .1 * n.miss, tg: a, to: [...a.pos] } : null; } },
    });

    // =====================================================================
    // 스웨인: 영혼 조각(챔피언 처치 · 관여 → 체력 회복) / Q 다섯 줄기(가까울수록 많이 맞음) / W 1.5초 뒤 폭발 / E 돌아오며 속박 → 끌어오기 / R 악마 승천(주변 흡수 · 에너지가 떨어지거나 싸움이 끝나면 꺼짐) · 2초 뒤 악마 불꽃
    const swSoul = (g: Game, a: MatchPlayer) => { Sim3.heal(g, a, L(a, .03, .06) * mhp(a)); K.addX(g, a, 'hp', 15); };
    const f0 = (g: Game, a: MatchPlayer) => { const f = g.fights.find((x) => x.mem.has(a)); return f ? f.size : 0; };
    const swFlare = (g: Game, a: any, f: any) => near(g, a, a.pos, 650 / 150 + .8).forEach((q) => { K.hurt(g, a, q, K.amt(a, 'R2', q), f, 'skill:R'); K.add(g, q, 'ms', -.6, 1.5, a, { id: 'swFlare' }); });
    K.def('Swain', {
      dm: {
        RT: { t: 'm', b: [7.5, 12.5, 17.5], r: [[[2.5, 2.5, 2.5], 'ap']] },
        R2: { t: 'm', b: [150, 250, 350], r: [[[50, 50, 50], 'ap']] },
      },
      P: {
        // 영혼 조각: 챔피언이 죽으면(관여) · W에 맞은 챔피언 · E로 끌어온 챔피언에게서 하나씩. 최대 체력 3~6% 회복 + 영구 체력 15
        kill(g: Game, a: MatchPlayer) { swSoul(g, a); const k = K.st(a); if (k.tog.R) k.swE = 50; },
      },
      Q: { shape: 'cone', r: 725, ang: 32, hit: 'sure', fx: [{ dmg: 'Q', xf: (g: Game, c: any, q: MatchPlayer) => (D(q, c.a) < 3 ? 1 : .6) }] },
      W: { shape: 'circle', r: 1800, rad: 325, land: 1.5, hit: 'sure',   // 설계: 사거리 5500 → 싸움 안 1800 (싸움 밖 멀리 쓰는 시야 · 견제는 운영 엔진 몫)
        fx: [{ dmg: 'W' }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -by(c.a, 'W', [.5, .55, .6, .65, .7])!, 1.5, c.a, { id: 'swW' }); } }, { call(g: Game, c: any, q: MatchPlayer) { if (isCh(q) && !c.a.dead) swSoul(g, c.a); } }] },
      E: { shape: 'line', r: 850, w: 180, spd: 1125, stop: 1,
        fx: [{ dmg: 'E' }, { cc: 'root', dur: 1.5 }, { delay: .5, move: 'toward', d: 290 / 150, if: (g: Game, c: any, q: MatchPlayer) => K.is(q, 'root', T(g)) }, { delay: .5, call(g: Game, c: any, q: MatchPlayer) { if (isCh(q) && K.is(q, 'root', T(g))) swSoul(g, c.a); } }] },
      R: { shape: 'self', rad: 650, hit: 'sure', fx: [{ dmg: 'RT' }],
        self: [{ call(g: Game, c: any) { K.st(c.a).swE = 50; } }],
        toggle: { rad: 650, every: .5, linger: 1.5,
          fx: [{ dmg: 'RT' }, { call(g: Game, c: any) { Sim3.heal(g, c.a, by(c.a, 'R', [7.5, 15, 22.5])! + .025 * ap(c.a) + .0075 * bHP(c.a)); c.nT = (c.nT || 0) + 1; } }],
          self: [{ call(g: Game, c: any) {
            const a = c.a, k = K.st(a), t = T(g), el = t - ((k.togAt || {}).R || t), ch = near(g, a, a.pos, 650 / 150 + .8).length;
            k.swE = Math.min(50, (k.swE ?? 50) - (el > 5 ? 7.5 : 5) + (ch ? 10 : 0));
            if (k.swE <= 0) { k.tog.R = false; swFlare(g, a, c.f); }
          } }] },
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'RT', q)) * 12 + Sim3.frac(a, q, K.amt(a, 'R2', q)) * .7; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return .08 * hits.length + (a.hp < .6 ? .12 : 0) + (f0(g, a) >= 4 ? .05 : 0); } },
      R2: { shape: 'self', rad: 650, hit: 'sure', cd: 8, free: 1, need0: .05, need: (a: MatchPlayer) => !!K.st(a).tog.R && K.g && T(K.g) - ((K.st(a).togAt || {}).R || 0) >= 2,
        fx: [{ dmg: 'R2' }, { slow: .6, dur: 1.5 }] },
    });

    // =====================================================================
    // 사일러스: 해방(스킬마다 다음 평타 사슬 회오리) / Q 사슬 교차점 폭발 / W 국왕 시해자(돌진 + 잃은 체력 비례 회복) / E 1단 돌진 → 2단 사슬(기절 · 끌려가 띄움) / R 강탈: 상대 궁극기를 빼앗아 쓴다 (Champs3.stealPick으로 고른 궁)
    const steal = (a: MatchPlayer) => a.stealR;
    const stolenFx = (a: MatchPlayer) => {
      const st = steal(a); if (!st) return null;
      const R = K.S[st.from] && K.S[st.from].R;
      if (R && !R.modes && !R.stages && Array.isArray(R.fx)) { const ok = R.fx.filter((e: any) => e && !e.call && !e.xf && !e.if && !e.delay && (e.dmg === 'R' || e.dmg === true || e.cc || e.slow != null || e.move)).map((e: any) => (e.dmg === true ? { ...e, dmg: 'R' } : e)); if (ok.length) return ok; }
      const cc = ({ up: 'knockup', back: 'knockback' } as Dict)[st.cc] || st.cc, out: any[] = [{ dmg: 'R' }];
      if (K.CCT[cc]) out.push({ cc, dur: cc === 'knockup' ? 1 : 1.25 }); else if (st.cc === 'slow') out.push({ slow: .4, dur: 2 });
      return out;
    };
    // 빼앗을 궁의 쓸모 (Champs3.stealPick과 같은 눈금: 묶기 · 범위 · 피해 · 공격기)
    const sylSc = (q: MatchPlayer) => { const r = Skills.of(q.c).find((x: any) => x.key === 'R'); if (!r) return -1; const d = (CStats.dmg[q.c] || {}).R;
      return (r.cc ? 2 : 0) + (['circle', 'cone'].includes(r.shape) || (r.fx || {}).z ? 1.5 : 0) + (d ? 1 : 0) + (['atk', 'init'].includes(r.kind) ? 1 : 0) - (['self', 'ally', 'esc'].includes(r.kind) ? 3 : 0); };
    const sylSteal = (a: MatchPlayer, q: MatchPlayer) => {
      if (typeof Champs3 !== 'undefined') Champs3.patch(q.c);
      const r = Skills.of(q.c).find((x: any) => x.key === 'R'), d = (CStats.dmg[q.c] || {}).R; if (!r) return;
      a.stealR = { ...r, key: 'R', from: q.c };
      const ov = { ...(a.dmgOv || {}) }; delete ov.R;
      if (d) ov.R = { ...d, t: d.t === 't' ? 't' : 'm', r: d.r.map(([v, k, ex]: any) => ['ad', 'bad'].includes(k) ? [Array.isArray(v) ? v.map((x: number) => x * .6) : v * .6, 'ap', ex] : [v, k, ex]) };
      a.dmgOv = ov;
    };
    K.def('Sylas', {
      P: {
        // 해방: 스킬마다 1중첩(4초, 최대 3). 다음 평타는 공속 125% 더 · 사슬 회오리 — 대상에게 기본 평타 대신 마법 130% AD + 30% AP (치명타 가능), 주변 40% AD + 20% AP
        cast(g: Game, a: MatchPlayer, sk: any) { K.addStk(g, a, 'unsh', 1, 3, 4); K.add(g, a, 'as', 1.25, 4, a, { id: 'sylP' }); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          if (!K.stk(a, 'unsh')) return; const n = K.addStk(g, a, 'unsh', -1, 3, 4); if (!n) K.clear(a, (x: any) => x.id === 'sylP');
          const A = ctx.A, cx = ctx.crit ? 1 + A.critX : 1; ctx.r.p = Math.max(0, ctx.r.p - A.ad * cx); ctx.r.m += (1.3 * A.ad + .3 * A.ap) * cx;
          g.pl.filter((q) => q !== v && q.side !== a.side && !q.dead && (!ctx.f || ctx.f.mem.has(q)) && D(q, a) < 2).forEach((q) => K.hurt(g, a, q, { m: .4 * A.ad + .2 * A.ap }, ctx.f, 'auto', { auto: true }));
        },
      },
      Q: { shape: 'circle', r: 775, rad: 250, hit: 'sure',
        fx: [{ dmg: 'Q', x: .4 }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -by(c.a, 'Q', [.15, .2, .25, .3, .35])!, 1.5, c.a, { id: 'sylQ' }); } },
          { dmg: 'Q', x: .6, delay: .6, if: (g: Game, c: any, q: MatchPlayer) => Sim.dist(q.pos, c.to) < 180 / 150 + .8 }] },
      W: { shape: 'target', r: 400, hit: 'sure', self: [{ dash: 'target', gap: .8 }],
        fx: [{ dmg: 'W' }, { call(g: Game, c: any) { const a = c.a; Sim3.heal(g, a, (by(a, 'W', [20, 40, 60, 80, 100])! + .2 * ap(a) + .05 * bHP(a)) * (1 + (1 - a.hp))); } }] },
      E: { win: 3.5, stages: [
        { shape: 'point', r: 400, hit: 'sure', kind: 'dash', fx: [], self: [{ dash: 'point', d: 400 / 150 }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
            const tg = foes.filter((q: MatchPlayer) => D(q, a) < 800 / 150 + 2.7).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0]; if (!tg) return null;
            if (a.hp < .3) return { v: .3, tg: a, to: fwd(a.pos, Sim.fountain(a.side), 3) };
            return { v: .2, tg, to: fwd(a.pos, tg.pos, Math.min(400 / 150, D(tg, a) - 1)) };
          } },
        { shape: 'line', r: 800, w: 120, spd: 2500, stop: 1, gap: .2,
          fx: [{ dmg: 'E' }, { cc: 'stun', dur: .5 }, { call(g: Game, c: any, q: MatchPlayer) { Sim3.move(g, c.a, fwd(q.pos, c.a.pos, .8)); } }, { cc: 'knockup', dur: .5, delay: .25 }] },
      ] },
      // R 강탈: 1단 — 사거리 950 안 적 챔피언에게 사슬을 걸어 그 궁극기를 빼앗는다 (90초 동안 보관) / 2단 — 빼앗은 궁을 쓴다
      //  모양 · 효과는 빼앗은 궁, 공격력 계수는 주문력으로 바꾼다 (공격력 1%당 주문력 0.6%). 재사용 대기는 1단부터
      R: { win: 90, stages: [
        { shape: 'target', r: 950, hit: 'sure', need0: .1, fx: [{ call(g: Game, c: any, q: MatchPlayer) { if (isCh(q)) sylSteal(c.a, q); } }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
            const q = foes.filter((x: MatchPlayer) => isCh(x) && x.c !== 'Sylas' && D(x, a) <= 950 / 150 + 1.3 && sylSc(x) >= 1).sort((x: MatchPlayer, y: MatchPlayer) => sylSc(y) - sylSc(x) || D(x, a) - D(y, a))[0];
            return q ? { v: .2 + .04 * sylSc(q), tg: q, to: [...q.pos], hits: [q] } : null;
          } },
        { shape: 'target', r: 950, hit: 'sure', gap: .5, need: (a: MatchPlayer) => !!steal(a), need0: .22,   // 쿨 80/55/30초 → 문턱 낮게
          hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const st = steal(a); if (!st || D(tg, a) > 950 / 150 + 1.3) return []; const h = Skills.hits(a, { ...st, kind: 'atk' }, st.fx, to, tg, foes, Sim3.seg); return h.length ? h : [tg]; },
          fx: [{ call(g: Game, c: any, q: MatchPlayer) {
            const a = c.a, st = steal(a); if (!st) return;
            if (st.fx && st.fx.spd && !hard(q, T(g)) && g.r() >= Sim3.hitP(g, a, st.fx, q, st)) return;   // 빼앗은 궁이 투사체면 빗나갈 수 있다
            K.run(g, { ...c, key: 'R' }, stolenFx(a), q);
          } }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { const d = K.amt(a, 'R', q); return d ? Sim3.frac(a, q, d) : 0; },
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { const st = steal(a); return .06 + (st && st.cc && st.cc !== 'slow' ? .12 * hits.length : 0); } },
      ] },
    });

    // =====================================================================
    // 신드라: 분노의 조각(스킬 레벨 · 챔피언 적중) → 60 W 고정 피해 · 80 E 둔화 · 100 R 15% 처형 · 120 주문력 15% / Q 어둠 구체(땅에 6초) / W 던지기 / E 밀치기, 구체에 맞으면 기절 / R 구체 3개 + 땅의 구체(최대 4)를 모두 날린다
    const spheres = (a: MatchPlayer, t: number) => K.st(a).units.filter((u: any) => u.name === 'sph' && u.until > t);
    const spl = (a: MatchPlayer) => Math.min(85, ['Q', 'W', 'E', 'R'].reduce((s: number, k) => s + Math.max(0, Sim3.rank(a, k) - 1) * 5, 0)) + K.stk(a, 'spl');
    const addSph = (g: Game, a: MatchPlayer, at: Pt, n: number = 1) => { for (let i = 0; i < n; i++) { K.summon(g, a, { name: 'sph', dur: 6, follow: false, max: 7 }, { key: 'Q', to: at }); K.st(a).units.slice(-1)[0].pos = Sim.clampP([at[0] + (i - (n - 1) / 2) * .5, at[1]]); } };
    const sphHit = (a: MatchPlayer, q: MatchPlayer) => { const t = K.t(K.g); return spheres(a, t).some((u: any) => Sim.dist(u.pos, a.pos) < 650 / 150 + .8 && Sim3.seg(u.pos, fwd(a.pos, u.pos, 1200 / 150), q.pos) < .9 && Sim.dist(q.pos, a.pos) > Sim.dist(u.pos, a.pos) - .3); };
    // Q 충전 (40조각부터): 최대 2개, 재사용 대기마다 1개씩 찬다. 충전이 남아 있으면 바로 다시 쓸 수 있다
    const synQ = (g: Game, a: MatchPlayer, n: number, farm?: boolean) => {
      const k = K.st(a), t = T(g), sk = Sim3.kit(a).find((s: any) => s.key === 'Q'), cd = sk ? K.cdOf(a, sk) : 7;
      if (k.qc == null) { k.qc = 2; k.qN = 0; }
      while (k.qc < 2 && k.qN && k.qN <= t + 1e-6) { k.qc++; k.qN = k.qc < 2 ? k.qN + cd : 0; }
      for (let i = 0; i < n && k.qc > 0; i++) { k.qc--; if (!k.qN) k.qN = t + cd; }
      a.cd2.Q = k.qc > 0 ? t + (farm ? 0 : .5) : k.qN;
    };
    K.def('Syndra', {
      dm: { W: { t: 'm', b: [70, 105, 140, 175, 210], r: [[[65, 65, 65, 65, 65], 'ap']] } },   // 데이터 W는 60조각 강화(고정 피해 포함)값 → 기본값으로
      P: {
        // 분노의 조각: 같은 적 챔피언에게 4초 안에 스킬 피해를 두 번(서로 다른 순간) 주면 1~3개 (8초에 한 번 — 라인 견제 스킬 포함) · 대형 미니언 처치 1개 · 스킬 레벨(spl)
        deal(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          if (!isCh(v) || v.side === a.side || !/^(skill|lane):/.test(ctx.tag) || !(ctx.fr > 0)) return;
          const k = K.st(a), t = T(g), m = k.splD ||= new Map(), t0 = m.get(v);
          if (t0 == null || t0 === t || t - t0 > 4) { if (t0 !== t) m.set(v, t); return; }
          m.delete(v); if (t >= (k.splT || 0)) { k.splT = t + 8; K.addStk(g, a, 'spl', a.lvl >= 11 ? 3 : a.lvl >= 6 ? 2 : 1, 35); }
        },
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), cs = a.cs || 0; if (k.cs0 == null) k.cs0 = cs;
          k.csL = (k.csL || 0) + Math.max(0, cs - k.cs0) / 20; k.cs0 = cs;   // 대형(공성 · 슈퍼) 미니언은 CS의 약 1/20
          if (k.csL >= 1) { K.addStk(g, a, 'spl', Math.floor(k.csL), 35); k.csL -= Math.floor(k.csL); }
          if (spl(a) >= 120) K.add(g, a, 'ap', .15, 2, a, { id: 'synT' });
          const f = farmUsed(a, 'Q'); if (f && spl(a) >= 40) synQ(g, a, f, true);   // 웨이브 정리에 쓴 Q도 충전을 쓴다
        },
        cast(g: Game, a: MatchPlayer, sk: any) { if (sk.key === 'Q' && spl(a) >= 40) synQ(g, a, 1); },
      },
      Q: { shape: 'circle', r: 800, rad: 210, hit: 'sure', land: .6,
        cd(a: MatchPlayer, r: number) { const ah = a.lvl >= 6 ? by(a, 'R', [10, 20, 30]) : 0; return 7 * 100 / (100 + ah!); },   // 40조각부터 충전 2개 (synQ)
        fx: [{ dmg: 'Q' }], after: [{ call(g: Game, c: any) { addSph(g, c.a, [...c.to] as Pt); } }] },
      W: { shape: 'circle', r: 925, rad: 225, hit: 'sure',
        fx: [{ dmg: 'W' }, { call(g: Game, c: any, q: MatchPlayer) { if (spl(c.a) >= 60) K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'W', q), .12 + .02 * ap(c.a) / 100), c.f, 'skill:W', {}) ; } }, { slow: .25, dur: 1.5 }],
        after: [{ call(g: Game, c: any) { addSph(g, c.a, [...c.to] as Pt); } }] },
      E: { shape: 'cone', r: 700, ang: 56, hit: 'sure',
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const h = Skills.hits(a, { kind: 'atk' }, { s: 'cone', r: 700, ang: 56 }, to, tg, foes, Sim3.seg); return foes.filter((q: MatchPlayer) => h.includes(q) || sphHit(a, q)); },
        fx: [{ dmg: 'E' }, { cc: 'stun', dur: 1.25, if: (g: Game, c: any, q: MatchPlayer) => sphHit(c.a, q) }, { move: 'away', d: 400 / 150 },
          { call(g: Game, c: any, q: MatchPlayer) { if (spl(c.a) >= 80) K.add(g, q, 'ms', -.7, 1.25, c.a, { id: 'synE' }); } }] },
      R: { shape: 'target', r: 675, hit: 'sure',
        fx: [{ dmg: 'R', xf: (g: Game, c: any) => (3 + Math.min(4, spheres(c.a, T(g)).length)) / 5 }, { execute: (g: Game, c: any) => (spl(c.a) >= 100 ? .15 : 0) }],
        after: [{ call(g: Game, c: any) { addSph(g, c.a, c.tg ? [...c.tg.pos] as Pt : [...c.to] as Pt, 3); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * ((3 + Math.min(4, spheres(a, T(g)).length)) / 5 - 1); } },
    });
  })();
};
