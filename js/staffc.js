// 코칭스태프 계약
//   재계약: 만료 60일 전에 묻는다 (재계약 2년 · 1년 · 내보내기). 답이 없으면 예전처럼 사무국이 1년 연장 (js/contract.js)
//   채용 공고: 역할(밴픽 · 전술 · 육성 · 선수 관리 · 무관)을 정해 올리면 5일 뒤 지원자 3~5명 (FA 코치 · 2군 코치 출신 · 은퇴 선수 출신 신인 코치)
//   해임: 남은 계약 연봉의 절반을 위약금으로 내고 바로 내보낸다 (시즌 중이면 선수단 분위기 조금 ↓)
//   코치 빼가기: 다른 팀이 우리 코치를 헤드 코치로 데려가려 한다 — 보내면 보상금, 붙잡으려면 연봉 인상 (거절당할 수 있다)
//   AI 구단: 스토브리그에 가장 약한 코치를 바꾸기도 한다 (뉴스)
//   저장: App.state.sx = { add: {팀: [코치]}, rem: {팀: {id: 1}}, stats: {id: 능력치}, ad, cands, pool }
const StaffC = {
  st() { const s = (App.state.sx ||= {}); s.add ||= {}; s.rem ||= {}; s.stats ||= {}; s.cands ||= []; s.pool ||= []; s.renew ||= {}; return s; },
  my() { return Roster.team(); },
  r(k) { return G.rand((App.state.seed || '') + ':sx:' + k, 'sx'); },
  ROLES: [['any', '역할 무관'], ['draft', '밴픽'], ['tactic', '전술'], ['develop', '육성'], ['manage', '선수 관리']],
  MAX: 6,
  NICK: ['Ares', 'Bean', 'Cain', 'Daeny', 'Edge', 'Flame', 'Ghost', 'Hope', 'Ian', 'Joker', 'Kane', 'Lilac', 'Moon', 'Nova', 'Orca', 'Pilot', 'Quill', 'Rookie', 'Sage', 'Tiger', 'Umbra', 'Vex', 'Wolf', 'Xeno', 'Yeti', 'Zest', 'Blank', 'Crow', 'Dove', 'Ember', 'Frost', 'Glow', 'Haze', 'Iris', 'Jade', 'Kite', 'Lumen', 'Mist', 'Nimbus', 'Onyx'],
  apply() {
    const s = this.st();
    App.db.teams.forEach(t => {
      const rem = s.rem[t.id] || {}; t.staff = (t.staff || []).filter(x => !rem[x.id]);
      (s.add[t.id] || []).forEach(o => { if (!t.staff.some(x => x.id === o.id)) t.staff.push({ ...o, team: t.id }); });
    });
    Object.entries(s.stats).forEach(([id, v]) => { Coach.data[id] = v; });
    Coach._c = {};
  },
  sum(c) { return Coach.STATS.reduce((a, [k]) => a + (c[k] || 0), 0); },
  salaryFor(st, t) { const avg = this.sum(st) / 4; return Contract.r1(Math.max(.3, (.4 + Math.max(0, avg - 7) * .32) * ({ LCK: 1, LPL: 1.2, LEC: .7, LCS: .8 }[(t || this.my()).league] || 1) * (st.traits.length ? 1.2 : 1))); },
  // 코치 옮기기 (to 없으면 FA 풀로)
  move(c, fromId, toId, contract) {
    const s = this.st(), clean = { id: c.id, name: c.name, realName: c.realName || '', nativeName: c.nativeName || '', nation: c.nation || '', photo: c.photo || null, role: 'COACH', age: c.age, made: c.made };
    if (fromId) { (s.rem[fromId] ||= {})[c.id] = 1; s.add[fromId] = (s.add[fromId] || []).filter(x => x.id !== c.id); }
    if (!s.stats[c.id]) s.stats[c.id] = c.stats || Coach.of(c, App.db.teams.find(x => x.id === fromId) || this.my());
    if (toId) { if (s.rem[toId]) delete s.rem[toId][c.id]; (s.add[toId] ||= []).push({ ...clean, team: toId }); s.pool = s.pool.filter(x => x.id !== c.id); if (contract) Contract.st().contracts[c.id] = { ...contract, signed: Clock.today() }; }
    else if (!s.pool.some(x => x.id === c.id)) s.pool.push(clean);
    this.apply();
  },
  // 후보 만들기
  gen(focus, q, salt) {
    const r = Ident.rng('sxgen:' + salt), nick = this.NICK[Math.floor(r() * this.NICK.length)] + (r() < .3 ? String(Math.floor(r() * 9) + 1) : '');
    const id = 'cx-' + salt.replace(/[^a-z0-9]/gi, '').slice(-12) + Math.floor(r() * 1e4), nat = r() < .85 ? 'South Korea' : 'China';
    const st = { traits: [], head: false }; Coach.STATS.forEach(([k]) => { st[k] = Math.max(4, Math.min(18, Math.round(q + (r() - .5) * 5 + (k === focus ? 3 : 0)))); });
    if (r() < .25) { const pool = Object.keys(Coach.TRAITS).filter(k => !Coach.TRAITS[k][3] && (focus === 'any' || Coach.TRAITS[k][2] === focus)); if (pool.length) st.traits.push(pool[Math.floor(r() * pool.length)]); }
    const kind = r() < .5 ? '2군 코치 출신' : '은퇴 선수 출신 신인 코치';
    const o = Ident.fill({ id, name: nick, nation: nat, role: 'COACH' }, { ref: Clock.today(), age: 27 + Math.floor(r() * 12) });
    return { ...o, made: true, kind, stats: st };
  },
  post(focus) {
    const s = this.st(), t = this.my(); if (!t) return;
    s.ad = { focus, date: Clock.today(), ready: Store.addDays(Clock.today(), 5) }; s.cands = [];
    Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `코치 채용 공고를 올렸습니다 (${this.ROLES.find(x => x[0] === focus)[1]})`, link: 'club-staff', body: '5일 뒤 지원자 명단을 정리해 드리겠습니다.' });
  },
  daily(today) {
    const s = this.st(), t = this.my(); if (!t || App.state.unemployed) return;
    // 채용 공고 → 지원자
    if (s.ad && !s.ad.done && today >= s.ad.ready) {
      const f = s.ad.focus, q = 7 + Fame.team(t) * .06, n = 3 + Math.floor(this.r(today + 'n') * 3);
      const fa = s.pool.slice(0, 2).map(c => ({ ...c, kind: 'FA 코치', stats: s.stats[c.id] || Coach.of(c, t) }));
      s.cands = [...fa, ...Array.from({ length: Math.max(1, n - fa.length) }, (_, i) => this.gen(f, q + (this.r(today + i) - .4) * 4, today + ':' + i))];
      s.cands.forEach(c => { c.ask = this.salaryFor(c.stats, t); });
      s.ad.done = true;
      Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `코치 지원자 ${s.cands.length}명`, priority: 'todo', link: 'club-staff', body: `채용 공고에 ${s.cands.length}명이 지원했습니다. 코칭스태프 화면에서 확인하고 계약할 수 있습니다.` });
    }
    // 재계약: 만료 60일 전
    (t.staff || []).forEach(p => {
      const c = Contract.of(p, t); if (!c.end) return;
      const left = Fmt.daysBetween(today, c.end);
      if (left === 60 && !s.renew[p.id + c.end]) {
        s.renew[p.id + c.end] = 1;
        const st = Coach.of(p, t), raise = Contract.r1(c.salary * (1.05 + Math.min(.2, Math.max(0, this.sum(st) / 4 - 10) * .03)));
        Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} 코치 계약 만료 60일 전`, priority: 'todo', link: 'club-staff', ctx: { pid: p.id, end: c.end, raise, on: c.end },
          body: `${p.name} 코치의 계약이 ${Fmt.dayLabel(c.end)}에 끝납니다.\n\n지금 연봉 ${Player.money(c.salary)} 원 · 재계약 요구 ${Player.money(raise)} 원\n능력치: ${Coach.STATS.map(([k, l]) => `${l} ${st[k]}`).join(' · ')}${st.traits.length ? `\n특성: ${st.traits.map(x => (Coach.TRAITS[x] || [x])[0]).join(', ')}` : ''}`,
          choices: [{ label: `2년 재계약 (${Player.money(raise)})`, act: 'sxRenew', arg: 2, reply: '2년 재계약을 맺었습니다.' }, { label: `1년 재계약 (${Player.money(raise)})`, act: 'sxRenew', arg: 1, reply: '1년 재계약을 맺었습니다.' }, { label: '계약이 끝나면 내보낸다', act: 'sxLet', reply: '계약이 끝나면 팀을 떠납니다.' }] });
      }
      if (s.renew['let:' + p.id] && today >= c.end) { delete s.renew['let:' + p.id]; this.move(p, t.id, null); Market.post(`[오피셜] ${t.short}, ${p.name} 코치와 결별`, `${Sim.josa(t.name, '이', '가')} 계약이 끝난 ${p.name} 코치와 작별했습니다.`, null); }
    });
    // 코치 빼가기
    const stove = Market.stove(today);
    if (this.r(today + 'poach') < (stove ? .012 : .003)) {
      const mine = (t.staff || []).map(p => [p, this.sum(Coach.of(p, t))]).sort((a, b) => b[1] - a[1])[0];
      if (mine && !s.renew['poach:' + mine[0].id + today.slice(0, 4)]) {
        const [p, v] = mine, buyers = App.db.teams.filter(x => x.id !== t.id && (x.staff || []).length && this.sum(Coach.of(Coach.headOf(x) || x.staff[0], x)) < v - 2);
        const b = buyers[Math.floor(this.r(today + 'pb') * buyers.length)];
        if (b) {
          s.renew['poach:' + p.id + today.slice(0, 4)] = 1;
          const fee = Contract.r1(Math.max(.3, Contract.of(p, t).salary * .6));
          Inbox.push({ from: { name: `${b.short} 사무국`, role: 'board' }, subject: `${b.short}, ${p.name} 코치를 헤드 코치로 원합니다`, priority: 'todo', link: 'club-staff', ctx: { pid: p.id, to: b.id, fee, ledger: `${p.name} 코치 이적 보상금`, on: Store.addDays(today, 5) },
            body: `${Sim.josa(b.name, '이', '가')} ${p.name} 코치에게 헤드 코치 자리를 제안했습니다. 코치도 관심이 있다고 합니다.\n\n보내 주면 보상금 ${Player.money(fee)} 원을 받습니다. 붙잡으려면 연봉을 올려 줘야 하고, 그래도 떠날 수 있습니다.`,
            choices: [{ label: `보내 준다 (보상금 ${Player.money(fee)})`, act: 'sxPoach', arg: 'go', fx: { money: Math.round(fee * 1e8) }, reply: `${p.name} 코치가 ${b.short}의 헤드 코치가 됩니다.` }, { label: '연봉 30% 인상으로 붙잡는다', act: 'sxPoach', arg: 'keep', reply: '코치에게 인상안을 전했습니다.' }] });
        }
      }
    }
    // AI 구단 코치 교체 (스토브리그)
    if (stove && this.r(today + 'ai') < .05) {
      const ai = App.db.teams.filter(x => x.id !== t.id && (x.staff || []).length >= 2 && ['LCK', 'LPL'].includes(x.league)), x = ai[Math.floor(this.r(today + 'ax') * ai.length)];
      if (x && Engine.once('sxAi:' + x.id + ':' + today.slice(0, 4))) {
        const worst = x.staff.slice().sort((a, b) => this.sum(Coach.of(a, x)) - this.sum(Coach.of(b, x)))[0];
        const nw = s.pool.length && this.r(today + 'ap') < .5 ? { ...s.pool[0], stats: s.stats[s.pool[0].id] } : this.gen('any', 8 + Fame.team(x) * .06, today + x.id);
        this.move(worst, x.id, null);
        s.stats[nw.id] = nw.stats || Coach.of(nw, x); this.move({ ...nw }, null, x.id, { salary: this.salaryFor(s.stats[nw.id], x), end: Contract.addYears(Contract.seasonEnd(x), 1), years: 1 });
        Market.post(`[오피셜] ${x.short}, 코칭스태프 개편 — ${nw.name} 코치 영입`, `${Sim.josa(x.name, '이', '가')} ${Sim.josa(worst.name, '과', '와')} 결별하고 ${nw.name} 코치를 새로 영입했습니다.`, null);
      }
    }
  },
  hire(i) {
    const s = this.st(), t = this.my(), c = s.cands[i]; if (!c) return;
    if ((t.staff || []).length >= this.MAX) { UI.toast(`코칭스태프는 ${this.MAX}명까지입니다. 먼저 한 명을 내보내세요.`, 3500); return; }
    UI.modal({ title: `${c.name} 코치 계약`, body: `<p>${UI.esc(c.kind)} · 요구 연봉 <b>${Player.money(c.ask)} 원</b></p><label class="rg-row"><span>계약 기간</span><select class="ch-sort sx-yrs"><option value="1">1년</option><option value="2" selected>2년</option><option value="3">3년</option></select></label><p class="cr-dim">스태프 인건비는 구단 지출(재정)에 들어갑니다.</p>`,
      actions: [{ label: '취소' }, { label: '계약', primary: true, onClick: () => {
        const y = +(document.querySelector('.sx-yrs') || {}).value || 2;
        s.stats[c.id] = c.stats; this.move(c, null, t.id, { salary: c.ask, end: Contract.addYears(Contract.seasonEnd(t), y), years: y });
        s.cands.splice(i, 1);
        Market.post(`[오피셜] ${t.short}, ${c.name} 코치 영입`, `${Sim.josa(t.name, '이', '가')} ${c.name} 코치와 ${y}년 계약을 맺었습니다.`, null);
        UI.toast(`${c.name} 코치와 계약했습니다`); Router.go('club-staff');
      } }] });
  },
  fire(p) {
    const t = this.my(), c = Contract.of(p, t), yrs = c.end ? Math.max(0, Fmt.daysBetween(Clock.today(), c.end) / 365) : 0, pen = Contract.r1(c.salary * yrs * .5), inSeason = !Market.stove(Clock.today());
    UI.modal({ title: `${p.name} 코치 해임`, body: `<p>남은 계약 연봉의 절반인 <b>${Player.money(pen)} 원</b>을 위약금으로 내고 바로 내보냅니다.</p>${inSeason ? '<p class="cr-dim">시즌 중이라 선수단 분위기가 조금 흔들립니다.</p>' : ''}`,
      actions: [{ label: '취소' }, { label: '해임', primary: true, onClick: () => {
        if (pen > 0) World.ledger().push({ date: Clock.today(), label: `${p.name} 코치 위약금`, amount: -Math.round(pen * 1e8) });
        if (inSeason) World.apply({ squad: -2 }, {});
        delete Contract.st().contracts[p.id]; this.move(p, t.id, null);
        Market.post(`[오피셜] ${t.short}, ${p.name} 코치 해임`, `${Sim.josa(t.name, '이', '가')} ${p.name} 코치와의 계약을 해지했습니다.`, null);
        document.querySelectorAll('.pp-back').forEach(x => x.remove()); Router.go('club-staff');
      } }] });
  },
};
Engine.ACTS.sxRenew = (m, y) => { const h = Player.find(m.ctx.pid); if (!h) return; const c = Contract.of(h.p, h.t); Contract.st().contracts[h.p.id] = { ...c, salary: m.ctx.raise, end: Contract.addYears(c.end, y || 1), years: y || 1, signed: Clock.today() }; h.p.contractEnd = Contract.st().contracts[h.p.id].end; };
Engine.ACTS.sxLet = m => { StaffC.st().renew['let:' + m.ctx.pid] = 1; };
Engine.ACTS.sxPoach = (m, how) => {
  const h = Player.find(m.ctx.pid), to = App.db.teams.find(x => x.id === m.ctx.to); if (!h || !to) return;
  const go = () => { StaffC.st().stats[h.p.id] = { ...Coach.of(h.p, h.t), head: true }; StaffC.move(h.p, h.t.id, to.id, { salary: Contract.r1(Contract.of(h.p, h.t).salary * 1.4), end: Contract.addYears(Contract.seasonEnd(to), 2), years: 2 }); Market.post(`[오피셜] ${to.short}, ${h.p.name} 헤드 코치 선임`, `${Sim.josa(to.name, '이', '가')} ${h.t.short}의 ${Sim.josa(h.p.name, '을', '를')} 헤드 코치로 데려왔습니다.`, null); };
  if (how === 'go') { go(); return; }
  if (G.rand(m.id, 'keep') < .6) { const c = Contract.of(h.p, h.t); Contract.st().contracts[h.p.id] = { ...c, salary: Contract.r1(c.salary * 1.3), signed: Clock.today() }; Inbox.push({ from: { name: h.p.name, role: 'coach' }, subject: `${h.p.name} 코치, 남기로 했습니다`, body: '좋은 제안이었지만, 이 팀에서 하던 일을 마무리하고 싶습니다.' }); }
  else { go(); Inbox.push({ from: { name: h.p.name, role: 'coach' }, subject: `${h.p.name} 코치, 결국 떠납니다`, body: '감독님 배려는 감사합니다. 그래도 헤드 코치로 도전해 보고 싶습니다. 보상금 없이 떠나게 되어 죄송합니다.' }); }
};
['sxRenew', 'sxLet'].forEach(a => { if (typeof KEEP_ACTS !== 'undefined' && !KEEP_ACTS.includes(a)) KEEP_ACTS.push(a); });
(() => {
  const ap = Squad.apply; Squad.apply = (...a) => { const r = ap(...a); try { if (App.db && App.state) StaffC.apply(); } catch (e) { console.warn('[sx]', e); } return r; };
  Engine.on(today => { try { if (App.state.teamId) StaffC.daily(today); } catch (e) { console.warn('[sx]', e); } });
  // 코칭스태프 화면: 채용 공고 · 지원자
  const staff = Club.staff.bind(Club);
  Club.staff = async el => {
    await staff(el);
    const s = StaffC.st(), t = Roster.team(), grid = el.querySelector('.sf-grid'); if (!grid) return;
    grid.querySelectorAll('.sf-card.empty').forEach(x => x.remove());
    const box = document.createElement('div'); box.className = 'card sx-hire';
    const ad = s.ad && !s.ad.done;
    box.innerHTML = `<h3>코치 채용 <small>${(t.staff || []).length}/${StaffC.MAX}명</small></h3>
      ${ad ? `<p>채용 공고 진행 중 (${StaffC.ROLES.find(x => x[0] === s.ad.focus)[1]}) · ${Fmt.dayLabel(s.ad.ready)}에 지원자 정리</p>` : `<div class="sx-post"><select class="ch-sort sx-focus">${StaffC.ROLES.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><button class="btn-primary sx-go">채용 공고 올리기</button></div>`}
      ${s.cands.length ? `<div class="sx-cands">${s.cands.map((c, i) => `<div class="sx-cand"><div class="sx-ch"><b>${UI.esc(c.name)}</b><span>${UI.esc(c.kind)} · ${c.age || '-'}세</span></div>
        <div class="sx-st">${Coach.STATS.map(([k, l]) => `<span><small>${l}</small><b class="${c.stats[k] >= 15 ? 'hi' : ''}">${c.stats[k]}</b></span>`).join('')}</div>
        ${c.stats.traits.length ? `<div class="sx-tr">${c.stats.traits.map(x => `<i title="${UI.esc((Coach.TRAITS[x] || [])[1] || '')}">${UI.esc((Coach.TRAITS[x] || [x])[0])}</i>`).join('')}</div>` : ''}
        <div class="sx-ft"><span>요구 연봉 <b>${Player.money(c.ask)}</b></span><button class="btn-ghost sx-hire-btn" data-i="${i}">계약</button></div></div>`).join('')}</div>` : ''}`;
    grid.after(box);
    const go = box.querySelector('.sx-go'); if (go) go.onclick = () => { StaffC.post(box.querySelector('.sx-focus').value); Router.go('club-staff'); };
    box.querySelectorAll('.sx-hire-btn').forEach(b => b.onclick = () => StaffC.hire(+b.dataset.i));
  };
  // 코치 프로필: 해임 버튼
  const open = Player.open.bind(Player);
  Player.open = async function (id) {
    await open(id);
    const h = this.find(id), back = document.querySelector('.pp-back'); if (!h || !back || h.p.role !== 'COACH' || h.t.id !== App.state.teamId) return;
    const foot = back.querySelector('.pp-foot'); if (!foot) return;
    const b = document.createElement('button'); b.className = 'btn-ghost'; b.textContent = '해임'; b.onclick = () => StaffC.fire(h.p); foot.insertBefore(b, foot.firstChild);
  };
})();
