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
