// 계약 엔진 (계약 v2, 0.4): 우리 구단과 AI 구단이 똑같이 쓰는 계약 판단
//   ask(p, t, mode)      이 팀에서 뛰려면 원하는 연봉 (팀마다 다르다: 명성 · 전력 · 리그 · 선호 구단 · 의리)
//   judge(p, t, o, ctx)  제안 하나에 대한 만족도 u와 합의 기준 need (조건별 값 terms)
//   offer(p, t, gen)     AI 구단의 표준 제안 조건표 (gen: 구단의 씀씀이)
//   rate(p, t, o, mode)  만족도 ÷ 기준 (1 이상이면 받아들일 만함) — FA가 여러 제안 중 고를 때 · AI 재계약 · 사전 계약 모두 이것
//   몸값 공식(Contract.pay · Fame.pay)은 그대로 쓴다
const Deal = {
  KIND: { tough: ['강경', 4, .03, .2], normal: ['무난', 5, 0, .3], kind: ['우호', 6, -.04, .4] }, // 이름 · 인내심 · 요구 기준 · 양보 폭
  agent(p) { return Neg.agent(p); },
  K(p) { return this.KIND[this.agent(p).kind]; },
  P(p) { return typeof Persona !== 'undefined' ? Persona.of(p) : null; },
  // ---------- 선수의 바람 ----------
  wants(p, t) {
    const r = k => G.rand(p.id, 'w' + k), T = t || (Player.find(p.id) || {}).t || {}, s = Contract.score(p, T), age = p.age || 22, P0 = this.P(p);
    const w = P0 ? { ...P0.w } : { money: .3 + r(1) * .35, play: .15 + r(2) * .25 + (s >= 70 ? .1 : 0), win: .15 + r(3) * .2 + (s >= 80 ? .15 : 0), home: (p.nation === 'South Korea' ? .3 : .15) + r(4) * .2, loyal: r(5) * .35 };
    const mx = typeof Life !== 'undefined' ? Life.maxYears(p) : null;
    const years = Math.max(1, Math.min(mx ?? 9, age >= 27 ? 2 + (r(6) > .5 ? 1 : 0) : age <= 20 ? 1 + (r(6) > .6 ? 1 : 0) : s >= 85 ? 2 : 1 + (r(6) > .4 ? 1 : 0)));
    return { w, years, opt: s >= 80 ? 'player' : s < 65 ? 'any' : 'none', role: p.sub ? 'rotation' : 'starter', s };
  },
  range(p, W) { const mx = typeof Life !== 'undefined' && Life.maxYears(p) != null ? Math.max(1, Math.min(3, Life.maxYears(p))) : 3; const pref = Math.min(mx, W.years); return { pref, lo: Math.max(1, pref - ((p.age || 22) >= 27 ? 0 : 1)), hi: Math.min(mx, pref + 1), mx }; },
  buyCare(p) { const P0 = this.P(p), amb = ((p.attributes || {}).hidden || {}).ambition || 11; return P0 && (P0.tag === 'career' || P0.tag === 'abroad') ? .7 : amb >= 15 ? .5 : 0; },
  homeLg(p) { return p.nation === 'South Korea' ? 'LCK' : p.nation === 'China' ? 'LPL' : null; },
  // ---------- 이 팀에서 원하는 연봉 ----------
  //   시장 연봉 × 에이전트 여유 × 시기 × 팀 사정(명문 할인 · 고향 리그 · 전력 · 커리어 · 선호 구단 · 피하는 팀 · 친정 · 의리) × 수상 경력
  ask(p, t, mode = 'fa', o = {}) {
    const W = this.wants(p, t), w = W.w, K = this.K(p), P0 = this.P(p), cur = o.cur || null;
    let a = Contract.pay(p, W.s, t.league) * (1 + K[2] * 3 + .12);
    if (o.phase === 'early') a *= 1.06; else if (o.phase === 'season') a *= .94;
    if (mode !== 'renew') a *= 1 - (typeof Fame !== 'undefined' ? Fame.discount(t, p) : 0);
    const hl = this.homeLg(p); if (hl && t.league !== hl) a *= 1 + w.home * .8;                                   // 익숙한 리그를 떠나려면 더 받아야
    const rk = typeof Persona !== 'undefined' ? Persona.rank(t) : .5;
    a *= 1 + w.win * .35 * (rk - .35);                                                                            // 우승 욕심만큼: 강팀은 덜, 약팀은 더
    if (mode !== 'renew' && w.win >= .4 && rk >= .5) a *= 1 + (w.win - .3) * .6 * rk;                             // 우승 지향 선수가 하위권으로 가려면 웃돈
    if (mode !== 'renew' && P0 && P0.tag === 'career' && (t.rep || 2) < 4) a *= 1.15;                            // 커리어 우선: 약팀이면 더
    const likes = typeof Persona !== 'undefined' && Persona.likes(p, t);
    if (likes) a *= .85;                                                                                          // 선호 구단 · 선호 코치
    if (P0 && P0.avoid && P0.avoid.includes(t.id)) a *= 1.3;                                                      // 자기를 내보낸 팀
    if (typeof Coach !== 'undefined' && Coach.has && Coach.has(t, 'network')) a *= .95;                           // 인맥왕 코치
    if (mode === 'renew') {
      a *= 1 - w.loyal * .15 - (typeof Fame !== 'undefined' ? Fame.franchise(p) : 0) * .01;                       // 재계약 의리 할인 + 프랜차이즈
      if (P0 && P0.tag === 'oneclub' && P0.club === t.id) a *= P0.cut;
      else if (cur && (p.age || 22) < 28) a = Math.max(a, cur.salary * 1.05);                                     // 젊은 선수는 연봉 삭감을 받지 않는다
    } else if (p._o && p._o.team === t.id) a *= 1 - w.loyal * .2;                                                // FA로 나왔다가 원 소속팀으로
    if (typeof Awards !== 'undefined' && Awards.best(p)) a *= 1 + Awards.bump(p);
    const tier = Contract.tier(p), fl = tier === 'first' ? Contract.MIN.first : Contract.MIN[tier] * (Contract.LG[t.league] || .8);
    return Contract.r1(Math.min(typeof Fame !== 'undefined' ? Fame.cap(t.league) : Infinity, Math.max(fl, a)));
  },
  // ---------- 판정 ----------
  //   ctx: { mode, ask(그 협상의 지금 요구액), rounds, pitchU, stance(재계약 입장) }
  judge(p, t, o, ctx = {}) {
    const W = this.wants(p, t), K = this.K(p), Y = this.range(p, W), w = W.w, why = [], T = {}, mode = ctx.mode || 'fa';
    const mul = o.prot && typeof Prospect !== 'undefined' ? Prospect.RAISE : 1, ask = ctx.ask || this.ask(p, t, mode);
    const money = (o.salary + (o.signing || 0) / (o.years || 1)) / ((ask || 1) * mul);
    T.salary = money; if (money < .97) why.push('money');
    if (o.prot) T.prot = .03;
    const out = o.years < Y.lo ? Y.lo - o.years : o.years > Y.hi ? o.years - Y.hi : 0; T.years = -out * .05; if (out) why.push('years');
    T.option = o.option === 'player' ? (W.opt === 'player' ? .08 : .04) : o.option === 'team' ? -(W.opt === 'player' ? .12 : W.opt === 'any' ? .01 : .05) : 0;
    if (o.option === 'team' && W.opt !== 'any') why.push('teamopt');
    if (W.opt === 'player' && o.option !== 'player') why.push('wantopt');
    const better = t.players.some(x => x !== p && x.role === p.role && !x.sub && Contract.score(x, t) > W.s + 3);
    if (W.role === 'starter' && W.s >= 65) { if (o.promise === 'starter') T.role = .06 + w.play * .1; else { T.role = -((o.promise === 'rotation' ? .06 : .03) + (better ? .08 : 0) + w.play * .05); why.push('role'); } }
    else T.role = o.promise === 'starter' || o.promise === 'rotation' ? .03 : 0;
    T.bonus = Math.min(.06, (o.bonus || []).length * .02);
    if (!o.core && !o.prot && o.buyout) { const sug = Contract.boSuggest(p, t, { salary: o.salary, end: Contract.addYears(Contract.seasonEnd(t), o.years) }); T.buyout = .02 + Math.max(0, Math.min(.05, (1 - o.buyout / sug) * .08)); }
    else { const bc = this.buyCare(p); T.buyout = bc && o.core ? -bc * .06 : 0; if (T.buyout < 0) why.push('buyout'); }
    T.team = ((t.rep || 2) - 3) * .02 * (1 + w.win);
    T.talk = Math.min(.04, (ctx.rounds || 0) * .01);
    T.pitch = ctx.pitchU || 0;
    const st = mode === 'renew' ? (ctx.stance !== undefined ? ctx.stance : typeof Persona !== 'undefined' ? Persona.stance(p, t) : null) : null; T.stance = 0;
    if (st) {
      if (st.k === 'early') T.stance = .06;
      else if (st.k === 'cond' && st.cond) { const met = st.cond.promise ? o.promise === 'starter' : st.cond.salary ? o.salary >= st.cond.salary : true; T.stance = met ? .04 : -.05; if (!met) why.push(st.cond.promise ? 'role' : 'money'); }
      else if (st.k === 'market') { T.stance = Player.days(p) > 0 ? -.08 : -.02; why.push('market'); }
      else if (st.k === 'leave') { T.stance = st.why.includes('출전 기회') && o.promise === 'starter' ? -.08 : -.25; why.push('leave'); }
      else if (st.k === 'retire') { T.stance = -.3; why.push('retire'); }
    }
    return { u: Object.values(T).reduce((a, b) => a + b, 0), money, need: 1 + K[2], why, st, terms: T };
  },
  rate(p, t, o, mode = 'fa', ctx = {}) { const R = this.judge(p, t, o, { ...ctx, mode }); return R.u / R.need; },
  // ---------- AI 구단의 표준 제안 ----------
  //   기간 · 옵션은 선수 바람에 맞추고, 주전이 될 선수면 주전 보장 · 핵심 플랜, 아니면 로테이션(바이아웃 80%)
  //   연봉 = 이 팀에서의 요구액 × gen (구단 씀씀이 · 경쟁 정도)
  offer(p, t, gen = 1, mode = 'fa') {
    const W = this.wants(p, t), Y = this.range(p, W), r = Market.rnd(p.id, t.id, 'o' + mode);
    const s = Contract.score(p, t), starter = p.level !== 'cl' && p.level !== 'academy' && s >= Market.best(t, p.role, p) - 3;
    const years = Y.pref, salary = Contract.r1(this.ask(p, t, mode, { cur: mode === 'renew' ? Contract.of(p, t) : null }) * gen);
    const o = { salary, years, end: Contract.addYears(Contract.seasonEnd(t), years), option: W.opt === 'player' && gen >= 1.05 ? 'player' : r < .15 && s < 78 ? 'team' : null, promise: starter && W.role === 'starter' && W.s >= 65 ? 'starter' : 'none', bonus: [], signing: 0 };
    o.core = starter; o.buyout = starter ? null : Market.rnd(p.id, t.id, 'bo') < .8 ? Contract.boSuggest(p, t, o) : null;
    return o;
  },
  // 이 팀에서 FA · 이적 제안이 이 선수에게 통하는가 (거절 사유 · 받아들일 만한 수준)
  ok(p, t, o, mode = 'fa') { return !(typeof Persona !== 'undefined' && Persona.refuses(p, t)) && this.rate(p, t, o, mode) >= .9; },
};
