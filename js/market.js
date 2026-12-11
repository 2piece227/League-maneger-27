// 다른 구단 AI (계약 v2, 0.4): 계약 만료 선수 재계약 · FA 영입 경쟁 · 2군 콜업 · 오피셜 뉴스
//   판단은 모두 계약 엔진(js/deal.js) — 우리 구단과 같은 저울:
//   · 구단의 제안 = Deal.offer (선수가 이 팀에서 원하는 연봉 × 구단 씀씀이, 기간 · 옵션 · 역할 · 바이아웃)
//   · 선수의 선택 = Deal.rate (만족도 ÷ 기준). FA는 받은 제안을 며칠 모았다가 가장 높은 곳을 고른다
//   · 재계약 = 구단이 붙잡고 싶고 돈이 되면 표준 제안 → 선수가 rate ≥ 1이면 남는다 (재계약 입장 포함)
//   · LCK 구단의 외국인 선수 영입은 importOk 하나로 판단 (모든 영입 경로 공통)
//   협상 과정은 보이지 않고 결과만 뉴스로 나온다
const Market = {
  news() { return (Contract.st().news ||= []); },
  post(title, body, pid, delay = 0) { const n = this.news(); n.unshift({ date: delay ? Store.addDays(Clock.today(), delay) : Clock.today(), title, body, pid }); if (n.length > 300) n.length = 300; },
  fa() { return (Contract.st().fa ||= {}); },
  ai() { return App.db.teams.filter(t => App.state.unemployed || t.id !== App.state.teamId); },
  rnd(...k) { return G.rand((App.state.seed || '') + '|' + k.join('|'), 'mk'); },
  stove(today) { return Schedule.events.some(e => e.kind === 'stove' && e.start <= today && today <= e.end); },
  stoveOf(today) { return Schedule.events.find(e => e.kind === 'stove' && e.start <= today && today <= e.end) || null; },

  // ---------- 구단 사정 ----------
  // 이 연봉을 감당하나: LCK는 상위 5인 연봉 합이 재정 등급별 한도 안 (T1 · HLE처럼 부담금을 감수하는 구단은 더), 해외는 연봉 예산 안
  affords(t, p, salary) {
    if (t.league !== 'LCK') return Club.wageRoom(t) + Player.salary(p, t) - salary > -Club.budget(t) * (App.state.econV2 && t.id !== App.state.teamId ? .12 : .05);   // 1.1.0 새 커리어: 예산이 빡빡해진 만큼 AI 구단은 조금 넘겨도 된다 (3시즌 시뮬에서 LEC · LCS 전력이 계속 빠지던 문제)
    if (salary <= 3) return true;
    const lim = Club.CAP.LCK.cap * ({ 5: 3.75, 4: 2, 3: 1.35, 2: 1.1, 1: 1 }[Math.max(t.fin || 2, (t.rep || 2) - 1)] || 1.1);
    return Club.tax(t, { pid: p.id, salary }).used <= lim;
  },
  style(t) {
    if (Club.wageRoom(t) < -Club.budget(t) * .15 && (t.fin || 2) <= 3) return 'austerity';
    if ((t.fin || 2) >= 4 || (t.rep || 2) >= 4) return 'contend';
    if ((t.rep || 2) <= 2 && (t.fin || 2) <= 2) return 'develop';
    return 'stable';
  },
  STYLE_KO: { contend: '우승 도전', stable: '안정', develop: '육성', austerity: '긴축' },
  GEN: { contend: 1.08, stable: 1, develop: .97, austerity: .93 },                                  // 구단 씀씀이 (요구 연봉 대비)
  gen(t, p, k) { return this.GEN[this.style(t)] * (.96 + this.rnd(p.id, t.id, k || 'g') * .12); },
  bestBuyout(t, role) { const my = App.state.teamId, bal = typeof Fin !== 'undefined' ? Fin.bal(t) : 50; return Math.max(0, ...App.db.teams.filter(x => x.id !== t.id && x.id !== my).flatMap(x => x.players.filter(p => p.role === role && !p.free).map(p => ({ p, c: Contract.of(p, x) }))).filter(({ c }) => c.buyout && !c.core && c.buyout <= bal * .6).map(({ p }) => p.ovr || 0)); },
  best(t, role, except) { return t.players.filter(x => x.role === role && x !== except).reduce((b, x) => Math.max(b, Contract.score(x, t)), 0); },
  bestOvr(t, role, except) { return t.players.filter(x => x.role === role && x !== except && !x.free).reduce((b, x) => Math.max(b, x.ovr || 0), 0); },
  level(t) { const v = G.ROLES.map(r => this.best(t, r)).filter(Boolean); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 70; },
  order(sty, t) {
    if (sty === 'develop') return (a, b) => (b.s + ((b.p.age || 25) <= 21 ? ((b.p.pa || 0) - (b.p.ca || 0)) * 6 : 0)) - (a.s + ((a.p.age || 25) <= 21 ? ((a.p.pa || 0) - (a.p.ca || 0)) * 6 : 0));
    if (sty === 'austerity') return (a, b) => b.s / Math.max(.3, Contract.pay(b.p, b.s, t.league)) - a.s / Math.max(.3, Contract.pay(a.p, a.s, t.league));
    return (a, b) => b.s - a.s;
  },
  // LCK 구단의 외국인 선수 (용병 비선호): 한 팀 1명 · 리그 전체 3명까지, OVR 80 이상이면서 그 포지션 선수(비었으면 FA 한국 선수)보다 8 이상 나을 때만, 그래도 12%
  //   (예전에는 경로마다 달라 업그레이드는 금지 · FA 15% · 사전 계약과 바이아웃은 제한이 없었다)
  importOk(t, p, k = '') {
    if (t.league !== 'LCK' || p.nation === 'South Korea' || !p.nation) return true;
    const imp = x => x.role !== 'COACH' && x.nation && x.nation !== 'South Korea';
    if (t.players.some(x => x !== p && imp(x))) return false;                                                       // 한 팀 1명
    if (App.db.teams.filter(x => x.league === 'LCK').reduce((s, x) => s + x.players.filter(y => y !== p && imp(y)).length, 0) >= 3) return false;   // 리그 전체 3명까지
    if ((p.ovr || 0) < 80) return false;
    // 비교 대상: 그 포지션 지금 선수, 비어 있으면 FA 시장의 가장 나은 한국 선수 (스토브 초반 빈자리에 용병이 몰리지 않게)
    const cur = this.bestOvr(t, p.role, p) || Math.max(0, ...((App.db.free || {}).players || []).filter(x => x.role === p.role && x.nation === 'South Korea').map(x => x.ovr || 0));
    if ((p.ovr || 0) < cur + 8) return false;
    return this.rnd(p.id, t.id, 'imp' + k) < .12;
  },
  // 이 팀과 이야기할 수 있나 (거절 · 용병) + 감당되나
  can(t, p, salary, today) { return !(typeof Persona !== 'undefined' && Persona.refuses(p, t, today)) && this.importOk(t, p) && this.affords(t, p, salary); },

  // ---------- 계약 쓰기 (Squad.apply는 나중에 한 번) ----------
  write(p, t, c) { Contract.put(p.id, { ...c, team: t.id }, (Player.find(p.id) || {}).t === t ? 'renew' : 'sign'); Contract.moveTo(p.id, t.id); },
  free(p) { Contract.moveTo(p.id, 'free'); delete Contract.st().contracts[p.id]; },
  deal(p, t, gen = 1, mode = 'fa') { return Deal.offer(p, t, gen, mode); },

  // ---------- 만료일: 재계약 or FA ----------
  expire(today) {
    let changed = false;
    this.ai().forEach(t => {
      // 코치: 대부분 1년 연장, 일부(헤드 코치 제외 · 3명 이상일 때)는 FA 코치 시장으로
      const goFA = [];
      (t.staff || []).forEach((p, i) => { const c = Contract.of(p, t); if (!c.end || Contract.due(c.end) >= today) return;
        if (i > 0 && t.staff.length - goFA.length >= 3 && typeof StaffC !== 'undefined' && this.rnd(p.id, c.end, 'cfa') < .35) { goFA.push(p); return; }
        const end = Contract.addYears(c.end, 1); Contract.put(p.id, { ...c, end }, 'auto'); p.contractEnd = end; });
      goFA.forEach(p => { delete Contract.st().contracts[p.id]; StaffC.move(p, t.id, null); this.post(`[FA] ${p.name} 코치, ${Sim.josa(t.short, '과', '와')} 계약 만료`, `${t.name}의 ${p.name} 코치가 재계약하지 않고 FA 코치 시장에 나왔습니다.`, null); });
      [...t.players, ...(t.cl || [])].forEach(p => {
        const c = Contract.of(p, t); if (!c.end || Contract.due(c.end) >= today) return;
        changed = true;
        // 1.1.0 공식 흐름 (js/stove.js): AI 구단은 실제 결과대로 재계약 · 결별
        const sv = typeof Stove !== 'undefined' ? Stove.verdict(p, t) : null;
        if (sv === 'stay') { Contract.put(p.id, { ...this.deal(p, t, 1, 'renew'), team: t.id }, 'renew'); return; }   // 그 자리 그대로 (2군은 2군)
        if (sv === 'leave') { this.free(p); if (p.level !== 'cl') Lapse.add(p, t); if (Contract.score(p, t) >= 65) this.post(`[FA] ${p.name}, ${Sim.josa(t.short, '과', '와')} 계약 만료 — FA 시장으로`, `${t.name}의 ${G.ROLE_KO[p.role] || ''} ${p.name}(${p.age || '-'}세)이(가) 재계약하지 않고 FA 시장에 나왔습니다.`, p.id); return; }
        if (p.made) { Contract.put(p.id, { ...c, end: Contract.addYears(c.end, 1 + (this.rnd(p.id, 'm') > .5 ? 1 : 0)) }, 'auto', true); return; }
        const s = Contract.score(p, t), cl = p.level === 'cl', top = !cl && s >= this.best(t, p.role, p) - 3, P0 = Persona.of(p);
        const stay = cur => Deal.rate(p, t, { ...cur, promise: cur.promise || 'none' }, 'renew') >= 1;   // 선수: 이 조건이면 남는가 (재계약 입장 포함)
        // 선수 옵션: 지금 조건 그대로 남을 만하면 행사 · 구단 옵션: 주전급이고 감당되면 행사
        if (c.option === 'player' && P0.tag !== 'career' && stay(c)) { Contract.put(p.id, { ...c, end: Contract.addYears(c.end, 1), option: null }, 'option', true); return; }
        if (c.option === 'team' && top && P0.tag !== 'career' && this.affords(t, p, c.salary)) { Contract.put(p.id, { ...c, end: Contract.addYears(c.end, 1), option: null }, 'option', true); return; }
        // 구단: 붙잡고 싶은가 + 돈이 되는가 / 선수: 표준 제안에 남는가 / 1군이 막힌 2군 유망주는 대체로 기회를 찾아 떠난다
        const one = P0.tag === 'oneclub' && P0.club === t.id, offer = this.deal(p, t, one ? 1 : this.gen(t, p, 'r'), 'renew');
        const afford = cl || one || this.affords(t, p, offer.salary);
        const keep = afford && (one || (cl ? (p.ovr || 0) >= 70 || this.rnd(p.id, 'k') < .45 : top ? this.rnd(p.id, 'k') < .8 : this.rnd(p.id, 'k') < .35));
        const blocked = cl && (p.ovr || 0) >= 76 && t.players.some(x => x.role === p.role && !x.sub && (x.ovr || 0) - (p.ovr || 0) >= 8);
        const ok = (one || stay(offer)) && P0.tag !== 'career' && !(blocked && this.rnd(p.id, c.end, 'blk') < .75 + P0.w.play * .2);
        if (!afford && !cl && s >= 75) p._capOut = t.id;
        if (keep && ok) {
          this.write(p, t, offer);
          if (s >= 75) this.post(`[오피셜] ${t.short}, ${Sim.josa(p.name, '과', '와')} 재계약`, `${Sim.josa(t.name, '이', '가')} ${G.ROLE_KO[p.role] || ''} ${Sim.josa(p.name, '과', '와')} 재계약했습니다. 계약은 ${Contract.label(offer)}까지입니다.`, p.id);
        } else {
          this.free(p); if (!cl) Lapse.add(p, t);
          if (blocked) this.post(`[FA] 유망주 ${p.name}, 1군 기회 찾아 FA 시장으로`, `${t.name} 2군의 ${G.ROLE_KO[p.role] || ''} ${p.name}(${p.age || '-'}세 · OVR ${p.ovr})이 1군 자리를 찾아 FA 시장에 나왔습니다.`, p.id);
          else if (s >= 65 || (cl && (p.ovr || 0) >= 74)) this.post(`[FA] ${p.name}, ${Sim.josa(t.short, '과', '와')} 계약 만료 — FA 시장으로`, `${t.name}의 ${G.ROLE_KO[p.role] || ''} ${p.name}(${p.age || '-'}세)이(가) ${p._capOut === t.id ? '구단 재정 사정으로' : keep ? '조건이 맞지 않아' : '재계약하지 않고'} FA 시장에 나왔습니다.`, p.id);
        }
      });
    });
    if (changed) Squad.apply();
  },

  // ---------- FA 제안 ----------
  // 제안 넣기: 이 팀의 표준 제안을 FA 제안 목록에 (며칠 유효)
  bidAdd(p, t, today, k = 'm') {
    const o = { ...this.deal(p, t, this.gen(t, p, k)), team: t.id, until: Store.addDays(today, 2 + Math.floor(this.rnd(p.id, 'u') * 3)) };
    (this.fa()[p.id] ||= []).push(o); this.deadline(p, today); this.buzz(p, t, today);
  },
  // 스토브: 주전보다 확실히 나은 FA가 감당되면 제안 (육성형은 21세 이하 유망주를 더 반긴다). 한 포지션 2명까지
  upgrade(t, sty, today) {
    if (this.rnd(t.id, today, 'upg') > (sty === 'contend' ? .35 : .25)) return false;
    const F = this.fa(), free = App.db.free.players;
    for (const role of G.ROLES) {
      if (t.players.filter(x => x.role === role).length >= 2 || (typeof Stove !== 'undefined' && Stove.incoming(t, role, today))) continue;
      const st = t.players.filter(x => x.role === role).sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0]; if (!st) continue;
      const c = free.filter(p => p.role === role && (p.ovr || 0) >= (st.ovr || 0) + ((st.ovr || 0) >= 85 ? 9 : sty === 'develop' && (p.age || 30) <= 21 ? 2 : 4) && !this.resting(p.id, today) && !(F[p.id] || []).some(o => o.team === t.id)
        && this.can(t, p, Deal.ask(p, t), today))
        .sort((a, b) => (b.ovr || 0) + Persona.likes(b, t) * 6 - (a.ovr || 0) - Persona.likes(a, t) * 6)[0];
      if (!c) continue;
      this.bidAdd(c, t, today);
      return true;
    }
    return false;
  },
  // 우승 도전 팀: FA에 쓸 만한 선수가 없으면 다른 AI 팀의 바이아웃 조항 선수를 바이아웃 금액에 데려온다 (선수 동의 = 계약 엔진)
  poach(t, g, today) {
    if (this.rnd(t.id, today, 'poach') > .3) return false;
    const my = App.state.teamId, M = Contract.st(), bal = typeof Fin !== 'undefined' ? Fin.bal(t) : 50;
    const cands = App.db.teams.filter(x => x.id !== t.id && x.id !== my && (x.league === t.league || ['LCK', 'LPL'].includes(t.league)))
      .flatMap(x => [...x.players, ...(x.cl || [])].filter(p => p.role === g.role && !p.free && !(M.contracts[p.id] && M.contracts[p.id].signed > Store.addDays(today, -90))).map(p => ({ p, x, s: Contract.score(p, t), c: Contract.of(p, x) })))
      .filter(({ p, s, c }) => !(typeof Stove !== 'undefined' && Stove.locked(p)) && c.buyout && !c.core && c.buyout <= bal * .6 && s > g.cur + 6 && this.importOk(t, p, 'po'))
      .map(x => ({ ...x, o: this.deal(x.p, t, 1.08) })).filter(x => this.affords(t, x.p, x.o.salary) && Deal.ok(x.p, t, x.o) && Deal.rate(x.p, t, x.o) >= Deal.rate(x.p, x.x, { ...x.c, promise: x.c.promise || 'none' }, 'renew'))   // 지금 팀보다 나은 조건이어야 응한다
      .sort((a, b) => b.s - a.s);
    const c = cands[0]; if (!c) return false;
    const fee = c.c.buyout;
    if (typeof Fin !== 'undefined') { Fin.add(t, 'transfer', -fee); Fin.add(c.x, 'transfer', fee); }
    this.write(c.p, t, c.o);
    this.post(`[오피셜] ${c.p.name}, 바이아웃으로 ${c.x.short} → ${t.short}`, `${Sim.josa(t.name, '이', '가')} ${c.x.name}의 ${G.ROLE_KO[g.role]} ${c.p.name}의 바이아웃 ${Player.money(fee)} 원을 지급하고 영입했습니다. ${t.short}의 ${G.ROLE_KO[g.role]} 공백을 메우기 위한 선택입니다.`, c.p.id);
    return true;
  },
  shop(today) {
    const stove = this.stove(today), free = App.db.free.players, F = this.fa();
    let changed = false;
    this.ai().forEach(t => {
      const n = r => t.players.filter(x => x.role === r).length, asked = r => Object.entries(F).some(([pid, os]) => os.some(o => o.team === t.id && (!o.until || o.until >= today)) && !Neg.held(Contract.st().neg[pid]) && (Player.find(pid) || { p: {} }).p.role === r);   /* 기한이 지난 제안 · 우리와 합의해 사인 대기 중인 선수에게 넣은 제안은 치지 않는다 (예전에는 그 제안이 계속 남아 AI가 빈자리를 영영 안 채웠다 — 베타 제보: 개막까지 GEN 2명) */
      const sty = this.style(t), lv = this.level(t), slack = { contend: 5, stable: 7, develop: 10, austerity: 12 }[sty];
      const gaps = G.ROLES.filter(r => n(r) < 2 && !asked(r) && !(typeof Stove !== 'undefined' && Stove.incoming(t, r, today))).map(role => ({ role, cur: this.best(t, role) })).map(g => ({ ...g, weak: g.cur > 0 && g.cur < lv - slack })).sort((a, b) => a.cur - b.cur);
      if (stove && this.upgrade(t, sty, today)) { changed = true; return; }
      const g = gaps[0]; if (!g) return;
      const empty = !g.cur;
      const VS = (Contract.st().vac ||= {}), vk = t.id + ':' + g.role; if (empty) VS[vk] ||= today; else delete VS[vk];
      const stale = empty && Fmt.daysBetween(VS[vk], today) >= (stove ? 28 : 14);
      if (!empty && !(g.weak && stove && t.players.length < 7 && this.rnd(t.id, today, 'shopw') < (sty === 'contend' ? .8 : sty === 'stable' ? .5 : .25)) && (t.players.length >= 6 || this.rnd(t.id, today, 'shop') > (stove ? .35 : .08))) return;
      if (!stove && !empty) return;
      const room = Club.wageRoom(t) + (empty ? 3 : 0) + (App.state.econV2 ? Club.budget(t) * .08 : 0);   // 1.1.0 새 커리어: AI 영입 여유 (예산 8%)
      const cands = free.filter(p => p.role === g.role && !this.resting(p.id, today) && !(F[p.id] || []).some(o => o.team === t.id)).map(p => ({ p, s: Contract.score(p, t) + (Persona.likes(p, t) ? 15 : 0), ask: Deal.ask(p, t) }))
        .filter(({ p, s, ask }) => s > g.cur + (g.cur >= 80 ? 9 : 4) && (s < 85 || (t.rep || 2) >= 3 || Persona.likes(p, t)) && ask <= room && this.importOk(t, p) && this.affords(t, p, ask))
        .sort(this.order(sty, t));
      const st = this.stoveOf(today);
      const late = !st || Fmt.daysBetween(st.start, today) >= { contend: 21, stable: 10, develop: 4, austerity: 6 }[sty];
      const bestFa = Math.max(0, ...cands.filter(x => !Persona.refuses(x.p, t, today)).map(x => x.p.ovr || 0));
      if (stove && (empty || g.weak) && sty === 'contend' && (!bestFa || bestFa < this.bestBuyout(t, g.role) - 5) && this.poach(t, g, today)) { changed = true; return; }   // FA가 없거나 확실히 처지면 바이아웃 선수
      const pick = stale || (empty && late && (t.cl || []).some(p => p.role === g.role)) ? null : cands.find(x => !Persona.refuses(x.p, t, today));
      // 우승 도전 팀: 시장에 나온 잉여 선수(이적료)가 FA 후보보다 확실히 나으면 그쪽을 산다 (0.3.26)
      if (stove && sty === 'contend' && (empty || g.weak) && typeof Surplus !== 'undefined' && Surplus.buyFor(t, g.role, ((pick && pick.p.ovr) || 0) + 4, today)) { changed = true; return; }
      if (pick) { this.bidAdd(pick.p, t, today); return; }
      if (empty) {
        const up = (t.cl || []).filter(p => p.role === g.role).sort((a, b) => (b.ca || 0) - (a.ca || 0))[0];
        if (up) { Contract.moveTo(up.id, t.id); changed = true; this.post(`${t.short}, 2군 ${up.name} 1군 콜업`, `${Sim.josa(t.name, '이', '가')} 비어 있던 ${G.ROLE_KO[g.role]} 자리에 2군 ${Sim.josa(up.name, '을', '를')} 올렸습니다.`, up.id); }
        else if (!stove || stale || (st && Fmt.daysBetween(st.start, today) >= 14)) {
          // 2군도 없으면 그 포지션 FA 중 감당되는 가장 나은 선수와 바로 계약 (주전 없이 공식전에 나가지 않게 — 이때는 용병 비선호를 따지지 않는다)
          const pool = free.filter(p => p.role === g.role && !Neg.held(Contract.st().neg[p.id])), fit = pool.filter(p => this.affords(t, p, Deal.ask(p, t)));
          const loc = x => t.league === 'LCK' && x.nation && x.nation !== 'South Korea' ? 1 : 0;   // LCK는 한국 선수 먼저
          const kor = pool.filter(x => !loc(x)), fitK = fit.filter(x => !loc(x));   // 한국 선수가 있으면 감당되는 한국 선수 → 가장 싼 한국 선수 → 그다음 용병
          const fb = fitK.length ? fitK.sort((a, b) => Contract.score(b, t) - Contract.score(a, t))[0] : kor.length ? kor.sort((a, b) => Deal.ask(a, t) - Deal.ask(b, t))[0] : (fit.length ? fit.sort((a, b) => Contract.score(b, t) - Contract.score(a, t)) : pool.sort((a, b) => Deal.ask(a, t) - Deal.ask(b, t)))[0];
          if (fb) { this.write(fb, t, this.deal(fb, t)); changed = true; this.post(`[오피셜] ${fb.name}, ${t.short} 입단`, `${Sim.josa(t.name, '이', '가')} 비어 있던 ${G.ROLE_KO[g.role]} 자리에 FA ${Sim.josa(fb.name, '을', '를')} 영입했습니다.`, fb.id); }
        }
      }
    });
    if (this.decide(today)) changed = true;
    if (changed) Squad.apply();
  },
  // ---------- FA의 선택: 결정일에 받은 제안 중 rate가 가장 높은 곳 ----------
  //   rate 0.9 미만은 받아들이지 않는다. FA로 오래 남을수록 눈높이가 내려간다 (2주 뒤부터 일주일에 0.02, 최저 0.7)
  floor(p, today) { const L = Lapse.of(p.id), since = L ? L.date : today, wk = Math.max(0, Fmt.daysBetween(since, today) - 14) / 7; return Math.max(.7, .9 - wk * .02); },
  decide(today) {
    const F = this.fa(), NG = Contract.st().neg, D = this.dls(); let changed = false;
    const ids = new Set([...Object.keys(F), ...Object.keys(NG).filter(k => NG[k].pending), ...Object.keys(D)]);
    [...ids].forEach(pid => {
      const offers = F[pid] || [], hit = Player.find(pid), S = NG[pid], mine = S && S.pending && S.bid;
      if (!hit || !hit.p.free) { delete F[pid]; delete D[pid]; if (S && S.pending) { S.pending = false; S.done = true; S.lost = true; } return; }
      if (!offers.length && !mine) { delete D[pid]; return; }
      if (Neg.held(S)) { delete F[pid]; delete D[pid]; return; }   // 우리와 합의해 사인 대기: 다른 팀 제안은 접는다
      const dl = this.deadline(hit.p, today);
      if (mine) this.nudge(hit.p, S, dl, today);
      if (dl >= today) { this.raise(hit.p, today); this.eve(hit.p, dl, today); return; }   // 결정일 당일까지는 기다린다 (그날 우리가 조건을 올리거나 합의할 수 있게). 예전에는 결정일이 시작되자마자 정해져 당일에 가 보면 이미 다른 팀과 계약해 있었다 — 베타 제보
      if (!mine && Lapse.waits(hit.p) && Lapse.of(pid).team === App.state.teamId) return;   // 이미 우리 제안을 받아 둔 선수는 기다리지 않고 약속한 결정일에 답한다 ('23일까지 답'이라더니 28일에 오던 문제)   // 만료 열흘: 원 소속팀(우리) 제안을 기다린다
      const p = hit.p, fl = this.floor(p, today);
      const ok = this.ranked(p).filter(({ o, u }) => { if (o.mine) return u >= fl; const t = App.db.teams.find(y => y.id === o.team); return t && u >= fl && (t.players.length < 6 || !t.players.some(y => y.role === p.role) || (t.players.length < 8 && this.need(t, p))) && t.players.filter(y => y.role === p.role).length < 2 && !Persona.refuses(p, t, today); });   // 그 자리 선수보다 확실히 나은 보강이면 로스터가 6명 이상이어도 유효 (0.3.26: 2군에서 올린 선수가 있다고 한화의 Kiin 제안이 계속 무효가 됐다)
      const o = ok.length ? ok[0].o : null, n = ok.length;
      delete F[pid]; delete D[pid];
      if (mine) {
        S.pending = false;
        if (o && o.mine) {
          S.done = true; S.deal = S.bid; S.hold = Store.addDays(today, Neg.HOLD);
          S.log.push({ who: 'agent', text: `선수가 ${n > 1 ? `${n}개 팀 제안을 놓고 고민한 끝에 ` : ''}${Sim.josa(Roster.team().short, '을', '를')} 택했습니다. 서류를 준비하겠습니다.\n\n(${S.hold.replace(/-/g, '.')}까지 계약서에 사인해 주세요)` });
          Inbox.push({ from: { name: `${Neg.agent(p).name} (${p.name} 에이전트)`, role: 'agent' }, subject: `${p.name}, 우리 팀을 택했다`, priority: 'todo', ctx: { pid, player: p.name },
            body: `${p.name} 측에서 연락이 왔습니다. ${n > 1 ? `${n}개 팀의 제안을 비교한 끝에 ` : ''}${Sim.josa(Roster.team().short, '을', '를')} 택했다고 합니다.\n\n${Neg.offerText(S.deal)}\n\n${S.hold.replace(/-/g, '.')}까지 계약서에 사인하지 않으면 합의는 무효가 됩니다.`,
            choices: [{ label: '계약서에 사인', act: 'negSign', reply: '계약서에 사인했습니다.' }, { label: '나중에', act: 'none', reply: '협상 창에서 사인할 수 있습니다.' }] });
          return;
        }
        S.done = true; S.lost = true;
        const wt = o && App.db.teams.find(x => x.id === o.team);
        const msg = wt ? `선수는 ${Sim.josa(wt.short, '을', '를')} 택했습니다. ${this.why(p, wt, S.bid, o)}` : '선수가 이번에는 어느 팀과도 계약하지 않기로 했습니다.';
        S.log.push({ who: 'agent', text: `죄송합니다. ${msg}` });
        Inbox.push({ from: { name: `${Neg.agent(p).name} (${p.name} 에이전트)`, role: 'agent' }, subject: `${p.name}, 다른 팀을 택했다`, priority: 'normal', ctx: { pid }, body: `${p.name} 측에서 연락이 왔습니다. 좋은 제안 감사하지만, ${msg}${n > 1 ? `\n\n${n}개 팀이 경쟁했습니다.` : ''}` });
        S._told = true;
      }
      if (!o) return;
      const best = App.db.teams.find(x => x.id === o.team), stove = this.stove(today);
      if ((p.ovr || 0) >= 80 && (best.rep || 2) <= 2 && (p.age || 25) >= 23 && Persona.of(p).w.play < .6 && this.rnd(pid, today, 'rest') < .55) {   // 높은 OVR 선수에게 약팀 제안만 왔다면 휴식을 택하기도 한다
        const nx = Schedule.events.find(e => e.kind === 'stove' && e.start > today), until = stove ? (nx ? nx.start : Store.addDays(today, 300)) : Store.addDays(today, 90);
        (Contract.st().rest ||= {})[pid] = until;
        this.post(`[FA] ${p.name}, 휴식 선언`, `FA ${Sim.josa(p.name, '이', '가')} ${ok.length}개 팀의 제안을 받았지만 원하는 조건이 아니라며 당분간 휴식하기로 했습니다. ${Fmt.dayLabel(until)}까지 다른 구단의 제안을 받지 않을 전망입니다.`, pid);
        return;
      }
      const t = best, { team, until, mine: _m, ...deal } = o; void team; void until; void _m;
      this.write(p, t, deal.salary ? deal : this.deal(p, t)); changed = true;
      const back = p._o && p._o.team === t.id;
      this.post(back ? `[오피셜] ${p.name}, ${t.short} 잔류` : `[오피셜] ${p.name}, ${t.short} 입단`,
        (back ? `FA ${Sim.josa(p.name, '이', '가')} 원 소속팀 ${Sim.josa(t.name, '과', '와')} 다시 계약했습니다.` : `FA ${Sim.josa(p.name, '이', '가')} ${Sim.josa(t.name, '과', '와')} 계약했습니다.`) + (n > 1 ? ` ${n}개 팀이 경쟁한 끝에 ${Sim.josa(t.short, '을', '를')} 택했습니다.` : ''), p.id);
      const neg = Contract.st().neg[pid], talking = !!(neg && !neg.signed && neg.mode === 'fa' && Fmt.daysBetween(neg.date, today) <= 14);
      const from = p._o && p._o.team ? App.db.teams.find(x => x.id === p._o.team) : null, myT = Roster.team();
      const shortl = Player.shortlist().includes(pid), rival = [t.id, from && from.id].some(id => id && Rivalry.isRival(id)), local = myT && [t, from].some(x => x && x.league === myT.league && x.id !== myT.id);
      if (!App.state.unemployed && !(neg && neg._told) && (talking || shortl || rival || local))
        Inbox.push({ from: { name: '스카우트 팀', role: 'coach' }, subject: `${p.name}, ${Sim.josa(t.short, '과', '와')} 계약${rival ? ' (라이벌)' : ''}`, priority: talking ? 'todo' : 'normal', link: 'portal-news', ctx: { pid },
          body: `${talking ? (neg.deal ? '합의했지만 사인하지 않았던 ' : '협상 중이던 ') : shortl ? '관심 목록에 있던 ' : rival ? '라이벌 구단 관련 소식입니다. ' : ''}${Sim.josa(p.name, '이', '가')} ${Sim.josa(t.name, '과', '와')} 계약했습니다.` });
      if (neg) { neg.done = true; neg.lapsed = true; }
    });
    return changed;
  },

  // ---------- AI 입찰 경쟁 (0.3.26) ----------
  //   결정일 전에 자기 제안이 1순위가 아니고 그 자리가 급하면(빈자리 · 확실한 보강) 제안을 올린다: 하루 한 번 +8%, 최대 2번
  //   상한 = 이 팀에서의 요구액 × 구단 성향 · 재정 (우승 도전 · 재정 5가 가장 높다). 감당되는 연봉 안에서만
  //   예전에는 처음 금액을 끝까지 고수해, 돈 많은 팀이 경쟁에서 밀리고 남은 선수(Morgan · Soboro급)로 빈자리를 채웠다 (베타 제보)
  CAP: { contend: 1.3, stable: 1.18, develop: 1.08, austerity: 1.04 },
  need(t, p) { const cur = this.bestOvr(t, p.role, p); return !cur || cur < (p.ovr || 0) - 3; },
  raise(p, today) {
    const L = this.fa()[p.id] || []; if (L.length + (this.offersFor(p).some(o => o.mine) ? 1 : 0) < 2) return;
    const R = this.ranked(p), top = R[0]; if (!top) return;
    L.forEach(o => {
      if (o === top.o || (o.raised || 0) >= 2 || o.lastRaise === today) return;
      const t = App.db.teams.find(x => x.id === o.team); if (!t || !this.need(t, p)) return;
      const cap = Deal.ask(p, t) * (this.CAP[this.style(t)] || 1.1) * (1 + Math.max(0, (t.fin || 2) - 3) * .05), nx = Contract.r1(Math.min(cap, o.salary * 1.08));
      if (nx <= o.salary + .05 || !this.affords(t, p, nx)) return;
      o.salary = nx; o.raised = (o.raised || 0) + 1; o.lastRaise = today;
    });
  },
  // ---------- FA 경쟁 정보 ----------
  rivals(pid) { return (this.fa()[pid] || []).length; },
  buzz(p, t, today) {
    const L = this.offersFor(p), n = L.length; if (n !== 2 && n !== 4) return;
    if (!this.near(p, L, 82)) return;
    if (!Engine.once(`buzz:${p.id}:${n}:${(Lapse.of(p.id) || {}).date || ''}`)) return;
    const names = L.map(o => (App.db.teams.find(x => x.id === o.team) || {}).short).filter(Boolean);
    this.post(`[루머] FA ${p.name}, ${n}개 구단 영입 경쟁`, `FA 시장에 나온 ${G.ROLE_KO[p.role] || ''} ${Sim.josa(p.name, '을', '를')} 두고 ${names.join(' · ')} 등 ${n}개 구단이 영입 경쟁을 벌이고 있다는 소식입니다. ${p.name} 측은 제안을 모두 들어 본 뒤 ${Fmt.dayLabel(this.deadline(p, today))} 무렵 결정할 것으로 알려졌습니다.`, p.id);
  },
  near(p, L, star) {
    const o = p.ovr || 0, my = Roster.team(); if (o >= star) return true; if (o < 75 || !my) return false;
    return L.some(x => x.mine || (App.db.teams.find(t => t.id === x.team) || {}).league === my.league) || Player.shortlist().includes(p.id);
  },
  eve(p, dl, today) {
    if (today !== dl) return;   /* 결정일 당일: 막판 저울질 소문 */
    const R = this.ranked(p); if (R.length < 2 || !this.near(p, R.map(x => x.o), 85) || !Engine.once('eve:' + p.id + dl)) return;
    const a = App.db.teams.find(x => x.id === R[0].o.team), b = App.db.teams.find(x => x.id === R[1].o.team); if (!a || !b) return;
    this.post(`[루머] ${p.name}, ${a.short} · ${b.short} 막판 저울질`, `FA ${Sim.josa(p.name, '이', '가')} 결정을 앞두고 있습니다. 업계에서는 ${Sim.josa(a.short, '과', '와')} ${Sim.josa(b.short, '이', '가')} 마지막까지 경쟁하고 있다고 전합니다. 이르면 내일 행선지가 정해질 전망입니다.`, p.id);
  },
  nudge(p, S, dl, today) {
    const R = this.ranked(p), top = R[0]; if (!top || top.o.mine) return;
    const t = App.db.teams.find(x => x.id === top.o.team); if (!t || (S.warned ||= {})[t.id]) return;
    S.warned[t.id] = today;
    const money = this.pay(p, top.o) > this.pay(p, S.bid) * 1.03;
    S.patience = Math.min(S.max, (S.patience || 0) + 1);
    S.log.push({ who: 'agent', text: `${t.short} 쪽에서 ${money ? '더 높은 금액을' : '좋은 조건을'} 제시해 왔습니다. 지금으로선 선수 마음이 그쪽으로 조금 기울어 있습니다. ${Fmt.dayLabel(dl)}에 결정하니 조건을 다시 보시려면 그 전에 말씀해 주세요.` });
    Inbox.push({ from: { name: `${Neg.agent(p).name} (${p.name} 에이전트)`, role: 'agent' }, subject: `${p.name}: 다른 구단이 ${money ? '더 높은 금액을' : '좋은 조건을'} 제시`, priority: 'todo', ctx: { pid: p.id, player: p.name },
      body: `${t.short} 쪽에서 ${money ? '우리보다 높은 금액을' : '선수가 끌릴 만한 조건을'} 제시했습니다. 지금으로선 선수 마음이 그쪽으로 조금 기울어 있습니다.\n\n선수는 ${Fmt.dayLabel(dl)}에 결정합니다. 그 전에 조건을 올려 다시 제안할 수 있습니다.`,
      choices: [{ label: '협상 창 열기', act: 'negOpen', reply: '협상 창을 열었습니다.' }, { label: '지금 조건 유지', act: 'none', reply: '지금 조건으로 결정을 기다립니다.' }] });
  },
  dls() { return (Contract.st().fadl ||= {}); },
  deadline(p, today = Clock.today()) {
    const D = this.dls(); if (D[p.id]) return D[p.id];
    const o = p.ovr || 0, r = this.rnd(p.id, today, 'dl'), stove = this.stove(today);
    let d = o >= 85 ? 7 + r * 7 : o >= 75 ? 4 + r * 4 : 2 + r * 2;
    if (!stove) d = Math.max(2, d / 2);
    return (D[p.id] = Store.addDays(today, Math.round(d)));
  },
  // 제안 하나의 연봉 (계약금은 연수로 나눠). 예전 세이브의 배수형 제안(mult)도 읽는다
  pay(p, o) { if (o.salary != null) return o.salary + (o.signing || 0) / (o.years || 1); const t = App.db.teams.find(x => x.id === o.team); return t ? (o.mult || 1) * Contract.pay(p, Contract.score(p, t), t.league) : 0; },
  // 제안 하나의 매력 = 계약 엔진 rate (우리 제안 · AI 제안 같은 저울)
  util(p, o) {
    const t = App.db.teams.find(x => x.id === o.team); if (!t) return -9;
    const sheet = o.salary != null ? o : { ...this.deal(p, t), salary: this.pay(p, o) };
    return Deal.rate(p, t, { ...sheet, promise: sheet.promise || 'none' }, 'fa');
  },
  offersFor(p) {
    const S = Contract.st().neg[p.id], list = [...(this.fa()[p.id] || [])];
    if (S && S.pending && S.bid) { list.push({ ...S.bid, team: App.state.teamId, mine: true }); const pl = typeof Stove !== 'undefined' && Stove.on() && Stove.rival(p, list); if (pl) list.push(pl); }   // 1.1.0: 공식 행선지 팀도 겨룬다 (js/stove.js rival)
    return list;
  },
  ranked(p) { return this.offersFor(p).map(o => ({ o, u: this.util(p, o) })).sort((a, b) => b.u - a.u); },
  // 우리가 요구액을 맞춘 제안: 경쟁이 없거나 압도적이면 바로, 아니면 결정일까지 비교
  bid(p, o) {
    const ai = this.fa()[p.id] || [];
    if (!ai.length && (p.ovr || 0) < 80) return 'now';
    const me = this.util(p, { ...o, team: App.state.teamId, mine: true }), best = Math.max(-9, ...ai.map(x => this.util(p, x)));
    if (ai.length && me - best >= .15) return 'now';
    this.deadline(p); return 'wait';
  },
  why(p, t, mineO, w) {
    const P = Persona.of(p);
    if (Persona.likes(p, t)) return P.favCoach.length && !P.fav.includes(t.id) ? '함께하고 싶은 코치가 있는 팀이라고 합니다.' : P.tag === 'oneclub' ? `${t.short}에서 커리어를 끝내고 싶다고 합니다.` : `${Sim.josa(t.short, '은', '는')} 선수에게 특별한 팀이라고 합니다.`;
    if (w && mineO && this.pay(p, w) > this.pay(p, mineO) * 1.04) return '연봉 조건이 더 좋았다고 합니다.';
    if (Persona.rank(t) < Persona.rank(Roster.team())) return '우승 가능성을 가장 크게 봤다고 합니다.';
    return '팀 분위기와 조건을 두루 따져 봤다고 합니다.';
  },
  resting(pid, today = Clock.today()) { const u = (Contract.st().rest || {})[pid]; return !!u && today < u; },
};
Engine.on(today => { if (!App.db.free) return; Market.expire(today); Market.shop(today); });

// 날짜 고정 기사(패치·시즌 결산)는 뉴스 탭을 안 열어도 그날 날짜로 남긴다
Engine.on(today => {
  const s = (App.state.newsSeen ||= {}), t = Roster.team();
  if (typeof Champions !== 'undefined' && Champions.meta) s['patch:' + Champions.meta.patch] ||= today;
  if (t) s[`recap:${t.id}:${Schedule.BASE}`] ||= today;
});
Engine.ACTS.negOpen = m => { if (m.ctx && m.ctx.pid) setTimeout(() => Neg.open(m.ctx.pid, (Contract.st().neg[m.ctx.pid] || {}).mode || 'fa'), 50); };
// (벤치에 묶인 1군급 선수 정리는 js/surplus.js — 잉여 선수 · 이적 요청 · 밀려난 주전을 이적료를 붙여 시장에 내놓는다)
