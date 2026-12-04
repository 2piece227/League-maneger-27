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

  // 생성 선수 FA (0.3.12): 1군 · 2군 생성 선수의 계약이 끝나거나(만료 · 해지 · 상호 해지 · 방출) 풀리면 선수 기록을 지우지 않고 FA 시장으로 보낸다.
  //   예전에는 아카데미(3군) 방출 규칙(방출하면 사라짐)이 모든 생성 선수에게 적용돼, 키운 유망주를 내보내면 데이터가 통째로 지워졌다 (베타 제보)
  //   소속(org)을 'free'로 두고 명단 다시 짤 때 FA 명단에 넣는다. 다른 팀이 FA로 데려가면(Market.write → 이동 기록) 그 팀 1군으로 옮긴다
  const rel0 = Contract.release;
  Contract.release = function (pid) {
    const g = gen()[pid];
    if (g && g.org === my()) { g.org = 'free'; delete g.pro; g.contractEnd = null; }
    return rel0.call(this, pid);
  };
  const signedFa = () => {
    const M = Contract.st().moves || {};
    Object.values(gen()).forEach(g => {
      if (g.org !== 'free') return;
      const to = M[g.id]; if (!to || to === 'free') return;
      if (to === my()) { g.org = my(); delete g.pro; Squad.moves()[g.id] = 'first'; }
      else if (App.db.teams.some(x => x.id === to)) { g.org = to; g.pro = 'first'; }
    });
  };

  // 이동 기록(Contract.moves)을 생성 선수에게도 적용 (0.3.13): 트레이드 · AI 2군 콜업 · AI 만료 방출 · AI끼리 바이아웃은 이동 기록만 남기는데,
  //   이 기록은 실제 선수 명단(Contract.applyWorld)에만 적용돼 생성 선수는 움직이지 않았다
  //   (베타 제보: 트레이드하면 상대 선수만 오고 우리 생성 선수는 그대로 남음 · AI 팀 콜업 뉴스가 매일 반복되고 자리는 계속 빔)
  const genMoves = () => {
    const M = Contract.st().moves || {}, G2 = gen();
    Object.keys(M).forEach(pid => {
      const g = G2[pid]; if (!g) return;
      const to = M[pid]; delete M[pid];
      if (to === 'free') { g.org = 'free'; delete g.pro; g.contractEnd = null; delete Squad.moves()[pid]; delete (Contract.st().contracts || {})[pid]; return; }   // 계약이 풀린 생성 선수는 FA 명단으로 (0.3.12 생성 선수 FA와 같은 규칙)
      if (to === my()) { g.org = to; delete g.pro; Squad.moves()[pid] = 'first'; }
      else { g.org = to; g.pro = 'first'; delete Squad.moves()[pid]; }
    });
  };
  // 명단 다시 짤 때: 다른 팀 소속 생성 선수를 그 팀 1군 · 2군에 넣는다 · FA 생성 선수는 FA 명단에
  const apply0 = Squad.apply.bind(Squad);
  Squad.apply = function () {
    if (App.db && App.state && App.state.teamId) { fixOld(); try { fixIn(); fixLong(); genMoves(); signedFa(); } catch (e) { console.warn('[ctFix]', e); } }
    apply0();
    if (!App.db) return;
    const touched = new Set(), F = App.db.free;
    Object.values(gen()).forEach(g => {
      if (g.org === 'free') {
        if (Squad.vanish(g)) { if (F) F.players = F.players.filter(x => x.id !== g.id); delete gen()[g.id]; delete Squad.moves()[g.id]; delete (Contract.st().contracts || {})[g.id]; return; }   // 계약이 풀린 OVR 55 이하 생성 선수는 FA 명단에 남기지 않는다 (0.4.0: 만료 · 해지 · AI 방출 모두)
        if (!F || (typeof Life !== 'undefined' && Life.gone(g.id))) return;
        g.team = 'free'; g.free = true; g.level = 'first'; g.sub = false; g.contractEnd = null;
        if (!F.players.includes(g)) F.players.push(g);
        return;
      }
      if (g.org === my()) { g.free = false; g.team = my(); if (g._o) g._o = { ...g._o, team: my(), free: false }; return; }   // 우리 팀 생성 선수: FA에서 영입한 선수의 무소속 표시가 남아 계약이 '무소속 · 0원'으로 보이던 문제
      if (!g.pro) return;
      const t = App.db.teams.find(x => x.id === g.org); if (!t) return;
      t.academy = (t.academy || []).filter(x => x.id !== g.id);
      if (t.players.includes(g) || (t.cl || []).includes(g)) return;
      g.team = t.id; g.free = false; g.level = g.pro;
      (g.pro === 'cl' ? (t.cl ||= []) : t.players).push(g); touched.add(t);
    });
    touched.forEach(t => { t.players.sort((a, b) => (b.ovr || 0) - (a.ovr || 0)); if (typeof MOCK !== 'undefined') MOCK.markSubs(t.players); });
  };

  // 우리 2군 자동 충원 (0.3.5): 선수가 팀을 떠나 2군 포지션이 비면(바이아웃 · 만료 · 해지 · 방출) 바로 아카데미에서 그 포지션 최고 OVR을 올린다.
  //   아카데미에 없으면 유스를 새로 뽑아 올린다. 감독이 직접 콜업 · 강등한 경우는 건드리지 않는다. 2군 화면에서 끌 수 있다
  const fillMine = () => {
    const t = App.db.teams.find(x => x.id === my()); if (!t || App.state.unemployed) return false;
    const cur = (t.cl || []).map(p => p.id), moved = App.state.clSeenTeam && App.state.clSeenTeam !== t.id, seen = moved ? cur : App.state.clSeen;   // 팀을 옮긴 직후에는 옛 팀 명단과 비교하지 않는다
    const R = (App.state.clSeenRole ||= {}), R0 = { ...R };   // 방출한 생성 선수도 포지션을 알 수 있게 (기록이 지워져도). 지난번 2군 명단의 포지션
    Object.keys(R).forEach(id => { if (!cur.includes(id)) delete R[id]; }); (t.cl || []).forEach(p => { R[p.id] = p.role; });
    App.state.clSeen = cur; App.state.clSeenTeam = t.id; if (App.state.clAuto === false) return false;
    const onTeam = id => [...t.players, ...(t.cl || []), ...(t.academy || [])].some(p => p.id === id);
    const gone = !seen ? G.ROLES.filter(r => !(t.cl || []).some(p => p.role === r)) : seen.filter(id => !cur.includes(id) && !onTeam(id)).map(id => { const g = gen()[id], h = Player.find(id); return (g || (h && h.p) || {}).role || R0[id]; }).filter(r => G.ROLES.includes(r));   // 처음(예전 세이브 · 새 커리어)에는 지금 빈 포지션을 한 번 채운다
    let did = false;
    [...new Set(gone)].forEach(role => {
      if ((t.cl || []).some(p => p.role === role)) return;
      let g = (t.academy || []).filter(x => x.role === role).sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0], fresh = false;
      if (!g) { g = Squad.youth(t, `mycl-${Clock.today()}-${role}`, [17, 20], [52, 66], role); fresh = true; }
      Squad.moves()[g.id] = 'cl'; did = true;
      Inbox.push({ from: { name: '2군 코치', role: 'coach' }, subject: `2군 ${G.ROLE_KO[role] || role} 공백 — ${g.name} 콜업`, body: `2군 ${G.ROLE_KO[role] || role} 자리가 비어 ${fresh ? `새로 뽑은 유스 ${g.name}(${g.age}세)` : `아카데미의 ${g.name}(${g.age}세)`} 선수를 올렸습니다.\n\n(2군 화면의 '자동 충원'으로 끌 수 있습니다)` });
    });
    return did;
  };
  window.ClAuto = {
    btn() { const on = App.state.clAuto !== false; return `<button class="btn-ghost btn-sm" style="margin-left:10px" onclick="App.state.clAuto=${on ? 'false' : 'true'};Router.go(Router.current())" title="2군 선수가 팀을 떠나 포지션이 비면 아카데미에서 바로 올립니다">자동 충원 ${on ? '켜짐' : '꺼짐'}</button>`; },
  };
  const apply1 = Squad.apply;
  Squad.apply = function () { apply1.call(this); if (this._fill || !App.db || !App.state.teamId) return; this._fill = true; try { if (fillMine()) apply1.call(this); App.state.clSeen = ((App.db.teams.find(x => x.id === my()) || {}).cl || []).map(p => p.id); } catch (e) { console.warn('[clAuto]', e); } finally { this._fill = false; } };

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
