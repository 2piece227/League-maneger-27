// 베타 경로(/beta-…/)에서만: 브라우저 저장소를 실제 사이트와 분리한다. 같은 도메인이라 그냥 두면 베타가 실제 세이브를 읽고 고쳐 버린다.
//   localStorage · sessionStorage 키 앞에 'beta:'를 붙이고, IndexedDB 이름 뒤에 '-beta'를 붙인다. 화면 구석에 BETA 표시
//   실제 사이트 경로에서는 아무 일도 하지 않는다. 다른 모든 스크립트보다 먼저 읽어야 한다.
(() => {
  // 베타 주소(beta.lm27.party · workers.dev 미리보기): 베타 기능은 켜되 저장소는 그 주소 전용이라 'beta:'로 나눌 필요가 없다 (나중에 정식 출시 때 키를 옮길 일도 없게)
  // 정식 주소(lm27.party): 같은 빌드를 BETA 표시 · '베타' 꼬리표 없이 (판타지 포함). 저장소도 그 주소 전용
  if (/^(www\.)?lm27\.party$/.test(location.hostname)) { window.LM_BETA = true; window.LM_SITE = true; return; }
  const own = /^beta\.lm27\.party$|\.workers\.dev$/.test(location.hostname);
  if (!own && !/\/beta-[a-z0-9]+\//.test(location.pathname)) return;
  window.LM_BETA = true;
  // 깃허브 숨은 경로의 '라이브 복사본'(입장 코드는 드라이브 대외비 문서 · 베타 브랜치): lm27.party와 똑같이 보이게 (BETA 표시 · '베타' 꼬리표 없음)
  //   배포(.github/workflows/pages.yml, main)가 index.html 머리에 window.LM_COPY = 1을 넣는다. 저장소는 'live:'로 관리자 빌드('beta:')와도 따로
  const copy = !own && !!window.LM_COPY; if (copy) window.LM_SITE = true;
  // 베타 서버 · 관리자 숨은 경로: 입장 비밀번호를 맞춰야 게임이 열린다 (원문은 드라이브 대외비 문서, 여기엔 SHA-256만). 라이브 복사본은 제외
  if (!copy) {
    const KEY = 'lm27.betaPass', PASS = '4ca90a677e22029cb0ef996f72db092bca668c6eb3325ff25327eb1a01980fb1';
    const G = Storage.prototype.getItem, St = Storage.prototype.setItem;   // 아래 'beta:' 접두어 바꿔치기 전 원래 함수
    let ok = false; try { ok = G.call(localStorage, KEY) === PASS; } catch (e) {}
    if (!ok) window.LM_GATE = new Promise(done => addEventListener('DOMContentLoaded', () => {
      const d = document.createElement('div'); d.id = 'lm-gate';
      d.style.cssText = 'position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:#0b1020;color:#e8ecf5;font:15px/1.5 sans-serif;text-align:center';
      d.innerHTML = '<form style="width:100%;max-width:340px"><b style="font-size:19px">LM27 베타 테스트</b><p style="margin:8px 0 16px;color:#9aa6bf">입장 비밀번호를 입력해 주세요</p><input type="password" autocomplete="off" style="width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid #33405e;background:#141b30;color:#fff;font-size:16px"><p class="e" style="min-height:22px;margin:8px 0;color:#ff7b7b;font-size:13px"></p><button style="width:100%;padding:12px;border:0;border-radius:10px;background:#3b82f6;color:#fff;font-weight:800;font-size:15px">입장</button></form>';
      document.body.appendChild(d);
      const f = d.querySelector('form'), i = d.querySelector('input'); i.focus();
      f.onsubmit = e => {
        e.preventDefault();
        if (window.LMHash && LMHash(i.value.trim().toLowerCase()) === PASS) { try { St.call(localStorage, KEY, PASS); } catch (x) {} d.remove(); done(); }
        else { d.querySelector('.e').textContent = '비밀번호가 맞지 않습니다'; i.select(); }
      };
    }));
  }
  if (own) { addEventListener('DOMContentLoaded', () => { const b = document.createElement('div'); b.textContent = 'BETA'; b.title = '베타 테스트 빌드'; b.style.cssText = 'position:fixed;left:6px;bottom:30px;z-index:99999;padding:2px 8px;border-radius:6px;background:#e2575c;color:#fff;font:700 11px/1.6 sans-serif;letter-spacing:.08em;opacity:.85'; document.body.appendChild(b); }); return; }
  const P = copy ? 'live:' : 'beta:', S = Storage.prototype, g = S.getItem, s = S.setItem, r = S.removeItem, k = S.key, len = Object.getOwnPropertyDescriptor(S, 'length').get;
  const mine = st => { const out = [], n = len.call(st); for (let i = 0; i < n; i++) { const x = k.call(st, i); if (x && x.startsWith(P)) out.push(x.slice(P.length)); } return out; };
  S.getItem = function (x) { return g.call(this, P + x); };
  S.setItem = function (x, v) { return s.call(this, P + x, v); };
  S.removeItem = function (x) { return r.call(this, P + x); };
  S.key = function (i) { return mine(this)[i] ?? null; };
  S.clear = function () { mine(this).forEach(x => r.call(this, P + x)); };
  Object.defineProperty(S, 'length', { configurable: true, get() { return mine(this).length; } });
  if (typeof IDBFactory !== 'undefined') {
    const o = IDBFactory.prototype.open, d = IDBFactory.prototype.deleteDatabase;
    IDBFactory.prototype.open = function (name, ...a) { return o.call(this, name + (copy ? '-live' : '-beta'), ...a); };
    IDBFactory.prototype.deleteDatabase = function (name, ...a) { return d.call(this, name + (copy ? '-live' : '-beta'), ...a); };
  }
  if (copy) return;
  document.title = '[BETA] ' + document.title;
  addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('div');
    b.textContent = 'BETA';
    b.title = '베타 테스트 빌드 · 세이브는 실제 사이트와 따로 저장됩니다';
    b.style.cssText = 'position:fixed;left:6px;bottom:30px;z-index:99999;padding:2px 8px;border-radius:6px;background:#e2575c;color:#fff;font:700 11px/1.6 sans-serif;letter-spacing:.08em;pointer-events:auto;opacity:.85';
    document.body.appendChild(b);
  });
})();
