// 관리자 로그 (베타 · 디자인만): 상단바 설정 옆. 지금 접속 중 + 커리어 · 판타지별 로그인 / 비로그인 기기 수 · 총 접속 시간 표
//   기간: 가로 막대 손잡이 1 ~ 90일(하루 단위), 맨 오른쪽 = 전체 기간
//   숫자는 아직 서버와 잇지 않았다 (— 로 표시). 연결할 때: supabase/migrations/20261211000000_admin_log.sql 의 admin_log(p_days)
const AdminLog = {
  days: 91,   // 91 = 전체
  label(d) { return d >= 91 ? '전체 기간' : d === 1 ? '오늘 (1일)' : `최근 ${d}일`; },
  render(el) {
    const row = (mode, kind) => `<tr><th>${mode}</th><td>${kind}</td><td class="al-n">—</td><td class="al-n">—</td></tr>`;
    el.innerHTML = `<div class="cr-page al-page">
      <div class="al-head"><h2>관리자 로그</h2><button class="al-ref">새로고침</button></div>
      <div class="al-range">
        <div class="al-rtop"><span>기간</span><b class="al-rv">${this.label(this.days)}</b></div>
        <input type="range" class="al-slider" min="1" max="91" step="1" value="${this.days}">
        <div class="al-ticks"><span>1일</span><span>30일</span><span>60일</span><span>90일</span><span>전체</span></div>
      </div>
      <table class="al-table">
        <thead><tr><th>모드</th><th>구분</th><th>접속 기기</th><th>총 접속 시간</th></tr></thead>
        <tbody>
          <tr class="al-live"><th colspan="2">지금 접속 중</th><td class="al-n" colspan="2">—명 <small>(로그인 — · 비로그인 —)</small></td></tr>
          ${row('커리어 모드', '로그인')}${row('', '비로그인')}<tr class="al-sum"><th></th><td>합계</td><td class="al-n">—</td><td class="al-n">—</td></tr>
          ${row('판타지 모드', '로그인')}${row('', '비로그인')}<tr class="al-sum"><th></th><td>합계</td><td class="al-n">—</td><td class="al-n">—</td></tr>
        </tbody>
      </table>
      <p class="al-note">디자인 미리보기 — 숫자는 아직 서버와 연결하지 않았습니다</p>
    </div>`;
    const sl = el.querySelector('.al-slider'), rv = el.querySelector('.al-rv');
    const paint = () => { sl.style.setProperty('--p', ((sl.value - 1) / 90 * 100) + '%'); rv.textContent = this.label(+sl.value); };
    sl.oninput = () => { this.days = +sl.value; paint(); }; paint();
  },
};
Views['admin-log'] = el => AdminLog.render(el);
