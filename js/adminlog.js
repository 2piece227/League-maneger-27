// 관리자 메뉴 (상단바 설정 옆): 통계 · 그래프 · 코인/쿠폰 · 로그 · 관리(IP 밴)
//   숫자는 서버 기록 (supabase/migrations/20261211000000_admin_log.sql): admin_dashboard(일수) · admin_logs() · admin_bans() · admin_ban/admin_unban
//   게임 쪽 기록은 js/track.js (경기 · 팩 · 강화 · 쿠폰 · 코인 · 교환 · 온라인 · 접속/나감) + js/playstats.js (모드 · 화면별 시간)
//   서버가 관리자 계정(public.admins)으로 로그인한 사람에게만 숫자를 준다 — 메뉴는 열려도 로그인 안 했거나 관리자가 아니면 안내만 나온다
//   기간: 가로 막대 손잡이 1 ~ 90일(하루 단위), 맨 오른쪽 = 전체 기간. 처음엔 1일
const AdminLog = {
  days: 1,   // 91 = 전체
  D: null, Dkey: null, logs: null, bans: null, isAdm: null,
  label(d) { return d >= 91 ? '전체 기간' : d === 1 ? '오늘 (1일)' : `최근 ${d}일`; },
  hms(s) { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h.toLocaleString()}시간 ${m}분` : `${m}분`; },
  N(v) { return Math.round(+v || 0).toLocaleString(); },
  pdays() { return this.days >= 91 ? 0 : this.days; },
  // 서버 숫자 → 화면에서 쓰는 모양 {md, gd, ms, gs}
  mm(x) { x = x || {}; return { md: +x.memberDev || 0, gd: +x.guestDev || 0, ms: +x.memberSec || 0, gs: +x.guestSec || 0 }; },
  stats() { const D = this.D || {}, M = D.modes || {}; return { career: this.mm(M.career), fantasy: this.mm(M.fantasy), online: ((D.online || {}).all) || 0, onlineMember: ((D.online || {}).member) || 0 }; },
  // 시간대별 (한국 시간 0~23시): 그 시간에 플레이한 기기 수 · 사용 시간 (기간 합계)
  hourData() {
    const H = (this.D && this.D.hours) || [];
    return Array.from({ length: 24 }, (_, h) => { const x = H.find(y => +y.hour === h) || {}; return { h, m: +x.memberDev || 0, g: +x.guestDev || 0, ms: +x.memberSec || 0, gs: +x.guestSec || 0 }; });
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
  // 메뉴 · 탭 목록 (화면 id = 메뉴id-탭id, 익명 통계가 세는 이름): 커리어는 상단바 메뉴(NAV) 그대로, 판타지는 판타지 모드 메뉴 (js/fantasy.js navEdit)
  navOf(N) { return N.filter(m => m.id !== 'admin').map(m => ({ label: m.label, tabs: m.tabs.filter(t => !t[2]).map(t => ({ id: `${m.id}-${t[0]}`, label: t[1] })) })); },
  CAREER_NAV: null,
  BASE_NAV: JSON.stringify((typeof NAV !== 'undefined' ? NAV : []).filter(m => m.id !== 'admin').map(m => ({ id: m.id, label: m.label, tabs: m.tabs }))),
  get CNAV() { return this.CAREER_NAV ||= this.navOf(JSON.parse(this.BASE_NAV)); },
  get FNAV() { try { return this.navOf(Fantasy.navEdit(JSON.parse(this.BASE_NAV))); } catch (e) { return []; } },
  seed(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; },
  tbl(head, rows) { return `<table class="al-table al-t2"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`; },
  modeBox(key, title, M, navs) {
    const N = v => this.N(v), H = s => this.hms(s), R = (this.D && this.D.routes) || {};
    const sum = this.tbl(['비로그인 기기', '로그인 기기', '총 사용 시간', '비로그인 사용 시간', '로그인 사용 시간'],
      `<tr><td class="al-n">${N(M.gd)}대</td><td class="al-n">${N(M.md)}대</td><td class="al-n al-b">${H(M.gs + M.ms)}</td><td class="al-n">${H(M.gs)}</td><td class="al-n">${H(M.ms)}</td></tr>`);
    const rows = navs.map(m => m.tabs.map((t, ti) => { const r = R[t.id] || {}, g = +r.guest || 0, me = +r.member || 0;
      return `<tr class="${ti ? '' : 'al-mtop'}"><th>${ti ? '' : m.label}</th><td>${t.label}</td><td class="al-n">${H(g)}</td><td class="al-n">${H(me)}</td><td class="al-n al-b">${H(g + me)}</td></tr>`; }).join('')).join('');
    const open = (this.openBox ||= {})[key];
    return `<section class="al-mode"><h3>${title}</h3>${sum}
      <details class="al-fold" data-k="${key}"${open ? ' open' : ''}><summary>${key === 'career' ? '경기 판 수 · ' : '경기 · 온라인 대련 · 팩 · 강화 · '}메뉴 · 탭별 이용 시간 <small>펼치기</small></summary>
        ${key === 'career' ? this.games() : this.fzGames()}
        ${this.tbl(['메뉴', '탭', '비로그인 시간', '로그인 시간', '총 시간'], rows)}
        <p class="al-note">두 모드에 같이 있는 탭은 두 모드 시간을 합친 값이에요</p>
      </details></section>`;
  },
  logBody(d) {
    const C = d.career, F = d.fantasy, N = v => this.N(v), H = s => this.hms(s), T = this.mm((this.D || {}).total);
    const top = this.tbl(['전체 기기', '비로그인 기기', '로그인 기기', '총 사용 시간 (커리어 + 판타지)', '비로그인 사용 시간', '로그인 사용 시간'],
      `<tr class="al-live"><td class="al-n">${N(T.gd + T.md)}대</td><td class="al-n">${N(T.gd)}대</td><td class="al-n">${N(T.md)}대</td><td class="al-n">${H(T.gs + T.ms)}</td><td class="al-n">${H(T.gs)}</td><td class="al-n">${H(T.ms)}</td></tr>`);
    return `<section class="al-mode"><h3>전체</h3>${top}</section>${this.modeBox('career', '커리어 모드', C, this.CNAV)}${this.modeBox('fantasy', '판타지 모드', F, this.FNAV)}`;
  },
  // 그래프 탭: 가장 오래 플레이한 사용자 TOP 5 — 로그인 사용자는 이름, 비로그인은 기기 번호 앞자리
  top5() {
    const U = (this.D && this.D.top) || [], mx = Math.max(1, ...U.map(x => +x.sec || 0)), E = v => this.esc(v);
    return `<div class="al-chart al-trend"><h4>이용 시간 TOP 5 <small>${this.label(this.days)}</small></h4>${U.length ? `<ol class="al-rank">${U.map((x, i) => `<li><span class="al-rk r${i + 1}">${i + 1}</span><b>${E(x.who)}</b><em class="${x.member ? 'm' : 'g'}">${x.member ? '로그인' : '비로그인'}</em><small></small><span class="al-rbar"><i style="width:${(+x.sec || 0) / mx * 100}%"></i></span><b class="al-rt">${this.hms(+x.sec || 0)}</b></li>`).join('')}</ol>` : '<p class="al-empty">아직 기록이 없어요</p>'}</div>`;
  },
  // 그래프 탭: 접속 기록 선 그래프 (로그인 + 비로그인 기기). 1일이면 시간마다, 그 밖엔 하루마다 (전체 = 기록이 있는 날)
  lineChart() {
    const one = this.days === 1, nd = Math.min(90, this.days), Dd = (this.D && this.D.daily) || [];
    let pts;
    if (one) pts = this.hourData().map(x => ({ l: x.h + '시', v: x.m + x.g }));
    else if (this.days >= 91) pts = Dd.map(x => { const p = String(x.day).split('-'); return { l: `${+p[1]}/${+p[2]}`, v: +x.dev || 0 }; });
    else pts = Array.from({ length: nd }, (_, i) => { const t = nd - 1 - i, dt = new Date(Date.now() + 9 * 36e5 - t * 864e5), k = dt.toISOString().slice(0, 10), x = Dd.find(y => String(y.day) === k); return { l: `${dt.getUTCMonth() + 1}/${dt.getUTCDate()}`, v: x ? +x.dev || 0 : 0 }; });
    if (!pts.length) pts = [{ l: '', v: 0 }];
    const W = 760, Hh = 220, L = 40, R = 12, T = 14, B = 26, n = pts.length, mx = Math.max(10, Math.ceil(Math.max(...pts.map(p => p.v)) * 1.1 / 10) * 10);
    const x = i => L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)), y = v => T + (1 - v / mx) * (Hh - T - B);
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    const step = Math.max(1, Math.ceil(n / 8)), sum = pts.reduce((a, p) => a + p.v, 0);
    return `<div class="al-chart al-trend"><h4>접속 기록 <small>${one ? '오늘 · 시간마다' : `${this.label(this.days)} · 하루마다`} · 로그인 + 비로그인 기기</small></h4>
      <div class="al-lc-sum">${one ? '오늘 시간마다 접속 기기 합' : '기간 합계 (날마다 접속 기기 합)'} <b>${sum.toLocaleString()}</b> · 평균 <b>${Math.round(sum / n).toLocaleString()}</b>${one ? '/시간' : '/일'} · 최고 <b>${Math.max(...pts.map(p => p.v)).toLocaleString()}</b></div>
      <svg class="al-lc" viewBox="0 0 ${W} ${Hh}">
        <defs><linearGradient id="alLg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3a8" stop-opacity=".35"/><stop offset="1" stop-color="#fff3a8" stop-opacity="0"/></linearGradient></defs>
        ${[0, .25, .5, .75, 1].map(f => `<line x1="${L}" x2="${W - R}" y1="${y(mx * f)}" y2="${y(mx * f)}" class="g"/><text x="${L - 6}" y="${y(mx * f) + 4}" text-anchor="end">${Math.round(mx * f)}</text>`).join('')}
        ${pts.map((p, i) => (i % step === 0 && n - 1 - i >= step * .6) || i === n - 1 ? `<text x="${x(i)}" y="${Hh - 6}" text-anchor="${i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'}">${p.l}</text>` : '').join('')}
        <path d="${d}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z" fill="url(#alLg)"/><path d="${d}" class="ln"/>
        ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="${n > 40 ? 2 : 3.2}" class="pt"><title>${p.l} · ${p.v.toLocaleString()}대</title></circle>`).join('')}
      </svg></div>`;
  },
  // 로그 탭: 접속 기록 한 줄씩 (예시) — 최근 것이 맨 위. 기간이 길수록 더 많이 (최대 60줄)
  // 로그 탭: 서버 활동 로그 최신 100줄 (admin_logs) — 최근 것이 맨 위
  KIND: { in: ['접속', 'in'], out: ['나감', 'out'], match: ['커리어 경기', 'mv'], fz_match: ['판타지 경기', 'mv'], online_start: ['온라인 대련 시작', 'mv'], online: ['온라인 대련 끝', 'mv'], pack: ['팩 개봉', 'mv'], enhance: ['강화', 'mv'], coupon: ['쿠폰 사용', 'in'], gain: ['자원 획득', 'in'], trade: ['교환', 'mv'] },
  events() {
    const MAX = 100, A = this.logs || [], E = v => this.esc(v);
    const rows = A.map(x => {
      const d = new Date(new Date(x.at).getTime() + 9 * 36e5), z = v => String(v).padStart(2, '0');
      const tm = `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}:${z(d.getUTCSeconds())}`;
      const k = this.KIND[x.kind] || [x.kind, 'mv'], cls = /실패|패배|기권/.test(x.content || '') ? 'out' : /성공|승리/.test(x.content || '') ? 'in' : k[1];
      return `<div class="al-tl"><span class="t">[${tm}]</span> <span class="u">${E(x.who || '—')}</span><span class="s">/</span><span class="${x.member ? 'lm' : 'lg'}">${x.member ? '로그인' : '비로그인'}</span><span class="s">/</span><span class="ip">${E(x.ip || '—')}</span><span class="s">/</span><span class="md">${E(x.mode || '—')}</span><span class="s">/</span><span class="al-ev ${cls}">${E(x.content || k[0])}</span></div>`;
    }).join('') || '<div class="al-tl t">아직 기록이 없어요</div>';
    return `<div class="al-term"><div class="al-term-bar"><i></i><i></i><i></i><span>활동 로그 — 최근 ${A.length}건 (최대 ${MAX}줄, 이전 기록 자동 삭제) · 접속 · 나감 · 쿠폰 · 자원 획득 · 경기 · 온라인 대련 · 교환 · 팩 개봉 · 강화 · 형식: [시간] 유저 이름/로그인 유무/IP/모드/내용</span></div>
      <div class="al-term-body">${rows}<div class="al-tl al-cur">$ <span class="al-blink">▍</span></div></div></div>${this.suspects(A)}`;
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
  // 코인 · 쿠폰 탭 위: 판타지 코인 — 전체 지급 · 이벤트 지급(일일보상 · 이벤트 · 쿠폰) · 많이 번 TOP 5 · 많이 가진 TOP 5
  coins() {
    const C = (this.D && this.D.coins) || {}, N = v => this.N(v), E = v => this.esc(v), all = +C.given || 0, ev = +C.event || 0;
    const earn = C.topEarned || [], hold = C.topHeld || [];
    const rank = (list, key) => { const mx = Math.max(1, ...list.map(x => +x.coins || 0)); return list.length ? `<ol class="al-rank">${list.map((x, i) => `<li><span class="al-rk r${i + 1}">${i + 1}</span><b>${E(x.who)}</b><em class="${x.member ? 'm' : 'g'}">${x.member ? '로그인' : '비로그인'}</em><small></small><span class="al-rbar"><i style="width:${(+x.coins || 0) / mx * 100}%"></i></span><b class="al-rt">🪙 ${N(x.coins)}</b></li>`).join('')}</ol>` : '<p class="al-empty">아직 기록이 없어요</p>'; };
    return `<div class="al-coin-cards">
        <div class="al-cc"><span>전체 지급 코인</span><b>🪙 ${N(all)}</b><small>${this.label(this.days)} · 보상 · 경기 · 판매 · 이벤트 · 쿠폰 합계</small></div>
        <div class="al-cc"><span>이벤트 코인</span><b>🪙 ${N(ev)}</b><small>일일보상 · 이벤트 정산 · 쿠폰${all ? ` · 전체의 ${Math.round(ev / all * 100)}%` : ''}</small></div>
        <div class="al-cc"><span>가장 많이 가진 사람</span><b>${hold[0] ? E(hold[0].who) : '—'}</b><small>${hold[0] ? `보유 🪙 ${N(hold[0].coins)}` : '아직 기록이 없어요'}</small></div>
      </div>
      <div class="al-charts">
        <div class="al-chart"><h4>코인 많이 번 TOP 5 <small>${this.label(this.days)}</small></h4>${rank(earn)}</div>
        <div class="al-chart"><h4>코인 많이 가진 TOP 5 <small>지금 보유</small></h4>${rank(hold)}</div>
      </div>`;
  },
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
      const used = c.admin || c.unadmin || c.stats ? '—' : `${(+((this.D && this.D.coupons) || {})[code] || 0).toLocaleString()}회${c.limit ? ` / ${c.limit.toLocaleString()}` : ''}`;
      return `<tr><td><code class="al-code">${code[0] === '#' ? '(비공개 · 드라이브 문서)' : UI.esc(code)}</code></td><td>${UI.esc(c.name || '')}</td><td><em class="al-tag ${kind[1]}">${kind[0]}</em></td><td>${reward(c)}</td><td class="al-ev-t">${per}</td><td><span class="al-ev ${st[1]}">${st[0]}</span></td><td>${c.hidden ? '<em class="al-tag g">숨김</em>' : '<em class="al-tag m">공개</em>'}${c.infinite ? ' <em class="al-tag g">무제한</em>' : ''}</td><td class="al-n">${used}</td></tr>`;
    }).join('');
    return `<div class="al-chart al-cp"><h4>쿠폰 <small>지금까지 만든 쿠폰 ${Object.keys(L).length}개</small></h4>
      <div class="al-seg2 al-cps">${[['new', '최신순'], ['admin', '관리자 권한순'], ['live', '유효한 순']].map(([k, t]) => `<button data-so="${k}" class="${SO === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="al-ev-wrap">${this.tbl(['코드', '이름', '종류', '보상', '기간', '상태', '표시', '사용'], rows)}</div>
      ${pages > 1 ? `<div class="al-pager">${Array.from({ length: pages }, (_, i) => `<button data-pg="${i + 1}" class="${i + 1 === pg ? 'on' : ''}">${i + 1}</button>`).join('')}</div>` : ''}</div>`;
  },
  // 커리어: 경기 판 수 (예시) — 종류별 판 수 · 기기 수 · 사용 시간(로그인 / 비로그인)
  // 경기 · 온라인 대련 · 팩 · 강화 표: rows = [[이름, {n, memberDev, guestDev, memberSec, guestSec}]] (시간이 없는 표는 noSec)
  games(rows, title = '경기 판 수', unit = '판', tail = true, noSec = false) {
    if (!rows) { const G = ((this.D && this.D.games) || {}).match || {}; rows = [['공식 경기 · 직접 관전', G.official], ['공식 경기 · 결과만 보기', G.auto], ['스크림', G.scrim], ['국제대회', G.intl]]; }
    const N = v => this.N(v), H = s => noSec ? '—' : this.hms(s); let T = { n: 0, gs: 0, ms: 0 };
    const body = rows.map(([nm, x]) => { x = x || {}; const n = +x.n || 0, gs = +x.guestSec || 0, ms = +x.memberSec || 0; T.n += n; T.gs += gs; T.ms += ms;
      return `<tr><th>${this.esc(nm)}</th><td class="al-n al-b">${N(n)}${unit}</td><td class="al-n">${N(x.guestDev)}대</td><td class="al-n">${N(x.memberDev)}대</td><td class="al-n">${H(gs)}</td><td class="al-n">${H(ms)}</td><td class="al-n al-b">${H(gs + ms)}</td></tr>`; }).join('');
    return `<div class="al-sub">${title}</div>${this.tbl(['종류', unit === '판' ? '판 수' : '횟수', '비로그인 기기', '로그인 기기', '비로그인 시간', '로그인 시간', '총 시간'], body + `<tr class="al-sum"><th>합계</th><td class="al-n al-b">${N(T.n)}${unit}</td><td class="al-n">—</td><td class="al-n">—</td><td class="al-n">${H(T.gs)}</td><td class="al-n">${H(T.ms)}</td><td class="al-n al-b">${H(T.gs + T.ms)}</td></tr>`)}${tail ? '<div class="al-sub">메뉴 · 탭별 이용 시간</div>' : ''}`;
  },
  // 판타지: 경기(온라인 대련 제외) · 온라인 대련 · 팩 개봉 · 강화
  fzGames() {
    const D = this.D || {}, G = D.games || {}, F = G.fz_match || {}, O = G.online || {}, P = D.packs || {}, U = D.enhance || {};
    return this.games([['판타지 경기 · 승리', F.win], ['판타지 경기 · 패배', F.loss]], '경기 판 수 (온라인 대련 제외)', '판', false)
      + this.games([['온라인 대련 · 승리', O.win], ['온라인 대련 · 패배', O.loss], ['온라인 대련 · 기권 · 나감', O.quit]], '온라인 대련', '판', false)
      + this.games(this.packKinds(P), '팩 개봉 횟수', '회', false, true)
      + this.games([['강화 성공', U.ok], ['강화 실패', U.fail]], '강화 횟수', '회', true, true);
  },
  // 팩 종류: 게임의 팩 목록(js/packs.js Packs.LIST) 순서대로, 연 적 있는 팩만 (목록에 없는 팩 id는 맨 아래)
  packKinds(P) {
    const L = (typeof Packs !== 'undefined' && Packs.LIST) || [], G = Object.fromEntries(((typeof Packs !== 'undefined' && Packs.GROUPS) || []).map(g => [g[0], g[1]])), seen = new Set();
    const rows = L.filter(p => P[p.id] && !seen.has(p.id) && seen.add(p.id)).map(p => [`${G[p.g] || p.g} · ${p.name}`, P[p.id]]);
    Object.keys(P).filter(k => !seen.has(k)).forEach(k => rows.push([k, P[k]]));
    return rows.length ? rows : [['아직 연 팩이 없어요', {}]];
  },
  esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); },
  ts(t) { const d = new Date(t), z = v => String(v).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; },
  term(title, rows) { return `<div class="al-term al-ban-term"><div class="al-term-bar"><i></i><i></i><i></i><span>${title}</span></div><div class="al-term-body">${rows}<div class="al-tl al-cur">$ <span class="al-blink">▍</span></div></div></div>`; },
  // ── 관리 탭: IP 밴 / 해제 (서버 admin_bans · admin_ban · admin_unban — 밴된 IP는 게임을 켜면 접속 제한 화면, js/track.js) ──
  async banView(body, again) {
    if (!this.bans || again) { body.innerHTML = '<p class="al-empty">불러오는 중…</p>'; try { this.bans = await Cloud.call('admin_bans'); } catch (e) { body.innerHTML = `<p class="al-empty">밴 목록을 불러오지 못했어요 — ${this.esc(e.message)}</p>`; return; } }
    const b = { list: this.bans.list || [], hist: this.bans.hist || [] }, E = v => this.esc(v);
    body.innerHTML = `
      <div class="al-ban-form"><div class="al-seg2"><button data-m="ban" class="${this.banMode !== 'unban' ? 'on' : ''}">밴</button><button data-m="unban" class="${this.banMode === 'unban' ? 'on' : ''}">해제</button></div><input class="al-ban-ip" placeholder="IP 주소 입력 (예: 118.205.63.248)" inputmode="decimal" autocomplete="off"><button class="al-ban-go ${this.banMode === 'unban' ? 'un' : ''}">${this.banMode === 'unban' ? '해제' : '밴'}</button></div>
      <p class="al-ban-msg"></p>
      ${this.term(`밴 · 해제 내역 — ${b.hist.length}건 · 형식: [시간] 구분/IP/사유`, b.hist.map(h => `<div class="al-tl"><span class="t">[${this.ts(h.at)}]</span> <span class="${h.type === 'ban' ? 'out' : 'in'}">${h.type === 'ban' ? '밴' : '해제'}</span><span class="s">/</span><span class="ip">${E(h.ip)}</span><span class="s">/</span><span>${E(h.reason || '—')}</span></div>`).join('') || '<div class="al-tl t">아직 기록이 없어요</div>')}
      <h4 class="al-sub">현재 밴된 IP <small>${b.list.length}개</small></h4>
      ${b.list.length ? `<table class="al-table al-ban-t"><thead><tr><th>IP</th><th>밴한 시간</th><th>사유</th></tr></thead><tbody>${b.list.map(x => `<tr><td class="al-mono">${E(x.ip)}</td><td class="al-mono">${this.ts(x.at)}</td><td>${E(x.reason)}</td></tr>`).join('')}</tbody></table>` : '<p class="al-empty">밴된 IP가 없어요</p>'}`;
    const ip = body.querySelector('.al-ban-ip'), msg = t => body.querySelector('.al-ban-msg').textContent = t;
    const run = async (fn, args) => { msg('처리 중…'); try { const r = await Cloud.call(fn, args); if (!r || !r.ok) return msg((r && r.msg) || '처리하지 못했어요'); this.banView(body, 1); } catch (e) { msg('처리하지 못했어요 — ' + e.message); } };
    body.querySelector('.al-ban-go').onclick = () => {
      const v = ip.value.trim();
      if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(v) && !/^[0-9a-f:]+$/i.test(v)) return msg('IP 형식이 올바르지 않아요');
      if (this.banMode === 'unban') {
        if (!b.list.some(x => x.ip === v)) return msg('밴된 IP가 아니에요');
        if (!confirm(`${v} 밴을 풀까요?`)) return;
        return run('admin_unban', { p_ip: v });
      }
      if (b.list.some(x => x.ip === v)) return msg('이미 밴된 IP예요');
      this.reasonBox(v, reason => run('admin_ban', { p_ip: v, p_reason: reason }));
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
      <p class="al-note al-src"></p>
    </div>`;
    const tr = el.querySelector('.al-track'), kb = el.querySelector('.al-knob');
    const set = d => { d = Math.max(1, Math.min(91, Math.round(d))); if (d === this.days) return; this.days = d; const p = (d - 1) / 90 * 100; el.querySelector('.al-fill').style.width = p + '%'; kb.style.left = p + '%'; el.querySelector('.al-rv').textContent = this.label(d); clearTimeout(this._dt); this._dt = setTimeout(() => this.draw(el), 300); };   // 손잡이를 끄는 동안엔 서버에 묻지 않고, 멈추면 한 번
    const at = x => { const r = tr.getBoundingClientRect(); set(1 + (x - r.left) / r.width * 90); };
    tr.onpointerdown = e => { tr.setPointerCapture(e.pointerId); at(e.clientX); tr.onpointermove = ev => at(ev.clientX); };
    tr.onpointerup = tr.onpointercancel = () => { tr.onpointermove = null; };
    kb.onkeydown = e => { if (e.key === 'ArrowRight') set(this.days + 1); if (e.key === 'ArrowLeft') set(this.days - 1); };
    el.querySelector('.al-ref').onclick = e => { const b = e.currentTarget; b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin'); this.draw(el, 1); };
    this.draw(el, 1);
  },
  // 관리자 확인: 로그인한 계정이 public.admins에 있는지 (서버 is_admin). 아니면 안내만
  async gate(el) {
    const B = el.querySelector('.al-body');
    if (typeof Cloud === 'undefined' || !Cloud.on()) { B.innerHTML = '<p class="al-empty">서버에 연결할 수 없어요</p>'; return false; }
    await Cloud.sb();
    if (!Cloud.member()) { this.isAdm = null; B.innerHTML = `<div class="al-chart"><h4>관리자 계정으로 로그인해야 볼 수 있어요</h4><p class="al-empty">관리자로 등록된 디스코드 · 구글 계정으로 로그인하면 서버 기록이 보여요.</p>${Cloud.loginBtns('')}</div>`; Cloud.bindLogin(B); return false; }
    if (this.isAdm == null || this.admUid !== Cloud.user().id) { try { this.isAdm = !!(await Cloud.call('is_admin')); this.admUid = Cloud.user().id; } catch (e) { B.innerHTML = `<p class="al-empty">관리자 확인을 하지 못했어요 — ${this.esc(e.message)}</p>`; return false; } }
    if (!this.isAdm) { B.innerHTML = `<div class="al-chart"><h4>관리자 계정이 아니에요</h4><p class="al-empty">${this.esc(Cloud.name())} 계정은 관리자로 등록돼 있지 않아요. 서버 기록은 관리자에게만 보여요.</p></div>`; return false; }
    return true;
  },
  async draw(el, force) {
    const p = (this.days - 1) / 90 * 100;
    el.querySelector('.al-fill').style.width = p + '%'; el.querySelector('.al-knob').style.left = p + '%';
    el.querySelector('.al-rv').textContent = this.label(this.days);
    const B = el.querySelector('.al-body'), my = this._seq = (this._seq || 0) + 1;
    if (!(await this.gate(el)) || my !== this._seq) return;
    if (this.tab === 'ban') { this.banView(B, force); return; }
    try {
      if (this.tab === 'access') { if (force || !this.logs) { B.innerHTML = '<p class="al-empty">불러오는 중…</p>'; this.logs = await Cloud.call('admin_logs'); } }
      else if (force || !this.D || this.Dkey !== this.pdays()) { if (!this.D) B.innerHTML = '<p class="al-empty">불러오는 중…</p>'; else B.classList.add('al-stale'); const k = this.pdays(), D = await Cloud.call('admin_dashboard', { p_days: k }); if (my !== this._seq) return; this.D = D; this.Dkey = k; }
    } catch (e) { if (my === this._seq) B.innerHTML = `<p class="al-empty">서버 기록을 불러오지 못했어요 — ${this.esc(e.message)}</p>`; return; }
    if (my !== this._seq || !document.body.contains(el)) return;
    B.classList.remove('al-stale');
    const d = this.stats(), at = this.D && this.D.at ? new Date(this.D.at) : null, src = el.querySelector('.al-src');
    el.querySelector('.al-now-n').textContent = this.N(d.online);
    if (src) src.textContent = `서버 기록${at ? ` · ${this.ts(at)} 기준` : ''} · 경기 · 팩 · 코인 · 로그 기록은 2026-12-12부터 쌓여요`;
    if (this.tab === 'events') { B.innerHTML = this.coins() + this.couponList(); B.querySelectorAll('.al-cps button').forEach(x => x.onclick = () => { this.cpSort = x.dataset.so; this.cpPage = 1; const y = scrollY; this.draw(el); scrollTo(0, y); }); B.querySelectorAll('.al-pager button').forEach(x => x.onclick = () => { this.cpPage = +x.dataset.pg; const y = scrollY; this.draw(el); scrollTo(0, y); }); return; }
    if (this.tab === 'access') { B.innerHTML = this.events(); return; }
    if (this.tab !== 'graph') { B.innerHTML = this.logBody(d); el.querySelectorAll('.al-fold').forEach(f => f.ontoggle = () => { (this.openBox ||= {})[f.dataset.k] = f.open; }); return; }
    const C = d.career, F = d.fantasy, N = v => this.N(v), nd = Math.min(90, this.days);
    const cs = C.ms + C.gs, fs = F.ms + F.gs, cp = cs + fs ? Math.round(cs / (cs + fs) * 1000) / 10 : 50;
    const md = C.md + F.md, gd = C.gd + F.gd, mp = md + gd ? Math.round(md / (md + gd) * 1000) / 10 : 0;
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
        <h4>시간대별 사용량 <small>${this.label(this.days)} 합계 · 시간마다 플레이한 기기 (한국 시간)</small></h4>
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
