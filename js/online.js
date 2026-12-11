// 판타지 온라인 대련 (베타): 방 코드로 둘이 들어와 1P · 2P 준비 → 방장이 룰 → 메타 확인 → 밴픽 → 같은 시드로 두 화면이 같은 경기를 같이 본다
//   서버: worker.js의 Room (Cloudflare Durable Object) — 방 상태 · 채팅만 들고, 밴픽 · 관전 조작은 번호를 매겨 그대로 전달한다
//   lm27.party에서만 된다 (github.io에는 서버가 없다). 로컬 시험: localStorage 'lm27.oserver' = 'http://127.0.0.1:8787'
//   단계: 1) 방 · 코드 · 대기실 · 준비 · 룰 · 채팅 · 메타 확인 (지금)  2) 밴픽 실시간  3) 경기 같이 보기  4) 결과 · 다음 세트 · 끊김 처리
const Online = {
  ws: null, code: null, slot: 0, room: null, chat: [], meta: null, el: null, tries: 0, want: false, stage: null, chatOpen: false, unread: 0, sub: null,
  RULES: {
    sets: { label: '세트', opts: [[1, '단판'], [3, '3판 2선승'], [5, '5판 3선승']] },
    fearless: { label: '피어리스 드래프트', opts: [[false, '끄기'], [true, '켜기']] },
    enh: { label: '강화 수치', opts: [[true, '적용'], [false, '기본 OVR만']] },
    timer: { label: '픽 제한 시간', opts: [[30, '30초'], [60, '60초'], [0, '없음']] },
  },
  CH: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  me() { let id; try { id = localStorage.getItem('lm27.oid'); } catch (e) {} if (!id) { id = 'u' + Array.from(crypto.getRandomValues(new Uint8Array(10)), b => b.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem('lm27.oid', id); } catch (e) {} } return id; },
  server() { let o = ''; try { o = localStorage.getItem('lm27.oserver') || ''; } catch (e) {} if (o) return o; return /(^|\.)lm27\.party$|\.workers\.dev$/.test(location.hostname) ? location.origin : ''; },
  newCode() { return Array.from(crypto.getRandomValues(new Uint8Array(6)), b => this.CH[b % this.CH.length]).join(''); },
  // 내 팀 정보: 대기실에 보여 줄 주전 5명 (가벼운 카드 정보만)
  mine() {
    const F = Fantasy.F(), t = App.db.teams.find(x => x.id === F.team) || {};
    const lite = c => { const v = Fantasy.view(c); return { name: v.name, role: v.role, ovr: v.ovr, nation: v.nation, photo: v.photo, icon: v.icon, lv: v.lv, league: v.league, tm: v.tm, yy: v.yy, photoFit: v.photoFit, team: { id: v.team.id, short: v.team.short, logo: v.team.logo, league: v.team.league, color: v.team.color } }; };
    return { name: (App.state.manager && App.state.manager.name) || '감독', team: t.name || '', cards: Fantasy.ROLES.map(r => Fantasy.card(F.lineup[r])).filter(Boolean).map(lite) };
  },
  // ---------- 연결 ----------
  join(code) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return UI.toast('방 코드는 6자리입니다 (영문 · 숫자)');
    const base = this.server(); if (!base) return UI.toast('온라인 대련은 lm27.party에서만 할 수 있습니다');
    this.close(true); this.code = code; this.want = true; this.chat = []; this.meta = null; this.tries = 0; this.open();
  },
  open() {
    const ws = this.ws = new WebSocket(this.server().replace(/^http/, 'ws') + '/api/room/' + this.code);
    ws.onopen = () => { this.tries = 0; ws.send(JSON.stringify({ t: 'hello', id: this.me(), ...this.mine() })); };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } this.on(m); };
    ws.onclose = () => { if (this.ws !== ws) return; this.ws = null; if (this.want && this.tries++ < 8) { setTimeout(() => this.want && !this.ws && this.open(), 800 * this.tries); } this.draw(); };
  },
  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); },
  close(silent) { this.want = false; const ws = this.ws; this.ws = null; if (ws) { try { if (!silent) ws.send(JSON.stringify({ t: 'leave' })); ws.close(); } catch (e) {} } if (!silent) { this.code = null; this.room = null; this.slot = 0; this.draw(); } },
  on(m) {
    if (m.t === 'hi') { this.slot = m.slot; this.chat = m.chat || []; }
    else if (m.t === 'state') { const was = this.room && this.room.phase; this.room = m.room; if (m.room.phase === 'meta' && was !== 'meta') this.metaStart(); }
    else if (m.t === 'chat') { this.chat.push(m); if (this.chat.length > 80) this.chat.shift();
      const live = this.stage && document.body.contains(this.stage);
      if (m.slot !== this.slot) { if (live && !this.chatOpen) { this.unread++; const u = this.stage.querySelector('.ols-unread'); if (u) { u.textContent = this.unread; u.hidden = false; } } else if (!live && !this.here()) UI.toast(`💬 ${m.name}: ${m.text}`, 3000); }
      return this.chatDraw(); }
    else if (m.t === 'relay') { if (m.kind === 'meta') { this.meta = m.data; } }
    else if (m.t === 'err') { UI.toast(m.msg); if (m.full) { this.want = false; this.code = null; } }
    this.draw();
  },
  here() { return this.el && document.body.contains(this.el); },
  host() { return this.room && this.room.seats[1] && this.room.seats[1].id === this.me(); },
  // ---------- 메타 확인: 방장 화면의 메타(포지션별 상위 챔피언)를 둘이 같이 본다 ----------
  metaStart() {
    if (this.host()) { const T = MetaView.roleTiers(); const meta = Object.fromEntries(Object.entries(T).map(([r, L]) => [r, L.slice(0, 8).map(x => [x.c, x.t])])); this.meta = meta; this.send({ t: 'relay', kind: 'meta', data: meta }); }
    this.timeline(Date.now());
  },
  // 경기 입장 연출: VS (3초) → "메타를 확인하세요" (1.6초) → 메타 (12초) → 방장이 밴픽으로 넘긴다
  T: { vs: 3000, title: 4600, end: 16600 },
  timeline(t0) {
    clearInterval(this._mt); this._t0 = t0; let last = null;
    const tick = () => {
      const e = Date.now() - this._t0, sub = e < this.T.vs ? 'vs' : e < this.T.title ? 'title' : 'meta';
      this._left = Math.max(0, Math.ceil((this.T.end - e) / 1000));
      if (sub !== last) { last = sub; this.sub = sub; this.draw(); } else { const n = this.stage && this.stage.querySelector('.ols-left'); if (n) n.textContent = this._left; }
      if (e >= this.T.end) { clearInterval(this._mt); if (this.host() && this.room && this.room.phase === 'meta') this.send({ t: 'phase', v: 'draft' }); }
    };
    this._mt = setInterval(tick, 200); tick();
  },
  // ---------- 화면 ----------
  view(el) { this.el = el; this.draw(); },
  draw() {
    const R = this.room, live = !!(this.code && R && R.phase !== 'lobby');
    if (live) { if (R.phase === 'meta' && !this._t0) this.timeline(Date.now() - this.T.title); this.stageDraw(); } else this.stageOff();
    const el = this.el; if (!this.here()) return;
    const inp = el.querySelector('#ol-msg'), keep = inp ? [inp.value, document.activeElement === inp] : null;   // 다시 그려도 쓰던 채팅은 남긴다
    this.draw0(el);
    const ni = keep && el.querySelector('#ol-msg'); if (ni) { ni.value = keep[0]; if (keep[1]) ni.focus(); }
  },
  draw0(el) {
    if (!this.code) return this.entry(el);
    const R = this.room;
    if (!R) { el.innerHTML = `<div class="cr-page ol-page"><div class="card ol-wait"><h2>방 ${this.code}</h2><p>${this.ws ? '연결하는 중…' : '연결이 끊겼습니다. 다시 연결하는 중…'}</p><button class="btn-ghost" data-o="leave">나가기</button></div></div>`; return this.bind(); }
    if (R.phase !== 'lobby') { el.innerHTML = `<div class="cr-page ol-page"><div class="card ol-wait"><h2>대련 진행 중</h2></div></div>`; return; }
    this.lobby(el);
  },
  entry(el) {
    const ok = !!this.server(), F = Fantasy.F(), ready = Fantasy.ROLES.every(r => Fantasy.card(F.lineup[r]));
    el.innerHTML = `<div class="cr-page ol-page">
      <div class="card pk-head"><div><h2>온라인 대련 <small>베타</small></h2><p>친구와 방 코드로 만나 내 판타지 팀끼리 겨룹니다. 방장이 룰을 정하고, 둘 다 준비하면 메타 확인 → 밴픽 → 경기를 같이 봅니다. 승패는 코인 보상 없이 전적만 남습니다.</p></div></div>
      ${typeof Cloud !== 'undefined' ? Cloud.box() : ''}
      ${!ok ? '<div class="card ol-warn">온라인 대련은 <b>lm27.party</b>에서만 할 수 있습니다.</div>' : !ready ? '<div class="card ol-warn">주전 다섯 자리를 모두 채워야 대련에 나갈 수 있습니다 (<a href="#fantasy-club">내 카드</a>).</div>' : ''}
      <div class="ol-entry">
        <div class="card"><h3>방 만들기</h3><p class="pk-note">코드를 친구에게 알려 주세요. 방을 만든 사람이 1P(방장)입니다.</p><button class="btn-primary" data-o="make"${ok && ready ? '' : ' disabled'}>방 만들기</button></div>
        <div class="card"><h3>코드로 입장</h3><div class="ol-join"><input id="ol-code" maxlength="6" placeholder="6자리 코드" autocomplete="off"><button class="btn-primary" data-o="join"${ok && ready ? '' : ' disabled'}>입장</button></div></div>
      </div></div>`;
    this.bind(); if (typeof Cloud !== 'undefined') Cloud.bind(el);
    const inp = el.querySelector('#ol-code'); if (inp) inp.onkeydown = e => { if (e.key === 'Enter') this.join(inp.value); };
  },
  seat(n) {
    const R = this.room, s = R.seats[n], me = s && s.id === this.me();
    if (!s) return `<div class="ol-seat empty"><b class="ol-tag">${n}P</b><p>상대를 기다리는 중…<br><small>코드 <b>${this.code}</b>를 알려 주세요</small></p></div>`;
    const avg = s.cards.length ? s.cards.reduce((a, c) => a + (c.ovr || 0), 0) / s.cards.length : 0;
    return `<div class="ol-seat${s.ready ? ' ready' : ''}${me ? ' me' : ''}"><div class="ol-sh"><b class="ol-tag">${n}P${n === 1 ? ' · 방장' : ''}</b><i class="ol-dot${s.on ? ' on' : ''}" title="${s.on ? '접속 중' : '연결 끊김'}"></i>
      <div><b>${UI.esc(s.name)}</b>${me ? ' <small>(나)</small>' : ''}<small>${UI.esc(s.team)} · 주전 평균 OVR ${avg.toFixed(1)}</small></div><span class="ol-rd">${s.ready ? '준비 완료' : '대기 중'}</span></div>
      <div class="pk-grid ol-cards">${s.cards.map(c => Packs.card(c, 'xs')).join('')}</div></div>`;
  },
  lobby(el) {
    const R = this.room, H = this.host(), mine = R.seats[this.slot], both = R.seats[1] && R.seats[2] && R.seats[1].ready && R.seats[2].ready;
    const rule = ([k, d]) => `<label class="ol-rule"><span>${d.label}</span>${H ? `<select data-rule="${k}">${d.opts.map(([v, n]) => `<option value="${v}"${R.rules[k] === v ? ' selected' : ''}>${n}</option>`).join('')}</select>` : `<b>${(d.opts.find(([v]) => v === R.rules[k]) || [0, '-'])[1]}</b>`}</label>`;
    el.innerHTML = `<div class="cr-page ol-page">
      <div class="card ol-top"><div><small>방 코드</small><b class="ol-code">${this.code}</b></div><button class="btn-ghost" data-o="copy">코드 복사</button><div class="ol-sp"></div><button class="btn-ghost" data-o="leave">나가기</button></div>
      <div class="ol-seats">${this.seat(1)}<b class="ol-vs">VS</b>${this.seat(2)}</div>
      <div class="ol-cols">
        <div class="card"><div class="card-head"><h3>룰 <small>${H ? '방장이 정합니다 — 바꾸면 둘 다 준비를 다시 합니다' : '방장이 정합니다'}</small></h3></div><div class="ol-rules">${Object.entries(this.RULES).map(rule).join('')}</div>
          <p class="pk-note">진영: 1세트는 1P 블루, 다음 세트부터는 진 쪽이 고릅니다.</p>
          <div class="ol-act"><button class="${mine && mine.ready ? 'btn-ghost' : 'btn-primary'}" data-o="ready">${mine && mine.ready ? '준비 취소' : '준비'}</button>${H ? `<button class="btn-primary" data-o="start"${both ? '' : ' disabled'}>시작</button>` : ''}</div></div>
        ${this.chatBox()}
      </div></div>`;
    this.bind();
  },
  // ---------- 경기 화면: 대련이 시작되면 게임 화면 전체를 덮는다 (메뉴 · 상단 바 없이) ----------
  stageOff() { clearInterval(this._mt); this._t0 = null; if (this.stage) { this.stage.remove(); this.stage = null; } document.body.classList.remove('ol-live'); },
  stageDraw() {
    let st = this.stage; if (!st || !document.body.contains(st)) { st = this.stage = document.createElement('div'); st.className = 'ol-stage'; document.body.appendChild(st); document.body.classList.add('ol-live'); }
    const inp = st.querySelector('#ol-msg'), keep = inp ? [inp.value, document.activeElement === inp] : null;
    const R = this.room, S = R.seats, rules = this.RULES, rn = k => (rules[k].opts.find(([v]) => v === R.rules[k]) || [0, ''])[1];
    const nm = n => S[n] ? UI.esc(S[n].name) : '-', sub = R.phase === 'meta' ? this.sub || 'meta' : R.phase;
    st.className = `ol-stage s-${sub}`;
    st.innerHTML = `<div class="ols-top"><b class="ols-brand">LM 27<span>RANKED DUEL</span></b>
        <div class="ols-score"><span class="b">${nm(1)}</span><b>0 : 0</b><span class="r">${nm(2)}</span></div>
        <div class="ols-info">SET 1 · ${rn('sets')}${R.rules.fearless ? ' · 피어리스' : ''}</div><button class="ols-x" data-o="forfeit">나가기</button></div>
      <div class="ols-body">${this.stageBody(sub)}</div>
      <div class="ols-chat${this.chatOpen ? ' open' : ''}"><button class="ols-ct" data-o="chat">채팅 <b class="ols-unread"${this.unread ? '' : ' hidden'}>${this.unread}</b></button>
        <div class="ols-cb"><div class="ol-log">${this.chatHtml()}</div><div class="ol-say"><input id="ol-msg" maxlength="200" placeholder="메시지 입력 (Enter)" autocomplete="off"><button class="btn-ghost" data-o="say">보내기</button></div></div></div>`;
    this.bind(st);
    const ni = keep && st.querySelector('#ol-msg'); if (ni) { ni.value = keep[0]; if (keep[1]) ni.focus(); }
  },
  side(n, cls) { const s = this.room.seats[n]; if (!s) return ''; const avg = s.cards.length ? s.cards.reduce((a, c) => a + (c.ovr || 0), 0) / s.cards.length : 0;
    return `<div class="ols-team ${cls}"><small>${n}P${n === 1 ? ' · BLUE' : ' · RED'}</small><h2>${UI.esc(s.name)}</h2><p>${UI.esc(s.team)} · 평균 OVR <b>${avg.toFixed(1)}</b></p><div class="ols-cards">${s.cards.map((c, i) => `<div style="--d:${i * 90}ms">${Packs.card(c, 'xs')}</div>`).join('')}</div></div>`; },
  stageBody(sub) {
    if (sub === 'vs') return `<div class="ols-vs">${this.side(1, 'b')}<div class="ols-vsm"><b>VS</b><small>SET 1</small></div>${this.side(2, 'r')}</div>`;
    if (sub === 'title') return `<div class="ols-title"><small>PRE-GAME</small><h1>메타를 확인하세요</h1><p>방장 패치 기준 · 포지션별 상위 챔피언</p></div>`;
    if (sub === 'meta') {
      const M = this.meta, CH = r => (M && M[r] || []).map(([c, t], i) => `<div class="ol-mc t-${t}" style="--d:${i * 50}ms">${MetaView.ic(c)}<span>${UI.esc(MetaView.nm(c))}</span><b>${t}</b></div>`).join('');
      return `<div class="ols-meta"><div class="ols-mh"><div><small>PRE-GAME</small><h2>메타를 확인하세요</h2></div><div class="ols-cd"><b class="ols-left">${this._left ?? 12}</b><small>초 뒤 밴픽</small></div></div>
        ${M ? `<div class="ol-mgrid">${G.ROLES.map(r => `<div class="ols-role"><h4>${G.pos(r)} ${G.ROLE_KO[r]}</h4>${CH(r)}</div>`).join('')}</div>` : '<p class="ols-wait">방장 화면에서 메타를 받는 중…</p>'}</div>`;
    }
    return `<div class="ols-title"><small>BAN / PICK</small><h1>밴픽</h1><p>실시간 밴픽 · 경기 같이 보기는 다음 업데이트에서 이어집니다.</p>${this.host() ? '<button class="btn-primary" data-o="lobby">대기실로</button>' : '<p class="ols-wait">방장이 대기실로 돌아가면 함께 돌아갑니다.</p>'}</div>`;
  },
  chatBox() { return `<div class="card ol-chat"><div class="card-head"><h3>채팅</h3></div><div class="ol-log">${this.chatHtml()}</div><div class="ol-say"><input id="ol-msg" maxlength="200" placeholder="메시지 입력 (Enter)" autocomplete="off"><button class="btn-ghost" data-o="say">보내기</button></div></div>`; },
  chatHtml() { return this.chat.map(m => `<p class="${m.slot === this.slot ? 'me' : ''}"><b>${m.slot}P ${UI.esc(m.name)}</b>${UI.esc(m.text)}</p>`).join('') || '<p class="pk-note">아직 메시지가 없습니다.</p>'; },
  chatDraw() { document.querySelectorAll('.ol-log').forEach(L => { L.innerHTML = this.chatHtml(); L.scrollTop = L.scrollHeight; }); },
  say(root = this.el) { const i = root.querySelector('#ol-msg'); if (!i) return; const v = i.value.trim(); if (!v) return; this.send({ t: 'chat', text: v }); i.value = ''; i.focus(); },
  bind(el = this.el) {
    const L = el.querySelector('.ol-log'); if (L) L.scrollTop = L.scrollHeight;
    const i = el.querySelector('#ol-msg'); if (i) i.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) this.say(el); };
    el.onchange = e => { const s = e.target.closest('[data-rule]'); if (!s) return; const k = s.dataset.rule, d = this.RULES[k], o = d.opts.find(([v]) => String(v) === s.value); if (o) this.send({ t: 'rules', rules: { [k]: o[0] } }); };
    el.onclick = e => {
      const b = e.target.closest('[data-o]'); if (!b || b.disabled) return; const o = b.dataset.o;
      if (o === 'make') this.join(this.newCode());
      else if (o === 'join') this.join(el.querySelector('#ol-code').value);
      else if (o === 'leave') this.close();
      else if (o === 'copy') { try { navigator.clipboard.writeText(this.code); UI.toast('방 코드를 복사했습니다'); } catch (x) { UI.toast('코드: ' + this.code); } }
      else if (o === 'ready') { const s = this.room.seats[this.slot]; this.send({ t: 'ready', v: !(s && s.ready) }); }
      else if (o === 'start') this.send({ t: 'start' });
      else if (o === 'lobby') this.send({ t: 'phase', v: 'lobby' });
      else if (o === 'say') this.say(el);
      else if (o === 'chat') { this.chatOpen = !this.chatOpen; this.unread = 0; el.querySelector('.ols-chat').classList.toggle('open', this.chatOpen); const u = el.querySelector('.ols-unread'); if (u) u.hidden = true; if (this.chatOpen) { const q = el.querySelector('#ol-msg'); q && q.focus(); const L2 = el.querySelector('.ol-log'); if (L2) L2.scrollTop = L2.scrollHeight; } }
      else if (o === 'forfeit') { if (confirm('대련에서 나갈까요? 진행 중인 대련은 끝나고 방에서 나갑니다.')) this.close(); }
    };
  },
};
Views['fantasy-online'] = async el => { await Packs.load(); if (!Fantasy.on()) return Router.go('portal-overview'); if (window.LM_LAB) { el.innerHTML = '<div class="card" style="margin:24px;padding:24px;text-align:center"><b>신규 기능 체험 중에는 온라인 대련을 할 수 없어요</b><p class="muted" style="margin-top:8px">상대와 경기 엔진이 달라 결과가 엇갈립니다. 설정 &gt; 신규 기능 체험하기를 끄면 다시 할 수 있어요.</p></div>'; return; } Online.view(el); };   // 체험 중엔 엔진 파일이 달라 두 화면 결과가 갈린다
