// 계약 (3.0.0 7단계): 옛 js/contract.js + contract2.js + genmove.js + prospect.js를 한 모듈로
//   Contract.sign · release · of · clauseText를 파일마다 감싸던 겹을 한 벌로 폈다 (기본 계산은 xxxBase).
//   네 파일이 함께 바꾸던 다른 객체(Squad.apply · Market.free/write · Trade.swap · Transfer.* · Squad.poach…)는
//   아직 그 객체의 모듈이 없어 옛 파일 자리의 installN()에서 그대로 감싼다 (등록 순서 = 결과). 시장 · 선수단 모듈을 옮길 때 그쪽에서 편다
//   확인: node tools/golden/record-career.js 400 --check tools/golden/career-golden.json --next finance,contract
import type { Player, Team, Message } from '../types/game';
import { openProtectedYouth } from '../ui/react';
import type { Dict } from '../engine/types';
import { flags, flatSquad } from './flags';
import type { GameState } from '../types/game';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['App', 'Clock', 'Club', 'Coach', 'Deal', 'Engine', 'Fame', 'Fmt', 'G', 'Inbox', 'LPL', 'Life', 'MOCK', 'Market', 'Mastery', 'Neg', 'Persona', 'Player', 'Roster', 'Router', 'Schedule', 'Sim', 'Squad', 'StaffC', 'Store', 'Trade', 'Traits', 'Transfer', 'UI', 'World'] as const;
export function link(env: Env) { $ = env; flags.contract = true; }

// (옛 contract2 · genmove 공용) 팀에 있는 선수 · 생성 선수 · 우리 팀
// 계약 장부 채우기 (install1에서 만든다)
export const cbook: { run: any } = { run: null };
// 옛 genmove.js · prospect.js의 Squad.apply 감싸기 — 선수단 모듈이 있으면 그쪽 apply에서 한 벌로 부른다
export const sqx: { genPre: any; genPost: any; clFill: any; protFix: any; faces: any } = { genPre: null, genPost: null, clFill: null, protFix: null, faces: null };   // faces: 옛 faces.js (shell 모듈이 넣는다)
const teamOf = (pid: any) => { const h = $.Player.find(pid); return h && !h.p.free ? h : null; };
const gen = () => $.Squad.gen(), my = () => $.App.state.teamId;

export const Contract: Dict = {
  stars: {},                                   // custom.json stars: 선수별 가치 점수 직접 지정
  LG: { LCK: 1, LPL: 1.15, LEC: .55, LCS: .65 },  // 2군·최저 연봉 리그 배율
  CURVE: { LCK: [.7, 14], LPL: [.85, 14], LEC: [1.2, 16], LCS: [1.5, 16] }, // 1군 연봉 곡선: a·e^((점수-45)/k). 해외는 스타와 평균 차이가 작다
  MIN: { first: .6, cl: .2, academy: .1 },     // 최저 연봉 (LCK 1군 6천만 원 기준)
  OPT: { player: '선수 옵션', team: '구단 옵션' },
  PROMISE: { starter: '주전 보장', rotation: '로테이션', none: '약속 없음' },
  BONUS: { league: '리그 우승', intl: '국제대회 진출', worlds: '월즈 우승' },

  st() { const m = ($.App.state.market ||= {} as GameState['market']); m.contracts ||= {}; m.moves ||= {}; m.neg ||= {}; return m; },
  r1: (v: any) => Math.round(v * 10) / 10,
  endDay(t: any) { return t && t.league === 'LPL' ? '11-17' : '11-16'; },
  // 계약 기간 계산 기준일: 9월 이후(오프시즌) 계약은 올해 만료일부터, 시즌 중 계약은 작년 만료일부터 센다 → 1년 계약 = 다음 만료일까지
  seasonEnd(t: any) { const e = `${$.Clock.year()}-${this.endDay(t)}`; return +$.Clock.today().slice(5, 7) >= 9 ? e : this.addYears(e, -1); },
  // 재계약 기준점 (0.3.11): 이번 시즌 끝(그해 11월 16일)부터 N년. 9월 전 재계약도 이번 시즌 끝부터 센다
  //   (예전에는 지난 시즌 끝부터 세어 3월에 1년 재계약을 하면 만료일이 그대로였다). 남은 계약 끝에 덧붙이지는 않는다 (2035년 문제)
  renewEnd(t: any, years: any, cur: any) { const e = this.addYears(`${$.Clock.year()}-${this.endDay(t)}`, years); return cur && cur > e ? cur : e; },
  addYears(ymd: any, n: any) { return `${+ymd.slice(0, 4) + n}${ymd.slice(4)}`; },
  // 실제로 만료 처리하는 날의 기준: 가을(10월 이후) 만료 계약은 그 해 월즈 결승이 끝날 때까지 유지된다 (결승 다음 날 처리).
  //   경기 일정은 요일을 맞추느라 해마다 밀려 결승이 11/12~11/18인데, 만료일은 매년 같은 날짜라 결승 전에 선수가 FA로 풀렸다 (베타 제보: 2030 월즈 결승 당일 로스터 공중분해)
  due(end: any) { if (!end || end.slice(5) < '10-01' || typeof $.Schedule === 'undefined' || !$.Schedule.worldsEnd) return end; const w = $.Schedule.worldsEnd(+end.slice(0, 4)); return w > end ? w : end; },

  // ---------- 가치 ----------
  // 0~100 점수. 1군 주전 평균 60~70, 리그 정상급 85+, 페이커급 95+
  score(p: any, t: any) {
    if (p._sc != null) return p._sc;
    let s: any;
    if (this.stars[p.id]) s = this.stars[p.id];
    else if (p.ca != null || p.level === 'cl' || p.level === 'academy' || p.gen || p.made) s = 26 + (p.ca || 8) * 2.2; // 2군 출신은 현재 기량으로
    else if (p.role === 'COACH') { const c = $.Coach.of(p, t); s = 22 + (c.draft + c.manage + c.tactic + c.develop) / 4 * 2.6 + (c.head ? 5 : 0) + (c.traits || []).length * 1.5; }   // 코치 가치: 능력치 · 헤드 · 특성 (계약은 추후 개편)
    else {
      const pool = (typeof $.Mastery !== 'undefined' && $.Mastery.pools) ? $.Mastery.pool(p.id) : [];
      const g = pool.reduce((a: any, e: any) => a + e.g, 0), sig = pool.filter((e: any) => e.sig).length;
      const tr = (typeof $.Traits !== 'undefined' && $.Traits.cfg) ? $.Traits.of(p.id).length : 0;
      const age = p.age || 22;
      s = (({ LCK: 62, LPL: 61, LEC: 52, LCS: 48 } as Dict)[t.league] || 55) + ((t.rep || 2) - 2.5) * 5 + Math.min(sig, 4) * 2.5 + tr * 2
        + Math.min(g, 300) / 300 * 6 - (p.sub ? 12 : 0) + (age <= 19 ? -2 : age >= 29 ? -3 : age >= 27 ? -1 : 0) + ($.G.rand(p.id, 'sc') - .5) * 6;
    }
    s = Math.max(20, Math.min(99, s));
    if (typeof $.Mastery !== 'undefined' && $.Mastery.pools && typeof $.Traits !== 'undefined' && $.Traits.cfg) p._sc = s;
    return s;
  },
  tier(p: any) { return p.level === 'cl' ? 'cl' : p.level === 'academy' || (p.gen && p.level !== 'first') ? 'academy' : 'first'; },   // 아카데미 출신도 1군에 올라가면 1군 계약
  // 에이전트와 협상하나: 1군 선수, 또는 2군 · 아카데미라도 OVR 75 이상 (실력이 1군급이면 에이전트가 붙는다). 나머지는 계약서 한 장
  agent(p: any) { return p.role !== 'COACH' && (this.tier(p) === 'first' || (p.ovr || 0) >= 75); },
  // 이 점수의 선수가 이 리그에서 받는 시장 연봉
  pay(p: any, s: any, league: any) {
    const tier = this.tier(p);
    // 1군 선수: 실력 연봉(OVR) × 평판 배수 (js/fame.js). 코치·OVR 없는 선수는 예전 점수 곡선
    if (tier === 'first' && p.role !== 'COACH' && p.ovr != null) return this.r1(Math.max(this.MIN.first, $.Fame.pay(p, league)));
    let v = tier === 'cl' ? .2 + Math.max(0, (p.ca || 8) - 8) * .06 : tier === 'academy' ? .1 + Math.max(0, (p.ca || 7) - 7) * .02 : (([a, k]: any) => a * Math.exp((s - 45) / k))(this.CURVE[league] || [.8, 14]);
    if (p.role === 'COACH') v *= .5;
    if (tier !== 'first') v *= this.LG[league] || .8;
    v *= .88 + $.G.rand(p.id, 'pay') * .24;
    v = Math.max(this.MIN[tier] * (this.LG[league] || .8), v);
    // 실력이 1군급인 2군 · 아카데미 선수는 1군 시세를 요구한다 (OVR 70부터 섞여 80 이상이면 1군과 같다).
    //   예전에는 2군으로 내린 뒤 재계약하면 OVR 88 선수가 22.8억 대신 2.4억을 요구했다 (베타 제보)
    if (tier !== 'first' && p.role !== 'COACH' && p.ovr != null && p.ovr > 70) { const w = Math.min(1, (p.ovr - 70) / 10); v = Math.max(v, v * (1 - w) + Math.max(this.MIN.first, $.Fame.pay(p, league)) * w); }
    return this.r1(v);
  },
  // 계약서: 저장된 새 계약 > 데이터 원본(+선수별 고정 옵션)
  base(p: any, t: any) {
    const s = this.score(p, t), r = $.G.rand(p.id, 'opt');
    return { salary: this.pay(p, s, t.league), end: p.contractEnd, option: this.tier(p) === 'first' && p.role !== 'COACH' && r < .22 ? (s >= 78 ? 'player' : 'team') : null, promise: null, bonus: [] };
  },
  // 부임 유예: 새로 맡은 팀에서 계약이 이미 끝났거나 곧 끝나는 선수 · 코치는 부임일 + days까지 늘려 둔다
  // (커리어 첫날이 스토브리그 첫날이라 예전에는 하루 만에 주전이 FA로 나갔다)
  grace(t: any, days: any = 10) {
    const until = $.Store.addDays($.Clock.today(), days);
    void until;   // 더 이상 만료일을 늘리지 않는다: 선수는 모든 팀과 같은 날 만료되고 '계약 만료 선수' 명단에서 협상, 코치진은 만료되면 사무국이 1년 연장한다
  },
  ofBase(p: any, t: any) {
    if (!t) { const hit = $.Player.find(p.id); t = hit ? hit.t : { league: 'LCK' }; }
    const c = this.st().contracts[p.id];
    if (p.free) return { salary: 0, end: null, option: null, bonus: [] };
    // 계약서가 있으면 계약서 그대로. 없으면(새로 생긴 선수 · 예전 세이브 변환 전) 지금 보이는 기본 계약 — 계약 장부(materialize)가 그날 계약서로 옮긴다
    //   예전의 '처음 볼 때 고정(b0 · bo)'은 쓰지 않는다 (0.4). 변환 전 세이브의 고정값은 읽기만 한다
    const F = this.st().b0 || {}, B = this.st().bo || {};
    let o: any;
    if (c) o = { ...this.base(p, t), ...c };
    else { const f = F[p.id] && F[p.id].team === t.id ? F[p.id] : null; o = { ...this.base(p, t), ...(f ? { salary: f.salary, option: f.option } : {}) }; }
    if (o.core === undefined) {
      if (c && c.buyout) o.core = false;
      else { const b = B[p.id] && B[p.id].team === t.id ? B[p.id] : this.clause(p, t, o); o.core = b.core; o.buyout = b.buyout; }
    }
    if (o.core) o.buyout = null;
    return o;
  },
  // ---------- 계약 종류 · 바이아웃 ----------
  // 핵심 플랜(1군 주전) 계약에는 바이아웃이 없다. 후보 · 2군 · 아카데미 계약은 바이아웃을 넣을지 계약 때 정한다 (AI 구단은 대부분 넣는다)
  //   바이아웃 기준 금액: 시장 가치 × (1군 후보 2 · 2군 1.5 · 아카데미 1.2). 계약을 갱신하지 않는 한 콜업 · 주전 승격 뒤에도 그대로
  BO_MULT: { first: 2, cl: 1.5, academy: 1.2 },
  starter(p: any) { return this.tier(p) === 'first' && !p.sub; },
  BO_MIN: { first: 3, cl: 1.5, academy: 1 },   // 최소 금액 (2군 유망주를 헐값에 빼 가지 못하게)
  boSuggest(p: any, t: any, c: any) { const tr = this.tier(p); return Math.max(this.BO_MIN[tr] || 1, Math.round(this.value(p, t, c) * (this.BO_MULT[tr] || 1.5) * 2) / 2 + Math.max(0, ((p.ovr || 60) - 70) * .15)); },
  clause(p: any, t: any, c: any) {
    if (p.role === 'COACH' || this.starter(p)) return { core: true, buyout: null };
    return { core: false, buyout: $.G.rand(p.id + ':' + t.id, 'bo') < .8 ? this.boSuggest(p, t, c) : null };
  },
  clauseTextBase(c: any) { return c.core ? '핵심 플랜 · 바이아웃 없음' : c.buyout ? `바이아웃 ${$.Player.money(c.buyout)}` : '바이아웃 없음'; },
  // 이적 시장 가치: 연봉 × 남은 기간 × 나이
  value(this: any, p: any, t: any, c: any = this.of(p, t)) {
    const s = this.score(p, t), age = p.age || 22;
    const yrs = c.end ? Math.max(0, $.Fmt.daysBetween($.Clock.today(), c.end) / 365) : 0;
    const am = age <= 21 ? 1.4 : age <= 24 ? 1.2 : age <= 27 ? 1 : .7;
    const sal = c.salary || this.pay(p, s, t.league || 'LCK');
    return this.r1(sal * (.6 + yrs * .9) * am * (t.league === 'LPL' ? 1.3 : 1));
  },
  // 계약 기간 표기: 2년 + 구단 옵션 → "2+1년 (구단 옵션)"
  term(years: any, option: any) { return option ? `${years}+1년 (${this.OPT[option]})` : `${years}년`; },
  label(c: any) { return c.end ? `${c.end.replace(/-/g, '.')}${c.option ? ` (+1 ${this.OPT[c.option]})` : ''}` : '-'; },

  // ---------- 이적 기록 ----------
  // 원본 데이터에 저장된 이동(moves: pid → 팀 id | 'free')과 새 계약을 덮어쓴다. Squad.apply 가 부른다.
  applyWorld() {
    const db = $.App.db, M = this.st(), free = db.free;
    if (!free) return;
    free._base ||= [...free.players];
    free.players = [...free._base];
    const teams = [...db.teams, free], byId = new Map();
    teams.forEach((t: any) => [...t.players, ...(t.cl || []), ...(t.staff || [])].forEach((p: any) => {
      p._o ||= { team: p.team, free: !!p.free, end: p.contractEnd };
      p.team = p._o.team; p.free = p._o.free; p.contractEnd = p._o.end; p._sc = null;
      byId.set(p.id, [p, t]);
    }));
    Object.entries(M.moves).forEach(([pid, to]: any) => {
      const hit = byId.get(pid); if (!hit) return;
      const toCl = typeof to === 'string' && to.endsWith(':cl'), tid = toCl ? to.slice(0, -3) : to;   // 'team:cl' = 그 팀 2군으로 (1.1.0 스토브 공식 흐름)
      const [p, from] = hit, dest = tid === 'free' ? free : db.teams.find((x: any) => x.id === tid);
      if (!dest || p.role === 'COACH') return;
      if (toCl && dest !== free) { from.players = from.players.filter((x: any) => x !== p); if (from.cl) from.cl = from.cl.filter((x: any) => x !== p); p.team = dest.id; p.free = false; p.sub = false; p.level = 'cl'; (dest.cl ||= []).push(p); return; }
      if (dest === from) { if (from.cl && from.cl.includes(p)) { from.cl = from.cl.filter((x: any) => x !== p); from.players.push(p); p.level = 'first'; } return; } // 같은 팀 2군 → 1군 콜업
      from.players = from.players.filter((x: any) => x !== p); if (from.cl) from.cl = from.cl.filter((x: any) => x !== p);
      p.team = dest.id; p.free = to === 'free'; p.sub = false;
      if (p.free) p.contractEnd = null; else p.level = 'first';
      dest.players.push(p);
    });
    Object.entries(M.contracts).forEach(([pid, c]: any) => { const hit = byId.get(pid); if (hit && !hit[0].free) hit[0].contractEnd = c.end; });
  },
  // ---------- 계약 장부 (계약 v2 1단계, 0.3.18) ----------
  //   모든 계약서 쓰기는 put 하나로 (예전에는 13곳에서 기록을 직접 덮어써, 보호 조항이 새거나 생성 선수 만료일이 따로 놀았다)
  //   계약서: 연봉 · 만료 · 옵션 · 종류(핵심 플랜 core / 로테이션 바이아웃) · 약속 · 보너스 · 계약금 · 기간 · 사인일 · 구단
  put(pid: any, c: any, why: any, keep: any) {   // why: 사인 사유(있으면 오늘 사인으로 기록) · keep: 사인일을 그대로 둔다 (옵션 정리 등)
    const M = this.st(), hit = $.Player.find(pid), p = hit && hit.p;
    const r: Dict = { salary: c.salary, end: p && typeof $.Life !== 'undefined' ? $.Life.capEnd(p, c.end) : c.end, option: c.option || null, promise: c.promise || null, bonus: c.bonus || [],
      signing: c.signing || 0, years: c.years || null, core: c.core, buyout: c.core ? null : (c.buyout ?? null), signed: why && !keep ? $.Clock.today() : (c.signed ?? null), team: c.team || (hit && hit.t && hit.t.id) || null };   // 계약은 입대 시점을 넘길 수 없다 (js/life.js)
    if (r.core === undefined) delete r.core;
    M.contracts[pid] = r;
    if (p && p.gen && typeof $.Squad !== 'undefined' && $.Squad.gen()[pid]) $.Squad.gen()[pid].contractEnd = r.end;   // 생성 선수 만료일도 같이
    if (why) { const H = (($.App.state.chist ||= {})[pid] ||= []); H.push({ d: $.Clock.today(), why, team: r.team, salary: r.salary, end: r.end }); if (H.length > 12) H.shift(); }
    return r;
  },
  rec(pid: any) { return this.st().contracts[pid] || null; },
  // 계약서가 없는 선수 · 코치에게 지금 보이는 계약 그대로 계약서를 만들어 둔다 (게임 시작 · 예전 세이브 한 번 · 새로 생긴 선수)
  //   예전에는 계약서가 없으면 볼 때마다 다시 계산하고 '처음 볼 때 고정(b0 · bo)'으로 땜질했다
  materialize() {
    if (!$.App.db || !$.App.state.teamId) return 0;
    const M = this.st(), of0 = typeof Prospect !== 'undefined' && Prospect._of0 ? Prospect._of0 : this.of.bind(this);
    let n = 0;
    $.App.db.teams.forEach((t: any) => [...t.players, ...(t.cl || []), ...(t.academy || []), ...(t.staff || [])].forEach((p: any) => {
      if (!p || p.free || p.gen || M.contracts[p.id]) return;   // 생성 선수의 만료일은 생성 선수 기록(contractEnd)에 있다 (재계약하면 put이 함께 맞춘다)
      const c = of0(p, t); if (!c || !c.end) return;
      this.put(p.id, { ...c, team: t.id, signed: null }); n++;
    }));
    return n;
  },
  // 계약 확정 (재계약 · FA 영입 · 이적)
  signBase(pid: any, teamId: any, c: any) {
    const M = this.st(), hit = $.Player.find(pid);
    this.put(pid, { ...c, team: teamId }, hit && hit.t.id === teamId ? 'renew' : 'sign');
    if (hit && hit.t.id !== teamId) this.moveTo(pid, teamId);
    else if (hit && hit.p._o && hit.p._o.team === teamId) delete M.moves[pid];
    if (teamId !== $.App.state.teamId) delete $.Squad.moves()[pid];
    $.Squad.apply();
  },
  // 이동 통로: 선수를 다른 구단 · FA로 옮긴다 (트레이드 · 콜업 · 이적 · 방출이 모두 이것만 쓴다). 생성 선수는 js/genmove.js의 genMoves가 소속을 옮긴다
  moveTo(pid: any, to: any) {
    const M = this.st(), hit = $.Player.find(pid);
    // 원래 팀으로 돌아가면 이동 기록을 지운다. 같은 팀 안(2군 → 1군 콜업)은 기록을 남겨야 applyWorld가 콜업으로 처리한다
    if (hit && hit.t.id !== to && hit.p._o && hit.p._o.team === to && !hit.p._o.free && !hit.p.gen && hit.p.level !== 'cl') delete M.moves[pid]; else M.moves[pid] = to;
  },
  // 구단 표준 조건: 다른 구단이 만료 선수에게 주는 조건과 같다 (Market.deal, 원클럽맨은 연봉을 깎는다)
  stdOffer(p: any, t: any) {
    return $.Market.deal(p, t, 1.03, 'renew');   // 계약 엔진의 재계약 표준 제안 (원클럽맨 할인 · 의리 할인은 요구액에 들어 있다)
  },
  releaseBase(pid: any) {
    const M = this.st();
    this.moveTo(pid, 'free'); delete M.contracts[pid];
    delete $.Squad.moves()[pid];
    $.Squad.apply();
  },
  exercise(pid: any) {
    const hit = $.Player.find(pid); if (!hit) return;
    const c = this.of(hit.p, hit.t);
    this.put(pid, { ...c, end: this.addYears(c.end, 1), option: null }, 'option');
    $.Squad.apply();
  },

  // ---------- 최종 (덮어쓰기를 편 것) ----------
  // 계약 확정: 생성 선수 소속 옮기기 (옛 genmove) → 다른 팀 선수면 원 소속팀을 떠난 기록 (옛 contract2) → 만료 명단 · FA 목록에서 빼기 (옛 contract.js 끝) → 기본
  sign(pid: any, teamId: any, c: any) {
    const g = gen()[pid];
    if (g) {
      if (teamId !== my()) { g.org = teamId; g.pro = 'first'; delete $.Squad.moves()[pid]; }
      else if (g.org !== my()) { g.org = teamId; delete g.pro; $.Squad.moves()[pid] = 'first'; }
    }
    const h = teamOf(pid); if (h && h.t.id !== teamId) $.Persona.leave(h.p, h.t, 'moved');
    Lapse.signed(pid); delete (Contract.st().fadl || {})[pid]; delete $.Market.fa()[pid];
    return Contract.signBase(pid, teamId, c);
  },
  // 방출 · 만료: 우리 생성 선수는 FA 시장으로 (옛 genmove) → 떠난 기록 (옛 contract2) → 기본
  release(pid: any) {
    const g = gen()[pid];
    if (g && g.org === my()) { g.org = 'free'; delete g.pro; g.contractEnd = null; }
    const h = teamOf(pid); if (h) $.Persona.leave(h.p, h.t, $.Player.days(h.p) != null && $.Player.days(h.p)! > 1 ? 'released' : 'expired');
    return Contract.releaseBase(pid);
  },
  // 계약 조회: 코치는 바이아웃 없음 · 유망주 보호 대상이면 바이아웃을 보호 금액으로 (옛 prospect)
  of(p: any, t: any) {
    // 보호 조항이 계약서 기록에 새어 들어간 경우(옵션 행사 · 2군 자동 연장 · AI 계약이 조회 결과를 그대로 저장) 지운다:
    //   보호는 그 계약에만 붙는다. 남아 있으면 갱신 · 만료 뒤에도 보호 표시와 예전 금액이 이어지고 AI는 3명 이상을 보호했다
    const raw = p && Contract.st().contracts[p.id]; if (raw && raw.protect) { delete raw.protect; delete raw.core; delete raw.buyout; }
    const c = Contract.ofBase(p, t); if (p && p.role === 'COACH' && !p.free) return { ...c, core: true, buyout: null };   // 0.3.7: 코치는 바이아웃 없음 (FA로만 옮긴다)
    if (Prospect._in || !p || p.free) return c;
    const T = t || ($.Player.find(p.id) || {}).t; if (!T || !Prospect.on(p, T)) return c;
    const r = Prospect.rec(p, T) || {};
    if (r.legacy) { Prospect._in = true; try { Prospect.st()[p.id] = { team: T.id, end: c.end || null, fee: Prospect.fee(p, T, c) }; } finally { Prospect._in = false; } return Contract.of(p, T); }   // 0.3.3~0.3.7 세이브: 지금 계약에 고정
    return { ...c, core: false, protect: true, buyout: r.fee || Prospect.MIN };
  },
  clauseText(c: any) {
    return c && c.protect ? `유망주 보호 · 바이아웃 ${$.Player.money(c.buyout)}` : Contract.clauseTextBase(c);
  },
};

// ---------- 계약 만료 선수 (옛 contract.js) ----------
export const Lapse: Dict = {
  WAIT: 10,
  st() { return (Contract.st().lapsed ||= {}); },
  add(p: any, t: any, stay: any) { this.st()[p.id] = { team: t.id, date: $.Clock.today(), ...(stay != null ? { stay: !!stay } : {}) }; },
  of(pid: any) { return this.st()[pid] || null; },
  mine() { const me = $.App.state.teamId; return Object.entries(this.st()).filter(([, v]: any) => v.team === me && !v.thanked).map(([pid, v]: any) => ({ p: ($.Player.find(pid) || {}).p, ...v })).filter((x: any) => x.p && x.p.free); },
  // 원 소속팀 제안을 기다리나: 만료 열흘 안 · 작별 전 · 남을 마음이 있거나 그 팀과 협상 중
  waits(p: any) {
    const L = this.of(p.id); if (!L || L.thanked || $.Fmt.daysBetween(L.date, $.Clock.today()) > this.WAIT) return false;
    const t = $.App.db.teams.find((x: any) => x.id === L.team), S = Contract.st().neg[p.id];
    const talking = S && !S.done && !(S.cool && S.cool > $.Clock.today()) && $.Fmt.daysBetween(S.date, $.Clock.today()) <= 3;
    return !!t && (talking || (L.stay != null ? L.stay : typeof $.Persona !== 'undefined' && $.Persona.stays(p, t, L.date)));   // 만료 때 정한 것과 같은 판정
  },
  thank(pid: any, silent: any) {
    const L = this.of(pid), hit = $.Player.find(pid); if (!L || !hit) return;
    L.thanked = $.Clock.today();
    const t = $.App.db.teams.find((x: any) => x.id === L.team), p = hit.p, me = $.Roster.team();
    if (silent && !(me && t!.league === me.league) && (p.ovr || 0) < 85) return;   // 다른 리그 작별 기사는 정상급 선수만 (뉴스가 넘치지 않게)
    $.Market.post(`[Thank you] ${t!.short}, ${$.Sim.josa(p.name, '과', '와')} 작별`, `${$.Sim.josa(t!.name, '이', '가')} 계약이 끝난 ${$.G.ROLE_KO[p.role] || ''} ${p.name}에게 작별 인사를 전했습니다. ${$.Market.say('bye' + pid, [
      `"${p.name} 선수, 그동안 ${t!.short}에서 보여 준 모든 순간에 감사합니다. 앞날을 응원합니다."`,
      `"함께한 시간을 잊지 않겠습니다. 고마웠습니다, ${p.name} 선수."`,
      `"${t!.short}의 ${p.name}, 최고였습니다. 어디서든 빛나길 바랍니다."`,
      `"좋은 날도 힘든 날도 함께해 줘서 고맙습니다. 새로운 길을 응원합니다."`,
    ])} ${$.Sim.josa(p.name, '은', '는')} 이제 FA 시장에서 새 팀을 찾습니다.`, pid);
    if (!silent && t!.id === $.App.state.teamId) $.UI.toast(`${p.name} 선수에게 작별 인사를 전했습니다`, 3000);
  },
  // 누군가와 계약하면 명단에서 뺀다
  signed(pid: any) { delete this.st()[pid]; },
  // 다른 구단: 놓아준 선수에게 3~7일 뒤 Thank you
  daily(today: any) {
    Object.entries(this.st()).forEach(([pid, L]: any) => {
      const hit = $.Player.find(pid);
      if (!hit || !hit.p.free) { delete this.st()[pid]; return; }          // 이미 어딘가와 계약
      if (L.thanked) { if ($.Fmt.daysBetween(L.thanked, today) > 60) delete this.st()[pid]; return; }
      if (L.team === $.App.state.teamId && !$.App.state.unemployed && $.Fmt.daysBetween(L.date, today) >= 30) { this.thank(pid, true); return; }   // 한 달이 지나도록 답하지 않으면 작별한 것으로 (계약 화면 '처리할 일'에 몇 달씩 남던 것)
      if (L.team !== $.App.state.teamId && $.Fmt.daysBetween(L.date, today) >= 3 + Math.floor($.G.rand(pid, 'ty') * 5)) this.thank(pid, true);
    });
  },
};

// ---------- 유망주 보호 바이아웃 (옛 prospect.js) ----------
export const Prospect: Dict = {
  MAX: 2, MUL: 4, MIN: 5, AGE: 20, TOP: 85, RAISE: 1.1,
  st() { return ($.App.state.prot ||= {}); },        // 우리 팀: pid → { team, end, fee }
  ai() { return ($.App.state.protAI ||= {}); },      // 다른 팀: pid → { team, end, fee }
  top(p: any) { return $.Squad.toOvr(p.pa ?? p.ca ?? 0, p.role); },
  elig(p: any) {
    if (!p || p.role === 'COACH' || p.free || (p.age || 99) > this.AGE) return false;
    if ((p.level || 'first') === 'first' && !p.sub) return false;
    if ((p.ovr || 0) >= 85) return false;   // 이미 정상급(OVR 85 이상)은 유망주가 아니다 (0.3.25: AI가 벤치의 OVR 90대 선수를 보호해 묵혀 두었다)
    return this.top(p) >= this.TOP;
  },
  // 그 계약에 붙은 보호인가: 같은 팀 · 같은 계약(만료일)일 때만. 재계약 · 이적 · 만료면 끝
  rec(p: any, t: any) { const r = (t.id === $.App.state.teamId ? this.st() : this.ai())[p.id]; if (!r || r === true) return r === true ? { legacy: true } : null; return r.team === t.id && r.end === (this._of0(p, t).end || null) ? r : null; },
  // 다른 팀: 이미 붙은 보호는 그대로, 2명이 안 되면 지금 조건에 맞는 선수를 새로 보호 (하루 한 번)
  aiSet(t: any) {
    const d = $.Clock.today(), C = (this._c ||= {}); if (C[t.id] && C[t.id].d === d) return C[t.id].s;
    const all = [...t.players, ...(t.cl || []), ...(t.academy || [])], A = this.ai();
    const kept = all.filter((p: any) => this.rec(p, t)), s = new Set(kept.map((p: any) => p.id));
    all.filter((p: any) => !s.has(p.id) && this.elig(p)).sort((a: any, b: any) => this.top(b) - this.top(a)).slice(0, Math.max(0, this.MAX - s.size)).forEach((p: any) => {
      const c = this._of0(p, t); this._in = true; try { A[p.id] = { team: t.id, end: c.end || null, fee: this.fee(p, t, c) }; } finally { this._in = false; } s.add(p.id);
    });
    C[t.id] = { d, s }; return s;
  },
  on(p: any, t: any) { if (!p || !t || !t.players) return false; return t.id === $.App.state.teamId ? !!this.rec(p, t) : this.aiSet(t).has(p.id); },
  mine() { const t = $.Roster.team(); return t ? Object.keys(this.st()).filter((pid: any) => { const h = $.Player.find(pid); return h && h.t.id === t.id && this.rec(h.p, t); }) : []; },
  can(p: any) { const t = $.Roster.team(); return this.elig(p) && ((t && this.rec(p, t)) || this.mine().length < this.MAX); },   // 지금 계약에 붙은 보호만 (끝난 계약의 기록으로 2명 제한을 넘지 않게)
  // 계약할 때 보호를 건다 (금액 고정)
  lock(p: any) { const t = $.Roster.team(), c = this._of0(p, t); this._in = true; try { this.st()[p.id] = { team: t.id, end: c.end || null, fee: this.fee(p, t, c) }; } finally { this._in = false; } },
  fee(p: any, t: any, c: any) { let v = 1; try { v = Contract.value(p, t, c) || 1; } catch (e: any) { /* 값이 없으면 최소 금액 */ } return Contract.r1(Math.max(this.MIN, v * this.MUL)); },
};
Prospect._of0 = (p: Player, t: Team) => Contract.ofBase(p, t);   // 보호를 보지 않은 계약 (옛 prospect가 감싸기 전의 Contract.of)

// contract.js 자리: 만료 · 옵션 답 · 매일 처리 · 계약 장부
export function install1() {

// 계약 만료 처리 (우리 팀): 구단 옵션은 7일 전에 묻고, 선수 옵션은 만료일에 선수가 정한다. 그 외에는 FA.
// 메시지에 답하기 전에 재계약 · 이적으로 옵션이 없어졌으면 그대로 둔다 (재계약 뒤 1년이 더 붙던 것)
const optLive = (m: Dict) => { const h = $.Player.find(m.ctx.pid), k = h && Contract.of(h.p, h.t), ok = !!h && h.t === $.Roster.team() && k.option === 'team' && (!m.ctx.end || m.ctx.end === k.end); if (!ok) m.choices.forEach((c: { reply: string }) => { c.reply = '그사이 계약이 바뀌어 이 옵션은 쓸 수 없습니다.'; }); return ok; };
$.Engine.ACTS.optExercise = (m: any) => { if (optLive(m)) Contract.exercise(m.ctx.pid); };
$.Engine.ACTS.optDecline = (m: any) => { const h = $.Player.find(m.ctx.pid); if (h && optLive(m)) Contract.put(m.ctx.pid, { ...Contract.of(h.p, h.t), option: null }, 'option', true); };
$.Engine.on((today: string) => {
  const t = $.Roster.team(); if (!t || $.App.state.unemployed) return;   // 무직이면 옛 구단 계약은 AI가 처리한다 (Market.ai)
  const board: Dict = { name: '사무국장', role: 'board' };
  // 코칭스태프는 사무국이 1년씩 자동 연장한다 (코치 영입·해임은 추후)
  (t.staff || []).forEach((p) => {
    const c = Contract.of(p, t);
    if (!c.end || Contract.due(c.end) >= today) return;
    if (typeof $.StaffC !== 'undefined' && $.StaffC.st().renew['let:' + p.id]) return;
    if ($.App.state.sxAuto === false) return;   // 설정에서 자동 연장을 껐다 → 계약이 끝나면 떠난다 (js/staffc.js)   // 내보내기로 정한 코치 (js/staffc.js)
    const end = Contract.addYears(c.end, 1);
    Contract.put(p.id, { ...c, end }, 'auto'); p.contractEnd = end;
    $.Inbox.push({ from: board, subject: `${p.name} 코치 계약 1년 연장`, link: 'club-staff', body: `${p.name} 코치의 계약이 끝나 사무국이 같은 조건으로 1년 연장했습니다. 새 만료일은 ${$.Fmt.dayLabel(end)}입니다.` });
  });
  // 2군 선수도 계약이 끝나면 같은 조건으로 1년 연장 (만료일이 지난 날짜로 남아 있던 문제). 내보내려면 방출을 쓴다.
  // 단, 1군 계약(연봉 1억 넘게)으로 챌린저스에 내려간 선수는 자동 연장하지 않는다 → 아래 1군과 똑같이 만료 안내 · FA
  const big = (p: Player) => Contract.of(p, t).salary > 1 || (typeof $.Persona !== 'undefined' && ($.Persona.stance(p, t) || {}).k === 'leave');   // 1군급 연봉이거나 떠날 생각인 2군 선수는 자동 연장하지 않는다
  const clRenew: any[] = [];
  (t.cl || []).forEach((p) => {
    const c = Contract.of(p, t);
    if (!c.end || Contract.due(c.end) >= today || big(p)) return;
    let end = Contract.addYears(c.end, 1); while (end < today) end = Contract.addYears(end, 1);
    Contract.put(p.id, { ...c, end }, 'auto'); p.contractEnd = end; clRenew.push(p.name);
  });
  if (clRenew.length) $.Inbox.push({ from: board, subject: `2군 계약 1년 연장 (${clRenew.length}명)`, link: 'roster-challengers', body: `계약이 끝난 2군 선수 ${clRenew.join(', ')}의 계약을 같은 조건으로 1년 연장했습니다.\n\n내보낼 선수는 챌린저스 화면에서 방출할 수 있습니다.` });
  [...t.players, ...(t.cl || []).filter(big)].forEach((p) => {
    const c = Contract.of(p, t), d = c.end ? $.Fmt.daysBetween(today, Contract.due(c.end)) : null;   // 남은 날 = 실제 처리일(월즈 결승) 기준
    if (d == null) return;
    // 선수 옵션: 60일 전에 선수가 미리 정해서 알려 준다 (행사하면 그 자리에서 1년 연장, 안 쓰면 그동안 재계약 협상을 할 수 있다)
    if (c.option === 'player' && d <= 60 && d >= 0 && $.Engine.once('popt:' + p.id + c.end)) {
      const stay = $.Persona.stays(p, t, c.end + 'po') || (($.World.morale()[p.id] || 0) >= 3 && $.G.rand(p.id + c.end, 'popt') < .4);   // 만료일 판정과 같은 기준
      if (stay) { Contract.exercise(p.id); $.Inbox.push({ from: board, subject: `${p.name}, 선수 옵션 행사 — 1년 잔류`, link: 'roster-contracts', body: `${$.Sim.josa(p.name, '이', '가')} 계약서의 선수 옵션을 쓰겠다고 미리 알려 왔습니다. 지금 조건 그대로 1년 더 뜁니다 (새 만료일 ${$.Fmt.dayLabel(Contract.of(p, t).end)}).` }); return; }
      (Contract.st().poOut ||= {})[p.id] = c.end;
      $.Inbox.push({ from: board, subject: `${p.name}, 선수 옵션을 쓰지 않겠다고 통보`, priority: 'todo', link: 'roster-contracts', ctx: { pid: p.id },
        body: `${$.Sim.josa(p.name, '이', '가')} 계약이 끝나는 ${$.Fmt.dayLabel(c.end)}에 선수 옵션을 쓰지 않고 FA 시장에 나가겠다고 미리 알려 왔습니다.\n\n붙잡으려면 그 전에 재계약 협상을 여세요.` });
    }
    if (c.option === 'team' && d <= 60 && d >= 0 && $.Engine.once('topt:' + p.id + c.end)) $.Inbox.push({ from: board, subject: `${p.name} 구단 옵션 행사 여부`, priority: 'todo', ctx: { pid: p.id, player: p.name, end: c.end },
      body: `${p.name}의 계약(${c.end.replace(/-/g, '.')} 만료)에는 1년 연장 구단 옵션이 있습니다. 만료 전까지 언제든 정할 수 있고, 옵션이 남아 있는 동안은 다른 팀이 사전 계약을 제안하지 못합니다.\n\n옵션을 행사하면 지금 연봉(${$.Player.money(c.salary)} 원) 그대로 1년 더 함께합니다. 포기하면 계약 만료일에 FA로 풀립니다.`,
      choices: [{ label: '옵션 행사 (1년 연장)', act: 'optExercise', reply: '옵션 행사를 선수 측에 통보했습니다.' }, { label: '옵션 포기', act: 'optDecline', reply: '옵션을 행사하지 않기로 했습니다. 재계약하지 않으면 만료일에 FA가 됩니다.' }] });
    // 미리 알림 (60일 · 30일 전) + 14일 전에 '재계약 의사 확인': 다른 팀이 만료 때 하는 판정과 같은 조건 · 같은 기준으로 붙잡아 볼 수 있다
    if ((d === 60 || d === 30) && $.Engine.once(`exp${d}:` + p.id + c.end)) $.Inbox.push({ from: board, subject: `${p.name} 계약 만료 ${d}일 전`, link: 'roster-contracts', ctx: { pid: p.id },
      body: `${p.name}(${$.G.ROLE_KO[p.role] || '코치'})의 계약이 ${$.Fmt.dayLabel(c.end)}에 끝납니다. 붙잡으려면 미리 재계약 협상을 시작하는 게 좋습니다.${p.role !== 'COACH' && $.Persona.stance(p, t) ? `\n\n선수 측 입장: ${$.Persona.stanceText($.Persona.stance(p, t))}` : ''}` });
    if (d === 14 && p.role !== 'COACH' && $.Engine.once('exp14:' + p.id + c.end)) {
      const o = Contract.stdOffer(p, t);
      $.Inbox.push({ from: board, subject: `${p.name} 재계약 의사 확인`, priority: 'todo', link: 'roster-contracts', ctx: { pid: p.id, player: p.name },
        body: `${p.name}의 계약이 ${$.Fmt.dayLabel(c.end)}에 끝납니다. 다른 구단들이 만료 선수에게 내미는 것과 같은 구단 표준 조건으로 붙잡아 볼 수 있습니다.\n\n표준 조건: 연봉 ${$.Player.money(o.salary)} 원 · ${Contract.term(o.years, o.option)}\n\n선수가 남을지는 선수 성향에 달려 있습니다. 조건을 직접 정하고 싶으면 재계약 협상을 여세요.`,
        choices: [{ label: `표준 조건으로 재계약 제안 (${$.Player.money(o.salary)} 원 · ${o.years}년)`, act: 'stdRenew', reply: '선수 측에 구단 표준 조건을 전달했습니다.' },
          { label: '직접 협상하겠다', act: 'none', reply: '선수 정보 창의 재계약 협상에서 조건을 제시하세요.' },
          { label: '재계약하지 않는다', act: 'none', reply: '계약이 끝나면 FA로 풀리게 됩니다.' }] });
    }
    if (d === 3 && $.Engine.once('exp3:' + p.id + c.end)) $.Inbox.push({ from: board, subject: `${p.name} 계약 만료 3일 전`, priority: 'todo', link: 'roster-contracts', ctx: { pid: p.id },
      body: `${p.name}(${$.G.ROLE_KO[p.role] || '코치'})의 계약이 ${$.Fmt.dayLabel(c.end)}에 끝납니다.\n\n그 전에 재계약하지 않으면 FA로 풀려 다른 팀과 자유롭게 협상할 수 있습니다.` });
    if (d >= 0) return;
    if ($.Neg.held(Contract.st().neg[p.id])) return;                          // 재계약 합의 후 사인 대기 중이면 풀지 않는다
    if (c.option === 'player') {
      const said = (Contract.st().poOut || {})[p.id] === c.end; if (said) delete Contract.st().poOut[p.id];   // 60일 전에 안 쓰겠다고 말한 선수는 그대로 나간다
      const stay = !said && ($.Persona.stays(p, t, c.end + 'po') || (($.World.morale()[p.id] || 0) >= 3 && $.G.rand(p.id + c.end, 'popt') < .4));   // 다른 팀과 같은 성향 기준 + 사기가 아주 좋으면 조금 더
      if (stay) {
        Contract.exercise(p.id);
        $.Inbox.push({ from: board, subject: `${p.name}, 선수 옵션 행사 — 1년 잔류`, body: `${$.Sim.josa(p.name, '이', '가')} 계약서의 선수 옵션을 행사했습니다. 지금 조건 그대로 1년 더 뜁니다.` });
        return;
      }
      $.Inbox.push({ from: board, subject: `${p.name}, 선수 옵션 포기 — FA 시장으로`, priority: 'urgent', link: 'recruit-fa', body: `${$.Sim.josa(p.name, '이', '가')} 선수 옵션을 쓰지 않고 FA 시장에 나가기로 했습니다.\n\n다시 데려오려면 FA 시장에서 새 계약을 제시해야 합니다.` });
    } else $.Inbox.push({ from: board, subject: `${p.name}, 계약 만료`, priority: 'urgent', link: 'roster-contracts',
      body: `${p.name}의 계약이 끝났습니다. 계약 현황의 '계약 만료 선수'에 남아 있습니다.\n\n${(p._stay = $.Persona.stays(p, t, c.end)) ? `선수는 ${t.short}에 남는 쪽을 먼저 생각하고 있어 열흘 동안은 우리 제안을 기다립니다.` : '선수는 다른 팀 제안도 들어 보고 싶어 합니다. 서두르지 않으면 다른 팀이 먼저 데려갈 수 있습니다.'} 재계약하려면 재계약 협상을, 보내려면 Thank you를 눌러 작별 인사를 전하세요.` });
    $.Market.post(`[FA] ${p.name}, ${$.Sim.josa(t.short, '과', '와')} 계약 만료 — FA 시장으로`, `${t.name}의 ${$.G.ROLE_KO[p.role] || ''} ${p.name}(${p.age || '-'}세)가 재계약하지 않고 FA 시장에 나왔습니다.`, p.id);
    Contract.release(p.id); Lapse.add(p, t, p._stay ?? (c.option === 'player' ? false : undefined)); delete p._stay;   // 선수 옵션을 버리고 나간 선수는 기다리지 않는다   // 메시지에서 말한 것과 같은 판정으로 기다린다
  });
});

// 계약서의 역할 약속: 매달 1일 확인. 주전 보장인데 후보·2군이면 사기가 떨어지고, 두 달 연속이면 이적을 요청한다.
$.Engine.on((today: string) => {
  if (today.slice(8) !== '01') return;
  const t = $.Roster.team(); if (!t || $.App.state.unemployed) return;
  const all = [...t.players, ...(t.cl || []), ...(t.academy || [])], mor = $.World.morale();
  ($.App.state.promises || []).filter((x: any) => x.src === 'contract' && !x.over).forEach((pr: any) => {
    const p = all.find((x) => x.id === pr.pid);
    if (!p || (pr.due && pr.due < today)) { pr.over = true; return; }
    const lp = ($.App.state.lp || {})[p.id], playing = lp && $.Fmt.daysBetween(lp, today) <= 14;   // 1일에 마침 후보로 내려가 있어도 최근 2주 안에 공식전에 뛰었으면 (라커룸 교체 · 로테이션) 약속을 어긴 게 아니다
    const broken = pr.kind === 'starter' ? p.level !== 'first' || (p.sub && !playing) : p.level !== 'first';
    if (!broken) { pr.strikes = 0; return; }
    pr.strikes = (pr.strikes || 0) + 1;
    mor[p.id] = (mor[p.id] || 0) - 2;
    if (pr.strikes === 1) $.Inbox.push({ from: { name: p.name, role: 'player' }, subject: `${p.name}, 계약 때 약속에 대해 면담 요청`, priority: 'todo', link: 'roster-first-team',
      body: `감독님, 계약할 때 ${$.Sim.josa(Contract.PROMISE[pr.kind], '을', '를')} 약속하셨는데 지금은 그렇지 않습니다.

다음 달에도 이대로라면 저도 다른 길을 생각해 볼 수밖에 없습니다.` });
    else {
      pr.over = true; pr.broken = true; mor[p.id] -= 3; $.World.apply({ squad: -3 }, {});
      $.Inbox.push({ from: { name: p.name, role: 'player' }, subject: `${p.name}, 이적 요청`, priority: 'urgent', link: 'recruit-offers',
        body: `약속이 지켜지지 않아 이적을 요청합니다. 에이전트에게 다른 팀을 알아보라고 했습니다.

(선수단 신뢰가 떨어졌고, 다른 구단의 이적 제안이 늘어납니다)` });
      (Contract.st().listed ||= {})[p.id] = today;
    }
  });
});

// 핵심 플랜인데 1군에서 빠진 선수 (0.4.0): 핵심 플랜은 '1군 핵심'이라는 약속이다.
//   2군 · 아카데미에 있던 날이 (누적) 30일이면 면담 요청(사기 ↓), 60일이면 핵심 플랜이 풀리고 바이아웃 조항이 생긴다 (사기 ↓ · 이적 요청). 1군에서 연속 30일을 뛰어야 초기화
//   (베타 제보: 아카데미 유망주를 1군에 올려 핵심 플랜 장기 계약을 걸고 다시 내려 바이아웃을 막는 꼼수)
$.Engine.on((today: string) => {
  const t = $.Roster.team(); if (!t || $.App.state.unemployed) return;
  const D = ($.App.state.coreDown ||= {}), mor = $.World.morale(), all = [...(t.cl || []), ...(t.academy || [])];
  // 1군에 있는 날: 연속 30일을 채워야 기록이 지워진다 (하루만 올렸다 내려 기간을 초기화하던 구멍)
  Object.keys(D).forEach((id) => { const d = D[id]; if (!d.days) { d.days = d.since ? $.Fmt.daysBetween(d.since, today) : 0; delete d.since; }   // 예전 기록(시작일) → 누적 일수
    d.up ||= 0; if (!t.players.some((p) => p.id === id) && !all.some((p) => p.id === id)) { delete D[id]; return; }   // 팀을 떠났다
    if (t.players.some((p) => p.id === id) && ++d.up >= 30) delete D[id]; });
  all.forEach((p) => {
    const c = Contract.st().contracts[p.id]; if (!c || !c.core || c.prot) { delete D[p.id]; return; }
    const d = (D[p.id] ||= { days: 0, up: 0 }); d.up = 0; const n = ++d.days;   // 2군 · 아카데미에 있던 날을 누적
    if (n >= 30 && !d.warn) {
      d.warn = 1; mor[p.id] = (mor[p.id] || 0) - 2;
      $.Inbox.push({ from: { name: p.name, role: 'player' }, subject: `${p.name}, 계약 때 이야기와 다릅니다`, priority: 'todo', link: 'roster-contracts', ctx: { pid: p.id },
        body: `감독님, 저는 핵심 플랜으로 계약했는데 한 달째 ${p.level === 'academy' ? '아카데미' : '2군'}에 있습니다.\n\n한 달 안에 1군으로 돌아가지 못하면 에이전트를 통해 바이아웃 조항을 요구하겠습니다.` });
    }
    if (n >= 60) {
      const bo = Contract.r1(Contract.boSuggest(p, t, c));
      Contract.put(p.id, { ...c, core: false, buyout: bo }, 'auto', true); delete D[p.id];
      mor[p.id] = (mor[p.id] || 0) - 3; (Contract.st().listed ||= {})[p.id] = today;
      $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name}, 핵심 플랜 해제 · 바이아웃 ${$.Player.money(bo)} 원`, priority: 'urgent', link: 'roster-contracts', ctx: { pid: p.id },
        body: `${$.Sim.josa(p.name, '이', '가')} 두 달 넘게 1군에서 빠져 있어 에이전트가 계약서의 핵심 플랜 조항을 문제 삼았습니다. 계약은 그대로지만 이제 바이아웃 ${$.Player.money(bo)} 원이 붙고, 선수는 이적을 원합니다.\n\n(유망주는 계약 현황의 유망주 보호로 지킬 수 있습니다)` });
    }
  });
});

// LCK 균형 지출 제도: 상위 5인 연봉 합산이 상한을 넘으면 11월 1일에 부담금을 낸다. 6월 1일에 예상액을 알린다.
$.Engine.on((today: string) => {
  const t = $.Roster.team(); if (!t || t.league !== 'LCK' || $.App.state.unemployed) return;
  const md = today.slice(5);
  if (md !== '06-01' && md !== '11-01') return;
  const { used, tax } = $.Club.tax(t);
  if (!tax) return;
  const board: Dict = { name: '사무국장', role: 'board' };
  if (md === '06-01') $.Inbox.push({ from: board, subject: '균형 지출 부담금 예상', priority: 'todo', link: 'club-salary-cap', body: `상위 5인 연봉 합산이 ${$.Player.money(used)} 원으로 상한(${$.Club.CAP.LCK.cap}억)을 넘었습니다.

지금 그대로면 11월 1일에 부담금 약 ${$.Player.money(tax)} 원을 내야 합니다.` });
  else { $.World.ledger().push({ date: today, label: '균형 지출 부담금', amount: -Math.round(tax * 1e8) }); $.World.apply({ board: tax >= 10 ? -3 : -1 }, {}); $.Inbox.push({ from: board, subject: `균형 지출 부담금 ${$.Player.money(tax)} 원 납부`, body: `올 시즌 상위 5인 연봉 합산 ${$.Player.money(used)} 원 기준으로 부담금을 냈습니다. 이사회가 지출에 신경 쓰고 있습니다.` }); }
});

// 연봉 예산 점검 (매달 1일): 선수단 연봉이 예산의 65%를 넘으면 이사회 신뢰가 떨어진다. 많이 넘으면 크게.
$.Engine.on((today: string) => {
  const t = $.Roster.team(); if (!t || $.App.state.unemployed || today.slice(8) !== '01') return;
  const room = $.Club.wageRoom(t), B = $.Club.budget(t); if (room >= 0) return;
  const big = room < -B * .1, board: Dict = { name: '사무국장', role: 'board' };
  $.World.apply({ board: big ? -3 : -1 }, {});
  $.Inbox.push({ from: board, subject: big ? '재정 경고: 연봉 지출이 예산을 크게 넘었습니다' : '연봉 지출이 예산을 넘었습니다', priority: big ? 'urgent' : 'todo', link: 'club-finance',
    body: `선수단 연봉이 예산보다 ${$.Player.money(-room)} 원 많습니다.\n\n${big ? '이대로면 이사회 신뢰가 매달 크게 떨어집니다. 연봉이 높은 선수를 정리하거나 트레이드로 지출을 줄여 주세요.' : '당분간 큰 계약은 이사회 승인을 받기 어렵습니다.'}` });
});

// '재계약 의사 확인'에서 표준 조건 제안: 다른 구단과 같은 판정 (선수 성향) + 우리 연봉 예산
$.Engine.ACTS.stdRenew = (m: any) => {
  const hit = $.Player.find(m.ctx.pid), t = $.Roster.team(); if (!hit || hit.t !== t) { m.choices[0].reply = '그사이 상황이 바뀌어 제안할 수 없습니다.'; return; }
  const p = hit.p, o = Contract.stdOffer(p, t), cur = Contract.of(p, t).salary || 0;
  const over = $.Club.wageRoom(t) + cur - o.salary < 0 && o.salary > cur && $.World.rel().board < 55;
  if (over) { m.choices[0].reply = '이사회가 연봉 예산 초과를 이유로 승인하지 않았습니다. 다른 지출을 줄이거나 직접 협상해 보세요.'; return; }
  if ($.Deal.rate(p, t, { ...o, promise: o.promise || 'none' }, 'renew') < 1) { m.choices[0].reply = `${$.Sim.josa(p.name, '이', '가')} 표준 조건을 거절했습니다. ${$.Persona.line(p)} 직접 협상하면 마음을 돌릴 수도 있습니다.`; return; }
  const c = Contract.of(p, t), end = Contract.renewEnd(t, o.years, c.end);   // 이번 시즌 끝부터 센다 (남은 계약 끝에 덧붙이지 않는다)
  Contract.sign(p.id, t.id, { salary: o.salary, end, option: o.option, years: o.years, bonus: [] });
  m.choices[0].reply = `${$.Sim.josa(p.name, '이', '가')} 표준 조건을 받아들였습니다. 연봉 ${$.Player.money(o.salary)} 원 · ${Contract.label({ end, option: o.option })}까지.`;
  $.Market.post(`[오피셜] ${t.short}, ${$.Sim.josa(p.name, '과', '와')} 재계약`, `${$.Sim.josa(t.name, '이', '가')} ${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '과', '와')} 재계약했습니다. 계약은 ${Contract.label({ end, option: o.option })}까지입니다.`, p.id);
};
$.Engine.ACTS.none ||= () => {};

// ── 계약 만료 선수 ──
// 계약이 끝난 선수는 FA가 되지만 원 소속팀의 '계약 만료' 명단에 남는다. 거기서 재계약하거나, 'Thank you'(작별 인사)를 띄우거나,
// 다른 팀이 데려가면 명단에서 사라진다. 다른 구단은 놓아준 선수에게 며칠 뒤 Thank you 기사를 낸다.
// 만료 직후 열흘은 남을 마음이 있는 선수가 원 소속팀 제안을 기다린다 (다른 팀과 같은 기회) — Market.shop의 FA 결정에서 본다
$.Engine.on((today: string) => { if ($.App.state.teamId) Lapse.daily(today); });
// 계약 장부 채우기 (0.3.18): 처음 불러올 때 한 번(예전 세이브 변환) + 매일 새로 생긴 선수 · 코치
(() => {
  const run = (first: boolean) => {
    if (!$.App.db || !$.App.state || !$.App.state.teamId) return;
    const n = Contract.materialize();
    if (first) {
      const isNew = !$.App.state.cv; $.App.state.cv = 3;
      const M = Contract.st(); delete M.b0; delete M.bo;   // 예전 고정값은 계약서로 옮겼으니 지운다 (0.4)
      if (!isNew) return;
      if (n && typeof $.Inbox !== 'undefined' && $.App.state.date && $.App.state.date > $.Clock.START) $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: '계약 장부 정리 완료', body: `계약 시스템이 바뀌어 리그 전체 선수 · 코치 ${n}명의 지금 계약을 계약서로 옮겼습니다. 연봉 · 만료일 · 옵션 · 바이아웃은 그대로입니다.` });
    }
  };
  cbook.run = run;   // 선수단 모듈이 Squad.apply에서 부른다 (squad.ts)
  if (!flags.squad) { const ap = $.Squad.apply.bind($.Squad);
  $.Squad.apply = function (...a: any[]) { const r = ap(...a); try { if ($.App.state && $.App.state.teamId && $.App.state.cv !== 3) run(true); } catch (e: any) { console.warn('[cbook]', e); } return r; }; }
  $.Engine.on(() => { try { run(false); } catch (e: any) { console.warn('[cbook]', e); } });
})();
}
// contract2.js 자리: AI 구단 방출 · 영입 · 트레이드 때 떠난 기록 · 재계약 입장 이적설
export function install2() {
  if (!flags.market) {   // 시장 모듈이 들어오면 Market.free/write에서 한 벌로 (market.ts)
    const free0 = $.Market.free.bind($.Market);
    $.Market.free = (p: any) => { const h = teamOf(p.id); if (h) $.Persona.leave(p, h.t, $.Player.days(p) != null && $.Player.days(p)! > 1 ? 'released' : 'expired'); return free0(p); };
    const write0 = $.Market.write.bind($.Market);
    $.Market.write = (p: any, t: any, c: any) => { const h = teamOf(p.id); if (h && h.t.id !== t.id) $.Persona.leave(p, h.t, 'moved'); return write0(p, t, c); };
  }
  // 트레이드
  if (!flags.club && typeof $.Trade !== 'undefined') { const sw0 = $.Trade.swap.bind($.Trade); $.Trade.swap = (a: any, b: any) => { [a, b].forEach((x: any) => { const h = teamOf(x.id); if (h) $.Persona.leave(x, h.t, 'traded'); }); return sw0(a, b); }; }

// 재계약 입장 이적설: 우리 리그 정상급 선수(OVR 80 이상)가 계약 만료 45일 안쪽인데 시장 평가 · 떠날 생각이면 한 번 기사
$.Engine.on((today: string) => {
  const my = $.Roster.team(); if (!my || $.App.state.unemployed) return;
  $.App.db.teams.filter((t) => t.league === my.league).forEach((t) => t.players.forEach((p: Player) => {
    if ((p.ovr || 0) < 80 || p.free) return;
    const d = $.Player.days(p); if (d == null || d > 45 || d < 0) return;
    const S = $.Persona.stance(p, t); if (!S || !['market', 'leave'].includes(S.k)) return;
    if (!$.Engine.once('stance:' + p.id + ':' + (p.contractEnd || ''))) return;
    if (t.id === my.id) {
      $.Inbox.push({ from: { name: `${$.Neg.agent(p).name} (${p.name} 에이전트)`, role: 'agent' }, subject: `${p.name} 측: ${S.k === 'market' ? '재계약은 시장 평가 뒤에' : '재계약 의사 없음'}`, priority: 'todo', link: 'roster-contracts', ctx: { pid: p.id, player: p.name },
        body: S.k === 'market' ? `${p.name} 선수는 계약이 끝나면 FA 시장에서 평가를 받아 보고 싶어 합니다. ${S.why.length ? `(${S.why.join(' · ')})` : ''}\n\n지금 재계약하려면 웃돈이 필요하고, FA로 나간 뒤에도 우리 제안을 들어 볼 수는 있습니다.`
          : `${p.name} 선수는 이번 계약을 끝으로 팀을 떠나고 싶어 합니다. 사유: ${S.why.join(' · ') || '본인 결정'}.\n\n사유가 해결되지 않으면 재계약은 어렵습니다.` });
      return;
    }
    $.Market.post(S.k === 'market' ? `[이적설] ${p.name}, ${$.Sim.josa(t.short, '과', '와')} 재계약 보류… "시장 평가 받아 보겠다"` : `[이적설] ${p.name}, ${$.Sim.josa(t.short, '과', '와')} 결별 수순?`,
      `${t.name}의 ${$.G.ROLE_KO[p.role] || ''} ${p.name}의 계약이 ${$.Fmt.dayLabel(p.contractEnd!)}에 끝난다. ${S.k === 'market' ? '선수 측은 재계약 협상을 미루고 FA 시장에서 평가를 받아 보겠다는 입장으로 알려졌다.' : '선수 측이 재계약에 소극적이라는 이야기가 흘러나온다.'}${S.why.length ? ` 업계에서는 ${S.why.join(' · ')} 문제를 이유로 꼽는다.` : ''}`, p.id);
  }));
});

}
// genmove.js 자리: 생성 선수 이적 · 2군 충원
export function install3() {
  const gen = () => $.Squad.gen(), my = () => $.App.state.teamId;

  // 계약: 생성 선수가 다른 팀으로 가면 소속을 옮긴다 · 우리가 다른 팀 생성 선수를 데려오면 우리 1군으로

  // 우리가 다른 팀 생성 선수(아카데미 · 2군 유망주)를 바이아웃으로 영입: 계약서는 생성 선수용(유스 기록에 만료일만)이라 Contract.sign을 거치지 않아
  //   돈은 나가고 계약은 갱신되는데 소속은 원래 팀 그대로였다 (베타 제보: BFX 아카데미 Aecesk). 이적이 끝나는 순간 우리 팀으로 옮긴다 (원래 자리 그대로)
  const take = (pid: any) => { const g = gen()[pid]; if (!g || g.org === my()) return; const lv = g.pro || (g.level === 'first' || g.level === 'cl' ? g.level : 'academy'); g.org = my(); delete g.pro; $.Squad.moves()[pid] = lv; };
  if (!flags.transfer && typeof $.Transfer !== 'undefined') { const comp0 = $.Transfer.complete.bind($.Transfer);   // 이적 모듈이 들어오면 Transfer.complete에서 (transfer.ts)
  $.Transfer.complete = function (pid: any) { const r = comp0(pid); take(pid); $.Squad.apply(); return r; }; }
  // 예전 세이브: 바이아웃을 내고도 원래 팀에 남아 있던 생성 선수를 데려온다 (한 번)
  const fixIn = () => {
    if ($.App.state.genFix2 || typeof $.Transfer === 'undefined') return; $.App.state.genFix2 = true;
    $.Transfer.bids().filter((b: any) => b.dir === 'in' && b.status === 'done' && gen()[b.pid] && gen()[b.pid].org !== my()).forEach((b: any) => take(b.pid));
  };
  // 예전 세이브: 바이아웃을 받고도 남아 있던 생성 선수는 사 간 팀으로 보낸다 (한 번)
  // 예전 세이브: 재계약이 남은 계약 끝에 덧붙어 생긴 지나치게 긴 계약(시즌 끝 + 4년 넘게)을 줄인다 (한 번)
  const fixLong = () => {
    if ($.App.state.ctFix1) return; const t = $.App.db.teams.find((x) => x.id === $.App.state.teamId); if (!t) return; $.App.state.ctFix1 = true;
    const cap = Contract.addYears(Contract.seasonEnd(t), 4), M = Contract.st().contracts || {};
    Object.values(M).forEach((c: any) => { if (c && c.end && c.end > cap) c.end = cap; });
    Object.values(gen()).forEach((g: any) => { if (g.contractEnd && g.contractEnd > cap) g.contractEnd = cap; });
  };
  const fixOld = () => {
    if ($.App.state.genFix1 || typeof $.Transfer === 'undefined') return; $.App.state.genFix1 = true;
    $.Transfer.bids().filter((b: any) => b.dir === 'out' && b.status === 'done' && gen()[b.pid] && gen()[b.pid].org === my()).forEach((b: any) => { const g = gen()[b.pid]; g.org = b.to; g.pro = 'first'; delete $.Squad.moves()[b.pid]; });
  };

  // 생성 선수 FA (0.3.12): 1군 · 2군 생성 선수의 계약이 끝나거나(만료 · 해지 · 상호 해지 · 방출) 풀리면 선수 기록을 지우지 않고 FA 시장으로 보낸다.
  //   예전에는 아카데미(3군) 방출 규칙(방출하면 사라짐)이 모든 생성 선수에게 적용돼, 키운 유망주를 내보내면 데이터가 통째로 지워졌다 (베타 제보)
  //   소속(org)을 'free'로 두고 명단 다시 짤 때 FA 명단에 넣는다. 다른 팀이 FA로 데려가면(Market.write → 이동 기록) 그 팀 1군으로 옮긴다
  const signedFa = () => {
    const M = Contract.st().moves || {};
    Object.values(gen()).forEach((g: any) => {
      if (g.org !== 'free') return;
      const to = M[g.id]; if (!to || to === 'free') return;
      if (to === my()) { g.org = my(); delete g.pro; $.Squad.moves()[g.id] = 'first'; }
      else if ($.App.db.teams.some((x: any) => x.id === to)) { g.org = to; g.pro = 'first'; }
    });
  };

  // 이동 기록(Contract.moves)을 생성 선수에게도 적용 (0.3.13): 트레이드 · AI 2군 콜업 · AI 만료 방출 · AI끼리 바이아웃은 이동 기록만 남기는데,
  //   이 기록은 실제 선수 명단(Contract.applyWorld)에만 적용돼 생성 선수는 움직이지 않았다
  //   (베타 제보: 트레이드하면 상대 선수만 오고 우리 생성 선수는 그대로 남음 · AI 팀 콜업 뉴스가 매일 반복되고 자리는 계속 빔)
  const genMoves = () => {
    const M = Contract.st().moves || {}, G2 = gen();
    Object.keys(M).forEach((pid) => {
      const g = G2[pid]; if (!g) return;
      const to = M[pid]; delete M[pid];
      if (to === 'free') { g.org = 'free'; delete g.pro; g.contractEnd = null; delete $.Squad.moves()[pid]; delete (Contract.st().contracts || {})[pid]; return; }   // 계약이 풀린 생성 선수는 FA 명단으로 (0.3.12 생성 선수 FA와 같은 규칙)
      if (to === my()) { g.org = to; delete g.pro; $.Squad.moves()[pid] = 'first'; }
      else { g.org = to; g.pro = 'first'; delete $.Squad.moves()[pid]; }
    });
  };
  // 명단 다시 짤 때: 다른 팀 소속 생성 선수를 그 팀 1군 · 2군에 넣는다 · FA 생성 선수는 FA 명단에
  const genPre = () => { if ($.App.db && $.App.state && $.App.state.teamId) { fixOld(); try { fixIn(); fixLong(); genMoves(); signedFa(); } catch (e: any) { console.warn('[ctFix]', e); } } };
  const genPost = () => {
    if (!$.App.db) return;
    const touched = new Set(), F = $.App.db.free;
    Object.values(gen()).forEach((g: any) => {
      if (g.org === 'free') {
        if ($.Squad.vanish(g)) { if (F) F.players = F.players.filter((x: any) => x.id !== g.id); delete gen()[g.id]; delete $.Squad.moves()[g.id]; delete (Contract.st().contracts || {})[g.id]; return; }   // 계약이 풀린 OVR 55 이하 생성 선수는 FA 명단에 남기지 않는다 (0.4.0: 만료 · 해지 · AI 방출 모두)
        if (!F || (typeof $.Life !== 'undefined' && $.Life.gone(g.id))) return;
        g.team = 'free'; g.free = true; g.level = 'first'; g.sub = false; g.contractEnd = null;
        if (!F.players.includes(g)) F.players.push(g);
        return;
      }
      if (g.org === my()) { g.free = false; g.team = my(); if (g._o) g._o = { ...g._o, team: my(), free: false }; return; }   // 우리 팀 생성 선수: FA에서 영입한 선수의 무소속 표시가 남아 계약이 '무소속 · 0원'으로 보이던 문제
      if (!g.pro) return;
      const t = $.App.db.teams.find((x: any) => x.id === g.org); if (!t) return;
      t.academy = (t.academy || []).filter((x: any) => x.id !== g.id);
      if (t.players.includes(g) || (t.cl || []).includes(g)) return;
      g.team = t.id; g.free = false; g.level = g.pro;
      (g.pro === 'cl' ? (t.cl ||= []) : t.players).push(g); touched.add(t);
    });
    touched.forEach((t: any) => { t.players.sort((a: any, b: any) => (b.ovr || 0) - (a.ovr || 0)); if (typeof $.MOCK !== 'undefined') $.MOCK.markSubs(t.players); });
  };
  if (flatSquad()) { sqx.genPre = genPre; sqx.genPost = genPost; }   // 선수단 모듈이 Squad.apply에서 차례대로 부른다 (squad.ts)
  else { const apply0 = $.Squad.apply.bind($.Squad); $.Squad.apply = function () { genPre(); apply0(); genPost(); }; }

  // 우리 2군 자동 충원 (0.3.5): 선수가 팀을 떠나 2군 포지션이 비면(바이아웃 · 만료 · 해지 · 방출) 바로 아카데미에서 그 포지션 최고 OVR을 올린다.
  //   아카데미에 없으면 유스를 새로 뽑아 올린다. 감독이 직접 콜업 · 강등한 경우는 건드리지 않는다. 2군 화면에서 끌 수 있다
  const fillMine = () => {
    const t = $.App.db.teams.find((x: any) => x.id === my()); if (!t || $.App.state.unemployed) return false;
    const cur = (t.cl || []).map((p) => p.id), moved = $.App.state.clSeenTeam && $.App.state.clSeenTeam !== t.id, seen = moved ? cur : $.App.state.clSeen;   // 팀을 옮긴 직후에는 옛 팀 명단과 비교하지 않는다
    const R = ($.App.state.clSeenRole ||= {}), R0: Dict = { ...R };   // 방출한 생성 선수도 포지션을 알 수 있게 (기록이 지워져도). 지난번 2군 명단의 포지션
    Object.keys(R).forEach((id) => { if (!cur.includes(id)) delete R[id]; }); (t.cl || []).forEach((p) => { R[p.id] = p.role; });
    $.App.state.clSeen = cur; $.App.state.clSeenTeam = t.id; if ($.App.state.clAuto === false) return false;
    const onTeam = (id: string) => [...t.players, ...(t.cl || []), ...(t.academy || [])].some((p) => p.id === id);
    const gone = !seen ? $.G.ROLES.filter((r) => !(t.cl || []).some((p) => p.role === r)) : seen.filter((id: string) => !cur.includes(id) && !onTeam(id)).map((id: string) => { const g = gen()[id], h = $.Player.find(id); return (g || (h && h.p) || {}).role || R0[id]; }).filter((r: string) => $.G.ROLES.includes(r));   // 처음(예전 세이브 · 새 커리어)에는 지금 빈 포지션을 한 번 채운다
    let did = false;
    [...new Set(gone)].forEach((role: any) => {
      if ((t.cl || []).some((p: any) => p.role === role)) return;
      let g = (t.academy || []).filter((x: any) => x.role === role).sort((a: any, b: any) => (b.ovr || 0) - (a.ovr || 0))[0], fresh = false;
      if (!g) { g = $.Squad.youth(t, `mycl-${$.Clock.today()}-${role}`, [17, 20], [52, 66], role); fresh = true; }
      $.Squad.moves()[g!.id] = 'cl'; did = true;
      $.Inbox.push({ from: { name: '2군 코치', role: 'coach' }, subject: `2군 ${$.G.ROLE_KO[role] || role} 공백 — ${g!.name} 콜업`, body: `2군 ${$.G.ROLE_KO[role] || role} 자리가 비어 ${fresh ? `새로 뽑은 유스 ${g!.name}(${g!.age}세)` : `아카데미의 ${g!.name}(${g!.age}세)`} 선수를 올렸습니다.\n\n(2군 화면의 '자동 충원'으로 끌 수 있습니다)` });
    });
    return did;
  };
  (window as any).ClAuto = {
    btn() { const on = $.App.state.clAuto !== false; return `<button class="btn-ghost btn-sm" style="margin-left:10px" onclick="App.state.clAuto=${on ? 'false' : 'true'};Router.go(Router.current())" title="2군 선수가 팀을 떠나 포지션이 비면 아카데미에서 바로 올립니다">자동 충원 ${on ? '켜짐' : '꺼짐'}</button>`; },
  };
  // 자동 충원: 명단을 짠 뒤 비는 2군 포지션을 채우고, 채웠으면 안쪽 명단 짜기를 한 번 더 (sq: Squad, inner: 안쪽 명단 짜기)
  const clFill = (sq: any, inner: any) => { if (sq._fill || !$.App.db || !$.App.state.teamId) return; sq._fill = true; try { if (fillMine()) inner(); $.App.state.clSeen = (($.App.db.teams.find((x) => x.id === my()) || {}).cl || []).map((p) => p.id); } catch (e: any) { console.warn('[clAuto]', e); } finally { sq._fill = false; } };
  if (flatSquad()) sqx.clFill = clFill;
  else { const apply1 = $.Squad.apply; $.Squad.apply = function () { apply1.call(this); clFill(this, () => apply1.call(this)); }; }

  // 다른 팀 2군 충원: 비는 포지션은 그 팀 아카데미에서 같은 포지션 최고 OVR을 올리고, 없으면 유스를 새로 뽑는다
  $.Engine.on((today: any) => {
    if (!$.App.db || !$.App.state.teamId) return;
    let changed = false;
    $.App.db.teams.forEach((t: any) => {
      if (t.id === my() || !t._base || !t._base.cl || !t._base.cl.length) return;   // 원래 2군이 있는 팀만
      const miss = [...new Set(t._base.cl.map((p: Player) => p.role))].filter((r: any) => $.G.ROLES.includes(r) && !(t.cl || []).some((p: any) => p.role === r));   // 원래 있던 포지션이 빈 경우만
      const ups: { g: Player; role: string }[] = [];
      miss.forEach((role: any) => {
        let g = (t.academy || []).filter((x: any) => x.role === role && x.gen).sort((a: any, b: any) => (b.ovr || 0) - (a.ovr || 0))[0];
        if (!g && !($.Squad.NATION || {})[t.league]) return;
        if (!g) g = $.Squad.youth(t, `cl-${today}-${role}`, [17, 20], [52, 66], role);
        g.org = t.id; g.pro = 'cl'; changed = true; ups.push({ g, role });
      });
      // 팀마다 하루 한 건으로 묶는다 (예전에는 선수마다 한 건이라 스토브리그 뉴스의 5분의 1이 2군 콜업이었다)
      if (ups.length && t.league === 'LCK') $.Market.post(`${t.short} 2군, ${ups.map((x) => x.g.name).join(' · ')} 콜업`, `${$.Sim.josa(t.name, '이', '가')} 비어 있던 2군 자리를 채웠습니다.\n\n${ups.map((x) => `${$.G.ROLE_KO[x.role] || x.role} ${x.g.name} (${x.g.age}세)`).join('\n')}`, ups[0]!.g.id);
    });
    if (changed) $.Squad.apply();
  });
}
// prospect.js 자리: 아카데미 영입 문의 · AI의 보호 선수 영입 · 예전 세이브 복구
export function install4() {
  // 아카데미 영입 제안: 무조건 거절 대신 — 보호 선수는 '보호 바이아웃을 내면 데려갈 수 있다', 나머지는 일반 제안
  const pi0 = $.Squad.poachInfo.bind($.Squad);
  $.Squad.poachInfo = function (g: Player) { const I = pi0(g); I.locked = false; return I; };
  const poach0 = $.Squad.poach.bind($.Squad);
  $.Squad.poach = function (gid: string) {
    const g = this.gen()[gid], from = g && $.App.db.teams.find((t) => t.id === g.org);
    if (!g || !from || !Prospect.on(g, from) || $.App.state.unemployed) return poach0(gid);
    openProtectedYouth(g, from, Contract.of(g, from).buyout, () => { setTimeout(() => $.Transfer.open(g.id), 30); });
  };

  // 다른 구단이 보호 선수를 빼 가는 일은 드물게: AI는 자금이 넉넉하고 그 포지션이 급할 때만 (원래 판정 위에 15%)
  if (!flags.transfer && typeof $.Transfer !== 'undefined') {   // 이적 모듈이 들어오면 Transfer.bidFor에서 (transfer.ts)
    const bid0 = $.Transfer.bidFor.bind($.Transfer);
    $.Transfer.bidFor = function (today: any) {
      const of1 = Contract.of;
      Contract.of = function (p: any, t: any) { const c = of1.call(this, p, t); return c.protect && $.G.rand(p.id + today, 'pt') > .15 ? { ...c, buyout: null, core: true } : c; };
      try { return bid0(today); } finally { Contract.of = of1; }
    };
  }
  if (!flags.market && typeof $.Market !== 'undefined' && $.Market.poach) {   // 시장 모듈이 들어오면 Market.poach에서 (market.ts)
    const mp0 = $.Market.poach.bind($.Market);
    $.Market.poach = function (t: any, g: any, today: any) {
      const of1 = Contract.of;
      Contract.of = function (p: any, x: any) { const c = of1.call(this, p, x); return c.protect && $.G.rand(p.id + today + t.id, 'mpt') > .1 ? { ...c, buyout: null, core: true } : c; };
      try { return mp0(t, g, today); } finally { Contract.of = of1; }
    };
  }

  // 0.3.3~0.3.7 세이브: 1군 주전이 됐다는 이유로 지워진 보호를 되살린다 (그 뒤로 재계약하지 않았으면). '유망주 보호 해제' 메시지로 찾는다 (한 번)
  const restore = () => {
    if ($.App.state.protFix2 || !$.App.state.teamId || typeof $.Inbox === 'undefined' || !$.App.db) return; $.App.state.protFix1 = $.App.state.protFix2 = true;   // 0.3.11: 만 21세로 풀린 보호까지 (0.3.10에서 이미 돌았던 세이브도 한 번 더)
    const t = $.Roster.team(); if (!t) return; const back: any[] = [];
    $.Inbox.list().filter((m: Message) => / 유망주 보호 해제$/.test(m.subject || '') && /1군 주전이 되어|만 21세가 되어/.test(m.body || '')).forEach((m: any) => {
      const name = m.subject.replace(/ 유망주 보호 해제$/, ''), p = [...t.players, ...(t.cl || []), ...(t.academy || [])].find((x) => x.name === name);
      if (!p || Prospect.st()[p.id]) return;
      const c = Contract.st().contracts[p.id]; if (c && c.signed && m.date && c.signed >= m.date) return;   // 그 뒤 재계약했으면 그대로
      Prospect.lock(p); back.push(p.name);
    });
    if (back.length) $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `유망주 보호 복구 — ${back.join(', ')}`, body: `${back.join(', ')} 선수의 유망주 보호 바이아웃을 되살렸습니다.\n\n보호는 계약 조항이라 1군 주전이 돼도 풀리지 않고, 재계약 · 만료 · 이적 때 끝납니다. 예전 버전에서 잘못 풀렸던 것을 바로잡았습니다.` });
  };
  if (flatSquad()) sqx.protFix = restore;   // 선수단 모듈이 Squad.apply 끝에서 (squad.ts)
  else { const ap = $.Squad.apply.bind($.Squad); $.Squad.apply = function (...a: any[]) { const r = ap(...a); try { restore(); } catch (e: any) { console.warn('[protFix]', e); } return r; }; }
  // (0.3.8) 보호는 계약 조항이라 1군 주전 · 21세가 돼도 풀지 않는다 — 재계약 · 만료 · 이적 때 끝난다
}
