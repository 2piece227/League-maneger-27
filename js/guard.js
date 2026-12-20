// 조작 방지 (2.0.4) — 서버 확인(supabase/migrations/20261220000000_anticheat.sql)과 함께 쓴다
//   브라우저에 저장되는 게임은 완전히 막을 수 없다. 여기서는 흔한 조작을 찾아내 서버에 알리고, 남과 겨루는 랭킹에서 빼게 한다
//   1) 판타지 코인 · 대련 승패: 게임 코드(경기 보상 · 판매 · 일일보상 · 팩 구매 등)로만 바뀐다. 개발자 도구 콘솔 같은 게임 밖에서 바꾸려 하면
//      값이 바뀌지 않고 기록만 남는다 (값을 바꾼 호출 위치로 판단)
//   2) 세이브 봉인: 저장할 때 코인 · 카드 · 대련 기록으로 확인값을 붙이고, 불러올 때 맞춰 본다 (저장 파일 · 브라우저 저장소를 직접 고치면 어긋난다)
//   3) 카드 검사: 번호가 겹치거나 범위를 벗어난 카드 (서버에 기록만, 랭킹은 그대로)
//   찾아내면: 세이브에 표시(F._tp)를 남기고 서버에 한 번 알린다(report_flag). 랭킹에서 자동으로 빼지는 않는다 — 관리자가 관리 탭에서 보고 정한다
//   관리자 이름(무제한 코인) 판타지는 검사하지 않는다. 게임 화면 · 기능은 그대로 (조작이 없으면 아무 일도 일어나지 않는다)
const Guard = {
  SALT: 'lm27·seal·2.0.4',
  OWN: /\/js\/[\w./-]+\.js/,   // 게임 스크립트에서 온 호출인지 (콘솔 · 북마클릿 · 확장 프로그램은 이 주소가 없다)
  sent: {},
  fromGame() { const s = String(new Error().stack || ''); return s.split('\n').filter(l => !/guard\.js/.test(l)).some(l => this.OWN.test(l)); },
  F() { const F = App.state && App.state.fantasy; return F && typeof F === 'object' ? F : null; },
  // 조작 흔적 남기기 · 알리기 (같은 종류는 한 번)
  hit(F, kind, detail) {
    if (!F || F.admin) return;
    if (!F._tp && kind !== 'bad_card') F._tp = kind;   // 이상한 카드는 서버에 기록만 (랭킹은 그대로)
    if (this.sent[kind]) return; this.sent[kind] = 1;
    try {
      if (typeof Cloud === 'undefined' || !Cloud.on()) return;
      fetch(`${Cloud.URL}/rest/v1/rpc/report_flag`, { method: 'POST', headers: { apikey: Cloud.KEY, 'Content-Type': 'application/json', ...(typeof Play !== 'undefined' && Play.auth ? Play.auth() : {}) },
        body: JSON.stringify({ p_dev: typeof Play !== 'undefined' && Play.dev ? Play.dev() : null, p_kind: kind, p_detail: detail || {} }) }).catch(() => {});
    } catch (e) {}
  },
  // 값 지키기: 게임 코드가 바꾸는 것만 받아들인다
  watch(o, key, F, kind) {
    const d = Object.getOwnPropertyDescriptor(o, key); if (d && (d.get || !d.configurable)) return;
    let v = d ? d.value : undefined; const self = this;
    Object.defineProperty(o, key, { configurable: true, enumerable: true,
      get() { return v; },
      set(x) {
        if (x !== v && !self.fromGame()) { self.hit(F, kind, { key, from: typeof v === 'number' ? v : null, to: typeof x === 'number' ? x : null }); return; }   // 게임 밖에서 바꾸려 하면 받아들이지 않는다 (값은 그대로)
        v = x; if (key === 'duel' && x && typeof x === 'object') self.watchDuel(x, F);
      } });
  },
  watchDuel(D, F) { if (!D || typeof D !== 'object') return; this.watch(D, 'w', F, 'tamper_duel'); this.watch(D, 'l', F, 'tamper_duel'); },
  // 봉인값: 코인 · 대련 · 카드 번호 · 카드(번호 · id · OVR · 강화 단계) · 조작 표시
  seal(F) {
    const C = (F.cards || []).map(c => `${c.uid}:${c.id}:${c.ovr}:${c.lv || 0}`).join(',');
    return LMHash(`${this.SALT}|${Math.round(F.coins || 0)}|${(F.duel || {}).w || 0}-${(F.duel || {}).l || 0}|${F.n || 0}|${F._tp || ''}|${C}`).slice(0, 24);
  },
  // 카드 검사: 번호 중복 · 카드 번호 카운터보다 큰 번호 · 강화 단계 범위
  cards(F) {
    const seen = new Set(), max = (typeof Fantasy !== 'undefined' && Fantasy.UP ? Fantasy.UP.length - 1 : 10), bad = [];
    for (const c of F.cards || []) {
      if (!c || seen.has(c.uid) || !(c.uid > 0) || c.uid > (F.n || 0) || (c.lv || 0) < 0 || (c.lv || 0) > max || !(c.ovr >= 0 && c.ovr <= 130)) bad.push(c && c.uid);
      seen.add(c && c.uid);
    }
    if (bad.length) this.hit(F, 'bad_card', { n: bad.length, uid: bad.slice(0, 10) });
  },
  // 처음 보는 판타지 저장: 봉인 확인 → 카드 검사 → 지키기
  seen: typeof WeakSet !== 'undefined' ? new WeakSet() : new Set(),
  arm() {
    const F = this.F(); if (!F || this.seen.has(F)) return; this.seen.add(F);
    if (F.admin) return;
    try {
      if (F._sg && F._sg !== this.seal(F)) this.hit(F, 'tamper_save', { n: (F.cards || []).length });
      this.cards(F);
      this.watch(F, 'coins', F, 'tamper_coins');
      this.watch(F, 'duel', F, 'tamper_duel'); this.watchDuel(F.duel, F);
    } catch (e) { console.warn('[guard]', e); }
  },
};

(() => {
  if (typeof LMHash !== 'function') return;
  // 판타지 저장을 쓰는 곳마다 먼저 지키기를 건다 (불러오기 · 새 판타지 · 새로고침 복귀 모두 Fantasy.F를 거친다)
  if (typeof Fantasy !== 'undefined' && Fantasy.F) { const F0 = Fantasy.F; Fantasy.F = function (...a) { const r = F0.apply(this, a); try { Guard.arm(); } catch (e) {} return r; }; }
  setInterval(() => { try { Guard.arm(); } catch (e) {} }, 3000);   // Fantasy.F를 거치지 않고 바뀐 경우
  // 저장할 때 봉인값을 새로 붙인다
  if (typeof SaveSystem !== 'undefined') { const s0 = SaveSystem.snapshot; SaveSystem.snapshot = function (...a) { const F = Guard.F(); if (F && !F.admin) { try { Guard.arm(); F._sg = Guard.seal(F); } catch (e) {} } return s0.apply(this, a); }; }
  // 랭킹에 올릴 때 조작 표시를 함께 보낸다 → 서버는 의심 기록만 남긴다 (자동으로 숨기지 않음)
  if (typeof Ranking !== 'undefined' && Ranking.mine) { const m0 = Ranking.mine; Ranking.mine = function (...a) { const out = m0.apply(this, a), F = Guard.F(); if (F && F._tp) out.forEach(r => { if (/^fz_/.test(r.board)) r.detail = { ...r.detail, tp: F._tp }; }); return out; }; }
})();
