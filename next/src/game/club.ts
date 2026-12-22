// 구단 · 코치 능력치 · 이사회 · 트레이드 · 이사회 회의실 · 명성 변화 (3.0.0 7단계): 옛 js/coaches.js + club.js + board.js + boardmeet.js + fame2.js
//   한 벌로 편 것: Club.budget(옛 boardmeet 연봉 예산 조율) · Board.meet(옛 boardmeet 회의실) · Board.fire(옛 fame2 감독 교체) · Trade.swap(옛 contract2 선수 마음 정리)
//   다른 모듈에서 편 것: Transfer.complete의 이사회 영입 예산(transfer.ts) · Season.today의 무직 처리(season.ts)
//   그대로 감싸는 것: Engine.switchTeam · Game.start · Neg.finish · Awards.give (그 파일을 옮길 때) · 화면(Club.board · Portal.render · Views · Engine.continue)은 10단계
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { Dict } from '../engine/types';
import { flags } from './flags';
let $: any = {};
export const ENV = ['$', 'App', 'Awards', 'Career', 'Clock', 'Cond', 'Contract', 'Draft', 'Engine', 'Faces', 'Fame', 'Fantasy', 'Fin', 'Fmt', 'G', 'Game', 'Ident', 'Inbox', 'MOCK', 'Manager', 'Market', 'Mastery', 'MatchLock', 'Meet', 'Neg', 'Persona', 'Player', 'Portal', 'Rel', 'Results', 'Rivalry', 'Roster', 'Router', 'Schedule', 'Season', 'Sim', 'Squad', 'Store', 'Stove', 'Transfer', 'UI', 'Views', 'World'] as const;
export function link(env: any) { $ = env; flags.club = true; }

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
  of(s: any, t: any) {
    if (!s) return null;
    const d = this.data[s.id]; if (d) return d;
    const fame = typeof $.Fame !== 'undefined' ? $.Fame.team(t || $.App.db.teams.find((x: any) => x.id === s.team)) : 50, r = $.Ident.rng('coach:' + s.id), base = 6 + fame * .08;
    const o: Dict = { traits: [], head: false }; this.STATS.forEach(([k]: any) => { o[k] = Math.max(3, Math.min(18, Math.round(base + (r() - .5) * 6))); });
    return (this.data[s.id] = o);
  },
  // 헤드 코치: 헤드 표시가 있는 코치(여럿이면 능력치 합이 큰 쪽), 없으면 명단 첫 번째.
  //   플레이어 팀은 감독(플레이어)이 헤드 코치 자리라 스태프는 모두 일반 코치 (헤드 보정은 AI 구단만 — 난이도)
  mine(t: any) { return !!t && t.id === $.App.state.teamId && !$.App.state.unemployed; },
  headOf(t: any) {
    const st = (t && t.staff) || []; if (!st.length || this.mine(t)) return null;
    const sum = (s: any) => { const c = this.of(s, t); return this.STATS.reduce((a: any, [k]: any) => a + c[k], 0); };
    const hs = st.filter((s: any) => this.of(s, t).head); return (hs.length ? hs : [st[0]]).sort((a: any, b: any) => sum(b) - sum(a))[0];
  },
  val(s: any, t: any, k: any) { const c = this.of(s, t); return (c[k] || 10) * (s === this.headOf(t) ? this.HEAD : 1); },
  // 팀 코칭 (분업): { draft, manage, tactic, develop, by: { k: 코치 }, traits: Set, head }
  team(t: any) {
    if (!t) return { draft: 6, manage: 8, tactic: 8, develop: 8, by: {}, traits: new Set(), head: null };
    let key = t.id + ':' + (this.mine(t) ? 'me' : '') + ':'; const SF = t.staff || [];   // 예전 map · join과 같은 문자열 (배열을 만들지 않는다)
    for (let i = 0; i < SF.length; i++) key += (i ? ',' : '') + (SF[i].id ?? '');
    if (this._c[key]) return this._c[key];
    const o: Dict = { by: {}, traits: new Set(), head: this.headOf(t) };
    this.STATS.forEach(([k]: any) => { let best: any = null, v = 6; (t.staff || []).forEach((s: any) => { const x = this.val(s, t, k); if (x > v) { v = x; best = s; } }); o[k] = Math.round(v * 10) / 10; o.by[k] = best; });
    (t.staff || []).forEach((s: any) => (this.of(s, t).traits || []).forEach((x: any) => o.traits.add(x)));
    if (o.traits.has('zhuge')) o.tactic += 2;   // 제갈량
    return (this._c[key] = o);
  },
  has(t: any, x: any) { return !!t && this.team(t).traits.has(x); },
  teamOf(p: any) { const id = p.loan ? p.loan.to : p.gen ? (p.org || p.team) : p.team; return $.App.db.teams.find((t: any) => t.id === id) || null; },

  // ---------- 효과 ----------
  // 밴픽 역량 (그 세트 상황 포함): 주사위 · 피어리스 전문가 · 확실한 플랜 · 후픽 장인
  draftR(S: any, k: any) {
    const t = $.Draft.side(S, k), c = this.team(t); let r = c.draft;
    if (c.traits.has('dice')) r *= [.7, 1, 1.3][Math.floor($.G.rand((S.series && S.series.key) + ':' + t.id, 'dice') * 3)]!;
    if (c.traits.has('fearless-pro')) r += Math.min(3, ((S.game || 1) - 1) * 1);
    if (c.traits.has('sure-plan') && (S.game || 1) === 1) r += 3;
    if (c.traits.has('red-side') && k === 'R') r += 2;
    return Math.max(1, Math.min(26, r));
  },
  // 공식 경기 정보 (key = 경기 id)
  matchOf(key: any) { if (!key || typeof $.Schedule === 'undefined' || !$.Schedule.all) return null; const M = (this._m ||= {}); if (!(key in M)) M[key] = $.Schedule.all.find((m: any) => m.id === key) || null; return M[key]; },
  bigStage(key: any) { const m = this.matchOf(key), e = m && $.Schedule.eventOf(m); return !!e && (e.league === 'INTL' || e.kind === 'playoffs'); },
  // 경기 전술 값 (경기 상황 포함): 큰 무대 · 대대대(Bo5) · 절치부심/승승장구(연패 · 연승 중)
  tacticFor(t: any, key: any, bo: any) {
    const c = this.team(t); let v = c.tactic;
    if (c.traits.has('big-stage') && this.bigStage(key)) v += 2;
    if (c.traits.has('daedaedae') && bo === 5) v += 3;
    const st = typeof $.Cond !== 'undefined' ? ($.Cond.st().streak || {})[t.id] || 0 : 0;
    if (c.traits.has('comeback-will') && st <= -2) v += 2;
    if (c.traits.has('win-streak') && st >= 2) v += 1.5;
    return v;
  },
  // 사기 변화 배율 (선수 관리 · 정신적 지주)
  moraleMul(t: any, v: any) { const c = this.team(t); return v < 0 ? Math.max(.3, (1.3 - c.manage / 20 * .6) * (c.traits.has('pillar') ? .6 : 1)) : .8 + c.manage / 20 * .4; },
  // 성장 배율 (육성 · C언어 · 2군 장인). 2군 · 아카데미는 2군 코치진 육성도 본다
  devMul(p: any, lv: any) {
    const t = this.teamOf(p); if (!t) return 1;
    const c = this.team(t); let d = c.develop;
    if (lv !== 'first') (t.clStaff || []).forEach((s: any) => { d = Math.max(d, (this.of(s, t).develop || 0)); });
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
  pay0(t: any) { const k = $.App.state && $.App.state.econV2 ? '_pay0e' : '_pay0'; return (t[k] ||= (t._base ? t._base.players : t.players).reduce((s: any, p: any) => s + $.Contract.base(p, t).salary, 0)); },
  // 2027 로스터 연봉 (2026-12-16 베타 피드백: 하위권 팀이 너무 여유롭다): 예산 기준을 시작 로스터(2026) 대신 2027 공식 스토브 결과 로스터로.
  //   BFX처럼 2026 주전이 다 떠나고 싼 선수로 채운 팀이 옛 연봉 기준 예산을 그대로 들고 시작해 연봉 여유가 30억 가까이 남던 문제.
  //   데이터에 없는 선수가 들어온 포지션은 리그 연봉 중간값 · 그 팀이 원래 쓰던 1인당 연봉 중 작은 쪽으로 채운다. 한 번 계산해 두고 바뀌지 않는다 (세이브의 bud27 = 새 커리어만)
  pay27(t: any) {
    if (t._pay27 != null) return t._pay27;
    const R = (typeof $.Stove !== 'undefined' && $.Stove.D && $.Stove.D.result) || {}, T = $.App.db.teams, first = new Set(T.map((x: any) => x.id)), by: Dict = {};
    const add = (p: any, cur: any) => { if (!p || p.role === 'COACH') return; const r = R[p.id], to = r && r.to !== undefined ? r.to : cur; if (first.has(to)) (by[to] ||= []).push(p); };
    T.forEach((x: any) => { const B = x._base || { players: x.players, cl: x.cl || [] }; B.players.forEach((p: any) => add(p, x.id)); (B.cl || []).forEach((p: any) => add(p, null)); });
    const F = $.App.db.free; ((F && (F._base || F.players)) || []).forEach((p: any) => add(p, null));
    const med: Dict = {}; T.forEach((x: any) => (by[x.id] || []).forEach((p: any) => (med[x.league] ||= []).push($.Contract.base(p, x).salary)));
    Object.values(med).forEach((a: any) => a.sort((a: any, b: any) => a - b));
    T.forEach((x: any) => { const L = by[x.id] || [], m = med[x.league] || [1], n0 = ((x._base || x).players || []).filter((p: any) => p.role !== 'COACH').length, fill = Math.min(m[Math.floor(m.length / 2)], this.pay0(x) / Math.max(5, n0));   // 빈 자리: 리그 중간값과 그 팀이 원래 쓰던 1인당 연봉 중 작은 쪽
      x._pay27 = L.reduce((s: any, p: any) => s + $.Contract.base(p, x).salary, 0) + $.G.ROLES.filter((r: any) => !L.some((p: any) => p.role === r)).length * fill; });
    return t._pay27;
  },
  base0(t: any) { return $.App.state && $.App.state.bud27 && !(typeof $.Fantasy !== 'undefined' && $.Fantasy.on && $.Fantasy.on()) ? this.pay27(t) : this.pay0(t); },
  budgetV2(t: any) {
    const L = ({ LCK: 1, LPL: 1.3, LEC: .6, LCS: .7 } as Dict)[t.league] || 1, f = Math.max(1, Math.min(5, Math.round(t.fin || 2))), p0 = this.base0(t);
    const extra = Math.min(p0 * ([1.05, 1.1, 1.18, 1.27, 1.36][f - 1]! - 1), f * 4 * L) + 3 * L, floor = (f * 3 + 10) * L;
    return Math.round(Math.max(floor, p0 + extra) / .65 * (typeof $.Fin !== 'undefined' ? $.Fin.budgetMul(t) : 1));
  },
  budgetBase(t: any) { if ($.App.state && $.App.state.econV2) return this.budgetV2(t); return Math.round((Math.round(Math.max(((t.fin || 2) * 40 + 30) * (({ LCK: 1, LPL: 1.3, LEC: .6, LCS: .7 } as Dict)[t.league] || 1), this.pay0(t) / .65 * 1.02))) * (typeof $.Fin !== 'undefined' ? $.Fin.budgetMul(t) : 1)); },   // 잔고 배율 (js/finance.js): 적자면 줄고 넉넉하면 는다
  // 최종: 이사회 회의실에서 조율한 연봉 예산(배율 · 증감)을 우리 팀 예산에 (옛 boardmeet). 연봉 한도(65%)가 조율한 만큼 늘거나 준다
  budget(t: any) { return Math.round(Club.budgetBase(t) * Club._bmMul(t) + Club._bmAdd(t) / .65); },
  _bud0(t: any) { return Club.budgetBase(t); },
  _bmMul(t: any) { const c = $.App.state.mgrContract; return t && t.id === $.App.state.teamId && c && c.team === t.id && c.budget && c.budget.wageMul ? c.budget.wageMul : 1; },
  _bmAdd(t: any) { const c = $.App.state.mgrContract; return t && t.id === $.App.state.teamId && c && c.team === t.id && c.budget && c.budget.wageAdd ? c.budget.wageAdd : 0; },
  // 오늘로 계약이 끝나는 선수 (재정 화면용): 커리어 첫날(11/16)에는 2026 계약이 그날 끝나 연봉에 잡혀 있어, 2027 기준 예산보다 크게 넘친 것처럼 빨간 경고가 떴다
  expiring(t: any) { const d = $.Clock.today(), L = t.players.filter((p: any) => { const c = $.Contract.of(p, t); return c && c.end && c.end <= d; }); return { n: L.length, pay: L.reduce((s: any, p: any) => s + $.Player.salary(p, t), 0) }; },
  // 재정 화면의 연간 수지도 오늘 끝나는 계약은 빼고 본다 (첫날 '연 예상 수지 −11억'처럼 끝나는 2026 연봉 기준으로 빨갛게 뜨던 것)
  annualNow(t: any) { const d = $.Clock.today(), keep = t.players, L = keep.filter((p: any) => { const c = $.Contract.of(p, t); return !(c && c.end && c.end <= d); }); if (L.length === keep.length) return $.Fin.annual(t); t.players = L; try { return $.Fin.annual(t); } finally { t.players = keep; } },
  wageRoom(t: any) { return this.budget(t) * .65 - this.payroll(t); },
  payroll(t: any) { return t.players.reduce((s: any, p: any) => s + $.Player.salary(p, t), 0); },
  staffPay(t: any) { return (t.staff || []).reduce((s: any, p: any) => s + $.Player.salary(p, t), 0); },
  money: (v: any) => $.Player.money(v),
  bar(label: any, v: any, max: any, color: any = 'var(--gold)') {
    return `<div class="cr-meter"><span>${label}</span><div class="cr-bar"><i style="width:${Math.min(100, v / max * 100)}%;background:${color}"></i></div><b class="num">${$.Player.money(v)}</b></div>`;
  },

  // ---------- 재정 ---------- (js/finance.js)
  //   위: 잔고(큰 숫자) · 연봉 예산 사용률 · 영입 예산 · 감독 계약 / 가운데: 수입 · 지출 구성(비중) · 잔고 추이(정산 기록, 없으면 12개월 예상)
  //   아래: 월별 수지 · 주요 스폰서 · 최근 큰 거래(장부)
  async finance(el: any) {
    await Promise.all([$.Portal.ready, $.Mastery.load()]);
    const t = this.team(), A = this.annualNow(t), bal = $.Fin.bal(t), S = $.Fin.st(), hist = (S.hist || []).slice(-12), net = A.ti - A.te, M = (v: any) => $.Fin.money(Math.round(v * 10) / 10);
    const c = Board.contract(), wageLim = Club.budget(t) * .65, wage = this.payroll(t) - this.expiring(t).pay, expN = this.expiring(t).n, tLeft = Board.transferLeft(), tTot = c && c.budget ? c.budget.transfer : null;
    const lastNet = hist.length ? hist.at(-1).net : net / 12, negN = S.neg[t.id] || 0;
    // 잔고 추이: 정산 기록 + 앞으로 12개월 예상 (지금 수지 그대로 가면)
    const past = hist.map((x: any) => ({ m: x.m, v: x.bal, real: true })), start = past.length ? past.at(-1) : { m: $.Clock.today().slice(0, 7), v: bal, real: true };
    const fut = Array.from({ length: 12 }, (_: any, k: any) => { const d = new Date(start.m + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + k + 1); return { m: d.toISOString().slice(0, 7), v: start.v + net / 12 * (k + 1), real: false }; });
    const pts = [...(past.length ? past : [start]), ...fut], lo = Math.min(0, ...pts.map((x: any) => x.v)), hi = Math.max(1, ...pts.map((x: any) => x.v)), W = 600, H = 170, P = 8;
    const X = (i: any) => P + i / Math.max(1, pts.length - 1) * (W - P * 2), Y = (v: any) => P + (hi - v) / (hi - lo || 1) * (H - P * 2);
    const realN = past.length ? past.length : 1, path = (a: any, b: any) => pts.slice(a, b).map((x: any, k: any) => `${k ? 'L' : 'M'}${X(a + k).toFixed(1)},${Y(x.v).toFixed(1)}`).join(' ');
    const zeroY = Y(0).toFixed(1), endV = pts.at(-1).v;
    const part = (o: any, tot: any, ko: any, cls: any) => Object.entries(o).filter(([, v]: any) => v > 0).sort((a: any, b: any) => b[1] - a[1]).map(([k, v]: any) => `<div class="fn2-row"><span>${ko[k] || k}</span><div class="fn2-bar ${cls}"><i style="width:${Math.max(1.5, v / tot * 100)}%"></i></div><b>${M(v)}</b><em>${Math.round(v / tot * 100)}%</em></div>`).join('');
    const mb = hist.length ? hist : [{ m: $.Clock.today().slice(0, 7), net: net / 12, est: true }], mx = Math.max(...mb.map((x: any) => Math.abs(x.net))) || 1;
    const spon = $.Fin.ensure(t).filter(Boolean).sort((a: any, b: any) => b.value - a.value).slice(0, 5);
    const led = ($.World.ledger() || []).slice(-6).reverse();
    const gauge = (v: any, max: any, warn: any) => `<div class="fn2-gauge ${warn ? 'warn' : ''}"><i style="width:${Math.min(100, v / (max || 1) * 100)}%"></i></div>`;
    el.innerHTML = `
      <div class="cr-page fn2">
        <div class="fn2-top">
          <div class="card fn2-hero"><small>구단 잔고 · ${$.Fin.OWNER_KO[$.Fin.owner(t)]}</small><b class="${bal < 0 ? 'neg' : ''}">${$.Fin.money(bal)}</b>
            <span class="${lastNet < 0 ? 'neg' : 'pos'}">${lastNet >= 0 ? '▲' : '▼'} ${M(Math.abs(lastNet))} ${hist.length ? `지난달(${hist.at(-1).m.slice(5)}월) 정산` : '한 달 예상'}</span>
            <p>연 예상 수지 <b class="${net < 0 ? 'neg' : 'pos'}">${net >= 0 ? '+' : '−'}${M(Math.abs(net))}</b>${negN ? ` · <em class="neg">적자 ${negN}개월째</em>` : ''}</p></div>
          <div class="card fn2-kpi"><small>선수 연봉 예산</small><b>${M(wage)} <i>/ ${M(wageLim)}</i></b>${gauge(wage, wageLim, wage > wageLim)}<p>${wage > wageLim ? `예산보다 ${M(wage - wageLim)} 많습니다` : `여유 ${M(wageLim - wage)}`}${expN ? ` <small class="cr-dim">· 오늘 계약이 끝나는 ${expN}명 제외</small>` : ''}</p></div>
          <div class="card fn2-kpi"><small>이번 시즌 영입 예산 <span>바이아웃 · 이적</span></small>${tTot != null ? `<b>${M(Math.max(0, tLeft))} <i>남음 / ${M(tTot)}</i></b>${gauge(tTot - Math.max(0, tLeft), tTot, tLeft < 0)}<p>스토브리그마다 이사회가 새로 정합니다</p>` : '<b>-</b><p>이사회 미팅 뒤 정해집니다</p>'}</div>
          <div class="card fn2-kpi"><small>감독 계약 · 시즌 목표</small><b>${c && c.to ? c.to.replace(/-/g, '.') : '-'}<i>까지</i></b><p>${c && c.goal ? `${$.UI.esc(c.goal.text)} (리그 ${c.goal.rank}위 안)` : '목표 미정'}</p><p>이사회 신뢰 <b>${Math.round($.World.rel().board)}</b></p></div>
        </div>
        <div class="fn2-mid">
          <div class="card fn2-split">
            <div><h3>수입 <small>연 ${M(A.ti)}</small></h3>${part(A.inc, A.ti, $.Fin.INC_KO, 'inc')}</div>
            <div><h3>지출 <small>연 ${M(A.te)}</small></h3>${part(A.exp, A.te, $.Fin.EXP_KO, 'exp')}</div>
          </div>
          <div class="card fn2-trend"><h3>잔고 추이 <small>${past.length ? `실제 정산 ${past.length}개월` : '첫 정산 전'} · 점선은 지금 수지 그대로 갈 때 12개월 예상</small></h3>
            <div class="fn2-svgw"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="fn2-svg">
              <line x1="${P}" x2="${W - P}" y1="${zeroY}" y2="${zeroY}" class="zero"/>
              ${realN > 1 ? `<path d="${path(0, realN)}" class="real"/>` : ''}
              <path d="${path(realN - 1, pts.length)}" class="proj ${endV < 0 ? 'neg' : ''}"/>
              ${pts.map((x: any, i: any) => `<rect x="${(X(i) - (W / pts.length) / 2).toFixed(1)}" y="0" width="${(W / pts.length).toFixed(1)}" height="${H}" class="hit" data-tip="${x.m.replace('-', '.')} ${x.real ? '잔고' : '예상'} ${$.Fin.money(Math.round(x.v * 10) / 10)}" data-x="${X(i).toFixed(1)}" data-y="${Y(x.v).toFixed(1)}"/>`).join('')}
              <circle class="dot" r="4" cx="-10" cy="-10"/>
            </svg><div class="fn2-tip"></div></div>
            <div class="fn2-axis"><span>${pts[0].m.replace('-', '.')}</span><span>0억 선</span><span>${pts.at(-1).m.replace('-', '.')} 예상 ${$.Fin.money(Math.round(endV))}</span></div>
          </div>
        </div>
        <div class="fn2-bot">
          <div class="card"><h3>월별 수지 <small>${hist.length ? `최근 ${hist.length}개월 정산` : '첫 정산 전 · 예상'}</small></h3>
            <div class="fn2-months">${mb.map((x: any) => `<div class="fn2-mo" title="${x.m} ${$.Fin.money(Math.round(x.net * 10) / 10)}"><div class="up">${x.net >= 0 ? `<i style="height:${x.net / mx * 80}%"><em>+${M(x.net)}</em></i>` : ''}</div><div class="dn">${x.net < 0 ? `<i style="height:${-x.net / mx * 80}%"><em>−${M(-x.net)}</em></i>` : ''}</div><small>${x.est ? '예상' : x.m.slice(5) + '월'}</small></div>`).join('')}</div></div>
          <div class="card"><h3>주요 스폰서 <a class="fn2-link" href="#club-sponsors">전체 →</a></h3>${spon.map((d: any) => `<div class="fn2-sp"><b>${$.UI.esc($.Fin.label(t, d))}</b><span>${$.Fin.SLOTS[d.slot][0]}</span><em>연 ${$.Fin.money(d.value)}</em></div>`).join('') || '<p class="cr-dim">스폰서가 없습니다</p>'}</div>
          <div class="card"><h3>최근 큰 거래 <small>이적료 · 바이아웃 · 계약금 · 추가 예산</small></h3>${led.length ? led.map((x: any) => `<div class="fn2-led"><span>${(x.date || '').replace(/-/g, '.').slice(2)}</span><b>${$.UI.esc(x.label || '기타 지출입')}</b><em class="${x.amount < 0 ? 'neg' : 'pos'}">${x.amount >= 0 ? '+' : '−'}${$.Fin.money(Math.abs(x.amount) / 1e8)}</em></div>`).join('') : '<p class="cr-dim">아직 기록이 없습니다</p>'}</div>
        </div>
      </div>`;
    // 잔고 추이 마우스 오버: 세로 영역 전체가 맞는 자리 (선이 얇아도 잡히게)
    const svg = $.$('.fn2-svg', el), tip = $.$('.fn2-tip', el), dot = $.$('.fn2-svg .dot', el);
    svg.onmousemove = (e: any) => { const r = e.target.closest('.hit'); if (!r) return; dot.setAttribute('cx', r.dataset.x); dot.setAttribute('cy', r.dataset.y); const box = svg.getBoundingClientRect(); tip.textContent = r.dataset.tip; tip.style.left = Math.min(box.width - 150, Math.max(0, r.dataset.x / W * box.width - 70)) + 'px'; tip.style.top = Math.max(0, r.dataset.y / H * box.height - 34) + 'px'; tip.classList.add('on'); };
    svg.onmouseleave = () => { tip.classList.remove('on'); dot.setAttribute('cx', -10); };
  },

  // ---------- 샐러리캡 ----------
  CAP: { LCK: { cap: 40, rule: '상위 5인 연봉 합산', tiers: [[40, 60, '25%'], [60, 80, '35%'], [80, 100, '50%'], [100, 999, '60%']] }, LEC: { cap: 23, rule: 'SFR · 선수단 지출 상한 (환산)', tiers: [[23, 999, '초과분 제재']] } },
  // 상위 5인 합산(LCK) → 구간별 부담금. extra: 이 선수의 연봉을 바꿔 넣어 계산 (협상 중 미리보기)
  tax(t: any, extra: any) {
    const C = this.CAP.LCK, pays = t.players.filter((p: any) => !extra || p.id !== extra.pid).map((p: any) => $.Player.salary(p, t));
    if (extra) pays.push(extra.salary);
    const used = pays.sort((a: any, b: any) => b - a).slice(0, 5).reduce((s: any, v: any) => s + v, 0);
    const tax = t.league !== 'LCK' ? 0 : C.tiers.reduce((s: any, [a, b, r]: any) => s + Math.max(0, Math.min(used, b) - a) * parseFloat(r) / 100, 0);
    return { used, tax: Math.round(tax * 10) / 10 };
  },
  async cap(el: any) {
    await Promise.all([$.Portal.ready, $.Mastery.load()]);
    const t = this.team(), L = $.App.db.leagues.find((l: any) => l.id === t.league), C = this.CAP[t.league];
    const pays = t.players.map((p: any) => ({ p, v: $.Player.salary(p, t) })).sort((a: any, b: any) => b.v - a.v);
    const top5 = pays.slice(0, 5).reduce((s: any, x: any) => s + x.v, 0), all = pays.reduce((s: any, x: any) => s + x.v, 0);
    const used = C && t.league === 'LCK' ? top5 : all;
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head">
          <div class="rs-title"><h2>샐러리캡 <small>${t.league}</small></h2><span>${(L ? L.rules : []).map($.UI.esc).join(' · ')}</span></div>
          <div class="rs-stats">
            <div><span class="k">${C ? C.rule : '선수단 연봉 합계'}</span><b>${this.money(used)}</b></div>
            <div><span class="k">상한</span><b>${C ? this.money(C.cap) : '없음'}</b></div>
            <div><span class="k">여유</span><b class="${C && used > C.cap ? 'warn' : ''}">${C ? (used > C.cap ? '초과 ' : '') + this.money(Math.abs(C.cap - used)) : '-'}</b></div>
            ${t.league === 'LCK' ? `<div><span class="k">예상 부담금 (11월 1일)</span><b class="${this.tax(t).tax ? 'warn' : ''}">${this.money(this.tax(t).tax)}</b></div>` : ''}
          </div>
        </div>
        ${C ? `<div class="card"><div class="card-head"><h3>상한 사용률</h3></div>
          <div class="cap-bar"><i style="width:${Math.min(100, used / C.cap * 100)}%" class="${used > C.cap ? 'over' : ''}"></i><span style="left:100%">상한</span></div>
          ${C.tiers.length > 1 ? `<div class="cap-tiers">${C.tiers.map(([a, b, r]: any) => `<div class="${used > a ? 'on' : ''}"><b>${a}억 초과${b < 999 ? ` ~ ${b}억` : ''}</b><span>사치세 ${r}</span></div>`).join('')}</div>` : ''}
        </div>` : '<div class="card fx-empty"><b>이 리그는 연봉 상한이 없습니다</b><span>예산 안에서 자유롭게 계약할 수 있습니다.</span></div>'}
        <div class="card"><div class="card-head"><h3>선수 연봉</h3></div>
          ${pays.map((x: any, i: any) => `<div class="cap-row ${t.league === 'LCK' && i < 5 ? 'top' : ''}" data-pid="${x.p.id}">${$.G.face(x.p, 'pl-ph')}${$.G.ovr(x.p)}<b>${$.UI.esc(x.p.name)}</b>${$.G.pos(x.p.role)}<div class="cr-bar"><i style="width:${x.v / pays[0].v * 100}%;background:var(--gold)"></i></div><span class="num">${this.money(x.v)}</span></div>`).join('')}
          ${t.league === 'LCK' ? '<p class="cr-note">금색 표시 5명이 샐러리캡 계산에 들어갑니다.</p>' : ''}
        </div>
      </div>`;
    el.addEventListener('click', (e: any) => { const r = e.target.closest('[data-pid]'); if (r) $.Player.open(r.dataset.pid); });
  },

  // ---------- 코칭스태프 ----------
  VACANT: [['분석관', '상대·메타 분석'], ['데이터 분석가', '경기 데이터 정리'], ['피지컬 트레이너', '체력·자세 관리'], ['심리 상담사', '멘탈 관리']],
  async staff(el: any) {
    await $.Portal.ready;
    const t = this.team(), m = $.Career.m();
    el.innerHTML = `
      <div class="cr-page">
        ${$.Career.head('코칭스태프', `${$.UI.esc(t.name)} 스태프 · 능력치마다 가장 뛰어난 코치가 맡습니다 · 특성은 코치 전원 것을 모두 적용`)}
        ${Coach.teamHtml(t)}
        <div class="sf-grid">
          <div class="card sf-card me"><div class="sf-av">${$.Faces.manager(m)}</div><b>${$.UI.esc(m.displayName || m.name)}</b><span>감독 (나)</span><small>${$.Career.contract(m, t).from.replace(/-/g, '.')} 부임</small></div>
          ${(t.staff || []).map((s: any) => { const [cs, cc] = $.Player.contractState(s), CT = Coach.team(t), lead = Coach.STATS.filter(([k]: any) => CT.by[k] === s).map(([, l]: any) => l); return `
            <div class="card sf-card" data-pid="${s.id}">${$.G.face(s, 'sf-photo')}<b>${$.UI.esc(s.name)}</b><span>${CT.head === s ? '헤드 코치' : '코치'}${lead.length ? ' · ' + lead.join('·') + ' 담당' : ''}</span>
              ${Coach.statsHtml(s, t)}
              <small>${$.G.flag(s.nation)} ${$.UI.esc(s.nativeName || s.realName || '')}</small>
              <span class="ct-st ${cc}">${cs}</span></div>`; }).join('')}
          ${this.VACANT.map(([r, d]: any) => `<div class="card sf-card empty"><div class="sf-photo pl-ph-empty">+</div><b>${r}</b><span>${d}</span><button class="btn-ghost sf-hire">채용 공고</button></div>`).join('')}
        </div>
      </div>`;
    el.addEventListener('click', (e: any) => {
      if (e.target.closest('.sf-hire')) { $.UI.toast('스태프 채용 기능 준비 중'); return; } // TODO: 기능 연결 — 스태프 채용
      const r = e.target.closest('[data-pid]'); if (r) $.Player.open(r.dataset.pid);
    });
  },

  // ---------- 스폰서 ---------- (js/finance.js)
  get SLOTS() { return $.Fin.SLOTS; },
  sponsorRows(t: any) { return $.Fin.ensure(t).map((d: any, i: any) => d ? { slot: $.Fin.SLOTS[i][0], cat: $.Fin.SLOTS[i][1], st: d.end.slice(0, 4) <= $.Clock.today().slice(0, 4) ? 'talk' : 'ok', value: d.value, end: d.end, name: $.Fin.label(t, d), d } : { slot: $.Fin.SLOTS[i][0], cat: $.Fin.SLOTS[i][1], st: 'vacant', value: 0 }); },
  sponsorIncome(t: any) { return $.Fin.sponsorIncome(t); },
  async sponsors(el: any) {
    await $.Portal.ready;
    const t = this.team(), rows = this.sponsorRows(t), total = this.sponsorIncome(t), pend = $.Fin.st().pend || {};
    const ST: Dict = { ok: ['계약 중', 'stable'], talk: ['올해 만료', 'unstable'], vacant: ['공석', 'vacant'] };
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head">
          <div class="rs-title"><h2>스폰서</h2><span>금액은 구단 명성 · 성적에 따라 정해지고, 국제대회 진출 · 우승 때 성과 보너스가 나옵니다</span></div>
          <div class="rs-stats"><div><span class="k">연간 스폰서 수입</span><b>${this.money(total)}</b></div><div><span class="k">스폰서</span><b>${rows.filter((x: any) => x.st !== 'vacant').length}/${rows.length}</b></div></div>
        </div>
        <div class="sp-grid">${rows.map((x: any, i: any) => `
          <div class="card sp-card ${x.st}">
            <span class="ot-st ${ST[x.st][1]}">${pend[i] ? '재계약 제안 도착' : ST[x.st][0]}</span>
            <b>${$.UI.esc(x.st === 'vacant' ? x.slot : x.name)}</b><span class="sp-cat">${x.st === 'vacant' ? x.cat : x.slot}</span>
            ${x.st === 'vacant' ? `<button class="btn-ghost sp-btn" data-slot="${i}">스폰서 찾기</button>` : `<div class="sp-val"><b>${this.money(x.value)}</b><small>연 · ${x.end.slice(0, 4)}년 말까지</small><small>보너스 국제대회 ${this.money(x.d.bonus.intl)} · 우승 ${this.money(x.d.bonus.won)}</small></div>`}
          </div>`).join('')}</div>
      </div>`;
    el.onclick = (e: any) => {
      const b = e.target.closest('.sp-btn'); if (!b) return;
      const i = +b.dataset.slot, L = $.Fin.offers(t, i);
      if (!L) { $.UI.toast('이 자리는 최근에 알아봤습니다. 30일 뒤 다시 찾을 수 있습니다'); return; }
      $.UI.modal({ title: `${$.Fin.SLOTS[i][0]} 스폰서 제안`, body: `<p class="cr-dim">${$.Fin.SLOTS[i][1]} 업계에서 제안 ${L.length}건이 왔습니다. 하나를 고르세요.</p>
        <div class="ln-list">${L.map((d: any, k: any) => `<label class="ln-row"><input type="radio" name="sp" value="${k}" ${k ? '' : 'checked'}><b>연 ${this.money(d.value)}</b><small>${d.end.slice(0, 4)}년 말까지 · 보너스 국제대회 ${this.money(d.bonus.intl)} · 우승 ${this.money(d.bonus.won)}</small></label>`).join('')}</div>`,
        actions: [{ label: '나중에' }, { label: '계약', primary: true, onClick: (back: any) => { const k = +(($.$('input[name="sp"]:checked', back) || {}).value || 0); $.Fin.ensure(t)[i] = L[k]; $.UI.toast('스폰서 계약을 맺었습니다'); this.sponsors(el); } }] });
    };
  },

  // ---------- 이사회 기대치 ----------
  // 목표별 현재 상태 [문구, 클래스(seeking 좋음 · unstable 주의 · vacant 위험 · stable 보통)]
  boardStatus(t: any) {
    const Y = $.Schedule.season(), mine = $.Results.list.filter((m: any) => m.cur && String(m.e).startsWith(Y + ':') && (m.t1 === t.id || m.t2 === t.id));
    if (!mine.length) return null;
    const cur = $.Results.current(t.league), rows = $.Results.officialTable(t.league, cur.ids), i = rows.findIndex((r: any) => r.t.id === t.id), r = rows[i];
    const n = rows.length, cut = Math.ceil(n * .6);
    const league = !r ? ['기록 없음', 'stable'] : [`${i + 1}위 · ${r.w}승 ${r.l}패 (${cur.name.replace(/ \d{4}$/, '')})`, i < Math.ceil(n * .3) ? 'seeking' : i < cut ? 'stable' : i < n - 2 ? 'unstable' : 'vacant'];
    const intl = Object.entries($.App.state.brk || {}).filter(([id, l]: any) => id.startsWith(Y + ':') && ($.Schedule.byEvent[id] || {}).league === 'INTL' && l.includes(t.id)).map(([id]: any) => $.Schedule.byEvent[id].name);
    const won = Object.entries($.App.state.champs || {}).filter(([id, w]: any) => id.startsWith(Y + ':') && w === t.id).map(([id]: any) => $.Schedule.byEvent[id].name);
    const pay = this.payroll(t) + this.staffPay(t), B = this.budget(t);
    const all = mine.length, w = mine.filter((m: any) => $.Results.won(m, t.id)).length;
    return {
      league, intl: intl.length ? [`${intl.join(' · ')} 진출`, 'seeking'] : ['아직 진출 없음', 'stable'],
      fin: [`인건비 ${this.money(pay)} / 예산 ${this.money(B)}`, pay > B * .75 ? 'vacant' : pay > B * .6 ? 'unstable' : 'seeking'],
      youth: [`2군 출신 1군 ${t.players.filter((p: any) => p.made || (p._o && p._o.level === 'cl')).length}명`, 'stable'],
      fans: [`시즌 ${w}승 ${all - w}패`, w / all >= .6 ? 'seeking' : w / all >= .4 ? 'stable' : 'unstable'],
      won, w, all,
    };
  },
  async board(el: any) {
    await Promise.all([$.Portal.ready, $.Results.load()]);
    const t = this.team(), m = $.Career.m(), conf = $.Career.relations(m)[0][1], st = this.boardStatus(t), pre = ['시즌 전', 'stable'];
    const goals = [
      ['리그 성적', t.boardGoal || '플레이오프 진출', 5, st ? st.league : pre],
      ['국제대회', (t.rep || 2) >= 4 ? 'MSI·월즈 진출' : '국제대회 진출 도전', (t.rep || 2) >= 4 ? 4 : 2, st ? st.intl : pre],
      ['재정', '시즌 예산 안에서 운영', 4, st ? st.fin : pre],
      ['유망주 기용', (t.rep || 2) <= 2 ? '2군 유망주 1군 기용' : '2군 유망주 관리', (t.rep || 2) <= 2 ? 4 : 2, st ? st.youth : pre],
      ['팬·미디어', '팬 지지 유지', 3, st ? st.fans : pre],
    ];
    const name = $.UI.esc(m.displayName || m.name), goal = $.UI.esc(t.boardGoal || '좋은 성적');
    const msg = !st ? `${$.Schedule.season()} 시즌 ${$.Sim.josa(goal, '을', '를')} 기대합니다. 예산은 확정됐으니 개막 전에 로스터를 완성해 주십시오.`
      : st.won.length ? `${st.won.join(', ')} 우승, 축하드립니다. 이 기세로 ${goal}까지 이어가 주십시오.`
      : st.league[1] === 'vacant' ? `시즌 ${st.w}승 ${st.all - st.w}패, 지금 순위는 받아들이기 어렵습니다. 반등 계획을 보여 주십시오.`
      : st.league[1] === 'unstable' ? `시즌 ${st.w}승 ${st.all - st.w}패입니다. ${$.Sim.josa(goal, '을', '를')} 위해서는 순위를 끌어올려야 합니다.`
      : `시즌 ${st.w}승 ${st.all - st.w}패, 순조롭습니다. ${$.Sim.josa(goal, '을', '를')} 향해 지금처럼 부탁드립니다.`;
    el.innerHTML = `
      <div class="cr-page">
        ${$.Career.head('이사회 기대치', `${$.Schedule.season()} 시즌 이사회 목표와 지금 달성 정도입니다.`)}
        <div class="cr-grid">
          <div class="card cr-rep-main"><span class="cr-rep-k">이사회 신뢰</span><b class="cr-rep-l">${conf >= 70 ? '굳건함' : conf >= 50 ? '보통' : conf >= 30 ? '불안' : '위기'}</b>
            <div class="cr-ladder"><div class="cr-ladder-bar"><i style="width:${conf}%"></i></div></div><small>신뢰가 바닥나면 경질될 수 있습니다.</small></div>
          <div class="card"><div class="card-head"><h3>이사회 메시지</h3></div>
            <p class="cr-bg">"${name} 감독님, ${msg}"</p></div>
        </div>
        <div class="card"><div class="card-head"><h3>시즌 목표</h3></div>
          <table class="rs-table"><thead><tr><th>분야</th><th>목표</th><th>중요도</th><th>현재</th></tr></thead>
          <tbody>${goals.map(([k, g, imp, [txt, cls]]: any) => `<tr><td><b>${k}</b></td><td>${$.UI.esc(g)}</td><td>${$.UI.stars(imp)}</td><td><span class="ot-st ${cls}">${$.UI.esc(txt)}</span></td></tr>`).join('')}</tbody></table>
        </div>
      </div>`;
  },

  // ---------- 구단 역사 ----------
  ALIAS: { t1: ['T1', 'SK Telecom T1', 'SKT T1'], 'gen-g': ['Gen.G', 'Samsung Galaxy', 'Samsung White'], 'dplus-kia': ['Dplus KIA', 'DAMWON Gaming', 'DWG KIA'], 'kiwoom-drx': ['DRX'], 'edward-gaming': ['EDward Gaming'], 'invictus-gaming': ['Invictus Gaming'], fnatic: ['Fnatic'] },
  async history(el: any) {
    await Promise.all([$.Portal.ready, $.Results.load()]);
    const t = this.team(), names = this.ALIAS[t.id] || [t.name];
    const titles = $.App.db.history.worlds.filter((w: any) => names.some((n: any) => w.team.toLowerCase() === n.toLowerCase()));
    Object.entries($.App.state.champs || {}).filter(([id, w]: any) => w === t.id && /:worlds$/.test(id)).forEach(([id]: any) => { const y = +id.slice(0, 4); if (!titles.some((w: any) => +w.year === y)) titles.push({ year: y, team: t.name }); });   // 이 커리어에서 딴 우승
    titles.sort((a: any, b: any) => a.year - b.year);
    // 이번 시즌 기록 (시즌 첫 경기 전이면 지난 시즌)
    const all = $.Results.forTeam(t.id), yr = (y: any) => all.filter((m: any) => String(m.e).startsWith(y + ':'));
    let Y = $.Schedule.season(), list = yr(Y); if (!list.length && yr(Y - 1).length) { Y -= 1; list = yr(Y); }
    const evs: Dict = {}, rec: Dict = { w: 0, l: 0 };
    list.forEach((m: any) => { const w = $.Results.won(m, t.id); (evs[m.e] ||= { w: 0, l: 0 }); w ? (evs[m.e].w++, rec.w++) : (evs[m.e].l++, rec.l++); });
    el.innerHTML = `
      <div class="cr-page">
        <div class="card cr-id">${$.G.team(t, 'lg')}<div class="cr-id-main"><h2>${$.UI.esc(t.name)}</h2><div class="cr-id-meta">${t.league} · ${$.UI.esc($.G.country(t))} · 구단 평판 ${$.UI.stars(t.rep || 2)} <b>${$.Fame.team(t)}</b> ${$.Fame.teamTitle($.Fame.team(t))}</div></div>
          <div class="cr-id-rep"><span>월즈 우승</span><b>${titles.length}회</b></div></div>
        <div class="cr-grid">
          <div class="card"><div class="card-head"><h3>월드 챔피언십 우승</h3></div>
            ${titles.length ? `<div class="hs-titles">${titles.map((w: any) => `<div class="hs-title">${w.photo ? `<img src="${w.photo}" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.remove()">` : ''}<b>${w.year}</b><span>${$.UI.esc(w.team)}</span></div>`).join('')}</div>` : '<p class="ms-none">아직 월즈 우승이 없습니다. 첫 우승의 주인공이 되어 보세요.</p>'}
          </div>
          <div class="card"><div class="card-head"><h3>${Y} 시즌</h3><a href="#match-history">경기 기록</a></div>
            <p class="pp-line">전체 <b>${rec.w}승 ${rec.l}패</b></p>
            ${Object.entries(evs).map(([id, v]: any) => `<div class="mh-row hs-ev ${v.w >= v.l ? 'w' : 'l'}"><span>${$.UI.esc($.Results.ev(id).name)}</span><b>${v.w}승 ${v.l}패</b></div>`).join('') || '<p class="ms-none">기록 없음</p>'}
          </div>
        </div>
        ${$.Rivalry.forTeam(t.id).length ? `<div class="card"><div class="card-head"><h3>라이벌</h3></div><div class="rv-list">${$.Rivalry.forTeam(t.id).map((r: any) => { const o = $.Schedule.team($.Rivalry.other(r, t.id)), rec = t.id === $.App.state.teamId ? $.Rivalry.record(r) : null; return `<div class="rv-row">${$.G.team(o, 'sm')}<div>${$.Rivalry.badge(r)} <b>vs ${$.UI.esc(o.name)}</b><p>${$.UI.esc(r.desc)}</p></div>${rec ? `<span class="num">${rec.w}승 ${rec.l}패</span>` : ''}</div>`; }).join('')}</div></div>` : ''}
      </div>`;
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
  gap(t: any) { const m = $.App.state.manager || {}, need = [0, 8, 20, 35, 52, 68][t.rep || 2]; return ($.Manager.regionRep(m)[t.league] || 0) - need!; },
  terms(t: any) {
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
  played(t: any) { const Y = String($.Schedule.season()); return $.Results.list.filter((m: any) => m.cur && String(m.e).startsWith(Y) && (m.t1 === t.id || m.t2 === t.id)).length; },
  monthly(today: any) {
    const t = $.Roster.team(); if (!t || $.App.state.unemployed) return;
    const board: Dict = { name: '이사회', role: 'board' }, c = this.contract();
    if (c && !c.met) this.meet();
    // 재계약: 만료 60일 전부터. 신뢰가 높으면 이사회가 먼저 제안, 애매하면 시즌을 보고 결정, 낮으면 재계약 없음. 그동안 다른 팀 제안이 올 수 있다
    if (c && c.to) {
      const left = $.Fmt.daysBetween(today, c.to), r = $.World.rel().board;
      if (left <= 60 && left > 0 && !c.renewed && !c.leaving) {
        // 재계약 회의: 만료 30일 전 필수, 결렬되면 5일 전에 한 번 더 (시즌 목표 · 영입 예산 · 기간을 함께 정한다)
        const yrs = r >= 85 ? 3 : r >= 65 ? 2 : 1, broke = (c.renewBroke || {})[c.to] || 0;
        if (left <= 30 && !BoardMeet.pending() && $.Engine.once('mgrRenew30:' + c.to)) Board.meetRenew(yrs);
        else if (left <= 5 && broke === 1 && !BoardMeet.pending() && $.Engine.once('mgrRenew5:' + c.to)) Board.meetRenew(yrs, true);
        if (left <= 45 && !c.renewed) this.offersIn(today);
      }
      if (today >= c.to && $.Engine.once('mgrEnd:' + c.to)) {
        if (c.renewed) { /* 이미 재계약 */ }
        else if (c.leaving || r < 50) { this.fire(today, c.leaving ? `감독님 계약이 ${$.Fmt.dayLabel(c.to)}에 끝났습니다. 재계약 대신 새 도전을 택하셨습니다.` : `계약이 ${$.Fmt.dayLabel(c.to)}에 끝났습니다. 이사회는 재계약하지 않기로 했습니다.`, true); return; }
        else { $.App.state.mgrContract = { team: t.id, from: today, to: $.Store.addDays(c.to, 365), met: today, budget: c.budget }; $.Inbox.push({ from: board, subject: '감독 1년 재계약', body: `이사회가 감독님과 1년 재계약을 결정했습니다. 다음 시즌 결과가 중요합니다. 새 계약은 ${$.Fmt.dayLabel($.App.state.mgrContract.to)}까지입니다.` }); }
      }
    }
    // 스토브리그 시작: 영입 예산 새로
    if (c && c.budget && $.Schedule.events.some((e: any) => e.kind === 'stove' && e.start === today)) { c.spent = 0; c.budget.transfer = Math.max(0, this.terms(t).transfer * (c.budgetMul || 1) - (c.budget.wageAdd || 0)); }
    if (today.slice(8) !== '01') return;
    const n = this.played(t); if (n < 4) return;
    const cur = $.Results.current(t.league), rows = $.Results.officialTable(t.league, cur.ids), rank = rows.findIndex((x: any) => x.t.id === t.id) + 1 || rows.length;
    const exp = (c && c.goal && c.goal.rank) || this.EXP[t.rep || 2] || 6,   // 이사회와 정한 이번 시즌 목표 (없으면 구단 위상 기준)
      d = Math.max(-8, Math.min(6, (exp - rank) * 2));
    const won = Object.entries($.App.state.champs || {}).filter(([id, w]: any) => w === t.id && !($.App.state.boardSeen || {})[id]);
    won.forEach(([id]: any) => { ($.App.state.boardSeen ||= {})[id] = 1; });
    $.World.apply({ board: d + won.length * 10 }, {});
    const r = $.World.rel().board;
    if (r <= 12 && n >= 6) { this.fire(today, `${cur.name} ${rank}위. 구단이 기대한 성적(${exp}위 안)과 너무 멉니다. 이사회는 오늘부로 감독님과의 계약을 해지하기로 했습니다.`); return; }
    if (r <= 25 && $.Engine.once('boardWarn:' + today.slice(0, 7))) $.Inbox.push({ from: board, subject: '이사회 경고', priority: 'urgent', body: `지금 성적(${rank}위)으로는 이사회의 인내심이 오래가지 않습니다. 반등이 필요합니다.` });
    if (r >= 85 && $.Engine.once('earlyExt:' + $.Schedule.season())) $.Inbox.push({ from: board, subject: '조기 재계약 제안', priority: 'todo',
      body: `이사회가 감독님의 성과에 매우 만족하고 있습니다. 계약 기간이 남아 있지만, 지금 2년 연장 계약을 맺고 싶어 합니다.`,
      choices: [{ label: '연장 계약에 서명한다', act: 'mgrExtend', fx: { board: 3 }, reply: '연장 계약을 맺었습니다.' }, { label: '시즌이 끝나고 이야기하자고 한다', fx: { board: -2 }, reply: '이사회가 조금 아쉬워합니다.' }] });
  },
  // 계약 만료가 다가오면 감독 자리가 빈 · 찾는 팀이 먼저 면접을 제안해 온다 (평판이 맞는 팀만, 며칠에 한 번)
  offersIn(today: any) {
    const A = $.Career.apps(), m = $.App.state.manager; if (!m) return;
    $.App.db.teams.filter((t: any) => t.id !== $.App.state.teamId && $.Manager.canApply($.Manager.jobStatus(t, today)) && ['hi', 'mid'].includes($.Manager.chance(m, t)[1]) && !A[t.id]).forEach((t: any) => {
      if ($.G.rand(($.App.state.seed || '') + t.id + today, 'mgrOffer') > .04) return;
      A[t.id] = { status: '면접 제안', date: today, offer: true };
      $.Inbox.push({ from: { name: `${t.short} 사무국`, role: 'board' }, subject: `${t.name}, 감독직 면접 제안`, priority: 'todo', ctx: { tid: t.id },
        body: `감독님 계약이 곧 끝난다는 소식을 들었습니다. ${t.name}의 다음 시즌을 맡아 주실 수 있을지 이야기를 나누고 싶습니다.`,
        choices: [{ label: '면접에 응한다', act: 'interview', reply: '면접 일정을 확정했습니다.' }, { label: '정중히 사양한다', act: 'declineJob', reply: '면접을 사양한다고 회신했습니다.' }] });
    });
  },
  // 최종: 해임 → 감독 교체로 명성에 센다 (옛 fame2)
  fire(today: any, ...a: any[]) { const t = $.Roster.team(); const r = Board.fireBase(today, ...a); if (t && FameDyn.on()) FameDyn.changed(t, today); return r; },
  fireBase(today: any, why: any, expired: any) {
    const t = $.Roster.team();
    $.App.state.unemployed = { since: today, from: t.id };
    if ($.App.state.manager) { const r0 = $.App.state.manager.reputation || 50; $.App.state.manager.reputation = Math.max(0, r0 - 5); $.World.repLog(`${t.short} 감독 ${expired ? '계약 만료' : '해임'}`, $.App.state.manager.reputation - r0); }
    $.App.state.draft = null; $.App.state.locker = null;
    ($.App.state.scrims || []).forEach((s: any) => { if (!s.result && s.status !== 'declined') s.status = 'cancelled'; });
    $.Inbox.list().forEach((x: any) => { if (x.choices && x.answered == null && !x.expired && !x.choices.some((c: any) => ['interview', 'takeJob', 'declineJob'].includes(c.act))) { x.expired = true; x.done = true; } });
    $.Inbox.push({ from: { name: '이사회', role: 'board' }, subject: expired ? `${t.short} 감독 계약 만료` : `${t.short} 감독직 해임`, priority: 'urgent', stop: true, link: 'career-other-teams', body: `${why}\n\n이제 무직입니다. 커리어 › 다른 팀 보기에서 지금 평판으로 이력서를 낼 수 있습니다.` });
    $.Market.post(`[오피셜] ${t.short}, ${($.App.state.manager || {}).name || ''} 감독과 결별`, expired ? `${$.Sim.josa(t.name, '이', '가')} 계약이 끝난 감독과 작별했습니다.` : `${$.Sim.josa(t.name, '이', '가')} 성적 부진을 이유로 감독과 계약을 해지했습니다.`, null);
  },
};

// ---------- js/board.js ----------
export const Trade: Dict = {
  // 한 선수는 한 시즌에 한 번만 트레이드 (0.6.0 · 디스코드 제보: 트레이드를 이어 붙여 선수 급을 계속 올리던 문제 — 나뭇가지로 집 바꾸기)
  season() { return String($.Schedule.season ? $.Schedule.season() : $.Clock.year()); },
  recent(id: any) { return ($.App.state.traded || {})[id] === this.season(); },
  blocked(p: any) { return this.recent(p.id) ? '이번 시즌에 이미 트레이드된 선수' : ($.App.state.preAI || {})[p.id] ? '다른 팀과 사전 계약한 선수' : ''; },
  val(p: any, t: any) { return $.Transfer.price(p, t).v; },
  // 바꾼 뒤에도 그 팀이 다섯 포지션을 다 채우는지
  roleOk(t: any, out: any, inn: any) { const ps = t.players.filter((x: any) => x !== out).concat([inn]); return $.G.ROLES.every((r: any) => ps.some((x: any) => x.role === r)); },
  // 최종: 트레이드되는 선수는 옛 팀에 대한 마음을 정리한다 (옛 contract2, 계약 모듈이 있으면)
  swap(a: any, b: any) { if (flags.contract) [a, b].forEach((x: any) => { const h = $.Player.find(x.id); if (h && !h.p.free) $.Persona.leave(x, h.t, 'traded'); }); return Trade.swapBase(a, b); },
  swapBase(a: any, b: any) {
    const A = $.Player.find(a.id).t, B = $.Player.find(b.id).t, M = $.Contract.st(), my = $.Roster.team();
    [a, b].forEach((x: any) => { if ($.Player.find(x.id).t === my && typeof $.Meet !== 'undefined') $.Meet.traded(x.id); });   // '사실무근'이라 해 놓고 보내면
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
  propose(theirId: any) { if (flags.neg) { const h = $.Player.find(theirId), ban = h && ($.App.state.inqBan || {})[h.t.id]; if (ban && ban > $.Clock.today()) { $.UI.toast(`${h.t.short}이(가) 잦은 문의에 불쾌해하며 ${$.Fmt.dayLabel(ban)}까지 제안을 받지 않겠다고 합니다.`, 3500); return; } } return Trade.proposeBase(theirId); },
  proposeBase(theirId: any) {
    if ($.App.state.unemployed) { $.UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다. 커리어 › 다른 팀 보기에서 새 팀을 구하세요.', 3500); return; }
    const hit = $.Player.find(theirId); if (!hit) return;
    const { p, t } = hit, my = $.Roster.team();
    // 1군 · 2군(CL) 선수만 트레이드 — 예전에는 1군 명단만 보고 2군 선수까지 '코치는 트레이드할 수 없습니다'로 막았다 (디스코드 제보)
    const why = p.role === 'COACH' || (t.staff || []).includes(p) ? '코치는 트레이드할 수 없습니다. 계약이 끝나 FA가 되면 영입할 수 있습니다.'
      : t.id === 'free' ? `${p.name}은(는) FA라 트레이드가 아니라 영입 제안으로 데려올 수 있습니다.`
      : t === my ? '우리 팀 선수입니다.'
      : !(t.players.includes(p) || (t.cl || []).includes(p)) ? `${p.name}은(는) 아카데미 선수라 트레이드할 수 없습니다.` : '';
    if (why) { $.UI.toast(why, 3500); return; }
    if (this.blocked(p)) { $.UI.toast(`${p.name}: ${this.blocked(p)}라 트레이드할 수 없습니다.`, 3500); return; }
    const mine = my.players.filter((x: any) => x.role !== 'COACH' && !this.blocked(x));
    if (!mine.length) { $.UI.toast('트레이드로 보낼 수 있는 선수가 없습니다 (이번 시즌 이미 트레이드된 선수 · 사전 계약한 선수 제외).', 3500); return; }
    $.UI.modal({ title: `${p.name} 트레이드 제안`, body: `<p>${$.UI.esc(t.name)}에 우리 선수 한 명과 ${$.UI.esc(p.name)}의 맞교환을 제안합니다.</p>${$.Market.stove($.Clock.today()) ? '' : '<p class="cr-dim">시즌 중입니다. 상대 구단은 시즌 도중 전력이 흔들리는 트레이드를 꺼려, 훨씬 좋은 조건이어야 받아들입니다. 이적은 대부분 스토브리그에 이뤄집니다.</p>'}<label class="rg-row"><span>보낼 선수</span><select class="ch-sort tr-out">${mine.map((x: any) => `<option value="${x.id}">${$.UI.esc(x.name)} · ${$.G.ROLE_KO[x.role]} · OVR ${x.ovr || '-'}</option>`).join('')}</select></label><p class="cr-dim">거절당하면 트레이드설이 퍼질 수 있습니다.</p>`,
      actions: [{ label: '취소' }, { label: '제안한다', primary: true, onClick: (back: any) => {
        const out = $.Player.find(back.querySelector('.tr-out').value).p;
        const theirV = this.val(p, t), ourV = $.Contract.value(out, t) * (out.sub ? .8 : 1.1), locked = $.Transfer.price(p, t).locked;
        const ss = !$.Market.stove($.Clock.today());   // 시즌 중: 상대 구단은 전력이 흔들리는 트레이드를 꺼린다 (훨씬 좋은 조건이어야)
        if (!locked && ourV >= theirV * (ss ? 1.3 : .95) && this.roleOk(t, p, out) && this.roleOk(my, out, p)) { this.swap(out, p); $.UI.toast(`${$.Sim.josa(t.short, '이', '가')} 트레이드를 받아들였습니다`, 3500); $.Router.go($.Router.current()); }
        else { $.UI.toast(`${$.Sim.josa(t.short, '이', '가')} 거절했습니다${locked ? ' (핵심 선수라 팔 생각이 없다고 합니다)' : ss ? ' (시즌 중이라 훨씬 좋은 조건이 아니면 응하지 않습니다)' : ''}`, 3500); if ($.G.rand(out.id + $.Clock.today(), 'leak') < .35) this.rumor(out, t, true); }
      } }] });
  },
  // 다른 구단 → 우리
  daily(today: any) {
    const my = $.Roster.team(); if (!my || $.App.state.unemployed || $.G.rand(($.App.state.seed || '') + today, 'trd') > ($.Market.stove(today) ? .03 : .0015)) return;   // 시즌 중 트레이드 제안은 드물게
    const ai = $.App.db.teams.filter((t: any) => t.id !== my.id && t.league === my.league);
    const t = ai[Math.floor($.G.rand(today, 'trt') * ai.length)]; if (!t) return;
    // 그 팀이 약한 포지션의 우리 선수를 노린다
    const weak = $.G.ROLES.map((r: any) => [r, Math.max(0, ...t.players.filter((x: any) => x.role === r).map((x: any) => x.ovr || 0))]).sort((a: any, b: any) => a[1] - b[1])[0][0];
    const want = my.players.filter((x: any) => x.role === weak && x.role !== 'COACH' && !this.blocked(x)).sort((a: any, b: any) => (b.ovr || 0) - (a.ovr || 0))[0]; if (!want) return;
    // 맞교환 상대: 받는 선수보다 비싸거나 핵심 선수는 내주지 않는다. 가치가 가장 비슷한 선수를 낸다
    //   하한: 가치 55% 이상 · OVR 8 이내. 가치 80% 이상 · OVR 5 이내면 1:1, 그보다 모자라면 모자란 만큼 이적료를 얹는다. 그것도 안 되면 제안하지 않는다
    //   (예전에는 하한이 없어 그 팀에 비슷한 선수가 없으면 OVR 60~70대 선수와 우리 핵심 선수의 1:1을 제안했다 — 베타 피드백)
    const V = $.Contract.value(want, t), give = t.players.filter((x: any) => x.role !== 'COACH' && x !== want && !this.blocked(x) && this.roleOk(t, x, want) && this.roleOk(my, want, x) && this.val(x, t) <= V * 1.1 && !$.Transfer.price(x, t).locked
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
  r(k: any) { const D = this.st(); return $.G.rand(($.App.state.seed || '') + D.team + D.kind + k, 'bm'); },
  money(v: any) { return $.Fin.money(Math.round(v * 10) / 10); },
  rankText(n: any) { return n <= 1 ? '리그 우승' : n <= 2 ? '결승 진출' : n <= 4 ? '상위권 성적' : n <= 6 ? '플레이오프 진출' : n <= 8 ? '중위권 도약' : '꼴찌 탈출'; },

  // ---------- 회의 시작 ----------
  open(kind: any, extra: any = {}) {
    const t = $.Roster.team(); if (!t) return;
    const T = Board.terms(t), c = Board.contract();
    c.offer = T;
    if (kind === 'first') { const f = (c.from || $.Clock.START); extra.legacy = f < $.Store.addDays($.Clock.today(), -7); }   // 이미 진행 중인 커리어(예전 세이브)는 '부임' 대신 정기 회의로
    const deal = kind === 'renew' ? { years: extra.yrs || 2, rank: T.goal.rank, goalText: T.goal.text, transfer: T.transfer, budgetMul: 1 } : kind === 'season' ? { rank: T.goal.rank, goalText: T.goal.text } : { years: T.years, rank: T.goal.rank, goalText: T.goal.text, wageMul: 1, transfer: T.transfer, budgetMul: 1 };
    $.App.state.boardMeet = { kind, team: t.id, date: $.Clock.today(), step: 0, log: [], deal, mood: 0, done: false, agreed: {}, ...extra };
    const D = this.st();
    D.agenda = kind === 'renew' ? ['goal', 'transfer', 'renew', 'sign'] : kind === 'season' ? ['goal', 'sign'] : ['goal', 'wage', 'transfer', 'years', 'sign'];
    D.log.push({ who: 'b', text: this.hello(t, T, kind, extra) });
    this.say();
  },
  hello(t: any, T: any, kind: any, x: any) {
    const name = $.UI.esc(($.App.state.manager || {}).name || '');
    if (kind === 'season') return `${name} 감독님, 새 시즌을 앞두고 모셨습니다. 감독 계약과는 별개로, 시즌마다 이사회와 이번 시즌 목표를 새로 정합니다.`;
    if (kind === 'renew') return `${name} 감독님, 와 주셔서 감사합니다. 감독님 계약이 ${$.Fmt.dayLabel(Board.contract().to)}에 끝나는데, ${x && x.retry ? '지난번에는 합의하지 못했지만, 계약 만료가 코앞이라 다시 자리를 마련했습니다.' : '오늘은 다음 시즌 목표와 영입 예산, 그리고 재계약 기간을 함께 이야기하고 싶습니다.'}`;
    if (x && x.legacy) return `${name} 감독님, 바쁘신 중에 와 주셔서 감사합니다. 구단 운영 체계를 새로 정비하면서 감독님 계약 조건 — 시즌 목표 · 연봉 예산 · 영입 예산 · 계약 기간 — 을 다시 정리하려고 합니다.`;
    return `${name} 감독님, ${t.name}에 오신 것을 환영합니다. ${T.d >= 12 ? '감독님 같은 분을 모시게 되어 이사진 모두 기대가 큽니다.' : T.d >= 0 ? '이사회는 감독님께 충분한 시간을 드릴 생각입니다.' : '솔직히 말씀드리면, 이사진 사이에서는 아직 검증이 필요하다는 의견도 있습니다.'} 계약 조건을 하나씩 정리해 보죠.`;
  },

  // ---------- 안건 ----------
  //   say(): 지금 안건의 이사회 발언을 기록에 남긴다. opts(): 감독이 고를 수 있는 답
  item() { const D = this.st(); return D.agenda[D.step]; },
  say() {
    const D = this.st(), d = D.deal, t = $.Roster.team(), k = this.item();
    const lim = this.baseLim(t), pay = Club.payroll(t);
    const L: Dict = {
      goal: `먼저 시즌 목표입니다. ${D.kind === 'renew' ? '다음' : '이번'} 시즌 이사회의 기대는 <b>${d.goalText}</b>, 리그 <b>${d.rank}위 안</b>입니다.`,
      wage: `선수 연봉 예산은 연 <b>${this.money(lim)}</b>로 잡았습니다. 지금 선수단 연봉이 ${this.money(pay)}이니 ${pay > lim ? `<b>${this.money(pay - lim)}</b> 넘쳐 있습니다.` : `여유는 ${this.money(lim - pay)}입니다.`}`,
      transfer: `영입 예산은 <b>${this.money(d.transfer)}</b>입니다. 바이아웃과 이적료가 여기서 나가고, 스토브리그마다 새로 정합니다.`,
      years: d.years === 1 ? `계약 기간은 <b>1년</b>입니다. 첫 시즌 결과를 보고 다음을 이야기하죠.` : `계약 기간은 <b>${d.years}년</b>을 제안합니다.`,
      renew: `<b>${d.years}년</b> 재계약을 제안합니다. 시즌 목표와 영입 예산은 방금 정한 대로입니다.`,
      sign: D.kind === 'season' ? '이번 시즌 목표로 이사회 기록에 남기겠습니다. 확인해 주십시오.' : D.kind === 'renew' ? '그럼 재계약서를 준비하겠습니다.' : '정리한 조건으로 계약서를 준비했습니다. 확인하시고 서명해 주십시오.',
    };
    if (L[k]) D.log.push({ who: 'b', text: L[k] });
  },
  opts() {
    const D = this.st(), d = D.deal, t = $.Roster.team(), T = Board.contract().offer || Board.terms(t), k = this.item();
    const chance = (base: any, lo: any = .1, hi: any = .8) => Math.max(lo, Math.min(hi, base));
    const O: Dict = {
      goal: [
        { label: '그 목표에 맞추겠습니다', fn: () => ({ reply: '좋습니다. 그 정도면 이사진도 만족할 겁니다.' }) },
        d.rank > 1 && { label: `더 높게 잡겠습니다 — 리그 ${d.rank - 1}위 안`, sub: '이사회 신뢰 ↑, 기대도 ↑', fn: () => { d.rank--; d.goalText = this.rankText(d.rank); return { reply: '자신감이 마음에 드는군요. 그 약속, 이사회 기록에 남겨 두겠습니다.', mood: 4 }; } },
        d.rank < Math.min(8, ((T.goal || {}).rank || d.rank) + 2) && { label: `목표를 낮춰 주십시오 — 리그 ${d.rank + 1}위 안`   /* 처음 기대보다 2단계까지 · 8위 안까지만 (예전에는 10위 = 꼴찌까지 받아들였다 — 베타 제보) */, sub: '거절되면 신뢰 ↓', fn: () => this.r('goal') < chance(.3 + T.d / 50, .1, .7)
          ? (d.rank++, d.goalText = this.rankText(d.rank), { reply: '…현실적인 판단일 수도 있겠죠. 이번만 받아들이겠습니다.', mood: -2 })
          : { reply: `그건 어렵습니다. ${t.short}의 위상을 생각해 주십시오. 목표는 그대로 가겠습니다.`, mood: -4 } },
        D.kind === 'renew' && { label: '이 조건으로는 합의할 수 없습니다', sub: '협상 결렬 — 만료 5일 전에 다시 회의', fn: () => ({ reply: '…알겠습니다. 오늘은 여기까지 하죠. 만료 전에 다시 이야기하겠습니다.', mood: -2, broke: true }) },
      ],
      wage: [
        { label: '그 예산으로 꾸리겠습니다', fn: () => ({ reply: '감사합니다. 예산을 지켜 주시면 이사회도 감독님을 믿겠습니다.', mood: 1 }) },
        { label: '연봉 예산을 10% 늘려 주십시오', sub: '거절되면 신뢰 ↓', fn: () => this.r('wage') < chance(.35 + T.d / 40 + ($.Fin.bal(t) > 50 ? .15 : $.Fin.bal(t) < 0 ? -.2 : 0))
          ? (d.wageMul = 1.1, { reply: '선수단 경쟁력이 중요하다는 데는 동의합니다. 10% 늘리겠습니다. 대신 결과로 보여 주십시오.', mood: -1 })
          : { reply: $.Fin.bal(t) < 0 ? '지금 구단 재정으로는 불가능합니다. 적자를 먼저 줄여야 합니다.' : '올해는 그 이상은 어렵습니다. 제시한 예산으로 시작해 주십시오.', mood: -3 } },
      ],
      transfer: [
        { label: '충분합니다', fn: () => ({ reply: '좋습니다. 영입은 감독님 판단을 존중하겠습니다.' }) },
        { label: '영입 예산을 더 주십시오', sub: '받아들여지면 목표도 한 단계 ↑', fn: () => this.r('tr') < .5
          ? (d.transfer = Math.round(d.transfer * 1.3), d.budgetMul = 1.3, d.rank = Math.max(1, d.rank - 1), d.goalText = this.rankText(d.rank), { reply: `${this.money(d.transfer)}까지 늘리겠습니다. 대신 목표를 리그 ${d.rank}위 안으로 올리죠. 투자한 만큼 기대하겠습니다.` })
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
  pick(i: any) {
    const D = this.st(), o = this.opts()[i]; if (!o || D.busy) return;
    D.log.push({ who: 'm', text: o.label });
    const res = o.fn() || {};
    D.mood += res.mood || 0; D.agreed[this.item()] = 1;
    D.busy = true; this.paint();
    setTimeout(() => {
      D.busy = false; D.log.push({ who: 'b', text: res.reply, mood: res.mood || 0 });
      if (res.leave) { this.leave(); return; }
      if (res.broke) { this.breakoff(); return; }
      D.step++; this.say(); this.paint();
    }, 650);
  },

  // ---------- 마무리 ----------
  sign() {
    const D = this.st(), d = D.deal, c = Board.contract(), t = $.Roster.team(), from = $.Clock.today();
    if (D.kind === 'season') {
      c.goal = { rank: d.rank, text: d.goalText }; c.goalY = D.goalY;
      $.World.apply({ board: D.mood }, {}); D.done = true; D.signed = from;
      this.finale('시즌 목표 확정', `${d.goalText} · 리그 ${d.rank}위 안`); return;
    }
    if (D.kind === 'renew') {
      c.goalY = Math.max(c.goalY || 0, +c.to.slice(0, 4) + 1);   // 재계약 회의에서 정한 목표 = 다음 시즌 목표 → 그 시즌 스토브리그 목표 회의는 열지 않는다
      c.to = `${+c.to.slice(0, 4) + d.years}-11-30`; c.renewed = true;
      c.goal = { rank: d.rank, text: d.goalText }; c.budgetMul = d.budgetMul; if (c.budget) c.budget.transfer = Math.max(0, d.transfer - (c.budget.wageAdd || 0));
      $.Market.post(`[오피셜] ${t.short}, ${($.App.state.manager || {}).name || ''} 감독과 재계약`, `${$.Sim.josa(t.name, '이', '가')} 감독과 ${d.years}년 재계약했습니다.`, null);
    } else {
      const T = c.offer || Board.terms(t), Y = $.Clock.year(from) + (from.slice(5) >= '11-01' ? 0 : -1) + d.years;
      const prevTo = D.legacy ? c.to : null;
      Object.assign(c, { from, to: `${Y}-11-30`, years: d.years, goal: { rank: d.rank, text: d.goalText }, goalY: BoardMeet.goalY(), budget: { wage: T.wage, transfer: d.transfer - this.shift(t), wageMul: d.wageMul, wageAdd: this.shift(t) }, budgetMul: d.budgetMul, spent: 0, signed: from, met: from });
      if (prevTo && prevTo > c.to) { c.to = prevTo; c.years = Math.max(1, Math.round($.Fmt.daysBetween(from, prevTo) / 365)); }   // 예전 세이브: 원래 계약보다 짧아지지 않게 (기간 표시도 남은 기간으로)
    }
    $.World.apply({ board: D.mood }, {});
    D.done = true; D.signed = from;
    this.finale(D.kind === 'renew' ? `${d.years}년 재계약` : D.legacy ? '계약 조건 정리' : '감독 계약 체결', D.kind === 'renew' ? `새 계약은 ${$.Fmt.dayLabel(c.to)}까지 · 목표 리그 ${d.rank}위 안 · 영입 예산 ${this.money(d.transfer)}` : `${$.Fmt.dayLabel(c.to)}까지 · 목표 리그 ${d.rank}위 안 · 영입 예산 ${this.money(c.budget.transfer)}`);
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
  finale(title: any, sub: any, sad: any) {
    const o = document.createElement('div');
    o.className = 'bm-fin' + (sad ? ' sad' : '');
    o.innerHTML = `<div><i>${sad ? '' : '✍'}</i><b>${$.UI.esc(title)}</b><span>${$.UI.esc(sub)}</span></div>`;
    document.body.appendChild(o);
    setTimeout(() => { o.classList.add('out'); setTimeout(() => o.remove(), 400); if ($.Router.current() === 'club-meeting') $.Router.go(this.st() && this.st().kind === 'first' && this.st().signed ? 'portal-overview' : 'club-board'); }, 2200);
  },

  // 예산 조율 (연봉 ↔ 영입): 부호 + 는 영입 예산을 연봉으로, − 는 연봉을 영입 예산으로
  baseLim(t: any) { return (Club._bud0 ? Club._bud0(t) : Club.budget(t)) * .65; },
  range(t: any) { const d = this.st().deal; return [-Math.round(this.baseLim(t) * (d.wageMul || 1) * .15), Math.round(d.transfer * .8)]; },
  shift(t: any) { const d = this.st().deal, [a, b] = this.range(t); return Math.max(a, Math.min(b, d.shift || 0)); },

  // ---------- 화면 ----------
  render(el: any) {
    this.el = el;
    const D = this.st();
    if (!D || D.team !== $.App.state.teamId) { el.innerHTML = `<div class="cr-page"><div class="card"><h3>이사회 회의실</h3><p class="cr-dim">지금 잡힌 이사회 회의가 없습니다.</p><button class="btn-ghost" onclick="Router.go('club-board')">이사회 화면으로</button></div></div>`; return; }
    this.paint();
  },
  paint() {
    const el = this.el, D = this.st(); if (!el || !D || !el.isConnected) return;
    const t = $.App.db.teams.find((x: any) => x.id === D.team), d = D.deal, k = this.item(), c = Board.contract(), trust = Math.round($.World.rel().board);
    const mood = D.mood >= 3 ? ['만족', 'good'] : D.mood <= -5 ? ['불편', 'bad'] : D.mood < 0 ? ['신중', 'warn'] : ['보통', ''];
    const lim = this.baseLim(t) * (d.wageMul || 1), sh = this.shift(t), wageV = lim + sh, trV = d.transfer - sh;
    const NAMES: Dict = { goal: '시즌 목표', wage: '연봉 예산', transfer: '영입 예산', years: '계약 기간', renew: '재계약 기간', sign: '서명' };
    const row = (key: any, label: any, val: any) => { const i = D.agenda.indexOf(key), st = D.agreed[key] ? 'ok' : i === D.step ? 'now' : ''; return `<div class="bm-term ${st}"><span>${label}</span><b>${val}</b><em>${st === 'ok' ? '합의' : st === 'now' ? '논의 중' : '대기'}</em></div>`; };
    const terms = D.kind === 'season' ? row('goal', '시즌 목표', `${d.goalText} <small>리그 ${d.rank}위 안</small>`) : D.kind === 'renew'
      ? [row('goal', '다음 시즌 목표', `${d.goalText} <small>리그 ${d.rank}위 안</small>`), row('transfer', '영입 예산', this.money(d.transfer)), row('renew', '재계약 기간', `${d.years}년 · ${+c.to.slice(0, 4) + d.years}.11.30까지`)].join('')
      : [row('goal', '시즌 목표', `${d.goalText} <small>리그 ${d.rank}위 안</small>`), row('wage', '선수 연봉 예산', `연 ${this.money(wageV)}${d.wageMul > 1 ? ' <small>+10%</small>' : ''}${sh ? ` <small>조율 ${sh > 0 ? '+' : '−'}${this.money(Math.abs(sh))}</small>` : ''}`), row('transfer', '영입 예산', this.money(trV)), row('years', '계약 기간', `${d.years}년${d.years === 1 ? ' <small>결과를 보고 결정</small>' : ''}`)].join('');
    const opts = D.done || D.busy ? [] : this.opts();
    const name = $.UI.esc(($.App.state.manager || {}).name || '감독');
    el.innerHTML = `
      <div class="bm ${D.kind === 'first' && !D.done ? 'bm-full' : ''}">
        <header class="bm-hd">${$.G.team(t, 'bm-logo')}<div><b>${D.kind === 'first' ? (D.legacy ? '이사회 정기 회의' : '부임 첫 이사회 미팅') : D.kind === 'season' ? '새 시즌 이사회 회의' : '이사회 회의실'}</b><span>${$.UI.esc(t.name)} · ${D.kind === 'renew' ? '감독 재계약' : D.kind === 'season' ? '시즌 목표' : '감독 계약 조건'}</span></div>
          <div class="bm-steps">${D.agenda.map((a: any, i: any) => `<i class="${D.agreed[a] || (a === 'sign' && D.done) ? 'ok' : i === D.step && !D.done ? 'now' : ''}">${NAMES[a]}</i>`).join('')}</div>
          <div class="bm-trust"><small>이사회 신뢰</small><b>${trust}</b>${D.mood ? `<em class="${D.mood > 0 ? 'pos' : 'neg'}">${D.mood > 0 ? '+' : ''}${D.mood}</em>` : ''}</div></header>
        <div class="bm-body">
          <section class="bm-room">
            <div class="bm-table">
              <div class="bm-seat b"><span class="bm-av" style="--c:${t.color || '#3a4a6a'}">대표</span><div><b>${$.UI.esc(t.short)} 대표이사</b><small>이사진 4명 배석</small></div><em class="bm-mood ${mood[1]}">${mood[0]}</em></div>
              <div class="bm-seat m"><div><b>${name}</b><small>감독</small></div><span class="bm-av me">${name.slice(0, 1)}</span></div>
            </div>
            <div class="bm-log">${D.log.map((x: any) => `<div class="bm-say ${x.who}${x.mood > 0 ? ' up' : x.mood < 0 ? ' down' : ''}"><p>${x.text}</p></div>`).join('')}${D.busy ? '<div class="bm-say b typing"><p><i></i><i></i><i></i></p></div>' : ''}</div>
            <div class="bm-act">${D.done ? `<button class="btn-ghost" onclick="Router.go('club-board')">회의실 나가기</button>`
              : k === 'sign' ? `<button class="bm-sign">${D.kind === 'renew' ? '재계약서에 서명' : D.kind === 'season' ? '시즌 목표 확정' : '계약서에 서명'}</button>`
              : opts.map((o: any, i: any) => `<button class="bm-opt" data-i="${i}"><b>${$.UI.esc(o.label)}</b>${o.sub ? `<small>${o.sub}</small>` : ''}</button>`).join('')}</div>
          </section>
          <aside class="bm-side">
            <div class="bm-card"><h4>${D.kind === 'renew' ? '재계약 조건' : D.kind === 'season' ? '이번 시즌' : '계약 조건'}</h4>${terms}</div>
            ${D.kind === 'first' && !D.done ? `<div class="bm-card bm-split"><h4>예산 조율 <small>연봉 ↔ 영입</small></h4>
              <div class="bm-sv"><div><small>선수 연봉 예산</small><b class="bm-w">연 ${this.money(wageV)}</b></div><div><small>영입 예산</small><b class="bm-t">${this.money(trV)}</b></div></div>
              <input type="range" class="bm-slide" min="${-this.range(t)[1]}" max="${-this.range(t)[0]}" step="1" value="${-sh}">
              <div class="bm-sl"><span>← 연봉에 더</span><span>영입에 더 →</span></div>
              <p>영입 예산을 연봉으로 돌리면 선수단 연봉 한도가 늘고, 반대로 하면 바이아웃·이적에 쓸 돈이 늘어납니다. 서명 전까지 바꿀 수 있습니다.</p></div>` : ''}
            <div class="bm-card"><h4>참고</h4>
              <p>이사회는 감독 평판과 구단 위상을 보고 조건을 정합니다. 무리한 요구는 거절될 수 있고, 거절되면 신뢰가 깎입니다.</p>
              ${D.kind === 'renew' ? '<p>재계약을 거절하면 계약이 끝날 때까지 팀을 맡고, 그 사이 다른 팀의 면접 제안을 기다립니다.</p>' : '<p>시즌 목표를 크게 밑돌면 신뢰가 떨어지고, 바닥나면 경질될 수 있습니다.</p>'}</div>
          </aside>
        </div>
      </div>`;
    el.querySelectorAll('.bm-opt').forEach((b: any) => b.onclick = () => this.pick(+b.dataset.i));
    const sl = el.querySelector('.bm-slide');
    if (sl) { sl.oninput = () => { d.shift = -sl.value;   /* 막대 오른쪽(+)이 '영입에 더' — 내부 shift는 + 가 연봉 쪽이라 부호를 뒤집는다 */ const v = this.shift(t); el.querySelector('.bm-w').textContent = `연 ${this.money(lim + v)}`; el.querySelector('.bm-t').textContent = this.money(d.transfer - v); }; sl.onchange = () => this.paint(); }
    const s = el.querySelector('.bm-sign'); if (s) s.onclick = () => this.sign();
    const lg = el.querySelector('.bm-log'); if (lg) lg.scrollTop = lg.scrollHeight;
  },
};

// ---------- js/fame2.js ----------
export const FameDyn: Dict = {
  W: { worlds: 1, msi: .7, 'first-stand': .45, ewc: .35, 'lck-po': .5, 'lpl-gf': .5, 'lec-summerpo': .5, 'lcs-summerpo': .5, kespa: .1 },
  SLOTS: { LCK: 4, LPL: 4, LEC: 3, LCS: 3 },
  AWARD: { worlds: 5, intl: 3, league: 2, fmvp: 4, ap1: 3, ap2: 2, ap3: 1, mvp: 5, roty: 3 },
  on() { return !!($.App.state && $.App.state.teamId && $.App.db && $.App.db.teams && !(typeof $.Fantasy !== 'undefined' && $.Fantasy.on && $.Fantasy.on())); },
  st() { const s = ($.App.state.fameS ||= {}); s.ev ||= {}; s.yr ||= {}; s.head ||= {}; s.at ||= {}; s.crisis ||= {}; $.App.state.fameT ||= {}; $.App.state.fameP ||= {}; return s; },
  // 위로 갈수록 오르기 어렵다 (명성 90 → 40%, 75 이하 그대로)
  up(f: any, d: any) { return d > 0 ? d * Math.max(.35, Math.min(1, (102 - f) / 27)) : d; },
  // 1.1.0 새 커리어(fameV2) 구단 명성: 중간대(70 아래)는 빠르게 오르내리고, 꼭대기로 갈수록 오르기도 · 내려가기도 어렵다 (관성)
  //   오를 때: 70 → 100%, 80 → 73%, 90 → 47%, 95 → 33%  ·  내려갈 때: 70 → 100%, 85 → 58%, 90 → 44%, 95 이상 → 30%
  //   한 해에 오를 수 있는 건 +15까지 (한 시즌 골든로드로 하위권 팀이 바로 '세계적인 명문'이 되지 않게),
  //   명성 85 이상에서 한 해에 떨어지는 건 −6까지 (T1 · 젠지 같은 명문이 몇 년 부진했다고 '리그 강호'로 확 내려앉지 않게)
  //   (디스코드 피드백 2026-12-08)
  upT(t: any, f: any, d: any) {
    if (!($.App.state && $.App.state.fameV2)) return this.up(f, d);
    const Y = $.Clock.today().slice(0, 4), got = ((this.st().yr[t.id] || {})[Y]) || 0;
    if (d > 0) { const v = d * Math.max(.2, Math.min(1, 1 - (f - 70) / 37.5)); return Math.max(0, Math.min(v, 15 - got)); }
    const v = d * Math.max(.3, Math.min(1, 1 - (f - 70) / 36));
    return f >= 85 ? Math.min(0, Math.max(v, -6 - Math.min(0, got))) : v;
  },

  // 소식 제목: 칭호 이름을 그대로 쓰지 않고 기사처럼 (경계 → 문구 후보)
  HEAD: {
    up: { 95: ['이제는 \'명가\'라 불러도 된다', '세계가 아는 이름이 됐다'].map((h: any) => '{t}, ' + h),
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
  post(title: any, body: any, pid: any, fk: any) { $.Market.post(title, body, pid); const n = $.Market.news()[0]; if (n && n.title === title) n.fk = fk; },

  // ---------- 구단 ----------
  team(t: any, d: any, why: any) {
    if (!t || !d) return 0;
    const T = $.App.state.fameT, f0 = $.Fame.team(t), dd = this.upT(t, f0, d); if (!dd) return 0;
    T[t.id] = Math.round(((T[t.id] || 0) + dd) * 100) / 100;
    const f1 = $.Fame.team(t);
    const y = this.st().yr; ((y[t.id] ||= {})[$.Clock.today().slice(0, 4)] = ((y[t.id] || {})[$.Clock.today().slice(0, 4)] || 0) + dd);
    this.sync(t);
    this.newsTeam(t, f0, f1, why);
    return dd;
  },
  newsTeam(t: any, f0: any, f1: any, why: any) {
    const a = $.Fame.teamTitle(f0), b = $.Fame.teamTitle(f1), mine = t.id === $.App.state.teamId && !$.App.state.unemployed;
    if (a !== b) {
      const upw = f1 > f0, n = [95, 85, 70, 55].find((v: any) => (f0 < v) !== (f1 < v)), H = (upw ? this.HEAD.up : this.HEAD.down)[(n as any)];
      const head = H[Math.floor($.G.rand(t.id + $.Clock.today(), 'fh') * H.length)].replace('{t}', t.short);
      const tail = upw ? `선수 영입과 스폰서 협상에서 ${t.short}의 목소리가 한층 커질 것으로 보입니다.` : `선수 영입과 스폰서 협상에도 적잖은 영향이 있을 것이라는 전망이 나옵니다.`;
      this.post(`[명성] ${head}`, `${why ? why + '. ' : ''}${$.Sim.josa(t.name, "을", "를")} 바라보는 시선이 달라지고 있습니다. ${tail}\n\n구단 명성 ${Math.round(f0)} → ${Math.round(f1)}`, null, upw ? 'fameUp' : 'fameDown');
    }
    if (mine && (a !== b || Math.abs(f1 - f0) >= 2)) $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `구단 명성 ${f1 > f0 ? '상승' : '하락'}: ${Math.round(f0)} → ${Math.round(f1)}`, link: 'club-history', body: `${why || '최근 일'}로 ${t.name}의 명성이 ${f1 > f0 ? '올랐습니다' : '떨어졌습니다'}. 지금 '${b}'입니다.\n\n구단 명성은 선수 · 코치 영입, 스폰서, 연봉 협상, 이사회 기대에 영향을 줍니다.` });
  },
  // 별(1~5)을 명성에 맞춘다: 원래 별 + (지금 명성의 별 − 원래 명성의 별)
  sync(t: any) {
    if (!t || t.id === 'free') return;
    t._rep0 ??= t.rep || 2;
    const base = $.Fame.base(t), now = $.Fame.team(t);
    t.rep = Math.max(1, Math.min(5, t._rep0 + $.Fame.stars(now) - $.Fame.stars(base)));
    const g = (this.st().goal || {})[t.id]; if (g && typeof $.MOCK !== 'undefined' && $.MOCK.boardGoals) t.boardGoal = $.MOCK.boardGoals[g];
  },
  syncAll() { if (!$.App.db || !$.App.db.teams) return; $.App.db.teams.forEach((t: any) => this.sync(t)); },

  // ---------- 선수 ----------
  // ev: 대회 성적에서 온 변화 — 한 해 −6 ~ +8까지만 (선수 한 명이 팀 성적을 다 짊어지지 않게) · quiet: 소식 없이
  player(p: any, d: any, why: any, ev: any, quiet: any) {
    if (!p || !d || p.role === 'COACH') return 0;
    const P = $.App.state.fameP, f0 = $.Fame.player(p);
    let dd = this.up(f0, d);
    if (ev) { const Y = $.Clock.today().slice(0, 4), E = (this.st().pev ||= {}), k = p.id + ':' + Y, c = E[k] || 0; dd = Math.max(-6 - c, Math.min(8 - c, dd)); if (!dd) return 0; E[k] = c + dd; }
    P[p.id] = Math.round(((P[p.id] || 0) + dd) * 100) / 100;
    const f1 = $.Fame.player(p);
    const cross = [90, 75].find((n: any) => (f0 < n) !== (f1 < n));
    const N = (this.st().pn ||= {}); if (cross && !quiet && !$.Fame.icon(p) && N[p.id] !== $.Clock.today()) { N[p.id] = $.Clock.today();
      const h = $.Player.find(p.id), tn = h && !h.p.free ? h.t.short + ' ' : '', upw = f1 > f0, H = (upw ? this.HEAD.pUp : this.HEAD.pDown)[cross];
      const head = H[Math.floor($.G.rand(p.id + $.Clock.today(), 'fh') * H.length)];
      this.post(`[명성] ${tn}${p.name}, ${head}`, `${why ? why + '. ' : ''}${upw ? `팬들 사이에서 ${p.name}의 이름이 부쩍 자주 오르내리고 있습니다.` : `한때의 존재감과 비교하면 아쉬운 행보라는 평가가 나옵니다.`}\n\n선수 명성 ${Math.round(f0)} → ${Math.round(f1)}`, p.id, upw ? 'fameStarUp' : 'fameStarDown');
    }
    return dd;
  },

  // ---------- 대회 ----------
  weight(e: any) {
    if (this.W[e.base] != null) return this.W[e.base];
    if ($.Season.qual(e.base)) return 0;                 // 예선(플레이-인 · Road to MSI · 선발전)은 따로 세지 않는다 (진출 실패로 반영)
    if (e.kind === 'playoffs') return .3;
    if (e.kind === 'regular') return /cup/.test(e.base) ? .3 : .25;
    return e.league === 'INTL' ? .3 : 0;
  },
  // 대회 참가팀의 최종 순위: 대진(토너먼트) 순위 → 그다음 나머지(스위스 · 그룹 탈락)는 승패
  order(e: any) {
    const ms = $.Season.evMatches(e.id).filter((m: any) => !m.dead && !m.void), ids = new Set();
    ms.forEach((m: any) => $.Season.pair(m).forEach((id: any) => { if (id && $.Schedule.team(id)) ids.add(id); }));
    const top = $.Season.ranking(e).filter((id: any) => ids.has(id));
    const rest = $.Season.standings(ms).filter((id: any) => ids.has(id) && !top.includes(id));
    return { list: [...new Set([...top, ...rest, ...ids])], br: $.Season.bracket(e.id).length > 0 ? new Set($.Season.bracket(e.id).flatMap((m: any) => $.Season.pair(m))) : null };
  },
  event(e: any) {
    const W = this.weight(e); if (!W) return;
    const { list } = this.order(e), n = list.length; if (n < 2) return;
    const exp = [...list].sort((a: any, b: any) => $.Fame.team($.Schedule.team(b)) - $.Fame.team($.Schedule.team(a)));
    const ch = $.Season.ranking(e)[0], ru = $.Season.bracket(e.id).length ? $.Season.ranking(e)[1] : null;
    list.forEach((id: any, a: any) => {
      const t = $.Schedule.team(id); if (!t) return;
      const x = exp.indexOf(id), d = (x - a) / (n - 1);
      const core = W * 6 * d, bonus = id === ch ? W * 4 : id === ru ? W * 1.5 : 0;
      const low = e.kind === 'regular' ? '기대보다 낮은 순위' : '기대보다 일찍 탈락', why = id === ch ? `${e.label} 우승` : d <= -.35 ? `${e.label}에서 ${low}` : d >= .35 ? `${e.label}에서 기대 이상의 성적` : `${e.label} 성적`;
      if (Math.abs(core + bonus) >= .05) this.team(t, core + bonus, why);
      if (Math.abs(core) >= .1) $.Draft.lineup(t).forEach((p: any) => p && this.player(p, core * .5, why, true));
    });
    if (e.base === 'worlds') this.missed(e, new Set(list), 'worlds');
    if (e.base === 'msi') this.missed(e, new Set(list), 'msi');
  },
  // 진출 실패: 리그 안 명성 순위로 진출권 안이 기대되던 팀
  missed(e: any, inEv: any, kind: any) {
    ['LCK', 'LPL', 'LEC', 'LCS'].forEach((lg: any) => {
      const L = $.App.db.teams.filter((t: any) => t.league === lg).sort((a: any, b: any) => $.Fame.team(b) - $.Fame.team(a)), slots = kind === 'worlds' ? this.SLOTS[lg] : 1;
      L.slice(0, slots).forEach((t: any, i: any) => {
        if (inEv.has(t.id)) return;
        const d = kind === 'worlds' ? -(2 + 2 * (slots - i) / slots) : -1;
        const why = `${e.label} 진출 실패`;
        this.team(t, d, why);
        $.Draft.lineup(t).forEach((p: any) => p && this.player(p, d * .5, why, true));
      });
    });
  },
  // 끝난 대회를 한 번씩
  events(today: any) {
    if (!$.Schedule.events || !$.Results.list) return;
    const s = this.st();
    $.Schedule.events.filter((e: any) => !e.past && e.kind !== 'stove' && !s.ev[e.id] && e.end <= today && $.Season.done(e.id)).forEach((e: any) => {
      s.ev[e.id] = 1;
      try { this.event(e); } catch (er: any) { console.warn('[fame]', e.id, er); }
    });
  },

  // ---------- 운영 ----------
  // 1군 합류 · 이탈 (어떤 경로든: 매일 1군 명단을 비교)
  moves() {
    const s = this.st(), first = !Object.keys(s.at).length;
    const now: Dict = {};
    $.App.db.teams.forEach((t: any) => t.players.forEach((p: any) => { if (p.role !== 'COACH') now[p.id] = [t, p]; }));
    if (!first) Object.entries(now).forEach(([pid, [t, p]]: any) => {
      const was = s.at[pid]; if (was === t.id) return;
      const f = $.Fame.icon(p) ? 100 : $.Fame.player(p);
      if (f >= 80) this.team(t, f >= 90 ? 2 : 1, `스타 ${p.name} 영입`);
      const old = was && $.App.db.teams.find((x: any) => x.id === was);
      if (old && f >= 85) this.team(old, -.5, `${p.name} 이적`);
    });
    s.at = Object.fromEntries(Object.entries(now).map(([pid, [t]]: any) => [pid, t.id]));
  },
  // 감독(헤드 코치) 교체: 1년에 두 번째부터 감점
  heads(today: any) {
    const s = this.st();
    $.App.db.teams.forEach((t: any) => {
      const h = typeof Coach !== 'undefined' && Coach.headOf ? Coach.headOf(t) : (t.staff || [])[0], id = h ? h.id : null, H = (s.head[t.id] ||= { id, at: [] });
      if (H.id === id) return;
      if (H.id && id) this.changed(t, today);
      H.id = id;
    });
  },
  changed(t: any, today: any) {
    const H = (this.st().head[t.id] ||= { id: null, at: [] });
    H.at = [...H.at.filter((d: any) => d > $.Store.addDays(today, -365)), today];
    if (H.at.length >= 2) this.team(t, -1.5, '잦은 감독 교체');
  },
  // 재정: 매달 1일
  money(today: any) {
    if (typeof $.Fin === 'undefined' || !$.App.state.fin) return;
    const s = this.st(), B = $.Fin.st().bal;
    $.App.db.teams.forEach((t: any) => {
      const b = B[t.id]; if (b == null) return;
      const a = ($.Fin.annual(t) || {}).te || 1, deep = b < -a * .3;
      if (deep) {
        if (!s.crisis[t.id]) this.post(`[재정] ${t.short}, 커지는 적자에 재정 위기설`, `${t.name}의 적자 폭이 커지면서 재정 위기설이 돌고 있습니다. 구단 운영과 스토브리그 행보에 제동이 걸릴 수 있다는 우려가 나옵니다.`, null, 'crisis');
        s.crisis[t.id] = 1; this.team(t, -.7, '재정 위기');
      } else { delete s.crisis[t.id]; if (b < 0) this.team(t, -.2, '적자 운영'); }
    });
  },
  // ---------- 해마다 스토브리그 ----------
  yearly(today: any) {
    const s = this.st(), Y = +today.slice(0, 4);
    if (s.reset === Y) return; s.reset = Y;
    // 두 시즌 연속 부진
    $.App.db.teams.forEach((t: any) => {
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
    Object.keys(T).forEach((k: any) => { T[k] = Math.round(T[k] * 90) / 100; });
    Object.keys(P).forEach((k: any) => { P[k] = Math.round(P[k] * 90) / 100; });
    // 새 별 · 이사회 기대
    s.goal = {};
    $.App.db.teams.forEach((t: any) => { this.sync(t); s.goal[t.id] = t.rep; this.sync(t); });
  },
  // 처음 켜질 때(새 커리어 · 예전 세이브): 이미 끝난 대회는 건너뛰고 지금부터 센다
  init(today: any) {
    const s = this.st(); if (s.init) return; s.init = 1;
    if ($.Schedule.events) $.Schedule.events.filter((e: any) => e.end < today).forEach((e: any) => { s.ev[e.id] = 1; });
    s.reset = today.slice(5) >= '11-16' ? +today.slice(0, 4) : +today.slice(0, 4) - 1;
  },
  idle() {
    const I = (this.st().idle ||= {}), mark = (p: any, k: any) => { if (p && p.role !== 'COACH') { const x = (I[p.id] ||= { n: 0 }); x.n++; x.k = k; } };
    (($.App.db.free || {}).players || []).forEach((p: any) => mark(p, 'free'));
    $.App.db.teams.forEach((t: any) => { (t.cl || []).forEach((p: any) => mark(p, 'cl')); t.players.filter((p: any) => p.sub).forEach((p: any) => mark(p, 'sub')); });
  },
  daily(today: any) {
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

// js/coaches.js 자리
export function install1(): any {
// ---------- 화면 ----------
Object.assign(Coach, {
  bar(v: any) { const c = v >= 17 ? 'var(--gold)' : v >= 13 ? '#3fbf7f' : v >= 9 ? '#8aa0c8' : '#e2575c'; return `<div class="co-bar"><i style="width:${Math.min(100, v / 20 * 100)}%;background:${c}"></i></div>`; },
  chip(x: any) { const T: any = this.TRAITS[x]; return T ? `<span class="co-tr${T[3] ? ' only' : ''}" title="${$.UI.esc(T[1])}">${$.UI.esc(T[0])}</span>` : ''; },
  // 코치 한 명: 능력치 4개 + 특성 (full: 프로필용, 설명까지)
  statsHtml(s: any, t: any, full: any) {
    const c: any = this.of(s, t), head = this.headOf(t) === s;
    return `<div class="co-st">${this.STATS.map(([k, l]: any) => `<div class="co-row"><span>${l}</span>${this.bar(c[k])}<b>${Number.isInteger(+c[k]) ? c[k] : (+c[k]).toFixed(1)}${head ? `<small>→${Math.round(c[k] * this.HEAD * 10) / 10}</small>` : ''}</b></div>`).join('')}</div>`
      + ((c.traits || []).length ? (full ? (c.traits || []).map((x: any) => this.TRAITS[x] ? `<p class="pp-line">${this.chip(x)} ${$.UI.esc(this.TRAITS[x][1])}</p>` : '').join('') : `<div class="co-trs">${c.traits.map((x: any) => this.chip(x)).join('')}</div>`) : (full ? '<p class="ms-none">특성 없음</p>' : ''));
  },
  // 팀 코칭 요약 (분업 결과)
  teamHtml(t: any) {
    const c: any = this.team(t);
    return `<div class="card co-team"><div class="card-head"><h3>팀 코칭 <small>${this.mine(t) ? '분업 · 헤드 코치 자리는 감독(나)이 맡습니다' : `분업 · 헤드 코치 ×${this.HEAD}`}</small></h3></div>
      <div class="co-st">${this.STATS.map(([k, l]: any) => `<div class="co-row"><span>${l}</span>${this.bar(c[k])}<b>${Number.isInteger(+c[k]) ? c[k] : (+c[k]).toFixed(1)}</b><small>${c.by[k] ? $.UI.esc(c.by[k].name) : '-'}</small></div>`).join('')}</div>
      ${c.traits.size ? `<div class="co-trs">${[...c.traits].map((x: any) => this.chip(x)).join('')}</div>` : '<p class="ms-none">적용 중인 특성 없음</p>'}</div>`;
  },
} as Dict);
}
// js/club.js 자리
export function install2() {
$.Views['club-finance'] = (el: any) => Club.finance(el);
$.Views['club-salary-cap'] = (el: any) => Club.cap(el);
$.Views['club-staff'] = (el: any) => Club.staff(el);
$.Views['club-sponsors'] = (el: any) => Club.sponsors(el);
$.Views['club-board'] = (el: any) => Club.board(el);
$.Views['club-history'] = (el: any) => Club.history(el);
}
// js/board.js 자리
export function install3() {
$.Engine.ACTS.mgrExtend = () => { const c = Board.contract(); c.to = $.Store.addDays(c.to, 730); c.renewed = true; };
// 첫 미팅 서명: 그대로 · 기간 1년 더 · 영입 예산 더 (요구는 평판 차이에 따라 될 수도 안 될 수도)
$.Engine.ACTS.mgrSign = (m: any, ask: any) => {
  const c = Board.contract(), T = c.offer || Board.terms($.Roster.team()), r = $.G.rand(($.App.state.seed || '') + c.team + $.Clock.today(), 'mgrAsk');
  let years = T.years, transfer = T.transfer, goal = T.goal, note = '';
  if (ask === 'years') { if (r < Math.max(.1, Math.min(.8, .35 + T.d / 40))) { years++; note = `이사회가 ${years}년 계약을 받아들였습니다.`; } else { $.World.apply({ board: -3 }, {}); note = `이사회가 기간 연장은 어렵다고 했습니다. ${years}년 계약으로 서명합니다.`; } }
  if (ask === 'budget') { if (r < .5) { transfer = Math.round(transfer * 1.3); goal = { ...goal, rank: Math.max(1, goal.rank - 1) }; c.budgetMul = 1.3; note = `영입 예산을 ${$.Player.money(transfer)} 원으로 늘리는 대신, 목표를 리그 ${goal.rank}위 안으로 올렸습니다.`; } else { $.World.apply({ board: -2 }, {}); note = '이사회가 예산 증액은 어렵다고 했습니다. 제시한 예산으로 시작합니다.'; } }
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
    if (un) { const j = ($.App.state.jobs || []).at(-1); if (j && j.team === un.from) j.until = un.since; }
    if (typeof $.Portal !== 'undefined') $.Portal.setTeam($.Roster.team()); $.App.state.mgrContract = { team: t.id, from: $.Clock.today(), to: `${$.Clock.year($.Clock.today()) + 2}-11-30`, met: false }; Board.meet(); };   // 새 팀: 이사회 첫 미팅
})();
$.Engine.on((today: any) => { if ($.App.state.teamId && $.Results.list) Board.monthly(today); });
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
$.Engine.on((today: any) => { if ($.App.state.teamId && $.App.db.free) Trade.daily(today); });

// 새 커리어: 부임하자마자 이사회 첫 미팅
(() => { const gs = $.Game.start.bind($.Game); $.Game.start = (...a: any[]) => { const r = gs(...a); try { $.App.state.mgrContract = null; Board.contract().met = false; Board.meet(); } catch (e: any) { console.warn('[board]', e); } return r; }; })();
// 바이아웃 지급은 영입 예산에서: 넘으면 이사회 신뢰 60 이상이어야 승인 (승인되면 신뢰 -2)
(() => {
  const ok = (fee: any) => { const left = Board.transferLeft(); if (fee <= left) return true; if ($.World.rel().board >= 60) { $.World.apply({ board: -2 }, {}); $.UI.toast(`영입 예산(남은 ${$.Player.money(Math.max(0, left))} 원)을 넘지만 이사회가 승인했습니다`, 3500); return true; } $.UI.toast(`이사회가 승인하지 않았습니다. 이번 시즌 남은 영입 예산은 ${$.Player.money(Math.max(0, left))} 원입니다.`, 4000); return false; };
  const fin0 = $.Neg.finish;
  $.Neg.finish = function (p: any, t: any, S: any, mode: any) { if (mode === 'transfer') { const b = $.Transfer.open$(p.id); if (b && !ok(b.fee)) return false; } return fin0.call(this, p, t, S, mode); };
  if (!flags.transfer) { const comp0 = $.Transfer.complete.bind($.Transfer);   // 이적 모듈이 있으면 Transfer.complete에서 (transfer.ts)
  $.Transfer.complete = (pid: any) => { const b = $.Transfer.open$(pid), c = Board.contract(); if (b && c) c.spent = (c.spent || 0) + b.fee; return comp0(pid); }; }
})();
}
// js/boardmeet.js 자리
export function install4() {
$.Views['club-meeting'] = (el: any) => BoardMeet.render(el);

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
BoardMeet.goalY = () => { const d = $.Clock.today(), y = +d.slice(0, 4), st = ($.Schedule.events || []).find((e: any) => e.kind === 'stove' && e.start && e.start.slice(0, 4) === String(y)); return st && d >= st.start ? y + 1 : y; };
$.Engine.on((today: any) => {
  const t = $.Roster.team(); if (!t || $.App.state.unemployed || !$.App.state.teamId) return;
  const c = Board.contract(); if (!c || !(c.signed || c.met) || c.team !== t.id || BoardMeet.pending()) return;
  const Y = BoardMeet.goalY(); if ((c.goalY || 0) >= Y) return;
  const stv = ($.Schedule.events || []).find((e: any) => e.kind === 'stove' && e.start && e.start.slice(0, 4) === String(Y - 1));
  if (!c.goalY) { const at = [c.signed, c.met, c.from].find((v: any) => /^\d{4}-\d\d-\d\d/.test(String(v || ''))) || ''; c.goalY = at && stv && at >= stv.start ? Y : Y - 1; if (c.goalY >= Y) return; }   // 예전 세이브: 이번 스토브리그 안에 계약 · 목표를 정했으면 이번 시즌 목표로 본다, 아니면 지난 시즌 것
  if (!stv || stv.start > today) return;   // 스토브리그가 시작된 뒤에만
  try { BoardMeet.open('season', { goalY: Y }); } catch (e: any) { console.warn('[boardmeet]', e); }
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
  if (home) $.Views['portal-overview'] = (el: any) => { BoardMeet.ensure(); if (BoardMeet.pending() && (BoardMeet.st().kind === 'first' || !BoardMeet._shown)) { BoardMeet._shown = true; return $.Router.go('club-meeting'); } return home(el); };
  // 홈 대시보드 맨 위: 회의 안내 (메시지 대신)
  const pr = $.Portal.render.bind($.Portal);
  $.Portal.render = async (el: any) => {
    await pr(el);
    if (!BoardMeet.pending() || !el.firstElementChild) return;
    const box = document.createElement('div');
    box.className = 'card bm-banner on bm-home';
    box.innerHTML = `<div><b>이사회가 회의실에서 기다리고 있습니다</b><span>${BoardMeet.st().kind === 'renew' ? '재계약 · 다음 시즌 목표 · 영입 예산을 논의합니다.' : BoardMeet.st().kind === 'season' ? '이번 시즌 목표를 정해야 날짜를 넘길 수 있습니다.' : '감독 계약 조건을 정해야 날짜를 넘길 수 있습니다.'}</span></div><button class="btn-primary" onclick="Router.go('club-meeting')">회의실로</button>`;
    el.firstElementChild.prepend(box);
  };
  // 이사회 화면 위에 회의 안내 · 계약 요약
  const brd = Club.board.bind(Club);
  Club.board = async (el: any) => {
    await brd(el);
    const c = Board.contract(), pg = el.querySelector('.cr-page'); if (!pg || !c) return;
    const box = document.createElement('div');
    box.className = 'card bm-banner' + (BoardMeet.pending() ? ' on' : '');
    box.innerHTML = BoardMeet.pending()
      ? `<div><b>이사회가 회의실에서 기다리고 있습니다</b><span>${BoardMeet.st().kind === 'renew' ? '재계약 · 다음 시즌 목표 · 영입 예산을 논의합니다.' : BoardMeet.st().kind === 'season' ? '이번 시즌 목표를 정해야 날짜를 넘길 수 있습니다.' : '감독 계약 조건을 정해야 날짜를 넘길 수 있습니다.'}</span></div><button class="btn-primary" onclick="Router.go('club-meeting')">회의실로</button>`
      : `<div><b>감독 계약 ${c.to ? c.to.replace(/-/g, '.') + '까지' : ''}</b><span>${c.goal ? `목표 ${$.UI.esc(c.goal.text)} (리그 ${c.goal.rank}위 안)` : ''}${c.budget ? ` · 영입 예산 ${$.Fin.money(c.budget.transfer)}` : ''}${c.leaving ? ' · 재계약 거절함' : c.renewed ? ' · 재계약 완료' : ''}</span></div>${BoardMeet.st() && BoardMeet.st().team === $.App.state.teamId ? `<button class="btn-ghost" onclick="Router.go('club-meeting')">지난 회의 기록</button>` : ''}`;
    pg.insertBefore(box, pg.children[1] || null);
  };
})();
}
// js/fame2.js 자리
export function install5() {

// 수상 → 선수 명성
if (typeof $.Awards !== 'undefined') {
  const give0 = $.Awards.give.bind($.Awards);
  $.Awards.give = function (pid: any, Y: any, k: any, label: any) {
    const had = (this.st().hon[pid] || []).some((h: any) => h.label === label);
    give0(pid, Y, k, label);
    if (!had && FameDyn.on() && FameDyn.AWARD[k]) { const h = $.Player.find(pid); if (h) FameDyn.player(h.p, FameDyn.AWARD[k], label); }
  };
}
// 우리 감독 경질도 감독 교체로 센다
// (Board.fire 안에서 한 벌)
$.Engine.on((today: any) => { try { FameDyn.daily(today); } catch (e: any) { console.warn('[fame]', e); } });
}
