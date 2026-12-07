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
  buyCare(p) { const P0 = this.P(p), amb = ((p.attributes || {}).hidden || {}).ambition || 11; return P0 && P0.tag === 'abroad' ? .7 : amb >= 15 ? .5 : 0; },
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
    T.bonus = Math.min(.06, (o.bonus || []).reduce((x, k) => x + ((typeof Bonus !== 'undefined' && Bonus.RATE[k]) || .1) * .18, 0));   // 성과 보너스: 실제로 지급되니(js/bonus.js) 비율이 큰 보너스일수록 반긴다
    if (!o.core && !o.prot && o.buyout) { const sug = Contract.boSuggest(p, t, { salary: o.salary, end: Contract.addYears(Contract.seasonEnd(t), o.years) }); T.buyout = .02 + Math.max(0, Math.min(.05, (1 - o.buyout / sug) * .08)); }
    else { const bc = this.buyCare(p); T.buyout = bc && o.core ? -bc * .06 : 0; if (T.buyout < 0) why.push('buyout'); }
    T.team = ((t.rep || 2) - 3) * .02 * (1 + w.win);
    // 1.1.0 새 커리어: 우승을 바라는 선수가 하위권 팀과는 1년 계약이면 받아들이기 쉽다 (다음 해 다시 FA로 나갈 수 있어서)
    if (App.state.econV2 && mode !== 'renew' && o.years === 1 && w.win >= .4 && typeof Persona !== 'undefined' && Persona.rank(t) >= .5) { T.short = .05; if (T.years < 0) T.years = Math.max(T.years, -.02); }
    T.plan = typeof Stove !== 'undefined' ? Stove.weight(p, t) : 0;   // 1.1.0: 실제로 간 팀 +, 떠난 팀 · 다른 팀 − (모든 선수 같은 규칙)
    const hl = this.homeLg(p); T.home = hl && t.league === hl ? .04 * w.home : 0;   // 고향 리그 팀 제안에 조금 더 무게 (0.3.26: 해외 팀이 금액만 높다고 쉽게 데려가지 못하게)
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

// ---------- 재계약 입장 · 남을 마음 · 대화 거절 · 팀 매력 (계약 v2 2단계) ----------
//   선수 성향 재료(Persona.of: 가중치 · 꼬리표 · 친정 · 피하는 팀)는 그대로 쓰고, 판단은 여기서 한다
Object.assign(Deal, {
  STANCE: { early: ['조기 재계약 의향', 'g'], cond: ['조건부 잔류', 'n'], market: ['시장 평가 원함', 'w'], leave: ['떠날 생각', 'b'], retire: ['은퇴 · 병역 고민', 'w'] },
  REASON: { team: '팀 성적', play: '출전 기회', rel: '감독과 관계', money: '연봉', win: '우승 욕심', abroad: '해외 진출', military: '병역', age: '나이', loyal: '팀에 대한 애정', fav: '친정팀', core: '핵심 대우', promise: '지켜지지 않은 약속', title: '우승' },
  _st: {},
  // 재계약 입장: 매일 다시 본다 (팀 성적 · 출전 · 감독 관계 · 연봉 · 약속 · 우승이 바뀌면 입장도 바뀐다)
  stance(p, t) {
    if (!p || !t || p.free || p.role === 'COACH') return null;
    const key = p.id + '|' + t.id + '|' + Clock.today(); if (this._st[key] !== undefined) return this._st[key];
    if (Object.keys(this._st).length > 3000) this._st = {};
    const P = Persona.of(p), w = P.w, c = Contract.of(p, t), mkt = Contract.pay(p, Contract.score(p, t), t.league), yr = (c.end || Clock.today()).slice(0, 4);
    const rk = Persona.rank(t), rel = typeof Rel !== 'undefined' ? Rel.of(p.id) : 50, mine = t.id === App.state.teamId, age = p.age || 22;
    const neg = [], pos = [];
    let v = .55 + w.loyal * .45 + (G.rand(p.id + yr, 'stn') - .5) * .2;
    if (P.tag === 'oneclub' && P.club === t.id) { v += .5; pos.push('loyal'); }
    if (rk >= .6) { v -= .12 + w.win * .2; neg.push('team'); } else if (rk <= .2) { v += .08; pos.push('team'); }
    if ((p.sub || p.level === 'cl') && (p.ovr || 0) >= 72) { v -= .1 + w.play * .25; neg.push('play'); }
    if (mine && rel < 35) { v -= .2; neg.push('rel'); } else if (mine && rel >= 70) { v += .08; pos.push('rel'); }
    if ((c.salary || 0) < mkt * .8) { v -= .08 + w.money * .25; neg.push('money'); }
    if (w.win >= .55 && rk >= .4) { v -= .1; if (!neg.includes('team')) neg.push('win'); }
    if (P.tag === 'abroad') { v -= .12; neg.push('abroad'); }
    if (P.fav.length && !P.fav.includes(t.id)) { v -= .15; neg.push('fav'); }
    if (P.avoid && P.avoid.includes(t.id)) v -= .3;
    if (c.core) { v += .05; pos.push('core'); }
    // 사건: 지키지 않은 약속(경고 · 위반) · 올해 우승
    const broken = (App.state.promises || []).some(x => x.pid === p.id && (x.strikes || (x.over && x.broken)));
    if (broken) { v -= .2; neg.unshift('promise'); }
    const Y = String(Schedule.season ? Schedule.season() : Clock.year()), won = Object.entries(App.state.champs || {}).some(([id, w2]) => id.startsWith(Y + ':') && w2 === t.id);
    if (won) { v += .06 + w.win * .1; pos.push('title'); }
    const mil = typeof Life !== 'undefined' && Life.maxYears ? Life.maxYears(p) : null;
    const vb = (App.state.visionBroken || {})[p.id], burnt = mine && vb && Fmt.daysBetween(vb, Clock.today()) < 730;   // 비전 약속을 어긴 감독과는 2년 동안 재계약하지 않는다
    if (burnt && !neg.includes('promise')) neg.unshift('promise');
    let k = burnt ? 'leave' : v >= .85 ? 'early' : v >= .58 ? 'cond' : v >= .45 ? ((p.ovr || 0) >= 78 ? 'market' : 'cond') : 'leave';
    if ((mil != null && mil <= 0) || (age >= 30 && (p.ovr || 0) < 78)) { k = 'retire'; neg.unshift(mil != null && mil <= 0 ? 'military' : 'age'); }
    const cond = k === 'cond' ? (neg[0] === 'play' ? { promise: 'starter' } : neg[0] === 'money' || !neg.length ? { salary: Contract.r1(Math.max(mkt, c.salary || 0) * 1.1) } : neg[0] === 'rel' ? { rel: true } : { salary: Contract.r1(Math.max(mkt, c.salary || 0) * 1.05) }) : null;
    return (this._st[key] = { k, label: this.STANCE[k][0], cls: this.STANCE[k][1], why: (k === 'early' ? pos : neg).slice(0, 3).map(x => this.REASON[x]), cond, v });
  },
  // 계약이 끝날 때 이 팀에 남을 마음: 이 팀의 재계약 표준 제안에 만족하나 (재계약 입장 포함) — AI 재계약 · 우리 표준 조건 · 사전 계약 · 만료 뒤 기다림 모두 이것
  stays(p, t) {
    const P = Persona.of(p); if (!P || !t) return false;
    if (P.tag === 'oneclub' && P.club === t.id) return true;
    const o = this.offer(p, t, 1.03, 'renew');
    return this.rate(p, t, { ...o, promise: o.promise || 'none' }, 'renew') >= 1;
  },
  // 이 팀과는 이야기조차 하지 않는다 (이유 키 또는 null): 친정팀 복귀 우선 · 원클럽맨(스토브 30일) · 자기를 내보낸 팀(60일) · 고향 리그(45일) · 우승 지향 스타가 하위권 팀(30일)
  refuses(p, t, today = Clock.today()) {
    const P = Persona.of(p); if (!P || !t || Persona.likes(p, t)) return null;
    const stv = Schedule.events.find(e => e.kind === 'stove' && e.start <= today && today <= e.end), day = stv ? Fmt.daysBetween(stv.start, today) : 999;
    const sv = typeof Stove !== 'undefined' && Stove.refuses(p, t, today); if (sv) return sv;   // 1.1.0 공식 흐름: AI 구단은 실제 결과를 기다린다
    if (P.tag === 'oneclub' && P.club && P.club !== t.id && day < 30) return 'oneclub';
    if (P.avoid && P.avoid.includes(t.id) && day < 60) return 'avoid';
    const hl = this.homeLg(p);
    if (hl && t.league !== hl && P.w.home >= .45 && day < 45) return 'home';
    if (App.state.econV2) {   // 1.1.0 새 커리어: 우승권만 고집하는 건 OVR 90+. 85~89는 플레이오프도 어려운 최하위권만 거른다
      const ov = p.ovr || 0, rk = Persona.rank(t), wants = P.tag === 'win' || P.w.win >= .55;
      if (day < 30 && wants && ((ov >= 90 && rk >= .6) || (ov >= 85 && ov < 90 && rk >= .8))) return 'win';
    } else if ((p.ovr || 0) >= 85 && (P.tag === 'win' || P.w.win >= .55) && Persona.rank(t) >= .7 && day < 30) return 'win';
    return null;
  },
  // 팀 매력: 이 팀의 표준 FA 제안에 대한 만족도 (예전 Persona.appeal의 연봉 · 우승 · 리그 · 선호 구단 · 의리 저울을 계약 엔진으로)
  appeal(p, t) { const o = this.offer(p, t, 1, 'fa'); return this.rate(p, t, { ...o, promise: o.promise || 'none' }, 'fa'); },
});
if (typeof Persona !== 'undefined') {
  Persona.STANCE = Deal.STANCE; Persona.REASON = Deal.REASON;
  Persona.stance = (p, t) => Deal.stance(p, t);
  Persona.stays = (p, t) => Deal.stays(p, t);
  Persona.refuses = (p, t, today) => Deal.refuses(p, t, today);
  Persona.appeal = (p, t) => Deal.appeal(p, t);
}
