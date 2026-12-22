// 관리자 메뉴: 상단바 설정 옆 (쿠폰 bibotong). 통계 · 그래프 · 코인/쿠폰 · 로그 · 관리
//   숫자는 전부 Supabase에서 불러온다 (supabase/migrations/20261211000000_admin_log.sql):
//   admin_dashboard(일수) · admin_logs() · admin_bans() · admin_ban(ip, 사유) · admin_unban(ip) — 관리자 계정(admins 표)만 된다
//   아직 기록이 없으면 0 · 빈 칸으로 나온다 (예시 값 없음)
const AdminLog = {
  days: 1,   // 91 = 전체
  data: null, err: '', logs: null, bans: null,
  label(d) { return d >= 91 ? '전체 기간' : d === 1 ? '오늘 (1일)' : `최근 ${d}일`; },
  hms(s) { s = Math.round(+s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h.toLocaleString()}시간 ${m}분` : `${m}분`; },
  N(v) { return Math.round(+v || 0).toLocaleString(); },
  esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); },
  ts(t) { const d = new Date(t), z = v => String(v).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; },
  // 서버 부르기 (관리자 아니면 오류 메시지)
  async call(fn, args) {
    if (typeof Cloud === 'undefined' || !Cloud.on()) throw new Error('서버(Supabase)가 꺼져 있어요');
    if (!Cloud.member()) throw new Error('관리자 디스코드 계정으로 로그인해야 볼 수 있어요');
    try { return await Cloud.call(fn, args); } catch (e) {
      const m = String(e && e.message || e);
      throw new Error(/관리자만/.test(m) ? '관리자 계정이 아니에요 (admins 표에 등록된 계정만 볼 수 있어요)' : /does not exist|Could not find/i.test(m) ? '서버에 관리자 SQL이 아직 없어요 (admin_log.sql 실행 필요)' : m);
    }
  },
  async load(what) {
    try {
      if (what === 'dash') this.data = await this.call('admin_dashboard', { p_days: this.days >= 91 ? 0 : this.days });
      if (what === 'logs') this.logs = await this.call('admin_logs');
      if (what === 'bans') this.bans = await this.call('admin_bans');
      this.err = '';
    } catch (e) { this.err = e.message; }
  },
  M(mode) { const m = ((this.data || {}).modes || {})[mode] || {}; return { md: +m.memberDev || 0, gd: +m.guestDev || 0, ms: +m.memberSec || 0, gs: +m.guestSec || 0 }; },
  T() { const m = (this.data || {}).total || {}; return { md: +m.memberDev || 0, gd: +m.guestDev || 0, ms: +m.memberSec || 0, gs: +m.guestSec || 0 }; },
  // 시간대별 0~23시: 로그인 · 비로그인 기기 수와 초
  hourData() { const H = (this.data || {}).hours || []; return Array.from({ length: 24 }, (_, h) => { const x = H.find(y => +y.hour === h) || {}; return { h, m: +x.memberDev || 0, g: +x.guestDev || 0, ms: +x.memberSec || 0, gs: +x.guestSec || 0 }; }); },
  hourDetail(x) {
    if (!x) return '<div class="al-hd al-hd-empty">막대를 누르면 그 시간대의 로그인 · 비로그인 사용 기기와 사용 시간이 나와요</div>';
    return `<div class="al-hd"><b class="al-hd-t">${x.h}시 ~ ${x.h + 1}시</b>
      <span><i class="m"></i>로그인 <b>${this.N(x.m)}대</b> · ${this.hms(x.ms)}</span>
      <span><i class="g"></i>비로그인 <b>${this.N(x.g)}대</b> · ${this.hms(x.gs)}</span>
      <span class="al-hd-sum">합계 <b>${this.N(x.m + x.g)}대</b> · ${this.hms(x.ms + x.gs)}</span></div>`;
  },
  hourSvg() {
    const D = this.hourData(), mx = Math.max(10, Math.ceil(Math.max(...D.map(x => Math.max(x.m, x.g))) / 10) * 10), avg = Math.round(D.reduce((a, x) => a + x.m + x.g, 0) / D.length / 2), now = new Date().getHours(), pct = n => n / mx * 100;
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
  // 메뉴 · 탭 목록: 커리어는 상단바 메뉴(NAV), 판타지는 판타지 모드 메뉴(js/fantasy.js navEdit) — 새 탭은 자동 반영
  navOf(list) { return list.filter(m => m.id !== 'admin' && m.id !== 'test').map(m => ({ id: m.id, label: m.label, tabs: m.tabs.filter(t => !t[2]).map(t => ({ id: t[0], label: t[1] })) })); },
  BASE_NAV: JSON.stringify((typeof NAV !== 'undefined' ? NAV : []).filter(m => m.id !== 'admin' && m.id !== 'test').map(m => ({ id: m.id, label: m.label, tabs: m.tabs }))),
  get CAREER_NAV() { return this.navOf(JSON.parse(this.BASE_NAV)); },
  get FANTASY_NAV() { try { return this.navOf(Fantasy.navEdit(JSON.parse(this.BASE_NAV))); } catch (e) { return []; } },
  tbl(head, rows) { return `<table class="al-table al-t2"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${head.length}" class="al-empty-td">아직 기록이 없어요</td></tr>`}</tbody></table>`; },
  // 화면별 초: 라우트 '메뉴-탭' 또는 '메뉴-탭-…'을 그 탭에 더한다 (모드 구분 없는 화면 합계)
  tabTime(menu, tab) {
    const R = (this.data || {}).routes || {}, k = menu + '-' + tab; let ms = 0, gs = 0;
    for (const [r, v] of Object.entries(R)) if (r === k || r.startsWith(k + '-')) { ms += +v.member || 0; gs += +v.guest || 0; }
    return { ms, gs };
  },
  modeBox(key, title, M, navs) {
    const H = s => this.hms(s);
    const sum = this.tbl(['비로그인 기기', '로그인 기기', '총 사용 시간', '비로그인 사용 시간', '로그인 사용 시간'],
      `<tr><td class="al-n">${this.N(M.gd)}대</td><td class="al-n">${this.N(M.md)}대</td><td class="al-n al-b">${H(M.gs + M.ms)}</td><td class="al-n">${H(M.gs)}</td><td class="al-n">${H(M.ms)}</td></tr>`);
    const rows = navs.map(m => m.tabs.map((t, ti) => { const r = this.tabTime(m.id, t.id); return `<tr class="${ti ? '' : 'al-mtop'}"><th>${ti ? '' : m.label}</th><td>${t.label}</td><td class="al-n">${H(r.gs)}</td><td class="al-n">${H(r.ms)}</td><td class="al-n al-b">${H(r.gs + r.ms)}</td></tr>`; }).join('')).join('');
    const open = (this.openBox ||= {})[key];
    return `<section class="al-mode"><h3>${title}</h3>${sum}
      <details class="al-fold" data-k="${key}"${open ? ' open' : ''}><summary>${key === 'career' ? '경기 판 수 · ' : '경기 · 온라인 대련 · 팩 · 강화 · '}메뉴 · 탭별 이용 시간 <small>펼치기</small></summary>
        ${key === 'career' ? this.career() : this.fzGames()}
        <div class="al-sub">메뉴 · 탭별 이용 시간 <small>화면별 합계 (두 모드에 같은 화면이 있으면 같은 값)</small></div>
        ${this.tbl(['메뉴', '탭', '비로그인 시간', '로그인 시간', '총 시간'], rows)}
      </details></section>`;
  },
  logBody() {
    const T = this.T(), H = s => this.hms(s);
    const top = this.tbl(['전체 기기', '비로그인 기기', '로그인 기기', '총 사용 시간 (커리어 + 판타지)', '비로그인 사용 시간', '로그인 사용 시간'],
      `<tr class="al-live"><td class="al-n">${this.N(T.gd + T.md)}대</td><td class="al-n">${this.N(T.gd)}대</td><td class="al-n">${this.N(T.md)}대</td><td class="al-n">${H(T.gs + T.ms)}</td><td class="al-n">${H(T.gs)}</td><td class="al-n">${H(T.ms)}</td></tr>`);
    return `<section class="al-mode"><h3>전체</h3>${top}</section>${this.modeBox('career', '커리어 모드', this.M('career'), this.CAREER_NAV)}${this.modeBox('fantasy', '판타지 모드', this.M('fantasy'), this.FANTASY_NAV)}`;
  },
  // 종류별 표: {sub: {n, memberDev, guestDev, memberSec, guestSec}} → 행. names: [[sub, 이름]] (목록 밖 sub도 뒤에 붙인다)
  kindTable(title, obj, names, unit, withTime) {
    obj = obj || {}; const H = s => this.hms(s), order = names.map(x => x[0]), name = Object.fromEntries(names);
    const keys = [...order.filter(k => obj[k]), ...Object.keys(obj).filter(k => !order.includes(k))];
    let T = { n: 0, gs: 0, ms: 0 };
    const rows = keys.map(k => { const x = obj[k] || {}, r = { n: +x.n || 0, gd: +x.guestDev || 0, md: +x.memberDev || 0, gs: +x.guestSec || 0, ms: +x.memberSec || 0 }; T.n += r.n; T.gs += r.gs; T.ms += r.ms;
      return `<tr><th>${this.esc(name[k] || k || '기타')}</th><td class="al-n al-b">${this.N(r.n)}${unit}</td><td class="al-n">${this.N(r.gd)}대</td><td class="al-n">${this.N(r.md)}대</td>${withTime ? `<td class="al-n">${H(r.gs)}</td><td class="al-n">${H(r.ms)}</td><td class="al-n al-b">${H(r.gs + r.ms)}</td>` : ''}</tr>`; }).join('');
    const head = ['종류', unit === '판' ? '판 수' : '횟수', '비로그인 기기', '로그인 기기', ...(withTime ? ['비로그인 시간', '로그인 시간', '총 시간'] : [])];
    const sumRow = keys.length ? `<tr class="al-sum"><th>합계</th><td class="al-n al-b">${this.N(T.n)}${unit}</td><td class="al-n">—</td><td class="al-n">—</td>${withTime ? `<td class="al-n">${H(T.gs)}</td><td class="al-n">${H(T.ms)}</td><td class="al-n al-b">${H(T.gs + T.ms)}</td>` : ''}</tr>` : '';
    return `<div class="al-sub">${title}</div>${this.tbl(head, rows + sumRow)}`;
  },
  career() { return this.kindTable('경기 판 수', ((this.data || {}).games || {}).match, [['official', '공식 경기 · 직접 관전'], ['auto', '공식 경기 · 결과만 보기'], ['scrim', '스크림'], ['intl', '국제대회']], '판', true); },
  fzGames() {
    const G = (this.data || {}).games || {}, d = this.data || {};
    const packNames = (typeof Packs !== 'undefined' && Packs.LIST || []).map(p => [p.id, p.name]);
    return this.kindTable('경기 판 수 (온라인 대련 제외)', G.fz_match, [['win', '승리'], ['loss', '패배']], '판', true)
      + this.kindTable('온라인 대련', G.online, [['win', '승리'], ['loss', '패배'], ['quit', '기권 · 끊김']], '판', true)
      + this.kindTable('팩 개봉 횟수', d.packs, packNames, '회', false)
      + this.kindTable('강화 횟수', d.enhance, [['ok', '강화 성공'], ['fail', '강화 실패'], ['prot', '보호권 사용']], '회', false)
      + `<div class="al-sub">교환 <small>${this.N(d.trades)}회</small></div>`;
  },
  rank(list, val, unit) {
    if (!list || !list.length) return '<p class="al-empty">아직 기록이 없어요</p>';
    const mx = Math.max(1, ...list.map(val));
    return `<ol class="al-rank">${list.map((x, i) => `<li><span class="al-rk r${i + 1}">${i + 1}</span><b>${this.esc(x.who)}</b><em class="${x.member ? 'm' : 'g'}">${x.member ? '로그인' : '비로그인'}</em><small></small><span class="al-rbar"><i style="width:${val(x) / mx * 100}%"></i></span><b class="al-rt">${unit(val(x))}</b></li>`).join('')}</ol>`;
  },
  top5() { return `<div class="al-chart al-trend"><h4>이용 시간 TOP 5 <small>${this.label(this.days)}</small></h4>${this.rank((this.data || {}).top, x => +x.sec || 0, v => this.hms(v))}</div>`; },
  // 접속 기록 선 그래프: 1일이면 시간마다(기기 수), 그 밖엔 하루마다 (전체 = 최근 90일)
  lineChart() {
    const one = this.days === 1, nd = Math.min(90, this.days), daily = (this.data || {}).daily || [];
    const pts = one ? this.hourData().map(x => ({ l: x.h + '시', v: x.m + x.g }))
      : Array.from({ length: nd }, (_, i) => { const t = nd - 1 - i, dt = new Date(Date.now() + 9 * 36e5 - t * 864e5), key = dt.toISOString().slice(0, 10), r = daily.find(x => String(x.day).slice(0, 10) === key); return { l: `${dt.getUTCMonth() + 1}/${dt.getUTCDate()}`, v: r ? +r.dev || 0 : 0 }; });
    const W = 760, Hh = 220, L = 40, R = 12, T = 14, B = 26, n = pts.length, mx = Math.max(10, Math.ceil(Math.max(...pts.map(p => p.v)) * 1.1 / 10) * 10);
    const x = i => L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)), y = v => T + (1 - v / mx) * (Hh - T - B);
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    const step = Math.max(1, Math.ceil(n / 8)), sum = pts.reduce((a, p) => a + p.v, 0);
    return `<div class="al-chart al-trend"><h4>접속 기록 <small>${one ? '오늘 · 시간마다' : `${this.label(this.days)} · 하루마다`} · 로그인 + 비로그인 기기</small></h4>
      <div class="al-lc-sum">${one ? '오늘 접속' : '기간 합계'} <b>${sum.toLocaleString()}</b>대 · 평균 <b>${Math.round(sum / n).toLocaleString()}</b>${one ? '/시간' : '/일'} · 최고 <b>${Math.max(...pts.map(p => p.v)).toLocaleString()}</b></div>
      <svg class="al-lc" viewBox="0 0 ${W} ${Hh}">
        <defs><linearGradient id="alLg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3a8" stop-opacity=".35"/><stop offset="1" stop-color="#fff3a8" stop-opacity="0"/></linearGradient></defs>
        ${[0, .25, .5, .75, 1].map(f => `<line x1="${L}" x2="${W - R}" y1="${y(mx * f)}" y2="${y(mx * f)}" class="g"/><text x="${L - 6}" y="${y(mx * f) + 4}" text-anchor="end">${Math.round(mx * f)}</text>`).join('')}
        ${pts.map((p, i) => (i % step === 0 && n - 1 - i >= step * .6) || i === n - 1 ? `<text x="${x(i)}" y="${Hh - 6}" text-anchor="${i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'}">${p.l}</text>` : '').join('')}
        <path d="${d}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z" fill="url(#alLg)"/><path d="${d}" class="ln"/>
        ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="${n > 40 ? 2 : 3.2}" class="pt"><title>${p.l} · ${p.v.toLocaleString()}대</title></circle>`).join('')}
      </svg></div>`;
  },
  // 로그 탭: 서버 활동 로그 최신 100줄
  events() {
    const L = this.logs || [], cls = k => ({ in: 'in', out: 'out', coupon: 'in', gain: 'in', online_start: 'mv', online: 'mv', trade: 'mv', pack: 'mv', enhance: 'mv' })[k] || 'mv';
    const z = v => String(v).padStart(2, '0');
    const rows = L.map(r => { const d = new Date(r.at), tm = `${d.getMonth() + 1}/${d.getDate()} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`;
      return `<div class="al-tl"><span class="t">[${tm}]</span> <span class="u">${this.esc(r.who || '?')}</span><span class="s">/</span><span class="${r.member ? 'lm' : 'lg'}">${r.member ? '로그인' : '비로그인'}</span><span class="s">/</span><span class="ip">${this.esc(r.ip || '—')}</span><span class="s">/</span><span class="md">${this.esc(r.mode || '—')}</span><span class="s">/</span><span class="al-ev ${cls(r.kind)}">${this.esc(r.content || r.kind)}</span></div>`; }).join('') || '<div class="al-tl t">아직 기록이 없어요</div>';
    return `<div class="al-term"><div class="al-term-bar"><i></i><i></i><i></i><span>활동 로그 — 최근 ${L.length}건 (최대 100줄, 이전 기록 자동 삭제 · 30줄 넘으면 아래로 스크롤) · 형식: [시간] 유저 이름/로그인 유무/IP/모드/내용</span></div>
      <div class="al-term-body al-log-main">${rows}<div class="al-tl al-cur">$ <span class="al-blink">▍</span></div></div></div>${this.suspects(L)}`;
  },
  // 로그 창 높이를 30줄까지로 (휴대폰에서 줄이 접혀도 30번째 줄 끝에서 자른다)
  fit30(B) {
    const body = B.querySelector('.al-log-main'), R = body && body.querySelectorAll('.al-tl'); if (!R || R.length <= 30) return;
    const top = body.getBoundingClientRect().top, cs = getComputedStyle(body);
    body.style.maxHeight = Math.ceil(R[29].getBoundingClientRect().bottom - top + parseFloat(cs.paddingBottom)) + 'px';
  },
  // 의심스러운 기록: 불러온 로그(최근 100줄)에서 사람(이름 + IP)별로 바로 검사한다 — 판단은 관리자가 (밴은 관리 탭)
  SUS: { fastN: 4, fastSec: 60, coinWin: 600, coinMax: 60000, bigOne: 30000, ipNames: 3, upRow: 5 },
  suspects(L) {
    const C = this.SUS, by = new Map(), ips = new Map(), out = [], num = t => { const m = /([+-]?[\d,]{3,})\s*$/.exec(t || ''); return m ? +m[1].replace(/,/g, '') : 0; };
    [...L].reverse().forEach(r => { const k = (r.who || '?') + '|' + (r.ip || ''); (by.get(k) || by.set(k, []).get(k)).push(r); if (r.ip) (ips.get(r.ip) || ips.set(r.ip, new Set()).get(r.ip)).add(r.who || '?'); });
    const add = (who, ip, why, lv) => out.push({ who, ip, why, lv });
    by.forEach((R, k) => {
      const [who, ip] = k.split('|'), T = r => new Date(r.at).getTime() / 1000;
      // 1) 판타지 정식 경기(스크림 제외)가 너무 빠르게
      const fm = R.filter(r => r.kind === 'fz_match' && /^판타지 경기/.test(r.content || ''));
      for (let i = 0; i + C.fastN - 1 < fm.length; i++) if (T(fm[i + C.fastN - 1]) - T(fm[i]) <= C.fastSec) { add(who, ip, `판타지 정식 경기 ${C.fastN}판 이상을 ${C.fastSec}초 안에`, 2); break; }
      // 2) 짧은 시간에 코인을 너무 많이 · 3) 한 번에 큰 코인 (대회 상금 · 쿠폰 제외)
      const gs = R.filter(r => r.kind === 'gain').map(r => ({ t: T(r), v: num(r.content), c: r.content || '' }));
      let j = 0, sum = 0, peak = 0; for (let i = 0; i < gs.length; i++) { sum += gs[i].v; while (gs[i].t - gs[j].t > C.coinWin) sum -= gs[j++].v; peak = Math.max(peak, sum); }
      if (peak > C.coinMax) add(who, ip, `${C.coinWin / 60}분 안에 코인 +${peak.toLocaleString()}`, 2);
      const big = gs.filter(g => g.v > C.bigOne && !/상금|쿠폰/.test(g.c)); if (big.length) add(who, ip, `한 번에 큰 코인 +${Math.max(...big.map(g => g.v)).toLocaleString()} (${this.esc(big[0].c.split('·')[1] || '').trim()})`, 1);
      // 4) 강화 연속 성공
      let run = 0, best = 0; R.filter(r => r.kind === 'enhance').forEach(r => { run = /성공/.test(r.content || '') ? run + 1 : 0; best = Math.max(best, run); });
      if (best >= C.upRow) add(who, ip, `강화 ${best}번 연속 성공`, 1);
      // 5) 같은 쿠폰을 두 번 이상
      const cp = {}; R.filter(r => r.kind === 'coupon').forEach(r => { cp[r.content] = (cp[r.content] || 0) + 1; }); Object.entries(cp).forEach(([c, n]) => { if (n > 1) add(who, ip, `같은 쿠폰 ${n}번 (${this.esc(c)})`, 2); });
    });
    // 6) 한 IP에서 여러 이름
    ips.forEach((W, ip) => { if (W.size >= C.ipNames) add([...W].slice(0, 4).join(', ') + (W.size > 4 ? ' …' : ''), ip, `한 IP에서 이름 ${W.size}개`, 1); });
    out.sort((a, b) => b.lv - a.lv);
    const rows = out.map(x => `<div class="al-tl"><span class="${x.lv > 1 ? 'al-sus-hi' : 'al-sus-lo'}">${x.lv > 1 ? '⚠ 높음' : '△ 확인'}</span><span class="s">/</span><span class="u">${this.esc(x.who)}</span><span class="s">/</span><span class="ip">${this.esc(x.ip || '—')}</span><span class="s">/</span><span>${x.why}</span></div>`).join('')
      || '<div class="al-tl t">의심스러운 기록이 없어요</div>';
    return `<div class="al-term al-ban-term al-sus"><div class="al-term-bar"><i></i><i></i><i></i><span>의심스러운 명단 — 위 로그 ${L.length}줄에서 자동 검사 · 밴은 관리 탭에서 (IP 복사)</span></div><div class="al-term-body">${rows}</div></div>`;
  },
  coins() {
    const C = (this.data || {}).coins || {}, held = C.topHeld || [], given = +C.given || 0, ev = +C.event || 0;
    return `<div class="al-coin-cards">
        <div class="al-cc"><span>전체 지급 코인</span><b>🪙 ${this.N(given)}</b><small>${this.label(this.days)} · 보상 · 경기 · 이벤트 · 쿠폰 합계</small></div>
        <div class="al-cc"><span>이벤트 코인</span><b>🪙 ${this.N(ev)}</b><small>일일보상 · 기간 이벤트 · 쿠폰${given ? ` · 전체의 ${Math.round(ev / given * 100)}%` : ''}</small></div>
        <div class="al-cc"><span>가장 많이 가진 사람</span><b>${held[0] ? this.esc(held[0].who) : '—'}</b><small>${held[0] ? `보유 🪙 ${this.N(held[0].coins)}` : '아직 기록이 없어요'}</small></div>
      </div>
      <div class="al-charts">
        <div class="al-chart"><h4>코인 많이 번 TOP 5 <small>${this.label(this.days)}</small></h4>${this.rank(C.topEarned, x => +x.coins || 0, v => '🪙 ' + this.N(v))}</div>
        <div class="al-chart"><h4>코인 많이 가진 TOP 5 <small>지금 보유</small></h4>${this.rank(held, x => +x.coins || 0, v => '🪙 ' + this.N(v))}</div>
      </div>`;
  },
  // 로그 탭: 지금까지 만든 쿠폰 전부 (js/coupon.js Coupon.LIST 그대로) — 보상 · 기한 · 만료 여부. 사용 횟수는 서버 기록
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
      const CS = (this.data || {}).coupons || {}, U = code[0] === '#' ? Object.entries(CS).filter(([k]) => '#' + LMHash(Coupon.norm(k)) === code).reduce((a, [, n]) => a + n, 0) : CS[code] || 0, used = c.admin || c.unadmin || c.stats ? '—' : `${this.N(U)}회${c.limit ? ` / ${c.limit.toLocaleString()}` : ''}`;
      return `<tr><td><code class="al-code">${code[0] === '#' ? '(비공개 · 드라이브 문서)' : UI.esc(code)}</code></td><td>${UI.esc(c.name || '')}</td><td><em class="al-tag ${kind[1]}">${kind[0]}</em></td><td>${reward(c)}</td><td class="al-ev-t">${per}</td><td><span class="al-ev ${st[1]}">${st[0]}</span></td><td>${c.hidden ? '<em class="al-tag g">숨김</em>' : '<em class="al-tag m">공개</em>'}${c.infinite ? ' <em class="al-tag g">무제한</em>' : ''}</td><td class="al-n">${used}</td></tr>`;
    }).join('');
    return `<div class="al-chart al-cp"><h4>쿠폰 <small>지금까지 만든 쿠폰 ${Object.keys(L).length}개</small></h4>
      <div class="al-seg2 al-cps">${[['new', '최신순'], ['admin', '관리자 권한순'], ['live', '유효한 순']].map(([k, t]) => `<button data-so="${k}" class="${SO === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="al-ev-wrap">${this.tbl(['코드', '이름', '종류', '보상', '기간', '상태', '표시', '사용'], rows)}</div>
      ${pages > 1 ? `<div class="al-pager">${Array.from({ length: pages }, (_, i) => `<button data-pg="${i + 1}" class="${i + 1 === pg ? 'on' : ''}">${i + 1}</button>`).join('')}</div>` : ''}</div>`;
  },
  // ── 관리 탭: IP 밴 / 해제 (서버 ip_bans · ban_history) ──
  term(title, rows) { return `<div class="al-term al-ban-term"><div class="al-term-bar"><i></i><i></i><i></i><span>${title}</span></div><div class="al-term-body">${rows}<div class="al-tl al-cur">$ <span class="al-blink">▍</span></div></div></div>`; },
  banView(body) {
    const b = this.bans || { list: [], hist: [] }, E = v => this.esc(v);
    body.innerHTML = `
      <div class="al-ban-form"><div class="al-seg2"><button data-m="ban" class="${this.banMode !== 'unban' ? 'on' : ''}">밴</button><button data-m="unban" class="${this.banMode === 'unban' ? 'on' : ''}">해제</button></div><input class="al-ban-ip" placeholder="IP 주소 입력 (예: 118.205.63.248)" inputmode="decimal" autocomplete="off"><button class="al-ban-go ${this.banMode === 'unban' ? 'un' : ''}">${this.banMode === 'unban' ? '해제' : '밴'}</button></div>
      <p class="al-ban-msg"></p>
      ${this.term(`밴 · 해제 내역 — ${b.hist.length}건 · 형식: [시간] 구분/IP/사유`, b.hist.map(h => `<div class="al-tl"><span class="t">[${this.ts(h.at)}]</span> <span class="${h.type === 'ban' ? 'out' : 'in'}">${h.type === 'ban' ? '밴' : '해제'}</span><span class="s">/</span><span class="ip">${E(h.ip)}</span><span class="s">/</span><span>${E(h.reason || '—')}</span></div>`).join('') || '<div class="al-tl t">아직 기록이 없어요</div>')}
      <h4 class="al-sub">현재 밴된 IP <small>${b.list.length}개</small></h4>
      ${b.list.length ? `<table class="al-table al-ban-t"><thead><tr><th>IP</th><th>밴한 시간</th><th>사유</th></tr></thead><tbody>${b.list.map(x => `<tr><td class="al-mono">${E(x.ip)}</td><td class="al-mono">${this.ts(x.at)}</td><td>${E(x.reason)}</td></tr>`).join('')}</tbody></table>` : '<p class="al-empty">밴된 IP가 없어요</p>'}`;
    const ip = body.querySelector('.al-ban-ip'), msg = t => body.querySelector('.al-ban-msg').textContent = t;
    const after = async r => { if (r && r.ok === false) return msg(r.msg || '실패했어요'); await this.load('bans'); if (this.err) return msg(this.err); this.banView(body); };
    body.querySelector('.al-ban-go').onclick = async () => {
      const v = ip.value.trim();
      if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(v) && !/^[0-9a-f:]+$/i.test(v)) return msg('IP 형식이 올바르지 않아요');
      if (this.banMode === 'unban') {
        if (!confirm(`${v} 밴을 풀까요?`)) return;
        try { after(await this.call('admin_unban', { p_ip: v })); } catch (e) { msg(e.message); } return;
      }
      this.reasonBox(v, async reason => { try { after(await this.call('admin_ban', { p_ip: v, p_reason: reason })); } catch (e) { msg(e.message); } });
    };
    body.querySelectorAll('.al-seg2 button').forEach(t => t.onclick = () => { this.banMode = t.dataset.m; const keep = ip.value; this.banView(body); body.querySelector('.al-ban-ip').value = keep; body.querySelector('.al-ban-ip').focus(); });
    ip.onkeydown = e => { if (e.key === 'Enter') body.querySelector('.al-ban-go').click(); };
    // 맨 아래: 조작 의심 기록 (supabase/migrations/20261220000000_anticheat.sql · js/guard.js) — 눌러서 불러온다
    body.insertAdjacentHTML('beforeend', '<h4 class="al-sub">조작 의심 기록 <small>랭킹 · 코인 확인 · 게임이 찾은 흔적</small></h4><div class="al-sec"><button class="btn-ghost sm al-sec-load">불러오기</button></div>');
    body.querySelector('.al-sec-load').onclick = () => this.secView(body.querySelector('.al-sec'));
  },
  // 조작 의심 기록 · 숨긴 랭킹 · 랭킹 참여 금지
  SEC_KO: { win_rate: '판타지 승률 이상(전승 · 50경기 49승 이상)', champ_rate: '판타지 우승 비율 이상', career_bad: '커리어 점수가 기록과 안 맞음', rank_jump: '랭킹 급상승(의심)', rank_bad: '랭킹 조작 의심(강함)', coin_jump: '코인 급증(의심)', client: '게임이 찾은 흔적', tamper_coins: '코인 직접 수정', tamper_duel: '대련 기록 직접 수정', tamper_save: '세이브 직접 수정', bad_card: '이상한 카드', tamper_other: '기타 조작', wallet_reject: '코인 요청 거절', wallet_migrate_big: '처음 옮긴 코인이 많음', wallet_reset_many: '판타지 새로 시작이 잦음' },
  BOARD_KO: { fz_value: '판타지 구단 가치', fz_duel: '판타지 대련', career: '커리어' },
  WHY_KO: { all_win: '한 해 전승', win50: '최근 50경기 49승 이상', champ_rate: '대회 우승 90% 이상', career_mismatch: '점수와 우승 · 승리 기록이 안 맞음', score_jump: '짧은 시간에 점수가 크게 오름', duel_fast: '짧은 시간에 대련 판수가 너무 많음', duel_mismatch: '대련 점수와 승패가 맞지 않음' },
  async secView(box) {
    const E = v => this.esc(v); box.innerHTML = '<p class="al-empty">불러오는 중…</p>';
    let d; try { d = await this.call('admin_flags'); } catch (e) { box.innerHTML = `<p class="al-ban-msg">${E(/does not exist|Could not find/i.test(e.message) ? '서버에 조작 방지 SQL(20261220000000_anticheat.sql)을 먼저 실행해 주세요' : e.message)}</p>`; return; }
    const F = d.flags || [], H = d.hidden || [], B = d.bans || [], ko = k => this.SEC_KO[k] || k, bk = b => this.BOARD_KO[b] || (String(b).startsWith('watch:') ? '판타지 감시' : b);
    const why = x => { const t = x.detail || {}; return [t.board ? bk(t.board) : '', (this.WHY_KO[t.why] || t.why || ''), t.from != null && t.to != null ? `${Number(t.from).toLocaleString()} → ${Number(t.to).toLocaleString()}` : ''].filter(Boolean).join(' · '); };
    box.innerHTML = `
      ${this.term(`의심 기록 — ${F.length}건 · 형식: [시간] 종류/누구/내용`, F.map(x => `<div class="al-tl"><span class="t">[${this.ts(x.at)}]</span> <span class="${x.level >= 2 ? 'out' : 'mv'}">${E(ko(x.kind))}</span> / ${E(x.who || '-')}${x.ip ? ` (${E(x.ip)})` : ''} / ${E(why(x))}${x.uid && (x.detail || {}).board ? ` <button class="btn-ghost sm" data-hide="${E(x.uid)}" data-board="${E(x.detail.board)}">랭킹에서 숨기기</button>` : ''}${x.uid ? ` <button class="btn-ghost sm" data-wl="${E(x.uid)}">코인 장부</button> <button class="btn-ghost sm" data-ban="${E(x.uid)}">랭킹 금지</button>` : ''}</div>`).join(''))}
      <h4 class="al-sub">숨긴 랭킹 <small>${H.length}줄</small></h4>
      ${H.length ? `<table class="al-table"><thead><tr><th>이름</th><th>랭킹</th><th>점수</th><th>이유</th><th></th></tr></thead><tbody>${H.map(x => `<tr><td>${E(x.name)}</td><td>${E(bk(x.board))}</td><td class="al-mono">${Number(x.score).toLocaleString()}</td><td>${E(this.WHY_KO[x.flag] || ko(x.flag))}</td><td><button class="btn-ghost sm" data-show="${E(x.uid)}" data-board="${E(x.board)}">다시 보이기</button></td></tr>`).join('')}</tbody></table>` : '<p class="al-empty">숨긴 랭킹이 없어요</p>'}
      <h4 class="al-sub">랭킹 참여 금지 <small>${B.length}명</small></h4>
      ${B.length ? `<table class="al-table"><thead><tr><th>이름</th><th>사유</th><th>시간</th><th></th></tr></thead><tbody>${B.map(x => `<tr><td>${E(x.name || '-')}</td><td>${E(x.reason)}</td><td class="al-mono">${this.ts(x.at)}</td><td><button class="btn-ghost sm" data-unban="${E(x.uid)}">해제</button></td></tr>`).join('')}</tbody></table>` : '<p class="al-empty">랭킹 참여 금지가 없어요</p>'}
      <p class="al-ban-msg al-sec-msg"></p>`;
    const msg = t => box.querySelector('.al-sec-msg').textContent = t, again = r => { if (r && r.ok === false) return msg(r.msg || '실패했어요'); this.secView(box); };
    box.querySelectorAll('[data-show]').forEach(b => b.onclick = async () => { try { again(await this.call('admin_rank_hide', { p_uid: b.dataset.show, p_board: b.dataset.board, p_hide: false })); } catch (e) { msg(e.message); } });
    box.querySelectorAll('[data-wl]').forEach(b => b.onclick = async () => {
      let d; try { d = await this.call('admin_wallet', { p_uid: b.dataset.wl }); } catch (e) { return msg(/does not exist|Could not find/i.test(e.message) ? '서버에 지갑 SQL(20261221000000_fz_wallet.sql)을 먼저 실행해 주세요' : e.message); }
      const RK = { migrate: '처음 옮김', reset: '새 판타지', match: '경기 보상', prize: '대회 상금', scrim: '스크림', daily: '일일보상', coupon: '쿠폰', event: '이벤트 전환', sell: '카드 판매', dup: '중복 조각', pack: '팩 구매', token: '토큰 구매' };
      UI.modal({ title: `${E(d.name || '계정')} 코인 장부`, body: `<p>서버 잔액 🪙 <b>${d.coins == null ? '지갑 없음' : Number(d.coins).toLocaleString()}</b> · 최근 ${d.ledger.length}줄</p>${this.term('형식: [시간] 이유 근거 / 금액 → 잔액', d.ledger.map(x => `<div class="al-tl"><span class="t">[${this.ts(x.at)}]</span> ${E(RK[x.reason] || x.reason)} ${E(String(x.ref).slice(0, 24))} / <span class="${x.amount < 0 ? 'out' : 'in'}">${x.amount > 0 ? '+' : ''}${Number(x.amount).toLocaleString()}</span> → ${Number(x.bal).toLocaleString()}</div>`).join(''))}`, actions: [{ label: '닫기', primary: true }] });
    });
    box.querySelectorAll('[data-hide]').forEach(b => b.onclick = async () => { if (!confirm('이 랭킹 줄을 숨길까요? (다시 보이기로 되돌릴 수 있습니다)')) return; try { again(await this.call('admin_rank_hide', { p_uid: b.dataset.hide, p_board: b.dataset.board, p_hide: true })); } catch (e) { msg(e.message); } });
    box.querySelectorAll('[data-unban]').forEach(b => b.onclick = async () => { if (!confirm('랭킹 참여 금지를 풀까요? (숨긴 랭킹은 따로 다시 보이기를 눌러야 합니다)')) return; try { again(await this.call('admin_rank_ban', { p_uid: b.dataset.unban, p_reason: '', p_ban: false })); } catch (e) { msg(e.message); } });
    box.querySelectorAll('[data-ban]').forEach(b => b.onclick = () => this.reasonBox('이 계정', async reason => { try { again(await this.call('admin_rank_ban', { p_uid: b.dataset.ban, p_reason: reason, p_ban: true })); } catch (e) { msg(e.message); } }));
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
      <p class="al-note"></p>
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
  // 불러온 뒤 그린다. force: 서버에서 다시 불러오기 (새로고침 · 처음 · 기간 바꿈). 로그 탭은 새로고침 때만
  async draw(el, force) {
    const p = (this.days - 1) / 90 * 100, B = el.querySelector('.al-body'), note = el.querySelector('.al-note');
    el.querySelector('.al-fill').style.width = p + '%'; el.querySelector('.al-knob').style.left = p + '%';
    el.querySelector('.al-rv').textContent = this.label(this.days);
    const tab = this.tab, need = tab === 'access' ? 'logs' : tab === 'ban' ? 'bans' : 'dash';
    if (tab === 'access' && !force && this.logs) { B.querySelector('.al-term')?.classList.add('al-stale'); return; }
    if (force || (need === 'dash' && (!this.data || this._d !== this.days)) || (need === 'logs' && !this.logs) || (need === 'bans' && !this.bans)) {
      if (!B.innerHTML) B.innerHTML = '<p class="al-empty">불러오는 중…</p>';
      const my = this._req = (this._req || 0) + 1;
      await this.load(need); if (need === 'dash') this._d = this.days;
      if (my !== this._req || !el.isConnected || this.tab !== tab) return;
    }
    const o = (this.data || {}).online || {};
    el.querySelector('.al-now-n').textContent = this.data ? this.N(o.all) : '—';
    note.textContent = this.err ? '' : this.data && this.data.at ? `불러온 시각 ${this.ts(this.data.at)}` : '';
    if (this.err) { B.innerHTML = `<div class="al-err">⚠ ${this.esc(this.err)}</div>`; return; }
    if (tab === 'events') { B.innerHTML = this.coins() + this.couponList(); B.querySelectorAll('.al-cps button').forEach(x => x.onclick = () => { this.cpSort = x.dataset.so; this.cpPage = 1; const y = scrollY; this.draw(el); scrollTo(0, y); }); B.querySelectorAll('.al-pager button').forEach(x => x.onclick = () => { this.cpPage = +x.dataset.pg; const y = scrollY; this.draw(el); scrollTo(0, y); }); return; }
    if (tab === 'ban') { this.banView(B); return; }
    if (tab === 'access') { B.innerHTML = this.events(); this.fit30(B); return; }
    if (tab !== 'graph') { B.innerHTML = this.logBody(); el.querySelectorAll('.al-fold').forEach(f => f.ontoggle = () => { (this.openBox ||= {})[f.dataset.k] = f.open; }); return; }
    const C = this.M('career'), F = this.M('fantasy'), T = this.T(), N = v => this.N(v);
    const cs = C.ms + C.gs, fs = F.ms + F.gs, cp = cs + fs ? Math.round(cs / (cs + fs) * 1000) / 10 : 50;
    const md = T.md, gd = T.gd, mp = md + gd ? Math.round(md / (md + gd) * 1000) / 10 : 0, nd = Math.min(90, this.days);
    B.innerHTML = `
      <div class="al-charts al-charts-g">
        <div class="al-chart">
          <h4>모드 비율 <small>커리어 · 판타지 (접속 시간 기준)</small></h4>
          <div class="al-bar"><div class="al-seg-c" style="width:${cp}%"><span>커리어 ${cs + fs ? cp + '%' : '—'}</span></div><div class="al-seg-f" style="width:${100 - cp}%"><span>판타지 ${cs + fs ? Math.round((100 - cp) * 10) / 10 + '%' : '—'}</span></div></div>
          <div class="al-legend"><i class="c"></i>커리어 모드 ${this.hms(cs)} <i class="f"></i>판타지 모드 ${this.hms(fs)}</div>
        </div>
        <div class="al-chart al-pie-box">
          <h4>기기 비율 <small>로그인 · 비로그인</small></h4>
          <div class="al-pie-wrap"><div class="al-pie" style="--a:${mp}%"><div class="al-pie-in"><b>${N(md + gd)}</b><small>전체 기기</small></div></div>
            <div class="al-legend al-legend-v"><div><i class="m"></i>로그인 <b>${mp}%</b> <small>${N(md)}대</small></div><div><i class="g"></i>비로그인 <b>${md + gd ? Math.round((100 - mp) * 10) / 10 : 0}%</b> <small>${N(gd)}대</small></div></div></div>
        </div>
      ${this.lineChart()}
      ${this.top5()}
      <div class="al-chart al-trend">
        <h4>시간대별 사용량 <small>${nd === 1 ? '오늘' : `최근 ${nd}일 합계`} · 한 시간마다 접속 기기 (한국 시간)</small></h4>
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
Views['test-main'] = el => { el.innerHTML = '<div style="min-height:78vh;display:grid;place-items:center;text-align:center;padding:16px">apk자동 업로드 테스트창입니다 지우지마세요</div>'; };   // 테스트 메뉴 (APK 자동 업로드 확인용 — 지우지 않는다)
