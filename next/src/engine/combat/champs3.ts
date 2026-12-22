// 타입 검사 켬 (5단계 정리: 경기 상태 Game · 선수 MatchPlayer는 engine/types.ts, 나머지 인자는 아직 any) — 5단계 1차 옮김: 옛 js/champs3.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Sim3 · Kit3 · Items3 · Champs3)를 채운다
//   훅 · Kit3.add 등록 순서가 결과를 정하므로, 설치 순서는 옛 index.html 순서 그대로 (engine/combat/index.ts)
// 경기 엔진 v3: 챔피언 메커니즘 (설계: docs/engine-v3-plan.md 2.7)
//  기본은 스킬 데이터 자동 처리. 여기는 데이터로 안 나오는 것만 (패시브 · 중첩 · 튕김 · 소환수)
//  passive를 가진 챔피언은 combat3의 '일반 패시브 보정'을 받지 않는다 (두 번 세지 않게)
import { DMath } from '../../core/dmath';
import { def } from './def';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const ENV = ["Sim", "Sim3", "Skills", "CStats", "Kit3", "Champs3"] as const;

export const install = (env: Dict) => {
  const { Sim, Sim3, Skills, CStats, Kit3, Champs3 } = env;
  def(Champs3, part({
    K: {
      // 루시안 패시브(빛의 집행자): 스킬을 쓰면 다음 평타가 두 번 (두 번째는 공격력 50~60%, 치명타 적용)
      Lucian: { passive: 1 },
      // 카이사 패시브(부식 상처): 평타마다 마법 피해 + 4중첩에서 터지면 잃은 체력 15% (+주문력 100당 6%)
      Kaisa: { passive: 1 },
      // 칼리스타 E(뽑아 찢기): 평타마다 창이 박히고 E로 터뜨린다 → 창 하나 몫을 평타에 붙인 기댓값
      Kalista: { passive: 1 },
      // 나피리 패시브(우리가 더 강하다): 사냥개 셋이 같은 대상을 문다
      Naafiri: { passive: 1 },
      // 시비르 W(튕기는 부메랑): 4초 동안 평타가 주변 적 둘에게 튕긴다
      Sivir: {},
      // 진 패시브: 4번째 발은 치명타 + 잃은 체력 15~25%
      Jhin: {},
    },
    // 공격 속도를 바꾸는 챔피언 (combat3 autoHit이 부른다)
    //  진: 공격 속도가 늘지 않고(추가 공속은 공격력으로) 4발 뒤 2.5초 장전 → 실제 초당 약 0.5발
    as(a: any, A: any) { return a.c === 'Jhin' ? .5 : A.as; },
    has(c: any, k: any) { const x = this.K[c]; return !!(x && x[k]); },

    // ---------- 스킬 피해 데이터가 없거나 모자란 챔피언 (v3에서만 더한다) ----------
    //  아펠리오스: 데이터 없음 → Q는 무기 스킬 다섯의 평균, R은 월광포화 + 무기 강화 한 발
    //  흐웨이: 궁만 있음 → Q(참사)는 QQ · QW 평균, E(고통)는 EQ(공포)
    //  사일러스: 궁(강탈)이 '본인'이라 빠짐 → 빼앗은 궁 평균 피해로
    //  자헨 · 로크: 신챔이라 스킬 수치 데이터가 없다 → 비슷한 유형(다르킨 브루저 · 근접 암살자)으로 어림한 값 (추정 · 데이터가 생기면 바꿀 것)
    DM: {
      Aphelios: { Q: { t: 'p', b: [60, 80, 100, 120, 140], r: [[[60, 60, 60, 60, 60], 'bad'], [[100, 100, 100, 100, 100], 'ap']] }, R: { t: 'p', b: [125, 175, 225], r: [[[20, 20, 20], 'bad'], [[80, 80, 80], 'ad']] } },
      Hwei: { Q: { t: 'm', b: [100, 135, 170, 205, 240], r: [[[85, 85, 85, 85, 85], 'ap']] }, E: { t: 'm', b: [60, 80, 100, 120, 140], r: [[[60, 60, 60, 60, 60], 'ap']] } },
      Sylas: { R: { t: 'm', b: [150, 250, 350], r: [[[70, 70, 70], 'ap']] } },
      Zaahen: { Q: { t: 'p', b: [60, 95, 130, 165, 200], r: [[[110, 110, 110, 110, 110], 'bad']] }, W: { t: 'p', b: [50, 85, 120, 155, 190], r: [[[70, 70, 70, 70, 70], 'bad']] }, R: { t: 'p', b: [150, 250, 350], r: [[[100, 100, 100], 'bad']] } },
      Locke: { Q: { t: 'p', b: [90, 135, 180, 225, 270], r: [[[105, 105, 105, 105, 105], 'bad']] }, W: { t: 'p', b: [40, 60, 80, 100, 120], r: [[[50, 50, 50, 50, 50], 'bad']] }, R: { t: 'p', b: [150, 225, 300], r: [[[100, 100, 100], 'bad']] } },
    },
    // 데이터가 틀린 스킬 피해 덮어쓰기 (챔피언 전체 점검 2026-12-12)
    //  세트 W: 근성(받은 피해)에 비례하는 고정 피해 — 근성이 평균 절반쯤 찼다고 보고 추가 체력 8~14%로
    //  렉사이 R: 최대 체력이 아니라 잃은 체력 비례 · 트리스타나 E: 마법이 아니라 물리, 중첩 폭발(평균 1.6배)을 넣은 값
    DMO: {
      Sett: { W: { t: 't', b: [80, 100, 120, 140, 160], r: [[[8, 9.5, 11, 12.5, 14], 'bhp']] } },
      RekSai: { R: { t: 'p', b: [150, 250, 350], r: [[[100, 100, 100], 'bad'], [[20, 25, 30], 'tmiss']] } },
      Tristana: { E: { t: 'p', b: [112, 128, 144, 160, 176], r: [[[80, 120, 160, 200, 240], 'bad'], [[80, 80, 80, 80, 80], 'ap']] } },
    },
    KIND: { Sylas: { R: { kind: 'atk', shape: 'circle' } } },   // 강탈할 궁이 없을 때 (아래 stealPick)   // 데이터가 '본인'으로 잡은 스킬을 공격기로
    patch(c: any) {
      if (this._pt && this._pt[c]) return; (this._pt ||= {})[c] = 1;
      if (typeof CStats !== 'undefined' && this.DMO[c]) Object.assign((CStats.dmg[c] ||= {}), this.DMO[c]);
      const D = this.DM[c]; if (!D || typeof CStats === 'undefined') return;
      const cur = (CStats.dmg[c] ||= {}); for (const [k, d] of Object.entries(D)) if (!cur[k]) cur[k] = d;
    },

    // ---------- 사일러스 R (강탈) ----------
    //  경기 시작 때 상대 궁극기 중 한타에서 가장 쓸 만한 것(묶기 · 범위 · 피해)을 골라 그 모양 · 효과로 쓴다.
    //  피해는 상대 궁 데이터를 쓰되 공격력 계수는 주문력 60%로 바꾸고 마법 피해로 (실제: 계수 변환). 예전엔 데이터상 '본인' 스킬이라 거의 안 썼다
    stealPick(g: Game, p: any) {
      const sc = (q: any) => { const r = Skills.of(q.c).find((x: any) => x.key === 'R'); if (!r) return -1; const d = (CStats.dmg[q.c] || {}).R;
        return (r.cc ? 2 : 0) + (['circle', 'cone'].includes(r.shape) || (r.fx || {}).z ? 1.5 : 0) + (d ? 1 : 0) + (['atk', 'init'].includes(r.kind) ? 1 : 0) - (['self', 'ally', 'esc'].includes(r.kind) ? 3 : 0); };
      const best = g.pl.filter((q: any) => q.side !== p.side && q.c !== 'Sylas').map((q: any) => ({ q, v: sc(q) })).sort((x: any, y: any) => y.v - x.v)[0];
      if (!best || best.v < 1) return;
      const r = Skills.of(best.q.c).find((x: any) => x.key === 'R'), d = (CStats.dmg[best.q.c] || {}).R;
      p.stealR = { ...r, key: 'R', from: best.q.c };
      if (d) p.dmgOv = { R: { ...d, t: d.t === 't' ? 't' : 'm', r: d.r.map(([v, k, ex]: any) => ['ad', 'bad'].includes(k) ? [Array.isArray(v) ? v.map((x: any) => x * .6) : v * .6, 'ap', ex] : [v, k, ex]) } };
    },
    init(g: Game) { g.pl.forEach((p: any) => { if (p.c === 'Sylas') this.stealPick(g, p); }); },

    // ---------- 변신 챔피언 ----------
    //  스킬 데이터(skill-dmg)에는 한쪽 폼만 있다. 두 번째 폼 스킬을 Q2 · W2 · E2로 더하고(피해 · 쿨타임은 아래 표, 모양 · 사거리는 skill-fx의 두 번째 줄 fx2),
    //  매초 폼을 고른다. 지금 폼이 아닌 스킬은 못 쓴다 (Sim3.ready → formOk). 폼 전환에는 전환 대기(swap)가 있다
    //  피해 표 형식은 data/skill-dmg.json과 같다: t 피해 종류 · b 기본 피해(랭크별) · r [[계수(랭크별), 기준 스탯]]
    FORM: {
      // 제이스: 해머(H, 데이터 기본) ↔ 캐논(C). 가까우면 해머로 때리고, 멀면 캐논으로 포킹 (전환 R 6초)
      //  캐논 Q 전격 폭발: 55~330 + 추가 공격력 120% (가속 관문을 통과하면 1.4배 → 평균 1.25배로) · W 초전하: 평타 3번 75~125% · E 가속 관문: 이동 (피해 없음)
      Jayce: { base: 'H', alt: 'C', swap: 6, kind: { Q: 'atk', W: 'atk', E: 'esc' },
        dm: { Q: { t: 'p', b: [69, 138, 206, 275, 344, 413], r: [[[150, 150, 150, 150, 150, 150], 'bad']] }, W: { t: 'p', b: [0], r: [[[225, 240, 255, 270, 285, 300], 'ad']] } },
        cd: { Q: [8], W: [13, 11.4, 9.8, 8.2, 6.6, 5], E: [16] },
        pick(g: Game, p: any, d: any) { return d > 3.4 ? 'C' : 'H'; } },
      // 나르: 미니(데이터 기본) ↔ 메가(M). 싸우는 동안 분노가 차고(초당 7 · 스킬 맞히면 +8), 100이면 15초 메가 → 끝나면 분노 0. 궁(나르!)은 메가일 때만
      //  메가 Q 돌덩이: 25~205 + 공격력 140% · W 쿵쾅: 25~145 + 공격력 100% (기절) · E 우지끈: 80~220 + 최대 체력 6%
      Gnar: { base: '', alt: 'M', swap: 0, kind: { Q: 'atk', W: 'atk', E: 'dash' }, rOnly: 'M',
        dm: { Q: { t: 'p', b: [25, 70, 115, 160, 205], r: [[[140, 140, 140, 140, 140], 'ad']] }, W: { t: 'p', b: [25, 55, 85, 115, 145], r: [[[100, 100, 100, 100, 100], 'ad']] }, E: { t: 'p', b: [80, 115, 150, 185, 220], r: [[[6, 6, 6, 6, 6], 'hp']] } },
        cd: { Q: [20, 17.5, 15, 12.5, 10], W: [7], E: [22, 19.5, 17, 14.5, 12] } },
      // 니달리: 사람(데이터 기본) ↔ 퓨마(K). 붙으면 퓨마로 할퀴고, 떨어지면 사람으로 창 (전환 R 3초)
      //  퓨마 Q 숨통 끊기: 대상 잃은 체력에 비례해 커짐 (평균 1.6배로) · W 급습: 돌진 + 범위 피해 · E 할퀴기: 부채꼴 피해
      Nidalee: { base: '', alt: 'K', swap: 3, kind: { Q: 'atk', W: 'dash', E: 'atk' },
        dm: { Q: { t: 'm', b: [8, 48, 88, 128, 168], r: [[[64, 64, 64, 64, 64], 'ad'], [[120, 120, 120, 120, 120], 'ap']] }, W: { t: 'm', b: [55, 80, 110, 140, 170], r: [[[30, 30, 30, 30, 30], 'ap']] }, E: { t: 'm', b: [80, 125, 170, 215, 260], r: [[[45, 45, 45, 45, 45], 'ap']] } },
        cd: { Q: [6], W: [6], E: [6] },
        pick(g: Game, p: any, d: any) { return d < 3 ? 'K' : ''; } },
      // 엘리스: 사람(데이터 기본) ↔ 거미(S). 사람 Q · W를 쓴 뒤 붙으면 거미로 물고, 사람 스킬이 돌아오면 다시 사람 (전환 R 3초)
      //  거미 Q 독이빨: 70~210 + 잃은 체력 8% · W 광란의 질주: 공격 속도 (피해 없음 → 빠짐) · E 줄타기: 이동
      Elise: { base: '', alt: 'S', swap: 3, kind: { Q: 'atk', E: 'dash' },
        dm: { Q: { t: 'm', b: [70, 105, 140, 175, 210], r: [[[8, 8, 8, 8, 8], 'tmiss']] } },
        cd: { Q: [6], E: [22, 21, 20, 19, 18] },
        pick(g: Game, p: any, d: any) { const t = g.tt ?? g.t, hq = (p.cd2 || {}).Q || 0; return d < 3.2 && hq > t + 1.5 ? 'S' : ''; } },
    },
    // 두 번째 폼 스킬의 피해 · 쿨타임을 CStats에 넣는다 (Q2 · W2 · E2). 명세 없는 챔피언의 예비 경로
    formData(c: any) {
      const F = this.FORM[c], b = CStats.of(c); if (!F || !b || F._in) return;
      const D = (CStats.dmg[c] ||= {});
      for (const [k, d] of Object.entries(F.dm)) D[k + '2'] = d;
      const sk = (b.sk ||= {}); for (const [k, cd] of Object.entries(F.cd)) sk[k + '2'] = { cd, cost: null, resource: null };
      F._in = 1;
    },
    formKit(p: any, base: any) {
      const F = this.FORM[p.c]; this.formData(p.c);
      const out = base.map((s: any) => (['Q', 'W', 'E'].includes(s.key) ? { ...s, form: F.base } : s.key === 'R' && F.rOnly ? { ...s, form: F.rOnly } : s));
      for (const s of Skills.of(p.c)) {
        if (!['Q', 'W', 'E'].includes(s.key) || !s.fx2 || !F.kind[s.key]) continue;
        const k = s.key + '2', dm = !!(CStats.dmg[p.c] || {})[k], kind = F.kind[s.key];
        if (!dm && !['dash', 'init', 'esc'].includes(kind) && !Sim3.CC[s.fx2.cc]) continue;
        out.push({ ...s, key: k, name: s.mega || s.name, icon: `assets/champions/spell/${p.c}_${k}.webp`, fx: s.fx2, kind, shape: s.fx2.s, cc: s.fx2.cc || '', dmg: dm, sh: false, oh: null, form: F.alt });   // 그 폼 스킬 그림 (제이스 캐논 · 메가 나르 · 퓨마 · 거미)
      }
      return out;
    },
    formOk(g: Game, a: any, s: any) { const F = this.FORM[a.c]; return !F || s.form == null || (a.form || F.base) === s.form; },
    // 매초 폼 고르기 (Sim3 tick 훅)
    formTick(g: Game, p: any) {
      const F = this.FORM[p.c]; if (!F || p.dead) return;
      const t = g.t, f = g.fights.find((x: any) => x.mem.has(p));
      if (p.c === 'Gnar') {
        if ((p.mega || 0) > t) return;
        if (p.form === 'M') { p.form = ''; p.rage = 0; return; }
        p.rage = Math.max(0, Math.min(100, (p.rage || 0) + (f ? 7 : -2)));
        if (p.rage >= 100 && f) { p.form = 'M'; p.mega = t + 15; }
        return;
      }
      if ((p.swapT || 0) > t || p.lvl < 1) return;
      const foes = g.pl.filter((q: any) => q.side !== p.side && !q.dead);
      const d = foes.reduce((m: any, q: any) => Math.min(m, Sim.dist(q.pos, p.pos)), 99);
      const want = d > 12 ? F.base : F.pick(g, p, d);
      if (want !== (p.form ?? F.base)) { p.form = want; p.swapT = t + F.swap; }
    },
  }));

  (() => {
    if (typeof Sim3 === 'undefined') return;
    const T = (g: Game) => g.tt ?? g.t;
    // Kit3 명세가 있는 챔피언은 여기 옛 훅을 타지 않는다 (js/kit3.js)
    const H = (kind: any, fn: any) => Sim3.hook(kind, (g: Game, p: any, ...r: any[]) => (typeof Kit3 !== 'undefined' && p && Kit3.S[p.c]) ? (kind === 'amp' ? 1 : undefined) : fn(g, p, ...r));
    H('tick', (g: Game, p: any) => Champs3.formTick(g, p));
    // 케인: 10분쯤 변신을 고른다 — 상대 근접이 셋 이상이면 라아스트(붉은 케인: 스킬 피해 1.15배 + 챔피언에게 준 피해의 25% 회복), 아니면 그림자 암살자(스킬 피해 1.3배)
    //   변신 전에는 데이터 그대로 (초반 케인은 약하다)
    H('tick', (g: Game, p: any) => {
      if (p.c !== 'Kayn' || p.kForm || g.t < 600) return;
      const melee = g.pl.filter((q: any) => q.side !== p.side && ((CStats.of(q.c) || {}).range || 500) < 300).length;
      p.kForm = melee >= 3 ? 'R' : 'S';
    });
    // 케인 R · 우디르 R: 교전 스킬 고르기에서 거의 뽑히지 않아 직접 쓴다
    //   케인: 싸움 중 5칸 안 체력 50% 아래 적에게 (마무리 · 몸 숨기기). 우디르: 폭풍 오라 — 싸움 중 R이 준비되면 켜고 4초 동안 2.5칸 안 적에게 매초 1/4씩
    H('tick', (g: Game, p: any) => {
      if ((p.c !== 'Kayn' && p.c !== 'Udyr') || p.dead || p.lvl < 6 || (p.cc || 0) > g.t) return;
      const f = g.fights.find((x: any) => x.mem.has(p)), t = g.tt ?? g.t;
      if (p.c === 'Udyr' && p.storm > t) {
        g.pl.filter((q: any) => q.side !== p.side && !q.dead && Sim.dist(q.pos, p.pos) <= 2.5).forEach((q: any) => { const d = CStats.skillDmg(p, 'R', q); if (d) Sim3.deal(g, p, q, Sim3.frac(p, q, { m: (d.m || 0) / 2 }) * Sim3.mul(g, p, q, true), f, { tag: 'skill:R' }); });
        return;
      }
      if (!f || (p.cd2 && p.cd2.R || 0) > t) return;
      const foes = [...f.mem].filter((q: any) => q.side !== p.side && !q.dead && Sim.dist(q.pos, p.pos) <= (p.c === 'Kayn' ? 5 : 2.5));
      if (!foes.length) return;
      if (p.c === 'Udyr') { p.storm = t + 4; (p.cd2 ||= {}).R = t + Sim3.cdReal(p, 'R'); return; }
      const v = foes.filter((q: any) => q.hp < .5).sort((x: any, y: any) => x.hp - y.hp)[0]; if (!v) return;
      const d = CStats.skillDmg(p, 'R', v); if (!d) return;
      (p.cd2 ||= {}).R = t + Sim3.cdReal(p, 'R'); p.pos = [...v.pos];
      Sim3.deal(g, p, v, Sim3.frac(p, v, d) * Sim3.mul(g, p, v, true), f, { tag: 'skill:R' });
      if (p.kForm === 'R') Sim3.heal(g, p, (d.p || 0) * .3);
    });
    H('take', (g: Game, a: any, v: any, ctx: any) => { if (a && a.c === 'Kayn' && a.kForm === 'R' && !a.dead) Sim3.heal(g, a, ctx.fr * Sim.hpOf(v) * .25); });
    // 카르마 R(만트라): 강화 Q가 3번에 1번꼴 (추가 피해 + 폭발) → 스킬 피해 평균 1.25배
    H('amp', (g: Game, a: any, v: any, skill: any) => (skill && a.c === 'Karma' ? 1.25 : 1));
    // 직접 설계 키트 3종 (v1 Kits → v3 훅)
    //  럼블: 스킬마다 열기 +20, 50 이상(위험 지대)이면 스킬 피해 1.5배, 100이면 3초 과열(스킬 봉인 대신 피해 0.6배로 단순화), 싸움 밖에서는 식는다
    //  암베사: Q · E 재사용(두 번째 타격) + 패시브 돌진 평타 → 스킬 피해 1.55배
    //  크산테: R 뒤 8초 총공세 — 스킬 · 평타 피해 1.3배, 체력 상한 65% · 흡혈 20%는 Kits.allout/hpCap/vamp가 처리
    H('amp', (g: Game, a: any, v: any, skill: any) => {
      switch (a.c) {
        case 'Rumble': return skill ? ((a.over || 0) > g.t ? .6 : (a.heat || 0) >= 50 ? 1.5 : 1) : 1;
        case 'Ambessa': return skill ? 1.55 : 1;
        case 'Kayn': return skill ? (a.kForm === 'R' ? 1.6 : a.kForm === 'S' ? 1.8 : 1.3) : (a.kForm ? 1.2 : 1);   // 강제 픽 30판: 변신 전 · 후 모두 정글 평균의 절반 (솔랭은 평균보다 12% 높음)
        case 'KSante': return a.kit && a.kit.allout > g.t ? 1.3 : 1;
      }
      return 1;
    });
    H('tick', (g: Game, p: any) => {
      if (p.c !== 'Rumble' || !p.heat) return;
      const inF = g.fights.some((f: any) => f.mem.has(p));
      p.heat = Math.max(0, p.heat - (inF ? 4 : 8));
    });
    H('skill', (g: Game, a: any, _: any, ctx: any) => {
      const t = T(g);
      if (a.c === 'Gnar' && a.form !== 'M' && ctx.hits && ctx.hits.length) a.rage = Math.min(100, (a.rage || 0) + 8);
      if (a.c === 'Lucian') a.lucP = t;
      if (a.c === 'Rumble' && ctx.s.key !== 'R') { a.heat = Math.min(100, (a.heat || 0) + 20); if (a.heat >= 100) { a.over = g.t + 3; a.heat = 40; } }
      if (a.c === 'KSante' && ctx.s.key === 'R') (a.kit ||= {}).allout = g.t + 8;
      if (a.c === 'Sivir' && ctx.s.key === 'W') a.sivW = t + 4;
    });
    H('hit', (g: Game, a: any, v: any, ctx: any) => {
      const A = CStats.now(a), V = CStats.now(v), r = ctx.r, t = T(g); if (!A || !V) return;
      switch (a.c) {
        case 'Lucian':
          if (a.lucP && t - a.lucP < 3) { a.lucP = 0; r.p += A.ad * (a.lvl >= 13 ? .6 : a.lvl >= 7 ? .55 : .5) * (ctx.crit ? 1 + A.critX : 1); }
          break;
        case 'Kaisa': {
          r.m += 4 + a.lvl * 1.1 + A.ap * .12;
          const st = (v._kai ||= {}), n = st.t > t - 4 ? st.n + 1 : 1; st.t = t; st.n = n;
          if (n >= 4) { st.n = 0; r.m += (1 - v.hp) * V.maxHP * (.15 + A.ap / 100 * .06); }
          break;
        }
        case 'Kalista':
          r.p += (10 + a.lvl * 1.6 + A.ad * .25) * .5;   // 창 하나 (E로 다 터뜨리지 못하는 몫을 빼고 절반)
          break;
        case 'Jhin':
          if ((a._jh = (a._jh || 0) + 1) % 4 === 0) r.p += (ctx.crit ? 0 : A.ad * A.critX * .86) + (1 - v.hp) * V.maxHP * (a.lvl >= 11 ? .25 : a.lvl >= 6 ? .2 : .15);
          break;
        case 'Udyr':   // 야생의 발톱(Q) 강화 평타 · 자세 전환 패시브: 최대 체력 비례 추가 피해 (데이터는 2초짜리 적중 효과만)
          r.p += 6 + a.lvl * 1.5 + V.maxHP * .025;
          break;
        case 'Naafiri':
          r.p += 3 * (12 + a.lvl * 2.4 + A.bonusAD * .12);
          break;
        case 'Sivir':
          if (a.sivW > t && ctx.f) {
            [...ctx.f.mem].filter((q: any) => q.side !== a.side && q !== v && !q.dead && Sim.dist(q.pos, v.pos) < 3.5).slice(0, 2)
              .forEach((q: any) => Sim3.deal(g, a, q, Sim3.frac(a, q, { p: A.ad * .45 }) * Sim3.mul(g, a, q), ctx.f, { tag: 'skill:W' }));
          }
          break;
      }
    });
  })();
};
