// 계약 시스템 2단계 (0.3.15): 협상 엔진 · 에이전트 대사 · 비전 제시 · 사전 계약 · 관심 문의
//   예전: 제안을 점수 하나로만 보고 연봉 한 줄만 되받아쳐, 에이전트가 같은 말을 되풀이했다 (베타 피드백)
//   이제:
//   · 주고받기: 기간 · 옵션 · 역할 · 바이아웃 · 계약금이 서로 바뀐다. 에이전트가 완성된 역제안 조건표(A안)와 '지금 조건 그대로라면 연봉 얼마'(B안)를 내민다
//   · 인내심: 조건을 올려 오면 거의 깎이지 않고, 같은 조건 · 모욕적인 제안은 크게 깎인다
//   · 대사: 상황(첫인사 · 차이 · 지난번과 비교 · 조건별 불만 · 경쟁 구단 · 합의 · 결렬) × 에이전트 성격(강경 · 무난 · 우호)
//   · 비전 제시: 우승을 원하는 선수가 대화를 거절해도, 감독이 프로젝트를 제시해 문을 열 수 있다. 약속은 기록되고 못 지키면 대가가 있다
//   · 사전 계약: 계약 만료 90일 안의 다른 팀 선수와 미리 합의 → 만료 다음 날 합류 (AI 구단도 우리 선수에게 똑같이 한다)
//   · 관심 문의: 계약 중인 선수에 대해 구단 · 에이전트에 물어본다 (팔 생각 · 선수 관심 · 사전 계약 가능 시기). 같은 구단에 자주 물으면 그 구단이 불쾌해한다
(() => {
  if (typeof Neg === 'undefined') return;
  const M$ = v => Player.money(v), today = () => Clock.today();
  const R1 = v => Math.ceil(v * 10 - 1e-9) / 10;   // 역제안 연봉은 올림 (반올림으로 기준에 못 미치지 않게)

  // ================= 에이전트 대사 =================
  const pick = (arr, seed) => arr[Math.floor(G.rand(seed, 'ln') * arr.length) % arr.length];
  const L = {
    hi: { tough: ['{my} 측이군요. {p} 선수 에이전트 {a}({ag})입니다. 시간이 많지 않으니 본론부터 하죠.', '{a}입니다. {p} 선수 건이라면 조건부터 분명히 해 두겠습니다.'],
      normal: ['{my} 측 연락 감사합니다. {p} 선수 에이전트 {a}({ag})입니다.', '안녕하세요, {p} 선수를 맡고 있는 {a}({ag})입니다.'],
      kind: ['연락 주셔서 반갑습니다. {p} 선수 에이전트 {a}({ag})입니다. 좋은 이야기 나눴으면 합니다.', '{a}({ag})입니다. {p} 선수도 {my} 이야기를 반가워하더군요.'] },
    want: { tough: ['연봉 {ask} 원 아래로는 이야기하기 어렵습니다. 기간은 {y}년.', '최소 {ask} 원, {y}년입니다. 거기서 시작하죠.'],
      normal: ['연봉은 {ask} 원, 계약 기간은 {y}년 정도를 생각하고 있습니다.', '선수가 원하는 건 연봉 {ask} 원에 {y}년 계약입니다.'],
      kind: ['연봉은 {ask} 원 정도면 좋겠고, 기간은 {y}년을 생각하고 있습니다. 나머지는 함께 맞춰 보죠.', '{ask} 원, {y}년이면 선수도 기쁘게 사인할 겁니다.'] },
    role: ['주전으로 뛰는 것도 선수에게 중요합니다.', '출전 시간 이야기는 꼭 짚고 넘어가야 합니다.'],
    pre: ['계약이 {end}에 끝나는 건 알고 계시죠. 지금 팀과는 아직 정리된 게 없습니다. 조건이 좋으면 미리 약속할 수 있습니다.', '{end} 이후의 이야기라면 들어 보겠습니다. 다만 지금 팀에 알려지면 곤란하니 조용히 진행하죠.'],
    // 지난번 제안과 비교
    up: ['지난번보다 {d} 올리셨네요. 성의는 알겠습니다.', '조건을 올려 주신 건 선수에게 잘 전하겠습니다.', '{d} 올라온 건 의미가 있습니다.'],
    same: ['같은 조건을 다시 주셨네요. 이걸로는 달라지는 게 없습니다.', '지난번과 똑같은 제안입니다. 선수 측 생각도 그대로입니다.'],
    tweak: ['다른 조건을 손봐 주신 건 좋습니다.', '연봉 말고 다른 부분을 바꿔 주셨군요. 선수에게 의미가 있습니다.'],
    down: ['오히려 조건이 나빠졌습니다. 어떤 뜻인지 모르겠군요.', '지난번보다 낮은 제안입니다. 협상을 이어 가려는 건지 의문입니다.'],
    gap: {
      near: { tough: ['거의 다 왔습니다. 하지만 마지막 한 걸음은 그쪽 몫입니다.'], normal: ['거의 다 왔습니다. 조금만 더 맞춰 주시죠.', '차이가 크지 않네요.'], kind: ['정말 거의 다 왔어요. 조금만 더 힘써 주시면 됩니다.'] },
      mid: { tough: ['아직 차이가 있습니다.', '이 조건으로는 선수를 설득할 수 없습니다.'], normal: ['아직 몇 가지 차이가 있습니다.', '선수 측 입장을 정리해서 말씀드리겠습니다.'], kind: ['아직 거리가 좀 있지만 충분히 좁힐 수 있다고 봅니다.'] },
      far: { tough: ['솔직히 이 제안은 진지하게 받아들이기 어렵습니다.', '선수 가치를 너무 낮게 보시는군요. 이런 식이면 오래 못 갑니다.'], normal: ['차이가 꽤 큽니다. 선수가 실망할 것 같습니다.'], kind: ['음, 이 조건은 선수에게 전하기 조금 민망하네요.'] },
    },
    why: {
      money: ['연봉은 최소 {ask} 원은 돼야 합니다.', '연봉이 기대에 못 미칩니다 — {ask} 원 선은 맞춰 주셔야 합니다.'],
      years: ['기간은 {y}년을 원합니다.', '{y}년 계약이 선수에게 맞습니다.'],
      teamopt: ['구단 옵션은 선수에게 불리해서 받기 어렵습니다.'],
      wantopt: ['1년 연장 선택권은 선수가 갖고 싶어 합니다.', '+1년 선수 옵션을 넣어 주시면 좋겠습니다.'],
      role: ['주전 보장 없이는 선수가 망설입니다.', '출전 시간이 확실하지 않으면 어렵습니다.'],
      buyout: ['선수가 바이아웃 조항을 원합니다. 더 큰 무대로 갈 길은 열어 두고 싶어 합니다.'],
      market: ['선수가 시장 평가를 받아 보고 싶어 합니다. 그 마음을 돌릴 만한 조건이어야 합니다.'],
      leave: ['솔직히 선수가 떠날 생각이 큽니다. 마음을 돌리려면 확실한 무언가가 필요합니다.'],
      retire: ['선수가 은퇴를 고민 중입니다. 긴 계약은 부담스러워합니다.'],
    },
    propA: ['{sheet}이면 바로 사인하겠습니다.', '정리하면 {sheet}. 이 조건이면 됩니다.'],
    propB: ['지금 조건 그대로 가시려면 연봉을 {b} 원으로 맞춰 주셔야 합니다.', '아니면 다른 조건은 그대로 두고 연봉만 {b} 원으로 올려 주셔도 됩니다.'],
    rival: { tough: ['참고로 {teamS} 연봉 {v} 원을 제시했습니다.', '{team} 쪽은 이미 {v} 원을 불렀습니다. 서두르시는 게 좋을 겁니다.'], normal: ['다른 팀에서도 {v} 원 안팎의 제안이 와 있습니다.'], kind: ['다른 팀 제안도 있긴 하지만, 선수는 {my} 이야기를 먼저 듣고 싶어 합니다.'] },
    deal: { tough: ['좋습니다. 이 조건이면 받아들이죠. 서류를 보내 주십시오.'], normal: ['좋습니다. 이 조건이면 선수도 만족할 겁니다. 서류를 준비하겠습니다.', '선수와 통화했습니다. 이 조건으로 사인하겠다고 합니다.'], kind: ['정말 잘됐네요! 선수도 기뻐합니다. 서류 준비하겠습니다.'] },
    quit: { tough: ['여기까지 하죠. 시간 낭비입니다.'], normal: ['더 이야기해 봐야 서로 시간 낭비일 것 같습니다. 협상은 여기까지 하겠습니다.'], kind: ['아쉽지만 이번에는 여기까지인 것 같습니다. 다음에 좋은 인연이 있으면 좋겠네요.'] },
    patience: ['슬슬 인내심이 바닥나고 있습니다.', '다음 제안이 마지막 기회라고 생각해 주십시오.'],
  };
  const fill = (s, x) => s.replace(/\{(\w+)\}/g, (m, k) => x[k] ?? m);
  const sheetText = o => [`연봉 ${M$(o.salary)} 원`, `${o.years}년${o.option ? ` + ${Contract.OPT[o.option]}` : ''}`, o.promise && o.promise !== 'none' ? Contract.PROMISE[o.promise] : '', o.prot ? '유망주 보호' : o.core ? '핵심 플랜' : o.buyout ? `바이아웃 ${M$(o.buyout)} 원` : '', o.signing ? `계약금 ${M$(o.signing)} 원` : ''].filter(Boolean).join(' · ');
  const say = (p, S, key, x = {}) => { const A = Neg.agent(p), src = L[key]; const arr = Array.isArray(src) ? src : src[A.kind] || src.normal; return fill(pick(arr, p.id + S.date + key + S.rounds + (S.log || []).length), x); };

  // ================= 선수 조건표 · 판정 =================
  // 계약 기간 허용 범위: 선호 ±1년 (병역 기한 · 3년 상한 안). 범위 안이면 감점 없음
  const yrsRange0 = (p, W) => { const mx = typeof Life !== 'undefined' && Life.maxYears(p) != null ? Math.max(1, Math.min(3, Life.maxYears(p))) : 3; const pref = Math.min(mx, W.years); return { pref, lo: Math.max(1, pref - ((p.age || 22) >= 27 ? 0 : 1)), hi: Math.min(mx, pref + 1), mx }; };
  const yrsRange = (p, W) => Deal.range(p, W), buyCare = p => Deal.buyCare(p);
  // 바이아웃을 원하는 선수: 야망이 크거나 커리어 우선 · 해외 진출 의향
  const buyCare0 = p => { const P = typeof Persona !== 'undefined' ? Persona.of(p) : null, amb = ((p.attributes || {}).hidden || {}).ambition || 11; return P && (P.tag === 'career' || P.tag === 'abroad') ? .7 : amb >= 15 ? .5 : 0; };
  // 판정 · 선수의 바람: 계약 엔진(js/deal.js) 그대로 — 우리 팀 기준. AI 구단도 같은 함수로 판단한다 (0.4)
  Neg.wants = function (p) { return Deal.wants(p, Roster.team()); };
  Neg.judge = function (p, S, o) {
    const R = Deal.judge(p, Roster.team(), o, { mode: S.mode === 'renew' ? 'renew' : 'fa', ask: S.ask, rounds: S.rounds, pitchU: S.pitchU });
    // 비전으로 마음을 돌린 계약은 2년까지: 선수는 약속이 지켜지는지 보고 다시 정하고 싶어 한다
    if (S.pitches && Object.values(S.pitches).some(x => x.ok) && o.years > 2) { R.u -= .15; R.terms.vision = -.15; if (!R.why.includes('years')) R.why.push('years'); }
    return R;
  };



  // 이 조건표에서 합의에 필요한 연봉 (다른 조건은 그대로)
  // 지금 조건표 기준으로 실제 필요한 연봉 (화면의 '에이전트 요구'): 다른 조건을 맞추면 내려가고, 모자라면 올라간다
  Neg.needSalary = (p, S, o) => { if (!S.ask) return 0; const R = Neg.judge(p, S, o), mul = o.prot && typeof Prospect !== 'undefined' ? Prospect.RAISE : 1; return Math.max(.1, R1(o.salary + (R.need - R.u) * S.ask * mul)); };
  const salaryFor = (p, S, o, margin = .012) => { const R = Neg.judge(p, S, o), mul = o.prot && typeof Prospect !== 'undefined' ? Prospect.RAISE : 1; return R1(Math.max(o.salary, o.salary + (R.need + margin - R.u) * S.ask * mul)); };
  // 에이전트 역제안: A안 — 선수가 원하는 조건으로 고친 조건표, B안 — 우리 조건 그대로 + 필요한 연봉
  const counterOf = (p, S, o) => {
    const W = Neg.wants(p), Y = yrsRange(p, W), st = S.mode === 'renew' && typeof Persona !== 'undefined' ? Persona.stance(p, Roster.team()) : null;
    const a = { ...o, bonus: [...(o.bonus || [])] };
    if (a.years < Y.lo || a.years > Y.hi) a.years = Y.pref;
    const vis = S.pitches && Object.values(S.pitches).some(x => x.ok); if (vis && a.years > 2) a.years = 2;   // 비전 계약은 2년까지
    if (W.opt === 'player' && a.option !== 'player') a.option = 'player'; else if (a.option === 'team' && W.opt !== 'any') a.option = null;
    if ((W.role === 'starter' && W.s >= 65) || (st && st.cond && st.cond.promise)) a.promise = 'starter';
    if (buyCare(p) && a.core && !a.prot) { a.core = false; a.buyout = Contract.boSuggest(p, Roster.team(), { salary: a.salary, end: Contract.addYears(Contract.seasonEnd(Roster.team()), a.years) }); }
    a.salary = salaryFor(p, S, a); if (st && st.cond && st.cond.salary) a.salary = Math.max(a.salary, st.cond.salary);
    const b = { ...o, bonus: [...(o.bonus || [])] }; if (vis && b.years > 2) b.years = 2; b.salary = salaryFor(p, S, b); if (st && st.cond && st.cond.salary) b.salary = Math.max(b.salary, st.cond.salary);
    const same = a.years === b.years && a.option === b.option && a.promise === b.promise && a.core === b.core;
    return { a, b: same ? null : b };
  };

  // ================= 제안 → 에이전트 답 (예전 Neg.offer 대체) =================
  Neg.offer = function (p, S, o) {
    const A = this.agent(p), K = this.KIND[A.kind], R = this.judge(p, S, o), my = Roster.team();
    S.rounds++;
    S.log.push({ who: 'me', text: this.offerText(o) });
    const eff = o.salary + (o.signing || 0) / o.years, prev = S.lastEff, prevU = S.lastU;
    S.lastEff = eff; S.lastU = R.u;
    if (R.u >= R.need && (S.mode === 'fa') && (S.pending || Market.bid(p, o) === 'wait')) {
      const up = !S.pending; S.pending = true; S.bid = o; S.date = today();
      const dl = Market.deadline(p), n = Market.rivals(p.id);
      S.log.push({ who: 'agent', text: up ? `좋은 조건입니다. 다만 선수가 ${n ? `다른 팀 ${n}곳의 제안도 받아 둔 상태라` : '다른 팀 이야기도 들어 보고 싶어 해서'} 함께 검토하겠습니다. ${Fmt.dayLabel(dl)}까지 답을 드리겠습니다.\n\n(그 전에 조건을 올려 다시 제안할 수 있습니다)` : `수정 조건 잘 받았습니다. 선수에게 전달하겠습니다. 결정은 ${Fmt.dayLabel(dl)}입니다.` });
      return 'wait';
    }
    if (R.u >= R.need) {
      S.done = true; S.deal = o; S.hold = Store.addDays(today(), this.HOLD); S.counter = null;
      S.log.push({ who: 'agent', text: say(p, S, 'deal') + `\n\n(${S.hold.replace(/-/g, '.')}까지 계약서에 사인해 주세요. 그때까지는 다른 팀과 계약하지 않습니다)` });
      return 'deal';
    }
    // 인내심: 모욕적인 제안 −2, 조건을 올려 오면 그대로(단, 6번째 제안부터는 −1), 같거나 낮추면 −1
    const gap = R.need - R.u, improved = prevU != null && R.u > prevU + .012;
    const cost = gap > .25 ? 2 : improved && S.rounds < 6 ? 0 : 1;
    S.patience -= cost;
    if (S.patience <= 0) {
      S.cool = Store.addDays(today(), 7); S.counter = null;
      if (S.mode === 'transfer') { const b = Transfer.open$(p.id); if (b) b.status = 'rejected'; }
      S.log.push({ who: 'agent', text: say(p, S, 'quit') + '\n\n(7일 동안 다시 협상할 수 없습니다)' });
      if (Player.isMine(Player.find(p.id).t)) { const m = World.morale(); m[p.id] = (m[p.id] || 0) - 2; }
      return 'quit';
    }
    // 양보: 조건을 올려 오면 에이전트도 요구를 낮춘다 (성격별 폭). 강경한 에이전트는 모욕적인 제안에 요구를 올린다
    const mul = o.prot && typeof Prospect !== 'undefined' ? Prospect.RAISE : 1, a = S.ask * mul;
    if (eff < a) { const k = K[3] * (improved ? 1 : prev == null ? .7 : .35); S.ask = Contract.r1(Math.max(eff / mul, (a - (a - eff) * k) / mul)); }
    if (gap > .25 && A.kind === 'tough') S.ask = Contract.r1(S.ask * 1.03);
    const C = counterOf(p, S, o); S.counter = C.a; S.counterB = C.b;
    // 대사: 지난번과 비교 → 차이 → 조건별 불만(최대 2개) → 경쟁 구단 → 역제안
    const lines = [];
    if (prev != null) lines.push(eff > prev + .05 ? say(p, S, 'up', { d: M$(Contract.r1(eff - prev)) + ' 원' }) : eff < prev - .05 ? say(p, S, 'down') : improved ? say(p, S, 'tweak') : say(p, S, 'same'));
    { const gk = gap > .25 ? 'far' : gap > .08 ? 'mid' : 'near'; lines.push(pick(L.gap[gk][A.kind] || L.gap[gk].normal, p.id + S.rounds + 'gp')); }
    const W = this.wants(p), st = R.st;
    R.why.filter((k, i, a2) => a2.indexOf(k) === i && L.why[k] && !(k === 'money' && C.b)).slice(0, 2).forEach(k => lines.push(fill(pick(L.why[k], p.id + k + S.rounds), { ask: M$(C.b ? C.b.salary : C.a.salary), y: yrsRange(p, W).pref })));
    if (S.mode === 'fa' && S.rounds % 2 === 1) { const r = rivalBest(p); if (r) lines.push(fill(pick(L.rival[A.kind], p.id + S.rounds + 'rv'), { team: r.t.short, teamS: Sim.josa(r.t.short, '이', '가'), v: M$(A.kind === 'normal' ? Math.max(1, Math.round(r.v)) : r.v), my: my.short })); }
    lines.push(fill(pick(L.propA, p.id + S.rounds + 'pa'), { sheet: sheetText(C.a) }));
    if (C.b) lines.push(fill(pick(L.propB, p.id + S.rounds + 'pb'), { b: M$(C.b.salary) }));   // 두 안은 아래 '에이전트 역제안' 카드에도 정리된다
    if (S.patience <= 1) lines.push(pick(L.patience, p.id + S.rounds + 'pt'));
    S.log.push({ who: 'agent', text: lines.filter(Boolean).join('\n'), counter: true });
    void st;
    return 'counter';
  };
  // AI 구단 제안도 선수가 받아들일 만한지 같은 기준으로 본다 (계약 v2 3단계): 선수의 최저선 = 시장 연봉 × 리그 · 우승 웃돈 × (1 − 양보 폭)
  Neg.aiAccepts = function (p, t, o) { return Deal.rate(p, t, { ...o, promise: o.promise || 'none' }) >= .9; };   // (예전 호출 호환)

  // 경쟁 구단 최고 제안 (FA): 실제로 들어와 있는 AI 제안
  const rivalBest = p => { const L2 = (Market.fa()[p.id] || []).map(o => ({ t: App.db.teams.find(x => x.id === o.team), v: Contract.r1(Market.pay(p, o)) })).filter(x => x.t).sort((a, b) => b.v - a.v); return L2[0] || null; };
  Neg.rivalBest = rivalBest;

  // ================= 협상 시작: 첫인사 새로 쓰기 · 비전 제시 상태 =================
  const sess0 = Neg.session.bind(Neg);
  Neg.session = function (p, mode) {
    const before = Contract.st().neg[p.id], S = sess0(p, mode);
    if (S === before || S.v2) return S;
    S.v2 = true; S.pitches = { ...((Pitch.open(p) || {}).pitches || {}) }; S.pitchU = (Pitch.open(p) || {}).u || 0;
    const A = this.agent(p), W = this.wants(p), my = Roster.team(), t = (Player.find(p.id) || {}).t;
    if (S.refused) { if (S.refused === 'win') S.log[0].text += '\n\n(우승 가능성을 걱정하는 선수입니다. 아래 「비전 제시」로 프로젝트를 설득해 볼 수 있습니다)'; return S; }
    const head = say(p, S, 'hi', { p: p.name, a: A.name, ag: A.agency, my: my.short });
    // 예전 첫인사에서 상황 설명(남은 기간 · 입장 · 명문 할인 · 수상 경력)만 살리고, 요구 조건 문장은 새로 쓴다
    const body = (S.log[0].text.split('\n\n')[1] || '').replace(/연봉은 최소 .*?생각하고 있습니다\.( 주전으로 뛰는 것도 중요합니다\.)?/, '').replace(/바이아웃 조항 이야기는 들었습니다\. 선수도 [^.]*\. /, mode === 'transfer' ? '바이아웃 조항 이야기는 들었습니다. ' : '').trim();
    const pre = mode === 'pre' ? fill(pick(L.pre, p.id + 'pre'), { end: Fmt.dayLabel(Contract.of(p, t).end || today()) }) + ' ' : '';
    const want = say(p, S, 'want', { ask: M$(S.ask), y: yrsRange(p, W).pref }) + (W.role === 'starter' && W.s >= 65 ? ' ' + pick(L.role, p.id + 'rl') : '');
    let rv = ''; if (mode === 'fa') { const r = rivalBest(p); if (r) rv = '\n\n' + fill(pick(L.rival[A.kind], p.id + 'rv0'), { team: r.t.short, teamS: Sim.josa(r.t.short, '이', '가'), v: M$(A.kind === 'normal' ? Math.max(1, Math.round(r.v)) : r.v), my: my.short }); }
    S.log[0].text = `${head}\n\n${pre}${body ? body + ' ' : ''}${want}${S.pitchU ? '\n\n감독님이 말씀하신 계획은 선수도 잘 들었습니다.' : ''}${rv}`;
    return S;
  };
  // 사인: 사전 계약은 지금 계약하지 않고 약속만 기록 · 비전 약속 기록
  const fin0 = Neg.finish.bind(Neg);
  Neg.finish = function (p, t, S, mode) {
    if (mode === 'pre') return Pre.agree(p, t, S);
    const ok = fin0(p, t, S, mode);
    if (ok) Pitch.record(p, S);
    return ok;
  };
  const can0 = Neg.can.bind(Neg);
  Neg.can = function (p, mode) {
    if (mode === 'pre') { if (App.state.unemployed) return can0(p, 'fa'); const w = Pre.why(p); if (w) return w; const S = Contract.st().neg[p.id]; if (S && S.cool && S.cool > today()) return `협상이 결렬됐습니다. ${S.cool.replace(/-/g, '.')}부터 다시 협상할 수 있습니다.`; return null; }
    if (mode === 'renew') { const x = (App.state.preAI || {})[p.id]; if (x) return `${p.name}${Sim.josa(p.name, '은', '는').slice(p.name.length)} 이미 ${(App.db.teams.find(t => t.id === x.team) || {}).short || '다른 팀'}과 사전 계약에 합의했습니다. 계약이 끝나면 떠납니다.`; }
    return can0(p, mode);
  };

  // ================= 비전 제시 =================
  const Pitch = {
    st() { return (App.state.pitch ||= {}); },
    open(p) { const x = this.st()[p.id]; return x && x.team === App.state.teamId && x.until >= today() ? x : null; },
    // 카드별 감독 대사 · 에이전트 반응 (통함 / 선수가 신경 쓰는 부분이 아님 / 믿기 어려움)
    TALK: {
      core: { me: '{p} 선수를 우리 팀의 중심으로 만들겠습니다. 경기 운영도, 밴픽도 선수를 기준으로 짭니다.',
        ok: ['에이스 대우라는 말에 선수 눈빛이 달라졌습니다. 진지하게 생각해 보겠답니다.', '선수는 팀의 중심이 되는 걸 원해 왔습니다. 그 약속이라면 이야기가 달라집니다.'],
        fit: ['선수가 바라는 건 그쪽이 아닌 것 같습니다. 중심이 되는 것보다 다른 걸 더 봅니다.'], cred: ['같은 포지션에 더 좋은 선수가 있는데 팀의 중심이라는 말을 믿기는 어렵다고 합니다.', '말씀은 좋지만, 지금 팀 사정으로는 그 약속이 와닿지 않는다고 합니다.'] },
      partners: { me: '{mates} 함께 뜁니다. 이 선수들과 같은 팀이면 어떤 그림이 나올지 생각해 보십시오.',
        ok: ['그 이름들은 선수에게도 크게 와닿았습니다. 함께 뛰는 그림을 그려 보는 것 같습니다.', '선수가 그 동료들을 높게 평가합니다. 이야기가 달라질 수 있겠네요.'],
        fit: ['동료가 누군지는 선수에게 큰 기준이 아닌 것 같습니다.'], cred: ['솔직히 그 라인업으로 우승을 다투기는 어렵다고 봅니다.', '좋은 선수들이지만 선수가 기대하는 수준과는 거리가 있다고 합니다.'] },
      title: { me: '2년 안에 우승에 도전하는 팀을 만들겠습니다. 그 중심에 {p} 선수가 있어야 합니다.',
        ok: ['우승이라는 말에 선수가 크게 반응했습니다. 감독님 계획을 믿어 보겠답니다.', '선수가 가장 원하는 게 우승입니다. 그 약속이라면 진지하게 듣겠습니다.'],
        fit: ['선수는 당장의 우승보다 다른 걸 더 중요하게 봅니다.'], cred: ['지금 전력과 구단 사정을 보면 2년 안에 우승은 어렵다고 봅니다. 약속만으로는 부족합니다.', '감독님 말씀을 믿고 싶지만, 아직은 근거가 부족하다고 합니다.'] },
      growth: { me: '{p} 선수에게 충분한 출전 기회를 주겠습니다. 여기서 한 단계 더 성장할 수 있습니다.',
        ok: ['출전 기회가 선수에게는 제일 중요합니다. 그 약속이면 마음이 움직일 겁니다.', '선수가 더 성장하고 싶어 합니다. 좋은 제안이네요.'],
        fit: ['선수는 이미 경험이 많아서 성장 이야기보다는 다른 조건을 봅니다.'], cred: ['같은 포지션 경쟁이 치열한데 출전을 보장한다는 말은 믿기 어렵다고 합니다.'] },
      sacrifice: { me: '{p} 선수, 우리는 올해 우승을 노립니다. 그러려면 모두가 조금씩 양보해야 합니다. 연봉을 함께 낮춰 주시면, 그만큼 우승할 수 있는 선수단을 지키겠습니다.',
        ok: ['선수가 우승을 위해서라면 양보하겠다고 합니다. 대신 약속은 꼭 지켜 달라고 합니다.', '쉽지 않은 결정이지만, 선수도 이 팀으로 우승하고 싶어 합니다. 받아들이겠답니다.'],
        fit: ['선수는 우승보다 자기 몫을 더 중요하게 봅니다. 연봉 양보는 어렵다고 합니다.'], cred: ['솔직히 이 전력으로 올해 우승을 장담하긴 어렵다고 봅니다. 연봉을 깎을 이유가 없다고 합니다.'] },
      playoff: { me: '이번 시즌 우리는 플레이오프에 갑니다. {p} 선수가 그 자리에 함께 있어야 합니다.',
        ok: ['플레이오프라면 선수도 납득합니다. 약속만 지켜 주신다면요.', '선수는 큰 무대에서 뛰고 싶어 합니다. 플레이오프 약속이면 이야기가 됩니다.'],
        fit: ['선수는 플레이오프보다 다른 조건을 더 봅니다.'], cred: ['솔직히 지금 전력으로 플레이오프는 장담하기 어렵다고 봅니다.', '작년 성적을 보면 그 약속은 믿기 어렵다고 합니다.'] },
      project: { me: '우리는 새 팀을 만드는 중입니다. {p} 선수가 그 첫 번째 퍼즐이 되어 주십시오.',
        ok: ['새 팀을 처음부터 함께 만든다는 이야기에 선수가 관심을 보였습니다.', '선수가 감독님 계획에 흥미를 느낍니다. 이야기를 더 들어 보겠답니다.'],
        fit: ['선수는 리빌딩 팀보다는 당장 결과를 낼 수 있는 팀을 원합니다.'], cred: ['감독님 이름만으로는 그 계획을 믿기 어렵다고 합니다.'] },
    },
    cards(p, mode) {
      const my = Roster.team(), P = Persona.of(p), w = P.w, amb = (((p.attributes || {}).hidden || {}).ambition || 11) / 20, rep = ((App.state.manager || {}).reputation || 40) / 100;
      const mates = [...my.players].filter(x => x.id !== p.id && x.role !== p.role && x.role !== 'COACH').sort((a, b) => (b.ovr || 0) - (a.ovr || 0)).slice(0, 2);
      const bestHere = !my.players.some(x => x.id !== p.id && x.role === p.role && (x.ovr || 0) > (p.ovr || 0) + 1);
      const avgMate = mates.length ? mates.reduce((s, x) => s + (x.ovr || 70), 0) / mates.length : 70, rk = Persona.rank(my), young = (p.age || 22) <= 22;
      // 남발 제한: 아직 지키는 중인 비전 약속이 많을수록 설득력이 떨어진다 ('말만 많은 감독') — 약속 하나당 −12%, 최저 40%
      const ids = new Set([...my.players, ...(my.cl || [])].map(x => x.id)), act = (App.state.promises || []).filter(x => !x.over && ids.has(x.pid) && (x.src === 'vision' || x.vision)).length, ov = Math.max(.4, 1 - act * .12);
      const E = !!App.state.econV2, L0 = [
        { k: 'core', label: '팀의 중심으로 만들겠다', sub: bestHere ? '에이스 대우 · 주전 보장 약속' : '이 포지션에 더 좋은 선수가 있어 설득력이 떨어집니다', fit: w.win * .3 + w.play * .5 + amb * .4, cred: bestHere ? .95 : .35 },
        { k: 'partners', label: mates.length ? `${Sim.josa(mates.map(x => x.name).join(' · '), '과', '와')} 함께 뛴다` : '좋은 동료들과 함께 뛴다', sub: '이미 함께하는 핵심 선수 (떠나보내면 약속 위반)', fit: w.win * .9 + .1, cred: Math.max(.1, Math.min(1, (avgMate - 70) / 22)), mates: mates.map(x => x.id) },
        { k: 'title', label: '2년 안에 우승에 도전하겠다', sub: '두 시즌 안에 리그 3위 안 (못 지키면 선수 신뢰 ↓)', fit: w.win * 1.1, cred: Math.max(.15, Math.min(1, rep * .6 + (1 - rk) * .5)) },
        { k: 'growth', label: '출전 기회와 성장을 보장한다', sub: young ? '젊은 선수에게 잘 통합니다 · 로테이션 이상 약속' : '경력 선수에게는 덜 와닿습니다', fit: w.play * .9 + (young ? .35 : 0), cred: bestHere ? 1 : .7 },
        // 1.1.0 새 커리어(econV2): 80대 선수는 '플레이오프 진출' 약속을 원한다. 못 지키면 바이아웃 조항이 생기고 이적을 요청한다
        ...(E && rk > .2 ? [{ k: 'playoff', label: `${Neg.poSeason(my)} 시즌 플레이오프에 가겠다`, sub: '그 시즌 리그 플레이오프 진출 (못 지키면 바이아웃 조항 · 이적 요청)', fit: w.win * .9 + ((p.ovr || 0) >= 80 && (p.ovr || 0) < 90 ? .25 : 0), cred: Math.max(.15, Math.min(1, (1 - rk) * .8 + rep * .4)) }] : []),
        ...(mode === 'renew' ? [] : [{ k: 'project', label: '리빌딩의 첫 번째 퍼즐이 되어 달라', sub: E ? '두 시즌 안에 플레이오프 진출 (못 지키면 바이아웃 조항 · 이적 요청) · 감독 평판이 높을수록 설득력이 있습니다' : '감독 평판이 높을수록 설득력이 있습니다', fit: amb * .5 + w.loyal * .4 + (rk >= .5 ? .25 : 0), cred: Math.max(.15, rep) }]),
        ...(mode === 'renew' && rk <= .35 ? [{ k: 'sacrifice', label: '우승을 위해 연봉을 함께 양보해 달라', sub: '강팀 재계약 전용 · 올해 우승 또는 리그 1위를 못 하면 선수가 재계약을 거부합니다', fit: w.win * .9 + w.loyal * .6, cred: Math.min(1, (1 - rk) * .6 + rep * .4), big: true }] : []),
      ];
      return L0.map(c => ({ ...c, cred: c.cred * ov, sub: act >= 2 ? `${c.sub} · 지키는 중인 약속이 ${act}개라 설득력이 떨어집니다` : c.sub }));
    },
    // 하나 제시: 성공하면 협상 만족도 ↑ (거절 상태였으면 대화가 열린다), 실패하면 인내심 −1. 협상마다 두 번까지
    pitch(p, S, k) {
      const c = this.cards(p, S.mode).find(x => x.k === k); if (!c || S.pitches[k] || Object.keys(S.pitches).length >= 2) return null;
      const T = this.TALK[k], my = Roster.team(), mates = (c.mates || []).map(id => (Player.find(id) || { p: { name: id } }).p.name);
      const sc = c.fit * c.cred, r = G.rand(p.id + S.date + k, 'pch'), ok = S.refused ? sc + r * .15 > .36 : sc + r * .22 > .3;   // 대화를 거절한 스타의 마음을 돌리기는 더 어렵다
      S.pitches[k] = ok ? { ok: true, mates: c.mates } : { ok: false };
      S.log.push({ who: 'me', text: `✦ ${fill(T.me, { p: p.name, mates: mates.length ? Sim.josa(mates.join(' · '), '과', '와') : '좋은 동료들과' })}`, pitch: k });   // 감독의 말
      void my;
      if (ok) {
        const u = Math.min(c.big ? .15 : .12, .03 + sc * .14); S.pitchU = Math.min(.18, (S.pitchU || 0) + u);
        this.st()[p.id] = { team: App.state.teamId, until: Store.addDays(today(), 30), u: S.pitchU, pitches: S.pitches };
        S.log.push({ who: 'agent', text: pick(T.ok, p.id + k + 'ok') });
      } else {
        S.patience = Math.max(S.refused ? 0 : 1, S.patience - 1);
        S.log.push({ who: 'agent', text: pick(c.fit < c.cred * .6 || c.fit < .3 ? T.fit : T.cred, p.id + k + 'no') });   // 선수가 원하는 게 아니었나, 믿기 어려웠나
      }
      return ok;
    },
    // 계약서에 사인하면 약속으로 남긴다
    record(p, S) {
      if (!S || !S.pitches) return;
      const P = (App.state.promises ||= []), my = Roster.team(), end = (Contract.st().contracts[p.id] || {}).end;
      Object.entries(S.pitches).forEach(([k, x]) => {
        if (!x.ok) return;
        if (k === 'core') P.push({ pid: p.id, kind: 'starter', date: today(), due: end, src: 'contract', vision: 'core' });
        else if (k === 'growth') P.push({ pid: p.id, kind: 'rotation', date: today(), due: end, src: 'contract', vision: 'growth' });
        else if (k === 'title') P.push({ pid: p.id, kind: 'title', date: today(), due: String(Schedule.season() + 1), src: 'vision', team: my.id });
        else if (k === 'sacrifice') P.push({ pid: p.id, kind: 'title1', date: today(), due: String(Schedule.season()), src: 'vision', team: my.id });
        else if (k === 'playoff') P.push({ pid: p.id, kind: 'playoff', date: today(), due: String(Neg.poSeason(my)), src: 'vision', team: my.id });
        else if (k === 'project' && App.state.econV2) P.push({ pid: p.id, kind: 'rebuild', date: today(), due: String(Neg.poSeason(my) + 1), src: 'vision', team: my.id });
        else if (k === 'partners') P.push({ pid: p.id, kind: 'partners', mates: x.mates || [], date: today(), due: Store.addDays(today(), 365), src: 'vision', team: my.id });
      });
      delete this.st()[p.id];
    },
  };
  Neg.Pitch = Pitch;
  // 비전 제시로 대화가 열린 선수: '우승 가능성' 거절을 풀어 준다 (우리 팀만, 30일)
  if (typeof Persona !== 'undefined') { const ref0 = Persona.refuses.bind(Persona); Persona.refuses = function (p, t, d) { const r = ref0(p, t, d); if (r === 'win' && t && t.id === App.state.teamId && Pitch.open(p)) return null; return r; }; }
  // FA 결정: 비전에 끌린 만큼 우리 제안이 더 매력적
  if (typeof Market !== 'undefined') { const util0 = Market.util.bind(Market); Market.util = function (p, o, pay0) { return util0(p, o, pay0) + (o.mine ? ((Pitch.open(p) || {}).u || 0) * 1.5 : 0); }; }
  // 그 시즌 리그 플레이오프(lck-po · lpl-s1po/s2po · lec/lcs 스플릿 플레이오프. 플레이-인 · Road to MSI 제외)에 한 번이라도 나갔나. 대진 기록이 없으면 리그 순위 상위 60%
  Neg.madePO = function (t, Y) {
    const b = App.state.brk || {}; let any = false;
    const hit = Object.entries(b).some(([id, l]) => { const e = Schedule.byEvent[id]; if (!id.startsWith(Y + ':') || !e || e.league !== t.league || e.kind !== 'playoffs' || !/po$/.test(e.base || '')) return false; any = true; return (l || []).includes(t.id); });
    if (hit || any) return hit;
    try { const r = Season.leagueRank(t.league, Y, Store.addDays(Schedule.worldsEnd(Y), 1)), n = App.db.teams.filter(x => x.league === t.league).length; const i = r.indexOf(t.id); return i >= 0 && i < Math.ceil(n * .6); } catch (e) { return true; }
  };
  // 플레이오프 약속의 기한 시즌: 이번 시즌 리그 플레이오프가 모두 시작됐으면 (이미 결과가 정해졌으니) 다음 시즌
  Neg.poSeason = function (t) {
    const Y = Schedule.season(), d = today(), po = Schedule.events.filter(e => e.league === t.league && e.year === Y && e.kind === 'playoffs' && /po$/.test(e.base || ''));
    return po.length && po.every(e => e.start <= d) ? Y + 1 : Y;
  };
  Neg.pitchReopen = function (p) { const M = Contract.st(); delete M.neg[p.id]; };
  // 비전 약속 확인: 동료 약속(떠나보내면 바로) · 우승 도전(기한 시즌 월즈 다음 날, 리그 3위 안)
  Engine.on(d => {
    const t = Roster.team(); if (!t || App.state.unemployed) return;
    const ids = new Set([...t.players, ...(t.cl || [])].map(x => x.id)), mor = World.morale();
    (App.state.promises || []).filter(x => x.src === 'vision' && !x.over && x.team === t.id).forEach(pr => {
      const hit = Player.find(pr.pid); if (!hit || hit.t.id !== t.id) { pr.over = true; return; }
      const broke = why => { pr.over = true; pr.broken = true; (App.state.visionBroken ||= {})[pr.pid] = d;   // 비전 약속을 어기면 2년 동안 재계약을 거부한다 (Deal.stance)
 mor[pr.pid] = (mor[pr.pid] || 0) - 4; if (typeof Rel !== 'undefined') Rel.add(pr.pid, -10, '비전 약속 위반'); World.apply({ squad: -2 }, {});
        Inbox.push({ from: { name: hit.p.name, role: 'player', photo: hit.p.photo }, subject: `${hit.p.name}, 약속이 지켜지지 않았습니다`, priority: 'urgent', link: 'roster-first-team', body: `감독님, 계약할 때 ${why}\n\n솔직히 실망했습니다. 이 팀에서의 미래를 다시 생각해 보겠습니다.` }); };
      if (pr.kind === 'partners') { if (pr.due < d) { pr.over = true; return; } const gone = (pr.mates || []).filter(id => !ids.has(id)).map(id => (Player.find(id) || { p: { name: id } }).p.name); if (gone.length) broke(`${gone.join(', ')} 선수와 함께 뛴다고 하셨는데 이미 팀을 떠났습니다.`); }
      if (pr.kind === 'title1' && Schedule.worldsEnd && d === Store.addDays(Schedule.worldsEnd(+pr.due), 2)) {   // 연봉 양보: 그 시즌 우승(아무 대회) 또는 리그 1위
        let first = false; try { first = Season.leagueRank(t.league, +pr.due, d).indexOf(t.id) === 0; } catch (e) { first = false; }
        const won = Object.entries(App.state.champs || {}).some(([id, w2]) => id.startsWith(pr.due + ':') && w2 === t.id);
        if (first || won) { pr.over = true; if (typeof Rel !== 'undefined') Rel.add(pr.pid, 8, '연봉 양보에 보답 (우승)'); } else broke('올해 우승을 위해 연봉을 양보해 달라고 하셨습니다. 결과가 이렇다면 다음 계약은 생각해 봐야겠습니다.');
      }
      // 1.1.0 플레이오프 · 리빌딩 약속: 기한 시즌에 리그 플레이오프를 한 번도 못 가면 위반 + 바이아웃 조항(시세의 70%) · 이적 요청
      if ((pr.kind === 'playoff' || pr.kind === 'rebuild') && Schedule.worldsEnd && d === Store.addDays(Schedule.worldsEnd(+pr.due), 2)) {
        const yrs = pr.kind === 'rebuild' ? [+pr.due - 1, +pr.due] : [+pr.due];
        if (yrs.some(Y => Neg.madePO(t, Y))) { pr.over = true; if (typeof Rel !== 'undefined') Rel.add(pr.pid, 5, '플레이오프 약속을 지킴'); }
        else {
          broke(pr.kind === 'playoff' ? '이번 시즌 플레이오프에 가겠다고 하셨습니다.' : '두 시즌 안에 플레이오프에 가는 팀을 만들겠다고 하셨습니다.');
          const c = Contract.st().contracts[pr.pid];
          if (c && !c.prot) { const bo = Contract.r1(Contract.boSuggest(hit.p, t, c) * .7); Contract.put(pr.pid, { ...c, core: false, buyout: bo }, 'auto', true); (Contract.st().listed ||= {})[pr.pid] = d;
            Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${hit.p.name}, 바이아웃 ${Player.money(bo)} 원 조항 발동 · 이적 요청`, priority: 'urgent', link: 'roster-contracts', ctx: { pid: pr.pid },
              body: `플레이오프 약속이 지켜지지 않아 ${hit.p.name} 측 에이전트가 계약서의 약속 조항을 들고 왔습니다. 계약은 그대로지만 이제 바이아웃 ${Player.money(bo)} 원이 붙고, 선수는 이적을 원합니다.` }); }
        }
      }
      if (pr.kind === 'title' && Schedule.worldsEnd && d === Store.addDays(Schedule.worldsEnd(+pr.due), 2)) {
        let rank = 99; try { rank = Season.leagueRank(t.league, +pr.due, d).indexOf(t.id); } catch (e) { /* 순위를 못 구하면 지킨 것으로 */ rank = 0; }
        if (rank >= 0 && rank <= 2) { pr.over = true; if (typeof Rel !== 'undefined') Rel.add(pr.pid, 6, '우승 도전 약속을 지킴'); } else broke('2년 안에 우승에 도전하는 팀을 만들겠다고 하셨습니다.');
      }
    });
  });

  // ================= 사전 계약 =================
  const Pre = {
    WIN: 90,
    st() { return (App.state.pre ||= {}); },        // 우리가 다른 팀 선수와: pid → { from, deal, end, date }
    ai() { return (App.state.preAI ||= {}); },      // 다른 팀이 우리 선수와: pid → { team, date }
    left(p, t) { const c = Contract.of(p, t); return c.end ? Fmt.daysBetween(today(), Contract.due(c.end)) : null; },
    // 협상할 수 없는 이유 (없으면 null)
    why(p) {
      const hit = Player.find(p.id); if (!hit || p.free) return '계약 중인 선수가 아닙니다.';
      const t = hit.t; if (t.id === App.state.teamId) return '우리 선수입니다.';
      if (p.role === 'COACH') return '코치는 FA로만 영입할 수 있습니다.';
      if (p.gen && p.level === 'academy') return '아카데미 선수는 유망주 영입 제안으로 데려옵니다.';
      if (this.st()[p.id]) return '이미 사전 계약에 합의한 선수입니다.';
      const d = this.left(p, t); if (d == null) return '계약 정보가 없습니다.';
      if (d > this.WIN) return `사전 계약은 계약 만료 ${this.WIN}일 전부터 협상할 수 있습니다 (${Fmt.dayLabel(Store.addDays(today(), d - this.WIN))}부터).`;
      if (Persona.stays(p, t, 'pre' + (Contract.of(p, t).end || ''))) return `${p.name} 측이 지금 팀과 재계약을 먼저 이야기하고 있다고 합니다.`;
      return null;
    },
    open(p) { return this.why(p) == null; },
    GRACE: 7,
    offer() { return (App.state.preOffer ||= {}); },   // 다른 팀이 우리 선수에게 낸 사전 계약 제안 (합의 전 · 붙잡을 기회): pid → { team, until, salary, years, end }
    agreeAI(p, t, d) {
      const my = Roster.team();
      this.ai()[p.id] = { team: t.id, date: d, at: Contract.of(p, my).end || '' };
      Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name}, ${Sim.josa(t.short, '과', '와')} 사전 계약 합의`, priority: 'urgent', link: 'roster-contracts',
        body: `${Sim.josa(p.name, '이', '가')} 계약 만료(${Fmt.dayLabel(Contract.of(p, my).end)}) 뒤 ${t.name}에 합류하기로 사전 합의했습니다.\n\n남은 계약 기간 동안은 우리 선수지만 재계약 · 트레이드는 할 수 없고, 다른 팀이 바이아웃으로 데려가지도 않습니다.` });
      Market.post(`[루머] ${p.name}, 계약 만료 뒤 ${Sim.josa(t.short, '으로', '로')}`, `${my.name}와 계약이 끝나는 ${G.ROLE_KO[p.role] || ''} ${Sim.josa(p.name, '이', '가')} ${t.name}와 사전 합의를 마쳤다는 소식입니다.`, p.id);
    },
    // 합의: 계약은 만료 다음 날 맺는다
    agree(p, t, S) {
      if (!Neg.held(S)) { UI.toast('합의 기한이 지났습니다. 다시 협상해야 합니다.', 3000); return false; }
      const hit = Player.find(p.id); if (!hit || hit.t.id !== t.id) { UI.toast(`${p.name}의 상황이 바뀌어 사전 계약을 맺을 수 없습니다.`, 3000); return false; }
      const my = Roster.team(), c = Contract.of(p, t), y0 = +(Contract.due(c.end) || today()).slice(0, 4), base = `${y0}-${Contract.endDay(my)}`;
      const end = Contract.addYears(base, S.deal.years);
      this.st()[p.id] = { from: t.id, deal: S.deal, end, date: today(), at: c.end };
      S.signed = true;
      Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} 사전 계약 합의`, link: 'roster-contracts',
        body: `${p.name} 측과 사전 계약에 합의했습니다. ${t.short}와의 계약이 끝나면(${Fmt.dayLabel(c.end)}) 바로 합류합니다.\n\n${Neg.offerText(S.deal)}\n계약 만료: ${end.replace(/-/g, '.')}\n\n(그 전에 다른 팀으로 이적하거나 지금 팀과 재계약하면 무효가 됩니다)` });
      if ((p.ovr || 0) >= 78) Market.post(`[루머] ${p.name}, 계약 만료 뒤 ${my.short}행 합의설`, `${t.name}와 계약이 끝나는 ${G.ROLE_KO[p.role] || ''} ${Sim.josa(p.name, '이', '가')} ${my.name}와 사전 합의를 마쳤다는 이야기가 나옵니다.`, p.id);
      UI.toast(`${p.name} 사전 계약 합의`, 3000);
      return true;
    },
  };
  Neg.Pre = Pre;
  // 만료일: 우리가 맺은 사전 계약 실행 (AI 구단의 만료 처리보다 먼저) · 우리 선수와 다른 팀의 사전 계약 실행 (우리 만료 처리보다 먼저)
  Engine.daily.unshift(d => {
    if (!App.state.teamId) return;
    const my = Roster.team();
    Object.entries(Pre.st()).forEach(([pid, x]) => {
      const hit = Player.find(pid); if (!hit) { delete Pre.st()[pid]; return; }
      if (hit.t.id === my.id) { delete Pre.st()[pid]; return; }
      if (hit.t.id !== x.from || (Contract.of(hit.p, hit.t).end || '') !== (x.at || '')) {   // 다른 팀으로 갔거나 지금 팀과 재계약
        delete Pre.st()[pid]; Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${hit.p.name} 사전 계약 무효`, body: `${hit.p.name}의 상황이 바뀌어(이적 · 재계약) 사전 계약이 무효가 됐습니다.` }); return; }
      if (!(Contract.due(x.at) < d)) return;
      delete Pre.st()[pid];
      Contract.sign(pid, my.id, { ...x.deal, end: x.end, core: x.deal.core !== false, buyout: x.deal.core === false ? x.deal.buyout || null : null });
      Pitch.record(hit.p, Contract.st().neg[pid]);
      if (x.deal.promise === 'starter' || x.deal.promise === 'rotation') (App.state.promises ||= []).push({ pid, kind: x.deal.promise, date: d, due: x.end, src: 'contract' });
      Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${hit.p.name} 합류 (사전 계약)`, priority: 'urgent', link: 'roster-first-team', body: `${hit.t.short}와의 계약이 끝나 ${hit.p.name} 선수가 사전 계약대로 합류했습니다. 계약은 ${x.end.replace(/-/g, '.')}까지입니다.` });
      Market.post(`[오피셜] ${hit.p.name}, ${Sim.josa(my.short, '으로', '로')} — 사전 계약`, `${hit.t.name}와 계약이 끝난 ${G.ROLE_KO[hit.p.role] || ''} ${Sim.josa(hit.p.name, '이', '가')} 사전 합의대로 ${my.name}에 합류했습니다.`, pid);
    });
    Object.entries(Pre.ai()).forEach(([pid, x]) => {
      const hit = Player.find(pid); if (!hit || hit.t.id !== my.id) { delete Pre.ai()[pid]; return; }
      const c = Contract.of(hit.p, my);
      if (x.at != null && (c.end || '') !== x.at) { delete Pre.ai()[pid]; Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${hit.p.name} 사전 계약 무효`, body: `${hit.p.name}의 계약이 바뀌어(입영 연기 · 재계약) 다른 팀과의 사전 계약이 무효가 됐습니다.` }); return; }
      if (!c.end || !(Contract.due(c.end) < d)) return;
      const t = App.db.teams.find(y => y.id === x.team); delete Pre.ai()[pid]; if (!t) return;
      if (typeof Persona !== 'undefined') Persona.leave(hit.p, my, 'expired');
      Contract.sign(pid, t.id, Market.deal(hit.p, t, 1.08)); Squad.apply();
      Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${hit.p.name}, ${Sim.josa(t.short, '으로', '로')} 떠났습니다`, priority: 'urgent', link: 'roster-first-team', body: `계약이 끝난 ${Sim.josa(hit.p.name, '이', '가')} 사전 계약대로 ${t.name}에 합류했습니다.` });
      Market.post(`[오피셜] ${hit.p.name}, ${my.short} 떠나 ${Sim.josa(t.short, '으로', '로')} — 사전 계약`, `${my.name}와 계약이 끝난 ${G.ROLE_KO[hit.p.role] || ''} ${Sim.josa(hit.p.name, '이', '가')} 사전 합의대로 ${t.name}에 합류했습니다.`, pid);
    });
  });
  // 다른 구단도 우리 선수와 사전 계약을 노린다 (같은 규칙): 만료 90일 안 · 남을 생각이 없는 선수 · 그 포지션이 아쉬운 팀
  Engine.on(d => {
    const my = Roster.team(); if (!my || App.state.unemployed || G.rand((App.state.seed || '') + d, 'preai') > .25) return;
    const cands = [...my.players, ...(my.cl || [])].filter(p => p.role !== 'COACH' && !p.gen && !(Contract.rec(p.id) || {}).want && !Pre.ai()[p.id] && !Pre.offer()[p.id] && !Neg.held(Contract.st().neg[p.id]) && (p.ovr || 0) >= 72).filter(p => { const l = Pre.left(p, my); return l != null && l >= 0 && l <= Pre.WIN && !Persona.stays(p, my, 'pre' + (Contract.of(p, my).end || '')); });
    if (!cands.length) return;
    const p = cands[Math.floor(G.rand(d, 'prep') * cands.length)];
    if (G.rand(p.id + d, 'prer') > .12) return;   // 한 선수에게 매일 붙지는 않는다
    const s = Contract.score(p, my);
    const buyers = Market.ai().filter(t => Market.importOk(t, p, 'pre') && (p.nation !== 'South Korea' || ['LCK', 'LPL'].includes(t.league)) && Market.best(t, p.role) < s - 2 && Market.affords(t, p, Contract.pay(p, s, t.league)) && !Persona.refuses(p, t, d));
    if (!buyers.length) return;
    const t = buyers.sort((a, b) => Persona.appeal(p, b, 1) - Persona.appeal(p, a, 1))[0];
    // 0.6.0 (디스코드 제보): 바로 합의하지 않고, 에이전트가 먼저 제안 내용을 알려 준다 — 7일 안에 재계약하면 남고, 아니면 사전 계약
    const o = Market.deal(p, t, 1.08), e0 = Contract.of(p, my).end, w = Store.addDays(d, Pre.GRACE), last = e0 ? Store.addDays(Contract.due(e0), -1) : w, until = w < last ? w : (last > d ? last : d);
    Pre.offer()[p.id] = { team: t.id, date: d, until, salary: o.salary, years: o.years, end: Contract.of(p, my).end || '' };
    Inbox.push({ from: { name: `${p.name} 에이전트`, role: 'agent' }, subject: `${p.name}, ${t.short}에게서 사전 계약 제안 — 연봉 ${Player.money(o.salary)} 원`, priority: 'urgent', link: 'roster-contracts', ctx: { pid: p.id },
      body: `감독님, ${t.name}에서 ${p.name}에게 계약 만료(${Fmt.dayLabel(Contract.of(p, my).end)}) 뒤 합류하는 사전 계약을 제안했습니다.\n\n제안: 연봉 ${Player.money(o.salary)} 원 · ${o.years}년\n\n${Fmt.dayLabel(until)}까지 재계약 이야기가 없으면 선수는 이 제안을 받아들일 생각입니다. 붙잡으시려면 그 전에 재계약을 맺어 주세요.`,
      choices: [{ label: '재계약 협상을 연다', act: 'preKeep', reply: '재계약 협상을 엽니다.' }, { label: '보내 준다', act: 'preLet', reply: `${p.name}의 사전 계약을 막지 않기로 했습니다.` }] });
    Market.post(`[이적설] ${p.name}, ${t.short}에게서 사전 계약 제안`, `${my.name}와 계약이 끝나는 ${G.ROLE_KO[p.role] || ''} ${Sim.josa(p.name, '이', '가')} ${t.name}로부터 사전 계약 제안을 받았다는 소식입니다. 선수 측은 ${my.short}의 재계약 제안을 기다리고 있다고 합니다.`, p.id);
  });
  // 제안 기한: 그사이 재계약했으면 잔류, 아니면 사전 계약 합의
  Engine.on(d => {
    const my = Roster.team(); if (!my) return;
    Object.entries(Pre.offer()).forEach(([pid, x]) => {
      const hit = Player.find(pid);
      if (!hit || hit.t.id !== my.id || hit.p.free) { delete Pre.offer()[pid]; return; }
      const t = App.db.teams.find(y => y.id === x.team);
      if ((Contract.of(hit.p, my).end || '') !== x.end || !t) {   // 재계약했다
        delete Pre.offer()[pid];
        if (t) Market.post(`[오피셜] ${hit.p.name}, ${Sim.josa(my.short, '과', '와')} 재계약 — ${t.short} 제안 거절`, `${t.name}의 사전 계약 제안을 받았던 ${Sim.josa(hit.p.name, '이', '가')} ${my.name}에 남기로 했습니다.`, pid);
        return;
      }
      if (d < x.until && !x.let) return;
      delete Pre.offer()[pid]; Pre.agreeAI(hit.p, t, d);
    });
  });
  Engine.ACTS.preKeep = m => { if (m.ctx && m.ctx.pid) setTimeout(() => Neg.open(m.ctx.pid, 'renew'), 50); };
  Engine.ACTS.preLet = m => { const x = m.ctx && Pre.offer()[m.ctx.pid]; if (x) x.let = 1; };
  // 우리 선수가 다른 팀과 사전 합의했으면 표준 조건 재계약도 막는다
  if (Engine.ACTS.stdRenew) { const sr0 = Engine.ACTS.stdRenew; Engine.ACTS.stdRenew = m => { const x = (App.state.preAI || {})[m.ctx.pid]; if (x) { m.choices[0].reply = '선수가 이미 다른 팀과 사전 계약에 합의해 재계약할 수 없습니다.'; return; } return sr0(m); }; }

  // ================= 관심 문의 =================
  const Inq = {
    st() { return (App.state.inq ||= {}); },
    ask(pid) {
      const hit = Player.find(pid); if (!hit) return; const { p, t } = hit, my = Roster.team(), S = this.st();
      if (p.free || t.id === 'free') { Neg.open(pid, 'fa'); return; }   // FA는 문의할 것 없이 바로 협상
      if (App.state.unemployed) { UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다.', 3000); return; }
      if (S[pid] && Fmt.daysBetween(S[pid], today()) < 30) { UI.toast(`${p.name}에 대해서는 ${Fmt.dayLabel(Store.addDays(S[pid], 30))}부터 다시 문의할 수 있습니다.`, 3200); return; }
      S[pid] = today();
      // 같은 구단에 60일 안에 세 번째 문의면 그 구단이 불쾌해한다 (트레이드 · 문의 30일 거절)
      const angry = (App.state.inqT ||= {}), list = (angry[t.id] ||= []).filter(x => Fmt.daysBetween(x, today()) < 60); list.push(today()); angry[t.id] = list;
      const c = Contract.of(p, t), st = Persona.stance(p, t), A = Neg.agent(p), l = Pre.left(p, t), myAppeal = Persona.appeal(p, my, 1), theirs = Persona.appeal(p, t, 1);
      const club = c.prot ? `구단은 '구단의 미래'로 보고 있습니다. 계약서의 유망주 보호 바이아웃 ${M$(c.buyout)} 원 말고는 방법이 없습니다.` : c.core || !c.buyout ? `팔 생각이 없다고 합니다 (${c.core ? '핵심 플랜 계약' : '바이아웃 조항 없음'}).` : `계약서에 바이아웃 ${M$(c.buyout)} 원이 있습니다. 선수와 개인 조건이 맞으면 막을 수 없다는 입장입니다.`;
      const lean = st && ['leave', 'market'].includes(st.k) ? `선수가 새 도전에 관심이 있다고 합니다${st.why.length ? ` (${st.why.join(', ')})` : ''}.` : myAppeal > theirs + .15 ? `선수도 ${my.short}에 호감이 있다고 합니다.` : '선수는 지금 팀에 비교적 만족하고 있다고 합니다.';
      const pre = l == null ? '' : l <= Pre.WIN ? (Pre.open(p) ? `\n\n계약이 ${Fmt.dayLabel(c.end)}에 끝나 지금 사전 계약 협상이 가능합니다.` : `\n\n계약이 ${Fmt.dayLabel(c.end)}에 끝나지만, ${Pre.why(p)}`) : `\n\n계약은 ${Fmt.dayLabel(c.end)}까지입니다. 사전 계약 협상은 ${Fmt.dayLabel(Store.addDays(today(), l - Pre.WIN))}부터 가능합니다.`;
      const est = Contract.pay(p, Contract.score(p, my), my.league);
      const choices = [];
      if (Pre.open(p)) choices.push({ label: '사전 계약 협상 시작', act: 'preOpen', reply: '사전 계약 협상을 시작합니다.' });
      if (c.buyout && !c.core) choices.push({ label: '바이아웃 영입 협상', act: 'buyOpen', reply: '바이아웃 영입 협상을 시작합니다.' });
      choices.push({ label: '알겠습니다', act: 'none', reply: '문의 결과를 확인했습니다.' });
      Inbox.push({ from: { name: `${t.short} 단장 · ${A.name}`, role: 'board' }, subject: `${p.name} 관심 문의 결과`, priority: 'todo', ctx: { pid, player: p.name },
        body: `${t.short}에 ${p.name} 선수에 대해 문의했습니다.\n\n■ 구단: ${club}\n■ 선수 (에이전트 ${A.name}): ${lean}\n■ 예상 연봉 요구: ${M$(Contract.r1(est * .95))} ~ ${M$(Contract.r1(est * 1.2))} 원${pre}${list.length >= 3 ? `\n\n※ ${t.short} 쪽에서 최근 문의가 잦다며 불쾌해합니다. 한동안 트레이드 제안을 받지 않겠다고 합니다.` : ''}`, choices });
      if (list.length >= 3) (App.state.inqBan ||= {})[t.id] = Store.addDays(today(), 30);
      if ((p.ovr || 0) >= 80 && G.rand(pid + today(), 'inql') < .35) { Market.post(`[루머] ${my.short}, ${p.name}에 관심`, `${Sim.josa(my.name, '이', '가')} ${t.name}의 ${G.ROLE_KO[p.role] || ''} ${p.name}에 대해 문의했다는 이야기가 나옵니다.`, pid); if ((((p.attributes || {}).hidden || {}).ambition || 11) >= 14) { const m = World.morale(); m[pid] = (m[pid] || 0) - 1; } }
      UI.toast(`${t.short}에 ${p.name} 관심 문의를 보냈습니다 — 메시지를 확인하세요`, 3200);
      Router.go('portal-messages');
    },
  };
  Neg.Inq = Inq;
  Engine.ACTS.preOpen = m => { if (m.ctx && m.ctx.pid) setTimeout(() => Neg.open(m.ctx.pid, 'pre'), 50); };
  Engine.ACTS.buyOpen = m => { if (m.ctx && m.ctx.pid) setTimeout(() => Transfer.open(m.ctx.pid), 50); };
  // 문의가 잦아 불쾌해진 구단은 트레이드 제안을 받지 않는다
  if (typeof Trade !== 'undefined') { const tp0 = Trade.propose.bind(Trade); Trade.propose = function (theirId) { const h = Player.find(theirId), ban = h && (App.state.inqBan || {})[h.t.id]; if (ban && ban > today()) { UI.toast(`${h.t.short}이(가) 잦은 문의에 불쾌해하며 ${Fmt.dayLabel(ban)}까지 제안을 받지 않겠다고 합니다.`, 3500); return; } return tp0(theirId); }; }
  // 선수 프로필: 다른 팀 계약 선수에게 '관심 문의' · '사전 계약' 버튼
  if (typeof Player !== 'undefined') {
    const po = Player.open.bind(Player);
    Player.open = async function (id) {
      await po(id);
      const h = this.find(id), back = document.querySelector('.pp-back'); if (!h || !back) return;
      const { p, t } = h; if (p.free || p.role === 'COACH' || this.isMine(t) || (p.gen && p.level === 'academy')) return;
      const foot = back.querySelector('.pp-foot'); if (!foot) return;
      const add = (cls, txt, fn, pri) => { const b = document.createElement('button'); b.className = (pri ? 'btn-primary ' : 'btn-ghost ') + cls; b.textContent = txt; b.onclick = () => { back.remove(); fn(); }; foot.insertBefore(b, foot.firstChild); };
      add('pp-inq', '관심 문의', () => Inq.ask(p.id));
      const l = Pre.left(p, t); if (l != null && l <= Pre.WIN) add('pp-pre', '사전 계약 협상', () => Neg.open(p.id, 'pre'), true);
    };
  }
})();
