// 계정 세이브: 로그인(디스코드 · 구글)하면 세이브가 그 계정을 따라간다 — 따로 누를 것 없음
//   · 로그인 중에는 계정(서버)에 있는 것이 원본이다. 서버가 저장마다 번호를 붙이고, 이 기기는 마지막으로 맞춘 번호를 기억한다 (시계를 믿지 않는다)
//     서버 번호가 바뀌었으면 받고, 이 기기에서만 더 했으면 올린다. 양쪽 다 더 했으면 어느 쪽을 쓸지 묻는다 (서버가 번호를 안 주면 예전처럼 저장 시각으로)
//   · 이 기기에 있던, 아직 어느 계정에도 묶이지 않은 저장은 처음 로그인한 계정에 묶인다 (다른 계정에 묶인 저장은 올리지 않는다)
//   · 저장할 때마다 조용히 올린다 (같은 칸은 1분에 한 번까지 · 마지막 것만 · 화면을 벗어날 때 남은 것 바로)
//   · 칸: 판타지 1 + 커리어마다 1 (그 커리어의 가장 최근 저장). 서버가 칸이 꽉 차면 가장 오래된 커리어 칸을 비운다
//   서버: lm27.party 워커(worker.js의 cloudSave) → R2 버킷. 관리자 빌드(github.io 숨김 경로)는 'dev', 그 밖은 'live'로 따로 둔다
//   파일: 'G' + gzip(JSON) (CompressionStream이 없는 브라우저는 'L' + LZString 바이트)
const CloudSave = {
  GAP: 60 * 1000, _last: {}, _timer: {}, _pend: {}, _sync: null, _uid: null, state: '',
  ns() { return /github\.io$/.test(location.hostname) && !window.LM_COPY ? 'dev' : /^(localhost|127\.)/.test(location.hostname) ? 'dev' : 'live'; },
  base() { return /(^|\.)lm27\.party$|\.workers\.dev$/.test(location.hostname) ? location.origin + '/api/save' : 'https://lm27.party/api/save'; },
  ok() { return typeof Cloud !== 'undefined' && Cloud.on() && Cloud.member(); },
  uid() { const u = typeof Cloud !== 'undefined' && Cloud.user(); return u && !u.is_anonymous ? u.id : null; },
  slotOf(k) { const p = SaveSystem.parse(k); return !p ? null : p.fz ? 'fz' : 'c-' + p.cid; },
  // 이 저장의 주인 (SaveSystem 요약에 둔다). 없으면 아직 어느 계정에도 안 묶인 저장
  owner(k) { const m = SaveSystem.metas()[k]; return m ? m.uid || null : null; },
  claim(k, uid) { const M = SaveSystem.metas(); if (M[k] && M[k].uid !== uid) { M[k].uid = uid; SaveSystem.metaSave(); } },
  mine(k) { const o = this.owner(k), me = this.uid(); return !!me && (!o || o === me); },
  async token() {
    const sb = await Cloud.sb(); if (!sb) return null;
    const { data } = await sb.auth.getSession(); const s = data && data.session;
    return s && s.user && !s.user.is_anonymous ? s.access_token : null;
  },
  async req(path, opt = {}) {
    const tok = await this.token(); if (!tok) throw new Error('login');
    const r = await fetch(this.base() + path, { ...opt, headers: { ...(opt.headers || {}), Authorization: 'Bearer ' + tok } });
    if (!r.ok) { const e = await r.json().catch(() => ({})); throw Object.assign(new Error(e.error || 'http' + r.status), { cur: e.cur }); }
    return r;
  },
  async pack(d) {
    const j = JSON.stringify(d);
    if (typeof CompressionStream !== 'undefined') return new Blob([new Uint8Array([71]), await new Response(new Blob([j]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()]);
    return new Blob([new Uint8Array([76]), LZString.compressToUint8Array(j)]);
  },
  async unpack(buf) {
    const b = new Uint8Array(buf), body = b.subarray(1);
    if (b[0] === 71) return JSON.parse(await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
    if (b[0] === 76) return JSON.parse(LZString.decompressFromUint8Array(body));
    throw new Error('format');
  },
  // 목록. 서버가 저장 번호를 주면(v 2) 번호로 맞추고, 아니면(예전 서버) 저장 시각으로 맞춘다
  async list() { const j = await (await this.req('?ns=' + this.ns())).json(); this._v = j.v || 1; return j.saves || []; },
  // 칸마다 마지막으로 맞춘 서버 번호: { 계정: { 칸: { rev, at(그때 이 기기 저장의 savedAt), dirty(그 뒤에 새로 저장한 키), try(올리는 중인 savedAt) } } }
  REV: 'lm27.cloudRev',
  revs() { try { return JSON.parse(localStorage.getItem(this.REV) || '{}') || {}; } catch (e) { return {}; } },
  rec(slot, uid = this.uid()) { return (this.revs()[uid] || {})[slot] || null; },
  setRec(slot, v, uid = this.uid()) { if (!uid) return; const R = this.revs(); (R[uid] ||= {}); if (v) R[uid][slot] = { ...R[uid][slot], ...v }; else delete R[uid][slot]; try { localStorage.setItem(this.REV, JSON.stringify(R)); } catch (e) {} },
  // 같은 칸의 올리기 · 지우기는 차례대로 하나씩
  _q: {},
  run(slot, fn) { const p = (this._q[slot] || Promise.resolve()).catch(() => {}).then(fn); this._q[slot] = p; return p; },
  up(k, over) { const slot = this.slotOf(k); return slot ? this.run(slot, () => this._up(k, slot, over)) : Promise.resolve(false); },
  // over: 이 서버 번호 위에 덮어쓴다 (물어보고 고른 경우)
  async _up(k, slot, over) {
    if (!over && Date.now() - (this._conf[slot] || 0) < this.ASK) throw new Error('conflict');   // 아직 고르지 않았다
    if (!this._v) await this.list();
    const d = Store.get(k), me = this.uid(); if (!d || !d.state || !me || !this.mine(k)) return false;
    const meta = { k, label: d.label, date: d.date, savedAt: d.savedAt, team: d.team && d.team.short, fantasy: !!d.fantasy }, body = await this.pack(d);
    const R = this.rec(slot, me), v2 = this._v >= 2, mineTry = R && R.try;
    let base = over || (R && R.rev) || 'none', res = null;
    if (v2 && (this.tombs()[me] || {})[slot] && !over) base = null;   // 지웠는데 아직 서버에 못 전한 칸: 새로 만든 것으로 덮는다
    if (v2) this.setRec(slot, { try: d.savedAt }, me);
    for (let i = 0; ; i++) {
      try {
        res = await (await this.req(`/${this.ns()}/${slot}`, { method: 'PUT', body, headers: { 'Content-Type': 'application/octet-stream', 'X-Save-Meta': encodeURIComponent(JSON.stringify(meta)), ...(v2 && base ? { 'X-Save-Base': base } : {}) } })).json();
        break;
      } catch (e) {
        if (e.message !== 'conflict' || i > 1) throw e;
        const c = e.cur, at = (c && c.meta && c.meta.savedAt) || '';
        if (!c) base = 'none';                                              // 다른 기기에서 지운 칸: 새로 올린다
        else if (at && (at === d.savedAt || at === mineTry)) base = c.rev;   // 내가 올렸는데 답을 못 받은 것
        else if ((!R || !R.rev) && this.owner(k) === me && (d.savedAt || '') > at) base = c.rev;   // 번호가 생기기 전부터 이 계정 것이던 저장: 예전 방식대로 최근 것
        else { this.ask(slot, k, c); throw e; }
      }
    }
    this.claim(k, me); this._last[slot] = Date.now(); delete this._conf[slot];
    if (v2 && res && res.rev) { const m = SaveSystem.metas()[k]; this.setRec(slot, { rev: res.rev, at: d.savedAt, try: null, ...(m && m.savedAt === d.savedAt ? { dirty: null } : {}) }, me); }
    const t = this.tombs(); if (t[me] && t[me][slot]) { delete t[me][slot]; this.setTombs(t); }   // 같은 칸에 새로 올렸으면 지울 표시도 없앤다
    return true;
  },
  // 계정 칸을 받아 원래 키 그대로 이 기기에 넣는다
  async down(s) {
    const me = this.uid(), r = await this.req(`/${this.ns()}/${s.slot}`), rev = r.headers.get('X-Save-Rev') || s.rev, d = await this.unpack(await r.arrayBuffer());
    if (!d || !d.state || !me || me !== this.uid()) return null;
    const want = s.meta && s.meta.k, k = want && this.slotOf(want) === s.slot ? want : s.slot === 'fz' ? SaveSystem.FZ : SaveSystem.ckey(SaveSystem.cid(d.state), 'main');
    // 이 기기의 다른 칸(자동 저장 등)이 시계상 더 늦으면 '이어하기'가 그쪽을 고른다 → 받은 것을 가장 최근으로
    const c = s.slot !== 'fz' && SaveSystem.careers().find(x => 'c-' + x.cid === s.slot), top = c && c.last && c.last.k !== k ? c.last.d.savedAt || '' : '';
    if (top && top >= (d.savedAt || '')) d.savedAt = new Date(Date.parse(top) + 1).toISOString();
    if (!SaveSystem.put(k, d, true)) return null;
    this.claim(k, me); if (rev) this.setRec(s.slot, { rev, at: d.savedAt, dirty: null, try: null }, me);
    return k;
  },
  // 다른 기기에서 먼저 저장했다: 어느 쪽을 쓸지 묻는다. 고르기 전에는 어느 쪽도 지우지 않는다 (닫으면 10분 뒤 다시)
  ASK: 10 * 60 * 1000, _conf: {},
  ask(slot, k, c) {
    if (Date.now() - (this._conf[slot] || 0) < this.ASK) return; this._conf[slot] = Date.now();
    const x = SaveSystem.metas()[k] || {}, m = c.meta || {}, tm = t => { const d = new Date(t || NaN); return isNaN(+d) ? '-' : `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const row = (n, v) => `<p><b>${n}</b><br>게임 날짜 ${UI.esc(v.date || '-')} · 저장 ${tm(v.savedAt)}</p>`;
    UI.modal({
      title: '다른 기기에서 한 저장이 있습니다',
      body: `<p>${UI.esc(m.label || x.label || '')}</p>${row('이 기기', x)}${row('계정 (다른 기기)', m)}<p>고르지 않은 쪽은 사라집니다.</p>`,
      actions: [
        { label: '이 기기 것 쓰기', onClick: () => { delete this._conf[slot]; this.up(k, c.rev).then(() => UI.toast('이 기기 저장을 계정에 올렸습니다')).catch(e => { if (e.message !== 'conflict') { UI.toast('올리지 못했습니다. 잠시 뒤 다시 시도합니다'); this.queue(k); } }); } },
        { label: '계정 것 쓰기', primary: true, onClick: () => { this.take(slot, c); } },
      ],
    });
  },
  // 계정 것을 받아 바꾼다. 하고 있던 판이면 그 저장으로 다시 들어간다
  async take(slot, c) {
    clearTimeout(this._timer[slot]); delete this._pend[slot];
    try {
      const k = await this.down({ ...c, slot }); if (!k) throw new Error('put');
      delete this._conf[slot];
      if (this.live() === slot) { const s = Store.get(k); App.careerActive = false; SaveSystem.restart({ state: s.state }); return; }   // careerActive를 먼저 꺼야 나가면서 옛 진행을 다시 저장하지 않는다
      this.title(); UI.toast('계정의 저장을 불러왔습니다');
    } catch (e) { delete this._conf[slot]; console.warn('[cloudsave] 받기', slot, e.message); UI.toast('불러오지 못했습니다. 잠시 뒤 다시 시도합니다'); }
  },
  live() { return App.careerActive ? (App.state.fantasy ? 'fz' : 'c-' + SaveSystem.cid()) : null; },
  title() { if (!App.careerActive && App.current && App.current.id === 'screen-title' && Screens.title && Screens.title.enter) Screens.title.enter(); },
  // 이 기기의 저장: 커리어마다 가장 최근 것 + 판타지
  local() {
    const out = SaveSystem.careers().map(c => ({ k: c.last.k, slot: 'c-' + c.cid, d: c.last.d }));
    const f = SaveSystem.fantasy(); if (f) out.unshift({ k: SaveSystem.FZ, slot: 'fz', d: f });
    return out;
  },
  // 마지막으로 맞춘 뒤 이 기기에서 더 진행했나
  dirty(R, x) { return !!(R.dirty && SaveSystem.has(R.dirty)) || (x.d.savedAt || '') > (R.at || ''); },
  // 계정 ↔ 이 기기 맞추기
  sync() {
    if (this._sync) return this._sync;
    this._sync = (async () => {
      if (!this.ok()) return;
      const me = this.uid(), live = this.live();   // 지금 하고 있는 판은 받지 않는다 (덮어쓰면 진행이 사라진다)
      this.state = 'sync';
      const tb = this.tombs()[me] || {};
      for (const s of Object.keys(tb)) { try { await this.req(`/${this.ns()}/${s}`, { method: 'DELETE' }); const u = this.tombs(); delete u[me][s]; this.setTombs(u); } catch (e) {} }
      let C; try { C = (await this.list()).filter(s => !(this.tombs()[me] || {})[s.slot]); } catch (e) { this.state = 'err'; console.warn('[cloudsave] 목록', e.message); return; }
      // 이 기기의 안 묶인 판타지(비로그인으로 한 것)는 계정에 판타지가 있으면 덮어쓰지 않고 보관해 둔다 (로그아웃하면 다시 나온다)
      if (live !== 'fz' && C.some(s => s.slot === 'fz') && SaveSystem.has(SaveSystem.FZ) && !this.owner(SaveSystem.FZ)) SaveSystem.stash('_');
      const L = this.local(), byL = Object.fromEntries(L.map(x => [x.slot, x])); let got = 0, put = 0;
      for (const s of C) {
        const x = byL[s.slot], cAt = (s.meta && s.meta.savedAt) || '';
        const R = this._v >= 2 ? this.rec(s.slot, me) : null;
        if (R && R.rev) {   // 서버본이 원본: 번호가 그대로면 둘 것이 없고, 바뀌었으면 받는다. 이 기기에도 안 올린 진행이 있으면 묻는다
          if (R.rev === s.rev || (x && !this.mine(x.k))) continue;
          if (cAt && cAt === R.try) { this.setRec(s.slot, { rev: s.rev, at: cAt, try: null }, me); continue; }
          if (x && (s.slot === live || this.dirty(R, x))) { this.ask(s.slot, R.dirty || x.k, s); continue; }
          if (s.slot === live) continue;
          try { if (await this.down(s)) got++; } catch (e) { console.warn('[cloudsave] 받기', s.slot, e.message); }
          continue;
        }
        if (s.rev && x && (x.d.savedAt || '') === cAt && this.mine(x.k)) this.setRec(s.slot, { rev: s.rev, at: cAt, dirty: null }, me);
        if (s.slot === live) continue;
        if (x && (x.d.savedAt || '') === cAt) { if (this.mine(x.k)) this.claim(x.k, me); continue; }
        if (x && !(cAt > (x.d.savedAt || '') && this.mine(x.k))) continue;   // 이 기기가 더 최근이거나 다른 계정의 저장
        try { if (await this.down(s)) got++; } catch (e) { console.warn('[cloudsave] 받기', s.slot, e.message); }
      }
      const cs = Object.fromEntries(C.map(s => [s.slot, s]));
      for (const x of L) {
        if (!this.mine(x.k)) continue;
        const c = cs[x.slot], cAt = (c && c.meta && c.meta.savedAt) || '';
        const R = this._v >= 2 ? this.rec(x.slot, me) : null;
        if (R && R.rev) { if (this.dirty(R, x) && (!c || c.rev === R.rev)) { try { if (await this.up(R.dirty || x.k)) put++; } catch (e) { console.warn('[cloudsave] 올리기', x.slot, e.message); } } continue; }
        if (!c && this.owner(x.k)) continue;   // 계정에 올렸던 것이 계정에 없으면 다른 기기에서 지운 것 — 되살리지 않는다 (이 기기 것은 그대로 둔다)
        if (!c || (x.d.savedAt || '') > cAt) { try { if (await this.up(x.k)) put++; } catch (e) { console.warn('[cloudsave] 올리기', x.slot, e.message); } }
      }
      this.state = 'ok'; this._uid = me;
      if (got) this.title();
      if (got || put) console.info(`[cloudsave] 계정과 맞춤: 받음 ${got} · 올림 ${put}`);
      if (got) UI.toast(`계정에 있던 저장 ${got}개를 불러왔습니다`, 3000);
    })().finally(() => { this._sync = null; });
    return this._sync;
  },
  // 이 기기에서 지운 저장은 계정에서도 지운다 (연결이 안 되면 기억해 두었다가 다음에 맞출 때)
  TOMB: 'lm27.cloudDel',
  tombs() { try { return JSON.parse(localStorage.getItem(this.TOMB) || '{}') || {}; } catch (e) { return {}; } },
  setTombs(t) { try { localStorage.setItem(this.TOMB, JSON.stringify(t)); } catch (e) {} },
  forget(slot) {
    const me = this.uid(); if (!me) return; const t = this.tombs(); (t[me] ||= {})[slot] = 1; this.setTombs(t);
    clearTimeout(this._timer[slot]); delete this._pend[slot]; delete this._conf[slot]; this.setRec(slot, null, me);
    this.run(slot, () => this.req(`/${this.ns()}/${slot}`, { method: 'DELETE' })).then(() => { const u = this.tombs(); if (u[me]) { delete u[me][slot]; this.setTombs(u); } }).catch(() => {});
  },
  // SaveSystem.put 뒤에 불린다
  queue(k) {
    const slot = this.slotOf(k); if (!slot) return;
    const o = this.owner(k); if (o && this.rec(slot, o)) this.setRec(slot, { dirty: k }, o);   // 연결이 안 돼 못 올려도 '더 진행했다'는 표시는 남긴다
    if (!this.ok() || !this.mine(k)) return;
    this._pend[slot] = k; clearTimeout(this._timer[slot]);
    this._timer[slot] = setTimeout(() => this.flush(slot), Math.max(3000, (this._last[slot] || 0) + this.GAP - Date.now()));
  },
  flush(only) {
    Object.keys(this._pend).filter(s => !only || s === only).forEach(s => {
      const k = this._pend[s]; delete this._pend[s]; clearTimeout(this._timer[s]);
      this.up(k).catch(e => { console.warn('[cloudsave] 올리기', e.message); if (e.message !== 'login') { this._pend[s] ||= k; this._timer[s] = setTimeout(() => this.flush(s), e.message === 'conflict' ? this.ASK : 30000); } });
    });
  },
};
// 로그인 상태가 바뀌면(로그인 · 게임을 열 때 세션 복구) 계정과 맞춘다
if (typeof Cloud !== 'undefined' && Cloud.sub) Cloud.sub(() => { const me = CloudSave.uid(); if (me && me !== CloudSave._uid) setTimeout(() => CloudSave.sync(), 300); if (!me) CloudSave._uid = null; });
// 계정이 바뀌면(로그아웃 · 다른 계정) 그 계정의 저장만 보이게: 게임 중이면 지금 진행을 저장하고 처음 화면으로, 처음 화면이면 목록을 다시 그린다
if (typeof Cloud !== 'undefined' && Cloud.sub) { let was = SaveSystem.acct(); Cloud.sub(() => {
  const now = SaveSystem.acct(); if (now === was) return; was = now;
  if (App.careerActive) {
    try { SaveSystem.fz() ? SaveSystem.commit() : SaveSystem.save('auto'); CloudSave.flush(); } catch (e) { console.warn('[save] 계정 변경', e); }
    try { sessionStorage.removeItem(SaveSystem.TAB); } catch (e) {}
    UI.toast('계정이 바뀌어 처음 화면으로 돌아갑니다 — 저장은 그 계정에 남아 있습니다', 3000); setTimeout(() => location.reload(), 1500); return;
  }
  SaveSystem.fzSwap();
  if (App.current && App.current.id === 'screen-title' && Screens.title && Screens.title.enter) Screens.title.enter();
}); }
// 화면을 벗어날 때 남은 것 바로 올리기
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') return CloudSave.flush();
  // 다시 돌아왔을 때: 그 사이 다른 기기에서 저장했는지 본다 (1분에 한 번까지)
  if (CloudSave._uid && Date.now() - (CloudSave._seen || 0) > 60000) { CloudSave._seen = Date.now(); CloudSave.sync(); }
});
