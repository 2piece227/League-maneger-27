// 게임 화면 (3.0.0 10단계): 관리 기록 · 밴픽 · 전술 · 중계 · 라커룸 · 훈련 · 시상 포스터 · 계약 · 행사 · 메타 · 투표
//   1차 옮김 (tools/port/screens.py가 만듦): 옛 파일 본문을 그대로 installN() 안에 (전역은 $.이름). 옛 파일 자리에서 불러 계산 시점 · 순서가 같다
import type { Dict } from '../engine/types';
import { flags, flatSeries } from '../game/flags';
import { seriesAfter } from '../game/season';
let $: any = {};
export const ENV = ['$', '$$', 'Act', 'App', 'Awards', 'Away', 'Bonus', 'CStats', 'Career', 'Champions', 'Clock', 'Cloud', 'Club', 'CompResults', 'Cond', 'Contract', 'Coupon', 'CupDraft', 'Draft', 'Engine', 'Fantasy', 'Fmt', 'G', 'Inbox', 'JunglePet', 'Kit3', 'LMHash', 'LPL', 'Lapse', 'Lines', 'Live', 'Locker', 'Market', 'Mastery', 'Match', 'MatchLock', 'Meta2', 'Music', 'NAV', 'Nav', 'Neg', 'PStats', 'Packs', 'Patch', 'Persona', 'Player', 'Portal', 'Prospect', 'Ranking', 'Register', 'Rel', 'Results', 'Rift', 'Rivalry', 'Roster', 'Router', 'SaveSystem', 'Schedule', 'Scrim', 'Season', 'Sim', 'Sim3', 'SoloQ', 'Spells', 'Squad', 'Stats', 'Store', 'Style', 'Training', 'Traits', 'UI', 'Views', 'Vision', 'World'] as const;
export function link(env: any) { $ = env; flags.pages = true; }

// ---------- js/adminlog.js ----------
export function install1() {
// 관리자 메뉴: 상단바 설정 옆 (쿠폰 bibotong). 통계 · 그래프 · 코인/쿠폰 · 로그 · 관리
//   숫자는 전부 Supabase에서 불러온다 (supabase/migrations/20261211000000_admin_log.sql):
//   admin_dashboard(일수) · admin_logs() · admin_bans() · admin_ban(ip, 사유) · admin_unban(ip) — 관리자 계정(admins 표)만 된다
//   아직 기록이 없으면 0 · 빈 칸으로 나온다 (예시 값 없음)
const AdminLog: Dict = {
  days: 1,   // 91 = 전체
  data: null, err: '', logs: null, bans: null,
  label(d: any) { return d >= 91 ? '전체 기간' : d === 1 ? '오늘 (1일)' : `최근 ${d}일`; },
  hms(s: any) { s = Math.round(+s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h.toLocaleString()}시간 ${m}분` : `${m}분`; },
  N(v: any) { return Math.round(+v || 0).toLocaleString(); },
  esc(t: any) { return String(t == null ? '' : t).replace(/[&<>"']/g, (c: any) => (({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }) as Dict)[c]); },
  ts(t: any) { const d = new Date(t), z = (v: any) => String(v).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; },
  // 서버 부르기 (관리자 아니면 오류 메시지)
  async call(fn: any, args: any) {
    if (typeof $.Cloud === 'undefined' || !$.Cloud.on()) throw new Error('서버(Supabase)가 꺼져 있어요');
    if (!$.Cloud.member()) throw new Error('관리자 디스코드 계정으로 로그인해야 볼 수 있어요');
    try { return await $.Cloud.call(fn, args); } catch (e: any) {
      const m = String(e && e.message || e);
      throw new Error(/관리자만/.test(m) ? '관리자 계정이 아니에요 (admins 표에 등록된 계정만 볼 수 있어요)' : /does not exist|Could not find/i.test(m) ? '서버에 관리자 SQL이 아직 없어요 (admin_log.sql 실행 필요)' : m);
    }
  },
  async load(what: any) {
    try {
      if (what === 'dash') this.data = await this.call('admin_dashboard', { p_days: this.days >= 91 ? 0 : this.days });
      if (what === 'logs') this.logs = await this.call('admin_logs');
      if (what === 'bans') this.bans = await this.call('admin_bans');
      this.err = '';
    } catch (e: any) { this.err = e.message; }
  },
  M(mode: any) { const m = ((this.data || {}).modes || {})[mode] || {}; return { md: +m.memberDev || 0, gd: +m.guestDev || 0, ms: +m.memberSec || 0, gs: +m.guestSec || 0 }; },
  T() { const m = (this.data || {}).total || {}; return { md: +m.memberDev || 0, gd: +m.guestDev || 0, ms: +m.memberSec || 0, gs: +m.guestSec || 0 }; },
  // 시간대별 0~23시: 로그인 · 비로그인 기기 수와 초
  hourData() { const H = (this.data || {}).hours || []; return Array.from({ length: 24 }, (_: any, h: any) => { const x = H.find((y: any) => +y.hour === h) || {}; return { h, m: +x.memberDev || 0, g: +x.guestDev || 0, ms: +x.memberSec || 0, gs: +x.guestSec || 0 }; }); },
  hourDetail(x: any) {
    if (!x) return '<div class="al-hd al-hd-empty">막대를 누르면 그 시간대의 로그인 · 비로그인 사용 기기와 사용 시간이 나와요</div>';
    return `<div class="al-hd"><b class="al-hd-t">${x.h}시 ~ ${x.h + 1}시</b>
      <span><i class="m"></i>로그인 <b>${this.N(x.m)}대</b> · ${this.hms(x.ms)}</span>
      <span><i class="g"></i>비로그인 <b>${this.N(x.g)}대</b> · ${this.hms(x.gs)}</span>
      <span class="al-hd-sum">합계 <b>${this.N(x.m + x.g)}대</b> · ${this.hms(x.ms + x.gs)}</span></div>`;
  },
  hourSvg() {
    const D = this.hourData(), mx = Math.max(10, Math.ceil(Math.max(...D.map((x: any) => Math.max(x.m, x.g))) / 10) * 10), avg = Math.round(D.reduce((a: any, x: any) => a + x.m + x.g, 0) / D.length / 2), now = new Date().getHours(), pct = (n: any) => n / mx * 100;
    const sel = this.selH != null ? D[this.selH] : null;
    return `<div class="al-hc">
      <div class="al-hc-plot">
        ${D.map((x: any) => `<div class="al-hc-col${x.h % 2 ? ' odd' : ''}${this.selH === x.h ? ' sel' : ''}" data-h="${x.h}" title="${x.h}시 · 로그인 ${x.m}대 · 비로그인 ${x.g}대"><div class="al-hc-bar m${x.h === now ? ' now' : ''}" style="height:${Math.max(3, pct(x.m))}%"></div><div class="al-hc-bar g" style="height:${Math.max(3, pct(x.g))}%"></div></div>`).join('')}
        <div class="al-hc-avg" style="bottom:${pct(avg)}%"></div>
      </div>
      <div class="al-hc-axis"><span style="bottom:100%">${mx}</span><span style="bottom:${pct(avg)}%">${avg}<em>평균</em></span><span style="bottom:0">0</span></div>
      <div class="al-hc-x">${D.map((x: any) => `<span>${x.h === now ? `<b class="al-hc-now">${x.h}</b>` : x.h}</span>`).join('')}</div>
      <div class="al-hc-unit">(시)</div>
    </div>
    <div class="al-legend"><i class="m"></i>로그인 기기 <i class="g"></i>비로그인 기기</div>
    <div class="al-hd-box">${this.hourDetail(sel)}</div>`;
  },
  // 메뉴 · 탭 목록: 커리어는 상단바 메뉴(NAV), 판타지는 판타지 모드 메뉴(js/fantasy.js navEdit) — 새 탭은 자동 반영
  navOf(list: any) { return list.filter((m: any) => m.id !== 'admin').map((m: any) => ({ id: m.id, label: m.label, tabs: m.tabs.filter((t: any) => !t[2]).map((t: any) => ({ id: t[0], label: t[1] })) })); },
  BASE_NAV: JSON.stringify((typeof $.NAV !== 'undefined' ? $.NAV : []).filter((m: any) => m.id !== 'admin').map((m: any) => ({ id: m.id, label: m.label, tabs: m.tabs }))),
  get CAREER_NAV() { return this.navOf(JSON.parse(this.BASE_NAV)); },
  get FANTASY_NAV() { try { return this.navOf($.Fantasy.navEdit(JSON.parse(this.BASE_NAV))); } catch (e: any) { return []; } },
  tbl(head: any, rows: any) { return `<table class="al-table al-t2"><thead><tr>${head.map((h: any) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${head.length}" class="al-empty-td">아직 기록이 없어요</td></tr>`}</tbody></table>`; },
  // 화면별 초: 라우트 '메뉴-탭' 또는 '메뉴-탭-…'을 그 탭에 더한다 (모드 구분 없는 화면 합계)
  tabTime(menu: any, tab: any) {
    const R = (this.data || {}).routes || {}, k = menu + '-' + tab; let ms = 0, gs = 0;
    for (const [r, v] of Object.entries(R)) if (r === k || r.startsWith(k + '-')) { ms += +(v as any).member || 0; gs += +(v as any).guest || 0; }
    return { ms, gs };
  },
  modeBox(key: any, title: any, M: any, navs: any) {
    const H = (s: any) => this.hms(s);
    const sum = this.tbl(['비로그인 기기', '로그인 기기', '총 사용 시간', '비로그인 사용 시간', '로그인 사용 시간'],
      `<tr><td class="al-n">${this.N(M.gd)}대</td><td class="al-n">${this.N(M.md)}대</td><td class="al-n al-b">${H(M.gs + M.ms)}</td><td class="al-n">${H(M.gs)}</td><td class="al-n">${H(M.ms)}</td></tr>`);
    const rows = navs.map((m: any) => m.tabs.map((t: any, ti: any) => { const r = this.tabTime(m.id, t.id); return `<tr class="${ti ? '' : 'al-mtop'}"><th>${ti ? '' : m.label}</th><td>${t.label}</td><td class="al-n">${H(r.gs)}</td><td class="al-n">${H(r.ms)}</td><td class="al-n al-b">${H(r.gs + r.ms)}</td></tr>`; }).join('')).join('');
    const open = (this.openBox ||= {})[key];
    return `<section class="al-mode"><h3>${title}</h3>${sum}
      <details class="al-fold" data-k="${key}"${open ? ' open' : ''}><summary>${key === 'career' ? '경기 판 수 · ' : '경기 · 온라인 대련 · 팩 · 강화 · '}메뉴 · 탭별 이용 시간 <small>펼치기</small></summary>
        ${key === 'career' ? this.career() : this.fzGames()}
        <div class="al-sub">메뉴 · 탭별 이용 시간 <small>화면별 합계 (두 모드에 같은 화면이 있으면 같은 값)</small></div>
        ${this.tbl(['메뉴', '탭', '비로그인 시간', '로그인 시간', '총 시간'], rows)}
      </details></section>`;
  },
  logBody() {
    const T = this.T(), H = (s: any) => this.hms(s);
    const top = this.tbl(['전체 기기', '비로그인 기기', '로그인 기기', '총 사용 시간 (커리어 + 판타지)', '비로그인 사용 시간', '로그인 사용 시간'],
      `<tr class="al-live"><td class="al-n">${this.N(T.gd + T.md)}대</td><td class="al-n">${this.N(T.gd)}대</td><td class="al-n">${this.N(T.md)}대</td><td class="al-n">${H(T.gs + T.ms)}</td><td class="al-n">${H(T.gs)}</td><td class="al-n">${H(T.ms)}</td></tr>`);
    return `<section class="al-mode"><h3>전체</h3>${top}</section>${this.modeBox('career', '커리어 모드', this.M('career'), this.CAREER_NAV)}${this.modeBox('fantasy', '판타지 모드', this.M('fantasy'), this.FANTASY_NAV)}`;
  },
  // 종류별 표: {sub: {n, memberDev, guestDev, memberSec, guestSec}} → 행. names: [[sub, 이름]] (목록 밖 sub도 뒤에 붙인다)
  kindTable(title: any, obj: any, names: any, unit: any, withTime: any) {
    obj = obj || {}; const H = (s: any) => this.hms(s), order = names.map((x: any) => x[0]), name = Object.fromEntries(names);
    const keys = [...order.filter((k: any) => obj[k]), ...Object.keys(obj).filter((k: any) => !order.includes(k))];
    let T: Dict = { n: 0, gs: 0, ms: 0 };
    const rows = keys.map((k: any) => { const x = obj[k] || {}, r: Dict = { n: +x.n || 0, gd: +x.guestDev || 0, md: +x.memberDev || 0, gs: +x.guestSec || 0, ms: +x.memberSec || 0 }; T.n += r.n; T.gs += r.gs; T.ms += r.ms;
      return `<tr><th>${this.esc(name[k] || k || '기타')}</th><td class="al-n al-b">${this.N(r.n)}${unit}</td><td class="al-n">${this.N(r.gd)}대</td><td class="al-n">${this.N(r.md)}대</td>${withTime ? `<td class="al-n">${H(r.gs)}</td><td class="al-n">${H(r.ms)}</td><td class="al-n al-b">${H(r.gs + r.ms)}</td>` : ''}</tr>`; }).join('');
    const head = ['종류', unit === '판' ? '판 수' : '횟수', '비로그인 기기', '로그인 기기', ...(withTime ? ['비로그인 시간', '로그인 시간', '총 시간'] : [])];
    const sumRow = keys.length ? `<tr class="al-sum"><th>합계</th><td class="al-n al-b">${this.N(T.n)}${unit}</td><td class="al-n">—</td><td class="al-n">—</td>${withTime ? `<td class="al-n">${H(T.gs)}</td><td class="al-n">${H(T.ms)}</td><td class="al-n al-b">${H(T.gs + T.ms)}</td>` : ''}</tr>` : '';
    return `<div class="al-sub">${title}</div>${this.tbl(head, rows + sumRow)}`;
  },
  career() { return this.kindTable('경기 판 수', ((this.data || {}).games || {}).match, [['official', '공식 경기 · 직접 관전'], ['auto', '공식 경기 · 결과만 보기'], ['scrim', '스크림'], ['intl', '국제대회']], '판', true); },
  fzGames() {
    const G = (this.data || {}).games || {}, d = this.data || {};
    const packNames = (typeof $.Packs !== 'undefined' && $.Packs.LIST || []).map((p: any) => [p.id, p.name]);
    return this.kindTable('경기 판 수 (온라인 대련 제외)', G.fz_match, [['win', '승리'], ['loss', '패배']], '판', true)
      + this.kindTable('온라인 대련', G.online, [['win', '승리'], ['loss', '패배'], ['quit', '기권 · 끊김']], '판', true)
      + this.kindTable('팩 개봉 횟수', d.packs, packNames, '회', false)
      + this.kindTable('강화 횟수', d.enhance, [['ok', '강화 성공'], ['fail', '강화 실패'], ['prot', '보호권 사용']], '회', false)
      + `<div class="al-sub">교환 <small>${this.N(d.trades)}회</small></div>`;
  },
  rank(list: any, val: any, unit: any) {
    if (!list || !list.length) return '<p class="al-empty">아직 기록이 없어요</p>';
    const mx = Math.max(1, ...list.map(val));
    return `<ol class="al-rank">${list.map((x: any, i: any) => `<li><span class="al-rk r${i + 1}">${i + 1}</span><b>${this.esc(x.who)}</b><em class="${x.member ? 'm' : 'g'}">${x.member ? '로그인' : '비로그인'}</em><small></small><span class="al-rbar"><i style="width:${val(x) / mx * 100}%"></i></span><b class="al-rt">${unit(val(x))}</b></li>`).join('')}</ol>`;
  },
  top5() { return `<div class="al-chart al-trend"><h4>이용 시간 TOP 5 <small>${this.label(this.days)}</small></h4>${this.rank((this.data || {}).top, (x: any) => +x.sec || 0, (v: any) => this.hms(v))}</div>`; },
  // 접속 기록 선 그래프: 1일이면 시간마다(기기 수), 그 밖엔 하루마다 (전체 = 최근 90일)
  lineChart() {
    const one = this.days === 1, nd = Math.min(90, this.days), daily = (this.data || {}).daily || [];
    const pts = one ? this.hourData().map((x: any) => ({ l: x.h + '시', v: x.m + x.g }))
      : Array.from({ length: nd }, (_: any, i: any) => { const t = nd - 1 - i, dt = new Date(Date.now() + 9 * 36e5 - t * 864e5), key = dt.toISOString().slice(0, 10), r = daily.find((x: any) => String(x.day).slice(0, 10) === key); return { l: `${dt.getUTCMonth() + 1}/${dt.getUTCDate()}`, v: r ? +r.dev || 0 : 0 }; });
    const W = 760, Hh = 220, L = 40, R = 12, T = 14, B = 26, n = pts.length, mx = Math.max(10, Math.ceil(Math.max(...pts.map((p: any) => p.v)) * 1.1 / 10) * 10);
    const x = (i: any) => L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)), y = (v: any) => T + (1 - v / mx) * (Hh - T - B);
    const d = pts.map((p: any, i: any) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    const step = Math.max(1, Math.ceil(n / 8)), sum = pts.reduce((a: any, p: any) => a + p.v, 0);
    return `<div class="al-chart al-trend"><h4>접속 기록 <small>${one ? '오늘 · 시간마다' : `${this.label(this.days)} · 하루마다`} · 로그인 + 비로그인 기기</small></h4>
      <div class="al-lc-sum">${one ? '오늘 접속' : '기간 합계'} <b>${sum.toLocaleString()}</b>대 · 평균 <b>${Math.round(sum / n).toLocaleString()}</b>${one ? '/시간' : '/일'} · 최고 <b>${Math.max(...pts.map((p: any) => p.v)).toLocaleString()}</b></div>
      <svg class="al-lc" viewBox="0 0 ${W} ${Hh}">
        <defs><linearGradient id="alLg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3a8" stop-opacity=".35"/><stop offset="1" stop-color="#fff3a8" stop-opacity="0"/></linearGradient></defs>
        ${[0, .25, .5, .75, 1].map((f: any) => `<line x1="${L}" x2="${W - R}" y1="${y(mx * f)}" y2="${y(mx * f)}" class="g"/><text x="${L - 6}" y="${y(mx * f) + 4}" text-anchor="end">${Math.round(mx * f)}</text>`).join('')}
        ${pts.map((p: any, i: any) => (i % step === 0 && n - 1 - i >= step * .6) || i === n - 1 ? `<text x="${x(i)}" y="${Hh - 6}" text-anchor="${i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'}">${p.l}</text>` : '').join('')}
        <path d="${d}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z" fill="url(#alLg)"/><path d="${d}" class="ln"/>
        ${pts.map((p: any, i: any) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="${n > 40 ? 2 : 3.2}" class="pt"><title>${p.l} · ${p.v.toLocaleString()}대</title></circle>`).join('')}
      </svg></div>`;
  },
  // 로그 탭: 서버 활동 로그 최신 100줄
  events() {
    const L = this.logs || [], cls = (k: any) => (({ in: 'in', out: 'out', coupon: 'in', gain: 'in', online_start: 'mv', online: 'mv', trade: 'mv', pack: 'mv', enhance: 'mv' }) as Dict)[k] || 'mv';
    const z = (v: any) => String(v).padStart(2, '0');
    const rows = L.map((r: any) => { const d = new Date(r.at), tm = `${d.getMonth() + 1}/${d.getDate()} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`;
      return `<div class="al-tl"><span class="t">[${tm}]</span> <span class="u">${this.esc(r.who || '?')}</span><span class="s">/</span><span class="${r.member ? 'lm' : 'lg'}">${r.member ? '로그인' : '비로그인'}</span><span class="s">/</span><span class="ip">${this.esc(r.ip || '—')}</span><span class="s">/</span><span class="md">${this.esc(r.mode || '—')}</span><span class="s">/</span><span class="al-ev ${cls(r.kind)}">${this.esc(r.content || r.kind)}</span></div>`; }).join('') || '<div class="al-tl t">아직 기록이 없어요</div>';
    return `<div class="al-term"><div class="al-term-bar"><i></i><i></i><i></i><span>활동 로그 — 최근 ${L.length}건 (최대 100줄, 이전 기록 자동 삭제 · 30줄 넘으면 아래로 스크롤) · 형식: [시간] 유저 이름/로그인 유무/IP/모드/내용</span></div>
      <div class="al-term-body al-log-main">${rows}<div class="al-tl al-cur">$ <span class="al-blink">▍</span></div></div></div>${this.suspects(L)}`;
  },
  // 로그 창 높이를 30줄까지로 (휴대폰에서 줄이 접혀도 30번째 줄 끝에서 자른다)
  fit30(B: any) {
    const body = B.querySelector('.al-log-main'), R = body && body.querySelectorAll('.al-tl'); if (!R || R.length <= 30) return;
    const top = body.getBoundingClientRect().top, cs = getComputedStyle(body);
    body.style.maxHeight = Math.ceil(R[29].getBoundingClientRect().bottom - top + parseFloat(cs.paddingBottom)) + 'px';
  },
  // 의심스러운 기록: 불러온 로그(최근 100줄)에서 사람(이름 + IP)별로 바로 검사한다 — 판단은 관리자가 (밴은 관리 탭)
  SUS: { fastN: 4, fastSec: 60, coinWin: 600, coinMax: 60000, bigOne: 30000, ipNames: 3, upRow: 5 },
  suspects(L: any) {
    const C = this.SUS, by = new Map(), ips = new Map(), out: any[] = [], num = (t: any) => { const m = /([+-]?[\d,]{3,})\s*$/.exec(t || ''); return m ? +m[1]!.replace(/,/g, '') : 0; };
    [...L].reverse().forEach((r: any) => { const k = (r.who || '?') + '|' + (r.ip || ''); (by.get(k) || by.set(k, []).get(k)).push(r); if (r.ip) (ips.get(r.ip) || ips.set(r.ip, new Set()).get(r.ip)).add(r.who || '?'); });
    const add = (who: any, ip: any, why: any, lv: any) => out.push({ who, ip, why, lv });
    by.forEach((R: any, k: any) => {
      const [who, ip] = k.split('|'), T = (r: any) => new Date(r.at).getTime() / 1000;
      // 1) 판타지 정식 경기(스크림 제외)가 너무 빠르게
      const fm = R.filter((r: any) => r.kind === 'fz_match' && /^판타지 경기/.test(r.content || ''));
      for (let i = 0; i + C.fastN - 1 < fm.length; i++) if (T(fm[i + C.fastN - 1]) - T(fm[i]) <= C.fastSec) { add(who, ip, `판타지 정식 경기 ${C.fastN}판 이상을 ${C.fastSec}초 안에`, 2); break; }
      // 2) 짧은 시간에 코인을 너무 많이 · 3) 한 번에 큰 코인 (대회 상금 · 쿠폰 제외)
      const gs = R.filter((r: any) => r.kind === 'gain').map((r: any) => ({ t: T(r), v: num(r.content), c: r.content || '' }));
      let j = 0, sum = 0, peak = 0; for (let i = 0; i < gs.length; i++) { sum += gs[i].v; while (gs[i].t - gs[j].t > C.coinWin) sum -= gs[j++].v; peak = Math.max(peak, sum); }
      if (peak > C.coinMax) add(who, ip, `${C.coinWin / 60}분 안에 코인 +${peak.toLocaleString()}`, 2);
      const big = gs.filter((g: any) => g.v > C.bigOne && !/상금|쿠폰/.test(g.c)); if (big.length) add(who, ip, `한 번에 큰 코인 +${Math.max(...big.map((g: any) => g.v)).toLocaleString()} (${this.esc(big[0].c.split('·')[1] || '').trim()})`, 1);
      // 4) 강화 연속 성공
      let run = 0, best = 0; R.filter((r: any) => r.kind === 'enhance').forEach((r: any) => { run = /성공/.test(r.content || '') ? run + 1 : 0; best = Math.max(best, run); });
      if (best >= C.upRow) add(who, ip, `강화 ${best}번 연속 성공`, 1);
      // 5) 같은 쿠폰을 두 번 이상
      const cp: Dict = {}; R.filter((r: any) => r.kind === 'coupon').forEach((r: any) => { cp[r.content] = (cp[r.content] || 0) + 1; }); Object.entries(cp).forEach(([c, n]: any) => { if (n > 1) add(who, ip, `같은 쿠폰 ${n}번 (${this.esc(c)})`, 2); });
    });
    // 6) 한 IP에서 여러 이름
    ips.forEach((W: any, ip: any) => { if (W.size >= C.ipNames) add([...W].slice(0, 4).join(', ') + (W.size > 4 ? ' …' : ''), ip, `한 IP에서 이름 ${W.size}개`, 1); });
    out.sort((a: any, b: any) => b.lv - a.lv);
    const rows = out.map((x: any) => `<div class="al-tl"><span class="${x.lv > 1 ? 'al-sus-hi' : 'al-sus-lo'}">${x.lv > 1 ? '⚠ 높음' : '△ 확인'}</span><span class="s">/</span><span class="u">${this.esc(x.who)}</span><span class="s">/</span><span class="ip">${this.esc(x.ip || '—')}</span><span class="s">/</span><span>${x.why}</span></div>`).join('')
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
        <div class="al-chart"><h4>코인 많이 번 TOP 5 <small>${this.label(this.days)}</small></h4>${this.rank(C.topEarned, (x: any) => +x.coins || 0, (v: any) => '🪙 ' + this.N(v))}</div>
        <div class="al-chart"><h4>코인 많이 가진 TOP 5 <small>지금 보유</small></h4>${this.rank(held, (x: any) => +x.coins || 0, (v: any) => '🪙 ' + this.N(v))}</div>
      </div>`;
  },
  // 로그 탭: 지금까지 만든 쿠폰 전부 (js/coupon.js Coupon.LIST 그대로) — 보상 · 기한 · 만료 여부. 사용 횟수는 서버 기록
  couponList() {
    const L = (typeof $.Coupon !== 'undefined' && $.Coupon.LIST) || {}, today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
    const reward = (c: any) => c.admin ? '개발자 권한 켜기' : c.unadmin ? '개발자 권한 끄기' : c.stats ? '관리자 통계 메뉴 열기'
      : [c.coins ? `🪙 ${c.coins.toLocaleString()}` : '', c.puzzle ? `퍼즐 조각 ${c.puzzle}` : '', c.desc && !c.coins && !c.puzzle ? c.desc : ''].filter(Boolean).join(' · ') || '—';
    const D = (v: any) => v ? v.replace(/-/g, '.') : '';
    const SO = this.cpSort ||= 'new', isA = (c: any) => c.admin || c.unadmin || c.stats || c.adminOnly ? 1 : 0, live = (c: any) => c.until && today > c.until ? 2 : c.from && today < c.from ? 1 : 0;
    const all = Object.entries(L).reverse().map((e: any, k: any) => [...e, k]).sort((x: any, y: any) => SO === 'admin' ? isA(y[1]) - isA(x[1]) || x[2] - y[2] : SO === 'live' ? live(x[1]) - live(y[1]) || x[2] - y[2] : x[2] - y[2]), PG = 10, pages = Math.max(1, Math.ceil(all.length / PG)), pg = this.cpPage = Math.min(Math.max(1, this.cpPage || 1), pages);
    const rows = all.slice((pg - 1) * PG, pg * PG).map(([code, c]: any) => {
      const exp = c.until && today > c.until, wait = c.from && today < c.from;
      const st = exp ? ['만료', 'out'] : wait ? ['시작 전', 'mv'] : ['사용 중', 'in'];
      const per = `${c.from ? D(c.from) : '처음부터'} ~ ${c.until ? D(c.until) : '기한 없음'}`;
      const kind = c.admin || c.unadmin || c.stats || c.adminOnly ? ['관리자 전용', 'g'] : c.limit ? [`선착순 ${c.limit.toLocaleString()}명`, 'm'] : ['일반', 'm'];
      const CS = (this.data || {}).coupons || {}, U = code[0] === '#' ? Object.entries(CS).filter(([k]: any) => '#' + $.LMHash($.Coupon.norm(k)) === code).reduce((a: any, [, n]: any) => a + n, 0) : CS[code] || 0, used = c.admin || c.unadmin || c.stats ? '—' : `${this.N(U)}회${c.limit ? ` / ${c.limit.toLocaleString()}` : ''}`;
      return `<tr><td><code class="al-code">${code[0] === '#' ? '(비공개 · 드라이브 문서)' : $.UI.esc(code)}</code></td><td>${$.UI.esc(c.name || '')}</td><td><em class="al-tag ${kind[1]}">${kind[0]}</em></td><td>${reward(c)}</td><td class="al-ev-t">${per}</td><td><span class="al-ev ${st[1]}">${st[0]}</span></td><td>${c.hidden ? '<em class="al-tag g">숨김</em>' : '<em class="al-tag m">공개</em>'}${c.infinite ? ' <em class="al-tag g">무제한</em>' : ''}</td><td class="al-n">${used}</td></tr>`;
    }).join('');
    return `<div class="al-chart al-cp"><h4>쿠폰 <small>지금까지 만든 쿠폰 ${Object.keys(L).length}개</small></h4>
      <div class="al-seg2 al-cps">${[['new', '최신순'], ['admin', '관리자 권한순'], ['live', '유효한 순']].map(([k, t]: any) => `<button data-so="${k}" class="${SO === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="al-ev-wrap">${this.tbl(['코드', '이름', '종류', '보상', '기간', '상태', '표시', '사용'], rows)}</div>
      ${pages > 1 ? `<div class="al-pager">${Array.from({ length: pages }, (_: any, i: any) => `<button data-pg="${i + 1}" class="${i + 1 === pg ? 'on' : ''}">${i + 1}</button>`).join('')}</div>` : ''}</div>`;
  },
  // ── 관리 탭: IP 밴 / 해제 (서버 ip_bans · ban_history) ──
  term(title: any, rows: any) { return `<div class="al-term al-ban-term"><div class="al-term-bar"><i></i><i></i><i></i><span>${title}</span></div><div class="al-term-body">${rows}<div class="al-tl al-cur">$ <span class="al-blink">▍</span></div></div></div>`; },
  banView(body: any) {
    const b = this.bans || { list: [], hist: [] }, E = (v: any) => this.esc(v);
    body.innerHTML = `
      <div class="al-ban-form"><div class="al-seg2"><button data-m="ban" class="${this.banMode !== 'unban' ? 'on' : ''}">밴</button><button data-m="unban" class="${this.banMode === 'unban' ? 'on' : ''}">해제</button></div><input class="al-ban-ip" placeholder="IP 주소 입력 (예: 118.205.63.248)" inputmode="decimal" autocomplete="off"><button class="al-ban-go ${this.banMode === 'unban' ? 'un' : ''}">${this.banMode === 'unban' ? '해제' : '밴'}</button></div>
      <p class="al-ban-msg"></p>
      ${this.term(`밴 · 해제 내역 — ${b.hist.length}건 · 형식: [시간] 구분/IP/사유`, b.hist.map((h: any) => `<div class="al-tl"><span class="t">[${this.ts(h.at)}]</span> <span class="${h.type === 'ban' ? 'out' : 'in'}">${h.type === 'ban' ? '밴' : '해제'}</span><span class="s">/</span><span class="ip">${E(h.ip)}</span><span class="s">/</span><span>${E(h.reason || '—')}</span></div>`).join('') || '<div class="al-tl t">아직 기록이 없어요</div>')}
      <h4 class="al-sub">현재 밴된 IP <small>${b.list.length}개</small></h4>
      ${b.list.length ? `<table class="al-table al-ban-t"><thead><tr><th>IP</th><th>밴한 시간</th><th>사유</th></tr></thead><tbody>${b.list.map((x: any) => `<tr><td class="al-mono">${E(x.ip)}</td><td class="al-mono">${this.ts(x.at)}</td><td>${E(x.reason)}</td></tr>`).join('')}</tbody></table>` : '<p class="al-empty">밴된 IP가 없어요</p>'}`;
    const ip = body.querySelector('.al-ban-ip'), msg = (t: any) => body.querySelector('.al-ban-msg').textContent = t;
    const after = async (r: any) => { if (r && r.ok === false) return msg(r.msg || '실패했어요'); await this.load('bans'); if (this.err) return msg(this.err); this.banView(body); };
    body.querySelector('.al-ban-go').onclick = async () => {
      const v = ip.value.trim();
      if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(v) && !/^[0-9a-f:]+$/i.test(v)) return msg('IP 형식이 올바르지 않아요');
      if (this.banMode === 'unban') {
        if (!confirm(`${v} 밴을 풀까요?`)) return;
        try { after(await this.call('admin_unban', { p_ip: v })); } catch (e: any) { msg(e.message); } return;
      }
      this.reasonBox(v, async (reason: any) => { try { after(await this.call('admin_ban', { p_ip: v, p_reason: reason })); } catch (e: any) { msg(e.message); } });
    };
    body.querySelectorAll('.al-seg2 button').forEach((t: any) => t.onclick = () => { this.banMode = t.dataset.m; const keep = ip.value; this.banView(body); body.querySelector('.al-ban-ip').value = keep; body.querySelector('.al-ban-ip').focus(); });
    ip.onkeydown = (e: any) => { if (e.key === 'Enter') body.querySelector('.al-ban-go').click(); };
    // 맨 아래: 조작 의심 기록 (supabase/migrations/20261220000000_anticheat.sql · js/guard.js) — 눌러서 불러온다
    body.insertAdjacentHTML('beforeend', '<h4 class="al-sub">조작 의심 기록 <small>랭킹 · 코인 확인 · 게임이 찾은 흔적</small></h4><div class="al-sec"><button class="btn-ghost sm al-sec-load">불러오기</button></div>');
    body.querySelector('.al-sec-load').onclick = () => this.secView(body.querySelector('.al-sec'));
  },
  // 조작 의심 기록 · 숨긴 랭킹 · 랭킹 참여 금지
  SEC_KO: { win_rate: '판타지 승률 이상(전승 · 50경기 49승 이상)', champ_rate: '판타지 우승 비율 이상', career_bad: '커리어 점수가 기록과 안 맞음', rank_jump: '랭킹 급상승(의심)', rank_bad: '랭킹 조작 의심(강함)', coin_jump: '코인 급증(의심)', client: '게임이 찾은 흔적', tamper_coins: '코인 직접 수정', tamper_duel: '대련 기록 직접 수정', tamper_save: '세이브 직접 수정', bad_card: '이상한 카드', tamper_other: '기타 조작', wallet_reject: '코인 요청 거절', wallet_migrate_big: '처음 옮긴 코인이 많음', wallet_reset_many: '판타지 새로 시작이 잦음' },
  BOARD_KO: { fz_value: '판타지 구단 가치', fz_duel: '판타지 대련', career: '커리어' },
  WHY_KO: { all_win: '한 해 전승', win50: '최근 50경기 49승 이상', champ_rate: '대회 우승 90% 이상', career_mismatch: '점수와 우승 · 승리 기록이 안 맞음', score_jump: '짧은 시간에 점수가 크게 오름', duel_fast: '짧은 시간에 대련 판수가 너무 많음', duel_mismatch: '대련 점수와 승패가 맞지 않음' },
  async secView(box: any) {
    const E = (v: any) => this.esc(v); box.innerHTML = '<p class="al-empty">불러오는 중…</p>';
    let d: any; try { d = await this.call('admin_flags'); } catch (e: any) { box.innerHTML = `<p class="al-ban-msg">${E(/does not exist|Could not find/i.test(e.message) ? '서버에 조작 방지 SQL(20261220000000_anticheat.sql)을 먼저 실행해 주세요' : e.message)}</p>`; return; }
    const F = d.flags || [], H = d.hidden || [], B = d.bans || [], ko = (k: any) => this.SEC_KO[k] || k, bk = (b: any) => this.BOARD_KO[b] || (String(b).startsWith('watch:') ? '판타지 감시' : b);
    const why = (x: any) => { const t = x.detail || {}; return [t.board ? bk(t.board) : '', (this.WHY_KO[t.why] || t.why || ''), t.from != null && t.to != null ? `${Number(t.from).toLocaleString()} → ${Number(t.to).toLocaleString()}` : ''].filter(Boolean).join(' · '); };
    box.innerHTML = `
      ${this.term(`의심 기록 — ${F.length}건 · 형식: [시간] 종류/누구/내용`, F.map((x: any) => `<div class="al-tl"><span class="t">[${this.ts(x.at)}]</span> <span class="${x.level >= 2 ? 'out' : 'mv'}">${E(ko(x.kind))}</span> / ${E(x.who || '-')}${x.ip ? ` (${E(x.ip)})` : ''} / ${E(why(x))}${x.uid && (x.detail || {}).board ? ` <button class="btn-ghost sm" data-hide="${E(x.uid)}" data-board="${E(x.detail.board)}">랭킹에서 숨기기</button>` : ''}${x.uid ? ` <button class="btn-ghost sm" data-wl="${E(x.uid)}">코인 장부</button> <button class="btn-ghost sm" data-ban="${E(x.uid)}">랭킹 금지</button>` : ''}</div>`).join(''))}
      <h4 class="al-sub">숨긴 랭킹 <small>${H.length}줄</small></h4>
      ${H.length ? `<table class="al-table"><thead><tr><th>이름</th><th>랭킹</th><th>점수</th><th>이유</th><th></th></tr></thead><tbody>${H.map((x: any) => `<tr><td>${E(x.name)}</td><td>${E(bk(x.board))}</td><td class="al-mono">${Number(x.score).toLocaleString()}</td><td>${E(this.WHY_KO[x.flag] || ko(x.flag))}</td><td><button class="btn-ghost sm" data-show="${E(x.uid)}" data-board="${E(x.board)}">다시 보이기</button></td></tr>`).join('')}</tbody></table>` : '<p class="al-empty">숨긴 랭킹이 없어요</p>'}
      <h4 class="al-sub">랭킹 참여 금지 <small>${B.length}명</small></h4>
      ${B.length ? `<table class="al-table"><thead><tr><th>이름</th><th>사유</th><th>시간</th><th></th></tr></thead><tbody>${B.map((x: any) => `<tr><td>${E(x.name || '-')}</td><td>${E(x.reason)}</td><td class="al-mono">${this.ts(x.at)}</td><td><button class="btn-ghost sm" data-unban="${E(x.uid)}">해제</button></td></tr>`).join('')}</tbody></table>` : '<p class="al-empty">랭킹 참여 금지가 없어요</p>'}
      <p class="al-ban-msg al-sec-msg"></p>`;
    const msg = (t: any) => box.querySelector('.al-sec-msg').textContent = t, again = (r: any) => { if (r && r.ok === false) return msg(r.msg || '실패했어요'); this.secView(box); };
    box.querySelectorAll('[data-show]').forEach((b: any) => b.onclick = async () => { try { again(await this.call('admin_rank_hide', { p_uid: b.dataset.show, p_board: b.dataset.board, p_hide: false })); } catch (e: any) { msg(e.message); } });
    box.querySelectorAll('[data-wl]').forEach((b: any) => b.onclick = async () => {
      let d: any; try { d = await this.call('admin_wallet', { p_uid: b.dataset.wl }); } catch (e: any) { return msg(/does not exist|Could not find/i.test(e.message) ? '서버에 지갑 SQL(20261221000000_fz_wallet.sql)을 먼저 실행해 주세요' : e.message); }
      const RK: Dict = { migrate: '처음 옮김', reset: '새 판타지', match: '경기 보상', prize: '대회 상금', scrim: '스크림', daily: '일일보상', coupon: '쿠폰', event: '이벤트 전환', sell: '카드 판매', dup: '중복 조각', pack: '팩 구매', token: '토큰 구매' };
      $.UI.modal({ title: `${E(d.name || '계정')} 코인 장부`, body: `<p>서버 잔액 🪙 <b>${d.coins == null ? '지갑 없음' : Number(d.coins).toLocaleString()}</b> · 최근 ${d.ledger.length}줄</p>${this.term('형식: [시간] 이유 근거 / 금액 → 잔액', d.ledger.map((x: any) => `<div class="al-tl"><span class="t">[${this.ts(x.at)}]</span> ${E(RK[x.reason] || x.reason)} ${E(String(x.ref).slice(0, 24))} / <span class="${x.amount < 0 ? 'out' : 'in'}">${x.amount > 0 ? '+' : ''}${Number(x.amount).toLocaleString()}</span> → ${Number(x.bal).toLocaleString()}</div>`).join(''))}`, actions: [{ label: '닫기', primary: true }] });
    });
    box.querySelectorAll('[data-hide]').forEach((b: any) => b.onclick = async () => { if (!confirm('이 랭킹 줄을 숨길까요? (다시 보이기로 되돌릴 수 있습니다)')) return; try { again(await this.call('admin_rank_hide', { p_uid: b.dataset.hide, p_board: b.dataset.board, p_hide: true })); } catch (e: any) { msg(e.message); } });
    box.querySelectorAll('[data-unban]').forEach((b: any) => b.onclick = async () => { if (!confirm('랭킹 참여 금지를 풀까요? (숨긴 랭킹은 따로 다시 보이기를 눌러야 합니다)')) return; try { again(await this.call('admin_rank_ban', { p_uid: b.dataset.unban, p_reason: '', p_ban: false })); } catch (e: any) { msg(e.message); } });
    box.querySelectorAll('[data-ban]').forEach((b: any) => b.onclick = () => this.reasonBox('이 계정', async (reason: any) => { try { again(await this.call('admin_rank_ban', { p_uid: b.dataset.ban, p_reason: reason, p_ban: true })); } catch (e: any) { msg(e.message); } }));
  },
  reasonBox(ip: any, done: any) {
    const w = document.createElement('div'); w.className = 'al-modal';
    w.innerHTML = `<div class="al-modal-c"><h4>${this.esc(ip)} 밴</h4><textarea class="al-reason" rows="3" maxlength="200" placeholder="밴 사유를 적어주세요"></textarea><p class="al-ban-msg"></p><div class="al-modal-b"><button class="al-cancel">취소</button><button class="al-ok">밴하기</button></div></div>`;
    document.body.appendChild(w);
    const ta = w.querySelector('.al-reason'); (ta as any)!.focus();
    const close = () => w.remove();
    (w.querySelector('.al-cancel') as any)!.onclick = close; w.onclick = (e: any) => { if (e.target === w) close(); };
    (w.querySelector('.al-ok') as any)!.onclick = () => { const r = (ta as any)!.value.trim(); if (!r) { w.querySelector('.al-ban-msg')!.textContent = '사유를 입력해야 밴할 수 있어요'; return; } close(); done(r); };
  },
  render(el: any, tab: any = 'log') {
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
    const set = (d: any) => { d = Math.max(1, Math.min(91, Math.round(d))); if (d === this.days && el._drawn) return; this.days = d; el._drawn = 1; this.draw(el); };
    const at = (x: any) => { const r = tr.getBoundingClientRect(); set(1 + (x - r.left) / r.width * 90); };
    tr.onpointerdown = (e: any) => { tr.setPointerCapture(e.pointerId); at(e.clientX); tr.onpointermove = (ev: any) => at(ev.clientX); };
    tr.onpointerup = tr.onpointercancel = () => { tr.onpointermove = null; };
    kb.onkeydown = (e: any) => { if (e.key === 'ArrowRight') set(this.days + 1); if (e.key === 'ArrowLeft') set(this.days - 1); };
    el.querySelector('.al-ref').onclick = (e: any) => { const b = e.currentTarget; b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin'); this.draw(el, 1); };
    this.draw(el, 1);
  },
  // 불러온 뒤 그린다. force: 서버에서 다시 불러오기 (새로고침 · 처음 · 기간 바꿈). 로그 탭은 새로고침 때만
  async draw(el: any, force: any) {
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
    if (tab === 'events') { B.innerHTML = this.coins() + this.couponList(); B.querySelectorAll('.al-cps button').forEach((x: any) => x.onclick = () => { this.cpSort = x.dataset.so; this.cpPage = 1; const y = scrollY; this.draw(el); scrollTo(0, y); }); B.querySelectorAll('.al-pager button').forEach((x: any) => x.onclick = () => { this.cpPage = +x.dataset.pg; const y = scrollY; this.draw(el); scrollTo(0, y); }); return; }
    if (tab === 'ban') { this.banView(B); return; }
    if (tab === 'access') { B.innerHTML = this.events(); this.fit30(B); return; }
    if (tab !== 'graph') { B.innerHTML = this.logBody(); el.querySelectorAll('.al-fold').forEach((f: any) => f.ontoggle = () => { (this.openBox ||= {})[f.dataset.k] = f.open; }); return; }
    const C = this.M('career'), F = this.M('fantasy'), T = this.T(), N = (v: any) => this.N(v);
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
    el.querySelectorAll('.al-hc-col').forEach((c: any) => c.onclick = () => { this.selH = +c.dataset.h; el.querySelectorAll('.al-hc-col').forEach((x: any) => x.classList.toggle('sel', x === c)); el.querySelector('.al-hd-box').innerHTML = this.hourDetail(this.hourData()[this.selH]); });
  },
};
$.Views['admin-log'] = (el: any) => AdminLog.render(el, 'log');
$.Views['admin-graph'] = (el: any) => AdminLog.render(el, 'graph');
$.Views['admin-events'] = (el: any) => AdminLog.render(el, 'events');
$.Views['admin-access'] = (el: any) => AdminLog.render(el, 'access');
$.Views['admin-ban'] = (el: any) => AdminLog.render(el, 'ban');
  return { AdminLog };
}

// ---------- js/draftui.js ----------
export function install2(): any {
// 밴픽 화면 (개편): 전용 전체 화면 · 픽 순서대로 채우는 칸(선수 이름) · 메타 등급 챔피언 목록 · 정보 카드 · 코치 노트 · 픽 연출 · 로딩 전환
//   진행 규칙(act · aiAct · drive · suggest)은 draft.js 그대로 쓰고, 화면만 바꾼다.
//   포지션은 고르지 않는다. 고를 때마다 Draft.assign이 그럴듯한 포지션에 배치하고, 최종 배치는 전술 화면(픽창 스왑)에서 바꾼다.
//   코치 노트는 S.notes에 쌓아 화면을 다시 그려도 남는다. 상대 포지션은 경기 시작 직전(로딩 화면)에 공개된다.
Object.assign($.Draft, {
  sort: 'meta',
  // ---------- 코치 노트 ----------
  nm(c: any) { return ($.Champions.byId[c] || {}).name || c; },
  J(w: any, a: any, b: any) { return $.Sim.josa(w, a, b).slice(String(w).length); },   // 조사만 (은/는 · 을/를 · 이/가 · 으로/로)
  pick1(S: any, key: any, arr: any) { return arr[Math.floor($.G.rand(S.id + ':' + key, 'nt') * arr.length) % arr.length]; },
  // 두 장 연속 차례 (블루 2·3픽 · 레드 1·2픽 등): 실제 대회처럼 두 챔피언을 같이 고르고 한 번에 확정한다
  pairAt(S: any, i: any = S.step) { const a: any = this.ORDER[i], b: any = this.ORDER[i + 1]; return !!(a && b && a[1] === 'pick' && b[1] === 'pick' && a[0] === b[0] && !(this.ORDER[i - 1] && this.ORDER[i - 1][0] === a[0] && this.ORDER[i - 1][1] === 'pick')); },
  pairTurn(S: any) { return false; },   // 직접 할 때는 연속 픽도 한 장씩 고르고 확정한다 (AI · 위임 코치의 연속 픽은 두 장을 같이 공개)
  sels: [],
  // 코치의 두 장 추천: 1순위를 고른 셈 치고 그다음 1순위
  pairSuggest(S: any, k: any) {
    const a: any = this.suggest(S, k, 4); if (!a.length) return null;
    const c1: any = a[0].c, S2: Dict = { ...S, step: S.step + 1, picks: { ...S.picks, [k]: [...S.picks[k], { c: c1, role: a[0].role || this.bestRole(S, k, c1) }] } };
    const b = this.suggest(S2, k, 3).filter((x: any) => x.c !== c1);
    return b.length ? { c1, c2: b[0].c, why1: a[0].why, why2: b[0].why, alt: [...a.slice(1, 3).map((x: any) => x.c), ...b.slice(1, 2).map((x: any) => x.c)].filter((c: any) => c !== b[0].c) } : null;
  },
  addNote(S: any, n: any) { (S.notes ||= []).push(n); if (S.notes.length > 30) S.notes.shift(); },
  opp(S: any) { return S.us === 'B' ? 'R' : 'B'; },
  // 이 팀 선수 중 이 챔피언을 가장 잘 다루는 사람
  bestWho(S: any, k: any, c: any) { let b: any = null; this.lineup(this.side(S, k)).forEach((p: any, i: any) => { if (!p) return; const m = this.mast(p, c); if (!b || m.m + (m.sig ? 5 : 0) > b.m + (b.sig ? 5 : 0)) b = { p, r: $.G.ROLES[i], ...m }; }); return b; },
  // 픽이 끝날 때마다 (우리 밴픽에서만) 코치가 한마디
  afterAct(S: any, k: any, kind: any, c: any) {
    if (!S.us || kind !== 'pick') return;
    const o = this.opp(S), r20 = this.coachR(S, S.us) / 20, nm = this.nm(c), when = `${k === S.us ? '우리' : '상대'} ${S.picks[k].length}픽`;
    if (k === o) {
      const who = this.bestWho(S, o, c), meta = this.M ? this.metaNow(c) : this.meta(c);
      let cand = this.roleGuess(S, o, c);
      if (cand.length > 1 && $.G.rand(S.id + c, 'gs') < (1 - r20) * .5) cand = [cand[1], cand[0], ...cand.slice(2)];   // 역량이 낮으면 추측이 틀리기도
      const R = (r: any) => $.G.ROLE_KO[r], pl = (r: any) => { const p = this.lineup(this.side(S, o))[$.G.ROLES.indexOf(r)]; return p ? p.name : R(r); };
      if (meta < .06 && who && who.m >= 10) this.addNote(S, { t: 'react', when, x: this.pick1(S, 'jk' + c, [
        `<b>${nm}</b>? 요즘 대회에서 거의 안 나오는 카드입니다. ${$.UI.esc(who.p.name)} 선수가 개인적으로 많이 연습한 챔피언이라 노림수로 보입니다.`,
        `예상 밖의 <b>${nm}</b>입니다. 메타 밖이지만 ${$.UI.esc(who.p.name)} 선수 숙련이 높아서 가볍게 볼 수는 없습니다.`]) });
      else if (cand.length >= 2) this.addNote(S, { t: 'guess', when, x: this.pick1(S, 'g2' + c, [
        `<b>${nm}</b>${this.J(nm, '은', '는')} 여러 자리에 갈 수 있습니다. <b>${$.UI.esc(pl(cand[0]))} ${R(cand[0])}</b> 쪽이 유력하지만 <b>${$.UI.esc(pl(cand[1]))} ${R(cand[1])}</b>일 수도 있습니다.`,
        `상대가 <b>${nm}</b>${this.J(nm, '으로', '로')} 포지션을 숨겼습니다. 제 생각엔 ${R(cand[0])}, 아니면 ${R(cand[1])}입니다. 다음 픽을 보면 확실해집니다.`]) });
      else if (cand.length === 1) this.addNote(S, { t: 'guess', when, x: this.pick1(S, 'g1' + c, [
        `<b>${nm}</b>${this.J(nm, '은', '는')} ${$.UI.esc(pl(cand[0]))} 선수의 ${R(cand[0])}${this.J(R(cand[0]), '으로', '로')} 보입니다.`,
        `${R(cand[0])} 자리가 정해졌네요. <b>${nm}</b>, ${$.UI.esc(pl(cand[0]))} 선수 차례입니다.`]) });
    } else {
      const meta = this.M ? this.metaNow(c) : this.meta(c), x = S.picks[k].find((y: any) => y.c === c), p = x && $.Player.find(x.pid)?.p, m = p ? this.mast(p, c) : { m: 0 };
      if (meta < .06) this.addNote(S, { t: 'react', when, x: m.m >= 10 ? `<b>${nm}</b>, 과감하네요. ${$.UI.esc(p.name)} 선수가 잘 다루는 챔피언이라 상대가 대비하기 어려울 겁니다.` : `<b>${nm}</b>${this.J(nm, '은', '는')} 연습이 덜 된 카드입니다. 지금이라도 다른 조합으로 받쳐 줘야 합니다.` });
    }
  },
  // 우리 차례가 시작될 때: 추천 (밴 · 픽) · 2차 밴 직전 경고
  turnNotes(S: any) {
    if (!S.us || S.done || S.noteStep === S.step) return; S.noteStep = S.step;
    const [k, kind] = this.ORDER[S.step], prev = this.ORDER[S.step - 1];
    if (S.step === 12) {   // 2차 밴: 상대 남은 포지션 선수의 주력 챔피언
      const o = this.opp(S), taken = this.taken(S), line = this.lineup(this.side(S, o));
      const tg = this.openRoles(S, o).map((r: any) => { const p = line[$.G.ROLES.indexOf(r)]; if (!p) return null; const e = $.Mastery.pool(p.id).filter((x: any) => !taken.has(x.c)).sort((a: any, b: any) => (b.m + (b.sig ? 4 : 0)) - (a.m + (a.sig ? 4 : 0)))[0]; return e ? { p, r, c: e.c, m: e.m } : null; }).filter(Boolean).sort((a: any, b: any) => b.m - a.m).slice(0, 2);
      if (tg.length) this.addNote(S, { t: 'warn', when: '2차 밴 대비', x: (() => { const rs = tg.map((t: any) => $.G.ROLE_KO[t.r]).join('·'), last = this.nm(tg[tg.length - 1].c); return `상대는 ${rs}${this.J(rs, '이', '가')} 남았습니다. ${tg.map((t: any) => `${$.UI.esc(t.p.name)} 선수의 <b>${this.nm(t.c)}</b>`).join(', ')}${this.J(last, '이', '가')} 아직 열려 있습니다.`; })(), chips: tg.map((t: any) => t.c) });
    }
    if (k === S.us && kind === 'pick' && prev && prev[0] === k && prev[1] === 'pick' && this.pairAt(S, S.step - 1)) {   // 연속 픽의 두 번째: 조합 마무리
      const last = (S.notes || []).slice().reverse().find((n: any) => n.pair), followed = last && S.picks[k].some((x: any) => x.c === last.pair[0]), want = followed && last.pair[1], taken = this.taken(S);
      const c2 = want && !taken.has(want) ? want : (this.suggest(S, k, 1)[0] || {}).c; if (!c2) return;
      const nm2 = this.nm(c2), alt = this.suggest(S, k, 3).map((x: any) => x.c).filter((c: any) => c !== c2).slice(0, 2);
      this.addNote(S, { t: 'rec', when: `우리 ${S.picks[k].length + 1}픽`, x: want && c2 === want ? `이어서 <b>${nm2}</b>${this.J(nm2, '으로', '로')} 조합을 마무리하죠.` : followed ? `생각했던 카드가 막혔습니다. 대신 <b>${nm2}</b>${this.J(nm2, '을', '를')} 권합니다.` : `두 번째 픽은 <b>${nm2}</b>${this.J(nm2, '이', '가')} 지금 고른 챔피언과 잘 어울립니다.`, chips: [c2, ...alt] });
      return;
    }
    if (k !== S.us || (prev && prev[0] === k && prev[1] === kind)) return;   // 연속 차례의 첫 번째에만
    if (kind === 'pick' && this.pairAt(S)) {
      const P = this.pairSuggest(S, k); if (!P) return;
      const n = S.picks[k].length + 1, a = this.nm(P.c1), b = this.nm(P.c2);
      this.addNote(S, { t: 'rec', when: `우리 ${n}·${n + 1}픽`, x: this.pick1(S, 'pp' + S.step, [
        `연속 픽입니다. 먼저 <b>${a}</b>, 이어서 <b>${b}</b>${this.J(b, '을', '를')} 가져오는 조합을 권합니다. ${$.UI.esc(P.why1[0] || '')}${P.why2[0] ? ', ' + $.UI.esc(P.why2[0]) : ''}.`,
        `연속 픽입니다. <b>${a}</b>${this.J(a, '과', '와')} <b>${b}</b>${this.J(b, '을', '를')} 함께 묶는 그림이 좋아 보입니다. ${$.UI.esc(P.why1[0] || '')}.`]),
        pair: [P.c1, P.c2], chips: P.alt });
      return;
    }
    const sug = this.suggest(S, k, 3); if (!sug.length) return;
    const n = kind === 'ban' ? S.bans[k].length + 1 : S.picks[k].length + 1;
    const f = this.nm(sug[0].c), eul = this.J(f, '을', '를'), ga = this.J(f, '이', '가');
    this.addNote(S, { t: 'rec', when: `우리 ${n}${kind === 'ban' ? '밴' : '픽'}`, x: kind === 'ban'
      ? this.pick1(S, 'rb' + S.step, [`이번 밴은 <b>${f}</b>부터 보겠습니다. ${$.UI.esc(sug[0].why.join(' · '))}.`, `<b>${f}</b>${eul} 지우는 게 좋겠습니다. ${$.UI.esc(sug[0].why.join(' · '))}.`])
      : this.pick1(S, 'rp' + S.step, [`<b>${f}</b>${eul} 권합니다. ${$.UI.esc(sug[0].why.join(' · '))}.`, `지금은 <b>${f}</b>${ga} 가장 좋아 보입니다. ${$.UI.esc(sug[0].why.join(' · '))}.`]),
      chips: sug.map((x: any) => x.c) });
  },
  noteHtml(S: any) {
    const L: Dict = { guess: '추측', rec: '추천', react: '반응', warn: '주의' };
    const ns = (S.notes || []).slice().reverse(), taken = this.taken(S);
    return ns.length ? ns.map((n: any) => `<div class="dn-note"><div class="dn-k ${n.t}"><i>${L[n.t]}</i><small>${$.UI.esc(n.when || '')}</small></div><p>${n.x}</p>${n.pair ? `<button class="dn-pair ${n.pair.some((c: any) => taken.has(c)) ? 'off' : ''}" data-pair="${n.pair.join(',')}">${n.pair.map((c: any) => $.SoloQ.ic(c) + $.UI.esc(this.nm(c))).join('<i>+</i>')}<em>${S.picks[S.us] && this.ourTurn(S) ? '첫 장 고르기' : '추천 조합'}</em></button>` : ''}${n.chips ? `<div class="dn-chips">${n.chips.map((c: any) => $.Champions.byId[c] ? `<button class="dn-chip ${taken.has(c) ? 'off' : ''}" data-c="${c}">${$.SoloQ.ic(c)}${$.UI.esc(this.nm(c))}</button>` : '').join('')}</div>` : ''}</div>`).join('')
      : '<p class="dn-empty">밴픽이 시작되면 코치가 상대 의도와 추천을 여기에 적습니다.</p>';
  },

  // ---------- 칸 · 밴 ----------
  slot(S: any, k: any, i: any) {
    const t = this.side(S, k), x = S.picks[k][i], p = this.lineup(t)[i];
    const st = this.ORDER[S.step], len = S.picks[k].length, pair = !S.done && this.pairAt(S);
    const cur = !S.done && st[0] === k && st[1] === 'pick' && (len === i || (pair && len + 1 === i));
    const hover = cur && k === S.us && this.ourTurn(S) ? (pair ? this.sels[i - len] : this.sel) || null : null, c = x ? x.c : hover, ch = c && $.Champions.byId[c];
    const who = x && $.Player.find(x.pid)?.p, ms = x && who ? this.mast(who, x.c) : null;
    return `<div class="d2-slot ${cur ? 'cur' : ''} ${x ? '' : 'empty'} ${hover ? 'hover' : ''}">${ch ? `<div class="d2-art" style="background-image:url('${new URL(ch.splash, location.href).href}')"></div>` : ''}
      ${x && k === S.us && ms ? `<span class="d2-m ${ms.sig ? 'sig' : ''}" title="${$.UI.esc(who.name)} 숙련">${ms.sig ? 'SIG' : '숙련 ' + ms.m}</span>` : ''}
      <div class="d2-in"><span class="d2-pl">${p ? $.UI.esc(p.name) : '공석'}</span><b class="d2-ch">${ch ? $.UI.esc(ch.name) : cur ? '고르는 중…' : '대기'}</b></div></div>`;
  },
  banRow(S: any, k: any) {
    const cur = !S.done && this.ORDER[S.step][0] === k && this.ORDER[S.step][1] === 'ban';
    return Array.from({ length: 5 }, (_: any, i: any) => { const c = S.bans[k][i], hv = cur && i === S.bans[k].length && k === S.us && this.sel, id = c || (hv ? this.sel : null);
      return `<div class="d2-ban ${c ? 'x' : ''} ${cur && i === S.bans[k].length ? 'cur' : ''} ${i === 2 ? 'gap' : ''}">${id ? $.SoloQ.ic(id) : ''}</div>`; }).join('');
  },

  // ---------- 정보 카드 ----------
  card(S: any) {
    const c = this.sel || (S.us && this.ORDER[S.step] && this.ORDER[S.step][0] === S.us ? (this.suggest(S, S.us, 1)[0] || {}).c : null);
    const ch = c && $.Champions.byId[c];
    if (!ch) return '<div class="d2-card empty"><p>챔피언을 누르면 메타 · 숙련 정보가 여기에 나옵니다.</p></div>';
    const pr = this.M ? this.metaNow(c) : this.meta(c), wr = typeof $.Stats !== 'undefined' ? $.Stats.wr(c) : .5, tr = this.tier(c), o = this.opp(S);
    const roles = Object.entries(this.share(c)).filter(([, v]: any) => v >= .15).sort((a: any, b: any) => b[1] - a[1]).map(([r]: any) => $.G.ROLE_KO[r]).join(' · ') || '-';
    const list = (k: any) => this.lineup(this.side(S, k)).map((p: any, i: any) => p ? { p, r: $.G.ROLES[i], ...this.mast(p, c) } : null).filter(Boolean).sort((a: any, b: any) => b.m + (b.sig ? 5 : 0) - a.m - (a.sig ? 5 : 0));
    const row = (x: any, th: any, x3?: any) => `<div class="d2-who ${th ? 'th' : ''} ${x3 ? 'x3' : ''}"><span class="d2-ps">${$.G.ROLE_KO[x.r]}</span><span>${$.UI.esc(x.p.name)}<div class="d2-mb"><i style="width:${x.m * 5}%"></i></div></span><b class="${x.sig ? 'sig' : ''}">${x.sig ? 'SIG ' : ''}${x.m}</b></div>`;
    const mine = this.ourTurn(S), kind = this.ORDER[S.step] ? this.ORDER[S.step][1] : 'pick', avail = !this.taken(S).has(c), pair = this.pairTurn(S), ok2 = pair && this.sels.length === 2 && !this.sels.some((x: any) => this.taken(S).has(x));
    return `<div class="d2-card">
      <div class="d2-cart" style="background-image:url('${new URL(ch.splash, location.href).href}')"><div><b>${$.UI.esc(ch.name)}</b><em>${tr !== 'C' ? tr + '급 메타' : '비주류'} · 프로 승률 ${Math.round(wr * 100)}%</em></div></div>
      <div class="d2-col"><h5>메타 · 이번 패치</h5>
        <div class="d2-rate">밴픽률<div class="d2-bb"><i style="width:${Math.round(pr * 100)}%"></i></div><b>${Math.round(pr * 100)}%</b></div>
        <div class="d2-rate">승률<div class="d2-bb wr"><i style="width:${Math.round(wr * 100)}%"></i></div><b>${Math.round(wr * 100)}%</b></div>
        <h5>갈 수 있는 포지션</h5><div class="d2-roles">${roles}</div></div>
      <div class="d2-col"><h5>우리 팀 — 누가 할 수 있나</h5>${S.us ? list(S.us).slice(0, 3).map((x: any, i: any) => row(x, 0, i === 2)).join('') : ''}
        <h5>상대 — 위협</h5>${S.us ? list(o).slice(0, 2).map((x: any) => row(x, 1)).join('') : ''}</div>
      <div class="d2-go">${pair ? `<div class="d2-two">${[0, 1].map((j: any) => this.sels[j] ? `<span>${$.SoloQ.ic(this.sels[j])}</span>` : '<span class="e">?</span>').join('')}</div><button class="btn-primary dr-lockin" ${ok2 ? '' : 'disabled'}>두 장 확정</button><small>${this.sels.length < 2 ? `챔피언 두 개를 고르세요 (${this.sels.length}/2)` : '다시 누르면 빠집니다'}</small>` : `<button class="btn-primary dr-lockin" ${mine && this.sel && avail ? '' : 'disabled'}>${kind === 'ban' ? '밴 확정' : '픽 확정'}</button><small>${mine ? (this.sel ? (avail ? '확정하면 되돌릴 수 없습니다' : '이미 나온 챔피언입니다') : '추천 챔피언입니다. 목록에서 고르세요') : S.mode === 'delegate' && S.us ? '코치에게 맡긴 상태입니다' : '상대 차례입니다'}</small>`}</div></div>`;
  },

  // ---------- 보드 ----------
  board(el: any, S: any) {
    const B = this.side(S, 'B'), R = this.side(S, 'R'), step = this.ORDER[Math.min(S.step, this.ORDER.length - 1)], mine = this.ourTurn(S);
    const keep = (el.querySelector('.d2-grid') || {}).scrollTop || 0, feedKeep = (el.querySelector('.d2-feed') || {}).scrollTop || 0;
    const actK = step[0], actT = this.side(S, actK), sc = $.Season.seriesScore(S.series), us = S.us, o = us ? this.opp(S) : 'R', ct = this.coach(this.side(S, us || 'B'));
    this.turnNotes(S);
    const left = (k: any) => `<section class="d2-team ${k === 'B' ? 'b' : 'r'}"><h4>${k === 'B' ? `<span>${$.UI.esc(B.short)} · 블루</span>` : `<span>레드 · ${$.UI.esc(R.short)}</span>`}</h4>${[0, 1, 2, 3, 4].map((i: any) => this.slot(S, k, i)).join('')}
      <p class="d2-hint">${k === us ? '포지션은 밴픽이 끝난 뒤 전술 화면에서 바꿀 수 있습니다.' : us ? '상대 포지션은 경기 시작 직전에 공개됩니다. 지금은 픽 순서대로 놓여 있습니다.' : ''}</p></section>`;
    el.innerHTML = `
      <div class="d2 dr-board">
        <header class="d2-top">
          <div class="d2-tm">${$.G.team(B, 'lg')}<b>${$.UI.esc(B.name)}</b><small>블루${us === 'B' ? ' · 우리' : ''}</small>${S.series.bo > 1 ? `<span class="d2-sc">${sc[B.id] || 0}</span>` : ''}</div>
          <div class="d2-mid">
            <div class="d2-ev">${S.series.bo > 1 ? $.UI.esc($.Season.tag(S.series, S.game)) : '단판'}${S.fearless.length ? ' · 피어리스' : ''}${S.official ? '' : S.scrim ? ' · 스크림' : ' · 연습'}</div>
            <div class="d2-ph"><span>${this.PHASE(S.step)}</span><b class="${actK === 'B' ? 'b' : 'r'}">${$.UI.esc(actT.short)} ${step[1] === 'ban' ? '밴' : '픽'}${S.mode === 'delegate' && actK === us ? ' · 코치' : ''}</b><em class="dr-timer ${mine && this.timerOn ? '' : 'off'}">${mine && this.timerOn ? this.left : mine ? '시간 제한 없음' : ''}</em></div>
            <div class="d2-steps">${this.ORDER.map(([k, kind]: any, i: any) => `<i class="${i < S.step ? k.toLowerCase() : i === S.step ? 'now' : ''} ${kind}"></i>`).join('')}</div>
          </div>
          <div class="d2-tm r">${S.series.bo > 1 ? `<span class="d2-sc">${sc[R.id] || 0}</span>` : ''}<small>${us === 'R' ? '우리 · ' : ''}레드</small><b>${$.UI.esc(R.name)}</b>${$.G.team(R, 'lg')}</div>
          ${$.MatchLock.on() ? '' : '<button class="d2-exit" title="밴픽 화면 닫기">✕</button>'}
        </header>
        <div class="d2-bans"><div class="d2-bside">${this.banRow(S, 'B')}</div><div class="d2-lock">${S.fearless.length ? `<b>${S.fearless.length}</b>피어리스로 잠김` : ''}</div><div class="d2-bside r">${this.banRow(S, 'R')}</div></div>
        <main class="d2-main">
          ${left('B')}
          <section class="d2-pool">
            <div class="d2-bar">
              <div class="d2-tabs">${['ALL', ...$.G.ROLES].map((r: any) => `<button class="${this.roleF === r ? 'on' : ''}" data-r="${r}">${r === 'ALL' ? '전체' : $.G.pos(r) + $.G.ROLE_KO[r]}</button>`).join('')}</div>
              <input class="d2-q" type="search" placeholder="챔피언 검색" value="${$.UI.esc(this.q)}">
              <select class="d2-sort">${[['meta', '메타 등급'], ['us', '우리 숙련도'], ['opp', '상대 숙련도'], ['name', '이름']].map(([v, l]: any) => `<option value="${v}" ${this.sort === v ? 'selected' : ''}>정렬: ${l}</option>`).join('')}</select>
            </div>
            <div class="d2-legend"><span><i class="d2-t S">S</i> 메타 등급</span><span><i class="d2-s">SIG</i> 우리 시그니처</span><span><i class="d2-o"></i> 상대가 잘함</span><span>어두운 칸 = 밴 · 픽 · 피어리스</span></div>
            <div class="d2-grid"></div>
            ${this.card(S)}
          </section>
          ${left('R')}
          <aside class="d2-coach">
            <div class="d2-ch-h">${ct.p ? $.G.face(ct.p, 'pl-ph') : '<div class="pl-ph pl-ph-empty">?</div>'}<div><b>${$.UI.esc(ct.name)} 코치의 노트</b><small>밴픽 ${ct.r}/20 · ${this.grade(ct.r)}</small></div></div>
            ${S.mode === 'delegate' && us ? `<div class="d2-dg">위임 중 · ${$.UI.esc(ct.name)} 코치가 우리 차례를 고르고 전술도 추천대로 채워 둡니다.</div>` : ''}
            <div class="d2-feed">${this.noteHtml(S)}</div>
            <div class="d2-ft">
              <div class="d2-tools">밴픽 타이머<div class="seg d2-tseg">${this.TIMES.map((v: any) => `<button class="${(this.timerOn ? this.TIME : 0) === v ? 'on' : ''}" data-v="${v}">${v ? v + '초' : '없음'}</button>`).join('')}</div></div>
              <div class="d2-dgb">${S.mode === 'direct' ? `<button class="pri dr-deleg">${$.UI.esc(ct.name)} 코치에게 맡기기</button>` : us ? '<button class="pri dr-take">직접 하기</button>' : ''}${S.official || S.scrim ? '<button class="dr-result">결과만 보기</button>' : '<button class="dr-quit">밴픽 그만두기</button>'}</div>
              <p>${S.mode === 'delegate' && us ? '언제든 직접 하기로 돌아올 수 있습니다.' : '추천 칩을 누르면 그 챔피언을 고릅니다. 코치의 밴픽 역량이 낮을수록 추측이 틀릴 때가 많습니다.'}</p>
            </div>
          </aside>
        </main>
      </div>`;
    if (this._intro) this.overlay(this.introHtml(S), 2600); else if (this._reveal) this.overlay(this.revealHtml(S), this._reveal.length > 1 ? 2400 : 1900);
    this._reveal = null; this._intro = null;
    this.drawGrid(S); $.$('.d2-grid', el).scrollTop = keep; $.$('.d2-feed', el).scrollTop = feedKeep;
    $.$('.d2-tabs', el).onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; this.roleF = b.dataset.r; this.reboard(el, S); };
    $.$('.d2-q', el).oninput = (e: any) => { this.q = e.target.value; this.drawGrid(S); };
    $.$('.d2-sort', el).onchange = (e: any) => { this.sort = e.target.value; this.drawGrid(S); };
    const choose = (c: any) => { if (this.pairTurn(S)) { const i = this.sels.indexOf((c as any)); if (i >= 0) this.sels.splice(i, 1); else { this.sels.push((c as any)); if (this.sels.length > 2) this.sels.shift(); } } this.sel = c; this.reboard(el, S); };
    $.$('.d2-grid', el).onclick = (e: any) => { const b = e.target.closest('[data-c]'); if (!b || b.classList.contains('off')) return; choose(b.dataset.c); };   // 상대 차례에도 눌러서 정보를 볼 수 있다 (확정은 우리 차례만)
    $.$('.d2-feed', el).onclick = (e: any) => { const pb = e.target.closest('[data-pair]'); if (pb && mine) { const c = pb.dataset.pair.split(',').find((x: any) => !this.taken(S).has(x)); if (c) { this.sel = c; return this.reboard(el, S); } return; }
      const b = e.target.closest('[data-c]'); if (!b || b.classList.contains('off')) return; choose(b.dataset.c); };
    const lk = $.$('.dr-lockin', el); if (lk) lk.onclick = () => {
      if (this.pairTurn(S)) { const [a, b] = this.sels; if (!a || !b || this.taken(S).has(a) || this.taken(S).has(b)) return; this.act(S, a); this.act(S, b); return this.next(el, S); }
      if (!mine || !this.sel || this.taken(S).has(this.sel)) return; this.act(S, this.sel); this.next(el, S); };
    $.$('.d2-tseg', el).onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; const nx = +b.dataset.v; this.timerOn = nx > 0; if (nx) this.TIME = nx; try { localStorage.setItem('lm27.drtime', String(nx)); } catch (x: any) {} this.left = this.TIME; this.board(el, S); };
    const dg = $.$('.dr-deleg', el); if (dg) dg.onclick = () => { S.mode = 'delegate'; this.next(el, S); };
    const tk = $.$('.dr-take', el); if (tk) tk.onclick = () => { clearTimeout(this._ai); S.mode = 'direct'; S.mode0 = 'direct'; this.left = this.TIME; this.next(el, S); };
    const rs = $.$('.dr-result', el); if (rs) rs.onclick = () => {
      if (S.scrim) { if (!confirm('남은 판을 코치가 치르고 결과만 볼까요?')) return; clearInterval(this._tick); clearTimeout(this._ai); const sc2 = $.Scrim.find(S.scrim); $.Scrim.autoPlayAsync(sc2, S.series).then((r: any) => { $.Scrim.finish(S.scrim, r);  $.UI.toast(`스크림 ${sc2.result}`, 3500); $.Router.go('training-scrims'); }); return; }
      const m = $.Schedule.all.find((x: any) => x.id === S.series.key); if (!m || !confirm('남은 세트를 코치가 치르고 결과만 볼까요?')) return;
      clearInterval(this._tick); clearTimeout(this._ai);
      const my = $.Roster.team(); $.Season.delegateAsync(m).then((s2: any) => { const sc2 = $.Season.seriesScore(s2), op = $.Schedule.opponent(m, my.id);
      $.UI.toast(`${my.short} ${sc2[my.id] || 0} : ${sc2[op.id] || 0} ${op.short} — 코치가 치른 결과입니다`, 4000); $.Router.go('match-history'); });
    };
    const qt = $.$('.dr-quit', el); if (qt) qt.onclick = () => { if (!confirm('진행 중인 밴픽을 그만둘까요?')) return; clearInterval(this._tick); clearTimeout(this._ai); $.App.state.draft = null; $.Router.go('portal-overview'); };
    const ex = $.$('.d2-exit', el); if (ex) ex.onclick = () => { clearInterval(this._tick); clearTimeout(this._ai); $.Router.go(S.scrim ? 'training-scrims' : 'portal-overview'); };
    this.drive(el, S);
  },
  fit() {},
  // 로딩 전환 · 픽 연출: 보드를 다시 그려도 끊기지 않게 body에 따로 띄운다
  overlay(html: any, ms: any) {
    const d = document.createElement('div'); d.className = 'd2-ov'; d.innerHTML = html; document.body.appendChild(d);
    setTimeout(() => d.remove(), ms + 100);
    const gone = () => { if (!document.querySelector('.d2')) d.remove(); }; setTimeout(gone, 300);
  },
  // 픽 연출 · 로딩 전환이 떠 있는 동안 AI가 기다린다
  hold(ms: any) { this._holdUntil = Math.max(this._holdUntil || 0, Date.now() + ms); },
  drawGrid(S: any) {
    const q = this.q.trim().toLowerCase(), taken = this.taken(S), us = S.us || 'B', o = us === 'B' ? 'R' : 'B';
    const lu = this.lineup(this.side(S, us)), lo = this.lineup(this.side(S, o)), TO: Dict = { S: 0, A: 1, B: 2, C: 3 };
    const best = (line: any, c: any) => line.reduce((b: any, p: any) => { if (!p) return b; const m = this.mast(p, c); return m.m + (m.sig ? 5 : 0) > b.m + (b.sig ? 5 : 0) ? m : b; }, { m: 0, sig: false });
    const rows = $.Champions.list.filter((c: any) => (this.roleF === 'ALL' || (this.M ? this.fitsR(c.id, this.roleF) : (c.positions || []).includes(this.roleF))) && (!q || c.name.toLowerCase().includes(q) || c.nameEn.toLowerCase().includes(q)))
      .map((c: any) => ({ c, t: this.tier(c.id), u: best(lu, c.id), o: best(lo, c.id), off: taken.has(c.id) }));
    const by: any = ({ meta: (a: any, b: any) => TO[a.t] - TO[b.t] || (this.M ? this.metaNow(b.c.id) - this.metaNow(a.c.id) : 0), us: (a: any, b: any) => b.u.m + (b.u.sig ? 5 : 0) - a.u.m - (a.u.sig ? 5 : 0), opp: (a: any, b: any) => b.o.m + (b.o.sig ? 5 : 0) - a.o.m - (a.o.sig ? 5 : 0), name: () => 0 } as Dict)[this.sort] || (() => 0);
    rows.sort((a: any, b: any) => (a.off - b.off) || by(a, b) || a.c.name.localeCompare(b.c.name, 'ko'));
    $.$('.d2-grid', this.el).innerHTML = rows.map((x: any) => `<button class="d2-c ${x.off ? 'off' : ''} ${(this.pairTurn(S) ? this.sels.includes((x.c.id as any)) : this.sel === x.c.id) ? 'sel' : ''}" data-c="${x.c.id}" title="${$.UI.esc(x.c.name)} · ${x.t}등급${x.u.m ? ` · 우리 최고 숙련 ${x.u.m}` : ''}${x.o.m ? ` · 상대 최고 숙련 ${x.o.m}` : ''}">
      <img src="${x.c.icon}" alt="" loading="lazy">${x.t !== 'C' ? `<i class="d2-t ${x.t}">${x.t}</i>` : ''}${S.us && x.u.sig ? '<i class="d2-s">SIG</i>' : ''}${S.us && (x.o.sig || x.o.m >= 14) ? '<i class="d2-o"></i>' : ''}<span>${$.UI.esc(x.c.name)}</span></button>`).join('');
  },

  // ---------- 픽 연출 ----------
  revealHtml(S: any) {
    const L = this._reveal, two = L.length > 1;
    return `<div class="d2-reveal ${two ? 'two' : ''}">${L.map(({ c, k, n }: any) => { const ch = $.Champions.byId[c]; if (!ch) return '';
      const pr = Math.round((this.M ? this.metaNow(c) : this.meta(c)) * 100), wr = Math.round((typeof $.Stats !== 'undefined' ? $.Stats.wr(c) : .5) * 100), t = this.side(S, k);
      return `<div class="d2-rv ${k === 'B' ? 'b' : 'r'}" style="background-image:url('${new URL(ch.splash, location.href).href}')"><div class="d2-rvt"><small>${$.UI.esc(t.short)} ${n}픽</small><b>${$.UI.esc(ch.name)}</b>
      <div class="d2-rr">밴픽률<div class="d2-rbb"><i style="--w:${pr}%"></i></div><span>${pr}%</span></div>
      <div class="d2-rr">프로 승률<div class="d2-rbb wr"><i style="--w:${wr}%"></i></div><span>${wr}%</span></div></div></div>`; }).join('')}</div>`;
  },
  // ---------- 밴픽 완료 → 전술 회의 ----------
  doneHtml(S: any) {
    const row = (k: any) => { const t = this.side(S, k), mine = k === S.us, L = mine ? S.picks[k].slice().sort((a: any, b: any) => $.G.ROLES.indexOf(a.role) - $.G.ROLES.indexOf(b.role)) : S.picks[k];
      return `<div class="d2-dn-row ${k === 'B' ? 'b' : 'r'}"><div class="d2-dn-tm">${$.G.team(t, 'lg')}<b>${$.UI.esc(t.name)}</b><small>${k === 'B' ? '블루' : '레드'}${mine ? ' · 우리' : ''}</small></div>
        <div class="d2-dn-cards">${L.map((x: any, i: any) => { const ch = $.Champions.byId[x.c] || {}, p = mine && $.Player.find(x.pid)?.p;
          return `<div class="d2-dn-c" style="background-image:url('${new URL(ch.splash || '', location.href).href}');animation-delay:${(k === 'B' ? 0 : .35) + i * .08}s"><span>${mine ? $.G.pos(x.role) + $.UI.esc(p ? p.name : '') : '포지션 비공개'}</span><b>${$.UI.esc(ch.name || x.c)}</b></div>`; }).join('')}</div></div>`; };
    return `<div class="d2-done"><div class="d2-dn-h"><small>${S.series.bo > 1 ? $.UI.esc($.Season.tag(S.series, S.game)) : '단판'}</small><b>밴픽 완료</b></div>${row('B')}${row('R')}<div class="d2-dn-f">전술 회의로 넘어갑니다…</div></div>`;
  },
  // ---------- 로딩 전환 (세트 시작) ----------
  introHtml(S: any) {
    const B: any = this.side(S, 'B'), R: any = this.side(S, 'R'), sc = $.Season.seriesScore(S.series);
    const m = S.official && $.Schedule.all.find((x: any) => x.id === S.series.key), ev = m ? $.Schedule.eventOf(m) : null;
    return `<div class="d2-intro"><div class="d2-vs">
      <div class="d2-vsd">${$.G.team(B, 'xl')}<b>${$.UI.esc(B.name)}</b><small>블루 진영</small></div>
      <div class="d2-vsc"><small>${ev ? $.UI.esc(ev.label) : S.scrim ? '스크림' : '연습 밴픽'}</small>${S.series.bo > 1 ? `<b>${sc[B.id] || 0} : ${sc[R.id] || 0}</b><em>${$.UI.esc($.Season.tag(S.series, S.game))}</em>` : '<b>VS</b><em>단판</em>'}</div>
      <div class="d2-vsd r">${$.G.team(R, 'xl')}<b>${$.UI.esc(R.name)}</b><small>레드 진영</small></div>
    </div><div class="d2-lt">밴픽 준비 중…</div><div class="d2-lbar"><i></i></div></div>`;
  },
} as Dict);

// act를 감싸 픽 연출 · 코치 반응을 붙인다 (AI끼리 치르는 경기는 그대로)
(() => {
  const act0 = $.Draft.act;
  $.Draft.act = function (S: any, c: any, role: any) {
    const st = this.ORDER[S.step]; act0.call(this, S, c, role);
    if (!S.us || !st || S !== this.st()) return;   // 화면에 띄운 밴픽만 (결과만 보기 · AI 경기는 그대로)
    this.sels = [];
    if (st[1] === 'pick') { (this._reveal ||= []).push({ c, k: st[0], n: S.picks[st[0]].length }); this.hold(this._reveal.length > 1 ? 2400 : 1900); }
    try { this.afterAct(S, st[0], st[1], c); } catch (e: any) { console.warn(e); }
  };
  // AI(상대 · 위임한 우리 코치)의 두 장 연속 픽도 한 번에 공개한다
  const ai0 = $.Draft.aiAct;
  $.Draft.aiAct = function (S: any) {
    const first = S.us && S === this.st() && this.pairAt(S);
    ai0.call(this, S);
    if (first && !S.done && !this.ourTurn(S)) ai0.call(this, S);
  };
  // 연출이 떠 있는 동안 AI가 기다리도록 drive의 상대 차례 예약을 늦춘다
  const drive0 = $.Draft.drive;
  $.Draft.drive = function (el: any, S: any) {
    const wait = (this._holdUntil || 0) - Date.now();
    if (wait > 0 && !this._noDrive && !S.done) { clearInterval(this._tick); clearTimeout(this._ai); this._ai = setTimeout(() => { if (this.st() === S && document.body.contains(el)) drive0.call(this, el, S); }, wait); return; }
    drive0.call(this, el, S);
  };
  // 밴픽 화면에 들어올 때 (세트 첫 화면) 로딩 전환을 띄운다
  const render0 = $.Draft.render;
  $.Draft.render = async function (el: any) {
    const S0 = this.st();
    if (S0 && S0.phase === 'draft' && S0.us && S0.step === 0 && S0.intro !== S0.id) { S0.intro = S0.id; this._intro = true; this.hold(2600); }
    return render0.call(this, el);
  };
  // 밴픽이 끝나면 (전술 화면으로 넘어가기 전) 마지막 픽 연출이 끝날 때까지 기다린다
  // 밴픽이 끝나면: 마지막 픽 연출 → 밴픽 완료 화면(양 팀 조합) → 전술 화면
  const next0 = $.Draft.next;
  $.Draft.next = function (el: any, S: any) {
    if (!S.done || !S.us || S.doneShown) return next0.call(this, el, S);
    S.doneShown = true;
    const go = () => { if (this.st() !== S || !document.body.contains(el)) return; this.overlay(this.doneHtml(S), 3000); setTimeout(() => { if (this.st() === S && document.body.contains(el)) next0.call(this, el, S); }, 900); };
    const wait = (this._holdUntil || 0) - Date.now();
    this.board(el, S);
    if (wait > 0) setTimeout(go, wait); else go();
  };
})();
}

// ---------- js/tacticsui.js ----------
export function install3() {
// 전술 화면 (개편): 핵심 세 가지만 고르고, 자세한 지시는 '세부 설정'에 접어 둔다.
//   1) 승리 공식 — 카드 하나가 팀 지시 6가지(교전 · 오브젝트 · 운영 구도 · 공략 라인 · 한타 목표 · 시야)와 포지션별 지시를 한 번에 채운다
//   2) 핵심 선수 — 그 선수 라인을 공략 라인으로 (정글이 그쪽부터 간다)
//   3) 공격성 — 신중 · 보통 · 적극
//   경기 엔진은 예전과 같은 T.team · T.ins · T.roles를 읽는다. 세부 설정을 직접 고치면 T.plan.custom = true (승리 공식을 다시 고르면 초기화)
Object.assign($.Draft, {
  WIN: {
    early: { n: '초반 굴리기', d: '15분 안에 라인과 정글에서 격차를 벌린다. 다이브와 갱킹이 잦다.', team: 'early', ins: { obj: 'top', setup: '14', target: 'carry', vision: 'deep' }, roles: { TOP: 'press', JGL: 'gank', MID: 'roam', BOT: 'press', SUP: 'roam' }, fit: (c: any) => c.early * 1.25 },
    drag: { n: '드래곤 한타', d: '드래곤마다 다섯이 모여 한타를 연다. 앞라인부터 무너뜨린다.', team: 'fight', ins: { obj: 'drag', setup: 'five', target: 'front', vision: 'norm' }, roles: { TOP: 'skirm', JGL: 'obj', MID: 'join', BOT: 'join', SUP: 'vision' }, fit: (c: any) => (c.fight * .6 + c.engage * .5) * 1.15 },
    pick: { n: '끊어 먹기', d: '깊은 시야로 혼자 다니는 적을 잡아 굴린다. 상대 딜러를 노린다.', team: 'snow', ins: { obj: 'drag', setup: '14', target: 'carry', vision: 'deep' }, roles: { TOP: 'skirm', JGL: 'gank', MID: 'roam', BOT: 'join', SUP: 'roam' }, fit: (c: any) => (c.early * .55 + c.pick * .55) * 1.1 },
    split: { n: '스플릿 운영', d: '탑이 사이드를 흔들고, 나머지는 반대편 오브젝트를 노린다.', team: 'bal', ins: { obj: 'top', setup: '131', target: 'front', vision: 'norm' }, roles: { TOP: 'split', JGL: 'obj', MID: 'join', BOT: 'safe', SUP: 'vision' }, fit: (c: any, ts: any) => (ts ? ts.split : .3) * 1.05 + c.late * .15 },
    late: { n: '버티고 후반', d: '라인을 지키며 성장해 3코어 이후 한타로 이긴다. 우리 딜러를 지킨다.', team: 'late', ins: { obj: 'bal', setup: 'five', target: 'peel', vision: 'home' }, roles: { TOP: 'hold', JGL: 'farm', MID: 'farm', BOT: 'safe', SUP: 'protect' }, fit: (c: any) => c.late * 1.2 - c.early * .35 + .15 },
  },
  AGGR: [['safe', '신중', '유리할 때만 싸운다'], ['norm', '보통', '상황을 보고 싸운다'], ['aggr', '적극', '조금 불리해도 먼저 건다']],
  LANE: { TOP: 'top', MID: 'mid', BOT: 'bot', SUP: 'bot', JGL: 'none' },
  winFits(S: any, k: any) {
    const c = $.Style.comp(S.picks[k].map((x: any) => x.c)), top = S.picks[k].find((x: any) => x.role === 'TOP'), ts = top ? $.Style.of(top.c) : null;
    return Object.fromEntries(Object.entries(this.WIN).map(([id, w]: any) => [id, this.pct(w.fit(c, ts))]));
  },
  // 핵심 3가지 → 엔진이 읽는 전술
  applyPlan(S: any, k: any, P: any) {
    const W = (this.WIN as Dict)[P.win] || this.WIN.drag, ins: Dict = { ...W.ins, aggr: P.aggr || 'norm', focus: 'none' }, roles: Dict = { ...W.roles };
    const r = P.key && (S.picks[k].find((x: any) => x.pid === P.key) || {}).role;
    if (r === 'JGL') roles.JGL = P.win === 'late' ? 'farm' : P.win === 'early' || P.win === 'pick' ? 'invade' : 'obj';
    else if (r) { ins.focus = (this.LANE as Dict)[r]; if (r !== 'SUP' && P.win === 'early') roles[r] = 'press'; if (r === 'BOT' && P.win !== 'early') roles.SUP = 'protect'; }
    return { team: W.team, ins, roles, plan: { ...P, custom: false } };
  },
  // 코치 추천: 적합도 1위 승리 공식 (역량이 낮으면 가끔 2위) · 숙련이 가장 높은 선수 · 조합에 맞는 공격성
  recPlan(S: any, k: any) {
    const f = Object.entries(this.winFits(S, k)).sort((a: any, b: any) => b[1] - a[1]), r20 = this.coachR(S, k) / 20;
    const win = ($.G.rand(S.id + 'win' + k, 'tac') < (1 - r20) * .5 && f[1] ? f[1] : f[0])![0];
    const pl = this.plan(S, k), c = $.Style.comp(S.picks[k].map((x: any) => x.c));
    let key: any = null;
    if (pl && pl.focus) { const r = ({ top: 'TOP', mid: 'MID', bot: 'BOT' } as Dict)[pl.focus], x = S.picks[k].find((y: any) => y.role === r); key = x && x.pid; }   // 라커룸에서 정한 공략 라인
    if (!key) key = (S.picks[k].filter((x: any) => x.pid && x.role !== 'SUP').map((x: any) => { const p = $.Player.find(x.pid)?.p, m = this.mast(p, x.c); return { pid: x.pid, v: m.m + (m.sig ? 5 : 0) + (p ? (p.ovr || 70) / 10 : 0) }; }).sort((a: any, b: any) => b.v - a.v)[0] || {}).pid || null;
    const aggr = c.early > .55 ? 'aggr' : c.late > .55 && c.early < .45 ? 'safe' : 'norm';
    return { win, key, aggr };
  },
  tacLine(S: any, k: any, P: any) {   // 코치 한 줄: 이 승리 공식이 왜 맞는지 / 왜 무리인지
    const fit = this.winFits(S, k)[P.win], W = (this.WIN as Dict)[P.win], who = P.key && $.Player.find(P.key)?.p;
    const base = fit >= 60 ? `'${W.n}'은(는) 이 조합과 잘 맞습니다.` : fit >= 42 ? `'${W.n}'도 가능하지만 조합이 딱 맞지는 않습니다.` : `'${W.n}'은(는) 이 조합으로는 무리입니다. 다른 공식을 권합니다.`;
    return base.replace('은(는)', this.J(W.n, '은', '는')) + (who ? ` ${$.UI.esc(who.name)} 선수를 중심으로 풀겠습니다.` : '');
  },
} as Dict);

(() => {
  const init0 = $.Draft.initTactics;
  $.Draft.initTactics = function (S: any) {
    init0.call(this, S);
    if (!S.us) return;
    S.recPlan = this.recPlan(S, S.us); S.rec = this.applyPlan(S, S.us, S.recPlan);
    S.tactics[S.us] = JSON.parse(JSON.stringify(S.rec));
  };
})();

Object.assign($.Draft, {
  tacticsView(el: any, S: any) {
    clearInterval(this._tick); clearTimeout(this._ai);
    const us = S.us, opp = us === 'B' ? 'R' : 'B', my = this.side(S, us), ot = this.side(S, opp), ready = S.phase === 'ready';
    let T = S.tactics[us];
    if (!T.plan) { S.recPlan ||= this.recPlan(S, us); const keep: Dict = { ...T }; T = S.tactics[us] = { ...this.applyPlan(S, us, S.recPlan), ...(keep.team ? { team: keep.team, ins: this.insOf(keep), roles: keep.roles } : {}) }; T.plan.custom = !!keep.team; }   // 예전 저장
    if (!S.rec || !S.rec.plan) { S.recPlan ||= this.recPlan(S, us); S.rec = this.applyPlan(S, us, S.recPlan); }
    T.ins = this.insOf(T); const I = T.ins, R = this.insOf(S.rec), P = T.plan, RP = S.rec.plan;
    const played = (S.series.games.find((x: any) => x.game === S.game) || {}).result || null, lock = ready || !!played;
    const sc = $.Season.seriesScore(S.series), fits = this.winFits(S, us), ct = this.coach(my);
    const mine = S.picks[us].slice().sort((a: any, b: any) => $.G.ROLES.indexOf(a.role) - $.G.ROLES.indexOf(b.role));
    const star = (on: any) => on ? '<i class="t3-star" title="코치 추천">★</i>' : '';
    const card = (x: any) => { const ch = $.Champions.byId[x.c] || {}, p = $.Player.find(x.pid)?.p, ms = p ? this.mast(p, x.c) : { m: 0 }, off = !this.fits(x.c, x.role);
      return `<button class="t3-pc ${this._swap === x.role ? 'on' : ''} ${P.key === x.pid ? 'key' : ''} ${off ? 'off-role' : ''}" data-swap="${x.role}" ${lock ? 'disabled' : ''} style="background-image:url('${new URL(ch.splash || '', location.href).href}')">
        <span class="t3-pos">${$.G.pos(x.role)}${$.UI.esc(p ? p.name : '공석')}${P.key === x.pid ? '<em>핵심</em>' : ''}</span><b>${$.UI.esc(ch.name || x.c)}</b><small>${ms.m ? `숙련 ${ms.m}${ms.sig ? ' · SIG' : ''}` : '기록 없음'}${off ? ' · 주 포지션 아님' : ''}</small></button>`; };
    const cU = $.Style.comp(S.picks[us].map((x: any) => x.c)), cO = $.Style.comp(S.picks[opp].map((x: any) => x.c));
    const adv = this.advice(S, us);
    el.innerHTML = `
      <div class="d2 d3 dr-tac">
        <header class="d2-top">
          <div class="d2-tm">${$.G.team(this.side(S, 'B'), 'lg')}<b>${$.UI.esc(this.side(S, 'B').name)}</b><small>블루${us === 'B' ? ' · 우리' : ''}</small>${S.series.bo > 1 ? `<span class="d2-sc">${sc[this.side(S, 'B').id] || 0}</span>` : ''}</div>
          <div class="d2-mid"><div class="d2-ev">${S.series.bo > 1 ? $.UI.esc($.Season.tag(S.series, S.game)) : '단판'}</div><div class="d2-ph"><span>전술 회의</span></div></div>
          <div class="d2-tm r">${S.series.bo > 1 ? `<span class="d2-sc">${sc[this.side(S, 'R').id] || 0}</span>` : ''}<small>${us === 'R' ? '우리 · ' : ''}레드</small><b>${$.UI.esc(this.side(S, 'R').name)}</b>${$.G.team(this.side(S, 'R'), 'lg')}</div>
        </header>
        <main class="t3-main">
          <section class="t3-left dr-tac-top">
            <h4>${$.UI.esc(my.short)} 조합 <small>${lock ? '' : '두 장을 눌러 서로 바꾸기'}</small></h4>
            ${mine.map(card).join('')}
          </section>
          <section class="t3-center">
            <div class="t3-step"><h3><i>1</i>승리 공식 <small>이 경기를 어떻게 이길지 하나만 고르세요</small></h3>
              <div class="t3-wins">${Object.entries(this.WIN).sort((a: any, b: any) => fits[b[0]] - fits[a[0]]).map(([id, w]: any) => `<button class="t3-win ${P.win === id ? 'on' : ''} ${fits[id] < 42 ? 'bad' : ''}" data-win="${id}" ${lock ? 'disabled' : ''}>
                <b>${w.n}${star(RP.win === id)}</b><p>${w.d}</p><div class="t3-fit"><span>조합 적합</span><div><i style="width:${fits[id]}%"></i></div><em>${fits[id] >= 60 ? '잘 맞음' : fits[id] >= 42 ? '보통' : '무리'}</em></div></button>`).join('')}</div></div>
            <div class="t3-row2">
              <div class="t3-step"><h3><i>2</i>핵심 선수 <small>정글 동선과 공략 라인이 이 선수 쪽으로</small></h3>
                <div class="t3-keys">${mine.map((x: any) => { const p = $.Player.find(x.pid)?.p; return p ? `<button class="${P.key === x.pid ? 'on' : ''}" data-key="${x.pid}" ${lock ? 'disabled' : ''}>${$.G.pos(x.role)}${$.UI.esc(p.name)}${star(RP.key === x.pid)}</button>` : ''; }).join('')}</div></div>
              <div class="t3-step"><h3><i>3</i>공격성</h3>
                <div class="seg t3-aggr">${this.AGGR.map(([v, n, d]: any) => `<button class="${I.aggr === v ? 'on' : ''}" data-aggr="${v}" title="${d}" ${lock ? 'disabled' : ''}>${n}${star(RP.aggr === v)}</button>`).join('')}</div></div>
            </div>
            <details class="t3-detail" ${this._detailOpen ? 'open' : ''}><summary>세부 설정 <small>${P.custom ? '직접 바꾼 내용이 있습니다 · 승리 공식을 다시 고르면 초기화' : '승리 공식이 채워 둔 값입니다. 필요할 때만 바꾸세요'}</small></summary>
              <div class="dr-ins">${Object.entries(this.INS).map(([key, [label, opts]]: any) => `<div class="dr-ins-row"><span>${label}</span><div class="seg">${opts.map(([v, n, d]: any) => `<button class="${I[key] === v ? 'on' : ''}" data-ins="${key}" data-v="${v}" title="${$.UI.esc(d || '')}" ${lock ? 'disabled' : ''}>${n}${star(R[key] === v)}</button>`).join('')}</div></div>`).join('')}</div>
              <div class="dr-rt">${$.G.ROLES.map((r: any) => { const x = S.picks[us].find((y: any) => y.role === r), p = x && $.Player.find(x.pid)?.p; return `<div class="dr-rt-row"><div class="dr-rt-who">${$.G.pos(r)}<b>${p ? $.UI.esc(p.name) : '공석'}</b></div><div class="dr-rt-opts">${this.ROLE_TAC[r].map(([id, n]: any) => `<button class="dr-opt sm ${T.roles[r] === id ? 'on' : ''}" data-role="${r}" data-v="${id}" ${lock ? 'disabled' : ''}>${n}${star(S.rec.roles[r] === id)}</button>`).join('')}</div></div>`; }).join('')}</div>
            </details>
          </section>
          <aside class="t3-right">
            <div class="d2-ch-h">${ct.p ? $.G.face(ct.p, 'pl-ph') : '<div class="pl-ph pl-ph-empty">?</div>'}<div><b>${$.UI.esc(ct.name)} 코치</b><small>밴픽 ${ct.r}/20 · ${this.grade(ct.r)}</small></div></div>
            <div class="t3-coach dr-advice">
              <p class="t3-say">${this.tacLine(S, us, P)}</p>
              ${adv.map(([t, x]: any) => `<p class="adv ${t}">${$.UI.esc(x)}</p>`).join('')}
            </div>
            <div class="t3-cmp"><h5>조합 비교 <span><i class="u"></i>${$.UI.esc(my.short)} <i class="o"></i>${$.UI.esc(ot.short)}</span></h5>
              ${Object.entries($.Style.DIMS).map(([d, l]: any) => `<div class="t3-dim"><span>${l}</span><div><i class="u" style="width:${Math.round(cU[d] * 100)}%"></i><i class="o" style="width:${Math.round(cO[d] * 100)}%"></i></div></div>`).join('')}</div>
            <div class="t3-opp"><h5>${$.UI.esc(ot.short)} 조합 <small>포지션은 경기 시작 때 공개</small></h5><div>${S.picks[opp].map((x: any) => `<span title="${$.UI.esc(($.Champions.byId[x.c] || {}).name || '')}">${$.SoloQ.ic(x.c)}</span>`).join('')}</div>
              <div class="t3-bans">${[...S.bans[us], ...S.bans[opp]].map((c: any) => $.SoloQ.ic(c, 'ban')).join('')}</div></div>
          </aside>
        </main>
        <footer class="t3-foot dr-tac-foot">
          <span class="cr-dim">${played ? `${S.game}${S.series.fixed ? '판' : '세트'}는 ${$.UI.esc($.Schedule.team(played.win).short)} 승리로 끝났습니다 (${$.Sim.clock(played.t)} · 킬 ${played.kills.B}:${played.kills.R}).` : `★ 코치 추천 · ${$.UI.esc(my.short)} ${sc[my.id] || 0} : ${sc[ot.id] || 0} ${$.UI.esc(ot.short)}`}</span>
          ${ready ? (() => {
            const over = played && $.Season.seriesOver(S.series), real = S.official || S.scrim;
            if (over) return `<button class="btn-primary dr-done">${real ? '계속' : '밴픽 마치기'}</button>`;
            if (played) return `<button class="btn-primary dr-nextset">${S.game + 1}${S.series.fixed ? '판' : '세트'} 밴픽 →</button>`;
            return `<button class="btn-primary dr-watch">${S.game}세트 경기 시작</button>${$.MatchLock.on() ? '' : '<button class="btn-ghost dr-done">밴픽 마치기</button>'}`;
          })() : `<button class="btn-ghost dr-rec">코치 추천대로</button><button class="btn-primary dr-ok">전술 확정 · 경기 시작 ▶</button>`}
        </footer>
      </div>`;
    const dt = el.querySelector('.t3-detail'); if (dt) dt.ontoggle = () => { this._detailOpen = dt.open; };
    el.querySelector('.dr-tac').onclick = (e: any) => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      const set = (P2: any) => { S.tactics[us] = this.applyPlan(S, us, P2); };
      if (b.dataset.swap) {   // 픽창 스왑: 챔피언만 바꾼다 (선수 · 라인은 그대로)
        const r = b.dataset.swap;
        if (!this._swap) this._swap = r; else if (this._swap === r) this._swap = null;
        else { const PK = S.picks[us], a = PK.find((x: any) => x.role === this._swap), c = PK.find((x: any) => x.role === r); if (a && c) [a.c, c.c] = [c.c, a.c]; this._swap = null; if (!P.custom) set(P); }
      }
      else if (b.dataset.win) set({ ...P, win: b.dataset.win });
      else if (b.dataset.key) set({ ...P, key: b.dataset.key });
      else if (b.dataset.aggr) { if (P.custom) { T.ins = { ...I, aggr: b.dataset.aggr }; T.plan.aggr = b.dataset.aggr; } else set({ ...P, aggr: b.dataset.aggr }); }
      else if (b.dataset.ins) { T.ins = { ...I, [b.dataset.ins]: b.dataset.v }; T.plan.custom = true; if (b.dataset.ins === 'aggr') T.plan.aggr = b.dataset.v; }
      else if (b.dataset.role) { T.roles[b.dataset.role] = b.dataset.v; T.plan.custom = true; }
      else if (b.classList.contains('dr-rec')) S.tactics[us] = JSON.parse(JSON.stringify(S.rec));
      else if (b.classList.contains('dr-watch')) return $.Live.start(S);
      else if (b.classList.contains('dr-ok')) { if (!this.confirm(S)) return; return $.Live.start(S); }
      else if (b.classList.contains('dr-done')) { const real = S.official || S.scrim; $.App.state.draft = null; return real ? $.Router.go(S.official ? 'portal-overview' : 'training-scrims') : this.render(el); }
      else if (b.classList.contains('dr-nextset')) { const lost = played.win !== my.id; this.start({ opp: ot.id, side: lost ? 'B' : 'R', mode: S.mode0 || S.mode, bo: S.series.bo, key: S.official ? S.series.key : null, continueSeries: true }); return this.render(el); }
      else return;
      this.tacticsView(el, S);
    };
  },
} as Dict);
}

// ---------- js/live.js ----------
export function install4() {
// 경기 관전: 옵저버 중계 화면 (엔진은 js/matchsim.js)
// 화면 전체를 덮는 오버레이로 띄우고, 창 크기에 맞춰 맵 크기를 정한다 (태블릿에서도 스크롤 없이 한 화면).
const Live: Dict = {
  g: null, speed: 1, tab: (() => { try { return localStorage.getItem('lm27.lvtab') || 'comm'; } catch (e: any) { return 'comm'; } })(),
  // 마지막으로 고른 배속 (다음 경기에도 유지 — 베타 피드백: 매 경기 2배속을 다시 눌러야 했다)
  prefSpeed() { try { const v = +localStorage.getItem('lm27.lvspeed')!; return this.SPEEDS && this.SPEEDS.includes(v) ? v : 1; } catch (e: any) { return 1; } }, timer: null, raf: null, tickAt: 0, feedSeen: 0, banners: [], bannerOn: false,
  SPEEDS: [1, 2, 4, 8],
  vmode: (() => { try { return localStorage.getItem('lm27.lvvis') || 'off'; } catch (e: any) { return 'off'; } })(),   // 시야 보기: off · all(양 팀) · B · R
  mode: (() => { try { return localStorage.getItem('lm27.lvmode') || 'hl'; } catch (e: any) { return 'hl'; } })(),   // hl 하이라이트 · full 전체 보기
  // 하이라이트 보기의 진행 속도 배율: 조용할 때 2배, 장면이 클수록 느리게 (5인 이상 한타는 0.15배 = 거의 실시간)
  pace(g: any) {
    if (this.mode !== 'hl' || g.over) return 1;
    const big = g.fights.reduce((a: any, f: any) => Math.max(a, f.size), 0);
    if (big) return big >= 5 ? .15 : big >= 3 ? .28 : .5;
    if (g.t < 12) return 1;
    // 곧 붙을 것 같으면 미리 늦춘다: 양 팀 셋 이상이 10 안쪽으로 가까워졌을 때
    const A = g.pl.filter((p: any) => !p.dead && !p.recall), close = A.filter((p: any) => A.some((q: any) => q.side !== p.side && $.Sim.dist(p.pos, q.pos) < 10)); if (close.length >= 3 && g.t > 840) return .7;
    if (g.pl.some((p: any) => p.tpCh)) return .6;
    const lk = g.kills[g.kills.length - 1]; if (lk && g.t - lk.t <= 3) return .5;
    if (Object.values(g.obj).some((ob: any) => ob.prog && (ob.prog.B || ob.prog.R))) return .8;
    if (g.side.B.nxhp < 1 || g.side.R.nxhp < 1 || g.side.B.nexusT < 2 || g.side.R.nexusT < 2) return .6;
    return 2;
  },
  start(S: any) { $.Draft.useTac(S); this.g = $.Sim.create(S, S.game); this.speed = this.prefSpeed(); this.feedSeen = 0; this.banners = []; $.Router.go('match-live'); },
  // 정글 캠프 아이콘 (그림 파일 없이 작은 SVG): 블루 · 레드는 버프 색 문장, 일반 캠프는 마리 수만큼 점, 바위게는 청록
  CAMP_KO: { JB: '블루 파수꾼', JD: '붉은 덩굴정령', JG: '심술두꺼비', JW: '어스름 늑대', JR: '칼날부리', JK: '돌거북', crab: '바위게' },
  campIco(n: any) {
    const dots = ({ JG: [[12, 12, 5]], JW: [[8, 13, 3.6], [16, 13, 3.6], [12, 7, 2.6]], JR: [[12, 9, 3.4], [7, 15, 2.4], [12, 16.5, 2.4], [17, 15, 2.4]], JK: [[9, 12, 4.4], [16, 13, 3.2]] } as Dict)[n];
    const body = n === 'JB' || n === 'JD' ? '<path d="M12 4 L18 12 L12 20 L6 12 Z" fill="#fff" opacity=".9"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>'
      : n === 'crab' ? '<path d="M6 14 Q12 6 18 14 Z" fill="#fff" opacity=".85"/>' : dots.map(([x, y, r]: any) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity=".85"/>`).join('');
    return `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="currentColor"/>${body}</svg>`;
  },
  ico(n: any, cls: any = '') { return `<img class="ob-ic ${cls}" src="assets/obj/${n}.png" alt="">`; },
  // 인벤토리: 아이템 6칸(제어 와드 포함) + 장신구
  // 정글 펫 아이템: 자란 단계(●●○)와 강타 강화 표시
  // 점수표 10명 (가운데 카드 · KDA 버튼 창)
  boardHTML(g: any) {
    return `<div class="lv-board">${$.G.ROLES.map((r: any) => { const a = g.pl.find((p: any) => p.side === 'B' && p.role === r), b = g.pl.find((p: any) => p.side === 'R' && p.role === r);
      return `<div class="br"><span class="its">${this.inventory(a)}</span><em class="lvl">${a.lvl}</em><span class="kda">${a.k}/${a.d}/${a.a}</span><span class="cs">${Math.round(a.cs)}</span>${$.SoloQ.ic(a.c)}<i class="${a.gold >= b.gold ? 'b' : 'r'}">${a.gold >= b.gold ? '◀' : '▶'} ${(Math.abs(a.gold - b.gold) / 1000).toFixed(1)}K</i>${$.SoloQ.ic(b.c)}<span class="cs">${Math.round(b.cs)}</span><span class="kda">${b.k}/${b.d}/${b.a}</span><em class="lvl">${b.lvl}</em><span class="its r">${this.inventory(b)}</span></div>`; }).join('')}</div>`;
  },
  inventory(p: any) { const pet = (it: any) => p.role === 'JGL' && p.build.start && it.n === p.build.start.n && p.pet; return [...p.inv.map((it: any) => pet(it) ? `<span class="it-pet s${p.pet}" title="정글 펫 · ${$.JunglePet.NAME[p.pet - 1]}${p.pet === 3 ? ' (강타 강화)' : ''}">${$.Stats.icon(it)}<b>${'●'.repeat(p.pet)}${'○'.repeat(3 - p.pet)}</b></span>` : $.Stats.icon(it)), p.wards ? `<span class="it-w">${$.Stats.icon(p.build.ward)}<b>${p.wards}</b></span>` : '', p.trinket ? `<span class="it-t">${$.Stats.icon(p.trinket)}</span>` : '', p.smite2 && p.petItem ? `<span class="it-smite" title="강타 강화 (정글 펫 완전 성장)">${$.Stats.icon(p.petItem)}</span>` : ''].join(''); },
  // 시리즈 스코어 (이 세트 전까지 + 끝났으면 이 세트 포함)
  score(S: any) { const sc = $.Season.seriesScore(S.series); return { B: sc[S.teams.B] || 0, R: sc[S.teams.R] || 0, need: S.series.fixed || Math.ceil((S.series.bo || 1) / 2) }; },   // 스크림: 정한 판수만큼 칸
  pips(n: any, need: any, cls: any) { if (need <= 1) return ''; return `<span class="lv-pips ${cls}">${Array.from({ length: need }, (_: any, i: any) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`; },

  async render(el: any) {
    clearInterval(this.timer); cancelAnimationFrame(this.raf); this.el = el;
    try {
      await Promise.all([$.Portal.ready, $.Mastery.load(), $.Champions.load(), $.Stats.load()]);
      if (!this.g || this.g.S !== $.App.state.draft && $.MatchLock.on()) { if ($.MatchLock.on()) return $.Router.go('match-draft'); return this.empty(el); }
      this.build(el);
    } catch (e: any) {
      console.error('[live]', e);
      el.innerHTML = `<div class="cr-page"><div class="card fx-empty"><b>경기 화면을 여는 중 문제가 생겼습니다</b><span>${$.UI.esc(String(e && e.message || e))}</span><a class="btn-ghost" href="#portal-overview">포털로</a></div></div>`;
    }
  },
  build(el: any) {
    const g = this.g, S = g.S, B = g.side.B.t, R = g.side.R.t, sc = this.score(S);
    const info = `${S.series.bo > 1 ? $.Season.tag(S.series, S.game) : '단판'} · ${S.official ? '공식 경기' : S.scrim ? '스크림' : '연습 경기'}`;
    // 중계 화면 (2026-12-11 개편, LCK 옵저버 화면 분석 기준): 경기 화면(지도)이 화면 전체, 카메라가 장면을 따라간다
    //   위: 가운데 점수판(드래곤 · 바론 · 포탑 · 골드 · 킬) + 경기 시간 · 세트 칸 / 양 끝: 오브젝트 타이머
    //   양옆 가장자리: 얇은 선수 카드 5장씩 / 아래 띠: 선택 선수 상세 · 블루 선수 캠 · 정보 카드(점수표 · 이야깃거리 · 골드 흐름) · 레드 선수 캠 · 미니맵
    //   한타 중에는 아래 띠의 캠 · 정보 카드를 내려 화면을 넓힌다. 바론 버프 중에는 파워플레이, 억제기가 깨지면 재생성 타이머
    el.innerHTML = `
      <div class="lv-full lv4"><div class="lv-wrap"><div class="lv-bc">
        <div class="lv-view"><div class="lv-map"><div class="lv-zoom"><img class="lv-bg" src="assets/map/rift.webp" alt=""><svg class="lv-svg" viewBox="0 0 100 100" preserveAspectRatio="none">${this.structures()}</svg><div class="lv-camps"></div><div class="lv-objs"></div></div></div><canvas class="lv-cv"></canvas><div class="lv-feed"></div></div>
        <div class="lv-top">
          <div class="lv-sb">
            <div class="lv-tm b">${$.G.team(B, 'sm')}<b>${$.UI.esc(B.short)}</b><span class="lv-sp b" title="세트 승리">${this.pips(sc.B, sc.need, 'b')}</span></div>
            <div class="lv-st b"><span class="dr" title="드래곤"></span><span class="bn" title="바론"></span><span class="tw" title="부순 포탑"></span><span class="gd" title="팀 골드"></span><b class="lv-k"></b></div>
            <div class="lv-vs">${this.ico('kills', 'sw')}</div>
            <div class="lv-st r"><b class="lv-k"></b><span class="gd" title="팀 골드"></span><span class="tw" title="부순 포탑"></span><span class="bn" title="바론"></span><span class="dr" title="드래곤"></span></div>
            <div class="lv-tm r"><span class="lv-sp r" title="세트 승리">${this.pips(sc.R, sc.need, 'r')}</span><b>${$.UI.esc(R.short)}</b>${$.G.team(R, 'sm')}</div>
          </div>
          <div class="lv-sb2"><span class="lv-dr b"></span><em class="lv-clock"></em><span class="lv-dr r"></span></div>
        </div>
        <div class="lv-corner l"><div class="lv-otm top"></div><div class="lv-cbar">${$.MatchLock.on() ? '' : '<button class="lv-btn lv-exit" title="밴픽 화면으로">✕</button>'}<small class="lv-info">${$.UI.esc(info)}</small></div></div>
        <div class="lv-corner r"><div class="lv-otm drag"></div><div class="lv-cbar">
          <button class="lv-btn lv-pause" title="일시정지">❚❚</button>
          <div class="seg lv-speed">${this.SPEEDS.map((s: any) => `<button class="${this.speed === s ? 'on' : ''}" data-s="${s}">${s}x</button>`).join('')}</div>
          <button class="lv-btn lv-skip" title="남은 경기를 바로 계산">결과로</button>
          <button class="lv-btn lv-kda${this.kdaOn ? ' on' : ''}" title="점수표: KDA · CS · 골드 · 아이템 (단축키 Tab)">KDA</button>
          <details class="lv-opt"><summary class="lv-btn" title="보기 설정">보기 ▾</summary><div class="lv-optbox">
            <label>화면</label><div class="seg lv-camm" title="자동 카메라: 싸움 · 오브젝트 · 선수를 따라가며 확대합니다. 전체 지도: 협곡 전체를 한 화면에">${[['auto', '자동 카메라'], ['manual', '수동'], ['map', '전체 지도']].map(([m, n]: any) => `<button class="${this.camMode === m ? 'on' : ''}" data-c="${m}">${n}</button>`).join('')}</div>
            <label>배율</label><div class="seg lv-zf" title="카메라 확대 배율 (자동 · 수동 카메라). 수동 카메라는 끌어서 옮기고, 휠 · 두 손가락으로 확대합니다">${this.ZF.map(([v, n]: any) => `<button class="${this.zf === v ? 'on' : ''}" data-z="${v}">${n}</button>`).join('')}</div>
            <label>진행</label><div class="seg lv-mode" title="하이라이트: 평소에는 빠르게 넘기고, 교전 · 오브젝트 · 순간이동 때는 느리게 보여 줍니다">${[['hl', '하이라이트'], ['full', '전체 보기']].map(([m, n]: any) => `<button class="${this.mode === m ? 'on' : ''}" data-m="${m}">${n}</button>`).join('')}</div>
            <label>시야</label><div class="seg lv-vis" title="시야 보기: 와드와 시야가 닿는 곳. 한 팀을 고르면 그 팀이 못 보는 곳은 어둡게, 안 보이는 상대는 숨깁니다">${[['off', '끄기'], ['all', '양 팀'], ['B', B.short], ['R', R.short]].map(([m, n]: any) => `<button class="${this.vmode === m ? 'on' : ''}" data-v="${m}">${$.UI.esc(n)}</button>`).join('')}</div>
            <span class="lv-vispct"></span>
          </div></details>
        </div></div>
        <div class="lv-side b"></div><div class="lv-side r"></div>
        <div class="lv-inh b"></div><div class="lv-inh r"></div>
        <div class="lv-kfeed"></div>
        <div class="lv-capbar"><div class="lv-cap"></div><button class="lv-btn lv-dopen" title="지난 해설 · 오브젝트 기록">해설 기록</button></div>
        <div class="lv-drawer${this.drawer ? ' on' : ''}">
          <div class="seg lv-tabs">${[['comm', '해설'], ['evs', '기록']].map(([v, n]: any) => `<button class="${(this.tab || 'comm') === v ? 'on' : ''}" data-tab="${v}">${n}</button>`).join('')}<button class="lv-dclose" title="닫기">✕</button></div>
          <div class="lv-feedbox t-${this.tab || 'comm'}"><div class="lv-evs"></div><div class="lv-comm"></div></div>
        </div>
        <div class="lv-bot">
          <div class="lv-sel"></div>
          <div class="lv-pcam b"></div>
          <div class="lv-card"></div>
          <div class="lv-pcam r"></div>
          <div class="lv-mini"><canvas></canvas></div>
        </div>
        <div class="lv-kdabox${this.kdaOn ? ' on' : ''}"></div>
        <div class="lv-over"></div>
      </div></div></div>`;
    $.$('.lv-dopen', el).onclick = () => { this.drawer = !this.drawer; $.$('.lv-drawer', el).classList.toggle('on', this.drawer); const c = $.$('.lv-comm', el); c.scrollTop = c.scrollHeight; };
    $.$('.lv-dclose', el).onclick = () => { this.drawer = false; $.$('.lv-drawer', el).classList.remove('on'); };
    $.$('.lv-tabs', el).onclick = (e: any) => { const b = e.target.closest('button[data-tab]'); if (!b) return; this.tab = b.dataset.tab; try { localStorage.setItem('lm27.lvtab', this.tab); } catch (x: any) {} $.$$('.lv-tabs button[data-tab]', el).forEach((x: any) => x.classList.toggle('on', x === b)); $.$('.lv-feedbox', el).className = 'lv-feedbox t-' + this.tab; const c = $.$('.lv-comm', el); c.scrollTop = c.scrollHeight; };
    $.$('.lv-speed', el).onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; this.acc = this.acc * this.speed / +b.dataset.s; this.speed = +b.dataset.s; try { localStorage.setItem('lm27.lvspeed', String(this.speed)); } catch (x: any) {} $.$$('.lv-speed button', el).forEach((x: any) => x.classList.toggle('on', x === b)); };
    $.$('.lv-mode', el).onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; this.mode = b.dataset.m; try { localStorage.setItem('lm27.lvmode', this.mode); } catch (x: any) {} $.$$('.lv-mode button', el).forEach((x: any) => x.classList.toggle('on', x === b)); };
    $.$('.lv-camm', el).onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c === 'manual' && this.camMode !== 'manual') { const z = this.zm || { x: 50, y: 50, s: 1.3 }; this.cm = { x: z.x, y: z.y, s: Math.max(1, z.s / (this.zf || 1)) }; } this.camMode = b.dataset.c; $.$('.lv-view', el).classList.toggle('lv-manual', this.camMode === 'manual'); try { localStorage.setItem('lm27.lvcam', this.camMode); } catch (x: any) {} $.$$('.lv-camm button', el).forEach((x: any) => x.classList.toggle('on', x === b)); this.fit(); };
    const setKda = (on: any) => { this.kdaOn = on; try { localStorage.setItem('lm27.lvkda', on ? '1' : ''); } catch (x: any) {} $.$('.lv-kda', el).classList.toggle('on', on); const bx = $.$('.lv-kdabox', el); bx.classList.toggle('on', on); if (on) bx.innerHTML = this.boardHTML(g); };
    $.$('.lv-kda', el).onclick = () => setKda(!this.kdaOn); $.$('.lv-kdabox', el).onclick = () => setKda(false);
    if (this._kdaKey) window.removeEventListener('keydown', this._kdaKey);
    this._kdaKey = (e: any) => { if (e.key !== 'Tab' || !this.el || !document.body.contains(this.el) || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) return; e.preventDefault(); setKda(!this.kdaOn); }; window.addEventListener('keydown', this._kdaKey);
    $.$('.lv-zf', el).onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; this.zf = +b.dataset.z; try { localStorage.setItem('lm27.lvzoom', String(this.zf)); } catch (x: any) {} $.$$('.lv-zf button', el).forEach((x: any) => x.classList.toggle('on', x === b)); };
    this.manualCam(el);
    $.$('.lv-vis', el).onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; this.vmode = b.dataset.v; try { localStorage.setItem('lm27.lvvis', this.vmode); } catch (x: any) {} $.$$('.lv-vis button', el).forEach((x: any) => x.classList.toggle('on', x === b)); };
    $.$('.lv-pause', el).onclick = (e: any) => { if (g.over) return; this.playing = !this.playing; const b = e.target.closest('button'); b.textContent = this.playing ? '❚❚' : '▶'; b.title = this.playing ? '일시정지' : '계속'; b.classList.toggle('on', !this.playing); };
    // 결과로: 남은 경기를 한 번에 계산하면 0.5~1초 멈춰서, 프레임마다 10ms씩 나눠 계산 (결과는 같음)
    $.$('.lv-skip', el).onclick = () => {
      if (g.skipped) return; this.playing = false; g.skipped = true; const b = $.$('.lv-skip', el); if (b) { b.disabled = true; b.textContent = '계산 중…'; }
      const done = () => { this.feedSeen = g.feed.length; this.banners = []; this.capQ = []; this.capSeen = g.comm.length; this.acc = 1e9; this.draw(); this.finish(); };
      const run = () => { const t = performance.now(); while (!g.over && performance.now() - t < 10) $.Sim.step(g); if (g.over) done(); else requestAnimationFrame(run); };
      run();
    };
    const ex = $.$('.lv-exit', el); if (ex) ex.onclick = () => { this.playing = false; $.Router.go('match-draft'); };
    // 미니맵을 누르면 카메라를 그 자리로 (자동 카메라는 6초 뒤 다시 장면을 따라간다)
    $.$('.lv-mini canvas', el).onclick = (e: any) => { const r = e.target.getBoundingClientRect(); if (this.camMode === 'manual') { const m = this.cm ||= { x: 50, y: 50, s: 1.3 }; m.x = (e.clientX - r.left) / r.width * 100; m.y = (e.clientY - r.top) / r.height * 100; return; } this.cf = { x: (e.clientX - r.left) / r.width * 100, y: (e.clientY - r.top) / r.height * 100, s: 1.15, kind: 'user', at: performance.now(), hold: performance.now() + 6000 }; };
    this.feedSeen = Math.max(this.feedSeen, g.feed.length); this.banners = []; this.bannerOn = false;
    this.fit(); this._fit ||= (() => { if (this.el && document.body.contains(this.el)) this.fit(); }); window.removeEventListener('resize', this._fit); window.addEventListener('resize', this._fit);
    this.acc = 0; this.pk = 1; this.zm = null; this.cf = null; this.cardAt = 0; this.capQ = []; this.capSeen = g.comm.length; this.capUntil = 0;
    this.playing = !g.over; this.draw(); this.animate();
    if (g.over) this.finish();
  },
  camMode: (() => { try { return localStorage.getItem('lm27.lvcam') || 'auto'; } catch (e: any) { return 'auto'; } })(),   // auto 자동 카메라 · manual 수동(끌기 · 휠 · 두 손가락) · map 전체 지도
  ZF: [[.85, '작게'], [1, '기본'], [1.2, '크게'], [1.45, '아주 크게']],
  zf: (() => { try { const v = +localStorage.getItem('lm27.lvzoom')!; return [.85, 1, 1.2, 1.45].includes(v) ? v : 1; } catch (e: any) { return 1; } })(),   // 카메라 배율 (자동 · 수동)
  ZB: 1.15,   // 기본 확대 (2026-12-12: 기본 카메라를 조금 더 당겨 달라는 요청)
  kdaOn: (() => { try { return localStorage.getItem('lm27.lvkda') === '1'; } catch (e: any) { return false; } })(),
  // 수동 카메라: 지도를 끌어서 옮기고, 휠 · 두 손가락으로 확대 (미니맵을 누르면 그 자리로)
  manualCam(el: any) {
    const v = $.$('.lv-view', el); if (!v) return; v.classList.toggle('lv-manual', this.camMode === 'manual');
    const pts = new Map(); let pinch: any = null;
    const cm = () => (this.cm ||= { x: (this.zm || {}).x ?? 50, y: (this.zm || {}).y ?? 50, s: 1.3 });
    const clampS = (s: any) => Math.max(1, Math.min(3.2, s));
    v.addEventListener('pointerdown', (e: any) => { if (this.camMode !== 'manual' || e.target.closest('button, a, .lv-kdabox')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: cm().s }; } try { v.setPointerCapture(e.pointerId); } catch (x: any) {} });
    v.addEventListener('pointermove', (e: any) => {
      if (this.camMode !== 'manual' || !pts.has(e.pointerId)) return; const was = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      const c = cm(), sc = (this.mw || 1) * (this.cam ? this.cam.s : c.s) / 100;
      if (pts.size >= 2 && pinch) { const [a, b] = [...pts.values()]; c.s = clampS(pinch.s * Math.hypot(a[0] - b[0], a[1] - b[1]) / (pinch.d || 1)); return; }
      c.x = Math.max(0, Math.min(100, c.x - (e.clientX - was[0]) / sc / (pts.size || 1))); c.y = Math.max(0, Math.min(100, c.y - (e.clientY - was[1]) / sc / (pts.size || 1)));
    });
    const up = (e: any) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
    v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
    v.addEventListener('wheel', (e: any) => { if (this.camMode !== 'manual') return; e.preventDefault(); const c = cm(); c.s = clampS(c.s * Math.exp(-e.deltaY * .0015)); }, { passive: false });
  },
  // 경기 화면 크기: 자동 카메라는 화면을 꽉 채운다(넘치는 부분은 카메라가 옮겨 다닌다), 전체 지도는 화면 안에 다 들어오게
  fit() {
    const v = this.el && this.el.querySelector('.lv-view'), map = v && v.querySelector('.lv-map'); if (!map) return;
    const VW = Math.max(100, v.clientWidth), VH = Math.max(100, v.clientHeight), r = 1000 / 946, cover = this.camMode !== 'map';
    // 전체 지도: 위 점수판과 아래 띠 사이에 지도 전체가 보이게
    const bot = this.el.querySelector('.lv-bot'), top = this.el.querySelector('.lv-sb'), bh = bot && getComputedStyle(bot).position !== 'fixed' ? bot.offsetHeight : 0, th = top ? top.offsetHeight + 4 : 0;
    this.mTop = th; this.mAvail = Math.max(100, VH - bh - th);
    const mw = cover ? Math.max(VW, VH * r) : Math.min(VW, this.mAvail * r);
    this.vw = VW; this.vh = VH; this.mw = Math.round(mw); this.mh = Math.round(mw / r);
    map.style.width = this.mw + 'px'; map.style.height = this.mh + 'px';
    if (this.mob == null) this.mob = !!((window as any).matchMedia && matchMedia('(pointer: coarse)').matches);
    const d = Math.min(this.mob ? 1.5 : 2, window.devicePixelRatio || 1), cv = v.querySelector('.lv-cv');   // 휴대폰은 1.5배까지 (그림 메모리 절반 가까이)
    if (cv) { cv.width = Math.round(VW * d); cv.height = Math.round(VH * d); this.dpr = d; this.ctx = cv.getContext('2d'); }
    const mc = this.el.querySelector('.lv-mini canvas');
    if (mc) { const box = mc.parentNode, s = Math.max(60, Math.min(box.clientWidth, box.clientHeight) - 8); mc.style.width = mc.style.height = s + 'px'; mc.width = mc.height = Math.round(s * d); this.ms = s; this.mctx = mc.getContext('2d'); }
    this._zk = null;
  },
  structures() {
    $.Rift.init();
    const out: any[] = [];
    ['B', 'R'].forEach((k: any) => ['top', 'mid', 'bot'].forEach((l: any) => {
      $.Rift.TOWER[k][l].forEach((n: any, i: any) => { const [x, y] = $.Rift.pos(n); out.push(`<circle class="tw ${k.toLowerCase()}" data-tw="${k}-${l}-${i}" cx="${x}" cy="${y}" r="1.25"/>`); });
      const [x, y] = $.Rift.INHIB[k][l]; out.push(`<circle class="ih ${k.toLowerCase()}" data-ih="${k}-${l}" cx="${x}" cy="${y}" r="1.4"/>`);
    }));
    // 쌍둥이 포탑
    ['B', 'R'].forEach((k: any) => [0, 1].forEach((ti: any) => { const [x, y] = $.Rift.twin(k, ti); out.push(`<circle class="tw ${k.toLowerCase()}" data-nt="${k}-${ti}" cx="${x}" cy="${y}" r="1.1"/>`); }));
    return out.join('');
  },
  // 한 틱(경기 1초) = 실제 0.1초 / 배속 (1배속 = 경기 10초가 실제 1초). 화면 프레임마다 시간을 쌓고, 한 틱이 차면 그 프레임에서 바로 다음 틱을 계산한다
  TICK: 100,
  advance(dt: any) {
    // 느려질 때는 바로. 빨라지는 건 장면이 끝나고 2.5초 지난 뒤부터 천천히 (잠깐 빨라졌다 다시 느려지는 출렁임을 막는다)
    const g = this.g, want = this.pace(g), nowT = performance.now(), old = this.period;
    if (want < this.pk - .01) { this.pk += (want - this.pk) * .35; this.slowAt = nowT; }
    else if (want > this.pk && nowT - (this.slowAt || 0) > 2500) this.pk += Math.min(want - this.pk, dt / 1000 * .3);
    const period = this.period = this.TICK / (this.speed * this.pk);
    if (old && old !== period) this.acc *= period / old;   // 속도가 바뀌어도 쌓인 시간이 한꺼번에 여러 틱으로 터지지 않게
    if (!this.playing || g.over) return;
    this.acc += Math.min(dt, 250);                                   // 탭이 잠깐 멈췄다 돌아와도 한꺼번에 몰아 돌지 않게
    let n = 0; const t0 = performance.now();
    while (this.acc >= period && !g.over && n++ < 40) {
      // 한 프레임에 계산은 12ms까지: 느린 기기에서 밀린 틱을 몰아 돌다 0.3~0.4초씩 멈추던 것 (밀린 시간은 버림 = 실제 배속만 조금 느려짐)
      if (n > 1 && performance.now() - t0 > 12) { this.acc = Math.min(this.acc, period); break; }
      this.acc -= period;
      try { $.Sim.step(g); } catch (e: any) { console.error('[sim]', e); this.playing = false; $.UI.toast('경기 진행 중 오류: ' + e.message, 5000); return; }
      this.dirty = true;
    }
    if (g.over) { this.playing = false; this.acc = period; setTimeout(() => this.finish(), 900 / this.speed); }
  },
  // v3 교전: 0.25초마다 남긴 자리 · 체력(p.tr4 = [[때(0~1), 자리, 체력]])을 시간대로 따라 그린다 — 스킬이 그려지는 때와 맞는다
  tr4(g: any, p: any) { const T = p.tr4; return T && p.tr4T === g.t && T.length > 1 ? T : null; },
  posAt(g: any, p: any, f: any) {
    const T = this.tr4(g, p); if (!T) return this.at(p.trail, f) || p.pos;
    if (f <= T[0][0]) return T[0][1];
    for (let i = 1; i < T.length; i++) if (f <= T[i][0]) { const a = T[i - 1], b = T[i], q = b[0] > a[0] ? (f - a[0]) / (b[0] - a[0]) : 1; return [a[1][0] + (b[1][0] - a[1][0]) * q, a[1][1] + (b[1][1] - a[1][1]) * q]; }
    return T[T.length - 1][1];
  },
  hpAt(g: any, p: any, f: any) { const T = this.tr4(g, p); if (!T) return p.hp; let h = T[0][2]; for (const x of T) if (x[0] <= f + 1e-6) h = x[2]; return h; },
  shown(g: any, p: any, f: any) { return !p.dead || (!!this.tr4(g, p) && p.deadF > 0 && f < p.deadF); },
  // 틱 사이: 각 선수가 지나간 길(trail)을 따라 부드럽게 그린다
  at(trail: any, f: any) {
    if (!trail || trail.length < 2) return trail ? trail[trail.length - 1] : null;
    let total = 0; const seg: any[] = [];
    for (let i = 1; i < trail.length; i++) { const d = Math.hypot(trail[i][0] - trail[i - 1][0], trail[i][1] - trail[i - 1][1]); seg.push(d); total += d; }
    let rest = f * total;
    for (let i = 0; i < seg.length; i++) { if (rest <= seg[i] || i === seg.length - 1) { const q = seg[i] ? Math.min(1, rest / seg[i]) : 1; return [trail[i][0] + (trail[i + 1][0] - trail[i][0]) * q, trail[i][1] + (trail[i + 1][1] - trail[i][1]) * q]; } rest -= seg[i]; }
    return trail[trail.length - 1];
  },
  animate() {
    cancelAnimationFrame(this.raf);
    let last = performance.now();
    const tick = (now: any) => {
      if (!this.el || !document.body.contains(this.el) || !this.el.querySelector('.lv-wrap')) return;
      this.advance(now - last); last = now;
      // 옆 패널 · 점수(DOM)는 초당 최대 10번만 (맵 그림은 매 프레임). 빠른 배속에서 매 프레임 DOM을 다시 쓰던 렉 (2026-12-10)
      if (this.dirty && (this.g.over || now - (this._dAt || 0) >= 100)) { this.dirty = false; this._dAt = now; this.draw(); }
      const g = this.g, f = g.over ? 1 : Math.min(1, this.acc / (this.period || this.TICK / this.speed));
      this.camera(g, now); this.caption(now);
      this.paint(g, f); this.mini(g, f);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  },
  // 카메라 대상 (자동 카메라): 한타 > 오브젝트 · 교전이 날 것 같은 무리 > 한 선수를 7초씩 따라가기. 전체 지도는 큰 한타만 당겨 본다
  camTarget(g: any, now: any) {
    const big = g.over ? null : g.fights.filter((x: any) => x.size >= 3).sort((a: any, b: any) => b.size - a.size)[0];
    if (this.camMode === 'map') {
      const f = this.mode === 'hl' && big && big.size >= 4 ? big : null;
      if (f) this.zHold = { at: f.at, until: now + 1300 };
      const h = f ? f.at : this.zHold && this.zHold.until > now ? this.zHold.at : null;
      return h ? { x: h[0], y: h[1], s: 1.8 } : { x: 50, y: 50, s: 1 };
    }
    if (this.camMode === 'manual') { const m = this.cm ||= { x: 50, y: 50, s: 1.3 }; return { x: m.x, y: m.y, s: m.s, kind: 'manual' }; }
    const c = this.cf ||= { x: 50, y: 50, s: 1.1, kind: '', at: 0, ev: 0 };
    if (big) { Object.assign(c, { x: big.at[0], y: big.at[1], s: big.size >= 6 ? 1.4 : 1.28, kind: 'fight', at: now, hold: now + 2600 }); this.fightUntil = now + 3500; return c; }
    if ((c.kind === 'fight' || c.kind === 'user') && now < c.hold) return c;
    if (now - c.ev < 600) return c; c.ev = now;
    const A = g.pl.filter((p: any) => !p.dead && !p.recall);
    let best: any = null, bs = 0;
    for (const p of A) {
      const near = A.filter((q: any) => $.Sim.dist(p.pos, q.pos) < 14), foe = near.some((q: any) => q.side !== p.side);
      let s = near.reduce((a: any, q: any) => a + (q.side !== p.side ? 3 : 1), 0) + (foe ? 2 : 0) + (p.tpCh ? 2 : 0);
      for (const o of ['drag', 'baron', 'herald', 'grubs']) if ($.Sim.objUp(g, o) && $.Sim.dist(p.pos, $.Rift.pos($.Sim.PIT[o])) < 12) s += 3;
      if (s > bs) { bs = s; best = near; }
    }
    if (best && bs >= 7 && (c.kind === 'grp' || now - c.at > 2500)) {
      Object.assign(c, { x: best.reduce((a: any, q: any) => a + q.pos[0], 0) / best.length, y: best.reduce((a: any, q: any) => a + q.pos[1], 0) / best.length, s: 1.2 });
      if (c.kind !== 'grp') { c.kind = 'grp'; c.at = now; }
      return c;
    }
    // 조용할 때: 선수 한 명을 7초씩 (정글 → 미드 → 탑 → 원딜 → 서폿, 양 팀 번갈아)
    let p = c.kind === 'solo' && g.pl[c.pi];
    if (!p || p.dead || p.recall || now - c.at > 7000) {
      const order = [1, 6, 2, 7, 0, 5, 3, 8, 4, 9].map((i: any) => g.pl[i]).filter(Boolean);
      for (let n = 0; n < order.length; n++) { c.ord = ((c.ord ?? -1) + 1) % order.length; const q = order[c.ord]; if (!q.dead && !q.recall) { p = q; break; } }
      if (!p) return c; c.pi = g.pl.indexOf(p); c.kind = 'solo'; c.at = now;
    }
    Object.assign(c, { x: p.pos[0], y: p.pos[1], s: 1.12 });
    return c;
  },
  // 카메라: 지도 층(.lv-zoom)을 대상 쪽으로 부드럽게 옮기고 당긴다. 캔버스는 paint에서 같은 변환으로 그린다
  camera(g: any, now: any) {
    const T = this.camTarget(g, now), mul = this.camMode === 'auto' ? this.ZB * this.zf : this.camMode === 'manual' ? this.zf : 1, ts = T.s * mul;   // 배율: 자동은 기본 확대 × 옵션, 수동은 옵션만
    const z = this.zm ||= { x: T.x, y: T.y, s: ts }, k = T.kind === 'manual' ? .35 : T.kind === 'fight' ? .09 : .045;
    z.x += (T.x - z.x) * k; z.y += (T.y - z.y) * k; z.s += (ts - z.s) * (T.kind === 'manual' ? .35 : k * .8);
    const W = this.mw, H = this.mh, VW = this.vw, VH = this.vh, s = z.s, cy = VH * (this.camMode === 'map' ? .5 : .44);   // 아래 띠가 덮는 만큼 화면 중심을 조금 위로
    const fitc = (v: any, len: any, V: any) => len * s <= V ? (V - len * s) / 2 : Math.max(V - len * s, Math.min(0, v));
    const tx = fitc(VW / 2 - z.x / 100 * W * s, W, VW);
    const ty = this.camMode === 'map' && H * s <= (this.mAvail || VH) ? (this.mTop || 0) + ((this.mAvail || VH) - H * s) / 2 : fitc(cy - z.y / 100 * H * s, H, VH);
    this.cam = { tx, ty, s };
    const key = `${s.toFixed(3)},${tx.toFixed(1)},${ty.toFixed(1)}`; if (key === this._zk) return; this._zk = key;
    const el = this.el && this.el.querySelector('.lv-zoom'); if (el) el.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${s.toFixed(4)})`;
    // 한타 모드: 아래 띠의 선수 캠 · 정보 카드를 내린다 (한타가 끝나고 잠시 뒤 복귀)
    const fight = this.camMode !== 'map' && now < (this.fightUntil || 0), root = this.el.querySelector('.lv4'); if (root && root._f !== fight) { root._f = fight; root.classList.toggle('lv-fight', fight); }
  },
  // 미니맵: 협곡 전체 · 포탑 · 선수 · 지금 카메라가 보는 곳(흰 네모)
  mini(g: any, f: any) {
    const c = this.mctx; if (!c) return;
    const d = this.dpr || 1, S = this.ms, now = g.t + (g.over ? 0 : f), TAU = Math.PI * 2, bg = this.simg('assets/map/rift.webp');
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, S, S);
    if (bg.complete && bg.naturalWidth) { c.globalAlpha = .9; c.drawImage(bg, 0, 0, S, S); c.globalAlpha = 1; } else { c.fillStyle = '#0b1410'; c.fillRect(0, 0, S, S); }
    const P = (v: any) => v / 100 * S, col = (k: any) => k === 'B' ? '#3b8cff' : '#ef4b5f';
    ['B', 'R'].forEach((k: any) => ['top', 'mid', 'bot'].forEach((l: any) => $.Rift.TOWER[k][l].forEach((n: any, i: any) => { if (g.side[k].thp[l][i] <= 0) return; const [x, y] = $.Rift.pos(n); c.fillStyle = col(k); c.fillRect(P(x) - 2.5, P(y) - 2.5, 5, 5); })));
    const r = Math.max(5, S * .036);
    for (const p of g.pl) {
      if (!this.shown(g, p, f)) continue;
      const pos = this.posAt(g, p, f), x = P(pos[0]), y = P(pos[1]), im = this.icon(p);
      c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip(); if (im.complete && im.naturalWidth) c.drawImage(im, x - r, y - r, r * 2, r * 2); else { c.fillStyle = col(p.side); c.fill(); } c.restore();
      c.lineWidth = 1.6; c.strokeStyle = col(p.side); c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    }
    const cm = this.cam; if (cm && this.camMode !== 'map') { const sc = S / (this.mw * cm.s); c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,.9)'; c.strokeRect(-cm.tx * sc, -cm.ty * sc, this.vw * sc, this.vh * sc); }
  },
  // 자막 해설: 맵 아래쪽에 한 줄씩. 선수 이름이 나오면 그 선수 사진, 아니면 중계진 표시
  caption(now: any) {
    const g = this.g, box = this.el && this.el.querySelector('.lv-cap'); if (!box) return;
    for (; this.capSeen < g.comm.length; this.capSeen++) this.capQ.push(g.comm[this.capSeen]);
    // 지나간 장면 자막은 버린다: 오래 묵은 말(배속이 빠를수록 여유를 더 준다), 이미 결과가 뒤따라 나온 '위험해요' 콜
    const gt = g.t, keep = Math.max(10, 3 * this.speed), rd = Math.pow(this.speed, .3), URG = (c: any) => $.Lines.URGENT.includes(c.key);   // 키로 (문장이 바뀌어도 그대로)
    this.capQ = this.capQ.filter((c: any, i: any, a: any) => gt - c.t <= keep && !(URG(c) && a.slice(i + 1).some((d: any) => d.t - c.t <= 8 && !URG(d))));
    if (this.capQ.length > 2) this.capQ = this.capQ.slice(-2);
    // 한 줄은 최소 2.8초(배속에 따라 조금 줄어든다)는 읽을 수 있게 둔다. 그 뒤 새 장면(5초 이상 뒤)이 밀려 있으면 넘긴다
    const cur = this.capCur, behind = cur && this.capQ.length && this.capQ[this.capQ.length - 1].t - cur.t >= 5 && now >= this.capShown + 2800 / rd;
    if (now < this.capUntil && !behind) return;
    const c = this.capQ.shift();
    if (!c && now < this.capUntil + 900) return;   // 다음 말이 없으면 조금 더 남겨 두었다가 내린다
    if (!c && box.closest('.lv3')) return;   // 중계 배치: 아래 띠에 자리가 있으니 다음 말이 나올 때까지 마지막 줄을 그대로 둔다
    if (!c) { if (box.firstChild && !box.firstChild.classList.contains('out')) { box.firstChild.classList.add('out'); this.capCur = null; setTimeout(() => { if (box.firstChild && box.firstChild.classList.contains('out')) box.innerHTML = ''; }, 220); } return; }
    this.capCur = c; this.capShown = now;
    const p = g.pl.filter((x: any) => x.name && x.name.length >= 2 && c.text.includes(x.name)).sort((a: any, b: any) => c.text.indexOf(a.name) - c.text.indexOf(b.name))[0];
    const who = c.by || $.Sim.voice(g, c.who) || '', face = p && p.p.photo ? `<img class="${p.side === 'B' ? 'b' : 'r'}" src="${p.p.photo}" alt="" referrerpolicy="no-referrer" onerror="this.outerHTML='<i class=&quot;${c.who}&quot;>${$.UI.esc(who.slice(0, 1))}</i>'">` : p ? `<span class="${p.side === 'B' ? 'b' : 'r'}">${$.SoloQ.ic(p.c)}</span>` : `<i class="${c.who}">${$.UI.esc(who.slice(0, 1))}</i>`;
    box.innerHTML = `<div class="lv-cap-in ${c.who}">${face}<div><b>${$.UI.esc(who)}</b><p>${$.UI.esc(c.text)}</p></div></div>`;
    this.capUntil = now + Math.max(3200, Math.min(5600, 1800 + c.text.length * 65)) / rd;   // 글자 수만큼 읽을 시간
  },
  // 맵 위 챔피언 · 효과를 캔버스 한 장에 그린다 (프레임마다). f = 이번 틱의 진행도 0~1
  // 챔피언 그림: 폼에 따라 바뀌는 챔피언 (메가 나르)
  FORM_PIC: { 'Gnar.M': 'assets/champions/icon/Gnar_M.webp' },
  picOf(p: any) { return (p.form && this.FORM_PIC[p.c + '.' + p.form]) || ($.Champions.byId[p.c] || {}).icon; },
  icon(p: any) { const src = this.picOf(p), m = (this.imgs ||= new Map()); let im = m.get(src); if (!im) { im = new Image(); im.src = src; m.set(src, im); } return im; },
  // 자원 막대: 마나 · 기력(노랑) · 나르 분노(주황, 메가일 때는 남은 시간) · 럼블 열기(빨강, 과열이면 깜빡임). 없으면 null
  res(g: any, p: any) {
    if (p.c === 'Gnar') return p.form === 'M' ? [Math.max(0, ((p.mega || 0) - g.t) / 15), 'rage mega', '메가 나르'] : [(p.rage || 0) / 100, 'rage', `분노 ${Math.round(p.rage || 0)}`];
    if (p.c === 'Rumble' && p.heat != null) return [(p.heat || 0) / 100, (p.over || 0) > g.t ? 'heat over' : 'heat', `열기 ${Math.round(p.heat || 0)}`];
    if (p.enMax) return [(p.en ?? p.enMax) / p.enMax, 'en', `기력 ${Math.round(p.en ?? p.enMax)}`];
    if (p.mpMax) return [p.mpCur / p.mpMax, 'mp', `마나 ${Math.round(p.mpCur)}`];
    return null;
  },
  // 효과용 챔피언 얼굴 (동그라미 + 테두리)
  face(c: any, champ: any, x: any, y: any, r: any, stroke: any, a: any = 1) {
    const im = this.icon({ c: champ }); c.save(); c.globalAlpha = Math.max(0, Math.min(1, a));
    c.fillStyle = '#0b111d'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    if (im.complete && im.naturalWidth) { c.save(); c.beginPath(); c.arc(x, y, r - 1, 0, Math.PI * 2); c.clip(); c.drawImage(im, x - r, y - r, r * 2, r * 2); c.restore(); }
    c.lineWidth = 2.5; c.strokeStyle = stroke; c.beginPath(); c.arc(x, y, r - 1, 0, Math.PI * 2); c.stroke(); c.restore();
  },
  MOFF: [[0, 0], [.9, .5], [-.8, .6], [.3, -.9], [-.9, -.5], [1.2, -.6], [-.2, 1.2], [.2, -1.7]],   // 미니언 점 자리 (맵 %)
  paint(g: any, f: any) {
    const c = this.ctx; if (!c) return;
    const cm = this.cam || { tx: 0, ty: 0, s: 1 }, d = this.dpr, W = this.mw, H = this.mh, X = (v: any) => v * W / 100, Y = (v: any) => v * H / 100, now = g.t + (g.over ? 0 : f), R = Math.max(13, (this.vh || 600) * .024) * Math.pow(cm.s, .4) / cm.s, TAU = Math.PI * 2;
    // 캔버스는 화면 크기, 그림은 지도 좌표로 그리고 카메라 변환(이동 · 확대)을 걸어 둔다 (확대해도 선명하게)
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height); c.setTransform(d * cm.s, 0, 0, d * cm.s, d * cm.tx, d * cm.ty);
    const col = (k: any) => k === 'B' ? '59,140,255' : '239,75,95';
    // 효과: 귀환(점선 고리가 돌고 흰 고리가 차오른다) · 텔레포트(도착 지점 고리 + 출발 지점) · 교전 · 파괴
    for (const e of g.fx) {
      const q = Math.max(0, Math.min(1, (now - e.t) / (e.dur || 2))), x = X(e.at[0]), y = Y(e.at[1]);
      if (e.type === 'recall') {
        c.save(); c.translate(x, y); c.rotate(now * 1.6); c.setLineDash([R * .5, R * .35]); c.lineWidth = 2; c.strokeStyle = `rgba(${e.side === 'B' ? '142,197,255' : '255,176,188'},.9)`; c.beginPath(); c.arc(0, 0, R * 1.35, 0, TAU); c.stroke(); c.restore();
        c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(x, y, R * 1.35, -Math.PI / 2, -Math.PI / 2 + TAU * q); c.stroke();
      } else if (e.type === 'tp') {
        const pc = e.side === 'B' ? '197,140,255' : '255,154,208';
        c.lineWidth = 2; c.strokeStyle = `rgba(${pc},${.5 + q * .5})`; c.fillStyle = `rgba(${pc},${.12 + q * .2})`; c.beginPath(); c.arc(x, y, R * (2 - q * .7), 0, TAU); c.fill(); c.stroke();
        c.strokeStyle = `rgba(${pc},${.8 * (1 - q)})`; c.beginPath(); c.arc(X(e.from[0]), Y(e.from[1]), R * (1 + q * .6), 0, TAU); c.stroke();
        if (e.c) { this.face(c, e.c, x, y, R * (1.3 - q * .3), `rgb(${pc})`, .5 + q * .5); c.font = `700 ${Math.round(R * .85)}px sans-serif`; c.textAlign = 'center'; c.fillStyle = `rgba(${pc},1)`; c.fillText(e.name || '', x, y - R * 2.2); }
      } else if (e.type === 'beam') {
        // 맵을 가로지르는 궁: 쏜 곳에서 맞은 곳까지 빛줄기, 끝에 챔피언 얼굴
        //  e.fly: 실제 비행 시간(엔진 초). 머리가 그 시간 동안 날아가고 꼬리는 짧게 — 광선처럼 한순간에 닿지 않는다
        const fx0 = X(e.from[0]), fy0 = Y(e.from[1]), el = now - e.t, fl = e.fly || .6, pr = Math.min(1, el / fl), tl = Math.max(0, pr - Math.min(.35, .9 / Math.max(1, fl * 3)));
        const hx = fx0 + (x - fx0) * pr, hy = fy0 + (y - fy0) * pr, a = el <= fl ? 1 : Math.max(0, 1 - (el - fl) / .8);
        c.lineCap = 'round'; c.strokeStyle = `rgba(255,236,160,${.35 * a})`; c.lineWidth = R * 1.1; c.beginPath(); c.moveTo(fx0 + (x - fx0) * tl, fy0 + (y - fy0) * tl); c.lineTo(hx, hy); c.stroke();
        c.strokeStyle = `rgba(255,255,255,${.9 * a})`; c.lineWidth = 2.5; c.beginPath(); c.moveTo(fx0 + (x - fx0) * tl, fy0 + (y - fy0) * tl); c.lineTo(hx, hy); c.stroke();
        this.face(c, e.c, hx, hy, R * 1.05, `rgb(${col(e.side)})`, a);
      } else if (e.type === 'whiff') {
        // 날아간 궁이 빗나감: 떨어진 자리에 옅은 고리만
        c.strokeStyle = `rgba(200,210,230,${.5 * (1 - q)})`; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, R * (1 + q), 0, TAU); c.stroke();
      } else if (e.type === 'ult') {
        // 한타를 가른 궁: 큰 고리 + 챔피언 얼굴 + 궁 이름
        const a = 1 - Math.max(0, q - .7) / .3, rr = R * (2.2 + q * 1.6);
        c.strokeStyle = `rgba(${col(e.side)},${.8 * a})`; c.lineWidth = 3; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.stroke();
        c.fillStyle = `rgba(255,220,140,${.12 * a})`; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill();
        this.face(c, e.c, x, y - rr - R * .2, R * 1.25, `rgb(${col(e.side)})`, a);
        c.font = `700 ${Math.round(R * .95)}px sans-serif`; c.textAlign = 'center'; c.fillStyle = `rgba(255,236,170,${a})`; c.strokeStyle = `rgba(0,0,0,${.8 * a})`; c.lineWidth = 3;
        c.strokeText(e.name || '', x, y - rr - R * 1.7); c.fillText(e.name || '', x, y - rr - R * 1.7);
      } else if (e.type === 'dark') {
        // 녹턴 궁: 맵 전체가 잠깐 어두워진다
        c.fillStyle = `rgba(0,0,8,${.45 * (1 - q)})`; c.fillRect(0, 0, W, H);
      } else {
        const big = e.type === 'fight' ? 2 : 1.4, rr = R * big * (.6 + q), gr = c.createRadialGradient(x, y, 0, x, y, rr), a = 1 - q;
        gr.addColorStop(0, e.type === 'fight' ? `rgba(255,210,120,${.5 * a})` : `rgba(255,255,255,${.8 * a})`); gr.addColorStop(.6, `rgba(255,130,60,${.2 * a})`); gr.addColorStop(1, 'rgba(255,120,60,0)');
        c.fillStyle = gr; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill();
      }
    }
    // 미니언 웨이브: 무리마다 남은 수만큼 작은 점 (슈퍼 미니언이 낀 무리는 큰 점 하나 더). 틱 사이는 걸어온 만큼 이어 그린다
    if (g.wv) for (const l of $.Sim.LANES3) for (const k of ['B', 'R']) for (const w of g.wv[l][k]) {
      const a = w.pp || w.p, px = a[0] + (w.p[0] - a[0]) * (g.over ? 1 : f), py = a[1] + (w.p[1] - a[1]) * (g.over ? 1 : f), n = Math.min(8, Math.ceil(w.n)), r = Math.max(1.6, R * .17);
      c.fillStyle = $.Sim.buffed(g, k, w.p) ? (k === 'B' ? '#a98bff' : '#c77dff') : k === 'B' ? '#7db8ff' : '#ff8d9b'; c.strokeStyle = 'rgba(5,8,14,.9)'; c.lineWidth = 1;   // 바론 버프 미니언은 보라색
      for (let i = 0; i < n; i++) { const o = this.MOFF[i]; c.beginPath(); c.arc(X(px + o[0]), Y(py + o[1]), i === 0 && w.sup ? r * 1.9 : r, 0, TAU); c.fill(); c.stroke(); }
    }
    // 협곡의 전령 (깔린 뒤 포탑으로 걸어간다)
    if (g.hu) for (const k of ['B', 'R']) { const h = g.hu[k]; if (!h) continue; const x = X(h.pos[0]), y = Y(h.pos[1]), r = Math.max(5, R * .55);
      c.fillStyle = k === 'B' ? '#8f6bff' : '#c25dff'; c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.font = `700 ${Math.round(r * 1.1)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('전', x, y + .5);
      c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x - r, y - r - 6, r * 2, 3); c.fillStyle = '#d9b3ff'; c.fillRect(x - r, y - r - 6, r * 2 * Math.max(0, h.hp), 3); }
    // 시야 보기: 한 팀을 고르면 그 팀 시야 밖은 어둡게, 안 보이는 상대는 숨긴다. 양 팀은 각 팀 시야를 옅은 색으로
    const vm = this.vmode, srcOf = (k: any) => typeof $.Vision !== 'undefined' ? $.Vision.sources(g, k) : [];
    if (vm === 'B' || vm === 'R') {
      const fog = this.fog ||= document.createElement('canvas'); if (fog.width !== c.canvas.width || fog.height !== c.canvas.height) { fog.width = c.canvas.width; fog.height = c.canvas.height; } const fc = fog.getContext('2d'); fc.setTransform(1, 0, 0, 1, 0, 0); fc.globalCompositeOperation = 'source-over'; fc.clearRect(0, 0, fog.width, fog.height);
      fc.setTransform(d * cm.s, 0, 0, d * cm.s, d * cm.tx, d * cm.ty); fc.fillStyle = 'rgba(2,4,10,.74)'; fc.fillRect(-cm.tx / cm.s, -cm.ty / cm.s, this.vw / cm.s, this.vh / cm.s); fc.globalCompositeOperation = 'destination-out';
      for (const [sx, sy, r] of srcOf(vm)) { const gx = X(sx), gy = Y(sy), rr = X(r), gd = fc.createRadialGradient(gx, gy, rr * .7, gx, gy, rr); gd.addColorStop(0, 'rgba(0,0,0,1)'); gd.addColorStop(1, 'rgba(0,0,0,0)'); fc.fillStyle = gd; fc.beginPath(); fc.arc(gx, gy, rr, 0, TAU); fc.fill(); }
      fc.globalCompositeOperation = 'source-over'; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(fog, 0, 0); c.restore();
    } else if (vm === 'all') {
      for (const k of ['B', 'R']) { c.fillStyle = `rgba(${col(k)},.07)`; for (const [sx, sy, r] of srcOf(k)) { c.beginPath(); c.arc(X(sx), Y(sy), X(r), 0, TAU); c.fill(); } }
    }
    // 와드: 노란 마름모(투명 와드, 남은 시간만큼 테두리) · 분홍 마름모(제어 와드). 한 팀 보기에서는 그 팀 와드 + 그 팀 시야 안의 상대 제어 와드만
    for (const w of g.wards || []) {
      if ((vm === 'B' || vm === 'R') && w.side !== vm && !(w.type === 'control' && typeof $.Vision !== 'undefined' && $.Vision.seen(g, vm, w.at))) continue;
      const x = X(w.at[0]), y = Y(w.at[1]), s = R * .55;
      c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.fillStyle = w.type === 'control' ? '#ff4fa3' : '#ffd84a'; c.strokeStyle = `rgb(${col(w.side)})`; c.lineWidth = 1.6; c.fillRect(-s / 2, -s / 2, s, s); c.strokeRect(-s / 2, -s / 2, s, s); c.restore();
      if (w.type === 'stealth') { const left = Math.max(0, Math.min(1, (w.until - now) / (w.until - w.t))); c.strokeStyle = 'rgba(255,216,74,.55)'; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, s * 1.15, -Math.PI / 2, -Math.PI / 2 + TAU * left); c.stroke(); }
    }
    const hide = (vm === 'B' || vm === 'R') && typeof $.Vision !== 'undefined' ? (p: any) => p.side !== vm && !$.Vision.seen(g, vm, p.pos) : () => false;
    const P = g.pl.map((p: any) => ({ p, pos: this.posAt(g, p, f) })).filter((o: any) => this.shown(g, o.p, f) && !hide(o.p));
    // 스킬 연출(하이라이트): 밀침 · 끌어당김은 맞은 선수를 잠깐 밀어 그리고, 띄움은 위로 띄운다
    const SK = (g.sk || []).filter((e: any) => (this.mode === 'hl' || e.kit) && now - e.t >= 0 && now - e.t < this.fxDur(e));   // 키트 챔피언 스킬은 전체 보기에서도
    for (const e of SK) {
      if (!['back', 'pull', 'up'].includes(e.cc)) continue;
      const a = now - e.t, env = Math.sin(Math.min(1, a / 1.1) * Math.PI);
      for (const o of P) {
        if (!e.hit.includes(g.pl.indexOf(o.p))) continue;
        if (e.cc === 'up') { o.lift = Math.max(o.lift || 0, env * R * 1.1); continue; }
        const src = e.kind === 'dash' || e.kind === 'init' ? e.to : e.from, d = $.Sim.dist(o.pos, src) || 1, k = (e.cc === 'back' ? 2.6 : -Math.min(2.2, d * .6)) * env;
        o.pos = [o.pos[0] + (o.pos[0] - src[0]) / d * k, o.pos[1] + (o.pos[1] - src[1]) / d * k];
      }
    }
    this.skillFx(c, g, SK, P, now, X, Y, R, col);
    const where = new Map(P.map((o: any) => [o.p, o.pos]));
    if (g.v3 && typeof $.Kit3 !== 'undefined') this.k3Paint(c, g, X, Y, R, col, where, vm, f);   // v3: 지역 · 벽 · 소환수 · 죽은 뒤 효과
    // 공격선: 이번 1초에 누가 누구를 쳤나 (원거리는 가늘고 길게, 근접은 굵고 짧게 보인다)
    c.lineCap = 'round';
    for (const { p, pos } of P) {
      const t = p.hitAt === g.t && p.hitTo && where.get(p.hitTo); if (!t) continue;
      c.strokeStyle = `rgba(${col(p.side)},${(.75 - f * .5).toFixed(2)})`; c.lineWidth = p.rng > 5 ? 1.6 : 2.6; c.beginPath(); c.moveTo(X(pos[0]), Y(pos[1])); c.lineTo(X(t[0]), Y(t[1])); c.stroke();
    }
    // 포탑: 깎인 체력 막대(외곽 포탑은 14분까지 방패 5칸) · 이번 1초에 쏜 포탑은 대상까지 노란 선
    if (g.tw) for (const k of ['B', 'R']) for (const tw of $.Sim.twList(g, k)) {
      const x = X(tw.pos[0]), y = Y(tw.pos[1]), st = g.tw[tw.key];
      if (tw.hp < 1) {
        const bw = R * 2, bh = Math.max(3, R * .2), bx = x - bw / 2, by = y - R * .95;
        c.fillStyle = 'rgba(5,8,14,.85)'; c.fillRect(bx - 1, by - 1, bw + 2, bh + 2); c.fillStyle = k === 'B' ? '#3b8cff' : '#ef4b5f'; c.fillRect(bx, by, bw * Math.max(0, tw.hp), bh);
        if (tw.i === 0 && g.t < 840) { c.fillStyle = 'rgba(5,8,14,.9)'; for (let i = 1; i < 5; i++) c.fillRect(bx + bw * i / 5 - .5, by, 1, bh); }
      }
      if (st && st.at === g.t && st.to) {
        const t = st.to.role ? where.get(st.to) : st.to.p; if (!t) continue;
        c.strokeStyle = `rgba(255,214,90,${(.95 - f * .6).toFixed(2)})`; c.lineWidth = st.to.role ? 2.6 : 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(X(t[0]), Y(t[1])); c.stroke();
        if (st.to.role) { c.strokeStyle = `rgba(255,120,60,${(.8 - f * .5).toFixed(2)})`; c.lineWidth = 2; c.beginPath(); c.arc(X(t[0]), Y(t[1]), R * 1.25, 0, TAU); c.stroke(); }
      }
    }
    // 챔피언: 아래쪽에 있는 선수가 위에 그려진다
    P.sort((a: any, b: any) => a.pos[1] - b.pos[1]);
    const R0 = R;
    for (const { p, pos, lift } of P) {
      const mega = p.c === 'Gnar' && p.form === 'M', R = mega ? R0 * 1.3 : R0;   // 메가 나르는 크게 (그림도 메가 나르)
      const x = X(pos[0]), y = Y(pos[1]) - (lift || 0), im = this.icon(p);
      // 부쉬에 숨어 상대가 못 보는 선수는 반투명 (한 팀 시야 보기에서는 아예 숨는다)
      c.globalAlpha = typeof $.Vision !== 'undefined' && vm !== 'B' && vm !== 'R' && $.Vision.bushAt(pos) >= 0 && !$.Vision.seen(g, p.side === 'B' ? 'R' : 'B', pos) ? .5 : 1;
      const k3s = g.v3 && p.k3 && typeof $.Kit3 !== 'undefined' ? this.k3State(g, p) : null; if (k3s) { c.globalAlpha *= k3s.alpha; this.k3Ring(c, k3s, x, y, R, TAU, now); }
      if (lift) { c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x, y + lift + R * .7, R * .8, R * .3, 0, 0, TAU); c.fill(); }
      // 키트 상태: 럼블 과열(붉은 주황) · 위험 상태(옅게) · 크산테 총공세(모래색)
      if (p.kit) { const ring = (p.kit.over || 0) > now ? '230,80,20,.45' : p.kit.allout > now ? '214,184,120,.4' : p.kit.heat >= 50 ? '255,154,60,.18' : null; if (ring) { c.fillStyle = `rgba(${ring})`; c.beginPath(); c.arc(x, y, R * 1.45, 0, TAU); c.fill(); } }
      if ((p.mega || 0) > now) { c.fillStyle = 'rgba(255,120,40,.28)'; c.beginPath(); c.arc(x, y, R * 1.45, 0, TAU); c.fill(); }
      c.save(); c.shadowColor = p.recall ? 'rgba(90,170,255,.9)' : 'rgba(0,0,0,.8)'; c.shadowBlur = p.recall ? 12 : 5; c.fillStyle = '#0b111d'; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill(); c.restore();
      if (im.complete && im.naturalWidth) { c.save(); c.beginPath(); c.arc(x, y, R - 1, 0, TAU); c.clip(); c.drawImage(im, x - R, y - R, R * 2, R * 2); c.restore(); }
      c.lineWidth = 2; c.strokeStyle = `rgb(${col(p.side)})`; c.beginPath(); c.arc(x, y, R - 1, 0, TAU); c.stroke();
      // 체력 막대
      const bw = R * 1.9, bh = Math.max(3, R * .22), bx = x - bw / 2, by = y + R + 2;
      c.fillStyle = 'rgba(5,8,14,.85)'; c.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      const hp = this.hpAt(g, p, f), shv = p.sh && p.sh.until > g.t ? p.sh.v : 0, hs = Math.max(1, hp + shv), hw = bw * Math.max(0, Math.min(1, hp)) / hs;
      c.fillStyle = hp > .5 ? '#4cd964' : hp > .25 ? '#f0b400' : '#ef4b5f'; c.fillRect(bx, by, hw, bh);
      const gry = g.v3 && this.hudF && (this.hudF.me.get(p) || {}).grey, gw = gry > 0 ? Math.min(bw - hw, bw * gry / hs) : 0; if (gw > 0) { c.fillStyle = 'rgba(165,170,180,.85)'; c.fillRect(bx + hw, by, gw, bh); }   // 회색 체력 (파이크 · 문도 W · 탐 켄치 · 세트 투지)
      if (shv > 0) { c.fillStyle = '#f4f6fb'; c.fillRect(bx + hw + gw, by, Math.min(bw - hw - gw, bw * shv / hs), bh); }   // 보호막
      if (p.kit && p.kit.allout > now) { c.fillStyle = 'rgba(120,110,95,.75)'; c.fillRect(bx + bw * .65, by, bw * .35, bh); c.fillStyle = '#d6b878'; c.fillRect(bx + bw * .65 - 1, by - 1, 2, bh + 2); }   // 총공세 체력 상한 65%
      if (k3s) this.k3Over(c, k3s, x, y, R, TAU);
      if (g.v3) { this.castMark(c, g, p, x, y, R, TAU, now, k3s); this.k3Marks(c, g, p, x, y, R, TAU, now); this.buffBadges(c, g, p, x, y, R, TAU); this.ultBadge(c, g, p, x, y, R, TAU); }
    }
    c.globalAlpha = 1;
    this.skillPops(c, g, SK, P, now, X, Y, R, col);
  },
  // ---------- v3 (Kit3) 전용 그림 ----------
  //  소환수 이름 → 표시 (글자 · 크기 · 모양). face: 시전자 얼굴을 반투명하게 (분신 · 그림자)
  K3U: {
    sold: ['병', .5], tibbers: ['티', .75], daisy: ['데', .75], maiden: ['처', .7], walker: ['구', .45], voidling: ['공', .4], tur: ['포', .5], apex: ['포', .65],
    tent: ['촉', .5], spl: ['거', .35], wolf: ['늑', .6], flag: ['깃', .5], box: ['상', .45], sentry: ['포', .45], pack: ['개', .4], pack2: ['개', .4],
    spit: ['꽃', .45], lash: ['덩', .45], keg: ['keg'], sph: ['orb'], dagger: ['blade'], clone: ['face'], decoy: ['face'], shadow: ['face'], rshadow: ['face'],
  },
  K3CC: [['suppress', '제압'], ['stasis', '경직'], ['knockup', '에어본'], ['stun', '기절'], ['polymorph', '변이'], ['sleep', '수면'], ['charm', '매혹'], ['taunt', '도발'], ['fear', '공포'], ['root', '속박'], ['silence', '침묵']],
  k3Paint(c: any, g: any, X: any, Y: any, R: any, col: any, where: any, vm: any, f: any = 1) {
    const K = $.Kit3, t = K.t(g), TAU = Math.PI * 2, seen = (side: any, pos: any) => !(vm === 'B' || vm === 'R') || side === vm || typeof $.Vision === 'undefined' || $.Vision.seen(g, vm, pos);
    // 화면 표(kits3/hud.js): 챔피언별 고유 상태 → 이번 그림에서 쓸 몫 (얼굴 · 표식은 뒤에서, 바닥 설치물은 여기서)
    const HU = (this.hudF = { me: new Map(), on: new Map() });
    // 토글 (애니비아 R · 아무무 W · 카서스 E · 스웨인 R): 켜져 있는 동안 그 범위
    for (const p of g.pl) {
      const k = p.k3; if (!k || p.dead || !k.tog) continue;
      for (const key of Object.keys(k.tog)) {
        if (!k.tog[key]) continue; const sk = K.kit(p).find((s2: any) => s2.key === key), T = sk && sk.k3 && sk.k3.toggle; if (!T || !T.rad) continue;
        const at = T.at === 'to' && k.togTo ? k.togTo : this.posAt(g, p, f); if (!seen(p.side, at)) continue;
        const x = X(at[0]), y = Y(at[1]), rr = X(T.rad / K.U), rgb = col(p.side);
        c.fillStyle = `rgba(${rgb},.14)`; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill(); c.strokeStyle = `rgba(${rgb},.75)`; c.lineWidth = 1.8; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.stroke();
      }
    }
    if (K.HUD) for (const p of g.pl) { const fn = p.k3 && K.HUD[p.c]; if (!fn) continue; let h: any; try { h = fn(p.k3, p, t, g) || {}; } catch (e: any) { continue; } HU.me.set(p, h);
      for (const o of h.on || []) { if (!o.q) continue; const L = HU.on.get(o.q) || []; L.push({ src: p, key: o.key, n: o.n, max: o.max, until: 1e9 }); HU.on.set(o.q, L); }
      for (const o of h.ground || []) {
        if (!o.p || !seen(p.side, o.p)) continue; const x = X(o.p[0]), y = Y(o.p[1]), rgb = o.col || col(p.side);
        if (o.kind === 'dot') { c.fillStyle = `rgba(${rgb},.9)`; c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, Math.max(2.5, R * (o.r || .22)), 0, TAU); c.fill(); c.stroke(); }
        else if (o.kind === 'ball') { const rr = R * .38, gr = c.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(1, 'rgba(210,160,60,.6)'); c.fillStyle = gr; c.beginPath(); c.arc(x, y + (o.on ? -R * 1.1 : 0), rr, 0, TAU); c.fill(); c.strokeStyle = `rgb(${col(p.side)})`; c.lineWidth = 1.5; c.stroke(); }
        else if (o.kind === 'smoke') { const rr = X(o.r || 2); c.fillStyle = 'rgba(150,160,180,.32)'; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill(); }
        else if (o.kind === 'ring') { const src = o.key && this.skIcon(g, p.c, o.key), im = src && this.simg(src), rr = R * (o.r || .45); c.fillStyle = `rgba(${rgb},.9)`; c.beginPath(); c.arc(x, y, rr + 1.5, 0, TAU); c.fill(); if (im && im.complete && im.naturalWidth) { c.save(); c.beginPath(); c.arc(x, y, rr, 0, TAU); c.clip(); c.drawImage(im, x - rr, y - rr, rr * 2, rr * 2); c.restore(); } }
        else if (o.kind === 'face') { this.face(c, o.c || p.c, x, y, R * .8, `rgba(${col(p.side)},.85)`, o.faint ? .3 : .5); c.setLineDash([3, 3]); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, R * .95, 0, TAU); c.stroke(); c.setLineDash([]); }
      }
    }
    const posOf = (p: any) => where.get(p) || p.pos;
    // 벽 (애니비아 W · 탈리야 R · 오른 기둥 등): 굵은 얼음 · 돌 띠
    for (const w of g.k3w || []) {
      if (w.until <= t) continue;
      const [p0, p1] = K.wallEnds(w), al = Math.min(1, (w.until - t) / .5);
      const ln = (w2: any, st: any) => { c.strokeStyle = st; c.lineWidth = w2; c.beginPath(); c.moveTo(X(p0[0]), Y(p0[1])); c.lineTo(X(p1[0]), Y(p1[1])); c.stroke(); };
      c.lineCap = 'round'; ln(R * .95, `rgba(8,10,16,${.85 * al})`); ln(R * .78, `rgba(${col(w.side)},${al})`); ln(R * .5, `rgba(${w.ornn ? '196,150,110' : '205,225,250'},${al})`);   // 검은 테 · 팀 색 · 돌(오른 기둥) / 얼음
    }
    // 지역 (장판 · 오라 · 늑대 영역 등): 팀 색 원, 끝나 갈수록 옅게. ghost: 죽은 챔피언이 남아 움직이는 몫 (사이온 패시브)
    for (const z of g.k3z || []) {
      if (z.until <= t) continue;
      if (z.Z.unit && (z.Z.unit.until <= t || z.Z.unit.hp <= 0)) continue;
      if (z.Z.show === 0) {   // 판정만 하는 넓은 지역은 원을 그리지 않고, 실제 모양(덫 · 불길 선)만
        const zal = Math.min(1, (z.until - t) / .6), rgb = col(z.a.side);
        if (z.Z.marks) for (const m of z.Z.marks() || []) { if (!seen(z.a.side, m.p)) continue; const mx = X(m.p[0]), my = Y(m.p[1]), mr = Math.max(R * .3, X(m.r / K.U)); c.fillStyle = `rgba(${rgb},${.35 * zal})`; c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fill(); c.strokeStyle = `rgba(255,255,255,${.8 * zal})`; c.lineWidth = 1.4; c.stroke(); }
        const sg = z.Z.seg && z.Z.seg(z); if (sg && seen(z.a.side, sg[0])) { c.save(); c.lineCap = 'round'; c.strokeStyle = `rgba(255,120,40,${.35 * zal})`; c.lineWidth = Math.max(4, X(sg[2] / K.U)); c.beginPath(); c.moveTo(X(sg[0][0]), Y(sg[0][1])); c.lineTo(X(sg[1][0]), Y(sg[1][1])); c.stroke(); c.restore(); }
        continue;
      }
      const at = z.Z.unit ? z.Z.unit.pos : z.at || posOf(z.a), x = X(at[0]), y = Y(at[1]), al = Math.min(1, (z.until - t) / .6), side = z.a.side;
      if (!seen(side, at)) continue;
      if (z.Z.ghost) {
        const left = Math.max(0, Math.min(1, (z.until - t) / (z.Z.dur || 6)));
        c.save(); c.globalAlpha = .45 + .2 * al; c.fillStyle = 'rgba(150,160,190,.35)'; c.beginPath(); c.arc(x, y, R * 1.5, 0, TAU); c.fill(); c.restore();
        this.face(c, z.a.c, x, y, R * 1.05, 'rgba(190,200,225,.95)', .62 * al + .1);
        c.strokeStyle = `rgba(${col(side)},.95)`; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, R * 1.3, -Math.PI / 2, -Math.PI / 2 + TAU * left); c.stroke();
        c.font = `700 ${Math.round(R * .62)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.8)'; c.fillStyle = '#e6ebff';
        c.strokeText(z.Z.ghost === 1 ? '부활' : z.Z.ghost, x, y - R * 1.75); c.fillText(z.Z.ghost === 1 ? '부활' : z.Z.ghost, x, y - R * 1.75);
        continue;
      }
      const rr = X((z.Z.show || z.Z.rad || 300) / K.U); if (rr > X(25)) continue;   // 맵 절반을 덮는 지역은 그리지 않는다
      if (z.Z.look === 'cone') {   // 부채꼴 (코르키 E · 럼블 Q): 지금 바라보는 쪽으로
        const fc = K.facing(g, z.a), an = Math.atan2(fc[1], fc[0]), h = (z.Z.ang || 30) * Math.PI / 180, rgb = col(side);
        c.fillStyle = `rgba(255,150,60,${.22 * al})`; c.strokeStyle = `rgba(${rgb},${.7 * al})`; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y); c.arc(x, y, rr, an - h, an + h); c.closePath(); c.fill(); c.stroke();
        continue;
      }
      if (z.Z.look === 'ring') {   // 고리 (아칼리 패시브): 금빛 점선 테두리만
        c.save(); c.setLineDash([R * .4, R * .25]); c.strokeStyle = `rgba(255,214,110,${.85 * al})`; c.lineWidth = 2.2; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.stroke(); c.restore();
        continue;
      }
      if (z.Z.look === 'smoke') {   // 연막 (아칼리 장막): 회색 구름 덩어리
        c.save(); c.globalAlpha = .75 * al;
        for (let i = 0; i < 7; i++) { const an = i * TAU / 7 + t * .3, ox = x + Math.cos(an) * rr * .45, oy = y + Math.sin(an) * rr * .45, gr = c.createRadialGradient(ox, oy, 0, ox, oy, rr * .65); gr.addColorStop(0, 'rgba(150,160,175,.55)'); gr.addColorStop(1, 'rgba(110,120,140,0)'); c.fillStyle = gr; c.beginPath(); c.arc(ox, oy, rr * .65, 0, TAU); c.fill(); }
        c.fillStyle = 'rgba(140,150,165,.35)'; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill(); c.restore();
        continue;
      }
      const ally = z.Z.ally && !(z.Z.fx || []).length, rgb = ally ? '120,230,170' : col(side);
      c.fillStyle = `rgba(${rgb},${.13 * al})`; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill();
      c.setLineDash([R * .35, R * .25]); c.strokeStyle = `rgba(${rgb},${.6 * al})`; c.lineWidth = 1.4; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.stroke(); c.setLineDash([]);
    }
    // 소환수 · 설치물
    for (const p of g.pl) {
      const k = p.k3; if (!k) continue;
      // 자이라 씨앗: 작은 초록 점
      for (const s of k.sd || []) { if (s.until <= t || !seen(p.side, s.pos)) continue; c.fillStyle = 'rgba(120,200,90,.9)'; c.strokeStyle = `rgb(${col(p.side)})`; c.lineWidth = 1; c.beginPath(); c.arc(X(s.pos[0]), Y(s.pos[1]), R * .2, 0, TAU); c.fill(); c.stroke(); }
      for (const u of k.units || []) {
        if (u.until <= t || u.hp <= 0 || !u.pos || !seen(p.side, u.pos)) continue;
        const up = this.tr4(g, u) ? this.posAt(g, u, f) : u.pos;
        const [lab, sz] = this.K3U[u.name] || [String(u.name || '?')[0]!.toUpperCase(), .45], x = X(up[0]), y = Y(up[1]), al = Math.min(1, (u.until - t) / .5);
        if (lab === 'face') { this.face(c, p.c, x, y, R * .85, `rgba(${col(p.side)},.9)`, .5 * al); c.setLineDash([3, 3]); c.strokeStyle = `rgba(255,255,255,${.6 * al})`; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, R * 1.02, 0, TAU); c.stroke(); c.setLineDash([]); continue; }
        if (lab === 'orb') { const gr = c.createRadialGradient(x, y, 0, x, y, R * .42); gr.addColorStop(0, `rgba(235,200,255,${al})`); gr.addColorStop(1, `rgba(150,70,220,${.25 * al})`); c.fillStyle = gr; c.beginPath(); c.arc(x, y, R * .42, 0, TAU); c.fill(); continue; }
        if (lab === 'blade') { const air = u.land && u.land > t; c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.globalAlpha = air ? .45 : .95; c.shadowColor = `rgba(${col(p.side)},1)`; c.shadowBlur = 6; c.fillStyle = '#eef2f8'; c.strokeStyle = `rgb(${col(p.side)})`; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -R * .7); c.lineTo(R * .16, R * .25); c.lineTo(-R * .16, R * .25); c.closePath(); c.fill(); c.stroke(); c.fillStyle = `rgb(${col(p.side)})`; c.fillRect(-R * .26, R * .25, R * .52, R * .12); c.fillRect(-R * .07, R * .37, R * .14, R * .3); c.restore(); continue; }   // 카타리나 단검 (날아가는 중이면 옅게)
        if (lab === 'keg') { c.fillStyle = `rgba(150,96,48,${al})`; c.strokeStyle = `rgb(${col(p.side)})`; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, R * .38, 0, TAU); c.fill(); c.stroke(); c.strokeStyle = 'rgba(40,24,10,.9)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x - R * .38, y); c.lineTo(x + R * .38, y); c.stroke(); continue; }
        // 소환수: 그 소환수를 부른 스킬 아이콘 (궁이면 크게 + 금테), 아이콘이 없으면 글자
        const ult = u.key && u.key[0] === 'R', r = R * (ult ? Math.max(sz, .7) : sz), src = u.key && this.skIcon(g, u.c || p.c, u.key), im = src && this.simg(src), ok = im && im.complete && im.naturalWidth;
        c.save(); c.globalAlpha = al; c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 4; c.fillStyle = `rgba(${col(p.side)},.92)`; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.restore();
        if (ok) { c.save(); c.globalAlpha = al; c.beginPath(); c.arc(x, y, r - 1, 0, TAU); c.clip(); c.drawImage(im, x - r, y - r, r * 2, r * 2); c.restore(); }
        c.strokeStyle = ult ? `rgba(255,213,74,${al})` : `rgba(${col(p.side)},${al})`; c.lineWidth = ult ? 2.4 : 1.8; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
        if (!ok) { c.font = `800 ${Math.round(r * 1.15)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = `rgba(255,255,255,${al})`; c.fillText(lab, x, y + .5); }
        if (u.hp < 1 && u.S && u.S.tank !== false) { const bw = r * 2; c.fillStyle = 'rgba(5,8,14,.85)'; c.fillRect(x - r, y + r + 1, bw, 2.5); c.fillStyle = '#4cd964'; c.fillRect(x - r, y + r + 1, bw * Math.max(0, u.hp), 2.5); }
      }
    }
  },
  // 챔피언 몸의 상태: 사후 활동(카서스 · 코그모) · 경직(존야 · 부활 알) · 죽지 않음 · 대상 지정 불가 · 위장 · 군중 제어
  k3State(g: any, p: any) {
    const K = $.Kit3, t = K.t(g), L = K.live(p, t), has = (ty: any) => L.find((x: any) => x.type === ty), k = p.k3, o: Dict = { alpha: 1 };
    if (k.zomb) { o.zomb = 1; o.alpha = .55; }
    const st = has('stasis'); if (st) o.stasis = String(st.id || '').startsWith('rev:') ? st.id.slice(4) || 'rev' : 'z';
    const nd = has('nodie'); if (nd && !o.zomb) o.nodie = 1;
    if (L.some((x: any) => x.type === 'revive' && x.id === 'zilR')) o.zil = 1;
    if (!o.zomb && !o.stasis && has('untarget')) o.alpha = .55;
    if (has('unseen')) o.alpha = Math.min(o.alpha, .4);
    if (has('stealth')) o.alpha = Math.min(o.alpha, .45);   // 은신 (아칼리 장막 · 이블린 등): 흐리게
    if (!o.stasis) for (const [ty, nm] of this.K3CC) if (has(ty)) { o.cc = nm; break; }
    if (has('unstop')) o.unst = 1;
    if (has('invuln')) o.inv = 1;
    if (has('sshield')) o.ssh = 1;
    return o;
  },
  k3Ring(c: any, s: any, x: any, y: any, R: any, TAU: any, now: any) {
    if (s.zomb) { c.save(); c.globalAlpha = 1; c.fillStyle = 'rgba(150,140,210,.3)'; c.beginPath(); c.arc(x, y, R * 1.5, 0, TAU); c.fill(); c.restore(); }
    if (s.nodie) { c.save(); c.globalAlpha = 1; c.setLineDash([4, 3]); c.strokeStyle = 'rgba(255,90,60,.9)'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, R * 1.35, 0, TAU); c.stroke(); c.restore(); }
    if (s.zil) { c.save(); c.globalAlpha = 1; c.translate(x, y); c.rotate(now * 2); c.setLineDash([R * .3, R * .2]); c.strokeStyle = 'rgba(255,214,110,.9)'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, R * 1.4, 0, TAU); c.stroke(); c.restore(); }
  },
  k3Over(c: any, s: any, x: any, y: any, R: any, TAU: any) {
    c.save(); c.globalAlpha = 1;
    if (s.stasis === 'egg') {   // 애니비아 알
      c.fillStyle = 'rgba(175,225,255,.88)'; c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, R * .85, R * 1.1, 0, 0, TAU); c.fill(); c.stroke();
      c.strokeStyle = 'rgba(90,160,220,.8)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - R * .5, y - R * .1); c.lineTo(x - R * .15, y + R * .15); c.lineTo(x + R * .15, y - R * .15); c.lineTo(x + R * .5, y + R * .1); c.stroke();
    } else if (s.stasis === 'zacP') {   // 자크 세포 분열: 초록 덩어리 넷
      c.fillStyle = 'rgba(110,210,90,.9)'; c.strokeStyle = 'rgba(30,90,30,.9)'; c.lineWidth = 1;
      for (let i = 0; i < 4; i++) { const an = i * Math.PI / 2 + Math.PI / 4; c.beginPath(); c.arc(x + Math.cos(an) * R * .95, y + Math.sin(an) * R * .95, R * .38, 0, TAU); c.fill(); c.stroke(); }
    } else if (s.stasis) {   // 경직 (존야 · 바드 궁 · 부활 직후): 금빛 덮개
      c.fillStyle = 'rgba(255,212,90,.38)'; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill(); c.strokeStyle = 'rgba(255,220,120,.95)'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, R + 1, 0, TAU); c.stroke();
    }
    const tag = s.zomb ? '사후' : s.stasis && s.stasis !== 'z' ? '부활' : s.cc;
    if (tag) { c.font = `700 ${Math.round(R * .58)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.85)'; c.fillStyle = s.zomb ? '#d8d0ff' : s.stasis ? '#ffe08a' : '#ffffff'; c.strokeText(tag, x, y - R * 1.45); c.fillText(tag, x, y - R * 1.45); }
    c.restore();
  },
  // 스킬 효과: 돌진 꼬리 · 도주 · 직선 · 원형 · 부채꼴 · 대상 · 전역 · 팀원 버프 · 본인 버프 · 묶음
  // 스킬 아이콘 주소 (키트 → 챔피언 자료)
  skIcon(g: any, c: any, key: any) {
    const k = (key || 'R')[0], ch = (typeof $.Champions !== 'undefined' && $.Champions.byId[c]) || {}, sp = k === 'P' ? ch.passive : (ch.spells || []).find((x: any) => x.key === k);
    return (sp && sp.icon) || '';
  },
  // 시전 표시 (v3): 차징 — 얼굴 둘레에 차오르는 흰 고리 · 저지 불가 — 주황 굵은 테 + '저지불가' (상태이상 글자가 없을 때)
  //  상태가 1초보다 짧아 틱 끝에서는 안 보이므로 시전 기록(g.sk의 chg · unst)으로 그린다
  castMark(c: any, g: any, p: any, x: any, y: any, R: any, TAU: any, now: any, k3s: any) {
    const i = g.pl.indexOf(p), SK = g.sk || []; let ch: any = null, un = 0;
    for (let j = SK.length - 1; j >= 0 && j >= SK.length - 60; j--) {
      const e = SK[j]; if (e.i !== i || e.t > now) continue; if (now - e.t > 6) break;
      if (e.chg && !ch && now < e.t + e.chg) ch = (now - e.t) / e.chg;
      if (e.unst && now < e.t + e.unst) un = 1;
    }
    if (k3s && k3s.unst) un = 1;
    if (k3s && k3s.inv) { c.save(); c.strokeStyle = 'rgba(255,236,150,.95)'; c.lineWidth = 3.5; c.shadowColor = 'rgba(255,230,120,1)'; c.shadowBlur = 10; c.beginPath(); c.arc(x, y, R + 3, 0, TAU); c.stroke(); c.restore();
      if (!k3s.cc) { c.font = `700 ${Math.round(R * .52)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.85)'; c.fillStyle = '#ffe680'; c.strokeText('무적', x, y - R * 2.05); c.fillText('무적', x, y - R * 2.05); } un = 0; }
    if (k3s && k3s.ssh) { c.save(); c.strokeStyle = 'rgba(215,170,255,.95)'; c.lineWidth = 2.5; c.setLineDash([R * .3, R * .15]); c.beginPath(); c.arc(x, y, R + 4, 0, TAU); c.stroke(); c.restore(); }   // 주문 보호막
    if (un) { c.save(); c.strokeStyle = 'rgba(255,150,40,.95)'; c.lineWidth = 3.5; c.shadowColor = 'rgba(255,150,40,.9)'; c.shadowBlur = 8; c.beginPath(); c.arc(x, y, R + 2.5, 0, TAU); c.stroke(); c.restore();
      if (!(k3s && (k3s.cc || k3s.zomb || k3s.stasis))) { c.font = `700 ${Math.round(R * .52)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.85)'; c.fillStyle = '#ffb04a'; c.strokeText('저지불가', x, y - R * 2.05); c.fillText('저지불가', x, y - R * 2.05); } }
    if (ch != null) { c.save(); c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, R + 5.5, 0, TAU); c.stroke(); c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, R + 5.5, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, ch)); c.stroke(); c.restore(); }
  },
  // 표식 · 강화 평타 (v3, 모든 챔피언 공통)
  //  표식(k3.mk): 맞은 챔피언 얼굴 왼쪽 위에 남긴 스킬 아이콘 + 중첩 수 (아칼리 E · 브랜드 · 베인 W …). 남은 시간이 1초 안이면 깜빡
  //  강화 평타(k3.next · k3.emp): 얼굴 둘레 금빛 고리 + 아래 왼쪽에 그 스킬 아이콘
  k3Marks(c: any, g: any, p: any, x: any, y: any, R: any, TAU: any, now: any) {
    const k = p.k3; if (!k) return;
    const t = typeof $.Kit3 !== 'undefined' ? $.Kit3.t(g) : g.t, HU = this.hudF || { me: new Map(), on: new Map() }, h = HU.me.get(p) || {};
    const ms = [...Object.values(k.mk || {}).filter((m: any) => m.until > t && m.n > 0 && m.src && !m.src.dead), ...(HU.on.get(p) || [])].slice(0, 3);
    ms.forEach((m: any, j: any) => {
      const r = R * .36, mx = x - R * .78 - j * r * 1.7, my = y - R * .78, src = this.skIcon(g, m.src.c, m.key || 'P'), im = src && this.simg(src), ok = im && im.complete && im.naturalWidth;
      const al = m.until - t < 1 ? .45 + .45 * Math.abs(Math.sin(now * 8)) : 1;
      c.save(); c.globalAlpha = al; c.fillStyle = `rgba(${m.src.side === 'B' ? '70,140,255' : '235,75,90'},.95)`; c.beginPath(); c.arc(mx, my, r + 1.5, 0, TAU); c.fill();
      if (ok) { c.beginPath(); c.arc(mx, my, r, 0, TAU); c.clip(); c.drawImage(im, mx - r, my - r, r * 2, r * 2); }
      c.restore();
      if (m.n > 1 || (m.max && m.max > 1)) { c.font = `800 ${Math.round(R * .42)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.9)'; c.fillStyle = '#fff'; c.strokeText(m.n, mx, my + r * 1.25); c.fillText(m.n, mx, my + r * 1.25); }
    });
    const nx = (k.next || []).find((n: any) => n.until > t && n.n > 0) || (k.emp && k.emp.until > t ? k.emp : null) || (h.emp ? { key: typeof h.emp === 'string' ? h.emp : 'P' } : null);
    // 화면 표: 중첩 숫자 (오른쪽 아래) · 자원 막대 (체력 막대 아래) · 폼 글자
    if (h.n != null && h.n !== 0) {
      const r = Math.max(5, R * .34), bx = x + R * .85, by = y + R * .72, src = h.nKey && this.skIcon(g, p.vgC || p.c, h.nKey), im = src && this.simg(src), full = h.nMax && h.n >= h.nMax;
      c.save(); c.fillStyle = full ? 'rgba(255,214,110,.95)' : 'rgba(5,8,14,.92)'; c.beginPath(); c.arc(bx, by, r + 1.5, 0, TAU); c.fill(); if (im && im.complete && im.naturalWidth) { c.globalAlpha = .55; c.beginPath(); c.arc(bx, by, r, 0, TAU); c.clip(); c.drawImage(im, bx - r, by - r, r * 2, r * 2); } c.restore();
      c.font = `800 ${Math.round(r * 1.25)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.9)'; c.fillStyle = full ? '#ffe680' : '#fff'; const tx = String(Math.round(h.n)); c.strokeText(tx, bx, by + .5); c.fillText(tx, bx, by + .5);
    }
    const bw = R * 1.9, bh = Math.max(3, R * .22), rby = y + R + 2 + bh + 2;
    if (h.res && h.res[1]) { c.fillStyle = 'rgba(5,8,14,.85)'; c.fillRect(x - bw / 2 - 1, rby - 1, bw + 2, Math.max(2, bh * .6) + 2); c.fillStyle = `rgb(${h.res[2] || '230,200,90'})`; c.fillRect(x - bw / 2, rby, bw * Math.max(0, Math.min(1, h.res[0] / h.res[1])), Math.max(2, bh * .6)); }
    if (h.form) { c.font = `700 ${Math.round(R * .42)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'top'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.85)'; c.fillStyle = '#cfe3ff'; const fy = rby + (h.res ? bh + 2 : 0); c.strokeText(h.form, x, fy); c.fillText(h.form, x, fy); }
    if (nx) {
      c.save(); c.strokeStyle = `rgba(255,214,110,${.6 + .35 * Math.abs(Math.sin(now * 5))})`; c.lineWidth = 2.5; c.shadowColor = 'rgba(255,200,80,.9)'; c.shadowBlur = 7; c.beginPath(); c.arc(x, y, R + 1.5, 0, TAU); c.stroke(); c.restore();
      const src = this.skIcon(g, p.vgC || p.c, nx.key || 'P'), im = src && this.simg(src), r = R * .32, bx = x - R * .8, by = y + R * .55;
      if (im && im.complete && im.naturalWidth) { c.save(); c.fillStyle = 'rgba(255,214,110,.95)'; c.beginPath(); c.arc(bx, by, r + 1.5, 0, TAU); c.fill(); c.beginPath(); c.arc(bx, by, r, 0, TAU); c.clip(); c.drawImage(im, bx - r, by - r, r * 2, r * 2); c.restore(); }
    }
  },
  // 궁 효과가 남아 있으면 얼굴 오른쪽 위에 궁 아이콘 + 남은 시간 원 (올라프 R처럼 늘어나면 원이 다시 찬다)
  ultBadge(c: any, g: any, p: any, x: any, y: any, R: any, TAU: any) {
    const L = typeof $.Kit3 !== 'undefined' && $.Kit3.ultLeft(g, p); if (!L) return;
    const src = this.skIcon(g, p.vgC || p.c, 'R'), r = Math.max(7, R * .5), bx = x + R * .82, by = y - R * .82, q = Math.max(0, Math.min(1, L[0] / L[1]));
    c.save(); c.fillStyle = 'rgba(5,8,14,.9)'; c.beginPath(); c.arc(bx, by, r + 2.5, 0, TAU); c.fill();
    const im = src && this.simg(src);
    c.beginPath(); c.arc(bx, by, r, 0, TAU); c.clip();
    if (im && im.complete && im.naturalWidth) c.drawImage(im, bx - r, by - r, r * 2, r * 2); else { c.fillStyle = '#6a4bd0'; c.fill(); }
    c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.moveTo(bx, by); c.arc(bx, by, r, -Math.PI / 2 + TAU * q, -Math.PI / 2 + TAU); c.closePath(); c.fill();   // 지나간 몫은 어둡게
    c.restore();
    c.lineWidth = 2.2; c.strokeStyle = '#ffd54a'; c.beginPath(); c.arc(bx, by, r + 1.2, -Math.PI / 2, -Math.PI / 2 + TAU * q); c.stroke();
    c.font = `700 ${Math.max(8, r * .9)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 2.5; c.strokeStyle = 'rgba(0,0,0,.85)'; const tx = L[0] >= 10 ? Math.round(L[0]) : L[0].toFixed(1);
    c.strokeText(tx, bx, by + r + 6); c.fillStyle = '#ffe680'; c.fillText(tx, bx, by + r + 6);
  },
  // Q · W · E 자기 강화 (잭스 E · 코그모 W · 시비르 W …): 얼굴 오른쪽에 작은 아이콘 + 남은 시간 고리 (청록)
  buffBadges(c: any, g: any, p: any, x: any, y: any, R: any, TAU: any) {
    // 재시전 가능 (아칼리 R2 · 리 신 Q2 …): 얼굴 왼쪽에 그 스킬 아이콘 + 단계 숫자 + 남은 창 (흰 고리, 아직 못 쓰면 흐리게)
    const RC = typeof $.Kit3 !== 'undefined' && $.Kit3.recastLeft ? $.Kit3.recastLeft(g, p) : [];
    RC.forEach(([key, st, left, tot, ok]: any, i: any) => {
      const r = Math.max(6, R * .4), bx = x - R * 1.15, by = y - R * .1 + i * r * 2.5, q = Math.max(0, Math.min(1, left / tot)), src = this.skIcon(g, p.vgC || p.c, key), im = src && this.simg(src);
      c.save(); c.globalAlpha = ok ? 1 : .5; c.fillStyle = 'rgba(5,8,14,.92)'; c.beginPath(); c.arc(bx, by, r + 2, 0, TAU); c.fill(); c.beginPath(); c.arc(bx, by, r, 0, TAU); c.clip();
      if (im && im.complete && im.naturalWidth) c.drawImage(im, bx - r, by - r, r * 2, r * 2); else { c.fillStyle = '#556'; c.fill(); }
      c.restore(); c.save(); c.globalAlpha = ok ? 1 : .5;
      c.lineWidth = 2; c.strokeStyle = '#ffffff'; c.beginPath(); c.arc(bx, by, r + 1.2, -Math.PI / 2, -Math.PI / 2 + TAU * q); c.stroke();
      c.font = `800 ${Math.round(r * 1.05)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.9)'; c.fillStyle = '#fff'; c.strokeText(st, bx + r * .75, by + r * .7); c.fillText(st, bx + r * .75, by + r * .7); c.restore();
    });
    const L = typeof $.Kit3 !== 'undefined' && $.Kit3.buffLeft ? $.Kit3.buffLeft(g, p) : []; if (!L.length) return;
    L.forEach(([key, left, tot]: any, i: any) => {
      const r = Math.max(5, R * .34), bx = x + R * 1.05, by = y + R * .05 + i * r * 2.5, q = Math.max(0, Math.min(1, left / tot)), src = this.skIcon(g, p.vgC || p.c, key), im = src && this.simg(src);
      c.save(); c.fillStyle = 'rgba(5,8,14,.9)'; c.beginPath(); c.arc(bx, by, r + 2, 0, TAU); c.fill(); c.beginPath(); c.arc(bx, by, r, 0, TAU); c.clip();
      if (im && im.complete && im.naturalWidth) c.drawImage(im, bx - r, by - r, r * 2, r * 2); else { c.fillStyle = '#2a8a9a'; c.fill(); }
      c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.moveTo(bx, by); c.arc(bx, by, r, -Math.PI / 2 + TAU * q, -Math.PI / 2 + TAU); c.closePath(); c.fill(); c.restore();
      c.lineWidth = 1.8; c.strokeStyle = '#5fe0e8'; c.beginPath(); c.arc(bx, by, r + 1, -Math.PI / 2, -Math.PI / 2 + TAU * q); c.stroke();
    });
  },
  simg(src: any) { const m = (this.sims ||= new Map()); let im = m.get(src); if (!im) { im = new Image(); im.src = src; m.set(src, im); } return im; },
  // 스킬 연출 시간 (게임 초): 채널링 · 장판은 그만큼 길게
  fxDur(e: any) {
    if (e.hop) return .8;
    const b = e.key === 'R' ? 2.4 : 1.6, f = e.fx, te = e.tele || 0; if (!f) return b + te;   // tele: 모으는 시간만큼 뒤에 터진다
    return te + Math.max(b, f.ch ? f.ch / 2 + 1 : 0, f.z ? f.z / 2 + .8 : 0, this.flyT(e) + .8);
  },
  // 투사체 비행 시간 (엔진 초 = 실제 초 ÷ 2): 실제 속도 그대로. 예전에는 0.9초에서 잘라 맵을 가로지르는 궁도 한순간에 닿아 보였다
  flyT(e: any) { const f = e.fx; if (!f || !f.spd || !e.from || !e.to) return 0; return Math.max(.06, Math.hypot(e.to[0] - e.from[0], e.to[1] - e.from[1]) * 150 / f.spd / 2); },
  // 스킬 효과 (수치 연출, data/skill-fx.json): 실제 사거리 · 폭 · 반경 · 각도 · 투사체 속도 · 발사 수 · 채널링 · 장판 · 돌진 · 순간이동 · 회피
  //  게임 단위 150 = 맵 1. 엔진 1초 ≈ 실제 2초라 투사체 비행 · 채널링 시간은 절반으로
  skillFx(c: any, g: any, SK: any, P: any, now: any, X: any, Y: any, R: any, col: any) {
    if (!SK.length) return;
    const TAU = Math.PI * 2, U = 150, posOf = (i: any) => { const o = P.find((o: any) => o.p === g.pl[i]); return o && o.pos; };
    const KC: Dict = { atk: null, dash: null, init: '255,196,70', esc: '235,240,255', ally: '90,230,140', self: '255,226,110' };
    const LEG: Dict = { line: 'line', circle: 'circle', cone: 'cone', target: 'target', global: 'global' };
    c.save(); c.lineCap = 'round';
    for (const e of SK) {
      const a0 = now - e.t, te = e.tele || 0;
      if (te && a0 < te && e.tline) {   // 직선으로 모으는 중: 쏠 방향 띠(점선 테두리) + 앞으로 차오른다
        const pl0 = g.pl[e.i], me0 = posOf(e.i) || e.from, dx = e.to[0] - me0[0], dy = e.to[1] - me0[1], L0 = Math.hypot(dx, dy) || 1, len = e.tline[0] / U, ux = dx / L0, uy = dy / L0, rgb0 = e.col || col(pl0.side), pr = a0 / te;
        const x0 = X(me0[0]), y0 = Y(me0[1]), ww = Math.max(4, X(e.tline[1] / U) * 2);
        c.lineCap = 'butt'; c.strokeStyle = `rgba(${rgb0},.28)`; c.lineWidth = ww; c.beginPath(); c.moveTo(x0, y0); c.lineTo(X(me0[0] + ux * len), Y(me0[1] + uy * len)); c.stroke();
        c.strokeStyle = `rgba(${rgb0},${.4 + .35 * pr})`; c.beginPath(); c.moveTo(x0, y0); c.lineTo(X(me0[0] + ux * len * pr), Y(me0[1] + uy * len * pr)); c.stroke(); c.lineCap = 'round';
        continue;
      }
      if (te && a0 < te) {   // 모으는 중: 범위 테두리(점선) + 안쪽이 차오른다
        const pl0 = g.pl[e.i], cen = e.tself ? (posOf(e.i) || e.from) : e.to, cx = X(cen[0]), cy = Y(cen[1]), rr = X(e.trad / U), rgb0 = e.col || col(pl0.side), pr = a0 / te;
        c.fillStyle = `rgba(${rgb0},.10)`; c.beginPath(); c.arc(cx, cy, rr, 0, TAU); c.fill();
        c.fillStyle = `rgba(${rgb0},${.12 + .2 * pr})`; c.beginPath(); c.arc(cx, cy, rr * pr, 0, TAU); c.fill();
        c.setLineDash([R * .3, R * .2]); c.strokeStyle = `rgba(${rgb0},.9)`; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, rr, 0, TAU); c.stroke(); c.setLineDash([]);
        continue;
      }
      const a = a0 - te, dur = this.fxDur(e) - te, q = a / dur, al = Math.min(1, Math.max(0, 1 - q) * (e.kit ? 1.5 : 1)), me = posOf(e.i) || e.from, pl = g.pl[e.i];
      const rgb = e.col || KC[e.kind] || col(pl.side), big = e.key === 'R' ? 1.3 : 1, f = e.fx;
      const S = e.wall ? 'wall' : f ? f.s : (e.kind === 'dash' || e.kind === 'esc' || (e.kind === 'init' && !e.shape)) ? 'dash' : e.kind === 'self' ? 'self' : LEG[e.shape] || 'target';
      const fr = e.from, fx = X(fr[0]), fy = Y(fr[1]), dxm = e.to[0] - fr[0], dym = e.to[1] - fr[1], Lm = Math.hypot(dxm, dym) || 1, ux = dxm / Lm, uy = dym / Lm;
      const rngM = f && f.r ? Math.min(40, f.r / U) : 8, Rr = X(rngM);
      const tt = f && f.spd ? this.flyT(e) : .12;   // 비행 시간 (실제 속도)
      const chE = f && f.ch ? f.ch / 2 : 0, n = f && f.n ? f.n : chE ? Math.max(2, Math.round(f.ch * 1.5)) : 1;
      const hitPos = (e.hit || []).map(posOf).filter(Boolean);
      // 채널링: 시전자 주변이 맥박치듯 (그동안 제자리)
      if (chE && a < chE) { c.strokeStyle = `rgba(${rgb},${.7})`; c.lineWidth = 2; c.beginPath(); c.arc(X(me[0]), Y(me[1]), R * (1.35 + Math.sin(a * 12) * .12), 0, TAU); c.stroke(); }
      if (e.kind === 'ally' && e.ally && e.ally.length) {
        e.ally.forEach((i: any) => { const p = posOf(i); if (!p) return; c.strokeStyle = `rgba(${rgb},${.85 * al})`; c.lineWidth = 2.5; c.beginPath(); c.arc(X(p[0]), Y(p[1]), R * (1.25 + Math.sin(a * 8) * .08) * big, 0, TAU); c.stroke();
          c.fillStyle = `rgba(${rgb},${.15 * al})`; c.fill(); if (i !== e.i) { c.lineWidth = 1.2; c.beginPath(); c.moveTo(X(me[0]), Y(me[1])); c.lineTo(X(p[0]), Y(p[1])); c.stroke(); } });
      } else switch (S) {
        case 'line': {
          // 여러 발이면 채널링 동안 나눠 쏜다 (진 궁 4발). 관통 못 하면 처음 맞은 대상에서 멈춘다
          const wpx = Math.max(2, X((f && f.w || 90) / U));
          for (let k = 0; k < n; k++) {
            const ak = a - (n > 1 ? k * chE / n : 0); if (ak < 0 || ak > tt + .55) continue;
            const stop = (e.kit ? !e.pierce : f && f.stop) && hitPos.length ? Math.hypot(X(hitPos[0][0]) - fx, Y(hitPos[0][1]) - fy) : Rr;
            const pr = Math.min(1, ak / tt), fade = 1 - Math.max(0, (ak - tt) / .55), L = stop * pr, ex = fx + ux * L, ey = fy + uy * L;
            c.strokeStyle = `rgba(${rgb},${.28 * fade})`; c.lineWidth = wpx; c.beginPath(); c.moveTo(fx, fy); c.lineTo(ex, ey); c.stroke();
            c.strokeStyle = `rgba(255,255,255,${.55 * fade})`; c.lineWidth = 1.2; c.stroke();
            if (pr < 1 || ak < tt + .1) { c.fillStyle = `rgba(${rgb},${.95 * fade})`; c.beginPath(); c.arc(ex, ey, Math.max(2.5, wpx * .55), 0, TAU); c.fill(); c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1; c.stroke(); }
          }
          break;
        }
        case 'cone': {
          const mx = X(fr[0]), my = Y(fr[1]), ang = Math.atan2(dym, dxm), half = (f && f.ang || 60) * Math.PI / 360, rr = (e.rng ? X(e.rng) : Rr) * Math.min(1, .3 + a * 4);
          const reps = chE ? n : 1;
          for (let k = 0; k < reps; k++) { const ak = a - (reps > 1 ? k * chE / reps : 0); if (ak < 0 || ak > .7 + (reps > 1 ? 0 : dur)) continue; const fd = reps > 1 ? 1 - ak / .7 : al;
            c.fillStyle = `rgba(${rgb},${.22 * fd})`; c.beginPath(); c.moveTo(mx, my); c.arc(mx, my, rr, ang - half, ang + half); c.closePath(); c.fill(); c.strokeStyle = `rgba(${rgb},${.75 * fd})`; c.lineWidth = 1.5; c.stroke(); }
          break;
        }
        case 'circle': {
          const cm = Lm > rngM ? [fr[0] + ux * rngM, fr[1] + uy * rngM] : e.to, cx = X(cm[0]), cy = Y(cm[1]), rr = X((f && f.rad || 260) / U) * (e.kit && !f ? big : 1);
          if (f && f.spd && a < tt) { const pr = a / tt; c.fillStyle = `rgba(${rgb},.9)`; c.beginPath(); c.arc(fx + (cx - fx) * pr, fy + (cy - fy) * pr, Math.max(2.5, R * .3), 0, TAU); c.fill(); break; }
          const land = Math.max(0, a - (f && f.spd ? tt : 0)), zone = f && f.z ? f.z / 2 : 0, fd = zone ? (land < zone ? 1 : Math.max(0, 1 - (land - zone) / .6)) : al;
          c.fillStyle = `rgba(${rgb},${(zone ? .14 : .2) * fd})`; c.beginPath(); c.arc(cx, cy, rr * Math.min(1, .5 + land * 3), 0, TAU); c.fill();
          c.strokeStyle = `rgba(${rgb},${.85 * fd})`; c.lineWidth = 2; c.stroke();
          break;
        }
        case 'aura': {
          const rr = X((f && f.rad || 300) / U) * Math.min(1, .4 + a * 3);
          c.fillStyle = `rgba(${rgb},${.18 * al})`; c.beginPath(); c.arc(X(me[0]), Y(me[1]), rr, 0, TAU); c.fill(); c.strokeStyle = `rgba(${rgb},${.85 * al})`; c.lineWidth = 2; c.stroke();
          break;
        }
        case 'target': {
          const tp = hitPos[0] || e.to, tx = X(tp[0]), ty = Y(tp[1]), mx = X(me[0]), my = Y(me[1]);
          if (f && f.spd && a < tt) { const pr = a / tt; c.strokeStyle = `rgba(${rgb},.35)`; c.lineWidth = 1.2; c.beginPath(); c.moveTo(mx, my); c.lineTo(tx, ty); c.stroke(); c.fillStyle = `rgba(${rgb},.95)`; c.beginPath(); c.arc(mx + (tx - mx) * pr, my + (ty - my) * pr, Math.max(2.5, R * .28), 0, TAU); c.fill(); }
          else { c.strokeStyle = `rgba(${rgb},${.8 * al})`; c.lineWidth = 2; c.beginPath(); c.moveTo(mx, my); c.lineTo(tx, ty); c.stroke(); c.beginPath(); c.arc(tx, ty, R * (.6 + q * .9), 0, TAU); c.stroke(); }
          break;
        }
        case 'dash': case 'blink': {
          // 돌진: 굵은 꼬리 · 순간이동: 점선 + 양 끝 번쩍임. 범위가 있으면 도착 지점에 원
          const endM = e.hop ? e.to : Lm > rngM ? [fr[0] + ux * rngM, fr[1] + uy * rngM] : e.to, moved = $.Sim.dist(me, fr) > .8, end = moved ? me : endM, ex = X(end[0]), ey = Y(end[1]);
          const pr = Math.min(1, a / (S === 'blink' ? .05 : .3));
          if (S === 'blink') { c.setLineDash([3, 5]); c.strokeStyle = `rgba(${rgb},${.7 * al})`; c.lineWidth = 2; c.beginPath(); c.moveTo(fx, fy); c.lineTo(ex, ey); c.stroke(); c.setLineDash([]);
            [[fx, fy], [ex, ey]].forEach(([x, y]: any) => { c.fillStyle = `rgba(255,255,255,${.5 * al})`; c.beginPath(); c.arc(x, y, R * (.5 + q), 0, TAU); c.fill(); }); }
          else if (e.hop) {
            // 암베사 도약: 출발 자리에 잔상 고리 + 짧은 꼬리
            const ga = Math.max(0, 1 - a / .8); c.strokeStyle = `rgba(${rgb},${.8 * ga})`; c.lineWidth = 2; c.setLineDash([3, 3]); c.beginPath(); c.arc(fx, fy, R * .95, 0, TAU); c.stroke(); c.setLineDash([]);
            c.strokeStyle = `rgba(${rgb},${.7 * ga})`; c.lineWidth = R * .35; c.beginPath(); c.moveTo(fx, fy); c.lineTo(ex, ey); c.stroke();
          }
          else { c.setLineDash(e.kind === 'esc' ? [4, 5] : []); c.strokeStyle = `rgba(${rgb},${.55 * al})`; c.lineWidth = R * (e.hop ? .45 : .7) * big; c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx + (ex - fx) * pr, fy + (ey - fy) * pr); c.stroke(); c.setLineDash([]); }
          if (f && f.rad && a >= .25) { const rr = X(f.rad / U) * Math.min(1, .5 + (a - .25) * 3); c.fillStyle = `rgba(${rgb},${.2 * al})`; c.beginPath(); c.arc(ex, ey, rr, 0, TAU); c.fill(); c.strokeStyle = `rgba(${rgb},${.85 * al})`; c.lineWidth = 2; c.stroke(); }
          break;
        }
        case 'global': {
          c.strokeStyle = `rgba(${rgb},${.7 * al})`; c.lineWidth = 6; c.strokeRect(3, 3, X(100) - 6, Y(100) - 6);
          if (!e.far && e.kind !== 'dash' && (!f || f.w)) {   // 싸움 안에서 쓴 전역 궁: 쏜 곳에서 날아가는 투사체 (실제 속도)
            const tx = X(e.to[0]), ty = Y(e.to[1]), pr = Math.min(1, a / Math.max(.2, tt)), hx = fx + (tx - fx) * pr, hy = fy + (ty - fy) * pr, tl = Math.max(0, pr - .12);
            const w = Math.max(R * .4, X(((f && f.w) || 160) / U));
            c.strokeStyle = `rgba(255,240,180,${.35 * al})`; c.lineWidth = w; c.beginPath(); c.moveTo(fx + (tx - fx) * tl, fy + (ty - fy) * tl); c.lineTo(hx, hy); c.stroke();
            c.fillStyle = `rgba(255,250,220,${.95 * al})`; c.beginPath(); c.arc(hx, hy, w * .7, 0, TAU); c.fill();
          }
          break;
        }
        case 'wall': {
          const tx = X(e.to[0]), ty = Y(e.to[1]), px = -uy, py = ux, h = X(4) * Math.min(1, a * 4);
          c.strokeStyle = `rgba(${rgb},${.5 * al})`; c.lineWidth = X(2.2); c.beginPath(); c.moveTo(tx - px * h, ty - py * h); c.lineTo(tx + px * h, ty + py * h); c.stroke();
          c.strokeStyle = `rgba(255,230,200,${.7 * al})`; c.lineWidth = 1.5; c.stroke();
          break;
        }
        case 'self': default: {
          c.strokeStyle = `rgba(${rgb},${.8 * al})`; c.lineWidth = 2.5; c.beginPath(); c.arc(X(me[0]), Y(me[1]), R * (1.3 + q * .5) * big, 0, TAU); c.stroke();
        }
      }
      // 회피: 빗나간 논타겟 스킬은 대상 위에 '회피'
      if (e.miss && e.miss.length && a > tt * .8 && a < tt + 1.1) e.miss.forEach((i: any) => { const p = posOf(i); if (!p) return; const k = Math.min(1, (tt + 1.1 - a) * 2);
        c.font = `800 ${Math.round(R * .62)}px sans-serif`; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = `rgba(0,0,0,${.85 * k})`; c.fillStyle = `rgba(210,235,255,${k})`;
        const y = Y(p[1]) - R * 1.5 - (a - tt) * R * .6; c.strokeText('회피', X(p[0]), y); c.fillText('회피', X(p[0]), y); });
      // 묶음(기절 · 속박 등): 맞은 선수 머리 위에 도는 별
      if (e.cc === 'stun') e.hit.forEach((i: any) => { const p = posOf(i); if (!p) return; for (let k = 0; k < 3; k++) { const an = a * 5 + k * TAU / 3; c.fillStyle = `rgba(255,230,90,${al})`; c.beginPath(); c.arc(X(p[0]) + Math.cos(an) * R * .8, Y(p[1]) - R * 1.35 + Math.sin(an) * R * .25, R * .17, 0, TAU); c.fill(); } });
    }
    c.restore();
  },
  // 스킬 아이콘: 챔피언 옆에 쓴 순서대로 잠깐씩 (궁은 크게 + 이름)
  skillPops(c: any, g: any, SK: any, P: any, now: any, X: any, Y: any, R: any, col: any) {
    if (!SK.length) return;
    const by = new Map(); SK.forEach((e: any) => { if (e.hop || !e.icon) return; if (!by.has(e.i)) by.set(e.i, []); by.get(e.i).push(e); });
    for (const [i, list] of by) {
      const o = P.find((o: any) => o.p === g.pl[i]); if (!o) continue;
      const x = X(o.pos[0]), y = Y(o.pos[1]) - (o.lift || 0), side = col(g.pl[i].side);
      const arr = list.sort((a: any, b: any) => a.t - b.t).slice(-3);
      arr.forEach((e: any, k: any) => {
        const a = now - e.t, dur = Math.min(2.4, this.fxDur(e)), al = Math.min(1, a * 6, (dur - a) * 3), slide = Math.max(0, 1 - a * 5) * R;
        const s = e.key === 'R' ? R * 1.25 : R * .9, px = x + R * 1.05 + slide, py = y - R * .9 + (k - (arr.length - 1) / 2) * (s + 3);
        const im = this.simg(e.icon);
        c.save(); c.globalAlpha = Math.max(0, al);
        c.fillStyle = '#0b111d'; c.fillRect(px - 1, py - 1, s + 2, s + 2);
        if (im.complete && im.naturalWidth) c.drawImage(im, px, py, s, s);
        if (e.form === 'mega') { c.fillStyle = 'rgba(255,110,30,.35)'; c.fillRect(px, py, s, s); }
        c.lineWidth = e.key === 'R' ? 2 : 1.2; c.strokeStyle = e.key === 'R' ? '#ffd36a' : `rgb(${side})`; c.strokeRect(px - .5, py - .5, s + 1, s + 1);
        c.font = `800 ${Math.round(s * .42)}px sans-serif`; c.textAlign = 'center'; c.fillStyle = '#fff'; c.strokeStyle = 'rgba(0,0,0,.9)'; c.lineWidth = 2.5;
        c.strokeText(e.key[0], px + s * .82, py + s * .98); c.fillText(e.key[0], px + s * .82, py + s * .98);
        if (e.key === 'R' || e.form === 'mega') {
          const t = (e.form === 'mega' && e.key !== 'R' ? '메가 ' : '') + e.name;
          c.font = `700 ${Math.round(R * .78)}px sans-serif`; c.textAlign = 'left';
          c.strokeText(t, px + s + 4, py + s * .68); c.fillStyle = e.key === 'R' ? '#ffe2a0' : '#ffb078'; c.fillText(t, px + s + 4, py + s * .68);
        }
        c.restore();
      });
    }
  },
  draw() {
    const g = this.g, el = this.el; if (!el || !document.body.contains(el) || !el.querySelector('.lv-wrap')) return;
    const gb = $.Sim.gold(g, 'B'), gr = $.Sim.gold(g, 'R'), now = performance.now();
    // 값이 바뀔 때만 DOM에 쓴다 (같은 값을 다시 써도 레이아웃을 다시 계산하게 됨)
    const tx = (n: any, v: any) => { if (n && n._t !== (v = String(v))) { n._t = v; n.textContent = v; } }, sw = (n: any, w: any) => { if (n && n._w !== w) { n._w = w; n.style.width = w; } };
    const set = (sel: any, html: any, root: any = el) => { const n = typeof sel === 'string' ? $.$(sel, root) : sel; if (n && n._h !== html) { n._h = html; n.innerHTML = html; } };   // 내용이 바뀔 때만 다시 그린다
    if (this.kdaOn) set('.lv-kdabox', `<div class="hd"><b>점수표</b><small>KDA · CS · 골드 차이 · 아이템 — 누르면 닫힘</small></div>${this.boardHTML(g)}`);
    const esc = $.UI.esc, sh = (k: any) => esc(g.side[k].t.short);
    // ── 위 점수판: 드래곤 · 바론 · 포탑 · 골드 · 킬 (레드는 거울 배치) ──
    ['B', 'R'].forEach((k: any) => {
      const s = g.side[k], o = $.Sim.other(k), st = $.$('.lv-st.' + k.toLowerCase(), el); if (!st) return;
      tx($.$('.lv-k', st), s.kills); set($.$('.gd', st), `${this.ico('icon_gold')}${((k === 'B' ? gb : gr) / 1000).toFixed(1)}K`);
      set($.$('.tw', st), `${this.ico('tower')}${g.side[o].down}`); set($.$('.bn', st), `${this.ico('baron')}${s.baron || 0}`); set($.$('.dr', st), `${this.ico('dragon_infernal')}${s.drag.length}`);
      // 시간 줄 양옆: 먹은 드래곤 속성 (영혼이면 강조)
      set('.lv-dr.' + k.toLowerCase(), (k === 'B' ? s.drag : s.drag.slice().reverse()).map((d: any) => `<i title="${d[0]} 드래곤">${this.ico(d[1])}</i>`).join('') + (s.drag.length >= 4 ? '<b class="soul" title="드래곤 영혼">영혼</b>' : ''));
    });
    tx($.$('.lv-clock', el), $.Sim.clock(g.t));
    const vis = g.vis || {}; set('.lv-vispct', `시야 장악 <b class="b">${sh('B')} ${vis.B || 0}%</b> · <b class="r">${sh('R')} ${vis.R || 0}%</b> · 와드 ${(g.wards || []).filter((w: any) => w.side === 'B').length}:${(g.wards || []).filter((w: any) => w.side === 'R').length}`);
    // ── 양 끝 오브젝트 타이머: 왼쪽 = 위쪽 둥지(유충 → 전령 → 바론), 오른쪽 = 드래곤. 살아 있으면 LIVE. 바론 버프 중이면 왼쪽이 파워플레이 ──
    const tm = (o: any) => { const ob = g.obj[o]; if (!ob || !ob.at || (ob.until && g.t >= ob.until)) return null; return $.Sim.objUp(g, o) ? 'LIVE' : $.Sim.clock(Math.max(0, ob.at - g.t)); };
    const ppK = ['B', 'R'].find((k: any) => (g.side[k].baronUntil || 0) > g.t);
    if (ppK) {
      const pp = (this._pp && this._pp.k === ppK && this._pp.until === g.side[ppK].baronUntil) ? this._pp : (this._pp = { k: ppK, until: g.side[ppK].baronUntil, g0: $.Sim.gold(g, ppK) });
      set('.lv-otm.top', `<div class="lv-pp ${ppK === 'B' ? 'b' : 'r'}"><b>${sh(ppK)}</b><em>${$.Sim.clock(Math.max(0, pp.until - g.t))}</em>${this.ico('baron')}<span>+${Math.round($.Sim.gold(g, ppK) - pp.g0).toLocaleString()} G</span></div><small class="lv-pps">BARON POWER PLAY</small>`);
    } else {
      const ups = (g.t < 1185 ? ['grubs', 'herald'] : []).concat(g.t >= 840 ? ['baron'] : []).map((o: any) => [o, tm(o)]).filter((x: any) => x[1]);
      set('.lv-otm.top', ups.map(([o, t]: any) => `<span class="lv-ot ${t === 'LIVE' ? 'live' : ''}" title="${$.Sim.OBJ[o]}">${this.ico($.Sim.ICON[o])}<b>${t}</b></span>`).join(''));
    }
    { const n = g.side.B.drag.length + g.side.R.drag.length, el2 = $.Sim.elder(g), t = tm('drag'), ic = el2 ? 'dragon_elder' : g.dragSeq[Math.min(n, 2)][1];
      set('.lv-otm.drag', t ? `<span class="lv-ot ${t === 'LIVE' ? 'live' : ''}" title="${el2 ? '장로 드래곤' : g.dragSeq[Math.min(n, 2)][0] + ' 드래곤'}"><b>${t}</b>${this.ico(ic)}</span>` : ''); }
    // ── 지도 위 오브젝트 · 정글 캠프 ──
    set('.lv-objs', ['drag', 'grubs', 'herald', 'baron'].filter((o: any) => $.Sim.objUp(g, o)).map((o: any) => {
      const [x, y] = $.Rift.pos($.Sim.PIT[o]), n = g.side.B.drag.length + g.side.R.drag.length;
      const el2 = o === 'drag' && $.Sim.elder(g), ic = el2 ? 'dragon_elder' : o === 'drag' ? g.dragSeq[Math.min(n, 2)][1] : $.Sim.ICON[o], nm = el2 ? '장로 드래곤' : o === 'drag' ? `${g.dragSeq[Math.min(n, 2)][0]} 드래곤` : $.Sim.OBJ[o];
      const ob = g.obj[o], pr = ob.prog || {}, hp = Math.max(0, 1 - Math.max(pr.B || 0, pr.R || 0) / $.Sim.objNeed(g, o)), who = (pr.B || 0) >= (pr.R || 0) ? 'b' : 'r';
      return `<div class="lv-obj ${o}" style="left:${x}%;top:${y}%" title="${nm}">${this.ico(ic)}<i class="lv-ohp ${hp < 1 ? who : ''}"><b style="width:${(hp * 100).toFixed(0)}%"></b></i>${o === 'grubs' ? `<em class="lv-ogn">${ob.left ?? 3}</em>` : ''}</div>`;
    }).join(''));
    if (g.camps) set('.lv-camps', Object.entries(g.camps).map(([k, c]: any) => {
      const [x, y] = $.Rift.pos(k), left = Math.ceil(c.at - g.t), up = left <= 0;
      return `<div class="lv-camp ${c.n} ${up ? 'up' : 'dn'}" style="left:${x}%;top:${y}%" title="${this.CAMP_KO[c.n]}${up ? '' : ` · ${$.Sim.clock(left)} 뒤`}">${this.campIco(c.n)}${up ? '' : `<em>${left >= 60 ? $.Sim.clock(left) : left}</em>`}</div>`;
    }).join(''));
    ['B', 'R'].forEach((k: any) => ['top', 'mid', 'bot'].forEach((l: any) => {
      $.Rift.TOWER[k][l].forEach((n: any, i: any) => { const c = el.querySelector(`[data-tw="${k}-${l}-${i}"]`), dn = g.side[k].thp[l][i] <= 0; if (c && c._dn !== dn) { c._dn = dn; c.classList.toggle('down', dn); } });
      const ih = el.querySelector(`[data-ih="${k}-${l}"]`); if (ih) ih.classList.toggle('down', !g.side[k].inhib[l]);
    }));
    ['B', 'R'].forEach((k: any) => g.side[k].ntp.forEach((h: any, ti: any) => { const c = el.querySelector(`[data-nt="${k}-${ti}"]`); if (c) c.classList.toggle('down', h <= 0); }));
    // ── 양옆 선수 카드 (얇게): 이름 · 소환사 주문 · 초상화(레벨 · 궁극기 · 부활 시간) · 체력 · 자원 ──
    if (!el.querySelector('.lv-pc')) ['B', 'R'].forEach((k: any) => {
      $.$('.lv-side.' + k.toLowerCase(), el).innerHTML = g.pl.filter((p: any) => p.side === k).map((p: any) => `
        <div class="lv-pc" data-i="${g.pl.indexOf(p)}">
          <small class="nm"><em>${sh(k)}</em> ${esc(p.name)}</small>
          <div class="row"><div class="ss"></div><div class="pic">${$.SoloQ.ic(p.c)}<i class="lv"></i><em class="rs"></em><b class="ult" title="궁극기"></b></div></div>
          <div class="bar hp"><i></i><b></b></div><div class="bar mp"><i></i></div>
        </div>`).join('');
    });
    const ultUp = (p: any) => p.lvl >= 6 && g.t >= Math.max(p.ultAt || 0, (p.cd2 || {}).R || 0);
    $.$$('.lv-pc', el).forEach((row: any) => {
      const p = g.pl[row.dataset.i], dd = !!p.dead; if (row._dd !== dd) { row._dd = dd; row.classList.toggle('dead', dd); }
      tx(row.querySelector('.lv'), p.lvl); tx(row.querySelector('.rs'), p.dead ? Math.max(0, Math.ceil(p.dead - g.t)) : '');
      const u = row.querySelector('.ult'), uc = 'ult' + (p.lvl < 6 ? ' no' : ultUp(p) ? ' up' : ''); if (u.className !== uc) u.className = uc;
      const shv = p.sh && p.sh.until > g.t ? p.sh.v : 0, hs = Math.max(1, p.hp + shv);
      sw(row.querySelector('.hp i'), (Math.max(0, p.hp) / hs * 100).toFixed(1) + '%'); sw(row.querySelector('.hp b'), (shv / hs * 100).toFixed(1) + '%');
      const mpb = row.querySelector('.mp'), rs = this.res(g, p), mv = rs ? '' : 'hidden'; if (mpb._v !== mv) { mpb._v = mv; mpb.style.visibility = mv; }
      if (rs) { const cl = 'bar mp ' + rs[1]; if (mpb.className !== cl) mpb.className = cl; sw(mpb.firstChild, Math.round(Math.max(0, Math.min(1, rs[0])) * 100) + '%'); if (mpb.title !== rs[2]) mpb.title = rs[2]; }
      const pic = row.querySelector('.pic img'), src = this.picOf(p); if (pic && pic.getAttribute('src') !== src) { pic.src = src; row.classList.toggle('mega', p.form === 'M'); }
      const ssb = row.querySelector('.ss'); if (p.ss && typeof $.Spells !== 'undefined') { const sk = p.ss.map((s: any) => s + ':' + Math.max(0, Math.ceil(((p.ssCd || {})[s] || 0) - g.t))).join(','); if (ssb.dataset.k !== sk) { ssb.dataset.k = sk; ssb.innerHTML = p.ss.map((s: any) => { const r = Math.max(0, Math.ceil(((p.ssCd || {})[s] || 0) - g.t)); return `<span class="${r ? 'cd' : ''}" title="${$.Spells.KO[s]}"><img src="${$.Spells.icon(s)}" alt="">${r ? `<b>${r}</b>` : ''}</span>`; }).join(''); } }
    });
    // ── 억제기 재생성 타이머: 억제기를 잃은 팀 쪽, 선수 카드 아래 ──
    ['B', 'R'].forEach((k: any) => { const s = g.side[k], ire = s.ire || {}, any = ['top', 'mid', 'bot'].some((l: any) => !s.inhib[l]);
      set('.lv-inh.' + k.toLowerCase(), any ? `<b>INHIBITOR</b>${['top', 'mid', 'bot'].map((l: any) => { const left = !s.inhib[l] && ire[l] ? Math.max(0, ire[l] - g.t) : 0; return `<div class="${left ? 'on' : ''}"><span>${$.Sim.laneKo(l)}</span><em>${$.Sim.clock(left)}</em></div>`; }).join('')}` : ''); });
    // ── 킬 피드: 미니맵 위, 최근 사건 몇 개 (경기 시간 25초 동안) ──
    set('.lv-kfeed', g.feed.filter((f: any) => g.t - f.t <= 25).slice(-4).map((f: any) => f.obj
      ? `<div class="lv-kf ${f.side === 'B' ? 'b' : 'r'}">${$.G.team(g.side[f.side].t, 'xs')}<b>${sh(f.side)}</b>${this.ico(f.icon)}<em>${esc(f.txt || '')}</em></div>`
      : `<div class="lv-kf ${f.killer.side === 'B' ? 'b' : 'r'}">${$.SoloQ.ic(f.killer.c)}<b>${esc(f.killer.name)}</b>${this.ico('kills', 'sw')}${$.SoloQ.ic(f.victim.c)}<em>${esc(f.victim.name)}</em></div>`).join(''));
    for (; this.feedSeen < g.feed.length; this.feedSeen++) this.banners.push(g.feed[this.feedSeen]);
    this.banner();
    // ── 아래 띠: 선택 선수(카메라가 보는 선수) 상세 ──
    const z = this.zm || { x: 50, y: 50 }, cf = this.cf, alive = g.pl.filter((p: any) => !p.dead);
    let sel = cf && cf.kind === 'solo' && g.pl[cf.pi];
    if (!sel || sel.dead) sel = (alive.length ? alive : g.pl).slice().sort((a: any, b: any) => $.Sim.dist(a.pos, [z.x, z.y]) - $.Sim.dist(b.pos, [z.x, z.y]))[0];
    if (sel !== this.selP && (!this.selAt || now - this.selAt > 2500 || !this.selP || this.selP.dead)) { this.selP = sel; this.selAt = now; }
    sel = this.selP;
    const sb = $.$('.lv-sel', el);
    if (sb && sel) {
      if (sb._p !== sel) { sb._p = sel; sb._h = null;
        sb.innerHTML = `<div class="hd ${sel.side === 'B' ? 'b' : 'r'}"><em>${sh(sel.side)}</em><b>${esc(sel.name)}</b><span>${esc($.Sim.cn(sel))}</span></div>
          <div class="mid"><div class="pic">${$.SoloQ.ic(sel.c)}<i class="lv"></i></div><div class="bars"><div class="bar hp"><i></i><span></span></div><div class="bar mp"><i></i><span></span></div></div></div>
          <div class="sts"></div><div class="sk"></div>`; }
      const cs = typeof $.CStats !== 'undefined' && $.CStats.now(sel), mhp = cs ? cs.maxHP : 0, rs = this.res(g, sel);
      tx($.$('.lv', sb), sel.lvl); sw($.$('.hp i', sb), (Math.max(0, sel.hp) * 100).toFixed(1) + '%'); tx($.$('.hp span', sb), mhp ? `${Math.round(Math.max(0, sel.hp) * mhp)} / ${Math.round(mhp)}` : `${Math.round(sel.hp * 100)}%`);
      const mb = $.$('.mp', sb); if (rs) { const cl = 'bar mp ' + rs[1]; if (mb.className !== cl) mb.className = cl; sw(mb.firstChild, Math.round(Math.max(0, Math.min(1, rs[0])) * 100) + '%'); tx($.$('span', mb), rs[1] === 'mp' ? `${Math.round(sel.mpCur)} / ${Math.round(sel.mpMax)}` : rs[2]); } else { sw(mb.firstChild, '0%'); tx($.$('span', mb), ''); }
      set($.$('.sts', sb), cs ? `<span title="공격력">⚔ ${Math.round(cs.ad)}</span><span title="방어력">🛡 ${Math.round(cs.arm)}</span><span title="공격 속도">» ${cs.as.toFixed(2)}</span><span title="주문력">✦ ${Math.round(cs.ap)}</span><span title="마법 저항력">◈ ${Math.round(cs.mr)}</span><span title="이동 속도">➜ ${Math.round(cs.ms * (sel.msF || 1))}</span>` : '');
      const ch = $.Champions.byId[sel.c] || {}, kit = g.v3 && typeof $.Sim3 !== 'undefined' ? $.Sim3.kit(sel) : [], cd = sel.cd2 || {};
      const sk = ['Q', 'W', 'E', 'R'].map((k: any) => { const kk = kit.find((x: any) => x.key === k), sp = (ch.spells || []).find((x: any) => x.key === k) || {}, ic = (kk && kk.icon) || sp.icon || '', left = Math.max(0, Math.ceil((k === 'R' ? Math.max(cd.R || 0, sel.ultAt || 0) : cd[k] || 0) - g.t)), off = k === 'R' && sel.lvl < 6;
        return `<span class="${off ? 'off' : left ? 'cd' : ''}" title="${esc(sp.name || k)}">${ic ? `<img src="${ic}" alt="">` : ''}<i>${k}</i>${left && !off ? `<b>${left}</b>` : ''}</span>`; }).join('')
        + (sel.ss || []).map((s: any) => { const r = Math.max(0, Math.ceil(((sel.ssCd || {})[s] || 0) - g.t)); return `<span class="ss ${r ? 'cd' : ''}" title="${$.Spells.KO[s]}"><img src="${$.Spells.icon(s)}" alt="">${r ? `<b>${r}</b>` : ''}</span>`; }).join('');
      set($.$('.sk', sb), sk);
    }
    // ── 선수 캠: 지금 보는 라인의 맞상대 둘 (선수 사진, 없으면 이니셜) ──
    ['B', 'R'].forEach((k: any) => {
      const p = sel && g.pl.find((q: any) => q.side === k && q.role === sel.role); const cam = $.$('.lv-pcam.' + k.toLowerCase(), el); if (!cam || !p) return;
      if (cam._p === p) return; cam._p = p;
      const ini = `<div class="lv-cam-empty">${esc((p.name || '?')[0])}</div>`;
      cam.innerHTML = `${p.p.photo ? `<img src="${p.p.photo}" alt="" referrerpolicy="no-referrer" onerror="this.outerHTML='${ini.replace(/"/g, '&quot;')}'">` : ini}<b>${esc(p.name.toUpperCase())}</b><small>${$.G.pos(p.role)}${esc($.Sim.cn(p))}</small>`;
    });
    // ── 가운데 정보 카드: 점수표(10명) → 이야깃거리 → 골드 흐름을 12초씩 번갈아 ──
    if (!this.cardAt || now - this.cardAt > 12000) { this.cardAt = now; this.cardN = ((this.cardN ?? -1) + 1) % 3; this.story = this.cardN === 1 ? this.pickStory(g) : null; if (this.cardN === 1 && !this.story) this.cardN = 2; }
    const card = $.$('.lv-card', el);
    if (card) {
      const mode = this.cardN === 0 ? 'board' : this.cardN === 1 ? 'story' : 'graph'; if (card._m !== mode) { card._m = mode; card.className = 'lv-card ' + mode; card._h = null; }
      if (mode === 'board') set(card, this.boardHTML(g));
      else if (mode === 'story') {
        // 선수가 주인공인 이야기(노데스 · 딜량 · 연승)는 선수 사진, 챔피언 이야기(상성 · 드래곤)는 챔피언 그림. 사진이 없거나 안 뜨면 챔피언 그림으로
        const s = this.story, sp = `assets/champions/splash/${s.c}.webp`, ph = s.pp && s.pp.p && s.pp.p.photo;
        const art = ph ? `<img class="ph" src="${ph}" alt="" referrerpolicy="no-referrer" onerror="this.className='sp';this.onerror=null;this.src='${sp}'">` : `<img class="sp" src="${sp}" alt="">`;
        set(card, `<div class="lv-story ${s.side || ''}"><div class="art">${art}</div><div class="tx"><em>${esc(s.tag)}</em><b>${esc(s.main)}</b>${s.rec ? `<strong class="rec">${s.rec[0]}<small>승</small> ${s.rec[1]}<small>패</small></strong>` : ''}${s.sub ? `<span>${esc(s.sub)}</span>` : ''}</div></div>`); }
      else if (g.t % 10 === 0 || !card._h || g.over) {
        const lh = (g._lh ||= []); if (!lh.length || g.t - lh[lh.length - 1][0] >= 20 || g.over) { if (!lh.length || lh[lh.length - 1][0] !== g.t) lh.push([g.t, $.Sim.lead(g, 'B')]); }
        const T = Math.max(1500, g.t), M = Math.max(3000, ...lh.map((x: any) => Math.abs(x[1]))), px = (t: any) => (t / T * 100).toFixed(1), py = (v: any) => (20 - v / M * 18).toFixed(1);
        const pts = lh.map(([t, v]: any) => `${px(t)},${py(v)}`).join(' '), area = `0,20 ${pts} ${px(lh[lh.length - 1][0])},20`, lead = $.Sim.lead(g, 'B');
        const dots = g.ev.filter((e: any) => /drag|baron|elder/.test(e.kind) || /드래곤|바론/.test(e.txt)).map((e: any) => `<circle cx="${px(e.t)}" cy="${e.side === 'B' ? 3 : 37}" r="1.6" class="${e.side === 'B' ? 'b' : 'r'}"></circle>`).join('');
        set(card, `<div class="lv-graph"><div class="lv-graph-h"><span>골드 차이</span><b class="${lead >= 0 ? 'b' : 'r'}">${lead >= 0 ? sh('B') : sh('R')} +${(Math.abs(lead) / 1000).toFixed(1)}K</b></div><svg viewBox="0 0 100 40" preserveAspectRatio="none"><line x1="0" y1="20" x2="100" y2="20" class="mid"/><clipPath id="lvgB"><rect x="0" y="0" width="100" height="20"/></clipPath><clipPath id="lvgR"><rect x="0" y="20" width="100" height="20"/></clipPath><polygon points="${area}" class="ab" clip-path="url(#lvgB)"/><polygon points="${area}" class="ar" clip-path="url(#lvgR)"/><polyline points="${pts}" class="ln"/>${dots}</svg></div>`);
      }
    }
    // 골드 흐름 기록은 카드가 안 보일 때도 쌓는다
    { const lh = (g._lh ||= []); if (!lh.length || g.t - lh[lh.length - 1][0] >= 20) lh.push([g.t, $.Sim.lead(g, 'B')]); }
    set('.lv-evs', g.ev.slice(-7).reverse().map((e: any) => `<div class="lv-ev ${e.side === 'B' ? 'b' : 'r'}"><span>${$.Sim.clock(e.t)}</span>${this.ico(e.icon)}<b>${sh(e.side)}</b> ${esc(e.txt)}</div>`).join('') || '<p class="cr-dim">오브젝트·포탑 기록</p>');
    const comm = $.$('.lv-comm', el);
    if (comm.dataset.n != g.comm.length) {
      comm.dataset.n = g.comm.length;
      comm.innerHTML = g.comm.slice(-30).map((c: any) => `<div class="lv-line ${c.who}"><span>${$.Sim.clock(c.t)}</span><b>${esc(c.by || $.Sim.voice(g, c.who))}</b><p>${esc(c.text)}</p></div>`).join('');
      comm.scrollTop = comm.scrollHeight;
    }
  },
  // 정보 카드 이야깃거리: 경기에서 실제로 일어난 일 중 하나 (연승 · 노데스 · 딜량 1위 · 드래곤 경쟁 · 상성)
  pickStory(g: any) {
    const out: any[] = [], T = ($.Sim.tone && g.tone) || {}, m = $.Sim.min(g), sh = (k: any) => g.side[k].t.short;
    ['B', 'R'].forEach((k: any) => { if ((T.streak || {})[k] >= 3) { const p = g.pl.filter((q: any) => q.side === k).sort((a: any, b: any) => b.gold - a.gold)[0]; out.push({ c: p.c, pp: p, side: k.toLowerCase(), tag: '연승', main: `${sh(k)} ${T.streak[k]}연승 중`, sub: `${T.ev || '이번 대회'} 연승 기록` }); } });
    g.pl.filter((p: any) => p.k >= 3 && p.d === 0).forEach((p: any) => out.push({ c: p.c, pp: p, side: p.side.toLowerCase(), tag: '노데스', main: p.name, sub: `${$.Sim.cn(p)} · ${p.k}킬 ${p.a}어시스트 0데스` }));
    if (m >= 10) { const p = g.pl.slice().sort((a: any, b: any) => (b.dmg || 0) - (a.dmg || 0))[0]; if (p && p.dmg > 3000) out.push({ c: p.c, pp: p, side: p.side.toLowerCase(), tag: '딜량 1위', main: p.name, sub: `${$.Sim.cn(p)} · 챔피언 피해 ${(p.dmg / 1000).toFixed(1)}K` }); }
    { const a = g.side.B.drag.length, b = g.side.R.drag.length; if (a + b >= 2 && a !== b) { const k = a > b ? 'B' : 'R', p = g.pl.find((q: any) => q.side === k && q.role === 'JGL'); out.push({ c: p.c, side: k.toLowerCase(), tag: '드래곤', main: `${sh('B')} ${a} : ${b} ${sh('R')}`, sub: `${sh(k)}, 영혼까지 ${Math.max(0, 4 - Math.max(a, b))}마리` }); } }
    if (m < 14) g.pl.filter((p: any) => p.side === 'B' && p.mu && p.mu.g >= 5 && Math.abs(p.mu.wr - .5) >= .06).forEach((p: any) => { const o = g.pl.find((q: any) => q.side === 'R' && q.role === p.role), fav = p.mu.wr > .5 ? p : o, wr = Math.round((fav === p ? p.mu.wr : 1 - p.mu.wr) * 100); out.push({ c: fav.c, side: fav.side.toLowerCase(), tag: `${$.G.ROLE_KO[p.role]} 상성`, main: `${$.Sim.cn(fav)} vs ${$.Sim.cn(fav === p ? o : p)}`, rec: [Math.round(p.mu.g * wr / 100), p.mu.g - Math.round(p.mu.g * wr / 100)], sub: `프로 경기 상대 전적 · 승률 ${wr}%` }); });
    // 선수의 이 챔피언 전적 (2024년 이후 프로 경기 + 커리어에서 쌓인 판). 아주 잘하거나 유난히 못한 챔피언만, 많아야 둘
    g.pl.map((p: any) => { const e = typeof $.Mastery !== 'undefined' && p.p && $.Mastery.pool(p.p.id).find((x: any) => x.c === p.c); if (!e || e.g < 5) return null; const wr = e.w / e.g; return wr >= .75 || wr <= .3 ? { p, e, x: Math.abs(wr - .5) * Math.sqrt(e.g) } : null; })
      .filter(Boolean).sort((a: any, b: any) => b.x - a.x).slice(0, 2)
      .forEach(({ p, e }: any) => out.push({ c: p.c, pp: p, side: p.side.toLowerCase(), tag: '챔피언 전적', main: `${p.name} · ${$.Sim.cn(p)}`, rec: [e.w, e.g - e.w], sub: `프로 경기 ${e.g}판 · 승률 ${Math.round(e.w / e.g * 100)}%` }));
    if (!out.length) return null;
    const fresh = out.filter((s: any) => s.main !== this._lastStory), s = (fresh.length ? fresh : out)[Math.floor(Math.random() * (fresh.length || out.length))]; this._lastStory = s.main; return s;
  },
  // 가운데 알림: 처치 · 오브젝트를 하나씩 1.6초 (한꺼번에 많이 밀리면 최근 것만)
  banner() {
    if (this.bannerOn || !this.el) return;
    const box = this.el.querySelector('.lv-feed'); if (!box) return;
    if (this.banners.length > 3) this.banners = this.banners.slice(-2);
    const f = this.banners.shift(); if (!f) { box.innerHTML = ''; return; }
    const g = this.g; this.bannerOn = true;
    box.innerHTML = f.obj
      ? `<div class="lv-kill obj ${f.side === 'B' ? 'b' : 'r'}">${$.G.team(g.side[f.side].t, 'sm')}<span><b>${$.UI.esc(g.side[f.side].t.short)}</b> ${$.UI.esc(f.txt)}</span>${this.ico(f.icon, 'lg')}</div>`
      : `<div class="lv-kill ${f.killer.side === 'B' ? 'b' : 'r'}">${$.SoloQ.ic(f.killer.c)}<span><b>${$.UI.esc(g.side[f.killer.side].t.short)} ${$.UI.esc(f.killer.name)}</b> ${f.first ? '퍼스트 블러드!' : '처치'} <b>${$.UI.esc(g.side[f.victim.side].t.short)} ${$.UI.esc(f.victim.name)}</b></span>${$.SoloQ.ic(f.victim.c)}</div>`;
    setTimeout(() => { this.bannerOn = false; this.banner(); }, 1600);
  },
  finish() {
    const g = this.g, w = g.side[g.over.win], el = this.el, S = g.S;
    if (!el || !document.body.contains(el) || !el.querySelector('.lv-over')) return;
    const game = S.series.games.find((x: any) => x.game === S.game); if (game && !game.result) game.result = $.Season.gameResult(g);
    const plan = ($.App.state.plans || {})[S.series.key]; if (plan) plan.series = S.series;
    const my = $.App.state.teamId, sc = this.score(S), over = $.Season.seriesOver(S.series), set2 = (q: any, h: any) => { const n = $.$(q, el); if (n) n.innerHTML = h; };
    if (over && S.official) { if (typeof $.Act !== 'undefined') $.Act._direct = 1; try { $.Season.recordSeries(S.series.key, S.series); } finally { if (typeof $.Act !== 'undefined') $.Act._direct = 0; } }
    if (S.us && g.over.win === S.us && !g.skipped && typeof $.Music !== 'undefined') $.Music.victory(over && !S.scrim ? 'match' : 'set');   /* 결과로 건너뛴 경기는 승리 음악 없음 */   // 승리 음악 (세트 · 매치)
    if (over && S.scrim) $.Scrim.finish(S.scrim, S.series);
    // 시리즈가 안 끝났으면 라커룸을 바로 준비해 둔다 (새로고침해도 라커룸으로 이어진다)
    if (!over) $.Locker.prepare(S, g);
    // 세트마다 진행을 바로 남긴다: 시리즈 중간에 페이지가 다시 읽혀도 '이어하기'로 라커룸부터 이어진다 (스크림 끝은 Scrim.finish가 저장)
    if (!(over && S.scrim)) try { $.SaveSystem.keep(true); } catch (e: any) { console.warn('[live] 저장', e); }
    // 상단 매치 스코어 갱신
    set2('.lv-sp.b', this.pips(sc.B, sc.need, 'b')); set2('.lv-sp.r', this.pips(sc.R, sc.need, 'r'));
    const mine = w.t.id === my, us = S.teams.B === my ? 'B' : 'R', them = us === 'B' ? 'R' : 'B';
    $.$('.lv-over', el).innerHTML = `<div class="lv-res ${mine ? 'win' : 'lose'}"><small>${$.Sim.clock(g.t)}${S.series.bo > 1 ? ` · ${S.game}${S.series.fixed ? '판' : '세트'}` : ''}</small><b>${mine ? 'VICTORY' : 'DEFEAT'}</b><span>${$.G.team(w.t, 'sm')} ${$.UI.esc(w.t.name)} 승리 · 킬 ${g.side.B.kills} : ${g.side.R.kills}</span>
      ${S.series.fixed ? `<span class="lv-series">스크림 ${S.game}/${S.series.fixed}판 · ${$.UI.esc(g.side[us].t.short)} ${sc[us]}승 ${sc[them]}패${over ? ` · 스크림 종료 — ${sc[us] > sc[them] ? '우세' : sc[us] < sc[them] ? '열세' : '동률'}` : ''}</span>` : S.series.bo > 1 ? `<span class="lv-series">매치 스코어 ${$.UI.esc(g.side[us].t.short)} ${sc[us]} : ${sc[them]} ${$.UI.esc(g.side[them].t.short)}${over ? ' · 경기 종료' : ''}</span>` : ''}
      <div class="lv-mvp">${$.SoloQ.ic(g.over.mvp.c)}<div><small>POG</small><b>${$.UI.esc(g.over.mvp.name)}</b><span>${g.over.mvp.k}/${g.over.mvp.d}/${g.over.mvp.a}</span></div></div>
      <div class="lv-res-btn">${!over ? `<button class="btn-primary lv-next">라커룸으로 → <small class="lv-cd"></small></button>` : `<button class="btn-primary lv-back">${S.official || S.scrim ? '계속' : '닫기'}</button>`}${!over ? '<button class="btn-ghost lv-stay">결과 더 보기</button>' : ''}</div></div>`;
    clearInterval(this._cd);
    // 다음 세트 전에 라커룸 회의 (진영 선택 · 밴 방향 · 선수에게 한마디)
    const next = () => { clearInterval(this._cd); $.Router.go('match-locker'); };
    const bk = $.$('.lv-back', el);
    if (bk) bk.onclick = () => { if (S.official || S.scrim) $.App.state.draft = null; $.Router.go(S.official ? 'portal-overview' : S.scrim ? 'training-scrims' : 'match-draft'); };
    const nx = $.$('.lv-next', el);
    if (nx) {
      nx.onclick = next;
      // FM처럼 잠시 뒤 다음 세트 밴픽으로 자동으로 넘어간다 (결과 더 보기를 누르면 멈춘다)
      let left = 8; const cd = $.$('.lv-cd', el); cd.textContent = `(${left})`;
      this._cd = setInterval(() => { if (!document.body.contains(nx)) { clearInterval(this._cd); return; } left--; cd.textContent = `(${left})`; if (left <= 0) next(); }, 1000);
      $.$('.lv-stay', el).onclick = (e: any) => { clearInterval(this._cd); cd.textContent = ''; e.target.remove(); };
    }
  },
  empty(el: any) {
    const S = $.App.state.draft, ready = S && S.phase === 'ready' && !(S.series.games.find((x: any) => x.game === S.game) || {}).result;
    el.innerHTML = `<div class="cr-page">${$.Career.head('경기 관전', '밴픽과 전술을 확정하면 경기를 옵저버 화면으로 볼 수 있습니다.')}
      <div class="card fx-empty"><b>${ready ? `${$.UI.esc($.Draft.side(S, 'B').short)} vs ${$.UI.esc($.Draft.side(S, 'R').short)} ${S.game}세트 준비 완료` : '관전할 경기가 없습니다'}</b><span>${ready ? '밴픽과 전술이 확정돼 있습니다.' : '경기날에는 계속 버튼이 경기로 바뀝니다. 연습으로 한 판 보려면 아래 버튼을 누르세요.'}</span>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:12px;flex-wrap:wrap">${ready ? '<button class="btn-primary lv-go">경기 시작</button>' : ''}<button class="${ready ? 'btn-ghost' : 'btn-primary'} lv-quick">빠른 연습 경기 (양 팀 코치 밴픽)</button></div></div></div>`;
    const go = $.$('.lv-go', el); if (go) go.onclick = () => { this.g = $.Sim.create(S, S.game); this.speed = this.prefSpeed(); this.feedSeen = 0; this.render(el); };
    $.$('.lv-quick', el).onclick = () => {
      const my = $.Roster.team(), nm = $.Schedule.next(my.id, $.Clock.today()), opp = (nm && $.Schedule.opponent(nm, my.id)) || $.App.db.teams.find((t: any) => t.league === my.league && t.id !== my.id);
      $.Draft.start({ opp: opp.id, side: 'B', mode: 'delegate', bo: 1 });
      const D = $.Draft.st(); while (!D.done) $.Draft.aiAct(D); $.Draft.confirm(D);
      this.g = $.Sim.create(D, D.game); this.speed = this.prefSpeed(); this.feedSeen = 0; this.render(el);
    };
  },
};

$.Views['match-live'] = (el: any) => Live.render(el);
// 중계 화면을 떠나면 그림판 참조와 안개용 보조 그림판(중계 화면 크기만큼 메모리)을 놓아준다. 경기 상태(Live.g)는 그대로 — 다시 들어오면 새로 만든다 (2.0.4)
if (typeof $.Router !== 'undefined' && $.Router.onRoute) $.Router.onRoute((r: any) => { if (r === 'match-live') return; Live.ctx = null; if (Live.fog) { Live.fog.width = Live.fog.height = 0; Live.fog = null; } });
  return { Live };
}

// ---------- js/lockerui.js ----------
export function install5() {
// 라커룸 (개편): 밴픽 · 전술과 같은 전용 화면.
//   왼쪽: 세트 리포트 (결과 · 오브젝트 · 라인 골드 · 선수 평점) + 고른 승리 공식이 얼마나 먹혔나
//   가운데: 회의 (코치 · 선수 대화, 감독의 선택은 카드로)
//   오른쪽: 다음 세트에 가져갈 결정 요약
//   대본 · 효과(script · react · choose · finish)는 locker.js 그대로 쓴다.
Object.assign($.Locker, {
  // 이 세트에 쓴 우리 전술 (밴픽 기록에서)
  usedPlan(L: any) {
    const S = $.App.state.draft, g = S && S.series && S.series.key === L.key ? S.series.games.find((x: any) => x.game === L.game) : null, T = g && g.tactics && g.tactics[L.us];
    return T && T.plan ? T.plan : null;
  },
  // 승리 공식 평가: [잘됨/보통/안됨, 문장]
  planCheck(L: any, P: any) {
    const W = $.Draft.WIN[P.win]; if (!W) return null;
    const m = Math.round(L.t / 60), key = P.key && L.pl.find((x: any) => x.id === P.key);
    let v = 0, txt = '';
    if (P.win === 'early') { const d = L.early.us - L.early.them; v = d >= 3 ? 1 : d <= -2 ? -1 : 0; txt = `15분 전 킬 ${L.early.us} : ${L.early.them}${v > 0 ? ' — 초반을 잡았습니다' : v < 0 ? ' — 초반 주도권을 내줬습니다' : ''}`; }
    else if (P.win === 'drag') { const d = L.drag.us - L.drag.them; v = L.soul === 'us' || d >= 2 ? 1 : L.soul === 'them' || d <= -2 ? -1 : 0; txt = `드래곤 ${L.drag.us} : ${L.drag.them}${L.soul ? ` · 영혼 ${L.soul === 'us' ? '확보' : '내줌'}` : ''}`; }
    else if (P.win === 'pick') { const d = L.kills.us - L.kills.them; v = d >= 6 ? 1 : d <= -4 ? -1 : 0; txt = `킬 ${L.kills.us} : ${L.kills.them}${v > 0 ? ' — 잘 끊어 냈습니다' : v < 0 ? ' — 오히려 우리가 잘렸습니다' : ''}`; }
    else if (P.win === 'split') { const d = L.towers.us - L.towers.them; v = d >= 3 ? 1 : d <= -2 ? -1 : 0; txt = `포탑 ${L.towers.us} : ${L.towers.them}${(L.lanes.TOP || 0) > 800 ? ' · 탑이 앞섰습니다' : ''}`; }
    else if (P.win === 'late') { v = m >= 30 ? (L.won ? 1 : 0) : L.won ? 0 : -1; txt = `${m}분 경기${m >= 30 ? ' — 원하던 후반까지 갔습니다' : ' — 후반까지 못 버텼습니다'}`; }
    const kt = key ? `핵심 ${key.name} 평점 ${key.r.toFixed(1)}${key.r >= 7.5 ? ' — 제 몫을 했습니다' : key.r < 5.5 ? ' — 막혔습니다' : ''}` : '';
    return { n: W.n, v, txt, kt, aggr: ($.Draft.AGGR.find((a: any) => a[0] === P.aggr) || [])[1], custom: P.custom };
  },
  report(L: any) {
    const my = $.Roster.team(), opp = $.Schedule.team(L.oppTeam), m = Math.floor(L.t / 60), s = String(L.t % 60).padStart(2, '0');
    const mine = L.pl.filter((x: any) => x.side === L.us).sort((a: any, b: any) => $.G.ROLES.indexOf(a.role) - $.G.ROLES.indexOf(b.role)), mvp = mine.slice().sort((a: any, b: any) => b.r - a.r)[0];
    const star = L.pl.filter((x: any) => x.side === L.them).sort((a: any, b: any) => b.r - a.r)[0];
    const stat = (l: any, a: any, b: any) => `<div class="l4-st"><b class="${a > b ? 'w' : ''}">${a}</b><span>${l}</span><b class="${b > a ? 'w' : ''}">${b}</b></div>`;
    const lane = (r: any) => { const v = L.lanes[r] || 0, w = Math.min(50, Math.abs(v) / 120); return `<div class="l4-ln"><span>${$.G.pos(r)}</span><div><i class="${v >= 0 ? 'p' : 'n'}" style="width:${w}%;${v >= 0 ? 'left:50%' : `right:50%`}"></i></div><em class="${v >= 0 ? 'p' : 'n'}">${v >= 0 ? '+' : '−'}${(Math.abs(v) / 1000).toFixed(1)}K</em></div>`; };
    const P = this.usedPlan(L), pc = P && this.planCheck(L, P);
    return `
      <div class="l4-res ${L.won ? 'win' : 'lose'}"><small>${L.game}${L.scrim ? '판' : '세트'} · ${m}:${s}</small><b>${L.won ? '승리' : '패배'}</b><span>${$.UI.esc(my.short)} ${L.kills.us} : ${L.kills.them} ${$.UI.esc(opp.short)}</span></div>
      <div class="l4-sts">${stat('드래곤', L.drag.us, L.drag.them)}${stat('바론', L.baron.us, L.baron.them)}${stat('포탑', L.towers.us, L.towers.them)}${stat('15분 전 킬', L.early.us, L.early.them)}</div>
      ${pc ? `<div class="l4-plan ${pc.v > 0 ? 'good' : pc.v < 0 ? 'bad' : ''}"><h5>승리 공식 · ${$.UI.esc(pc.n)}${pc.custom ? ' (세부 수정)' : ''} <em>${pc.v > 0 ? '먹혔다' : pc.v < 0 ? '안 먹혔다' : '반반'}</em></h5><p>${$.UI.esc(pc.txt)}</p>${pc.kt ? `<p>${$.UI.esc(pc.kt)}</p>` : ''}</div>` : ''}
      <h5 class="l4-h">라인 골드 차이</h5>${['TOP', 'JGL', 'MID', 'BOT', 'SUP'].map(lane).join('')}
      <h5 class="l4-h">선수 평점</h5>
      <div class="l4-pls">${mine.map((x: any) => `<div class="l4-pl ${x === mvp ? 'mvp' : ''}">${$.SoloQ.ic(x.c)}<span>${$.G.pos(x.role)}${$.UI.esc(x.name)}${x === mvp ? `<em>${L.won ? 'MVP' : '팀 최고'}</em>` : ''}</span><small>${x.k}/${x.d}/${x.a}</small><b class="${x.r >= 7.5 ? 'hi' : x.r < 5.5 ? 'lo' : ''}">${x.r.toFixed(1)}</b></div>`).join('')}</div>
      ${star ? `<div class="l4-star">상대 최고: ${$.SoloQ.ic(star.c)} <b>${$.UI.esc(star.name)}</b> ${star.k}/${star.d}/${star.a} · 평점 ${star.r.toFixed(1)}</div>` : ''}`;
  },
  // ---------- 팀 토크 (FM식) ----------
  //   선수마다 상태(자신감 · 집중 · 들뜸 · 무덤덤 · 긴장 · 의기소침 · 투지)가 있고, 감독은 대상(팀 · 라인 · 선수) × 톤 × 메시지를 고른다.
  //   반응은 대사 대신 상태 변화 + 짧은 한마디. 효과는 다음 세트 집중(OVR 보정)과 사기에 작게. 같은 선수에게 너무 많이 말하면 역효과.
  ST: { fired: ['투지', 2, 'g'], conf: ['자신감', 1, 'g'], focus: ['집중', 1, 'g'], flat: ['무덤덤', 0, 'n'], cocky: ['들뜸', -1, 'w'], nerv: ['긴장', -1, 'w'], down: ['의기소침', -2, 'b'] },
  TONES: [['calm', '차분하게'], ['firm', '단호하게'], ['passion', '열정적으로'], ['enc', '다독이며']],
  MSG: {
    praise: ['잘했다. 이 흐름 그대로 가자', '네가 오늘 제일 잘했다'],
    keep: ['들뜨지 마라. 아직 안 끝났다', '한 판 이긴 걸로 만족하지 마'],
    demand: ['더 보여줄 수 있잖아', '이번엔 네가 해 줘야 한다'],
    expect: ['다음 판도 이길 거라고 믿는다', '너라면 해낼 거라고 본다'],
    faith: ['한 판 졌다고 끝난 거 아니다', '난 너를 믿는다'],
    disap: ['이건 우리 경기력이 아니다', '오늘 너한테는 실망했다'],
    relax: ['부담 갖지 말고 하던 대로 하자', '결과는 신경 쓰지 말고 네 플레이 해'],
  },
  // 메시지 × 지금 상태 → 반응 점수 (-2 ~ +2)
  FX: {
    praise: { fired: 0, conf: 1, focus: 1, flat: 1, cocky: -1, nerv: 1, down: 0 },
    keep: { fired: 1, conf: 1, focus: 0, flat: 0, cocky: 2, nerv: -1, down: -2 },
    demand: { fired: -1, conf: 1, focus: 1, flat: 2, cocky: 1, nerv: -1, down: -1 },
    expect: { fired: 0, conf: 1, focus: 1, flat: 1, cocky: -1, nerv: -1, down: 0 },
    faith: { fired: 0, conf: 0, focus: 1, flat: 1, cocky: -1, nerv: 2, down: 2 },
    disap: { fired: -1, conf: -1, focus: 0, flat: 1, cocky: 2, nerv: -2, down: -2 },
    relax: { fired: -1, conf: -1, focus: 0, flat: -1, cocky: -1, nerv: 2, down: 1 },
  },
  msgsFor(L: any, solo?: any) {
    const p = solo && L.pl.find((x: any) => x.id === solo), out = L.won ? ['praise', 'keep', 'demand', 'expect', 'relax'] : ['faith', 'disap', 'relax', 'demand', 'expect'];
    if (!L.won && p && p.r >= 7) out.unshift('praise');   // 지고도 잘한 선수
    if (L.won && p && p.r < 5.6) out.push('disap');
    return out;
  },
  stateOf(L: any, x: any) {
    const m = this.mind(x.id), mo = ($.World.morale() || {})[x.id] || 0, died = (L.early15 || {})[x.id] || 0;
    if (L.won) { if (x.r >= 8 && m.amb >= 14 && !m.vet) return 'cocky'; if (x.r >= 7) return 'conf'; if (x.r < 5.5) return m.calm <= 10 ? 'nerv' : 'flat'; return mo < 0 ? 'flat' : 'focus'; }
    if (x.r < 5.5 || died >= 3) return m.calm <= 10 && !m.iron ? 'down' : 'nerv';
    if (x.r >= 7.5) return m.vet || m.iron ? 'focus' : 'flat';
    return m.calm <= 8 ? 'nerv' : 'flat';
  },
  tt(L: any) {
    if (!L.tt) { const st: Dict = {}; L.pl.filter((x: any) => x.side === L.us).forEach((x: any) => { st[x.id] = this.stateOf(L, x); }); L.tt = { st, st0: { ...st }, n: {}, log: [], line: {}, tone: 'calm', target: 'team' }; }
    return L.tt;
  },
  // 한 선수에게 한 말의 결과 (미리 보기용으로도 쓴다)
  judge(L: any, pid: any, msg: any, tone: any, many: any) {
    const T = this.tt(L), m = this.mind(pid), s = T.st[pid], n = T.n[pid] || 0;
    let v = (this.FX as Dict)[msg][s] ?? 0;
    const hard = msg === 'demand' || msg === 'disap' || msg === 'keep';
    if (tone === 'firm' && hard) v += m.iron || m.vet || m.amb >= 14 ? 1 : m.calm <= 9 ? -1 : 0;
    if (tone === 'passion') v = v > 0 ? v + (m.wild || m.young ? 1 : 0) : v - (m.calm <= 10 ? 1 : 0);
    if (tone === 'calm' && v < 0) v += 1;
    if (tone === 'enc' && (msg === 'faith' || msg === 'praise' || msg === 'relax')) v += m.young || m.calm <= 10 ? 1 : 0;
    if (tone === 'enc' && hard) v -= 1;
    // 성격: 베테랑 · 강철 멘탈은 위로보다 요구에, 어린 선수 · 멘탈이 약한 선수는 위로에, 야망이 큰 선수는 칭찬에 들뜬다
    if ((m.vet || m.iron) && (msg === 'faith' || msg === 'relax')) v -= 1;
    if ((m.vet || m.iron) && msg === 'demand') v += 1;
    if ((m.young || m.calm <= 9) && (msg === 'faith' || msg === 'relax') && v > 0) v += 1;
    if ((m.young || m.calm <= 9) && msg === 'disap') v -= 1;
    if (m.amb >= 15 && msg === 'praise' && s !== 'down') v -= 1;
    if (n >= 2) v -= n - 1;   // 같은 선수에게 세 번째부터는 잔소리
    v = Math.max(-2, Math.min(2, Math.round(v)));
    if (many && v === 2) v = 1;   // 여럿에게 하는 말은 한 명에게 하는 말보다 덜 닿는다
    const ns = v >= 2 ? (s === 'nerv' || s === 'down' ? 'focus' : 'fired') : v === 1 ? (s === 'conf' || s === 'cocky' ? 'conf' : 'focus') : v === 0 ? s : v === -1 ? (msg === 'praise' || msg === 'expect' ? 'cocky' : s === 'down' ? 'down' : 'nerv') : 'down';
    return { v, ns, nag: n >= 2 };
  },
  LINES: {
    fired: ['좋아요. 다음 판은 제가 찢을게요.', '네! 바로 보여드릴게요.', '피가 끓네요. 가시죠.', '이번엔 제가 끝내겠습니다.'],
    conf: ['네, 이 감 그대로 갈게요.', '걱정 마세요. 느낌 좋습니다.', '알겠습니다. 하던 대로요.'],
    focus: ['네, 집중하겠습니다.', '알겠어요. 기본부터 할게요.', '정신 차리고 할게요.', '네. 다시 맞춰 볼게요.'],
    flat: ['...네.', '알겠습니다.', '네, 그렇게 할게요.'],
    cocky: ['솔직히 상대 별거 없던데요.', '이번 판도 쉽게 갈 것 같아요.', '네네, 알죠.'],
    nerv: ['...네, 해 볼게요.', '부담되긴 하네요.', '제가 또 실수하면 어떡하죠.'],
    down: ['...죄송합니다.', '제가 다 망친 것 같아요.', '...네.'],
    nag: ['감독님, 알겠다니까요.', '네… 몇 번째인지.', '이제 그만 말씀하셔도 돼요.'],
  },
  apply(L: any, msg: any) {
    const T = this.tt(L), mine = L.pl.filter((x: any) => x.side === L.us), grp: Dict = { top: ['TOP', 'JGL'], mid: ['MID'], bot: ['BOT', 'SUP'] };
    const ids = T.target === 'team' ? mine.map((x: any) => x.id) : grp[T.target] ? mine.filter((x: any) => grp[T.target].includes(x.role)).map((x: any) => x.id) : [T.target];
    const txt = (this.MSG as Dict)[msg][T.target === 'team' || grp[T.target] ? 0 : 1];
    const to = T.target === 'team' ? '팀 전체' : grp[T.target] ? ({ top: '탑 · 정글', mid: '미드', bot: '바텀' } as Dict)[T.target] : (mine.find((x: any) => x.id === T.target) || {}).name;
    T.log.push({ who: 'me', to, tone: (this.TONES.find((t: any) => t[0] === T.tone) || [])[1], text: txt });
    const res = ids.map((pid: any) => ({ pid, ...this.judge(L, pid, msg, T.tone, ids.length > 1) }));
    res.forEach((r: any) => { T.st[r.pid] = r.ns; T.n[r.pid] = (T.n[r.pid] || 0) + 1; const pool = r.nag ? this.LINES.nag : (this.LINES as Dict)[r.ns]; T.line[r.pid] = pool[Math.floor($.G.rand(L.key + L.game + r.pid + T.log.length, 'tt') * pool.length) % pool.length]; });
    // 대표 반응 1~2명 (변화가 큰 순)
    res.slice().sort((a: any, b: any) => Math.abs(b.v) - Math.abs(a.v)).slice(0, ids.length > 1 ? 2 : 1).forEach((r: any) => T.log.push({ who: r.pid, text: T.line[r.pid], st: r.ns }));
    if (T.target !== 'team' && !grp[T.target] && typeof $.Rel !== 'undefined') $.Rel.add(T.target, Math.sign(res[0].v) * 2, `라커룸: ${txt}`);
  },
  // 코치 조언: 팀 전체에 가장 잘 먹힐 톤 × 메시지, 그리고 따로 챙길 선수
  advise(L: any) {
    const T = this.tt(L), mine = L.pl.filter((x: any) => x.side === L.us);
    let best: any = null; this.TONES.forEach(([tone]: any) => this.msgsFor(L).forEach((msg: any) => { const v = mine.reduce((a: any, x: any) => a + this.judge(L, x.id, msg, tone, true).v, 0); if (!best || v > best.v) best = { tone, msg, v }; }));
    const worry = mine.filter((x: any) => ['down', 'cocky', 'nerv'].includes(T.st[x.id])).sort((a: any, b: any) => (this.ST as Dict)[T.st[a.id]][1] - (this.ST as Dict)[T.st[b.id]][1])[0];
    const mood = (() => { const c: Dict = {}; mine.forEach((x: any) => { const g = (this.ST as Dict)[T.st[x.id]][2]; c[g] = (c[g] || 0) + 1; }); return c.b || c.w >= 3 ? '분위기가 가라앉아 있습니다' : c.g >= 4 ? '분위기가 좋습니다' : '분위기는 무난합니다'; })();
    return { best, worry, mood };
  },
  stCard(L: any, x: any) {
    const T = this.tt(L), s = T.st[x.id], st = (this.ST as Dict)[s], hit = $.Player.find(x.id), ch0 = s !== T.st0[x.id];
    return `<button class="t4-pc ${T.target === x.id ? 'on' : ''}" data-tg="${x.id}">${hit ? $.G.face(hit.p, 'lk-av') : '<div class="lk-av">?</div>'}
      <div class="t4-nm">${$.G.pos(x.role)}<b>${$.UI.esc(x.name)}</b><small>평점 ${x.r.toFixed(1)}</small></div>
      <span class="t4-st ${st[2]}">${ch0 ? `<s>${(this.ST as Dict)[T.st0[x.id]][0]}</s> → ` : ''}${st[0]}</span>
      ${T.line[x.id] ? `<p>“${$.UI.esc(T.line[x.id])}”</p>` : '<p class="e">아직 아무 말도 안 했습니다</p>'}<i class="t4-n">${'●'.repeat(Math.min(3, T.n[x.id] || 0))}</i></button>`;
  },
  talkHtml(L: any) {
    const T = this.tt(L), mine = L.pl.filter((x: any) => x.side === L.us).sort((a: any, b: any) => $.G.ROLES.indexOf(a.role) - $.G.ROLES.indexOf(b.role)), A = this.advise(L), sc = L.sc;
    const solo = !['team', 'top', 'mid', 'bot'].includes(T.target) && T.target, msgs = this.msgsFor(L, solo);
    const coachSay = [sc.say[0], ...sc.say.filter((x: any) => x[0] === 'coach').slice(1, 2)].filter(Boolean).map((x: any) => x[1]);
    return `
      <div class="t4-coach"><div class="lk-av">${(this.coach().name || '코')[0]}</div><div><small>${$.UI.esc(this.coach().name)} 코치</small>
        ${coachSay.map((t: any) => `<p>${$.UI.esc(t)}</p>`).join('')}
        <p class="adv">${A.mood}. ${A.best ? `팀 전체에는 <b>${this.TONES.find((t: any) => t[0] === A.best.tone)![1]}</b> “${$.UI.esc((this.MSG as Dict)[A.best.msg][0])}” 쪽을 권합니다.` : ''}${A.worry ? ` ${$.UI.esc(A.worry.name)} 선수는 ${(this.ST as Dict)[T.st[A.worry.id]][0]} 상태라 따로 챙기는 게 좋겠습니다.` : ''}</p></div></div>
      <div class="t4-cards">${mine.map((x: any) => this.stCard(L, x)).join('')}</div>
      <div class="t4-comp">
        <div class="t4-row"><span>누구에게</span><div class="seg t4-tg">${[['team', '팀 전체'], ['top', '탑 · 정글'], ['mid', '미드'], ['bot', '바텀']].map(([v, n]: any) => `<button class="${T.target === v ? 'on' : ''}" data-tg="${v}">${n}</button>`).join('')}${solo ? `<button class="on" data-tg="${solo}">${$.UI.esc((mine.find((x: any) => x.id === solo) || {}).name || '')}</button>` : '<button disabled>선수 카드를 눌러 한 명에게</button>'}</div></div>
        <div class="t4-row"><span>어떻게</span><div class="seg t4-tone">${this.TONES.map(([v, n]: any) => `<button class="${T.tone === v ? 'on' : ''}" data-tone="${v}">${n}</button>`).join('')}</div></div>
        <div class="t4-row"><span>무슨 말을</span><div class="t4-msgs">${msgs.map((m: any) => `<button class="${A.best && T.target === 'team' && A.best.msg === m && A.best.tone === T.tone ? 'rec' : ''}" data-msg="${m}">${$.UI.esc((this.MSG as Dict)[m][solo ? 1 : 0])}</button>`).join('')}</div></div>
      </div>`;
  },
  logHtml(L: any) {
    const T = this.tt(L);
    return T.log.length ? T.log.map((x: any) => x.who === 'me' ? `<div class="t4-lg me"><small>감독 → ${$.UI.esc(x.to)} · ${$.UI.esc(x.tone || '')}</small><p>${$.UI.esc(x.text)}</p></div>` : `<div class="t4-lg"><small>${$.UI.esc((L.pl.find((p: any) => p.id === x.who) || {}).name || '')} · <i class="t4-st ${(this.ST as Dict)[x.st][2]}">${(this.ST as Dict)[x.st][0]}</i></small><p>${$.UI.esc(x.text)}</p></div>`).join('')
      : '<p class="cr-dim">아직 한 말이 없습니다. 말을 하지 않아도 다음 세트로 넘어갈 수 있습니다.</p>';
  },
  async render(el: any) {
    el.innerHTML = '<div class="placeholder-view"><p>라커룸 준비 중…</p></div>';
    await Promise.all([$.Portal.ready, $.Champions.load(), $.Mastery.load()]);
    const L = this.st();
    if (!L) { if ($.MatchLock.on()) return $.Router.go('match-draft'); el.innerHTML = `<div class="cr-page">${$.Career.head('라커룸', '경기 전 라커룸 토크가 없습니다.')}</div>`; return; }
    this.el = el; L.sc ||= this.script(L); this.tt(L);
    const my = $.Roster.team(), opp = $.Schedule.team(L.oppTeam), S = $.App.state.draft, sc = S && S.series ? $.Season.seriesScore(S.series) : {}, u = L.scrim ? '판' : '세트';
    const side = !L.won && !L.scrim;
    el.innerHTML = `<div class="d2 l4">
      <header class="d2-top">
        <div class="d2-tm">${$.G.team(my, 'lg')}<b>${$.UI.esc(my.name)}</b><small>우리</small>${L.bo > 1 ? `<span class="d2-sc">${sc[my.id] || 0}</span>` : ''}</div>
        <div class="d2-mid"><div class="d2-ev">${L.game}${u} ${L.won ? '승리' : '패배'} 후</div><div class="d2-ph"><span>라커룸 · 팀 토크</span></div></div>
        <div class="d2-tm r">${L.bo > 1 ? `<span class="d2-sc">${sc[opp.id] || 0}</span>` : ''}<b>${$.UI.esc(opp.name)}</b>${$.G.team(opp, 'lg')}</div>
      </header>
      <main class="l4-main">
        <section class="l4-left">${this.report(L)}</section>
        <section class="l4-mid t4">${this.talkHtml(L)}</section>
        <aside class="l4-right"><h4>회의 기록</h4><div class="t4-log">${this.logHtml(L)}</div>
          ${side ? `<div class="t4-side"><h5>다음 ${u} 진영 (진 팀이 고릅니다)</h5><div class="seg">${[['B', '블루 · 첫 픽'], ['R', '레드 · 마지막 픽']].map(([v, n]: any) => `<button class="${(L.picks.side || 'B') === v ? 'on' : ''}" data-side="${v}">${n}</button>`).join('')}</div></div>` : ''}
          ${this.subHtml(my, u)}
          <p class="l4-note">한 말은 숫자로 보이지 않고 다음 ${u} 집중과 사기에 작게 반영됩니다. 같은 선수에게 세 번 넘게 말하면 잔소리로 듣습니다. 다음 ${u} 작전은 전술 화면의 승리 공식에서 정합니다.</p>
          <div class="t4-go"><button class="btn-ghost lk-skip">코치에게 맡기기</button><button class="btn-primary lk-go">${L.game + 1}${u} 밴픽으로 →</button></div></aside>
      </main></div>`;
    const re = () => { const keep = (el.querySelector('.t4-log') || {}).scrollTop; this.render(el).then(() => { const lg = el.querySelector('.t4-log'); if (lg) lg.scrollTop = lg.scrollHeight; }); };
    el.querySelector('.l4').onclick = (e: any) => {
      const b = e.target.closest('button'); if (!b || b.disabled) return; const T = this.tt(L);
      if (b.dataset.tg) { T.target = T.target === b.dataset.tg && !['team', 'top', 'mid', 'bot'].includes(b.dataset.tg) ? 'team' : b.dataset.tg; return re(); }
      if (b.dataset.tone) { T.tone = b.dataset.tone; return re(); }
      if (b.dataset.msg) { this.apply(L, b.dataset.msg); return re(); }
      if (b.dataset.side) { L.picks.side = b.dataset.side; return re(); }
      if (b.dataset.subin) { const h = $.Player.find(b.dataset.subin); if (h && h.t.id === my.id) { $.Locker.subIn(h.p, L.key); $.UI.toast(`${h.p.name} → 다음 ${u} ${$.G.ROLE_KO[h.p.role]} 출전`); } return re(); }
      if (b.classList.contains('lk-skip')) return this.finish(true);
      if (b.classList.contains('lk-go')) return this.finish(false);
    };
  },
  // 교체는 이 시리즈에만: 처음 바꿀 때 원래 주전 지정을 기억해 두고, 시리즈가 끝나면 되돌린다 (Locker.subRestore)
  subIn(p: any, key: any) {
    const st = ($.App.state.starters ||= {}), X = $.App.state.lockerSub;
    if (!X || X.key !== key) { if (X) this.subRestore(); $.App.state.lockerSub = { key, prev: {} }; }
    const prev = $.App.state.lockerSub.prev; if (!(p.role in prev)) prev[p.role] = st[p.role] ?? null;
    st[p.role] = p.id; $.Squad.apply();
  },
  subRestore() {
    const X = $.App.state.lockerSub; if (!X) return; $.App.state.lockerSub = null;
    const st = ($.App.state.starters ||= {}); Object.entries(X.prev).forEach(([r, id]: any) => { if (id == null) delete st[r]; else st[r] = id; });
    $.Squad.apply();
  },
  // 선수 교체 (디스코드 의견): 다음 세트에 뛸 선수를 라커룸에서 바로 바꾼다 — 이 시리즈에만 (끝나면 원래 주전으로) (국제대회는 등록 명단 안에서만)
  subHtml(my: any, u: any) {
    const reg = typeof $.Register !== 'undefined' && $.Register.forTeam(my), inReg = (id: any) => !reg || Object.values(reg.starters || {}).includes(id) || (reg.subs || []).includes(id);
    const line = $.Draft.lineup(my), rows = $.G.ROLES.map((r: any, i: any) => { const cur = line[i], alt = my.players.filter((p: any) => p.role === r && p !== cur && inReg(p.id)); return alt.length ? [r, cur, alt] : null; }).filter(Boolean);
    if (!rows.length) return '';
    return `<div class="t4-side l4-sub"><h5>선수 교체 <small>다음 ${u}에 뛸 선수 · 이 시리즈에만</small></h5>${rows.map(([r, cur, alt]: any) => `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:6px 0">${$.G.pos(r)}<b style="font-size:13px">${cur ? $.UI.esc(cur.name) : '공석'}</b><span class="cr-dim" style="font-size:12px">→</span>${alt.map((p: any) => `<button class="btn-ghost sm" data-subin="${p.id}" title="OVR ${p.ovr || '-'}">${$.UI.esc(p.name)} <small>${p.ovr || ''}</small></button>`).join('')}</div>`).join('')}</div>`;
  },
  // 다음 세트로: 팀 토크 결과(상태 → 집중 보정 · 사기)를 시리즈에 남기고 밴픽 시작
  finish(skip: any) {
    const L = this.st(); if (!L) return;
    const S = $.App.state.draft; if (!S || S.series.key !== L.key) { $.App.state.locker = null; $.Router.go('portal-overview'); return; }
    const T = this.tt(L);
    if (skip && !T.log.length) { const A = this.advise(L); if (A.best) { T.target = 'team'; T.tone = A.best.tone; this.apply(L, A.best.msg); } }   // 코치에게 맡기면 코치 추천대로 한마디
    const boost: Dict = {}, mor = $.World.morale();
    Object.keys(T.st).forEach((pid: any) => { if (T.st[pid] === T.st0[pid] && !T.n[pid]) return; const v = (this.ST as Dict)[T.st[pid]][1]; boost[pid] = v; if (Math.abs(v) >= 2 || (T.n[pid] && v)) mor[pid] = (mor[pid] || 0) + Math.sign(v); });
    const series = S.series, sc = L.sc || this.script(L), tp = sc.topics.find((x: any) => x.id === 'plan'), rp = tp && tp.plans.find((x: any) => x[0] === tp.rec);
    series.plan = rp ? { banRole: rp[3], focus: rp[4] || null } : { banRole: null, focus: null };   // 밴 방향 · 공략 라인은 코치가 정한다 (작전은 전술 화면에서)
    series.boost = boost;
    const best = L.pl.filter((x: any) => x.side === L.us).sort((a: any, b: any) => b.r - a.r)[0];
    series.oppPlan = { banRole: best ? best.role : null, focus: null };
    const side = L.picks.side || (L.scrim ? (L.game % 2 ? 'R' : 'B') : L.won ? 'R' : 'B');
    $.App.state.locker = null;
    $.Draft.start({ opp: L.oppTeam, side, mode: L.mode, bo: L.bo, key: L.official ? L.key : null, continueSeries: true });
    $.Router.go('match-draft');
  },
} as Dict);

// 시리즈가 끝나면 라커룸 교체를 되돌린다: 공식 경기 기록 때 + 매일 (스크림 · 중간에 그만둔 시리즈)
(() => {
  const after = (id: any) => { if ($.App.state.lockerSub && $.App.state.lockerSub.key === id) $.Locker.subRestore(); };   // 시리즈가 끝나면 교체 출전 되돌리기
  if (flatSeries()) seriesAfter.locker = after;   // 시즌 모듈의 recordSeries에서 (season.ts)
  else { const rec = $.Season.recordSeries.bind($.Season); $.Season.recordSeries = (id: any, series: any) => { const r = rec(id, series); try { after(id); } catch (e: any) { console.warn('[locker]', e); } return r; }; }
  $.Engine.daily.unshift(() => { const X = $.App.state.lockerSub; if (!X) return; const S = $.App.state.draft; if (!S || !S.series || S.series.key !== X.key || $.Season.seriesOver(S.series)) $.Locker.subRestore(); });
})();
}

// ---------- js/trainui.js ----------
export function install6() {
// 훈련 화면 개편 + 코치에게 맡기기, 다음 상대 확정 알림
//   팀 훈련: 위 팔레트에서 활동을 고르고 칸을 눌러 칠한다 (예전에는 칸을 누를 때마다 활동이 돌아가며 바뀌었다). 요일마다 이번 주 경기 · 스크림 · 일정 표시
//   코치에게 맡기기: 매일 시기(스토브 · 시즌 · 결전 주간)와 피로를 보고 코치가 주간 계획을 고르고, 개인 훈련(집중 분야 · 강도)도 정한다
//   다음 상대 확정: 플레이오프 · 국제대회에서 우리 다음 경기 상대가 정해지면 진행을 멈추고 알린다 (상위 시드라 기다리는 경우 등)
(() => {
  const T = $.Training;
  // ---------- 코치에게 맡기기 ----------
  T.autoPick = function () {
    const today = $.Clock.today(), F = this.st(), my = $.App.state.teamId;
    if (typeof $.Market !== 'undefined' && $.Market.stove(today)) return ['stove', '비시즌이라 쉬면서 개인 기량을 다집니다'];
    const nx = $.Schedule.next(my, today), e = nx && $.Schedule.eventOf(nx), soon = nx && $.Fmt.daysBetween(today, nx.t.slice(0, 10)) <= 7;
    if (soon && e && (e.kind === 'playoffs' || e.kind === 'intl' || e.league === 'INTL')) return ['big', '중요한 경기가 다가와 스크림 · 리뷰 위주로 갑니다'];
    if (F.fat > 62) return ['light', '피로가 쌓여 저녁 스크림을 휴식으로 바꿨습니다'];
    return ['season', '정규 시즌 기본 계획입니다'];
  };
  T.PRESETS.light = { label: '회복 주간 (피로 관리)', grid: T.PRESETS.season.grid.map((r: any) => r.split(',').map((a: any, i: any) => i === 2 && (a === 'scrim' || a === 'soloq') ? 'rest' : a).join(',')) };
  const plan = T.plan.bind(T);
  T.plan = function () {
    const s = plan();
    if (s.auto) { const [k, why] = this.autoPick(); if (s.preset !== k || !s.grid) { s.preset = k; s.grid = this.PRESETS[k].grid.map((r: any) => r.split(',')); } s.why = why; }
    return s;
  };
  // 개인 훈련 자동: 가장 약한 능력치 묶음을 집중, 컨디션이 낮으면 가볍게
  T.GROUP_FOCUS = { physical: 'mechanics', macro: 'macro', mental: 'mental', role: 'lane' };
  T.autoInd = function () {
    const t = $.Roster.team(), s = ($.App.state.individual ||= {}); if (!t) return;
    t.players.filter((p: any) => p.role !== 'COACH').forEach((p: any) => {
      const A = p.attributes || {}, avg = (g: any) => { const v = Object.values(A[g] || {}).filter((x: any) => typeof x === 'number'); return v.length ? v.reduce((a: any, b: any) => a + b, 0) / v.length : 99; };
      const g = Object.keys(this.GROUP_FOCUS).sort((a: any, b: any) => avg(a) - avg(b))[0], cond = ($.Cond.st().f[p.id] || 0);
      s[p.id] = { ...(s[p.id] || {}), focus: this.GROUP_FOCUS[(g as any)] || 'teamfight', int: cond < -.3 ? 'low' : cond > .3 ? 'high' : 'mid' };
    });
  };
  const daily = T.daily.bind(T);
  T.daily = function (today: any) { const s = this.plan(); if (s.auto && this.dayIdx(today) === 0) this.autoInd(); return daily(today); };

  // ---------- 팀 훈련 화면 ----------
  T.brush = 'scrim';
  T.weekInfo = function () {
    const today = $.Clock.today(), mon = $.Store.addDays(today, -this.dayIdx(today)), my = $.App.state.teamId;
    return this.DAYS.map((d: any, j: any) => {
      const day = $.Store.addDays(mon, j), m = $.Schedule.forTeam(my).find((x: any) => x.t.slice(0, 10) === day), sc = ($.App.state.scrims || []).find((x: any) => x.on === day && x.status === 'accepted');
      const ev = typeof $.Away !== 'undefined' && $.Away.teamOn(day);
      return { day, today: day === today, tag: m ? `vs ${($.Schedule.opponent(m, my) || {}).short || '?'}` : ev ? '일정' : sc ? `스크림 ${($.Schedule.team(sc.team) || {}).short || ''}` : '', kind: m ? 'match' : ev ? 'ev' : sc ? 'scrim' : '' };
    });
  };
  T.schedule = async function (el: any) {
    await $.Portal.ready;
    const s = this.plan(), keys = Object.keys(this.ACT), F = this.st(), w = this.weekFx(s.grid), W = this.weekInfo();
    const count: Dict = {}; s.grid.flat().forEach((a: any) => count[a] = (count[a] || 0) + 1);
    const delta = (v: any, unit: any = '') => v > .05 ? `<em class="pos">▲ ${v.toFixed(1)}${unit}</em>` : v < -.05 ? `<em class="neg">▼ ${(-v).toFixed(1)}${unit}</em>` : '<em>–</em>';
    el.innerHTML = `
      <div class="cr-page tr2">
        <div class="card tr2-head">
          <div><h2>팀 훈련</h2><span>${s.auto ? `코치가 맡고 있습니다 · ${$.UI.esc(s.why || '')}` : '활동을 고른 뒤 칸을 눌러 칠하세요 · 매일 그날 요일 계획대로 효과가 납니다'}</span></div>
          <div class="tr2-tools">
            <select class="ch-sort tr-preset" ${s.auto ? 'disabled' : ''}>${Object.entries(this.PRESETS).map(([k, p]: any) => `<option value="${k}" ${s.preset === k ? 'selected' : ''}>${p.label}</option>`).join('')}</select>
            <button class="tr2-auto ${s.auto ? 'on' : ''}"><i></i>코치에게 맡기기</button>
          </div>
        </div>
        <div class="tr2-main">
          <div class="card tr2-board ${s.auto ? 'locked' : ''}">
            <div class="tr2-pal">${keys.map((k: any) => `<button data-a="${k}" class="${this.brush === k ? 'on' : ''}" style="--c:${this.ACT[k][1]}"><i></i>${this.ACT[k][0]}<small>${count[k] || 0}</small></button>`).join('')}</div>
            <div class="tr2-grid">
              <div></div>${W.map((x: any, j: any) => `<div class="tr2-day ${x.today ? 'today' : ''}"><b>${this.DAYS[j]}</b><small>${x.day.slice(5).replace('-', '.')}</small>${x.tag ? `<i class="${x.kind}">${$.UI.esc(x.tag)}</i>` : '<i></i>'}</div>`).join('')}
              ${this.SLOTS.map((sl: any, i: any) => `<div class="tr2-slot">${sl}</div>${s.grid.map((day: any, j: any) => { const a = day[i], [l, c] = this.ACT[a]; return `<button class="tr2-cell ${W[j].today ? 'today' : ''}" data-d="${j}" data-s="${i}" style="--c:${c}">${l}</button>`; }).join('')}`).join('')}
            </div>
            <p class="tr2-hint">${s.auto ? '직접 고치려면 "코치에게 맡기기"를 끄세요.' : '팁: 칸을 누른 채 옆으로 끌면 여러 칸을 한 번에 칠합니다.'}</p>
          </div>
          <div class="tr2-side">
            <div class="card"><h3>지금 상태</h3>
              <div class="tr2-kv"><span>팀워크</span><b>${F.tw.toFixed(1)} <small>/ 10</small></b>${delta(Math.max(0, Math.min(10, F.tw + w.tw)) - F.tw, ' · 1주 뒤')}</div>
              <div class="tr2-bar"><i style="width:${F.tw * 10}%"></i></div>
              <div class="tr2-kv"><span>피로</span><b>${Math.round(F.fat)} <small>/ 100</small></b>${delta(Math.max(0, Math.min(100, F.fat + w.fat)) - F.fat, ' · 1주 뒤').replace('pos', 'tmp').replace('neg', 'pos').replace('tmp', 'neg')}</div>
              <div class="tr2-bar fat ${F.fat > 60 ? 'hot' : ''}"><i style="width:${F.fat}%"></i></div>
              <p>${F.fat > 60 ? '피로가 60을 넘어 매일 컨디션이 깎입니다. 휴식을 늘리세요.' : '피로가 60을 넘으면 매일 컨디션이 깎입니다.'} 팀워크는 6이 평균이고 경기력에 더해집니다.</p></div>
            <div class="card"><h3>활동 효과 <small>(1칸마다)</small></h3>
              ${[['scrim'], ['review'], ['soloq', '연습 챔피언 숙련도'], ['ind', '개인 훈련 효과'], ['meet'], ['media'], ['rest']].map(([k, extra]: any) => { const E = $.Training.EFF[k] || {}, sg = (v: any) => (v > 0 ? '+' : '−') + Math.abs(v), d = [extra, E.tw ? `팀워크 ${sg(E.tw)}` : '', E.mor ? `사기 ${sg(E.mor)}` : '', E.cond ? `컨디션 ${sg(E.cond)}` : '', E.fat ? `피로 ${sg(E.fat)}` : ''].filter(Boolean).join(' · '); return [k, d]; }).map(([k, d]: any) => `<div class="tr2-fx"><i style="background:${this.ACT[k][1]}"></i><b>${this.ACT[k][0]}</b><span>${d}</span></div>`).join('')}<p class="tr2-fxn">활동과 상관없이 하루마다 팀워크 −0.03 · 피로 −3</p></div>
          </div>
        </div>
      </div>`;
    $.$('.tr-preset', el).onchange = (e: any) => { s.preset = e.target.value; s.touched = true; s.grid = this.PRESETS[s.preset].grid.map((r: any) => r.split(',')); this.schedule(el); };
    $.$('.tr2-auto', el).onclick = () => { s.auto = !s.auto; if (s.auto) { s.preset = null; s.touched = false; this.plan(); this.autoInd(); } $.UI.toast(s.auto ? '코치가 팀 훈련 · 개인 훈련을 맡습니다' : '훈련을 직접 정합니다'); this.schedule(el); };
    $.$('.tr2-pal', el).onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; this.brush = b.dataset.a; $.$$('.tr2-pal button', el).forEach((x: any) => x.classList.toggle('on', x === b)); };
    if (s.auto) return;
    let down = false;
    const paint = (c: any) => { if (!c) return; const row = s.grid[+c.dataset.d], i = +c.dataset.s; if (row[i] === this.brush) return; row[i] = this.brush; s.touched = true; const [l, col] = this.ACT[this.brush]; c.textContent = l; c.style.setProperty('--c', col); };
    const grid = $.$('.tr2-grid', el);
    grid.onpointerdown = (e: any) => { const c = e.target.closest('.tr2-cell'); if (!c) return; down = true; paint(c); e.preventDefault(); };
    grid.onpointerover = (e: any) => { if (down) paint(e.target.closest('.tr2-cell')); };
    const up = () => { if (down) { down = false; this.schedule(el); } };
    grid.onpointerup = up; grid.onpointerleave = up;
  };
  // ---------- 다음 상대 확정 알림 ----------
  $.Engine.on((today: any) => {
    try {
      const my = $.App.state.teamId; if (!my || $.App.state.unemployed || !$.Schedule.matches) return;
      const S = ($.App.state.oppSeen ||= { init: false, ids: {} });
      const L = $.Schedule.forTeam(my).filter((m: any) => m.t1 && m.t2 && m.t.slice(0, 10) >= today && !$.Season.st()[m.id]);
      if (!S.init) { L.forEach((m: any) => { S.ids[m.id] = m.t1 + m.t2; }); S.init = true; return; }
      L.forEach((m: any) => {
        const k = m.t1 + m.t2; if (S.ids[m.id] === k) return; S.ids[m.id] = k;
        const e = $.Schedule.eventOf(m); if (!e || !(e.kind === 'playoffs' || e.kind === 'intl' || e.league === 'INTL' || /po|playoff|final/i.test(e.base || ''))) return;
        const o = $.Schedule.opponent(m, my); if (!o) return;
        $.Inbox.push({ from: { name: '분석관', role: 'coach' }, subject: `다음 상대 확정 — ${o.name}`, priority: 'urgent', stop: true, link: 'match-next',
          body: `${e.label || ''} 다음 경기 상대가 ${$.Sim.josa(o.name, '으로', '로')} 정해졌습니다.\n\n${$.Fmt.dayLabel(m.t.slice(0, 10))} · ${m.bo ? `${m.bo}판 ${Math.ceil(m.bo / 2)}선승` : ''}\n\n상대 분석과 훈련 계획을 점검해 보세요.` });
      });
    } catch (e: any) { console.warn('[oppSeen]', e); }
  });
})();
$.Views['training-schedule'] = (el: any) => $.Training.schedule(el);
}

// ---------- js/awardpost.js ----------
export function install7() {
/* LM 27 — 시상 포스터 · 올프로 감독 투표 (2.0.5)
   · 시상 기사(올프로 1st · 2nd · 3rd 팀, 올해의 선수 · 신인상 · 올해의 감독 · 파이널 MVP)는 글 대신 포스터로 보여 준다
     기사에 aw: { k, y, i?, ids[], tm[], label? } 가 붙어 있으면 뉴스 카드 · 기사 화면에서 이 포스터를 그린다 (js/news.js)
   · 올프로 투표: LCK 플레이오프(시즌 결승)가 끝나면 LCK 감독에게 투표 용지가 온다. 3일 뒤 발표
     미디어 20표 + LCK 10개 팀 감독 10표, 포지션마다 1위 5점 · 2위 3점 · 3위 1점. 자기 팀 선수에게도 투표할 수 있다
     감독(사용자)이 투표하지 않거나 기권하면 우리 팀 표는 다른 감독들과 같은 방식으로 정해진다 */
const AwardPost: Dict = {
  TITLE: {
    allpro: ['ALL-PRO TEAM', '올프로'], poy: ['PLAYER OF THE YEAR', '올해의 선수'], roty: ['ROOKIE OF THE YEAR', '신인상'],
    fmvp: ['FINALS MVP', '파이널 MVP'], coy: ['COACH OF THE YEAR', '올해의 감독'],
  },
  team(id: any) { return (id && $.App.db && ($.App.db.teams.find((t: any) => t.id === id) || ($.Schedule.team && $.Schedule.team(id)))) || null; },
  logo(t: any, cls: any = 'awp-lg') { return t && t.logo ? `<img class="${cls}" src="${t.logo}" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.remove()">` : ''; },
  photo(p: any) {
    const ini = `<b class="awp-ini">${$.UI.esc((p && p.name || '?').slice(0, 1))}</b>`;
    return p && p.photo ? `<img src="${p.photo}" alt="" referrerpolicy="no-referrer" loading="lazy" data-fb="${$.UI.esc(ini)}" onerror="this.outerHTML=this.dataset.fb">` : ini;
  },

  poster(aw: any, size: any = '') {
    try {
      const [en, ko] = this.TITLE[aw.k] || ['AWARD', '시상'], Y = aw.y || '';
      if (aw.k === 'allpro') {
        const tag = `${(aw.i || 0) + 1}${['ST', 'ND', 'RD'][aw.i || 0]}`;
        return `<div class="awp awp-team r${(aw.i || 0) + 1} ${size}">
          <div class="awp-head"><small>${Y} LCK</small><b>ALL-PRO ${tag} TEAM</b></div>
          <div class="awp-row">${(aw.ids || []).map((id: any, j: any) => {
            const h = $.Player.find(id), p = h ? h.p : { name: id }, t = this.team(aw.tm && aw.tm[j]) || (h && h.t);
            return `<div class="awp-p" style="--c:${(t && t.color) || '#334'}"><div class="awp-ph">${this.photo(p)}</div><i>${$.G.ROLE_KO[p.role] || ''}</i><b>${$.UI.esc(p.name)}</b><span>${this.logo(t)}${$.UI.esc(t ? t.short : '')}</span></div>`;
          }).join('')}</div></div>`;
      }
      const t = this.team(aw.tm && aw.tm[0]);
      if (aw.k === 'coy') {
        return `<div class="awp awp-one k-coy ${size}" style="--c:${(t && t.color) || '#334'}"><div class="awp-ph awp-tl">${this.logo(t, '') || `<b class="awp-ini">${$.UI.esc(t ? t.short : '?')}</b>`}</div>
          <div class="awp-txt"><small>${Y} LCK</small><b>${en}</b><strong>${$.UI.esc(aw.label || '')}</strong><span>${$.UI.esc(t ? t.name : '')}</span></div></div>`;
      }
      const h = $.Player.find((aw.ids || [])[0]), p = h ? h.p : { name: (aw.ids || [])[0] || '-' }, tt = t || (h && h.t);
      return `<div class="awp awp-one k-${aw.k} ${size}" style="--c:${(tt && tt.color) || '#334'}"><div class="awp-ph">${this.photo(p)}</div>
        <div class="awp-txt"><small>${aw.k === 'fmvp' ? $.UI.esc(aw.label || '') : `${Y} LCK`}</small><b>${en}</b><em>${ko}</em><strong>${$.UI.esc(p.name)}</strong><span>${this.logo(tt)}${$.UI.esc(tt ? tt.name : '')}${$.G.ROLE_KO[p.role] ? ` · ${$.G.ROLE_KO[p.role]}` : ''}</span></div></div>`;
    } catch (e: any) { console.warn('[awardpost]', e); return ''; }
  },

  // ---------- 올프로 투표 ----------
  PTS: [5, 3, 1],
  MEDIA: 20,
  cands(R: any, role: any, n: any = 8) { return R.filter((x: any) => x.p.role === role).slice(0, n); },
  // R: Awards.ranked 결과, mine: { TOP: [pid, pid, pid], ... } (우리 팀 감독 표)
  count(Y: any, R: any, mine: any) {
    const lck = $.App.db.teams.filter((t: any) => t.league === 'LCK'), my = $.App.state.teamId, pts: Dict = {};
    const voters = [...Array.from({ length: this.MEDIA }, (_: any, i: any) => ({ id: 'm' + i })), ...lck.map((t: any) => ({ id: 'c' + t.id, tid: t.id }))];
    $.G.ROLES.forEach((role: any) => {
      const C = this.cands(R, role);
      voters.forEach((v: any) => {
        const ok = C;
        let order = ok.map((x: any) => ({ x, s: x.s + ($.G.rand(Y + v.id + x.pid, 'apv') - .5) * .6 })).sort((a: any, b: any) => b.s - a.s).map((o: any) => o.x);
        if (mine && v.tid === my && mine[role] && mine[role].length) {   // 감독이 고른 순서 → 빈 자리는 같은 방식으로 채운다
          const picked = mine[role].map((pid: any) => ok.find((x: any) => x.pid === pid)).filter(Boolean);
          order = [...picked, ...order.filter((x: any) => !picked.includes(x))];
        }
        order.slice(0, 3).forEach((x: any, i: any) => { pts[x.pid] = (pts[x.pid] || 0) + this.PTS[i]; });
      });
    });
    return pts;
  },
  eligible() {
    const t = $.App.db && $.App.db.teams.find((x: any) => x.id === $.App.state.teamId);
    return !!(t && t.league === 'LCK' && !$.App.state.unemployed);
  },
  st(Y: any) { return (($.Awards.st().apVote ||= {})[Y] ||= {}); },

  ballot(Y: any, mid: any) {
    const R = $.Awards.ranked(Y, 'LCK'), my = $.App.state.teamId, V = this.st(Y), picks: Dict = {};
    $.G.ROLES.forEach((r: any) => { picks[r] = ((V.mine || {})[r] || []).slice(); });
    let sent = false;
    const body = `<div class="apb">
      <p class="apb-how">포지션마다 최대 3명을 순서대로 누르세요 (1위 5점 · 2위 3점 · 3위 1점). 우리 팀 선수에게도 투표할 수 있습니다. 미디어 20표와 LCK 감독 10표를 합쳐 ${$.Fmt.dayLabel(V.due)}에 발표합니다.</p>
      ${$.G.ROLES.map((role: any) => `<section class="apb-r" data-r="${role}"><h4>${$.G.ROLE_KO[role]}</h4><div class="apb-list">${this.cands(R, role, 9).slice(0, 6).map((x: any) =>
        `<button type="button" class="apb-c" data-p="${x.pid}"><i class="apb-n"></i><span class="apb-ph">${this.photo(x.p)}</span><b>${$.UI.esc(x.p.name)}</b><small>${$.UI.esc(x.t.short)} · ${$.UI.esc($.Awards.why(x.pid, Y))}</small></button>`).join('') || '<small class="muted">후보가 없습니다</small>'}</div></section>`).join('')}
    </div>`;
    const back = $.UI.modal({ title: `${Y} LCK 올프로 투표`, body, actions: [
      { label: '나중에', onClick: () => cancel() },
      { label: '투표 제출', primary: true, onClick: () => {
        if ($.G.ROLES.some((r: any) => !picks[r].length)) { $.UI.toast('포지션마다 적어도 1위는 골라 주세요'); return false; }
        sent = true; V.mine = picks; const m = $.Inbox.find(mid); if (m) m.reply = '투표를 제출했습니다. 결과는 발표 날 뉴스로 확인할 수 있습니다.';
        $.UI.toast('올프로 투표를 제출했습니다'); setTimeout(() => $.Portal.renderMessages && $.Portal.renderMessages(), 50);
      } },
    ] });
    const paint = () => back.querySelectorAll('.apb-r').forEach((sec: any) => { const L = picks[sec.dataset.r]; sec.querySelectorAll('.apb-c').forEach((b: any) => { const i = L.indexOf(b.dataset.p); b.classList.toggle('on', i >= 0); b.querySelector('.apb-n').textContent = i >= 0 ? i + 1 : ''; }); });
    back.querySelectorAll('.apb-c').forEach((b: any) => b.onclick = () => {
      const L = picks[b.closest('.apb-r').dataset.r], i = L.indexOf(b.dataset.p);
      if (i >= 0) L.splice(i, 1); else if (L.length < 3) L.push(b.dataset.p); else $.UI.toast('포지션마다 3명까지 고를 수 있습니다');
      paint();
    });
    paint();
    // 제출하지 않고 닫으면 메시지를 다시 답할 수 있게 되돌린다
    const cancel = () => { if (sent) return; const m = $.Inbox.find(mid); if (m && !m.expired) { m.answered = null; m.done = false; m.reply = ''; } setTimeout(() => $.Portal.renderMessages && $.Portal.renderMessages(), 50); };
    back.addEventListener('click', (e: any) => { if (e.target === back) cancel(); });
  },
};

// LCK 플레이오프 우승팀이 정해지면: LCK 감독이면 투표 용지 → 3일 뒤 발표, 아니면 바로 발표
$.Awards.apStart = function (Y: any) {
  const s = this.st(); if (s.allpro[Y]) return;
  if (!AwardPost.eligible() || this.ranked(Y, 'LCK').length < 15) return this.allPro(Y);
  const V = AwardPost.st(Y); if (V.due) return;
  V.due = $.Store.addDays($.Clock.today(), 3);
  const m = $.Inbox.push({ from: { name: 'LCK 운영사무국', role: 'media' }, subject: `${Y} LCK 올프로 투표 — 감독 투표권`, priority: 'todo', link: 'portal-news',
    body: `${Y} 시즌 LCK 올프로 투표에 감독 투표권이 주어졌습니다.\n\n포지션마다 최대 3명을 순서대로 뽑습니다 (1위 5점 · 2위 3점 · 3위 1점). 자기 팀 선수에게도 투표할 수 있습니다.\n미디어 20표와 LCK 10개 팀 감독 표를 합쳐 ${$.Fmt.dayLabel(V.due)}에 1st · 2nd · 3rd 팀을 발표합니다.`,
    choices: [{ label: '투표 용지 열기', act: 'apVote', arg: Y }, { label: '기권한다', act: 'apSkip', arg: Y, reply: '이번 올프로 투표는 기권했습니다.' }] });
  V.msg = m.id;
};
$.Engine.ACTS.apVote = (m: any, Y: any) => { setTimeout(() => AwardPost.ballot(Y, m.id), 80); };
$.Engine.ACTS.apSkip = (m: any, Y: any) => { AwardPost.st(Y).skip = true; };
$.Engine.on((today: any) => {
  const s = $.App.state.aw; if (!s || !s.apVote) return;
  Object.entries(s.apVote).forEach(([Y, V]: any) => { if (V.due && today >= V.due && !(s.allpro || {})[Y]) { try { $.Awards.allPro(Y); } catch (e: any) { console.warn('[allpro]', e); } } });
});
  return { AwardPost };
}

// ---------- js/contracts-ui.js ----------
export function install8() {
// 계약 현황 (계약 v2 4단계, 0.3.18): FM식 한 화면 — 위 KPI · 처리할 일 · 계약 표(정렬 · 필터) · 약속 · 만료 타임라인
//   예전 화면(선수 카드 격자)은 위험한 순서로 카드만 늘어놓아, 이번에 처리할 사람과 전체 그림이 한눈에 안 보였다
//   코칭스태프 재계약도 협상 테이블 모양으로 (연봉 · 기간만, 바이아웃 없음)
const CView: Dict = {
  f: 'all', sort: 'risk', dir: 1,
  M: (v: any) => $.Player.money(v), esc: (s: any) => $.UI.esc(String(s ?? '')),
  lvl(p: any) { return p.role === 'COACH' ? '코치' : p.level === 'cl' ? '2군' : p.level === 'academy' ? '아카데미' : p.sub ? '1군 후보' : '1군 주전'; },
  rows(t: any) {
    const all = [...t.players, ...(t.cl || []), ...(t.staff || [])];
    return all.map((p: any) => {
      const c = $.Contract.of(p, t), d = c.end ? $.Fmt.daysBetween($.Clock.today(), $.Contract.due(c.end)) : null, st = p.role === 'COACH' ? null : $.Persona.stance(p, t);
      const pre = ($.App.state.preAI || {})[p.id], prot = typeof $.Prospect !== 'undefined' && p.role !== 'COACH' && $.Prospect.on(p, t);
      const risk = pre ? 4 : p.role !== 'COACH' && $.Contract.starter(p) && c.buyout && !prot ? 3 : d != null && d <= 60 ? 2 : st && ['leave', 'market'].includes(st.k) ? 1 : 0;
      return { p, c, d, st, pre, prot, risk, sal: c.salary || 0 };
    });
  },
  async render(el: any) {
    await Promise.all([$.Portal.ready, $.Mastery.load(), $.Traits.load()]);
    const t = $.Roster.team(), R = this.rows(t), M = this.M, esc = this.esc, my = t;
    const players = R.filter((x: any) => x.p.role !== 'COACH'), first = R.filter((x: any) => x.p.level !== 'cl' && x.p.role !== 'COACH');
    const total = first.reduce((s: any, x: any) => s + x.sal, 0), lim = $.Club.budget(t) * .65;
    const soon = players.filter((x: any) => x.d != null && x.d <= 60).length, exposed = players.filter((x: any) => x.risk === 3).length;
    const protN = typeof $.Prospect !== 'undefined' ? $.Prospect.mine().length : 0, preIn = Object.keys(($.App.state.pre || {})).length, preOut = players.filter((x: any) => x.pre).length;
    // 처리할 일
    const todo: any[] = [];
    R.filter((x: any) => x.pre).forEach((x: any) => todo.push({ cls: 'bad', p: x.p, t: `${($.App.db.teams.find((y: any) => y.id === x.pre.team) || {}).short || '다른 팀'}과 사전 계약 합의 — 계약이 끝나면 떠납니다`, btn: null }));
    Object.values($.Contract.st().neg || {}).filter((S: any) => $.Neg.held(S)).forEach((S: any) => { const h = $.Player.find(S.pid); if (h) todo.push({ cls: 'good', p: h.p, t: `합의 완료 · ${S.hold.replace(/-/g, '.')}까지 사인`, btn: ['사인', `data-sign="${S.pid}"`] }); });
    players.filter((x: any) => x.risk === 3).forEach((x: any) => todo.push({ cls: 'warn', p: x.p, t: `주전인데 바이아웃 ${M(x.c.buyout)} 조항 — 다른 구단이 내면 막을 수 없습니다`, btn: ['재계약', `data-neg="${x.p.id}"`] }));
    players.filter((x: any) => x.d != null && x.d <= 60 && !x.pre).sort((a: any, b: any) => a.d - b.d).forEach((x: any) => todo.push({ cls: x.d <= 14 ? 'bad' : 'warn', p: x.p, t: `${x.d < 0 ? '계약 만료 — 오늘 처리됩니다' : x.d === 0 ? '계약 만료 오늘' : `계약 만료 ${x.d}일 전`}${x.st ? ` · ${x.st.label}` : ''}`, btn: ['재계약', `data-neg="${x.p.id}"`] }));
    (typeof $.Lapse !== 'undefined' ? $.Lapse.mine() : []).forEach((x: any) => todo.push({ cls: 'warn', p: x.p, t: `계약 만료 · ${$.Lapse.waits(x.p) ? '우리 제안을 기다리는 중' : '다른 팀 제안도 듣는 중'}`, btn: ['재계약', `data-re="${x.p.id}"`], ty: x.p.id }));
    // 표
    const F: Dict = { all: () => true, first: (x: any) => x.p.role !== 'COACH' && x.p.level !== 'cl', cl: (x: any) => x.p.level === 'cl', staff: (x: any) => x.p.role === 'COACH' };
    const key: Dict = { risk: (x: any) => -x.risk * 1e5 + (x.d ?? 9999), name: (x: any) => x.p.name, sal: (x: any) => -x.sal, end: (x: any) => x.d ?? 9999, ovr: (x: any) => -(x.p.ovr || 0) };
    const list = R.filter(F[this.f] || F.all).sort((a: any, b: any) => { const A = key[this.sort](a), B = key[this.sort](b); return (A > B ? 1 : A < B ? -1 : 0) * this.dir; });
    const kind = (x: any) => x.p.role === 'COACH' ? '<span class="cv-k">코치</span>' : x.prot ? '<span class="cv-k prot">유망주 보호</span>' : x.c.core ? '<span class="cv-k core">핵심 플랜</span>' : '<span class="cv-k rot">로테이션</span>';
    const row = (x: any) => { const { p, c, d, st } = x, pct = d == null ? 0 : Math.max(2, Math.min(100, d / 1095 * 100));
      return `<tr class="r${x.risk}" data-id="${p.id}"><td><div class="cv-p">${$.G.face(p, 'pl-ph')}${p.role !== 'COACH' ? $.G.ovr(p) : ''}<b>${esc(p.name)}</b>${p.role !== 'COACH' ? $.G.pos(p.role) : ''}</div></td>
        <td>${this.lvl(p)}</td><td>${kind(x)}</td><td class="num">${M(x.sal)}</td>
        <td><div class="cv-end"><span>${c.end ? c.end.replace(/-/g, '.') : '-'}${c.option ? ` <small>+1 ${esc($.Contract.OPT[c.option])}</small>` : ''}${(c.bonus || []).length && typeof $.Bonus !== 'undefined' ? ` <small title="${esc(c.bonus.map((k: any) => `${$.Contract.BONUS[k]} ${$.Player.money($.Bonus.amount(c.salary, k))}`).join(' · '))}">보너스 ${c.bonus.length}</small>` : ''}</span><i><b class="${d != null && d <= 60 ? 'warn' : ''}" style="width:${pct}%"></b></i></div></td>
        <td class="num">${p.role === 'COACH' || c.core ? '<small class="cr-dim">없음</small>' : c.buyout ? M(c.buyout) : '-'}</td>
        <td>${x.pre ? '<span class="cv-st b">사전 계약 · 떠남</span>' : st ? `<span class="cv-st ${st.cls}" title="${esc($.Persona.stanceText(st))}">${esc(st.label)}</span><small>${esc(st.why.slice(0, 2).join(' · '))}</small>` : ''}</td>
        <td><button class="btn-ghost btn-sm" data-neg="${p.id}" ${x.pre ? 'disabled' : ''}>재계약</button></td></tr>`; };
    const th = (k: any, l: any, cls: any = '') => `<th class="${cls} ${this.sort === k ? 'on' : ''}" data-sort="${k}">${l}${this.sort === k ? (this.dir > 0 ? ' ▾' : ' ▴') : ''}</th>`;
    // 만료 타임라인: 시즌별로 풀리는 연봉 (1군 · 2군)
    const yrs: Dict = {}; players.forEach((x: any) => { if (!x.c.end) return; const y = +x.c.end.slice(0, 4); (yrs[y] ||= { s: 0, n: 0 }); yrs[y].s += x.sal; yrs[y].n++; });
    const yk = Object.keys(yrs).sort().slice(0, 5), ymax = Math.max(1, ...yk.map((y: any) => yrs[y].s));
    // 약속
    const ids = new Set(R.map((x: any) => x.p.id)), PK: Dict = { starter: '주전 보장', rotation: '로테이션 보장', title: '2년 안에 우승 도전', partners: '동료와 함께', title1: '올해 우승 (연봉 양보)', playoff: '플레이오프 진출', rebuild: '리빌딩 · 2년 안 플레이오프' };
    const proms = ($.App.state.promises || []).filter((x: any) => !x.over && ids.has(x.pid));
    el.innerHTML = `
      <div class="cr-page cv">
        <div class="card cv-head">
          <div class="cv-title"><h2>계약 현황 <small>${esc(my.name)}</small></h2><span>계약은 계약서대로 — 핵심 플랜은 바이아웃이 없고, 로테이션 · 유망주 보호의 바이아웃은 재계약 전까지 그대로입니다.</span></div>
          <div class="cv-kpi">
            <div><small>1군 연봉 / 한도</small><b class="${total > lim ? 'warn' : ''}">${M($.Contract.r1(total))}</b><em>/ ${M(Math.round(lim))}</em><i><b style="width:${Math.min(100, total / lim * 100)}%"></b></i></div>
            <div><small>60일 내 만료</small><b class="${soon ? 'warn' : ''}">${soon}</b></div>
            <div><small>바이아웃 노출 주전</small><b class="${exposed ? 'warn' : ''}">${exposed}</b></div>
            <div><small>유망주 보호</small><b>${protN}<em>/2</em></b></div>
            <div><small>사전 계약</small><b>${preIn}<em> 들어옴</em> · <span class="${preOut ? 'warn' : ''}">${preOut}</span><em> 나감</em></b></div>
          </div>
        </div>
        <div class="cv-top">
          <div class="card cv-todo"><div class="card-head"><h3>처리할 일 <small>${todo.length ? todo.length + '건' : '없음'}</small></h3></div>
            ${todo.length ? todo.slice(0, 10).map((x: any) => `<div class="cv-td ${x.cls}">${$.G.face(x.p, 'pl-ph')}<div><b>${esc(x.p.name)}</b><span>${esc(x.t)}</span></div>${x.btn ? `<button class="btn-primary btn-sm" ${x.btn[1]}>${x.btn[0]}</button>` : ''}${x.ty ? `<button class="btn-ghost btn-sm" data-ty="${x.ty}">Thank you</button>` : ''}</div>`).join('') : '<p class="cr-dim cv-none">지금 급한 계약 일은 없습니다.</p>'}
          </div>
          <div class="card cv-time"><div class="card-head"><h3>만료 타임라인 <small>시즌별로 풀리는 연봉</small></h3></div>
            <div class="cv-bars">${yk.map((y: any) => `<div><i style="height:${Math.max(4, yrs[y].s / ymax * 100)}%"></i><b>${M($.Contract.r1(yrs[y].s))}</b><small>${y} · ${yrs[y].n}명</small></div>`).join('')}</div>
          </div>
        </div>
        <div class="card cv-table">
          <div class="card-head"><h3>계약</h3><div class="seg cv-f">${[['all', '전체'], ['first', '1군'], ['cl', '2군'], ['staff', '코치']].map(([k, l]: any) => `<button data-f="${k}" class="${this.f === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
          <div class="rs-table-wrap"><table class="rs-table"><thead><tr>${th('name', '이름')}<th>위치</th><th>종류</th>${th('sal', '연봉', 'num')}${th('end', '만료')}<th class="num">바이아웃</th>${th('risk', '입장')}<th></th></tr></thead><tbody>${list.map(row).join('')}</tbody></table></div>
        </div>
        ${(() => { if (typeof $.Prospect === 'undefined') return '';
          const mine = $.Prospect.mine(), cand = [...t.players, ...(t.cl || []), ...(t.academy || [])].filter((p: any) => p.role !== 'COACH' && $.Prospect.elig(p) && !mine.includes(p.id));
          if (!mine.length && !cand.length) return '';
          const row = (p: any, on: any) => { const c = $.Contract.of(p, t); return `<div class="cv-pr">${$.G.face(p, 'pl-ph')}<b>${esc(p.name)}</b><span>${this.lvl(p)} · ${p.age}세 · 예상 최고 OVR ${$.Prospect.top(p)}${on ? ` · 보호 바이아웃 <b>${M(c.buyout)}</b>` : ''}</span>${on ? '<small>보호 중 — 재계약 · 만료 · 이적 때까지</small>' : `<button class="btn-primary btn-sm" data-prot="${p.id}" ${mine.length >= $.Prospect.MAX ? 'disabled' : ''}>보호 계약</button>`}</div>`; };
          return `<div class="card cv-prom"><div class="card-head"><h3>유망주 보호 <small>${mine.length}/${$.Prospect.MAX} · 만 20세 이하 · 예상 최고 OVR 85 이상 · 2군 · 아카데미 · 1군 후보. 재계약 때 '유망주 보호'를 고르면 고액 보호 바이아웃이 붙습니다 (요구 연봉 +10%)</small></h3></div>
            ${mine.map((id: any) => $.Player.find(id)).filter(Boolean).map((h: any) => row(h.p, true)).join('')}${cand.map((p: any) => row(p, false)).join('')}</div>`; })()}
        <div class="card cv-prom"><div class="card-head"><h3>지켜야 할 약속 <small>계약 때 한 약속 · 비전 제시</small></h3></div>
          ${proms.length ? proms.map((x: any) => { const h = $.Player.find(x.pid); return `<div class="cv-pr ${x.strikes ? 'warn' : ''}">${h ? $.G.face(h.p, 'pl-ph') : ''}<b>${esc(h ? h.p.name : x.pid)}</b><span>${PK[x.kind] || x.kind}${x.kind === 'partners' ? ` — ${esc((x.mates || []).map((id: any) => ($.Player.find(id) || { p: { name: id } }).p.name).join(', '))}` : ''}</span><small>${x.kind === 'title' ? `${x.due} 시즌까지 리그 3위 안` : x.kind === 'playoff' || x.kind === 'rebuild' ? `${x.due} 시즌까지 플레이오프` : x.due ? `${String(x.due).replace(/-/g, '.')}까지` : ''}${x.strikes ? ' · 경고 ' + x.strikes + '회' : ''}</small></div>`; }).join('') : '<p class="cr-dim cv-none">지금 지켜야 할 약속이 없습니다.</p>'}
        </div>
      </div>`;
    el.querySelectorAll('[data-f]').forEach((b: any) => b.onclick = () => { this.f = b.dataset.f; this.render(el); });
    el.querySelectorAll('[data-sort]').forEach((h: any) => h.onclick = () => { if (this.sort === h.dataset.sort) this.dir *= -1; else { this.sort = h.dataset.sort; this.dir = 1; } this.render(el); });
    el.onclick = (e: any) => {
      const b = e.target.closest('button');
      if (b && b.dataset.neg) { e.stopPropagation(); $.Neg.open(b.dataset.neg, 'renew'); return; }
      if (b && b.dataset.prot) { e.stopPropagation(); $.Neg._preProt = b.dataset.prot; $.Neg.open(b.dataset.prot, 'renew'); return; }
      if (b && b.dataset.re) { $.Neg.open(b.dataset.re, 'fa'); return; }
      if (b && b.dataset.sign) { const S = $.Contract.st().neg[b.dataset.sign], h = $.Player.find(b.dataset.sign); if (S && h && $.Neg.finish(h.p, h.t, S, S.mode)) this.render(el); return; }
      if (b && b.dataset.ty) { $.Lapse.thank(b.dataset.ty); this.render(el); return; }
      const tr = e.target.closest('tr[data-id]'); if (tr && !b) $.Player.open(tr.dataset.id);
    };
  },
};
if (typeof $.Views !== 'undefined') $.Views['roster-contracts'] = (el: any) => CView.render(el);

// 코칭스태프 재계약: 협상 테이블 모양 (연봉 · 기간만). 영입(FA 코치)은 코치 찾기 그대로
(() => {
  if (typeof $.Neg === 'undefined') return;
  const open0 = $.Neg.open.bind($.Neg);
  $.Neg.open = function (pid: any, mode: any = 'renew') {
    const h = $.Player.find(pid);
    if (!h || h.p.role !== 'COACH' || mode !== 'renew' || !$.Player.isMine(h.t)) return open0(pid, mode);
    const { p, t } = h, my = $.Roster.team(), cur = $.Contract.of(p, t), M = (v: any) => $.Player.money(v), esc = (s: any) => $.UI.esc(String(s ?? ''));
    if ($.App.state.unemployed) { $.UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다.', 3000); return; }
    const ask = $.Contract.r1(Math.max($.Contract.pay(p, $.Contract.score(p, t), my.league) * 1.05, cur.salary || 0));
    const o: Dict = { salary: ask, years: 2 };
    document.querySelectorAll('.ng-back, .nx-back').forEach((x: any) => x.remove());
    const back = document.createElement('div'); back.className = 'nx-back';
    back.innerHTML = `<div class="nx nx-coach" style="--c:${t.color || '#3a4a6a'}">
      <header class="nx-hd"><div class="nx-pl">${$.G.face(p, 'nx-ph')}<div><b>${esc(p.name)}</b><span>코칭스태프 · ${esc(t.short)}</span></div></div>
        <div class="nx-title"><small>${esc(my.name)}</small><b>코치 재계약</b><span>현재 ${M(cur.salary || 0)} 원 · ${esc($.Contract.label(cur))}까지</span></div><div></div><button class="nx-x" aria-label="닫기">×</button></header>
      <div class="nx-body"><section class="nx-terms"><div class="nx-th"><h3>계약 조건</h3></div><div class="nx-head"><span>항목</span><span>우리 제안</span><span>코치 요구</span></div><div class="nx-rows"></div></section>
        <section class="nx-talk"><div class="nx-log"><div class="nx-say a"><i class="nx-av sm">${esc(p.name.slice(0, 1))}</i><p>감독님, 계속 함께하자고 해 주셔서 감사합니다. 연봉은 ${M(ask)} 원이면 좋겠습니다.</p></div></div></section></div>
      <footer class="nx-ft"><div class="nx-note">코치는 바이아웃 없이 계약합니다 · 요구 연봉 이상이면 사인합니다</div><button class="btn-ghost nx-quit">닫기</button><button class="btn-primary nx-send">계약하기</button></footer></div>`;
    document.body.appendChild(back);
    const draw = () => {
      back.querySelector('.nx-rows')!.innerHTML = `
        <div class="nx-row ${o.salary >= ask * .97 ? 'ok' : 'no'}"><div class="nx-k">연봉 <small>억 원 / 년</small></div><div class="nx-ctl"><div class="nx-num" data-k="salary"><button type="button" data-d="-1">−</button><button type="button" data-d="-0.1">‹</button><input type="number" step="any" value="${o.salary.toFixed(1)}"><button type="button" data-d="0.1">›</button><button type="button" data-d="1">+</button></div></div><div class="nx-req"><i class="nx-chk ${o.salary >= ask * .97 ? '' : 'x'}">${o.salary >= ask * .97 ? '✓' : '!'}</i><span>${M(ask)} 원</span></div></div>
        <div class="nx-row ok"><div class="nx-k">계약 기간</div><div class="nx-ctl"><div class="nx-seg" data-k="years">${[1, 2, 3].map((y: any) => `<button type="button" data-v="${y}" class="${o.years === y ? 'on' : ''}">${y}년</button>`).join('')}</div></div><div class="nx-req"><i class="nx-chk">✓</i><span>상관없음</span></div></div>`;
      requestAnimationFrame(() => back.classList.add('on'));
    };
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); $.Router.go($.Router.current()); };
    const onKey = (e: any) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('click', (e: any) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('nx-x') || b.classList.contains('nx-quit')) return close();
      if (b.dataset.d) { o.salary = Math.max(.1, $.Contract.r1(o.salary + +b.dataset.d)); draw(); return; }
      if (b.dataset.v) { o.years = +b.dataset.v; draw(); return; }
      if (b.classList.contains('nx-send')) {
        if (o.salary < ask * .97) { $.UI.toast(`${p.name} 코치가 ${M(ask)} 원은 받아야 한다고 합니다.`, 3000); return; }
        const end = $.Contract.renewEnd(my, o.years, cur.end);
        $.Contract.put(p.id, { ...cur, salary: o.salary, end, years: o.years, core: true, buyout: null }, 'renew'); p.contractEnd = end; $.Squad.apply();
        $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} 코치 재계약 완료`, body: `${p.name} 코치와 연봉 ${M(o.salary)} 원, ${o.years}년 계약을 맺었습니다. 계약은 ${end.replace(/-/g, '.')}까지입니다.` });
        $.UI.toast('코치 재계약을 마쳤습니다'); close();
      }
    });
    back.addEventListener('change', (e: any) => { const n = e.target.closest('.nx-num'); if (n) { o.salary = Math.max(.1, $.Contract.r1(+e.target.value || 0)); draw(); } });
    draw();
  };
})();
  return { CView };
}

// ---------- js/eventpage.js ----------
export function install9(this: any) {
// 대회 페이지 (베타 건의): 대회 이름을 누르면 개요 · 순위 · 대진표 · 일정 · 결과 · 통계
//   + 경기 당일 아침 '오늘의 경기' 프리뷰 메시지 (대회 · 라운드 · 순위 영향 · 상대 폼 · 경계 선수)
const EventPage: Dict = {
  id: null, tab: 'over',
  ev() { return $.Schedule.byEvent && $.Schedule.byEvent[this.id]; },
  // 탭에서 바로 열면: 우리 팀이 나가는 진행 중 대회 → 다음 대회 → 마지막 대회 (예전에는 탭이 숨겨져 다른 화면을 거쳐야 했다 — 베타 제보)
  // 대회 고르기 (베타 제보: 다른 화면에서 대회를 연 뒤에는 대회 탭에서 바꿀 방법이 없었다). 이번 · 지난 시즌, 리그별로
  picker(cur: any) {
    const Y = $.Schedule.season(), G = [['LCK', 'LCK'], ['INTL', '국제대회'], ['LPL', 'LPL'], ['LEC', 'LEC'], ['LCS', 'LCS']];
    const evs = $.Schedule.events.filter((e: any) => (e.year === Y || e.year === Y - 1) && e.kind !== 'stove' && $.Schedule.all.some((m: any) => m.event === e.id)).sort((a: any, b: any) => b.year - a.year || a.start.localeCompare(b.start));
    return `<select class="ch-sort ev-pick" aria-label="대회 선택">${[Y, Y - 1].map((y: any) => G.map(([lg, nm]: any) => { const l = evs.filter((e: any) => e.year === y && e.league === lg); return l.length ? `<optgroup label="${y} ${nm}">${l.map((e: any) => `<option value="${e.id}" ${e.id === cur.id ? 'selected' : ''}>${$.UI.esc(e.label)}</option>`).join('')}</optgroup>` : ''; }).join('')).join('')}</select>`;
  },
  pick() {
    const my = $.App.state.teamId, t = $.Roster.team(), today = $.Clock.today(), Y = $.Schedule.season();
    const mine = (e: any) => $.Schedule.all.some((m: any) => m.event === e.id && (m.t1 === my || m.t2 === my)) || (e.league === (t && t.league));
    const evs = $.Schedule.events.filter((e: any) => e.year === Y && e.kind !== 'stove' && e.kind !== 'event' && mine(e)).sort((a: any, b: any) => a.start.localeCompare(b.start));
    const e = evs.find((x: any) => x.start <= today && x.end >= today) || evs.find((x: any) => x.start > today) || evs.at(-1);
    return e && e.id;
  },
  rec(m: any) { return ($.App.state.season || {})[m.id]; },
  open(id: any) { if (!id || !$.Schedule.byEvent[id]) return; this.id = id; this.tab = 'over'; $.Router.go('match-event'); },
  matches(this: any, id: any = this.id) { return $.Schedule.all.filter((m: any) => m.event === id && !m.dead && !m.void).sort((a: any, b: any) => a.t.localeCompare(b.t)); },
  // 녹아웃(대진표)인 라운드: 주차 · 그룹 · 스위스가 아닌 것. 월즈 1~5라운드는 스위스
  knock(e: any, tab: any) { if (/Week|Groups? (Day|Stage)|Swiss|Tiebreak|Last Chance/i.test(tab)) return false; if (e.base === 'worlds' && /^Round \d/.test(tab)) return false; return true; },
  swiss(e: any) { return e.base === 'worlds' || e.base === 'lcs-lockin'; },
  win(m: any) { const r = this.rec(m); return r ? (r.w === 1 ? r.t1 : r.t2) : null; },
  T(id: any) { return $.Schedule.team(id); },
  tname(id: any, cls: any = '') { const t = this.T(id); return t ? `<span class="fx-team ${cls}">${$.G.team(t, 'xs')}<b>${$.UI.esc(t.short)}</b></span>` : `<span class="fx-team tbd ${cls}"><i class="fx-tbd">?</i><b>미정</b></span>`; },
  // 지난 우승팀: 이 커리어에서 같은 대회의 이전 해 우승
  past(e: any) { return Object.entries($.App.state.champs || {}).filter(([id]: any) => id !== e.id && ($.Schedule.byEvent[id] || {}).base === e.base).map(([id, tid]: any) => [$.Schedule.byEvent[id].year, tid]).sort((a: any, b: any) => b[0] - a[0]); },
  cupGroups(e: any) { if (e.base !== 'lck-cup' || typeof $.CupDraft === 'undefined') return null; try { const d = $.CupDraft.get(e.year); if (!d || !d.A || !d.B) return null; if (!$.CupDraft.v2()) return { '바론 그룹': d.A, '장로 그룹': d.B };
    const ms = $.Schedule.all.filter((m: any) => m.event === e.id && !m.open), B = $.CupDraft.battle(e.year, ms), tag = (g: any) => ms.some((m: any) => $.Season.rec(m)) ? ` · 승점 ${B.P[g]}${B.win === g ? ' (승리 그룹)' : ''}` : '';
    return { ['바론 그룹' + tag('A')]: d.A, ['장로 그룹' + tag('B')]: d.B }; } catch (x: any) { return null; } },
  champion(e: any) { return ($.App.state.champs || {})[e.id] || null; },
  format(e: any, ms: any) {
    const tabs = [...new Set(ms.map((m: any) => m.tab))], ko = tabs.filter((t: any) => this.knock(e, t)), grp = tabs.filter((t: any) => !this.knock(e, t)), bo = [...new Set(ms.map((m: any) => m.bo))].sort();
    const parts: any[] = [];
    if (grp.length) parts.push(this.swiss(e) ? '스위스 스테이지' : /Group|Groups/i.test((grp[0] as any)) ? '그룹 스테이지' : `풀리그 (${grp.length}주)`);
    if (ko.length) parts.push(`${/Play-In/i.test(ko.join()) ? '플레이-인 + ' : ''}토너먼트 ${ko.filter((t: any) => !/Play-In|Knight/i.test(t)).length}라운드`);
    return `${parts.join(' → ')} · ${bo.map((b: any) => 'Bo' + b).join(' / ')}`;
  },

  async view(el: any) {
    await $.Portal.ready; await $.Schedule.load();
    if (!this.ev()) this.id = this.pick();
    const e = this.ev(); if (!e) { el.innerHTML = '<div class="card fx-empty"><b>대회를 찾을 수 없습니다</b></div>'; return; }
    const ms = this.matches(), done = ms.filter((m: any) => this.rec(m)), my = $.App.state.teamId, ko = ms.filter((m: any) => this.knock(e, m.tab)), grp = ms.filter((m: any) => !this.knock(e, m.tab));
    const tabs = [['over', '개요'], ...(grp.length ? [['table', this.swiss(e) ? '스위스' : '순위']] : []), ...(ko.length ? [['bracket', '대진표']] : []), ['games', '일정 · 결과'], ['stats', '선수 통계']];
    if (!tabs.some((t: any) => t[0] === this.tab)) this.tab = 'over';
    const state = e.end < $.Clock.today() || (done.length && done.length === ms.length) ? '종료' : e.start <= $.Clock.today() ? '진행 중' : '예정';
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head ev-head">
          <div class="rs-title"><h2>${$.UI.esc(e.label)} <small class="ev-st ${state === '진행 중' ? 'on' : ''}">${state}</small></h2><span>${$.Schedule.KIND[e.kind][0]} · ${e.start.slice(5).replace('-', '.')} – ${e.end.slice(5).replace('-', '.')} · ${$.UI.esc(this.format(e, ms))}</span></div>
          <div class="rs-stats"><div><span class="k">치른 경기</span><b>${done.length} / ${ms.length}</b></div>${this.champion(e) ? `<div><span class="k">우승</span><b>${$.UI.esc(this.T(this.champion(e)).short)}</b></div>` : ''}</div>
        </div>
        <div class="ch-bar"><div class="seg ev-tabs">${tabs.map(([k, l]: any) => `<button class="${this.tab === k ? 'on' : ''}" data-k="${k}">${l}</button>`).join('')}</div>${this.picker(e)}</div>
        <div class="ev-body">${this[this.tab](e, ms, { done, ko, grp, my })}</div>
      </div>`;
    $.$('.ev-pick', el).onchange = (x: any) => { this.id = x.target.value; this.tab = 'over'; this.view(el); };
    $.$('.ev-tabs', el).onclick = (x: any) => { const b = x.target.closest('button'); if (!b) return; this.tab = b.dataset.k; this.view(el); };
    el.onclick = (x: any) => { const r = x.target.closest('[data-mid]'), p = x.target.closest('.ev-body [data-pid]'); if (r && this.rec($.Schedule.all.find((m: any) => m.id === r.dataset.mid))) $.CompResults.report(r.dataset.mid); else if (p) $.Player.open(p.dataset.pid); };
  },

  over(e: any, ms: any, { done, my }: any) {
    const teams = [...new Set(ms.flatMap((m: any) => [m.t1, m.t2]).filter(Boolean))], mine = teams.includes(my);
    const next = ms.find((m: any) => !this.rec(m) && m.t1 && m.t2), last = [...done].reverse().slice(0, 5);
    const past = this.past(e);
    return `<div class="cr-grid">
      <div class="card"><div class="card-head"><h3>대회 정보</h3></div><ul class="op-notes">
        <li>기간 <b>${$.Fmt.dayLabel(e.start)} ~ ${$.Fmt.dayLabel(e.end)}</b></li>
        <li>방식 <b>${$.UI.esc(this.format(e, ms))}</b></li>
        <li>참가 팀 <b>${teams.length || '미정'}</b>${mine ? ' · <em class="ev-mine">우리 팀 참가</em>' : ''}</li>
        ${this.champion(e) ? `<li>우승 ${this.tname(this.champion(e))}</li>` : ''}
        ${past.length ? `<li>역대 우승 (이 커리어) ${past.slice(0, 4).map(([y, t]: any) => `${y} ${this.tname(t)}`).join(' · ')}</li>` : ''}
      </ul>${(() => { const G2 = this.cupGroups(e); return G2 ? Object.entries(G2).map(([gn, ids]: any) => `<h4 class="op-cap">${gn} <small>주장 ${$.UI.esc((this.T(ids[0]) || {}).short || '')}</small></h4><div class="ev-teams">${ids.map((id: any) => this.tname(id)).join('')}</div>`).join('') : teams.length ? `<div class="ev-teams">${teams.map((id: any) => this.tname(id)).join('')}</div>` : ''; })()}</div>
      <div class="card"><div class="card-head"><h3>최근 결과 · 다음 경기</h3></div>
        ${last.map((m: any) => this.row(m)).join('') || '<p class="ms-none">아직 치른 경기가 없습니다.</p>'}
        ${next ? `<h4 class="op-cap">다음 경기</h4>${this.row(next)}` : ''}
      </div></div>`;
  },
  row(m: any) {
    const r = this.rec(m), t1 = r ? r.t1 : m.t1, t2 = r ? r.t2 : m.t2;
    return `<div class="fx-row compact cr-row ${r ? 'played' : ''}" ${r ? `data-mid="${m.id}"` : ''}><span class="fx-time num">${m.t.slice(5, 10).replace('-', '.')}</span><div class="fx-vs">${this.tname(t1, 'l' + (r ? (r.w === 1 ? ' cr-win' : ' cr-lose') : ''))}${r ? `<b class="fx-score">${r.s1} : ${r.s2}</b>` : '<i>vs</i>'}${this.tname(t2, 'r' + (r ? (r.w === 2 ? ' cr-win' : ' cr-lose') : ''))}</div></div>`;
  },

  // 순위 (풀리그 · 그룹) / 스위스는 전적별
  table(e: any, ms: any, { grp, my }: any) {
    const rows: Dict = {};
    grp.forEach((m: any) => { const r = this.rec(m); [m.t1, m.t2].forEach((id: any) => { if (id) rows[id] ||= { id, w: 0, l: 0, sw: 0, sl: 0, g: m.group }; }); if (!r) return;
      [[r.t1, r.s1, r.s2, r.w === 1], [r.t2, r.s2, r.s1, r.w === 2]].forEach(([id, a, b, won]: any) => { const x = rows[id] ||= { id, w: 0, l: 0, sw: 0, sl: 0 }; won ? x.w++ : x.l++; x.sw += a; x.sl += b; }); });
    const L = Object.values(rows).sort((a: any, b: any) => b.w - a.w || a.l - b.l || (b.sw - b.sl) - (a.sw - a.sl));
    if (this.swiss(e)) {
      const by: Dict = {}; L.forEach((x: any) => (by[`${x.w}-${x.l}`] ||= []).push(x));
      return `<div class="ev-swiss">${Object.entries(by).sort((a: any, b: any) => b[0].split('-')[0] - a[0].split('-')[0] || a[0].split('-')[1] - b[0].split('-')[1]).map(([k, l]: any) => { const [w, lo] = k.split('-').map(Number);
        return `<div class="card ev-sw ${w >= 3 ? 'up' : lo >= 3 ? 'out' : ''}"><div class="card-head"><h3>${k} <small>${w >= 3 ? '진출' : lo >= 3 ? '탈락' : ''}</small></h3></div>${l.map((x: any) => `<div class="ev-swr ${x.id === my ? 'mine' : ''}">${this.tname(x.id)}</div>`).join('')}</div>`; }).join('')}</div>`;
    }
    { const G2 = this.cupGroups(e); if (G2) L.forEach((x: any) => { x.g = Object.keys(G2).find((gn: any) => G2[gn].includes(x.id)) || x.g; }); }   // LCK컵: 그룹 드래프트로 나뉜 바론 · 장로 그룹
    const groups = [...new Set(L.map((x: any) => x.g).filter(Boolean))];
    const tbl = (list: any) => `<div class="card rs-table-wrap" style="padding:0"><table class="rs-table st-table"><thead><tr><th class="num">#</th><th>팀</th><th class="num">승</th><th class="num">패</th><th class="num">세트 득실</th></tr></thead><tbody>
      ${list.map((x: any, i: any) => `<tr class="${x.id === my ? 'mine' : ''}"><td class="num"><b>${i + 1}</b></td><td>${this.tname(x.id)}</td><td class="num">${x.w}</td><td class="num">${x.l}</td><td class="num ${x.sw - x.sl > 0 ? 'good' : x.sw - x.sl < 0 ? 'bad' : ''}">${x.sw - x.sl > 0 ? '+' : ''}${x.sw - x.sl}</td></tr>`).join('')}</tbody></table></div>`;
    return groups.length > 1 ? groups.map((gn: any) => `<h4 class="op-cap">${$.UI.esc(gn)}</h4>${tbl(L.filter((x: any) => x.g === gn))}`).join('') : tbl(L);
  },

  // 대진표: 라운드(탭)마다 한 열, 날짜순
  bracket(e: any, ms: any, { ko, my }: any) {
    const cols: any[] = [];
    ko.forEach((m: any) => { let c = cols.find((x: any) => x.tab === m.tab); if (!c) cols.push(c = { tab: m.tab, ms: [], t: m.t }); c.ms.push(m); });
    // 열 순서: 라운드 번호 → 결승은 맨 끝 (예전에는 첫 경기 날짜순이라 4라운드 승자조 결승이 3라운드 패자조보다 앞에 왔다)
    const rk = (c: any) => { const n = /Round (\d+)/i.exec(c.tab); return /Final/i.test(c.tab) && !/Semi|Quarter/i.test(c.tab) ? 1e3 : n ? +n[1]! : null; };
    cols.sort((a: any, b: any) => { const x = rk(a), y = rk(b); return x != null && y != null && x !== y ? x - y : a.t.localeCompare(b.t); });
    // 더블 엘리미네이션: 대진 연결(W · L)로 승자조 · 패자조를 표시한다
    const W = typeof $.Season !== 'undefined' && $.Season.WIRE[e.base], side = new Map();
    const LO = typeof $.LPL !== 'undefined' && $.LPL.LOW && $.LPL.LOW[e.base];
    if (LO) { const byT = [...ko].sort((a: any, b: any) => a.t.localeCompare(b.t)), last = byT.length - 1; byT.forEach((m: any, i: any) => { if (i < last) side.set(m.id, LO.includes(i) ? '패자조' : '승자조'); }); }   // LPL 플레이오프: 대진을 js/lpl.js가 직접 짠다 (대진 틀 순서와 다름 — 진 팀이 승자조로 보였다)
    else if (W && W.m && W.m.length === ko.length && W.m.some((x: any) => x.some((s: any) => /^L\d/.test(s)))) {
      const low: any[] = []; W.m.forEach((x: any, i: any) => { low[i] = x.some((s: any) => /^L\d/.test(s) || (/^W\d/.test(s) && low[+s.slice(1)])); });
      const byT = [...ko].sort((a: any, b: any) => a.t.localeCompare(b.t)), last = byT.length - 1;
      byT.forEach((m: any, i: any) => { if (i < last) side.set(m.id, low[i] ? '패자조' : '승자조'); });
    }
    return `<div class="ev-bracket">${cols.map((c: any) => `<div class="ev-col"><h4>${$.UI.esc($.G.tab(c.tab))}</h4>${c.ms.map((m: any) => {
      const r = this.rec(m), t1 = r ? r.t1 : m.t1, t2 = r ? r.t2 : m.t2, w = this.win(m), seed = (m.seeds || []).length ? m.seeds : null;
      const line = (id: any, s: any, k: any) => `<div class="ev-bt ${w ? (w === id ? 'w' : 'l') : ''} ${id && id === my ? 'mine' : ''}">${id ? this.tname(id) : `<span class="fx-team tbd"><i class="fx-tbd">?</i><b>${seed ? `${seed[k]}번 시드` : '미정'}</b></span>`}<b class="num">${r ? s : ''}</b></div>`;
      return `<div class="ev-match cr-row ${r ? 'played' : ''}" ${r ? `data-mid="${m.id}"` : ''}><small>${m.t.slice(5, 10).replace('-', '.')} · Bo${m.bo}${side.has(m.id) ? ` · <b class="ev-side ${side.get(m.id) === '패자조' ? 'lo' : 'up'}">${side.get(m.id)}</b>` : ''}</small>${line(t1, r && r.s1, 0)}${line(t2, r && r.s2, 1)}</div>`;
    }).join('')}</div>`).join('')}</div>`;
  },
  games(e: any, ms: any) {
    let last = '';
    return `<div class="fx-list">${ms.map((m: any) => { const d = m.t.slice(0, 10), h = d !== last ? `<h3 class="fx-month">${$.Fmt.dayLabel(d)} · ${$.UI.esc($.G.tab(m.tab))}</h3>` : ''; last = d; return h + this.row(m); }).join('')}</div>`;
  },
  stats(e: any) {
    const rows = typeof $.PStats !== 'undefined' ? $.PStats.rows([e.id]) : [], mx = Math.max(0, ...rows.map((r: any) => r.g)), L = rows.filter((r: any) => r.g >= Math.max(1, mx * .4));
    if (!L.length) return '<div class="card fx-empty"><b>아직 기록이 없습니다</b></div>';
    const top = (k: any, l: any, f: any) => `<div class="card"><div class="card-head"><h3>${l}</h3></div>${[...L].sort((a: any, b: any) => b[k] - a[k]).slice(0, 5).map((r: any, i: any) => `<div class="cr-pog" data-pid="${r.pid}"><span class="num">${i + 1}</span>${r.t ? $.G.team(r.t, 'xs') : ''}<b>${$.UI.esc(r.p.name)}</b><span class="num">${f(r[k])}</span></div>`).join('')}</div>`;
    return `<div class="ev-tops">${top('rat', '평점', (v: any) => v.toFixed(1))}${top('kda', 'KDA', (v: any) => v.toFixed(1))}${top('pog', 'POG', (v: any) => v + '회')}${top('dpm', 'DPM', (v: any) => Math.round(v))}${top('kp', '킬 관여', (v: any) => Math.round(v * 100) + '%')}${top('cspm', 'CS/분', (v: any) => v.toFixed(1))}</div>
      <p class="cr-dim" style="margin-top:8px">전체 순위는 <a href="#match-stats">경기 → 선수 통계</a>에서 볼 수 있습니다.</p>`;
  },

  // ---------- 경기 당일 프리뷰 ----------
  preview(today: any) {
    if ($.App.state.unemployed || typeof $.Season === 'undefined') return;
    const m = $.Season.today(); if (!m) return;
    const P = ($.App.state.preview ||= {}); if (P[m.id]) return; P[m.id] = 1;
    const my = $.App.state.teamId, e = $.Schedule.eventOf(m), o = $.Schedule.opponent(m, my); if (!e || !o) return;
    const lines = [`${e.label} · ${$.G.tab(m.tab)} · Bo${m.bo} · ${m.t.slice(11, 16)}`];
    const rv = typeof $.Rivalry !== 'undefined' && $.Rivalry.ofMatch(m); if (rv) lines.push(`라이벌전 '${rv.name}'`);
    if (!this.knock(e, m.tab) && e.kind === 'regular') {
      const tb = $.Results.table(e.league, [e.id]), ri = tb.findIndex((r: any) => r.t.id === my), oi = tb.findIndex((r: any) => r.t.id === o.id);
      if (ri >= 0) {
        const sim = (won: any) => { const c = tb.map((r: any) => ({ id: r.t.id, w: r.w + (r.t.id === my ? +won : r.t.id === o.id ? +!won : 0), l: r.l + (r.t.id === my ? +!won : r.t.id === o.id ? +won : 0), d: r.sw - r.sl })); c.sort((a: any, b: any) => b.w - a.w || a.l - b.l || b.d - a.d); return c.findIndex((x: any) => x.id === my) + 1; };
        lines.push(`현재 ${ri + 1}위 (${tb[ri].w}승 ${tb[ri].l}패)${oi >= 0 ? ` · 상대 ${oi + 1}위 (${tb[oi].w}승 ${tb[oi].l}패)` : ''}`, `이기면 ${sim(true)}위 · 지면 ${sim(false)}위`);
      }
    } else lines.push(/^(Grand )?Finals?$/i.test(m.tab) ? '결승전입니다. 이기면 우승입니다.' : '토너먼트 경기입니다. 지면 탈락하거나 하위 대진으로 내려갑니다.');
    const form = $.Match.form(o.id), h = $.Results.h2h(my, o.id), hw = h.filter((x: any) => $.Results.won(x, my)).length;
    lines.push(`상대 최근 5경기 ${form.join('') || '-'}${h.length ? ` · 상대 전적 ${hw}승 ${h.length - hw}패` : ''}`);
    const key = typeof $.PStats !== 'undefined' ? $.PStats.rows(Object.keys($.PStats.st()).filter((id: any) => id.startsWith(e.year + ':'))).filter((r: any) => r.t && r.t.id === o.id && r.g >= 3).sort((a: any, b: any) => b.rat - a.rat)[0] : null;
    if (key) lines.push(`경계할 선수: ${key.p.name} (평점 ${key.rat.toFixed(1)} · KDA ${key.kda.toFixed(1)} · POG ${key.pog})`);
    const big = /^(Grand )?Finals?$/i.test(m.tab) ? '결승' : e.kind === 'intl' ? '국제대회' : e.kind === 'playoffs' ? '플레이오프' : rv ? '라이벌전' : '';
    $.Inbox.push({ time: '09:00', from: { name: '전력분석관', role: 'coach' }, subject: `오늘의 경기${big ? ` [${big}]` : ''} — ${o.short}전 (${e.short || e.label})`, link: 'match-next', body: lines.join('\n') });
  },
};
$.Views['match-event'] = (el: any) => EventPage.view(el);
$.Engine.on((today: any) => { try { EventPage.preview(today); } catch (e: any) { console.warn('[preview]', e); } });
// 대회 이름(data-ev)을 누르면 대회 페이지
// 탭 줄 · 메뉴의 '대회'를 누르면 우리 팀 진행 중 대회로 돌아간다 (다른 화면에서 연 대회가 계속 남아 있던 문제)
document.addEventListener('click', (e: any) => { if (!e.target.closest('a[href="#match-event"]')) return; EventPage.id = null; EventPage.tab = 'over'; if ($.Router.current() === 'match-event') setTimeout(() => $.Nav.render('match-event')); }, true);   // 이미 대회 화면이면 주소가 같아 다시 그리지 않으므로 직접
document.addEventListener('click', (e: any) => { const x = e.target.closest('[data-ev]'); if (x && $.Schedule.byEvent && $.Schedule.byEvent[x.dataset.ev]) { e.preventDefault(); e.stopPropagation(); const back = x.closest('.modal-back'); if (back) { const b = $.$('.modal-foot button', back); if (b) b.click(); } EventPage.open(x.dataset.ev); } }, true);   // 캡처: 경기 행(리포트 열기)보다 먼저
  return { EventPage };
}

// ---------- js/metaview.js ----------
export function install10() {
// 메타 화면 (0.5.0): 상태 바 · 티어 / 기록 / 패치 노트 탭 · 주목할 흐름
//   티어는 '우리 팀이 인식하는 메타'(분석력에 따라 실제보다 늦다), 기록은 실제 공식전 픽 · 밴 · 승률
const MetaView: Dict = {
  tab: 'tier', lg: null, scope: 'patch', role: 'ALL', sort: 'pb', sel: null,
  // 포지션별 등급: 그 포지션에서 쓰이는 챔피언을 우리 인식 메타 순으로 S 2 · A 4 · B 6 · C 나머지 (상위 16)
  roleTiers(t: any = $.Roster.team()) {
    const out: Dict = {};
    $.G.ROLES.forEach((r: any) => {
      const L = $.Champions.list.filter((ch: any) => ($.Draft.share(ch.id)[r] || 0) >= .15).map((ch: any) => { let v = $.Meta2.seen(t, ch.id) * (.55 + .45 * Math.min(1, $.Draft.share(ch.id)[r] * 1.4)); const x = $.Meta2.sl(ch.id, r); if (x) v = Math.max(v, $.Meta2.seenKey(t, x) * 1.1); return { c: ch.id, v, hot: !!x && ['emerged', 'rising', 'dominant'].includes(x.stage), sec: !!x && x.stage === 'hidden' }; })
        .sort((a: any, b: any) => b.v - a.v).slice(0, 16);
      out[r] = L.map((x: any, i: any) => ({ ...x, t: i < 2 ? 'S' : i < 6 ? 'A' : i < 12 ? 'B' : 'C' }));
    });
    return out;
  },
  flat() { const m: Dict = {}; Object.entries(this.roleTiers()).forEach(([r, L]: any) => L.forEach((x: any) => { m[x.c + '@' + r] = x.t; })); return m; },
  ic(c: any, t: any) { const ch = $.Champions.byId[c]; return ch ? `<img src="${ch.icon}" alt="" loading="lazy"${t ? ` title="${$.UI.esc(t)}"` : ''}>` : ''; },
  nm(c: any) { return ($.Champions.byId[c] || { name: c }).name; },
  pct(a: any, b: any) { return b ? Math.round(a / b * 1000) / 10 + '%' : '-'; },
  // ---------- 상태 바 ----------
  bar() {
    const S = $.Patch.st(), st = $.Patch.state(), last = S.list.at(-1), since = last ? $.Fmt.daysBetween(last.date, $.Clock.today()) : null, nx = S.next;
    const chip = (cls: any, t: any) => `<span class="mv-chip ${cls}">${t}</span>`;
    return `<div class="card mv-bar">
      <div class="mv-cur"><small>현재 패치</small><b>${$.UI.esc($.Patch.cur())}</b>${last ? `<span>${$.Fmt.dayLabel(last.date)} 적용${last.big ? ' · 프리시즌' : ''}</span>` : '<span>시즌 기본 메타</span>'}</div>
      <div class="mv-chips">
        ${since != null && since < 12 ? chip('warm', `메타 정립 중 · ${since}일째`) : chip('', '메타 안정')}
        ${st.wLock ? chip('lock', `월즈 패치 — ${$.UI.esc(st.wLock.name)} 종료까지 고정`) : st.lock ? chip('lock', `${$.UI.esc(st.lock.short || st.lock.name)} 기간 패치 고정`) : ''}
        ${nx ? `<button class="mv-chip next" data-pv="1">다음 패치 ${$.UI.esc(nx.v)} · D-${$.Fmt.daysBetween($.Clock.today(), nx.date)} · 예고 보기</button>` : st.next && !st.wLock ? chip('', `다음 패치 D-${st.days}${st.next.worlds ? ' (월즈 패치)' : ''}`) : st.wLock ? '' : chip('', '올해 패치 끝')}
        ${chip('iq', `분석력 ${Math.round($.Meta2.iq($.Roster.team()) * 100)}`)}
      </div></div>`;
  },
  // ---------- 티어 ----------
  tierTab() {
    const T = this.roleTiers(), snap = $.Meta2.st().snap || {}, R: Dict = { S: 0, A: 1, B: 2, C: 3 };
    return `<p class="mv-note">우리 팀(코칭스태프 · 분석관)이 보는 지금 메타입니다. 실제 강도보다 늦게 따라가며, 분석력이 높을수록 빨리 맞춥니다.</p><p class="mv-note"><small>▲▼: 지난 패치 직전과 비교</small></p>
      <div class="mv-tiers">${$.G.ROLES.map((r: any) => `<div class="mv-role"><h4>${$.G.pos(r, true)} ${$.G.ROLE_KO[r]}</h4>${['S', 'A', 'B', 'C'].map((tr: any) => { const L = T[r].filter((x: any) => x.t === tr); return L.length ? `<div class="mv-trow"><i class="mt-tier t${tr}">${tr}</i><div class="mv-ics">${L.map((x: any) => { const p = snap[x.c + '@' + r], d = p ? R[p] - R[tr] : 0; return `<span class="mv-ic${x.hot ? ' hot' : ''}${x.sec ? ' sec' : ''}" title="${$.UI.esc(this.nm(x.c))}${x.sec ? ' — 우리만 아는 숨은 카드' : x.hot ? ' — 떠오르는 픽' : ''}">${this.ic(x.c)}${d ? `<em class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲' : '▼'}</em>` : ''}${x.hot ? '<em class="fire">🔥</em>' : ''}${x.sec ? '<em class="fire">🔒</em>' : ''}</span>`; }).join('')}</div></div>` : ''; }).join('')}</div>`).join('')}</div>`;
  },
  // ---------- 기록 ----------
  recTab() {
    const my = $.Roster.team(); this.lg ||= ['LCK', 'LPL', 'LEC', 'LCS'].includes(my && my.league) ? my.league : 'LCK';
    const { games, list } = $.Meta2.table(this.lg, this.scope), f = this.role === 'ALL' ? list : list.filter((x: any) => x.role === this.role);
    const key = ({ pb: (x: any) => x.p + x.b, p: (x: any) => x.p, b: (x: any) => x.b, w: (x: any) => x.p >= 3 ? x.w / x.p : -1, n: (x: any) => x.p } as Dict)[this.sort];
    const rows = f.sort((a: any, b: any) => key(b) - key(a)).slice(0, 40), btn = (k: any, v: any, l: any) => `<button class="${this[k] === v ? 'on' : ''}" data-${k}="${v}">${l}</button>`;
    const th = (k: any, l: any) => `<th class="num mv-sort${this.sort === k ? ' on' : ''}" data-sort="${k}">${l}</th>`;
    return `<div class="mv-filters">
        <div class="mv-seg">${['LCK', 'LPL', 'LEC', 'LCS', 'INTL', 'ALL'].map((l: any) => btn('lg', l, l === 'INTL' ? '국제전' : l === 'ALL' ? '전체' : l)).join('')}</div>
        <div class="mv-seg">${btn('scope', 'patch', `이번 패치 ${$.UI.esc($.Patch.cur())}`)}${btn('scope', 'season', '이번 시즌')}</div>
        <div class="mv-seg">${btn('role', 'ALL', '전체')}${$.G.ROLES.map((r: any) => btn('role', r, $.G.ROLE_KO[r])).join('')}</div>
      </div>
      <p class="mv-note">공식전 ${games}세트 기록${games < 10 ? ' — 아직 표본이 적습니다' : ''}. 픽밴률 = (픽 + 밴) ÷ 세트 수.</p>
      ${rows.length ? `<div class="rs-table-wrap"><table class="rs-table mv-table"><thead><tr><th>챔피언</th><th>포지션</th>${th('pb', '픽밴률')}${th('p', '픽')}${th('b', '밴')}${th('w', '승률')}</tr></thead><tbody>
        ${rows.map((x: any) => `<tr><td><div class="ms-c">${$.SoloQ.ic(x.c)}${$.UI.esc(this.nm(x.c))}${$.Meta2.sl(x.c, x.role) ? ' <small class="mv-hot">🔥</small>' : ''}</div></td><td>${x.role ? $.G.pos(x.role) : ''}</td><td class="num"><b>${this.pct(x.p + x.b, games)}</b></td><td class="num">${x.p} <small>${this.pct(x.p, games)}</small></td><td class="num">${x.b} <small>${this.pct(x.b, games)}</small></td><td class="num ${x.p >= 3 ? (x.w / x.p >= .55 ? 'mv-g' : x.w / x.p <= .45 ? 'mv-r' : '') : ''}">${x.p ? this.pct(x.w, x.p) : '-'}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="ms-none">아직 이 조건의 공식전 기록이 없습니다.</p>'}`;
  },
  // ---------- 패치 노트 ----------
  notesTab() {
    const S = $.Patch.st(), L = [...(S.next ? [{ ...S.next, pre: true }] : []), ...S.list.slice().reverse()];
    if (!L.length) return '<p class="ms-none">아직 패치가 없습니다. 첫 패치는 프리시즌(스토브리그 4주 차)에 나옵니다.</p>';
    const cur = L.find((x: any) => x.v === this.sel) || L[0];
    const tag = (x: any) => `${x.pre ? '<i class="mv-tag pre">예고</i>' : ''}${x.big ? '<i class="mv-tag big">프리시즌</i>' : ''}${x.worlds ? '<i class="mv-tag w">월즈</i>' : ''}`;
    const ch = (x: any) => `<div class="mv-chg ${x.d > 0 ? 'up' : 'dn'}">${$.SoloQ.ic(x.c)}<div><b>${$.UI.esc(this.nm(x.c))} <span>${x.d > 0 ? '상향' : '하향'}${x.big ? ' (대폭)' : ''}${x.sleeper ? ` · ${$.G.ROLE_KO[x.sleeper]}` : ''}</span></b>
        <ul>${(x.lines || (x.txt ? [{ txt: x.txt }] : [])).map((l: any) => `<li>${$.UI.esc(l.txt)}</li>`).join('')}</ul><p>${$.UI.esc($.Patch.noteOf(x))}</p></div></div>`;
    const dn = cur.changes.filter((x: any) => x.d < 0), up = cur.changes.filter((x: any) => x.d > 0);
    return `<div class="mv-notes">
      <div class="mv-plist">${L.map((x: any) => `<button class="${x === cur ? 'on' : ''}" data-sel="${$.UI.esc(x.v)}"><b>${$.UI.esc(x.v)}</b>${tag(x)}<small>${$.Fmt.dayLabel(x.date)} · ${x.changes.length}건</small></button>`).join('')}</div>
      <div class="mv-pdet"><h3>패치 ${$.UI.esc(cur.v)} ${tag(cur)}</h3><p class="mv-note">${cur.pre ? `${$.Fmt.dayLabel(cur.date)} 적용 예정입니다. 내용은 바뀌지 않습니다.` : `${$.Fmt.dayLabel(cur.date)} 적용`}${cur.worlds ? ' · 월드 챔피언십이 이 패치로 치러집니다.' : ''}</p>
        ${dn.length ? `<h4 class="mv-h dn">하향 ${dn.length}</h4>${dn.map(ch).join('')}` : ''}${up.length ? `<h4 class="mv-h up">상향 ${up.length}</h4>${up.map(ch).join('')}` : ''}</div></div>`;
  },
  // ---------- 주목할 흐름 ----------
  side() {
    const t = $.Roster.team(), iq = $.Meta2.iq(t), ris = $.Meta2.rising();
    const hint = (() => {
      if (iq < .3) return '<p class="mv-note">분석력이 낮아 리포트가 없습니다. 통찰력 코치를 영입하거나 분석관 출신 감독이면 받아볼 수 있습니다.</p>';
      const hid = $.Meta2.live().find((x: any) => x.stage === 'hidden' && !$.Meta2.knows(t, x)), wk = Math.floor($.Fmt.daysBetween('2026-01-05', $.Clock.today()) / 7);
      if (!hid) return '<p class="mv-note">특이 동향 없음 — 지금 메타는 대부분 드러나 있습니다.</p>';
      // 약 70%만 정확: 나머지는 엉뚱한 조합을 짚는다
      let c = hid.c, r = hid.role;
      if ($.G.rand($.App.state.seed + ':hint:' + wk, 'mh') > .7) { const L = $.Champions.list.filter((ch: any) => (ch.positions || []).length > 1); const ch = L[Math.floor($.G.rand($.App.state.seed + ':hint2:' + wk, 'mh') * L.length)]; c = ch.id; r = ch.positions.find((p: any) => ($.Draft.share(ch.id)[p] || 0) < .15) || ch.positions[1]; }
      return `<p class="mv-rep">"솔랭 상위권과 해외 스크림에서 <b>${$.G.ROLE_KO[r]} ${$.UI.esc(this.nm(c))}</b> 얘기가 조금씩 나옵니다. 확실하진 않지만 지켜볼 만합니다."</p>`;
    })();
    const last = $.Patch.st().list.at(-1), imp: any[] = [];
    if (t && last) t.players.filter((p: any) => !p.sub).forEach((p: any) => { const pool = $.Mastery.pool(p.id); last.changes.forEach((x: any) => { const e = pool.find((q: any) => q.c === x.c); if (e && e.m >= 12) imp.push({ p, x }); }); });
    return `<div class="card mv-side"><div class="card-head"><h3>주목할 흐름</h3></div>
      <h4>떠오르는 픽</h4>${ris.length ? ris.map((x: any) => `<div class="mv-ris">${$.SoloQ.ic(x.c)}<b>${x.role ? $.G.ROLE_KO[x.role] + ' ' : ''}${$.UI.esc(this.nm(x.c))}</b><small>${x.hot ? '🔥 ' : ''}${$.UI.esc(x.why)}</small></div>`).join('') : '<p class="mv-note">아직 눈에 띄는 변화가 없습니다.</p>'}
      <h4>분석관 리포트</h4>${hint}
      <h4>우리 팀 영향 <small>${last ? '패치 ' + $.UI.esc(last.v) : ''}</small></h4>${imp.length ? imp.slice(0, 6).map(({ p, x }: any) => `<div class="mv-ris">${$.SoloQ.ic(x.c)}<b>${$.UI.esc(p.name)}</b><small class="${x.d > 0 ? 'mv-g' : 'mv-r'}">${$.UI.esc(this.nm(x.c))} ${x.d > 0 ? '▲ 상향' : '▼ 하향'}</small></div>`).join('') : '<p class="mv-note">주전의 주력 챔피언은 이번 패치에서 바뀌지 않았습니다.</p>'}
    </div>`;
  },
  async render(el: any) {
    await $.Match.ready(); await $.Champions.load(); await $.Stats.load();
    const tabs = [['tier', '티어'], ['rec', '기록'], ['notes', '패치 노트']];
    // 한 부분이 오류가 나도 화면 전체가 멈추지 않게 (예전: 이전 화면이 그대로 남았음)
    const safe = (f: any, what: any) => { try { return f(); } catch (e: any) { console.error('[meta] ' + what, e); return `<p class="ms-none">${what}을(를) 불러오지 못했습니다.</p>`; } };
    el.innerHTML = `<div class="cr-page mv-page">${safe(() => this.bar(), '상태 바')}
      <div class="mv-grid"><div class="card mv-main"><div class="mv-tabs">${tabs.map(([k, l]: any) => `<button class="${this.tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
        <div class="mv-body">${safe(() => this.tab === 'rec' ? this.recTab() : this.tab === 'notes' ? this.notesTab() : this.tierTab(), '내용')}</div></div>${safe(() => this.side(), '주목할 흐름')}</div></div>`;
    el.onclick = (e: any) => {
      const b = e.target.closest('[data-tab],[data-lg],[data-scope],[data-role],[data-sort],[data-sel],[data-pv]'); if (!b) return; const d = b.dataset;
      if (d.tab) this.tab = d.tab; if (d.lg) this.lg = d.lg; if (d.scope) this.scope = d.scope; if (d.role) this.role = d.role; if (d.sort) this.sort = d.sort; if (d.sel) this.sel = d.sel;
      if (d.pv) { this.tab = 'notes'; this.sel = $.Patch.st().next && $.Patch.st().next.v; }
      this.render(el);
    };
  },
};
$.Views['match-meta'] = (el: any) => MetaView.render(el);
// 지난 패치 대비 등급: 포지션별 등급을 저장
$.Meta2.snapshot = function () { try { this.st().snap = MetaView.flat(); } catch (e: any) { console.warn('[meta]', e); } };
  return { MetaView };
}

// ---------- js/ap26vote.js ----------
export function install11() {
// AP26 (ALL-PRO 26) 선수 투표 — Supabase (supabase/migrations/20261207010000_ap26_vote.sql)
//   라인별 1~3명 · 계정(익명) 하나에 한 표 · 마감 전까지 바꿀 수 있다
//   투표한 계정은 AP26 출시 때 판타지에서 AP26 카드 1장을 무작위로 받는다 (Vote.voted()로 확인)
const Vote: Dict = {
  ROLES: ['TOP', 'JGL', 'MID', 'BOT', 'SUP'], MAX: 3,
  END: '2026-12-31',   // 화면 표시용 (실제 마감은 서버 ap26_open())
  sel: null, role: 'TOP', q: '', mine: null, _el: null,
  on() { return typeof $.Cloud !== 'undefined' && $.Cloud.on(); },
  open() { const t = new Date(); return t < new Date('2027-01-01T00:00:00+09:00'); },
  cands(r: any) { return $.Packs.pool().live.filter((c: any) => !c.cl && c.role === r).sort((a: any, b: any) => b.ovr - a.ovr || a.name.localeCompare(b.name)); },
  // 예시 카드: AP26 테두리 · 배경 (실제 AP26 카드 디자인의 시안)
  // AP26 카드 시안 (1위 · 금 사인): 금 테두리 틀 + 누끼 + 사인 + 국기 · 팀 로고 · 리그 · AP26 — 그림은 assets/img/ap26/
  sample(id: any = 'chovy') {
    const c = $.Packs.pool().live.find((x: any) => x.id === id) || {}, t = c.team || {}, f = c.nation ? $.Packs.flagUrl(c.nation, 80) : '';
    const A = 'assets/img/ap26/';
    return `<div class="ap-card gold" style="background-image:url('${A}frame-gold.webp')">
      <img class="ap-pl" src="${A}chovy.webp" alt=""><i class="ap-fade"></i>
      <img class="ap-sig" src="${A}sig-chovy-gold.webp" alt="">
      <div class="ap-ovr"><b>102</b><span>${$.UI.esc(c.role || 'MID')}</span></div>
      <div class="ap-nm">${$.UI.esc(c.name || 'Chovy')}</div>
      <div class="ap-mt">${f ? `<img class="ap-flag" src="${f}" alt="">` : ''}${t.logo ? `<img class="ap-logo" src="${$.UI.esc(t.logo)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<b>${$.UI.esc(c.league || 'LCK')}</b><i>AP26</i></div>
    </div>`;
  },
  async voted() {
    if (!this.on() || !$.Cloud.user()) return null;
    const sb = await $.Cloud.sb(); if (!sb) return null;
    const { data } = await sb.from('ap26_votes').select('picks,updated_at').eq('user_id', $.Cloud.user().id).maybeSingle();
    return data ? { ...data, member: $.Cloud.member() } : null;
  },
  // 로그인하러 가는 동안 고른 선수를 잃지 않게 (돌아오면 이어서)
  DRAFT: 'lm27.ap26draft',
  keep() { try { localStorage.setItem(this.DRAFT, JSON.stringify(this.sel)); } catch (e: any) {} },
  async show(back: any) {
    if (!this.on()) return $.UI.toast('투표 서버가 아직 연결되지 않았습니다');
    await $.Packs.load();
    this.sel = Object.fromEntries(this.ROLES.map((r: any) => [r, []])); this.role = 'TOP'; this.q = '';
    let kept: any = null; if (back) { try { kept = JSON.parse(localStorage.getItem(this.DRAFT) || 'null'); } catch (e: any) {} }
    try { localStorage.removeItem(this.DRAFT); } catch (e: any) {}
    $.UI.modal({ title: 'AP26 올프로 투표', body: `<div class="vt"><div class="vt-load">불러오는 중…</div></div>`, actions: [{ label: '닫기' }] });
    const el = this._el = [...(document.querySelectorAll('.modal-back .vt') as any)].pop(); if (!el) return;
    el.closest('.modal').classList.add('vt-modal');
    try { await $.Cloud.sb(); this.mine = $.Cloud.user() ? await this.voted() : null; } catch (e: any) { this.mine = null; }
    const src = kept || (this.mine && this.mine.picks);
    if (src) this.ROLES.forEach((r: any) => { this.sel[r] = (src[r] || []).filter((x: any) => typeof x === 'string').slice(0, this.MAX); });
    this.draw();
  },
  done() { return this.ROLES.every((r: any) => this.sel[r].length >= 1); },
  draw() {
    const el = this._el; if (!el || !el.isConnected) return;
    const L = this.cands(this.role), q = this.q.trim().toLowerCase(), team = (c: any) => c.team ? (c.team.short || c.team.name || '') : '';
    const show = L.filter((c: any) => !q || c.name.toLowerCase().includes(q) || team(c).toLowerCase().includes(q));
    const pick = this.sel[this.role], all = this.ROLES.reduce((s: any, r: any) => s + this.sel[r].length, 0);
    const byId = (id: any) => $.Packs.pool().live.find((c: any) => c.id === id);
    el.innerHTML = `
      <div class="vt-hero">
        <div class="vt-card">${this.sample()}</div>
        <div class="vt-txt">
          <b>2026 시즌, 라인별 최고의 선수는?</b>
          <p>라인마다 <b>1~3명</b>을 골라 주세요. 득표 상위 <b>라인별 3명 · 총 15명</b>이 <b>AP26</b> 카드로 판타지 모드에 나옵니다. 왼쪽은 AP26 카드 시안이에요 (예: Chovy).</p>
          <p class="vt-gift">🎁 투표하신 분께는 AP26 출시 때 <b>AP26 카드 1장을 무작위로</b> 드립니다 (판타지 모드 · 로그인 계정당 1번).</p>
          <small>마감 ${this.END.replace(/-/g, '.')} · 디스코드 · 구글 계정 하나에 한 표 · 마감 전까지 바꿀 수 있습니다${this.mine && $.Cloud.member() ? ' · <b class="vt-ok">✓ 투표 완료 — 다시 고르면 바뀝니다</b>' : ''}</small>
          ${this.mine && !$.Cloud.member() ? '<p class="vt-warn">이 브라우저에 로그인 없이 한 예전 투표가 있습니다. 집계에는 로그인한 계정의 투표만 들어갑니다 — 아래에서 로그인하면 예전 투표가 그대로 확정됩니다.</p>' : ''}
        </div>
      </div>
      <div class="vt-tabs">${this.ROLES.map((r: any) => `<button data-vr="${r}"${r === this.role ? ' class="on"' : ''}>${$.G.pos ? $.G.pos(r) : ''}<span>${r}</span><em class="${this.sel[r].length ? 'ok' : ''}">${this.sel[r].length}/${this.MAX}</em></button>`).join('')}</div>
      <div class="vt-picked">${pick.length ? pick.map((id: any) => { const c = byId(id); return c ? `<button data-vx="${c.id}">${$.UI.esc(c.name)} <small>${$.UI.esc(team(c))}</small> ✕</button>` : ''; }).join('') : `<span>${this.role}에서 1~3명을 골라 주세요</span>`}</div>
      <input class="vt-q" placeholder="선수 · 팀 검색" value="${$.UI.esc(this.q)}" autocomplete="off">
      <div class="vt-grid">${show.map((c: any) => { const on = pick.includes(c.id); return `<button class="vt-p${on ? ' on' : ''}" data-vp="${c.id}"${!on && pick.length >= this.MAX ? ' disabled' : ''}>
        <span class="vt-ph">${c.photo ? `<img src="${$.UI.esc(c.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<i>${$.UI.esc(c.name.slice(0, 1))}</i></span>
        <b>${$.UI.esc(c.name)}</b><small>${$.G.team ? $.G.team(c.team, 'xs') : ''}${$.UI.esc(team(c))} · ${$.UI.esc(c.league)}</small>${on ? '<em>✓</em>' : ''}</button>`; }).join('') || '<div class="vt-load">검색 결과가 없습니다</div>'}</div>
      <div class="vt-foot"><span>${all}명 선택 · ${this.ROLES.filter((r: any) => !this.sel[r].length).map((r: any) => r).join(' · ') || '모든 라인 선택 완료'}${this.ROLES.some((r: any) => !this.sel[r].length) ? ' 남음' : ''}</span>
        ${!this.open() ? '<button class="btn-primary" disabled>마감되었습니다</button>'
          : $.Cloud.member() ? `<span class="vt-acct">${$.UI.esc(typeof $.Ranking !== "undefined" ? $.Ranking.name() : $.Cloud.name())} · ${$.UI.esc($.Cloud.via())}</span><button class="btn-primary" data-vs${this.done() ? '' : ' disabled'}>${this.mine ? '투표 바꾸기' : '투표하기'}</button>`
          : `<span class="vt-need">투표는 로그인 후</span>${$.Cloud.loginBtns('vote')}`}</div>`;
    el.querySelectorAll('[data-vr]').forEach((b: any) => b.onclick = () => { this.role = b.dataset.vr; this.q = ''; this.draw(); });
    el.querySelectorAll('[data-vp]').forEach((b: any) => b.onclick = () => { const id = b.dataset.vp, a = this.sel[this.role], i = a.indexOf(id); if (i >= 0) a.splice(i, 1); else if (a.length < this.MAX) a.push(id); this.draw(); });
    el.querySelectorAll('[data-vx]').forEach((b: any) => b.onclick = () => { const a = this.sel[this.role]; a.splice(a.indexOf(b.dataset.vx), 1); this.draw(); });
    const inp = el.querySelector('.vt-q'); inp.oninput = () => { this.q = inp.value; const p = inp.selectionStart; this.draw(); const n = this._el.querySelector('.vt-q'); n.focus(); n.setSelectionRange(p, p); };
    const sb = el.querySelector('[data-vs]'); if (sb) sb.onclick = () => this.submit(sb);
    el.querySelectorAll('[data-login]').forEach((b: any) => { b.onclick = () => { this.keep(); $.Cloud.login(b.dataset.login, 'vote'); }; });
  },
  async submit(btn: any) {
    if (!this.done()) return;
    if (!$.Cloud.member()) return $.UI.toast('디스코드 또는 구글로 로그인해 주세요');
    btn.disabled = true; btn.textContent = '보내는 중…';
    try {
      await $.Cloud.call('cast_ap26_vote', { p_picks: this.sel });
      const first = !this.mine || !this.mine.member;
      this.mine = { picks: JSON.parse(JSON.stringify(this.sel)), member: true };
      try { localStorage.setItem('lm27.ap26vote2', '1'); } catch (e: any) {}
      $.UI.toast(first ? '투표했습니다! AP26 출시 때 카드 1장을 드려요 🎁' : '투표를 바꿨습니다', 3500);
      this.draw(); this.badge();
    } catch (e: any) { $.UI.toast('투표하지 못했습니다: ' + e.message, 4500); btn.disabled = false; btn.textContent = this.mine ? '투표 바꾸기' : '투표하기'; }
  },
  local() { try { return localStorage.getItem('lm27.ap26vote2') === '1'; } catch (e: any) { return false; } },
  // 타이틀 화면 배너
  banner() {
    if (!this.on() || !this.open()) return '';
    return `<button class="t2-vote" data-vote><span class="t2-vote-ic">🗳</span><span><b>AP26 올프로 투표 ${this.local() ? '<em>참여 완료</em>' : '<em class="new">진행 중</em>'}</b><small>라인별 최고의 선수를 뽑고, 출시 때 AP26 카드 1장 받기</small></span><i>›</i></button>`;
  },
  badge() { document.querySelectorAll('.t2-vote').forEach((b: any) => { const n = document.createElement('div'); n.innerHTML = this.banner(); const x = n.firstElementChild; if (x) b.replaceWith(x); }); },
};
  return { Vote };
}
