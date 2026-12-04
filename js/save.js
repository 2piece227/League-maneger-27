// 저장: 브라우저 localStorage에 슬롯 3개 + 자동 저장 1개. 설정은 따로 저장.
const Store = {
  // 세이브 슬롯은 압축해서 둔다 (localStorage는 사이트당 약 5MB: 슬롯 3개 + 자동 저장이 시즌이 길어지면 넘칠 수 있었다)
  LZ: 'LZ1:',
  get(k) { try { let s = this.big(k) && BigStore.ok ? BigStore.cache[k] ?? null : localStorage.getItem(k); if (s && s.startsWith(this.LZ)) s = LZString.decompressFromUTF16(s.slice(this.LZ.length)); return JSON.parse(s); } catch { return null; } },
  // 큰 키(세이브 슬롯 · 자동 저장 · 새로고침 대비 사본)는 압축한다. 공간이 모자라면 새로고침 대비 사본을 먼저 비우고 한 번 더 시도
  //   (예전에는 새로고침 대비 사본만 압축하지 않아, 몇 시즌이 지나면 그 사본 하나가 공간을 다 차지해 저장이 실패했다 — 베타 제보)
  big(k) { return k.startsWith('lm27.save.') || k === 'lm27.resume'; },
  set(k, v) {
    let s;
    try { s = JSON.stringify(v); if (this.big(k) && typeof LZString !== 'undefined') s = this.LZ + LZString.compressToUTF16(s); } catch (e) { console.warn('[save] 저장 실패', e); return false; }
    if (this.big(k) && BigStore.ok) { BigStore.cache[k] = s; BigStore.put(k, s).then(ok => { if (!ok && k !== 'lm27.resume' && typeof UI !== 'undefined' && UI.toast) UI.toast('저장하지 못했습니다. 기기 저장 공간을 확인해 주세요.', 5000); }); return true; }
    for (let i = 0; i < 2; i++) {
      try { localStorage.setItem(k, s); return true; }
      catch (e) { if (i === 0 && k !== 'lm27.resume' && localStorage.getItem('lm27.resume') != null) { this.del('lm27.resume'); continue; } console.warn('[save] 저장 실패', e); }
    }
    if (typeof UI !== 'undefined' && UI.toast && k !== 'lm27.resume') UI.toast('저장 공간이 부족해 저장하지 못했습니다. 안 쓰는 슬롯을 지워 주세요.', 5000);
    return false;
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

const SaveSystem = {
  SLOTS: ['1', '2', '3'],
  VERSION: 1,
  // 판타지는 저장 칸이 따로 (f1 · f2 · f3 · fauto). 판타지 진행 중에는 슬롯 '1'이 'f1'을 뜻한다 — 커리어 저장과 섞이지 않게
  fz() { return typeof Fantasy !== 'undefined' && Fantasy.on(); },
  key(slot) { const s = String(slot); return 'lm27.save.' + (this.fz() && !s.startsWith('f') ? 'f' + s : s); },
  rawKey(slot) { return 'lm27.save.' + slot; },
  // 예전 저장: 판타지 진행이 커리어 칸에 들어가 있으면 판타지 칸으로 옮긴다 (그 판타지 칸이 비어 있을 때만)
  migrate() {
    if (this._mig) return; this._mig = 1;
    [...this.SLOTS, 'auto'].forEach(s => { const d = Store.get(this.rawKey(s)); if (d && d.state && d.state.fantasy && !Store.get(this.rawKey('f' + s))) { if (Store.set(this.rawKey('f' + s), d)) Store.del(this.rawKey(s)); } });
  },
  // 타이틀 화면: 두 모드 모두 [칸 id, 이름, 저장]
  groups() {
    this.migrate(); const g = (pre, name) => [...this.SLOTS.map((x, i) => [pre + x, `슬롯 ${i + 1}`, Store.get(this.rawKey(pre + x))]), [pre + 'auto', '자동 저장', Store.get(this.rawKey(pre + 'auto'))]].map(r => [...r, name]);
    return { career: g('', '커리어'), fantasy: g('f', '판타지') };
  },

  // 저장에 넣을 상태 (설정은 제외)
  snapshot() {
    const { settings, ...state } = App.state;
    const team = App.db.teams.find(t => t.id === state.teamId);
    const m = state.manager || {};
    return {
      version: this.VERSION,
      savedAt: new Date().toISOString(),
      date: Clock.today(),
      label: `${state.fantasy ? '[판타지] ' : ''}${m.displayName || m.name || '감독'} · ${team ? team.name : '팀 없음'}`, fantasy: !!state.fantasy,
      team: team ? { id: team.id, short: team.short, logo: team.logo, league: team.league } : null,
      state: JSON.parse(JSON.stringify(state)),
    };
  },

  list() { this.migrate(); return this.SLOTS.map(s => Store.get(this.key(s))); },
  auto() { return Store.get(this.key('auto')); },
  canSave() { return !!(App.state.manager && App.state.teamId); },

  save(slot) {
    if (!this.canSave()) return false;
    return Store.set(this.key(slot), this.snapshot());
  },
  remove(slot) { Store.del(this.key(slot)); },

  // 커리어를 바꿀 때(불러오기 · 새 커리어)는 페이지를 새로 읽어 메모리의 선수 데이터까지 원본으로 되돌린 뒤 그 상태로 들어간다
  PENDING: 'lm27.pending',
  // 주소의 화면(#match-draft 등)을 지우고 새로 읽는다: 이전 커리어의 화면 주소가 새 커리어에 남지 않게
  restart(p) { try { sessionStorage.setItem(this.PENDING, Store.pack(p)); } catch (e) { console.warn(e); } try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} location.reload(); },
  // ── 갑작스런 새로고침 대비 ──
  // 게임 화면에 있는 동안 이 탭에 표시(sessionStorage)를 남기고, 화면이 가려지거나 페이지가 내려갈 때 · 날짜가 넘어갈 때(20초에 한 번까지) 진행을 RESUME 키에 저장한다.
  // 같은 탭이 다시 열리면(당겨서 새로고침 · 메모리 부족으로 브라우저가 다시 읽음) 그 진행으로 바로 들어간다. 메인 화면으로 직접 나가면 표시를 지운다
  RESUME: 'lm27.resume', TAB: 'lm27.tab',
  keep(force) {
    if (!App.careerActive || !this.canSave() || !document.querySelector('#screen-game.active')) return;
    const now = Date.now(); if (!force && now - (this._kept || 0) < 20000) return; this._kept = now;
    if (!Store.set(this.RESUME, this.snapshot())) { Store.del(this.RESUME); }
    try { sessionStorage.setItem(this.TAB, '1'); } catch (e) {}
  },
  // 새로 읽은 페이지에서: 미뤄 둔 커리어로 바로 들어간다
  resume() {
    let p = null; try { p = Store.unpack(sessionStorage.getItem(this.PENDING)); sessionStorage.removeItem(this.PENDING); } catch {}
    if (!p) { let tab = null; try { tab = sessionStorage.getItem(this.TAB); } catch (e) {} const r = tab && Store.get(this.RESUME); if (r && r.state) { p = { state: r.state }; setTimeout(() => UI.toast('페이지가 새로 열려서, 직전 진행 상태에서 이어 갑니다', 4000), 800); } }
    if (!p || !p.state) return false;
    App.state = { ...p.state, settings: App.state.settings };
    App.careerActive = true;
    App.show('game');
    return true;
  },
  load(slot) {
    const s = Store.get(this.key(slot));
    if (!s) return false;
    if (App.careerActive) { this.restart({ state: s.state }); return true; }
    const settings = App.state.settings;
    App.state = { ...s.state, settings };      // 합치지 않고 통째로 바꾼다 (이전 커리어 값이 남지 않게)
    App.careerActive = true;
    SoloQ.cache = null;
    // 이미 게임 화면이면 App.show가 아무것도 하지 않으므로 직접 다시 진입
    if (App.current && App.current.id === 'screen-game') Screens.game.enter();
    else App.show('game');
    return true;
  },

  // 날짜가 하루 넘어갈 때 호출
  autosave() {
    if (!App.state.settings.autosave || !this.canSave()) return false;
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
