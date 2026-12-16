// IP 밴: 처음 켤 때 한 번 서버에 묻고, 밴이면 화면을 막는다 (서버가 안 되면 그냥 넘어간다). 예전 js/track.js에서 밴 확인만 옮김 — 기록 보내기는 js/actlog.js
const BanCheck = {
  async ban() {
    try {
      if (typeof Cloud === 'undefined' || !Cloud.on()) return;
      const ac = typeof AbortController !== 'undefined' ? new AbortController() : null; if (ac) setTimeout(() => ac.abort(), 8000);
      const r = await fetch(`${Cloud.URL}/rest/v1/rpc/am_banned`, { method: 'POST', headers: { apikey: Cloud.KEY, 'Content-Type': 'application/json' }, body: '{}', signal: ac && ac.signal });
      if (!r.ok) return; const d = await r.json(); if (!d || !d.banned) return;
      const w = document.createElement('div'); w.className = 'lm-banned';
      w.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#0b0f1a;color:#e8ecf5;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;font:15px/1.6 system-ui,sans-serif';
      w.innerHTML = `<div><b style="font-size:20px">접속이 제한되었습니다</b><p style="margin:12px 0 0;opacity:.8">이 IP에서는 LM27을 이용할 수 없어요.</p>${d.reason ? `<p style="margin:6px 0 0;opacity:.8">사유: ${String(d.reason).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])}</p>` : ''}</div>`;
      document.body.appendChild(w);
    } catch (e) {}
  },
};
setTimeout(() => BanCheck.ban(), 1500);
