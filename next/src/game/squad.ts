// 선수단 (3.0.0 7단계): 옛 js/squad.js (1군 · 2군 · 아카데미 · 생성 선수 · 명단 다시 짜기)
//   Squad.apply를 감싸던 겹 중 안쪽 네 겹(옛 contract.js 계약 장부 · loan.js 임대 배치 + 계약 만료일 맞추기 · life.js 앞뒤 처리 · staffc.js 뒤 처리)을 한 벌로 폈다
//   바깥 겹(genmove · prospect · fantasy · faces)도 그 파일들이 모두 새것이면 apply 한 곳에서 차례대로 부른다 (flatSquad · flags.fzInject)
//   확인: node tools/golden/record-career.js 400 --check tools/golden/career-golden.json --next finance,contract,market,season,growth,transfer,squad
import type { Dict } from '../engine/types';
import { flags } from './flags';
import { cbook, sqx } from './contract';
import { Fantasy } from './fantasy';
import { Loan } from './transfer';
import { Life } from './life';
import { StaffC } from './staff';
let $: any = {};
export const ENV = ['$$', 'App', 'Attributes', 'ClAuto', 'Clock', 'Coach', 'Contract', 'Data', 'Engine', 'Fantasy', 'Fmt', 'G', 'Ident', 'Inbox', 'Loan', 'MOCK', 'Market', 'Mutual', 'Player', 'Portal', 'Router', 'Sim', 'Store', 'Traits', 'UI', 'Views', 'World'] as const;
export function link(env: any) { $ = env; flags.squad = true; }

export const Squad: Dict = {
  CL_MAX: 10,
  // ── 잠재력 기준 ──
  // 현재 기량 ca = 능력치에서 바로 나온 원점수 (1~20, OVR = ca / 포지션 기준 × 99). 저장값이 아니라 늘 능력치에서 계산한다.
  // 잠재력 pa = 같은 눈금의 도달 가능한 최고치. 모든 선수(1군 · 챌린저스 · 아카데미)가 갖는다.
  //   남은 성장 폭 = 나이별 기본 폭 × 아카데미 수준 배율 × 선수별 편차 (가끔 '대박' 유망주)
  //   나이: 17세 이하 4.2 · 18세 3.6 · 19세 2.9 · 20세 2.2 · 21세 1.6 · 22세 1.1 · 23세 0.7 · 24세 0.35 · 25세 이상 0 (원점수 1 ≈ OVR 5)
//   보통 수준(50) 17세 유망주는 평균 OVR +21, T1(100)은 +26, HLE(30)는 +19. 잠재력은 OVR 99를 넘지 않는다
  // 아카데미 수준(화면에는 표시하지 않음): 유망주를 키워 내는 힘. 0~100, 50이 보통.
  //   T1 100 (제우스 · 오너 · 구마유시 · 해태 · 클라우드 · 리헨즈 · 스카웃 …) · DK 80 (루시드 · 쇼메이커 · 시우 …) · BFX 80 · NS 60 · GEN 50 · HLE 30
  ACADEMY_Q: { t1: 100, 'dplus-kia': 80, 'bnk-fearx': 80, 'nongshim-redforce': 60, 'gen-g': 50, 'kt-rolster': 45, 'kiwoom-drx': 45, 'hanjin-brion': 40, 'dn-soopers': 35, 'hanwha-life-esports': 30 },
  AGE_ROOM: { 17: 4.2, 18: 3.6, 19: 2.9, 20: 2.2, 21: 1.6, 22: 1.1, 23: .7, 24: .35 },
  // 실제 정보로 따로 맞춘 선수: [지금 OVR, 잠재력 OVR]
  SPECIAL: { 'cloud-moon-hyeon-ho': [80, 98],   // 클라우드: 2027 젠지(GEN) 주전급 유망주 (최고 OVR 98, 1.1.0 사용자 결정)
    'calix-syun-hyun-bin': [78, 89] },   // 칼릭스: 2007년생 · 최고 OVR 89 (자동 계산은 96~99로 너무 높았다)
  // 예전 세이브는 예전 값 그대로 (클라우드 95 · 해태 86). 1.1.0 새 커리어(attrV2)만 위 값 · 해태는 기록대로 (사용자 결정 2026-12-07)
  OLD_SPECIAL: { 'cloud-moon-hyeon-ho': [80, 95], haetae: [78, 86], 'calix-syun-hyun-bin': [78, 89] },
  sp(p: any) { return ($.App.state && $.App.state.attrV2 ? this.SPECIAL : this.OLD_SPECIAL)[p.id] || null; },
  q(tid: any) { return this.ACADEMY_Q[tid] ?? 40; },
  ref(role: any) { return $.Attributes.REF[role] || 19.5; },
  toOvr(v: any, role: any) { return Math.round(v / this.ref(role) * 99); },
  // 남은 성장 폭: 나이 · 아카데미 수준 · 선수별 편차 (시드 고정)
  POT: {},   // 2군 기록 기반 잠재력(최고 OVR) — data/potential.json, Data가 읽어 넣는다
  v2() { return !!($.App.state && $.App.state.potV2); },   // 1.1.0 새 커리어만: 세이브마다 다른 유망주 · 2군 기록 · 현재 OVR 반영
  pkey(p: any) { return 'pot:' + p.id + (this.v2() ? ':' + ($.App.state.seed || '') : ''); },
  // 1.1.0: 같은 나이 평균보다 OVR이 높으면 성장 폭을 키우고 낮으면 줄인다 (17세 75 > 17세 60)
  AGE_OVR: { 16: 58, 17: 61, 18: 64, 19: 67, 20: 69, 21: 71, 22: 73, 23: 74, 24: 75 },
  ovrFactor(p: any, age: any) { const e = this.AGE_OVR[Math.max(16, Math.min(24, age))]; return Math.max(.75, Math.min(1.25, 1 + ((p.ovr || e) - e) / 30)); },
  room(p: any, q: any = 50) {
    // 나이는 데이터 기준일(2026-11-21) 나이로 고정: 해가 바뀌어 다시 읽어도 잠재력이 흔들리지 않게
    const age = p.birthdate ? $.Data.ageOn(p.birthdate, '2026-11-21') : (p.age0 ?? p.age ?? 21), base = age <= 17 ? 4.2 : this.AGE_ROOM[age] ?? 0;
    if (!base) return 0;
    const r = this.rng(this.pkey(p)), m = (.75 + q / 100 * .5) * (this.v2() ? this.ovrFactor(p, age) : 1);   // 수준 30 → 0.9배, 50 → 1배, 100 → 1.25배
    const gem = r() < .01 + q / 100 * .05;                                // 대박 유망주: 수준 100이면 6%, 30이면 2.5%
    return base * m * (.45 + r() * 1.1) * (gem ? 1.6 : 1);
  },
  // 능력치에서 현재 기량을 다시 읽고, 잠재력이 없으면 만든다 (잠재력은 현재 기량보다 낮을 수 없다)
  rate(p: any, q: any = 50) {
    if (!p.attributes || p.role === 'COACH') return;
    p.ca = this.round($.Attributes.raw(p.attributes, p.role));
    const top = $.Attributes.caFor(99, p.role);                            // 잠재력 상한 = OVR 99
    if (p.pa == null) {
      const pv = this.v2() && this.POT[p.id];
      if (pv) { const r = this.rng(this.pkey(p) + ':cl'); p.pa = this.round($.Attributes.caFor(Math.min(99, pv + Math.round((r() - .5) * 6)), p.role)); }   // 2군 기록 기반 ± 3 (세이브마다)
      else p.pa = this.round(Math.min(top, p.ca + this.room(p, q)));
    }
    p.pa = Math.max(Math.min(p.pa, top), p.ca);
  },
  // 능력치를 한꺼번에 늘려 목표 OVR에 맞춘다
  scaleTo(p: any, ovr: any) {
    for (let i = 0; i < 4; i++) {
      const k = $.Attributes.caFor(ovr, p.role) / $.Attributes.raw(p.attributes, p.role);
      ['physical', 'macro', 'mental', 'role'].forEach((g: any) => Object.keys(p.attributes[g] || {}).forEach((x: any) => { p.attributes[g][x] = Math.max(1, Math.min(20, p.attributes[g][x] * k)); }));
    }
    p.ovr = $.Attributes.overall(p.attributes, p.role);
  },
  LV: { first: '1군', cl: '챌린저스', academy: '아카데미' },
  GROW: { academy: .0012, cl: .0018, first: .0022 }, // 잠재력까지 남은 차이 × 하루 비율

  rng(seed: any) {
    let a = Math.floor($.G.rand(seed) * 4294967296) >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  },
  gen() { return ($.App.state.gen ||= {}); },
  moves() { return ($.App.state.squad ||= {}); },
  dev() { return ($.App.state.dev ||= {}); },
  team() { return $.App.db.teams.find((t: any) => t.id === $.App.state.teamId); },
  round(v: any) { return Math.round(v * 10) / 10; },

  // 실명 2군 선수: 기록이 없으니 현재 기량·잠재력을 선수별 고정값으로 만든다
  initCl(p: any) {
    const r = this.rng('cl:' + p.id), sh = ($.Data.sheet || {})[p.id];     // 기록 자동 산정이 있으면 그 능력치
    if (sh) p.attributes = $.Attributes.fromSheet(sh, p.role);
    else { const ca = $.Attributes.caFor(62 + r() * 12, p.role); p.attributes = $.Attributes.generate(p.role, ca, ca, r); }   // 기록 없는 2군: OVR 62~74
    p.ovr = $.Attributes.overall(p.attributes, p.role);
    const sp = this.sp(p);
    if (sp) { this.scaleTo(p, sp[0]); p.pa = this.round($.Attributes.caFor(sp[1], p.role)); }
    else delete p.pa;
    p.ca = this.round($.Attributes.raw(p.attributes, p.role));   // 잠재력은 나이가 정해진 뒤(Squad.apply)에 만든다
  },

  // 2군 데이터가 없는 팀(LCS 전체, 일부 LPL·LEC)은 2군을 생성하고, 있는 팀도 빈 포지션은 생성 선수로 채운다
  NAMES: {
    a: ['Ka', 'Ze', 'Ri', 'Lo', 'Vi', 'Mo', 'Ta', 'Ne', 'Ro', 'Xa', 'Ju', 'Fa', 'Hy', 'Do', 'Ki', 'Su', 'Ra', 'Ce', 'Bo', 'Ny', 'Ae', 'Sy', 'Ve', 'Ol'],
    b: ['ro', 'ne', 'ka', 'ris', 'vo', 'lyn', 'tz', 'mi', 'do', 'sk', 'x', 'ra', 'no', 'zen', 'vy', 'lo', 'th', 'um', 'ce', 'rin', 'ko', 'ga'],
    cn: ['Xiao', 'Ah', 'Jie', 'Hao', 'Lin', 'Yu', 'Wen', 'Bo', 'Ming', 'Tian', 'Feng', 'Le', 'Qing', 'Zhi', 'Kai', 'Yan', 'Shan', 'Rui'],
    cn2: ['', '', 'yu', 'hao', 'x', 'bai', 'ge', 'zi', 'an', 'mo'],
  },
  NATION: { LCK: ['South Korea'], LPL: ['China', 'China', 'China', 'South Korea'], LEC: ['France', 'Spain', 'Germany', 'Poland', 'Denmark', 'Sweden', 'United Kingdom', 'Belgium'], LCS: ['United States', 'United States', 'Canada', 'South Korea'] },
  proName(r: any, league: any) {
    const N = this.NAMES, pick = (a: any) => a[Math.floor(r() * a.length)];
    return league === 'LPL' && r() < .7 ? pick(N.cn) + pick(N.cn2) : pick(N.a) + pick(N.b) + (r() < .25 ? pick(N.b) : '');
  },
  uniqueName(r: any, league: any) {
    // 실제 선수 · 이미 만든 선수(아카데미 유스 · FA 포함)와 이름이 겹치지 않게. 데이터를 읽는 중(App.db 전)에는 Data가 넘겨준 팀 목록으로 센다
    //   0.6.0: 예전에는 팀 수가 늘 때만 목록을 다시 만들어, 나중에 읽은 리그 · FA · 아카데미 선수와 겹칠 수 있었다 (디스코드 제보: 유스 Bomo ↔ LNG Bomo)
    const teams = ($.App.db && $.App.db.teams) || this._teams || [], used = this._used ||= new Set();
    const all = new Set([...teams.flatMap((t: any) => [...t.players, ...(t.cl || []), ...(t.staff || [])]), ...((($.App.db || {}).free || {}).players || []), ...Object.values(($.App.state && $.App.state.gen) ? this.gen() : {})].map((p: any) => (p.name || '').toLowerCase()));
    used.forEach((x: any) => all.add(x));
    let n = this.proName(r, league);
    for (let i = 0; all.has(n.toLowerCase()) && i < 40; i++) n = this.proName(r, league);
    for (let k = 2; all.has(n.toLowerCase()); k++) n = n.replace(/\d+$/, '') + k;
    used.add(n.toLowerCase());
    return n;
  },
  fillSecond(t: any) {
    if (!t.clTeam) t.clTeam = { id: t.id + '-academy', name: `${t.name} Academy`, short: `${t.short}.A`, logo: t.logo, color: t.color, made: true };
    $.G.ROLES.filter((role: any) => !t.cl.some((p: any) => p.role === role)).forEach((role: any) => {
      const r = this.rng(`${role}#${t.id}#second`);
      const ca = $.Attributes.caFor(60 + r() * 12, role), pa = ca;
      const p: Dict = {
        id: `made-${t.id}-${role.toLowerCase()}`, made: true, team: t.id, name: this.uniqueName(r, t.league), realName: '', nativeName: '', role,
        nation: this.NATION[t.league][Math.floor(r() * this.NATION[t.league].length)], age: 17 + Math.floor(r() * 5), photo: null,
        contractEnd: `${2026 + Math.floor(r() * 2)}-11-16`, sub: false, level: 'cl',
        ca: this.round(ca), pa: this.round(pa), attributes: $.Attributes.generate(role, ca, pa, r),
      };
      if (p.nation === 'South Korea') p.military = 'none';
      $.Ident.fill(p, { ref: $.Clock.START }); p.age = $.Data.ageOn(p.birthdate, $.Clock.today());   // 가상 생년월일 · 본명 (커리어 시작일 기준으로 고정 — 불러올 때마다 같다)
      p.ovr = $.Attributes.overall(p.attributes, p.role); delete p.pa; this.rate(p, this.q(t.id));
      t.cl.push(p);
    });
  },

  // 테스트 합격자 → 아카데미 연습생 (생성 선수)
  addGen(acc: any, level: any) {
    const id = 'gen-' + String(acc.id).toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const today = $.Clock.today();
    this.gen()[id] = {
      id, gen: true, name: acc.name, role: acc.role, age: acc.age, nation: 'South Korea', photo: null,
      ca: acc.ca ?? 7, pa: acc.pa ?? 9, ca0: acc.ca0 ?? acc.ca ?? 7, evalCa: acc.ca ?? 7,
      attributes: acc.attrs || $.Attributes.create(acc.role), grade: acc.grade || '',
      joined: acc.date || today, contractEnd: $.Store.addDays(today, 730), military: 'none', org: $.App.state.teamId,
    };
    $.Ident.fill(this.gen()[id], { ref: acc.date || today, age: acc.age });   // 입단일에 그 나이가 되는 가상 생년월일 · 본명 (예전에는 나이가 입단 나이에서 멈춰 있었다)
    this.gen()[id].ovr = $.Attributes.overall(this.gen()[id].attributes, acc.role);
    this.moves()[id] = level;
    return id;
  },

  // 아카데미 기본 명단: 감독을 맡은 팀마다 처음 한 번 만든다 (포지션별 1명 + 1명, 16~19세, OVR 44~60).
  // 잠재력은 아카데미 수준을 따른다 (T1이면 '대박' 유망주가 나올 확률이 가장 높다)
  // 유스 한 명 만들기: 나이 · OVR 범위 안에서, 잠재력은 그 팀 아카데미 수준을 따른다
  youth(t: any, key: any, ages: any = [16, 19], ovr: any = [44, 60], role: any) {
    const r = this.rng(`ac#${t.id}#${key}#${$.App.state.seed || ''}`), q = this.q(t.id);
    role ||= $.G.ROLES[Math.floor(r() * 5)];
    const age = ages[0] + Math.floor(r() * (ages[1] - ages[0] + 1)), ca = $.Attributes.caFor(ovr[0] + r() * (ovr[1] - ovr[0]), role), id = `gen-ac-${t.id}-${key}-${Math.floor(r() * 1e6)}`;
    const g: Dict = { id, gen: true, org: t.id, name: this.uniqueName(r, t.league), role, age, age0: age, nation: this.NATION[t.league || 'LCK'][0], photo: null,
      attributes: $.Attributes.generate(role, ca, ca, r), grade: '', joined: $.Clock.today(), contractEnd: $.Store.addDays($.Clock.today(), 730), military: 'none' };
    $.Ident.fill(g, { ref: $.Clock.today(), age });   // 가상 생년월일 · 본명
    g.ovr = $.Attributes.overall(g.attributes, role); this.rate(g, q); g.ca0 = g.ca; g.evalCa = g.ca;
    this.gen()[id] = g; if (t.id === $.App.state.teamId) this.moves()[id] = 'academy';
    return g;
  },
  // 아카데미 기본 명단: 팀마다 처음 한 번 (포지션별 1명 + 1명, 16~19세, OVR 44~60). 우리 팀이 아니어도 LCK 팀은 모두 (다른 팀 유망주를 데려올 수 있게)
  seedAcademy(t: any) {
    const seeded = ($.App.state.acSeed ||= {});
    if (!t || seeded[t.id] || Object.values(this.gen()).some((g: any) => g.org === t.id)) { if (t) seeded[t.id] = true; return; }
    seeded[t.id] = true;
    [...$.G.ROLES, $.G.ROLES[Math.floor($.G.rand(t.id, 'acx') * 5)]].forEach((role: any, i: any) => this.youth(t, 's' + i, [16, 19], [44, 60], role));
  },
  ACADEMY_MAX: 8,
  // 유스 입단 · 정리 (1월 10일 · 7월 10일): 팀마다 새 유스 1~2명(16~17세), 크지 않는 선수 · 나이 찬 선수는 내보낸다
  intake(today: any) {
    if (!['01-10', '07-10'].includes(today.slice(5))) return;
    const me = this.team(), G2 = this.gen();
    $.App.db.teams.filter((t: any) => t.league === 'LCK' || t.id === $.App.state.teamId).forEach((t: any) => {
      this.seedAcademy(t);
      const mine = t.id === $.App.state.teamId, list = () => Object.values(G2).filter((g: any) => g.org === t.id && (mine ? (this.moves()[g.id] || 'academy') === 'academy' : !g.pro));   // 다른 팀: 1군 · 2군에 올라간 생성 선수는 아카데미 정리 대상이 아니다 (예전에는 사 간 유망주가 정리되며 게임에서 사라졌다)
      const n = 1 + ($.G.rand(t.id + today, 'yn') < .35 + this.q(t.id) / 400 + ($.Coach.has(t, 'scout-eye') ? .3 : 0) ? 1 : 0);   // 유망주 감별사: 유스가 더 자주    // 수준 높은 아카데미는 2명 들어올 때가 많다
      const added = Array.from({ length: n }, (_: any, i: any) => this.youth(t, today + i, [16, 17], [40, 55]));
      // 정리: 20세 이상인데 OVR 60 미만 · 18세 이상인데 성장이 멈췄고 OVR 58 미만 · 계약 만료(OVR 62 미만) · 정원(8명) 초과는 잠재력 낮은 순
      const out: any[] = [];
      list().forEach((g: any) => {
        const stall = g.pa - g.ca < .3, exp = g.contractEnd && g.contractEnd < today;
        if ((g.age >= 20 && g.ovr < 60) || (g.age >= 18 && stall && g.ovr < 58) || (exp && g.ovr < 62) || (!mine && g.age >= 21)) out.push(g);
        else if (exp) this.extend(g, today);
      });
      out.forEach((g: any) => this.drop(g));
      const rest = list().sort((a: any, b: any) => a.pa - b.pa); while (rest.length > this.ACADEMY_MAX) this.drop(rest.shift(), out);
      if (mine) $.Inbox.push({ from: { name: `${this.coach()} 코치`, role: 'coach' }, subject: `아카데미 유스 입단 · 정리 (${+today.slice(5, 7)}월)`, link: 'roster-academy',
        body: `새로 들어온 유스:\n${added.map((g: any) => `■ ${g.name} (${$.G.ROLE_KO[g.role]} · ${g.age}세) 현재 ${$.Attributes.starText(g.ca)} · 잠재력 ${$.Attributes.starText(g.pa)}`).join('\n')}`
          + (out.length ? `\n\n내보낸 선수:\n${out.map((g: any) => `■ ${g.name} (${$.G.ROLE_KO[g.role]} · ${g.age}세 · OVR ${g.ovr}) — ${g.age >= 20 && g.ovr < 60 ? '나이에 비해 기량이 부족합니다' : g.pa - g.ca < .3 ? '성장이 멈췄습니다' : '계약 만료'}`).join('\n')}` : '') });
    });
    this.apply();
  },
  // 아카데미 자동 충원 (0.3.16): 포지션이 빈 아카데미에 그 포지션 유스를 새로 뽑는다 (매주 월요일 · 1월 · 7월 정리 직후, 정원 8명 안)
  //   예전에는 처음 6명 + 반년마다 1~2명뿐이라, 2군 자동 충원 · 콜업 · 방출 · 정리로 아카데미가 점점 비었다 (베타 제보)
  //   우리 팀과 LCK 팀 모두 같은 규칙. 우리 팀은 메시지로 알린다
  fillAcademy(today: any, force: any) {
    if (!force && $.Fmt.daysBetween('2026-11-16', today) % 7 !== 0) return;   // 2026-11-16 = 월요일
    const G2 = this.gen(), my = $.App.state.teamId;
    $.App.db.teams.filter((t: any) => t.league === 'LCK' || (t.id === my && !$.App.state.unemployed)).forEach((t: any) => {
      const mine = t.id === my, list = Object.values(G2).filter((g: any) => g.org === t.id && (mine ? (this.moves()[g.id] || 'academy') === 'academy' : !g.pro));
      const miss = $.G.ROLES.filter((r: any) => !list.some((g: any) => g.role === r)).slice(0, Math.max(0, this.ACADEMY_MAX - list.length));
      if (!miss.length) return;
      const added = miss.map((role: any) => this.youth(t, `af-${today}-${role}`, [16, 18], [42, 56], role));
      if (mine) $.Inbox.push({ from: { name: `${this.coach()} 코치`, role: 'coach' }, subject: `아카데미 충원 — ${added.map((g: any) => $.G.ROLE_KO[g.role]).join(' · ')}`, link: 'roster-academy',
        body: `아카데미에 비어 있던 포지션을 채우려고 유스를 새로 뽑았습니다.\n\n${added.map((g: any) => `■ ${g.name} (${$.G.ROLE_KO[g.role]} · ${g.age}세) 현재 ${$.Attributes.starText(g.ca)} · 잠재력 ${$.Attributes.starText(g.pa)}`).join('\n')}` });
    });
    this.apply();
  },
  // 방출 · 계약 해지 때 사라지는 생성 선수: OVR 55 이하 (0.4.0 — 예전에는 아카데미 소속이면 OVR과 상관없이 사라지고, 1군 · 2군이면 OVR 40대도 FA 명단에 쌓였다)
  GONE_OVR: 55,
  relCost(p: any) { return typeof $.Mutual !== 'undefined' ? $.Mutual.left(p) : 0; },   // 방출 비용: 남은 연봉 전액 (억)
  vanish(p: any) { return !!(p && p.gen && (p.ovr || 0) <= this.GONE_OVR); },
  // 생성 선수 계약 1년 연장: 계약 장부에 기록이 있으면 장부도 같이 (0.4.2: 생성 선수 기록만 고쳐 장부의 옛 만료일이 그대로 보였다)
  extend(g: any, today: any) {
    const r = $.Contract.rec(g.id); let end = $.Store.addDays(today, 365);
    g.contractEnd = end; if (r) $.Contract.put(g.id, { ...r, end }, 'auto', true);
  },
  // 아카데미 계약 만료 (매일): 예전에는 유스 입단일(1/10 · 7/10)에만 처리해, 11월에 끝난 계약이 두 달 넘게 '계약 만료'로 남았다
  //   다른 팀: OVR 62 미만이면 내보내고 나머지는 1년 연장 · 우리 팀: 1년 연장 (내보낼 선수는 아카데미 화면에서 방출)
  academyExpire(today: any) {
    const my = $.App.state.teamId, mine: any[] = [], out: any[] = []; let n = 0;
    Object.values(this.gen()).forEach((g: any) => {
      const t = g.org && $.App.db.teams.find((x: any) => x.id === g.org); if (!t) return;
      const me = t.id === my; if (me ? (this.moves()[g.id] || 'academy') !== 'academy' : g.pro) return;
      const end = ($.Contract.rec(g.id) || {}).end || g.contractEnd; if (!end || end >= today) return;
      if (!me && (g.ovr || 0) < 62) { this.drop(g, out); return; }
      this.extend(g, today); n++; if (me) mine.push(g.name);
    });
    if (out.length || n) this.apply();   // 로스터의 선수 사본에도 새 만료일을 반영
    if (mine.length) $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `아카데미 계약 1년 연장 (${mine.length}명)`, link: 'roster-academy', body: `계약이 끝난 아카데미 선수 ${mine.join(', ')}의 계약을 1년 연장했습니다.\n\n내보낼 선수는 아카데미 화면에서 방출할 수 있습니다.` });
  },
  drop(g: any, out: any) { delete this.gen()[g.id]; delete this.moves()[g.id]; if (out) out.push(g); },
  // 생일이 지나면 나이를 올린다 (생성 선수는 입단일 기준 1년마다)
  //   예전 저장의 생성 선수(생년월일 없음)는 입단일에 입단 나이였던 것으로 보고 생년월일을 만든다 — 테스트 합격자는 age0가 없어 나이가 멈춰 있었다 (베타 제보: 2027년에 16세로 뽑은 선수가 2031년에도 16세)
  ageGen(today: any) {
    Object.values(this.gen()).forEach((g: any) => {
      if (!g.birthdate) $.Ident.fill(g, { ref: g.joined || today, age: g.age0 ?? g.age ?? 17 });
      else if (!g.realName && !g.nativeName) $.Ident.fill(g);
      const a = $.Data.ageOn(g.birthdate, today); if (a !== g.age) g.age = a;
    });
  },

  // 다른 팀 아카데미 유망주 영입: 육성 보상금을 내고 데려온다.
  //   보상금 = 잠재력 · 그 팀 아카데미 수준 · 나이로 정한다. 최고 수준 아카데미(80 이상)의 '핵심 유망주'(예상 최고 OVR 85+)는 팔지 않는다.
  //   선수 본인도 옮기고 싶어야 한다: 우리 팀 명성 · 아카데미 수준이 지금 팀보다 많이 낮으면 거절한다
  poachInfo(g: any) {
    const from = $.App.db.teams.find((t: any) => t.id === g.org), me = this.team(), top = this.toOvr(g.pa, g.role), q = this.q(g.org);
    const fee = $.Contract.r1(Math.max(.1, (.15 + Math.max(0, top - 60) * .045) * (q / 60) * ((g.age || 17) <= 17 ? 1.2 : 1)));
    const locked = q >= 80 && top >= 85;
    const want = ((me.rep || 2) - (from.rep || 2)) * .12 + (this.q(me.id) - q) / 120 + ($.G.rand(g.id + me.id, 'pc') - .5) * .5;
    return { from, fee, locked, willing: want > -.2, top };
  },
  poach(gid: any) {
    const g = this.gen()[gid]; if (!g || g.org === $.App.state.teamId) return;
    const me = this.team(), I = this.poachInfo(g);
    if ($.App.state.unemployed) return $.UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다.', 3000);
    $.UI.modal({ title: `${g.name} 영입 제안 (${I.from.short} 아카데미)`, body: `<p>${$.UI.esc(I.from.name)} 아카데미의 ${$.G.ROLE_KO[g.role]} ${$.UI.esc(g.name)}(${g.age}세)를 데려옵니다.</p>
      <dl class="cr-dl"><dt>스카우트 평가</dt><dd>현재 ${$.UI.stars($.Attributes.stars(g.ca))} · 잠재력 ${$.UI.stars($.Attributes.stars(g.pa))} (최고 OVR ${this.potRange(g, true)})</dd>
      <dt>육성 보상금</dt><dd>${$.Player.money(I.fee)} 원</dd></dl>
      ${I.locked ? `<p class="cr-dim">${$.UI.esc(I.from.short)}는 이 선수를 핵심 유망주로 보고 있어 보내지 않을 가능성이 큽니다.</p>` : ''}`,
      actions: [{ label: '취소' }, { label: '제안한다', primary: true, onClick: () => {
        if (I.locked) return $.UI.toast(`${$.Sim.josa(I.from.short, '이', '가')} 거절했습니다. 핵심 유망주라 보낼 생각이 없다고 합니다.`, 3500);
        if (!I.willing) return $.UI.toast(`${$.Sim.josa(g.name, '이', '가')} 지금 아카데미에 남고 싶다며 거절했습니다.`, 3500);
        g.org = me.id; g.joined = $.Clock.today(); g.contractEnd = $.Store.addDays($.Clock.today(), 730); this.moves()[g.id] = 'academy';
        $.World.ledger().push({ date: $.Clock.today(), label: `${g.name} 육성 보상금`, amount: -Math.round(I.fee * 1e8) });
        $.Market.post(`[유스] ${g.name}, ${I.from.short} 아카데미에서 ${me.short}로`, `${$.Sim.josa(me.name, '이', '가')} ${I.from.name} 아카데미의 ${$.G.ROLE_KO[g.role]} 유망주 ${$.Sim.josa(g.name, '을', '를')} 육성 보상금을 내고 데려왔습니다.`);
        this.apply(); $.UI.toast(`${g.name} 영입 — 아카데미에 합류했습니다`, 3000); $.Router.go($.Router.current());
      } }] });
  },

  // 옛 저장(챌린저스 = 테스트 합격자 배열)을 아카데미 생성 선수로 옮긴다
  migrate() {
    if (!Array.isArray($.App.state.academy)) return;
    $.App.state.academy.forEach((a: any) => this.addGen({ ...a, attrs: a.attrs }, 'academy'));
    delete $.App.state.academy;
  },

  // 데이터 원본 + 저장된 이동 기록으로 내 팀의 1군·2군·아카데미를 다시 짠다
  applyBase() {
    if (!$.App.db) return;
    $.App.db.teams.forEach((t: any) => {
      t._base ||= { players: [...t.players], cl: [...(t.cl || [])] };
      t.players = [...t._base.players]; t.cl = [...t._base.cl]; t.academy = [];
      t.players.forEach((p: any) => { p.level = 'first'; }); t.cl.forEach((p: any) => { p.level = 'cl'; });
    });
    $.Contract.applyWorld();
    // 다른 팀은 포지션별로 가치가 높은 선수가 주전
    $.App.db.teams.filter((t: any) => t.id !== $.App.state.teamId).forEach((t: any) => { t.players.sort((a: any, b: any) => ((b.ovr || 0) - (a.ovr || 0)) || ($.Contract.score(b, t) - $.Contract.score(a, t))); $.MOCK.markSubs(t.players); });   // 실력(OVR)순 — 예전에는 가치 점수(후보면 -12)로 정해 한 번 후보가 되면 OVR 92가 84에게 계속 밀렸다
    // 모든 팀 선수: 현재 기량은 능력치에서, 잠재력은 없으면 나이 · 아카데미 수준으로 (1군 선수는 보통 수준 50)
    { const dev = this.dev(), use = (p: any) => { if (dev[p.id] && !p.gen && !p.fz && !(typeof $.Fantasy !== 'undefined' && $.Fantasy.on())) {   // 판타지: 예전에 쌓인 성장 기록도 쓰지 않는다 (초기 OVR)
 Object.assign(p, dev[p.id]); if (p.attributes && p.role !== 'COACH') p.ovr = $.Attributes.overall(p.attributes, p.role); } };
      $.App.db.teams.forEach((x: any) => [...x.players, ...(x.cl || [])].forEach(use)); (($.App.db.free || {}).players || []).forEach(use); }   // 성장 · 노쇠 기록 (모든 팀 + FA). 예전에는 FA에 빠져 불러온 뒤 FA 목록에 처음 능력치가 보이다가 영입하면 자란 능력치로 튀었고, OVR도 다시 계산하지 않았다
    $.App.db.teams.forEach((x: any) => { x.players.forEach((p: any) => this.rate(p)); (x.cl || []).forEach((p: any) => this.rate(p, this.q(x.id))); });
    (($.App.db.free || {}).players || []).forEach((p: any) => this.rate(p));   // FA도
    const t = this.team(); if (!t) return;
    this.migrate(); this.ageGen($.Clock.today());   // 예전 저장의 생성 선수에게도 생년월일 · 본명을 붙이고 나이를 오늘 기준으로
    Object.values(this.gen()).forEach((g: any) => { g.org ||= t.id; });           // 예전 저장의 연습생은 지금 팀 소속
    this.seedAcademy(t);
    // 다른 LCK 팀 아카데미 (생성 유스): 화면 · 영입 제안용
    $.App.db.teams.filter((x: any) => x !== t && x.league === 'LCK').forEach((x: any) => { this.seedAcademy(x); x.academy = Object.values(this.gen()).filter((g: any) => g.org === x.id && !g.pro); x.academy.forEach((g: any) => { g.level = 'academy'; }); });
    const dev = this.dev();
    const all = [...t.players.map((p: any) => [p, 'first']), ...t.cl.map((p: any) => [p, 'cl']), ...Object.values(this.gen()).filter((g: any) => g.org === t.id).map((p: any) => [p, 'academy'])];
    t.players = []; t.cl = []; t.academy = [];
    all.forEach(([p, def]: any) => {
      const lv = this.moves()[p.id] || def;
      if (lv === 'out') return;
      if (dev[p.id]) Object.assign(p, dev[p.id]);
      if (p.attributes && p.role !== 'COACH') { p.attributes = $.Attributes.fix(p.attributes, p.role); p.ovr = $.Attributes.overall(p.attributes, p.role); this.rate(p, this.q(t.id)); } // 예전 세이브 능력치 → 새 구성 · 현재 기량 다시 읽기
      const sp = this.sp(p); if (sp && p.attributes) { if ((p.ovr || 0) < sp[0]) this.scaleTo(p, sp[0]); p.pa = Math.max(p.ca || 0, this.round($.Attributes.caFor(sp[1], p.role))); this.rate(p); }   // 지정한 최고치로 맞춘다 (낮으면 올리고 높으면 내린다)
      p.level = lv;
      (({ first: t.players, cl: t.cl, academy: t.academy }) as Dict)[lv].push(p);
    });
    if ($.App.state.attrV2 && !$.App.state.starters) { const s0 = $.App.state.starters = {}; $.G.ROLES.forEach((r: any) => { const L = t.players.filter((p: any) => p.role === r); if (L.length > 1) (s0 as Dict)[r] = L.reduce((a: any, b: any) => ((b.ovr || 0) > (a.ovr || 0) ? b : a)).id; }); }   // 1.1.0 새 커리어 첫 진입: 포지션별 OVR 1위를 주전으로 (데이터 순서 때문에 인스파가 아르마오 뒤 후보로 시작하던 문제)
    const st = $.App.state.starters || {};                                    // 감독이 정한 주전
    t.players.sort((a: any, b: any) => ((st[b.role] === b.id) as any) - ((st[a.role] === a.id) as any));
    $.MOCK.markSubs(t.players);
    if (typeof $.Traits !== 'undefined') $.Traits.cache = null;
  },

  // 이동: 1군 ↔ 챌린저스 ↔ 아카데미, 방출
  move(pid: any, lv: any) {
    if ($.App.state.unemployed) { $.UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다. 커리어 › 다른 팀 보기에서 새 팀을 구하세요.', 3500); return false; }
    const t = this.team();
    if (lv === 'cl' && t.cl.length >= this.CL_MAX) { $.UI.toast(`챌린저스 정원(${this.CL_MAX}명)이 찼습니다`); return false; }
    const p = [...t.players, ...t.cl, ...t.academy].find((x: any) => x.id === pid);
    if (!p) return false;
    if (lv === 'out' && (p.level || 'first') === 'first' && !t.players.some((x: any) => x !== p && x.role === p.role) && !t.cl.some((x: any) => x.role === p.role)) { $.UI.toast(`${$.G.ROLE_KO[p.role] || p.role} 자리를 맡을 선수가 없어집니다. 대신할 선수를 먼저 구하세요`, 3500); return false; }
    const pay = lv === 'out' ? this.relCost(p) : 0;   // 방출 = 구단이 일방적으로 계약을 끝낸다 → 남은 연봉 전액 지급 (0.4.0 · 상호 해지는 선수 동의가 필요한 대신 정산을 줄일 수 있다)
    if (pay > 0) $.World.ledger().push({ date: $.Clock.today(), label: `${p.name} 방출 (남은 연봉 지급)`, amount: -Math.round(pay * 1e8) });
    if (lv === 'out' && this.vanish(p)) { delete this.gen()[pid]; delete this.moves()[pid]; this.apply(); }   // OVR 55 이하 생성 선수는 방출하면 사라진다 (0.4.0). 그보다 나은 생성 선수는 소속(1군 · 2군 · 아카데미)과 상관없이 실명 선수처럼 FA로 (js/genmove.js)
    else if (lv === 'out') { $.Contract.release(pid); $.Market.post(`[오피셜] ${t.short}, ${p.name} 방출`, `${$.Sim.josa(t.name, '이', '가')} ${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '과', '와')} 계약을 해지했습니다.${pay >= .1 ? ` 남은 연봉(${$.Player.money(pay)})은 모두 지급합니다.` : ''} ${$.Sim.josa(p.name, '은', '는')} FA 시장에 나옵니다.`, pid, 1); } // 실명 선수 방출 → FA 시장으로
    else { this.moves()[pid] = lv; this.apply(); }
    $.UI.toast(lv === 'out' ? `${p.name} 선수를 방출했습니다${pay >= .1 ? ` (남은 연봉 ${$.Player.money(pay)} 지급)` : ''}` : `${p.name} → ${this.LV[lv]}`);
    return true;
  },
  confirmRelease(p: any, done: any) {
    const pay = this.relCost(p), first = (p.level || 'first') === 'first';
    $.UI.modal({ title: '방출', body: `<p><b>${$.UI.esc(p.name)}</b> 선수와의 계약을 구단이 일방적으로 끝냅니다. 되돌릴 수 없습니다.</p>
      <p>남은 연봉 <b>${pay >= .1 ? '약 ' + $.Player.money(pay) + ' 원' : '거의 없음'}</b>을 모두 지급합니다.</p>
      <p class="muted">${this.vanish(p) ? `OVR ${this.GONE_OVR} 이하 선수라 방출하면 명단에서 사라집니다.` : 'FA 시장에 나가 다른 팀과 계약할 수 있습니다.'}${pay >= .1 ? ' 정산을 줄이고 싶다면 선수 프로필의 <b>상호 해지</b>로 동의를 구해 보세요.' : ''}</p>`,
      actions: [{ label: '취소' }, { label: first && pay >= .1 ? `방출 (${$.Player.money(pay)} 지급)` : '방출', primary: true, onClick: () => { if (this.move(p.id, 'out')) done && done(); } }] });
  },
  // 프로필·목록에서 쓰는 이동 버튼 (data-mv)
  buttons(p: any) {
    const lv = p.level || 'first', b = (to: any, l: any, cls: any = 'btn-ghost') => `<button class="${cls} btn-sm" data-mv="${to}">${l}</button>`;
    if (lv === 'first') return (p.sub ? b('starter', '주전으로', 'btn-primary') : '') + b('cl', '챌린저스로') + b('out', '방출');
    if (lv === 'cl') return b('first', '1군 콜업', 'btn-primary') + b('academy', '아카데미로') + b('out', '방출');
    return b('cl', '챌린저스 콜업', 'btn-primary') + b('out', '방출');
  },
  bind(box: any, done: any) {
    $.$$('[data-mv]', box).forEach((btn: any) => btn.onclick = (e: any) => {
      e.stopPropagation();
      const t = this.team(), p = [...t.players, ...t.cl, ...t.academy].find((x: any) => x.id === btn.closest('[data-pid]').dataset.pid);
      if (!p) return;
      if (btn.dataset.mv === 'starter') { ($.App.state.starters ||= {})[p.role] = p.id; this.apply(); $.UI.toast(`${p.name} → ${$.G.ROLE_KO[p.role]} 주전`); done && done(); }
      else if (btn.dataset.mv === 'out') this.confirmRelease(p, done); else if (this.move(p.id, btn.dataset.mv)) done && done();
    });
  },

  // 코치가 보는 최고 OVR: 실제 잠재력 ±3 (코치 눈이 완벽하지 않다)
  // 우리 코치는 ±3 안팎(폭 5), 다른 팀 선수는 스카우트 추정이라 폭이 넓다(10). FM처럼 정확한 잠재력 숫자는 보여 주지 않는다
  potRange(p: any, wide: any) {
    if (p.pa == null) return '-';
    const v = Math.min(99, this.toOvr(p.pa, p.role)), w = wide ? 10 : $.Coach.has($.Coach.teamOf(p), 'scout-eye') ? 2 : 5, lo = Math.max(p.ovr || 0, v - Math.round(w * .6) - Math.round($.G.rand(p.id, 'pe')));   // 실제 최고치를 가운데쯤 감싼다 (예전엔 위로 치우쳐 최고치보다 3~4 높게 보였다)
    return lo >= 99 ? '99' : `${lo}~${Math.min(99, lo + w)}`;
  },
  stars(p: any) { return p.ca != null ? `${$.UI.stars($.Attributes.stars(p.ca))}` : '-'; },
  pot(p: any) { return p.pa != null ? `<span class="sq-pot">${$.UI.stars($.Attributes.stars(p.pa))}<small>최고 ${this.potRange(p)}</small></span>` : '-'; },
  coach() { const t = this.team(); return ((t.clStaff || [])[0] || (t.staff || [])[1] || {}).name || '2군'; },

  // 포지션별 가장 잘하는 1명씩 → 평균 현재 기량 (빈 자리는 6)
  lineup(list: any) { return $.G.ROLES.map((r: any) => list.filter((p: any) => p.role === r).sort((a: any, b: any) => (b.ca || 0) - (a.ca || 0))[0] || null); },
  strength(list: any) { return this.lineup(list).reduce((s: any, p: any) => s + (p ? p.ca || 9 : 6), 0) / 5; },

  // ---------- 챌린저스 리그 (LCK CL): 1~8월 매주 수요일 한 라운드 ----------
  clTeams() { return $.App.db.teams.filter((t: any) => t.clTeam && t.league === 'LCK'); },
  clWindow(y: any) { return [`${y}-01-20`, `${y}-08-26`]; },
  clTable(y: any) {
    let tb = $.App.state.clTable;
    if (!tb || tb.season !== y) tb = $.App.state.clTable = { season: y, rows: {}, log: [] };
    this.clTeams().forEach((t: any) => { tb.rows[t.id] ||= { w: 0, l: 0, sw: 0, sl: 0 }; });
    return tb;
  },
  // 원형 대진: 라운드 k의 짝
  pairs(ids: any, k: any) {
    const a = [...ids]; if (a.length % 2) a.push(null);
    const n = a.length, fixed = a[0], rest = a.slice(1), s = k % (n - 1);
    const rot = [...rest.slice(rest.length - s), ...rest.slice(0, rest.length - s)];
    const line = [fixed, ...rot];
    return Array.from({ length: n / 2 }, (_: any, i: any) => [line[i], line[n - 1 - i]]).filter(([x, y]: any) => x && y);
  },
  bo3(sa: any, sb: any, key: any) {
    const p = 1 / (1 + Math.exp(-(sa - sb) * .55));
    let a = 0, b = 0, i = 0;
    while (a < 2 && b < 2) ($.G.rand(key, 's' + i++) < p ? a++ : b++);
    return [a, b];
  },
  clDay(today: any) {
    const y = +today.slice(0, 4), [s, e] = this.clWindow(y);
    if (today < s || today > e || $.Fmt.parse(today).getDay() !== 3) return;
    const teams = this.clTeams(); if (teams.length < 2) return;
    const tb = this.clTable(y), k = Math.floor($.Fmt.daysBetween(s, today) / 7);
    this.pairs(teams.map((t: any) => t.id), k).forEach(([x, z]: any) => {
      const tx = teams.find((t: any) => t.id === x), tz = teams.find((t: any) => t.id === z);
      const sx = this.strength(tx.cl) + ($.G.rand(today + x, 'f') - .5) * 1.5, sz = this.strength(tz.cl) + ($.G.rand(today + z, 'f') - .5) * 1.5;
      const [a, b] = this.bo3(sx, sz, $.App.state.seed + today + x + z);
      const rx = tb.rows[x], rz = tb.rows[z];
      rx.sw += a; rx.sl += b; rz.sw += b; rz.sl += a;
      (a > b ? (rx.w++, rz.l++) : (rz.w++, rx.l++));
      tb.log.push({ d: today, a: x, b: z, sa: a, sb: b });
      if (x === $.App.state.teamId || z === $.App.state.teamId) this.clReport(today, tx, tz, a, b);
    });
    if (tb.log.length > 200) tb.log.splice(0, tb.log.length - 200);
  },
  clReport(today: any, tx: any, tz: any, a: any, b: any) {
    const me = this.team(), mine = tx.id === me.id, [ma, mb] = mine ? [a, b] : [b, a], opp = mine ? tz : tx;
    const ln = this.lineup(me.cl).filter(Boolean);
    ln.forEach((p: any) => this.grow(p, 'cl', .004)); // 실전 경험 보너스
    { const L = ($.App.state.clp ||= {}); ln.forEach((p: any) => { L[p.id] = today; }); }   // 2군 공식전 출전 기록 (상호 해지 요청 판단: js/mutual.js played)
    const mvp = ln.sort((x: any, y: any) => (y.ca || 0) + $.G.rand(today + y.id, 'mvp') * 3 - (x.ca || 0) - $.G.rand(today + x.id, 'mvp') * 3)[0];
    const row = this.clTable(+today.slice(0, 4)), rank = this.standings(row).findIndex((r: any) => r.id === me.id) + 1;
    $.Inbox.push({ from: { name: `${this.coach()} 코치`, role: 'coach' }, subject: `[CL] ${me.clTeam.short} ${ma}:${mb} ${opp.clTeam.short} ${ma > mb ? '승리' : '패배'}`, link: 'roster-challengers',
      body: `챌린저스 리그 경기 결과입니다.\n\n${me.clTeam.name} ${ma} : ${mb} ${opp.clTeam.name}\n출전: ${ln.map((p: any) => p.name).join(', ') || '-'}\n${mvp && ma > mb ? `MVP: ${mvp.name}\n` : ''}\n현재 순위 ${rank}위` });
  },
  standings(tb: any) {
    return Object.entries(tb.rows).map(([id, r]: any) => ({ id, ...r })).sort((x: any, y: any) => y.w - x.w || (y.sw - y.sl) - (x.sw - x.sl));
  },

  // ---------- LCK 밖 2군: 매월 10일 소속 대회 순위만 ----------
  secondDay(today: any) {
    const me = this.team();
    if (!me || me.league === 'LCK' || today.slice(8) !== '10' || today.slice(5, 7) === '12' || me.cl.length < 5) return;
    const ln = this.lineup(me.cl).filter(Boolean);
    const mine = this.strength(me.cl) + ($.G.rand($.App.state.seed + today, 'sec') - .5) * 2;
    const field = Array.from({ length: 9 }, (_: any, i: any) => $.Attributes.caFor(65 + $.G.rand(today + 'sc' + me.id + i, 'f') * 15, 'MID'));
    const place = 1 + field.filter((v: any) => v > mine).length;
    ln.forEach((p: any) => this.grow(p, 'cl', .008));
    { const L = ($.App.state.clp ||= {}); ln.forEach((p: any) => { L[p.id] = today; }); }
    ($.App.state.secResults ||= []).push({ d: today, place });
    const name = me.clTeam.circuit && !/Invitational|Qualifier/.test(me.clTeam.circuit) ? me.clTeam.circuit : '2군 대회';
    $.Inbox.push({ from: { name: `${this.coach()} 코치`, role: 'coach' }, subject: `[2군] ${me.clTeam.short} ${name} ${place}위 (${+today.slice(5, 7)}월)`, link: 'roster-challengers',
      body: `이번 달 2군 성적입니다. ${name}에서 10팀 중 ${place}위를 기록했습니다.

출전: ${ln.map((p: any) => p.name).join(', ')}` });
  },

  // ---------- 아카데미 대회: 매월 20일, 5명 이상이면 참가 ----------
  academyDay(today: any) {
    if (today.slice(8) !== '20' || today.slice(5, 7) === '12') return;
    const me = this.team(), list = me.academy;
    if (list.length < 5) return;
    const ln = this.lineup(list).map((p: any, i: any) => p || list.filter((x: any) => !this.lineup(list).includes(x))[i]).filter(Boolean);
    const mine = ln.reduce((s: any, p: any) => s + (p.ca || 7), 0) / Math.max(1, ln.length) + ($.G.rand($.App.state.seed + today, 'acm') - .5) * 2;
    const field = Array.from({ length: 11 }, (_: any, i: any) => $.Attributes.caFor(47 + $.G.rand(today + 'ac' + i, 'f') * 15, 'MID'));
    const place = 1 + field.filter((v: any) => v > mine).length;
    ln.forEach((p: any) => this.grow(p, 'academy', .01));
    const mvp = [...ln].sort((x: any, y: any) => (y.ca || 0) + $.G.rand(today + y.id, 'm') * 3 - (x.ca || 0) - $.G.rand(today + x.id, 'm') * 3)[0];
    ($.App.state.acResults ||= []).push({ d: today, place });
    $.Inbox.push({ from: { name: `${this.coach()} 코치`, role: 'coach' }, subject: `아카데미 대회 ${place}위 (${+today.slice(5, 7)}월)`, link: 'roster-academy',
      body: `이번 달 아카데미 대회 결과입니다. 12팀 중 ${place}위를 기록했습니다.\n\n출전: ${ln.map((p: any) => p.name).join(', ')}\n팀 내 MVP: ${mvp.name}` });
  },

  // ---------- 성장 ----------
  grow(p: any, lv: any, mult: any = 1) {
    if (p.fz || (typeof $.Fantasy !== 'undefined' && $.Fantasy.on())) return;   // 판타지: 카드도 AI 선수도 자라지 않는다 (초기 OVR 고정 — 2026-12-08)
    if (p.ca == null || p.pa == null || !p.attributes) return;
    const ageMul = (p.age || 20) <= 18 ? 1.25 : (p.age || 20) <= 21 ? 1 : (p.age || 20) <= 24 ? .6 : (p.age || 20) <= 26 ? .3 : 0;
    const d = Math.max(0, p.pa - p.ca) * (mult === 1 ? this.GROW[lv] * (.5 + $.G.rand(p.id + $.Clock.today(), 'grow')) : mult) * ageMul * $.Coach.devMul(p, lv);   // 육성 능력치 · 특성 (js/coaches.js)
    if (d <= 0) return;
    p.ca = Math.min(p.pa, p.ca + d);
    ['physical', 'macro', 'mental', 'role'].forEach((g: any) => Object.keys(p.attributes[g] || {}).forEach((k: any) => {
      p.attributes[g][k] = Math.min(20, p.attributes[g][k] + d * (.4 + $.G.rand(p.id + $.Clock.today() + k, 'ag') * 1.2));
    }));
    p.ovr = $.Attributes.overall(p.attributes, p.role); p.ca = this.round($.Attributes.raw(p.attributes, p.role)); p.pa = Math.max(p.pa, p.ca);
    if (!p.gen) this.dev()[p.id] = { ca: p.ca, pa: p.pa, attributes: p.attributes, evalCa: p.evalCa };   // 잠재력도 저장: 예전에는 빠져 있어 불러올 때마다 (자란 기량 + 남은 성장폭)으로 다시 계산돼 해마다 OVR 99가 쏟아졌다
  },

  // ---------- 실제 선수 성장 · 노쇠 (모든 팀 1군 · 2군) ----------
  //   예전에는 생성 유스만 자라서 실제 유망주(클라우드 등)를 1군 주전으로 1년 써도 그대로였다 (베타 제보)
  //   성장: 잠재력까지 남은 차이 × 하루 비율 × 나이 × 출전(최근 2주 공식전 1.5배 · 평점, 1군 벤치 0.5배, 비시즌은 보통)
  //   노쇠: 27세부터 피지컬 · 라인전 · 반응이 해마다 조금씩 줄고(30세 이후 최대 연 1.2), 운영 능력은 24~31세에 조금씩 는다
  GROW_REAL: { first: .0016, cl: .0013 },
  playMul(p: any, lv: any, today: any) {
    const lp = ($.App.state.lp || {})[p.id], any = $.App.state.lpAny;
    if (!any || $.Fmt.daysBetween(any, today) > 14) return 1;                                   // 비시즌
    if (lp && $.Fmt.daysBetween(lp, today) <= 14) { const r = ($.App.state.ratings || {})[p.id] || [], avg = r.length ? r.reduce((a: any, b: any) => a + b, 0) / r.length : 6.3; return 1.5 * Math.max(.7, Math.min(1.3, 1 + (avg - 6.3) / 2.5)); }
    return lv === 'first' ? .5 : 1;                                                             // 1군 벤치는 느리다 (2군은 2군 경기로)
  },
  ageReal(p: any, age: any) {
    const down = Math.min(1.2, (age - 26) * .3) / 365 * ($.Coach.has($.Coach.teamOf(p), 'veteran-care') ? .6 : 1), up = age <= 31 ? .25 / 365 : 0;
    $.Attributes.AGE_DOWN.forEach((k: any) => { if (p.attributes.physical && k in p.attributes.physical) p.attributes.physical[k] = Math.max(1, p.attributes.physical[k] - down); });
    if (up) $.Attributes.AGE_UP.forEach((k: any) => { if (p.attributes.macro && k in p.attributes.macro) p.attributes.macro[k] = Math.min(20, p.attributes.macro[k] + up); });
    p.ovr = $.Attributes.overall(p.attributes, p.role); p.ca = this.round($.Attributes.raw(p.attributes, p.role));
    this.dev()[p.id] = { ...(this.dev()[p.id] || {}), ca: p.ca, pa: p.pa, attributes: p.attributes };
  },
  growReal(today: any) {
    if (typeof $.Fantasy !== 'undefined' && $.Fantasy.on()) return;   // 판타지: 성장 · 노쇠 없음
    $.App.db.teams.forEach((t: any) => [...t.players.map((p: any) => [p, 'first']), ...(t.cl || []).map((p: any) => [p, 'cl'])].forEach(([p, lv]: any) => {
      if (p.gen || p.fz || p.role === 'COACH' || !p.attributes || p.free) return;
      const age = p.age || 22;
      if (age >= 27) return this.ageReal(p, age);
      this.grow(p, lv, this.GROW_REAL[lv] * (.5 + $.G.rand(p.id + today, 'gr')) * this.playMul(p, lv, today));
    }));
  },

  // ---------- 내부 평가: 3·6·9·12월 1일, 선수별 보고서 ----------
  evalDay(today: any) {
    if (!['03-01', '06-01', '09-01', '12-01'].includes(today.slice(5))) return;
    const me = this.team(), list = [...me.players.filter((p: any) => (p.age || 30) <= 22 && p.pa != null && p.pa - p.ca > .3).map((p: any) => [p, 'first']), ...me.cl.map((p: any) => [p, 'cl']), ...me.academy.map((p: any) => [p, 'academy'])];   // 1군 유망주(22세 이하)도
    if (!list.length) return;
    const lab = Object.assign({}, ...Object.values($.Attributes.groups).map((g: any) => g.keys), $.Attributes.role[''] || {}, ...Object.values($.Attributes.role));
    const rep = list.map(([p, lv]: any) => {
      const vals = ['physical', 'macro', 'mental', 'role'].flatMap((g: any) => Object.entries(p.attributes[g] || {}));
      vals.sort((a: any, b: any) => b[1] - a[1]);
      const up = p.evalCa == null ? null : p.ca - p.evalCa;
      const ov = p.ovr || this.toOvr(p.ca, p.role), left = p.pa - p.ca;
      const opinion = lv === 'academy' ? (ov >= 62 ? '챌린저스 콜업을 추천합니다.' : left < .4 && ov < 55 ? '성장이 멈췄습니다. 방출을 고려해 볼 만합니다.' : '지금처럼 아카데미에서 키우는 게 좋겠습니다.')
        : lv === 'first' ? (left < .4 ? '정점에 가까워졌습니다.' : p.sub ? '벤치에서는 성장이 느립니다. 출전 기회를 주거나 2군에서 뛰게 하는 것도 방법입니다.' : '주전 경험을 쌓으며 꾸준히 크고 있습니다.')
        : (ov >= 78 ? '1군 콜업을 검토해 볼 만합니다.' : left < .4 && ov < 70 ? '더 오르기는 어려워 보입니다. 거취를 고민해야 합니다.' : '챌린저스에서 경험을 더 쌓아야 합니다.');
      p.evalCa = p.ca;
      if (!p.gen) this.dev()[p.id] = { ...(this.dev()[p.id] || {}), evalCa: p.ca };
      return `■ ${p.name} (${this.LV[lv]} · ${$.G.ROLE_KO[p.role]} · ${p.age || '-'}세)\n  현재 기량 ${$.Attributes.starText(p.ca)} (OVR ${ov})  잠재력 ${$.Attributes.starText(p.pa)} (최고 OVR ${this.potRange(p)} 예상)\n  강점: ${lab[vals[0]![0]]}, ${lab[vals[1]![0]]} / 약점: ${lab[vals.at(-1)![0]]}\n  지난 평가 이후: ${up == null ? '첫 평가' : up >= .5 ? '크게 성장' : up >= .15 ? '꾸준히 성장' : '정체'}\n  의견: ${opinion}`;
    });
    $.Inbox.push({ from: { name: `${this.coach()} 코치`, role: 'coach' }, subject: `유망주 내부 평가 보고서 (${+today.slice(5, 7)}월)`, priority: 'todo', link: 'roster-challengers',
      body: `1군 유망주 · 챌린저스 · 아카데미 선수 ${list.length}명의 내부 평가 결과입니다.\n\n${rep.join('\n\n')}` });
  },

  // ---------- 최종: 명단 다시 짜기 ----------
  // 기본 → 계약 장부 첫 정리 (옛 contract.js) → 임대 선수 배치 · 표시용 계약 만료일을 실제 계약에 맞추기 (옛 loan.js). 돌려주는 값 없음 (옛 loan 감싸기와 같게)
  //   그 바깥: 생성 선수 소속 맞추기 앞뒤(옛 genmove.js) → 2군 자동 충원(채웠으면 안쪽을 한 번 더) → 유망주 보호 되살리기(옛 prospect.js) → 판타지 강화 얹기(옛 fantasy.js)
  //   → 넣은 사진 바꿔 끼우기(옛 faces.js — 페이지를 다 읽은 뒤부터)
  apply() {
    const own = !!sqx.genPre;   // 사이에 옛 파일이 있으면(flatSquad 아님) 옛 방식대로 그쪽이 감싼다
    if (own) sqx.genPre();
    Squad.applyIn();
    if (own) { sqx.genPost(); if (sqx.clFill) sqx.clFill(Squad, () => { sqx.genPre(); Squad.applyIn(); sqx.genPost(); }); if (sqx.protFix) try { sqx.protFix(); } catch (e: any) { console.warn('[protFix]', e); } }
    if (flags.fzInject) try { Fantasy.inject(); } catch (e: any) { console.warn('[fantasy]', e); }
    if (sqx.faces) sqx.faces();   // 넣은 사진 바꿔 끼우기 (옛 faces.js, 맨 바깥)
  },
  applyIn() {
    if (flags.life) try { Life.pre(); } catch (e: any) { console.warn('[life]', e); }   // (옛 life.js 앞 처리)
    Squad.applyBase();
    try { if ($.App.state && $.App.state.teamId && $.App.state.cv !== 3) cbook.run(true); } catch (e: any) { console.warn('[cbook]', e); }
    try { Loan.place(); } catch (e: any) { console.warn('[loan]', e); }
    try { const M = $.Contract.st().contracts || {}; $.App.db.teams.forEach((t: any) => [...t.players, ...(t.cl || []), ...(t.academy || [])].forEach((p: any) => { const c = M[p.id]; if (c && c.end && !p.free) p.contractEnd = c.end; })); } catch (e: any) { console.warn('[contract sync]', e); }
    if (flags.life) try { Life.post(); } catch (e: any) { console.warn('[life]', e); }   // (옛 life.js 뒤 처리)
    if (flags.staff) try { if ($.App.db && $.App.state) StaffC.apply(); } catch (e: any) { console.warn('[sx]', e); }   // (옛 staffc.js 뒤 처리)
  },
};

// ---------- 화면: 로스터 > 챌린저스 · 아카데미 ----------
export const SquadView: Dict = {
  row(p: any) {
    return `<tr data-pid="${p.id}" class="sq-click">
      <td><div class="pl-cell">${$.G.face(p)}<div>${$.G.ovr(p)}<b>${$.UI.esc(p.name)}</b>${$.Traits.icons(p.id)}<small class="pl-real">${$.UI.esc(p.nativeName || p.realName || (p.gen ? '아카데미 출신' : ''))}</small></div></div></td>
      <td>${$.G.pos(p.role)}</td><td class="num">${p.age || '-'}</td>
      <td>${Squad.stars(p)}</td><td>${Squad.pot(p)}</td>
      <td>${p.contractEnd ? p.contractEnd.slice(0, 7).replace('-', '.') : '-'}</td>
      <td class="sq-acts">${Squad.buttons(p)}</td></tr>`;
  },
  table(list: any, empty: any) {
    return `<div class="card rs-table-wrap" style="padding:0"><table class="rs-table sqv-table">
      <thead><tr><th>이름</th><th>포지션</th><th class="num">나이</th><th>현재 기량</th><th>잠재력</th><th>계약</th><th></th></tr></thead>
      <tbody>${list.map((p: any) => this.row(p)).join('') || `<tr><td colspan="7" class="ms-none" style="text-align:center;padding:30px">${empty}</td></tr>`}</tbody></table></div>`;
  },
  bind(el: any, again: any) {
    Squad.bind(el, again);
    $.$$('tr.sq-click', el).forEach((tr: any) => tr.onclick = (e: any) => { if (!e.target.closest('button')) $.Player.open(tr.dataset.pid); });
  },

  async cl(el: any) {
    await Promise.all([$.Portal.ready, $.Traits.load()]);
    const t = Squad.team(), ct = t.clTeam;
    const y = +$.Clock.today().slice(0, 4), tb = ct ? Squad.clTable(y) : null;
    const st = tb ? Squad.standings(tb) : [];
    const last = tb ? tb.log.filter((g: any) => g.a === t.id || g.b === t.id).slice(-5).reverse() : [];
    const tn = (id: any) => ($.App.db.teams.find((x: any) => x.id === id) || {}).clTeam || { short: id };
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head">
          <div class="rs-title"><h2>${ct ? `${$.G.team({ ...ct, color: t.color }, 'xs')} ${$.UI.esc(ct.name)}` : '챌린저스'}</h2><span>2군입니다. 경기는 2군 코치가 맡고, 결과와 내부 평가만 보고받습니다.</span>${typeof $.ClAuto !== 'undefined' ? $.ClAuto.btn() : ''}</div>
          <div class="rs-stats"><div><span class="k">인원</span><b>${t.cl.length}/${Squad.CL_MAX}</b></div><div><span class="k">CL 순위</span><b>${ct && st.length && (st[0].w + st[0].l) ? (st.findIndex((r: any) => r.id === t.id) + 1) + '위' : '-'}</b></div><div><span class="k">2군 코치</span><b>${$.UI.esc(Squad.coach())}</b></div></div>
        </div>
        ${t.league !== 'LCK' ? `<div class="card ac-empty"><p class="ms-none">${ct.made ? '실제 2군 데이터가 없어 생성 선수로 꾸린 2군입니다.' : `최근 출전 대회: ${$.UI.esc(ct.circuit || '-')}`} 매월 2군 대회 순위가 메시지로 옵니다.</p>${($.App.state.secResults || []).slice(-6).reverse().map((r: any) => `<div class="sqv-res ${r.place <= 3 ? 'w' : ''}"><span>${r.d.slice(0, 7).replace('-', '.')}</span><b>${r.place}위</b><span>10팀 중</span></div>`).join('')}</div>` : ''}
        ${this.table(t.cl, '챌린저스 선수가 없습니다.')}
        ${typeof $.Loan !== 'undefined' ? $.Loan.card() : ''}
        ${t.league === 'LCK' ? `<div class="sqv-two">
          <div class="card"><div class="card-head"><h3>LCK CL ${y} 순위</h3></div>
            <table class="rs-table"><thead><tr><th class="num">#</th><th>팀</th><th class="num">승</th><th class="num">패</th><th class="num">세트</th></tr></thead><tbody>
            ${st.map((r: any, i: any) => `<tr class="${r.id === t.id ? 'mine' : ''}"><td class="num">${i + 1}</td><td>${$.UI.esc(tn(r.id).name || tn(r.id).short)}</td><td class="num">${r.w}</td><td class="num">${r.l}</td><td class="num">${r.sw - r.sl > 0 ? '+' : ''}${r.sw - r.sl}</td></tr>`).join('')}
            </tbody></table>${st.every((r: any) => !r.w && !r.l) ? `<p class="ms-none" style="padding:10px 14px">시즌은 ${Squad.clWindow(y + ($.Clock.today() > Squad.clWindow(y)[1] ? 1 : 0))[0].replace(/-/g, '.')}에 시작합니다.</p>` : ''}</div>
          <div class="card"><div class="card-head"><h3>최근 경기</h3></div>
            ${last.map((g: any) => { const me = g.a === t.id, a = me ? g.sa : g.sb, b = me ? g.sb : g.sa; return `<div class="sqv-res ${a > b ? 'w' : 'l'}"><span>${g.d.slice(5).replace('-', '.')}</span><b>${a}:${b}</b><span>vs ${$.UI.esc(tn(me ? g.b : g.a).short)}</span></div>`; }).join('') || '<p class="ms-none" style="padding:10px 14px">아직 경기가 없습니다.</p>'}</div>
        </div>` : ''}
      </div>`;
    this.bind(el, () => this.cl(el));
  },

  async academy(el: any) {
    await Promise.all([$.Portal.ready, $.Traits.load()]);
    const t = Squad.team(), res = ($.App.state.acResults || []).slice(-6).reverse();
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head">
          <div class="rs-title"><h2>아카데미</h2><span>연습생입니다. 인원 제한은 없고, 매월 아카데미 대회에 5명 이상이면 참가합니다. 잘하는 선수는 챌린저스로 올리세요.</span></div>
          <div class="rs-stats"><div><span class="k">연습생</span><b>${t.academy.length}명</b></div><div><span class="k">최근 대회</span><b>${res[0] ? res[0].place + '위' : '-'}</b></div></div>
        </div>
        ${this.table(t.academy, '아직 연습생이 없습니다. 훈련 › 솔랭 순위에서 테스트를 제의해 보세요.')}
        ${res.length ? `<div class="card"><div class="card-head"><h3>아카데미 대회</h3></div>${res.map((r: any) => `<div class="sqv-res ${r.place <= 3 ? 'w' : ''}"><span>${r.d.slice(0, 7).replace('-', '.')}</span><b>${r.place}위</b><span>12팀 중</span></div>`).join('')}</div>` : ''}
      </div>`;
    this.bind(el, () => this.academy(el));
  },
};

// squad.js 자리: 매일 처리 · 2군/아카데미 화면
export function install1() {

$.Engine.on((today: any) => {
  const me = Squad.team(); if (!me || $.App.state.unemployed) return;
  me.academy.forEach((p: any) => Squad.grow(p, 'academy'));
  $.App.db.teams.forEach((x: any) => { if (x !== me) (x.academy || []).forEach((p: any) => Squad.grow(p, 'academy')); });   // 다른 팀 유스도 같은 속도로 자란다
  Squad.ageGen(today); try { Squad.academyExpire(today); } catch (e: any) { console.warn('[acx]', e); } Squad.intake(today); Squad.fillAcademy(today, ['01-10', '07-10'].includes(today.slice(5)));
  me.cl.filter((p: any) => p.gen).forEach((p: any) => Squad.grow(p, 'cl'));
  Squad.growReal(today);   // 모든 팀 실제 선수 성장 · 노쇠
  me.players.filter((p: any) => p.gen).forEach((p: any) => Squad.grow(p, 'first'));
  Squad.clDay(today);
  Squad.academyDay(today);
  Squad.secondDay(today);
  Squad.evalDay(today);
});

$.Views['roster-challengers'] = (el: any) => SquadView.cl(el);
$.Views['roster-academy'] = (el: any) => SquadView.academy(el);
}
