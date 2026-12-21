// 레거시 모드 (3.0.0 BETA): 과거 시즌(지금은 2022)부터 시작하는 커리어
// 게임 엔진은 그대로 쓰고 데이터만 바꾼다. 레거시 커리어일 때는 data/X 대신 data/past/<연도>/X 를 읽는다 (tools/past-build.py가 만든다).
// - 어느 데이터를 읽을지는 페이지를 읽을 때 정한다: 미뤄 둔 커리어(sessionStorage lm27.pending)의 legacy 값, 없으면 이 탭의 lm27.legacyDb
// - 일정: 틀(season-template)의 날짜를 364일 당기고 baseYear를 하나 줄여 두었으므로, 게임의 첫 시즌이 실제 날짜 그대로 나온다.
//   첫 시즌은 실제 대진 그대로(팀 재배치 없음), 그다음 해부터는 같은 틀에 팀을 새로 배치한다
// - 데이터가 다른 세이브를 불러오면 페이지를 새로 읽어 맞는 데이터로 들어간다
// 아직 없는 것: MSI · 월즈 조별 리그(3-4), 2026 전용 시스템 끄기(3-5), 신인 등장 · 챔피언 출시 · 시대 목표(3-6)
const Legacy = {
  KEY: 'lm27.legacyDb',
  YEARS: [2022],
  Y: 0,
  // 베타 빌드에서만 (lm27.party 정식 주소도 LM_BETA가 켜져 있어 LM_SITE로 가른다) · 로컬 시험
  allowed() { return (!!window.LM_BETA && !window.LM_SITE) || /^(localhost|127\.0\.0\.1)$/.test(location.hostname); },
  // data/ 에서 레거시 데이터로 바꿔 읽는 파일
  FILES: ['teams.json', 'players.json', 'cl.json', 'attributes.json', 'attributes-auto.json', 'attributes-auto-v2.json', 'potential.json',
    'reputation.json', 'reputation-auto.json', 'tenures.json', 'overrides.json', 'custom.json', 'loyalty.json', 'traits.json', 'season-template.json'],
  EMPTY: ['stove-2027.json'],   // 2027 스토브리그 공식 흐름은 끈다 (Stove.load가 result 없으면 꺼짐). results-<기준 연도>.json(실제 결과 기록)도 빈 것으로
  DROP: ['worlds-playin', 'msi', 'worlds'],   // 조별 리그 국제대회는 아직 (3-4)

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
  switchTo(y) { try { y ? sessionStorage.setItem(this.KEY, String(y)) : sessionStorage.removeItem(this.KEY); sessionStorage.removeItem(SaveSystem.PENDING); } catch (e) {} location.reload(); },
  stateY(st) { return +((st && st.legacy) || {}).start || 0; },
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
      if (m && (E.has(m[1]) || /^results-\d+\.json$/.test(m[1]))) return Promise.resolve(new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }));
      if (m && F.has(m[1])) u = `data/past/${Y}/${m[1]}?v=${Legacy.V || 1}`;
    }
    return of(u, o);
  };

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
  Schedule.load = function () { return Legacy._br.then(() => sl()); };
  // 순위 결정전(Tiebreak)은 치르지 않는다 (순위는 승 · 세트 득실 · 전력으로). 일정을 처음 만들 때부터 적용돼야 경기 번호가 바뀌지 않는다
  const DT = { ...Schedule.DROPTAB };
  Schedule.DROPTAB = new Proxy(DT, { get: (o, k) => o[k] || (typeof k === 'string' ? /^Tiebreak/ : undefined) });
  // 첫 시즌(실제 연도)은 실제 대진 그대로
  const bs = Schedule.buildSeason.bind(Schedule);
  Schedule.buildSeason = function (seed, y) {
    if (y !== this.BASE + 1) return bs(seed, y);
    const sh = this.shuffle; this.shuffle = a => [...a];
    try { return bs(seed, y); } finally { this.shuffle = sh; }
  };

  // 2026 방식 대회 설정은 끈다: 같은 이름의 대회(LCS 락인 = 2026 스위스)가 그해 방식과 다르다
  if (typeof Swiss !== 'undefined') Swiss.CFG = {};

  // 새 커리어에 레거시 표시
  const gs = Game.start.bind(Game);
  Game.start = function (manager, team, extra) { return gs(manager, team, { ...(extra || {}), legacy: { start: Y } }); };
})();

// ── 타이틀: 레거시 모드 카드 ──
(() => {
  if (typeof Screens === 'undefined' || !Screens.title || !Screens.title.modes) return;
  const T = Screens.title, modes = T.modes, mode = T.mode;
  T.modes = function () {
    modes.call(this);
    const box = $('.t2-modes', this.el); if (!box || !Legacy.allowed()) return;
    const Y = Legacy.Y, card = document.createElement('div');
    card.className = 't2-mode legacy';
    if (!Y) {
      card.innerHTML = `<div class="t2-mh"><b>레거시 모드 <em>BETA</em></b><span>2022년 1월, 실제 선수 · 실제 일정에서 시작하는 커리어</span></div>
        <div class="t2-mb"><button data-m="lg-on" class="pri">2022 시작</button></div>`;
      box.appendChild(card);
    } else {
      // 레거시 데이터일 때: 일반 커리어 카드는 레거시 커리어용으로 (판타지는 숨김)
      box.querySelectorAll('.t2-mode.fz').forEach(x => x.remove());
      const c = box.querySelector('.t2-mode:not(.fz)'); if (c) { const h = c.querySelector('.t2-mh'); if (h) h.innerHTML = `<b>레거시 모드 ${Y} <em>BETA</em></b><span>${Y}년 1월 1일 · 실제 선수 · 실제 일정 (MSI · 월즈는 아직 준비 중)</span>`; }
      card.innerHTML = `<div class="t2-mh"><b>일반 모드로</b><span>2026 데이터로 돌아갑니다</span></div><div class="t2-mb"><button data-m="lg-off">돌아가기</button></div>`;
      box.appendChild(card);
    }
  };
  T.mode = function (m) {
    if (m === 'lg-on') return Legacy.switchTo(2022);
    if (m === 'lg-off') return Legacy.switchTo(0);
    return mode.call(this, m);
  };
})();
