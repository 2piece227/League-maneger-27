// 베타 경로(/beta-…/)에서만: 브라우저 저장소를 실제 사이트와 분리한다. 같은 도메인이라 그냥 두면 베타가 실제 세이브를 읽고 고쳐 버린다.
//   localStorage · sessionStorage 키 앞에 'beta:'를 붙이고, IndexedDB 이름 뒤에 '-beta'를 붙인다. 화면 구석에 BETA 표시
//   실제 사이트 경로에서는 아무 일도 하지 않는다. 다른 모든 스크립트보다 먼저 읽어야 한다.
(() => {
  // 깃허브 주소(github.io) 숨은 입구: 새 커리어 출생지에 입장 코드를 넣으면 그 숨김 빌드로 이동한다 (js/screens/profile.js)
  //   예전 링크(이 주소)는 항상 예전 사이트로 연다 — 예전에는 코드를 넣은 브라우저를 다음부터 자동으로 숨김 빌드로 보내 '예전 링크를 열면 베타가 나온다'는 혼란이 있었다
  //   대신 코드를 넣었던 브라우저에는 오른쪽 아래에 '숨김 빌드 열기' 버튼만 띄운다. 주소 뒤에 /off (또는 ?off) 를 붙이면 그 기억도 지운다
  if (/github\.io$/.test(location.hostname) && !/\/beta-[a-z0-9]+\//.test(location.pathname)) {
    try {
      localStorage.removeItem('lm27.insider');   // 예전 입구(공개된 경로)는 쓰지 않는다
      if (/[?&](insider=)?off\b/.test(location.search)) localStorage.removeItem('lm27.insiderDir');
      else { const d = localStorage.getItem('lm27.insiderDir'); if (d && /^beta-[0-9a-f]{16}\/$/.test(d)) {
        const u = location.pathname.replace(/[^/]*$/, '') + d;
        // 경로가 실제로 있을 때만 버튼 (입장 코드가 바뀌어 없어진 경로면 기억을 지운다)
        fetch(u, { method: 'HEAD', cache: 'no-store' }).then(r => {
          if (!r.ok) { localStorage.removeItem('lm27.insiderDir'); return; }
          const add = () => { const a = document.createElement('a'); a.href = u; a.textContent = '숨김 빌드 열기 →'; a.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:99999;padding:4px 10px;border-radius:8px;background:#1e293b;color:#cbd5e1;font:600 12px/1.6 sans-serif;text-decoration:none;opacity:.8;border:1px solid #334155'; document.body.appendChild(a); };
          if (document.body) add(); else addEventListener('DOMContentLoaded', add);
        }).catch(() => {});
      } }
    } catch (e) {}
  }
  if (!/\/beta-[a-z0-9]+\//.test(location.pathname)) return;
  window.LM_BETA = true;
  const P = 'beta:', S = Storage.prototype, g = S.getItem, s = S.setItem, r = S.removeItem, k = S.key, len = Object.getOwnPropertyDescriptor(S, 'length').get;
  const mine = st => { const out = [], n = len.call(st); for (let i = 0; i < n; i++) { const x = k.call(st, i); if (x && x.startsWith(P)) out.push(x.slice(P.length)); } return out; };
  S.getItem = function (x) { return g.call(this, P + x); };
  S.setItem = function (x, v) { return s.call(this, P + x, v); };
  S.removeItem = function (x) { return r.call(this, P + x); };
  S.key = function (i) { return mine(this)[i] ?? null; };
  S.clear = function () { mine(this).forEach(x => r.call(this, P + x)); };
  Object.defineProperty(S, 'length', { configurable: true, get() { return mine(this).length; } });
  if (typeof IDBFactory !== 'undefined') {
    const o = IDBFactory.prototype.open, d = IDBFactory.prototype.deleteDatabase;
    IDBFactory.prototype.open = function (name, ...a) { return o.call(this, name + '-beta', ...a); };
    IDBFactory.prototype.deleteDatabase = function (name, ...a) { return d.call(this, name + '-beta', ...a); };
  }
  document.title = '[BETA] ' + document.title;
  addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('div');
    b.textContent = 'BETA';
    b.title = '베타 테스트 빌드 · 세이브는 실제 사이트와 따로 저장됩니다';
    b.style.cssText = 'position:fixed;left:6px;bottom:30px;z-index:99999;padding:2px 8px;border-radius:6px;background:#e2575c;color:#fff;font:700 11px/1.6 sans-serif;letter-spacing:.08em;pointer-events:auto;opacity:.85';
    document.body.appendChild(b);
  });
})();
