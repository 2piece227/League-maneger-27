// 저장 · 설정 · 백업 · 계정 세이브 (3.0.0 8단계): 옛 js/save.js + backup.js + cloudsave.js + keepsave.js
//   Store(저장소 · 날짜 계산) · Settings · BigStore(IndexedDB) · SaveSystem(커리어 칸 · 판타지 칸 · 계정 묶기) · Backup · CloudSave(계정 서버본)
//   세이브 버전 + 변환: next/src/save/migrate.ts — 불러오는 곳(load · resume · 백업 가져오기)에서 지금 버전으로 올린다
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { GameState } from '../types/game';
import { legacyYear, stateYear } from '../legacy/mode';
import { syncEra } from '../legacy/source';
import type { Dict } from '../engine/types';
import { upgrade, SAVE_VERSION } from '../save/migrate';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['App', 'Clock', 'Cloud', 'Draft', 'Engine', 'Fantasy', 'LZString', 'Live', 'Neg', 'Screens', 'Season', 'Sim', 'SoloQ', 'Transfer', 'UI'] as const;
export function link(env: Env) { $ = env; }

// ---------- js/save.js ----------
export const Store: Dict = {
  // 세이브 슬롯은 압축해서 둔다 (localStorage는 사이트당 약 5MB: 슬롯 3개 + 자동 저장이 시즌이 길어지면 넘칠 수 있었다)
  LZ: 'LZ1:',
  get(k: string) { try { let s = this.big(k) && BigStore.ok ? BigStore.cache[k] ?? null : localStorage.getItem(k); if (s && s.startsWith(this.LZ)) s = $.LZString.decompressFromUTF16(s.slice(this.LZ.length)); return JSON.parse(s); } catch { return null; } },
  // 큰 키(세이브 슬롯 · 자동 저장 · 새로고침 대비 사본)는 압축한다. 공간이 모자라면 새로고침 대비 사본을 먼저 비우고 한 번 더 시도
  //   (예전에는 새로고침 대비 사본만 압축하지 않아, 몇 시즌이 지나면 그 사본 하나가 공간을 다 차지해 저장이 실패했다 — 베타 제보)
  big(k: string) { return k.startsWith('lm27.save.') || k === 'lm27.resume'; },
  set(k: string, v: any, pre: any) {   // pre: 미리 압축한 문자열 (같은 내용을 두 칸에 저장할 때 압축을 한 번만)
    if (this.big(k) && BigStore.ok && !pre && this.lzw()) {
      // 압축은 백그라운드 워커에서 (하루 진행마다 화면이 0.1~0.5초 멈추던 원인). 우선 압축 안 한 사본을 바로 넣어 두고, 압축이 끝나면 덮어씀
      const raw = JSON.stringify(v), id = (this._seq[k] = (this._seq[k] || 0) + 1);
      BigStore.cache[k] = raw; BigStore.put(k, raw);
      this._w.postMessage({ k, id, s: raw });
      return true;
    }
    let s: any;
    if (pre && this.big(k)) s = pre; else try { s = JSON.stringify(v); if (this.big(k) && typeof $.LZString !== 'undefined') s = this.LZ + $.LZString.compressToUTF16(s); } catch (e: any) { console.warn('[save] 저장 실패', e); return false; }
    if (this.big(k) && BigStore.ok) { BigStore.cache[k] = s; BigStore.put(k, s).then((ok: any) => { if (!ok && k !== 'lm27.resume' && typeof $.UI !== 'undefined' && $.UI.toast) $.UI.toast('저장하지 못했습니다. 기기 저장 공간을 확인해 주세요.', 5000); }); return true; }
    for (let i = 0; i < 2; i++) {
      try { localStorage.setItem(k, s); return true; }
      catch (e: any) { if (i === 0 && k !== 'lm27.resume' && localStorage.getItem('lm27.resume') != null) { this.del('lm27.resume'); continue; } console.warn('[save] 저장 실패', e); }
    }
    if (typeof $.UI !== 'undefined' && $.UI.toast && k !== 'lm27.resume') $.UI.toast('저장 공간이 부족해 저장하지 못했습니다. 안 쓰는 슬롯을 지워 주세요.', 5000);
    return false;
  },
  _w: null, _seq: {}, _wf: false,
  lzw() {
    if (this._w) return true; if (this._wf || typeof Worker === 'undefined') return false;
    try {
      const url = new URL('js/vendor/lz-string.min.js', location.href).href;
      const src = `importScripts(${JSON.stringify(url)});onmessage=e=>{const d=e.data;postMessage({k:d.k,id:d.id,s:'LZ1:'+LZString.compressToUTF16(d.s)});};`;
      this._w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      this._w.onmessage = (e: any) => { const { k, id, s } = e.data; if (this._seq[k] !== id || !(k in BigStore.cache)) return; BigStore.cache[k] = s; BigStore.put(k, s).then((ok: boolean) => { if (!ok && k !== 'lm27.resume' && typeof $.UI !== 'undefined' && $.UI.toast) $.UI.toast('저장하지 못했습니다. 기기 저장 공간을 확인해 주세요.', 5000); }); };
      this._w.onerror = () => { this._wf = true; this._w = null; };
      return true;
    } catch (e: any) { this._wf = true; return false; }
  },
  pack(v: any) { const s = JSON.stringify(v); return typeof $.LZString !== 'undefined' ? this.LZ + $.LZString.compressToUTF16(s) : s; },
  unpack(s: any) { if (s && s.startsWith(this.LZ)) s = $.LZString.decompressFromUTF16(s.slice(this.LZ.length)); return JSON.parse(s); },
  del(k: string) { if (this.big(k) && BigStore.ok) { delete BigStore.cache[k]; BigStore.del(k); } try { localStorage.removeItem(k); } catch {} },
  ageOn(birth: string, date: string) {
    const b = new Date(birth), d = new Date(date);
    return d.getFullYear() - b.getFullYear() - (d < new Date(d.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
  },
  addDays(ymd: string, n: number) {
    const [y, m, d] = ymd.split('-').map(Number);
    const t = new Date(y!, m! - 1, d! + n);
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  },
};

// ---------- js/save.js ----------
export const Settings: Dict = {
  KEY: 'lm27.settings',
  defaults: {
    skipIntro: false,
    simSpeed: 'normal',
    volume: 70,
    autosave: true,       // 하루가 지날 때마다 자동 저장
  },
  load() { return { ...this.defaults, ...(Store.get(this.KEY) || {}) }; },
  save(settings: any) { Store.set(this.KEY, settings); },
};

// ---------- js/save.js ----------
export const BigStore: Dict = {
  db: null, cache: {}, ok: false,
  req(r: any) { return new Promise((res: any, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async init() {
    try {
      if (typeof indexedDB === 'undefined') return;
      const op = indexedDB.open('lm27', 1); op.onupgradeneeded = () => op.result.createObjectStore('kv');
      this.db = await this.req(op);
      const st = this.db.transaction('kv').objectStore('kv'), keys = await this.req(st.getAllKeys()), vals = await this.req(st.getAll());
      keys.forEach((k: any, i: any) => { this.cache[k] = vals[i]; });
      this.ok = true;
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i); if (!k || !Store.big(k)) continue;
        const v = localStorage.getItem(k);
        if (!(k in this.cache)) { if (!(await this.put(k, v))) continue; this.cache[k] = v; }
        localStorage.removeItem(k);
      }
    } catch (e: any) { console.warn('[save] IndexedDB를 쓸 수 없어 localStorage에 저장합니다', e); this.ok = false; }
  },
  put(k: string, v: string) { return new Promise((res: any) => { try { const tx = this.db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(true); tx.onerror = tx.onabort = () => { console.warn('[save] IndexedDB 저장 실패', tx.error); res(false); }; } catch (e: any) { console.warn(e); res(false); } }); },
  del(k: string) { try { const tx = this.db.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(k); } catch (e: any) {} },
};

// ---------- js/save.js ----------
export const SaveSystem: Dict = {
  PRE: 'lm27.save.', FZ: 'lm27.save.fz', META: 'lm27.saveMeta', EXTRA: ['p1', 'p2', 'p3'],
  VERSION: SAVE_VERSION,   // 저장 형식 번호 (next/src/save/migrate.ts)
  TAG: { main: '저장', auto: '자동 저장', p1: '저장 시점 1', p2: '저장 시점 2', p3: '저장 시점 3', s1: '예전 슬롯 1', s2: '예전 슬롯 2', s3: '예전 슬롯 3' },
  fz() { return typeof $.Fantasy !== 'undefined' && $.Fantasy.on(); },
  cid(st: GameState = $.App.state) { return st && (st.cid ||= String(st.seed || Date.now().toString(36)).replace(/[^\w-]/g, '')); },
  ckey(cid: string, tag: string) { return `${this.PRE}c.${cid}.${tag}`; },
  parse(k: string) { const m = /^lm27\.save\.c\.([\w-]+)\.(\w+)$/.exec(k); return m ? { cid: m[1], tag: m[2] } : k === this.FZ ? { fz: 1 } : null; },
  // 저장 키 목록 (IndexedDB + localStorage)
  keys() {
    const s = new Set(); if (BigStore.ok) Object.keys(BigStore.cache).forEach((k) => k.startsWith(this.PRE) && s.add(k));
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(this.PRE)) s.add(k); } } catch (e: any) {}
    return [...s];
  },
  has(k: string) { return BigStore.ok ? k in BigStore.cache || localStorage.getItem(k) != null : localStorage.getItem(k) != null; },
  // 목록 화면용 요약 (큰 저장을 매번 풀지 않게 따로 둔다)
  metas() { if (!this._meta) { try { this._meta = JSON.parse((localStorage.getItem(this.META) as any)) || {}; } catch (e: any) { this._meta = {}; } } return this._meta; },
  metaSave() { try { localStorage.setItem(this.META, JSON.stringify(this._meta || {})); } catch (e: any) {} },
  sum(d: any) { return d ? { label: d.label, date: d.date, savedAt: d.savedAt, team: d.team, fantasy: !!d.fantasy } : null; },
  meta(k: string) { const M = this.metas(); if (!M[k] && this.has(k)) { M[k] = this.sum(Store.get(k)); this.metaSave(); } return M[k] || null; },
  put(k: string, d: any, quiet: boolean | undefined, pre: any) { if (!Store.set(k, d, pre)) return false; const u = (this.metas()[k] || {}).uid; this.metas()[k] = { ...this.sum(d), ...(u ? { uid: u } : {}) }; this.metaSave(); if (!quiet && typeof CloudSave !== 'undefined') CloudSave.queue(k); return true; },   // uid: 묶인 계정 · 로그인했으면 계정에도 올린다 (js/cloudsave.js)
  drop(k: string) { Store.del(k); delete this.metas()[k]; this.metaSave(); },
  // 계정에 묶인 저장: 저장 요약의 uid가 주인 계정 (계정 세이브에 올린 저장 · js/cloudsave.js). 주인이 아닌 계정 · 로그아웃 상태에서는 목록에 보이지 않는다
  //   아직 어느 계정에도 안 묶인 저장(비로그인으로 만든 것)은 이 기기 전용이라 언제나 보이고, 처음 로그인한 계정에 묶인다
  //   판타지는 칸이 하나뿐이라, 계정이 바뀌면 그 계정 것과 바꿔 끼운다 (다른 계정 것은 STASH 칸에 보관 — 목록에는 안 나온다)
  STASH: 'lm27.save.x.fz.',
  acct() {   // 지금 로그인한 계정 (익명 · 비로그인은 null). 서버 연결 전에는 이 브라우저에 남은 로그인 정보로
    const C = typeof $.Cloud !== 'undefined' ? $.Cloud : null; if (!C || !C.on()) return null;
    let u = C.session && C.session.user;
    if (!u && !C.ready) { try { const s = JSON.parse(localStorage.getItem('lm27.cloud') || 'null'); u = s && (s.user || (s.currentSession && s.currentSession.user)); } catch (e: any) {} }
    return u && !u.is_anonymous ? u.id : null;
  },
  visible(k: string) { const o = (this.metas()[k] || {}).uid; return !o || o === this.acct(); },
  fzSwap() {
    if ($.App.careerActive && $.App.state && $.App.state.fantasy) return;   // 하고 있는 판타지는 건드리지 않는다
    const me = this.acct(), want = me || '_', here = this.has(this.FZ), o = here ? (this.metas()[this.FZ] || {}).uid || null : null;
    if (here && (o || '_') === want) return;
    if (here && !o && me && !this.has(this.STASH + me)) return;   // 안 묶인 판타지 + 이 계정 보관분 없음: 이 계정 것이 된다 (계정 세이브에 판타지가 있으면 CloudSave.sync가 맞춘다)
    if (here && !this.stash(o || '_')) return;
    this.unstash(want);
  },
  stash(o: any) { const d = Store.get(this.FZ); if (!d || !Store.set(this.STASH + o, d)) return false; this.drop(this.FZ); return true; },
  unstash(o: string) { const k = this.STASH + o, d = Store.get(k); if (!d || !this.put(this.FZ, d, true)) return; if (o !== '_') { this.metas()[this.FZ].uid = o; this.metaSave(); } Store.del(k); },
  // 예전 저장 옮기기: 슬롯 1~3 · 자동 저장 → 그 커리어의 칸 (커리어는 시드로 구분), 판타지 칸 f1~f3 · fauto → 가장 최근 것 하나만
  migrate() {
    if (this._mig) return; this._mig = 1;
    const M = this.metas(); Object.keys(M).forEach((k) => { if (!this.has(k)) delete M[k]; }); this.metaSave();
    const raw = (s: string) => this.PRE + s;
    [['1', 's1'], ['2', 's2'], ['3', 's3'], ['auto', 'auto']].forEach(([o, tag]) => {
      const d = Store.get(raw(o!)); if (!d || !d.state) return;
      if (d.state.fantasy) { if (!Store.get(raw('f' + o))) Store.set(raw('f' + o), d); Store.del(raw(o!)); return; }
      const k = this.ckey(this.cid(d.state), tag), cur = this.meta(k);
      if (!cur || (cur.savedAt || '') < (d.savedAt || '')) { if (!this.put(k, d)) return; }
      Store.del(raw(o!));
    });
    const old = ['f1', 'f2', 'f3', 'fauto'].map((s) => [raw(s), Store.get(raw(s))]).filter(([, d]) => d && d.state);
    if (old.length) {
      const best = old.sort((a, b) => (b[1].savedAt || '').localeCompare(a[1].savedAt || ''))[0]![1], cur = this.meta(this.FZ);
      if (!cur || (cur.savedAt || '') < (best.savedAt || '')) { if (!this.put(this.FZ, best)) return; }
      old.forEach(([k]) => Store.del(k));
    }
  },
  // 레거시 모드 저장인가: 저장 이름 앞의 [레거시 2022] 표시로 본다 (snapshot — 예전에 만든 저장 · 계정 저장 요약에도 있다)
  isLegacy(d: any) { return /^\[레거시 \d{4}\]/.test((d && d.label) || ''); },
  // 커리어 목록: [{ cid, saves: [{ k, tag, d }], last }] — 최근 순
  careers() {
    this.migrate(); const C: Dict = {};
    this.keys().forEach((k: string) => { const p = this.parse(k); if (!p || !p.cid || !this.visible(k)) return; const d = this.meta(k); if (!d) return; (C[p.cid] ||= { cid: p.cid, saves: [] }).saves.push({ k, tag: p.tag, d }); });
    return Object.values(C).map((c: any) => { c.saves.sort((a: any, b: any) => (b.d.savedAt || '').localeCompare(a.d.savedAt || '')); c.last = c.saves[0]; return c; })
      .sort((a: any, b: any) => (b.last.d.savedAt || '').localeCompare(a.last.d.savedAt || ''));
  },
  fantasy() { this.migrate(); this.fzSwap(); const m = this.meta(this.FZ); return m && this.visible(this.FZ) ? m : null; },
  // 가장 최근 저장 (타이틀 '이어하기'): { k, d }
  latest() {
    const c = this.careers()[0], f = this.fantasy(), a = c && c.last, b = f && { k: this.FZ, d: f };
    return !a ? b || null : !b ? a : (b.d.savedAt || '') > (a.d.savedAt || '') ? b : a;
  },
  any() { return !!this.latest(); },
  // 지금 커리어의 저장 칸
  mine() { const id = this.cid(); return this.careers().find((c: any) => c.cid === id) || { cid: id, saves: [] }; },

  // 저장에 넣을 상태 (설정은 제외)
  snapshot() {
    const { settings, ...state } = $.App.state;
    const team = $.App.db.teams.find((t) => t.id === state.teamId);
    const m = state.manager || {};
    return {
      version: this.VERSION,
      savedAt: new Date().toISOString(),
      date: $.Clock.today(),
      label: `${state.fantasy ? '[판타지] ' : stateYear(state) ? `[레거시 ${stateYear(state)}] ` : ''}${m.displayName || m.name || '감독'} · ${team ? team.name : '팀 없음'}`, fantasy: !!state.fantasy, ...(stateYear(state) && { legacy: stateYear(state) }),
      team: team ? { id: team.id, short: team.short, logo: team.logo, league: team.league } : null,
      state,   // 복사하지 않는다: 저장하는 쪽(Store.set)이 곧바로 문자열로 바꾼다 (예전에는 통째로 한 번 더 복사해, 긴 세이브에서 저장 순간 메모리가 크게 뛰었다)
    };
  },
  canSave() { return !!($.App.state.manager && $.App.state.teamId); },
  // 커리어: 칸(tag)에 저장. 판타지: 하나뿐인 칸에 (tag는 무시)
  save(tag: any = 'main') {
    if (!this.canSave()) return false;
    if (this.fz()) return this.commit();
    this.cid(); return this.put(this.ckey(this.cid(), tag), this.snapshot());
  },
  // 판타지 진행 확정: 팩 · 강화 결과가 나오는 순간과 날짜가 넘어갈 때. 새로고침 대비 사본도 같이 (사본이 더 예전 상태로 되돌리지 않게)
  commit() {
    if (!this.fz() || !this.canSave()) return false;
    const d = this.snapshot(), pre: any = null; if (!this.put(this.FZ, d, false, pre)) return false;
    if ($.App.careerActive) { Store.set(this.RESUME, d, pre); try { sessionStorage.setItem(this.TAB, '1'); } catch (e: any) {} }
    return true;
  },
  remove(k: string) { this.drop(k); },
  removeCareer(cid: any) { const ks = this.keys().filter((k: any) => (this.parse(k) || {}).cid === cid); if (typeof CloudSave !== 'undefined' && ks.some((k: any) => CloudSave.mine(k))) CloudSave.forget('c-' + cid); ks.forEach((k: any) => this.drop(k)); },   // 계정에서도 지운다
  // 새 판타지를 시작하면 예전 판타지는 바로 지운다 (되살려 두고 새 판으로 스타터를 다시 뽑지 못하게)
  dropFantasy() { if (typeof CloudSave !== 'undefined' && this.has(this.FZ) && CloudSave.mine(this.FZ)) CloudSave.forget('fz'); this.drop(this.FZ); try { localStorage.removeItem('lm27.fzSetup'); } catch (e: any) {} },

  // 커리어를 바꿀 때(불러오기 · 새 커리어)는 페이지를 새로 읽어 메모리의 선수 데이터까지 원본으로 되돌린 뒤 그 상태로 들어간다
  PENDING: 'lm27.pending',
  // 주소의 화면(#match-draft 등)을 지우고 새로 읽는다: 이전 커리어의 화면 주소가 새 커리어에 남지 않게
  restart(p: any) { try { sessionStorage.setItem(this.PENDING, Store.pack(p)); } catch (e: any) { console.warn(e); } try { history.replaceState(null, '', location.pathname + location.search); } catch (e: any) {} location.reload(); },
  // ── 갑작스런 새로고침 대비 ──
  // 게임 화면에 있는 동안 이 탭에 표시(sessionStorage)를 남기고, 화면이 가려지거나 페이지가 내려갈 때 · 날짜가 넘어갈 때(20초에 한 번까지) 진행을 RESUME 키에 저장한다.
  // 같은 탭이 다시 열리면(당겨서 새로고침 · 메모리 부족으로 브라우저가 다시 읽음) 그 진행으로 바로 들어간다. 메인 화면으로 직접 나가면 표시를 지운다
  //   판타지는 RESUME 대신 하나뿐인 저장 칸에 바로 쓴다
  RESUME: 'lm27.resume', TAB: 'lm27.tab',
  keep(force: boolean) {
    if (!$.App.careerActive || !this.canSave() || !document.querySelector('#screen-game.active')) return;
    const now = Date.now(); if (!force && now - (this._kept || 0) < 20000) return; this._kept = now;
    if (this.fz()) { this.commit(); return; }
    if (!Store.set(this.RESUME, this.snapshot())) { Store.del(this.RESUME); }
    try { sessionStorage.setItem(this.TAB, '1'); } catch (e: any) {}
  },
  // 새로 읽은 페이지에서: 미뤄 둔 커리어로 바로 들어간다
  resume() {
    let p: any = null; try { p = Store.unpack(sessionStorage.getItem(this.PENDING)); sessionStorage.removeItem(this.PENDING); } catch {}
    if (!p) { let tab: any = null; try { tab = sessionStorage.getItem(this.TAB); } catch (e: any) {} let r = tab && Store.get(this.RESUME);
      if (r && r.state && r.state.fantasy) { const f = this.visible(this.FZ) && Store.get(this.FZ); r = f && f.state && f.state.fantasy ? f : null; }   // 판타지: 저장 칸이 언제나 가장 새것
      // 같은 탭이 다시 열리면(휴대폰 메모리 부족으로 브라우저가 강제로 새로고침 · 당겨서 새로고침) 남겨 둔 진행으로 하던 화면에 바로 들어간다 (2.0.4)
      //   남겨 둔 진행이 없으면 예전처럼 모드 선택(메인 타이틀)부터
      if (r && !this.upgrade(r, true)) r = null;
      if (tab) { if (r && r.state && r.state.manager && r.state.teamId) { this.resumed = true; p = r; } else { this.reconnected = true; this.again = null; return false; } } }
    if (!p || !p.state) return false;
    $.App.state = { ...p.state, settings: $.App.state.settings };
    $.App.careerActive = true;
    $.App.show('game');
    syncEra();
    return true;
  },
  // k: 저장 키 (예전처럼 '1' · 'auto' 같은 칸 이름이면 지금 커리어의 칸)
  load(k: any) {
    k = String(k); if (!k.startsWith(this.PRE)) k = this.fz() ? this.FZ : this.ckey(this.cid(), k);
    if (!this.visible(k)) return false;   // 다른 계정의 저장
    const s = Store.get(k);
    if (!s) return false;
    if (!this.upgrade(s)) return false;
    if ($.App.careerActive || stateYear(s.state) !== legacyYear()) { this.restart({ state: s.state }); return true; }   // 다른 해 자료의 저장도 페이지를 새로 읽어 맞는 자료로
    const settings = $.App.state.settings;
    $.App.state = { ...s.state, settings };      // 합치지 않고 통째로 바꾼다 (이전 커리어 값이 남지 않게)
    this.cid();
    $.App.careerActive = true;
    $.SoloQ.cache = null;
    // 이미 게임 화면이면 App.show가 아무것도 하지 않으므로 직접 다시 진입
    if ($.App.current && $.App.current.id === 'screen-game') $.Screens.game.enter();
    else $.App.show('game');
    syncEra();
    return true;
  },

  // 저장 형식을 지금 번호로 올린다 (불러오기 · 새로고침 대비 사본). 새 버전에서 만든 저장 · 깨진 저장이면 false
  upgrade(s: any, quiet: any) {
    const u = upgrade(s); if (u.ok) return true;
    console.warn('[save] 불러올 수 없는 저장', u.reason, u.from);
    if (!quiet && typeof $.UI !== 'undefined') $.UI.toast(u.reason === 'newer' ? '더 새 버전의 게임에서 만든 저장이라 불러올 수 없습니다' : '저장 파일이 손상되어 불러올 수 없습니다', 3500);
    return false;
  },
  // 날짜가 하루 넘어갈 때 호출. 판타지는 설정과 상관없이 언제나
  autosave() {
    if (!this.canSave()) return false;
    if (this.fz()) return this.commit();
    if (!$.App.state.settings.autosave) return false;
    return this.save('auto');
  },

  when(iso: string) {
    const d = new Date(iso);
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  },
};

// ---------- js/backup.js ----------
export const Backup: Dict = {
  PRE: 'LM27B1:',
  SKIP: ['lm27.resume', 'lm27.tab', 'lm27.pending', 'lm27.saveMeta', 'lm27.fzSetup'],
  keys() {
    const s = new Set();
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('lm27.')) s.add(k); } } catch (e: any) {}
    if (typeof BigStore !== 'undefined' && BigStore.ok) Object.keys(BigStore.cache).forEach((k) => { if (k.startsWith('lm27.')) s.add(k); });
    // 로그인 정보(lm27.cloud…)는 넣지 않는다 (백업 코드로 남의 계정에 들어가지 않게) · 다른 계정에 묶인 저장 · 보관 칸도 빼고 지금 계정 것만
    const S = typeof SaveSystem !== 'undefined' ? SaveSystem : null;
    return [...s].filter((k: any) => !this.SKIP.includes(k) && !k.startsWith('lm27.cloud') && k !== 'lm27.login' && !(S && (k.startsWith(S.STASH) || (S.parse(k) && !S.visible(k))))).sort();
  },
  raw(k: any) { return Store.big(k) && BigStore.ok ? BigStore.cache[k] ?? null : localStorage.getItem(k); },
  collect() {
    const items: Dict = {};
    this.keys().forEach((k: any) => { const v = Store.get(k); if (v != null) items[k] = { j: v }; else { const r = this.raw(k); if (r != null) items[k] = { r }; } });
    return { app: 'LM27', v: 1, at: new Date().toISOString(), from: location.host, items };
  },
  encode(o: any) { return this.PRE + $.LZString.compressToBase64(JSON.stringify(o)); },
  decode(text: any) {
    const t = String(text || '').trim().replace(/\s+/g, ''); if (!t.startsWith(this.PRE)) return null;
    try { const o = JSON.parse($.LZString.decompressFromBase64(t.slice(this.PRE.length))); return o && o.app === 'LM27' && o.items ? o : null; } catch (e: any) { return null; }
  },
  // 백업에 든 저장 목록 (화면 표시용)
  slots(o: any) {
    // 예전 형식(슬롯 1~3 · auto · f1~f3 · fauto)도 그대로 읽힌다 — 불러온 뒤 SaveSystem.migrate가 새 칸으로 옮긴다
    const name = (k: any) => { const s = k.slice('lm27.save.'.length), p = SaveSystem.parse(k);
      if (p && p.fz) return '판타지'; if (p && p.cid) return '커리어 · ' + (SaveSystem.TAG[p.tag] || p.tag);
      const fz = s.startsWith('f'), b = fz ? s.slice(1) : s; return `${fz ? '판타지' : '커리어'} ${b === 'auto' ? '자동 저장' : '슬롯 ' + b}`; };
    return Object.keys(o.items).filter((k) => k.startsWith('lm27.save.')).sort().map((k) => { const d = (o.items[k] || {}).j || {}; return { k, name: name(k), label: d.label || '', date: d.date || '' }; });
  },
  file() { const d = new Date(), p = (n: any) => String(n).padStart(2, '0'); return `lm27-backup-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.lm27`; },
  download(text: any) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = this.file();
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  },
  async copy(text: any) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e: any) {}
    try { const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e: any) { return false; }
  },
  // 가져오기: 백업에 든 키만 덮어쓴다. 큰 저장은 IndexedDB에 다 쓴 뒤 돌아온다
  async write(o: any) {
    let n = 0;
    for (const [k, x] of Object.entries(o.items)) {
      if (!k.startsWith('lm27.') || this.SKIP.includes(k)) continue;
      if ('j' in (x as any)) {
        if (Store.big(k) && BigStore.ok) { const s = Store.pack((x as any).j); if (!(await BigStore.put(k, s))) return -1; BigStore.cache[k] = s; try { localStorage.removeItem(k); } catch (e: any) {} }
        else if (!Store.set(k, (x as any).j)) return -1;
      } else { try { localStorage.setItem(k, (x as any).r); } catch (e: any) { return -1; } }
      n++;
    }
    try { localStorage.removeItem(SaveSystem.META); } catch (e: any) {} SaveSystem._meta = null; SaveSystem._mig = 0;   // 저장 목록 요약은 다시 만든다
    return n;
  },

  // ---------- 화면 ----------
  open() {
    const n = this.keys().filter((k: any) => k.startsWith('lm27.save.')).length;
    const back = $.UI.modal({
      title: '세이브 백업',
      body: `<p class="bk-p">저장은 이 브라우저에만, 사이트 주소별로 남습니다. <b>새 주소로 옮기거나 기기를 바꿀 때</b> 여기서 내보내고 새 곳에서 가져오세요.</p>
        <div class="bk-sec"><h4>내보내기 <small>지금 이 기기의 저장 ${n}개 + 설정</small></h4>
          <div class="bk-btns"><button class="btn-primary" data-b="file">파일로 내보내기</button><button class="btn-ghost" data-b="code">코드 복사</button></div>
          <small class="bk-dim">파일이 안 받아지는 기기(일부 모바일 앱 안 브라우저)에서는 코드 복사 → 메모장 · 메신저 나에게 보내기에 붙여 넣어 두세요.</small></div>
        <div class="bk-sec"><h4>가져오기</h4>
          <div class="bk-btns"><button class="btn-ghost" data-b="pick">파일 선택</button><input type="file" accept=".lm27,.txt,text/plain" hidden></div>
          <textarea class="bk-ta" placeholder="또는 복사한 코드(LM27B1:로 시작)를 여기에 붙여 넣으세요"></textarea>
          <button class="btn-ghost" data-b="paste">붙여 넣은 코드로 가져오기</button></div>`,
      actions: [{ label: '닫기' }],
    });
    const root = back;
    const $q = (s: any) => root.querySelector(s), inp = $q('input[type=file]');
    root.addEventListener('click', async (e: any) => {
      const b = e.target.closest('[data-b]'); if (!b) return;
      const k = b.dataset.b;
      if (k === 'file') { this.download(this.encode(this.collect())); $.UI.toast('백업 파일을 내려받았습니다'); }
      if (k === 'code') $.UI.toast(await this.copy(this.encode(this.collect())) ? '백업 코드를 복사했습니다. 메모장 등에 붙여 넣어 두세요' : '복사하지 못했습니다. 파일로 내보내기를 써 주세요', 4000);
      if (k === 'pick') inp.click();
      if (k === 'paste') this.confirm($q('.bk-ta').value);
    });
    inp.onchange = () => { const f = inp.files && inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => this.confirm(r.result); r.readAsText(f); inp.value = ''; };
  },
  confirm(text: any) {
    const o = this.decode(text); if (!o) { $.UI.toast('LM 27 백업이 아닙니다. 파일이나 코드를 다시 확인해 주세요', 4000); return; }
    const L = this.slots(o), mine = new Set(this.keys());
    const rows = L.map((x: any) => `<li><b>${x.name}</b> ${$.UI.esc(x.label)}${x.date ? ` <small>${x.date}</small>` : ''}${mine.has(x.k) ? ' <em>덮어씀</em>' : ''}</li>`).join('');
    $.UI.modal({
      title: '백업 가져오기',
      body: `<p class="bk-p">${o.at ? new Date(o.at).toLocaleString() + ' · ' : ''}${$.UI.esc(o.from || '')}에서 내보낸 백업입니다.</p>
        ${L.length ? `<ul class="bk-list">${rows}</ul>` : '<p class="bk-dim">세이브는 없고 설정만 들어 있습니다.</p>'}
        <p class="bk-p">백업에 든 칸만 바뀌고, 나머지 칸은 그대로입니다. <b>덮어씀</b> 표시가 있는 칸은 이 기기의 저장이 사라집니다.${$.App.careerActive ? ' 가져오면 메인 화면으로 돌아가니, 지금 진행은 먼저 저장해 두세요.' : ''}</p>`,
      actions: [{ label: '취소' }, { label: '가져오기', primary: true, onClick: async () => {
        const n = await this.write(o);
        if (n < 0) { $.UI.toast('저장 공간이 부족해 가져오지 못했습니다', 5000); return; }
        $.UI.toast(`가져왔습니다 (${n}개). 다시 불러옵니다…`, 2500);
        try { sessionStorage.removeItem(SaveSystem.TAB); sessionStorage.removeItem(SaveSystem.PENDING); sessionStorage.setItem('lm27.toTitle', '1'); } catch (e: any) {}
        setTimeout(() => { $.App.careerActive = false; location.reload(); }, 900);
      } }],
    });
  },
};

// ---------- js/cloudsave.js ----------
export const CloudSave: Dict = {
  GAP: 60 * 1000, _last: {}, _timer: {}, _pend: {}, _sync: null, _uid: null, state: '',
  ns() { return /github\.io$/.test(location.hostname) && !(window as any).LM_COPY ? 'dev' : /^(localhost|127\.)/.test(location.hostname) ? 'dev' : 'live'; },
  base() { return /(^|\.)lm27\.party$|\.workers\.dev$/.test(location.hostname) ? location.origin + '/api/save' : 'https://lm27.party/api/save'; },
  ok() { return typeof $.Cloud !== 'undefined' && $.Cloud.on() && $.Cloud.member(); },
  uid() { const u = typeof $.Cloud !== 'undefined' && $.Cloud.user(); return u && !u.is_anonymous ? u.id : null; },
  slotOf(k: any) { const p = SaveSystem.parse(k); return !p ? null : p.fz ? 'fz' : 'c-' + p.cid; },
  // 이 저장의 주인 (SaveSystem 요약에 둔다). 없으면 아직 어느 계정에도 안 묶인 저장
  owner(k: string) { const m = SaveSystem.metas()[k]; return m ? m.uid || null : null; },
  claim(k: any, uid: any) { const M = SaveSystem.metas(); if (M[k] && M[k].uid !== uid) { M[k].uid = uid; SaveSystem.metaSave(); } },
  mine(k: string) { const o = this.owner(k), me = this.uid(); return !!me && (!o || o === me); },
  async token() {
    const sb = await $.Cloud.sb(); if (!sb) return null;
    const { data } = await sb.auth.getSession(); const s = data && data.session;
    return s && s.user && !s.user.is_anonymous ? s.access_token : null;
  },
  async req(path: any, opt: any = {}) {
    const tok = await this.token(); if (!tok) throw new Error('login');
    const r = await fetch(this.base() + path, { ...opt, headers: { ...(opt.headers || {}), Authorization: 'Bearer ' + tok } });
    if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || 'http' + r.status); }
    return r;
  },
  async pack(d: any) {
    const j = JSON.stringify(d);
    if (typeof CompressionStream !== 'undefined') return new Blob([new Uint8Array([71]), await new Response(new Blob([j]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()]);
    return new Blob([new Uint8Array([76]), $.LZString.compressToUint8Array(j)]);
  },
  async unpack(buf: any) {
    const b = new Uint8Array(buf), body = b.subarray(1);
    if (b[0] === 71) return JSON.parse(await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
    if (b[0] === 76) return JSON.parse($.LZString.decompressFromUint8Array(body));
    throw new Error('format');
  },
  async list() { return (await (await this.req('?ns=' + this.ns())).json()).saves || []; },
  async up(k: any) {
    const d = Store.get(k), slot = this.slotOf(k), me = this.uid(); if (!d || !d.state || !slot || !me || !this.mine(k)) return false;
    const meta: Dict = { k, label: d.label, date: d.date, savedAt: d.savedAt, team: d.team && d.team.short, fantasy: !!d.fantasy };
    await this.req(`/${this.ns()}/${slot}`, { method: 'PUT', body: await this.pack(d), headers: { 'Content-Type': 'application/octet-stream', 'X-Save-Meta': encodeURIComponent(JSON.stringify(meta)) } });
    this.claim(k, me); this._last[slot] = Date.now();
    const t = this.tombs(); if (t[me] && t[me][slot]) { delete t[me][slot]; this.setTombs(t); }   // 같은 칸에 새로 올렸으면 지울 표시도 없앤다
    return true;
  },
  // 계정 칸을 받아 원래 키 그대로 이 기기에 넣는다
  async down(s: any) {
    const d = await this.unpack(await (await this.req(`/${this.ns()}/${s.slot}`)).arrayBuffer());
    if (!d || !d.state) return null;
    const want = s.meta && s.meta.k, k = want && this.slotOf(want) === s.slot ? want : s.slot === 'fz' ? SaveSystem.FZ : SaveSystem.ckey(SaveSystem.cid(d.state), 'main');
    if (!SaveSystem.put(k, d, true)) return null;
    this.claim(k, this.uid()); return k;
  },
  // 이 기기의 저장: 커리어마다 가장 최근 것 + 판타지
  local() {
    const out = SaveSystem.careers().map((c: any) => ({ k: c.last.k, slot: 'c-' + c.cid, d: c.last.d }));
    const f = SaveSystem.fantasy(); if (f) out.unshift({ k: SaveSystem.FZ, slot: 'fz', d: f });
    return out;
  },
  // 계정 ↔ 이 기기 맞추기
  sync() {
    if (this._sync) return this._sync;
    this._sync = (async () => {
      if (!this.ok()) return;
      const me = this.uid(), live = $.App.careerActive ? ($.App.state.fantasy ? 'fz' : 'c-' + SaveSystem.cid()) : null;   // 지금 하고 있는 판은 받지 않는다 (덮어쓰면 진행이 사라진다)
      this.state = 'sync';
      const tb = this.tombs()[me] || {};
      for (const s of Object.keys(tb)) { try { await this.req(`/${this.ns()}/${s}`, { method: 'DELETE' }); const u = this.tombs(); delete u[me][s]; this.setTombs(u); } catch (e: any) {} }
      let C: any; try { C = (await this.list()).filter((s: any) => !(this.tombs()[me] || {})[s.slot]); } catch (e: any) { this.state = 'err'; console.warn('[cloudsave] 목록', e.message); return; }
      // 이 기기의 안 묶인 판타지(비로그인으로 한 것)는 계정에 판타지가 있으면 덮어쓰지 않고 보관해 둔다 (로그아웃하면 다시 나온다)
      if (live !== 'fz' && C.some((s: any) => s.slot === 'fz') && SaveSystem.has(SaveSystem.FZ) && !this.owner(SaveSystem.FZ)) SaveSystem.stash('_');
      const L = this.local(), byL = Object.fromEntries(L.map((x: any) => [x.slot, x])); let got = 0, put = 0;
      for (const s of C) {
        const x = byL[s.slot], cAt = (s.meta && s.meta.savedAt) || '';
        if (s.slot === live) continue;
        if (x && (x.d.savedAt || '') === cAt) { if (this.mine(x.k)) this.claim(x.k, me); continue; }
        if (x && !(cAt > (x.d.savedAt || '') && this.mine(x.k))) continue;   // 이 기기가 더 최근이거나 다른 계정의 저장
        try { if (await this.down(s)) got++; } catch (e: any) { console.warn('[cloudsave] 받기', s.slot, e.message); }
      }
      const cs = Object.fromEntries(C.map((s: any) => [s.slot, s]));
      for (const x of L) {
        if (!this.mine(x.k)) continue;
        const c = cs[x.slot], cAt = (c && c.meta && c.meta.savedAt) || '';
        if (!c && this.owner(x.k)) continue;   // 계정에 올렸던 것이 계정에 없으면 다른 기기에서 지운 것 — 되살리지 않는다 (이 기기 것은 그대로 둔다)
        if (!c || (x.d.savedAt || '') > cAt) { try { if (await this.up(x.k)) put++; } catch (e: any) { console.warn('[cloudsave] 올리기', x.slot, e.message); } }
      }
      this.state = 'ok'; this._uid = me;
      if (got && !$.App.careerActive && $.App.current && $.App.current.id === 'screen-title' && $.Screens.title && $.Screens.title.enter) $.Screens.title.enter();
      if (got || put) console.info(`[cloudsave] 계정과 맞춤: 받음 ${got} · 올림 ${put}`);
      if (got) $.UI.toast(`계정에 있던 저장 ${got}개를 불러왔습니다`, 3000);
    })().finally(() => { this._sync = null; });
    return this._sync;
  },
  // 이 기기에서 지운 저장은 계정에서도 지운다 (연결이 안 되면 기억해 두었다가 다음에 맞출 때)
  TOMB: 'lm27.cloudDel',
  tombs() { try { return JSON.parse(localStorage.getItem(this.TOMB) || '{}') || {}; } catch (e: any) { return {}; } },
  setTombs(t: any) { try { localStorage.setItem(this.TOMB, JSON.stringify(t)); } catch (e: any) {} },
  forget(slot: any) {
    const me = this.uid(); if (!me) return; const t = this.tombs(); (t[me] ||= {})[slot] = 1; this.setTombs(t);
    clearTimeout(this._timer[slot]); delete this._pend[slot];
    this.req(`/${this.ns()}/${slot}`, { method: 'DELETE' }).then(() => { const u = this.tombs(); if (u[me]) { delete u[me][slot]; this.setTombs(u); } }).catch(() => {});
  },
  // SaveSystem.put 뒤에 불린다
  queue(k: string) {
    if (k === 'lm27.resume' || !this.ok() || !this.mine(k)) return;
    const slot = this.slotOf(k); if (!slot) return;
    this._pend[slot] = k; clearTimeout(this._timer[slot]);
    this._timer[slot] = setTimeout(() => this.flush(slot), Math.max(3000, (this._last[slot] || 0) + this.GAP - Date.now()));
  },
  flush(only: any) {
    Object.keys(this._pend).filter((s) => !only || s === only).forEach((s) => {
      const k = this._pend[s]; delete this._pend[s]; clearTimeout(this._timer[s]);
      this.up(k).catch((e: any) => { console.warn('[cloudsave] 올리기', e.message); if (e.message !== 'login') { this._pend[s] ||= k; this._timer[s] = setTimeout(() => this.flush(s), 30000); } });
    });
  },
};

// js/save.js 자리
export function install1() {
// 화면이 가려질 때(앱 전환 · 새로고침 직전 · 탭 닫기) 바로 저장, 날짜가 넘어갈 때는 20초에 한 번까지
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') SaveSystem.keep(true); });
window.addEventListener('pagehide', () => SaveSystem.keep(true));
document.addEventListener('DOMContentLoaded', () => { if (typeof $.Engine !== 'undefined') $.Engine.on(() => SaveSystem.keep(false)); });   // save.js가 engine.js보다 먼저 읽힌다
}
// js/backup.js 자리
export function install2() {

}
// js/cloudsave.js 자리
export function install3() {
// 로그인 상태가 바뀌면(로그인 · 게임을 열 때 세션 복구) 계정과 맞춘다
if (typeof $.Cloud !== 'undefined' && $.Cloud.sub) $.Cloud.sub(() => { const me = CloudSave.uid(); if (me && me !== CloudSave._uid) setTimeout(() => CloudSave.sync(), 300); if (!me) CloudSave._uid = null; });
// 계정이 바뀌면(로그아웃 · 다른 계정) 그 계정의 저장만 보이게: 게임 중이면 지금 진행을 저장하고 처음 화면으로, 처음 화면이면 목록을 다시 그린다
if (typeof $.Cloud !== 'undefined' && $.Cloud.sub) { let was = SaveSystem.acct(); $.Cloud.sub(() => {
  const now = SaveSystem.acct(); if (now === was) return; was = now;
  if ($.App.careerActive) {
    try { SaveSystem.fz() ? SaveSystem.commit() : SaveSystem.save('auto'); CloudSave.flush(); } catch (e: any) { console.warn('[save] 계정 변경', e); }
    try { sessionStorage.removeItem(SaveSystem.TAB); } catch (e: any) {}
    $.UI.toast('계정이 바뀌어 처음 화면으로 돌아갑니다 — 저장은 그 계정에 남아 있습니다', 3000); setTimeout(() => location.reload(), 1500); return;
  }
  SaveSystem.fzSwap();
  if ($.App.current && $.App.current.id === 'screen-title' && $.Screens.title && $.Screens.title.enter) $.Screens.title.enter();
}); }
// 화면을 벗어날 때 남은 것 바로 올리기
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') CloudSave.flush(); });
}
// js/keepsave.js 자리
export function install4() {
// 중요한 순간마다 이어하기 사본 저장 (2.0.4): 강제 새로고침(휴대폰 메모리 부족 등)이 와도 방금 한 일이 남게
//   평소 저장(20초마다 · 화면이 가려질 때 — js/save.js)은 그대로 두고, 아래 순간이 끝나면 바로 한 번 더 남긴다 (SaveSystem.keep(true))
//   · 날짜 진행이 끝났을 때(멈춘 날까지)   · 경기(세트) 시작   · 코치에게 맡긴 경기 결과   · 선수 영입 · 재계약 확정   · 바이아웃 · 이적 완료
//   경기(세트마다) · 스크림 끝은 js/live.js · js/scrim.js가 이미 저장한다. 판타지는 keep이 하나뿐인 저장 칸에 바로 쓴다
(() => {
  const keep = () => setTimeout(() => { try { SaveSystem.keep(true); } catch (e: any) { console.warn('[keep]', e); } }, 0);   // 감싼 처리 · 뒤따르는 기록이 다 끝난 뒤
  const after = (o: any, name: string) => {
    if (!o || typeof o[name] !== 'function') return;
    const f = o[name];
    o[name] = function (...a: any[]) { const r = f.apply(this, a); if (r && typeof r.then === 'function') r.then(keep, () => {}); else keep(); return r; };
  };
  if (typeof $.Engine !== 'undefined') after($.Engine, 'continue');
  if (typeof $.Season !== 'undefined') after($.Season, 'delegateAsync');
  if (typeof $.Neg !== 'undefined') after($.Neg, 'finish');
  if (typeof $.Transfer !== 'undefined') { after($.Transfer, 'complete'); after($.Transfer, 'sell'); }
  if (typeof $.Live !== 'undefined') after($.Live, 'start');   // 경기(세트) 시작: 밴픽 · 전술 확정 상태를 남긴다
})();

// 경기를 보던 중 강제 새로고침되면 (2.0.4): 보던 세트를 처음부터 다시 시작하지 않고, 보던 시각까지 빠르게 계산해 그 자리부터 이어서 보여 준다
//   경기 계산은 밴픽 · 전술이 같으면 언제나 같은 결과라(시드가 밴픽 id), 같은 경기를 그 시각까지 다시 돌리면 같은 장면이 된다
//   보던 시각은 이 탭(sessionStorage)에만 1초마다 남긴다. 세트가 끝나면 지운다 (세트 결과는 js/live.js가 저장)
//   경기 중 직접 바꾼 지시가 있으면 그 이후 장면은 조금 달라질 수 있다 (지시는 다시 적용되지 않음)
(() => {
  if (typeof $.Live === 'undefined') return;
  const KEY = 'lm27.liveT';
  const get = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e: any) { return null; } };
  const put = (v: any) => { try { v ? sessionStorage.setItem(KEY, JSON.stringify(v)) : sessionStorage.removeItem(KEY); } catch (e: any) {} };
  const adv0 = $.Live.advance;
  $.Live.advance = function (dt: number) {
    const r = adv0.call(this, dt), g = this.g, S = g && g.S;
    if (S && S.id) { if (g.over) { if (this._ltK) { put(null); this._ltK = null; } } else if (!this._ltA || performance.now() - this._ltA > 1000) { this._ltA = performance.now(); this._ltK = S.id; put({ id: S.id, game: S.game, t: g.t }); } }
    return r;
  };
  const render0 = $.Live.render;
  $.Live.render = function (el: HTMLElement) {
    const S = $.App.state.draft, L = get();
    if (!this.g && S && L && L.id === S.id && L.game === S.game && L.t > 0 && !(S.series && (S.series.games || []).find((x: any) => x.game === S.game && x.result))) {
      try {
        $.Draft.useTac(S); const g = $.Sim.create(S, S.game); let n = 0;
        while (!g.over && g.t < L.t && n++ < 4000) $.Sim.step(g);
        if (!g.over) { this.g = g; this.speed = this.prefSpeed(); this.feedSeen = 0; this.banners = []; $.UI.toast('보던 경기를 이어서 보여 줍니다', 2600); }
        else put(null);
      } catch (e: any) { console.warn('[live] 이어 보기', e); this.g = null; put(null); }
    }
    return render0.call(this, el);
  };
})();
}
