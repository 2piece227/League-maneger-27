// 타입 검사 켬 (5단계 정리: 경기 상태 Game · 선수 MatchPlayer는 engine/types.ts, 나머지 인자는 아직 any) — 5단계 1차 옮김: 옛 js/kits3/a.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Sim3 · Kit3 · Items3 · Champs3)를 채운다
//   훅 · Kit3.add 등록 순서가 결과를 정하므로, 설치 순서는 옛 index.html 순서 그대로 (engine/combat/index.ts)
// Kit3 명세: A
import type { Pt } from '../types';
import { DMath } from '../../core/dmath';
import { def } from './def';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const ENV = ["Sim", "Sim3", "Rift", "CStats", "Kit3", "Champs3", "G"] as const;

export const install = (env: Dict) => {
  const { Sim, Sim3, Rift, CStats, Kit3, Champs3, G } = env;
  (() => {
    if (typeof Kit3 === 'undefined') return;
    const K = Kit3, D = (a: MatchPlayer, b: MatchPlayer) => Sim.dist(a.pos, b.pos), L = (a: MatchPlayer, x: number, y: number) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));

    // 아지르: 병사(W, 2개 충전 · 10초)가 평타를 대신 · Q 병사 돌진 · E 병사에게 날아감 + 보호막 · R 병사 벽 (셔플: 아군 쪽으로 밀기)
    const sold = (a: MatchPlayer, t: number) => K.st(a).units.filter((u: any) => u.name === 'sold' && u.until > t);
    K.def('Azir', {
      P: {
        // 병사 찌르기: 대상이 병사 둘레(2.6)에 있고 아지르가 병사 가까이(6)면 평타 대신 병사가 마법 피해 (두 번째 병사는 25%)
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const S = sold(a, K.t(g)).filter((u: any) => Sim.dist(u.pos, v.pos) < 2.6 && Sim.dist(u.pos, a.pos) < 6.5); if (!S.length) return;
          const d = K.amt(a, 'W', v); if (!d) return;
          ctx.r = { p: 0, m: (d.m || 0) * (1 + .25 * Math.min(1, S.length - 1)), t: 0 };
        },
      },
      W: { shape: 'point', r: 525, hit: 'sure', kind: 'self', ammo: { n: 2, re: [10, 9, 8, 7, 6] }, gapA: .5, fx: [],
        self: [{ call(g: Game, c: any) { const tg = c.tg, a = c.a, dx = tg.pos[0] - a.pos[0], dy = tg.pos[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, d = Math.min(3.5, Math.max(1, Lh - 1.5));
          K.summon(g, a, { name: 'sold', dur: 10, follow: false, max: 3 }, c); K.st(a).units.slice(-1)[0].pos = Sim.clampP([a.pos[0] + dx / Lh * d, a.pos[1] + dy / Lh * d]); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const t = K.t(g), S = sold(a, t), tg = foes.filter((q: MatchPlayer) => D(q, a) < 3.5 + 2.6 + 1).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0]; if (!tg) return null;
          if (S.filter((u: any) => Sim.dist(u.pos, tg.pos) < 2.6).length >= 2) return null;
          return { v: S.length ? .2 : .35, tg, to: [...tg.pos] };
        } },
      // Q 사막의 진격: 병사들이 지점으로 돌진하며 지나는 적에게 피해 · 둔화
      Q: { shape: 'line', r: 740, w: 140, hit: 'sure', need: (a: MatchPlayer) => sold(a, K.t(K.g)).length > 0,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const S = sold(a, K.t(K.g)); return foes.filter((q: MatchPlayer) => S.some((u: any) => Sim3.seg(u.pos, to, q.pos) < 1.3)); },
        fx: [{ dmg: 'Q' }, { slow: .25, dur: 1 }],
        after: [{ call(g: Game, c: any) { sold(c.a, K.t(g)).forEach((u: any, i: number) => { u.pos = Sim.clampP([c.to[0] + i * .6 - .3, c.to[1]]); }); } }] },
      // E 바람의 신: 가장 가까운 병사에게 날아가 보호막 · 처음 맞은 챔피언에게 피해 (도주 · 셔플 진입)
      E: { shape: 'target', r: 1100, hit: 'sure', kind: 'dash', need: (a: MatchPlayer) => sold(a, K.t(K.g)).length > 0,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer) { const S = sold(a, K.t(K.g)); return S.some((u: any) => Sim.dist(u.pos, tg.pos) < 2.2) ? [tg] : []; },
        self: [{ shield: { b: [70, 110, 150, 190, 230], r: [[[70, 70, 70, 70, 70], 'ap']] }, dur: 1.5 },
          { call(g: Game, c: any) { const u = sold(c.a, K.t(g)).sort((x: any, y: any) => Sim.dist(x.pos, c.to) - Sim.dist(y.pos, c.to))[0]; if (u) Sim3.move(g, c.a, u.pos); } }],
        fx: [{ dmg: 'E' }],
        use: ['escape', 'finish'] },
      // R 황제의 분열: 병사 벽이 밀어낸다. 방향은 상황 따라 (셔플: 아군 쪽 · 자기 보호 · 딜러 보호 — Sim3.azirDir)
      //  셔플: E가 준비돼 있고 병사가 상대 딜러 뒤에 있으면 먼저 병사로 날아가 뒤에서 민다
      R: { shape: 'self', rad: 375, hit: 'sure', kind: 'init',
        self: [{ call(g: Game, c: any) {
          const a = c.a, tg = c.tg, t = K.t(g), E = Sim3.kit(a).find((s: any) => s.key === 'E');
          if (!tg || !E || !K.ready(g, a, E) || !Sim.isCarry(tg)) return;
          const al = Sim.alive(g, a.side).filter((x: MatchPlayer) => x !== a && D(x, a) < 12); if (!al.length) return;
          const cx = al.reduce((s: number, x: MatchPlayer) => s + x.pos[0], 0) / al.length, cy = al.reduce((s: number, x: MatchPlayer) => s + x.pos[1], 0) / al.length, dx = tg.pos[0] - cx, dy = tg.pos[1] - cy, Lh = DMath.hypot(dx, dy) || 1;
          const behind = Sim.clampP([tg.pos[0] + dx / Lh * 1.2, tg.pos[1] + dy / Lh * 1.2]);
          if (Sim.dist(behind, a.pos) > 1100 / 150 + 1 || Rift.wall(behind)) return;
          Sim3.move(g, a, behind); a.cd2.E = t + K.cdOf(a, E); c.shuffle = 1;
        } }],
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return foes.filter((q: MatchPlayer) => D(q, a) < 3.3 || Sim.dist(q.pos, tg.pos) < 1); },
        fx: [{ dmg: 'R' }, { call(g: Game, c: any, q: MatchPlayer) { const m = c.shuffle ? { dir: 'ally' } : Sim3.azirDir(g, c.a, q); K.push(g, c.a, q, { dir: m.dir, from: m.from, d: 3.5, up: .5 }, c); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return Sim.isCarry(tg) ? .1 : 0; } },
    });

    // 애니비아: 패시브 알(부활) · Q 지나가며 피해 + 터뜨려 기절 · W 얼음벽 · E 냉기 대상 2배 · R 토글 폭풍(마나 · 점점 커짐)
    const chilled = (q: MatchPlayer, a: MatchPlayer, t: number) => !!q.k3 && K.live(q, t).some((x: any) => x.type === 'ms' && x.v < 0 && x.src === a);
    K.def('Anivia', {
      dm: { R: { t: 'm', b: [30, 45, 60], r: [[[12.5, 12.5, 12.5], 'ap']] } },   // 0.5초마다 (다 커지면 3배)
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).egg = -999; },
        // 부활: 240초마다 한 번. 알(6초)이 버티면 알 체력으로 — 싸움 한가운데선 자주 깨진다(근처 적 수로 확률)
        tick(g: Game, a: MatchPlayer) { const k = K.st(a), t = K.t(g); if (t - k.egg > 240 && !K.is(a, 'revive', t)) K.add(g, a, 'revive', .35, 9999, a, { id: 'egg' }); },
        // 부활이 쓰이는 순간 (엔진 kit3.js deal): 재사용 대기는 알이 깨져도 시작. 근처 적이 많으면 알이 깨져 그대로 죽는다
        revive(g: Game, v: MatchPlayer, rv: any) {
          if (rv.id !== 'egg') return true;   // 다른 챔피언이 걸어 준 부활(레나타 W · 질리언 R)은 건드리지 않는다
          K.st(v).egg = K.t(g);
          const n = g.pl.filter((q) => q.side !== v.side && !q.dead && D(q, v) < 5).length;
          return !(g.r() < Math.min(.85, n * .22));
        },
      },
      Q: { shape: 'line', r: 1075, w: 220, spd: 950,
        fx: [{ dmg: 'Q', x: .45 }, { slow: .4, dur: 1.5 }, { cc: 'stun', dur: 1.25 }, { dmg: 'Q', x: .55 }] },
      // W 결정화: 쫓아오는 적 · 우리 딜러를 무는 적 앞에 벽
      W: { shape: 'point', r: 1000, hit: 'sure', kind: 'self', fx: [],
        self: [{ wall: { len: 4, dur: 5 } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) { const th = foes.find((q: MatchPlayer) => (q.kind === 'dive' || q.kind === 'bruiser') && us.some((x: MatchPlayer) => Sim.isCarry(x) && Sim.dist(x.pos, q.pos) < 4)); return th ? { v: .3, tg: th, to: [...th.pos] } : null; } },
      E: { shape: 'target', r: 600, spd: 1600, hit: 'sure', fx: [{ dmg: 'E', xf: (g: Game, c: any, q: MatchPlayer) => (chilled(q, c.a, K.t(g)) ? 2 : 1) }], bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return chilled(tg, a, K.t(g)) ? .1 : -.05; } },
      R: { shape: 'circle', r: 750, rad: 300, cd: [4, 4, 4], cdFix: 1, kind: 'atk',
        toggle: { rad: 400, at: 'to', every: .5, cost: 40, linger: 1.5, cdOff: 1, fx: [{ dmg: 'R', x: 1.8 }, { slow: .4, dur: .75 }] },
        fx: [{ dmg: 'R' }, { slow: .3, dur: .75 }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * 6; } },
    });

    // ---------- 아래: A 묶음 나머지 (2026-12-12) ----------
    const mhp = (q: MatchPlayer) => CStats.now(q).maxHP, T = (g: Game) => K.t(g);
    const rk = (a: MatchPlayer, k: string, arr: number[]) => arr[Math.min(arr.length, Sim3.rank(a, k)) - 1];
    const lv = (a: MatchPlayer, arr: number[], at: number[] = [1, 6, 11, 16]) => arr[Math.max(0, at.filter((x: number) => (a.lvl || 1) >= x).length - 1)];
    const bad = (a: MatchPlayer) => CStats.now(a).bonusAD, apw = (a: MatchPlayer) => CStats.now(a).ap;
    const bhp = (a: MatchPlayer) => { const A = CStats.now(a), b = CStats.of(a.c); return Math.max(0, A.maxHP - (b.hp + b.hpL * CStats.grow(a.lvl))); };
    const nearest = (a: MatchPlayer, foes: MatchPlayer[]) => foes.filter((q: MatchPlayer) => !q.dead).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0];
    // p에서 to 쪽으로 d만큼 (맵 단위)
    const along = (p: Pt, to: Pt, d: number) => { const dx = to[0] - p[0], dy = to[1] - p[1], Lh = DMath.hypot(dx, dy) || 1; return Sim.clampP([p[0] + dx / Lh * d, p[1] + dy / Lh * d]); };
    // 가장 가까운 적 반대쪽 (없으면 우리 본진 쪽) d만큼 떨어진 자리
    const awayPt = (a: MatchPlayer, foes: MatchPlayer[], d: number) => { const n = nearest(a, foes || []); if (!n) return Sim.toward(a.pos, a.side, d); const dx = a.pos[0] - n.pos[0], dy = a.pos[1] - n.pos[1], Lh = DMath.hypot(dx, dy) || 1; const p = Sim.clampP([a.pos[0] + dx / Lh * d, a.pos[1] + dy / Lh * d]); return Rift.wall(p) ? Sim.toward(a.pos, a.side, d) : p; };
    const hop = (g: Game, a: MatchPlayer, to: number[], d: number) => { if (K.canAct(a, T(g), 'dash')) Sim3.moveToward(g, a, to, Math.min(d, Sim.dist(a.pos, to))); };
    const threat = (a: MatchPlayer, foes: MatchPlayer[], r: number = 4) => foes.filter((q: MatchPlayer) => !q.dead && D(q, a) < r).length;
    const fleeW = (g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], d: number, v: number = .35) => ((a.hp < .3 || a.fled === f.id) && threat(a, foes, 5) ? { v, tg: a, to: awayPt(a, foes, d) } : null);
    const lineFoes = (a: MatchPlayer, to: number[], r: number, w: number, foes: MatchPlayer[]) => { const end = along(a.pos, to as Pt, r / 150); return foes.filter((q: MatchPlayer) => Sim3.seg(a.pos, end, q.pos) < w / 300 + .8).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a)); };
    const fightOf = (g: Game, p: MatchPlayer) => g.fights.find((f) => f.mem.has(p));

    // ===== 아트록스: 패시브 강화 평타(최대 체력 %) · Q 3단(뒤로 갈수록 강함, 끝부분 스윗스팟 70% + 띄움) · W 사슬(1.5초 버티면 한 번 더 + 끌어옴) · E 돌진 + 피해 비례 회복 · R 공격력 · 회복 증가(처치 시 연장)
    const aaR = (a: MatchPlayer, t: number) => K.is(a, 'aaR', t);
    const aaHeal = (a: MatchPlayer, t: number) => 1 + (aaR(a, t) ? rk(a, 'R', [.5, .75, 1]) : 0)!;
    // 스윗스팟: 단계마다 칼끝 자리(거리)에 있으면 확정, 아니면 선수 기량으로 맞춘다 (엔진 한계: 싸움 안에서 조준 · 미세 거리 조절이 없어 칼끝 맞히기는 선수 기량 확률)
    const aaSweet = (g: Game, c: any, q: MatchPlayer, i: number) => {
      const d = D(q, c.a) * 150;
      const zone = i === 0 ? d >= 420 : i === 1 ? d >= 330 : Math.abs(d - 200) <= 180;
      return zone || g.r() < .3 + Sim3.A(c.a, 'mechanics') * .15 + (Sim3.mz ? (Sim3.mz(c.a) - .5) * .2 : 0);
    };
    const aaQ = (i: number) => [
      { call(g: Game, c: any, q: MatchPlayer) { (c.sw ||= new Set()); if (aaSweet(g, c, q, i)) { c.sw.add(q); c.sweet = 1; } } },
      { dmg: 'Q', xf: (g: Game, c: any, q: MatchPlayer) => [1, 1.25, 1.5][i]! * (c.sw && c.sw.has(q) ? 1.7 : 1), est: [1, 1.25, 1.5][i]! * 1.35 },
      { cc: 'knockup', dur: .25, if: (g: Game, c: any, q: MatchPlayer) => !!(c.sw && c.sw.has(q)) },
    ];
    K.def('Aatrox', {
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).pAt = 0; },
        // 죽음을 품은 자세: 주기(22→10초)마다 평타가 대상 최대 체력 4~8% 추가 마법 피해 + 그만큼 회복. 평타 · 스킬로 챔피언을 맞히면 2초(스윗스팟 4초) 감소
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), t = T(g);
          if (t >= (k.pAt ?? 0)) { k.pAt = t + L(a, 22, 10); const b = mhp(v) * L(a, .04, .08); ctx.r.m += b; ctx.aaP = b; }
          else k.pAt -= 2;
        },
        after(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (ctx.aaP) Sim3.heal(g, a, Sim3.frac(a, v, { m: ctx.aaP }) * mhp(v) * aaHeal(a, T(g))); },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[], ctx: any) { if (hits.length && sk.key !== 'R') K.st(a).pAt -= ctx.sweet ? 4 : 2; },
        // E 패시브: 챔피언에게 준 피해의 16% (+추가 체력 100당 1.1%) 회복 (지속 피해 제외). R 중에는 회복 증가
        deal(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (ctx.tag === 'dot' || !(ctx.fr > 0) || a.dead) return; Sim3.heal(g, a, ctx.fr * mhp(v) * (.16 + .011 * bhp(a) / 100) * aaHeal(a, T(g))); },
        // R 중 처치 관여: 지속 5초 연장(처음 길이까지) · 이동 속도 다시
        kill(g: Game, a: MatchPlayer) { const t = T(g); if (!aaR(a, t)) return; K.st(a).st.forEach((x: any) => { if (x.id && x.id.startsWith('aaR')) x.until = Math.min(t + 10, x.until + 5); }); K.add(g, a, 'ms', .4, 2, a, { id: 'aaRms' }); },
      },
      // Q 다르킨의 검: 3번까지 (사이 1초 · 4초 안에), 쿨은 마지막 뒤부터
      Q: { win: 4, gap: 1, ct: .5, stages: [
        { shape: 'line', r: 625, w: 180, fx: aaQ(0) },
        { shape: 'cone', r: 475, ang: 70, fx: aaQ(1) },
        { shape: 'circle', r: 200, rad: 300, fx: aaQ(2), after: [{ call(g: Game, c: any) { c.a.cd2.Q = T(g) + K.cdOf(c.a, c.sk); } }] },
      ] },
      // W 지옥사슬: 첫 대상 피해(절반) · 둔화, 1.5초 동안 그 자리 둘레를 못 벗어나면 같은 피해 한 번 더 + 가운데로 끌어온다
      W: { shape: 'line', r: 825, w: 160, spd: 1800, stop: 1, ct: .25,
        fx: [{ dmg: 'W', x: .5 }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -rk(c.a, 'W', [.25, .275, .3, .325, .35])!, 1.5, c.a, { id: 'aaW' }); K.st(q).aaW = [...q.pos]; } },
          { delay: 1.5, if: (g: Game, c: any, q: MatchPlayer) => !!(q.k3 && q.k3.aaW) && Sim.dist(q.pos, q.k3.aaW) < 2, call(g: Game, c: any, q: MatchPlayer) { K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'W', q), .5), c.f, 'skill:W'); Sim3.move(g, q, q.k3.aaW); K.add(g, q, 'pull', 1, .25, c.a); q.k3.aaW = null; } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'W', q)) * .3; } },
      // E 어둠의 돌진: 붙기 · 스윗스팟 거리 맞추기 · 도주. 평타 초기화
      E: { shape: 'point', r: 300, hit: 'sure', kind: 'dash', fx: [], use: ['fled'],
        self: [{ call(g: Game, c: any) { const a = c.a; if (c.tg && c.tg !== a) hop(g, a, c.tg.pos, Math.min(2, Math.max(0, D(c.tg, a) - 2.8))); else hop(g, a, c.to, 2); a.atkT = Math.max(a.atkT || 0, 1); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const esc = fleeW(g, f, a, foes, 2); if (esc) return esc;
          const n = nearest(a, foes); if (!n) return null; const d = D(n, a);
          const qOn = K.st(a).re.Q && K.st(a).re.Q.until > T(g);
          return d > a.rng + 1.2 && d < a.rng + 3.5 && (qOn || aaR(a, T(g)) || n.hp < .4) ? { v: .2, tg: n, to: [...n.pos] } : null;
        } },
      // R 세계의 종결자: 10초 공격력 20/30/40% · 회복 50/75/100% 증가 · 이동 속도(줄어듦)
      R: { shape: 'self', rad: 400, kind: 'self', hit: 'sure', fx: [],
        self: [{ buff: 'ad', v: (g: Game, c: any) => rk(c.a, 'R', [.2, .3, .4]), dur: 10, id: 'aaRad' }, { buff: 'aaR', v: 1, dur: 10, id: 'aaRon' }, { buff: 'ms', v: .4, dur: 3, id: 'aaRms' }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = threat(a, foes, a.rng + 2); if (!n) return null; return f.size >= 4 || a.hp < .6 || foes.some((q: MatchPlayer) => q.hp < .5 && D(q, a) < a.rng + 2) ? { v: .45 + n * .05, tg: a, to: [...a.pos] } : null; } },
    });

    // ===== 아리: 패시브 처치 회복 · Q 구슬(나갈 때 마법 · 돌아올 때 고정) · W 여우불 3개(같은 대상 두 번째부터 30%) · E 매혹 · R 3번 돌진(처치하면 재시전 늘어남)
    const ahLand = (a: MatchPlayer, tg: MatchPlayer) => { const d = D(tg, a); return d > 4 ? along(a.pos, tg.pos, Math.min(500 / 150, d - 3.3)) : d < 2.2 ? along(a.pos, [2 * a.pos[0] - tg.pos[0], 2 * a.pos[1] - tg.pos[1]], 500 / 150) : [...a.pos]; };
    const ahRst = {
      shape: 'circle', r: 500, rad: 600, hit: 'sure', kind: 'dash', use: ['fled'],
      hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const p = ahLand(a, tg); return foes.filter((q: MatchPlayer) => Sim.dist(q.pos, p) < 600 / 150 + .5).sort((x: MatchPlayer, y: MatchPlayer) => Sim.dist(x.pos, p) - Sim.dist(y.pos, p)).slice(0, 3); },
      self: [{ call(g: Game, c: any) { const a = c.a; if (!c.tg) return; if (c.tg === a) hop(g, a, c.to, 500 / 150); else { const p = ahLand(a, c.tg); if (Sim.dist(p, a.pos) > .2) hop(g, a, p, 500 / 150); } } }],
      fx: [{ dmg: 'R' }],
      after: [{ call(g: Game, c: any) { const k = K.st(c.a), t = T(g), r = k.re.R; if (!k.ahEnd || t > k.ahEnd) k.ahEnd = t + 15; if (r) r.until = Math.min(r.until, k.ahEnd); } }],
      when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { return fleeW(g, f, a, foes, 500 / 150, .5) || {}; },
    };
    K.def('Ahri', {
      dm: {
        Q1: { t: 'm', b: [40, 65, 90, 115, 140], r: [[[50, 50, 50, 50, 50], 'ap']] },
        Qt: { t: 't', b: [40, 65, 90, 115, 140], r: [[[50, 50, 50, 50, 50], 'ap']] },
        W1: { t: 'm', b: [40, 60, 80, 100, 120], r: [[[40, 40, 40, 40, 40], 'ap']] },
      },
      P: {
        // 정수 흡수: 미니언 · 몬스터를 잡을 때마다(CS 증가량) 1중첩 → 9중첩이면 소모해 35~95 (+주문력 20%) 회복
        init(g: Game, a: MatchPlayer) { const k = K.st(a); k.cs0 = a.cs || 0; k.ahS = 0; },
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), d = (a.cs || 0) - (k.cs0 ?? (a.cs || 0)); k.cs0 = a.cs || 0; if (!(d > 0)) return;
          k.ahS = (k.ahS || 0) + d;
          while (k.ahS >= 9) { k.ahS -= 9; Sim3.heal(g, a, L(a, 35, 95) + .2 * apw(a)); }
        },
        // 챔피언 처치 관여 시 회복. R 재시전 시간이 남아 있으면 10초 늘고, 다 썼으면 한 번 더
        kill(g: Game, a: MatchPlayer) {
          const t = T(g), k = K.st(a); Sim3.heal(g, a, L(a, 75, 165) + .3 * apw(a));
          if (!k.ahEnd || t > k.ahEnd) return;
          k.ahEnd = Math.min(t + 25, k.ahEnd + 10);
          const r = k.re.R;
          if (r) { r.until = k.ahEnd; r.t0 += 1e-4; }
          else k.re.R = { stage: 2, at: t - 1, until: k.ahEnd, t0: t - 1e-4 };
          const r2 = k.re.R, sk = Sim3.kit(a).find((s: any) => s.key === 'R');
          K.later(g, k.ahEnd + .02, () => { if (k.re.R === r2) { k.re.R = null; a.cd2.R = Math.max(a.cd2.R || 0, t + K.cdOf(a, sk) - 10); a.ultAt = Math.ceil(a.cd2.R); } });
        },
      },
      Q: { shape: 'line', r: 970, w: 200, spd: 1550, ct: .25,
        fx: [{ dmg: 'Q1' }, { call(g: Game, c: any) { c.qEnd ||= along(c.a.pos, c.to, 970 / 150); } },
          { dmg: 'Qt', delay: .5, est: .6, if: (g: Game, c: any, q: MatchPlayer) => !!c.qEnd && Sim3.seg(c.a.pos, c.qEnd, q.pos) < 200 / 300 + .8 }] },
      // W 여우불: 가까운 적 셋에게 하나씩, 적이 적으면 남은 불이 같은 대상에 (두 번째부터 30%). 매혹된 대상 먼저
      W: { shape: 'self', rad: 650, hit: 'sure',
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const t = T(K.g); return foes.filter((q: MatchPlayer) => D(q, a) < 650 / 150 + .8).sort((x: MatchPlayer, y: MatchPlayer) => (K.is(y, 'charm', t) - K.is(x, 'charm', t)) || D(x, a) - D(y, a)).slice(0, 3); },
        self: [{ buff: 'ms', v: .25, dur: 2 }],
        fx: [{ dmg: 'W1', est: 1.3, xf(g: Game, c: any, q: MatchPlayer) { const n = Math.min(3, c.hits.length), i = c.hits.indexOf(q), fl = n === 1 ? 3 : n === 2 ? (i === 0 ? 2 : 1) : 1; return 1 + .3 * (fl - 1); } }] },
      E: { shape: 'line', r: 975, w: 120, spd: 1550, stop: 1, ct: .25,
        fx: [{ dmg: 'E' }, { cc: 'charm', dur: 1, durF: (g: Game, c: any) => rk(c.a, 'E', [1.2, 1.35, 1.5, 1.65, 1.8]) }, { move: 'toward', d: .7 }] },
      R: { win: 15, gap: 1, stages: [ahRst, ahRst, ahRst] },
    });

    // ===== 아칼리: 기력 · 패시브 고리(스킬 적중 → 다음 평타 강화) · Q 부채꼴 · W 장막(안에서 행동하지 않으면 보이지 않음) · E 뒤로 표창 → 재시전 돌진 · R 2단(두 번째는 잃은 체력 비례)
    const akRing = (g: Game, a: MatchPlayer, id: number) => {
      const k = K.st(a), t = T(g); if (!id || k.ring !== id || k.ringOut || a.dead || t - k.ringAt > 4) return;
      const R = 500 / 150, d = Sim.dist(a.pos, k.ringC);
      if (d > R || (k.ringWalk && t >= k.ringWalk - 1e-6)) { k.ringOut = t; k.emp = { until: t + 4, key: 'P' }; if (k.ringZ) k.ringZ.until = t; K.clear(a, (x: any) => x.id === 'akRing'); return; }   // emp: 화면에 강화 평타 준비
      if (k.ringWalk || !K.canAct(a, t, 'mv') || (a.castUntil || 0) > t) return;
      const ms = Math.max(1, CStats.now(a).ms * Math.max(.1, 1 + K.sum(a, 'ms', t)) / 150), w = ((R - d) + Math.max(0, R - 2 * (a.rng || 1))) / ms;
      if (k.ringAt + 4 < t + w) return;   // 고리가 꺼지기 전에 못 나가면 그냥 싸운다
      k.ringWalk = t + w; K.add(g, a, 'disarm', 1, w, a, { id: 'akRing' });
    };
    K.def('Akali', {
      dm: {
        E1: { t: 'm', b: [21, 42, 63, 84, 105], r: [[[30, 30, 30, 30, 30], 'ad'], [[33, 33, 33, 33, 33], 'ap']] },
        E2: { t: 'm', b: [49, 98, 147, 196, 245], r: [[[70, 70, 70, 70, 70], 'ad'], [[77, 77, 77, 77, 77], 'ap']] },
        R2: { t: 'm', b: [70, 140, 210], r: [[[30, 30, 30], 'ap']] },
      },
      P: {
        // 암살자의 표식: 스킬로 챔피언을 맞히면 그 자리에 반지름 500 고리(4초). 고리 밖으로 나가면 다음 평타 사거리 2배 · 추가 마법 피해 35~182 (+추가 공격력 60% · 주문력 55%)
        //  나가는 길: 돌진(E · R)으로 이미 밖이면 바로. 아니면 걸어 나갔다 2배 사거리까지 돌아오는 시간(이동 속도로 계산) 동안 평타를 못 친다
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[], ctx: any) {
          const k = K.st(a), t = T(g); k.act = t;
          if (!hits.length || sk.key === 'W' || t < (k.ringLock || 0)) return;
          const id = t + Math.random() * 1e-6; k.ring = id; k.ringAt = t; k.ringC = [...hits[0]!.pos]; k.ringOut = 0; k.ringWalk = 0;
          K.add(g, a, 'ms', .4, 2, a, { id: 'akP' });
          K.zone(g, a, { rad: 500, dur: 4, every: .25, at: 'to', fx: [], look: 'ring', self: [{ call: (g2: Game) => akRing(g2, a, id) }] }, { ...ctx, key: 'P', to: [...k.ringC] }); k.ringZ = g.k3z[g.k3z.length - 1];   // 고리는 맞힌 자리에 (아칼리를 따라가지 않는다)
        },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(a), t = T(g); k.act = t; if (k.ringOut && t >= k.ringOut && t - k.ringOut < 4) { k.ring = 0; k.ringOut = 0; k.emp = null; k.ringLock = t + 4; ctx.r.m += L(a, 35, 182) + .6 * ctx.A.bonusAD + .55 * ctx.A.ap; } },
      },
      Q: { shape: 'cone', r: 500, ang: 45, ct: .2, fx: [{ dmg: 'Q' }, { slow: .5, dur: .5, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) * 150 > 330 }] },
      // W 황혼의 장막: 기력 100 회복 · 이동 속도 · 장막 안에서 1초 넘게 평타 · 스킬을 안 하면 은신 (대상 지정 스킬 · 평타만 못 노린다, 범위 스킬은 맞는다)
      W: { shape: 'self', rad: 350, kind: 'self', hit: 'sure', fx: [], use: ['fled'],
        self: [{ call(g: Game, c: any) { const a = c.a; if (a.enMax) a.en = Math.min(a.enMax, (a.en || 0) + 100); /* 기력 최대(200)를 넘지 않는다 */ } }, { buff: 'ms', v: .4, dur: 2 },
          { call(g: Game, c: any) { K.zone(g, c.a, { rad: 350, dur: rk(c.a, 'W', [5, 5.5, 6, 6.5, 7]), every: 1, at: 'to', fx: [], look: 'smoke',
            self: [{ call(g2: Game, z: any) { const a = z.a, k = K.st(a), t = T(g2); if (Sim.dist(a.pos, z.to) < 350 / 150 + 1 && t - (k.act ?? -9) >= 1) K.add(g2, a, 'stealth', 1, 1.05, a, { id: 'akW' }); } }] }, { ...c, to: [...c.a.pos] }); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = threat(a, foes, a.rng + 1.5); if (!n) return null; return a.hp < .55 || (a.enMax && (a.en || 0) < 50) || (n >= 2 && a.hp < .8) || a.fled === f.id ? { v: .3, tg: a, to: [...a.pos] } : null; } },
      E: { win: 3, gap: .4, stages: [
        { shape: 'line', r: 825, w: 120, spd: 1800, stop: 1, ct: .25,
          self: [{ call(g: Game, c: any) { if (c.tg && c.tg !== c.a) hop(g, c.a, [2 * c.a.pos[0] - c.tg.pos[0], 2 * c.a.pos[1] - c.tg.pos[1]], 250 / 150); } }],
          fx: [{ dmg: 'E1' }, { mark: 'akE', n: 1, max: 1, dur: 3 }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'E2', q, 'E')) * .8; } },
        { shape: 'target', r: 3000, hit: 'sure', kind: 'dash',
          need: (a: MatchPlayer, g: Game) => g.pl.some((q) => q.side !== a.side && !q.dead && K.mark(q, 'akE', a)),
          hits: (a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) => foes.filter((q: MatchPlayer) => K.mark(q, 'akE', a)),
          self: [{ call(g: Game, c: any) { const q = (c.hits[0] || c.tg); if (q && q !== c.a) hop(g, c.a, q.pos, Math.max(0, D(q, c.a) - .8)); } }],
          fx: [{ dmg: 'E2' }, { call(g: Game, c: any, q: MatchPlayer) { K.takeMark(q, 'akE', c.a); } }] },
      ] },
      // R 무결처형: 대상 챔피언을 지나 넘어간다 · 2.5초 뒤 10초 안에 다시: 지나가며 잃은 체력 비례(최대 3배)
      R: { win: 10, gap: 2.5, stages: [
        { shape: 'target', r: 675, hit: 'sure', kind: 'dash',
          hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { if (D(tg, a) > 675 / 150 + 1.3) return []; const end = along(a.pos, tg.pos, D(tg, a) + 1); return foes.filter((q: MatchPlayer) => q === tg || Sim3.seg(a.pos, end, q.pos) < 1); },
          self: [{ dash: 'behind' }], fx: [{ dmg: 'R' }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R2', q, 'R')) * (1 + 2 * Math.min(1, (1 - q.hp + .3) / .7)) * .7; },   // 두 번째 몫
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (Sim.isCarry(tg) ? .06 : 0) + (tg.hp < .6 ? .08 : 0); } },
        { shape: 'line', r: 800, w: 120, hit: 'sure', kind: 'dash', use: ['fled'],
          hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { if (D(tg, a) > 800 / 150 + 1) return []; const end = along(a.pos, tg.pos, 800 / 150); return foes.filter((q: MatchPlayer) => Sim3.seg(a.pos, end, q.pos) < 1); },
          self: [{ call(g: Game, c: any) { if (c.tg === c.a) hop(g, c.a, c.to, 800 / 150); else if (c.tg) hop(g, c.a, along(c.a.pos, c.tg.pos, Math.min(800 / 150, D(c.tg, c.a) + 1)), 800 / 150); } }],
          fx: [{ dmg: 'R2', xf: (g: Game, c: any, q: MatchPlayer) => 1 + 2 * Math.min(1, (1 - q.hp) / .7) }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R2', q, 'R')) * 2 * Math.min(1, (1 - q.hp) / .7); },
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { return fleeW(g, f, a, foes, 800 / 150, .5) || {}; } },
      ] },
    });

    // ===== 아크샨: 평타 두 발(두 번째 50%) · 3중첩 추가 마법 피해 + 보호막 · Q 부메랑(왕복) · W 위장(악당 처치 시 아군 부활) · E 벽 그네(쏘며 돌기 → 뛰어내림) · R 정조준 채널 → 잃은 체력 비례 탄환
    const akDirty = (g: Game, a: any, v: any, n: any) => {
      const k = K.st(a), t = T(g);
      for (let i = 0; i < n && !v.dead; i++) {
        if (K.addMark(g, a, v, 'akP', 1, 3, 5) < 3) continue;
        K.takeMark(v, 'akP', a);
        K.hurt(g, a, v, { m: lv(a, [15, 40, 80, 150])! + .6 * apw(a) }, fightOf(g, v), 'skill:P');
        if (t >= (k.akSh || 0)) { k.akSh = t + 8; Sim3.addShield(g, a, (L(a, 40, 280) + .35 * bad(a)) / mhp(a), 2); }
      }
    };
    // 그네 고리: 750 안 가장 가까운 벽(지형 · 스킬 벽)
    const akAnchor = (g: Game, a: any) => { for (const r of [2, 4, 750 / 150]) { const w = K.wallNear(g, a.pos, r); if (w) return w; } return null; };
    // 그네: 고리를 중심으로 원을 그리며 돈다 (0.25초마다 이동 속도만큼 호를 따라, 대상에게 가까워지는 쪽으로). 벽에 부딪히면 그 자리
    const akSwing = (g: Game, a: any, c: any) => {
      const s = K.st(a).akE; if (!s || !K.canAct(a, T(g), 'dash')) return;
      const th = DMath.atan2(a.pos[1] - s.c[1], a.pos[0] - s.c[0]), dth = CStats.now(a).ms / 150 * Sim3.DT / s.r;
      const at = (x: any) => Sim.clampP([s.c[0] + DMath.cos(th + x) * s.r, s.c[1] + DMath.sin(th + x) * s.r]);
      if (!s.dir) { const n = c.tg && c.tg !== a && !c.tg.dead ? c.tg : nearest(a, c.foes || []); s.dir = !n || Sim.dist(at(dth), n.pos) <= Sim.dist(at(-dth), n.pos) ? 1 : -1; }
      const p = at(s.dir * dth); if (!K.isWall(g, p)) Sim3.move(g, a, p);
    };
    const akShot = (g: Game, a: any, foes: any, x: any = 1) => {
      const A = CStats.now(a), v = foes.filter((q: any) => !q.dead && D(q, a) < 800 / 150 + 1 && !K.untargetable(q, T(g))).sort((p: any, q: any) => (K.mark(q, 'akP', a) - K.mark(p, 'akP', a)) || D(p, a) - D(q, a))[0]; if (!v) return;
      const bas = Math.max(0, A.as / (CStats.of(a.c).as || .638) - 1);
      K.hurt(g, a, v, K.scale(K.amt(a, 'E1', v, 'E'), x * (1 + .3 * bas) * (1 + A.crit * A.critX * .5)), fightOf(g, v), 'skill:E');
      akDirty(g, a, v, 1);
    };
    K.def('Akshan', {
      dm: {
        E1: { t: 'p', b: [15, 30, 45, 60, 75], r: [[[15, 15, 15, 15, 15], 'ad']] },
        R1: { t: 'p', b: [25, 35, 45], r: [[[15, 15, 15], 'ad']] },   // 탄환 한 발 최소 (잃은 체력에 따라 최대 3배)
      },
      P: {
        // 비열한 싸움: 평타 뒤 두 번째 발(공격력 50%, 치명타 적용). 두 발 모두 중첩
        hit(g: Game, a: any, v: any, ctx: any) { ctx.r.p += ctx.A.ad * .5 * (ctx.crit ? 1 + ctx.A.critX : 1); },
        after(g: Game, a: any, v: any) { akDirty(g, a, v, 2); },
        cast(g: Game, a: any, sk: any, hits: any) { if (sk.key === 'Q') hits.forEach((q: any) => akDirty(g, a, q, 1)); },
        // 악당: 우리 챔피언을 죽인 적(60초 안)을 처치하면 그가 죽인 아군이 1초 뒤 부활 · 처치 관여 시 E 재사용 대기 0.5초로
        kill(g: Game, a: any, v: any) {
          const t = T(g);
          g.kills.filter((x: any) => x.k === v && x.v.side === a.side && g.t - x.t <= 60 && x.v.dead && x.v !== a).forEach((x: any) => { x.v.dead = Math.min(x.v.dead, g.t + 1); (g.akRev ||= []).push({ t: g.t, p: x.v }); });
          if ((a.cd2.E || 0) > t + .5) a.cd2.E = t + .5;
        },
      },
      Q: { shape: 'line', r: 850, w: 120, spd: 1500, ct: .25,
        fx: [{ dmg: 'Q', x: .5 }, { call(g: Game, c: any) { c.qEnd ||= along(c.a.pos, c.to, 850 / 150 + .8); } },
          { dmg: 'Q', x: .5, delay: .6, est: .6, if: (g: Game, c: any, q: any) => !!c.qEnd && Sim3.seg(c.a.pos, c.qEnd, q.pos) < 120 / 300 + .8 }],
        after: [{ buff: 'ms', v: .2, dur: 1, if: (g: Game, c: any) => c.hits.length > 0 }] },
      // W 탈선: 이동 속도 · 주변에 적이 없으면 잠깐 보이지 않음 (도주 · 추격)
      W: { shape: 'self', kind: 'self', hit: 'sure', fx: [], use: ['fled'],
        self: [{ buff: 'ms', v: (g: Game, c: any) => rk(c.a, 'W', [80, 90, 100, 110, 120])! / 330, dur: 2 },
          { call(g: Game, c: any) { if (!c.foes.some((q: any) => !q.dead && D(q, c.a) < 2.5)) K.add(g, c.a, 'stealth', 1, 1, c.a, { id: 'akW' }); } }],
        when(g: Game, f: any, a: any, foes: any) { const esc = fleeW(g, f, a, foes, 0, .3); if (esc) return { ...esc, to: [...a.pos] }; const run = foes.find((q: any) => q.fled === f.id && q.hp < .35 && D(q, a) > a.rng + .5 && D(q, a) < 12); return run ? { v: .2, tg: a, to: [...a.pos] } : null; } },
      // E 영웅의 그네: 750 안 벽에 고리를 걸고(벽 없으면 못 씀) 그 벽을 중심으로 돌며 0.25초마다 가까운 적에게 사격 → 뛰어내림 + 마지막 한 발
      E: { win: 2.6, gap: 1.5, stages: [
        { shape: 'self', rad: 800, hit: 'sure', need: (a: any, g: Game) => !!akAnchor(g || K.g, a), chan: 1.5, every: .25, fx: [],
          self: [{ call(g: Game, c: any) { const a = c.a, w = akAnchor(g, a); K.st(a).akE = w ? { c: w, r: Math.max(1, Sim.dist(a.pos, w)), dir: 0 } : null; } }],
          tick: [{ call(g: Game, c: any) { const k = K.st(c.a), t = T(g); if (k.eShot === t) return; k.eShot = t; akSwing(g, c.a, c); akShot(g, c.a, c.foes); } }],
          dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'E1', q, 'E')) * 5; } },
        { shape: 'self', kind: 'dash', hit: 'sure', fx: [], use: ['fled'],
          self: [{ call(g: Game, c: any) { if (c.tg === c.a) hop(g, c.a, c.to, 3); else if (c.tg) hop(g, c.a, c.tg.pos, Math.max(0, D(c.tg, c.a) - c.a.rng * .8)); } }],
          after: [{ call(g: Game, c: any) { akShot(g, c.a, c.foes); } }],
          when(g: Game, f: any, a: any, foes: any) { const esc = fleeW(g, f, a, foes, 3, .3); if (esc) return esc; const n = nearest(a, foes); return n ? { v: .2, tg: n, to: [...n.pos] } : { v: .1, tg: a, to: Sim.toward(a.pos, a.side, 2) }; } },
      ] },
      // R 응징: 대상을 2.5초 정조준(움직일 수 있음 · 평타 · 스킬 못 함) → 5/6/7발. 한 발마다 잃은 체력 비례 최대 3배 · 치명타 확률 반영
      R: { shape: 'target', r: 2500, hit: 'sure', chan: 2.5, follow: false, tick: [],
        end: [{ call(g: Game, c: any) {
          const a = c.a, v = c.tg, A = CStats.now(a); if (!v || v.dead || D(v, a) > 2500 / 150 + 2) return;
          for (let i = 0; i < rk(a, 'R', [5, 6, 7])! && !v.dead; i++) { K.hurt(g, a, v, K.scale(K.amt(a, 'R1', v, 'R'), (1 + 2 * Math.min(1, (1 - v.hp) / .75)) * (1 + .5 * A.crit)), fightOf(g, v) || c.f, 'skill:R'); akDirty(g, a, v, 1); }
        } }],
        dmgEst(g: Game, a: any, q: any) { const one = Sim3.frac(a, q, K.amt(a, 'R1', q, 'R')); return one * rk(a, 'R', [5, 6, 7])! * (1 + 2 * Math.min(1, (1 - q.hp + .15) / .75)) * .85; },
        bonus(g: Game, a: any, tg: any) { return (Sim.isCarry(tg) ? .06 : 0) + (tg.hp < .6 ? .1 : 0); } },
    });

    // ===== 알리스타: 패시브 승리의 포효(7중첩 회복) · Q 띄우기 · W 박치기(멀리 날림 · Q가 있으면 WQ 연계) · E 짓밟기(5중첩 → 다음 평타 기절) · R 해제 + 받는 피해 감소
    const alQ = (a: MatchPlayer) => Sim3.kit(a).find((s: any) => s.key === 'Q');
    const alRoar = (g: Game, a: MatchPlayer, n: number) => { const k = K.st(a), t = T(g); k.roar = (k.roar || 0) + n; if (k.roar >= 7 && t >= (k.roarAt || 0)) { k.roar = 0; k.roarAt = t + 3; const A = CStats.now(a); Sim3.heal(g, a, A.maxHP * .05); Sim.alive(g, a.side).filter((x: MatchPlayer) => x !== a && D(x, a) < 1000 / 150).forEach((x: MatchPlayer) => Sim3.heal(g, x, A.maxHP * .07)); } };
    const alStomp = (n: number) => ({ call(g: Game, c: any) { const k = K.st(c.a), t = T(g); if (k.eT === t || t > (k.eEnd || 0)) return; k.eT = t; k.eN = (k.eN || 0) + n; if (k.eN >= 5 && !k.eRdy) k.eRdy = t + 6; } });
    const alR = (g: Game, a: MatchPlayer) => {   // R 불굴의 의지: 상태이상 해제 + 7초 받는 피해 감소
      const t = T(g);
      K.clear(a, (x: any) => (K.CCT[x.type] || (x.type === 'ms' && x.v < 0)) && x.src && x.src.side !== a.side); a.cc = Math.min(a.cc || 0, t); a.slow = 0;
      K.add(g, a, 'dr', rk(a, 'R', [.55, .65, .75]), 7, a, { id: 'alR' });
    };
    K.def('Alistar', {
      P: {
        // 상태이상을 건 챔피언마다 1 · 근처 챔피언이 죽으면 7 · 근처에서 적 미니언 · 몬스터가 죽으면 1 (나와 근처 아군의 CS 증가량) → 7이면 나 5% · 근처 아군 7%(알리스타 최대 체력) 회복
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if (sk.key !== 'E' && sk.key !== 'R' && hits.length) alRoar(g, a, hits.length); },
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), t = T(g), ks = g.kills || [];
          for (let i = k.kI ?? ks.length; i < ks.length; i++) if (Sim.dist(ks[i].at, a.pos) < 1000 / 150) alRoar(g, a, 7);
          k.kI = ks.length;
          const cs = k.cs || (k.cs = new Map()); let dn = 0;
          Sim.alive(g, a.side).forEach((x: MatchPlayer) => { const c0 = cs.get(x), c1 = x.cs || 0; cs.set(x, c1); if (c0 != null && c1 > c0 && D(x, a) < 1000 / 150) dn += c1 - c0; });
          if (dn > 0) { k.mnN = (k.mnN || 0) + dn; const n = Math.floor(k.mnN); if (n) { k.mnN -= n; alRoar(g, a, n); } }
          // 단단히 묶이면 R로 풀어낸다 (런타임은 묶인 동안 스킬을 막아서 여기서)
          const R = Sim3.kit(a).find((s: any) => s.key === 'R'), f = fightOf(g, a);
          if (f && R && (a.cc || 0) > t + .4 && a.lvl >= 6 && (a.cd2.R || 0) <= t && (!a.mpMax || a.mpCur >= CStats.cost(a, 'R')) && (a.hp < .8 || f.size >= 4 || (a.cc || 0) > t + 1)) {
            const foes = g.pl.filter((q) => q.side !== a.side && !q.dead && f.mem.has(q)), us = g.pl.filter((q) => q.side === a.side && !q.dead && f.mem.has(q));
            K.cast(g, f, a, { s: R, tg: a, to: [...a.pos], hits: [] }, foes, us);
          }
        },
        // E 5중첩: 다음 평타가 추가 마법 피해 + 1초 기절, 짓밟기 끝
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(a), t = T(g); if (k.eRdy && k.eRdy > t) { k.eRdy = 0; k.eEnd = 0; ctx.r.m += L(a, 20, 275); K.add(g, v, 'stun', 1, 1, a); alRoar(g, a, 1); if (g.k3z) g.k3z.forEach((z: any) => { if (z.a === a && z.key === 'E') z.until = 0; }); } },
      },
      Q: { shape: 'self', rad: 375, hit: 'sure', ct: .25, fx: [{ dmg: 'Q' }, { cc: 'knockup', dur: 1 }] },
      W: { modes: {
        // 박치기만: 대상에게 돌진해 700 날리고 0.75초 기절 (딜러에게 붙은 적 떼어내기)
        solo: { shape: 'target', r: 650, hit: 'sure', use: ['peel'], self: [{ dash: 'target', gap: .8 }],
          fx: [{ dmg: 'W' }, { cc: 'knockback', dur: .5, d: 700 / 150 }, { cc: 'stun', dur: .75 }] },
        // WQ: 박치기 직후 Q로 날아가는 대상을 그 자리에서 띄운다 (Q 쿨 · 마나 같이)
        combo: { shape: 'target', r: 650, hit: 'sure', use: ['engage'], need: (a: MatchPlayer, g: Game) => { const q = alQ(a); return !!q && K.ready(g, a, q); },
          hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return D(tg, a) <= 650 / 150 + 1.3 ? foes.filter((q: MatchPlayer) => q === tg || D(q, tg) < 375 / 150 + .8) : []; },
          self: [{ dash: 'target', gap: .8 }],
          fx: [{ dmg: 'W', if: (g: Game, c: any, q: MatchPlayer) => q === c.tg }, { dmg: 'Q' }, { move: 'away', d: .7, if: (g: Game, c: any, q: MatchPlayer) => q === c.tg }, { cc: 'knockup', dur: 1 }],
          after: [{ call(g: Game, c: any) { const q = alQ(c.a); c.a.cd2.Q = T(g) + K.cdOf(c.a, q); Sim3.pay(c.a, 'Q'); K.st(c.a).last.Q = T(g); } }] },
      } },
      E: { shape: 'self', rad: 350, hit: 'sure',
        self: [{ call(g: Game, c: any) { const k = K.st(c.a); k.eN = 0; k.eRdy = 0; k.eEnd = T(g) + 5; } }],
        // 0.5초마다 짓밟기 (5초 동안 10번, 한 번에 E 피해의 10%) · 챔피언을 밟은 번마다 1중첩
        fx: [{ dmg: 'E', x: .1 }, alStomp(1)],
        after: [{ zone: { rad: 350, dur: 4.6, every: .5, first: .5, at: 'self', follow: 1, fx: [{ dmg: 'E', x: .1 }, alStomp(1)] } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'E', q)) * .5; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return .06 + .03 * hits.length; } },   // 짓밟기 5중첩 기절 몫
      R: { shape: 'self', kind: 'self', hit: 'sure', fx: [], self: [{ call: (g: Game, c: any) => alR(g, c.a) }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = threat(a, foes, 4); if (!n) return null; const inc = Sim3.incoming(g, a, foes); return a.hp < .55 || inc > .12 || (n >= 3 && a.hp < .8) ? { v: .5, tg: a, to: [...a.pos] } : null; } },
    });

    // ===== 암베사: 기력 · 패시브(스킬 뒤 짧은 돌진 + 다음 평타 강화) · Q 부채꼴(끝 2배) → 4초 안 내려찍기(첫 대상 2배) · W 막기(보호막 → 막으면 50% 강한 내려치기) · E 두 번 휘돌기 · R 순간이동 제압 + R 패시브(방관 · 스킬 피해 회복)
    const amHop = (g: Game, a: MatchPlayer, c: any) => {
      const tg = c.tg && c.tg !== a ? c.tg : nearest(a, c.foes || []);
      if (a.fled || !tg) { hop(g, a, Sim.toward(a.pos, a.side, 2), 350 / 150); return; }
      const d = D(tg, a); if (d > a.rng * .6) hop(g, a, tg.pos, Math.min(350 / 150, d - 1)); };
    const amSpin = (g: Game, a: MatchPlayer, c: any) => g.pl.filter((q) => q.side !== a.side && !q.dead && D(q, a) < 325 / 150 + .8 && !K.untargetable(q, T(g))).forEach((q) => { K.hurt(g, a, q, K.scale(K.amt(a, 'E', q), .5), fightOf(g, q) || c.f, 'skill:E'); K.add(g, q, 'ms', -.6, 1, a, { id: 'amE' }); });
    K.def('Ambessa', {
      dm: { Q2: { t: 'p', b: [25, 37.5, 50, 62.5, 75], r: [[[45, 45, 45, 45, 45], 'bad'], [[1, 1.5, 2, 2.5, 3], 'tmax', { bad: 2 }]] } },
      P: {
        fight(g: Game, a: MatchPlayer) { if (a.lvl >= 6) K.add(g, a, 'armPen', rk(a, 'R', [.1, .2, .3]), 60, a, { id: 'amR' }); },
        // 용사냥개의 발걸음: 스킬을 쓸 때마다 짧은 돌진 + 메다르다의 가르침 1중첩(최대 3)
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[], ctx: any) { if (sk.key === 'R') return; if (sk.key !== 'E') amHop(g, a, ctx); K.addStk(g, a, 'mx', 1, 3, 4); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (K.stk(a, 'mx') <= 0) return; K.addStk(g, a, 'mx', -1, 3, 4); ctx.r.p += L(a, 5, 30) + .3 * ctx.A.bonusAD; if (a.enMax) a.en = Math.min(a.enMax, (a.en || 0) + lv(a, [40, 55, 70], [1, 7, 13])); },
        // R 패시브: 스킬 피해(방어 뒤)의 10/12.5/15% 회복
        deal(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (a.lvl >= 6 && !a.dead && /^skill/.test(ctx.tag) && ctx.fr > 0) Sim3.heal(g, a, ctx.fr * mhp(v) * rk(a, 'R', [.1, .125, .15])!); },
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(v); if (k.wUntil > T(g) && src && src.side !== v.side && ctx.fr > 0 && v.sh && v.sh.v > 0) k.wHit = 1; },
      },
      Q: { win: 4, gap: .4, stages: [
        { shape: 'cone', r: 300, ang: 180, ct: .2,
          fx: [{ dmg: 'Q', xf: (g: Game, c: any, q: MatchPlayer) => (D(q, c.a) * 150 >= 190 ? 2 : 1), est: 1.5 }],
          after: [{ call(g: Game, c: any) { if (c.hits.length) return; const k = K.st(c.a); k.re.Q = null; c.a.cd2.Q = T(g) + K.cdOf(c.a, c.sk); } }] },
        { shape: 'line', r: 500, w: 160, ct: .2,
          hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return lineFoes(a, to, 500, 160, foes); },
          fx: [{ dmg: 'Q2', x: 2, first: .5 }] },
      ] },
      W: { shape: 'self', rad: 325, kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) { const a = c.a, k = K.st(a); Sim3.addShield(g, a, (L(a, 50, 320) + 1.5 * bad(a)) / mhp(a), 1.5); k.wUntil = T(g) + .5; k.wHit = 0; } }],
        after: [{ delay: .5, call(g: Game, c: any) { const a = c.a, x = K.st(a).wHit ? 1.5 : 1; g.pl.filter((q) => q.side !== a.side && !q.dead && D(q, a) < 325 / 150 + .8 && !K.untargetable(q, T(g))).forEach((q) => K.hurt(g, a, q, K.scale(K.amt(a, 'W', q), x), fightOf(g, q) || c.f, 'skill:W')); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = threat(a, foes, 325 / 150 + .8); if (!n) return null; return { v: .2 + n * .05 + (Sim3.incoming(g, a, foes) > .05 ? .1 : 0), tg: a, to: [...a.pos] }; } },
      // E 열상: 돌며 피해(절반) · 거의 멈추는 둔화, 돌진 뒤 한 번 더
      E: { shape: 'self', rad: 325, hit: 'sure', ct: .2,
        fx: [{ dmg: 'E', x: .5, est: 2 }, { slow: .6, dur: 1, id: 'amE' }],
        after: [{ call(g: Game, c: any) { amHop(g, c.a, c); } }, { delay: .25, call(g: Game, c: any) { amSpin(g, c.a, c); } }] },
      // R 공개 처형: 직선 위 가장 먼 챔피언 뒤로 순간이동해 0.75초 제압 → 피해 + 0.4초 기절
      R: { shape: 'line', r: 1250, w: 160, ct: .75,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const L2 = lineFoes(a, to, 1250, 160, foes); return L2.length ? [L2[L2.length - 1]] : []; },
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { const dx = q.pos[0] - c.a.pos[0], dy = q.pos[1] - c.a.pos[1], Lh = DMath.hypot(dx, dy) || 1; Sim3.move(g, c.a, [q.pos[0] + dx / Lh * .8, q.pos[1] + dy / Lh * .8]); } },
          { cc: 'suppress', dur: .75 }, { dmg: 'R', delay: .75 }, { cc: 'stun', dur: .4, delay: .75 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return Sim.isCarry(tg) ? .12 : 0; } },
    });

    // ===== 아무무: 패시브 저주(3초 · 받는 마법 피해의 10%만큼 고정 피해 더) · Q 붕대 2회 충전(기절 + 날아감) · W 절망 토글(최대 체력 %) · E 물리 피해 감소 + 짜증(맞으면 쿨 감소) · R 범위 기절
    const curse = (g: Game, a: MatchPlayer, q: MatchPlayer) => K.add(g, q, 'amuCurse', 1, 3, a, { id: 'amuCurse' });
    // 받는 피해 중 마법 몫: 스킬은 그 스킬 피해 종류(data의 t), 평타 · 소환수 · 지속 피해는 주는 쪽의 마법 비율
    const magicPart = (a: MatchPlayer, tag: string) => {
      const [k, key] = String(tag || '').split(':');
      if (k === 'skill' && key) { const d = K.data(a, key[0]) || K.data(a, key); if (d) return d.t === 'm' ? 1 : d.t === 'x' ? .5 : 0; }
      if (k === 'summoner') return 0;
      const A = CStats.now(a); return A ? Math.min(1, Math.max(0, A.magic || 0)) : 0;
    };
    if (typeof Sim3 !== 'undefined' && !Sim3.amuHook) {
      Sim3.amuHook = 1;
      Sim3.hook('take', (g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) => {
        if (!a || !v.k3 || a.side === v.side || !(ctx.fr > 0)) return;
        if (!K.live(v, T(g)).some((x: any) => x.type === 'amuCurse')) return;
        const m = magicPart(a, ctx.tag); if (m > 0) ctx.fr += ctx.fr * m * .1;
      });
    }
    K.def('Amumu', {
      dm: { W1: { t: 'm', b: [5, 5, 5, 5, 5], r: [[[.5, .625, .75, .875, 1], 'tmax', { ap: .25 }]] } },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer) { curse(g, a, v); },
        // E 패시브: 물리 피해(평타)를 회당 고정량만큼 덜 받는다(최대 절반) · 평타를 맞으면 E 재사용 대기 0.75초 감소
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) {
          if (ctx.tag !== 'auto' || !(ctx.fr > 0)) return;
          const A = CStats.now(v), b = CStats.of(v.c), G = CStats.grow(v.lvl), bres = Math.max(0, A.arm - (b.arm + b.armL * G)) + Math.max(0, A.mr - (b.mr + b.mrL * G));
          ctx.fr = Math.max(ctx.fr * .5, ctx.fr - (rk(v, 'E', [5, 7, 9, 11, 13])! + .03 * bres) / A.maxHP);
          if ((v.cd2.E || 0) > T(g)) v.cd2.E -= .75;
        },
      },
      Q: { shape: 'line', r: 1100, w: 160, spd: 2000, stop: 1, ct: .25, ammo: { n: 2, re: [16, 15.5, 15, 14.5, 14] }, gapA: 3,
        fx: [{ dmg: 'Q' }, { cc: 'stun', dur: 1 }, { call(g: Game, c: any, q: MatchPlayer) { if (K.canAct(c.a, T(g), 'dash')) Sim3.moveToward(g, c.a, q.pos, Math.max(0, D(q, c.a) - 1)); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { const n = g.pl.filter((q) => q.side === a.side && !q.dead && q !== a && Sim.dist(q.pos, tg.pos) < 8).length; return n ? .05 : -.08; } },
      W: { shape: 'self', rad: 350, kind: 'self', hit: 'sure', fx: [], cd: 1, cdFix: 1,
        toggle: { rad: 350, every: .5, cost: 8, linger: 1, cdOff: 1, fx: [{ dmg: 'W1' }, { call(g: Game, c: any, q: MatchPlayer) { if (K.is(q, 'amuCurse', T(g))) curse(g, c.a, q); } }] },
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { return foes.some((q: MatchPlayer) => D(q, a) < 350 / 150 + .8) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
      E: { shape: 'self', rad: 350, hit: 'sure', ct: .25, fx: [{ dmg: 'E' }] },
      R: { shape: 'self', rad: 550, hit: 'sure', ct: .25, use: ['engage'], fx: [{ dmg: 'R' }, { cc: 'stun', dur: 1.5 }, { call: (g: Game, c: any, q: MatchPlayer) => curse(g, c.a, q) }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return (hits.length - 1) * .08; } },
    });

    // ===== 애니: 패시브 방화광(4중첩 → 다음 Q · W · R 기절) · Q 처치하면 쿨 절반 · W 부채꼴 · E 보호막(때린 적에게 피해) · R 티버 소환(따라다니며 공격 · 불꽃)
    const anStun = (g: Game, a: MatchPlayer, hits: MatchPlayer[]) => hits.forEach((q: MatchPlayer) => K.add(g, q, 'stun', 1, lv(a, [1.25, 1.5, 1.75], [1, 6, 11]), a, { id: 'anP' }));
    const anB = (g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) => (K.stk(a, 'pyro') >= 4 ? .12 * hits.length + (Sim.isCarry(tg) ? .05 : 0) : 0);
    // 용암 방패 반사: 방패가 걸린 챔피언을 평타 · 스킬로 때린 적에게 (적마다 한 번, 다음 0.25초 틱에)
    if (typeof Sim3 !== 'undefined' && !Sim3.anEHook) {
      Sim3.anEHook = 1;
      Sim3.hook('take', (g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) => {
        if (!a || !v.k3 || a.side === v.side || a.dead || !/^(auto|skill)/.test(ctx.tag || '')) return;
        const t = T(g), b = K.live(v, t).find((x: any) => x.type === 'anE'); if (!b || !b.src || b.tags.got.has(a)) return;
        b.tags.got.add(a); const an = b.src;
        K.later(g, t, () => { if (!a.dead && !an.dead) K.hurt(g, an, a, K.amt(an, 'E', a), fightOf(g, a), 'skill:E'); });
      });
    }
    K.def('Annie', {
      dm: { Rt: { t: 'm', b: [20, 30, 40], r: [[[12, 12, 12], 'ap']] } },   // 티버 불꽃 오라 (초당)
      P: {
        init(g: Game, a: MatchPlayer) { K.addStk(g, a, 'pyro', 4, 4); },
        death(g: Game, a: MatchPlayer) { K.st(a).stk.pyro = { n: 4, until: 0 }; },   // 부활하면 4중첩
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) {
          if ('QWR'.includes(sk.key) && K.stk(a, 'pyro') >= 4 && (sk.key !== 'Q' || hits.length)) { anStun(g, a, hits); K.st(a).stk.pyro = { n: 0, until: 0 }; return; }
          if (sk.key !== 'Q' || hits.length) K.addStk(g, a, 'pyro', 1, 4);
        },
      },
      Q: { shape: 'target', r: 625, spd: 1400, hit: 'sure', ct: .25, fx: [{ dmg: 'Q' }],
        after: [{ call(g: Game, c: any) { if (!c.killed) return; const t = T(g); c.a.cd2.Q = t + (c.a.cd2.Q - t) / 2; if (c.a.mpMax) c.a.mpCur = Math.min(c.a.mpMax, c.a.mpCur + CStats.cost(c.a, 'Q')); } }],
        bonus: anB },
      W: { shape: 'cone', r: 600, ang: 50, ct: .25, fx: [{ dmg: 'W' }], bonus: anB },
      // E 용암 방패: 나 · 아군에게 보호막(3초) + 이동 속도. 그 사이 평타 · 스킬로 그 챔피언을 때린 적은 마법 피해 (적마다 한 번)
      E: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally',
        self: [{ shield: 'E', dur: 3, to: 'ally' }, { buff: 'ms', v: .3, dur: 1.5, to: 'ally' },
          { call(g: Game, c: any) { const al = K.who(g, c, 'ally')[0]; K.add(g, al, 'anE', 1, 3, c.a, { id: 'anE:' + c.a.side, tags: { got: new Set() } }); } }] },
      // R 티버: 떨어지는 자리 피해, 45초 동안 따라다니며 공격(50/75/100 + 주문력 15%) + 불꽃 오라(둘레 350에 초당 20/30/40 + 주문력 12%)
      R: { shape: 'circle', r: 600, rad: 250, ct: .25, fx: [{ dmg: 'R' }],
        after: [{ summon: { name: 'tibbers', at: 'to', dur: 45, follow: 1, max: 1, rng: 1.3, as: 1, fragile: .012,
          dmg: (a: MatchPlayer, A: any) => ({ m: rk(a, 'R', [50, 75, 100])! + .15 * A.ap }) } },
          { call(g: Game, c: any) { const u = K.st(c.a).units.filter((x: any) => x.name === 'tibbers').slice(-1)[0]; if (!u) return; const on = (g2: Game) => u.until > T(g2) && u.hp > 0;
            K.zone(g, c.a, { rad: 350, dur: 45, every: 1, first: 1, unit: u,   // 불꽃 오라: 티버 둘레 350 (티버를 따라감)
              fx: [{ dmg: 'Rt', rk: 'R', if: (g2: Game) => on(g2) }] }, c); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, { m: rk(a, 'R', [70, 105, 140])! + .27 * apw(a) }) * 3; },
        bonus: anB },
    });

    // ===== 아펠리오스: 무기 다섯(주무기 · 보조무기 · 대기 셋) · 월광 탄약 50(평타 1 · Q 10) → 다 쓰면 다음 무기 · Q는 주무기마다 다름(재사용 대기 따로) · W 무기 교체 · R 월광 포화(주무기 효과)
    //  C 칼리버(저격 · 표식 → 보조무기로 먼 거리 한 발) · S 세베룸(회복 · 연속 공격) · G 그라비툼(둔화 → Q 속박) · I 인페르눔(뒤로 퍼짐 · 부채꼴) · Cr 크레센덤(차크람 · 포탑)
    const AW = { C: '칼리버', S: '세베룸', G: '그라비툼', I: '인페르눔', Cr: '크레센덤' };
    const apw0 = (a: MatchPlayer) => { const k = K.st(a); return (k.aw ||= { main: 'C', off: 'S', q: ['G', 'I', 'Cr'], am: { C: 50, S: 50, G: 50, I: 50, Cr: 50 }, qcd: {}, ch: 0, chT: 0 }); };
    const apChak = (a: MatchPlayer, t: number) => { const w = apw0(a); if (t > w.chT) w.ch = 0; return w.ch; };
    const apUse = (g: Game, a: MatchPlayer, n: number) => {   // 월광 소모 → 바닥나면 대기 줄 끝으로, 다음 무기 조립(그 무기 Q 1.5초 대기)
      const w = apw0(a); w.am[w.main] -= n; if (w.am[w.main] > 0) return;
      const old = w.main; w.am[old] = 50; w.q.push(old); w.main = w.q.shift(); w.qcd[w.main] = Math.max(w.qcd[w.main] || 0, T(g) + 1.5);
      if (old === 'Cr') w.ch = 0;
    };
    // 무기 효과 (평타 · 스킬 공격 공통). ab: 스킬로 나간 공격 (세베룸 회복 증가)
    const apOn = (g: Game, a: MatchPlayer, v: MatchPlayer, wp: string, r: any, ab: boolean) => {
      const t = T(g), w = apw0(a);
      if (wp === 'S') Sim3.heal(g, a, Sim3.frac(a, v, r) * mhp(v) * (ab ? L(a, .05, .1775) : L(a, .02, .071)));
      if (wp === 'G') { K.add(g, v, 'ms', -.3, 2.5, a, { id: 'apG' }); K.add(g, v, 'grav', 1, 2.5, a, { id: 'apGrav' }); }
      if (wp === 'I') g.pl.filter((q) => q.side === v.side && q !== v && !q.dead && D(q, v) < 2.2 && !K.untargetable(q, t)).forEach((q) => K.hurt(g, a, q, K.scale(r, L(a, .75, 1)), fightOf(g, q), 'auto', { auto: true }));
      if (wp === 'Cr') { w.ch = Math.min(20, apChak(a, t) + 1); w.chT = t + 5; }
    };
    // 스킬로 나가는 한 발: 공격력 100% (치명타 기댓값) + 무기 효과
    const apShot = (g: Game, a: MatchPlayer, v: MatchPlayer, wp: string, x: number = 1, add: number = 0, tag: string = 'skill:Q') => {
      if (v.dead) return; const A = CStats.now(a), r = { p: (A.ad * x + add) * (1 + A.crit * A.critX) };
      K.hurt(g, a, v, r, fightOf(g, v), tag); apOn(g, a, v, wp, r, true);
    };
    const apCal = (g: Game, a: MatchPlayer, v: MatchPlayer) => {   // 칼리버 표식 터뜨리기: 보조무기로 한 발 + 표식마다 추가 피해
      const n = K.mark(v, 'apC', a), m = K.mark(v, 'apCR', a); if (!n && !m) return 0;
      K.takeMark(v, 'apC', a); K.takeMark(v, 'apCR', a);
      return n * (15 + .2 * bad(a)) + m * rk(a, 'R', [50, 80, 110])!;
    };
    const apQ = (wp: string, sp: any) => ({ lvl: 2, cd: .25, cdFix: 1, free: 1, ...sp,
      need: (a: MatchPlayer, g: Game) => apw0(a).main === wp && T(g) >= (apw0(a).qcd[wp] || 0) && (!sp.need || sp.need(a, g)),
      after: [...(sp.after || []), { call(g: Game, c: any) { const w = apw0(c.a), base = ({ C: [10, 8], S: [10, 8], G: [12, 10], I: [9, 6], Cr: [9, 6] } as Dict)[wp], A = CStats.now(c.a); w.qcd[wp] = T(g) + L(c.a, base[0], base[1]) * 100 / (100 + (A.ah || 0)); apUse(g, c.a, 10); } }] });
    K.def('Aphelios', {
      dm: { R: { t: 'p', b: [125, 175, 225], r: [[[20, 20, 20], 'bad'], [[100, 100, 100], 'ap']] } },
      P: {
        init(g: Game, a: MatchPlayer) { apw0(a); },
        // 무기의 달인: 스킬 레벨 대신 추가 공격력 · 공격 속도 · 물리 관통 (레벨마다 한 점씩 번갈아)
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a); if (k.apL === a.lvl) return; k.apL = a.lvl;
          const pts = Math.min(18, a.lvl - +(a.lvl >= 6) - +(a.lvl >= 11) - +(a.lvl >= 16)), n = (i: number) => Math.min(6, Math.floor((pts + 2 - i) / 3));
          K.add(g, a, 'adF', 5 * n(0), 1e6, a, { id: 'apAD' }); K.add(g, a, 'as', .09 * n(1), 1e6, a, { id: 'apAS' }); K.add(g, a, 'leth', 5.5 * n(2), 1e6, a, { id: 'apLe' });
        },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const w = apw0(a), t = T(g); let wp = w.main;
          const add = apCal(g, a, v); if (add) { wp = w.off === 'C' ? w.main : w.off; ctx.r.p += add; }
          if (wp === 'Cr') ctx.r.p += ctx.A.ad * 1.385 * apChak(a, t) / 20 * (ctx.crit ? 1 + ctx.A.critX : 1);
          ctx.apW = wp;
        },
        after(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { apOn(g, a, v, ctx.apW, ctx.r, false); apUse(g, a, 1); },
      },
      Q: { modes: {
        // 칼리버 Q 달빛탄: 첫 대상 물리 피해 + 표식 → 곧 보조무기로 먼 거리 한 발
        C: apQ('C', { shape: 'line', r: 1450, w: 120, spd: 1850, stop: 1, ct: .4,
          fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.hurt(g, c.a, q, { p: L(c.a, 70, 160) + L(c.a, .42, .6) * bad(c.a) + apw(c.a) }, c.f, 'skill:Q'); K.addMark(g, c.a, q, 'apC', 1, 9, 4.5); } },
            { delay: .5, call(g: Game, c: any, q: MatchPlayer) { const w = apw0(c.a), add = apCal(g, c.a, q); if (add) apShot(g, c.a, q, w.off === 'C' ? w.main : w.off, 1, add); } }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, { p: L(a, 70, 160) + L(a, .42, .6) * bad(a) + apw(a) + CStats.now(a).ad + 15 }); } }),
        // 세베룸 Q 맹공: 1.75초 동안 가까운 적에게 연속 공격(세베룸 · 보조무기 번갈아) · 이동 속도
        S: apQ('S', { shape: 'self', rad: 550, hit: 'sure', chan: 1.5, every: .25, fx: [], self: [{ buff: 'ms', v: .25, dur: 1.75 }, { call(g: Game, c: any) { K.st(c.a).onN = 0; } }],
          tick: [{ call(g: Game, c: any) {
            const a = c.a, k = K.st(a), t = T(g); if (k.onT === t) return; k.onT = t;
            const v = c.foes.filter((q: MatchPlayer) => !q.dead && D(q, a) < a.rng + .8 && !K.untargetable(q, t)).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0]; if (!v) return;
            const A = CStats.now(a), wp = (k.onN++ % 2) ? apw0(a).off : 'S', r = { p: (L(a, 10, 40) + L(a, .22, .4) * A.bonusAD) * (1 + A.crit * A.critX) };
            K.hurt(g, a, v, r, fightOf(g, v) || c.f, 'skill:Q'); apOn(g, a, v, wp, r, true);
          } }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { const A = CStats.now(a); return Sim3.frac(a, q, { p: (L(a, 10, 40) + L(a, .22, .4) * A.bonusAD) * (1 + A.crit * A.critX) }) * 6; } }),
        // 그라비툼 Q 속박의 일식: 그라비툼 둔화가 걸린 모든 적에게 마법 피해 + 1초 속박 (궁극기로 강화된 둔화면 1.35초)
        G: apQ('G', { shape: 'self', rad: 1800, hit: 'sure', ct: .3,
          hits: (a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) => foes.filter((q: MatchPlayer) => K.live(q, T(K.g)).some((x: any) => x.type === 'grav' && x.src === a)),
          fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.hurt(g, c.a, q, { m: L(c.a, 50, 140) + L(c.a, .32, .5) * bad(c.a) + .7 * apw(c.a) }, c.f, 'skill:Q'); } },
            { cc: 'root', dur: 1, durF: (g: Game, c: any, q: MatchPlayer) => (K.live(q, T(g)).some((x: any) => x.type === 'grav' && x.v > 1) ? 1.35 : 1) },
            { call(g: Game, c: any, q: MatchPlayer) { K.clear(q, (x: any) => x.type === 'grav' && x.src === c.a); } }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, { m: L(a, 50, 140) + L(a, .32, .5) * bad(a) + .7 * apw(a) }); } }),
        // 인페르눔 Q 황혼파: 부채꼴 물리 피해 → 맞은 적 모두에게 보조무기 한 발
        I: apQ('I', { shape: 'cone', r: 650, ang: 50, ct: .4,
          fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.hurt(g, c.a, q, { p: L(c.a, 25, 65) + L(c.a, .56, .8) * bad(c.a) + .7 * apw(c.a) }, c.f, 'skill:Q'); } },
            { delay: .25, call(g: Game, c: any, q: MatchPlayer) { apShot(g, c.a, q, apw0(c.a).off); } }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, { p: L(a, 25, 65) + L(a, .56, .8) * bad(a) + .7 * apw(a) + CStats.now(a).ad }); } }),
        // 크레센덤 Q 감시포탑: 보조무기로 쏘는 포탑 (아펠리오스 공속 · 치명타)
        Cr: apQ('Cr', { shape: 'point', r: 475, hit: 'sure', ct: .25, fx: [],
          self: [{ call(g: Game, c: any) { const tg = c.tg && c.tg !== c.a ? c.tg : nearest(c.a, c.foes); c.to = tg ? along(c.a.pos, tg.pos, Math.min(475 / 150, D(tg, c.a) - 1)) : [...c.a.pos]; } }],
          after: [{ summon: { name: 'sentry', at: 'to', dur: 4.5, follow: false, max: 2, rng: 3.2, fragile: .06,
            as: (a: MatchPlayer, A: any) => (typeof Champs3 !== 'undefined' && Champs3.as ? Champs3.as(a, A) : A.as),
            dmg: (a: MatchPlayer, A: any) => ({ p: (L(a, 35, 125) + L(a, .42, .6) * A.bonusAD + .5 * A.ap) * (1 + A.crit * A.critX) }),
            on: [{ call(g: Game, c: any, q: MatchPlayer) { const off = apw0(c.a).off; if (off !== 'Cr') apOn(g, c.a, q, off, { p: CStats.now(c.a).ad * .5 }, true); } }] } }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { const A = CStats.now(a); return Sim3.frac(a, q, { p: L(a, 35, 125) + L(a, .42, .6) * A.bonusAD }) * 3; } }),
      } },
      // W 위상 변화: 주무기 ↔ 보조무기 (주무기 Q가 돌고 보조무기 Q가 준비됐을 때 · 탄약이 바닥나기 직전)
      W: { shape: 'self', kind: 'self', hit: 'sure', cd: .8, cdFix: 1, free: 1, fx: [],
        self: [{ call(g: Game, c: any) { const w = apw0(c.a); [w.main, w.off] = [w.off, w.main]; c.a.atkT = Math.min(c.a.atkT || 0, .5); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const w = apw0(a), t = T(g); if (a.lvl < 2 || !foes.some((q: MatchPlayer) => D(q, a) < 10)) return null;
          const mainUp = t >= (w.qcd[w.main] || 0), offUp = t >= (w.qcd[w.off] || 0);
          if (!mainUp && offUp) return { v: .2, tg: a, to: [...a.pos] };
          if (w.off === 'G' && foes.some((q: MatchPlayer) => K.live(q, t).some((x: any) => x.type === 'grav' && x.src === a)) && offUp) return { v: .25, tg: a, to: [...a.pos] };
          return null;
        } },
      E: { off: 1 },   // 무기 대기열: 다음 무기 알림뿐 (효과 없음)
      // R 월광 포화: 첫 챔피언에 멈춰 둘레(300) 폭발 → 맞은 적마다 주무기 공격 한 발 + 무기 효과
      R: { shape: 'line', r: 1300, w: 160, spd: 1000, ct: .6,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const L2 = lineFoes(a, to, 1300, 160, foes); if (!L2.length) return []; const p = L2[0]; return foes.filter((q: MatchPlayer) => q === p || D(q, p!) < 300 / 150 + .6); },
        fx: [{ dmg: 'R' }, { call(g: Game, c: any, q: MatchPlayer) {
          const a = c.a, w = apw0(a), wp = w.main, A = CStats.now(a), n = c.hits.length;
          let add = 0;
          if (wp === 'C') K.addMark(g, a, q, 'apCR', 1, 3, 4.5);
          if (wp === 'S' && !c.apS) { c.apS = 1; Sim3.heal(g, a, rk(a, 'R', [250, 350, 450])); }
          if (wp === 'G') { K.add(g, q, 'ms', -.99, 1, a, { id: 'apG' }); K.add(g, q, 'grav', 2, 2.5, a, { id: 'apGrav' }); }
          if (wp === 'I') add = rk(a, 'R', [50, 100, 150])! + .25 * A.bonusAD + (n - 1) * L(a, .74, .99) * A.ad;
          if (wp === 'Cr') { w.ch = Math.min(20, apChak(a, T(g)) + (q === c.hits[0] ? 6 : 1)); w.chT = T(g) + 5; }
          K.later(g, T(g) + .3, () => apShot(g, a, q, wp === 'C' ? 'C0' : wp, 1, add, 'skill:R'));
          if (wp === 'C') K.later(g, T(g) + .8, () => { const add2 = apCal(g, a, q); if (add2) apShot(g, a, q, w.off === 'C' ? w.main : w.off, 1, add2, 'skill:R'); });
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, { p: CStats.now(a).ad * 1.3 }); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return .08 + .1 * (hits.length - 1); } },   // 무기 효과(속박 · 회복 · 차크람 · 표식) 몫
    });

    // ===== 애쉬: 패시브 냉기 사격(평타 · 스킬 둔화, 치명타 대신 추가 피해 · 둔화 2배) · Q 집중(평타 4번 → 화살 다섯 발 · 공속) · W 일제 사격 · E 매 정찰(시야) · R 마법의 수정화살(거리 비례 기절 · 전역)
    const frost = (g: Game, a: MatchPlayer, q: MatchPlayer, x: number = 1) => { if (q.dead) return; K.add(g, q, 'ms', -L(a, .2, .3) * x, x > 1 ? 1 : 2, a, { id: x > 1 ? 'asheF2' : 'asheF' }); if (x > 1) K.add(g, q, 'ms', -L(a, .2, .3), 2, a, { id: 'asheF' }); };
    K.def('Ashe', {
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const A = ctx.A, k = K.st(a), t = T(g);
          if (ctx.crit) ctx.r.p -= A.ad * A.critX;   // 치명타는 추가 피해 없음
          ctx.r.p += A.ad * A.crit * A.critX;           // 대신 치명타 확률 × 치명타 피해만큼 늘 추가
          if (K.is(a, 'asheQ', t)) ctx.r.p *= rk(a, 'Q', [1.1, 1.175, 1.25, 1.325, 1.4])!;
          else K.addStk(g, a, 'focus', 1, 4, 4);
          frost(g, a, v, ctx.crit ? 2 : 1);
        },
      },
      // Q 궁사의 집중: 집중 4중첩이면. 6초 공속 + 평타가 화살 다섯 발(합계 110~140%) · 평타 초기화
      //  공속은 추가 공속(기본 공속 비율)이라 지금 공속에 곱할 몫으로 바꿔 건다
      Q: { shape: 'self', kind: 'self', hit: 'sure', cd: .5, cdFix: 1, need: (a: MatchPlayer) => K.stk(a, 'focus') >= 4, fx: [],
        self: [{ buff: 'as', v: (g: Game, c: any) => { const A = CStats.now(c.a), b = CStats.of(c.a.c); return rk(c.a, 'Q', [.25, .375, .5, .625, .75])! * (b.asR || b.as) / Math.max(.3, A.as); }, dur: 6 }, { buff: 'asheQ', v: 1, dur: 6 }, { call(g: Game, c: any) { K.st(c.a).stk.focus = { n: 0, until: 0 }; c.a.atkT = Math.max(c.a.atkT || 0, 1); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { return foes.some((q: MatchPlayer) => D(q, a) < a.rng + 1.5) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
      W: { shape: 'cone', r: 1200, ang: 45, spd: 2000, ct: .25, fx: [{ dmg: 'W' }, { call: (g: Game, c: any, q: MatchPlayer) => frost(g, c.a, q, 2) }] },
      // E 매 정찰: 시야만 (도망가는 적 · 안 보이는 적을 비출 때)
      E: { shape: 'target', r: 25000, hit: 'sure', kind: 'self', ammo: { n: 2, re: [90, 80, 70, 60, 50] }, fx: [],
        self: [{ call(g: Game, c: any) { if (c.tg && c.tg !== c.a) K.add(g, c.tg, 'reveal', 1, 5, c.a); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const q = foes.find((x: MatchPlayer) => x.fled === f.id && D(x, a) > a.rng + 2); return q ? { v: .05, tg: q, to: [...q.pos] } : null; } },
      // R: 첫 챔피언에서 깨져 둘레(250)도 같은 피해 + 냉기. 첫 대상은 날아간 거리만큼 1~3.5초 기절 (전역 저격도 · r ≥ 3000)
      R: { shape: 'line', r: 5000, w: 260, spd: 1600, ct: .25,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const L2 = lineFoes(a, to, 5000, 260, foes); if (!L2.length) return []; const p = L2[0]; return [p, ...foes.filter((q: MatchPlayer) => q !== p && D(q, p!) < 250 / 150 + .6)]; },
        fx: [{ dmg: 'R' }, { cc: 'stun', dur: 1, durF: (g: Game, c: any, q: MatchPlayer) => 1 + 2.5 * Math.min(1, D(q, c.a) * 150 / 1500), if: (g: Game, c: any, q: MatchPlayer) => q === c.hits[0] }, { call: (g: Game, c: any, q: MatchPlayer) => frost(g, c.a, q) }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (Sim.isCarry(tg) ? .08 : 0) + (g.pl.filter((q) => q.side === a.side && !q.dead && q !== a && Sim.dist(q.pos, tg.pos) < 9).length ? .06 : -.1); } },
    });

    // ===== 아우렐리온 솔: 별가루(영구 중첩)로 스킬 강화 · Q 숨결 채널(1초마다 최대 체력 % 폭발) · W 비행(Q 초기화) · E 특이점(끌어당김 · 가운데 처형) · R 별 떨구기 → 75 별가루면 천상의 강림(띄움 + 충격파)
    const sd = (a: any) => K.stk(a, 'sd');
    const sdAdd = (g: Game, a: any, n: any) => K.addStk(g, a, 'sd', n);
    K.def('AurelionSol', {
      dm: {
        Q1: { t: 'm', b: [11.25, 15, 18.75, 22.5, 26.25], r: [[[13.75, 13.75, 13.75, 13.75, 13.75], 'ap']] },   // 0.25초 몫 (0.125초 두 번)
        Qb: { t: 'm', b: [55, 65, 75, 85, 95], r: [[[30, 30, 30, 30, 30], 'ap']] },
        E1: { t: 'm', b: [2.5, 3.75, 5, 6.25, 7.5], r: [[[3, 3, 3, 3, 3], 'ap']] },
        R2: { t: 'm', b: [135, 225, 315], r: [[[67.5, 67.5, 67.5], 'ap']] },
      },
      P: {
        // 별가루: 싸움에서는 스킬로 쌓인다. 라인에서 E로 미니언을 처형하는 몫은 CS 하나당 0.4 (엔진 한계: 라인전은 운영 엔진이 CS 수로만 돌려 미니언 개체 · 처형이 없다)
        init(g: Game, a: any) { K.st(a).cs0 = a.cs || 0; },
        tick(g: Game, a: any) { const k = K.st(a), d = (a.cs || 0) - (k.cs0 || 0); if (d > 0) { sdAdd(g, a, d * .4); k.cs0 = a.cs; } },
        kill(g: Game, a: any) { const t = T(g); if ((a.cd2.W || 0) > t) a.cd2.W = t + ((a.cd2.W - t) * .1); },
      },
      // Q 빛의 숨결: 첫 대상에 0.25초마다 · 둘레는 절반 · 같은 대상 1초마다 폭발(최대 체력 3.1%×별가루%) + 별가루 2
      //  숨결을 내뿜는 동안 평타는 못 치고 W · E · R은 섞어 쓴다 (채널이 시전 대기를 잡지 않게 바로 푼다)
      //  설계: 숨결 길이는 2초 (실제는 마나가 닿는 한 이어 쏘지만 대상이 빠져나가면 끊는다 — 대상이 범위를 벗어나면 피해 없음)
      Q: { shape: 'line', r: 750, w: 90, chan: 2, every: .25,
        need: (a: any) => !(a.k3 && a.k3.chan && a.k3.chan.key === 'Q'),
        hits(a: any, to: any, tg: any, foes: any) { const L2 = lineFoes(a, to, 750, 90, foes); if (!L2.length) return []; const p = L2[0]; return [p, ...foes.filter((q: any) => q !== p && D(q, p!) < 1.2)]; },
        fx: [], self: [{ call(g: Game, c: any) { K.st(c.a).qN = 0; } }],
        after: [{ call(g: Game, c: any) { const a = c.a; a.castUntil = Math.min(a.castUntil || 0, T(g)); K.add(g, a, 'disarm', 1, .3, a, { id: 'asQ' }); } }],
        tick: [{ call(g: Game, c: any, q: any) {
          const a = c.a, p = c.hits[0], k = K.st(a), t = T(g);
          K.add(g, a, 'disarm', 1, .3, a, { id: 'asQ' });
          K.hurt(g, a, q, K.scale(K.amt(a, 'Q1', q, 'Q'), q === p ? 1 : .5), c.f, 'skill:Q');
          if (q !== p || k.qT === t) return; k.qT = t;
          if (++k.qN % 4 === 0) { const d = K.amt(a, 'Qb', q, 'Q') || { m: 0 }; d.m += mhp(q) * .00031 * sd(a); K.hurt(g, a, q, d, c.f, 'skill:Q'); sdAdd(g, a, 2); }
        } }],
        dmgEst(g: Game, a: any, q: any) { return (Sim3.frac(a, q, K.amt(a, 'Q1', q, 'Q')) * 8 + Sim3.frac(a, q, K.amt(a, 'Qb', q, 'Q')) * 2) * .7; } },
      // W 별빛 비행: 대상 쪽 / 도망 쪽으로 멀리 · Q 재사용 대기 초기화 · 처치 관여하면 W 90% 감소
      W: { shape: 'point', r: 1500, hit: 'sure', kind: 'dash', fx: [], use: ['fled'],
        self: [{ call(g: Game, c: any) { const a = c.a, R = Math.min(8, (1500 + 7.5 * sd(a)) / 150); a.cd2.Q = T(g); if (c.tg === a) hop(g, a, c.to, R); else if (c.tg) hop(g, a, c.tg.pos, Math.min(R, D(c.tg, a) - 4.5)); } }],
        when(g: Game, f: any, a: any, foes: any) {
          const esc = fleeW(g, f, a, foes, 8, .35); if (esc) return esc;
          const q = foes.find((x: any) => x.hp < .3 && D(x, a) > 6 && D(x, a) < 13); return q ? { v: .25, tg: q, to: [...q.pos] } : null;
        } },
      // E 특이점: 0.5초 뒤 5초 블랙홀 (0.25초마다 피해 · 가운데로 끌어당김 · 가운데에서 5%+2.6%×별가루% 아래면 처치 · 안에 있는 챔피언 1초에 별가루 1)
      E: { shape: 'circle', r: 750, rad: 275, ct: .2, fx: [],
        after: [{ call(g: Game, c: any) { const a = c.a, R = 275 + .15 * sd(a); K.zone(g, a, { rad: R, dur: 5.5, every: .25, first: .5, at: 'to', fx: [{ dmg: 'E1' },   // 0.25초마다 피해 · 끌어당김(초당 0.7칸) · 처형 확인 · 별가루(초당 1)
          { call(g2: any, z: any, q: any) { const c0 = z.to, d = Sim.dist(q.pos, c0); if (d > .3) { const p = along(q.pos, c0, Math.min(.175, d)); if (!K.isWall(g2, p)) q.pos = p; }
            if (Sim.dist(q.pos, c0) < 100 / 150 + .6 && q.hp < .05 + .00026 * sd(z.a)) Sim3.deal(g2, z.a, q, q.hp + .01, fightOf(g2, q), { tag: 'skill:E' }); sdAdd(g2, z.a, .25); } }] }, c); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'E', q)) * .55; },
        bonus(g: Game, a: any, tg: any, hits: any) { return .06 + .04 * hits.length; } },   // 숨결 전에 먼저 (끌어당겨 묶어 두기)
      R: { modes: {
        // 별 떨구기: 1.25초 뒤 피해 + 1초 기절 · 챔피언마다 별가루 5
        fall: { shape: 'circle', r: 1250, rad: 275, land: 1.25, need: (a: any) => sd(a) < 75,
          hits(a: any, to: any, tg: any, foes: any) { const R = (275 + .15 * sd(a)) / 150 + .8; return foes.filter((q: any) => Sim.dist(q.pos, tg.pos) < R); },
          fx: [{ dmg: 'R' }, { cc: 'stun', dur: 1 }, { call: (g: Game, c: any) => sdAdd(g, c.a, 5) }] },
        // 천상의 강림(별가루 75): 2초 뒤 25% 강하게 넓게 + 1초 띄움, 충격파가 둘레 챔피언에게 피해 + 둔화 50%
        skies: { shape: 'circle', r: 1250, rad: 400, land: 2, need: (a: any) => sd(a) >= 75,
          hits(a: any, to: any, tg: any, foes: any) { const R = (400 + .15 * sd(a)) / 150 + .8; return foes.filter((q: any) => Sim.dist(q.pos, tg.pos) < R); },
          fx: [{ dmg: 'R', x: 1.25 }, { cc: 'knockup', dur: 1 }, { call: (g: Game, c: any) => sdAdd(g, c.a, 5) }],
          after: [{ call(g: Game, c: any) { const a = c.a; g.pl.filter((q) => q.side !== a.side && !q.dead && !c.hits.includes(q) && Sim.dist(q.pos, c.to) < 1000 / 150 && !K.untargetable(q, T(g))).forEach((q) => { K.hurt(g, a, q, K.amt(a, 'R2', q, 'R'), fightOf(g, q) || c.f, 'skill:R'); K.add(g, q, 'ms', -.5, 1, a, { id: 'asR' }); }); } }] },
      } },
    });

    // ===== 오로라: 패시브 정령 퇴마(3중첩 → 최대 체력 % + 정령이 따라다니며 회복) · Q 두 번(표식 → 거둬들이기, 잃은 체력 비례) · W 정령계 도약(보이지 않음 · 처치 시 초기화) · E 기묘한 힘(밀려나며 둔화) · R 세계 사이(도약 + 충격파 + 경계)
    const auP = (g: Game, a: MatchPlayer, v: MatchPlayer) => {
      if (v.dead || K.addMark(g, a, v, 'auP', 1, 3, 4) < 3) return;
      K.takeMark(v, 'auP', a); K.hurt(g, a, v, { m: mhp(v) * (.025 + .0002 * apw(a)) }, fightOf(g, v), 'skill:P'); K.addStk(g, a, 'spirit', 1, 4, 4);
    };
    const auBolt = (g: Game, c: any, q: MatchPlayer) => { if (!K.mark(q, 'auQ', c.a)) return; K.takeMark(q, 'auQ', c.a); K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'Q', q), 1 + .5 * (1 - q.hp)), fightOf(g, q) || c.f, 'skill:Q'); auP(g, c.a, q); };
    K.def('Aurora', {
      P: {
        after(g: Game, a: MatchPlayer, v: MatchPlayer) { auP(g, a, v); },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if ('ER'.includes(sk.key) || (sk.key === 'Q' && sk.stage === 0)) hits.forEach((q: MatchPlayer) => auP(g, a, q)); },
        tick(g: Game, a: MatchPlayer) { const n = K.stk(a, 'spirit'); if (n) Sim3.heal(g, a, n * (L(a, 3, 20) + .02 * apw(a))); },
        kill(g: Game, a: MatchPlayer) { a.cd2.W = Math.min(a.cd2.W || 0, T(g)); },
      },
      Q: { win: 3.5, gap: .25, stages: [
        { shape: 'line', r: 900, w: 210, spd: 1600, ct: .25,
          fx: [{ dmg: 'Q' }, { mark: 'auQ', n: 1, max: 1, dur: 3.6 }, { delay: 3.5, always: 1, call: (g: Game, c: any, q: MatchPlayer) => auBolt(g, c, q) }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * (1 + .5 * (1 - q.hp)); } },
        { shape: 'target', r: 3000, hit: 'sure',
          need: (a: MatchPlayer, g: Game) => g.pl.some((q) => q.side !== a.side && !q.dead && K.mark(q, 'auQ', a)),
          hits: (a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) => foes.filter((q: MatchPlayer) => K.mark(q, 'auQ', a)),
          fx: [{ call: (g: Game, c: any, q: MatchPlayer) => auBolt(g, c, q) }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * (1 + .5 * (1 - q.hp)); } },
      ] },
      W: { shape: 'point', r: 450, hit: 'sure', kind: 'dash', fx: [], use: ['fled'],
        self: [{ call(g: Game, c: any) { const a = c.a; hop(g, a, c.to, 3); K.add(g, a, 'untarget', 1, rk(a, 'W', [1, 1.15, 1.3, 1.45, 1.6]), a, { id: 'auW' }); K.add(g, a, 'ms', rk(a, 'W', [.2, .25, .3, .35, .4]), 4, a, { id: 'auWms' }); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const esc = fleeW(g, f, a, foes, 3, .35); if (esc) return esc;
          const m = foes.find((q: MatchPlayer) => q.rng < 5 && D(q, a) < 2.2); return m && a.hp < .7 ? { v: .2, tg: a, to: awayPt(a, foes, 3) } : null;
        } },
      E: { shape: 'line', r: 825, w: 175, ct: .35,
        self: [{ call(g: Game, c: any) { if (c.tg && c.tg !== c.a) hop(g, c.a, [2 * c.a.pos[0] - c.tg.pos[0], 2 * c.a.pos[1] - c.tg.pos[1]], 250 / 150); } }],
        fx: [{ dmg: 'E' }, { slow: .6, dur: 1 }] },
      // R 세계 사이: 250 도약 → 앞쪽 425 지점에서 충격파(피해 + 2초 30% 둔화) · 이동 속도 · 남은 경계에 부딪힌 적은 50% 둔화
      R: { shape: 'circle', r: 675, rad: 450,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const Lp = along(a.pos, tg.pos, Math.min(250 / 150, D(tg, a))), c0 = along(Lp, tg.pos, Math.min(425 / 150, Sim.dist(Lp, tg.pos))); return foes.filter((q: MatchPlayer) => Sim.dist(q.pos, c0) < 450 / 150 + .8); },
        self: [{ call(g: Game, c: any) { const a = c.a, tg = c.tg; if (!tg || tg === a) return; hop(g, a, tg.pos, Math.min(250 / 150, D(tg, a))); c.to = along(a.pos, tg.pos, Math.min(425 / 150, D(tg, a))); } },
          { buff: 'ms', v: .35, dur: 3.5 }, { buff: 'unstop', v: 1, dur: .4 }],
        fx: [{ dmg: 'R' }, { slow: .3, dur: 2 }],
        after: [{ call(g: Game, c: any) { K.zone(g, c.a, { rad: 450, dur: rk(c.a, 'R', [1.75, 2.5, 3.25]), every: 1, first: .5, at: 'to',
          fx: [{ if: (g2: Game, z: any, q: MatchPlayer) => Sim.dist(q.pos, z.to) > 450 / 150 - .8, call(g2: Game, z: any, q: MatchPlayer) { K.add(g2, q, 'ms', -.5, rk(z.a, 'R', [1.5, 1.75, 2]), z.a, { id: 'auRb' }); } }] }, c); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return (hits.length - 1) * .06; } },
    });
  })();
};
