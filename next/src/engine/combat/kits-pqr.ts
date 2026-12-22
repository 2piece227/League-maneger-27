// 타입 검사 켬 (5단계 정리: 경기 상태 Game · 선수 MatchPlayer는 engine/types.ts, 나머지 인자는 아직 any) — 5단계 1차 옮김: 옛 js/kits3/pqr.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Sim3 · Kit3 · Items3 · Champs3)를 채운다
//   훅 · Kit3.add 등록 순서가 결과를 정하므로, 설치 순서는 옛 index.html 순서 그대로 (engine/combat/index.ts)
// Kit3 명세: P · Q · R (형식: js/kit3.js 머리말 · docs/kit3-design.md)
import type { Pt } from '../types';
import { DMath } from '../../core/dmath';
import { def } from './def';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const ENV = ["Sim", "Sim3", "Rift", "CStats", "Kit3"] as const;

export const install = (env: Dict) => {
  const { Sim, Sim3, Rift, CStats, Kit3 } = env;
  (() => {
    if (typeof Kit3 === 'undefined') return;
    const K = Kit3, D = (a: MatchPlayer, b: MatchPlayer) => Sim.dist(a.pos, b.pos), L = (a: MatchPlayer, x: number, y: number) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));

    // 뽀삐: 패시브 방패 · Q 두 번 · W 돌진 막기 · E 벽꿍 · R 짧게(가까이 띄움) / 길게(멀리 날림)
    K.def('Poppy', {
      P: {
        // 철의 대사: 주기적으로(16~8초) 다음 평타가 방패를 던져 추가 마법 피해. 방패는 1초 뒤 대상 근처(뽀삐 쪽)에 떨어져 4초 남는다
        //  뽀삐가 밟으면 보호막(최대 체력 11~20%, 3초) · 적 챔피언이 먼저 밟으면 부서진다 · 대상이 죽으면 방패가 바로 돌아온다
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), t = K.t(g); if (t < (k.pAt || 0)) return;
          k.pAt = t + L(a, 16, 8); ctx.r.m += L(a, 20, 180);
          const sh = () => Sim3.addShield(g, a, L(a, .11, .2), 3);
          K.later(g, t + .25, () => {
            if (a.dead) return; if (v.dead) { sh(); return; }
            const dx = a.pos[0] - v.pos[0], dy = a.pos[1] - v.pos[1], l = DMath.hypot(dx, dy) || 1, sd = (g.r() - .5) * .8;
            const at = Sim.clampP([v.pos[0] + dx / l * .9 - dy / l * sd, v.pos[1] + dy / l * .9 + dx / l * sd]), b = (k.buck = { at });
            for (let i = 4; i <= 20; i++) K.later(g, t + i * .25, () => {
              if (k.buck !== b || a.dead) return;
              if (Sim.dist(a.pos, at) < .8) { k.buck = null; sh(); return; }
              if (g.pl.some((q) => q.side !== a.side && !q.dead && Sim.dist(q.pos, at) < .6)) k.buck = null;
              else if (i === 20) k.buck = null;
            });
          });
        },
      },
      Q: { shape: 'line', r: 430, w: 160, ct: .33,
        fx: [{ dmg: 'Q', x: .5 }, { slow: .3, dur: 1 },
          { dmg: 'Q', x: .5, delay: 1, if: (g: Game, c: any, q: MatchPlayer) => Sim.dist(q.pos, c.to) < 2.4 || (q.cc || 0) > K.t(g) }] },
      // W 굳건한 존재감: 이동 속도 + 주변에서 돌진하는 적을 멈춰 띄운다
      W: { shape: 'self', rad: 400, hit: 'sure', kind: 'self',
        self: [{ buff: 'ms', v: .4, dur: 2 }],
        fx: [{ dmg: 'W' }, { cc: 'knockup', dur: .75, if: (g: Game, c: any, q: MatchPlayer) => (q.dash || 0) >= g.t }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < 3.4 && (q.dash || 0) >= g.t); return n.length ? { v: .25 + n.length * .12, tg: n[0], to: [...a.pos], hits: n } : null; } },
      E: { shape: 'target', r: 475, hit: 'sure', self: [{ dash: 'target' }],
        fx: [{ dmg: 'E', x: .5 }, { move: 'away', d: 2.8, wall: [{ cc: 'stun', dur: 1.6 }, { dmg: 'E', x: .5 }] }] },
      R: {
        modes: {
          tap: { shape: 'self', rad: 300, hit: 'sure', ct: .25, fx: [{ dmg: 'R' }, { cc: 'knockup', dur: .5 }], use: ['peel'] },
          full: { shape: 'line', r: 1200, w: 180, spd: 1600, ct: 1, fx: [{ dmg: 'R' }, { move: 'home', d: 9, up: .75 }],
            // 길게: 우리 딜러를 무는 돌진형 · 상대 탱커를 멀리 날려 한타에서 빼낸다
            bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (tg.kind === 'dive' || tg.kind === 'tank') ? .2 : 0; } },
        } },
    });

    // ---------- 공통 도우미 (P · Q · R 묶음) ----------
    const rk = (a: MatchPlayer, k: string) => Sim3.rank(a, k);
    const near = (foes: MatchPlayer[], a: MatchPlayer, r: number) => foes.filter((q: MatchPlayer) => !q.dead && D(q, a) < r);
    const closest = (foes: MatchPlayer[], a: MatchPlayer) => foes.filter((q: MatchPlayer) => !q.dead).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0] || null;
    // 지점 쪽으로 d만큼 (벽이면 짧게)
    const aheadP = (a: MatchPlayer, to: Pt, d: number) => { const dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], l = DMath.hypot(dx, dy) || 1; return Sim.clampP([a.pos[0] + dx / l * d, a.pos[1] + dy / l * d]); };
    const ahead = (g: Game, a: MatchPlayer, to: number[], d: number) => { for (const k of [1, .75, .5, .25]) { const p = aheadP(a, to as Pt, d * k); if (!K.blocked(g, p)) { Sim3.move(g, a, p); return; } } };
    // 직선 첫 대상 + 그 둘레 (터지는 투사체)
    const firstOn = (a: MatchPlayer, to: number[], foes: MatchPlayer[], r: number, w: number, rad: number) => {
      const e = Sim3.past(a.pos, to, r / 150), s = foes.filter((q: MatchPlayer) => !q.dead && Sim3.seg(a.pos, e, q.pos) < w / 300 + .8).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a));
      if (!s.length) return []; return [s[0], ...foes.filter((q: MatchPlayer) => q !== s[0] && !q.dead && Sim.dist(q.pos, s[0]!.pos) < rad / 150 + .6)];
    };
    const hurtP = (g: Game, c: any, q: MatchPlayer, v: number, key: string) => K.hurt(g, c.a, q, { p: v }, c.f, 'skill:' + key);
    // 위장 · 투명: 지정 불가로 숨기고, 평타 · 스킬을 쓰면 명세가 unhide로 푼다
    //  설계: 엔진에 시야로 숨는 상태가 없어 대상 지정 불가로 건다 (그래서 범위 스킬에도 안 맞는다)
    const hide = (g: Game, a: MatchPlayer, dur: number, id: string) => K.add(g, a, 'stealth', 1, dur, a, { id });
    const hidden = (g: Game, a: MatchPlayer, id: string) => K.live(a, K.t(g)).some((x: any) => x.id === id && x.type === 'stealth');
    const unhide = (a: MatchPlayer, id: string) => K.clear(a, (x: any) => x.id === id);
    // 걷기 (돌진이 아닌 이동 — 돌진 막기에 걸리지 않는다). 벽이면 멈춘다
    const walk = (g: Game, p: MatchPlayer, at: Pt, d: number) => {
      if (!(d > .05)) return; const dx = at[0] - p.pos[0], dy = at[1] - p.pos[1], l = DMath.hypot(dx, dy) || 1, q = Sim.clampP([p.pos[0] + dx / l * d, p.pos[1] + dy / l * d]);
      if (K.isWall(g, q)) return; p.trail = [[...p.pos], q]; p.pos = q; p.rt = null;
    };
    // 앞 부채꼴 안인가 (dir 단위 벡터 · 사거리 R(맵) · 반각 cos)
    const inCone = (a: MatchPlayer, dir: Pt, q: MatchPlayer, R: number, cs: number) => { const ex = q.pos[0] - a.pos[0], ey = q.pos[1] - a.pos[1], l = DMath.hypot(ex, ey); if (l > R) return false; if (l < .8) return true; const pr = ex * dir[0] + ey * dir[1]; return pr > 0 && pr / l > cs - .8 / l; };

    // 판테온: 패시브 필멸의 의지(5중첩 → 다음 기본 스킬 강화) · Q 짧게 찌르기(쿨 60% 반환) / 길게 던지기 · W 방패 도약 기절 · E 방패 돌격(채널 · 앞쪽 피해 막기) · R 대낙하(합류 궁)
    const mwS = { call(g: Game, c: any) { c.mw = K.stk(c.a, 'mw') >= 5; } };
    const panLow = (g: Game, c: any, q: MatchPlayer) => (q.hp < .2 ? 2 : 1);   // 체력 20% 아래 강화 (155/70 · 230/115)
    const panQ = { if: (g: Game, c: any) => c.mw, call(g: Game, c: any, q: MatchPlayer) { hurtP(g, c, q, (L(c.a, 20, 240) + 1.15 * K.stat(c.a).bonusAD) * (c.hits[0] === q ? 1 : .5) * panLow(g, c, q), 'Q'); } };
    // E 방패 돌격: 시전 방향으로 방패 — 0.25초마다 앞 부채꼴(60도, 400) 찌르기 6번 → 1.5초에 방패 강타(525). 상태이상에 끊기지 않아 엔진 채널 대신 예약으로 돈다
    const panCone = (a: MatchPlayer, e: any, R: number) => (q: MatchPlayer) => !q.dead && q.side !== a.side && !K.untargetable(q, K.t(K.g)) && inCone(a, e.dir, q, R, DMath.cos(Math.PI / 6));
    const panE = (g: Game, c: any) => {
      const a = c.a, t = K.t(g), k = K.st(a), dx = c.to[0] - a.pos[0], dy = c.to[1] - a.pos[1], l = DMath.hypot(dx, dy) || 1, e = (k.panE = { dir: [dx / l, dy / l], until: t + 1.5 }), mw = c.mw;
      for (let i = 1; i <= 6; i++) K.later(g, t + i * .25, () => {
        if (a.dead || k.panE !== e) return;
        g.pl.filter(panCone(a, e, 400 / 150 + .8)).forEach((q) => K.hurt(g, a, q, K.amt(a, 'E1', q, 'E'), c.f, 'skill:E'));
        if (i < 6) return;
        k.panE = null;
        g.pl.filter(panCone(a, e, 525 / 150 + .8)).forEach((q) => K.hurt(g, a, q, K.amt(a, 'E', q), c.f, 'skill:E'));
        if (mw) { const A = K.stat(a), v = L(a, 5, 30) + .025 * Math.max(0, A.maxHP - CStats.of(a.c).hp); K.add(g, a, 'armF', v, 4, a, { id: 'panEa' }); K.add(g, a, 'mrF', v, 4, a, { id: 'panEm' }); K.add(g, a, 'ms', .6, 1.5, a, { id: 'panEs' }); }
      });
    };
    K.def('Pantheon', {
      dm: {
        E1: { t: 'p', b: [0], r: [[[100 / 6, 100 / 6, 100 / 6, 100 / 6, 100 / 6], 'ad']] },   // 방패 돌격 찌르기 0.25초마다 (1.5초 합계 100% AD)
        RQ: { t: 'p', b: [40, 77.5, 115, 152.5, 190], r: [[[115, 115, 115, 115, 115], 'bad'], [[50, 50, 50, 50, 50], 'ap']] },   // R 창 낙하 (Q 랭크)
      },
      P: {
        init(g: Game, a: MatchPlayer) { K.addStk(g, a, 'mw', 5, 5); },   // 시작 · 귀환 · 부활 때 가득
        hit(g: Game, a: MatchPlayer) { K.addStk(g, a, 'mw', 1, 5); },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[], ctx: any) { if (!'QWE'.includes(sk.key)) return; if (ctx.mw) K.st(a).stk.mw = { n: 0 }; else K.addStk(g, a, 'mw', 1, 5); },
        // R 패시브: 방어구 관통 10/20/30%
        fight(g: Game, a: MatchPlayer) { if (a.lvl >= 6) K.add(g, a, 'armPen', [.1, .2, .3][rk(a, 'R') - 1], 60, a, { id: 'panR' }); },
        // E 중: 방패 쪽(앞 반원)에서 오는 적 피해는 무효 (포탑 피해는 엔진 싸움에 없다)
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) {
          const e = K.st(v).panE; if (!e || e.until <= K.t(g) || !src || src.side === v.side) return;
          if ((src.pos[0] - v.pos[0]) * e.dir[0] + (src.pos[1] - v.pos[1]) * e.dir[1] > 0) ctx.fr = 0;
        },
      },
      Q: { modes: {
        // 0.35초 안에 놓으면 찌르기: 앞 직선 · 재사용 대기 60% 돌려받음
        thrust: { shape: 'line', r: 375, w: 160, hit: 'sure', ct: .25, self: [mwS], fx: [{ dmg: 'Q', xf: panLow }, panQ], after: [{ reset: 'Q', x: .4 }],
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return D(tg, a) < 2.6 ? .05 : -.1; } },
        // 충전해 던지기: 관통 · 첫 대상 뒤로는 50%
        hurl: { shape: 'line', r: 1200, w: 120, spd: 2700, ct: .5, self: [mwS], fx: [{ dmg: 'Q', first: .5, xf: panLow }, panQ],
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return D(tg, a) < 2.6 ? -.1 : 0; } },
      } },
      W: { shape: 'target', r: 600, hit: 'sure', self: [mwS, { dash: 'target', gap: .8 }],
        fx: [{ dmg: 'W' }, { cc: 'stun', dur: 1 },
          // 강화: 다음 평타가 3번 (40~55% AD씩)
          { if: (g: Game, c: any) => c.mw, call(g: Game, c: any, q: MatchPlayer) { hurtP(g, c, q, 3 * L(c.a, .4, .55) * K.stat(c.a).ad, 'W'); } }] },
      // E: 1.5초 — 방패 쪽에서 오는 피해 무효(P.take) · 0.25초마다 찌르기 · 끝에 방패 강타 (panE). 강화: 끝나면 방어 · 마저 + 이동 속도. 상태이상에 끊기지 않는다
      E: { shape: 'cone', r: 400, rad: 525, ang: 60, hit: 'sure', ct: 1.5,
        self: [mwS, { call(g: Game, c: any) { panE(g, c); } }], fx: [],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'E', q)) + Sim3.frac(a, q, K.amt(a, 'E1', q, 'E')) * 6 * .6; },
        bonus(g: Game, a: MatchPlayer) { return a.hp < .6 ? .15 : 0; } },
      // R 대낙하: 전장 합류 궁 (Sim.ULT_JOIN — 운영 엔진이 싸움 밖에서 쓴다). 싸움 안에서는 쓰지 않는다
      //  효과(합류 착지로 연결할 것): 2초 준비 → 0.8초 뒤 창 낙하(Q 랭크 물리 피해 + 50% 둔화 2초) → 착지 충격파 마법 피해(가장자리 50%) · 필멸의 의지 가득
      R: { shape: 'circle', r: 5500, rad: 450, hit: 'sure', kind: 'init', need: (a: MatchPlayer, g: Game) => g.fights.some((f) => f.mem.has(a) && f.size >= 4),   // 싸움 안에서는 한타에서 적 뒤쪽에 떨어진다 (합류는 운영 엔진)
        self: [{ buff: 'unstop', v: 1, dur: 4.25 }, { buff: 'untarget', v: 1, dur: 2.25, delay: 2 }],
        fx: [{ dmg: 'RQ', rk: 'Q', delay: 2.8 }, { slow: .5, dur: 2, delay: 2.8 }, { dmg: 'R', delay: 3.6, xf: (g: Game, c: any, q: MatchPlayer) => 1 - .5 * Math.min(1, Sim.dist(q.pos, c.to) / 3) }],
        after: [{ delay: 4.25, call(g: Game, c: any) { Sim3.move(g, c.a, c.to); K.addStk(g, c.a, 'mw', 5, 5); } }] },
    });

    // 파이크: 패시브 회색 체력(받은 피해 일부를 숨어서 회복) · Q 짧게 찌르기 / 길게 갈고리 끌기 · W 잠수(위장 · 이동 속도) · E 유령 돌진(1초 뒤 돌아오며 기절) · R 처형(문턱 이하 처치 · 처치하면 다시)
    const pykeTh = (a: MatchPlayer) => { const A = K.stat(a); return L(a, 250, 550) + .8 * A.bonusAD + 1.5 * (A.leth || 0); };
    const pykeGrey = (g: Game, a: MatchPlayer) => { const k = K.st(a); if (k.grey > 0) { Sim3.heal(g, a, k.grey * Sim3.maxHP(a)); k.grey = 0; } };
    // 추가 체력은 얻지 못하고 추가 체력 14당 공격력 1 (영구 스탯으로 아이템 체력을 빼고 공격력을 더한다)
    const pykeHP = (g: Game, a: MatchPlayer) => { const A = CStats.now(a), b = CStats.of(a.c); if (!A || !b) return; const bonus = Math.max(0, A.maxHP - ((a.k3x || {}).hp || 0) - (b.hp + b.hpL * CStats.grow(a.lvl))); K.setX(g, a, 'hp', -bonus); K.setX(g, a, 'ad', bonus / 14); };
    // W가 풀린다 (평타 · 스킬): 위장 · 이동 속도
    const pykeOut = (a: MatchPlayer) => K.clear(a, (x: any) => x.id === 'pykeW' || x.id === 'pykeWm');
    K.def('Pyke', {
      P: {
        // 받은 챔피언 피해의 9%(근처 적 둘 이상이면 40%) 회색 체력 (최대 80 + 800% 추가 AD, 최대 체력 55%) — 보이지 않을 때(W · 싸움 밖) 회복
        init(g: Game, a: MatchPlayer) { pykeHP(g, a); },
        fight(g: Game, a: MatchPlayer) { pykeHP(g, a); },
        hit(g: Game, a: MatchPlayer) { pykeOut(a); },
        cast(g: Game, a: MatchPlayer, sk: any) { if (sk.key !== 'W') pykeOut(a); },
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) {
          if (!src || src.side === v.side || !(ctx.fr > 0)) return;
          const k = K.st(v), A = K.stat(v), n = g.pl.filter((q) => q.side !== v.side && !q.dead && D(q, v) < 8).length, cap = Math.min(.55, (80 + 8 * A.bonusAD) / A.maxHP);
          k.grey = Math.min(cap, (k.grey || 0) + ctx.fr * (n >= 2 ? .4 : .09));
        },
        tick(g: Game, a: MatchPlayer) { pykeHP(g, a); if (!g.fights.some((f) => f.mem.has(a))) pykeGrey(g, a); },
      },
      Q: { modes: {
        stab: { shape: 'target', r: 400, hit: 'sure', ct: .25, fx: [{ dmg: 'Q' }], bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return D(tg, a) < 2.2 ? .05 : -.2; } },
        // 갈고리: 첫 대상을 끌어오고 90% 둔화 1초. 챔피언을 맞히면 마나 돌려받음
        hook: { shape: 'line', r: 1100, w: 70, spd: 2000, stop: 1, ct: .6,
          fx: [{ dmg: 'Q' }, { cc: 'pull', dur: .4, d: 2.7 }, { slow: .9, dur: 1 }],
          after: [{ if: (g: Game, c: any) => c.hits.length > 0, call(g: Game, c: any) { if (c.a.mpMax) c.a.mpCur = Math.min(c.a.mpMax, c.a.mpCur + CStats.cost(c.a, 'Q')); } }],
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return D(tg, a) > 3 ? .1 : -.15; } },
      } },
      // W 유령 잠수: 5초 위장(평타 · 스킬을 쓰면 풀린다) + 이동 속도 45%(5초에 걸쳐 1초마다 줄어든다). 숨으면 회색 체력 회복
      W: { shape: 'self', kind: 'self', hit: 'sure', fx: [], use: ['fled'],
        self: [{ call(g: Game, c: any) {
          const a = c.a, t = K.t(g); hide(g, a, 5, 'pykeW');
          const ms = (i: number) => { if (hidden(g, a, 'pykeW')) K.add(g, a, 'ms', .45 * (5 - i) / 5, 1, a, { id: 'pykeWm' }); };
          ms(0); for (let i = 1; i < 5; i++) K.later(g, t + i, () => ms(i));
          pykeGrey(g, a);
        } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const n = near(foes, a, 4).length, k = K.st(a);
          if ((a.hp < .35 || a.fled === f.id) && n) return part({ v: .4, tg: a, to: Sim.toward(a.pos, a.side, 3), esc: true });
          if ((k.grey || 0) > .12 && n) return { v: .3, tg: a, to: [...a.pos] };
          if (!n && near(foes, a, 9).length && g.t - f.t0 < 3) return { v: .25, tg: a, to: [...a.pos] };   // 숨어서 다가가기
          return null;
        } },
      // E 유령 해류: 지정 방향으로 돌진(550), 1초 뒤 유령이 돌아오며 지나는 적 기절 1.25초(+치명성) · 피해
      E: { shape: 'line', r: 550, w: 110, hit: 'sure', kind: 'dash',
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const e = aheadP(a, tg.pos, 550 / 150 + .3); return foes.filter((q: MatchPlayer) => Sim3.seg(a.pos, e, q.pos) < 1.2); },
        self: [{ call(g: Game, c: any) { c.from = [...c.a.pos]; ahead(g, c.a, c.to, 550 / 150); } }],
        fx: [{ delay: 1, if: (g: Game, c: any, q: MatchPlayer) => Sim3.seg(c.from, c.a.pos, q.pos) < 1.3, cc: 'stun', dur: 1.25, durF: (g: Game, c: any) => 1 + .008 * (K.stat(c.a).leth || 0) },
          { delay: 1, if: (g: Game, c: any, q: MatchPlayer) => Sim3.seg(c.from, c.a.pos, q.pos) < 1.3, dmg: 'E' }] },
      // R 심해의 일격: X 자리(0.5초 뒤) — 문턱(250~550 + 80% 추가 AD + 치명성 1.5) 이하 챔피언 처치, 아니면 문턱의 50% 물리 피해. 맞히면 X 가운데로. 처치하면 다시 쓸 수 있다
      R: { shape: 'circle', r: 750, rad: 250, hit: 'sure', land: .5, use: ['finish'],
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { const th = pykeTh(c.a); if (q.hp * Sim3.maxHP(q) <= th) { Sim3.deal(g, c.a, q, q.hp + .01, c.f, { tag: 'skill:R' }); if (q.dead) c.ex = (c.ex || 0) + 1; } else hurtP(g, c, q, th * .5, 'R'); } }],
        after: [{ call(g: Game, c: any) { if (c.hits.length) Sim3.move(g, c.a, c.to); if (c.ex) { c.a.cd2.R = K.t(g); c.a.ultAt = Math.ceil(c.a.cd2.R); } } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { const th = pykeTh(a); return q.hp * Sim3.maxHP(q) <= th ? q.hp * 1.5 + .05 : Sim3.frac(a, q, { p: th * .5 }); } },
    });

    // 키아나: 패시브 왕실 특권(대상마다 첫 피해 추가) · 원소(W로 얻음: 덤불 · 강 · 지형) — 공속 · 추가 마법 피해 · Q가 원소를 써서 강화 · E 돌진 · R 넉백 + 충격파 기절
    //  원소는 W 사거리(1100) 안의 실제 지형에서 얻는다 (가장 가까운 강 · 덤불 · 벽). 상황에 맞는 원소를 고르고 그쪽으로 300 돌진
    const qiEl = (a: MatchPlayer) => K.st(a).el || '';
    const qiRP = (g: Game, a: MatchPlayer, q: MatchPlayer) => { if (q.dead || K.mark(q, 'qiP', a)) return 0; K.addMark(g, a, q, 'qiP', 1, 1, 10); const A = K.stat(a); return L(a, 15, 83) + .3 * A.bonusAD + .3 * A.ap; };
    const qiAt = (g: Game, p: number[]) => Rift.wall(p) ? 'terrain' : K.inRiver(p) ? 'river' : K.inBush(p) ? 'brush' : '';   // 스킬 벽은 원소가 아니다
    const qiScan = (g: Game, a: MatchPlayer) => {
      const k = K.st(a), key = K.t(g) + ':' + a.pos.join(','); if (k.qiS && k.qiS.key === key) return k.qiS.r;
      const r = {};
      for (let d = .5; d <= 1100 / 150 + .01; d += .75) for (let i = 0; i < 16; i++) {
        const an = i / 16 * Math.PI * 2, p = [a.pos[0] + DMath.cos(an) * d, a.pos[1] + DMath.sin(an) * d];
        if (p[0]! < 0 || p[1]! < 0 || p[0]! > 100 || p[1]! > 100) continue;
        const ty = qiAt(g, p); if (ty && !(r as Dict)[ty]) (r as Dict)[ty] = p;
      }
      k.qiS = { key, r }; return r;
    };
    // 고르기: 빠질 때 덤불(투명) · 마무리 지형(추가 피해) · 그 외 강(속박). 없는 원소는 다음 것
    const qiPick = (g: Game, a: MatchPlayer, tg: MatchPlayer | null) => { const s = qiScan(g, a), want = a.hp < .35 ? ['brush', 'river', 'terrain'] : tg && tg.hp < .5 ? ['terrain', 'river', 'brush'] : ['river', 'terrain', 'brush']; const el = want.find((x) => s[x]); return el ? { el, at: s[el] } : null; };
    // R 바람: 시전 방향 875 — 지나는 강 · 덤불 자리마다 충격파, 벽(근처)에 닿으면 멈추고 벽 테두리에 충격파
    const qiWave = (g: Game, from: Pt, to: Pt) => {
      const dx = to[0] - from[0], dy = to[1] - from[1], l = DMath.hypot(dx, dy) || 1, pts = []; let stop = null;
      for (let s = .5; s <= 875 / 150 + .01; s += .5) {
        const p = [from[0] + dx / l * s, from[1] + dy / l * s];
        if (Rift.wall(p) || K.wallNear(g, p, .9)) { stop = p; pts.push(p); break; }
        if (K.inRiver(p) || K.inBush(p)) pts.push(p);
      }
      return { pts, stop };
    };
    // 충격파에서 떨어진 거리 (맞지 않으면 null): 강 · 덤불 · 멈춘 자리 둘레 1.6 · 멈춘 벽 테두리(그 둘레 3 안에서 벽에 붙어 있으면)
    const qiNear = (g: Game, w: any, q: MatchPlayer) => {
      let d = 99; for (const p of w.pts) d = Math.min(d, Sim.dist(p, q.pos));
      if (d > 1.6 && w.stop && Sim.dist(w.stop, q.pos) < 3 && K.wallNear(g, q.pos, 1.3)) d = .3;
      return d <= 1.6 ? d : null;
    };
    K.def('Qiyana', {
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).el = 'terrain'; },   // W를 배운 뒤 부활하면 지형 원소
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { unhide(a, 'qiB'); ctx.r.p += qiRP(g, a, v); if (qiEl(a)) { const d = K.amt(a, 'W', v); if (d) ctx.r.m += d.m || 0; } },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[], ctx: any) {
          if (sk.key !== 'W' && !ctx.qiHide) unhide(a, 'qiB');   // 덤불 투명은 평타 · W 말고 스킬을 쓰면 풀린다
          if (!'QWE'.includes(sk.key)) return;
          const el = ctx.el0 !== undefined ? ctx.el0 : qiEl(a);
          for (const q of hits) { if (q.dead) continue; const b = qiRP(g, a, q); if (b) K.hurt(g, a, q, { p: b }, ctx.f, 'skill:P'); if (el && !q.dead) { const d = K.amt(a, 'W', q); if (d) K.hurt(g, a, q, d, ctx.f, 'skill:W'); } }
        },
        as(a: MatchPlayer, A: any, v: number) { return qiEl(a) ? v * (1 + .05 * rk(a, 'W')) : v; },
      },
      Q: { modes: {
        edge: { shape: 'line', r: 525, w: 140, hit: 'sure', need: (a: MatchPlayer) => !qiEl(a), fx: [{ dmg: 'Q', first: .75 }] },
        // 원소의 분노: 원소를 써서 강화 — 강: 속박 0.5초 + 둔화 / 지형: 체력 50% 아래 +60%(두 번째부터 +35%) / 덤불: 풀밭(3초) — 투명 + 이동 속도 20% (평타 · W 말고 스킬 · 풀밭을 벗어나면 풀린다)
        wrath: { shape: 'line', r: 925, w: 250, spd: 1600, need: (a: MatchPlayer) => !!qiEl(a),
          self: [{ call(g: Game, c: any) { c.el0 = qiEl(c.a); K.st(c.a).el = ''; } }],
          fx: [{ dmg: 'Q', first: .75, xf: (g: Game, c: any, q: MatchPlayer) => (c.el0 === 'terrain' && q.hp < .5 ? (c.hits[0] === q ? 1.6 : 1.8) : 1) },
            { if: (g: Game, c: any) => c.el0 === 'river', cc: 'root', dur: .5 }, { if: (g: Game, c: any) => c.el0 === 'river', slow: .2, dur: 1.5 }],
          after: [{ if: (g: Game, c: any) => c.el0 === 'brush', call(g: Game, c: any) {
            const a = c.a, t = K.t(g), at = [...a.pos]; c.qiHide = 1; hide(g, a, 3, 'qiB'); K.add(g, a, 'ms', .2, 3, a, { id: 'qiBm' });
            for (let i = 1; i <= 12; i++) K.later(g, t + i * .25, () => { if (!hidden(g, a, 'qiB')) { K.clear(a, (x: any) => x.id === 'qiBm'); return; } if (Sim.dist(a.pos, at) > 300 / 150) { unhide(a, 'qiB'); K.clear(a, (x: any) => x.id === 'qiBm'); } });
          } }] },
      } },
      // W 지형 변화: 원소 자리 쪽으로 300 돌진 · 원소 얻기 · Q 재사용 대기 초기화 · 왕실 특권 대상 초기화. 사거리 안에 원소가 없으면 못 쓴다
      W: { shape: 'point', r: 1100, hit: 'sure', kind: 'self', fx: [], need: (a: MatchPlayer, g: Game) => !!qiPick(g || K.g, a, null),
        self: [{ call(g: Game, c: any) {
          const a = c.a, tg = c.tg && c.tg !== a ? c.tg : null, pk = qiPick(g, a, tg); if (!pk) return;
          c.to = [...pk.at]; K.st(a).el = pk.el;
          a.cd2.Q = K.t(g); g.pl.forEach((q) => { if (q.side !== a.side) K.takeMark(q, 'qiP', a); });
        } }, { dash: 'point', d: 2 }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const t = K.t(g), tg = closest(near(foes, a, 8), a); if (!tg) return null; if (qiEl(a) && (a.cd2.Q || 0) <= t + .5) return null; const pk = qiPick(g, a, tg); return pk ? { v: .3, tg, to: [...pk.at] } : null; } },
      E: { shape: 'target', r: 650, hit: 'sure', self: [{ dash: 'target', d: 650 / 150, gap: .6 }], fx: [{ dmg: 'E' }] },
      // R 압도적인 재능: 넉백 375(벽은 못 넘는다) → 지나간 강 · 덤불과 닿은 벽 테두리에 충격파 — 근처 적 피해 + 기절 0.5~1초(충격파에 가까울수록 길게)
      //  지형이 없는 쪽으로 쏘면 넉백만 한다
      R: { shape: 'line', r: 875, w: 280, spd: 2000, use: ['engage'],
        self: [{ call(g: Game, c: any) { c.from = [...c.a.pos]; } }],
        fx: [{ move: 'away', d: 2.5, up: .3 }],
        after: [{ delay: .25, call(g: Game, c: any) {
          const a = c.a, w = qiWave(g, c.from, c.to), t = K.t(g);
          for (const q of g.pl) {
            if (q.side === a.side || q.dead || K.untargetable(q, t)) continue;
            const d = qiNear(g, w, q); if (d == null) continue;
            K.hurt(g, a, q, K.amt(a, 'R', q), c.f, 'skill:R'); K.add(g, q, 'stun', 1, 1 - .5 * Math.min(1, d / 1.6), a);
          }
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return qiNear(g, qiWave(g, a.pos, q.pos), q) != null ? Sim3.frac(a, q, K.amt(a, 'R', q)) : 0; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { const w = qiWave(g, a.pos, tg.pos); return (hits.length >= 2 ? .08 * hits.length : 0) - (w.pts.length ? 0 : .3); } },
    });

    // 퀸: 패시브 약점 표식(Q · E · R 하늘 공격 · 발러가 주기적으로) — 평타가 터뜨려 추가 피해 + W 공속 · 이동 속도 · Q 실명 새 · W 시야 · E 뛰어오르기(튕겨 물러남) · R 발러와 함께(빠른 이동) → 하늘 공격
    const qv = { mark: 'qv', n: 1, max: 1, dur: 4 };
    K.def('Quinn', {
      dm: { R: { t: 'p', b: [0, 0, 0], r: [[[70, 70, 70], 'ad']] } },
      P: {
        hit(g: Game, a: any, v: any, ctx: any) {
          const k = K.st(a), t = K.t(g); if (K.is(a, 'quinnR', t)) return;   // R 중에는 꺼짐
          let on = K.mark(v, 'qv', a); if (!on && t >= (k.pAt || 0)) { k.pAt = t + 8; on = 1; }   // 발러가 8초마다 표식
          if (!on) return;
          K.takeMark(v, 'qv', a); ctx.r.p += L(a, 10, 95) + L(a, .16, .5) * ctx.A.ad;
          const r = rk(a, 'W'); K.add(g, a, 'as', .15 + .13 * r, 2, a, { id: 'quinnWa' }); K.add(g, a, 'ms', .15 + .05 * r, 2, a, { id: 'quinnWm' });
        },
      },
      // Q 실명 공격: 첫 대상에서 멈춰 둘레 피해 · 첫 대상 표식
      //  엔진 한계: 챔피언 근시(1.75초 시야 축소)는 싸움 엔진이 시야로 대상을 고르지 않아 넣을 자리가 없다
      Q: { shape: 'line', r: 1050, w: 120, spd: 1550, stop: 1,
        hits(a: any, to: any, tg: any, foes: any) { return firstOn(a, to, foes, 1050, 120, 210); },
        fx: [{ dmg: 'Q' }, { ...qv, if: (g: Game, c: any, q: any) => c.hits[0] === q }] },
      // W 예리한 감각: 발러가 주변을 밝힌다 (은신 해제). 싸움 시작에 쓴다
      W: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) { g.pl.filter((q) => q.side !== c.a.side && !q.dead && D(q, c.a) < 14).forEach((q) => K.clear(q, (x: any) => x.type === 'stealth')); } }],
        when(g: Game, f: any, a: any, foes: any) { return near(foes, a, 14).length && g.t - f.t0 < 2 ? { v: .1, tg: a, to: [...a.pos] } : null; } },
      E: { shape: 'target', r: 600, hit: 'sure', self: [{ dash: 'target', gap: .6 }],
        fx: [{ dmg: 'E' }, qv, { move: 'away', d: .6, up: .3 }, { slow: .5, dur: 1 }],
        after: [{ dash: 'away', d: 3.5 }, { call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] },
      // R 적진으로: 2초 채널 → 이동 속도 70~130% (싸움 밖에서 다가갈 때) · 다시 쓰면 하늘 공격(주변 70% AD + 표식)
      R: { win: 12, stages: [
        { shape: 'self', kind: 'self', hit: 'sure', chan: 2, fx: [], need0: .05,
          end: [{ buff: 'quinnR', v: 1, dur: 12 }, { buff: 'ms', v: (g: Game, c: any) => .4 + .3 * rk(c.a, 'R'), dur: 12, id: 'quinnRm' }],
          when(g: Game, f: any, a: any, foes: any) { const n = closest(foes, a), d = n ? D(n, a) : 99; return d > 7 && d < 25 && a.hp > .3 && a.fled !== f.id ? { v: .3, tg: a, to: [...a.pos] } : null; } },
        { shape: 'self', rad: 700, hit: 'sure', gap: 2, need0: .05, fx: [{ dmg: 'R' }, qv],
          self: [{ call(g: Game, c: any) { K.clear(c.a, (x: any) => x.type === 'quinnR' || x.id === 'quinnRm'); } }] },
      ] },
    });

    const rakRfx = [{ dmg: 'R' }, { cc: 'charm', dur: 1, durF: (g: Game, c: any) => [1, 1.25, 1.5][rk(c.a, 'R') - 1] }, { slow: .75, dur: 1.5 }];
    const rakR = (g: Game, c: any) => {
      const a = c.a, t0 = K.t(g), k = K.st(a), R = (k.rkR = { until: t0 + 4, hit: new Set(), first: 0 });
      const bump = () => { const t = K.t(g); for (const q of g.pl) { if (q.side === a.side || q.dead || R.hit.has(q) || K.untargetable(q, t) || D(q, a) > 200 / 150 + .6) continue; R.hit.add(q); R.until += .25; if (!R.first) R.first = t; K.run(g, c, rakRfx, q); } };
      const step = () => {
        const t = K.t(g); if (a.dead || k.rkR !== R || t >= R.until - 1e-6) { if (k.rkR === R) k.rkR = null; return; }
        K.add(g, a, 'ms', .75, R.until - t, a, { id: 'rkRm' });
        bump();
        const tg = g.pl.filter((q) => q.side !== a.side && !q.dead && !R.hit.has(q) && !K.untargetable(q, t) && D(q, a) < 8).sort((x, y) => D(x, a) - D(y, a))[0], A = CStats.now(a);
        if (tg && A && K.canAct(a, t, 'mv')) {
          const ex = R.first ? .75 * Math.max(0, Math.min(1, 1 - (t - R.first - .5) / 1.5)) : 0;
          walk(g, a, tg.pos, Math.min(D(tg, a) - .3, A.ms * (1 + .75 + ex) * .25 / 150)); bump();
        }
        K.later(g, t + .25, step);
      };
      bump(); K.later(g, t0 + .25, step);
    };
    // 라칸: 패시브 깃털 보호막(주기, 맞힐수록 빨리) · Q 깃털(맞히면 3초 뒤 주변 아군 회복) · W 등장(도약 후 띄움) · E 아군에게 보호막 + 날아가기(5초 안 한 번 더) · R 매혹(이동 속도 · 부딪힌 적 매혹)
    K.def('Rakan', {
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).pAt = 0; },
        fight(g: Game, a: MatchPlayer) { const k = K.st(a), t = K.t(g); if (t < (k.pAt || 0)) return; k.pAt = t + L(a, 40, 14.5); const A = K.stat(a); Sim3.addShield(g, a, (L(a, 30, 225) + .95 * A.ap) / A.maxHP, 60); },
        hit(g: Game, a: MatchPlayer) { K.st(a).pAt -= 1; },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { K.st(a).pAt -= hits.length; },
      },
      // Q 깃털: 챔피언을 맞히면 라칸 둘레에 원 — 3초 뒤, 또는 그 전에 아군 챔피언이 원(400)에 들어오면 바로 라칸과 주변 아군 회복
      Q: { shape: 'line', r: 900, w: 130, spd: 1850, stop: 1, fx: [{ dmg: 'Q' }],
        after: [{ if: (g: Game, c: any) => c.hits.length > 0, call(g: Game, c: any) {
          const a = c.a, t = K.t(g), k = K.st(a), id = (k.rkQ = { t });
          const go = () => { k.rkQ = null; const v = L(a, 40, 210) + .55 * K.stat(a).ap; Sim.alive(g, a.side).filter((x: MatchPlayer) => D(x, a) < 400 / 150 + .8).forEach((x: MatchPlayer) => Sim3.heal(g, x, v)); };
          for (let i = 1; i <= 12; i++) K.later(g, t + i * .25, () => { if (a.dead || k.rkQ !== id) return; if (i === 12 || Sim.alive(g, a.side).some((x: MatchPlayer) => x !== a && D(x, a) < 400 / 150)) go(); });
        } }] },
      W: { shape: 'circle', r: 650, rad: 275, hit: 'sure', use: ['engage'], self: [{ dash: 'point', d: 650 / 150 }],
        fx: [{ delay: .25, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 275 / 150 + .9, dmg: 'W' }, { delay: .25, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 275 / 150 + .9, cc: 'knockup', dur: 1 }] },
      E: { win: 5, stages: [0, 1].map((i) => ({
        shape: 'ally', r: 700, hit: 'sure', kind: 'ally', to: 'ally', fx: [], gap: i ? .75 : .5,
        self: [{ shield: { b: [50, 75, 100, 125, 150], r: [[[70, 70, 70, 70, 70], 'ap']] }, dur: 3, to: 'ally' }, { dash: 'ally', d: 700 / 150 }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) {
          let best = null;
          for (const q of us) {
            if (q === a || q.dead || D(q, a) > 700 / 150 + .5) continue;
            const inc = Sim3.incoming(g, q, foes); let v = inc > 0 ? .15 + Math.min(.3, inc * 2) : 0;
            if (inc > 0 && Sim.isCarry(q)) v += .05;
            if (a.hp < .35 && near(foes, a, 3).length) v += .2;   // 아군 쪽으로 빠지기
            if (v > 0 && (!best || v > best.v)) best = { v, tg: q, to: [...q.pos], ally: [q] };
          }
          return best;
        } })) },
      // R 황홀한 질주: 4초 이동 속도 75% — 0.25초마다 아직 안 부딪힌 가장 가까운 적 쪽으로 달리고, 부딪힌 적마다 한 번 피해 + 매혹 1~1.5초 + 둔화 75%
      //  챔피언에 부딪힐 때마다 지속 0.25초 늘어남 · 처음 부딪히면 이동 속도 75% 더 (0.5초 뒤부터 1.5초에 걸쳐 줄어든다)
      R: { shape: 'self', rad: 300, hit: 'sure', kind: 'init', fx: [],
        self: [{ buff: 'ms', v: .75, dur: 4, id: 'rkRm' }, { call(g: Game, c: any) { rakR(g, c); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) {
          const n = near(foes, a, 4.5); if (!n.length) return null;
          if (f.size >= 4 && us.filter((q: MatchPlayer) => D(q, a) < 8).length < 2 && foes.length > 1) return null;
          const tg = closest(n, a); return { v: .4 + n.length * .1, tg, to: [...tg!.pos] };
        } },
    });

    // 람머스: 패시브 가시 껍질(방어 · 마저 → 공격력) · Q 가시 구르기(부딪히면 밀침 · 기절 · 둔화) · W 웅크리기(방어 · 마저 · 평타 반사) · E 도발 · R 도약 강타(둔화 · 여진, 구르기 중이면 띄움)
    const ramW = (a: any, t: any) => K.st(a).st.some((x: any) => x.id === 'ramW' && x.until > t);
    // Q 구르기 중인가 (최대 6초)
    const ramRoll = (g: Game, a: any) => { const r = K.st(a).roll; return !!r && r.until > K.t(g); };
    // 구르기: 0.25초마다 대상(없으면 가장 가까운 적) 쪽으로 — 이동 속도가 초당 25~39%씩 늘어 최대 150~235% · 적에 부딪히면 멈추고 둘레에 Q 효과
    //  행동 불가 상태이상 · 죽음 · W · 6초가 끝내고, R은 구르기를 쓴다 (R 쪽에서 끝낸다)
    const ramQ = (g: Game, c: any) => {
      const a = c.a, t0 = K.t(g), k = K.st(a), r = (k.roll = { until: t0 + 6, t0 });
      const hit = () => {
        const t = K.t(g), n = g.pl.filter((q) => q.side !== a.side && !q.dead && !K.untargetable(q, t) && D(q, a) < 1.1); if (!n.length) return false;
        k.roll = null; c.rolled = 1; c.hits = g.pl.filter((q) => q.side !== a.side && !q.dead && !K.untargetable(q, t) && D(q, a) < 250 / 150 + .8);
        c.hits.forEach((q: any) => K.run(g, c, K.S.Rammus.Q.fx, q)); return true;
      };
      const step = () => {
        const t = K.t(g); if (k.roll !== r) return;
        if (a.dead || t >= r.until - 1e-6 || (a.cc || 0) > t) { k.roll = null; return; }
        if (hit()) return;
        const tg = c.tg && c.tg !== a && !c.tg.dead && D(c.tg, a) < 12 ? c.tg : closest(g.pl.filter((q) => q.side !== a.side && !K.untargetable(q, t) && D(q, a) < 12), a), A = CStats.now(a);
        if (tg && A && K.canAct(a, t, 'mv')) { const b = Math.min(L(a, 1.5, 2.35), L(a, .25, .3917) * (t - r.t0)); walk(g, a, tg.pos, Math.min(D(tg, a) - .6, A.ms * (1 + b) * .25 / 150)); if (hit()) return; }
        K.later(g, t + .25, step);
      };
      K.later(g, t0 + .25, step);
    };
    K.def('Rammus', {
      P: {
        hit(g: Game, a: any, v: any, ctx: any) { const A = ctx.A, t = K.t(g); ctx.r.p += .15 * (A.arm * (1 + K.sum(a, 'arm', t)) + K.sum(a, 'armF', t) + A.mr * (1 + K.sum(a, 'mr', t)) + K.sum(a, 'mrF', t)); },
        // W 중 평타를 맞으면 15 + 방어 · 마저 10% 마법 피해
        take(g: Game, src: any, v: any, ctx: any) { if (src && src.side !== v.side && !src.dead && ctx.tag === 'auto' && ramW(v, K.t(g))) { const A = CStats.now(v); K.hurt(g, v, src, { m: 15 + .1 * (A.arm + A.mr) }, null, 'skill:W', { auto: true }); } },
      },
      // Q 가시 구르기: 굴러가서(ramQ) 처음 부딪힌 적 둘레에 피해 · 밀침 125 · 기절 0.4초 · 둔화 40~80% 1초. W를 끝낸다
      //  fx는 부딪힐 때 돈다 (시전 때는 c.rolled가 없어 건너뛴다 — 값 매기기는 그대로 읽는다)
      Q: { shape: 'circle', r: 1000, rad: 250, hit: 'sure', kind: 'dash',
        hits(a: any, to: any, tg: any, foes: any) { return D(tg, a) < 1000 / 150 + 1 ? foes.filter((q: any) => Sim.dist(q.pos, tg.pos) < 250 / 150 + .8) : []; },
        self: [{ call(g: Game, c: any) { K.clear(c.a, (x: any) => (x.id || '').startsWith('ramW')); ramQ(g, c); } }],
        fx: [{ if: (g: Game, c: any) => c.rolled, dmg: 'Q' }, { if: (g: Game, c: any) => c.rolled, cc: 'stun', dur: .4 }, { if: (g: Game, c: any) => c.rolled, move: 'away', d: 125 / 150 },
          { if: (g: Game, c: any) => c.rolled, debuff: 'ms', v: (g: Game, c: any) => -(.3 + .1 * rk(c.a, 'Q')), dur: 1, id: 'ramQs' }] },
      W: { shape: 'self', kind: 'self', hit: 'sure', fx: [], use: ['buff'], v: .3,
        self: [{ call(g: Game, c: any) { const a = c.a, r = rk(a, 'W'); K.st(a).roll = null; K.add(g, a, 'ramW', 1, 7, a, { id: 'ramW' }); K.add(g, a, 'arm', .225 + .075 * r, 7, a, { id: 'ramWa' }); K.add(g, a, 'armF', 22 + 5 * r, 7, a, { id: 'ramWaf' }); K.add(g, a, 'mr', .225 + .075 * r, 7, a, { id: 'ramWm' }); K.add(g, a, 'mrF', 22 + 5 * r, 7, a, { id: 'ramWmf' }); } }] },
      E: { shape: 'target', r: 325, hit: 'sure', fx: [{ cc: 'taunt', dur: 1, durF: (g: Game, c: any) => 1 + .2 * rk(c.a, 'E') }] },
      R: { shape: 'circle', r: 800, rad: 400, hit: 'sure', kind: 'init', use: ['engage'],
        self: [{ call(g: Game, c: any) { c.roll = ramRoll(g, c.a); } }, { buff: 'unstop', v: 1, dur: .75 }, { dash: 'point', d: 800 / 150 }],
        fx: [{ dmg: 'R' }, { debuff: 'ms', v: (g: Game, c: any) => -(.2 + .1 * rk(c.a, 'R')), dur: 1.5, id: 'ramR' },
          // 구르기 중이면 가운데 띄움 + Q 피해 (구르기는 착지 뒤 끝난다)
          { if: (g: Game, c: any) => c.roll, cc: 'knockup', dur: .75 }, { if: (g: Game, c: any) => c.roll, ifEst: false, dmg: 'Q' }],
        after: [{ call(g: Game, c: any) { K.st(c.a).roll = null; } },{ zone: { rad: 400, dur: 3.5, every: 1, at: 'to', fx: [{ debuff: 'ms', v: (g: Game, c: any) => -(.2 + .1 * rk(c.a, 'R')), dur: 1.5, id: 'ramR' }] } }] },
    });

    // 렉사이: 분노(평타 · 스킬 적중 25) · 땅 위(Q 여왕의 분노 3타 · W 파고들기 · E 분노 물기) ↔ 땅속(Q2 먹잇감 추적 · W2 솟구치기 띄움 · E2 땅굴) · R 공허 돌진(표식 대상)
    const rsFury = (a: MatchPlayer, n: number) => { const k = K.st(a); k.res = Math.min(100, k.res + n); };
    K.def('RekSai', {
      forms: 1, alt: 'B', resMax: 100,
      dm: {
        Q2: { t: 'm', b: [50, 80, 110, 140, 170], r: [[[25, 25, 25, 25, 25], 'bad'], [[70, 70, 70, 70, 70], 'ap']] },
        W2: { t: 'm', b: [30, 55, 80, 105, 130], r: [[[80, 80, 80, 80, 80], 'ap']] },
        ET: { t: 't', b: [100, 135, 170, 205, 240], r: [[[80, 80, 80, 80, 80], 'bad']] },   // 분노 가득: 125% 고정 피해
      },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          rsFury(a, 25); K.addMark(g, a, v, 'prey', 1, 1, 5);
          // 땅속에서 평타 명령 = 솟구치기 (띄움)
          const k = K.st(a); if (k.form === 'B') { k.form = ''; K.clear(a, (x: any) => x.id === 'rsB'); a.cd2.W2 = K.t(g) + 1; K.run(g, { g, a, f: ctx.f, key: 'W2', rk: 'W', foes: [], us: [], hits: [v] }, K.S.RekSai.W2.fx, v); }
        },
        // R 패시브: 피해 준 챔피언에 먹잇감 표식 5초 (평타 · 스킬 적중)
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[], ctx: any) { if (hits.length && !ctx.noFury) rsFury(a, 25 * hits.length); hits.forEach((q: MatchPlayer) => { if (!q.dead) K.addMark(g, a, q, 'prey', 1, 1, 5); }); },
        tick(g: Game, a: MatchPlayer) { if (!g.fights.some((f) => f.mem.has(a))) K.st(a).res = Math.max(0, K.st(a).res - 20); },
      },
      Q: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .3, fx: [],
        self: [{ buff: 'as', v: .35, dur: 3 },
          { next: { n: 3, dur: 3, add: 'Q', fx: [{ call(g: Game, c: any, q: MatchPlayer) { g.pl.filter((x) => x.side !== c.a.side && x !== q && !x.dead && Sim.dist(x.pos, q.pos) < 1.8).forEach((x) => K.hurt(g, c.a, x, K.amt(c.a, 'Q', x), null, 'skill:Q')); } }] } },
          { call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * 2; } },
      // W 파고들기: 땅속으로 (이동 속도) · 분노를 3초에 걸쳐 써서 회복 (분노 100에 최대 체력 10~20%) — 땅 위로 나오면 멈춘다
      W: { shape: 'self', kind: 'self', hit: 'sure', cd: 4, cdFix: 1, fx: [],
        self: [{ form: 'B' }, { buff: 'ms', v: .07, dur: 30, id: 'rsB' },
          { call(g: Game, c: any) {
            const a = c.a, k = K.st(a), t = K.t(g); if (!(k.res > 0)) return; const per = k.res / 12, id = (k.rsH = { t });
            for (let i = 1; i <= 12; i++) K.later(g, t + i * .25, () => {
              if (a.dead || k.rsH !== id || k.form !== 'B') return; const u = Math.min(per, k.res); if (!(u > 0)) return;
              k.res -= u; Sim3.heal(g, a, u / 100 * L(a, .1, .2) * Sim3.maxHP(a));
            });
          } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const n = closest(foes, a); if (!n) return null; const d = D(n, a), t = K.t(g);
          if (d > 3 && d < 9 && (a.cd2.E2 || 0) <= t) return { v: .3, tg: a, to: [...a.pos] };   // 땅굴로 파고들기
          if (a.hp < .5 && K.st(a).res >= 60 && d > 2.5) return { v: .25, tg: a, to: [...a.pos] };
          return null;
        } },
      E: { shape: 'target', r: 225, hit: 'sure',
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { const k = K.st(c.a); if (k.res >= 100) { K.hurt(g, c.a, q, K.amt(c.a, 'ET', q, 'E'), c.f, 'skill:E'); k.res = 0; c.noFury = 1; } else K.hurt(g, c.a, q, K.amt(c.a, 'E', q), c.f, 'skill:E'); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.st(a).res >= 100 ? K.amt(a, 'ET', q, 'E') : K.amt(a, 'E', q)); } },
      Q2: { shape: 'line', r: 1500, w: 130, spd: 1950, stop: 1, rk: 'Q',
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return firstOn(a, to, foes, 1500, 130, 150); }, fx: [{ dmg: 'Q2' }] },
      // W2 솟구치기: 둘레 피해 + 띄움 1초 (같은 대상은 잠시 다시 안 뜸) · 땅 위로
      W2: { shape: 'self', rad: 220, hit: 'sure', rk: 'W', cd: 1, cdFix: 1,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return foes.filter((q: MatchPlayer) => D(q, a) < 220 / 150 + 1); },
        fx: [{ dmg: 'W2' }, { if: (g: Game, c: any, q: MatchPlayer) => !K.mark(q, 'rsUp', c.a), cc: 'knockup', dur: 1 }, { mark: 'rsUp', n: 1, max: 1, dur: 10 }],
        after: [{ form: '' }, { call(g: Game, c: any) { K.clear(c.a, (x: any) => x.id === 'rsB'); } }] },
      // E2 땅굴: 지정 방향으로 돌진 (다가가기 / 빠지기)
      E2: { rk: 'E', modes: {
        go: { shape: 'line', r: 850, hit: 'sure', kind: 'dash', fx: [], self: [{ dash: 'target', d: 850 / 150, gap: .8 }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = closest(foes, a); if (!n) return null; const d = D(n, a); return d > 2.5 && d < 850 / 150 + 1.5 && a.hp > .35 ? { v: .3, tg: n, to: [...n.pos] } : null; } },
        out: { shape: 'line', r: 850, hit: 'sure', kind: 'dash', fx: [], use: ['fled'], self: [{ dash: 'back', d: 850 / 150 }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { return a.hp < .3 && near(foes, a, 4).length ? { v: .4, tg: a, to: [...a.pos] } : null; } },
      } },
      // R 공허 돌진: 먹잇감 표식 대상만 · 0.9초 땅속(대상 지정 불가 · 밀어내기 면역) 뒤 덮쳐 피해 · 땅 위로
      R: { shape: 'target', r: 1500, hit: 'sure', kind: 'dash', form: '*',
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer) { return K.mark(tg, 'prey', a) && D(tg, a) < 1500 / 150 + 1 ? [tg] : []; },
        self: [{ buff: 'untarget', v: 1, dur: .9 }, { buff: 'unstop', v: 1, dur: .9 }],
        fx: [{ delay: .75, call(g: Game, c: any, q: MatchPlayer) { const a = c.a; Sim3.moveToward(g, a, q.pos, Math.max(0, D(q, a) - .6)); K.hurt(g, a, q, K.amt(a, 'R', q), c.f, 'skill:R'); const k = K.st(a); if (k.form === 'B') { k.form = ''; K.clear(a, (x: any) => x.id === 'rsB'); a.cd2.W2 = Math.max(a.cd2.W2 || 0, K.t(g) + 1); } } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return tg.hp < .45 ? .15 : 0; } },
    });

    // 렐: 패시브 방어 · 마저 깎아 가져오기(5중첩) · Q 보호막 파괴 + 기절 · W 타고(내려찍기 기절 · 띄움, 보호막) ↔ 내림(다시 올라타기: 다음 평타 기절) · E 아군과 함께 이동 속도 + 다음 공격 폭발 · R 자기장 폭풍(끌어당김)
    const rellShred = (g: Game, a: MatchPlayer, q: MatchPlayer) => {
      if (q.dead || q.side === a.side) return; const n = K.addMark(g, a, q, 'rellP', 1, 5, 5), V = CStats.now(q);
      K.add(g, q, 'arm', -.03 * n, 5, a, { id: 'rellPa' }); K.add(g, q, 'mr', -.03 * n, 5, a, { id: 'rellPm' });
      K.add(g, a, 'armF', .03 * n * V.arm, 5, a, { id: 'rellGa' + q.c }); K.add(g, a, 'mrF', .03 * n * V.mr, 5, a, { id: 'rellGm' + q.c });
    };
    const rellTilt = (g: Game, a: MatchPlayer, q: MatchPlayer, f: Fight | null) => { const k = K.st(a); if (!(k.rellE > K.t(g)) || q.dead) return; k.rellE = 0; K.hurt(g, a, q, K.amt(a, 'E', q), f, 'skill:E'); };
    K.def('Rell', {
      forms: 1, alt: 'D',
      dm: { W2: { t: 'm', b: [10, 25, 40, 55, 70], r: [[[40, 40, 40, 40, 40], 'ap']] } },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const A = ctx.A; ctx.r.m += .05 * (A.arm + A.mr); rellShred(g, a, v); rellTilt(g, a, v, ctx.f); },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { hits.forEach((q: MatchPlayer) => rellShred(g, a, q)); },
        as(a: MatchPlayer, A: any, v: number) { return K.st(a).form === 'D' ? v * 1.2 : v; },   // 내린 상태: 공속 20%
      },
      Q: { shape: 'line', r: 600, w: 150, form: '*', ct: .35, self: [{ dash: 'target', d: .7, gap: 1.2 }],
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { if (q.sh) q.sh = null; } }, { dmg: 'Q' }, { cc: 'stun', dur: .65 }, { call(g: Game, c: any, q: MatchPlayer) { rellTilt(g, c.a, q, c.f); } }] },
      // W 내려찍기 (탄 상태): 지점으로 도약 · 보호막 · 기절 0.8 + 띄움 0.4 → 내린 상태 (방어 · 마저 15%)
      W: { shape: 'circle', r: 400, rad: 200, hit: 'sure', use: ['engage'],
        self: [{ shield: { b: [20, 40, 60, 80, 100], r: [[[13, 13, 13, 13, 13], 'hp']] }, dur: 10 }, { dash: 'point', d: 400 / 150 + .5 }, { form: 'D' },
          { buff: 'arm', v: .15, dur: 999, id: 'rellD' }, { buff: 'mr', v: .15, dur: 999, id: 'rellDm' }],
        fx: [{ dmg: 'W' }, { cc: 'stun', dur: .8 }, { cc: 'knockup', dur: .4 }] },
      // W2 올라타기 (내린 상태): 이동 속도 · 다음 평타가 돌진해 추가 마법 피해 + 기절 0.6 + 밀침
      W2: { shape: 'self', kind: 'self', hit: 'sure', rk: 'W', cd: 10, fx: [],
        self: [{ form: '' }, { call(g: Game, c: any) { K.clear(c.a, (x: any) => x.id === 'rellD' || x.id === 'rellDm'); } }, { buff: 'ms', v: .3, dur: 2 },
          { next: { n: 1, dur: 3.5, add: 'W2', fx: [{ cc: 'stun', dur: .6 }, { move: 'away', d: 1 }] } }, { call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = closest(foes, a); if (!n) return null; return D(n, a) < 3.5 ? { v: .3, tg: a, to: [...a.pos] } : D(n, a) > 6 ? { v: .1, tg: a, to: [...a.pos] } : null; } },
      E: { shape: 'ally', r: 1200, hit: 'sure', kind: 'ally', to: 'ally', form: '*', use: ['buff'], v: .25, fx: [],
        self: [{ buff: 'ms', v: .25, dur: 3 }, { buff: 'ms', v: .25, dur: 3, to: 'ally' }, { call(g: Game, c: any) { K.st(c.a).rellE = K.t(g) + 5; } }] },
      // R 자기장 폭풍: 주변 적 끌어당김 → 2초 동안 0.25초마다 피해(합계 R의 8분의 1씩) + 끌어당김
      R: { shape: 'self', rad: 400, hit: 'sure', kind: 'init', form: '*', use: ['engage'],
        fx: [{ cc: 'pull', dur: .5, d: 1.5 }],
        after: [{ zone: { rad: 400, dur: 2, every: .25, at: 'self', follow: 1, fx: [{ dmg: 'R', x: 1 / 8 }, { move: 'toward', d: .2 }] } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return hits.length >= 2 ? .06 * hits.length : 0; } },
    });

    // 레나타: 패시브 영향력(평타 표식 · 아군이 터뜨림) · Q 악수(속박 → 다시 쓰면 던지기) · W 긴급 구제(공속 · 이속, 죽을 피해에 되살아나 불타기) · E 충성 프로그램(적 피해 · 둔화 / 아군 보호막) · R 적대적 인수(광폭화)
    const levD = (a: MatchPlayer, q: MatchPlayer) => (L(a, .01, .02) + .02 * K.stat(a).ap / 100) * Sim3.maxHP(q);
    const renBail = (g: Game, c: any) => {
      const q = K.who(g, c, 'ally')[0]; if (!q || q.dead) return;
      const t = K.t(g), r = rk(c.a, 'W'), f0 = c.f;
      K.add(g, q, 'as', .075 + .075 * r, 5, c.a, { id: 'renWas' }); K.add(g, q, 'ms', .11 + .04 * r, 5, c.a, { id: 'renWms' });
      K.add(g, q, 'revive', 1, 5, c.a, { id: 'renW' });
      const k = K.st(q); k.renB = 0;
      // 되살아났는지 0.25초마다 확인 → 엔진 부활의 정지 · 지정 불가를 풀고, 최대 체력 10%씩 0.264초마다 불탄다
      //  불타는 동안 적 챔피언 처치에 관여하면(처치 · 도움) 불이 꺼지고 체력 20%로 산다
      for (let i = 1; i <= 20; i++) K.later(g, t + i * .25, () => {
        if (q.dead || k.renB) return; const t2 = K.t(g);
        if (k.st.some((x: any) => x.id === 'renW' && x.type === 'revive' && x.until > t2)) return;
        if (!k.st.some((x: any) => x.type === 'stasis' && x.until > t2)) return;
        k.renB = 1; K.clear(q, (x: any) => (x.type === 'stasis' && String(x.id).startsWith('rev:')) || x.id === q.c + ':stasis' || x.id === q.c + ':untarget'); q.stasis = 0;
        const td0 = (q.k || 0) + (q.a || 0);
        const burn = () => {
          if (q.dead) return;
          if ((q.k || 0) + (q.a || 0) > td0) { q.hp = .2; return; }
          q.hp -= .095;
          if (q.hp <= .02) { q.hp = .02; const kl = g.pl.filter((x) => x.side !== q.side && !x.dead).sort((x, y) => D(x, q) - D(y, q))[0]; Sim3.deal(g, kl || c.a, q, 1, g.fights.find((x) => x.mem.has(q)) || f0, { tag: 'skill:W' }); return; }
          K.later(g, K.t(g) + .25, burn);
        };
        K.later(g, t2 + .25, burn);
      });
    };
    // 광폭화: 공속 100% 늘어 가장 가까운 자기 편 챔피언을 평타로 친다 (사거리 밖이면 걸어간다). 평타 한 번 = 그 챔피언의 공격력(치명타 기댓값), 공속대로
    //  처치는 레나타 몫이라 레나타의 R 피해로 센다. 정화 등으로 풀리면(도발 상태가 없으면) 멈춘다
    const renBerserk = (g: Game, c: any, q: MatchPlayer) => {
      const t = K.t(g), dur = [1.25, 1.75, 2.25][rk(c.a, 'R') - 1]; let acc = .5;
      for (let s = .25; s <= dur! + 1e-6; s += .25) K.later(g, t + s, () => {
        const t2 = K.t(g); if (q.dead || !K.is(q, 'taunt', t2)) return;
        const Q = CStats.now(q), al = g.pl.filter((x) => x.side === q.side && x !== q && !x.dead && !K.untargetable(x, t2) && D(x, q) < 8).sort((x, y) => D(x, q) - D(y, q))[0]; if (!al || !Q) return;
        const rng = Math.max(1, q.rng || 1); if (D(al, q) > rng + .5) { walk(g, q, al.pos, Math.min(D(al, q) - rng, Q.ms * .25 / 150)); return; }
        acc += Math.min(2.5, Q.as * 2) * .25;
        while (acc >= 1 && !al.dead) { acc -= 1; K.hurt(g, c.a, al, { p: Q.ad * (1 + Q.crit * (Q.critX || .75)) }, null, 'skill:R', { auto: true }); }
      });
    };
    K.def('Renata', {
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(a); if (k.lev && k.lev !== v) K.takeMark(k.lev, 'lev', a); if (!K.mark(v, 'lev', a)) ctx.r.m += levD(a, v); K.addMark(g, a, v, 'lev', 1, 1, 6); k.lev = v; },
        // 아군 챔피언이 표식 대상에게 피해(평타 · 스킬)를 주면 터진다: 아래 take 훅
      },
      Q: { win: 1, stages: [
        { shape: 'line', r: 900, w: 140, spd: 1450, stop: 1, fx: [{ dmg: 'Q' }, { cc: 'root', dur: 1 }, { call(g: Game, c: any, q: MatchPlayer) { K.st(c.a).hk = { q, until: K.t(g) + 1 }; } }] },
        // 다시 쓰기: 묶인 대상을 우리 편 쪽으로 던진다 — 지나는 적 피해 + 기절 0.5초
        { shape: 'self', kind: 'self', hit: 'sure', gap: .5,
          hits(a: any, to: any, tg: any) { const h = K.st(a).hk; return h && h.q === tg && h.until > K.t(K.g) && !tg.dead ? [tg] : []; },
          fx: [{ move: 'ally', d: 3.3, coll: [{ dmg: 'Q' }, { cc: 'stun', dur: .5 }] }],
          when(g: Game, f: Fight, a: MatchPlayer) { const h = K.st(a).hk; if (!h || h.until <= K.t(g) || h.q.dead) return null; return part({ v: .25, tg: h.q, to: [...h.q.pos], hits: [h.q] }); } },
      ] },
      W: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally', use: ['save'], saveHp: .3, fx: [], self: [{ call: renBail }] },
      E: { shape: 'line', r: 800, w: 220, spd: 1450, fx: [{ dmg: 'E' }, { slow: .3, dur: 2 }],
        after: [{ call(g: Game, c: any) { const a = c.a, v = [50, 65, 80, 95, 110][rk(a, 'E') - 1]! + .5 * K.stat(a).ap; Sim.alive(g, a.side).filter((x: MatchPlayer) => x === a || Sim3.seg(a.pos, c.to, x.pos) < 1.6 || D(x, a) < 2.2).forEach((x: MatchPlayer) => Sim3.addShield(g, x, v / Sim3.maxHP(x), 3)); } }] },
      // R 적대적 인수: 광폭화 1.25/1.75/2.25초 — 스스로 행동 못 하고 자기 편을 친다 (renBerserk)
      //  설계: 엔진에 광폭화 상태가 없어 같은 '행동 불가' 눈금인 도발로 건다 (정화 · 저항은 도발과 같게 받는다)
      R: { shape: 'line', r: 2000, w: 500, spd: 650, use: ['engage'],
        fx: [{ cc: 'taunt', dur: 1, durF: (g: Game, c: any) => [1.25, 1.75, 2.25][rk(c.a, 'R') - 1] }, { call(g: Game, c: any, q: MatchPlayer) { renBerserk(g, c, q); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return hits.length >= 2 ? .1 * hits.length : -.1; } },
    });

    // 레나타 영향력 터뜨리기: 레나타 편 다른 챔피언이 표식 대상에게 피해를 주면 (지속 피해는 빼고)
    if (typeof Sim3 !== 'undefined' && Sim3.hook) Sim3.hook('take', (g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) => {
      if (!a || !v || !v.k3 || a.side === v.side || !(ctx.fr > 0) || /^dot/.test(ctx.tag || '')) return;
      const t = K.t(g);
      for (const [id, m] of Object.entries(v.k3.mk) as [string, any][]) {
        if (!id.startsWith('lev:Renata') || !(m.until > t) || !m.src || m.src === a || m.src.side !== a.side || m.src.dead) continue;
        delete v.k3.mk[id]; K.hurt(g, m.src, v, { m: levD(m.src, v) }, null, 'skill:P');
      }
    });

    // 레넥톤: 분노(평타 5 · 스킬 적중) — 50 이상이면 다음 기본 스킬 강화 · Q 회복 베기 · W 기절 (강화: 3타 · 보호막 파괴 · 1.5초) · E 자르고(맞히면) 토막내기(강화: 추가 피해 · 방어구 감소) · R 지배자의 분노(체력 · 주변 피해 · 분노)
    const rnF = (a: MatchPlayer, n: number) => { const k = K.st(a); k.res = Math.min(100, k.res + n * (a.hp < .5 ? 1.5 : 1)); };
    const rnEmp = { call(g: Game, c: any) { c.emp = K.st(c.a).res >= 50; } };
    const rnHits = (a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) => { const e = aheadP(a, to as Pt, 3); return foes.filter((q: MatchPlayer) => Sim3.seg(a.pos, e, q.pos) < 1.2); };
    K.def('Renekton', {
      resMax: 100,
      dm: {
        QE: { t: 'p', b: [90, 135, 180, 225, 270], r: [[[140, 140, 140, 140, 140], 'bad']] },
        EE: { t: 'p', b: [30, 45, 60, 75, 90], r: [[[45, 45, 45, 45, 45], 'bad']] },
      },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          rnF(a, 5);
          // W 약자 사냥이 걸린 평타: 두 번(강화 세 번) 쳐서 W 피해로 바꾸고 기절 0.75초(강화 1.5초 · 보호막 파괴). 두 번째 타격 분노 5 + 챔피언 10
          const k = K.st(a), w = k.rnW; if (!w || w.until <= K.t(g)) return; k.rnW = null;
          const d = K.amt(a, 'W', v); if (d) ctx.r.p = d.p * (w.emp ? 1.5 : 1) + (ctx.crit ? ctx.A.ad * (ctx.A.critX || .75) : 0);
          if (w.emp) v.sh = null; else rnF(a, 15);
          K.add(g, v, 'stun', 1, w.emp ? 1.5 : .75, a);
        },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[], ctx: any) {
          const k = K.st(a); if (ctx.emp) { k.res = Math.max(0, k.res - 50); return; }   // 강화 스킬은 분노를 만들지 않는다
          if ('QE'.includes(sk.key)) rnF(a, Math.min(30, 10 * hits.length));
        },
        // R 중 초당 분노 5 (75까지)
        tick(g: Game, a: MatchPlayer) { const k = K.st(a); if (!g.fights.some((f) => f.mem.has(a))) k.res = Math.max(0, k.res - 4); else if (K.is(a, 'renR', K.t(g)) && k.res < 75) k.res = Math.min(75, k.res + 5); },
      },
      Q: { shape: 'self', rad: 325, hit: 'sure', self: [rnEmp],
        fx: [{ dmg: 'Q', if: (g: Game, c: any) => !c.emp }, { dmg: 'QE', rk: 'Q', if: (g: Game, c: any) => c.emp, ifEst: false }],
        after: [{ call(g: Game, c: any) { const a = c.a, r = rk(a, 'Q'), n = c.hits.length; if (!n) return; let h = (4 + 8 * r + .17 * K.stat(a).bonusAD) * n, cap = 25 + 25 * r; if (c.emp) { h *= 3; cap *= 4; } Sim3.heal(g, a, Math.min(h, cap)); } }] },
      // W 약자 사냥: 다음 평타(7초 안)를 강화하고 평타 타이머 초기화 — 효과는 P.hit. fx는 값 매기기용 (if가 거짓이라 시전 때는 안 돈다)
      W: { shape: 'target', r: 250, hit: 'sure', self: [rnEmp, { call(g: Game, c: any) { K.st(c.a).rnW = { until: K.t(g) + 7, emp: c.emp }; } }],
        fx: [{ if: () => false, dmg: 'W', xf: (g: Game, c: any) => (c.emp ? 1.5 : 1) }, { if: () => false, cc: 'stun', dur: .75 }],
        after: [{ call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] },
      E: { win: 4, stages: [
        { shape: 'line', r: 450, w: 200, hit: 'sure', kind: 'dash', hits: rnHits,
          self: [{ call(g: Game, c: any) { ahead(g, c.a, c.to, 3); } }], fx: [{ dmg: 'E' }],
          after: [{ call(g: Game, c: any) { K.st(c.a).slice = c.hits.length ? K.t(g) + 4 : 0; } }] },
        { shape: 'line', r: 450, w: 200, hit: 'sure', kind: 'dash', gap: .5, hits: rnHits,
          self: [rnEmp, { call(g: Game, c: any) { if (c.tg && c.tg !== c.a) ahead(g, c.a, c.to, 3); } }],
          fx: [{ dmg: 'E' }, { if: (g: Game, c: any) => c.emp, ifEst: false, dmg: 'EE', rk: 'E' }, { if: (g: Game, c: any) => c.emp, debuff: 'arm', v: (g: Game, c: any) => -(.225 + .025 * rk(c.a, 'E')), dur: 4, id: 'renEarm' }],
          // 토막내기는 자르기가 맞았을 때만. 체력이 낮으면 빠지는 데 쓴다
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { if (!(K.st(a).slice > K.t(g))) return null; if (a.hp < .3 && near(foes, a, 4).length) return part({ v: .35, esc: true, to: Sim.toward(a.pos, a.side, 3), tg: a, hits: [] }); return {}; } },
      ] },
      // R 지배자의 분노: 15초 — 추가 체력 300~700(영구 스탯으로 더했다가 15초 뒤 뺀다, 그때 체력은 최대 체력까지만) · 분노 20 + 초당 5 · 주변 0.5초마다 마법 피해 (합계의 30분의 1씩)
      R: { shape: 'self', rad: 375, hit: 'sure', kind: 'self', fx: [],
        self: [{ call(g: Game, c: any) { const a = c.a, v = [300, 500, 700][rk(a, 'R') - 1]; K.addX(g, a, 'hp', v); K.later(g, K.t(g) + 15, () => K.addX(g, a, 'hp', -v!)); rnF(a, 20); } }, { buff: 'renR', v: 1, dur: 15 },
          { zone: { rad: 375, dur: 15, every: .5, at: 'self', follow: 1, fx: [{ dmg: 'R', x: 1 / 30 }] } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = near(foes, a, 4).length; return n && (f.size >= 4 || a.hp < .6) ? { v: .4 + n * .05, tg: a, to: [...a.pos] } : null; } },
    });

    // 렝가: 사나움(기본 스킬 1, 4면 다음 기본 스킬 강화 + 이동 속도) · 덤불 · 은신 도약 · 전리품(처치한 챔피언 수 → 추가 공격력) · Q 흉포함 · W 전투의 포효(회색 체력 회복, 강화: 정화) · E 올가미(강화: 속박) · R 사냥의 전율(이동 속도 · 위장 · 다음 평타)
    const rgFer = (a: any) => K.st(a).res >= 4;
    const rgEmp = { call(g: Game, c: any) { c.emp = rgFer(c.a); } };
    const rgLeap = (g: Game, a: any, foes: any) => { const n = closest(foes.filter((q: any) => D(q, a) < 725 / 150 + 1 && !K.untargetable(q, K.t(g))), a); if (!n) return; Sim3.moveToward(g, a, n.pos, Math.max(0, D(n, a) - .7)); };
    // 덤불: 서 있는 자리가 덤불이거나 한 걸음(1.5) 안에 덤불이 있다 (싸움 직전 덤불로 들어가 기다린다)
    const rgBush = (a: any) => K.inBush(a.pos) || [0, 1, 2, 3, 4, 5, 6, 7].some((i) => K.inBush([a.pos[0] + DMath.cos(i * Math.PI / 4) * 1.5, a.pos[1] + DMath.sin(i * Math.PI / 4) * 1.5]));
    // R이 끝난다 (평타 · Q 말고 스킬): 위장 · 이동 속도 · 다음 평타 강화
    const rgREnd = (a: any) => K.clear(a, (x: any) => x.type === 'rgR' || x.id === 'rgRu' || x.id === 'rgRm');
    // R: 2초 뒤 위장 → 0.25초마다 도약 거리(725) 안 적을 찾아 도약 (평타 사거리 안이면 도약하지 않는다). 도약 = 평타라 위장이 풀린다
    const rgR = (g: Game, c: any) => {
      const a = c.a, t0 = K.t(g), dur = [12, 16, 20][rk(a, 'R') - 1], k = K.st(a), id = (k.rgRid = { t0 });
      K.later(g, t0 + 2, () => {
        if (a.dead || k.rgRid !== id || !K.is(a, 'rgR', K.t(g))) return;
        hide(g, a, t0 + dur - K.t(g), 'rgRu');
        const look = () => {
          const t = K.t(g); if (a.dead || k.rgRid !== id || !hidden(g, a, 'rgRu')) return;
          const foes = g.pl.filter((q) => q.side !== a.side && !q.dead && (!c.f || c.f.mem.has(q) || D(q, a) < 8));
          const n = closest(foes.filter((q) => !K.untargetable(q, t)), a);
          if (n && D(n, a) < 725 / 150 + 1 && K.canAct(a, t, 'dash')) { if (D(n, a) > a.rng + .3) rgLeap(g, a, foes); a.atkT = Math.max(a.atkT || 0, 1); return; }
          K.later(g, t + .25, look);
        };
        look();
      });
    };
    K.def('Rengar', {
      resMax: 4,
      P: {
        cast(g: Game, a: any, sk: any, hits: any, ctx: any) {
          if ('WE'.includes(sk.key)) rgREnd(a);   // Q 말고 스킬을 쓰면 R이 끝난다
          if (hits.length) K.st(a).cbt = K.t(g);
          if (!'QWE'.includes(sk.key)) return; const k = K.st(a); if (ctx.emp) { k.res = 0; K.add(g, a, 'ms', L(a, .3, .5), 1.5, a, { id: 'rgFer' }); } else k.res = Math.min(4, k.res + 1);
        },
        take(g: Game, src: any, v: any, ctx: any) { const k = K.st(v), t = K.t(g); if (!/^dot/.test(ctx.tag || '')) k.cbt = t; (k.gr ||= []).push([t, ctx.fr]); if (k.gr.length > 12) k.gr = k.gr.filter((x: any) => t - x[0] < 1.5); },
        kill(g: Game, a: any, v: any) { (K.st(a).tro ||= new Set()).add(v.c); },
        // 싸움 시작: 전리품 공격력 · 덤불(근처 덤불 포함) 또는 R 위장이면 가까운 적에게 도약 (+사나움 1)
        fight(g: Game, a: any, f: any) {
          const k = K.st(a), n = Math.min(6, (k.tro || new Set()).size), A = CStats.now(a);
          if (n && A) K.add(g, a, 'adF', A.bonusAD * n * n / 100, 999, a, { id: 'rgTro' });
          if (hidden(g, a, 'rgRu') || rgBush(a)) { const foes = g.pl.filter((q) => q.side !== a.side && !q.dead && f.mem.has(q)); const p0 = [...a.pos]; rgLeap(g, a, foes); if (Sim.dist(p0, a.pos) > .3) k.res = Math.min(4, k.res + 1); }
        },
        tick(g: Game, a: any) { const k = K.st(a); if (K.t(g) - (k.cbt ?? -99) > 10) k.res = 0; },   // 10초 동안 피해를 주지도 받지도 않으면 사나움이 사라진다 (지속 피해는 빼고)
        hit(g: Game, a: any) { K.st(a).cbt = K.t(g); unhide(a, 'rgRu'); },
      },
      // Q 흉포함: 다음 평타 2번 공속 40% · 첫 평타 추가 피해 (강화: 30~235 + 30% AD, 공속 50~101% 5초)
      Q: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [rgEmp, { buff: 'as', v: .4, dur: 3 }, { if: (g: Game, c: any) => c.emp, buff: 'as', v: (g: Game, c: any) => L(c.a, .5, 1.01), dur: 5, id: 'rgQe' },
          { call(g: Game, c: any) { const a = c.a, emp = c.emp; K.st(a).next.push({ n: 1, until: K.t(g) + 3, key: 'Q', fx: [{ call(g2: any, c2: any, q: any) { const d = emp ? { p: L(a, 30, 235) + .3 * K.stat(a).ad } : K.amt(a, 'Q', q); K.hurt(g2, a, q, d, c2.f, 'skill:Q'); } }] }); } },
          { call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }],
        when(g: Game, f: any, a: any, foes: any) { return near(foes, a, a.rng + 1.5).length ? { v: rgFer(a) ? .38 : .3, tg: a, to: [...a.pos] } : null; } },
      W: { shape: 'self', rad: 450, hit: 'sure',
        self: [rgEmp, { call(g: Game, c: any) {
          const a = c.a, k = K.st(a), t = K.t(g), grey = (k.gr || []).filter((x: any) => t - x[0] < 1.5).reduce((s: any, x: any) => s + x[1], 0) * .5; k.gr = [];
          if (grey > 0) Sim3.heal(g, a, grey * Sim3.maxHP(a));
          if (c.emp) { K.clear(a, (x: any) => ['root', 'silence', 'blind', 'disarm', 'ground', 'ms'].includes(x.type) && x.src && x.src.side !== a.side); a.slow = 0; }   // 강화: 상태이상 정화
        } }],
        fx: [{ dmg: 'W', if: (g: Game, c: any) => !c.emp }, { if: (g: Game, c: any) => c.emp, ifEst: false, call(g: Game, c: any, q: any) { K.hurt(g, c.a, q, { m: L(c.a, 50, 220) + .8 * K.stat(c.a).ap }, c.f, 'skill:W'); } }],
        bonus(g: Game, a: any) { return rgFer(a) && (a.hp < .45 || (a.slow || 0) > g.t) ? .3 : rgFer(a) ? -.1 : 0; } },
      E: { shape: 'line', r: 1000, w: 140, spd: 1500, stop: 1, self: [rgEmp],
        fx: [{ dmg: 'E', if: (g: Game, c: any) => !c.emp }, { if: (g: Game, c: any) => c.emp, ifEst: false, call(g: Game, c: any, q: any) { hurtP(g, c, q, L(c.a, 50, 305) + .8 * K.stat(c.a).bonusAD, 'E'); } },
          { if: (g: Game, c: any) => !c.emp, debuff: 'ms', v: (g: Game, c: any) => -(.15 + .15 * rk(c.a, 'E')), dur: 1.75, id: 'rgEs' }, { if: (g: Game, c: any) => c.emp, cc: 'root', dur: 1.75 }],
        bonus(g: Game, a: any, tg: any) { return rgFer(a) && !((tg.cc || 0) > g.t) ? .15 : 0; } },
      // R 사냥의 전율: 12/16/20초 이동 속도 40~60% · 2초 뒤 위장(평타 · Q 말고 스킬을 쓰면 끝) → 도약 거리 안 적에게 도약 (rgR) · 다음 평타 100% AD 추가 + 방어력 감소 4초
      R: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ buff: 'ms', v: (g: Game, c: any) => .3 + .1 * rk(c.a, 'R'), dur: 20, id: 'rgRm' }, { buff: 'rgR', v: 1, dur: 20 },
          { call(g: Game, c: any) { const d = [12, 16, 20][rk(c.a, 'R') - 1], t = K.t(g); K.st(c.a).st.forEach((x: any) => { if (x.id === 'rgRm' || x.type === 'rgR') x.until = t + d; }); rgR(g, c); } },
          { next: { n: 1, dur: 20, fx: [{ if: (g: Game, c: any) => K.is(c.a, 'rgR', K.t(g)), call(g: Game, c: any, q: any) { hurtP(g, c, q, K.stat(c.a).ad, 'R'); K.add(g, q, 'armF', -(10 + 5 * rk(c.a, 'R')), 4, c.a, { id: 'rgRarm' }); rgREnd(c.a); } }] } }],
        when(g: Game, f: any, a: any, foes: any) { const n = closest(foes, a), d = n ? D(n, a) : 99; if (d > 3 && d < 16) return { v: .5, tg: a, to: [...a.pos] }; return f.size >= 4 && d < 5 && g.t - f.t0 < 2 ? { v: .35, tg: a, to: [...a.pos] } : null; } },
    });

    // 리븐: 패시브 룬 검(스킬마다 충전 → 평타 추가 피해) · Q 날개 꺾기 3번(3번째 띄움) · W 기 폭발 기절 · E 용맹(보호막 돌진) · R 추방자의 검(공격력 · 범위) → 바람 가르기(잃은 체력 비례)
    const rivR = (a: any) => K.is(a, 'rivR', K.t(K.g));
    const rivQ = (i: number) => ({ shape: 'circle', r: 275, rad: i === 2 ? 250 : 200, hit: 'sure', gap: .3125,
      hits(a: any, to: any, tg: any, foes: any) { const m = rivR(a) ? 1.3 : 1; return D(tg, a) < 275 / 150 + 1.6 ? foes.filter((q: any) => Sim.dist(q.pos, tg.pos) < (i === 2 ? 250 : 200) / 150 * m + .8) : []; },
      self: [{ dash: 'target', d: 1.5, gap: .8 }],
      fx: i === 2 ? [{ dmg: 'Q', x: 1 / 3 }, { move: 'away', d: .5, up: .75 }] : [{ dmg: 'Q', x: 1 / 3 }],
      after: [{ call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] });
    K.def('Riven', {
      dm: { R2: { t: 'p', b: [100, 150, 200], r: [[[60, 60, 60], 'bad']] } },
      P: {
        cast(g: Game, a: any) { K.addStk(g, a, 'rc', 1, 3, 6); },
        hit(g: Game, a: any, v: any, ctx: any) { if (K.stk(a, 'rc') > 0) { K.addStk(g, a, 'rc', -1, 3, 6); ctx.r.p += L(a, .3, .5) * ctx.A.ad; } },
      },
      Q: { win: 4, stages: [rivQ(0), rivQ(1), rivQ(2)] },
      W: { shape: 'self', rad: 260, hit: 'sure', hits(a: any, to: any, tg: any, foes: any) { const R = (rivR(a) ? 325 : 260) / 150 + .8; return foes.filter((q: any) => D(q, a) < R); }, fx: [{ dmg: 'W' }, { cc: 'stun', dur: .75 }] },
      E: { shape: 'target', r: 450, hit: 'sure', kind: 'dash', fx: [], use: ['fled'],
        self: [{ shield: { b: [70, 95, 120, 145, 170], r: [[[110, 110, 110, 110, 110], 'bad']] }, dur: 1.5 }, { call(g: Game, c: any) { if (c.tg && c.tg !== c.a) Sim3.moveToward(g, c.a, c.tg.pos, Math.min(250 / 150, Math.max(0, D(c.tg, c.a) - .8))); } }],
        when(g: Game, f: any, a: any, foes: any) {
          const n = closest(foes, a); if (!n) return null; const d = D(n, a), inc = Sim3.incoming(g, a, foes);
          if ((a.hp < .3 || a.fled === f.id) && d < 4) return part({ v: .35, esc: true, tg: a, to: Sim.toward(a.pos, a.side, 250 / 150), hits: [] });
          if (a.fled === f.id) return null;
          if (d > 2 && d < (250 + 275) / 150 + 1.5) return { v: .25, tg: n, to: [...n.pos] };   // 붙기 (E → Q)
          if (inc > .04) return { v: .2 + inc * 2, tg: n, to: [...n.pos] };   // 맞받아치기 보호막
          return null;
        } },
      R: { win: 15, cdFirst: 1, stages: [
        { shape: 'self', kind: 'self', hit: 'sure', fx: [], need0: .1, self: [{ buff: 'rivR', v: 1, dur: 15 }, { buff: 'ad', v: .25, dur: 15, id: 'rivRad' }],
          when(g: Game, f: any, a: any, foes: any) { const n = near(foes, a, 4).length; return n && (f.size >= 3 || foes.some((q: any) => q.hp < .5)) ? { v: .5, tg: a, to: [...a.pos] } : null; } },
        // 바람 가르기: 잃은 체력 비례 0~200% (75% 잃으면 최대)
        { shape: 'cone', r: 1100, ang: 50, spd: 1600, gap: .5, need0: .1,
          fx: [{ dmg: 'R2', rk: 'R', est: 0, xf: (g: Game, c: any, q: any) => 1 + 2 * Math.min(1, (1 - q.hp) / .75) }],
          dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'R2', q, 'R')) * (1 + 2 * Math.min(1, (1 - q.hp) / .75)); },
          when(g: Game, f: any, a: any, foes: any) { const re = K.st(a).re.R; if (re && re.until - K.t(g) < 1.5) return {}; return foes.some((q: any) => D(q, a) < 8 && q.hp < .4) ? {} : null; } },
      ] },
    });

    // 럼블: 열기(기본 스킬 20) — 50 이상 위험 구역(기본 스킬 50% 강화) · 150 과열(4초 스킬 못 씀, 평타 강화 · 공속) · Q 화염방사 3초 · W 보호막 · E 작살 2충전(마저 감소 · 둔화 중첩) · R 이퀄라이저(불바다)
    const rumOH = (a: MatchPlayer) => (K.st(a).oh || 0) > K.t(K.g);
    const rumHot = { call(g: Game, c: any) { c.dz = K.st(c.a).res >= 50 && !rumOH(c.a) ? 1.5 : 1; } };
    // R 선: 지점(to)을 가운데로 길이 1000 · 로켓 반지름 205 — 맞는 적이 가장 많은 방향(30도 간격)으로 긋는다
    const rumLine = (to: Pt, foes: MatchPlayer[]) => {
      let best = null;
      for (let i = 0; i < 6; i++) {
        const an = i * Math.PI / 6, ex = DMath.cos(an) * 500 / 150, ey = DMath.sin(an) * 500 / 150, p1 = [to[0] - ex, to[1] - ey], p2 = [to[0] + ex, to[1] + ey];
        const n = foes.filter((q: MatchPlayer) => !q.dead && Sim3.seg(p1, p2, q.pos) < 205 / 150 + .6).length; if (!best || n > best.n) best = { p1, p2, n };
      }
      return best;
    };
    const rumOnLine = (c: any, q: MatchPlayer) => !!c.rl && Sim3.seg(c.rl.p1, c.rl.p2, q.pos) < 205 / 150 + .6;
    K.def('Rumble', {
      resMax: 150,
      P: {
        cast(g: Game, a: MatchPlayer, sk: any) { const k = K.st(a), t = K.t(g); k.hAt = t; if (sk.key === 'R' || rumOH(a)) return; k.res = Math.min(150, k.res + 20); if (k.res >= 150) { k.oh = t + 4; K.add(g, a, 'as', L(a, .5, 1.3), 4, a, { id: 'rumOH' }); } },
        tick(g: Game, a: MatchPlayer) { const k = K.st(a), t = K.t(g); if (k.oh) { if (t >= k.oh) { k.oh = 0; k.res = 0; } else k.res = Math.max(0, k.res - 37.5); return; } if (t - (k.hAt ?? -99) > 4) k.res = Math.max(0, k.res - 10); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (rumOH(a)) ctx.r.m += L(a, 5, 40) + .25 * ctx.A.ap + .05 * Sim3.maxHP(v); },
      },
      // Q 화염방사: 3초 동안 바라보는 쪽 부채꼴(64도, 600) — 0.25초마다 피해 (합계의 12분의 1씩)
      Q: { shape: 'self', kind: 'self', hit: 'sure', need: (a: MatchPlayer) => !rumOH(a), fx: [],
        self: [rumHot, { zone: { rad: 600, dur: 3, every: .25, at: 'self', follow: 1, look: 'cone', ang: 32, fx: [{ if: (g: Game, c: any, q: MatchPlayer) => inCone(c.a, K.facing(g, c.a), q, 600 / 150 + .6, DMath.cos(Math.PI * 32 / 180)), dmg: 'Q', x: 1 / 12, xf: (g: Game, c: any) => c.dz }] } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = near(foes, a, 3.3).length; return n ? { v: .3 + n * .08, tg: a, to: [...a.pos] } : null; } },
      W: { shape: 'self', kind: 'self', hit: 'sure', need: (a: MatchPlayer) => !rumOH(a), fx: [], use: ['buff'], v: .25,
        self: [rumHot, { call(g: Game, c: any) { const a = c.a, r = rk(a, 'W'), A = K.stat(a); Sim3.addShield(g, a, ((-5 + 30 * r) + .3 * A.ap + .04 * A.maxHP) * c.dz / A.maxHP, 1.5); K.add(g, a, 'ms', (.05 + .05 * r) * c.dz, 1.2, a, { id: 'rumW' }); } }] },
      // E 전기 작살: 2충전 (충전 6초 · 스킬 가속 적용) · 맞을 때마다 마저 감소 · 둔화 중첩 (최대 2). 과열 직전에 쓴 작살은 3초 안에 남은 충전을 마저 쏠 수 있다
      E: { shape: 'line', r: 850, w: 120, spd: 2000, stop: 1, need: (a: MatchPlayer, g: Game) => !rumOH(a) || K.t(g || K.g) - (K.st(a).last.E ?? -99) < 3, ammo: { n: 2, re: 6 }, gapA: .5, self: [rumHot],
        fx: [{ dmg: 'E', x: .5, xf: (g: Game, c: any) => c.dz },
          { call(g: Game, c: any, q: MatchPlayer) { const n = K.addMark(g, c.a, q, 'rumE', 1, 2, 4), r = rk(c.a, 'E'); K.add(g, q, 'mr', -(.08 + .02 * r) * n * c.dz, 4, c.a, { id: 'rumEmr' }); K.add(g, q, 'ms', -Math.min(.9, (.1 + .05 * r) * n * c.dz), 2, c.a, { id: 'rumEs' }); } }] },
      // R 이퀄라이저: 선(길이 1000)으로 로켓 → 0.75초 뒤 불바다 4.5초 — 선 위 적은 0.5초마다 피해(데이터 R = 6번 몫이라 6분의 1씩, 최대 10번) + 35% 둔화
      R: { shape: 'circle', r: 1700, rad: 500, hit: 'sure', fx: [],
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { if (D(tg, a) > 1700 / 150 + 1) return []; const l = rumLine(tg.pos, foes); return foes.filter((q: MatchPlayer) => !q.dead && Sim3.seg(l!.p1, l!.p2, q.pos) < 205 / 150 + .6); },
        after: [{ call(g: Game, c: any) { c.rl = rumLine(c.to, (c.foes || []).filter((q: MatchPlayer) => !q.dead)); } },
          { zone: { rad: 710, show: 0, seg: (z: any) => z.ctx.rl && [z.ctx.rl.p1, z.ctx.rl.p2, 410], dur: 5.25, first: .75, every: .5, at: 'to', fx: [{ if: (g: Game, c: any, q: MatchPlayer) => rumOnLine(c, q), dmg: 'R', x: 1 / 6 }, { if: (g: Game, c: any, q: MatchPlayer) => rumOnLine(c, q), slow: .35, dur: 1 }] } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .6; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return hits.length >= 2 ? .1 * hits.length : 0; } },
    });

    // 라이즈: Q 과부하(W · E가 초기화 · 룬 2개면 이동 속도 · 흐름 대상 강화 + 번짐) · W 룬 감옥(흐름이면 속박) · E 주문 흐름(표식 · 번짐) · R 공간 왜곡(2초 뒤 주변 아군과 순간 이동)
    //  패시브 비전 통달: 주문력 100당 최대 마나 10% (영구 스탯) · 스킬 피해에 추가 마나 계수 (Q 2% · W 4% · E 2%)
    const ryzeFlux = (a: MatchPlayer) => (a.lvl >= 6 ? .25 + .25 * rk(a, 'R') : .25);
    const ryzeMana = (g: Game, a: MatchPlayer) => { const A = CStats.now(a); if (!A || !A.mpMax) return; const m0 = A.mpMax - ((a.k3x || {}).mp || 0); K.setX(g, a, 'mp', m0 * .1 * A.ap / 100); };
    // 추가 마나: 아이템 마나 + 패시브가 아이템 마나에서 늘린 몫 (기본 마나에서 늘어난 몫은 추가 마나가 아니다)
    const ryzeBM = (a: MatchPlayer) => { const A = CStats.now(a), b = CStats.of(a.c); if (!A || !b || !A.mpMax) return 0; const x = (a.k3x || {}).mp || 0, base = b.mp + b.mpL * CStats.grow(a.lvl), it = Math.max(0, A.mpMax - x - base); return it + x * it / Math.max(1, it + base); };
    const ryD = (a: MatchPlayer, key: string, q: MatchPlayer, co: number) => { const d = K.amt(a, key, q); return d ? { ...d, m: (d.m || 0) + co * ryzeBM(a) } : null; };
    const ryHit = (key: string, co: number, xf?: any) => ({ call(g: Game, c: any, q: MatchPlayer) { K.hurt(g, c.a, q, K.scale(ryD(c.a, key, q, co), xf ? xf(c.a, q) : 1), c.f, 'skill:' + key); } });
    const ryQx = (a: MatchPlayer, q: MatchPlayer) => (K.mark(q, 'flux', a) ? 1 + ryzeFlux(a) : 1);
    K.def('Ryze', {
      P: {
        init(g: Game, a: MatchPlayer) { ryzeMana(g, a); }, fight(g: Game, a: MatchPlayer) { ryzeMana(g, a); }, tick(g: Game, a: MatchPlayer) { ryzeMana(g, a); },
        cast(g: Game, a: MatchPlayer, sk: any) { if (sk.key === 'W' || sk.key === 'E') { a.cd2.Q = K.t(g); K.addStk(g, a, 'rune', 1, 2, 4); } },
      },
      Q: { shape: 'line', r: 1000, w: 110, spd: 1700, stop: 1,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const h = firstOn(a, to, foes, 1000, 110, 0).slice(0, 1); if (!h.length) return []; return K.mark(h[0], 'flux', a) ? [h[0], ...foes.filter((q: MatchPlayer) => q !== h[0] && !q.dead && K.mark(q, 'flux', a) && Sim.dist(q.pos, h[0]!.pos) < 4)] : h; },
        fx: [ryHit('Q', .02, ryQx), { call(g: Game, c: any, q: MatchPlayer) { K.takeMark(q, 'flux', c.a); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, ryD(a, 'Q', q, .02)) * ryQx(a, q); },
        after: [{ call(g: Game, c: any) { if (K.stk(c.a, 'rune') >= 2) K.add(g, c.a, 'ms', .24 + .04 * rk(c.a, 'Q'), 2, c.a, { id: 'ryQ' }); K.st(c.a).stk.rune = { n: 0 }; } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return K.mark(tg, 'flux', a) ? .05 : 0; } },
      W: { shape: 'target', r: 550, hit: 'sure',
        fx: [ryHit('W', .04), { if: (g: Game, c: any, q: MatchPlayer) => !!K.mark(q, 'flux', c.a), cc: 'root', dur: 1.5 }, { if: (g: Game, c: any, q: MatchPlayer) => !K.mark(q, 'flux', c.a), slow: .5, dur: 1.5 }, { call(g: Game, c: any, q: MatchPlayer) { K.takeMark(q, 'flux', c.a); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, ryD(a, 'W', q, .04)); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return K.mark(tg, 'flux', a) ? .1 : -.05; } },
      E: { shape: 'target', r: 550, spd: 4000, hit: 'sure', dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, ryD(a, 'E', q, .02)); },
        fx: [ryHit('E', .02), { call(g: Game, c: any, q: MatchPlayer) { const R = K.mark(q, 'flux', c.a) ? 3.5 : 350 / 150 + .5; [q, ...(c.foes || []).filter((x: MatchPlayer) => x !== q && !x.dead && Sim.dist(x.pos, q.pos) < R)].forEach((x: MatchPlayer) => K.addMark(g, c.a, x, 'flux', 1, 1, 4)); } }] },
      // R 공간 왜곡: 2초 뒤 발밑 차원문 안의 라이즈와 아군이 지점으로 (0.75초 속박 · 침묵 · 무장 해제 · 지정 불가). 싸움 안에서는 져 가는 싸움에서 빼내기
      R: { shape: 'point', r: 1000, hit: 'sure', kind: 'self', fx: [],
        self: [{ call(g: Game, c: any) {
          const a = c.a, from = [...a.pos], to = [...c.to], t = K.t(g);
          K.later(g, t + 2, () => {
            if (a.dead || (a.cc || 0) > K.t(g)) return;   // 끊기면 취소
            Sim.alive(g, a.side).filter((x: MatchPlayer) => Sim.dist(x.pos, from) < 250 / 150 + 1).forEach((x: MatchPlayer) => { Sim3.move(g, x, to); for (const ty of ['root', 'silence', 'disarm', 'untarget']) K.add(g, x, ty, 1, .75, a, { id: 'ryR' + ty }); });
          });
        } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) {
          const th = near(foes, a, 5).length; if (!th) return null;
          const hpU = us.reduce((s: number, x: MatchPlayer) => s + x.hp, 0), hpF = foes.reduce((s: number, x: MatchPlayer) => s + x.hp, 0);
          if (a.hp < .4 || (us.length >= 2 && hpU < hpF * .6)) return { v: .5, tg: a, to: Sim.toward(a.pos, a.side, 1000 / 150) };
          return null;
        } },
    });
  })();
};
