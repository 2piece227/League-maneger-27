// 유망주 보호 바이아웃 ('구단의 미래') (0.3.3)
//  핵심 유망주에게 붙는 아주 높은 바이아웃: 팔 생각은 없지만, 거액을 내면 데려갈 수는 있다
//   대상: 만 20세 이하 · 예상 최고 OVR 85 이상 · 아카데미 · 2군(또는 1군 후보). 팀당 최대 2명. 1군 주전이 되거나 21세가 되면 풀린다
//   금액: 시장 가치 × 4, 최소 5억
//   다른 팀: 조건에 맞는 상위 2명을 자동으로 보호 (저장하지 않고 그때그때 계산 → 예전 세이브도 그대로 적용)
//   우리 팀: 2군 · 아카데미 계약서에서 '유망주 보호'를 고른다 (요구 연봉 +10%, 선수는 인정받았다고 기뻐한다)
//  예전에는 아카데미 영입 제안은 '핵심 유망주라 안 판다'로 무조건 거절하면서, 관심 목록 → 바이아웃으로는 싼 기본 바이아웃에 살 수 있었다 (베타 제보)
const Prospect = {
  MAX: 2, MUL: 4, MIN: 5, AGE: 20, TOP: 85, RAISE: 1.1,
  st() { return (App.state.prot ||= {}); },
  top(p) { return Squad.toOvr(p.pa ?? p.ca ?? 0, p.role); },
  elig(p) {
    if (!p || p.role === 'COACH' || p.free || (p.age || 99) > this.AGE) return false;
    if ((p.level || 'first') === 'first' && !p.sub) return false;
    return this.top(p) >= this.TOP;
  },
  // 다른 팀: 조건에 맞는 상위 2명 (하루 캐시)
  aiSet(t) {
    const d = Clock.today(), C = (this._c ||= {}); if (C[t.id] && C[t.id].d === d) return C[t.id].s;
    const s = new Set([...t.players, ...(t.cl || []), ...(t.academy || [])].filter(p => this.elig(p)).sort((a, b) => this.top(b) - this.top(a)).slice(0, this.MAX).map(p => p.id));
    C[t.id] = { d, s }; return s;
  },
  on(p, t) { if (!p || !t || !t.players) return false; return t.id === App.state.teamId ? !!this.st()[p.id] && this.elig(p) : this.aiSet(t).has(p.id); },
  mine() { return Object.keys(this.st()).filter(pid => { const h = Player.find(pid); return h && h.t.id === App.state.teamId && this.elig(h.p); }); },
  can(p) { return this.elig(p) && (this.st()[p.id] || this.mine().length < this.MAX); },
  fee(p, t, c) { let v = 1; try { v = Contract.value(p, t, c) || 1; } catch (e) { /* 값이 없으면 최소 금액 */ } return Contract.r1(Math.max(this.MIN, v * this.MUL)); },
};

(() => {
  // 계약 조회: 보호 대상이면 바이아웃을 보호 금액으로 (핵심 플랜이 아니라 고액 바이아웃)
  const of0 = Contract.of.bind(Contract);
  Contract.of = function (p, t) {
    const c = of0(p, t); if (p && p.role === 'COACH' && !p.free) return { ...c, core: true, buyout: null };   // 0.3.7: 코치는 바이아웃 없음 (FA로만 옮긴다)
    if (Prospect._in || !p || p.free) return c;
    const T = t || (Player.find(p.id) || {}).t; if (!T || !Prospect.on(p, T)) return c;
    Prospect._in = true; try { return { ...c, core: false, protect: true, buyout: Prospect.fee(p, T, c) }; } finally { Prospect._in = false; }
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

  // 보호가 풀리면(1군 주전 · 21세) 알린다
  Engine.on(() => {
    if (!App.state.teamId) return;
    for (const pid of Object.keys(Prospect.st())) {
      const h = Player.find(pid);
      if (!h || h.t.id !== App.state.teamId) { delete Prospect.st()[pid]; continue; }
      if (!Prospect.elig(h.p)) {
        delete Prospect.st()[pid];
        Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${h.p.name} 유망주 보호 해제`, body: `${Sim.josa(h.p.name, '이', '가')} ${(h.p.age || 0) > Prospect.AGE ? '만 21세가 되어' : '1군 주전이 되어'} 유망주 보호 바이아웃이 풀렸습니다. 다음 재계약 때 핵심 플랜이나 로테이션 계약으로 정해 주세요.` });
      }
    }
  });
})();
