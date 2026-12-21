// 온라인 대련 경기 (2 · 3 · 4단계): 실시간 밴픽 → 같은 시드로 두 화면이 같은 경기를 본다 → 세트 결과 · 다음 세트 · 시리즈 결과
//   밴픽: 한 수마다 relay 'mv' { set, step, c, role } — 서버가 번호를 매겨 두 화면에 같은 순서로 보낸다. 규칙 검사(차례 · 이미 쓴 챔피언)는 두 화면이 똑같이 한다
//   경기: Draft.make + Draft.act + Sim.create (커리어와 같은 엔진). 두 화면이 같은 입력을 쓰도록 로컬 저장에 따라 달라지는 값(패치 보정 · 컨디션 · 숙련도 · 특성)은
//         방장이 보낸 패치 표와 카드 스냅샷(숙련도 · 특성)만 쓴다. 시드는 방 시드 + 세트 번호
//   결과: 두 화면이 각자 계산하지만 점수는 방장 화면 결과(relay 'res')를 기준으로 한다 (브라우저마다 소수 계산이 아주 드물게 다를 때 대비)
//   다음 세트: 둘 다 '다음 세트'(relay 'nx')를 누르면 시작. 진 쪽이 블루
(() => {
  const isOl = id => typeof id === 'string' && id.startsWith('ol-');
  // ICON 카드: 모든 챔피언 숙련 최대 (시그니처는 스냅샷의 sig). 예전에는 숙련 상위 14개만 보내서, 전부 20인 ICON은 아무 14개만 남고 나머지 챔피언이 '기록 없음'이 됐다 (베타 제보)
  const iconMast = c => { const sig = new Set((c.m || []).filter(e => e.sig).map(e => e.c)), M = (typeof MasteryModel !== 'undefined' && MasteryModel.MAX) || 20;
    return (Champions.list || []).map(ch => ({ c: ch.id, m: M, sig: sig.has(ch.id), g: 0 })); };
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
    // 경기 화면 진행(Live)도 공유 패치 수치로 계산: 예전에는 미리 계산만 공유값, 중계는 각자 로컬 패치값이라 같은 판 결과가 갈렸음
    if (typeof Sim !== 'undefined' && Sim.step) { const st = Sim.step; Sim.step = function (g) { return g && g.S && g.S.online && !Online.simOn ? Online.sim(() => st.apply(this, arguments)) : st.apply(this, arguments); }; }
    const tv = Draft.tacticsView; Draft.tacticsView = function (el, S) { if (!S || !S.online) return tv.apply(this, arguments); Online.sim(() => tv.call(this, el, S)); Online.tacPost(el); };
    const cr = Draft.coachR; Draft.coachR = function (S, k) { return S && S.online ? 10 : cr.apply(this, arguments); };   // 온라인: 코치 없이 같은 기준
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
        let m = []; try { m = Mastery.pool(id).slice().sort((a, b) => (b.m || 0) - (a.m || 0)).slice(0, c.icon ? 14 : 40).map(e => ({ c: e.c, m: e.m || 0, sig: !!e.sig, g: e.g || 0 })); } catch (e) {}   // ICON은 받는 쪽에서 전 챔피언 20으로 채운다 (teamOf)
        let tr = []; try { tr = (Traits.of ? Traits.of(id) : []).map(x => x.id); } catch (e) {}
        return { u: c.uid, cid: c.id, name: v.name, role: v.role, ovr: v.ovr, base: c.ovr, nation: v.nation, photo: v.photo, icon: v.icon, lv: v.lv, league: v.league, tm: v.tm, yy: v.yy, photoFit: v.photoFit, m, tr,
          team: { id: v.team.id, short: v.team.short, logo: v.team.logo, league: v.team.league, color: v.team.color } }; };
      const cards = Fantasy.ROLES.map(r => Fantasy.card(F.lineup[r])).filter(Boolean).map(lite);
      if (cards[0]) cards[0]._ft = { short: t.short || '', logo: t.logo || '', color: t.color || '#888', league: t.league || '' };
      return { name: (App.state.manager && App.state.manager.name) || '감독', team: t.name || '', cards };
    },
    // 자리(1 · 2)의 팀: 대기실 스냅샷으로 만든다 (두 화면이 같은 자료)
    teamOf(n) {
      const s = this.room.seats[n] || {}, cards = s.cards || [], ft = (cards[0] && cards[0]._ft) || {}, enh = this.room.rules.enh !== false;
      const t = { id: 'ol-' + n, name: s.team || s.name || n + 'P', short: (ft.short || s.name || n + 'P').slice(0, 6), league: ft.league || 'LCK', color: ft.color || (n === 1 ? '#3b7bff' : '#e2575c'), logo: ft.logo || '', staff: [], cl: [], rep: 3 };
      t.players = cards.map((c, i) => ({ id: `ol-${n}-${c.role || i}`, name: c.name, role: c.role, ovr: enh ? c.ovr : (c.base || c.ovr), photo: c.photo, nation: c.nation, sub: false, mast: c.icon ? iconMast(c) : c.m || [], tr: c.tr || [], age: 22 }));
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
      const M = this.M; M.set++; M.nx = {}; M.seen = {}; M.spd = null; M.pz = false; M.skip = 0; M.sub = 'draft';
      const b = this.blueSlot(), teams = { B: 'ol-' + b, R: 'ol-' + (b === 1 ? 2 : 1) };
      const S = Draft.make({ series: M.series, teams, us: this.slot === b ? 'B' : 'R', mode: 'direct' });
      S.id = `ol:${this.room.seed}:${M.set}`; S.online = true; S.game = M.set; if (!this.room.rules.fearless) S.fearless = [];
      M.S = S; this.dsel = null; this.drole = null; Draft.sel = null; Draft.sels = []; Draft.q = ''; Draft.roleF = 'ALL'; this.turnAt = Date.now();
      try { Draft.overlay(this.introHtml(), 2400); } catch (e) {}
      this.stageDraw(true);
    },
    // relay 처리 (서버 순서 그대로)
    relay(m) {
      const d = m.data || {}, M = this.M;
      if (m.kind === 'meta') { this.meta = d.tiers || d; this.pow = d.pow || this.pow || {}; return; }
      if (!M) return;
      if (m.kind === 'mv') return this.move(d);
      if (m.kind === 'tac') return this.tacIn(d);
      if (m.kind === 'res' && d.set) { M.hostRes[d.set] = d; return; }
      if (m.kind === 'spd' && d.set === M.set) { M.spd = d.s; M.pz = !!d.pz; if (!this.host()) this.liveApply(); return; }
      if (m.kind === 'skip' && d.set === M.set) { M.skip = 1; if (!this.host()) this.liveApply(); return; }
      if (m.kind === 'seen' && d.set === M.set) { (M.seen ||= {})[m.from] = 1; this.bgSkip(); return this.resDraw(); }
      if (m.kind === 'nx' && d.set === M.set) { M.nx[m.from] = 1; if (M.nx[1] && M.nx[2] && M.sub === 'res') this.setStart(); else this.resDraw(); }
    },
    move(d) {
      const M = this.M, S = M && M.S; if (!S || S.done || d.set !== M.set || d.step !== S.step) return;
      if (!Champions.byId[d.c] || Draft.taken(S).has(d.c)) return;
      try { this.sim(() => Draft.act(S, d.c, d.role || null)); } catch (e) { console.error('[online act]', e); }
      this.dsel = null; this.drole = null; this.turnAt = Date.now();
      if (Draft.ORDER[d.step][1] === 'pick') { const k = Draft.ORDER[d.step][0]; try { Draft._reveal = [{ c: d.c, k, n: S.picks[k].length }]; Draft.overlay(Draft.revealHtml(S), 1700); } catch (e) {} Draft._reveal = null; }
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
      const M = this.M; if (M && M.sub === 'tac' && M.S) return this.tacTick();
      if (!M || M.sub !== 'draft' || !M.S || M.S.done) return;
      const lim = +this.room.rules.timer || 0, el = this.stage && this.stage.querySelector('.od-time'); if (!lim) { if (el) el.textContent = '∞'; return; }
      const left = Math.ceil((this.turnAt + lim * 1000 - Date.now()) / 1000); if (el) { el.textContent = Math.max(0, left); el.classList.toggle('low', left <= 10); }
      const S = M.S, k = Draft.ORDER[S.step][0];
      if (left <= 0 && this.myTurn() && this._autoStep !== S.step) { this._autoStep = S.step; const a = Draft.sel && !Draft.taken(S).has(Draft.sel) ? { c: Draft.sel, role: null } : this.autoPick(k); if (a) this.lock(a.c, a.role, 'time'); }
      // 상대가 끊겼거나 응답이 없으면 (제한 시간 + 8초) 내 화면이 대신 둔다
      if (left <= -8 && !this.myTurn() && this._autoStep !== S.step) { this._autoStep = S.step; const a = this.autoPick(k); if (a) this.lock(a.c, a.role, 'away'); }
    },
    // ---------- 밴픽 화면: 커리어 밴픽 보드(draftui.js의 d2)를 그대로 쓴다. 코치 노트 자리에 채팅 ----------
    //   칸 · 밴 · 정보 카드 · 챔피언 목록은 Draft.slot/banRow/card/drawGrid. 확정만 relay로 보낸다 (두 화면이 같은 순서로 Draft.act)
    tm(t, cls) { return G.team(t, cls).replace(/ data-tt="[^"]*"/, ''); },
    seatName(k) { const t = Draft.side(this.M.S, k); return (this.room.seats[+t.id.slice(3)] || {}).name || t.short; },
    // 메타 등급은 방장이 보낸 표 기준 (두 화면이 같은 등급을 본다)
    withTier(fn) { const t0 = Draft.tier; Draft.tier = c => this.tierOf(c) || 'C'; try { return this.sim(fn); } finally { Draft.tier = t0; } },
    draftBody() {
      const M = this.M, S = M.S, st = Draft.ORDER[Math.min(S.step, Draft.ORDER.length - 1)], k = st[0], mine = this.myTurn(), us = S.us, sc = this.score();
      const B = Draft.side(S, 'B'), R = Draft.side(S, 'R'), lim = +this.room.rules.timer || 0, nB = +B.id.slice(3), nR = +R.id.slice(3);
      const side = k2 => `<section class="d2-team ${k2 === 'B' ? 'b' : 'r'}"><h4>${k2 === 'B' ? `<span>${UI.esc(this.seatName('B'))} · 블루</span>` : `<span>레드 · ${UI.esc(this.seatName('R'))}</span>`}</h4>${[0, 1, 2, 3, 4].map(i => Draft.slot(S, k2, i)).join('')}
        <p class="d2-hint">${k2 === us ? '포지션은 고른 챔피언에 맞춰 자동으로 배치됩니다.' : '상대 픽은 순서대로 놓입니다.'}</p></section>`;
      return this.withTier(() => `
      <div class="d2 od2">
        <header class="d2-top">
          <div class="d2-tm">${this.tm(B, 'lg')}<b>${UI.esc(this.seatName('B'))}</b><small>블루${us === 'B' ? ' · 나' : ''}</small>${M.series.bo > 1 ? `<span class="d2-sc">${sc[nB] || 0}</span>` : ''}</div>
          <div class="d2-mid">
            <div class="d2-ev">SET ${M.set}${M.series.bo > 1 ? ' · ' + M.series.bo + '판 ' + this.need() + '선승' : ' · 단판'}${(S.fearless || []).length ? ' · 피어리스' : ''}</div>
            <div class="d2-ph"><span>${Draft.PHASE(S.step)}</span><b class="${k === 'B' ? 'b' : 'r'}${mine ? ' od-me' : ''}">${mine ? '▶ 내 차례' : UI.esc(this.seatName(k)) + ' 차례 · 기다리는 중'} · ${st[1] === 'ban' ? '밴' : '픽'}</b><em class="dr-timer od-time ${mine ? 'on' : ''}">${lim || '∞'}</em></div>
            <div class="d2-steps">${Draft.ORDER.map(([k2, kind], i) => `<i class="${i < S.step ? k2.toLowerCase() : i === S.step ? 'now' : ''} ${kind}"></i>`).join('')}</div>
          </div>
          <div class="d2-tm r">${M.series.bo > 1 ? `<span class="d2-sc">${sc[nR] || 0}</span>` : ''}<small>${us === 'R' ? '나 · ' : ''}레드</small><b>${UI.esc(this.seatName('R'))}</b>${this.tm(R, 'lg')}</div>
        </header>
        <div class="d2-bans"><div class="d2-bside">${Draft.banRow(S, 'B')}</div><div class="d2-lock">${(S.fearless || []).length ? `<b>${S.fearless.length}</b>피어리스로 잠김` : ''}</div><div class="d2-bside r">${Draft.banRow(S, 'R')}</div></div>
        <main class="d2-main">
          ${side('B')}
          <section class="d2-pool">
            <div class="d2-bar">
              <div class="d2-tabs">${['ALL', ...G.ROLES].map(r => `<button class="${Draft.roleF === r ? 'on' : ''}" data-r="${r}">${r === 'ALL' ? '전체' : G.pos(r) + G.ROLE_KO[r]}</button>`).join('')}</div>
              <input class="d2-q" type="search" placeholder="챔피언 검색" value="${UI.esc(Draft.q)}" autocomplete="off">
              <select class="d2-sort">${[['meta', '메타 등급'], ['us', '내 숙련도'], ['opp', '상대 숙련도'], ['name', '이름']].map(([v, l]) => `<option value="${v}" ${Draft.sort === v ? 'selected' : ''}>정렬: ${l}</option>`).join('')}</select>
            </div>
            <div class="d2-legend"><span><i class="d2-t S">S</i> 메타 등급 (방장 패치)</span><span><i class="d2-s">SIG</i> 내 시그니처</span><span><i class="d2-o"></i> 상대가 잘함</span><span>두 번 누르면 바로 확정</span></div>
            <div class="d2-grid"></div>
            ${Draft.card(S)}
          </section>
          ${side('R')}
          <aside class="d2-coach od-chat">
            <div class="d2-ch-h"><div><b>채팅</b><small>${UI.esc(this.seatName('B'))} vs ${UI.esc(this.seatName('R'))}</small></div></div>
            <div class="ol-log od-log">${this.chatHtml()}</div>
            <div class="od-say"><input id="ol-msg" class="od-msg" maxlength="200" placeholder="메시지 입력 (Enter)" autocomplete="off"><button class="btn-primary" data-o="say2">보내기</button></div>
          </aside>
        </main>
      </div>`);
    },
    gridDraw(b) { const S = this.M.S, e0 = Draft.el; Draft.el = b; try { this.withTier(() => Draft.drawGrid(S)); } finally { Draft.el = e0; } },
    draftDraw() {
      const b = this.stage && this.stage.querySelector('.ols-body'); if (!b || !this.M || this.M.sub !== 'draft') return;
      const q = b.querySelector('.d2-q'), m = b.querySelector('.od-msg'), act = document.activeElement, foc = q && act === q ? 'q' : m && act === m ? 'm' : '';
      const gs = (b.querySelector('.d2-grid') || {}).scrollTop || 0, mv = m ? m.value : '';
      b.innerHTML = this.draftBody(); this.gridDraw(b);
      const g = b.querySelector('.d2-grid'); if (g) g.scrollTop = gs;
      const m2 = b.querySelector('.od-msg'); if (m2) m2.value = mv;
      const L = b.querySelector('.od-log'); if (L) L.scrollTop = L.scrollHeight;
      if (foc) { const n = b.querySelector(foc === 'q' ? '.d2-q' : '.od-msg'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
      this.tick(); this.topDraw(); this.turnAlert();
    },
    // 내 차례가 되면: 화면 테두리가 빛나고, 가운데에 '내 차례' 배너 · 짧은 알림음, 다른 탭을 보고 있으면 탭 제목이 깜빡인다
    turnAlert() {
      const M = this.M, S = M && M.S, mine = !!(S && M.sub === 'draft' && this.myTurn()), st = this.stage; if (!st) return;
      st.classList.toggle('od-myturn', mine);
      const key = mine ? M.set + ':' + S.step : null;
      if (mine && this._turnKey !== key) {
        this._turnKey = key; const kind = Draft.ORDER[S.step][1] === 'ban' ? '밴' : '픽';
        const bn = document.createElement('div'); bn.className = 'od-turn-bn'; bn.innerHTML = `<small>${Draft.PHASE(S.step)}</small><b>내 차례</b><span>챔피언을 ${kind}하세요</span>`;
        st.appendChild(bn); setTimeout(() => bn.remove(), 1600);
        this.ding();
        if (document.hidden) this.titleBlink(`▶ 내 차례 (${kind})`);
      }
      if (!mine) this._turnKey = null;
    },
    ding() {
      try { const ac = PackFX.ac(); if (!ac) return; const v = ((typeof Settings !== 'undefined' && Settings.load().volume) ?? 60) / 100; if (v <= 0) return;
        [[880, 0], [1320, .11]].forEach(([f, t]) => { const o = ac.createOscillator(), gn = ac.createGain(); o.type = 'sine'; o.frequency.value = f; const t0 = ac.currentTime + t;
          gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(.18 * Math.max(.3, v), t0 + .02); gn.gain.exponentialRampToValueAtTime(.001, t0 + .35); o.connect(gn).connect(ac.destination); o.start(t0); o.stop(t0 + .4); }); } catch (e) {}
    },
    titleBlink(txt) {
      if (this._blink) return; const t0 = document.title; let on = false;
      this._blink = setInterval(() => { if (!document.hidden || !this.M || this.M.sub !== 'draft' || !this.myTurn()) { clearInterval(this._blink); this._blink = null; document.title = t0; return; } on = !on; document.title = on ? txt : t0; }, 900);
    },
    introHtml() {
      const M = this.M, S = M.S, B = Draft.side(S, 'B'), R = Draft.side(S, 'R'), sc = this.score(), nB = +B.id.slice(3), nR = +R.id.slice(3);
      return `<div class="d2-intro"><div class="d2-vs">
        <div class="d2-vsd">${this.tm(B, 'xl')}<b>${UI.esc(this.seatName('B'))}</b><small>블루 진영${S.us === 'B' ? ' · 나' : ''}</small></div>
        <div class="d2-vsc"><small>온라인 대련 · SET ${M.set}</small>${M.series.bo > 1 ? `<b>${sc[nB] || 0} : ${sc[nR] || 0}</b><em>${M.series.bo}판 ${this.need()}선승</em>` : '<b>VS</b><em>단판</em>'}</div>
        <div class="d2-vsd r">${this.tm(R, 'xl')}<b>${UI.esc(this.seatName('R'))}</b><small>레드 진영${S.us === 'R' ? ' · 나' : ''}</small></div>
      </div><div class="d2-lt">밴픽 준비 중…</div><div class="d2-lbar"><i></i></div></div>`;
    },
    choose(c) { if (!c) return; Draft.sel = c; this.dsel = c; this.draftDraw(); },
    lockSel() { const c = Draft.sel; if (!this.myTurn() || !c || Draft.taken(this.M.S).has(c)) return; this.lock(c, null); },
    draftBind(b) {
      b.addEventListener('input', e => { if (e.target.classList.contains('d2-q')) { Draft.q = e.target.value; this.gridDraw(b); } });
      b.addEventListener('change', e => { if (e.target.classList.contains('d2-sort')) { Draft.sort = e.target.value; this.gridDraw(b); } });
      b.addEventListener('keydown', e => { if (e.target.classList.contains('od-msg') && e.key === 'Enter' && !e.isComposing) this.say(b.querySelector('.od-chat')); });
      b.addEventListener('click', e => {
        if (!this.M || this.M.sub !== 'draft') return;
        if (e.target.closest('[data-o="say2"]')) return this.say(b.querySelector('.od-chat'));
        const tab = e.target.closest('.d2-tabs [data-r]'); if (tab) { Draft.roleF = tab.dataset.r; return this.draftDraw(); }
        if (e.target.closest('.dr-lockin')) return this.lockSel();
        const pb = e.target.closest('[data-pair]'); if (pb) return;
        const c = e.target.closest('.d2-grid [data-c]'); if (c && !c.classList.contains('off')) return this.choose(c.dataset.c);   // 상대 차례에도 눌러서 정보를 볼 수 있다
      });
      b.addEventListener('dblclick', e => { const c = e.target.closest('.d2-grid [data-c]'); if (c && !c.classList.contains('off') && this.myTurn()) { Draft.sel = c.dataset.c; this.lockSel(); } });
    },
    // ---------- 밴픽 끝 → 경기 ----------
    // ---------- 밴픽 끝 → 전술 회의 (60초) → 경기 ----------
    //   커리어 전술 화면(tacticsui.js)을 그대로 쓴다. 확정하면 relay 'tac' { set, k, T, picks } — 픽 스왑까지 담는다
    //   두 진영이 다 오면 같은 입력으로 경기를 계산한다. 시간이 지나면 지금 고른 전술로 자동 확정, 상대가 끝내 안 보내면 상대 코치 추천으로
    TAC_TIME: 60,
    draftDone() {
      const M = this.M, S = M.S;
      if (!S.tactics || !S.tactics[S.us] || !S.tactics[S.us].plan) this.sim(() => Draft.initTactics(S));
      M.tac = {}; M.tacAt = Date.now(); M.tacSent = false; Draft._swap = null;
      try { const t0 = Draft.st; Draft.st = () => S; try { Draft.overlay(Draft.doneHtml(S).replace('전술 회의로 넘어갑니다…', `전술 회의 ${this.TAC_TIME}초`), 2600); } finally { Draft.st = t0; } } catch (e) {}
      M.sub = 'tac'; this.stageDraw(true);
      const early = M.tacEarly && M.tacEarly[M.set]; if (early) Object.values(early).forEach(d => this.tacIn(d));
    },
    tacDraw() { const b = this.stage && this.stage.querySelector('.ols-body'); if (!b || !this.M || this.M.sub !== 'tac') return; Draft.tacticsView(b, this.M.S); },
    // 커리어 전술 화면을 온라인에 맞게: 타이머 · 확정 버튼 · 코치 이름 · 팀 툴팁
    tacPost(el) {
      const M = this.M; if (!M || M.sub !== 'tac') return;
      el.querySelectorAll('[data-tt]').forEach(x => x.removeAttribute('data-tt'));
      const ph = el.querySelector('.d2-ph'); if (ph) ph.innerHTML = `<span>전술 회의</span><em class="dr-timer od-tac-time on">${Math.max(0, Math.ceil((M.tacAt + this.TAC_TIME * 1000 - Date.now()) / 1000))}</em>`;
      const ch = el.querySelector('.t3-right .d2-ch-h'); if (ch) ch.innerHTML = '<div><b>전술 분석</b><small>두 조합을 비교한 조언입니다</small></div>';
      const ft = el.querySelector('.dr-tac-foot'), opp = M.S.us === 'B' ? 'R' : 'B';
      if (ft) ft.innerHTML = M.tacSent
        ? `<span class="cr-dim">전술을 확정했습니다. ${M.tac[opp] ? '' : UI.esc(this.seatName(opp)) + ' 님의 전술을 기다리는 중…'}</span><button class="btn-primary" disabled>확정 완료</button>`
        : `<span class="cr-dim">★ 추천 · ${this.TAC_TIME}초 안에 확정하지 않으면 지금 고른 전술로 시작합니다${M.tac[opp] ? ' · 상대는 확정했습니다' : ''}</span><button class="btn-ghost dr-rec">추천대로</button><button class="btn-primary od-tac-ok">전술 확정 ▶</button>`;
      if (M.tacSent) el.querySelectorAll('.t3-main button').forEach(x => { x.disabled = true; });
      if (!el._olTac) { el._olTac = 1; el.addEventListener('click', e => { if (e.target.closest('.od-tac-ok')) { e.stopPropagation(); this.tacSend(); } }, true); }
    },
    tacPack(k, T) { const S = this.M.S; return { set: this.M.set, k, T: JSON.parse(JSON.stringify({ ...T, ins: Draft.insOf(T) })), picks: S.picks[k].map(x => ({ c: x.c, role: x.role, pid: x.pid })) }; },
    tacSend(by) {
      const M = this.M, S = M && M.S; if (!S || M.sub !== 'tac' || M.tacSent) return;
      const T = S.tactics[S.us]; if (G.ROLES.some(r => !T.roles[r])) T.roles = { ...(S.rec || {}).roles, ...T.roles };
      M.tacSent = true; this.send({ t: 'relay', kind: 'tac', data: { ...this.tacPack(S.us, T), by: by || null } }); this.tacDraw();
    },
    tacIn(d) {
      const M = this.M; if (!M || !d || !d.k) return;
      if (d.set !== M.set || M.sub !== 'tac') { if (d.set >= M.set) ((M.tacEarly ||= {})[d.set] ||= {})[d.k] = d; return; }   // 아직 밴픽 연출 중이면 받아 둔다
      if (M.tac[d.k]) return;   // 먼저 온 것만 (서버 순서)
      M.tac[d.k] = d;
      if (M.tac.B && M.tac.R) return this.tacGo(); this.tacDraw();
    },
    // 상대가 응답이 없을 때: 상대 코치 추천 전술 (두 화면이 같은 값을 계산한다)
    tacAway(k) { const S = this.M.S; return this.sim(() => Draft.applyPlan(S, k, Draft.recPlan(S, k))); },
    tacGo() {
      const M = this.M, S = M.S;
      ['B', 'R'].forEach(k => { const d = M.tac[k]; const ok = (d.picks || []).length === 5 && d.picks.every(x => Champions.byId[x.c] && G.ROLES.includes(x.role)) && new Set(d.picks.map(x => x.c)).size === 5 && d.picks.every(x => S.picks[k].some(y => y.c === x.c));
        if (ok) S.picks[k] = d.picks.map(x => ({ c: x.c, role: x.role, pid: x.pid }));
        S.tactics[k] = d.T && d.T.roles ? d.T : this.tacAway(k); S.tactics[k].ins = Draft.insOf(S.tactics[k]); });
      S.phase = 'ready';
      M.series.games.push({ game: S.game, teams: S.teams, bans: S.bans, picks: S.picks, tactics: S.tactics });
      // 결과를 먼저 끝까지 계산해 둔다 (방장 결과를 점수 기준으로 보낸다)
      //   한 번에 끝까지 계산하면 0.5~2초 멈춰서, 10ms씩 나눠 계산 (결과는 같음). 경기 화면은 계산이 끝난 뒤에 연다 (두 계산이 섞이지 않게)
      M.myRes = null; M.simDone = false; const setNo = M.set;
      // 미리 계산한 결과는 방장만 보낸다 → 손님은 계산하지 않고 바로 경기 화면으로 (손님만 늦게 시작해 결과를 못 보던 문제 방지)
      let g = null, n = 0; if (this.host()) { try { g = this.sim(() => Sim.create(S, S.game)); } catch (e) { console.error('[online sim]', e); } } if (!g) M.simDone = true;
      const fin = () => {
        if (this.M !== M || M.set !== setNo) return;
        const res = g && g.over ? { win: g.over.win, t: g.t, k: [g.side.B.kills, g.side.R.kills] } : null;
        M.myRes = res; M.simDone = true;
        if (this.host() && res) this.send({ t: 'relay', kind: 'res', data: { set: M.set, win: +S.teams[res.win].slice(3), t: res.t, k: res.k } });
      };
      const run = () => {
        if (this.M !== M || M.set !== setNo || !g) return;
        try { this.sim(() => { const t0 = performance.now(), lim = document.hidden ? 1e9 : 10; while (!g.over && n++ < 6000 && performance.now() - t0 < lim) Sim.step(g); }); } catch (e) { console.error('[online sim]', e); g = null; return fin(); }
        if (g.over || n >= 6000) fin(); else setTimeout(run, 0);
      };
      if (g) run();
      M.sub = 'ready'; this.stageDraw(true);
      clearTimeout(this._go); const t0 = Date.now(); const go = () => { if (this.M !== M || M.set !== setNo) return; if (!M.simDone || Date.now() - t0 < 3800) { this._go = setTimeout(go, 100); return; } this.liveStart(); }; this._go = setTimeout(go, 100);
    },
    tacTick() {
      const M = this.M, S = M.S, left = Math.ceil((M.tacAt + this.TAC_TIME * 1000 - Date.now()) / 1000), opp = S.us === 'B' ? 'R' : 'B';
      const el = this.stage && this.stage.querySelector('.od-tac-time'); if (el) { el.textContent = Math.max(0, left); el.classList.toggle('low', left <= 10); }
      if (left <= 0 && !M.tacSent) this.tacSend('time');
      if (left <= -8 && !M.tac[opp] && M.awayTac !== M.set) { M.awayTac = M.set; this.send({ t: 'relay', kind: 'tac', data: { ...this.tacPack(opp, this.tacAway(opp)), by: 'away' } }); }
    },
    readyBody() {
      const S = this.M.S, row = k => { const t = Draft.side(S, k); return `<div class="od-sum ${k === 'B' ? 'b' : 'r'}"><h4>${UI.esc((this.room.seats[+t.id.slice(3)] || {}).name || t.short)} <small>${k === 'B' ? 'BLUE' : 'RED'}</small></h4><div>${S.picks[k].slice().sort((a, b) => G.ROLES.indexOf(a.role) - G.ROLES.indexOf(b.role)).map(x => { const ch = Champions.byId[x.c] || {}, p = Player.find(x.pid); return `<span><img src="${ch.icon}" alt=""><b>${UI.esc(ch.name || x.c)}</b><small>${UI.esc(p ? p.p.name : '')}</small></span>`; }).join('')}</div></div>`; };
      return `<div class="ols-title od-ready"><small>SET ${this.M.set}</small><h1>밴픽 완료</h1>${row('B')}${row('R')}<p class="ols-wait">곧 경기가 시작됩니다…</p></div>`;
    },
    async liveStart() {
      const M = this.M; if (!M || M.sub !== 'ready') return;
      M.sub = 'live'; this.stageDraw(true);
      const b = this.stage.querySelector('.ols-body'), host = document.createElement('div'); host.className = 'ol-live-host'; b.replaceChildren(host);
      Live.g = this.sim(() => Sim.create(M.S, M.S.game)); Live.speed = this.host() ? Live.prefSpeed() : (M.spd || 1); Live.feedSeen = 0; Live.banners = []; Live.capQ = []; Live.capSeen = 0;
      await Live.render(host);
      host.querySelectorAll('.lv-exit').forEach(x => x.remove());
      this.liveCtl(host);
    },
    // 배속 · 일시정지 · 결과로: 방장만 정하고 손님 화면은 따라간다 (relay 'spd' { s, pz } · 'skip'). 예전에는 각자 바꿀 수 있어 두 화면 진행이 어긋났다 (베타 제보)
    liveCtl(host) {
      const M = this.M, c = host.querySelector('.lv-ctrl'); if (!c) return;
      if (this.host()) {
        const send = () => setTimeout(() => this.send({ t: 'relay', kind: 'spd', data: { set: M.set, s: Live.speed, pz: !Live.playing && !(Live.g && Live.g.over) } }), 0);
        c.querySelectorAll('.lv-speed button, .lv-pause').forEach(b => b.addEventListener('click', send));
        const sk = c.querySelector('.lv-skip'); if (sk) sk.addEventListener('click', () => this.send({ t: 'relay', kind: 'skip', data: { set: M.set } }), true);
        send();
        c.insertAdjacentHTML('beforeend', '<small class="od-ctl-note">배속 · 일시정지는 상대 화면에도 똑같이 적용됩니다</small>');
      } else {
        c.classList.add('od-guest');
        c.insertAdjacentHTML('beforeend', '<small class="od-ctl-note">배속 · 일시정지 · 결과로는 방장이 정합니다</small>');
        this.liveApply();
      }
    },
    // 다른 탭을 보는 동안에는 중계 화면(애니메이션)이 멈춘다 → 상대가 이미 경기를 다 봤으면 결과로 바로 넘긴다 (다음 세트가 안 넘어가던 원인)
    bgSkip() {
      const M = this.M; if (!M || M.sub !== 'live' || !document.hidden || !Object.keys(M.seen || {}).some(n => +n !== this.slot)) return;
      const g = Live.g, sk = Live.el && Live.el.querySelector('.lv-skip'); if (g && !g.over && sk) sk.click();
    },
    liveApply() {
      const M = this.M; if (!M || M.sub !== 'live' || !Live.g || Live.g.S !== M.S || !Live.el) return;
      const g = Live.g, el = Live.el;
      if (M.skip) { if (!g.over) { const sk = el.querySelector('.lv-skip'); if (sk) sk.click(); } return; }
      const s = M.spd || 1; if (Live.speed !== s) { Live.acc = (Live.acc || 0) * Live.speed / s; Live.speed = s; }
      el.querySelectorAll('.lv-speed button').forEach(b => b.classList.toggle('on', +b.dataset.s === s));
      if (!g.over) { Live.playing = !M.pz; const pb = el.querySelector('.lv-pause'); if (pb) pb.textContent = M.pz ? '방장이 일시정지' : '일시정지'; }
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
      if (M.sub !== 'res') this.send({ t: 'relay', kind: 'seen', data: { set: M.set } });   // 상대 화면에 '경기 끝까지 봤음' 표시
      M.sub = 'res'; const ov = Live.el && Live.el.querySelector('.lv-over'); if (ov) { ov.innerHTML = ''; ov.classList.add('od-ovr'); }
      this.liveStop(); this.resDraw();
      const fin = this.over(); if (fin && !M.done) { M.done = true; this.record(fin); }
    },
    record(w) { try { const F = Fantasy.F(); const r = (F.duel ||= { w: 0, l: 0 }); if (w === this.slot) r.w++; else r.l++; } catch (e) {} },
    resHtml() {
      const M = this.M, game = M.series.games.find(x => x.game === M.set), w = game && game.result ? +String(game.result.win).slice(3) : 0, sc = this.score(), fin = this.over(), me = this.slot, S = this.room.seats;
      const nm = n => UI.esc((S[n] || {}).name || n + 'P');
      const btn = fin ? (this.host() ? '<button class="btn-primary" data-o="lobby">대기실로</button>' : '<p class="ols-wait">방장이 대기실로 돌아가면 함께 돌아갑니다.</p>')
        : `<button class="btn-primary" data-o="nx"${M.nx[me] ? ' disabled' : ''}>${M.nx[me] ? '상대를 기다리는 중…' : '다음 세트'}</button><small class="od-nx">${[1, 2].map(n => `${nm(n)} ${M.nx[n] ? '<b class="ok">준비 ✓</b>' : n === me || (M.seen || {})[n] ? '결과 보는 중' : '<b class="wt">아직 경기 보는 중…</b>'}`).join(' · ')}</small>`;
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
      if (ph !== 'draft' && this.M) {
        // 아직 결과 화면까지 못 간 세트가 있는데 방장이 대기실로 돌아가면: 방장이 보낸 결과로 채워 대련 기록이 빠지지 않게 (2026-12-10)
        const M = this.M; try { if (!M.done) { (M.series.games || []).forEach(x => { const hr = (M.hostRes || {})[x.game]; if (!x.result && hr) x.result = { win: 'ol-' + hr.win }; }); const fin = this.over(); if (fin) { M.done = true; this.record(fin); } } } catch (e) {}
        this.liveStop(); clearTimeout(this._go); this.M = null; this.draw();
      }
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
      if (sub === 'draft' && this.M) this.draftDraw();
      else if (sub === 'tac') this.tacDraw();
      else if (sub === 'ready') b.innerHTML = this.readyBody();
      else if (sub === 'live') { /* liveStart가 채운다 */ }
      else if (sub === 'res') this.resDraw();
      else b.innerHTML = body0.call(this, sub);
    }
    this.topDraw();
  };
  document.addEventListener('visibilitychange', () => { try { Online.bgSkip(); } catch (e) {} });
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
