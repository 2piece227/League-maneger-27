// 타이틀 화면 개편: 우승 세레머니 사진을 주인공으로(가운데 트로피 그림은 뺀다), 마지막 저장 '이어하기' 카드, 메뉴를 주 메뉴 · 보조 메뉴로 나눈다
(() => {
  const T = Screens.title;
  const latest = () => { const L = SaveSystem.latest(); return L ? [L.k, L.d] : null; };
  const ago = iso => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`; };
  const init = T.init.bind(T);
  T.init = function () {
    init();
    const el = this.el, menu = $('.main-menu', el); if (!menu) return;
    el.classList.add('t2');
    // 보조 메뉴(설정 · 업데이트 노트 · 디스코드)는 아래 한 줄로
    const sub = document.createElement('div'); sub.className = 't2-sub';
    ['settings', 'updates', 'ranking', 'discord', 'home'].forEach(k => { const b = menu.querySelector(`[data-action="${k}"]`); if (b) { b.classList.add('t2-mini'); sub.appendChild(b); } });
    menu.after(sub);
    // AP26 올프로 투표 배너 (진행 중일 때만)
    const vb = document.createElement('div'); vb.className = 't2-vbox'; sub.before(vb);
    if (typeof Vote !== 'undefined') { vb.innerHTML = Vote.banner(); vb.onclick = e => { if (e.target.closest('[data-vote]')) Vote.show(); }; }
    const cont = document.createElement('div'); cont.className = 't2-cont'; menu.before(cont);
    // 모드 선택: 커리어 · 판타지 카드 (각각 새로 시작 · 불러오기). 예전 목록 버튼(새 게임 · 불러오기 · 판타지)은 숨긴다
    ['new', 'load', 'fantasy'].forEach(k => { const b = menu.querySelector(`[data-action="${k}"]`); if (b) b.hidden = true; });
    const modes = document.createElement('div'); modes.className = 't2-modes'; menu.before(modes);
    modes.onclick = e => { const b = e.target.closest('[data-m]'); if (!b || b.disabled) return; T.mode(b.dataset.m); };
    const info = document.createElement('div'); info.className = 't2-info';
    info.innerHTML = `<span>실제 2026 시즌 데이터</span><i></i><span>LCK · LPL · LEC · LCS ${App.db.teams.length}개 팀</span><i></i><span>${App.db.teams.reduce((s, t) => s + t.players.length, 0)}명 선수</span><span class="t2-live" data-online-box hidden><i></i><span><em></em><b data-online></b>명 접속 중</span></span>`;
    sub.after(info);
    if (window.LMOnline) LMOnline.paint();
    // 2.0.0 메인 화면: 위 줄(작은 로고 · 보조 메뉴) / 가운데(큰 로고 · 투표 · 이어하기 · 모드 카드) / 아래 줄(정보 · 버전). 요소는 옮기기만 해서 버튼 동작은 그대로
    el.classList.add('tt');
    const lay = $('.title-layout', el), left = $('.title-left', el);
    const top = document.createElement('div'); top.className = 'tt-top';
    top.innerHTML = '<div class="tt-mark"><b>LM<span>27</span></b><small>League of Legends Manager</small></div>';
    top.appendChild(sub); lay.prepend(top);
    const foot = document.createElement('div'); foot.className = 'tt-foot';
    foot.append(info); const ver = $('.version', left); if (ver) foot.append(ver);
    lay.append(foot);
    const cap = $('.ceremony-cap', el); if (cap) foot.append(cap);
  };
  const enter = T.enter.bind(T);
  T.enter = function () {
    const first = !this.played;
    this.el.classList.remove('go');
    enter();
    document.body.classList.add('on-title');
    // 등장 연출: 첫 우승 사진을 받은 뒤 로고 → 이어하기 → 모드 → 메뉴 순서로 한 번에 (예전에는 칸마다 따로 늦게 떠서 어수선했다). 두 번째 진입부터는 바로
    const go = () => { if (this.el.classList.contains('go')) return; this.el.classList.add('go'); this.readyAt = Date.now(); };
    this.readyAt = 0;
    if (!first) go();
    else { const sl = this.CEREMONY[this.cerIndex ?? this.CEREMONY.length - 1], im = new Image(); im.onload = im.onerror = go; im.src = `assets/ceremony/${sl[0]}.webp`; setTimeout(go, 1500); }
    const box = $('.t2-cont', this.el); if (!box) return;
    this.modes();
    const L = latest(), R = SaveSystem.again;
    if (R) {   // 접속이 끊기기 직전 커리어 진행 (저장 안 한 부분까지)
      const t = R.team || (R.state && R.state.team) || {};
      box.hidden = false;
      box.innerHTML = `<button class="t2-resume"><div class="t2-logo">${t.logo ? `<img src="${t.logo}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : `<b>${UI.esc(t.short || '?')}</b>`}</div>
      <div class="t2-rt"><small>이어하기 · 커리어 · 접속 끊기기 직전</small><b>${UI.esc(R.label || '')}</b><span>${(R.date || '').replace(/-/g, '.')}${t.league ? ` · ${t.league}` : ''}</span></div><i>▶</i></button>`;
      const go = () => { SaveSystem.again = null; SaveSystem.restart({ state: R.state }); };
      box.querySelector('.t2-resume').onclick = () => typeof IntroVideo !== 'undefined' ? IntroVideo.play(go) : go();
      return;
    }
    if (!L) { box.innerHTML = ''; box.hidden = true; return; }
    const [slot, d] = L, t = d.team || {}, P = SaveSystem.parse(slot) || {};
    box.hidden = false;
    box.innerHTML = `<button class="t2-resume"><div class="t2-logo">${t.logo ? `<img src="${t.logo}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : `<b>${UI.esc(t.short || '?')}</b>`}</div>
      <div class="t2-rt"><small>이어하기 · ${P.fz ? '판타지' : `커리어 · ${SaveSystem.TAG[P.tag] || '저장'}`} · ${ago(d.savedAt)}</small><b>${UI.esc(d.label || '')}</b><span>${(d.date || '').replace(/-/g, '.')}${t.league ? ` · ${t.league}` : ''}</span></div><i>▶</i></button>`;
    box.querySelector('.t2-resume').onclick = () => SaveSystem.load(slot);
  };
  // 모드 카드 (들어올 때마다 다시: 저장 수 · 판타지 진행 여부가 바뀐다)
  T.modes = function () {
    const box = $('.t2-modes', this.el); if (!box) return;
    const n = SaveSystem.careers().length, F = window.LM_BETA && typeof Fantasy !== 'undefined' ? SaveSystem.fantasy() : null; let setup = false; try { setup = !!localStorage.getItem('lm27.fzSetup'); } catch (e) {}
    box.innerHTML = `<div class="t2-mode">
        <div class="t2-mh"><b>커리어</b><span>실제 2026 시즌 일정 위에서 한 팀의 감독으로</span></div>
        <div class="t2-mb"><button data-m="new" class="${n ? '' : 'pri'}">새 커리어</button><button data-m="load"${n ? '' : ' disabled'}>불러오기${n ? ` <small>${n}</small>` : ''}</button></div>
      </div>${window.LM_BETA && typeof Fantasy !== 'undefined' ? `<div class="t2-mode fz">
        <div class="t2-mh"><b>판타지 <em>BETA</em></b><span>팀을 고르면 선수는 전원 FA — 팩으로 로스터를 채웁니다 · 저장 1칸</span></div>
        <div class="t2-mb">${F ? `<button data-m="fz-go">이어하기</button><button data-m="fz-new">새로 시작</button>` : `<button data-m="fz-start">${setup ? '창단 이어서' : '시작하기'}</button>`}</div>
      </div>` : ''}`;
  };
  T.mode = function (m) {
    const A = this.actions;
    if (m === 'new') return A.new.call(this);
    if (m === 'load') return A.load.call(this);
    if (m === 'fz-go') return SaveSystem.load(SaveSystem.FZ);
    if (m === 'fz-start') return Fantasy.start();
    if (m === 'fz-new') { const d = SaveSystem.fantasy() || {};
      return UI.modal({ title: '새 판타지 시작', body: `판타지는 저장 칸이 <b>하나</b>입니다. 새로 시작하면 지금 판타지<br><b>${UI.esc(d.label || '')}</b> (${(d.date || '').replace(/-/g, '.')})<br>는 <b>바로 삭제</b>되고 되돌릴 수 없습니다.`,
        actions: [{ label: '취소' }, { label: '삭제하고 새로 시작', primary: true, onClick: () => { SaveSystem.dropFantasy(); Fantasy.start(); this.modes(); } }] }); }
  };
  const leave = T.leave.bind(T);
  T.leave = function () { leave(); document.body.classList.remove('on-title'); };
})();
