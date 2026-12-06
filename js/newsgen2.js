// 뉴스 (개편): 경기 리뷰 기사를 실제 경기 기록으로 쓴다.
//   제목은 그 경기의 이야기에 맞춰 (역스윕 · 셧아웃 · 풀세트 · POG 원맨쇼 · 연승 · 연패 탈출 · 라이벌전)
//   본문: 리드 → 세트별 요약(시간 · 킬 · POG 챔피언 · KDA) → 순위 영향 → 인터뷰 한마디 (POG · 진 팀 감독)
//   제목에는 늘 '이긴 팀 n:m 진 팀' 순서로 점수를 넣는다 (커뮤니티 반응이 이걸로 팀과 점수를 읽는다)
const Recap = {
  T(id) { return Schedule.team(id); },
  cn(c) { return (Champions.byId[c] || {}).name || c; },
  P(id) { const h = Player.find(id); return h ? h.p : null; },
  pick(seed, arr) { return arr[Math.floor(G.rand(seed, 'rc') * arr.length) % arr.length]; },
  streak(id) { try { const L = Results.forTeam(id); let n = 0, s = 0; for (let i = L.length - 1; i >= 0; i--) { const w = Results.won(L[i], id) ? 1 : -1; if (!s) s = w; if (w !== s) break; n++; } return s * n; } catch (e) { return 0; } },
  // 이 경기 직전까지의 연패 (방금 경기를 뺀 흐름)
  prevStreak(id) { try { const L = Results.forTeam(id).slice(0, -1); let n = 0, s = 0; for (let i = L.length - 1; i >= 0; i--) { const w = Results.won(L[i], id) ? 1 : -1; if (!s) s = w; if (w !== s) break; n++; } return s * n; } catch (e) { return 0; } },
  // 세트 하나 요약: 이긴 팀, 시간, 킬, POG
  game(g, i) {
    const st = g.s || g.stats || [], mvp = st.find(r => r[0] === g.mvp), w = this.T(g.win), side = (g.teams || {}).B === g.win ? 'B' : 'R', k = g.k || g.kills || {};
    const kw = k[side] ?? 0, kl = k[side === 'B' ? 'R' : 'B'] ?? 0, min = Math.round((g.t || 0) / 60);
    return { n: i + 1, w, min, kw, kl, mvp: mvp ? { name: mvp[6] || (this.P(mvp[0]) || {}).name || '', c: this.cn(mvp[1]), kda: `${mvp[2]}/${mvp[3]}/${mvp[4]}`, k: mvp[2], d: mvp[3], a: mvp[4] } : null };
  },
  // 시리즈 POG: 이긴 팀 선수 중에서만 (이긴 세트 POG 횟수 → 시리즈 KDA 순). 진 팀이 딴 세트의 POG가 시리즈 POG로 나오던 문제 (베타 제보: DK 피터가 T1 POG)
  pogOf(r, wId) {
    const gs = r.games || [], c = {}; gs.forEach(g => { if (g.mvp && g.win === wId) c[g.mvp] = (c[g.mvp] || 0) + 1; });
    const sc = id => gs.reduce((a, g) => { const x = (g.s || g.stats || []).find(y => y[0] === id); return a + (x ? x[2] + x[4] * .6 - x[3] : 0); }, 0);
    let ids = Object.keys(c);
    if (!ids.length) { const side = g => ((g.teams || {}).B === wId ? 0 : 5); const st0 = gs.find(g => (g.s || g.stats || []).length === 10 && g.win === wId); ids = st0 ? (st0.s || st0.stats).slice(side(st0), side(st0) + 5).map(x => x[0]) : []; }
    return ids.sort((a, b) => (c[b] || 0) - (c[a] || 0) || sc(b) - sc(a))[0] || null;
  },
  final(m) { return /^(grand )?finals?$/i.test((m && m.tab) || ''); },
  story(m, r) {
    const wId = r.w === 1 ? r.t1 : r.t2, lId = r.w === 1 ? r.t2 : r.t1, W = this.T(wId), L = this.T(lId), ws = Math.max(r.s1, r.s2), ls = Math.min(r.s1, r.s2);
    const G0 = (r.games || []).map((g, i) => this.game(g, i)), first = r.games && r.games[0];
    const pogId = this.pogOf(r, wId), pogRows = pogId ? (r.games || []).flatMap(g => (g.s || g.stats || []).filter(x => x[0] === pogId)) : [];
    const pog = pogRows.length ? { id: pogId, name: pogRows[0][6] || (this.P(pogId) || {}).name, c: this.cn(pogRows[0][1]), k: pogRows.reduce((a, x) => a + x[2], 0), d: pogRows.reduce((a, x) => a + x[3], 0), a: pogRows.reduce((a, x) => a + x[4], 0) } : null;
    const rv = typeof Rivalry !== 'undefined' && Rivalry.ofMatch(m);
    const prevL = this.prevStreak(wId), cur = this.streak(wId);
    // 역전: 처음 몇 세트를 연달아 내줬나 (down) · 그 뒤 내리 이겼나 (straight) — 패패승승승을 '1세트 내주고'라고 쓰던 문제 (베타 제보)
    const GW = (r.games || []).map(g => g.win); let down = 0; while (down < GW.length && GW[down] === lId) down++;
    const straight = down > 0 && GW.slice(down).every(x => x === wId);
    return { W, L, ws, ls, G: G0, pog, rv, down, straight, comeback: ws >= 2 && first && first.win === lId, sweep: ls === 0 && ws >= 2, full: ws + ls === (m.bo || 1) && m.bo > 1, endL: prevL <= -3 ? -prevL : 0, runW: cur >= 4 ? cur : 0, e: Schedule.eventOf(m), fin: this.final(m) };
  },
  title(m, s, tag = '결과') {
    const sc = `${s.W.short} ${s.ws}:${s.ls} ${s.L.short}`, pogBig = s.pog && s.pog.d === 0 && s.pog.k + s.pog.a >= 10;
    if (s.fin) return s.comeback ? `[${tag}] ${s.W.short}, ${s.down}세트 먼저 내주고 뒤집어 우승! — ${sc}` : s.sweep ? `[${tag}] ${s.W.short}, ${s.L.short} ${s.ws}:0 완파하고 우승 — ${sc}` : s.full ? `[${tag}] 풀세트 결승 끝에 ${s.W.short} 우승 — ${sc}` : `[${tag}] ${s.W.short} 우승! 결승에서 ${s.L.short} 꺾었다 — ${sc}`;
    if (s.comeback) return s.down >= 2 && s.straight ? `[${tag}] ${s.W.short} 패패승승승 리버스 스윕! 0:${s.down}에서 ${s.L.short} 꺾었다 — ${sc}` : `[${tag}] ${s.W.short} 역전승! ${s.down}세트 먼저 내주고 ${s.L.short} 꺾었다 — ${sc}`;
    if (s.endL) return `[${tag}] ${s.W.short}, ${s.endL}연패 끊었다 — ${sc}`;
    if (s.rv && !s.full) return `[${tag}] ${s.rv.name}, 웃은 쪽은 ${s.W.short} — ${sc}`;
    if (pogBig) return `[${tag}] '${s.pog.name}' ${s.pog.c} 노데스 원맨쇼 — ${sc}`;
    if (s.full) return `[${tag}] 풀세트 혈투 끝에 ${s.W.short} 웃었다 — ${sc}`;
    if (s.runW) return `[${tag}] ${s.W.short} ${s.runW}연승 행진 — ${sc}`;
    if (s.sweep) return `[${tag}] ${s.W.short}, ${s.L.short}에 ${s.ws}:0 완승 — ${sc}`;
    return `[${tag}] ${sc}${s.rv ? ` · ${s.rv.name}` : ''}`;
  },
  // 인터뷰: POG(이긴 팀)와 진 팀 감독 한마디. 같은 경기는 늘 같은 문장
  quotes(m, s) {
    const seed = m.id, out = [];
    if (s.pog) {
      const pool = s.fin ? ['우승이라니 아직 실감이 안 나요. 같이 고생한 팀원들, 응원해 주신 팬분들께 정말 감사합니다.', '이 트로피 하나 보고 1년을 달려왔어요. 오늘은 마음껏 기뻐하겠습니다.', s.comeback ? '먼저 지고 나서도 아무도 포기하지 않았어요. 그래서 우승할 수 있었던 것 같아요.' : '결승이라 긴장됐는데, 하던 대로 하자고 했던 게 통했습니다.']
        : s.comeback ? (s.down >= 2 ? ['0:2가 됐을 때 다들 아무 말도 안 했어요. 한 세트만 따자고 했는데 그게 세 세트가 됐네요.', '벼랑 끝이라 오히려 편하게 했던 것 같아요. 뒤집어서 정말 기쁩니다.'] : [`${s.down}세트 지고 나서 다들 말없이 리플레이만 봤어요. 그게 오히려 약이 됐습니다.`, '지고 시작해서 더 집중했던 것 같아요. 뒤집어서 기분이 두 배로 좋네요.'])
        : s.full ? ['마지막 세트는 손이 떨릴 정도였어요. 팀원들 믿고 했습니다.', '풀세트까지 갈 줄은 몰랐는데, 끝까지 버틴 게 컸습니다.']
        : s.sweep ? [`${Sim.josa(s.pog.c, '은', '는')} 연습 때부터 자신 있던 카드라 편하게 했습니다.`, '준비한 게 그대로 나와서 쉽게 풀렸어요. 다음 경기도 이렇게 하겠습니다.']
        : ['팀원들이 판을 잘 깔아줘서 저는 숟가락만 얹었어요.', `${Sim.josa(s.L.short, '이', '가')} 강한 팀이라 많이 준비했습니다. 결과가 따라와서 다행이에요.`, '아직 고칠 게 많아요. 오늘은 이긴 것만 챙겨 가겠습니다.'];
      out.push(`"${this.pick(seed + 'q1', pool)}" — ${s.pog.name} (${s.W.short}, POG)`);
    }
    const lc = (s.L.staff || [])[0], lcName = lc && lc.name ? `${lc.name} 감독` : `${s.L.short} 감독`;
    const lp = s.fin ? ['결승까지 와 준 선수들이 자랑스럽다. 마지막 한 걸음이 모자랐다.', '준우승이 가장 아프다. 이 기분 잊지 않고 다시 이 자리로 돌아오겠다.'] : s.ls === 0 ? ['준비한 게 하나도 안 나왔다. 선수들보다 내 책임이 크다.', '밴픽부터 밀렸다. 돌아가서 처음부터 다시 보겠다.'] : ['한 끗이 모자랐다. 그래도 경기력은 올라오고 있다.', '마지막 한타 판단이 아쉽다. 다음엔 그 장면을 이기겠다.'];
    out.push(`"${this.pick(seed + 'q2', lp)}" — ${lcName} (${s.L.short})`);
    return out;
  },
  body(m, s) {
    const e = s.e, tab = G.tab ? G.tab(m.tab) : m.tab, lead = [];
    lead.push(`${e ? e.label + ' ' : ''}${tab || ''}에서 ${Sim.josa(s.W.name, '이', '가')} ${Sim.josa(s.L.name, '을', '를')} ${s.ws}:${Sim.josa(s.ls, '으로', '로')} ${s.ls ? '꺾었다' : '완파했다'}.`.replace(/\s+에서/, '에서'));
    if (s.fin) lead.push(`${Sim.josa(s.W.short, '은', '는')} 이 승리로 ${e ? e.label + ' ' : ''}우승을 차지했다.`);
    if (s.comeback) lead.push(s.straight ? `${s.down}세트를 먼저 내준 뒤 내리 ${s.ws}세트를 따내는 ${s.down >= 2 ? '리버스 스윕' : '역전승'}이었다.` : `${s.down}세트를 먼저 내줬지만 끝내 승부를 뒤집었다.`);
    else if (s.full) lead.push('마지막 세트까지 가는 접전이었다.');
    if (s.endL) lead.push(`${Sim.josa(s.W.short, '은', '는')} 이 승리로 ${s.endL}연패에서 벗어났다.`);
    else if (s.runW) lead.push(`${Sim.josa(s.W.short, '은', '는')} ${s.runW}연승을 달렸다.`);
    if (s.rv) lead.push(`라이벌전 '${s.rv.name}'의 이번 승자는 ${s.W.short}다.`);
    const sets = s.G.map(g => `${g.n}세트 — ${g.w ? g.w.short : ''} 승 · ${g.min}분 · 킬 ${g.kw}:${g.kl}${g.mvp ? ` · POG ${g.mvp.name} (${g.mvp.c} ${g.mvp.kda})` : ''}`);
    const out = [lead.join(' '), '', ...sets];
    if (s.pog) out.push('', `시리즈 POG는 ${s.pog.name}. ${s.pog.c} 등으로 합계 ${s.pog.k}킬 ${s.pog.d}데스 ${s.pog.a}어시스트를 기록했다.`);
    if (e && e.kind === 'regular') { try { const tb = Results.table(e.league, [e.id]), iw = tb.findIndex(x => x.t.id === s.W.id), il = tb.findIndex(x => x.t.id === s.L.id); if (iw >= 0 && il >= 0) out.push(`이 경기로 ${Sim.josa(s.W.short, '은', '는')} ${tb[iw].w}승 ${tb[iw].l}패(${iw + 1}위), ${Sim.josa(s.L.short, '은', '는')} ${tb[il].w}승 ${tb[il].l}패(${il + 1}위)가 됐다.`); } catch (x) {} }
    out.push('', ...this.quotes(m, s));
    return out.join('\n');
  },
  // 정규 시즌이 몇 경기 지났으면 순위로, 아니면 전력으로 이변을 판단한다
  upset(m, r) {
    const e = Schedule.eventOf(m), wId = r.w === 1 ? r.t1 : r.t2, lId = r.w === 1 ? r.t2 : r.t1;
    if (e && e.kind === 'regular') { try { const tb = Results.table(e.league, [e.id]), iw = tb.findIndex(x => x.t.id === wId), il = tb.findIndex(x => x.t.id === lId), gp = tb[iw] ? tb[iw].w + tb[iw].l : 0;
      if (gp >= 4 && iw >= 0 && il >= 0) return iw - il >= 4 ? { w: iw + 1, l: il + 1 } : null; } catch (x) {} }
    return NewsGen.pw(lId) - NewsGen.pw(wId) >= 3.5 ? {} : null;
  },
  // 크게 다룰 경기: 우리 경기 · 라이벌전 · 결승 · 상위권 맞대결 · 이변
  notable(m, r) {
    const e = Schedule.eventOf(m); if (!e) return false;
    if (typeof Rivalry !== 'undefined' && Rivalry.ofMatch(m)) return true;
    if (/Final/i.test(m.tab || '') || e.kind === 'playoffs' || e.kind === 'intl') return true;
    try { const tb = Results.table(e.league, [e.id]), i1 = tb.findIndex(x => x.t.id === r.t1), i2 = tb.findIndex(x => x.t.id === r.t2); if (tb.length >= 6 && i1 >= 0 && i1 < 3 && i2 >= 0 && i2 < 3) return true; } catch (x) {}
    return !!this.upset(m, r);
  },
  post(m, tag) { const r = (App.state.season || {})[m.id]; if (!r) return; const s = this.story(m, r); Market.post(this.title(m, s, tag), this.body(m, s), s.pog ? s.pog.id : null); },
};

// 주간 메타: 이번 주 리그 경기에서 가장 많이 나온 챔피언 · 승률 (월요일, 주간 결산과 같이)
NewsGen.metaWeek = function (e, today) {
  const from = Store.addDays(today, -7), ms = Schedule.all.filter(m => m.event === e.id && m.t.slice(0, 10) >= from && m.t.slice(0, 10) < today && this.rec(m)); if (ms.length < 3) return;
  const c = {}; let games = 0;
  ms.forEach(m => (this.rec(m).games || []).forEach(g => { const st = g.s || g.stats || []; if (st.length !== 10) return; games++; const wb = (g.teams || {}).B === g.win; st.forEach((x, i) => { const r = (c[x[1]] ||= { n: 0, w: 0 }); r.n++; if ((i < 5) === wb) r.w++; }); }));
  if (games < 4) return;
  const L = Object.entries(c).map(([id, r]) => ({ id, ...r, nm: Recap.cn(id) })).sort((a, b) => b.n - a.n), top = L.slice(0, 5), best = L.filter(x => x.n >= 3).sort((a, b) => b.w / b.n - a.w / a.n)[0], worst = L.filter(x => x.n >= 3).sort((a, b) => a.w / a.n - b.w / b.n)[0];
  const wk = G.tab(ms[ms.length - 1].tab), pc = x => Math.round(x.w / x.n * 100);
  Market.post(`[분석] ${e.league} ${wk} 메타 — 가장 많이 나온 챔피언은 ${top[0].nm}`, [`이번 주 ${games}세트에서 나온 챔피언을 정리했다.`, '', '많이 나온 챔피언', ...top.map((x, i) => `${i + 1}. ${x.nm} — ${x.n}회 · 승률 ${pc(x)}%`), '',
    best ? `가장 잘 이긴 챔피언: ${best.nm} (${best.n}회 ${pc(best)}%)` : '', worst && worst !== best ? `고전한 챔피언: ${worst.nm} (${worst.n}회 ${pc(worst)}%)` : ''].filter(x => x !== '').join('\n'), null);
};

(() => {
  // 주간 결산 날 메타 기사도
  const wk0 = NewsGen.weekly.bind(NewsGen);
  NewsGen.weekly = function (e, today) { wk0(e, today); try { this.metaWeek(e, today); } catch (x) { console.warn('[news meta]', x); } };
  // 경기 직후: 이변 판단을 순위 기준으로 바꾸고, 크게 다룰 다른 팀 경기에는 리뷰 기사
  NewsGen.after = function (m) {
    const e = Schedule.eventOf(m); if (!this.mine(e)) return;
    const r = this.rec(m); if (!r) return;
    const my = App.state.teamId, mine = r.t1 === my || r.t2 === my, today = Clock.today(), up = Recap.upset(m, r);
    if (!mine) {
      if (up && this.cap(today)) Recap.post(m, '이변');
      else if (Recap.notable(m, r) && this.cap(today, 3)) Recap.post(m, '결과');
    } else if (up && this.cap(today)) {
      const s = Recap.story(m, r); Market.post(`[이변] ${up.w ? `${up.w}위 ` : ''}${s.W.short}, ${up.l ? `${up.l}위 ` : ''}${s.L.short} 잡았다 — ${s.W.short} ${s.ws}:${s.ls} ${s.L.short}`, `${e.label}에서 이변이 일어났다. ${up.w ? `순위표 ${up.w}위 ${Sim.josa(s.W.short, '이', '가')} ${up.l}위 ${Sim.josa(s.L.short, '을', '를')}` : `전력상 열세로 평가받던 ${Sim.josa(s.W.name, '이', '가')} ${Sim.josa(s.L.name, '을', '를')}`} ${s.ws}:${Sim.josa(s.ls, '으로', '로')} 꺾었다.`, null);
    }
    [[r.w === 1 ? r.t1 : r.t2, 1], [r.w === 1 ? r.t2 : r.t1, -1]].forEach(([id, sg]) => {
      const s = this.streak(id), t = this.T(id); if (!t) return;
      if (sg > 0 && [5, 7, 10, 15].includes(s) && this.cap(today, 3)) Market.post(`[연승] ${t.short} ${s}연승 질주`, `${Sim.josa(t.name, '이', '가')} ${s}연승을 달리고 있다. 최근 경기력이면 당분간 막기 어려워 보인다.`, null);
      if (sg < 0 && [4, 6, 8].includes(-s) && this.cap(today, 3)) Market.post(`[연패] ${t.short} ${-s}연패 늪`, `${Sim.josa(t.name, '이', '가')} ${-s}연패에 빠졌다. 분위기 반전이 시급하다.${id === my ? '' : ' 감독 교체설까지 흘러나온다.'}`, null);
    });
  };
})();
