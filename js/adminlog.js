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
  // 메뉴 · 탭 목록: 커리어는 상단바 메뉴(NAV)를 그대로 (이 파일을 읽을 때 찍어 둔다), 판타지는 판타지 모드 메뉴 (js/fantasy.js에서 바꾸는 모양)
  CAREER_NAV: (typeof NAV !== 'undefined' ? NAV : []).filter(m => m.id !== 'admin').map(m => ({ label: m.label, tabs: m.tabs.filter(t => !t[2]).map(t => t[1]) })),
  BASE_NAV: JSON.stringify((typeof NAV !== 'undefined' ? NAV : []).filter(m => m.id !== 'admin').map(m => ({ id: m.id, label: m.label, tabs: m.tabs }))),
  get FANTASY_NAV() {
    try { return Fantasy.navEdit(JSON.parse(this.BASE_NAV)).map(m => ({ label: m.label, tabs: m.tabs.filter(t => !t[2]).map(t => t[1]) })); } catch (e) { return []; }
  },
  // 예시 값: 이름마다 고정된 가중치 × 기간
  seed(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; },
  tbl(head, rows) { return `<table class="al-table al-t2"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`; },
  modeBox(key, title, M, navs) {
    const N = v => v.toLocaleString(), H = s => this.hms(s);
    const sum = this.tbl(['비로그인 기기', '로그인 기기', '총 사용 시간', '비로그인 사용 시간', '로그인 사용 시간'],
      `<tr><td class="al-n">${N(M.gd)}대</td><td class="al-n">${N(M.md)}대</td><td class="al-n al-b">${H(M.gs + M.ms)}</td><td class="al-n">${H(M.gs)}</td><td class="al-n">${H(M.ms)}</td></tr>`);
    // 탭별 시간은 모드 총 시간을 가중치로 나눈 값 (합계 = 위 표), 기기 수는 그 탭을 한 번이라도 연 기기
    const all = navs.flatMap(m => m.tabs.map(t => ({ m: m.label, t, w: .15 + this.seed(key + m.label + t) * .85 }))), W = all.reduce((a, x) => a + x.w, 0);
    const rows = navs.map(m => m.tabs.map((t, ti) => { const x = all.find(y => y.m === m.label && y.t === t), f = x.w / W, r = { gd: Math.max(1, Math.round(M.gd * Math.min(1, x.w * .9))), md: Math.max(1, Math.round(M.md * Math.min(1, x.w * .95))), gs: Math.round(M.gs * f), ms: Math.round(M.ms * f) }; return `<tr class="${ti ? '' : 'al-mtop'}"><th>${ti ? '' : m.label}</th><td>${t}</td><td class="al-n">${N(r.gd)}대</td><td class="al-n">${N(r.md)}대</td><td class="al-n">${H(r.gs)}</td><td class="al-n">${H(r.ms)}</td><td class="al-n al-b">${H(r.gs + r.ms)}</td></tr>`; }).join('')).join('');
    const open = (this.openBox ||= {})[key];
    return `<section class="al-mode"><h3>${title}</h3>${sum}
      <details class="al-fold" data-k="${key}"${open ? ' open' : ''}><summary>${key === 'career' ? '경기 판 수 · ' : '경기 · 온라인 대련 · 팩 · 강화 · '}메뉴 · 탭별 이용 시간 <small>펼치기</small></summary>
        ${key === 'career' ? this.games(M) : this.fzGames(M)}
        ${this.tbl(['메뉴', '탭', '비로그인 기기', '로그인 기기', '비로그인 시간', '로그인 시간', '총 시간'], rows)}
      </details></section>`;
  },
  logBody(d) {
    const C = d.career, F = d.fantasy, N = v => v.toLocaleString(), H = s => this.hms(s);
    const gd = C.gd + F.gd, md = C.md + F.md, gs = C.gs + F.gs, ms = C.ms + F.ms;
    const top = this.tbl(['전체 기기', '비로그인 기기', '로그인 기기', '총 사용 시간 (커리어 + 판타지)', '비로그인 사용 시간', '로그인 사용 시간'],
      `<tr class="al-live"><td class="al-n">${N(gd + md)}대</td><td class="al-n">${N(gd)}대</td><td class="al-n">${N(md)}대</td><td class="al-n">${H(gs + ms)}</td><td class="al-n">${H(gs)}</td><td class="al-n">${H(ms)}</td></tr>`);
    return `<section class="al-mode"><h3>전체</h3>${top}</section>${this.modeBox('career', '커리어 모드', C, this.CAREER_NAV)}${this.modeBox('fantasy', '판타지 모드', F, this.FANTASY_NAV)}`;
  },
  // 그래프 탭: 가장 오래 플레이한 사용자 TOP 5 (예시) — 로그인 사용자는 이름, 비로그인은 기기 번호 앞자리
  top5() {
    const n = this.days >= 91 ? 140 : this.days, k = Math.sqrt(n);
    const U = [['예시유저1', 1, 'career', 9.4], ['예시유저2', 1, 'fantasy', 8.1], ['기기 #a3f9', 0, 'career', 7.2], ['예시유저3', 1, 'career', 6.6], ['기기 #07c2', 0, 'fantasy', 5.3]];
    return `<div class="al-chart al-trend"><h4>이용 시간 TOP 5 <small>${this.label(this.days)}</small></h4><ol class="al-rank">${U.map(([nm, mem, mode, h], i) => { const s = Math.round(h * 3600 * k * (1 + this.seed(nm) * .2)); return `<li><span class="al-rk r${i + 1}">${i + 1}</span><b>${nm}</b><em class="${mem ? 'm' : 'g'}">${mem ? '로그인' : '비로그인'}</em><small>주로 ${mode === 'career' ? '커리어' : '판타지'}</small><span class="al-rbar"><i style="width:${h / 9.4 * 100}%"></i></span><b class="al-rt">${this.hms(s)}</b></li>`; }).join('')}</ol></div>`;
  },
  // 그래프 탭: 기간별 접속 기록 선 그래프 (로그인 + 비로그인 합계). 1일이면 시간마다, 그 밖엔 하루마다 (전체 = 최근 90일)
  lineChart() {
    const one = this.days === 1, nd = Math.min(90, this.days);
    const pts = one ? this.hourData().map(x => ({ l: x.h + '시', v: x.m + x.g }))
      : Array.from({ length: nd }, (_, i) => { const t = nd - 1 - i, dt = new Date(Date.now() + 9 * 36e5 - t * 864e5); return { l: `${dt.getUTCMonth() + 1}/${dt.getUTCDate()}`, v: Math.round(247 * (1 + .16 * Math.sin(t * .9) + .07 * Math.cos(t * 2.3) + ((dt.getUTCDay() + 6) % 7 >= 5 ? .22 : 0) - t * .004)) }; });
    const W = 760, Hh = 220, L = 40, R = 12, T = 14, B = 26, n = pts.length, mx = Math.ceil(Math.max(...pts.map(p => p.v)) * 1.1 / 10) * 10;
    const x = i => L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)), y = v => T + (1 - v / mx) * (Hh - T - B);
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    const step = Math.max(1, Math.ceil(n / 8)), sum = pts.reduce((a, p) => a + p.v, 0);
    return `<div class="al-chart al-trend"><h4>접속 기록 <small>${one ? '오늘 · 시간마다' : `${this.label(this.days)} · 하루마다`} · 로그인 + 비로그인 기기</small></h4>
      <div class="al-lc-sum">${one ? '오늘 접속' : '기간 합계'} <b>${sum.toLocaleString()}</b>회 · 평균 <b>${Math.round(sum / n).toLocaleString()}</b>${one ? '/시간' : '/일'} · 최고 <b>${Math.max(...pts.map(p => p.v)).toLocaleString()}</b></div>
      <svg class="al-lc" viewBox="0 0 ${W} ${Hh}">
        <defs><linearGradient id="alLg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3a8" stop-opacity=".35"/><stop offset="1" stop-color="#fff3a8" stop-opacity="0"/></linearGradient></defs>
        ${[0, .25, .5, .75, 1].map(f => `<line x1="${L}" x2="${W - R}" y1="${y(mx * f)}" y2="${y(mx * f)}" class="g"/><text x="${L - 6}" y="${y(mx * f) + 4}" text-anchor="end">${Math.round(mx * f)}</text>`).join('')}
        ${pts.map((p, i) => (i % step === 0 && n - 1 - i >= step * .6) || i === n - 1 ? `<text x="${x(i)}" y="${Hh - 6}" text-anchor="${i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'}">${p.l}</text>` : '').join('')}
        <path d="${d}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z" fill="url(#alLg)"/><path d="${d}" class="ln"/>
        ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="${n > 40 ? 2 : 3.2}" class="pt"><title>${p.l} · ${p.v.toLocaleString()}대</title></circle>`).join('')}
      </svg></div>`;
  },
  // 로그 탭: 접속 기록 한 줄씩 (예시) — 최근 것이 맨 위. 기간이 길수록 더 많이 (최대 60줄)
  events() {
    const MAX = 100, n = Math.min(MAX, 12 + this.days * 4), now = Date.now() + 9 * 36e5, modes = ['커리어', '판타지'];
    const PK = (typeof Packs !== 'undefined' && Packs.LIST || []).filter(p => p.price).map(p => p.name), CP = Object.keys((typeof Coupon !== 'undefined' && Coupon.LIST) || {});
    const pick = (L, k) => L[Math.floor(this.seed(k) * L.length)] || '';
    const actOf = i => { const r = this.seed('a' + i), N = v => v.toLocaleString();
      if (r < .16) return this.seed('io' + i) < .55 ? ['접속', 'in'] : [`나감 · 머문 시간 ${this.hms(Math.round(300 + this.seed('st' + i) * 9000))}`, 'out'];
      if (r < .28) return [`쿠폰 사용 · ${pick(CP, 'c' + i) || 'BOSANGTEST'}`, 'in'];
      if (r < .44) { const src = pick(['경기 승리 보상', '일일보상', '이벤트 미션', '온라인 대련 승리', '업적'], 'r' + i); return [`자원 획득 · ${src} · 🪙 +${N(Math.round(200 + this.seed('v' + i) * 4800))}`, 'in']; }
      if (r < .58) { const vs = this.seed('vs' + i) > .4 ? '예시유저' + (1 + Math.floor(this.seed('q' + i) * 30)) : '기기 #' + Math.floor(this.seed('qq' + i) * 65535).toString(16).padStart(4, '0');
        if (this.seed('se' + i) < .5) return [`온라인 경기 시작 · vs ${vs}`, 'mv'];
        const w = this.seed('w' + i) > .5; return [`온라인 경기 끝 · vs ${vs} · ${w ? '승리 2:1' : '패배 0:2'}`, w ? 'in' : 'out']; }
      if (r < .66) { const T = [[94, 120, 3], [88, 45, 1], [85, 30, 1], [0, 20, 0]], ovr = 80 + Math.floor(this.seed('x' + i) * 16), t = T.find(x => ovr >= x[0]), pr = t[2] && this.seed('xp' + i) < .35;
        return [`교환 · RS27 카드 (OVR ${ovr}) → ${pr ? `강화 보호권 ${t[2]}장` : `이벤트 토큰 🎟 ${t[1]}`}`, 'mv']; }
      if (r < .8) return [`팩 개봉 · ${pick(PK, 'p' + i) || '루키 팩'} · 최고 OVR ${78 + Math.floor(this.seed('o' + i) * 18)}`, 'mv'];
      const lv = 1 + Math.floor(this.seed('l' + i) * 9), ok = this.seed('k' + i) > .4; return [`강화 · +${lv} → +${ok ? lv + 1 : lv} ${ok ? '성공' : '실패'}`, ok ? 'in' : 'out']; };
    let t = now; const rows = Array.from({ length: n }, (_, i) => {
      t -= Math.round((1 + this.seed('t' + i) * (this.days === 1 ? 25 : 25 * Math.min(this.days, 90) / 3)) * 60e3 + this.seed('s' + i) * 59e3);
      const d = new Date(t), r = this.seed('e' + i), mem = r < .32, a = actOf(i);
      const dev = mem ? `예시유저${1 + Math.floor(r * 30)}` : `기기 #${Math.floor(this.seed('d' + i) * 65535).toString(16).padStart(4, '0')}`;
      const tm = `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}`;
      const ip = `${[211, 175, 121, 59, 118, 222][Math.floor(this.seed('ip' + dev) * 6)]}.${Math.floor(this.seed('ip2' + dev) * 255)}.${Math.floor(this.seed('ip3' + dev) * 255)}.${1 + Math.floor(this.seed('ip4' + dev) * 253)}`;   // 예시 IP 전체 (실제 연결 때는 관리자 로그인 뒤에만 보이게 다시 정한다)
      return `<div class="al-tl"><span class="t">[${tm}]</span> <span class="u">${dev}</span><span class="s">/</span><span class="${mem ? 'lm' : 'lg'}">${mem ? '로그인' : '비로그인'}</span><span class="s">/</span><span class="ip">${ip}</span><span class="s">/</span><span class="md">${/^(접속|나감)/.test(a[0]) && r > .5 ? '커리어' : '판타지'}</span><span class="s">/</span><span class="al-ev ${a[1]}">${a[0]}</span></div>`;
    }).join('');
    return `<div class="al-term"><div class="al-term-bar"><i></i><i></i><i></i><span>활동 로그 — ${this.label(this.days)} · 최근 ${n}건 (최대 ${MAX}줄, 이전 기록 자동 삭제) · 접속 · 나감 · 쿠폰 · 자원 획득 · 온라인 경기 · 교환 · 팩 개봉 · 강화 · 형식: [시간] 유저 이름/로그인 유무/IP/모드/내용</span></div>
      <div class="al-term-body">${rows}<div class="al-tl al-cur">$ <span class="al-blink">▍</span></div></div></div>`;
  },
  // 로그 탭 위: 코인 (판타지, 예시) — 전체 지급 · 이벤트 지급 · 많이 번 TOP 5 · 많이 가진 TOP 5
  coins() {
    const n = this.days >= 91 ? 140 : this.days, k = Math.sqrt(n), N = v => Math.round(v).toLocaleString();
    const ev = 182000 * n * (1 + this.seed('ev' + n) * .1), all = ev + 655000 * n * (1 + this.seed('all' + n) * .1);
    const rank = (key, list, val) => `<ol class="al-rank">${list.map(([nm, mem], i) => { const v = val(i, nm); return `<li><span class="al-rk r${i + 1}">${i + 1}</span><b>${nm}</b><em class="${mem ? 'm' : 'g'}">${mem ? '로그인' : '비로그인'}</em><small></small><span class="al-rbar"><i style="width:${Math.round(100 - i * 14 - this.seed(key + i) * 6)}%"></i></span><b class="al-rt">🪙 ${N(v)}</b></li>`; }).join('')}</ol>`;
    const earn = [['예시유저4', 1], ['기기 #3b1e', 0], ['예시유저1', 1], ['예시유저8', 1], ['기기 #c07a', 0]];
    const hold = [['예시유저2', 1], ['예시유저4', 1], ['기기 #9d02', 0], ['예시유저6', 1], ['기기 #3b1e', 0]];
    return `<div class="al-coin-cards">
        <div class="al-cc"><span>전체 지급 코인</span><b>🪙 ${N(all)}</b><small>${this.label(this.days)} · 보상 · 경기 · 이벤트 · 쿠폰 합계</small></div>
        <div class="al-cc"><span>이벤트 코인</span><b>🪙 ${N(ev)}</b><small>일일보상 · 기간 이벤트 · 쿠폰 · 전체의 ${Math.round(ev / all * 100)}%</small></div>
        <div class="al-cc"><span>가장 많이 가진 사람</span><b>${hold[0][0]}</b><small>보유 🪙 ${N(2480000 + 9000 * n)}</small></div>
      </div>
      <div class="al-charts">
        <div class="al-chart"><h4>코인 많이 번 TOP 5 <small>${this.label(this.days)}</small></h4>${rank('e', earn, i => (310000 - i * 46000) * k)}</div>
        <div class="al-chart"><h4>코인 많이 가진 TOP 5 <small>지금 보유</small></h4>${rank('h', hold, i => (2480000 + 9000 * n) * (1 - i * .17))}</div>
      </div>`;
  },
  // 로그 탭: 지금까지 만든 쿠폰 전부 (js/coupon.js Coupon.LIST 그대로) — 보상 · 기한 · 만료 여부. 사용 횟수는 예시 값
  couponList() {
    const L = (typeof Coupon !== 'undefined' && Coupon.LIST) || {}, today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
    const reward = c => c.admin ? '개발자 권한 켜기' : c.unadmin ? '개발자 권한 끄기' : c.stats ? '관리자 통계 메뉴 열기'
      : [c.coins ? `🪙 ${c.coins.toLocaleString()}` : '', c.puzzle ? `퍼즐 조각 ${c.puzzle}` : '', c.desc && !c.coins && !c.puzzle ? c.desc : ''].filter(Boolean).join(' · ') || '—';
    const D = v => v ? v.replace(/-/g, '.') : '';
    const SO = this.cpSort ||= 'new', isA = c => c.admin || c.unadmin || c.stats || c.adminOnly ? 1 : 0, live = c => c.until && today > c.until ? 2 : c.from && today < c.from ? 1 : 0;
    const all = Object.entries(L).reverse().map((e, k) => [...e, k]).sort((x, y) => SO === 'admin' ? isA(y[1]) - isA(x[1]) || x[2] - y[2] : SO === 'live' ? live(x[1]) - live(y[1]) || x[2] - y[2] : x[2] - y[2]), PG = 10, pages = Math.max(1, Math.ceil(all.length / PG)), pg = this.cpPage = Math.min(Math.max(1, this.cpPage || 1), pages);
    const rows = all.slice((pg - 1) * PG, pg * PG).map(([code, c]) => {
      const exp = c.until && today > c.until, wait = c.from && today < c.from;
      const st = exp ? ['만료', 'out'] : wait ? ['시작 전', 'mv'] : ['사용 중', 'in'];
      const per = `${c.from ? D(c.from) : '처음부터'} ~ ${c.until ? D(c.until) : '기한 없음'}`;
      const kind = c.admin || c.unadmin || c.stats || c.adminOnly ? ['관리자 전용', 'g'] : c.limit ? [`선착순 ${c.limit.toLocaleString()}명`, 'm'] : ['일반', 'm'];
      const used = c.admin || c.unadmin || c.stats ? '—' : `${Math.min(c.limit || 1e9, Math.round(20 + this.seed('cp' + code) * 400)).toLocaleString()}회${c.limit ? ` / ${c.limit.toLocaleString()}` : ''}`;
      return `<tr><td><code class="al-code">${UI.esc(code)}</code></td><td>${UI.esc(c.name || '')}</td><td><em class="al-tag ${kind[1]}">${kind[0]}</em></td><td>${reward(c)}</td><td class="al-ev-t">${per}</td><td><span class="al-ev ${st[1]}">${st[0]}</span></td><td>${c.hidden ? '<em class="al-tag g">숨김</em>' : '<em class="al-tag m">공개</em>'}${c.infinite ? ' <em class="al-tag g">무제한</em>' : ''}</td><td class="al-n">${used}</td></tr>`;
    }).join('');
    return `<div class="al-chart al-cp"><h4>쿠폰 <small>지금까지 만든 쿠폰 ${Object.keys(L).length}개</small></h4>
      <div class="al-seg2 al-cps">${[['new', '최신순'], ['admin', '관리자 권한순'], ['live', '유효한 순']].map(([k, t]) => `<button data-so="${k}" class="${SO === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="al-ev-wrap">${this.tbl(['코드', '이름', '종류', '보상', '기간', '상태', '표시', '사용'], rows)}</div>
      ${pages > 1 ? `<div class="al-pager">${Array.from({ length: pages }, (_, i) => `<button data-pg="${i + 1}" class="${i + 1 === pg ? 'on' : ''}">${i + 1}</button>`).join('')}</div>` : ''}</div>`;
  },
  // 커리어: 경기 판 수 (예시) — 종류별 판 수 · 기기 수 · 사용 시간(로그인 / 비로그인)
  games(M, K = [['공식 경기 · 직접 관전', .42, .5, 2400], ['공식 경기 · 결과만 보기', .78, .5, 25], ['스크림', .55, .35, 900], ['국제대회', .12, .2, 2600]], title = '경기 판 수', unit = '판', share = .55, tail = true) {
    const N = v => v.toLocaleString(), H = s => this.hms(s);
    let T = { n: 0, gd: 0, md: 0, gs: 0, ms: 0 };
    const rows0 = K.map(([nm, reach, per, sec]) => {
      const gd = Math.round(M.gd * reach), md = Math.round(M.md * Math.min(1, reach * 1.15)), gn = Math.round(gd * per * (this.days >= 91 ? 60 : Math.sqrt(this.days) * 3) * (1 + this.seed(nm) * .3)), mn = Math.round(md * per * 1.4 * (this.days >= 91 ? 60 : Math.sqrt(this.days) * 3) * (1 + this.seed('m' + nm) * .3));
      return { nm, gd, md, n: gn + mn, gs: gn * sec, ms: mn * sec };
    });
    // 경기 시간은 커리어 총 사용 시간의 약 55% 안에 들도록 맞춘다 (예시 값이 위 표와 어긋나지 않게)
    const rg = M.gs * share / Math.max(1, rows0.reduce((a, r) => a + r.gs, 0)), rm = M.ms * share / Math.max(1, rows0.reduce((a, r) => a + r.ms, 0));
    const rows = rows0.map(r => { r.gs = Math.round(r.gs * rg); r.ms = Math.round(r.ms * rm); Object.keys(T).forEach(k => T[k] += r[k]); const { nm, gd, md } = r;
      return `<tr><th>${nm}</th><td class="al-n al-b">${N(r.n)}${unit}</td><td class="al-n">${N(gd)}대</td><td class="al-n">${N(md)}대</td><td class="al-n">${H(r.gs)}</td><td class="al-n">${H(r.ms)}</td><td class="al-n al-b">${H(r.gs + r.ms)}</td></tr>`;
    }).join('');
    return `<div class="al-sub">${title}</div>${this.tbl(['종류', unit === '판' ? '판 수' : '횟수', '비로그인 기기', '로그인 기기', '비로그인 시간', '로그인 시간', '총 시간'], rows + `<tr class="al-sum"><th>합계</th><td class="al-n al-b">${N(T.n)}${unit}</td><td class="al-n">—</td><td class="al-n">—</td><td class="al-n">${H(T.gs)}</td><td class="al-n">${H(T.ms)}</td><td class="al-n al-b">${H(T.gs + T.ms)}</td></tr>`)}${tail ? '<div class="al-sub">메뉴 · 탭별 이용 시간</div>' : ''}`;
  },
  // 판타지: 경기 · 온라인 대련(따로) · 팩 개봉 · 강화 (예시) — 커리어 경기 표와 같은 모양
  fzGames(M) {
    return this.games(M, [['리그 경기 · 직접 관전', .45, .6, 2100], ['리그 경기 · 결과만 보기', .7, .7, 25], ['이벤트 경기', .3, .3, 1500]], '경기 판 수 (온라인 대련 제외)', '판', .3, false)
      + this.games(M, [['온라인 대련 · 승리', .22, .5, 1900], ['온라인 대련 · 패배', .22, .5, 1800], ['온라인 대련 · 기권 · 끊김', .06, .2, 600]], '온라인 대련', '판', .2, false)
      + this.games(M, this.packKinds(), '팩 개봉 횟수', '회', .06, false)
      + this.games(M, [['강화 성공', .5, 1.6, 6], ['강화 실패', .5, 1.4, 6], ['보호권 사용', .2, .4, 4]], '강화 횟수', '회', .05, true);
  },
  // 팩 종류: 게임의 팩 목록(js/packs.js Packs.LIST) 그대로 — 스타터 5종은 하나로, 무리 이름은 Packs.GROUPS. 싼 팩일수록 많이 연다 (예시)
  packKinds() {
    const P = typeof Packs !== 'undefined' && Packs.LIST; if (!P) return [['팩', .5, 1, 8]];
    const G = Object.fromEntries((Packs.GROUPS || []).map(g => [g[0], g[1]])), seen = {};
    return P.filter(p => !seen[p.name] && (seen[p.name] = 1)).map(p => { const cheap = p.price ? Math.max(.05, 1 - Math.log10(p.price) / 6) : (p.g === 'start' ? 1 : .15);
      return [`${G[p.g] || p.g} · ${p.name}`, Math.min(1, cheap * (.6 + this.seed('pk' + p.id) * .4)), cheap * 1.6, 8]; });
  },
  // ── 관리 탭: IP 밴 / 해제 (디자인 미리보기 — 이 브라우저에만 저장, 나중에 Supabase로 교체) ──
  banLoad() { try { return JSON.parse(localStorage.getItem('lm27.adminBans2')) || { list: [], hist: [] }; } catch (e) { return { list: [], hist: [] }; } },
  banSave(b) { try { localStorage.setItem('lm27.adminBans2', JSON.stringify(b)); } catch (e) {} },
  esc(t) { return String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); },
  ts(t) { const d = new Date(t), z = v => String(v).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; },
  term(title, rows) { return `<div class="al-term al-ban-term"><div class="al-term-bar"><i></i><i></i><i></i><span>${title}</span></div><div class="al-term-body">${rows}<div class="al-tl al-cur">$ <span class="al-blink">▍</span></div></div></div>`; },
  banView(body) {
    const b = this.banLoad(), E = v => this.esc(v);
    body.innerHTML = `
      <div class="al-ban-form"><div class="al-seg2"><button data-m="ban" class="${this.banMode !== 'unban' ? 'on' : ''}">밴</button><button data-m="unban" class="${this.banMode === 'unban' ? 'on' : ''}">해제</button></div><input class="al-ban-ip" placeholder="IP 주소 입력 (예: 118.205.63.248)" inputmode="decimal" autocomplete="off"><button class="al-ban-go ${this.banMode === 'unban' ? 'un' : ''}">${this.banMode === 'unban' ? '해제' : '밴'}</button></div>
      <p class="al-ban-msg"></p>
      ${this.term(`밴 · 해제 내역 — ${b.hist.length}건 · 형식: [시간] 구분/IP/사유`, b.hist.slice().reverse().map(h => `<div class="al-tl"><span class="t">[${this.ts(h.at)}]</span> <span class="${h.type === 'ban' ? 'out' : 'in'}">${h.type === 'ban' ? '밴' : '해제'}</span><span class="s">/</span><span class="ip">${E(h.ip)}</span><span class="s">/</span><span>${E(h.reason || '—')}</span></div>`).join('') || '<div class="al-tl t">아직 기록이 없어요</div>')}
      <h4 class="al-sub">현재 밴된 IP <small>${b.list.length}개</small></h4>
      ${b.list.length ? `<table class="al-table al-ban-t"><thead><tr><th>IP</th><th>밴한 시간</th><th>사유</th></tr></thead><tbody>${b.list.slice().reverse().map(x => `<tr><td class="al-mono">${E(x.ip)}</td><td class="al-mono">${this.ts(x.at)}</td><td>${E(x.reason)}</td></tr>`).join('')}</tbody></table>` : '<p class="al-empty">밴된 IP가 없어요</p>'}`;
    const ip = body.querySelector('.al-ban-ip'), msg = t => body.querySelector('.al-ban-msg').textContent = t;
    body.querySelector('.al-ban-go').onclick = () => {
      const v = ip.value.trim();
      if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(v) && !/^[0-9a-f:]+$/i.test(v)) return msg('IP 형식이 올바르지 않아요');
      if (this.banMode === 'unban') {
        const i = b.list.findIndex(x => x.ip === v); if (i < 0) return msg('밴된 IP가 아니에요');
        if (!confirm(`${v} 밴을 풀까요?`)) return;
        b.list.splice(i, 1); b.hist.push({ type: 'unban', ip: v, reason: '', at: Date.now() }); this.banSave(b); this.banView(body); return;
      }
      if (b.list.some(x => x.ip === v)) return msg('이미 밴된 IP예요');
      this.reasonBox(v, reason => { const at = Date.now(); b.list.push({ ip: v, reason, at }); b.hist.push({ type: 'ban', ip: v, reason, at }); this.banSave(b); this.banView(body); });
    };
    body.querySelectorAll('.al-seg2 button').forEach(t => t.onclick = () => { this.banMode = t.dataset.m; const keep = ip.value; this.banView(body); body.querySelector('.al-ban-ip').value = keep; body.querySelector('.al-ban-ip').focus(); });
    ip.onkeydown = e => { if (e.key === 'Enter') body.querySelector('.al-ban-go').click(); };
  },
  reasonBox(ip, done) {
    const w = document.createElement('div'); w.className = 'al-modal';
    w.innerHTML = `<div class="al-modal-c"><h4>${this.esc(ip)} 밴</h4><textarea class="al-reason" rows="3" maxlength="200" placeholder="밴 사유를 적어주세요"></textarea><p class="al-ban-msg"></p><div class="al-modal-b"><button class="al-cancel">취소</button><button class="al-ok">밴하기</button></div></div>`;
    document.body.appendChild(w);
    const ta = w.querySelector('.al-reason'); ta.focus();
    const close = () => w.remove();
    w.querySelector('.al-cancel').onclick = close; w.onclick = e => { if (e.target === w) close(); };
    w.querySelector('.al-ok').onclick = () => { const r = ta.value.trim(); if (!r) { w.querySelector('.al-ban-msg').textContent = '사유를 입력해야 밴할 수 있어요'; return; } close(); done(r); };
  },
  render(el, tab = 'log') {
    this.tab = tab;
    el.innerHTML = `<div class="cr-page al-page">
      <div class="al-head"><h2>${tab === 'graph' ? '그래프' : tab === 'events' ? '코인 · 쿠폰' : tab === 'access' ? '로그' : tab === 'ban' ? '관리' : '통계'}</h2><div class="al-hr"><span class="al-now-pill">현재 접속 <b class="al-now-n">—</b>명</span><button class="al-ref" title="새로고침" aria-label="새로고침"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 4v5h-5"/></svg></button></div></div>
      <div class="al-range"${tab === 'access' || tab === 'ban' ? ' hidden' : ''}>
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
    el.querySelector('.al-ref').onclick = e => { const b = e.currentTarget; b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin'); this.draw(el, 1); };
    this.draw(el, 1);
  },
  draw(el, force) {
    const d = this.fake(this.days), p = (this.days - 1) / 90 * 100;
    el.querySelector('.al-fill').style.width = p + '%'; el.querySelector('.al-knob').style.left = p + '%';
    el.querySelector('.al-rv').textContent = this.label(this.days);
    el.querySelector('.al-now-n').textContent = d.online.toLocaleString();
    const C = d.career, F = d.fantasy, N = v => v.toLocaleString();
    const row = (mode, kind, dv, s, cls = '') => `<tr class="${cls}"><th>${mode}</th><td>${kind}</td><td class="al-n">${N(dv)}대</td><td class="al-n">${this.hms(s)}</td></tr>`;
    const cs = C.ms + C.gs, fs = F.ms + F.gs, cp = Math.round(cs / (cs + fs) * 1000) / 10;
    const md = C.md + F.md, gd = C.gd + F.gd, mp = Math.round(md / (md + gd) * 1000) / 10;
    if (this.tab === 'events') { const B = el.querySelector('.al-body'); B.innerHTML = this.coins() + this.couponList(); B.querySelectorAll('.al-cps button').forEach(x => x.onclick = () => { this.cpSort = x.dataset.so; this.cpPage = 1; const y = scrollY; this.draw(el); scrollTo(0, y); }); B.querySelectorAll('.al-pager button').forEach(x => x.onclick = () => { this.cpPage = +x.dataset.pg; const y = scrollY; this.draw(el); scrollTo(0, y); }); return; }
    if (this.tab === 'ban') { this.banView(el.querySelector('.al-body')); return; }
    if (this.tab === 'access') { const b = el.querySelector('.al-body'); if (force || !b.innerHTML) b.innerHTML = this.events(); else b.querySelector('.al-term')?.classList.add('al-stale'); return; }
    if (this.tab !== 'graph') { el.querySelector('.al-body').innerHTML = this.logBody(d); el.querySelectorAll('.al-fold').forEach(f => f.ontoggle = () => { (this.openBox ||= {})[f.dataset.k] = f.open; }); return; }
    const nd = Math.min(90, this.days);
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
      ${this.lineChart()}
      ${this.top5()}
      <div class="al-chart al-trend">
        <h4>시간대별 사용량 <small>${nd === 1 ? '오늘' : `최근 ${nd}일 평균`} · 한 시간마다 접속 기기 (한국 시간)</small></h4>
        ${this.hourSvg()}
      </div>
      </div>`;
    el.querySelectorAll('.al-hc-col').forEach(c => c.onclick = () => { this.selH = +c.dataset.h; el.querySelectorAll('.al-hc-col').forEach(x => x.classList.toggle('sel', x === c)); el.querySelector('.al-hd-box').innerHTML = this.hourDetail(this.hourData()[this.selH]); });
  },
};
Views['admin-log'] = el => AdminLog.render(el, 'log');
Views['admin-graph'] = el => AdminLog.render(el, 'graph');
Views['admin-events'] = el => AdminLog.render(el, 'events');
Views['admin-access'] = el => AdminLog.render(el, 'access');
Views['admin-ban'] = el => AdminLog.render(el, 'ban');
Views['vip-blank'] = el => { el.innerHTML = ''; };
