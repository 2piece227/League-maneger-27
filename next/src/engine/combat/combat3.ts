// 타입 검사 켬 (5단계 정리: 경기 상태 Game · 선수 MatchPlayer는 engine/types.ts, 나머지 인자는 아직 any) — 5단계 1차 옮김: 옛 js/combat3.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Sim3 · Kit3 · Items3 · Champs3)를 채운다
//   훅 · Kit3.add 등록 순서가 결과를 정하므로, 설치 순서는 옛 index.html 순서 그대로 (engine/combat/index.ts)
// 경기 엔진 v3: 전투 계층 (설계 · 진행 기록: docs/engine-v3-plan.md)
//  Sim2를 물려받는다 (Object.create). 판단(누구를 치나 · 언제 빠지나 · 승률 예측)은 v2 그대로 쓰고, 바뀌는 것만 여기서 다시 정의한다
//  모든 경기가 v3다 (예전 v2 선택은 3.0.0 새 구조에서 없앴다)
//  여기서 바뀌는 것
//   평타    한 대씩: 실제 공격 속도로 쌓아서 1타씩 · 치명타는 확률로 · 쉬다가 붙으면 바로 한 대. 1타마다 적중 효과(아이템 · 챔피언 훅)
//   소환사  점화는 지속 피해 + 치유 감소, 탈진은 3초 · 35% · 둔화
//   피해    출처 기록(p.src: auto · skill · dot · item · summoner) · 흡혈(평타) · 모든 피해 흡혈 · 치유 감소 · 죽으면 보호막 · 지속 피해 지움
//   자원    마나 + 기력(200, 초당 10) · 체력 소모(문도 · 자크 · 블라디미르). 분노류는 챔피언 훅(js/champs3.js)에서
//   쿨타임  실제 스킬 가속 (아이템 ah + 집중력 능력치). 예전: 2500골드 이상 아이템 하나당 12로 어림
//   보호막  여러 개가 더해진다 (예전: 큰 것 하나만)
//   상태    둔화 · 묶기가 이동에도 걸린다 (예전: 명중률에만)
//   날리기  밀어내기 스킬마다 방향 · 거리 (아지르 R은 아군 쪽으로, 뽀삐 R은 적 본진 쪽으로 멀리, 리 신 R은 날아가며 부딪힌 적도 띄움 …)
//   회복    챔피언 · 아이템 체력 재생 (5초당) + REGEN_X
// (Sim3 = Object.create(Sim2)는 엔진 조립에서 미리 만든다)
import { DMath } from '../../core/dmath';
import { def } from './def';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const ENV = ["Sim", "Sim2", "Sim3", "Rift", "Kits", "Skills", "CStats", "Champs3", "Kit3"] as const;

export const install = (env: Dict) => {
  const { Sim, Sim2, Sim3, Rift, Kits, Skills, CStats, Champs3, Kit3 } = env;
  // Kit3 명세 (옛 kit3.js가 Sim3 메서드를 감싸며 쓰던 도우미 — 감싸기를 이 파일 메서드에 합치면서 옮김)
  const K = Kit3, on = (p: MatchPlayer) => !!(p && K.S[p.c]);
  const T = (g: Game) => g.tt ?? g.t;
  const rEdge = (g: Game, L: MatchPlayer[]) => { let e = 0; for (const p of L) { if (p.dead || p.lvl < 6 || !on(p)) continue; const R = K.kit(p).find((s: any) => s.key === 'R'); if (!R || (p.cd2.R || 0) > g.t || (p.ultAt || 0) > g.t) continue; e += R.kind === 'init' || ['up', 'stun', 'pull', 'back'].includes(R.cc) ? K.R_EDGE.init : K.R_EDGE.v; } return e; };
  Object.assign(Sim3, part({
    REGEN_X: .03,       // 실제 체력 재생 외에 10초마다 더하는 회복 (최대 체력 대비). v2의 REGEN .04를 실제 재생 + 이 값으로 나눔
    ENERGY: { max: 200, regen: 10 },
    SLOW: .3,           // 둔화 세기 (스킬 데이터에 세기가 없어 기본값)
    // 효과 훅: js/items3.js · js/champs3.js가 등록한다. 각 함수는 (g, a, v, ctx)
    //  amp: 피해 배율 (g, a, v, skill) → 곱할 값 · hit: 평타 1타 (ctx.r = {p, m, t} 실제 피해를 더하거나 고친다) · skill: 스킬 적중 (ctx.s, ctx.hits) · take: 받는 피해 (ctx.fr 비율을 고친다) · tick: 1초마다 (g, p)
    H: { hit: [], skill: [], take: [], tick: [], amp: [], heal: [], shield: [] },
    hook(kind: string, fn: any) { this.H[kind].push(fn); },
    // init: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    init(g: Game) { K.g = g; ((g: Game) => {
      g.v3 = true;
      g.pl.forEach((p) => {
        p.atkT = 1; p.atkLast = -99; p.src = {}; p.dots = [];
        const b = CStats.of(p.c); p.res = b ? b.res : 'NONE';
        if (p.res === 'ENERGY') { p.enMax = this.ENERGY.max; p.en = p.enMax; }
      });
      if (typeof Champs3 !== 'undefined' && Champs3.init) Champs3.init(g);
      this.campInit(g);
    })(g); g.pl.forEach((p) => { p.k3 = null; p.k2 = null; if (on(p)) { K.st(p); const P = K.P(p); if (P && P.init) P.init(g, p); } }); },
    maxHP(p: MatchPlayer) { const s = CStats.now(p); return s ? s.maxHP : 1000; },

    // ---------- 자원 ----------
    // 스킬 랭크: 선마 순서대로 (1~3레벨은 셋 다 하나씩, 그다음은 먼저 올리는 스킬부터 — 랭크는 (레벨+1)/2를 넘지 못한다 · R은 6 · 11 · 16)
    //  순서: 솔랭 타임라인 데이터(SO, tools/scrape/soloq-skillorder.mjs)가 있으면 그것, 없으면 5랭크 기본 피해가 큰 스킬부터 (같으면 Q · E · W)
    //  예전: Q · W · E가 레벨에 따라 똑같이 올라, 주력 스킬이 초반에 실제보다 약하고 보조 스킬은 셌다
    SO: null,
    // 프로 경기에 자주 나오는 챔피언의 일반적인 선마 순서 (데이터를 받기 전 임시 표 · 직접 작성)
    SO0: { Rumble: 'QEW', Ezreal: 'QEW', Ryze: 'QEW', Ambessa: 'QEW', Vi: 'QEW', Pantheon: 'QEW', Alistar: 'QWE', Corki: 'QEW', JarvanIV: 'QEW', Nautilus: 'QEW', Varus: 'QEW',
      KSante: 'QWE', Jhin: 'QWE', Taliyah: 'QEW', MonkeyKing: 'QEW', Rell: 'QWE', Sion: 'QEW', Rakan: 'QWE', Aurora: 'QEW', Azir: 'QWE', Jayce: 'QWE', Orianna: 'QWE', Gnar: 'QWE',
      Lucian: 'QEW', Renekton: 'QEW', Ahri: 'QEW', Viktor: 'QEW', Neeko: 'QEW', Bard: 'QWE', Kaisa: 'QEW', Ashe: 'WQE', Naafiri: 'QEW', Galio: 'QEW', Leona: 'WEQ', Lulu: 'EWQ',
      Annie: 'QWE', Karma: 'QEW', Nocturne: 'QEW', Skarner: 'QEW', MissFortune: 'QEW', Seraphine: 'QEW', Sivir: 'QWE', Poppy: 'QEW', LeeSin: 'QEW', Trundle: 'QWE', Xayah: 'QWE',
      Braum: 'QEW', Caitlyn: 'QWE', Gwen: 'QEW', Yone: 'QWE', Akali: 'QEW', Sejuani: 'WEQ', Yorick: 'QEW', Sylas: 'QWE', Cassiopeia: 'EQW', Renata: 'QEW', Milio: 'QEW', Jax: 'EQW',
      Nami: 'WEQ', Kalista: 'EQW', Ornn: 'QWE', Syndra: 'QWE', Aatrox: 'QEW', Anivia: 'EQW', Ziggs: 'QEW', Maokai: 'QWE', Camille: 'QEW', Shen: 'QEW', Olaf: 'QEW', TwistedFate: 'QWE',
      Qiyana: 'QEW', Zeri: 'QEW', Senna: 'QEW', Tristana: 'EQW', Nidalee: 'QEW', Jinx: 'QWE', Viego: 'QEW', DrMundo: 'QEW', Lillia: 'QWE', Gragas: 'QEW', Leblanc: 'QWE', Elise: 'QWE',
      Vayne: 'QWE', Thresh: 'QEW', Kennen: 'QWE', Zyra: 'QEW', Smolder: 'QEW', Chogath: 'QEW', Pyke: 'EQW', Blitzcrank: 'QEW', Malphite: 'QEW', Draven: 'QWE', Lux: 'EQW', Zed: 'QEW',
      Yasuo: 'QEW', Lissandra: 'QWE', XinZhao: 'QEW', Wukong: 'QEW' },
    order(c: string) {
      const C = (this._ord ||= {}); if (C[c]) return C[c];
      const so = this.SO && this.SO[c];
      if (so && so.g >= 8 && /^[QWE]{3}$/.test(so.max)) return (C[c] = { max: so.max.split(''), first: /^[QWE]{3}$/.test(so.first) ? so.first.split('') : so.max.split('') });
      const t = this.SO0[c]; if (t) return (C[c] = { max: t.split(''), first: t.split('') });
      const D = (typeof CStats !== 'undefined' && CStats.dmg[c]) || {}, v = (k: string) => { const b = D[k] && D[k].b; return Array.isArray(b) ? b[b.length - 1] || 0 : +b || 0; };
      const max = ['Q', ...['E', 'W'].sort((a, b) => v(b) - v(a))];   // 표에 없으면 Q 먼저 (대부분의 챔피언), 나머지는 기본 피해 순
      return (C[c] = { max, first: max });
    },
    rank(p: MatchPlayer, key: any) {
      key = key[0];   // 변신 챔피언의 두 번째 폼 스킬(Q2 · W2 · E2)은 같은 칸의 랭크를 따른다
      const lvl = Math.max(1, Math.min(18, p.lvl || 1)), rR = Math.min(3, Math.max(1, Math.floor((lvl - 1) / 5)));
      if (key === 'R') return rR;
      const O = this.order(p.c), memo = (O.r ||= []);
      if (!memo[lvl]) {
        const r = { Q: 0, W: 0, E: 0 };
        for (let L = 1; L <= lvl; L++) {
          if (L === 6 || L === 11 || L === 16) continue;
          if (L <= 3) { (r as Dict)[O.first[L - 1]]++; continue; }
          const cap = Math.min(5, Math.floor((L + 1) / 2)), k = O.max.find((x: string) => (r as Dict)[x] < cap); if (k) (r as Dict)[k]++;
        }
        memo[lvl] = r;
      }
      return Math.max(1, memo[lvl][key] || 0);
    },
    costOf(a: MatchPlayer, key: string) {
      if (a.vgC) return null;   // 빙의 중(비에고): 빌린 스킬은 비용 없음
      const b = CStats.of(a.c), s = b && b.sk && b.sk[key]; if (!s || !s.cost || !s.resource || /MANA/.test(s.resource)) return null;
      return { r: s.resource, v: s.cost[this.rank(a, key) - 1] ?? s.cost[0] ?? 0 };
    },
    // ready: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    ready(g: Game, a: MatchPlayer, s: any) { if (s && s.k3) return K.ready(g, a, s); if (!K.canAct(a, T(g), 'sk')) return false; return ((g: Game, a: any, s: any) => {
      if (typeof Champs3 !== 'undefined' && !Champs3.formOk(g, a, s)) return false;   // 변신 챔피언: 지금 폼의 스킬만
      if (!Sim2.ready.call(this, g, a, s)) return false;
      const c = this.costOf(a, s.key); if (!c) return true;
      if (c.r === 'ENERGY') return (a.en || 0) >= c.v;
      if (c.r === 'HEALTH') return a.hp * this.maxHP(a) > c.v * 1.5;
      if (c.r === 'CURRENT_HEALTH' || c.r === 'MAXIMUM_HEALTH') return a.hp > .08;
      return true;
    })(g, a, s); },
    pay(a: MatchPlayer, key: string) {
      Sim2.pay.call(this, a, key);
      const c = this.costOf(a, key); if (!c) return;
      if (c.r === 'ENERGY') a.en = Math.max(0, (a.en || 0) - c.v);
      else if (c.r === 'HEALTH') a.hp = Math.max(.02, a.hp - c.v / this.maxHP(a));
      else if (c.r === 'CURRENT_HEALTH') a.hp = Math.max(.02, a.hp * (1 - c.v / 100));
      else if (c.r === 'MAXIMUM_HEALTH') a.hp = Math.max(.02, a.hp - c.v / 100);
    },
    // 충전형 스킬: 데이터의 쿨타임은 충전 사이 간격(0.5~1.5초)이라, 실제 충전 회복 시간(스킬 레벨별)으로 바꾼다
    //  토글 · 무기 교체처럼 따로 피해를 세지 않는 것도 여기서 막는다
    AMMO: {
      'Rumble.E': [6], 'Vi.E': [12, 10.5, 9, 7.5, 6], 'Caitlyn.W': [30, 25.5, 21, 16.5, 12], 'Gangplank.E': [18, 16, 14, 12, 10],
      'Azir.W': [10, 9, 8, 7, 6], 'Velkoz.W': [19, 17, 15, 13, 11], 'Milio.E': [15, 14, 13, 12, 11], 'Nilah.E': [26, 22.5, 19, 15.5, 12],
      'Belveth.Q': [4, 3.6, 3.2, 2.8, 2.4], 'Sejuani.E': [10], 'Heimerdinger.Q': [20], 'Jinx.Q': [999], 'Aphelios.W': [999], 'Karthus.E': [1],
      'Akshan.W': [999], 'Corki.W': [20], 'Kindred.Q': [9], 'Jhin.E': [28, 25, 22, 19, 16], 'Teemo.R': [30, 25, 20],
    },
    // 실제 스킬 가속: 아이템 + 집중력 능력치
    cdReal(p: MatchPlayer, key: string) {
      const am = this.AMMO[p.c + '.' + key];
      const base = Sim.V35 ? key[0]! : key;   // v3.5: 변신 스킬(Q2 · W2 · E2)은 표에 없어 NaN이 됐다 → 원래 칸의 재사용 대기로. 제이스 · 나르 · 유나라가 낀 싸움은 승산 예측이 전부 NaN이라 붙지도 빠지지도 막지도 못했다 (경기의 2/3)
      const rc = am ? am[Math.min(am.length, this.rank(p, key)) - 1] : CStats.cd(p, key) || CStats.cd(p, base) || (({ Q: 8, W: 12, E: 12, R: 100 }) as Dict)[base], A = CStats.now(p);
      const ah = (A ? A.ah : 0) + this.A(p, 'focus') * 3 + (this.buffOn(p, 'blue') ? this.BLUE_AH : 0);   // 블루 버프: 스킬 가속
      return rc * 100 / (100 + Math.max(0, ah));
    },

    // ---------- 평타 ----------
    // 평타 가동률 (유형별): 메이지 · 서폿은 스킬을 쓰고 자리를 잡느라 평타를 덜 친다. v2의 CStats.AUTO 몫을 실제 타수로 옮긴 것
    UP: { tank: .7, bruiser: .8, dive: .75, adc: 1, mage: .15, arti: .15, ench: .2 },
    // 라인 견제: v2 값 + 스킬은 한 발 걸어 나가서 쓴다 (reach: 사거리 + 3 = 약 450 유닛, see: 상대를 보는 거리 10.5). 엔진의 라이너 간격이 실제보다 넓어(대부분 1200~1800 유닛) 사거리 안에 드는 때가 3%뿐이었다
    UP_C: { Azir: .3, Senna: .4, Zed: 1.35 },   // 챔피언별 평타 가동률 (유형값 대신). 아지르: 유형이 원딜이라 1이었는데, 실제로는 병사를 세우고 Q·E로 자리 잡느라 쉬는 시간이 많다 (DPM +54%였음) · 세나: 유형이 유틸이라 .2 (원딜로 서면 -32%였음) · 제드: 정글 돌진형 보정(×.55)을 상쇄 (-30%였음)
    // 유형 × 포지션별 평타 가동률 보정 (v3 173명 300판: 원딜 바텀 +25% · 탱커 정글 +34% · 돌진형 정글 +25% · 탱커 탑 +19% · 돌진형 미드 +37%, 평타 몫 37~67%)
    UP_R: { 'adc.BOT': .65, 'tank.JGL': .45, 'dive.JGL': .55, 'tank.TOP': .55, 'dive.MID': .5 },   // 1차(.75 · .6 · .65 · .75 · .7)로는 +16~36%가 남음
    // v3.5: 바텀에만 있던 원딜 보정을 다른 라인에도 (탑 베인 82% 승 · DPM 944, 실제 652) · 탑 브루저/돌진형 (탑 DPM +18%)
    UP_R35: { 'adc.TOP': .6, 'adc.MID': .65, 'bruiser.TOP': .68, 'dive.TOP': .62, 'adc.BOT': .6 },
    UP_C35: { Sion: .55, Caitlyn: .7, Ashe: .85, Yunara: .9 },
    // v3.5 챔피언별 피해 배율: 자동 밴픽 경기의 DPM ÷ 프로 실제 DPM(data/champ-dpm.json)과 승률로 맞췄다 (tools/dpm-compare.md)
    DMG35: { 'Ahri.MID': 1.2, 'Akali.MID': 0.79, 'Alistar.SUP': 0.85, 'Ambessa.TOP': 1.5, 'Anivia.MID': 0.81, 'Annie.MID': 1.13, 'Ashe.BOT': 0.87, 'Aurora.MID': 1.49, 'Azir.MID': 1.43, 'Bard.SUP': 1.24, 'Caitlyn.BOT': 0.89, 'Camille.TOP': 1.13, 'Cassiopeia.MID': 0.78, 'Galio.MID': 0.8, 'Gnar.TOP': 1.15, 'Gwen.TOP': 1.24, 'Jax.TOP': 1.06, 'Jayce.TOP': 1.11, 'Jhin.BOT': 0.89, 'KSante.TOP': 0.75, 'Kaisa.BOT': 1.17, 'Karma.SUP': 1.14, 'LeeSin.JGL': 0.78, 'Leona.SUP': 0.9, 'Locke.MID': 1.15, 'Lucian.BOT': 1.37, 'Lulu.SUP': 1.16, 'Milio.SUP': 0.83, 'MissFortune.BOT': 0.8, 'Naafiri.JGL': 1.3, 'Nautilus.SUP': 0.84, 'Neeko.SUP': 1.11, 'Nocturne.JGL': 1.5, 'Olaf.TOP': 0.78, 'Orianna.MID': 0.88, 'Pantheon.JGL': 0.91, 'Qiyana.JGL': 1.46, 'Renata.SUP': 1.22, 'Renekton.TOP': 1.08, 'Rumble.TOP': 0.77, 'Seraphine.SUP': 0.89, 'Shen.SUP': 1.4, 'Sivir.BOT': 1.39, 'Skarner.JGL': 1.5, 'Sylas.MID': 0.91, 'Syndra.MID': 1.1, 'Taliyah.MID': 0.75, 'Trundle.JGL': 0.86, 'Vayne.TOP': 0.93, 'Vi.JGL': 0.79, 'Xayah.BOT': 1.1, 'Yone.MID': 0.83, 'Yorick.TOP': 1.24, 'Ziggs.BOT': 1.06 } as Record<string, number>,
    UP_SUP_T: .2,   // 탱커 · 돌진형 서폿 (라칸 · 알리스타 · 노틸러스 +46~61%였음)
    UP_SUP: .7,   // 유틸 서폿 평타 가동률 (.5에서 룰루 -54% · 바드 -48%)
    ENG_SUP: { Rakan: 1, Thresh: 1 },   // 쓰레쉬: 유틸로 묶여 평타 · 스킬 보정을 받아 +142%였음   // 유형이 탱커 · 돌진형이 아니어도 이니시 서폿으로 묶는 챔피언 (라칸 +75%였음)
    supT(a: MatchPlayer) { return a.role === 'SUP' && (a.kind === 'tank' || a.kind === 'dive' || !!this.ENG_SUP[a.c]); },
    SK_SUP_U: 1.25,   // 유틸 서폿(룰루 · 바드 · 나미 · 카르마) 스킬 피해: v3 300판 -28~-54%
    SK_SUP_T: .8,   // 탱커 · 돌진형 서폿 스킬 피해 (임시 보정: 평타를 줄여도 노틸러스 +41% · 알리스타 +32%. 시전 수는 실제 수준이라 원인은 더 찾아야 함 — 스킬 선마 순서가 없는 것도 후보)   // 서폿은 평타를 더 적게 (솔랭 탱커 서폿 물리 피해 17~32%, 엔진 42~55%였음)
    LT: { ...Sim2.LT, reach: 3, see: 10.5, reserve: .15, w0: .8, maxR: 7.5, supTank: .35 },   // maxR: 견제에 쓰는 스킬 사거리 상한 (약 1100 유닛). 진 W(2500) 같은 초장거리 스킬로 라인 어디서나 견제하던 것   // 마나 여유 .3 → .15, 견제 의지 .6 → .8 (200판 비교: 한쪽으로 기운 경기 40% → 30%)
    // k초어치 평타: 공격 속도만큼 쌓아 1타씩. 한동안 안 쳤으면(쉬다가 붙으면) 바로 한 대
    autoHit(g: Game, a: MatchPlayer, v: MatchPlayer, f: Fight | null, k: number, opt: any = {}) {
      const A = CStats.now(a); if (!A || v.dead) return;
      const t = g.tt ?? g.t;
      const v35 = Sim.V35, up = ((v35 ? this.UP_C35[a.c] : undefined) ?? this.UP_C[a.c] ?? this.UP[a.kind] ?? .8) * ((v35 ? this.UP_R35[a.kind + '.' + a.role] : undefined) ?? this.UP_R[a.kind + '.' + a.role] ?? 1) * (a.role === 'SUP' ? (this.supT(a) ? this.UP_SUP_T : this.UP_SUP) : 1), as = typeof Champs3 !== 'undefined' && Champs3.as ? Champs3.as(a, A) : A.as;
      if (t - a.atkLast > k + .01) a.atkT = Math.max(a.atkT, Math.min(1, a.atkT + (t - a.atkLast - k) * as * up));
      a.atkLast = t;
      a.atkT = Math.min(1.5, a.atkT + k * as * up);
      while (a.atkT >= 1 && !v.dead && !a.dead) { a.atkT -= 1; this.oneHit(g, a, v, f, opt, A); }
    },
    // oneHit: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    oneHit(g: Game, a: MatchPlayer, v: MatchPlayer, f: Fight | null, opt: any, A: any) { if (on(a)) return K.oneHit(g, a, v, f, opt, A); if (!K.canAct(a, T(g), 'atk') || K.noTarget(v, T(g))) return; return ((g: Game, a: any, v: any, f: any, opt: any, A: any) => {
      const crit = A.crit > 0 && g.r() < A.crit;
      let auto = A.ad * (crit ? 1 + A.critX : 1), p = 0, m = 0, t = 0;
      const OH = CStats.OH[a.c];
      if (OH) for (const [key, c] of Object.entries(OH) as [string, any][]) {
        if (!CStats.ohOn(a, key) && !(a.c === 'Azir' && key === 'W')) continue;   // 아지르: 싸울 때는 병사가 늘 서 있다 (충전 2개 · 지속 10초) — 평타는 모두 병사 공격(마법)
        const d = CStats.skillDmg(a, key, v); if (!d) continue;
        p += (d.p || 0) * c.e; m += (d.m || 0) * c.e; t += (d.t || 0) * c.e; if (c.rep) auto = 0;
      }
      if (!(typeof Champs3 !== 'undefined' && Champs3.has(a.c, 'passive'))) {   // 챔피언 패시브가 아직 없는 챔피언: v2의 일반 보정을 1타 몫으로
        const ps = (4 * a.lvl + .12 * A.ap + .08 * A.bonusAD) / Math.max(.3, A.as);
        p += ps * (1 - A.magic); m += ps * A.magic;
      }
      const ctx = { r: { p: p + auto, m, t }, crit, f, opt };
      for (const fn of this.H.hit) fn(g, a, v, ctx);
      this.deal(g, a, v, this.frac(a, v, ctx.r) * this.mul(g, a, v), f, { ...opt, tag: 'auto' });
    })(g, a, v, f, opt, A); },
    // deal: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    deal(g: Game, a: MatchPlayer, v: MatchPlayer, fr: number, f?: Fight | null, opt: any = {}) {
      // v3.5: 막기(시비르 E · 사미라 W · 신 짜오 R …) · 보호막까지 보고 정말 죽을 피해일 때만 부활이 쓰인다 (save를 막기 뒤에 부른다). 예전에는 막을 수 있는 피해에도 부활이 먼저 빠졌다
      const save = (sh: number) => {
        if (!(v.k3 && fr >= v.hp + sh && fr > 0)) return;
        const t = T(g);
        if (K.is(v, 'nodie', t)) fr = Math.max(0, v.hp - .01);
        else { const rv = K.live(v, t).find((x: any) => x.type === 'revive');
          // 부활은 여기서 쓰인다: 패시브의 revive 계기(재사용 대기 시작 · 깨짐 판정)를 먼저 부른다. false면 부활 없이 죽는다
          //   (예전에는 애니비아가 맞는 쪽 계기(take)에서 대기를 셌는데, 부활이 여기서 먼저 쓰여 대기가 안 걸려 매번 부활했다 — 제보)
          if (rv) { const Pv = on(v) && K.P(v), ok = !(Pv && Pv.revive) || Pv.revive(g, v, rv, a) !== false; K.clear(v, (x: any) => x === rv);
            if (ok) { fr = 0; v.hp = rv.v; K.add(g, v, 'stasis', 1, 2, v, { id: 'rev:' + (rv.id || '') }); K.add(g, v, 'untarget', 1, 2, v); } } }
      };
      if (!Sim.V35) save(0);
      return (() => {
      if (!(fr > 0) || v.dead) return 0;
      const tag = opt.tag || 'skill';
      // dt: 피해 종류 몫 { p, m, t } (합 1). 직전 frac이 같은 두 사람이면 그 몫, 처형 등 frac 없는 피해는 고정
      const L = this.LD && this.LD.a === a && this.LD.v === v ? this.LD : null, sum = L ? L.P + L.M + L.T : 0; this.LD = null;
      const dt = opt.dt || (sum > 0 ? { p: L.P / sum, m: L.M / sum, t: L.T / sum } : { p: 0, m: 0, t: 1 });
      if (this.H.take.length) { const ctx = { fr, tag, dt }; for (const fn of this.H.take) fn(g, a, v, ctx); fr = ctx.fr; if (!(fr > 0)) return 0; }
      const sh0 = v.sh && v.sh.until > g.t ? v.sh.v : 0; if (Sim.V35) { save(sh0); if (!(fr > 0)) return 0; }
      const hp0 = v.hp, mhp = Sim.hpOf(v);
      const out = Sim2.deal.call(this, g, a, v, fr, f, opt);
      const sh1 = v.sh && v.sh.until > g.t ? v.sh.v : 0, got = Math.max(0, hp0 - Math.max(0, v.hp)) + Math.max(0, sh0 - sh1);
      if (got > 0) {
        const abs = got * mhp, k = tag.split(':')[0];
        a.src[k] = (a.src[k] || 0) + abs;
        (a.srcK ||= {})[tag] = (a.srcK[tag] || 0) + abs;   // 스킬 키까지 (검증용)
        const A = CStats.now(a);
        if (A && !a.dead) { const heal = abs * ((k === 'auto' ? A.ls : 0) + A.omni * (k === 'dot' || k === 'summoner' ? 1 / 3 : 1)); if (heal > 0) this.heal(g, a, heal); }
      }
      if (v.dead) { v.sh = null; v.dots = []; }
      return out;
    })();
    },
    // 회복 (실제 수치): 치유 감소(p.gw) 반영
    heal(g: Game, p: MatchPlayer, amt: number, src?: MatchPlayer) {
      if (p.dead || !(amt > 0)) return;
      if (this.H.heal.length) { const ctx = { amt, src }; for (const fn of this.H.heal) fn(g, p, ctx); amt = ctx.amt; if (!(amt > 0)) return; }   // 받는 회복 증가 · 회복 계기 (v3)
      const by = src || K.curA; if (by && by !== p && by.side === p.side) Sim2.aid(g, by, p);
      const gw = p.gw && p.gw.until > g.t ? 1 - p.gw.v : 1;
      p.hp = Math.min(1, p.hp + amt * gw / this.maxHP(p));
    },
    // 보호막: 이미 있으면 더한다 (지속은 긴 쪽)
    addShield(g: Game, q: MatchPlayer, v: number, dur: number, src?: MatchPlayer) {
      const by = src || K.curA; if (by && by !== q && by.side === q.side) Sim2.aid(g, by, q);
      if (this.H.shield.length) { const ctx = { v, dur }; for (const fn of this.H.shield) fn(g, q, ctx); v = ctx.v; if (!(v > 0)) return; }   // 받는 보호막 계기 (v3)
      const on = q.sh && q.sh.until > g.t;
      q.sh = { v: (on ? q.sh.v : 0) + v, until: Math.max(on ? q.sh.until : 0, g.t + dur) };
    },
    // 지속 피해: 1초마다 d(실제 피해/초)를 n초 동안. 같은 출처(id)면 새로 건다
    dot(g: Game, a: MatchPlayer, v: MatchPlayer, d: any, n: number, id: string, tag: string = 'dot') {
      if (v.dead) return;
      v.dots = (v.dots || []).filter((x: any) => x.id !== id || x.a !== a);
      v.dots.push({ a, d, until: g.t + n, id, tag });
    },
    dotTick(g: Game) {
      for (const v of g.pl) {
        if (v.dead || !v.dots || !v.dots.length) continue;
        v.dots = v.dots.filter((x: any) => x.until > g.t - .01);
        for (const x of v.dots) { if (v.dead) break; this.deal(g, x.a, v, this.frac(x.a, v, x.d) * this.mul(g, x.a, v, true), g.fights.find((f) => f.mem.has(v)), { tag: x.tag }); }
      }
    },
    // cast: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    cast(g: Game, f: Fight | null, a: MatchPlayer, o: any, foes: MatchPlayer[], us: MatchPlayer[], far?: boolean) {
      if (o && o.s && o.s.k3 && a.vgC) {   // 빙의 중: R을 쓰면 빙의가 끝난다 · 빌린 킷이 터지면 빙의를 끝내고 넘어간다
        if (o.s.key[0] === 'R') K.unpossess(g, a);
        else { try { return K.cast(g, f, a, o, foes, us, far); } catch (e) { K.unpossess(g, a); return []; } }
      }
      if (o && o.s && o.s.k3) { const r = K.cast(g, f, a, o, foes, us, far); if (o.s.key[0] === 'R' && g.v3) a.ultAt = Math.max(a.ultAt || 0, a.cd2[o.s.key] || 0); return r; }   // 운영 엔진의 합류 궁 · 저격 궁과 재사용 대기를 같이 쓴다
      const hit = ((g: Game, f: any, a: any, o: any, foes: any, us: any, far: any) => {
      const D = this.DISP[a.c + '.' + o.s.key], pos0: any = D ? new Map(foes.map((q: any) => [q, [...q.pos]])) : null;
      if (o.s.ccEvery) {   // n번째 시전에만 상태이상 (야스오 · 요네 · 크산테 Q 3타, 질리언 폭탄 두 개)
        const n = ((a.ccN ||= {})[o.s.key] = (a.ccN[o.s.key] || 0) + 1);
        if (n % o.s.ccEvery) o = { ...o, s: { ...o.s, cc: '' } };
      }
      const hit = Sim2.cast.call(this, g, f, a, o, foes, us, far);
      if (D) hit.forEach((q: any) => { if (!q.dead && pos0.has(q)) { q.pos = pos0.get(q); this.displace(g, a, q, D, o, foes); } });
      if (hit.length) hit.forEach((q: any) => { if (o.s.cc === 'slow' || q.slow > g.t) q.slowV = Math.max(q.slow > g.t ? q.slowV || 0 : 0, this.SLOW); });
      if (this.H.skill.length) { const ctx = { s: o.s, hits: hit, f }; for (const fn of this.H.skill) fn(g, a, null, ctx); }
      return hit;
    })(g, f, a, o, foes, us, far);
      // 옛 층 챔피언의 띄우기 · 밀기 · 끌기도 '공중' 상태로 남긴다 (야스오 R 같은 연계가 본다)
      const cc = o && o.s && o.s.cc; if (hit && (cc === 'up' || cc === 'back' || cc === 'pull')) hit.forEach((q: any) => { if (!q.dead) K.add(g, q, 'knockup', 1, Math.max(.5, (q.cc || 0) - T(g)), null, { id: 'old:' + a.c }); });
      return hit;
    },
    // 날리기: 방향 · 거리(맵 단위, 1 = 실제 150) · 띄우는 시간. 벽이면 그 앞까지
    //  away 시전자 반대쪽 · home 맞은 쪽 본진 쪽 · ally 시전자 팀 쪽 (아지르 셔플) · center 스킬 중심에서 바깥으로
    DISP: {
      'Azir.R': { dir: 'azir', d: 3.5 },   // 상황에 따라: 셔플(우리 팀 쪽) · 자기 보호(나한테서 밀어냄) · 아군 딜러 보호(그 딜러한테서 밀어냄) — azirDir
      'Poppy.R': { dir: 'home', d: 9, up: .75 },
      'Poppy.E': { dir: 'away', d: 2.8 },
      'LeeSin.R': { dir: 'away', d: 5.3, coll: 1 },
      'Gragas.R': { dir: 'center', d: 4 },
      'Gragas.E': { dir: 'away', d: 1.5 },
      'Janna.R': { dir: 'away', d: 5 },
      'Alistar.W': { dir: 'away', d: 4.3 },
      'Vayne.E': { dir: 'away', d: 3.2 },
      'Tristana.R': { dir: 'away', d: 4.5 },
      'Jayce.E': { dir: 'away', d: 2.5 },
      'Syndra.E': { dir: 'away', d: 3 },
      'Ziggs.W': { dir: 'center', d: 2.5 },
      'Draven.E': { dir: 'away', d: 1.5 },
    },
    // 아지르 R 방향 (실제 쓰임 세 가지)
    //  자기 보호: 달려든 적이 붙어 있고 체력이 낮으면 → 아지르한테서 멀리
    //  딜러 보호: 맞은 적이 우리 원딜 · 미드 바로 옆(3 안)이면 → 그 딜러한테서 멀리
    //  셔플: 그 밖에 근처에 아군이 있으면 → 우리 팀 한가운데로 (아군이 없으면 자기 보호와 같게)
    // 스킬 명세(Kit3)가 없는 챔피언의 밀기 · 끌기 (지금은 모두 명세가 있어 안 불린다 — 새 챔피언을 넣었을 때의 예비 경로)
    displace(g: Game, a: any, q: any, D: any, o: any, foes: any) {
      let dx, dy;
      if (D.dir === 'azir') { const m = this.azirDir(g, a, q); D = { ...D, dir: m.dir, from: m.from }; (g.azr ||= {})[m.why] = ((g.azr || {})[m.why] || 0) + 1; }
      if (D.from) { dx = q.pos[0] - D.from[0]; dy = q.pos[1] - D.from[1]; }
      else if (D.dir === 'home') { const h = Sim.fountain(q.side); dx = h[0] - q.pos[0]; dy = h[1] - q.pos[1]; }
      else if (D.dir === 'ally') { const al = Sim.alive(g, a.side).filter((x: any) => x !== a && Sim.dist(x.pos, a.pos) < 15), c = al.length ? [al.reduce((s: number, x: any) => s + x.pos[0], 0) / al.length, al.reduce((s: number, x: any) => s + x.pos[1], 0) / al.length] : Sim.fountain(a.side); dx = c[0] - q.pos[0]; dy = c[1] - q.pos[1]; }
      else if (D.dir === 'center') { const c = o.to || o.tg.pos; dx = q.pos[0] - c[0]; dy = q.pos[1] - c[1]; if (DMath.hypot(dx, dy) < .1) { dx = q.pos[0] - a.pos[0]; dy = q.pos[1] - a.pos[1]; } }
      else { dx = q.pos[0] - a.pos[0]; dy = q.pos[1] - a.pos[1]; }
      const L = DMath.hypot(dx, dy) || 1, from = [...q.pos];
      for (const k of [1, .75, .5, .25]) { const to = Sim.clampP([q.pos[0] + dx / L * D.d * k, q.pos[1] + dy / L * D.d * k]); if (!Rift.wall(to)) { this.move(g, q, to); break; } }
      if (D.up) q.cc = Math.max(q.cc || 0, (g.tt ?? g.t) + D.up);
      // 리 신 R: 날아가는 길에 부딪힌 적도 띄우고 같은 피해
      if (D.coll) foes.forEach((x: any) => { if (x === q || x.dead || this.seg(from, q.pos, x.pos) > 1) return; x.cc = Math.max(x.cc || 0, (g.tt ?? g.t) + 1); const d = CStats.skillDmg(a, o.s.key, x); if (d) this.deal(g, a, x, this.frac(a, x, d) * this.mul(g, a, x, true), g.fights.find(f => f.mem.has(x)), { tag: 'skill:' + o.s.key }); });
    },
    azirDir(g: Game, a: MatchPlayer, q: MatchPlayer) {
      const d = Sim.dist(q.pos, a.pos);
      if (d < 3 && a.hp < .55) return { dir: 'away', why: 'self' };
      const c = Sim.alive(g, a.side).find((x: MatchPlayer) => x !== a && (x.role === 'BOT' || x.role === 'MID') && Sim.dist(x.pos, q.pos) < 3 && Sim.dist(x.pos, q.pos) < d);
      if (c) return { dir: 'away', from: c.pos, why: 'peel' };
      const al = Sim.alive(g, a.side).filter((x: MatchPlayer) => x !== a && Sim.dist(x.pos, a.pos) < 15);
      return al.length ? { dir: 'ally', why: 'shuffle' } : { dir: 'away', why: 'self' };
    },

    // 피해 배율: v2 + v1에 있다가 v2에서 빠진 두 가지
    //  보호 지시(한타 목표 '우리 딜러 보호'): 우리 원딜 · 미드가 받는 피해 15% 감소, 대신 우리가 주는 피해 5% 감소
    //  살신성인 팀 효과(fx.teamDmg): 같은 싸움에 그 선수가 있으면 우리 팀 피해 +3%
    mul(g: Game, a: MatchPlayer, v: MatchPlayer, skill?: boolean) {
      const ins = (s: string) => (g.side[s] && g.side[s].ins) || {}, carry = v.role === 'BOT' || v.role === 'MID';
      const f = g.fights.find((x) => x.mem.has(a));
      let k = 1; for (const fn of this.H.amp) k *= fn(g, a, v, skill);
      if (skill && this.supT(a)) k *= this.SK_SUP_T;
      if (skill && a.role === 'SUP' && !this.supT(a)) k *= this.SK_SUP_U;
      if (Sim.V35 && !(K.OLD && K.OLD[a.c] && K.S[a.c] === K.OLD[a.c])) k *= this.DMG35[a.c + '.' + a.role] ?? 1;   // 리메이크 전 스킬(레거시)에는 쓰지 않는다
      return k * Sim2.mul.call(this, g, a, v, skill)
        * (ins(v.side).target === 'peel' && carry ? .85 : 1) * (ins(a.side).target === 'peel' ? .95 : 1)
        * (f && [...f.mem].some((q) => q.side === a.side && !q.dead && (q.fx || {}).teamDmg) ? 1.03 : 1);
    },
    // frac: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    frac(a: MatchPlayer, v: MatchPlayer, d: any) {
      if (!(a.k3 || v.k3) || !d) return ((a: MatchPlayer, v: MatchPlayer, d: any) => {
      const A = CStats.now(a), V = CStats.now(v); if (!A || !V || !d) return 0;
      const t = Sim.T ?? 0, sh = v.shred && v.shred.until > t ? v.shred.v : 0, msh = v.mshred && v.mshred.until > t ? v.mshred.v : 0;
      const ea = Math.max(0, V.arm * (1 - sh) * (1 - A.armPen) - A.leth), em = Math.max(0, V.mr * (1 - msh) * (1 - A.mpenP) - A.mpen);
      const P = (d.p || 0) * 100 / (100 + ea), M = (d.m || 0) * 100 / (100 + em), T = d.t || 0; this.LD = { a, v, P, M, T };   // 피해 종류 몫 (바로 뒤 deal이 take 훅에 넘긴다)
      return (P + M + T) / V.maxHP;
    })(a, v, d);
      const t = K.g ? T(K.g) : 0, A = K.stat(a), V = CStats.now(v); if (!A || !V) return 0;
      const sh = v.shred && v.shred.until > t ? v.shred.v : 0, msh = v.mshred && v.mshred.until > t ? v.mshred.v : 0;
      const arm = V.arm * (1 + K.sum(v, 'arm', t)) + K.sum(v, 'armF', t), mr = V.mr * (1 + K.sum(v, 'mr', t)) + K.sum(v, 'mrF', t);
      const ea = Math.max(0, arm * (1 - sh) * (1 - A.armPen) - A.leth), em = Math.max(0, mr * (1 - msh) * (1 - A.mpenP) - A.mpen);
      const P = (d.p || 0) * 100 / (100 + ea), M = (d.m || 0) * 100 / (100 + em), Tt = d.t || 0; Sim3.LD = { a, v, P, M, T: Tt };
      return (P + M + Tt) / V.maxHP;
    },

    // ---------- 소환사 주문 ----------
    //  점화: 5초 동안 고정 피해(70 + 20×레벨) + 치유 감소 40%. 예전: 80%를 한 번에
    //  탈진: 3초 동안 주는 피해 35% 감소 + 둔화 30%. 예전: 2.5초 · 40% · 둔화 없음
    ignite(g: Game, f: Fight, p: MatchPlayer, v: MatchPlayer, amt: number) { this.dot(g, p, v, { t: amt / 5 }, 5, 'ignite', 'summoner'); v.gw = { v: .4, until: g.t + 5 }; },
    exhaust(g: Game, p: MatchPlayer, v: MatchPlayer) { v.exh = g.t + 3; v.exhV = .65; v.slow = Math.max(v.slow || 0, g.t + 3); v.slowV = Math.max(v.slowV || 0, .3); },
    // pre: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    pre(g: Game) { ((g: Game) => {
      this.gNow = g;
      for (const p of g.pl) {
        if (p.dead) continue;
        Sim.refresh(p);
        if ((p.stasis || 0) > g.t) { p.msF = 0; p.hold = null; p.dash = 0; }   // 존야 · 수호 천사: 그 자리에 멈춤
        else if ((p.cc || 0) > g.t && !g.fights.some((f) => f.mem.has(p))) p.msF = 0;
        else if ((p.slow || 0) > g.t) p.msF *= 1 - (p.slowV || this.SLOW);
      }
    })(g); for (const p of g.pl) { if (p.dead || !p.k3) continue; const ms = K.sum(p, 'ms', g.t); if (ms > 0) p.msF *= 1 + ms; if (!K.canAct(p, g.t, 'mv')) p.msF = 0; } },
    // kit: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    kit(p: MatchPlayer) { return on(p) ? K.kit(p) : ((p: any) => {
      if (p.k2) return p.k2;
      if (typeof Champs3 !== 'undefined') Champs3.patch(p.c);   // 피해 데이터가 없는 챔피언 (아펠리오스 · 흐웨이 · 신챔)
      const K = typeof Champs3 !== 'undefined' && Champs3.KIND[p.c];
      let base = Sim2.kit.call(this, p);
      if (K) base = base.concat(Skills.of(p.c).filter((s: any) => K[s.key] && !base.some((x: any) => x.key === s.key)).map((s: any) => ({ ...s, ...K[s.key], dmg: !!(CStats.dmg[p.c] || {})[s.key], sh: false, oh: null })));
      if (p.stealR) base = base.map((x: any) => x.key === 'R' ? { ...x, ...p.stealR, dmg: !!(p.dmgOv || {}).R, sh: false, oh: null } : x);   // 사일러스: 빼앗은 궁
      p.k2 = base;
      if (typeof Champs3 !== 'undefined' && Champs3.FORM[p.c]) p.k2 = Champs3.formKit(p, base);
      return p.k2;
    })(p); },
    tick(g: Game) {
      Sim2.tick.call(this, g);
      this.dotTick(g);
      for (const p of g.pl) {
        if (p.dead) continue;
        if (p.enMax) p.en = Sim.dist(p.pos, Sim.fountain(p.side)) < 14 ? p.enMax : Math.min(p.enMax, p.en + this.ENERGY.regen);
        for (const fn of this.H.tick) fn(g, p);
      }
    },
    // 부활 대기 (실제 공식): 레벨별 기본 시간 × 15분 뒤 시간 가중 (15~30분 30초마다 0.425%, 30~45분 0.3%, 45분~ 1.45%, 최대 50%)
    //  예전 v1 · v2: 8 + 분 × 1.3 (초반에 길고 후반에 짧았다 — LCK 실제 킬 시간대보다 후반 킬이 40% 많던 원인 중 하나)
    BRW: [6, 6, 8, 8, 10, 12, 16, 21, 26, 32.5, 35, 37.5, 40, 42.5, 45, 47.5, 50, 52.5],
    respawn(g: Game, p: MatchPlayer) {
      const m = g.t / 60, b = this.BRW[Math.min(18, Math.max(1, p.lvl)) - 1];
      const tif = m <= 15 ? 0 : Math.min(.5, (Math.min(m, 30) - 15) * 2 * .00425 + Math.max(0, Math.min(m, 45) - 30) * 2 * .003 + Math.max(0, m - 45) * 2 * .0145);
      return b * (1 + tif);
    },
    GATE35: { o8: .4, out: 1.85, in25: 2.6 },   // v3.5: 미니언 없이 치지 않는 만큼, 웨이브와 함께 칠 때 더 빨리
    GATE: { o14: .35, out: 1.3, in25: .8 },   // 외곽 포탑 피해 보정 (14분 전 · 뒤). v1 · v2는 1 · 2.5 → 14분 포탑 0.9개 (LCK 0.2)
    TRADE35: .1, GANK35: 9.5,   // v3.5 라인전 교전 확률 · 갱을 거는 거리
    TRADE0: .03,   // 라인전 교전(10초마다) 기본 확률. v2 .018 — LCK 0~14분 킬 6.1인데 v3는 3.5

    // 10초마다 체력 회복 (최대 체력 대비): 실제 재생 10초어치 + REGEN_X
    // 갱 (v3): 동선은 10초마다 정하지만 붙는 건 매초 본다 — 10초 전 위치로 걸어가는 사이 대상이 움직여, 60초 안에 못 붙고 포기하던 것
    //   (14분 전 갱 경기당 2.3번 · 킬 0.5. 프로는 정글 한 명이 14분까지 3~4번). 대상이 보이고 GANK_R 안이고 상대 포탑 밑이 아니면(다이브 결정은 그대로) 건다
    GANK_R: 7.5,
    gankTick(g: Game, p: MatchPlayer) {
      const h = p.jq && p.jq[0]; if (!h || h.kind !== 'gank' || p.dead || p.recall || (p.cc || 0) > g.t || g.fights.some((f) => f.mem.has(p))) return;
      const e = h.e; if (e.dead || e.recall || Sim.dist(p.pos, e.pos) > (Sim.V35 ? this.GANK35 : this.GANK_R) || !Rift.los(p.pos, e.pos)) return;
      if (Sim.danger(g, p.side, e.pos) && !h.dive) return;
      Sim.gankHit(g, p, h);
    },

    // ---------- 정글 캠프 (v3) ----------
    //  캠프마다 살아 있는지 · 다시 나오는 시각(at)을 갖는다. 1:30 첫 생성 · 버프 5분 · 일반 캠프 2분 15초 · 바위게 3:30 / 2분 30초
    //  처치 몫: 실제 골드 · CS(대형 몬스터 4, 칼날부리 · 돌거북 6) · 경험치(버프가 조금 더). 잡는 시간 t(초)는 정글링 속도(jgSpeed)로 나눈다
    //  죽어 있는 캠프는 15초 안에 나오면 기다리고, 아니면 건너뛴다. 상대 캠프를 먼저 잡으면 상대 정글러 몫이 사라진다 (카정)
    CAMP: {
      JB: { cs: 4, g: 90, xp: 1.15, t: 18, re: 300, buff: 'blue' }, JG: { cs: 4, g: 80, xp: .95, t: 12, re: 135 }, JW: { cs: 4, g: 85, xp: .95, t: 12, re: 135 },
      JR: { cs: 6, g: 85, xp: .95, t: 13, re: 135 }, JD: { cs: 4, g: 90, xp: 1.15, t: 18, re: 300, buff: 'red' }, JK: { cs: 6, g: 105, xp: 1.05, t: 16, re: 135 },
      crab: { cs: 1, g: 40, xp: .45, t: 10, re: 150 },
    },
    CAMP_AT: 90, CRAB_AT: 210, CAMP_XP: 290,   // 캠프 경험치 기준 (× 캠프별 xp): 14분 정글러 레벨 약 9
    JG_CS: 1.25,   // 정글 CS 배율: 실제 몫 × 1.25 = 프로 10분 정글 CS 약 60 (캠프가 리스폰 대기라 프로보다 처치 수가 조금 적다)
    campInit(g: Game) {
      g.camps = {};
      ['b', 'r'].forEach((k) => Object.keys(this.CAMP).forEach((n) => { if (n !== 'crab') g.camps[k + n] = { n, side: k === 'b' ? 'B' : 'R', at: this.CAMP_AT }; }));
      ['CRt', 'CRb'].forEach((k) => { g.camps[k] = { n: 'crab', side: null, at: this.CRAB_AT }; });
    },
    campUp(g: Game, key: string, soon: number = 0) { const c = g.camps && g.camps[key]; return !c || c.at - g.t <= soon; },
    // 정글링 속도 (1 = 보통): 광역 · 지속 딜 정글러가 빠르고, 탱커 · 갱 위주 정글러는 느리다. 표에 없으면 라인 클리어 계수의 절반만 반영
    //   레벨이 오를수록 빨라진다 (3레벨 대비 레벨당 4%)
    JG_SPD: {
      Lillia: 1.3, Karthus: 1.3, Hecarim: 1.2, Belveth: 1.2, Shyvana: 1.2, MasterYi: 1.2, Graves: 1.2, Taliyah: 1.15, Nidalee: 1.15, Udyr: 1.15,
      Brand: 1.15, Zyra: 1.1, Fiddlesticks: 1.1, Kindred: 1.1, Diana: 1.1, Ivern: 1.1, Briar: 1.05, Viego: 1.05, Nocturne: 1.05, Ekko: 1.05, Kayn: 1.05,
      Khazix: 1, LeeSin: 1, XinZhao: 1, JarvanIV: 1, Wukong: 1, Skarner: 1, Trundle: 1, Warwick: 1, Gragas: 1, Nunu: 1, Shaco: 1, Sylas: 1,
      Vi: .95, Sejuani: .95, Maokai: .95, Zac: .95, Amumu: .95, Elise: .95, RekSai: .95, Naafiri: .95, Volibear: .95, Evelynn: .95, Rengar: .95, Qiyana: .9,
      Talon: .9, Poppy: .85, Rammus: .85, Pantheon: .9, Nautilus: .85, Rell: .8,
    },
    jgSpeed(p: MatchPlayer) {
      const t = this.JG_SPD[p.c], cl = typeof Kits !== 'undefined' && Kits.clearOf ? Kits.clearOf(p.c, 4) : 1;
      const base = t ?? (1 + ((typeof cl === 'number' ? cl : 1) - 1) * .5) * (p.role === 'JGL' ? 1 : .85);
      return base * (1 + Math.max(0, (p.lvl || 1) - 3) * .04);
    },
    // 캠프에서 10초: 진행도를 쌓아 다 잡으면 몫을 받는다. 남는 시간은 다음 캠프로 (빠른 정글러는 가끔 10초에 한 캠프). 반환: 이 캠프를 끝냈는지(떠나도 되는지)
    campWork(g: Game, p: MatchPlayer, key: string, m: number, w8?: boolean) {
      const c = g.camps[key];
      if (g.t < c.at) { if (w8 || c.at - g.t <= 15) return false; p.jprog = 0; return true; }   // 아직 없음: 곧 나오면 기다리고 아니면 건너뛴다
      const C = this.CAMP[c.n];
      if (g.t - (p.jlast || -99) > 15) p.jprog = 0;   // 정글을 비웠다가 돌아오면 이어 붙이지 않는다
      p.jlast = g.t;
      p.jprog = (p.jprog || 0) + 10 * this.jgSpeed(p) / C.t;
      if (p.jprog < 1) return false;
      p.jprog = Math.min(.6, p.jprog - 1);
      c.at = g.t + C.re; c.by = p.side;
      p.cs += C.cs * this.JG_CS; p.gold += C.g; Sim.gainXp(p, this.CAMP_XP * C.xp * (1 + m * .025));
      p.camps = (p.camps || 0) + 1; if (c.side && c.side !== p.side) p.stolen = (p.stolen || 0) + 1;
      if (C.buff) this.buffGive(g, p, C.buff, 120);
      return true;
    },
    // ---------- 레드 · 블루 버프 ----------
    //  블루: 스킬 가속 +10 · 마나 회복 (최대 마나 1%/초). 레드: 평타에 3초 화상(고정 피해) · 10% 둔화
    //  죽으면 처치한 선수에게 남은 시간만큼 넘어간다
    BLUE_AH: 10, RED_DOT: 1,
    buffOn(p: MatchPlayer, k: string) { return !!(p.buffs && this.gNow && p.buffs[k] > this.gNow.t); },
    buffGive(g: Game, p: MatchPlayer, k: string, sec: number) { (p.buffs ||= {})[k] = Math.max(p.buffs[k] || 0, g.t + sec); },
    buffDrop(g: Game, killer: MatchPlayer, v: MatchPlayer) {
      if (!v.buffs) return;
      for (const k of ['red', 'blue']) { const left = (v.buffs[k] || 0) - g.t; if (left > 0 && killer && killer.side !== v.side && !killer.dead) this.buffGive(g, killer, k, left); }
      v.buffs = null;
    },
    regen(p: MatchPlayer) { const A = CStats.now(p); return (A ? A.hp5 * 2 / A.maxHP : 0) + this.REGEN_X; },
    // choose: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    choose(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[], us: MatchPlayer[]) { return on(a) ? K.choose(g, f, a, foes, us) : Sim2.choose.call(this, g, f, a, foes, us); },
    // value: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    value(g: Game, f: Fight, a: MatchPlayer, s: any, foes: MatchPlayer[], us: MatchPlayer[], low: boolean) { return s && s.k3 ? K.value(g, f, a, s, foes, us, low) : Sim2.value.call(this, g, f, a, s, foes, us, low); },
    // act: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    act(g: Game, f: Fight, a: MatchPlayer, chasing: boolean) {
      K.g = g; K.flush(g, T(g)); K.zoneTick(g, 1);
      if (a.k3 && !a.dead) {
        if (a.k3.fid !== f.id) { a.k3.fid = f.id; const P = on(a) && K.P(a); if (P && P.fight) P.fight(g, a, f); }
        const foes = g.pl.filter((q) => q.side !== a.side && !q.dead && !q.recall && (f.mem.has(q) || q.fled === f.id));
        K.sub(g, f, a, foes);
      }
      return Sim2.act.call(this, g, f, a, chasing);
    },
    // autoTarget: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    autoTarget(g: Game, f: Fight, a: MatchPlayer, foes: MatchPlayer[]) { const t = T(g); return Sim2.autoTarget.call(this, g, f, a, foes.filter((q: MatchPlayer) => !K.noTarget(q, t))); },
    // hitP: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    hitP(g: Game, a: MatchPlayer, fx: any, q: MatchPlayer, s: any) { const t = T(g); if (q.k3 && K.live(q, t).some((x: any) => x.type === 'root' || x.type === 'sleep' || x.type === 'polymorph')) return 1; return Sim2.hitP.call(this, g, a, fx, q, s); },
    // slay: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    slay(g: Game, a: MatchPlayer, v: MatchPlayer, f: Fight | undefined, far?: boolean) {
      const ctb = f && f.dmg.get(v), who = new Set([a, ...(ctb ? [...ctb.keys()] : [])].filter((x: MatchPlayer) => x && x.side !== v.side));
      Sim2.slay.call(this, g, a, v, f, far);
      if (v.vgC) K.unpossess(g, v);
      for (const p of who) { const P = on(p) && K.P(p); if (P && P.kill) P.kill(g, p, v, p === a); }
      if (on(v)) { const P = K.P(v); if (P && P.death) P.death(g, v); }
    },
    // fightTick: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    fightTick(g: Game) { K.g = g; return Sim2.fightTick.call(this, g); },
    // pWin: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    pWin(g: Game, A: MatchPlayer[], B: MatchPlayer[], bonus: number = 0) { return Sim2.pWin.call(this, g, A, B, g.v3 && A.length && B.length ? bonus + rEdge(g, A) - rEdge(g, B) : bonus); },
    // laneTick: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)
    laneTick(g: Game) { const r = Sim2.laneTick.call(this, g); if (g.v3) K.farmTick(g); return r; },
  }));

  Sim3.hook('tick', (g: Game, p: MatchPlayer) => { if (p.role === 'JGL' && g.t < 900) Sim3.gankTick(g, p); });
  Sim3.hook('tick', (g: Game, p: MatchPlayer) => { if (p.buffs && p.mpMax && !p.dead && p.buffs.blue > g.t) p.mpCur = Math.min(p.mpMax, p.mpCur + p.mpMax * .01); });
  Sim3.hook('hit', (g: Game, a: MatchPlayer, v: MatchPlayer) => {
    if (!(a.buffs && a.buffs.red > g.t) || v.dead) return;
    if (Sim3.RED_DOT) Sim3.dot(g, a, v, Sim3.RED_DOT * (10 + 2 * (a.lvl || 1)) / 3, 3, 'red');
    v.slowV = Math.max(v.slow > g.t ? v.slowV || 0 : 0, .1); v.slow = Math.max(v.slow || 0, g.t + 1.5);
  });


  // 솔랭 선마 순서 (data/soloq-skillorder.json, 805판): 8판 이상 나온 챔피언은 표(SO0) 대신 이것을 쓴다
  if (typeof fetch !== 'undefined') fetch('data/soloq-skillorder.json?v=2612102000').then((r) => r.ok ? r.json() : null).then((d: any) => { if (d && d.champs) { Sim3.SO = d.champs; Sim3._ord = {}; } }).catch(() => {});
};
