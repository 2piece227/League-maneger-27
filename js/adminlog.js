// 관리자 로그 (베타): 상단바 설정 옆. 커리어 · 판타지별 로그인 / 비로그인 기기 수 · 총 접속 시간 · 지금 접속 중
//   서버: supabase/migrations/20261211000000_admin_log.sql 의 admin_log() (합계만 돌려준다)
const AdminLog = {
  range: 0,
  hms(s) { s = Math.round(+s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h.toLocaleString()}시간 ${m}분` : `${m}분`; },
  async load() {
    const r = await fetch(`${Cloud.URL}/rest/v1/rpc/admin_log`, { method: 'POST', headers: { apikey: Cloud.KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_days: this.range }) });
    if (!r.ok) throw new Error(r.status + ' ' + (await r.text()).slice(0, 120));
    return r.json();
  },
  card(lb, d) {
    d = d || {}; const md = +d.memberDev || 0, gd = +d.guestDev || 0;
    return `<div class="al-card"><h3>${lb}</h3>
      <div class="al-row"><span>로그인 기기</span><b>${md.toLocaleString()}대</b><em>${this.hms(d.memberSec)}</em></div>
      <div class="al-row"><span>비로그인 기기</span><b>${gd.toLocaleString()}대</b><em>${this.hms(d.guestSec)}</em></div>
      <div class="al-row al-sum"><span>합계</span><b>${(md + gd).toLocaleString()}대</b><em>${this.hms((+d.memberSec || 0) + (+d.guestSec || 0))}</em></div></div>`;
  },
  async render(el) {
    el.innerHTML = `<div class="cr-page al-page"><div class="al-head"><h2>관리자 로그</h2>
      <div class="al-seg">${[[0, '전체'], [1, '오늘'], [7, '7일'], [30, '30일']].map(([v, l]) => `<button data-v="${v}" class="${this.range === v ? 'on' : ''}">${l}</button>`).join('')}<button data-v="r">새로고침</button></div></div>
      <div class="al-body">불러오는 중…</div></div>`;
    el.querySelectorAll('.al-seg button').forEach(b => b.onclick = () => { if (b.dataset.v !== 'r') this.range = +b.dataset.v; this.render(el); });
    const body = el.querySelector('.al-body');
    try {
      const d = await this.load(), M = d.modes || {};
      body.innerHTML = `<div class="al-now">지금 접속 중 <b>${(+d.online || 0).toLocaleString()}명</b> <small>(로그인 ${(+d.onlineMember || 0)} · 비로그인 ${(+d.online || 0) - (+d.onlineMember || 0)} · 최근 6분)</small></div>
        <div class="al-grid">${this.card('커리어 모드', M.career)}${this.card('판타지 모드', M.fantasy)}</div>
        <p class="al-note">기기 수는 기기마다 무작위 번호로 셉니다 · 접속 시간은 화면을 켜 두고 자리를 비운 시간은 빠집니다 · 통계 공유를 끈 기기는 빠집니다</p>`;
    } catch (e) {
      body.innerHTML = `<div class="al-err">불러오지 못했습니다 (${UI.esc(e.message)})<br>Supabase SQL Editor에서 supabase/migrations/20261211000000_admin_log.sql 을 한 번 실행해 주세요.</div>`;
    }
  },
};
Views['admin-log'] = el => AdminLog.render(el);
