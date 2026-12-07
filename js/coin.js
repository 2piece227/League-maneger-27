// 코인 아이콘 통일: 화면에 나오는 🪙 이모지를 모두 같은 그림(assets/img/coin.png)으로 바꾼다.
//   이모지는 기기마다(아이폰 · 갤럭시 · 윈도우) 모양이 달라서, 글자 대신 그림을 넣는다. 토스트 · 메일 · 버튼 등 어디서 나오든 자동으로.
(function () {
  const CH = '🪙', SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, OPTION: 1, TITLE: 1 };
  const st = document.createElement('style');
  st.textContent = '.coin-i{display:inline-block;width:1.05em;height:1.05em;vertical-align:-.17em;margin:0 .08em;object-fit:contain;user-select:none;pointer-events:none}';
  document.head.appendChild(st);
  const fix = n => {
    const p = n.parentNode; if (!p || SKIP[p.nodeName] || p.isContentEditable) return;
    const parts = n.nodeValue.split(CH); if (parts.length < 2) return;
    const f = document.createDocumentFragment();
    parts.forEach((s, i) => { if (i) { const im = document.createElement('img'); im.src = 'assets/img/coin.png'; im.alt = '코인'; im.className = 'coin-i'; im.draggable = false; f.appendChild(im); } if (s) f.appendChild(document.createTextNode(s)); });
    p.replaceChild(f, n);
  };
  const scan = root => {
    if (root.nodeType === 3) { if (root.nodeValue.includes(CH)) fix(root); return; }
    if (root.nodeType !== 1 || SKIP[root.nodeName]) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: t => t.nodeValue.includes(CH) ? 1 : 3 }), L = [];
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
