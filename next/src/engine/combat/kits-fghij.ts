// 타입 검사 켬 (5단계 정리: 경기 상태 Game · 선수 MatchPlayer는 engine/types.ts, 나머지 인자는 아직 any) — 5단계 1차 옮김: 옛 js/kits3/fghij.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Sim3 · Kit3 · Items3 · Champs3)를 채운다
//   훅 · Kit3.add 등록 순서가 결과를 정하므로, 설치 순서는 옛 index.html 순서 그대로 (engine/combat/index.ts)
// Kit3 명세: F · G · H · I · J (형식: js/kit3.js 머리말 · docs/kit3-design.md)
import type { Pt } from '../types';
import { DMath } from '../../core/dmath';
import { def } from './def';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const ENV = ["Sim", "Sim3", "Rift", "Vision", "CStats", "Kit3"] as const;

export const install = (env: Dict) => {
  const { Sim, Sim3, Rift, Vision, CStats, Kit3 } = env;
  (() => {
    if (typeof Kit3 === 'undefined') return;
    const K = Kit3, D = (a: MatchPlayer, b: MatchPlayer) => Sim.dist(a.pos, b.pos), L = (a: MatchPlayer, x: number, y: number) => x + (y - x) * Math.min(1, Math.max(0, ((a.lvl || 1) - 1) / 17));
    // 공통 도우미
    const T = (g: Game) => K.t(g);
    const R = (a: MatchPlayer, key: string, arr: number[]) => arr[Math.min(arr.length, Sim3.rank(a, key)) - 1];   // 랭크별 값
    const lv4 = (a: MatchPlayer, arr: number[]) => arr[Math.min(3, Math.floor(((a.lvl || 1) - 1) / 5))];  // 1 · 6 · 11 · 16레벨 구간 값
    const mhp = (p: MatchPlayer) => CStats.now(p).maxHP;
    const ST = (a: MatchPlayer) => K.stat(a) || CStats.now(a);
    const AP = (a: MatchPlayer) => ST(a).ap, BAD = (a: MatchPlayer) => ST(a).bonusAD;
    const bMR = (a: MatchPlayer) => { const A = CStats.now(a), b = CStats.of(a.c); return Math.max(0, A.mr - (b.mr + b.mrL * CStats.grow(a.lvl))); };
    const bMS = (a: MatchPlayer) => { const A = CStats.now(a), b = CStats.of(a.c); return Math.max(0, A.ms - b.ms) + (K.g ? Math.max(0, K.sum(a, 'ms', T(K.g))) * A.ms : 0); };
    const foesOf = (g: Game, a: MatchPlayer, at: number[], r: number) => g.pl.filter((q) => q.side !== a.side && !q.dead && !q.recall && Sim.dist(q.pos, at) < r && !K.untargetable(q, T(g)));
    const fr = (a: MatchPlayer, q: MatchPlayer, ref: string, x: number = 1, rk?: string) => { const d = K.amt(a, ref, q, rk); return d ? Sim3.frac(a, q, d) * x : 0; };
    const hit = (g: Game, c: any, q: MatchPlayer, ref: string, x: number = 1, rk?: string, tag?: any) => K.hurt(g, c.a, q, K.scale(K.amt(c.a, ref, q, rk), x), c.f, tag || 'skill:' + (c.key || '?')[0]);
    const slowR = (key: string, arr: number[], dur: number, o: any = {}) => ({ ...o, call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'ms', -R(c.a, key, arr)!, dur, c.a, { id: c.a.c + ':slow' + key }); } });
    const reset = { call(g: Game, c: any) { c.a.atkT = Math.max(c.a.atkT || 0, 1); } };   // 평타 초기화
    // 직선 위 첫 대상 (투사체가 처음 맞은 적에서 멈춤)
    const firstOn = (a: MatchPlayer, to: number[], foes: MatchPlayer[], w: number, rng: number) => foes.filter((q: MatchPlayer) => !q.dead && Sim.dist(q.pos, a.pos) <= rng + .5 && Sim3.seg(a.pos, Sim3.past(a.pos, to, rng), q.pos) < w / 300 + .8).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0];
    const lineHits = (a: MatchPlayer, to: number[], foes: MatchPlayer[], w: number, rng: number) => foes.filter((q: MatchPlayer) => !q.dead && Sim.dist(q.pos, a.pos) <= rng + .5 && Sim3.seg(a.pos, Sim3.past(a.pos, to, rng), q.pos) < w / 300 + .8);
    const kitSk = (a: MatchPlayer, key: string) => K.kit(a).find((s: any) => s.key === key);
    // 추가 공격 속도 b(예: 0.4 = +40%)를 'as' 상태 값으로: 엔진은 상태 합을 지금 총 공속에 곱하므로, 기본 공속 비율(asR)만큼 더한 것과 같도록 나눈다
    const asB = (p: MatchPlayer, b: number) => { const A = CStats.now(p), B = CStats.of(p.c) || {}; return A && A.as > 0 ? b * (B.asR || B.as || .625) / A.as : b; };

    // ================= 피들스틱 =================
    //  패시브(허수아비 · 숨어 있다가 쓰는 첫 피해 스킬은 공포) · Q 공포(이미 공포에 걸렸던 대상에게는 2배) · W 영혼 수확 채널링(회복 · 끝까지 하면 쿨 60% 돌려받음) · E 베기(가운데 침묵) · R 1.5초 채널링 뒤 순간 이동 + 5초 까마귀 폭풍
    const fidFear = (g: Game, a: any, q: any, dur: any) => { if (q.dead || K.mark(q, 'fidF', a)) return; if (K.add(g, q, 'fear', 1, dur, a, { id: 'fidFear' })) K.add(g, q, 'ms', -.9, dur, a, { id: 'fidFearSlow' }); K.addMark(g, a, q, 'fidF', 1, 1, R(a, 'Q', [15, 14.5, 14, 13.5, 13])); };
    // 적 챔피언 시야(1350 = 9칸) 안에서 보이나: 벽 너머는 안 보이고, 덤불 안이면 같은 덤불 · 바로 옆(2.5칸) 챔피언만 본다 (와드 · 미니언 시야는 공포를 막지 않는다)
    const fidSeen = (g: Game, a: any) => g.pl.some((q) => q.side !== a.side && !q.dead && !q.recall && D(q, a) < 9 && (typeof Rift === 'undefined' || !Rift.los || Rift.los(q.pos, a.pos)) &&
      (!K.inBush(a.pos) || D(q, a) < 2.5 || (typeof Vision !== 'undefined' && Vision.bushAt(q.pos) === Vision.bushAt(a.pos))));
    const fidQd = (a: any, q: any) => { const dbl = K.mark(q, 'fidF', a) ? 2 : 1, pct = (R(a, 'Q', [4, 4.5, 5, 5.5, 6])! + 3 * AP(a) / 100) / 100; return { m: Math.max(R(a, 'Q', [40, 60, 80, 100, 120])! * dbl, pct * dbl * Math.max(0, q.hp) * mhp(q)) }; };
    K.def('Fiddlesticks', {
      dm: {
        W1: { t: 'm', b: [15, 22.5, 30, 37.5, 45], r: [[[11.25, 11.25, 11.25, 11.25, 11.25], 'ap']] },   // 0.25초마다 (2초 = 8번)
        W2: { t: 'm', b: [0], r: [[[12, 14.5, 17, 19.5, 22], 'tmiss']] },                               // 마지막 틱 잃은 체력 비례
      },
      P: {
        // 매복: 2.5초 넘게 전투 밖(챔피언과 피해를 주고받지 않음) + 적 챔피언에게 안 보이면 다음 피해 스킬이 공포 (허수아비 흉내도 '안 보임'에 든다)
        //  보인 뒤에도 짧은 유예가 있다 — 엔진 판정이 1초마다라 1초로
        tick(g: Game, a: any) { const k = K.st(a), t = T(g); if (!fidSeen(g, a) && t - (k.cT ?? -99) >= 2.5) { k.amb = true; k.ambT = t; } else if (k.amb && t - (k.ambT ?? -99) > 1) k.amb = false; },
        deal(g: Game, a: any, v: any) { if (v.side !== a.side) K.st(a).cT = T(g); },
        take(g: Game, src: any, v: any) { if (src && src.side !== v.side) K.st(v).cT = T(g); },
        cast(g: Game, a: any, sk: any, hits: any) {
          const k = K.st(a); if (!k.amb || !sk.dmg || sk.key === 'R' || !hits.length) return;
          k.amb = false; hits.forEach((q: any) => fidFear(g, a, q, R(a, 'Q', [1.2, 1.4, 1.6, 1.8, 2])));
        },
      },
      // Q 공포: 현재 체력 비례(최소 피해) · 공포 + 90% 둔화. 공포에 걸렸던 대상(Q 재사용 대기 동안)은 공포 대신 피해 2배
      Q: { shape: 'target', r: 575, hit: 'sure', ct: .35,
        fx: [{ call(g: Game, c: any, q: any) { const fresh = !K.mark(q, 'fidF', c.a); K.hurt(g, c.a, q, fidQd(c.a, q), c.f, 'skill:Q'); if (fresh) fidFear(g, c.a, q, R(c.a, 'Q', [1.2, 1.4, 1.6, 1.8, 2])); } }],
        dmgEst(g: Game, a: any, q: any) { return Sim3.frac(a, q, fidQd(a, q)) + (K.mark(q, 'fidF', a) ? 0 : .08); } },
      // W 풍성한 수확: 주변 적과 연결 · 2초 채널링 (0.25초마다 피해 · 준 피해 일부 회복) · 마지막 틱 잃은 체력 비례 · 끝까지 하면 쿨 60% 반환
      W: { shape: 'self', rad: 650, hit: 'sure', ct: .25, chan: 2, every: .25,
        tick: [{ call(g: Game, c: any, q: any) { const d = K.amt(c.a, 'W1', q); if (!d) return; K.hurt(g, c.a, q, d, c.f, 'skill:W'); Sim3.heal(g, c.a, (d.m || 0) * R(c.a, 'W', [.25, .325, .4, .475, .55])!); } }],
        end: [{ call(g: Game, c: any) {
          const a = c.a, t = T(g);
          (c.foes || []).filter((q: any) => !q.dead && D(q, a) < 650 / 150 + .8).forEach((q: any) => { const d = K.amt(a, 'W2', q); if (d) { K.hurt(g, a, q, d, c.f, 'skill:W'); Sim3.heal(g, a, d.m * R(a, 'W', [.25, .325, .4, .475, .55])!); } });
          if ((a.cd2.W || 0) > t) a.cd2.W = t + (a.cd2.W - t) * .4;
        } }],
        dmgEst(g: Game, a: any, q: any) { return fr(a, q, 'W') * .8; } },
      // E 수확: 지점 피해 · 둔화 1.25초 · 가운데 맞으면 침묵 1.25초
      E: { shape: 'circle', r: 850, rad: 300, ct: .4,
        fx: [{ dmg: 'E' }, slowR('E', [.3, .35, .4, .45, .5], 1.25), { cc: 'silence', dur: 1.25, if: (g: Game, c: any, q: any) => Sim.dist(q.pos, c.to) < 1 }] },
      // R 까마귀 폭풍: 1.5초 채널링 → 지점으로 순간 이동 → 5초 동안 주변 피해 (총 750~1750 + 250% AP). 숨어 있다 들어가면 공포
      R: { shape: 'circle', r: 800, rad: 600, hit: 'sure', chan: 1.5, use: ['engage'],
        end: [{ call(g: Game, c: any) {
          const a = c.a, k = K.st(a); Sim3.move(g, a, c.to);
          K.zone(g, a, { rad: 600, dur: 5, every: .25, follow: 1, fx: [{ dmg: 'R', x: 1 / 20 }] }, c);   // 0.25초마다 20번 (총합 = 데이터)
          if (k.amb) { k.amb = false; foesOf(g, a, a.pos, 600 / 150 + .8).forEach((q) => fidFear(g, a, q, R(a, 'Q', [1.2, 1.4, 1.6, 1.8, 2]))); }
        } }],
        dmgEst(g: Game, a: any, q: any) { return fr(a, q, 'R') * .55; },
        bonus(g: Game, a: any, tg: any, hits: any) { return hits.length >= 2 ? .1 * hits.length : 0; } },
    });

    // ================= 피오라 =================
    //  패시브 급소(맞히면 최대 체력 비례 고정 피해 · 회복 · 이속) · Q 찌르기(맞히면 쿨 절반) · W 받아치기(0.75초 무적 · 상태이상 막으면 기절) · E 연속 찌르기(둘째 치명타) · R 급소 4개 → 승리의 춤 지역 회복
    //  급소: 대상의 동 · 남 · 서 · 북(맵 기준) 중 한 방향. 드러난 뒤 그 방향(90도)에서 준 피해만 터뜨린다. 터지면 1.75초 뒤 다른 방향에 새 급소 (13.25초 지나면 사라지고 새로)
    //  평타로 칠 때 방향이 안 맞으면 그 평타는 대상 둘레를 90도 돌아 들어가는 데 쓴다 (급소 없이 친다). Q는 급소 쪽으로 찌르며 들어간다
    const VD = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    const fioSide = (a: MatchPlayer, v: MatchPlayer) => { const dx = a.pos[0] - v.pos[0], dy = a.pos[1] - v.pos[1]; let b = 0, bv = -9; VD.forEach((d, i) => { const x = d[0]! * dx + d[1]! * dy; if (x > bv) { bv = x; b = i; } }); return b; };
    const fioAt = (a: MatchPlayer, v: MatchPlayer, i: number) => { const r = Math.max(.8, Math.min(1.5, D(a, v))); return Sim.clampP([v.pos[0] + VD[i]![0]! * r, v.pos[1] + VD[i]![1]! * r]); };
    const fioStep = (a: MatchPlayer, v: MatchPlayer, i: number) => { const s = fioSide(a, v), j = (i - s + 4) % 4 === 3 ? (s + 3) % 4 : (s + 1) % 4, to = fioAt(a, v, j); if (!Rift.wall(to)) a.pos = to; };   // 한 칸(90도) 돌아 들어가기 (걸어서)
    // 지금 드러난 급소 방향들 (없으면 []): 대결 신청 중이면 남은 넷, 아니면 하나
    const fioVit = (g: Game, a: MatchPlayer, v: MatchPlayer) => {
      const t = T(g), k = K.st(v), r = k.fioR;
      if (r && r.a === a && r.until > t) return t < r.at ? [] : r.left;
      const id = a.c + a.side, V = (k.fioV ||= {});
      let m = V[id];
      if (!m || m.until <= t) m = V[id] = { d: Math.floor(g.r() * 4) % 4, at: m ? t + 1.75 : t, until: (m ? t + 1.75 : t) + 13.25 };   // 처음 것은 다가오는 동안 이미 찾아 둔 것으로 본다
      return t < m.at ? [] : [m.d];
    };
    const fioVic = (g: Game, a: MatchPlayer, v: MatchPlayer) => {
      const r = v.k3 && v.k3.fioR; if (r) { r.left = []; r.done = true; }
      K.zone(g, a, { rad: 500, dur: 5, every: 1, at: 'to', ally: [{ heal: { b: [75, 100, 125], r: [[[60, 60, 60], 'bad']] }, to: 'target', rk: 'R' }] }, { a, g, key: 'R', to: [...v.pos], foes: [], us: [] });
    };
    // how: 'auto'(방향이 안 맞으면 돌아 들어감) · 'q'(급소 쪽으로 찌름) · 그 밖(방향이 맞을 때만)
    const vital = (g: Game, a: MatchPlayer, v: MatchPlayer, f: Fight | null, how: string) => {
      if (!v || v.dead) return false;
      const t = T(g), L4 = fioVit(g, a, v); if (!L4.length) return false;
      let s = fioSide(a, v);
      if (!L4.includes(s)) {
        const gap = (x: number) => Math.min((x - s + 4) % 4, (s - x + 4) % 4), near = L4.slice().sort((x: number, y: number) => gap(x) - gap(y))[0];
        if (how === 'q') { const to = fioAt(a, v, near); if (Rift.wall(to)) return false; a.pos = to; s = near; }
        else { if (how === 'auto') fioStep(a, v, near); return false; }
      }
      const k = K.st(v), r = k.fioR, id = a.c + a.side;
      if (r && r.a === a && r.until > t) { r.left = r.left.filter((x: number) => x !== s); r.got++; }
      else k.fioV[id] = { d: (k.fioV[id].d + 1 + Math.floor(g.r() * 3)) % 4, at: t + 1.75, until: t + 1.75 + 13.25 };   // 다음 급소는 다른 방향 (1.75초 뒤)
      K.hurt(g, a, v, { t: (.03 + .04 * BAD(a) / 100) * mhp(v) }, f, 'skill:P');
      Sim3.heal(g, a, L(a, 35, 100));
      K.add(g, a, 'ms', .2 + (a.lvl >= 6 ? .1 * Sim3.rank(a, 'R') : 0), 1.85, a, { id: 'fioMs' });
      if (r && r.a === a && !r.left.length && r.until > t && !r.done) fioVic(g, a, v);
      return true;
    };
    // 받아치기: 막아 낸 적의 '이동 불가' 상태이상(기절 · 띄움 · 속박 · 공포 등)이 있으면 기절. 무적이라 명세 take 계기가 안 불려 상태 걸기(Kit3.add)를 감싼다
    //  갈리오 W: 상태이상에 끊기면 그때까지 모은 만큼 자동으로 터진다 (같은 감싸기)
    const IMMOB = new Set(['stun', 'knockup', 'knockback', 'pull', 'suppress', 'fear', 'taunt', 'charm', 'sleep', 'root']);
    if (!K._fghijAdd) {
      const add0 = K.add; K._fghijAdd = 1;
      K.add = function (g: Game, q: MatchPlayer, type: string, v: number, dur: number, src: MatchPlayer, o: any) {
        if (q && q.k3 && src && src.side !== q.side && K.CCT[type] && !q.dead) {
          if (q.c === 'Fiora' && q.k3.wUntil > K.t(g) && IMMOB.has(type)) q.k3.parry = true;
          if (q.c === 'Galio' && K.CCT[type].hard && q.k3.chan && q.k3.chan.key === 'W' && !K.is(q, 'unstop', K.t(g))) galRel(g, q, K.t(g) - (q.k3.chan.until - 1.25));
        }
        return add0.apply(this, arguments);
      };
    }
    K.def('Fiora', {
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), t = T(g), e = k.fe;
          if (e && e.until > t && e.n > 0) {   // E: 첫 타 둔화(치명타 안 됨) · 둘째 타 치명타
            if (e.n === 2) { if (ctx.crit) ctx.r.p = ctx.A.ad; K.add(g, v, 'ms', -.3, 1, a, { id: 'fioE1' }); }
            else ctx.r.p = ctx.A.ad * R(a, 'E', [1.6, 1.7, 1.8, 1.9, 2])!;
            if (--e.n <= 0) K.clear(a, (x: any) => x.id === 'fioE');
          }
          vital(g, a, v, ctx.f, 'auto');
        },
        kill(g: Game, a: MatchPlayer, v: MatchPlayer) { const r = v.k3 && v.k3.fioR; if (r && r.a === a && r.got > 0 && !r.done) fioVic(g, a, v); },
      },
      // Q 찌르기: 대상 쪽으로 돌진 후 찌름 — 드러난 급소가 있으면 그 방향으로 찔러 들어간다 · 맞히면 재사용 대기 50% 감소
      Q: { shape: 'target', r: 450, hit: 'sure', self: [{ dash: 'target', gap: .8 }],
        fx: [{ dmg: 'Q' }, { call(g: Game, c: any, q: MatchPlayer) { vital(g, c.a, q, c.f, 'q'); } }],
        after: [{ call(g: Game, c: any) { const t = T(g); if (c.hits.length && (c.a.cd2.Q || 0) > t) c.a.cd2.Q = t + (c.a.cd2.Q - t) * .5; } }] },
      // W 받아치기: 0.75초 피해 무효 · 상태이상 면역. 0.5초 뒤 찌르기 — 그동안 적의 이동 불가 상태이상을 막아 냈으면 기절 2초, 아니면 둔화 · 공속 감소 2초 (급소 방향이면 급소도)
      W: { shape: 'line', r: 750, w: 140, hit: 'sure',
        self: [{ buff: 'invuln', v: 1, dur: .75 }, { buff: 'unstop', v: 1, dur: .75 }, { call(g: Game, c: any) { const k = K.st(c.a); k.wUntil = T(g) + .75; k.parry = false; } }],
        fx: [{ dmg: 'W', delay: .5 }, { delay: .5, call(g: Game, c: any, q: MatchPlayer) { vital(g, c.a, q, c.f, 'w'); if (K.st(c.a).parry) K.add(g, q, 'stun', 1, 2, c.a); else { K.add(g, q, 'ms', -.25, 2, c.a, { id: 'fioW' }); K.add(g, q, 'as', -.25, 2, c.a, { id: 'fioWas' }); } } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const tg = foes.filter((q: MatchPlayer) => D(q, a) < 5).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0]; if (!tg) return null;
          const inc = Sim3.incoming(g, a, foes), casting = foes.some((q: MatchPlayer) => D(q, a) < 6 && (q.castUntil || 0) > g.t);
          return inc > .05 || casting || (a.hp < .45 && inc > 0) ? { v: .3 + Math.min(.2, inc * 2), tg, to: [...tg.pos], hits: [tg] } : null;
        } },
      // E 연속 찌르기: 다음 두 평타 공속 +50~90% · 첫 타 둔화 · 둘째 타 치명타 160~200%
      E: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .3,
        self: [{ buff: 'as', v: (g: Game, c: any) => asB(c.a, R(c.a, 'E', [.5, .6, .7, .8, .9])!), dur: 4, id: 'fioE' }, { call(g: Game, c: any) { K.st(c.a).fe = { n: 2, until: T(g) + 4 }; } }, reset] },
      // R 대결 신청: 8초 동안 급소 4개가 모두 드러남(0.5초 뒤) · 하나라도 터뜨리고 대상이 죽거나 넷 다 터뜨리면 승리의 춤(아군 회복 지역 5초)
      R: { shape: 'target', r: 500, hit: 'sure',
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { const t = T(g); K.st(q).fioR = { a: c.a, left: [0, 1, 2, 3], got: 0, at: t + .5, until: t + 8 }; } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return 4 * (.03 + .04 * BAD(a) / 100) * .8; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return (Sim.isCarry(tg) ? .1 : 0) + (tg.hp < .8 ? .1 : 0); } },
    });

    // ================= 피즈 =================
    //  패시브 받는 피해 고정 감소 · Q 대상 지나 돌진(평타 효과) · W 평타 출혈 / 다음 평타 강화(처치하면 쿨 1초 · 아니면 5초 평타 추가 피해) · E 장난(대상 지정 불가 → 착지 피해) · R 미끼(멀리 던질수록 큰 상어 · 2초 뒤)
    const fizzDot = (g: Game, a: any, v: any) => { const d = K.amt(a, 'W', v); if (d) Sim3.dot(g, a, v, K.scale(d, 1 / 3), 3, 'fizW', 'skill:W'); };
    const shark = (a: any) => ((d: any) => (d < 455 ? 0 : d < 910 ? 1 : 2))(K.st(a).fzD ?? 0);
    K.def('Fizz', {
      dm: {
        W2: { t: 'm', b: [50, 70, 90, 110, 130], r: [[[45, 45, 45, 45, 45], 'ap']] },
        W3: { t: 'm', b: [10, 15, 20, 25, 30], r: [[[35, 35, 35, 35, 35], 'ap']] },
        R2: { t: 'm', b: [225, 325, 425], r: [[[100, 100, 100], 'ap']] },
        R3: { t: 'm', b: [300, 400, 500], r: [[[120, 120, 120], 'ap']] },
      },
      P: {
        take(g: Game, src: any, v: any, ctx: any) { if (!src || src.side === v.side) return; const red = (4 + .01 * AP(v)) / mhp(v); ctx.fr = Math.max(ctx.fr * .5, ctx.fr - red); },
        hit(g: Game, a: any, v: any, ctx: any) { fizzDot(g, a, v); if ((K.st(a).fw || 0) > T(g)) { const d = K.amt(a, 'W3', v, 'W'); if (d) ctx.r.m += d.m; } },
        after(g: Game, a: any, v: any, ctx: any) { if (ctx.emp !== 'W') return; const t = T(g); if (v.dead) { a.cd2.W = t + 1; if (a.mpMax) a.mpCur = Math.min(a.mpMax, a.mpCur + R(a, 'W', [30, 40, 50, 60, 70])); } else K.st(a).fw = t + 5; },
      },
      Q: { shape: 'target', r: 550, hit: 'sure', self: [{ dash: 'behind' }],
        fx: [{ dmg: 'Q' }, { dmg: { t: 'p', b: [0], r: [[[100, 100, 100, 100, 100], 'ad']] } }, { call(g: Game, c: any, q: any) { fizzDot(g, c.a, q); } }] },
      W: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .3, self: [{ next: { n: 1, add: 'W2', dur: 4 } }, reset] },
      // E 장난: 대상 지정 불가로 뛰어올라 0.75초 뒤 착지 피해 · 둔화 2초 (도주에도 쓴다)
      E: { shape: 'circle', r: 400, rad: 330, hit: 'sure', use: ['escape', 'fight'],
        self: [{ buff: 'untarget', v: 1, dur: .75 }, { dash: 'point', d: 2.7 }],
        fx: [{ delay: .75, if: (g: Game, c: any, q: any) => D(q, c.a) < 330 / 150 + 1, call(g: Game, c: any, q: any) { hit(g, c, q, 'E'); K.add(g, q, 'ms', -R(c.a, 'E', [.4, .45, .5, .55, .6])!, 2, c.a, { id: 'fizzE' }); } }],
        dmgEst(g: Game, a: any, q: any) { return fr(a, q, 'E') * .85; } },
      // R 미끼 던지기: 2초 뒤 상어. 455 미만 · 910 미만 · 그 이상 거리별로 피해 · 반경 · 밀어내기 · 둔화가 커진다. 미끼가 붙은 대상은 1초 띄움, 나머지는 밀려남
      R: { shape: 'circle', r: 1300, rad: 325, spd: 1300,
        hits(a: any, to: any, tg: any, foes: any) { const d = D(tg, a) * 150, rad = d < 455 ? 200 : d < 910 ? 325 : 450; return D(tg, a) <= 1300 / 150 + 1 ? foes.filter((q: any) => Sim.dist(q.pos, tg.pos) < rad / 150 + .8) : []; },
        self: [{ call(g: Game, c: any) { K.st(c.a).fzD = c.tg ? D(c.tg, c.a) * 150 : 0; c.sz = shark(c.a); } }],
        fx: [{ delay: 2, cc: 'knockup', dur: 1, call(g: Game, c: any, q: any) {   // cc · dur: 가치 판단용 표시 (실제 효과는 call)
          const a = c.a, sz = c.sz ?? 0, at = c.tg && !c.tg.dead ? c.tg.pos : c.to; if (q !== c.tg && Sim.dist(q.pos, at) > [200, 325, 450][sz]! / 150 + 1) return;
          hit(g, c, q, ['R', 'R2', 'R3'][sz]!);
          if (q === c.tg) K.add(g, q, 'knockup', 1, 1, a); else { K.add(g, q, 'knockback', 1, .4, a); K.push(g, a, q, { from: at, d: [150, 250, 350][sz]! / 150 }, c); }
          K.add(g, q, 'ms', -[.4, .6, .8][sz]!, 2, a, { id: 'fizzR' });
        } }],
        dmgEst(g: Game, a: any, q: any) { const d = D(q, a) * 150; return fr(a, q, d < 455 ? 'R' : d < 910 ? 'R2' : 'R3') * .8; } },
    });

    // ================= 갈리오 =================
    //  패시브 거상의 강타(5초마다 범위 마법 평타 · 스킬 적중 시 3초 감소) · Q 바람 + 회오리 · W 듀란드의 방패(마법 보호막 · 충전 · 피해 감소 → 도발) · E 정의의 주먹(첫 챔피언까지 돌진 · 띄움) · R 영웅 출격(합류 궁: 운영 엔진이 쓴다)
    const bHP = (a: MatchPlayer) => { const A = CStats.now(a), b = CStats.of(a.c); return Math.max(0, A.maxHP - (b.hp + b.hpL * CStats.grow(a.lvl))); };
    const galSh = (a: MatchPlayer) => R(a, 'W', [.075, .09, .105, .12, .135]);
    // W 피해 감소: 마법 · 물리 따로 (물리는 대략 절반)
    const galDR = (a: MatchPlayer, phys: number) => phys ? R(a, 'W', [.125, .15, .175, .2, .225])! + (.015 * AP(a) + .04 * bMR(a) + .005 * bHP(a)) / 100 : R(a, 'W', [.25, .3, .35, .4, .45])! + (.04 * AP(a) + .08 * bMR(a) + .01 * bHP(a)) / 100;
    // W 터뜨리기: 모은 시간 e초(1.25초에 최대) → 반경 175~350 · 도발 0.5~1.5초 · 피해 최소의 100~300%
    const galRel = (g: Game, a: MatchPlayer, e: number) => {
      const k = K.st(a), t = T(g), x = Math.max(0, Math.min(1, e / 1.25)), rad = (175 + 175 * x) / 150 + .8;
      if (k.chan && k.chan.key === 'W') { k.chan = null; a.castUntil = Math.min(a.castUntil || 0, t); }
      k.gwDR = t + 2;
      const c = { g, a, f: g.fights.find((f) => f.mem.has(a)), key: 'W' };
      foesOf(g, a, a.pos, rad).forEach((q) => { K.add(g, q, 'taunt', 1, .5 + x, a); hit(g, c, q, 'W1', (1 + 2 * x) / 3, 'W'); });
    };
    // 마법 보호막(W 패시브 · R로 아군에게)은 마법 피해만 막는다: 피해 계산(Sim3.frac) 때 받는 피해의 마법 몫을 적어 두고, 받는 피해 훅에서 그 몫만 깎는다
    //  같은 틱 기록이 없으면(엔진이 비율로 바로 주는 피해) 마법 몫 40%로 본다
    const mShare = (g: Game, v: MatchPlayer) => { const s = v.k3 && v.k3.mS; return s && s.t === T(g) ? s.v : .4; };
    if (typeof Sim3 !== 'undefined' && Sim3.hook && !Sim3._fghijFrac) {
      const f0 = Sim3.frac; Sim3._fghijFrac = 1;
      Sim3.frac = function (a: MatchPlayer, v: MatchPlayer, d: any) { const r = f0.call(this, a, v, d); if (v && v.k3 && d && a && a.side !== v.side && K.g && (v.c === 'Galio' || v.k3.mSh)) v.k3.mS = { t: T(K.g), v: r > 0 && d.m ? Math.min(1, f0.call(this, a, v, { m: d.m }) / r) : 0 }; return r; };
      Sim3.hook('take', (g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) => {
        if (!v.k3 || !src || src.side === v.side || !(ctx.fr > 0)) return;
        const t = T(g), k = v.k3, s = k.mSh && k.mSh.until > t && k.mSh.v > 0 ? k.mSh : null, dr = v.c === 'Galio' && (k.gwDR || 0) > t;
        if (!s && !dr) return;
        let m = ctx.fr * mShare(g, v), p = ctx.fr - m;
        if (dr) { m *= 1 - Math.min(.9, galDR(v, 0)); p *= 1 - Math.min(.9, galDR(v, 1)); }
        if (s) { const ab = Math.min(s.v, m); s.v -= ab; m -= ab; }
        ctx.fr = m + p;
      });
    }
    K.def('Galio', {
      dm: {
        Q2: { t: 'm', b: [0], r: [[[10, 10, 10, 10, 10], 'tmax', { ap: 4 }]] },   // 회오리 2초 총합
        W1: { t: 'm', b: [60, 90, 120, 150, 180], r: [[[90, 90, 90, 90, 90], 'ap']] },   // 다 모은 피해
      },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), t = T(g); if (t < (k.gp || 0)) return;
          k.gp = t + 5; const A = ctx.A, m = L(a, 15, 115) + A.ad + .45 * A.ap + .6 * bMR(a);
          ctx.r = { p: 0, m, t: 0 };
          foesOf(g, a, v.pos, 1.8).filter((q) => q !== v).forEach((q) => K.hurt(g, a, q, { m }, ctx.f, 'skill:P'));
        },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if (hits.length) K.st(a).gp = (K.st(a).gp || 0) - 3; },
        // W 패시브 마법 보호막: 12 · 10 · 8초(1 · 7 · 13레벨) 동안 피해를 안 받으면 다시 가득 찬다
        init(g: Game, a: MatchPlayer) { K.st(a).mSh = { v: galSh(a), until: 1e9 }; },
        take(g: Game, src: MatchPlayer, v: MatchPlayer) { if (src && src.side !== v.side) K.st(v).hitT = T(g); },
        tick(g: Game, a: MatchPlayer) { const k = K.st(a), t = T(g); if (t - (k.hitT ?? -99) >= (a.lvl >= 13 ? 8 : a.lvl >= 7 ? 10 : 12)) k.mSh = { v: Math.max(galSh(a)!, k.mSh && k.mSh.until > t ? k.mSh.v : 0), until: 1e9 }; },
      },
      Q: { shape: 'circle', r: 825, rad: 200, spd: 1400, ct: .25, fx: [{ dmg: 'Q' }, { dot: 'Q2', dur: 2, x: .7 }] },
      // W: 1.25초 모으는 동안 피해 감소(마법 · 물리 따로, 터뜨린 뒤 2초 더) → 주변 챔피언 도발 · 피해. 상태이상에 끊기면 그때까지 모은 만큼 자동으로 터진다 (K.add 감싸기)
      //  설계: 다 모일 때(1.25초) 터뜨린다 (최대 2초까지 쥘 수 있지만 더 세지지 않는다)
      W: { shape: 'self', rad: 350, hit: 'sure', chan: 1.25,
        self: [{ call(g: Game, c: any) { K.st(c.a).gwDR = T(g) + 1.25 + 2; } }],
        end: [{ call(g: Game, c: any) { galRel(g, c.a, 1.25); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return fr(a, q, 'W1', 1, 'W'); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return .15 * hits.length; } },
      E: { shape: 'line', r: 650, w: 160, ct: .4, self: [{ dash: 'target', gap: .5, d: 4.4 }],
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const q = firstOn(a, to, foes, 160, 650 / 150); return q ? [q] : []; },
        fx: [{ dmg: 'E' }, { cc: 'knockup', dur: .75 }] },
      // R 영웅 출격: 합류 궁 (Sim.ULT_JOIN — 운영 엔진이 싸움 밖에서도 쓴다). 싸움 안에서는 적이 모인 곳에 떨어져 띄운다. 착지: 주변 피해 · 0.75초 띄움 · 범위 아군 W 마법 보호막
      R: { shape: 'circle', r: 4000, rad: 650, hit: 'sure', kind: 'init',
        self: [{ call(g: Game, c: any) { const t = T(g); Sim.alive(g, c.a.side).filter((x: MatchPlayer) => Sim.dist(x.pos, c.to) < 650 / 150 + 1).forEach((x: MatchPlayer) => { const k = K.st(x), o = k.mSh && k.mSh.until > t ? k.mSh : null; k.mSh = { v: Math.max(galSh(c.a)!, o ? o.v : 0), until: o && o.until > t + 5 ? o.until : t + 5 }; }); } }],   // W 마법 보호막을 아군에게 5초
        fx: [{ dmg: 'R' }, { cc: 'knockup', dur: .75 }] },
    });

    // ================= 갱플랭크 =================
    //  패시브 불의 심판(15초마다 다음 평타 고정 화상 · 화약통이 터지면 초기화) · Q 총격(치명타) · W 괴혈병 치료(정화 + 회복) · E 화약통 · R 포탄 세례(맵 어디든 8초)
    //  E 화약통: 충전 3 · 3 · 4 · 4 · 5개(17~13초) · 25초. 체력 3이 2 · 1 · 0.5초(1 · 7 · 13레벨)마다 1씩 줄어 1이 되면 한 방에 터진다. 이어진 통(690 안)은 0.33초 간격으로 연쇄
    //  갱플랭크는 Q 또는 평타(사거리 안 통)로 터뜨리고, 적도 평타로 칠 수 있다 (1씩 — 0이 되면 안 터지고 없어진다)
    const kegs = (a: MatchPlayer, t: number) => K.st(a).units.filter((u: any) => u.name === 'keg' && u.until > t);
    const kegRad = 345 / 150 + .6;
    const kegHp = (u: any, t: number) => Math.max(1, 3 - Math.floor((t - u.born) / u.dec + 1e-6)) - (u.hits || 0);
    const kegChain = (a: MatchPlayer, t: number, k0: any) => { const all = kegs(a, t), out = [k0]; k0.dep = 0; for (let i = 0; i < out.length; i++) all.forEach((u: any) => { if (!out.includes(u) && Sim.dist(u.pos, out[i].pos) < 690 / 150) { u.dep = out[i].dep + 1; out.push(u); } }); return out; };
    // reach(맵 단위) 안의 터질 수 있는(체력 1) 통 중 연쇄가 tg를 덮는 것
    const kegFor = (a: MatchPlayer, t: number, tg: MatchPlayer, foes: MatchPlayer[], reach: number) => {
      for (const u of kegs(a, t).filter((u: any) => kegHp(u, t) <= 1 && Sim.dist(u.pos, a.pos) <= reach).sort((x: any, y: any) => Sim.dist(x.pos, tg.pos) - Sim.dist(y.pos, tg.pos))) {
        const ch = kegChain(a, t, u), vic = foes.filter((q: MatchPlayer) => !q.dead && ch.some((c: any) => Sim.dist(c.pos, q.pos) < kegRad));
        if (vic.includes(tg)) return { ch, vic };
      }
      return null;
    };
    // 터뜨리기: 적마다 처음 닿는 통 하나로 한 번 (연쇄 깊이 × 0.33초 뒤). 터뜨린 공격의 피해 d0(q) + 챔피언 추가 피해 · 방어력 40% 무시 · 둔화 2초 · 패시브 초기화
    const kegBoom = (g: Game, a: MatchPlayer, ch: any, foes: MatchPlayer[], d0: any, f: Fight | null) => {
      const t = T(g), seen = new Set();
      ch.forEach((u: any) => { u.until = 0; });
      ch.slice().sort((x: any, y: any) => x.dep - y.dep).forEach((u: any) => {
        const vic = foes.filter((q: MatchPlayer) => !q.dead && !seen.has(q) && Sim.dist(q.pos, u.pos) < kegRad); vic.forEach((q: MatchPlayer) => seen.add(q));
        const go = () => vic.forEach((q: MatchPlayer) => {
          if (q.dead || Sim.dist(q.pos, u.pos) > kegRad + .5) return;
          const d = d0(q), e = K.amt(a, 'E2', q, 'E');
          K.add(g, a, 'armPen', .4, .01, a, { id: 'gpKeg' }); K.hurt(g, a, q, { p: (d ? d.p || 0 : 0) + (e ? e.p : 0) }, f, 'skill:E'); K.clear(a, (x: any) => x.id === 'gpKeg');
          K.add(g, q, 'ms', -R(a, 'E', [.4, .5, .6, .7, .8])!, 2, a, { id: 'gpE' });
        });
        if (u.dep) K.later(g, t + .33 * u.dep, go); else go();
      });
      K.st(a).gp = 0; K.add(g, a, 'ms', L(a, .15, .3), 2, a, { id: 'gpMs' });
      return seen.size;
    };
    // 화약통 충전 (랭크마다 최대 개수가 달라 직접 센다)
    const gpAmmo = (a: MatchPlayer, t: number) => {
      const k = K.st(a), mx = R(a, 'E', [3, 3, 4, 4, 5]), A = CStats.now(a), re = R(a, 'E', [17, 16, 15, 14, 13])! * 100 / (100 + Math.max(0, A ? A.ah : 0));
      const m = (k.gpE ||= { n: mx, next: 0 });
      while (m.n < mx! && m.next && m.next <= t) { m.n++; m.next = m.n < mx! ? m.next + re : 0; }
      if (m.n < mx! && !m.next) m.next = t + re;
      return m;
    };
    const gpQd = (g: Game, a: MatchPlayer, q: MatchPlayer) => { const A = ST(a), d = K.amt(a, 'Q', q), c = A.crit > 0 && g.r() < A.crit; return c ? K.scale(d, 1 + A.critX) : d; };
    K.def('Gangplank', {
      dm: { E2: { t: 'p', b: [75, 105, 135, 165, 195] } },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), t = T(g);
          // 사거리 안에 터질 통이 있고 그 연쇄가 대상을 덮으면 대상 대신 통을 친다 (평타 피해로 터진다 · 불의 심판은 안 걸린다)
          const o = kegFor(a, t, v, foesOf(g, a, a.pos, 30), a.rng + .4);
          if (o) { ctx.miss = true; const p = ctx.r.p; kegBoom(g, a, o.ch, foesOf(g, a, a.pos, 30), () => ({ p }), ctx.f); return; }
          if (t < (k.gp || 0)) return;
          k.gp = t + 15; Sim3.dot(g, a, v, { t: (L(a, 50, 250) + BAD(a) + 200 * ctx.A.crit) / 2.5 }, 2.5, 'gpP', 'skill:P');
          K.add(g, a, 'ms', L(a, .15, .3), 2, a, { id: 'gpMs' });
        },
        // 적이 화약통 치기 (1초마다): 통이 발밑 가까이 있고 평타 사거리 안이면 절반쯤은 평타 한 번을 통에 쓴다 (설계: 선수 판단 확률)
        tick(g: Game, a: MatchPlayer) {
          const t = T(g);
          for (const u of kegs(a, t)) for (const q of g.pl) {
            if (q.side === a.side || q.dead || q.recall || (q.cc || 0) > t || Sim.dist(q.pos, u.pos) > Math.min(q.rng + .3, kegRad + 1.5) || g.r() >= .5) continue;
            u.hits = (u.hits || 0) + 1; q.atkT = Math.max(0, (q.atkT ?? 1) - 1);
            if (kegHp(u, t) <= 0) { u.until = 0; break; }
          }
        },
      },
      Q: { modes: {
        // 총격: 대상 하나 · 치명타 가능
        shot: { shape: 'target', r: 625, hit: 'sure', ct: .25, fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.hurt(g, c.a, q, gpQd(g, c.a, q), c.f, 'skill:Q'); } }], dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return fr(a, q, 'Q'); } },
        // 화약통 쏘기: 터질 수 있는 통(체력 1)을 Q로 쳐서 연쇄 — Q 피해(치명타 한 번 굴림)가 통마다 퍼진다
        keg: { shape: 'target', r: 625 + 345, hit: 'sure', ct: .25,
          need: (a: MatchPlayer) => K.g && kegs(a, T(K.g)).some((u: any) => kegHp(u, T(K.g)) <= 1),
          hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const o = K.g && kegFor(a, T(K.g), tg, foes, 625 / 150 + 1); return o ? o.vic : []; },
          self: [{ call(g: Game, c: any) { c.keg = kegFor(c.a, T(g), c.tg, c.foes || [], 625 / 150 + 1); } }],
          fx: [],
          after: [{ call(g: Game, c: any) { if (!c.keg) return; const a = c.a, A = ST(a), cr = A.crit > 0 && g.r() < A.crit; kegBoom(g, a, c.keg.ch, c.foes || [], (q: MatchPlayer) => K.scale(K.amt(a, 'Q', q), cr ? 1 + A.critX : 1), c.f); } }],
          dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return fr(a, q, 'Q') + fr(a, q, 'E2', 1, 'E') * 1.2; },
          bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return .05 * hits.length; } },
      } },
      // W 괴혈병 치료: 상태이상(둔화 · 속박 포함) 정화 + 회복 (기본 + 90% AP + 잃은 체력 13%)
      W: { shape: 'self', kind: 'self', hit: 'sure', ct: .25,
        self: [{ heal: { b: [45, 70, 95, 120, 145], r: [[[90, 90, 90, 90, 90], 'ap'], [[13, 13, 13, 13, 13], 'tmiss']] } },
          { call(g: Game, c: any) { const a = c.a, t = T(g); K.clear(a, (x: any) => (x.type === 'ms' && x.v < 0) || (K.CCT[x.type] && x.type !== 'stasis')); a.cc = Math.min(a.cc || 0, t); a.slow = 0; } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const t = T(g), held = a.k3 && K.live(a, t).some((x: any) => x.src && x.src.side !== a.side && (K.CCT[x.type] || (x.type === 'ms' && x.v < -.25))); return held || (a.hp < .45 && foes.some((q: MatchPlayer) => D(q, a) < 8)) ? { v: .3, tg: a, to: [...a.pos] } : null; } },
      // E 화약통 (충전은 gpAmmo가 센다 · 놓는 간격 0.5초)
      E: { shape: 'circle', r: 1000, rad: 345, hit: 'sure', cd: .5, cdFix: 1, ct: .25,
        need: (a: MatchPlayer, g: Game) => !!g && gpAmmo(a, T(g)).n > 0,
        self: [{ call(g: Game, c: any) { const a = c.a, t = T(g), m = gpAmmo(a, t); m.n--; if (!m.next) m.next = t + R(a, 'E', [17, 16, 15, 14, 13])! * 100 / (100 + Math.max(0, CStats.now(a).ah || 0)); K.summon(g, a, { name: 'keg', dur: 25, max: 99 }, c); const u = K.st(a).units.filter((x: any) => x.name === 'keg').slice(-1)[0]; u.pos = [...c.to]; u.born = t; u.dec = a.lvl >= 13 ? .5 : a.lvl >= 7 ? 1 : 2; u.hits = 0; } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const t = T(g), tg = foes.filter((q: MatchPlayer) => D(q, a) < 1000 / 150).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0]; if (!tg) return null;
          if (kegs(a, t).some((u: any) => Sim.dist(u.pos, tg.pos) < kegRad + 1)) return null;
          return (a.cd2.Q || 0) - t < 2.5 ? { v: .25, tg, to: [...tg.pos] } : null;
        } },
      // R 포탄 세례: 맵 어디든 · 8초 동안 반경 580에 포탄 (초당 1/8씩 · 둔화 30%)
      R: { shape: 'circle', r: 99999, rad: 580, hit: 'sure', ct: .25,
        after: [{ zone: { rad: 580, dur: 8, every: 1, at: 'to', fx: [{ dmg: 'R', x: 1 / 8 }, { slow: .3, dur: 1 }] } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return fr(a, q, 'R') * .5; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return hits.length >= 2 ? .08 * hits.length : 0; } },
    });

    // ================= 가렌 =================
    //  패시브 전투 밖 체력 재생 · Q 결정타(이속 · 둔화 해제 · 다음 평타 침묵) · W 용기(처치 중첩 방어 · 피해 감소 + 보호막 + 강인함) · E 심판(3초 회전, 6타부터 방어력 감소) · R 데마시아의 정의(잃은 체력 비례 고정 피해)
    K.def('Garen', {
      P: {
        take(g: Game, src: any, v: any) { if (src && src.side !== v.side) K.st(v).hitT = T(g); },
        // 용기 패시브: 처치(미니언 · 몬스터 포함 = CS + 챔피언 처치)마다 방어력 · 마법 저항 0.2 (150중첩 = 최대 30)
        tick(g: Game, a: any) {
          if (!g.fights.some((f) => f.mem.has(a)) && T(g) - (K.st(a).hitT ?? -99) > 8) Sim3.heal(g, a, mhp(a) * L(a, .003, .0202));
          const v = .2 * Math.min(150, (a.cs || 0) + (a.k || 0)); K.setX(g, a, 'arm', v); K.setX(g, a, 'mr', v);
        },
      },
      Q: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .35,
        self: [{ call(g: Game, c: any) { const a = c.a; K.clear(a, (x: any) => x.type === 'ms' && x.v < 0); a.slow = 0; K.add(g, a, 'ms', .35, R(a, 'Q', [1, 1.65, 2.3, 2.95, 3.6]), a, { id: 'garQ' }); } },
          { next: { n: 1, add: 'Q', dur: 4.5, fx: [{ cc: 'silence', dur: 1.5 }] } }, reset] },
      W: { shape: 'self', kind: 'self', hit: 'sure', use: ['save'], saveHp: .8,
        self: [{ buff: 'dr', v: (g: Game, c: any) => R(c.a, 'W', [.25, .29, .33, .37, .41]), dur: 4, id: 'garW' }, { shield: { b: [65, 85, 105, 125, 145], r: [[[18, 18, 18, 18, 18], 'bhp']] }, dur: .75 }, { buff: 'ten', v: .6, dur: .75 }] },
      // E 심판: 3초 동안 7번(+추가 공속 25%마다 1번) 회전 — 회전 간격 = 3초 / 횟수 (0.25초 틱마다 그때까지 돈 만큼). 가장 가까운 적 25% 추가
      //  같은 챔피언을 6번 맞히면 방어력 25% 감소 6초 (7번째 · 그 뒤 6번마다 갱신). 도는 동안 평타는 못 하지만 움직이며 따라간다 (무장 해제 상태 · 시전 묶임 없음)
      E: { shape: 'self', rad: 325, hit: 'sure', chan: 3, every: .25,
        self: [{ call(g: Game, c: any) { const A = CStats.now(c.a), b = CStats.of(c.a.c), n = 7 + Math.floor(Math.max(0, A.as / (b.as || .625) - 1) / .25); K.st(c.a).gE = { n, t0: T(g), at: -1, k: 0 }; (c.foes || []).forEach((q: any) => K.takeMark(q, 'garE', c.a)); } }],
        after: [{ call(g: Game, c: any) { const a = c.a, t = T(g); a.castUntil = Math.min(a.castUntil || 0, t); K.add(g, a, 'disarm', 1, 3, a, { id: 'garEd' }); } }],
        tick: [{ call(g: Game, c: any, q: any) {
          const a = c.a, e = K.st(a).gE, t = T(g); if (!e) return;
          if (e.at !== t) { e.at = t; const iv = 3 / e.n, due = (x: any) => Math.min(e.n, Math.floor(Math.max(0, x - e.t0) / iv + 1e-6)); e.k = due(t) - due(t - .25); }   // 이번 0.25초 동안 돈 횟수
          const near = (c.foes || []).filter((x: any) => !x.dead).sort((x: any, y: any) => D(x, a) - D(y, a))[0];
          for (let i = 0; i < e.k && !q.dead; i++) {
            hit(g, c, q, 'E', near === q ? 1.25 : 1);
            const m = K.addMark(g, a, q, 'garE', 1, 999, 6); if (m === 6 || m === 7 || (m > 7 && (m - 7) % 6 === 0)) K.add(g, q, 'arm', -.25, 6, a, { id: 'garEarm' });
          }
        } }],
        end: [{ call(g: Game, c: any) { K.clear(c.a, (x: any) => x.id === 'garEd'); } }],
        dmgEst(g: Game, a: any, q: any) { return fr(a, q, 'E') * 7 * .8; } },
      R: { shape: 'target', r: 400, hit: 'sure', ct: .435, use: ['finish'], fx: [{ dmg: 'R' }] },
    });

    // ================= 나르 =================
    //  분노(0~100): 챔피언과 피해를 주고받으면 2초에 걸쳐 4 · 7 · 11(1 · 6 · 11레벨) · 챔피언 평타 2 · 3.5 · 5.5 · Q 1 · 1.75 · 2.75 · 미니언 평타 0.5 · 0.875 · 1.375. 13초 전투 밖이면 줄어든다
    //  가득 차면 스킬이 거대 나르 것으로 바뀌고 4초 뒤(또는 거대 스킬을 쓰면 바로) 거대 나르 15초 → 작은 나르로 돌아와(체력 비율 유지) 15초 동안 분노 못 참
    //  작은 나르: Q 부메랑(받으면 쿨 40% 반환) · W 과잉 활동(3타 최대 체력 비례) · E 깡총(공속) / 거대 나르: Q 바위(주우면 쿨 70% 반환) · W 강타(기절) · E 짓밟기 · R 나르!(벽에 박으면 기절)
    const mega = (a: MatchPlayer) => K.st(a).form === 'M';
    const gRl = (a: MatchPlayer) => (a.lvl >= 11 ? 2 : a.lvl >= 6 ? 1 : 0);
    // 거대 나르 몸 (능력치: 체력 · 공격력 · 방어력 · 마법 저항 — 영구 스탯 칸에 15초 동안)
    const toMega = (g: Game, a: MatchPlayer) => {
      const k = K.st(a), t = T(g); if (k.big) return; k.big = true; k.form = 'M'; k.preM = 0; k.megaUntil = t + 15; k.res = 100;
      K.setX(g, a, 'hp', L(a, 100, 831)); K.setX(g, a, 'ad', L(a, 8, 48)); K.setX(g, a, 'arm', L(a, 5, 34)); K.setX(g, a, 'mr', L(a, 4, 26));
      a.rng = (175 + 415) / 150;
    };
    const toMini = (g: Game, a: MatchPlayer) => {
      const k = K.st(a), t = T(g), hp0 = a.hp; k.form = ''; k.big = false; k.preM = 0; k.res = 0; k.tired = t + 15;
      for (const x of ['hp', 'ad', 'arm', 'mr']) K.setX(g, a, x, 0);
      if (!a.dead) a.hp = hp0;   // 체력 비율 유지
      a.rng = k.rng0 || a.rng; hyperMs(g, a);
    };
    const rage = (g: Game, a: MatchPlayer, n: number) => { const k = K.st(a), t = T(g); if (mega(a) || t < (k.tired || 0)) return; k.res = Math.min(100, (k.res || 0) + n); if (k.res >= 100) { k.form = 'M'; k.preM = t + 4; } };
    const hyperMs = (g: Game, a: MatchPlayer) => K.add(g, a, 'ms', a.lvl >= 6 ? [.4, .6, .8][Sim3.rank(a, 'R') - 1] : .2, 2, a, { id: 'gnarMs' });
    const hyper = (g: Game, a: MatchPlayer, v: MatchPlayer, f: Fight | null) => { if (mega(a) || v.dead) return; const n = K.addMark(g, a, v, 'hyper', 1, 3, 3.5); if (n >= 3) { K.takeMark(v, 'hyper', a); K.hurt(g, a, v, K.amt(a, 'W', v), f, 'skill:W'); hyperMs(g, a); } };
    const PAIR = { Q: 'Q2', Q2: 'Q', E: 'E2', E2: 'E' };
    // Q 쿨 반환: 전체 재사용 대기의 x만큼 (두 폼이 같이 쓴다)
    const gnarRef = (g: Game, a: MatchPlayer, x: number) => { const t = T(g), sk = kitSk(a, 'Q'); if (!sk || (a.cd2.Q || 0) <= t) return; a.cd2.Q = Math.max(t, a.cd2.Q - x * K.cdOf(a, sk)); a.cd2.Q2 = a.cd2.Q; };
    K.def('Gnar', {
      forms: 1, alt: 'M', resMax: 100,
      dm: {
        Q2: { t: 'p', b: [45, 90, 135, 180, 225], r: [[[140, 140, 140, 140, 140], 'ad']] },
        W2: { t: 'p', b: [45, 75, 105, 135, 165], r: [[[100, 100, 100, 100, 100], 'ad']] },
        E2: { t: 'p', b: [80, 115, 150, 185, 220], r: [[[6, 6, 6, 6, 6], 'hp']] },
      },
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).rng0 = a.rng; },
        deal(g: Game, a: MatchPlayer, v: MatchPlayer) { if (v.side !== a.side) K.st(a).cmb = T(g); },
        take(g: Game, src: MatchPlayer, v: MatchPlayer) { if (src && src.side !== v.side) K.st(v).cmb = T(g); },
        tick(g: Game, a: MatchPlayer) {
          const k = K.st(a), t = T(g), inF = g.fights.some((f) => f.mem.has(a));
          if (k.big) { if (t >= (k.megaUntil || 0)) toMini(g, a); return; }
          if (k.preM) { if (t >= k.preM) toMega(g, a); return; }
          // 미니언 · 몬스터 치기 (CS가 늘었으면 그 1초 동안 평타를 쳤다): 평타 수 × 미니언 몫 + 피해를 주는 동안 2초당 몫
          const cs = a.cs || 0, farm = cs > (k.cs0 ?? cs); k.cs0 = cs;
          if (farm) { k.cmb = t; const A = CStats.now(a); rage(g, a, Math.min(2, A ? A.as : .7) * [.5, .875, 1.375][gRl(a)]!); }
          if (t - (k.cmb ?? -99) <= 2) { k.rageT = t; rage(g, a, [4, 7, 11][gRl(a)]! / 2); }
          // 설계: 싸움 밖에서는 선수가 미니언 치기를 조절해 분노를 95에서 멈춘다 (괜히 거대해지지 않게)
          if (!inF && !mega(a) && (k.res || 0) > 95) k.res = 95;
          if (t - (k.rageT ?? -99) > 13) k.res = Math.max(0, (k.res || 0) - 5);
        },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (mega(a)) return; rage(g, a, [2, 3.5, 5.5][gRl(a)]!); hyper(g, a, v, ctx.f); },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) {
          const p = (PAIR as Dict)[sk.key]; if (p) a.cd2[p] = Math.max(a.cd2[p] || 0, a.cd2[sk.key] || 0);
          if (sk.key === 'Q' && hits.length) rage(g, a, [1, 1.75, 2.75][gRl(a)]!);
          if (sk.key.length > 1 || sk.key === 'R') { if (K.st(a).preM) toMega(g, a); }   // 거대 스킬을 쓰면 바로 커진다
        },
      },
      // Q 부메랑: 끝까지(또는 첫 적에서) 갔다가 나르에게 돌아온다 — 돌아올 때(왕복 시간 뒤) 묶여 있지 않으면 받아서 전체 쿨 40% 반환
      Q: { shape: 'line', r: 1100, w: 110, spd: 2500, ct: .25,
        fx: [{ dmg: 'Q' }, slowR('Q', [.15, .2, .25, .3, .35], 2), { call(g: Game, c: any, q: MatchPlayer) { hyper(g, c.a, q, c.f); } }],
        after: [{ call(g: Game, c: any) { const a = c.a, d = c.hits[0] ? D(c.hits[0], a) : 1100 / 150; K.later(g, T(g) + .25 + 2 * d * 150 / 2500, () => { if (!a.dead && (a.cc || 0) <= T(g)) gnarRef(g, a, .4); }); } }] },
      E: { shape: 'target', r: 475, hit: 'sure', use: ['escape', 'fight'],
        self: [{ dash: 'target', gap: .3 }, { buff: 'as', v: (g: Game, c: any) => asB(c.a, R(c.a, 'E', [.4, .45, .5, .55, .6])!), dur: 6, id: 'gnarE' }],
        fx: [{ dmg: 'E' }, { slow: .8, dur: .5 }] },
      // Q 바위: 첫 적(없으면 끝)에 떨어져 6초 남는다. 0.3초 뒤부터 90 안으로 가면 주워서 전체 쿨 70% 반환
      //  설계: 바위가 375 안이면 걸어가 줍는다 (그보다 멀면 싸움을 두고 가지 않는다)
      Q2: { shape: 'line', r: 1100, w: 180, spd: 2100, ct: .5,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const q = firstOn(a, to, foes, 180, 1100 / 150); return q ? foes.filter((x: MatchPlayer) => Sim.dist(x.pos, q.pos) < 250 / 150 + .8) : []; },
        fx: [{ dmg: 'Q2' }, slowR('Q', [.3, .35, .4, .45, .5], 2)],
        after: [{ call(g: Game, c: any) {
          const a = c.a, at = c.hits[0] ? [...c.hits[0].pos] : Sim3.past(a.pos, c.to, 1100 / 150), t0 = T(g) + .3 + Sim.dist(a.pos, at) * 150 / 2100;
          const look = (n: number) => K.later(g, t0 + n * .5, () => { if (a.dead || n > 11) return; if (Sim.dist(a.pos, at) < 375 / 150 && (a.cc || 0) <= T(g) && K.canAct(a, T(g), 'mv')) { gnarRef(g, a, .7); return; } look(n + 1); });
          look(0);
        } }] },
      W2: { shape: 'line', r: 525, w: 200, ct: .6, fx: [{ dmg: 'W2' }, { cc: 'stun', dur: 1.25 }] },
      E2: { shape: 'circle', r: 675, rad: 375, hit: 'sure', self: [{ dash: 'point', d: 4.5 }],
        fx: [{ dmg: 'E2' }, { slow: .8, dur: .5, if: (g: Game, c: any, q: MatchPlayer) => q === c.tg }] },
      // R 나르!: 주변 적을 590 밀어내고 피해 · 벽에 박으면 피해 50% 더 + 즉시 기절, 아니면 0.4초 뒤 둔화 45%
      R: { shape: 'self', rad: 475, hit: 'sure', form: 'M', ct: .25, use: ['engage'],
        fx: [{ cc: 'knockback', dur: 1.5, call(g: Game, c: any, q: MatchPlayer) {   // cc · dur: 가치 판단용 표시
          const a = c.a, dur = [1.25, 1.5, 1.75][Sim3.rank(a, 'R') - 1]; let wall = false;
          K.add(g, q, 'knockback', 1, .3, a);
          K.push(g, a, q, { dir: 'away', d: 590 / 150, wall: [{ call() { wall = true; } }] }, c);
          hit(g, c, q, 'R', wall ? 1.5 : 1);
          if (wall) K.add(g, q, 'stun', 1, dur, a); else K.later(g, T(g) + .4, () => { if (!q.dead) K.add(g, q, 'ms', -.45, dur, a, { id: 'gnarR' }); });
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return fr(a, q, 'R') * 1.1 + .1; } },
    });

    // ================= 그라가스 =================
    //  패시브 해피 아워(스킬 쓰면 주기적으로 최대 체력 5.5% 회복) · Q 술통 굴리기(익을수록 강해짐) · W 취중 분노(피해 감소 · 다음 평타 범위) · E 몸통 박치기(첫 대상 기절 · 맞히면 쿨 40% 감소) · R 술통 폭발(밀어내기)
    K.def('Gragas', {
      dm: { QM: { t: 'm', b: [80, 120, 160, 200, 240], r: [[[80, 80, 80, 80, 80], 'ap']] } },   // 안 익은 최소 피해 (2초 다 익으면 150%)
      P: { cast(g: Game, a: MatchPlayer) { const k = K.st(a), t = T(g); if (t < (k.pAt || 0)) return; k.pAt = t + L(a, 12, 6); Sim3.heal(g, a, mhp(a) * .055); } },
      // Q 술통 굴리기: 날아가(속도 1000) 떨어진 뒤 2초 동안 익어 피해 · 둔화가 최대 150%까지. 4초가 지나면 저절로 터진다
      //  설계(다시 써서 터뜨리는 때): 다 익었거나 · 안에 있던 적이 가장자리로 빠져나가려 하면(반경 75% 밖) 바로 · 묶인 적이 있으면 바로
      Q: { shape: 'circle', r: 850, rad: 250, spd: 1000, ct: .25, fx: [],
        after: [{ call(g: Game, c: any) {
          const a = c.a, at = [...c.to], t0 = T(g) + Sim.dist(a.pos, at) * 150 / 1000, R0 = 250 / 150 + .6, inside = new Map();
          const boom = () => {
            const x = 1 + .5 * Math.max(0, Math.min(1, (T(g) - t0) / 2)), c2 = { g, a, f: g.fights.find((f) => f.mem.has(a)) || c.f, key: 'Q' };
            foesOf(g, a, at, R0).forEach((q) => { hit(g, c2, q, 'QM', x, 'Q'); K.add(g, q, 'ms', -R(a, 'Q', [.4, .45, .5, .55, .6])! * x, 2, a, { id: 'graQ' }); });
          };
          const look = () => {
            const t = T(g), e = t - t0; if (a.dead) return boom();
            const near = foesOf(g, a, at, R0 + 1), inn = near.filter((q) => Sim.dist(q.pos, at) < R0);
            const leaving = [...inside].some(([q, d0]) => !q.dead && Sim.dist(q.pos, at) > Math.max(d0 + .05, R0 * .75)), held = inn.some((q) => (q.cc || 0) > t || K.is(q, 'root', t));
            inside.clear(); inn.forEach((q) => inside.set(q, Sim.dist(q.pos, at)));
            if (e >= 4 - 1e-6 || (inn.length && (e >= 2 - 1e-6 || leaving || held))) return boom();
            K.later(g, t + .25, look);
          };
          K.later(g, t0, look);
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return fr(a, q, 'QM', 1.35); } },
      W: { shape: 'self', kind: 'self', hit: 'sure', ct: .75, use: ['buff'], v: .3,
        self: [{ buff: 'dr', v: (g: Game, c: any) => R(c.a, 'W', [.1, .12, .14, .16, .18])! + .04 * AP(c.a) / 100, dur: 2.5, id: 'graW' },
          { next: { n: 1, add: 'W', dur: 5, fx: [{ call(g: Game, c: any, q: MatchPlayer) { foesOf(g, c.a, q.pos, 250 / 150 + .8).filter((x) => x !== q).forEach((x) => hit(g, c, x, 'W')); } }] } }, reset] },
      E: { shape: 'line', r: 600, w: 200, use: ['escape', 'fight'],
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const q = firstOn(a, to, foes, 200, 600 / 150); return q ? foes.filter((x: MatchPlayer) => Sim.dist(x.pos, q.pos) < 1.5) : []; },
        self: [{ dash: 'target', gap: .6, d: 4 }],
        fx: [{ dmg: 'E' }, { cc: 'stun', dur: 1 }, { move: 'away', d: 1 }],
        after: [{ call(g: Game, c: any) { const t = T(g); if (c.hits.length && (c.a.cd2.E || 0) > t) c.a.cd2.E = t + (c.a.cd2.E - t) * .6; } }] },
      // R 술통 폭발: 폭심에서 900 밀어낸다. 우리 딜러를 무는 적은 딜러에게서 멀리, 아니면 우리 편 쪽으로 (인섹)
      R: { shape: 'circle', r: 1000, rad: 400, spd: 2000, ct: .25,
        fx: [{ dmg: 'R' }, { cc: 'knockback', dur: 1, call(g: Game, c: any, q: MatchPlayer) {   // cc · dur: 가치 판단용 표시
          const a = c.a, cr = Sim.alive(g, a.side).find((x: MatchPlayer) => x !== a && Sim.isCarry(x) && Sim.dist(x.pos, q.pos) < 3.5);
          K.add(g, q, 'knockback', 1, .5, a);
          if (cr) K.push(g, a, q, { from: cr.pos, d: 4 }, c); else if (q === c.tg) K.push(g, a, q, { dir: 'ally', d: 4 }, c); else K.push(g, a, q, { dir: 'center', d: 3 }, c);
        } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return Sim.alive(g, a.side).some((x: MatchPlayer) => x !== a && Sim.isCarry(x) && Sim.dist(x.pos, tg.pos) < 3.5) ? .15 : 0; } },
    });

    // ================= 그레이브즈 =================
    //  패시브 산탄(가까울수록 여러 알) · Q 탄도(지나가며 + 2초 뒤 터짐) · W 연막(둔화) · E 빠른 발놀림(장전 · 방어력 중첩) · R 기관포(첫 대상 + 뒤쪽 부채꼴 · 반동)
    //  장전 2발: 첫 발 뒤 다음 발은 공속대로, 둘째 발 뒤에는 재장전(기본 2.08초 — 재장전 속도는 공속을 따르되 레벨별 상한 0.651~0.891) · E는 한 발 장전
    //  엔진 한계: W 연막의 근시(시야 축소)는 없다 — 교전 시야를 팀 단위로 보아, 아군 시야가 있는 한 대상 지정에 영향이 없다
    const pellets = (a: MatchPlayer, v: MatchPlayer) => { const d = D(a, v); return d < 1.6 ? 4 : d < 2.6 ? 3 : 2; };
    K.def('Graves', {
      dm: {
        Q1: { t: 'p', b: [45, 65, 85, 105, 125], r: [[[80, 80, 80, 80, 80], 'bad']] },
        Q2: { t: 'p', b: [85, 120, 155, 190, 225], r: [[[40, 65, 90, 115, 140], 'bad']] },
        R2: { t: 'p', b: [200, 320, 440], r: [[[120, 120, 120], 'bad']] },
      },
      P: {
        // 다음 발까지: 탄이 남았으면 공속, 비었으면 재장전 속도 (P.as는 엔진이 공격 시계를 채울 때 읽는다)
        as(a: MatchPlayer, A: any, v: number) { const k = a.k3; return k && k.shell === 0 ? Math.min(v * 1.01, L(a, .651, .891)) : v; },
        fight(g: Game, a: MatchPlayer) { const k = K.st(a); if (T(g) - (k.shotT ?? -99) > 2.08) k.shell = 2; },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const kk = K.st(a); if (!(kk.shell > 0)) kk.shell = 2; kk.shell--; kk.shotT = T(g);
          const n = pellets(a, v), t = T(g); ctx.r.p *= L(a, .7, 1) + (n - 1) * L(a, .233, .333);
          if ((a.cd2.E || 0) > t) a.cd2.E = Math.max(t, a.cd2.E - .5 * n);
          const k = K.st(a); if (k.grit && k.grit.until > t) { k.grit.until = t + 4; K.add(g, a, 'armF', k.grit.n * R(a, 'E', [4, 7, 10, 13, 16])!, 4, a, { id: 'grvE' }); }
        },
      },
      Q: { shape: 'line', r: 925, w: 80, ct: .25,
        fx: [{ dmg: 'Q1' }, { dmg: 'Q2', delay: 1, if: (g: Game, c: any, q: MatchPlayer) => Sim.dist(q.pos, c.to) < 2.2 }] },
      W: { shape: 'circle', r: 950, rad: 250, spd: 1500, ct: .25, fx: [{ dmg: 'W' }, { slow: .5, dur: .5 }] },
      // E: 대상 쪽(챔피언 쪽이면 2중첩) 또는 위험하면 뒤로 · 방어력 중첩(최대 8) · 평타 초기화
      E: { shape: 'target', r: 425, hit: 'sure', kind: 'dash', use: ['fled'], fx: [],
        self: [{ call(g: Game, c: any) {
          const a = c.a, t = T(g), k = K.st(a), tg = c.tg && c.tg !== a ? c.tg : null, back = a.hp < .35 || !tg;
          if (back) K.dash(g, a, { dash: 'away', d: 2.5 }, c); else Sim3.moveToward(g, a, tg.pos, Math.min(2.5, Math.max(0, D(tg, a) - 1.8)));
          const n = Math.min(8, (k.grit && k.grit.until > t ? k.grit.n : 0) + (back ? 1 : 2)); k.grit = { n, until: t + 4 };
          K.add(g, a, 'armF', n * R(a, 'E', [4, 7, 10, 13, 16])!, 4, a, { id: 'grvE' });
          k.shell = Math.min(2, (k.shell ?? 2) + 1);   // 한 발 장전
        } }, reset],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const near = foes.filter((q: MatchPlayer) => D(q, a) < 4).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a));
          if (a.hp < .35 && near.length) return { v: .35, tg: near[0], to: [...a.pos] };
          const tg = foes.filter((q: MatchPlayer) => D(q, a) < a.rng + 2.5).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0]; return tg && a.fled !== f.id ? { v: .22, tg, to: [...tg.pos] } : null;
        } },
      // R 부수기: 첫 챔피언 R 피해 → 뒤쪽 부채꼴 감소 피해 · 400 반동
      R: { shape: 'line', r: 1000, w: 200, spd: 2100, ct: .25,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const q = firstOn(a, to, foes, 200, 1000 / 150); if (!q) return []; return [q, ...foes.filter((x: MatchPlayer) => x !== q && Sim.dist(x.pos, q.pos) < 740 / 150 && D(x, a) > D(q, a) - .3)]; },
        fx: [{ dmg: 'R', if: (g: Game, c: any, q: MatchPlayer) => q === c.hits[0] }, { dmg: 'R2', ifEst: false, if: (g: Game, c: any, q: MatchPlayer) => q !== c.hits[0] }],
        after: [{ call(g: Game, c: any) { if (c.tg) { const a = c.a, dx = a.pos[0] - c.tg.pos[0], dy = a.pos[1] - c.tg.pos[1], Lh = DMath.hypot(dx, dy) || 1; Sim3.move(g, a, [a.pos[0] + dx / Lh * 2.7, a.pos[1] + dy / Lh * 2.7]); } } }] },
    });

    // ================= 그웬 =================
    //  패시브 천 번의 난도질(최대 체력 비례 마법 · 챔피언에게 회복) · Q 싹둑(평타 중첩만큼 더 · 가운데 고정 피해) · W 신성한 안개(밖의 적이 못 때림) · E 종종걸음(공속 · 평타 추가 피해) · R 바느질(3번 · 1 / 3 / 5개)
    const tcut = (a: MatchPlayer, q: MatchPlayer) => (.01 + .0055 * AP(a) / 100) * mhp(q);
    const gwQ = (a: MatchPlayer, q: MatchPlayer, center: boolean) => {
      const n = 1 + K.stk(a, 'snip'), A = AP(a), sn = R(a, 'Q', [10, 15, 20, 25, 30])! + .02 * A, fin = R(a, 'Q', [60, 85, 110, 135, 160])! + .35 * A, tot = n * sn + fin;
      return center ? { m: tot * .5 + tcut(a, q) * (n + 1), t: tot * .5 } : { m: tot };
    };
    const gwIn = (g: Game, a: MatchPlayer) => { const m = a.k3 && a.k3.gwM, t = T(g); if (!m || m.until <= t) return null; if (Sim.dist(a.pos, m.at) > 480 / 150) { if (m.moved) return null; m.moved = true; m.at = [...a.pos]; } return m; };
    K.def('Gwen', {
      P: {
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) { if (!src || src.side === v.side) return; const m = gwIn(g, v); if (m && Sim.dist(src.pos, m.at) > 480 / 150 + .3) ctx.fr = 0; },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), t = T(g), m = tcut(a, v); ctx.r.m += m;
          Sim3.heal(g, a, Math.min(m * .5 * .7, L(a, 10, 25) + .065 * AP(a)));
          K.addStk(g, a, 'snip', 1, 4, 6);
          if ((k.ge || 0) > t) { const d = K.amt(a, 'E', v); if (d) ctx.r.m += d.m; if (k.ge1) { k.ge1 = false; if ((a.cd2.E || 0) > t) a.cd2.E = t + (a.cd2.E - t) * .5; } }
        },
      },
      Q: { shape: 'cone', r: 450, ang: 70, hit: 'sure', ct: .5,
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.hurt(g, c.a, q, gwQ(c.a, q, q === c.tg), c.f, 'skill:Q'); if (q === c.tg) Sim3.heal(g, c.a, Math.min(tcut(c.a, q) * .35, L(c.a, 10, 25) + .065 * AP(c.a))); } }],
        after: [{ call(g: Game, c: any) { K.st(c.a).stk.snip = { n: 0 }; } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, gwQ(a, q, true)); } },
      // W 신성한 안개(반경 480, 4초): 그웬이 안개 안에 있으면 안개 밖의 적은 그웬을 대상으로 못 잡고 맞히지도 못한다 · 추가 방어 · 마저
      //  그웬이 안개 밖으로 나가면 한 번 저절로 다시 써서 안개를 그웬 자리로 옮긴다
      W: { shape: 'self', kind: 'self', hit: 'sure',
        self: [{ call(g: Game, c: any) { K.st(c.a).gwM = { at: [...c.a.pos], until: T(g) + 4, moved: false }; } }, { buff: 'armF', v: (g: Game, c: any) => 22 + .07 * AP(c.a), dur: 4, id: 'gwWa' }, { buff: 'mrF', v: (g: Game, c: any) => 22 + .07 * AP(c.a), dur: 4, id: 'gwWm' }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const inc = Sim3.incoming(g, a, foes), rngd = foes.filter((q: MatchPlayer) => q.rng >= 5 && D(q, a) < q.rng + 1).length; return (inc > .04 && foes.some((q: MatchPlayer) => D(q, a) < 5)) || rngd >= 2 ? { v: .3 + Math.min(.2, inc * 2), tg: a, to: [...a.pos] } : null; } },
      E: { shape: 'target', r: 450, hit: 'sure', fx: [],
        self: [{ dash: 'target', gap: 1 }, { buff: 'as', v: (g: Game, c: any) => asB(c.a, R(c.a, 'E', [.2, .35, .5, .65, .8])!), dur: 4, id: 'gwE' }, { call(g: Game, c: any) { const k = K.st(c.a); k.ge = T(g) + 4; k.ge1 = true; } }, reset],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return fr(a, q, 'E') * 3; } },
      // R 바느질: 6초 안에 두 번 더 (1초 간격) · 바늘 1 · 3 · 5개 (데이터는 9개 합계)
      //  첫 시전 판단은 세 번 모두 맞힐 몫으로 (실전: 다 쓴다)
      R: { win: 6, gap: 1, stages: [1, 3, 5].map((n, i) => ({ shape: 'line', r: 1200, w: 240, spd: 1800, ct: .25, fx: [{ dmg: 'R', x: n / 9 }, { slow: .6, dur: 1.5 }],
        dmgEst: i ? null : (g: Game, a: MatchPlayer, q: MatchPlayer) => fr(a, q, 'R') * 8 / 9 * .7, bonus: i ? null : (g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) => .05 * hits.length })) },
    });

    // ================= 헤카림 =================
    //  패시브 추가 이속 비례 공격력 · Q 광란(중첩마다 피해↑ 쿨↓) · W 공포의 망령(주변 피해 · 그 안에서 받는 피해 회복) · E 파멸의 돌격(가속 → 다음 평타 밀치기 · 기절) · R 그림자의 맹습(돌진 · 도착 지점 공포)
    K.def('Hecarim', {
      dm: { EM: { t: 'p', b: [60, 90, 120, 150, 180], r: [[[100, 100, 100, 100, 100], 'bad']] } },
      P: {
        tick(g: Game, a: MatchPlayer) { K.add(g, a, 'adF', L(a, .12, .24) * bMS(a), 1.2, a, { id: 'hecP' }); },
        deal(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if ((K.st(a).hw || 0) > T(g) && v.side !== a.side && D(v, a) < 525 / 150 + .8) Sim3.heal(g, a, ctx.fr * mhp(v) * .25); },
      },
      Q: { shape: 'self', rad: 375, hit: 'sure',
        cd(a: MatchPlayer) { return Math.max(1.75, 4 - .75 * K.stk(a, 'ramp')); },
        fx: [{ dmg: 'Q', xf: (g: Game, c: any) => 1 + K.stk(c.a, 'ramp') * (.03 + .04 * BAD(c.a) / 100) }],
        after: [{ stack: 'ramp', n: 1, max: 3, dur: 8, if: (g: Game, c: any) => c.hits.length > 0 }] },
      W: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .35, rad: 525,
        self: [{ buff: 'armF', v: (g: Game, c: any) => R(c.a, 'W', [5, 10, 15, 20, 25]), dur: 4, id: 'hecWa' }, { buff: 'mrF', v: (g: Game, c: any) => R(c.a, 'W', [5, 10, 15, 20, 25]), dur: 4, id: 'hecWm' },
          { call(g: Game, c: any) { K.st(c.a).hw = T(g) + 4; } }, { zone: { rad: 525, dur: 4, every: 1, follow: 1, fx: [{ dmg: 'W', x: .25 }] } }] },
      // E 파멸의 돌격: 이속 25→65%로 달려 대상에게 (엔진은 달려 붙는 것을 돌진 한 번으로) — 달린 거리에 따라 피해 최소의 100~200% · 밀치기 150~350 · 기절 0.25초
      //  달린 거리 = 켠 자리에서 대상까지. 최대 효과 거리는 1000 유닛으로 둔다 (자료에 값이 없다). 맞히면 이속 · 유령 상태는 끝난다
      E: { shape: 'target', r: 1000, hit: 'sure',
        self: [{ call(g: Game, c: any) { c.hf = c.tg ? Math.min(1, D(c.tg, c.a) * 150 / 1000) : 0; } }, { dash: 'target', gap: .8, d: 1000 / 150 }, reset],
        fx: [{ dmg: 'EM', xf: (g: Game, c: any) => (1 + (c.hf || 0)) / 2 }, { call(g: Game, c: any, q: MatchPlayer) { K.add(g, q, 'knockback', 1, .25, c.a); K.push(g, c.a, q, { dir: 'away', d: (150 + 200 * (c.hf || 0)) / 150 }, c); } }, { cc: 'stun', dur: .25 }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return fr(a, q, 'EM', (1 + Math.min(1, D(q, a) * 150 / 1000)) / 2); } },
      R: { shape: 'line', r: 1000, w: 300, spd: 1100, use: ['engage'],
        self: [{ call(g: Game, c: any) { c.d0 = c.tg ? D(c.tg, c.a) : 6; } }, { buff: 'unstop', v: 1, dur: .6 }, { dash: 'point', d: 6.7 }],
        fx: [{ dmg: 'R' }, { cc: 'fear', dur: 1.5, durF: (g: Game, c: any) => .5 + .5 * Math.min(1, (c.d0 || 0) / 6.7), if: (g: Game, c: any, q: MatchPlayer) => D(q, c.a) < 315 / 150 + 1 }] },
    });

    // ================= 하이머딩거 =================
    //  패시브 포탑 근처 이속 · Q 포탑(충전 3 · 최대 3개) · W 로켓(주 대상에게 여러 발) · E 수류탄(가운데 기절) · R 업그레이드(다음 기본 스킬 강화: 아펙스 포탑 · 로켓 폭풍 · 번개 수류탄)
    //  엔진 한계: 포탑 체력 · 피해 · 공속 · 레이저(W · E 적중 충전)는 자료(skill-dmg · champ-skills)에 수치가 없어 어림값 — 레이저는 뺐다. 충전(3개 · 20초)은 실제 값
    const turrets = (a: any, t: any) => K.st(a).units.filter((u: any) => (u.name === 'tur' || u.name === 'apex') && u.until > t);
    const upg = (a: any) => K.g && (K.st(a).upg || 0) > T(K.g);
    const useUpg = (key: string) => ({ call(g: Game, c: any) { K.st(c.a).upg = 0; c.a.cd2[key] = Math.max(c.a.cd2[key] || 0, c.a.cd2[key + '2'] || 0); } });
    const tur = (name: string, dur: number, dmg: string, rk: string) => ({ call(g: Game, c: any) { const a = c.a; K.summon(g, a, { name, dur, follow: false, max: 3, dmg, rk, as: 1, rng: 2, fragile: .03 }, c); const u = K.st(a).units.filter((x: any) => x.name === name).slice(-1)[0]; u.pos = Sim.clampP(c.to); } });
    const turTo = (a: any, tg: any) => { const dx = tg.pos[0] - a.pos[0], dy = tg.pos[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, d = Math.min(2.2, Lh * .5); return [a.pos[0] + dx / Lh * d, a.pos[1] + dy / Lh * d]; };
    K.def('Heimerdinger', {
      dm: {
        QT: { t: 'm', b: [7, 11.5, 16, 20.5, 25], r: [[[35, 35, 35, 35, 35], 'ap']] },
        QA: { t: 'm', b: [80, 110, 140], r: [[[30, 30, 30], 'ap']] },
        W2: { t: 'm', b: [10, 15, 20, 25, 30], r: [[[12, 12, 12, 12, 12], 'ap']] },
        WS: { t: 'm', b: [503, 697.5, 892], r: [[[183, 183, 183], 'ap']] },
        EU: { t: 'm', b: [100, 200, 300], r: [[[60, 60, 60], 'ap']] },
      },
      P: { tick(g: Game, a: any) { if (turrets(a, T(g)).some((u: any) => Sim.dist(u.pos, a.pos) < 6)) K.add(g, a, 'ms', .2, 1.2, a, { id: 'heiP' }); } },
      Q: { shape: 'point', r: 350, hit: 'sure', kind: 'self', ammo: { n: 3, re: 20 }, gapA: 1, ct: .25, fx: [],
        self: [tur('tur', 600, 'QT', 'Q')],
        when(g: Game, f: any, a: any, foes: any) { const t = T(g), tg = foes.filter((q: any) => D(q, a) < 8).sort((x: any, y: any) => D(x, a) - D(y, a))[0]; if (!tg) return null; return turrets(a, t).filter((u: any) => Sim.dist(u.pos, a.pos) < 5).length < 3 ? { v: .3, tg, to: turTo(a, tg) } : null; } },
      W: { shape: 'line', r: 1150, w: 200, ct: .25, need: (a: any) => !upg(a),
        hits(a: any, to: any, tg: any, foes: any) { const q = firstOn(a, to, foes, 200, 1150 / 150); return q ? [q] : []; },
        fx: [{ dmg: 'W' }, { dmg: 'W2', x: 2 }] },   // 5발 중 주 대상에 약 3발
      E: { shape: 'circle', r: 925, rad: 250, spd: 1200, ct: .25, need: (a: any) => !upg(a),
        fx: [{ dmg: 'E' }, { slow: .35, dur: 2 }, { cc: 'stun', dur: 1.5, if: (g: Game, c: any, q: any) => Sim.dist(q.pos, c.to) < 1 }] },
      // 업그레이드된 스킬 (R 뒤에만): 쓰면 강화가 사라지고 같은 칸 기본 스킬도 재사용 대기
      Q2: { shape: 'point', r: 450, hit: 'sure', kind: 'self', rk: 'R', free: 1, need: (a: any) => upg(a), fx: [], ct: .25,
        self: [tur('apex', 8, 'QA', 'R'), useUpg('Q')],
        when(g: Game, f: any, a: any, foes: any) { const tg = foes.filter((q: any) => D(q, a) < 6)[0]; return tg && foes.length >= 1 ? { v: .25, tg, to: turTo(a, tg) } : null; } },
      W2: { shape: 'line', r: 1150, w: 300, rk: 'R', free: 1, need: (a: any) => upg(a), ct: .25,
        hits(a: any, to: any, tg: any, foes: any) { const q = firstOn(a, to, foes, 300, 1150 / 150); return q ? foes.filter((x: any) => Sim.dist(x.pos, q.pos) < 1.4) : []; },
        fx: [{ dmg: 'WS', x: .6, rk: 'R' }], after: [useUpg('W')] },   // 20발 중 약 60%가 주 대상에
      E2: { shape: 'circle', r: 925, rad: 450, spd: 1200, rk: 'R', free: 1, need: (a: any) => upg(a), ct: .25,
        fx: [{ dmg: 'EU', rk: 'R' }, { slow: .35, dur: 2 }, { cc: 'stun', dur: 1.5, if: (g: Game, c: any, q: any) => Sim.dist(q.pos, c.to) < 1.5 }], after: [useUpg('E')] },
      R: { shape: 'self', kind: 'self', hit: 'sure', use: ['onFight'], v: .5, need: (a: any) => !upg(a),
        self: [{ call(g: Game, c: any) { K.st(c.a).upg = T(g) + 20; } }] },
    });

    // ================= 흐웨이 =================
    //  Q · W · E 각각 '기분'에 들어가 두 번째 키로 세 갈래 중 하나 (9스킬). 모드 하나 = 한 조합, 같은 칸은 재사용 대기를 같이 쓴다
    //  패시브: 피해 스킬이 표식 → 다음 피해 스킬이 표식을 터뜨려 0.85초 뒤 범위 추가 피해 · R 절망의 소용돌이(3초 커지는 둔화 · 끝에 폭발)
    const hweUse = (g: Game, a: any) => { const w = a.k3 && a.k3.hwe; if (!w || w.n <= 0 || w.until <= T(g)) return false; w.n--; if (a.mpMax) a.mpCur = Math.min(a.mpMax, a.mpCur + R(a, 'W', [45, 50, 55, 60, 65])); return true; };
    K.def('Hwei', {
      dm: {
        QQ: { t: 'm', b: [50, 80, 110, 140, 170], r: [[[70, 70, 70, 70, 70], 'ap'], [[3, 4, 5, 6, 7], 'tmax']] },
        QW: { t: 'm', b: [60, 85, 110, 135, 160], r: [[[25, 25, 25, 25, 25], 'ap']] },
        QE: { t: 'm', b: [70, 140, 210, 280, 350], r: [[[80, 80, 80, 80, 80], 'ap']] },
        WS: { t: 'm', b: [100, 125, 150, 175, 200], r: [[[60, 60, 60, 60, 60], 'ap']] },
        WE: { t: 'm', b: [20, 30, 40, 50, 60], r: [[[15, 15, 15, 15, 15], 'ap']] },
        EQ: { t: 'm', b: [70, 110, 150, 190, 230], r: [[[60, 60, 60, 60, 60], 'ap']] },
        R2: { t: 'm', b: [200, 325, 450], r: [[[80, 80, 80], 'ap']] },
      },
      P: {
        // WE 휘도는 빛: 남은 횟수만큼 평타 · 스킬 적중(대상마다 한 번)에 추가 마법 피해 + 마나 회복
        hit(g: Game, a: any, v: any, ctx: any) { if (hweUse(g, a)) { const d = K.amt(a, 'WE', v, 'W'); if (d) ctx.r.m += d.m; } },
        cast(g: Game, a: any, sk: any, hits: any, c: any) {
          if (sk.dmg) hits.forEach((q: any) => { if (!q.dead && hweUse(g, a)) K.hurt(g, a, q, K.amt(a, 'WE', q, 'W'), c && c.f, 'skill:W'); });
          if (!sk.dmg) return;
          hits.forEach((q: any) => {
            if (!K.mark(q, 'hweiP', a)) { K.addMark(g, a, q, 'hweiP', 1, 1, 4); return; }
            K.takeMark(q, 'hweiP', a); const at = [...q.pos];
            K.later(g, T(g) + .85, () => foesOf(g, a, at, 1.8).forEach((x) => K.hurt(g, a, x, { m: L(a, 35, 230) + .3 * AP(a) }, null, 'skill:P')));
          });
        },
      },
      Q: { ct: .25, modes: {
        qq: { shape: 'line', r: 800, w: 140, spd: 2000, hits(a: any, to: any, tg: any, foes: any) { const q = firstOn(a, to, foes, 140, 800 / 150); return q ? foes.filter((x: any) => Sim.dist(x.pos, q.pos) < 175 / 150 + .8) : []; }, fx: [{ dmg: 'QQ' }] },
        // QW 번개: 1초 뒤 · 혼자 있거나 묶인 대상은 잃은 체력 비례 최대 +200~350%
        qw: { shape: 'circle', r: 1900, rad: 225, land: 1, hit: 'sure',
          hits(a: any, to: any, tg: any, foes: any) { return D(tg, a) <= 1900 / 150 + 1 ? foes.filter((q: any) => Sim.dist(q.pos, tg.pos) < 225 / 150 + .8) : []; },
          fx: [{ dmg: 'QW', xf: (g: Game, c: any, q: any) => (c.hits.length === 1 || (q.cc || 0) > g.t ? 1 + R(c.a, 'Q', [2, 2.375, 2.75, 3.125, 3.5])! * (1 - q.hp) : 1) }],
          dmgEst(g: Game, a: any, q: any) { return fr(a, q, 'QW') * R(a, 'Q', [2, 2.375, 2.75, 3.125, 3.5])! * (1 - q.hp) * .5; } },
        qe: { shape: 'line', r: 1000, w: 250, ct: .35, fx: [{ dmg: 'QE', x: .75 }, { slow: .3, dur: 1.5 }] },
      } },
      W: { modes: {
        // WQ 흐르는 물결: 자신 · 아군 이속 (추격 · 후퇴)
        wq: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .12, self: [{ buff: 'ms', v: (g: Game, c: any) => R(c.a, 'W', [.2, .225, .25, .275, .3])! + .02 * AP(c.a) / 100, dur: 3, to: 'allies', id: 'hweiWQ' }] },
        // WW 반영의 연못: 자신 보호막(아군 75%)
        ww: { shape: 'self', kind: 'self', hit: 'sure', use: ['save'], saveHp: .6, self: [{ shield: 'WS', dur: 3, to: 'allies', x: .85 }] },
        // WE 휘도는 빛: 9초 동안 다음 3번의 평타 · 스킬 적중에 추가 마법 피해 + 마나 회복 (P.hit · P.cast가 센다)
        we: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .2, self: [{ call(g: Game, c: any) { K.st(c.a).hwe = { n: 3, until: T(g) + 9 }; } }] },
      } },
      E: { ct: .25, modes: {
        eq: { shape: 'line', r: 1000, w: 140, spd: 1300, hits(a: any, to: any, tg: any, foes: any) { const q = firstOn(a, to, foes, 140, 1000 / 150); return q ? [q] : []; },
          fx: [{ dmg: 'EQ' }, { cc: 'fear', dur: 1, durF: (g: Game, c: any) => R(c.a, 'E', [1, 1.125, 1.25, 1.375, 1.5]) }, { slow: .6, dur: 1.25 }] },
        // EW 심연의 눈: 1초 뒤 가장 가까운 챔피언에게 날아가 속박
        ew: { shape: 'circle', r: 900, rad: 350, hit: 'sure', hits(a: any, to: any, tg: any) { return D(tg, a) <= 900 / 150 + 1.3 ? [tg] : []; },
          fx: [{ delay: 1, if: (g: Game, c: any, q: any) => Sim.dist(q.pos, c.to) < 4, call(g: Game, c: any, q: any) { hit(g, c, q, 'EQ'); K.add(g, q, 'root', 1, R(c.a, 'E', [1.2, 1.4, 1.6, 1.8, 2]), c.a); } }],
          dmgEst(g: Game, a: any, q: any) { return fr(a, q, 'EQ') * .9 + .08; } },
        // EE 짓누르는 아가리: 0.6초 뒤 가운데로 끌어당기고 피해 · 둔화
        ee: { shape: 'circle', r: 800, rad: 350, land: .6,
          fx: [{ dmg: 'EQ' }, { call(g: Game, c: any, q: any) { Sim3.moveToward(g, q, c.to, Sim.dist(q.pos, c.to)); K.add(g, q, 'pull', 1, .25, c.a); } }, slowR('E', [.4, .475, .55, .625, .7], 1.25)] },
      } },
      // R 절망의 소용돌이: 첫 챔피언 · 3초 동안 피해(총 30~90 + 15%) · 둔화 쌓임(최대 120% → 엔진 상한) · 끝에 주변 폭발
      R: { shape: 'line', r: 1300, w: 180, spd: 1400, ct: .25,
        hits(a: any, to: any, tg: any, foes: any) { const q = firstOn(a, to, foes, 180, 1300 / 150); return q ? [q] : []; },
        fx: [{ dot: 'R', dur: 3 }, { slow: .6, dur: 3 }, { delay: 3, always: 1, call(g: Game, c: any, q: any) { const at = [...q.pos]; foesOf(g, c.a, at, 500 / 150 + .8).concat(q.dead ? [] : [q]).filter((x, i, A) => A.indexOf(x) === i).forEach((x) => hit(g, c, x, 'R2')); } }],
        dmgEst(g: Game, a: any, q: any) { return fr(a, q, 'R') + fr(a, q, 'R2') * .9; },
        bonus(g: Game, a: any, tg: any) { return .12 + (Sim.isCarry(tg) ? .05 : 0); } },
    });

    // ================= 일라오이 =================
    //  패시브 촉수(주기적으로 생김 · 스킬이 부르면 내려친다 · 챔피언을 맞히면 잃은 체력 5% 회복) · Q 촉수 강타 · W 혹독한 가르침(도약 평타 + 촉수 전부) · E 영혼 시험(영혼 → 그릇: 촉수가 스스로 친다) · R 신앙의 도약(챔피언마다 촉수)
    //  촉수: 주기적으로(20~7.25초) 가장 가까운 지형(벽) 가에 생긴다 (근처 900 안에 벽이 없거나 이미 촉수가 있으면 안 생김). 2초 뒤부터 쓸 수 있다
    //  E 영혼: 맞은 챔피언의 영혼을 일라오이 앞으로 끌어낸다(7초 · 그때 체력 · 같은 방어). 영혼이 받은 피해의 25~45%(+공격력 100당 8%)가 본체로 간다
    //   영혼이 죽거나 본체가 1500 밖으로 벗어나면 그릇(3초 · 둔화 80% 1.5초 · 곁에 촉수). 일라오이는 영혼이 있으면 평타 · W를 영혼에게 쓴다 (설계: 그릇 만들기)
    const tents = (a: any, t: any) => K.st(a).units.filter((u: any) => u.name === 'tent' && u.until > t);
    const tentAt = (g: Game, a: any, at: any, dur: any = 60) => { K.summon(g, a, { name: 'tent', dur, follow: false, max: 8, tank: false }, { key: 'P', to: at }); const u = K.st(a).units.filter((x: any) => x.name === 'tent').slice(-1)[0]; u.pos = Sim.clampP(at); u.nx = T(g) + 2; return u; };
    // 가장 가까운 벽 가 (벽 바로 앞, 일라오이 쪽): 16방향 · 0.5칸 간격으로 6칸까지
    const tentWall = (g: Game, a: any) => {
      for (let r = .5; r <= 6 + 1e-6; r += .5) for (let i = 0; i < 16; i++) {
        const an = i / 16 * Math.PI * 2, c = DMath.cos(an), s2 = DMath.sin(an), p = [a.pos[0] + c * r, a.pos[1] + s2 * r];
        if (K.isWall(g, p)) { const q = [a.pos[0] + c * Math.max(0, r - .5), a.pos[1] + s2 * Math.max(0, r - .5)]; return K.isWall(g, q) ? null : q; }
      }
      return null;
    };
    const slamD = (a: any) => { const A = ST(a); return (L(a, 9, 162) + 1.05 * A.ad + .4 * A.ap) * (1 + R(a, 'Q', [.1, .15, .2, .25, .3])!); };
    const ilPct = (a: any) => R(a, 'E', [.25, .3, .35, .4, .45])! + .08 * ST(a).ad / 100;
    const spOf = (g: Game, a: any, q?: any) => { const s = a.k3 && a.k3.spirit; return s && s.until > T(g) && s.hp > 0 && !s.q.dead && (!q || s.q === q) ? s : null; };
    const vessel = (g: Game, a: any, q: any) => {
      const k = K.st(a); k.spirit = null; K.takeMark(q, 'spirit', a); if (q.dead) return;
      K.addMark(g, a, q, 'vessel', 1, 1, 3); K.add(g, q, 'ms', -.8, 1.5, a, { id: 'illE' }); tentAt(g, a, offs(q.pos, 2), 20);
    };
    // 영혼에게 준 피해(완화 전 d): 영혼 체력은 본체 방어로 깎이고, 본체는 그 일부를 받는다
    const toSpirit = (g: Game, a: any, sp: any, d: any, f: any, tag: any) => {
      sp.hp -= Sim3.frac(a, sp.q, d) * mhp(sp.q);
      K.hurt(g, a, sp.q, K.scale(d, ilPct(a)), f, tag);
      if (sp.hp <= 0 && K.st(a).spirit === sp) vessel(g, a, sp.q);
    };
    const slam = (g: Game, a: any, q: any, f: any) => {
      if (q.dead) return;
      const t = T(g), kq = K.st(q), s = kq.ilS && kq.ilS.t > t - .5 ? kq.ilS : (kq.ilS = { t, n: 0 }), x = s.n === 0 ? 1 : s.n === 1 ? .5 : .25; s.n++; s.t = t;
      K.hurt(g, a, q, { p: slamD(a) * x }, f, 'pet:P');
      Sim3.heal(g, a, (1 - a.hp) * mhp(a) * .05);
    };
    const slamAll = (g: Game, a: any, q: any, f: any) => tents(a, T(g)).filter((u: any) => Sim.dist(u.pos, q.pos) < 850 / 150 + .5).forEach(() => slam(g, a, q, f));
    const offs = (p: any, i: any) => [p[0] + DMath.cos(i * 2.1) * 2, p[1] + DMath.sin(i * 2.1) * 2];
    K.def('Illaoi', {
      _tent: (g: Game, a: any, at: any) => tentAt(g, a, at),   // 테스트용
      P: {
        tick(g: Game, a: any) {
          const k = K.st(a), t = T(g);
          if (t >= (k.tNext || 0) && !a.dead && !a.recall) {
            const at = tentWall(g, a); k.tNext = t + L(a, 20, 7.25);
            if (at && !tents(a, t).some((u: any) => Sim.dist(u.pos, at) < 3)) tentAt(g, a, at);
            else if (!at) k.tNext = t + 1;   // 벽이 없으면 가까이 갈 때까지 기다린다
          }
          const f = g.fights.find((x) => x.mem.has(a)); if (!f) return;
          // 영혼: 본체가 1500 밖이면 끊겨 그릇 / 촉수는 영혼을 먼저, 없으면 가장 가까운 그릇을 스스로 친다 (R 중에는 두 배 빠르게)
          const sp = a.k3.spirit; if (sp && (sp.until <= t || sp.q.dead)) a.k3.spirit = null;
          else if (sp && Sim.dist(sp.q.pos, sp.pos) > 1500 / 150) vessel(g, a, sp.q);
          const every = L(a, 4.5, 3.5) * ((k.illR || 0) > t ? .5 : 1), sp2 = spOf(g, a);
          const vs = g.pl.filter((q) => q.side !== a.side && !q.dead && K.mark(q, 'vessel', a));
          tents(a, t).forEach((u: any) => {
            if (t < (u.nx || 0)) return;
            if (sp2 && Sim.dist(u.pos, sp2.pos) < 850 / 150 + .5) { u.nx = t + every; toSpirit(g, a, sp2, { p: slamD(a) }, f, 'pet:P'); return; }
            const q = vs.filter((q) => Sim.dist(u.pos, q.pos) < 850 / 150 + .5).sort((x, y) => Sim.dist(u.pos, x.pos) - Sim.dist(u.pos, y.pos))[0]; if (q) { u.nx = t + every; slam(g, a, q, f); }
          });
        },
        hit(g: Game, a: any, v: any, ctx: any) { const sp = spOf(g, a, v); if (!sp) return; sp.hp -= Sim3.frac(a, v, ctx.r) * mhp(v); ctx.r = K.scale(ctx.r, ilPct(a)); if (sp.hp <= 0) vessel(g, a, v); },
      },
      Q: { shape: 'line', r: 850, w: 200, ct: .75, fx: [{ call(g: Game, c: any, q: any) { slam(g, c.a, q, c.f); } }],
        dmgEst(g: Game, a: any, q: any) { const A = ST(a); return Sim3.frac(a, q, { p: (L(a, 9, 162) + 1.05 * A.ad + .4 * A.ap) * (1 + R(a, 'Q', [.1, .15, .2, .25, .3])!) }); } },
      // W: 대상에게 뛰어가 평타 + 최대 체력 비례 추가 피해 · 닿는 촉수 모두 내려친다. R 중에는 재사용 대기 절반
      W: { shape: 'target', r: 400, hit: 'sure',
        cd(a: any) { return 4 * (K.g && (K.st(a).illR || 0) > T(K.g) ? .5 : 1); },
        self: [{ dash: 'target', gap: 1 }, reset],
        fx: [{ call(g: Game, c: any, q: any) {
          const a = c.a, A = ST(a), d = { p: Math.max(R(a, 'W', [20, 30, 40, 50, 60])!, (R(a, 'W', [3, 3.5, 4, 4.5, 5])! + 4 * A.ad / 100) / 100 * mhp(q)) }, sp = spOf(g, a, q);
          if (sp) { toSpirit(g, a, sp, d, c.f, 'skill:W'); tents(a, T(g)).filter((u: any) => Sim.dist(u.pos, sp.pos) < 850 / 150 + .5).forEach(() => { if (spOf(g, a, q)) toSpirit(g, a, sp, { p: slamD(a) }, c.f, 'pet:P'); }); return; }   // 영혼에게 뛰어든다
          K.hurt(g, a, q, d, c.f, 'skill:W'); slamAll(g, a, q, c.f);
        } }],
        dmgEst(g: Game, a: any, q: any) { return Math.max(R(a, 'W', [20, 30, 40, 50, 60])! / mhp(q), (R(a, 'W', [3, 3.5, 4, 4.5, 5])! + 4 * ST(a).ad / 100) / 100) * .7 + tents(a, T(g)).filter((u: any) => Sim.dist(u.pos, q.pos) < 6.2).length * .04; } },
      // E 영혼 시험: 첫 적 챔피언의 영혼을 0.75초 동안 일라오이 앞으로 끌어낸다 (영혼이 살아 있으면 다시 못 쓴다)
      E: { shape: 'line', r: 950, w: 100, spd: 1900, ct: 1,
        need: (a: any, g: Game) => !g || !spOf(g, a),
        hits(a: any, to: any, tg: any, foes: any) { const q = firstOn(a, to, foes, 100, 950 / 150); return q ? [q] : []; },
        fx: [{ mark: 'spirit', n: 1, max: 1, dur: 7 }, { call(g: Game, c: any, q: any) {
          const a = c.a, dx = q.pos[0] - a.pos[0], dy = q.pos[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1;
          K.st(a).spirit = { q, hp: Math.max(0, q.hp) * mhp(q), pos: Sim.clampP([a.pos[0] + dx / Lh * 1.2, a.pos[1] + dy / Lh * 1.2]), until: T(g) + 7 };
        } }],
        dmgEst(g: Game, a: any) { return tents(a, T(g)).length * .05 + .06; } },
      R: { shape: 'self', rad: 500, hit: 'sure', ct: .5,
        self: [{ buff: 'unstop', v: 1, dur: .5 }],
        fx: [{ dmg: 'R' }, { call(g: Game, c: any, q: any) { const n = (c.tn = (c.tn || 0) + 1); if (n <= 6) tentAt(g, c.a, offs(q.pos, n), 8); } }],
        after: [{ call(g: Game, c: any) { if (c.hits.length) K.st(c.a).illR = T(g) + 8; } }],
        bonus(g: Game, a: any, tg: any, hits: any) { return .1 * hits.length; } },
    });

    // ================= 이렐리아 =================
    //  패시브 이오니아의 열정(스킬 적중 챔피언마다 중첩 · 공속 · 4중첩 평타 추가 피해) · 불안정 표식(E · R) · Q 칼날 쇄도(표식 · 처치면 바로 다시) · W 저항의 춤(충전 피해 감소) · E 쌍검무(기절) · R 선봉의 칼날
    const fervor = (g: Game, a: MatchPlayer, n: number) => { const s = K.addStk(g, a, 'fer', n, 4, 6); K.add(g, a, 'as', asB(a, s * L(a, .1, .25)), 6, a, { id: 'irP' }); return s; };
    const unst = { mark: 'unst', n: 1, max: 1, dur: 5 };
    K.def('Irelia', {
      dm: { WM: { t: 'p', b: [30, 60, 90, 120, 150], r: [[[120, 120, 120, 120, 120], 'ad'], [[120, 120, 120, 120, 120], 'ap']] } },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (!K.stk(a, 'fer')) return; const s = fervor(g, a, 0); if (s >= 4) ctx.r.m += L(a, 10, 61) + .2 * ctx.A.bonusAD; },
        cast(g: Game, a: MatchPlayer, sk: any, hits: MatchPlayer[]) { if (hits.length) fervor(g, a, hits.length); },
      },
      Q: { shape: 'target', r: 600, hit: 'sure', self: [{ dash: 'behind' }],
        fx: [{ dmg: 'Q' }, { call(g: Game, c: any) { Sim3.heal(g, c.a, R(c.a, 'Q', [.09, .1, .11, .12, .13])! * ST(c.a).ad); } },
          { always: 1, call(g: Game, c: any, q: MatchPlayer) { const t = T(g); if (K.mark(q, 'unst', c.a) || q.dead) { K.takeMark(q, 'unst', c.a); c.a.cd2.Q = t + .2; } } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return K.mark(tg, 'unst', a) ? .2 : 0; } },
      // W: 0.75초 모으며 피해 감소 (물리 40~70% · 마법 20~35%) → 휘둘러 최대 피해
      W: { shape: 'self', rad: 375, hit: 'sure', chan: .75,
        self: [{ buff: 'dr', v: (g: Game, c: any) => L(c.a, .3, .52) + .05 * AP(c.a) / 100, dur: 1.25, id: 'irW' }],
        end: [{ call(g: Game, c: any) { foesOf(g, c.a, c.a.pos, 2.6).forEach((q) => hit(g, c, q, 'WM', 1, 'W')); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return fr(a, q, 'WM', 1, 'W'); },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return Sim3.incoming(g, a, g.pl.filter((q) => q.side !== a.side && !q.dead)) > .04 ? .15 : 0; } },
      E: { shape: 'circle', r: 775, rad: 200, spd: 2000, fx: [{ dmg: 'E' }, { cc: 'stun', dur: .75 }, unst] },
      // R 선봉의 칼날: 맞힌 적 모두 피해 · 불안정 표식. 첫 챔피언 둘레에 칼날 울타리 2.5초 (반경 약 300) — 울타리를 처음 지나는 적은 같은 피해 + 둔화 90% 1.5초
      //  울타리 안팎은 0.25초마다 본다: 지난 판정과 안 · 밖이 바뀐 적이 지나간 것
      R: { shape: 'line', r: 1000, w: 320, spd: 2000, ct: .4, fx: [{ dmg: 'R' }, unst],
        after: [{ call(g: Game, c: any) {
          const a = c.a, q0 = c.hits[0]; if (!q0) return; const at = [...q0.pos], RR = 300 / 150, side = new Map(), done = new Set();
          g.pl.filter((q) => q.side !== a.side && !q.dead).forEach((q) => side.set(q, Sim.dist(q.pos, at) < RR));
          K.zone(g, a, { rad: 1200, show: 300, dur: 2.5, every: .25, at: 'to', fx: [{ call(g2: Game, c2: any, q: MatchPlayer) {   // 판정은 넓게(지나가는 적을 보려고), 그림은 실제 울타리 300
            const inn = Sim.dist(q.pos, at) < RR, was = side.get(q); side.set(q, inn);
            if (was == null || was === inn || done.has(q)) return; done.add(q);
            hit(g2, c2, q, 'R'); K.add(g2, q, 'ms', -.9, 1.5, a, { id: 'ireR' }); K.addMark(g2, a, q, 'unst', 1, 1, 5);
          } }] }, { ...c, to: at });
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return fr(a, q, 'R') * 1.5; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return .1 + .06 * hits.length; } },   // 한타 열기 (칼날 울타리 · 불안정 → Q 연속)
    });

    // ================= 아이번 =================
    //  패시브(정글 몹 공격 못 함 → 운영 엔진 몫) · Q 덩굴 올가미(속박 · 아군이 따라 뛰어간다) · W 덤불(그 안 아군 평타 추가 마법) · E 씨앗(보호막 → 2초 뒤 폭발 둔화) · R 데이지(소환수 · 같은 대상 3타 띄움)
    //  W 덤불: 45초 (충전 3개 · 20초). 아이번은 아무 덤불(맵 덤불 포함) 안에서 평타 추가 마법 피해 (나온 뒤 3초) · 아이번 1000 안의 아군도 덤불 안이면 (나온 뒤 1.5초)
    //  엔진 한계: 데이지의 체력 · 공격력 · 공속은 자료에 없어 어림값 (같은 대상 3타 충격파 · 띄움은 실제대로)
    K.def('Ivern', {
      dm: { RD: { t: 'm', b: [70, 100, 130], r: [[[30, 30, 30], 'ap']] } },
      Q: { shape: 'line', r: 1150, w: 160, spd: 1300, ct: .25,
        hits(a: any, to: any, tg: any, foes: any) { const q = firstOn(a, to, foes, 160, 1150 / 150); return q ? [q] : []; },
        fx: [{ dmg: 'Q' }, { cc: 'root', dur: 1.6, durF: (g: Game, c: any) => R(c.a, 'Q', [1.6, 1.7, 1.8, 1.9, 2])! / 1.6 },
          { call(g: Game, c: any, q: any) { const al = Sim.alive(g, c.a.side).filter((x: any) => x !== c.a && x.rng < 5 && Sim.dist(x.pos, q.pos) < 9 && Sim.dist(x.pos, q.pos) > x.rng)[0]; if (al) Sim3.moveToward(g, al, q.pos, Sim.dist(al.pos, q.pos) - 1); } }] },
      W: { shape: 'point', r: 1000, hit: 'sure', kind: 'self', ammo: { n: 3, re: 20 }, gapA: .5, cdFix: 1, ct: .25, fx: [],
        self: [{ call(g: Game, c: any) { const a = c.a; K.summon(g, a, { name: 'brush', dur: 45, follow: false, max: 9 }, c); const u = K.st(a).units.filter((x: any) => x.name === 'brush').slice(-1)[0]; u.pos = Sim.clampP(c.to); } }],
        when(g: Game, f: any, a: any, foes: any, us: any) {
          const t = T(g); if ((K.st(a).wAt || -99) > t - 7) return null;
          const al = us.filter((x: any) => !x.dead && x !== a && x.rng >= 5 && foes.some((q: any) => Sim.dist(q.pos, x.pos) < x.rng + 1));
          const at = al[0] || a; return foes.some((q: any) => D(q, at) < 9) ? { v: .2 + al.length * .05, tg: at, to: [...at.pos] } : null;
        },
        after: [{ call(g: Game, c: any) { K.st(c.a).wAt = T(g); } }] },
      E: { shape: 'ally', r: 750, hit: 'sure', kind: 'ally', to: 'ally',
        self: [{ shield: { b: [75, 115, 155, 195, 235], r: [[[50, 50, 50, 50, 50], 'ap']] }, dur: 2, to: 'ally' }],
        after: [{ delay: 2, always: 1, call(g: Game, c: any) { const al = c.ally || c.a; if (al.dead) return; foesOf(g, c.a, al.pos, 2.4).forEach((q) => { hit(g, c, q, 'E'); K.add(g, q, 'ms', -R(c.a, 'E', [.4, .45, .5, .55, .6])!, 2, c.a, { id: 'ivE' }); }); } }] },
      // R 데이지: 45초 소환수. 같은 챔피언을 3번 치면 충격파로 1초 띄움 (3초에 한 번)
      R: { shape: 'self', kind: 'self', hit: 'sure', ct: .5, use: ['onFight'], v: .5,
        need: (a: any) => !(K.g && K.st(a).units.some((u: any) => u.name === 'daisy' && u.until > T(K.g) && u.hp > 0)),   // 데이지가 살아 있으면 다시 부르지 않는다 (재시전은 이동 명령)
        self: [{ summon: { name: 'daisy', dur: 45, follow: 1, max: 1, dmg: 'RD', rk: 'R', as: .7, rng: 1.2, fragile: .012,
          on: [{ call(g: Game, c: any, q: any) { const k = K.st(c.a), t = T(g); k.dsN = k.dsQ === q ? (k.dsN || 0) + 1 : 1; k.dsQ = q; if (k.dsN >= 3 && t >= (k.dsCd || 0)) { k.dsN = 0; k.dsCd = t + 3; foesOf(g, c.a, q.pos, 1.8).forEach((x) => { K.add(g, x, 'knockup', 1, 1, c.a); K.hurt(g, c.a, x, K.amt(c.a, 'RD', x, 'R'), c.f, 'pet:R'); }); } } }] } }] },
    });
    // 덤불 강화 평타 (아이번 W): 평타 계기 공통 훅 — 같은 편에 아이번이 있는 모든 챔피언(옛 층 포함). 덤불 안이거나 나온 지 얼마 안 됐으면
    const ivBrush = (g: Game, iv: any, pos: any) => K.inBush(pos) || (iv.k3 && iv.k3.units.some((u: any) => u.name === 'brush' && u.until > T(g) && Sim.dist(u.pos, pos) < 450 / 150));
    const ivBonus = (g: Game, iv: any, p: any) => {
      if (iv.dead || Sim3.rank(iv, 'W') < 1) return 0;
      const me = p === iv, t = T(g), k = K.st(p); if (!me && Sim.dist(p.pos, iv.pos) > 1000 / 150) return 0;
      if (ivBrush(g, iv, p.pos)) k.ivT = t; else if (t - (k.ivT ?? -99) > (me ? 3 : 1.5)) return 0;
      return me ? R(iv, 'W', [20, 27.5, 35, 42.5, 50])! + .2 * AP(iv) : R(iv, 'W', [10, 15, 20, 25, 30])! + .1 * AP(iv);
    };
    if (typeof Sim3 !== 'undefined' && Sim3.hook) {
      Sim3.hook('hit', (g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) => { const iv = g.pl.find((p) => p.c === 'Ivern' && p.side === a.side); if (iv) { const b = ivBonus(g, iv, a); if (b) ctx.r.m = (ctx.r.m || 0) + b; } });
      // 덤불을 나온 시각을 알려고 1초마다 덤불 안인지 적어 둔다
      Sim3.hook('tick', (g: Game, p: MatchPlayer) => { if (p.c !== 'Ivern' || p.dead) return; g.pl.forEach((q) => { if (q.side === p.side && !q.dead && (q === p || Sim.dist(q.pos, p.pos) <= 1000 / 150) && ivBrush(g, p, q.pos)) K.st(q).ivT = T(g); }); });
    }

    // ================= 잔나 =================
    //  패시브 순풍(추가 이속 비례 평타 · W 추가 피해) · Q 울부짖는 돌풍(모은 시간만큼 사거리 · 피해 · 띄움↑) · W 서풍(둔화) · E 폭풍의 눈(아군 보호막 + 공격력, 둔화 · 띄움 적중 시 쿨 20% 반환) · R 계절풍(밀어내기 + 3초 채널링 회복)
    const bmsJ = (a: any) => 345 * (R(a, 'W', [.06, .07, .08, .09, .1])! + .02 * AP(a) / 100) + 45;
    K.def('Janna', {
      dm: {
        QM: { t: 'm', b: [55, 90, 125, 160, 195], r: [[[50, 50, 50, 50, 50], 'ap']] },   // 바로 날린 피해 (모으지 않음)
        QS: { t: 'm', b: [10, 15, 20, 25, 30], r: [[[10, 10, 10, 10, 10], 'ap']] },      // 1초 모을 때마다 더
      },
      P: {
        hit(g: Game, a: any, v: any, ctx: any) { ctx.r.m += .3 * bmsJ(a); },
        cast(g: Game, a: any, sk: any, hits: any) { if (!hits.length || !'QWR'.includes(sk.key[0])) return; const t = T(g), E = kitSk(a, 'E'); if (E && (a.cd2.E || 0) > t) a.cd2.E = Math.max(t, a.cd2.E - .2 * K.cdOf(a, E)); },
      },
      // Q 울부짖는 돌풍: 회오리를 최대 3초 모았다 날린다 — 1초마다 피해 +(10~30 +10% AP) · 띄움 0.5→1.25초 · 사거리 1100→1750 · 속도 880→1408. 모으는 동안에도 움직이고 다른 스킬을 쓴다
      //  설계: 적이 우리 쪽(잔나 · 딜러 4칸 안)으로 들어오면 바로 날리고(tap), 아니면 3초 모아 날린다(full: 그때 직선 위의 적)
      Q: { modes: {
        tap: { shape: 'line', r: 1100, w: 240, spd: 880,
          when(g: Game, f: any, a: any, foes: any, us: any) { return foes.some((q: any) => us.some((x: any) => (x === a || Sim.isCarry(x)) && D(q, x) < 4)) ? {} : null; },
          fx: [{ dmg: 'QM' }, { cc: 'knockup', dur: .5 }] },
        full: { shape: 'line', r: 1750, w: 240, spd: 1408, hit: 'sure',
          when(g: Game, f: any, a: any, foes: any, us: any) { return foes.some((q: any) => us.some((x: any) => (x === a || Sim.isCarry(x)) && D(q, x) < 4)) ? null : {}; },
          fx: [{ delay: 3, call(g: Game, c: any, q: any) {
            const a = c.a, far = 1750 / 150; if (a.dead || q.dead || D(q, a) > far || Sim3.seg(a.pos, Sim3.past(a.pos, c.to, far), q.pos) > 240 / 300 + .8) return;
            if (g.r() >= Sim3.hitP(g, a, c.sk.fx, q, c.sk)) return;   // 날아가는 동안 피할 수 있다
            const d = K.amt(a, 'QM', q, 'Q'), e = K.amt(a, 'QS', q, 'Q'); if (!d || !e) return; K.hurt(g, a, q, { m: d.m + 3 * e.m }, c.f, 'skill:Q'); K.add(g, q, 'knockup', 1, 1.25, a);
          } }],
          dmgEst(g: Game, a: any, q: any) { return fr(a, q, 'QM') + 3 * fr(a, q, 'QS', 1, 'Q') * .6; } },
      } },
      W: { shape: 'target', r: 550, hit: 'sure', ct: .25,
        fx: [{ dmg: 'W' }, { call(g: Game, c: any, q: any) { K.hurt(g, c.a, q, { m: .3 * bmsJ(c.a) }, c.f, 'skill:W'); K.add(g, q, 'ms', -Math.min(.99, R(c.a, 'W', [.2, .24, .28, .32, .36])! + .06 * AP(c.a) / 100), 2, c.a, { id: 'janW' }); } }] },
      E: { shape: 'ally', r: 800, hit: 'sure', kind: 'ally', to: 'ally',
        self: [{ shield: { b: [80, 120, 160, 200, 240], r: [[[55, 55, 55, 55, 55], 'ap']] }, dur: 4, to: 'ally' }, { buff: 'adF', v: (g: Game, c: any) => R(c.a, 'E', [10, 15, 20, 25, 30])! + .1 * AP(c.a), dur: 4, to: 'ally', id: 'janE' }] },
      // R 계절풍: 주변 적을 가까울수록 멀리(최대 875) 밀어내고, 3초 채널링으로 자신 · 주변 아군 회복 (총 300~600 + 150% AP)
      R: { shape: 'self', rad: 725, hit: 'sure', chan: 3, kind: 'self',
        self: [{ zone: { rad: 725, dur: 3, every: 1, follow: 1, chanOf: 1, ally: [{ heal: { b: [100, 150, 200], r: [[[50, 50, 50], 'ap']] }, to: 'target', rk: 'R' }] } }],
        fx: [{ call(g: Game, c: any, q: any) { K.add(g, q, 'knockback', 1, .5, c.a); K.push(g, c.a, q, { dir: 'away', d: Math.max(1.5, 875 / 150 - D(q, c.a) * .7) }, c); } }],
        when(g: Game, f: any, a: any, foes: any, us: any) {
          const near = foes.filter((q: any) => D(q, a) < 725 / 150 + .8); if (!near.length) return null;
          const thr = near.filter((q: any) => us.some((x: any) => (x === a || Sim.isCarry(x)) && Sim.dist(x.pos, q.pos) < 3)).length, low = us.filter((x: any) => !x.dead && x.hp < .4 && D(x, a) < 5).length;
          return thr >= 2 || (thr >= 1 && low >= 1) || low >= 2 ? { v: .4 + .1 * (thr + low), tg: a, to: [...a.pos], hits: near } : null;
        } },
    });

    // ================= 자르반 4세 =================
    //  패시브 평타 현재 체력 8%(같은 대상 6초에 한 번) · Q 용의 일격(방어력 감소 · 깃발까지 끌려가며 띄움) · W 황금 방패(둔화 + 보호막) · E 데마시아의 깃발(공속 · 깃발 피해) · R 대격변(지형 고리)
    //  R 대격변: 반경 350 둥근 지형 벽 3.5초 — 8조각 벽(스킬 벽: 밀치기 · 벽 쿵이 막힌다)과, 걸어서는 안팎을 못 넘게 0.25초마다 자리를 되돌린다
    //   돌진 · 점멸(엔진의 순간 이동)은 넘을 수 있다 (실제로도 벽 너머로 넘는 돌진 · 점멸로 빠져나간다)
    const jvRing = (g: Game, a: MatchPlayer, at: Pt) => {
      const t = T(g), RR = 350 / 150, inside = new Set(g.pl.filter((q) => !q.dead && Sim.dist(q.pos, at) < RR));
      for (let i = 0; i < 8; i++) { const an = i / 8 * Math.PI * 2, p = [at[0] + DMath.cos(an) * RR, at[1] + DMath.sin(an) * RR]; (g.k3w ||= []).push({ at: p, from: [...at], len: 2 * RR * DMath.tan(Math.PI / 8) + .1, until: g.t + 3.5, side: a.side, jv: 1 }); }
      const keep = () => {
        if (T(g) > t + 3.5 - 1e-6) return;
        g.pl.forEach((q) => {
          if (q.dead) { inside.delete(q); return; }
          const inn = Sim.dist(q.pos, at) < RR, jumped = q.warp === g.t;   // 이번 초에 돌진 · 점멸 · 밀려남(엔진 Sim3.move)
          if (inn !== inside.has(q) && !jumped) {   // 걸어서 넘으려 함 → 벽 앞으로
            const dx = q.pos[0] - at[0], dy = q.pos[1] - at[1], Lh = DMath.hypot(dx, dy) || 1, r = inside.has(q) ? RR - .3 : RR + .3;
            q.pos = Sim.clampP([at[0] + dx / Lh * r, at[1] + dy / Lh * r]);
          } else if (inn !== inside.has(q)) { if (inn) inside.add(q); else inside.delete(q); }
        });
        K.later(g, T(g) + .25, keep);
      };
      K.later(g, t + .25, keep);
    };
    const flag = (a: MatchPlayer, t: number) => K.st(a).units.find((u: any) => u.name === 'flag' && u.until > t);
    K.def('JarvanIV', {
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) { if (K.mark(v, 'jvP', a)) return; K.addMark(g, a, v, 'jvP', 1, 1, 6); ctx.r.p += Math.max(20, .08 * Math.max(0, v.hp) * mhp(v)); },
        fight(g: Game, a: MatchPlayer) { K.add(g, a, 'as', asB(a, R(a, 'E', [.2, .225, .25, .275, .3])!), 600, a, { id: 'jvEp' }); },
      },
      // Q: 깃발이 창 길이 안에 있으면 깃발까지 끌려가며 경로 · 주변 적을 0.75초 띄운다 (E→Q)
      Q: { shape: 'line', r: 770, w: 160, ct: .4,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) {
          const t = K.g ? T(K.g) : 0, fl = flag(a, t);
          if (fl && Sim.dist(fl.pos, a.pos) <= 770 / 150 + 1) return foes.filter((q: MatchPlayer) => Sim3.seg(a.pos, fl.pos, q.pos) < 1.4 || Sim.dist(q.pos, fl.pos) < 1.8);
          return lineHits(a, to, foes, 160, 770 / 150);
        },
        self: [{ call(g: Game, c: any) { const fl = flag(c.a, T(g)); if (fl && Sim.dist(fl.pos, c.a.pos) <= 770 / 150 + 1) { c.eq = 1; Sim3.move(g, c.a, fl.pos); } } }],
        fx: [{ dmg: 'Q' }, { debuff: 'arm', v: (g: Game, c: any) => -R(c.a, 'Q', [.1, .14, .18, .22, .26])!, dur: 3, id: 'jvQ' }, { cc: 'knockup', dur: .75, if: (g: Game, c: any) => !!c.eq }],
        bonus(g: Game, a: MatchPlayer) { return K.g && flag(a, T(K.g)) ? .2 : 0; } },
      W: { shape: 'self', rad: 600, hit: 'sure', kind: 'self',
        fx: [slowR('W', [.15, .2, .25, .3, .35], 2)],
        after: [{ call(g: Game, c: any) { const a = c.a, n = c.hits.length; Sim3.addShield(g, a, (R(a, 'W', [60, 80, 100, 120, 140])! + .7 * BAD(a) + .013 * mhp(a) * n) / mhp(a), 4); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const n = foes.filter((q: MatchPlayer) => D(q, a) < 600 / 150 + .8); return n.length && (Sim3.incoming(g, a, foes) > .02 || n.length >= 2) ? { v: .2 + .05 * n.length, tg: a, to: [...a.pos], hits: n } : null; } },
      E: { shape: 'circle', r: 860, rad: 200,
        fx: [{ dmg: 'E' }],
        after: [{ call(g: Game, c: any) {
          const a = c.a; K.summon(g, a, { name: 'flag', dur: 8, max: 1 }, c); const u = K.st(a).units.filter((x: any) => x.name === 'flag').slice(-1)[0]; u.pos = Sim.clampP(c.to);
          K.zone(g, a, { rad: 600, dur: 8, every: 1, at: 'to', ally: [{ buff: 'as', v: (g2: Game, c2: any, w: MatchPlayer) => (w === c2.a ? 0 : asB(w, R(c2.a, 'E', [.2, .225, .25, .275, .3])!)), dur: 1.2, to: 'target', id: 'jvEz' }] }, c);
        } }],
        bonus(g: Game, a: MatchPlayer) { const Q = kitSk(a, 'Q'); return Q && K.ready(g, a, Q) ? .2 : 0; } },
      R: { shape: 'target', r: 650, hit: 'sure', use: ['engage'],
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return D(tg, a) <= 650 / 150 + 1.3 ? foes.filter((q: MatchPlayer) => Sim.dist(q.pos, tg.pos) < 325 / 150 + .8) : []; },
        self: [{ buff: 'unstop', v: 1, dur: .35 }, { dash: 'target', gap: .1, d: 6 }],
        fx: [{ dmg: 'R' }, { cc: 'ground', dur: 3.5, call() {} }],   // cc · dur: 가치 판단용 표시 (가둠 — 실제 효과는 jvRing)
        after: [{ call(g: Game, c: any) { jvRing(g, c.a, [...c.a.pos] as Pt); } }] },
    });

    // ================= 잭스 =================
    //  패시브 연속 공격(공속 중첩 8) · R 패시브 3타째(R 중 2타째) 추가 마법 · Q 도약 공격 · W 강화(다음 평타 / Q) · E 반격(2초 평타 회피 · 범위 피해 25% 감소 → 기절 + 회피 수만큼 피해) · R 무기의 달인(방어 · 마저)
    K.def('Jax', {
      dm: { E1: { t: 'm', b: [40, 70, 100, 130, 160], r: [[[70, 70, 70, 70, 70], 'ap'], [[3.5, 3.5, 3.5, 3.5, 3.5], 'tmax']] } },
      P: {
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), t = T(g), n = K.addStk(g, a, 'ra', 1, 8, 2.5); K.add(g, a, 'as', asB(a, n * L(a, .05, .125)), 2.5, a, { id: 'jaxP' });
          if (a.lvl >= 6) { k.rn = (k.rn || 0) + 1; if (k.rn >= ((k.jaxR || 0) > t ? 2 : 3)) { k.rn = 0; ctx.r.m += R(a, 'R', [75, 130, 185])! + .6 * ctx.A.ap; } }
        },
        take(g: Game, src: MatchPlayer, v: MatchPlayer, ctx: any) { if (!K.is(v, 'jaxE', T(g)) || !src || src.side === v.side) return; if (ctx.tag === 'auto') { ctx.fr = 0; K.st(v).dodge = (K.st(v).dodge || 0) + 1; } else ctx.fr *= .75; },
      },
      Q: { shape: 'target', r: 700, hit: 'sure', self: [{ dash: 'target', gap: .5 }],
        fx: [{ dmg: 'Q' }, { call(g: Game, c: any, q: MatchPlayer) { const k = K.st(c.a), i = k.next.findIndex((x: any) => x.key === 'W' && x.n > 0 && x.until > T(g)); if (i >= 0) { k.next.splice(i, 1); hit(g, c, q, 'W'); } } }] },
      W: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .3, self: [{ next: { n: 1, add: 'W', dur: 10 } }, reset] },
      // E: 1.5초 버틴 뒤 다시 써서 기절 1초 + 피해 (회피한 평타마다 20%, 최대 100%)
      E: { shape: 'self', rad: 375, hit: 'sure',
        self: [{ buff: 'jaxE', v: 1, dur: 2 }, { call(g: Game, c: any) { K.st(c.a).dodge = 0; } }],
        after: [{ delay: 1.5, call(g: Game, c: any) { const a = c.a, x = 1 + .2 * Math.min(5, K.st(a).dodge || 0); K.clear(a, (s: any) => s.type === 'jaxE'); foesOf(g, a, a.pos, 375 / 150 + .8).forEach((q) => { hit(g, c, q, 'E1', x); K.add(g, q, 'stun', 1, 1, a); }); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return fr(a, q, 'E1') * 1.3; },
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return .12 * hits.length; } },
      R: { shape: 'self', rad: 375, hit: 'sure', ct: .25,
        fx: [{ dmg: 'R' }],
        after: [{ call(g: Game, c: any) {
          const a = c.a, n = c.hits.length; if (!n) return; const b = BAD(a), arm = R(a, 'R', [25, 50, 75])! + .4 * b + (n - 1) * (R(a, 'R', [20, 25, 30])! + .1 * b);
          K.add(g, a, 'armF', arm, 8, a, { id: 'jaxRa' }); K.add(g, a, 'mrF', arm * .6, 8, a, { id: 'jaxRm' }); K.st(a).jaxR = T(g) + 8;
        } }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer, hits: MatchPlayer[]) { return .15 + .05 * hits.length; } },
    });

    // ================= 제이스 =================
    //  망치(근접) ↔ 대포(원거리) 변신 R (1레벨부터 · 6초). 망치: Q 하늘로(도약 · 둔화) · W 전격 지대 · E 천둥 강타(밀어내기) / 대포: Q 전격 폭발(가속 관문을 지나면 +40%) · W 초전하(3연타) · E 가속 관문
    //  변신하면 다음 평타: 망치 → 추가 마법 / 대포 → 방어 · 마저 감소. 망치 자세는 방어 · 마저
    const jForm = (g: Game, a: MatchPlayer, f: string) => {
      const k = K.st(a), t = T(g); k.form = f; a.rng = f === 'C' ? (500 + 415) / 150 : (125 + 415) / 150; k.jNext = f;
      K.add(g, a, 'ms', .12, .75, a, { id: 'jayP' });
      if (f === 'C') K.clear(a, (x: any) => x.id === 'jayHa' || x.id === 'jayHm');
      else { const v = lv4(a, [5, 15, 25, 35])! + .075 * BAD(a); K.add(g, a, 'armF', v, 9999, a, { id: 'jayHa' }); K.add(g, a, 'mrF', v, 9999, a, { id: 'jayHm' }); }
    };
    K.def('Jayce', {
      forms: 1, alt: 'C', rLvl: 1, rFree: 1,
      dm: { Q2: { t: 'p', b: [60, 110, 160, 210, 260, 310], r: [[[140, 140, 140, 140, 140, 140], 'bad']] } },
      P: {
        init(g: Game, a: MatchPlayer) { jForm(g, a, ''); K.st(a).jNext = null; },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), t = T(g);
          if (k.jNext != null) { if (k.jNext === 'C') { const s = -lv4(a, [.1, .15, .2, .25])!; K.add(g, v, 'arm', s, 5, a, { id: 'jayS' }); K.add(g, v, 'mr', s, 5, a, { id: 'jaySm' }); } else ctx.r.m += lv4(a, [25, 60, 95, 130])! + .3 * ctx.A.bonusAD; k.jNext = null; }
          if (k.hyp && k.hyp.n > 0 && k.hyp.until > t) { ctx.r.p = ctx.A.ad * (ctx.crit ? 1 + ctx.A.critX : 1) * R(a, 'W', [.7, .78, .86, .94, 1.02, 1.1])!; if (--k.hyp.n <= 0) K.clear(a, (x: any) => x.id === 'jayW2'); }
        },
      },
      Q: { shape: 'target', r: 600, hit: 'sure', self: [{ dash: 'target', gap: .6, d: 4.5 }],
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return D(tg, a) <= 600 / 150 + 1.3 ? foes.filter((q: MatchPlayer) => Sim.dist(q.pos, tg.pos) < 1.9) : []; },
        fx: [{ dmg: 'Q' }, slowR('Q', [.35, .4, .45, .5, .55, .6], 2)] },
      W: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .3, rad: 285,
        self: [{ zone: { rad: 285, dur: 4, every: 1, follow: 1, fx: [{ dmg: 'W', x: .25 }] } }] },
      E: { shape: 'target', r: 240, hit: 'sure', ct: .25, fx: [{ dmg: 'E' }, { cc: 'knockback', dur: .5, d: 4 }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return Sim.alive(g, a.side).some((x: MatchPlayer) => x !== a && Sim.isCarry(x) && Sim.dist(x.pos, tg.pos) < 3) ? .2 : 0; } },
      // 대포 Q: 가속 관문(E)이 준비돼 있으면 같이 써서 +40% (실전 EQ)
      Q2: { shape: 'line', r: 1050, w: 140, spd: 1450, ct: .2,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const q = firstOn(a, to, foes, 140, 1050 / 150); return q ? foes.filter((x: MatchPlayer) => Sim.dist(x.pos, q.pos) < 1.9) : []; },
        self: [{ call(g: Game, c: any) { const E = kitSk(c.a, 'E2'); if (E && K.ready(g, c.a, E)) { c.a.cd2.E2 = T(g) + K.cdOf(c.a, E); Sim3.pay(c.a, 'E'); c.gate = 1; K.add(g, c.a, 'ms', R(c.a, 'E', [.35, .4, .45, .5, .55, .6])! * .5, 3, c.a, { id: 'jayGate' }); } } }],
        fx: [{ dmg: 'Q2', xf: (g: Game, c: any) => (c.gate ? 1.4 : 1) }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { const E = kitSk(a, 'E2'); return fr(a, q, 'Q2') * (E && K.ready(K.g, a, E) ? 1.4 : 1); } },
      W2: { shape: 'self', kind: 'self', hit: 'sure', use: ['buff'], v: .3,
        self: [{ buff: 'as', v: 3.6, dur: 4, id: 'jayW2' }, { call(g: Game, c: any) { K.st(c.a).hyp = { n: 3, until: T(g) + 4 }; } }, reset] },
      E2: { shape: 'self', kind: 'self', hit: 'sure', use: ['escape'], self: [{ buff: 'ms', v: (g: Game, c: any) => R(c.a, 'E', [.35, .4, .45, .5, .55, .6]), dur: 3, to: 'allies', id: 'jayGate' }] },
      R: { shape: 'self', kind: 'self', hit: 'sure', cd: 6, free: 1, form: '*', fx: [],
        self: [{ call(g: Game, c: any) { jForm(g, c.a, K.st(c.a).form === 'C' ? '' : 'C'); } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const k = K.st(a), t = T(g), n = foes.filter((q: MatchPlayer) => !q.dead).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0]; if (!n) return null;
          const d = D(n, a), up = (key: string) => (a.cd2[key] || 0) <= t;
          if (k.form === 'C' && ((d < 2.5 && a.hp > .4) || (d < 5 && up('Q') && (!up('Q2') || d < 3)))) return { v: .3, tg: a, to: [...a.pos] };
          if (k.form !== 'C' && ((d > 4.5 && up('Q2')) || (a.hp < .35 && d < 3 && !up('E')) || (!up('Q') && !up('E') && d > 2.5))) return { v: .3, tg: a, to: [...a.pos] };
          return null;
        } },
    });

    // ================= 진 =================
    //  패시브 속삭임(4발 · 4번째 확정 치명타 + 잃은 체력 비례 · 공속 대신 공격력) · Q 춤추는 유탄(튕김 · 처치마다 +35%) · W 살상 연희(표식 대상 속박) · E 강제 관람(덫) · R 커튼 콜(채널링 · 4발 · 4번째 치명타)
    //  탄 4발: 공속은 늘지 않고(기본 공속 고정 — 추가 공속은 공격력으로) 4발을 다 쏘면 2.5초 재장전 (10초 전투 밖이면 남은 탄도 채운다)
    //  E 연꽃 덫: 던진 자리에 놓여 1초 뒤 무장 · 180초. 적이 밟으면 2초 동안 35% 둔화 뒤 폭발 (덫에 1초 안에 또 맞으면 65%) · 챔피언을 죽이면 그 자리에 덫
    const jhM = (g: Game, q: MatchPlayer, a: MatchPlayer) => K.mark(q, 'jhM', a) || (q.hp < .98 && g.fights.some((f) => f.mem.has(q)));
    const jhTrap = (g: Game, a: MatchPlayer, at: number[], land: number) => {
      const t0 = T(g) + land + 1, RR = 260 / 150 + .6;
      K.zone(g, a, { rad: 260, dur: 180 + land + 1, every: .25, at: 'to', fx: [{ call(g2: Game, c2: any, q: MatchPlayer) {
        const z = c2.zone; if (!z || z.boom || T(g2) < t0 - 1e-6 || Sim.dist(q.pos, at) > RR) return;
        z.boom = 1; z.until = T(g2) + 2.01;   // 밟음: 2초 둔화 뒤 폭발 (그동안 들어오는 적도 둔화)
        const slow = () => foesOf(g2, a, at, RR).forEach((x) => K.add(g2, x, 'ms', -.35, .5, a, { id: 'jhE' }));
        for (let i = 0; i < 8; i++) K.later(g2, T(g2) + i * .25, slow);
        K.later(g2, T(g2) + 2, () => foesOf(g2, a, at, RR).forEach((x) => { const kx = K.st(x), tt = T(g2), red = (kx.jhE || -9) > tt - 1; kx.jhE = tt; hit(g2, { a, f: g2.fights.find((f: Fight) => f.mem.has(x)), key: 'E' }, x, 'E', red ? .65 : 1); K.addMark(g2, a, x, 'jhM', 1, 1, 4); }));
      } }] }, { a, g, key: 'E', to: at, foes: [], us: [] });
    };
    K.def('Jhin', {
      dm: { R1: { t: 'p', b: [64, 128, 192], r: [[[25, 25, 25], 'ad']] } },
      P: {
        as(a: MatchPlayer, A: any, v: number) { const k = a.k3, B = CStats.of(a.c) || {}; return k && k.sh === 4 ? 1 / 2.5 : Math.min(v, B.as || .625); },   // 4발째 뒤에는 재장전 2.5초
        init(g: Game, a: MatchPlayer) { K.st(a).sh = 0; },
        fight(g: Game, a: MatchPlayer) { const A = CStats.now(a), b = CStats.of(a.c), bas = Math.max(0, A.as / (b.as || .625) - 1); K.add(g, a, 'adF', A.ad * (L(a, .04, .44) + .35 * A.crit + .3 * bas), 600, a, { id: 'jhinP' }); },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          const k = K.st(a), t = T(g); if (t - (k.shT ?? -99) > 10) k.sh = 0; k.shT = t; k.sh = ((k.sh || 0) % 4) + 1;
          if (ctx.crit || k.sh === 4) { const A = CStats.now(a), b = CStats.of(a.c), bas = Math.max(0, A.as / (b.as || .625) - 1); K.add(g, a, 'ms', .14 + .4 * bas, 2, a, { id: 'jhinMs' }); }   // 치명타면 이속
          if (k.sh === 4) { ctx.crit = true; ctx.r.p = ctx.A.ad * (1 + ctx.A.critX) * .86 + (a.lvl >= 11 ? .25 : a.lvl >= 6 ? .2 : .15) * (1 - Math.max(0, v.hp)) * mhp(v); }
          else if (ctx.crit) ctx.r.p *= .86;
        },
        deal(g: Game, a: MatchPlayer, v: MatchPlayer) { if (v.side !== a.side) K.addMark(g, a, v, 'jhM', 1, 1, 4); },
        kill(g: Game, a: MatchPlayer, v: MatchPlayer, me: boolean) { if (me) jhTrap(g, a, [...v.pos], 0); },   // 처치한 챔피언 자리에 덫
      },
      Q: { shape: 'target', r: 550, hit: 'sure', ct: .25,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { if (D(tg, a) > 550 / 150 + 1.3) return []; const out = [tg]; while (out.length < 4) { const l = out[out.length - 1], n = foes.filter((q: MatchPlayer) => !out.includes(q) && Sim.dist(q.pos, l!.pos) < 3).sort((x: MatchPlayer, y: MatchPlayer) => Sim.dist(x.pos, l!.pos) - Sim.dist(y.pos, l!.pos))[0]; if (!n) break; out.push(n); } return out; },
        fx: [{ dmg: 'Q', xf: (g: Game, c: any) => 1 + .35 * (c.killed || 0) }] },
      W: { shape: 'line', r: 2500, w: 90, ct: .75,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const q = firstOn(a, to, foes, 90, 2500 / 150); return q ? [q] : []; },
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { c.mk = jhM(g, q, c.a); } }, { dmg: 'W' }, { cc: 'root', dur: 1, durF: (g: Game, c: any) => R(c.a, 'W', [1.25, 1.5, 1.75, 2, 2.25]), if: (g: Game, c: any) => !!c.mk }],
        bonus(g: Game, a: MatchPlayer, tg: MatchPlayer) { return jhM(g, tg, a) ? .15 : -.05; } },
      // E: 덫을 대상 발밑(움직이는 쪽으로 조금 앞)에 놓는다 — 무장 뒤 밟은 적이 터뜨린다 (덫 효과는 jhTrap)
      E: { shape: 'circle', r: 750, rad: 260, hit: 'sure', ammo: { n: 2, re: [24, 21.5, 19, 16.5, 14] }, gapA: 2, ct: .25, fx: [],
        after: [{ call(g: Game, c: any) { jhTrap(g, c.a, [...c.to], .25); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return fr(a, q, 'E') * ((q.cc || 0) > g.t ? .9 : .6); } },
      // R 커튼 콜: 싸움 안에서만 (채널링). 1초마다 한 발 — 맞힌 대상 잃은 체력만큼 최대 +300% · 4번째 2배 · 둔화 80%
      R: { shape: 'line', r: 3500, w: 160, spd: 5000, chan: 4, every: 1, ct: 1,
        need: (a: MatchPlayer, g: Game) => !!g && g.fights.some((f) => f.mem.has(a)),
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { return foes.filter((q: MatchPlayer) => D(q, a) <= 3500 / 150 && Sim3.seg(a.pos, Sim3.past(a.pos, to, 3500 / 150), q.pos) < 4); },
        self: [{ call(g: Game, c: any) { K.st(c.a).jRn = 0; } }],
        tick: [{ call(g: Game, c: any, q: MatchPlayer) {
          const a = c.a, k = K.st(a), t = T(g); if (k.jRt === t) return; k.jRt = t;
          const tg = (c.hits || []).filter((x: MatchPlayer) => !x.dead).sort((x: MatchPlayer, y: MatchPlayer) => x.hp - y.hp)[0]; if (!tg) return; const n = (k.jRn = (k.jRn || 0) + 1); if (n > 4) return;
          if (g.r() >= Sim3.hitP(g, a, c.sk.fx, tg, c.sk)) return;
          K.hurt(g, a, tg, K.scale(K.amt(a, 'R1', tg, 'R'), (1 + 3 * (1 - Math.max(0, tg.hp))) * (n === 4 ? 2 : 1)), c.f, 'skill:R'); K.add(g, tg, 'ms', -.8, .5, a, { id: 'jhinR' });
        } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return fr(a, q, 'R1', (1 + 3 * (1 - q.hp)) * 5 * .55, 'R'); } },
    });

    // ================= 징크스 =================
    //  패시브 신난다!(관여하면 이속 · 공속 중첩, 공속 상한 무시) · Q 무기 바꾸기(미니건 공속 중첩 / 로켓 사거리 · 범위 110%) · W 빠직(둔화) · E 덫(밟으면 속박) · R 초강력 로켓(멀리 갈수록 강함 · 맵 전체)
    const rkt = (a: MatchPlayer) => !!K.st(a).rkt;
    const jinxR = (a: MatchPlayer, q: MatchPlayer, prim: boolean) => { const d = Math.max(0, D(q, a)) * 150, sc = Math.min(1, .1 + .9 * d / 1500), m = K.amt(a, 'RMAX', q, 'R'), x = K.amt(a, 'RMISS', q, 'R'); return { p: ((m ? m.p : 0) * sc + (x ? x.p : 0)) * (prim ? 1 : .8) }; };
    K.def('Jinx', {
      dm: {
        RMAX: { t: 'p', b: [300, 450, 600], r: [[[155, 155, 155], 'bad']] },
        RMISS: { t: 'p', b: [0], r: [[[25, 30, 35], 'tmiss']] },
      },
      P: {
        init(g: Game, a: MatchPlayer) { K.st(a).rng0 = a.rng; },
        kill(g: Game, a: MatchPlayer) { const n = K.addStk(g, a, 'exc', 1, 5, 6); K.add(g, a, 'as', .25 * n, 6, a, { id: 'jinxP' }); K.add(g, a, 'asUncap', 1, 6, a, { id: 'jinxU' }); K.add(g, a, 'ms', .9, 3, a, { id: 'jinxMs' }); },
        as(a: MatchPlayer, A: any, v: number) { return rkt(a) ? v * .93 : v; },
        hit(g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) {
          if (rkt(a)) {
            ctx.r.p *= 1.1; if (a.mpMax) a.mpCur = Math.max(0, a.mpCur - 20);
            foesOf(g, a, v.pos, 250 / 150).filter((q) => q !== v).forEach((q) => K.hurt(g, a, q, { p: ctx.r.p }, ctx.f, 'auto', { auto: true }));
          } else { const n = K.addStk(g, a, 'rev', 1, 3, 2.5), b = R(a, 'Q', [.15, .275, .4, .525, .65]); K.add(g, a, 'as', asB(a, b! * (1 + .5 * (n - 1))), 2.5, a, { id: 'jxQ' }); }
        },
      },
      // Q: 상대가 미니건 사거리 밖이거나 대상 주변에 둘 이상 몰려 있으면 로켓, 아니면 미니건
      Q: { shape: 'self', kind: 'self', hit: 'sure', cd: .9, cdFix: 1, fx: [],
        self: [{ call(g: Game, c: any) { const a = c.a, k = K.st(a); k.rkt = !k.rkt; a.rng = (k.rng0 || a.rng) + (k.rkt ? R(a, 'Q', [80, 110, 140, 170, 200])! / 150 : 0); if (!k.rkt) a.rng = k.rng0 || a.rng; K.clear(a, (x: any) => x.id === 'jxQ'); K.st(a).stk.rev = { n: 0 }; } }],
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const k = K.st(a), r0 = k.rng0 || a.rng, rk = r0 + R(a, 'Q', [80, 110, 140, 170, 200])! / 150, tg = foes.filter((q: MatchPlayer) => !q.dead).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0]; if (!tg) return null;
          const d = D(tg, a), clump = foes.filter((q: MatchPlayer) => q !== tg && Sim.dist(q.pos, tg.pos) < 250 / 150 + .6).length;
          const want = (d > r0 + .2 && d <= rk + 1.5) || clump >= 1;
          return want !== rkt(a) ? { v: .2, tg: a, to: [...a.pos] } : null;
        } },
      W: { shape: 'line', r: 1450, w: 120, spd: 3300, ct: .5,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const q = firstOn(a, to, foes, 120, 1450 / 150); return q ? [q] : []; },
        fx: [{ dmg: 'W' }, slowR('W', [.4, .5, .6, .7, .8], 2)] },
      // E 뻥뻥 덫: 대상 자리를 가운데로 던진 방향과 직각으로 3개(225 간격) — 0.4초 착지 + 0.75초 무장 · 5초. 적 챔피언이 닿으면 터져 주변 적 피해 + 챔피언 속박 1.5초 (챔피언마다 하나만)
      //  5초가 지나면 저절로 터져 주변 피해. 엔진 한계: 적이 보이는 덫을 돌아서 걷지는 않는다 (그래서 묶인 적 · 가까이 달려드는 적에게만 던진다)
      E: { shape: 'circle', r: 925, rad: 225, hit: 'sure', fx: [],
        after: [{ call(g: Game, c: any) {
          const a = c.a, at = [...c.to], dx = at[0] - a.pos[0], dy = at[1] - a.pos[1], Lh = DMath.hypot(dx, dy) || 1, px = -dy / Lh * 1.5, py = dx / Lh * 1.5, t0 = T(g) + 1.15;
          const ch = [-1, 0, 1].map((i) => ({ p: [at[0] + px * i, at[1] + py * i], on: true })), got = new Set(), Rc = 115 / 150 + .5, Rb = 225 / 150 + .3;
          const boom = (u: any, g2: Game) => { u.on = false; foesOf(g2, a, u.p, Rb).forEach((q) => { if (got.has(q)) return; got.add(q); K.add(g2, q, 'root', 1, 1.5, a); hit(g2, { a, f: g2.fights.find((f: Fight) => f.mem.has(q)), key: 'E' }, q, 'E'); }); };
          K.zone(g, a, { rad: 600, show: 0, marks: () => ch.filter((u) => u.on).map((u) => ({ p: u.p, r: 115 })), dur: 1.15 + 5, every: .25, at: 'to', self: [{ always: 1, call(g2: Game) {   // 판정용 지역(안 그림) · 덫 셋만 그린다
            if (T(g2) < t0 - 1e-6) return;
            ch.forEach((u) => { if (u.on && foesOf(g2, a, u.p, Rc).some((q) => !got.has(q))) boom(u, g2); });
            if (T(g2) >= t0 + 5 - 1e-6) ch.forEach((u) => { if (u.on) { u.on = false; foesOf(g2, a, u.p, Rb).forEach((q) => hit(g2, { a, f: g2.fights.find((f) => f.mem.has(q)), key: 'E' }, q, 'E')); } });
          } }] }, { ...c, to: at });
        } }],
        dmgEst(g: Game, a: any, q: any) { return fr(a, q, 'E') * ((q.cc || 0) > g.t ? .9 : .5); },
        // 쓰는 때: 묶여 있어 덫이 무장될 때까지 못 움직일 적(발밑) · 3칸 안으로 달려든 적(나와 그 사이)
        when(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) {
          const t = T(g), held = foes.filter((q: MatchPlayer) => D(q, a) < 925 / 150 + .5 && ((q.cc || 0) > t + .9 || K.is(q, 'root', t)))[0];
          if (held) return part({ v: .3, tg: held, to: [...held.pos], hits: [held] });
          const dv = foes.filter((q: MatchPlayer) => D(q, a) < 3).sort((x: MatchPlayer, y: MatchPlayer) => D(x, a) - D(y, a))[0];
          return dv ? { v: .22, tg: dv, to: [a.pos[0] + (dv.pos[0] - a.pos[0]) * .5, a.pos[1] + (dv.pos[1] - a.pos[1]) * .5], hits: [dv] } : null;
        } },
      // R: 맵 전체. 첫 챔피언에 닿아 터짐 — 거리 비례 10~100% (잃은 체력 몫은 그대로) · 주변 80%
      R: { shape: 'global', r: 99999, w: 280, spd: 1700, ct: .6,
        hits(a: MatchPlayer, to: number[], tg: MatchPlayer, foes: MatchPlayer[]) { const q = firstOn(a, to, foes, 280, 150); return q ? [q, ...foes.filter((x: MatchPlayer) => x !== q && Sim.dist(x.pos, q.pos) < 225 / 150 + .8)] : []; },
        fx: [{ call(g: Game, c: any, q: MatchPlayer) { K.hurt(g, c.a, q, jinxR(c.a, q, q === c.hits[0]), c.f, 'skill:R'); } }],
        dmgEst(g: Game, a: MatchPlayer, q: MatchPlayer) { return Sim3.frac(a, q, jinxR(a, q, true)); } },
    });
  })();
};
