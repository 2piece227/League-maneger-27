// 이미지가 가끔 깨져 보이는 문제 (네트워크 순간 끊김 등): 실패하면 잠시 뒤 한 번 다시 받고, 그래도 안 되면 깨진 아이콘 대신 숨긴다.
(function () {
  document.addEventListener('error', e => {
    const im = e.target;
    if (!im || im.tagName !== 'IMG' || !im.isConnected || im.hasAttribute('onerror') || im.onerror || !im.getAttribute('src')) return;   // 자체 대체 처리가 있는 이미지는 건드리지 않음
    const n = +(im.dataset.retry || 0);
    if (n < 3) {
      im.dataset.retry = n + 1;
      const src = im.getAttribute('src').replace(/([?&])r=\d+$/, '').replace(/[?&]$/, '');
      setTimeout(() => { im.loading = 'eager'; im.src = src + (src.includes('?') ? '&' : '?') + 'r=' + (n + 1); }, 300 * (n + 1));
    } else if (im.dataset.pf != null) { const i = document.createElement('i'); i.textContent = im.dataset.pf; i.dataset.n = im.dataset.pf; im.replaceWith(i); }   // 팩 카드 사진: 끝내 안 되면 이름 첫 글자로
    else im.style.visibility = 'hidden';
  }, true);
})();

// 위키(fandom) 이미지는 작은 크기로 받는다: 팀 로고 원본이 5000×5000 PNG라 한 장을 펼치면 약 100MB —
//   휴대폰 브라우저가 메모리 부족으로 페이지를 다시 읽던(강제 새로고침) 원인 (2.0.1). 데이터 파일은 tools/img-small.py로 이미 바꿨고,
//   여기서는 예전 세이브 · 캐시된 데이터처럼 원본 주소가 들어와도 화면에 넣는 순간 작은 주소로 바꾼다 (로고 512px · 그 밖 640px)
(function () {
  const RX = /^(https:\/\/static\.wikia\.nocookie\.net\/[^?#]+?\/revision\/latest)(?!\/scale)([?#].*)?$/;
  const small = u => { if (typeof u !== 'string') return u; const m = RX.exec(u); if (!m) return u;
    return m[1] + '/scale-to-width-down/' + (/logo/i.test(m[1].split('/revision/')[0].split('/').pop()) ? 512 : 640) + (m[2] || ''); };
  window.LMImg = { small };
  try {
    const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    if (d && d.set) Object.defineProperty(HTMLImageElement.prototype, 'src', { ...d, set(v) { d.set.call(this, small(String(v))); } });   // im.src = … · new Image()
  } catch (e) {}
  const sa = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (n, v) { return sa.call(this, n, this.tagName === 'IMG' && n === 'src' ? small(String(v)) : v); };
  const fix = im => { const s = im.getAttribute('src'), t = small(s); if (t !== s) sa.call(im, 'src', t); };
  // innerHTML로 들어온 이미지: 화면에 붙자마자 (그리기 전) 주소를 바꿔 원본을 펼치지 않게
  const scan = n => { if (n.nodeType !== 1) return; if (n.tagName === 'IMG') fix(n); else if (n.firstElementChild) n.querySelectorAll('img[src*="static.wikia"]').forEach(fix); };
  new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(scan); }).observe(document.documentElement, { childList: true, subtree: true });
})();
