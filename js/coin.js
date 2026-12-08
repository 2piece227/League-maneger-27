// 코인 · 강화 보호권 아이콘 통일 (🛡 → assets/img/prot.png, 2026-12-08):
// 코인 아이콘 통일: 화면에 나오는 🪙 이모지를 모두 같은 그림(assets/img/coin.png)으로 바꾼다.
//   이모지는 기기마다(아이폰 · 갤럭시 · 윈도우) 모양이 달라서, 글자 대신 그림을 넣는다. 토스트 · 메일 · 버튼 등 어디서 나오든 자동으로.
(function () {
  const RE = /🪙|🛡\uFE0F?/, IMG = { '🪙': ['assets/img/coin.png', '코인'], '🛡': ['assets/img/prot.png?v=2', '강화 보호권'] }, SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, OPTION: 1, TITLE: 1 };
  const st = document.createElement('style');
  st.textContent = '.coin-i{display:inline-block;width:1.05em;height:1.05em;vertical-align:-.17em;margin:0 .08em;object-fit:contain;user-select:none;pointer-events:none}';
  document.head.appendChild(st);
  const fix = n => {
    const p = n.parentNode; if (!p || SKIP[p.nodeName] || p.isContentEditable) return;
    const parts = n.nodeValue.split(/(🪙|🛡\uFE0F?)/); if (parts.length < 2) return;
    const f = document.createDocumentFragment();
    parts.forEach((s, i) => { if (i % 2) { const [src, alt] = IMG[s.replace('\uFE0F', '')]; const im = document.createElement('img'); im.src = src; im.alt = alt; im.className = 'coin-i'; im.draggable = false; f.appendChild(im); } else if (s) f.appendChild(document.createTextNode(s)); });
    p.replaceChild(f, n);
  };
  const scan = root => {
    if (root.nodeType === 3) { if (RE.test(root.nodeValue)) fix(root); return; }
    if (root.nodeType !== 1 || SKIP[root.nodeName]) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: t => RE.test(t.nodeValue) ? 1 : 3 }), L = [];
    while (w.nextNode()) L.push(w.currentNode);
    L.forEach(fix);
  };
  const start = () => {
    scan(document.body);
    new MutationObserver(ms => ms.forEach(m => { if (m.type === 'characterData') scan(m.target); else m.addedNodes.forEach(scan); }))
      .observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  document.body ? start() : document.addEventListener('DOMContentLoaded', start);
})();
