// 시즌 일정 생성기 (연도 고정값 없음)
//
// 틀(실제 기준 연도, 지금은 2026): 단계별 기간 · 경기 슬롯(날짜·시각·Bo·주차) · 대진 구조 · 일정 공개일
// 시즌 Y: 틀을 "Y년 같은 날짜에 가장 가까운 같은 요일"로 옮긴다 (이동 폭은 항상 7의 배수).
//   → 요일은 실제와 같고, 날짜는 실제에서 최대 ±3일. 몇십 년이 지나도 밀리지 않는다.
// 팀은 커리어·시즌마다 새로 배치한다.
//   - 독립 단계(LCK컵·1·2라운드·LEC·LCS·LPL 스플릿 1): 실제 구조를 유지한 채 팀을 무작위 재배치
//   - 의존 단계(LCK 3·4라운드 레전드/라이즈, LPL 스플릿 2·3): 앞 단계 순위로 그룹이 갈리므로 그때까지 미정
//   - 플레이오프·국제대회: 진출팀이 정해질 때까지 미정
// 공개: 실제 기준 연도에 일정 페이지가 처음 만들어진 날만큼 개막 전에 공개된다. 그 전에는 기간만 보인다.
// 시즌 Y는 Y-1년 월즈가 끝난 다음 날(스토브리그)부터 Y년 월즈 결승까지.
// 시각은 모두 한국 시간(KST) "YYYY-MM-DDTHH:MM".
const Schedule = {
  events: [],
  all: [],
  key: null,

  KIND: {
    stove: ['스토브리그', 'stove'], regular: ['정규 시즌', 'reg'], playoffs: ['플레이오프', 'po'],
    intl: ['국제대회', 'intl'], event: ['이벤트 대회', 'evt'],
  },

  load() {
    if (!this._p) this._p = fetch('data/season-template.json').then(r => r.json()).then(d => { d.events.push(...this.EXTRA.filter(x => !d.events.some(e => e.id === x.id))); this.tpl = d; }).catch(e => console.warn('[schedule] 일정 없음', e));
    return this._p.then(() => this.ensure());
  },

  get BASE() { return (this.tpl && this.tpl.meta.baseYear) || Clock.year(Clock.START); },

  // 커리어 시드나 현재 시즌이 바뀌면 다시 만든다 (지금 시즌 + 다음 시즌)
  ensure() {
    if (!this.tpl) return;
    const seed = this.careerSeed(), cur = this.season();
    const key = seed + '|' + cur;
    if (key !== this.key) { this.key = key; this.build(seed, cur); }
  },
  careerSeed() {
    if (!App.state.seed) {
      const m = App.state.manager || {};
      App.state.seed = `${m.name || 'guest'}:${App.state.teamId || ''}:${m.createdAt || ''}`;
    }
    return App.state.seed;
  },
  today() { return Clock.today(); },

  // ---------- 날짜 ----------
  // 하루 진행 때 수만 번 불려서 결과를 기억해 둠 (순수 함수)
  _dn: new Map(), _kc: new Map(),
  dayNum(ymd) { const k = ymd.slice(0, 10); let v = this._dn.get(k); if (v === undefined) { const [y, m, d] = k.split('-').map(Number); v = Date.UTC(y, m - 1, d) / 864e5; if (this._dn.size > 20000) this._dn.clear(); this._dn.set(k, v); } return v; },
  // 시즌 Y의 이동 폭: 1월 1일 차이를 가장 가까운 주 단위로
  shiftFor(Y) { return Math.round((this.dayNum(`${Y}-01-01`) - this.dayNum(`${this.BASE}-01-01`)) / 7) * 7; },
  // UTC ISO → KST "YYYY-MM-DDTHH:MM" (+shift일)
  kst(iso, shift) { const k = iso + '|' + shift; let v = this._kc.get(k); if (v === undefined) { v = new Date(new Date(iso).getTime() + 9 * 36e5 + shift * 864e5).toISOString().slice(0, 16); if (this._kc.size > 20000) this._kc.clear(); this._kc.set(k, v); } return v; },
  shiftDate(ymd, shift) { return ymd ? this.kst(ymd.slice(0, 10) + 'T00:00:00Z', shift).slice(0, 10) : null; },
  addDays(ymd, n) { return Store.addDays(ymd, n); },
  tplEvent(id) { return this.tpl.events.find(e => e.id === id); },
  // Y년 월즈 결승일 (기준 연도는 실제 날짜)
  // 결승은 유럽·미국 저녁 = 한국 새벽이라, 마지막 경기의 한국 날짜로 잡는다
  worldsEnd(Y) {
    const w = this.tplEvent('worlds');
    if (!w) return `${Y}-11-15`;
    const shift = this.shiftFor(Y), last = w.slots.at(-1);
    const a = this.shiftDate(w.end, shift), b = last ? this.kst(last.t, shift).slice(0, 10) : a;
    return a > b ? a : b;
  },
  // 오늘이 속한 시즌: 아직 결승이 끝나지 않은 첫 시즌 (기준 연도는 실제 역사라 다음 해부터)
  season(today = this.today()) {
    if (!this.tpl) return Clock.year(today) + 1;
    let Y = this.BASE + 1;
    while (today > this.worldsEnd(Y)) Y++;
    return Y;
  },
  // 캘린더로 볼 수 있는 범위
  range() { return [Clock.START.slice(0, 7), this.worldsEnd(this.season() + 1).slice(0, 7)]; },

  rng(key) { return SoloQ.rng(key); },
  shuffle(arr, r) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  },

  build(seed, cur) {
    const tpl = this.tpl;
    this.events = [];
    this.all = [];
    // 기준 연도 대회 중 커리어 시작 시점에 아직 진행 중이던 것(예: 월즈)은 실제 기록으로 표시
    for (const e of tpl.events) {
      if (e.end >= Clock.START && e.start <= Clock.START) this.events.push({ ...this.meta(e, this.BASE, 0), slots: undefined, past: true, pub: e.start });
    }
    for (let Y = this.BASE + 1; Y <= cur + 1; Y++) this.buildSeason(seed, Y);
    this.events.sort((a, b) => a.start.localeCompare(b.start));
    this.byEvent = Object.fromEntries(this.events.map(e => [e.id, e]));
    this.all.sort((a, b) => a.t.localeCompare(b.t));
    // 같은 날 같은 대회 안에서 1경기·2경기 …
    const byDay = {};
    this.all.forEach(m => { (byDay[m.event + m.t.slice(0, 10)] ||= []).push(m); });
    Object.values(byDay).forEach(list => list.forEach((m, i) => { m.order = i + 1; m.ofDay = list.length; }));
    if (typeof Season !== 'undefined') { if (App.state && App.state.teamId) Season.repair(); Season.resolve(); }
  },

  meta(e, Y, shift) {
    const start = this.shiftDate(e.start, shift), end = this.shiftDate(e.end, shift);
    const pub = e.published ? this.shiftDate(e.published, shift) : this.addDays(start, -14);
    // 해외 리그 대회 이름은 한글로 (Spring → 스프링 등)
    const nm = e.name.replace('Spring', '스프링').replace('Summer', '서머').replace('Versus', '버서스').replace('Lock-In', '락인');
    const short = e.league === 'INTL' || nm.startsWith(e.league) || e.kind === 'event' ? nm : e.league + ' ' + nm;
    return {
      id: `${Y}:${e.id}`, base: e.id, year: Y, league: e.league, name: nm, kind: e.kind, start, end, pub,
      lead: Fmt.daysBetween(pub, start), dependsOn: e.dependsOn ? `${Y}:${e.dependsOn}` : null, short, label: `${Y} ${short}`,
    };
  },

  // 게임에서 치르지 않는 대회: 월즈 플레이-인 (4대 리그만 있어 실제 플레이-인 자리 대부분이 다른 지역 팀이다 → 본선 16팀을 리그별 4팀으로 바로 채운다)
  DROP: ['worlds-playin'],
  // 수집 데이터에 없는 대회 (맨 뒤에 붙여 기존 경기 id가 바뀌지 않게). Road to EWC: LCK의 EWC 한국 예선 (2026 실제 형식 · 일정)
  //   디펜딩 챔피언을 뺀 9팀 · 정규 시즌 1라운드 순위 시드 · 8 대 9 플레이-인 → 1번 시드, 2-7 · 3-6 · 4-5 · 더블 엘리미네이션 · 진출전 Bo5 · 상위 2팀 EWC
  EXTRA: [{ id: 'lck-ewcq', league: 'LCK', name: 'Road to EWC', kind: 'playoffs', start: '2026-05-04', end: '2026-05-26', published: '2026-04-20T00:00:00Z', dependsOn: null,
    slots: [{ t: '2026-05-04T07:00:00Z', bo: 3, tab: 'Play-In', a: null, b: null }, { t: '2026-05-04T09:00:00Z', bo: 3, tab: 'Round 1', a: null, b: null }, { t: '2026-05-04T11:00:00Z', bo: 3, tab: 'Round 1', a: null, b: null }, { t: '2026-05-05T08:00:00Z', bo: 3, tab: 'Round 1', a: null, b: null }, { t: '2026-05-05T10:00:00Z', bo: 3, tab: 'Round 1', a: null, b: null }, { t: '2026-05-12T08:00:00Z', bo: 3, tab: 'Round 2', a: null, b: null }, { t: '2026-05-12T10:00:00Z', bo: 3, tab: 'Round 2', a: null, b: null }, { t: '2026-05-18T08:00:00Z', bo: 3, tab: 'Round 1', a: null, b: null }, { t: '2026-05-18T10:00:00Z', bo: 3, tab: 'Round 1', a: null, b: null }, { t: '2026-05-19T08:00:00Z', bo: 3, tab: 'Round 2', a: null, b: null }, { t: '2026-05-19T10:00:00Z', bo: 3, tab: 'Round 2', a: null, b: null }, { t: '2026-05-25T07:00:00Z', bo: 5, tab: 'Round 4', a: null, b: null }, { t: '2026-05-25T10:00:00Z', bo: 3, tab: 'Round 3', a: null, b: null }, { t: '2026-05-26T07:00:00Z', bo: 5, tab: 'Round 4', a: null, b: null }] }],
  // 대회 안에서 치르지 않는 단계: MSI 플레이-인 (본선 8팀을 리그별 2팀으로 바로 채운다)
  DROPTAB: { msi: /^Play-In/, 'lpl-s1': /^Tiebreak/ },   // LPL 1스플릿 순위 결정전: 동률이 아니어도 매번 두 팀이 한 경기 더 치러 11경기가 되던 문제 (순위는 승 · 세트 득실 · 전력으로 가린다)
  buildSeason(seed, Y) {
    const shift = this.shiftFor(Y), tpl = this.tpl.events.filter(e => !this.DROP.includes(e.id));
    const evs = tpl.map(e => this.meta(e, Y, shift));
    // 스토브리그: 전 시즌 월즈 결승 다음 날 ~ 첫 공식 경기 전날
    const first = evs.filter(e => e.kind !== 'event').map(e => e.start).sort()[0];
    const sStart = this.addDays(this.worldsEnd(Y - 1), 1);
    evs.push({ id: `${Y}:stove`, base: 'stove', year: Y, league: 'ALL', name: '스토브리그', short: '스토브리그', label: `${Y} 스토브리그 · FA 시장`, kind: 'stove', start: sStart, end: this.addDays(first, -1), pub: sStart });
    this.events.push(...evs);

    let n = 0;
    for (const e of this.tpl.events) {
      if (this.DROP.includes(e.id)) { n += e.slots.length; continue; }   // 경기 번호는 건너뛴다 (뒤 대회의 경기 id가 바뀌면 저장된 결과가 엉뚱한 경기에 붙는다)
      // 이 단계의 팀 재배치 (리그별, 시즌·단계마다 새로 추첨)
      const ids = App.db.teams.filter(t => t.league === e.league).map(t => t.id).sort();
      const perm = this.shuffle(ids, this.rng(`perm:${seed}:${Y}:${e.id}`));
      // LCK컵: 전년도 시드 주장의 그룹 드래프트 결과로 (js/cupdraft.js)
      const cup = e.id === 'lck-cup' && typeof CupDraft !== 'undefined' && App.state.teamId ? CupDraft.map(e, Y)
        : e.id === 'lpl-s1' && typeof LPL !== 'undefined' && App.state.teamId ? LPL.mapS1(e, Y) : null;   // LPL 1스플릿: 전 시즌 성적 그룹 (js/lpl.js)
      const map = tok => {
        if (!tok) return null;
        if (cup && cup[tok]) return cup[tok];
        if (tok.startsWith('X:')) return false;           // 게임에 없는 팀 → 경기 제외
        if (tok.startsWith('S:')) return null;            // 앞 단계 순위 확정 전 → Season.resolve 가 순위로 채운다
        const i = ids.indexOf(tok.slice(2));
        return i < 0 ? null : perm[i];
      };
      for (const s of e.slots) {
        if (this.DROPTAB[e.id] && this.DROPTAB[e.id].test(s.tab || '')) { n++; continue; }   // 경기 번호는 그대로 건너뛴다
        const t1 = map(s.a), t2 = map(s.b);
        if (t1 === false || t2 === false) continue;
        this.all.push({
          id: `${Y}-m${n++}`, event: `${Y}:${e.id}`, year: Y, league: e.league, kind: e.kind, t: this.kst(s.t, shift), bo: s.bo, tab: s.tab,
          t1, t2, group: s.g || null, seeds: s.a && s.a.startsWith('S:') ? [+s.a.slice(2), +s.b.slice(2)] : null, open: !t1 || !t2,
        });
      }
    }
  },

  // ---------- 공개 여부 ----------
  released(e, today = this.today()) { return !!e && (e.past || today >= e.pub); },
  // 공개된 경기만
  get matches() { const t = this.today(); return this.all.filter(m => this.released(this.byEvent[m.event], t)); },
  releaseText(e, today = this.today()) {
    if (e.kind === 'stove' || e.past) return '';
    const d = `${+e.pub.slice(5, 7)}월 ${+e.pub.slice(8, 10)}일`;
    return this.released(e, today) ? `일정 공개 ${d}` : `일정 발표 예정 ${d}경`;
  },
  // 다음에 일정이 공개될 리그 단계
  nextRelease(league, today = this.today()) {
    return this.eventsFor(league).filter(e => !e.past && e.kind !== 'stove' && !this.released(e, today) && (e.league === league || e.league === 'INTL'))
      .sort((a, b) => a.pub.localeCompare(b.pub))[0] || null;
  },

  team(id) { return id ? App.db.teams.find(t => t.id === id) : null; },
  eventOf(m) { return this.byEvent[m.event]; },
  forTeam(id) { return this.matches.filter(m => m.t1 === id || m.t2 === id); },
  forLeague(league) { return this.matches.filter(m => m.league === league); },
  // 화면에 보여 주는 '다음 경기': 오늘 이미 치른 경기는 빼고 (경기가 끝난 뒤 방금 경기가 다음 경기로 남던 문제)
  upcoming(id, from) { const done = App.state.season || {}; return this.forTeam(id).find(m => m.t.slice(0, 10) >= from && !done[m.id]); },
  next(id, from) { return this.forTeam(id).find(m => m.t.slice(0, 10) >= from); },
  opponent(m, id) { return this.team(m.t1 === id ? m.t2 : m.t1); },
  orderLabel(m) { return m.ofDay > 1 ? `${m.order}경기` : ''; },
  // 리그 + 국제대회 일정
  eventsFor(league) { return this.events.filter(e => e.league === league || e.league === 'INTL' || e.league === 'ALL'); },
  eventsOn(league, ymd) { return this.eventsFor(league).filter(e => e.start <= ymd && ymd <= e.end); },
  // 리그의 다음 공식 대회 (오늘 이후 시작)
  firstEvent(league, today = this.today()) { return this.events.filter(e => e.league === league && e.kind !== 'event' && !e.past && e.start >= today).sort((a, b) => a.start.localeCompare(b.start))[0]; },
  // 시즌 Y의 단계들 (+ 지금 진행 중인 실제 기록)
  seasonEvents(league, Y = this.season()) { return this.eventsFor(league).filter(e => e.year === Y || (e.past && e.end >= this.today())); },
};
