// 국제대회 로스터 등록: 진출이 정해지면 대회 전날까지 주전 5명 + 후보를 등록한다. 월즈는 후보 1명이 필수.
// 등록하지 않으면 사무국이 주전 5명(+ 가장 나은 후보)으로 자동 등록. 대회 기간에는 등록한 선수만 뛴다(Draft.lineup).
// 저장: App.state.reg[키] = { starters: { TOP: pid, … }, subs: [pid], auto }
const Register = {
  st() { return (App.state.reg ||= {}); },
  // 등록 단위: 월즈 플레이-인과 본선은 한 번에
  key(e) { return `${e.year}:${/^worlds/.test(e.base) ? 'worlds' : e.base}`; },
  name(e) { return /^worlds/.test(e.base) ? `${e.year} 월드 챔피언십` : e.label; },
  needSub(e) { return /^worlds/.test(e.base); },
  // 우리 팀이 나가는 국제대회 (진출 확정)
  events() {
    // 판타지는 등록 없음: 내 팀 선수는 지금 주전 카드 5장뿐이라, 대회 중 카드를 바꾸면 등록한 선수가 팀에서 사라져 "미드 주전이 없어 경기에 나갈 수 없습니다"로 막혔다 (베타 제보)
    if (typeof Fantasy !== 'undefined' && Fantasy.on()) return [];
    const my = App.state.teamId, b = App.state.brk || {};
    return Schedule.events.filter(e => e.league === 'INTL' && !e.past && (b[e.id] || []).includes(my) && Clock.today() <= e.end);
  },
  pending() { return this.events().filter(e => !this.st()[this.key(e)]); },
  deadline(e) { const first = this.events().filter(x => this.key(x) === this.key(e)).map(x => x.start).sort()[0] || e.start; return Store.addDays(first, -1); },
  pool() { const t = Roster.team(); return [...t.players, ...(t.cl || [])].filter(p => p.role !== 'COACH'); },
  // 자동 등록: 지금 주전 + 남은 선수 중 가장 높은 OVR 1명
  autoPick() {
    // 지정 주전 기준 (휴가 · 선수단 일정으로 오늘 빠진 주전도 주전으로 — 예전에는 휴가 중인 주전이 후보로 등록됐다)
    const t = Roster.team(), line = this.designated(t), starters = {};
    G.ROLES.forEach((r, i) => { if (line[i]) starters[r] = line[i].id; });
    const rest = this.pool().filter(p => !Object.values(starters).includes(p.id)).sort((a, b) => (b.ovr || 0) - (a.ovr || 0));
    return { starters, subs: rest.slice(0, 1).map(p => p.id) };
  },
  // 지금 진행 중인 국제대회의 등록 명단 (없으면 null)
  active() {
    const d = Clock.today(), e = this.events().find(x => x.start <= d && d <= x.end);
    return e ? this.st()[this.key(e)] || null : null;
  },
  // ---------- AI 팀 등록 명단 ----------
  // AI 팀도 국제대회 동안은 등록한 선수만 뛴다: 대회 기간에 처음 경기를 볼 때 그날 주전 5명 + 후보 2명으로 등록해 둔다.
  //   예전에는 AI 팀은 등록 규칙이 없어, 대회 도중 선수가 빠지면 등록하지 않은 2군 · FA가 결승에 나왔다 (베타 제보)
  aiSt() { return (App.state.regAI ||= {}); },
  eventFor(t, d = Clock.today()) { const b = App.state.brk || {}; return (Schedule.events || []).find(e => e.league === 'INTL' && e.start <= d && d <= e.end && (b[e.id] || []).includes(t.id)) || null; },
  forTeam(t) {
    if (t.id === App.state.teamId) return this.active();
    const e = this.eventFor(t); if (!e) return null;
    const S = (this.aiSt()[this.key(e)] ||= {});
    if (!S[t.id]) {
      const line = Draft.lineup(t, true), starters = {};
      G.ROLES.forEach((r, i) => { if (line[i]) starters[r] = line[i].id; });
      const used = new Set(Object.values(starters)), subs = [...t.players, ...(t.cl || [])].filter(p => p.role !== 'COACH' && !used.has(p.id)).sort((a, b) => (b.ovr || 0) - (a.ovr || 0)).slice(0, 2).map(p => p.id);
      S[t.id] = { starters, subs, auto: true };
    }
    return S[t.id];
  },
  // 등록 명단 → 경기 라인업: 등록 주전 (지금도 그 팀 소속일 때) → 같은 포지션 등록 후보. AI 팀은 그래도 비면 마지막 수단으로 대신 뛸 선수
  // 선수단 화면에서 정한 주전 (휴가 여부와 상관없이)
  designated(t) { return G.ROLES.map(r => [...t.players].filter(p => p.role === r).sort((a, b) => (a.sub - b.sub) || (b.ovr || 0) - (a.ovr || 0))[0] || null); },
  lineupOf(t, reg) {
    const mine = t.id === App.state.teamId, used = new Set(), D = mine ? this.designated(t) : [];
    const on = id => { const h = id && Player.find(id); return h && h.t.id === t.id && h.p.role !== 'COACH' ? h.p : null; };
    const inReg = id => Object.values(reg.starters || {}).includes(id) || (reg.subs || []).includes(id);
    return G.ROLES.map((r, i) => {
      // 우리 팀: 등록 명단 안에서는 선수단 화면의 주전이 먼저 뛴다 (후보로 등록된 주전도 선수단에서 주전으로 두면 출전)
      let p = mine && D[i] && inReg(D[i].id) ? on(D[i].id) : null;
      if (!p) p = on(reg.starters[r]);
      if (!p) p = (reg.subs || []).map(on).find(q => q && q.role === r && !used.has(q.id)) || null;
      if (!p && !mine) p = Draft.standIn(t, r);
      if (p) used.add(p.id); return p;
    });
  },
  // 매일: 진출 확정 알림 · 마감일 자동 등록
  daily(today) {
    this.events().forEach(e => {
      const k = this.key(e), dl = this.deadline(e);
      if (!this.st()[k] && Engine.once('regmsg:' + k)) Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${this.name(e)} 로스터 등록 (${Fmt.dayLabel(dl)}까지)`, priority: 'todo', link: 'match-register',
        body: `${this.name(e)} 진출이 확정됐습니다. ${Fmt.dayLabel(dl)}까지 출전 로스터를 등록해 주십시오.\n\n주전 5명과 후보를 등록합니다.${this.needSub(e) ? ' 월즈는 후보 1명 이상이 필수입니다.' : ''} 등록한 선수만 대회에 나갈 수 있습니다. 기한까지 등록하지 않으면 지금 주전으로 자동 등록합니다.` });
      if (!this.st()[k] && today >= dl) {
        const a = this.autoPick(); this.st()[k] = { ...a, auto: true };
        Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${this.name(e)} 로스터 자동 등록`, link: 'match-register', body: `기한까지 등록이 없어 지금 주전 5명${Sim.josa(a.subs.length ? '과 후보 1명' : '', '으로', '로')} 등록했습니다.${this.needSub(e) && !a.subs.length ? '\n\n후보가 없어 월즈 등록 요건(후보 1명)을 채우지 못했습니다. 2군에서 선수를 올리거나 영입하십시오.' : ''}` });
      }
    });
  },

  // ---------- 화면 ----------
  async render(el) {
    await Promise.all([Portal.ready, Results.load()]);
    const evs = this.events(), seen = new Set(), list = evs.filter(e => { const k = this.key(e); if (seen.has(k)) return false; seen.add(k); return true; });
    if (!list.length) { el.innerHTML = `<div class="cr-page">${Career.head('국제대회 로스터 등록', '진출이 확정된 국제대회가 없습니다.')}</div>`; return; }
    const e = list.find(x => x.id === this.cur) || list[0]; this.cur = e.id;
    const k = this.key(e), saved = this.st()[k], d = this.draftFor(k, saved), pool = this.pool(), locked = Clock.today() > this.deadline(e);
    const opt = (r) => pool.filter(p => p.role === r).map(p => `<option value="${p.id}" ${d.starters[r] === p.id ? 'selected' : ''}>${UI.esc(p.name)} · OVR ${p.ovr || '-'}${p.level === 'cl' ? ' (2군)' : ''}</option>`).join('');
    const subs = pool.filter(p => !Object.values(d.starters).includes(p.id));
    const ok = G.ROLES.every(r => d.starters[r]) && (!this.needSub(e) || d.subs.length >= 1) && d.subs.length <= 2;
    el.innerHTML = `
      <div class="cr-page">
        ${Career.head('국제대회 로스터 등록', `${UI.esc(this.name(e))} · 마감 ${Fmt.dayLabel(this.deadline(e))}${saved ? (saved.auto ? ' · 자동 등록됨' : ' · 등록 완료') : ''}. 주전 5명 + 후보 최대 2명${this.needSub(e) ? ' (월즈는 후보 1명 필수)' : ''}. 등록한 선수끼리는 마감 뒤에도 선수단 화면에서 주전을 바꾸면 그대로 출전합니다. 대회 기간에는 등록한 선수만 뛸 수 있습니다.`)}
        ${list.length > 1 ? `<div class="seg rg-ev">${list.map(x => `<button class="${x === e ? 'on' : ''}" data-e="${x.id}">${UI.esc(this.name(x))}</button>`).join('')}</div>` : ''}
        <div class="cr-grid">
          <div class="card"><div class="card-head"><h3>주전</h3></div>
            ${G.ROLES.map(r => `<label class="rg-row">${G.pos(r, true)}<select class="ch-sort rg-st" data-r="${r}" ${locked ? 'disabled' : ''}><option value="">— 선택 —</option>${opt(r)}</select></label>`).join('')}
          </div>
          <div class="card"><div class="card-head"><h3>후보 <small>${d.subs.length}명</small></h3></div>
            ${subs.map(p => `<label class="rg-row rg-sub"><input type="checkbox" value="${p.id}" ${d.subs.includes(p.id) ? 'checked' : ''} ${locked ? 'disabled' : ''}>${G.face(p, 'pl-ph xs')}${G.ovr(p)}<b>${UI.esc(p.name)}</b>${G.pos(p.role)}${p.level === 'cl' ? '<small>2군</small>' : ''}</label>`).join('') || '<p class="ms-none">후보로 올릴 선수가 없습니다. 2군에서 올리거나 영입하세요.</p>'}
          </div>
        </div>
        <div class="card rg-foot"><span class="cr-dim">${ok ? '등록 요건을 채웠습니다.' : this.needSub(e) && !d.subs.length ? '월즈는 후보 1명 이상을 등록해야 합니다.' : '포지션마다 주전을 고르고, 후보는 2명까지입니다.'}</span>
          ${locked ? '<b>마감됨</b>' : `<button class="btn-ghost rg-auto">지금 주전으로 채우기</button><button class="btn-primary rg-save" ${ok ? '' : 'disabled'}>등록</button>`}</div>
      </div>`;
    const ev = $('.rg-ev', el); if (ev) ev.onclick = x => { const b = x.target.closest('button'); if (b) { this.cur = b.dataset.e; this.render(el); } };
    if (locked) return;
    $$('.rg-st', el).forEach(s => s.onchange = () => { d.starters[s.dataset.r] = s.value || null; d.subs = d.subs.filter(id => id !== s.value); this.render(el); });
    $$('.rg-sub input', el).forEach(c => c.onchange = () => { d.subs = c.checked ? [...d.subs, c.value] : d.subs.filter(id => id !== c.value); this.render(el); });
    $('.rg-auto', el).onclick = () => { Object.assign(d, JSON.parse(JSON.stringify(this.autoPick()))); this.render(el); };
    $('.rg-save', el).onclick = () => { this.st()[k] = { starters: { ...d.starters }, subs: [...d.subs] }; delete this._d[k]; UI.toast(`${this.name(e)} 로스터를 등록했습니다`); this.render(el); };
  },
  _d: {},
  draftFor(k, saved) { return (this._d[k] ||= JSON.parse(JSON.stringify(saved ? { starters: saved.starters, subs: saved.subs } : this.autoPick()))); },
};
Views['match-register'] = el => Register.render(el);
Engine.on(today => { if (App.state.teamId && !App.state.unemployed && Schedule.events) Register.daily(today); });
