// 시계 · 밴픽(진행 · 화면) · 뉴스 · 하루 진행 · 대회 결과 · 라커룸 (3.0.0 7단계): 옛 js/clock.js + draft.js + news.js + engine.js + results.js + locker.js
//   하루 진행(World · Engine · Proc · Events)과 받은 편지함(Inbox). 뒤 파일 · 옮긴 모듈이 감싸는 것은 그쪽 install에 (2차에서 정리). 화면(Views · render)은 10단계
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { Team, Player, Message, ScheduledMatch, LeagueEvent, MatchResult } from '../types/game';
import type { DraftState } from '../draft/types';
import type { Game, MatchPlayer } from '../engine/types';
import { realPatches, realVer } from '../legacy/patchnotes';
import * as Res from '../rules/residency';
import { openReport, showMessages, showNews, showResults } from '../ui/react';
import type { Dict } from '../engine/types';
import { install as installDraft } from '../draft';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['$', '$$', 'App', 'Attributes', 'AwardPost', 'Career', 'Champions', 'Coach', 'Community', 'Fin', 'Contract', 'CupDraft', 'Data', 'Faces', 'Fantasy', 'Fmt', 'G', 'Icons', 'Links', 'Live', 'Manager', 'Mastery', 'Match', 'MatchLock', 'Meta2', 'Music', 'Nav', 'Patch', 'Player', 'Portal', 'Register', 'Rel', 'Results', 'Rivalry', 'Roster', 'Router', 'SaveSystem', 'Schedule', 'Scrim', 'Season', 'Sim', 'SoloQ', 'Squad', 'Stats', 'Store', 'Traits', 'Transfer', 'Tutorial', 'UI', 'Views'] as const;
export function link(env: Env) { $ = env; }

// ---------- js/clock.js ----------
export const Clock: Dict = {
  START: '2026-11-16', // 커리어 시작일: 2026 월즈 결승(11월 15일 한국 시간 새벽) 다음 날 = 스토브리그 첫날
  today() { return (typeof $.App !== 'undefined' && $.App.state && $.App.state.date) || this.START; },
  year(this: any, d: string = this.today()) { return +d.slice(0, 4); },
  // 계속 버튼(Engine.continue)이 하루씩 넘긴다
  set(ymd: string) { $.App.state.date = ymd; },
};

// ---------- js/draft.js ----------
export const Style: Dict = {
};

// ---------- js/draft.js ----------
export const Draft: Dict = {
  // 밴픽 타이머: 30 · 60 · 90초 · 끄기 (베타 건의: 30초는 고민하기에 짧다). 고른 값은 다음 밴픽에도
  TIMES: [30, 60, 90, 0],
  TIME: (() => { try { const v = localStorage.getItem('lm27.drtime'); return v == null ? 30 : +v || 30; } catch (e: any) { return 30; } })(),
  roleF: 'ALL', q: '', sel: null, selRole: null, timerOn: (() => { try { return localStorage.getItem('lm27.drtime') !== '0'; } catch (e: any) { return true; } })(), left: 30, _tick: null, _ai: null,

  st() { return $.App.state.draft || null; },

  // ---------- 코치 ----------
  // 밴픽 역량: 스태프 중 밴픽 능력치가 가장 높은 코치가 밴픽을 맡는다 (헤드 코치는 ×1.15 — js/coaches.js). 세트 상황(특성)은 coachR
  coach(t: Team) { const c = $.Coach.team(t), p = c.by.draft; return p ? { name: p.name, r: c.draft, p } : { name: '코치 없음', r: 6, p: null }; },
  grade(r: number) { return r >= 17 ? '최상급' : r >= 13 ? '우수' : r >= 9 ? '보통' : r >= 5 ? '미흡' : '부족'; },
  // ---------- 프로 밴픽 학습 모델 (data/draft-model.json, tools/draft-learn.py) ----------
  // 2023~2026 4대 리그·국제대회 밴픽을 "그 순간의 판단 기준"으로 학습한 페이즈별 가중치. 챔피언 이름은 학습에 쓰지 않아 메타가 바뀌어도 같은 논리로 고른다.
  M: null,

  // ---------- 진행 ----------
  start(o: any) {
    const my = $.Roster.team(), opp = this.team(o.opp);
    const prev = this.st(), series = o.continueSeries && prev && prev.series ? prev.series : { key: o.key || (o.scrim ? 'scrim:' + o.scrim : 'practice:' + Clock.today() + ':' + opp.id), bo: o.bo || 1, games: [], ...(o.fixed ? { fixed: o.fixed } : {}) };
    const us = o.side || 'B', scrim = o.scrim || (o.continueSeries && prev && prev.scrim) || null;
    $.App.state.draft = this.make({ series, teams: us === 'B' ? { B: my.id, R: opp.id } : { B: opp.id, R: my.id }, us, mode: o.mode, official: !!o.key });
    if (scrim) $.App.state.draft!.scrim = scrim;
    this.sel = null; this.selRole = null; this.left = this.TIME;
    if (typeof $.Music !== 'undefined') $.Music.decider($.App.state.draft);   // Bo5 5세트: 입장 음악
  },
  // 우리가 공식전에 쓴 팀 전술 (감독 프로필의 즐겨 쓰는 전술)
  useTac(S: DraftState) { if (!S.official || !S.us) return; const t = (S.tactics[S.us] || {}).team; if (t) { const u = ($.App.state.tacUse ||= {}); u[t] = (u[t] || 0) + 1; } },
  ourTurn(S: DraftState) { return !S.done && this.ORDER[S.step][0] === S.us && S.mode === 'direct'; },
  confirm(S: DraftState) {
    const T = S.tactics[S.us!];
    if ($.G.ROLES.some((r) => !T.roles[r])) { $.UI.toast('다섯 포지션 전술을 모두 골라 주세요'); return false; }
    T.ins = this.insOf(T);
    S.phase = 'ready';
    S.series.games.push({ game: S.game, teams: S.teams, bans: S.bans, picks: S.picks, tactics: S.tactics });
    ($.App.state.plans ||= {})[S.series.key] = { series: S.series, date: Clock.today() };
    return true;
  },

  // 경기날: 이 경기의 밴픽이 진행 중이면 이어서, 아니면 준비 화면으로
  // 주전이 비어 있는 포지션 (공식전은 5포지션이 다 차야 치른다)
  missing(t: Team = $.Roster.team()) { return $.G.ROLES.filter((r, i) => !this.lineup(t)[i]); },
  // 비거주 선수(용병) 규정: 우리 선발이 넘긴 수 (0 = 문제없음)
  overImports(t: Team = $.Roster.team()) { return t ? Res.over($.App.state, this.lineup(t), t.league) : 0; },
  matchDay() {
    const m = $.Season.today(); if (!m) return;
    let miss = this.missing();
    // 주전이 비었으면 그 포지션 2군 선수 중 가장 나은 선수를 1군으로 올린다 (못 채워서 진행이 막히지 않게). 국제대회 등록 명단 기간에는 명단을 바꿀 수 없으니 그대로
    const my = $.Roster.team(), up: any[] = [];
    if (miss.length && !(typeof $.Register !== 'undefined' && $.Register.forTeam(my))) {
      miss.forEach((r: any) => { const p = (my.cl || []).filter((x) => x.role === r).sort((a, b) => (b.ca || b.ovr || 0) - (a.ca || a.ovr || 0))[0]; if (p && $.Squad.move(p.id, 'first')) up.push(p); });
      if (up.length) {
        Inbox.push({ from: { name: '코칭스태프', role: 'coach' }, subject: `${up.map((p: any) => p.name).join(' · ')} 1군 콜업 (공석)`, priority: 'todo', link: 'roster-first-team', body: `오늘 경기에 나갈 ${up.map((p: any) => $.G.ROLE_KO[p.role]).join('·')} 주전이 없어 2군에서 ${up.map((p: any) => p.name).join(' · ')} 선수를 1군으로 올렸습니다. 로스터에서 바꿀 수 있습니다.` });
        miss = this.missing();
      }
    }
    if (miss.length) {
      const txt = miss.map((r: any) => $.G.ROLE_KO[r]).join('·');
      $.UI.toast(`${txt} 주전이 없어 경기에 나갈 수 없습니다. 1군 로스터를 채워 주세요.`, 5000);
      if (Engine.once('miss:' + m.id + ':' + miss.join())) Inbox.push({ from: { name: '코칭스태프', role: 'coach' }, subject: `오늘 경기 출전 불가 — ${txt} 공석`, priority: 'urgent', link: 'roster-first-team', body: `오늘 경기에 나갈 ${txt} 선수가 1군에 없습니다.

2군에서 올리거나 FA를 영입해 5포지션을 채워야 경기를 치를 수 있습니다.` });
      $.Router.go('roster-first-team'); return;
    }
    if (this.overImports()) {
      const t = $.Roster.team(), max = Res.maxOf(t.league), who = this.lineup(t).filter((p: any) => Res.isImport(p, t.league)).map((p: any) => p.name).join(' · ');
      $.UI.toast(`비거주 선수(용병)는 선발에 ${max}명까지입니다 (${who}). 거주 선수로 주전을 바꿔 주세요.`, 5000);
      if (Engine.once('imp:' + m.id)) Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `오늘 경기 출전 불가 — 비거주 선수 ${max}명 초과`, priority: 'urgent', link: 'roster-first-team', body: `${t.league} 규정상 선발 5명 중 3명 이상은 거주 선수여야 합니다. 지금 선발에는 비거주 선수가 ${max + this.overImports()}명 있습니다 (${who}).\n\n선수단에서 한 자리를 거주 선수로 바꾸거나, 2군에서 올리거나 FA를 영입해 주세요.` });
      $.Router.go('roster-first-team'); return;
    }
    const S = this.st(); if (S && S.series && S.series.key !== m.id) $.App.state.draft = null;
    // 준비 화면 없이 바로 밴픽으로 (1세트는 일정의 앞 팀이 블루)
    if (!this.st()) { const my = $.Roster.team(); this.start({ opp: m.t1 === my.id ? m.t2 : m.t1, side: m.t1 === my.id ? 'B' : 'R', mode: 'direct', bo: m.bo, key: m.id }); }
    $.Router.go('match-draft');
  },

  // ---------- 화면 ----------
  async render(el: HTMLElement) {
    el.innerHTML = '<div class="placeholder-view"><p>밴픽 준비 중…</p></div>';
    await Promise.all([$.Portal.ready, $.Mastery.load(), $.Champions.load(), $.Results.load(), $.Stats.load()]);
    this.el = el; clearInterval(this._tick); clearTimeout(this._ai);
    const S = this.st();
    // 오늘 경기가 있으면 준비 화면 대신 그 경기 밴픽으로 (경기로 버튼과 같은 흐름)
    if (!S && $.Season.today() && !this.missing().length) return this.matchDay();
    if (!S) return $.Router.go('portal-overview');   // 진행 중인 밴픽이 없으면 (예전 '밴픽 준비' 화면은 없앴다)
    // 세트가 끝나고 라커룸 회의가 남아 있으면 그쪽으로
    if ($.App.state.locker && $.App.state.locker.key === S.series.key) return $.Router.go('match-locker');
    if (S.phase === 'draft') return this.board(el, S);
    return this.tacticsView(el, S);
  },

  reboard(el: any, S: any) { const t = this._tick, a = this._ai, left = this.left; this._noDrive = true; this.board(el, S); this._noDrive = false; this._tick = t; this._ai = a; this.left = left; const tm = $.$('.dr-timer', el); if (tm && this.timerOn) tm.textContent = left; },
  // 다음 차례: 상대(또는 위임한 우리 코치)는 잠깐 고민하는 척하고 고른다. 우리 차례면 타이머
  drive(el: HTMLElement, S: DraftState) {
    if (this._noDrive) return;
    clearInterval(this._tick); clearTimeout(this._ai);
    if (S.done) return;
    if (!this.ourTurn(S)) { this._ai = setTimeout(() => { if (this.st() !== S || !document.body.contains(el)) return; this.aiAct(S); this.next(el, S); }, S.mode === 'delegate' ? 700 : 1100); return; }
    if (!this.timerOn) return;
    this._tick = setInterval(() => {
      if (this.st() !== S || !document.body.contains(el)) { clearInterval(this._tick); return; }
      if (typeof $.Tutorial !== 'undefined' && $.Tutorial.box) return;   // 코치 안내를 읽는 동안은 시간이 안 간다
      this.left--; const tm = $.$('.dr-timer', el); if (tm) tm.textContent = this.left;
      if (this.left <= 0) { clearInterval(this._tick); const top = this.suggest(S, S.us, 1)[0]; this.act(S, this.sel || top.c, this.sel ? this.selRole : top.role); $.UI.toast('시간 초과: 선택된 챔피언(없으면 코치 1순위)으로 확정했습니다'); this.next(el, S); }
    }, 1000);
  },
  next(el: any, S: any) { if (S.done) this.tacticsView(el, S); else this.board(el, S); },
};

// ---------- js/news.js ----------
export const News: Dict = {
  today() { return Clock.today(); },
  cat: 'all',
  CATS: { all: '전체', transfer: '이적시장', league: '리그', soloq: '솔랭', team: '우리 팀', patch: '패치' },

  async items() {
    await Promise.all([$.Portal.ready, $.Mastery.load(), $.Results.load(), $.Champions.load()]);
    const t = $.Roster.team(), today = this.today(), d = (n: number) => $.Store.addDays(today, -n);
    const out: any[] = [];
    // 진행 중인 국제대회 (실제)
    try {
    $.Schedule.events.filter((e) => e.past && e.end >= today).forEach((e) => out.push({
      cat: 'league', date: today, title: `${e.label}, ${$.Fmt.dayLabel(e.end)} 결승`, body: `${$.Sim.josa(e.label, '이', '가')} 막바지에 접어들었습니다. 결승이 끝나면 다음 날부터 스토브리그가 시작됩니다.`, link: '#portal-calendar',
    }));
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // FA 시장: 개장 2주 전에 예고, 개장일에 개장 기사 (날짜 고정)
    try {
    const stove = $.Schedule.events.find((e) => e.kind === 'stove' && e.end >= today && $.Store.addDays(e.start, -14) <= today);
    if (stove && today < stove.start) out.push({ cat: 'transfer', date: $.Store.addDays(stove.start, -14), title: `FA 시장 ${$.Fmt.dayLabel(stove.start)} 개장 예정`, body: `각 구단의 재계약 협상 마감이 다가오고 있습니다. 계약이 끝나는 선수들은 ${$.Fmt.dayLabel(stove.start)}부터 자유롭게 협상할 수 있습니다.`, link: '#recruit-fa' });
    else if (stove) out.push({ cat: 'transfer', date: stove.start, title: `FA 시장 개장 — ${$.Fmt.dayLabel(stove.end)}까지`, body: `스토브리그가 시작됐습니다. 계약이 끝난 선수들은 이제 어느 팀과도 협상할 수 있습니다. FA 시장은 ${$.Fmt.dayLabel(stove.end)}까지 열립니다.`, link: '#recruit-fa' });
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 이적설: 계약 만료 10~30일 전(선수마다 고정)에 한 번 나온다. 이미 끝난 계약·무소속은 빼고
    try {
    const rumorDay = (p: Player) => $.Store.addDays(p.contractEnd!, -(10 + Math.floor($.G.rand(p.id + p.contractEnd, 'rd') * 21)));
    $.App.db.teams.flatMap((x) => x.players.map((p: Player) => ({ p, t: x }))).filter(({ p, t: x }) => x.id !== t.id && !p.free && p.contractEnd && p.contractEnd > today && rumorDay(p) <= today)
      .sort((a, b) => $.Player.value(b.p, b.t) - $.Player.value(a.p, a.t)).slice(0, 6).forEach(({ p, t: x }) => {
        const near = $.App.db.teams.filter((y) => y.id !== x.id && !(typeof $.Fantasy !== 'undefined' && $.Fantasy.on() && y.id === $.App.state.teamId) && (y.rep || 2) >= (x.rep || 2) - 1);
        const home = near.filter((y) => y.league === x.league), pool = home.length && $.G.rand(p.id, 'rumorLg') < .8 ? home : near;   // 대개 같은 리그 (예전에는 목록 앞 6팀에서만 골라 늘 같은 LCK 팀 이름만 나왔다)
        const to = pool[Math.floor($.G.rand(p.id + p.contractEnd, 'rumor') * pool.length)] || $.App.db.teams[0];
        out.push({ cat: 'transfer', date: rumorDay(p), title: `[이적설] ${p.name}, ${$.Sim.josa(x.short, '과', '와')} 계약 만료 앞두고 ${to!.short} 관심설`, body: `${x.name}의 ${$.G.ROLE_KO[p.role]} ${p.name}(${p.age}세)의 계약이 ${p.contractEnd!.replace(/-/g, '.')}에 끝납니다. 업계에서는 ${$.Sim.josa(to!.name, '이', '가')} 영입을 검토하고 있다는 이야기가 나옵니다.`, pid: p.id, link: '#recruit-fa' });
      });
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 이적시장 오피셜 (다른 구단 AI 결과, 최근 30일)
    try {
    ($.App.state.market?.news || []).filter((n) => n.date >= d(30) && n.date <= today).forEach((n) => {
      const cat = /^\[(패치|패치 예고|메타)\]/.test(n.title) ? 'patch' : /^\[(결과|우승|이슈|이변|연승|연패|프리뷰|결승 프리뷰|개막|파워랭킹|주간 결산|최종 순위|국제|올프로|LCK 어워드|파이널 MVP|LPL|LCK컵|아시안게임|LCS Lock-In[^\]]*|[^\]]*스위스[^\]]*)\]/.test(n.title) ? 'league' : 'transfer';
      out.push({ cat, date: n.date, title: n.title, body: n.body, pid: n.pid, aw: n.aw, link: { patch: '#match-meta', league: '#match-results', transfer: '#recruit-fa' }[cat] });
    });
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 일정 발표 예정
    try {
    const rel = $.Schedule.nextRelease(t.league);
    if (rel && $.Store.addDays(rel.pub, -21) <= today) out.push({ cat: 'league', date: $.Store.addDays(rel.pub, -21), title: `${rel.label} 대진 ${$.Fmt.dayLabel(rel.pub)}경 발표 예정`, body: `${$.Sim.josa(rel.label, '은', '는')} ${$.Fmt.dayLabel(rel.start)} 개막합니다. 대진과 경기 일정은 개막 약 ${rel.lead}일 전에 공개될 예정입니다.`, link: '#portal-fixtures' });
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 솔랭 1위
    try {
    const sq = ($.SoloQ.cache || $.SoloQ.build()).ladder[0];
    if (sq) out.push({ cat: 'soloq', date: today, title: `${$.SoloQ.SERVER[t.league]} 서버 솔랭 1위는 '${sq.name}'`, body: `${sq.type === 'pro' ? `${sq.team.name}의 ${sq.name}` : `${$.SoloQ.TYPES[sq.type][0]} '${sq.name}'`}${$.Sim.josa(sq.name, '이', '가').slice(sq.name.length)} ${sq.lpNow.toLocaleString()} LP로 1위를 지키고 있습니다. 승률 ${$.SoloQ.wr(sq)}%.${sq.prodigy ? ' 프로팀 스카우트들의 관심도 쏠리고 있습니다.' : ''}`, link: '#training-soloq', pid: sq.player && sq.player.id });
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 시그니처 조명
    try {
    const sigs = Object.entries($.Mastery.pools).flatMap(([pid, l]: any) => l.filter((e: any) => e.sig).map((e: any) => ({ pid, e })));
    const pick = sigs[Math.floor($.G.rand(today, 'sig') * sigs.length)];
    if (pick) { const hit = $.Player.find(pick.pid), c = $.Champions.byId[pick.e.c]; if (hit && c && pick.e.g >= 5) out.push({ cat: 'league', date: today, title: `[분석] ${hit.p.name}의 ${c.name}, 공식 경기 ${pick.e.g}판 승률 ${$.Mastery.wr(pick.e)}%`, body: `${hit.t.name} ${hit.p.name}의 시그니처 챔피언 ${c.name}. 상대 팀들은 밴픽에서 이 챔피언을 먼저 의식할 수밖에 없습니다.`, pid: hit.p.id, link: '#match-meta' }); }
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 패치
    try {
    const pv = realPatches(Clock.today()) ? realVer(Clock.START) : $.Champions.meta.patch;
    out.push({ cat: 'patch', date: Clock.START, title: `패치 ${pv} 적용`, body: `새 시즌을 앞두고 패치 ${$.Sim.josa(pv, '이', '가')} 적용됐습니다. 프로 경기 픽 순위는 메타·패치 노트에서 확인할 수 있습니다.`, link: '#match-meta' });
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 우리 팀
    try {
    const exp = t.players.filter((p) => !p.free && p.contractEnd && p.contractEnd > today && $.Player.days(p)! <= 30);
    if (exp.length) out.push({ cat: 'team', date: $.Store.addDays(exp.map((p) => p.contractEnd).sort()[0]!, -30), title: `${t.short}, ${exp.map((p) => p.name).join('·')} 재계약 여부 주목`, body: `${t.name}의 ${exp.length}명이 곧 계약 만료를 맞습니다. 팬들의 시선이 재계약 협상에 쏠리고 있습니다.`, link: '#roster-contracts' });
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 감독 부임 기사 (커리어 시작일 · 팀을 옮긴 날)
    try {
    const mg = $.App.state.manager; if (mg) { const since = (($.App.state.jobs || []).at(-1) || {}).until || (mg.createdAt || Clock.START).slice(0, 10); out.push({ cat: 'team', date: since, hire: true, title: `[오피셜] ${t.name}, 신임 감독 ${mg.displayName || mg.name} 선임`, body: `${$.Sim.josa(t.name, '이', '가')} ${mg.displayName || mg.name} 감독과 계약했습니다. ${(({ 'ex-pro': '프로게이머', coach: '코치', analyst: '분석관', caster: '해설·방송인', amateur: '아마추어' }) as Dict)[mg.background.type] || '지도자'} 출신으로, 팬들의 관심이 쏠리고 있습니다.` }); }
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 최근 30일 기사만 (날짜가 고정된 기사는 시간이 지나면 자연히 내려간다)
    return out.filter((x: any) => x.date <= today && x.date >= d(30)).sort((a: any, b: any) => b.date.localeCompare(a.date));
  },

  shown: 40,
  ncm(x: any) { try { return $.Community.count(x.hire ? $.Community.hire() : $.Community.comments(x)); } catch (e: any) { console.warn('[news] 댓글', e); return 0; } },
  open: null,          // 열어 둔 기사 (날짜|제목)
  key(x: any) { return x.date + '|' + x.title; },
  OUTLETS: ['협곡일보', 'e스포츠 투데이', '리그 위클리', '게임 데일리', '소환사 신문'],
  REPORTERS: ['김하늘', '이도윤', '박서연', '최민재', '정유나', '한지호', '오세린', '강태민'],
  // 카드 · 기사 그림에 쓸 자료: 선수 사진 · 팀 (둘 다 없으면 화면이 분류 글자를 보여 준다)
  visual(x: any) {
    const F = $.Community.find(x), hit = x.pid && $.Player.find(x.pid);
    return { photo: (hit && hit.p.photo) || null, team: (hit && hit.t && hit.t.id !== 'free' ? hit.t : null) || F.teams[0] || null };
  },
  // 기사 본문: 리드 문단 + 종류별 배경 문단 + 핵심 정보
  article(x: any) {
    const k = $.Community.kind(x), F = $.Community.find(x), paras = [x.body || ''], facts: any[] = [];
    const p = F.p, t1 = F.teams[0], t2 = F.teams[1];
    const rank = (t: any) => { if (!t) return null; const cur = $.Results.current(t.league), rows = $.Results.officialTable(t.league, cur.ids), i = rows.findIndex((r: any) => r.t.id === t.id); return i >= 0 ? { n: i + 1, name: cur.name, r: rows[i] } : null; };
    const rv = t1 && t2 ? $.Rivalry.of(t1.id, t2.id) : null;
    if (k === 'win' && t1 && t2) {
      const a = rank(t1), b = rank(t2);
      if (a && b) paras.push(`현재 ${a.name} 순위는 ${t1.short} ${a.n}위(${a.r.w}승 ${a.r.l}패), ${t2.short} ${b.n}위(${b.r.w}승 ${b.r.l}패)입니다.`);
      const h = $.Results.h2h(t1.id, t2.id); if (h.length) { const w = h.filter((m: any) => $.Results.won(m, t1.id)).length; paras.push(`${String(Clock.START).slice(0, 4)}년 이후 두 팀의 상대 전적은 ${t1.short} 기준 ${w}승 ${h.length - w}패입니다.`); }
    }
    if (rv) paras.push(`두 팀의 맞대결은 '${rv.name}'${rv.alt ? `(${rv.alt})` : ''}${$.Sim.josa(rv.alt || rv.name, '으로', '로').slice((rv.alt || rv.name).length)} 불립니다. ${rv.desc}`);
    if (k === 'title' && t1) { const n = Object.values($.App.state.champs || {}).filter((id) => id === t1.id).length; paras.push(`${$.Sim.josa(t1.short, '은', '는')} ${String(Clock.START).slice(0, 4)}년 이후 ${n === 1 ? '첫' : `${n}번째`} 우승을 차지했습니다.${$.Rivalry.forTeam(t1.id).length ? ` 라이벌 ${$.Rivalry.forTeam(t1.id).map((r: any) => $.Schedule.team($.Rivalry.other(r, t1.id))!.short).join('·')} 팬들의 속은 쓰릴 듯합니다.` : ''}`); }
    if (p && ['sign', 'fa', 'rumor', 'trade', 'rest', 'release', 'soloq', 'analysis'].includes(k)) {
      facts.push(['선수', `${p.name}${p.nativeName || p.realName ? ` (${p.nativeName || p.realName})` : ''}`], ['포지션', $.G.ROLE_KO[p.role] || '-'], ['나이', p.age ? p.age + '세' : '-'], ['국적', $.G.nationName(p.nation)], ['오버롤', p.ovr || '-']);
      if (F.pt && F.pt.id !== 'free') facts.push(['현 소속', F.pt.name]);
      if (p.contractEnd) facts.push(['계약 만료', p.contractEnd.replace(/-/g, '.')]);
      const sig = ($.Mastery.signatures ? $.Mastery.signatures(p.id) : []).map((e: any) => ($.Champions.byId[e.c] || {}).name).filter(Boolean);
      if (sig.length) facts.push(['시그니처', sig.join(', ')]);
      if ((k === 'sign' && $.Community.signKind(x) === 'join') || k === 'trade') paras.push(`${p.name}의 합류로 ${(F.teams.find((y: any) => y.id === (F.pt || {}).id) || t1 || { short: '새 팀' }).short}의 ${$.G.ROLE_KO[p.role] || ''} 자리는 한층 두터워졌습니다. 시즌이 시작되면 주전 경쟁 결과를 지켜볼 만합니다.`);
      if (k === 'rumor') paras.push('구단은 아직 공식 입장을 내지 않았습니다. 이적 시장에서는 이런 이야기가 오피셜로 이어지는 경우도, 소문으로 끝나는 경우도 많습니다.');
    }
    if (k === 'patch') { const list = (x.body || '').split(/ \/ |적용됐습니다\. /).slice(1).filter(Boolean); if (list.length) { paras.length = 1; paras[0] = (x.body || '').split('적용됐습니다.')[0] + '적용됐습니다. 바뀐 챔피언은 아래와 같습니다.'; facts.push(...list.map((l: any) => { const m = l.match(/^(.+?) ([▲▼]) (.+)$/); return m ? [m[1], m[3], m[2] === '▲' ? 'up' : 'dn'] : ['', $.UI.esc(l)]; })); } }
    const seed = this.key(x), by = `${$.Community.pick(seed, 'o', this.OUTLETS)} ${$.Community.pick(seed, 'r', this.REPORTERS)} 기자`;
    return { paras: paras.filter(Boolean), facts, by, teams: F.teams.slice(0, 2), p, rv };
  },
  // 기사 하나가 깨져도(지난 선수 · 없어진 챔피언 등) 뉴스 화면 전체가 빈 화면이 되지 않게: 깨진 기사만 빼고 그린다
  async render(el: HTMLElement) {
    try { await this.render0(el); } catch (e: any) {
      console.error('[news]', e);
      // 열어 둔 기사 하나가 깨진 경우: 그 기사만 닫고 목록으로 (예전에는 open이 남아 뉴스 화면이 계속 오류였다)
      if (this.open) { this.open = null; try { await this.render0(el); $.UI.toast('이 기사를 열지 못했습니다. 다른 기사는 그대로 볼 수 있습니다', 3500); return; } catch (e2: any) { e = e2; console.error('[news] 목록', e2); } }
      el.innerHTML = `<div class="cr-page">${$.Career.head('뉴스', 'e스포츠 소식')}<div class="card"><p>뉴스를 불러오지 못했습니다. 디스코드에 이 문구와 함께 제보해 주세요.</p><small class="muted">${$.UI.esc(String(e && e.message || e))}</small></div></div>`;
    }
  },
  async render0(el: HTMLElement) {
    const items = (await this.items()).filter((x: any) => { try { this.visual(x); return true; } catch (e: any) { console.warn('[news] 기사 제외', x && x.title, e); return false; } });
    showNews(el, this, items);
  },

  async messages(el: HTMLElement) {
    await $.Portal.ready;
    showMessages(el, $.Portal);
  },
};

// ---------- js/engine.js ----------
export const Inbox: Dict = {
  list() { return ($.App.state.inbox ||= []); },
  find(id: string) { return this.list().find((m: Message) => m.id === id); },

  // msg: { from:{name,role}, subject, body, priority('normal'|'todo'|'urgent'), choices?, link?, required?, stop? }
  push(msg: any) {
    $.App.state.msgSeq = ($.App.state.msgSeq || 0) + 1;
    const m: Dict = {
      id: 'g' + $.App.state.msgSeq, date: Clock.today(), time: msg.time || Engine.clockTime(),
      priority: 'normal', read: false, isNew: true, ...msg,
    };
    // 같은 날 메시지는 시각 순서대로 (목록은 최신이 위)
    const L = this.list(), key = (x: any) => (x.date || '') + ' ' + (x.time || ''), i = L.findIndex((x: Message) => key(x) <= key(m));
    i < 0 ? L.push(m) : L.splice(i, 0, m);
    Engine.today.push(m);
    return m;
  },

  // 답이 필요한(선택지가 있고 아직 안 고른) 메시지
  pending() { return this.list().filter((m: Message) => m.choices && m.answered == null && !m.expired); },
  blocking() { return this.pending().filter((m: Message) => m.required); },

  // 우리 선수가 보낸 메시지인데 그 선수가 이미 팀을 떠났다 (이적 · 방출 · 은퇴): 답할 수 없는 지난 메시지로
  gone(m: Message) {
    if (!m.choices || m.answered != null || m.expired || !m.from || m.from.role !== 'player' || !m.ctx || !m.ctx.pid) return false;
    const h = $.Player.find(m.ctx.pid), my = $.App.state.teamId;
    if (h && h.t.id === my && !h.p.free) return false;
    m.expired = true; m.done = true; m.gone = true; return true;
  },
  answer(id: string, i: number) {
    const m = this.find(id);
    if (!m || m.answered != null || m.expired) return;
    if (this.gone(m)) return;
    const c = m.choices[i];
    let out = c;
    // 결과가 확률로 갈리는 선택지: odds = 숫자 또는 관계 수치 이름(board 등, 0~100 → 확률)
    if (c.outcomes) {
      const p = typeof c.odds === 'number' ? c.odds : World.rel()[c.odds] / 100;
      out = $.G.rand($.App.state.seed + m.id, 'odds') < p ? c.outcomes[0] : c.outcomes[1];
    }
    if (typeof $.Rel !== 'undefined') $.Rel.why = m.subject;            // 관계 기록에 남길 이유
    const fx = World.apply(out.fx || {}, m.ctx || {});
    if (out.act) Engine.ACTS[out.act](m, out.arg);
    if (typeof $.Rel !== 'undefined') $.Rel.why = null;
    m.answered = i;
    m.done = true;
    m.reply = Events.fill(out.reply || '', m.ctx || {});
    m.fxText = fx;
  },
};

// ---------- js/engine.js ----------
export const World: Dict = {
  KEYS: { board: '이사회 신뢰', squad: '선수단 신뢰', fans: '팬 지지', media: '미디어 관계' },

  // 처음에는 감독 배경·평판으로 정한 값에서 출발
  rel() {
    if (!$.App.state.rel) {
      const base = $.Career.baseRelations($.App.state.manager);
      $.App.state.rel = Object.fromEntries(Object.keys(this.KEYS).map((k: any, i: any) => [k, base[i][1]]));
    }
    return $.App.state.rel;
  },
  morale() { return ($.App.state.morale ||= {}); },
  // 감독 평판 변화 기록 (커리어 › 감독 › 평판의 '평판 기록'에 보인다)
  repLog(label: string, v: number) { const L = ($.App.state.repLog ||= []); L.push([Clock.today(), String(label).slice(0, 60), v]); if (L.length > 200) L.splice(0, L.length - 200); },
  ledger() { return ($.App.state.ledger ||= []); },

  // fx: { board, squad, fans, media, rep, money, morale(대상 선수), moraleAll } → 바뀐 내용 문구
  apply(fx: any, ctx: any) {
    const out: any[] = [], r = this.rel(), clamp = (v: number) => Math.max(0, Math.min(100, v));
    Object.entries(fx).forEach(([k, v]: any) => {
      if (!v) return;
      const sign = v > 0 ? '+' : '';
      if (k in this.KEYS) { r[k] = clamp(r[k] + v); out.push(`${this.KEYS[k]} ${sign}${v}`); }
      else if (k === 'rep' && $.App.state.manager) { $.App.state.manager.reputation = clamp($.App.state.manager.reputation + v); World.repLog(ctx.rep || (typeof $.Rel !== 'undefined' && $.Rel.why) || (ctx.ledger || '').replace(/ 상금$/, '') || '기타', v); out.push(`감독 평판 ${sign}${v}`); }
      else if (k === 'money') { this.ledger().push({ date: Clock.today(), label: ctx.ledger || '기타', amount: v }); out.push(`구단 수입 ${sign}${$.Player.money(v / 1e8)} 원`); }
      else if (k === 'morale' && ctx.pid) { const m = this.morale(); m[ctx.pid] = (m[ctx.pid] || 0) + v * $.Coach.moraleMul($.Roster.team(), v);   /* 선수 관리 · 정신적 지주 */ out.push(`${ctx.player} 사기 ${sign}${v}`); }
      else if (k === 'moraleAll') { const m = this.morale(), f = $.Coach.moraleMul($.Roster.team(), v); $.Roster.team().players.forEach((p) => m[p.id] = (m[p.id] || 0) + v * f); out.push(`선수단 사기 ${sign}${v}`); }
    });
    return out.join(' · ');
  },
};

// ---------- js/engine.js ----------
export const Engine: Dict = {
  today: [],       // 오늘 새로 온 메시지
  daily: [],       // 매일 실행할 처리 (fn(today) → 멈출 이유 문자열 또는 없음)
  MAX_DAYS: 7,     // 아무 일이 없어도 한 번에 최대 일주일까지만
  busy: false,
  // 처리 연출 시간(ms): 시작 로딩 · 하루당 · 멈출 때 결과를 보여주는 시간
  DELAY: { start: 1300, day: 1900, quiet: 900, stop: 2300 },   // quiet: 새 메시지가 없는 날은 빨리 넘긴다
  delay(k: any) { return this.DELAY[k] * (({ slow: 1.6, normal: 1, fast: .45 } as Dict)[$.App.state.settings.simSpeed] || 1); },

  on(fn: any) { this.daily.push(fn); },
  // 메시지 시각: 그날 앞 메시지보다 10~40분 뒤 (첫 메시지는 9~11시)
  clockTime() {
    const d = Clock.today(), r = $.G.rand($.App.state.seed + d, 'time' + this.today.length), last = Inbox.list().filter((x: Message) => x.date === d).map((x: Message) => x.time || '').sort().at(-1);
    let min = last ? +last.slice(0, 2) * 60 + +last.slice(3, 5) + 10 + Math.floor(r * 4) * 10 : 9 * 60 + Math.floor(r * 12) * 10;
    min = Math.min(min, 23 * 60 + 50);
    return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  },
  rnd(salt: string) { return $.G.rand(($.App.state.seed || '') + '|' + Clock.today(), salt); },

  // 계속 버튼: 안에서 오류가 나면 아무 반응 없이 멈춰 보이던 것을, 오류 문구를 띄워 제보할 수 있게
  async continue() {
    try { return await this.continue0(); } catch (e: any) {
      console.error('[continue]', e); this.busy = false;
      $.UI.toast('날짜를 넘기지 못했습니다: ' + (e && e.message || e) + ' — 이 문구를 디스코드에 제보해 주세요', 8000);
    }
  },
  async continue0() {
    // 처리 중에 다시 누르면 그날까지만 처리하고 멈춘다
    if (this.busy) { this.stopReq = true; Proc.status('이 날짜까지만 처리하고 멈춥니다'); return; }
    if (!$.App.state.teamId) return;
    // 경기 중에는 날짜를 넘기지 않고 경기 화면으로 돌려보낸다
    if ($.MatchLock.on()) { $.Router.go($.MatchLock.home()); return; }
    const block = Inbox.blocking()[0];
    if (block) {
      $.UI.toast('먼저 답해야 하는 메시지가 있습니다');
      $.Portal.openId = block.id;
      $.Router.go('portal-messages');
      return;
    }
    // LCK컵 그룹 드래프트 날: 날짜를 넘기지 않고 드래프트 화면으로
    if (typeof $.CupDraft !== 'undefined' && $.CupDraft.todayLive()) { $.Router.go('match-cupdraft'); return; }
    // 경기날: 계속을 누르면 날짜를 넘기지 않고 경기(밴픽) 화면으로 간다
    if ($.Season.today()) { Draft.matchDay(); return; }
    if ($.Scrim.today()) { $.Scrim.go(); return; }
    this.busy = true; this.stopReq = false;
    let reason: any = null, days = 0;
    const got: any[] = [];
    try {
      await Promise.all([$.Portal.ready, Events.load(), $.Mastery.load(), $.Champions.load(), $.Results.load()]);
      Inbox.list().forEach((m: any) => m.isNew = false);
      await Proc.open();
      await new Promise((r: any) => setTimeout(r, this.delay('start'))); // 패널이 뜬 뒤 첫 처리까지 잠깐 로딩
      while (!reason && days < this.MAX_DAYS && !this.stopReq) {
        reason = this.step();
        days++;
        got.unshift(...[...this.today].reverse());
        $.$$('.tb-date').forEach((el: any) => el.textContent = $.Fmt.date(Clock.today()));
        await Proc.day(got, days, reason);
        await new Promise((r: any) => setTimeout(r, this.delay(reason ? 'stop' : this.today.length ? 'day' : 'quiet')));
      }
    } finally {
      this.busy = false;
      Proc.close();
    }
    if ($.SaveSystem.autosave()) console.info('[save] 자동 저장');
    await $.Portal.setTeam($.Roster.team());
    $.Nav.render($.Router.current());
    // 경기날·스크림 날에는 멈추기만 한다. 경기 준비를 마치고 [경기로]를 누르면 시작 (그때부터 경기가 끝날 때까지 잠김)
    if (typeof $.CupDraft !== 'undefined' && $.CupDraft.todayLive()) { $.UI.toast('오늘은 LCK컵 그룹 드래프트 날입니다', 3500); $.Router.go('match-cupdraft'); return; }
    if ($.Season.today()) { $.UI.toast(`${reason || '오늘은 경기날입니다'} · 준비가 끝나면 [경기로]를 누르세요`, 4000); return; }
    if ($.Scrim.today()) { $.UI.toast('오늘은 스크림 날입니다 · 준비가 끝나면 [스크림으로]를 누르세요', 4000); return; }
    $.UI.toast(reason || (this.stopReq ? '진행을 멈췄습니다' : `${days}일이 지났습니다`));
  },

  // 하루 진행. 멈춰야 하면 이유를 돌려준다.
  step() {
    this.today = [];
    Clock.set($.Store.addDays(Clock.today(), 1));
    if ($.Schedule.key && !$.Schedule.key.endsWith('|' + $.Schedule.season())) $.Schedule.ensure();   // 시즌이 바뀌면 다음 해 일정까지 바로 (화면을 열 때만 만들면 그해 대회가 통째로 빈다)
    let reason: any = null;
    for (const fn of this.daily) {
      try { const r = fn(Clock.today()); reason = reason || r; } catch (e: any) { console.error('[engine]', e); }
    }
    // 그날 처리 중에 대진이 채워진 우리 경기(플레이오프·국제대회)도 경기날로 멈춘다.
    // (경기일 확인이 대진 채우기보다 먼저 돌아서, 멈추지 않고 다음 날 코치가 대신 치르던 문제)
    if (!reason && typeof $.Season !== 'undefined') { const m = $.Season.today(); if (m) reason = `오늘 ${$.Schedule.opponent(m, $.App.state.teamId)!.short}전 경기날입니다`; }
    // 스크림도 같다: '내일'로 신청한 스크림은 당일 아침에 수락 답장이 오는데, 스크림 날 확인이 그보다 먼저 돌아 멈추지 않고 다음 날 코치가 대신 치렀다 (제보)
    if (!reason && !$.App.state.unemployed) { const s = $.Scrim.today(); if (s) reason = `오늘 ${$.Sim.josa(($.Schedule.team(s.team) || {}).short || '', '과', '와')} 스크림이 있습니다`; }
    const important = this.today.find((m: Message) => m.stop || m.priority !== 'normal' || m.choices);
    return reason || (important ? `새 메시지: ${important.subject}` : null);
  },

  flags() { return ($.App.state.flags ||= {}); },
  once(key: string) { const f = this.flags(); if (f[key]) return false; f[key] = Clock.today(); return true; },

  // 선택지에 붙는 코드 동작
  ACTS: {
    link(m: any, route: any) { $.Router.go(route); },
    scrimAccept(m: any, a: any) { ($.App.state.scrims ||= []).push({ id: 's' + Date.now().toString(36) + a.team, team: a.team, date: Clock.today(), sets: 3, status: 'accepted', on: a.on, incoming: true }); },   /* id를 바로 붙인다: 예전에는 다음 날 처리 때 붙어서, 당일 수락한 스크림은 [스크림으로]를 눌러도 밴픽에 못 들어가고 날짜도 못 넘겼다 (베타 제보) */
    promise(m: any, a: any) { ($.App.state.promises ||= []).push({ pid: m.ctx.pid, kind: a, date: Clock.today(), due: $.Store.addDays(Clock.today(), 60) }); },
    budgetAsk(m: any, ok: any) { if (ok) World.ledger().push({ date: Clock.today(), label: '이사회 추가 예산', amount: 500000000 }); },
    academy(m: any) { $.Squad.addGen(JSON.parse(JSON.stringify(m.ctx.acc)), 'academy'); $.Squad.apply(); },
    interview(m: any) { const a = $.Career.apps()[m.ctx.tid]; if (a) { a.status = '면접 예정'; a.on = $.Store.addDays(Clock.today(), 2); } },
    declineJob(m: any) { const a = $.Career.apps()[m.ctx.tid]; if (a) a.status = '거절함'; },
    takeJob(m: any) { if ($.App.state.fantasy) return; Engine.switchTeam($.Schedule.team(m.ctx.tid)); m.expired = false; },   // 옛 팀 메시지를 닫을 때 지금 답하는 이 메시지는 뺀다
  },

  // 옛 구단의 일은 옛 구단에 두고 간다: 잡아 둔 스크림 · 선수단 일정 · 스폰서 제안 · 협상 · 사전 계약 · 약속 · 답하지 않은 메시지 · 이번 달 장부
  //   예전에는 그대로 따라와서 새 팀이 옛 팀의 스크림을 치르고, 옛 팀에서 사전 계약한 선수가 새 팀에 합류하고, 옛 팀의 이적료가 새 팀 정산에서 빠졌다
  leaveClub(old: Team, t: Team) {
    const S = $.App.state, today = Clock.today();
    S.draft = null; S.locker = null; S.plans = {}; delete (S as Dict).starters;   // 주전은 새 팀에서 OVR 순으로 다시
    (S.scrims || []).forEach((s) => { if (!s.result && s.status !== 'declined') s.status = 'cancelled'; });
    if (S.away) S.away.team = {};
    if (S.talk) S.talk.promise = null;
    if (S.meet) { S.meet.promise = {}; S.meet.denied = {}; }
    S.trainFx = { tw: 5, fat: 25 };
    Inbox.list().forEach((x: Message) => { if (x.choices && x.answered == null && !x.expired) { x.expired = true; x.done = true; } });
    // 사전 계약: 옛 구단이 우리 이름으로 합의한 선수는 옛 구단으로 간다. 그 선수가 새 팀 소속이면 '떠나기로 한 선수'가 된다
    Object.entries((S.pre || {}) as Record<string, { from: string; to?: string; date: string }>).forEach(([pid, x]) => {
      x.to ||= old.id;
      if (x.from === t.id && x.to !== t.id) { (S.preAI ||= {})[pid] = { team: x.to, date: x.date }; delete S.pre[pid]; }
    });
    S.preOffer = {}; S.inq = {};
    const K = S.market; if (K) {
      K.neg = {}; K.listed = {};
      (K.bids || []).forEach((b) => { if (['talk', 'agreed', 'pending'].includes(b.status)) { b.status = 'void'; b.why = '감독이 팀을 떠남'; } });
    }
    const F = S.fin; if (F) {
      const sum = this.ledgerSum(today.slice(0, 7)); if (sum) $.Fin.add(old, 'ledger', sum);
      F.pend = {}; F.sponMood = {}; F.hist = []; S.ledger = [];
    }
  },
  ledgerSum(ym: string) { return World.ledger().filter((x: { date: string }) => (x.date || '').slice(0, 7) === ym).reduce((a: number, x: { amount: number }) => a + x.amount / 1e8, 0); },

  switchTeam(t: any) {
    const old = $.Roster.team();
    this.leaveClub(old, t);
    ($.App.state.jobs ||= []).push({ team: old.id, until: Clock.today() });
    $.App.state.teamId = t.id;
    $.App.state.applications = {};
    $.App.state.rel = null as any; World.rel();
    $.App.state.morale = {};
    // 1군 · 2군에 올려 둔 생성 선수: 우리 팀은 이동 기록(moves), 다른 팀은 소속 표시(pro)로 적는다. 옮길 때 서로 바꿔 적지 않으면 아카데미로 떨어지고 21세가 넘으면 정리 날에 사라졌다
    const mv = $.Squad.moves(), up: Dict = {};
    (Object.values($.Squad.gen()) as { id: string; org: string; pro?: string }[]).forEach((g) => {
      if (g.org === old.id && ['first', 'cl'].includes(mv[g.id])) g.pro = mv[g.id];
      else if (g.org === t.id && g.pro) { up[g.id] = g.pro; delete g.pro; }
    });
    $.App.state.squad = {}; $.App.state.clTable = null;   // 성장 기록(App.state.dev)은 리그 전체 선수 것이라 지우지 않는다 // 하부 선수단은 옛 구단에 남는다 (생성 유스는 소속(org)이 있어 그대로 둔다 — 비우면 리그 전체 아카데미가 사라졌다)
    Object.assign($.Squad.moves(), up);
    $.Squad.apply();
    $.Contract.grace(t);   // 부임하자마자 계약이 끝나는 선수는 열흘 유예
    Inbox.push({ from: { name: `${t.short} 사무국장`, role: 'board' }, subject: `${t.name} 감독 부임을 환영합니다`, priority: 'urgent', stop: true,
      body: `${t.name} 구단을 대표해 환영 인사를 드립니다.\n\n이사회의 기대는 '${t.boardGoal || '좋은 성적'}'입니다. 선수단과 코칭스태프 소개는 로스터 화면에서 확인해 주십시오.` });
  },
};

// ---------- js/engine.js ----------
export const Proc: Dict = {
  el: null,
  newsIdx: 0,

  async open() {
    this.close();
    this.news = await News.items();
    this.newsIdx = 0;
    const el = document.createElement('div');
    el.className = 'proc-back';
    el.innerHTML = `
      <div class="proc">
        <div class="proc-title">처리 중<span class="proc-status"></span></div>
        <div class="proc-grid">
          <div class="proc-left">
            <div class="proc-day"></div>
            <div class="proc-msgs"><h4>수신한 메시지</h4><div class="proc-msg-list"><p class="proc-none">아직 새 메시지가 없습니다</p></div></div>
          </div>
          <div class="proc-right">
            <div class="proc-news"></div>
            <div class="proc-cal"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('on'));
    this.el = el;
    $.$$('.btn-continue').forEach((b: any) => { b.classList.add('busy'); b.dataset.label = b.firstChild.textContent; b.firstChild.textContent = '처리 중 '; b.style.setProperty('--p', '0%'); });
    this.drawDay(null);
    this.drawCal();
  },

  close() {
    $.$$('.btn-continue').forEach((b: any) => { b.classList.remove('busy'); if (b.dataset.label) b.firstChild.textContent = b.dataset.label; });
    if (!this.el) return;
    const el = this.el; this.el = null;
    el.classList.remove('on');
    setTimeout(() => el.remove(), 250);
  },

  status(t: any) { const s = this.el && $.$('.proc-status', this.el); if (s) s.textContent = ' · ' + t; },

  async day(got: any, n: any, reason: any) {
    if (!this.el) return;
    $.$$('.btn-continue').forEach((b: any) => b.style.setProperty('--p', Math.min(100, n / Engine.MAX_DAYS * 100) + '%'));
    // 뉴스는 날짜가 바뀌면 새로 만들고 하루에 한 건씩 넘긴다
    this.news = await News.items();
    this.newsIdx++;
    this.drawDay(reason);
    this.drawMsgs(got);
    this.drawNews();
    this.drawCal();
  },

  drawDay(reason: any) {
    const t = $.Roster.team(), d = Clock.today();
    const nm = $.Schedule.upcoming(t.id, d);
    let next: any;
    if (nm) {
      const o = $.Schedule.opponent(nm, t.id), ev = $.Schedule.eventOf(nm);
      next = `<small>다음 경기</small><span>${$.G.team(o, 'xs')} ${$.UI.esc(o!.short)} (${nm.t1 === t.id ? '홈' : '원정'}) · ${$.Fmt.daysBetween(d, nm.t) || '오늘'}${$.Fmt.daysBetween(d, nm.t) ? '일 내' : ''}</span><span class="proc-sub">${$.UI.esc(ev!.short || ev!.label)}</span>`;
    } else {
      const e = $.Schedule.nextEvent(t.league);
      next = e ? `<small>다음 대회</small><span>${$.UI.esc(e.label)}</span><span class="proc-sub">개막까지 ${$.Fmt.daysBetween(d, e.start)}일 · 일정 발표 전</span>` : '<small>다음 경기</small><span>일정 없음</span>';
    }
    $.$('.proc-day', this.el).innerHTML = `
      <div class="proc-date"><b>${$.Fmt.dayLabel(d)}</b>${reason ? '<i class="proc-stop">멈춤</i>' : '<i class="proc-spin"></i>'}</div>
      <div class="proc-next">${next}</div>
      ${reason ? `<div class="proc-reason">${$.UI.esc(reason)}</div>` : ''}`;
    $.$('.proc-day', this.el).style.setProperty('--c', t.color || '#c8a24a');
  },

  drawMsgs(got: any) {
    if (!got.length) return;
    const groups: Dict = {};
    got.forEach((m: any) => (groups[m.date] = groups[m.date] || []).push(m));
    $.$('.proc-msg-list', this.el).innerHTML = Object.entries(groups).map(([date, ms]) => `
      <div class="proc-msg-day">${$.Fmt.dayLabel(date)}</div>
      ${ms.map((m: any) => `<div class="proc-msg pr-${m.priority}"><span>${$.UI.esc(m.from.name)}</span><b>${$.UI.esc(m.subject)}</b><time>${m.time}</time></div>`).join('')}`).join('');
  },

  drawNews() {
    const list = this.news || [];
    if (!list.length) return;
    const x = list[this.newsIdx % list.length];
    const hit = x.pid && $.Player.find(x.pid);
    const team = hit ? hit.t : $.Roster.team();
    $.$('.proc-news', this.el).innerHTML = `
      <div class="proc-news-img" style="--c:${team.color || '#334'}">${hit && hit.p.photo ? $.G.face(hit.p, 'proc-face') : $.G.team(team, 'xl')}</div>
      <div class="proc-news-txt"><span class="nw-tag ${x.cat}">${News.CATS[x.cat]}</span>
        <b>${$.UI.esc(x.title)}</b><p>${$.UI.esc(x.body)}</p>
        <small>${$.Fmt.dayLabel(x.date)} · ${$.UI.esc(team.name)}</small></div>`;
    const n = $.$('.proc-news', this.el);
    n.classList.remove('flip'); void n.offsetWidth; n.classList.add('flip');
  },

  drawCal() {
    const t = $.Roster.team(), d = Clock.today();
    const days = $.Portal.week(d, t, 2);
    $.$('.proc-cal', this.el).innerHTML = `
      <h4>${Clock.year(d)} 달력</h4>
      <div class="proc-cal-grid">${$.Fmt.DOW.slice(1).concat('일').map((w: any) => `<span class="proc-dow">${w}</span>`).join('')}
        ${days.map((x: any) => `<div class="proc-cell ${x.date === d ? 'today' : x.date < d ? 'past' : ''}">
          <span>${+x.date.slice(8) === 1 || x === days[0] ? `${+x.date.slice(5, 7)}월 ` : ''}${+x.date.slice(8)}</span>
          <div>${x.events.map((e: any) => `<i class="ev ev-${e.type}" title="${$.UI.esc(e.label)}">${$.Icons.event[e.type] || ''}</i>`).join('')}</div>
          ${x.events.filter((e: any) => e.type !== 'training').map((e: any) => `<small>${$.UI.esc(e.label)}</small>`).join('')}
        </div>`).join('')}</div>`;
  },
};

// ---------- js/engine.js ----------
export const Events: Dict = {
  defs: null,
  MEDIA: ['협곡일보', 'e스포츠 투데이', '게임인사이트', '롤포커스', '스포츠 아레나'],   // 가상 매체 (실제 언론사 이름으로 기사를 지어내지 않는다)

  async load() {
    if (this.defs) return this.defs;
    try { this.defs = (await fetch('data/events.json').then((r) => r.json())).events; }
    catch (e: any) { console.warn('[events] 로드 실패', e); this.defs = []; }
    return this.defs;
  },

  stove(d: string) { return $.Schedule.events.some((e) => e.kind === 'stove' && e.start <= d && d <= e.end); },
  matchOn(d: string) { const t = $.Roster.team(); return $.Schedule.matches.some((m) => (m.t1 === t.id || m.t2 === t.id) && m.t.slice(0, 10) === d); },

  COND: {
    stove: (d: string) => Events.stove(d),
    season: (d: any) => !Events.stove(d),
    noMatch: (d: string) => !Events.matchOn(d) && !Events.matchOn($.Store.addDays(d, 1)),
    quiet: (d: string) => Events.quiet(d),
    hasExpiring: () => $.Roster.team().players.some((p) => { const x = $.Player.days(p); return x != null && x >= 0 && x <= 30; }),
    hasSub: () => $.Roster.team().players.some((p) => p.sub),
    boardLow: () => World.rel().board < 45,
  },

  PICK: {
    player: (r: any, t: any) => t.players.filter((p: any) => !p.sub),
    expiring: (r: any, t: any) => t.players.filter((p: any) => { const x = $.Player.days(p); return x != null && x >= 0 && x <= 30; }),
    sub: (r: any, t: any) => t.players.filter((p: any) => p.sub),
    star: (r: any, t: Team) => [...t.players.filter((p: Player) => !p.sub)].sort((a: Player, b: Player) => $.Player.value(b, t) - $.Player.value(a, t)).slice(0, 2),
  },

  ctx(def: any, today: string) {
    const t = $.Roster.team(), r = (s: string) => Engine.rnd(def.id + s);
    const pick = (arr: any) => arr[Math.floor(r(arr.length + '') * arr.length)];
    const ctx: Dict = {
      myTeam: t.name, myShort: t.short, season: $.Schedule.season(), media: pick(this.MEDIA),
      coach: ((t.staff || [])[1] || (t.staff || [])[0] || {}).name || '코치', ledger: def.ledger,
    };
    if (def.pick) {
      const p = pick(this.PICK[def.pick](r, t));
      if (!p) return null;
      Object.assign(ctx, { pid: p.id, player: p.name, role: $.G.ROLE_KO[p.role] });
    }
    if (def.team) {
      const o = pick($.App.db.teams.filter((x) => x.league === t.league && x.id !== t.id));
      Object.assign(ctx, { tid: o.id, team: o.name, teamShort: o.short, on: $.Store.addDays(today, 1 + Math.floor(r('on') * 3)) });
      ctx.onLabel = $.Fmt.dayLabel(ctx.on);
    }
    return ctx;
  },

  // {player}이(가) · {team}과(와) 처럼 빈칸 뒤 조사는 채운 말에 맞춘다
  fill(s: string, ctx: any) {
    const P: Dict = { '이(가)': ['이', '가'], '을(를)': ['을', '를'], '은(는)': ['은', '는'], '과(와)': ['과', '와'], '(으)로': ['으로', '로'] };
    return String(s).replace(/\{(\w+)\}(이\(가\)|을\(를\)|은\(는\)|과\(와\)|\(으\)로)?/g, (m, k, j?: string) => !(k in ctx) ? m : j ? $.Sim.josa(ctx[k], ...P[j]) : ctx[k]);
  },

  // 휴식기: 지난 4일과 앞으로 6일 동안 우리 경기가 없다
  quiet(d: string) { const id = $.App.state.teamId, a = $.Store.addDays(d, -4), z = $.Store.addDays(d, 6); return !$.Schedule.matches.some((m) => { if (m.t1 !== id && m.t2 !== id) return false; const x = m.t.slice(0, 10); return x >= a && x <= z; }); },
  // 하루에 무작위 이벤트는 최대 하나
  run(today: string) {
    if ($.App.state.unemployed) return;                             // 무직이면 구단 이벤트는 오지 않는다
    if (!this.defs) { this.load(); return; }                     // 이벤트 목록을 아직 못 읽었으면 오늘은 건너뛴다
    const last = ($.App.state.evLast ||= {});
    const FZ = typeof $.Fantasy !== 'undefined' && $.Fantasy.on(), FZ_OFF = ['player-contract-talk', 'board-checkin', 'rumor-poach', 'night-soloq'];   // 판타지: 계약 · 이사회 · 영입설 이벤트 없음
    const ok = this.defs.filter((d: any) => !(FZ && FZ_OFF.includes(d.id)) && (d.cond || []).every((c: string) => this.COND[c](today))
      && (!d.once || !last[d.id]) && (!last[d.id] || $.Fmt.daysBetween(last[d.id], today) >= (d.cooldown || 14)));
    // 휴식기에 이레 넘게 아무 일도 없었으면 이벤트가 더 잘 나온다 (MSI를 못 나간 6월처럼 날짜만 넘기던 구간)
    const past = Object.values(last as Record<string, string>).sort().pop(), mul = (!past || $.Fmt.daysBetween(past, today) >= 6) && this.quiet(today) ? 2.5 : 1;
    for (const def of ok) {
      if (Engine.rnd(def.id) >= def.chance * mul) continue;
      const ctx = this.ctx(def, today);
      if (!ctx) continue;
      last[def.id] = today;
      const f = (s: string) => this.fill(s, ctx);
      Inbox.push({
        from: { name: f(def.from.name), role: def.from.role }, subject: f(def.subject), body: f(def.bodies ? [def.body, ...def.bodies][Math.floor(Engine.rnd(def.id + ':b') * (def.bodies.length + 1))] : def.body),
        priority: def.priority || 'normal', link: def.link, required: def.required, ctx, ev: def.id,
        choices: def.choices && def.choices.map((c: any) => ({ ...c, label: f(c.label), arg: c.arg === '$team' ? { team: ctx.tid, on: ctx.on } : c.arg })),
      });
      return;
    }
  },
};

// ---------- js/engine.js ----------
export const KEEP_ACTS = ['optExercise', 'optDecline', 'negSign', 'interview', 'declineJob', 'takeJob', 'mgrExtend', 'mgrSign', 'mgrRenew', 'mgrLeave'];

// ---------- js/results.js ----------
export const CompResults: Dict = {
  league: null, eventId: null, status: 'done', teamId: 'all',

  rec(m: ScheduledMatch) { return ($.App.state.season || {})[m.id]; },
  events(league: string) {
    const Y = $.Schedule.season();
    return $.Schedule.events.filter((e) => e.league === league && e.kind !== 'stove' && e.kind !== 'event' && (e.year === Y || e.past) && $.Schedule.all.some((m) => m.event === e.id))
      .sort((a, b) => a.start.localeCompare(b.start));
  },
  // 기본 대회: 결과가 있는 가장 최근 대회 (없으면 가장 가까운 대회)
  pickEvent(league: string) {
    const evs = this.events(league); if (!evs.length) return null;
    const played = evs.filter((e: LeagueEvent) => $.Schedule.all.some((m) => m.event === e.id && this.rec(m)));
    return (played[played.length - 1] || evs.find((e: LeagueEvent) => e.end >= Clock.today()) || evs[0]).id;
  },
  // 이변: 전력(주전 OVR 등) 차이가 3 이상 나는 약팀이 이겼을 때
  upset(m: ScheduledMatch) {
    const r = this.rec(m); if (!r) return false;
    const w = r.w === 1 ? r.t1 : r.t2, l = r.w === 1 ? r.t2 : r.t1;
    try { return $.Season.pw(l) - $.Season.pw(w) >= 3; } catch (e: any) { return false; }
  },
  // 고를 수 있는 대회 · 팀 (고른 것이 없어졌으면 기본값으로)
  choices() {
    const events = this.events(this.league);
    if (!events.some((e: LeagueEvent) => e.id === this.eventId)) this.eventId = this.pickEvent(this.league);
    const teams = $.App.db.teams.filter((t) => this.league === 'INTL' ? $.Schedule.all.some((m) => m.event === this.eventId && (m.t1 === t.id || m.t2 === t.id)) : t.league === this.league).sort((a, b) => a.short.localeCompare(b.short));
    if (this.teamId !== 'all' && !teams.some((t) => t.id === this.teamId)) this.teamId = 'all';
    return { events, teams };
  },
  // 고른 대회의 경기: 전체(all) · 치른 것(done) · 화면에 보일 것(list, 결과는 최근 경기부터)
  matches() {
    const all = $.Schedule.all.filter((m) => m.event === this.eventId && !m.dead && !m.void);
    let list = all.filter((m) => this.teamId === 'all' || m.t1 === this.teamId || m.t2 === this.teamId);
    if (this.status === 'done') list = list.filter((m) => this.rec(m));
    if (this.status === 'next') list = list.filter((m) => !this.rec(m));
    list.sort((a, b) => this.status === 'done' ? b.t.localeCompare(a.t) || b.order - a.order : a.t.localeCompare(b.t));
    return { all, list, done: all.filter((m) => this.rec(m)), ev: $.Schedule.byEvent[this.eventId] };
  },
  // 오른쪽 요약: 이 대회 순위(정규 단계) · 우승 팀 · 이변 · 최다 POG
  summary(all: ScheduledMatch[], done: ScheduledMatch[], ev: LeagueEvent) {
    const table = ev.kind === 'regular' && ev.league !== 'INTL' ? $.Results.table(ev.league, [ev.id]).slice(0, 10) : [];
    const champ = done.length === all.length && all.length ? (() => { const f = [...all].sort((a, b) => b.t.localeCompare(a.t))[0], r = this.rec(f); return r && /final|결승/i.test(f!.tab || '') ? $.Schedule.team(r.w === 1 ? r.t1 : r.t2) : null; })() : null;
    const upsets = done.filter((m: ScheduledMatch) => this.upset(m)).sort((a: ScheduledMatch, b: ScheduledMatch) => b.t.localeCompare(a.t)).slice(0, 5), count: Dict = {};
    done.forEach((m: ScheduledMatch) => (this.rec(m).games || []).forEach((g: any) => { if (g.mvp) count[g.mvp] = (count[g.mvp] || 0) + 1; }));
    return { table, champ, upsets, pog: Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 5) };
  },
  async render(el: HTMLElement) {
    el.innerHTML = '<div class="placeholder-view"><p>대회 결과를 불러오는 중…</p></div>';
    await $.Portal.ready; await $.Schedule.load(); await $.Champions.load();
    this.league ||= $.Roster.team().league;
    showResults(el, this);
  },

  // 빠른 시뮬(다른 팀끼리)은 밴픽 기록이 없다: 처음 리포트를 열 때 그 경기 두 팀 코치가 했을 법한 밴픽을 한 번 만들어 둔다
  fillPicks(m: ScheduledMatch, r: MatchResult) {
    if (typeof Draft === 'undefined') return;
    const prev: any[] = [];
    r.games.forEach((g, i: number) => {
      if ((!g.picks || !g.picks.B.length) && g.s && g.s.length === 10 && g.s.every((x: (number | string)[]) => x[1])) { g.picks = { B: g.s.slice(0, 5).map((x: (number | string)[]) => x[1]), R: g.s.slice(5).map((x: (number | string)[]) => x[1]) }; }
      if (!g.picks || !g.picks.B.length) {
        try {
          const series: Dict = { key: 'view:' + m.id, bo: m.bo || 1, games: prev.map((x: any) => ({ game: x.game, picks: x.picks, result: {} })) };
          const S = Draft.make({ series, teams: g.teams || { B: r.t1, R: r.t2 }, us: null, official: false });
          Draft.auto(S);
          g.picks = { B: S.picks.B.map((p: any) => p.c), R: S.picks.R.map((p: any) => p.c) }; g.pp = { B: S.picks.B.map((p: any) => p.pid), R: S.picks.R.map((p: any) => p.pid) }; g.gen = 1;
        } catch (e: any) { g.picks = { B: [], R: [] }; }
      }
      prev.push({ game: i + 1, picks: { B: g.picks.B.map((c: string) => ({ c })), R: g.picks.R.map((c: string) => ({ c })) } });
    });
  },

  report(mid: string) {
    const m = $.Schedule.all.find((x) => x.id === mid), r = m && this.rec(m); if (!r) return;
    this.fillPicks(m, r);
    openReport(m, r, this.upset(m));
  },
};

// ---------- js/locker.js ----------
export const Locker: Dict = {
  st() { return $.App.state.locker || null; },
  // 세트가 끝나자마자 회의 내용을 만들어 저장한다 (이미 만든 세트면 그대로 둔다)
  prepare(S: DraftState, g: Game) {
    const cur = this.st(); if (cur && cur.key === S.series.key && cur.game === S.game) return;
    const us = S.teams.B === $.App.state.teamId ? 'B' : 'R', them = us === 'B' ? 'R' : 'B', won = g.over.win === us;
    const res = $.Season.gameResult(g), rate = (p: MatchPlayer) => Math.round($.Season.lineRate(res, g.pl.indexOf(p)) * 10) / 10;
    const pl = g.pl.map((p: MatchPlayer) => ({ id: p.p.id, name: p.name, role: p.role, side: p.side, c: p.c, k: p.k, d: p.d, a: p.a, gold: Math.round(p.gold), r: rate(p) }));
    const lane = (r: string) => { const a = pl.find((x) => x.side === us && x.role === r), b = pl.find((x) => x.side === them && x.role === r); return a && b ? a.gold - b.gold : 0; };
    const early = (s: string) => g.kills.filter((x: any) => x.t < 900 && x.k.side === s).length;
    const ojg = g.pl.find((p: MatchPlayer) => p.side === them && p.role === 'JGL');
    // 상대 정글이 초반(15분 전)에 킬을 낸 라인
    const gankLanes: Dict = {}; g.kills.filter((x: any) => x.t < 900 && x.k === ojg).forEach((x: any) => { const l = ['top', 'mid', 'bot'].sort((a, b) => $.Sim.distLane(x.at, a) - $.Sim.distLane(x.at, b))[0]; gankLanes[(l as any)] = (gankLanes[(l as any)] || 0) + 1; });
    // 누가 15분 전에 잘렸나 · 누구에게 가장 많이 당했나 · 퍼스트 블러드 · 큰 오브젝트
    const early15: Dict = {}, byKiller: Dict = {}; g.kills.forEach((x: any) => { if (x.v.side === us) { if (x.t < 900) early15[x.v.p.id] = (early15[x.v.p.id] || 0) + 1; byKiller[x.k.p.id] = (byKiller[x.k.p.id] || 0) + 1; } });
    const nem = Object.entries(byKiller).sort((a, b) => b[1] - a[1])[0];
    const fb = g.kills[0] ? { side: g.kills[0].k.side === us ? 'us' : 'them', t: g.kills[0].t, v: g.kills[0].v.p.id } : null;
    const soul = g.side[us]!.drag.length >= 4 ? 'us' : g.side[them]!.drag.length >= 4 ? 'them' : null;
    $.App.state.locker = {
      early15, nemesis: nem ? { id: nem[0], n: nem[1] } : null, fb, soul, elder: { us: g.side[us]!.elder || 0, them: g.side[them]!.elder || 0 },
      key: S.series.key, game: S.game, us, them, won, t: g.t, kills: { us: g.side[us]!.kills, them: g.side[them]!.kills },
      drag: { us: g.side[us]!.drag.length, them: g.side[them]!.drag.length }, baron: { us: g.side[us]!.baron, them: g.side[them]!.baron }, towers: { us: g.side[them]!.down, them: g.side[us]!.down },
      lanes: Object.fromEntries($.G.ROLES.map((r) => [r, lane(r)])), early: { us: early(us), them: early(them) }, gankLanes, pl,
      oppTeam: Draft.side(S, them).id, mode: S.mode, bo: S.series.bo, scrim: S.scrim || null, official: !!S.official,
      step: 0, log: [], picks: {},
    };
  },
  coach() { const t = $.Roster.team(); return ((t.staff || [])[1] || (t.staff || [])[0] || { name: '코치' }); },
  // 선수 성격: 침착함(멘탈) · 야망(숨은) · 특성
  mind(pid: string) {
    const hit = $.Player.find(pid), p = hit ? hit.p : {} as Dict, a = p.attributes || {}, tr = (typeof $.Traits !== 'undefined' ? $.Traits.of(pid) : []).map((t: any) => t.id);
    return { calm: (a.mental || {}).composure || 12, amb: (a.hidden || {}).ambition || 11, vet: tr.includes('veteran') || (p.age || 20) >= 26, iron: tr.includes('iron-mind'), wild: tr.includes('dice') || tr.includes('killer'), young: (p.age || 20) <= 20, p };
  },
  laneOf: { TOP: 'top', JGL: 'jgl', MID: 'mid', BOT: 'bot', SUP: 'bot' },
  laneKo: { top: '탑', mid: '미드', bot: '바텀', jgl: '정글', fight: '한타' },

  // 회의 대본: [말하는 사람, 문장] 과 선택 주제
  // 코치는 경기 기록에서 결정적인 원인 하나와 고칠 점을, 선수는 자기 포지션 시점에서 말한다. 다음 세트 계획은 근거가 붙은 안 중에서 고른다.
  LANE_ROLE: { TOP: 'top', MID: 'mid', BOT: 'bot' },
  script(L: any) {
    const mine = L.pl.filter((x: any) => x.side === L.us), theirs = L.pl.filter((x: any) => x.side === L.them);
    const worst = mine.slice().sort((a: any, b: any) => a.r - b.r)[0], best = mine.slice().sort((a: any, b: any) => b.r - a.r)[0], star = theirs.slice().sort((a: any, b: any) => b.r - a.r)[0];
    const opp = $.Schedule.team(L.oppTeam), cn = (id: string) => ($.Champions.byId[id] || {}).name || id, nameOf = (id: string) => (L.pl.find((x: any) => x.id === id) || {}).name || '';
    const vs = (r: string) => theirs.find((x: any) => x.role === r), lanes = ['TOP', 'MID', 'BOT'].map((r) => [r, L.lanes[r] || 0]).sort((a, b) => a[1] - b[1]);
    const lost = lanes[0], ahead = lanes[2], k = (v: number) => (Math.abs(v) / 1000).toFixed(1) + 'K';
    const fed = Object.entries(L.early15 || {}).sort((a: any, b: any) => b[1] - a[1])[0];
    const gl = Object.entries(L.gankLanes || {}).sort((a: any, b: any) => b[1] - a[1])[0];
    const say: any[] = [];
    // 1. 코치: 결정적 원인 + 고칠 점
    const reasons: any[] = [];
    if (L.won) {
      if (L.soul === 'us') reasons.push([4, `드래곤 영혼까지 가져간 게 결정적이었습니다.`]);
      if (L.baron.us > L.baron.them) reasons.push([3, `바론을 ${L.baron.us}번 챙기면서 굳혔고요.`]);
      if (ahead![1] > 1500) reasons.push([3 + ahead![1] / 2000, `${$.G.ROLE_KO[ahead![0]]} 라인에서 ${k(ahead![1])} 앞선 게 끝까지 이어졌습니다.`]);
      if (L.early.us >= L.early.them + 3) reasons.push([3, `15분 전 교전에서 ${L.early.us}:${$.Sim.josa(L.early.them, '으로', '로')} 주도권을 잡았습니다.`]);
      reasons.push([1, `한타 집중력이 좋았습니다.`]);
    } else {
      if (fed && (fed[1] as any) >= 3) reasons.push([2 + (fed[1] as any), `${nameOf(fed[0])} 선수가 15분 전에만 ${fed[1]}번 잘렸어요. 거기서 흐름이 넘어갔습니다.`]);
      if (lost![1] < -1500) reasons.push([2 + -lost![1] / 2000, `${$.G.ROLE_KO[lost![0]]} 맞대결에서 골드가 ${k(lost![1])} 벌어졌습니다${vs(lost![0]) ? ` — ${cn(vs(lost![0]).c)} 상대가 버거웠어요` : ''}.`]);
      if (L.soul === 'them') reasons.push([4, `드래곤 영혼을 내준 뒤로 한타가 안 됐습니다.`]);
      else if (L.drag.them >= L.drag.us + 2) reasons.push([3, `드래곤을 ${L.drag.them}:${$.Sim.josa(L.drag.us, '으로', '로')} 내줬어요. 오브젝트 앞 시야가 없었습니다.`]);
      if (L.baron.them > L.baron.us) reasons.push([2.5, `바론을 내주면서 사실상 끝났습니다.`]);
      reasons.push([1, `한타에서 앞라인이 먼저 무너졌습니다.`]);
    }
    reasons.sort((a: any, b: any) => b[0] - a[0]);
    say.push(['coach', `${L.game}${L.scrim ? '판' : '세트'} ${L.won ? '가져왔습니다' : '내줬습니다'}. 킬은 ${L.kills.us} 대 ${$.Sim.josa(String(L.kills.them), '이었고요', '였고요')}. ${reasons[0][1]}`]);
    if (reasons[1] && reasons[1][0] > 1) say.push(['coach', reasons[1][1]]);
    if (L.nemesis && L.nemesis.n >= 4) say.push(['coach', `상대 ${nameOf(L.nemesis.id)}에게만 ${L.nemesis.n}번 잡혔습니다. 저 ${$.Sim.josa(cn((L.pl.find((x: any) => x.id === L.nemesis.id) || {}).c), '을', '를')} 막을 방법이 필요해요.`]);
    else if (gl && (gl[1] as any) >= 2) say.push(['coach', `상대 정글이 초반에 ${this.laneKo[gl[0]]} 쪽만 ${gl[1]}번 왔습니다. 동선을 읽고 대비해야 합니다.`]);
    // 2. 선수: 자기 포지션 시점
    const line = (p: any, good: boolean) => {
      const m = this.mind(p.id), lr = this.LANE_ROLE[p.role], d = L.lanes[p.role] || 0, o = vs(p.role), died = (L.early15 || {})[p.id] || 0;
      if (good) {
        if (p.role === 'JGL') return `초반 동선이 잘 맞았어요. 다음 판도 ${gl ? '같은 쪽' : '라인 상황 보고'} 먼저 풀게요.`;
        if (p.role === 'SUP') return '시야는 제가 계속 잡을게요. 들어갈 때 콜만 주세요.';
        return d > 1000 ? `${$.Sim.josa(cn(p.c), '으로', '로')} 라인전 이겼어요. ${m.amb >= 14 ? '다음 판도 저한테 몰아주세요.' : '이쪽은 걱정 안 하셔도 돼요.'}` : '한타 각이 잘 보였어요. 하던 대로 가면 될 것 같아요.';
      }
      if (p.role === 'JGL') return died >= 2 ? '제가 동선 들켜서 계속 먼저 잡혔어요. 시야부터 잡고 움직일게요.' : '오브젝트 앞에서 제가 판단이 늦었어요. 다음엔 먼저 자리 잡을게요.';
      if (p.role === 'SUP') return died >= 2 ? '와드 박다가 너무 많이 잘렸어요. 혼자 깊게 안 들어갈게요.' : '로밍 타이밍이 계속 엇갈렸어요. 바텀에 더 붙어 있을게요.';
      if (m.calm <= 9 && died >= 3) return '죄송해요… 제가 너무 많이 말렸어요.';
      if (d < -1000 && o) return `${cn(o.c)} 상대로 라인전이 생각보다 힘들어요.${gl && gl[0] === lr ? ' 상대 정글까지 오니까 버티기가 어려웠어요.' : ''}`;
      return m.wild ? '그 싸움은 될 줄 알았는데… 다음엔 제가 풀어 볼게요.' : '한타에서 제 자리를 못 잡았어요. 다음엔 집중할게요.';
    };
    if (best.r >= 7) say.push([best.id, line(best, true)]);
    if (worst.id !== best.id && worst.r < 6) say.push([worst.id, line(worst, false)]);
    if (star && star.r >= 7.5) { const me = mine.find((x: any) => x.role === star.role); if (me && me.id !== worst.id) say.push([me.id, `${opp!.short} ${star.name}의 ${$.Sim.josa(cn(star.c), '이', '가')} 오늘 제일 위험했어요. 다음 판엔 꼭 대비해야 해요.`]); }
    // 3. 주제
    const topics: any[] = [];
    if (worst.r < 5.6 && worst.id !== best.id) topics.push({ id: 'talk', pid: worst.id, ask: `${worst.name}에게 한마디 하시겠습니까?`, opts: [['enc', '격려한다', `${worst.name}, 괜찮아. 한 판 졌다고 네 실력이 어디 가는 거 아니야. 네 플레이 해.`], ['firm', '강하게 말한다', `${worst.name}, 이렇게 하면 다음 판 장담 못 한다. 정신 차려.`], ['calm', '무리하지 말라고 한다', `${worst.name}, 지금은 뭐 하려고 하지 마. 기본만 하자. 보여줄 건 더 큰 무대에서 보여줘.`], ['none', '넘어간다', '(아무 말 없이 다음으로 넘어간다)']] });
    else if (best.r >= 8.2) topics.push({ id: 'praise', pid: best.id, ask: `${$.Sim.josa(best.name, '이', '가')} 경기를 지배했습니다.`, opts: [['praise', '칭찬한다', `${best.name}, 좋았어. 다음 판도 그 감 그대로.`], ['steady', '들뜨지 말라고 한다', `${best.name}, 잘했는데 아직 안 끝났다. 들뜨지 말자.`], ['none', '넘어간다', '(고개만 끄덕인다)']] });
    // 다음 세트 계획: 근거가 붙은 안 (밴 방향 + 공략 라인을 한 번에)
    const plans: any[] = [];
    if (star && star.r >= 7) plans.push(['star', `${star.name} 묶기`, `상대 에이스 ${star.name}(${$.G.ROLE_KO[star.role]}) 쪽 챔피언을 밴으로 묶습니다.`, star.role, null, `밴은 ${star.name} 쪽으로 간다. 그 선수 손에 맞는 챔피언은 다 빼.`]);
    if (ahead![1] > 800) plans.push(['ahead', `${$.G.ROLE_KO[ahead![0]]} 몰아주기`, `이긴 ${$.G.ROLE_KO[ahead![0]]} 라인(+${k(ahead![1])})에 정글 동선을 몰아 더 굴립니다.`, ahead![0], this.LANE_ROLE[ahead![0]], `${$.Sim.josa($.G.ROLE_KO[ahead![0]], '이', '가')} 이기고 있으니 거기를 더 키운다. 정글은 그쪽으로.`]);
    if (lost![1] < -800) plans.push(['help', `${$.G.ROLE_KO[lost![0]]} 지원`, `밀린 ${$.G.ROLE_KO[lost![0]]}(${k(lost![1])} 열세)를 정글이 받쳐 주고, 상대 그 라인 챔피언을 밴합니다.`, lost![0], this.LANE_ROLE[lost![0]], `${$.Sim.josa($.G.ROLE_KO[lost![0]], '을', '를')} 살린다. 밴은 그쪽 상대 챔피언, 정글은 초반에 거기부터.`]);
    if (L.drag.them >= L.drag.us + 2 || L.soul === 'them') plans.push(['drag', '드래곤 싸움 준비', '바텀 주도권을 잡고 드래곤 앞 시야를 먼저 잡습니다.', 'BOT', 'bot', '이번엔 드래곤을 안 준다. 바텀부터 이기고 시야 먼저.']);
    const rec = plans.find((p: any) => p[0] === (L.won ? 'ahead' : 'help')) || plans[0];
    if (plans.length) topics.push({ id: 'plan', ask: `다음 세트 어떻게 갈까요?${rec ? ` 저는 '${rec[1]}' 쪽이 좋아 보입니다.` : ''}`, rec: rec && rec[0], plans,
      opts: [...plans.map((p: any) => [p[0], p[1], p[5]]), ['none', '코치에게 맡긴다', '밴과 동선은 코치 판단대로 가자.']] });
    if (!L.won && !L.scrim) topics.push({ id: 'side', ask: '진영은 우리가 고릅니다.', opts: [['B', '블루', '블루로 가자. 첫 픽 가져간다.'], ['R', '레드', '레드로 가자. 마지막 픽으로 받아친다.']] });
    return { say, topics };
  },
};

// js/clock.js 자리
export function install1() {

}
// js/draft.js 자리
export function install2() {
installDraft(Draft, Style);   // 밴픽 규칙 · AI · 성향은 6단계 모듈(next/src/draft)에서. 여기 남은 것은 화면 · 진행 부분
$.Views['match-draft'] = (el: HTMLElement) => Draft.render(el);
}
// js/news.js 자리
export function install3() {
$.Views['portal-news'] = (el: HTMLElement) => News.render(el);
$.Views['portal-messages'] = (el: HTMLElement) => News.messages(el);

// 다른 화면으로 가면 열어 둔 기사는 닫는다 (뉴스 탭을 다시 누르면 목록부터)
$.Router.onRoute((r: string) => { if (r !== 'portal-news') News.open = null; });
}
// js/engine.js 자리
export function install4() {
Engine.on((today: string) => {
  // 생일: 나이 갱신 (1군·2군·아카데미·스태프·FA 모두)
  const md = today.slice(5);
  $.Player.all().forEach(({ p }) => { if (p.birthdate && p.birthdate.slice(5) === md) p.age = $.Data.ageOn(p.birthdate, today); });
});

Engine.on((today: string) => {
  // 대회 일정 발표 · 개막 · 스토브리그 개장
  const t = $.Roster.team();
  let reason: any = null;
  if (!$.App.state.unemployed) $.Schedule.eventsFor(t.league).filter((e: LeagueEvent) => !e.past).forEach((e: LeagueEvent) => {
    if (e.kind !== 'stove' && e.pub <= today && e.start > today && Engine.once('pub:' + e.id)) {
      const mine = $.Schedule.matches.filter((m) => m.event === e.id && (m.t1 === t.id || m.t2 === t.id));
      const first = mine.sort((a, b) => a.t.localeCompare(b.t))[0];
      Inbox.push({ from: { name: `${e.league === 'ALL' ? '대회' : e.league} 운영사무국`, role: 'media' }, subject: `${e.label} 대진·일정 발표`, priority: 'normal', stop: true, link: 'portal-fixtures',
        body: `${e.label} 대진과 경기 일정이 공개됐습니다.\n\n${first ? `${t.short}의 첫 경기는 ${$.Fmt.dateTime(first.t)} ${$.Schedule.team($.Schedule.opponent(first, t.id)!.id)!.name}전입니다.` : '대진은 경기 일정 화면에서 확인할 수 있습니다.'}` });
    }
    if (e.start === today && Engine.once('start:' + e.id)) {
      Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: e.kind === 'stove' ? `${e.label} 개장` : `${e.label} 개막`, priority: 'normal', stop: true, link: e.kind === 'stove' ? 'recruit-fa' : 'portal-fixtures',
        body: e.kind === 'stove' ? '계약이 끝난 선수들과 자유롭게 협상할 수 있습니다. FA 시장을 확인해 주십시오.' : `오늘 ${$.Sim.josa(e.label, '이', '가')} 시작됩니다.` });
    }
  });
  // 경기일
  const m = $.Schedule.matches.find((x) => (x.t1 === t.id || x.t2 === t.id) && x.t.slice(0, 10) === today);
  if (m && !$.App.state.unemployed && !($.App.state.season || {})[m.id]) reason = `오늘 ${$.Schedule.opponent(m, t.id)!.short}전 경기날입니다`;
  // 스크림 날도 멈춘다 (안 멈추면 그날이 지나가 코치가 대신 치르고 결과만 왔다)
  const sc = !reason && !$.App.state.unemployed && typeof $.Scrim !== 'undefined' && $.Scrim.today();
  if (sc) reason = `오늘 ${$.Sim.josa(($.Schedule.team(sc.team) || {}).short || '', '과', '와')} 스크림이 있습니다`;
  return reason;
});

// 우리 팀 계약 만료 처리는 js/contract.js

// 스크림 답장 · 결과는 js/scrim.js

Engine.on((today: string) => {
  // 솔랭 테스트 제의: 수락/거절 → 일주일 테스트 → 결과
  const offers = $.App.state.testOffers || {};
  Object.entries(offers).forEach(([id, o]: any) => {
    if (!o.name) return; // 이름 없이 저장된 옛 제의는 건너뜀
    if (o.status !== 'done' && ($.App.state.unemployed || (o.tid && o.tid !== $.App.state.teamId))) { delete offers[id]; return; }   // 팀을 떠났으면 그 팀에서 보던 테스트도 끝난다
    const r = (salt: any) => $.G.rand($.App.state.seed + id + o.date, salt);
    const from: Dict = { name: o.name, role: 'player' };
    if (!o.status && $.Fmt.daysBetween(o.date, today) >= 1 + Math.floor(r('w') * 2)) {
      const p = o.type === 'streamer' ? .35 : o.type === 'otp' ? .6 : .88;
      if (r('yes') < p) {
        o.status = 'testing'; o.until = $.Store.addDays(today, 7);
        Inbox.push({ from, subject: `[테스트 수락] ${o.name}`, link: 'training-soloq', body: `연락 주셔서 감사합니다! 테스트에 참가하겠습니다.\n\n${$.Fmt.dayLabel(o.until)}까지 일주일간 챌린저스 선수들과 함께 테스트를 받습니다.` });
      } else {
        o.status = 'declined';
        Inbox.push({ from, subject: `[테스트 거절] ${o.name}`, link: 'training-soloq', body: o.type === 'streamer' ? '좋게 봐주셔서 감사하지만, 지금은 방송에 집중하고 싶습니다.' : '감사한 제안이지만 지금은 학업과 개인 사정으로 어렵습니다.' });
      }
    }
    if (o.status === 'testing' && o.until <= today) {
      // 등급: 현재 기량과 잠재력으로. 코치도 가끔 낮게 본다.
      if (o.ca == null) { o.ca = 5 + (100 - (o.rank || 100)) / 20; o.pa = o.ca + r('pa') * 4; o.attrs = $.Attributes.generate(o.role, o.ca, o.pa, $.SoloQ.rng('attrs:' + id)); }
      const g = o.ca >= 9.5 || o.pa >= 14 ? 0 : o.pa >= 11 ? 1 : 2;
      const roll = r('grade') < .15 ? Math.min(2, g + 1) : g;
      o.status = 'done'; o.grade = ['합격 권고', '보류', '불합격'][roll];
      Inbox.push({
        from: { name: `${(($.Roster.team().staff || [])[1] || {}).name || '2군'} 코치`, role: 'coach' }, subject: `${o.name} 테스트 결과: ${o.grade}`, priority: roll < 2 ? 'todo' : 'normal',
        body: `${$.G.ROLE_KO[o.role]} ${o.name}(${o.age}세)의 일주일 테스트가 끝났습니다.\n\n현재 기량 ${$.Attributes.starText(o.ca)}\n잠재력 ${$.Attributes.starText(o.pa)}\n\n${[o.ca >= 9.5 ? '피지컬과 라인전은 바로 2군 주전감입니다. 계약을 추천합니다.' : '당장 경기에 나설 기량은 아니지만 잠재력이 눈에 띕니다. 아카데미에서 키워 보시길 추천합니다.', '재능은 보이지만 팀 게임 이해도가 아직 부족합니다. 판단은 감독님께 맡기겠습니다.', '솔랭 성적만큼의 팀 게임은 보여주지 못했습니다. 계약은 추천하지 않습니다.'][roll]}`,
        ctx: { acc: { id, name: o.name, role: o.role, age: o.age, grade: o.grade, ca: o.ca, pa: o.pa, attrs: o.attrs } },
        choices: roll < 2 ? [{ label: '아카데미 연습생 계약 제안', act: 'academy', reply: '선수가 기뻐하며 연습생 계약서에 서명했습니다. 아카데미 명단에 추가됩니다.', fx: { squad: 1 } }, { label: '이번에는 보내기', reply: '선수에게 감사 인사와 함께 결과를 전했습니다.' }] : undefined,
      });
    }
  });
});

Engine.on((today: string) => {
  // 이력서: 서류 결과 → 면접 → 최종 제안. 지원 사실이 현 구단에 알려질 수도 있다.
  if ($.App.state.fantasy) { if (Object.keys($.App.state.applications || {}).length) $.App.state.applications = {}; return; }   // 판타지: 카드 구단이라 이직이 없다 (수락하면 구단이 바뀌던 것)
  const apps = $.App.state.applications || {};
  // 답을 안 한 제안은 30일 뒤 거둬지고, 끝난 지원은 90일이 지나면 다시 낼 수 있다 (예전에는 한 번 떨어진 팀에 평생 지원할 수 없었다)
  (Object.entries(apps) as [string, { date: string; status: string }][]).forEach(([tid, a]) => {
    const n = $.Fmt.daysBetween(a.date, today);
    if (n > 30 && ['면접 제안', '최종 제안'].includes(a.status)) {
      a.status = '제안 만료';
      (Inbox.list() as Message[]).forEach((x) => { if (x.ctx && x.ctx.tid === tid && x.choices && x.answered == null) { x.expired = true; x.done = true; } });
    }
    if (n > 90 && ['불합격', '거절함', '제안 만료'].includes(a.status)) delete apps[tid];
  });
  const P: Dict = { hi: .8, mid: .5, lo: .2, no: .03 };
  Object.entries(apps).forEach(([tid, a]: any) => {
    const t = $.Schedule.team(tid); if (!t) return;
    const r = (salt: any) => $.G.rand($.App.state.seed + tid + a.date, salt);
    const p = P[$.Manager.chance($.App.state.manager, t)[1]];
    const from: Dict = { name: `${t.short} 사무국`, role: 'board' };
    if (a.status === '서류 검토 중' && $.Fmt.daysBetween(a.date, today) >= 3 + Math.floor(r('w') * 4)) {
      if (r('doc') < p) {
        a.status = '면접 제안';
        Inbox.push({ from, subject: `${t.name} 감독직 면접 제안`, priority: 'todo', ctx: { tid },
          body: `보내주신 이력서를 인상 깊게 검토했습니다.\n\n이틀 뒤 구단 사무실에서 면접을 진행하고 싶습니다. 참석 여부를 알려 주십시오.`,
          choices: [{ label: '면접에 응한다', act: 'interview', reply: '면접 일정을 확정했습니다.' }, { label: '정중히 사양한다', act: 'declineJob', reply: '면접을 사양한다고 회신했습니다.' }] });
      } else {
        a.status = '불합격';
        Inbox.push({ from, subject: `${t.name} 감독직 지원 결과`, body: '지원해 주셔서 감사합니다. 신중히 검토했으나 이번에는 다른 후보와 함께하기로 했습니다.' });
      }
      if (!$.App.state.unemployed && r('leak') < .3) Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: '다른 구단 지원 소문에 대해', priority: 'urgent', ctx: {},
        body: `감독님이 ${t.short}에 이력서를 냈다는 이야기가 이사회에 들어왔습니다. 사실이라면 유감입니다.`,
        choices: [{ label: '사실이다. 솔직하게 인정한다', fx: { board: -4 }, reply: '이사회는 실망했지만 솔직함은 인정했습니다.' }, { label: '헛소문이다', outcomes: [{ fx: { board: -1 }, reply: '이사회가 일단 해명을 받아들였습니다.' }, { fx: { board: -8, media: -2 }, reply: '거짓 해명이 기사로 드러나 이사회의 신뢰가 크게 떨어졌습니다.' }], odds: .6 }] });
    }
    if (a.status === '면접 예정' && a.on <= today) {
      if (r('int') < Math.min(.85, p + .15)) {
        a.status = '최종 제안';
        Inbox.push({ from, subject: `${t.name}, 감독직 공식 제안`, priority: 'urgent', ctx: { tid }, stop: true,
          body: `면접에서 보여주신 비전에 이사회가 깊은 인상을 받았습니다.\n\n${t.name}의 새 감독으로 모시고 싶습니다. 수락하시면 즉시 부임하게 됩니다. 이사회 기대는 '${t.boardGoal || '좋은 성적'}'입니다.`,
          choices: [{ label: `수락하고 ${$.Sim.josa(t.short, '으로', '로')} 간다`, act: 'takeJob', reply: `${t.name} 감독직을 수락했습니다.` }, { label: '거절한다', act: 'declineJob', reply: $.App.state.unemployed ? '제안을 거절했습니다.' : '제안을 거절했습니다. 현 구단에 남습니다.' }] });
      } else {
        a.status = '불합격';
        Inbox.push({ from, subject: `${t.name} 면접 결과`, body: '면접에 응해 주셔서 감사합니다. 고심 끝에 다른 후보를 선임하기로 했습니다.' });
      }
    }
  });
});

Engine.on((today: string) => Events.run(today));
// 개막 14일 · 5일 전: 1군 주전이 비어 있으면 미리 알린다 (예전에는 경기 당일에야 알 수 있었다)
Engine.on((today: string) => {
  if (!$.App.state.teamId || $.App.state.unemployed || (typeof $.Fantasy !== 'undefined' && $.Fantasy.on())) return;
  const t = $.Roster.team(), e = t && $.Schedule.nextEvent(t.league, today); if (!e) return;
  const left = $.Fmt.daysBetween(today, e.start); if (left !== 14 && left !== 5) return;
  const miss = Draft.missing(t); if (!miss.length) return;
  const txt = miss.map((r: string) => $.G.ROLE_KO[r]).join('·'), top = (l: Player[], r: string, n: number) => l.filter((p) => p.role === r).sort((a, b) => (b.ovr || 0) - (a.ovr || 0)).slice(0, n).map((p) => `${p.name} (OVR ${Math.floor(p.ovr || 0)})`).join(' · ') || '없음';
  const body = miss.map((r: string) => `■ ${$.G.ROLE_KO[r]}\n  2군: ${top(t.cl || [], r, 2)}\n  FA: ${top(($.App.db.free || { players: [] }).players, r, 3)}`).join('\n\n');
  Inbox.push({ from: { name: '코칭스태프', role: 'coach' }, subject: `${txt} 주전 공석 — ${e.label} 개막 ${left}일 전`, priority: 'todo', link: 'roster-first-team', body: `${txt} 주전이 아직 비어 있습니다. 개막 전에 FA를 영입하거나 2군에서 올려 주세요.\n\n${body}\n\n경기 당일까지 비어 있으면 2군 선수가 대신 올라옵니다.` });
});
// 답하지 않은 제안은 기한이 지나면 넘어간다 (날짜가 있는 요청은 그날이 지나면, 이벤트·이적 제안은 7일 뒤).
// 꼭 답해야 하는 메시지(required)와 계약 옵션·구직처럼 자기 기한이 따로 있는 메시지는 건드리지 않는다.
Engine.on((today: string) => {
  Inbox.list().forEach((m: Message) => {
    if (!m.choices || m.answered != null || m.expired || Inbox.gone(m) || m.required) return;
    // 자기 기한이 따로 있는 메시지(계약 옵션 · 사인 대기 · 구직 · 감독 재계약)는 제외. 나머지 선택 메시지(이벤트 · 인터뷰 · 면담 · 트레이드 · 이적 제안)는 모두 만료 대상
    if (m.choices.some((c) => KEEP_ACTS.includes(c.act))) return;
    const bid = m.ctx && m.ctx.bid, ctx = m.ctx || {};
    // 기한: 날짜가 있는 요청은 그날, 경기 전 티저는 그 경기일, 그 밖에는 7일
    const mt = ctx.mid && ($.Schedule.all || []).find((x) => x.id === ctx.mid);
    const live = m.from && /기자회견|라커룸/.test(m.from.name || '');   // 예전 세이브의 경기 후 기자회견 · 선수단 한마디: 그날까지
    if (today <= (ctx.on || (mt ? mt.t.slice(0, 10) : live ? m.date : $.Store.addDays(m.date, 7)))) return;
    m.expired = true; m.done = true;
    if (bid && typeof $.Transfer !== 'undefined') { const b = $.Transfer.bids().find((x: any) => x.id === bid); if (b && b.status === 'pending') b.status = 'rejected'; }
    if (m.choices.some((c) => c.act === 'sponRenew')) $.Fin.late(ctx.slot);
  });
});
}
// js/results.js 자리
export function install5() {
$.Views['match-results'] = (el: HTMLElement) => CompResults.render(el);
}
// js/locker.js 자리
export function install6() {
$.Views['match-locker'] = (el: HTMLElement) => Locker.render(el);
}
