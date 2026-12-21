// 계정 세이브: 로그인(디스코드 · 구글)하면 세이브가 그 계정을 따라간다 — 따로 누를 것 없음
//   · 로그인하면(또는 로그인한 채로 게임을 열면) 계정과 이 기기를 맞춘다: 계정 쪽이 더 최근이면 받고, 이 기기가 더 최근이면 올린다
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
    if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || 'http' + r.status); }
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
  async list() { return (await (await this.req('?ns=' + this.ns())).json()).saves || []; },
  async up(k) {
    const d = Store.get(k), slot = this.slotOf(k), me = this.uid(); if (!d || !d.state || !slot || !me || !this.mine(k)) return false;
    const meta = { k, label: d.label, date: d.date, savedAt: d.savedAt, team: d.team && d.team.short, fantasy: !!d.fantasy };
    await this.req(`/${this.ns()}/${slot}`, { method: 'PUT', body: await this.pack(d), headers: { 'Content-Type': 'application/octet-stream', 'X-Save-Meta': encodeURIComponent(JSON.stringify(meta)) } });
    this.claim(k, me); this._last[slot] = Date.now();
    const t = this.tombs(); if (t[me] && t[me][slot]) { delete t[me][slot]; this.setTombs(t); }   // 같은 칸에 새로 올렸으면 지울 표시도 없앤다
    return true;
  },
  // 계정 칸을 받아 원래 키 그대로 이 기기에 넣는다
  async down(s) {
    const d = await this.unpack(await (await this.req(`/${this.ns()}/${s.slot}`)).arrayBuffer());
    if (!d || !d.state) return null;
    const want = s.meta && s.meta.k, k = want && this.slotOf(want) === s.slot ? want : s.slot === 'fz' ? SaveSystem.FZ : SaveSystem.ckey(SaveSystem.cid(d.state), 'main');
    if (!SaveSystem.put(k, d, true)) return null;
    this.claim(k, this.uid()); return k;
  },
  // 이 기기의 저장: 커리어마다 가장 최근 것 + 판타지
  local() {
    const out = SaveSystem.careers().map(c => ({ k: c.last.k, slot: 'c-' + c.cid, d: c.last.d }));
    const f = SaveSystem.fantasy(); if (f) out.unshift({ k: SaveSystem.FZ, slot: 'fz', d: f });
    return out;
  },
  // 계정 ↔ 이 기기 맞추기
  sync() {
    if (this._sync) return this._sync;
    this._sync = (async () => {
      if (!this.ok()) return;
      const me = this.uid(), live = App.careerActive ? (App.state.fantasy ? 'fz' : 'c-' + SaveSystem.cid()) : null;   // 지금 하고 있는 판은 받지 않는다 (덮어쓰면 진행이 사라진다)
      this.state = 'sync';
      const tb = this.tombs()[me] || {};
      for (const s of Object.keys(tb)) { try { await this.req(`/${this.ns()}/${s}`, { method: 'DELETE' }); const u = this.tombs(); delete u[me][s]; this.setTombs(u); } catch (e) {} }
      let C; try { C = (await this.list()).filter(s => !(this.tombs()[me] || {})[s.slot]); } catch (e) { this.state = 'err'; console.warn('[cloudsave] 목록', e.message); return; }
      // 이 기기의 안 묶인 판타지(비로그인으로 한 것)는 계정에 판타지가 있으면 덮어쓰지 않고 보관해 둔다 (로그아웃하면 다시 나온다)
      if (live !== 'fz' && C.some(s => s.slot === 'fz') && SaveSystem.has(SaveSystem.FZ) && !this.owner(SaveSystem.FZ)) SaveSystem.stash('_');
      const L = this.local(), byL = Object.fromEntries(L.map(x => [x.slot, x])); let got = 0, put = 0;
      for (const s of C) {
        const x = byL[s.slot], cAt = (s.meta && s.meta.savedAt) || '';
        if (s.slot === live) continue;
        if (x && (x.d.savedAt || '') === cAt) { if (this.mine(x.k)) this.claim(x.k, me); continue; }
        if (x && !(cAt > (x.d.savedAt || '') && this.mine(x.k))) continue;   // 이 기기가 더 최근이거나 다른 계정의 저장
        try { if (await this.down(s)) got++; } catch (e) { console.warn('[cloudsave] 받기', s.slot, e.message); }
      }
      const cs = Object.fromEntries(C.map(s => [s.slot, s]));
      for (const x of L) {
        if (!this.mine(x.k)) continue;
        const c = cs[x.slot], cAt = (c && c.meta && c.meta.savedAt) || '';
        if (!c && this.owner(x.k)) continue;   // 계정에 올렸던 것이 계정에 없으면 다른 기기에서 지운 것 — 되살리지 않는다 (이 기기 것은 그대로 둔다)
        if (!c || (x.d.savedAt || '') > cAt) { try { if (await this.up(x.k)) put++; } catch (e) { console.warn('[cloudsave] 올리기', x.slot, e.message); } }
      }
      this.state = 'ok'; this._uid = me;
      if (got && !App.careerActive && App.current && App.current.id === 'screen-title' && Screens.title && Screens.title.enter) Screens.title.enter();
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
    clearTimeout(this._timer[slot]); delete this._pend[slot];
    this.req(`/${this.ns()}/${slot}`, { method: 'DELETE' }).then(() => { const u = this.tombs(); if (u[me]) { delete u[me][slot]; this.setTombs(u); } }).catch(() => {});
  },
  // SaveSystem.put 뒤에 불린다
  queue(k) {
    if (k === 'lm27.resume' || !this.ok() || !this.mine(k)) return;
    const slot = this.slotOf(k); if (!slot) return;
    this._pend[slot] = k; clearTimeout(this._timer[slot]);
    this._timer[slot] = setTimeout(() => this.flush(slot), Math.max(3000, (this._last[slot] || 0) + this.GAP - Date.now()));
  },
  flush(only) {
    Object.keys(this._pend).filter(s => !only || s === only).forEach(s => {
      const k = this._pend[s]; delete this._pend[s]; clearTimeout(this._timer[s]);
      this.up(k).catch(e => { console.warn('[cloudsave] 올리기', e.message); if (e.message !== 'login') { this._pend[s] ||= k; this._timer[s] = setTimeout(() => this.flush(s), 30000); } });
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
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') CloudSave.flush(); });
