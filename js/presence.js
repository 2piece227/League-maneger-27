// 지금 접속자 수 (lm27.party의 Cloudflare 서버 · worker.js Presence)
//   게임은 <script data-r="play">, 소개 페이지는 data-r="view" — 둘 다 센다 (보고 있는 나도 포함이라 늘 1명 이상)
//   [data-online-box]는 숫자를 받기 전까지 숨기고, [data-online]에 숫자를 쓴다. 로컬 시험: localStorage 'lm27.oserver'
(() => {
  const role = (document.currentScript && document.currentScript.dataset.r) || 'play';
  const base = () => { let o = ''; try { o = localStorage.getItem('lm27.oserver') || ''; } catch (e) {} if (o) return o; return /(^|\.)lm27\.party$|\.workers\.dev$/.test(location.hostname) ? location.origin : 'https://lm27.party'; };
  const P = window.LMOnline = {
    n: null, ws: null, tries: 0, hid: 0, ping: 0,
    paint() {
      document.querySelectorAll('[data-online]').forEach(e => { e.textContent = P.n == null ? '' : P.n.toLocaleString('ko-KR'); });
      document.querySelectorAll('[data-online-box]').forEach(e => { e.hidden = !P.n; });
    },
    open() {
      if (P.ws || document.hidden) return;
      let ws; try { ws = new WebSocket(base().replace(/^http/, 'ws') + '/api/online?r=' + role); } catch (e) { return; }
      P.ws = ws;
      ws.onopen = () => { P.tries = 0; clearInterval(P.ping); P.ping = setInterval(() => { try { ws.send('ping'); } catch (e) {} }, 30000); };
      ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (m && m.t === 'n') { P.n = m.n | 0; P.paint(); } };
      ws.onclose = () => { clearInterval(P.ping); if (P.ws === ws) P.ws = null; if (document.hidden) return; P.tries++; setTimeout(() => P.open(), P.tries <= 8 ? Math.min(60000, 2000 * 2 ** P.tries) : 5 * 60 * 1000); };   // 서버가 잠깐 막혀도(요청 한도 등) 5분마다 다시 시도
      ws.onerror = () => {};
    },
    close() { const ws = P.ws; P.ws = null; clearInterval(P.ping); if (ws) try { ws.close(1000); } catch (e) {} },
  };
  // 탭을 10분 넘게 내려 두면 세지 않는다
  document.addEventListener('visibilitychange', () => {
    clearTimeout(P.hid);
    if (document.hidden) P.hid = setTimeout(() => P.close(), 10 * 60 * 1000);
    else { P.tries = 0; P.open(); }
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => P.open()); else P.open();
})();
