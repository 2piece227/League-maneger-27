// 아직 구현하지 않은 기능의 자리(stub). 레이아웃 확정 후 하나씩 채운다.

const Data = {
  // data/*.json(수집 결과)을 읽고, 없으면 목업으로 대체한다.
  async loadDatabase() {
    const db = { leagues: MOCK.leagues, teams: MOCK.teams, history: { worlds: MOCK.worldsHistory }, source: 'mock' };
    try {
      const get = f => fetch('data/' + f).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
      const [t, p, h, o, c, cl, at, au, rp, ra, tn, cm, ca2, spn, pot, stv, au2, loyj] = await Promise.all([get('teams.json'), get('players.json'), get('history.json'), get('overrides.json').catch(() => ({})), get('custom.json').catch(() => ({})), get('cl.json').catch(() => ({ teams: [], players: [] })), get('attributes.json').catch(() => ({ players: {} })), get('attributes-auto.json').catch(() => ({ players: {} })), get('reputation.json').catch(() => ({})), get('reputation-auto.json').catch(() => ({ players: {} })), get('tenures.json').catch(() => ({ join: {} })), get('coaches.json').catch(() => ({})), get('coaches-auto.json').catch(() => ({})), get('sponsors.json').catch(() => ({})), get('potential.json').catch(() => ({ players: {} })), get('stove-2027.json').catch(() => null), get('attributes-auto-v2.json').catch(() => null), get('loyalty.json').catch(() => null)]);
      { const R = c.roles || {}; [...(p.players || []), ...((cl && cl.players) || [])].forEach(x => { if (R[x.id] && x.role !== 'COACH') x.role = R[x.id]; if (x.role !== 'COACH' && !G.ROLES.includes(x.role)) x.role = G.role(x.role) || x.role; }); }   // 포지션 보정 (data/custom.json roles)
      Fame.load(rp, ra, tn); Coach.load(cm, ca2); Fin.load(spn);   // 실제 스폰서 명단 (js/finance.js)   // 코치 능력치 · 특성 (js/coaches.js)
      Squad.POT = pot.players || {};
      if (typeof Persona !== 'undefined') Persona.LOY = (loyj && loyj.players) || {};   // 1.1.0: 실제 경력(한 팀 근속 · 팀을 옮긴 횟수)으로 만든 충성도 (tools/loyalty.py)
      if (typeof Stove !== 'undefined') Stove.load(stv, (cl && cl.teams) || []);   // 1.1.0: 2027 스토브리그 공식 흐름 (js/stove.js)   // 1.1.0: 2군 기록 기반 잠재력 (tools/attr-auto.py)
      this.sheet = { ...(au.players || {}), ...(at.players || {}) }; // 수동 산정표가 자동 산정보다 우선
      this.sheets = { old: this.sheet, v2: au2 && au2.players ? { ...au2.players, ...(at.players || {}) } : null };   // 1.1.0 새 커리어(attrV2)는 리그 보정을 다시 한 능력치 (useSheet)
      db.teams = this.mergeTeams(t.teams, p.players, o.teams || {});
      db.free = this.freeTeam(c.freeAgents || []);
      Contract.stars = c.stars || {};
      this.attachCl(db.teams, cl);
      this.applyMilitary([...db.teams, db.free], c.military || {});
      this.milNew = ((c.military || {}).exemptNew) || [];   // 새 커리어부터만 면제 (Game.start가 세이브의 병역 기록에 넣는다)
      db.history.worlds = MOCK.worldsHistory.map(w => ({ ...w, logo: (h.worldsLogos || {})[w.page || w.team] || ((db.teams || []).find(t => t.name === w.team) || {}).logo || null, photo: (h.worldsPhotos || {})[w.year] || w.photo0 || null }));
      db.source = 'scraped';
    } catch (e) {
      console.info('[data] 수집 데이터 없음 → 목업 사용', e.message);
    }
    // 능력치: 수동 산정표(attributes.json) → 기록 자동 산정(attributes-auto.json, tools/attr-auto.py) → 없으면 평가 점수 근처로 선수별 고정 생성
    const sheet = this.sheet || {};
    [...db.teams, ...(db.free ? [db.free] : [])].forEach(t => t.players.forEach(p => {
      if (p.role === 'COACH') return;
      if (sheet[p.id]) p.attributes = Attributes.fromSheet(sheet[p.id], p.role);
      else if (!p.attributes) { const ca = Attributes.caFor(Contract.score(p, t), p.role); p.attributes = Attributes.generate(p.role, ca, ca, Squad.rng('at:' + p.id)); delete p._sc; }
      p.ovr = Attributes.overall(p.attributes, p.role);
    }));
    Squad._teams = db.teams;   // 생성 선수 이름이 실제 선수와 겹치지 않게
    db.teams.forEach(t => { (t.cl || []).forEach(p => Squad.initCl(p)); Squad.fillSecond(t); });
    return db;
  },

  // 커리어에 들어갈 때: 새 커리어(attrV2)면 새 능력치표로 바꿔 다시 읽는다. 예전 세이브는 그대로 (커리어를 바꾸면 페이지를 새로 읽으므로 한 번만 바뀐다)
  useSheet() {
    // 커리어 밖(타이틀 · 팀 선택 · 선수 목록)은 새 커리어가 쓸 새 능력치표로 보여 준다 (예전에는 시작 전 화면만 예전 값이라 '인스파 76'처럼 헷갈렸다)
    const S = this.sheets, inCareer = !!(App.state && App.state.teamId), want = S && S.v2 && (inCareer ? App.state.attrV2 : true) ? 'v2' : 'old';
    if (!S || (this._sheetOn || 'old') === want) return false;
    this._sheetOn = want; this.sheet = S[want];
    const seen = new Set();
    App.db.teams.forEach(t => {
      [...(t._base ? t._base.players : []), ...t.players].forEach(p => { if (seen.has(p) || p.role === 'COACH' || !this.sheet[p.id]) return; seen.add(p); p.attributes = Attributes.fromSheet(this.sheet[p.id], p.role); p.ovr = Attributes.overall(p.attributes, p.role); delete p.pa; });
      [...(t._base ? t._base.cl : []), ...(t.cl || [])].forEach(p => { if (seen.has(p) || p.role === 'COACH') return; seen.add(p); Squad.initCl(p); });
    });
    if (!inCareer) App.db.teams.forEach(t => G.ROLES.forEach(r => { const L = t.players.filter(p => p.role === r); if (L.length < 2) return; const best = L.reduce((a, b) => ((b.ovr || 0) > (a.ovr || 0) ? b : a)); L.forEach(p => { p.sub = p !== best; }); }));   // 커리어 밖 화면: 포지션별 OVR 1위를 주전으로 표시 (순서는 그대로 · 커리어에 들어가면 Squad.apply가 다시 정한다)
    (App.db.free ? App.db.free.players : []).forEach(p => { if (!seen.has(p) && p.role !== 'COACH' && this.sheet[p.id]) { p.attributes = Attributes.fromSheet(this.sheet[p.id], p.role); p.ovr = Attributes.overall(p.attributes, p.role); } });
    return true;
  },

  mergeTeams(teams, players, overrides) {
    const seen = new Set();
    players = players.filter(p => { if (seen.has(p.id)) { console.warn('[data] 두 팀에 같은 선수', p.id, p.team); return false; } seen.add(p.id); return true; });
    return teams.map(t => {
      const o = overrides[t.sourcePage] || {};
      const team = {
        ...t,
        fame: Fame.cfg.teams[t.id] != null ? Fame.cfg.teams[t.id] : null,
        rep: Fame.cfg.teams[t.id] != null ? Fame.stars(Fame.cfg.teams[t.id]) : o.rep || 2,   // 별(1~5)은 팀 평판(0~100)에서
        fin: o.fin || 2,
        color: o.color || '#5a6a8a',
        tags: o.tags || [],
      };
      team.boardGoal = MOCK.boardGoals[team.rep];
      team.budget = MOCK.budgetLabel(team.league, team.fin);
      const people = players.filter(p => p.team === t.id).map(p => Ident.fill({ ...p }, { level: 'first', league: t.league })).map(p => ({   // 생년월일 · 본명이 없으면 가상 신상 (js/identity.js)
        ...p,
        contractEnd: p.contractEnd || this.guessContract(p, t),
        age: this.ageOn(p.birthdate, Clock.today()),
        sub: false,
      }));
      team.staff = people.filter(p => p.role === 'COACH');
      team.players = people.filter(p => p.role !== 'COACH');
      MOCK.markSubs(team.players);
      return team;
    });
  },

  // 2군(LCK CL) 실명 로스터: 1군 팀에 t.cl(선수) · t.clTeam(팀 정보) · t.clStaff 로 붙인다. 1군과 겹치는 선수는 1군에 둔다.
  attachCl(teams, cl) {
    const main = new Set(teams.flatMap(t => [...t.players, ...(t.staff || [])].map(p => p.id)));
    teams.forEach(t => { t.cl = []; t.clStaff = []; });
    const seen = new Set();   // 한 선수는 한 팀 2군에만 (0.4.2: 데이터에 두 팀 2군으로 겹친 선수가 있으면 계약 장부가 한 명만 처리해, 다른 팀 쪽은 '계약 만료'인 채로 몇 년씩 남았다 — fishone · 0909)
    (cl.teams || []).forEach(ct => {
      const t = teams.find(x => x.id === ct.parent); if (!t) return;
      t.clTeam = { ...ct, color: t.color };
      cl.players.filter(p => p.team === ct.id && !main.has(p.id) && !seen.has(p.id) && seen.add(p.id)).forEach(p => {
        const q = Ident.fill({ ...p, team: t.id, contractEnd: p.contractEnd || this.guessContract(p, t), sub: false, level: 'cl' }, { level: 'cl', league: t.league }); q.age = this.ageOn(q.birthdate, Clock.today());
        (q.role === 'COACH' ? t.clStaff : t.cl).push(q);
      });
    });
  },

  // 소속팀 없는 선수(직접 추가). 팀 목록에는 넣지 않고 '무소속' 가상 팀으로 묶는다.
  freeTeam(list) {
    const people = list.map(p => Ident.fill({ ...p, team: 'free', free: true, contractEnd: null, sub: false })).map(p => ({ ...p, age: this.ageOn(p.birthdate, Clock.today()) }));
    return { id: 'free', name: '무소속', short: '무소속', league: null, color: '#4a5568', rep: 1, fin: 2, tags: [], players: people.filter(p => p.role !== 'COACH'), staff: people.filter(p => p.role === 'COACH') };
  },

  // 한국 선수 병역: exempt(면제 — why: ag2022 · ag2026 아시안게임, special 특수 사유, abroad 해외 리그 5년) / served(군필) / none(미필)
  //   예전에는 2군(t.cl) 선수를 빠뜨려 2군 한국 선수에게 병역 정보가 없었다
  applyMilitary(teams, m) {
    const ex = new Set(m.exempt || []), sv = new Set(m.served || []), why = m.why || {};
    teams.forEach(t => [...t.players, ...(t.cl || []), ...(t.staff || [])].forEach(p => {
      if (p.nation !== 'South Korea' || p.role === 'COACH') return;
      p.military = ex.has(p.id) ? 'exempt' : sv.has(p.id) ? 'served' : 'none';
      if (why[p.id]) p.militaryWhy = why[p.id];
    }));
  },

  // 계약 정보가 공개되지 않은 선수: 선수별로 고정된 값으로 채운다 (올해 40% · 내년 40% · 2년 뒤 20%)
  guessContract(p, t) {
    const r = G.rand(p.id, 'contract');
    const y = 2026 + (r < .4 ? 0 : r < .8 ? 1 : 2);
    return `${y}-${t.league === 'LPL' ? '11-17' : '11-16'}`;
  },

  ageOn(birth, date) {
    const b = new Date(birth), d = new Date(date);
    return d.getFullYear() - b.getFullYear() - (d < new Date(d.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
  },
};

// SaveSystem · Settings 는 js/save.js

const Game = {
  // TODO: 커리어 생성 → 시즌 캘린더/메인 화면으로 진입
  // 새 커리어: 이전 커리어의 진행 상태(날짜·경기 결과·메시지·이적…)를 모두 비우고 시작한다.
  // 이미 다른 커리어를 한 번 돌린 페이지면 선수 데이터가 메모리에서 바뀌어 있으므로 페이지를 새로 읽고 시작한다.
  start(manager, team, extra) {   // extra: 처음부터 상태에 넣을 값 (판타지 모드: { fantasy })
    const fresh = { settings: App.state.settings, manager, leagueId: App.state.leagueId || team.league, teamId: team.id, ...(extra || {}) };
    fresh.seed = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
    fresh.cupV2 = true;
    fresh.potV2 = true;
    fresh.attrV2 = true;   // 1.1.0 능력치: 리그 보정 다시 (data/attributes-auto-v2.json) · 해태 특별 잠재력 없음
    fresh.econV2 = true;   // 1.1.0 경제 밸런스: 예산 = 실제 연봉 + 재정 여유 · 완만한 연봉 곡선 · 우승 요구 OVR 90+ · 플옵/리빌딩 약속 (예전 세이브는 예전 방식)
    fresh.life = { mil: Object.fromEntries((Data.milNew || []).map(id => [id, { v: 'exempt', why: 'special' }])) };   // 새 커리어부터 병역 면제 (data/custom.json military.exemptNew: Rich · Teddy)
    fresh.fameV2 = true;   // 1.1.0 구단 명성 관성: 꼭대기일수록 오르내리기 어렵고, 한 해 상승 +15 · 명문 하락 −6까지 (js/fame2.js upT)
    fresh.bud27 = true;    // 예산 기준 연봉 = 2027 로스터 연봉 (js/club.js pay27). 예전 세이브는 시작 로스터 기준 그대로
    fresh.stoveV2 = true;   // 1.1.0 스토브리그: 아무것도 안 건드리면 2027 공식 결과대로 (js/stove.js)   // 1.1.0 잠재력: 2군 기록 기반 + 세이브마다 다른 유망주 (js/squad.js). 예전 세이브는 예전 방식   // LCK컵 새 그룹 드래프트 · 그룹 대항전 (js/cupdraft.js). 예전 세이브는 예전 방식
    if (App.careerActive) return SaveSystem.restart({ state: fresh });
    App.state = fresh;
    App.careerActive = true;
  },
  // TODO: 브라우저에서는 창을 닫을 수 없는 경우가 많다. 데스크톱 래핑 시 교체.
  quit() {
    window.close();
  },
};

// 메인 게임 화면(포털)의 버튼 자리
const GameStubs = {
  advanceDay() { Engine.continue(); },
  // TODO: 기능 연결 — 메시지 읽음 상태 저장
  markAllRead() {},
  // TODO: 기능 연결 — 할 일 메시지에서 해당 화면/처리로 이동
  // 할 일 메시지 → 관련 화면으로 (메시지 제목 키워드 기준)
  handleMessageTask(id) {
    const m = (Portal.data.messages || []).find(x => x.id === id);
    if (m) m.done = true;
    if (m && m.link) { Router.go(m.link === 'club' ? 'club-history' : m.link); return; }
    const s = m ? m.subject + ' ' + m.body : '';
    const map = [[/예산|재정/, 'club-finance'], [/계약 만료|재계약|면담/, 'roster-contracts'], [/FA|영입|스카우트/, 'recruit-fa'],
      [/로스터 등록/, 'roster-first-team'], [/결산|리포트/, 'match-history'], [/콜업|유망주|2군/, 'roster-challengers'],
      [/스폰서/, 'club-sponsors'], [/패치/, 'match-meta'], [/루머|상대/, 'match-opponent']];
    const hit = map.find(([re]) => re.test(s));
    Router.go(hit ? hit[1] : 'portal-messages');
  },
  // TODO: 기능 연결 — 선수 프로필 화면으로 이동
  openPlayerProfile(id) { Player.open(id); },
  // TODO: 기능 연결 — 재계약 협상 화면
  openContractTalks(id) { Player.contractModal(id); },
};
