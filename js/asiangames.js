// 아시안게임 (2026 아이치·나고야는 게임 시작 전 · 다음은 2030 도하, 2034 리야드, 이후 4년마다)
//   8월 1일: 국가대표 감독 선임 (지금 팀이 없는 감독 · 코치 중에서)
//   9월 15일: 국가대표 로스터 발표 → 우리 선수가 뽑히면 차출 요청
//      한국 미필 선수: 사실상 필수 (거절하면 선수 · 팬 · 미디어 반발이 크다) / 군필 · 면제 · 다른 나라: 구단이 고를 수 있다
//   11월 20일 ~ 대회 끝: 차출 선수는 국가대표 소집 (팀 훈련 · 스크림에서 빠진다, js/away.js)
//   12월 1일 ~ 12일: 대회. 선수가 모자란 나라는 가상 선수로 채운다. 한국이 금메달이면 로스터 전원 병역 면제
const AG = {
  HOST: { 2030: '도하', 2034: '리야드' },
  NATIONS: [['South Korea', '대한민국', 76], ['China', '중국', 76], ['Taiwan', '대만', 69], ['Vietnam', '베트남', 69], ['Japan', '일본', 62], ['Hong Kong', '홍콩', 60], ['Thailand', '태국', 58], ['Saudi Arabia', '사우디아라비아', 58],
    ['Philippines', '필리핀', 57], ['Mongolia', '몽골', 57], ['Kazakhstan', '카자흐스탄', 56], ['Indonesia', '인도네시아', 55], ['Malaysia', '말레이시아', 55], ['Singapore', '싱가포르', 54], ['India', '인도', 53], ['Macau', '마카오', 52]],
  st() { return (App.state.ag ||= {}); },
  year(d) { const y = +d.slice(0, 4); return y >= 2030 && (y - 2030) % 4 === 0 ? y : null; },
  host(y) { return this.HOST[y] || ''; },
  label(y) { return `${y} ${this.host(y) ? this.host(y) + ' ' : ''}아시안게임`; },
  r(k) { return G.rand((App.state.seed || '') + ':ag:' + k, 'ag'); },
  // 후보: 1군 · 2군 · 아카데미 · FA 모두 (0.3.11: 예전에는 생성 유스 · 아카데미가 빠져 2030년쯤 최상위권 유스가 뽑히지 않았다)
  all() { return [...App.db.teams.flatMap(t => [...t.players, ...(t.cl || []), ...(t.academy || [])].map(p => [p, t])), ...((App.db.free || {}).players || []).map(p => [p, App.db.free])].filter(([p]) => p.role !== 'COACH' && p.nation); },
  // 나라별 대표: 포지션마다 가장 잘하는 선수 + 후보 1명. 모자라면 가상 선수
  // 선발 점수: OVR + 한국 미필 가산 (금메달이면 병역 면제라 미필 선수를 우대한다)
  MIL_BONUS: 3,
  score(p, nation) { return (p.ovr || 0) + (nation === 'South Korea' && Life.mil(p) === 'none' ? this.MIL_BONUS : 0); },
  pick(nation, base, skip = {}) {
    const pool = this.all().filter(([p]) => p.nation === nation && !skip[p.id]), out = [], by = (a, b) => this.score(b[0], nation) - this.score(a[0], nation);
    G.ROLES.forEach(r => { const c = pool.filter(([p]) => p.role === r && !out.some(x => x && x.p === p)).sort(by)[0]; out.push(c ? { p: c[0], t: c[1], role: r } : null); });
    const sub = pool.filter(([p]) => !out.some(x => x && x.p === p)).sort(by)[0];
    const fill = (r, i) => ({ fake: true, role: r, name: `${nation.slice(0, 3).toUpperCase()}-${G.ROLE_KO[r]}`, ovr: Math.round(base + (this.r(nation + r + i) - .5) * 8) });
    return { start: out.map((x, i) => x || fill(G.ROLES[i], i)), sub: sub ? { p: sub[0], t: sub[1] } : null };
  },
  // 로스터 한 줄: "탑 Kiin (GEN · 군필)"
  line(x, role) {
    if (x.fake) return `${G.ROLE_KO[x.role]} ${x.name}`;
    const h = Player.find(x.id || x); if (!h) return '';
    const m = h.p.nation === 'South Korea' ? ({ none: '미필', served: '군필', exempt: '면제' })[Life.mil(h.p)] || '' : '';
    return `${role ? G.ROLE_KO[role] + ' ' : ''}${h.p.name} (${h.t.short || 'FA'}${m ? ' · ' + m : ''})`;
  },
  ids(Y, n) { const E = this.st()[Y], R = E.roster[n]; return R ? [...R.start.filter(x => !x.fake).map(x => x.id), ...(R.sub ? [R.sub] : [])].filter(id => !(E.no || {})[id]) : []; },

  daily(today) {
    const Y = this.year(today); if (!Y || !App.state.teamId) return;
    const S = this.st(), E = (S[Y] ||= {}), md = today.slice(5);
    // 1. 감독 선임
    if (md === '08-01' && !E.coach) {
      const free = [...((App.db.free || {}).players || []).filter(p => p.role === 'COACH'), ...((typeof StaffC !== 'undefined' && StaffC.st().pool) || [])];
      const c = free[Math.floor(this.r(Y + 'coach') * Math.max(1, free.length))];
      E.coach = c ? c.name : (typeof StaffC !== 'undefined' ? StaffC.gen('any', 15, 'ag' + Y).name : '국가대표 감독');   // 쉬고 있는 지도자가 없으면 은퇴한 지도자
      Market.post(`[아시안게임] ${this.label(Y)} 국가대표 감독에 ${E.coach}`, `대한민국 e스포츠 국가대표팀 감독으로 ${Sim.josa(E.coach, '이', '가')} 선임됐습니다. 지금 소속팀이 없는 지도자로, 대회 준비에 전념합니다.\n\n대회는 ${Y}년 12월 1일부터 12일까지 ${this.host(Y) || '개최지'}에서 열리고, 로스터는 9월 중순 발표됩니다. 금메달을 따면 미필 선수는 병역 면제를 받습니다.`, null);
    }
    // 2. 로스터 발표 · 차출 요청
    if (md === '09-15' && !E.roster) {
      E.roster = {};
      this.NATIONS.forEach(([n, , base]) => { const R = this.pick(n, base); E.roster[n] = { start: R.start.map(x => x.fake ? x : { id: x.p.id, role: x.role }), sub: R.sub ? R.sub.p.id : null }; });
      const kr = E.roster['South Korea'], cn = E.roster.China, mil = this.ids(Y, 'South Korea').filter(id => Player.find(id) && Life.mil(Player.find(id).p) === 'none').length;
      Market.post(`[아시안게임] 대한민국 국가대표 로스터 발표 — 미필 ${mil}명`, `${E.coach || '국가대표 감독'} 감독이 ${this.label(Y)} 로스터를 발표했습니다.\n\n${kr.start.map(x => this.line(x, x.role)).join('\n')}\n후보 ${kr.sub ? this.line(kr.sub) : '-'}\n\n"기량이 비슷하면 병역 문제가 걸린 선수에게 기회를 주려 했습니다." — ${E.coach || '감독'}\n\n최대 라이벌 중국은 ${Sim.josa(cn.start.filter(x => !x.fake).map(x => (Player.find(x.id) || { p: {} }).p.name).join(', '), '으로', '로')} 맞섭니다.`, null);
      this.askMine(Y, today);
    }
    // 3. 소집
    if (md === '11-20' && E.roster && !E.camp) { E.camp = 1; this.called(Y).forEach(id => { if (typeof Away !== 'undefined') Away.set(id, 'event', today, `${Y}-12-12`, `국가대표 소집 (${this.label(Y)})`); }); Market.post(`[아시안게임] 대표팀 소집 — ${this.host(Y) || '개최지'}로 출국 준비`, `대한민국 대표팀이 ${this.label(Y)}을 앞두고 소집됐습니다. 선수들은 대회가 끝나는 12월 12일까지 소속팀을 떠나 합숙합니다.`, null); }
    // 4. 대회 (12/5 조별 · 12/8 8강 · 12/10 4강 · 12/12 결승)
    if (md === '12-05' && E.roster && !E.groups) this.groups(Y);
    if (md === '12-08' && E.groups && !E.qf) this.qf(Y);
    if (md === '12-10' && E.qf && !E.sf) this.sf(Y);
    if (md === '12-12' && E.sf && !E.done) this.finals(Y);
  },
  called(Y) { const E = this.st()[Y] || {}; if (!E.roster) return []; return Object.values(E.roster).flatMap(R => [...R.start.filter(x => !x.fake).map(x => x.id), ...(R.sub ? [R.sub] : [])]).filter(id => !(E.no || {})[id]); },
  askMine(Y, today) {
    const E = this.st()[Y], my = Roster.team();
    Object.entries(E.roster).forEach(([n, R]) => {
      [...R.start.filter(x => !x.fake).map(x => x.id), ...(R.sub ? [R.sub] : [])].forEach(id => {
        const h = Player.find(id); if (!h || h.t.id !== my.id) return;
        const p = h.p, mand = n === 'South Korea' && Life.mil(p) === 'none', nk = (this.NATIONS.find(x => x[0] === n) || [])[1];
        Inbox.push({ from: { name: `${nk} 국가대표팀`, role: 'board' }, subject: `${p.name}, ${this.label(Y)} 로스터에 차출해도 되겠습니까?`, priority: 'urgent', stop: true, ctx: { pid: id, y: Y, nation: n, mand, on: Store.addDays(today, 7) },
          body: `${nk} 국가대표팀이 ${Sim.josa(p.name, '을', '를')} ${this.label(Y)} 로스터에 뽑았습니다.\n\n소집: 11월 20일 ~ 12월 12일 (이 기간 팀 훈련 · 스크림에서 빠집니다)\n${mand ? '\n미필 선수입니다. 금메달이면 병역 면제를 받을 수 있어 사실상 거절하기 어렵습니다. 거절하면 선수와 팬 · 미디어의 반발이 큽니다.' : n === 'South Korea' ? `\n${Life.mil(p) === 'served' ? '군필' : '병역 면제'} 선수라 구단이 정할 수 있습니다.` : '\n구단이 정할 수 있습니다.'}`,
          choices: [{ label: '차출을 허락한다', act: 'agCall', arg: 'ok', reply: `${p.name}이(가) 국가대표로 나갑니다.` }, { label: mand ? '차출을 거절한다 (반발 큼)' : '차출을 거절한다', act: 'agCall', arg: 'no', reply: mand ? '선수와 팬들이 크게 반발하고 있습니다.' : '국가대표팀이 다른 선수를 뽑습니다.' }] });
      });
    });
  },
  // 조별: 4개 조 단판 풀리그 · 상위 2팀 8강
  groups(Y) {
    const E = this.st()[Y], P = {}, ord = [...this.NATIONS].sort((a, b) => this.teamPow(Y, b[0]) - this.teamPow(Y, a[0]));
    ord.forEach(([n]) => { P[n] = this.teamPow(Y, n); });
    const G4 = [[], [], [], []]; ord.forEach(([n], i) => { const k = Math.floor(i / 4) % 2 ? 3 - i % 4 : i % 4; G4[k].push(n); });   // 시드 분산
    E.gm = [];
    E.groups = G4.map((g, gi) => { const w = {}; g.forEach(n => { w[n] = 0; }); for (let a = 0; a < g.length; a++) for (let b = a + 1; b < g.length; b++) { const m = this.match(Y, g[a], g[b], 'g' + gi + a + b, 1); w[m.w]++; E.gm.push({ g: gi, ...m }); } return g.slice().sort((a, b) => w[b] - w[a] || P[b] - P[a]).map(n => [n, w[n]]); });
    const mine = E.groups.findIndex(g => g.some(([n]) => n === 'South Korea')), rank = E.groups[mine].findIndex(([n]) => n === 'South Korea') + 1;
    const kr = E.gm.filter(m => m.a === 'South Korea' || m.b === 'South Korea').map(m => `${m.w === 'South Korea' ? '승' : '패'} vs ${this.nk(m.a === 'South Korea' ? m.b : m.a)}`).join(' · ');
    const upset = E.gm.filter(m => P[m.l] - P[m.w] >= 4).map(m => `${Sim.josa(this.nk(m.w), '이', '가')} ${Sim.josa(this.nk(m.l), '을', '를')} 잡았습니다`);
    Market.post(`[아시안게임] 조별 리그 — 대한민국 ${'ABCD'[mine]}조 ${rank}위${rank <= 2 ? ' 8강 진출' : ' 탈락'}`,
      `${this.label(Y)} 조별 리그가 끝났습니다.\n\n대한민국: ${kr}\n\n${E.groups.map((g, i) => `${'ABCD'[i]}조 — ${g.map(([n, w], k) => `${k + 1}. ${this.nk(n)} ${w}승`).join(' · ')}`).join('\n')}${upset.length ? `\n\n이변: ${upset.join(', ')}` : ''}\n\n각 조 1·2위가 8강(3판 2선승)에 오릅니다.`, null);
  },
  qf(Y) {
    const E = this.st()[Y], q = E.groups.map(g => g.slice(0, 2).map(x => x[0]));
    E.qf = [[q[0][0], q[1][1]], [q[2][0], q[3][1]], [q[1][0], q[0][1]], [q[3][0], q[2][1]]].map((m, i) => this.match(Y, m[0], m[1], 'qf' + i, 3));
    const kr = E.qf.find(m => m.a === 'South Korea' || m.b === 'South Korea');
    Market.post(`[아시안게임] 8강 — ${kr ? (kr.w === 'South Korea' ? `대한민국, ${this.nk(kr.l)} ${Sim.josa(kr.s, '으로', '로')} 꺾고 4강` : `대한민국, ${this.nk(kr.w)}에 ${kr.s.split(':').reverse().join(':')} 충격패`) : '대한민국 없는 8강'}`,
      `${E.qf.map(m => `${this.nk(m.w)} ${m.s} ${this.nk(m.l)}`).join('\n')}\n\n4강(5판 3선승)은 12월 10일입니다.`, null);
  },
  sf(Y) {
    const E = this.st()[Y], w = E.qf.map(m => m.w);
    E.sf = [[w[0], w[1]], [w[2], w[3]]].map((m, i) => this.match(Y, m[0], m[1], 'sf' + i, 5));
    const kr = E.sf.find(m => m.a === 'South Korea' || m.b === 'South Korea');
    Market.post(`[아시안게임] 4강 — ${kr ? (kr.w === 'South Korea' ? `대한민국 결승 진출, 상대는 ${this.nk(E.sf.find(m => m !== kr).w)}` : `대한민국, ${this.nk(kr.w)}에 막혀 동메달 결정전으로`) : `결승은 ${this.nk(E.sf[0].w)} 대 ${this.nk(E.sf[1].w)}`}`,
      `${E.sf.map(m => `${this.nk(m.w)} ${m.s} ${this.nk(m.l)}`).join('\n')}\n\n결승과 동메달 결정전은 12월 12일입니다.`, null);
  },
  finals(Y) {
    const E = this.st()[Y], f = this.match(Y, E.sf[0].w, E.sf[1].w, 'f', 5), b = this.match(Y, E.sf[0].l, E.sf[1].l, 'b', 3);
    const gold = f.w, silver = f.l, bronze = b.w;
    E.done = { gold, silver, bronze, final: f, bronzeM: b };
    const mvp = this.ids(Y, gold).map(id => Player.find(id)).filter(Boolean).sort((x, y) => (y.p.ovr || 0) + G.rand(Y + y.p.id, 'mvp') * 4 - (x.p.ovr || 0) - G.rand(Y + x.p.id, 'mvp') * 4)[0];
    const exempt = [];
    if (gold === 'South Korea') {
      Player.MIL_WHY['ag' + Y] = `${Y} 아시안게임`;
      this.ids(Y, 'South Korea').forEach(id => { const h = Player.find(id); if (h && Life.mil(h.p) === 'none') { Life.st().mil[id] = { v: 'exempt', why: 'ag' + Y }; h.p.military = 'exempt'; h.p.militaryWhy = 'ag' + Y; exempt.push(h); } });
    }
    const ours = this.NATIONS.flatMap(([n]) => this.ids(Y, n)).map(id => Player.find(id)).filter(h => h && h.t.id === App.state.teamId);
    const krRes = gold === 'South Korea' ? (exempt.length ? `병역 면제: ${exempt.map(h => `${h.p.name}(${h.t.short})`).join(', ')}` : '로스터에 미필 선수가 없어 병역 면제 대상은 없습니다.')
      : `대한민국은 ${silver === 'South Korea' ? '은메달' : bronze === 'South Korea' ? '동메달' : '메달을 따지 못했습니다'}${silver === 'South Korea' || bronze === 'South Korea' ? '에 그쳐 병역 면제는 받지 못했습니다' : ''}.`;
    Market.post(`[아시안게임] ${this.label(Y)} 금메달 ${this.nk(gold)}${gold === 'South Korea' ? ` — 미필 ${exempt.length}명 병역 면제` : ''}`,
      `결승: ${this.nk(gold)} ${f.s} ${this.nk(silver)}\n동메달 결정전: ${this.nk(bronze)} ${b.s} ${this.nk(b.l)}\n\n🥇 ${this.nk(gold)}  🥈 ${this.nk(silver)}  🥉 ${this.nk(bronze)}\n\n${mvp ? `대회 MVP: ${mvp.p.name} (${this.nk(gold)})\n` : ''}${krRes}${ours.length ? `\n\n우리 팀 선수: ${ours.map(h => h.p.name).join(', ')}` : ''}`, mvp ? mvp.p.id : null);
    // 메달 기록
    const give = (n, k, lb) => this.ids(Y, n).forEach(id => { Awards.give(id, Y, k, `${this.label(Y)} ${lb}`); });
    give(gold, 'intl', '금메달'); give(silver, 'ap2', '은메달'); give(bronze, 'ap3', '동메달');
    if (mvp) Awards.give(mvp.p.id, Y, 'fmvp', `${this.label(Y)} MVP`);
    const mine = exempt.filter(h => h.t.id === App.state.teamId);
    if (mine.length) { Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `금메달! ${mine.map(h => h.p.name).join(', ')} 병역 면제`, priority: 'urgent', stop: true, body: `${this.label(Y)}에서 대한민국이 금메달을 땄습니다. ${mine.map(h => h.p.name).join(', ')} 선수가 병역 면제를 받았습니다.\n\n이제 입대 걱정 없이 선수 생활을 이어갈 수 있습니다.` }); mine.forEach(h => { const M = World.morale(); M[h.p.id] = (M[h.p.id] || 0) + 3; }); World.apply({ fans: 3 }, {}); }
  },
  nk(n) { return (this.NATIONS.find(x => x[0] === n) || [, n])[1]; },
  teamPow(Y, n) {
    const R = (this.st()[Y].roster || {})[n], E = this.st()[Y]; if (!R) return 50;
    const ps = R.start.map(x => { if (x.fake) return x.ovr; if ((E.no || {})[x.id]) return R.sub && Player.find(R.sub) ? (Player.find(R.sub).p.ovr || 60) - 3 : 55; const h = Player.find(x.id); return h ? h.p.ovr || 60 : 55; });
    return ps.reduce((a, b) => a + b, 0) / 5;
  },
  match(Y, a, b, salt, bo = 1) {
    const pa = this.teamPow(Y, a), pb = this.teamPow(Y, b), p = 1 / (1 + Math.exp(-(pa - pb) / 3.2));
    let wa = 0, wb = 0, k = 0; const need = Math.ceil(bo / 2);
    while (wa < need && wb < need) { G.rand((App.state.seed || '') + Y + salt + a + b + (k++), 'agw') < p ? wa++ : wb++; }
    return wa > wb ? { a, b, w: a, l: b, s: `${wa}:${wb}` } : { a, b, w: b, l: a, s: `${wb}:${wa}` };
  },
};
Engine.ACTS.agCall = (m, how) => {
  const c = m.ctx, E = AG.st()[c.y] || {}, M = World.morale();
  if (how === 'ok') { Rel.add(c.pid, 3, '국가대표 차출 허락'); return; }
  (E.no ||= {})[c.pid] = 1;
  // 대체 발탁: 같은 포지션에서 다음으로 잘하는 선수 (그 팀은 받아들인다)
  const R = (E.roster || {})[c.nation], h0 = Player.find(c.pid);
  if (R && h0) {
    const used = {}; Object.values(E.roster).forEach(r => { r.start.forEach(x => { if (!x.fake) used[x.id] = 1; }); if (r.sub) used[r.sub] = 1; }); Object.assign(used, E.no);
    const alt = AG.all().filter(([p, t]) => p.nation === c.nation && p.role === h0.p.role && !used[p.id] && t.id !== App.state.teamId).sort((a, b) => AG.score(b[0], c.nation) - AG.score(a[0], c.nation))[0];
    if (alt) { const i = R.start.findIndex(x => x.id === c.pid); if (i >= 0) R.start[i] = { id: alt[0].id, role: h0.p.role }; else if (R.sub === c.pid) R.sub = alt[0].id; Market.post(`[아시안게임] ${AG.nk(c.nation)} 대표팀, ${h0.p.name} 대신 ${alt[0].name} 발탁`, `${Sim.josa(h0.p.name, '이', '가')} 소속팀 사정으로 빠지면서 ${alt[1].short}의 ${Sim.josa(alt[0].name, '이', '가')} 대신 합류합니다.`, alt[0].id); }
  }
  if (c.mand) { Rel.add(c.pid, -25, '아시안게임 차출 거절 (미필)'); M[c.pid] = (M[c.pid] || 0) - 4; World.apply({ fans: -4, media: -3, board: -2 }, {}); Market.post(`[논란] ${Roster.team().short}, ${Player.find(c.pid).p.name} 아시안게임 차출 거절`, '미필 선수의 차출을 구단이 거절해 팬들 사이에서 논란이 일고 있습니다.', c.pid); }
  else { Rel.add(c.pid, -3, '국가대표 차출 거절'); }
};
Engine.on(today => { try { AG.daily(today); } catch (e) { console.warn('[ag]', e); } });
