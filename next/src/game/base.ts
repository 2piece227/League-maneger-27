// 자료 · 커리어 시작 · 포털 · 날짜 표기 · 아이콘 (3.0.0 7단계): 옛 js/stubs.js + portal.js
//   Data(나이 · 자료 읽기) · Game(새 커리어) · Portal(자료 준비 · 개요 화면) · Fmt(날짜) · Icons. 화면(Views · render)은 10단계
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { Dict } from '../engine/types';
let $: any = {};
export const ENV = ['$', '$$', 'App', 'Attributes', 'Champions', 'Clock', 'Coach', 'Contract', 'Engine', 'Fame', 'Fin', 'G', 'Ident', 'Inbox', 'Links', 'MOCK', 'Mastery', 'Persona', 'Player', 'Results', 'Roster', 'Router', 'SaveSystem', 'Schedule', 'Season', 'Sim', 'SoloQ', 'Squad', 'Store', 'Stove', 'UI', 'Views'] as const;
export function link(env: any) { $ = env; }

// ---------- js/stubs.js ----------
export const Data: Dict = {
  // data/*.json(수집 결과)을 읽고, 없으면 목업으로 대체한다.
  async loadDatabase() {
    const db: Dict = { leagues: $.MOCK.leagues, teams: $.MOCK.teams, history: { worlds: $.MOCK.worldsHistory }, source: 'mock' };
    try {
      const get = (f: any) => fetch('data/' + f).then((r: any) => { if (!r.ok) throw new Error(f); return r.json(); });
      const [t, p, h, o, c, cl, at, au, rp, ra, tn, cm, ca2, spn, pot, stv, au2, loyj] = await Promise.all([get('teams.json'), get('players.json'), get('history.json'), get('overrides.json').catch(() => ({})), get('custom.json').catch(() => ({})), get('cl.json').catch(() => ({ teams: [], players: [] })), get('attributes.json').catch(() => ({ players: {} })), get('attributes-auto.json').catch(() => ({ players: {} })), get('reputation.json').catch(() => ({})), get('reputation-auto.json').catch(() => ({ players: {} })), get('tenures.json').catch(() => ({ join: {} })), get('coaches.json').catch(() => ({})), get('coaches-auto.json').catch(() => ({})), get('sponsors.json').catch(() => ({})), get('potential.json').catch(() => ({ players: {} })), get('stove-2027.json').catch(() => null), get('attributes-auto-v2.json').catch(() => null), get('loyalty.json').catch(() => null)]);
      { const R = c.roles || {}; [...(p.players || []), ...((cl && cl.players) || [])].forEach((x: any) => { if (R[x.id] && x.role !== 'COACH') x.role = R[x.id]; if (x.role !== 'COACH' && !$.G.ROLES.includes(x.role)) x.role = $.G.role(x.role) || x.role; }); }   // 포지션 보정 (data/custom.json roles)
      $.Fame.load(rp, ra, tn); $.Coach.load(cm, ca2); $.Fin.load(spn);   // 실제 스폰서 명단 (js/finance.js)   // 코치 능력치 · 특성 (js/coaches.js)
      $.Squad.POT = pot.players || {};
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
      db.history.worlds = $.MOCK.worldsHistory.map((w: any) => ({ ...w, logo: (h.worldsLogos || {})[w.page || w.team] || ((db.teams || []).find((t: any) => t.name === w.team) || {}).logo || null, photo: (h.worldsPhotos || {})[w.year] || w.photo0 || null }));
      db.source = 'scraped';
    } catch (e: any) {
      console.info('[data] 수집 데이터 없음 → 목업 사용', e.message);
    }
    // 능력치: 수동 산정표(attributes.json) → 기록 자동 산정(attributes-auto.json, tools/attr-auto.py) → 없으면 평가 점수 근처로 선수별 고정 생성
    const sheet = this.sheet || {};
    [...db.teams, ...(db.free ? [db.free] : [])].forEach((t: any) => t.players.forEach((p: any) => {
      if (p.role === 'COACH') return;
      if (sheet[p.id]) p.attributes = $.Attributes.fromSheet(sheet[p.id], p.role);
      else if (!p.attributes) { const ca = $.Attributes.caFor($.Contract.score(p, t), p.role); p.attributes = $.Attributes.generate(p.role, ca, ca, $.Squad.rng('at:' + p.id)); delete p._sc; }
      p.ovr = $.Attributes.overall(p.attributes, p.role);
    }));
    $.Squad._teams = db.teams;   // 생성 선수 이름이 실제 선수와 겹치지 않게
    db.teams.forEach((t: any) => { (t.cl || []).forEach((p: any) => $.Squad.initCl(p)); $.Squad.fillSecond(t); });
    return db;
  },

  // 커리어에 들어갈 때: 새 커리어(attrV2)면 새 능력치표로 바꿔 다시 읽는다. 예전 세이브는 그대로 (커리어를 바꾸면 페이지를 새로 읽으므로 한 번만 바뀐다)
  useSheet() {
    // 커리어 밖(타이틀 · 팀 선택 · 선수 목록)은 새 커리어가 쓸 새 능력치표로 보여 준다 (예전에는 시작 전 화면만 예전 값이라 '인스파 76'처럼 헷갈렸다)
    const S = this.sheets, inCareer = !!($.App.state && $.App.state.teamId), want = S && S.v2 && (inCareer ? $.App.state.attrV2 : true) ? 'v2' : 'old';
    if (!S || (this._sheetOn || 'old') === want) return false;
    this._sheetOn = want; this.sheet = S[want];
    const seen = new Set();
    $.App.db.teams.forEach((t: any) => {
      [...(t._base ? t._base.players : []), ...t.players].forEach((p: any) => { if (seen.has(p) || p.role === 'COACH' || !this.sheet[p.id]) return; seen.add(p); p.attributes = $.Attributes.fromSheet(this.sheet[p.id], p.role); p.ovr = $.Attributes.overall(p.attributes, p.role); delete p.pa; });
      [...(t._base ? t._base.cl : []), ...(t.cl || [])].forEach((p: any) => { if (seen.has(p) || p.role === 'COACH') return; seen.add(p); $.Squad.initCl(p); });
    });
    if (!inCareer) $.App.db.teams.forEach((t: any) => $.G.ROLES.forEach((r: any) => { const L = t.players.filter((p: any) => p.role === r); if (L.length < 2) return; const best = L.reduce((a: any, b: any) => ((b.ovr || 0) > (a.ovr || 0) ? b : a)); L.forEach((p: any) => { p.sub = p !== best; }); }));   // 커리어 밖 화면: 포지션별 OVR 1위를 주전으로 표시 (순서는 그대로 · 커리어에 들어가면 Squad.apply가 다시 정한다)
    ($.App.db.free ? $.App.db.free.players : []).forEach((p: any) => { if (!seen.has(p) && p.role !== 'COACH' && this.sheet[p.id]) { p.attributes = $.Attributes.fromSheet(this.sheet[p.id], p.role); p.ovr = $.Attributes.overall(p.attributes, p.role); } });
    return true;
  },

  mergeTeams(teams: any, players: any, overrides: any) {
    const seen = new Set();
    players = players.filter((p: any) => { if (seen.has(p.id)) { console.warn('[data] 두 팀에 같은 선수', p.id, p.team); return false; } seen.add(p.id); return true; });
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
      const people = players.filter((p: any) => p.team === t.id).map((p: any) => $.Ident.fill({ ...p }, { level: 'first', league: t.league })).map((p: any) => ({   // 생년월일 · 본명이 없으면 가상 신상 (js/identity.js)
        ...p,
        contractEnd: p.contractEnd || this.guessContract(p, t),
        age: this.ageOn(p.birthdate, $.Clock.today()),
        sub: false,
      }));
      team.staff = people.filter((p: any) => p.role === 'COACH');
      team.players = people.filter((p: any) => p.role !== 'COACH');
      $.MOCK.markSubs(team.players);
      return team;
    });
  },

  // 2군(LCK CL) 실명 로스터: 1군 팀에 t.cl(선수) · t.clTeam(팀 정보) · t.clStaff 로 붙인다. 1군과 겹치는 선수는 1군에 둔다.
  attachCl(teams: any, cl: any) {
    const main = new Set(teams.flatMap((t: any) => [...t.players, ...(t.staff || [])].map((p: any) => p.id)));
    teams.forEach((t: any) => { t.cl = []; t.clStaff = []; });
    const seen = new Set();   // 한 선수는 한 팀 2군에만 (0.4.2: 데이터에 두 팀 2군으로 겹친 선수가 있으면 계약 장부가 한 명만 처리해, 다른 팀 쪽은 '계약 만료'인 채로 몇 년씩 남았다 — fishone · 0909)
    (cl.teams || []).forEach((ct: any) => {
      const t = teams.find((x: any) => x.id === ct.parent); if (!t) return;
      t.clTeam = { ...ct, color: t.color };
      cl.players.filter((p: any) => p.team === ct.id && !main.has(p.id) && !seen.has(p.id) && seen.add(p.id)).forEach((p: any) => {
        const q = $.Ident.fill({ ...p, team: t.id, contractEnd: p.contractEnd || this.guessContract(p, t), sub: false, level: 'cl' }, { level: 'cl', league: t.league }); q.age = this.ageOn(q.birthdate, $.Clock.today());
        (q.role === 'COACH' ? t.clStaff : t.cl).push(q);
      });
    });
  },

  // 소속팀 없는 선수(직접 추가). 팀 목록에는 넣지 않고 '무소속' 가상 팀으로 묶는다.
  freeTeam(list: any) {
    const people = list.map((p: any) => $.Ident.fill({ ...p, team: 'free', free: true, contractEnd: null, sub: false })).map((p: any) => ({ ...p, age: this.ageOn(p.birthdate, $.Clock.today()) }));
    return { id: 'free', name: '무소속', short: '무소속', league: null, color: '#4a5568', rep: 1, fin: 2, tags: [], players: people.filter((p: any) => p.role !== 'COACH'), staff: people.filter((p: any) => p.role === 'COACH') };
  },

  // 한국 선수 병역: exempt(면제 — why: ag2022 · ag2026 아시안게임, special 특수 사유, abroad 해외 리그 5년) / served(군필) / none(미필)
  //   예전에는 2군(t.cl) 선수를 빠뜨려 2군 한국 선수에게 병역 정보가 없었다
  applyMilitary(teams: any, m: any) {
    const ex = new Set(m.exempt || []), sv = new Set(m.served || []), why = m.why || {};
    teams.forEach((t: any) => [...t.players, ...(t.cl || []), ...(t.staff || [])].forEach((p: any) => {
      if (p.nation !== 'South Korea' || p.role === 'COACH') return;
      p.military = ex.has(p.id) ? 'exempt' : sv.has(p.id) ? 'served' : 'none';
      if (why[p.id]) p.militaryWhy = why[p.id];
    }));
  },

  // 계약 정보가 공개되지 않은 선수: 선수별로 고정된 값으로 채운다 (올해 40% · 내년 40% · 2년 뒤 20%)
  guessContract(p: any, t: any) {
    const r = $.G.rand(p.id, 'contract');
    const y = 2026 + (r < .4 ? 0 : r < .8 ? 1 : 2);
    return `${y}-${t.league === 'LPL' ? '11-17' : '11-16'}`;
  },

  ageOn(birth: any, date: any) {
    const b = new Date(birth), d = new Date(date);
    return d.getFullYear() - b.getFullYear() - (d < new Date(d.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
  },
};

// ---------- js/stubs.js ----------
export const Game: Dict = {
  // TODO: 커리어 생성 → 시즌 캘린더/메인 화면으로 진입
  // 새 커리어: 이전 커리어의 진행 상태(날짜·경기 결과·메시지·이적…)를 모두 비우고 시작한다.
  // 이미 다른 커리어를 한 번 돌린 페이지면 선수 데이터가 메모리에서 바뀌어 있으므로 페이지를 새로 읽고 시작한다.
  start(manager: any, team: any, extra: any) {   // extra: 처음부터 상태에 넣을 값 (판타지 모드: { fantasy })
    const fresh: Dict = { settings: $.App.state.settings, manager, leagueId: $.App.state.leagueId || team.league, teamId: team.id, ...(extra || {}) };
    fresh.seed = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
    fresh.cupV2 = true;
    fresh.potV2 = true;
    fresh.attrV2 = true;   // 1.1.0 능력치: 리그 보정 다시 (data/attributes-auto-v2.json) · 해태 특별 잠재력 없음
    fresh.econV2 = true;   // 1.1.0 경제 밸런스: 예산 = 실제 연봉 + 재정 여유 · 완만한 연봉 곡선 · 우승 요구 OVR 90+ · 플옵/리빌딩 약속 (예전 세이브는 예전 방식)
    fresh.life = { mil: Object.fromEntries((Data.milNew || []).map((id: any) => [id, { v: 'exempt', why: 'special' }])) };   // 새 커리어부터 병역 면제 (data/custom.json military.exemptNew: Rich · Teddy)
    fresh.fameV2 = true;   // 1.1.0 구단 명성 관성: 꼭대기일수록 오르내리기 어렵고, 한 해 상승 +15 · 명문 하락 −6까지 (js/fame2.js upT)
    fresh.bud27 = true;    // 예산 기준 연봉 = 2027 로스터 연봉 (js/club.js pay27). 예전 세이브는 시작 로스터 기준 그대로
    fresh.stoveV2 = true;   // 1.1.0 스토브리그: 아무것도 안 건드리면 2027 공식 결과대로 (js/stove.js)   // 1.1.0 잠재력: 2군 기록 기반 + 세이브마다 다른 유망주 (js/squad.js). 예전 세이브는 예전 방식   // LCK컵 새 그룹 드래프트 · 그룹 대항전 (js/cupdraft.js). 예전 세이브는 예전 방식
    if ($.App.careerActive) return $.SaveSystem.restart({ state: fresh });
    $.App.state = fresh;
    $.App.careerActive = true;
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
  openPlayerProfile(id: any) { $.Player.open(id); },
  // TODO: 기능 연결 — 재계약 협상 화면
  openContractTalks(id: any) { $.Player.contractModal(id); },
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
      this.data = await fetch('data/mock/portal.json').then((r: any) => r.json());
    } catch (e: any) {
      console.warn('[portal] 목업 로드 실패', e);
      this.data = { date: $.Clock.START, team: { short: '?', color: '#555' }, messages: [], week: [], standings: { rows: [] }, soloRank: [] };
    }
    return this.data;
  },

  // 상단 바 배지와 날짜. 선택한 팀이 있으면 그 팀 기준으로 목업을 실제 팀·선수 이름으로 바꾼다.
  setTeam(team: any) {
    this.ready = this._setTeam(team);
    return this.ready;
  },

  async _setTeam(team: any) {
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
        const blg = $.App.db.teams.find((x: any) => x.id === 'bilibili-gaming'), kn = $.Player.find('knight-zhuo-ding');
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
    $.$$('.tb-date').forEach((el: any) => el.textContent = Fmt.date(this.data.date));
  },

  // 목업 수치는 그대로 두고, 팀·선수 자리만 내 리그의 실제 팀과 내 로스터로 채운다.
  // TODO: 기능 연결 — 실제 시즌 진행 데이터로 교체
  localize(raw: any, team: any) {
    const d = JSON.parse(JSON.stringify(raw));
    d.date = $.Clock.today();
    const league = $.App.db.teams.filter((t: any) => t.league === team.league);
    const order = raw.standings.rows.map((r: any) => r.team.short);
    const rank = (t: any) => { const i = order.indexOf(t.short); return i < 0 ? 99 : i; };
    const sorted = [...league].sort((a: any, b: any) => rank(a) - rank(b) || b.rep - a.rep);
    d.standings.rows = sorted.map((t: any, i: any) => {
      const r = raw.standings.rows[i] || { w: 2, l: 16, setDiff: -26 };
      return { rank: i + 1, team: t, w: r.w, l: r.l, setDiff: r.setDiff };
    });
    const others = sorted.filter((t: any) => t.id !== team.id);
    // 다음 경기: 시즌 일정에서 내 팀의 첫 경기
    const nm = team.id && $.Schedule.matches.length ? $.Schedule.upcoming(team.id, d.date) : null;
    const opp = (nm && $.Schedule.opponent(nm, team.id)) || others[1] || others[0];
    const opp2 = others.find((t: any) => t !== opp) || opp;
    if (nm) {
      const ev = $.Schedule.eventOf(nm);
      const ord = $.Schedule.orderLabel(nm);
      Object.assign(d.nextMatch, { datetime: nm.t, competition: `${ev.label}${nm.tab ? ' · ' + $.G.tab(nm.tab) : ''}${ord ? ' · ' + ord : ''} · Bo${nm.bo}`, home: nm.t1 === team.id, matchId: nm.id });
    } else if ($.Schedule.events.length) {
      // 아직 공개된 경기가 없음: 첫 대회와 일정 발표 예정일
      d.nextMatch.pending = { event: $.Schedule.firstEvent(team.league), release: $.Schedule.nextRelease(team.league, d.date) };
    }
    const scrim = others.filter((t: any) => t !== opp && t !== opp2);
    d.nextMatch.opponent = { ...opp, rank: sorted.indexOf(opp) + 1 };

    const starters = team.players.filter((p: any) => !p.sub);
    const byRole = (r: any) => starters.find((p: any) => p.role === r) || starters[0] || { name: '선수' };
    // 2군 유망주: 챌린저스에서 가장 잘하는 선수 (없으면 그 메시지는 빼고 시작한다)
    const sub = (team.cl || []).slice().sort((a: any, b: any) => (b.ovr || 0) - (a.ovr || 0))[0];
    d.soloRank = d.soloRank.map((s: any) => ({ ...s, p: byRole(s.role), player: byRole(s.role).name }));
    const staff = team.staff || [];
    // 스토브: 30일 안에 계약이 끝나는 선수
    const soon = Fmt.parse(d.date).getTime() + 30 * 864e5;
    const expiring = team.players.filter((p: any) => p.contractEnd && Fmt.parse(p.contractEnd).getTime() <= soon);
    const tok: Dict = {
      exp1: (expiring[0] || byRole('TOP')).name, expN: expiring.length,
      expList: expiring.length ? expiring.map((p: any) => `· ${p.name} (${$.G.ROLE_KO[p.role] || '코치'}) — ${p.contractEnd.replace(/-/g, '.')} 만료`).join('\n') : '· 해당 선수 없음',
      opp: opp.name, oppShort: opp.short, opp2: opp2.name, opp2Short: opp2.short,
      s1: (scrim[0] || opp).short, s2: (scrim[1] || opp2).short,
      pTOP: byRole('TOP').name, pMID: byRole('MID').name,
      sub: sub ? sub.name : '',
      coach: (staff[0] || {}).name || '수석', coach2: (staff[1] || staff[0] || {}).name || '2군',
      season: $.Schedule.season(), prevSeason: $.Schedule.season() - 1,
      league: team.league, cl: ({ LCK: 'LCK CL', LPL: 'LDL', LEC: 'EMEA Masters', LCS: 'NACL' } as Dict)[team.league] || '2군 리그',
    };
    const P: Dict = { '이(가)': ['이', '가'], '을(를)': ['을', '를'], '은(는)': ['은', '는'], '과(와)': ['과', '와'], '(으)로': ['으로', '로'] };
    const fill = (o: any) => JSON.parse(JSON.stringify(o).replace(/\{(\w+)\}(이\(가\)|을\(를\)|은\(는\)|과\(와\)|\(으\)로)?/g, (m: any, k: any, j: any) => k in tok ? JSON.stringify(j ? $.Sim.josa(String(tok[k]), ...P[j]) : String(tok[k])).slice(1, -1) : m));
    d.messages = fill(d.messages.filter((m: any) => sub || !JSON.stringify(m).includes('{sub}')));
    d.week = this.week(d.date, team);
    d.nextMatch.competition = fill(d.nextMatch.competition);
    d.standings.competition = fill(d.standings.competition || '');
    d.challengers.lastResult = fill(d.challengers.lastResult);
    d.messages.forEach((m: any) => {
      if (m.from.role === 'player') m.from.photo = (team.players.find((p: any) => p.name === m.from.name) || {}).photo;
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
    if (!rows.length) rows = $.App.db.teams.filter((x: any) => x.league === t.league).sort((a: any, b: any) => $.Season.power(b) - $.Season.power(a)).map((x: any) => ({ t: x, w: 0, l: 0, sw: 0, sl: 0 }));
    d.standings.rows = rows.map((r: any, i: any) => ({ rank: i + 1, team: r.t, w: r.w, l: r.l, setDiff: r.sw - r.sl }));
    d.standings.competition = cur.name;
    if (d.nextMatch && d.nextMatch.opponent) {
      const o = d.nextMatch.opponent, i = rows.findIndex((r: any) => r.t.id === o.id);
      o.rank = i < 0 ? null : i + 1;
      d.nextMatch.form = $.Results.forTeam(o.id).slice(-5).map((m: any) => $.Results.won(m, o.id) ? 'W' : 'L');
    }
  },
  // 솔랭 순위·콜업 추천: 솔랭 모델(SoloQ)과 실제 2군 로스터 기준
  liveSolo(d: any) {
    const t = $.Roster.team(); if (!t) return;
    try {
      const lad = $.SoloQ.build().ladder, ids = new Set(t.players.map((p: any) => p.id));
      d.soloRank = lad.filter((a: any) => a.player && ids.has(a.player.id)).slice(0, 5).map((a: any) => ({ p: a.player, player: a.player.name, role: a.role, tier: `${a.rank}위`, lp: a.lpNow, change: a.delta }));
    } catch (e: any) { d.soloRank = []; }
    const cl = (t.cl || []).filter((p: any) => p.role !== 'COACH').sort((a: any, b: any) => (b.ovr || 0) - (a.ovr || 0))[0];
    if (d.challengers) d.challengers.callUp = cl ? { player: cl.name, role: cl.role, p: cl, reason: `2군 최고 OVR ${cl.ovr || '-'}` } : { player: '추천할 2군 선수 없음', role: '', p: null, reason: '' };
  },
  async render(el: any) {
    await this.ready;
    const d = await this.load();
    await Promise.all([$.Results.load(), $.Mastery.load(), $.Champions.load()]); this.liveStandings(d); this.liveSolo(d);
    el.innerHTML = `
      <div class="portal">
        ${$.App.state.unemployed ? `<div class="card un-banner"><b>무직 — 구직 중</b><span>${Fmt.dayLabel($.App.state.unemployed.since)} 해임. 커리어 › 다른 팀 보기에서 이력서를 낼 수 있습니다.</span><a class="btn-primary" href="#career-other-teams">다른 팀 보기</a></div>` : ''}
        <section class="msg-panel panel" id="msg-panel"></section>
        <aside class="portal-cards">
          ${this.cardNextMatch(d)}
          ${this.cardStandings(d)}
          ${this.cardSoloRank(d)}
          ${this.cardChallengers(d)}
          ${this.cardWeek(d)}
        </aside>
      </div>`;
    this.renderMessages();
  },

  // ---------- 메시지 ----------
  counts() {
    const m = this.data.messages;
    return { todo: m.filter((x: any) => this.isTodo(x)).length, unread: m.filter((x: any) => !x.read).length };
  },

  isTodo(m: any) { return (m.priority === 'todo' || (m.choices && m.answered == null)) && !m.done; },

  visibleMessages() {
    const q = this.query.trim().toLowerCase();
    return this.data.messages.filter((m: any) => {
      if (this.filter === 'new' && !m.isNew) return false;
      if (this.filter === 'todo' && !this.isTodo(m)) return false;
      if (this.filter === 'unread' && m.read) return false;
      return !q || (m.subject + m.from.name).toLowerCase().includes(q);
    });
  },

  renderMessages() {
    const panel = $.$('#msg-panel');
    if (!panel) return;
    if (this.openId) { this.renderDetail(panel); return; }

    const c = this.counts();
    const chips = [['all', '전체'], ['new', '새 메시지'], ['todo', `할 일 (${c.todo})`], ['unread', `안 읽음 (${c.unread})`]];
    const list = this.visibleMessages();
    const groups: Dict = {};
    list.forEach((m: any) => (groups[m.date] = groups[m.date] || []).push(m));

    panel.innerHTML = `
      <div class="msg-head">
        <h2>메시지</h2>
        <div class="chips">${chips.map(([k, l]: any) => `<button class="chip ${this.filter === k ? 'on' : ''}" data-filter="${k}">${l}</button>`).join('')}</div>
        <div class="msg-tools">
          <button class="icon-btn" id="msg-search-btn" title="검색">${Icons.search}</button>
          <button class="icon-btn" id="msg-readall" title="모두 읽음">${Icons.checks}</button>
        </div>
      </div>
      <div class="msg-search ${this.searchOpen ? 'open' : ''}"><input id="msg-search" placeholder="제목·보낸 사람 검색" value="${$.UI.esc(this.query)}"></div>
      <div class="msg-list">
        ${Object.keys(groups).length ? Object.entries(groups).map(([date, ms]: any) => `
          <div class="msg-day">${Fmt.dayLabel(date)}</div>
          ${ms.map((m: any) => `
            <button class="msg-row pr-${m.done ? 'normal' : m.priority} ${m.read ? '' : 'unread'}" data-id="${m.id}">
              <span class="msg-dot"></span>
              <span class="msg-icon">${this.senderIcon(m)}</span>
              <span class="msg-text"><small>${$.UI.esc(m.from.name)}</small><b>${$.UI.esc(m.subject)}</b></span>
              <span class="msg-meta">${m.priority === 'urgent' ? '<i class="flag">!</i>' : ''}<time>${m.time}</time></span>
            </button>`).join('')}`).join('') : '<p class="msg-empty">해당하는 메시지가 없습니다.</p>'}
      </div>`;

    $.$$('.chip', panel).forEach((b: any) => b.onclick = () => { this.filter = b.dataset.filter; this.renderMessages(); });
    $.$$('.msg-row', panel).forEach((b: any) => b.onclick = () => this.open(b.dataset.id));
    $.$('#msg-readall', panel).onclick = () => { this.data.messages.forEach((m: any) => m.read = true); GameStubs.markAllRead(); this.renderMessages(); };
    $.$('#msg-search-btn', panel).onclick = () => { this.searchOpen = !this.searchOpen; this.renderMessages(); if (this.searchOpen) $.$('#msg-search').focus(); };
    $.$('#msg-search', panel).oninput = (e: any) => {
      this.query = e.target.value;
      const pos = e.target.selectionStart;
      this.renderMessages();
      const input = $.$('#msg-search');
      input.focus();
      input.setSelectionRange(pos, pos);
    };
  },

  senderIcon(m: any) {
    const ic = (Icons.role as Dict)[m.from.role] || Icons.role.coach;
    return m.from.photo ? $.UI.img(m.from.photo, 'msg-face', ic) : ic;
  },

  open(id: any) {
    const m = this.data.messages.find((x: any) => x.id === id);
    if (!m) return;
    m.read = true;
    this.openId = id;
    this.renderMessages();
  },

  renderDetail(panel: any) {
    const m = this.data.messages.find((x: any) => x.id === this.openId);
    panel.innerHTML = `
      <div class="msg-detail pr-${m.priority}">
        <button class="btn-ghost btn-sm" id="msg-back">← 목록으로</button>
        <div class="md-head">
          <span class="msg-icon lg">${this.senderIcon(m)}</span>
          <div>
            <h2>${$.UI.esc(m.subject)}</h2>
            <div class="md-from">${$.UI.esc(m.from.name)} · ${Fmt.dayLabel(m.date)} ${m.time}</div>
          </div>
        </div>
        ${m.done ? '<div class="md-badge done">처리함</div>' : m.priority !== 'normal' ? `<div class="md-badge">${m.priority === 'urgent' ? '긴급' : '할 일'}</div>` : ''}
        <div class="md-body">${$.Links.text(m.body).split('\n\n').map((p: any) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('')}</div>
        ${this.detailActions(m)}
      </div>`;
    $.$$('.md-choice', panel).forEach((b: any) => b.onclick = () => { $.Inbox.answer(m.id, +b.dataset.i); this.renderMessages(); });
    const go = $.$('#msg-go');
    if (go) go.onclick = () => { $.Router.go(m.link === 'club' ? 'club-history' : m.link); };
    $.$('#msg-back').onclick = () => { this.openId = null; this.renderMessages(); };
    const act = $.$('#msg-act');
    if (act) act.onclick = () => GameStubs.handleMessageTask(m.id);
  },

  // 선택지 / 고른 결과 / 처리하기 / 바로가기
  detailActions(m: any) {
    if (m.expired) return '<div class="md-answer"><small>지나간 제안</small><b>답하지 않아 기한이 지났습니다</b></div>';
    if (m.choices && m.answered == null) return `${m.ctx && m.ctx.on && !m.required ? `<small class="md-due">답변 기한: ${+m.ctx.on.slice(5, 7)}월 ${+m.ctx.on.slice(8)}일까지${m.ctx.on === $.Clock.today() ? ' (오늘)' : ''}</small>` : ''}
      <div class="md-choices">${m.choices.map((c: any, i: any) => `<button class="md-choice" data-i="${i}">${$.UI.esc(c.label)}</button>`).join('')}</div>`;
    if (m.choices) return `
      <div class="md-answer"><small>내 선택</small><b>${$.UI.esc(m.choices[m.answered].label)}</b>
        ${m.reply ? `<p>${$.UI.esc(m.reply)}</p>` : ''}${m.fxText ? `<span class="md-fx">${$.UI.esc(m.fxText)}</span>` : ''}</div>
      ${m.link ? '<div class="md-actions"><button class="btn-ghost btn-sm" id="msg-go">관련 화면으로</button></div>' : ''}`;
    if (m.priority === 'todo' && !m.done) return '<div class="md-actions"><button class="btn-primary btn-sm" id="msg-act">처리하기</button></div>';
    if (m.link) return '<div class="md-actions"><button class="btn-ghost btn-sm" id="msg-go">관련 화면으로</button></div>';
    return '';
  },

  // 이번 주(월~일): 경기 · 스크림 · 대회 시작 · 훈련
  week(today: any, team: any, weeks: any = 1) {
    const dow = (Fmt.parse(today).getDay() + 6) % 7, mon = $.Store.addDays(today, -dow);
    const scr = $.App.state.scrims || [];
    return Array.from({ length: 7 * weeks }, (_: any, j: any) => {
      const i = j % 7;
      j = j - i; // 주 시작 오프셋
      const date = $.Store.addDays(mon, j + i), events: any[] = [];
      const m = $.Schedule.matches.find((x: any) => (x.t1 === team.id || x.t2 === team.id) && x.t.slice(0, 10) === date);
      if (m) events.push({ type: 'match', label: `vs ${$.Schedule.opponent(m, team.id).short}` });
      scr.filter((s: any) => s.status === 'accepted' && s.on === date).forEach((s: any) => events.push({ type: 'scrim', label: `스크림 vs ${($.Schedule.team(s.team) || {}).short}` }));
      $.Schedule.eventsFor(team.league).filter((e: any) => e.start === date && !e.past).forEach((e: any) => events.push({ type: 'event', label: e.label }));
      if (!m && i < 6) events.push({ type: 'training', label: '팀 훈련' });
      return { date, events };
    });
  },

  // ---------- 카드 ----------
  badge(t: any, cls: any = '') {
    return $.G.team(t, cls);
  },

  cardNextMatch(d: any) {
    const n = d.nextMatch;
    if (!n) return '';
    if (n.pending) {
      const e = n.pending.event, r = n.pending.release;
      return `
      <div class="card">
        <div class="card-head"><h3>다음 경기</h3>${e ? `<span class="dday num">개막 D-${Fmt.daysBetween(d.date, e.start)}</span>` : ''}<a href="#portal-fixtures">일정</a></div>
        <div class="nm-pending">
          <b>일정 발표 전</b>
          ${e ? `<span>${$.UI.esc(e.label)} · ${Fmt.dayLabel(e.start)} 개막</span>` : ''}
          ${r ? `<small>${$.UI.esc(r.short)} 대진·일정은 ${Fmt.dayLabel(r.pub)}경 발표 예정</small>` : ''}
        </div>
      </div>`;
    }
    return `
      <div class="card">
        <div class="card-head"><h3>다음 경기</h3><span class="dday num">D-${Fmt.daysBetween(d.date, n.datetime)}</span><a href="#match-next">자세히</a></div>
        <div class="nm-body">
          ${this.badge(n.opponent, 'lg')}
          <div class="nm-info">
            <b>vs ${$.UI.esc(n.opponent.name)}</b>
            <small>${$.UI.esc(n.competition)}</small>
            <small class="num">${Fmt.dateTime(n.datetime)}</small>
          </div>
        </div>
        <div class="nm-foot">
          <div><span class="k">상대 최근 5경기</span><span class="form">${n.form.map((r: any) => `<i class="${r === 'W' ? 'w' : 'l'}" title="${r === 'W' ? '승' : '패'}"></i>`).join('')}</span></div>
          <div><span class="k">상대 순위</span><b class="num">${n.opponent.rank ? n.opponent.rank + '위' : '-'}</b></div>
        </div>
      </div>`;
  },

  cardStandings(d: any) {
    const rows = d.standings.rows;
    const top = rows.slice(0, 5);
    const mine = rows.find((r: any) => r.team.id === this.myTeamId);
    const list = mine && !top.includes(mine) ? [...top, null, mine] : top;
    return `
      <div class="card">
        <div class="card-head"><h3>리그 순위 <small>${$.UI.esc(d.standings.competition || '')}</small></h3><a href="#match-standings">전체 보기</a></div>
        <table class="mini-table">
          <thead><tr><th>#</th><th>팀</th><th>승</th><th>패</th><th>득실</th></tr></thead>
          <tbody>${list.map((r: any) => r ? `
            <tr class="${r === mine ? 'me' : ''}">
              <td class="num">${r.rank}</td>
              <td><span class="tm-cell">${this.badge(r.team, 'sm')}<span>${$.UI.esc(r.team.name)}</span></span></td>
              <td class="num">${r.w}</td><td class="num">${r.l}</td>
              <td class="num">${r.setDiff > 0 ? '+' : ''}${r.setDiff}</td>
            </tr>` : '<tr class="gap"><td colspan="5">⋯</td></tr>').join('')}</tbody>
        </table>
      </div>`;
  },

  cardSoloRank(d: any) {
    return `
      <div class="card">
        <div class="card-head"><h3>소속 선수 솔랭 순위</h3><a href="#training-soloq">전체</a></div>
        <table class="mini-table">
          <tbody>${d.soloRank.length ? '' : '<tr><td class="ms-none">서버 100위 안에 든 소속 선수가 없습니다</td></tr>'}${d.soloRank.map((p: any) => `
            <tr>
              <td><span class="tm-cell">${p.p ? $.G.face(p.p, 'pl-ph xs') + $.G.ovr(p.p) : ''}<b>${$.UI.esc(p.player)}</b></span></td>
              <td>${$.G.pos(p.role)}</td>
              <td class="tier">${p.tier} <span class="num">${p.lp.toLocaleString()} LP</span></td>
              <td class="num delta ${p.change > 0 ? 'up' : p.change < 0 ? 'down' : ''}">${p.change > 0 ? '▲' + p.change : p.change < 0 ? '▼' + -p.change : '–'}</td>
            </tr>`).join('')}</tbody>
        </table>
      </div>`;
  },

  cardChallengers(d: any) {
    const c = d.challengers;
    if (!c) return '';
    const r = c.lastResult;
    return `
      <div class="card">
        <div class="card-head"><h3>챌린저스 소식</h3><a href="#roster-challengers">2군 보기</a></div>
        <div class="cl-line"><span class="res ${r.win ? 'w' : 'l'}">${r.win ? '승' : '패'}</span>
          ${$.UI.esc(r.competition)} vs ${$.UI.esc(r.opponent)} <b class="num">${r.score}</b></div>
        <div class="cl-line"><span class="k">콜업 추천</span>${c.callUp.p ? $.G.face(c.callUp.p, 'pl-ph xs') + $.G.ovr(c.callUp.p) : ''}<b>${$.UI.esc(c.callUp.player)}</b> ${c.callUp.role ? $.G.pos(c.callUp.role) : ''}
          <small>${$.UI.esc(c.callUp.reason)}</small></div>
      </div>`;
  },

  cardWeek(d: any) {
    return `
      <div class="card">
        <div class="card-head"><h3>이번 주</h3><a href="#portal-calendar">캘린더</a></div>
        <div class="week">${d.week.map((day: any) => `
          <div class="wk-day ${day.date === d.date ? 'today' : ''}">
            <div class="wk-dow">${Fmt.dow(day.date)}</div>
            <div class="wk-num num">${+day.date.slice(8)}</div>
            <div class="wk-ev">${day.events.map((e: any) => `<i class="ev ev-${e.type}" title="${$.UI.esc(e.label)}">${(Icons.event as Dict)[e.type] || ''}</i>`).join('')}</div>
          </div>`).join('')}</div>
        <div class="wk-legend"><span><i class="ev ev-match">${Icons.event.match}</i>경기</span><span><i class="ev ev-scrim">${Icons.event.scrim}</i>스크림</span><span><i class="ev ev-training">${Icons.event.training}</i>훈련</span><span><i class="ev ev-event">${Icons.event.event}</i>이벤트</span></div>
      </div>`;
  },
};

// ---------- js/portal.js ----------
export const Fmt: Dict = {
  DOW: ['일', '월', '화', '수', '목', '금', '토'],
  _pc: new Map(),
  parse(s: any) { const k = s.slice(0, 10); let t = this._pc.get(k); if (t === undefined) { const [y, m, d] = k.split('-').map(Number); t = new Date(y, m - 1, d).getTime(); if (this._pc.size > 20000) this._pc.clear(); this._pc.set(k, t); } return new Date(t); },
  dow(s: any) { return this.DOW[this.parse(s).getDay()]; },
  date(s: any) { return `${s.slice(0, 4)}.${s.slice(5, 7)}.${s.slice(8, 10)} (${this.dow(s)})`; },
  dayLabel(s: any) { const d = this.parse(s); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${this.dow(s)})`; },
  _ms(s: any) { const k = s.slice(0, 10), t = this._pc.get(k); if (t !== undefined) return t; this.parse(s); return this._pc.get(k); },   // 날짜 객체를 만들지 않고 기억해 둔 값만 (결과 같음)
  daysBetween(a: any, b: any) { return Math.round((this._ms(b) - this._ms(a)) / 864e5); },
  dateTime(s: any) { return `${this.dayLabel(s)} ${s.slice(11, 16)}`; },
};

// ---------- js/portal.js ----------
export const Icons = (() => {
  const svg = (d: any, extra: any = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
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
$.Views['portal-overview'] = (el: any) => Portal.render(el);
}
