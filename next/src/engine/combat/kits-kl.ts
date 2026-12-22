// 타입 검사 켬 (5단계 정리: 경기 상태 Game · 선수 MatchPlayer는 engine/types.ts, 나머지 인자는 아직 any) — 5단계 1차 옮김: 옛 js/kits3/kl.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Sim3 · Kit3 · Items3 · Champs3)를 채운다
//   훅 · Kit3.add 등록 순서가 결과를 정하므로, 설치 순서는 옛 index.html 순서 그대로 (engine/combat/index.ts)
// Kit3 명세: K · L
import { DMath } from '../../core/dmath';
import { def } from './def';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const ENV = ["Sim", "Sim3", "Rift", "CStats", "Kit3", "G"] as const;

export const install = (env: Dict) => {
  const { Sim, Sim3, Rift, CStats, Kit3, G } = env;
  (() => {
    if (typeof Kit3 === 'undefined') return;
    const K = Kit3, D = (a: MatchPlayer, b: MatchPlayer) => Sim.dist(a.pos, b.pos), L = (a: MatchPlayer, x: number, y: number) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));

    // 르블랑: Q 표식(다음 스킬이 터뜨림) · W 돌진 → 다시 쓰면 제자리 · E 사슬(1.5초 버티면 속박) · R 마지막 기본 스킬 따라 쓰기 · 패시브 분신
    const pop = { call(g: Game, c: any, q: MatchPlayer) { for (const [m, ref] of [['sig', 'Q'], ['rsig', 'R']]) if (K.mark(q, m, c.a)) { K.takeMark(q, m, c.a); K.hurt(g, c.a, q, K.amt(c.a, ref, q), c.f, 'skill:' + ref![0]); } } };
    const lastB = (a: MatchPlayer, k: string) => K.st(a).lastB === k;
    K.def('Leblanc', {
      P: {
        cast(g: Game, a: MatchPlayer, sk: any) { if ('QWE'.includes(sk.key)) K.st(a).lastB = sk.key; },
        // 거울 분신: 체력 40% 아래로 떨어지면 잠깐 사라지고 분신이 적을 끈다 (60초)
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(v), t = K.t(g); if (v.hp >= .4 && v.hp - ctx.fr < .4 && t > (k.mi || 0)) { k.mi = t + 60; K.add(g, v, 'untarget', 1, .6, v); K.add(g, v, 'dr', .25, 2.5, v, { id: 'lbClone' }); } },
      },
      Q: { shape: 'target', r: 700, spd: 2000, hit: 'sure', fx: [pop, { dmg: 'Q', x: .5 }, { mark: 'sig', n: 1, dur: 3.5 }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'Q', q)) * .4; } },
      W: { win: 4, stages: [
        { shape: 'circle', r: 600, rad: 260, hit: 'sure', kind: 'dash',
          self: [{ call(g: Game, c: any) { K.st(c.a).wFrom = [...c.a.pos]; } }, { dash: 'point', d: 4 }],
          hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return Sim.dist(tg.pos, a.pos) < 600 / 150 + 2.5 ? foes.filter((q: MatchPlayer) => Sim.dist(q.pos, tg.pos) < 260 / 150 + .8) : []; },
          fx: [pop, { dmg: 'W' }] },
        { shape: 'self', kind: 'self', hit: 'sure', fx: [], self: [{ call(g: Game, c: any) { const p = K.st(c.a).wFrom; if (p) Sim3.move(g, c.a, p); } }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const p = K.st(a).wFrom; if (!p) return null; const th = foes.filter((q: MatchPlayer) => D(q, a) < 3.5).length; return (a.hp < .5 && th) || (th >= 2 && a.hp < .75) ? { v: .35, tg: a, to: [...p] } : null; } },
      ] },
      E: { shape: 'line', r: 925, w: 110, spd: 1750, stop: 1,
        fx: [pop, { dmg: 'E', x: .4 }, { delay: 1.5, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 865 / 150 + 1.2, call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'root', 1, 1.5, c.a); K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'E', q), .6), c.f, 'skill:E'); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'E', q)) * .45; } },
      // R 흉내: 마지막으로 쓴 기본 스킬을 궁극기 피해로
      R: { modes: {
        q: { shape: 'target', r: 700, hit: 'sure', need: (a: MatchPlayer) => lastB(a, 'Q'), fx: [pop, { dmg: 'R', x: .5 }, { mark: 'rsig', n: 1, dur: 3.5 }], dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .35; } },
        w: { shape: 'circle', r: 600, rad: 260, hit: 'sure', kind: 'dash', need: (a: MatchPlayer) => lastB(a, 'W'), self: [{ dash: 'point', d: 4 }], fx: [pop, { dmg: 'R', x: .65 }] },
        e: { shape: 'line', r: 925, w: 110, spd: 1750, stop: 1, need: (a: MatchPlayer) => lastB(a, 'E'),
          fx: [pop, { dmg: 'R', x: .35 }, { delay: 1.5, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 865 / 150 + 1.2, call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'root', 1, 1.5, c.a); K.hurt(g, c.a, q, K.scale(K.amt(c.a, 'R', q), .5), c.f, 'skill:R'); } }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .45; } },
      } },
    });

    // 룰루: 픽스 평타 · Q 둔화 창 · W 적 변이 / 아군 가속 · E 아군 보호막 / 적 피해 · R 아군 크게 + 주변 적 띄움
    const big = { b: [300, 450, 600], r: [[[50, 50, 50], 'ap']] };
    K.def('Lulu', {
      P: { hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { ctx.r.m += 3 * (5 + 2 * ((a.lvl || 1) - 1)) * .7 + ctx.A.ap * .15; } },
      Q: { shape: 'line', r: 925, w: 120, spd: 1450, fx: [{ dmg: 'Q' }, { slow: .6, dur: 1.5 }] },
      W: { modes: {
        poly: { shape: 'target', r: 650, hit: 'sure', fx: [{ cc: 'polymorph', dur: [1.2, 1.4, 1.6, 1.8, 2] }].map((e) => ({ ...e, dur: 1.6 })), use: ['peel'],
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (tg.kind === 'dive' || tg.kind === 'adc') ? .15 : 0; } },
        buff: { shape: 'ally', r: 650, hit: 'sure', kind: 'ally', to: 'ally', use: ['buff'], v: .3,
          fx: [], self: [{ buff: 'as', v: .35, dur: 4, to: 'ally' }, { buff: 'ms', v: .3, dur: 4, to: 'ally' }] },
      } },
      E: { modes: {
        shield: { shape: 'ally', r: 650, hit: 'sure', kind: 'ally', to: 'ally', self: [{ shield: { b: [75, 115, 155, 195, 235], r: [[[55, 55, 55, 55, 55], 'ap']] }, dur: 2.5, to: 'ally' }] },
        hit: { shape: 'target', r: 650, hit: 'sure', fx: [{ dmg: 'E' }] },
      } },
      R: { shape: 'ally', r: 900, hit: 'sure', kind: 'ally', to: 'ally', use: ['save'], saveHp: .35,
        self: [{ shield: big, dur: 7, to: 'ally' },
          { call(g: Game, c: any) { const al = c.ally || c.a; g.pl.filter((q) => q.side !== c.a.side && !q.dead && Sim.dist(q.pos, al.pos) < 400 / 150 + .8).forEach((q) => { K.add(g, q, 'knockup', 1, 1, c.a); K.add(g, q, 'ms', -.5, 2, c.a, { id: 'luluR' }); }); } }] },
    });
    // ---------- 공통 도우미 (K · L 묶음) ----------
    const stkN = (a: MatchPlayer, n: string) => { const s = K.st(a).stk[n]; return s && (!s.until || s.until > K.t(K.g || { t: 0 })) ? s.n : 0; };
    const RK = (a: MatchPlayer, k: string, arr: number[]) => arr[Math.min(arr.length, Sim3.rank(a, k)) - 1];
    const inFight = (g: Game, a: MatchPlayer) => !!g && g.fights.some((f) => f.mem.has(a));
    const fOf = (g: Game, q: MatchPlayer) => g.fights.find((f) => f.mem.has(q));
    const foesOf = (g: Game, a: MatchPlayer) => g.pl.filter((q) => q.side !== a.side && !q.dead && !q.recall);
    const hurtX = (g: Game, a: MatchPlayer, q: MatchPlayer, ref: any, key: string, x: number = 1, tag?: any) => K.hurt(g, a, q, K.scale(K.amt(a, ref, q, key), x), fOf(g, q), tag || 'skill:' + key[0]);
    const bAS = (a: MatchPlayer) => { const A = CStats.now(a), b = CStats.of(a.c); return A && b ? Math.max(0, A.as / (b.as || .65) - 1) : 0; };
    const lineHits = (a: MatchPlayer, to: number[], r: number, w: number, foes: MatchPlayer[]) => { const end = Sim3.past(a.pos, to, r / 150); return foes.filter((q: MatchPlayer) => Sim3.seg(a.pos, end, q.pos) < w / 300 + .8).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a)); };
    const atkReset = { call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } };
    // 죽음 유예 (카서스 · 코그모 패시브): 죽을 피해를 받으면 dur초 동안 무적 · 대상 지정 불가, 끝나면 그 피해를 준 쪽 처치로 죽는다
    const zombie = (g: Game, v: MatchPlayer, src: MatchPlayer, ctx: any, dur: number, lock: string[], end: any) => {
      const k = K.st(v), t = K.t(g); if (k.zomb || ctx.fr < v.hp || !src || src.side === v.side) return false;
      k.zomb = 1; ctx.fr = Math.max(0, v.hp - .01);
      for (const ty of ['invuln', 'untarget', 'nodie', 'unstop', ...lock]) K.add(g, v, ty, 1, dur, v, { id: 'zomb:' + ty });
      K.later(g, t + dur, () => { if (v.dead) return; if (end) end(); K.clear(v, (x: any) => x.id && x.id.startsWith('zomb:')); Sim3.deal(g, src, v, v.hp + .01, fOf(g, v), { tag: 'skill:P' }); });
      return true;
    };

    // 크산테: 패시브 표식(평타가 터뜨림) · Q 2중첩 → 끌어당겨 기절 · W 막으며 돌진 · E 보호막 돌진(아군에게도) · R 날려 보내고 총공세(체력 상한 65% · 방어 → 공격)
    const resB = (a: MatchPlayer) => { const A = CStats.now(a), b = CStats.of(a.c), G = CStats.grow(a.lvl); return { arm: Math.max(0, A.arm - (b.arm + b.armL * G)), mr: Math.max(0, A.mr - (b.mr + b.mrL * G)) }; };
    const ksAll = (a: MatchPlayer) => !!K.g && K.is(a, 'ksAll', K.t(K.g));
    const ksPct = (a: MatchPlayer) => { const r = resB(a); return (1 + (r.arm + r.mr) / 100) / 100; };
    const ksM = { call(g: Game, c: any, q: MatchPlayer) { K.addMark(g, c.a, q, 'ksM', 1, 1, 4); } };
    const ksSh = { b: [80, 120, 160, 200, 240], r: [[[15], 'bhp']] };
    // 총공세 추가 방어구 관통 50%: 대상의 추가 방어력만 절반 무시 → 물리 피해 배율 (받는 쪽 방어 계산과 같은 식으로)
    const ksPenK = (g: Game, a: MatchPlayer, v: MatchPlayer) => {
      if (!ksAll(a)) return 1;
      const t = K.t(g), A = K.stat(a), V = CStats.now(v), b = CStats.of(v.c); if (!A || !V || !b) return 1;
      const k = 1 + K.sum(v, 'arm', t), arm = V.arm * k + K.sum(v, 'armF', t), barm = Math.max(0, V.arm - (b.arm + b.armL * CStats.grow(v.lvl))) * k;
      const sh = v.shred && v.shred.until > t ? v.shred.v : 0, ea = (x: number) => Math.max(0, x * (1 - sh) * (1 - A.armPen) - A.leth);
      return (100 + ea(arm)) / (100 + ea(Math.max(0, arm - .5 * barm)));
    };
    // W 충전 시간: 총공세거나 · 대상이 묶여 있거나 · 바로 앞(375유닛 안)이라 못 빠져나가면 끝까지(0.9초: 기절 · 고정 피해 최대), 멀어지는 대상이면 최소 0.4초로 바로 튕겨 나간다
    const ksCh = (g: Game, a: MatchPlayer, c: any) => (ksAll(a) || !c.tg || (c.tg.cc || 0) > K.t(g) || D(c.tg, a) <= 375 / 150 ? .9 : .4);
    K.def('KSante', {
      dm: { W2: { t: 't', b: [36, 60, 84, 108, 132], r: [[[6.4], 'tmax', { barm: 1.6, bmr: 1.6 }]] },   // 총공세 W 추가 고정 피해 (최대 충전)
        R1: { t: 'p', b: [80, 115, 150] }, R2: { t: 'p', b: [80, 115, 150], r: [[[5], 'bhp']] } },   // R 날리기 피해 · 벽 너머 일격 (데이터 R은 둘의 합)
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const V = CStats.now(v); if (K.mark(v, 'ksM', a)) { K.takeMark(v, 'ksM', a); ctx.r.p += 12 + L(a, .01, .02) * V.maxHP; } if (ksAll(a)) ctx.r.p += ksPct(a) * V.maxHP; },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if (ksAll(a) && hits[0] && sk.key[0] !== 'R') K.hurt(g, a, hits[0], { p: ksPct(a) * CStats.now(hits[0]).maxHP }, fOf(g, hits[0]), 'skill:P'); },
        deal(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (ksAll(a) && !a.dead) Sim3.heal(g, a, ctx.fr * CStats.now(v).maxHP * .2); },   // 총공세 모든 피해 흡혈 20%
        amp(g: Game, a: MatchPlayer, v: MatchPlayer) { return ksPenK(g, a, v); },
        tick(g: Game, a: MatchPlayer) { if (ksAll(a)) a.hp = Math.min(a.hp, .65); },
      },
      // Q 은토포 강타: 맞히면 중첩(6초, 2개) → 다음 Q는 충격파(끌어당김 + 0.8초 기절). 재사용 대기는 추가 방어 · 마저로 줄고(가속 무시), 총공세면 33% 더
      Q: { cdFix: 1, ct: .4, cd(a: MatchPlayer) { const r = resB(a), c = Math.max(2, 3.5 - .0125 * Math.min(120, r.arm + r.mr)); return ksAll(a) ? Math.max(1.33, c * .67) : c; },
        modes: {
          n: { shape: 'line', r: 465, w: 150, need: (a: MatchPlayer) => stkN(a, 'ksq') < 2, fx: [{ dmg: 'Q' }, { slow: .8, dur: .5 }, ksM], after: [{ stack: 'ksq', n: 1, max: 2, dur: 6, if: (g: Game, c: any) => c.hits.length > 0 }, atkReset] },
          wave: { shape: 'line', r: 800, w: 150, spd: 1800, need: (a: MatchPlayer) => stkN(a, 'ksq') >= 2,
            fx: [{ dmg: 'Q' }, { cc: 'pull', dur: .65, d: 2 }, { cc: 'stun', dur: .8, delay: .5 }, ksM], after: [{ call(g: Game, c: any) { K.st(c.a).stk.ksq = { n: 0 }; } }, atkReset] },
        } },
      // W 길잡이: 0.4~1초 모으며 피해 감소 30%(총공세 75%) · 밀려나지 않음 → 돌진하며 지나간 적에게 피해 · 함께 밀고 기절 0.5~1.75초 (처음 0.9초 충전에 비례)
      //  총공세: 기절 대신 추가 고정 피해 (W 피해의 10%~80%, 충전 비례)
      W: { shape: 'line', r: 600, w: 200, ct: .4,
        self: [{ call(g: Game, c: any) {
          const a = c.a, t = K.t(g), ch = ksCh(g, a, c); c.ch = ch; a.castUntil = Math.max(a.castUntil || 0, t + ch);
          K.add(g, a, 'dr', ksAll(a) ? .75 : .3, ch, a, { id: 'ksWdr' }); K.add(g, a, 'unstop', 1, ch + .3, a, { id: 'ksWun' });
          K.later(g, t + ch, () => { if (a.dead) return; c.wFrom = [...a.pos]; K.dash(g, a, { dash: 'target', d: 4, gap: .4 }, c); });
        } }],
        fx: [{ call(g: Game, c: any, q: MatchPlayer) {
          const a = c.a, k = Math.min(1, c.ch / .9);
          K.later(g, K.t(g) + c.ch, () => {
            if (a.dead || q.dead || !(D(q, a) < 1.6 || (c.wFrom && Sim3.seg(c.wFrom, a.pos, q.pos) < 200 / 300 + .8))) return;
            hurtX(g, a, q, 'W', 'W');
            if (ksAll(a)) hurtX(g, a, q, 'W2', 'W', (.1 + .7 * k) / .8 / ksPenK(g, a, q));   // 고정 피해에는 방어구 관통 배율을 빼 준다
            else { K.push(g, a, q, { dir: 'away', d: 1 }, c); K.add(g, q, 'stun', 1, .5 + 1.25 * k, a, { id: 'ksW' }); }
            ksM.call(g, c, q);
          });
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'W', q)) + (ksAll(a) ? Sim3.frac(a, q, K.amt(a, 'W2', q, 'W')) * .6 : 0); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return ksAll(a) ? 0 : .15 * (Sim.isCarry(tg) ? 1.2 : 1); } },
      // E 발놀림: 지점 · 아군에게 돌진 + 보호막 (아군이면 같이). 총공세면 재사용 대기 절반
      E: { cd(a: MatchPlayer, r: number) { const c = [10, 9.5, 9, 8.5, 8][r - 1]; return ksAll(a) ? c! / 2 : c; },
        modes: {
          ally: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally', use: ['peel'], self: [{ dash: 'ally', d: 6 }, { shield: ksSh, rk: 'E', dur: 2, to: 'ally' }, { shield: ksSh, rk: 'E', dur: 2, if: (g: Game, c: any) => c.ally && c.ally !== c.a }] },
          go: { shape: 'target', r: 525, hit: 'sure', kind: 'dash', fx: [], self: [{ shield: ksSh, rk: 'E', dur: 2 }, { dash: 'target', d: 3.5, gap: 1 }],
            when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const tg = foes.filter((q: MatchPlayer) => D(q, a) > a.rng + .3 && D(q, a) < 525 / 150 + a.rng).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0]; return tg && a.hp > .35 ? { v: .18 + (tg.hp < .4 ? .12 : 0), tg, to: [...tg.pos] } : null; } },
        } },
      // R 총공세: 대상을 0.5초 묶고 시전 방향으로 300유닛 날려 보내며 그 뒤 175유닛으로 점멸 → 0.3초 기절
      //  대상 뒤 350유닛 안에 지형 벽이 있으면 벽 너머로(건너편 가장자리에서 450유닛) 날리고 100유닛 뒤로 점멸 → 띄움 0.264초 + 일격(추가 체력 5%) + 기절 0.5초
      //  뒤 15초 총공세: 체력 상한 65% · 추가 방어/마저 85% 잃음 · 공속 · 추가 방어구 관통 50% · 모든 피해 흡혈 20% · 기본 스킬 강화 · W 재사용 대기 초기화
      R: { shape: 'target', r: 350, hit: 'sure', ct: .4,
        self: [{ buff: 'unstop', v: 1, dur: .6 }],
        fx: [{ cc: 'root', dur: .5 }, { call(g: Game, c: any, q: MatchPlayer) { ksR(g, c, q); } }],
        after: [{ buff: 'ksAll', v: 1, dur: 15 }, { buff: 'as', v: (g: Game, c: any) => RK(c.a, 'R', [.4, .6, .8]), dur: 15 },
          { buff: 'armF', v: (g: Game, c: any) => -.85 * resB(c.a).arm, dur: 15 }, { buff: 'mrF', v: (g: Game, c: any) => -.85 * resB(c.a).mr, dur: 15 },
          { call(g: Game, c: any) { const a = c.a; a.hp = Math.min(a.hp, .65); a.mpCur = a.mpMax; a.cd2.W = K.t(g); if (stkN(a, 'ksq') >= 2) a.cd2.Q = K.t(g); K.st(a).stk.ksq = { n: 0 }; } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'R1', q, 'R')); },
        // 붙잡기 · 딜러 끊기 + 총공세 진입 자체의 가치 (싸움 중 몸이 성할 때)
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (Sim.isCarry(tg) ? .18 : .05) + (a.hp > .45 ? .12 : 0); } },
    });
    // 크산테 R 날리기: 지형 벽(스킬 벽 아님)만 넘긴다. 건너편이 없거나(맵 끝) 너무 두꺼우면 그냥 300유닛
    function ksR(g: Game, c: any, q: MatchPlayer) {
      const a = c.a, f = fOf(g, q) || c.f, dx = q.pos[0] - a.pos[0], dy = q.pos[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, ux = dx / Lh, uy = dy / Lh, at = (s: number) => [q.pos[0] + ux * s, q.pos[1] + uy * s];
      let w0 = null; for (let s = .25; s <= 350 / 150 + 1e-6; s += .25) if (Rift.wall(at(s))) { w0 = s; break; }
      let w1 = null; if (w0 != null) for (let s = w0; s <= w0 + 2000 / 150; s += .25) { const p = at(s); if (p[0]! < 1 || p[0]! > 99 || p[1]! < 1 || p[1]! > 99) break; if (!Rift.wall(p)) { w1 = s; break; } }
      if (w1 != null && !K.is(q, 'unstop', K.t(g))) {
        let s = w1 + 450 / 150; while (s > w1 && Rift.wall(at(s))) s -= .25;
        Sim3.move(g, q, at(s)); Sim3.move(g, a, at(s - 100 / 150));
        K.add(g, q, 'knockup', 1, .264, a, { id: 'ksR' }); K.hurt(g, a, q, K.amt(a, 'R1', q, 'R'), f, 'skill:R');
        K.later(g, K.t(g) + .25, () => { if (q.dead || a.dead) return; K.hurt(g, a, q, K.amt(a, 'R2', q, 'R'), fOf(g, q), 'skill:R'); K.add(g, q, 'stun', 1, .5, a, { id: 'ksR2' }); });
        return;
      }
      K.push(g, a, q, { dir: 'away', d: 2 }, c);
      Sim3.move(g, a, [q.pos[0] - ux * 175 / 150, q.pos[1] - uy * 175 / 150]);
      K.hurt(g, a, q, K.amt(a, 'R1', q, 'R'), f, 'skill:R');
      K.later(g, K.t(g) + .5, () => { if (!q.dead) K.add(g, q, 'stun', 1, .3, a, { id: 'ksR2' }); });
    }

    // 카이사: 플라즈마(평타 · W 중첩, 5번째에 잃은 체력 비례) · Q 미사일 6발(진화 12발) · W 공허추적자 · E 과충전(공속 · 진화 시 투명) · R 플라즈마 대상에게 돌진 + 보호막
    //  진화 조건: Q 아이템 · 성장 공격력 100 (1레벨 기본 공격력 뺀 몫) · W 아이템 주문력 100 · E 아이템 · 성장 공속 100%. 영구 스탯(CStats.now)만 보고 일시 버프는 빼며, 조건이 깨지면 진화도 풀린다
    const kaiEvo = (a: MatchPlayer, k: string) => { const A = CStats.now(a), b = CStats.of(a.c); if (!A || !b) return false; return k === 'Q' ? A.ad - b.ad >= 100 : k === 'W' ? A.ap >= 100 : bAS(a) >= 1; };
    const plasma = (g: Game, a: MatchPlayer, q: MatchPlayer, n: number) => {
      const s = K.mark(q, 'plasma', a), A = K.stat(a); let m = L(a, 4, 24) + L(a, 1, 6) * s + A.ap * (.12 + .03 * Math.min(4, s));
      K.addMark(g, a, q, 'plasR', 1, 1, 4);
      if (s + n >= 5) { K.takeMark(q, 'plasma', a); m += (1 - q.hp) * CStats.now(q).maxHP * (.15 + .06 * A.ap / 100); } else K.addMark(g, a, q, 'plasma', n, 5, 4);
      return m;
    };
    K.def('Kaisa', {
      P: { hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { ctx.r.m += plasma(g, a, v, 1); const t = K.t(g); if ((a.cd2.E || 0) > t) a.cd2.E -= .5; } },
      // Q 이케시아 폭우: 미사일이 주변 적에게 고르게 나뉜다. 한 대상에게 첫 발 100%, 다음부터 25% (데이터 값은 6발 단일 대상 합계 = 2.25발)
      Q: { shape: 'self', rad: 600, hit: 'sure',
        fx: [{ dmg: 'Q', xf: (g: Game, c: any) => { const m = (kaiEvo(c.a, 'Q') ? 12 : 6) / Math.max(1, c.hits.length); return (1 + (m - 1) * .25) / 2.25; } }] },
      W: { shape: 'line', r: 3000, w: 200, spd: 1750, stop: 1, ct: .4,
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.hurt(g, c.a, q, { m: plasma(g, c.a, q, kaiEvo(c.a, 'W') ? 3 : 2) }, c.f, 'skill:W'); } }, { dmg: 'W' }],
        after: [{ if: (g: Game, c: any) => c.hits.length > 0 && kaiEvo(c.a, 'W'), call(g: Game, c: any) { const t = K.t(g); c.a.cd2.W = t + (c.a.cd2.W - t) * .25; } }] },
      E: { shape: 'self', kind: 'self', use: ['buff'], v: .3, ct: .8,
        self: [{ buff: 'ms', v: .6, dur: 1 }, { buff: 'stealth', v: 1, dur: .5, if: (g: Game, c: any) => kaiEvo(c.a, 'E') }, { buff: 'as', v: (g: Game, c: any) => RK(c.a, 'E', [.4, .5, .6, .7, .8]), dur: 4, delay: .75 }] },
      // R 사냥본능: 4초 안에 플라즈마가 묻은 적 근처로 돌진 + 보호막 · 평타 초기화. 마무리 · 딜러 물기 · (위험할 때) 자리 옮기기
      R: { shape: 'target', r: 2250, hit: 'sure', kind: 'dash', fx: [],
        self: [{ shield: { b: [70, 90, 110], r: [[[90, 135, 180], 'ad'], [[120], 'ap']] }, rk: 'R', dur: 3 },
          { call(g: Game, c: any) { const tg = c.tg; if (tg) Sim3.moveToward(g, c.a, tg.pos, Math.max(0, D(tg, c.a) - Math.min(3.2, c.a.rng - .5))); } }, atkReset],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const R = 2250 / 150 + 1, L2 = foes.filter((q: MatchPlayer) => K.mark(q, 'plasR', a) && D(q, a) < R && D(q, a) > a.rng - .5); if (!L2.length) return null;
          const tg = L2.sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0];
          if (tg!.hp < .3 && a.hp > .25) return { v: .55, tg, to: [...tg!.pos] };
          if (f.size >= 4 && Sim.isCarry(tg) && tg!.hp < .6 && a.hp > .5) return { v: .4, tg, to: [...tg!.pos] };
          return null;
        } },
    });

    // 칼리스타: 뽑아내기 창 중첩(평타 · Q) · Q 처치하면 중첩 옮김 · W 혼의 표식(서약자와 같은 대상을 치면 최대 체력 비례) · E 창 뽑기(처치하면 초기화) · R 서약자 끌어와 던지기(띄움)
    //  전투 태세: 평타마다 짧은 도약 — 근접 적이 붙어 있으면 뒤로 225유닛(뒤쪽 최소 도약), 아니면 옆으로 뛰어 제자리 (위치 이득 없음)
    //  혼의 표식: 칼리스타와 서약자의 평타 · Q가 각자 표식(4초)을 남기고, 두 표식이 같은 대상에 모이면 터진다 (대상마다 6초에 한 번)
    //  설계: W 감시하는 혼(시야)은 운영 엔진의 시야 몫이라 교전에서 쓰지 않는다
    const oath = (g: Game, a: MatchPlayer) => { const k = K.st(a); if (!k.oath || k.oath.side !== a.side) k.oath = g.pl.find((q) => q.side === a.side && q !== a && q.role === 'SUP') || g.pl.find((q) => q.side === a.side && q !== a); if (k.oath) k.oath.kalOf = a; return k.oath; };
    const rend = (g: Game, a: MatchPlayer, q: MatchPlayer, n: number = 1) => K.addMark(g, a, q, 'rend', n, 254, 4);
    const tether = (a: MatchPlayer, o: MatchPlayer) => !!o && !o.dead && !a.dead && D(o, a) <= 1100 / 150;
    // 혼의 표식: by 'K' 칼리스타 · 'O' 서약자. 상대 표식이 이미 있으면 터진다 (반환 true)
    const soulMark = (g: Game, kal: MatchPlayer, v: MatchPlayer, by: string) => {
      if (K.mark(v, 'soulCd', kal)) return false;
      const mine = by === 'K' ? 'soulK' : 'soulO', other = by === 'K' ? 'soulO' : 'soulK';
      if (K.mark(v, other, kal)) { K.takeMark(v, other, kal); K.takeMark(v, mine, kal); K.addMark(g, kal, v, 'soulCd', 1, 1, 6); return true; }
      K.addMark(g, kal, v, mine, 1, 1, 4); return false;
    };
    // 서약자의 평타 (어느 챔피언이든): 엔진 평타 계기로 본다
    if (typeof Sim3 !== 'undefined' && Sim3.hook) Sim3.hook('hit', (g: Game, o: MatchPlayer, v: MatchPlayer, ctx: any) => {
      const kal = o && o.kalOf; if (!kal || kal.side !== o.side || !kal.k3 || kal.k3.oath !== o || !tether(kal, o) || !v || v.side === o.side) return;
      if (soulMark(g, kal, v, 'O')) { const d = K.amt(kal, 'W', v); if (d) K.hurt(g, kal, v, d, ctx && ctx.f, 'skill:W'); }
    });
    K.def('Kalista', {
      dm: { E2: { t: 'p', b: [7, 14, 21, 28, 35], r: [[[20, 25, 30, 35, 40], 'ad'], [[20], 'ap']] } },
      P: {
        init(g: Game, a: MatchPlayer) { oath(g, a); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          rend(g, a, v);
          const o = oath(g, a); if (!tether(a, o)) return;
          if (soulMark(g, a, v, 'K')) { const d = K.amt(a, 'W', v); if (d) ctx.r.m += d.m || 0; }
        },
        after(g: Game, a: MatchPlayer, v: MatchPlayer) {
          const t = K.t(g); if (a.dead || !K.canAct(a, t, 'dash')) return;
          const foes = foesOf(g, a); if (foes.some((q) => q.rng < 5 && D(q, a) < q.rng + .5)) K.dash(g, a, { dash: 'away', d: 225 / 150 }, { foes });
        },
      },
      Q: { shape: 'line', r: 1200, w: 80, spd: 2400, stop: 1, ct: .25,
        fx: [{ call(g: Game, c: any, q: MatchPlayer) {
          const n0 = K.mark(q, 'rend', c.a); hurtX(g, c.a, q, 'Q', 'Q');
          const o = oath(g, c.a); if (!q.dead && tether(c.a, o) && soulMark(g, c.a, q, 'K')) hurtX(g, c.a, q, 'W', 'W');
          if (!q.dead) { rend(g, c.a, q); return; }
          const nx = foesOf(g, c.a).filter((x) => x !== q && Sim3.seg(c.a.pos, Sim3.past(c.a.pos, q.pos, 1200 / 150), x.pos) < .9 && D(x, c.a) > D(q, c.a)).sort((x, y) => D(x, q) - D(y, q))[0];
          if (nx) rend(g, c.a, nx, n0 + 1);
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'Q', q)); } },
      W: { shape: 'point', r: 1400, kind: 'self', fx: [], need: () => false },   // 감시하는 혼: 시야만 (설계: 교전에 쓰지 않음)
      // E 뽑아내기: 창 1개 = E, 그 뒤 하나마다 E2. 둔화 2초. 처치하면 재사용 대기 초기화
      E: { shape: 'self', rad: 1100, hit: 'sure', ct: .25,
        hits(a: any, to: any, tg: any, foes: any) { return foes.filter((q: any) => K.mark(q, 'rend', a) && D(q, a) < 1100 / 150 + .8); },
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { const n = K.mark(q, 'rend', c.a); if (!n) return; K.takeMark(q, 'rend', c.a); const d1 = K.amt(c.a, 'E', q), d2 = K.amt(c.a, 'E2', q); K.hurt(g, c.a, q, { p: (d1.p || 0) + (d2.p || 0) * (n - 1) }, c.f, 'skill:E'); if (q.dead) c.killed = (c.killed || 0) + 1; } },
          { slow: .25, dur: 2 }],
        after: [{ if: (g: Game, c: any) => c.killed > 0, call(g: Game, c: any) { c.a.cd2.E = K.t(g); c.a.mpCur = Math.min(c.a.mpMax || 0, c.a.mpCur + RK(c.a, 'E', [10, 15, 20, 25, 30])); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const hs = foes.filter((q: MatchPlayer) => K.mark(q, 'rend', a) && D(q, a) < 1100 / 150 + .8); if (!hs.length) return null;
          let tot = 0, kill = 0; for (const q of hs) { const n = K.mark(q, 'rend', a), d1 = K.amt(a, 'E', q), d2 = K.amt(a, 'E2', q), fr = Sim3.frac(a, q, { p: (d1.p || 0) + (d2.p || 0) * (n - 1) }) * Sim3.mul(g, a, q, true); tot += Math.min(fr, q.hp); if (fr >= q.hp) kill++; }
          const leaving = hs.some((q: MatchPlayer) => D(q, a) > 1100 / 150 - .5);
          if (kill) return part({ v: .5 + tot, hits: hs, tg: hs[0], to: [...a.pos] });
          if (tot >= .3 || (leaving && tot > .12) || (a.hp < .3 && tot > .1)) return part({ v: .2 + tot, hits: hs, tg: hs[0], to: [...a.pos] });
          return null;
        } },
      // R 운명의 부름: 서약자를 1초 동안 데려와 무적 · 대상 지정 불가 → 가까운 적에게 날아가 주변을 띄운다 (1 / 1.5 / 2초). 위험한 서약자를 빼낼 때도
      R: { shape: 'self', kind: 'init', hit: 'sure', fx: [],
        self: [{ call(g: Game, c: any) {
          const a = c.a, o = oath(g, a), t = K.t(g); if (!o || o.dead) return;
          K.clear(o, (x: any) => K.CCT[x.type] && K.CCT[x.type].hard); o.cc = Math.min(o.cc || 0, t);
          K.add(g, o, 'untarget', 1, 1, a, { id: 'kalR' }); K.add(g, o, 'invuln', 1, 1, a, { id: 'kalR' });
          Sim3.move(g, o, a.pos);
          const tg = c.tg && c.tg.side !== a.side ? c.tg : null;
          K.later(g, t + 1, () => {
            if (o.dead) return;
            if (!tg || tg.dead) { Sim3.moveToward(g, o, Sim.fountain(o.side), 4); return; }
            Sim3.moveToward(g, o, tg.pos, Math.max(0, D(tg, o) - 1.2));
            foesOf(g, a).filter((q) => D(q, o) < 250 / 150 + 1).forEach((q) => K.add(g, q, 'knockup', 1, RK(a, 'R', [1, 1.5, 2]), a, { id: 'kalR' }));
          });
        } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const o = oath(g, a); if (!o || o.dead || D(o, a) > 1100 / 150 + 1) return null;
          if (o.hp < .25 && Sim3.incoming(g, o, foes) > 0) return { v: .55, tg: a, to: [...a.pos] };
          const tg = foes.filter((q: MatchPlayer) => D(q, a) < 1200 / 150).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0]; if (!tg || f.size < 4 || o.hp < .45) return null;
          const n = foes.filter((q: MatchPlayer) => D(q, tg) < 2.2).length;
          return { v: .3 + n * .1, tg, to: [...tg.pos] };
        } },
    });

    // 카르마: 1레벨부터 R(만트라) · 패시브(스킬이 챔피언을 맞힐 때마다 R 4초 감소) · Q 폭발(만트라: 폭발 지대 → 터짐) · W 연결 2초 뒤 속박(만트라: 회복 · 더 오래) · E 보호막(만트라: 주변 아군에게도)
    const mr = (a: MatchPlayer) => 1 + +(a.lvl >= 6) + +(a.lvl >= 11) + +(a.lvl >= 16);   // 만트라 랭크 (1 · 6 · 11 · 16레벨)
    const MX = (a: MatchPlayer, arr: number[]) => arr[mr(a) - 1];
    const mant = (a: MatchPlayer) => !!K.g && K.is(a, 'mantra', K.t(K.g));
    const unMant = { call(g: Game, c: any) { K.clear(c.a, (x: any) => x.type === 'mantra'); } };
    const kHits = (a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) => { const h = lineHits(a, to, 950, 120, foes)[0]; return h ? foes.filter((q: MatchPlayer) => Sim.dist(q.pos, h.pos) < 280 / 150 + .8) : []; };
    const kSh = { b: [80, 130, 180, 230, 280], r: [[[60], 'ap']] };
    K.def('Karma', {
      rLvl: 1, rFree: 1,
      P: { cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if ('QW'.includes(sk.key[0]) && hits.length) a.cd2.R = Math.max(K.t(g), (a.cd2.R || 0) - 4 * hits.length); } },
      Q: { modes: {
        n: { shape: 'line', r: 950, w: 120, spd: 1700, ct: .25, need: (a: MatchPlayer) => !mant(a), hits: kHits, fx: [{ dmg: 'Q' }, { slow: .4, dur: 1.5 }] },
        m: { shape: 'line', r: 950, w: 160, spd: 1700, ct: .25, need: (a: MatchPlayer) => mant(a), hits: kHits,
          fx: [{ dmg: 'Q' }, { call(g: Game, c: any, q: MatchPlayer) { hurtX(g, c.a, q, { t: 'm', b: [MX(c.a, [40, 100, 160, 220])], r: [[[30], 'ap']] }, 'Q'); } }, { slow: .5, dur: 1.5 },
            { delay: 1.5, if: (g: Game, c: any, q: MatchPlayer) => Sim.dist(q.pos, c.to) < 280 / 150 + 1.2, call(g: Game, c: any, q: MatchPlayer) { hurtX(g, c.a, q, { t: 'm', b: [MX(c.a, [40, 130, 220, 310])], r: [[[50], 'ap']] }, 'Q'); } }],
          after: [unMant], dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, { t: 'm', b: [MX(a, [80, 230, 380, 530])], r: [[[80], 'ap']] }, q)) * .8; } },
      } },
      // W 집중의 의지: 즉시 절반 → 2초 버티면 절반 더 + 속박
      W: { modes: {
        n: { shape: 'target', r: 675, hit: 'sure', ct: .25, need: (a: MatchPlayer) => !mant(a),
          fx: [{ dmg: 'W', x: .5 }, { delay: 2, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 1000 / 150 + 1, call(g: Game, c: any, q: MatchPlayer) { hurtX(g, c.a, q, 'W', 'W', .5); K.add(g, q, 'root', 1, RK(c.a, 'W', [1.6, 1.7, 1.8, 1.9, 2]), c.a); c.a.cd2.R = Math.max(K.t(g), (c.a.cd2.R || 0) - 4); } }] },
        m: { shape: 'target', r: 675, hit: 'sure', ct: .25, need: (a: MatchPlayer) => mant(a),
          fx: [{ dmg: 'W', x: .5 }, { delay: 2, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 1000 / 150 + 1, call(g: Game, c: any, q: MatchPlayer) { hurtX(g, c.a, q, 'W', 'W', .5); K.add(g, q, 'root', 1, RK(c.a, 'W', [1.6, 1.7, 1.8, 1.9, 2])! + MX(c.a, [.5, .75, 1, 1.25])!, c.a); kHeal(g, c.a); } }],
          self: [{ call(g: Game, c: any) { kHeal(g, c.a); } }], after: [unMant],
          bonus(g: Game, a: MatchPlayer) { return a.hp < .6 ? .15 : 0; } },
      } },
      E: { modes: {
        n: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally', need: (a: MatchPlayer) => !mant(a), self: [{ shield: kSh, rk: 'E', dur: 2.5, to: 'ally' }, { buff: 'ms', v: .4, dur: 2, to: 'ally' }] },
        m: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally', need: (a: MatchPlayer) => mant(a),
          self: [{ shield: kSh, rk: 'E', dur: 2.5, to: 'ally' }, { call(g: Game, c: any) { const al = c.ally || c.a; Sim.alive(g, c.a.side).filter((x: MatchPlayer) => Sim.dist(x.pos, al.pos) < 700 / 150 + .8).forEach((x: MatchPlayer) => { const v = K.healAmt(c.a, { b: [MX(c.a, [50, 100, 150, 200])], r: [[[45], 'ap']] }, x, 'R'); Sim3.addShield(g, x, v / CStats.now(x).maxHP, 2.5); K.add(g, x, 'ms', x === al ? .4 : .15, 2, c.a, { id: 'karE' }); }); } }],
          after: [unMant], v: .25 },
      } },
      // R 만트라: 8초 안에 다음 기본 스킬 강화. 싸움 중 쓸 만한 스킬이 있으면 켠다 (위급하면 W · E, 아니면 Q)
      R: { shape: 'self', kind: 'self', hit: 'sure', free: 1, cdFix: 0, cd(a: MatchPlayer) { return [40, 38, 36, 34][mr(a) - 1]; },
        self: [{ buff: 'mantra', v: 1, dur: 8 }], fx: [],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) { const t = K.t(g), near = foes.filter((q: MatchPlayer) => D(q, a) < 950 / 150 + 1); if (!near.length) return null; const up = (k: string) => (a.cd2[k] || 0) <= t; if (!up('Q') && !up('W') && !up('E')) return null; return { v: .3 + (f.size >= 4 ? .1 : 0), tg: a, to: [...a.pos] }; } },
    });
    function kHeal(g: Game, a: MatchPlayer) { const A = CStats.now(a); Sim3.heal(g, a, (1 - a.hp) * A.maxHP * (.17 + .01 * A.ap / 100)); }

    // 카서스: 패시브 죽은 뒤 7초 동안 스킬 (무적 · 이동 · 평타 불가) · Q 지연 폭발(혼자 맞으면 2배) · W 고통의 벽(마저 감소 · 둔화) · E 토글 오라 · R 3초 채널 뒤 모든 적 챔피언
    K.def('Karthus', {
      dm: { E: { t: 'm', b: [30, 50, 70, 90, 110], r: [[[20], 'ap']] } },   // 초당 (데이터는 n:3 묶음)
      P: { take(g: Game, src: any, v: any, ctx: any) { zombie(g, v, src, ctx, 7, ['root', 'disarm'], () => { K.st(v).tog.E = false; }); if (K.st(v).zomb && !K.st(v).tog.E) { K.st(v).tog.E = true; K.st(v).togAt = { ...(K.st(v).togAt || {}), E: K.t(g) }; } },
        death(g: Game, a: any) { K.st(a).zomb = 0; } },
      Q: { shape: 'circle', r: 875, rad: 160, land: .6, ct: .25, fx: [{ dmg: 'Q', xf: (g: Game, c: any) => (c.hits.length === 1 ? 2 : 1) }] },
      W: { shape: 'circle', r: 1000, rad: 450, ct: .25,
        fx: [{ debuff: 'mr', v: -.25, dur: 5 }, { call(g: Game, c: any, q: any) { const s = RK(c.a, 'W', [.4, .5, .6, .7, .8]); K.add(g, q, 'ms', -s!, 2.5, c.a, { id: 'karW1' }); K.add(g, q, 'ms', -s! / 2, 5, c.a, { id: 'karW2' }); } }],
        bonus(g: Game, a: any, tg: any) { return (tg.kind === 'dive' || tg.kind === 'bruiser') && D(tg, a) < 5 ? .12 : 0; } },
      E: { shape: 'self', rad: 550, kind: 'self', hit: 'sure', fx: [],
        toggle: { rad: 550, every: .5, cost: 42, linger: 1.5, fx: [{ dmg: 'E', x: .5 }] },
        when(g: Game, f: any, a: any, foes: any) { const n = foes.filter((q: any) => D(q, a) < 550 / 150 + .8).length; return n ? { v: .2 + n * .05, tg: a, to: [...a.pos] } : null; } },
      // R 진혼곡: 3초 뒤 (그사이 묶이면 끊김). 싸움 밖에서는 엔진 전역 궁 판단(globalUlts)이 쓴다
      R: { shape: 'global', global: 'all', r: 99999, hit: 'sure', ct: 3,
        fx: [{ delay: 3, call(g: Game, c: any, q: any) { const a = c.a, t0 = c.t0R; if (a.dead && !K.st(a).zomb) return; if ((a.cc || 0) > t0 + .1 && !K.st(a).zomb) return; if (!q.dead && !q.recall) hurtX(g, a, q, 'R', 'R'); } }],
        self: [{ call(g: Game, c: any) { c.t0R = K.t(g); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .85; } },
    });

    // 카사딘: 패시브 마법 피해 10% 감소 · Q 피해 + 마법 보호막 · W 평타 추가 피해(활성: 강화 평타) · E 스킬을 쓸 때마다 재사용 대기 감소 · R 점멸(중첩마다 피해 · 마나 2배)
    //  마법 피해 10% 감소: 받는 피해 계기에 피해 종류가 없어서 같은 효과의 마법 저항력으로 바꿔 매초 맞춘다 (마저 m이면 +(100+m)/9 → 관통이 없을 때 정확히 10%)
    const voidStone = (g: Game, a: any) => { const t = K.t(g), V = CStats.now(a); if (!V) return; const own = K.live(a, t).find((x: any) => x.id === 'voidStone'), mr = V.mr * (1 + K.sum(a, 'mr', t)) + K.sum(a, 'mrF', t) - (own ? own.v : 0); K.add(g, a, 'mrF', Math.max(0, (100 + mr) / 9), 1e7, a, { id: 'voidStone' }); };
    K.def('Kassadin', {
      dm: { W1: { t: 'm', b: [20], r: [[[10], 'ap']] }, W2: { t: 'm', b: [50, 75, 100, 125, 150], r: [[[80], 'ap']] }, R2: { t: 'm', b: [35, 45, 55], r: [[[7], 'ap'], [[1], 'mp']] } },
      P: { init(g: Game, a: any) { voidStone(g, a); }, tick(g: Game, a: any) { voidStone(g, a); }, fight(g: Game, a: any) { voidStone(g, a); },
        hit(g: Game, a: any, v: any, ctx: any) { if (ctx.emp !== 'W') { const d = K.amt(a, 'W1', v, 'W'); if (d) ctx.r.m += d.m; } },
        cast(g: Game, a: any, sk: any) { const t = K.t(g); if (sk.key !== 'E' && (a.cd2.E || 0) > t) a.cd2.E -= .75; } },
      Q: { shape: 'target', r: 650, spd: 1400, hit: 'sure', ct: .25,
        fx: [{ dmg: 'Q' }, { call(g: Game, c: any, q: any) { if (q.k3 && q.k3.chan) { q.k3.chan = null; q.castUntil = 0; } if (q.chan) { q.chan = null; q.castUntil = 0; } } }],
        self: [{ shield: { b: [80, 110, 140, 170, 200], r: [[[30], 'ap']] }, rk: 'Q', dur: 1.5 }] },
      W: { shape: 'self', kind: 'self', use: ['buff'], v: .3,
        self: [{ next: { n: 1, add: 'W2', dur: 5, fx: [{ call(g: Game, c: any) { c.a.mpCur = Math.min(c.a.mpMax, c.a.mpCur + (c.a.mpMax - c.a.mpCur) * RK(c.a, 'W', [.2, .225, .25, .275, .3])!); } }] } }, atkReset] },
      E: { shape: 'cone', r: 600, ang: 78, hit: 'sure', ct: .25, fx: [{ dmg: 'E' }, { slow: .7, dur: 1 }] },
      R: { cd: [5, 3.5, 2], need: (a: any) => a.mpCur >= CStats.cost(a, 'R') * DMath.pow(2, stkN(a, 'rift')),
        modes: {
          go: { shape: 'circle', r: 500, rad: 270, hit: 'sure', kind: 'dash', self: [{ dash: 'point', d: 500 / 150 }],
            fx: [{ dmg: 'R' }, { call(g: Game, c: any, q: any) { const n = stkN(c.a, 'rift'); if (n) hurtX(g, c.a, q, 'R2', 'R', n); } }],
            after: [{ call(g: Game, c: any) { c.a.mpCur = Math.max(0, c.a.mpCur - CStats.cost(c.a, 'R') * (DMath.pow(2, stkN(c.a, 'rift')) - 1)); } }, { stack: 'rift', n: 1, max: 4, dur: 15 }],
            dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'R2', q, 'R')) * stkN(a, 'rift'); } },
          run: { shape: 'self', kind: 'esc', use: ['escape'], self: [],   // 도주: 엔진 도주 이동(본진 쪽)으로
            after: [{ call(g: Game, c: any) { c.a.mpCur = Math.max(0, c.a.mpCur - CStats.cost(c.a, 'R') * (DMath.pow(2, stkN(c.a, 'rift')) - 1)); } }, { stack: 'rift', n: 1, max: 4, dur: 15 }] },
        } },
    });

    // 카타리나: 단검(Q · W가 떨어뜨림, 주우면 주변 베기 + E 재사용 대기 감소) · Q 튕기는 단검 · W 준비(이속 · 머리 위 단검) · E 순보(단검 · 적 옆으로) · R 죽음의 연꽃(채널: 가까운 3명) · 처치 관여 시 기본 스킬 15초 감소
    const dagger = (g: Game, a: any, pos: any, land: any) => { const t = K.t(g), k = K.st(a); k.units.push({ name: 'dagger', pos: Sim.clampP(pos), hp: 1, until: t + land + 4, land: t + land, S: {}, acc: 0 }); };
    const daggers = (a: any, t: any, soon: any = 0) => K.st(a).units.filter((u: any) => u.name === 'dagger' && u.until > t && u.land <= t + soon);
    const katPick = (g: Game, a: any, u: any) => {
      const t = K.t(g); u.until = 0;
      const A = K.stat(a), apr = a.lvl >= 16 ? 1 : a.lvl >= 11 ? .9 : a.lvl >= 6 ? .8 : .7;
      foesOf(g, a).filter((q) => D(q, a) < 340 / 150 + .8).forEach((q) => K.hurt(g, a, q, { m: L(a, 68, 240) + .6 * A.bonusAD + apr * A.ap }, fOf(g, q), 'skill:P'));
      const sk = Sim3.kit(a).find((s: any) => s.key === 'E'); if (sk && (a.cd2.E || 0) > t) a.cd2.E = Math.max(t, a.cd2.E - K.cdOf(a, sk) * (a.lvl >= 16 ? .96 : a.lvl >= 11 ? .9 : a.lvl >= 6 ? .84 : .78));
    };
    const katTop3 = (g: Game, c: any, q: any) => foesOf(g, c.a).filter((x) => D(x, c.a) < 550 / 150 + .8).sort((x, y) => D(x, c.a) - D(y, c.a)).slice(0, 3).includes(q);
    K.def('Katarina', {
      dm: { Rm: { t: 'm', b: [25, 37.5, 50], r: [[[19], 'ap']] }, Rp: { t: 'p', b: [0], r: [[[16], 'bad']] } },   // 단검 하나
      P: {
        tick(g: Game, a: any) { const t = K.t(g); for (const u of daggers(a, t)) if (Sim.dist(u.pos, a.pos) < 1.5) katPick(g, a, u); },
        kill(g: Game, a: any) { const t = K.t(g); for (const k of ['Q', 'W', 'E']) if ((a.cd2[k] || 0) > t) a.cd2[k] = Math.max(t, a.cd2[k] - 15); },
      },
      // Q 튕기는 칼날: 대상 + 근처 둘. 1초 뒤 대상 너머 350유닛에 단검
      Q: { shape: 'target', r: 625, spd: 1600, hit: 'sure', ct: .25,
        hits(a: any, to: any, tg: any, foes: any) { if (D(tg, a) > 625 / 150 + 1.3) return []; return [tg, ...foes.filter((q: any) => q !== tg && Sim.dist(q.pos, tg.pos) < 450 / 150).sort((x: any, y: any) => Sim.dist(x.pos, tg.pos) - Sim.dist(y.pos, tg.pos)).slice(0, 2)]; },
        fx: [{ dmg: 'Q' }],
        after: [{ call(g: Game, c: any) { const tg = c.tg; if (!tg) return; const dx = tg.pos[0] - c.a.pos[0], dy = tg.pos[1] - c.a.pos[1], Lh = DMath.hypot(dx, dy) || 1; dagger(g, c.a, [tg.pos[0] + dx / Lh * 2.33, tg.pos[1] + dy / Lh * 2.33], 1); } }] },
      W: { shape: 'self', kind: 'self', hit: 'sure', fx: [],
        self: [{ buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'W', [.5, .6, .7, .8, .9])! * .6, dur: 1.25 }, { call(g: Game, c: any) { dagger(g, c.a, [...c.a.pos], 1.25); } }],
        when(g: Game, f: any, a: any, foes: any) { const n = foes.filter((q: any) => D(q, a) < 3.5).length; return n ? { v: .25 + n * .05, tg: a, to: [...a.pos] } : null; } },
      // E 순보: 대상 근처 단검이 있으면 그 단검으로 (바로 주워 베기), 없으면 대상 뒤로. 가장 가까운 적에게 피해 · 평타 초기화
      E: { shape: 'target', r: 725, hit: 'sure',
        self: [{ call(g: Game, c: any) {
          const a = c.a, tg = c.tg, t = K.t(g); if (!tg) return;
          const u = daggers(a, t, .3).filter((x: any) => Sim.dist(x.pos, a.pos) < 725 / 150 + .5 && Sim.dist(x.pos, tg.pos) < 3.2).sort((x: any, y: any) => Sim.dist(x.pos, tg.pos) - Sim.dist(y.pos, tg.pos))[0];
          if (u) { Sim3.move(g, a, u.pos); katPick(g, a, u); }
          else { const dx = tg.pos[0] - a.pos[0], dy = tg.pos[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1; Sim3.move(g, a, [tg.pos[0] + dx / Lh * .7, tg.pos[1] + dy / Lh * .7]); }
        } }, atkReset],
        fx: [{ dmg: 'E' }],
        bonus(g: Game, a: any, tg: any) { const t = K.t(g); return daggers(a, t, .3).some((x: any) => Sim.dist(x.pos, tg.pos) < 3.2 && Sim.dist(x.pos, a.pos) < 725 / 150 + .5) ? .2 : 0; } },
      // R 죽음의 연꽃: 2.5초 채널, 0.166초마다 가장 가까운 셋에게 단검 (0.25초 틱에 1.5개) · 치유 감소
      R: { shape: 'self', rad: 550, hit: 'sure', kind: 'atk', chan: 2.5, every: .25, fx: [], dmgEst: () => 0,
        tick: [{ dmg: 'Rm', rk: 'R', x: 1.5, if: katTop3 }, { dmg: 'Rp', rk: 'R', x: 1.5, xf: (g: Game, c: any) => 1 + .5 * bAS(c.a), if: katTop3 }, { if: katTop3, call(g: Game, c: any, q: any) { q.gw = { v: .4, until: g.t + 3 }; } }] },
    });

    // 케일: 레벨 승천(1 열성 공속 중첩 · 6 원거리 525 · 11 불꽃 파도 · 16 사거리 625 · 열성 상시) · Q 둔화 + 방어 · 마저 감소 · W 회복 + 이속 · E 적중 시 추가 피해(활성: 잃은 체력 비례) · R 무적 2.5초 뒤 칼비
    const zeal = (a: MatchPlayer) => (a.lvl >= 16 ? 5 : stkN(a, 'zeal'));
    K.def('Kayle', {
      dm: { E: { t: 'm', b: [0], r: [[[8, 8.5, 9, 9.5, 10], 'tmiss', { ap: 1.5 }]] }, E1: { t: 'm', b: [15, 20, 25, 30, 35], r: [[[10], 'bad'], [[20], 'ap']] } },
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).rng0 = a.rng; },
        tick(g: Game, a: MatchPlayer) { const k = K.st(a); a.rng = Math.max(k.rng0 || 3.6, 3.6 + (a.lvl >= 16 ? 500 : a.lvl >= 6 ? 400 : 0) / 150); if (zeal(a) >= 5) K.add(g, a, 'ms', .1, 1.5, a, { id: 'exalt' }); },
        as(a: MatchPlayer, A: any, v: number) { const n = zeal(a); return n ? v * (1 + n * (.06 + .01 * A.ap / 100)) : v; },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          K.addStk(g, a, 'zeal', 1, 5, 5);
          const e = K.amt(a, 'E1', v, 'E'); if (e) ctx.r.m += e.m;
          if (a.lvl >= 11 && zeal(a) >= 5) { const A = ctx.A, w = { m: (L(a, 20, 41) + .1 * A.bonusAD + .25 * A.ap) * (ctx.crit ? 1 + A.critX : 1) }; ctx.r.m += w.m; foesOf(g, a).filter((q) => q !== v && Sim3.seg(a.pos, Sim3.past(a.pos, v.pos, 7), q.pos) < 1.2 && D(q, a) < 9).forEach((q) => K.hurt(g, a, q, w, ctx.f, 'skill:P')); }
        },
      },
      Q: { shape: 'line', r: 900, w: 150, spd: 1600, ct: .3,
        fx: [{ dmg: 'Q' }, { slow: .38, dur: 2 }, { debuff: 'arm', v: -.15, dur: 4 }, { debuff: 'mr', v: -.15, dur: 4 }] },
      W: { shape: 'ally', r: 900, hit: 'sure', kind: 'ally', to: 'ally', ct: .25,
        self: [{ heal: { b: [55, 80, 105, 130, 155], r: [[[25], 'ap']] }, rk: 'W', to: 'ally' }, { heal: { b: [55, 80, 105, 130, 155], r: [[[25], 'ap']] }, rk: 'W', if: (g: Game, c: any) => c.ally && c.ally !== c.a },
          { buff: 'ms', v: (g: Game, c: any) => RK(c.a, 'W', [.24, .28, .32, .36, .4]), dur: 2, to: 'ally' }, { buff: 'ms', v: .24, dur: 2 }] },
      // E 별빛 주문검: 다음 평타 잃은 체력 비례 (11레벨부터 대상 주변 폭발) · 평타 초기화
      E: { shape: 'self', kind: 'self', use: ['buff'], v: .3,
        self: [{ next: { n: 1, add: 'E', dur: 6, fx: [{ if: (g: Game, c: any) => c.a.lvl >= 11, call(g: Game, c: any, q: MatchPlayer) { foesOf(g, c.a).filter((x) => x !== q && D(x, q) < 300 / 150 + .8).forEach((x) => hurtX(g, c.a, x, 'E', 'E')); } }] } }, atkReset] },
      // R 신성한 심판: 자신 · 아군 2.5초 무적 → 주변 칼비. 위급한 아군 살리기 · 한타 한가운데에서 자신에게
      R: { shape: 'ally', r: 900, hit: 'sure', kind: 'ally', to: 'ally', ct: .5,
        self: [{ buff: 'invuln', v: 1, dur: 2.5, to: 'ally' },
          { call(g: Game, c: any) { const al = c.ally || c.a; K.later(g, K.t(g) + 2.5, () => { if (c.a.dead) return; foesOf(g, c.a).filter((q) => Sim.dist(q.pos, al.pos) < RK(c.a, 'R', [675, 675, 775])! / 150 + .8).forEach((q) => hurtX(g, c.a, q, 'R', 'R')); }); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) {
          const L2 = us.filter((q: MatchPlayer) => !q.dead && D(q, a) < 900 / 150 + 1 && q.hp < .3 && Sim3.incoming(g, q, foes) > 0).sort((x, y) => (Sim.isCarry(y) - Sim.isCarry(x)) || x.hp - y.hp);
          if (L2.length) return part({ v: .5, tg: L2[0], to: [...L2[0]!.pos], ally: [L2[0]] });
          const n = foes.filter((q: MatchPlayer) => D(q, a) < 675 / 150 + .8).length;
          if (f.size >= 4 && n >= 2 && Sim3.incoming(g, a, foes) > .03) return part({ v: .35 + n * .05, tg: a, to: [...a.pos], ally: [a] });
          return null;
        } },
    });

    // 케인: 변신(라아스트: 스킬 물리 피해 흡혈 · Q 최대 체력 비례 · W 띄움 · R 최대 체력 비례 + 회복 / 그림자 암살자: 싸움 시작 3초 추가 피해 · W 사거리 · R 사거리)
    //  변신 구슬: 챔피언에게 주는 피해 한 번마다(지속 피해 제외) 근접 2 · 원거리 3점, 처치 관여 근접 6 · 원거리 7점 × (3 → 30분 10.39). 싸움이 끝나면 줍는다
    //   한쪽마다 보너스 통(60점에서 시작, 챔피언 싸움 70초 밖이면 초당 0.8) — 구슬 몫만큼 통에 있으면 하나 더. 합 500점이면 본진에서 많은 쪽으로 변신 (8% 안이면 마지막에 친 쪽)
    const kForm = (a: any) => K.st(a).form || '';
    const kMelee = (q: any) => ((CStats.of(q.c) || {}).range || 500) < 300;
    const kOrb = (g: Game, a: any, q: any, n: any) => { const k = K.st(a), o = k.orb ||= { D: 0, S: 0, bD: 60, bS: 60, pend: [], last: 'D' }; if (k.form) return; const m = kMelee(q) ? 'D' : 'S'; o.pend.push([m, n[m === 'D' ? 0 : 1] * (3 + 7.39 * Math.min(1, g.t / 60 / 30))]); o.last = m; };
    const kOrbTick = (g: Game, a: any) => {
      const k = K.st(a), o = k.orb ||= { D: 0, S: 0, bD: 60, bS: 60, pend: [], last: 'D' }, t = K.t(g); if (k.form) return;
      if (t - (k.lastF ?? -99) > 70) { o.bD += .8; o.bS += .8; }
      if (!inFight(g, a)) { for (const [m, v] of o.pend) { o[m] += v; if (o['b' + m] >= v) { o[m] += v; o['b' + m] -= v; } } o.pend = []; }
      if (o.D + o.S >= 500 && !inFight(g, a) && Sim.dist(a.pos, Sim.fountain(a.side)) < 14) k.form = Math.abs(o.D - o.S) <= (o.D + o.S) * .08 ? o.last : o.D > o.S ? 'D' : 'S';
    };
    K.def('Kayn', {
      dm: { QD: { t: 'p', b: [0], r: [[[65], 'ad'], [[6], 'tmax', { bad: 3.5 }]] }, RD: { t: 'p', b: [0], r: [[[15], 'tmax', { bad: 10 }]] } },
      P: {
        tick(g: Game, a: any) { const k = K.st(a); if (inFight(g, a) && a.k3.fid) k.lastF = K.t(g); kOrbTick(g, a); },   // fid: 싸움 시작 계기(fight)가 이미 돈 뒤에만 — 같은 초에 먼저 적으면 싸움 시작 효과가 안 나왔다
        fight(g: Game, a: any) { const k = K.st(a), t = K.t(g); if (kForm(a) === 'S' && t - (k.lastF ?? -99) > 8) K.add(g, a, 'kaynS', 1, 3, a); },
        kill(g: Game, a: any, v: any) { kOrb(g, a, v, [6, 7]); },
        deal(g: Game, a: any, v: any, ctx: any) {
          const t = K.t(g); K.addMark(g, a, v, 'kaynR', 1, 1, 3.15);
          if (v.side !== a.side && ctx.fr > 0 && ctx.tag !== 'dot') kOrb(g, a, v, [2, 3]);
          if (kForm(a) === 'S' && K.is(a, 'kaynS', t)) ctx.fr *= 1 + L(a, .25, .45);
          if (kForm(a) === 'D' && /^skill/.test(ctx.tag || '') && !a.dead) Sim3.heal(g, a, ctx.fr * CStats.now(v).maxHP * .25);
        },
      },
      // Q 칼날 베기: 돌진하며 한 번 · 휘둘러 한 번 (데이터 값은 두 번 합)
      Q: { shape: 'circle', r: 500, rad: 350, hit: 'sure', kind: 'dash', self: [{ dash: 'point', d: 350 / 150 }],
        fx: [{ dmg: 'Q', x: .5, if: (g: Game, c: any) => kForm(c.a) !== 'D', ifEst: false }, { dmg: 'Q', x: .5, if: (g: Game, c: any) => kForm(c.a) !== 'D', ifEst: false }, { dmg: 'QD', x: 2, if: (g: Game, c: any) => kForm(c.a) === 'D', ifEst: false }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, kForm(a) === 'D' ? K.scale(K.amt(a, 'QD', q, 'Q'), 2) : K.amt(a, 'Q', q)); } },
      W: { shape: 'line', r: 900, w: 180, ct: .4,
        hits(a: any, to: any, tg: any, foes: any) { return lineHits(a, to, kForm(a) === 'S' ? 900 : 700, 180, foes); },
        fx: [{ dmg: 'W' }, { slow: .7, dur: 1.5 }, { cc: 'knockup', dur: 1, if: (g: Game, c: any) => kForm(c.a) === 'D' }] },
      // E 그림자 걸음: 이속 · 벽 통과 · 처음 벽(지형 · 스킬 벽)에 들어갈 때 회복 (싸움 중엔 1.5초). 쫓을 때 · 빠질 때
      //  1.5초 이속으로 닿는 거리(약 375유닛) 안에 벽이 있으면 들어가서 회복, 탁 트인 곳이면 회복 없음
      E: { shape: 'self', kind: 'self', hit: 'sure', fx: [], cd(a: any, r: any) { return kForm(a) === 'S' ? 10 : [21, 19, 17, 15, 13][r - 1]; },
        self: [{ buff: 'ms', v: (g: Game, c: any) => (kForm(c.a) === 'S' ? .7 : .4), dur: 1.5 },
          { call(g: Game, c: any) { const a = c.a, w = K.wallNear(g, a.pos, 375 / 150); if (!w) return; K.later(g, K.t(g) + .5, () => { if (!a.dead) Sim3.heal(g, a, K.healAmt(a, { b: [90, 100, 110, 120, 130], r: [[[45], 'bad']] }, a, 'E')); }); } }],
        when(g: Game, f: any, a: any, foes: any) { const n = foes.filter((q: any) => D(q, a) < 3).length; if (a.hp < .35 && n) return { v: .3, tg: a, to: [...a.pos] }; const run = foes.find((q: any) => q.hp < .3 && D(q, a) > a.rng + 1 && D(q, a) < 8); return run ? { v: .22, tg: a, to: [...a.pos] } : null; } },
      // R 공간 침입: 3초 안에 피해를 준 적 몸속으로 (대상 지정 불가 1.5초) → 나오며 피해 (라아스트: 최대 체력 비례 + 회복)
      R: { shape: 'target', r: 550, hit: 'sure', kind: 'dash',
        hits(a: any, to: any, tg: any) { return K.mark(tg, 'kaynR', a) && D(tg, a) < (kForm(a) === 'S' ? 750 : 550) / 150 + 1.3 ? [tg] : []; },
        self: [{ buff: 'untarget', v: 1, dur: 1.5 }, { dash: 'target', d: 6, gap: 0 }],
        fx: [{ delay: 1.5, always: 1, call(g: Game, c: any, q: any) { if (q.dead || c.a.dead) return; if (kForm(c.a) === 'D') { hurtX(g, c.a, q, 'RD', 'R'); Sim3.heal(g, c.a, CStats.now(q).maxHP * (.1125 + .075 * K.stat(c.a).bonusAD / 100)); } else hurtX(g, c.a, q, 'R', 'R'); } }],
        when(g: Game, f: any, a: any, foes: any) {
          const L2 = foes.filter((q: any) => K.mark(q, 'kaynR', a) && D(q, a) < (kForm(a) === 'S' ? 750 : 550) / 150 + 1.3); if (!L2.length) return null;
          const tg = L2.sort((x: any, y: any) => x.hp - y.hp)[0], d = K.amt(a, kForm(a) === 'D' ? 'RD' : 'R', tg, 'R'), fr = Sim3.frac(a, tg, d) * Sim3.mul(g, a, tg, true);
          if (fr >= tg.hp * .9) return part({ v: .6, tg, to: [...tg.pos], hits: [tg] });
          if (a.hp < .3 && Sim3.incoming(g, a, foes) > .04) return part({ v: .5, tg, to: [...tg.pos], hits: [tg] });
          return null;
        } },
    });

    // 케넨: 폭풍의 표식 3개 → 기절 1.25초(6초 안에 다시면 0.5초) + 기력 25 · Q 표창 · W 평타 5번째 강화(활성: 표식 대상에게) · E 번개 질주(통과 피해 → 공속) · R 폭풍(3초, 0.5초마다 번개)
    const storm = { call(g: Game, c: any, q: MatchPlayer) { const a = c.a, n = K.addMark(g, a, q, 'storm', 1, 3, 6); if (n < 3) return; K.takeMark(q, 'storm', a); K.add(g, q, 'stun', 1, K.mark(q, 'stormCd', a) ? .5 : 1.25, a, { id: 'storm' }); K.addMark(g, a, q, 'stormCd', 1, 1, 6); a.en = Math.min(200, (a.en || 0) + 25); } };
    K.def('Kennen', {
      dm: { W2: { t: 'm', b: [35, 45, 55, 65, 75], r: [[[80, 90, 100, 110, 120], 'bad'], [[35], 'ap']] } },
      P: { hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { const n = K.addStk(g, a, 'surge', 1, 5); if (n >= 5) { K.st(a).stk.surge = { n: 0 }; const d = K.amt(a, 'W2', v, 'W'); if (d) ctx.r.m += d.m; storm.call(g, { a, f: ctx.f }, v); } } },
      Q: { shape: 'line', r: 1050, w: 100, spd: 1700, stop: 1, ct: .175, fx: [{ dmg: 'Q' }, storm] },
      W: { shape: 'self', rad: 775, hit: 'sure', ct: .25,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const t = K.t(K.g), R = K.is(a, 'kenR', t); return foes.filter((q: MatchPlayer) => D(q, a) < 775 / 150 + .8 && (K.mark(q, 'storm', a) || (R && D(q, a) < 550 / 150 + .8))); },
        fx: [{ dmg: 'W' }, storm] },
      E: { modes: {
        go: { shape: 'line', r: 600, w: 200, hit: 'sure', kind: 'dash', self: [{ dash: 'target', d: 4, gap: -1 }],
          hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return D(tg, a) < 600 / 150 + .5 ? lineHits(a, to, 700, 200, foes) : []; },
          fx: [{ dmg: 'E' }, storm], after: [{ if: (g: Game, c: any) => c.hits.length > 0, call(g: Game, c: any) { c.a.en = Math.min(200, (c.a.en || 0) + 40); } },
            { buff: 'as', v: (g: Game, c: any) => RK(c.a, 'E', [.4, .5, .6, .7, .8]), dur: 4, delay: .75 }, { buff: 'asUncap', v: 1, dur: 4, delay: .75 }] },
        run: { shape: 'self', kind: 'esc', use: ['escape'], self: [{ buff: 'ms', v: 1, dur: 2 }] },
      } },
      // R 번개 폭풍: 3초 동안 0.5초마다 주변 모두에게 번개 (같은 대상이 맞을수록 한 번에 10%씩 강해져 최대 150%) · 방어 · 마저. 폭풍만으로는 표식 3개까지(기절 한 번)
      //  데이터 R = 한 대상이 여섯 번 다 맞은 합 (1 + 1.1 + … + 1.5 = 7.5번 몫)
      R: { shape: 'self', rad: 550, kind: 'self', hit: 'sure', ct: .25, fx: [],
        self: [{ buff: 'kenR', v: 1, dur: 3 }, { buff: 'armF', v: (g: Game, c: any) => RK(c.a, 'R', [20, 40, 60]), dur: 3 }, { buff: 'mrF', v: (g: Game, c: any) => RK(c.a, 'R', [20, 40, 60]), dur: 3 },
          { zone: { rad: 550, dur: 3, every: .5, at: 'self', follow: 1, fx: [{ dmg: 'R', xf: (g: Game, c: any, q: MatchPlayer) => (1 + .1 * Math.min(5, c.zone.hitN.get(q) - 1)) / 7.5 }, { if: (g: Game, c: any, q: MatchPlayer) => c.zone.hitN.get(q) <= 3, ...storm }] } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < 550 / 150 + .3).length; if (n >= 2 || (n && f.size <= 3 && foes.some((q: MatchPlayer) => D(q, a) < 3 && q.hp < .5))) return { v: .35 + n * .1, tg: a, to: [...a.pos] }; return null; } },
    });

    // 카직스: 고립된 대상(주변 500 안에 아군 없음) · 패시브 보이지 않는 위협(R · 싸움 시작 시 다음 평타 추가 피해 + 둔화) · R 랭크마다 진화
    //  설계: 진화 순서는 선수가 고르는 것 — 프로 표준 순서(6 Q · 11 E · 16 W)로 고정
    const iso = (g: Game, q: any) => !g.pl.some((x) => x.side === q.side && x !== q && !x.dead && Sim.dist(x.pos, q.pos) < 500 / 150);
    const evo = (a: any, k: any) => (({ Q: 6, E: 11, W: 16 }) as Dict)[k] <= a.lvl;
    K.def('Khazix', {
      P: {
        tick(g: Game, a: any) { if (inFight(g, a) && a.k3.fid) K.st(a).lastF = K.t(g); },   // 케인과 같은 이유 (싸움 시작 계기보다 먼저 적지 않게)
        fight(g: Game, a: any) { const k = K.st(a), t = K.t(g); if (t - (k.lastF ?? -99) > 6) K.add(g, a, 'unseen', 1, 10, a); },
        hit(g: Game, a: any, v: any, ctx: any) { if (!K.is(a, 'unseen', K.t(g))) return; K.clear(a, (x: any) => x.type === 'unseen'); ctx.r.m += L(a, 17, 136) + .5 * ctx.A.bonusAD; K.add(g, v, 'ms', -.25, 2, a, { id: 'khaP' }); },
        kill(g: Game, a: any) { if (evo(a, 'E')) a.cd2.E = K.t(g); },
      },
      Q: { shape: 'target', r: 375, hit: 'sure', ct: .25,
        fx: [{ dmg: 'Q', xf: (g: Game, c: any, q: any) => (iso(g, q) ? 2.1 : 1) }],
        after: [{ if: (g: Game, c: any) => evo(c.a, 'Q') && c.tg && iso(g, c.tg), call(g: Game, c: any) { const t = K.t(g); c.a.cd2.Q = t + (c.a.cd2.Q - t) * .55; } }],
        bonus(g: Game, a: any, tg: any) { return iso(g, tg) ? .1 : 0; } },
      W: { shape: 'line', r: 1025, w: 140, spd: 1700, stop: 1, ct: .25,
        hits(a: any, to: any, tg: any, foes: any) { const L2 = evo(a, 'W') ? foes.filter((q: any) => D(q, a) < 1025 / 150 + .5 && Math.abs(DMath.atan2(q.pos[1] - a.pos[1], q.pos[0] - a.pos[0]) - DMath.atan2(to[1] - a.pos[1], to[0] - a.pos[0])) < .45) : lineHits(a, to, 1025, 140, foes); const h = L2.sort((x: any, y: any) => D(x, a) - D(y, a))[0]; return h ? foes.filter((q: any) => Sim.dist(q.pos, h.pos) < 275 / 150 + .8 || (evo(a, 'W') && L2.includes(q))) : []; },
        fx: [{ dmg: 'W' }, { if: (g: Game, c: any) => evo(c.a, 'W'), call(g: Game, c: any, q: any) { K.add(g, q, 'ms', iso(g, q) ? -.6 : -.4, 2, c.a, { id: 'khaW' }); } }],
        after: [{ if: (g: Game, c: any) => c.hits.some((q: any) => D(q, c.a) < 275 / 150 + .8), heal: { b: [55, 75, 95, 115, 135], r: [[[50], 'ap']] }, rk: 'W' }] },
      E: { shape: 'circle', r: 900, rad: 300, hit: 'sure', use: ['escape', 'always'],
        hits(a: any, to: any, tg: any, foes: any) { return D(tg, a) < (evo(a, 'E') ? 900 : 700) / 150 + 1 ? foes.filter((q: any) => Sim.dist(q.pos, tg.pos) < 300 / 150 + .8) : []; },
        self: [{ dash: 'target', d: 900 / 150, gap: .6 }], fx: [{ dmg: 'E' }],
        bonus(g: Game, a: any, tg: any) { return (iso(g, tg) ? .1 : 0) + (tg.hp < .35 ? .1 : 0); } },
      // R 공허의 습격: 1.25초 투명 + 이속 40% · 보이지 않는 위협. 2초 뒤부터 12초 안에 한 번 더
      //  투명은 은신 상태 (대상 지정 스킬 · 평타만 못 노린다, 범위 스킬은 맞는다)
      R: { win: 12, stages: [
        { shape: 'self', kind: 'self', hit: 'sure', fx: [], self: [{ buff: 'stealth', v: 1, dur: 1.25 }, { buff: 'ms', v: .4, dur: 1.25 }, { buff: 'unseen', v: 1, dur: 10 }],
          when(g: Game, f: any, a: any, foes: any) { const n = foes.filter((q: any) => D(q, a) < 6).length; if (!n) return null; return a.hp < .35 ? { v: .45, tg: a, to: [...a.pos] } : foes.some((q: any) => D(q, a) < 5 && (iso(g, q) || q.hp < .5)) ? { v: .35, tg: a, to: [...a.pos] } : null; } },
        { shape: 'self', kind: 'self', hit: 'sure', fx: [], gap: 2, self: [{ buff: 'stealth', v: 1, dur: 1.25 }, { buff: 'ms', v: .4, dur: 1.25 }, { buff: 'unseen', v: 1, dur: 10 }],
          when(g: Game, f: any, a: any, foes: any) { const n = foes.filter((q: any) => D(q, a) < 6).length; return n && (a.hp < .4 || foes.some((q: any) => D(q, a) < 4 && q.hp < .45)) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
      ] },
    });

    // 킨드레드: 사냥 표식(처치 · 정글로 중첩 → 사거리) · Q 도약 화살 3발 + 공속 · W 늑대 지역(늑대가 공격, 안에선 Q 재사용 대기 고정) · E 3타째 늑대 덮치기 · R 양의 안식처(4초 동안 체력 10% 아래로 안 떨어짐 → 회복)
    //  늑대 표식: 3:15부터 상대 정글 대형 몬스터 하나를 180초 표식 (표식 0: 바위게 · 1~3: 바위게 · 칼날부리 · 두꺼비 · 4~7: 돌거북 · 블루 · 늑대 · 레드 · 8+: 용 · 전령 · 바론).
    //   킨드레드가 근처에서 그 캠프를 잡으면(오브젝트는 우리 팀이 잡으면) 중첩. 잡거나 끝나면 45초 뒤 다음 표식. 캠프 상태(g.camps)가 없는 경기면 없다
    //  사냥꾼의 활력: 27유닛 이동마다 1 · 평타마다 5 (최대 100) → 다음 평타가 잃은 체력 비율만큼 47~81 회복
    //  안식처: 안의 모든 유닛(적 포함) 체력이 10% 아래로 내려가지 않는다 (받는 피해를 문턱까지 깎는다 · 끌어올리지는 않음) → 끝나면 안에 있는 유닛 회복
    const kMarks = (a: any) => K.st(a).marks || 0;
    const wolfObj = (g: Game, side: any) => { const s = g.side && g.side[side]; return s ? (s.drag || []).length + (s.elder || 0) + (s.herald || 0) + (s.baron || 0) : 0; };
    const wolfTick = (g: Game, a: any, k: any, t: any) => {
      if (!g.camps || typeof Rift === 'undefined') return;
      const w = k.wolfM;
      if (w) {
        const done = w.key === 'obj' ? wolfObj(g, a.side) > w.at0 : (g.camps[w.key] && g.camps[w.key].at !== w.at0);
        if (done) {
          const mine = w.key === 'obj' ? !a.dead && !a.recall : g.camps[w.key].by === a.side && !a.dead && Sim.dist(a.pos, Rift.pos(w.key)) < 12;
          if (mine) k.marks = kMarks(a) + 1;
          k.wolfM = null; k.wolf = t + 45;
        } else if (t >= w.until) { k.wolfM = null; k.wolf = t + 45; }
        return;
      }
      if (t < k.wolf) return;
      const m = kMarks(a), e = a.side === 'B' ? 'r' : 'b';
      if (m >= 8) { k.wolfM = { key: 'obj', at0: wolfObj(g, a.side), until: t + 180 }; return; }
      const L2 = (m === 0 ? ['CRt', 'CRb'] : m <= 3 ? ['CRt', 'CRb', e + 'JR', e + 'JG'] : [e + 'JK', e + 'JB', e + 'JW', e + 'JD']).filter((x) => g.camps[x] && Sim3.campUp(g, x) && Rift.pos(x));
      if (!L2.length) return;
      const key = L2[Math.floor(g.r() * L2.length)]; k.wolfM = { key, at0: g.camps[key!].at, until: t + 180 };
    };
    // 안식처 문턱: 어느 챔피언이 맞든 (받는 피해 계기)
    if (typeof Sim3 !== 'undefined' && Sim3.hook) Sim3.hook('take', (g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) => {
      if (!v.k3 || !(ctx.fr > 0) || !K.is(v, 'kinR', K.t(g))) return;
      const sh = v.sh && v.sh.until > g.t ? v.sh.v : 0; ctx.fr = Math.min(ctx.fr, Math.max(0, v.hp + sh - .1 - 1e-6));
    });
    const wolfIn = (a: any, t: any) => K.st(a).units.some((u: any) => u.name === 'wolf' && u.until > t && Sim.dist(u.pos, a.pos) < 800 / 150 + .5);
    K.def('Kindred', {
      P: {
        init(g: Game, a: any) { const k = K.st(a); k.rng0 = a.rng; k.marks = k.marks || 0; k.hunt = 0; k.wolf = 195; k.vig = 0; k.lp = [...a.pos]; },
        tick(g: Game, a: any) {
          const k = K.st(a), t = g.t, m = kMarks(a);
          a.rng = (k.rng0 || a.rng) + (m >= 4 ? Math.min(250, 75 + 25 * Math.floor((m - 4) / 3)) / 150 : 0);
          if (t >= 120 && t - k.hunt >= 75) { k.hunt = t; const L2 = foesOf(g, a); const q = L2[Math.floor(g.r() * L2.length)]; if (q) K.addMark(g, a, q, 'kinH', 1, 1, 75); }
          wolfTick(g, a, k, t);
          if (k.lp) k.vig = Math.min(100, (k.vig || 0) + Math.min(7, Sim.dist(k.lp, a.pos)) * 150 / 27); k.lp = [...a.pos];   // 귀환 · 부활 순간이동은 걸음으로 치지 않게 1초에 7칸까지
        },
        kill(g: Game, a: any, v: any) { if (K.mark(v, 'kinH', a)) { K.takeMark(v, 'kinH', a); K.st(a).marks = kMarks(a) + 1; } },
        hit(g: Game, a: any, v: any, ctx: any) {
          const kv = K.st(a); if ((kv.vig || 0) >= 100) { if (a.hp < 1) { Sim3.heal(g, a, L(a, 47, 81) * (1 - a.hp)); kv.vig = 0; } } else kv.vig = Math.min(100, (kv.vig || 0) + 5);
          if (!K.mark(v, 'kinE', a)) return;
          const n = K.addMark(g, a, v, 'kinE', 1, 4, 4); if (n < 4) return;
          K.takeMark(v, 'kinE', a); hurtX(g, a, v, { t: 'p', b: [80, 110, 140, 170, 200], r: [[[100], 'bad'], [[5 + .5 * kMarks(a)], 'tmiss']] }, 'E');
        },
      },
      // Q 화살 세례: 짧게 도약(멀면 다가가고 가까우면 물러난다) · 가까운 셋에게 화살 · 공속 · 평타 초기화
      Q: { shape: 'self', rad: 600, hit: 'sure', cd(a: any, r: any) { return K.g && wolfIn(a, K.t(K.g)) ? RK(a, 'W', [4, 3.5, 3, 2.5, 2]) : 9; },
        hits(a: any, to: any, tg: any, foes: any) { return foes.filter((q: any) => D(q, a) < a.rng + 2).sort((x: any, y: any) => D(x, a) - D(y, a)).slice(0, 3); },
        self: [{ call(g: Game, c: any) { const a = c.a, tg = c.tg; if (tg && D(tg, a) > a.rng) Sim3.moveToward(g, a, tg.pos, 2); else K.dash(g, a, { dash: 'away', d: 2 }, c); } }, { buff: 'as', v: (g: Game, c: any) => .35 + .05 * kMarks(c.a), dur: 4 }, atkReset],
        fx: [{ dmg: 'Q' }] },
      W: { shape: 'circle', r: 500, rad: 800, hit: 'sure', kind: 'self', fx: [],
        self: [{ summon: { name: 'wolf', at: 'to', dur: 8.5, follow: false, max: 1, rng: 800 / 150, tank: false, dmg: (a: any, A: any, v: any) => K.amt(a, { t: 'm', b: [25, 30, 35, 40, 45], r: [[[20], 'bad'], [[20], 'ap'], [[1.5 + kMarks(a)], 'tcur']] }, v, 'W'), as: (a: any) => .9 * (1 + .25 * bAS(a)) } },
          { call(g: Game, c: any) { const t = K.t(g), q = RK(c.a, 'W', [4, 3.5, 3, 2.5, 2]); if ((c.a.cd2.Q || 0) > t + q) c.a.cd2.Q = t + q; } }],
        when(g: Game, f: any, a: any, foes: any) { const tg = foes.filter((q: any) => D(q, a) < 500 / 150 + 800 / 150).sort((x: any, y: any) => D(x, a) - D(y, a))[0]; if (!tg) return null; const at = D(tg, a) < 500 / 150 ? [...tg.pos] : Sim3.past(a.pos, tg.pos, 500 / 150); return { v: .3, tg, to: at }; } },
      E: { shape: 'target', r: 500, hit: 'sure', ct: .25,
        hits(a: any, to: any, tg: any) { return D(tg, a) < Math.min(750, 500 + 25 * kMarks(a)) / 150 + 1.3 ? [tg] : []; },
        fx: [{ call(g: Game, c: any, q: any) { K.add(g, q, 'ms', -(.3 + .05 * K.stat(c.a).ap / 100), 1, c.a, { id: 'kinE' }); K.takeMark(q, 'kinE', c.a); K.addMark(g, c.a, q, 'kinE', 1, 4, 4); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, { t: 'p', b: [80, 110, 140, 170, 200], r: [[[100], 'bad'], [[5 + .5 * kMarks(a)], 'tmiss']] }, q, 'E')) * .8; } },
      R: { shape: 'self', rad: 535, kind: 'self', hit: 'sure', ct: .25, fx: [],
        self: [{ zone: { rad: 535, dur: 4, every: .25, at: 'to', fx: [{ call: (g: Game, c: any, q: any) => keep(g, c.a, q) }], ally: [{ call: (g: Game, c: any, q: any) => keep(g, c.a, q) }] } },
          { call(g: Game, c: any) { const at = [...c.a.pos]; g.pl.filter((q) => !q.dead && Sim.dist(q.pos, at) < 535 / 150 + .8).forEach((q) => keep(g, c.a, q)); K.later(g, K.t(g) + 4, () => { const t = K.t(g); g.pl.filter((q) => !q.dead && !K.untargetable(q, t) && Sim.dist(q.pos, at) < 535 / 150 + .8).forEach((q) => Sim3.heal(g, q, RK(c.a, 'R', [225, 300, 375]))); }); } }],
        when(g: Game, f: any, a: any, foes: any, us: any) {
          const L2 = us.filter((q: any) => !q.dead && D(q, a) < 535 / 150 + .5 && q.hp < .22 && Sim3.incoming(g, q, foes) > 0);
          return L2.length ? { v: .5 + .1 * L2.length + (L2.some((q: any) => Sim.isCarry(q)) ? .1 : 0), tg: a, to: [...a.pos] } : null;
        } },
    });
    function keep(g: Game, a: any, q: any) { if (!q.dead) K.add(g, q, 'kinR', 1, .3, a, { id: 'kinR' }); }

    // 클레드: 스칼 탑승(스칼 체력이 먼저 깎임 → 0이면 내려 권총 · 용기 100이면 다시 탑승) · Q 덫 줄(1.75초 버티면 끌기) / 내리면 권총(충전 2) · W 폭력 성향(4연타 공속 · 4타 추가) · E 마상 돌격(표식이면 한 번 더) · R 돌격!!!(싸움 안에서만)
    //  스칼: 체력 400~1400(레벨) + 클레드의 추가 체력 전부. 클레드 자신은 기본 체력만(추가 체력 없음) → 내린 상태에서 받는 피해를 (엔진 최대 체력 / 클레드 기본 체력) 배로
    //  내린 상태: 근처 적 챔피언이 있으면 이속 70~155 · 추가 방어 · 마저 4(+추가 체력 1%) × (1 + 근처 적 챔피언당 30%), 최대 10(+2.5%) · 챔피언 평타 85/90/95/100%
    //  용기: 챔피언 평타 15 · 미니언 처치 5 · 권총 한 알 5(최대 25) · 본진에서는 바로 차오른다(0.25초에 25). 100이면 스칼이 40/50/60/70% 체력으로 돌아온다
    //   본진 밖에서 다시 탔으면 30초 동안 본진 밖에서 용기를 얻지 못한다 (겁먹은 스칼)
    //  엔진 한계: 탄 · 내린 상태의 기본 사거리 · 기본 이속 차이 (챔피언 스탯 표가 한 벌뿐)
    const kT = (a: MatchPlayer) => (a.lvl >= 16 ? 3 : a.lvl >= 11 ? 2 : a.lvl >= 6 ? 1 : 0);
    const kBase = (a: MatchPlayer) => { const b = CStats.of(a.c); return b.hp + b.hpL * CStats.grow(a.lvl); };
    const skMax = (a: MatchPlayer) => { const A = CStats.now(a); return L(a, 400, 1400) + Math.max(0, (A ? A.maxHP : 0) - kBase(a)); };
    const atBase = (a: MatchPlayer) => Sim.dist(a.pos, Sim.fountain(a.side)) < 14;
    const mount = (g: Game, a: MatchPlayer, f: number) => { const k = K.st(a); k.form = ''; k.sk = skMax(a) * f; k.cour = 0; a.cd2.Q = 0; a.cd2.E = 0; };
    const courage = (g: Game, a: MatchPlayer, n: number, home?: number) => { const k = K.st(a); if (k.form !== 'U' || (!home && (k.fray || 0) > K.t(g))) return; k.cour += n; if (k.cour >= 100) { mount(g, a, [.4, .5, .6, .7][kT(a)]!); if (!home) k.fray = K.t(g) + 30; } };
    // 권총 다섯 알(원뿔 40도): 대상에 닿는 알 수는 거리로 (몸통 + 알 폭 약 210유닛을 알 사이 간격으로 나눔)
    const pellets = (from: number[], q: MatchPlayer) => { const d = Math.max(.3, Sim.dist(from, q.pos)), gap = d * (40 * Math.PI / 180) / 4; return Math.max(1, Math.min(5, 1 + Math.floor(210 / 150 / gap))); };
    // 돌격 시간(초): 이속이 3초 동안 950까지 오른다고 보고 거리로 되짚는다
    const chargeT = (a: MatchPlayer, d: number) => { const A = CStats.now(a), v0 = Math.min(900, (A && A.ms) || 345), ac = (950 - v0) / 3, s = Math.max(0, d) * 150, s3 = v0 * 3 + ac * 4.5; return s >= s3 ? 3 + (s - s3) / 950 : (-v0 + Math.sqrt(v0 * v0 + 2 * ac * s)) / ac; };
    K.def('Kled', {
      forms: 1, alt: 'U',
      dm: { Q2: { t: 'p', b: [63, 90, 117, 144, 171], r: [[[117], 'bad']] }, W: { t: 'p', b: [20, 30, 40, 50, 60], r: [[[4.5, 5, 5.5, 6, 6.5], 'tmax', { bad: 2, bhp: .4 }]] },
        R: { t: 'm', b: [0], r: [[[12, 18, 24], 'tmax', { bad: 9 }]] } },   // 권총은 다섯 알 다 맞은 합(1 + 0.2 × 4) · 돌격은 최대 충전 기준
      P: {
        init(g: Game, a: MatchPlayer) { mount(g, a, 1); K.st(a).cs0 = a.cs || 0; },
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(v); if (!src || src.side === v.side || !(ctx.fr > 0)) return;
          if (k.form) { const A = CStats.now(v); if (A) ctx.fr *= A.maxHP / kBase(v); return; }
          const abs = ctx.fr * CStats.now(v).maxHP;
          if (abs < k.sk) { k.sk -= abs; ctx.fr = 0; return; }
          // 스칼이 도망간다: 넘친 피해는 무시 · 0.5초 대상 지정 불가 · 상태이상 해제 · 권총 충전
          ctx.fr = 0; k.sk = 0; k.form = 'U'; k.cour = 0; const t = K.t(g); if (atBase(v)) k.fray = 0;
          K.clear(v, (x: any) => K.CCT[x.type]); v.cc = Math.min(v.cc || 0, t); K.add(g, v, 'untarget', 1, .5, v);
          k.ammo.Q2 = { n: 2, next: 0 }; v.cd2.Q2 = 0; Sim3.moveToward(g, v, Sim.fountain(v.side), 1.5);
        },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), t = K.t(g);
          if (k.form === 'U') { ctx.r.p *= [.85, .9, .95, 1][kT(a)]!; const A = CStats.now(a); if (A) K.add(g, a, 'ms', L(a, 70, 155) / Math.max(200, A.ms), 1.5, a, { id: 'kledU' }); courage(g, a, 15); }
          const n = stkN(a, 'vt'); if (n > 0) { K.addStk(g, a, 'vt', -1, 4, 4); if (n === 1) { const d = K.amt(a, 'W', v); if (d) ctx.r.p += d.p; } }
          else if ((a.cd2.W || 0) > t) a.cd2.W -= 1.5;   // 재사용 대기는 강화 4타가 끝난 뒤의 평타로만 줄어든다
        },
        as(a: MatchPlayer, A: any, v: number) { return stkN(a, 'vt') > 0 ? Math.min(2.5, v * 2.5) : v; },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[], ctx: any) { if (sk.key === 'Q2' && hits.length && ctx) courage(g, a, Math.min(25, 5 * hits.reduce((s: number, q: MatchPlayer) => s + pellets(ctx.q2From || a.pos, q), 0))); },
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), dcs = Math.max(0, (a.cs || 0) - (k.cs0 ?? (a.cs || 0))); k.cs0 = a.cs || 0;
          if (k.form === 'U') {
            if (atBase(a)) { k.fray = 0; courage(g, a, 100, 1); } else if (dcs > 0) courage(g, a, 5 * dcs);
            const A = CStats.now(a); if (k.form !== 'U' || !A) return;
            const n = foesOf(g, a).filter((q) => D(q, a) < 1000 / 150).length, bh = Math.max(0, A.maxHP - kBase(a)), r = Math.min(10 + .025 * bh, (4 + .01 * bh) * (1 + .3 * n));
            K.add(g, a, 'armF', r, 1.25, a, { id: 'kledUa' }); K.add(g, a, 'mrF', r, 1.25, a, { id: 'kledUm' });
            if (n) K.add(g, a, 'ms', L(a, 70, 155) / Math.max(200, A.ms), 1.25, a, { id: 'kledU' });
            return;
          }
          if (!inFight(g, a)) k.sk = Math.min(skMax(a), k.sk + skMax(a) * .03);
        },
        death(g: Game, a: any) { mount(g, a, 1); K.st(a).fray = 0; },
      },
      Q: { shape: 'line', r: 800, w: 90, spd: 1600, stop: 1, ct: .25,
        fx: [{ dmg: 'Q', x: 1 / 3 }, { delay: 1.75, if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 800 / 150 + 1 && !K.st(c.a).form, call(g: Game, c: any, q: MatchPlayer) { K.push(g, c.a, q, { dir: 'toward', d: 1 }, c); hurtX(g, c.a, q, 'Q', 'Q', 2 / 3); K.add(g, q, 'ms', -RK(c.a, 'Q', [.3, .35, .4, .45, .5])!, 2.5, c.a, { id: 'kledQ' }); } }] },
      // Q2 권총(내렸을 때): 원뿔 다섯 알 + 300유닛 뒤로 · 충전 2. 첫 알 100% · 더 맞는 알마다 20% — 맞는 알 수는 쏜 자리에서의 거리로
      Q2: { shape: 'cone', r: 700, ang: 40, hit: 'sure', ct: .25, ammo: { n: 2, re: 9 }, fx: [{ dmg: 'Q2', xf: (g: Game, c: any, q: MatchPlayer) => (1 + .2 * (pellets(c.q2From || c.a.pos, q) - 1)) / 1.8 }],
        self: [{ call(g: Game, c: any) { c.q2From = [...c.a.pos]; } }, { dash: 'away', d: 2 }] },
      W: { shape: 'self', kind: 'self', form: '*', use: ['buff'], v: .25, noCost: 1, free: 1, cd: [13, 12, 11, 10, 9], self: [{ stack: 'vt', n: 4, max: 4, dur: 4 }] },
      E: { win: 3, stages: [
        { shape: 'line', r: 550, w: 200, hit: 'sure', kind: 'dash', self: [{ dash: 'behind' }],
          fx: [{ dmg: 'E', x: .5 }, { mark: 'joust', n: 1, max: 1, dur: 3 }], after: [{ buff: 'ms', v: .5, dur: 1 }] },
        { shape: 'target', r: 750, hit: 'sure', kind: 'dash', hits: (a: MatchPlayer, to: number[], tg: MatchPlayer) => (K.mark(tg, 'joust', a) ? [tg] : []), self: [{ dash: 'behind' }],
          fx: [{ dmg: 'E', x: .5 }, { call(g: Game, c: any, q: MatchPlayer) { K.takeMark(q, 'joust', c.a); } }], after: [{ buff: 'ms', v: .5, dur: 1 }] },
      ] },
      // R 돌격!!!: 달린 시간만큼 피해(최대의 1/3 → 3초에 최대) · 보호막(10% → 2.25초에 최대)
      R: { shape: 'target', r: 3500, hit: 'sure', need: (a: MatchPlayer, g: Game) => inFight(g, a), use: ['engage'],
        self: [{ call(g: Game, c: any) { c.kT = chargeT(c.a, c.tg ? D(c.tg, c.a) - .8 : 0); } }, { buff: 'unstop', v: 1, dur: 2 }, { dash: 'target', d: 30, gap: .8 }],
        fx: [{ dmg: 'R', x: .6, xf: (g: Game, c: any) => (1 + 2 * Math.min(1, (c.kT || 0) / 3)) / 3 / .6 }, { cc: 'knockback', dur: .3, d: 1 }],
        after: [{ call(g: Game, c: any) { const a = c.a, v = K.healAmt(a, { b: [200, 300, 400], r: [[[300], 'bad']] }, a, 'R') * (.1 + .9 * Math.min(1, (c.kT || 0) / 2.25)); if (v > 0) Sim3.addShield(g, a, v / CStats.now(a).maxHP, 2); } }, { call(g: Game, c: any) { Sim.alive(g, c.a.side).filter((x: MatchPlayer) => x !== c.a && D(x, c.a) < 8).forEach((x: MatchPlayer) => K.add(g, x, 'ms', .4, 3, c.a, { id: 'kledR' })); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return D(tg, a) > 5 ? .1 : -.1; } },
    });

    // 코그모: 패시브 죽은 뒤 4초 뒤 폭발(고정 피해) · Q 공속(패시브) · 방어 · 마저 감소 · W 사거리 + 최대 체력 비례 평타 · E 둔화 점액 · R 포격(잃은 체력 비례 · 40% 아래 2배, 쓸수록 마나 +40)
    K.def('KogMaw', {
      dm: { W: { t: 'm', b: [0], r: [[[3, 3.75, 4.5, 5.25, 6], 'tmax', { ap: 1 }]] }, R: { t: 'm', b: [100, 140, 180], r: [[[75], 'bad'], [[35], 'ap']] } },
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).rng0 = a.rng; },
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) { const at = v.pos; zombie(g, v, src, ctx, 4, ['silence', 'disarm'], () => { foesOf(g, v).filter((q) => D(q, v) < 400 / 150 + .8).forEach((q) => K.hurt(g, v, q, { t: L(v, 140, 650) }, fOf(g, q), 'skill:P')); }); },
        death(g: Game, a: MatchPlayer) { K.st(a).zomb = 0; },
        tick(g: Game, a: MatchPlayer) { const k = K.st(a); if (!K.is(a, 'kogW', K.t(g))) a.rng = k.rng0 || a.rng; },
        as(a: MatchPlayer, A: any, v: number) { const b = CStats.of(a.c); return v + (b.as || .665) * RK(a, 'Q', [.1, .15, .2, .25, .3])!; },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (K.is(a, 'kogW', K.t(g))) { const d = K.amt(a, 'W', v); if (d) ctx.r.m += d.m; } },
      },
      Q: { shape: 'line', r: 1175, w: 140, spd: 1650, stop: 1, ct: .25,
        fx: [{ dmg: 'Q' }, { debuff: 'arm', v: (g: Game, c: any) => -RK(c.a, 'Q', [.16, .2, .24, .28, .32])!, dur: 4 }, { debuff: 'mr', v: (g: Game, c: any) => -RK(c.a, 'Q', [.16, .2, .24, .28, .32])!, dur: 4 }] },
      W: { shape: 'self', kind: 'self', use: ['buff'], v: .4,
        self: [{ buff: 'kogW', v: 1, dur: 8 }, { call(g: Game, c: any) { const k = K.st(c.a); c.a.rng = (k.rng0 || c.a.rng) + RK(c.a, 'W', [130, 150, 170, 190, 210])! / 150; } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < a.rng + 1.4 + 2).length; return n ? { v: .4, tg: a, to: [...a.pos] } : null; } },
      E: { shape: 'line', r: 1200, w: 240, spd: 1400, ct: .25, fx: [{ dmg: 'E' }, { slow: (.4 + .6) / 2, dur: 1.5 }] },
      // R 살아있는 포격: 0.6초 뒤 떨어짐. 중첩(8초)마다 마나 40 더 → 마나가 넉넉할 때만
      R: { shape: 'circle', r: 1300, rad: 240, land: .6, ct: .25, cd: [2, 1.5, 1], need0: .06,   // 궁이지만 재사용 대기 1~2초 포격: 일반 스킬 문턱
        need: (a: MatchPlayer) => a.mpCur >= CStats.cost(a, 'R') + 40 * stkN(a, 'kogR') + 80,
        fx: [{ dmg: 'R', xf: (g: Game, c: any, q: MatchPlayer) => (q.hp < .4 ? 2 : 1 + .5 * (1 - q.hp)) }],
        after: [{ call(g: Game, c: any) { c.a.mpCur = Math.max(0, c.a.mpCur - 40 * stkN(c.a, 'kogR')); } }, { stack: 'kogR', n: 1, max: 9, dur: 8 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return tg.hp < .4 ? .1 : -.02 * stkN(a, 'kogR'); } },
    });

    // 리 신: 기력 · 패시브 연타(스킬 뒤 평타 2번 공속 + 기력) · Q 음파 → 공명타(잃은 체력 비례) · W 방호(아군에게 날아가 보호막) → 철갑(흡혈) · E 폭풍 → 무력화(둔화) · R 용의 분노(날려 보내 부딪힌 적도 띄움)
    //  엔진 한계: 와드 점프 · R 플래시(인섹)는 선수 손이라 '딜러를 우리 쪽으로 차기'를 기계적 숙련 비례 확률로
    K.def('LeeSin', {
      P: {
        cast(g: Game, a: MatchPlayer) { K.addStk(g, a, 'flurry', 2, 2, 3); },
        as(a: MatchPlayer, A: any, v: number) { return stkN(a, 'flurry') > 0 ? v * 1.4 : v; },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer) { const n = stkN(a, 'flurry'); if (!n) return; K.addStk(g, a, 'flurry', -1, 2, 3); const e = a.lvl >= 13 ? 40 : a.lvl >= 7 ? 30 : 20; a.en = Math.min(200, (a.en || 0) + (n === 2 ? e : e / 2)); },
        deal(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (K.is(a, 'iron', K.t(g)) && !a.dead) Sim3.heal(g, a, ctx.fr * CStats.now(v).maxHP * RK(a, 'W', [.1, .14, .18, .22, .26])!); },
      },
      Q: { win: 3, stages: [
        { shape: 'line', r: 1200, w: 120, spd: 1800, stop: 1, ct: .25, fx: [{ dmg: 'Q' }, { mark: 'sonic', n: 1, max: 1, dur: 3 }] },
        { shape: 'target', r: 1300, hit: 'sure', kind: 'dash', free: 1, hits: (a: MatchPlayer, to: number[], tg: MatchPlayer) => (K.mark(tg, 'sonic', a) ? [tg] : []),
          self: [{ dash: 'target', d: 10, gap: .8 }], fx: [{ dmg: 'Q', xf: (g: Game, c: any, q: MatchPlayer) => 2 - q.hp }, { call(g: Game, c: any, q: MatchPlayer) { K.takeMark(q, 'sonic', c.a); } }],
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return tg.hp < .4 ? .15 : a.hp < .35 ? -.2 : 0; } },
      ] },
      W: { win: 3, stages: [
        { shape: 'ally', r: 700, hit: 'sure', kind: 'ally', to: 'ally', self: [{ dash: 'ally', d: 700 / 150 }, { shield: { b: [70, 115, 160, 205, 250], r: [[[80], 'ap']] }, rk: 'W', dur: 2, to: 'ally' }, { shield: { b: [70, 115, 160, 205, 250], r: [[[80], 'ap']] }, rk: 'W', dur: 2, if: (g: Game, c: any) => c.ally && c.ally !== c.a }] },
        { shape: 'self', kind: 'self', use: ['buff'], v: .2, free: 1, self: [{ buff: 'iron', v: 1, dur: 4 }] },
      ] },
      E: { win: 3, stages: [
        { shape: 'self', rad: 450, hit: 'sure', ct: .25, fx: [{ dmg: 'E' }, { mark: 'tempest', n: 1, max: 1, dur: 4 }] },
        { shape: 'self', rad: 550, hit: 'sure', free: 1, hits: (a: any, to: any, tg: any, foes: any) => foes.filter((q: any) => K.mark(q, 'tempest', a) && D(q, a) < 550 / 150 + .8),
          fx: [{ call(g: Game, c: any, q: MatchPlayer) { const s = RK(c.a, 'E', [.35, .45, .55, .65, .75]); K.add(g, q, 'ms', -s!, 2, c.a, { id: 'leeE1' }); K.add(g, q, 'ms', -s! / 2, 4, c.a, { id: 'leeE2' }); K.takeMark(q, 'tempest', c.a); } }] },
      ] },
      R: { shape: 'target', r: 375, hit: 'sure', ct: .25,
        fx: [{ dmg: 'R' }, { call(g: Game, c: any, q: MatchPlayer) {
          const a = c.a, ins = Sim.isCarry(q) && Sim.alive(g, a.side).filter((x: MatchPlayer) => x !== a && D(x, a) < 10).length >= 2 && g.r() < .35 + Sim3.A(a, 'mechanics') * .3;
          const bh = Math.max(0, CStats.now(q).maxHP - (CStats.of(q.c).hp + CStats.of(q.c).hpL * CStats.grow(q.lvl)));
          K.push(g, a, q, { dir: ins ? 'ally' : 'away', d: 800 / 150, up: 1, coll: [{ dmg: 'R' }, { call(g2: Game, c2: any, x: MatchPlayer) { K.hurt(g2, a, x, { p: bh * RK(a, 'R', [.12, .15, .18])! }, c2.f, 'skill:R'); } }, { cc: 'knockup', dur: 1 }] }, c);
        } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return (Sim.isCarry(tg) ? .1 : 0) + (tg.kind === 'dive' && Sim.alive(g, a.side).some((x: MatchPlayer) => Sim.isCarry(x) && Sim.dist(x.pos, tg.pos) < 3.5) ? .15 : 0); } },
    });

    // 레오나: 햇빛 표식(아군이 치면 추가 마법 피해) · Q 다음 평타 기절 · W 일식(방어 · 마저 → 3초 뒤 폭발, 맞히면 3초 더) · E 천공검(맞힌 챔피언에게 날아가 속박) · R 태양 섬광(가운데 기절 · 가장자리 둔화)
    //  햇빛: 스킬이 2.5초 표식 → 레오나가 아닌 아군 챔피언의 피해(평타 · 스킬)가 터뜨린다 (받는 피해 계기 — 터지는 피해는 다음 0.25초 틱에)
    const sun = { call(g: Game, c: any, q: MatchPlayer) { K.addMark(g, c.a, q, 'sun', 1, 1, 2.5); } };
    if (typeof Sim3 !== 'undefined' && Sim3.hook) Sim3.hook('take', (g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) => {
      if (!src || !v.k3 || !(ctx.fr > 0) || src.side === v.side) return;
      const id = 'sun:Leona' + src.side, m = v.k3.mk[id], t = K.t(g); if (!m || m.until <= t || !m.src || m.src === src) return;
      delete v.k3.mk[id]; const le = m.src;
      K.later(g, t, () => { if (!v.dead) K.hurt(g, le, v, { m: L(le, 32, 151) }, fOf(g, v), 'skill:P'); });
    });
    K.def('Leona', {
      Q: { shape: 'self', kind: 'self', use: ['buff'], v: .35,
        self: [{ next: { n: 1, add: 'Q', dur: 6, fx: [{ cc: 'stun', dur: 1 }, sun] } }, atkReset],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const tg = foes.filter((q: MatchPlayer) => D(q, a) < a.rng + .8).sort((x: MatchPlayer, y: MatchPlayer) => (Sim.isCarry(y) - Sim.isCarry(x)))[0]; return tg ? { v: .35 + (Sim.isCarry(tg) ? .1 : 0), tg: a, to: [...a.pos] } : null; } },
      W: { shape: 'self', kind: 'self', use: ['buff'], v: .3,
        self: [{ buff: 'armF', v: (g: Game, c: any) => RK(c.a, 'W', [20, 27.5, 35, 42.5, 50])! + .2 * resB(c.a).arm, dur: 3 }, { buff: 'mrF', v: (g: Game, c: any) => RK(c.a, 'W', [20, 27.5, 35, 42.5, 50])! + .2 * resB(c.a).mr, dur: 3 },
          { delay: 3, call(g: Game, c: any) { const a = c.a, L2 = foesOf(g, a).filter((q) => D(q, a) < 450 / 150 + .8); L2.forEach((q) => { hurtX(g, a, q, 'W', 'W'); sun.call(g, c, q); }); if (L2.length) { K.add(g, a, 'armF', RK(a, 'W', [20, 27.5, 35, 42.5, 50])! + .2 * resB(a).arm, 3, a, { id: 'leoW2' }); K.add(g, a, 'mrF', RK(a, 'W', [20, 27.5, 35, 42.5, 50])! + .2 * resB(a).mr, 3, a, { id: 'leoW3' }); } } }] },
      E: { shape: 'line', r: 900, w: 140, spd: 2000, ct: .25,
        fx: [{ dmg: 'E' }, sun, { call(g: Game, c: any, q: MatchPlayer) { if (c.leoE) return; c.leoE = 1; const a = c.a, dx = q.pos[0] - a.pos[0], dy = q.pos[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1; Sim3.moveToward(g, a, q.pos, Math.max(0, Lh - .9)); } }, { cc: 'root', dur: .5 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return Sim.isCarry(tg) ? .08 : 0; } },
      R: { shape: 'circle', r: 1200, rad: 325, land: .625, ct: .25, use: ['engage'],
        fx: [{ dmg: 'R' }, sun, { cc: 'stun', dur: 1.75, if: (g: Game, c: any, q: MatchPlayer) => Sim.dist(q.pos, c.to) < 175 / 150 + .7 }, { slow: .8, dur: 1.75, if: (g: Game, c: any, q: MatchPlayer) => Sim.dist(q.pos, c.to) >= 175 / 150 + .7 }] },
    });

    // 릴리아: 꿈가루(스킬이 맞히면 3초 지속 피해 + 회복) · 춤추기(스킬 적중마다 이속) · Q 바깥 고리 고정 피해 · W 가운데 3배 · E 굴러가는 씨앗 · R 꿈가루 묻은 적 모두 1.5초 뒤 2초 잠 (깨면 추가 피해)
    //  E 씨앗: 700 안의 지점에 떨어져 그 방향으로 끝없이 굴러간다 → 땅에서 적이나 지형 벽에 닿으면 터져 원뿔 피해 · 둔화 (lilSeed가 터지는 자리를 찾고, 굴러간 거리만큼 늦게 터진다)
    const lilSeed = (g: Game, a: any, to: any, foes: any) => {
      const dx = to[0] - a.pos[0], dy = to[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, ux = dx / Lh, uy = dy / Lh, l0 = Math.min(Lh, 700 / 150);
      const alive = foes.filter((q: any) => !q.dead), at = (s: any) => [a.pos[0] + ux * s, a.pos[1] + uy * s];
      for (let s = l0; s <= l0 + 150; s += .25) {
        const p = at(s), q = alive.find((x: any) => Sim.dist(x.pos, p) < 120 / 300 + .5);
        if (q) return { at: p, tt: l0 * 150 / 5000 + (s - l0) * 150 / 1400 };
        if (p[0] < 1 || p[0] > 99 || p[1] < 1 || p[1] > 99 || K.isWall(g, p)) return { at: at(Math.max(l0, s - .25)), tt: l0 * 150 / 5000 + (s - l0) * 150 / 1400 };
      }
      return null;
    };
    const dust = { call(g: Game, c: any, q: any) { const a = c.a; K.addMark(g, a, q, 'dust', 1, 1, 3); const d = K.amt(a, { t: 'm', b: [0], r: [[[5], 'tmax', { ap: 1.25 }]] }, q); if (d) Sim3.dot(g, a, q, K.scale(d, 1 / 3), 3, 'lilP', 'skill:P'); } };
    K.def('Lillia', {
      dm: { Qm: { t: 'm', b: [35, 45, 55, 65, 75], r: [[[35], 'ap']] }, Qt: { t: 't', b: [35, 45, 55, 65, 75], r: [[[35], 'ap']] } },
      P: { cast(g: Game, a: any, sk: any, hits: any) { if (!hits.length) return; K.addStk(g, a, 'prance', 1, 4, 6.5); K.add(g, a, 'ms', stkN(a, 'prance') * RK(a, 'Q', [.03, .04, .05, .06, .07])!, 6.5, a, { id: 'prance' }); const A = K.stat(a); Sim3.heal(g, a, (L(a, 6, 90) + .3 * A.ap) * (1 + .15 * (hits.length - 1))); } },
      Q: { shape: 'self', rad: 485, hit: 'sure', ct: .25,
        fx: [{ dmg: 'Qm' }, { dmg: 'Qt', if: (g: Game, c: any, q: any) => D(q, c.a) > 225 / 150 + .4, ifEst: false }, dust], dmgEst(g: Game, a: any, q: any) { return D(q, a) > 225 / 150 + .4 ? Sim3.frac(a, q, K.amt(a, 'Qt', q)) : 0; } },
      W: { shape: 'circle', r: 500, rad: 250, ct: .5, self: [{ dash: 'target', d: 350 / 150, gap: 1 }],
        fx: [{ dmg: 'W', xf: (g: Game, c: any, q: any) => (Sim.dist(q.pos, c.to) < .9 ? 3 : 1) }, dust] },
      E: { shape: 'line', r: 1600, w: 150, spd: 1400, ct: .4,
        hits(a: any, to: any, tg: any, foes: any) { const s = K.g && lilSeed(K.g, a, to, foes); return s ? foes.filter((q: any) => Sim.dist(q.pos, s.at) < 1.4) : []; },
        fx: [{ call(g: Game, c: any, q: any) { const s = c.seed || (c.seed = lilSeed(g, c.a, c.to, c.foes || [])); if (!s) return; K.later(g, K.t(g) + s.tt, () => { if (q.dead || Sim.dist(q.pos, s.at) > 1.4 + .8) return; hurtX(g, c.a, q, 'E', 'E'); K.add(g, q, 'ms', -.4, 3, c.a, { id: 'lilE' }); dust.call(g, c, q); }); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'E', q)); } },
      R: { shape: 'global', r: 99999, hit: 'sure', ct: .4, need: (a: any, g: Game) => inFight(g, a),
        hits(a: any, to: any, tg: any, foes: any) { return foes.filter((q: any) => K.mark(q, 'dust', a)); },
        fx: [{ slow: .1, dur: 1.5 }, { delay: 1.5, call(g: Game, c: any, q: any) { if (q.dead) return; const a = c.a, t = K.t(g); K.add(g, q, 'sleep', 1, 2, a, { id: 'lilR' });
          const chk = (n: any) => K.later(g, t + n * .25, () => { if (q.dead || q.lilW === t) return; if (!K.is(q, 'sleep', K.t(g))) { q.lilW = t; hurtX(g, a, q, 'R', 'R'); } else if (n < 8) chk(n + 1); }); chk(1); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, K.amt(a, 'R', q)) * .7; },
        when(g: Game, f: any, a: any, foes: any) { const h = foes.filter((q: any) => K.mark(q, 'dust', a)); if (!h.length) return null; if (h.length >= 2 || (f.size >= 4 && h.some((q: any) => Sim.isCarry(q))) || (f.size <= 3 && h[0].hp < .5)) return part({ v: .35 + .12 * h.length, tg: h[0], to: [...h[0].pos], hits: h }); return null; } },
    });

    // 리산드라: 패시브 얼음 망령(근처 적 챔피언이 죽으면 4초 뒤 터짐) · Q 얼음 파편(관통) · W 서리 고리(속박) · E 얼음 발톱(다시 쓰면 발톱 자리로) · R 적에게 기절 / 자신에게 경직(무적 + 회복) · 둘 다 얼음 지대
    //  얼음 망령: 리산드라 근처(1200)에서 적 챔피언이 죽으면 (관여와 무관) 시체에서 생긴다 → 4초 동안 가까운 적을 쫓으며(이속 33 → 325) 주변을 25% 둔화 → 터져 주변에 마법 피해
    //   죽음은 리산드라 매초 계기에서 찾는다 (좀비 상태는 진짜로 죽은 뒤에)
    const clawAt = (a: MatchPlayer, t: number) => { const c = K.st(a).claw; if (!c) return null; const k = Math.min(1, (t - c.t0) / 1.25); return Sim.clampP([c.from[0] + c.dx * k, c.from[1] + c.dy * k]); };
    const thrall = (g: Game, a: MatchPlayer, at: number[]) => {
      const t0 = K.t(g), u = { pos: [...at], n: 0 };
      // 0.25초씩 따라간다 (싸움 밖이라 큐가 1초마다 돌면 밀린 걸음을 한꺼번에)
      const step = () => K.later(g, t0 + (u.n + 1) * .25, () => {
        while (u.n < 16 && t0 + (u.n + 1) * .25 <= K.t(g) + 1e-6) {
          u.n++;
          const q = foesOf(g, a).filter((x) => Sim.dist(x.pos, u.pos) < 8).sort((x, y) => Sim.dist(x.pos, u.pos) - Sim.dist(y.pos, u.pos))[0];
          const v = (33.48 + (325 - 33.48) * Math.min(1, u.n * .25 / 4)) / 150 * .25;
          if (q) { const dx = q.pos[0] - u.pos[0]!, dy = q.pos[1] - u.pos[1]!, Lh = DMath.hypot(dx, dy) || 1, d = Math.min(Lh, v); u.pos = [u.pos[0]! + dx / Lh * d, u.pos[1]! + dy / Lh * d]; }
          foesOf(g, a).filter((x) => Sim.dist(x.pos, u.pos) < 2).forEach((x) => K.add(g, x, 'ms', -.25, .5, a, { id: 'thrall' }));
        }
        if (u.n < 16) return step();
        const A = K.stat(a); foesOf(g, a).filter((x) => Sim.dist(x.pos, u.pos) < 2).forEach((x) => K.hurt(g, a, x, { m: L(a, 120, 520) + .5 * A.ap }, fOf(g, x), 'skill:P'));
      });
      step();
    };
    K.def('Lissandra', {
      P: { tick(g: Game, a: MatchPlayer) {
        const k = K.st(a), seen = k.thr ||= new Set(), t = g.t, fresh = k.thrT != null && t - k.thrT < 1.5; k.thrT = t;   // 리산드라가 죽어 있던 사이의 죽음은 넘긴다
        for (const v of g.pl) { if (v.side === a.side) continue; if (!v.dead) { seen.delete(v); continue; } if (seen.has(v)) continue; seen.add(v); if (fresh && Sim.dist(v.pos, a.pos) < 1200 / 150) thrall(g, a, v.pos); }
      } },
      Q: { shape: 'line', r: 825, w: 150, spd: 2200, ct: .25, fx: [{ dmg: 'Q' }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -RK(c.a, 'Q', [.2, .24, .28, .32, .36])!, 1.5, c.a, { id: 'lisQ' }); } }] },
      W: { shape: 'self', rad: 275, hit: 'sure', fx: [{ dmg: 'W' }, { cc: 'root', dur: 1.45 }] },
      E: { win: 1.5, stages: [
        { shape: 'line', r: 1050, w: 250, spd: 1200, ct: .25, fx: [{ dmg: 'E' }],
          self: [{ call(g: Game, c: any) { const a = c.a, dx = c.to[0] - a.pos[0], dy = c.to[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1; K.st(a).claw = { from: [...a.pos], dx: dx / Lh * 7, dy: dy / Lh * 7, t0: K.t(g) }; } }] },
        { shape: 'self', kind: 'self', hit: 'sure', fx: [], free: 1,
          self: [{ call(g: Game, c: any) { const p = clawAt(c.a, K.t(g)); if (p) Sim3.move(g, c.a, p); K.st(c.a).claw = null; } }],
          when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) { const p = clawAt(a, K.t(g)); if (!p || a.hp < .45) return null; const t = K.t(g), up = (k: string) => (a.cd2[k] || 0) <= t; const tg = foes.find((q: MatchPlayer) => Sim.dist(q.pos, p) < 2.5); if (!tg || !(up('W') || (a.lvl >= 6 && up('R')))) return null; return { v: .3 + (Sim.isCarry(tg) ? .1 : 0), tg: a, to: p }; } },
      ] },
      R: { modes: {
        foe: { shape: 'target', r: 550, hit: 'sure', ct: .375,
          hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return D(tg, a) < 550 / 150 + 1.3 ? [tg, ...foes.filter((q: MatchPlayer) => q !== tg && Sim.dist(q.pos, tg.pos) < 550 / 150 * .7)] : []; },
          fx: [{ cc: 'stun', dur: 1.5, if: (g: Game, c: any, q: MatchPlayer) => q === c.tg }, { dmg: 'R' }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -RK(c.a, 'R', [.45, .6, .75])!, 2, c.a, { id: 'lisR' }); } }],
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return Sim.isCarry(tg) ? .1 : 0; } },
        self: { shape: 'self', kind: 'self', use: ['save'], saveHp: .3,
          self: [{ buff: 'stasis', v: 1, dur: 2.5 }, { call(g: Game, c: any) { const a = c.a, A = K.stat(a), mh = 1 - a.hp; a.castUntil = Math.max(a.castUntil || 0, K.t(g) + 2.5);
            const h = (RK(a, 'R', [100, 150, 200])! + .55 * A.ap) * (1 + Math.min(1, mh)); for (let i = 1; i <= 10; i++) K.later(g, K.t(g) + i * .25, () => { if (!a.dead) Sim3.heal(g, a, h / 10); });
            foesOf(g, a).filter((q) => D(q, a) < 550 / 150 * .7).forEach((q) => { hurtX(g, a, q, 'R', 'R'); K.add(g, q, 'ms', -RK(a, 'R', [.45, .6, .75])!, 2, a, { id: 'lisR' }); }); } }] },
      } },
    });

    // 로크 (신챔 · 스킬 데이터 없음 — js/champs3.js DM 추정값 + 한글 설명으로): 패시브 은빛 말뚝(잃은 체력 비례 마법) · Q 대못(표식 → 평타로 터뜨림) · W 영혼 점화(공속 · 이속, 자해 → 끝나면 일부 회복) · E 잿빛 추격(점멸 → 돌진) · R 연옥(속박 · 처형 · 봉인하면 강해짐)
    //  설계: 실제 수치 데이터가 아직 없어 E 피해 · R 속박 1초 · 처형 문턱 15% · 봉인 중첩(평타 +10씩) · W 자해 = W 피해 · 회복 50% 는 모두 추정값 (데이터가 나오면 바꾼다)
    K.def('Locke', {
      dm: { Q: { t: 'p', b: [90, 135, 180, 225, 270], r: [[[105], 'bad']] }, W: { t: 'p', b: [40, 60, 80, 100, 120], r: [[[50], 'bad']] }, R: { t: 'p', b: [150, 225, 300], r: [[[100], 'bad']] },
        E: { t: 'p', b: [60, 90, 120, 150, 180], r: [[[60], 'bad']] } },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { ctx.r.m += (L(a, 10, 50) + .1 * ctx.A.bonusAD) * (2 - v.hp) + 10 * stkN(a, 'seal'); if (K.mark(v, 'lockQ', a)) { K.takeMark(v, 'lockQ', a); const d = K.amt(a, 'Q', v); if (d) ctx.r.p += d.p * .3; } },
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) { const k = K.st(v); if (K.is(v, 'lockW', K.t(g))) k.wTaken = (k.wTaken || 0) + ctx.fr; },
      },
      Q: { shape: 'line', r: 900, w: 100, spd: 1600, ct: .25, fx: [{ dmg: 'Q' }, { mark: 'lockQ', n: 1, max: 1, dur: 4 }] },
      W: { shape: 'self', kind: 'self', use: ['onFight'], v: .35,
        self: [{ buff: 'as', v: (g: Game, c: any) => RK(c.a, 'W', [.3, .4, .5, .6, .7]), dur: 5 }, { buff: 'ms', v: .25, dur: 5 }, { buff: 'lockW', v: 1, dur: 5 },
          { call(g: Game, c: any) { const a = c.a, k = K.st(a), d = K.amt(a, 'W', a); k.wTaken = 0; if (d) { const fr = (d.p || 0) / CStats.now(a).maxHP; a.hp = Math.max(.05, a.hp - fr); k.wTaken = fr; } } },
          { delay: 5, call(g: Game, c: any) { const a = c.a, k = K.st(a); if (!a.dead && k.wTaken) Sim3.heal(g, a, k.wTaken * .5 * CStats.now(a).maxHP); k.wTaken = 0; } }] },
      E: { shape: 'target', r: 600, hit: 'sure', kind: 'dash', self: [{ dash: 'target', d: 600 / 150, gap: .6 }, atkReset], fx: [{ dmg: 'E' }] },
      R: { shape: 'line', r: 1000, w: 160, spd: 1600, ct: .25,
        fx: [{ dmg: 'R' }, { cc: 'root', dur: 1 }, { execute: .15 }],
        after: [{ call(g: Game, c: any) { const n = c.hits.filter((q: MatchPlayer) => q.dead).length; if (n) K.addStk(g, c.a, 'seal', n); } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return tg.hp < .35 ? .15 : 0; } },
    });

    // 루시안: 패시브 빛의 사수(스킬 뒤 다음 평타 두 발 · E 재사용 대기 감소) · 경계(묶인 적이면 추가 마법) · Q 관통 광선 · W 십자 폭발(표식 → 이속) · E 돌진(평타 초기화) · R 3초 난사
    K.def('Lucian', {
      dm: { R: { t: 'p', b: [15, 30, 45], r: [[[25], 'ad'], [[15], 'ap']] } },   // 한 발
      P: {
        cast(g: Game, a: MatchPlayer) { K.st(a).ls = K.t(g) + 3.5; },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), t = K.t(g), A = ctx.A;
          if (k.ls > t) { k.ls = 0; ctx.r.p += A.ad * (a.lvl >= 13 ? .6 : a.lvl >= 7 ? .55 : .5) * (ctx.crit ? 1 + A.critX : 1); if ((a.cd2.E || 0) > t) a.cd2.E = Math.max(t, a.cd2.E - 4); if ((v.cc || 0) > t) ctx.r.m += 2 * (15 + .2 * A.ad); }
          if (K.mark(v, 'lucW', a)) K.add(g, a, 'ms', .2, 1, a, { id: 'lucW' });
        },
      },
      Q: { shape: 'target', r: 500, hit: 'sure', ct: .3,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { if (D(tg, a) > 500 / 150 + 1.3) return []; return lineHits(a, tg.pos, 900, 120, foes); }, fx: [{ dmg: 'Q' }] },
      W: { shape: 'line', r: 900, w: 110, spd: 1600, stop: 1, ct: .25,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const h = lineHits(a, to, 900, 110, foes)[0]; return h ? foes.filter((q: MatchPlayer) => Sim.dist(q.pos, h.pos) < 1.6) : []; },
        fx: [{ dmg: 'W' }, { mark: 'lucW', n: 1, max: 1, dur: 6 }] },
      // E 끈질긴 추격: 멀면 다가가고, 가까우면 옆 · 뒤로 (평타 초기화 → 빛의 사수)
      E: { shape: 'target', r: 425, hit: 'sure', kind: 'dash', fx: [],
        self: [{ call(g: Game, c: any) { const a = c.a, tg = c.tg; if (tg && D(tg, a) > a.rng - .3) Sim3.moveToward(g, a, tg.pos, Math.min(425 / 150, D(tg, a) - a.rng + 1)); else K.dash(g, a, { dash: 'away', d: 425 / 150 }, c); } }, atkReset],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const tg = foes.filter((q: MatchPlayer) => D(q, a) < a.rng + 425 / 150).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0]; if (!tg) return null; const melee = foes.some((q: MatchPlayer) => q.rng < 5 && D(q, a) < 2.5); return { v: .2 + (melee ? .12 : 0) + (D(tg, a) > a.rng ? .08 : 0), tg, to: [...tg.pos] }; } },
      // R 정화: 3초 채널, 첫 대상에게 22발(+ 치명타 4%마다 1발) → 0.25초에 약 2발
      R: { shape: 'line', r: 1200, w: 110, spd: 2800, stop: 1, chan: 3, every: .25, fx: [],
        tick: [{ dmg: 'R', x: 2, xf: (g: Game, c: any) => (22 + Math.floor(K.stat(c.a).crit * 25)) / 24 }] },
    });

    // 럭스: 깨달음 표식(스킬 → 평타 · R이 터뜨림) · Q 빛의 속박(둘까지 2초 속박) · W 프리즘 보호막(갔다 오며 두 번) · E 광휘 특이점(둔화 지대 → 터뜨림) · R 최후의 섬광(맵 단위 직선)
    //  E: 날아가(1200/초) 떨어진 뒤 5초 동안 안의 적을 둔화(25~45%, 나가도 1초) → 다시 써서 터뜨린다: 안에 적이 있으면 바로(반응 0.25초), 없으면 5초 끝에 저절로
    const luxM = { mark: 'lux', n: 1, max: 1, dur: 6 };
    const luxPop = { call(g: Game, c: any, q: MatchPlayer) { if (!K.mark(q, 'lux', c.a)) return; K.takeMark(q, 'lux', c.a); K.hurt(g, c.a, q, { m: L(c.a, 30, 200) + .3 * K.stat(c.a).ap }, fOf(g, q), 'skill:P'); } };
    const luxW = { b: [40, 55, 70, 85, 100], r: [[[40], 'ap']] };
    function luxE(g: Game, c: any) {
      const a = c.a, at = [...c.to], t0 = K.t(g), land = t0 + Math.ceil(Sim.dist(a.pos, at) * 150 / 1200 / .25) * .25, R = 310 / 150 + .8, sl = RK(a, 'E', [.25, .3, .35, .4, .45]);
      const inside = () => foesOf(g, a).filter((q) => Sim.dist(q.pos, at) < R && !K.untargetable(q, K.t(g)));
      const boom = () => inside().forEach((q) => { hurtX(g, a, q, 'E', 'E'); K.add(g, q, 'ms', -sl!, 1, a, { id: 'luxE' }); K.addMark(g, a, q, 'lux', 1, 1, 6); });
      let seen: any = null;   // 처음 적이 안에 보인 시각 → 0.25초 뒤 터뜨린다 (싸움 밖에서 큐가 늦게 돌아도 시각으로 본다)
      const step: any = (at2: number) => K.later(g, at2, () => {
        const t = K.t(g), L2 = inside(); L2.forEach((q) => K.add(g, q, 'ms', -sl!, 1.25, a, { id: 'luxE' }));
        if (L2.length && seen == null) seen = t;
        if ((seen != null && t - seen >= .25 - 1e-6 && L2.length) || t >= land + 5 - 1e-6) return boom();
        if (seen != null && !L2.length) seen = null;
        step(Math.min(land + 5, t + .25));
      });
      step(land);
    }
    K.def('Lux', {
      P: { hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (!K.mark(v, 'lux', a)) return; K.takeMark(v, 'lux', a); ctx.r.m += L(a, 30, 200) + .3 * ctx.A.ap; } },
      Q: { shape: 'line', r: 1175, w: 140, spd: 1200, ct: .25,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return lineHits(a, to, 1175, 140, foes).slice(0, 2); },
        fx: [{ dmg: 'Q' }, { cc: 'root', dur: 2 }, luxM] },
      W: { shape: 'ally', r: 1150, hit: 'sure', kind: 'ally', to: 'ally', ct: .25,
        self: [{ shield: luxW, rk: 'W', x: 2, dur: 2.5, to: 'ally' }, { shield: luxW, rk: 'W', x: 2, dur: 2.5, if: (g: Game, c: any) => c.ally && c.ally !== c.a },
          { call(g: Game, c: any) { const al = c.ally; if (!al || al === c.a) return; Sim.alive(g, c.a.side).filter((x: MatchPlayer) => x !== al && x !== c.a && Sim3.seg(c.a.pos, al.pos, x.pos) < 1.3).forEach((x: MatchPlayer) => Sim3.addShield(g, x, K.healAmt(c.a, luxW, x, 'W') * 2 / CStats.now(x).maxHP, 2.5)); } }] },
      E: { shape: 'circle', r: 1100, rad: 310, spd: 1200, ct: .25, fx: [],
        self: [{ call(g: Game, c: any) { luxE(g, c); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, K.amt(a, 'E', q)) * .9; } },
      // R 최후의 섬광: 1초 뒤 3340유닛 직선. 표식을 터뜨리고 다시 묻힌다. 싸움 밖에서는 엔진 전역 궁 판단(globalUlts)이 쓴다
      R: { shape: 'line', r: 3340, w: 200, ct: 1,
        fx: [luxPop, { dmg: 'R' }, luxM],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return K.mark(q, 'lux', a) ? Sim3.frac(a, q, { m: L(a, 30, 200) + .3 * K.stat(a).ap }) : 0; } },
    });
  })();
};
