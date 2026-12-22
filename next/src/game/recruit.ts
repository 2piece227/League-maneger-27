// 영입 · 은퇴 선수 · 선수 경력 · 생성 선수 챔피언 폭 · 업적 (3.0.0 7단계): 옛 js/recruit.js + retired.js + ppcareer.js + genpool.js + challenges.js
//   한 벌로 편 것: ppcareer의 Awards.give(수상 기록에 소속팀) → records.ts의 Awards.give (기록 모듈이 있으면)
//   그대로 감싸는 것: genpool의 Mastery.mains/load/refresh/merge/pool · Player.open(화면). 화면(Views · 프로필 탭)은 10단계
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { Dict } from '../engine/types';
import { flags } from './flags';
import { showChallenges, showFreeAgents, showOffers, showRetired, showSearch, showShortlist, showTeams, showYouth } from '../ui/react';
let $: any = {};
export const ENV = ['$', '$$', 'App', 'Attributes', 'Awards', 'Career', 'Champions', 'Clock', 'Club', 'Contract', 'Data', 'Draft', 'Engine', 'Fame', 'Fantasy', 'Fmt', 'G', 'Inbox', 'Life', 'Mastery', 'Match', 'Persona', 'Player', 'Portal', 'Ranking', 'Results', 'Roster', 'Router', 'Schedule', 'Season', 'SoloQ', 'Squad', 'Store', 'Traits', 'Transfer', 'UI', 'Views'] as const;
export function link(env: any) { $ = env; flags.recruit = true; }

// ---------- js/recruit.js ----------
export const Recruit: Dict = {
  f: { league: 'ALL', lv: 'ALL', role: 'ALL', age: 'ALL', nat: 'ALL', contract: 'ALL', q: '', sort: 'value' },
  faStaff: false,

  today() { return $.Clock.today(); },
  mineId() { return $.App.state.teamId; },
  pool() { return [...$.App.db.teams, ...($.App.db.free ? [$.App.db.free] : [])].flatMap((t: any) => t.players.map((p: any) => ({ p, t }))); },
  // 스카우트 검색용: 1군 + 2군(CL) + 아카데미 (lv: 소속 단계)
  every() { return [...$.App.db.teams.flatMap((t: any) => [...t.players.map((p: any) => ({ p, t, lv: 'first' })), ...(t.cl || []).map((p: any) => ({ p, t, lv: 'cl' })), ...(t.academy || []).map((p: any) => ({ p, t, lv: 'academy' }))]), ...($.App.db.free ? $.App.db.free.players.map((p: any) => ({ p, t: $.App.db.free, lv: 'first' })) : [])]; },
  LV: { cl: '2군', academy: '아카데미' },
  home(t: any) { return ({ LCK: 'South Korea', LPL: 'China', LCS: 'United States' } as Dict)[t.league]; },

  SORTS: [['value', '시장 가치순'], ['ovr', 'OVR 높은 순'], ['pot', '잠재력 높은 순'], ['sig', '시그니처순'], ['age', '나이 어린 순'], ['contract', '계약 만료 빠른 순']],
  SORT: {
    value: (a: any, b: any) => $.Player.value(b.p, b.t) - $.Player.value(a.p, a.t),
    ovr: (a: any, b: any) => (b.p.ovr || 0) - (a.p.ovr || 0),
    pot: (a: any, b: any) => (b.p.pa || 0) - (a.p.pa || 0) || (b.p.ovr || 0) - (a.p.ovr || 0),
    sig: (a: any, b: any) => $.Mastery.signatures(b.p.id).length - $.Mastery.signatures(a.p.id).length || $.Player.value(b.p, b.t) - $.Player.value(a.p, a.t),
    age: (a: any, b: any) => (a.p.age || 99) - (b.p.age || 99),
    contract: (a: any, b: any) => (a.p.contractEnd || '9').localeCompare(b.p.contractEnd || '9'),
  },
  // ---------- 전체 선수 ---------- (화면: ui/react/screens/Recruit.tsx)
  async search(el: any) { await Promise.all([$.Portal.ready, $.Mastery.load()]); showSearch(el, Recruit); },
  // 자국 선수 = 그 선수가 뛰는 리그의 현지 선수 (LEC는 유럽 국적, LCS는 미국·캐나다). 무소속은 내 리그 기준
  EU: ['France', 'Spain', 'Germany', 'Poland', 'Denmark', 'Sweden', 'United Kingdom', 'Belgium', 'Netherlands', 'Italy', 'Portugal', 'Czech Republic', 'Slovakia', 'Slovenia', 'Croatia', 'Serbia', 'Bosnia and Herzegovina', 'Bulgaria', 'Romania', 'Greece', 'Hungary', 'Austria', 'Switzerland', 'Norway', 'Finland', 'Ireland', 'Lithuania', 'Latvia', 'Estonia', 'Ukraine', 'Belarus', 'Russia', 'Turkey', 'Israel', 'Cyprus', 'Malta', 'Iceland', 'Luxembourg', 'Albania', 'North Macedonia', 'Montenegro', 'Kosovo', 'Moldova'],
  isHome(p: any, league: any) {
    const L: Dict = { LCK: ['South Korea'], LPL: ['China', 'Taiwan', 'Hong Kong'], LEC: this.EU, LCS: ['United States', 'Canada'] };
    return (L[league || $.Player.team().league] || []).includes(p.nation);
  },
  // 고른 조건에 맞는 다른 팀 선수들 (정렬까지)
  found() {
    const f = this.f, q = f.q.toLowerCase();
    return this.every().filter(({ p, t, lv }: any) => t.id !== this.mineId() &&
      (f.lv === 'ALL' || lv === f.lv) &&
      (f.league === 'ALL' || t.league === f.league) && (f.role === 'ALL' || p.role === f.role) &&
      (f.age === 'ALL' || (f.age === 'u21' ? p.age <= 21 : f.age === '22-25' ? p.age >= 22 && p.age <= 25 : p.age >= 26)) &&
      (f.nat === 'ALL' || (f.nat === 'home') === this.isHome(p, t.league)) &&
      (f.contract === 'ALL' || p.free || (() => { const d = $.Player.days(p); return d != null && (f.contract === 'fa' ? d <= 60 : d <= 365); })()) &&
      (!q || p.name.toLowerCase().includes(q) || (p.nativeName || '').includes(f.q))).sort(this.SORT[f.sort] || this.SORT.value);
  },

  // ---------- 관심 목록 ----------
  sf: { role: 'ALL', lv: 'ALL', league: 'ALL', sort: 'added' },
  async shortlist(el: any) { await Promise.all([$.Portal.ready, $.Mastery.load()]); showShortlist(el, Recruit); },
  // { all: 관심 목록 전체, list: 고른 조건에 맞는 것(정렬까지), level: 선수 → 소속 단계 }
  starred() {
    const ids = $.Player.shortlist(), level = new Map(this.every().map((x: any) => [x.p.id, x.lv])), f = this.sf, all = ids.map((id: any) => $.Player.find(id)).filter(Boolean);
    const list = all.filter(({ p, t }: any) => (f.role === 'ALL' || p.role === f.role) && (f.lv === 'ALL' || (level.get(p.id) || 'first') === f.lv) && (f.league === 'ALL' || t.league === f.league));
    if (f.sort === 'added') list.sort((a: any, b: any) => ids.indexOf(b.p.id) - ids.indexOf(a.p.id)); else list.sort(this.SORT[f.sort] || this.SORT.value);
    return { all, list, level };
  },

  // ---------- FA 시장 ----------
  async fa(el: any) { await Promise.all([$.Portal.ready, $.Mastery.load()]); showFreeAgents(el, Recruit); },
  // 무소속이거나 30일 안에 계약이 끝나는 다른 팀 선수(또는 코치). 가치는 한 번씩만 계산해 두고 정렬
  freeAgents() {
    const limit = $.Store.addDays(this.today(), 30);
    return [...$.App.db.teams, ...($.App.db.free ? [$.App.db.free] : [])].flatMap((t: any) => (this.faStaff ? t.staff || [] : t.players).map((p: any) => ({ p, t })))
      .filter(({ p, t }: any) => (p.free || (p.contractEnd && p.contractEnd <= limit)) && t.id !== this.mineId())
      .map((x: any) => (x.v = $.Player.value(x.p, x.t), x)).sort((a: any, b: any) => b.v - a.v);
  },
  faOpen() { const L = $.App.db.leagues.find((l: any) => l.id === $.Player.team().league); return L ? L.faOpen : '11월 중순'; },
  faAsk(p: any, t: any) { return $.Contract.pay(p, $.Contract.score(p, t), $.Roster.team().league) * (1.1 + $.G.rand(p.id, 'fa') * .25); },
  faRivals(p: any) { return 1 + Math.floor($.G.rand(p.id, 'int') * 5); },

  // ---------- 팀 검색: 다른 팀 전력 한눈에 ----------
  tf: { league: 'ALL', q: '', sort: 'power' },
  teamPower(t: any) {
    // 주전: 포지션마다 후보가 아닌 선수 중 OVR이 가장 높은 선수 (없으면 후보 중 최고)
    const line = $.G.ROLES.map((r: any) => { const ps = t.players.filter((p: any) => p.role === r).sort((a: any, b: any) => (b.ovr || 0) - (a.ovr || 0)); const p = ps.find((x: any) => !x.sub) || ps[0]; return { r, p, s: p ? p.ovr || 0 : 0 }; });
    return { line, power: line.reduce((a: any, x: any) => a + x.s, 0) / 5, sig: t.players.reduce((a: any, p: any) => a + $.Mastery.signatures(p.id).length, 0), pay: $.Club.payroll(t), value: t.players.reduce((a: any, p: any) => a + $.Player.value(p, t), 0) };
  },
  async teams(el: any) { await Promise.all([$.Portal.ready, $.Mastery.load(), $.Traits.load(), $.Results.load()]); showTeams(el, Recruit); },
  // 전력 순위: 필터 · 정렬과 상관없이 전체 팀 기준 + 리그 안 순위
  powerRanks() {
    const all = $.App.db.teams.map((t: any) => ({ t, v: this.teamPower(t).power })), rank: Dict = {}, inLeague: Dict = {};
    all.forEach((x: any) => { const above = all.filter((y: any) => y.v > x.v); rank[x.t.id] = above.length + 1; inLeague[x.t.id] = above.filter((y: any) => y.t.league === x.t.league).length + 1; });
    return { rank, inLeague };
  },
  teamRows() {
    const f = this.tf, q = f.q.toLowerCase();
    return $.App.db.teams.filter((t: any) => (f.league === 'ALL' || t.league === f.league)
      && (!q || t.name.toLowerCase().includes(q) || t.short.toLowerCase().includes(q) || t.players.some((p: any) => p.name.toLowerCase().includes(q))))
      .map((t: any) => ({ t, ...this.teamPower(t) }))
      .sort((a: any, b: any) => f.sort === 'rep' ? $.Fame.team(b.t) - $.Fame.team(a.t) || b.power - a.power : b[f.sort] - a[f.sort]);
  },

  // ---------- 이적 제안 ----------
  async offers(el: any) { await Promise.all([$.Portal.ready, $.Mastery.load()]); $.Transfer.sweep(); showOffers(el); },
};

// ---------- js/recruit.js ----------
export const YouthView: Dict = {
  role: 'ALL',
  async render(el: any) { await $.Portal.ready; showYouth(el, YouthView); },
  // 다른 LCK 팀 아카데미 선수 (I: 영입 조건 — Squad.poachInfo)
  list() {
    const my = $.Roster.team();
    return $.App.db.teams.filter((t: any) => t !== my && t.league === 'LCK').flatMap((t: any) => (t.academy || []).map((g: any) => ({ g, t, I: $.Squad.poachInfo(g) })))
      .filter((x: any) => this.role === 'ALL' || x.g.role === this.role).sort((a: any, b: any) => b.g.pa - a.g.pa);
  },
};

// ---------- js/ppcareer.js ----------
export const PPCareer: Dict = {
  HOW: { expired: '계약 만료', released: '방출', moved: '이적', traded: '트레이드', retired: '은퇴', military: '입대' },
  TEAMK: ['worlds', 'intl', 'league'],
  team(id: any) { return ($.App.db.teams || []).find((t: any) => t.id === id) || null; },
  ym(d: any) { return d ? d.slice(0, 7).replace('-', '.') : '?'; },
  // 실제 경력 (data/careers.json, tools/scrape/careers.mjs) — 처음 프로필을 열 때 한 번 읽는다
  data: null,
  async load() { if (this.data) return this.data; try { this.data = await (await fetch('data/careers.json?v=3')).json(); } catch (e: any) { this.data = { teams: {}, titles: {} }; } return this.data; },
  real(p: any) { return ((this.data || {}).teams || {})[p.id] || []; },
  realTitles(p: any) { return ((this.data || {}).titles || {})[p.id] || []; },
  titles(p: any) { const G2 = $.Awards.of(p.id).filter((h: any) => !$.Awards.QUAL_RE.test(h.label || '')), R = this.realTitles(p).filter((x: any) => !G2.some((h: any) => h.label === x.label)); return [...G2, ...R].sort((a: any, b: any) => b.y - a.y); },
  gname(l: any) {
    const M = [[/월즈|Worlds|World Championship/, '월즈'], [/MSI|Mid-Season/, 'MSI'], [/First Stand|퍼스트/, '퍼스트 스탠드'], [/Esports World Cup|EWC/, 'EWC'], [/Asian Games|아시안/, '아시안게임'],
      [/KeSPA/, 'KeSPA컵'], [/LCK Cup|LCK컵/, 'LCK컵'], [/Demacia/, '데마시아컵'], [/LCK|Champions/, 'LCK'], [/LPL/, 'LPL'], [/LEC|EU LCS/, 'LEC'], [/LCS/, 'LCS']];
    const f = M.find(([r]: any) => r.test(l)); return f ? f[1] : l.replace(/\s*\d{4}\s*/, ' ').replace(/ 우승$/, '').trim();
  },
  rows(p: any, t: any) {
    const R: any[] = [];
    if (!p.free && t && t.id !== 'free') R.push({ t, sub: p.level === 'cl' && t.clTeam ? t.clTeam.name : p.level === 'academy' ? t.name + ' 아카데미' : undefined, from: $.Fame.joined(p), to: null, now: true });
    const H = $.Persona.hist(p).slice().reverse();
    let next = R.length ? R[0].from : $.Clock.today();
    H.forEach((h: any) => { const tt = this.team(h.team), from = h.from || (h.yrs ? $.Store.addDays(h.to, -Math.round(h.yrs * 365)) : null); R.push({ t: tt, name: h.sub || (tt ? null : h.team), sub: h.sub, from, to: h.to, how: this.HOW[h.how] || '' }); next = from; });
    const real = this.real(p), cur = R.find((r: any) => r.now), rc = real.find((x: any) => !x.to);
    if (cur && rc && rc.team === cur.t.id && rc.from < (cur.from || '9')) cur.from = rc.from;   // 실제 기록의 입단일이 더 이르면 그걸로
    const edge = R.length ? R.at(-1).from || $.Clock.START : $.Clock.START;
    real.filter((x: any) => x.to && x.to <= edge && !R.some((r: any) => r.to && r.to.slice(0, 7) === x.to.slice(0, 7))).forEach((x: any) => R.push({ t: this.team(x.team), name: x.name, from: x.from, to: x.to, real: true }));
    return R;
  },
  yrs(a: any, b: any) { if (!a) return ''; const d = $.Fmt.daysBetween(a, b || $.Clock.today()) / 365; return d < 1 ? `${Math.max(1, Math.round(d * 12))}개월` : `${Math.round(d * 10) / 10}년`; },
  careerHtml(p: any, t: any) {
    const R = this.rows(p, t);
    if (!R.length) return '<p class="ms-none">팀 경력이 없습니다.</p>';
    return `<div class="pc-tl">${R.map((r: any) => `<div class="pc-row ${r.now ? 'now' : ''}">
        <i class="pc-dot"></i>
        <div class="pc-logo">${r.t ? $.G.team(r.t, 'sm') : `<span class="team-badge sm" style="--c:#2a3758">${$.UI.esc((r.name || '?').replace(/[^A-Za-z0-9가-힣 ]/g, '').split(' ').filter(Boolean).map((w: any) => w[0]).join('').slice(0, 3).toUpperCase() || '?')}</span>`}</div>
        <div class="pc-main"><b>${$.UI.esc(r.sub || (r.t ? r.t.name : r.name || '알 수 없음'))}</b><span>${r.from ? this.ym(r.from) : '게임 시작 전'} ~ ${r.now ? '현재' : this.ym(r.to)}${r.t && r.t.league ? ` · ${r.t.league}` : ''}</span></div>
        <div class="pc-side"><b>${this.yrs(r.from, r.to)}</b>${r.now ? '<em class="g">소속</em>' : r.how ? `<em>${r.how}</em>` : ''}</div>
      </div>`).join('')}</div>
      <p class="pc-note">게임 시작 전 경력: Leaguepedia 기록 · 2군·아카데미 포함</p>`;
  },
  ICON: { worlds: '🏆', intl: '🌐', league: '🥇', fmvp: '⭐', mvp: '👑', roty: '🌱', ap1: '①', ap2: '②', ap3: '③' },
  trophyHtml(p: any) {
    const L = this.titles(p), team = L.filter((h: any) => this.TEAMK.includes(h.k)), ind = L.filter((h: any) => !this.TEAMK.includes(h.k));
    if (!L.length) return '<div class="pc-empty"><b>🏆</b><span>아직 우승 기록이 없습니다.</span><small>게임에서 우승하면 여기에 쌓입니다.</small></div>';
    const grp: Dict = {}; team.forEach((h: any) => { (grp[this.gname(h.label)] ||= []).push(h); });
    const order = Object.entries(grp).sort((a: any, b: any) => this.TEAMK.indexOf(a[1][0].k) - this.TEAMK.indexOf(b[1][0].k) || b[1].length - a[1].length);
    return `${order.length ? `<div class="pc-case">${order.map(([k, hs]: any) => `<div class="pc-cup ${hs[0].k}"><i>${this.ICON[hs[0].k]}</i><b>${$.UI.esc(k)}</b><span>×${hs.length}</span></div>`).join('')}</div>` : ''}
      <h4>연도별 기록</h4>
      <div class="pc-list">${L.map((h: any) => { const tt = h.team && this.team(h.team), tn = tt ? tt.short : h.teamName || ''; return `<div class="pc-li ${h.k}"><span>${h.y}</span><i>${this.ICON[h.k] || '·'}</i><b>${$.UI.esc(h.label)}</b><em>${$.UI.esc(tn)}</em></div>`; }).join('')}</div>
      ${ind.length ? '' : ''}`;
  },
};

// ---------- js/challenges.js ----------
export const Chal: Dict = {
  TIERS: [['iron', '아이언', 5], ['bronze', '브론즈', 10], ['silver', '실버', 20], ['gold', '골드', 35], ['plat', '플래티넘', 55], ['dia', '다이아몬드', 80], ['master', '마스터', 120]],
  GRADES: [[0, '언랭'], [60, '아이언'], [200, '브론즈'], [450, '실버'], [900, '골드'], [1600, '플래티넘'], [2600, '다이아몬드'], [4000, '마스터']],
  CATS: [['conquer', '🏆', '정복'], ['intl', '🌍', '국제 무대'], ['play', '⚔️', '경기력'], ['career', '🧠', '감독 커리어'], ['people', '🌱', '선수 · 육성'], ['scene', '🎭', '명장면']],
  N: (a: any, b: any, c: any, d: any, e: any, f: any, g: any) => [a, b, c, d, e, f, g],

  // ---------- 업적 목록 ----------
  // [id, 분야, 이름, 설명, 단계 기준, 값 함수(ctx), 마스터 칭호]
  list() {
    const _: any = null, N = this.N;
    return [
      // 🏆 정복
      ['lck', 'conquer', 'LCK의 왕', 'LCK 우승', N(1, 2, 3, 5, 7, 10, 15), (c: any) => c.league('LCK'), 'LCK의 왕'],
      ['lpl', 'conquer', '대륙의 지배자', 'LPL 우승', N(1, 2, 3, 4, 6, 8, 12), (c: any) => c.league('LPL'), '대륙의 지배자'],
      ['lec', 'conquer', '유럽의 주인', 'LEC 우승', N(1, 2, 3, 4, 6, 8, 12), (c: any) => c.league('LEC'), '유럽의 주인'],
      ['lcs', 'conquer', '북미의 별', 'LCS 우승', N(1, 2, 3, 4, 6, 8, 12), (c: any) => c.league('LCS'), '북미의 별'],
      ['cups', 'conquer', '컵 수집가', '컵 대회 · KeSPA컵 우승', N(1, 2, 4, 6, 8, 12, 20), (c: any) => c.titles.filter((t: any) => t.kind === 'cup' || t.kind === 'kespa').length],
      ['trophies', 'conquer', '트로피 진열장', '모든 대회 우승 (합계)', N(1, 3, 5, 10, 15, 25, 40), (c: any) => c.titles.length],
      ['dynasty', 'conquer', '왕조', '같은 리그 최다 연속 우승 (해마다)', N(_, 2, 3, 4, 5, 6, 8), (c: any) => c.dynasty, '왕조'],
      ['leagues', 'conquer', '리그 순회', '우승해 본 리그 수 (LCK · LPL · LEC · LCS)', N(1, _, _, 2, _, 3, 4), (c: any) => c.leaguesWon, '리그 정복자'],
      ['unbeaten', 'conquer', '무결점', '한 해 정규 시즌 무패 (시리즈 10승 이상)', N(_, _, _, _, _, 1, 2), (c: any) => c.unbeaten, '무결점'],
      ['first', 'conquer', '1위 독식', '정규 시즌 1위로 마치기', N(1, 2, 3, 5, 7, 10, 15), (c: any) => c.firstPlace],
      ['finals', 'conquer', '결승 단골', '결승 진출', N(1, 3, 5, 10, 15, 25, 40), (c: any) => c.finals.length],
      ['sweep', 'conquer', '압도', '결승을 한 세트도 내주지 않고 우승', N(1, 2, 3, 5, 8, 12, 20), (c: any) => c.finals.filter((x: any) => x.win && x.b === 0).length],
      // 🌍 국제 무대 — 약한 리그일수록 크게
      ['w_lck', 'intl', 'LCK, 세계 정상', 'LCK 팀으로 월즈 우승', N(_, _, _, 1, 2, 3, 5), (c: any) => c.cup('worlds', 'LCK')],
      ['w_lpl', 'intl', '대륙의 힘', 'LPL 팀으로 월즈 우승', N(_, _, _, 1, 2, 3, 5), (c: any) => c.cup('worlds', 'LPL')],
      ['w_lec', 'intl', '유럽의 꿈', 'LEC 팀으로 월즈 우승', N(_, _, _, _, _, 1, 2), (c: any) => c.cup('worlds', 'LEC'), '유럽의 꿈'],
      ['w_lcs', 'intl', '북미의 기적', 'LCS 팀으로 월즈 우승', N(_, _, _, _, _, _, 1), (c: any) => c.cup('worlds', 'LCS'), '북미의 기적'],
      ['msi', 'intl', '한여름의 왕', 'LCK · LPL 팀으로 MSI 우승', N(1, 2, 3, 4, 5, 7, 10), (c: any) => c.cup('msi', 'LCK') + c.cup('msi', 'LPL')],
      ['m_lec', 'intl', '유럽의 반란', 'LEC 팀으로 MSI 우승', N(_, _, _, _, 1, 2, 3), (c: any) => c.cup('msi', 'LEC')],
      ['m_lcs', 'intl', '북미의 반란', 'LCS 팀으로 MSI 우승', N(_, _, _, _, _, 1, 2), (c: any) => c.cup('msi', 'LCS')],
      ['w_apps', 'intl', '월즈 단골', '월즈 진출', N(1, 2, 3, 5, 7, 10, 15), (c: any) => c.worldsYears.length],
      ['w_run', 'intl', '연속 월즈', '월즈 연속 진출', N(_, 2, 3, 4, 5, 7, 10), (c: any) => c.run(c.worldsYears)],
      ['w_rep', 'intl', '불멸', '월즈 연속 우승', N(_, _, _, _, _, 2, 3), (c: any) => c.run(c.titles.filter((t: any) => t.kind === 'worlds').map((t: any) => +t.e.year)), '불멸'],
      ['slam', 'intl', '그랜드슬램', '한 해에 리그 + MSI + 월즈 우승', N(_, _, _, _, _, _, 1), (c: any) => c.slam, '그랜드슬램'],
      ['i_apps', 'intl', '국제대회 단골', '국제 대회 출전', N(1, 3, 5, 8, 12, 18, 25), (c: any) => c.intlApps],
      ['i_wins', 'intl', '세계를 상대로', '국제 대회 시리즈 승리', N(3, 10, 25, 50, 100, 175, 250), (c: any) => c.ser.filter((x: any) => x.intl && x.win).length],
      ['rival', 'intl', '숙명의 지역 대결', '국제 대회에서 라이벌 리그(LCK ↔ LPL) 팀 상대 시리즈 승리', N(1, 5, 10, 20, 35, 50, 80), (c: any) => c.ser.filter((x: any) => x.intl && x.win && x.oppLg === (x.myLg === 'LCK' ? 'LPL' : 'LCK')).length],
      ['regions', 'intl', '세계 일주', '국제 대회에서 이겨 본 지역 수', N(1, 2, 3, 4, 5, 6, 7), (c: any) => new Set(c.ser.filter((x: any) => x.intl && x.win && x.oppLg).map((x: any) => x.oppLg)).size],
      ['ewc', 'intl', '사막의 왕', 'EWC 우승', N(1, 2, 3, 4, 5, 7, 10), (c: any) => c.titles.filter((t: any) => t.kind === 'ewc').length],
      ['fs', 'intl', '첫 번째 깃발', '퍼스트 스탠드 우승', N(1, 2, 3, 4, 5, 7, 10), (c: any) => c.titles.filter((t: any) => t.kind === 'fs').length],
      // ⚔️ 경기력
      ['sets', 'play', '승리의 맛', '세트 승리 (통산)', N(10, 50, 100, 250, 500, 1000, 2000), (c: any) => c.S.sets.w],
      ['series', 'play', '시리즈 승자', '시리즈 승리 (통산)', N(5, 25, 50, 100, 200, 400, 700), (c: any) => c.ser.filter((x: any) => x.win).length],
      ['streak', 'play', '연승 행진', '시리즈 최다 연승', N(3, 5, 8, 10, 15, 20, 27), (c: any) => c.streak],
      ['full', 'play', '한 끗 차', '마지막 세트까지 가서 이긴 시리즈 (2:1 · 3:2)', N(1, 5, 10, 20, 35, 50, 80), (c: any) => c.ser.filter((x: any) => x.win && x.a >= 2 && x.b === x.a - 1).length],
      ['shut', 'play', '셧아웃', '한 세트도 안 내준 다전제 승리 (2:0 · 3:0)', N(5, 20, 40, 75, 120, 200, 300), (c: any) => c.ser.filter((x: any) => x.win && x.a >= 2 && x.b === 0).length],
      ['bo5', 'play', '다전제 강자', '5판 3선승제 승리', N(1, 5, 10, 20, 35, 50, 80), (c: any) => c.ser.filter((x: any) => x.win && x.a === 3).length],
      ['nemesis', 'play', '천적', '한 팀 상대 최다 시리즈 승리', N(3, 5, 10, 15, 25, 40, 60), (c: any) => Math.max(0, ...(Object.values(c.vs) as any))],
      ['rate', 'play', '시즌 지배', '한 해 시리즈 승률 최고 기록 (20시리즈 이상)', N(55, 60, 65, 70, 75, 80, 90), (c: any) => c.bestRate],
      // 🧠 감독 커리어
      ['seasons', 'career', '베테랑 감독', '감독으로 보낸 시즌', N(1, 2, 3, 5, 7, 10, 15), (c: any) => c.S.seasons],
      ['played', 'career', '현장의 감독', '지휘한 공식 시리즈', N(10, 50, 100, 200, 400, 700, 1000), (c: any) => c.ser.length],
      ['oneclub', 'career', '원클럽맨', '한 팀에서 보낸 시즌 (최장)', N(_, 2, 3, 4, 5, 7, 10), (c: any) => c.longest, '원클럽맨'],
      ['journey', 'career', '저니맨', '지휘한 팀 수', N(_, 2, 3, 4, 5, 6, 8), (c: any) => c.teams.size, '저니맨'],
      ['four', 'career', '4대 리그', '감독을 해 본 리그 수', N(_, _, 2, _, 3, _, 4), (c: any) => c.leaguesCoached, '세계의 감독'],
      ['coy', 'career', '올해의 감독', 'LCK 어워드 올해의 감독 (우리 팀)', N(1, 2, 3, 4, 5, 7, 10), (c: any) => c.coy, '명장'],
      // 🌱 선수 · 육성
      ['fmvp', 'people', 'MVP 공장', '우리 선수 파이널 MVP', N(1, 2, 3, 5, 7, 10, 15), (c: any) => c.fmvp],
      ['allpro', 'people', '올프로', 'LCK 올프로에 뽑힌 우리 선수 (누적)', N(1, 3, 5, 10, 20, 35, 50), (c: any) => c.allpro],
      ['poy', 'people', '올해의 선수', 'LCK 올해의 선수 배출', N(1, 2, 3, 4, 5, 7, 10), (c: any) => c.gala('poy')],
      ['roty', 'people', '떡잎', 'LCK 신인상 배출', N(1, 2, 3, 4, 5, 7, 10), (c: any) => c.gala('roty')],
      ['faker', 'people', '불사대마왕', '페이커와 함께 든 트로피', N(1, 2, 3, 5, 7, 10, 15), (c: any) => c.cele.filter((x: any) => x.five.some((id: any) => id === 'faker' || /^faker-/.test(id))).length, '불사대마왕'],
      ['faker_w', 'people', '전설과 함께', '페이커와 함께 월즈 우승', N(_, _, _, _, _, _, 1), (c: any) => c.cele.filter((x: any) => x.base === 'worlds' && x.five.some((id: any) => id === 'faker' || /^faker-/.test(id))).length],
      ['young', 'people', '막내 군단', '주전 5명 모두 20세 이하로 우승', N(_, _, _, _, _, 1, 2), (c: any) => c.cele.filter((x: any) => x.ages.length === 5 && x.ages.every((a: any) => a <= 20)).length],
      ['old', 'people', '베테랑 군단', '주전 5명 모두 27세 이상으로 우승', N(_, _, _, _, _, 1, 2), (c: any) => c.cele.filter((x: any) => x.ages.length === 5 && x.ages.every((a: any) => a >= 27)).length],
      ['core', 'people', '영원한 동료', '같은 선수와 함께 든 트로피 (최다)', N(2, 3, 5, 7, 10, 15, 20), (c: any) => Math.max(0, ...(Object.values(c.cele.reduce((o: any, x: any) => (x.five.forEach((id: any) => { o[id] = (o[id] || 0) + 1; }), o), {})) as any))],
      // 🎭 명장면
      ['na_hope', 'scene', '북미의 희망', 'LCS 팀으로 월즈 결승 진출', N(_, _, _, _, _, 1, _), (c: any) => c.finals.filter((x: any) => x.base === 'worlds' && x.myLg === 'LCS').length],
      ['na_wall', 'scene', '8강의 벽', 'LCS 팀으로 월즈 8강에서 탈락 (위로 포인트)', N(1, 2, 3, 4, 5, 7, 10), (c: any) => c.ser.filter((x: any) => !x.win && x.base === 'worlds' && x.myLg === 'LCS' && /quarter/i.test(x.tab)).length],
      ['silver', 'scene', '준우승 장인', '결승 패배', N(1, 2, 3, 5, 7, 10, 15), (c: any) => c.finals.filter((x: any) => !x.win).length],
      ['silver3', 'scene', '실버 컬렉터', '결승 3연속 패배', N(_, _, _, 1, _, _, _), (c: any) => c.lossRun >= 3 ? 1 : 0],
      ['zero', 'scene', '0의 감독', '한 해 정규 시즌 전패 (시리즈 10패 이상)', N(_, _, _, _, 1, _, _), (c: any) => c.winless],
      ['revenge', 'scene', '복수', '작년 결승에서 진 팀을 같은 대회 결승에서 꺾기', N(_, _, _, _, _, 1, 2), (c: any) => c.revenge],
      ['deja', 'scene', '데자뷔', '같은 대회 결승에서 같은 상대를 2년 연속 꺾기', N(_, _, _, _, 1, 2, 3), (c: any) => c.deja],
      ['rivals', 'scene', '숙명의 라이벌', '같은 팀과 결승에서 만난 횟수 (최다)', N(_, 2, 3, 4, 5, 7, 10), (c: any) => Math.max(0, ...(Object.values(c.finals.reduce((o: any, x: any) => (o[x.opp] = (o[x.opp] || 0) + 1, o), {})) as any))],
      ['lm27', 'scene', 'LM 27', '2027년에 우승', N(_, _, _, 1, _, _, _), (c: any) => c.titles.some((t: any) => +t.e.year === 2027) ? 1 : 0],
      ['xmas', 'scene', '크리스마스 출근', '12월 25일에 공식 경기', N(_, _, 1, _, _, _, _), (c: any) => c.ser.some((x: any) => x.day.slice(5) === '12-25') ? 1 : 0],
      ['newyear', 'scene', '새해 첫 승', '1월 1일 공식 경기 승리', N(_, _, 1, _, _, _, _), (c: any) => c.ser.some((x: any) => x.win && x.day.slice(5) === '01-01') ? 1 : 0],
    ].map(([id, cat, name, desc, th, f, title]: any) => ({ id, cat, name, desc, th, f, title }));
  },

  // ---------- 기록 모으기 ----------
  ctx() {
    const S = $.Career.stats(), team = (id: any) => $.App.db.teams.find((t: any) => t.id === id), lg = (id: any) => (team(id) || {}).league || '';
    const base = (e: any) => String(e || '').split(':').pop()!.replace(/-playin$/, ''), bkey = (b: any) => /^worlds/.test(b) ? 'worlds' : b;
    const ser = S.games.map(({ m, team: my }: any) => {
      const a1 = m.t1 === my, a = a1 ? m.s1 : m.s2, b = a1 ? m.s2 : m.s1, opp = a1 ? m.t2 : m.t1, bs = bkey(base(m.e));
      return { m, my, opp, a, b, win: a > b, day: (m.kst || '').slice(0, 10), year: String(m.e).slice(0, 4), e: m.e, base: bs, tab: m.tab || '', intl: m.league === 'INTL', myLg: lg(my), oppLg: lg(opp), final: /^(grand )?finals?$/i.test(m.tab || '') };
    }).sort((x: any, y: any) => x.m.kst.localeCompare(y.m.kst));
    const titles = S.titles.map((t: any) => ({ ...t, lg: lg(t.team) }));
    const finals = ser.filter((x: any) => x.final);
    const c: Dict = { S, ser, titles, finals };
    c.league = (L: any) => titles.filter((t: any) => t.kind === 'league' && t.lg === L).length;
    c.cup = (k: any, L: any) => titles.filter((t: any) => t.kind === k && t.lg === L).length;
    c.run = (years: any) => { const ys = [...new Set(years.map(Number))].sort((a: any, b: any) => a - b); let best = 0, cur = 0; ys.forEach((y: any, i: any) => { cur = i && y === (ys[i - 1] as any) + 1 ? cur + 1 : 1; best = Math.max(best, cur); }); return best; };
    // 왕조: 리그 우승 해마다 (같은 리그)
    c.dynasty = Math.max(0, ...['LCK', 'LPL', 'LEC', 'LCS'].map((L: any) => c.run(titles.filter((t: any) => t.kind === 'league' && t.lg === L).map((t: any) => +t.e.year))));
    c.leaguesWon = new Set(titles.filter((t: any) => t.kind === 'league').map((t: any) => t.lg)).size;
    // 정규 시즌: 무패 · 전패 · 1위
    const reg: Dict = {}; ser.forEach((x: any) => { const ev = $.Schedule.byEvent[x.e]; if (ev && ev.kind === 'regular') (reg[x.e] ||= []).push(x); });
    c.unbeaten = 0; c.winless = 0; c.firstPlace = 0;
    Object.entries(reg).forEach(([id, L]: any) => {
      const ev = $.Schedule.byEvent[id]; if (!$.Season.done(id)) return;
      try { if ($.Season.ranking(ev)[0] === L[0].my) c.firstPlace++; } catch (e: any) {}
    });
    // 무패 · 전패: 한 해의 정규 시즌 경기 전부 (단계가 여러 개인 리그도 한 해로 묶는다, 시리즈 10개 이상)
    const ry: Dict = {}; Object.entries(reg).forEach(([id, L]: any) => { if ($.Season.done(id)) (ry[id.slice(0, 4)] ||= []).push(...L); });
    Object.values(ry).forEach((L: any) => { if (L.length >= 10 && L.every((x: any) => x.win)) c.unbeaten++; if (L.length >= 10 && L.every((x: any) => !x.win)) c.winless++; });
    // 국제대회 출전 · 월즈 진출 연도
    const intl = new Set(S.intl.map((e: any) => e.year + ':' + bkey(base(e.base || e.id))));
    c.intlApps = intl.size; c.worldsYears = [...intl].filter((k: any) => k.endsWith(':worlds')).map((k: any) => +k.split(':')[0]);
    // 그랜드슬램: 같은 해 리그 + MSI + 월즈
    const by: Dict = {}; titles.forEach((t: any) => { (by[t.e.year] ||= new Set()).add(t.kind); });
    c.slam = Object.values(by).filter((s: any) => s.has('league') && s.has('msi') && s.has('worlds')).length;
    // 연승 · 상대 전적 · 해마다 승률
    let run = 0; c.streak = 0; c.vs = {}; const yr: Dict = {};
    ser.forEach((x: any) => { run = x.win ? run + 1 : 0; c.streak = Math.max(c.streak, run); if (x.win) c.vs[x.opp] = (c.vs[x.opp] || 0) + 1; const r = yr[x.year] ||= [0, 0]; r[x.win ? 0 : 1]++; });
    c.bestRate = Math.max(0, ...Object.values(yr).filter(([w, l]: any) => w + l >= 20).map(([w, l]: any) => Math.round(w / (w + l) * 100)));
    // 감독 이력
    c.teams = new Set(S.ten.map((t: any) => t.team));
    c.leaguesCoached = new Set(S.ten.map((t: any) => lg(t.team)).filter(Boolean)).size;
    c.longest = Math.max(0, ...[...c.teams].map((id: any) => new Set(ser.filter((x: any) => x.my === id).map((x: any) => x.year)).size));
    // 시상 (우리 팀 소속일 때)
    const aw = ($.App.state.aw || {}), mineAt = (tid: any, y: any) => S.ten.some((x: any) => x.team === tid && String(x.from).slice(0, 4) <= y && (!x.to || String(x.to).slice(0, 4) >= y));
    const pTeam = (pid: any) => { const h = typeof $.Player !== 'undefined' && $.Player.find(pid); return h ? h.t.id : null; };
    c.coy = Object.entries(aw.gala || {}).filter(([y, g]: any) => g && mineAt(g.coy, y)).length;
    c.gala = (k: any) => Object.entries(aw.gala || {}).filter(([y, g]: any) => g && g[k] && mineAt(pTeam(g[k]), y)).length;
    c.allpro = Object.entries(aw.allpro || {}).reduce((s: any, [y, a]: any) => s + ((a && a.teams) || []).flat().filter((pid: any) => mineAt(pTeam(pid), y)).length, 0);
    // 우리 팀 우승 멤버 (우승 축하 기록)
    const evEnd = (id: any) => ($.Schedule.byEvent[id] || {}).end || $.Clock.today();
    c.cele = (aw.cele || []).filter((x: any) => S.ten.some((t: any) => t.team === x.tid)).map((x: any) => ({ ...x, base: bkey(base(x.eid)), five: x.five || [], ages: (x.five || []).map((id: any) => { const h = typeof $.Player !== 'undefined' && $.Player.find(id); return h && h.p.birthdate ? $.Data.ageOn(h.p.birthdate, evEnd(x.eid)) : null; }).filter((a: any) => a != null) }));
    c.fmvp = c.cele.filter((x: any) => x.fm).length;
    // 결승 이야기: 연속 준우승 · 복수 · 데자뷔
    let lr = 0; c.lossRun = 0; finals.forEach((x: any) => { lr = x.win ? 0 : lr + 1; c.lossRun = Math.max(c.lossRun, lr); });
    const fk = (x: any) => x.base, prev = (x: any, d: any) => finals.find((y: any) => fk(y) === fk(x) && +y.year === +x.year - d);
    c.revenge = finals.filter((x: any) => { const p = prev(x, 1); return x.win && p && !p.win && p.opp === x.opp; }).length;
    c.deja = finals.filter((x: any) => { const p = prev(x, 1); return x.win && p && p.win && p.opp === x.opp; }).length;
    return c;
  },

  // ---------- 단계 · 점수 ----------
  tierOf(th: any, v: any) { let t = -1; th.forEach((x: any, i: any) => { if (x != null && v >= x) t = i; }); return t; },
  pts(t: any) { let s = 0; for (let i = 0; i <= t; i++) s += this.TIERS[i][2]; return s; },
  next(th: any, t: any) { for (let i = t + 1; i < 7; i++) if (th[i] != null) return i; return -1; },
  eval() {
    if (typeof $.Career === 'undefined' || !$.App.state || !$.App.state.manager) return null;
    let c: any; try { c = this.ctx(); } catch (e: any) { console.warn('[chal]', e); return null; }
    const L = this.list().map((x: any) => { let v = 0; try { v = Number(x.f(c)) || 0; } catch (e: any) {} const t = this.tierOf(x.th, v); return { ...x, v, t, p: this.pts(t), nx: this.next(x.th, t) }; });
    const total = L.reduce((s: any, x: any) => s + x.p, 0);
    return { L, total, grade: this.grade(total), titles: L.filter((x: any) => x.title && x.t === 6).map((x: any) => x.title) };
  },
  grade(p: any) { let g = this.GRADES[0]; this.GRADES.forEach((x: any) => { if (p >= x[0]) g = x; }); return g[1]; },

  // 하루마다: 새로 오른 단계 알림 (처음 한 번은 조용히 지금 상태만 기억)
  daily() {
    if (typeof $.Fantasy !== 'undefined' && $.Fantasy.on()) return;
    const R = this.eval(); if (!R) return;
    this.promo();
    const seen = $.App.state.chal, now = Object.fromEntries(R.L.map((x: any) => [x.id, x.t]));
    $.App.state.chal = now; if (!seen) return;
    const ups = R.L.filter((x: any) => x.t > (seen[x.id] ?? -1));
    if (!ups.length) return;
    const line = (x: any) => `${x.name} → ${this.TIERS[x.t][1]}${x.t === 6 && x.title ? ` (칭호 '${x.title}')` : ''}`;
    $.UI.toast(`🏅 업적 달성: ${ups.slice(0, 2).map(line).join(' · ')}${ups.length > 2 ? ` 외 ${ups.length - 2}개` : ''}`, 5000);
    $.Inbox.push({ from: { name: '커리어 업적', role: 'board' }, subject: `업적 달성 ${ups.length}개 — ${ups[0].name}`, link: 'career-chal',
      body: `${ups.map((x: any) => `· ${line(x)} (+${x.p - this.pts(seen[x.id] ?? -1)}점)`).join('\n')}\n\n업적 포인트 합계 ${R.total.toLocaleString()}점. 업적 포인트는 감독 점수에 더해져 감독 티어 · 커리어 랭킹에 반영됩니다.` });
  },

  // 감독 티어 승급 알림 (단계 IV → I 포함). 처음 한 번은 조용히 지금 티어만 기억 · 강등은 알리지 않는다
  promo() {
    const C = $.Ranking.careerScore(); if (!C) return;
    const T = $.Ranking.tier(C.score), ix = $.Ranking.TIERS.findIndex((x: any) => x[0] === T.k) * 4 + Math.max(0, ['IV', 'III', 'II', 'I'].indexOf(T.div));
    const was = $.App.state.mtier; $.App.state.mtier = Math.max(was ?? -1, ix); if (was == null || ix <= was) return;
    const big = Math.floor(ix / 4) > Math.floor(was / 4);
    $.UI.toast(`${big ? '🎉 감독 티어 승급' : '⬆ 감독 티어 상승'}: ${T.short}`, 5000);
    if (big) $.Inbox.push({ from: { name: '커리어 업적', role: 'board' }, subject: `감독 티어 승급 — ${T.short}`, link: 'career-chal',
      body: `감독 점수 ${C.score.toLocaleString()}점으로 ${T.name} 티어에 올랐습니다.${T.next ? `\n\n다음 단계 ${T.next}까지 ${T.need.toLocaleString()}점.` : ''}\n\n로그인하면 커리어 랭킹에 이 티어로 올라갑니다.` });
  },

  // ---------- 화면: 커리어 → 업적 ----------
  _cat: 'all',
  view(el: any) { showChallenges(el, Chal); },
};

// ---------- js/retired.js ----------
export const Retired: Dict = {
  WHY: { age: '은퇴', military: '입대 전 은퇴', unsigned: '팀을 못 찾고 은퇴', service: '전역 후 은퇴' },
  f: { q: '', role: 'ALL', year: 'ALL', sort: 'date' },
  // 게임 시작 때 데이터(_o · 원본)에서 사진 · 국적 등을 찾아 채운다
  base(id: any) { const F = $.App.db && $.App.db.free, all = [...((F && F._base) || []), ...(($.App.db && $.App.db.base) || [])]; return all.find((p: any) => p.id === id) || null; },
  list() {
    const R = (typeof $.Life !== 'undefined' ? $.Life.st().retired : {}) || {};
    return Object.entries(R).map(([id, r]: any) => { const b = r.nation ? null : this.base(id); return { id, name: r.name || id, role: r.role, nation: r.nation || (b && b.nation) || '', photo: r.photo || (b && b.photo) || null, realName: r.realName || (b && b.realName) || '', nativeName: r.nativeName || (b && b.nativeName) || '', birthdate: r.birthdate || (b && b.birthdate) || '', age: r.age, ovr: r.ovr, team: r.team, sub: r.sub, date: r.date || '', why: r.why }; })
      .filter((x: any) => x.role && x.role !== 'COACH');
  },
  team(id: any) { return id && id !== 'free' ? ($.App.db.teams || []).find((t: any) => t.id === id) || null : null; },
  p(x: any) { return { id: x.id, name: x.name, role: x.role, nation: x.nation, photo: x.photo, realName: x.realName, nativeName: x.nativeName, birthdate: x.birthdate, age: x.age, ovr: x.ovr, free: true, retired: true }; },
  render(el: any) { showRetired(el, Retired); },
  found() {
    const all = this.list(), f = this.f, q = f.q.toLowerCase();
    return { years: [...new Set(all.map((x: any) => x.date.slice(0, 4)).filter(Boolean))].sort().reverse(),
      list: all.filter((x: any) => (f.role === 'ALL' || x.role === f.role) && (f.year === 'ALL' || x.date.startsWith(f.year)) && (!q || x.name.toLowerCase().includes(q) || (x.nativeName || '').includes(f.q)))
        .sort((a: any, b: any) => f.sort === 'ovr' ? (b.ovr || 0) - (a.ovr || 0) : f.sort === 'titles' ? this.cups(b) - this.cups(a) : b.date.localeCompare(a.date) || (b.ovr || 0) - (a.ovr || 0)) };
  },
  cups(x: any) { return typeof PPCareer !== 'undefined' ? PPCareer.titles({ id: x.id }).filter((h: any) => PPCareer.TEAMK.includes(h.k)).length : 0; },
  // 은퇴 선수 프로필: 기본 정보 + 팀 경력 + 우승 경력 (Player.open과 같은 창 모양)
  async open(id: any) {
    const x = this.list().find((r: any) => r.id === id); if (!x) return;
    if (typeof PPCareer !== 'undefined') await PPCareer.load();
    const p = this.p(x), t = this.team(x.team);
    document.querySelectorAll('.pp-back').forEach((b: any) => b.remove());
    const back = document.createElement('div'); back.className = 'pp-back';
    back.innerHTML = `<div class="pp" role="dialog" aria-modal="true">
        <button class="pp-x" aria-label="닫기">×</button>
        <div class="pp-head" style="--c:${(t && t.color) || '#555'}">
          <div class="pp-photo-wrap">${$.G.face(p, 'pp-photo')}</div>
          <div class="pp-id">
            <div class="pp-team"><span class="ct-st fa">은퇴</span><span>${x.date ? $.Fmt.dayLabel(x.date) : ''} · ${this.WHY[x.why] || '은퇴'}</span></div>
            <h2>${x.ovr ? $.G.ovr(x, 'xl') : ''}${$.UI.esc(x.name)}</h2>
            <div class="pp-sub">${$.UI.esc(x.nativeName || x.realName || '')}</div>
            <div class="pp-tags">${x.role ? $.G.pos(x.role, true) : ''}${x.nation ? `<span class="nat">${$.G.flag(x.nation)} ${$.G.nationName(x.nation)}</span>` : ''}${x.age ? `<span>은퇴 때 ${x.age}세</span>` : ''}</div>
          </div>
        </div>
        <div class="pc-tabs"><button class="on" data-tab="car">팀 경력</button><button data-tab="cup">우승 경력${this.cups(x) ? ` <small>${this.cups(x)}</small>` : ''}</button></div>
        <div class="pc-pane on" data-tab="car" style="padding:16px 24px">${typeof PPCareer !== 'undefined' ? PPCareer.careerHtml(p, null) : ''}</div>
        <div class="pc-pane" data-tab="cup" style="padding:16px 24px">${typeof PPCareer !== 'undefined' ? PPCareer.trophyHtml(p) : ''}</div>
        <div class="pp-foot"><span class="cr-dim" style="font-size:12px">마지막 소속: ${t ? $.UI.esc(x.sub || t.name) : 'FA'}${x.birthdate ? ` · 생년월일 ${x.birthdate.replace(/-/g, '.')}` : ''}</span></div>
      </div>`;
    document.body.appendChild(back);
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e: any) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('click', (e: any) => { if (e.target === back || e.target.closest('.pp-x')) close(); });
    const tabs = back.querySelector('.pc-tabs');
    (tabs as any)!.onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; tabs!.querySelectorAll('button').forEach((y: any) => y.classList.toggle('on', y === b)); back.querySelectorAll('.pc-pane').forEach((y: any) => y.classList.toggle('on', y.dataset.tab === b.dataset.tab)); };
  },
};

// js/recruit.js 자리
export function install1() {
$.Views['recruit-search'] = (el: any) => Recruit.search(el);
$.Views['recruit-shortlist'] = (el: any) => Recruit.shortlist(el);
$.Views['recruit-fa'] = (el: any) => Recruit.fa(el);
$.Views['recruit-offers'] = (el: any) => Recruit.offers(el);
$.Views['recruit-teams'] = (el: any) => Recruit.teams(el);
$.Views['recruit-youth'] = (el: any) => YouthView.render(el);
}
// js/ppcareer.js 자리
export function install2() {
// 수상 기록에 그때 소속팀을 남긴다 (예전 기록은 팀 없이 표시)
(() => {
  if (!flags.records) {   // 기록 모듈이 있으면 Awards.give에서 (records.ts)
  const give = $.Awards.give.bind($.Awards);
  $.Awards.give = (pid: any, Y: any, k: any, label: any) => { give(pid, Y, k, label); const h = ($.Awards.st().hon[pid] || []).find((x: any) => x.label === label); const f = $.Player.find(pid); if (h && !h.team && f && f.t) h.team = f.t.id; };
  }
  const open = $.Player.open.bind($.Player);
  $.Player.open = async function (id: any) {
    await Promise.all([open(id), PPCareer.load()]);
    const back = document.querySelector('.pp-back'), pp = back && back.querySelector('.pp'), hit = this.find(id);
    if (!pp || !hit) return;
    const { p, t } = hit, head = pp.querySelector('.pp-head'), foot = pp.querySelector('.pp-foot');
    const prof = document.createElement('div'); prof.className = 'pc-pane on'; prof.dataset.tab = 'prof';
    [...(pp.children as any)].filter((x: any) => x !== head && x !== foot && !x.classList.contains('pp-x')).forEach((x: any) => prof.appendChild(x));
    const n = PPCareer.titles(p).filter((h: any) => PPCareer.TEAMK.includes(h.k)).length;
    const tabs = document.createElement('div'); tabs.className = 'pc-tabs';
    tabs.innerHTML = `<button class="on" data-tab="prof">프로필</button><button data-tab="car">팀 경력</button><button data-tab="cup">우승 경력${n ? ` <small>${n}</small>` : ''}</button>`;
    const car = document.createElement('div'); car.className = 'pc-pane'; car.dataset.tab = 'car';
    const cup = document.createElement('div'); cup.className = 'pc-pane'; cup.dataset.tab = 'cup';
    head!.after(tabs); tabs.after(prof, car, cup);
    tabs.onclick = (e: any) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tab === 'car' && !car.innerHTML) car.innerHTML = PPCareer.careerHtml(p, t);
      if (b.dataset.tab === 'cup' && !cup.innerHTML) cup.innerHTML = PPCareer.trophyHtml(p);
      tabs.querySelectorAll('button').forEach((x: any) => x.classList.toggle('on', x === b));
      pp.querySelectorAll('.pc-pane').forEach((x: any) => x.classList.toggle('on', x.dataset.tab === b.dataset.tab));
    };
  };
})();
}
// js/genpool.js 자리
export function install3() {
// 기록 없는 선수(생성 유스 · 기록 없는 2군)의 챔피언 폭 (0.3.2)
//  예전 문제 (베타 제보: Olno 탑 스몰더 · 마오카이 · 워윅, Judo 미드 코그모 · 브랜드):
//   · 그 포지션이 '가능한' 챔피언 60여 개에서 무작위 6개 → 프로가 거의 안 쓰는 챔피언도 같은 확률
//   · 6개가 같은 비중이라 주력이 없고 폭이 넓어지지 않았다
//   · 예전 간이 경기 버그(포지션 무관 챔피언)로 쌓인 엉뚱한 기록이 남아 있었다
//  이제: 실제 프로 기록(포지션별 판수)이 많은 챔피언일수록 잘 뽑히고, 8개 중 주력 2~3개 비중이 크다.
//   예전 세이브는 한 번, 포지션에 안 맞거나 그 포지션에서 거의 안 쓰는 챔피언 기록을 새 주력 챔피언으로 옮긴다 (감독이 연습시킨 챔피언은 그대로)
(() => {
  if (typeof $.Mastery === 'undefined') return;
  const W = [10, 8, 6, 4, 3, 2, 2, 1];
  let freq: any = null;
  // 포지션별 실제 프로 판수 (data/champion-pools.json의 실제 선수 기록을 그 선수 포지션으로 모은다)
  const roleFreq = () => {
    if (freq || !$.Mastery.base || !$.App.db) return freq;
    const F: Dict = {}; $.G.ROLES.forEach((r: any) => { F[r] = {}; });
    for (const [pid, list] of Object.entries($.Mastery.base)) {
      const h = $.Player.find(pid), r = h && h.p.role; if (!F[r]) continue;
      (list as any).forEach((e: any) => { if ($.Draft.fits(e.c, r)) F[r][e.c] = (F[r][e.c] || 0) + (e.g || 0); });
    }
    if (!Object.values(F).some((x: any) => Object.keys(x).length > 10)) return null;   // 아직 선수 데이터가 덜 읽혔다
    freq = F; return F;
  };
  const noRecord = (p: any) => !($.Mastery.base && $.Mastery.base[p.id] && $.Mastery.base[p.id].length);
  // 기록 없는 선수의 기본 챔피언 8개 (선수마다 고정)
  // 같은 선수 · 포지션이면 결과가 늘 같다 (선수 id 고정 난수 + 한 번 읽은 빈도표) → 기억해 둔다. 빈도표가 바뀌면 비운다
  let seedF: any = null, seedC = new Map();
  const seed = (p: any) => {
    const F = roleFreq(), f = F && F[p.role]; if (!f) return null;
    if (seedF !== F) { seedF = F; seedC = new Map(); }
    const sk = p.id + '|' + p.role; if (seedC.has(sk)) return seedC.get(sk);
    const res = seed1(p, f); seedC.set(sk, res); return res;
  };
  const seed1 = (p: any, f: any) => {
    const cand = Object.entries(f).filter(([c]: any) => $.Champions.byId[c]).map(([c, n]: any) => [c, Math.pow(n, .8)]), out: any[] = [];
    for (let i = 0; out.length < 8 && cand.length && i < 60; i++) {
      const tot = cand.reduce((a: any, x: any) => a + x[1], 0); let v = $.G.rand(p.id, 'gp' + i) * tot, k = 0;
      for (; k < cand.length - 1; k++) { v -= cand[k]![1]; if (v <= 0) break; }
      out.push(cand[k]![0]); cand.splice(k, 1);
    }
    return out.map((c: any, i: any) => [c, W[i] || 1]);
  };
  const practiced = (pid: any) => { const S = typeof $.SoloQ !== 'undefined' ? $.SoloQ : null; if (!S) return new Set(); return new Set([...((S.practiceLog && S.practiceLog()[pid]) || []), ...(S.practice && S.practice()[pid] ? [S.practice()[pid]] : [])].map((x: any) => x.c)); };

  const mains0 = $.Mastery.mains.bind($.Mastery);
  $.Mastery.mains = function (p: any) {
    if (!p || !noRecord(p)) return mains0(p);
    const S = seed(p); if (!S) return mains0(p);
    const pr = practiced(p.id), w = new Map(S);
    this.pool(p.id).forEach((e: any) => { if (!$.Draft.fits(e.c, p.role) && !pr.has(e.c)) return; w.set(e.c, (w.get(e.c) || 0) + (e.g || 0) + (e.solo || 0) * .05); });
    return [...w.entries()];
  };

  // 기록 없는 선수의 기본 숙련도 (2.0.1, 디스코드 제보: 가상 선수 숙련도가 아예 0)
  //  아카데미 · 솔랭에서 쌓았을 경험을 기본 챔피언 8개에 나눠 준다 (나이 · OVR이 높을수록 조금 더).
  //  원본(base)은 그대로 두고 합칠 때만 끼워 넣는다 → noRecord · 예전 세이브 정리 판단은 그대로.
  const synC = new Map();
  const synth = () => {
    if (!$.App.db || !roleFreq()) return null;
    const out: Dict = {};
    $.Player.all().forEach(({ p }: any) => {
      if (!p || !$.G.ROLES.includes(p.role) || !noRecord(p)) return;
      const S = seed(p); if (!S) return;
      const age = p.age || 19, ovr = p.ovr || 60, tot = Math.max(10, Math.min(45, Math.round(14 + (age - 17) * 4 + (ovr - 60) * .4)));
      const k = p.id + '|' + p.role + '|' + tot; let L = synC.get(k);
      if (!L) {
        const sw = S.reduce((a: any, x: any) => a + x[1], 0);
        L = S.map(([c, w]: any) => { const g = Math.max(1, Math.round(tot * w / sw)), wn = Math.round(g * (.45 + $.G.rand(p.id, 'sw' + c) * .1)); return { c, g, w: wn, k: g * 3, d: g * 3, a: g * 6, est: true }; });
        synC.set(k, L);
      }
      out[p.id] = L;
    });
    return out;
  };
  const merge0 = $.Mastery.merge.bind($.Mastery);
  $.Mastery.merge = function () {
    const b = this.base; let syn: any = null;
    try { syn = synth(); } catch (e: any) { console.warn('[mxSyn]', e); }
    this._synMiss = null;
    if (syn) this.base = Object.assign({}, b, syn);
    try { merge0(); } finally { this.base = b; }
  };
  // 합친 뒤에 새로 생긴 선수(유스 생성 등) · 선수 데이터가 늦게 읽힌 경우: 한 번 다시 합친다
  const pool0 = $.Mastery.pool.bind($.Mastery);
  $.Mastery.pool = function (pid: any) {
    const L = pool0(pid); if (L.length || !pid || /^fz-/.test(pid) || !this.base) return L;
    const miss = (this._synMiss ||= new Set()); if (miss.has(pid)) return L;
    miss.add(pid);
    const h = $.Player.find(pid); if (!h || !$.G.ROLES.includes(h.p.role) || !noRecord(h.p) || !seed(h.p)) return L;
    this.merge(); this.recalc(); (this._synMiss ||= new Set()).add(pid);
    return pool0(pid);
  };

  // 예전 세이브 정리 (한 번): 포지션에 안 맞거나(감독 연습 제외) 기록 없는 선수의 비주류 챔피언 기록 → 새 주력 챔피언으로
  const fix = () => {
    if ($.App.state.mxFix1 || !$.App.state.teamId || !$.App.db || !$.Mastery.base) return false;
    const F = roleFreq(); if (!F) return false;
    $.App.state.mxFix1 = true;
    const X = $.Mastery.extra();
    for (const [pid, cs] of Object.entries(X)) {
      const h = $.Player.find(pid); if (!h || !F[h.p.role] || h.p.role === 'COACH') continue;
      const p = h.p, nr = noRecord(p), pr = practiced(pid), base = new Set((($.Mastery.base || {})[pid] || []).map((e: any) => e.c));
      const top = new Set(Object.entries(F[p.role]).sort((a: any, b: any) => b[1] - a[1]).slice(0, 30).map((x: any) => x[0]));
      const S = nr ? seed(p) : (mains0(p).filter(([c]: any) => $.Draft.fits(c, p.role)).sort((a: any, b: any) => b[1] - a[1]).slice(0, 5));
      if (!S || !S.length) continue;
      const tot = S.reduce((a: any, x: any) => a + x[1], 0);
      for (const [c, x] of Object.entries((cs as any))) {
        if (pr.has(c) || base.has(c)) continue;
        const bad = !$.Draft.fits(c, p.role) || (nr && !top.has(c)); if (!bad) continue;
        S.forEach(([c2, w]: any) => { const y = $.Mastery.slot(pid, c2); y.s += (x as any).s * w / tot; });
        const y = $.Mastery.slot(pid, S[0][0]); y.g += (x as any).g; y.w += (x as any).w; y.k += (x as any).k; y.d += (x as any).d; y.a += (x as any).a;
        delete (cs as any)[c];
      }
    }
    return true;
  };
  const run = () => { try { if (fix()) { $.Mastery.merge(); $.Mastery.recalc(); } } catch (e: any) { console.warn('[mxFix]', e); } };
  const load0 = $.Mastery.load.bind($.Mastery);
  $.Mastery.load = function () { return load0().then((r: any) => { run(); return r; }); };
  const refresh0 = $.Mastery.refresh.bind($.Mastery);
  $.Mastery.refresh = function () { if (!$.App.state.mxFix1 && this.base) { this.dirty = true; run(); } return refresh0(); };
  $.Engine.on(() => { if (!$.App.state.mxFix1 && $.Mastery.base) run(); });
})();
}
// js/challenges.js 자리
export function install4() {

$.Views['career-chal'] = (el: any) => Promise.all([$.Portal.ready, $.Results.load()]).then(() => Chal.view(el));
if (typeof $.Engine !== 'undefined') $.Engine.on(() => { try { Chal.daily(); } catch (e: any) { console.warn('[chal]', e); } });
}
// js/retired.js 자리
export function install5() {
$.Views['recruit-retired'] = (el: any) => Retired.render(el);
// 뉴스 · 기록 등에서 은퇴한 선수를 누르면 (로스터에 없어 그냥은 안 열림) 은퇴 선수 프로필로
(() => {
  const open = $.Player.open;
  $.Player.open = function (id: any, ...a: any[]) {
    if (id && typeof $.Life !== 'undefined' && $.Life.st().retired[id] && !$.Player.find(id)) return Retired.open(id);
    return open.call(this, id, ...a);
  };
})();
}
