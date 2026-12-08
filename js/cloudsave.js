// 클라우드 세이브: 로그인(디스코드 · 구글)한 계정에 세이브를 올려 두고 다른 기기 · 브라우저에서 받는다
//   서버: lm27.party 워커(worker.js의 cloudSave) → R2 버킷. 계정마다 칸 8개 (판타지 1 + 커리어마다 1, 가장 최근 저장)
//   관리자 빌드(github.io 숨김 경로)는 'dev', 그 밖(lm27.party · 라이브 복사본)은 'live' — 개발 중인 세이브가 라이브 게임에 섞이지 않게
//   파일: 'G' + gzip(JSON) (CompressionStream이 없는 브라우저는 'L' + LZString 바이트)
//   자동 올리기(기기마다 켜고 끔): 저장할 때 같은 칸은 5분에 한 번까지 조용히 올린다
const CloudSave = {
  AUTO: 'lm27.cloudAuto', GAP: 5 * 60 * 1000,
  _last: {}, _timer: {}, _list: null,
  ns() { return /github\.io$/.test(location.hostname) && !window.LM_COPY ? 'dev' : /^(localhost|127\.)/.test(location.hostname) ? 'dev' : 'live'; },
  base() { return /(^|\.)lm27\.party$|\.workers\.dev$/.test(location.hostname) ? location.origin + '/api/save' : 'https://lm27.party/api/save'; },
  ok() { return typeof Cloud !== 'undefined' && Cloud.on() && Cloud.member(); },
  auto() { try { return localStorage.getItem(this.AUTO) === '1'; } catch (e) { return false; } },
  setAuto(v) { try { localStorage.setItem(this.AUTO, v ? '1' : '0'); } catch (e) {} },
  // 저장 키 ↔ 클라우드 칸
  slotOf(k) { const p = SaveSystem.parse(k); return !p ? null : p.fz ? 'fz' : 'c-' + p.cid; },
  async token() {
    const sb = await Cloud.sb(); if (!sb) return null;
    const { data } = await sb.auth.getSession(); const s = data && data.session;
    return s && s.user && !s.user.is_anonymous ? s.access_token : null;
  },
  async req(path, opt = {}) {
    const tok = await this.token(); if (!tok) throw new Error('로그인이 필요합니다');
    const r = await fetch(this.base() + path, { ...opt, headers: { ...(opt.headers || {}), Authorization: 'Bearer ' + tok } });
    if (!r.ok) {
      const e = await r.json().catch(() => ({}));
      throw new Error({ full: `클라우드 칸이 가득 찼습니다 (최대 ${e.max || 8}개). 안 쓰는 칸을 지워 주세요`, big: '저장이 너무 커서 올리지 못했습니다', login: '로그인이 만료됐습니다. 다시 로그인해 주세요', off: '클라우드 저장소가 아직 준비되지 않았습니다', none: '클라우드에 그 저장이 없습니다' }[e.error] || `서버 오류 (${r.status})`);
    }
    return r;
  },
  async pack(d) {
    const j = JSON.stringify(d);
    if (typeof CompressionStream !== 'undefined') {
      const z = await new Response(new Blob([j]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
      return new Blob([new Uint8Array([71]), z]);   // 'G'
    }
    return new Blob([new Uint8Array([76]), LZString.compressToUint8Array(j)]);   // 'L'
  },
  async unpack(buf) {
    const b = new Uint8Array(buf), body = b.subarray(1);
    if (b[0] === 71) return JSON.parse(await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
    if (b[0] === 76) return JSON.parse(LZString.decompressFromUint8Array(body));
    throw new Error('알 수 없는 저장 형식');
  },
  async list(force) {
    if (!force && this._list && Date.now() - this._list.at < 15000) return this._list.v;
    const v = await (await this.req('?ns=' + this.ns())).json();
    this._list = { at: Date.now(), v }; return v;
  },
  // 이 기기의 저장 하나(k)를 올린다
  async up(k) {
    const d = Store.get(k), slot = this.slotOf(k); if (!d || !d.state || !slot) throw new Error('올릴 저장이 없습니다');
    const meta = { label: d.label, date: d.date, savedAt: d.savedAt, team: d.team && d.team.short, fantasy: !!d.fantasy };
    await this.req(`/${this.ns()}/${slot}`, { method: 'PUT', body: await this.pack(d), headers: { 'Content-Type': 'application/octet-stream', 'X-Save-Meta': encodeURIComponent(JSON.stringify(meta)) } });
    this._last[slot] = Date.now(); this._list = null; return true;
  },
  // 클라우드 칸을 받아 이 기기에 넣는다 → 저장 키
  async down(slot) {
    const d = await this.unpack(await (await this.req(`/${this.ns()}/${slot}`)).arrayBuffer());
    if (!d || !d.state) throw new Error('저장 내용이 비어 있습니다');
    const k = slot === 'fz' ? SaveSystem.FZ : SaveSystem.ckey(SaveSystem.cid(d.state), 'cloud');
    if (!SaveSystem.put(k, d)) throw new Error('기기 저장 공간이 부족합니다');
    return k;
  },
  async del(slot) { await this.req(`/${this.ns()}/${slot}`, { method: 'DELETE' }); this._list = null; },
  // SaveSystem.put 뒤에 불린다: 자동 올리기 (같은 칸 5분에 한 번 · 마지막 것만)
  queue(k) {
    if (!this.auto() || !this.ok() || k === 'lm27.resume') return;
    const slot = this.slotOf(k), p = SaveSystem.parse(k); if (!slot || (p && p.tag === 'cloud')) return;   // 방금 받은 것은 다시 올리지 않는다
    clearTimeout(this._timer[slot]);
    const wait = Math.max(8000, (this._last[slot] || 0) + this.GAP - Date.now());
    this._timer[slot] = setTimeout(() => { this.up(k).catch(e => console.warn('[cloudsave] 자동 올리기', e.message)); }, wait);
  },
  // 이 기기의 저장 목록: 커리어마다 가장 최근 것 + 판타지
  local() {
    const out = SaveSystem.careers().map(c => ({ k: c.last.k, slot: 'c-' + c.cid, d: c.last.d }));
    const f = typeof SaveSystem.fantasy === 'function' && SaveSystem.fantasy(); if (f) out.unshift({ k: SaveSystem.FZ, slot: 'fz', d: f });
    return out;
  },
  when(iso) { return iso ? SaveSystem.when(iso) : '-'; },
  row(name, sub, btns) { return `<div class="cs-row"><div class="cs-t"><b>${name}</b><small>${sub}</small></div><div class="cs-b">${btns}</div></div>`; },
  async open() {
    const back = UI.modal({ title: '클라우드 세이브', body: '<div class="cs-wrap"><p class="cs-dim">불러오는 중…</p></div>', actions: [{ label: '닫기' }] });
    back.querySelector('.modal').classList.add('cs-modal');
    this.draw(back.querySelector('.cs-wrap'));
  },
  async draw(el) {
    if (!el.isConnected) return;
    const head = `<p class="cs-p">로그인한 계정에 세이브를 올려 두면 다른 기기 · 브라우저에서 같은 계정으로 로그인해 이어서 할 수 있습니다.${this.ns() === 'dev' ? ' <b>관리자 빌드</b> 세이브는 라이브 게임과 따로 보관됩니다.' : ''}</p>`;
    if (typeof Cloud === 'undefined' || !Cloud.on()) { el.innerHTML = head + '<p class="cs-dim">온라인 기능이 꺼져 있습니다.</p>'; return; }
    await Cloud.sb();
    if (!Cloud.member()) { el.innerHTML = head + `<div class="cs-login"><p>디스코드 · 구글로 로그인하면 쓸 수 있습니다.</p>${Cloud.loginBtns('save')}</div>`; Cloud.bindLogin(el); return; }
    let R; try { R = await this.list(true); } catch (e) { el.innerHTML = head + `<p class="cs-err">${UI.esc(e.message)}</p>`; return; }
    const C = Object.fromEntries((R.saves || []).map(s => [s.slot, s])), L = this.local(), mine = new Set(L.map(x => x.slot));
    const nm = (d, slot) => UI.esc(((d && d.label) || (slot === 'fz' ? '판타지' : '커리어')).slice(0, 60));
    const newer = (a, b) => (a || '') > (b || '');
    el.innerHTML = head + `
      <label class="cs-auto"><input type="checkbox" id="cs-auto" ${this.auto() ? 'checked' : ''}> 저장할 때 자동으로 올리기 <small>(이 기기 · 같은 칸은 5분에 한 번)</small></label>
      <h4>이 기기 <small>${UI.esc(Cloud.name())} · ${UI.esc(Cloud.via())}</small></h4>
      ${L.length ? L.map(x => { const c = C[x.slot], cm = c && c.meta, st = !c ? '클라우드에 없음' : newer(x.d.savedAt, cm && cm.savedAt) ? '이 기기가 더 최근' : newer(cm && cm.savedAt, x.d.savedAt) ? '클라우드가 더 최근' : '클라우드와 같음';
        return this.row(nm(x.d, x.slot), `${UI.esc(x.d.date || '')} · ${this.when(x.d.savedAt)} 저장 · ${st}`, `<button class="btn-primary sm" data-up="${UI.esc(x.k)}">올리기</button>`); }).join('') : '<p class="cs-dim">이 기기에 저장이 없습니다.</p>'}
      <h4>클라우드 <small>${(R.saves || []).length} / ${R.max || 8}칸</small></h4>
      ${(R.saves || []).length ? R.saves.sort((a, b) => ((b.meta || {}).savedAt || '').localeCompare((a.meta || {}).savedAt || '')).map(s => { const m = s.meta || {};
        return this.row(nm(m, s.slot), `${UI.esc(m.date || '')} · ${this.when(m.savedAt)} 저장 · ${(s.size / 1048576).toFixed(1)}MB${mine.has(s.slot) ? '' : ' · 이 기기에 없음'}`, `<button class="btn-primary sm" data-down="${UI.esc(s.slot)}">받아서 이어하기</button><button class="btn-ghost sm" data-del="${UI.esc(s.slot)}">지우기</button>`); }).join('') : '<p class="cs-dim">올린 저장이 없습니다.</p>'}`;
    const au = el.querySelector('#cs-auto'); au.onchange = () => { this.setAuto(au.checked); UI.toast(au.checked ? '저장할 때 클라우드에 자동으로 올립니다' : '자동 올리기를 껐습니다'); };
    const busy = async (b, fn) => { const all = el.querySelectorAll('button'); all.forEach(x => { x.disabled = true; }); const t = b.textContent; b.textContent = '…'; try { await fn(); } catch (e) { UI.toast(e.message, 4000); } b.textContent = t; all.forEach(x => { x.disabled = false; }); };
    el.querySelectorAll('[data-up]').forEach(b => b.onclick = () => busy(b, async () => {
      const x = L.find(y => y.k === b.dataset.up), c = C[x.slot];
      if (c && newer(c.meta && c.meta.savedAt, x.d.savedAt) && !confirm('클라우드 저장이 더 최근입니다. 이 기기의 저장으로 덮어쓸까요?')) return;
      await this.up(b.dataset.up); UI.toast('클라우드에 올렸습니다'); this.draw(el);
    }));
    el.querySelectorAll('[data-down]').forEach(b => b.onclick = () => busy(b, async () => {
      const s = b.dataset.down, x = L.find(y => y.slot === s), c = C[s];
      if (x && newer(x.d.savedAt, c.meta && c.meta.savedAt) && !confirm('이 기기의 저장이 더 최근입니다. 클라우드 저장을 받아서 이어할까요? (이 기기의 저장은 따로 남습니다)')) return;
      if (s === 'fz' && x && !confirm('판타지는 저장이 하나뿐이라, 이 기기의 판타지 진행을 클라우드 것으로 바꿉니다. 계속할까요?')) return;
      const k = await this.down(s); UI.toast('받았습니다. 이어서 시작합니다');
      document.querySelectorAll('.modal-back').forEach(m => m.remove());
      SaveSystem.load(k);
    }));
    el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => busy(b, async () => {
      if (!confirm('클라우드에서 이 저장을 지울까요? (이 기기의 저장은 그대로)')) return;
      await this.del(b.dataset.del); UI.toast('지웠습니다'); this.draw(el);
    }));
  },
};
