// 타입 검사 켬 (5단계 정리: 경기 상태 Game · 선수 MatchPlayer는 engine/types.ts, 나머지 인자는 아직 any) — 5단계 1차 옮김: 옛 js/kits3/bcde.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Sim3 · Kit3 · Items3 · Champs3)를 채운다
//   훅 · Kit3.add 등록 순서가 결과를 정하므로, 설치 순서는 옛 index.html 순서 그대로 (engine/combat/index.ts)
// Kit3 명세: B · C · D · E
import { DMath } from '../../core/dmath';
import { def } from './def';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict, Pt } from '../types';

export const ENV = ["Sim", "Sim3", "Rift", "Skills", "CStats", "Kit3"] as const;

export const install: any = (env: Dict) => {
  const { Sim, Sim3, Rift, Skills, CStats, Kit3 } = env;
  (() => {
    if (typeof Kit3 === 'undefined') return;
    const K = Kit3, D = (a: MatchPlayer, b: MatchPlayer) => Sim.dist(a.pos, b.pos), L = (a: MatchPlayer, x: number, y: number) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));

    // 다리우스: 출혈 5중첩 → 녹서스의 힘(공격력) · Q 칼날만 출혈 + 회복 · W 다음 평타 · E 끌기 + 방관 · R 출혈 비례 고정 피해, 처치하면 초기화
    const might = (a: any, t: any) => K.st(a).st.some((x: any) => x.id === 'noxian' && x.until > t);
    const bleed = (g: Game, a: any, v: any, n: any = 1) => {
      if (v.dead) return;
      const t = K.t(g), A = CStats.now(a), on = might(a, t);
      const s = K.addMark(g, a, v, 'bleed', on ? 5 : n, 5, 5);
      Sim3.dot(g, a, v, { p: s * (L(a, 13, 30) + .3 * A.bonusAD) / 5 }, 5, 'darP', 'skill:P');
      if (s >= 5 && !on) K.add(g, a, 'adF', L(a, 30, 230), 5, a, { id: 'noxian' });
    };
    K.def('Darius', {
      P: { hit(g: Game, a: any, v: any) { bleed(g, a, v); }, fight(g: Game, a: any) { K.add(g, a, 'armPen', [.15, .2, .25, .3, .35][Sim3.rank(a, 'E') - 1], 30, a, { id: 'darE' }); } },
      // Q 학살: 바깥 칼날(거리 1.4 이상)은 출혈 + 맞힌 챔피언마다 잃은 체력 회복, 안쪽 자루는 35%
      Q: { shape: 'self', rad: 425, hit: 'sure', ct: .75,
        fx: [{ dmg: 'Q', if: (g: Game, c: any, q: any) => D(q, c.a) >= 1.4 }, { dmg: 'Q', x: .35, ifEst: false, if: (g: Game, c: any, q: any) => D(q, c.a) < 1.4 },
          { call(g: Game, c: any, q: any) { if (D(q, c.a) >= 1.4) { bleed(g, c.a, q); c.blade = (c.blade || 0) + 1; } } }],
        after: [{ call(g: Game, c: any) { const n = Math.min(3, c.blade || 0); if (n) Sim3.heal(g, c.a, (1 - c.a.hp) * CStats.now(c.a).maxHP * .13 * n); } }] },
      W: { shape: 'self', rad: 250, kind: 'self', use: ['buff'], v: .3,
        self: [{ next: { n: 1, add: 'W', fx: [{ slow: .9, dur: 1 }, { call: (g: Game, c: any, q: any) => bleed(g, c.a, q) }] } }, { call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] },
      E: { shape: 'cone', r: 535, ang: 50, hit: 'sure', ct: .25, fx: [{ cc: 'pull', dur: .3, d: 2.5 }, { slow: .4, dur: 1 }], bonus(g: Game, a: any, tg: any) { return D(tg, a) > 2.2 ? .12 : -.2; } },
      // R 녹서스의 단두대: 출혈 1중첩마다 20% (최대 100%). 처치하면 바로 다시 쓸 수 있다
      R: { shape: 'target', r: 460, hit: 'sure', self: [{ dash: 'target', gap: .8 }],
        fx: [{ dmg: 'R', xf: (g: Game, c: any, q: any) => 1 + .2 * K.mark(q, 'bleed', c.a) }, { reset: 'R', always: 1, if: (g: Game, c: any, q: any) => q.dead }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .2 * K.mark(q, 'bleed', a); } },
    });

    // ---------- 묶음 공용 도우미 ----------
    const RK = (a: MatchPlayer, k: string, arr: number[]) => arr[Math.min(arr.length, Sim3.rank(a, k)) - 1];
    const MH = (q: MatchPlayer) => CStats.now(q).maxHP;
    const NOW = (g?: Game) => K.t(g || K.g);
    const foesOf = (g: Game, a: MatchPlayer) => g.pl.filter((q) => q.side !== a.side && !q.dead && !q.recall);
    const near = (g: Game, a: MatchPlayer, at: number[], R: number) => foesOf(g, a).filter((q) => Sim.dist(q.pos, at) < R);
    const stkT = (a: MatchPlayer, name: string) => { const s = K.st(a).stk[name], t = NOW(); return s && (!s.until || s.until > t) ? s.n : 0; };
    const mk = (q: MatchPlayer, name: string, a: MatchPlayer) => q.k3 && q.k3.mk[name + ':' + a.c + a.side];
    const reset = (a: MatchPlayer) => { a.atkT = Math.max(a.atkT || 0, 1); };
    const inFight = (g: Game, a: any) => g.fights.some((f) => f.mem.has(a));
    // a → q 방향으로 q 뒤에 벽이 있나 (d 맵 단위 안)
    const wallBehind = (g: Game, a: MatchPlayer, q: MatchPlayer, d: number = 2) => { const dx = q.pos[0] - a.pos[0], dy = q.pos[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1; for (let s = .5; s <= d; s += .5) if (K.blocked(g, [q.pos[0] + dx / Lh * s, q.pos[1] + dy / Lh * s])) return true; return false; };

    // 바드: 패시브 정령(평타 추가 마법 피해 · 둔화, 종 수에 따라) · Q 두 번째 대상이나 벽에 닿으면 둘 다 기절 · W 회복 성소(2개 충전, 10초에 걸쳐 차오름 · 적이 밟으면 부서짐) · E 지형 통로(벽 너머로) · R 운명의 소용돌이(적 · 아군 모두 정지)
    //  설계: 종(차임) 수 = 경기 분 × 0.9 (프로 바드 분당 약 1개) — 종이 생기는 자리 · 줍는 동선은 운영(이동) 엔진 몫
    //  엔진 한계: E 통로를 아군이 따라 타는 것은 이동 엔진 몫이라 바드 본인만 넘어간다
    const chimes = (g: Game) => Math.max(0, Math.min(45, ((g ? g.t : 0) / 60 - 1) * .9));
    // W 성소: 놓은 자리에 남아 10초에 걸쳐 회복량이 최소 → 최대로 차오른다. 바드가 아닌 아군이 먼저 밟으면 먹고, 적 챔피언이 밟으면 부서진다 (최대 10개)
    const SHR = { rad: 100, dur: 70, every: .25, at: 'to', shr: 1,
      fx: [{ call(g: Game, c: any) { if (!g.pl.some((x) => x.side === c.a.side && x !== c.a && !x.dead && Sim.dist(x.pos, c.to) < SHR.rad / 150 + .6)) c.zone.until = 0; } }],   // 아군이 같이 서 있으면 아군이 먼저 먹는다
      ally: [{ call(g: Game, c: any, q: MatchPlayer) {
        const z = c.zone, t = NOW(g), a = c.a; if (q === a || !(z.until > t)) return;
        const age = Math.min(1, (t - (z.until - SHR.dur)) / 10);
        const lo = K.healAmt(a, { b: [25, 50, 75, 100, 125], r: [[[30, 30, 30, 30, 30], 'ap']] }, q, 'W'), hi = K.healAmt(a, { b: [50, 87.5, 125, 162.5, 200], r: [[[60, 60, 60, 60, 60], 'ap']] }, q, 'W');
        z.until = 0; Sim3.heal(g, q, lo + (hi - lo) * age); K.add(g, q, 'ms', .3, 1.5, a, { id: 'bardWms' });
      } }] };
    // E 통로: 바드 바로 앞(1.5칸 안)에서 시작하는 벽을 900 유닛 안에서 뚫고 나가는 자리 중 적에게서 가장 먼 곳
    const portal = (g: Game, a: MatchPlayer, foes: MatchPlayer[]) => {
      let best = null;
      for (let i = 0; i < 16; i++) {
        const dx = DMath.cos(i * Math.PI / 8), dy = DMath.sin(i * Math.PI / 8); let wall = 0;
        for (let s = .25; s <= 900 / 150 + 1e-6; s += .25) {
          const p = [a.pos[0] + dx * s, a.pos[1] + dy * s];
          if (K.isWall(g, p)) { if (!wall && s > 1.5) break; wall = 1; continue; }
          if (wall) { const v = foes.length ? Math.min(...foes.map((q: MatchPlayer) => Sim.dist(q.pos, p))) : 99; if (!best || v > best.v) best = { v, to: p }; break; }
        }
      }
      return best;
    };
    K.def('Bard', {
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).meep = 1; K.st(a).meepAt = 0; },
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), t = NOW(g), ch = chimes(g), mx = Math.min(9, 1 + Math.floor(ch / 5)), re = Math.max(4, 8 - ch / 10);
          if (k.meep < mx && t - k.meepAt >= re) { k.meep++; k.meepAt = t; }
        },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a); if (!(k.meep >= 1)) return;
          k.meep--; k.meepAt = NOW(g);
          const ch = chimes(g), m = 35 + 10 * Math.floor(ch / 5) + .4 * ctx.A.ap;
          ctx.r.m += m;
          if (ch >= 5) K.add(g, v, 'ms', -Math.min(.75, .25 + .5 * (ch - 5) / 30), 1, a, { id: 'bardP' });
          if (ch >= 15) near(g, a, v.pos, 1.8).forEach((q) => { if (q !== v) K.hurt(g, a, q, { m }, ctx.f, 'skill:P'); });
        },
      },
      // Q 우주의 결속: 첫 대상 피해 + 둔화 60%, 뒤 300 유닛 안에 두 번째 대상이나 벽이 있으면 둘 다 기절
      Q: { shape: 'line', r: 850, w: 120, spd: 1500,
        hits(a: MatchPlayer, to: Pt, tg: MatchPlayer, foes: MatchPlayer[]) {
          const dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, end = [a.pos[0] + dx / Lh * 850 / 150, a.pos[1] + dy / Lh * 850 / 150];
          const on = foes.filter((q: MatchPlayer) => Sim3.seg(a.pos, end, q.pos) < 120 / 300 + .8).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a)); if (!on.length) return [];
          const f0 = on[0], e2 = [f0!.pos[0] + dx / Lh * 2.4, f0!.pos[1] + dy / Lh * 2.4];
          const b = foes.find((q: MatchPlayer) => q !== f0 && Sim3.seg(f0!.pos, e2, q.pos) < 1); return b ? [f0, b] : [f0];
        },
        fx: [{ dmg: 'Q' }, { call(g: Game, c: any, q: MatchPlayer) {
          const dur = RK(c.a, 'Q', [1, 1.2, 1.4, 1.6, 1.8]), two = c.hits.length >= 2 || wallBehind(g, c.a, q, 2);
          if (two) K.add(g, q, 'stun', 1, dur, c.a, { id: 'bardQ' }); else K.add(g, q, 'ms', -.6, dur, c.a, { id: 'bardQs' });
        } }],
        mark(g: Game, a: MatchPlayer, hits: MatchPlayer[]) { return hits.length >= 2 ? .3 : 0; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return wallBehind(g, a, tg, 2) ? .2 : 0; } },
      // W 수호자의 성소: 아군 회복 + 이동 속도 (2개 충전)
      W: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally', ammo: { n: 2, re: 12 }, gapA: .5, fx: [],
        self: [{ call(g: Game, c: any) { const t = NOW(g), mine = (g.k3z || []).filter((z: any) => z.a === c.a && z.Z === SHR && z.until > t).sort((x: any, y: any) => x.until - y.until); while (mine.length >= 10) mine.shift().until = 0; } }, { zone: SHR }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) { const al = us.filter((q: MatchPlayer) => !q.dead && D(q, a) < 800 / 150 + 1 && q.hp < .7).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0]; return al ? { v: .15 + (1 - al.hp) * .35, tg: al, to: [...al.pos], ally: [al] } : null; } },
      // E 신비한 여정: 가까운 벽에 통로를 열어 벽 너머로 → 위험할 때 빠지는 길 (벽이 없으면 못 쓴다)
      E: { shape: 'self', kind: 'self', hit: 'sure', fx: [], noFarm: 1,
        need: (a: MatchPlayer, g: Game) => !!K.wallNear(g || K.g, a.pos, 1.5),
        self: [{ call(g: Game, c: any) { const p = portal(g, c.a, (c.foes || []).filter((q: MatchPlayer) => !q.dead)); if (p) Sim3.move(g, c.a, p.to); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          if (!(a.hp < .3 || a.fled === f.id)) return null;
          const th = foes.filter((q: MatchPlayer) => D(q, a) < q.rng + 3).length; if (!th) return null;
          const p = portal(g, a, foes), now = Math.min(...foes.map((q: MatchPlayer) => D(q, a)));
          return p && p.v > now + 1 ? { v: .25 + th * .08, tg: a, to: p.to } : null;
        } },
      // R 운명의 소용돌이: 범위 안 모두(적 · 아군 · 본인) 2.5초 정지. 적은 기절 + 무적 → 아군이 모여 들어올 시간 / 물린 아군 살리기
      R: { shape: 'circle', r: 3400, rad: 350, spd: 1200,
        fx: [{ cc: 'stun', dur: 2.5 }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'stasis', 1, 2.5, c.a, { id: 'bardR' }); K.add(g, q, 'untarget', 1, 2.5, c.a, { id: 'bardRu' }); } }],
        after: [{ call(g: Game, c: any) { g.pl.filter((q) => q.side === c.a.side && !q.dead && Sim.dist(q.pos, c.to) < 350 / 150 + .8).forEach((q) => { K.add(g, q, 'stasis', 1, 2.5, c.a, { id: 'bardR' }); K.add(g, q, 'untarget', 1, 2.5, c.a, { id: 'bardRu' }); }); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) {
          const R = 350 / 150 + .8, reach = 3400 / 150; let best: any = null;
          const at = (c: number[]) => ({ E: foes.filter((q: MatchPlayer) => Sim.dist(q.pos, c) < R), A: us.filter((q: MatchPlayer) => !q.dead && Sim.dist(q.pos, c) < R) });
          // 살리기: 물린 우리 딜러 자리
          us.filter((q: MatchPlayer) => !q.dead && Sim.isCarry(q) && q !== a && q.hp < .3 && D(q, a) < reach && Sim3.incoming(g, q, foes) > 0).forEach((q: MatchPlayer) => { const h = at(q.pos); const v = .35 + h.E.length * .1; if (!best || v > best.v) best = { v, tg: h.E[0] || q, to: [...q.pos], hits: h.E }; });
          // 묶기: 적 둘 이상, 아군은 안 걸리고, 아군 둘 이상이 따라 들어갈 거리
          foes.filter((q: MatchPlayer) => D(q, a) < reach).forEach((q: MatchPlayer) => { const h = at(q.pos); if (h.E.length < 2 || h.A.length) return; const fol = us.filter((x: MatchPlayer) => x !== a && !x.dead && Sim.dist(x.pos, q.pos) < 9).length; if (fol < 2) return; const v = .14 * h.E.length + (h.E.some(Sim.isCarry) ? .08 : 0); if (!best || v > best.v) best = { v, tg: q, to: [...q.pos], hits: h.E }; });
          return best;
        } },
    });

    // 벨베스: 패시브 스킬마다 공속(라벤더 2중첩) · 처치 관여마다 영구 공속 · 평타 피해 75% / Q 방향별 돌진(충전 4) · W 꼬리(띄움 · Q 하나 돌려받음) · E 제자리 연속 베기(체력 낮은 대상, 잃은 체력 비례) · R 산호를 먹고 진정한 모습 + 2타마다 고정 피해 중첩
    //  Q는 맵 기준 4방향(동 · 서 · 남 · 북)마다 재사용 대기가 따로 돈다 (추가 공속 · 스킬 가속으로 줄어듦). W에 맞은 챔피언 쪽 방향은 바로 돌아온다
    const BVD = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    const bvCd = (a: any) => { const A = CStats.now(a), b = CStats.of(a.c), bas = A && b ? Math.max(0, (A.as - b.as) / (b.asR || b.as)) : 0; return RK(a, 'Q', [16, 14, 12, 10, 8])! * 100 / (100 + Math.max(0, A ? A.ah : 0)) / (1 + Math.min(1.5, bas)); };
    const bvDir = (p: any, to: any) => { const dx = to[0] - p[0], dy = to[1] - p[1], L0 = DMath.hypot(dx, dy) || 1; let bi = 0, bv = -9; BVD.forEach((d, i) => { const v = (d[0]! * dx + d[1]! * dy) / L0; if (v > bv) { bv = v; bi = i; } }); return bi; };
    // 쓸 수 있는 방향 중 to 쪽에 가장 가까운 방향 (없으면 -1)
    const bvPick = (g: Game, a: any, to: any) => { const cd = K.st(a).bvQ || [], t = NOW(g), dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], L0 = DMath.hypot(dx, dy) || 1; let bi = -1, bv = -9; BVD.forEach((d, i) => { if ((cd[i] || 0) > t) return; const v = (d[0]! * dx + d[1]! * dy) / L0; if (v > bv) { bv = v; bi = i; } }); return bi; };
    const bvEnd = (g: Game, a: any, i: any) => { for (const k of [1, .75, .5, .25]) { const e = Sim.clampP([a.pos[0] + BVD[i]![0]! * 400 / 150 * k, a.pos[1] + BVD[i]![1]! * 400 / 150 * k]); if (!K.isWall(g, e)) return e; } return [...a.pos]; };
    const BVE = { call(g: Game, c: any, q: any) { const d = K.scale(K.amt(c.a, 'E1', q, 'E'), 1 + 3 * (1 - q.hp)); const fr = Sim3.frac(c.a, q, d); K.hurt(g, c.a, q, d, c.f, 'skill:E'); Sim3.heal(g, c.a, fr * MH(q) * .2); } };
    K.def('Belveth', {
      dm: { E1: { t: 'p', b: [6, 7, 8, 9, 10], r: [[[8, 8, 8, 8, 8], 'ad']] } },
      P: {
        cast(g: Game, a: any) { K.addStk(g, a, 'dil', 2, 6, 5); },
        hit(g: Game, a: any, v: any, ctx: any) {
          const k = K.st(a);
          if (a.lvl >= 6) {   // R 패시브: 같은 대상 2타마다 고정 피해, 터질 때마다 그 값만큼 커진다 (대상을 바꾸면 처음부터)
            if (k.rTg !== v) { k.rTg = v; k.rN = 0; k.rS = 0; }
            if (++k.rN % 2 === 0) { ctx.r.t += (RK(a, 'R', [6, 8, 10])! + .12 * ctx.A.bonusAD) * (1 + k.rS); k.rS++; }
          }
          ctx.r.p *= .75; ctx.r.m *= .75; ctx.r.t *= .75;
          if (stkT(a, 'dil') > 0) K.addStk(g, a, 'dil', -1, 6, 5);
        },
        as(a: any, A: any, v: any) { const t = NOW(); let k = 1 + (stkT(a, 'dil') > 0 ? L(a, .2, .4) : 0) + K.stk(a, 'lav') * L(a, .0028, .011); if (K.is(a, 'bvTrue', t)) k += RK(a, 'R', [.1, .15, .2])!; return Math.min(5, v * k); },
        kill(g: Game, a: any, v: any) { K.addStk(g, a, 'lav', 2); if (a.lvl >= 6) K.st(a).coral = { pos: [...v.pos], until: NOW(g) + 15 }; },
      },
      // Q 공허 쇄도: 고른 방향으로 400 유닛 돌진하며 지나는 적에게 피해
      Q: { shape: 'line', r: 450, w: 200, hit: 'sure', kind: 'dash', cd: .75, cdFix: 1, noFarm: 1,
        need: (a: any, g: Game) => { const cd = K.st(a).bvQ || [], t = NOW(g); return BVD.some((d, i) => !((cd[i] || 0) > t)); },
        hits(a: any, to: any, tg: any, foes: any) { const g = K.g, i = bvPick(g, a, to); if (i < 0) return []; const e = bvEnd(g, a, i); return foes.filter((q: any) => Sim3.seg(a.pos, e, q.pos) < 200 / 300 + .6).sort((x: any, y: any) => D(x, a) - D(y, a)); },
        self: [{ call(g: Game, c: any) {
          const a = c.a, i = bvPick(g, a, c.to); if (i < 0) return;
          (K.st(a).bvQ ||= [0, 0, 0, 0])[i] = NOW(g) + bvCd(a);
          if (K.canAct(a, NOW(g), 'dash')) Sim3.move(g, a, bvEnd(g, a, i));
        } }],
        fx: [{ dmg: 'Q' }], after: [{ call(g: Game, c: any) { reset(c.a); } }] },
      W: { shape: 'line', r: 715, w: 200, ct: .5,
        fx: [{ dmg: 'W' }, { cc: 'knockup', dur: .75 }, { call(g: Game, c: any, q: any) { K.add(g, q, 'ms', -.5, .75 + RK(c.a, 'W', [1.25, 1.5, 1.75, 2, 2.25])!, c.a, { id: 'bvW' }); } }],
        after: [{ call(g: Game, c: any) { const cd = (K.st(c.a).bvQ ||= [0, 0, 0, 0]); c.hits.forEach((q: any) => { cd[bvDir(c.a.pos, q.pos)] = 0; }); } }] },
      // E 왕실의 소용돌이: 1.5초 제자리(피해 감소 · 흡혈), 0.25초마다 가까운 적 중 체력 비율이 가장 낮은 대상을 벤다 (잃은 체력 0~100% → 피해 1~4배)
      //  첫 베기는 바로(fx), 나머지 5번은 채널(0.25초마다)
      E: { shape: 'self', rad: 500, hit: 'sure', kind: 'self', chan: 1.25, every: .25, follow: false,
        hits(a: any, to: any, tg: any, foes: any) { const L2 = foes.filter((q: any) => D(q, a) < 500 / 150 + .8).sort((x: any, y: any) => x.hp - y.hp); return L2.slice(0, 1); },
        self: [{ buff: 'dr', v: (g: Game, c: any) => RK(c.a, 'E', [.35, .4, .45, .5, .55]), dur: 1.5 }, { buff: 'ms', v: -.95, dur: 1.5, id: 'bvEroot' }],
        fx: [BVE], tick: [BVE],
        when(g: Game, f: any, a: any, foes: any) { const L2 = foes.filter((q: any) => D(q, a) < 500 / 150 + .5).sort((x: any, y: any) => x.hp - y.hp); return L2.length ? { v: .3 + (1 - L2[0].hp) * .2 + (a.hp < .5 ? .1 : 0), tg: L2[0], to: [...a.pos], hits: L2.slice(0, 1) } : null; } },
      // R 끝없는 연회: 처치 관여 자리에 생긴 공허 산호를 먹는다 → 폭발 고정 피해 + 진정한 모습 60초 (공속 · 추가 체력 · 사거리 +75)
      R: { shape: 'circle', r: 600, rad: 500, hit: 'sure', kind: 'self', cd: 1, cdFix: 1,
        need: (a: any, g: Game) => { const c = K.st(a).coral; return !!c && c.until > NOW(g) && Sim.dist(c.pos, a.pos) < 450 / 150 + 3; },
        self: [{ call(g: Game, c: any) { const co = K.st(c.a).coral; if (co) Sim3.move(g, c.a, co.pos); } },
          { buff: 'bvTrue', v: 1, dur: 60 }, { call(g: Game, c: any) {
            const a = c.a, k = K.st(a), t0 = NOW(g), hp = K.healAmt(a, { b: [100, 150, 200], r: [[[90, 90, 90], 'ap']] }, a, 'R');
            if (k.bvX) { K.addX(g, a, 'hp', -k.bvX.hp); a.rng -= k.bvX.rng; }
            k.bvX = { hp, rng: 75 / 150, t0 }; K.addX(g, a, 'hp', hp); a.rng += 75 / 150;
            K.later(g, t0 + 60, () => { if (k.bvX && k.bvX.t0 === t0) { K.addX(g, a, 'hp', -k.bvX.hp); a.rng -= k.bvX.rng; k.bvX = null; } });
          } }],
        fx: [{ dmg: 'R' }, { slow: .5, dur: 1 }],
        after: [{ call(g: Game, c: any) { K.st(c.a).coral = null; } }],
        when(g: Game, f: any, a: any, foes: any) { const co = K.st(a).coral; if (!co) return null; const h = foes.filter((q: any) => Sim.dist(q.pos, co.pos) < 500 / 150 + .8); return part({ v: .5 + h.length * .1, tg: h[0] || a, to: [...co.pos], hits: h }); } },
    });

    // 블리츠크랭크: 패시브 체력 30% 아래 마나 보호막 · Q 로켓 손(끌기 + 0.65초 기절) · W 폭주(공속 · 이속, 끝나면 둔화) · E 강철 주먹(다음 평타 띄움) · R 정전기장(평타 표식 1초 뒤 피해 / 사용: 보호막 파괴 · 침묵)
    K.def('Blitzcrank', {
      dm: { E: { t: 'p', b: 0, r: [[[100, 100, 100, 100, 100], 'ad'], [[25, 25, 25, 25, 25], 'ap']] }, R2: { t: 'm', b: [275, 400, 525], r: [[[100, 100, 100], 'ap']] } },
      P: {
        take(g: Game, src: any, v: any, ctx: any) { const k = K.st(v), t = NOW(g); if (v.hp - ctx.fr < .3 && t >= (k.pAt || 0) && v.mpMax) { k.pAt = t + 90; Sim3.addShield(g, v, .35 * (v.mpMax || 0) / MH(v), 10); } },
        // R 패시브: 궁이 돌고 있지 않으면 평타가 1초 뒤 마법 피해
        hit(g: Game, a: any, v: any, ctx: any) { const t = NOW(g); if (a.lvl < 6 || (a.cd2.R || 0) > t) return; K.later(g, t + 1, () => { if (!v.dead && !a.dead) K.hurt(g, a, v, K.amt(a, 'R', v), ctx.f, 'skill:R'); }); },
      },
      Q: { shape: 'line', r: 1079, w: 140, spd: 1800, stop: 1, ct: .25,
        fx: [{ dmg: 'Q' }, { cc: 'stun', dur: .65 }, { move: 'toward', d: 8 }],
        bonus(g: Game, a: any, tg: any) { return (Sim.isCarry(tg) ? .15 : 0) - (tg.kind === 'tank' ? .1 : 0); } },
      W: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .3,
        self: [{ buff: 'as', v: (g: Game, c: any) => RK(c.a, 'W', [.3, .4, .5, .6, .7]), dur: 5 }, { buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'W', [.6, .65, .7, .75, .8])! * .6, dur: 2.9 },
          { delay: 5, call(g: Game, c: any) { K.add(g, c.a, 'ms', -.3, 1.5, null, { id: 'blitzWend' }); } }] },
      E: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .35,
        self: [{ next: { n: 1, add: 'E', dur: 5, fx: [{ cc: 'knockup', dur: 1 }] } }, { call(g: Game, c: any) { reset(c.a); } }] },
      R: { shape: 'self', rad: 600, hit: 'sure',
        fx: [{ call(g: Game, c: any, q: any) { q.sh = null; } }, { dmg: 'R2' }, { cc: 'silence', dur: .5 }] },
    });

    // 브랜드: 패시브 불씨(스킬마다 1중첩 · 최대 3, 3중첩이면 2초 뒤 폭발) · Q 불씨 대상 기절 · W 불기둥(불씨 대상 1.25배) · E 번짐(불씨면 범위 2배) · R 튕기는 불덩이(5번, 불씨 대상 우선 · 둔화)
    const blazed = (q: any, a: any) => K.mark(q, 'ablaze', a) > 0;
    const blaze = (g: Game, a: any, q: any) => {
      if (q.dead) return;
      const t = NOW(g), k = K.st(q), imm = (k.brBoom || 0) > t;
      const n = K.addMark(g, a, q, 'ablaze', 1, imm ? 1 : 3, 4);
      Sim3.dot(g, a, q, { m: MH(q) * .005 * n }, 4, 'brandP', 'skill:P');   // 중첩마다 4초에 최대 체력 2%
      if (n >= 3 && !imm) {
        k.brBoom = t + 6; K.takeMark(q, 'ablaze', a);
        K.later(g, t + 2, () => { if (a.dead) return; const A = K.stat(a); [q, ...near(g, a, q.pos, 600 / 150 + .8).filter((x) => x !== q)].forEach((x: any) => { if (x.dead) return; K.hurt(g, a, x, { m: Math.min(MH(x) * (L(a, .08, .12) + .02 * A.ap / 100), 99999) }, null, 'skill:P'); if (x !== q) blaze(g, a, x); }); });
      }
    };
    const BL = { call(g: Game, c: any, q: any) { blaze(g, c.a, q); } };
    K.def('Brand', {
      Q: { shape: 'line', r: 1050, w: 120, spd: 1600, stop: 1,
        fx: [{ dmg: 'Q' }, { cc: 'stun', dur: 1.5, if: (g: Game, c: any, q: any) => blazed(q, c.a) }, BL],
        bonus(g: Game, a: any, tg: any) { return blazed(tg, a) ? .25 : -.05; } },
      W: { shape: 'circle', r: 900, rad: 260, land: .627,
        fx: [{ dmg: 'W', xf: (g: Game, c: any, q: any) => (blazed(q, c.a) ? 1.25 : 1) }, BL] },
      E: { shape: 'target', r: 675, hit: 'sure',
        fx: [{ dmg: 'E' }, { call(g: Game, c: any, q: any) { const R = (blazed(q, c.a) ? 600 : 300) / 150 + .8; near(g, c.a, q.pos, R).filter((x) => x !== q).forEach((x) => { K.hurt(g, c.a, x, K.amt(c.a, 'E', x), c.f, 'skill:E'); blaze(g, c.a, x); }); } }, BL] },
      // R 화염폭풍: 대상 → 근처 적(불씨 챔피언 우선) → 없으면 브랜드를 거쳐 되돌아온다. 5번 맞히고 한 번에 데이터 값(3번 합)의 1/3
      R: { shape: 'target', r: 750, hit: 'sure', fx: [],
        after: [{ call(g: Game, c: any) {
          const a = c.a, R = 600 / 150 + .8; let cur = c.tg;
          for (let i = 0; i < 5 && cur; i++) {
            if (cur !== a && !cur.dead) { const was = blazed(cur, a); K.hurt(g, a, cur, K.scale(K.amt(a, 'R', cur), 1 / 3), c.f, 'skill:R'); if (was && !cur.dead) K.add(g, cur, 'ms', -RK(a, 'R', [.3, .45, .6])!, .25, a, { id: 'brandR' }); blaze(g, a, cur); }
            const from = cur, pool = near(g, a, from.pos, R).filter((x) => x !== from).sort((x, y) => (+blazed(y, a) - +blazed(x, a)) || (Sim.dist(x.pos, from.pos) - Sim.dist(y.pos, from.pos)));
            cur = pool[0] || (from !== a && Sim.dist(a.pos, from.pos) < R ? a : null);
            if (cur === a) { const back = near(g, a, a.pos, R)[0]; if (!back) break; }
          }
        } }],
        dmgEst(g: Game, a: any, q: any) { const n = near(g, a, q.pos, 600 / 150 + .8).length; return Sim3.frac(a, q, K.amt(a, 'R', q)) / 3 * (n >= 3 ? 1.7 : n === 2 ? 2.5 : 3) + (n >= 2 ? .1 : 0); } },
    });

    // 브라움: 패시브 진탕 펀치(4중첩 기절 — 첫 중첩 뒤 아군 평타도 쌓는다) · Q 얼음 둔화 · W 아군에게 뛰어가 방어 · 마저 · E 방패(첫 공격 무효 · 피해 감소 · 투사체 막기) · R 빙하 균열(첫 대상 멀수록 오래 띄움 + 둔화 지대)
    // 투사체인가: 원거리 평타 · 직선 / 전역 / 날아가는 대상 지정 스킬
    const projOf = (a: MatchPlayer, tag: string) => {
      if (tag === 'auto') return a.rng >= 4;
      const m = /^skill:([QWER])/.exec(tag || ''); if (!m) return false;
      const s = (Sim3.kit(a) || []).find((x: any) => x.key[0] === m[1]), fx = s && s.fx;
      return !!fx && (fx.s === 'line' || fx.s === 'global' || (fx.s === 'target' && fx.spd > 0));
    };
    // 브라움 E가 켜져 있고 at이 방패 쪽(앞 180도)인가
    const braumFront = (br: MatchPlayer, at: Pt, t: number) => { const k = br.k3; if (!k || !(k.brEnd > t) || !k.brEd) return false; return (at[0] - br.pos[0]) * k.brEd[0] + (at[1] - br.pos[1]) * k.brEd[1] > 0; };
    const conc = (g: Game, br: MatchPlayer, v: MatchPlayer) => {
      if (v.dead || br.side === v.side) return;
      const t = NOW(g), k = K.st(v); if ((k.brImm || 0) > t) return;
      const n = K.addMark(g, br, v, 'conc', 1, 4, 4);
      if (n >= 4) { K.takeMark(v, 'conc', br); k.brImm = t + 8; K.hurt(g, br, v, { m: L(br, 26, 196) }, null, 'skill:P'); K.add(g, v, 'stun', 1, L(br, 1.25, 1.75), br, { id: 'braumP' }); }
    };
    if (typeof Sim3 !== 'undefined') {
      // 아군 평타도 중첩을 쌓는다 (브라움이 첫 중첩을 건 대상에게만)
      Sim3.hook('hit', (g: Game, a: MatchPlayer, v: MatchPlayer) => { if (!a || a.c === 'Braum' || !v || !v.k3) return; const br = g.pl.find((p) => p.c === 'Braum' && p.side === a.side && !p.dead); if (br && K.S.Braum && K.mark(v, 'conc', br) > 0) conc(g, br, v); });
      // E 방패: 방패를 든 쪽에서 날아와 브라움 몸에 걸리는 투사체(원거리 평타 · 직선 · 투사체 스킬)는 뒤 아군 대신 브라움이 맞는다
      Sim3.hook('take', (g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) => {
        if (!a || !v || v.c === 'Braum' || a.side === v.side || !projOf(a, ctx.tag) || !(ctx.fr > 0)) return;
        const t = NOW(g), br = g.pl.find((p) => p.c === 'Braum' && p.side === v.side && !p.dead && braumFront(p, a.pos, t));
        if (!br || Sim3.seg(a.pos, v.pos, br.pos) > .9 || Sim.dist(a.pos, br.pos) >= Sim.dist(a.pos, v.pos)) return;
        const abs = ctx.fr * MH(v); ctx.fr = 0;
        Sim3.deal(g, a, br, abs / MH(br), g.fights.find((f) => f.mem.has(br)), { tag: ctx.tag });
      });
    }
    K.def('Braum', {
      P: { hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if ((K.st(v).brImm || 0) > NOW(g)) ctx.r.m += .2 * L(a, 26, 196); conc(g, a, v); },
        // E: 방패 쪽에서 온 첫 공격은 무효, 그 뒤로는 방패 쪽 피해 감소
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(v), t = NOW(g); if (!src || src.side === v.side || !braumFront(v, src.pos, t)) return;
          if (k.brE1 && k.brE1 > t) { k.brE1 = 0; ctx.fr = 0; return; }
          ctx.fr *= 1 - RK(v, 'E', [.35, .4, .45, .5, .55])!;
        } },
      Q: { shape: 'line', r: 1000, w: 120, spd: 1700, stop: 1,
        fx: [{ dmg: 'Q' }, { slow: .5, dur: 2 }, { call(g: Game, c: any, q: MatchPlayer) { conc(g, c.a, q); } }] },
      W: { shape: 'ally', r: 650, hit: 'sure', kind: 'ally', to: 'ally',
        self: [{ dash: 'ally', d: 650 / 150 }, { buff: 'armF', v: (g: Game, c: any) => RK(c.a, 'W', [20, 25, 30, 35, 40]), dur: 3, to: 'ally', id: 'braumWa' }, { buff: 'mrF', v: (g: Game, c: any) => RK(c.a, 'W', [20, 25, 30, 35, 40]), dur: 3, to: 'ally', id: 'braumWm' },
          { buff: 'armF', v: (g: Game, c: any) => RK(c.a, 'W', [20, 25, 30, 35, 40])! * 1.5, dur: 3, id: 'braumWsa' }, { buff: 'mrF', v: (g: Game, c: any) => RK(c.a, 'W', [20, 25, 30, 35, 40])! * 1.5, dur: 3, id: 'braumWsm' }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) { const al = us.filter((q: MatchPlayer) => q !== a && !q.dead && D(q, a) < 650 / 150 + 1.5).map((q: MatchPlayer) => ({ q, n: foes.filter((x: MatchPlayer) => Sim.dist(x.pos, q.pos) < 3.5).length })).filter((x) => x.n).sort((x, y) => (Sim.isCarry(y.q) - Sim.isCarry(x.q)) || x.q.hp - y.q.hp)[0]; return al ? { v: .25 + al.n * .08 + (Sim.isCarry(al.q) ? .1 : 0), tg: al.q, to: [...al.q.pos], ally: [al.q] } : null; } },
      E: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        // 방패 방향: 시전 지점 쪽 (원거리 적들 가운데). 브라움은 방패를 든 채 돌지 않는다
        self: [{ buff: 'ms', v: .1, dur: 3.5 },
          { call(g: Game, c: any) { const a = c.a, k = K.st(a), t = NOW(g), n = (c.foes || []).filter((q: MatchPlayer) => !q.dead).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0], to = Sim.dist(c.to, a.pos) > .3 ? c.to : n ? n.pos : [a.pos[0] + 1, a.pos[1]], dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], L0 = DMath.hypot(dx, dy) || 1; k.brE1 = k.brEnd = t + 3.5; k.brEd = [dx / L0, dy / L0]; } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) { const r = foes.filter((q: MatchPlayer) => q.rng >= 4 && D(q, a) < 9); if (!r.length || !(Sim3.incoming(g, a, foes) > 0 || us.some((x: MatchPlayer) => x !== a && Sim.isCarry(x) && D(x, a) < 3.5))) return null; const to = [r.reduce((s2: number, q: MatchPlayer) => s2 + q.pos[0], 0) / r.length, r.reduce((s2: number, q: MatchPlayer) => s2 + q.pos[1], 0) / r.length]; return { v: .2 + r.length * .08, tg: a, to }; } },
      R: { shape: 'line', r: 1250, w: 230, spd: 1400,
        hits(a: MatchPlayer, to: Pt, tg: MatchPlayer, foes: MatchPlayer[]) { const dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, end = [a.pos[0] + dx / Lh * 1250 / 150, a.pos[1] + dy / Lh * 1250 / 150]; return foes.filter((q: MatchPlayer) => Sim3.seg(a.pos, end, q.pos) < 230 / 300 + .8 || D(q, a) < 2.8).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a)); },
        fx: [{ dmg: 'R' }, { cc: 'knockup', dur: .6, durF: (g: Game, c: any, q: MatchPlayer) => { if (c.hits[0] !== q) return 1; const mx = RK(c.a, 'R', [1, 1.5, 2]); return (.6 + (mx! - .6) * Math.min(1, D(q, c.a) / (1250 / 150))) / .6; } }],
        after: [{ zone: { rad: 350, dur: 4, every: 1, at: 'to', fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -RK(c.a, 'R', [.4, .5, .6])!, 1, c.a, { id: 'braumR' }); } }] } }] },
    });

    // 브라이어: 패시브 출혈(최대 7중첩) · Q 머리박치기(기절 · 방어 · 마저 감소) · W 광란(돌진 → 공속 · 이속 · 주변 베기) → 다시 쓰면 한 입(잃은 체력 비례 + 회복) · E 비명(1초 충전: 피해 감소 · 회복 → 밀어내고 벽이면 기절) · R 필사의 추격(첫 챔피언에게 날아가 공포 · 혈광증)
    //  광란 중에는 평타 대상을 고르지 못하고 가장 가까운 적(챔피언)만 친다 (엔진 평타 대상 고르기를 감싼다)
    //  설계: R 사거리 10000 → 2900 (전역 궁은 싸움 범위로 묶는다 — 전역 저격처럼 쓰지 않게)
    const bri = (g: Game, a: any, q: any) => {
      if (q.dead) return; const A = CStats.now(a); if (!A) return;
      const n = K.addMark(g, a, q, 'bri', 1, 7, 5), b = L(a, 10, 50) + .5 * A.bonusAD, s = L(a, 2.5, 12.5) + .125 * A.bonusAD;
      Sim3.dot(g, a, q, { p: (b + s * (n - 1)) / 5 }, 5, 'briarP', 'skill:P');
    };
    const BR = { call(g: Game, c: any, q: any) { bri(g, c.a, q); } };
    const frenzy = (a: any, t: any) => K.is(a, 'briF', t);
    K.def('Briar', {
      dm: {
        W2: { t: 'p', b: [5, 20, 35, 50, 65], r: [[[5, 5, 5, 5, 5], 'ad'], [[9, 9, 9, 9, 9], 'tmiss', { bad: 2.5 }]] },
        E1: { t: 'm', b: [80, 115, 150, 185, 220], r: [[[100, 100, 100, 100, 100], 'bad'], [[100, 100, 100, 100, 100], 'ap']] },
        E2: { t: 'm', b: [140, 215, 290, 365, 440], r: [[[240, 240, 240, 240, 240], 'bad'], [[240, 240, 240, 240, 240], 'ap']] },
      },
      P: {
        hit(g: Game, a: any, v: any, ctx: any) {
          bri(g, a, v);
          const t = NOW(g);
          if (frenzy(a, t)) near(g, a, v.pos, 1.6).forEach((q) => { if (q !== v) K.hurt(g, a, q, K.amt(a, 'W', q), ctx.f, 'skill:W'); });
          if (K.is(a, 'briR', t)) Sim3.heal(g, a, Sim3.frac(a, v, ctx.r) * MH(v) * RK(a, 'R', [.1, .15, .2])!);
        },
      },
      Q: { shape: 'target', r: 475, hit: 'sure', self: [{ dash: 'target', gap: .6 }],
        fx: [{ dmg: 'Q' }, { cc: 'stun', dur: .85 }, { debuff: 'arm', v: (g: Game, c: any) => -RK(c.a, 'Q', [.1, .125, .15, .175, .2])!, dur: 5, id: 'briQa' }, { debuff: 'mr', v: (g: Game, c: any) => -RK(c.a, 'Q', [.1, .125, .15, .175, .2])!, dur: 5, id: 'briQm' }, BR],
        after: [{ call(g: Game, c: any) { reset(c.a); } }] },
      W: { win: 5, stages: [
        { shape: 'target', r: 500, hit: 'sure', kind: 'dash', fx: [],
          self: [{ dash: 'target', d: 500 / 150, gap: .8 }],
          after: [{ if: (g: Game, c: any) => near(g, c.a, c.a.pos, 3).length > 0, call(g: Game, c: any) {
            const a = c.a; K.add(g, a, 'briF', 1, 5, a); K.add(g, a, 'as', RK(a, 'W', [.55, .65, .75, .85, .95]), 5, a, { id: 'briWas' }); K.add(g, a, 'ms', RK(a, 'W', [.24, .33, .42, .51, .6]), 5, a, { id: 'briWms' }); reset(a);
          } }],
          bonus(g: Game, a: any, tg: any) { return frenzy(a, NOW(g)) ? -1 : .3; } },
        // 한 입: 다음 평타 잃은 체력 비례 추가 피해 + 최대 체력 5% + 준 피해 24~40% 회복
        { shape: 'self', kind: 'self', hit: 'sure', fx: [],
          self: [{ next: { n: 1, add: 'W2', dur: 5, fx: [{ call(g: Game, c: any, q: any) { const a = c.a; Sim3.heal(g, a, (.05 * MH(a) + RK(a, 'W', [.24, .28, .32, .36, .4])! * Sim3.frac(a, q, K.amt(a, 'W2', q, 'W')) * MH(q)) * (1 + .4 * (1 - a.hp))); } }] } }, { call(g: Game, c: any) { reset(c.a); } }],
          when(g: Game, f: any, a: any, foes: any) { const n = foes.filter((q: any) => D(q, a) < 2.5); return n.length && frenzy(a, NOW(g)) ? { v: .3 + (1 - a.hp) * .3, tg: a, to: [...a.pos] } : null; } },
      ] },
      // E 소름 끼치는 비명: 1초 충전(피해 35% 감소 · 최대 체력 10~16% 회복) → 직선 피해 · 둔화 · 밀어냄, 벽에 박히면 추가 피해 · 띄움 · 기절
      E: { shape: 'line', r: 600, w: 380, ct: 1, hit: 'sure',
        self: [{ buff: 'dr', v: .35, dur: 1, id: 'briEdr' }, { heal: { b: 0, r: [[[10, 11.5, 13, 14.5, 16], 'hp']] } }],
        fx: [{ dmg: 'E1' }, { slow: .8, dur: .5 }, { move: 'away', d: 575 / 150, wall: [{ dmg: 'E2' }, { cc: 'knockup', dur: .5 }, { cc: 'stun', dur: 1.5 }] }, BR],
        bonus(g: Game, a: any, tg: any) { return (wallBehind(g, a, tg, 575 / 150) ? .35 : -.05) + (a.hp < .4 ? .12 : 0); } },
      R: { shape: 'line', r: 2900, w: 320, spd: 2000, stop: 1, kind: 'init', ct: 1,
        self: [{ buff: 'unstop', v: 1, dur: 1.5 }, { call(g: Game, c: any) { K.clear(c.a, (x: any) => K.CCT[x.type] && x.src && x.src.side !== c.a.side); } }],
        fx: [{ call(g: Game, c: any, q: any) {
          const a = c.a; Sim3.moveToward(g, a, q.pos, Math.max(0, D(q, a) - .8));
          near(g, a, q.pos, 300 / 150 + .8).filter((x) => x !== q).forEach((x) => { K.hurt(g, a, x, K.amt(a, 'R', x), c.f, 'skill:R'); K.add(g, x, 'fear', 1, 1.5, a, { id: 'briRf' }); K.add(g, x, 'ms', -.35, 1.5, a, { id: 'briRs' }); bri(g, a, x); });
          const Ab = CStats.now(a), res = .2 * (Ab ? Ab.ad : 0);
          K.add(g, a, 'briR', 1, 8, a); K.add(g, a, 'briF', 1, 8, a); K.add(g, a, 'as', RK(a, 'W', [.55, .65, .75, .85, .95]), 8, a, { id: 'briWas' });
          K.add(g, a, 'ms', RK(a, 'W', [.24, .33, .42, .51, .6])! + RK(a, 'R', [.1, .2, .3])!, 8, a, { id: 'briWms' }); K.add(g, a, 'armF', res, 8, a, { id: 'briRa' }); K.add(g, a, 'mrF', res, 8, a, { id: 'briRm' });
        } }, { dmg: 'R' }, BR],
        mark(g: Game, a: any, hits: any) { return hits.length ? .15 : 0; },
        bonus(g: Game, a: any, tg: any) { return (Sim.isCarry(tg) ? .1 : 0) + (tg.hp < .5 ? .1 : 0); } },
    });

    if (typeof Sim3 !== 'undefined' && !Sim3.briAT) {
      Sim3.briAT = 1; const at0 = Sim3.autoTarget;
      Sim3.autoTarget = function (g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
        if (a && a.c === 'Briar' && K.S.Briar && frenzy(a, NOW(g))) { const t = NOW(g), n = foes.filter((q) => !q.dead && !K.untargetable(q, t) && Rift.los(a.pos, q.pos)).sort((x, y) => D(x, a) - D(y, a))[0]; return n && D(n, a) <= a.rng + 1.2 ? n : null; }
        return at0.call(this, g, f, a, foes);
      };
    }

    // 케이틀린: 패시브 헤드샷(6번째 평타, 덫 · 그물 맞은 대상은 바로) · Q 관통(첫 대상 뒤 60%) · W 덫(충전, 밟으면 속박 1.5초) · E 그물(둔화 + 뒤로 점프) · R 1초 조준 뒤 저격(치명타 확률 비례)
    //  W 덫은 그 자리에 30초 남아(1초 뒤 활성) 처음 밟는 적 챔피언을 묶는다. 한 번에 깔려 있는 덫은 랭크별 3 · 3 · 4 · 4 · 5개 (넘으면 오래된 것부터 사라짐)
    const TRAP = { rad: 75, dur: 30, first: 1, every: .25, at: 'to', trap: 1,
      fx: [{ call(g: Game, c: any, q: MatchPlayer) { const z = c.zone; if (!(z.until > NOW(g))) return; z.until = 0; K.add(g, q, 'root', 1, 1.5, c.a, { id: 'caitW' }); K.addMark(g, c.a, q, 'hsT', 1, 1, 3); } }] };
    const hsDmg = (a: MatchPlayer, A: any) => A.ad * ((a.lvl >= 13 ? 1.2 : a.lvl >= 7 ? .9 : .6) + 1.4875 * A.crit);
    K.def('Caitlyn', {
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), A = ctx.A, tr = mk(v, 'hsT', a), nt = mk(v, 'hsN', a), t = NOW(g);
          if (tr && tr.until > t) { K.takeMark(v, 'hsT', a); ctx.r.p += hsDmg(a, A) + RK(a, 'W', [35, 80, 125, 170, 215])! + .3 * A.bonusAD; ctx.hs = 1; return; }
          if (nt && nt.until > t) { K.takeMark(v, 'hsN', a); ctx.r.p += hsDmg(a, A); ctx.hs = 1; return; }
          k.hsN = (k.hsN || 0) + 1;
          if (k.hsN >= 6) { k.hsN = 0; ctx.r.p += hsDmg(a, A); ctx.hs = 1; }
        },
      },
      Q: { shape: 'line', r: 1250, w: 120, spd: 2200, stop: 0, ct: .625,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return Skills.hits(a, { kind: 'atk' }, { s: 'line', r: 1250, w: 180 }, to, tg, foes, Sim3.seg).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a)); },
        fx: [{ dmg: 'Q', first: .6 }] },
      W: { shape: 'circle', r: 800, rad: 75, hit: 'sure', ammo: { n: 3, re: [30, 25.5, 21, 16.5, 12] }, gapA: .5,
        fx: [], self: [{ call(g: Game, c: any) { const t = NOW(g), mx = RK(c.a, 'W', [3, 3, 4, 4, 5]), mine = (g.k3z || []).filter((z: any) => z.a === c.a && z.Z === TRAP && z.until > t).sort((x: any, y: any) => x.until - y.until); while (mine.length >= mx!) mine.shift().until = 0; } }, { zone: TRAP }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const t = NOW(g), R = 800 / 150 + 1; const cc = foes.filter((q: MatchPlayer) => D(q, a) < R && ((q.cc || 0) > t + .75 || K.is(q, 'root', t))).sort((x: MatchPlayer, y: MatchPlayer) => (y.cc || 0) - (x.cc || 0))[0]; if (cc) return part({ v: .45, tg: cc, to: [...cc.pos], hits: [cc] }); const n = foes.filter((q: MatchPlayer) => D(q, a) < 4.5).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0]; return n ? { v: .06, tg: n, to: [...n.pos], hits: [n] } : null; } },
      E: { shape: 'line', r: 750, w: 140, spd: 1600, stop: 1, kind: 'atk', use: ['escape', 'kite'],
        self: [{ dash: 'away', d: 390 / 150 }],
        fx: [{ dmg: 'E' }, { slow: .5, dur: 1 }, { call(g: Game, c: any, q: MatchPlayer) { K.addMark(g, c.a, q, 'hsN', 1, 1, 1.8); } }] },
      // R 비장의 한 발: 1초 채널 → 대상에게 (끊기면 안 나감). 싸움 밖 저격(엔진 globalUlts)은 채널 없이 바로
      R: { shape: 'target', r: 3500, hit: 'sure', chan: 1, tick: [], use: ['finish'],
        fx: [{ if: (g: Game, c: any) => !c.f || c.far, ifEst: false, dmg: 'R', xf: (g: Game, c: any) => 1 + .5 * K.stat(c.a).crit }],
        end: [{ call(g: Game, c: any) { const q = c.tg; if (q && !q.dead && !(c.f && !c.f.mem.has(q))) K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'R', q), 1 + .5 * K.stat(c.a).crit), c.f, 'skill:R'); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * (1 + .5 * K.stat(a).crit); } },
    });

    // 카밀: 패시브 적응형 방어(주기적 보호막) · Q 정밀 프로토콜(다시 쓰면 1.5초 뒤 강화: 피해 2배 · 일부 고정 피해) · W 전술적 휩쓸기(바깥쪽 최대 체력 비례 + 회복 · 둔화) · E 갈고리(벽이 있어야, 챔피언에 박으면 기절 · 공속) · R 마법공학 최후통첩(대상 못 빠져나감, 평타 현재 체력 비례)
    //  W는 1.1초 휘두른 뒤 그때 부채꼴(시전 방향 고정, 카밀 자리 기준) 안 적에게 · 휘두르는 중 상태이상이면 끊김
    //  E는 800 유닛 안 벽에 갈고리를 걸고, 그 벽에서 400 유닛 뛰어들어 닿는 대상만 · R 구역은 0.25초마다 대상을 경계 안으로 (구역 안 돌진은 됨)
    const camCone = (a: MatchPlayer, dir: Pt, q: MatchPlayer) => { const dx = q.pos[0] - a.pos[0], dy = q.pos[1] - a.pos[1], L0 = DMath.hypot(dx, dy); if (L0 > 610 / 150 + .6) return false; if (L0 < 1) return true; return (dx * dir[0] + dy * dir[1]) / L0 >= DMath.cos(35 * Math.PI / 180 + .15); };
    // 갈고리 걸 벽 (16방향 첫 벽 앞자리). tg가 있으면 그 벽에서 뛰어들어 닿는 곳 중 가장 가까운 것
    const hookWall = (g: Game, a: MatchPlayer, tg: MatchPlayer | null) => {
      let best = null;
      for (let i = 0; i < 16; i++) {
        const dx = DMath.cos(i * Math.PI / 8), dy = DMath.sin(i * Math.PI / 8);
        for (let s2 = .5; s2 <= 800 / 150 + 1e-6; s2 += .25) {
          if (!K.isWall(g, [a.pos[0] + dx * s2, a.pos[1] + dy * s2])) continue;
          const w = [a.pos[0] + dx * (s2 - .25), a.pos[1] + dy * (s2 - .25)], d = tg ? Sim.dist(w, tg.pos) : 0;
          if (!tg || d <= 400 / 150 + .8) { if (!best || d < best.d) best = { w, d }; }
          break;
        }
      }
      return best;
    };
    K.def('Camille', {
      dm: {
        W2: { t: 'p', b: 0, r: [[[6, 6.5, 7, 7.5, 8], 'tmax', { bad: 2.5 }]] },
        E: { t: 'p', b: [60, 90, 120, 150, 180], r: [[[75, 75, 75, 75, 75], 'bad']] },
      },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), t = NOW(g);
          if (t >= (k.pAt || 0)) { k.pAt = t + (a.lvl >= 13 ? 10 : a.lvl >= 7 ? 14 : 18); Sim3.addShield(g, a, .2, 2); }
          if (ctx.emp === 'Q' && (k.q2 || 0) > t) { k.q2 = 0; const d = K.amt(a, 'Q', v); ctx.r.p += 2 * ((d && d.p) || 0); const tr = ctx.r.p * L(a, .4, 1); ctx.r.p -= tr; ctx.r.t += tr; }
          const z = k.camZ; if (z && z.tg === v && z.until > t) { const d = K.amt(a, 'R', v); if (d) ctx.r.m += d.m || 0; }
        },
      },
      Q: { win: 3.75, stages: [
        { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .3, fx: [],
          self: [{ next: { n: 1, add: 'Q', dur: 4 } }, { buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'Q', [.25, .3, .35, .4, .45]), dur: 1 }, { call(g: Game, c: any) { reset(c.a); } }] },
        { shape: 'self', kind: 'self', hit: 'sure', gap: 1.5, fx: [],
          self: [{ call(g: Game, c: any) { K.st(c.a).q2 = NOW(g) + 4; } }, { next: { n: 1, dur: 4 } }, { buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'Q', [.25, .3, .35, .4, .45]), dur: 1 }, { call(g: Game, c: any) { reset(c.a); } }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { return foes.some((q: MatchPlayer) => D(q, a) < a.rng + 1.5) ? { v: .35, tg: a, to: [...a.pos] } : null; } },
      ] },
      W: { shape: 'cone', r: 610, ang: 70, hit: 'sure', ct: 1.1, fx: [],
        self: [{ call(g: Game, c: any) { const a = c.a, dx = c.to[0] - a.pos[0], dy = c.to[1] - a.pos[1], L0 = DMath.hypot(dx, dy) || 1; c.camWd = [dx / L0, dy / L0]; c.camT0 = NOW(g); } }],
        after: [{ delay: 1.1, call(g: Game, c: any) {
          const a = c.a, t = NOW(g); if (!K.canAct(a, t, 'sk') || (a.cc || 0) > c.camT0 + 1e-6) return;   // 휘두르는 중 묶이면 끊긴다
          foesOf(g, a).filter((q) => !K.untargetable(q, t) && camCone(a, c.camWd, q)).forEach((q) => {
            K.hurt(g, a, q, K.amt(a, 'W', q), c.f, 'skill:W');
            if (q.dead || D(q, a) <= 610 / 300) return;
            const d = K.amt(a, 'W2', q, 'W'), fr = Sim3.frac(a, q, d); K.hurt(g, a, q, d, c.f, 'skill:W'); Sim3.heal(g, a, fr * MH(q)); K.add(g, q, 'ms', -.5, 2, a, { id: 'camW' });
          });
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'W', q)) + (D(q, a) > 610 / 300 ? Sim3.frac(a, q, K.amt(a, 'W2', q, 'W')) : 0); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return D(tg, a) > 610 / 300 ? .1 : -.05; } },
      // E 갈고리 → 벽 뛰어들기: 챔피언에 부딪히면 기절 · 공속
      E: { shape: 'target', r: 1100, hit: 'sure', kind: 'dash',
        need: (a: MatchPlayer, g: Game) => !!hookWall(g || K.g, a, null),
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return tg && hookWall(K.g, a, tg) ? [tg] : []; },
        self: [{ call(g: Game, c: any) {
          const a = c.a, h = c.tg && hookWall(g, a, c.tg); if (!h) return;
          Sim3.move(g, a, h.w); Sim3.moveToward(g, a, c.tg.pos, Math.min(400 / 150, D(c.tg, a) - .6)); c.camHit = D(c.tg, a) < 1.2;
        } }],
        fx: [{ if: (g: Game, c: any) => c.camHit, dmg: 'E' }, { if: (g: Game, c: any) => c.camHit, cc: 'stun', dur: .75 }, { if: (g: Game, c: any) => c.camHit, move: 'away', d: .6 }],
        after: [{ if: (g: Game, c: any) => c.camHit, buff: 'as', v: (g: Game, c: any) => RK(c.a, 'E', [.4, .45, .5, .55, .6]), dur: 5, id: 'camEas' }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return Sim.isCarry(tg) ? .1 : 0; } },
      R: { shape: 'target', r: 475, hit: 'sure', kind: 'init',
        self: [{ buff: 'untarget', v: 1, dur: .5 }, { dash: 'target', gap: .6 }],
        fx: [{ call(g: Game, c: any, q: MatchPlayer) {
          const a = c.a, dur = RK(a, 'R', [2.5, 3.25, 4]);
          const at = [...a.pos]; K.st(a).camZ = { tg: q, at, until: NOW(g) + dur };
          K.zone(g, a, { rad: 425, dur, every: .25, at: 'to', self: [{ call(g2: Game) { const z = K.st(a).camZ, R = 425 / 150; if (!z || z.tg !== q || q.dead || z.until <= NOW(g2)) return; const d = Sim.dist(q.pos, z.at); if (d > R) Sim3.move(g2, q, [z.at[0] + (q.pos[0] - z.at[0]) / d * R * .95, z.at[1] + (q.pos[1] - z.at[1]) / d * R * .95]); } }] }, { ...c, to: at });
          near(g, a, a.pos, 425 / 150 + .8).filter((x) => x !== q).forEach((x) => K.push(g, a, x, { dir: 'away', d: 2.5 }, c));
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * 4; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (Sim.isCarry(tg) ? .15 : 0) + (tg.hp < .6 ? .05 : 0); } },
    });

    // 카시오페아: 패시브 이동 속도(신발 대신) · Q 독 폭발(0.4초 뒤 · 3초 중독) · W 독기 구름(지면 고정 · 둔화) · E 쌍독니(중독 대상 추가 피해 + 회복) · R 석화의 응시(바라보는 적 기절, 아니면 둔화)
    //  R: 카시오페아를 바라보는 적(K.faces)만 기절 · E: 중독 대상이면 준 피해 전체의 12~16%(랭크) 회복
    const psn = (q: MatchPlayer, a: MatchPlayer) => K.mark(q, 'psn', a) > 0;
    K.def('Cassiopeia', {
      P: { tick(g: Game, a: MatchPlayer) { K.add(g, a, 'ms', L(a, 4, 72) / 335, 2, a, { id: 'cassP' }); } },
      Q: { shape: 'circle', r: 850, rad: 200, land: .4,
        fx: [{ dot: 'Q', dur: 3 }, { mark: 'psn', n: 1, max: 1, dur: 3 }],
        after: [{ if: (g: Game, c: any) => c.hits.length > 0, buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'Q', [.3, .35, .4, .45, .5])! * .5, dur: 3, id: 'cassQms' }] },
      W: { shape: 'circle', r: 700, rad: 300, fx: [],
        after: [{ zone: { rad: 350, dur: 5, every: 1, at: 'to', fx: [{ dmg: 'W', x: .2 }, { debuff: 'ground', dur: 1.1, id: 'cassWg' }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -RK(c.a, 'W', [.4, .5, .6, .7, .8])! * .6, 1.1, c.a, { id: 'cassWs' }); } }, { mark: 'psn', n: 1, max: 1, dur: 1.2 }] } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'W', q)) * .5; } },
      E: { shape: 'target', r: 700, hit: 'sure',
        fx: [{ call(g: Game, c: any, q: MatchPlayer) {
          const a = c.a, A = K.stat(a), on = psn(q, a), hp0 = q.hp, M = MH(q); K.hurt(g, a, q, { m: L(a, 52, 120) + .1 * A.ap }, c.f, 'skill:E');
          if (on && !q.dead) K.hurt(g, a, q, K.amt(a, 'E', q), c.f, 'skill:E');
          if (on) Sim3.heal(g, a, Math.max(0, hp0 - Math.max(0, q.hp)) * M * RK(a, 'E', [.12, .13, .14, .15, .16])!);
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { const A = K.stat(a); return Sim3.frac(a, q, { m: L(a, 52, 120) + .1 * A.ap }) + (psn(q, a) ? Sim3.frac(a, q, K.amt(a, 'E', q)) : 0); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return psn(tg, a) ? .08 : -.02; } },
      R: { shape: 'cone', r: 825, ang: 80,
        fx: [{ dmg: 'R' }, { call(g: Game, c: any, q: MatchPlayer) { if (K.faces(g, q, c.a.pos)) K.add(g, q, 'stun', 1, 2, c.a, { id: 'cassR' }); else K.add(g, q, 'ms', -.4, 2, c.a, { id: 'cassRs' }); } }],
        mark(g: Game, a: MatchPlayer, hits: MatchPlayer[]) { return hits.filter((q: MatchPlayer) => K.faces(K.g, q, a.pos)).length * .3; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (tg.kind === 'dive' || Sim.isCarry(tg)) ? .1 : 0; } },
    });

    // 초가스: 패시브 처치 시 회복 · Q 파열(0.627초 뒤 띄움 · 둔화) · W 흉포한 울부짖음(침묵) · E 송곳 가시(다음 3타) · R 포식(고정 피해, 처치하면 영구 중첩: 체력 · 크기)
    //  포식 중첩마다 최대 체력 +80/120/160 (영구 스탯). 미니언 · 몬스터 포식(최대 6중첩): 싸움 밖에서 R이 돌아와 있고 CS가 오르면(막타 칠 미니언이 있으면) R을 써서 먹는다
    const feastHp = (a: any) => (stkT(a, 'feast') + stkT(a, 'feastM')) * RK(a, 'R', [80, 120, 160])!;
    K.def('Chogath', {
      dm: { R: { t: 't', b: [300, 475, 650], r: [[[50, 50, 50], 'ap'], [[10, 10, 10], 'bhp']] } },
      P: {
        kill(g: Game, a: any, v: any, me: any) { if (me) Sim3.heal(g, a, L(a, 18, 52)); },
        init(g: Game, a: any) { K.st(a).cs0 = a.cs || 0; },
        tick(g: Game, a: any) {
          const k = K.st(a), t = NOW(g), cs = a.cs || 0, dcs = cs - (k.cs0 ?? cs); k.cs0 = cs;
          if (dcs > 0 && a.lvl >= 6 && stkT(a, 'feastM') < 6 && !inFight(g, a) && !((a.cd2.R || 0) > t) && !((a.ultX || 0) > t) && (!a.mpMax || a.mpCur >= CStats.cost(a, 'R'))
            && !g.pl.some((q) => q.side !== a.side && !q.dead && Sim.dist(q.pos, a.pos) < 10)) {
            const R = K.kit(a).find((s2: any) => s2.key === 'R');
            if (R) { K.addStk(g, a, 'feastM', 1, 6); a.cd2.R = t + K.cdOf(a, R); a.ultAt = Math.max(a.ultAt || 0, Math.ceil(a.cd2.R)); Sim3.pay(a, 'R'); }
          }
          K.setX(g, a, 'hp', feastHp(a));
        },
      },
      Q: { shape: 'circle', r: 950, rad: 250, land: .627,
        fx: [{ dmg: 'Q' }, { cc: 'knockup', dur: 1 }, { slow: .6, dur: 1.5, delay: 1 }] },
      W: { shape: 'cone', r: 650, ang: 60, hit: 'sure',
        fx: [{ dmg: 'W' }, { cc: 'silence', dur: 1.6, durF: (g: Game, c: any) => RK(c.a, 'W', [1.6, 1.7, 1.8, 1.9, 2])! / 1.6 }] },
      E: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .35,
        self: [{ next: { n: 3, dur: 6, fx: [{ dmg: 'E', x: 1 / 3 }, { call(g: Game, c: any, q: any) { const n = stkT(c.a, 'feast') + stkT(c.a, 'feastM'); if (n) K.hurt(g, c.a, q, { m: MH(q) * .005 * n }, c.f, 'skill:E'); } }, { slow: .4, dur: 1.5 }] } }, { call(g: Game, c: any) { reset(c.a); } }] },
      R: { shape: 'target', r: 250, hit: 'sure', use: ['finish'],
        fx: [{ dmg: 'R' }, { always: 1, call(g: Game, c: any, q: any) { if (q.dead) K.addStk(g, c.a, 'feast', 1); } }] },
    });

    // 코르키: 패시브 평타 추가 고정 피해 · Q 인광탄 · W 발키리(돌진 + 불타는 길) · E 개틀링(4초 둘레 피해 + 방어 · 마저 감소) · R 미사일 폭격(충전 4, 3번째는 대형 2배 · 평타로 충전 빨라짐)
    //  E: 코르키가 바라보는 쪽(K.facing) 600 유닛 · 35도 부채꼴, 0.25초마다 · W: 지나간 길 전체가 2.5초 불탄다
    //  소포: 4:00부터 본진에서 받는다(받고 240초 뒤 다음) → 다음 W가 특급 배송(1800 유닛 · 길 위 적 띄워 밀침 · 불길)
    //  엔진 한계: 특급 배송 불길 피해는 데이터에 표가 없어 W 표 그대로
    const coneIn = (from: Pt, dir: Pt, q: MatchPlayer, r: number, ang: number) => { const dx = q.pos[0] - from[0], dy = q.pos[1] - from[1], L0 = DMath.hypot(dx, dy); if (L0 > r) return false; if (L0 < 1) return true; return (dx * dir[0] + dy * dir[1]) / L0 >= DMath.cos(ang * Math.PI / 360 + .15); };
    // 불타는 길: from → to 선분 둘레 (폭 200 유닛), every 0.25초
    const burn = (g: Game, c: any, from: Pt, to: Pt, dur: number) => {
      const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], half = Sim.dist(from, to) / 2, n = Math.round(dur / .25);
      K.zone(g, c.a, { rad: (half + 1) * 150, dur, every: .25, at: 'to', fx: [{ call(g2: Game, z: any, q: MatchPlayer) { if (Sim3.seg(from, to, q.pos) < 200 / 150 + .3) K.hurt(g2, z.a, q, K.scale(K.amt(z.a, 'W', q), 1 / n), z.f, 'skill:W'); } }] }, { ...c, to: mid });
    };
    const pathHits = (a: MatchPlayer, to: Pt, R: number, foes: MatchPlayer[]) => { const dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], L0 = DMath.hypot(dx, dy) || 1, e = [a.pos[0] + dx / L0 * Math.min(R, L0), a.pos[1] + dy / L0 * Math.min(R, L0)]; return foes.filter((q: MatchPlayer) => Sim3.seg(a.pos, e, q.pos) < 200 / 150 + .3); };
    const CW = (pkg: boolean) => ({ shape: 'point', r: pkg ? 1800 : 600, rad: 200, kind: 'dash', use: ['escape', 'always'], hit: 'sure',
      need: (a: MatchPlayer) => !!K.st(a).pkg === pkg,
      hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return pathHits(a, to as Pt, (pkg ? 1800 : 600) / 150, foes); },
      self: [{ call(g: Game, c: any) { c.wFrom = [...c.a.pos]; if (pkg) { const k = K.st(c.a); k.pkg = 0; } } }, { dash: 'point', d: (pkg ? 1800 : 600) / 150 }],
      fx: pkg ? [{ move: 'away', d: .8, up: .5 }] : [],
      after: [{ call(g: Game, c: any) { if (Sim.dist(c.wFrom, c.a.pos) > .3) burn(g, c, c.wFrom, [...c.a.pos] as Pt, pkg ? 5 : 2.5); } }],
      dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'W', q)) * .45; },
      bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return pkg ? .1 : tg.hp < .3 ? .15 : -.08; } });
    K.def('Corki', {
      P: {
        // 특수 배달(꾸러미)은 2024년 5월(14.10)에 없어졌다. 그 전 레거시는 kits-past.ts가 다시 붙인다
        tick(g: Game, a: MatchPlayer) { const k = K.st(a); if (Sim.V35 && !k.pkgOn) return; if (!k.pkg && !a.dead && g.t >= (k.pkgAt ?? 240) && Sim.dist(a.pos, Sim.fountain(a.side)) < 14) { k.pkg = 1; k.pkgAt = g.t + 240; } },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          ctx.r.t += .2 * ctx.A.ad * (ctx.crit ? 1 + ctx.A.critX : 1);
          const am = K.st(a).ammo.R, t = NOW(g); if (am && am.next > t) am.next = Math.max(t, am.next - (2 + 2 * Math.min(1, ctx.A.crit)));
        },
      },
      Q: { shape: 'circle', r: 825, rad: 275, spd: 1100, fx: [{ dmg: 'Q' }] },
      W: { modes: { norm: CW(false), pkg: CW(true) } },
      E: { shape: 'self', rad: 600, kind: 'self', hit: 'sure', use: ['buff'], v: .4, fx: [],
        self: [{ zone: { rad: 600, dur: 4, every: .25, at: 'self', follow: 1, look: 'cone', ang: 35, fx: [{ if: (g: Game, c: any, q: MatchPlayer) => coneIn(c.a.pos, K.facing(g, c.a), q, 600 / 150 + .6, 35), call(g: Game, c: any, q: MatchPlayer) {
          K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'E', q), 1 / 16), c.f, 'skill:E');
          K.add(g, q, 'armF', -RK(c.a, 'E', [8, 11, 14, 17, 20])!, 2, c.a, { id: 'corkiEa' }); K.add(g, q, 'mrF', -RK(c.a, 'E', [8, 11, 14, 17, 20])!, 2, c.a, { id: 'corkiEm' });
        } }] } }] },
      R: { shape: 'line', r: 1300, w: 80, spd: 2000, stop: 1, ammo: { n: 4, re: [12, 11, 10] }, gapA: 1, need0: .03,
        fx: [{ dmg: 'R', xf: (g: Game, c: any) => (c.big ? 2 : 1) }, { call(g: Game, c: any, q: MatchPlayer) { const R = (c.big ? 300 : 150) / 150 + .6; near(g, c.a, q.pos, R).filter((x) => x !== q).forEach((x) => K.hurt(g, c.a, x, K.scale(K.amt(c.a, 'R', x), c.big ? 2 : 1), c.f, 'skill:R')); } }],
        self: [{ call(g: Game, c: any) { const k = K.st(c.a); k.rN = (k.rN || 0) + 1; c.big = k.rN % 3 === 0; } }] },
    });

    // 다이애나: 패시브 공속(스킬 뒤 3배) · 3타마다 범위 베기 / Q 초승달(달빛 표식) · W 보호막 + 구슬 · E 달빛 대상에게 돌진하면 재사용 대기 0.25초 · R 끌어당긴 뒤 1초 뒤 폭발(챔피언 많을수록 강함)
    K.def('Diana', {
      dm: { R2: { t: 'm', b: [35, 60, 85], r: [[[15, 15, 15], 'ap']] } },
      P: {
        cast(g: Game, a: MatchPlayer) { K.st(a).dCast = NOW(g); },
        as(a: MatchPlayer, A: any, v: number) { const t = NOW(), b = L(a, .15, .35) * (t - (K.st(a).dCast ?? -99) < 5 ? 3 : 1); return Math.min(2.5, v * (1 + b)); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(a); k.mb = (k.mb || 0) + 1; if (k.mb >= 3) { k.mb = 0; const m = L(a, 20, 220) + .5 * ctx.A.ap; ctx.r.m += m; near(g, a, v.pos, 1.8).forEach((q) => { if (q !== v) K.hurt(g, a, q, { m }, ctx.f, 'skill:P'); }); } },
      },
      Q: { shape: 'circle', r: 900, rad: 200, spd: 1900, fx: [{ dmg: 'Q' }, { mark: 'moon', n: 1, max: 1, dur: 3 }] },
      W: { shape: 'self', rad: 300, hit: 'sure',
        self: [{ shield: { b: [45, 60, 75, 90, 105], r: [[[30, 30, 30, 30, 30], 'ap'], [[9, 9, 9, 9, 9], 'bhp']] }, dur: 5 }],
        fx: [{ dmg: 'W' }],
        after: [{ if: (g: Game, c: any) => c.hits.length > 0, shield: { b: [45, 60, 75, 90, 105], r: [[[30, 30, 30, 30, 30], 'ap'], [[9, 9, 9, 9, 9], 'bhp']] }, dur: 5 }] },
      E: { shape: 'target', r: 825, hit: 'sure', kind: 'dash',
        self: [{ call(g: Game, c: any) { c.moonT = c.tg && K.mark(c.tg, 'moon', c.a) > 0; } }, { dash: 'target', d: 825 / 150, gap: .4 }],
        fx: [{ dmg: 'E' }],
        after: [{ call(g: Game, c: any) { foesOf(g, c.a).forEach((q) => K.takeMark(q, 'moon', c.a)); if (c.moonT) c.a.cd2.E = NOW(g) + .25; } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return K.mark(tg, 'moon', a) ? .2 : -.05; } },
      R: { shape: 'self', rad: 475, hit: 'sure',
        fx: [{ cc: 'pull', dur: .25, d: 2.5 }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -RK(c.a, 'R', [.4, .5, .6])!, 2, c.a, { id: 'dianaR' }); } }],
        after: [{ delay: 1, if: (g: Game, c: any) => c.hits.length > 0, call(g: Game, c: any) { const n = c.hits.length; near(g, c.a, c.a.pos, 475 / 150 + .8).forEach((q) => { K.hurt(g, c.a, q, K.amt(c.a, 'R', q), c.f, 'skill:R'); if (n > 1) K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'R2', q), n - 1), c.f, 'skill:R'); }); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { const n = near(g, a, a.pos, 475 / 150 + .8).length; return Sim3.frac(a, q, K.amt(a, 'R', q)) + (n > 1 ? Sim3.frac(a, q, K.amt(a, 'R2', q)) * (n - 1) : 0); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return (hits.length - 1) * .1; } },
    });

    // 문도 박사: 패시브 주기적으로 첫 상태이상 무시 · 체력 재생 / Q 뼈톱(현재 체력 비례, 최소 피해, 체력 소모 돌려받음) · W 심장 충격기(3초 주변 피해 · 받은 피해 저장 → 터뜨려 회복) · E 둔기 외상(패시브 공격력 · 다음 평타) · R 최대 투여량(잃은 체력 회복 · 이속 · 재생)
    //  W: 4초 동안 0.25초마다 주변 피해 · 받은 피해 저장, 1초 뒤부터 다시 써서 터뜨리거나(저장한 피해가 크거나 끝날 때쯤) 4초 끝에 저절로 터진다
    //  패시브: 상태이상을 막으면 통이 근처(2칸, 아무 방향)에 떨어진다 → 문도가 밟으면 재사용 대기 15초 감소, 적 챔피언이 밟으면 부서진다
    const mundoDet = (g: Game, a: MatchPlayer) => {
      const k = K.st(a); if (!k.wOn) return; k.wOn = 0; if (k.wZ) k.wZ.until = 0; if (a.dead) return;
      const h = near(g, a, a.pos, 325 / 150 + .8); h.forEach((q) => K.hurt(g, a, q, K.amt(a, 'W2', q, 'W'), null, 'skill:W'));
      Sim3.heal(g, a, (k.grey || 0) * MH(a) * (h.length ? 1 : .5)); k.grey = 0;
    };
    const CAN = { rad: 60, dur: 30, every: .25, at: 'to',
      fx: [{ call(g: Game, c: any) { c.zone.until = 0; } }],
      self: [{ call(g: Game, c: any) { const z = c.zone, a = c.a, k = K.st(a); if (!(z.until > NOW(g)) || a.dead || Sim.dist(a.pos, c.to) > CAN.rad / 150 + .6) return; z.until = 0; k.mpAt = (k.mpAt || 0) - 15; } }] };
    K.def('DrMundo', {
      dm: {
        E1: { t: 'p', b: [5, 15, 25, 35, 45], r: [[[7, 7, 7, 7, 7], 'bhp']] },
        W2: { t: 'm', b: [20, 35, 50, 65, 80], r: [[[7, 7, 7, 7, 7], 'bhp']] },
      },
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).mpOn = 0; K.st(a).mpAt = 0; },
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), t = NOW(g), on = K.is(a, 'sshield', t);
          if (k.mpOn && !on) {
            k.mpOn = 0; k.mpAt = t + L(a, 60, 49.4); a.hp = Math.max(.02, a.hp * .96);
            const an = g.r() * Math.PI * 2, at = [a.pos[0] + DMath.cos(an) * 2, a.pos[1] + DMath.sin(an) * 2];
            if (!K.isWall(g, at)) K.zone(g, a, CAN, { g, a, key: 'P', to: at, foes: [], us: [] });
          }
          if (!on && t >= (k.mpAt || 0)) { K.add(g, a, 'sshield', 1, 9999, a, { id: 'mundoP' }); k.mpOn = 1; }
          Sim3.heal(g, a, MH(a) * L(a, .004, .023) / 5);
          K.add(g, a, 'adF', MH(a) * RK(a, 'E', [.02, .022, .024, .026, .028])!, 2, a, { id: 'mundoE' });
        },
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(v), t = NOW(g); if (k.wOn && k.wOn > t) k.grey = (k.grey || 0) + ctx.fr * (t - k.wT0 < .75 ? L(v, .8, .95) : .25); },
      },
      Q: { shape: 'line', r: 1050, w: 120, spd: 2000, stop: 1,
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { const a = c.a, d = K.amt(a, 'Q', q); K.hurt(g, a, q, { m: Math.max((d && d.m) || 0, RK(a, 'Q', [80, 130, 180, 230, 280])!) }, c.f, 'skill:Q'); const co = Sim3.costOf(a, 'Q'); if (co) Sim3.heal(g, a, co.r === 'HEALTH' ? co.v : co.r === 'CURRENT_HEALTH' ? a.hp * MH(a) * co.v / 100 : 0); } }, { slow: .4, dur: 2 }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { const d = K.amt(a, 'Q', q); return Sim3.frac(a, q, { m: Math.max((d && d.m) || 0, RK(a, 'Q', [80, 130, 180, 230, 280])!) }); } },
      W: { win: 4, stages: [
        { shape: 'self', rad: 325, kind: 'self', hit: 'sure', fx: [],
          self: [{ call(g: Game, c: any) {
            const a = c.a, k = K.st(a), t0 = NOW(g); k.wOn = t0 + 4; k.wT0 = t0; k.grey = 0;
            K.zone(g, a, { rad: 325, dur: 4, every: .25, at: 'self', follow: 1, fx: [{ dmg: 'W', x: 1 / 16 }] }, c); k.wZ = g.k3z[g.k3z.length - 1];
            K.later(g, t0 + 4, () => { if (k.wOn && k.wT0 === t0) mundoDet(g, a); });
          } }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < 325 / 150 + .8).length; return n ? { v: .3 + n * .05, tg: a, to: [...a.pos] } : null; } },
        // 다시 쓰기: 저장한 피해가 최대 체력 8% 넘거나, 3초 지나 주변에 적이 있으면
        { shape: 'self', rad: 325, kind: 'self', hit: 'sure', gap: 1, fx: [], self: [{ call(g: Game, c: any) { mundoDet(g, c.a); } }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const k = K.st(a), t = NOW(g), n = foes.filter((q: MatchPlayer) => D(q, a) < 325 / 150 + .8).length; if (!k.wOn) return null; return (k.grey || 0) > .08 || (t - k.wT0 >= 3 && n) ? { v: .3 + (k.grey || 0) * 2, tg: a, to: [...a.pos] } : null; } },
      ] },
      E: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .35,
        self: [{ next: { n: 1, dur: 4, fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'E1', q, 'E'), 1 + .4 * (1 - c.a.hp)), c.f, 'skill:E'); } }] } }, { call(g: Game, c: any) { reset(c.a); } }] },
      R: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) {
          const a = c.a, n = (foes?: any) => near(g, a, a.pos, 1200 / 150).length, r3 = Sim3.rank(a, 'R') >= 3 ? .05 * n() : 0, tot = MH(a), mis = (1 - a.hp) * tot;
          Sim3.heal(g, a, mis * (RK(a, 'R', [.15, .2, .25])! + r3));
          const per = tot * (RK(a, 'R', [.1, .2, .3])! + r3) / 10, t0 = NOW(g);
          for (let i = 1; i <= 10; i++) K.later(g, t0 + i, () => { if (!a.dead) Sim3.heal(g, a, per); });
        } }, { buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'R', [.15, .25, .35]), dur: 10 }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const inc = Sim3.incoming(g, a, foes), n = foes.filter((q: MatchPlayer) => D(q, a) < 6).length; return n && (a.hp < .4 || (a.hp < .6 && inc > .15)) ? { v: .5, tg: a, to: [...a.pos] } : null; } },
    });

    // 드레이븐: 패시브 숭배 중첩(도끼 받기 · 막타) → R 처형 문턱 · Q 회전 도끼(다음 평타 강화, 받으면 다시 · 최대 2개, W 초기화) · W 피의 질주 · E 비켜라(밀치기 · 둔화) · R 죽음의 소용돌이(두 번 지나감 · 숭배만큼 처형)
    //  엔진 한계: 도끼 받기 = 확률(기본 70% + 기계적 숙련) — 떨어지는 자리로 걸어가는 손놀림은 선수 몫. 다만 떨어질 때 묶여(이동 불가) 있으면 못 받는다
    //  R: 첫 적 챔피언에 닿으면 그 자리에서 되돌아와 드레이븐에게 오며 길 위 적을 다시 벤다 · 한 번 지날 때 맞힌 적 하나마다 -8% (최저 40%)
    const axes = (a: any) => K.st(a).next.filter((x: any) => x.key === 'Q' && x.n > 0 && x.until > NOW()).length;
    const giveAxe = (g: Game, a: any) => { if (axes(a) >= 2) return; K.st(a).next.push({ n: 1, add: 'Q', until: NOW(g) + 5.8, key: 'Q', fx: [CATCH] }); };
    const CATCH = { call(g: Game, c: any) { const a = c.a, t = NOW(g); K.later(g, t + 2, () => { if (a.dead || !inFight(g, a) || !K.canAct(a, NOW(g), 'mv')) return; if (g.r() < .7 + Sim3.A(a, 'mechanics') * .15) { giveAxe(g, a); a.cd2.W = Math.min(a.cd2.W || 0, NOW(g)); K.addStk(g, a, 'ador', 1); } }); } };
    const RW = 320 / 300 + .8;
    const dravR = (g: Game, c: any, q: any, i: any) => { const a = c.a; K.hurt(g, a, q, K.scale(K.amt(a, 'R', q), .5 * Math.max(.4, 1 - .08 * i)), c.f, 'skill:R'); if (!q.dead && q.hp * MH(q) <= K.stk(a, 'ador')) Sim3.deal(g, a, q, q.hp + .01, c.f, { tag: 'skill:R' }); };
    K.def('Draven', {
      P: {
        init(g: Game, a: any) { K.st(a).cs0 = a.cs || 0; },
        tick(g: Game, a: any) { const k = K.st(a), d = (a.cs || 0) - (k.cs0 || 0); if (d > 0) { K.addStk(g, a, 'ador', d); k.cs0 = a.cs; } },
        kill(g: Game, a: any, v: any, me: any) { if (me) K.st(a).stk.ador = { n: 0 }; },
        death(g: Game, a: any) { const s = K.st(a).stk.ador; if (s) s.n = Math.floor(s.n / 2); },
      },
      Q: { shape: 'self', kind: 'self', hit: 'sure', fx: [], self: [{ call(g: Game, c: any) { giveAxe(g, c.a); } }],
        when(g: Game, f: any, a: any, foes: any) { return axes(a) < 2 && foes.some((q: any) => D(q, a) < a.rng + 2) ? { v: .35, tg: a, to: [...a.pos] } : null; } },
      W: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .3, fx: [],
        self: [{ buff: 'as', v: (g: Game, c: any) => RK(c.a, 'W', [.2, .25, .3, .35, .4]), dur: 3 }, { buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'W', [.5, .55, .6, .65, .7])! * .5, dur: 1.5 }] },
      E: { shape: 'line', r: 1100, w: 260, spd: 1400,
        fx: [{ dmg: 'E' }, { move: 'away', d: .8 }, { call(g: Game, c: any, q: any) { K.add(g, q, 'ms', -RK(c.a, 'E', [.2, .25, .3, .35, .4])!, 2, c.a, { id: 'dravenE' }); } }],
        bonus(g: Game, a: any, tg: any) { return tg.kind === 'dive' && D(tg, a) < 3 ? .12 : 0; } },
      R: { shape: 'global', w: 320, spd: 2000, ct: .5,
        // 나가는 길: 첫 챔피언까지 (그와 나란히 선 적까지)
        hits(a: any, to: any, tg: any, foes: any) { const e = Sim3.past(a.pos, to, 150), on = foes.filter((q: any) => Sim3.seg(a.pos, e, q.pos) < RW).sort((x: any, y: any) => D(x, a) - D(y, a)); return on.length ? on.filter((q: any) => D(q, a) <= D(on[0], a) + .6) : []; },
        fx: [{ call(g: Game, c: any, q: any) { dravR(g, c, q, c.hits.indexOf(q)); } }],
        after: [{ call(g: Game, c: any) {
          if (!c.hits.length) return; const a = c.a, P = [...c.hits[0].pos], back = Sim.dist(a.pos, P) * 150 / 2000;
          K.later(g, NOW(g) + Math.max(.25, back), () => { if (a.dead) return; const on = foesOf(g, a).filter((q) => !K.untargetable(q, NOW(g)) && Sim3.seg(P, a.pos, q.pos) < RW).sort((x, y) => Sim.dist(x.pos, P) - Sim.dist(y.pos, P)); on.forEach((q, i) => dravR(g, { ...c, f: g.fights.find((f) => f.mem.has(q)) }, q, i)); });
        } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .9 + K.stk(a, 'ador') / MH(q); } },
    });

    // 에코: 패시브 공명(3번 맞히면 추가 피해 + 이속) · Q 시간 톱니(나갔다 돌아오며 두 번) · W 평행 시간 교차(패시브: 체력 30% 아래 추가 피해 / 3.25초 뒤 구체, 에코가 들어가면 기절 + 보호막) · E 위상 돌진 · R 시공간 붕괴(4초 전 자리로 돌아가 회복 + 폭발)
    //  W: 3.25초 뒤 구체가 1.5초 남는다(안의 적 둔화). 그동안 에코가 구체 안에 들어가면 터진다 — 걸어 들어가거나, E가 돌아와 있으면 E 돌진(325 유닛)으로 들어간다 (E 재사용 대기를 쓴다)
    //  R: 4초 전 자리 · 체력 기록은 0.25초마다 (싸움 밖은 1초마다)
    const res = (g: Game, a: any, q: any) => {
      if (q.dead) return; const t = NOW(g), k = K.st(q); if ((k.ekImm || 0) > t) return;
      const n = K.addMark(g, a, q, 'ekP', 1, 3, 4);
      if (n >= 3) { K.takeMark(q, 'ekP', a); k.ekImm = t + 5; K.hurt(g, a, q, { m: L(a, 30, 140) + .9 * K.stat(a).ap }, null, 'skill:P'); K.add(g, a, 'ms', a.lvl >= 16 ? .8 : a.lvl >= 11 ? .7 : a.lvl >= 6 ? .6 : .5, a.lvl >= 11 ? 3 : a.lvl >= 6 ? 2.5 : 2, a, { id: 'ekkoP' }); }
    };
    const RS = { call(g: Game, c: any, q: any) { res(g, c.a, q); } };
    const past4 = (a: any, t: any) => { const H = K.st(a).hist || []; return H.filter((x: any) => x.t <= t - 4 + 1e-6).slice(-1)[0] || H[0]; };
    const rec = (g: Game, a: any, tok: any) => { const k = K.st(a), t = NOW(g); if (k.recTok !== tok) return; if (!a.dead) { (k.hist ||= []).push({ t, pos: [...a.pos], hp: a.hp }); if (k.hist.length > 30) k.hist = k.hist.filter((x: any) => x.t >= t - 5); } K.later(g, t + .25, () => rec(g, a, tok)); };
    const EKW = { rad: 375, dur: 1.5, every: .25, at: 'to', fx: [{ slow: .4, dur: .5, id: 'ekkoWs' }],
      self: [{ call(g: Game, c: any) {
        const a = c.a, z = c.zone, t = NOW(g), R = 375 / 150; if (a.dead || !(z.until > t)) return;
        let d = Sim.dist(a.pos, c.to);
        if (d > R + .3) {   // E로 들어가기
          const E = K.kit(a).find((s2: any) => s2.key === 'E'); if (!E || d > R + 325 / 150 || !K.ready(g, a, E)) return;
          a.cd2.E = t + K.cdOf(a, E); Sim3.pay(a, 'E'); Sim3.moveToward(g, a, c.to, Math.min(325 / 150, d - R * .5)); d = Sim.dist(a.pos, c.to); if (d > R + .3) return;
        }
        z.until = 0;
        g.pl.filter((q) => q.side !== a.side && !q.dead && !K.untargetable(q, t) && Sim.dist(q.pos, c.to) < R + .6).forEach((q) => K.add(g, q, 'stun', 1, 2.25, a, { id: 'ekkoW' }));
        Sim3.addShield(g, a, K.healAmt(a, { b: [100, 120, 140, 160, 180], r: [[[150, 150, 150, 150, 150], 'ap']] }, a, 'W') / MH(a), 2);
      } }] };
    K.def('Ekko', {
      dm: { Q1: { t: 'm', b: [80, 95, 110, 125, 140], r: [[[30, 30, 30, 30, 30], 'ap']] }, Q2: { t: 'm', b: [40, 65, 90, 115, 140], r: [[[60, 60, 60, 60, 60], 'ap']] } },
      P: {
        init(g: Game, a: any) { const tok = {}; K.st(a).recTok = tok; rec(g, a, tok); },
        hit(g: Game, a: any, v: any, ctx: any) { if (v.hp < .3) ctx.r.m += Math.max(15, .03 * (1 + ctx.A.ap / 100) * (1 - v.hp) * MH(v)); res(g, a, v); },
      },
      Q: { shape: 'line', r: 1100, w: 120, spd: 1650,
        fx: [{ dmg: 'Q1', rk: 'Q' }, RS, { call(g: Game, c: any, q: any) { K.add(g, q, 'ms', -RK(c.a, 'Q', [.4, .45, .5, .55, .6])!, 1.75, c.a, { id: 'ekkoQ' }); } }],
        after: [{ delay: 2, call(g: Game, c: any) { const a = c.a; if (a.dead) return; const end = c.to; foesOf(g, a).filter((q) => Sim3.seg(a.pos, end, q.pos) < 1.2).forEach((q) => { K.hurt(g, a, q, K.amt(a, 'Q2', q, 'Q'), null, 'skill:Q'); res(g, a, q); }); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'Q2', q, 'Q')) * .6; } },
      W: { shape: 'circle', r: 1600, rad: 375, fx: [], after: [{ delay: 3.25, zone: EKW }],
        mark(g: Game, a: any, hits: any) { return hits.length * .18; } },
      E: { shape: 'target', r: 750, hit: 'sure', kind: 'dash',
        self: [{ dash: 'target', d: 750 / 150, gap: .6 }], fx: [{ dmg: 'E' }, RS], after: [{ call(g: Game, c: any) { reset(c.a); } }],
        bonus(g: Game, a: any, tg: any) { return tg.hp < .4 ? .1 : 0; } },
      R: { shape: 'self', rad: 375, kind: 'self', hit: 'sure',
        self: [{ buff: 'untarget', v: 1, dur: .5 }, { buff: 'unstop', v: 1, dur: .5 },
          { call(g: Game, c: any) { const a = c.a, p = past4(a, NOW(g)); if (!p) return; Sim3.move(g, a, p.pos); const lost = Math.max(0, p.hp - a.hp); Sim3.heal(g, a, K.healAmt(a, { b: [100, 150, 200], r: [[[60, 60, 60], 'ap']] }, a, 'R') * (1 + 3 * lost)); } }],
        fx: [{ dmg: 'R' }, RS],
        when(g: Game, f: any, a: any, foes: any) {
          const p = past4(a, NOW(g)); if (!p) return null;
          const lost = Math.max(0, p.hp - a.hp), hits = foes.filter((q: any) => Sim.dist(q.pos, p.pos) < 375 / 150 + .8);
          let v = hits.reduce((s: any, q: any) => s + Math.min(q.hp, Sim3.frac(a, q, K.amt(a, 'R', q))) * (Sim3.frac(a, q, K.amt(a, 'R', q)) >= q.hp ? 1.6 : 1), 0);
          if (a.hp < .3 && lost > .15) v += .4;
          return v >= .25 ? { v, tg: a, to: [...p.pos], hits } : null;
        } },
    });

    // 엘리스: 사람 ↔ 거미 (R, 1레벨부터). 사람 Q 신경독(현재 체력 비례) · W 폭발 거미 · E 고치(기절) / 거미 Q 독니(잃은 체력 비례 돌진) · W 공속 · E 하강(대상 지정 불가 → 대상 뒤로). 새끼 거미(사람 스킬이 맞힐 때 모았다가 거미 폼에서 소환)
    //  거미 폼은 평타 사거리 125 (사람 550): 변신할 때 엔진 사거리를 바꾼다 · 새끼 거미 피해 = R 랭크별 8 · 14 · 20 · 26 (+15% AP)
    //  엔진 한계: 새끼 거미가 적에게 맞아 줄어드는 몫은 소환수 공통 규칙(fragile)
    const eRk = (a: MatchPlayer) => 1 + +(a.lvl >= 6) + +(a.lvl >= 11) + +(a.lvl >= 16);
    const SPL = { name: 'spl', dur: 60, follow: true, rng: .8, fragile: .06,
      as: (a: MatchPlayer, A: any) => .7 * (1 + RK(a, 'W', [.05, .1, .15, .2, .25])! + (K.is(a, 'eliseW', NOW()) ? RK(a, 'W', [.6, .75, .9, 1.05, 1.2]) : 0)!),
      dmg: (a: MatchPlayer, A: any) => ({ m: [8, 14, 20, 26][eRk(a) - 1]! + .15 * A.ap }) };
    K.def('Elise', {
      forms: 1, alt: 'S', rLvl: 1, rFree: 1,
      dm: { Q2: { t: 'm', b: [50, 80, 110, 140, 170], r: [[[8, 8, 8, 8, 8], 'tmiss', { ap: 3 }]] } },
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).spl = [2, 3, 4, 5][eRk(a) - 1]; },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { const k = K.st(a); if (!k.form && 'QWE'.includes(sk.key) && hits.length) k.spl = Math.min([2, 3, 4, 5][eRk(a) - 1]!, (k.spl || 0) + 1); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (K.st(a).form !== 'S') return; const r = eRk(a), A = ctx.A, up = K.is(a, 'eliseE', NOW(g)) ? 1 + RK(a, 'E', [.4, .55, .7, .85, 1])! : 1; ctx.r.m += ([12, 22, 32, 42][r - 1]! + .15 * A.ap) * up; Sim3.heal(g, a, ([6, 8, 10, 12][r - 1]! + .08 * A.ap) * up); },
      },
      Q: { shape: 'target', r: 575, hit: 'sure', fx: [{ dmg: 'Q' }] },
      W: { shape: 'circle', r: 950, rad: 275, land: 1, fx: [{ dmg: 'W' }] },
      E: { shape: 'line', r: 1100, w: 110, spd: 1600, stop: 1, fx: [{ cc: 'stun', dur: 1.6, durF: (g: Game, c: any) => RK(c.a, 'E', [1.6, 1.8, 2, 2.2, 2.4])! / 1.6 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return Sim.isCarry(tg) ? .1 : 0; } },
      Q2: { shape: 'target', r: 475, hit: 'sure', free: 1, self: [{ dash: 'target', d: 475 / 150, gap: .5 }], fx: [{ dmg: 'Q2' }] },
      W2: { shape: 'self', kind: 'self', hit: 'sure', free: 1, cd: 6, use: ['buff'], v: .3, fx: [],
        self: [{ buff: 'as', v: (g: Game, c: any) => RK(c.a, 'W', [.6, .75, .9, 1.05, 1.2]), dur: 3, id: 'eliseWas' }, { buff: 'eliseW', v: 1, dur: 3 }, { call(g: Game, c: any) { reset(c.a); } }] },
      // 거미 E 하강: 0.6초 떠올라 대상 지정 불가 → 대상 뒤로 내려온다 (위험할 때는 빠지는 데)
      E2: { shape: 'target', r: 750, hit: 'sure', free: 1, cd: [22, 21, 20, 19, 18], kind: 'atk', use: ['escape', 'always'],
        self: [{ buff: 'untarget', v: 1, dur: .75 }, { dash: 'behind' }, { buff: 'eliseE', v: 1, dur: 5 }], fx: [],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (tg.hp < .35 ? .3 : 0) + (D(tg, a) > 2.5 ? .1 : -.2); } },
      R: { shape: 'self', kind: 'self', hit: 'sure', cd: 3, cdFix: 1, free: 1, form: '*', fx: [],
        self: [{ form: 'toggle' }, { call(g: Game, c: any) {
          const a = c.a, k = K.st(a), t = NOW(g);
          a.rng = k.form === 'S' ? 125 / 150 : (CStats.range(a) || a.rng);
          if (k.form === 'S') { const n = k.spl || 0; if (n) K.summon(g, a, { ...SPL, n }, c); k.spl = 0; }
          else { const alive = k.units.filter((u: any) => u.name === 'spl' && u.until > t && u.hp > 0); k.spl = alive.length; alive.forEach((u: any) => { u.until = 0; }); }
        } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const k = K.st(a), t = NOW(g), n = foes.filter((q: MatchPlayer) => !q.dead).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0]; if (!n) return null;
          const d = D(n, a), hum = ['Q', 'W', 'E'].map((x) => (a.cd2[x] || 0) <= t);
          if (!k.form && d < 3.5 && (!hum[0] && !hum[2] || d < 1.8)) return { v: .3, tg: a, to: [...a.pos] };
          if (k.form === 'S' && ((d > 4.5 && (hum[0] || hum[2])) || ((a.cd2.Q2 || 0) > t + 1 && hum[0] && hum[2]))) return { v: .3, tg: a, to: [...a.pos] };
          return null;
        } },
    });

    // 이블린: 패시브 악마의 그늘(전투 밖 위장 · 체력 낮으면 회복) · Q 증오 가시(표식: 다음 3번 추가 피해, 3번 다시 쓰기) · W 유혹(2.5초 지나 터뜨리면 매혹 + 마저 감소) · E 채찍(그늘에서 나온 첫 E는 돌진 강화) · R 마지막 손길(대상 지정 불가 · 체력 30% 아래 2.4배 · 뒤로 순간이동)
    //  W 유혹: 2.5초 전에 스킬로 터뜨리면 둔화만, 2.5초 지나면 매혹 + 마저 감소. 선수는 2.5초를 기다린다 → 갓 건 유혹 대상에게는 스킬을 아낀다
    //  설계: 엔진 평타는 기다리지 않으므로 평타는 2.5초 전에는 유혹을 터뜨리지 않는다 (선수가 기다리는 몫)
    //  악마의 그늘: 4초 동안 챔피언과 피해를 주고받지 않으면 들어간다 → 체력 낮으면 회복 · 다음 E 강화
    const shade = (a: any, t: any) => t - (K.st(a).evC ?? -99) >= 4;
    const evWait = (g: Game, a: any, q: any) => { const w = q && q.k3 && q.k3.evW; return !!w && w.a === a && w.until > NOW(g) && NOW(g) - w.t0 < 2.5; };
    const QMk = (q: any, a: any) => mk(q, 'evQ', a);
    // Q 다시 쓰기: 가장 가까운 적 쪽 직선 (관통)
    const spikes = (a: any, foes: any) => { const n = foes.slice().sort((x: any, y: any) => D(x, a) - D(y, a))[0]; if (!n || D(n, a) > 800 / 150 + 1) return []; const dx = n.pos[0] - a.pos[0], dy = n.pos[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, end = [a.pos[0] + dx / Lh * 800 / 150, a.pos[1] + dy / Lh * 800 / 150]; return foes.filter((q: any) => Sim3.seg(a.pos, end, q.pos) < 1.2).sort((x: any, y: any) => D(x, a) - D(y, a)); };
    const hook = { call(g: Game, c: any, q: any) { evHit(g, c.a, q, c.f, 1); } };
    const evHit = (g: Game, a: any, q: any, f: any, skill?: any) => {
      const t = NOW(g), m = QMk(q, a);
      if (m && m.until > t && m.n > 0) { m.n--; K.hurt(g, a, q, K.amt(a, 'QM', q, 'Q'), f, 'skill:Q'); if (m.n <= 0) K.takeMark(q, 'evQ', a); }
      const w = q.k3 && q.k3.evW; if (w && w.a === a && w.until > t) {
        const el = t - w.t0; if (el < 2.5) { if (skill) { q.k3.evW = null; K.add(g, q, 'ms', -.65, .75, a, { id: 'evWs' }); } return; }
        q.k3.evW = null; const dur = RK(a, 'W', [1.25, 1.5, 1.75, 2, 2.25]);
        K.add(g, q, 'charm', 1, dur, a, { id: 'evW' }); K.add(g, q, 'ms', -.45, dur, a, { id: 'evWs' }); K.add(g, q, 'mr', -RK(a, 'W', [.35, .375, .4, .425, .45])!, 4, a, { id: 'evWm' });
      }
    };
    K.def('Evelynn', {
      dm: {
        Q1: { t: 'm', b: [25, 30, 35, 40, 45], r: [[[25, 25, 25, 25, 25], 'ap']] }, QM: { t: 'm', b: [15, 25, 35, 45, 55], r: [[[25, 25, 25, 25, 25], 'ap']] },
        E2: { t: 'm', b: [80, 120, 160, 200, 240], r: [[[4, 4, 4, 4, 4], 'tmax', { ap: 2.5 }]] },
      },
      P: {
        hit(g: Game, a: any, v: any, ctx: any) { evHit(g, a, v, ctx.f); K.st(a).evC = NOW(g); },
        cast(g: Game, a: any, sk: any, hits: any) { if (hits.length) K.st(a).evC = NOW(g); },
        take(g: Game, src: any, v: any, ctx: any) { if (src && src.side !== v.side && src.c && ctx.fr > 0) K.st(v).evC = NOW(g); },
        tick(g: Game, a: any) { if (!shade(a, NOW(g))) return; const A = K.stat(a); if (A && a.hp * MH(a) < L(a, 250, 590) + 2.5 * A.ap) Sim3.heal(g, a, L(a, 15, 150)); },
      },
      Q: { win: 4, cdFirst: 1, stages: [
        { shape: 'line', r: 800, w: 60, spd: 2400, stop: 1, fx: [hook, { dmg: 'Q1', rk: 'Q' }, { call(g: Game, c: any, q: any) { K.addMark(g, c.a, q, 'evQ', 3, 3, 4); } }],
          dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'QM', q, 'Q')) * 2; },
          bonus(g: Game, a: any, tg: any) { return evWait(g, a, tg) ? -1 : 0; } },
        ...[1, 2, 3].map(() => ({ shape: 'line', r: 800, w: 120, hit: 'sure', gap: .25, fx: [hook, { dmg: 'Q1', rk: 'Q' }],
          hits(a: any, to: any, tg: any, foes: any) { return spikes(a, foes); },
          when(g: Game, f: any, a: any, foes: any) { const h = spikes(a, foes); return h.length && !h.some((q: any) => evWait(g, a, q)) ? { v: .3, tg: h[0], to: [...h[0].pos], hits: h } : null; } })),
      ] },
      W: { shape: 'target', r: 1200, hit: 'sure', fx: [{ call(g: Game, c: any, q: any) { K.st(q).evW = { a: c.a, t0: NOW(g), until: NOW(g) + 5 }; } }],
        mark(g: Game, a: any, hits: any) { return hits.length ? .25 : 0; },
        bonus(g: Game, a: any, tg: any) { return Sim.isCarry(tg) ? .1 : 0; } },
      E: { modes: {
        emp: { shape: 'target', r: 450, hit: 'sure', kind: 'dash', need: (a: any, g: Game) => shade(a, NOW(g)),
          self: [{ dash: 'target', d: 3, gap: .5 }], fx: [hook, { dmg: 'E2', rk: 'E' }],
          after: [{ buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'E', [.3, .35, .4, .45, .5]), dur: 2, id: 'evEms' }, { call(g: Game, c: any) { K.st(c.a).evC = NOW(g); } }],
          bonus(g: Game, a: any, tg: any) { return evWait(g, a, tg) ? -1 : 0; } },
        norm: { shape: 'target', r: 210, hit: 'sure', need: (a: any, g: Game) => !shade(a, NOW(g)), fx: [hook, { dmg: 'E' }],
          after: [{ buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'E', [.3, .35, .4, .45, .5]), dur: 2, id: 'evEms' }],
          bonus(g: Game, a: any, tg: any) { return evWait(g, a, tg) ? -1 : 0; } },
      } },
      R: { shape: 'cone', r: 500, ang: 180, hit: 'sure',
        self: [{ buff: 'untarget', v: 1, dur: .5 }],
        fx: [hook, { dmg: 'R', xf: (g: Game, c: any, q: any) => (q.hp < .3 ? 2.4 : 1) }],   // 마지막 손길은 유혹을 기다리지 않는다 (마무리)
        after: [{ dash: 'away', d: 700 / 150 }],
        dmgEst(g: Game, a: any, q: any) { return q.hp < .3 ? Sim3.frac(a, q, K.amt(a, 'R', q)) * 1.4 : 0; },
        bonus(g: Game, a: any, tg: any, hits: any) { return hits.filter((q: any) => q.hp < .3).length * .15; } },
    });

    // 이즈리얼: 패시브 스킬 적중마다 공속 10% (최대 5) · Q 신비한 화살(맞히면 모든 재사용 대기 1.5초 감소) · W 정수의 흐름(표식 → 다음 평타 · 스킬이 터뜨려 피해 + 마나) · E 비전 이동(뒤로 순간이동 + 가까운 적에게 유도탄, 표식 우선) · R 정조준 일격(전역 직선)
    const wpop = (g: Game, a: MatchPlayer, q: MatchPlayer, f: Fight | null, sk?: string) => { if (!K.mark(q, 'ezW', a)) return; K.takeMark(q, 'ezW', a); K.hurt(g, a, q, K.amt(a, 'W', q), f, 'skill:W'); if (sk && a.mpMax) a.mpCur = Math.min(a.mpMax, a.mpCur + 60 + CStats.cost(a, sk)); };
    K.def('Ezreal', {
      P: {
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if (hits.length) K.addStk(g, a, 'ezP', hits.length, 5, 6); },
        as(a: MatchPlayer, A: any, v: number) { return Math.min(2.5, v * (1 + .1 * stkT(a, 'ezP'))); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { wpop(g, a, v, ctx.f); },
      },
      Q: { shape: 'line', r: 1200, w: 120, spd: 2000, stop: 1,
        fx: [{ dmg: 'Q' }, { call(g: Game, c: any, q: MatchPlayer) { wpop(g, c.a, q, c.f, 'Q'); } }],
        after: [{ if: (g: Game, c: any) => c.hits.length > 0, cdr: { k: ['Q', 'W', 'E', 'R'], s: 1.5 } }] },
      W: { shape: 'line', r: 1200, w: 160, spd: 1700, stop: 1, fx: [{ mark: 'ezW', n: 1, max: 1, dur: 4 }],
        mark(g: Game, a: MatchPlayer, hits: MatchPlayer[]) { return hits.reduce((s: number, q: MatchPlayer) => s + Sim3.frac(a, q, K.amt(a, 'W', q)) * .8, 0); } },
      E: { shape: 'target', r: 1200, hit: 'sure', kind: 'atk', use: ['escape', 'kite'],
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const R = 750 / 150 + 475 / 150 + 1; const m = foes.find((q: MatchPlayer) => K.mark(q, 'ezW', a) && D(q, a) < R); return m ? [m] : D(tg, a) < R ? [tg] : []; },
        self: [{ dash: 'away', d: 475 / 150 }],
        fx: [{ dmg: 'E' }, { call(g: Game, c: any, q: MatchPlayer) { wpop(g, c.a, q, c.f, 'E'); } }] },
      R: { shape: 'global', w: 320, spd: 2000, ct: 1,
        fx: [{ dmg: 'R' }, { call(g: Game, c: any, q: MatchPlayer) { wpop(g, c.a, q, c.f, 'R'); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return (hits.length - 1) * .1; } },
    });
  })();
};
