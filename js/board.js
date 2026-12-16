// 이사회: 매달 성적을 기대와 비교해 신뢰를 올리고 내린다. 감독 계약(App.state.mgrContract)도 여기서.
//  - 너무 못하면 시즌 중 경질 → 무직(App.state.unemployed). 지금 평판으로 이력서를 내 다른 팀을 구한다(커리어 > 다른 팀 보기)
//  - 계약 만료 때 아쉬웠으면 재계약 없음 → 무직
//  - 아주 잘하면 시즌 중에 조기 재계약 제안
// 트레이드: 우리 ↔ 다른 구단 선수 맞교환. 우리가 제안하거나, 다른 구단이 제안해 온다.
//  트레이드설: 우리가 내놓으려다 새어 나가면 그 선수와의 관계가 크게 떨어진다. 다른 구단이 탐낸다는 소문은 감독 탓이 아니라 관계는 그대로,
//  야망이 큰 선수만 마음이 조금 흔들린다. 어느 쪽이든 선수가 물어 오면 답할 수 있고, 면담(js/meet.js)으로 풀 수도 있다.
const Board = {
  // 구단 평판(별)별 기대 순위
  EXP: { 5: 2, 4: 4, 3: 6, 2: 8, 1: 9 },
  contract() {
    const m = App.state.manager || {}, t = Roster.team();
    if (!App.state.mgrContract && t) { const from = (m.createdAt || Clock.START).slice(0, 10); App.state.mgrContract = { team: t.id, from, to: `${Clock.year(from) + 2}-11-30`, met: from < Store.addDays(Clock.today(), -7) }; }
    return App.state.mgrContract;
  },
  // ---------- 감독 계약 (이사회 미팅) ----------
  //   부임하면 이사회와 첫 미팅: 내 평판이 구단 평판보다 높을수록 긴 계약(3년), 비슷하면 2년, 낮으면 1년(결과를 보고 결정).
  //   시즌 목표 · 선수 연봉 예산 · 영입(바이아웃) 예산을 제시하고, 감독은 그대로 받거나 기간 · 예산을 더 요구할 수 있다 (실패하면 신뢰가 깎인다)
  gap(t) { const m = App.state.manager || {}, need = [0, 8, 20, 35, 52, 68][t.rep || 2]; return (Manager.regionRep(m)[t.league] || 0) - need; },
  terms(t) {
    const d = this.gap(t), years = d >= 12 ? 3 : d >= 0 ? 2 : 1, rep = t.rep || 2;
    const goal = { rank: this.EXP[rep] || 6, text: rep >= 5 ? '리그 우승 · 월즈 진출' : rep >= 4 ? '국제대회 진출' : rep >= 3 ? '플레이오프 진출' : rep >= 2 ? '중위권 도약' : '꼴찌 탈출' };
    const transfer = Math.max(2, Math.round((typeof Fin !== 'undefined' ? Math.max(0, Fin.bal(t)) * .3 : 10) + (t.fin || 2) * 2));
    return { years, goal, wage: Club.budget(t), transfer, d };
  },
  meet() {
    const t = Roster.team(); if (!t || App.state.unemployed) return;
    const c = this.contract(), T = this.terms(t), today = Clock.today();
    c.offer = T;
    Inbox.push({ from: { name: `${t.short} 이사회`, role: 'board' }, subject: `${t.short} 이사회 첫 미팅 — 감독 계약 조건`, priority: 'urgent', stop: true, ctx: {},
      body: `${t.name} 감독 부임을 환영합니다. 이사회가 생각하는 조건입니다.\n\n계약 기간: ${T.years}년${T.years === 1 ? ' (첫 시즌 결과를 보고 다음을 결정합니다)' : ''}\n시즌 목표: ${T.goal.text} (리그 ${T.goal.rank}위 안)\n선수 연봉 예산: ${Player.money(T.wage)} 원\n영입 예산(바이아웃 · 이적): ${Player.money(T.transfer)} 원\n\n${T.d >= 12 ? '감독님의 경력이라면 길게 함께하고 싶습니다.' : T.d >= 0 ? '감독님께 충분한 시간을 드리겠습니다.' : '솔직히 말씀드리면 아직 검증이 필요합니다. 첫 시즌이 중요합니다.'}`,
      choices: [{ label: '이 조건으로 서명한다', act: 'mgrSign', reply: '계약서에 서명했습니다.' },
        { label: '계약 기간을 1년 더 요구한다', act: 'mgrSign', arg: 'years', reply: '이사회에 계약 기간 연장을 요청했습니다.' },
        { label: '영입 예산을 더 요구한다', act: 'mgrSign', arg: 'budget', reply: '이사회에 영입 예산 증액을 요청했습니다.' }] });
    c.met = today;
  },
  // 영입 예산: 시즌마다 (스토브리그 시작에 새로) — 바이아웃 지급이 넘으면 이사회 신뢰가 있어야 승인
  transferLeft() { const c = this.contract(); if (!c || !c.budget) return Infinity; return c.budget.transfer - (c.spent || 0); },
  played(t) { const Y = String(Schedule.season()); return Results.list.filter(m => m.cur && String(m.e).startsWith(Y) && (m.t1 === t.id || m.t2 === t.id)).length; },
  monthly(today) {
    const t = Roster.team(); if (!t || App.state.unemployed) return;
    const board = { name: '이사회', role: 'board' }, c = this.contract();
    if (c && !c.met) this.meet();
    // 재계약: 만료 60일 전부터. 신뢰가 높으면 이사회가 먼저 제안, 애매하면 시즌을 보고 결정, 낮으면 재계약 없음. 그동안 다른 팀 제안이 올 수 있다
    if (c && c.to) {
      const left = Fmt.daysBetween(today, c.to), r = World.rel().board;
      if (left <= 60 && left > 0 && !c.renewed && !c.leaving) {
        // 재계약 회의: 만료 30일 전 필수, 결렬되면 5일 전에 한 번 더 (시즌 목표 · 영입 예산 · 기간을 함께 정한다)
        const yrs = r >= 85 ? 3 : r >= 65 ? 2 : 1, broke = (c.renewBroke || {})[c.to] || 0;
        if (left <= 30 && !BoardMeet.pending() && Engine.once('mgrRenew30:' + c.to)) Board.meetRenew(yrs);
        else if (left <= 5 && broke === 1 && !BoardMeet.pending() && Engine.once('mgrRenew5:' + c.to)) Board.meetRenew(yrs, true);
        if (left <= 45 && !c.renewed) this.offersIn(today);
      }
      if (today >= c.to && Engine.once('mgrEnd:' + c.to)) {
        if (c.renewed) { /* 이미 재계약 */ }
        else if (c.leaving || r < 50) { this.fire(today, c.leaving ? `감독님 계약이 ${Fmt.dayLabel(c.to)}에 끝났습니다. 재계약 대신 새 도전을 택하셨습니다.` : `계약이 ${Fmt.dayLabel(c.to)}에 끝났습니다. 이사회는 재계약하지 않기로 했습니다.`, true); return; }
        else { App.state.mgrContract = { team: t.id, from: today, to: Store.addDays(c.to, 365), met: today, budget: c.budget }; Inbox.push({ from: board, subject: '감독 1년 재계약', body: `이사회가 감독님과 1년 재계약을 결정했습니다. 다음 시즌 결과가 중요합니다. 새 계약은 ${Fmt.dayLabel(App.state.mgrContract.to)}까지입니다.` }); }
      }
    }
    // 스토브리그 시작: 영입 예산 새로
    if (c && c.budget && Schedule.events.some(e => e.kind === 'stove' && e.start === today)) { c.spent = 0; c.budget.transfer = Math.max(0, this.terms(t).transfer * (c.budgetMul || 1) - (c.budget.wageAdd || 0)); }
    if (today.slice(8) !== '01') return;
    const n = this.played(t); if (n < 4) return;
    const cur = Results.current(t.league), rows = Results.officialTable(t.league, cur.ids), rank = rows.findIndex(x => x.t.id === t.id) + 1 || rows.length;
    const exp = (c && c.goal && c.goal.rank) || this.EXP[t.rep || 2] || 6,   // 이사회와 정한 이번 시즌 목표 (없으면 구단 위상 기준)
      d = Math.max(-8, Math.min(6, (exp - rank) * 2));
    const won = Object.entries(App.state.champs || {}).filter(([id, w]) => w === t.id && !(App.state.boardSeen || {})[id]);
    won.forEach(([id]) => { (App.state.boardSeen ||= {})[id] = 1; });
    World.apply({ board: d + won.length * 10 }, {});
    const r = World.rel().board;
    if (r <= 12 && n >= 6) { this.fire(today, `${cur.name} ${rank}위. 구단이 기대한 성적(${exp}위 안)과 너무 멉니다. 이사회는 오늘부로 감독님과의 계약을 해지하기로 했습니다.`); return; }
    if (r <= 25 && Engine.once('boardWarn:' + today.slice(0, 7))) Inbox.push({ from: board, subject: '이사회 경고', priority: 'urgent', body: `지금 성적(${rank}위)으로는 이사회의 인내심이 오래가지 않습니다. 반등이 필요합니다.` });
    if (r >= 85 && Engine.once('earlyExt:' + Schedule.season())) Inbox.push({ from: board, subject: '조기 재계약 제안', priority: 'todo',
      body: `이사회가 감독님의 성과에 매우 만족하고 있습니다. 계약 기간이 남아 있지만, 지금 2년 연장 계약을 맺고 싶어 합니다.`,
      choices: [{ label: '연장 계약에 서명한다', act: 'mgrExtend', fx: { board: 3 }, reply: '연장 계약을 맺었습니다.' }, { label: '시즌이 끝나고 이야기하자고 한다', fx: { board: -2 }, reply: '이사회가 조금 아쉬워합니다.' }] });
  },
  // 계약 만료가 다가오면 감독 자리가 빈 · 찾는 팀이 먼저 면접을 제안해 온다 (평판이 맞는 팀만, 며칠에 한 번)
  offersIn(today) {
    const A = Career.apps(), m = App.state.manager; if (!m) return;
    App.db.teams.filter(t => t.id !== App.state.teamId && Manager.canApply(Manager.jobStatus(t, today)) && ['hi', 'mid'].includes(Manager.chance(m, t)[1]) && !A[t.id]).forEach(t => {
      if (G.rand((App.state.seed || '') + t.id + today, 'mgrOffer') > .04) return;
      A[t.id] = { status: '면접 제안', date: today, offer: true };
      Inbox.push({ from: { name: `${t.short} 사무국`, role: 'board' }, subject: `${t.name}, 감독직 면접 제안`, priority: 'todo', ctx: { tid: t.id },
        body: `감독님 계약이 곧 끝난다는 소식을 들었습니다. ${t.name}의 다음 시즌을 맡아 주실 수 있을지 이야기를 나누고 싶습니다.`,
        choices: [{ label: '면접에 응한다', act: 'interview', reply: '면접 일정을 확정했습니다.' }, { label: '정중히 사양한다', act: 'declineJob', reply: '면접을 사양한다고 회신했습니다.' }] });
    });
  },
  fire(today, why, expired) {
    const t = Roster.team();
    App.state.unemployed = { since: today, from: t.id };
    if (App.state.manager) { const r0 = App.state.manager.reputation || 50; App.state.manager.reputation = Math.max(0, r0 - 5); World.repLog(`${t.short} 감독 ${expired ? '계약 만료' : '해임'}`, App.state.manager.reputation - r0); }
    App.state.draft = null; App.state.locker = null;
    (App.state.scrims || []).forEach(s => { if (!s.result && s.status !== 'declined') s.status = 'cancelled'; });
    Inbox.list().forEach(x => { if (x.choices && x.answered == null && !x.expired && !x.choices.some(c => ['interview', 'takeJob', 'declineJob'].includes(c.act))) { x.expired = true; x.done = true; } });
    Inbox.push({ from: { name: '이사회', role: 'board' }, subject: expired ? `${t.short} 감독 계약 만료` : `${t.short} 감독직 해임`, priority: 'urgent', stop: true, link: 'career-other-teams', body: `${why}\n\n이제 무직입니다. 커리어 › 다른 팀 보기에서 지금 평판으로 이력서를 낼 수 있습니다.` });
    Market.post(`[오피셜] ${t.short}, ${(App.state.manager || {}).name || ''} 감독과 결별`, expired ? `${Sim.josa(t.name, '이', '가')} 계약이 끝난 감독과 작별했습니다.` : `${Sim.josa(t.name, '이', '가')} 성적 부진을 이유로 감독과 계약을 해지했습니다.`, null);
  },
};
Engine.ACTS.mgrExtend = () => { const c = Board.contract(); c.to = Store.addDays(c.to, 730); c.renewed = true; };
// 첫 미팅 서명: 그대로 · 기간 1년 더 · 영입 예산 더 (요구는 평판 차이에 따라 될 수도 안 될 수도)
Engine.ACTS.mgrSign = (m, ask) => {
  const c = Board.contract(), T = c.offer || Board.terms(Roster.team()), r = G.rand((App.state.seed || '') + c.team + Clock.today(), 'mgrAsk');
  let years = T.years, transfer = T.transfer, goal = T.goal, note = '';
  if (ask === 'years') { if (r < Math.max(.1, Math.min(.8, .35 + T.d / 40))) { years++; note = `이사회가 ${years}년 계약을 받아들였습니다.`; } else { World.apply({ board: -3 }, {}); note = `이사회가 기간 연장은 어렵다고 했습니다. ${years}년 계약으로 서명합니다.`; } }
  if (ask === 'budget') { if (r < .5) { transfer = Math.round(transfer * 1.3); goal = { ...goal, rank: Math.max(1, goal.rank - 1) }; c.budgetMul = 1.3; note = `영입 예산을 ${Player.money(transfer)} 원으로 늘리는 대신, 목표를 리그 ${goal.rank}위 안으로 올렸습니다.`; } else { World.apply({ board: -2 }, {}); note = '이사회가 예산 증액은 어렵다고 했습니다. 제시한 예산으로 시작합니다.'; } }
  const from = Clock.today(), Y = Clock.year(from) + (from.slice(5) >= '11-01' ? 0 : -1) + years;
  Object.assign(c, { from, to: `${Y}-11-30`, years, goal, budget: { wage: T.wage, transfer }, spent: 0, signed: from });
  if (note) m.choices.find(x => x.arg === ask).reply = note;
};
Engine.ACTS.mgrRenew = (m, yrs) => { const c = Board.contract(); c.to = `${+c.to.slice(0, 4) + (yrs || 2)}-11-30`; c.renewed = true; Market.post(`[오피셜] ${Roster.team().short}, ${(App.state.manager || {}).name || ''} 감독과 재계약`, `${Sim.josa(Roster.team().name, '이', '가')} 감독과 ${yrs || 2}년 재계약했습니다.`, null); };
Engine.ACTS.mgrLeave = () => { const c = Board.contract(); c.leaving = true; };
// 무직이면: 우리 경기 없음(그 팀 경기는 AI가 치른다), 새 팀에 부임하면 풀린다
(() => {
  const today = Season.today.bind(Season); Season.today = () => App.state.unemployed ? null : today();
  const sw = Engine.switchTeam.bind(Engine); Engine.switchTeam = t => {
    const un = App.state.unemployed; App.state.unemployed = null; sw(t);
    // 무직이었으면 옛 구단 재임 기간은 해임일까지. 상단 배지·포털도 새 팀으로
    if (un) { const j = (App.state.jobs || []).at(-1); if (j && j.team === un.from) j.until = un.since; }
    if (typeof Portal !== 'undefined') Portal.setTeam(Roster.team()); App.state.mgrContract = { team: t.id, from: Clock.today(), to: `${Clock.year(Clock.today()) + 2}-11-30`, met: false }; Board.meet(); };   // 새 팀: 이사회 첫 미팅
})();
Engine.on(today => { if (App.state.teamId && Results.list) Board.monthly(today); });

const Trade = {
  // 한 선수는 한 시즌에 한 번만 트레이드 (0.6.0 · 디스코드 제보: 트레이드를 이어 붙여 선수 급을 계속 올리던 문제 — 나뭇가지로 집 바꾸기)
  season() { return String(Schedule.season ? Schedule.season() : Clock.year()); },
  recent(id) { return (App.state.traded || {})[id] === this.season(); },
  blocked(p) { return this.recent(p.id) ? '이번 시즌에 이미 트레이드된 선수' : (App.state.preAI || {})[p.id] ? '다른 팀과 사전 계약한 선수' : ''; },
  val(p, t) { return Transfer.price(p, t).v; },
  // 바꾼 뒤에도 그 팀이 다섯 포지션을 다 채우는지
  roleOk(t, out, inn) { const ps = t.players.filter(x => x !== out).concat([inn]); return G.ROLES.every(r => ps.some(x => x.role === r)); },
  swap(a, b) {
    const A = Player.find(a.id).t, B = Player.find(b.id).t, M = Contract.st(), my = Roster.team();
    [a, b].forEach(x => { if (Player.find(x.id).t === my && typeof Meet !== 'undefined') Meet.traded(x.id); });   // '사실무근'이라 해 놓고 보내면
    Contract.moveTo(a.id, B.id); Contract.moveTo(b.id, A.id); void M; Squad.apply();
    const T = (App.state.traded ||= {}); T[a.id] = T[b.id] = this.season();
    Market.post(`[오피셜] ${A.short}·${B.short} 트레이드 — ${a.name} ↔ ${b.name}`, `${A.name}의 ${Sim.josa(a.name, '과', '와')} ${B.name}의 ${Sim.josa(b.name, '이', '가')} 맞교환됐습니다.`, a.id);
  },
  rumor(p, other, ours = true) {
    const mor = World.morale(), amb = ((p.attributes || {}).hidden || {}).ambition || 11;
    if (ours) { Rel.add(p.id, -12, `트레이드설 (${other.short})`); mor[p.id] = (mor[p.id] || 0) - 2; }
    else if (amb >= 14) mor[p.id] = (mor[p.id] || 0) - 1;                  // 다른 구단의 관심: 야망이 큰 선수는 마음이 흔들린다
    Market.post(`[이적설] ${p.name}, ${Sim.josa(other.short, '과', '와')} 트레이드 카드로?`, `${Sim.josa(Roster.team().name, '이', '가')} ${Sim.josa(p.name, '을', '를')} 트레이드 카드로 쓰려 한다는 이야기가 돌고 있습니다. 선수 본인은 당황스럽다는 반응입니다.`, p.id);
    Inbox.push({ from: { name: p.name, role: 'player', photo: p.photo }, subject: `${p.name}, 트레이드설에 대해 묻습니다`, priority: 'todo', ctx: { pid: p.id, player: p.name, ours },
      body: ours ? '감독님, 제가 트레이드 카드라는 기사가 사실인가요? 솔직히 충격입니다.' : `감독님, ${Sim.josa(other.short, '이', '가')} 저를 원한다는 기사를 봤어요. 구단은 어떻게 생각하시는지 궁금합니다.`,
      choices: [
        { label: '팔 생각 없다고 안심시킨다', act: 'rumorTalk', arg: 'deny', reply: '선수에게 트레이드할 생각이 없다고 말했습니다.' },
        { label: '팀 사정을 솔직하게 설명한다', act: 'rumorTalk', arg: 'honest', reply: '선수에게 구단 사정을 있는 그대로 설명했습니다.' },
        { label: '지금은 말할 수 없다고 한다', act: 'rumorTalk', arg: 'mum', reply: '지금은 말해 줄 수 없다고 했습니다.' },
      ] });
  },
  // 우리 → 다른 구단
  propose(theirId) {
    if (App.state.unemployed) { UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다. 커리어 › 다른 팀 보기에서 새 팀을 구하세요.', 3500); return; }
    const hit = Player.find(theirId); if (!hit) return;
    const { p, t } = hit, my = Roster.team();
    // 1군 · 2군(CL) 선수만 트레이드 — 예전에는 1군 명단만 보고 2군 선수까지 '코치는 트레이드할 수 없습니다'로 막았다 (디스코드 제보)
    const why = p.role === 'COACH' || (t.staff || []).includes(p) ? '코치는 트레이드할 수 없습니다. 계약이 끝나 FA가 되면 영입할 수 있습니다.'
      : t.id === 'free' ? `${p.name}은(는) FA라 트레이드가 아니라 영입 제안으로 데려올 수 있습니다.`
      : t === my ? '우리 팀 선수입니다.'
      : !(t.players.includes(p) || (t.cl || []).includes(p)) ? `${p.name}은(는) 아카데미 선수라 트레이드할 수 없습니다.` : '';
    if (why) { UI.toast(why, 3500); return; }
    if (this.blocked(p)) { UI.toast(`${p.name}: ${this.blocked(p)}라 트레이드할 수 없습니다.`, 3500); return; }
    const mine = my.players.filter(x => x.role !== 'COACH' && !this.blocked(x));
    if (!mine.length) { UI.toast('트레이드로 보낼 수 있는 선수가 없습니다 (이번 시즌 이미 트레이드된 선수 · 사전 계약한 선수 제외).', 3500); return; }
    UI.modal({ title: `${p.name} 트레이드 제안`, body: `<p>${UI.esc(t.name)}에 우리 선수 한 명과 ${UI.esc(p.name)}의 맞교환을 제안합니다.</p>${Market.stove(Clock.today()) ? '' : '<p class="cr-dim">시즌 중입니다. 상대 구단은 시즌 도중 전력이 흔들리는 트레이드를 꺼려, 훨씬 좋은 조건이어야 받아들입니다. 이적은 대부분 스토브리그에 이뤄집니다.</p>'}<label class="rg-row"><span>보낼 선수</span><select class="ch-sort tr-out">${mine.map(x => `<option value="${x.id}">${UI.esc(x.name)} · ${G.ROLE_KO[x.role]} · OVR ${x.ovr || '-'}</option>`).join('')}</select></label><p class="cr-dim">거절당하면 트레이드설이 퍼질 수 있습니다.</p>`,
      actions: [{ label: '취소' }, { label: '제안한다', primary: true, onClick: back => {
        const out = Player.find(back.querySelector('.tr-out').value).p;
        const theirV = this.val(p, t), ourV = Contract.value(out, t) * (out.sub ? .8 : 1.1), locked = Transfer.price(p, t).locked;
        const ss = !Market.stove(Clock.today());   // 시즌 중: 상대 구단은 전력이 흔들리는 트레이드를 꺼린다 (훨씬 좋은 조건이어야)
        if (!locked && ourV >= theirV * (ss ? 1.3 : .95) && this.roleOk(t, p, out) && this.roleOk(my, out, p)) { this.swap(out, p); UI.toast(`${Sim.josa(t.short, '이', '가')} 트레이드를 받아들였습니다`, 3500); Router.go(Router.current()); }
        else { UI.toast(`${Sim.josa(t.short, '이', '가')} 거절했습니다${locked ? ' (핵심 선수라 팔 생각이 없다고 합니다)' : ss ? ' (시즌 중이라 훨씬 좋은 조건이 아니면 응하지 않습니다)' : ''}`, 3500); if (G.rand(out.id + Clock.today(), 'leak') < .35) this.rumor(out, t, true); }
      } }] });
  },
  // 다른 구단 → 우리
  daily(today) {
    const my = Roster.team(); if (!my || App.state.unemployed || G.rand((App.state.seed || '') + today, 'trd') > (Market.stove(today) ? .03 : .0015)) return;   // 시즌 중 트레이드 제안은 드물게
    const ai = App.db.teams.filter(t => t.id !== my.id && t.league === my.league);
    const t = ai[Math.floor(G.rand(today, 'trt') * ai.length)]; if (!t) return;
    // 그 팀이 약한 포지션의 우리 선수를 노린다
    const weak = G.ROLES.map(r => [r, Math.max(0, ...t.players.filter(x => x.role === r).map(x => x.ovr || 0))]).sort((a, b) => a[1] - b[1])[0][0];
    const want = my.players.filter(x => x.role === weak && x.role !== 'COACH' && !this.blocked(x)).sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0]; if (!want) return;
    // 맞교환 상대: 받는 선수보다 비싸거나 핵심 선수는 내주지 않는다. 가치가 가장 비슷한 선수를 낸다
    //   하한: 가치 55% 이상 · OVR 8 이내. 가치 80% 이상 · OVR 5 이내면 1:1, 그보다 모자라면 모자란 만큼 이적료를 얹는다. 그것도 안 되면 제안하지 않는다
    //   (예전에는 하한이 없어 그 팀에 비슷한 선수가 없으면 OVR 60~70대 선수와 우리 핵심 선수의 1:1을 제안했다 — 베타 피드백)
    const V = Contract.value(want, t), give = t.players.filter(x => x.role !== 'COACH' && x !== want && !this.blocked(x) && this.roleOk(t, x, want) && this.roleOk(my, want, x) && this.val(x, t) <= V * 1.1 && !Transfer.price(x, t).locked
        && this.val(x, t) >= V * .55 && Math.abs((x.ovr || 0) - (want.ovr || 0)) <= 8)
      .map(x => [x, Math.abs(this.val(x, t) - V)]).sort((a, b) => a[1] - b[1])[0];
    if (!give || !Engine.once('trade:' + t.id + ':' + want.id + ':' + today.slice(0, 7))) return;
    const x = give[0], even = this.val(x, t) >= V * .8 && Math.abs((x.ovr || 0) - (want.ovr || 0)) <= 5;
    const fee = even ? 0 : Math.max(.5, Math.round((V - this.val(x, t)) * 10) / 10);   // 억 원
    Inbox.push({ from: { name: `${t.short} 단장`, role: 'board' }, subject: `${t.short} 트레이드 제안: ${x.name}${fee ? ` + ${Player.money(fee)} 원` : ''} ↔ ${want.name}`, priority: 'todo', ctx: { a: want.id, b: x.id, fee },
      body: `${t.name}입니다. 우리 ${G.ROLE_KO[x.role]} ${x.name}(OVR ${x.ovr || '-'})${fee ? `에 이적료 ${Player.money(fee)} 원을 더해` : Sim.josa(x.name, '과', '와').slice(x.name.length)} 귀 구단 ${G.ROLE_KO[want.role]} ${want.name}(OVR ${want.ovr || '-'})${fee ? Sim.josa(want.name, '을', '를').slice(want.name.length) + ' 영입하고 싶습니다' : '의 맞교환을 제안합니다'}.`,
      choices: [{ label: '받아들인다', act: 'tradeYes', reply: '트레이드가 성사됐습니다.' }, { label: '거절한다', act: 'tradeNo', reply: '제안을 거절했습니다.' }] });
    if (G.rand(today + want.id, 'leak') < .4) this.rumor(want, t, false);   // 상대가 탐낸 것: 감독 탓이 아니다
  },
};
// 제안을 받은 뒤 상황이 바뀌었으면(선수가 이미 팀을 옮겼거나 포지션이 비게 되면) 무산
Engine.ACTS.tradeYes = m => {
  const a = Player.find(m.ctx.a), b = Player.find(m.ctx.b), my = Roster.team();
  const ok = a && b && a.p.role !== 'COACH' && b.p.role !== 'COACH' && !Trade.blocked(a.p) && !Trade.blocked(b.p) && a.t === my && b.t !== my && b.t.id !== 'free' && Trade.roleOk(my, a.p, b.p) && Trade.roleOk(b.t, b.p, a.p);
  if (ok) { Trade.swap(a.p, b.p); if (m.ctx.fee) World.ledger().push({ date: Clock.today(), label: `${a.p.name} 트레이드 이적료`, amount: Math.round(m.ctx.fee * 1e8) }); }
  else m.choices[0].reply = '그사이 상황이 바뀌어 트레이드는 무산됐습니다.';
};
Engine.ACTS.tradeNo = () => {};
// 트레이드설에 대한 답 (선수 메시지)
Engine.ACTS.rumorTalk = (m, arg) => {
  const pid = m.ctx.pid, hit = Player.find(pid); if (!hit) return;
  const p = hit.p, loy = Persona.hid(p, 'loyalty'), ours = m.ctx.ours !== false;
  if (typeof Meet !== 'undefined') Meet.clear(pid);
  if (arg === 'deny') { Rel.add(pid, ours ? 9 : 4, '트레이드설: 안심시킴'); if (typeof Meet !== 'undefined') Meet.st().denied[pid] = Clock.today(); }
  else if (arg === 'honest') Rel.add(pid, ours ? (loy >= 14 ? 6 : loy >= 10 ? 2 : -3) : (loy >= 10 ? 2 : -2), '트레이드설: 솔직하게 설명');
  else Rel.add(pid, ours ? -3 : -1, '트레이드설: 답을 피함');
};
Engine.on(today => { if (App.state.teamId && App.db.free) Trade.daily(today); });

// 새 커리어: 부임하자마자 이사회 첫 미팅
(() => { const gs = Game.start.bind(Game); Game.start = (...a) => { const r = gs(...a); try { App.state.mgrContract = null; Board.contract().met = false; Board.meet(); } catch (e) { console.warn('[board]', e); } return r; }; })();
// 바이아웃 지급은 영입 예산에서: 넘으면 이사회 신뢰 60 이상이어야 승인 (승인되면 신뢰 -2)
(() => {
  const ok = fee => { const left = Board.transferLeft(); if (fee <= left) return true; if (World.rel().board >= 60) { World.apply({ board: -2 }, {}); UI.toast(`영입 예산(남은 ${Player.money(Math.max(0, left))} 원)을 넘지만 이사회가 승인했습니다`, 3500); return true; } UI.toast(`이사회가 승인하지 않았습니다. 이번 시즌 남은 영입 예산은 ${Player.money(Math.max(0, left))} 원입니다.`, 4000); return false; };
  const fin0 = Neg.finish;
  Neg.finish = function (p, t, S, mode) { if (mode === 'transfer') { const b = Transfer.open$(p.id); if (b && !ok(b.fee)) return false; } return fin0.call(this, p, t, S, mode); };
  const comp0 = Transfer.complete.bind(Transfer);
  Transfer.complete = pid => { const b = Transfer.open$(pid), c = Board.contract(); if (b && c) c.spent = (c.spent || 0) + b.fee; return comp0(pid); };
})();
