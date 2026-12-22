// 레거시 모드 (3.0.0 BETA): 과거 시즌(지금은 2022)부터 시작하는 커리어
// 게임 엔진은 그대로 쓰고 데이터만 바꾼다. 레거시 커리어일 때는 data/X 대신 data/past/<연도>/X 를 읽는다 (tools/past-build.py가 만든다).
// - 어느 데이터를 읽을지는 페이지를 읽을 때 정한다: 미뤄 둔 커리어(sessionStorage lm27.pending)의 legacy 값, 없으면 이 탭의 lm27.legacyDb
// - 일정: 틀(season-template)의 날짜를 364일 당기고 baseYear를 하나 줄여 두었으므로, 게임의 첫 시즌이 실제 날짜 그대로 나온다.
//   첫 시즌은 실제 대진 그대로(팀 재배치 없음), 그다음 해부터는 같은 틀에 팀을 새로 배치한다
// - 데이터가 다른 세이브를 불러오면 페이지를 새로 읽어 맞는 데이터로 들어간다
// - 국제대회: MSI(리그당 2팀 · 조별 리그 → 럼블 → 4강) · 월즈(리그당 4팀 · 조별 리그 → 8강). 방식은 data/past/<연도>/intl.json
// - 실제 타임라인: 신인은 실제 데뷔 날 실제 팀으로(debuts.json), 선수는 실제 마지막 해 시즌 결산 때 은퇴(retire.json),
//   챔피언은 실제 출시일 3주 뒤부터 대회에서 고를 수 있다. AI 팀 선수는 스토브리그 때 실제 다음 시즌 팀으로(moves.json)
// - 그해 경기: 오브젝트(Legacy.era), 프로 기록 메타 · 매치업 · 빌드, 월즈 패치 아이템(data/past/<연도>/items.json · item-stats.json, 효과 js/items-past.js), 피어리스는 2025년부터
// - 해가 바뀌면 그해 자료로 바꾼다(data/past/era/<연도>/, 2022~2025. 2026년부터는 지금 자료). 신화 아이템 지속 효과는 2022 · 2023년만
// 아직 없는 것: 2015 · 2017 · 2020 시작
const Legacy = {
  KEY: 'lm27.legacyDb',
  V: '2612221',   // data/past/<연도>/ 자료를 바꾸면 올린다 (캐시 갱신)
  YEARS: [2022],
  Y: 0,
  // 베타 빌드에서만 (lm27.party 정식 주소도 LM_BETA가 켜져 있어 LM_SITE로 가른다) · 로컬 시험
  allowed() { return (!!window.LM_BETA && !window.LM_SITE) || /^(localhost|127\.0\.0\.1)$/.test(location.hostname); },
  // data/ 에서 레거시 데이터로 바꿔 읽는 파일
  FILES: ['teams.json', 'players.json', 'cl.json', 'attributes.json', 'attributes-auto.json', 'attributes-auto-v2.json', 'potential.json',
    'reputation.json', 'reputation-auto.json', 'tenures.json', 'overrides.json', 'custom.json', 'loyalty.json', 'traits.json', 'season-template.json', 'sponsors.json', 'champion-pools.json', 'careers.json', 'coaches-auto.json'],
  // 연도별 경기 자료: 지금 게임 연도의 프로 경기 기록 · 밴픽 메타 · 그해 월즈 패치 아이템 (data/past/era/<연도>/, tools/past-champ.py). 2026년부터는 지금 게임 자료
  ERA_FILES: ['champ-stats.json', 'draft-model.json', 'items.json', 'item-stats.json'],
  ERA_YEARS: [2022, 2023, 2024, 2025],
  eraY: 0,
  eraOf(y) { const L = this.ERA_YEARS.filter(e => e <= y); return y >= 2026 ? 0 : L.length ? L[L.length - 1] : this.ERA_YEARS[0]; },
  // 게임 날짜가 바뀐 연도로 들어가면 그해 자료로 다시 읽는다
  syncEra() {
    const e = this.eraOf(+String(Clock.today()).slice(0, 4)); if (e === this.eraY) return false;
    this.eraY = e; if (typeof ItemsPast !== 'undefined') ItemsPast.y = e;
    [typeof Stats !== 'undefined' && Stats, typeof CStats !== 'undefined' && CStats].forEach(O => { if (!O) return; const p0 = O._p || Promise.resolve(); O._p = p0.catch(() => null).then(() => { O._p = null; return O.load(); }); });
    return true;
  },
  EMPTY: ['stove-2027.json'],
  GONE: ['soloq-meta.json'],   // 2026 솔로 랭크 메타는 없는 것으로 (메타 = 그해 프로 밴픽률만)   // 2027 스토브리그 공식 흐름은 끈다 (Stove.load가 result 없으면 꺼짐). results-<기준 연도>.json(실제 결과 기록)도 빈 것으로
  DROP: ['worlds-playin'],   // 월즈 플레이-인은 치르지 않는다 (지금 게임과 같이 리그마다 4팀이 바로 본선)
  FILES2: ['sponsors.json'],
  LAG: 21,   // 새 챔피언: 출시 후 이 날수가 지나야 대회에서 고를 수 있다
  DEB: [], LAST: {}, INTL: {}, MIL: {},

  // 페이지를 읽을 때 한 번: 어느 해 데이터인지
  detect() {
    let y = 0, pend = false;
    try { const s = sessionStorage.getItem(SaveSystem.PENDING); if (s) { pend = true; const p = Store.unpack(s); y = +(((p || {}).state || {}).legacy || {}).start || 0; } } catch (e) {}
    if (!pend) { try { y = +sessionStorage.getItem(this.KEY) || 0; } catch (e) {} }
    this.Y = this.allowed() && this.YEARS.includes(y) ? y : 0;
    try { this.Y ? sessionStorage.setItem(this.KEY, String(this.Y)) : sessionStorage.removeItem(this.KEY); } catch (e) {}
    return this.Y;
  },
  on() { return !!this.Y; },
  // 데이터를 바꿔 페이지를 새로 읽는다 (타이틀에서 모드 전환)
  //   go: 새로 읽은 뒤 바로 할 일('new' = 새 커리어 …). 있으면 인트로 없이 일반 모드처럼 바로 그 화면으로 간다
  GO: 'lm27.legacyGo',
  switchTo(y, go) {
    try { y ? sessionStorage.setItem(this.KEY, String(y)) : sessionStorage.removeItem(this.KEY); sessionStorage.removeItem(SaveSystem.PENDING); go ? sessionStorage.setItem(this.GO, go) : sessionStorage.removeItem(this.GO); } catch (e) {}
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    location.reload();
  },
  stateY(st) { return +((st && st.legacy) || {}).start || 0; },
  // 그해 오브젝트 규칙 (null = 지금 게임 그대로). herald: [등장, 사라짐] 초, heraldRe: [이 시각 전에 잡으면, 이만큼 뒤 다시]
  era(y) { return y && y <= 2023 ? { grubs: false, herald: [480, 1185], heraldRe: [825, 360] } : null; },

  // ── 컨셉: 추천 팀 · 시즌 목표 (목표는 어느 팀으로든 도전할 수 있다) ──
  CONCEPT: {
    2022: { title: 'DRX 미라클런', line: '중요한 건 꺾이지 않는 마음', team: 'kiwoom-drx',
      why: '실제 2022년: LCK 4번 시드로 월즈에 나가 플레이-인부터 우승까지',
      goal: 'LCK 4번 시드로 월즈 우승', seat: 'LCK4' },
  },
  concept() { return this.CONCEPT[this.Y] || null; },
  // 목표 달성: 그해 월즈 우승 + 그 월즈 출전 자리가 목표 자리
  goalCheck(today) {
    const C = this.concept(), st = App.state; if (!C || !st.teamId || (st.lgGoal || {}).done) return;
    const cy = +today.slice(0, 4), id = `${cy}:worlds`, my = st.teamId;
    if ((st.champs || {})[id] !== my) return;
    const seat = Object.entries((st.lgSeat || {})[id] || {}).find(([, t]) => t === my);
    if (!seat || seat[0] !== C.seat) return;
    st.lgGoal = { done: today };
    const t = Roster.team();
    Inbox.push({ from: { name: '구단주', role: 'board' }, subject: `레거시 목표 달성: ${C.goal}`, body: `${C.line}. ${Sim.josa(t ? t.name : '우리 팀', '이', '가')} ${cy} 월즈를 ${C.seat.replace('LCK', 'LCK ')}번 시드로 우승했습니다. 레거시 모드 ${this.Y} 목표를 이뤘습니다.` });
    Market.post(`[레거시] ${C.line} — ${t ? t.short : ''}, ${C.seat.replace('LCK', 'LCK ')}번 시드 월즈 우승`, `${C.goal}. ${cy}년 기적의 주인공이 탄생했습니다.`, null);
  },

  // ── 국제대회 ──
  // 출전 자리(LCK1 …): MSI = 스프링 순위, 월즈 = 서머 우승 · 준우승 + 지역 결승 통과 2팀(LCK · LPL), 나머지 리그는 서머 플레이오프 순위
  worldsSeeds(lg, e) {
    const f = b => Schedule.events.find(x => x.year === e.year && x.base === b), po = f(lg.toLowerCase() + '-summerpo') || f(lg.toLowerCase() + '-champ'), rf = f(lg.toLowerCase() + '-rf');
    if (!po || !Season.done(po.id)) return null;
    const R = Season.ranking(po);
    if (!rf) return [...new Set([...R, ...Season.byPower(lg)])];
    if (!Season.done(rf.id)) return null;
    const ms = Season.byTime(Season.bracket(rf.id)), q = [ms[0] && Season.winner(ms[0]), ms[2] && Season.winner(ms[2])];
    return [...new Set([...R.slice(0, 2), ...q, ...R, ...Season.byPower(lg)].filter(Boolean))];
  },
  seats(e) {
    const C = (App.state.lgSeat ||= {}); if (C[e.id]) return C[e.id];
    if (!Season.sourcesDone(e)) return null;
    const S = {};
    for (const lg of ['LCK', 'LPL', 'LEC', 'LCS']) {
      const L = e.base === 'worlds' ? this.worldsSeeds(lg, e) : Season.leagueRank(lg, e.year, e.start); if (!L) return null;
      L.slice(0, 4).forEach((id, i) => { S[lg + (i + 1)] = id; });
    }
    return (C[e.id] = S);
  },
  // 끝난 단계의 순위 자리: A1 = A조 1위, S1 = 럼블 1위
  places(e) {
    const ms = Season.evMatches(e.id), P = {}, g = ms.filter(m => m.x && m.x.st === 'g'), r = ms.filter(m => m.x && m.x.st === 'r');
    if (!g.length || !g.every(m => m.dead || Season.rec(m))) return P;
    [...new Set(g.map(m => m.x.g))].forEach(k => Season.standings(g.filter(m => m.x.g === k && !m.dead), null).forEach((id, i) => { P[k + (i + 1)] = id; }));
    if (r.length && r.every(m => m.dead || Season.rec(m))) Season.standings(r.filter(m => !m.dead), null).forEach((id, i) => { P['S' + (i + 1)] = id; });
    return P;
  },
  // 조별 리그 · 럼블 경기에 팀을 채운다 (토너먼트는 연결표 + wireSeeds)
  fill(e) {
    const ms = Season.evMatches(e.id).filter(m => m.x && m.x.st !== 'k'); if (!ms.length) return;
    let S, P;
    ms.forEach(m => {
      const r = Season.rec(m); if (r && r.t1) { m.t1 = r.t1; m.t2 = r.t2; m.open = false; return; }
      const src = m.x.st === 'g' ? (S ??= this.seats(e)) : (P ??= this.places(e));
      const a = src && src[m.x.a], b = src && src[m.x.b];
      if (a && b && a !== b) { m.t1 = a; m.t2 = b; m.open = false; }
    });
  },

  // ── 신인 등장 ──
  makeDebut(d, today) {
    const r = Squad.rng((App.state.seed || '') + ':deb:' + d.id), role = d.role;
    const ca = Attributes.caFor(d.ovr, role), pa = Attributes.caFor(Math.max(d.ovr + 1, d.pot || d.ovr + 6), role);
    const p = { id: d.id, name: d.name, realName: d.realName || '', nativeName: d.nativeName || '', role, nation: d.nation || '', photo: null, team: 'free', free: true, contractEnd: null, sub: false,
      debut: d.join, attributes: Attributes.generate(role, ca, pa, r) };
    if (d.birthdate) p.birthdate = d.birthdate;
    if (p.nation === 'South Korea') p.military = (this.MIL.exempt || []).includes(d.id) ? 'exempt' : 'none';
    Ident.fill(p, { ref: today, age: 18 + Math.floor(r() * 2), level: 'cl' }); p.age = Data.ageOn(p.birthdate, today);
    p.ovr = Attributes.overall(p.attributes, role); if (Math.abs(p.ovr - d.ovr) > 1) Squad.scaleTo(p, d.ovr);
    p.pa = null; Squad.rate(p, 50);
    return p;
  },
  // ── 실제 이적 ──
  // 다음 시즌 실제 소속이 있으면: 같은 팀이면 계약을 그 시즌까지 늘리고, 다른 팀이면 옮긴다. 우리 팀 선수 · 우리 팀으로 오는 이동은 건드리지 않는다
  MOVES: {},
  realMoves(ny, today) {
    const done = (App.state.lgMv ||= {}); if (done[ny]) return; done[ny] = true;
    const my = App.state.teamId, end = `${ny}-11-16`, news = [];
    Object.entries(this.MOVES).forEach(([id, M]) => {
      const dest = M[String(ny)]; if (!dest) return;
      const h = Player.find(id); if (!h || h.t.id === my || Life.gone(id) || h.p.role === 'COACH') return;
      const cl = dest.endsWith(':cl'), tid = cl ? dest.slice(0, -3) : dest; if (tid === my) return;
      const t = App.db.teams.find(x => x.id === tid); if (!t) return;
      const c = Contract.of(h.p, h.t) || {};
      if (h.t.id === tid) { if (!c.end || c.end < end) Contract.put(id, { ...c, end }, 'renew'); if (!cl && h.p.level === 'cl') Contract.st().moves[id] = tid; return; }
      let o = null; try { o = Market.deal(h.p, t, 1, 'fa'); } catch (e) {}
      Contract.put(id, { ...(o || c), salary: (o && o.salary) || c.salary || .5, end: o && o.end && o.end > end ? o.end : end, option: null, promise: null }, 'sign');
      Contract.st().moves[id] = cl ? tid + ':cl' : tid;
      if (!h.t.free && h.t.id !== 'free' && !cl && (h.p.ovr || 0) >= 82) news.push([h.p, h.t, t]);
    });
    Squad.apply();
    news.sort((a, b) => (b[0].ovr || 0) - (a[0].ovr || 0)).slice(0, 8).forEach(([p, f, t]) => Market.post(`[오피셜] ${p.name}, ${f.short} → ${t.short}`, `${G.ROLE_KO[p.role] || ''} ${Sim.josa(p.name, '이', '가')} ${f.name}을 떠나 ${t.name}에 합류합니다.`, p.id, 3));
  },

  debutTick(today) {
    if (!App.state.teamId || !App.db || !App.db.free) return null;
    const S = (App.state.lgDeb ||= {}), due = this.DEB.filter(d => d.join <= today && !S[d.id]); if (!due.length) return null;
    due.forEach(d => { S[d.id] = this.makeDebut(d, today); });
    Squad.apply();   // FA 명단에 넣고 (Life.pre 다음에 붙인다) 실제 데뷔 팀과 계약
    const my = App.state.teamId, mine = [], big = [];
    due.forEach(d => {
      const t = d.team && App.db.teams.find(x => x.id === d.team), h = Player.find(d.id); if (!t || !h) return;
      let c = null; try { c = Market.deal(h.p, t, 1, 'fa'); } catch (e) {}
      const end = `${+d.join.slice(0, 4) + (d.lvl === 'first' ? 1 : 2)}-11-16`;
      Contract.put(d.id, { ...(c || {}), salary: (c && c.salary) || .5, end, option: null }, 'sign');
      Contract.st().moves[d.id] = d.lvl === 'cl' ? t.id + ':cl' : t.id;
      if (t.id === my) mine.push(h.p); else if ((d.pot || 0) >= 88 || d.lvl === 'first') big.push([h.p, t]);
    });
    Squad.apply();
    big.slice(0, 6).forEach(([p, t]) => Market.post(`[오피셜] ${t.short}, 신인 ${p.name} 영입`, `${t.name}이 ${p.role} ${p.name}과 계약했습니다.`, p.id, 2));
    if (mine.length) Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `신인 ${mine.map(p => p.name).join(' · ')} 합류`, link: 'roster-challengers',
      body: `${mine.map(p => `${p.name}(${p.role})`).join(', ')} 선수가 우리 구단과 첫 계약을 맺었습니다. 선수단 화면에서 확인해 주세요.` });
    return null;
  },
};

(() => {
  if (typeof SaveSystem === 'undefined') return;
  const Y = Legacy.detect();

  // ── 세이브: 데이터가 다르면 새로 읽어서 들어간다 ──
  const load = SaveSystem.load.bind(SaveSystem);
  SaveSystem.load = function (k) {
    k = String(k); const kk = k.startsWith(this.PRE) ? k : this.fz() ? this.FZ : this.ckey(this.cid(), k), s = Store.get(kk);
    if (s && s.state && Legacy.stateY(s.state) !== Legacy.Y) { this.restart({ state: s.state }); return true; }
    return load(k);
  };
  const snap = SaveSystem.snapshot.bind(SaveSystem);
  SaveSystem.snapshot = function () { const d = snap(), y = Legacy.stateY(App.state); if (y) { d.label = `[레거시 ${y}] ` + d.label; d.legacy = y; } return d; };

  if (!Y) return;   // ---- 여기부터 레거시 데이터일 때만 ----
  document.documentElement.classList.add('legacy');

  // 데이터 파일 바꿔 읽기
  const F = new Set(Legacy.FILES), E = new Set(Legacy.EMPTY), of = window.fetch.bind(window);
  window.fetch = function (u, o) {
    if (typeof u === 'string') {
      const m = /^(?:\.\/)?data\/([\w.-]+\.json)(\?.*)?$/.exec(u);
      if (m && Legacy.GONE.includes(m[1])) return Promise.resolve(new Response('', { status: 404 }));
      if (m && (E.has(m[1]) || /^results-\d+\.json$/.test(m[1]))) return Promise.resolve(new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }));
      if (m && F.has(m[1])) u = `data/past/${Y}/${m[1]}?v=${Legacy.V || 1}`;
      else if (m && Legacy.eraY && Legacy.ERA_FILES.includes(m[1])) u = `data/past/era/${Legacy.eraY}/${m[1]}?v=${Legacy.V || 1}`;
    }
    return of(u, o);
  };

  // 이 파일보다 먼저 읽기 시작한 자료는 다시 읽는다 (프로 경기 기록 · 아이템 능력치 · 선수 챔피언 기록)
  //   (먼저 시작한 읽기가 끝난 다음에 다시 읽어야 늦게 끝난 옛 자료가 덮어쓰지 않는다)
  Legacy.eraY = Legacy.eraOf(Y); [typeof Stats !== 'undefined' && Stats, typeof CStats !== 'undefined' && CStats, typeof Mastery !== 'undefined' && Mastery].forEach(O => { if (O && O._p) { const p0 = O._p; O._p = p0.catch(() => null).then(() => { O._p = null; return O.load(); }); } });

  // 시작일: 그해 1월 1일 (스토브리그 막바지)
  Clock.START = `${Y}-01-01`;

  // 일정
  Schedule.EXTRA = [];   // Road to EWC(2026 이벤트) 없음
  Schedule.DROP = [...new Set([...Schedule.DROP, ...Legacy.DROP])];
  const sl = Schedule.load.bind(Schedule);
  Legacy._br = of(`data/past/${Y}/brackets.json?v=${Legacy.V || 1}`).then(r => r.ok ? r.json() : null).catch(() => null).then(d => {
    const B = (d && d.brackets) || {};
    Season._wire = { ...B };   // 2026 연결표 대신 그해 연결표
    // 진출 팀 수: 연결표에 나오는 정규 시즌 순위(R숫자) 중 가장 큰 값
    Object.entries(B).forEach(([id, w]) => { const n = Math.max(0, ...w.m.flat().map(s => (/^R(\d+)$/.exec(s) || [])[1] || 0).map(Number)); if (n) Season.Q[id] = n; });
  });
  // 신인 등장 · 은퇴 시점 · 국제대회 방식 · 병역
  const J = n => of(`data/past/${Y}/${n}.json?v=${Legacy.V || 1}`).then(r => r.ok ? r.json() : null).catch(() => null);
  Legacy._extra = Promise.all([J('debuts'), J('retire'), J('intl'), J('custom'), J('moves')]).then(([d, r, i, c, mv]) => {
    Legacy.DEB = (d && d.players) || []; Legacy.LAST = (r && r.last) || {}; Legacy.INTL = i || {}; Legacy.MIL = (c && c.military) || {}; Legacy.MOVES = (mv && mv.moves) || {};
  });
  Schedule.load = function () { return Promise.all([Legacy._br, Legacy._extra]).then(() => sl()); };
  // 순위 결정전(Tiebreak)은 치르지 않는다 (순위는 승 · 세트 득실 · 전력으로). 일정을 처음 만들 때부터 적용돼야 경기 번호가 바뀌지 않는다
  const DT = { ...Schedule.DROPTAB };
  Schedule.DROPTAB = new Proxy(DT, { get: (o, k) => o[k] || (typeof k === 'string' ? /^Tiebreak/ : undefined) });
  // 첫 시즌(실제 연도)은 실제 대진 그대로
  const bs = Schedule.buildSeason.bind(Schedule);
  Schedule.buildSeason = function (seed, y) {
    const n0 = this.all.length;
    if (y !== this.BASE + 1) bs(seed, y);
    else { const sh = this.shuffle; this.shuffle = a => [...a]; try { bs(seed, y); } finally { this.shuffle = sh; } }
    // 국제대회 경기에 단계 · 자리(x)를 붙인다: 틀의 경기 순서 그대로 (경기 번호를 매기는 순서와 같다)
    const added = this.all.slice(n0);
    this.tpl.events.forEach(e => {
      if (!e.slots.some(x => x.x)) return;
      const D = this.DROPTAB[e.id], sl2 = e.slots.filter(x => !(D && D.test(x.tab || '')));
      added.filter(m => m.event === `${y}:${e.id}`).forEach((m, i) => { m.x = sl2[i] && sl2[i].x; });
    });
  };

  // 국제대회 진행
  const isI = id => { const e = Schedule.byEvent && Schedule.byEvent[id]; return !!(e && Legacy.INTL[e.base]); };
  const br0 = Season.bracket.bind(Season);
  Season.bracket = function (id) { return isI(id) ? this.evMatches(id).filter(m => m.open && !m.dead && m.x && m.x.st === 'k') : br0(id); };   // 토너먼트 경기만 대진으로
  const ws = Season.wireSeeds.bind(Season);
  Season.wireSeeds = function (e, Wd, l) {
    if (Legacy.INTL[e.base]) {
      const C = (App.state.wseed ||= {}); if (C[e.id]) return C[e.id];
      const P = Legacy.places(e), out = {}; let ok = true;
      Wd.m.forEach((pr, i) => pr.forEach((x, j) => { if (/^[WL]\d+$/.test(x)) return; out[i + ':' + j] = P[x]; if (!P[x]) ok = false; }));
      return ok ? (C[e.id] = out) : null;
    }
    // 지역 결승 시드는 서머 플레이오프가 끝난 뒤에 (우승 · 준우승은 월즈 직행)
    if (/-rf$/.test(e.base)) { const po = Schedule.events.find(x => x.year === e.year && x.base === e.league.toLowerCase() + '-summerpo'); if (po && !this.done(po.id)) return null; }
    return ws(e, Wd, l);
  };
  const pl = Season.pool.bind(Season);
  Season.pool = function (e) {
    const L = pl(e); if (!/-rf$/.test(e.base)) return L;
    const po = Schedule.events.find(x => x.year === e.year && x.base === e.league.toLowerCase() + '-summerpo'); if (!po || !this.done(po.id)) return L;
    const D = this.ranking(po).slice(0, 2); return [...D, ...L.filter(id => !D.includes(id))];   // 지역 결승 자리 R3~ = 직행 2팀을 뺀 서머 순위
  };
  const rs = Season.resolve.bind(Season);
  Season.resolve = function () {
    if (App.db && Schedule.all && Schedule.events) { this._em = null; Schedule.events.forEach(e => { if (Legacy.INTL[e.base] && !e.past) { try { Legacy.fill(e); } catch (er) { console.warn('[legacy]', er); } } }); }
    return rs();
  };

  // 신인: 실제 데뷔 날. 잠재력은 실제 커리어 정점 ±2 (지금 게임 2군은 ±3)
  Engine.on(today => { if (App.state.legacy) { try { Legacy.debutTick(today); } catch (e) { console.warn('[legacy] 신인', e); } } });
  // 실제 이적: 월즈 결승 사흘 뒤(결산 · 은퇴 다음) AI 팀 선수를 다음 시즌 실제 팀으로 (계약 만료 처리보다 먼저)
  Engine.on(today => { if (!App.state.legacy || !Schedule.tpl) return; const cy = +today.slice(0, 4); if (today !== Store.addDays(Schedule.worldsEnd(cy), 3)) return; try { Legacy.realMoves(cy + 1, today); } catch (e) { console.warn('[legacy] 이적', e); } });
  const lpre = Life.pre.bind(Life);
  Life.pre = function () { lpre(); const F = App.db && App.db.free; if (!F || !F._base) return; const have = new Set(F._base.map(p => p.id)); Object.values(App.state.lgDeb || {}).forEach(p => { if (!have.has(p.id)) F._base.push(p); }); };
  const rate = Squad.rate.bind(Squad);
  Squad.rate = function (p, q) {
    const pv = p && p.pa == null && p.attributes && p.role !== 'COACH' && this.v2() && this.POT[p.id];
    if (pv) { const r = this.rng(this.pkey(p) + ':cl'); p.pa = this.round(Attributes.caFor(Math.min(99, pv + Math.round((r() - .5) * 4)), p.role)); }
    return rate(p, q);
  };
  // 은퇴: 실제 마지막 해의 시즌 결산 때. 실제 기록이 2026년 이후까지 이어지는 선수는 그때까지 은퇴하지 않는다
  const rp = Life.retireP.bind(Life);
  Life.retireP = function (p, t, today) {
    const cy = +String(today).slice(0, 4), L = Legacy.LAST[p.id];
    if (L != null) return cy >= L ? 1 : 0;
    if (/^22-/.test(p.id) && cy < 2026) return 0;
    return rp(p, t, today);
  };
  // 챔피언: 출시일 + LAG일이 지나야 (도감 · 밴픽 모두). 출시 전 챔피언은 목록에서 빠진다
  if (typeof Champions !== 'undefined') {
    let full = Champions.list || null, key = '', cut = null;
    Object.defineProperty(Champions, 'list', { configurable: true,
      get() { if (!full) return full; const d = Clock.today(); if (d !== key) { key = d; const lim = Store.addDays(d, -Legacy.LAG); cut = full.filter(c => !c.releaseDate || c.releaseDate <= lim); } return cut; },
      set(v) { full = v; key = ''; } });
  }
  // 데이터: 신인 잠재력 · 그해 이전 월즈 역사만
  if (typeof Screens !== 'undefined' && Screens.title && Screens.title.CEREMONY) Screens.title.CEREMONY = Screens.title.CEREMONY.filter(c => !c[1] || c[1] < Y);   // 타이틀 우승 사진도 그해 전까지
  const W = (typeof MOCK !== 'undefined' && MOCK.worldsHistory) || []; for (let i = W.length - 1; i >= 0; i--) if (+W[i].year >= Y) W.splice(i, 1);
  const ld = Data.loadDatabase.bind(Data);
  Data.loadDatabase = async function () {
    await Legacy._extra;
    const db = await ld();
    Legacy.DEB.forEach(d => { if (d.pot) Squad.POT[d.id] = d.pot; });
    if (db.history && db.history.worlds) db.history.worlds = db.history.worlds.filter(w => +w.year < Y);
    return db;
  };

  // 2026 방식 대회 설정은 끈다: 같은 이름의 대회(LCS 락인 = 2026 스위스)가 그해 방식과 다르다
  if (typeof Swiss !== 'undefined') Swiss.CFG = {};

  // 아이템 빌드: 그해 시작 아이템 (정글 = 잉걸불 칼 · 우박 칼날, 서폿 = 퀘스트 아이템 첫 단계). 그해 기록이 없는 챔피언(이후 출시)은 같은 포지션 · 같은 유형 챔피언의 빌드
  if (typeof Stats !== 'undefined') {
    const b0 = Stats.build, SUP0 = { 'Shard of True Ice': "Spellthief's Edge", 'Frostfang': "Spellthief's Edge", 'Bulwark of the Mountain': 'Relic Shield', "Targon's Buckler": 'Relic Shield',
      'Pauldrons of Whiterock': 'Steel Shoulderguards', 'Runesteel Spaulders': 'Steel Shoulderguards', 'Black Mist Scythe': 'Spectral Sickle', 'Harrowing Crescent': 'Spectral Sickle' };
    const proxy = {};
    const like = (c, role) => {
      const k = c + '@' + role; if (k in proxy) return proxy[k];
      const ch = Champions.byId[c] || {}, R = new Set(ch.roles || []);
      let best = null, bs = -1;
      (Champions.list || []).forEach(o => { if (o.id === c) return; const x = Stats.champs[Stats.name(o.id)]; if (!x || !(x.roles || {})[role]) return;
        const s = (o.roles || []).filter(r => R.has(r)).length * 1000 + (o.attackType === ch.attackType ? 500 : 0) + (o.damageType === ch.damageType ? 300 : 0) + Math.min(299, x.roles[role].g); if (s > bs) { bs = s; best = o.id; } });
      return (proxy[k] = best);
    };
    Stats.build = function (c, role) {
      const alt = !this.of(c) && like(c, role), B = b0.call(this, alt || c, role);
      if (Legacy.eraY && Legacy.eraY > 2023) return B;   // 2024년부터는 지금과 같은 시작 아이템 (정글 펫 · 세계 지도집)
      if (role === 'JGL') { const ch = Champions.byId[c] || {}; B.start = this.it((ch.roles || []).some(r => ['TANK', 'VANGUARD', 'WARDEN'].includes(r)) ? 'Hailblade' : 'Emberknife') || B.start; }
      else if (role === 'SUP') {
        const x = this.of(alt || c), fin = x && x.items.map(([n]) => n).find(n => SUP0[n]);
        B.sup = (fin && this.it(fin)) || this.it('Shard of True Ice'); B.start = this.it(SUP0[B.sup ? B.sup.n : 'Shard of True Ice']) || B.start;
      }
      return B;
    };
  }

  // 랭킹: 레거시 커리어는 올리지 않는다 (BETA · 2026 커리어와 조건이 달라 같은 표에 섞이지 않게)
  if (typeof Ranking !== 'undefined' && Ranking.mine) { const mn = Ranking.mine; Ranking.mine = function () { return App.state && App.state.legacy ? [] : mn.call(this); }; }

  // 연도별 경기 자료: 세이브를 불러오거나 이어 하면 그 날짜의 연도로, 진행 중에는 해가 바뀌는 날
  ['load', 'resume'].forEach(fn => { const f0 = SaveSystem[fn]; SaveSystem[fn] = function (...a) { const r = f0.apply(this, a); try { if (r && App.state && App.state.legacy) Legacy.syncEra(); } catch (e) { console.warn('[legacy] 연도 자료', e); } return r; }; });
  Engine.on(today => { if (App.state.legacy && today.endsWith('-01-01')) Legacy.syncEra(); });

  // 프리시즌 큰 패치: 2025년까지는 그해 실제 프로 밴픽률이 새 기본 메타 (게임 안 기록과 섞지 않는다). 2026년부터는 게임 규칙
  if (typeof Meta2 !== 'undefined') { const rb = Meta2.rebase; Meta2.rebase = function (Yr) { if (App.state.legacy && Yr <= 2025) { const s = this.st(); s.base = null; (s.hist ||= []).push({ y: Yr, real: true }); return true; } return rb.call(this, Yr); }; }

  // 그해 아이템 효과 (js/items-past.js)
  if (typeof ItemsPast !== 'undefined') { ItemsPast.y = Legacy.eraY; ItemsPast.install(Y); }

  // 피어리스 드래프트는 2025년부터 (그 전에는 같은 시리즈에서도 앞 세트 챔피언을 다시 고를 수 있다)
  const noFL = () => +String(Clock.today()).slice(0, 4) < 2025;
  if (typeof Draft !== 'undefined') { const mk = Draft.make; Draft.make = function (...a) { const S = mk.apply(this, a); if (S && noFL()) S.fearless = []; return S; }; }
  { const fs = Season.fakeStats; Season.fakeStats = function (res, t1, t2, r, prev, pre) { return fs.call(this, res, t1, t2, r, noFL() ? [] : prev, pre); }; }
  if (typeof Meta2 !== 'undefined') { const ld2 = Meta2.lightDraft; Meta2.lightDraft = function (t1, t2, r, prev) { return ld2.call(this, t1, t2, r, noFL() ? [] : prev); }; }

  // 연도별 오브젝트 (경기 날짜의 연도 기준. 2024년부터는 지금 게임 규칙)
  //   ~2023: 공허 유충 없음(14.1 패치에서 추가), 전령 8:00 등장 · 13:45 전에 잡으면 6분 뒤 한 번 더 · 19:45 사라짐
  if (typeof Sim !== 'undefined') {
    const c0 = Sim.create, a0 = Sim.objAward;
    Sim.create = function (...a) {
      const g = c0.apply(this, a), E = g && g.obj && Legacy.era(+String(Clock.today()).slice(0, 4));
      if (E) {
        g.era = E;
        if (!E.grubs) { g.obj.grubs.at = null; g.obj.grubs.go = null; }
        if (E.herald) { const h = g.obj.herald; h.at = E.herald[0]; h.until = E.herald[1]; this.objGo(g, h); }
      }
      return g;
    };
    Sim.objAward = function (g, o, ...a) {
      const r = a0.call(this, g, o, ...a), E = g && g.era, h = g && g.obj && g.obj.herald;
      if (o === 'herald' && E && E.heraldRe && !h.re && g.t < E.heraldRe[0]) { h.re = 1; h.at = g.t + E.heraldRe[1]; h.prog = {}; this.objGo(g, h); }
      return r;
    };
  }

  // 새 커리어에 레거시 표시
  const gs = Game.start.bind(Game);
  Game.start = function (manager, team, extra) {
    const r = gs(manager, team, { ...(extra || {}), legacy: { start: Y } }), C = Legacy.concept();
    try {
      if (C && team) {
        Inbox.push({ from: { name: '구단주', role: 'board' }, subject: `레거시 모드 ${Y}: ${C.title}`,
          body: `${Y}년 1월, 실제 선수와 실제 일정으로 시즌이 시작됩니다. 신인은 실제 데뷔 날 실제 팀으로 들어오고, 챔피언은 실제 출시일에 나옵니다.\n\n레거시 목표: ${C.goal}\n(${C.why})${team.id === C.team ? '' : `\n추천 팀은 ${(App.db.teams.find(t => t.id === C.team) || {}).name || C.team}이지만, 어느 팀으로든 도전할 수 있습니다.`}` });
        Market.post(`[레거시 ${Y}] ${team.name}, ${manager && manager.name ? manager.name + ' 감독 체제로 ' : ''}${Y} 시즌 출발`, `${C.title} — ${C.line}. 목표: ${C.goal}.`, null);
      }
    } catch (e) { console.warn('[legacy] 시작 안내', e); }
    return r;
  };
  // 목표 달성 확인 (월즈 결승 다음 날)
  Engine.on(today => { if (!App.state.legacy || !Schedule.tpl) return; const cy = +today.slice(0, 4); if (today !== Store.addDays(Schedule.worldsEnd(cy), 1)) return; try { Legacy.goalCheck(today); } catch (e) { console.warn('[legacy] 목표', e); } });
  // 팀 선택: 컨셉 팀에 '추천', 상세에 레거시 목표
  { const st = document.createElement('style'); st.textContent = '.lgc-rec{font-style:normal;font-size:11px;font-weight:800;color:#1a1305;background:#e3b84e;border-radius:6px;padding:1px 6px;margin-right:4px;vertical-align:2px}.lgc-goal .td-goal b{color:#e3b84e}'; document.head.appendChild(st); }
  if (Screens.team) {
    const card = Screens.team.card, det = Screens.team.renderDetail;
    Screens.team.card = function (t) {
      const h = card.call(this, t), C = Legacy.concept(); if (!C || t.id !== C.team) return h;
      return h.replace('<div class="tc-name">', '<div class="tc-name"><em class="lgc-rec">추천</em> ');
    };
    Screens.team.renderDetail = function () {
      det.call(this); const C = Legacy.concept(), box = $('#team-detail'), head = box && box.querySelector('.td-head'); if (!C || !head || !App.state.teamId) return;
      const d = document.createElement('div'); d.className = 'td-sec lgc-goal';
      d.innerHTML = `<div class="panel-title">레거시 목표 · ${UI.esc(C.title)}</div><div class="td-goal"><b>${UI.esc(C.goal)}</b><br><small>${UI.esc(C.why)}${App.state.teamId === C.team ? ' · 이 팀이 실제 주인공입니다' : ' · 어느 팀으로든 도전할 수 있습니다'}</small></div>`;
      head.after(d);
    };
  }
})();

// ── 타이틀: 레거시 모드 카드 ──
(() => {
  if (typeof Screens === 'undefined' || !Screens.title || !Screens.title.modes) return;
  const T = Screens.title, modes = T.modes, mode = T.mode, YR = 2022;
  // 메인 화면은 어느 데이터를 읽었든 똑같다: 커리어 · 판타지 · 레거시 카드
  T.modes = function () {
    modes.call(this);
    const box = $('.t2-modes', this.el); if (!box || !Legacy.allowed()) return;
    const n = SaveSystem.careers().filter(c => SaveSystem.isLegacy(c.last.d)).length;   // 레거시 저장은 커리어 불러오기에 섞이지 않고 여기서 연다
    const card = document.createElement('div'); card.className = 't2-mode legacy';
    card.innerHTML = `<div class="t2-mh"><b>레거시 모드 <em>BETA</em></b><span>${YR}년 1월, 실제 선수 · 실제 일정에서 시작하는 커리어 · DRX 미라클런</span></div>
      <div class="t2-mb"><button data-m="lg-new">새 커리어</button><button data-m="lg-load"${n ? '' : ' disabled'}>불러오기${n ? ` <small>${n}</small>` : ''}</button></div>`;
    box.appendChild(card);
  };
  // 아래 안내 줄: 그해 데이터라고
  const init = T.init; T.init = function () { init.apply(this, arguments); if (!Legacy.Y) return; const s = this.el && this.el.querySelector('.t2-info span'); if (s && /2026/.test(s.textContent)) s.textContent = `레거시 모드 · 실제 ${Legacy.Y} 시즌 데이터`; };
  // 누른 모드의 데이터가 지금 읽은 것과 다르면 바꿔 읽고 그 화면으로 바로 들어간다 (불러오기는 SaveSystem이 알아서 바꾼다)
  T.mode = function (m) {
    if (m === 'lg-new') return Legacy.Y === YR ? mode.call(this, 'new') : Legacy.switchTo(YR, 'new');
    if (m === 'lg-load') return this.actions.load.call(this, true);
    if (Legacy.Y && m !== 'load') return Legacy.switchTo(0, m);
    return mode.call(this, m);
  };
  // 데이터를 바꿔 새로 읽은 페이지: 인트로 대신 하려던 화면으로 (app.js보다 먼저 등록되어 App.show('intro') 전에 걸린다)
  let go = null; try { go = sessionStorage.getItem(Legacy.GO); sessionStorage.removeItem(Legacy.GO); } catch (e) {}
  if (go) document.addEventListener('DOMContentLoaded', () => {
    const show = App.show;
    App.show = function (id, ...a) {
      if (id !== 'intro') return show.call(this, id, ...a);
      App.show = show;
      if (go === 'new') return show.call(this, 'profile');
      show.call(this, 'title'); T.mode(go);
    };
  });
})();
