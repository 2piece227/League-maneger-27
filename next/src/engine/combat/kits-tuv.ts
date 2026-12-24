// 타입 검사 켬 (5단계 정리: 경기 상태 Game · 선수 MatchPlayer는 engine/types.ts, 나머지 인자는 아직 any) — 5단계 1차 옮김: 옛 js/kits3/tuv.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Sim3 · Kit3 · Items3 · Champs3)를 채운다
//   훅 · Kit3.add 등록 순서가 결과를 정하므로, 설치 순서는 옛 index.html 순서 그대로 (engine/combat/index.ts)
// Kit3 명세: T · U · V (형식: js/kit3.js 머리말 · docs/kit3-design.md)
import type { Pt } from '../types';
import { DMath } from '../../core/dmath';
import { def } from './def';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const ENV = ["Sim", "Sim3", "Skills", "CStats", "Kit3"] as const;

export const install = (env: Dict) => {
  const { Sim, Sim3, Skills, CStats, Kit3 } = env;
  (() => {
    if (typeof Kit3 === 'undefined') return;
    const K = Kit3, D = (a: MatchPlayer, b: MatchPlayer) => Sim.dist(a.pos, b.pos), L = (a: MatchPlayer, x: number, y: number) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));
    // 공통 도우미
    const by = (a: MatchPlayer, key: string, arr: number[]) => arr[Math.min(arr.length, Sim3.rank(a, key)) - 1];   // 랭크별 값
    const lv = (a: MatchPlayer, arr: number[]) => arr[Math.min(arr.length - 1, Math.floor(((a.lvl || 1) - 1) / (18 / arr.length)))];   // 레벨 구간별 값
    const foesNear = (g: Game, a: MatchPlayer, at: number[], r: number) => g.pl.filter((q) => q.side !== a.side && !q.dead && !q.recall && Sim.dist(q.pos, at) < r && !K.untargetable(q, K.t(g)));
    const alliesNear = (g: Game, a: any, at: any, r: any) => g.pl.filter((q) => q.side === a.side && !q.dead && !q.recall && Sim.dist(q.pos, at) < r);
    const fOf = (g: Game, q: MatchPlayer) => g.fights.find((x) => x.mem.has(q));
    const hurt = (g: Game, a: MatchPlayer, q: MatchPlayer, d: any, key: string, f?: Fight | null) => (d && !q.dead ? K.hurt(g, a, q, d, f || fOf(g, q), 'skill:' + key) : 0);
    const atkReset = (a: MatchPlayer) => { a.atkT = Math.max(a.atkT || 0, 1); };
    const maxHP = (q: MatchPlayer) => CStats.now(q).maxHP;
    const bonusHP = (a: MatchPlayer) => { const b = CStats.of(a.c), A = CStats.now(a); return b && A ? Math.max(0, A.maxHP - (b.hp + b.hpL * CStats.grow(a.lvl))) : 0; };
    const inFight = (g: Game, a: MatchPlayer) => g.fights.some((f) => f.mem.has(a));
    // 0.25초 단위 반복 (지역 부품은 엔진 1초마다만 돈다 — 빠른 주기는 지연 큐로)
    const pulse = (g: Game, step: number, dur: number, fn: any, t0: number = K.t(g)) => { for (let i = 1; i * step <= dur + 1e-6; i++) K.later(g, t0 + i * step, () => fn(i)); };
    const nearest = (a: MatchPlayer, foes: MatchPlayer[]) => foes.filter((q: MatchPlayer) => !q.dead).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0];

    // ================= 탐 켄치 =================
    //  패시브 미식가: 평타 · Q에 추가 마법 피해 + 중첩(최대 3) · Q 혀 채찍(3중첩이면 기절) · W 심연 잠수(1.35초 채널 뒤 지점에 떨어져 띄움)
    //  E 두꺼운 피부(받은 피해 일부를 회색 체력으로 → 보호막) · R 집어삼키기(적: 3중첩이면 삼켜 제압 후 뱉기 / 아군: 삼켜 보호)
    const taste = (g: Game, a: MatchPlayer, v: MatchPlayer) => {   // 미식가 추가 피해 + 중첩. 반환: 쌓기 전 중첩 수
      const n0 = K.mark(v, 'taste', a), A = K.stat(a);
      hurt(g, a, v, { m: L(a, 6, 48) + .04 * bonusHP(a) + .015 * A.ap * bonusHP(a) / 100 }, 'P');
      return n0;
    };
    K.def('TahmKench', {
      dm: {
        Q: { t: 'm', b: [75, 120, 165, 210, 255], r: [[[100, 100, 100, 100, 100], 'ap']] },
        R: { t: 'm', b: [100, 250, 400], r: [[[15, 15, 15], 'tmax', { ap: 7 }]] },   // 뱉기: 15% (+7%/100AP) 대상 최대 체력
      },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { ctx.r.m += L(a, 6, 48) + .04 * bonusHP(a); K.addMark(g, a, v, 'taste', 1, 3, 5); },
        // E 패시브: 받은 피해의 15~47%(적 챔피언 둘 이상 가까우면 42~50%)를 회색 체력으로. 4초 동안 안 맞으면 45~100%를 회복
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) {
          if (!src || src.side === v.side) return;
          const k = K.st(v), n = g.pl.filter((q) => q.side !== v.side && !q.dead && D(q, v) < 6).length;
          const pc = n >= 2 ? by(v, 'E', [.42, .44, .46, .48, .5]) : by(v, 'E', [.15, .23, .31, .39, .47]);
          k.grey = Math.min(3, (k.grey || 0) + ctx.fr * pc!); k.hitAt = K.t(g);
        },
        tick(g: Game, a: MatchPlayer) { const k = K.st(a); if (k.grey > 0 && K.t(g) - (k.hitAt || 0) > 4) { Sim3.heal(g, a, k.grey * L(a, .45, 1) * maxHP(a)); k.grey = 0; } },
      },
      Q: { shape: 'line', r: 900, w: 140, spd: 2800, stop: 1, ct: .25,
        fx: [{ dmg: 'Q' }, { slow: .5, dur: 2 },
          { call(g: Game, c: any, q: MatchPlayer) { const n0 = taste(g, c.a, q); if (n0 >= 3) { K.takeMark(q, 'taste', c.a); K.add(g, q, 'stun', 1, 1.5, c.a); } else K.addMark(g, c.a, q, 'taste', 1, 3, 5);
            Sim3.heal(g, c.a, by(c.a, 'Q', [10, 15, 20, 25, 30])! + (1 - c.a.hp) * maxHP(c.a) * by(c.a, 'Q', [.05, .055, .06, .065, .07])!); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return K.mark(tg, 'taste', a) >= 2 ? .12 : 0; } },
      // W: 1.35초 채널 → 지점으로 순간 이동해 띄움(1초). 챔피언을 맞히면 재사용 대기 40~50% 돌려받음
      W: { shape: 'circle', r: 1000, rad: 275, hit: 'sure', land: 1.5, ct: 1.5,
        fx: [{ dmg: 'W' }, { cc: 'knockup', dur: 1 }],
        after: [{ call(g: Game, c: any) { if (c.a.dead) return; Sim3.move(g, c.a, c.to); if (c.hits.length) { const t = K.t(g); c.a.cd2.W = t + (c.a.cd2.W - t) * (1 - by(c.a, 'W', [.4, .425, .45, .475, .5])!); } } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return hits.length >= 2 ? .1 : 0; } },
      // E 활성: 회색 체력을 2.5초 보호막으로
      E: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) { const k = K.st(c.a); if (k.grey > 0) { Sim3.addShield(g, c.a, k.grey, 2.5); k.grey = 0; } } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const k = K.st(a), inc = Sim3.incoming(g, a, foes); return (k.grey || 0) > .12 && inc > 0 && (a.hp < .55 || k.grey > .35) ? { v: .3 + k.grey, tg: a, to: [...a.pos] } : null; } },
      R: { modes: {
        // 적: 미식가 3중첩일 때만. 삼키는 동안 제압 · 대상 지정 불가(다른 사람이 못 때림), 탐 켄치는 느려짐 · 2.5초 뒤 아군 쪽으로 뱉으며 피해
        foe: { shape: 'target', r: 250, hit: 'sure', ct: .5,
          hits(a: MatchPlayer, to: number[], tg: MatchPlayer) { return K.mark(tg, 'taste', a) >= 3 && D(tg, a) <= 250 / 150 + 1.6 ? [tg] : []; },
          self: [{ dash: 'target', gap: .3 }],
          fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.takeMark(q, 'taste', c.a); K.add(g, q, 'suppress', 1, 2.5, c.a); K.add(g, q, 'untarget', 1, 2.5, c.a, { id: 'tahmR' }); K.add(g, c.a, 'ms', -.4, 2.5, c.a, { id: 'tahmRs' }); } },
            { delay: 2.5, always: 1, dmg: 'R' }, { delay: 2.5, always: 1, move: 'ally', d: 2.5 }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)); },
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (Sim.isCarry(tg) ? .15 : 0) + .25; } },
        // 아군: 삼켜서 보호막(650~950 + 100% AP) · 대상 지정 불가, 탐 켄치 이동 속도 40%
        ally: { shape: 'ally', r: 450, hit: 'sure', kind: 'ally', to: 'ally', use: ['save'], saveHp: .3,
          self: [{ shield: { b: [650, 800, 950], r: [[[100, 100, 100], 'ap']] }, dur: 3, to: 'ally' },
            { call(g: Game, c: any) { const al = c.ally; if (!al || al === c.a) return; K.add(g, al, 'untarget', 1, 2, c.a, { id: 'tahmIn' }); Sim3.move(g, al, c.a.pos); } },
            { buff: 'ms', v: .4, dur: 3 }] },
      } },
    });

    // ================= 탈리야 =================
    //  패시브 바위 타기(지형 근처 이동 속도) · Q 돌 세례(5발, 같은 대상은 40%) — 사용한 자리는 '가공된 땅'이 되어 그 위에서 쓰면 큰 바위 하나
    //  W 지각 변동(0.8초 뒤 대상을 밀어냄) · E 바위 지대(피해 + 둔화 지대, 돌진 · 밀려나면 폭발 · 기절) · R 직조자의 벽(전장 합류 궁 — 싸움 밖)
    const stones = (g: Game, a: MatchPlayer) => { const s = K.st(a).stones; return s && s.until > K.t(g) ? s : null; };
    const onGround = (a: MatchPlayer, t: number) => { const w = K.st(a).wg; return !!w && w.until > t && Sim.dist(w.at, a.pos) < 400 / 150 + .6; };
    const detonate = (g: Game, a: MatchPlayer, q: MatchPlayer) => {   // E 돌 폭발: 대상마다 한 번
      const s = stones(g, a); if (!s || q.dead || s.done.has(q) || Sim.dist(q.pos, s.at) > s.R) return;
      s.done.add(q); hurt(g, a, q, K.amt(a, 'E2', q, 'E'), 'E'); K.add(g, q, 'stun', 1, .75, a, { id: 'taliE' });
    };
    K.def('Taliyah', {
      dm: { E2: { t: 'm', b: [25, 45, 65, 85, 105], r: [[[30, 30, 30, 30, 30], 'ap']] } },   // 돌 폭발 피해
      P: {
        // 바위 타기: 지형(벽) 근처에서 이동 속도 10/15/25/40% (레벨 구간). 스킬을 쓰거나 챔피언과 싸우는 중에는 꺼진다 (싸움 밖만)
        tick(g: Game, a: MatchPlayer) { if (!inFight(g, a) && K.wallNear(g, a.pos, 1.3)) K.add(g, a, 'ms', lv(a, [.1, .15, .25, .4]), 1.2, a, { id: 'taliP' }); },
      },
      Q: { modes: {
        // 돌 세례: 데이터는 5발 합계(첫 발 100% + 4발 40%) → 첫 발 1/2.6, 나머지는 따라가며
        shard: { shape: 'line', r: 1000, w: 200, spd: 3600, stop: 1, need: (a: MatchPlayer) => !onGround(a, K.t(K.g)),
          fx: [{ dmg: 'Q', x: 1 / 2.6 }, { dmg: 'Q', x: 1.6 / 2.6, delay: .75, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 1000 / 150 + 1 }],
          after: [{ call(g: Game, c: any) { K.st(c.a).wg = { at: [...c.a.pos], until: K.t(g) + 30 }; } }] },
        // 가공된 땅 위: 큰 바위 (첫 대상 180% · 둘레 100%(한 발 몫) · 둔화) · 재사용 대기 절반
        rock: { shape: 'line', r: 1000, w: 200, rad: 175, spd: 3600, need: (a: MatchPlayer) => onGround(a, K.t(K.g)),
          cd(a: MatchPlayer, r: number) { return CStats.cd(a, 'Q') / 2; },
          fx: [{ dmg: 'Q', x: 1 / 2.6, xf: (g: Game, c: any, q: MatchPlayer) => (c.hits[0] === q ? 1.8 : 1) }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -by(c.a, 'Q', [.2, .25, .3, .35, .4])!, 1.5, c.a, { id: 'taliQ' }); } }],
          after: [{ call(g: Game, c: any) { K.st(c.a).wg = null; } }] },
      } },
      // W 지각 변동: 0.8초 뒤 솟아 400유닛 밀어냄 (보통 탈리야 쪽으로 — E 돌 위로 끌어와 기절)
      W: { shape: 'circle', r: 900, rad: 225, hit: 'sure', land: .8,
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { const s = stones(g, c.a), dir = s && Sim.dist(q.pos, s.at) < s.R + 2.7 ? null : 'toward'; K.push(g, c.a, q, dir ? { dir, d: 2.7, up: .5 } : { from: [q.pos[0] * 2 - s.at[0], q.pos[1] * 2 - s.at[1]], d: Math.min(2.7, Sim.dist(q.pos, s.at)), up: .5 }, c); detonate(g, c.a, q); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return stones(g, a) ? .25 : .08; } },
      // E 바위 지대: 피해 · 둔화 지대 4초. 지대 안에서 돌진하거나 밀려나면 폭발 (피해 + 0.75초 기절, 대상마다 한 번)
      E: { shape: 'cone', r: 800, ang: 80, hit: 'sure',
        fx: [{ dmg: 'E' }],
        after: [{ call(g: Game, c: any) { const a = c.a, tg = c.tg, at = tg ? [(a.pos[0] + tg.pos[0]) / 2, (a.pos[1] + tg.pos[1]) / 2] : [...a.pos]; K.st(a).stones = { at, R: 800 / 150 / 2 + .6, until: K.t(g) + 4, done: new Set() }; c.to = at; } },
          { zone: { rad: 420, dur: 4, every: .25, at: 'to', fx: [{ slow: .2, dur: 1.1, id: 'taliEz' }, { call(g: Game, c: any, q: MatchPlayer) { if ((q.dash || 0) >= g.t) detonate(g, c.a, q); } }] } }] },
      // R 직조자의 벽: 전장 합류 궁 (운영 엔진이 싸움 밖에서 쓴다). 효과: 지나는 길의 챔피언을 옆으로 밀고 4초 벽
      R: { shape: 'line', r: 2500, w: 200, spd: 1500, hit: 'sure', use: ['peel', 'engage'],   // 싸움 안: 벽으로 적을 갈라 밀어낸다 (합류는 운영 엔진)
        fx: [{ move: 'away', d: 1.2 }],
        after: [{ call(g: Game, c: any) { const a = c.a, dx = c.to[0] - a.pos[0], dy = c.to[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, mid = [(a.pos[0] + c.to[0]) / 2, (a.pos[1] + c.to[1]) / 2];
          (g.k3w ||= []).push({ at: mid, from: [mid[0]! - dy / Lh, mid[1]! + dx / Lh], len: Math.min(2500 / 150, Lh), until: K.t(g) + 4 + Lh * 150 / 1500, side: a.side }); } }] },
    });

    // ================= 탈론 =================
    //  패시브 칼날 끝: 스킬이 상처 중첩(최대 3) → 3중첩 대상에게 평타 시 2초 출혈 · Q 녹서스식 외교(돌진 · 근접이면 치명타 · 처치 시 회복 + 쿨 절반)
    //  W 갈퀴손(갔다가 돌아오며 두 번, 돌아올 때 둔화) · E 암살자의 길(벽 넘기 — 도주 · 추격) · R 그림자 공격(은신 + 칼날 원이 나갔다 돌아옴)
    // E 암살자의 길: 바로 옆(300유닛 안) 지형을 넘어 최대 800유닛. 같은 지형은 160/135/110/85/60초 동안 다시 못 넘는다
    const hopOf: any = (g: Game, a: any, foes: any) => {
      const t = K.t(g), k = K.st(a), used = (k.hops || []).filter((h: any) => h.until > t), n = nearest(a, foes || []), home = Sim.fountain(a.side), dirs: any = [];
      const push = (x: any, y: any) => { const Lh = DMath.hypot(x, y); if (Lh > .01) dirs.push([x / Lh, y / Lh]); };
      push(home[0] - a.pos[0], home[1] - a.pos[1]); if (n) push(a.pos[0] - n.pos[0], a.pos[1] - n.pos[1]);
      for (const [dx, dy] of [...dirs, ...dirs.map(([x, y]: any) => [x * .7 - y * .7, x * .7 + y * .7]), ...dirs.map(([x, y]: any) => [x * .7 + y * .7, -x * .7 + y * .7])]) {
        let w0: any = null; for (let s = .25; s <= 2 + 1e-6; s += .25) { const q = [a.pos[0] + dx * s, a.pos[1] + dy * s]; if (K.isWall(g, q)) { w0 = [q, s]; break; } }
        if (!w0 || used.some((h: any) => Sim.dist(h.at, w0[0]) < 3)) continue;
        for (let s = w0[1]! + .25; s <= 800 / 150 + 1e-6; s += .25) { const q = Sim.clampP([a.pos[0] + dx * s, a.pos[1] + dy * s]); if (!K.isWall(g, q)) { const to = Sim.clampP([a.pos[0] + dx * Math.min(800 / 150, s + .3), a.pos[1] + dy * Math.min(800 / 150, s + .3)]); return { wall: w0[0], to: K.isWall(g, to) ? q : to }; } }
      }
      return null;
    };
    const wound = { call(g: Game, c: any, q: any) { if (!K.st(q).talBleed || K.st(q).talBleed < K.t(g)) K.addMark(g, c.a, q, 'wound', 1, 3, 6); } };
    K.def('Talon', {
      dm: {
        W1: { t: 'p', b: [50, 60, 70, 80, 90], r: [[[40, 40, 40, 40, 40], 'bad']] },
        W2: { t: 'p', b: [60, 90, 120, 150, 180], r: [[[90, 90, 90, 90, 90], 'bad']] },
      },
      P: {
        hit(g: Game, a: any, v: any, ctx: any) {
          if (K.mark(v, 'wound', a) < 3) { if (K.mark(v, 'wound', a)) K.addMark(g, a, v, 'wound', 0, 3, 6); return; }
          K.takeMark(v, 'wound', a); K.st(v).talBleed = K.t(g) + 2;
          Sim3.dot(g, a, v, { p: (L(a, 80, 280) + 2.1 * ctx.A.bonusAD) / 2 }, 2, 'talP', 'skill:P');
        },
      },
      // Q: 근접(225 안)이면 치명타(150% + 40%) · 처치하면 회복 + 남은 재사용 대기 절반
      Q: { shape: 'target', r: 575, hit: 'sure', self: [{ call(g: Game, c: any) { c.close = c.tg && D(c.tg, c.a) < 3.6 + 100 / 150; } }, { dash: 'target', gap: .6 }, { call: (g: Game, c: any) => atkReset(c.a) }],
        fx: [{ dmg: 'Q', xf: (g: Game, c: any) => (c.close ? 1.9 : 1) },
          { always: 1, if: (g: Game, c: any, q: any) => q.dead, call(g: Game, c: any) { const t = K.t(g); Sim3.heal(g, c.a, L(c.a, 9, 55)); c.a.cd2.Q = t + (c.a.cd2.Q - t) / 2; } }, wound] },
      // W: 나갈 때 W1, 0.7초 머문 뒤 돌아올 때 W2 + 둔화 (데이터는 합계)
      W: { shape: 'cone', r: 650, ang: 22, w: 150, spd: 2571,
        fx: [{ dmg: 'W1', rk: 'W' }, wound,
          { delay: .9, if: (g: Game, c: any, q: any) => D(q, c.a) < 650 / 150 + 1, call(g: Game, c: any, q: any) { hurt(g, c.a, q, K.amt(c.a, 'W2', q, 'W'), 'W', c.f); K.add(g, q, 'ms', -by(c.a, 'W', [.4, .45, .5, .55, .6])!, 1, c.a, { id: 'talW' }); wound.call(g, c, q); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'W2', q, 'W')) * .8; } },
      // E: 지형 넘기 (도주) — 넘을 지형이 바로 옆에 있어야. 본진 쪽 · 가장 가까운 적 반대쪽부터 찾는다
      E: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) { const a = c.a, h = hopOf(g, a, c.foes); if (!h) return; Sim3.move(g, a, h.to); const k = K.st(a); (k.hops ||= []).push({ at: h.wall, until: K.t(g) + by(a, 'E', [160, 135, 110, 85, 60]) }); k.hops = k.hops.filter((x: any) => x.until > K.t(g)); } }],
        when(g: Game, f: any, a: any, foes: any) {
          if (!(a.hp < .3 || a.fled === f.id)) return null;
          const th = foes.filter((q: any) => D(q, a) < q.rng + 3).length, h = th && hopOf(g, a, foes); return h ? { v: .25 + th * .08 + .1, tg: a, to: h.to } : null;
        } },
      // R: 칼날 원(피해) + 2.5초 은신(대상 지정 불가) · 이동 속도 → 다시 쓰거나 평타하면 칼날이 돌아오며 한 번 더 (데이터는 두 번 합계)
      R: { shape: 'self', rad: 550, hit: 'sure', kind: 'atk',
        self: [{ buff: 'stealth', v: 1, dur: 1.25 }, { buff: 'ms', v: .55, dur: 2.5 }],
        fx: [{ dmg: 'R', x: .5 }, wound,
          { delay: 1.25, if: (g: Game, c: any, q: any) => D(q, c.a) < 550 / 150 + 1.5, call(g: Game, c: any, q: any) { hurt(g, c.a, q, K.scale(K.amt(c.a, 'R', q), .5), 'R', c.f); wound.call(g, c, q); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .5; },   // 돌아오는 칼날 몫
        bonus(g: Game, a: any, tg: any, hits: any) { return (hits.some((q: any) => q.hp < .45) ? .12 : 0) + (hits.some((q: any) => Sim.isCarry(q)) ? .08 : 0); } },
    });

    // ================= 타릭 =================
    //  패시브 허세: 스킬을 쓰면 다음 평타 2번이 빠르고 추가 마법 피해 + 기본 스킬 쿨 감소 · Q 별빛 손길(충전만큼 회복) · W 수호자(아군과 연결 · 보호막 · 연결된 아군도 E/R 효과)
    //  E 현혹(1초 뒤 직선 기절 — 연결된 아군 쪽에서도) · R 우주의 광휘(2.5초 뒤 나 · 주변 아군 2.5초 무적)
    const bound = (g: Game, a: any) => { const b = K.st(a).bound; return b && !b.dead && b.side === a.side && D(b, a) < 1300 / 150 + 2 ? b : null; };
    K.def('Taric', {
      P: {
        cast(g: Game, a: any, sk: any) { if ('QWER'.includes(sk.key[0])) { const k = K.st(a); k.brav = 2; k.bravT = K.t(g) + 5; atkReset(a); } },
        hit(g: Game, a: any, v: any, ctx: any) {
          const k = K.st(a), t = K.t(g); if (!(k.brav > 0) || t > k.bravT) return;
          k.brav--; const A = CStats.now(a), b = CStats.of(a.c), barm = Math.max(0, A.arm - (b.arm + b.armL * CStats.grow(a.lvl)));
          ctx.r.m += L(a, 25, 93) + .15 * barm;
          const s = 1 + Math.min(1, (A.ah || 0) / 100); ['Q', 'W', 'E'].forEach((key) => { a.cd2[key] = Math.max(t, (a.cd2[key] || 0) - s); });
          k.qn = Math.min(Sim3.rank(a, 'Q'), (k.qn ?? Sim3.rank(a, 'Q')) + 1);
        },
        as(a: any, A: any, v: any) { const k = a.k3; return k && k.brav > 0 && K.g && K.t(K.g) < k.bravT ? Math.min(2.5, v * 2) : v; },
        init(g: Game, a: any) { K.st(a).qn = Sim3.rank(a, 'Q'); },
        tick(g: Game, a: any) { const k = K.st(a); if (!inFight(g, a)) k.qn = Sim3.rank(a, 'Q'); },   // 싸움 밖에서는 가득
      },
      // Q: 충전 1개당 25 (+15% AP) (+1% 최대 체력) — 나와 주변 아군 · 연결된 아군 둘레
      Q: { shape: 'self', rad: 325, kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) {
          const a = c.a, k = K.st(a), n = Math.max(1, k.qn ?? 1), A = K.stat(a), amt = n * (25 + .15 * A.ap + .01 * A.maxHP);
          const b = bound(g, a), who = new Set([...alliesNear(g, a, a.pos, 325 / 150 + .8), ...(b ? alliesNear(g, a, b.pos, 325 / 150 + .8) : [])]);
          who.forEach((q) => Sim3.heal(g, q, amt)); k.qn = 0;
        } }],
        when(g: Game, f: any, a: any, foes: any, us: any) { const b = bound(g, a), who = us.filter((q: any) => !q.dead && (D(q, a) < 3 || (b && Sim.dist(q.pos, b.pos) < 3))), lost = who.reduce((s: any, q: any) => s + (1 - q.hp), 0); return lost > .35 && (K.st(a).qn || 0) >= 1 ? { v: .2 + lost * .4, tg: a, to: [...a.pos] } : null; } },
      // W: 아군과 연결 + 둘 다 보호막 (대상 최대 체력의 7~11%)
      W: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally',
        self: [{ call(g: Game, c: any) { const al = c.ally && c.ally !== c.a ? c.ally : K.pickAlly(g, c.a, c.us || Sim.alive(g, c.a.side), 8); if (al) K.st(c.a).bound = al;
          for (const q of [c.a, al].filter(Boolean)) Sim3.addShield(g, q, by(c.a, 'W', [.07, .08, .09, .1, .11]), 2.5); } }],
        when(g: Game, f: any, a: any, foes: any, us: any) { const b = bound(g, a), al = (b && Sim3.incoming(g, b, foes) > 0 ? b : null) || us.filter((q: any) => q !== a && !q.dead && D(q, a) < 6).sort((x: any, y: any) => (Sim.isCarry(y) ? 1 : 0) - (Sim.isCarry(x) ? 1 : 0) || x.hp - y.hp)[0]; if (!al) return null; return part({ v: b === al ? .2 + Sim3.incoming(g, al, foes) : .35, tg: al, to: [...al.pos], ally: [al] }); } },
      // E: 1초 뒤 직선 기절 (타릭 · 연결된 아군 둘 다에서)
      E: { shape: 'line', r: 610, w: 140, hit: 'sure', ct: .25,
        hits(a: any, to: any, tg: any, foes: any) {
          const b = bound(K.g, a), lines = [a.pos, ...(b ? [b.pos] : [])], R = 610 / 150 + .8;
          return foes.filter((q: any) => lines.some((p: any) => Sim3.seg(p, Sim3.past(p, to, R), q.pos) < 140 / 300 + .6 && Sim.dist(p, q.pos) <= R + .4));
        },
        fx: [{ delay: 1, if: (g: Game, c: any, q: any) => { const b = bound(g, c.a); return D(q, c.a) < 610 / 150 + 1.5 || (b && Sim.dist(q.pos, b.pos) < 610 / 150 + 1.5); }, call(g: Game, c: any, q: any) { hurt(g, c.a, q, K.amt(c.a, 'E', q), 'E', c.f); K.add(g, q, 'stun', 1, 1.5, c.a); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'E', q)) * .8; }, mark(g: Game, a: any, hits: any) { return hits.length * .25; } },
      // R: 2.5초 뒤 나 · 주변 아군(400) · 연결된 아군 둘레 2.5초 무적
      R: { shape: 'self', rad: 400, kind: 'self', hit: 'sure', fx: [],
        self: [{ delay: 2.5, call(g: Game, c: any) { const a = c.a, b = bound(g, a); new Set([...alliesNear(g, a, a.pos, 400 / 150 + 1), ...(b ? alliesNear(g, a, b.pos, 400 / 150 + 1) : [])]).forEach((q) => K.add(g, q, 'invuln', 1, 2.5, a, { id: 'taricR' })); } }],
        when(g: Game, f: any, a: any, foes: any, us: any) {
          const b = bound(g, a), cov = us.filter((q: any) => !q.dead && (D(q, a) < 400 / 150 + 1 || (b && Sim.dist(q.pos, b.pos) < 400 / 150 + 1)));
          const risk = cov.filter((q: any) => q.hp < .6 && Sim3.incoming(g, q, foes) > 0).length, th = foes.filter((q: any) => D(q, a) < 6).length;
          return risk && th >= 2 ? { v: .35 + risk * .15 + (f.size >= 6 ? .1 : 0), tg: a, to: [...a.pos] } : null;
        } },
    });

    // ================= 티모 =================
    //  패시브 게릴라전(은신 → 풀리면 공속) · Q 실명 다트 · W 신속한 이동 · E 맹독 다트(평타 추가 피해 + 4초 독) · R 독버섯 함정(충전 3개, 밟으면 독 + 둔화)
    const teemoUnveil = (g: Game, a: any) => {   // 은신 풀기 → 기습
      const k = K.st(a); if (!k.inv) return; k.inv = 0; k.still = K.t(g); K.clear(a, (x: any) => x.id === 'teemoInv');
      K.add(g, a, 'as', lv(a, [.2, .4, .6, .8]), 5, a, { id: 'teemoP' });
    };
    K.def('Teemo', {
      dm: { Ep: { t: 'm', b: [6, 12, 18, 24, 30], r: [[[10, 10, 10, 10, 10], 'ap']] } },   // 독 초당
      P: {
        // 게릴라전: 1.5초 동안 움직이지 않고(덤불 안이면 움직여도) 피해를 받거나 행동하지 않으면 은신 — 은신 중에는 대상 지정 불가
        //  은신이 깨지면(평타 · 스킬 · 덤불 밖에서 움직임) 기습: 공속 20/40/60/80% 5초
        tick(g: Game, a: any) {
          const k = K.st(a), t = K.t(g), inB = K.inBush(a.pos), moved = !!k.tmPos && Sim.dist(k.tmPos, a.pos) > .05, hurtNow = a.hp < (k.tmHp ?? a.hp) - 1e-6, busy = (a.castUntil || 0) > t || (a.hitAt ?? -9) >= g.t - 1;
          k.tmPos = [...a.pos]; k.tmHp = a.hp;
          if (k.inv) { if (busy || (moved && !inB)) teemoUnveil(g, a); else K.add(g, a, 'stealth', 1, 1.25, a, { id: 'teemoInv' }); return; }
          if (hurtNow || busy || (moved && !inB) || k.still == null) { k.still = t; return; }
          if (t - k.still >= 1.5 - 1e-6) { k.inv = 1; K.add(g, a, 'stealth', 1, 1.25, a, { id: 'teemoInv' }); }
        },
        // E 맹독 다트: 평타마다 추가 마법 피해 + 4초 독 · 은신이면 깨고 기습
        hit(g: Game, a: any, v: any, ctx: any) { teemoUnveil(g, a); const d = K.amt(a, 'E', v); if (d) ctx.r.m += d.m || 0; const p = K.amt(a, 'Ep', v, 'E'); if (p) Sim3.dot(g, a, v, p, 4, 'teemoE', 'skill:E'); },
        cast(g: Game, a: any) { teemoUnveil(g, a); },
        death(g: Game, a: any) { const k = K.st(a); k.inv = 0; k.still = null; },
      },
      Q: { shape: 'target', r: 680, spd: 2500, hit: 'sure',
        fx: [{ dmg: 'Q' }, { cc: 'blind', dur: 1, durF: (g: Game, c: any) => by(c.a, 'Q', [2, 2.25, 2.5, 2.75, 3]) }],
        bonus(g: Game, a: any, tg: any) { return tg.kind === 'adc' || (tg.rng < 5 && tg.kind !== 'mage') ? .12 : -.05; } },
      // W: 이동 속도 2배 (3초) — 쫓기거나 쫓을 때
      W: { shape: 'self', kind: 'self', hit: 'sure', fx: [], use: ['fled'], self: [{ call(g: Game, c: any) { K.add(g, c.a, 'ms', by(c.a, 'W', [.24, .32, .4, .48, .56]), 3, c.a, { id: 'teemoW' }); } }],
        when(g: Game, f: any, a: any, foes: any) { const n = nearest(a, foes); if (!n) return null; const d = D(n, a); return (a.hp < .4 && d < 4) || a.fled === f.id || (n.hp < .3 && d > a.rng && d < a.rng + 4) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
      E: { off: 1 },   // 지속 효과뿐 (패시브 hit)
      // R: 버섯 (충전 3개 · 30/25/20초). 1초 뒤 무장, 밟으면 주변에 4초 독 + 둔화 30~50% 4초
      R: { shape: 'circle', r: 600, rad: 200, hit: 'sure', ammo: { n: 3, re: [30, 25, 20] }, gapA: .5, fx: [],
        self: [{ zone: { rad: 220, dur: 60, every: .25, first: .75, at: 'to',
          fx: [{ call(g: Game, c: any, q: any) { const z = c.zone; if (!z || z.until <= K.t(g)) return; z.until = 0;
            foesNear(g, c.a, c.to, 450 / 150 + .6).forEach((v) => { const d = K.amt(c.a, 'R', v); if (d) Sim3.dot(g, c.a, v, K.scale(d, 1 / 4), 4, 'teemoR', 'skill:R'); K.add(g, v, 'ms', -by(c.a, 'R', [.3, .4, .5])!, 4, c.a, { id: 'teemoRs' }); }); } }] } }],
        // 싸움 중: 적이 지나갈 자리(가장 가까운 적 발밑)에 던진다
        when(g: Game, f: any, a: any, foes: any) { const t = K.t(g), tg = foes.filter((q: any) => D(q, a) < 600 / 150 + 1.5 && !(g.k3z || []).some((z: any) => z.a === a && z.until > t && z.at && Sim.dist(z.at, q.pos) < 2.5)).sort((x: any, y: any) => x.hp - y.hp)[0]; return tg ? { v: .55, tg, to: [...tg.pos], hits: [] } : null; } },
    });

    // ================= 쓰레쉬 =================
    //  패시브 영혼 수확(주문력 · 방어력) · Q 사형 선고(끌기 + 기절 → 다시 쓰면 날아감) · W 어둠의 통로(랜턴: 보호막 · 아군 끌어오기)
    //  E 사슬 채찍(평타 강화 패시브 · 밀기/당기기) · R 사형장(벽 5개 — 처음 부수는 적에게 큰 피해 + 둔화)
    const souls = (a: MatchPlayer) => K.stk(a, 'soul');
    K.def('Thresh', {
      P: {
        // 영혼: 근처(약 1500유닛)에서 죽은 적 챔피언은 1개, 적 미니언은 3분의 1 확률(기댓값으로 쌓는다). 근처 영혼은 저절로 줍는다
        //  미니언: 근처 적 웨이브(엔진 g.wv)의 수가 줄어든 만큼. 엔진 한계: 정글 몬스터 영혼은 뺌 (몬스터 처치가 엔진에 따로 없다)
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), o = a.side === 'B' ? 'R' : 'B';
          if (g.wv) { const N = (k.wvN ||= new WeakMap()); for (const l of ['top', 'mid', 'bot']) for (const w of (g.wv[l] || {})[o] || []) { const n0 = N.get(w); if (n0 != null && w.n < n0 - 1e-9 && !a.dead && !a.recall && Sim.dist(w.p, a.pos) < 1500 / 150) k.soulAcc = (k.soulAcc || 0) + (n0 - w.n) / 3; N.set(w, w.n); } }
          if ((k.soulAcc || 0) >= 1) { const n = Math.floor(k.soulAcc); k.soulAcc -= n; K.addStk(g, a, 'soul', n); }
          const s = souls(a); if (s) { K.add(g, a, 'apF', s, 2, a, { id: 'thSoulAp' }); K.add(g, a, 'armF', s, 2, a, { id: 'thSoulArm' }); } },
        kill(g: Game, a: MatchPlayer, v: MatchPlayer) { if (!a.dead && Sim.dist(v.pos, a.pos) < 1500 / 150) K.addStk(g, a, 'soul', 1); },
        // E 패시브: 평타 추가 마법 피해 (공격하지 않은 시간 10초에 걸쳐 공격력 계수 0 → 90~210%)
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(a), t = K.t(g), idle = Math.min(1, (t - (k.lastAtk ?? -99)) / 10); k.lastAtk = t; ctx.r.m += souls(a) * 1.7 + ctx.A.ad * by(a, 'E', [.9, 1.2, 1.5, 1.8, 2.1])! * idle; },
      },
      Q: { win: 1.5, stages: [
        { shape: 'line', r: 1075, w: 140, spd: 1900, stop: 1, ct: .5,
          fx: [{ dmg: 'Q' }, { cc: 'stun', dur: 1.5 }, { move: 'toward', d: .7 }, { move: 'toward', d: .7, delay: .6 },
            { call(g: Game, c: any, q: MatchPlayer) { K.st(c.a).hooked = { q, until: K.t(g) + 1.5 }; } }],
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (Sim.isCarry(tg) ? .15 : 0) + .05; } },
        // 다시 쓰기: 끌린 대상에게 날아감 (아군이 따라붙을 수 있을 때)
        { shape: 'target', r: 1075, hit: 'sure', kind: 'dash',
          hits(a: MatchPlayer, to: number[], tg: MatchPlayer) { const h = K.st(a).hooked; return h && h.q === tg && !tg.dead && h.until > K.t(K.g) ? [tg] : []; },
          self: [{ dash: 'target', d: 10, gap: .6 }], fx: [],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) { const h = K.st(a).hooked; if (!h || h.q.dead || h.until <= K.t(g)) return null; const m = us.filter((x: MatchPlayer) => x !== a && !x.dead && Sim.dist(x.pos, h.q.pos) < 7).length; return m >= 1 || h.q.hp < .35 ? { v: .3, tg: h.q, to: [...h.q.pos], hits: [h.q] } : null; } },
      ] },
      // W 랜턴: 나와 아군 보호막 (50~130 + 영혼당 2). 위험한 아군은 쓰레쉬 곁으로 끌어온다
      W: { shape: 'ally', r: 950, hit: 'sure', kind: 'ally', to: 'ally',
        self: [{ call(g: Game, c: any) {
          const a = c.a, al = c.ally && c.ally !== a ? c.ally : K.pickAlly(g, a, c.us || Sim.alive(g, a.side), 950 / 150 + 1), amt = by(a, 'W', [50, 70, 90, 110, 130])! + 2 * souls(a);
          Sim3.addShield(g, a, amt / maxHP(a), 4);
          if (al) { Sim3.addShield(g, al, amt / maxHP(al), 4); if (al.hp < .4 && D(al, a) > 2.5 && g.pl.some((q) => q.side !== a.side && !q.dead && D(q, al) < 3)) Sim3.moveToward(g, al, a.pos, D(al, a) - 1); }
        } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) { const al = us.filter((q: MatchPlayer) => q !== a && !q.dead && D(q, a) < 950 / 150 + 1 && Sim3.incoming(g, q, foes) > 0).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0]; return al && (al.hp < .6 || Sim.isCarry(al)) ? { v: .25 + (1 - al.hp) * .3, tg: al, to: [...al.pos], ally: [al] } : null; } },
      // E 사슬 채찍: 우리 딜러를 무는 적은 밀어내고, 아니면 끌어온다
      E: { shape: 'line', r: 500, w: 220, spd: 2000, hit: 'sure', ct: .25,
        hits(a: MatchPlayer, to: Pt, tg: MatchPlayer, foes: MatchPlayer[]) { const dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, s0 = [a.pos[0] - dx / Lh * 1.8, a.pos[1] - dy / Lh * 1.8], s1 = [a.pos[0] + dx / Lh * (500 / 150 + .5), a.pos[1] + dy / Lh * (500 / 150 + .5)]; return foes.filter((q: MatchPlayer) => Sim3.seg(s0, s1, q.pos) < 220 / 300 + .7); },
        fx: [{ dmg: 'E' },
          { call(g: Game, c: any, q: MatchPlayer) { const peel = (c.us || []).some((x: MatchPlayer) => x !== c.a && Sim.isCarry(x) && D(x, q) < 3); K.push(g, c.a, q, { dir: peel ? 'away' : 'toward', d: 1.33, up: .25 }, c); K.add(g, q, 'ms', -by(c.a, 'E', [.2, .25, .3, .35, .4])!, 1, c.a, { id: 'thE' }); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (tg.dash || 0) >= g.t ? .15 : 0; } },
      // R 사형장: 오각형 벽 5초. 처음 부수는 적만 피해 + 99% 둔화 2초, 나머지는 둔화 1초
      R: { shape: 'self', rad: 450, kind: 'self', hit: 'sure', fx: [],
        self: [{ zone: { rad: 450, dur: 5, every: .25, at: 'to', once: 1,
          fx: [{ call(g: Game, c: any, q: MatchPlayer) { const z = c.zone; if (!z.br) { z.br = 1; hurt(g, c.a, q, K.amt(c.a, 'R', q), 'R', c.f); K.add(g, q, 'ms', -.99, 2, c.a, { id: 'thR' }); } else K.add(g, q, 'ms', -.99, 1, c.a, { id: 'thR' }); } }] } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < 450 / 150 + .6).length, dive = foes.some((q: MatchPlayer) => D(q, a) < 4 && us.some((x: MatchPlayer) => x !== a && Sim.isCarry(x) && D(x, q) < 3)); return n >= 2 || (n && dive) ? { v: .35 + n * .12, tg: a, to: [...a.pos] } : null; },
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'R', q)); } },
    });

    // ================= 트리스타나 =================
    //  패시브 조준(레벨에 따라 사거리 +0~150) · Q 속사 · W 로켓 점프(처치 관여 · 폭탄 4중첩이면 초기화) · E 폭발 화약(4초 뒤 폭발, 평타 · 스킬마다 25% 더 · 4중첩이면 바로)
    //  R 대구경 탄환(넉백 + 기절)
    const bomb = (q: MatchPlayer) => q.k3 && q.k3.tb;
    const boom = (g: Game, a: MatchPlayer, q: MatchPlayer) => {
      const b = bomb(q); if (!b || b.a !== a || b.done) return; b.done = 1; q.k3.tb = null;
      const k = 1 + .25 * b.n; foesNear(g, a, q.pos, 300 / 150 + .8).concat(q.dead ? [] : [q]).filter((x, i, A) => A.indexOf(x) === i).forEach((v) => hurt(g, a, v, K.scale(K.amt(a, 'E', v), k), 'E'));
      if (b.n >= 4) a.cd2.W = Math.min(a.cd2.W || 0, K.t(g));
    };
    const bombAdd = (g: Game, a: MatchPlayer, q: MatchPlayer) => { const b = bomb(q); if (!b || b.a !== a || b.done) return; b.n = Math.min(4, b.n + 1); if (b.n >= 4) boom(g, a, q); };
    K.def('Tristana', {
      dm: { E: { t: 'p', b: [60, 70, 80, 90, 100], r: [[[100, 110, 120, 130, 140], 'bad'], [[50, 50, 50, 50, 50], 'ap']] } },   // 폭탄 기본 (중첩마다 +25%)
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).rng0 = a.rng; },
        tick(g: Game, a: MatchPlayer) { const k = K.st(a); if (k.rng0 == null) k.rng0 = a.rng; a.rng = k.rng0 + L(a, 0, 150) / 150; },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer) { bombAdd(g, a, v); },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if (sk.key !== 'E') hits.forEach((q: MatchPlayer) => bombAdd(g, a, q)); },
        kill(g: Game, a: MatchPlayer) { a.cd2.W = Math.min(a.cd2.W || 0, K.t(g)); },   // 처치 관여: W 초기화
      },
      Q: { shape: 'self', kind: 'self', use: ['onFight'], v: .35, hit: 'sure', fx: [], self: [{ call(g: Game, c: any) { K.add(g, c.a, 'as', by(c.a, 'Q', [.6, .75, .9, 1.05, 1.2]), 7, c.a, { id: 'tristQ' }); } }] },
      // W: 지점으로 뛰어 착지 피해 + 둔화 40% 2초. 도주 · 마무리 진입
      W: { shape: 'circle', r: 900, rad: 350, hit: 'sure', use: ['escape', 'finish'],
        self: [{ dash: 'point', d: 6 }], fx: [{ dmg: 'W' }, { slow: .4, dur: 2 }] },
      E: { shape: 'target', r: 625, hit: 'sure',
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.st(q).tb = { a: c.a, n: 0 }; const b = q.k3.tb; K.later(g, K.t(g) + 4, () => { if (q.k3.tb === b) boom(g, c.a, q); }); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'E', q)) * 1.8; } },
      // R: 피해 + 600~1000 넉백 + 기절 0.4~0.7초 (주변 적도). 붙은 적 떼어내기 · 마무리
      R: { shape: 'target', r: 625, hit: 'sure',
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return D(tg, a) <= 625 / 150 + 1.3 + (a.rng - 6.4) ? foes.filter((q: MatchPlayer) => Sim.dist(q.pos, tg.pos) < 200 / 150 + .8) : []; },
        fx: [{ dmg: 'R' }, { call(g: Game, c: any, q: MatchPlayer) { K.push(g, c.a, q, { from: c.a.pos, d: by(c.a, 'R', [4, 5.3, 6.7]) }, c); K.add(g, q, 'stun', 1, by(c.a, 'R', [.4, .55, .7]), c.a); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const th = foes.some((q: MatchPlayer) => q.rng < 5 && D(q, a) < 2.5) && a.hp < .65, low = foes.some((q: MatchPlayer) => q.hp < .3 && D(q, a) < a.rng + 1.5); return th || low ? {} : null; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return D(tg, a) < 2.5 ? .25 : tg.hp < .3 ? .1 : 0; } },
    });

    // ================= 트런들 =================
    //  패시브 왕의 공물(근처 적이 죽으면 그 최대 체력 비례 회복) · Q 깨물기(다음 평타 + 공격력 훔치기) · W 얼음 왕국(안에서 공속 · 이속 · 회복 증가)
    //  E 얼음 기둥(지형 + 밀어냄 + 둔화) · R 굴복(대상 최대 체력 비례 피해 · 흡수 + 방어력 · 마저 40% 훔치기)
    const trHeal = (g: Game, a: MatchPlayer, x: number) => Sim3.heal(g, a, x);   // W 얼음 왕국 안 받는 회복 25%는 healIn 상태로 (흡혈 · 아이템 회복 포함)
    K.def('Trundle', {
      dm: { R: { t: 'm', b: [0, 0, 0], r: [[[20, 25, 30], 'tmax', { ap: 2 }]] } },
      P: {
        kill(g: Game, a: MatchPlayer, v: MatchPlayer) { trHeal(g, a, maxHP(v) * L(a, .018, .055)); },
        as(a: MatchPlayer, A: any, v: number) { return a.k3 && a.k3.inW && K.g && a.k3.inW > K.t(K.g) ? Math.min(2.5, v * (1 + by(a, 'W', [.3, .5, .7, .9, 1.1])!)) : v; },
      },
      Q: { shape: 'self', rad: 250, kind: 'self', use: ['buff'], v: .3, hit: 'sure',
        self: [{ next: { n: 1, add: 'Q', dur: 7, fx: [{ slow: .75, dur: .25 },
          { call(g: Game, c: any, q: MatchPlayer) { const s = by(c.a, 'Q', [20, 25, 30, 35, 40]); K.add(g, c.a, 'adF', s, 5, c.a, { id: 'trQ' }); K.add(g, q, 'adF', -s! / 2, 5, c.a, { id: 'trQd' }); } }] } },
          { call: (g: Game, c: any) => atkReset(c.a) }] },
      // W: 지역 8초 — 트런들이 안에 있을 때 공속 · 이속 · 받는 회복 25% 증가 (트런들 자신의 회복: 패시브 · R)
      W: { shape: 'self', rad: 775, kind: 'self', use: ['buff'], v: .3, hit: 'sure', fx: [],
        self: [{ zone: { rad: 775, dur: 8, every: .25, at: 'to', fx: [],
          self: [{ if: (g: Game, c: any) => Sim.dist(c.a.pos, c.to) < 775 / 150 + .6, call(g: Game, c: any) { K.st(c.a).inW = K.t(g) + 1.1; K.add(g, c.a, 'ms', by(c.a, 'W', [.2, .28, .36, .44, .52]), 1.1, c.a, { id: 'trW' }); K.add(g, c.a, 'healIn', .25, 1.1, c.a, { id: 'trWh' }); } }] } }] },
      // E: 대상 뒤에 기둥 (지형 6초) — 둘레를 바깥으로 밀고 주변 둔화 (도주로 끊기)
      E: { shape: 'circle', r: 1000, rad: 360, hit: 'sure',
        fx: [{ move: 'center', d: 1.2 }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -by(c.a, 'E', [.34, .38, .42, .46, .5])!, 2, c.a, { id: 'trE' }); } }],
        after: [{ call(g: Game, c: any) { (g.k3w ||= []).push({ at: [...c.to], from: [...c.a.pos], len: 1.3, until: K.t(g) + 6, side: c.a.side }); } },
          { zone: { rad: 500, dur: 6, every: .5, at: 'to', fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -by(c.a, 'E', [.34, .38, .42, .46, .5])!, 1.1, c.a, { id: 'trE' }); } }] } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (tg.fled || tg.hp < .4) ? .2 : .05; } },
      // R: 절반은 바로, 나머지는 4초 동안 (대상이 죽어도) · 준 만큼 회복 · 방어력 · 마저 40% 훔치기 (8초)
      R: { shape: 'target', r: 650, hit: 'sure',
        fx: [{ call(g: Game, c: any, q: MatchPlayer) {
          const a = c.a, Q = CStats.now(q), arm = Q.arm * .4, mr = Q.mr * .4, d = K.amt(a, 'R', q); if (!d) return;
          const half = K.scale(d, .5), hp0 = q.hp; hurt(g, a, q, half, 'R', c.f); trHeal(g, a, Math.max(0, hp0 - q.hp) * maxHP(q));
          K.add(g, q, 'armF', -arm, 8, a, { id: 'trRa' }); K.add(g, q, 'mrF', -mr, 8, a, { id: 'trRm' }); K.add(g, a, 'armF', arm, 8, a, { id: 'trRa' }); K.add(g, a, 'mrF', mr, 8, a, { id: 'trRm' });
          for (let i = 1; i <= 4; i++) K.later(g, K.t(g) + i, () => { if (q.dead) { trHeal(g, a, (d.m || 0) / 8); return; } const h0 = q.hp; hurt(g, a, q, K.scale(d, .125), 'R'); trHeal(g, a, Math.max(0, h0 - q.hp) * maxHP(q)); });
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .9; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (tg.kind === 'tank' || tg.kind === 'bruiser' ? .15 : 0) + (a.hp < .5 ? .1 : 0); } },
    });

    // ================= 트린다미어 =================
    //  패시브 전투의 광기(분노 0~100 → 치명타 확률 최대 50%) · Q 피의 갈망(잃은 체력 비례 공격력 · 분노를 소모해 회복) · W 조롱(공격력 감소 · 등 돌린 적 둔화)
    //  E 회전 베기(돌진 · 치명타 평타마다 쿨 감소) · R 불사의 분노(5초 동안 죽지 않음 · 분노 · 행동 불가 중에도 — 죽을 피해를 받으면 즉시)
    const fury = (a: MatchPlayer) => (a.k3 ? a.k3.res : 0) || 0;
    const tryR = { buff: 'nodie', v: 1, dur: 5 };
    K.def('Tryndamere', {
      resMax: 100,
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const A = ctx.A, c = A.crit, ex = .5 * fury(a) / 100, k = K.st(a);
          if (!ctx.crit && ex > 0 && g.r() < ex / Math.max(.01, 1 - c)) { ctx.crit = true; ctx.r.p += A.ad * A.critX; }
          // Q 패시브: 공격력 5~25 + 잃은 체력 1%당 0.15~0.55 (최대 20~80)
          const qa = Math.min(by(a, 'Q', [20, 35, 50, 65, 80])!, by(a, 'Q', [5, 10, 15, 20, 25])! + (1 - a.hp) * 100 * by(a, 'Q', [.15, .25, .35, .45, .55])!);
          ctx.r.p += qa * (ctx.crit ? 1 + A.critX : 1);
          k.res = Math.min(100, k.res + (ctx.crit ? 10 : 5)); k.furyT = K.t(g);
          if (ctx.crit) a.cd2.E = Math.max(K.t(g), (a.cd2.E || 0) - 1.5);   // E: 챔피언에게 치명타면 1.5초
        },
        kill(g: Game, a: MatchPlayer) { const k = K.st(a); k.res = Math.min(100, k.res + 10); },
        tick(g: Game, a: MatchPlayer) { const k = K.st(a), t = K.t(g); if (t - (k.furyT || 0) > 8) k.res = Math.max(0, k.res - 5); },
        // R은 행동 불가 중에도 쓸 수 있다: 준비돼 있으면 죽을 피해를 받는 순간 켠다
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) {
          const t = K.t(g); if (!src || ctx.fr < v.hp + (Sim.V35 && v.sh && v.sh.until > g.t ? v.sh.v : 0) || K.is(v, 'nodie', t) || v.lvl < 6 || (v.cd2.R || 0) > t) return;
          const sk = Sim3.kit(v).find((s: any) => s.key === 'R'); if (!sk) return;
          v.cd2.R = t + K.cdOf(v, sk); v.ultAt = Math.ceil(v.cd2.R); K.add(g, v, 'nodie', 1, 5, v, { id: 'trynR' }); const k = K.st(v); k.res = Math.min(100, k.res + by(v, 'R', [50, 75, 100]));
          ctx.fr = Math.max(0, v.hp - .01);
          (g.sk ||= []).push({ t: g.t, i: g.pl.indexOf(v), key: 'R', kind: sk.kind, shape: sk.shape, cc: sk.cc, name: sk.name, icon: sk.icon, form: '', fx: sk.fx, from: [...v.pos], to: [...v.pos], hit: [], miss: [], ally: [], big: false, far: false });
          if (Sim3.H.skill.length) { const c2 = { s: sk, hits: [], f: fOf(g, v) }; for (const fn of Sim3.H.skill) fn(g, v, null, c2); }
        },
      },
      // Q 활성: 분노를 모두 써서 회복 (불사의 분노가 끝나 갈 때 · 위험할 때)
      Q: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) { const a = c.a, k = K.st(a), A = K.stat(a), n = fury(a); Sim3.heal(g, a, by(a, 'Q', [30, 40, 50, 60, 70])! + .3 * A.ap + n * (by(a, 'Q', [.5, .95, 1.4, 1.85, 2.3])! + .012 * A.ap)); k.res = 0; } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const t = K.t(g), r = K.live(a, t).find((x: any) => x.type === 'nodie'), n = fury(a);
          if (r) return r.until - t < .6 && n > 20 ? { v: .5, tg: a, to: [...a.pos] } : null;
          return a.hp < .45 && n >= 40 && ((a.cd2.R || 0) > t + 3 || n >= 80) ? { v: .35, tg: a, to: [...a.pos] } : null;
        } },
      // W: 주변 적 챔피언 공격력 감소 4초 · 등을 돌린(도망 · 다른 쪽을 향한) 적은 둔화
      W: { shape: 'self', rad: 850, hit: 'sure',
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'adF', -by(c.a, 'W', [20, 35, 50, 65, 80])!, 4, c.a, { id: 'trynW' }); if (q.fled || (q.hitTo && q.hitTo !== c.a)) K.add(g, q, 'ms', -by(c.a, 'W', [.3, .375, .45, .525, .6])!, 4, c.a, { id: 'trynWs' }); } }],
        bonus(g: Game, a: any, tg: any, hits: any) { return hits.filter((q: any) => q.kind === 'adc' || q.kind === 'bruiser' || q.kind === 'dive').length * .08 + (hits.some((q: any) => q.fled) ? .1 : 0); } },
      // E: 지점으로 돌진하며 피해 · 분노 (챔피언 5)
      E: { shape: 'circle', r: 660, rad: 225, hit: 'sure', use: ['escape', 'always'],
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return D(tg, a) <= 660 / 150 + 1.5 ? foes.filter((q: MatchPlayer) => Sim3.seg(a.pos, tg.pos, q.pos) < 225 / 150 + .5) : []; },
        self: [{ dash: 'target', d: 4.4, gap: -.5 }],
        fx: [{ dmg: 'E' }, { call(g: Game, c: any) { const k = K.st(c.a); k.res = Math.min(100, k.res + 5); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return D(tg, a) > a.rng ? .1 : -.05; } },
      R: { shape: 'self', kind: 'self', hit: 'sure', fx: [], use: ['save'], saveHp: .25,
        self: [tryR, { call(g: Game, c: any) { const k = K.st(c.a); k.res = Math.min(100, k.res + by(c.a, 'R', [50, 75, 100])); } }] },
    });

    // ================= 트위스티드 페이트 =================
    //  패시브 속임수 주사위(처치 시 골드 — 경기 엔진 밖) · Q 와일드 카드 · W 카드 뽑기(골드 기절 · 레드 범위 둔화 · 블루 마나)
    //  E 속임수 카드(공속 + 4번째 평타 추가 피해) · R 운명(전장 합류 궁 — 싸움 밖)
    const card = (key: string, fx: any) => ({ shape: 'self', kind: 'self', hit: 'sure', fx: [], ct: .25,
      self: [{ next: { n: 1, dur: 6, fx } }, { call: (g: Game, c: any) => atkReset(c.a) }] });
    K.def('TwistedFate', {
      dm: {
        Wb: { t: 'm', b: [40, 60, 80, 100, 120], r: [[[100, 100, 100, 100, 100], 'ad'], [[100, 100, 100, 100, 100], 'ap']] },
        Wr: { t: 'm', b: [30, 45, 60, 75, 90], r: [[[100, 100, 100, 100, 100], 'ad'], [[70, 70, 70, 70, 70], 'ap']] },
        Wg: { t: 'm', b: [15, 22.5, 30, 37.5, 45], r: [[[100, 100, 100, 100, 100], 'ad'], [[50, 50, 50, 50, 50], 'ap']] },
      },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          if (ctx.emp === 'W') ctx.r = { p: 0, m: 0, t: 0 };   // 카드가 평타 피해를 대신한다 (카드 피해는 next.fx에서)
          const k = K.st(a); k.deck = (k.deck || 0) + 1;
          if (k.deck >= 4) { k.deck = 0; const d = K.amt(a, 'E', v); if (d) ctx.r.m += d.m || 0; }
        },
        as(a: MatchPlayer, A: any, v: number) { return Math.min(2.5, v * (1 + by(a, 'E', [.15, .25, .35, .45, .55])! * .5)); },
      },
      Q: { shape: 'cone', r: 1450, ang: 56, spd: 1000, fx: [{ dmg: 'Q' }] },
      W: { modes: {
        gold: { ...card('W', [{ call(g: Game, c: any, q: MatchPlayer) { hurt(g, c.a, q, K.amt(c.a, 'Wg', q, 'W'), 'W'); K.add(g, q, 'stun', 1, by(c.a, 'W', [1, 1.25, 1.5, 1.75, 2]), c.a); } }]),
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) { const tg = foes.filter((q: MatchPlayer) => D(q, a) < a.rng + 1.5).sort((x: MatchPlayer, y: MatchPlayer) => (Sim.isCarry(y) ? 1 : 0) - (Sim.isCarry(x) ? 1 : 0) || x.hp - y.hp)[0]; return tg ? { v: .4 + (Sim.isCarry(tg) ? .05 : 0), tg: a, to: [...a.pos] } : null; } },
        red: { ...card('W', [{ call(g: Game, c: any, q: MatchPlayer) { foesNear(g, c.a, q.pos, 200 / 150 + .9).concat([q]).filter((x, i, A) => A.indexOf(x) === i && !x.dead).forEach((v) => { hurt(g, c.a, v, K.amt(c.a, 'Wr', v, 'W'), 'W'); K.add(g, v, 'ms', -by(c.a, 'W', [.3, .35, .4, .45, .5])!, 2.5, c.a, { id: 'tfRed' }); }); } }]),
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const tg = foes.find((q: MatchPlayer) => D(q, a) < a.rng + 1.5 && foes.filter((x: MatchPlayer) => Sim.dist(x.pos, q.pos) < 2.2).length >= 2); return tg ? { v: .45, tg: a, to: [...a.pos] } : null; } },
        blue: { ...card('W', [{ call(g: Game, c: any, q: any) { hurt(g, c.a, q, K.amt(c.a, 'Wb', q, 'W'), 'W'); c.a.mpCur = Math.min(c.a.mpMax || 0, (c.a.mpCur || 0) + by(c.a, 'W', [70, 90, 110, 130, 150])); } }]),
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { return a.mpMax && a.mpCur < a.mpMax * .25 && foes.some((q: MatchPlayer) => D(q, a) < a.rng + 1) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
      } },
      E: { off: 1 },   // 지속 효과뿐 (패시브 hit · as)
      // R 운명: 전장 합류 궁 (운영 엔진이 싸움 밖에서 쓴다 — 모든 적 챔피언 드러냄 → 1.5초 뒤 순간 이동)
      R: { shape: 'self', kind: 'self', hit: 'sure', need: () => false, fx: [], self: [{ buff: 'reveal', v: 1, dur: 8 }] },
    });

    // ================= 트위치 =================
    //  패시브 맹독(평타마다 중첩 최대 6, 초당 고정 피해) · Q 매복(은신 → 풀리면 공속, 맹독 묻은 적 처치 시 초기화) · W 독병(맹독 + 둔화 지대)
    //  E 오염(맹독 중첩 비례 피해) · R 난사(공격력 · 사거리 +300, 평타가 직선 관통)
    const venom = (g: Game, a: any, v: any, n: any = 1) => {
      if (v.dead) return; const s = K.addMark(g, a, v, 'venom', n, 6, 6), A = K.stat(a);
      Sim3.dot(g, a, v, { t: s * (lv(a, [1, 2, 3, 4, 5])! + .03 * A.ap) }, 6, 'twP', 'skill:P');
    };
    // 매복 풀기 (평타 · W · E · 위장 끝): 공속 45~65% 6초. 1초 지연 중에는 평타 · 스킬을 써도 그대로 위장에 들어간다
    const twUnveil = (g: Game, a: any) => { const k = K.st(a); if (k.amb !== 2) return; k.amb = 0; K.clear(a, (x: any) => x.id === 'twCamo' || x.id === 'twQm'); K.add(g, a, 'as', by(a, 'Q', [.45, .5, .55, .6, .65]), 6, a, { id: 'twQ' }); };
    K.def('Twitch', {
      dm: {
        E0: { t: 'p', b: [20, 30, 40, 50, 60], r: [] },
        Es: { t: 'p', b: [15, 20, 25, 30, 35], r: [[[35, 35, 35, 35, 35], 'bad']] },
        Em: { t: 'm', b: [0, 0, 0, 0, 0], r: [[[35, 35, 35, 35, 35], 'ap']] },
      },
      P: {
        init(g: Game, a: any) { K.st(a).rng0 = a.rng; },
        hit(g: Game, a: any, v: any, ctx: any) { twUnveil(g, a); venom(g, a, v); },
        cast(g: Game, a: any, sk: any) { if (sk.key === 'W' || sk.key === 'E') twUnveil(g, a); },
        // R 관통: 대상 뒤 직선의 다른 적에게도 (맞은 수에 따라 100% → 60%)
        after(g: Game, a: any, v: any, ctx: any) {
          const k = K.st(a), t = K.t(g); if (!(k.rUntil > t)) return;
          const end = Sim3.past(a.pos, v.pos, a.rng + 1.5), o = foesNear(g, a, a.pos, a.rng + 2).filter((q) => q !== v && Sim3.seg(a.pos, end, q.pos) < .9);
          o.forEach((q, i) => { Sim3.deal(g, a, q, Sim3.frac(a, q, K.scale(ctx.r, Math.max(.6, 1 - .1 * (i + 1)))) * Sim3.mul(g, a, q), ctx.f, { tag: 'skill:R' }); venom(g, a, q); });
        },
        tick(g: Game, a: any) { const k = K.st(a); if (k.rng0 == null) k.rng0 = a.rng; a.rng = k.rng0 + (k.rUntil > K.t(g) ? 2 : 0); },
        // 맹독 묻은 적 챔피언이 죽으면 Q 초기화
        kill(g: Game, a: any, v: any) { if (K.mark(v, 'venom', a) || (v.dots || []).some((x: any) => x.id === 'twP' && x.a === a)) a.cd2.Q = Math.min(a.cd2.Q || 0, K.t(g)); },
      },
      // Q: 1초 뒤 위장(은신 — 대상 지정 불가) 10~14초 · 이속 10%(적 챔피언 쪽을 향하면 30%). 평타 · W · E로 깨면 공속 45~65% 6초
      Q: { shape: 'self', kind: 'self', hit: 'sure', fx: [], use: ['onFight'], v: .35,
        self: [{ call(g: Game, c: any) { const a = c.a, k = K.st(a), id = (k.ambN = (k.ambN || 0) + 1); k.amb = 1;
          K.later(g, K.t(g) + 1, () => { if (a.dead || k.ambN !== id) return; k.amb = 2; const d = by(a, 'Q', [10, 11, 12, 13, 14]);
            K.add(g, a, 'stealth', 1, d, a, { id: 'twCamo' }); K.add(g, a, 'ms', g.pl.some((q) => q.side !== a.side && !q.dead && D(q, a) < 1000 / 150) ? .3 : .1, d, a, { id: 'twQm' });
            K.later(g, K.t(g) + d, () => { if (k.ambN === id && k.amb === 2) twUnveil(g, a); }); }); } }] },
      W: { shape: 'circle', r: 950, rad: 300, spd: 1400,
        fx: [{ call: (g: Game, c: any, q: any) => venom(g, c.a, q) }, { call(g: Game, c: any, q: any) { K.add(g, q, 'ms', -(by(c.a, 'W', [.3, .35, .4, .45, .5])! + .0006 * K.stat(c.a).ap), 1.2, c.a, { id: 'twW' }); } }],
        after: [{ zone: { rad: 300, dur: 3, every: 1, first: 1, at: 'to', fx: [{ call: (g: Game, c: any, q: any) => venom(g, c.a, q) }, { call(g: Game, c: any, q: any) { K.add(g, q, 'ms', -by(c.a, 'W', [.3, .35, .4, .45, .5])!, 1.1, c.a, { id: 'twW' }); } }] } }],
        bonus(g: Game, a: any, tg: any, hits: any) { return .06 * hits.length; } },
      // E: 맹독이 묻은 주변 적 모두에게 (기본 + 중첩당 물리 · 마법). 중첩을 지우지 않는다
      E: { shape: 'self', rad: 1200, hit: 'sure',
        hits(a: any, to: any, tg: any, foes: any) { return foes.filter((q: any) => D(q, a) < 1200 / 150 + .8 && K.mark(q, 'venom', a)); },
        fx: [{ call(g: Game, c: any, q: any) { const n = K.mark(q, 'venom', c.a), a = c.a, s = K.amt(a, 'Es', q, 'E'), m = K.amt(a, 'Em', q, 'E'), b = K.amt(a, 'E0', q, 'E');
          hurt(g, a, q, { p: (b.p || 0) + n * (s.p || 0), m: n * (m.m || 0) }, 'E', c.f); } }],
        dmgEst(g: Game, a: any, q: any) { const n = K.mark(q, 'venom', a), s = K.amt(a, 'Es', q, 'E') || {}, b = K.amt(a, 'E0', q, 'E') || {}; return Sim3.frac(a, q, { p: (b.p || 0) + n * (s.p || 0), m: n * ((K.amt(a, 'Em', q, 'E') || {}).m || 0) }); },
        when(g: Game, f: any, a: any, foes: any) { return foes.some((q: any) => D(q, a) < 8.8 && (K.mark(q, 'venom', a) >= 6 || (K.mark(q, 'venom', a) >= 3 && q.hp < .3))) ? {} : null; } },
      // R: 6초 동안 공격력 30~60 · 사거리 +300 · 평타 관통
      R: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) { const k = K.st(c.a); k.rUntil = K.t(g) + 6; c.a.rng = (k.rng0 ?? c.a.rng) + 2; K.add(g, c.a, 'adF', by(c.a, 'R', [30, 45, 60]), 6, c.a, { id: 'twR' }); } }],
        when(g: Game, f: any, a: any, foes: any) { const n = foes.filter((q: any) => D(q, a) < a.rng + 3).length; return n && (f.size >= 4 || foes.some((q: any) => q.hp < .6)) ? { v: .4 + n * .06, tg: a, to: [...a.pos] } : null; } },
    });

    // ================= 우디르 =================
    //  궁극기 없이 기본 스킬 4개(R 포함, 1레벨부터) — 쓸 때마다 자세가 바뀌고(전역 1.5초), 자세마다 다음 평타 2번 강화
    //  각성: 자세를 들어간 뒤 5초 안에 같은 스킬을 다시 쓰면 각성 효과 (Q2 · W2 · E2 · R2 — 공용 재사용 대기)
    //  Q 야생의 발톱(공속 · 최대 체력 비례) · W 강철 갑옷(보호막 · 흡혈) · E 불꽃 쇄도(이속 · 다음 평타 기절) · R 날개 폭풍(주변 폭풍 · 둔화)
    const stance = (a: any, s: any) => (K.st(a).form || '') === s;
    const awkReady = (a: any, s: any) => { const k = K.st(a), t = K.t(K.g); return stance(a, s) && t >= (k.awk || 0) && t - (k.stAt || -99) >= .25 && t - (k.stAt || -99) <= 5; };
    const awake = (s: string, o: any) => Object.defineProperty({ shape: 'self', kind: 'self', hit: 'sure', free: 1, cd: 1.5, cdFix: 1, need: (a: any) => awkReady(a, s), ...o }, 'icon', {
      enumerable: true, get() { try { const b = Skills.of('Udyr').find((x: any) => x.key === s); return b && b.icon; } catch (e) { return null; } } });
    // 랭크: 우디르는 궁극기 없이 네 스킬이 모두 6랭크 · 1레벨부터 R. 스킬 레벨 상한 = (레벨 + 1) / 2 (최대 6)
    //  찍는 순서: 1~4레벨 R · Q · W · E 하나씩 → R 먼저, 다음 Q · W · E (폭풍 우디르 정글)
    const UO = ['R', 'Q', 'W', 'E'], URK = {};
    const urank = (a: any, key: any) => {
      const lvl = Math.max(1, Math.min(18, a.lvl || 1)); if (!(URK as Dict)[lvl]) { const r: Dict = { Q: 0, W: 0, E: 0, R: 0 }; for (let L = 1; L <= lvl; L++) { if (L <= 4) { r[UO[L - 1]!]++; continue; } const cap = Math.min(6, Math.ceil(L / 2)), k = UO.find((x) => (r as Dict)[x] < cap); if (k) (r as Dict)[k]++; } (URK as Dict)[lvl] = r; }
      return Math.max(1, (URK as Dict)[lvl][key[0]] || 0);
    };
    const ub = (a: any, key: any, arr: any) => arr[Math.min(arr.length, urank(a, key)) - 1];
    const udyrDmg = (g: Game, a: any, v: any, d: any) => { if (d && !v.dead) K.hurt(g, a, v, d, fOf(g, v), 'skill:P'); };
    K.def('Udyr', {
      rLvl: 1, rFree: 1,
      P: {
        // 자세 전환 · 수련(다음 평타 2번 공속 30%) · 전역 1.5초
        cast(g: Game, a: any, sk: any) {
          const t = K.t(g), k = K.st(a);
          if (sk.key.length === 1) { k.stAt = t; }
          else k.awk = t + L(a, 22, 10);   // 각성 재사용 대기 (추정)
          ['Q', 'W', 'E', 'R'].forEach((x) => { if (x !== sk.key) a.cd2[x] = Math.max(a.cd2[x] || 0, t + 1.5); });
          K.add(g, a, 'as', .3, 4, a, { id: 'udyrMonk' });
        },
        init(g: Game, a: any) { K.st(a).awk = 0; },
        // 발톱 자세 4초: 평타마다 추가 물리 피해
        hit(g: Game, a: any, v: any, ctx: any) { const k = K.st(a), t = K.t(g); if (stance(a, 'Q') && t < (k.qOn || 0)) ctx.r.p += ub(a, 'Q', [5, 11, 17, 23, 29, 35]) + .25 * ctx.A.bonusAD; },
      },
      Q: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ form: 'Q' }, { call(g: Game, c: any) { const a = c.a; K.st(a).qOn = K.t(g) + 4; K.add(g, a, 'as', ub(a, 'Q', [.2, .32, .44, .56, .68, .8]), 4, a, { id: 'udyrQ' }); atkReset(a); } },
          { next: { n: 2, dur: 4, fx: [{ call(g: Game, c: any, q: any) { udyrDmg(g, c.a, q, { p: maxHP(q) * (ub(c.a, 'Q', [.03, .04, .05, .06, .07, .08]) + .0004 * K.stat(c.a).bonusAD) }); } }] } }],
        when(g: Game, f: any, a: any, foes: any) { const n = foes.filter((q: any) => D(q, a) < a.rng + .6).length; return n && !stance(a, 'Q') ? { v: .36 + (n === 1 ? .04 : 0), tg: a, to: [...a.pos] } : null; } },
      Q2: awake('Q', { fx: [],
        self: [{ call(g: Game, c: any) { K.add(g, c.a, 'as', L(c.a, .2, .7), 4, c.a, { id: 'udyrQ2' }); } },
          { next: { n: 2, dur: 4, fx: [{ call(g: Game, c: any, q: any) { const A = K.stat(c.a); [q, ...foesNear(g, c.a, q.pos, 3).filter((x) => x !== q).slice(0, 2)].forEach((v: any, i) => udyrDmg(g, c.a, v, { m: maxHP(v) * (L(c.a, .09, .18) + .00048 * A.ap) * (i ? .5 : 1) })); } }] } }],
        when(g: Game, f: any, a: any, foes: any) { return foes.some((q: any) => D(q, a) < a.rng + .6) ? { v: .5, tg: a, to: [...a.pos] } : null; } }),
      W: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ form: 'W' }, { call(g: Game, c: any) { const a = c.a, A = K.stat(a); Sim3.addShield(g, a, (ub(a, 'W', [45, 60, 75, 90, 105, 120]) + .4 * A.ap) / A.maxHP + ub(a, 'W', [.02, .023, .026, .029, .032, .035]), 4); } },
          { next: { n: 2, dur: 4, fx: [{ call(g: Game, c: any) { const a = c.a, A = K.stat(a); Sim3.heal(g, a, .012 * A.maxHP + .08 * A.ap + A.ad * ub(a, 'W', [.15, .16, .17, .18, .19, .2])); } }] } }],
        when(g: Game, f: any, a: any, foes: any) { const inc = Sim3.incoming(g, a, foes); return inc > 0 && a.hp < .6 && !stance(a, 'W') ? { v: .4 + (1 - a.hp) * .2, tg: a, to: [...a.pos] } : null; } },
      W2: awake('W', { fx: [],
        self: [{ call(g: Game, c: any) { const a = c.a, A = K.stat(a); Sim3.addShield(g, a, (L(a, 20, 150) + .6 * A.ap) / A.maxHP + .03, 4); for (let i = 1; i <= 4; i++) K.later(g, K.t(g) + i, () => { if (!a.dead) Sim3.heal(g, a, A.maxHP * L(a, .0125, .025)); }); } },
          { next: { n: 2, dur: 4, fx: [{ call(g: Game, c: any) { const a = c.a, A = K.stat(a); Sim3.heal(g, a, .024 * A.maxHP + .16 * A.ap + A.ad * ub(a, 'W', [.3, .32, .34, .36, .38, .4])); } }] } }],
        when(g: Game, f: any, a: any, foes: any) { return Sim3.incoming(g, a, foes) > 0 && a.hp < .7 ? { v: .5, tg: a, to: [...a.pos] } : null; } }),
      // E: 이속(4초) · 다음 평타가 덮쳐 0.75초 기절 (같은 대상은 6초에 한 번)
      E: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ form: 'E' }, { call(g: Game, c: any) { K.add(g, c.a, 'ms', ub(c.a, 'E', [.25, .31, .37, .43, .49, .55]), 4, c.a, { id: 'udyrE' }); atkReset(c.a); } },
          { next: { n: 1, dur: 4, fx: [{ if: (g: Game, c: any, q: any) => !K.mark(q, 'udyrE', c.a), cc: 'stun', dur: .75 }, { mark: 'udyrE', n: 1, dur: 6 }] } }],
        when(g: Game, f: any, a: any, foes: any) { const n = nearest(a, foes); if (!n || K.mark(n, 'udyrE', a)) return null; const d = D(n, a); return d < 7 && (d > a.rng + .3 || g.t - (f.t0 || g.t) < 1.5) && !stance(a, 'E') ? { v: .45, tg: a, to: [...a.pos] } : null; } },
      E2: awake('E', { fx: [], self: [{ buff: 'unstop', v: 1, dur: 1.5 }, { call(g: Game, c: any) { K.add(g, c.a, 'ms', L(c.a, .3, .4), 2, c.a, { id: 'udyrE2' }); } }],
        when(g: Game, f: any, a: any, foes: any) { const cc = foes.some((q: any) => D(q, a) < 5 && (q.kind === 'tank' || q.kind === 'mage')); return cc || a.hp < .5 ? { v: .45, tg: a, to: [...a.pos] } : null; } }),
      // R 날개 폭풍: 4초 주변 폭풍(0.5초마다 피해 + 둔화) · 다음 평타 2번 주변 마법 피해
      R: { shape: 'self', rad: 370, kind: 'self', hit: 'sure', fx: [], dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, { m: ub(a, 'R', [80, 144, 208, 272, 336, 400]) + 1.4 * K.stat(a).ap }) * .7; },
        self: [{ form: 'R' }, { call(g: Game, c: any) { const a = c.a; K.st(a).storm = K.t(g) + 4; pulse(g, .5, 4, () => { if (a.dead) return; foesNear(g, a, a.pos, 370 / 150 + .8).forEach((q) => { udyrDmg(g, a, q, { m: ub(a, 'R', [10, 18, 26, 34, 42, 50]) + .175 * K.stat(a).ap }); K.add(g, q, 'ms', -ub(a, 'R', [.15, .18, .21, .24, .27, .3]), .6, a, { id: 'udyrR' }); }); }); } },
          { next: { n: 2, dur: 4, fx: [{ call(g: Game, c: any, q: any) { foesNear(g, c.a, q.pos, 2.5).forEach((v) => udyrDmg(g, c.a, v, { m: L(c.a, 10, 40) + .35 * K.stat(c.a).ap })); } }] } }],
        when(g: Game, f: any, a: any, foes: any) { const n = foes.filter((q: any) => D(q, a) < 370 / 150 + .8).length; return n && !stance(a, 'R') ? { v: .34 + n * .05, tg: a, to: [...a.pos] } : null; } },
      R2: awake('R', { fx: [],
        // 각성 폭풍: 스스로 움직이며 마지막 대상을 따라간다 (최대 체력 비례 추가 · 둔화 +5%)
        self: [{ call(g: Game, c: any) { const a = c.a, tg = c.tg; let at = tg ? [...tg.pos] : [...a.pos]; pulse(g, .5, 4, () => {
          if (a.dead) return; if (tg && !tg.dead && tg.side !== a.side) { const d = Sim.dist(at, tg.pos); if (d > .1) { const s = Math.min(d, 1); at = [at[0] + (tg.pos[0] - at[0]) / d * s, at[1] + (tg.pos[1] - at[1]) / d * s]; } }
          const A = K.stat(a); foesNear(g, a, at, 370 / 150 + .8).forEach((q) => { udyrDmg(g, a, q, { m: ub(a, 'R', [10, 18, 26, 34, 42, 50]) + .175 * A.ap + maxHP(q) * (L(a, .01, .0175) + .0000437 * A.ap) }); K.add(g, q, 'ms', -(ub(a, 'R', [.15, .18, .21, .24, .27, .3]) + .05), .6, a, { id: 'udyrR' }); }); }); } }],
        when(g: Game, f: any, a: any, foes: any) { const tg = foes.filter((q: any) => D(q, a) < 4).sort((x: any, y: any) => x.hp - y.hp)[0]; return tg ? { v: .5, tg, to: [...tg.pos] } : null; } }),
    });

    // ================= 우르곳 =================
    //  패시브 반향의 불꽃(다리 산탄 — 평타가 원뿔 물리 피해 + 최대 체력 비례, 다리마다 재사용 대기) · Q 부식성 폭탄 · W 정화(4초 기관총 · 표식 대상 우선)
    //  E 경멸(보호막 + 돌진, 챔피언에 닿으면 기절 + 등 뒤로 던짐) · R 죽음을 초월한 공포(4초 사슬 → 25% 아래면 끌어와 처형 · 주변 공포)
    const purge = (g: Game, a: MatchPlayer, q: MatchPlayer) => { const k = K.st(a); k.pm = { q, until: K.t(g) + 5 }; };
    // 다리 6개는 방향이 고정(맵 기준 60도씩)이고 다리마다 재사용 대기 30~2.5초. 대상이 있는 방향의 다리가 쉬고 있으면 쏜다
    //  → 같은 자리에서 같은 적만 치면 한 다리만 돌고, 움직이며(상대를 돌며) 치면 여러 다리가 번갈아 쏜다
    const legOf = (a: MatchPlayer, v: MatchPlayer) => { const an = DMath.atan2(v.pos[1] - a.pos[1], v.pos[0] - a.pos[0]); return ((Math.floor((an + Math.PI) / (Math.PI / 3)) % 6) + 6) % 6; };
    const leg = (g: Game, a: MatchPlayer, v: MatchPlayer) => {
      const k = K.st(a), t = K.t(g), i = legOf(a, v), cd = (k.legs ||= [0, 0, 0, 0, 0, 0]); if (t < cd[i] - 1e-6 || v.dead) return;
      cd[i] = t + L(a, 30, 2.5);
      const A = K.stat(a); [v, ...foesNear(g, a, v.pos, 1.6).filter((x) => x !== v)].forEach((q: MatchPlayer) => K.hurt(g, a, q, { p: A.ad * L(a, .4, 1) + maxHP(q) * L(a, .02, .06) }, fOf(g, q), 'skill:P'));
    };
    K.def('Urgot', {
      P: { hit(g: Game, a: MatchPlayer, v: MatchPlayer) { leg(g, a, v); } },
      Q: { shape: 'circle', r: 800, rad: 210, hit: 'sure', land: .55,
        fx: [{ dmg: 'Q' }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -by(c.a, 'Q', [.45, .5, .55, .6, .65])!, 1.25, c.a, { id: 'urQ' }); purge(g, c.a, q); } }] },
      // W: 4초 동안 초당 3발 (표식 대상 우선) · 다리 산탄도 터진다 (적중 효과 50%)
      W: { shape: 'self', rad: 490, kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) { const a = c.a; pulse(g, .25, 4, () => {
            const k = K.st(a), t = K.t(g), R = 490 / 150 + .9, L0 = foesNear(g, a, a.pos, R); if (!L0.length || a.dead || !K.canAct(a, t, 'atk')) return;
            const tg = k.pm && k.pm.until > t && L0.includes(k.pm.q) ? k.pm.q : L0.sort((x, y) => D(x, a) - D(y, a))[0];
            if (k.pm && k.pm.q === tg) k.pm.until = t + 5;
            K.hurt(g, a, tg, K.scale(K.amt(a, 'W', tg), .75), fOf(g, tg), 'skill:W', { auto: true }); leg(g, a, tg); }); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { return foes.some((q: MatchPlayer) => D(q, a) < 490 / 150 + .9) ? { v: .4, tg: a, to: [...a.pos] } : null; } },
      E: { shape: 'target', r: 475, hit: 'sure', ct: .45, kind: 'dash',
        self: [{ shield: { b: [55, 75, 95, 115, 135], r: [[[135, 135, 135, 135, 135], 'bad'], [[13.5, 13.5, 13.5, 13.5, 13.5], 'bhp']] }, dur: 4 }, { dash: 'target', gap: .5 }],
        fx: [{ dmg: 'E' }, { cc: 'stun', dur: 1.5 }, { move: 'over', delay: .25 }, { call: (g: Game, c: any, q: MatchPlayer) => purge(g, c.a, q) }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return Sim.isCarry(tg) ? .1 : 0; } },
      // R: 첫 챔피언에 박혀 4초 (잃은 체력만큼 둔화 최대 75%). 25% 아래면(또는 끝날 때 25% 아래면) 끌어와 1.5초 뒤 처형 + 주변 공포 1.5초
      R: { shape: 'line', r: 2500, w: 160, spd: 3200, stop: 1, ct: .4,
        fx: [{ dmg: 'R' }, { call(g: Game, c: any, q: MatchPlayer) {
          const a = c.a, t0 = K.t(g); purge(g, a, q);
          const slow = () => K.add(g, q, 'ms', -.75 * (1 - q.hp), .3, a, { id: 'urR' });
          const mercy = () => {
            K.add(g, q, 'suppress', 1, 1.5, a); K.add(g, q, 'untarget', 1, 1.5, a, { id: 'urRu' }); K.push(g, a, q, { dir: 'toward', d: Math.max(0, D(q, a) - 1) }, c);
            K.later(g, K.t(g) + 1.5, () => { if (q.dead || a.dead) return; Sim3.deal(g, a, q, q.hp + .01, fOf(g, q), { tag: 'skill:R' }); if (q.dead) foesNear(g, a, a.pos, 4).forEach((x) => { K.add(g, x, 'fear', 1, 1.5, a); K.add(g, x, 'ms', -.75, 1.5, a, { id: 'urRf' }); }); });
          };
          const chk = (i: number) => { if (q.dead || a.dead) return; if (q.hp < .25) return mercy(); slow(); if (i < 16) K.later(g, t0 + (i + 1) * .25, () => chk(i + 1)); };
          chk(0);
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { const fr = Sim3.frac(a, q, K.amt(a, 'R', q)); return q.hp - fr < .25 ? q.hp : fr; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return tg.hp < .45 ? .2 : -.1; } },
    });

    // ================= 바루스 =================
    //  패시브 살아있는 복수(처치 관여 시 공속) · W 역병 화살통(평타 추가 피해 + 역병 중첩 3, 스킬이 터뜨림 — 중첩당 최대 체력 비례 + 기본 스킬 쿨 13%)
    //  W 활성(다음 Q가 잃은 체력 비례 추가) · Q 꿰뚫는 화살(충전 — 짧게/길게) · E 퍼붓는 화살(둔화 · 치유 감소 지대) · R 부패의 사슬(속박 + 퍼짐)
    const blight = (g: Game, a: MatchPlayer, q: MatchPlayer, boost: number = 1) => {
      const n = K.mark(q, 'blight', a); if (!n || q.dead) return; K.takeMark(q, 'blight', a);
      hurt(g, a, q, K.scale(K.amt(a, 'Wb', q, 'W'), n * boost), 'W');
      const t = K.t(g); ['Q', 'E'].forEach((k) => { const sk = Sim3.kit(a).find((s: any) => s.key === k); if (sk && (a.cd2[k] || 0) > t) a.cd2[k] = Math.max(t, a.cd2[k] - K.cdOf(a, sk) * .13 * n * boost); });
    };
    const varQ = (x: number, ch: number) => [{ dmg: 'Q', x, xf: (g: Game, c: any, q: MatchPlayer) => Math.max(.33, 1 - .15 * Math.max(0, c.hits.indexOf(q))) },
      { call(g: Game, c: any, q: MatchPlayer) { const k = K.st(c.a); if (k.wOn > K.t(g)) hurt(g, c.a, q, K.scale(K.amt(c.a, 'Wq', q, 'W'), 1 + .5 * ch), 'W'); blight(g, c.a, q, 1 + .5 * ch); } }];
    const varR = (g: Game, a: MatchPlayer, q: MatchPlayer, seen: any) => {   // 감염: 피해 + 2초 속박 + 1.5초에 걸쳐 역병 3중첩 → 2초 안에 주변(약 600)을 떠나지 않은 적에게 퍼짐
      seen.add(q); hurt(g, a, q, K.amt(a, 'R', q), 'R'); K.add(g, q, 'root', 1, 2, a);
      [.5, 1, 1.5].forEach((d) => K.later(g, K.t(g) + d, () => { if (!q.dead) K.addMark(g, a, q, 'blight', 1, 3, 6); }));
      K.later(g, K.t(g) + 2, () => { const nx = foesNear(g, a, q.pos, 600 / 150 + .6).filter((x) => !seen.has(x)).sort((x, y) => Sim.dist(x.pos, q.pos) - Sim.dist(y.pos, q.pos))[0]; if (nx) varR(g, a, nx, seen); });
    };
    K.def('Varus', {
      dm: {
        Wb: { t: 'm', b: [0, 0, 0, 0, 0], r: [[[3, 3.5, 4, 4.5, 5], 'tmax', { ap: 1.5 }]] },   // 역병 중첩당
        Wq: { t: 'm', b: [0, 0, 0, 0, 0], r: [[[6, 8, 10, 12, 14], 'tmiss']] },               // W 활성: 잃은 체력 비례
      },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { ctx.r.m += by(a, 'W', [6, 12, 18, 24, 30])! + .35 * ctx.A.ap; K.addMark(g, a, v, 'blight', 1, 3, 6); },
        kill(g: Game, a: MatchPlayer) { K.add(g, a, 'as', .5, lv(a, [5, 7, 9, 11]), a, { id: 'varP' }); K.add(g, a, 'adF', 12, lv(a, [5, 7, 9, 11]), a, { id: 'varPad' }); K.add(g, a, 'asUncap', 1, lv(a, [5, 7, 9, 11]), a, { id: 'varPc' }); },
      },
      // Q 충전: 데이터는 최소 · 최대의 가운데 값 → 짧게 0.8배(사거리 925) · 길게 1.2배(사거리 1625, 역병 터짐 1.5배)
      Q: { modes: {
        tap: { shape: 'line', r: 925, w: 140, spd: 1900, ct: .25, fx: varQ(.8, 0) },
        full: { shape: 'line', r: 1625, w: 140, spd: 1900, ct: 1.25, fx: varQ(1.2, 1),
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return D(tg, a) > 925 / 150 + 1 ? .1 : -.02; } },
      } },
      W: { shape: 'self', kind: 'self', hit: 'sure', fx: [], self: [{ call(g: Game, c: any) { K.st(c.a).wOn = K.t(g) + 5.5; } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const t = K.t(g); return (a.cd2.Q || 0) <= t && foes.some((q: MatchPlayer) => D(q, a) < 1500 / 150 && q.hp < .7) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
      E: { shape: 'circle', r: 925, rad: 300, hit: 'sure', land: .5,
        fx: [{ dmg: 'E' }, { call: (g: Game, c: any, q: MatchPlayer) => blight(g, c.a, q) }],
        after: [{ zone: { rad: 300, dur: 4, every: .5, at: 'to', fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -by(c.a, 'E', [.3, .35, .4, .45, .5])!, 1.1, c.a, { id: 'varE' }); q.gw = { v: .4, until: g.t + 1.1 }; } }] } }] },
      R: { shape: 'line', r: 1300, w: 240, spd: 1500, stop: 1,
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { varR(g, c.a, q, new Set()); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) + Sim3.frac(a, q, K.amt(a, 'Wb', q, 'W')) * 3; },
        mark(g: Game, a: MatchPlayer, hits: MatchPlayer[]) { return .1 * hits.length; } },
    });

    // ================= 베인 =================
    //  패시브 어둠 사냥꾼(적을 향하면 이속) · Q 구르기(짧은 이동 + 다음 평타 강화 · R 중 1초 은신 · 쿨 감소) · W 은화살(같은 대상 3번째마다 최대 체력 비례 고정 피해)
    //  E 선고(밀쳐 내기 — 벽에 박으면 기절 + 추가 피해) · R 결전의 시간(공격력 · 은신 구르기)
    const finalHour = (g: Game, a: MatchPlayer) => K.is(a, 'vayR', K.t(g));
    const silver = (g: Game, a: MatchPlayer, v: MatchPlayer) => {
      const k = K.st(a); if (k.svT && k.svT !== v) K.takeMark(k.svT, 'silver', a); k.svT = v;
      const n = K.addMark(g, a, v, 'silver', 1, 3, 3.5); if (n < 3) return 0; K.takeMark(v, 'silver', a);
      return Math.max(by(a, 'W', [50, 65, 80, 95, 110])!, maxHP(v) * by(a, 'W', [.06, .07, .08, .09, .1])!);
    };
    K.def('Vayne', {
      P: {
        tick(g: Game, a: MatchPlayer) { if (inFight(g, a)) K.add(g, a, 'ms', finalHour(g, a) ? .25 : .08, 1.2, a, { id: 'vayP' }); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { ctx.r.t += silver(g, a, v); },
      },
      // Q: 붙은 근접이 있으면 반대쪽으로, 아니면 옆으로 (사거리 유지) · 다음 평타 +75~115% AD
      Q: { shape: 'self', kind: 'self', hit: 'sure', fx: [], cdFix: 0,
        cd(a: MatchPlayer, r: number) { const b = [4, 3.5, 3, 2.5, 2][r - 1]; return K.g && K.is(a, 'vayR', K.t(K.g)) ? b! * (1 - by(a, 'R', [.3, .4, .5])!) : b; },
        self: [{ call(g: Game, c: any) {
          const a = c.a, foes = c.foes || [], m = foes.filter((q: MatchPlayer) => !q.dead && q.rng < 5 && D(q, a) < 3).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0];
          if (m) { const dx = a.pos[0] - m.pos[0], dy = a.pos[1] - m.pos[1], Lh = DMath.hypot(dx, dy) || 1; Sim3.move(g, a, Sim.clampP([a.pos[0] + dx / Lh * 2, a.pos[1] + dy / Lh * 2])); }
          else if (c.tg && c.tg.side !== a.side) { const d = D(c.tg, a); if (d > a.rng) Sim3.moveToward(g, a, c.tg.pos, Math.min(2, d - a.rng + .3)); }
          if (finalHour(g, a)) K.add(g, a, 'stealth', 1, 1, a, { id: 'vayQs' });
          atkReset(a);
        } }, { next: { n: 1, dur: 3, add: 'Q' } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const tg = foes.filter((q: MatchPlayer) => D(q, a) < a.rng + 2).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0]; return tg ? { v: .32 + (foes.some((q: MatchPlayer) => q.rng < 5 && D(q, a) < 3) ? .1 : 0), tg, to: [...tg.pos] } : null; } },
      W: { off: 1 },   // 지속 효과뿐 (패시브 hit)
      // E: 기본 피해(데이터 합계의 40%) + 밀쳐 내기 475 → 벽이면 기절 1.5초 + 나머지 60%
      E: { shape: 'target', r: 550, spd: 2200, hit: 'sure',
        fx: [{ dmg: 'E', x: .4 }, { call(g: Game, c: any, q: MatchPlayer) { const t = silver(g, c.a, q); if (t) hurt(g, c.a, q, { t }, 'W'); } },
          { move: 'away', d: 475 / 150, wall: [{ cc: 'stun', dur: 1.5 }, { dmg: 'E', x: .6 }] }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { const dx = tg.pos[0] - a.pos[0], dy = tg.pos[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1; for (const k of [.5, 1, 1.5, 2, 2.5, 3.2]) if (K.blocked(g, [tg.pos[0] + dx / Lh * k, tg.pos[1] + dy / Lh * k])) return .45; return (tg.rng < 5 && D(tg, a) < 2.5) ? .15 : -.08; } },
      R: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) { const d = by(c.a, 'R', [8, 10, 12]); K.add(g, c.a, 'vayR', 1, d, c.a, { id: 'vayR' }); K.add(g, c.a, 'adF', by(c.a, 'R', [35, 50, 65]), d, c.a, { id: 'vayRad' }); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < a.rng + 3).length; return n && (f.size >= 4 || foes.some((q: MatchPlayer) => q.hp < .6 && D(q, a) < a.rng + 2)) ? { v: .45 + n * .05, tg: a, to: [...a.pos] } : null; } },
    });

    // ================= 베이가 =================
    //  패시브 위대한 힘(스킬로 맞힌 적 챔피언 +1 · 처치 관여 +5 · Q 막타 → 주문력) · Q 사악한 일격(앞의 둘) · W 암흑 물질(1.2초 뒤)
    //  E 사건의 지평선(테두리에 닿으면 기절) · R 태초의 폭발(잃은 체력 비례 최대 2배)
    K.def('Veigar', {
      P: {
        init(g: Game, a: MatchPlayer) { const k = K.st(a); k.cs0 = a.cs || 0; k.qf0 = (a.farmN || {}).Q || 0; },
        // Q 막타: 웨이브 정리에 쓴 Q(엔진 farmN.Q)마다 그사이 늘어난 CS만큼, 최대 2 (Q는 앞의 둘까지 맞힌다)
        //  엔진 한계: 웨이브 미니언이 하나하나 있지 않아 Q로 잡은 수는 이렇게 센다 · 대포 미니언 3배는 뺌
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), q = (a.farmN || {}).Q || 0;
          if (q > (k.qf0 || 0)) { const cs = a.cs || 0, n = Math.min(2 * (q - (k.qf0 || 0)), Math.max(0, cs - (k.cs0 || 0))); k.qAcc = (k.qAcc || 0) + n; k.qf0 = q; k.cs0 = cs; const w = Math.floor(k.qAcc); if (w) { k.qAcc -= w; K.addStk(g, a, 'evil', w); } }
          const s = K.stk(a, 'evil'); if (s) K.add(g, a, 'apF', s, 2, a, { id: 'veiP' });
        },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { const n = hits.length; if (n) { K.addStk(g, a, 'evil', n); K.add(g, a, 'apF', K.stk(a, 'evil'), 2, a, { id: 'veiP' }); } },
        kill(g: Game, a: MatchPlayer) { K.addStk(g, a, 'evil', 5); },
      },
      Q: { shape: 'line', r: 1050, w: 140, spd: 2200,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const sk = Sim3.kit(a).find((s: any) => s.key === 'Q'); return Skills.hits(a, { ...sk, kind: 'atk' }, sk.fx, to, tg, foes, Sim3.seg).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a)).slice(0, 2); },
        fx: [{ dmg: 'Q' }] },
      // W: 쿨은 중첩 50개마다 10% 감소 (최대 50%)
      W: { shape: 'circle', r: 950, rad: 240, land: 1.25, cd(a: MatchPlayer) { return (CStats.cd(a, 'W') || 8) * (1 - Math.min(.5, Math.floor(K.stk(a, 'evil') / 50) * .1)); }, fx: [{ dmg: 'W' }] },
      // E: 0.5초 뒤 우리 쪽 반경으로 우리 · 대상 사이에 감옥 — 테두리에 걸린 적 · 안에서 나가려는 적 기절 (3초, 대상마다 한 번)
      E: { shape: 'circle', r: 725, rad: 411, hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) {
          const a = c.a, at = [...c.to], R = 411 / 150, done = new Set(), ins = new Set();
          pulse(g, .25, 3, (i: number) => {
            g.pl.filter((q) => q.side !== a.side && !q.dead && !done.has(q)).forEach((q) => { const d = Sim.dist(q.pos, at), edge = Math.abs(d - R) < .7;
              if ((i === 1 && edge) || (i > 1 && ins.has(q) && d > R - .3)) { done.add(q); K.add(g, q, 'stun', 1, by(a, 'E', [1.5, 1.75, 2, 2.25, 2.5]), a); } else if (d < R - .3) ins.add(q); });
          }, K.t(g) + .25);
        } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const R = 411 / 150, tg = foes.filter((q: MatchPlayer) => D(q, a) < 725 / 150 + R).sort((x: MatchPlayer, y: MatchPlayer) => (Sim.isCarry(y) ? 1 : 0) - (Sim.isCarry(x) ? 1 : 0) || D(x, a) - D(y, a))[0]; if (!tg) return null;
          const d = D(tg, a), dx = (a.pos[0] - tg.pos[0]) / (d || 1), dy = (a.pos[1] - tg.pos[1]) / (d || 1), to = d > R ? [tg.pos[0] + dx * R, tg.pos[1] + dy * R] : [tg.pos[0] - dx * R * .7, tg.pos[1] - dy * R * .7];
          return part({ v: .4 + (Sim.isCarry(tg) ? .1 : 0), tg, to, hits: [] });
        } },
      // R: 데이터는 최소 · 최대 가운데 값(1.5배) → 잃은 체력 0% 1배 ~ 66.7% 이상 2배
      R: { shape: 'target', r: 650, hit: 'sure', fx: [{ dmg: 'R', xf: (g: Game, c: any, q: MatchPlayer) => (1 + Math.min(1, (1 - q.hp) / .667)) / 1.5 }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * ((1 + Math.min(1, (1 - q.hp) / .667)) / 1.5 - 1); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (Sim.isCarry(tg) ? .15 : 0) + (tg.hp < .5 ? .15 : 0); } },
    });

    // ================= 벨코즈 =================
    //  패시브 유기체 분해(스킬 적중 중첩 3 → 고정 피해, 연구 표식) · Q 플라즈마 분열(둔화) · W 공허의 균열(충전 2 · 두 번 피해)
    //  E 지각 붕괴(띄움) · R 생체 분해 광선(2.6초 채널 · 연구된 적은 고정 피해)
    const deco = (g: Game, a: MatchPlayer, q: MatchPlayer) => {
      if (q.dead) return; const n = K.addMark(g, a, q, 'deco', 1, 3, 7); if (n < 3) return;
      K.takeMark(q, 'deco', a); K.addMark(g, a, q, 'research', 1, 1, 7); hurt(g, a, q, { t: L(a, 35, 180) + .6 * K.stat(a).ap }, 'P');
    };
    const dec = { call: (g: Game, c: any, q: MatchPlayer) => deco(g, c.a, q) };
    K.def('Velkoz', {
      P: { hit(g: Game, a: MatchPlayer, v: MatchPlayer) { const m = v.k3 && v.k3.mk['deco:' + a.c + a.side]; if (m) m.until = K.t(g) + 7; } },
      Q: { shape: 'line', r: 1050, w: 100, spd: 1300, stop: 1,
        fx: [{ dmg: 'Q' }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -.45, by(c.a, 'Q', [1, 1.4, 1.8, 2.2, 2.6]), c.a, { id: 'vkQ' }); } }, dec] },
      W: { shape: 'line', r: 1050, w: 175, spd: 1700, hit: 'sure', ammo: { n: 2, re: [19, 17, 15, 13, 11] }, gapA: .5,
        fx: [{ dmg: 'W', x: .4, delay: .25 }, { delay: .25, call: (g: Game, c: any, q: MatchPlayer) => deco(g, c.a, q) }, { dmg: 'W', x: .6, delay: 1, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 1050 / 150 + 1 }, { delay: 1, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 1050 / 150 + 1, call: (g: Game, c: any, q: MatchPlayer) => deco(g, c.a, q) }] },
      E: { shape: 'circle', r: 800, rad: 225, hit: 'sure', land: .4,
        fx: [{ dmg: 'E' }, { cc: 'knockup', dur: .75 }, dec] },
      // R: 0.2초마다 데이터 합계의 1/13 (엔진은 0.25초 → 2.6초 동안 약 10번 → 1/10.4) · 0.7초마다 분해 중첩 · 연구된 적은 고정 피해
      R: { shape: 'line', r: 1575, w: 175, hit: 'sure', chan: 2.6, ct: .2,
        fx: [{ slow: .2, dur: 1 }],
        tick: [{ call(g: Game, c: any, q: MatchPlayer) {
          const a = c.a, d = K.scale(K.amt(a, 'R', q), 1 / 10.4); if (!d) return;
          hurt(g, a, q, K.mark(q, 'research', a) ? { t: (d.m || 0) + (d.p || 0) } : d, 'R', c.f); K.add(g, q, 'ms', -.2, 1, a, { id: 'vkR' });
          const k = K.st(a), id = g.pl.indexOf(q), t = K.t(g); k.rDec ||= {}; if (t - (k.rDec[id] ?? -9) >= .7) { k.rDec[id] = t; deco(g, a, q); }
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .7; } },
    });

    // ================= 벡스 =================
    //  패시브 파멸(주기적으로 다음 기본 스킬이 공포 + 둔화) · 우울(돌진한 적에게 표식 → 평타 · 스킬이 터뜨려 추가 피해 + 파멸 쿨 25% 반환)
    //  Q 미스트랄 볼트 · W 개인 공간(주변 피해 + 보호막) · E 다가오는 어둠(둔화 + 우울) · R 그림자 쇄도(표식 → 다시 쓰면 돌진 · 처치 관여 시 초기화)
    const gloomPop = (g: Game, a: any, q: any) => { if (!K.mark(q, 'gloom', a) || q.dead) return; K.takeMark(q, 'gloom', a); hurt(g, a, q, { m: L(a, 40, 150) + .25 * K.stat(a).ap }, 'P'); const k = K.st(a), t = K.t(g); if (k.doom > t) k.doom = t + (k.doom - t) * .75; };
    K.def('Vex', {
      dm: {
        R1: { t: 'm', b: [75, 125, 175], r: [[[20, 20, 20], 'ap']] },
        R2: { t: 'm', b: [150, 250, 350], r: [[[50, 50, 50], 'ap']] },
      },
      P: {
        init(g: Game, a: any) { K.st(a).doom = 0; },
        cast(g: Game, a: any, sk: any, hits: any) {
          const k = K.st(a), t = K.t(g);
          if ('QWE'.includes(sk.key) && hits.length && t >= (k.doom || 0)) {
            k.doom = t + L(a, 25, 18);   // 파멸 재사용 대기 (추정)
            hits.forEach((q: any) => { if (q.dead) return; K.add(g, q, 'fear', 1, lv(a, [.75, 1, 1.25, 1.5]), a, { id: 'vexDoom' }); K.add(g, q, 'ms', -.75, lv(a, [.75, 1, 1.25, 1.5]), a, { id: 'vexDoomS' }); });
          }
          if (sk.key !== 'E') hits.forEach((q: any) => gloomPop(g, a, q));
        },
        hit(g: Game, a: any, v: any) { gloomPop(g, a, v); },
        // 우울: 근처(1000)에서 돌진 · 순간 이동한 적에게 6초 표식
        tick(g: Game, a: any) { if (!inFight(g, a)) return; g.pl.forEach((q) => { if (q.side !== a.side && !q.dead && (q.dash || 0) >= g.t && D(q, a) < 1000 / 150 + 1 && !K.mark(q, 'gloom', a)) K.addMark(g, a, q, 'gloom', 1, 1, 6); }); },
        kill(g: Game, a: any, v: any) { const k = K.st(a), t = K.t(g); if (k.rMark && k.rMark.q === v && t - k.rMark.at < 6) { a.cd2.R = Math.min(a.cd2.R || 0, t + .5); a.ultAt = Math.ceil(a.cd2.R); k.re.R = null; } },
      },
      Q: { shape: 'line', r: 1200, w: 300, spd: 1000, fx: [{ dmg: 'Q' }] },
      W: { shape: 'self', rad: 475, hit: 'sure', self: [{ shield: { b: [50, 75, 100, 125, 150], r: [[[75, 75, 75, 75, 75], 'ap']] }, dur: 2.5 }], fx: [{ dmg: 'W' }],
        bonus(g: Game, a: any, tg: any, hits: any) { return hits.some((q: any) => q.rng < 5) ? .1 : 0; } },
      E: { shape: 'circle', r: 800, rad: 250, spd: 1300,
        fx: [{ dmg: 'E' }, { call(g: Game, c: any, q: any) { K.add(g, q, 'ms', -by(c.a, 'E', [.3, .35, .4, .45, .5])!, 2, c.a, { id: 'vexE' }); K.addMark(g, c.a, q, 'gloom', 1, 1, 6); } }] },
      R: { win: 4, stages: [
        { shape: 'line', r: 2000, w: 260, spd: 1600, stop: 1,
          fx: [{ dmg: 'R1', rk: 'R' }, { call(g: Game, c: any, q: any) { K.st(c.a).rMark = { q, at: K.t(g) }; K.addMark(g, c.a, q, 'vexR', 1, 1, 4); } }],
          dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'R2', q, 'R')) * .8; } },
        // 다시 쓰기: 표식 대상에게 돌진(밀려나지 않음)해 큰 피해
        { shape: 'target', r: 2000, hit: 'sure', kind: 'dash',
          hits(a: any, to: any, tg: any) { return K.mark(tg, 'vexR', a) ? [tg] : []; },
          self: [{ buff: 'unstop', v: 1, dur: .6 }, { dash: 'target', d: 20, gap: .8 }], fx: [{ dmg: 'R2', rk: 'R' }, { call(g: Game, c: any, q: any) { K.takeMark(q, 'vexR', c.a); } }],
          when(g: Game, f: any, a: any, foes: any, us: any) { const m = K.st(a).rMark; if (!m || m.q.dead || !K.mark(m.q, 'vexR', a)) return null; const q = m.q, al = us.filter((x: any) => x !== a && !x.dead && Sim.dist(x.pos, q.pos) < 7).length, en = foes.filter((x: any) => Sim.dist(x.pos, q.pos) < 5).length, kill = Sim3.frac(a, q, K.amt(a, 'R2', q, 'R')) * 1.3 >= q.hp;
            return kill || al >= en || K.t(g) - m.at > 3.25 ? { v: .5, tg: q, to: [...q.pos], hits: [q] } : null; } },
      ] },
    });

    // ================= 바이 =================
    //  패시브 폭발 방패(주기적으로 스킬 적중 시 보호막 12%) · Q 금고 부수기(충전 — 짧게/길게, 첫 챔피언에 박혀 밀침) · W 연타(3타마다 최대 체력 비례 + 방어력 감소 + 공속)
    //  E 무자비한 힘(충전 2 · 다음 평타가 원뿔 범위) · R 기선 제압(대상에게 돌진해 띄움 · 지나는 적 밀침 기절)
    const dent = (g: Game, a: MatchPlayer, v: MatchPlayer) => {
      const n = K.addMark(g, a, v, 'dent', 1, 3, 4); if (n < 3 || v.dead) return; K.takeMark(v, 'dent', a);
      hurt(g, a, v, K.amt(a, 'W', v), 'W'); K.add(g, v, 'arm', -.2, 4, a, { id: 'viW' }); K.add(g, a, 'as', by(a, 'W', [.3, .35, .4, .45, .5]), 4, a, { id: 'viWas' });
      const k = K.st(a); k.bs = (k.bs || 0) - 4;
    };
    K.def('Vi', {
      dm: {
        W: { t: 'p', b: [0, 0, 0, 0, 0], r: [[[4, 5, 6, 7, 8], 'tmax', { bad: 3.5 }]] },
      },
      P: {
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { const k = K.st(a), t = K.t(g); if (hits.length && t >= (k.bs || 0)) { k.bs = t + L(a, 16, 12); Sim3.addShield(g, a, .12, 3); } },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          if (ctx.emp === 'E') { const d = K.amt(a, 'E', v); if (d) ctx.r = { p: d.p || 0, m: 0, t: 0 }; }   // E: 평타 대신 강화 피해
          dent(g, a, v);
        },
      },
      // Q 충전: 데이터는 최소 · 최대 가운데 → 짧게 0.57배(250) · 길게 1.43배(725, 1.25초)
      Q: { modes: {
        tap: { shape: 'line', r: 375, w: 180, hit: 'sure', ct: .25, kind: 'dash', self: [{ dash: 'target', d: 2.5, gap: .5 }],
          fx: [{ dmg: 'Q', x: .57 }, { move: 'away', d: .8, up: .4 }, { call: (g: Game, c: any, q: MatchPlayer) => dent(g, c.a, q) }] },
        full: { shape: 'line', r: 725, w: 180, spd: 1400, ct: 1.25, kind: 'dash', self: [{ dash: 'target', d: 5, gap: .5 }],
          fx: [{ dmg: 'Q', x: 1.43 }, { move: 'away', d: 1.2, up: .75 }, { call: (g: Game, c: any, q: MatchPlayer) => dent(g, c.a, q) }],
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return D(tg, a) > 2.8 ? .12 : -.05; } },
      } },
      W: { off: 1 },   // 지속 효과뿐 (패시브)
      E: { shape: 'self', rad: 200, kind: 'self', hit: 'sure', fx: [], ammo: { n: 2, re: [12, 10.5, 9, 7.5, 6] }, gapA: .5,
        self: [{ next: { n: 1, dur: 6, fx: [{ call(g: Game, c: any, q: MatchPlayer) { const d = K.amt(c.a, 'E', q); foesNear(g, c.a, q.pos, 600 / 150 * .6).filter((x) => x !== q && Sim.dist(x.pos, c.a.pos) > D(q, c.a) - .3).forEach((x) => hurt(g, c.a, x, K.amt(c.a, 'E', x), 'E', c.f)); } }] } }, { call: (g: Game, c: any) => atkReset(c.a) }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { return foes.some((q: MatchPlayer) => D(q, a) < a.rng + .5) && !K.st(a).next.some((x: any) => x.key === 'E' && x.n > 0 && x.until > K.t(g)) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
      // R: 밀려나지 않으며 대상에게 돌진 → 1.3초 띄움 · 0.75초 뒤 피해. 지나는 길의 적은 같은 피해 + 밀침 + 0.75초 기절
      R: { shape: 'target', r: 800, hit: 'sure', kind: 'init',
        self: [{ call(g: Game, c: any) { c.from = [...c.a.pos]; } }, { buff: 'unstop', v: 1, dur: 1.3 }, { dash: 'target', d: 10, gap: .5 }],
        fx: [{ cc: 'knockup', dur: 1.3 }, { dmg: 'R', delay: .75, always: 1 },
          { call(g: Game, c: any, q: MatchPlayer) { (c.foes || []).filter((x: MatchPlayer) => x !== q && !x.dead && c.from && Sim3.seg(c.from, q.pos, x.pos) < 1).forEach((x: MatchPlayer) => { hurt(g, c.a, x, K.amt(c.a, 'R', x), 'R', c.f); K.push(g, c.a, x, { dir: 'away', d: 2.3 }, c); K.add(g, x, 'stun', 1, .75, c.a); }); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (Sim.isCarry(tg) ? .15 : 0) + (tg.hp < .5 ? .05 : 0); } },
    });

    // ================= 비에고 =================
    //  패시브 지배자의 군림(처치 관여 → 빙의: 1초 대상 지정 불가 · 회복 + R 무료) · Q 몰락한 왕의 검(평타 현재 체력 비례 · 표식 대상 두 번째 타격 + 회복)
    //  W 망령의 아귀(충전 — 기절 · 앞으로 돌진) · E 망령의 길(안개: 공속 · 이속) · R 무정한 파멸(지점으로 순간 이동 — 가장 다친 적에게 잃은 체력 비례 · 주변 밀침)
    const vgMark = { mark: 'vgQ', n: 1, max: 1, dur: 4 };
    const inMist = (a: MatchPlayer, m: any) => Sim3.seg(m.f0, m.end, a.pos) < 500 / 300 + .3 || (m.wall && Sim.dist(m.wall, a.pos) < 450 / 150);
    K.def('Viego', {
      dm: {
        Q1: { t: 'p', b: [15, 30, 45, 60, 75], r: [[[70, 70, 70, 70, 70], 'ad']] },
        R: { t: 'p', b: [0, 0, 0], r: [[[12, 16, 20], 'tmiss', { bad: 5 }]] },
      },
      P: {
        cast(g: Game, a: MatchPlayer, sk: any) { if (sk.key !== 'E') K.st(a).actT = K.t(g); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          K.st(a).actT = K.t(g);
          const A = ctx.A, cur = Math.max(0, v.hp) * maxHP(v);
          ctx.r.p += Math.max(by(a, 'Q', [10, 15, 20, 25, 30])!, cur * by(a, 'Q', [.02, .03, .04, .05, .06])!);
          if (K.mark(v, 'vgQ', a)) { K.takeMark(v, 'vgQ', a); const x = { p: A.ad * .2 + A.ap * .15 }, h0 = v.hp; hurt(g, a, v, x, 'Q', ctx.f); Sim3.heal(g, a, Math.max(0, h0 - v.hp) * maxHP(v) * 1.35); }
        },
        // 빙의: 영혼을 먹고(1초 대상 지정 불가) 상대 최대 체력 비례 회복 · R 1.5초 뒤 무료
        //  영혼을 먹은 뒤 10초 동안 상대 모습으로 그 기본 스킬(Q · W · E)을 쓴다 (K.possess: 스탯 · 패시브 · R은 비에고 것, 비용 없음, R을 쓰면 끝). 아이템 사용 효과는 운영 엔진 몫이라 뺌
        kill(g: Game, a: MatchPlayer, v: MatchPlayer) {
          const t = K.t(g), A = K.stat(a), base = CStats.of(a.c), bas = Math.max(0, (A.as / ((base && base.as) || .66) - 1));
          K.add(g, a, 'untarget', 1, 1, a, { id: 'viegoP' }); K.later(g, t + 1, () => { if (!a.dead) Sim3.heal(g, a, maxHP(v) * (.02 + .025 * A.bonusAD / 100 + .02 * A.ap / 100 + .05 * bas)); });
          if (a.lvl >= 6) { a.cd2.R = Math.min(a.cd2.R || 0, t + 1.5); a.ultAt = Math.ceil(a.cd2.R); }
          K.later(g, t + 1, () => { if (!a.dead) K.possess(g, a, v.vgC || v.c, 10); });
        },
      },
      Q: { shape: 'line', r: 600, w: 125, hit: 'sure', fx: [{ dmg: 'Q1', rk: 'Q', xf: (g: Game, c: any) => 1 + Math.min(1, K.stat(c.a).crit) }, vgMark] },
      W: { modes: {
        tap: { shape: 'line', r: 500, w: 120, spd: 1000, stop: 1, ct: .25, self: [{ dash: 'target', d: 2, gap: 1 }], fx: [{ dmg: 'W' }, { cc: 'stun', dur: .35 }, vgMark] },
        full: { shape: 'line', r: 900, w: 120, spd: 1000, stop: 1, ct: 1, self: [{ dash: 'target', d: 2, gap: 1 }], fx: [{ dmg: 'W' }, { cc: 'stun', dur: 1.25 }, vgMark],
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return D(tg, a) > 500 / 150 + 1 ? .1 : 0; } },
      }, use: 'always' },
      // E: 대상 쪽으로 750 · 폭 500의 안개 길 8초 (지형에 닿으면 그 둘레로 더 퍼진다). 안개 안에 있을 때만 공속 30~50%,
      //  1초 넘게 평타 · 스킬을 쓰지 않으면 이속 25~35%
      E: { shape: 'self', kind: 'self', hit: 'sure', fx: [], use: ['onFight'], v: .3,
        self: [{ call(g: Game, c: any) {
          const a = c.a, tg = c.tg && c.tg !== a ? c.tg : nearest(a, c.foes || []), f0 = [...a.pos], dx = tg ? tg.pos[0] - f0[0] : 1, dy = tg ? tg.pos[1] - f0[1] : 0, Lh = DMath.hypot(dx, dy) || 1, R = 750 / 150;
          let end = [f0[0] + dx / Lh * R, f0[1] + dy / Lh * R], wall = null;
          for (let s = .25; s <= R + 1e-6; s += .25) { const q = [f0[0] + dx / Lh * s, f0[1] + dy / Lh * s]; if (K.isWall(g, q)) { end = q; wall = q; break; } }
          const mist = { f0, end, wall, until: K.t(g) + 8 }; K.st(a).mist = mist;
          pulse(g, .25, 8, () => { if (a.dead || K.st(a).mist !== mist) return; if (!inMist(a, mist)) return; K.add(g, a, 'as', by(a, 'E', [.3, .35, .4, .45, .5]), .3, a, { id: 'viegoE' });
            if (K.t(g) - (K.st(a).actT ?? -9) >= 1) K.add(g, a, 'ms', by(a, 'E', [.25, .275, .3, .325, .35]), .3, a, { id: 'viegoEm' }); });
        } }] },
      // R: 지점(반경 300)에서 가장 다친 적에게 잃은 체력 비례 + 공격력 120~240% (치명타 확률) + 0.25초 둔화 99%, 나머지는 밀침
      R: { shape: 'circle', r: 500, rad: 300, hit: 'sure', kind: 'dash',
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return D(tg, a) <= 500 / 150 + 1.6 ? foes.filter((q: MatchPlayer) => Sim.dist(q.pos, tg.pos) < 300 / 150 + .8) : []; },
        self: [{ buff: 'unstop', v: 1, dur: .6 }, { call(g: Game, c: any) { if (c.tg) Sim3.move(g, c.a, c.tg.pos); } }],
        fx: [{ call(g: Game, c: any, q: MatchPlayer) {
          const a = c.a, A = K.stat(a), main = c.hits.filter((x: MatchPlayer) => !x.dead).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0];
          const d = K.amt(a, 'R', q) || {}, ex = A.ad * 1.2 * (1 + Math.min(1, A.crit));
          if (q === main) { hurt(g, a, q, { p: (d.p || 0) + ex }, 'R', c.f); K.add(g, q, 'ms', -.99, .25, a, { id: 'viegoR' }); }
          else { hurt(g, a, q, { p: ex }, 'R', c.f); K.push(g, a, q, { dir: 'away', d: 2.67 * Math.max(.3, 1 - D(q, a) / 2.8) }, c); }
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { const A = K.stat(a); return Sim3.frac(a, q, { p: ((K.amt(a, 'R', q) || {}).p || 0) + A.ad * 1.2 * (1 + Math.min(1, A.crit)) }); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (1 - tg.hp) * .25; } },
    });

    // ================= 빅토르 =================
    //  패시브 영광스러운 진화(마법공학 파편 100개마다 스킬 강화: E → Q → W → R 순 — 미니언 · 몬스터 1 · 공성 · 슈퍼 미니언 10 · 챔피언 처치 관여 20)
    //  Q 힘의 흡수(피해 + 보호막 + 다음 평타 강화) · W 중력장(둔화, 5중첩이면 기절) · E 죽음의 광선(강화: 1초 뒤 여진) · R 혼돈의 폭풍(따라다니며 1초마다 피해)
    const aug = (a: MatchPlayer, s: string) => { const k = K.st(a), n = Math.floor(((a.cs || 0) + (k.frag || 0)) / 100); return n > ['E', 'Q', 'W', 'R'].indexOf(s); };
    //  엔진 한계: CS가 미니언 종류를 나누지 않아 대포(공성) 미니언 몫은 웨이브 구성(15분 전 3웨이브에 1 · 25분 전 2웨이브에 1 · 그 뒤 매 웨이브)으로 센다
    const cannonShare = (m: number) => (m < 15 ? 1 / 3 : m < 25 ? 1 / 2 : 1) / (6 + (m < 15 ? 1 / 3 : m < 25 ? 1 / 2 : 1));
    K.def('Viktor', {
      dm: {
        Q1: { t: 'm', b: [60, 75, 90, 105, 120], r: [[[40, 40, 40, 40, 40], 'ap']] },
        Q2: { t: 'm', b: [20, 45, 70, 95, 120], r: [[[100, 100, 100, 100, 100], 'ad'], [[50, 50, 50, 50, 50], 'ap']] },
        E1: { t: 'm', b: [70, 110, 150, 190, 230], r: [[[50, 50, 50, 50, 50], 'ap']] },
        E2: { t: 'm', b: [20, 50, 80, 110, 140], r: [[[80, 80, 80, 80, 80], 'ap']] },
        R1: { t: 'm', b: [100, 175, 250], r: [[[50, 50, 50], 'ap']] },
        R2: { t: 'm', b: [65, 105, 145], r: [[[35, 35, 35], 'ap']] },
      },
      P: {
        kill(g: Game, a: MatchPlayer) { const k = K.st(a); k.frag = (k.frag || 0) + 20; },
        tick(g: Game, a: MatchPlayer) { const k = K.st(a), cs = a.cs || 0; if (k.cs0 == null) k.cs0 = cs; if (cs > k.cs0) { k.frag = (k.frag || 0) + (cs - k.cs0) * cannonShare(g.t / 60) * 9; k.cs0 = cs; } },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (ctx.emp === 'Q') { const d = K.amt(a, 'Q2', v, 'Q'); if (d) ctx.r = { p: 0, m: d.m || 0, t: 0 }; } },
        // W 강화(자력): 다른 스킬이 20% 둔화 1초
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if (sk.key !== 'W' && aug(a, 'W')) hits.forEach((q: MatchPlayer) => K.add(g, q, 'ms', -.2, 1, a, { id: 'vikMag' })); },
      },
      Q: { shape: 'target', r: 600, spd: 2000, hit: 'sure',
        fx: [{ dmg: 'Q1', rk: 'Q' }],
        self: [{ call(g: Game, c: any) { const a = c.a, A = K.stat(a), x = aug(a, 'Q') ? 1.6 : 1; Sim3.addShield(g, a, (L(a, 40, 115) + .18 * A.ap) * x / A.maxHP, 2.5); if (aug(a, 'Q')) K.add(g, a, 'ms', .3, 2.5, a, { id: 'vikQ' }); atkReset(a); } },
          { next: { n: 1, dur: 3.5 } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'Q2', q, 'Q')); } },
      // W: 0.75초 뒤 4.5초 지역 — 0.25초마다 둔화 + 중첩, 5중첩이면 1.5초 기절 (한 번)
      W: { shape: 'circle', r: 800, rad: 340, hit: 'sure', fx: [],
        after: [{ call(g: Game, c: any) { const a = c.a, at = [...c.to], st = new Map(); pulse(g, .25, 4.5, () => {
          foesNear(g, a, at, 340 / 150 + .6).forEach((q) => { K.add(g, q, 'ms', -by(a, 'W', [.33, .36, .39, .42, .45])!, 1, a, { id: 'vikW' }); const n = (st.get(q) || 0) + 1; st.set(q, n); if (n === 5) K.add(g, q, 'stun', 1, 1.5, a); }); }, K.t(g) + .5); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return hits.length * .18 + (hits.some((q: MatchPlayer) => q.rng < 5) ? .08 : 0); } },
      E: { shape: 'line', r: 1050, w: 90, spd: 1050,
        fx: [{ dmg: 'E1', rk: 'E' }, { dmg: 'E2', rk: 'E', delay: 1, if: (g: Game, c: any, q: MatchPlayer) => aug(c.a, 'E') && D(q, c.a) < 1050 / 150 + .8 }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return aug(a, 'E') ? Sim3.frac(a, q, K.amt(a, 'E2', q, 'E')) * .6 : 0; } },
      // R: 처음 피해 + 6.5초 동안 1초마다 피해, 가장 가까이 맞은 챔피언을 따라간다 (강화: 25% 빠름)
      R: { shape: 'circle', r: 700, rad: 325, hit: 'sure',
        fx: [{ dmg: 'R1', rk: 'R' }],
        after: [{ zone: { rad: 325, dur: 6.5, every: 1, first: 1, at: 'to',
          fx: [{ dmg: 'R2', rk: 'R' }],
          self: [{ call(g: Game, c: any) { const z = c.zone, tg = c.tg && !c.tg.dead ? c.tg : foesNear(g, c.a, z.at, 6).sort((x, y) => Sim.dist(x.pos, z.at) - Sim.dist(y.pos, z.at))[0]; if (!tg || !z.at) return; const d = Sim.dist(z.at, tg.pos), s = Math.min(d, (aug(c.a, 'R') ? 1.25 : 1) * 2.4); if (d > .1) z.at = [z.at[0] + (tg.pos[0] - z.at[0]) / d * s, z.at[1] + (tg.pos[1] - z.at[1]) / d * s]; } }] } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R2', q, 'R')) * 4; } },
    });

    // ================= 블라디미르 =================
    //  패시브 핏빛 계약(추가 체력 → 주문력) · Q 수혈(피해 + 회복, 두 번 쓰면 다음 Q 강화) · W 피웅덩이(2초 대상 지정 불가 + 주변 피해 · 둔화 · 회복)
    //  E 핏물 파도(충전 1초 — 주변 피해 + 둔화) · R 혈사병(4초 동안 받는 피해 10% 증가 → 터지며 피해 + 챔피언마다 회복)
    K.def('Vladimir', {
      dm: { Qh: { t: 'm', b: [20, 25, 30, 35, 40], r: [[[35, 35, 35, 35, 35], 'ap']] } },
      P: {
        // 핏빛 계약: 추가 체력 3.3%만큼 주문력 · 주문력 160%만큼 추가 체력 (영구 스탯 K.setX). 서로에게서 온 몫은 다시 셈하지 않는다
        tick(g: Game, a: MatchPlayer) {
          const A = CStats.now(a), k = K.st(a); if (!A) return;
          const want = 1.6 * A.ap; if (Math.abs(want - (k.vlHp || 0)) > 1e-6) { K.addX(g, a, 'hp', want - (k.vlHp || 0)); k.vlHp = want; }
          K.add(g, a, 'apF', .033 * Math.max(0, bonusHP(a) - (k.vlHp || 0)), 2, a, { id: 'vladP' });
        },
        init(g: Game, a: MatchPlayer) { K.st(a).qn = 0; },
      },
      Q: { shape: 'target', r: 600, hit: 'sure',
        fx: [{ dmg: 'Q', xf: (g: Game, c: any) => (c.emp ? 1.85 : 1) }],
        self: [{ call(g: Game, c: any) { const k = K.st(c.a); c.emp = (k.qn || 0) >= 2; k.qn = c.emp ? 0 : (k.qn || 0) + 1; } }],
        after: [{ call(g: Game, c: any) { if (!c.hits.length) return; const a = c.a, A = K.stat(a); let h = K.healAmt(a, 'Qh', a, 'Q'); if (c.emp) { h *= 1.85; h += L(a, 30, 200) + (1 - a.hp) * A.maxHP * (.05 + .04 * A.ap / 100); } Sim3.heal(g, a, h); } }] },
      // W: 2초 대상 지정 불가 · 행동 불가 — 0.5초마다 주변 피해(합계 = 데이터) + 둔화 40% · 준 피해(경감 전) 30% 회복
      W: { shape: 'self', rad: 350, kind: 'self', hit: 'sure', fx: [], ct: 2,
        self: [{ buff: 'untarget', v: 1, dur: 2 }, { buff: 'ms', v: .375, dur: 1 },
          { call(g: Game, c: any) { const a = c.a; pulse(g, .5, 2, () => { if (a.dead) return; foesNear(g, a, a.pos, 350 / 150 + .8).forEach((q) => { const d = K.scale(K.amt(a, 'W', q), .25); hurt(g, a, q, d, 'W'); K.add(g, q, 'ms', -.4, .6, a, { id: 'vladW' }); Sim3.heal(g, a, (d.m || 0) * .3); }); }); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const inc = Sim3.incoming(g, a, foes), th = foes.filter((q: MatchPlayer) => D(q, a) < 3).length;
          return (a.hp < .35 && inc > 0) || (th >= 2 && a.hp < .6) || foes.some((q: MatchPlayer) => (q.castUntil || 0) > g.t && q.hitTo === a) ? { v: .45, tg: a, to: [...a.pos] } : null;
        },
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'W', q)); } },
      // E: 1초 충전 → 최대 피해 (데이터는 최소 · 최대 가운데 → 1.4배) + 둔화 0.5초
      E: { shape: 'self', rad: 600, hit: 'sure', ct: 1,
        fx: [{ dmg: 'E', x: 1.4 }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -by(c.a, 'E', [.4, .45, .5, .55, .6])!, .5, c.a, { id: 'vladE' }); } }] },
      R: { shape: 'circle', r: 625, rad: 375, hit: 'sure',
        fx: [{ debuff: 'vuln', v: .1, dur: 4, id: 'vladR' }, { delay: 4, always: 1, dmg: 'R' }],
        after: [{ delay: 4.4, call(g: Game, c: any) { const n = c.hits.length; if (!n || c.a.dead) return; const one = K.healAmt(c.a, 'R', c.a, 'R'); Sim3.heal(g, c.a, one * (1 + .4 * (n - 1))); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return hits.length >= 2 ? .1 * hits.length : 0; } },
    });

    // ================= 볼리베어 =================
    //  패시브 멈추지 않는 폭풍(피해마다 공속 중첩 5 → 번개 발톱: 평타가 주변으로 튀는 마법 피해) · Q 천둥 강타(이속 · 다음 평타 기절)
    //  W 광란의 상처(표식 대상이면 더 아프고 회복) · E 천공 분열(2초 뒤 번개, 안에 있으면 보호막) · R 폭풍을 부르는 자(도약 · 체력 · 착지 피해)
    const storm = (g: Game, a: MatchPlayer) => K.addStk(g, a, 'storm', 1, 5, 6);
    K.def('Volibear', {
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const n = K.stk(a, 'storm'); storm(g, a);
          if (n >= 5) { const m = L(a, 11, 60) + .5 * ctx.A.ap; ctx.r.m += m; foesNear(g, a, v.pos, 450 / 150 + .6).filter((q) => q !== v).slice(0, 4).forEach((q) => hurt(g, a, q, { m }, 'P', ctx.f)); }
        },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if (hits.length) storm(g, a); },
        init(g: Game, a: MatchPlayer) { K.st(a).rng0 = a.rng; },
        tick(g: Game, a: MatchPlayer) { const k = K.st(a); if (k.rng0 == null) k.rng0 = a.rng; a.rng = k.rng0 + (k.vbUntil > K.t(g) ? 50 / 150 : 0); },
        as(a: MatchPlayer, A: any, v: number) { const n = a.k3 ? K.stk(a, 'storm') : 0; return n ? Math.min(2.5, v * (1 + n * (.05 + .0004 * A.ap))) : v; },
      },
      // Q: 4초 이속(상대를 향하면 2배) · 다음 평타 덮쳐 1초 기절 + 추가 피해
      Q: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) { K.add(g, c.a, 'ms', by(c.a, 'Q', [.24, .32, .4, .48, .56]), 4, c.a, { id: 'voliQ' }); atkReset(c.a); } }, { next: { n: 1, dur: 4, add: 'Q', fx: [{ cc: 'stun', dur: 1 }] } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = nearest(a, foes); return n && D(n, a) < 6 ? { v: .4 + (D(n, a) > a.rng ? .05 : 0), tg: a, to: [...a.pos] } : null; } },
      // W: 이미 상처 표식이면 50% (+15%/100 추가 AD) 더 + 회복 20~80 + 잃은 체력 8~20%
      W: { shape: 'target', r: 325, hit: 'sure',
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { c.wnd = !!K.mark(q, 'voliW', c.a); } }, { dmg: 'W', xf: (g: Game, c: any) => (c.wnd ? 1.5 + .15 * K.stat(c.a).bonusAD / 100 : 1) },
          { call(g: Game, c: any, q: MatchPlayer) { if (c.wnd) Sim3.heal(g, c.a, by(c.a, 'W', [20, 35, 50, 65, 80])! + (1 - c.a.hp) * maxHP(c.a) * by(c.a, 'W', [.08, .11, .14, .17, .2])!); K.addMark(g, c.a, q, 'voliW', 1, 1, 8); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return K.mark(tg, 'voliW', a) ? .15 : 0; } },
      // E: 2초 뒤 번개 — 피해 + 둔화 40% 2초. 볼리베어가 범위 안이면 보호막 (14% 최대 체력 + 75% AP)
      E: { shape: 'circle', r: 1200, rad: 325, land: 2,
        fx: [{ dmg: 'E' }, { slow: .4, dur: 2 }],
        after: [{ call(g: Game, c: any) { if (!c.a.dead && Sim.dist(c.a.pos, c.to) < 325 / 150 + .8) { const A = K.stat(c.a); Sim3.addShield(g, c.a, .14 + .75 * A.ap / A.maxHP, 3); } } }] },
      // R: 1초 도약(밀려나지 않음) → 착지 피해 + 둔화 50% 1초 · 12초 동안 추가 체력 175~525 (영구 스탯으로 더했다 12초 뒤 뺀다) · 사거리 +50
      R: { shape: 'circle', r: 700, rad: 300, hit: 'sure', land: 1, kind: 'init',
        self: [{ buff: 'unstop', v: 1, dur: 1 }, { dash: 'target', d: 700 / 150, gap: .4 },
          { call(g: Game, c: any) {
            const a = c.a, k = K.st(a), n = by(a, 'R', [175, 350, 525]), id = (k.vbR = (k.vbR || 0) + 1);
            if (k.vbHp) K.addX(g, a, 'hp', -k.vbHp); K.addX(g, a, 'hp', n); k.vbHp = n;
            if (k.rng0 == null) k.rng0 = a.rng; k.vbUntil = K.t(g) + 12; a.rng = k.rng0 + 50 / 150;
            K.later(g, K.t(g) + 12, () => { if (k.vbR !== id) return; if (k.vbHp) K.addX(g, a, 'hp', -k.vbHp); k.vbHp = 0; a.rng = k.rng0; });
          } }],
        fx: [{ dmg: 'R' }, { slow: .5, dur: 1 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return hits.length >= 2 ? .1 : 0; } },
    });
  })();
};
