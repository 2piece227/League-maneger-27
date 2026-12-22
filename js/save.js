// 저장: 커리어별 저장 칸 · 판타지 1칸 (아래 SaveSystem). 설정은 따로 저장.
const Store = {
  // 세이브 슬롯은 압축해서 둔다 (localStorage는 사이트당 약 5MB: 슬롯 3개 + 자동 저장이 시즌이 길어지면 넘칠 수 있었다)
  LZ: 'LZ1:',
  get(k) { try { let s = this.big(k) && BigStore.ok ? BigStore.cache[k] ?? null : localStorage.getItem(k); if (s && s.startsWith(this.LZ)) s = LZString.decompressFromUTF16(s.slice(this.LZ.length)); return JSON.parse(s); } catch { return null; } },
  // 큰 키(세이브 슬롯 · 자동 저장 · 새로고침 대비 사본)는 압축한다. 공간이 모자라면 새로고침 대비 사본을 먼저 비우고 한 번 더 시도
  //   (예전에는 새로고침 대비 사본만 압축하지 않아, 몇 시즌이 지나면 그 사본 하나가 공간을 다 차지해 저장이 실패했다 — 베타 제보)
  big(k) { return k.startsWith('lm27.save.') || k === 'lm27.resume'; },
  set(k, v, pre) {   // pre: 미리 압축한 문자열 (같은 내용을 두 칸에 저장할 때 압축을 한 번만)
    if (this.big(k) && BigStore.ok && !pre && this.lzw()) {
      // 압축은 백그라운드 워커에서 (하루 진행마다 화면이 0.1~0.5초 멈추던 원인). 우선 압축 안 한 사본을 바로 넣어 두고, 압축이 끝나면 덮어씀
      const raw = JSON.stringify(v), id = (this._seq[k] = (this._seq[k] || 0) + 1);
      BigStore.cache[k] = raw; BigStore.put(k, raw);
      this._w.postMessage({ k, id, s: raw });
      return true;
    }
    let s;
    if (pre && this.big(k)) s = pre; else try { s = JSON.stringify(v); if (this.big(k) && typeof LZString !== 'undefined') s = this.LZ + LZString.compressToUTF16(s); } catch (e) { console.warn('[save] 저장 실패', e); return false; }
    if (this.big(k) && BigStore.ok) { BigStore.cache[k] = s; BigStore.put(k, s).then(ok => { if (!ok && k !== 'lm27.resume' && typeof UI !== 'undefined' && UI.toast) UI.toast('저장하지 못했습니다. 기기 저장 공간을 확인해 주세요.', 5000); }); return true; }
    for (let i = 0; i < 2; i++) {
      try { localStorage.setItem(k, s); return true; }
      catch (e) { if (i === 0 && k !== 'lm27.resume' && localStorage.getItem('lm27.resume') != null) { this.del('lm27.resume'); continue; } console.warn('[save] 저장 실패', e); }
    }
    if (typeof UI !== 'undefined' && UI.toast && k !== 'lm27.resume') UI.toast('저장 공간이 부족해 저장하지 못했습니다. 안 쓰는 슬롯을 지워 주세요.', 5000);
    return false;
  },
  _w: null, _seq: {}, _wf: false,
  lzw() {
    if (this._w) return true; if (this._wf || typeof Worker === 'undefined') return false;
    try {
      const url = new URL('js/vendor/lz-string.min.js', location.href).href;
      const src = `importScripts(${JSON.stringify(url)});onmessage=e=>{const d=e.data;postMessage({k:d.k,id:d.id,s:'LZ1:'+LZString.compressToUTF16(d.s)});};`;
      this._w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      this._w.onmessage = e => { const { k, id, s } = e.data; if (this._seq[k] !== id || !(k in BigStore.cache)) return; BigStore.cache[k] = s; BigStore.put(k, s).then(ok => { if (!ok && k !== 'lm27.resume' && typeof UI !== 'undefined' && UI.toast) UI.toast('저장하지 못했습니다. 기기 저장 공간을 확인해 주세요.', 5000); }); };
      this._w.onerror = () => { this._wf = true; this._w = null; };
      return true;
    } catch (e) { this._wf = true; return false; }
  },
  pack(v) { const s = JSON.stringify(v); return typeof LZString !== 'undefined' ? this.LZ + LZString.compressToUTF16(s) : s; },
  unpack(s) { if (s && s.startsWith(this.LZ)) s = LZString.decompressFromUTF16(s.slice(this.LZ.length)); return JSON.parse(s); },
  del(k) { if (this.big(k) && BigStore.ok) { delete BigStore.cache[k]; BigStore.del(k); } try { localStorage.removeItem(k); } catch {} },
  ageOn(birth, date) {
    const b = new Date(birth), d = new Date(date);
    return d.getFullYear() - b.getFullYear() - (d < new Date(d.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
  },
  addDays(ymd, n) {
    const [y, m, d] = ymd.split('-').map(Number);
    const t = new Date(y, m - 1, d + n);
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  },
};

const Settings = {
  KEY: 'lm27.settings',
  defaults: {
    skipIntro: false,
    simSpeed: 'normal',
    volume: 70,
    autosave: true,       // 하루가 지날 때마다 자동 저장
  },
  load() { return { ...this.defaults, ...(Store.get(this.KEY) || {}) }; },
  save(settings) { Store.set(this.KEY, settings); },
};

// 큰 저장본(세이브 슬롯 · 자동 저장 · 새로고침 대비 사본)은 IndexedDB에 둔다. localStorage는 사이트당 약 5MB라 시즌이 쌓이면 저장이 실패했다 (모바일은 더 작다 — 베타 제보)
//   시작할 때 전부 메모리로 읽어 두고(읽기는 바로), 쓰기는 메모리에 바로 + IndexedDB에 비동기로. localStorage에 있던 저장본은 처음 한 번 옮기고 지운다
//   IndexedDB를 쓸 수 없는 브라우저(일부 사생활 보호 모드)에서는 예전처럼 localStorage
const BigStore = {
  db: null, cache: {}, ok: false,
  req(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async init() {
    try {
      if (typeof indexedDB === 'undefined') return;
      const op = indexedDB.open('lm27', 1); op.onupgradeneeded = () => op.result.createObjectStore('kv');
      this.db = await this.req(op);
      const st = this.db.transaction('kv').objectStore('kv'), keys = await this.req(st.getAllKeys()), vals = await this.req(st.getAll());
      keys.forEach((k, i) => { this.cache[k] = vals[i]; });
      this.ok = true;
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i); if (!k || !Store.big(k)) continue;
        const v = localStorage.getItem(k);
        if (!(k in this.cache)) { if (!(await this.put(k, v))) continue; this.cache[k] = v; }
        localStorage.removeItem(k);
      }
    } catch (e) { console.warn('[save] IndexedDB를 쓸 수 없어 localStorage에 저장합니다', e); this.ok = false; }
  },
  put(k, v) { return new Promise(res => { try { const tx = this.db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(true); tx.onerror = tx.onabort = () => { console.warn('[save] IndexedDB 저장 실패', tx.error); res(false); }; } catch (e) { console.warn(e); res(false); } }); },
  del(k) { try { const tx = this.db.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(k); } catch (e) {} },
};

// 저장 구조 (0.6): 커리어마다 저장 칸이 따로 — lm27.save.c.<커리어 id>.<칸>
//   칸: main(직접 저장) · auto(자동 저장) · p1~p3(따로 남긴 시점) · s1~s3(예전 슬롯에서 옮겨 온 것)
//   예전에는 모든 커리어가 슬롯 1~3 + 자동 저장 1칸을 같이 써서, 커리어를 여러 개 하면 자동 저장이 서로 덮어썼다
//   판타지: 저장 1칸(lm27.save.fz), 진행할 때마다 바로 저장 — 팩 · 강화 결과를 불러오기로 되돌릴 수 없게 (무한 리세마라 방지)
const SaveSystem = {
  PRE: 'lm27.save.', FZ: 'lm27.save.fz', META: 'lm27.saveMeta', EXTRA: ['p1', 'p2', 'p3'],
  VERSION: 1,
  TAG: { main: '저장', auto: '자동 저장', p1: '저장 시점 1', p2: '저장 시점 2', p3: '저장 시점 3', s1: '예전 슬롯 1', s2: '예전 슬롯 2', s3: '예전 슬롯 3' },
  fz() { return typeof Fantasy !== 'undefined' && Fantasy.on(); },
  cid(st = App.state) { return st && (st.cid ||= String(st.seed || Date.now().toString(36)).replace(/[^\w-]/g, '')); },
  ckey(cid, tag) { return `${this.PRE}c.${cid}.${tag}`; },
  parse(k) { const m = /^lm27\.save\.c\.([\w-]+)\.(\w+)$/.exec(k); return m ? { cid: m[1], tag: m[2] } : k === this.FZ ? { fz: 1 } : null; },
  // 저장 키 목록 (IndexedDB + localStorage)
  keys() {
    const s = new Set(); if (BigStore.ok) Object.keys(BigStore.cache).forEach(k => k.startsWith(this.PRE) && s.add(k));
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(this.PRE)) s.add(k); } } catch (e) {}
    return [...s];
  },
  has(k) { return BigStore.ok ? k in BigStore.cache || localStorage.getItem(k) != null : localStorage.getItem(k) != null; },
  // 목록 화면용 요약 (큰 저장을 매번 풀지 않게 따로 둔다)
  metas() { if (!this._meta) { try { this._meta = JSON.parse(localStorage.getItem(this.META)) || {}; } catch (e) { this._meta = {}; } } return this._meta; },
  metaSave() { try { localStorage.setItem(this.META, JSON.stringify(this._meta || {})); } catch (e) {} },
  sum(d) { return d ? { label: d.label, date: d.date, savedAt: d.savedAt, team: d.team, fantasy: !!d.fantasy } : null; },
  meta(k) { const M = this.metas(); if (!M[k] && this.has(k)) { M[k] = this.sum(Store.get(k)); this.metaSave(); } return M[k] || null; },
  put(k, d, quiet, pre) { if (!Store.set(k, d, pre)) return false; const u = (this.metas()[k] || {}).uid; this.metas()[k] = { ...this.sum(d), ...(u ? { uid: u } : {}) }; this.metaSave(); if (!quiet && typeof CloudSave !== 'undefined') CloudSave.queue(k); return true; },   // uid: 묶인 계정 · 로그인했으면 계정에도 올린다 (js/cloudsave.js)
  drop(k) { Store.del(k); delete this.metas()[k]; this.metaSave(); },
  // 계정에 묶인 저장: 저장 요약의 uid가 주인 계정 (계정 세이브에 올린 저장 · js/cloudsave.js). 주인이 아닌 계정 · 로그아웃 상태에서는 목록에 보이지 않는다
  //   아직 어느 계정에도 안 묶인 저장(비로그인으로 만든 것)은 이 기기 전용이라 언제나 보이고, 처음 로그인한 계정에 묶인다
  //   판타지는 칸이 하나뿐이라, 계정이 바뀌면 그 계정 것과 바꿔 끼운다 (다른 계정 것은 STASH 칸에 보관 — 목록에는 안 나온다)
  STASH: 'lm27.save.x.fz.',
  acct() {   // 지금 로그인한 계정 (익명 · 비로그인은 null). 서버 연결 전에는 이 브라우저에 남은 로그인 정보로
    const C = typeof Cloud !== 'undefined' ? Cloud : null; if (!C || !C.on()) return null;
    let u = C.session && C.session.user;
    if (!u && !C.ready) { try { const s = JSON.parse(localStorage.getItem('lm27.cloud') || 'null'); u = s && (s.user || (s.currentSession && s.currentSession.user)); } catch (e) {} }
    return u && !u.is_anonymous ? u.id : null;
  },
  visible(k) { const o = (this.metas()[k] || {}).uid; return !o || o === this.acct(); },
  fzSwap() {
    if (App.careerActive && App.state && App.state.fantasy) return;   // 하고 있는 판타지는 건드리지 않는다
    const me = this.acct(), want = me || '_', here = this.has(this.FZ), o = here ? (this.metas()[this.FZ] || {}).uid || null : null;
    if (here && (o || '_') === want) return;
    if (here && !o && me && !this.has(this.STASH + me)) return;   // 안 묶인 판타지 + 이 계정 보관분 없음: 이 계정 것이 된다 (계정 세이브에 판타지가 있으면 CloudSave.sync가 맞춘다)
    if (here && !this.stash(o || '_')) return;
    this.unstash(want);
  },
  stash(o) { const d = Store.get(this.FZ); if (!d || !Store.set(this.STASH + o, d)) return false; this.drop(this.FZ); return true; },
  unstash(o) { const k = this.STASH + o, d = Store.get(k); if (!d || !this.put(this.FZ, d, true)) return; if (o !== '_') { this.metas()[this.FZ].uid = o; this.metaSave(); } Store.del(k); },
  // 예전 저장 옮기기: 슬롯 1~3 · 자동 저장 → 그 커리어의 칸 (커리어는 시드로 구분), 판타지 칸 f1~f3 · fauto → 가장 최근 것 하나만
  migrate() {
    if (this._mig) return; this._mig = 1;
    const M = this.metas(); Object.keys(M).forEach(k => { if (!this.has(k)) delete M[k]; }); this.metaSave();
    const raw = s => this.PRE + s;
    [['1', 's1'], ['2', 's2'], ['3', 's3'], ['auto', 'auto']].forEach(([o, tag]) => {
      const d = Store.get(raw(o)); if (!d || !d.state) return;
      if (d.state.fantasy) { if (!Store.get(raw('f' + o))) Store.set(raw('f' + o), d); Store.del(raw(o)); return; }
      const k = this.ckey(this.cid(d.state), tag), cur = this.meta(k);
      if (!cur || (cur.savedAt || '') < (d.savedAt || '')) { if (!this.put(k, d)) return; }
      Store.del(raw(o));
    });
    const old = ['f1', 'f2', 'f3', 'fauto'].map(s => [raw(s), Store.get(raw(s))]).filter(([, d]) => d && d.state);
    if (old.length) {
      const best = old.sort((a, b) => (b[1].savedAt || '').localeCompare(a[1].savedAt || ''))[0][1], cur = this.meta(this.FZ);
      if (!cur || (cur.savedAt || '') < (best.savedAt || '')) { if (!this.put(this.FZ, best)) return; }
      old.forEach(([k]) => Store.del(k));
    }
  },
  // 레거시 모드 저장인가: 저장 이름 앞의 [레거시 2022] 표시로 본다 (js/legacy.js snapshot — 예전에 만든 저장 · 계정 저장 요약에도 있다)
  isLegacy(d) { return /^\[레거시 \d{4}\]/.test((d && d.label) || ''); },
  // 커리어 목록: [{ cid, saves: [{ k, tag, d }], last }] — 최근 순
  careers() {
    this.migrate(); const C = {};
    this.keys().forEach(k => { const p = this.parse(k); if (!p || !p.cid || !this.visible(k)) return; const d = this.meta(k); if (!d) return; (C[p.cid] ||= { cid: p.cid, saves: [] }).saves.push({ k, tag: p.tag, d }); });
    return Object.values(C).map(c => { c.saves.sort((a, b) => (b.d.savedAt || '').localeCompare(a.d.savedAt || '')); c.last = c.saves[0]; return c; })
      .sort((a, b) => (b.last.d.savedAt || '').localeCompare(a.last.d.savedAt || ''));
  },
  fantasy() { this.migrate(); this.fzSwap(); const m = this.meta(this.FZ); return m && this.visible(this.FZ) ? m : null; },
  // 가장 최근 저장 (타이틀 '이어하기'): { k, d }
  latest() {
    const c = this.careers()[0], f = this.fantasy(), a = c && c.last, b = f && { k: this.FZ, d: f };
    return !a ? b || null : !b ? a : (b.d.savedAt || '') > (a.d.savedAt || '') ? b : a;
  },
  any() { return !!this.latest(); },
  // 지금 커리어의 저장 칸
  mine() { const id = this.cid(); return this.careers().find(c => c.cid === id) || { cid: id, saves: [] }; },

  // 저장 시각: 이 커리어의 마지막 저장보다 언제나 늦게 (시계가 늦은 기기에서 받은 저장을 이어서 해도 '이어하기'가 방금 한 것을 고르게)
  stamp(st) {
    const now = new Date().toISOString(), id = !st.fantasy && this.cid(), M = this.metas();
    const top = Object.keys(M).reduce((a, k) => { const p = this.parse(k); return p && (st.fantasy ? k === this.FZ : p.cid === id) && (M[k].savedAt || '') > a ? M[k].savedAt : a; }, '');
    return top >= now ? new Date(Date.parse(top) + 1).toISOString() : now;
  },
  // 저장에 넣을 상태 (설정은 제외)
  snapshot() {
    const { settings, ...state } = App.state;
    const team = App.db.teams.find(t => t.id === state.teamId);
    const m = state.manager || {};
    return {
      version: this.VERSION,
      savedAt: this.stamp(state),
      date: Clock.today(),
      label: `${state.fantasy ? '[판타지] ' : ''}${m.displayName || m.name || '감독'} · ${team ? team.name : '팀 없음'}`, fantasy: !!state.fantasy,
      team: team ? { id: team.id, short: team.short, logo: team.logo, league: team.league } : null,
      state,   // 복사하지 않는다: 저장하는 쪽(Store.set)이 곧바로 문자열로 바꾼다 (예전에는 통째로 한 번 더 복사해, 긴 세이브에서 저장 순간 메모리가 크게 뛰었다)
    };
  },
  canSave() { return !!(App.state.manager && App.state.teamId); },
  // 커리어: 칸(tag)에 저장. 판타지: 하나뿐인 칸에 (tag는 무시)
  save(tag = 'main') {
    if (!this.canSave()) return false;
    if (this.fz()) return this.commit();
    this.cid(); return this.put(this.ckey(this.cid(), tag), this.snapshot());
  },
  // 판타지 진행 확정: 팩 · 강화 결과가 나오는 순간과 날짜가 넘어갈 때. 새로고침 대비 사본도 같이 (사본이 더 예전 상태로 되돌리지 않게)
  commit() {
    if (!this.fz() || !this.canSave()) return false;
    const d = this.snapshot(), pre = null; if (!this.put(this.FZ, d, false, pre)) return false;
    if (App.careerActive) { Store.set(this.RESUME, d, pre); try { sessionStorage.setItem(this.TAB, '1'); } catch (e) {} }
    return true;
  },
  remove(k) { this.drop(k); },
  removeCareer(cid) { const ks = this.keys().filter(k => (this.parse(k) || {}).cid === cid); if (typeof CloudSave !== 'undefined' && ks.some(k => CloudSave.mine(k))) CloudSave.forget('c-' + cid); ks.forEach(k => this.drop(k)); },   // 계정에서도 지운다
  // 새 판타지를 시작하면 예전 판타지는 바로 지운다 (되살려 두고 새 판으로 스타터를 다시 뽑지 못하게)
  dropFantasy() { if (typeof CloudSave !== 'undefined' && this.has(this.FZ) && CloudSave.mine(this.FZ)) CloudSave.forget('fz'); this.drop(this.FZ); try { localStorage.removeItem('lm27.fzSetup'); } catch (e) {} },

  // 커리어를 바꿀 때(불러오기 · 새 커리어)는 페이지를 새로 읽어 메모리의 선수 데이터까지 원본으로 되돌린 뒤 그 상태로 들어간다
  PENDING: 'lm27.pending',
  // 주소의 화면(#match-draft 등)을 지우고 새로 읽는다: 이전 커리어의 화면 주소가 새 커리어에 남지 않게
  restart(p) { try { sessionStorage.setItem(this.PENDING, Store.pack(p)); } catch (e) { console.warn(e); } try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} location.reload(); },
  // ── 갑작스런 새로고침 대비 ──
  // 게임 화면에 있는 동안 이 탭에 표시(sessionStorage)를 남기고, 화면이 가려지거나 페이지가 내려갈 때 · 날짜가 넘어갈 때(20초에 한 번까지) 진행을 RESUME 키에 저장한다.
  // 같은 탭이 다시 열리면(당겨서 새로고침 · 메모리 부족으로 브라우저가 다시 읽음) 그 진행으로 바로 들어간다. 메인 화면으로 직접 나가면 표시를 지운다
  //   판타지는 RESUME 대신 하나뿐인 저장 칸에 바로 쓴다
  RESUME: 'lm27.resume', TAB: 'lm27.tab',
  keep(force) {
    if (!App.careerActive || !this.canSave() || !document.querySelector('#screen-game.active')) return;
    const now = Date.now(); if (!force && now - (this._kept || 0) < 20000) return; this._kept = now;
    if (this.fz()) { this.commit(); return; }
    if (!Store.set(this.RESUME, this.snapshot())) { Store.del(this.RESUME); }
    try { sessionStorage.setItem(this.TAB, '1'); } catch (e) {}
  },
  // 새로 읽은 페이지에서: 미뤄 둔 커리어로 바로 들어간다
  resume() {
    let p = null; try { p = Store.unpack(sessionStorage.getItem(this.PENDING)); sessionStorage.removeItem(this.PENDING); } catch {}
    if (!p) { let tab = null; try { tab = sessionStorage.getItem(this.TAB); } catch (e) {} let r = tab && Store.get(this.RESUME);
      if (r && r.state && r.state.fantasy) { const f = this.visible(this.FZ) && Store.get(this.FZ); r = f && f.state && f.state.fantasy ? f : null; }   // 판타지: 저장 칸이 언제나 가장 새것
      // 같은 탭이 다시 열리면(휴대폰 메모리 부족으로 브라우저가 강제로 새로고침 · 당겨서 새로고침) 남겨 둔 진행으로 하던 화면에 바로 들어간다 (2.0.4)
      //   남겨 둔 진행이 없으면 예전처럼 모드 선택(메인 타이틀)부터
      if (r && this.newer(r)) r = null;
      if (tab) { if (r && r.state && r.state.manager && r.state.teamId) { this.resumed = true; p = r; } else { this.reconnected = true; this.again = null; return false; } } }
    if (!p || !p.state) return false;
    App.state = { ...p.state, settings: App.state.settings };
    App.careerActive = true;
    App.show('game');
    return true;
  },
  // k: 저장 키 (예전처럼 '1' · 'auto' 같은 칸 이름이면 지금 커리어의 칸)
  load(k) {
    k = String(k); if (!k.startsWith(this.PRE)) k = this.fz() ? this.FZ : this.ckey(this.cid(), k);
    if (!this.visible(k)) return false;   // 다른 계정의 저장
    const s = Store.get(k);
    if (!s) return false;
    if (this.newer(s)) { UI.toast('더 새 버전의 게임에서 만든 저장이라 불러올 수 없습니다', 3500); return false; }
    if (App.careerActive) { this.restart({ state: s.state }); return true; }
    const settings = App.state.settings;
    App.state = { ...s.state, settings };      // 합치지 않고 통째로 바꾼다 (이전 커리어 값이 남지 않게)
    this.cid();
    App.careerActive = true;
    SoloQ.cache = null;
    // 이미 게임 화면이면 App.show가 아무것도 하지 않으므로 직접 다시 진입
    if (App.current && App.current.id === 'screen-game') Screens.game.enter();
    else App.show('game');
    return true;
  },

  // 지금 게임보다 새 형식의 저장 (3.0.0 새 구조에서 형식을 바꾼 뒤 만든 것) — 읽고 다시 저장하면 망가지므로 불러오지 않는다
  newer(s) { return !!s && typeof s.version === 'number' && s.version > this.VERSION; },
  // 날짜가 하루 넘어갈 때 호출. 판타지는 설정과 상관없이 언제나
  autosave() {
    if (!this.canSave()) return false;
    if (this.fz()) return this.commit();
    if (!App.state.settings.autosave) return false;
    return this.save('auto');
  },

  when(iso) {
    const d = new Date(iso);
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  },
};

// 화면이 가려질 때(앱 전환 · 새로고침 직전 · 탭 닫기) 바로 저장, 날짜가 넘어갈 때는 20초에 한 번까지
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') SaveSystem.keep(true); });
window.addEventListener('pagehide', () => SaveSystem.keep(true));
document.addEventListener('DOMContentLoaded', () => { if (typeof Engine !== 'undefined') Engine.on(() => SaveSystem.keep(false)); });   // save.js가 engine.js보다 먼저 읽힌다
