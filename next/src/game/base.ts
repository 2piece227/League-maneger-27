// 자료 · 커리어 시작 · 포털 · 날짜 표기 · 아이콘 (3.0.0 7단계): 옛 js/stubs.js + portal.js
//   Data(나이 · 자료 읽기) · Game(새 커리어) · Portal(자료 준비 · 개요 화면) · Fmt(날짜) · Icons. 화면(Views · render)은 10단계
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { Player, Team, Message, LeagueEvent } from '../types/game';
import { startState, welcome } from '../legacy';
import { legacyYear } from '../legacy/mode';
import { dataFetch, past, pastReady } from '../legacy/source';
import type { Dict } from '../engine/types';
import { showHome } from '../ui/react';
import type { GameState } from '../types/game';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['$', '$$', 'App', 'Attributes', 'Champions', 'Clock', 'Coach', 'Contract', 'Engine', 'Fame', 'Fin', 'G', 'Ident', 'Inbox', 'Links', 'MOCK', 'Mastery', 'Persona', 'Player', 'Results', 'Roster', 'Router', 'SaveSystem', 'Schedule', 'Season', 'Sim', 'SoloQ', 'Squad', 'Store', 'Stove', 'UI', 'Views'] as const;
export function link(env: Env) { $ = env; }

// ---------- js/stubs.js ----------
export const Data: Dict = {
  // data/*.json(수집 결과)을 읽고, 없으면 목업으로 대체한다.
  async loadDatabase() {
    if (legacyYear()) await pastReady();
    const db: Dict = { leagues: $.MOCK.leagues, teams: $.MOCK.teams, history: { worlds: $.MOCK.worldsHistory }, source: 'mock' };
    try {
      const get = (f: string) => dataFetch('data/' + f).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
      const [t, p, h, o, c, cl, at, au, rp, ra, tn, cm, ca2, spn, pot, stv, au2, loyj] = await Promise.all([get('teams.json'), get('players.json'), get('history.json'), get('overrides.json').catch(() => ({})), get('custom.json').catch(() => ({})), get('cl.json').catch(() => ({ teams: [], players: [] })), get('attributes.json').catch(() => ({ players: {} })), get('attributes-auto.json').catch(() => ({ players: {} })), get('reputation.json').catch(() => ({})), get('reputation-auto.json').catch(() => ({ players: {} })), get('tenures.json').catch(() => ({ join: {} })), get('coaches.json').catch(() => ({})), get('coaches-auto.json').catch(() => ({})), get('sponsors.json').catch(() => ({})), get('potential.json').catch(() => ({ players: {} })), get('stove-2027.json').catch(() => null), get('attributes-auto-v2.json').catch(() => null), get('loyalty.json').catch(() => null)]);
      { const R = c.roles || {}; [...(p.players || []), ...((cl && cl.players) || [])].forEach((x: Player) => { if (R[x.id] && x.role !== 'COACH') x.role = R[x.id]; if (x.role !== 'COACH' && !$.G.ROLES.includes(x.role)) x.role = $.G.role(x.role) || x.role; }); }   // 포지션 보정 (data/custom.json roles)
      $.Fame.load(rp, ra, tn); $.Coach.load(cm, ca2); $.Fin.load(spn);   // 실제 스폰서 명단 (js/finance.js)   // 코치 능력치 · 특성 (js/coaches.js)
      $.Squad.POT = pot.players || {};
      past.debuts.forEach((d) => { if (d.pot) $.Squad.POT[d.id] = d.pot; });   // 레거시: 앞으로 데뷔할 신인의 잠재력
      if (typeof $.Persona !== 'undefined') $.Persona.LOY = (loyj && loyj.players) || {};   // 1.1.0: 실제 경력(한 팀 근속 · 팀을 옮긴 횟수)으로 만든 충성도 (tools/loyalty.py)
      if (typeof $.Stove !== 'undefined') $.Stove.load(stv, (cl && cl.teams) || []);   // 1.1.0: 2027 스토브리그 공식 흐름 (js/stove.js)   // 1.1.0: 2군 기록 기반 잠재력 (tools/attr-auto.py)
      this.sheet = { ...(au.players || {}), ...(at.players || {}) }; // 수동 산정표가 자동 산정보다 우선
      this.sheets = { old: this.sheet, v2: au2 && au2.players ? { ...au2.players, ...(at.players || {}) } : null };   // 1.1.0 새 커리어(attrV2)는 리그 보정을 다시 한 능력치 (useSheet)
      db.teams = this.mergeTeams(t.teams, p.players, o.teams || {});
      db.free = this.freeTeam(c.freeAgents || []);
      $.Contract.stars = c.stars || {};
      this.attachCl(db.teams, cl);
      this.applyMilitary([...db.teams, db.free], c.military || {});
      this.milNew = ((c.military || {}).exemptNew) || [];   // 새 커리어부터만 면제 (Game.start가 세이브의 병역 기록에 넣는다)
      db.history.worlds = $.MOCK.worldsHistory.map((w: any) => ({ ...w, logo: (h.worldsLogos || {})[w.page || w.team] || ((db.teams || []).find((t: Team) => t.name === w.team) || {}).logo || null, photo: (h.worldsPhotos || {})[w.year] || w.photo0 || null }));
      db.source = 'scraped';
    } catch (e: any) {
      console.info('[data] 수집 데이터 없음 → 목업 사용', e.message);
    }
    // 능력치: 수동 산정표(attributes.json) → 기록 자동 산정(attributes-auto.json, tools/attr-auto.py) → 없으면 평가 점수 근처로 선수별 고정 생성
    const sheet = this.sheet || {};
    [...db.teams, ...(db.free ? [db.free] : [])].forEach((t: Team) => t.players.forEach((p: Player) => {
      if (p.role === 'COACH') return;
      if (sheet[p.id]) p.attributes = $.Attributes.fromSheet(sheet[p.id], p.role);
      else if (!p.attributes) { const ca = $.Attributes.caFor($.Contract.score(p, t), p.role); p.attributes = $.Attributes.generate(p.role, ca, ca, $.Squad.rng('at:' + p.id)); delete p._sc; }
      p.ovr = $.Attributes.overall(p.attributes, p.role);
    }));
    $.Squad._teams = db.teams;   // 생성 선수 이름이 실제 선수와 겹치지 않게
    db.teams.forEach((t: Team) => { (t.cl || []).forEach((p: Player) => $.Squad.initCl(p)); $.Squad.fillSecond(t); });
    return db;
  },

  // 커리어에 들어갈 때: 새 커리어(attrV2)면 새 능력치표로 바꿔 다시 읽는다. 예전 세이브는 그대로 (커리어를 바꾸면 페이지를 새로 읽으므로 한 번만 바뀐다)
  useSheet() {
    // 커리어 밖(타이틀 · 팀 선택 · 선수 목록)은 새 커리어가 쓸 새 능력치표로 보여 준다 (예전에는 시작 전 화면만 예전 값이라 '인스파 76'처럼 헷갈렸다)
    const S = this.sheets, inCareer = !!($.App.state && $.App.state.teamId), want = S && S.v2 && (inCareer ? $.App.state.attrV2 : true) ? 'v2' : 'old';
    if (!S || (this._sheetOn || 'old') === want) return false;
    this._sheetOn = want; this.sheet = S[want];
    const seen = new Set();
    $.App.db.teams.forEach((t) => {
      [...(t._base ? t._base.players : []), ...t.players].forEach((p: any) => { if (seen.has(p) || p.role === 'COACH' || !this.sheet[p.id]) return; seen.add(p); p.attributes = $.Attributes.fromSheet(this.sheet[p.id], p.role); p.ovr = $.Attributes.overall(p.attributes, p.role); delete p.pa; });
      [...(t._base ? t._base.cl : []), ...(t.cl || [])].forEach((p: Player) => { if (seen.has(p) || p.role === 'COACH') return; seen.add(p); $.Squad.initCl(p); });
    });
    if (!inCareer) $.App.db.teams.forEach((t) => $.G.ROLES.forEach((r) => { const L = t.players.filter((p: Player) => p.role === r); if (L.length < 2) return; const best = L.reduce((a: Player, b: Player) => ((b.ovr || 0) > (a.ovr || 0) ? b : a)); L.forEach((p: Player) => { p.sub = p !== best; }); }));   // 커리어 밖 화면: 포지션별 OVR 1위를 주전으로 표시 (순서는 그대로 · 커리어에 들어가면 Squad.apply가 다시 정한다)
    ($.App.db.free ? $.App.db.free.players : []).forEach((p) => { if (!seen.has(p) && p.role !== 'COACH' && this.sheet[p.id]) { p.attributes = $.Attributes.fromSheet(this.sheet[p.id], p.role); p.ovr = $.Attributes.overall(p.attributes, p.role); } });
    return true;
  },

  mergeTeams(teams: any, players: Player[], overrides: any) {
    const seen = new Set();
    players = players.filter((p: Player) => { if (seen.has(p.id)) { console.warn('[data] 두 팀에 같은 선수', p.id, p.team); return false; } seen.add(p.id); return true; });
    return teams.map((t: any) => {
      const o = overrides[t.sourcePage] || {};
      const team: Dict = {
        ...t,
        fame: $.Fame.cfg.teams[t.id] != null ? $.Fame.cfg.teams[t.id] : null,
        rep: $.Fame.cfg.teams[t.id] != null ? $.Fame.stars($.Fame.cfg.teams[t.id]) : o.rep || 2,   // 별(1~5)은 팀 평판(0~100)에서
        fin: o.fin || 2,
        color: o.color || '#5a6a8a',
        tags: o.tags || [],
      };
      team.boardGoal = $.MOCK.boardGoals[team.rep];
      team.budget = $.MOCK.budgetLabel(team.league, team.fin);
      const people = players.filter((p: Player) => p.team === t.id).map((p: Player) => $.Ident.fill({ ...p }, { level: 'first', league: t.league })).map((p: Player) => ({   // 생년월일 · 본명이 없으면 가상 신상 (js/identity.js)
        ...p,
        contractEnd: p.contractEnd || this.guessContract(p, t),
        age: this.ageOn(p.birthdate, $.Clock.today()),
        sub: false,
      }));
      team.staff = people.filter((p: Player) => p.role === 'COACH'); team._staff0 = team.staff.slice();   // 처음 코치 명단: 판타지 코치 카드 목록 (packs.ts)
      team.players = people.filter((p: Player) => p.role !== 'COACH');
      $.MOCK.markSubs(team.players);
      return team;
    });
  },

  // 2군(LCK CL) 실명 로스터: 1군 팀에 t.cl(선수) · t.clTeam(팀 정보) · t.clStaff 로 붙인다. 1군과 겹치는 선수는 1군에 둔다.
  attachCl(teams: Team[], cl: any) {
    const main = new Set(teams.flatMap((t: Team) => [...t.players, ...(t.staff || [])].map((p: Player) => p.id)));
    teams.forEach((t: Team) => { t.cl = []; t.clStaff = []; });
    const seen = new Set();   // 한 선수는 한 팀 2군에만 (0.4.2: 데이터에 두 팀 2군으로 겹친 선수가 있으면 계약 장부가 한 명만 처리해, 다른 팀 쪽은 '계약 만료'인 채로 몇 년씩 남았다 — fishone · 0909)
    (cl.teams || []).forEach((ct: any) => {
      const t = teams.find((x: Team) => x.id === ct.parent); if (!t) return;
      t.clTeam = { ...ct, color: t.color };
      cl.players.filter((p: Player) => p.team === ct.id && !main.has(p.id) && !seen.has(p.id) && seen.add(p.id)).forEach((p: Player) => {
        const q = $.Ident.fill({ ...p, team: t.id, contractEnd: p.contractEnd || this.guessContract(p, t), sub: false, level: 'cl' }, { level: 'cl', league: t.league }); q.age = this.ageOn(q.birthdate, $.Clock.today());
        (q.role === 'COACH' ? t.clStaff : t.cl).push(q);
      });
    });
  },

  // 소속팀 없는 선수(직접 추가). 팀 목록에는 넣지 않고 '무소속' 가상 팀으로 묶는다.
  freeTeam(list: Player[]) {
    const people = list.map((p: Player) => $.Ident.fill({ ...p, team: 'free', free: true, contractEnd: null, sub: false })).map((p: Player) => ({ ...p, age: this.ageOn(p.birthdate, $.Clock.today()) }));
    return { id: 'free', name: '무소속', short: '무소속', league: null, color: '#4a5568', rep: 1, fin: 2, tags: [], players: people.filter((p: Player) => p.role !== 'COACH'), staff: people.filter((p: Player) => p.role === 'COACH') };
  },

  // 한국 선수 병역: exempt(면제 — why: ag2022 · ag2026 아시안게임, special 특수 사유, abroad 해외 리그 5년) / served(군필) / none(미필)
  //   예전에는 2군(t.cl) 선수를 빠뜨려 2군 한국 선수에게 병역 정보가 없었다
  applyMilitary(teams: Team[], m: any) {
    const ex = new Set(m.exempt || []), sv = new Set(m.served || []), why = m.why || {};
    teams.forEach((t: Team) => [...t.players, ...(t.cl || []), ...(t.staff || [])].forEach((p: Player) => {
      if (p.nation !== 'South Korea' || p.role === 'COACH') return;
      p.military = ex.has(p.id) ? 'exempt' : sv.has(p.id) ? 'served' : 'none';
      if (why[p.id]) p.militaryWhy = why[p.id];
    }));
  },

  // 계약 정보가 공개되지 않은 선수: 선수별로 고정된 값으로 채운다 (올해 40% · 내년 40% · 2년 뒤 20%)
  guessContract(p: Player, t: any) {
    const r = $.G.rand(p.id, 'contract');
    const y = 2026 + (r < .4 ? 0 : r < .8 ? 1 : 2);
    return `${y}-${t.league === 'LPL' ? '11-17' : '11-16'}`;
  },

  ageOn(birth: string, date: string) {
    const b = new Date(birth), d = new Date(date);
    return d.getFullYear() - b.getFullYear() - (d < new Date(d.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
  },
};

// ---------- js/stubs.js ----------
export const Game: Dict = {
  // TODO: 커리어 생성 → 시즌 캘린더/메인 화면으로 진입
  // 새 커리어: 이전 커리어의 진행 상태(날짜·경기 결과·메시지·이적…)를 모두 비우고 시작한다.
  // 이미 다른 커리어를 한 번 돌린 페이지면 선수 데이터가 메모리에서 바뀌어 있으므로 페이지를 새로 읽고 시작한다.
  start(manager: any, team: Team, extra: any) {   // extra: 처음부터 상태에 넣을 값 (판타지 모드: { fantasy })
    const fresh: Dict = { settings: $.App.state.settings, manager, leagueId: $.App.state.leagueId || team.league, teamId: team.id, ...(extra || {}), ...startState() };
    fresh.seed = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
    fresh.cupV2 = true;
    fresh.potV2 = true;
    fresh.attrV2 = true;   // 1.1.0 능력치: 리그 보정 다시 (data/attributes-auto-v2.json) · 해태 특별 잠재력 없음
    fresh.econV2 = true;   // 1.1.0 경제 밸런스: 예산 = 실제 연봉 + 재정 여유 · 완만한 연봉 곡선 · 우승 요구 OVR 90+ · 플옵/리빌딩 약속 (예전 세이브는 예전 방식)
    fresh.life = { mil: Object.fromEntries((Data.milNew || []).map((id: string) => [id, { v: 'exempt', why: 'special' }])) };   // 새 커리어부터 병역 면제 (data/custom.json military.exemptNew: Rich · Teddy)
    fresh.fameV2 = true;   // 1.1.0 구단 명성 관성: 꼭대기일수록 오르내리기 어렵고, 한 해 상승 +15 · 명문 하락 −6까지 (js/fame2.js upT)
    fresh.bud27 = true;    // 예산 기준 연봉 = 2027 로스터 연봉 (js/club.js pay27). 예전 세이브는 시작 로스터 기준 그대로
    fresh.stoveV2 = true;   // 1.1.0 스토브리그: 아무것도 안 건드리면 2027 공식 결과대로 (js/stove.js)   // 1.1.0 잠재력: 2군 기록 기반 + 세이브마다 다른 유망주 (js/squad.js). 예전 세이브는 예전 방식   // LCK컵 새 그룹 드래프트 · 그룹 대항전 (js/cupdraft.js). 예전 세이브는 예전 방식
    if (!fresh.fantasy && !fresh.legacy) fresh.impRule = true;   // 3.0.0 비거주 선수(용병) 규정: 선발 2명까지 (rules/residency.ts). 예전 세이브 · 판타지 · 레거시는 없음
    if ($.App.careerActive) return $.SaveSystem.restart({ state: fresh });
    $.App.state = fresh as GameState;
    $.App.careerActive = true;
    try { welcome(manager, team); } catch (e: any) { console.warn('[legacy] 시작 안내', e); }
  },
  // TODO: 브라우저에서는 창을 닫을 수 없는 경우가 많다. 데스크톱 래핑 시 교체.
  quit() {
    window.close();
  },
};

// ---------- js/stubs.js ----------
export const GameStubs: Dict = {
  // TODO: 기능 연결 — 메시지 읽음 상태 저장
  markAllRead() {},
  // TODO: 기능 연결 — 할 일 메시지에서 해당 화면/처리로 이동
  // 할 일 메시지 → 관련 화면으로 (메시지 제목 키워드 기준)
  handleMessageTask(id: any) {
    const m = (Portal.data.messages || []).find((x: any) => x.id === id);
    if (m) m.done = true;
    if (m && m.link) { $.Router.go(m.link === 'club' ? 'club-history' : m.link); return; }
    const s = m ? m.subject + ' ' + m.body : '';
    const map = [[/예산|재정/, 'club-finance'], [/계약 만료|재계약|면담/, 'roster-contracts'], [/FA|영입|스카우트/, 'recruit-fa'],
      [/로스터 등록/, 'roster-first-team'], [/결산|리포트/, 'match-history'], [/콜업|유망주|2군/, 'roster-challengers'],
      [/스폰서/, 'club-sponsors'], [/패치/, 'match-meta'], [/루머|상대/, 'match-opponent']];
    const hit = map.find(([re]: any) => re.test(s));
    $.Router.go(hit ? hit[1] : 'portal-messages');
  },
  // TODO: 기능 연결 — 선수 프로필 화면으로 이동
  openPlayerProfile(id: string) { $.Player.open(id); },
  // TODO: 기능 연결 — 재계약 협상 화면
  openContractTalks(id: string) { $.Player.contractModal(id); },
};

// ---------- js/portal.js ----------
export const Portal: Dict = {
  data: null,
  filter: 'all',
  query: '',
  openId: null,

  async load() {
    if (this.data) return this.data;
    try {
      this.data = await fetch('data/mock/portal.json').then((r) => r.json());
    } catch (e: any) {
      console.warn('[portal] 목업 로드 실패', e);
      this.data = { date: $.Clock.START, team: { short: '?', color: '#555' }, messages: [], week: [], standings: { rows: [] }, soloRank: [] };
    }
    return this.data;
  },

  // 상단 바 배지와 날짜. 선택한 팀이 있으면 그 팀 기준으로 목업을 실제 팀·선수 이름으로 바꾼다.
  setTeam(team: Team) {
    this.ready = this._setTeam(team);
    return this.ready;
  },

  async _setTeam(team: Team) {
    if (team) $.Squad.apply();
    if (team && !$.App.state.inbox && typeof $.Contract !== 'undefined') $.Contract.grace(team);   // 새 커리어: 첫날 바로 FA로 나가지 않게 열흘 유예 (시작 메시지의 만료일도 이 날짜로)
    const [raw] = await Promise.all([this.load(), $.Schedule.load()]);
    this.raw = this.raw || JSON.parse(JSON.stringify(raw));
    this.data = team ? this.localize(this.raw, team) : JSON.parse(JSON.stringify(this.raw));
    // 메시지는 저장 상태(Inbox)가 원본. 새 커리어면 시작 메시지(목업)로 채운다.
    if (team) {
      if (!$.App.state.inbox) {
        $.App.state.inbox = this.data.messages;
        // 커리어 첫날: 막 끝난 2026 월드 챔피언십 결과
        const blg = $.App.db.teams.find((x) => x.id === 'bilibili-gaming'), kn = $.Player.find('knight-zhuo-ding');
        $.Inbox.push({ from: { name: 'LoL e스포츠 소식', role: 'media' }, subject: '[2026 월드 챔피언십] Bilibili Gaming 우승 — 결승 MVP Knight', time: '09:30', link: 'portal-news',
          body: `2026 월드 챔피언십 결승이 끝났습니다. ${$.Sim.josa(blg ? blg.name : 'Bilibili Gaming', '이', '가')} 소환사의 컵을 들어 올렸습니다.\n\n결승 MVP는 ${kn ? kn.p.name : 'Knight'}입니다.\n\n오늘부터 스토브리그가 시작됩니다. 각 구단의 재계약과 FA 영입 경쟁이 본격적으로 펼쳐집니다.` });
      }
      this.data.messages = $.App.state.inbox;
    }
    this.openId = null;
    const t = team || this.data.team;
    this.myTeamId = t.id;
    const badge = $.$('#tb-badge');
    badge.innerHTML = t.logo ? $.UI.img(t.logo, '', $.UI.esc(t.short)) : $.UI.esc(t.short);
    badge.classList.toggle('has-logo', !!t.logo);
    badge.style.setProperty('--c', t.color);
    badge.title = t.name;
    $.$$('.tb-date').forEach((el: HTMLElement) => el.textContent = Fmt.date(this.data.date));
  },

  // 목업 수치는 그대로 두고, 팀·선수 자리만 내 리그의 실제 팀과 내 로스터로 채운다.
  // TODO: 기능 연결 — 실제 시즌 진행 데이터로 교체
  localize(raw: any, team: Team) {
    const d = JSON.parse(JSON.stringify(raw));
    d.date = $.Clock.today();
    const league = $.App.db.teams.filter((t) => t.league === team.league);
    const order = raw.standings.rows.map((r: any) => r.team.short);
    const rank = (t: Team) => { const i = order.indexOf(t.short); return i < 0 ? 99 : i; };
    const sorted = [...league].sort((a, b) => rank(a) - rank(b) || b.rep - a.rep);
    d.standings.rows = sorted.map((t, i) => {
      const r = raw.standings.rows[i] || { w: 2, l: 16, setDiff: -26 };
      return { rank: i + 1, team: t, w: r.w, l: r.l, setDiff: r.setDiff };
    });
    const others = sorted.filter((t) => t.id !== team.id);
    // 다음 경기: 시즌 일정에서 내 팀의 첫 경기
    const nm = team.id && $.Schedule.matches.length ? $.Schedule.upcoming(team.id, d.date) : null;
    const opp = (nm && $.Schedule.opponent(nm, team.id)) || others[1] || others[0];
    const opp2 = others.find((t) => t !== opp) || opp;
    if (nm) {
      const ev = $.Schedule.eventOf(nm);
      const ord = $.Schedule.orderLabel(nm);
      Object.assign(d.nextMatch, { datetime: nm.t, competition: `${ev!.label}${nm.tab ? ' · ' + $.G.tab(nm.tab) : ''}${ord ? ' · ' + ord : ''} · Bo${nm.bo}`, home: nm.t1 === team.id, matchId: nm.id });
    } else if ($.Schedule.events.length) {
      // 아직 공개된 경기가 없음: 첫 대회와 일정 발표 예정일
      d.nextMatch.pending = { event: $.Schedule.nextEvent(team.league), release: $.Schedule.nextRelease(team.league, d.date) };
    }
    const scrim = others.filter((t) => t !== opp && t !== opp2);
    d.nextMatch.opponent = { ...opp, rank: sorted.indexOf(opp) + 1 };

    const starters = team.players.filter((p: Player) => !p.sub);
    const byRole = (r: string) => starters.find((p: Player) => p.role === r) || starters[0] || { name: '선수' };
    // 2군 유망주: 챌린저스에서 가장 잘하는 선수 (없으면 그 메시지는 빼고 시작한다)
    const sub = (team.cl || []).slice().sort((a: Player, b: Player) => (b.ovr || 0) - (a.ovr || 0))[0];
    d.soloRank = d.soloRank.map((s: any) => ({ ...s, p: byRole(s.role), player: byRole(s.role).name }));
    const staff = team.staff || [];
    // 스토브: 30일 안에 계약이 끝나는 선수
    const soon = Fmt.parse(d.date).getTime() + 30 * 864e5;
    const expiring = team.players.filter((p: Player) => p.contractEnd && Fmt.parse(p.contractEnd).getTime() <= soon);
    const tok: Dict = {
      exp1: (expiring[0] || byRole('TOP')).name, expN: expiring.length,
      expList: expiring.length ? expiring.map((p: Player) => `· ${p.name} (${$.G.ROLE_KO[p.role] || '코치'}) — ${p.contractEnd!.replace(/-/g, '.')} 만료`).join('\n') : '· 해당 선수 없음',
      opp: opp.name, oppShort: opp.short, opp2: opp2.name, opp2Short: opp2.short,
      s1: (scrim[0] || opp).short, s2: (scrim[1] || opp2).short,
      pTOP: byRole('TOP').name, pMID: byRole('MID').name,
      sub: sub ? sub.name : '',
      coach: (staff[0] || {}).name || '수석', coach2: (staff[1] || staff[0] || {}).name || '2군',
      season: $.Schedule.season(), prevSeason: $.Schedule.season() - 1,
      league: team.league, cl: ({ LCK: 'LCK CL', LPL: 'LDL', LEC: 'EMEA Masters', LCS: 'NACL' } as Dict)[team.league] || '2군 리그',
    };
    const P: Dict = { '이(가)': ['이', '가'], '을(를)': ['을', '를'], '은(는)': ['은', '는'], '과(와)': ['과', '와'], '(으)로': ['으로', '로'] };
    const fill = (o: any) => JSON.parse(JSON.stringify(o).replace(/\{(\w+)\}(이\(가\)|을\(를\)|은\(는\)|과\(와\)|\(으\)로)?/g, (m, k, j?: string) => k in tok ? JSON.stringify(j ? $.Sim.josa(String(tok[k]), ...P[j]) : String(tok[k])).slice(1, -1) : m));
    d.messages = fill(d.messages.filter((m: Message) => sub || !JSON.stringify(m).includes('{sub}')));
    d.week = this.week(d.date, team);
    d.nextMatch.competition = fill(d.nextMatch.competition);
    d.standings.competition = fill(d.standings.competition || '');
    // 2군 최근 경기: 실제로 치른 마지막 챌린저스 리그 경기 (예전에는 견본 'HLE 2군 2:1'이 늘 떠 있었다)
    const cl = ((($.App.state.clTable || {}).log || []) as Dict[]).filter((x) => x.a === team.id || x.b === team.id).at(-1);
    const co = cl && $.App.db.teams.find((t: Team) => t.id === (cl.a === team.id ? cl.b : cl.a));
    d.challengers.lastResult = cl && co ? { competition: tok.cl, opponent: `${co.short} 2군`, score: cl.a === team.id ? `${cl.sa}:${cl.sb}` : `${cl.sb}:${cl.sa}`, win: (cl.sa > cl.sb) === (cl.a === team.id), date: cl.d } : null;
    d.messages.forEach((m: Message) => {
      if (m.from.role === 'player') m.from.photo = (team.players.find((p: Player) => p.name === m.from.name) || {}).photo;
    });
    d.team = team;
    return d;
  },

  // 리그 순위: 실제 경기 결과(Results) 기준. 새 시즌 경기가 열리면 그 단계, 아니면 지난 시즌 실제 결과
  liveStandings(d: any) {
    const t = $.Roster.team(); if (!t || !$.Results.list) return;
    const cur = $.Results.current(t.league);
    let rows = $.Results.officialTable(t.league, cur.ids);
    // 개막 전: 리그 팀을 0승 0패로 (전력순)
    if (!rows.length) rows = $.App.db.teams.filter((x) => x.league === t.league).sort((a, b) => $.Season.power(b) - $.Season.power(a)).map((x) => ({ t: x, w: 0, l: 0, sw: 0, sl: 0 }));
    d.standings.rows = rows.map((r: any, i: number) => ({ rank: i + 1, team: r.t, w: r.w, l: r.l, setDiff: r.sw - r.sl }));
    d.standings.competition = cur.name;
    if (d.nextMatch && d.nextMatch.opponent) {
      const o = d.nextMatch.opponent, i = rows.findIndex((r: any) => r.t.id === o.id);
      o.rank = i < 0 || !(rows[i].w + rows[i].l) ? null : i + 1;   // 아직 한 경기도 안 한 팀의 순위는 뜻이 없다
      d.nextMatch.form = $.Results.forTeam(o.id).slice(-5).map((m: any) => $.Results.won(m, o.id) ? 'W' : 'L');
    }
  },
  // 솔랭 순위·콜업 추천: 솔랭 모델(SoloQ)과 실제 2군 로스터 기준
  liveSolo(d: any) {
    const t = $.Roster.team(); if (!t) return;
    try {
      const lad = $.SoloQ.build().ladder, ids = new Set(t.players.map((p) => p.id));
      d.soloRank = lad.filter((a: any) => a.player && ids.has(a.player.id)).slice(0, 5).map((a: any) => ({ p: a.player, player: a.player.name, role: a.role, tier: `${a.rank}위`, lp: a.lpNow, change: a.delta }));
    } catch (e: any) { d.soloRank = []; }
    const cl = (t.cl || []).filter((p) => p.role !== 'COACH').sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0];
    if (d.challengers) d.challengers.callUp = cl ? { player: cl.name, role: cl.role, p: cl, reason: `2군 최고 OVR ${cl.ovr || '-'}` } : { player: '추천할 2군 선수 없음', role: '', p: null, reason: '' };
  },
  async render(el: HTMLElement) {
    await this.ready;
    const d = await this.load();
    await Promise.all([$.Results.load(), $.Mastery.load(), $.Champions.load()]); this.liveStandings(d); this.liveSolo(d);
    showHome(el, this, d);
  },

  // ---------- 메시지 ----------
  counts() {
    const m = this.data.messages;
    return { todo: m.filter((x: Message) => this.isTodo(x)).length, unread: m.filter((x: Message) => !x.read).length };
  },

  isTodo(m: Message) { return (m.priority === 'todo' || (m.choices && m.answered == null)) && !m.done; },

  visibleMessages() {
    const q = this.query.trim().toLowerCase();
    return this.data.messages.filter((m: Message) => {
      if (this.filter === 'new' && !m.isNew) return false;
      if (this.filter === 'todo' && !this.isTodo(m)) return false;
      if (this.filter === 'unread' && m.read) return false;
      return !q || (m.subject + m.from.name).toLowerCase().includes(q);
    });
  },

  redraw: null,   // 메시지함 화면이 떠 있으면 다시 그리는 함수 (screens/Portal.tsx)
  renderMessages() { if (this.redraw) this.redraw(); },

  open(id: string) {
    const m = this.data.messages.find((x: Message) => x.id === id);
    if (!m) return;
    m.read = true;
    this.openId = id;
    this.renderMessages();
  },

  // 이번 주(월~일): 경기 · 스크림 · 대회 시작 · 훈련
  week(today: string, team: Team, weeks: number = 1) {
    const dow = (Fmt.parse(today).getDay() + 6) % 7, mon = $.Store.addDays(today, -dow);
    const scr = $.App.state.scrims || [];
    return Array.from({ length: 7 * weeks }, (_: any, j) => {
      const i = j % 7;
      j = j - i; // 주 시작 오프셋
      const date = $.Store.addDays(mon, j + i), events: any[] = [];
      const m = $.Schedule.matches.find((x) => (x.t1 === team.id || x.t2 === team.id) && x.t.slice(0, 10) === date);
      if (m) events.push({ type: 'match', label: `vs ${$.Schedule.opponent(m, team.id)!.short}` });
      scr.filter((s) => s.status === 'accepted' && s.on === date).forEach((s) => events.push({ type: 'scrim', label: `스크림 vs ${($.Schedule.team(s.team) || {}).short}` }));
      $.Schedule.eventsFor(team.league).filter((e: LeagueEvent) => e.start === date && !e.past).forEach((e: LeagueEvent) => events.push({ type: 'event', label: e.label }));
      if (!m && i < 6) events.push({ type: 'training', label: '팀 훈련' });
      return { date, events };
    });
  },
};

// ---------- js/portal.js ----------
export const Fmt: Dict = {
  DOW: ['일', '월', '화', '수', '목', '금', '토'],
  _pc: new Map(),
  parse(s: string) { const k = s.slice(0, 10); let t = this._pc.get(k); if (t === undefined) { const [y, m, d] = k.split('-').map(Number); t = new Date(y!, m! - 1, d).getTime(); if (this._pc.size > 20000) this._pc.clear(); this._pc.set(k, t); } return new Date(t); },
  dow(s: string) { return this.DOW[this.parse(s).getDay()]; },
  date(s: string) { return `${s.slice(0, 4)}.${s.slice(5, 7)}.${s.slice(8, 10)} (${this.dow(s)})`; },
  /** 오늘과 반년 넘게 떨어진 날짜에는 연도를 붙인다 ('새 만료일은 11월 16일'이 올해인지 내년인지 알 수 없던 것) */
  dayLabel(s: string) { const d = this.parse(s), now = $.Clock.today(), y = now && s.slice(0, 4) !== String(now).slice(0, 4) && Math.abs(this.daysBetween(now, s)) > 183 ? `${s.slice(0, 4)}년 ` : ''; return `${y}${d.getMonth() + 1}월 ${d.getDate()}일 (${this.dow(s)})`; },
  _ms(s: string) { const k = s.slice(0, 10), t = this._pc.get(k); if (t !== undefined) return t; this.parse(s); return this._pc.get(k); },   // 날짜 객체를 만들지 않고 기억해 둔 값만 (결과 같음)
  daysBetween(a: string, b: string) { return Math.round((this._ms(b) - this._ms(a)) / 864e5); },
  dateTime(s: string) { return `${this.dayLabel(s)} ${s.slice(11, 16)}`; },
};

// ---------- js/portal.js ----------
export const Icons = (() => {
  const svg = (d: string, extra: string = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return {
    search: svg('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4'),
    checks: svg('M2 13l4 4L16 7M12 15l2 2 8-10'),
    role: {
      coach: svg('M8 6h8M12 3v3M6 10a6 6 0 1 0 12 0H6zM9 21h6'),
      analyst: svg('M4 20V10M10 20V4M16 20v-7M22 20H2'),
      scout: svg('M3 11a4 4 0 1 0 8 0 4 4 0 0 0-8 0zM13 11a4 4 0 1 0 8 0 4 4 0 0 0-8 0zM11 11h2M5 7l2-3h2M19 7l-2-3h-2'),
      board: svg('M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6'),
      media: svg('M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3'),
      player: svg('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0'),
    },
    morale: svg('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01'),
    event: {
      match: svg('M5 19L19 5M14 5h5v5M5 5l5 5M14 14l5 5'),
      scrim: svg('M4 12h16M12 4v16'),
      training: svg('M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12'),
      event: svg('M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z'),
    },
  };
})();

// js/stubs.js 자리
export function install1() {

}
// js/portal.js 자리
export function install2() {
$.Views['portal-overview'] = (el: HTMLElement) => Portal.render(el);
}
