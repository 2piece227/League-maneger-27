// 구단 · 코치 능력치 · 이사회 · 트레이드 · 이사회 회의실 · 명성 변화 (3.0.0 7단계): 옛 js/coaches.js + club.js + board.js + boardmeet.js + fame2.js
//   한 벌로 편 것: Club.budget(옛 boardmeet 연봉 예산 조율) · Board.meet(옛 boardmeet 회의실) · Board.fire(옛 fame2 감독 교체) · Trade.swap(옛 contract2 선수 마음 정리)
//   다른 모듈에서 편 것: Transfer.complete의 이사회 영입 예산(transfer.ts) · Season.today의 무직 처리(season.ts)
//   그대로 감싸는 것: Engine.switchTeam · Game.start · Neg.finish · Awards.give (그 파일을 옮길 때) · 화면(Club.board · Views · Engine.continue)은 10단계
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import { rulesAt } from '../rules';
import type { Player, Team, LeagueEvent, ScheduledMatch } from '../types/game';
import type { DraftState } from '../draft/types';
import type { Dict } from '../engine/types';
import { flags } from './flags';
import { openSponsorOffers, openTrade, showBoard, showFinance, showHistory, showMeeting, showSalaryCap, showSponsors, showStaff } from '../ui/react';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['$', 'App', 'Awards', 'Career', 'Clock', 'Cond', 'Contract', 'Draft', 'Engine', 'Faces', 'Fame', 'Fantasy', 'Fin', 'Fmt', 'G', 'Game', 'Ident', 'Inbox', 'MOCK', 'Manager', 'Market', 'Mastery', 'MatchLock', 'Meet', 'Neg', 'Persona', 'Player', 'Portal', 'Rel', 'Results', 'Rivalry', 'Roster', 'Router', 'Schedule', 'Season', 'Sim', 'Squad', 'Store', 'Stove', 'Transfer', 'UI', 'Views', 'World'] as const;
export function link(env: Env) { $ = env; flags.club = true; }

// ---------- js/coaches.js ----------
export const Coach: Dict = {
  HEAD: 1.15,
  STATS: [['draft', '밴픽'], ['manage', '선수 관리'], ['tactic', '전술'], ['develop', '육성']],
  // 특성: [이름, 설명, 분야]
  TRAITS: {
    'daedaedae': ['대대대', 'Bo5에서 승률이 올라갑니다', 'tactic', true],
    'c-lang': ['C언어', '선수의 육성 속도가 빨라집니다', 'develop', true],
    'fearless-pro': ['피어리스 전문가', '세트가 진행될수록 밴픽이 나아집니다', 'draft'],
    'sure-plan': ['확실한 플랜', '1세트 밴픽이 뛰어납니다', 'draft'],
    'dice': ['주사위', '시리즈마다 밴픽 역량이 ×0.7 · ×1.0 · ×1.3 중 하나로 바뀝니다', 'draft'],
    'insight': ['통찰력', '메타 변화를 빨리 캐치합니다', 'draft'],
    'red-side': ['후픽 장인', '레드 진영(후픽)에서 밴픽이 나아집니다', 'draft'],
    'joker': ['조커픽', '선수가 잘하는 비주류 챔피언을 더 자주 꺼냅니다', 'draft'],
    'pillar': ['정신적 지주', '사기가 잘 떨어지지 않습니다', 'manage'],
    'comeback-will': ['절치부심', '연패에 빠질 확률이 줄어듭니다', 'manage'],
    'win-streak': ['승승장구', '연승을 이어 갈 확률이 올라갑니다', 'manage'],
    'mood-maker': ['분위기 메이커', '팀합이 좋아집니다', 'manage'],
    'veteran-care': ['베테랑 관리', '노장 선수의 기량 하락이 느려집니다', 'manage'],
    'zhuge': ['제갈량', '전술 역량이 오릅니다', 'tactic'],
    'big-stage': ['큰 무대 체질', '플레이오프 · 국제대회에서 전술이 나아집니다', 'tactic'],
    'comeback-arch': ['역전의 설계자', '골드가 뒤질 때 팀 판단이 나아집니다', 'tactic'],
    'teamfight': ['한타 설계자', '대규모 교전에서 강해집니다', 'tactic'],
    'macro-god': ['운영의 신', '공성 · 오브젝트 판단이 과감하고 정확해집니다', 'tactic'],
    'cl-master': ['2군 장인', '2군 · 아카데미 선수가 빨리 성장합니다', 'develop'],
    'scout-eye': ['유망주 감별사', '잠재력 평가가 정확하고, 좋은 유스가 더 자주 들어옵니다', 'develop'],
    'pool-wide': ['챔프폭 확장', '선수들의 챔피언 숙련도가 빨리 오릅니다', 'develop'],
    'network': ['인맥왕', '영입 · 재계약 협상에서 선수가 우리 팀을 더 좋게 봅니다', 'any'],
    'star': ['스타 코치', '팬 · 스폰서 인기가 올라 스폰서 수입이 늘어납니다', 'any'],
  },
  data: {},
  load(manual: any, auto: any) {
    this.data = { ...((auto || {}).coaches || {}) };
    Object.entries((manual || {}).coaches || {}).forEach(([id, v]: any) => { this.data[id] = { ...(this.data[id] || {}), ...v }; });
    this._c = {};
  },
  // 코치 한 명 (자료가 없으면 팀 명성 기준으로 고정 생성)
  of(s: Player, t: Team) {
    if (!s) return null;
    const d = this.data[s.id]; if (d) return d;
    const fame = typeof $.Fame !== 'undefined' ? $.Fame.team(t || $.App.db.teams.find((x) => x.id === s.team)) : 50, r = $.Ident.rng('coach:' + s.id), base = 6 + fame * .08;
    const o: Dict = { traits: [], head: false }; this.STATS.forEach(([k]: any) => { o[k] = Math.max(3, Math.min(18, Math.round(base + (r() - .5) * 6))); });
    return (this.data[s.id] = o);
  },
  // 헤드 코치: 헤드 표시가 있는 코치(여럿이면 능력치 합이 큰 쪽), 없으면 명단 첫 번째.
  //   플레이어 팀은 감독(플레이어)이 헤드 코치 자리라 스태프는 모두 일반 코치 (헤드 보정은 AI 구단만 — 난이도)
  mine(t: Team) { return !!t && t.id === $.App.state.teamId && !$.App.state.unemployed; },
  headOf(t: any) {
    const st = (t && t.staff) || []; if (!st.length || this.mine(t)) return null;
    const sum = (s: any) => { const c = this.of(s, t); return this.STATS.reduce((a: any, [k]: any) => a + c[k], 0); };
    const hs = st.filter((s: Player) => this.of(s, t).head); return (hs.length ? hs : [st[0]]).sort((a: any, b: any) => sum(b) - sum(a))[0];
  },
  val(s: Player, t: Team, k: string) { const c = this.of(s, t); return (c[k] || 10) * (s === this.headOf(t) ? this.HEAD : 1); },
  // 팀 코칭 (분업): { draft, manage, tactic, develop, by: { k: 코치 }, traits: Set, head }
  team(t: Team) {
    if (!t) return { draft: 6, manage: 8, tactic: 8, develop: 8, by: {}, traits: new Set(), head: null };
    let key = t.id + ':' + (this.mine(t) ? 'me' : '') + ':'; const SF = t.staff || [];   // 예전 map · join과 같은 문자열 (배열을 만들지 않는다)
    for (let i = 0; i < SF.length; i++) key += (i ? ',' : '') + (SF[i]!.id ?? '');
    if (this._c[key]) return this._c[key];
    const o: Dict = { by: {}, traits: new Set(), head: this.headOf(t) };
    this.STATS.forEach(([k]: any) => { let best: any = null, v = 6; (t.staff || []).forEach((s: Player) => { const x = this.val(s, t, k); if (x > v) { v = x; best = s; } }); o[k] = Math.round(v * 10) / 10; o.by[k] = best; });
    (t.staff || []).forEach((s: Player) => (this.of(s, t).traits || []).forEach((x: string) => o.traits.add(x)));
    if (o.traits.has('zhuge')) o.tactic += 2;   // 제갈량
    return (this._c[key] = o);
  },
  has(t: Team, x: string) { return !!t && this.team(t).traits.has(x); },
  teamOf(p: Player) { const id = p.loan ? p.loan.to : p.gen ? (p.org || p.team) : p.team; return $.App.db.teams.find((t) => t.id === id) || null; },

  // ---------- 효과 ----------
  // 밴픽 역량 (그 세트 상황 포함): 주사위 · 피어리스 전문가 · 확실한 플랜 · 후픽 장인
  draftR(S: DraftState, k: string) {
    const t = $.Draft.side(S, k), c = this.team(t); let r = c.draft;
    if (c.traits.has('dice')) r *= [.7, 1, 1.3][Math.floor($.G.rand((S.series && S.series.key) + ':' + t.id, 'dice') * 3)]!;
    if (c.traits.has('fearless-pro')) r += Math.min(3, ((S.game || 1) - 1) * 1);
    if (c.traits.has('sure-plan') && (S.game || 1) === 1) r += 3;
    if (c.traits.has('red-side') && k === 'R') r += 2;
    return Math.max(1, Math.min(26, r));
  },
  // 공식 경기 정보 (key = 경기 id)
  matchOf(key: string) { if (!key || typeof $.Schedule === 'undefined' || !$.Schedule.all) return null; const M = (this._m ||= {}); if (!(key in M)) M[key] = $.Schedule.all.find((m) => m.id === key) || null; return M[key]; },
  bigStage(key: string) { const m = this.matchOf(key), e = m && $.Schedule.eventOf(m); return !!e && (e.league === 'INTL' || e.kind === 'playoffs'); },
  // 경기 전술 값 (경기 상황 포함): 큰 무대 · 대대대(Bo5) · 절치부심/승승장구(연패 · 연승 중)
  tacticFor(t: Team, key: string, bo: number) {
    const c = this.team(t); let v = c.tactic;
    if (c.traits.has('big-stage') && this.bigStage(key)) v += 2;
    if (c.traits.has('daedaedae') && bo === 5) v += 3;
    const st = typeof $.Cond !== 'undefined' ? ($.Cond.st().streak || {})[t.id] || 0 : 0;
    if (c.traits.has('comeback-will') && st <= -2) v += 2;
    if (c.traits.has('win-streak') && st >= 2) v += 1.5;
    return v;
  },
  // 사기 변화 배율 (선수 관리 · 정신적 지주)
  moraleMul(t: Team, v: number) { const c = this.team(t); return v < 0 ? Math.max(.3, (1.3 - c.manage / 20 * .6) * (c.traits.has('pillar') ? .6 : 1)) : .8 + c.manage / 20 * .4; },
  // 성장 배율 (육성 · C언어 · 2군 장인). 2군 · 아카데미는 2군 코치진 육성도 본다
  devMul(p: Player, lv: string) {
    const t = this.teamOf(p); if (!t) return 1;
    const c = this.team(t); let d = c.develop;
    if (lv !== 'first') (t.clStaff || []).forEach((s: Player) => { d = Math.max(d, (this.of(s, t).develop || 0)); });
    let m = .7 + d / 20 * .6;
    if (c.traits.has('c-lang')) m *= 1.25;
    if (c.traits.has('cl-master') && lv !== 'first') m *= 1.3;
    return m;
  },
};

// ---------- js/club.js ----------
export const Club: Dict = {
  team() { return $.Roster.team(); },
  today() { return $.Clock.today(); },
  r(t: any, k: any) { return $.G.rand(t.id, k); },
  // 시즌 예산(억 원): 재정 등급·리그 기준, 시작 시점 선수 연봉의 1.5배 이상
  // 재정 등급이 기준. 시작 연봉이 그보다 크면 그 연봉의 1.1배까지만 인정한다 (예전에는 1.5배라 연봉이 큰 팀일수록 예산도 커졌다)
  //   1.1.0 새 커리어(econV2): 시작 연봉 + 재정 여유. 여유 = min(시작 연봉 × (H−1), 재정 × 4억) + 3억 (리그 배율). 리그 기준 바닥이 따로 있다
  //     (예전 공식은 재정 바닥이 커서 연봉이 20억인 BFX · DNS도 연봉 여유가 50~75억이었다 — 디스코드 피드백 2026-12-07)
  //     H(재정 1~5) = 1.05 · 1.1 · 1.18 · 1.27 · 1.36. 성적 · 명성에 따른 증감은 모기업 지원 배율(js/finance3.js)이 budgetMul로 붙인다
  pay0(t: Team) { const k = $.App.state && $.App.state.econV2 ? '_pay0e' : '_pay0'; return (t[k] ||= (t._base ? t._base.players : t.players).reduce((s: number, p: Player) => s + $.Contract.base(p, t).salary, 0)); },
  // 2027 로스터 연봉 (2026-12-16 베타 피드백: 하위권 팀이 너무 여유롭다): 예산 기준을 시작 로스터(2026) 대신 2027 공식 스토브 결과 로스터로.
  //   BFX처럼 2026 주전이 다 떠나고 싼 선수로 채운 팀이 옛 연봉 기준 예산을 그대로 들고 시작해 연봉 여유가 30억 가까이 남던 문제.
  //   데이터에 없는 선수가 들어온 포지션은 리그 연봉 중간값 · 그 팀이 원래 쓰던 1인당 연봉 중 작은 쪽으로 채운다. 한 번 계산해 두고 바뀌지 않는다 (세이브의 bud27 = 새 커리어만)
  pay27(t: Team) {
    if (t._pay27 != null) return t._pay27;
    const R = (typeof $.Stove !== 'undefined' && $.Stove.D && $.Stove.D.result) || {}, T = $.App.db.teams, first = new Set(T.map((x) => x.id)), by: Dict = {};
    const add = (p: Player, cur: string | null) => { if (!p || p.role === 'COACH') return; const r = R[p.id], to = r && r.to !== undefined ? r.to : cur; if (first.has(to)) (by[to] ||= []).push(p); };
    T.forEach((x) => { const B = x._base || { players: x.players, cl: x.cl || [] }; B.players.forEach((p: Player) => add(p, x.id)); (B.cl || []).forEach((p: Player) => add(p, null)); });
    const F = $.App.db.free; ((F && (F._base || F.players)) || []).forEach((p: Player) => add(p, null));
    const med: Dict = {}; T.forEach((x) => (by[x.id] || []).forEach((p: Player) => (med[x.league] ||= []).push($.Contract.base(p, x).salary)));
    Object.values(med).forEach((a: number[]) => a.sort((a: number, b: number) => a - b));
    T.forEach((x) => { const L = by[x.id] || [], m = med[x.league] || [1], n0 = ((x._base || x).players || []).filter((p: Player) => p.role !== 'COACH').length, fill = Math.min(m[Math.floor(m.length / 2)], this.pay0(x) / Math.max(5, n0));   // 빈 자리: 리그 중간값과 그 팀이 원래 쓰던 1인당 연봉 중 작은 쪽
      x._pay27 = L.reduce((s: number, p: Player) => s + $.Contract.base(p, x).salary, 0) + $.G.ROLES.filter((r) => !L.some((p: Player) => p.role === r)).length * fill; });
    return t._pay27;
  },
  base0(t: Team) { return $.App.state && $.App.state.bud27 && !(typeof $.Fantasy !== 'undefined' && $.Fantasy.on && $.Fantasy.on()) ? this.pay27(t) : this.pay0(t); },
  budgetV2(t: Team) {
    const L = ({ LCK: 1, LPL: 1.3, LEC: .6, LCS: .7 } as Dict)[t.league] || 1, f = Math.max(1, Math.min(5, Math.round(t.fin || 2))), p0 = this.base0(t);
    const extra = Math.min(p0 * ([1.05, 1.1, 1.18, 1.27, 1.36][f - 1]! - 1), f * 4 * L) + 3 * L, floor = (f * 3 + 10) * L;
    return Math.round(Math.max(floor, p0 + extra) / .65 * (typeof $.Fin !== 'undefined' ? $.Fin.budgetMul(t) : 1));
  },
  budgetBase(t: Team) { if ($.App.state && $.App.state.econV2) return this.budgetV2(t); return Math.round((Math.round(Math.max(((t.fin || 2) * 40 + 30) * (({ LCK: 1, LPL: 1.3, LEC: .6, LCS: .7 } as Dict)[t.league] || 1), this.pay0(t) / .65 * 1.02))) * (typeof $.Fin !== 'undefined' ? $.Fin.budgetMul(t) : 1)); },   // 잔고 배율 (js/finance.js): 적자면 줄고 넉넉하면 는다
  // 최종: 이사회 회의실에서 조율한 연봉 예산(배율 · 증감)을 우리 팀 예산에 (옛 boardmeet). 연봉 한도(65%)가 조율한 만큼 늘거나 준다
  budget(t: Team) {
    const m = $.Persona && $.Persona._hold && $.Persona._hold.budget; if (!m) return this.budgetNow(t);
    let v = m.get(t); if (v === undefined) m.set(t, v = this.budgetNow(t)); return v;
  },
  budgetNow(t: Team) { return Math.round(Club.budgetBase(t) * Club._bmMul(t) + Club._bmAdd(t) / .65); },
  _bud0(t: Team) { return Club.budgetBase(t); },
  _bmMul(t: Team) { const c = $.App.state.mgrContract; return t && t.id === $.App.state.teamId && c && c.team === t.id && c.budget && c.budget.wageMul ? c.budget.wageMul : 1; },
  _bmAdd(t: Team) { const c = $.App.state.mgrContract; return t && t.id === $.App.state.teamId && c && c.team === t.id && c.budget && c.budget.wageAdd ? c.budget.wageAdd : 0; },
  // 오늘로 계약이 끝나는 선수 (재정 화면용): 커리어 첫날(11/16)에는 2026 계약이 그날 끝나 연봉에 잡혀 있어, 2027 기준 예산보다 크게 넘친 것처럼 빨간 경고가 떴다
  expiring(t: Team) { const d = $.Clock.today(), L = t.players.filter((p: Player) => { const c = $.Contract.of(p, t); return c && c.end && c.end <= d; }); return { n: L.length, pay: L.reduce((s: any, p) => s + $.Player.salary(p, t), 0) }; },
  // 재정 화면의 연간 수지도 오늘 끝나는 계약은 빼고 본다 (첫날 '연 예상 수지 −11억'처럼 끝나는 2026 연봉 기준으로 빨갛게 뜨던 것)
  annualNow(t: Team) { const d = $.Clock.today(), keep = t.players, L = keep.filter((p: Player) => { const c = $.Contract.of(p, t); return !(c && c.end && c.end <= d); }); if (L.length === keep.length) return $.Fin.annual(t); t.players = L; try { return $.Fin.annual(t); } finally { t.players = keep; } },
  wageRoom(t: Team) {
    const m = $.Persona && $.Persona._hold && $.Persona._hold.room; if (!m) return this.budget(t) * .65 - this.payroll(t);
    let v = m.get(t); if (v === undefined) m.set(t, v = this.budget(t) * .65 - this.payroll(t)); return v;
  },
  payroll(t: Team) { return t.players.reduce((s: number, p: Player) => s + $.Player.salary(p, t), 0); },
  staffPay(t: Team) { return (t.staff || []).reduce((s: number, p: Player) => s + $.Player.salary(p, t), 0); },
  money: (v: number) => $.Player.money(v),

  // ---------- 재정 ---------- (화면: ui/react/screens/club/Finance.tsx)
  async finance(el: HTMLElement) { await Promise.all([$.Portal.ready, $.Mastery.load()]); showFinance(el, Club); },
  financeData() {
    const t = this.team(), year = this.annualNow(t), bal = $.Fin.bal(t), S = $.Fin.st(), hist = (S.hist || []).slice(-12), net = year.ti - year.te, month = $.Clock.today().slice(0, 7);
    const contract = Board.contract(), ending = this.expiring(t), total = contract && contract.budget ? contract.budget.transfer : null;
    // 잔고 추이: 정산 기록 + 앞으로 12개월 예상 (지금 수지 그대로 가면)
    const past = hist.length ? hist.map((x: any) => ({ m: x.m, v: x.bal, real: true })) : [{ m: month, v: bal, real: true }], last = past.at(-1);
    const future = Array.from({ length: 12 }, (_: any, k) => { const d = new Date(last.m + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + k + 1); return { m: d.toISOString().slice(0, 7), v: last.v + net / 12 * (k + 1), real: false }; });
    // 선수 굿즈 매출 상위 5명
    const L = $.Fin.LG[t.league] || 1, goods = t.players.map((p: Player) => [p, $.Fin.goods(p) * L]).filter((x: any) => x[1] > 0).sort((a: any, b: any) => b[1] - a[1]).slice(0, 5);
    return { t, year, bal, hist, net, month, contract, goods, lastNet: hist.length ? hist.at(-1).net : net / 12, redMonths: S.neg[t.id] || 0, wage: this.payroll(t) - ending.pay, wageLim: Club.budget(t) * .65, ending: ending.n,
      transfer: total != null ? { left: Board.transferLeft(), total } : null, trust: Math.round($.World.rel().board), trend: [...past, ...future],
      sponsors: $.Fin.ensure(t).filter(Boolean).sort((a: any, b: any) => b.value - a.value).slice(0, 5), ledger: ($.World.ledger() || []).slice(-6).reverse() };
  },

  // ---------- 샐러리캡 ----------
  CAP: { LCK: { cap: 40, rule: '상위 5인 연봉 합산', tiers: [[40, 60, '25%'], [60, 80, '35%'], [80, 100, '50%'], [100, 999, '60%']] }, LEC: { cap: 23, rule: 'SFR · 선수단 지출 상한 (환산)', tiers: [[23, 999, '초과분 제재']] } },
  // 상위 5인 합산(LCK) → 구간별 부담금. extra: 이 선수의 연봉을 바꿔 넣어 계산 (협상 중 미리보기)
  tax(t: Team, extra: any) {
    const C = this.CAP.LCK, pays = t.players.filter((p: Player) => !extra || p.id !== extra.pid).map((p: Player) => $.Player.salary(p, t));
    if (extra) pays.push(extra.salary);
    const used = pays.sort((a: number, b: number) => b - a).slice(0, 5).reduce((s: number, v: number) => s + v, 0);
    const tax = t.league !== 'LCK' || !this.capOn('LCK') ? 0 : C.tiers.reduce((s: number, [a, b, r]: any) => s + Math.max(0, Math.min(used, b) - a) * parseFloat(r) / 100, 0);
    return { used, tax: Math.round(tax * 10) / 10 };
  },
  capOn(league: string): boolean { return rulesAt($.Clock.today()).salaryCap.includes(league); },   // 레거시: 제도가 생기기 전에는 없다
  capRules(L: { id: string; rules: string[] } | undefined): string[] { return !L ? [] : !this.CAP[L.id] || this.capOn(L.id) ? L.rules : [`${$.Clock.today().slice(0, 4)}년에는 아직 연봉 상한 제도가 없습니다`]; },
  async cap(el: HTMLElement) { await Promise.all([$.Portal.ready, $.Mastery.load()]); showSalaryCap(el, Club); },
  capData() {
    const t = this.team(), L = $.App.db.leagues.find((l) => l.id === t.league), pays = t.players.map((p: Player) => ({ p, v: $.Player.salary(p, t) })).sort((a: any, b: any) => b.v - a.v);
    return { t, rules: this.capRules(L), cap: this.capOn(t.league) ? this.CAP[t.league] : null, pays, used: (t.league === 'LCK' ? pays.slice(0, 5) : pays).reduce((s: number, x: any) => s + x.v, 0), tax: this.tax(t).tax };
  },

  // ---------- 코칭스태프 ----------
  async staff(el: HTMLElement) { await $.Portal.ready; showStaff(el, Club); },

  // ---------- 스폰서 ---------- (js/finance.js)
  sponsorRows(t: Team) { return $.Fin.ensure(t).map((d: any, i: number) => d ? { slot: $.Fin.SLOTS[i][0], cat: $.Fin.SLOTS[i][1], st: d.end.slice(0, 4) <= $.Clock.today().slice(0, 4) ? 'talk' : 'ok', value: d.value, end: d.end, name: $.Fin.label(t, d), d } : { slot: $.Fin.SLOTS[i][0], cat: $.Fin.SLOTS[i][1], st: 'vacant', value: 0 }); },
  async sponsors(el: HTMLElement) { await $.Portal.ready; showSponsors(el, Club, this.findSponsor); },
  findSponsor(slot: number, redraw: any) {
    const t = Club.team(), L = $.Fin.offers(t, slot);
    if (!L) { $.UI.toast('이 자리는 최근에 알아봤습니다. 30일 뒤 다시 찾을 수 있습니다'); return; }
    openSponsorOffers(slot, L, (d: any) => { $.Fin.ensure(t)[slot] = d; delete ($.Fin.st().pend || {})[slot]; $.UI.toast('스폰서 계약을 맺었습니다'); redraw(); });
  },

  // ---------- 이사회 기대치 ----------
  // 이사회 기대 문구: 우리 팀은 이사회 회의에서 정한 목표, 다른 팀은 구단 위상 기준 (회의에서 목표를 바꿔도 화면마다 처음 문구가 남아 서로 달랐다)
  goalOf(t: Team): string { const c = $.App.state.mgrContract, g = c && c.team === t.id && t.id === $.App.state.teamId && !$.App.state.unemployed && c.goal; return g && g.text ? `${g.text} (리그 ${g.rank}위${g.rank > 1 ? ' 안' : ''})` : t.boardGoal || ''; },
  // 목표별 현재 상태 [문구, 클래스(seeking 좋음 · unstable 주의 · vacant 위험 · stable 보통)]
  boardStatus(t: Team) {
    const Y = $.Schedule.season(), mine = $.Results.list.filter((m: any) => m.cur && String(m.e).startsWith(Y + ':') && (m.t1 === t.id || m.t2 === t.id));
    if (!mine.length) return null;
    const cur = $.Results.current(t.league), rows = $.Results.officialTable(t.league, cur.ids), i = rows.findIndex((r: any) => r.t.id === t.id), r = rows[i];
    const n = rows.length, cut = Math.ceil(n * .6);
    const league = !r ? ['기록 없음', 'stable'] : [`${i + 1}위 · ${r.w}승 ${r.l}패 (${cur.name.replace(/ \d{4}$/, '')})`, i < Math.ceil(n * .3) ? 'seeking' : i < cut ? 'stable' : i < n - 2 ? 'unstable' : 'vacant'];
    const intl = Object.entries($.App.state.brk || {}).filter(([id, l]: any) => id.startsWith(Y + ':') && ($.Schedule.byEvent[id] || {}).league === 'INTL' && l.includes(t.id)).map(([id]: any) => $.Schedule.byEvent[id]!.name);
    const won = Object.entries($.App.state.champs || {}).filter(([id, w]) => id.startsWith(Y + ':') && w === t.id).map(([id]) => $.Schedule.byEvent[id]!.name);
    const pay = this.payroll(t), lim = this.budget(t) * .65;   // 재정 화면 · 매달 점검과 같은 기준 (여기만 전체 예산을 보여 줘 숫자가 달랐다)
    const all = mine.length, w = mine.filter((m: any) => $.Results.won(m, t.id)).length;
    return {
      league, intl: intl.length ? [`${intl.join(' · ')} 진출`, 'seeking'] : ['아직 진출 없음', 'stable'],
      fin: [`선수 연봉 ${this.money(pay)} / 한도 ${this.money(lim)}`, pay > lim ? 'vacant' : pay > lim * .92 ? 'unstable' : 'seeking'],
      youth: [`2군 출신 1군 ${t.players.filter((p: any) => p.made || (p._o && p._o.level === 'cl')).length}명`, 'stable'],
      fans: [`시즌 ${w}승 ${all - w}패`, w / all >= .6 ? 'seeking' : w / all >= .4 ? 'stable' : 'unstable'],
      won, w, all,
    };
  },
  async board(el: HTMLElement) { await Promise.all([$.Portal.ready, $.Results.load()]); showBoard(el, Club); },
  boardData() {
    const t = this.team(), m = $.Career.m(), trust = $.Career.relations(m)[0][1], st = this.boardStatus(t), pre = ['시즌 전', 'stable'];
    const goals = [
      ['리그 성적', this.goalOf(t) || '플레이오프 진출', 5, st ? st.league : pre],
      ['국제대회', (t.rep || 2) >= 4 ? 'MSI·월즈 진출' : '국제대회 진출 도전', (t.rep || 2) >= 4 ? 4 : 2, st ? st.intl : pre],
      ['재정', '시즌 예산 안에서 운영', 4, st ? st.fin : pre],
      ['유망주 기용', (t.rep || 2) <= 2 ? '2군 유망주 1군 기용' : '2군 유망주 관리', (t.rep || 2) <= 2 ? 4 : 2, st ? st.youth : pre],
      ['팬·미디어', '팬 지지 유지', 3, st ? st.fans : pre],
    ];
    const name = m.displayName || m.name, goal = this.goalOf(t).replace(/ \(.*/, '') || '좋은 성적';
    const msg = !st ? `${$.Schedule.season()} 시즌 ${$.Sim.josa(goal, '을', '를')} 기대합니다. 예산은 확정됐으니 개막 전에 로스터를 완성해 주십시오.`
      : st.won.length ? `${st.won.join(', ')} 우승, 축하드립니다. 이 기세로 ${goal}까지 이어가 주십시오.`
      : st.league[1] === 'vacant' ? `시즌 ${st.w}승 ${st.all - st.w}패, 지금 순위는 받아들이기 어렵습니다. 반등 계획을 보여 주십시오.`
      : st.league[1] === 'unstable' ? `시즌 ${st.w}승 ${st.all - st.w}패입니다. ${$.Sim.josa(goal, '을', '를')} 위해서는 순위를 끌어올려야 합니다.`
      : `시즌 ${st.w}승 ${st.all - st.w}패, 순조롭습니다. ${$.Sim.josa(goal, '을', '를')} 향해 지금처럼 부탁드립니다.`;
    return { trust, goals, message: `${name} 감독님, ${msg}` };
  },

  // ---------- 구단 역사 ----------
  ALIAS: { t1: ['T1', 'SK Telecom T1', 'SKT T1'], 'gen-g': ['Gen.G', 'Samsung Galaxy', 'Samsung White'], 'dplus-kia': ['Dplus KIA', 'DAMWON Gaming', 'DWG KIA'], 'kiwoom-drx': ['DRX'], 'edward-gaming': ['EDward Gaming'], 'invictus-gaming': ['Invictus Gaming'], fnatic: ['Fnatic'] },
  async history(el: HTMLElement) { await Promise.all([$.Portal.ready, $.Results.load()]); showHistory(el, Club); },
  historyData() {
    const t = this.team(), names = this.ALIAS[t.id] || [t.name];
    const titles = $.App.db.history.worlds.filter((w: any) => names.some((n: string) => w.team.toLowerCase() === n.toLowerCase()));
    Object.entries($.App.state.champs || {}).filter(([id, w]) => w === t.id && /:worlds$/.test(id)).forEach(([id]) => { const y = +id.slice(0, 4); if (!titles.some((w: any) => +w.year === y)) titles.push({ year: y, team: t.name }); });   // 이 커리어에서 딴 우승
    titles.sort((a: any, b: any) => a.year - b.year);
    // 이번 시즌 기록 (시즌 첫 경기 전이면 지난 시즌)
    const all = $.Results.forTeam(t.id), yr = (y: number) => all.filter((m: any) => String(m.e).startsWith(y + ':'));
    let Y = $.Schedule.season(), list = yr(Y); if (!list.length && yr(Y - 1).length) { Y -= 1; list = yr(Y); }
    const evs: Dict = {}, rec: Dict = { w: 0, l: 0 };
    list.forEach((m: any) => { const w = $.Results.won(m, t.id); (evs[m.e] ||= { w: 0, l: 0 }); w ? (evs[m.e].w++, rec.w++) : (evs[m.e].l++, rec.l++); });
    return { t, titles, season: Y, events: Object.entries(evs), record: rec };
  },
};

// ---------- js/board.js ----------
export const Board: Dict = {
  // 구단 평판(별)별 기대 순위
  EXP: { 5: 2, 4: 4, 3: 6, 2: 8, 1: 9 },
  contract() {
    const m = $.App.state.manager || {}, t = $.Roster.team();
    if (!$.App.state.mgrContract && t) { const from = (m.createdAt || $.Clock.START).slice(0, 10); $.App.state.mgrContract = { team: t.id, from, to: `${$.Clock.year(from) + 2}-11-30`, met: from < $.Store.addDays($.Clock.today(), -7) }; }
    return $.App.state.mgrContract;
  },
  // ---------- 감독 계약 (이사회 미팅) ----------
  //   부임하면 이사회와 첫 미팅: 내 평판이 구단 평판보다 높을수록 긴 계약(3년), 비슷하면 2년, 낮으면 1년(결과를 보고 결정).
  //   시즌 목표 · 선수 연봉 예산 · 영입(바이아웃) 예산을 제시하고, 감독은 그대로 받거나 기간 · 예산을 더 요구할 수 있다 (실패하면 신뢰가 깎인다)
  gap(t: Team) { const m = $.App.state.manager || {}, need = [0, 8, 20, 35, 52, 68][t.rep || 2]; return ($.Manager.regionRep(m)[t.league] || 0) - need!; },
  terms(t: Team) {
    const d = this.gap(t), years = d >= 12 ? 3 : d >= 0 ? 2 : 1, rep = t.rep || 2;
    const goal: Dict = { rank: this.EXP[rep] || 6, text: rep >= 5 ? '리그 우승 · 월즈 진출' : rep >= 4 ? '국제대회 진출' : rep >= 3 ? '플레이오프 진출' : rep >= 2 ? '중위권 도약' : '꼴찌 탈출' };
    const transfer = Math.max(2, Math.round((typeof $.Fin !== 'undefined' ? Math.max(0, $.Fin.bal(t)) * .3 : 10) + (t.fin || 2) * 2));
    return { years, goal, wage: Club.budget(t), transfer, d };
  },
  // 첫 미팅 · 재계약 제안을 메시지 대신 회의로 (옛 boardmeet). 옛 메시지판은 meetOld
  meet() {
    const t = $.Roster.team(); if (!t || $.App.state.unemployed) return;
    const c = this.contract();
    try { BoardMeet.open('first'); c.met = $.Clock.today(); } catch (e: any) { console.warn('[boardmeet]', e); }   // 실패하면 met을 남기지 않아 다음에 다시 연다
  },
  // 영입 예산: 시즌마다 (스토브리그 시작에 새로) — 바이아웃 지급이 넘으면 이사회 신뢰가 있어야 승인
  transferLeft() { const c = this.contract(); if (!c || !c.budget) return Infinity; return c.budget.transfer - (c.spent || 0); },
  played(t: Team) { const Y = String($.Schedule.season()); return $.Results.list.filter((m: any) => m.cur && String(m.e).startsWith(Y) && (m.t1 === t.id || m.t2 === t.id)).length; },
  monthly(today: string) {
    if ($.App.state.unemployed) { if (!(Object.values($.App.state.applications || {}) as { status: string }[]).some((a) => ['서류 검토 중', '면접 제안', '면접 예정', '최종 제안'].includes(a.status))) this.offersIn(today); return; }   // 쉬는 동안에도 평판이 맞는 팀이 먼저 찾아온다 (한 번에 한 곳)
    const t = $.Roster.team(); if (!t) return;
    const board: Dict = { name: '이사회', role: 'board' }, c = this.contract();
    if (c && !c.met) this.meet();
    // 재계약: 만료 60일 전부터. 신뢰가 높으면 이사회가 먼저 제안, 애매하면 시즌을 보고 결정, 낮으면 재계약 없음. 그동안 다른 팀 제안이 올 수 있다
    if (c && c.to) {
      // 재계약하면 만료일이 바로 뒤로 밀리므로 표시는 그때만 쓴다 (예전: 한 번 재계약하면 표시가 계속 남아, 그다음 만료 때는 회의도 만료 처리도 없이 계약이 끝난 채로 이어졌다)
      if (c.renewed) { c.renewed = false; if (c.to <= today) c.to = `${+today.slice(0, 4) + (today.slice(5) >= '10-01' ? 1 : 0)}-11-30`; }   // 이미 만료일이 지난 저장: 다음 11월 30일까지로 맞춘다
      const left = $.Fmt.daysBetween(today, c.to), r = $.World.rel().board;
      if (left <= 60 && left > 0 && !c.leaving) {
        // 재계약 회의: 만료 30일 전 필수, 결렬되면 5일 전에 한 번 더 (시즌 목표 · 영입 예산 · 기간을 함께 정한다)
        const yrs = r >= 85 ? 3 : r >= 65 ? 2 : 1, broke = (c.renewBroke || {})[c.to] || 0;
        if (left <= 30 && !BoardMeet.pending() && $.Engine.once('mgrRenew30:' + c.to)) Board.meetRenew(yrs);
        else if (left <= 5 && broke === 1 && !BoardMeet.pending() && $.Engine.once('mgrRenew5:' + c.to)) Board.meetRenew(yrs, true);
        if (left <= 45) this.offersIn(today);
      }
      if (today >= c.to && $.Engine.once('mgrEnd:' + c.to)) {
        if (c.leaving || r < 50) { this.fire(today, c.leaving ? `감독님 계약이 ${$.Fmt.dayLabel(c.to)}에 끝났습니다. 재계약 대신 새 도전을 택하셨습니다.` : `계약이 ${$.Fmt.dayLabel(c.to)}에 끝났습니다. 이사회는 재계약하지 않기로 했습니다.`, true); return; }
        else { $.App.state.mgrContract = { ...c, from: today, to: `${+c.to.slice(0, 4) + 1}-11-30`, years: 1, met: today }; $.Inbox.push({ from: board, subject: '감독 1년 재계약', body: `이사회가 감독님과 1년 재계약을 결정했습니다. 다음 시즌 결과가 중요합니다. 새 계약은 ${$.Fmt.dayLabel($.App.state.mgrContract.to)}까지입니다.` }); }
      }
    }
    // 스토브리그 시작: 영입 예산 새로
    if (c && c.budget && $.Schedule.events.some((e) => e.kind === 'stove' && e.start === today)) { c.spent = 0; c.budget.transfer = Math.max(0, this.terms(t).transfer * (c.budgetMul || 1) - (c.budget.wageAdd || 0)); }
    if (today.slice(8) !== '01') return;
    const n = this.played(t); if (n < 4) return;
    const cur = $.Results.current(t.league), rows = $.Results.officialTable(t.league, cur.ids), rank = rows.findIndex((x: any) => x.t.id === t.id) + 1 || rows.length;
    const exp = (c && c.goal && c.goal.rank) || this.EXP[t.rep || 2] || 6,   // 이사회와 정한 이번 시즌 목표 (없으면 구단 위상 기준)
      d = Math.max(-8, Math.min(6, (exp - rank) * 2));
    const won = Object.entries($.App.state.champs || {}).filter(([id, w]) => w === t.id && !($.App.state.boardSeen || {})[id]);
    won.forEach(([id]) => { ($.App.state.boardSeen ||= {})[id] = 1; });
    $.World.apply({ board: d + won.length * 10 }, {});
    const r = $.World.rel().board;
    if (r <= 12 && n >= 6) { this.fire(today, `${cur.name} ${rank}위. 구단이 기대한 성적(${exp}위${exp > 1 ? ' 안' : ''})과 너무 멉니다. 이사회는 오늘부로 감독님과의 계약을 해지하기로 했습니다.`); return; }
    if (r <= 25 && $.Engine.once('boardWarn:' + today.slice(0, 7))) $.Inbox.push({ from: board, subject: '이사회 경고', priority: 'urgent', body: `지금 성적(${rank}위)으로는 이사회의 인내심이 오래가지 않습니다. 반등이 필요합니다.` });
    if (r >= 85 && !(c && c.leaving) && $.Engine.once('earlyExt:' + $.Schedule.season())) $.Inbox.push({ from: board, subject: '조기 재계약 제안', priority: 'todo',
      body: `이사회가 감독님의 성과에 매우 만족하고 있습니다. 계약 기간이 남아 있지만, 지금 2년 연장 계약을 맺고 싶어 합니다.`,
      choices: [{ label: '연장 계약에 서명한다', act: 'mgrExtend', fx: { board: 3 }, reply: '연장 계약을 맺었습니다.' }, { label: '시즌이 끝나고 이야기하자고 한다', fx: { board: -2 }, reply: '이사회가 조금 아쉬워합니다.' }] });
  },
  // 계약 만료가 다가오면 감독 자리가 빈 · 찾는 팀이 먼저 면접을 제안해 온다 (평판이 맞는 팀만, 며칠에 한 번)
  offersIn(today: any) {
    const A = $.Career.apps(), m = $.App.state.manager; if (!m || $.App.state.fantasy) return;
    let sent = 0;
    $.App.db.teams.filter((t) => t.id !== $.App.state.teamId && $.Manager.canApply($.Manager.jobStatus(t, today)) && ['hi', 'mid'].includes($.Manager.chance(m, t)[1]) && !A[t.id]).forEach((t) => {
      if (($.App.state.unemployed && sent) || $.G.rand(($.App.state.seed || '') + t.id + today, 'mgrOffer') > .04) return;
      sent++;
      A[t.id] = { status: '면접 제안', date: today, offer: true };
      $.Inbox.push({ from: { name: `${t.short} 사무국`, role: 'board' }, subject: `${t.name}, 감독직 면접 제안`, priority: 'todo', ctx: { tid: t.id },
        body: `${$.App.state.unemployed ? '감독님이 새 팀을 찾고 계신다고' : '감독님 계약이 곧 끝난다는 소식을'} 들었습니다. ${t.name}의 ${$.App.state.unemployed ? '선수단을' : '다음 시즌을'} 맡아 주실 수 있을지 이야기를 나누고 싶습니다.`,
        choices: [{ label: '면접에 응한다', act: 'interview', reply: '면접 일정을 확정했습니다.' }, { label: '정중히 사양한다', act: 'declineJob', reply: '면접을 사양한다고 회신했습니다.' }] });
    });
  },
  // 최종: 해임 → 감독 교체로 명성에 센다 (옛 fame2)
  fire(today: any, ...a: any[]) { const t = $.Roster.team(); const r = Board.fireBase(today, ...a); if (t && FameDyn.on()) FameDyn.changed(t, today); return r; },
  fireBase(today: any, why: any, expired: any) {
    const t = $.Roster.team();
    $.App.state.unemployed = { since: today, from: t.id, ...(expired ? { why: 'end' } : {}) };
    if ($.App.state.manager) { const r0 = $.App.state.manager.reputation || 50; $.App.state.manager.reputation = Math.max(0, r0 - 5); $.World.repLog(`${t.short} 감독 ${expired ? '계약 만료' : '해임'}`, $.App.state.manager.reputation - r0); }
    $.App.state.draft = null; $.App.state.locker = null;
    ($.App.state.scrims || []).forEach((s) => { if (!s.result && s.status !== 'declined') s.status = 'cancelled'; });
    $.Inbox.list().forEach((x: any) => { if (x.choices && x.answered == null && !x.expired && !x.choices.some((c: any) => ['interview', 'takeJob', 'declineJob'].includes(c.act))) { x.expired = true; x.done = true; } });
    $.Inbox.push({ from: { name: '이사회', role: 'board' }, subject: expired ? `${t.short} 감독 계약 만료` : `${t.short} 감독직 해임`, priority: 'urgent', stop: true, link: 'career-other-teams', body: `${why}\n\n이제 무직입니다. 커리어 › 다른 팀 보기에서 지금 평판으로 이력서를 낼 수 있습니다.` });
    $.Market.post(`[오피셜] ${t.short}, ${($.App.state.manager || {}).name || ''} 감독과 결별`, expired ? `${$.Sim.josa(t.name, '이', '가')} 계약이 끝난 감독과 작별했습니다.` : `${$.Sim.josa(t.name, '이', '가')} 성적 부진을 이유로 감독과 계약을 해지했습니다.`, null);
  },
};

// ---------- js/board.js ----------
export const Trade: Dict = {
  // 한 선수는 한 시즌에 한 번만 트레이드 (0.6.0 · 디스코드 제보: 트레이드를 이어 붙여 선수 급을 계속 올리던 문제 — 나뭇가지로 집 바꾸기)
  season() { return String($.Schedule.season ? $.Schedule.season() : $.Clock.year()); },
  recent(id: string) { return ($.App.state.traded || {})[id] === this.season(); },
  blocked(p: Player) { return this.recent(p.id) ? '이번 시즌에 이미 트레이드된 선수' : ($.App.state.preAI || {})[p.id] ? '다른 팀과 사전 계약한 선수' : ''; },
  val(p: Player, t: Team) { return $.Transfer.price(p, t).v; },
  // 바꾼 뒤 새로 비는 포지션이 없는지 (원래 비어 있던 자리는 따지지 않는다 — 2군 콜업 · FA로 메운다)
  roleOk(t: Team, out: Player, inn: Player) { const ps = t.players.filter((x: Player) => x !== out).concat([inn]); return $.G.ROLES.every((r) => !t.players.some((x: Player) => x.role === r) || ps.some((x: Player) => x.role === r)); },
  // 최종: 트레이드되는 선수는 옛 팀에 대한 마음을 정리한다 (옛 contract2, 계약 모듈이 있으면)
  swap(a: Player, b: Player) { if (flags.contract) [a, b].forEach((x: Player) => { const h = $.Player.find(x.id); if (h && !h.p.free) $.Persona.leave(x, h.t, 'traded'); }); return Trade.swapBase(a, b); },
  swapBase(a: Player, b: Player) {
    const A = $.Player.find(a.id)!.t, B = $.Player.find(b.id)!.t, M = $.Contract.st(), my = $.Roster.team();
    [a, b].forEach((x: Player) => { if ($.Player.find(x.id)!.t === my && typeof $.Meet !== 'undefined') $.Meet.traded(x.id); });   // '사실무근'이라 해 놓고 보내면
    $.Contract.moveTo(a.id, B.id); $.Contract.moveTo(b.id, A.id); void M; $.Squad.apply();
    const T = ($.App.state.traded ||= {}); T[a.id] = T[b.id] = this.season();
    $.Market.post(`[오피셜] ${A.short}·${B.short} 트레이드 — ${a.name} ↔ ${b.name}`, `${A.name}의 ${$.Sim.josa(a.name, '과', '와')} ${B.name}의 ${$.Sim.josa(b.name, '이', '가')} 맞교환됐습니다.`, a.id);
  },
  rumor(p: any, other: any, ours: any = true) {
    const mor = $.World.morale(), amb = ((p.attributes || {}).hidden || {}).ambition || 11;
    if (ours) { $.Rel.add(p.id, -12, `트레이드설 (${other.short})`); mor[p.id] = (mor[p.id] || 0) - 2; }
    else if (amb >= 14) mor[p.id] = (mor[p.id] || 0) - 1;                  // 다른 구단의 관심: 야망이 큰 선수는 마음이 흔들린다
    $.Market.post(`[이적설] ${p.name}, ${$.Sim.josa(other.short, '과', '와')} 트레이드 카드로?`, `${$.Sim.josa($.Roster.team().name, '이', '가')} ${$.Sim.josa(p.name, '을', '를')} 트레이드 카드로 쓰려 한다는 이야기가 돌고 있습니다. 선수 본인은 당황스럽다는 반응입니다.`, p.id);
    $.Inbox.push({ from: { name: p.name, role: 'player', photo: p.photo }, subject: `${p.name}, 트레이드설에 대해 묻습니다`, priority: 'todo', ctx: { pid: p.id, player: p.name, ours },
      body: ours ? '감독님, 제가 트레이드 카드라는 기사가 사실인가요? 솔직히 충격입니다.' : `감독님, ${$.Sim.josa(other.short, '이', '가')} 저를 원한다는 기사를 봤어요. 구단은 어떻게 생각하시는지 궁금합니다.`,
      choices: [
        { label: '팔 생각 없다고 안심시킨다', act: 'rumorTalk', arg: 'deny', reply: '선수에게 트레이드할 생각이 없다고 말했습니다.' },
        { label: '팀 사정을 솔직하게 설명한다', act: 'rumorTalk', arg: 'honest', reply: '선수에게 구단 사정을 있는 그대로 설명했습니다.' },
        { label: '지금은 말할 수 없다고 한다', act: 'rumorTalk', arg: 'mum', reply: '지금은 말해 줄 수 없다고 했습니다.' },
      ] });
  },
  // 우리 → 다른 구단
  // 최종: 문의가 잦아 불쾌해진 구단은 트레이드 제안을 받지 않는다 (옛 negotiate3 · 협상 모듈이 있으면)
  propose(theirId: string) { if (flags.neg) { const h = $.Player.find(theirId), ban = h && ($.App.state.inqBan || {})[h.t.id]; if (ban && ban > $.Clock.today()) { $.UI.toast(`${$.Sim.josa(h.t.short, '이', '가')} 잦은 문의에 불쾌해하며 ${$.Fmt.dayLabel(ban)}까지 제안을 받지 않겠다고 합니다.`, 3500); return; } } return Trade.proposeBase(theirId); },
  proposeBase(theirId: string) {
    if ($.App.state.unemployed) { $.UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다. 커리어 › 다른 팀 보기에서 새 팀을 구하세요.', 3500); return; }
    const hit = $.Player.find(theirId); if (!hit) return;
    const { p, t } = hit, my = $.Roster.team();
    // 1군 · 2군(CL) 선수만 트레이드 — 예전에는 1군 명단만 보고 2군 선수까지 '코치는 트레이드할 수 없습니다'로 막았다 (디스코드 제보)
    const why = p.role === 'COACH' || (t.staff || []).includes(p) ? '코치는 트레이드할 수 없습니다. 계약이 끝나 FA가 되면 영입할 수 있습니다.'
      : t.id === 'free' ? `${$.Sim.josa(p.name, '은', '는')} FA라 트레이드가 아니라 영입 제안으로 데려올 수 있습니다.`
      : t === my ? '우리 팀 선수입니다.'
      : !(t.players.includes(p) || (t.cl || []).includes(p)) ? `${$.Sim.josa(p.name, '은', '는')} 아카데미 선수라 트레이드할 수 없습니다.` : '';
    if (why) { $.UI.toast(why, 3500); return; }
    if (this.blocked(p)) { $.UI.toast(`${p.name}: ${this.blocked(p)}라 트레이드할 수 없습니다.`, 3500); return; }
    const mine = my.players.filter((x) => x.role !== 'COACH' && !this.blocked(x));
    if (!mine.length) { $.UI.toast('트레이드로 보낼 수 있는 선수가 없습니다 (이번 시즌 이미 트레이드된 선수 · 사전 계약한 선수 제외).', 3500); return; }
    // 보내고 나면 어느 한쪽 포지션이 비는 맞교환은 어차피 안 된다 — 제안만 하고 트레이드설이 퍼지는 헛수고를 막는다
    const fit = mine.filter((x) => this.roleOk(t, p, x) && this.roleOk(my, x, p));
    if (!fit.length) { $.UI.toast(`${$.Sim.josa(p.name, '과', '와')} 맞바꿀 선수가 없습니다. 바꾸고 나면 우리나 ${t.short}의 포지션이 비게 됩니다.`, 4000); return; }
    openTrade({ p, t, mine: fit, stove: !!$.Market.stove($.Clock.today()), locked: !!$.Transfer.price(p, t).locked }, (id: string) => {
      const out = $.Player.find(id)!.p;
      const theirV = this.val(p, t), ourV = $.Contract.value(out, t) * (out.sub ? .8 : 1.1), locked = $.Transfer.price(p, t).locked;
      const ss = !$.Market.stove($.Clock.today());   // 시즌 중: 상대 구단은 전력이 흔들리는 트레이드를 꺼린다 (훨씬 좋은 조건이어야)
      if (!locked && ourV >= theirV * (ss ? 1.3 : .95) && this.roleOk(t, p, out) && this.roleOk(my, out, p)) { this.swap(out, p); $.UI.toast(`${$.Sim.josa(t.short, '이', '가')} 트레이드를 받아들였습니다`, 3500); $.Router.go($.Router.current()); }
      else {
        const gap = ourV / Math.max(.1, theirV);
        const reason = locked ? '핵심 선수라 팔 생각이 없다고 합니다.' : gap < .6 ? `${$.Sim.josa(out.name, '으로', '로')}는 한참 모자란다고 합니다.` : gap < .95 ? `${out.name}보다 ${p.name}의 가치를 높게 보고 있습니다.` : '시즌 중이라 훨씬 좋은 조건이 아니면 응하지 않는다고 합니다.';
        $.UI.toast(`${$.Sim.josa(t.short, '이', '가')} 거절했습니다. ${reason}`, 4000); if ($.G.rand(out.id + $.Clock.today(), 'leak') < .35) this.rumor(out, t, true); }
    });
  },
  // 다른 구단 → 우리
  daily(today: string) {
    const my = $.Roster.team(); if (!my || $.App.state.unemployed || $.G.rand(($.App.state.seed || '') + today, 'trd') > ($.Market.stove(today) ? .03 : .0015)) return;   // 시즌 중 트레이드 제안은 드물게
    const ai = $.App.db.teams.filter((t: Team) => t.id !== my.id && t.league === my.league);
    const t = ai[Math.floor($.G.rand(today, 'trt') * ai.length)]; if (!t) return;
    // 그 팀이 약한 포지션의 우리 선수를 노린다
    const weak = $.G.ROLES.map((r: string) => [r, Math.max(0, ...t.players.filter((x: Player) => x.role === r).map((x: Player) => x.ovr || 0))]).sort((a: any, b: any) => a[1] - b[1])[0]![0];
    const want = my.players.filter((x: Player) => x.role === weak && x.role !== 'COACH' && !this.blocked(x)).sort((a: any, b: any) => (b.ovr || 0) - (a.ovr || 0))[0]; if (!want) return;
    // 맞교환 상대: 받는 선수보다 비싸거나 핵심 선수는 내주지 않는다. 가치가 가장 비슷한 선수를 낸다
    //   하한: 가치 55% 이상 · OVR 8 이내. 가치 80% 이상 · OVR 5 이내면 1:1, 그보다 모자라면 모자란 만큼 이적료를 얹는다. 그것도 안 되면 제안하지 않는다
    //   (예전에는 하한이 없어 그 팀에 비슷한 선수가 없으면 OVR 60~70대 선수와 우리 핵심 선수의 1:1을 제안했다 — 베타 피드백)
    const V = $.Contract.value(want, t), give = t.players.filter((x: Player) => x.role !== 'COACH' && x !== want && !this.blocked(x) && this.roleOk(t, x, want) && this.roleOk(my, want, x) && this.val(x, t) <= V * 1.1 && !$.Transfer.price(x, t).locked
        && this.val(x, t) >= V * .55 && Math.abs((x.ovr || 0) - (want.ovr || 0)) <= 8)
      .map((x: any) => [x, Math.abs(this.val(x, t) - V)]).sort((a: any, b: any) => a[1] - b[1])[0];
    if (!give || !$.Engine.once('trade:' + t.id + ':' + want.id + ':' + today.slice(0, 7))) return;
    const x = give[0], even = this.val(x, t) >= V * .8 && Math.abs((x.ovr || 0) - (want.ovr || 0)) <= 5;
    const fee = even ? 0 : Math.max(.5, Math.round((V - this.val(x, t)) * 10) / 10);   // 억 원
    $.Inbox.push({ from: { name: `${t.short} 단장`, role: 'board' }, subject: `${t.short} 트레이드 제안: ${x.name}${fee ? ` + ${$.Player.money(fee)} 원` : ''} ↔ ${want.name}`, priority: 'todo', ctx: { a: want.id, b: x.id, fee },
      body: `${t.name}입니다. 우리 ${$.G.ROLE_KO[x.role]} ${x.name}(OVR ${x.ovr || '-'})${fee ? `에 이적료 ${$.Player.money(fee)} 원을 더해` : $.Sim.josa(x.name, '과', '와').slice(x.name.length)} 귀 구단 ${$.G.ROLE_KO[want.role]} ${want.name}(OVR ${want.ovr || '-'})${fee ? $.Sim.josa(want.name, '을', '를').slice(want.name.length) + ' 영입하고 싶습니다' : '의 맞교환을 제안합니다'}.`,
      choices: [{ label: '받아들인다', act: 'tradeYes', reply: '트레이드가 성사됐습니다.' }, { label: '거절한다', act: 'tradeNo', reply: '제안을 거절했습니다.' }] });
    if ($.G.rand(today + want.id, 'leak') < .4) this.rumor(want, t, false);   // 상대가 탐낸 것: 감독 탓이 아니다
  },
};

// ---------- js/boardmeet.js ----------
export const BoardMeet: Dict = {
  st() { return $.App.state.boardMeet; },
  pending() { const D = this.st(); return !!(D && !D.done && D.team === $.App.state.teamId && !$.App.state.unemployed); },
  r(k: string) { const D = this.st(); return $.G.rand(($.App.state.seed || '') + D.team + D.kind + k, 'bm'); },
  money(v: any) { return $.Fin.money(Math.round(v * 10) / 10); },
  rankText(n: number) { return n <= 1 ? '리그 우승' : n <= 2 ? '결승 진출' : n <= 4 ? '상위권 성적' : n <= 6 ? '플레이오프 진출' : n <= 8 ? '중위권 도약' : '꼴찌 탈출'; },

  // ---------- 회의 시작 ----------
  open(kind: string, extra: any = {}) {
    const t = $.Roster.team(); if (!t) return;
    const T = Board.terms(t), c = Board.contract();
    c.offer = T;
    if (kind === 'first') { const f = (c.from || $.Clock.START); extra.legacy = f < $.Store.addDays($.Clock.today(), -7); }   // 이미 진행 중인 커리어(예전 세이브)는 '부임' 대신 정기 회의로
    const deal = kind === 'renew' ? { years: extra.yrs || 2, rank: T.goal.rank, goalText: T.goal.text, transfer: T.transfer, budgetMul: 1 } : kind === 'season' ? { ...(extra.only ? { rank: c.goal.rank, goalText: c.goal.text } : { rank: T.goal.rank, goalText: T.goal.text }), ...this.carry(c, T) } : { years: T.years, rank: T.goal.rank, goalText: T.goal.text, wageMul: 1, transfer: T.transfer, budgetMul: 1 };
    $.App.state.boardMeet = { kind, team: t.id, date: $.Clock.today(), step: 0, log: [], deal, mood: 0, done: false, agreed: {}, ...extra };
    const D = this.st(); if (kind === 'season') D.asked = this.had(deal);
    D.agenda = kind === 'renew' ? ['goal', 'transfer', 'renew', 'sign'] : kind === 'season' ? (extra.only ? ['budget', 'sign'] : ['goal', 'budget', 'sign']) : ['goal', 'budget', 'years', 'sign'];
    D.log.push({ who: 'b', text: this.hello(t, T, kind, extra) });
    this.say();
  },
  // 시즌 회의의 예산: 지난번에 정한 증액 · 배분에서 시작해 다시 나눈다 (예전에는 부임 첫 회의에서만 나눌 수 있어, 그때 정한 배분이 몇 시즌이고 그대로 갔다 — 제보)
  carry(c: Dict, T: Dict): Dict { const m = c.budgetMul || 1, b = c.budget || {}; return { transfer: Math.round(T.transfer * m), budgetMul: m, wageMul: b.wageMul || 1, shift: b.wageAdd || 0 }; },
  had(d: Dict): Dict | undefined { const a: Dict = {}; if (d.wageMul > 1) a.total = 1; if (d.budgetMul > 1) a.goal = 1; return Object.keys(a).length ? a : undefined; },   // 이미 받아 둔 증액은 또 요구할 수 없다
  splits(): boolean { const D = this.st(); return !!D && D.agenda.includes('budget') && D.deal.transfer != null; },
  hello(t: Team, T: any, kind: string, x: any) {
    const name = $.UI.esc(($.App.state.manager || {}).name || '');
    if (kind === 'season' && x.only) return `${name} 감독님, 시즌 목표는 이미 정했으니 오늘은 새 시즌 예산만 이야기하겠습니다.`;
    if (kind === 'season') return `${name} 감독님, 새 시즌을 앞두고 모셨습니다. 감독 계약과는 별개로, 시즌마다 이사회와 이번 시즌 목표와 예산을 새로 정합니다.`;
    if (kind === 'renew') return `${name} 감독님, 와 주셔서 감사합니다. 감독님 계약이 ${$.Fmt.dayLabel(Board.contract().to)}에 끝나는데, ${x && x.retry ? '지난번에는 합의하지 못했지만, 계약 만료가 코앞이라 다시 자리를 마련했습니다.' : '오늘은 다음 시즌 목표와 영입 예산, 그리고 재계약 기간을 함께 이야기하고 싶습니다.'}`;
    if (x && x.legacy) return `${name} 감독님, 바쁘신 중에 와 주셔서 감사합니다. 구단 운영 체계를 새로 정비하면서 감독님 계약 조건 — 시즌 목표 · 예산 · 계약 기간 — 을 다시 정리하려고 합니다.`;
    return `${name} 감독님, ${t.name}에 오신 것을 환영합니다. ${T.d >= 12 ? '감독님 같은 분을 모시게 되어 이사진 모두 기대가 큽니다.' : T.d >= 0 ? '이사회는 감독님께 충분한 시간을 드릴 생각입니다.' : '솔직히 말씀드리면, 이사진 사이에서는 아직 검증이 필요하다는 의견도 있습니다.'} 계약 조건을 하나씩 정리해 보죠.`;
  },

  // ---------- 안건 ----------
  //   say(): 지금 안건의 이사회 발언을 기록에 남긴다. opts(): 감독이 고를 수 있는 답
  item() { const D = this.st(); return D.agenda[D.step]; },
  say() {
    const D = this.st(), d = D.deal, t = $.Roster.team(), k = this.item();
    const end = Club.expiring(t), pay = Club.payroll(t) - end.pay;   // 오늘 끝나는 계약은 이번 시즌 예산에서 나가지 않는다 (첫날 선수단 전원 연봉을 세어 '14억 모자람'이라고 하던 것)
    const L: Dict = {
      goal: `먼저 시즌 목표입니다. ${D.kind === 'renew' ? '다음' : '이번'} 시즌 이사회의 기대는 <b>${d.goalText}</b>, 리그 <b>${d.rank}위${d.rank > 1 ? ' 안' : ''}</b>입니다.`,
      budget: `이번 시즌 예산은 모두 합쳐 <b>${this.splits() ? this.money(this.budgets(t).total) : ''}</b>입니다. 선수 연봉과 영입(바이아웃 · 이적료)에 어떻게 나눠 쓸지는 감독님이 정해 주십시오. 계약이 남은 선수들의 연봉은 ${this.money(pay)}입니다.${end.n ? ` 오늘 계약이 끝나는 ${end.n}명은 다시 계약하거나 새로 뽑아야 합니다.` : ''}`,
      transfer: `영입 예산은 <b>${this.money(d.transfer)}</b>입니다. 바이아웃과 이적료가 여기서 나가고, 스토브리그마다 새로 정합니다.`,
      years: d.years === 1 ? `계약 기간은 <b>1년</b>입니다. 첫 시즌 결과를 보고 다음을 이야기하죠.` : `계약 기간은 <b>${d.years}년</b>을 제안합니다.`,
      renew: `<b>${d.years}년</b> 재계약을 제안합니다. 시즌 목표와 영입 예산은 방금 정한 대로입니다.`,
      sign: D.kind === 'season' ? `이번 시즌 ${D.only ? '예산' : '목표와 예산'}을 이사회 기록에 남기겠습니다. 확인해 주십시오.` : D.kind === 'renew' ? '그럼 재계약서를 준비하겠습니다.' : '정리한 조건으로 계약서를 준비했습니다. 확인하시고 서명해 주십시오.',
    };
    if (L[k]) D.log.push({ who: 'b', text: L[k] });
  },
  opts() {
    const D = this.st(), d = D.deal, t = $.Roster.team(), T = Board.contract().offer || Board.terms(t), k = this.item(), B = this.budgets(t);
    const chance = (base: number, lo: number = .1, hi: number = .8) => Math.max(lo, Math.min(hi, base));
    const O: Dict = {
      goal: [
        { label: '그 목표에 맞추겠습니다', fn: () => ({ reply: '좋습니다. 그 정도면 이사진도 만족할 겁니다.' }) },
        d.rank > 1 && { label: `더 높게 잡겠습니다 — 리그 ${d.rank - 1}위${d.rank - 1 > 1 ? ' 안' : ''}`, sub: '이사회 신뢰 ↑, 기대도 ↑', fn: () => { d.rank--; d.goalText = this.rankText(d.rank); return { reply: '자신감이 마음에 드는군요. 그 약속, 이사회 기록에 남겨 두겠습니다.', mood: 4 }; } },
        d.rank < Math.min(8, ((T.goal || {}).rank || d.rank) + 2) && { label: `목표를 낮춰 주십시오 — 리그 ${d.rank + 1}위${d.rank + 1 > 1 ? ' 안' : ''}`   /* 처음 기대보다 2단계까지 · 8위 안까지만 (예전에는 10위 = 꼴찌까지 받아들였다 — 베타 제보) */, sub: '거절되면 신뢰 ↓', fn: () => this.r('goal') < chance(.3 + T.d / 50, .1, .7)
          ? (d.rank++, d.goalText = this.rankText(d.rank), { reply: '…현실적인 판단일 수도 있겠죠. 이번만 받아들이겠습니다.', mood: -2 })
          : { reply: `그건 어렵습니다. ${t.short}의 위상을 생각해 주십시오. 목표는 그대로 가겠습니다.`, mood: -4 } },
        D.kind === 'renew' && { label: '이 조건으로는 합의할 수 없습니다', sub: '협상 결렬 — 만료 5일 전에 다시 회의', fn: () => ({ reply: '…알겠습니다. 오늘은 여기까지 하죠. 만료 전에 다시 이야기하겠습니다.', mood: -2, broke: true }) },
      ],
      // 총예산 안에서 연봉 ↔ 영입은 막대로 직접 나눈다. 더 달라는 요구는 하나씩, 한 번만 (답을 듣고 다시 나눈다: stay)
      budget: [
        { label: '이렇게 나누겠습니다', sub: `연봉 ${this.money(B.wage)} · 영입 ${this.money(B.transfer)}`, fn: () => ({ reply: '알겠습니다. 정하신 대로 예산을 잡겠습니다.', mood: D.asked ? 0 : 1 }) },
        !(D.asked || {}).total && { label: '총예산을 늘려 주십시오', sub: '거절되면 신뢰 ↓', fn: () => { (D.asked ||= {}).total = 1; return this.r('wage') < chance(.35 + T.d / 40 + ($.Fin.bal(t) > 50 ? .15 : $.Fin.bal(t) < 0 ? -.2 : 0))
          ? (d.wageMul = 1.1, { reply: `선수단 경쟁력이 중요하다는 데는 동의합니다. 총예산을 <b>${this.money(this.budgets(t).total)}</b>까지 늘리겠습니다. 대신 결과로 보여 주십시오.`, mood: -1, stay: true })
          : { reply: $.Fin.bal(t) < 0 ? '지금 구단 재정으로는 불가능합니다. 적자를 먼저 줄여야 합니다.' : '올해는 그 이상은 어렵습니다. 제시한 예산 안에서 나눠 주십시오.', mood: -3, stay: true }; } },
        !(D.asked || {}).goal && { label: '목표를 높일 테니 더 투자해 주십시오', sub: '받아들여지면 목표도 한 단계 ↑', fn: () => { (D.asked ||= {}).goal = 1; return this.r('tr') < .5
          ? (d.transfer = Math.round(d.transfer * 1.3), d.budgetMul = 1.3, d.rank = Math.max(1, d.rank - 1), d.goalText = this.rankText(d.rank), { reply: `총예산을 <b>${this.money(this.budgets(t).total)}</b>까지 늘리겠습니다. 대신 목표를 리그 ${d.rank}위${d.rank > 1 ? ' 안' : ''}으로 올리죠. 투자한 만큼 기대하겠습니다.`, stay: true })
          : { reply: '지금 예산이 이사회가 쓸 수 있는 최대치입니다. 시즌을 보고 다시 이야기하죠.', mood: -2, stay: true }; } },
      ],
      transfer: [
        { label: '충분합니다', fn: () => ({ reply: '좋습니다. 영입은 감독님 판단을 존중하겠습니다.' }) },
        { label: '영입 예산을 더 주십시오', sub: '받아들여지면 목표도 한 단계 ↑', fn: () => this.r('tr') < .5
          ? (d.transfer = Math.round(d.transfer * 1.3), d.budgetMul = 1.3, d.rank = Math.max(1, d.rank - 1), d.goalText = this.rankText(d.rank), { reply: `${this.money(d.transfer)}까지 늘리겠습니다. 대신 목표를 리그 ${d.rank}위${d.rank > 1 ? ' 안' : ''}으로 올리죠. 투자한 만큼 기대하겠습니다.` })
          : { reply: '지금 예산이 이사회가 쓸 수 있는 최대치입니다. 시즌을 보고 다시 이야기하죠.', mood: -2 } },
        D.kind === 'renew' && { label: '이 조건으로는 합의할 수 없습니다', sub: '협상 결렬 — 만료 5일 전에 다시 회의', fn: () => ({ reply: '…알겠습니다. 오늘은 여기까지 하죠. 만료 전에 다시 이야기하겠습니다.', mood: -2, broke: true }) },
      ],
      years: [
        { label: `${d.years}년, 좋습니다`, fn: () => ({ reply: '그럼 기간은 확정입니다.' }) },
        d.years < 4 && { label: `${d.years + 1}년을 보장해 주십시오`, sub: '거절되면 신뢰 ↓', fn: () => this.r('yrs') < chance(.35 + T.d / 40)
          ? (d.years++, { reply: `감독님 경력을 믿고 ${d.years}년으로 하겠습니다.`, mood: -1 })
          : { reply: `${d.years}년이 이사회가 드릴 수 있는 최선입니다. 결과가 좋으면 연장은 언제든 이야기할 수 있습니다.`, mood: -3 } },
      ],
      renew: [
        { label: `${d.years}년 재계약, 좋습니다`, fn: () => ({ reply: '감사합니다. 앞으로도 잘 부탁드립니다.', mood: 2 }) },
        d.years < 4 && { label: `${d.years + 1}년으로 해 주십시오`, sub: '거절되면 신뢰 ↓', fn: () => this.r('ryrs') < .5
          ? (d.years++, { reply: `좋습니다, ${d.years}년으로 하죠.` })
          : { reply: `${d.years}년으로 가겠습니다. 그 이상은 이사회 승인이 어렵습니다.`, mood: -2 } },
        { label: '재계약하지 않겠습니다', sub: '계약 만료 후 다른 팀 제안을 기다림', fn: () => ({ reply: '아쉽군요. 계약이 끝날 때까지는 지금처럼 잘 부탁드립니다.', mood: -3, leave: true }) },
        D.kind === 'renew' && { label: '이 조건으로는 합의할 수 없습니다', sub: '협상 결렬 — 만료 5일 전에 다시 회의', fn: () => ({ reply: '…알겠습니다. 오늘은 여기까지 하죠. 만료 전에 다시 이야기하겠습니다.', mood: -2, broke: true }) },
      ],
    };
    return (O[k] || []).filter(Boolean);
  },
  pick(i: number) {
    const D = this.st(), o = this.opts()[i]; if (!o || D.busy) return;
    D.log.push({ who: 'm', text: o.label });
    const res = o.fn() || {};
    D.mood += res.mood || 0; if (!res.stay) D.agreed[this.item()] = 1;
    D.busy = true; this._wait = D; this.paint();
    setTimeout(() => {
      D.busy = false; this._wait = null; D.log.push({ who: 'b', text: res.reply, mood: res.mood || 0 });
      if (res.leave) { this.leave(); return; }
      if (res.broke) { this.breakoff(); return; }
      if (!res.stay) { D.step++; this.say(); }
      this.paint();
    }, 650);
  },

  // ---------- 마무리 ----------
  sign() {
    const D = this.st(), d = D.deal, c = Board.contract(), t = $.Roster.team(), from = $.Clock.today(), B: Dict = D.deal.transfer != null ? this.budgets(t) : {};
    if (D.kind === 'season') {
      c.goal = { rank: d.rank, text: d.goalText }; c.goalY = D.goalY;
      if (this.splits()) { c.budget = { ...(c.budget || {}), wage: (c.offer || Board.terms(t)).wage, transfer: B.transfer, wageMul: d.wageMul, wageAdd: B.shift }; c.budgetMul = d.budgetMul; c.budY = D.goalY; }
      $.World.apply({ board: D.mood }, {}); D.done = true; D.signed = from;
      this.finale(D.only ? '시즌 예산 확정' : '시즌 목표 · 예산 확정', `${d.goalText} · 리그 ${d.rank}위${d.rank > 1 ? ' 안' : ''}${this.splits() ? ` · 연봉 ${this.money(B.wage)} · 영입 ${this.money(B.transfer)}` : ''}`); return;
    }
    if (D.kind === 'renew') {
      c.goalY = Math.max(c.goalY || 0, +c.to.slice(0, 4) + 1);   // 재계약 회의에서 정한 목표 = 다음 시즌 목표 → 그 시즌 스토브리그 목표 회의는 열지 않는다
      c.to = `${+c.to.slice(0, 4) + d.years}-11-30`; c.renewed = true;
      c.goal = { rank: d.rank, text: d.goalText }; c.budgetMul = d.budgetMul; if (c.budget) c.budget.transfer = Math.max(0, d.transfer - (c.budget.wageAdd || 0));
      $.Market.post(`[오피셜] ${t.short}, ${($.App.state.manager || {}).name || ''} 감독과 재계약`, `${$.Sim.josa(t.name, '이', '가')} 감독과 ${d.years}년 재계약했습니다.`, null);
    } else {
      const T = c.offer || Board.terms(t), Y = $.Clock.year(from) + (from.slice(5) >= '11-01' ? 0 : -1) + d.years;
      const prevTo = D.legacy ? c.to : null;
      Object.assign(c, { from, to: `${Y}-11-30`, years: d.years, goal: { rank: d.rank, text: d.goalText }, goalY: BoardMeet.goalY(), budY: BoardMeet.goalY(), budget: { wage: T.wage, transfer: d.transfer - this.shift(t), wageMul: d.wageMul, wageAdd: this.shift(t) }, budgetMul: d.budgetMul, spent: 0, signed: from, met: from });
      if (prevTo && prevTo > c.to) { c.to = prevTo; c.years = Math.max(1, Math.round($.Fmt.daysBetween(from, prevTo) / 365)); }   // 예전 세이브: 원래 계약보다 짧아지지 않게 (기간 표시도 남은 기간으로)
    }
    $.World.apply({ board: D.mood }, {});
    D.done = true; D.signed = from;
    if (D.kind === 'first' && !D.legacy && !($.App.state.jobs || []).length) { try { this.firstDay(t); } catch (e) { console.warn('[boardmeet]', e); } }
    this.finale(D.kind === 'renew' ? `${d.years}년 재계약` : D.legacy ? '계약 조건 정리' : '감독 계약 체결', D.kind === 'renew' ? `새 계약은 ${$.Fmt.dayLabel(c.to)}까지 · 목표 리그 ${d.rank}위${d.rank > 1 ? ' 안' : ''} · 영입 예산 ${this.money(d.transfer)}` : `${$.Fmt.dayLabel(c.to)}까지 · 목표 리그 ${d.rank}위${d.rank > 1 ? ' 안' : ''} · 연봉 ${this.money(B.wage)} · 영입 ${this.money(B.transfer)}`);
  },
  // 첫 커리어 첫날 안내: 오늘 계약이 끝나는 선수를 미리 알린다 (예고 없이 [계속]을 누르면 주전이 한꺼번에 FA로 나가 당황했다)
  firstDay(t: Team) {
    const d = $.Clock.today(), L = t.players.filter((p) => { const c = $.Contract.of(p, t); return c && c.end && c.end <= d; }), n = L.length;
    const list = L.map((p) => `· ${$.G.ROLE_KO[p.role] || p.role} ${p.name} (OVR ${p.ovr})`).join('\n');
    $.Inbox.push({ from: { name: `${t.short} 사무국장`, role: 'board' }, subject: n ? `감독님 환영합니다 — 오늘 계약이 끝나는 선수 ${n}명` : '감독님, 부임을 환영합니다', priority: n ? 'urgent' : 'normal', link: n ? 'roster-contracts' : 'roster-first-team',
      body: `${t.name} 부임을 환영합니다.\n\n${n ? `먼저 급한 일부터 말씀드립니다. 아래 선수들은 오늘로 계약이 끝나 내일부터 FA가 됩니다.\n\n${list}\n\n잡고 싶은 선수가 있으면 선수단 › 계약에서 재계약 협상을 하시면 됩니다. FA가 된 뒤에도 '계약 만료 선수' 명단에서 다시 제안할 수 있지만, 다른 팀이 먼저 데려갈 수 있습니다. 빈자리는 영입 › FA 시장에서 채우세요.` : '당장 계약이 끝나는 선수는 없습니다. 선수단을 둘러보시고, 보강할 자리가 있으면 영입 › FA 시장을 살펴보세요.'}\n\n준비가 되면 [계속]을 눌러 하루씩 넘기시면 됩니다.` });
  },
  // 협상 결렬: 첫 회의(만료 30일 전)면 만료 5일 전에 다시 회의, 두 번째면 만료일에 원래 규칙(신뢰 50 미만 경질 · 아니면 1년 자동 연장)
  breakoff() {
    const D = this.st(), c = Board.contract();
    (c.renewBroke ||= {})[c.to] = (c.renewBroke[c.to] || 0) + 1;
    $.World.apply({ board: D.mood }, {});
    D.done = true; D.broke = $.Clock.today();
    this.paint();
    const again = !D.retry;
    setTimeout(() => this.finale('협상 결렬', again ? `만료 5일 전(${$.Fmt.dayLabel($.Store.addDays(c.to, -5))})에 이사회와 다시 회의합니다.` : `계약이 끝나는 ${$.Fmt.dayLabel(c.to)}에 이사회가 거취를 결정합니다.`, true), 900);
  },
  leave() {
    const D = this.st(), c = Board.contract();
    c.leaving = true; $.World.apply({ board: D.mood }, {});
    D.done = true; D.left = $.Clock.today();
    this.paint();
    setTimeout(() => this.finale('재계약 거절', `계약이 끝나는 ${$.Fmt.dayLabel(c.to)}까지 팀을 맡습니다. 그 사이 다른 팀의 면접 제안이 올 수 있습니다.`, true), 900);
  },
  finale(title: string, sub: string, sad?: boolean) {
    const o = document.createElement('div');
    o.className = 'bm-fin' + (sad ? ' sad' : '');
    o.innerHTML = `<div><i>${sad ? '' : '✍'}</i><b>${$.UI.esc(title)}</b><span>${$.UI.esc(sub)}</span></div>`;
    document.body.appendChild(o);
    setTimeout(() => { o.classList.add('out'); setTimeout(() => o.remove(), 400); if ($.Router.current() === 'club-meeting') $.Router.go(this.st() && this.st().kind === 'first' && this.st().signed ? 'portal-overview' : 'club-board'); }, 2200);
  },

  // 예산 조율 (연봉 ↔ 영입): 부호 + 는 영입 예산을 연봉으로, − 는 연봉을 영입 예산으로
  baseLim(t: Team) { return (Club._bud0 ? Club._bud0(t) : Club.budget(t)) * .65; },
  //   시즌 회의: 연봉으로 옮기는 건 연봉 예산의 50%까지 (연봉 예산은 모기업이 해마다 메워 줘서, 잔고가 쌓인 구단이 매년 제한 없이 옮기면 연봉이 몇 배가 된다. 첫 회의에서 LCK 팀이 옮길 수 있는 폭이 17~53%) · 이미 쓴 영입 예산은 못 옮긴다
  range(t: Team) {
    const D = this.st(), d = D.deal, lim = this.baseLim(t) * (d.wageMul || 1), lo = -Math.round(lim * .15), hi = Math.round(d.transfer * .8); if (D.kind !== 'season') return [lo, hi];
    const c = Board.contract(); return [lo, Math.max(lo, Math.min(hi, Math.max(Math.round(lim * .5), (c.budget || {}).wageAdd || 0), Math.floor(d.transfer - (c.spent || 0))))];
  },
  shift(t: Team) { const d = this.st().deal, [a, b] = this.range(t); return Math.max(a, Math.min(b, d.shift || 0)); },

  // ---------- 화면 ----------
  // 화면: ui/react/screens/club/Board.tsx. 화면이 떠 있으면 redraw를 걸어 둔다
  redraw: null,
  render(el: HTMLElement) { this.fix(); showMeeting(el, BoardMeet); },
  paint() { if (this.redraw) this.redraw(); },
  // 조율까지 반영한 예산: 연봉 · 영입 · 합계 · 옮긴 금액
  budgets(t: Team) { const d = this.st().deal, shift = this.shift(t), lim = this.baseLim(t) * (d.wageMul || 1); return { wage: lim + shift, transfer: d.transfer - shift, total: lim + d.transfer, shift }; },
  // 예전 방식(연봉 → 영입을 따로 논의)으로 열린 채 저장된 회의를 지금 안건으로 바꾼다
  _wait: null,
  fix() {
    const D = this.st(); if (D && D.busy && this._wait !== D) D.busy = false;   // 대답을 기다리는 사이에 저장된 회의: 불러오면 답이 영영 오지 않아 회의가 멈췄다
    if (D && !D.done && D.kind === 'season' && !D.agenda.includes('budget')) {   // 예산 안건이 없던 때 열린 시즌 회의: 서명 앞에 예산을 넣는다
      const c = Board.contract(), j = D.agenda.indexOf('sign'), at = D.step >= j; Object.assign(D.deal, this.carry(c, c.offer || Board.terms($.Roster.team()))); D.asked = this.had(D.deal); D.agenda.splice(j, 0, 'budget'); if (at) this.say();
    }
    const i = D && !D.done ? D.agenda.indexOf('wage') : -1; if (i < 0) return;
    const now = D.step === i || D.step === i + 1; D.agenda.splice(i, 2, 'budget'); if (D.step > i) D.step--;
    if (D.step > i) D.agreed.budget = 1;
    if (now) this.say();
  },
  // 회의가 잡혔다는 안내 (이사회 화면 · 대시보드)
  CALL: '이사회가 회의실에서 기다리고 있습니다',
  why() { return ({ renew: '재계약 · 다음 시즌 목표 · 영입 예산을 논의합니다.', season: `이번 시즌 ${this.st().only ? '예산을' : '목표와 예산을'} 정해야 날짜를 넘길 수 있습니다.` } as Dict)[this.st().kind] || '감독 계약 조건을 정해야 날짜를 넘길 수 있습니다.'; },
};

// ---------- js/fame2.js ----------
export const FameDyn: Dict = {
  W: { worlds: 1, msi: .7, 'first-stand': .45, ewc: .35, 'lck-po': .5, 'lpl-gf': .5, 'lec-summerpo': .5, 'lcs-summerpo': .5, kespa: .1, 'lck-summerpo': .5, 'lpl-summerpo': .5, 'lcs-champ': .5 },
  SLOTS: { LCK: 4, LPL: 4, LEC: 3, LCS: 3 },
  AWARD: { worlds: 5, intl: 3, league: 2, fmvp: 4, ap1: 3, ap2: 2, ap3: 1, mvp: 5, roty: 3 },
  on() { return !!($.App.state && $.App.state.teamId && $.App.db && $.App.db.teams && !(typeof $.Fantasy !== 'undefined' && $.Fantasy.on && $.Fantasy.on())); },
  st() { const s = ($.App.state.fameS ||= {}); s.ev ||= {}; s.yr ||= {}; s.head ||= {}; s.at ||= {}; s.crisis ||= {}; $.App.state.fameT ||= {}; $.App.state.fameP ||= {}; return s; },
  // 위로 갈수록 오르기 어렵다 (명성 90 → 40%, 75 이하 그대로)
  up(f: number, d: number) { return d > 0 ? d * Math.max(.35, Math.min(1, (102 - f) / 27)) : d; },
  // 1.1.0 새 커리어(fameV2) 구단 명성: 중간대(70 아래)는 빠르게 오르내리고, 꼭대기로 갈수록 오르기도 · 내려가기도 어렵다 (관성)
  //   오를 때: 70 → 100%, 80 → 73%, 90 → 47%, 95 → 33%  ·  내려갈 때: 70 → 100%, 85 → 58%, 90 → 44%, 95 이상 → 30%
  //   한 해에 오를 수 있는 건 +15까지 (한 시즌 골든로드로 하위권 팀이 바로 '세계적인 명문'이 되지 않게),
  //   명성 85 이상에서 한 해에 떨어지는 건 −6까지 (T1 · 젠지 같은 명문이 몇 년 부진했다고 '리그 강호'로 확 내려앉지 않게)
  //   (디스코드 피드백 2026-12-08)
  upT(t: Team, f: number, d: number) {
    if (!($.App.state && $.App.state.fameV2)) return this.up(f, d);
    const Y = $.Clock.today().slice(0, 4), got = ((this.st().yr[t.id] || {})[Y]) || 0;
    if (d > 0) { const v = d * Math.max(.2, Math.min(1, 1 - (f - 70) / 37.5)); return Math.max(0, Math.min(v, 15 - got)); }
    const v = d * Math.max(.3, Math.min(1, 1 - (f - 70) / 36));
    return f >= 85 ? Math.min(0, Math.max(v, -6 - Math.min(0, got))) : v;
  },

  // 소식 제목: 칭호 이름을 그대로 쓰지 않고 기사처럼 (경계 → 문구 후보)
  HEAD: {
    up: { 95: ['이제는 \'명가\'라 불러도 된다', '세계가 아는 이름이 됐다'].map((h) => '{t}, ' + h),
      85: ['{t}, 국제무대 단골손님으로 자리매김', '{t}, \'국제전에서도 통하는 팀\' 입증'],
      70: ['{t}, 리그 상위권 터줏대감으로', '{t}, 이제 \'언더독\' 아니다'],
      55: ['{t}, 하위권 꼬리표 뗐다', '{t}, 다시 모여드는 팬심'] },
    down: { 95: ['{t}, 흔들리는 왕좌… 명가 이름값에 금', '{t}, 명가의 자존심에 상처'],
      85: ['{t}, 국제무대 존재감 옅어져', '{t}, \'세계적 강호\' 타이틀 위태'],
      70: ['{t}, 강호 이미지 \'흔들\'', '{t}, 상위권 단골은 옛말?'],
      55: ['{t}, 하위권 추락… 팬심 이탈 우려', '{t}, 긴 암흑기 들어서나'] },
    pUp: { 90: ['세계 정상급 스타 반열에', '이제 세계가 아는 이름'], 75: ['국제무대가 주목하는 이름으로', '리그 밖에서도 통하는 스타로'] },
    pDown: { 90: ['슈퍼스타 아우라 옅어져', '\'월드클래스\' 평가 흔들'], 75: ['존재감 \'주춤\'', '스포트라이트에서 한 발 물러나'] },
  },
  // 소식 올리기: 커뮤니티 반응 종류(fk)를 붙인다 (js/community.js)
  post(title: string, body: string, pid: string | null, fk: string) { $.Market.post(title, body, pid); const n = $.Market.news()[0]; if (n && n.title === title) n.fk = fk; },

  // ---------- 구단 ----------
  team(t: Team, d: number, why: string) {
    if (!t || !d) return 0;
    const T = $.App.state.fameT, f0 = $.Fame.team(t), dd = this.upT(t, f0, d); if (!dd) return 0;
    T[t.id] = Math.round(((T[t.id] || 0) + dd) * 100) / 100;
    const f1 = $.Fame.team(t);
    const y = this.st().yr; ((y[t.id] ||= {})[$.Clock.today().slice(0, 4)] = ((y[t.id] || {})[$.Clock.today().slice(0, 4)] || 0) + dd);
    this.sync(t);
    this.newsTeam(t, f0, f1, why);
    return dd;
  },
  newsTeam(t: Team, f0: number, f1: number, why: string) {
    const a = $.Fame.teamTitle(f0), b = $.Fame.teamTitle(f1), mine = t.id === $.App.state.teamId && !$.App.state.unemployed;
    if (a !== b) {
      const upw = f1 > f0, n = [95, 85, 70, 55].find((v) => (f0 < v) !== (f1 < v)), H = (upw ? this.HEAD.up : this.HEAD.down)[(n as any)];
      const head = H[Math.floor($.G.rand(t.id + $.Clock.today(), 'fh') * H.length)].replace('{t}', t.short);
      const tail = upw ? `선수 영입과 스폰서 협상에서 ${t.short}의 목소리가 한층 커질 것으로 보입니다.` : `선수 영입과 스폰서 협상에도 적잖은 영향이 있을 것이라는 전망이 나옵니다.`;
      this.post(`[명성] ${head}`, `${why ? why + '. ' : ''}${$.Sim.josa(t.name, "을", "를")} 바라보는 시선이 달라지고 있습니다. ${tail}\n\n구단 명성 ${Math.round(f0) === Math.round(f1) ? Math.round(f1) : `${Math.round(f0)} → ${Math.round(f1)}`}`, null, upw ? 'fameUp' : 'fameDown');
    }
    if (mine && (a !== b || Math.abs(f1 - f0) >= 2)) $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `구단 명성 ${f1 > f0 ? '상승' : '하락'}: ${Math.round(f0)} → ${Math.round(f1)}`, link: 'club-history', body: `${$.Sim.josa(why || '최근 일', '으로', '로')} ${t.name}의 명성이 ${f1 > f0 ? '올랐습니다' : '떨어졌습니다'}. 지금 '${b}'입니다.\n\n구단 명성은 선수 · 코치 영입, 스폰서, 연봉 협상, 이사회 기대에 영향을 줍니다.` });
  },
  // 별(1~5)을 명성에 맞춘다: 원래 별 + (지금 명성의 별 − 원래 명성의 별)
  sync(t: Team) {
    if (!t || t.id === 'free') return;
    t._rep0 ??= t.rep || 2;
    const base = $.Fame.base(t), now = $.Fame.team(t);
    t.rep = Math.max(1, Math.min(5, t._rep0 + $.Fame.stars(now) - $.Fame.stars(base)));
    const g = (this.st().goal || {})[t.id]; if (g && typeof $.MOCK !== 'undefined' && $.MOCK.boardGoals) t.boardGoal = $.MOCK.boardGoals[g];
  },
  syncAll() { if (!$.App.db || !$.App.db.teams) return; $.App.db.teams.forEach((t) => this.sync(t)); },

  // ---------- 선수 ----------
  // ev: 대회 성적에서 온 변화 — 한 해 −6 ~ +8까지만 (선수 한 명이 팀 성적을 다 짊어지지 않게) · quiet: 소식 없이
  player(p: Player, d: number, why: string, ev: boolean | undefined, quiet?: boolean) {
    if (!p || !d || p.role === 'COACH') return 0;
    const P = $.App.state.fameP, f0 = $.Fame.player(p);
    let dd = this.up(f0, d);
    if (ev) { const Y = $.Clock.today().slice(0, 4), E = (this.st().pev ||= {}), k = p.id + ':' + Y, c = E[k] || 0; dd = Math.max(-6 - c, Math.min(8 - c, dd)); if (!dd) return 0; E[k] = c + dd; }
    P[p.id] = Math.round(((P[p.id] || 0) + dd) * 100) / 100;
    const f1 = $.Fame.player(p);
    const cross = [90, 75].find((n) => (f0 < n) !== (f1 < n));
    const N = (this.st().pn ||= {}); if (cross && !quiet && !$.Fame.icon(p) && N[p.id] !== $.Clock.today()) { N[p.id] = $.Clock.today();
      const h = $.Player.find(p.id), tn = h && !h.p.free ? h.t.short + ' ' : '', upw = f1 > f0, H = (upw ? this.HEAD.pUp : this.HEAD.pDown)[cross];
      const head = H[Math.floor($.G.rand(p.id + $.Clock.today(), 'fh') * H.length)];
      this.post(`[명성] ${tn}${p.name}, ${head}`, `${why ? why + '. ' : ''}${upw ? `팬들 사이에서 ${p.name}의 이름이 부쩍 자주 오르내리고 있습니다.` : `한때의 존재감과 비교하면 아쉬운 행보라는 평가가 나옵니다.`}\n\n선수 명성 ${Math.round(f0) === Math.round(f1) ? Math.round(f1) : `${Math.round(f0)} → ${Math.round(f1)}`}`, p.id, upw ? 'fameStarUp' : 'fameStarDown');
    }
    return dd;
  },

  // ---------- 대회 ----------
  weight(e: LeagueEvent) {
    if (this.W[e.base] != null) return this.W[e.base];
    if ($.Season.qual(e.base)) return 0;                 // 예선(플레이-인 · Road to MSI · 선발전)은 따로 세지 않는다 (진출 실패로 반영)
    if (e.kind === 'playoffs') return .3;
    if (e.kind === 'regular') return /cup/.test(e.base) ? .3 : .25;
    return e.league === 'INTL' ? .3 : 0;
  },
  // 대회 참가팀의 최종 순위: 대진(토너먼트) 순위 → 그다음 나머지(스위스 · 그룹 탈락)는 승패
  order(e: LeagueEvent) {
    const ms = $.Season.evMatches(e.id).filter((m: ScheduledMatch) => !m.dead && !m.void), ids = new Set();
    ms.forEach((m: ScheduledMatch) => $.Season.pair(m).forEach((id: string) => { if (id && $.Schedule.team(id)) ids.add(id); }));
    const top = $.Season.ranking(e).filter((id: string) => ids.has(id));
    const rest = $.Season.standings(ms).filter((id: string) => ids.has(id) && !top.includes(id));
    return { list: [...new Set([...top, ...rest, ...ids])], br: $.Season.bracket(e.id).length > 0 ? new Set($.Season.bracket(e.id).flatMap((m: ScheduledMatch) => $.Season.pair(m))) : null };
  },
  event(e: LeagueEvent) {
    const W = this.weight(e); if (!W) return;
    const { list } = this.order(e), n = list.length; if (n < 2) return;
    const exp = [...list].sort((a: string, b: string) => $.Fame.team($.Schedule.team(b)) - $.Fame.team($.Schedule.team(a)));
    const ch = $.Season.ranking(e)[0], ru = $.Season.bracket(e.id).length ? $.Season.ranking(e)[1] : null;
    list.forEach((id: string, a: number) => {
      const t = $.Schedule.team(id); if (!t) return;
      const x = exp.indexOf(id), d = (x - a) / (n - 1);
      const core = W * 6 * d, bonus = id === ch ? W * 4 : id === ru ? W * 1.5 : 0;
      const low = e.kind === 'regular' ? '기대보다 낮은 순위' : '기대보다 일찍 탈락', why = id === ch ? `${e.label} 우승` : d <= -.35 ? `${e.label}에서 ${low}` : d >= .35 ? `${e.label}에서 기대 이상의 성적` : `${e.label} 성적`;
      if (Math.abs(core + bonus) >= .05) this.team(t, core + bonus, why);
      if (Math.abs(core) >= .1) $.Draft.lineup(t).forEach((p: Player | null) => p && this.player(p, core * .5, why, true));
    });
    if (e.base === 'worlds') this.missed(e, new Set(list), 'worlds');
    if (e.base === 'msi') this.missed(e, new Set(list), 'msi');
  },
  // 진출 실패: 리그 안 명성 순위로 진출권 안이 기대되던 팀
  missed(e: LeagueEvent, inEv: any, kind: string) {
    ['LCK', 'LPL', 'LEC', 'LCS'].forEach((lg) => {
      const L = $.App.db.teams.filter((t) => t.league === lg).sort((a, b) => $.Fame.team(b) - $.Fame.team(a)), slots = kind === 'worlds' ? this.SLOTS[lg] : 1;
      L.slice(0, slots).forEach((t, i) => {
        if (inEv.has(t.id)) return;
        const d = kind === 'worlds' ? -(2 + 2 * (slots - i) / slots) : -1;
        const why = `${e.label} 진출 실패`;
        this.team(t, d, why);
        $.Draft.lineup(t).forEach((p: Player) => p && this.player(p, d * .5, why, true));
      });
    });
  },
  // 끝난 대회를 한 번씩
  events(today: string) {
    if (!$.Schedule.events || !$.Results.list) return;
    const s = this.st();
    $.Schedule.events.filter((e) => !e.past && e.kind !== 'stove' && !s.ev[e.id] && e.end <= today && $.Season.done(e.id)).forEach((e) => {
      s.ev[e.id] = 1;
      try { this.event(e); } catch (er: any) { console.warn('[fame]', e.id, er); }
    });
  },

  // ---------- 운영 ----------
  // 1군 합류 · 이탈 (어떤 경로든: 매일 1군 명단을 비교)
  moves() {
    const s = this.st(), first = !Object.keys(s.at).length;
    const now: Dict = {};
    $.App.db.teams.forEach((t) => t.players.forEach((p: Player) => { if (p.role !== 'COACH') now[p.id] = [t, p]; }));
    if (!first) Object.entries(now).forEach(([pid, [t, p]]) => {
      const was = s.at[pid]; if (was === t.id) return;
      const f = $.Fame.icon(p) ? 100 : $.Fame.player(p);
      if (f >= 80) this.team(t, f >= 90 ? 2 : 1, `스타 ${p.name} 영입`);
      const old = was && $.App.db.teams.find((x) => x.id === was);
      if (old && f >= 85) this.team(old, -.5, `${p.name} 이적`);
    });
    s.at = Object.fromEntries(Object.entries(now).map(([pid, [t]]) => [pid, t.id]));
  },
  // 감독(헤드 코치) 교체: 1년에 두 번째부터 감점
  heads(today: string) {
    const s = this.st();
    $.App.db.teams.forEach((t) => {
      const h = typeof Coach !== 'undefined' && Coach.headOf ? Coach.headOf(t) : (t.staff || [])[0], id = h ? h.id : null, H = (s.head[t.id] ||= { id, at: [] });
      if (H.id === id) return;
      if (H.id && id) this.changed(t, today);
      H.id = id;
    });
  },
  changed(t: Team, today: string) {
    const H = (this.st().head[t.id] ||= { id: null, at: [] });
    H.at = [...H.at.filter((d: string) => d > $.Store.addDays(today, -365)), today];
    if (H.at.length >= 2) this.team(t, -1.5, '잦은 감독 교체');
  },
  // 재정: 매달 1일
  money(today: string) {
    if (typeof $.Fin === 'undefined' || !$.App.state.fin) return;
    const s = this.st(), B = $.Fin.st().bal;
    $.App.db.teams.forEach((t) => {
      const b = B[t.id]; if (b == null) return;
      const a = ($.Fin.annual(t) || {}).te || 1, deep = b < -a * .3;
      if (deep) {
        if (!s.crisis[t.id]) this.post(`[재정] ${t.short}, 커지는 적자에 재정 위기설`, `${t.name}의 적자 폭이 커지면서 재정 위기설이 돌고 있습니다. 구단 운영과 스토브리그 행보에 제동이 걸릴 수 있다는 우려가 나옵니다.`, null, 'crisis');
        s.crisis[t.id] = 1; this.team(t, -.7, '재정 위기');
      } else { delete s.crisis[t.id]; if (b < 0) this.team(t, -.2, '적자 운영'); }
    });
  },
  // ---------- 해마다 스토브리그 ----------
  yearly(today: string) {
    const s = this.st(), Y = +today.slice(0, 4);
    if (s.reset === Y) return; s.reset = Y;
    // 두 시즌 연속 부진
    $.App.db.teams.forEach((t) => {
      const y = s.yr[t.id] || {};
      if ((y[Y] || 0) < -2 && (y[Y - 1] || 0) < -2) this.team(t, -1, '두 시즌 연속 부진');
    });
    // 쉬는 선수
    const P = $.App.state.fameP;
    //   시즌 중 두 번(5월 · 9월) 모두 쉬고 있던 선수만 (스토브리그에 막 FA가 된 선수는 아니다)
    const I = s.idle || {};
    Object.entries(I).forEach(([pid, x]: any) => {
      if (x.n < 2) return; const h = $.Player.find(pid), p = h && h.p;
      if (p && p.role !== 'COACH' && !$.Fame.icon(p) && $.Fame.player(p) >= 30) this.player(p, x.k === 'free' ? -3 : -2, ({ free: '한 시즌 무소속', cl: '2군 시즌', sub: '후보 시즌' } as Dict)[x.k], false, true);
    });
    s.idle = {};
    // 되돌림 10%
    const T = $.App.state.fameT;
    Object.keys(T).forEach((k) => { T[k] = Math.round(T[k] * 90) / 100; });
    Object.keys(P).forEach((k) => { P[k] = Math.round(P[k] * 90) / 100; });
    // 새 별 · 이사회 기대
    s.goal = {};
    $.App.db.teams.forEach((t) => { this.sync(t); s.goal[t.id] = t.rep; this.sync(t); });
  },
  // 처음 켜질 때(새 커리어 · 예전 세이브): 이미 끝난 대회는 건너뛰고 지금부터 센다
  init(today: string) {
    const s = this.st(); if (s.init) return; s.init = 1;
    if ($.Schedule.events) $.Schedule.events.filter((e) => e.end < today).forEach((e) => { s.ev[e.id] = 1; });
    s.reset = today.slice(5) >= '11-16' ? +today.slice(0, 4) : +today.slice(0, 4) - 1;
  },
  idle() {
    const I = (this.st().idle ||= {}), mark = (p: Player, k: string) => { if (p && p.role !== 'COACH') { const x = (I[p.id] ||= { n: 0 }); x.n++; x.k = k; } };
    (($.App.db.free || {}).players || []).forEach((p) => mark(p, 'free'));
    $.App.db.teams.forEach((t) => { (t.cl || []).forEach((p: Player) => mark(p, 'cl')); t.players.filter((p: Player) => p.sub).forEach((p: Player) => mark(p, 'sub')); });
  },
  daily(today: string) {
    if (!this.on() || !$.Schedule.events) return;
    this.init(today);
    this.events(today);
    this.moves();
    this.heads(today);
    if (today.slice(8) === '01') this.money(today);
    if (['05-01', '09-01'].includes(today.slice(5))) this.idle();
    if (today.slice(5) === '11-16') this.yearly(today);
  },
};

// js/club.js 자리
export function install2() {
$.Views['club-finance'] = (el: HTMLElement) => Club.finance(el);
$.Views['club-salary-cap'] = (el: HTMLElement) => Club.cap(el);
$.Views['club-staff'] = (el: HTMLElement) => Club.staff(el);
$.Views['club-sponsors'] = (el: HTMLElement) => Club.sponsors(el);
$.Views['club-board'] = (el: HTMLElement) => Club.board(el);
$.Views['club-history'] = (el: HTMLElement) => Club.history(el);
}
// js/board.js 자리
export function install3() {
$.Engine.ACTS.mgrExtend = () => { const c = Board.contract(); c.to = $.Store.addDays(c.to, 730); c.renewed = true; };
// 첫 미팅 서명: 그대로 · 기간 1년 더 · 영입 예산 더 (요구는 평판 차이에 따라 될 수도 안 될 수도)
$.Engine.ACTS.mgrSign = (m: any, ask: any) => {
  const c = Board.contract(), T = c.offer || Board.terms($.Roster.team()), r = $.G.rand(($.App.state.seed || '') + c.team + $.Clock.today(), 'mgrAsk');
  let years = T.years, transfer = T.transfer, goal = T.goal, note = '';
  if (ask === 'years') { if (r < Math.max(.1, Math.min(.8, .35 + T.d / 40))) { years++; note = `이사회가 ${years}년 계약을 받아들였습니다.`; } else { $.World.apply({ board: -3 }, {}); note = `이사회가 기간 연장은 어렵다고 했습니다. ${years}년 계약으로 서명합니다.`; } }
  if (ask === 'budget') { if (r < .5) { transfer = Math.round(transfer * 1.3); goal = { ...goal, rank: Math.max(1, goal.rank - 1) }; c.budgetMul = 1.3; note = `영입 예산을 ${$.Player.money(transfer)} 원으로 늘리는 대신, 목표를 리그 ${goal.rank}위${goal.rank > 1 ? ' 안' : ''}으로 올렸습니다.`; } else { $.World.apply({ board: -2 }, {}); note = '이사회가 예산 증액은 어렵다고 했습니다. 제시한 예산으로 시작합니다.'; } }
  const from = $.Clock.today(), Y = $.Clock.year(from) + (from.slice(5) >= '11-01' ? 0 : -1) + years;
  Object.assign(c, { from, to: `${Y}-11-30`, years, goal, budget: { wage: T.wage, transfer }, spent: 0, signed: from });
  if (note) m.choices.find((x: any) => x.arg === ask).reply = note;
};
$.Engine.ACTS.mgrRenew = (m: any, yrs: any) => { const c = Board.contract(); c.to = `${+c.to.slice(0, 4) + (yrs || 2)}-11-30`; c.renewed = true; $.Market.post(`[오피셜] ${$.Roster.team().short}, ${($.App.state.manager || {}).name || ''} 감독과 재계약`, `${$.Sim.josa($.Roster.team().name, '이', '가')} 감독과 ${yrs || 2}년 재계약했습니다.`, null); };
$.Engine.ACTS.mgrLeave = () => { const c = Board.contract(); c.leaving = true; };
// 무직이면: 우리 경기 없음(그 팀 경기는 AI가 치른다), 새 팀에 부임하면 풀린다
(() => {
  if (!flags.season) { const today = $.Season.today.bind($.Season); $.Season.today = () => $.App.state.unemployed ? null : today(); }   // 시즌 모듈이 있으면 Season.today에서 (season.ts)
  const sw = $.Engine.switchTeam.bind($.Engine); $.Engine.switchTeam = (t: any) => {
    const un = $.App.state.unemployed; $.App.state.unemployed = null; sw(t);
    // 무직이었으면 옛 구단 재임 기간은 해임일까지. 상단 배지·포털도 새 팀으로
    if (un) { const j = ($.App.state.jobs || []).at(-1); if (j && j.team === un.from) { j.until = un.since; j.next = $.Clock.today(); } }
    if (typeof $.Portal !== 'undefined') $.Portal.setTeam($.Roster.team()); $.App.state.mgrContract = { team: t.id, from: $.Clock.today(), to: `${$.Clock.year($.Clock.today()) + 2}-11-30`, met: false }; Board.meet(); };   // 새 팀: 이사회 첫 미팅
})();
$.Engine.on((today: string) => { if ($.App.state.teamId && $.Results.list) Board.monthly(today); });
$.Engine.ACTS.tradeYes = (m: any) => {
  const a = $.Player.find(m.ctx.a), b = $.Player.find(m.ctx.b), my = $.Roster.team();
  const ok = a && b && a.p.role !== 'COACH' && b.p.role !== 'COACH' && !Trade.blocked(a.p) && !Trade.blocked(b.p) && a.t === my && b.t !== my && b.t.id !== 'free' && Trade.roleOk(my, a.p, b.p) && Trade.roleOk(b.t, b.p, a.p);
  if (ok) { Trade.swap(a.p, b.p); if (m.ctx.fee) $.World.ledger().push({ date: $.Clock.today(), label: `${a.p.name} 트레이드 이적료`, amount: Math.round(m.ctx.fee * 1e8) }); }
  else m.choices[0].reply = '그사이 상황이 바뀌어 트레이드는 무산됐습니다.';
};
$.Engine.ACTS.tradeNo = () => {};
// 트레이드설에 대한 답 (선수 메시지)
$.Engine.ACTS.rumorTalk = (m: any, arg: any) => {
  const pid = m.ctx.pid, hit = $.Player.find(pid); if (!hit) return;
  const p = hit.p, loy = $.Persona.hid(p, 'loyalty'), ours = m.ctx.ours !== false;
  if (typeof $.Meet !== 'undefined') $.Meet.clear(pid);
  if (arg === 'deny') { $.Rel.add(pid, ours ? 9 : 4, '트레이드설: 안심시킴'); if (typeof $.Meet !== 'undefined') $.Meet.st().denied[pid] = $.Clock.today(); }
  else if (arg === 'honest') $.Rel.add(pid, ours ? (loy >= 14 ? 6 : loy >= 10 ? 2 : -3) : (loy >= 10 ? 2 : -2), '트레이드설: 솔직하게 설명');
  else $.Rel.add(pid, ours ? -3 : -1, '트레이드설: 답을 피함');
};
$.Engine.on((today: string) => { if ($.App.state.teamId && $.App.db.free) Trade.daily(today); });

// 새 커리어: 부임하자마자 이사회 첫 미팅
(() => { const gs = $.Game.start.bind($.Game); $.Game.start = (...a: any[]) => { const r = gs(...a); try { $.App.state.mgrContract = null as any; Board.contract().met = false; Board.meet(); } catch (e: any) { console.warn('[board]', e); } return r; }; })();
// 바이아웃 지급은 영입 예산에서: 넘으면 이사회 신뢰 60 이상이어야 승인 (승인되면 신뢰 -2)
(() => {
  const ok = (fee: number) => { const left = Board.transferLeft(); if (fee <= left) return true; if ($.World.rel().board >= 60) { $.World.apply({ board: -2 }, {}); $.UI.toast(`영입 예산(남은 ${$.Player.money(Math.max(0, left))} 원)을 넘지만 이사회가 승인했습니다`, 3500); return true; } $.UI.toast(`이사회가 승인하지 않았습니다. 이번 시즌 남은 영입 예산은 ${$.Player.money(Math.max(0, left))} 원입니다.`, 4000); return false; };
  const fin0 = $.Neg.finish;
  $.Neg.finish = function (p: Player, t: Team, S: any, mode: string) { if (mode === 'transfer') { const b = $.Transfer.open$(p.id); if (b && !ok(b.fee)) return false; } return fin0.call(this, p, t, S, mode); };
  if (!flags.transfer) { const comp0 = $.Transfer.complete.bind($.Transfer);   // 이적 모듈이 있으면 Transfer.complete에서 (transfer.ts)
  $.Transfer.complete = (pid: any) => { const b = $.Transfer.open$(pid), c = Board.contract(); if (b && c) c.spent = (c.spent || 0) + b.fee; return comp0(pid); }; }
})();
}
// js/boardmeet.js 자리
export function install4() {
$.Views['club-meeting'] = (el: HTMLElement) => BoardMeet.render(el);

// 첫 미팅 · 재계약 제안을 메시지 대신 회의로
// Board.meet(회의실 판)은 Board 안에 (한 벌)
// 새 커리어(불러오기 뒤 새로 시작하면 페이지를 다시 읽는다)에서 첫 미팅이 아직 안 열렸으면 지금 연다
BoardMeet.ensure = () => {
  if (!$.App.state || !$.App.state.teamId || $.App.state.unemployed || !$.Roster.team()) return;
  const c = Board.contract(), D = BoardMeet.st();
  if (c && !c.signed && !c.met && !(D && D.team === $.App.state.teamId)) Board.meet();
};
Board.meetRenew = (yrs: any, retry: any) => BoardMeet.open('renew', { yrs, retry: !!retry });
// 시즌 목표: 감독 계약과 상관없이 매 시즌(스토브리그 시작부터) 이사회와 새로 정한다 (디스코드 문의: 시즌 중 재계약해도 처음 목표가 그대로 감)
//   goalY = 그 목표가 걸린 시즌 (스토브리그가 시작된 해 + 1). 첫 미팅에서 정한 목표도 그 시즌 것으로 친다
BoardMeet.goalY = () => { const d = $.Clock.today(), y = +d.slice(0, 4), st = ($.Schedule.events || []).find((e) => e.kind === 'stove' && e.start && e.start.slice(0, 4) === String(y)); return st && d >= st.start ? y + 1 : y; };
$.Engine.on((today: string) => {
  const t = $.Roster.team(); if (!t || $.App.state.unemployed || !$.App.state.teamId) return;
  const c = Board.contract(); if (!c || !(c.signed || c.met) || c.team !== t.id || BoardMeet.pending()) return;
  const Y = BoardMeet.goalY(); if ((c.goalY || 0) >= Y && (c.budY || 0) >= Y) return;
  const stv = ($.Schedule.events || []).find((e) => e.kind === 'stove' && e.start && e.start.slice(0, 4) === String(Y - 1));
  if (!c.goalY) { const at = [c.signed, c.met, c.from].find((v: any) => /^\d{4}-\d\d-\d\d/.test(String(v || ''))) || ''; c.goalY = at && stv && at >= stv.start ? Y : Y - 1; }   // 예전 세이브: 이번 스토브리그 안에 계약 · 목표를 정했으면 이번 시즌 목표로 본다, 아니면 지난 시즌 것
  if (!stv || stv.start > today) return;   // 스토브리그가 시작된 뒤에만
  if (!c.budY) c.budY = c.signed && c.signed >= stv.start ? Y : Y - 1;   // 예산을 나눈 시즌 (이 표시가 없던 세이브: 이번 스토브리그에 부임했으면 이미 나눴다)
  // 목표는 재계약 회의에서 이미 정했으면 예산만. 예산만 다시 정하는 건 해가 바뀌기 전까지 (시즌 중에는 바꾸지 않는다)
  const only = c.goalY >= Y && !!c.goal; if (only && (c.budY >= Y || today >= `${Y}-01-01`)) return;
  try { BoardMeet.open('season', { goalY: Y, ...(only ? { only: 1 } : {}) }); } catch (e: any) { console.warn('[boardmeet]', e); }
});
// 연봉 예산 증액(+10%)은 우리 팀 예산에 반영
(() => {
  // 연봉 예산 조율은 Club.budget에서 (한 벌)
  // 회의가 남아 있으면 날짜를 넘기기 전에 회의실로
  const go = $.Engine.continue.bind($.Engine);
  $.Engine.continue = function () {
    BoardMeet.ensure();
    if (!this.busy && BoardMeet.pending() && !$.MatchLock.on()) { $.UI.toast('이사회가 회의실에서 기다리고 있습니다'); $.Router.go('club-meeting'); return; }
    return go();
  };
  // 새 커리어 첫 화면: 회의실로 바로
  const home = $.Views['portal-overview'];
  if (home) $.Views['portal-overview'] = (el: HTMLElement) => { BoardMeet.ensure(); if (BoardMeet.pending() && (BoardMeet.st().kind === 'first' || !BoardMeet._shown)) { BoardMeet._shown = true; return $.Router.go('club-meeting'); } return home(el); };
})();
}
// js/fame2.js 자리
export function install5() {

// 수상 → 선수 명성
if (typeof $.Awards !== 'undefined') {
  const give0 = $.Awards.give.bind($.Awards);
  $.Awards.give = function (pid: string, Y: string, k: string, label: string) {
    const had = (this.st().hon[pid] || []).some((h: any) => h.label === label);
    give0(pid, Y, k, label);
    if (!had && FameDyn.on() && FameDyn.AWARD[k]) { const h = $.Player.find(pid); if (h) FameDyn.player(h.p, FameDyn.AWARD[k], label); }
  };
}
// 우리 감독 경질도 감독 교체로 센다
// (Board.fire 안에서 한 벌)
$.Engine.on((today: string) => { try { FameDyn.daily(today); } catch (e: any) { console.warn('[fame]', e); } });
}
