// 관리자 통계 (베타 · 디자인 미리보기): 상단바 설정 옆. 지금 접속 중 + 커리어 · 판타지별 로그인 / 비로그인 기기 수 · 총 접속 시간
//   기간: 가로 막대 손잡이 1 ~ 90일(하루 단위), 맨 오른쪽 = 전체 기간. 처음엔 1일
//   숫자는 아직 서버와 잇지 않은 예시 값 (fake). 연결할 때: supabase/migrations/20261211000000_admin_log.sql 의 admin_log(p_days)
const AdminLog = {
  days: 1,   // 91 = 전체
  label(d) { return d >= 91 ? '전체 기간' : d === 1 ? '오늘 (1일)' : `최근 ${d}일`; },
  hms(s) { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h.toLocaleString()}시간 ${m}분` : `${m}분`; },
  // 예시 값: 기간이 길수록 기기는 천천히(재방문 겹침), 시간은 거의 비례해 늘어난다
  fake(d) {
    const n = d >= 91 ? 140 : d, dev = k => Math.round(k * Math.pow(n, .62)), sec = (k, dv) => Math.round(dv * k * Math.sqrt(n) * 60);
    const c = { md: dev(46), gd: dev(118) }, f = { md: dev(19), gd: dev(64) };
    c.ms = sec(38, c.md); c.gs = sec(21, c.gd); f.ms = sec(17, f.md); f.gs = sec(11, f.gd);
    return { career: c, fantasy: f, online: 37, onlineMember: 14 };
  },
  // 시간대별 (예시): 0~23시 접속 기기 — 새벽엔 적고 저녁 9~11시가 가장 많다
  hours() { const d = Math.min(91, this.days); return Array.from({ length: 24 }, (_, h) => Math.round(6 + 52 * Math.exp(-Math.pow((h - 21.5) / 3.2, 2)) + 22 * Math.exp(-Math.pow((h - 13) / 2.5, 2)) + 40 * Math.exp(-Math.pow((h + 2.5) / 3.2, 2)) + (d % 5) * .8 * Math.sin(h))); },
  // 배터리 사용량 그래프 모양: 칸마다 번갈아 어두운 배경 · 둥근 막대 · 점선 평균 · 오른쪽 눈금 · 지금 시각 동그라미
  // 시간대별 로그인 · 비로그인 (예시): 기기 수 · 사용 시간(초)
  hourData() {
    const n = this.days >= 91 ? 140 : this.days;
    return this.hours().map((v, h) => { const m = Math.round(v * (.28 + .06 * Math.sin(h * .7))), g = v - m; return { h, m, g, ms: Math.round(m * 31 * 60 * Math.sqrt(n)), gs: Math.round(g * 19 * 60 * Math.sqrt(n)) }; });
  },
  hourDetail(x) {
    if (!x) return '<div class="al-hd al-hd-empty">막대를 누르면 그 시간대의 로그인 · 비로그인 사용 기기와 사용 시간이 나와요</div>';
    return `<div class="al-hd"><b class="al-hd-t">${x.h}시 ~ ${x.h + 1}시</b>
      <span><i class="m"></i>로그인 <b>${x.m.toLocaleString()}대</b> · ${this.hms(x.ms)}</span>
      <span><i class="g"></i>비로그인 <b>${x.g.toLocaleString()}대</b> · ${this.hms(x.gs)}</span>
      <span class="al-hd-sum">합계 <b>${(x.m + x.g).toLocaleString()}대</b> · ${this.hms(x.ms + x.gs)}</span></div>`;
  },
  // 배터리 사용량 그래프 모양: 칸마다 번갈아 어두운 배경 · 둥근 막대(로그인 · 비로그인 나란히) · 점선 평균 · 오른쪽 눈금 · 모든 시간 표시 · 누르면 자세히
  hourSvg() {
    const D = this.hourData(), mx = Math.ceil(Math.max(...D.map(x => Math.max(x.m, x.g))) / 10) * 10, avg = Math.round(D.reduce((a, x) => a + x.m + x.g, 0) / D.length / 2), now = new Date().getHours(), pct = n => n / mx * 100;
    const sel = this.selH != null ? D[this.selH] : null;
    return `<div class="al-hc">
      <div class="al-hc-plot">
        ${D.map(x => `<div class="al-hc-col${x.h % 2 ? ' odd' : ''}${this.selH === x.h ? ' sel' : ''}" data-h="${x.h}" title="${x.h}시 · 로그인 ${x.m}대 · 비로그인 ${x.g}대"><div class="al-hc-bar m${x.h === now ? ' now' : ''}" style="height:${Math.max(3, pct(x.m))}%"></div><div class="al-hc-bar g" style="height:${Math.max(3, pct(x.g))}%"></div></div>`).join('')}
        <div class="al-hc-avg" style="bottom:${pct(avg)}%"></div>
      </div>
      <div class="al-hc-axis"><span style="bottom:100%">${mx}</span><span style="bottom:${pct(avg)}%">${avg}<em>평균</em></span><span style="bottom:0">0</span></div>
      <div class="al-hc-x">${D.map(x => `<span>${x.h === now ? `<b class="al-hc-now">${x.h}</b>` : x.h}</span>`).join('')}</div>
      <div class="al-hc-unit">(시)</div>
    </div>
    <div class="al-legend"><i class="m"></i>로그인 기기 <i class="g"></i>비로그인 기기</div>
    <div class="al-hd-box">${this.hourDetail(sel)}</div>`;
  },
  render(el, tab = 'log') {
    this.tab = tab;
    el.innerHTML = `<div class="cr-page al-page">
      <div class="al-head"><h2>${tab === 'graph' ? '그래프' : '관리자 통계'}</h2><div class="al-hr"><span class="al-now-pill">현재 접속 <b class="al-now-n">—</b>명</span><button class="al-ref">새로고침</button></div></div>
      <div class="al-range">
        <div class="al-rtop"><span>기간</span><b class="al-rv"></b></div>
        <div class="al-track"><div class="al-fill"></div><div class="al-knob" tabindex="0"></div></div>
        <div class="al-ticks"><span>1일</span><span>30일</span><span>60일</span><span>90일</span><span>전체</span></div>
      </div>
      <div class="al-body"></div>
      <p class="al-note">디자인 미리보기 — 숫자는 예시 값입니다 (서버와 아직 연결하지 않음)</p>
    </div>`;
    const tr = el.querySelector('.al-track'), kb = el.querySelector('.al-knob');
    const set = d => { d = Math.max(1, Math.min(91, Math.round(d))); if (d === this.days && el._drawn) return; this.days = d; el._drawn = 1; this.draw(el); };
    const at = x => { const r = tr.getBoundingClientRect(); set(1 + (x - r.left) / r.width * 90); };
    tr.onpointerdown = e => { tr.setPointerCapture(e.pointerId); at(e.clientX); tr.onpointermove = ev => at(ev.clientX); };
    tr.onpointerup = tr.onpointercancel = () => { tr.onpointermove = null; };
    kb.onkeydown = e => { if (e.key === 'ArrowRight') set(this.days + 1); if (e.key === 'ArrowLeft') set(this.days - 1); };
    el.querySelector('.al-ref').onclick = () => this.draw(el);
    this.draw(el);
  },
  draw(el) {
    const d = this.fake(this.days), p = (this.days - 1) / 90 * 100;
    el.querySelector('.al-fill').style.width = p + '%'; el.querySelector('.al-knob').style.left = p + '%';
    el.querySelector('.al-rv').textContent = this.label(this.days);
    el.querySelector('.al-now-n').textContent = d.online.toLocaleString();
    const C = d.career, F = d.fantasy, N = v => v.toLocaleString();
    const row = (mode, kind, dv, s, cls = '') => `<tr class="${cls}"><th>${mode}</th><td>${kind}</td><td class="al-n">${N(dv)}대</td><td class="al-n">${this.hms(s)}</td></tr>`;
    const cs = C.ms + C.gs, fs = F.ms + F.gs, cp = Math.round(cs / (cs + fs) * 1000) / 10;
    const md = C.md + F.md, gd = C.gd + F.gd, mp = Math.round(md / (md + gd) * 1000) / 10;
    if (this.tab !== 'graph') { el.querySelector('.al-body').innerHTML = `
      <table class="al-table">
        <thead><tr><th>모드</th><th>구분</th><th>접속 기기</th><th>총 접속 시간</th></tr></thead>
        <tbody>
          <tr class="al-live"><th colspan="2">지금 접속 중</th><td class="al-n" colspan="2">${N(d.online)}명 <small>(로그인 ${d.onlineMember} · 비로그인 ${d.online - d.onlineMember})</small></td></tr>
          ${row('커리어 모드', '로그인', C.md, C.ms)}${row('', '비로그인', C.gd, C.gs)}${row('', '합계', C.md + C.gd, cs, 'al-sum')}
          ${row('판타지 모드', '로그인', F.md, F.ms)}${row('', '비로그인', F.gd, F.gs)}${row('', '합계', F.md + F.gd, fs, 'al-sum')}
        </tbody>
      </table>
`; return; }
    // 날짜별 추이 (예시): 기간 안의 하루하루 접속 기기 수 (전체 = 최근 90일)
    const nd = Math.min(90, this.days), days = Array.from({ length: nd }, (_, i) => { const t = nd - 1 - i, w = 1 + .18 * Math.sin(t * .9) + .08 * Math.cos(t * 2.3) + (t % 7 === 5 || t % 7 === 6 ? .25 : 0); return { t, c: Math.round(164 * w), f: Math.round(83 * w * (1 + .1 * Math.sin(t * .4))) }; }), mx = Math.max(...days.map(x => x.c + x.f));
    el.querySelector('.al-body').innerHTML = `
      <div class="al-charts al-charts-g">
        <div class="al-chart">
          <h4>모드 비율 <small>커리어 · 판타지 (접속 시간 기준)</small></h4>
          <div class="al-bar"><div class="al-seg-c" style="width:${cp}%"><span>커리어 ${cp}%</span></div><div class="al-seg-f" style="width:${100 - cp}%"><span>판타지 ${Math.round((100 - cp) * 10) / 10}%</span></div></div>
          <div class="al-legend"><i class="c"></i>커리어 모드 ${this.hms(cs)} <i class="f"></i>판타지 모드 ${this.hms(fs)}</div>
        </div>
        <div class="al-chart al-pie-box">
          <h4>기기 비율 <small>로그인 · 비로그인</small></h4>
          <div class="al-pie-wrap"><div class="al-pie" style="--a:${mp}%"><div class="al-pie-in"><b>${N(md + gd)}</b><small>전체 기기</small></div></div>
            <div class="al-legend al-legend-v"><div><i class="m"></i>로그인 <b>${mp}%</b> <small>${N(md)}대</small></div><div><i class="g"></i>비로그인 <b>${Math.round((100 - mp) * 10) / 10}%</b> <small>${N(gd)}대</small></div></div></div>
        </div>
      <div class="al-chart al-trend">
        <h4>시간대별 사용량 <small>${nd === 1 ? '오늘' : `최근 ${nd}일 평균`} · 한 시간마다 접속 기기 (한국 시간)</small></h4>
        ${this.hourSvg()}
      </div>
      <div class="al-chart al-trend">
        <h4>날짜별 접속 기기 <small>${nd === 1 ? '오늘' : `최근 ${nd}일`} · 커리어 + 판타지</small></h4>
        <div class="al-cols">${days.map(x => `<div class="al-col" title="${x.t ? x.t + '일 전' : '오늘'} · 커리어 ${x.c} · 판타지 ${x.f}"><div class="f" style="height:${x.f / mx * 100}%"></div><div class="c" style="height:${x.c / mx * 100}%"></div></div>`).join('')}</div>
        <div class="al-ticks"><span>${nd === 1 ? '오늘' : nd - 1 + '일 전'}</span><span>오늘</span></div>
        <div class="al-legend"><i class="c"></i>커리어 모드 <i class="f"></i>판타지 모드</div>
      </div>
      </div>`;
    el.querySelectorAll('.al-hc-col').forEach(c => c.onclick = () => { this.selH = +c.dataset.h; el.querySelectorAll('.al-hc-col').forEach(x => x.classList.toggle('sel', x === c)); el.querySelector('.al-hd-box').innerHTML = this.hourDetail(this.hourData()[this.selH]); });
  },
};
Views['admin-log'] = el => AdminLog.render(el, 'log');
Views['admin-graph'] = el => AdminLog.render(el, 'graph');
