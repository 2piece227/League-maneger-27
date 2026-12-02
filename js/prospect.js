// 유망주 보호 바이아웃 ('구단의 미래') (0.3.3)
//  핵심 유망주에게 붙는 아주 높은 바이아웃: 팔 생각은 없지만, 거액을 내면 데려갈 수는 있다
//   대상(계약할 때): 만 20세 이하 · 예상 최고 OVR 85 이상 · 아카데미 · 2군(또는 1군 후보). 팀당 최대 2명
//   계약 조항이라 계약할 때 정해지면 갱신 · 만료 전까지 그대로 (0.3.8: 예전에는 1군 주전이 되거나 21세가 되면 바로 풀렸다 — 베타 제보 '갱신도 안 했는데 계약이 바뀌었다')
//   금액: 시장 가치 × 4, 최소 5억
//   다른 팀: 조건에 맞는 상위 2명을 자동으로 보호. 한 번 붙으면 그 계약이 끝날 때까지 고정 (금액도)
//   우리 팀: 2군 · 아카데미 계약서에서 '유망주 보호'를 고른다 (요구 연봉 +10%, 선수는 인정받았다고 기뻐한다)
//  예전에는 아카데미 영입 제안은 '핵심 유망주라 안 판다'로 무조건 거절하면서, 관심 목록 → 바이아웃으로는 싼 기본 바이아웃에 살 수 있었다 (베타 제보)
const Prospect = {
  MAX: 2, MUL: 4, MIN: 5, AGE: 20, TOP: 85, RAISE: 1.1,
  st() { return (App.state.prot ||= {}); },        // 우리 팀: pid → { team, end, fee }
  ai() { return (App.state.protAI ||= {}); },      // 다른 팀: pid → { team, end, fee }
  top(p) { return Squad.toOvr(p.pa ?? p.ca ?? 0, p.role); },
  elig(p) {
    if (!p || p.role === 'COACH' || p.free || (p.age || 99) > this.AGE) return false;
    if ((p.level || 'first') === 'first' && !p.sub) return false;
    if ((p.ovr || 0) >= 85) return false;   // 이미 정상급(OVR 85 이상)은 유망주가 아니다 (0.3.25: AI가 벤치의 OVR 90대 선수를 보호해 묵혀 두었다)
    return this.top(p) >= this.TOP;
  },
  // 그 계약에 붙은 보호인가: 같은 팀 · 같은 계약(만료일)일 때만. 재계약 · 이적 · 만료면 끝
  rec(p, t) { const r = (t.id === App.state.teamId ? this.st() : this.ai())[p.id]; if (!r || r === true) return r === true ? { legacy: true } : null; return r.team === t.id && r.end === (this._of0(p, t).end || null) ? r : null; },
  // 다른 팀: 이미 붙은 보호는 그대로, 2명이 안 되면 지금 조건에 맞는 선수를 새로 보호 (하루 한 번)
  aiSet(t) {
    const d = Clock.today(), C = (this._c ||= {}); if (C[t.id] && C[t.id].d === d) return C[t.id].s;
    const all = [...t.players, ...(t.cl || []), ...(t.academy || [])], A = this.ai();
    const kept = all.filter(p => this.rec(p, t)), s = new Set(kept.map(p => p.id));
    all.filter(p => !s.has(p.id) && this.elig(p)).sort((a, b) => this.top(b) - this.top(a)).slice(0, Math.max(0, this.MAX - s.size)).forEach(p => {
      const c = this._of0(p, t); this._in = true; try { A[p.id] = { team: t.id, end: c.end || null, fee: this.fee(p, t, c) }; } finally { this._in = false; } s.add(p.id);
    });
    C[t.id] = { d, s }; return s;
  },
  on(p, t) { if (!p || !t || !t.players) return false; return t.id === App.state.teamId ? !!this.rec(p, t) : this.aiSet(t).has(p.id); },
  mine() { const t = Roster.team(); return t ? Object.keys(this.st()).filter(pid => { const h = Player.find(pid); return h && h.t.id === t.id && this.rec(h.p, t); }) : []; },
  can(p) { const t = Roster.team(); return this.elig(p) && ((t && this.rec(p, t)) || this.mine().length < this.MAX); },   // 지금 계약에 붙은 보호만 (끝난 계약의 기록으로 2명 제한을 넘지 않게)
  // 계약할 때 보호를 건다 (금액 고정)
  lock(p) { const t = Roster.team(), c = this._of0(p, t); this._in = true; try { this.st()[p.id] = { team: t.id, end: c.end || null, fee: this.fee(p, t, c) }; } finally { this._in = false; } },
  fee(p, t, c) { let v = 1; try { v = Contract.value(p, t, c) || 1; } catch (e) { /* 값이 없으면 최소 금액 */ } return Contract.r1(Math.max(this.MIN, v * this.MUL)); },
};

(() => {
  // 계약 조회: 보호 대상이면 바이아웃을 보호 금액으로 (핵심 플랜이 아니라 고액 바이아웃)
  const of0 = Contract.of.bind(Contract); Prospect._of0 = of0;
  Contract.of = function (p, t) {
    // 보호 조항이 계약서 기록에 새어 들어간 경우(옵션 행사 · 2군 자동 연장 · AI 계약이 조회 결과를 그대로 저장) 지운다:
    //   보호는 그 계약에만 붙는다. 남아 있으면 갱신 · 만료 뒤에도 보호 표시와 예전 금액이 이어지고 AI는 3명 이상을 보호했다
    const raw = p && Contract.st().contracts[p.id]; if (raw && raw.protect) { delete raw.protect; delete raw.core; delete raw.buyout; }
    const c = of0(p, t); if (p && p.role === 'COACH' && !p.free) return { ...c, core: true, buyout: null };   // 0.3.7: 코치는 바이아웃 없음 (FA로만 옮긴다)
    if (Prospect._in || !p || p.free) return c;
    const T = t || (Player.find(p.id) || {}).t; if (!T || !Prospect.on(p, T)) return c;
    const r = Prospect.rec(p, T) || {};
    if (r.legacy) { Prospect._in = true; try { Prospect.st()[p.id] = { team: T.id, end: c.end || null, fee: Prospect.fee(p, T, c) }; } finally { Prospect._in = false; } return Contract.of(p, T); }   // 0.3.3~0.3.7 세이브: 지금 계약에 고정
    return { ...c, core: false, protect: true, buyout: r.fee || Prospect.MIN };
  };
  const ct0 = Contract.clauseText.bind(Contract);
  Contract.clauseText = function (c) { return c && c.protect ? `유망주 보호 · 바이아웃 ${Player.money(c.buyout)}` : ct0(c); };

  // 아카데미 영입 제안: 무조건 거절 대신 — 보호 선수는 '보호 바이아웃을 내면 데려갈 수 있다', 나머지는 일반 제안
  const pi0 = Squad.poachInfo.bind(Squad);
  Squad.poachInfo = function (g) { const I = pi0(g); I.locked = false; return I; };
  const poach0 = Squad.poach.bind(Squad);
  Squad.poach = function (gid) {
    const g = this.gen()[gid], from = g && App.db.teams.find(t => t.id === g.org);
    if (!g || !from || !Prospect.on(g, from) || App.state.unemployed) return poach0(gid);
    const c = Contract.of(g, from);
    UI.modal({ title: `${g.name} 영입 문의 (${from.short})`, body: `<p>${Sim.josa(from.short, '은', '는')} ${UI.esc(g.name)}(${g.age}세)를 <b>구단의 미래</b>로 보고 있어 팔 생각이 없다고 합니다.</p>
      <p>다만 계약서에 <b>유망주 보호 바이아웃 ${Player.money(c.buyout)} 원</b>이 있습니다. 이 금액을 지급하면 구단은 막을 수 없습니다 (선수와 개인 조건 합의가 필요합니다).</p>`,
      actions: [{ label: '취소' }, { label: '바이아웃 협상하기', primary: true, onClick: () => { setTimeout(() => Transfer.open(g.id), 30); } }] });
  };

  // 다른 구단이 보호 선수를 빼 가는 일은 드물게: AI는 자금이 넉넉하고 그 포지션이 급할 때만 (원래 판정 위에 15%)
  if (typeof Transfer !== 'undefined') {
    const bid0 = Transfer.bidFor.bind(Transfer);
    Transfer.bidFor = function (today) {
      const of1 = Contract.of;
      Contract.of = function (p, t) { const c = of1.call(this, p, t); return c.protect && G.rand(p.id + today, 'pt') > .15 ? { ...c, buyout: null, core: true } : c; };
      try { return bid0(today); } finally { Contract.of = of1; }
    };
  }
  if (typeof Market !== 'undefined' && Market.poach) {
    const mp0 = Market.poach.bind(Market);
    Market.poach = function (t, g, today) {
      const of1 = Contract.of;
      Contract.of = function (p, x) { const c = of1.call(this, p, x); return c.protect && G.rand(p.id + today + t.id, 'mpt') > .1 ? { ...c, buyout: null, core: true } : c; };
      try { return mp0(t, g, today); } finally { Contract.of = of1; }
    };
  }

  // 0.3.3~0.3.7 세이브: 1군 주전이 됐다는 이유로 지워진 보호를 되살린다 (그 뒤로 재계약하지 않았으면). '유망주 보호 해제' 메시지로 찾는다 (한 번)
  const restore = () => {
    if (App.state.protFix2 || !App.state.teamId || typeof Inbox === 'undefined' || !App.db) return; App.state.protFix1 = App.state.protFix2 = true;   // 0.3.11: 만 21세로 풀린 보호까지 (0.3.10에서 이미 돌았던 세이브도 한 번 더)
    const t = Roster.team(); if (!t) return; const back = [];
    Inbox.list().filter(m => / 유망주 보호 해제$/.test(m.subject || '') && /1군 주전이 되어|만 21세가 되어/.test(m.body || '')).forEach(m => {
      const name = m.subject.replace(/ 유망주 보호 해제$/, ''), p = [...t.players, ...(t.cl || []), ...(t.academy || [])].find(x => x.name === name);
      if (!p || Prospect.st()[p.id]) return;
      const c = Contract.st().contracts[p.id]; if (c && c.signed && m.date && c.signed >= m.date) return;   // 그 뒤 재계약했으면 그대로
      Prospect.lock(p); back.push(p.name);
    });
    if (back.length) Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `유망주 보호 복구 — ${back.join(', ')}`, body: `${back.join(', ')} 선수의 유망주 보호 바이아웃을 되살렸습니다.\n\n보호는 계약 조항이라 1군 주전이 돼도 풀리지 않고, 재계약 · 만료 · 이적 때 끝납니다. 예전 버전에서 잘못 풀렸던 것을 바로잡았습니다.` });
  };
  const ap = Squad.apply.bind(Squad);
  Squad.apply = function (...a) { const r = ap(...a); try { restore(); } catch (e) { console.warn('[protFix]', e); } return r; };
  // (0.3.8) 보호는 계약 조항이라 1군 주전 · 21세가 돼도 풀지 않는다 — 재계약 · 만료 · 이적 때 끝난다
})();
