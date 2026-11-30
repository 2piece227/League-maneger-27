// KeSPA컵 (실제 2026 진행 방식)
//   그룹: 5팀씩 A · B (그 시점 LCK 순위로 지그재그 1·4·5·8·9 / 2·3·6·7·10). 상대 그룹 팀하고만 Bo1로 한 번씩 (25경기). 그룹 1~4위 최종 예선, 5위 탈락
//   최종 예선(Bo3, 폭포식): 1라운드 A4-B4 · A3-B3 · A2-B2 · A1-B1 → 위 경기 패자 vs 아래 경기 승자로 내려간다. 각 라운드 맨 위 경기 승자는 토너먼트 시드
//   토너먼트(Bo5, 사다리): 8강 = 최종 예선 3라운드 1경기 승자 vs 4라운드 승자 → 4강에 2라운드 1경기 승자 → 결승에 1라운드 A1-B1 승자
//   저장: App.state.kespa[대회] = { A, B }
const KeSPA = {
  st() { return (App.state.kespa ||= {}); },
  groups(e) {
    const S = this.st(); if (S[e.id]) return S[e.id];
    const open = [e.pub, Store.addDays(e.start, -7)].filter(Boolean).sort().pop(); if (Clock.today() < open) return null;
    const r = Season.leagueRank('LCK', e.year, e.start).slice(0, 10), A = [], B = [];
    r.forEach((id, i) => ([0, 3, 4, 7, 8].includes(i) ? A : B).push(id));
    if (A.length !== 5 || B.length !== 5) return null;
    return (S[e.id] = { A, B });
  },
  rank(L, rows) { return L.slice().sort((a, b) => rows[b].w - rows[a].w || rows[b].d - rows[a].d || Season.pw(b) - Season.pw(a)); },
  process(e, l) {
    const g = this.groups(e); if (!g) return false;
    let ch = false;
    const b = Season.brk(), ids = [...g.A, ...g.B]; if (JSON.stringify(b[e.id]) !== JSON.stringify(ids)) { b[e.id] = ids; ch = true; }
    const ms = Season.byTime(l.filter(m => !m.dead)), grp = ms.filter(m => /^Group/.test(m.tab || '')), ko = ms.filter(m => !/^Group/.test(m.tab || ''));
    const set = (m, a, c) => { if (!m || Season.rec(m) || !a || !c) return; if (m.t1 !== a || m.t2 !== c) { m.t1 = a; m.t2 = c; ch = true; } };
    // 그룹: 교차 라운드로빈 (5라운드 × 5경기)
    const pairs = []; for (let k = 0; k < 5; k++) for (let i = 0; i < 5; i++) pairs.push([g.A[i], g.B[(i + k) % 5]]);
    grp.forEach((m, i) => { if (pairs[i]) set(m, pairs[i][0], pairs[i][1]); });
    if (!grp.length || !grp.every(m => Season.rec(m))) return ch;
    const rows = {}; ids.forEach(id => { rows[id] = { w: 0, d: 0 }; });
    grp.forEach(m => { const r = Season.rec(m), w = Season.winner(m), lo = Season.loser(m); if (rows[w]) { rows[w].w++; rows[w].d += Math.abs(r.s1 - r.s2); } if (rows[lo]) rows[lo].d -= Math.abs(r.s1 - r.s2); });
    const A = this.rank(g.A, rows), B = this.rank(g.B, rows);
    g.rankA = A; g.rankB = B;
    const W = m => m && Season.rec(m) ? Season.winner(m) : null, L = m => m && Season.rec(m) ? Season.loser(m) : null, k = i => ko[i];
    set(k(0), A[3], B[3]); set(k(1), A[2], B[2]); set(k(2), A[1], B[1]); set(k(3), A[0], B[0]);           // 최종 예선 1라운드
    set(k(4), L(k(3)), W(k(2))); set(k(5), L(k(2)), W(k(1))); set(k(6), L(k(1)), W(k(0)));               // 2라운드
    set(k(7), L(k(4)), W(k(5))); set(k(8), L(k(5)), W(k(6)));                                             // 3라운드
    set(k(9), L(k(7)), W(k(8)));                                                                          // 4라운드
    set(k(10), W(k(7)), W(k(9)));                                                                         // 8강
    set(k(11), W(k(4)), W(k(10)));                                                                        // 4강
    set(k(12), W(k(3)), W(k(11)));                                                                        // 결승
    return ch;
  },
};
