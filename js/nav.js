// 메인 게임 화면 메뉴 (PC 기준 왼쪽 사이드바): 대메뉴 7개 → 탭. 탭: [id, 이름, 'hidden'?, 세그먼트?]
//   세그먼트: 한 탭 안에서 기존 화면 여럿을 버튼으로 바꿔 본다 ([[라우트, 이름], …]). 예전 라우트(#roster-challengers 등)로 와도 해당 탭 · 세그먼트가 열린다
//   메뉴에서 뺀 화면: 챔피언 · 스카우트 리포트 · 스카우트 배정 → 가까운 화면으로 돌린다. 상대 분석(팀 상세) · 이적 제안은 숨김 (팀 클릭 · 메시지 바로가기용)
const NAV = [
  { id: 'portal', label: '홈', icon: 'home', tabs: [['overview', '대시보드'], ['messages', '메시지'], ['schedule', '일정', 0, [['portal-calendar', '캘린더'], ['portal-fixtures', '경기 일정']]], ['news', '뉴스']] },
  { id: 'roster', label: '선수단', icon: 'squad', tabs: [['squad', '선수단', 0, [['roster-first-team', '1군'], ['roster-challengers', '챌린저스'], ['roster-academy', '아카데미'], ['roster-compare', '선수 비교']]], ['status', '선수 상태', 0, [['roster-condition', '컨디션·폼'], ['roster-relations', '선수 관계'], ['training-soloq', '솔랭 순위']]], ['contracts', '계약'], ['mastery', '챔피언 숙련도']] },
  { id: 'recruit', label: '영입', icon: 'search', tabs: [['find', '찾기', 0, [['recruit-search', '전체 선수'], ['recruit-fa', 'FA 시장'], ['recruit-youth', '유망주'], ['recruit-teams', '팀별'], ['recruit-coaches', '코치'], ['recruit-retired', '은퇴 선수']]], ['shortlist', '관심 목록'], ['offers', '이적 제안', 'hidden']] },
  { id: 'match', label: '경기', icon: 'trophy', tabs: [['comp', '대회', 0, [['match-next', '다음 경기'], ['match-event', '대회'], ['match-standings', '순위표'], ['match-swiss', '스위스 추첨'], ['career-other-teams', '다른 팀 보기']]], ['records', '기록·통계', 0, [['match-history', '경기 기록'], ['match-results', '대회 결과'], ['match-stats', '선수 통계'], ['match-champ-stats', '챔피언 통계']]], ['meta', '메타'],
    ['draft', '밴픽', 'hidden'], ['live', '경기', 'hidden'], ['opponent', '팀 정보', 'hidden'], ['register', '국제대회 등록', 'hidden'], ['locker', '라커룸', 'hidden'], ['cupdraft', 'LCK컵 그룹', 'hidden']] },
  { id: 'training', label: '훈련', icon: 'train', tabs: [['schedule', '팀 훈련 일정'], ['individual', '개인 훈련'], ['scrims', '스크림']] },
  { id: 'club', label: '구단', icon: 'club', tabs: [['money', '재정', 0, [['club-finance', '재정'], ['club-salary-cap', '샐러리캡'], ['club-sponsors', '스폰서']]], ['staff', '코칭스태프'], ['board', '이사회'], ['meeting', '이사회 회의실', 1], ['history', '구단 역사']] },
  { id: 'career', label: '커리어', icon: 'career', tabs: [['me', '감독', 0, [['career-profile', '프로필'], ['career-reputation', '평판'], ['career-record', '기록']]], ['chal', '업적'], ['ranking', '랭킹']] },
  { id: 'settings', label: '설정', icon: 'gear', tabs: [['save', '저장'], ['game', '게임 설정']] },
  { id: 'admin', get hidden() { try { return localStorage.getItem('lm27.adminStats') !== '1'; } catch (e) { return true; } }, label: '관리자', icon: 'career', tabs: [['log', '통계'], ['graph', '그래프'], ['events', '코인 · 쿠폰'], ['access', '로그'], ['ban', '관리']] },   // 베타: 접속 통계 (js/adminlog.js)
  { id: 'test', get hidden() { try { return localStorage.getItem('lm27.adminStats') !== '1'; } catch (e) { return true; } }, label: '테스트', icon: 'career', tabs: [['main', '테스트']] },   // APK 자동 업로드 확인용 — 지우지 않는다 (관리자 메뉴가 보이는 기기에서만)
];
// 메뉴에서 뺀 화면 → 갈 곳
const NAV_GONE = { 'match-champions': 'match-meta', 'recruit-reports': 'recruit-shortlist', 'recruit-assignments': 'recruit-shortlist', 'portal-opponent-report': 'match-opponent', 'career-settings': 'settings-save', 'settings-play': 'career-record', 'career-play': 'career-record', 'career-updates': 'career-profile', 'training-personal': 'training-individual' };
const NAV_ICON = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  squad: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 10v-1a6 6 0 0 1 12 0v1M17 11a3 3 0 1 0 0-6M22 21v-1a5 5 0 0 0-4-4.9',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm10 3l-5-5',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 13v4M8 21h8M9 17h6',
  train: 'M6 9v6M18 9v6M3 11v2M21 11v2M6 12h12',
  club: 'M3 21h18M5 21V11M10 21V11M14 21V11M19 21V11M2 11l10-6 10 6z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  career: 'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 7h18v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 12h18',
};

// 경기 중 잠금 (FM 방식): 경기로·스크림으로 들어가면 그 시리즈가 끝날 때까지 밴픽 · 경기 · 라커룸 화면만 쓴다.
// 잠금 여부는 저장 상태에서 계산한다(진행 중인 오늘의 공식전 또는 스크림 밴픽이 있으면 잠김). 저장을 불러와도 이어진다.
const MatchLock = {
  ROUTES: ['match-draft', 'match-live', 'match-locker'],
  on() {
    const D = App.state.draft; if (!D || !App.state.teamId) return false;
    // 일정 데이터가 아직 안 읽혔어도(불러오기 직후) 저장 상태만으로 판단한다
    // 일정을 읽은 뒤에는 오늘 경기인지까지 본다 (예전 저장에 남은 다른 날 밴픽으로 갇히지 않게)
    const today = Clock.today();
    if (D.official) {
      if ((App.state.season || {})[D.series.key]) return false;
      const m = typeof Schedule !== 'undefined' && (Schedule.all || []).find(x => x.id === D.series.key);
      if (!m) return !(Schedule.all || []).length;   // 일정을 읽었는데 그 경기가 없으면(예전 저장을 옮긴 뒤 경기 번호가 바뀜) 갇히지 않게 푼다
      return m.t.slice(0, 10) === today;
    }
    if (D.scrim) { const s = (App.state.scrims || []).find(x => x.id === D.scrim); return !!s && !s.result && (!s.on || s.on === today); }
    return false;
  },
  // 지금 있어야 할 화면
  home() {
    const D = App.state.draft, L = App.state.locker;
    if (L && D && L.key === D.series.key) return 'match-locker';
    if (typeof Live !== 'undefined' && Live.g && Live.g.S === D && !Live.g.over) return 'match-live';
    return 'match-draft';
  },
  allows(route) { return !this.on() || this.ROUTES.includes(route); },
  // 하위 탭 자리에 보이는 진행 표시
  bar(route) {
    const D = App.state.draft, my = Roster.team(), opp = Draft.side(D, D.us === 'B' ? 'R' : 'B');
    const m = D.official && (Schedule.all || []).find(x => x.id === D.series.key), title = D.official ? (m && (Schedule.eventOf(m) || {}).label) || '공식전' : '스크림';
    const steps = [['match-draft', '밴픽·전술'], ['match-live', '경기'], ['match-locker', '라커룸']];
    const rv = Rivalry.of(my.id, opp.id);
    return `<span class="ml-title"><b>${UI.esc(title)}</b>${rv ? ` <em class="ml-rv">⚔ ${UI.esc(rv.name)}</em>` : ''} ${UI.esc(my.short)} vs ${UI.esc(opp.short)} · ${D.series.fixed ? `${D.series.fixed}판 중 ${D.game}판` : D.series.bo > 1 ? `Bo${D.series.bo} ${D.game}세트` : '단판'}</span>
      ${steps.map(([r, l]) => `<span class="ml-step ${r === route ? 'on' : ''}">${l}</span>`).join('')}
      <span class="ml-note">경기가 끝나면 다른 화면으로 이동할 수 있습니다</span>`;
  },
};

const Nav = {
  DEFAULT: 'portal-overview',
  seg: {},   // 탭마다 마지막으로 본 세그먼트

  // 라우트 → { menu, tab, seg(세그먼트 라우트 | null), view(실제로 그릴 화면 라우트) }
  parse(route) {
    for (const menu of NAV) for (const t of menu.tabs) {
      const tab = { id: t[0], label: t[1], hidden: !!t[2], group: t[3] || null, key: menu.id + '-' + t[0] };
      if (route === tab.key) { const seg = tab.group ? (this.seg[tab.key] && tab.group.some(g => g[0] === this.seg[tab.key]) ? this.seg[tab.key] : tab.group[0][0]) : null; return { menu, tab, seg, view: seg || route }; }
      if (tab.group && tab.group.some(g => g[0] === route)) return { menu, tab, seg: route, view: route };
    }
    return null;
  },
  // 왼쪽 사이드바 모드: 구단 로고 밑에 재화 (판타지 🪙 코인 · 🛡 보호권 / 커리어 구단 잔고). 읽기만 한다
  resDraw() {
    const el = $('#sb-res'); if (!el) return;
    let h = '';
    try {
      if (typeof Fantasy !== 'undefined' && Fantasy.on && Fantasy.on() && App.state && App.state.fantasy) { const F = App.state.fantasy; h = F.admin ? '<span>🪙 <b>∞</b></span><span>🛡 <b>∞</b></span>' : `<span title="코인">🪙 <b>${(F.coins || 0).toLocaleString()}</b></span><span title="강화 보호권">🛡 <b>${(F.prot || 0).toLocaleString()}</b></span>`; }
      else { const t = Roster.team && Roster.team(), b = t && typeof Fin !== 'undefined' && App.state && App.state.fin ? (App.state.fin.bal || {})[t.id] : null; if (b != null) h = `<span title="구단 잔고">💰 <b class="${b < 0 ? 'neg' : ''}">${Fin.money(b)}</b></span>`; }
    } catch (e) {}
    if (el.innerHTML !== h) el.innerHTML = h;
    if (!this._resT) this._resT = setInterval(() => { if (!document.hidden && Nav.mode() !== 'top') Nav.resDraw(); }, 1500);
  },
  icon(k) { return `<svg class="sb-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${NAV_ICON[k] || ''}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`; },

  // 메뉴 모양: side(왼쪽 사이드바) | top(위쪽 툴바). 마지막 선택을 기억한다
  mode() { try { return localStorage.getItem('lm27.navmode') || 'top'; } catch (e) { return 'top'; } },   // 기본값: 위쪽 툴바
  setMode(m) { try { localStorage.setItem('lm27.navmode', m); } catch (e) {} $('#screen-game').classList.toggle('nav-top', m === 'top'); },
  init() {
    this.setMode(this.mode());
    $('#nav-mode').onclick = () => { this.setMode(this.mode() === 'top' ? 'side' : 'top'); UI.toast(this.mode() === 'top' ? '위쪽 툴바 메뉴' : '왼쪽 사이드바 메뉴', 1500); };
    this.drawMenu();
    $('#nav-back').onclick = () => Router.back();
    $('#nav-fwd').onclick = () => Router.forward();
    $('#nav-burger').onclick = () => $('#screen-game').classList.toggle('menu-open');
    $('#tb-menu').addEventListener('click', e => { if (e.target.closest('a')) $('#screen-game').classList.remove('menu-open'); });
    const sc = $('.sb-scrim'); if (sc) sc.onclick = () => $('#screen-game').classList.remove('menu-open');
    $$('.btn-continue').forEach(b => b.onclick = () => Engine.continue());
    Router.onRoute(route => this.render(route));
  },
  drawMenu(cur) {
    $('#tb-menu').innerHTML = NAV.filter(m => !m.hidden).map(m => `
      <div class="tb-item ${cur && cur.menu.id === m.id ? 'on' : ''}" data-menu="${m.id}">
        <a class="tb-link" href="#${m.id}-${m.tabs[0][0]}">${this.icon(m.icon)}<span>${m.label}</span></a>
        <div class="sb-tabs">${m.tabs.filter(t => !t[2]).map(([id, label]) => `<a href="#${m.id}-${id}" class="${cur && cur.tab.key === m.id + '-' + id ? 'on' : ''}">${label}</a>`).join('')}</div>
      </div>`).join('');
  },

  // 경기날이면 계속 버튼이 "경기로"가 된다
  continueLabel() {
    const lock = typeof MatchLock !== 'undefined' && MatchLock.on();
    document.querySelectorAll('.btn-continue').forEach(b => { b.classList.toggle('locked', lock); b.disabled = lock; });
    if (lock) { document.querySelectorAll('.btn-continue').forEach(b => { b.classList.remove('match'); b.firstChild.textContent = '경기 중 '; }); return; }
    const cd = typeof CupDraft !== 'undefined' && CupDraft.todayLive(), day = !cd && typeof Season !== 'undefined' && App.state.teamId && Season.today(), scr = !cd && !day && typeof Scrim !== 'undefined' && App.state.teamId && Scrim.today();
    document.querySelectorAll('.btn-continue').forEach(b => { b.classList.toggle('match', !!(cd || day || scr)); b.firstChild.textContent = cd ? '드래프트로 ' : day ? '경기로 ' : scr ? '스크림으로 ' : '계속 '; });
  },
  render(route) {
    if (!App.current || App.current.id !== 'screen-game') return;
    if (NAV_GONE[route]) { history.replaceState(null, '', '#' + NAV_GONE[route]); Router.onChange(); return; }
    const hit = this.parse(route);
    if (!hit) { Router.go(this.DEFAULT); return; }
    // 경기 중에는 밴픽 · 경기 · 라커룸 밖으로 나갈 수 없다
    const lock = MatchLock.on();
    if (lock && !MatchLock.ROUTES.includes(route)) {
      if (Router.pos > 0) UI.toast('경기가 끝날 때까지 다른 화면으로 이동할 수 없습니다');
      history.replaceState(null, '', '#' + MatchLock.home()); Router.onChange(); return;
    }
    // 밴픽 · 경기 · 라커룸은 진행 중인 경기(공식전 · 스크림)가 있을 때만
    if (!lock && MatchLock.ROUTES.includes(route) && !(typeof Live !== 'undefined' && Live.g && !Live.g.over && route === 'match-live') && !(route === 'match-draft' && (() => { try { return Season.today(); } catch (e) { return null; } })())) {
      history.replaceState(null, '', '#' + this.DEFAULT); Router.onChange(); return;
    }
    $('#screen-game').classList.toggle('locked', lock);
    $('#screen-game').classList.remove('menu-open');
    const { menu, tab, seg, view } = hit;
    if (seg) this.seg[tab.key] = seg;

    this.drawMenu(hit);
    const t = Roster.team && Roster.team(), nm = $('#sb-tname'); if (nm) nm.innerHTML = t ? `<b>${UI.esc(t.name)}</b><small>${UI.esc(t.league || '')}</small>` : '';
    $('#tb-tabs').innerHTML = menu.tabs.filter(x => !x[2] || menu.id + '-' + x[0] === tab.key).map(([id, label]) => `<a href="#${menu.id}-${id}" class="${menu.id + '-' + id === tab.key ? 'on' : ''}">${label}</a>`).join('');
    { const on = $('#tb-tabs a.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' }); }   // 휴대폰: 고른 탭이 보이게
    $('#tb-crumb').innerHTML = `<span>${menu.label}</span><svg viewBox="0 0 10 10"><path d="M3 1l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg><b>${tab.label}</b>`;
    this.resDraw();
    this.continueLabel();
    const sub = $('#subtabs');
    if (lock) { sub.innerHTML = MatchLock.bar(route); sub.hidden = false; }
    else if (tab.group) { sub.innerHTML = tab.group.map(([r, l]) => `<a href="#${r}" class="${r === seg ? 'on' : ''}">${l}</a>`).join(''); sub.hidden = false; }
    else { sub.innerHTML = ''; sub.hidden = true; }

    $('#nav-back').disabled = !Router.canBack();
    $('#nav-fwd').disabled = !Router.canForward();

    const fn = Views[view];
    const body = $('#game-body');
    body.scrollTop = 0;
    // 무직이면 구단 운영 화면(선수단 · 훈련 · 구단)은 볼 수 없다
    if (App.state.unemployed && ['roster', 'training', 'club'].includes(menu.id)) {
      body.innerHTML = `<div class="cr-page"><div class="card fx-empty"><b>무직 — 맡은 구단이 없습니다</b><span>${menu.label} 화면은 새 팀에 부임하면 다시 열립니다.</span><a class="btn-primary" href="#career-other-teams">다른 팀 보기</a></div></div>`;
      return;
    }
    // 화면마다 새 자리에 그린다: 자료를 읽고 늦게 그리는 화면(메타 등)이 그 사이 바뀐 화면(경기 중 밴픽)을 덮어써
    // 경기 중 잠금 때문에 빠져나올 수 없던 문제 (베타 제보). 늦게 끝난 예전 화면은 떨어져 나간 자리에 그려져 보이지 않는다
    // 화면을 그리다 오류가 나면 빈 화면으로 남지 않게 오류 카드를 띄운다 (디스코드 제보: 예전 저장을 불러온 뒤 대시보드가 비고 아무것도 안 눌림)
    if (fn) {
      const host = document.createElement('div'); host.className = 'gb-host'; body.replaceChildren(host);
      const fail = e => { console.error('[view ' + view + ']', e); if (!host.isConnected) return; host.innerHTML = `<div class="cr-page"><div class="card fx-empty"><b>이 화면을 여는 중 문제가 생겼습니다</b><span>${UI.esc(String((e && e.message) || e))}</span><small class="fx-where">화면 ${UI.esc(view)}${(() => { const m = String((e && e.stack) || '').match(/js\/[\w/.-]+\.js[^:\s]*:\d+/); return m ? ' · ' + UI.esc(m[0].replace(/\?v=\d+/, '')) : ''; })()}</small><span>다른 메뉴는 그대로 쓸 수 있고, 계속 버튼으로 진행할 수 있습니다. 이 문구를 캡처해 디스코드로 보내 주세요.</span><a class="btn-ghost" href="#career-profile">감독 프로필로</a></div></div>`; };
      try { const r = fn(host); if (r && typeof r.catch === 'function') r.catch(fail); } catch (e) { fail(e); }
    }
    else body.innerHTML = `<div class="placeholder-view"><div class="ph-crumb">${menu.label} › ${tab.label}</div><h2>${tab.label}</h2><p>준비 중인 화면입니다.</p></div>`;
  },
};

// 라우트별 화면 렌더러. 없으면 "준비 중" 자리표시.
const Views = {};

Screens.game = {
  init() {
    Router.init();
    Nav.init();
    if (typeof Tutorial !== 'undefined') Tutorial.init();
    if (typeof Stats !== 'undefined') Stats.load();   // 메타 · 챔피언 자료 미리 (밴픽 화면에 안 가고 코치에게 맡겨도 패치 · 엔진이 쓴다)   // 코치 안내 (js/tutorial.js)
  },

  enter() {
    // 나이는 데이터를 읽을 때 커리어 시작일 기준이라, 게임에 들어올 때 오늘 날짜로 다시 계산한다 (불러오기 후 나이가 되돌아가던 문제)
    const today = Clock.today();
    if (Data.useSheet() && typeof Squad !== 'undefined') Squad.apply();   // 1.1.0 새 커리어: 새 능력치표
    if (typeof FameDyn !== 'undefined') FameDyn.syncAll();   // 게임 중 바뀐 구단 명성 → 별 · 이사회 기대
    Player.all().forEach(({ p }) => { if (p.birthdate) p.age = Data.ageOn(p.birthdate, today); });
    const team = App.db.teams.find(t => t.id === App.state.teamId);
    Portal.setTeam(team);
    Router.stack = [];
    Router.pos = -1;
    Router.go(Router.current() && Nav.parse(Router.current()) ? Router.current() : Nav.DEFAULT);
    // 일정이 읽힌 뒤 경기 중 표시(대회 이름)를 다시 쓴다
    // 일정이 읽힌 뒤: 경기 중 표시(대회 이름)와 계속 버튼(경기날이면 경기로)을 다시 쓴다
    Portal.ready.then(() => { this.continueLabelLater(); });
  },
  continueLabelLater() {
    Promise.resolve(typeof Results !== 'undefined' && Results.load ? Results.load() : null).finally(() => {
      Nav.continueLabel();
      if (MatchLock.on()) { $('#subtabs').innerHTML = MatchLock.bar(Router.current()); $('#subtabs').hidden = false; }
    });
  },

  leave() {
    $('#screen-game').classList.remove('menu-open');
    history.replaceState(null, '', location.pathname + location.search);
  },
};
