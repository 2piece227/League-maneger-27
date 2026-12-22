// AP26 (ALL-PRO 26) 선수 투표 — Supabase (supabase/migrations/20261207010000_ap26_vote.sql)
//   라인별 1~3명 · 계정(익명) 하나에 한 표 · 마감 전까지 바꿀 수 있다
//   투표한 계정은 AP26 출시 때 판타지에서 AP26 카드 1장을 무작위로 받는다 (Vote.voted()로 확인)
const Vote = {
  ROLES: ['TOP', 'JGL', 'MID', 'BOT', 'SUP'], MAX: 3,
  END: '2026-12-23T00:00:00+09:00', END_KO: '12월 23일(수) 0시',   // 화면에서 막는 시각 · 표시 (서버 마감은 ap26_open())
  sel: null, role: 'TOP', q: '', mine: null, _el: null,
  on() { return typeof Cloud !== 'undefined' && Cloud.on(); },
  open() { return new Date() < new Date(this.END); },
  cands(r) { return Packs.pool().live.filter(c => !c.cl && c.role === r).sort((a, b) => b.ovr - a.ovr || a.name.localeCompare(b.name)); },
  // 예시 카드: AP26 테두리 · 배경 (실제 AP26 카드 디자인의 시안)
  // AP26 카드 시안 (1위 · 금 사인): 금 테두리 틀 + 누끼 + 사인 + 국기 · 팀 로고 · 리그 · AP26 — 그림은 assets/img/ap26/
  sample(id = 'chovy') {
    const c = Packs.pool().live.find(x => x.id === id) || {}, t = c.team || {}, f = c.nation ? Packs.flagUrl(c.nation, 80) : '';
    const A = 'assets/img/ap26/';
    return `<div class="ap-card gold" style="background-image:url('${A}frame-gold.webp')">
      <img class="ap-pl" src="${A}chovy.webp" alt=""><i class="ap-fade"></i>
      <img class="ap-sig" src="${A}sig-chovy-gold.webp" alt="">
      <div class="ap-ovr"><b>102</b><span>${UI.esc(c.role || 'MID')}</span></div>
      <div class="ap-nm">${UI.esc(c.name || 'Chovy')}</div>
      <div class="ap-mt">${f ? `<img class="ap-flag" src="${f}" alt="">` : ''}${t.logo ? `<img class="ap-logo" src="${UI.esc(t.logo)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<b>${UI.esc(c.league || 'LCK')}</b><i>AP26</i></div>
    </div>`;
  },
  async voted() {
    if (!this.on() || !Cloud.user()) return null;
    const sb = await Cloud.sb(); if (!sb) return null;
    const { data } = await sb.from('ap26_votes').select('picks,updated_at').eq('user_id', Cloud.user().id).maybeSingle();
    return data ? { ...data, member: Cloud.member() } : null;
  },
  // 로그인하러 가는 동안 고른 선수를 잃지 않게 (돌아오면 이어서)
  DRAFT: 'lm27.ap26draft',
  keep() { try { localStorage.setItem(this.DRAFT, JSON.stringify(this.sel)); } catch (e) {} },
  async show(back) {
    if (!this.on()) return UI.toast('투표 서버가 아직 연결되지 않았습니다');
    await Packs.load();
    this.sel = Object.fromEntries(this.ROLES.map(r => [r, []])); this.role = 'TOP'; this.q = '';
    let kept = null; if (back) { try { kept = JSON.parse(localStorage.getItem(this.DRAFT) || 'null'); } catch (e) {} }
    try { localStorage.removeItem(this.DRAFT); } catch (e) {}
    UI.modal({ title: 'AP26 올프로 투표', body: `<div class="vt"><div class="vt-load">불러오는 중…</div></div>`, actions: [{ label: '닫기' }] });
    const el = this._el = [...document.querySelectorAll('.modal-back .vt')].pop(); if (!el) return;
    el.closest('.modal').classList.add('vt-modal');
    try { await Cloud.sb(); this.mine = Cloud.user() ? await this.voted() : null; } catch (e) { this.mine = null; }
    const src = kept || (this.mine && this.mine.picks);
    if (src) this.ROLES.forEach(r => { this.sel[r] = (src[r] || []).filter(x => typeof x === 'string').slice(0, this.MAX); });
    this.draw();
  },
  done() { return this.ROLES.every(r => this.sel[r].length >= 1); },
  draw() {
    const el = this._el; if (!el || !el.isConnected) return;
    const L = this.cands(this.role), q = this.q.trim().toLowerCase(), team = c => c.team ? (c.team.short || c.team.name || '') : '';
    const show = L.filter(c => !q || c.name.toLowerCase().includes(q) || team(c).toLowerCase().includes(q));
    const pick = this.sel[this.role], all = this.ROLES.reduce((s, r) => s + this.sel[r].length, 0);
    const byId = id => Packs.pool().live.find(c => c.id === id);
    el.innerHTML = `
      <div class="vt-hero">
        <div class="vt-card">${this.sample()}</div>
        <div class="vt-txt">
          <b>2026 시즌, 라인별 최고의 선수는?</b>
          <p>라인마다 <b>1~3명</b>을 골라 주세요. 득표 상위 <b>라인별 3명 · 총 15명</b>이 <b>AP26</b> 카드로 판타지 모드에 나옵니다. 왼쪽은 AP26 카드 시안이에요 (예: Chovy).</p>
          <p class="vt-gift">🎁 투표하신 분께는 AP26 출시 때 <b>AP26 카드 1장을 무작위로</b> 드립니다 (판타지 모드 · 로그인 계정당 1번).</p>
          <small>마감 ${this.END_KO} · 디스코드 · 구글 계정 하나에 한 표 · 마감 전까지 바꿀 수 있습니다${this.mine && Cloud.member() ? ' · <b class="vt-ok">✓ 투표 완료 — 다시 고르면 바뀝니다</b>' : ''}</small>
          ${this.mine && !Cloud.member() ? '<p class="vt-warn">이 브라우저에 로그인 없이 한 예전 투표가 있습니다. 집계에는 로그인한 계정의 투표만 들어갑니다 — 아래에서 로그인하면 예전 투표가 그대로 확정됩니다.</p>' : ''}
        </div>
      </div>
      <div class="vt-tabs">${this.ROLES.map(r => `<button data-vr="${r}"${r === this.role ? ' class="on"' : ''}>${G.pos ? G.pos(r) : ''}<span>${r}</span><em class="${this.sel[r].length ? 'ok' : ''}">${this.sel[r].length}/${this.MAX}</em></button>`).join('')}</div>
      <div class="vt-picked">${pick.length ? pick.map(id => { const c = byId(id); return c ? `<button data-vx="${c.id}">${UI.esc(c.name)} <small>${UI.esc(team(c))}</small> ✕</button>` : ''; }).join('') : `<span>${this.role}에서 1~3명을 골라 주세요</span>`}</div>
      <input class="vt-q" placeholder="선수 · 팀 검색" value="${UI.esc(this.q)}" autocomplete="off">
      <div class="vt-grid">${show.map(c => { const on = pick.includes(c.id); return `<button class="vt-p${on ? ' on' : ''}" data-vp="${c.id}"${!on && pick.length >= this.MAX ? ' disabled' : ''}>
        <span class="vt-ph">${c.photo ? `<img src="${UI.esc(c.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<i>${UI.esc(c.name.slice(0, 1))}</i></span>
        <b>${UI.esc(c.name)}</b><small>${G.team ? G.team(c.team, 'xs') : ''}${UI.esc(team(c))} · ${UI.esc(c.league)}</small>${on ? '<em>✓</em>' : ''}</button>`; }).join('') || '<div class="vt-load">검색 결과가 없습니다</div>'}</div>
      <div class="vt-foot"><span>${all}명 선택 · ${this.ROLES.filter(r => !this.sel[r].length).map(r => r).join(' · ') || '모든 라인 선택 완료'}${this.ROLES.some(r => !this.sel[r].length) ? ' 남음' : ''}</span>
        ${!this.open() ? '<button class="btn-primary" disabled>마감되었습니다</button>'
          : Cloud.member() ? `<span class="vt-acct">${UI.esc(typeof Ranking !== "undefined" ? Ranking.name() : Cloud.name())} · ${UI.esc(Cloud.via())}</span><button class="btn-primary" data-vs${this.done() ? '' : ' disabled'}>${this.mine ? '투표 바꾸기' : '투표하기'}</button>`
          : `<span class="vt-need">투표는 로그인 후</span>${Cloud.loginBtns('vote')}`}</div>`;
    el.querySelectorAll('[data-vr]').forEach(b => b.onclick = () => { this.role = b.dataset.vr; this.q = ''; this.draw(); });
    el.querySelectorAll('[data-vp]').forEach(b => b.onclick = () => { const id = b.dataset.vp, a = this.sel[this.role], i = a.indexOf(id); if (i >= 0) a.splice(i, 1); else if (a.length < this.MAX) a.push(id); this.draw(); });
    el.querySelectorAll('[data-vx]').forEach(b => b.onclick = () => { const a = this.sel[this.role]; a.splice(a.indexOf(b.dataset.vx), 1); this.draw(); });
    const inp = el.querySelector('.vt-q'); inp.oninput = () => { this.q = inp.value; const p = inp.selectionStart; this.draw(); const n = this._el.querySelector('.vt-q'); n.focus(); n.setSelectionRange(p, p); };
    const sb = el.querySelector('[data-vs]'); if (sb) sb.onclick = () => this.submit(sb);
    el.querySelectorAll('[data-login]').forEach(b => { b.onclick = () => { this.keep(); Cloud.login(b.dataset.login, 'vote'); }; });
  },
  async submit(btn) {
    if (!this.done()) return;
    if (!this.open()) { UI.toast('투표가 마감되었습니다'); return this.draw(); }
    if (!Cloud.member()) return UI.toast('디스코드 또는 구글로 로그인해 주세요');
    btn.disabled = true; btn.textContent = '보내는 중…';
    try {
      await Cloud.call('cast_ap26_vote', { p_picks: this.sel });
      const first = !this.mine || !this.mine.member;
      this.mine = { picks: JSON.parse(JSON.stringify(this.sel)), member: true };
      try { localStorage.setItem('lm27.ap26vote2', '1'); } catch (e) {}
      UI.toast(first ? '투표했습니다! AP26 출시 때 카드 1장을 드려요 🎁' : '투표를 바꿨습니다', 3500);
      this.draw(); this.badge();
    } catch (e) { UI.toast('투표하지 못했습니다: ' + e.message, 4500); btn.disabled = false; btn.textContent = this.mine ? '투표 바꾸기' : '투표하기'; }
  },
  local() { try { return localStorage.getItem('lm27.ap26vote2') === '1'; } catch (e) { return false; } },
  // 마감 안내 (타이틀): 아직 투표하지 않은 사람에게만 기기에서 한 번. 로그인한 계정은 서버 기록으로, 로그인하지 않았으면 이 기기의 투표 표시로 가린다
  //   확인하지 못하면(서버 오류) 띄우지 않는다. 다른 창 · 공지가 닫힌 뒤에 연다
  LASTKEY: 'lm27.ap26last',
  lastSeen() { try { return localStorage.getItem(this.LASTKEY) === '1'; } catch (e) { return true; } },
  async needVote() {
    let had = false; try { had = !!localStorage.getItem('lm27.cloud'); } catch (e) {}
    if (!had && !Cloud.user()) return !this.local();
    const sb = await Cloud.sb(); if (!sb) return false;
    if (!Cloud.member()) return !this.local();
    const { data, error } = await sb.from('ap26_votes').select('user_id').eq('user_id', Cloud.user().id).maybeSingle();
    return !error && !data;
  },
  lastCall() {
    if (this._last || !this.on() || !this.open() || this.lastSeen()) return; this._last = true;
    let n = 0; const T = typeof Screens !== 'undefined' && Screens.title;
    const free = () => !(T && !T.readyAt) && !document.querySelector('.modal-back') && document.body.classList.contains('on-title') && !(typeof Updates !== 'undefined' && Updates.noticeNew());
    const tick = async () => {
      if (!this.open() || ++n > 400) return;
      if (!free()) return setTimeout(tick, 900);
      let need = false; try { need = await this.needVote(); } catch (e) {}
      if (!need) return;
      if (!free()) return setTimeout(tick, 900);
      this.lastNotice();
    };
    setTimeout(tick, 4500);   // 업데이트 노트 · 공지 자동 창이 먼저 뜨게
  },
  lastNotice() {
    try { localStorage.setItem(this.LASTKEY, '1'); } catch (e) {}
    const back = UI.modal({ title: '📢 AP26 투표, 오늘 마감합니다', body: `<div class="ntc">
      <div class="ntc-i"><i>⏰</i><div><b>마감: ${this.END_KO}</b><p>AP26 올프로 투표 마감이 <b>${this.END_KO}</b>로 변경되었습니다. 오늘(22일) 밤 12시가 지나면 투표할 수 없습니다.</p></div></div>
      <div class="ntc-i"><i>🗳</i><div><b>아직 투표하지 않으셨다면 마지막 기회입니다</b><p>라인별 최고의 선수를 1~3명씩 골라 주세요. 디스코드 · 구글 로그인 후 투표할 수 있습니다.</p></div></div>
      <div class="ntc-i"><i>🎁</i><div><b>투표 보상</b><p>투표하신 분께는 AP26 출시 때 AP26 카드 1장을 무작위로 드립니다.</p></div></div></div>`,
      actions: [{ label: '닫기' }, { label: '투표하러 가기', primary: true, onClick: () => { setTimeout(() => this.show(), 50); } }] });
    const m = back.querySelector('.modal'); if (m) m.classList.add('ntc-modal');
  },
  // 타이틀 화면 배너
  banner() {
    if (!this.on() || !this.open()) return '';
    return `<button class="t2-vote" data-vote><span class="t2-vote-ic">🗳</span><span><b>AP26 올프로 투표 ${this.local() ? '<em>참여 완료</em>' : '<em class="new">진행 중</em>'}</b><small>${this.END_KO} 마감 · 출시 때 AP26 카드 1장 받기</small></span><i>›</i></button>`;
  },
  badge() { document.querySelectorAll('.t2-vote').forEach(b => { const n = document.createElement('div'); n.innerHTML = this.banner(); const x = n.firstElementChild; if (x) b.replaceWith(x); }); },
};
