// LPL 그룹 구조 (실제 2026 규정)
//   1스플릿: 전 시즌 성적으로 어센드 6 · 퍼서비어런스 4 · 너바나 4 (게임 첫 해는 전력순). 그룹 안 더블 라운드로빈
//     플레이-인: 어센드 5·6위 vs 퍼서비어런스 2·1위(승자 본선 · 패자 3라운드), 퍼서비어런스 3·4위 vs 너바나 2·1위(승자 3라운드),
//     3라운드 = 남은 4팀을 정규시즌 순위로 최상위 vs 최하위. 너바나 3·4위는 1스플릿 탈락
//   2스플릿: 1스플릿 플레이오프 상위 8팀 어센드 · 나머지 6팀 너바나. 플레이-인 어센드 5~8위 vs 너바나 4~1위
//   3스플릿: 2스플릿 플레이오프 본선 8팀 어센드 · 플레이-인 탈락 4팀 너바나 (2스플릿 너바나 하위 2팀은 시즌 탈락)
//   본선(1 · 2스플릿): 어센드 상위 4팀이 순위대로 플레이-인 통과 팀 중 상대를 고른다(가장 약한 팀) → 더블 엘리미네이션
//   그랜드 파이널: 어센드 1~8위 + 너바나 1·2위 (Knight's Road · 대진은 기존 연결표)
//   저장: App.state.lplg[연도] = { s1: { asc, per, nir }, s2: { asc, nir }, s3: { asc, nir } }, App.state.lplpo[대회] = { picks }
const LPL = {
  st() { return (App.state.lplg ||= {}); },
  ev(base, Y) { return Schedule.events.find(x => x.base === base && x.year === Y); },
  comps(e, pre) {   // 일정 템플릿 경기로 이어진 토큰 묶음 (그룹)
    const adj = {}; (e.slots || []).forEach(s => { if (s.a && s.b && s.a.startsWith(pre) && s.b.startsWith(pre)) { (adj[s.a] ||= new Set()).add(s.b); (adj[s.b] ||= new Set()).add(s.a); } });
    const seen = new Set(), out = [];
    Object.keys(adj).forEach(t => { if (seen.has(t)) return; const c = [], q = [t]; seen.add(t); while (q.length) { const u = q.pop(); c.push(u); adj[u].forEach(v => { if (!seen.has(v)) { seen.add(v); q.push(v); } }); } out.push(c); });
    return out.sort((a, b) => b.length - a.length);
  },
  num: t => +String(t).split(':')[1],
  // 1스플릿 토큰 → 팀 (Schedule.buildSeason 이 부른다). 첫 해는 템플릿 그대로
  mapS1(e, Y) {
    if (typeof Season === 'undefined') return null;
    if (Y > Schedule.BASE + 1) { const gf = this.ev('lpl-gf', Y - 1); if (gf && !Season.done(gf.id) && !(this.st()[Y] || {}).s1) return null; }   // 전 시즌이 끝나야 그룹을 정한다 (그 전엔 임시 배치, 끝나면 일정을 다시 짠다)
    const G = this.groupsS1(Y); if (!G) return null;
    const cs = this.comps(e, 'T:'); if (cs.length !== 3 || cs[0].length !== 6) return null;
    const per = cs.slice(1).find(c => c.includes('T:team-we') || c.includes('T:edward-gaming')) || cs[1], nir = cs.slice(1).find(c => c !== per), m = {};
    [[cs[0], G.asc], [per, G.per], [nir, G.nir]].forEach(([toks, teams]) => toks.slice().sort().forEach((t, i) => { if (teams[i]) m[t] = teams[i]; }));
    return Object.keys(m).length === 14 ? m : null;
  },
  groupsS1(Y) {
    const S = (this.st()[Y] ||= {}); if (S.s1) return S.s1;
    const ids = App.db.teams.filter(t => t.league === 'LPL').map(t => t.id); if (ids.length !== 14) return null;
    const r = Season.leagueRank('LPL', Y - 1, `${Y - 1}-12-31`).filter(id => ids.includes(id));
    return (S.s1 = { asc: r.slice(0, 6), per: r.slice(6, 10), nir: r.slice(10, 14) });
  },
  // 1스플릿 그룹 (일정에 실제로 배치된 경기에서 읽는다)
  s1(Y) {
    const S = (this.st()[Y] ||= {}); if (S.s1) return S.s1;
    const e = this.ev('lpl-s1', Y); if (!e) return null;
    const id = t => t.slice(2), ms = Season.evMatches(e.id), adj = {};
    ms.forEach(m => { if (m.t1 && m.t2) { (adj[m.t1] ||= new Set()).add(m.t2); (adj[m.t2] ||= new Set()).add(m.t1); } });
    const seen = new Set(), cs = [];
    Object.keys(adj).forEach(t => { if (seen.has(t)) return; const c = [], q = [t]; seen.add(t); while (q.length) { const u = q.pop(); c.push(u); adj[u].forEach(v => { if (!seen.has(v)) { seen.add(v); q.push(v); } }); } cs.push(c); });
    cs.sort((a, b) => b.length - a.length); if (cs.length !== 3) return null;
    const per = cs.slice(1).find(c => c.includes('team-we') || c.includes('edward-gaming')) || cs[1];
    return (S.s1 = { asc: cs[0], per, nir: cs.slice(1).find(c => c !== per) });
  },
  // 그룹 순위 (그 정규 대회 경기만)
  rankIn(e, teams) {
    const rows = {}; teams.forEach(id => { rows[id] = { id, w: 0, d: 0 }; });
    Season.evMatches(e.id).filter(m => !m.dead).forEach(m => { const r = Season.rec(m); if (!r) return; const w = Season.winner(m), l = Season.loser(m), d = Math.abs(r.s1 - r.s2); if (rows[w]) { rows[w].w++; rows[w].d += d; } if (rows[l]) rows[l].d -= d; });
    return teams.slice().sort((a, b) => rows[b].w - rows[a].w || rows[b].d - rows[a].d || Season.pw(b) - Season.pw(a));
  },
  // 2 · 3스플릿 그룹: 앞 플레이오프 결과로
  groups(Y, k) {
    const S = (this.st()[Y] ||= {}); if (S[k]) return S[k];
    const po = this.ev(k === 's2' ? 'lpl-s1po' : 'lpl-s2po', Y); if (!po || !Season.done(po.id)) return null;
    const ids = App.db.teams.filter(t => t.league === 'LPL').map(t => t.id), ranked = Season.ranking(po).filter(id => ids.includes(id));
    if (k === 's2') { const rest = ids.filter(id => !ranked.includes(id)).sort((a, b) => Season.pw(b) - Season.pw(a)); const all = [...ranked, ...rest]; return (S.s2 = { asc: all.slice(0, 8), nir: all.slice(8, 14) }); }
    // 3스플릿: 본선 8팀 어센드 · 플레이-인(첫 4경기) 패자 4팀 너바나
    const pi = Season.byTime(Season.evMatches(po.id).filter(m => !m.dead)).slice(0, 4).map(m => Season.loser(m)).filter(Boolean), ent = Season.brk()[po.id] || [];
    return (S.s3 = { asc: ranked.filter(id => ent.includes(id) && !pi.includes(id)).slice(0, 8), nir: pi });
  },
  // 'S:n' 토큰용 순서 (Season.process 가 부른다): 템플릿 그룹 묶음마다 그 그룹 팀을 순위대로
  seeds(e) {
    const k = e.base === 'lpl-s2' ? 's2' : e.base === 'lpl-s3' ? 's3' : null; if (!k) return null;
    const G = this.groups(e.year, k); if (!G) return 'wait';
    const tplE = (Schedule.tpl.events || []).find(x => x.id === e.base); if (!tplE) return null;
    const cs = this.comps(tplE, 'S:'); if (cs.length !== 2) return null;
    const out = []; [[cs[0], G.asc], [cs[1], G.nir]].forEach(([toks, teams]) => toks.slice().sort((a, b) => this.num(a) - this.num(b)).forEach((t, i) => { out[this.num(t) - 1] = teams[i]; }));
    return out;
  },
  // 플레이오프 시드 순서 (그룹별 정규시즌 순위)
  order(e) {
    const Y = e.year;
    if (e.base === 'lpl-s1po') { const R = this.ev('lpl-s1', Y), G = this.s1(Y); if (!R || !G || !Season.done(R.id)) return null; return [...this.rankIn(R, G.asc), ...this.rankIn(R, G.per), ...this.rankIn(R, G.nir).slice(0, 2)]; }
    if (e.base === 'lpl-s2po') { const R = this.ev('lpl-s2', Y), G = this.groups(Y, 's2'); if (!R || !G || !Season.done(R.id)) return null; return [...this.rankIn(R, G.asc), ...this.rankIn(R, G.nir).slice(0, 4)]; }
    if (e.base === 'lpl-gf') { const R = this.ev('lpl-s3', Y), G = this.groups(Y, 's3'); if (!R || !G || !Season.done(R.id)) return null; return [...this.rankIn(R, G.asc), ...this.rankIn(R, G.nir)]; }
    return null;
  },
  // 대진표 승자조 · 패자조 표시 (경기 시간순 번호 — process와 같은 순서). 대진 틀(BRACKETS)은 실제 LPL 기록 순서라 이 대진과 맞지 않는다
  //   1스플릿: 플레이-인 0·1 = 윗줄(지면 2라운드로) · 2·3 = 아랫줄(지면 탈락) · 4·5 = 플레이-인 2라운드(지면 탈락), 본선은 base 6부터
  LOW: { 'lpl-s1po': [2, 3, 4, 5, 12, 13, 14, 15, 17, 18], 'lpl-s2po': [10, 11, 12, 13, 15, 16] },
  // 1 · 2스플릿 플레이오프 (플레이-인 + 상대 지목 + 더블 엘리미네이션)
  process(e, l) {
    const O = this.order(e); if (!O) return false;
    const P = ((App.state.lplpo ||= {})[e.id] ||= {}), ms = Season.byTime(l.filter(m => !m.dead)), W = m => m && Season.rec(m) ? Season.winner(m) : null, L = m => m && Season.rec(m) ? Season.loser(m) : null;
    let ch = false; const set = (m, a, b) => { if (!m || Season.rec(m) || !a || !b) return; if (m.t1 !== a || m.t2 !== b) { m.t1 = a; m.t2 = b; ch = true; } };
    const b0 = Season.brk(); if (JSON.stringify(b0[e.id]) !== JSON.stringify(O)) { b0[e.id] = O; ch = true; }
    const R = n => O[n - 1]; let quals, base;
    if (e.base === 'lpl-s1po') {
      set(ms[0], R(5), R(8)); set(ms[1], R(6), R(7)); set(ms[2], R(9), R(12)); set(ms[3], R(10), R(11));
      const rem = [L(ms[0]), L(ms[1]), W(ms[2]), W(ms[3])];
      if (rem.every(Boolean)) { rem.sort((a, b) => O.indexOf(a) - O.indexOf(b)); set(ms[4], rem[0], rem[3]); set(ms[5], rem[1], rem[2]); }
      quals = [W(ms[0]), W(ms[1]), W(ms[4]), W(ms[5])]; base = 6;
    } else {
      set(ms[0], R(7), R(10)); set(ms[1], R(8), R(9)); set(ms[2], R(5), R(12)); set(ms[3], R(6), R(11));
      quals = [W(ms[0]), W(ms[1]), W(ms[2]), W(ms[3])]; base = 4;
    }
    // 상대 지목: 어센드 1~4위가 순서대로 남은 통과 팀 중 가장 약한 팀
    if (quals.every(Boolean) && !P.picks) {
      const left = quals.slice(), picks = [];
      [1, 2, 3, 4].forEach(s => { left.sort((a, b) => Season.pw(a) - Season.pw(b)); picks.push(left.shift()); });
      P.picks = picks;
      if (typeof Market !== 'undefined') Market.post(`[LPL] ${e.label} 본선 상대 지목`, [1, 2, 3, 4].map((s, i) => `${Swiss.T(R(s))} → ${Swiss.T(picks[i])}`).join('\n'));
    }
    if (P.picks) {
      const c = P.picks, k = i => ms[base + i];
      set(k(0), R(1), c[0]); set(k(1), R(4), c[3]); set(k(2), R(2), c[1]); set(k(3), R(3), c[2]);   // 1·4번 시드 쪽, 2·3번 시드 쪽
      set(k(4), W(k(0)), W(k(1))); set(k(5), W(k(2)), W(k(3)));                                      // 승자조 2라운드
      set(k(6), L(k(0)), L(k(1))); set(k(7), L(k(2)), L(k(3)));                                      // 패자조 1라운드
      set(k(8), L(k(5)), W(k(6))); set(k(9), L(k(4)), W(k(7)));                                      // 패자조 2라운드
      set(k(10), W(k(4)), W(k(5))); set(k(11), W(k(8)), W(k(9)));                                    // 승자조 결승 · 패자조 3라운드
      set(k(12), L(k(10)), W(k(11))); set(k(13), W(k(10)), W(k(12)));                                // 패자조 결승 · 결승
    }
    return ch;
  },
};

// 전 시즌 그랜드 파이널이 끝나면 다음 1스플릿 일정을 그룹 기준으로 다시 짠다
Engine.on(today => {
  try {
    if (!App.state.teamId || typeof Schedule === 'undefined' || !Schedule.events) return;
    const Y = +today.slice(0, 4) + 1, gf = LPL.ev('lpl-gf', Y - 1), s1 = LPL.ev('lpl-s1', Y);
    if (gf && s1 && Season.done(gf.id) && !(LPL.st()[Y] || {}).s1 && !Season.evMatches(s1.id).some(m => Season.rec(m))) { Schedule.key = null; if (Schedule.ensure) Schedule.ensure(); }
  } catch (e) { console.error('[lpl]', e); }
});
