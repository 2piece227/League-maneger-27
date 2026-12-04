// 타이틀 화면 개편: 우승 세레머니 사진을 주인공으로(가운데 트로피 그림은 뺀다), 마지막 저장 '이어하기' 카드, 메뉴를 주 메뉴 · 보조 메뉴로 나눈다
(() => {
  const T = Screens.title;
  const latest = () => {
    const G = SaveSystem.groups(), all = [...G.career, ...G.fantasy].map(([id, , d]) => [id, d]).filter(([, d]) => d && d.savedAt);
    return all.sort((a, b) => b[1].savedAt.localeCompare(a[1].savedAt))[0] || null;
  };
  const ago = iso => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`; };
  const init = T.init.bind(T);
  T.init = function () {
    init();
    const el = this.el, menu = $('.main-menu', el); if (!menu) return;
    el.classList.add('t2');
    // 보조 메뉴(설정 · 업데이트 노트 · 디스코드)는 아래 한 줄로
    const sub = document.createElement('div'); sub.className = 't2-sub';
    ['settings', 'updates', 'discord'].forEach(k => { const b = menu.querySelector(`[data-action="${k}"]`); if (b) { b.classList.add('t2-mini'); sub.appendChild(b); } });
    menu.after(sub);
    const cont = document.createElement('div'); cont.className = 't2-cont'; menu.before(cont);
    const info = document.createElement('div'); info.className = 't2-info';
    info.innerHTML = `<span>실제 2026 시즌 데이터</span><i></i><span>LCK · LPL · LEC · LCS ${App.db.teams.length}개 팀</span><i></i><span>${App.db.teams.reduce((s, t) => s + t.players.length, 0)}명 선수</span>`;
    sub.after(info);
  };
  const enter = T.enter.bind(T);
  T.enter = function () {
    enter();
    document.body.classList.add('on-title');
    const box = $('.t2-cont', this.el); if (!box) return;
    const L = latest();
    if (!L) { box.innerHTML = ''; box.hidden = true; $('.main-menu [data-action="new"]', this.el)?.classList.add('t2-pri'); return; }
    const [slot, d] = L, t = d.team || {};
    box.hidden = false; $('.main-menu [data-action="new"]', this.el)?.classList.remove('t2-pri');
    box.innerHTML = `<button class="t2-resume"><div class="t2-logo">${t.logo ? `<img src="${t.logo}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : `<b>${UI.esc(t.short || '?')}</b>`}</div>
      <div class="t2-rt"><small>이어하기 · ${/^f/.test(slot) ? '판타지 ' : ''}${/auto$/.test(slot) ? '자동 저장' : `슬롯 ${slot.replace(/^f/, '')}`} · ${ago(d.savedAt)}</small><b>${UI.esc(d.label || '')}</b><span>${(d.date || '').replace(/-/g, '.')}${t.league ? ` · ${t.league}` : ''}</span></div><i>▶</i></button>`;
    box.querySelector('.t2-resume').onclick = () => SaveSystem.load(slot);
  };
  const leave = T.leave.bind(T);
  T.leave = function () { leave(); document.body.classList.remove('on-title'); };
})();
