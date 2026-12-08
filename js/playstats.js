// 플레이 기록: 모드별 · 화면별 플레이 시간 (이 기기) + 익명 통계 (운영자가 사람들이 무엇을 많이 하는지 본다)
//   시간은 화면이 보이고 최근 3분 안에 손을 댄 동안만 센다 (켜 두고 자리를 비운 시간은 빼고)
//   기기 기록: localStorage lm27.play — { first, total, sess, m: {career, fantasy, online, menu}, d: {날짜: 초}, r: {화면: 초} }
//   익명 통계: 기기마다 무작위 번호 하나(lm27.dev)와 오늘 모드별 · 화면별 초, PC/모바일, 버전만 보낸다. 계정 · 이름 · 세이브는 보내지 않는다
//     로그인한 채면 토큰을 붙여 서버가 '로그인함' 표시만 남긴다 (계정 id는 저장하지 않는다 · 20261208000000_play_member.sql)
//     받는 곳: Supabase log_play() (supabase/migrations/20261206020000_play_stats.sql). 설정에서 끌 수 있다
const Play = {
  KEY: 'lm27.play', DEV: 'lm27.dev', TICK: 15, IDLE: 180,
  MODES: [['career', '커리어', '#3aa0ff'], ['fantasy', '판타지', '#c8a24a'], ['online', '온라인 대련', '#3ddc84'], ['menu', '메인 화면 · 기타', '#7b8aa8']],
  last: Date.now(), sentAt: 0, day: null,

  get() {
    let s = null; try { s = JSON.parse(localStorage.getItem(this.KEY) || 'null'); } catch (e) {}
    if (!s || typeof s !== 'object') s = {};
    return { first: s.first || this.today(), total: s.total || 0, sess: s.sess || 0, m: s.m || {}, d: s.d || {}, r: s.r || {}, t: s.t || {} };
  },
  put(s) { try { localStorage.setItem(this.KEY, JSON.stringify(s)); } catch (e) {} },
  today() { const t = new Date(Date.now() + 9 * 3600e3); return t.toISOString().slice(0, 10); },   // 한국 날짜
  dev() { let d = null; try { d = localStorage.getItem(this.DEV); if (!d) { d = crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)); localStorage.setItem(this.DEV, d); } } catch (e) {} return d; },
  share() { const s = typeof Settings !== 'undefined' ? Settings.load() : {}; return s.shareStats !== false; },

  mode() {
    if (document.body.classList.contains('ol-live')) return 'online';
    if (typeof App === 'undefined' || !App.careerActive) return 'menu';
    const fz = typeof Fantasy !== 'undefined' && Fantasy.on();
    if (fz && typeof Router !== 'undefined' && Router.current() === 'fantasy-online') return 'online';
    return fz ? 'fantasy' : 'career';
  },
  route() {
    const m = this.mode(); if (m === 'menu') return 'title';
    const r = (typeof Router !== 'undefined' && Router.current()) || 'home';
    return (m === 'online' && r !== 'fantasy-online' ? 'online-duel' : r).replace(/[^a-z0-9-]/gi, '').slice(0, 40) || 'home';
  },

  tick() {
    if (document.hidden || Date.now() - this.last > this.IDLE * 1000) return;
    const s = this.get(), m = this.mode(), r = this.route(), day = this.today(), n = this.TICK;
    s.total += n; s.m[m] = (s.m[m] || 0) + n; s.d[day] = (s.d[day] || 0) + n; s.r[r] = (s.r[r] || 0) + n;
    if (s.t.day !== day) s.t = { day, m: {}, r: {} };          // 오늘 몫 (익명 통계로 보낼 것)
    s.t.m[m] = (s.t.m[m] || 0) + n;
    if (s.t.r[r] || Object.keys(s.t.r).length < 80) s.t.r[r] = (s.t.r[r] || 0) + n;
    const days = Object.keys(s.d).sort(); while (days.length > 90) delete s.d[days.shift()];
    this.put(s);
    if (Date.now() - this.sentAt > 5 * 60e3) this.send();
  },

  // 로그인(디스코드 · 구글)한 채면 토큰을 붙인다: 서버는 계정 id 없이 '로그인했나'만 남긴다 (만료가 가까운 토큰은 붙이지 않는다 — 거절되면 통계가 빠지니까)
  auth() { try { const s = Cloud.session; return Cloud.member() && s && s.access_token && (s.expires_at || 0) * 1000 > Date.now() + 60000 ? { Authorization: 'Bearer ' + s.access_token } : {}; } catch (e) { return {}; } },
  // 오늘 누적을 통째로 보낸다 (서버는 더 큰 값을 남긴다 → 여러 번 보내도 두 번 세지 않는다)
  send(leaving) {
    if (!this.share() || typeof Cloud === 'undefined' || !Cloud.on()) return;
    const s = this.get(); if (!s.t.day || !Object.keys(s.t.m).length) return;
    this.sentAt = Date.now();
    const body = JSON.stringify({ p_dev: this.dev(), p_day: s.t.day, p_m: s.t.m, p_r: s.t.r, p_mobile: matchMedia('(hover:none)').matches, p_ver: (typeof Updates !== 'undefined' && Updates.LIST && Updates.LIST[0] && Updates.LIST[0].v) || '' });
    try { fetch(`${Cloud.URL}/rest/v1/rpc/log_play`, { method: 'POST', keepalive: !!leaving, headers: { apikey: Cloud.KEY, 'Content-Type': 'application/json', ...this.auth() }, body }).catch(() => {}); } catch (e) {}
  },

  fmt(sec, short) {
    const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60);
    if (short) return h ? `${h}시간${m ? ` ${m}분` : ''}` : `${m}분`;
    return h ? `${h.toLocaleString('ko-KR')}시간 ${m}분` : `${m}분`;
  },
  label(r) {
    if (r === 'title') return '메인 화면';
    const fix = { 'online-duel': '온라인 대련', 'fantasy-online': '판타지 · 온라인 대련 로비', 'fantasy-club': '판타지 · 내 카드', 'fantasy-collection': '판타지 · 컬렉션', 'fantasy-shop': '판타지 · 팩 상점', 'match-live': '경기 · 경기 중계', 'match-draft': '경기 · 밴픽' };
    if (fix[r]) return fix[r];
    if (typeof NAV !== 'undefined') for (const g of NAV) for (const t of g.tabs) {
      if (`${g.id}-${t[0]}` === r) return `${g.label} · ${t[1]}`;
      if (Array.isArray(t[3])) { const x = t[3].find(y => y[0] === r); if (x) return `${g.label} · ${x[1]}`; }
    }
    if (/^fantasy-/.test(r)) return `판타지 · ${r.slice(8)}`;
    return r;
  },

  // 설정 화면에 넣는 카드
  card() {
    const s = this.get(), tot = s.total || 0;
    const modes = this.MODES.map(([k, l, c]) => ({ k, l, c, v: s.m[k] || 0 })).filter(x => x.v > 0);
    const days = []; for (let i = 6; i >= 0; i--) { const t = new Date(Date.now() + 9 * 3600e3 - i * 86400e3).toISOString().slice(0, 10); days.push([t, s.d[t] || 0]); }
    const mx = Math.max(60, ...days.map(d => d[1]));
    const top = Object.entries(s.r).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const wk = ['일', '월', '화', '수', '목', '금', '토'];
    return `<div class="pl-card">
      <div class="pl-sum">
        <div><small>총 플레이</small><b>${this.fmt(tot)}</b></div>
        <div><small>오늘</small><b>${this.fmt(s.d[this.today()] || 0)}</b></div>
        <div><small>처음 시작</small><b>${UI.esc(s.first.replace(/-/g, '.'))}</b></div>
      </div>
      ${tot ? `<div class="pl-bar">${modes.map(x => `<i style="width:${(x.v / tot * 100).toFixed(1)}%;background:${x.c}" title="${x.l}"></i>`).join('')}</div>
      <ul class="pl-modes">${modes.map(x => `<li><i style="background:${x.c}"></i>${x.l}<b>${this.fmt(x.v, 1)}</b><small>${Math.round(x.v / tot * 100)}%</small></li>`).join('')}</ul>` : '<p class="pl-none">아직 기록이 없습니다. 플레이한 시간이 여기 쌓입니다.</p>'}
      <h5>최근 7일</h5>
      <div class="pl-week">${days.map(([t, v]) => `<div title="${t} · ${this.fmt(v)}"><i style="height:${Math.max(v ? 6 : 2, v / mx * 100)}%"></i><small>${wk[new Date(t + 'T00:00:00').getDay()]}</small></div>`).join('')}</div>
      ${top.length ? `<h5>많이 본 화면</h5><ol class="pl-top">${top.map(([r, v]) => `<li><span>${UI.esc(this.label(r))}</span><b>${this.fmt(v, 1)}</b></li>`).join('')}</ol>` : ''}
      <label class="pl-share"><input type="checkbox" class="pl-share-in" ${this.share() ? 'checked' : ''}><span><b>익명 플레이 통계 보내기</b><small>모드 · 화면별 플레이 시간만 이름 없이 보냅니다. 어떤 기능을 더 다듬을지 정하는 데 씁니다.</small></span></label>
    </div>`;
  },
  bind(el) {
    const c = el.querySelector('.pl-share-in'); if (!c) return;
    c.onchange = () => { const s = Settings.load(); s.shareStats = c.checked; Settings.save(s); if (App.state && App.state.settings) App.state.settings.shareStats = c.checked; UI.toast(c.checked ? '익명 통계를 보냅니다' : '익명 통계를 보내지 않습니다'); };
  },

  init() {
    const s = this.get(); s.sess++; this.put(s);
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(e => addEventListener(e, () => { this.last = Date.now(); }, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.send(true); else this.last = Date.now(); });
    addEventListener('pagehide', () => this.send(true));
    setInterval(() => { try { this.tick(); } catch (e) { console.warn('[play]', e); } }, this.TICK * 1000);
  },
};
Play.init();
