// 이적 (FA 중심): 계약 중인 선수는 바이아웃 조항이 있을 때만 데려올 수 있다. 이적료 흥정(단장 협상)은 없다.
//   바이아웃 있음 → 선수 측과 개인 조건을 먼저 합의 → 사인할 때 원 소속 구단에 바이아웃 금액 지급 (구단은 거절할 수 없다)
//   바이아웃 없음(핵심 플랜 계약 등) → 계약이 끝나 FA가 될 때까지 기다리거나 트레이드 (js/board.js Trade)
//   다른 구단도 우리 선수의 바이아웃을 지급하고 데려갈 수 있다. 선수가 동의해야 한다.
const Transfer = {
  bids() { return (Contract.st().bids ||= []); },
  open$(pid) { this.sweep(); return this.bids().find(b => b.pid === pid && b.dir === 'in' && ['talk', 'agreed'].includes(b.status)); },
  // 선수가 다른 경로(FA 계약 등)로 팀을 옮기면 그 선수에 대한 진행 중 제안은 무효 (베타 제보: HLE에 보낸 제안이 남아, 선수가 우리 팀에 온 뒤 'T1 → T1' 협상이 열렸다)
  sweep() {
    const my = App.state.teamId;
    this.bids().forEach(b => {
      if (!['talk', 'agreed', 'pending'].includes(b.status)) return;
      const hit = Player.find(b.pid), owner = b.dir === 'in' ? b.from : my;
      if (hit && !hit.p.free && hit.t.id === owner) return;
      b.status = 'void'; b.why = !hit ? '선수 정보 없음' : hit.t.id === my ? '이미 우리 선수' : hit.p.free ? '선수가 FA가 됨' : `${Sim.josa(hit.t.short, '으로', '로')} 이적`;
    });
  },
  // 바이아웃 기간 (0.6.0 · 디스코드 제보): 스토브리그(월즈 결승 다음 날 ~ 새 시즌 개막 전)에만. 시즌 중에는 우리도 AI도 바이아웃으로 데려갈 수 없다
  window() { return Market.stove(Clock.today()); },
  nextStove() { const d = Clock.today(); return Schedule.events.filter(e => e.kind === 'stove' && e.end >= d).sort((a, b) => a.start.localeCompare(b.start))[0] || null; },
  leaving(p) { return !!((App.state.preAI || {})[p.id]); },   // 다른 팀과 사전 계약해 떠나기로 한 우리 선수
  gm(t) { const r = G.rand(t.id, 'gm'); return { name: `${t.short} 단장`, kind: r < .35 ? 'tough' : r < .85 ? 'normal' : 'kind' }; },

  // 구단이 생각하는 몸값
  price(p, t) {
    const c = Contract.of(p, t), s = Contract.score(p, t);
    let v = Contract.value(p, t) * (p.sub ? .8 : 1.25);
    if (!t.players.some(x => x !== p && x.role === p.role)) v *= 1.3;        // 대체 선수가 없으면 비싸게
    if ((t.rep || 2) >= 4 && !p.sub) v *= 1.15;
    return { v: Contract.r1(Math.max(.5, v)), locked: s >= 88 && (t.rep || 2) >= 4 && c.core && Fmt.daysBetween(Clock.today(), c.end || Clock.today()) > 365 };   // 트레이드에서도 핵심 선수는 내주지 않는다
  },

  // ---------- 우리 → 다른 구단: 바이아웃 ----------
  open(pid) {
    if (App.state.unemployed) { UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다. 커리어 › 다른 팀 보기에서 새 팀을 구하세요.', 3500); return; }
    const hit = Player.find(pid); if (!hit) return;
    const { p, t } = hit, my = Roster.team();
    if (p.free || Player.days(p) < 0) { Neg.open(pid, 'fa'); return; }
    if (p.role === 'COACH') { const e = Contract.of(p, t).end; UI.toast(`코치는 FA로만 영입할 수 있습니다. ${p.name} 코치는 ${e ? Fmt.dayLabel(e) + ' ' : ''}계약이 끝나면 FA가 됩니다.`, 3500); return; }
    const c = Contract.of(p, t);
    if (!c.buyout) {
      const listed = Player.shortlist().includes(pid);
      UI.modal({ title: `${p.name} 영입 문의`, body: `<p><b>${UI.esc(p.name)}</b>${Sim.josa(p.name, '은', '는').slice(p.name.length)} 바이아웃 조항이 없습니다.</p>
        <p class="cr-dim">${c.core ? `${UI.esc(t.short)}의 핵심 플랜 계약 선수입니다. ` : ''}계약이 끝나는 ${c.end ? Fmt.dayLabel(c.end) : '-'} 이후 FA가 되면 영입할 수 있습니다.</p>`,
        actions: [{ label: '닫기' }, { label: listed ? '관심 목록에 있음' : '관심 목록에 추가', onClick: () => { if (!listed) Player.toggleShortlist(pid); } }, { label: '트레이드 제안', primary: true, onClick: () => { setTimeout(() => Trade.propose(pid), 30); } }] });
      return;
    }
    let b = this.open$(pid);
    if (b && b.buyout && !this.window()) { b.status = 'void'; b.why = '스토브리그 종료'; b = null; }   // 스토브리그에 시작한 협상도 시즌이 열리면 끝난다
    if (!b && !this.window()) { const n = this.nextStove(); UI.modal({ title: `${p.name} 바이아웃`, body: `<p>바이아웃은 <b>스토브리그 기간</b>(월즈 결승 다음 날 ~ 새 시즌 개막 전)에만 지급할 수 있습니다.</p>${n ? `<p class="cr-dim">다음 스토브리그: ${Fmt.dayLabel(n.start)} ~ ${Fmt.dayLabel(n.end)}</p>` : ''}`, actions: [{ label: '닫기' }, { label: Player.shortlist().includes(pid) ? '관심 목록에 있음' : '관심 목록에 추가', onClick: () => { if (!Player.shortlist().includes(pid)) Player.toggleShortlist(pid); } }] }); return; }
    if (!b) { b = { id: 'b' + Date.now().toString(36), dir: 'in', pid, from: t.id, to: my.id, status: 'agreed', buyout: true, fee: c.buyout, date: Clock.today(), log: [] }; this.bids().push(b); }
    b.fee = c.buyout;
    Neg.open(pid, 'transfer');
  },
  // 개인 조건까지 합의 → 이적 완료 (Neg.finish 가 부른다)
  complete(pid) {
    const b = this.open$(pid); if (!b) return;
    b.status = 'done'; b.done = Clock.today();
    World.ledger().push({ date: Clock.today(), label: `${Player.find(pid)?.p.name || pid} 바이아웃`, amount: -Math.round(b.fee * 1e8) });
    const from = App.db.teams.find(x => x.id === b.from); if (from && typeof Fin !== 'undefined') Fin.add(from, 'transfer', b.fee);
  },

  // ---------- 다른 구단 → 우리: 바이아웃 지급 ----------
  //   바이아웃 조항이 있는 우리 선수에게 다른 구단이 개인 조건을 먼저 제시하고, 선수가 동의하면 바이아웃을 지급한다 (구단은 막을 수 없다)
  //   선수가 거절하는 경우: 우리 팀에서 주전 · 관계가 좋음 · 사기가 높음 · 의리
  bidFor(today) {
    const my = Roster.team(), stove = Schedule.events.some(e => e.kind === 'stove' && e.start <= today && today <= e.end);
    if (!stove) return;   // 바이아웃은 스토브리그에만 (0.6.0)
    const listed = Contract.st().listed || {};
    if (Engine.rnd('bid') > (stove ? .06 : .015) + (Object.keys(listed).length ? .1 : 0)) return;
    const cands = [...my.players, ...(my.cl || [])].filter(p => !p.free && !this.leaving(p) && Contract.of(p, my).buyout && Player.days(p) > 30 && (my.players.includes(p) && !p.sub || listed[p.id] || Engine.rnd('cl' + p.id) < .35) && !(Contract.st().contracts[p.id]?.signed > Store.addDays(today, -60)) && !this.bids().some(b => b.pid === p.id && b.dir === 'out' && b.date > Store.addDays(today, b.status === 'rejected' ? -90 : -30)));
    if (!cands.length) return;
    const req = cands.filter(p => listed[p.id]);
    const p = (req.length ? req : cands)[Math.floor(Engine.rnd('who') * (req.length || cands.length))], s = Contract.score(p, my), c = Contract.of(p, my);
    const buyers = App.db.teams.filter(t => t.id !== my.id && ((t.rep || 2) >= (my.rep || 2) - 1 || t.players.filter(x => x.role === p.role).every(x => Contract.score(x, t) < s)) && (p.nation !== 'South Korea' || ['LCK', 'LPL'].includes(t.league)) && t.players.filter(x => x.role === p.role).every(x => Contract.score(x, t) < s + 4)
      && Market.importOk(t, p, 'bo') && Club.wageRoom(t) > Contract.pay(p, s, t.league) * .5 && (typeof Fin === 'undefined' || c.buyout <= Fin.bal(t) * .6));   // 잔고의 60% 안에서만 (AI끼리 바이아웃과 같은 기준). 예전에는 잔고가 1.2배만 되면 80억 바이아웃도 바로 냈다
    if (!buyers.length) return;
    const t = buyers[Math.floor(Engine.rnd('buyer') * buyers.length)], fee = c.buyout;
    const starterThere = t.players.filter(x => x.role === p.role).every(x => Contract.score(x, t) < s), rel = typeof Rel !== 'undefined' ? Rel.of(p.id) : 50, mor = (World.morale()[p.id] || 0);
    // 선수의 선택 = 계약 엔진: 새 팀 제안의 만족도 vs 지금 계약으로 남는 만족도 (+ 주전 · 관계 · 사기, 이적 요청 선수는 떠나는 쪽)
    const go = Deal.rate(p, t, Market.deal(p, t, 1.05)), cc = Contract.of(p, my);
    const stayR = Deal.rate(p, my, { ...cc, promise: cc.promise || 'none' }, 'renew') + (Contract.starter(p) ? .05 : 0) + (rel - 50) / 400 + mor * .01 - (listed[p.id] ? .25 : 0) - (starterThere ? .03 : 0);
    const agree = go > stayR + (Engine.rnd('agree') - .5) * .1;
    const b = { id: 'b' + Date.now().toString(36) + p.id, dir: 'out', pid: p.id, from: my.id, to: t.id, fee, status: agree ? 'pending' : 'rejected', date: today, buyout: true };
    this.bids().push(b);
    if (agree) {
      this.sell(b);
      Inbox.push({ from: { name: `${t.short} 단장`, role: 'board' }, subject: `${t.short}, ${p.name} 바이아웃 ${Player.money(fee)} 지급`, priority: 'urgent', link: 'roster-contracts',
        body: `${Sim.josa(t.name, '이', '가')} ${p.name}에게 ${starterThere ? '주전 자리를 약속하며 ' : ''}개인 조건을 제시했고, 선수가 동의했습니다. 계약서의 바이아웃 ${Player.money(fee)} 원을 지급했습니다.\n\n계약서 조항이라 구단은 이적을 막을 수 없습니다. 이적료는 구단 수입으로 들어옵니다.\n\n(핵심 선수를 지키려면 미리 재계약해 바이아웃 없는 핵심 플랜 계약으로 바꿔 두세요)` });
    } else {
      Inbox.push({ from: { name: p.name, role: 'player', photo: p.photo }, subject: `${p.name}, ${t.short}의 제안을 거절했습니다`, link: 'roster-contracts',
        body: `감독님, ${Sim.josa(t.short, '이', '가')} 제 바이아웃을 내고 데려가겠다고 연락이 왔었어요. 그래도 저는 여기서 더 해 보고 싶어서 거절했습니다.` });
      if (typeof Rel !== 'undefined') Rel.add(p.id, 2, `${t.short} 바이아웃 제안 거절`);
    }
  },
  // 다른 구단으로 이적: 이적료 수입 + 새 팀 계약
  sell(b, mult = 1) {
    const hit = Player.find(b.pid); if (!hit) return;
    const { p } = hit, t = App.db.teams.find(x => x.id === b.to);
    b.fee = Contract.r1(b.fee * mult); b.status = 'done'; b.done = Clock.today();
    World.ledger().push({ date: Clock.today(), label: `${p.name} 이적료 수입`, amount: Math.round(b.fee * 1e8) });
    Contract.sign(p.id, t.id, Market.deal(p, t, 1.05));   // 새 팀 계약도 계약 엔진의 표준 제안
    if (typeof Fin !== 'undefined') Fin.add(t, 'transfer', -b.fee);
    if (!b.buyout) Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name}, ${Sim.josa(t.short, '으로', '로')} 이적 확정`, body: `${Sim.josa(p.name, '이', '가')} 이적료 ${Player.money(b.fee)} 원에 ${Sim.josa(t.name, '으로', '로')} 떠납니다. 오피셜은 내일 발표됩니다.` });
    const my = Roster.team();
    Market.post(`[오피셜] ${p.name}, ${b.buyout ? '바이아웃으로 ' : ''}${my.short} 떠나 ${Sim.josa(t.short, '으로', '로')}`, `${my.name}의 ${G.ROLE_KO[p.role] || ''} ${Sim.josa(p.name, '이', '가')} ${b.buyout ? `바이아웃 ${Player.money(b.fee)} 원` : `이적료 ${Player.money(b.fee)} 원`}에 ${Sim.josa(t.name, '으로', '로')} 이적했습니다.`, p.id, 1);
  },
};
Engine.ACTS.bidAccept = (m, mult) => { const b = Transfer.bids().find(x => x.id === m.ctx.bid); if (b && b.status === 'pending') Transfer.sell(b, mult || 1); };
Engine.ACTS.bidReject = m => { const b = Transfer.bids().find(x => x.id === m.ctx.bid); if (b) b.status = 'rejected'; };
Engine.on(today => { if (Roster.team() && !App.state.unemployed) Transfer.bidFor(today); });
