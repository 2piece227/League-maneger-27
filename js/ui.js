// 화면 모듈 등록소 (js/screens/*.js가 여기에 붙는다)
const Screens = {};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const UI = {
  // actions: [{ label, primary, onClick }] — onClick이 false를 반환하면 모달을 닫지 않는다.
  modal({ title, body, actions = [{ label: '닫기' }] }) {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-head">${title}</div>
        <div class="modal-body">${body}</div>
        <div class="modal-foot"></div>
      </div>`;
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    const foot = $('.modal-foot', back);
    actions.forEach(a => {
      const b = document.createElement('button');
      b.className = a.primary ? 'btn-primary' : 'btn-ghost';
      b.textContent = a.label;
      b.onclick = () => { if (a.onClick && a.onClick(back) === false) return; close(); };
      foot.appendChild(b);
    });
    back.addEventListener('click', e => { if (e.target === back) close(); });
    document.addEventListener('keydown', onKey);
    $('#modal-root').appendChild(back);
    return back;
  },

  // 이미지가 없거나 로딩에 실패하면 fallback HTML로 바꾼다
  img(url, cls, fallback) {
    if (!url) return fallback;
    const js = UI.esc(fallback.replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
    return `<img class="${cls}" src="${UI.esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='${js}'">`;
  },

  stars(n, max = 5) {
    return `<span class="stars">${'★'.repeat(n)}<i>${'★'.repeat(max - n)}</i></span>`;
  },

  // 화면 아래 잠깐 뜨는 알림
  toast(text, ms = 2200) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('on'));
    setTimeout(() => { el.classList.remove('on'); setTimeout(() => el.remove(), 300); }, ms);
  },

  esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },
};

// 게임 안 확인창 (브라우저 기본 confirm 대신 — 베타 제보: 게임 화면이랑 따로 논다). 확인이면 true, 취소 · 바깥 · Esc면 false
UI.ask = function (text, ok = '확인', title = '확인') {
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v); } };
    UI.modal({ title, body: `<p style="white-space:pre-line">${UI.esc(text)}</p>`, actions: [{ label: '취소', onClick: () => fin(false) }, { label: ok, primary: true, onClick: () => fin(true) }] });
    const back = document.querySelectorAll('.modal-back'), last = back[back.length - 1];
    if (last) new MutationObserver((m, o) => { if (!last.isConnected) { o.disconnect(); fin(false); } }).observe(last.parentNode || document.body, { childList: true });
  });
};

// 긴 표 가볍게: 앞 60줄만 보여 주고 나머지는 숨겼다가(레이아웃·그리기 생략) 스크롤이 끝에 닿으면 60줄씩 펼침 (2026-12-09)
UI.lazyRows = function (tb, first = 60) {
  if (!tb) return;
  const rows = [...tb.children];
  if (rows.length <= first + 20) return;
  rows.slice(first).forEach(r => r.classList.add('lz-hide'));
  let shown = first;
  const sent = document.createElement('tr'); sent.className = 'lz-sent'; sent.innerHTML = '<td colspan="99"><button class="btn-ghost sm lz-all">전체 펼치기 (' + rows.length + '줄)</button></td>';
  sent.querySelector('.lz-all').onclick = e => { e.stopPropagation(); rows.forEach(r => r.classList.remove('lz-hide')); shown = rows.length; io.disconnect(); sent.remove(); };
  tb.appendChild(sent);
  const io = new IntersectionObserver(es => {
    if (!es.some(e => e.isIntersecting)) return;
    rows.slice(shown, shown + 60).forEach(r => r.classList.remove('lz-hide')); shown += 60;
    tb.appendChild(sent);
    if (shown >= rows.length) { io.disconnect(); sent.remove(); }
  }, { rootMargin: '600px' });
  io.observe(sent);
};
