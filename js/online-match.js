// 온라인 대련 경기 (2 · 3 · 4단계): 실시간 밴픽 → 같은 시드로 두 화면이 같은 경기를 본다 → 세트 결과 · 다음 세트 · 시리즈 결과
//   밴픽: 한 수마다 relay 'mv' { set, step, c, role } — 서버가 번호를 매겨 두 화면에 같은 순서로 보낸다. 규칙 검사(차례 · 이미 쓴 챔피언)는 두 화면이 똑같이 한다
//   경기: Draft.make + Draft.act + Sim.create (커리어와 같은 엔진). 두 화면이 같은 입력을 쓰도록 로컬 저장에 따라 달라지는 값(패치 보정 · 컨디션 · 숙련도 · 특성)은
//         방장이 보낸 패치 표와 카드 스냅샷(숙련도 · 특성)만 쓴다. 시드는 방 시드 + 세트 번호
//   결과: 두 화면이 각자 계산하지만 점수는 방장 화면 결과(relay 'res')를 기준으로 한다 (브라우저마다 소수 계산이 아주 드물게 다를 때 대비)
//   다음 세트: 둘 다 '다음 세트'(relay 'nx')를 누르면 시작. 진 쪽이 블루
(() => {
  const isOl = id => typeof id === 'string' && id.startsWith('ol-');
  // ---------- 엔진 연결: 'ol-' 팀 · 선수는 Online.T에서 찾고, 로컬 상태 대신 스냅샷을 쓴다 ----------
  const hook = () => {
    if (hook.done) return; hook.done = true;
    const dt = Draft.team; Draft.team = function (id) { return isOl(id) ? Online.TM[id] : dt.apply(this, arguments); };
    const pf = Player.find; Player.find = function (id) { if (isOl(id)) { for (const t of Object.values(Online.TM)) { const p = t.players.find(x => x.id === id); if (p) return { p, t }; } return null; } return pf.apply(this, arguments); };
    const mp = Mastery.pool; Mastery.pool = function (pid) { if (isOl(pid)) { const h = Player.find(pid); return (h && h.p.mast) || []; } return mp.apply(this, arguments); };
    if (typeof Traits !== 'undefined' && Traits.of) { const to = Traits.of; Traits.of = function (pid) { if (isOl(pid)) { const h = Player.find(pid); return ((h && h.p.tr) || []).map(id => Traits.byId && Traits.byId[id]).filter(Boolean); } return to.apply(this, arguments); }; }
    if (typeof Cond !== 'undefined') {
      const co = Cond.ovr; Cond.ovr = function (p) { return p && isOl(p.id) ? 0 : co.apply(this, arguments); };
      const cf = Cond.of; Cond.of = function (pid) { return isOl(pid) ? 0 : cf.apply(this, arguments); };
      const ct = Cond.team; Cond.team = function (t) { return t && isOl(t.id) ? 0 : ct.apply(this, arguments); };
    }
    if (typeof Register !== 'undefined' && Register.forTeam) { const rf = Register.forTeam; Register.forTeam = function (t) { return t && isOl(t.id) ? null : rf.apply(this, arguments); }; }
    if (typeof Patch !== 'undefined') {
      const pp = Patch.pow; if (pp) Patch.pow = function (c, r) { return Online.simOn ? +((Online.pow || {})[c + '|' + r] || 0) : pp.apply(this, arguments); };
      const pa = Patch.adj; Patch.adj = function (c) { return Online.simOn ? +((Online.pow || {})[c + '|'] || 0) : pa.apply(this, arguments); };
    }
    const lf = Live.finish; Live.finish = function () { const g = this.g; if (g && g.S && g.S.online) return Online.liveOver(g); return lf.apply(this, arguments); };
  };

  Object.assign(Online, {
    TM: {}, M: null, pow: null, simOn: false, tiers: null, _replay: null,
    // 같은 입력으로만 계산되게: 패치 보정을 방장 표로 바꾸고 계산
    sim(fn) { this.simOn = true; try { return fn(); } finally { this.simOn = false; } },
    // 내 카드 스냅샷 (대기실 표시 + 경기 계산용 숙련도 · 특성)
    mine() {
      const F = Fantasy.F(), t = App.db.teams.find(x => x.id === F.team) || {};
      const lite = c => { const v = Fantasy.view(c), id = 'fz-' + c.uid;
        let m = []; try { m = Mastery.pool(id).slice().sort((a, b) => (b.m || 0) - (a.m || 0)).slice(0, 14).map(e => ({ c: e.c, m: e.m || 0, sig: !!e.sig, g: e.g || 0 })); } catch (e) {}
        let tr = []; try { tr = (Traits.of ? Traits.of(id) : []).map(x => x.id); } catch (e) {}
        return { name: v.name, role: v.role, ovr: v.ovr, base: c.ovr, nation: v.nation, photo: v.photo, icon: v.icon, lv: v.lv, league: v.league, tm: v.tm, yy: v.yy, photoFit: v.photoFit, m, tr,
          team: { id: v.team.id, short: v.team.short, logo: v.team.logo, league: v.team.league, color: v.team.color } }; };
      const cards = Fantasy.ROLES.map(r => Fantasy.card(F.lineup[r])).filter(Boolean).map(lite);
      if (cards[0]) cards[0]._ft = { short: t.short || '', logo: t.logo || '', color: t.color || '#888', league: t.league || '' };
      return { name: (App.state.manager && App.state.manager.name) || '감독', team: t.name || '', cards };
    },
    // 자리(1 · 2)의 팀: 대기실 스냅샷으로 만든다 (두 화면이 같은 자료)
    teamOf(n) {
      const s = this.room.seats[n] || {}, cards = s.cards || [], ft = (cards[0] && cards[0]._ft) || {}, enh = this.room.rules.enh !== false;
      const t = { id: 'ol-' + n, name: s.team || s.name || n + 'P', short: (ft.short || s.name || n + 'P').slice(0, 6), league: ft.league || 'LCK', color: ft.color || (n === 1 ? '#3b7bff' : '#e2575c'), logo: ft.logo || '', staff: [], cl: [], rep: 3 };
      t.players = cards.map((c, i) => ({ id: `ol-${n}-${c.role || i}`, name: c.name, role: c.role, ovr: enh ? c.ovr : (c.base || c.ovr), photo: c.photo, nation: c.nation, sub: false, mast: c.m || [], tr: c.tr || [], age: 22 }));
      return t;
    },
    need() { return Math.ceil((this.room.rules.sets || 1) / 2); },
    score() { const sc = { 1: 0, 2: 0 }; ((this.M && this.M.series.games) || []).forEach(x => { if (x.result) sc[+String(x.result.win).slice(3)]++; }); return sc; },
    over() { const sc = this.score(), n = this.need(); return sc[1] >= n ? 1 : sc[2] >= n ? 2 : 0; },
    blueSlot() { const G0 = this.M.series.games.filter(x => x.result); if (!G0.length) return 1; const last = G0[G0.length - 1], w = +String(last.result.win).slice(3); return w === 1 ? 2 : 1; },   // 진 쪽이 블루
    // ---------- 시작 · 세트 ----------
    matchStart() {
      hook();
      this.TM = { "ol-1": this.teamOf(1), "ol-2": this.teamOf(2) };
      this.M = { set: 0, series: { key: 'online:' + this.code, bo: this.room.rules.sets || 1, games: [] }, S: null, sub: 'draft', hostRes: {}, nx: {}, done: false };
      this.setStart();
    },
    setStart() {
      const M = this.M; M.set++; M.nx = {}; M.sub = 'draft';
      const b = this.blueSlot(), teams = { B: 'ol-' + b, R: 'ol-' + (b === 1 ? 2 : 1) };
      const S = Draft.make({ series: M.series, teams, us: this.slot === b ? 'B' : 'R', mode: 'direct' });
      S.id = `ol:${this.room.seed}:${M.set}`; S.online = true; S.game = M.set; if (!this.room.rules.fearless) S.fearless = [];
      M.S = S; this.dsel = null; this.drole = null; this.dq = ''; this.drf = 'ALL'; this.turnAt = Date.now();
      this.stageDraw(true);
    },
    // relay 처리 (서버 순서 그대로)
    relay(m) {
      const d = m.data || {}, M = this.M;
      if (m.kind === 'meta') { this.meta = d.tiers || d; this.pow = d.pow || this.pow || {}; return; }
      if (!M) return;
      if (m.kind === 'mv') return this.move(d);
      if (m.kind === 'res' && d.set) { M.hostRes[d.set] = d; return; }
      if (m.kind === 'nx' && d.set === M.set) { M.nx[m.from] = 1; if (M.nx[1] && M.nx[2] && M.sub === 'res') this.setStart(); else this.resDraw(); }
    },
    move(d) {
      const M = this.M, S = M && M.S; if (!S || S.done || d.set !== M.set || d.step !== S.step) return;
      if (!Champions.byId[d.c] || Draft.taken(S).has(d.c)) return;
      try { this.sim(() => Draft.act(S, d.c, d.role || null)); } catch (e) { console.error('[online act]', e); }
      this.dsel = null; this.drole = null; this.turnAt = Date.now();
      if (S.step >= Draft.ORDER.length) { S.done = true; this.draftDone(); } else this.draftDraw();
    },
    // ---------- 밴픽 화면 ----------
    myTurn() { const S = this.M.S, st = Draft.ORDER[S.step]; return !!st && st[0] === S.us && !S.done; },
    tierOf(c, r) { const T = this.meta || {}; const L = r && r !== 'ALL' ? [r] : G.ROLES; let best = null; L.forEach(x => { const e = (T[x] || []).find(y => y[0] === c); if (e && (!best || e[1] < best)) best = e[1]; }); return best; },
    pool() {
      const S = this.M.S, taken = Draft.taken(S), q = (this.dq || '').trim().toLowerCase(), rf = this.drf || 'ALL', rank = { S: 0, A: 1, B: 2, C: 3 };
      return Champions.list.filter(ch => (rf === 'ALL' || (ch.positions || []).includes(rf)) && (!q || ch.name.toLowerCase().includes(q) || (ch.nameEn || '').toLowerCase().includes(q) || ch.id.toLowerCase().includes(q)))
        .map(ch => ({ ch, t: this.tierOf(ch.id, rf), used: taken.has(ch.id) }))
        .sort((a, b) => (a.used - b.used) || ((a.t ? rank[a.t] : 9) - (b.t ? rank[b.t] : 9)) || a.ch.name.localeCompare(b.ch.name, 'ko'));
    },
    // 시간이 다 되면: 밴은 메타 1순위, 픽은 빈 포지션에 맞는 메타 1순위
    autoPick(k) {
      const S = this.M.S, taken = Draft.taken(S), kind = Draft.ORDER[S.step][1], rank = { S: 0, A: 1, B: 2, C: 3 };
      const roles = kind === 'pick' ? Draft.openRoles(S, k) : G.ROLES;
      const L = []; roles.forEach(r => (((this.meta || {})[r]) || []).forEach(([c, t]) => { if (!taken.has(c) && Champions.byId[c]) L.push([c, rank[t] ?? 5, r]); }));
      L.sort((a, b) => a[1] - b[1]);
      if (L.length) return { c: L[0][0], role: kind === 'pick' ? L[0][2] : null };
      const any = Champions.list.find(ch => !taken.has(ch.id) && (kind === 'ban' || roles.some(r => Draft.fits(ch.id, r))));
      return any ? { c: any.id, role: null } : null;
    },
    lock(c, role, by) { const S = this.M.S; if (!c) return; this.send({ t: 'relay', kind: 'mv', data: { set: this.M.set, step: S.step, c, role: role || null, by: by || null } }); },
    tick() {
      const M = this.M; if (!M || M.sub !== 'draft' || !M.S || M.S.done) return;
      const lim = +this.room.rules.timer || 0, el = this.stage && this.stage.querySelector('.od-time'); if (!lim) { if (el) el.textContent = '∞'; return; }
      const left = Math.ceil((this.turnAt + lim * 1000 - Date.now()) / 1000); if (el) { el.textContent = Math.max(0, left); el.classList.toggle('low', left <= 10); }
      const S = M.S, k = Draft.ORDER[S.step][0];
      if (left <= 0 && this.myTurn() && this._autoStep !== S.step) { this._autoStep = S.step; const a = this.dsel ? { c: this.dsel, role: this.drole } : this.autoPick(k); if (a) this.lock(a.c, a.role, 'time'); }
      // 상대가 끊겼거나 응답이 없으면 (제한 시간 + 8초) 내 화면이 대신 둔다
      if (left <= -8 && !this.myTurn() && this._autoStep !== S.step) { this._autoStep = S.step; const a = this.autoPick(k); if (a) this.lock(a.c, a.role, 'away'); }
    },
    slotHtml(k, i) {
      const S = this.M.S, t = Draft.side(S, k), L = Draft.lineup(t), p = L[i], r = G.ROLES[i], x = S.picks[k].find(y => y.role === r), ch = x && Champions.byId[x.c];
      return `<div class="od-slot${x ? ' on' : ''}"><span class="od-r">${G.pos(r)}</span><div class="od-pc">${ch ? `<img src="${ch.icon}" alt="">` : ''}</div><div><b>${UI.esc(p ? p.name : '-')}</b><small>${ch ? UI.esc(ch.name) : (p ? 'OVR ' + p.ovr : '')}</small></div></div>`;
    },
    sideHtml(k) {
      const S = this.M.S, t = Draft.side(S, k), bans = S.bans[k];
      const seat = this.room.seats[+t.id.slice(3)] || {};
      return `<section class="od-side ${k === 'B' ? 'b' : 'r'}${k === S.us ? ' me' : ''}"><h4><small>${k === 'B' ? 'BLUE' : 'RED'}${k === S.us ? ' · 나' : ''}</small>${UI.esc(seat.name || t.short)}</h4>
        <div class="od-bans">${[0, 1, 2, 3, 4].map(i => { const ch = Champions.byId[bans[i]]; return `<i>${ch ? `<img src="${ch.icon}" alt="" title="${UI.esc(ch.name)}">` : ''}</i>`; }).join('')}</div>
        <div class="od-slots">${[0, 1, 2, 3, 4].map(i => this.slotHtml(k, i)).join('')}</div></section>`;
    },
    draftBody() {
      const M = this.M, S = M.S, st = Draft.ORDER[S.step] || ['B', 'pick'], k = st[0], mine = this.myTurn(), act = Draft.side(S, k), seat = this.room.seats[+act.id.slice(3)] || {};
      const sel = this.dsel && Champions.byId[this.dsel], open = st[1] === 'pick' && mine ? Draft.openRoles(S, S.us) : [];
      const RF = ['ALL', ...G.ROLES];
      return `<div class="od">
        <div class="od-head"><div class="od-ph"><small>SET ${M.set} · ${Draft.PHASE(S.step)} · ${S.step + 1}/20</small><b class="${k === 'B' ? 'b' : 'r'}">${mine ? '내 차례' : UI.esc(seat.name || act.short) + ' 차례'} — ${st[1] === 'ban' ? '밴' : '픽'}</b></div><b class="od-time">${+this.room.rules.timer || '∞'}</b></div>
        <div class="od-main">${this.sideHtml('B')}
          <section class="od-pool">
            <div class="od-tools"><input class="od-q" placeholder="챔피언 검색" value="${UI.esc(this.dq || '')}" autocomplete="off"><div class="od-rf">${RF.map(r => `<button data-rf="${r}" class="${(this.drf || 'ALL') === r ? 'on' : ''}">${r === 'ALL' ? '전체' : G.ROLE_KO[r]}</button>`).join('')}</div></div>
            <div class="od-grid">${this.gridHtml()}</div>
            <div class="od-go">${sel ? `<span class="od-sel"><img src="${sel.icon}" alt=""><b>${UI.esc(sel.name)}</b></span>` : `<span class="od-sel e">${mine ? '챔피언을 고르세요' : '상대가 고르는 중…'}</span>`}
              ${open.length ? `<div class="od-roles">${open.map(r => `<button data-role="${r}" class="${this.drole === r ? 'on' : ''}" title="${G.ROLE_KO[r]}에 넣기">${G.ROLE_KO[r]}</button>`).join('')}</div>` : ''}
              <button class="btn-primary od-lock" data-o="lock"${mine && sel ? '' : ' disabled'}>${st[1] === 'ban' ? '밴 확정' : '픽 확정'}</button></div>
          </section>${this.sideHtml('R')}</div></div>`;
    },
    gridHtml() {
      const mine = this.myTurn();
      return this.pool().map(({ ch, t, used }) => `<button class="od-c${used ? ' used' : ''}${this.dsel === ch.id ? ' on' : ''}" data-c="${ch.id}"${used || !mine ? ' disabled' : ''} title="${UI.esc(ch.name)}"><img src="${ch.icon}" alt="" loading="lazy">${t ? `<i class="od-t t-${t}">${t}</i>` : ''}<span>${UI.esc(ch.name)}</span></button>`).join('');
    },
    draftDraw() { const b = this.stage && this.stage.querySelector('.ols-body'); if (!b || !this.M || this.M.sub !== 'draft') return; const q = b.querySelector('.od-q'), foc = q && document.activeElement === q, gs = (b.querySelector('.od-grid') || {}).scrollTop || 0; b.innerHTML = this.draftBody(); const g = b.querySelector('.od-grid'); if (g) g.scrollTop = gs; if (foc) { const n = b.querySelector('.od-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); } this.topDraw(); },
    draftBind(b) {
      b.addEventListener('input', e => { if (e.target.classList.contains('od-q')) { this.dq = e.target.value; const g = b.querySelector('.od-grid'); if (g) g.innerHTML = this.gridHtml(); } });
      b.addEventListener('click', e => {
        if (!this.M || this.M.sub !== 'draft') return;
        const c = e.target.closest('[data-c]'); if (c && !c.disabled) { this.dsel = c.dataset.c; if (this.drole && !Draft.fits(this.dsel, this.drole)) this.drole = null; return this.draftDraw(); }
        const rf = e.target.closest('[data-rf]'); if (rf) { this.drf = rf.dataset.rf; return this.draftDraw(); }
        const ro = e.target.closest('[data-role]'); if (ro) { this.drole = this.drole === ro.dataset.role ? null : ro.dataset.role; return this.draftDraw(); }
        if (e.target.closest('.od-lock') && this.myTurn() && this.dsel) this.lock(this.dsel, this.drole);
      });
      b.addEventListener('dblclick', e => { const c = e.target.closest('[data-c]'); if (c && !c.disabled && this.myTurn()) this.lock(c.dataset.c, this.drole); });
    },
    // ---------- 밴픽 끝 → 경기 ----------
    draftDone() {
      const M = this.M, S = M.S;
      S.tactics = { B: { team: 'bal', roles: {}, ins: { ...Draft.PRESET.bal, focus: 'none' } }, R: { team: 'bal', roles: {}, ins: { ...Draft.PRESET.bal, focus: 'none' } } }; S.phase = 'ready';
      M.series.games.push({ game: S.game, teams: S.teams, bans: S.bans, picks: S.picks, tactics: S.tactics });
      // 결과를 먼저 끝까지 계산해 둔다 (방장 결과를 점수 기준으로 보낸다)
      let res = null; try { res = this.sim(() => { const g = Sim.create(S, S.game); let n = 0; while (!g.over && n++ < 6000) Sim.step(g); return g.over ? { win: g.over.win, t: g.t, k: [g.side.B.kills, g.side.R.kills] } : null; }); } catch (e) { console.error('[online sim]', e); }
      M.myRes = res;
      if (this.host() && res) this.send({ t: 'relay', kind: 'res', data: { set: M.set, win: +S.teams[res.win].slice(3), t: res.t, k: res.k } });
      M.sub = 'ready'; this.stageDraw(true);
      clearTimeout(this._go); this._go = setTimeout(() => this.liveStart(), 3800);
    },
    readyBody() {
      const S = this.M.S, row = k => { const t = Draft.side(S, k); return `<div class="od-sum ${k === 'B' ? 'b' : 'r'}"><h4>${UI.esc((this.room.seats[+t.id.slice(3)] || {}).name || t.short)} <small>${k === 'B' ? 'BLUE' : 'RED'}</small></h4><div>${S.picks[k].slice().sort((a, b) => G.ROLES.indexOf(a.role) - G.ROLES.indexOf(b.role)).map(x => { const ch = Champions.byId[x.c] || {}, p = Player.find(x.pid); return `<span><img src="${ch.icon}" alt=""><b>${UI.esc(ch.name || x.c)}</b><small>${UI.esc(p ? p.p.name : '')}</small></span>`; }).join('')}</div></div>`; };
      return `<div class="ols-title od-ready"><small>SET ${this.M.set}</small><h1>밴픽 완료</h1>${row('B')}${row('R')}<p class="ols-wait">곧 경기가 시작됩니다…</p></div>`;
    },
    async liveStart() {
      const M = this.M; if (!M || M.sub !== 'ready') return;
      M.sub = 'live'; this.stageDraw(true);
      const b = this.stage.querySelector('.ols-body'), host = document.createElement('div'); host.className = 'ol-live-host'; b.replaceChildren(host);
      Live.g = this.sim(() => Sim.create(M.S, M.S.game)); Live.speed = Live.prefSpeed(); Live.feedSeen = 0; Live.banners = []; Live.capQ = []; Live.capSeen = 0;
      await Live.render(host);
      host.querySelectorAll('.lv-exit').forEach(x => x.remove());
    },
    liveStop() { try { Live.playing = false; clearInterval(Live.timer); cancelAnimationFrame(Live.raf); } catch (e) {} },
    // 세트 끝: 방장 결과가 있으면 그것으로 기록
    liveOver(g) {
      const M = this.M; if (!M || M.S !== g.S) return;
      const game = M.series.games.find(x => x.game === g.S.game); if (!game) return;
      if (!game.result) {
        const local = +g.S.teams[g.over.win].slice(3), hr = M.hostRes[M.set], win = hr ? hr.win : local;
        game.result = { ...Season.gameResult(g), win: 'ol-' + win }; M.diff = !!(hr && hr.win !== local);
        if (!this.host() && !hr) M.waitHost = true;
      }
      M.sub = 'res'; const ov = Live.el && Live.el.querySelector('.lv-over'); if (ov) { ov.innerHTML = ''; ov.classList.add('od-ovr'); }
      this.liveStop(); this.resDraw();
      const fin = this.over(); if (fin && !M.done) { M.done = true; this.record(fin); }
    },
    record(w) { try { const F = Fantasy.F(); const r = (F.duel ||= { w: 0, l: 0 }); if (w === this.slot) r.w++; else r.l++; } catch (e) {} },
    resHtml() {
      const M = this.M, game = M.series.games.find(x => x.game === M.set), w = game && game.result ? +String(game.result.win).slice(3) : 0, sc = this.score(), fin = this.over(), me = this.slot, S = this.room.seats;
      const nm = n => UI.esc((S[n] || {}).name || n + 'P');
      const btn = fin ? (this.host() ? '<button class="btn-primary" data-o="lobby">대기실로</button>' : '<p class="ols-wait">방장이 대기실로 돌아가면 함께 돌아갑니다.</p>')
        : `<button class="btn-primary" data-o="nx"${M.nx[me] ? ' disabled' : ''}>${M.nx[me] ? '상대를 기다리는 중…' : '다음 세트'}</button><small class="od-nx">${[1, 2].map(n => `${nm(n)} ${M.nx[n] ? '준비 ✓' : '대기'}`).join(' · ')}</small>`;
      return `<div class="od-res ${w === me ? 'win' : 'lose'}"><small>SET ${M.set}${fin ? ' · 대련 종료' : ''}</small><b>${fin ? (fin === me ? '대련 승리' : '대련 패배') : w === me ? 'VICTORY' : 'DEFEAT'}</b>
        <div class="od-sc"><span>${nm(1)}</span><em>${sc[1]} : ${sc[2]}</em><span>${nm(2)}</span></div>
        ${M.diff ? '<p class="od-diff">두 화면의 경기 계산이 달라 방장 화면 결과로 기록했습니다.</p>' : ''}${btn}</div>`;
    },
    resDraw() {
      const M = this.M; if (!M || M.sub !== 'res') return; this.topDraw();
      let ov = Live.el && Live.el.isConnected && Live.el.querySelector('.lv-over');
      if (!ov) { const b = this.stage && this.stage.querySelector('.ols-body'); if (!b) return; ov = b.querySelector('.od-ovr') || (() => { const d = document.createElement('div'); d.className = 'od-ovr solo'; b.replaceChildren(d); return d; })(); }
      ov.classList.add('od-ovr'); ov.innerHTML = this.resHtml();
    },
    topDraw() {
      const st = this.stage; if (!st) return; const sc = this.M ? this.score() : { 1: 0, 2: 0 }, b = st.querySelector('.ols-score b'); if (b) b.textContent = `${sc[1]} : ${sc[2]}`;
      const i = st.querySelector('.ols-info'); if (i && this.M) i.textContent = `SET ${this.M.set} · ${(this.RULES.sets.opts.find(([v]) => v === this.room.rules.sets) || [0, ''])[1]}${this.room.rules.fearless ? ' · 피어리스' : ''}`;
    },
  });

  // ---------- 기존 흐름에 끼우기 ----------
  const on0 = Online.on;
  Online.on = function (m) {
    if (m.t === 'hi' && Array.isArray(m.relays)) this._replay = m.relays;
    if (m.t === 'relay') { if (m.kind === 'meta') { this.meta = (m.data && m.data.tiers) || m.data; this.pow = (m.data && m.data.pow) || {}; return this.draw(); } this.relay(m); return; }
    if (m.t === 'state') {
      const was = this.room && this.room.phase; on0.call(this, m);
      const ph = this.room && this.room.phase;
      if (ph === 'draft' && !this.M) { this.matchStart(); const R = this._replay; this._replay = null; if (R) R.forEach(x => x.kind === 'meta' ? (this.meta = x.data.tiers || x.data, this.pow = x.data.pow || {}) : this.relay(x)); }
      if (ph !== 'draft' && this.M) { this.liveStop(); clearTimeout(this._go); this.M = null; this.draw(); }
      return;
    }
    return on0.call(this, m);
  };
  // 메타 확인: 방장이 포지션별 티어 + 패치 보정 표를 보낸다 (두 화면이 같은 경기 계산)
  Online.metaStart = function () {
    if (this.host()) {
      const T = MetaView.roleTiers(), tiers = Object.fromEntries(Object.entries(T).map(([r, L]) => [r, L.map(x => [x.c, x.t])])), pow = {};
      try { Champions.list.forEach(ch => { const a = Patch.adj(ch.id); if (a) pow[ch.id + '|'] = Math.round(a * 1e4) / 1e4; G.ROLES.forEach(r => { const v = Patch.pow ? Patch.pow(ch.id, r) : 0; if (v) pow[ch.id + '|' + r] = Math.round(v * 1e4) / 1e4; }); }); } catch (e) {}
      this.meta = tiers; this.pow = pow; this.send({ t: 'relay', kind: 'meta', data: { tiers, pow } });
    }
    this.timeline(Date.now());
  };
  // 무대: 틀(위 · 아래 · 채팅)은 한 번만 만들고, 본문은 단계가 바뀔 때만 다시 그린다 (밴픽 · 관전 화면이 채팅 때문에 다시 그려지지 않게)
  const body0 = Online.stageBody;
  Online.stageDraw = function (force) {
    let st = this.stage, fresh = false;
    if (!st || !document.body.contains(st)) { st = this.stage = document.createElement('div'); document.body.appendChild(st); document.body.classList.add('ol-live'); fresh = true; }
    const R = this.room, S = R.seats, nm = n => S[n] ? UI.esc(S[n].name) : '-';
    const sub = this.M ? this.M.sub : R.phase === 'meta' ? this.sub || 'meta' : R.phase;
    st.className = `ol-stage s-${sub}`;
    if (fresh) {
      st.innerHTML = `<div class="ols-top"><b class="ols-brand">LM 27<span>RANKED DUEL</span></b>
          <div class="ols-score"><span class="b">${nm(1)}</span><b>0 : 0</b><span class="r">${nm(2)}</span></div>
          <div class="ols-info"></div><button class="ols-x" data-o="forfeit">나가기</button></div>
        <div class="ols-body"></div>
        <div class="ols-chat${this.chatOpen ? ' open' : ''}"><button class="ols-ct" data-o="chat">채팅 <b class="ols-unread"${this.unread ? '' : ' hidden'}>${this.unread}</b></button>
          <div class="ols-cb"><div class="ol-log">${this.chatHtml()}</div><div class="ol-say"><input id="ol-msg" maxlength="200" placeholder="메시지 입력 (Enter)" autocomplete="off"><button class="btn-ghost" data-o="say">보내기</button></div></div></div>`;
      this.bind(st);
      const b = st.querySelector('.ols-body'); this.draftBind(b);
      b.addEventListener('click', e => { const o = e.target.closest('[data-o]'); if (!o || o.disabled) return; if (o.dataset.o === 'nx' && this.M) { this.send({ t: 'relay', kind: 'nx', data: { set: this.M.set } }); } });
      clearInterval(this._dt); this._dt = setInterval(() => { if (!this.stage || !document.body.contains(this.stage)) return clearInterval(this._dt); this.tick(); }, 250);
    }
    const key = sub + ':' + (this.M ? this.M.set : 0) + ':' + (sub === 'meta' ? !!this.meta : '');
    if (force || fresh || key !== this._bodyKey) {
      this._bodyKey = key; const b = st.querySelector('.ols-body');
      if (sub === 'draft' && this.M) b.innerHTML = this.draftBody();
      else if (sub === 'ready') b.innerHTML = this.readyBody();
      else if (sub === 'live') { /* liveStart가 채운다 */ }
      else if (sub === 'res') this.resDraw();
      else b.innerHTML = body0.call(this, sub);
    }
    this.topDraw();
  };
  Online.stageOff = function () { clearInterval(this._mt); clearInterval(this._dt); this._t0 = null; this.liveStop(); if (this.stage) { this.stage.remove(); this.stage = null; } this._bodyKey = null; document.body.classList.remove('ol-live'); };
  // 메타 화면 (상위 8개만 보여 준다)
  Online.stageBody = function (sub) {
    if (sub === 'meta') {
      const M = this.meta, CH = r => (M && M[r] || []).slice(0, 8).map(([c, t], i) => `<div class="ol-mc t-${t}" style="--d:${i * 50}ms">${MetaView.ic(c)}<span>${UI.esc(MetaView.nm(c))}</span><b>${t}</b></div>`).join('');
      return `<div class="ols-meta"><div class="ols-mh"><div><small>PRE-GAME</small><h2>메타를 확인하세요</h2></div><div class="ols-cd"><b class="ols-left">${this._left ?? 12}</b><small>초 뒤 밴픽</small></div></div>
        ${M ? `<div class="ol-mgrid">${G.ROLES.map(r => `<div class="ols-role"><h4>${G.pos(r)} ${G.ROLE_KO[r]}</h4>${CH(r)}</div>`).join('')}</div>` : '<p class="ols-wait">방장 화면에서 메타를 받는 중…</p>'}</div>`;
    }
    if (sub === 'draft') return '<div class="ols-title"><small>BAN / PICK</small><h1>밴픽 준비 중…</h1></div>';
    return body0.call(this, sub);
  };
  // 채팅이 와도 무대 본문은 다시 그리지 않는다 (위의 stageDraw가 key로 막는다). 대기실 문구 수정
  const lobby0 = Online.lobby;
  Online.lobby = function (el) { lobby0.call(this, el); const n = el.querySelector('.ol-cols .pk-note'); if (n) n.textContent = '진영: 1세트는 1P가 블루, 다음 세트부터는 앞 세트에서 진 쪽이 블루입니다.'; };
  // 메타 단계가 끝나면 방장이 밴픽으로 (기존 timeline 그대로) — 그 전에 챔피언 자료를 읽어 둔다
  Promise.resolve().then(() => { try { Champions.load && Champions.load(); Stats.load && Stats.load(); Mastery.load && Mastery.load(); } catch (e) {} });
})();
