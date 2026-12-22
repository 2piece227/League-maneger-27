// 화면 모양 뽑기 (옛 화면 ↔ React 화면 비교용): 태그 · 속성(순서 무시) · class(순서 무시) · style(정리) · 글자만. React가 끼운 투명 상자(data-react · data-html)는 없는 셈 친다
//   브라우저 안에서 돈다: page.evaluate(`(${domShape})(선택자)`)
module.exports = function domShape(sel) {
  const SKIP = new Set(['selected', 'value', 'checked', 'onerror', 'data-fb', 'data-retry', 'loading', 'aria-hidden', 'onclick', 'data-n', 'data-i', 'data-tip', 'data-x', 'data-y', 'data-hide', 'data-wl', 'data-ban', 'data-show', 'data-unban', 'data-board', 'data-t']), sp = s => s.replace(/\s+/g, ' ');
  // 줄 안에 놓이는 요소인가 (사이의 빈칸이 화면에 보이는가). 가로 · 세로로 늘어놓는 상자(flex · grid) 안에서는 아니라고 나온다
  const inline = n => { if (!n || n.nodeType !== 1) return false; const c = getComputedStyle(n); return c.display.startsWith('inline') && c.float === 'none' && !/absolute|fixed/.test(c.position); };
  const flat = n => { const out = []; for (const c of n.childNodes) { if (c.nodeType === 3) { if (typeof out[out.length - 1] === 'string') out[out.length - 1] += c.data; else out.push(c.data); } else if (c.nodeType === 1) { if (c.classList.contains('lz-hide') || (c.style && c.style.display === 'none')) continue; if (c.dataset && ('react' in c.dataset || 'html' in c.dataset)) for (const x of flat(c)) { if (typeof x === 'string' && typeof out[out.length - 1] === 'string') out[out.length - 1] += x; else out.push(x); } else out.push(c); } } return out; };
  const kids = n => flat(n).map((x, i, L) => { if (typeof x !== 'string') return node(x); const s = sp(x), t = s.trim(), a = inline(L[i - 1]), b = inline(L[i + 1]); return t ? (s[0] === ' ' && a ? ' ' : '') + t + (s[s.length - 1] === ' ' && b ? ' ' : '') : s && a && b ? ' ' : ''; }).filter(x => x !== '');
  const node = n => {
    if (/^ol|OL$/.test(n.tagName) && n.classList.contains('pl-top') && !window.__fixedPlay) return ['OL', 'pl-top (실제 시간)'];
    const at = []; for (const a of n.attributes) { if (SKIP.has(a.name) || a.value === 'undefined') continue; let v = a.value; if (a.name === 'class') { v = [...new Set(v.split(/\s+/).filter(Boolean))].sort().join(' '); if (!v) continue; } else if (a.name === 'style') { v = n.style.cssText.replace(/\s+/g, '').replace(/localhost:\d+/g, ''); if (n.tagName === 'IMG') v = v.replace('visibility:hidden;', ''); if (!v) continue; } else if (/^(data-)?src$/.test(a.name)) v = v.replace(/([?&])(v|r)=[\w.]+/g, ''); at.push((a.name === 'data-src' ? 'src' : a.name) + '=' + v); }
    if (n.tagName === 'SELECT') at.push('고른 값=' + n.value); if (n.tagName === 'INPUT') at.push('값=' + (/checkbox|radio/.test(n.type) ? n.checked : n.value));
    if (n.tagName === 'IMG' && n.dataset.pf != null && !n.naturalWidth) return ['I', '', n.dataset.pf];   // 못 받은 카드 사진: 다시 받는 중이거나 이름 첫 글자 (바뀌는 때는 기다린 시간에 달렸다)
    if (n.classList.contains('lv-kdabox') && !n.classList.contains('on')) return ['DIV', 'lv-kdabox'];   // 닫힌 점수표: 옛 화면은 안 보이는 내용이 남는다
    if (n.matches('.lv-kdabox > .hd')) return '';   // 점수표 제목: 옛 화면은 여는 순간에만 없다가 다음 갱신에 생긴다
    if (n.classList.contains('ols-unread') && n.hidden) return '';   // 안 읽은 채팅 0개: 옛 화면은 숨긴 채 옛 숫자가 남는다
    if (n.tagName === 'svg') return ['svg', n.innerHTML.replace(/\bav\d+/g, 'av').replace(/ data-(tip|x|y)="[^"]*"/g, '').replace(/pzp\d\d[a-z0-9]*/g, 'pzp').replace(/\s+/g, ' ').replace(/> </g, '><').replace(/ "/g, '"').trim()];
    return [n.tagName, at.sort().join('|'), ...kids(n)];
  };
  const b = typeof sel === 'string' ? document.querySelector(sel) : sel; return b ? JSON.stringify(kids(b)) : '(없음)';
};
