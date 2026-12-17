const App = {
  db: null,
  current: null,
  state: {
    settings: Settings.load(),
    manager: null,
    leagueId: 'LCK',
    teamId: null,
  },

  show(id) {
    const next = document.getElementById('screen-' + id);
    if (this.current === next) return;
    if (this.current) {
      const leaving = Screens[this.current.id.replace('screen-', '')];
      if (leaving && leaving.leave) leaving.leave();
      this.current.classList.remove('active');
    }
    next.classList.add('active');
    this.current = next;
    try { if (id === 'game') sessionStorage.setItem('lm27.tab', '1'); else if (id === 'title' || id === 'intro') sessionStorage.removeItem('lm27.tab'); } catch (e) {}   // 새로고침 이어 가기 (js/save.js)
    const s = Screens[id];
    if (s && s.enter) s.enter();
  },
};

document.addEventListener('DOMContentLoaded', async () => {
  [App.db] = await Promise.all([Data.loadDatabase(), BigStore.init()]);   // 저장본(IndexedDB)도 같이 읽어 둔다
  try { Data.useSheet(); } catch (e) { console.warn('[data] 능력치표', e); }   // 1.1.0: 커리어 밖 화면은 새 능력치표 (커리어에 들어가면 그 세이브에 맞게 다시 바꾼다)
  Object.values(Screens).forEach(s => s.init && s.init());

  // data-nav="화면id" 버튼은 해당 화면으로 이동
  document.addEventListener('click', e => {
    const nav = e.target.closest('[data-nav]');
    if (nav) App.show(nav.dataset.nav);
  });

  { let t = null; try { t = sessionStorage.getItem('lm27.toTitle'); sessionStorage.removeItem('lm27.toTitle'); } catch (e) {} if (t) { App.show('title'); return; } }   // 설정의 '메인 화면으로' (js/career.js)
  if (SaveSystem.resume()) return;      // 커리어를 바꾸느라 새로 읽은 페이지
  if (SaveSystem.reconnected) { App.show('title'); return; }   // 접속이 끊겼다 다시 열림: 모드 선택부터
  if (window.LM_GATE) await window.LM_GATE;   // 베타 입장 비밀번호 (js/beta.js)
  App.show('intro');   // 인트로 영상은 건너뛸 수 없다 (건너뛰기 설정 없음)
});
