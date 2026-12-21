// 세이브 백업: 모든 저장(커리어 · 판타지 슬롯 · 자동 저장)과 설정을 파일 하나(또는 복사용 코드)로 내보내고 다른 주소 · 기기에서 가져온다
//   저장은 브라우저 안에 주소별로 남아서, 사이트 주소를 옮기거나 기기를 바꾸면 따라오지 않는다 — 그때 쓰는 통로
//   형식: 'LM27B1:' + LZString.compressToBase64(JSON{ app, v, at, from, items: { 키: { j: 값 } | { r: 원문 } } })
//   새로고침 대비 사본(lm27.resume)은 넣지 않는다. 가져오면 백업에 든 칸만 덮어쓰고 나머지 칸은 그대로 둔다
const Backup = {
  PRE: 'LM27B1:',
  SKIP: ['lm27.resume', 'lm27.tab', 'lm27.pending', 'lm27.saveMeta', 'lm27.fzSetup'],
  keys() {
    const s = new Set();
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('lm27.')) s.add(k); } } catch (e) {}
    if (typeof BigStore !== 'undefined' && BigStore.ok) Object.keys(BigStore.cache).forEach(k => { if (k.startsWith('lm27.')) s.add(k); });
    // 로그인 정보(lm27.cloud…)는 넣지 않는다 (백업 코드로 남의 계정에 들어가지 않게) · 다른 계정에 묶인 저장 · 보관 칸도 빼고 지금 계정 것만
    const S = typeof SaveSystem !== 'undefined' ? SaveSystem : null;
    return [...s].filter(k => !this.SKIP.includes(k) && !k.startsWith('lm27.cloud') && k !== 'lm27.login' && !(S && (k.startsWith(S.STASH) || (S.parse(k) && !S.visible(k))))).sort();
  },
  raw(k) { return Store.big(k) && BigStore.ok ? BigStore.cache[k] ?? null : localStorage.getItem(k); },
  collect() {
    const items = {};
    this.keys().forEach(k => { const v = Store.get(k); if (v != null) items[k] = { j: v }; else { const r = this.raw(k); if (r != null) items[k] = { r }; } });
    return { app: 'LM27', v: 1, at: new Date().toISOString(), from: location.host, items };
  },
  encode(o) { return this.PRE + LZString.compressToBase64(JSON.stringify(o)); },
  decode(text) {
    const t = String(text || '').trim().replace(/\s+/g, ''); if (!t.startsWith(this.PRE)) return null;
    try { const o = JSON.parse(LZString.decompressFromBase64(t.slice(this.PRE.length))); return o && o.app === 'LM27' && o.items ? o : null; } catch (e) { return null; }
  },
  // 백업에 든 저장 목록 (화면 표시용)
  slots(o) {
    // 예전 형식(슬롯 1~3 · auto · f1~f3 · fauto)도 그대로 읽힌다 — 불러온 뒤 SaveSystem.migrate가 새 칸으로 옮긴다
    const name = k => { const s = k.slice('lm27.save.'.length), p = SaveSystem.parse(k);
      if (p && p.fz) return '판타지'; if (p && p.cid) return '커리어 · ' + (SaveSystem.TAG[p.tag] || p.tag);
      const fz = s.startsWith('f'), b = fz ? s.slice(1) : s; return `${fz ? '판타지' : '커리어'} ${b === 'auto' ? '자동 저장' : '슬롯 ' + b}`; };
    return Object.keys(o.items).filter(k => k.startsWith('lm27.save.')).sort().map(k => { const d = (o.items[k] || {}).j || {}; return { k, name: name(k), label: d.label || '', date: d.date || '' }; });
  },
  file() { const d = new Date(), p = n => String(n).padStart(2, '0'); return `lm27-backup-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.lm27`; },
  download(text) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = this.file();
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  },
  async copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
    try { const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; }
  },
  // 가져오기: 백업에 든 키만 덮어쓴다. 큰 저장은 IndexedDB에 다 쓴 뒤 돌아온다
  async write(o) {
    let n = 0;
    for (const [k, x] of Object.entries(o.items)) {
      if (!k.startsWith('lm27.') || this.SKIP.includes(k)) continue;
      if ('j' in x) {
        if (Store.big(k) && BigStore.ok) { const s = Store.pack(x.j); if (!(await BigStore.put(k, s))) return -1; BigStore.cache[k] = s; try { localStorage.removeItem(k); } catch (e) {} }
        else if (!Store.set(k, x.j)) return -1;
      } else { try { localStorage.setItem(k, x.r); } catch (e) { return -1; } }
      n++;
    }
    try { localStorage.removeItem(SaveSystem.META); } catch (e) {} SaveSystem._meta = null; SaveSystem._mig = 0;   // 저장 목록 요약은 다시 만든다
    return n;
  },

  // ---------- 화면 ----------
  open() {
    const n = this.keys().filter(k => k.startsWith('lm27.save.')).length;
    const back = UI.modal({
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
    const $q = s => root.querySelector(s), inp = $q('input[type=file]');
    root.addEventListener('click', async e => {
      const b = e.target.closest('[data-b]'); if (!b) return;
      const k = b.dataset.b;
      if (k === 'file') { this.download(this.encode(this.collect())); UI.toast('백업 파일을 내려받았습니다'); }
      if (k === 'code') UI.toast(await this.copy(this.encode(this.collect())) ? '백업 코드를 복사했습니다. 메모장 등에 붙여 넣어 두세요' : '복사하지 못했습니다. 파일로 내보내기를 써 주세요', 4000);
      if (k === 'pick') inp.click();
      if (k === 'paste') this.confirm($q('.bk-ta').value);
    });
    inp.onchange = () => { const f = inp.files && inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => this.confirm(r.result); r.readAsText(f); inp.value = ''; };
  },
  confirm(text) {
    const o = this.decode(text); if (!o) { UI.toast('LM 27 백업이 아닙니다. 파일이나 코드를 다시 확인해 주세요', 4000); return; }
    const L = this.slots(o), mine = new Set(this.keys());
    const rows = L.map(x => `<li><b>${x.name}</b> ${UI.esc(x.label)}${x.date ? ` <small>${x.date}</small>` : ''}${mine.has(x.k) ? ' <em>덮어씀</em>' : ''}</li>`).join('');
    UI.modal({
      title: '백업 가져오기',
      body: `<p class="bk-p">${o.at ? new Date(o.at).toLocaleString() + ' · ' : ''}${UI.esc(o.from || '')}에서 내보낸 백업입니다.</p>
        ${L.length ? `<ul class="bk-list">${rows}</ul>` : '<p class="bk-dim">세이브는 없고 설정만 들어 있습니다.</p>'}
        <p class="bk-p">백업에 든 칸만 바뀌고, 나머지 칸은 그대로입니다. <b>덮어씀</b> 표시가 있는 칸은 이 기기의 저장이 사라집니다.${App.careerActive ? ' 가져오면 메인 화면으로 돌아가니, 지금 진행은 먼저 저장해 두세요.' : ''}</p>`,
      actions: [{ label: '취소' }, { label: '가져오기', primary: true, onClick: async () => {
        const n = await this.write(o);
        if (n < 0) { UI.toast('저장 공간이 부족해 가져오지 못했습니다', 5000); return; }
        UI.toast(`가져왔습니다 (${n}개). 다시 불러옵니다…`, 2500);
        try { sessionStorage.removeItem(SaveSystem.TAB); sessionStorage.removeItem(SaveSystem.PENDING); sessionStorage.setItem('lm27.toTitle', '1'); } catch (e) {}
        setTimeout(() => { App.careerActive = false; location.reload(); }, 900);
      } }],
    });
  },
};
