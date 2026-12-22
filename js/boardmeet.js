// 이사회 회의실 (FM 방식): 감독 계약 조건을 메시지 대신 회의 화면에서 안건별로 주고받는다.
//   첫 미팅: 시즌 목표 → 총예산(연봉 ↔ 영입은 감독이 막대로 나눈다) → 계약 기간 → 서명
//   재계약: 이사회가 성과를 평가하고 재계약 기간 제안 → 서명 / 거절(다른 팀 제안을 기다림)
//   요구가 받아들여질지는 평판 차이(Board.gap)와 운. 무리한 요구가 거절되면 이사회 분위기(신뢰)가 깎인다.
const BoardMeet = {
  st() { return App.state.boardMeet; },
  pending() { const D = this.st(); return !!(D && !D.done && D.team === App.state.teamId && !App.state.unemployed); },
  r(k) { const D = this.st(); return G.rand((App.state.seed || '') + D.team + D.kind + k, 'bm'); },
  money(v) { return Fin.money(Math.round(v * 10) / 10); },
  rankText(n) { return n <= 1 ? '리그 우승' : n <= 2 ? '결승 진출' : n <= 4 ? '상위권 성적' : n <= 6 ? '플레이오프 진출' : n <= 8 ? '중위권 도약' : '꼴찌 탈출'; },

  // ---------- 회의 시작 ----------
  open(kind, extra = {}) {
    const t = Roster.team(); if (!t) return;
    const T = Board.terms(t), c = Board.contract();
    c.offer = T;
    if (kind === 'first') { const f = (c.from || Clock.START); extra.legacy = f < Store.addDays(Clock.today(), -7); }   // 이미 진행 중인 커리어(예전 세이브)는 '부임' 대신 정기 회의로
    const deal = kind === 'renew' ? { years: extra.yrs || 2, rank: T.goal.rank, goalText: T.goal.text, transfer: T.transfer, budgetMul: 1 } : kind === 'season' ? { rank: T.goal.rank, goalText: T.goal.text } : { years: T.years, rank: T.goal.rank, goalText: T.goal.text, wageMul: 1, transfer: T.transfer, budgetMul: 1 };
    App.state.boardMeet = { kind, team: t.id, date: Clock.today(), step: 0, log: [], deal, mood: 0, done: false, agreed: {}, ...extra };
    const D = this.st();
    D.agenda = kind === 'renew' ? ['goal', 'transfer', 'renew', 'sign'] : kind === 'season' ? ['goal', 'sign'] : ['goal', 'budget', 'years', 'sign'];
    D.log.push({ who: 'b', text: this.hello(t, T, kind, extra) });
    this.say();
  },
  hello(t, T, kind, x) {
    const name = UI.esc((App.state.manager || {}).name || '');
    if (kind === 'season') return `${name} 감독님, 새 시즌을 앞두고 모셨습니다. 감독 계약과는 별개로, 시즌마다 이사회와 이번 시즌 목표를 새로 정합니다.`;
    if (kind === 'renew') return `${name} 감독님, 와 주셔서 감사합니다. 감독님 계약이 ${Fmt.dayLabel(Board.contract().to)}에 끝나는데, ${x && x.retry ? '지난번에는 합의하지 못했지만, 계약 만료가 코앞이라 다시 자리를 마련했습니다.' : '오늘은 다음 시즌 목표와 영입 예산, 그리고 재계약 기간을 함께 이야기하고 싶습니다.'}`;
    if (x && x.legacy) return `${name} 감독님, 바쁘신 중에 와 주셔서 감사합니다. 구단 운영 체계를 새로 정비하면서 감독님 계약 조건 — 시즌 목표 · 예산 · 계약 기간 — 을 다시 정리하려고 합니다.`;
    return `${name} 감독님, ${t.name}에 오신 것을 환영합니다. ${T.d >= 12 ? '감독님 같은 분을 모시게 되어 이사진 모두 기대가 큽니다.' : T.d >= 0 ? '이사회는 감독님께 충분한 시간을 드릴 생각입니다.' : '솔직히 말씀드리면, 이사진 사이에서는 아직 검증이 필요하다는 의견도 있습니다.'} 계약 조건을 하나씩 정리해 보죠.`;
  },

  // ---------- 안건 ----------
  //   say(): 지금 안건의 이사회 발언을 기록에 남긴다. opts(): 감독이 고를 수 있는 답
  item() { const D = this.st(); return D.agenda[D.step]; },
  say() {
    const D = this.st(), d = D.deal, t = Roster.team(), k = this.item();
    const pay = Club.payroll(t);
    const L = {
      goal: `먼저 시즌 목표입니다. ${D.kind === 'renew' ? '다음' : '이번'} 시즌 이사회의 기대는 <b>${d.goalText}</b>, 리그 <b>${d.rank}위 안</b>입니다.`,
      budget: `이번 시즌 예산은 모두 합쳐 <b>${D.kind === 'first' ? this.money(this.budgets(t).total) : ''}</b>입니다. 선수 연봉과 영입(바이아웃 · 이적료)에 어떻게 나눠 쓸지는 감독님이 정해 주십시오. 지금 선수단 연봉은 ${this.money(pay)}입니다.`,
      transfer: `영입 예산은 <b>${this.money(d.transfer)}</b>입니다. 바이아웃과 이적료가 여기서 나가고, 스토브리그마다 새로 정합니다.`,
      years: d.years === 1 ? `계약 기간은 <b>1년</b>입니다. 첫 시즌 결과를 보고 다음을 이야기하죠.` : `계약 기간은 <b>${d.years}년</b>을 제안합니다.`,
      renew: `<b>${d.years}년</b> 재계약을 제안합니다. 시즌 목표와 영입 예산은 방금 정한 대로입니다.`,
      sign: D.kind === 'season' ? '이번 시즌 목표로 이사회 기록에 남기겠습니다. 확인해 주십시오.' : D.kind === 'renew' ? '그럼 재계약서를 준비하겠습니다.' : '정리한 조건으로 계약서를 준비했습니다. 확인하시고 서명해 주십시오.',
    };
    if (L[k]) D.log.push({ who: 'b', text: L[k] });
  },
  opts() {
    const D = this.st(), d = D.deal, t = Roster.team(), T = Board.contract().offer || Board.terms(t), k = this.item(), B = this.budgets(t);
    const chance = (base, lo = .1, hi = .8) => Math.max(lo, Math.min(hi, base));
    const O = {
      goal: [
        { label: '그 목표에 맞추겠습니다', fn: () => ({ reply: '좋습니다. 그 정도면 이사진도 만족할 겁니다.' }) },
        d.rank > 1 && { label: `더 높게 잡겠습니다 — 리그 ${d.rank - 1}위 안`, sub: '이사회 신뢰 ↑, 기대도 ↑', fn: () => { d.rank--; d.goalText = this.rankText(d.rank); return { reply: '자신감이 마음에 드는군요. 그 약속, 이사회 기록에 남겨 두겠습니다.', mood: 4 }; } },
        d.rank < Math.min(8, ((T.goal || {}).rank || d.rank) + 2) && { label: `목표를 낮춰 주십시오 — 리그 ${d.rank + 1}위 안`   /* 처음 기대보다 2단계까지 · 8위 안까지만 (예전에는 10위 = 꼴찌까지 받아들였다 — 베타 제보) */, sub: '거절되면 신뢰 ↓', fn: () => this.r('goal') < chance(.3 + T.d / 50, .1, .7)
          ? (d.rank++, d.goalText = this.rankText(d.rank), { reply: '…현실적인 판단일 수도 있겠죠. 이번만 받아들이겠습니다.', mood: -2 })
          : { reply: `그건 어렵습니다. ${t.short}의 위상을 생각해 주십시오. 목표는 그대로 가겠습니다.`, mood: -4 } },
        D.kind === 'renew' && { label: '이 조건으로는 합의할 수 없습니다', sub: '협상 결렬 — 만료 5일 전에 다시 회의', fn: () => ({ reply: '…알겠습니다. 오늘은 여기까지 하죠. 만료 전에 다시 이야기하겠습니다.', mood: -2, broke: true }) },
      ],
      // 총예산 안에서 연봉 ↔ 영입은 막대로 직접 나눈다. 더 달라는 요구는 하나씩, 한 번만 (답을 듣고 다시 나눈다: stay)
      budget: [
        { label: '이렇게 나누겠습니다', sub: `연봉 ${this.money(B.wage)} · 영입 ${this.money(B.transfer)}`, fn: () => ({ reply: '알겠습니다. 정하신 대로 예산을 잡겠습니다.', mood: D.asked ? 0 : 1 }) },
        !(D.asked || {}).total && { label: '총예산을 늘려 주십시오', sub: '거절되면 신뢰 ↓', fn: () => { (D.asked ||= {}).total = 1; return this.r('wage') < chance(.35 + T.d / 40 + (Fin.bal(t) > 50 ? .15 : Fin.bal(t) < 0 ? -.2 : 0))
          ? (d.wageMul = 1.1, { reply: `선수단 경쟁력이 중요하다는 데는 동의합니다. 총예산을 <b>${this.money(this.budgets(t).total)}</b>까지 늘리겠습니다. 대신 결과로 보여 주십시오.`, mood: -1, stay: true })
          : { reply: Fin.bal(t) < 0 ? '지금 구단 재정으로는 불가능합니다. 적자를 먼저 줄여야 합니다.' : '올해는 그 이상은 어렵습니다. 제시한 예산 안에서 나눠 주십시오.', mood: -3, stay: true }; } },
        !(D.asked || {}).goal && { label: '목표를 높일 테니 더 투자해 주십시오', sub: '받아들여지면 목표도 한 단계 ↑', fn: () => { (D.asked ||= {}).goal = 1; return this.r('tr') < .5
          ? (d.transfer = Math.round(d.transfer * 1.3), d.budgetMul = 1.3, d.rank = Math.max(1, d.rank - 1), d.goalText = this.rankText(d.rank), { reply: `총예산을 <b>${this.money(this.budgets(t).total)}</b>까지 늘리겠습니다. 대신 목표를 리그 ${d.rank}위 안으로 올리죠. 투자한 만큼 기대하겠습니다.`, stay: true })
          : { reply: '지금 예산이 이사회가 쓸 수 있는 최대치입니다. 시즌을 보고 다시 이야기하죠.', mood: -2, stay: true }; } },
      ],
      transfer: [
        { label: '충분합니다', fn: () => ({ reply: '좋습니다. 영입은 감독님 판단을 존중하겠습니다.' }) },
        { label: '영입 예산을 더 주십시오', sub: '받아들여지면 목표도 한 단계 ↑', fn: () => this.r('tr') < .5
          ? (d.transfer = Math.round(d.transfer * 1.3), d.budgetMul = 1.3, d.rank = Math.max(1, d.rank - 1), d.goalText = this.rankText(d.rank), { reply: `${this.money(d.transfer)}까지 늘리겠습니다. 대신 목표를 리그 ${d.rank}위 안으로 올리죠. 투자한 만큼 기대하겠습니다.` })
          : { reply: '지금 예산이 이사회가 쓸 수 있는 최대치입니다. 시즌을 보고 다시 이야기하죠.', mood: -2 } },
        D.kind === 'renew' && { label: '이 조건으로는 합의할 수 없습니다', sub: '협상 결렬 — 만료 5일 전에 다시 회의', fn: () => ({ reply: '…알겠습니다. 오늘은 여기까지 하죠. 만료 전에 다시 이야기하겠습니다.', mood: -2, broke: true }) },
      ],
      years: [
        { label: `${d.years}년, 좋습니다`, fn: () => ({ reply: '그럼 기간은 확정입니다.' }) },
        d.years < 4 && { label: `${d.years + 1}년을 보장해 주십시오`, sub: '거절되면 신뢰 ↓', fn: () => this.r('yrs') < chance(.35 + T.d / 40)
          ? (d.years++, { reply: `감독님 경력을 믿고 ${d.years}년으로 하겠습니다.`, mood: -1 })
          : { reply: `${d.years}년이 이사회가 드릴 수 있는 최선입니다. 결과가 좋으면 연장은 언제든 이야기할 수 있습니다.`, mood: -3 } },
      ],
      renew: [
        { label: `${d.years}년 재계약, 좋습니다`, fn: () => ({ reply: '감사합니다. 앞으로도 잘 부탁드립니다.', mood: 2 }) },
        d.years < 4 && { label: `${d.years + 1}년으로 해 주십시오`, sub: '거절되면 신뢰 ↓', fn: () => this.r('ryrs') < .5
          ? (d.years++, { reply: `좋습니다, ${d.years}년으로 하죠.` })
          : { reply: `${d.years}년으로 가겠습니다. 그 이상은 이사회 승인이 어렵습니다.`, mood: -2 } },
        { label: '재계약하지 않겠습니다', sub: '계약 만료 후 다른 팀 제안을 기다림', fn: () => ({ reply: '아쉽군요. 계약이 끝날 때까지는 지금처럼 잘 부탁드립니다.', mood: -3, leave: true }) },
        D.kind === 'renew' && { label: '이 조건으로는 합의할 수 없습니다', sub: '협상 결렬 — 만료 5일 전에 다시 회의', fn: () => ({ reply: '…알겠습니다. 오늘은 여기까지 하죠. 만료 전에 다시 이야기하겠습니다.', mood: -2, broke: true }) },
      ],
    };
    return (O[k] || []).filter(Boolean);
  },
  pick(i) {
    const D = this.st(), o = this.opts()[i]; if (!o || D.busy) return;
    D.log.push({ who: 'm', text: o.label });
    const res = o.fn() || {};
    D.mood += res.mood || 0; if (!res.stay) D.agreed[this.item()] = 1;
    D.busy = true; this.paint();
    setTimeout(() => {
      D.busy = false; D.log.push({ who: 'b', text: res.reply, mood: res.mood || 0 });
      if (res.leave) { this.leave(); return; }
      if (res.broke) { this.breakoff(); return; }
      if (!res.stay) { D.step++; this.say(); }
      this.paint();
    }, 650);
  },

  // ---------- 마무리 ----------
  sign() {
    const D = this.st(), d = D.deal, c = Board.contract(), t = Roster.team(), from = Clock.today(), B = this.budgets(t);
    if (D.kind === 'season') {
      c.goal = { rank: d.rank, text: d.goalText }; c.goalY = D.goalY;
      World.apply({ board: D.mood }, {}); D.done = true; D.signed = from;
      this.finale('시즌 목표 확정', `${d.goalText} · 리그 ${d.rank}위 안`); return;
    }
    if (D.kind === 'renew') {
      c.goalY = Math.max(c.goalY || 0, +c.to.slice(0, 4) + 1);   // 재계약 회의에서 정한 목표 = 다음 시즌 목표 → 그 시즌 스토브리그 목표 회의는 열지 않는다
      c.to = `${+c.to.slice(0, 4) + d.years}-11-30`; c.renewed = true;
      c.goal = { rank: d.rank, text: d.goalText }; c.budgetMul = d.budgetMul; if (c.budget) c.budget.transfer = Math.max(0, d.transfer - (c.budget.wageAdd || 0));
      Market.post(`[오피셜] ${t.short}, ${(App.state.manager || {}).name || ''} 감독과 재계약`, `${Sim.josa(t.name, '이', '가')} 감독과 ${d.years}년 재계약했습니다.`, null);
    } else {
      const T = c.offer || Board.terms(t), Y = Clock.year(from) + (from.slice(5) >= '11-01' ? 0 : -1) + d.years;
      const prevTo = D.legacy ? c.to : null;
      Object.assign(c, { from, to: `${Y}-11-30`, years: d.years, goal: { rank: d.rank, text: d.goalText }, goalY: BoardMeet.goalY(), budget: { wage: T.wage, transfer: d.transfer - this.shift(t), wageMul: d.wageMul, wageAdd: this.shift(t) }, budgetMul: d.budgetMul, spent: 0, signed: from, met: from });
      if (prevTo && prevTo > c.to) { c.to = prevTo; c.years = Math.max(1, Math.round(Fmt.daysBetween(from, prevTo) / 365)); }   // 예전 세이브: 원래 계약보다 짧아지지 않게 (기간 표시도 남은 기간으로)
    }
    World.apply({ board: D.mood }, {});
    D.done = true; D.signed = from;
    this.finale(D.kind === 'renew' ? `${d.years}년 재계약` : D.legacy ? '계약 조건 정리' : '감독 계약 체결', D.kind === 'renew' ? `새 계약은 ${Fmt.dayLabel(c.to)}까지 · 목표 리그 ${d.rank}위 안 · 영입 예산 ${this.money(d.transfer)}` : `${Fmt.dayLabel(c.to)}까지 · 목표 리그 ${d.rank}위 안 · 연봉 ${this.money(B.wage)} · 영입 ${this.money(B.transfer)}`);
  },
  // 협상 결렬: 첫 회의(만료 30일 전)면 만료 5일 전에 다시 회의, 두 번째면 만료일에 원래 규칙(신뢰 50 미만 경질 · 아니면 1년 자동 연장)
  breakoff() {
    const D = this.st(), c = Board.contract();
    (c.renewBroke ||= {})[c.to] = (c.renewBroke[c.to] || 0) + 1;
    World.apply({ board: D.mood }, {});
    D.done = true; D.broke = Clock.today();
    this.paint();
    const again = !D.retry;
    setTimeout(() => this.finale('협상 결렬', again ? `만료 5일 전(${Fmt.dayLabel(Store.addDays(c.to, -5))})에 이사회와 다시 회의합니다.` : `계약이 끝나는 ${Fmt.dayLabel(c.to)}에 이사회가 거취를 결정합니다.`, true), 900);
  },
  leave() {
    const D = this.st(), c = Board.contract();
    c.leaving = true; World.apply({ board: D.mood }, {});
    D.done = true; D.left = Clock.today();
    this.paint();
    setTimeout(() => this.finale('재계약 거절', `계약이 끝나는 ${Fmt.dayLabel(c.to)}까지 팀을 맡습니다. 그 사이 다른 팀의 면접 제안이 올 수 있습니다.`, true), 900);
  },
  finale(title, sub, sad) {
    const o = document.createElement('div');
    o.className = 'bm-fin' + (sad ? ' sad' : '');
    o.innerHTML = `<div><i>${sad ? '' : '✍'}</i><b>${UI.esc(title)}</b><span>${UI.esc(sub)}</span></div>`;
    document.body.appendChild(o);
    setTimeout(() => { o.classList.add('out'); setTimeout(() => o.remove(), 400); if (Router.current() === 'club-meeting') Router.go(this.st() && this.st().kind === 'first' && this.st().signed ? 'portal-overview' : 'club-board'); }, 2200);
  },

  // 예산 조율 (연봉 ↔ 영입): 부호 + 는 영입 예산을 연봉으로, − 는 연봉을 영입 예산으로
  baseLim(t) { return (Club._bud0 ? Club._bud0(t) : Club.budget(t)) * .65; },
  range(t) { const d = this.st().deal; return [-Math.round(this.baseLim(t) * (d.wageMul || 1) * .15), Math.round(d.transfer * .8)]; },
  shift(t) { const d = this.st().deal, [a, b] = this.range(t); return Math.max(a, Math.min(b, d.shift || 0)); },

  // 조율까지 반영한 예산: 연봉 · 영입 · 합계 · 옮긴 금액
  budgets(t) { const d = this.st().deal, shift = this.shift(t), lim = this.baseLim(t) * (d.wageMul || 1); return { wage: lim + shift, transfer: d.transfer - shift, total: lim + d.transfer, shift }; },
  // 예전 방식(연봉 → 영입을 따로 논의)으로 열린 채 저장된 회의를 지금 안건으로 바꾼다
  fix() {
    const D = this.st(), i = D && !D.done ? D.agenda.indexOf('wage') : -1; if (i < 0) return;
    const now = D.step === i || D.step === i + 1; D.agenda.splice(i, 2, 'budget'); if (D.step > i) D.step--;
    if (D.step > i) D.agreed.budget = 1;
    if (now) this.say();
  },

  // ---------- 화면 ----------
  render(el) {
    this.el = el; this.fix();
    const D = this.st();
    if (!D || D.team !== App.state.teamId) { el.innerHTML = `<div class="cr-page"><div class="card"><h3>이사회 회의실</h3><p class="cr-dim">지금 잡힌 이사회 회의가 없습니다.</p><button class="btn-ghost" onclick="Router.go('club-board')">이사회 화면으로</button></div></div>`; return; }
    this.paint();
  },
  paint() {
    const el = this.el, D = this.st(); if (!el || !D || !el.isConnected) return;
    const t = App.db.teams.find(x => x.id === D.team), d = D.deal, k = this.item(), c = Board.contract(), trust = Math.round(World.rel().board);
    const mood = D.mood >= 3 ? ['만족', 'good'] : D.mood <= -5 ? ['불편', 'bad'] : D.mood < 0 ? ['신중', 'warn'] : ['보통', ''];
    const B = D.kind === 'first' ? this.budgets(t) : null, pay = Club.payroll(t), room = w => w >= pay ? `지금 선수단 연봉 ${this.money(pay)} · 여유 ${this.money(w - pay)}` : `지금 선수단 연봉 ${this.money(pay)} · ${this.money(pay - w)} 모자람`;
    const NAMES = { goal: '시즌 목표', budget: '예산', wage: '연봉 예산', transfer: '영입 예산', years: '계약 기간', renew: '재계약 기간', sign: '서명' };
    const row = (key, label, val) => { const i = D.agenda.indexOf(key), st = D.agreed[key] || (key === 'budget' && D.agreed.transfer) ? 'ok' : i === D.step ? 'now' : ''; return `<div class="bm-term ${st}"><span>${label}</span><b>${val}</b><em>${st === 'ok' ? '합의' : st === 'now' ? '논의 중' : '대기'}</em></div>`; };
    const terms = D.kind === 'season' ? row('goal', '시즌 목표', `${d.goalText} <small>리그 ${d.rank}위 안</small>`) : D.kind === 'renew'
      ? [row('goal', '다음 시즌 목표', `${d.goalText} <small>리그 ${d.rank}위 안</small>`), row('transfer', '영입 예산', this.money(d.transfer)), row('renew', '재계약 기간', `${d.years}년 · ${+c.to.slice(0, 4) + d.years}.11.30까지`)].join('')
      : [row('goal', '시즌 목표', `${d.goalText} <small>리그 ${d.rank}위 안</small>`), row('budget', '총예산', `${this.money(B.total)} <small>연봉 ${this.money(B.wage)} · 영입 ${this.money(B.transfer)}</small>`), row('years', '계약 기간', `${d.years}년${d.years === 1 ? ' <small>결과를 보고 결정</small>' : ''}`)].join('');
    const opts = D.done || D.busy ? [] : this.opts();
    const name = UI.esc((App.state.manager || {}).name || '감독');
    // 예산 나누기: 예산 안건과 서명 때 보인다
    const split = B && !D.done && !D.busy && ['budget', 'sign'].includes(k) ? `<div class="bm-split"><h4>예산 나누기 <small>총 ${this.money(B.total)}</small></h4>
              <div class="bm-sv"><div><small>선수 연봉</small><b class="bm-w">${this.money(B.wage)}</b></div><div><small>영입 (바이아웃 · 이적료)</small><b class="bm-t">${this.money(B.transfer)}</b></div></div>
              <input type="range" class="bm-slide" aria-label="연봉과 영입 예산 나누기" min="${-this.range(t)[1]}" max="${-this.range(t)[0]}" step="1" value="${-B.shift}">
              <div class="bm-sl"><span>← 연봉에 더</span><span>영입에 더 →</span></div><p class="bm-rm">${room(B.wage)}</p></div>` : '';
    el.innerHTML = `
      <div class="bm ${D.kind === 'first' && !D.done ? 'bm-full' : ''}">
        <header class="bm-hd">${G.team(t, 'bm-logo')}<div><b>${D.kind === 'first' ? (D.legacy ? '이사회 정기 회의' : '부임 첫 이사회 미팅') : D.kind === 'season' ? '새 시즌 이사회 회의' : '이사회 회의실'}</b><span>${UI.esc(t.name)} · ${D.kind === 'renew' ? '감독 재계약' : D.kind === 'season' ? '시즌 목표' : '감독 계약 조건'}</span></div>
          <div class="bm-steps">${D.agenda.map((a, i) => `<i class="${D.agreed[a] || (a === 'sign' && D.done) ? 'ok' : i === D.step && !D.done ? 'now' : ''}">${NAMES[a]}</i>`).join('')}</div>
          <div class="bm-trust"><small>이사회 신뢰</small><b>${trust}</b>${D.mood ? `<em class="${D.mood > 0 ? 'pos' : 'neg'}">${D.mood > 0 ? '+' : ''}${D.mood}</em>` : ''}</div></header>
        <div class="bm-body">
          <section class="bm-room">
            <div class="bm-table">
              <div class="bm-seat b"><span class="bm-av" style="--c:${t.color || '#3a4a6a'}">대표</span><div><b>${UI.esc(t.short)} 대표이사</b><small>이사진 4명 배석</small></div><em class="bm-mood ${mood[1]}">${mood[0]}</em></div>
              <div class="bm-seat m"><div><b>${name}</b><small>감독</small></div><span class="bm-av me">${name.slice(0, 1)}</span></div>
            </div>
            <div class="bm-log">${D.log.map(x => `<div class="bm-say ${x.who}${x.mood > 0 ? ' up' : x.mood < 0 ? ' down' : ''}"><p>${x.text}</p></div>`).join('')}${D.busy ? '<div class="bm-say b typing"><p><i></i><i></i><i></i></p></div>' : ''}</div>
            <div class="bm-act">${split}${D.done ? `<button class="btn-ghost" onclick="Router.go('club-board')">회의실 나가기</button>`
              : k === 'sign' ? `<button class="bm-sign">${D.kind === 'renew' ? '재계약서에 서명' : D.kind === 'season' ? '시즌 목표 확정' : '계약서에 서명'}</button>`
              : opts.map((o, i) => `<button class="bm-opt" data-i="${i}"><b>${UI.esc(o.label)}</b>${o.sub ? `<small>${o.sub}</small>` : ''}</button>`).join('')}</div>
          </section>
          <aside class="bm-side">
            <div class="bm-card"><h4>${D.kind === 'renew' ? '재계약 조건' : D.kind === 'season' ? '이번 시즌' : '계약 조건'}</h4>${terms}</div>
            <div class="bm-card"><h4>참고</h4>
              <p>이사회는 감독 평판과 구단 위상을 보고 조건을 정합니다. 무리한 요구는 거절될 수 있고, 거절되면 신뢰가 깎입니다.</p>
              ${D.kind === 'renew' ? '<p>재계약을 거절하면 계약이 끝날 때까지 팀을 맡고, 그 사이 다른 팀의 면접 제안을 기다립니다.</p>' : '<p>시즌 목표를 크게 밑돌면 신뢰가 떨어지고, 바닥나면 경질될 수 있습니다.</p>'}</div>
          </aside>
        </div>
      </div>`;
    el.querySelectorAll('.bm-opt').forEach(b => b.onclick = () => this.pick(+b.dataset.i));
    const sl = el.querySelector('.bm-slide');
    if (sl) { sl.oninput = () => { d.shift = -sl.value;   /* 막대 오른쪽(+)이 '영입에 더' — 내부 shift는 + 가 연봉 쪽이라 부호를 뒤집는다 */ const v = this.budgets(t); el.querySelector('.bm-w').textContent = this.money(v.wage); el.querySelector('.bm-t').textContent = this.money(v.transfer); el.querySelector('.bm-rm').textContent = room(v.wage); }; sl.onchange = () => this.paint(); }
    const s = el.querySelector('.bm-sign'); if (s) s.onclick = () => this.sign();
    const lg = el.querySelector('.bm-log'); if (lg) lg.scrollTop = lg.scrollHeight;
  },
};
Views['club-meeting'] = el => BoardMeet.render(el);

// 첫 미팅 · 재계약 제안을 메시지 대신 회의로
Board.meet = function () {
  const t = Roster.team(); if (!t || App.state.unemployed) return;
  const c = this.contract();
  try { BoardMeet.open('first'); c.met = Clock.today(); } catch (e) { console.warn('[boardmeet]', e); }   // 실패하면 met을 남기지 않아 다음에 다시 연다
};
// 새 커리어(불러오기 뒤 새로 시작하면 페이지를 다시 읽는다)에서 첫 미팅이 아직 안 열렸으면 지금 연다
BoardMeet.ensure = () => {
  if (!App.state || !App.state.teamId || App.state.unemployed || !Roster.team()) return;
  const c = Board.contract(), D = BoardMeet.st();
  if (c && !c.signed && !c.met && !(D && D.team === App.state.teamId)) Board.meet();
};
Board.meetRenew = (yrs, retry) => BoardMeet.open('renew', { yrs, retry: !!retry });
// 시즌 목표: 감독 계약과 상관없이 매 시즌(스토브리그 시작부터) 이사회와 새로 정한다 (디스코드 문의: 시즌 중 재계약해도 처음 목표가 그대로 감)
//   goalY = 그 목표가 걸린 시즌 (스토브리그가 시작된 해 + 1). 첫 미팅에서 정한 목표도 그 시즌 것으로 친다
BoardMeet.goalY = () => { const d = Clock.today(), y = +d.slice(0, 4), st = (Schedule.events || []).find(e => e.kind === 'stove' && e.start && e.start.slice(0, 4) === String(y)); return st && d >= st.start ? y + 1 : y; };
Engine.on(today => {
  const t = Roster.team(); if (!t || App.state.unemployed || !App.state.teamId) return;
  const c = Board.contract(); if (!c || !(c.signed || c.met) || c.team !== t.id || BoardMeet.pending()) return;
  const Y = BoardMeet.goalY(); if ((c.goalY || 0) >= Y) return;
  const stv = (Schedule.events || []).find(e => e.kind === 'stove' && e.start && e.start.slice(0, 4) === String(Y - 1));
  if (!c.goalY) { const at = [c.signed, c.met, c.from].find(v => /^\d{4}-\d\d-\d\d/.test(String(v || ''))) || ''; c.goalY = at && stv && at >= stv.start ? Y : Y - 1; if (c.goalY >= Y) return; }   // 예전 세이브: 이번 스토브리그 안에 계약 · 목표를 정했으면 이번 시즌 목표로 본다, 아니면 지난 시즌 것
  if (!stv || stv.start > today) return;   // 스토브리그가 시작된 뒤에만
  try { BoardMeet.open('season', { goalY: Y }); } catch (e) { console.warn('[boardmeet]', e); }
});
// 연봉 예산 증액(+10%)은 우리 팀 예산에 반영
(() => {
  Club._bmMul = t => { const c = App.state.mgrContract; return t && t.id === App.state.teamId && c && c.team === t.id && c.budget && c.budget.wageMul ? c.budget.wageMul : 1; };
  const bud = Club.budget.bind(Club); Club._bud0 = bud;
  Club._bmAdd = t => { const c = App.state.mgrContract; return t && t.id === App.state.teamId && c && c.team === t.id && c.budget && c.budget.wageAdd ? c.budget.wageAdd : 0; };
  Club.budget = t => Math.round(bud(t) * Club._bmMul(t) + Club._bmAdd(t) / .65);   // 연봉 한도(65%)가 조율한 만큼 늘거나 준다
  // 회의가 남아 있으면 날짜를 넘기기 전에 회의실로
  const go = Engine.continue.bind(Engine);
  Engine.continue = function () {
    BoardMeet.ensure();
    if (!this.busy && BoardMeet.pending() && !MatchLock.on()) { UI.toast('이사회가 회의실에서 기다리고 있습니다'); Router.go('club-meeting'); return; }
    return go();
  };
  // 새 커리어 첫 화면: 회의실로 바로
  const home = Views['portal-overview'];
  if (home) Views['portal-overview'] = el => { BoardMeet.ensure(); if (BoardMeet.pending() && (BoardMeet.st().kind === 'first' || !BoardMeet._shown)) { BoardMeet._shown = true; return Router.go('club-meeting'); } return home(el); };
  // 홈 대시보드 맨 위: 회의 안내 (메시지 대신)
  const pr = Portal.render.bind(Portal);
  Portal.render = async el => {
    await pr(el);
    if (!BoardMeet.pending() || !el.firstElementChild) return;
    const box = document.createElement('div');
    box.className = 'card bm-banner on bm-home';
    box.innerHTML = `<div><b>이사회가 회의실에서 기다리고 있습니다</b><span>${BoardMeet.st().kind === 'renew' ? '재계약 · 다음 시즌 목표 · 영입 예산을 논의합니다.' : BoardMeet.st().kind === 'season' ? '이번 시즌 목표를 정해야 날짜를 넘길 수 있습니다.' : '감독 계약 조건을 정해야 날짜를 넘길 수 있습니다.'}</span></div><button class="btn-primary" onclick="Router.go('club-meeting')">회의실로</button>`;
    el.firstElementChild.prepend(box);
  };
  // 이사회 화면 위에 회의 안내 · 계약 요약
  const brd = Club.board.bind(Club);
  Club.board = async el => {
    await brd(el);
    const c = Board.contract(), pg = el.querySelector('.cr-page'); if (!pg || !c) return;
    const box = document.createElement('div');
    box.className = 'card bm-banner' + (BoardMeet.pending() ? ' on' : '');
    box.innerHTML = BoardMeet.pending()
      ? `<div><b>이사회가 회의실에서 기다리고 있습니다</b><span>${BoardMeet.st().kind === 'renew' ? '재계약 · 다음 시즌 목표 · 영입 예산을 논의합니다.' : BoardMeet.st().kind === 'season' ? '이번 시즌 목표를 정해야 날짜를 넘길 수 있습니다.' : '감독 계약 조건을 정해야 날짜를 넘길 수 있습니다.'}</span></div><button class="btn-primary" onclick="Router.go('club-meeting')">회의실로</button>`
      : `<div><b>감독 계약 ${c.to ? c.to.replace(/-/g, '.') + '까지' : ''}</b><span>${c.goal ? `목표 ${UI.esc(c.goal.text)} (리그 ${c.goal.rank}위 안)` : ''}${c.budget ? ` · 영입 예산 ${Fin.money(c.budget.transfer)}` : ''}${c.leaving ? ' · 재계약 거절함' : c.renewed ? ' · 재계약 완료' : ''}</span></div>${BoardMeet.st() && BoardMeet.st().team === App.state.teamId ? `<button class="btn-ghost" onclick="Router.go('club-meeting')">지난 회의 기록</button>` : ''}`;
    pg.insertBefore(box, pg.children[1] || null);
  };
})();
