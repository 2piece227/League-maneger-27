// 타입 검사 켬 (5단계 정리: 경기 상태 Game · 선수 MatchPlayer는 engine/types.ts, 나머지 인자는 아직 any) — 5단계 1차 옮김: 옛 js/kits3/mno.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Sim3 · Kit3 · Items3 · Champs3)를 채운다
//   훅 · Kit3.add 등록 순서가 결과를 정하므로, 설치 순서는 옛 index.html 순서 그대로 (engine/combat/index.ts)
// Kit3 명세: M · N · O
import type { Pt } from '../types';
import { DMath } from '../../core/dmath';
import { def } from './def';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const ENV = ["Sim", "Sim3", "Rift", "CStats", "Kit3", "G"] as const;

export const install = (env: Dict) => {
  const { Sim, Sim3, Rift, CStats, Kit3, G } = env;
  (() => {
    if (typeof Kit3 === 'undefined') return;
    const K = Kit3, D = (a: any, b: any) => Sim.dist(a.pos, b.pos), L = (a: MatchPlayer, x: number, y: number) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));

    // 나서스: Q 영구 중첩(막타 · 챔피언 처치) · W 시듦(점점 강한 둔화 + 공속 감소) · E 영혼의 불길(방어력 감소 지역) · R 사막의 분노(체력 · 방어 · 주변 피해 · Q 쿨 절반)
    K.def('Nasus', {
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).cs0 = a.cs || 0; },
        // 막타 중첩: Q로 끝내는 미니언 몫 (프로 나서스 15분 약 200중첩 · CS 약 130)
        tick(g: Game, a: MatchPlayer) { const k = K.st(a), d = (a.cs || 0) - (k.cs0 || 0); if (d > 0) { K.addStk(g, a, 'q', d * 1.5); k.cs0 = a.cs; } },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (ctx.emp === 'Q') ctx.r.p += K.stk(a, 'q'); },
        kill(g: Game, a: MatchPlayer, v: MatchPlayer, me: boolean) { if (me && K.st(a).qKill && K.t(g) - K.st(a).qKill < .6) K.addStk(g, a, 'q', 12); },
      },
      Q: { shape: 'self', rad: 250, kind: 'self', use: ['buff'], v: .35,
        cd(a: MatchPlayer, r: number) { const b = [7.5, 6.5, 5.5, 4.5, 3.5][r - 1]; return K.g && K.is(a, 'nasR', K.t(K.g)) ? b! / 2 : b; },
        self: [{ next: { n: 1, add: 'Q', dur: 5, fx: [{ call(g: Game, c: any) { K.st(c.a).qKill = K.t(g); } }] } }, { call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }],
        dmgEst(g: Game, a: any, q: any) { const d = K.amt(a, 'Q', q); return Sim3.frac(a, q, { p: ((d && d.p) || 0) + K.stk(a, 'q') }); } },
      W: { shape: 'target', r: 700, hit: 'sure', fx: [{ slow: .6, dur: 5 }, { debuff: 'as', v: -.35, dur: 5 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (tg.kind === 'adc' || tg.kind === 'dive') ? .15 : .05; } },
      E: { shape: 'circle', r: 650, rad: 400,
        fx: [{ dmg: 'E', x: .55 }],
        after: [{ zone: { rad: 400, dur: 5, every: 1, at: 'to', fx: [{ dmg: 'E', x: .09 }, { debuff: 'arm', v: -.35, dur: 1.2 }] } }] },
      R: { shape: 'self', rad: 350, kind: 'self', use: ['onFight'], v: .45, hit: 'sure',
        self: [{ buff: 'dr', v: .2, dur: 15 }, { buff: 'arm', v: .3, dur: 15 }, { buff: 'mr', v: .3, dur: 15 }, { buff: 'nasR', v: 1, dur: 15 },
          { zone: { rad: 350, dur: 15, every: 1, at: 'self', follow: 1, fx: [{ dmg: 'R', x: 1 / 15 }] } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < 4).length; return n && (f.size >= 4 || a.hp < .7) ? { v: .4 + n * .05, tg: a, to: [...a.pos] } : null; } },
    });

    // 니달리: 사람 ↔ 퓨마 (R, 1레벨부터). 사람 Q 창(멀수록 강함) · W 덫 · E 회복 / 퓨마 Q 잃은 체력 비례 · W 덮치기(사냥 표식이면 멀리) · E 할퀴기. 사냥 표식(Q · W 맞히면)
    const hunt = { mark: 'hunt', n: 1, max: 1, dur: 4 };
    K.def('Nidalee', {
      forms: 1, alt: 'K', rLvl: 1, rFree: 1,
      dm: {
        Q2: { t: 'm', b: [5, 30, 55, 80], r: [[[40, 40, 40, 40], 'ad'], [[75, 75, 75, 75], 'ap']] },
        W2: { t: 'm', b: [55, 95, 135, 175], r: [[[30, 30, 30, 30], 'ap']] },
        E2: { t: 'm', b: [80, 140, 200, 260], r: [[[45, 45, 45, 45], 'ap']] },
      },
      // 사람 Q: 최소 거리 70% · 최대 거리(1300) 200% (데이터는 최대 거리 값)
      Q: { shape: 'line', r: 1500, w: 40, spd: 1300, stop: 1,
        fx: [{ dmg: 'Q', xf: (g: Game, c: any, q: MatchPlayer) => (1 + 2 * Math.min(1, Math.max(0, (D(q, c.a) * 150 - 525) / 775))) / 3 }, hunt] },
      W: { shape: 'circle', r: 900, rad: 200, fx: [{ dot: 'W', dur: 4 }, hunt] },
      E: { shape: 'ally', r: 600, hit: 'sure', kind: 'ally', to: 'ally', self: [{ heal: { b: [35, 50, 65, 80, 95], r: [[[27.5, 27.5, 27.5, 27.5, 27.5], 'ap']] }, x: 1.5, to: 'ally' }, { buff: 'as', v: .3, dur: 7, to: 'ally' }] },
      Q2: { shape: 'target', r: 300, hit: 'sure', cd: 6, rk: 'R', free: 1, kind: 'self', use: ['buff'], v: .3,
        self: [{ next: { n: 1, dur: 4, fx: [{ call(g: Game, c: any, q: MatchPlayer) { const x = (1 + (1 - q.hp) * 1.5) * (K.mark(q, 'hunt', c.a) ? 1.4 : 1); K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'Q2', q, 'R'), x), c.f, 'skill:Q'); } }] } }, { call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'Q2', q, 'R')) * (1 + (1 - q.hp) * 1.5); } },
      W2: { shape: 'circle', r: 375, rad: 200, hit: 'sure', cd: 6, rk: 'R', free: 1, kind: 'dash',
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const R = K.mark(tg, 'hunt', a) ? 750 : 375; return Sim.dist(tg.pos, a.pos) < R / 150 + 1.3 ? foes.filter((q: MatchPlayer) => Sim.dist(q.pos, tg.pos) < 200 / 150 + .8) : []; },
        self: [{ dash: 'target', d: 5, gap: .6 }], fx: [{ dmg: 'W2', rk: 'R' }] },
      E2: { shape: 'cone', r: 310, ang: 180, hit: 'sure', cd: 6, rk: 'R', free: 1, fx: [{ dmg: 'E2', rk: 'R' }] },
      // R 퓨마 변신: 붙어 있으면 퓨마(사람 스킬이 돌고 있으면), 멀어지거나 사람 Q가 돌아오면 사람
      R: { shape: 'self', kind: 'self', hit: 'sure', cd: 3, cdFix: 1, free: 1, form: '*', fx: [], self: [{ form: 'toggle' }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const k = K.st(a), t = K.t(g), n = foes.filter((q: MatchPlayer) => !q.dead).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0]; if (!n) return null;
          const d = D(n, a), qUp = (a.cd2.Q || 0) <= t;
          if (!k.form && (d < 3.2 || (K.mark(n, 'hunt', a) && d < 6)) && !(qUp && d > 2.5)) return { v: .3, tg: a, to: [...a.pos] };
          if (k.form === 'K' && ((d > 4.5 && qUp) || ((a.cd2.Q2 || 0) > t + 1 && (a.cd2.W2 || 0) > t + 1 && (a.cd2.E2 || 0) > t + 1 && qUp && a.hp < .5))) return { v: .3, tg: a, to: [...a.pos] };
          return null;
        } },
    });

    // ===================== 공통 도우미 (M · N · O 나머지) =====================
    const RK = (a: MatchPlayer, k: string, arr: number[]) => arr[Math.min(arr.length, Sim3.rank(a, k)) - 1];            // 랭크별 값
    const byR = (arr: number[], k: string) => (g: Game, c: any) => RK(c.a, k || c.key[0], arr);                          // durF · v 용
    const HP = (p: MatchPlayer) => CStats.now(p).maxHP;
    const FT = (g: Game, q: MatchPlayer) => g.fights.find((x) => x.mem.has(q));
    const foesOf = (g: Game, a: MatchPlayer) => g.pl.filter((q) => q.side !== a.side && !q.dead && !q.recall);
    const allyOf = (g: Game, a: MatchPlayer) => g.pl.filter((q) => q.side === a.side && !q.dead && !q.recall);
    const st1 = (p: MatchPlayer, id: string, t: number) => !!p.k3 && K.live(p, t).find((x: any) => x.id === id || x.type === id);
    // 0.25초 단위 지역 (런타임 zone은 1초 계기에서만 돈다): at 지점(또는 follow면 시전자) 반경 rad(유닛) 안 적에게 every초마다 fx, 첫 판정은 바로
    const first = (c: any) => c.hits.slice().sort((x: MatchPlayer, y: MatchPlayer) => D(x, c.a) - D(y, c.a))[0];   // 맞은 대상 중 시전자에게 가장 가까운 (투사체가 처음 닿는) 대상
    const pulse = (g: Game, c: any, o: any) => {
      const a = c.a, t0 = K.t(g), at = o.at ? [...o.at] : null, n = Math.round(o.dur / o.every);
      for (let i = 0; i < n; i++) K.later(g, t0 + i * o.every + (o.first || 0), () => {
        if (o.chan && (a.dead || !a.k3 || !a.k3.chan || a.k3.chan.key !== c.key)) return;
        const ctr = at || a.pos, t = K.t(g);
        foesOf(g, a).filter((q) => D({ pos: ctr }, q) < o.rad / 150 + .6 && !K.untargetable(q, t)).forEach((q) => K.run(g, { ...c, f: FT(g, q) || c.f }, o.fx, q));
      });
    };
    const cleanse = (g: Game, q: MatchPlayer, air: boolean) => { const t = K.t(g); K.clear(q, (x: any) => K.CCT[x.type] && x.src && x.src.side !== q.side && (air || !K.CCT[x.type].air)); if (air || !K.live(q, t).some((x: any) => K.CCT[x.type] && K.CCT[x.type].air)) q.cc = Math.min(q.cc || 0, g.t); };
    const unslow = (g: Game, q: any) => { K.clear(q, (x: any) => (x.type === 'ms' && x.v < 0) || (x.type === 'as' && x.v < 0)); q.slow = 0; };
    // dt초마다 반복 (fn이 false를 돌려주면 멈춘다). 지연 큐라 싸움 안에서는 0.25초, 밖에서는 1초 계기에서 돈다
    const every = (g: Game, dt: number, fn: any, d0: number = dt) => { const step = () => { if (fn(K.t(g)) !== false) K.later(g, K.t(g) + dt, step); }; K.later(g, K.t(g) + d0, step); };
    // 경기 화면에 보이는 설치물 · 투사체 (k.units — 피해는 따로 준다. dmg가 없어 소환수 틱은 건너뛴다)
    const prop = (g: Game, a: MatchPlayer, name: string, pos: number[], dur: number) => { const u = { name, pos: [...pos], hp: 1, until: K.t(g) + dur, S: { tank: false }, key: name, acc: 0 }; K.st(a).units.push(u); return u; };
    const unit = (v: Pt) => { const L = DMath.hypot(v[0], v[1]) || 1; return [v[0] / L, v[1] / L]; };
    // 직선으로 움직이는 큰 투사체 (마오카이 R 벽 · 오른 R 정령): from에서 dir로 len(맵)까지, speed(지난 초) 유닛/초, 반폭 w(맵)
    //  0.25초마다 앞머리가 지나간 자리의 적을 한 번씩 (elig: 명중 판정을 통과한 대상만). hit(q, 간 거리, 옆 거리) → false면 그 대상은 맞지 않은 것
    const sweep = (g: Game, a: MatchPlayer, o: any) => {
      let e = 0, s = 0; const done = new Set(), u = o.prop ? prop(g, a, o.prop, o.from, 9) : null;
      every(g, .25, (t: number) => {
        if (o.stop && o.stop()) { if (u) u.until = 0; return false; }
        const s0 = s; e += .25; s = Math.min(o.len, s + o.speed(e - .125) * .25 / K.U);
        if (u) { u.pos = [o.from[0] + o.dir[0] * s, o.from[1] + o.dir[1] * s]; u.until = t + .6; }
        for (const q of foesOf(g, a)) {
          if (done.has(q) || (o.elig && !o.elig.includes(q)) || K.untargetable(q, t)) continue;
          const rx = q.pos[0] - o.from[0], ry = q.pos[1] - o.from[1], along = rx * o.dir[0] + ry * o.dir[1], side = rx * o.dir[1] - ry * o.dir[0];
          if (along < s0 - .5 || along > s + .5 || Math.abs(side) > o.w + .4) continue;
          if (o.hit(q, s, side) !== false) done.add(q);
        }
        if (o.step) o.step(s, e);
        if (s >= o.len - 1e-6) { if (u) u.until = 0; if (o.end) o.end(s); return false; }
      }, o.d0 ?? .25);
      return u;
    };

    // 여러 챔피언이 쓰는 전역 계기 (한 번만 등록): 모데카이저 저승(둘만 따로) · 닐라 W 평타 회피(아군 포함) · 나미 E · 밀리오 패시브 강화
    if (typeof Sim3 !== 'undefined' && !Sim3._k3mno) {
      Sim3._k3mno = 1;
      Sim3.hook('take', (g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) => {
        const t = K.t(g), on = (r: any) => r && r.until > t;
        const rv = v.k3 && v.k3.realm, ra = a && a.k3 && a.k3.realm;
        if ((on(rv) && rv.w !== a) || (on(ra) && ra.w !== v)) { ctx.fr = 0; return; }   // 저승: 안과 밖은 서로 못 친다
        if (!v.k3 || !(ctx.fr > 0)) return;
        const mix = () => Math.min(1, Math.max(0, v._mixM || 0));   // 이 피해 중 마법 몫 (아래 frac 감싸기가 적는다)
        // 닐라 W: 평타 회피 · 받는 마법 피해 25% 감소
        if (st1(v, 'nilW', t)) { if (ctx.tag === 'auto') { ctx.fr = 0; return; } ctx.fr *= 1 - .25 * mix(); }
        // 모르가나 E 칠흑의 방패: 마법 피해만 흡수 (일반 보호막보다 먼저). 다 깎이면 상태이상 면역도 끝
        const bs = K.live(v, t).find((x: any) => x.type === 'morgE');
        if (bs) { const m = ctx.fr * mix(), ab = Math.min(m, bs.v); bs.v -= ab; ctx.fr -= ab; if (bs.v <= 1e-6) K.clear(v, (x: any) => x === bs || x.id === 'morgEu'); }
      });
      // 피해 종류 기록: 받는 쪽 계기(take)에는 비율만 오므로, 바로 앞의 방어 계산(frac)에서 마법 몫을 적어 둔다 (닐라 W · 모르가나 E가 켜져 있을 때만)
      const fr0 = Sim3.frac;
      Sim3.frac = function (a: MatchPlayer, v: MatchPlayer, d: any) {
        const r = fr0.call(this, a, v, d);
        if (v && d && (v._mixOn || 0) > (K.g ? K.t(K.g) : 0)) v._mixM = !d.m ? 0 : !d.p && !d.t ? 1 : r > 0 ? fr0.call(this, a, v, { m: d.m }) / r : 0;
        return r;
      };
      // 강화 소모 (나미 E · 밀리오 패시브): 평타 1타(ctx.r에 더함) 또는 스킬 하나(맞은 대상 모두)
      const spend = (g: Game, a: MatchPlayer, list: MatchPlayer[], ctx: any) => {
        if (!a.k3 || !a.k3.st.length || !list.length) return;
        const t = K.t(g);
        const ne = K.live(a, t).find((x: any) => x.type === 'namiE');
        if (ne && ne.src && !ne.src.dead) {
          for (const v of list) {
            const d = K.amt(ne.src, 'E1', v, 'E'); if (d) { if (ctx) ctx.r.m += d.m || 0; else K.hurt(g, ne.src, v, d, FT(g, v), 'skill:E'); }
            K.add(g, v, 'ms', -RK(ne.src, 'E', [.15, .2, .25, .3, .35])! - (CStats.now(ne.src).ap || 0) * .0005, 1, ne.src, { id: 'namiEs' });
          }
          if (--ne.v <= 0) K.clear(a, (x: any) => x === ne);
        }
        const mp = K.live(a, t).find((x: any) => x.type === 'milioP');
        if (mp && mp.src) {
          const m = mp.src, A = K.stat(a) || CStats.now(a), k = m.lvl >= 13 ? .15 : m.lvl >= 7 ? .11 : .07;
          for (const v of list) {
            if (ctx) ctx.r.m += A.ad * k; else K.hurt(g, a, v, { m: A.ad * k }, FT(g, v), 'skill:P');
            if (!m.dead) Sim3.dot(g, m, v, { m: (L(m, 10, 50) + .2 * (CStats.now(m).ap || 0)) / 1.5 }, 1.5, 'milioBurn', 'skill:P');
          }
          K.clear(a, (x: any) => x === mp);
        }
      };
      Sim3.hook('hit', (g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) => spend(g, a, [v], ctx));
      Sim3.hook('skill', (g: Game, a: MatchPlayer, _: any, c: any) => { if (c && c.s && c.s.dmg && c.hits) spend(g, a, c.hits.filter((q: MatchPlayer) => !q.dead), null); });
    }

    // 말파이트: 패시브 화강암 방패(최대 체력 10%, 맞지 않으면 다시) · W 방어력(방패 있으면 3배) + 다음 평타 · 5초 부채꼴 · E 공속 감소 · R 저지 불가 돌진 띄우기
    const malArmor = (g: Game, a: MatchPlayer) => { const t = K.t(g), on = !!(a.sh && a.sh.until > g.t && a.sh.v > 0); K.add(g, a, 'arm', RK(a, 'W', [.1, .15, .2, .25, .3])! * (on ? 3 : 1), 1.6, a, { id: 'malWp' }); };
    K.def('Malphite', {
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).gs = -99; },
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) { if (src && src.side !== v.side) K.st(v).gs = K.t(g); },
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), t = K.t(g), cd = a.lvl >= 13 ? 6 : a.lvl >= 7 ? 7 : 8;
          if (t - k.gs >= cd && !(a.sh && a.sh.until > g.t && a.sh.v >= .1)) { Sim3.addShield(g, a, .1, 9999); k.gs = t; }
          malArmor(g, a);
        },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const t = K.t(g); if (!st1(a, 'malW2', t)) return;
          const d = K.amt(a, 'W', v); if (!d) return;
          foesOf(g, a).filter((q) => q !== v && D(q, v) < 1.8 && !K.untargetable(q, t)).forEach((q) => K.hurt(g, a, q, d, ctx.f, 'skill:W'));
          ctx.r.p += d.p || 0;   // 부채꼴은 대상도 맞는다
        },
      },
      dm: { W1: { t: 'p', b: [30, 40, 50, 60, 70], r: [[[20, 20, 20, 20, 20], 'ap'], [[15, 15, 15, 15, 15], 'arm']] } },
      Q: { shape: 'target', r: 625, spd: 1200, hit: 'sure',
        fx: [{ dmg: 'Q' }, { debuff: 'ms', v: (g: Game, c: any) => -RK(c.a, 'Q', [.2, .25, .3, .35, .4])!, dur: 3, id: 'malQ' }],
        after: [{ buff: 'ms', v: (g: Game, c: any) => (c.hits.length ? RK(c.a, 'Q', [.2, .25, .3, .35, .4])! * .5 : 0), dur: 3 }] },
      W: { shape: 'self', rad: 250, kind: 'self', use: ['buff'], v: .3,
        self: [{ next: { n: 1, add: 'W1', dur: 6 } }, { buff: 'malW2', v: 1, dur: 5 }, { call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] },
      E: { shape: 'self', rad: 400, hit: 'sure', fx: [{ dmg: 'E' }, { debuff: 'as', v: (g: Game, c: any) => -RK(c.a, 'E', [.3, .35, .4, .45, .5])!, dur: 3, id: 'malE' }] },
      R: { shape: 'circle', r: 1000, rad: 325, spd: 1500, use: ['engage'],
        self: [{ buff: 'unstop', v: 1, dur: .75 }, { dash: 'point', d: 1000 / 150 }],
        fx: [{ dmg: 'R' }, { cc: 'knockup', dur: 1.5 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return hits.length >= 2 ? .1 * (hits.length - 1) : 0; } },
    });

    // 말자하: 패시브 공허 이동(상태이상 면역 + 피해 90% 감소, 맞으면 0.25초 뒤 사라짐) · Q 침묵 · W 공허충(다른 스킬마다 1마리 더) · E 지속 피해(Q · R이 새로 고침, 죽으면 옮김) · R 제압 채널 + 무효 지대
    const malzE = (g: Game, a: MatchPlayer, q: MatchPlayer) => { if (!q.dead && K.mark(q, 'malE', a)) { Sim3.dot(g, a, q, K.scale(K.amt(a, 'E', q), 1 / 4), 4, 'malE', 'skill:E'); K.addMark(g, a, q, 'malE', 0, 1, 4); } };
    K.def('Malzahar', {
      dm: { Rz: { t: 'm', b: [0, 0, 0], r: [[[1, 1.5, 2], 'tmax', { ap: .25 }]] } },   // 무효 지대 0.5초마다
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).vs = 0; },
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), t = K.t(g);
          if (t >= k.vs && !st1(a, 'vsDr', t)) { K.add(g, a, 'dr', .9, 9999, a, { id: 'vsDr' }); K.add(g, a, 'unstop', 1, 9999, a, { id: 'vsU' }); }
        },
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) {
          if (!src || src.side === v.side) return;
          const k = K.st(v), t = K.t(g), cd = v.lvl >= 17 ? 12 : v.lvl >= 12 ? 18 : v.lvl >= 7 ? 24 : 30;
          k.vs = t + cd;   // 맞을 때마다 다시 센다
          for (const x of K.live(v, t)) if ((x.id === 'vsDr' || x.id === 'vsU') && x.until > t + .25) x.until = t + .25;
        },
        cast(g: Game, a: MatchPlayer, sk: any) { if (sk.key !== 'W') K.addStk(g, a, 'swarm', 1, 2); },
        kill(g: Game, a: MatchPlayer, v: MatchPlayer) { if (!K.mark(v, 'malE', a)) return; const n = foesOf(g, a).filter((q) => q !== v && D(q, v) < 650 / 150 + 1).sort((x, y) => D(x, v) - D(y, v))[0]; if (n) { Sim3.dot(g, a, n, K.scale(K.amt(a, 'E', n), 1 / 4), 4, 'malE', 'skill:E'); K.addMark(g, a, n, 'malE', 1, 1, 4); } },
      },
      Q: { shape: 'circle', r: 900, rad: 200, land: .4, fx: [{ dmg: 'Q' }, { cc: 'silence', dur: 1, durF: byR([1, 1.25, 1.5, 1.75, 2], 'Q') }, { call: (g: Game, c: any, q: MatchPlayer) => malzE(g, c.a, q) }] },
      // W 공허충: 1마리 + 쌓인 만큼 (최대 3), 8~10초, 따라다니며 친다
      W: { shape: 'point', r: 450, hit: 'sure', kind: 'self', fx: [],
        self: [{ call(g: Game, c: any) {
          const a = c.a, n = 1 + K.stk(a, 'swarm'); K.st(a).stk.swarm = { n: 0 };
          K.summon(g, a, { name: 'voidling', n, dur: RK(a, 'W', [8, 8, 9, 9, 10]), follow: 1, rng: 1.2, as: 1, fragile: .05, max: 6,
            dmg: (a: MatchPlayer, A: any) => ({ m: L(a, 5, 64.5) + RK(a, 'W', [12, 14, 16, 18, 20])! + .4 * A.bonusAD + .2 * A.ap }) }, c);
        } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const tg = foes.filter((q: MatchPlayer) => D(q, a) < 6).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0]; return tg ? { v: .2 + K.stk(a, 'swarm') * .1, tg, to: [...tg.pos] } : null; } },
      E: { shape: 'target', r: 650, hit: 'sure', fx: [{ dot: 'E', dur: 4, id: 'malE' }, { mark: 'malE', n: 1, max: 1, dur: 4 }] },
      // R 황천의 손아귀: 2.5초 채널 제압 (0.25초마다) · 대상 자리에 무효 지대 5초 (채널이 끊겨도 남는다)
      R: { shape: 'target', r: 700, hit: 'sure', chan: 2.5, every: .25, follow: false,
        fx: [{ cc: 'suppress', dur: 2.5 }, { call: (g: Game, c: any, q: MatchPlayer) => malzE(g, c.a, q) },
          { call: (g: Game, c: any, q: MatchPlayer) => pulse(g, c, { at: q.pos, rad: 250, dur: 5, every: .5, first: .5, fx: [{ dmg: 'Rz' }] }) }],
        tick: [{ dmg: 'R', x: .1 }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { const d = K.amt(a, 'Rz', q); return d ? Sim3.frac(a, q, d) * 8 : 0; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return Sim.isCarry(tg) ? .12 : 0; } },
    });

    // 마오카이: 패시브 다음 평타 회복(스킬 쓰거나 스킬 맞으면 쿨 4초 감소) · Q 가까우면 기절 + 밀기 · W 대상 지정 불가 돌진 속박 · E 묘목(밟으면 터짐) · R 가시덩굴 벽(거리 비례 속박)
    K.def('Maokai', {
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(a), t = K.t(g); if (t >= (k.sap || 0) && a.hp < .95) { k.sap = t + L(a, 30, 20); Sim3.heal(g, a, HP(a) * L(a, .04, .128)); } },
        cast(g: Game, a: MatchPlayer) { K.st(a).sap = (K.st(a).sap || 0) - 4; },
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) { if (src && src.side !== v.side && /^skill/.test(ctx.tag || '')) { const k = K.st(v); if (K.t(g) - (k.sapT || 0) > .5) { k.sapT = K.t(g); k.sap = (k.sap || 0) - 4; } } },
      },
      Q: { shape: 'line', r: 600, w: 220, spd: 1600,
        fx: [{ dmg: 'Q' }, { slow: .99, dur: .25 }, { cc: 'stun', dur: .5, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 2.2 }, { move: 'away', d: 1.5, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 2.2 }] },
      W: { shape: 'target', r: 525, hit: 'sure', kind: 'dash',
        self: [{ buff: 'untarget', v: 1, dur: .4 }, { dash: 'target', d: 525 / 150 + 1, gap: .7 }],
        fx: [{ dmg: 'W' }, { cc: 'root', dur: 1, durF: byR([1, 1.1, 1.2, 1.3, 1.4], 'W') }] },
      // E 묘목: 0.5초 날아가 떨어져 30초 서 있다 · 475 안에 처음 들어온 적 챔피언을 2.5초까지 쫓아가 부딪히면(또는 시간이 다 되면) 터진다 (둘레 350 피해 + 45% 둔화 2초)
      //  덤불에 떨어지면 강화: 30초 + 추가 체력 1.5%초 · 맞은 대상에게 피해 두 배를 세 번(0초 · 0.75초 · 1.5초)에 나눠 · 둔화 45% + 추가 체력 100당 1% + 주문력 100당 1%
      E: { shape: 'circle', r: 1100, rad: 350, hit: 'sure', fx: [],
        after: [{ call: (g: Game, c: any) => sapling(g, c.a, [...c.to]) }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'E', q)) * .85; } },
      // R 자연의 손아귀: 사거리 3000 · 너비 900의 가시덩굴 벽 다섯 줄기가 천천히 나아가며 빨라진다 (초당 100 → 400 → 700 → 750).
      //  줄기마다 처음 부딪힌 챔피언에서 멈춘다 · 피해 + 속박 0.75~2.25초(간 거리 비례). 맞히면 이속 (2초 동안 줄어듦)
      R: { shape: 'line', r: 3000, w: 900, spd: 700, ct: .5, use: ['engage'], fx: [],
        after: [{ call(g: Game, c: any) {
          const a = c.a, from = [...a.pos], dir = unit([c.to[0] - from[0], c.to[1] - from[1]]), lane = new Set(); let got = 0;
          sweep(g, a, { from, dir, len: 3000 / K.U, w: 450 / K.U, elig: c.hits.slice(), d0: .5, prop: 'bramble', speed: (e: number) => e < 3 ? 100 + 300 * Math.min(e, 2) + (e > 2 ? 50 * (e - 2) : 0) : 750,
            hit(q: MatchPlayer, s: number, side: number) {
              const ln = Math.max(0, Math.min(4, Math.floor((side * K.U + 450) / 180))); if (lane.has(ln)) return false; lane.add(ln);
              K.hurt(g, a, q, K.amt(a, 'R', q), FT(g, q) || c.f, 'skill:R'); K.add(g, q, 'root', 1, .75 + 1.5 * Math.min(1, s * K.U / 3000), a);
              if (!got++ && !a.dead) { const m = RK(a, 'R', [.4, .5, .6]); [[m, .5], [m! * .66, 1], [m! * .33, 1.5], [m! * .1, 2]].forEach(([v, d]) => K.later(g, K.t(g) + d - .5, () => K.add(g, a, 'ms', v, .5, a, { id: 'maoRms' }))); }
            } });
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * (D(q, a) > 10 ? .7 : .9); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return (hits.length - 1) * .08; } },
    });
    function sapling(g: Game, a: MatchPlayer, at: number[]): any {
      const t0 = K.t(g), bush = K.inBush(at), A = CStats.now(a), b = CStats.of(a.c), bhp = Math.max(0, A.maxHP - (b.hp + b.hpL * CStats.grow(a.lvl)));
      const life = bush ? 30 + .015 * bhp : 30, u = prop(g, a, 'sapling', at, .5 + life);
      let tg: any = null, chase = 0;
      const boom = (t: number) => {
        u.until = 0; let hitC = false;
        foesOf(g, a).filter((q) => D(q, u) < 350 / K.U + .4 && !K.untargetable(q, t)).forEach((q) => {
          hitC = true;
          if (!bush) { K.hurt(g, a, q, K.amt(a, 'E', q), FT(g, q), 'skill:E'); K.add(g, q, 'ms', -.45, 2, a, { id: 'maoE' }); return; }
          for (let i = 0; i < 3; i++) K.later(g, t + i * .75, () => { if (!q.dead && !a.dead) K.hurt(g, a, q, K.scale(K.amt(a, 'E', q), 2 / 3), FT(g, q), 'skill:E'); });
          K.add(g, q, 'ms', -Math.min(.9, .45 + .0001 * bhp + .0001 * (A.ap || 0)), 2, a, { id: 'maoE' });
        });
        if (hitC) K.st(a).sap = (K.st(a).sap || 0) - 4;   // 패시브: 묘목으로 챔피언을 맞히면 쿨 4초 감소
        return false;
      };
      every(g, .25, (t: number) => {
        if (u.until <= 0) return false;
        if (!tg) {
          if (t >= t0 + .5 + life) return boom(t);
          tg = foesOf(g, a).filter((q) => D(q, u) < 475 / K.U + .4 && !K.untargetable(q, t)).sort((x, y) => D(x, u) - D(y, u))[0] || null;
          if (!tg) return;
          chase = t;
        }
        // 쫓기: 초당 600 (챔피언보다 빠르다), 175 안에 닿으면 터짐 · 2.5초가 지나면 그 자리에서 터짐
        if (!tg.dead) { const dd = D(tg, u), st = Math.min(dd, 600 * .25 / K.U); u.pos = [u.pos[0]! + (tg.pos[0] - u.pos[0]!) / (dd || 1) * st, u.pos[1]! + (tg.pos[1] - u.pos[1]!) / (dd || 1) * st]; }
        if ((!tg.dead && D(tg, u) < 175 / K.U + .4) || t - chase >= 2.5 - 1e-6 || tg.dead) return boom(t);
      }, .5);
    }

    // 마스터 이: 패시브 4번째 평타 두 번 · Q 일격 필살(대상 지정 불가, 최대 4번 표식) · W 명상(채널 회복 + 피해 감소) · E 우주류 검술(고정 피해) · R 최후의 전사(처치 관여 시 쿨 70% 감소 · 시간 연장)
    K.def('MasterYi', {
      P: {
        hit(g: Game, a: any, v: any, ctx: any) {
          if (ctx.n % 4 === 0) ctx.r.p += ctx.A.ad * .5 * (ctx.crit ? 1 + ctx.A.critX : 1);
          a.cd2.Q = Math.max(K.t(g), (a.cd2.Q || 0) - 1);
          if (st1(a, 'yiE', K.t(g))) { const d = K.amt(a, 'E', v); if (d) ctx.r.t += (d.t || 0) * (ctx.n % 4 === 0 ? 2 : 1); }
        },
        kill(g: Game, a: any) {
          const t = K.t(g); for (const k of ['Q', 'W', 'E']) if ((a.cd2[k] || 0) > t) a.cd2[k] = t + (a.cd2[k] - t) * .3;
          const r = st1(a, 'yiR', t); if (r) K.live(a, t).filter((x: any) => x.id === 'yiR' || x.id === 'yiRas' || x.id === 'yiRms').forEach((x: any) => { x.until += 7; });
        },
        tick(g: Game, a: any) { if (st1(a, 'yiR', K.t(g))) unslow(g, a); },
      },
      // 4번 표식을 맞은 대상끼리 나눈다: 한 대상만이면 첫 타 100% + 나머지 3번 25%씩 = 최대 175%
      Q: { shape: 'target', r: 600, hit: 'sure', ct: .9,
        hits(a: any, to: any, tg: any, foes: any) { if (D(tg, a) > 600 / 150 + 1.3) return []; return [tg, ...foes.filter((q: any) => q !== tg && Sim.dist(q.pos, tg.pos) < 600 / 150).sort((x: any, y: any) => Sim.dist(x.pos, tg.pos) - Sim.dist(y.pos, tg.pos)).slice(0, 3)]; },
        self: [{ buff: 'untarget', v: 1, dur: .9 }],
        fx: [{ dmg: 'Q', xf: (g: Game, c: any) => { const n = Math.max(1, c.hits.length); return (1 + .25 * (4 - n) / n) / 1.75; } }],
        after: [{ call(g: Game, c: any) { if (c.tg && !c.tg.dead) Sim3.moveToward(g, c.a, c.tg.pos, Math.max(0, D(c.tg, c.a) - .5)); } }],
        bonus(g: Game, a: any, tg: any) { return a.hp < .4 ? .1 : 0; } },
      // W 명상: 4초 채널, 0.5초마다 회복(잃은 체력 비례 최대 2배), 처음 0.5초 70% · 그 뒤 45~55% 피해 감소. 끊기면 멈춘다
      W: { shape: 'self', kind: 'self', hit: 'sure', chan: 4, fx: [],
        self: [{ buff: 'dr', v: .7, dur: .5, id: 'yiW0' }, { call(g: Game, c: any) {
          const a = c.a, t0 = K.t(g), h = { b: [15, 25, 35, 45, 55], r: [[[12.5, 12.5, 12.5, 12.5, 12.5], 'ap']] };
          K.add(g, a, 'dr', RK(a, 'W', [.45, .475, .5, .525, .55]), 4.5, a, { id: 'yiW' });
          for (let i = 1; i <= 8; i++) K.later(g, t0 + i * .5, () => {
            const ch = a.k3 && a.k3.chan; if (a.dead) return;
            if (!ch || ch.key !== 'W') { K.live(a, K.t(g)).filter((x: any) => x.id === 'yiW').forEach((x: any) => { x.until = Math.min(x.until, K.t(g) + .5); }); return; }
            Sim3.heal(g, a, K.healAmt(a, h, a, 'W') * (1 + (1 - a.hp)));
          });
        } }],
        when(g: Game, f: any, a: any, foes: any) { const inc = Sim3.incoming(g, a, foes); return a.hp < .4 && inc > 0 && inc < .12 ? { v: .3, tg: a, to: [...a.pos] } : null; } },
      E: { shape: 'self', kind: 'self', use: ['buff'], v: .3, self: [{ buff: 'yiE', v: 1, dur: 5 }] },
      R: { shape: 'self', kind: 'self', use: ['onFight'], v: .5,
        self: [{ buff: 'yiR', v: 1, dur: 7, id: 'yiR' }, { buff: 'as', v: (g: Game, c: any) => RK(c.a, 'R', [.25, .45, .65]), dur: 7, id: 'yiRas' }, { buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'R', [.35, .45, .55]), dur: 7, id: 'yiRms' }, { call: (g: Game, c: any) => unslow(g, c.a) }],
        when(g: Game, f: any, a: any, foes: any) { const n = foes.filter((q: any) => D(q, a) < 6).length; return n ? { v: .45 + n * .05, tg: a, to: [...a.pos] } : null; } },
    });

    // 멜: 패시브 압도(쌓인 피해가 남은 체력을 넘으면 처형) · 스킬마다 빛 3개 → 다음 평타 추가 투사체 · Q 광휘 연사 · W 반박(무적 + 투사체 되받기) · E 태양 올가미(속박 + 장판) · R 황금 일식(압도 대상 전원)
    const owStack = (g: Game, a: MatchPlayer, q: MatchPlayer, n: number) => {
      if (q.dead || !n) return;
      const s = K.addMark(g, a, q, 'ow', n, 999, 5), A = CStats.now(a), r = a.lvl >= 6 ? Sim3.rank(a, 'R') : 0;
      const stored = [50, 60, 70, 80][r]! + .1 * A.ap + (s - 1) * ([2, 3, 4, 5][r]! + .0075 * A.ap);
      const sh = q.sh && q.sh.until > g.t ? q.sh.v : 0;
      if (Sim3.frac(a, q, { m: stored }) >= q.hp + sh) { K.takeMark(q, 'ow', a); Sim3.deal(g, a, q, q.hp + sh + .01, FT(g, q), { tag: 'skill:P' }); }
    };
    K.def('Mel', {
      dm: { E: { t: 'm', b: [60, 105, 150, 195, 240], r: [[[60, 60, 60, 60, 60], 'ap']] }, Ef: { t: 'm', b: [16, 32, 48, 64, 80], r: [[[8, 8, 8, 8, 8], 'ap']] },
        Rs: { t: 'm', b: [4, 7, 10], r: [[[3.5, 3.5, 3.5], 'ap']] } },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const n = K.stk(a, 'sb'); if (n) { ctx.r.m += n * (L(a, 8, 25) + .01 * ctx.A.ap); K.st(a).stk.sb = { n: 0 }; ctx.sbN = n; } },
        after(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { owStack(g, a, v, 1 + (ctx.sbN || 0)); },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { K.addStk(g, a, 'sb', 3, 9, 5); const n = ({ E: 2, R: 1 } as Dict)[sk.key] || 0; hits.forEach((q: MatchPlayer) => owStack(g, a, q, n)); },   // Q는 볼트 폭발마다 1중첩 (아래)
        // W 반박: 0.75초 동안 받는 피해 없음. 원거리 공격은 되받아 친다 (원래 피해의 40~60% + 주문력 100당 5%, 마법)
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) {
          const t = K.t(g); if (!st1(v, 'melW', t) || !src || src.side === v.side) return;
          const raw = ctx.fr * HP(v); ctx.fr = 0;
          if (src.rng >= 5 && !src.dead) K.hurt(g, v, src, { m: raw * (RK(v, 'W', [.4, .45, .5, .55, .6])! + .0005 * (CStats.now(v).ap || 0)) }, FT(g, src), 'skill:W');
        },
      },
      // Q 광휘 연사: 0.7초 동안 볼트 6~10개가 지점 둘레(반경 60)에 고르게 떨어져 각각 폭발 220 (데이터 피해 = 볼트 전부 합).
      //  폭발마다 그 자리에 있는 적 (조준이 맞은 대상)에게 1/n씩 + 압도 1중첩 — 가운데 서 있으면 다 맞고, 가장자리나 빠져나가면 일부만
      Q: { shape: 'circle', r: 950, rad: 280, spd: 4500, ct: .25, fx: [],
        after: [{ call(g: Game, c: any) {
          const a = c.a, n = RK(a, 'Q', [6, 7, 8, 9, 10]), at = [...c.to], el = c.hits.slice(), t0 = K.t(g);
          for (let i = 0; i < n!; i++) {
            const an = i / n! * Math.PI * 2, p = [at[0] + DMath.cos(an) * 60 / K.U, at[1] + DMath.sin(an) * 60 / K.U];
            K.later(g, t0 + .25 + .7 * i / n!, () => { if (a.dead) return; const t = K.t(g); el.filter((q: MatchPlayer) => !q.dead && Sim.dist(q.pos, p) < (220 + 65) / K.U && !K.untargetable(q, t)).forEach((q: MatchPlayer) => { K.hurt(g, a, q, K.scale(K.amt(a, 'Q', q), 1 / n!), FT(g, q) || c.f, 'skill:Q'); owStack(g, a, q, 1); }); });
          }
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * .9; } },
      W: { shape: 'self', kind: 'self', hit: 'sure', self: [{ buff: 'melW', v: 1, dur: .75 }, { buff: 'ms', v: .3, dur: 1.5 }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const inc = Sim3.incoming(g, a, foes), rg = foes.filter((q: MatchPlayer) => q.rng >= 5 && D(q, a) < q.rng + 1).length; return (inc > .08 && (a.hp < .55 || rg >= 2)) ? { v: .3 + rg * .05, tg: a, to: [...a.pos] } : null; } },
      E: { shape: 'line', r: 1050, w: 160, spd: 1000,
        fx: [{ dmg: 'E' }, { cc: 'root', dur: 1, durF: byR([1.25, 1.5, 1.75, 2, 2.25], 'E') }, { slow: .3, dur: 2 }, { dot: 'Ef', dur: 1.5, x: 1.5, id: 'melEf' }] },
      // R: 압도 표식이 있는 적 모두 (설계: 실제는 전역이지만 전역 궁은 싸움 범위로 묶는다 — 싸움 밖 저격이 되지 않게 2900)
      R: { shape: 'target', r: 2900, hit: 'sure', need0: .2, bonus: (g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) => (hits.length - 1) * .05, need: (a: MatchPlayer) => foesOf(K.g, a).some((q) => K.mark(q, 'ow', a)),
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return K.mark(tg, 'ow', a) ? foes.filter((q: MatchPlayer) => K.mark(q, 'ow', a)) : []; },
        fx: [{ dmg: 'R' }, { dmg: 'Rs', if: () => true, ifEst: false, xf: (g: Game, c: any, q: MatchPlayer) => K.mark(q, 'ow', c.a) }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { const n = K.mark(q, 'ow', a), A = CStats.now(a), r = Sim3.rank(a, 'R'); return Sim3.frac(a, q, K.amt(a, 'Rs', q)) * n + Sim3.frac(a, q, { m: [50, 60, 70, 80][r]! + .1 * A.ap + n * ([2, 3, 4, 5][r]! + .0075 * A.ap) }) * .5; } },
    });

    // 밀리오: 패시브 불타오르기(아군 다음 공격 추가 피해 + 화상) · Q 불꽃 차기(첫 적 밀쳐 기절 → 폭발) · W 모닥불(따라다니며 회복 · 사거리) · E 포옹(보호막 2충전) · R 생명의 숨결(회복 · 정화)
    const fired = (g: Game, m: MatchPlayer, q: MatchPlayer) => K.add(g, q, 'milioP', 1, 4, m, { id: 'milioP' });
    K.def('Milio', {
      dm: { Wh: { t: 't', b: [70, 90, 110, 130, 150], r: [[[15, 15, 15, 15, 15], 'ap']] } },
      Q: { shape: 'line', r: 1200, w: 120, spd: 1200, stop: 1, ct: .25,
        fx: [{ cc: 'knockback', dur: 1, d: 1.8 }, { dmg: 'Q' }, { slow: .4, dur: 1.5 },
          { call(g: Game, c: any, q: MatchPlayer) { foesOf(g, c.a).filter((x) => x !== q && D(x, q) < 1.7 && !K.untargetable(x, K.t(g))).forEach((x) => { K.hurt(g, c.a, x, K.amt(c.a, 'Q', x), c.f, 'skill:Q'); K.add(g, x, 'ms', -.4, 1.5, c.a, { id: 'milQ' }); }); } }] },
      // W 모닥불: 아군에게 6초 붙어 다니며 둘레(415) 아군을 0.264초마다 회복 (합계 = 데이터, 0.25초씩 24번에 나눔) · 기본 사거리 10~20% · 불타오르기는 처음 + 3초마다
      W: { shape: 'ally', r: 650, hit: 'sure', kind: 'ally', to: 'ally', use: ['buff'], v: .3,
        self: [{ heal: 'Wh', x: 1 / 6, to: 'ally', if: () => false }, { call(g: Game, c: any) {   // 첫 줄은 쓰는 때 판단용 (실제 회복은 아래)
          const m = c.a, al = c.ally || m, t0 = K.t(g), add = (Math.max(0, (al.rng || 3.6) - 3.6) + 125 / 150) * RK(m, 'W', [.1, .125, .15, .175, .2])!, R = 415 / K.U + .6;   // 기본 사거리(맵 단위) 비례
          const near = () => allyOf(g, m).filter((q) => D(q, al) < R);
          near().forEach((q) => fired(g, m, q));
          al.rng += add; K.later(g, t0 + 6, () => { al.rng -= add; });
          let n = 0;
          every(g, .25, (t: number) => {
            if (m.dead || n >= 24) return false;
            n++; near().forEach((q) => Sim3.heal(g, q, K.healAmt(m, 'Wh', q, 'W') / 24));
            if (n % 12 === 0) near().forEach((q) => fired(g, m, q));
          }, 0);
        } }] },
      E: { shape: 'ally', r: 650, hit: 'sure', kind: 'ally', to: 'ally', ammo: { n: 2, re: [15, 14, 13, 12, 11] }, gapA: .5,
        self: [{ shield: { b: [45, 75, 105, 135, 165], r: [[[45, 45, 45, 45, 45], 'ap']] }, dur: 2.5, to: 'ally' }, { buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'E', [.12, .14, .16, .18, .2]), dur: 2.5, to: 'ally' },
          { call(g: Game, c: any) { fired(g, c.a, c.ally || c.a); } }] },
      // R: 둘레 아군 회복 + 공중에 뜬 것 말고 상태이상 정화 + 강인함 65% 3초
      R: { shape: 'self', rad: 700, kind: 'self', hit: 'sure', ct: .75,
        self: [{ call(g: Game, c: any) {
          const m = c.a, h = { b: [150, 250, 350], r: [[[50, 50, 50], 'ap']] };
          allyOf(g, m).filter((q) => D(q, m) < 700 / 150 + .6).forEach((q) => { Sim3.heal(g, q, K.healAmt(m, h, q, 'R')); cleanse(g, q, false); K.add(g, q, 'ten', .65, 3, m, { id: 'milR' }); fired(g, m, q); });
        } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) {
          const t = K.t(g), al = us.filter((q: MatchPlayer) => !q.dead && D(q, a) < 700 / 150 + .6);
          const cc = al.filter((q: MatchPlayer) => (q.cc || 0) > t + .5 && !(q.k3 && K.live(q, t).some((x: any) => K.CCT[x.type] && K.CCT[x.type].air))).length;
          const low = al.filter((q: MatchPlayer) => q.hp < .4 && Sim3.incoming(g, q, foes) > 0).length;
          return cc + low >= 1 && (cc + low >= 2 || al.some((q: MatchPlayer) => Sim.isCarry(q) && ((q.cc || 0) > t + .5 || q.hp < .35))) ? { v: .3 + (cc + low) * .1, tg: a, to: [...a.pos] } : null;
        } },
    });

    // 미스 포츈: 패시브 사랑의 인사(새 대상 첫 평타 추가 피해 · W 쿨 감소) · Q 한 발에 두 명 · W 활보(공속) · E 총알은 비를 타고(둔화 장판) · R 쌍권총 난사(3초 채널 원뿔)
    K.def('MissFortune', {
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(a); if (k.lt !== v) { k.lt = v; ctx.r.p += ctx.A.ad * L(a, .5, 1); a.cd2.W = Math.max(K.t(g), (a.cd2.W || 0) - 2); } },
      },
      // Q: 대상 뒤 500 안의 적에게 튕긴다 (첫 대상이 죽으면 두 번째는 치명타)
      Q: { shape: 'target', r: 550, hit: 'sure',
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { if (D(tg, a) > 550 / 150 + 1.3) return []; const b = foes.filter((q: MatchPlayer) => q !== tg && Sim.dist(q.pos, tg.pos) < 500 / 150 && D(q, a) > D(tg, a) - .5).sort((x: MatchPlayer, y: MatchPlayer) => Sim.dist(x.pos, tg.pos) - Sim.dist(y.pos, tg.pos))[0]; return b ? [tg, b] : [tg]; },
        fx: [{ dmg: 'Q', xf: (g: Game, c: any, q: MatchPlayer) => (c.hits[0] !== q && c.hits[0] && c.hits[0].dead ? 1 + CStats.now(c.a).critX : 1) }] },
      W: { shape: 'self', kind: 'self', use: ['onFight'], v: .3,
        self: [{ buff: 'as', v: (g: Game, c: any) => RK(c.a, 'W', [.4, .55, .7, .85, 1]), dur: 4 }, { buff: 'ms', v: .15, dur: 4 }] },
      E: { shape: 'circle', r: 1000, rad: 200, hit: 'sure', fx: [],
        after: [{ call: (g: Game, c: any) => pulse(g, c, { at: c.to, rad: 250, dur: 2, every: .25, fx: [{ dmg: 'E', x: 1 / 8 }, { slow: .4, dur: .5, id: 'mfE' }] }) }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'E', q)) * .75; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return .03 + hits.length * .02; } },
      // R: 0.25초마다 한 파 (데이터는 다 맞은 합계 → 12파로 나눔). 치명타 120%
      R: { shape: 'cone', r: 1450, ang: 34, hit: 'sure', chan: 3, every: .25,
        fx: [], tick: [{ dmg: 'R', x: 1 / 12, xf: (g: Game, c: any) => 1 + (CStats.now(c.a).crit || 0) * .2 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return (hits.length - 1) * .1 + (hits.some((q: MatchPlayer) => (q.cc || 0) > K.t(g) + 1) ? .1 : 0); } },
    });

    // 오공: 패시브 돌가죽(챔피언 피해마다 방어 · 회복 중첩) · Q 다음 평타 방깎 · W 분신 + 투명 돌진 · E 근두운(최대 3명) · R 회전(2초씩 두 번)
    K.def('MonkeyKing', {
      P: {
        tick(g: Game, a: MatchPlayer) { const n = K.stk(a, 'ss'); K.add(g, a, 'armF', L(a, 6, 10) * (1 + n), 1.5, a, { id: 'wkP' }); if (!a.dead) Sim3.heal(g, a, HP(a) * .0007 * (1 + n)); },
        hit(g: Game, a: MatchPlayer) { K.addStk(g, a, 'ss', 1, 5, 5); a.cd2.Q = Math.max(K.t(g), (a.cd2.Q || 0) - .5); K.clear(a, (x: any) => x.id === 'wkW' || x.id === 'wkWu'); },   // 평타하면 W 투명이 풀린다
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if (hits.length) K.addStk(g, a, 'ss', 1, 5, 5); },
      },
      Q: { shape: 'self', rad: 250, kind: 'self', use: ['buff'], v: .3,
        self: [{ next: { n: 1, add: 'Q', dur: 5, fx: [{ debuff: 'arm', v: (g: Game, c: any) => -RK(c.a, 'Q', [.1, .15, .2, .25, .3])!, dur: 3, id: 'wkQ' }] } }, { call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] },
      // W: 1초 투명 (평타하면 풀림) · 300 돌진 · 제자리에 3.25초 분신 (공격력 35~55%로 평타)
      //  투명은 은신 상태 (대상 지정 스킬 · 평타만 못 노린다, 범위 스킬은 맞는다)
      W: { shape: 'point', r: 300, hit: 'sure', kind: 'self', fx: [],
        self: [{ buff: 'stealth', v: 1, dur: 1, id: 'wkWu' }, { buff: 'unseen', v: 1, dur: 1, id: 'wkW' }, { summon: { name: 'clone', dur: 3.25, follow: 0, rng: 1.3, fragile: .1, as: (a: MatchPlayer, A: any) => A.as, dmg: (a: MatchPlayer, A: any) => ({ p: A.ad * RK(a, 'W', [.35, .4, .45, .5, .55])! }) } }, { dash: 'point', d: 2 }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const th = foes.filter((q: MatchPlayer) => D(q, a) < 3.5);
          if (a.hp < .35 && th.length) return { v: .35, tg: a, to: Sim.toward(a.pos, a.side, 2) };
          return th.length && g.t - (f.t0 || g.t) >= 1 ? { v: .15 + th.length * .03, tg: th[0], to: [...th[0]!.pos] } : null;
        } },
      E: { shape: 'target', r: 625, hit: 'sure', kind: 'dash',
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { if (D(tg, a) > 625 / 150 + 1.3) return []; return [tg, ...foes.filter((q: MatchPlayer) => q !== tg && Sim.dist(q.pos, tg.pos) < 1.8).slice(0, 2)]; },
        self: [{ dash: 'target', d: 625 / 150 + 1, gap: .6 }], fx: [{ dmg: 'E' }],
        after: [{ buff: 'as', v: (g: Game, c: any) => RK(c.a, 'E', [.35, .4, .45, .5, .55]), dur: 5 }] },
      // R 회전: 2초 동안 0.25초마다 (데이터 합계 / 8) · 처음 맞으면 0.6초 띄움 · 8초 안에 한 번 더
      R: { win: 8, gap: 1, cdFirst: 1, stages: [
        { shape: 'self', rad: 315, hit: 'sure', chan: 2, every: .25, fx: [{ cc: 'knockup', dur: .6 }], tick: [{ dmg: 'R', x: 1 / 8 }], self: [{ buff: 'ms', v: .2, dur: 2 }],
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return (hits.length - 1) * .1; } },
        { shape: 'self', rad: 315, hit: 'sure', chan: 2, every: .25, fx: [{ cc: 'knockup', dur: .6 }], tick: [{ dmg: 'R', x: 1 / 8 }], self: [{ buff: 'ms', v: .2, dur: 2 }], need0: .05 },
      ] },
    });

    // 모데카이저: 패시브 어둠의 부상(3중첩 → 주변 매초 피해) · Q 혼자 맞으면 더 · W 불멸(잠재 보호막 → 재시전 회복) · E 죽음의 손아귀(끌기 · 마관) · R 죽음의 세계(둘만 7초, 능력치 10% 빼앗기)
    K.def('Mordekaiser', {
      P: {
        fight(g: Game, a: MatchPlayer) { K.add(g, a, 'mpenP', RK(a, 'E', [.05, .075, .1, .125, .15]), 60, a, { id: 'morE' }); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { ctx.r.m += .4 * ctx.A.ap; K.addStk(g, a, 'dr', 1, 3, 4); },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if (hits.length && sk.dmg) K.addStk(g, a, 'dr', 1, 3, 4); },
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), t = K.t(g), f = FT(g, a), A = CStats.now(a);
          if (!f) k.pot = Math.max(0, (k.pot || 0) - L(a, 8, 25) * 3);
          if (K.stk(a, 'dr') < 3 || !f) return;
          K.add(g, a, 'ms', L(a, .03, .09), 1.2, a, { id: 'morP' });
          foesOf(g, a).filter((q) => D(q, a) < 325 / 150 + .6 && !K.untargetable(q, t)).forEach((q) => K.hurt(g, a, q, { m: 5 + .3 * A.ap + L(a, .01, .05) * HP(q) }, f, 'skill:P'));
        },
        // 잠재 보호막: 준 피해 45% + 받은 피해 7.5% (최대 체력 30%까지)
        deal(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(a); k.pot = Math.min(.3 * HP(a), (k.pot || 0) + ctx.fr * HP(v) * .45); },
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) { if (src && src.side !== v.side) { const k = K.st(v); k.pot = Math.min(.3 * HP(v), (k.pot || 0) + ctx.fr * HP(v) * .075); } },
        kill(g: Game, a: MatchPlayer, v: MatchPlayer) { if (a.k3.realm && a.k3.realm.w === v) { a.k3.realm.until = 0; } },
        death(g: Game, a: MatchPlayer) { const r = a.k3 && a.k3.realm; if (r) { r.until = 0; if (r.w.k3 && r.w.k3.realm) r.w.k3.realm.until = 0; } },
      },
      // Q: 0~45(레벨) 추가 · 혼자 맞으면 30~50% 더
      Q: { shape: 'line', r: 625, w: 160, ct: .5,
        fx: [{ dmg: 'Q', xf: (g: Game, c: any, q: MatchPlayer) => { const d = K.amt(c.a, 'Q', q); return (1 + (d && d.m ? L(c.a, 0, 45) / d.m : 0)) * (c.hits.length === 1 ? 1 + RK(c.a, 'Q', [.3, .35, .4, .45, .5])! : 1); } }] },
      W: { win: 4, gap: .5, cdFirst: 1, stages: [
        { shape: 'self', kind: 'self', hit: 'sure', fx: [],
          self: [{ call(g: Game, c: any) { const k = K.st(c.a), v = (k.pot || 0) / HP(c.a); k.pot = 0; k.wsh = v; if (v > 0) Sim3.addShield(g, c.a, v, 4); } }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const k = K.st(a), inc = Sim3.incoming(g, a, foes); return (k.pot || 0) > .08 * HP(a) && (inc > .03 || a.hp < .5) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
        { shape: 'self', kind: 'self', hit: 'sure', fx: [],
          self: [{ call(g: Game, c: any) { const a = c.a, k = K.st(a), left = Math.min(k.wsh || 0, a.sh && a.sh.until > g.t ? a.sh.v : 0); if (left > 0) { a.sh.v -= left; Sim3.heal(g, a, left * HP(a) * RK(a, 'W', [.35, .375, .4, .425, .45])!); } k.wsh = 0; } }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const k = K.st(a), left = Math.min(k.wsh || 0, a.sh && a.sh.until > g.t ? a.sh.v : 0), re = k.re && k.re.W; return left > .03 && (a.hp < .4 || (re && K.t(g) - re.at > 2.5)) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
      ] },
      E: { shape: 'line', r: 700, w: 200, land: .5, fx: [{ dmg: 'E' }, { cc: 'pull', dur: .3, d: 250 / 150 }] },
      // R: 대상과 단둘이 7초 (안과 밖은 서로 피해를 못 준다 — 위 전역 계기) · 대상 최대 체력 10% 회복 · 능력치 10% 빼앗기
      R: { shape: 'target', r: 650, hit: 'sure', ct: .5,
        fx: [{ slow: .75, dur: .5 },
          { call(g: Game, c: any, q: MatchPlayer) {
            const a = c.a, t = K.t(g), Q = CStats.now(q);
            K.st(a).realm = { w: q, until: t + 7 }; K.st(q).realm = { w: a, until: t + 7 };
            Sim3.heal(g, a, HP(q) * .1);
            for (const [ty, fl, v] of [['ad', 'adF', Q.ad], ['ap', 'apF', Q.ap], ['arm', 'armF', Q.arm], ['mr', 'mrF', Q.mr]]) { K.add(g, q, ty, -.1, 7, a, { id: 'morR' + ty }); K.add(g, a, fl, (v || 0) * .1, 7, a, { id: 'morR' + fl }); }
          } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return .1 + (Sim.isCarry(q) ? .1 : 0); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (Sim.isCarry(tg) ? .15 : 0) + (tg.hp < .6 ? .1 : 0); } },
    });

    // 모르가나: 패시브 스킬 피해 18% 회복(W 쿨 감소) · Q 속박 · W 고통의 그림자(잃은 체력 비례 장판) · E 칠흑의 방패(마법 보호막 + 상태이상 면역) · R 영혼의 족쇄(3초 버티면 다시 피해 + 기절)
    K.def('Morgana', {
      dm: { W1: { t: 'm', b: [6, 11.5, 17, 22.5, 28], r: [[[8.5, 8.5, 8.5, 8.5, 8.5], 'ap']] } },
      P: {
        deal(g: Game, a: any, v: any, ctx: any) { if (/^skill/.test(ctx.tag || '') && ctx.fr > 0) { Sim3.heal(g, a, ctx.fr * HP(v) * .18); const t = K.t(g); if ((a.cd2.W || 0) > t) a.cd2.W -= K.cdOf(a, Sim3.kit(a).find((s: any) => s.key === 'W')) * .05; } },
      },
      Q: { shape: 'line', r: 1300, w: 140, spd: 1200, stop: 1, fx: [{ dmg: 'Q' }, { cc: 'root', dur: 1, durF: byR([2, 2.25, 2.5, 2.75, 3], 'Q') }] },
      W: { shape: 'circle', r: 900, rad: 280, hit: 'sure', fx: [],
        after: [{ call: (g: Game, c: any) => pulse(g, c, { at: c.to, rad: 280, dur: 5.5, every: .5, fx: [{ dmg: 'W1', xf: (g: Game, c: any, q: any) => 1 + 1.7 * (1 - q.hp) }] }) }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'W1', q)) * (1 + 1.7 * (1 - q.hp)) * 6; } },
      // E 칠흑의 방패: 5초 동안 마법 피해만 흡수하는 보호막 (위 전역 계기 — 일반 보호막보다 먼저) · 보호막이 남아 있는 동안 상태이상 면역
      E: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally',
        self: [{ call(g: Game, c: any) {
          const q = c.ally || c.a, t = K.t(g), v = K.healAmt(c.a, { b: [100, 155, 210, 265, 320], r: [[[70, 70, 70, 70, 70], 'ap']] }, q, 'E') * (1 + K.sum(c.a, 'hsp', t)) / HP(q);
          K.add(g, q, 'morgE', v, 5, c.a, { id: 'morgE' }); K.add(g, q, 'unstop', 'full', 5, c.a, { id: 'morgEu' }); q._mixOn = t + 5;
        } }],
        when(g: Game, f: any, a: any, foes: any, us: any) {
          let best = null;
          for (const q of us.filter((x: any) => !x.dead && D(x, a) < 800 / 150 + 1)) {
            const th = foes.filter((x: any) => D(x, q) < (x.rng < 5 ? 4 : 6)).length; if (!th) continue;
            const v = .15 + th * .07 + (Sim.isCarry(q) ? .1 : 0) + (q.hp < .5 ? .1 : 0) + ((q.cc || 0) > K.t(g) ? -.2 : 0);
            if (!best || v > best.v) best = { v, tg: q, to: [...q.pos], ally: [q] };
          }
          return best && (g.t - (f.t0 || g.t) >= .5 || best.v > .35) ? best : null;
        } },
      R: { shape: 'self', rad: 625, hit: 'sure', ct: .35,
        need: (a: any, g: Game) => foesOf(g, a).some((q) => D(q, a) < 575 / 150 + .5),
        self: [{ buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'R', [.2, .4, .6]), dur: 3 }],
        fx: [{ dmg: 'R', x: .5 }, { slow: .2, dur: 3, id: 'morR' },
          { delay: 3, if: (g: Game, c: any, q: any) => !c.a.dead && D(q, c.a) < 1050 / 150, dmg: 'R', x: .5 },
          { delay: 3, if: (g: Game, c: any, q: any) => !c.a.dead && D(q, c.a) < 1050 / 150, cc: 'stun', dur: 1, durF: byR([1.5, 1.75, 2], 'R') }],
        bonus(g: Game, a: any, tg: any, hits: any) { return (hits.length - 1) * .12; } },
    });

    // 나피리: 패시브 무리(소환수, 레벨 따라 2~5마리) · Q 단검 2번(출혈 중이면 남은 출혈 + 추가 피해 · 회복) · W 무리의 부름(대상 지정 불가 · 무리 추가) · E 돌진 · R 사냥개의 추격(처치하면 한 번 더 + 보호막)
    const packN = (a: MatchPlayer) => a.lvl >= 16 ? 5 : a.lvl >= 11 ? 4 : a.lvl >= 6 ? 3 : 2;
    const pack = (g: Game, a: MatchPlayer, n: number, dur: number = 9999, tmp?: number) => K.summon(g, a, { name: tmp ? 'pack2' : 'pack', n, dur, follow: 1, rng: 1, as: .85, fragile: .03, max: tmp ? 2 : packN(a),
      dmg: (a: MatchPlayer, A: any) => ({ p: 10 + 2 * a.lvl + .1 * A.bonusAD }) }, { key: 'P', tg: null });
    const packs = (a: MatchPlayer, t: number) => K.st(a).units.filter((u: any) => (u.name === 'pack' || u.name === 'pack2') && u.until > t && u.hp > 0);
    const naQ = { call(g: Game, c: any, q: MatchPlayer) {
      const a = c.a, t = K.t(g), b = K.mark(q, 'naQ', a);
      if (!b) { K.hurt(g, a, q, K.amt(a, 'Q1', q, 'Q'), c.f, 'skill:Q'); Sim3.dot(g, a, q, K.scale(K.amt(a, 'Qb', q, 'Q'), 1 / 5), 5, 'naQ', 'skill:Q'); K.addMark(g, a, q, 'naQ', 1, 1, 5); return; }
      // 이미 출혈: 남은 출혈 즉시 + 추가 피해 (기본 최대 2배 · 계수 최대 3.5배, 잃은 체력 비례) + 회복
      const m = 1 - q.hp, left = Math.max(0, (q.k3.mk['naQ:' + a.c + a.side].until - t) / 5);
      q.dots = (q.dots || []).filter((x: any) => !(x.id === 'naQ' && x.a === a)); K.takeMark(q, 'naQ', a);
      const bb = K.amt(a, { t: 'p', b: [30, 45, 60, 75, 90] }, q, 'Q'), br = K.amt(a, { t: 'p', b: [0], r: [[[40, 40, 40, 40, 40], 'bad']] }, q, 'Q');
      K.hurt(g, a, q, { p: ((K.amt(a, 'Qb', q, 'Q') || {}).p || 0) * left + bb.p * (1 + m) + br.p * (1 + 2.5 * m) }, c.f, 'skill:Q');
      Sim3.heal(g, a, K.healAmt(a, { b: [45, 60, 75, 90, 105], r: [[[40, 40, 40, 40, 40], 'bad']] }, a, 'Q'));
    } };
    K.def('Naafiri', {
      dm: { Q1: { t: 'p', b: [35, 40, 45, 50, 55], r: [[[20, 20, 20, 20, 20], 'bad']] }, Qb: { t: 'p', b: [35, 60, 85, 110, 135], r: [[[80, 80, 80, 80, 80], 'bad']] } },
      P: {
        // 무리: 경기 시작 · 부활 때 최대 수 · 그 밖에는 모자랄 때 주기마다 한 마리 (스킬로 챔피언을 맞히면 4초 · 처치마다 1초 줄어든다)
        init(g: Game, a: MatchPlayer) { const k = K.st(a); pack(g, a, packN(a)); k.pk = 0; k.cs0 = a.cs || 0; },
        death(g: Game, a: MatchPlayer) { const k = K.st(a); k.units = k.units.filter((u: any) => u.name !== 'pack' && u.name !== 'pack2'); k.rsp = 1; },
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), t = K.t(g), cd = a.lvl >= 11 ? 10 : a.lvl >= 6 ? 20 : 30, have = packs(a, t).filter((u: any) => u.name === 'pack').length;
          if (k.rsp) { k.rsp = 0; if (have < packN(a)) pack(g, a, packN(a) - have); k.pk = t + cd; return; }   // 부활
          const d = (a.cs || 0) - (k.cs0 || 0); if (d > 0) { k.pk = (k.pk || t) - d; k.cs0 = a.cs; }
          if (have >= packN(a)) { k.pk = t + cd; return; }
          if (t >= (k.pk || 0)) { k.pk = t + cd; pack(g, a, 1); }
        },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) {
          const k = K.st(a), t = K.t(g);
          if (hits.length && sk.dmg) k.pk = (k.pk || t) - 4;
          if (sk.key === 'R') { if (k.rRe > t) { Sim3.addShield(g, a, K.healAmt(a, { b: [100, 150, 200], r: [[[150, 150, 150], 'bad']] }, a, 'R') / HP(a), 3); a.cd2.R = k.rCd; a.ultAt = Math.ceil(a.cd2.R); k.rRe = 0; } else k.rAt = t; }
        },
        kill(g: Game, a: MatchPlayer) { const k = K.st(a), t = K.t(g); k.pk = (k.pk || t) - 1; if (t - (k.rAt ?? -99) < 7 && !(k.rRe > t)) { k.rCd = a.cd2.R; a.cd2.R = t; k.rRe = t + 12; K.later(g, t + 12, () => { if (k.rRe && k.rRe <= K.t(g) + .01) { a.cd2.R = Math.max(a.cd2.R || 0, k.rCd); k.rRe = 0; } }); } },
      },
      Q: { win: 4, gap: .5, stages: [
        { shape: 'line', r: 900, w: 50, spd: 1700, fx: [naQ], dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * (K.mark(q, 'naQ', a) ? 1.2 : 1); } },
        { shape: 'line', r: 900, w: 50, spd: 1700, free: 1, fx: [naQ], dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * (K.mark(q, 'naQ', a) ? 1.2 : 1); } },
      ] },
      W: { shape: 'self', kind: 'self', hit: 'sure',
        self: [{ buff: 'untarget', v: 1, dur: 1 }, { buff: 'ad', v: .2, dur: 5 }, { buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'W', [.2, .225, .25, .275, .3]), dur: 5 },
          { delay: 1.25, call(g: Game, c: any) { if (!c.a.dead) pack(g, c.a, 2, 3.75, 1); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < 5).length; return n && (a.hp < .5 || Sim3.incoming(g, a, foes) > .06 || g.t - (f.t0 || g.t) < 1) ? { v: .3 + n * .03, tg: a, to: [...a.pos] } : null; } },
      E: { shape: 'circle', r: 350, rad: 230, hit: 'sure', kind: 'dash', use: ['escape', 'always'],
        self: [{ dash: 'point', d: 350 / 150 }], fx: [{ dmg: 'E' }] },
      // R: 0.75초 채널 뒤 돌진 (무리도 함께, 한 마리마다 10%) · 처치 관여하면 12초 안에 한 번 더 (보호막)
      R: { shape: 'target', r: 900, hit: 'sure', kind: 'dash', ct: .75,
        fx: [{ delay: .75, dash: 'target', d: 900 / 150 + 1, gap: .6 }, { delay: .75, dmg: 'R', xf: (g: Game, c: any) => 1 + .1 * packs(c.a, K.t(g)).length }, { delay: .75, slow: .99, dur: .25 }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * (1 + .1 * packs(a, K.t(g)).length); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (Sim.isCarry(tg) ? .1 : 0) + (tg.hp < .5 ? .1 : 0); } },
    });

    // 나미: 패시브 아군 이동 속도 · Q 물방울(띄움 1.5초) · W 밀물 썰물(적 · 아군 번갈아 튕김) · E 축복(아군 다음 3번 추가 피해 + 둔화) · R 해일(띄움 + 둔화)
    const tides = (g: Game, n: MatchPlayer, q: MatchPlayer, k: number = 1) => K.add(g, q, 'ms', .25 * k, 1.5, n, { id: 'namiP' });
    const ebb = (g: Game, c: any, first: MatchPlayer, skip?: boolean) => {
      const a = c.a, mult = 1 - .1 + .001 * (CStats.now(a).ap || 0), seen = new Set([first]);
      let cur = first, k = 1;
      const go = (q: MatchPlayer) => { if (q.side === a.side) { Sim3.heal(g, q, K.healAmt(a, 'Wh', q, 'W') * k); tides(g, a, q); } else K.hurt(g, a, q, K.scale(K.amt(a, 'W', q), k), c.f || FT(g, q), 'skill:W'); };
      if (!skip) go(cur);
      for (let i = 0; i < 2; i++) {
        const want = cur.side === a.side ? 'foe' : 'ally';
        const nx = g.pl.filter((q) => !q.dead && !q.recall && !seen.has(q) && (want === 'foe' ? q.side !== a.side : q.side === a.side) && D(q, cur) < 725 / 150 + .5 && !K.untargetable(q, K.t(g))).sort((x, y) => (want === 'ally' ? x.hp - y.hp : D(x, cur) - D(y, cur)))[0];
        if (!nx) break; seen.add(nx); k *= mult; cur = nx; go(cur);
      }
    };
    K.def('Nami', {
      dm: { E1: { t: 'm', b: [20, 30, 40, 50, 60], r: [[[20, 20, 20, 20, 20], 'ap']] }, Wh: { t: 't', b: [55, 80, 105, 130, 155], r: [[[40, 40, 40, 40, 40], 'ap']] } },
      Q: { shape: 'circle', r: 850, rad: 200, land: .73, fx: [{ dmg: 'Q' }, { cc: 'knockup', dur: 1.5 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return Sim.isCarry(tg) ? .05 : 0; } },
      W: { modes: {
        hit: { shape: 'target', r: 725, hit: 'sure', fx: [{ call: (g: Game, c: any, q: MatchPlayer) => ebb(g, c, q) }], dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'W', q)); } },
        heal: { shape: 'ally', r: 725, hit: 'sure', kind: 'ally', to: 'ally', self: [{ heal: 'Wh', to: 'ally' }, { call: (g: Game, c: any) => { const q = c.ally || c.a; if (q.side === c.a.side) tides(g, c.a, q); ebb(g, c, q, true); } }] },
      } },
      E: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally', use: ['buff'], v: .3,
        self: [{ call(g: Game, c: any) { const q = c.ally || c.a; K.add(g, q, 'namiE', 3, 6, c.a, { id: 'namiE' }); tides(g, c.a, q); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) {
          const near = foes.filter((q: MatchPlayer) => D(q, a) < 9); if (!near.length) return null;
          const q = us.filter((x: MatchPlayer) => !x.dead && D(x, a) < 800 / 150 + 1 && foes.some((y: MatchPlayer) => D(y, x) < x.rng + 1.5)).sort((x: MatchPlayer, y: MatchPlayer) => ((y.kind === 'adc' ? 2 : 0) + (y === a ? -1 : 0)) - ((x.kind === 'adc' ? 2 : 0) + (x === a ? -1 : 0)))[0];
          return q ? { v: .3, tg: q, to: [...q.pos], ally: [q] } : null;
        } },
      R: { shape: 'line', r: 2750, w: 500, spd: 850,
        fx: [{ dmg: 'R' }, { cc: 'knockup', dur: .5 }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -.7, 2 + 2 * Math.min(1, D(q, c.a) * 150 / 2750), c.a, { id: 'namiR' }); } }],
        after: [{ call(g: Game, c: any) { allyOf(g, c.a).filter((q) => Sim3.seg(c.a.pos, c.to, q.pos) < 2).forEach((q) => tides(g, c.a, q, 2)); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return (hits.length - 1) * .1; } },
    });

    // 노틸러스: 패시브 평타 속박(대상마다 6초) · Q 닻(끌고 다가감 · 기절) · W 보호막 + 평타 범위 피해 · E 역류(3파 · 둔화) · R 폭뢰(대상까지 길에 있는 적도 띄움)
    K.def('Nautilus', {
      dm: { Rp: { t: 'm', b: [150, 275, 400], r: [[[80, 80, 80], 'ap']] } },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const t = K.t(g);
          if (!K.mark(v, 'nautP', a)) { K.addMark(g, a, v, 'nautP', 1, 1, 6); ctx.r.p += L(a, 14, 116); K.add(g, v, 'root', 1, L(a, .75, 1.5), a, { id: 'nautP' }); }
          if (st1(a, 'nautW', t) && a.sh && a.sh.until > g.t && a.sh.v > 0) {
            foesOf(g, a).filter((q) => q === v || (D(q, v) < 1.5 && !K.untargetable(q, t))).forEach((q) => { const d = K.amt(a, 'W', q); if (!d) return; K.hurt(g, a, q, K.scale(d, .5), ctx.f, 'skill:W'); K.later(g, t + 1.25, () => { if (!q.dead && !a.dead) K.hurt(g, a, q, K.scale(d, .5), FT(g, q), 'skill:W'); }); });
          }
        },
      },
      Q: { shape: 'line', r: 1150, w: 180, spd: 2000, stop: 1,
        fx: [{ dmg: 'Q' }, { cc: 'stun', dur: 1 },
          { call(g: Game, c: any, q: MatchPlayer) { const a = c.a, mid = [(a.pos[0] + q.pos[0]) / 2, (a.pos[1] + q.pos[1]) / 2]; Sim3.moveToward(g, a, mid, Math.max(0, D(q, a) / 2 - .6)); if (!K.is(q, 'unstop', K.t(g))) Sim3.moveToward(g, q, a.pos, Math.max(0, D(q, a) - 1)); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return Sim.isCarry(tg) ? .08 : 0; } },
      W: { shape: 'self', kind: 'self', use: ['onFight'], v: .3,
        self: [{ shield: { b: [50, 60, 70, 80, 90], r: [[[8, 9, 10, 11, 12], 'hp']] }, dur: 6 }, { buff: 'nautW', v: 1, dur: 6 }, { call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] },
      E: { shape: 'self', rad: 400, hit: 'sure',
        fx: [{ dmg: 'E' }, { dmg: 'E', x: .5, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 2.5 }, { debuff: 'ms', v: (g: Game, c: any) => -RK(c.a, 'E', [.3, .35, .4, .45, .5])! * .7, dur: 1.5, id: 'nautE' }] },
      // R 폭뢰: 0.46초 시전 뒤 대상에게 쫓아가는 폭뢰 (초속 275 + 초당 466.67씩 빨라짐). 지나는 길(225)의 적은 띄움 1초 + 기절 + 피해,
      //  대상에게 닿으면 마지막 폭발(300): 대상은 더 큰 피해 + 띄움 · 기절 1/1.5/2초. 대상이 죽어도 쫓는다 · 3000 넘게 멀어지면 그 자리에서 터진다
      R: { shape: 'target', r: 825, hit: 'sure', ct: .46,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { if (D(tg, a) > 825 / 150 + 1.3) return []; return [tg, ...foes.filter((q: MatchPlayer) => q !== tg && Sim3.seg(a.pos, tg.pos, q.pos) < 1.3)]; },
        fx: [{ cc: 'knockup', dur: 1.5, call(g: Game, c: any, q: MatchPlayer) { if (q === c.tg) depthCharge(g, c.a, q, c.f); } }],   // cc 표시는 판단용 · 실제 효과는 폭뢰
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'Rp', q, 'R')) * .85; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (Sim.isCarry(tg) ? .12 : 0); } },
    });
    function depthCharge(g: Game, a: MatchPlayer, tg: MatchPlayer, f: Fight) {
      const pos = [...a.pos], done = new Set(), u = prop(g, a, 'depth', pos, 6), stun = RK(a, 'R', [1, 1.5, 2]);
      let e = 0;
      const erupt = (q: MatchPlayer, main: boolean) => {
        if (done.has(q) || q.dead) return; done.add(q);
        K.hurt(g, a, q, K.amt(a, main ? 'Rp' : 'R', q, 'R'), FT(g, q) || f, 'skill:R');
        K.add(g, q, 'knockup', 1, main ? stun : 1, a, { id: 'nautR' }); K.add(g, q, 'stun', 1, stun, a, { id: 'nautRs' });
      };
      every(g, .25, (t: number) => {
        e += .25; const st = (275 + 466.67 * (e - .125)) * .25 / K.U, dd = Sim.dist(tg.pos, pos);
        if (dd > 3000 / K.U || e > 6) { u.until = 0; foesOf(g, a).filter((q) => Sim.dist(q.pos, pos) < 300 / K.U + .4 && !K.untargetable(q, t)).forEach((q) => erupt(q, false)); return false; }
        const k = Math.min(1, st / (dd || 1)); pos[0]! += (tg.pos[0] - pos[0]!) * k; pos[1]! += (tg.pos[1] - pos[1]!) * k; u.pos = [...pos];
        if (k >= 1) {   // 닿았다: 마지막 폭발
          u.until = 0;
          if (!tg.dead && !K.untargetable(tg, t)) erupt(tg, true);
          foesOf(g, a).filter((q) => q !== tg && Sim.dist(q.pos, pos) < 300 / K.U + .4 && !K.untargetable(q, t)).forEach((q) => erupt(q, false));
          return false;
        }
        foesOf(g, a).filter((q) => q !== tg && Sim.dist(q.pos, pos) < 225 / K.U + .4 && !K.untargetable(q, t)).forEach((q) => erupt(q, false));
      }, .46);
    }

    // 니코: 패시브 변장(설계: 싸움 전에 아군 모습으로 변장해 둔다고 본다 — 선수 몫. 피해 스킬 · 이동 불가 · 맞은 뒤 2초는 못 함) · Q 꽃(챔피언 맞히면 두 번 더) · W 분신(3번째 평타 강화 · 투명 + 이속) · E 덩굴(맞히면 커져서 뒤 대상은 더 길게) · R 만개(1.25초 뒤 띄우고 착지 피해 + 기절)
    const disg = (a: MatchPlayer, t: number) => !!st1(a, 'neekoD', t);
    K.def('Neeko', {
      dm: { Q2: { t: 'm', b: [35, 60, 85, 110, 135], r: [[[25, 25, 25, 25, 25], 'ap']] } },
      P: {
        fight(g: Game, a: MatchPlayer) { const k = K.st(a), t = K.t(g); if (t >= (k.dg || 0)) K.add(g, a, 'neekoD', 1, 60, a, { id: 'neekoD' }); },
        take(g: Game, src: MatchPlayer, v: MatchPlayer) { if (src && src.side !== v.side) K.st(v).dg = K.t(g) + 2; if ((v.cc || 0) > K.t(g) || st1(v, 'root', K.t(g))) K.clear(v, (x: any) => x.id === 'neekoD'); },   // 이동 불가면 변장이 풀린다
        tick(g: Game, a: MatchPlayer) { const t = K.t(g); if ((a.cc || 0) > t || st1(a, 'root', t)) K.clear(a, (x: any) => x.id === 'neekoD'); },
        cast(g: Game, a: MatchPlayer, sk: any) { if (sk.dmg && sk.key !== 'R') K.clear(a, (x: any) => x.id === 'neekoD'); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (K.stk(a, 'w') >= 2) { K.st(a).stk.w = { n: 0 }; const d = K.amt(a, 'W', v); if (d) ctx.r.m += d.m || 0; K.add(g, a, 'ms', RK(a, 'W', [.1, .175, .25, .325, .4]), 1, a, { id: 'neekoWp' }); } else K.addStk(g, a, 'w', 1, 2, 4); },
      },
      Q: { shape: 'circle', r: 800, rad: 225,
        fx: [{ dmg: 'Q' }, { delay: .75, if: (g: Game, c: any, q: MatchPlayer) => Sim.dist(q.pos, c.to) < 225 / 150 + .8, dmg: 'Q2' }, { delay: 1.5, if: (g: Game, c: any, q: MatchPlayer) => Sim.dist(q.pos, c.to) < 225 / 150 + .8, dmg: 'Q2' }] },
      W: { shape: 'self', kind: 'self', hit: 'sure',
        self: [{ buff: 'stealth', v: 1, dur: .5 }, { buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'W', [.2, .25, .3, .35, .4]), dur: 3 }, { summon: { name: 'decoy', dur: 3, follow: 0, run: 2.6 } },
          { call(g: Game, c: any) { const a = c.a, u = K.st(a).units.filter((x: any) => x.name === 'decoy').slice(-1)[0]; if (!u) return;   // 분신은 적 쪽으로 달려간다 (낮은 체력이면 도망 반대쪽)
            const q = (c.foes || []).filter((x: MatchPlayer) => !x.dead).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0]; if (!q) return; const s = a.hp < .35 ? -1 : 1, dx = (q.pos[0] - a.pos[0]) * s, dy = (q.pos[1] - a.pos[1]) * s, L = DMath.hypot(dx, dy) || 1; u.dir = [dx / L, dy / L]; } }],
        //  싸움 시작에 분신으로 속이고 들어간다 (솔랭: 경기당 W가 Q보다 많다) · 몰리면 도망
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const th = foes.filter((q: MatchPlayer) => D(q, a) < q.rng + 2).length; if (th && (a.hp < .35 || (a.hp < .6 && th >= 2))) return { v: .3, tg: a, to: [...a.pos] }; return foes.some((q: MatchPlayer) => D(q, a) < 7) && a.hp > .5 ? { v: .12, tg: a, to: [...a.pos] } : null; } },
      E: { shape: 'line', r: 1000, w: 140, spd: 1300,
        fx: [{ dmg: 'E' }, { cc: 'root', dur: 1, durF: (g: Game, c: any, q: MatchPlayer) => (first(c) === q ? RK(c.a, 'E', [.7, .9, 1.1, 1.3, 1.5]) : RK(c.a, 'E', [1.8, 2.1, 2.4, 2.7, 3])) }] },
      // R: 1.25초 기 모은 뒤 600 안을 띄운다 (그때 범위 밖이면 안 맞음). 엔진 한계: 변장 중이 아니면 표시된 범위를 보고 걸어 나가는 반응은 엔진 움직임에 없어 확률(70%만 남음)로
      R: { shape: 'self', rad: 600, hit: 'sure', ct: 1.5,
        self: [{ call(g: Game, c: any) { K.st(c.a).rDisg = disg(c.a, K.t(g)); K.later(g, K.t(g) + .5, () => K.clear(c.a, (x: any) => x.id === 'neekoD')); } }],
        fx: [{ delay: 1.25, cc: 'knockup', dur: .6, call(g: Game, c: any, q: MatchPlayer) {   // cc 표시는 판단용 · 실제 효과는 call
          if (c.a.dead || D(q, c.a) > 600 / 150 + .8 || !(K.st(c.a).rDisg || (q.cc || 0) > K.t(g) || g.r() < .7)) return;
          K.add(g, q, 'knockup', 1, .6, c.a);
          K.later(g, K.t(g) + .5, () => { if (q.dead || c.a.dead) return; K.hurt(g, c.a, q, K.amt(c.a, 'R', q), FT(g, q), 'skill:R'); K.add(g, q, 'stun', 1, .75, c.a); });
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * (disg(a, K.t(g)) ? 1 : .75); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return (hits.length - 1) * .12 + (disg(a, K.t(g)) ? .1 : 0); } },
    });

    // 닐라: 패시브 아군이 준 회복 · 보호막 50% 증가 + 근처(1500) 다른 아군이 아군에게 받은 회복 · 보호막을 같이 받는다(Sim3 heal · shield 훅) · Q 패시브 방관 · 흡혈(치명타 확률 비례) · Q 채찍(치명타 확률만큼 강함 → 평타 범위 4초) · W 회피(평타 무효) · E 돌진 2충전 · R 회전 끌어당김 + 회복
    let nilShare = 0;
    K.def('Nilah', {
      dm: { Q: { t: 'p', b: [5, 10, 15, 20, 25], r: [[[90, 95, 100, 105, 110], 'ad']] }, Rb: { t: 'p', b: [125, 225, 325], r: [[[100, 100, 100], 'bad']] } },
      P: {
        fight(g: Game, a: MatchPlayer) { K.add(g, a, 'armPen', .33 * Math.min(1, CStats.now(a).crit || 0), 60, a, { id: 'nilQp' }); },
        healed(g: Game, a: MatchPlayer, ctx: any) { if (ctx.src && ctx.src !== a && ctx.src.side === a.side && !nilShare) ctx.amt *= 1.5; },
        shielded(g: Game, a: MatchPlayer, ctx: any) { if (ctx.src && ctx.src !== a && ctx.src.side === a.side && !nilShare) ctx.v *= 1.5; },
        allyHealed(g: Game, a: MatchPlayer, o: MatchPlayer, ctx: any) { if (nilShare || !ctx.src || ctx.src === a || ctx.src.side !== a.side || D(o, a) > 1500 / 150) return; nilShare = 1; try { Sim3.heal(g, a, ctx.amt * 1.5, a); } finally { nilShare = 0; } },
        allyShielded(g: Game, a: MatchPlayer, o: MatchPlayer, ctx: any) { if (nilShare || !ctx.src || ctx.src === a || ctx.src.side !== a.side || D(o, a) > 1500 / 150) return; nilShare = 1; try { Sim3.addShield(g, a, ctx.v * 1.5 * HP(o) / HP(a), ctx.dur || 2.5); } finally { nilShare = 0; } },
        deal(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const c = Math.min(1, CStats.now(a).crit || 0), tag = ctx.tag || '';
          let h = 0; if (tag === 'auto' || tag === 'skill:Q') h = .2 * c; else if (tag === 'skill:R') h = .2 + .3 * c;
          if (!h || !(ctx.fr > 0)) return;
          const amt = ctx.fr * HP(v) * h;
          (tag === 'skill:R' ? allyOf(g, a).filter((q) => D(q, a) < 450 / 150 + .8) : [a]).forEach((q: MatchPlayer) => { const over = Math.max(0, amt - (1 - q.hp) * HP(q)); Sim3.heal(g, q, amt); if (over > 0) Sim3.addShield(g, q, over / HP(q), 6); });
        },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const t = K.t(g); if (!st1(a, 'nilQ', t)) return;
          foesOf(g, a).filter((q) => q !== v && D(q, v) < 1.2 && !K.untargetable(q, t)).forEach((q) => K.hurt(g, a, q, { p: ctx.A.ad }, ctx.f, 'auto', { auto: true }));
        },
      },
      Q: { shape: 'line', r: 600, w: 150, hit: 'sure',
        fx: [{ dmg: 'Q', xf: (g: Game, c: any) => 1 + Math.min(1, CStats.now(c.a).crit || 0) }],
        after: [{ if: (g: Game, c: any) => c.hits.length > 0, buff: 'nilQ', v: 1, dur: 4 }, { if: (g: Game, c: any) => c.hits.length > 0, buff: 'as', v: (g: Game, c: any) => L(c.a, .1, .6), dur: 4, id: 'nilQas' }] },
      W: { shape: 'self', kind: 'self', hit: 'sure',
        self: [{ buff: 'nilW', v: 1, dur: 2.25, id: 'nilW' }, { buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'W', [.15, .175, .2, .225, .25]), dur: 2.25 },
          { call(g: Game, c: any) { const t = K.t(g); c.a._mixOn = t + 2.25; allyOf(g, c.a).filter((q) => q !== c.a && D(q, c.a) < 2 && t >= (q._nilW6 || 0)).forEach((q) => { K.add(g, q, 'nilW', 1, 1.5, c.a, { id: 'nilW' }); q._mixOn = t + 1.5; q._nilW6 = t + 6; }); } }],   // 아군은 6초에 한 번
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const atk = foes.filter((q: MatchPlayer) => D(q, a) < q.rng + 1.2 && (q.kind === 'adc' || q.kind === 'bruiser' || q.kind === 'dive')).length; return atk && (Sim3.incoming(g, a, foes) > .06 || a.hp < .5) ? { v: .25 + atk * .08, tg: a, to: [...a.pos] } : null; } },
      E: { shape: 'target', r: 550, hit: 'sure', kind: 'dash', ammo: { n: 2, re: [26, 22.5, 19, 15.5, 12] }, gapA: .5, use: ['escape', 'always'],
        self: [{ dash: 'behind' }, { call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }], fx: [{ dmg: 'E' }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return D(tg, a) > a.rng ? .08 : -.05; } },
      // R: 1초 동안 0.25초마다 (데이터 합계 / 4) · 끝에 폭발 + 250 끌어당김
      R: { shape: 'self', rad: 450, hit: 'sure', chan: 1, every: .25,
        fx: [], tick: [{ dmg: 'R', x: .25 }, { slow: .1, dur: 3, id: 'nilR' }],
        end: [{ call(g: Game, c: any) { const a = c.a; if (a.dead) return; foesOf(g, a).filter((q) => D(q, a) < 450 / 150 + .8 && !K.untargetable(q, K.t(g))).forEach((q) => { K.hurt(g, a, q, K.amt(a, 'Rb', q, 'R'), FT(g, q), 'skill:R'); K.push(g, a, q, { dir: 'toward', d: 250 / 150 }, c); }); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'Rb', q, 'R')); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return (hits.length - 1) * .1; } },
    });

    // 녹턴: 패시브 칼날(주기 평타 범위 + 회복) · Q 황혼의 길(길 위 공격력 · 이속) · W 주문 보호막(막으면 공속 2배) · E 공포(2초 버티면) · R 피해망상(전장 합류 — 운영 엔진이 쓴다)
    K.def('Nocturne', {
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), t = K.t(g);
          if (t >= (k.ub || 0)) {
            k.ub = t + 13; ctx.r.p += ctx.A.ad * .2 * (ctx.crit ? 1 + ctx.A.critX : 1);
            const o = foesOf(g, a).filter((q) => q !== v && D(q, v) < 1.6 && !K.untargetable(q, t));
            o.forEach((q) => K.hurt(g, a, q, { p: ctx.A.ad * 1.2 }, ctx.f, 'auto', { auto: true }));
            Sim3.heal(g, a, (L(a, 13, 30) + .3 * ctx.A.ap) * (1 + o.length));
          } else k.ub = (k.ub || 0) - 3;
        },
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), t = K.t(g), b = RK(a, 'W', [.3, .35, .4, .45, .5]);
          K.add(g, a, 'as', b, 1.5, a, { id: 'nocWp' });
          if (k.wAt && t < k.wAt + 1.6 && !st1(a, 'nocW', t)) { K.add(g, a, 'as', b, 5, a, { id: 'nocW2' }); k.wAt = 0; }   // 주문 보호막이 막았다
          if (k.wAt && t >= k.wAt + 1.6) k.wAt = 0;
        },
      },
      Q: { shape: 'line', r: 1125, w: 120, spd: 1600,
        fx: [{ dmg: 'Q' }],
        after: [{ if: (g: Game, c: any) => c.hits.length > 0, buff: 'adF', v: (g: Game, c: any) => RK(c.a, 'Q', [20, 30, 40, 50, 60]), dur: 5, id: 'nocQ' }, { if: (g: Game, c: any) => c.hits.length > 0, buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'Q', [.15, .2, .25, .3, .35]), dur: 5, id: 'nocQm' }] },
      W: { shape: 'self', kind: 'self', hit: 'sure',
        self: [{ buff: 'sshield', v: 1, dur: 1.5, id: 'nocW' }, { call(g: Game, c: any) { K.st(c.a).wAt = K.t(g); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < 5).length; return n && (g.t - (f.t0 || g.t) < 1.5 || a.hp < .5) ? { v: .2 + n * .04, tg: a, to: [...a.pos] } : null; } },
      E: { shape: 'target', r: 425, hit: 'sure',
        fx: [{ dot: 'E', dur: 2, id: 'nocE' }, { delay: 2, if: (g: Game, c: any, q: MatchPlayer) => !c.a.dead && D(q, c.a) < 465 / 150 + 1.5, cc: 'fear', dur: 1, durF: byR([1.25, 1.5, 1.75, 2, 2.25], 'E') },
          { delay: 2, if: (g: Game, c: any, q: MatchPlayer) => !c.a.dead && D(q, c.a) < 465 / 150 + 1.5, slow: .9, dur: 1.5, id: 'nocEs' }] },
      // R: 전장 합류 궁 (Sim.ULT_JOIN — 싸움 밖에서도 쓴다). 싸움 안에서는 멀리 있는 대상(후방 딜러)에게 돌진 + 물리 피해 (6초 시야 좁히기는 시야 체계 몫)
      R: { shape: 'target', r: 2500, hit: 'sure', kind: 'init', bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (Sim.isCarry(tg) ? .12 : 0) + (Sim.dist(a.pos, tg.pos) > 4 ? .08 : 0); },
        self: [{ buff: 'unstop', v: 1, dur: .5 }, { dash: 'target', d: 2500 / 150, gap: .6 }], fx: [{ dmg: 'R' }] },
    });

    // 누누와 윌럼프: 패시브 프렐요드의 부름(공속 · 이속 나눔) · Q 잡아먹기(회복) · W 눈덩이(굴려서 띄움) · E 눈덩이 세례(3번, 3초 뒤 속박) · R 절대 영도(3초 채널 보호막 → 폭발)
    const nuBoom = (g: Game, a: any, frac: any) => {
      if (a.dead || !(frac > 0)) return;
      const t = K.t(g);
      foesOf(g, a).filter((q) => D(q, a) < 650 / 150 + .8 && !K.untargetable(q, t)).forEach((q) => { K.hurt(g, a, q, K.scale(K.amt(a, 'R', q), frac), FT(g, q), 'skill:R'); K.add(g, q, 'ms', -.5, 3 * frac, a, { id: 'nuR' }); });
    };
    K.def('Nunu', {
      dm: { Er: { t: 'm', b: [20, 30, 40, 50, 60], r: [[[80, 80, 80, 80, 80], 'ap']] },
        Wmin: { t: 'm', b: [36, 45, 54, 63, 72], r: [[[30, 30, 30, 30, 30], 'ap']] }, Wmax: { t: 'm', b: [180, 225, 270, 315, 360], r: [[[150, 150, 150, 150, 150], 'ap']] } },
      P: {
        deal(g: Game, a: any, v: any) {
          const k = K.st(a), t = K.t(g); if (t < (k.cf || 0)) return; k.cf = t + 1;
          const al = allyOf(g, a).filter((q) => q !== a && D(q, a) < 700 / 150).sort((x, y) => (CStats.now(y).as || 0) - (CStats.now(x).as || 0))[0];
          [a, al].filter(Boolean).forEach((q: any) => { K.add(g, q, 'as', .2, 4, a, { id: 'nuP' }); K.add(g, q, 'ms', .1, 4, a, { id: 'nuPm' }); });
        },
        hit(g: Game, a: any, v: any, ctx: any) { if (st1(a, 'nuP', K.t(g))) foesOf(g, a).filter((q) => q !== v && D(q, v) < 1.5).forEach((q) => K.hurt(g, a, q, { p: ctx.A.ad * .3 }, ctx.f, 'auto', { auto: true })); },
        tick(g: Game, a: any) { const k = K.st(a), t = K.t(g); if (k.nuR && !(a.k3.chan && a.k3.chan.key === 'R')) { const e = Math.max(0, (k.nuL || k.nuR) - k.nuR); k.nuR = 0; if (e < 2.9) nuBoom(g, a, Math.min(1, e / 3)); } },   // 채널이 끊기면 그만큼만 폭발
      },
      Q: { shape: 'target', r: 200, hit: 'sure',
        fx: [{ dmg: 'Q' }],
        after: [{ if: (g: Game, c: any) => c.hits.length > 0, call(g: Game, c: any) { Sim3.heal(g, c.a, K.healAmt(c.a, { b: [39, 57, 75, 93, 111], r: [[[54, 54, 54, 54, 54], 'ap'], [[6, 6, 6, 6, 6], 'bhp']] }, c.a, 'Q') * (c.a.hp < .5 ? 1.5 : 1)); } }] },
      // W 눈덩이: 굴리며 대상에게 다가간다 (처음 1초 이속 50% · 이속/100초 뒤부터 0.25초마다 +14, 최대 +85). 5초 동안 커진다 (피해 최소 → 최대, 띄움 0.5~0.75초 · 뒤이어 기절 0~0.5초)
      //  챔피언에 부딪히면 터진다 (둘레 250) · 끊기거나 10초가 되면 앞으로 던진다 (750~1750 안의 적). 데이터 W는 중간값이라 최소 · 최대 표를 따로
      W: { shape: 'line', r: 1200, w: 180, hit: 'sure', rad: 250, use: ['engage', 'always'],
        self: [{ call(g: Game, c: any) { unslow(g, c.a); } }],
        fx: [{ cc: 'knockup', dur: .65, call(g: Game, c: any, q: any) { if (q === c.tg) snowball(g, c.a, q, c.f); } }],   // cc 표시는 판단용 · 실제 효과는 눈덩이
        dmgEst(g: Game, a: any, q: any) { const c = Math.min(1, rollT(a, D(q, a)) / 5); return Sim3.frac(a, q, K.amt(a, 'Wmin', q, 'W')) * (1 - c) + Sim3.frac(a, q, K.amt(a, 'Wmax', q, 'W')) * c; } },
      E: { win: 3, gap: .5, cdFirst: 0, stages: [
        { shape: 'line', r: 700, w: 250, spd: 2000, fx: [{ dmg: 'E' }, { slow: .3, dur: 1, id: 'nuE' }, { mark: 'snow', n: 1, max: 1, dur: 4 }],
          after: [{ delay: 3, always: 1, call(g: Game, c: any) { const a = c.a; if (a.dead) return; foesOf(g, a).filter((q) => K.mark(q, 'snow', a) && D(q, a) < 3.5).forEach((q) => { K.takeMark(q, 'snow', a); K.hurt(g, a, q, K.amt(a, 'Er', q, 'E'), FT(g, q), 'skill:E'); K.add(g, q, 'root', 1, L(a, .5, 1.5), a); }); } }] },
        { shape: 'line', r: 700, w: 250, spd: 2000, free: 1, fx: [{ dmg: 'E' }, { mark: 'snow', n: 1, max: 1, dur: 4 }] },
        { shape: 'line', r: 700, w: 250, spd: 2000, free: 1, fx: [{ dmg: 'E' }, { mark: 'snow', n: 1, max: 1, dur: 4 }] },
      ] },
      R: { shape: 'self', rad: 650, hit: 'sure', chan: 3, every: .25,
        self: [{ shield: { b: [65, 75, 85], r: [[[150, 150, 150], 'ap'], [[30, 40, 50], 'bhp']] }, dur: 3.5 }, { call(g: Game, c: any) { K.st(c.a).nuR = K.t(g); K.st(c.a).nuL = K.t(g); } }],
        fx: [], tick: [{ call(g: Game, c: any, q: any) { const k = K.st(c.a); k.nuL = K.t(g); const e = K.t(g) - (k.nuR || K.t(g)); K.add(g, q, 'ms', -Math.min(.95, .3 + e * .22), .5, c.a, { id: 'nuR' }); } }],
        end: [{ call(g: Game, c: any) { K.st(c.a).nuR = 0; nuBoom(g, c.a, 1); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .75; },
        when(g: Game, f: any, a: any, foes: any) {
          const t = K.t(g), n = foes.filter((q: any) => D(q, a) < 650 / 150 + .3), held = n.filter((q: any) => (q.cc || 0) > t + 1 || K.live(q, t).some((x: any) => x.type === 'ms' && x.v <= -.5));
          if (!n.length || (n.length < 2 && !held.length)) return null;
          return part({ v: .25 + n.length * .1 + held.length * .1, tg: n[0], to: [...a.pos], hits: n });
        } },
    });

    // 누누 W: 굴리는 속도 (유닛/초, 굴린 지 e초) · 거리 d(맵)까지 걸리는 시간
    const rollV = (a: any, e: any) => { const ms = (CStats.now(a) || {}).ms || 345, dl = Math.max(1, ms / 100); return e <= 1 ? ms * .5 : e < dl ? ms : Math.min(ms + 85, ms + 14 * (Math.floor((e - dl) / .25) + 1)); };
    const rollT = (a: any, d: any) => { let e = 0, s = 0; while (s < d - 1 && e < 10) { e += .25; s += rollV(a, e - .125) * .25 / K.U; } return e; };
    function snowball(g: Game, a: any, tg: any, f: any) {
      let e = 0;
      const boom = (at: any, t: any) => {
        const c = Math.min(1, e / 5), ku = .5 + .25 * c;
        foesOf(g, a).filter((q) => Sim.dist(q.pos, at) < 250 / K.U + .6 && !K.untargetable(q, t)).forEach((q) => {
          K.hurt(g, a, q, K.scale(K.amt(a, 'Wmin', q, 'W'), 1 - c), FT(g, q) || f, 'skill:W'); K.hurt(g, a, q, K.scale(K.amt(a, 'Wmax', q, 'W'), c), FT(g, q) || f, 'skill:W');
          K.add(g, q, 'knockup', 1, ku, a, { id: 'nuW' }); if (c > .01) K.add(g, q, 'stun', 1, ku + .5 * c, a, { id: 'nuWs' });
        });
        a.castUntil = Math.min(a.castUntil || 0, t); return false;
      };
      every(g, .25, (t: any) => {
        if (a.dead) return false;
        e += .25;
        if ((a.cc || 0) > t || e >= 10) {   // 끊김 · 채널 끝: 앞으로 던진다
          const R = (750 + 1000 * Math.min(1, e / 5)) / K.U, q = foesOf(g, a).filter((x) => D(x, a) < R && !K.untargetable(x, t) && Rift.los(a.pos, x.pos)).sort((x, y) => Sim.dist(x.pos, tg.pos) - Sim.dist(y.pos, tg.pos))[0];
          if (q) return boom(q.pos, t);
          a.castUntil = Math.min(a.castUntil || 0, t); return false;
        }
        if (tg.dead || K.untargetable(tg, t)) { tg = foesOf(g, a).filter((x) => D(x, a) < 6 && !K.untargetable(x, t)).sort((x, y) => D(x, a) - D(y, a))[0]; if (!tg) { a.castUntil = Math.min(a.castUntil || 0, t); return false; } }
        unslow(g, a);
        Sim3.moveToward(g, a, tg.pos, Math.min(rollV(a, e - .125) * .25 / K.U, D(tg, a) - .6));
        a.castUntil = t + .3; a.hold = { to: [...a.pos], until: Math.ceil(t) + 1 };
        const hq = foesOf(g, a).filter((x) => D(x, a) < 1 + .4 * Math.min(1, e / 5) && !K.untargetable(x, t)).sort((x, y) => D(x, a) - D(y, a))[0];
        if (hq) return boom(hq.pos, t);
      }, 0);
    }

    // 올라프: 패시브 잃은 체력 비례 공속 · 흡혈 · Q 도끼(방깎 · 떨어진 도끼를 주우면 쿨 감소) · W 공속 + 보호막 · E 고정 피해(평타마다 쿨 1초) · R 라그나로크(정화 · 면역 · 공격력, 평타로 연장)
    K.def('Olaf', {
      P: {
        as(a: MatchPlayer, A: any, v: number) { const m = Math.min(1, (1 - a.hp) / .7), b = CStats.of(a.c); return Math.min(2.5, v + ((b && (b.asR || b.as)) || .65) * L(a, .5, 1) * m); },   // 기본 공속에 더하는 추가 공속
        deal(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (ctx.tag === 'auto' && ctx.fr > 0) Sim3.heal(g, a, ctx.fr * HP(v) * L(a, .08, .25) * Math.min(1, (1 - a.hp) / .7)); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer) { const t = K.t(g); a.cd2.E = Math.max(t, (a.cd2.E || 0) - 1); const r = st1(a, 'olafR', t); if (r) K.live(a, t).filter((x: any) => x.id === 'olafR' || x.id === 'olafRad').forEach((x: any) => { x.until = Math.max(x.until, t + 2.5); }); },
        tick(g: Game, a: MatchPlayer) { const b = RK(a, 'R', [10, 15, 20]); if (a.lvl >= 6) { K.add(g, a, 'armF', b, 1.5, a, { id: 'olafRp' }); K.add(g, a, 'mrF', b, 1.5, a, { id: 'olafRm' }); } },
      },
      // Q 역류: 도끼가 지점(최소 425 · 최대 사거리가 아니면 50 더)에 떨어져 Q 재사용 대기 동안 남는다. 둔화 1.5~2.5초(간 거리 비례)
      //  올라프가 도끼 자리(반경 약 150)를 지나면 줍는다 → 남은 재사용 대기가 2.5초 - 떨어진 뒤 지난 시간 (0까지)
      Q: { shape: 'line', r: 1000, w: 180, spd: 1600, ct: .25,
        fx: [{ dmg: 'Q' }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -RK(c.a, 'Q', [.25, .3, .35, .4, .45])!, 1.5 + Math.min(1, D(q, c.a) * K.U / 1000), c.a, { id: 'olafQ' }); } }, { debuff: 'arm', v: -.2, dur: 4, id: 'olafQa' }],
        after: [{ call(g: Game, c: any) {
          const a = c.a, d0 = Sim.dist(a.pos, c.to), dir = unit([c.to[0] - a.pos[0], c.to[1] - a.pos[1]]), d = Math.min(1000, Math.max(425, d0 * K.U + (d0 * K.U < 950 ? 50 : 0))) / K.U;
          const at = Sim.clampP([a.pos[0] + dir[0]! * d, a.pos[1] + dir[1]! * d]), land = K.t(g) + d * K.U / 1600, life = Math.max(1, (a.cd2.Q || 0) - land);
          const u = prop(g, a, 'axe', at, land - K.t(g) + life);
          every(g, .25, (t: number) => {
            if (a.dead || u.until <= t) return false;
            if (t < land - 1e-6) return;
            if (Sim.dist(a.pos, at) < 1) { u.until = 0; a.cd2.Q = Math.min(a.cd2.Q || 0, t + Math.max(0, 2.5 - (t - land))); return false; }
          }, Math.max(.25, land - K.t(g)));
        } }] },
      W: { shape: 'self', kind: 'self', use: ['onFight'], v: .3,
        self: [{ buff: 'as', v: (g: Game, c: any) => RK(c.a, 'W', [.4, .5, .6, .7, .8]), dur: 5 }, { shield: { b: [10, 40, 70, 100, 130], r: [[[17.5, 17.5, 17.5, 17.5, 17.5], 'tmiss']] }, dur: 2.5 }, { call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } }] },
      E: { shape: 'target', r: 325, hit: 'sure',
        fx: [{ dmg: 'E' }, { always: 1, call(g: Game, c: any, q: MatchPlayer) { const t = K.t(g); if (q.dead) { const s = Sim3.costOf(c.a, 'E'); if (s) Sim3.heal(g, c.a, s.v); } const r = st1(c.a, 'olafR', t); if (r) K.live(c.a, t).filter((x: any) => x.id === 'olafR' || x.id === 'olafRad').forEach((x: any) => { x.until = Math.max(x.until, t + 2.5); }); } }] },
      R: { shape: 'self', kind: 'self', hit: 'sure',
        self: [{ call: (g: Game, c: any) => cleanse(g, c.a, true) }, { buff: 'unstop', v: 1, dur: 3, id: 'olafR' }, { buff: 'adF', v: (g: Game, c: any) => RK(c.a, 'R', [10, 20, 30])! + .25 * CStats.now(c.a).ad, dur: 3, id: 'olafRad' }, { buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'R', [.2, .45, .7]), dur: 1 }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < 4).length; return n ? { v: .45 + n * .05, tg: a, to: [...a.pos] } : null; } },
    });

    // 오리아나: 공(위치 · 붙은 아군) · 패시브 평타 마법 피해(같은 대상 중첩) · Q 공 보내기 · W 불협화음(둔화 · 가속) · E 보호(아군에 붙여 보호막 · 방어) · R 충격파(공 둘레 끌어당겨 기절)
    const ball = (a: MatchPlayer, t?: any) => { const k = K.st(a); const b = k.ball || (k.ball = { on: a, pos: [...a.pos] }); if (b.on && (b.on.dead || b.on.recall)) b.on = a; if (!b.on && Sim.dist(b.pos, a.pos) > 1290 / 150) b.on = a; return b.on ? b.on.pos : b.pos; };
    const nearBall = (a: MatchPlayer, foes: MatchPlayer[], r: number) => { const p = ball(a); return foes.filter((q: MatchPlayer) => Sim.dist(q.pos, p) < r / 150 + .8); };
    K.def('Orianna', {
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).ball = { on: a, pos: [...a.pos] }; },
        fight(g: Game, a: MatchPlayer) { const k = K.st(a); if (!k.ball || (k.ball.on == null && Sim.dist(k.ball.pos, a.pos) > 6)) k.ball = { on: a, pos: [...a.pos] }; },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(a); if (k.ow !== v) { k.ow = v; k.st2 = 0; } const b = L(a, 10, 50) + .15 * ctx.A.ap; ctx.r.m += b * (1 + .2 * (k.st2 || 0)); k.st2 = Math.min(2, (k.st2 || 0) + 1); },
        tick(g: Game, a: MatchPlayer) { const b = K.st(a).ball; if (b && b.on && !b.on.dead) { const v = RK(a, 'E', [6, 12, 18, 24, 30]); K.add(g, b.on, 'armF', v, 1.5, a, { id: 'oriE' }); K.add(g, b.on, 'mrF', v, 1.5, a, { id: 'oriEm' }); } },
      },
      Q: { shape: 'circle', r: 825, rad: 175, spd: 1400,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { if (D(tg, a) > 825 / 150 + 1.3) return []; const p = ball(a); return foes.filter((q: MatchPlayer) => Sim.dist(q.pos, to) < 175 / 150 + .8 || Sim3.seg(p, to, q.pos) < .9).sort((x: MatchPlayer, y: MatchPlayer) => (x === tg ? -1 : y === tg ? 1 : 0)); },
        fx: [{ dmg: 'Q', first: .7 }],
        after: [{ call(g: Game, c: any) { K.st(c.a).ball = { on: null, pos: [...c.to] }; } }] },
      W: { shape: 'circle', r: 1300, rad: 225, hit: 'sure',
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const p = ball(a); return Sim.dist(tg.pos, p) < 225 / 150 + .8 ? nearBall(a, foes, 225) : []; },
        fx: [{ dmg: 'W' }, { debuff: 'ms', v: (g: Game, c: any) => -RK(c.a, 'W', [.2, .25, .3, .35, .4])!, dur: 2, id: 'oriW' }],
        after: [{ call(g: Game, c: any) { const p = ball(c.a); allyOf(g, c.a).filter((q) => Sim.dist(q.pos, p) < 2.3).forEach((q) => K.add(g, q, 'ms', RK(c.a, 'W', [.2, .25, .3, .35, .4]), 2, c.a, { id: 'oriWa' })); } }] },
      // E: 공을 아군(또는 자신)에게 — 지나는 길의 적 피해 · 보호막. R 준비됐으면 적 사이로 들어가는 아군을 고른다
      E: { shape: 'ally', r: 1120, hit: 'sure', kind: 'ally', to: 'ally',
        self: [{ shield: { b: [55, 90, 125, 160, 195], r: [[[45, 45, 45, 45, 45], 'ap']] }, dur: 2.5, to: 'ally' },
          { call(g: Game, c: any) { const a = c.a, al = c.ally || a, p = ball(a), t = K.t(g); foesOf(g, a).filter((q) => Sim3.seg(p, al.pos, q.pos) < 1 && !K.untargetable(q, t)).forEach((q) => K.hurt(g, a, q, K.amt(a, 'E', q), c.f, 'skill:E')); K.st(a).ball = { on: al, pos: [...al.pos] }; } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) {
          const R = Sim3.kit(a).find((s: any) => s.key === 'R'), rUp = R && K.ready(g, a, R), cur = ball(a);
          let best = null;
          for (const q of us.filter((x: MatchPlayer) => !x.dead && D(x, a) < 1120 / 150 + 1)) {
            const n = foes.filter((x: MatchPlayer) => D(x, q) < 415 / 150 + .5).length, here = foes.filter((x: MatchPlayer) => Sim.dist(x.pos, cur) < 415 / 150 + .5).length;
            let v = 0;
            if (rUp && n >= 2 && n > here) v = .35 + n * .1;
            const inc = Sim3.incoming(g, q, foes); if (inc > .04 && q.hp < .6) v = Math.max(v, .2 + (Sim.isCarry(q) ? .1 : 0));
            if (v && (!best || v > best.v)) best = { v, tg: q, to: [...q.pos], ally: [q] };
          }
          return best;
        } },
      R: { shape: 'circle', r: 1300, rad: 415, hit: 'sure', ct: .5,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const p = ball(a); return Sim.dist(tg.pos, p) < 415 / 150 + .8 ? nearBall(a, foes, 415) : []; },
        fx: [{ dmg: 'R' }, { cc: 'stun', dur: .75 },
          { call(g: Game, c: any, q: MatchPlayer) { const p = ball(c.a), dd = Sim.dist(q.pos, p); if (dd < .3 || K.is(q, 'unstop', K.t(g))) return; Sim3.moveToward(g, q, p, Math.min(325 / 150, dd - .2)); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return hits.length >= 2 ? .15 * (hits.length - 1) : (K.estDmg(g, a, Sim3.kit(a).find((s: any) => s.key === 'R'), tg) >= tg.hp ? 0 : -.25); } },
    });

    // 오른: 패시브 취약(오른 · 아군의 이동 불가 효과가 터뜨려 최대 체력 피해 + 상태이상 30% 연장, 0.25초마다 확인) · 아이템 강화(설계: 걸작 아이템은 운영 엔진의 아이템 몫 — 여기서는 오른 자신의 추가 체력 · 방어 · 마저 10% + 강화마다 4%만) · Q 균열 + 기둥(벽) · W 풀무질(최대 체력 비례 · 취약) · E 돌진(벽 · 기둥에 박으면 띄움) · R 대장장이 신의 부름(정령 두 번)
    const held = (q: MatchPlayer, t: number) => (q.cc || 0) > t || !!st1(q, 'root', t);   // 이동 불가 (하드 상태이상 · 속박)
    // 취약 3초: 걸린 동안 0.25초마다 이동 불가인지 보고 터뜨린다 (오른 · 아군 누구의 상태이상이든)
    const brittle = (g: Game, o: MatchPlayer, q: MatchPlayer) => { K.add(g, q, 'brittle', 1, 3, o, { id: 'brittle' }); every(g, .25, (t: number) => { if (q.dead || !q.k3 || !K.live(q, t).some((x: any) => x.type === 'brittle')) return false; if (held(q, t)) { popBrittle(g, o, q); return false; } }); };
    const popBrittle = (g: Game, o: MatchPlayer, q: MatchPlayer) => {
      const t = K.t(g), b = q.k3 && K.live(q, t).find((x: any) => x.type === 'brittle' && x.src && x.src.side !== q.side); if (!b) return;
      K.clear(q, (x: any) => x === b); const src = b.src;
      K.hurt(g, src, q, { m: L(src, .1, .18) * HP(q) }, FT(g, q), 'skill:P');
      if ((q.cc || 0) > t) { const add = ((q.cc || 0) - t) * .3; q.cc += add; }
      K.live(q, t).filter((x: any) => K.CCT[x.type] && (K.CCT[x.type].hard || x.type === 'root')).forEach((x: any) => { x.until += (x.until - t) * .3; });
    };
    const ornnPath = (g: Game, a: MatchPlayer, to: Pt, d: number) => {   // 목표 쪽으로 d(맵 단위)까지, 벽 · 기둥에 막히면 멈춘다
      const dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, ux = dx / Lh, uy = dy / Lh;
      let s = 0; for (; s < d; s += .25) { if (K.blocked(g, [a.pos[0] + ux * (s + .25), a.pos[1] + uy * (s + .25)])) return { end: [a.pos[0] + ux * s, a.pos[1] + uy * s], wall: true }; }
      return { end: [a.pos[0] + ux * d, a.pos[1] + uy * d], wall: false };
    };
    K.def('Ornn', {
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const t = K.t(g); if (v.k3 && K.live(v, t).some((x: any) => x.type === 'brittle')) K.push(g, a, v, { dir: 'away', d: .8 }, { foes: [] }); },
        // 아이템 강화: 추가 체력 · 방어 · 마저(아이템 몫) 10% 더, 13레벨부터 걸작 강화(자기 1 + 아군 레벨마다, 최대 5)마다 4%씩 더
        tick(g: Game, a: MatchPlayer) {
          const X = a.k3x || {}, A = CStats.now(a), b = CStats.of(a.c), G = CStats.grow(a.lvl), k = .1 + .04 * (a.lvl >= 13 ? Math.min(5, a.lvl - 12) : 0);
          K.setX(g, a, 'hp', k * Math.max(0, A.maxHP - (X.hp || 0) - (b.hp + b.hpL * G))); K.setX(g, a, 'arm', k * Math.max(0, A.arm - (X.arm || 0) - (b.arm + b.armL * G))); K.setX(g, a, 'mr', k * Math.max(0, A.mr - (X.mr || 0) - (b.mr + b.mrL * G)));
        },
      },
      // Q: 첫 챔피언 200 뒤에서 멈추고 1.125초 뒤 기둥(4초 동안 벽)
      Q: { shape: 'line', r: 750, w: 130, spd: 1800,
        fx: [{ dmg: 'Q' }, { slow: .4, dur: 2, id: 'ornnQ' }],
        after: [{ call(g: Game, c: any) {
          const a = c.a, h = c.hits.slice().sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0], dx = c.to[0] - a.pos[0], dy = c.to[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1;
          const at = h ? [h.pos[0] + dx / Lh * 1.33, h.pos[1] + dy / Lh * 1.33] : [a.pos[0] + dx / Lh * 5, a.pos[1] + dy / Lh * 5];
          K.later(g, K.t(g) + 1.125, () => { (g.k3w ||= []).push({ at, from: [...a.pos], len: 1.2, until: K.t(g) + 4, side: a.side, ornn: 1 }); });
        } }] },
      W: { shape: 'cone', r: 500, ang: 60, hit: 'sure', ct: .75,
        self: [{ buff: 'unstop', v: 1, dur: .75 }],
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { const d = K.amt(c.a, 'W', q), mn = RK(c.a, 'W', [80, 130, 180, 230, 280]); K.hurt(g, c.a, q, (d && d.m > mn!) ? d : { m: mn }, c.f, 'skill:W'); } }, { call: (g: Game, c: any, q: MatchPlayer) => brittle(g, c.a, q) }],
        after: [{ dash: 'target', d: 1.5, gap: 1 }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'W', q)); } },
      // E: 지나는 적 피해 · 벽(지형 · 기둥 · 다른 벽)에 박으면 둘레 띄움 1.25초 + 같은 피해 (지나며 맞은 적은 한 번만)
      E: { shape: 'line', r: 800, w: 150, hit: 'sure', kind: 'dash',
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { if (D(tg, a) > 800 / 150 + 1) return []; const P = ornnPath(K.g, a, to as Pt, 800 / 150); return foes.filter((q: MatchPlayer) => Sim3.seg(a.pos, P.end, q.pos) < 1.1); },
        self: [{ call(g: Game, c: any) { const P = ornnPath(g, c.a, c.to, 800 / 150); c.wallHit = P.wall; Sim3.move(g, c.a, P.end); c.a.castUntil = Math.max(c.a.castUntil || 0, K.t(g) + .5); } }],
        fx: [{ dmg: 'E' }],
        after: [{ if: (g: Game, c: any) => c.wallHit, call(g: Game, c: any) {
          const a = c.a, t = K.t(g);
          foesOf(g, a).filter((q) => D(q, a) < 360 / 150 + .8 && !K.untargetable(q, t)).forEach((q) => { if (!c.hits.includes(q)) K.hurt(g, a, q, K.amt(a, 'E', q), c.f, 'skill:E'); K.add(g, q, 'knockup', 1, 1.25, a); popBrittle(g, a, q); });
          if (g.k3w) g.k3w = g.k3w.filter((w: any) => !(w.ornn && Sim.dist(w.at, a.pos) < 2));   // 기둥은 부서진다
        } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { const P = ornnPath(g, a, tg.pos, 800 / 150); return P.wall && Sim.dist(P.end, tg.pos) < 360 / 150 + .5 ? .3 : -.05; } },
      // R 대장장이 신의 부름: 시전 방향 3000 끝에서 용암 정령이 오른의 시전 자리로 달려온다 (초속 450에서 빨라져 1250). 지나는 적 피해 + 둔화 2초 + 취약
      //  재시전(1.25초 뒤, 정령이 가까이 왔을 때): 오른이 정령에 박치기 → 대상 쪽으로 2550 달려 띄움 + 기절 1초 (첫 챔피언 뒤로는 0.5초) · 취약. 한 번 지날 때 적마다 한 번
      R: { win: 4, gap: 1.25, cdFirst: 1, stages: [
        { shape: 'line', r: 3000, w: 340, spd: 1000, ct: .5, use: ['engage'], fx: [],
          after: [{ call(g: Game, c: any) {
            const a = c.a, O = [...a.pos], dir = unit([c.to[0] - O[0], c.to[1] - O[1]]), S = Sim.clampP([O[0] + dir[0]! * 3000 / K.U, O[1] + dir[1]! * 3000 / K.U]), k = K.st(a);
            const el: Dict = k.ornE = { live: true, stop: false };
            el.u = sweep(g, a, { from: S, dir: unit([O[0] - S[0], O[1] - S[1]]), len: Sim.dist(S, O), w: 170 / K.U, elig: c.hits.slice(), d0: .5, prop: 'elemental', speed: (e: number) => Math.min(1250, 450 + 400 * e), stop: () => el.stop,
              hit(q: MatchPlayer) { K.hurt(g, a, q, K.scale(K.amt(a, 'R', q), .5), FT(g, q) || c.f, 'skill:R'); K.add(g, q, 'ms', -RK(a, 'R', [.4, .5, .6])!, 2, a, { id: 'ornnR' }); brittle(g, a, q); },
              end() { el.live = false; } });
          } }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .5; },
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return (hits.length - 1) * .1; } },
        { shape: 'line', r: 2550, w: 340, spd: 1250, ct: .5, need0: .05,
          need(a: MatchPlayer) { const e = a.k3 && a.k3.ornE; return !!(e && e.live && !e.stop && e.u && e.u.until > K.t(K.g) && Sim.dist(e.u.pos, a.pos) < 300 / K.U + 1.5); },
          hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const e = a.k3 && a.k3.ornE; if (!e || !e.u) return []; const E = e.u.pos, dir = unit([tg.pos[0] - E[0], tg.pos[1] - E[1]]), end = [E[0] + dir[0]! * 2550 / K.U, E[1] + dir[1]! * 2550 / K.U]; return foes.filter((q: MatchPlayer) => Sim3.seg(E, end, q.pos) < 340 / 300 + .8); },
          fx: [],
          after: [{ call(g: Game, c: any) {
            const a = c.a, el = K.st(a).ornE; if (!el || !el.u) return;
            const E = [...el.u.pos]; el.stop = true; el.live = false; Sim3.moveToward(g, a, E, Math.max(0, Math.min(300 / K.U, Sim.dist(E, a.pos) - .5)));
            let n = 0;
            sweep(g, a, { from: E, dir: unit([c.to[0] - E[0], c.to[1] - E[1]]), len: 2550 / K.U, w: 170 / K.U, elig: c.hits.slice(), d0: 0, prop: 'elemental', speed: () => 1250,
              hit(q: MatchPlayer) { const d = n++ ? .5 : 1; K.hurt(g, a, q, K.scale(K.amt(a, 'R', q), .5), FT(g, q) || c.f, 'skill:R'); K.add(g, q, 'knockup', 1, d, a); K.add(g, q, 'stun', 1, d, a); popBrittle(g, a, q); brittle(g, a, q); } });
          } }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .5; } },
      ] },
    });
  })();
};
