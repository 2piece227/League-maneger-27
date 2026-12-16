// 2027 스토브리그 공식 흐름 (1.1.0): 사용자가 아무것도 건드리지 않으면 실제 이적시장 결과대로 흘러간다
//   데이터: data/stove-2027.json (tools/scrape/stove.mjs, Leaguepedia 로스터 변경 기록)
//   원칙 — 특정 선수만의 예외 성향(친정 복귀 · 감독 따라가기 · 커리어 우선)을 없애고, 모든 선수에게 같은 규칙:
//     · 실제로 옮긴 선수: 그 팀이 '관심 구단'(Persona.likes)이 되고, 계약 판단에 같은 가중치가 붙는다 (가는 팀 +, 다른 팀 −)
//     · AI 구단끼리는 실제 날짜에 실제 결과로 정리한다 (재계약 · 방출 · 이적 · 입단)
//     · 우리 팀이 끼면(우리 선수 · 우리 제안 · 우리가 가는 팀) 자동 처리하지 않고 일반 계약 규칙으로 겨룬다
//   새 커리어(App.state.stoveV2)의 첫 스토브리그 ~ 2027-03-31에만 (2028 스토브부터는 일반 AI). 예전 세이브는 예전 방식
//   느슨한 유도: 계획마다 약 80%만 따르고, 들어갈 팀 사정(자리 · 연봉)이 안 맞으면 그 계획은 접고 일반 AI 규칙으로
const Stove = {
  D: null, P: null,
  END: '2027-03-31',
  load(d, clTeams) { this.D = d && d.result ? d : null; this.P = null; this.CLT = clTeams || []; },
  on() { return !!(this.D && App.state && App.state.stoveV2 && Clock.today() <= this.END); },
  my() { return App.state.unemployed ? null : App.state.teamId; },
  // 선수별 계획: { from, to(1군 팀 id | null 무소속 | 'out' 게임 밖), cl(2군으로), leave(떠난 날), join(들어간 날) }
  plans() {
    if (this.P) return this.P;
    const P = {}, first = new Set(App.db.teams.map(t => t.id)), clp = {};
    App.db.teams.forEach(t => { if (t.clTeam) clp[t.clTeam.id] = t.id; });
    (this.CLT || []).forEach(c => { if (c.parent) clp[c.id] = c.parent; });
    const norm = id => id == null ? [null, false] : first.has(id) ? [id, false] : clp[id] ? [clp[id], true] : ['out', false];
    const byP = {};
    (this.D.moves || []).filter(m => m.status !== 'temp_sub').forEach(m => (byP[m.id] ||= []).push(m));
    Object.entries(byP).forEach(([pid, L]) => {
      const R = this.D.result[pid]; if (!R || R.to === undefined) return;
      const [to, cl] = norm(R.to), [from] = norm(R.from), day = s => s ? s.slice(0, 10) : null;
      const lv = L.find(m => m.dir === 'leave'), jn = [...L].reverse().find(m => m.dir === 'join');
      P[pid] = { from, to, cl, leave: day(lv && lv.date), join: to && to !== 'out' ? day(jn && jn.date) : null };
    });
    return (this.P = P);
  },
  // 느슨한 유도 (1.1.0 사용자 결정 2026-12-07): 계획마다 세이브별로 따를지 정한다 (약 80%). 따르지 않는 계획 · 상황이 안 맞아 깨진 계획은
  //   그 선수에 대해 아무 유도도 하지 않는다 (일반 AI 규칙 그대로). 그래서 세이브마다 스토브가 조금씩 다르게 흘러간다
  RATE: .8,
  dead() { return (App.state.stoveX ||= {}); },
  drop(pid, why) { this.dead()[pid] = why || 1; },
  follows(pid) { return !this.dead()[pid] && G.rand((App.state.seed || '') + pid, 'stvA') < this.RATE; },
  plan(p) { if (!this.on() || !p) return null; const P = this.plans()[p.id]; return P && this.follows(p.id) ? P : null; },
  // 상황이 맞나: 들어갈 팀에 그 포지션 자리가 있고 (같은 포지션 2명이 모두 더 낫지 않음) · 연봉을 크게 넘지 않는다
  fits(p, X) {
    const same = X.players.filter(x => x.id !== p.id && x.role === p.role);
    if (same.length >= 2 && same.every(x => (x.ovr || 0) >= (p.ovr || 0))) return false;
    const o = Market.deal(p, X, 1.05, 'fa'); return Club.wageRoom(X) + Club.budget(X) * .2 >= o.salary;
  },
  // 우리가 협상 중인 FA의 '공식 행선지' 제안: 그 팀은 실제 입단을 기다리느라(incoming) 시장에 제안을 넣지 않으므로,
  //   결정일에 우리 제안 혼자 남지 않게 그 팀 제안을 같이 올려 겨루게 한다 (예전에는 기본 요구액만 맞춰도 Zeus를 데려올 수 있었다)
  //   계획이 살아 있을 때만: 따르는 계획 · 그 팀 자리와 연봉이 맞음 · 입단 예정일 2주 안
  rival(p, list, today = Clock.today()) {
    const P = this.plan(p); if (!P || !P.to || P.to === 'out' || P.cl) return null;
    const X = App.db.teams.find(t => t.id === P.to), my = this.my(); if (!X || X.id === my || list.some(o => o.team === X.id)) return null;
    if (P.join && today > Store.addDays(P.join, 14)) return null;
    if (!this.fits(p, X)) return null;
    return { ...Market.deal(p, X, 1.05, 'fa'), team: X.id, plan: true };
  },
  // 실제로 다른 팀으로 간 선수의 그 팀 (관심 구단)
  want(p) { const P = this.plan(p); return P && P.to && P.to !== 'out' ? P.to : null; },
  // 계약 판단 가중치 (Deal.judge): 실제로 간 팀 +, 실제로 떠난 팀 · 다른 팀 −. 우리 팀이 끼면 이 정도 차이를 돈 · 조건으로 넘어설 수 있다
  weight(p, t) {
    const P = this.plan(p); if (!P || !t) return 0;
    if (P.to === t.id) return .08;
    if (P.to === 'out') return -.1;
    return P.from === t.id ? -.1 : P.to ? -.06 : 0;
  },
  // AI 구단: 계약 만료 선수를 남길지 (stay) · 내보낼지 (leave). 기록이 없는 선수는 실제로 남았다
  verdict(p, t) {
    if (!this.on() || !t || t.id === this.my() || p.made || p.gen) return null;
    const P = this.plan(p);
    if (!P) return this.D.result[p.id] || !this.follows(p.id) ? null : 'stay';   // 기록 없는(실제로 남은) 선수도 약 80%만 무조건 재계약
    return P.to === t.id ? 'stay' : 'leave';
  },
  // AI 구단의 제안을 받지 않는다 (공식 결과를 기다림): 이유 키 또는 null
  refuses(p, t, today = Clock.today()) {
    const P = this.plan(p); if (!P || !t || t.id === this.my() || t.id === P.to) return null;
    if (P.to === 'out') return 'plan';
    if (P.to) return today <= Store.addDays(P.join || today, 14) ? 'plan' : null;
    return today <= (this.D.asOf || today) ? 'plan' : null;   // 아직 실제로도 무소속: 기준일까지는 그대로
  },
  // 이 팀에 그 포지션으로 실제 들어올 선수가 아직 안 왔나 (AI가 그 자리를 다른 FA로 먼저 채우지 않게)
  incoming(t, role, today = Clock.today()) {
    if (!this.on() || !t || t.id === this.my()) return false;
    // 계획 목록은 불러올 때 한 번 만들고 바뀌지 않는다 → 들어갈 팀별로 묶어 두고 그 팀 것만 본다 (예전: 매번 전체 계획을 훑음 · 결과 같음)
    const PL = this.plans(); if (this._btP !== PL) { this._btP = PL; this._bt = {}; Object.entries(PL).forEach(e => (this._bt[e[1].to] ||= []).push(e)); }
    return (this._bt[t.id] || []).some(([pid, P]) => {
      if (P.to !== t.id || P.cl || !this.follows(pid)) return false;
      const hit = Player.find(pid); if (!hit || hit.p.role !== role || hit.t.id === t.id) return false;
      // 계획이 깨졌으면 기다리지 않는다: 우리 팀이 먼저 데려갔거나 · 원래 팀 말고 다른 팀에 있거나 · 입단 예정일 2주가 지났으면 그 자리는 일반 AI 규칙으로 채운다
      //   (예전에는 이런 경우에도 3월 31일까지 그 포지션을 비워 뒀다)
      const my = this.my(), cur = hit.p.free ? null : hit.t.id;
      if (cur && (cur === my || cur !== P.from)) return false;
      if (P.join && today > Store.addDays(P.join, 14)) return false;
      return true;
    });
  },
  // AI끼리 일반 이적(잉여 매물 · 바이아웃 영입)에서 빼는 선수: 실제로 남았거나 실제로 옮긴 선수. 실제 무소속 · 생성 선수만 일반 시장
  locked(p) { if (!this.on() || !p || p.made || p.gen || !this.follows(p.id)) return false; const P = this.plans()[p.id]; return P ? P.to !== null : !!this.real(p); },
  real(p) { return (this._real ||= new Set(App.db.teams.flatMap(t => [...(t._base ? t._base.players || [] : []), ...t.players, ...(t.cl || [])]).filter(x => !x.made && !x.gen).map(x => x.id))).has(p.id); },
  // 매일: 계약 기간 중 이동(방출 · 이적) · FA 입단 · 게임 밖으로
  day(today) {
    if (!this.on()) return false;
    const my = this.my(), M = Contract.st();
    let changed = false;
    Object.entries(this.plans()).forEach(([pid, P]) => {
      if (!this.follows(pid)) return;
      const hit = Player.find(pid); if (!hit || hit.p.role === 'COACH') return;
      const p = hit.p, cur = p.free ? null : hit.t.id;
      if (cur && cur === P.to) return;                                              // 이미 도착
      if (my && (cur === my || P.to === my)) return;                              // 우리 팀이 끼면 일반 규칙으로
      const neg = M.neg[pid];
      if (neg && neg.pending) return;                                               // 우리가 협상 중: 결정일에 겨룬다
      const X = P.to && P.to !== 'out' ? App.db.teams.find(t => t.id === P.to) : null;
      // 계약 기간 중 떠남: 이적 날이 되면 바로 옮기고, 아니면 FA로
      // 들어갈 팀 사정이 안 맞으면(자리 · 연봉) 계획을 접는다: 계약 중인 선수는 그대로 남고, FA는 일반 시장으로
      if (X && P.join && today >= P.join && !P.cl && !this.fits(p, X)) { this.drop(pid, 'fit'); return; }
      if (cur && P.leave && today >= P.leave && cur === P.from) {
        if (X && P.join && today >= P.join) { this.sign(p, X, P, hit.t); changed = true; return; }
        Market.free(p); if (typeof Lapse !== 'undefined') Lapse.add(p, hit.t); changed = true;
        if (!X) this.out(p, P);
        return;
      }
      if (X && P.join && today >= P.join && (!cur || cur === P.from)) { this.sign(p, X, P, cur ? hit.t : null); changed = true; return; }   // FA 입단 · 떠남 기록 없는 이적(2군 → 다른 팀 등)
      if (!cur && P.to === 'out') this.out(p, P);
    });
    if (changed) Squad.apply();
    return changed;
  },
  sign(p, X, P, from) {
    const o = Market.deal(p, X, 1.05, 'fa');
    Contract.put(p.id, { ...o, team: X.id }, 'sign');
    Contract.moveTo(p.id, P.cl ? X.id + ':cl' : X.id);
    delete Market.fa()[p.id]; delete Market.dls()[p.id];
    const lv = P.cl ? ` ${X.clTeam ? X.clTeam.short : '2군'}` : '';
    if (from) Market.post(`[오피셜] ${p.name}, ${from.short} → ${X.short}${lv}`, `${Sim.josa(X.name, '이', '가')} ${from.name}의 ${G.ROLE_KO[p.role] || ''} ${Sim.josa(p.name, '을', '를')} 영입했습니다.`, p.id);
    else Market.post(`[오피셜] ${p.name}, ${X.short}${lv} 입단`, `FA ${Sim.josa(p.name, '이', '가')} ${Sim.josa(X.name + (P.cl ? ' 2군' : ''), '과', '와')} 계약했습니다.`, p.id);
  },
  out(p, P) {
    const R = (Contract.st().rest ||= {}); if (R[p.id]) return;
    R[p.id] = '2027-11-16';   // 게임 밖 리그 · 은퇴: 다음 스토브까지 시장에 나오지 않는다
  },
};

// AI 시장에 끼우기: 매일 스토브 정리를 먼저 (만료 · 쇼핑보다 앞)
if (typeof Market !== 'undefined') {
  const shop0 = Market.shop.bind(Market);
  Market.shop = function (today) { if (Stove.day(today)) Squad.apply(); return shop0(today); };
}
