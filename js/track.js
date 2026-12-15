// 관리자 메뉴 서버 기록 (supabase/migrations/20261211000000_admin_log.sql) — 관리자 화면(js/adminlog.js)이 이 기록을 읽는다
//   보내는 것: 기기 번호(익명 통계와 같은 lm27.dev) · 한 일(경기 · 온라인 대련 · 팩 · 강화 · 쿠폰 · 코인 획득 · 교환 · 접속/나감) · 로그 한 줄
//     시간대별 플레이 초(log_hour) · 지금 코인과 이 기기에서 번 코인(log_coins)
//   로그인한 채면 토큰을 붙인다 → 서버가 로그에 계정 이름을 남긴다. 서버는 요청 IP도 로그에 남긴다 (관리자만 봄 · 최신 100줄만 보관)
//   설정 '익명 플레이 통계 보내기'를 끄면 기록은 보내지 않는다 (IP 밴 확인은 그대로)
//   서버가 꺼져 있거나 느려도 게임은 기다리지 않는다: 보내기만 하고 응답은 보지 않는다 (실패는 조용히 무시) · 1분에 40건까지
//   판타지 관리자 모드(무제한 코인)의 코인 · 팩은 보내지 않는다 (테스트가 통계에 섞이지 않게)
const Track = {
  EARN: 'lm27.earned', LIMIT: 40,
  SRC: { match: '경기 보상', prize: '대회 상금', sell: '카드 판매', scrim: '스크림 보상', daily: '일일보상', event_end: '이벤트 토큰 정산', coupon: '쿠폰' },
  t0: Date.now(), _q: [], hrs: {},
  on() { try { return typeof Cloud !== 'undefined' && Cloud.on() && Play.share(); } catch (e) { return false; } },
  adm() { try { return typeof Fantasy !== 'undefined' && Fantasy.on() && Fantasy.admin(); } catch (e) { return false; } },
  post(fn, body, keep) {
    try {
      const now = Date.now(); this._q = this._q.filter(t => now - t < 60e3); if (this._q.length >= this.LIMIT) return; this._q.push(now);
      fetch(`${Cloud.URL}/rest/v1/rpc/${fn}`, { method: 'POST', keepalive: !!keep, headers: { apikey: Cloud.KEY, 'Content-Type': 'application/json', ...Play.auth() }, body: JSON.stringify(body) }).catch(() => {});
    } catch (e) {}
  },
  mode() { try { if (typeof Fantasy !== 'undefined' && Fantasy.on()) return '판타지'; return typeof App !== 'undefined' && App.careerActive ? '커리어' : ''; } catch (e) { return ''; } },
  // 한 건: kind · sub · 개수 · 값 · 로그 한 줄 (js에서 부르는 곳은 모두 try 없이 불러도 된다 — 여기서 다 막는다)
  ev(kind, sub = '', n = 1, v = 0, content = '', keep) {
    try { if (!this.on()) return; this.post('log_event', { p_dev: Play.dev(), p_kind: kind, p_sub: String(sub || '').slice(0, 40), p_n: Math.max(1, Math.min(100, n | 0)), p_v: Math.max(0, Math.round(+v || 0)), p_mode: this.mode(), p_content: String(content || kind).slice(0, 120) }, keep); } catch (e) {}
  },
  // 판타지 코인 획득 (출처 · 양)
  gain(src, c) {
    try { c = Math.round(+c || 0); if (c <= 0 || this.adm()) return;
      try { localStorage.setItem(this.EARN, String((+localStorage.getItem(this.EARN) || 0) + c)); } catch (e) {}
      this.ev('gain', src, 1, c, `자원 획득 · ${this.SRC[src] || src} · 🪙 +${c.toLocaleString()}`); } catch (e) {}
  },
  pack(pk, n, cards) {
    try { if (!pk || this.adm()) return; const top = Math.max(0, ...(cards || []).map(c => +c.ovr || 0));
      this.ev('pack', pk.id, n, 0, `팩 개봉 · ${pk.name}${n > 1 ? ' ×' + n : ''}${top ? ' · 최고 OVR ' + top : ''}`); } catch (e) {}
  },
  up(card, lv0, lv, res) { try { if (this.adm()) return; this.ev('enhance', res === 'ok' ? 'ok' : 'fail', 1, 0, `강화 · ${card && card.name ? card.name + ' ' : ''}+${lv0} → +${lv} ${res === 'ok' ? '성공' : res === 'kept' ? '실패 (보호권)' : '실패'}`); } catch (e) {} },
  trade(card, got) { try { this.ev('trade', got, 1, 0, `교환 · ${card && card.name ? card.name : 'RS27 카드'}${card && card.ovr ? ` (OVR ${card.ovr})` : ''} → ${got}`); } catch (e) {} },

  // 경기 한 세트 (Season.gameResult를 감싼다): 우리 팀 경기만 · 온라인 대련은 따로 (online)
  game(g, r) {
    const S = g && g.S; if (!S || !S.us || !r) return;
    const key = String((S.series && S.series.key) || ''); if (S.online || /^online:/.test(key) || document.body.classList.contains('ol-live')) return;
    const sec = S._t0 ? Math.min(3 * 3600, (Date.now() - S._t0) / 1000) : 0, win = r.win === S.teams[S.us];
    let opp = ''; try { const o = Schedule.team(S.teams[S.us === 'B' ? 'R' : 'B']); opp = o ? o.short || o.name || '' : ''; } catch (e) {}
    const scrim = !!(S.scrim || (S.series && S.series.fixed));
    if (typeof Fantasy !== 'undefined' && Fantasy.on()) return scrim   // 판타지 스크림은 경기 판 수(승 · 패)에 넣지 않는다
      ? this.ev('fz_match', 'scrim', 1, sec, `판타지 스크림 · ${opp ? 'vs ' + opp + ' · ' : ''}${win ? '승리' : '패배'}`)
      : this.ev('fz_match', win ? 'win' : 'loss', 1, sec, `판타지 경기 · ${opp ? 'vs ' + opp + ' · ' : ''}${win ? '승리' : '패배'}`);
    let sub;
    if (S.scrim || (S.series && S.series.fixed)) sub = 'scrim';
    else if (!S.official) return;   // 연습 경기는 세지 않는다
    else { let intl = false; try { const m = Schedule.matches.find(x => x.id === key), e = m && Schedule.eventOf(m); intl = !!(e && e.kind === 'intl'); } catch (e) {} sub = intl ? 'intl' : sec < 3 ? 'auto' : 'official'; }   // 3초 안에 끝난 세트 = 결과만 보기(코치에게 맡김)
    const L = { official: '공식 경기', auto: '공식 경기 · 결과만 보기', scrim: '스크림', intl: '국제대회' };
    this.ev('match', sub, 1, sec, `${L[sub]} · ${opp ? 'vs ' + opp + ' · ' : ''}${win ? '승리' : '패배'}`);
  },

  // 시간대별 플레이 초: 익명 통계가 1틱(15초) 셀 때 같이 센다 (한국 시간) · 보낼 때 이번 시간 + 지난 시간
  hourTick() {
    const t = new Date(Date.now() + 9 * 3600e3), k = t.toISOString().slice(0, 10) + '|' + t.getUTCHours();
    this.hrs[k] = Math.min(3600, (this.hrs[k] || 0) + Play.TICK);
    const ks = Object.keys(this.hrs); while (ks.length > 3) delete this.hrs[ks.shift()];
  },
  flush(keep) {
    try {
      if (!this.on()) return; const dev = Play.dev();
      Object.entries(this.hrs).forEach(([k, s]) => { const [day, h] = k.split('|'); this.post('log_hour', { p_dev: dev, p_day: day, p_hour: +h, p_sec: s }, keep); });
      const F = typeof Fantasy !== 'undefined' && Fantasy.on() && App.state && App.state.fantasy;
      if (F && !this.adm() && Number.isFinite(F.coins)) { const earned = +localStorage.getItem(this.EARN) || 0, sig = F.coins + ':' + earned;
        if (sig !== this._coinSig) { this._coinSig = sig; this.post('log_coins', { p_dev: dev, p_coins: Math.max(0, Math.round(F.coins)), p_earned: earned }, keep); } }
    } catch (e) {}
  },

  // IP 밴: 처음 켤 때 한 번 묻는다. 밴이면 화면을 막는다 (서버가 안 되면 그냥 넘어간다)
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

  hook() {
    const wrap = (o, k, after, before) => { try { if (!o || typeof o[k] !== 'function') return; const f = o[k]; o[k] = function (...a) { try { before && before.call(this, a); } catch (e) {} const r = f.apply(this, a); try { after && after.call(this, r, a); } catch (e) {} return r; }; } catch (e) {} };
    if (typeof Draft !== 'undefined') wrap(Draft, 'make', S => { if (S) S._t0 = Date.now(); });
    if (typeof Season !== 'undefined') wrap(Season, 'gameResult', (r, [g]) => this.game(g, r));
    if (typeof Online !== 'undefined') {
      wrap(Online, 'matchStart', () => { this._ol = Date.now(); this._olDone = false; this.ev('online_start', '', 1, 0, `온라인 대련 시작${Online.room && Online.room.rules ? ` · ${Online.room.rules.sets || 1}판` : ''}`); });
      wrap(Online, 'record', (r, [w]) => { this._olDone = true; const win = w === Online.slot; this.ev('online', win ? 'win' : 'loss', 1, this._ol ? (Date.now() - this._ol) / 1000 : 0, `온라인 대련 끝 · ${win ? '승리' : '패배'}`); });
      wrap(Online, 'close', null, ([silent]) => { if (!silent && Online.M && !Online.M.done && !this._olDone && this._ol) { this._olDone = true; this.ev('online', 'quit', 1, (Date.now() - this._ol) / 1000, '온라인 대련 끝 · 기권 · 나감'); } });
    }
    if (typeof Coupon !== 'undefined') {
      const c0 = Coupon.redeem;
      Coupon.redeem = function (raw) {
        let F0 = null; try { const F = App.state && App.state.fantasy; F0 = F ? F.coins : null; } catch (e) {}
        const r = c0.apply(this, arguments);
        try { if (r && r.ok) { const code = this.norm(raw), c = this.find(code) || {}; if (!c.admin && !c.unadmin && !c.stats && !this.isStats(code)) { Track.ev('coupon', code, 1, 0, `쿠폰 사용 · ${code}`); const F = App.state && App.state.fantasy; if (F && F0 != null && F.coins > F0) Track.gain('coupon', F.coins - F0); } } } catch (e) {}
        return r;
      };
    }
    if (typeof Play !== 'undefined') {
      wrap(Play, 'tick', null, () => { if (!document.hidden && Date.now() - Play.last <= Play.IDLE * 1000) this.hourTick(); });
      wrap(Play, 'send', (r, [leaving]) => this.flush(leaving));
    }
  },
  init() {
    this.hook();
    setTimeout(() => this.ban(), 1500);
    setTimeout(() => this.ev('in', '', 1, 0, '접속'), 6000);   // 로그인 세션을 살린 뒤에 (로그인 표시가 맞게)
    addEventListener('pagehide', () => { if (this._out) return; this._out = 1; const s = Math.round((Date.now() - this.t0) / 1000); this.ev('out', '', 1, s, `나감 · 머문 시간 ${Play.fmt(s)}`, true); });
  },
};
Track.init();
