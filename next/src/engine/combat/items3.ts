// 타입 검사 켬 (5단계 정리: 경기 상태 Game · 선수 MatchPlayer는 engine/types.ts, 나머지 인자는 아직 any) — 5단계 1차 옮김: 옛 js/items3.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Sim3 · Kit3 · Items3 · Champs3)를 채운다
//   훅 · Kit3.add 등록 순서가 결과를 정하므로, 설치 순서는 옛 index.html 순서 그대로 (engine/combat/index.ts)
// 경기 엔진 v3: 아이템 효과 (설계: docs/engine-v3-plan.md 2.6)
//  능력치(공격력 · 공속 · 관통 · 흡혈 …)는 champstats가 이미 더한다. 여기는 그 밖의 '효과'만
//  프로 빌드 상위 아이템 위주. 수치는 현재 라이브 서버 기준 어림 (피해 종류를 구분하지 않는 곳은 주석에 적음)
//  훅 종류 (Sim3.H): hit 평타 1타 · skill 스킬 적중 · take 받는 피해 · tick 1초마다 · amp 피해 배율
import { DMath } from '../../core/dmath';
import { def } from './def';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const ENV = ["Sim", "Sim3", "CStats", "Items3"] as const;

export const install = (env: Dict) => {
  const { Sim, Sim3, CStats, Items3 } = env;
  def(Items3, part({
    // 선수가 가진 완성 아이템 이름 (인벤토리가 바뀔 때만 다시 만든다)
    set(p: MatchPlayer) {
      // 지난번 아이템 이름들과 그대로 비교 (매번 이름을 이어 붙이던 것 — 결과는 같다)
      const I = p.inv, n = p._i3n;
      if (n && p._i3 && n.length === I.length) { let same = true; for (let i = 0; i < I.length; i++) if (n[i] !== I[i].n) { same = false; break; } if (same) return p._i3; }
      p._i3n = I.map((i: any) => i.n); p._i3 = new Set(p._i3n);
      return p._i3;
    },
    has(p: MatchPlayer, n: string) { return this.set(p).has(n); },
    T: (g: Game) => g.tt ?? g.t,
    ranged: (p: MatchPlayer) => p.rng >= 5,
    base(A: any) { return A.ad - A.bonusAD; },
    // 같은 효과의 재사용 대기 (선수 · 효과마다)
    cd(p: MatchPlayer, id: string, t: number, n: number) { const m = (p._icd ||= {}); if ((m[id] ?? -1e9) > t) return false; m[id] = t + n; return true; },
    // 지속 피해를 쌓아 두는 버프 (마법 공학 · 리안드리 등)
    dot(g: Game, a: MatchPlayer, v: MatchPlayer, d: any, n: number, id: string) { Sim3.dot(g, a, v, d, n, 'item:' + id, 'item'); },
  }));

  (() => {
    if (typeof Sim3 === 'undefined') return;
    const I = Items3, has = (p: MatchPlayer, n: string) => p.inv && I.has(p, n);

    // ---------- 평타 1타 ----------
    Sim3.hook('hit', (g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) => {
      const A = CStats.now(a), t = I.T(g), r = ctx.r, V = CStats.now(v);
      // 주문검 계열: 스킬을 쓴 뒤 다음 평타 (1.5초 재사용 대기)
      if (a.sb && a.sb > t - 10 && I.cd(a, 'sb', t, 1.5)) {
        a.sb = 0;
        if (has(a, 'Trinity Force')) r.p += I.base(A) * 2;                                   // 삼위일체: 기본 공격력 200%
        else if (has(a, 'Essence Reaver')) r.p += I.base(A) + A.bonusAD * .4;                // 정수 약탈자: 기본 100% + 추가 40%
        else if (has(a, 'Iceborn Gauntlet')) r.p += I.base(A);                               // 얼어붙은 건틀릿: 기본 100% (둔화 장판은 생략)
        else if (has(a, 'Lich Bane')) r.m += I.base(A) * .75 + A.ap * .45;                   // 리치베인
      }
      // 갈라진 하늘: 챔피언마다 8초에 한 번 첫 평타가 치명타 + 회복 (기본 공격력 + 잃은 체력 6%)
      if (has(a, 'Sundered Sky') && I.cd(a, 'sky:' + g.pl.indexOf(v), t, 8)) {
        if (!ctx.crit) r.p += A.ad * A.critX;
        Sim3.heal(g, a, I.base(A) + (1 - a.hp) * A.maxHP * .06);
      }
      // 크라켄 학살자: 3타마다 추가 물리 피해, 대상 잃은 체력에 비례해 최대 +75%
      if (has(a, 'Kraken Slayer') && (a._kr = (a._kr || 0) + 1) % 3 === 0) r.p += (140 + 4.5 * a.lvl) * (1 + .75 * (1 - v.hp)) * (I.ranged(a) ? .8 : 1);
      // 몰락한 왕의 검: 현재 체력 비례 (근접 9% · 원거리 6%)
      if (has(a, 'Blade of the Ruined King') && V) r.p += v.hp * V.maxHP * (I.ranged(a) ? .06 : .09);
      // 내셔 이빨 · 구인수 · 마법 공학 화염포 계열
      if (has(a, "Nashor's Tooth")) r.m += 15 + A.ap * .2;
      if (has(a, "Guinsoo's Rageblade")) r.m += 30 * ((a._gu = (a._gu || 0) + 1) % 3 === 0 ? 2 : 1);   // 3타마다 적중 효과 한 번 더 (어림: 자기 피해 두 배)
      if (has(a, 'Rapid Firecannon') && I.cd(a, 'rfc', t, 5)) r.m += 60;                    // 충전된 평타 (5초에 한 번 어림)
      if (has(a, 'Statikk Shiv') && I.cd(a, 'shiv', t, 5)) r.m += 90;
      // 월식: 2타 안에 맞히면 최대 체력 6%(원거리 4%) + 보호막 (6초)
      if (has(a, 'Eclipse') && V && I.cd(a, 'ecl', t, 6)) { r.p += V.maxHP * (I.ranged(a) ? .04 : .06); Sim3.addShield(g, a, (160 + A.bonusAD * .4) / A.maxHP, 2); }
      // 칠흑의 양날 도끼 · 필멸자의 운명(치유 감소)
      if (has(a, 'Black Cleaver')) shred(g, v, t);
      if (has(a, 'Mortal Reminder') || has(a, 'Chempunk Chainsword')) v.gw = { v: .4, until: t + 3 };
    });

    // 칠흑: 물리 피해를 줄 때마다 방어력 6% 감소, 5번까지 (30%), 6초
    function shred(g: Game, v: MatchPlayer, t: number) { const s = v.shred && v.shred.until > t ? v.shred.v : 0; v.shred = { v: Math.min(.3, s + .06), until: t + 6 }; }
    function mshred(g: Game, v: MatchPlayer, t: number) { const s = v.mshred && v.mshred.until > t ? v.mshred.v : 0; v.mshred = { v: Math.min(.3, s + .075), until: t + 6 }; }

    // ---------- 스킬 적중 ----------
    Sim3.hook('skill', (g: Game, a: MatchPlayer, _: any, ctx: any) => {
      const A = CStats.now(a), t = I.T(g), hits = ctx.hits || [];
      if (!A) return;
      if (['Trinity Force', 'Essence Reaver', 'Iceborn Gauntlet', 'Lich Bane'].some((n) => has(a, n))) a.sb = t;
      if (!hits.length) return;
      for (const v of hits) {
        if (v.dead) continue;
        const V = CStats.now(v); if (!V) continue;
        if (has(a, "Liandry's Torment")) I.dot(g, a, v, { m: V.maxHP * .02 }, 3, 'liandry');            // 리안드리: 최대 체력 2%/초, 3초
        if (has(a, 'Blackfire Torch')) I.dot(g, a, v, { m: (60 + A.ap * .12) / 3 }, 3, 'torch');      // 블랙파이어 횃불
        if (has(a, 'Malignance') && ctx.s.key === 'R') I.dot(g, a, v, { m: (60 + A.ap * .05) / 3 }, 3, 'malig');
        if (has(a, 'Black Cleaver') && !(A.magic > .7)) shred(g, v, t);
        if (has(a, "Bloodletter's Curse") && A.magic > .3) mshred(g, v, t);                         // 저주받은 피: 마법 저항 7.5%씩, 30%까지
        if (has(a, 'Mortal Reminder') || has(a, 'Morellonomicon') || has(a, 'Chempunk Chainsword')) v.gw = { v: .4, until: t + 3 };
        if (has(a, "Rylai's Crystal Scepter")) { v.slow = Math.max(v.slow || 0, t + 1); v.slowV = Math.max(v.slowV || 0, .3); }
        if (has(a, "Serylda's Grudge")) { v.slow = Math.max(v.slow || 0, t + 1); v.slowV = Math.max(v.slowV || 0, .3); }
      }
      // 마법공학 로켓 벨트: 싸움에서 40초마다 한 번 (돌진 + 마법 피해)
      if (has(a, 'Hextech Rocketbelt') && I.cd(a, 'belt', t, 40)) { const v = hits[0]; if (!v.dead) Sim3.deal(g, a, v, Sim3.frac(a, v, { m: 125 + A.ap * .15 }) * Sim3.mul(g, a, v, true), ctx.f, { tag: 'item' }); }
    });

    // ---------- 피해 배율 ----------
    Sim3.hook('amp', (g: Game, a: MatchPlayer, v: MatchPlayer, skill?: boolean) => {
      const A = CStats.now(a), V = CStats.now(v), t = I.T(g); let k = 1;
      if (!A || !V) return 1;
      if (has(a, "Lord Dominik's Regards")) k *= 1 + Math.min(.15, Math.max(0, V.maxHP - A.maxHP) / 2000 * .15);   // 거인 학살자
      if (has(a, 'Shadowflame') && v.hp < .4) k *= 1 + .2 * A.magic;                                // 그림자불꽃: 체력 40% 아래 마법 피해 치명타
      if (has(a, 'Riftmaker') && a.fightT0 != null && t - a.fightT0 >= 3) k *= 1.08;                               // 균열 생성기: 싸움 3초 뒤 8%
      if (has(a, "Liandry's Torment") && a.fightT0 != null && t - a.fightT0 >= 3) k *= 1.06;                       // 리안드리: 오래 싸우면 (최대 6%)
      if (has(a, 'Spear of Shojin') && skill) k *= 1.08;                                              // 쇼진: 스킬 피해 (중첩 평균)
      if (has(a, 'Horizon Focus') && skill) k *= 1.06;
      return k;
    });

    // ---------- 받는 피해 ----------
    Sim3.hook('take', (g: Game, a: MatchPlayer, v: MatchPlayer, ctx: any) => {
      const t = I.T(g); if (!v.inv) return;
      if (v.stasis > t) { ctx.fr = 0; return; }                                                       // 존야 · 수호 천사 정지 중
      const V = CStats.now(v); if (!V) return;
      // 밴시의 장막 · 밤의 끝자락: 스킬 하나를 막는다 (40초)
      if (/^skill/.test(ctx.tag) && (has(v, "Banshee's Veil") || has(v, 'Edge of Night')) && I.cd(v, 'veil', t, 40)) { ctx.fr = 0; return; }
      // 죽음의 무도: 받은 피해 30%를 3초에 걸쳐 나눠 받는다 (물리만인데 피해 종류를 모르므로 25%로)
      if (has(v, "Death's Dance") && ctx.tag !== 'dot' && ctx.tag !== 'item' && a !== v) {
        const d = ctx.fr * .25; ctx.fr -= d; Sim3.dot(g, a, v, { t: d * V.maxHP / 3 }, 3, 'dd:' + g.pl.indexOf(a), 'dot');
      }
      const left = v.hp + (v.sh && v.sh.until > g.t ? v.sh.v : 0) - ctx.fr;
      // 생명선 계열 (체력 30% 아래로 떨어지면 보호막, 90초)
      if (left < .3 && left > 0) {
        if (has(v, "Sterak's Gage") && I.cd(v, 'life', t, 90)) Sim3.addShield(g, v, (V.maxHP - (CStats.of(v.c).hp + CStats.of(v.c).hpL * CStats.grow(v.lvl))) * .6 / V.maxHP, 4);
        else if (has(v, 'Immortal Shieldbow') && I.cd(v, 'life', t, 90)) Sim3.addShield(g, v, (320 + 25 * v.lvl) / V.maxHP, 3);
        else if (has(v, "Seraph's Embrace") && I.cd(v, 'life', t, 90)) Sim3.addShield(g, v, (200 + (v.mpCur || 0) * .2) / V.maxHP, 3);
        else if (has(v, "Maw of Malmortius") && I.cd(v, 'life', t, 90)) Sim3.addShield(g, v, (200 + CStats.now(v).bonusAD * 2.25) / V.maxHP, 3);
      }
      // 죽을 피해
      if (left <= 0) {
        // 존야: 아직 안 썼으면 2.5초 정지 (120초). 실력이 좋을수록 제때 누른다
        if (has(v, "Zhonya's Hourglass") && ((v._icd || {}).zh ?? -1) <= t && g.r() < .55 + Sim3.A(v, 'reflex') * .3) {
          I.cd(v, 'zh', t, 120); v.stasis = t + 2.5; v.cc = Math.max(v.cc || 0, t + 2.5); ctx.fr = Math.max(0, v.hp - .05); return;
        }
        // 수호 천사: 4초 뒤 기본 체력 50%로 되살아남 (300초) — 정지 4초 + 체력으로 어림
        if (has(v, 'Guardian Angel') && I.cd(v, 'ga', t, 300)) { ctx.fr = 0; v.hp = Math.max(v.hp, .45); v.sh = null; v.stasis = t + 4; v.cc = Math.max(v.cc || 0, t + 4); return; }
      }
      // 수집가: 체력 5% 아래면 처형
      if (a.inv && has(a, 'The Collector') && v.hp - ctx.fr < .05) ctx.fr = Math.max(ctx.fr, v.hp + (v.sh && v.sh.until > g.t ? v.sh.v : 0));
    });

    // ---------- 1초마다 ----------
    Sim3.hook('tick', (g: Game, p: MatchPlayer) => {
      if (!p.inv || !p.inv.length) return;
      const t = g.t, f = g.fights.find((x) => x.mem.has(p));
      p.fightT0 = f ? p.fightT0 ?? t : null;   // 이번 싸움에 들어온 때 (균열 생성기 · 리안드리)
      if (!f) return;
      const A = CStats.now(p); if (!A) return;
      const foes = [...f.mem].filter((q) => q.side !== p.side && !q.dead && Sim.dist(q.pos, p.pos) < 2.5);
      const us = [...f.mem].filter((q) => q.side === p.side && !q.dead && Sim.dist(q.pos, p.pos) < 6);
      // 불타는 아이템 (태양불꽃 · 공허한 광휘 · 잭쇼 · 끝없는 절망): 가까운 적에게 초당 피해
      const bonusHP = A.maxHP - (CStats.of(p.c).hp + CStats.of(p.c).hpL * CStats.grow(p.lvl));
      const burn = (has(p, 'Sunfire Aegis') || has(p, 'Hollow Radiance') ? 20 + bonusHP * .01 : 0) + (has(p, 'Unending Despair') ? (15 + bonusHP * .015) / 5 : 0);
      if (burn > 0) foes.forEach((q) => Sim3.deal(g, p, q, Sim3.frac(p, q, { m: burn }) * Sim3.mul(g, p, q, true), f, { tag: 'item' }));
      if (has(p, 'Unending Despair') && foes.length) Sim3.heal(g, p, (25 + bonusHP * .025) / 5 * foes.length);
      // 서폿 액티브: 강철의 솔라리 펜던트(아군 보호막) · 구원(회복) — 싸움이 커지고 우리가 맞고 있으면 (90초)
      const hurt = us.filter((q) => q.hp < .6).length;
      if (f.size >= 6 && hurt >= 2) {
        if (has(p, 'Locket of the Iron Solari') && I.cd(p, 'locket', t, 90)) us.forEach((q) => Sim3.addShield(g, q, (200 + 10 * p.lvl) / Sim3.maxHP(q) * (1 + A.hsp), 2.5));
        else if (has(p, 'Redemption') && I.cd(p, 'redem', t, 90)) us.forEach((q) => Sim3.heal(g, q, (200 + 10 * p.lvl) * (1 + A.hsp)));
      }
    });
  })();
};
