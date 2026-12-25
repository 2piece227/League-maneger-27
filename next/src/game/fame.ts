// 평판 · 라이벌리 · 선수 관계 화면 (3.0.0 7단계): 옛 js/fame.js + rivalry.js + relations.js
//   명성 변화(FameDyn)는 구단 모듈(club.ts). 선수 관계 화면(Relations)은 10단계에서 화면 모듈로
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { Team, Player, ScheduledMatch } from '../types/game';
import { showRelations } from '../ui/react';
import type { Dict } from '../engine/types';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['App', 'Clock', 'Cond', 'Contract', 'Draft', 'Fmt', 'G', 'Mastery', 'Meet', 'Portal', 'Rel', 'Roster', 'Season', 'UI', 'Views', 'World'] as const;
export function link(env: Env) { $ = env; }

// ---------- js/fame.js ----------
export const Fame: Dict = {
  cfg: { teams: {}, players: {}, adjust: {}, icon: [], leagueCap: {},
    salary: { top: 20, curve: .0976, floor: .6, repA: .45, iconRep: 300, cap: {} },
    franchise: { perYear: 3, max: 15, asOf: '2026-11-12' } },
  auto: {}, join: {},
  TITLES: [[90, '세계적인 선수'], [75, '국제적으로 알려짐'], [55, '리그 전역에 알려짐'], [35, '팀 팬층에 알려짐'], [15, '하부 리그에 알려짐'], [0, '무명']],
  TEAM_TITLES: [[95, '세계적인 명문'], [85, '국제 강호'], [70, '리그 강호'], [55, '리그 중견'], [0, '하위권']],

  load(r: any, a: any, tn: any) {
    this.cfg = { ...this.cfg, ...(r || {}) };
    this.auto = (a && a.players) || {};
    this.join = (tn && tn.join) || {};
  },

  // ---------- 팀 ----------
  base(t: Team) { return t ? (t.fame != null ? t.fame : this.cfg.teams[t.id] != null ? this.cfg.teams[t.id] : 50) : 50; },
  // 지금 명성 = 데이터 값 + 게임 중 변화 (js/fame2.js FameDyn)
  team(t: Team) { if (!t) return 50; const d = $.App.state && $.App.state.fameT && $.App.state.fameT[t.id]; return d ? Math.max(0, Math.min(100, Math.round((this.base(t) + d) * 10) / 10)) : this.base(t); },
  // 기존 별(1~5) 자리: 95+ 5 · 85+ 4 · 70+ 3 · 55+ 2 · 그 아래 1
  stars(f: number) { return f >= 95 ? 5 : f >= 85 ? 4 : f >= 70 ? 3 : f >= 55 ? 2 : 1; },
  teamTitle(f: number) { return this.TEAM_TITLES.find(([n]: any) => f >= n)[1]; },

  // ---------- 선수 ----------
  icon(p: Player) { return !!p && this.cfg.icon.includes(p.id); },
  // 지금 팀 입단일: 게임 중 옮겼으면 그 계약일, 아니면 실제 기록
  //   팀을 옮길 때 한 번만 기록한다 (예전에는 계약서 서명일을 써서, 재계약하면 입단일이 그날로 바뀌어 팀합 · 프랜차이즈가 0부터 다시 쌓였다)
  joined(p: Player) {
    if (!p || p.free) return null;
    const J = ($.App.state.joinT ||= {}), r = J[p.id]; if (r && r.team === p.team) return r.date;
    let d: any;
    if (!p._o || p._o.team === p.team) d = this.join[p.id] || $.Clock.START;   // 원래 팀: 실제 기록 (없으면 게임 시작일)
    else { const c = $.Contract.st().contracts[p.id]; d = (c && c.signed) || $.Clock.today(); }   // 게임 중 옮김: 옮긴 날
    if ($.App.state.teamId) J[p.id] = { team: p.team, date: d };
    return d;
  },
  // 프랜차이즈 점수: 지금 팀에서 뛴 1년마다 +3, 최대 +15
  franchise(p: Player, date: any) {
    const j = this.joined(p), F = this.cfg.franchise;
    if (!j || p.level === 'cl' || p.level === 'academy') return 0;
    const yrs = Math.max(0, $.Fmt.daysBetween(j, date || $.Clock.today()) / 365);
    return Math.min(F.max, Math.round(yrs * F.perYear));
  },
  // 인지도: 기준·자동 값(asOf 날 합계)에서 그날의 프랜차이즈 점수를 뺀 값
  known(p: Player) {
    for (const src of [this.cfg.players, this.cfg.adjust, this.auto]) if (src[p.id] != null) {
      const j = this.join[p.id], F = this.cfg.franchise;
      const then = j && p.level !== 'cl' && p.level !== 'academy' ? Math.min(F.max, Math.round(Math.max(0, $.Fmt.daysBetween(j, F.asOf) / 365) * F.perYear)) : 0;
      return src[p.id] - then;
    }
    // 기준·자동 값이 없는 선수(새 유망주·2군 등): OVR로 하부 리그 수준까지만
    return Math.max(0, Math.min(30, Math.round(((p.ovr || 60) - 60) * .9)));
  },
  player(p: Player) {
    if (!p) return 0;
    const s = ($.App.state && $.App.state.fame) || {};
    if (s[p.id] != null) return s[p.id];
    const d = ($.App.state && $.App.state.fameP && $.App.state.fameP[p.id]) || 0;   // 게임 중 변화 (js/fame2.js)
    return Math.max(0, Math.min(100, d ? Math.round(this.known(p) + this.franchise(p) + d) : this.known(p) + this.franchise(p)));
  },
  title(p: Player) { return this.icon(p) ? '종목 스타' : this.TITLES.find(([n]: any) => this.player(p) >= n)[1]; },
  // 프로필 등에 붙이는 표기: "100 · 세계적인 선수 (프랜차이즈 +13)"
  // [평판, 한 팀에 오래 있었으면 그 햇수]
  label(p: Player) { const j = this.franchise(p) >= 9 && this.joined(p); return [`${this.player(p)} · ${this.title(p)}`, j ? `· ${Math.floor($.Fmt.daysBetween(j, $.Clock.today()) / 365) + 1}년째 한 팀` : '']; },

  // ---------- 연봉 ----------
  // 실력 연봉(억): OVR 99 = 20억, OVR 1당 약 10%, 최저 6천만 원
  //   1.1.0 새 커리어(econV2): OVR 80 위로는 1당 약 8.5% (80대와 90대 차이를 줄인다: 80 = 4억 · 85 = 6.1억 · 90 = 9.3억 · 99 = 20억 그대로),
  //     80 아래로는 1당 약 12% (후보 · 2군 연봉이 같이 뛰지 않게: 75 = 2.2억 · 70 = 1.2억)
  skillPay(ovr: number) {
    const S = this.cfg.salary, o = ovr || 60;
    if (!($.App.state && $.App.state.econV2)) return Math.max(S.floor, S.top * Math.exp(S.curve * (o - 99)));
    return Math.max(S.floor, S.top * Math.exp(.085 * (Math.max(80, o) - 99)) * Math.exp(.12 * (Math.min(80, o) - 80)));
  },
  // 평판 배수: 1 + 0.45 × (평판/100)^1.5 → 평판 100 = 1.45배, 종목 간판(평판 300) = 3.34배
  mult(p: Player) {
    const S = this.cfg.salary, r = this.icon(p) ? S.iconRep : this.player(p);
    return 1 + S.repA * Math.pow(Math.max(0, r) / 100, 1.5);
  },
  // 리그 개인 연봉 상한 (LPL 20억)
  cap(league: string) { return this.cfg.salary.cap[league] || Infinity; },
  pay(p: Player, league: string) { return Math.min(this.cap(league), this.skillPay(p.ovr) * this.mult(p)); },
  // 명문 할인: 팀 평판이 선수 평판보다 10 높을 때마다 요구 연봉 3% 할인, 최대 20%
  discount(t: Team, p: Player) { return Math.min(.2, Math.max(0, (this.team(t) - (this.icon(p) ? 100 : this.player(p))) / 10 * .03)); },
};

// ---------- js/rivalry.js ----------
export const Rivalry: Dict = {
  LIST: [
    { a: 't1', b: 'gen-g', name: '롤 클라시코', alt: '강남 더비', score: 5, desc: 'LCK 최고 인기 구단과 최강 구단의 맞대결입니다. 결승에서 몇 번이고 다시 만난 두 팀입니다.' },
    { a: 'karmine-corp', b: 'movistar-koi', name: '피레네 더비', alt: '프랑스 vs 스페인', score: 5, desc: '피레네 산맥을 사이에 둔 프랑스와 스페인의 맞대결입니다. 팬덤의 열기로는 LEC에서 가장 뜨거운 라이벌입니다.' },
    { a: 'gen-g', b: 'dplus-kia', name: '북벌전', score: 4, desc: '정상을 지키려는 팀과 다시 올라서려는 팀의 맞대결입니다. 만날 때마다 시즌 흐름이 바뀝니다.' },
    { a: 't1', b: 'kt-rolster', name: '통신사 대전', score: 3.5, desc: '국내 두 통신사 구단의 오랜 맞대결입니다. LCK 역사와 함께해 온 라이벌입니다.' },
  ],
  of(a: string, b: string) { return this.LIST.find((r: any) => (r.a === a && r.b === b) || (r.a === b && r.b === a)) || null; },
  forTeam(id: string) { return this.LIST.filter((r: any) => r.a === id || r.b === id); },
  other(r: any, id: string) { return r.a === id ? r.b : r.a; },
  // 우리 팀의 라이벌 구단 id 목록
  mine() { const id = $.App.state.teamId; return id ? this.forTeam(id).map((r: any) => this.other(r, id)) : []; },
  isRival(id: string) { return this.mine().includes(id); },
  // 별 다섯 칸: 꽉 찬 별 · 반 별(왼쪽만 칠한 별) · 빈 별
  stars(score: number) { const full = Math.floor(score), half = score - full >= .5; return '★'.repeat(full) + (half ? '<s>★</s>' : '') + '<i>' + '★'.repeat(5 - full - (half ? 1 : 0)) + '</i>'; },
  badge(r: any) { return r ? `<span class="rv-badge" title="${$.UI.esc(r.desc)}">⚔ ${$.UI.esc(r.name)} <b>${this.stars(r.score)}</b></span>` : ''; },
  // 경기 기준
  ofMatch(m: ScheduledMatch) { return m && m.t1 && m.t2 ? this.of(m.t1, m.t2) : null; },

  // 우리 라이벌전이 끝난 뒤: 팬 · 선수단 분위기 (점수만큼 크게)
  after(m: ScheduledMatch, series: any) {
    const my = $.App.state.teamId, r = this.ofMatch(m); if (!r || $.App.state.unemployed || (m.t1 !== my && m.t2 !== my)) return;
    const sc = $.Season.seriesScore(series), o = m.t1 === my ? m.t2 : m.t1, won = (sc[my] || 0) > (sc[o] || 0), k = r.score / 5;
    $.World.apply(won ? { fans: Math.round(3 * k + 1), moraleAll: r.score >= 4 ? 1 : 0 } : { fans: -Math.round(3 * k + 1), moraleAll: r.score >= 4.5 ? -1 : 0 }, { why: `${r.name} ${won ? '승리' : '패배'}` });
    const H = ($.App.state.rivalLog ||= {}), key = [r.a, r.b].join('|'), h = (H[key] ||= { w: 0, l: 0 }); won ? h.w++ : h.l++;
  },
  // 이 커리어에서의 맞대결 전적 (우리 기준)
  record(r: any) { const h = ($.App.state.rivalLog || {})[[r.a, r.b].join('|')]; return h || { w: 0, l: 0 }; },
};

// ---------- js/relations.js ----------
export const Relations: Dict = {
  ago(d: string) { const n = $.Fmt.daysBetween(d, $.Clock.today()); return n <= 0 ? '오늘' : n < 30 ? `${n}일 전` : d.slice(5).replace('-', '.'); },
  data() {
    const team = $.Roster.team(), players = team.players.filter((p) => p.role !== 'COACH').sort((a: any, b: any) => (a.sub - b.sub) || $.G.ROLES.indexOf(a.role) - $.G.ROLES.indexOf(b.role));
    const line = $.Draft.lineup(team).filter(Boolean), home = $.Cond.LEAGUE_LANG[team.league], rel = (p: Player) => $.Rel.of(p.id);
    return { team, players, line, chem: $.Cond.chem(line), comm: $.Cond.comm(team, line), average: players.length ? Math.round(players.reduce((s: number, p) => s + rel(p), 0) / players.length) : 0,
      warm: players.filter((p) => rel(p) >= 80).length, low: players.filter((p) => rel(p) < 40).length, cold: players.filter((p) => rel(p) < 35),
      foreign: line.filter((p: Player) => $.Cond.langOf(p.nation) !== home).map((p: any) => { const j = Fame.joined(p); return { p, years: j ? $.Fmt.daysBetween(j, $.Clock.today()) / 365 : 0 }; }) };
  },
  // 화면: ui/react/screens/roster/Relations.tsx
  async render(el: HTMLElement) { await Promise.all([$.Portal.ready, $.Mastery.load()]); showRelations(el, this.data()); },
};

// js/fame.js 자리
export function install1() {

}
// js/rivalry.js 자리
export function install2() {

}
// js/relations.js 자리
export function install3() {
$.Views['roster-relations'] = (el: HTMLElement) => Relations.render(el);
}
