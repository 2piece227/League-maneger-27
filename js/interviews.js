// 인터뷰 · 구단 이벤트 (선택지 메시지). 결과는 관계 수치(World: 이사회·선수단·팬·미디어) · 사기 · 컨디션으로.
// - 시즌 각오 인터뷰 (+ 우리 팀 말고 우승 후보 예상)
// - 개인 방송 요청 · 스폰서 촬영
// - 중요 경기 전 티저 트래시토크 (허용하면 팬·사기 ↑, 지면 역풍)
// - 패배 소감 (기자회견)
// - 후보 선수의 출전 기회 요청 (약속하면 지켜야 한다)
const Talk = {
  st() { return (App.state.talk ||= { trash: {}, promise: null, predict: {} }); },
  my() { return Roster.team(); },
  r(k) { return G.rand((App.state.seed || '') + ':talk:' + k, 'tk'); },
  // 중요 경기: 플레이오프 · 국제대회 · 리그 상위 3팀
  big(m) {
    const e = Schedule.eventOf(m); if (e && (e.kind === 'playoffs' || e.kind === 'intl')) return true;
    if (typeof Rivalry !== 'undefined' && Rivalry.ofMatch(m)) return true;
    const o = Schedule.opponent(m, App.state.teamId); if (!o) return false;
    const rows = Results.officialTable(o.league, Results.current(o.league).ids); return rows.slice(0, 3).some(x => x.t.id === o.id);
  },
  push(msg) { const { due, ...m } = msg; if (due != null) m.ctx = { ...(m.ctx || {}), on: typeof due === 'string' ? due : Store.addDays(Clock.today(), due) }; Inbox.push({ priority: 'todo', ...m }); },   // due: 답변 기한 (일 수 또는 날짜). 지나면 답할 수 없다

  daily(today) {
    const t = this.my(); if (!t) return;
    const Y = Schedule.season(), S = this.st();
    // 1. 시즌 각오: 첫 공식 대회 7일 전
    const first = Schedule.firstEvent(t.league, Store.addDays(today, -1));
    if (first && Fmt.daysBetween(today, first.start) === 7 && Engine.once('talk:season:' + Y)) {
      const rivals = App.db.teams.filter(x => x.league === t.league && x.id !== t.id).sort((a, b) => Season.power(b) - Season.power(a)).slice(0, 3);
      this.push({ from: { name: '구단 홍보팀', role: 'board' }, subject: `${Y} 시즌 각오 인터뷰`, ctx: {}, due: Store.addDays(first.start, -1),
        body: `개막을 앞두고 방송사 인터뷰가 잡혔습니다. 기자가 이번 시즌 목표를 묻습니다.`,
        choices: [
          { label: '"우승 말고는 생각하지 않습니다"', fx: { fans: 4, media: 2, board: 1 }, reply: '팬들이 들끓습니다. 다만 결과가 따라오지 않으면 부담이 될 겁니다.' },
          { label: '"한 경기씩 차근차근 하겠습니다"', fx: { media: 1, squad: 1 }, reply: '무난한 답변이었습니다.' },
          { label: '"국제대회 진출이 첫 목표입니다"', fx: { fans: 2, board: 2 }, reply: '이사회가 현실적인 목표를 반겼습니다.' },
        ] });
      this.push({ from: { name: '방송사 기자', role: 'media' }, subject: `우리 팀 말고 우승 후보를 꼽는다면?`, ctx: {}, due: Store.addDays(first.start, -1),
        body: `인터뷰 마지막 질문입니다. "${Sim.josa(t.short, '을', '를')} 빼고 이번 시즌 가장 강한 팀은 어디라고 보십니까?"`,
        choices: [...rivals.map(x => ({ label: x.name, act: 'predict', arg: x.id, fx: { media: 1 }, reply: `${Sim.josa(x.short, '을', '를')} 꼽았습니다. 상대 팀 팬들 사이에서 화제가 됐습니다.` })),
          { label: '"우리 팀 말고는 없습니다"', fx: { fans: 2, media: -1 }, reply: '자신감 있는 답변에 팬들이 환호했지만 다른 팀 팬들은 불편해합니다.' }] });
    }
    // 2. 개인 방송 요청 (한 달에 한 번쯤, 비시즌에 더 자주)
    if (this.r(today + 'stream') < (Market.stove(today) ? .06 : .025)) {
      const ps = t.players.filter(x => x.role !== 'COACH'), p = ps[Math.floor(this.r(today + 'sp') * ps.length)];
      const S = (App.state.talkGap ||= {}), gap = d => !d || Fmt.daysBetween(d, today) >= 30, gapP = d => !d || Fmt.daysBetween(d, today) >= 90;   // 같은 요청이 몇 주마다 돌아오지 않게: 팀 전체 30일 · 같은 선수 90일에 한 번
      if (p && gap(S.stream) && gapP(S['stream:' + p.id]) && Engine.once('talk:stream:' + p.id + ':' + today.slice(0, 7)) && (S.stream = S['stream:' + p.id] = today)) this.push({ from: { name: p.name, role: 'player', photo: p.photo }, subject: `${p.name}, 개인 방송을 하고 싶다고 합니다`, due: 3, ctx: { pid: p.id, player: p.name },
        body: [`감독님, 쉬는 날 개인 방송을 좀 하고 싶습니다. 팬들이 계속 요청하기도 하고요. 연습에는 지장 없게 하겠습니다.`, `감독님, 팬분들이 방송 언제 하냐고 계속 물어보셔서요. 쉬는 날에 두세 시간 정도만 켜도 될까요?`, `감독님, 솔랭 방송을 해 보고 싶습니다. 연습 겸 할 수 있어서 손해는 없을 것 같아요.`][Math.floor(this.r(today + 'sv') * 3)],
        choices: [
          { label: '허락한다', fx: { fans: 2, morale: 1 }, act: 'condDelta', arg: -1, reply: '팬들이 반가워합니다. 다만 연습 시간이 조금 줄었습니다.' },
          { label: '시즌 중에는 짧게만 하라고 한다', fx: { fans: 1 }, reply: '선수가 수긍했습니다.' },
          { label: '지금은 연습에 집중하라고 한다', fx: { morale: -1 }, act: 'condDelta', arg: .5, reply: '선수가 조금 서운해합니다.' },
        ] });
    }
    // 3. 스폰서 촬영 (두 달에 한 번쯤)
    if (false && this.r(today + 'spon') < .018 && Engine.once('talk:sponsor:' + today.slice(0, 7))) {   // 실제 스폰서 행사로 바뀜 (js/finance2.js SponEv)
      const pay = Math.round((2 + (t.rep || 2)) * 1e7);
      this.push({ from: { name: '구단 마케팅팀', role: 'board' }, subject: '스폰서 광고 촬영 요청', due: 3, ctx: { ledger: '스폰서 촬영' },
        body: `스폰서가 선수단 광고 촬영을 요청했습니다. 하루 일정이 통째로 빠집니다. 촬영비는 약 ${Player.money(pay / 1e8)} 원입니다.`,
        choices: [
          { label: '촬영한다', fx: { money: pay, board: 2, fans: 1 }, act: 'condAll', arg: -.5, reply: '촬영을 마쳤습니다. 선수들이 조금 지쳤습니다.' },
          { label: '시즌 일정상 미룬다', fx: { board: -1 }, reply: '스폰서가 아쉬워했습니다.' },
        ] });
    }
    // 4. 중요 경기 전 티저 트래시토크 (2일 전)
    Schedule.forTeam(t.id).filter(m => m.t1 && m.t2 && Fmt.daysBetween(today, m.t) === 2 && !Season.st()[m.id] && this.big(m)).forEach(m => {
      if (!Engine.once('talk:trash:' + m.id)) return;
      const o = Schedule.opponent(m, t.id);
      this.push({ from: { name: '구단 콘텐츠팀', role: 'board' }, subject: `${o.short}전 티저 촬영 — 트래시토크 허용할까요?`, ctx: { mid: m.id },
        body: `${o.name}전을 앞두고 티저 영상을 찍습니다. 선수들이 상대를 도발하는 멘트를 넣고 싶어 합니다.\n\n허용하면 분위기는 확실히 올라가지만, 지면 그대로 돌아옵니다.`,
        choices: [
          { label: '허용한다', act: 'trash', arg: m.id, fx: { fans: 3, moraleAll: 1, media: 1 }, reply: '티저가 화제가 됐습니다. 이제 이겨야 합니다.' },
          { label: '허용하지 않는다', reply: '무난한 티저로 갑니다.' },
        ] });
    });
    // 6. 후보 선수의 출전 요청 (후보가 있을 때 두 달에 한 번쯤)
    const lp = App.state.lp || {}, subs = t.players.filter(p => p.sub && p.role !== 'COACH' && !(lp[p.id] && Fmt.daysBetween(lp[p.id], today) <= 14));   // 최근 2주 안에 공식전에 뛴 후보(라커룸 교체 · 로테이션)는 출전 기회를 묻지 않는다
    if (subs.length && !S.promise && this.r(today + 'sub') < .02) {
      const p = subs[Math.floor(this.r(today + 'sb') * subs.length)];
      if (Engine.once('talk:sub:' + p.id + ':' + today.slice(0, 7))) this.push({ from: { name: p.name, role: 'player', photo: p.photo }, subject: `${p.name}, 출전 기회를 묻습니다`, due: 3, ctx: { pid: p.id, player: p.name },
        body: `감독님, 저도 준비는 되어 있습니다. 언제쯤 경기에 나갈 수 있을까요?`,
        choices: [
          { label: '2주 안에 기회를 주겠다고 약속한다', act: 'subPromise', arg: p.id, fx: { morale: 2 }, reply: '선수가 기대에 차 있습니다. 약속을 지키지 않으면 실망이 클 겁니다.' },
          { label: '연습에서 증명하라고 한다', fx: { morale: ((p.attributes || {}).hidden || {}).ambition >= 14 ? 1 : -1 }, reply: '선수가 고개를 끄덕였습니다.' },
          { label: '지금은 주전 체제를 바꿀 생각이 없다', fx: { morale: -2, squad: -1 }, reply: '선수가 실망한 기색입니다.' },
        ] });
    }
    // 약속 기한
    if (S.promise && today > S.promise.due) {
      const hit = Player.find(S.promise.pid);
      if (hit) { World.apply({ morale: -4, squad: -2 }, { pid: hit.p.id, player: hit.p.name, why: '출전 약속 어김' }); Inbox.push({ from: { name: hit.p.name, role: 'player', photo: hit.p.photo }, subject: `${hit.p.name}, 약속이 지켜지지 않았다며 실망했습니다`, body: '감독님이 기회를 주신다고 하셨는데… 솔직히 실망했습니다.', priority: 'normal' }); }
      S.promise = null;
    }
  },

  // 공식전 시리즈가 끝난 뒤 (Season.recordSeries)
  after(m, series) {
    const t = this.my(); if (!t || App.state.unemployed || (m.t1 !== t.id && m.t2 !== t.id)) return;
    const S = this.st(), sc = Season.seriesScore(series), o = Schedule.opponent(m, t.id), won = (sc[t.id] || 0) > (sc[o.id] || 0);
    // 트래시토크 결과
    if (S.trash[m.id]) {
      delete S.trash[m.id];
      if (won) { World.apply({ fans: 2, media: 1 }, {}); Market.post(`[이슈] 도발하고 이겼다… ${t.short}, ${o.short}전 티저 화제`, `경기 전 도발 티저를 공개했던 ${Sim.josa(t.name, '이', '가')} ${Sim.josa(o.name, '을', '를')} 꺾었습니다. 팬들은 "말한 대로 했다"며 열광하고 있습니다.`, null); }
      else { World.apply({ fans: -5, media: -3, moraleAll: -1 }, { why: '도발 티저 역풍' }); Market.post(`[이슈] 도발 티저의 역풍… ${t.short}, ${o.short}에 패배`, `경기 전 상대를 도발했던 ${Sim.josa(t.name, '이', '가')} ${o.name}에 졌습니다. 커뮤니티에는 조롱 섞인 반응이 쏟아지고 있습니다.`, null); }
    }
    // 후보 약속: 그 선수가 뛰었으면 지킨 것
    if (S.promise && series.games.some(x => x.result && x.result.stats && x.result.stats.some(s => s[0] === S.promise.pid))) { const hit = Player.find(S.promise.pid); if (hit) World.apply({ morale: 2, squad: 1 }, { pid: hit.p.id, player: hit.p.name, why: '출전 약속 지킴' }); S.promise = null; }
    // ---------- 경기 후 감독 한마디 (FM 팀 토크): 공식 매치마다, 이겼는지 · 졌는지에 따라 선택지가 다르다 ----------
    const ids = new Set(t.players.map(p => p.id)), pog = {}, rat = {};
    series.games.forEach(x => { const r = x.result; if (!r) return; if (r.mvp && ids.has(r.mvp)) pog[r.mvp] = (pog[r.mvp] || 0) + 1; (r.stats || []).forEach(([pid, , k, d, a]) => { if (ids.has(pid)) (rat[pid] ||= []).push(Season.rating(k, d, a, r.win === t.id, r.mvp === pid)); }); });
    const avg = pid => (rat[pid] || []).reduce((a, b) => a + b, 0) / ((rat[pid] || []).length || 1);
    const best = Object.keys(pog).sort((a, b) => pog[b] - pog[a] || avg(b) - avg(a))[0] || Object.keys(rat).sort((a, b) => avg(b) - avg(a))[0];
    const worst = Object.keys(rat).sort((a, b) => avg(a) - avg(b))[0];
    const fin = /^(grand )?finals?$/i.test(m.tab || ''); const nm = id => (Player.find(id) || { p: { name: '' } }).p.name, sw = (sc[t.id] || 0), sl = (sc[o.id] || 0), clean = won ? sl === 0 : sw === 0;
    if (Engine.once('talk:team:' + m.id)) this.push({ from: { name: '라커룸', role: 'coach' }, subject: `${o.short}전 ${won ? '승리' : '패배'} — 선수단에게 한마디`, priority: 'normal', due: 0, ctx: { best, worst, won, clean },
      body: `${o.name}전 ${sw}:${sl} ${won ? '승리' : '패배'}. 선수들이 라커룸에 모였습니다. 감독님의 한마디를 기다리고 있습니다.${best ? `\n\n이번 경기 가장 좋았던 선수: ${nm(best)}` : ''}`,
      choices: won ? [
        { label: '"잘했다. 오늘은 마음껏 즐겨라"', act: 'teamTalk', arg: 'enjoy', reply: '선수들이 환하게 웃습니다.' },
        (fin ? { label: '"우승은 오늘까지만 즐기자. 내일부터 다시 시작이다"', act: 'teamTalk', arg: 'focus', reply: '선수들이 고개를 끄덕입니다. 들뜬 분위기가 조금 가라앉았습니다.' } : { label: '"좋았지만 만족하지 마라. 다음 경기가 더 중요하다"', act: 'teamTalk', arg: 'focus', reply: '선수들이 고개를 끄덕입니다. 들뜬 분위기가 가라앉았습니다.' }),
        ...(best ? [{ label: `"${nm(best)}, 오늘 정말 잘했다"`, act: 'teamTalk', arg: 'praise', reply: `${nm(best)}의 표정이 밝아졌습니다.` }] : []),
        { label: '"이겼어도 실수가 많았다. 반성하자"', act: 'teamTalk', arg: 'harsh', reply: clean ? '완승이었던 만큼 몇몇은 서운한 눈치입니다.' : '선수들이 진지하게 받아들였습니다.' },
      ] : [
        { label: fin ? '"고개 들어라. 결승까지 온 것만으로도 자랑스럽다"' : '"괜찮다. 고개 들어라, 다음에 갚아 주자"', act: 'teamTalk', arg: 'lift', reply: '선수들이 조금 기운을 차렸습니다.' },
        { label: '"내 밴픽 탓이다. 너희는 잘 싸웠다"', act: 'teamTalk', arg: 'blameMe', reply: '선수들이 감독을 믿는 눈치입니다.' },
        { label: '"준비한 걸 하나도 못 보여 줬다. 실망스럽다"', act: 'teamTalk', arg: 'angry', reply: clean ? '완패라 선수들도 받아들입니다. 분위기는 무겁습니다.' : '접전이었는데 너무 몰아붙였다는 표정입니다.' },
        ...(worst ? [{ label: `"${nm(worst)}, 오늘은 많이 아쉬웠다"`, act: 'teamTalk', arg: 'single', reply: `${Sim.josa(nm(worst), '이', '가')} 고개를 숙입니다.` }] : []),
      ] });
    // 승리 기자회견: 중요한 경기 · 3연승 이상일 때, 일주일에 한 번까지
    const wstreak = Results.forTeam(t.id).slice(-3).length === 3 && Results.forTeam(t.id).slice(-3).every(x => Results.won(x, t.id));
    const wpress = won && (this.big(m) || wstreak) && !(S.wpress && Fmt.daysBetween(S.wpress, Clock.today()) < 7);
    if (wpress && Engine.once('talk:win:' + m.id)) { S.wpress = Clock.today(); this.push({ from: { name: '경기 후 기자회견', role: 'media' }, subject: `${o.short}전 승리 — 소감을 묻습니다`, ctx: {}, due: 0,
      body: `${o.name}${Sim.josa(o.name, '을', '를').slice(o.name.length)} ${sw}:${Sim.josa(sl, '으로', '로')} 꺾었습니다. ${wstreak ? '연승 행진에 기자들이 비결을 묻습니다.' : '중요한 경기를 잡자 기자들이 소감을 묻습니다.'}`,
      choices: [
        { label: '"선수들이 정말 잘해 줬습니다. 선수들 덕분입니다"', fx: { squad: 2, fans: 1 }, reply: '선수들이 기사를 보고 뿌듯해합니다.' },
        { label: '"준비한 대로 됐습니다. 이대로 우승까지 갑니다"', fx: { fans: 3, media: 1, board: 1 }, reply: '팬들이 들끓습니다. 기대가 커진 만큼 부담도 생겼습니다.' },
        { label: '"상대도 강했습니다. 운이 조금 따랐습니다"', fx: { media: 2 }, reply: '겸손한 소감이 좋게 받아들여졌습니다.' },
        { label: '"아직 보완할 점이 많습니다"', fx: { board: 2, squad: -1 }, reply: '이사회는 냉정한 평가를 반겼지만 선수들은 조금 김이 샜습니다.' },
      ] }); }
    // 패배 소감
    // 패배 기자회견: 중요한 경기이거나 연패가 시작될 때만, 일주일에 한 번까지 (매 패배마다 똑같은 질문이 오지 않게)
    const streak = Results.forTeam(t.id).slice(-2).every(x => !Results.won(x, t.id));
    const press = !won && (this.big(m) || streak) && !(S.press && Fmt.daysBetween(S.press, Clock.today()) < 7);
    if (press) S.press = Clock.today();
    if (press && Engine.once('talk:loss:' + m.id)) this.push({ from: { name: '경기 후 기자회견', role: 'media' }, subject: `${o.short}전 패배 — 소감을 묻습니다`, ctx: {}, due: 0,
      body: `${o.name}에 ${sc[t.id] || 0}:${Sim.josa(sc[o.id] || 0, '으로', '로')} 졌습니다. ${streak ? '연패에 빠지자 기자들이 원인을 묻습니다.' : '중요한 경기를 내주자 기자들이 원인을 묻습니다.'}`,
      choices: [
        { label: '"상대가 준비를 잘해왔습니다"', fx: { media: 2 }, reply: '깔끔한 인정에 여론이 나쁘지 않습니다.' },
        { label: '"밴픽이 전반적으로 아쉬웠습니다. 제 책임입니다"', fx: { squad: 2, board: -1 }, reply: '선수들이 감독이 책임을 졌다고 받아들였습니다.' },
        { label: '"선수들에게 미안하다고 전하고 싶습니다"', fx: { squad: 2, fans: 1, board: -1 }, reply: '팬들이 따뜻하게 반응했습니다.' },
        { label: '"팀 전체적으로 아쉬운 경기였습니다"', fx: { squad: -2, board: 1 }, reply: '이사회는 냉정한 평가를 반겼지만 선수단 분위기는 무거워졌습니다.' },
      ] });
  },
};
Engine.ACTS.predict = (m, tid) => { (Talk.st().predict ||= {})[Schedule.season()] = tid; };
// 경기가 이미 끝난 뒤에 답하면 티저는 없던 일 (끝난 경기에 도발 효과만 챙기지 못하게)
Engine.ACTS.trash = (m, mid) => { if (Season.st()[mid]) { m.choices[0].reply = '경기가 이미 끝나 티저는 내보내지 않았습니다.'; return; } Talk.st().trash[mid] = true; };
Engine.ACTS.subPromise = (m, pid) => { Talk.st().promise = { pid, due: Store.addDays(Clock.today(), 14) }; };
Engine.ACTS.condDelta = (m, v) => { const S = Cond.st(), hit = Player.find(m.ctx.pid); if (hit) S.f[m.ctx.pid] = Math.max(-Cond.amp(hit.p), Math.min(Cond.amp(hit.p), (S.f[m.ctx.pid] || 0) + v)); };
Engine.ACTS.condAll = (m, v) => { const S = Cond.st(); Roster.team().players.forEach(p => { S.f[p.id] = Math.max(-Cond.amp(p), Math.min(Cond.amp(p), (S.f[p.id] || 0) + v)); }); };
Engine.on(today => { if (App.state.teamId && !App.state.unemployed && Schedule.events && Results.list) Talk.daily(today); });
// 경기 후 감독 한마디: 선수단 사기 · 관계 (MVP · 부진 선수 개별)
Engine.ACTS.teamTalk = (m, arg) => {
  const c = m.ctx || {}, P = id => Player.find(id), all = (v, why) => { const t = Roster.team(); if (!t) return; const mo = World.morale(); t.players.forEach(p => { mo[p.id] = (mo[p.id] || 0) + v; }); };
  const one = (id, v, why) => { const h = P(id); if (!h) return; const mo = World.morale(); mo[id] = (mo[id] || 0) + v; if (typeof Rel !== 'undefined') Rel.add(id, v > 0 ? 3 : -3, why); };
  if (arg === 'enjoy') { all(2); World.apply({ squad: 1 }, {}); }
  else if (arg === 'focus') { all(1); World.apply({ board: 1 }, {}); }
  else if (arg === 'praise') { one(c.best, 3, '경기 후 칭찬'); all(1); }
  else if (arg === 'harsh') { all(c.clean ? -2 : -1); World.apply({ board: 1, squad: c.clean ? -2 : 0 }, {}); }
  else if (arg === 'lift') { all(1); }
  else if (arg === 'blameMe') { all(1); World.apply({ squad: 2, board: -1 }, {}); }
  else if (arg === 'angry') { all(c.clean ? -1 : -2); World.apply({ board: 1, squad: c.clean ? 0 : -2 }, {}); }
  else if (arg === 'single') { one(c.worst, -2, '경기 후 공개 지적'); World.apply({ board: 1 }, {}); }
};
