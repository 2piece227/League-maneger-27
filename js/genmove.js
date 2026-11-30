// 생성 선수(연습생 · 유스) 이적과 다른 팀 2군 충원 (0.3.1)
//  예전 문제 (베타 피드백):
//   · 우리 2군의 생성 선수를 다른 팀이 바이아웃으로 사 가도 떠나지 않고 아카데미로만 내려갔다
//     — 이적 처리(Contract.applyWorld)가 실제 선수 명단만 보고, 계약 때 우리 팀 이동 기록을 지워 기본값(아카데미)으로 돌아갔다
//   · 다른 팀 2군 선수가 콜업 · 이적으로 빠져도 채우지 않아 2군이 비었다
//  이제: 생성 선수에 소속(org)과 자리(pro: 'first' | 'cl')를 남겨 그 팀 명단에 실제로 넣고, 다른 팀 2군은 아카데미에서 콜업해 채운다
(() => {
  if (typeof Squad === 'undefined' || typeof Contract === 'undefined') return;
  const gen = () => Squad.gen(), my = () => App.state.teamId;

  // 계약: 생성 선수가 다른 팀으로 가면 소속을 옮긴다 · 우리가 다른 팀 생성 선수를 데려오면 우리 1군으로
  const sign0 = Contract.sign;
  Contract.sign = function (pid, teamId, c) {
    const g = gen()[pid];
    if (g) {
      if (teamId !== my()) { g.org = teamId; g.pro = 'first'; delete Squad.moves()[pid]; }
      else if (g.org !== my()) { g.org = teamId; delete g.pro; Squad.moves()[pid] = 'first'; }
    }
    return sign0.call(this, pid, teamId, c);
  };

  // 우리가 다른 팀 생성 선수(아카데미 · 2군 유망주)를 바이아웃으로 영입: 계약서는 생성 선수용(유스 기록에 만료일만)이라 Contract.sign을 거치지 않아
  //   돈은 나가고 계약은 갱신되는데 소속은 원래 팀 그대로였다 (베타 제보: BFX 아카데미 Aecesk). 이적이 끝나는 순간 우리 팀으로 옮긴다 (원래 자리 그대로)
  const take = pid => { const g = gen()[pid]; if (!g || g.org === my()) return; const lv = g.pro || (g.level === 'first' || g.level === 'cl' ? g.level : 'academy'); g.org = my(); delete g.pro; Squad.moves()[pid] = lv; };
  if (typeof Transfer !== 'undefined') { const comp0 = Transfer.complete.bind(Transfer); Transfer.complete = function (pid) { const r = comp0(pid); take(pid); Squad.apply(); return r; }; }
  // 예전 세이브: 바이아웃을 내고도 원래 팀에 남아 있던 생성 선수를 데려온다 (한 번)
  const fixIn = () => {
    if (App.state.genFix2 || typeof Transfer === 'undefined') return; App.state.genFix2 = true;
    Transfer.bids().filter(b => b.dir === 'in' && b.status === 'done' && gen()[b.pid] && gen()[b.pid].org !== my()).forEach(b => take(b.pid));
  };
  // 예전 세이브: 바이아웃을 받고도 남아 있던 생성 선수는 사 간 팀으로 보낸다 (한 번)
  // 예전 세이브: 재계약이 남은 계약 끝에 덧붙어 생긴 지나치게 긴 계약(시즌 끝 + 4년 넘게)을 줄인다 (한 번)
  const fixLong = () => {
    if (App.state.ctFix1) return; const t = App.db.teams.find(x => x.id === App.state.teamId); if (!t) return; App.state.ctFix1 = true;
    const cap = Contract.addYears(Contract.seasonEnd(t), 4), M = Contract.st().contracts || {};
    Object.values(M).forEach(c => { if (c && c.end && c.end > cap) c.end = cap; });
    Object.values(gen()).forEach(g => { if (g.contractEnd && g.contractEnd > cap) g.contractEnd = cap; });
  };
  const fixOld = () => {
    if (App.state.genFix1 || typeof Transfer === 'undefined') return; App.state.genFix1 = true;
    Transfer.bids().filter(b => b.dir === 'out' && b.status === 'done' && gen()[b.pid] && gen()[b.pid].org === my()).forEach(b => { const g = gen()[b.pid]; g.org = b.to; g.pro = 'first'; delete Squad.moves()[b.pid]; });
  };

  // 명단 다시 짤 때: 다른 팀 소속 생성 선수를 그 팀 1군 · 2군에 넣는다
  const apply0 = Squad.apply.bind(Squad);
  Squad.apply = function () {
    if (App.db && App.state && App.state.teamId) { fixOld(); try { fixIn(); fixLong(); } catch (e) { console.warn('[ctFix]', e); } }
    apply0();
    if (!App.db) return;
    const touched = new Set();
    Object.values(gen()).forEach(g => {
      if (!g.pro || g.org === my()) return;
      const t = App.db.teams.find(x => x.id === g.org); if (!t) return;
      t.academy = (t.academy || []).filter(x => x.id !== g.id);
      if (t.players.includes(g) || (t.cl || []).includes(g)) return;
      g.team = t.id; g.free = false; g.level = g.pro;
      (g.pro === 'cl' ? (t.cl ||= []) : t.players).push(g); touched.add(t);
    });
    touched.forEach(t => { t.players.sort((a, b) => (b.ovr || 0) - (a.ovr || 0)); if (typeof MOCK !== 'undefined') MOCK.markSubs(t.players); });
  };

  // 다른 팀 2군 충원: 비는 포지션은 그 팀 아카데미에서 같은 포지션 최고 OVR을 올리고, 없으면 유스를 새로 뽑는다
  Engine.on(today => {
    if (!App.db || !App.state.teamId) return;
    let changed = false;
    App.db.teams.forEach(t => {
      if (t.id === my() || !t._base || !t._base.cl || !t._base.cl.length) return;   // 원래 2군이 있는 팀만
      const miss = [...new Set(t._base.cl.map(p => p.role))].filter(r => G.ROLES.includes(r) && !(t.cl || []).some(p => p.role === r));   // 원래 있던 포지션이 빈 경우만
      miss.forEach(role => {
        let g = (t.academy || []).filter(x => x.role === role && x.gen).sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0];
        if (!g && !(Squad.NATION || {})[t.league]) return;
        if (!g) g = Squad.youth(t, `cl-${today}-${role}`, [17, 20], [52, 66], role);
        g.org = t.id; g.pro = 'cl'; changed = true;
        if (typeof Market !== 'undefined' && ['LCK', 'LPL'].includes(t.league)) Market.post(`${t.short} 2군, ${g.name} 콜업`, `${Sim.josa(t.name, '이', '가')} 비어 있던 2군 ${G.ROLE_KO[role] || role} 자리에 ${g.name}(${g.age}세) 선수를 올렸습니다.`, g.id);
      });
    });
    if (changed) Squad.apply();
  });
})();
