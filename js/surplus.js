// AI 구단의 잉여 선수 정리 (0.3.19)
//   예전 문제 (측정): AI 팀이 더 좋은 선수를 데려와도 원래 주전을 내보내지 않아, OVR 80~90 선수가 한 시즌 내내 벤치에 묵혔다
//     (TES ZUIAN 90 · JDG Xiaoxu 83 · iG TheShy 83 등). 핵심 플랜 계약이면 바이아웃도 없어 다른 팀이 데려갈 길이 없었다
//   이제 (다른 구단만 · 우리 팀 선수는 그대로):
//   ① 잉여 선수: OVR 85 이상 후보(차이 상관없이) · OVR 80~84는 주전보다 3 이상 낮을 때 (0.3.25) → 구단이 이적료(바이아웃)를 붙여 시장에 내놓는다
//   ② 이적 요청: 출전을 중시하는 OVR 72 이상 선수가 두 달 넘게 후보 → 선수가 이적을 요청하고 구단이 시장에 내놓는다
//   ③ 밀려난 주전: 스토브리그에 주전 자리를 잃은 OVR 75 이상 선수 → 시장에 내놓는다
//   내놓은 선수는 계약서에 이적료가 붙어, 우리도 프로필의 바이아웃 영입으로 데려올 수 있다
//   다른 AI 구단은 그 포지션이 아쉬우면 사 간다 (스토브리그에 더 활발, 시즌 중에도 가끔)
const Surplus = {
  st() { return (App.state.surplus ||= {}); },       // pid → { team, date, fee, why }
  bench() { return (App.state.benchT ||= {}); },     // pid → 후보가 된 날
  lastSt() { return (App.state.lastSt ||= {}); },    // '팀:포지션' → 주전 pid
  WHY: { surplus: '주전 경쟁에서 밀린 잉여 자원', request: '출전 기회를 찾아 이적 요청', displaced: '새 주전 영입으로 자리를 잃음' },
  fee(p, t) { const c = Contract.of(p, t); return Math.max(Contract.BO_MIN.first, Math.round(Contract.boSuggest(p, t, { ...c, core: false }) * .8 * 2) / 2); },
  list(p, t, why, today) {
    if (this.st()[p.id]) return;
    const fee = this.fee(p, t), c = Contract.of(p, t);
    Contract.put(p.id, { ...c, core: false, buyout: fee }, 'listed', true);
    this.st()[p.id] = { team: t.id, date: today, fee, why };
    const my = Roster.team();
    if ((p.ovr || 0) >= 78 || (my && t.league === my.league)) Market.post(why === 'request' ? `[이적 요청] ${t.short} ${p.name}, 출전 기회 찾아 이적 요청` : `[이적 시장] ${t.short}, ${p.name} 이적 허용`,
      why === 'request' ? `${t.name}의 ${G.ROLE_KO[p.role] || ''} ${Sim.josa(p.name, '이', '가')} 출전 기회를 찾아 이적을 요청했습니다. 구단은 이적료 ${Player.money(fee)} 원이면 보내 주겠다는 입장입니다.`
        : `${Sim.josa(t.name, '이', '가')} ${G.ROLE_KO[p.role] || ''} ${p.name}(OVR ${p.ovr})의 이적을 허용했습니다 (${this.WHY[why]}). 이적료는 ${Player.money(fee)} 원입니다.`, p.id);
  },
  daily(today) {
    const my = App.state.teamId, stove = Market.stove(today), S = this.st(), B = this.bench(), LS = this.lastSt();
    Market.ai().filter(t => t.id !== my).forEach(t => {
      const P = t.players.filter(x => x.role !== 'COACH' && !x.free);
      G.ROLES.forEach(role => {
        const st = P.filter(x => x.role === role && !x.sub).sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0], key = t.id + ':' + role, prev = LS[key];
        P.filter(x => x.role === role && x.sub).forEach(p => {
          B[p.id] ||= today;
          if (S[p.id] || (typeof Prospect !== 'undefined' && Prospect.on(p, t)) || (typeof Stove !== 'undefined' && Stove.locked(p))) return;   // 1.1.0: 공식 흐름 선수는 시장에 내놓지 않는다
          const sold = (App.state.surplusSold || {})[p.id]; if (sold && Fmt.daysBetween(sold, today) < 180) return;   // 이적한 지 180일 안에는 다시 내놓지 않는다
          const benched = Fmt.daysBetween(B[p.id], today), P0 = Persona.of(p);
          if (st && ((p.ovr || 0) >= 85 || ((p.ovr || 0) >= 80 && (st.ovr || 0) >= (p.ovr || 0) + 3)))   /* 0.3.25: OVR 85 이상 후보는 차이와 상관없이 · 80~84는 주전보다 3 이상 낮으면 (예전 5 — BLG가 Flandre 93을 Bin 96 뒤에 두 시즌 묵혔다) */ this.list(p, t, 'surplus', today);
          else if ((p.ovr || 0) >= 72 && benched >= 60 && P0 && P0.w.play >= .35) this.list(p, t, 'request', today);
          else if (stove && prev === p.id && (p.ovr || 0) >= 75) this.list(p, t, 'displaced', today);
        });
        P.filter(x => x.role === role && !x.sub).forEach(x => { delete B[x.id]; });
        if (st) LS[key] = st.id;
      });
    });
    this.sell(today, stove);
  },
  // 우승 도전 팀이 그 포지션 매물을 바로 산다 (minOvr 이상 · 그 팀에서 주전 · 감당되는 이적료와 연봉)
  buyFor(t, role, minOvr, today) {
    const S = this.st(), my = App.state.teamId, bal = typeof Fin !== 'undefined' ? Fin.bal(t) : 50;
    const c = Object.entries(S).map(([pid, x]) => ({ pid, x, h: Player.find(pid) })).filter(({ x, h }) => h && h.t.id === x.team && h.t.id !== t.id && h.t.id !== my && h.p.role === role && (h.p.ovr || 0) >= minOvr && (h.p.ovr || 0) > Market.bestOvr(t, role) + 2)
      .map(o => ({ ...o, fee: Contract.of(o.h.p, o.h.t).buyout || o.x.fee })).filter(o => o.fee <= bal * .6 && Market.importOk(t, o.h.p, 'sb') && !Persona.refuses(o.h.p, t, today))
      .map(o => ({ ...o, deal: Market.deal(o.h.p, t, 1.05) })).filter(o => Market.affords(t, o.h.p, o.deal.salary)).sort((a, b) => (b.h.p.ovr || 0) - (a.h.p.ovr || 0))[0];
    if (!c) return false;
    const { p, t: from } = c.h;
    if (typeof Fin !== 'undefined') { Fin.add(t, 'transfer', -c.fee); Fin.add(from, 'transfer', c.fee); }
    if (typeof Persona !== 'undefined') Persona.leave(p, from, 'moved');
    Market.write(p, t, c.deal); delete S[c.pid]; (App.state.surplusSold ||= {})[c.pid] = today;
    Market.post(`[오피셜] ${p.name}, ${from.short} → ${t.short} (이적료 ${Player.money(c.fee)} 원)`, `${Sim.josa(t.name, '이', '가')} ${from.name}의 ${G.ROLE_KO[p.role] || ''} ${Sim.josa(p.name, '을', '를')} 이적료 ${Player.money(c.fee)} 원에 데려왔습니다. 주전 자리를 맡습니다.`, c.pid);
    return true;
  },
  // 다른 AI 구단이 사 간다: 그 포지션이 비었거나 확실히 나아지는 팀 · 연봉 여유 · 이적료는 잔고의 60% 안 · 선수가 거절하지 않는 팀
  sell(today, stove) {
    const S = this.st(), my = App.state.teamId; let changed = false;
    Object.entries(S).forEach(([pid, x]) => {
      const hit = Player.find(pid);
      if (!hit || hit.t.id !== x.team || hit.p.free) { delete S[pid]; return; }   // 이미 떠났다
      const { p, t: from } = hit;
      if (!p.sub) { delete S[pid]; return; }                                     // 다시 주전이 됐다 (이적료 조항은 계약서에 남는다)
      if (G.rand((App.state.seed || '') + pid + today, 'spl') > (stove ? .25 : .006)) return;   // 시즌 중 이적은 드물다 (실제 리그도 이적 · 바이아웃은 대부분 스토브리그에. 예전 하루 6%라 시즌 중에도 매물이 줄줄이 팔렸다)
      // 안 팔리면 이적료를 내린다: 30일마다 20%씩, 최저 처음의 40% (예전에는 정상급 선수의 이적료가 너무 커 살 팀이 없었다)
      const cut = Math.max(.4, 1 - .2 * Math.floor(Fmt.daysBetween(x.date, today) / 30)), fee = Math.max(Contract.BO_MIN.first, Math.round(x.fee * cut * 2) / 2);
      if (fee !== (Contract.of(p, from).buyout)) { const c = Contract.of(p, from); Contract.put(pid, { ...c, core: false, buyout: fee }, 'listed', true); }
      const buyers = Market.ai().filter(t => t.id !== from.id && t.id !== my && (p.nation !== 'South Korea' || ['LCK', 'LPL'].includes(t.league)) && Market.importOk(t, p, 'sp')
        && t.players.filter(y => y.role === p.role).length < 2 && Math.max(0, ...t.players.filter(y => y.role === p.role && !y.free).map(y => y.ovr || 0)) < (p.ovr || 0) - 2   // 그 팀에서 바로 주전이 될 때만 (실력 기준 — 예전에는 평판이 섞인 점수로 봐 벤치에 앉을 팀으로 팔려 가 다시 매물이 됐다)
        && Market.affords(t, p, Contract.pay(p, Contract.score(p, t), t.league)) && (typeof Fin === 'undefined' || fee <= Fin.bal(t) * .6) && !Persona.refuses(p, t, today));
      if (!buyers.length) return;
      const t = buyers.sort((a, b) => Persona.appeal(p, b, 1) - Persona.appeal(p, a, 1))[0];
      if (typeof Fin !== 'undefined') { Fin.add(t, 'transfer', -fee); Fin.add(from, 'transfer', fee); }
      if (typeof Persona !== 'undefined') Persona.leave(p, from, 'moved');
      Market.write(p, t, Market.deal(p, t, 1.05)); delete S[pid]; (App.state.surplusSold ||= {})[pid] = today; changed = true;
      Market.post(`[오피셜] ${p.name}, ${from.short} → ${t.short} (이적료 ${Player.money(fee)} 원)`, `${from.name}의 ${G.ROLE_KO[p.role] || ''} ${Sim.josa(p.name, '이', '가')} 이적료 ${Player.money(fee)} 원에 ${Sim.josa(t.name, '으로', '로')} 이적했습니다. ${t.short}의 ${G.ROLE_KO[p.role] || ''} 자리를 맡습니다.`, pid);
    });
    if (changed) Squad.apply();
  },
};
Engine.on(today => { if (App.state.teamId && App.db.free) { try { Surplus.daily(today); } catch (e) { console.error('[surplus]', e); } } });
