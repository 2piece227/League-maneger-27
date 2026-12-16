// 관리자 메뉴용 기록 보내기 (Supabase: supabase/migrations/20261211000000_admin_log.sql)
//   log_event: 접속 · 나감 · 경기 · 판타지 경기 · 온라인 대련 · 팩 · 강화 · 쿠폰 · 자원 획득 · 교환
//   log_hour : 시간대별 플레이 초 (js/playstats.js의 15초 틱을 시간마다 모은다)
//   log_coins: 판타지 코인 보유 · 지금까지 번 코인
//   설정 '익명 통계 보내기'(Play.share)가 꺼져 있으면 아무것도 보내지 않는다. 실패해도 게임에는 영향 없음
const Act = {
  HOUR: 'lm27.hour', EARN: 'lm27.earned', t0: Date.now(), active: 0,
  ok() { try { return typeof Play !== 'undefined' && Play.share() && typeof Cloud !== 'undefined' && Cloud.on(); } catch (e) { return false; } },
  rpc(fn, args, leaving) {
    if (!this.ok()) return;
    try { fetch(`${Cloud.URL}/rest/v1/rpc/${fn}`, { method: 'POST', keepalive: !!leaving, headers: { apikey: Cloud.KEY, 'Content-Type': 'application/json', ...Play.auth() }, body: JSON.stringify(args) }).catch(() => {}); } catch (e) {}
  },
  modeKo() { try { return typeof Fantasy !== 'undefined' && Fantasy.on() ? '판타지' : App.careerActive ? '커리어' : '메인'; } catch (e) { return ''; } },
  ev(kind, sub = '', n = 1, v = 0, content = '', leaving) {
    this.rpc('log_event', { p_dev: Play.dev(), p_kind: kind, p_sub: String(sub || '').slice(0, 40), p_n: Math.max(1, Math.round(n) || 1), p_v: Math.max(0, Math.round(v) || 0), p_mode: this.modeKo(), p_content: String(content || '').slice(0, 120) }, leaving);
  },
  // 자원(코인) 획득: 통계 + 로그, 번 코인 누적 → 보유 코인도 같이
  gain(src, amt, label) {
    amt = Math.round(+amt || 0); if (amt <= 0) return;
    try { const F = Fantasy.on() && Fantasy.F(); if (F && F.admin) return; } catch (e) {}   // 관리자 모드(무제한 코인)는 빼고
    let e = 0; try { e = (+localStorage.getItem(this.EARN) || 0) + amt; localStorage.setItem(this.EARN, String(e)); } catch (x) {}
    this.ev('gain', src, 1, amt, `자원 획득 · ${label || src} · 🪙 +${amt.toLocaleString()}`);
    this.coins();
  },
  coins() {
    try { if (!Fantasy.on()) return; const F = Fantasy.F(); if (!F || F.admin) return;
      this.rpc('log_coins', { p_dev: Play.dev(), p_coins: Math.max(0, Math.round(F.coins || 0)), p_earned: Math.max(0, +localStorage.getItem(this.EARN) || 0) }); } catch (e) {}
  },
  // 시간대별: Play.tick이 센 초를 지금 시(한국 시간)에 더하고, Play.send 때 오늘 몫을 보낸다
  hourAdd(n) {
    const t = new Date(Date.now() + 9 * 36e5), day = t.toISOString().slice(0, 10), h = t.getUTCHours();
    let s = {}; try { s = JSON.parse(localStorage.getItem(this.HOUR) || '{}') || {}; } catch (e) {}
    if (s.day !== day) s = { day, h: {} };
    s.h[h] = Math.min(3600, (s.h[h] || 0) + n);
    try { localStorage.setItem(this.HOUR, JSON.stringify(s)); } catch (e) {}
  },
  hourSend(leaving) {
    let s = {}; try { s = JSON.parse(localStorage.getItem(this.HOUR) || '{}') || {}; } catch (e) {}
    if (!s.day) return; const now = new Date(Date.now() + 9 * 36e5).getUTCHours();
    Object.entries(s.h || {}).forEach(([h, sec]) => { if (+h >= now - 1 || leaving) this.rpc('log_hour', { p_dev: Play.dev(), p_day: s.day, p_hour: +h, p_sec: sec }, leaving); });
  },
  wire() {
    // 접속 · 나감 (머문 시간 = 실제로 플레이한 초)
    setTimeout(() => this.ev('in', '', 1, 0, '접속'), 4000);   // 로그인 확인을 조금 기다린다
    let out = false;
    addEventListener('pagehide', () => { if (out) return; out = true; this.hourSend(true); this.ev('out', '', 1, this.active, `나감 · 머문 시간 ${Play.fmt(this.active)}`, true); });
    // 시간대: Play.tick이 실제로 센 때만
    if (typeof Play !== 'undefined') {
      const tk = Play.tick; Play.tick = function () { const a = this.get().total; const r = tk.apply(this, arguments); const d = this.get().total - a; if (d > 0) { Act.active += d; Act.hourAdd(d); } return r; };
      const sd = Play.send; Play.send = function (leaving) { const r = sd.apply(this, arguments); Act.hourSend(leaving); Act.coins(); return r; };
    }
    // 커리어 공식 경기: 내 팀 경기만 (직접 관전 = live.js, 그 밖 = 결과만 보기). 시간 = 직접 관전한 경기의 게임 시간(초), 결과만은 0. 판타지는 판타지 보상 때 따로
    if (typeof Season !== 'undefined') { const rs = Season.recordSeries; Season.recordSeries = function (id, series) {
      const had = this.st()[id], r = rs.apply(this, arguments);
      try { const m = Schedule.all.find(x => x.id === id), my = App.state && App.state.teamId;
        if (!had && this.st()[id] && m && my && (m.t1 === my || m.t2 === my) && !this._stale && !Fantasy.on()) {
          const gs = (series.games || []).filter(x => x.result), sec = Act._direct ? gs.reduce((a, x) => a + (+x.result.t || 0), 0) : 0, won = this.winner(m) === my;
          const kind = m.league === 'INTL' ? 'intl' : Act._direct ? 'official' : 'auto';
          Act.ev('match', kind, 1, sec, `${kind === 'intl' ? '국제대회' : '공식 경기'}${Act._direct ? ' · 직접 관전' : ' · 결과만'} · ${won ? '승리' : '패배'}`);
        } } catch (e) {}
      return r; }; }
    // 스크림 (커리어 · 판타지)
    if (typeof Scrim !== 'undefined') { const sf = Scrim.finish; Scrim.finish = function (id, series) {
      const s0 = this.find && this.find(id), had = s0 && s0.result, r = sf.apply(this, arguments);
      try { if (s0 && !had && s0.result) { const gs = (series.games || []).filter(x => x.result), sec = gs.reduce((a, x) => a + (+x.result.t || 0), 0);
        if (!Fantasy.on()) Act.ev('match', 'scrim', 1, sec, `스크림 · ${gs.length}세트`);
        else { const w = gs.filter(x => x.result.win === App.state.teamId).length; Act.ev('fz_match', 'scrim', gs.length, sec, `판타지 스크림 · ${gs.length}세트 · ${w}승 ${gs.length - w}패`); } } } catch (e) {}   // 판타지 스크림은 경기 판 수(승 · 패)에 넣지 않는다
      return r; }; }
    // 팩 개봉 (판타지): 연출(Packs.play)을 시작할 때 한 번
    if (typeof Packs !== 'undefined') { const pl = Packs.play; Packs.play = function (pk, cards) {
      try { if (Fantasy.on() && pk && !pk.mat) { const n = pk.bulkOf || 1, best = Math.max(0, ...(cards || []).map(c => +c.ovr || 0));
        Act.ev('pack', pk.id, n, 0, `팩 개봉 · ${pk.name || pk.id}${n > 1 ? ` ×${n}` : ''}${best ? ` · 최고 OVR ${best}` : ''}`); } } catch (e) {}
      return pl.apply(this, arguments); }; }
    // 온라인 대련: 무대(ol-live)가 열리면 시작, 닫히면 끝 (승리 · 패배 · 기권/끊김)
    let ol = null;
    const opp = () => { try { const R = Online.room, o = Online.slot === 1 ? 2 : 1, s = R && R.seats && R.seats[o]; return (s && s.name) || '상대'; } catch (e) { return '상대'; } };
    new MutationObserver(() => {
      const on = document.body.classList.contains('ol-live');
      if (on && !ol) { ol = { t: Date.now(), vs: opp() }; this.ev('online_start', '', 1, 0, `온라인 경기 시작 · vs ${ol.vs}`); }
      else if (!on && ol) { let res = 'quit', sc = ''; try { const f = Online.M && Online.over && Online.over(), s = Online.score && Online.score(); if (f) res = f === Online.slot ? 'win' : 'loss'; if (s) sc = ` ${s[Online.slot] || 0}:${s[Online.slot === 1 ? 2 : 1] || 0}`; } catch (e) {}
        this.ev('online', res, 1, (Date.now() - ol.t) / 1000, `온라인 경기 끝 · vs ${ol.vs} · ${res === 'win' ? '승리' : res === 'loss' ? '패배' : '기권 · 끊김'}${sc}`); ol = null; }
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  },
};
Act.wire();
