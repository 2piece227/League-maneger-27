// 협상: 1군급은 에이전트와 채팅(FM 방식), 2군·아카데미는 계약서 한 장.
// 선수는 돈·출전·우승 가능성·리그(고향)·충성도에 가중치를 다르게 두고 제안을 평가한다. 인내심이 바닥나면 협상이 끝난다.
const Neg = {
  KIND: { tough: ['강경', 4, .03, .2], normal: ['무난', 5, 0, .3], kind: ['우호', 6, -.04, .4] }, // 이름 · 인내심 · 요구 기준 · 양보 폭
  KO1: ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신'],
  KO2: ['민수', '지훈', '현우', '성진', '재원', '동현', '태영', '승호', '준혁', '상우', '영민', '도윤'],
  EN1: ['Daniel', 'Lucas', 'Marco', 'Thomas', 'Kevin', 'Jonas', 'Alex', 'Ryan', 'Leo', 'Chris'],
  EN2: ['Weber', 'Laurent', 'Novak', 'Hansen', 'Ruiz', 'Fischer', 'Moreau', 'Clark', 'Berg', 'Costa'],
  CN1: ['王', '李', '张', '刘', '陈', '杨', '赵', '黄'],
  CN2: ['磊', '伟', '杰', '涛', '鹏', '超', '浩', '宇'],
  AGENCY: ['넥스트레벨', 'GG 매니지먼트', 'P1 에이전시', '스타필드 스포츠', '라인업 엔터', '블루포인트'],

  pick(a, r) { return a[Math.floor(r * a.length) % a.length]; },
  agent(p) {
    const r = k => G.rand(p.id, 'ag' + k), x = r('k');
    const kind = x < .3 ? 'tough' : x < .8 ? 'normal' : 'kind';
    const name = p.nation === 'South Korea' ? this.pick(this.KO1, r(1)) + this.pick(this.KO2, r(2))
      : p.nation === 'China' ? this.pick(this.CN1, r(1)) + this.pick(this.CN2, r(2)) : `${this.pick(this.EN1, r(1))} ${this.pick(this.EN2, r(2))}`;
    return { name, kind, agency: this.pick(this.AGENCY, r(3)) };
  },

  // 선수의 바람: 우선순위 가중치 · 원하는 기간 · 옵션 · 역할
  wants(p) {
    const r = k => G.rand(p.id, 'w' + k), s = Contract.score(p, Player.find(p.id)?.t || {}), age = p.age || 22;
    const w = typeof Persona !== 'undefined' ? { ...Persona.of(p).w } : { money: .3 + r(1) * .35, play: .15 + r(2) * .25 + (s >= 70 ? .1 : 0), win: .15 + r(3) * .2 + (s >= 80 ? .15 : 0), home: (p.nation === 'South Korea' ? .3 : .15) + r(4) * .2, loyal: r(5) * .35 };   // 성향 (js/persona.js)
    const mx = typeof Life !== 'undefined' ? Life.maxYears(p) : null;   // 입대 기한까지
    const years = Math.max(1, Math.min(mx ?? 9, age >= 27 ? 2 + (r(6) > .5 ? 1 : 0) : age <= 20 ? 1 + (r(6) > .6 ? 1 : 0) : s >= 85 ? 2 : 1 + (r(6) > .4 ? 1 : 0)));
    const opt = s >= 80 ? 'player' : s < 65 ? 'any' : 'none';
    return { w, years, opt, role: p.sub ? 'rotation' : 'starter', s };
  },
  TOP: { money: '연봉', play: '출전 시간', win: '우승할 수 있는 팀', home: '익숙한 리그에서 뛰는 것', loyal: '지금 팀과의 의리' },

  // 협상 상태 (저장): 같은 선수와 3일 안에 다시 열면 이어간다
  session(p, mode) {
    const M = Contract.st(), my = Roster.team(), old = M.neg[p.id];
    if (old && old.cool && old.cool > Clock.today()) return old;
    if (old && !old.done && !old.cool && Fmt.daysBetween(old.date, Clock.today()) <= 3 && old.mode === mode) return old;
    if (this.held(old) && old.mode === mode) return old;                                       // 합의했지만 아직 사인 전
    if (old && old.pending && old.mode === mode) return old;                                   // 다른 제안과 함께 검토 중
    if (old && old.lost && old.mode === mode && Player.find(p.id) && Player.find(p.id).p.free && Fmt.daysBetween(old.date, Clock.today()) <= 3) return old;
    const A = this.agent(p), W = this.wants(p), K = this.KIND[A.kind];
    const hit = Player.find(p.id), cur = hit && !p.free ? Contract.of(p, hit.t) : null;
    // 시기: 계약이 많이 남은 재계약은 급할 게 없고, 다른 팀이 계약 기간 중인 선수에게 제안할 수는 없다 (만료 60일 안 · 스토브리그에만 관심이 붙는다)
    const left = mode === 'renew' && cur && cur.end ? Fmt.daysBetween(Clock.today(), cur.end) : null, stove = Market.stove(Clock.today());
    const phase = mode === 'renew' ? (left == null || left <= 90 ? 'late' : left > 400 ? 'early' : 'mid') : mode === 'fa' ? (stove ? 'stove' : 'season') : 'transfer';   // 만료 임박은 남은 기간으로만 (예전에는 스토브리그면 2년 남은 계약도 '만료가 얼마 안 남았다'고 했다)
    const rivals = mode === 'transfer' ? 0 : mode === 'fa' && Market.rivals(p.id) ? Market.rivals(p.id) : mode === 'renew' ? (phase === 'late' ? Math.floor(G.rand(p.id + Clock.year(), 'riv') * (W.s >= 75 ? 4 : 2)) : 0) : 1 + Math.floor(G.rand(p.id + Clock.year(), 'riv') * (W.s >= 75 ? 4 : 2));
    let ask = Contract.pay(p, W.s, my.league) * (1 + K[2] * 3 + .12 + rivals * .04) * (phase === 'early' ? 1.06 : phase === 'season' ? .94 : 1);   // 한참 남은 연장은 웃돈, 시즌 중 FA는 협상력이 약하다
    // 실제 경쟁 제안이 있으면(FA · 사전 계약) 요구액을 그 금액에 맞춘다 (0.3.19): 최고 제안 × (1.04 + 강경 웃돈 + 경쟁 수 최대 +6%)
    //   예전에는 경쟁 구단 수마다 +4%를 붙여, 다른 팀이 15억대를 제시했는데 24억을 요구하는 일이 생겼다 (베타 제보: Oner)
    { const R0 = (mode === 'fa' || mode === 'pre') && typeof Market !== 'undefined' ? (Market.fa()[p.id] || []).map(o => Market.pay(p, o)).filter(v => v > 0) : [];
      if (R0.length) ask = Math.max(Contract.pay(p, W.s, my.league) * (1 + K[2] * 3 + .06), Math.max(...R0) * (1.04 + Math.max(0, K[2]) * 2 + .02 * Math.min(3, R0.length))) * (phase === 'season' ? .94 : 1); }
    const disc = mode === 'renew' ? 0 : Fame.discount(my, p);                                   // 명문 할인: 팀 평판이 선수보다 높으면
    ask *= 1 - disc;
    if (p.nation === 'South Korea' && my.league !== 'LCK') ask *= 1 + W.w.home * .8;           // 한국 선수가 해외로 가려면 더 받아야
    if (mode === 'renew') ask *= 1 - W.w.loyal * .15 - Fame.franchise(p) * .01;                  // 재계약 의리 할인 + 프랜차이즈 점수 1당 1%
    const P = typeof Persona !== 'undefined' ? Persona.of(p) : null, likes = P && Persona.likes(p, my);
    if (likes) ask *= .85;                                                                      // 선호 구단 · 선호 코치가 있는 팀: 연봉 양보
    if (mode === 'renew' && P && P.tag === 'oneclub' && P.club === my.id) ask *= P.cut;          // 원클럽맨 재계약: 연봉을 깎아서라도 남는다
    else if (mode === 'renew' && cur && (p.age || 22) < 28) ask = Math.max(ask, cur.salary * 1.05);    // 젊은 선수는 연봉 삭감을 받지 않는다
    if (mode !== 'renew' && P && P.tag === 'career' && my.rep < 4) ask *= 1.15;                 // 커리어 우선: 약팀이면 더 달라고 한다
    const rank = Persona.rank(my);
    if (mode !== 'renew' && !likes && W.w.win >= .4 && rank >= .5) ask *= 1 + (W.w.win - .3) * .6 * rank;   // 우승을 원하는 선수가 하위권 팀으로 가려면 웃돈
    // 아예 이야기하지 않는 경우 (AI 구단도 같은 기준: js/persona.js refuses)
    const no = mode !== 'renew' ? Persona.refuses(p, my) : null;
    if (no) {
      const fav = Persona._fav, homeLg = p.nation === 'South Korea' ? 'LCK' : 'LPL', club = P.club && App.db.teams.find(x => x.id === P.club);
      const txt = ({
        homecoming: `솔직하게 말씀드리겠습니다. 선수는 ${fav ? fav.short : '친정팀'} 복귀를 가장 먼저 생각하고 있습니다. 그쪽 이야기가 정리되기 전에는 다른 팀과 조건을 논의하지 않겠다고 합니다.`,
        oneclub: `선수는 ${club ? club.short : '원 소속팀'}과의 이야기를 먼저 마무리하고 싶어 합니다. 지금은 다른 팀 제안을 듣지 않겠다고 합니다.`,
        home: `선수가 아직 해외 진출은 생각하지 않고 있습니다. 스토브리그 초반에는 ${homeLg} 팀들 이야기만 들어 보겠다고 합니다.`,
        win: `돌려 말하지 않겠습니다. 선수는 다음 시즌 우승을 노릴 수 있는 팀을 원합니다. 지금 ${my.short} 전력으로는 선수를 설득하기 어렵습니다.`,
      })[no];
      const S = M.neg[p.id] = { pid: p.id, mode, date: Clock.today(), patience: 0, max: K[1], ask: 0, ask0: 0, rivals, asked: {}, log: [], rounds: 0, done: true, refused: no };
      S.log.push({ who: 'agent', text: `${my.name} 측 연락 감사합니다. ${p.name} 선수 에이전트 ${A.name}(${A.agency})입니다.\n\n${txt}` });
      return S;
    }
    const hon = typeof Awards !== 'undefined' ? Awards.best(p) : null; if (hon) ask *= 1 + Awards.bump(p);   // 최근 2년 수상 경력 (파이널 MVP · 올프로 · 우승)
    { const tr = Contract.tier(p), fl = tr === 'first' ? Contract.MIN.first : Contract.MIN[tr] * (Contract.LG[my.league] || .8);   // 최저 연봉은 1군 · 2군 · 아카데미별 (2군 · 아카데미도 같은 협상 화면을 쓴다)
      ask = Contract.r1(Math.min(Fame.cap(my.league), Math.max(fl, ask))); }   // LPL 개인 연봉 상한
    const S = M.neg[p.id] = { pid: p.id, mode, date: Clock.today(), patience: K[1], max: K[1], ask, ask0: ask, rivals, asked: {}, log: [], rounds: 0 };
    const opening = `${my.name} 측 연락 감사합니다. ${p.name} 선수 에이전트 ${A.name}(${A.agency})입니다.\n\n`
      + (mode === 'renew' ? ({
          early: `계약이 아직 ${Math.round(left / 30)}개월 남았는데 벌써 연장 이야기라니 반갑네요. 서두를 이유는 없으니, 미리 묶어 두시려면 그만한 대우가 필요합니다. `,
          mid: `계약이 ${left != null ? `${Math.max(1, Math.round(left / 30))}개월` : ''} 남아 있어서 ${stove ? '스토브리그라도 ' : ''}차분히 이야기할 수 있겠네요. `,
          late: (left != null && left <= 0 ? '계약이 오늘 끝납니다. ' : `계약 만료가 ${left != null ? `${left}일` : '얼마 안'} 남았습니다. `) + (rivals ? '다른 팀들도 연락을 해 오고 있어서 시간이 많지는 않습니다. ' : ''),
        })[phase] + this.stanceLine(p, my) : mode === 'fa' && phase === 'season' ? `시즌 중이라 선수도 빨리 뛸 팀을 정하고 싶어 합니다. ` : mode === 'fa' && rivals ? `스토브리그라 여러 팀이 선수에게 관심을 보이고 있습니다. ` : mode === 'transfer' ? `바이아웃 조항 이야기는 들었습니다. 선수도 ${my.short} 이적에 관심이 있습니다. ` : `선수는 새 팀을 찾고 있고, ${rivals}개 팀과 이야기 중입니다. `)
      + (disc >= .03 ? `${my.short}에서 뛸 수 있다면 연봉은 어느 정도 양보할 수 있습니다. ` : '')
      + (likes ? (P.favCoach.length && !P.fav.includes(my.id) ? '선수가 이 팀 코치진과 꼭 함께하고 싶어 합니다. ' : P.tag === 'oneclub' ? `선수는 ${my.short}에서 커리어를 끝내고 싶어 합니다. ` : `선수에게 ${my.short}는 특별한 팀입니다. `) : '')
      + (hon ? `선수는 ${hon.label} 경력이 있습니다. 그에 맞는 대우를 기대합니다. ` : '')
      + `연봉은 최소 ${Player.money(ask)} 원, 계약 기간은 ${W.years}년을 생각하고 있습니다.${W.role === 'starter' && W.s >= 65 ? ' 주전으로 뛰는 것도 중요합니다.' : ''}`;
    S.log.push({ who: 'agent', text: opening });
    return S;
  },

  // 재계약 첫마디의 선수 입장: 실제 재계약 입장(js/persona.js stance)과 같은 말 (예전에는 늘 '남는 쪽을 먼저 생각'이라고 했다)
  stanceLine(p, my) {
    const st = Persona.stance(p, my); if (!st) return '';
    const why = st.why.length ? st.why.join(', ') : '';
    return ({
      early: `선수는 ${my.short}에 남고 싶어 합니다. 조건만 무난하면 오래 끌 생각은 없습니다. `,
      cond: st.cond && st.cond.promise ? `선수는 남을 생각이 있지만, 주전으로 뛰는 게 보장돼야 합니다. ` : st.cond && st.cond.rel ? '선수가 남기 전에 감독님과 먼저 이야기를 나누고 싶어 합니다. ' : `선수는 남을 생각이 있습니다. 다만 그에 맞는 대우를 원합니다. `,
      market: `솔직히 말씀드리면, 선수는 계약이 끝나면 시장에서 평가를 받아 보고 싶어 합니다${why ? ` (${why})` : ''}. 지금 붙잡으시려면 웃돈이 필요합니다. `,
      leave: `돌려 말하지 않겠습니다. 선수는 이번 계약을 끝으로 떠날 생각이 큽니다${why ? ` (${why})` : ''}. 그 부분이 풀리지 않으면 재계약은 어렵습니다. `,
      retire: `선수가 ${st.why.includes('병역') ? '병역 문제로' : '은퇴를 두고'} 고민하고 있습니다. 긴 계약은 부담스러워합니다. `,
    })[st.k] || '';
  },

  // 제안 평가: 1.0 = 요구를 딱 맞춤
  judge(p, S, o) {
    const W = this.wants(p), my = Roster.team(), K = this.KIND[this.agent(p).kind];
    const why = [];
    const money = (o.salary + (o.signing || 0) / o.years) / (S.ask * (o.prot ? Prospect.RAISE : 1));   // 유망주 보호: 요구 연봉 +10% (js/prospect.js)
    let u = money + (o.prot ? .03 : 0);
    if (money < .97) why.push('money');
    const dy = Math.abs(o.years - W.years); u -= dy * .04; if (dy) why.push('years');
    if (o.option === 'player') u += W.opt === 'player' ? .08 : .04;
    if (o.option === 'team') { u -= W.opt === 'player' ? .12 : W.opt === 'any' ? .01 : .05; if (W.opt !== 'any') why.push('teamopt'); }
    if (W.opt === 'player' && o.option !== 'player') why.push('wantopt');
    const better = my.players.some(x => x !== p && x.role === p.role && !x.sub && Contract.score(x, my) > W.s + 3);
    if (W.role === 'starter' && W.s >= 65) {
      if (o.promise === 'starter') u += .06 + W.w.play * .1;
      else { u -= (o.promise === 'rotation' ? .06 : .03) + (better ? .08 : 0) + W.w.play * .05; why.push('role'); }
    } else if (o.promise === 'starter' || o.promise === 'rotation') u += .03;
    u += Math.min(.06, (o.bonus || []).length * .02);
    if (!o.core && o.buyout) { const sug = Contract.boSuggest(p, my, { salary: o.salary, end: Contract.addYears(Contract.seasonEnd(my), o.years) }); u += .02 + Math.max(0, Math.min(.05, (1 - o.buyout / sug) * .08)); }   // 바이아웃은 선수에게 이적의 길: 낮을수록 좋아한다
    u += ((my.rep || 2) - 3) * .02 * (1 + W.w.win);
    u += Math.min(.04, S.rounds * .01);                         // 오래 이야기할수록 조금씩 누그러진다
    // 재계약 입장 (js/persona.js stance): 조기 재계약은 쉽게, 조건부는 조건을 맞추면, 시장 평가 · 떠날 생각은 어렵다
    if (S.mode === 'renew') {
      const st = Persona.stance(p, my);
      if (st) {
        if (st.k === 'early') u += .06;
        else if (st.k === 'cond' && st.cond) { const met = st.cond.promise ? o.promise === 'starter' : st.cond.salary ? o.salary >= st.cond.salary : true; u += met ? .04 : -.05; if (!met) why.push(st.cond.promise ? 'role' : 'money'); }
        else if (st.k === 'market') { u -= Player.days(p) > 0 ? .08 : .02; why.push('market'); }
        else if (st.k === 'leave') { u -= st.why.includes('출전 기회') && o.promise === 'starter' ? .08 : .25; why.push('leave'); }
        else if (st.k === 'retire') { u -= .3; why.push('retire'); }
      }
    }
    const need = 1 + K[2];
    return { u, money, need, why, st: S.mode === 'renew' ? Persona.stance(p, my) : null };
  },

  say: {
    accept: ['좋습니다. 이 조건이면 선수도 만족할 겁니다. 서류를 준비하겠습니다.', '선수와 통화했습니다. 이 조건으로 사인하겠다고 합니다.'],
    counter: ['거의 다 왔습니다. 다만 몇 가지는 조정이 필요합니다.', '선수 측 입장을 정리해서 말씀드리겠습니다.', '생각보다 차이가 크진 않네요. 조금만 더 맞춰 주시죠.'],
    low: ['솔직히 이 제안은 진지하게 받아들이기 어렵습니다.', '선수 가치를 너무 낮게 보시는 것 같습니다. 이런 식이면 오래 이야기하기 힘듭니다.'],
    quit: ['더 이야기해 봐야 서로 시간 낭비일 것 같습니다. 협상은 여기까지 하겠습니다.'],
    why: {
      money: a => `연봉은 ${Player.money(a)} 원은 돼야 합니다.`,
      years: (a, W) => `계약 기간은 ${W.years}년을 원합니다.`,
      teamopt: () => '구단 옵션은 선수에게 불리해서 받기 어렵습니다.',
      wantopt: (a, W) => `${W.years}+1년처럼 1년 연장 선수 옵션을 넣어 주셨으면 합니다.`,
      role: () => '주전 보장 없이는 선수가 망설입니다.',
      // 재계약 입장: 예전에는 감점만 하고 이유를 말하지 않아, 에이전트가 같은 연봉만 되풀이했다 (베타 제보)
      market: () => '선수가 시장에서 평가를 받아 보고 싶어 합니다. 조건이 확실히 좋아야 남습니다.',
      leave: (a, W, st) => `솔직히 선수가 팀을 떠날 생각이 큽니다${st && st.why ? ` (${st.why})` : ''}.${st && st.why && st.why.includes('출전 기회') ? ' 주전 보장을 약속하시면 이야기가 달라질 수 있습니다.' : ' 연봉을 꽤 올려야 마음을 돌릴 수 있습니다.'}`,
      retire: () => '선수가 은퇴를 고민하고 있습니다. 연봉으로 마음을 돌리기는 어렵습니다.',
    },
  },

  // 제안 보내기 → 에이전트 답
  offer(p, S, o) {
    const W = this.wants(p), K = this.KIND[this.agent(p).kind], R = this.judge(p, S, o), r = G.rand(p.id + S.date + S.rounds, 'say');
    S.rounds++;
    S.log.push({ who: 'me', text: this.offerText(o) });
    if (R.u >= R.need && S.mode === 'fa' && (S.pending || Market.bid(p, o) === 'wait')) {
      const up = !S.pending; S.pending = true; S.bid = o; S.date = Clock.today();
      const dl = Market.deadline(p), n = Market.rivals(p.id);
      S.log.push({ who: 'agent', text: up ? `좋은 조건입니다. 다만 선수가 ${n ? `다른 팀 ${n}곳의 제안도 받아 둔 상태라` : '다른 팀 이야기도 들어 보고 싶어 해서'} 함께 검토하겠습니다. ${Fmt.dayLabel(dl)}까지 답을 드리겠습니다.\n\n(그 전에 조건을 올려 다시 제안할 수 있습니다)`
        : `수정 조건 잘 받았습니다. 선수에게 전달하겠습니다. 결정은 ${Fmt.dayLabel(dl)}입니다.` });
      return 'wait';
    }
    if (R.u >= R.need) {
      S.done = true; S.deal = o; S.hold = Store.addDays(Clock.today(), this.HOLD);
      S.log.push({ who: 'agent', text: this.pick(this.say.accept, r) + `\n\n(${S.hold.replace(/-/g, '.')}까지 계약서에 사인해 주세요. 그때까지는 다른 팀과 계약하지 않습니다)` });
      return 'deal';
    }
    const low = R.u < R.need - .25;
    S.patience -= low ? 2 : 1;
    if (S.patience <= 0) {
      S.cool = Store.addDays(Clock.today(), 7);
      if (S.mode === 'transfer') { const b = Transfer.open$(p.id); if (b) b.status = 'rejected'; }
      S.log.push({ who: 'agent', text: this.say.quit[0] + '\n\n(7일 동안 다시 협상할 수 없습니다)' });
      if (Player.isMine(Player.find(p.id).t)) { const m = World.morale(); m[p.id] = (m[p.id] || 0) - 2; }
      return 'quit';
    }
    if (low) { S.log.push({ who: 'agent', text: this.pick(this.say.low, r) + (this.agent(p).kind === 'tough' ? ' 요구 조건을 다시 생각해 봐야겠군요.' : '') }); if (this.agent(p).kind === 'tough') S.ask = Contract.r1(S.ask * 1.03); return 'low'; }
    // 요구 연봉은 S.ask(기본)에 두고, 유망주 보호면 그 위에 +10%를 얹어 비교한다.
    //   예전에는 깎인 요구액(= 제시액)을 S.ask에 넣은 뒤 다시 +10%를 얹어, 말한 금액을 맞춰도 계속 거절했다 (베타 제보: "2.5억으로 맞춰 주시면" → 2.5억 제시 → 같은 답)
    const eff = o.salary + (o.signing || 0) / o.years, mul = o.prot && typeof Prospect !== 'undefined' ? Prospect.RAISE : 1, A = S.ask * mul;
    let A2 = Contract.r1(Math.max(eff, A - (A - eff) * K[3]));
    // 조건부 잔류(연봉 조건)를 못 맞췄으면 그 조건 금액을 분명히 말한다 (예전에는 '방금 부른 금액은 돼야 한다'만 되풀이해 협상이 맴돌았다)
    const cs = R.st && R.st.k === 'cond' && R.st.cond && R.st.cond.salary; if (cs && o.salary < cs) A2 = Contract.r1(Math.max(A2, cs + (o.signing || 0) / o.years));
    const short = Math.max(0, R.need - R.u);   // 연봉 말고 모자란 몫: 연봉을 그만큼 더 올리면 된다
    const bump = !R.why.includes('money') && A2 <= eff + .05;
    if (bump) A2 = Contract.r1(Math.max(eff + .1, eff + A * Math.min(.5, short + .02)));   // 연봉은 맞았는데 다른 조건(재계약 입장 등)이 모자라면: 그만큼 연봉을 더 올리면 된다고 분명히 말한다
    S.ask = Contract.r1(Math.min(S.ask, A2 / mul));   // 기본 요구액은 양보만 한다 (올라가면 연봉을 올려도 '요구액 대비'가 그대로라 협상이 끝나지 않는다)
    const lines = R.why.filter(k => this.say.why[k]).slice(0, 2).map(k => this.say.why[k](A2, W, R.st));
    if (bump) lines.push(`연봉을 ${Player.money(A2)} 원까지 올려 주시면 사인하겠습니다.${mul > 1 ? ' (유망주 보호 계약 포함)' : ''}`);
    S.log.push({ who: 'agent', text: `${this.pick(this.say.counter, r)}\n\n${lines.join('\n') || `연봉을 ${Player.money(A2)} 원까지 올려 주시면 됩니다.${mul > 1 ? ' (유망주 보호 계약 포함)' : ''}`}` });
    return 'counter';
  },
  offerText(o) {
    return [`연봉 ${Player.money(o.salary)} 원 · ${Contract.term(o.years, o.option)}`,
      o.signing ? `계약금 ${Player.money(o.signing)} 원` : '', o.promise && o.promise !== 'none' ? Contract.PROMISE[o.promise] : '',
      (o.bonus || []).length ? `보너스: ${o.bonus.map(b => Contract.BONUS[b]).join(', ')}` : '', o.prot ? '유망주 보호 · 고액 바이아웃' : o.core ? '핵심 플랜 계약 (바이아웃 없음)' : o.buyout ? `바이아웃 ${Player.money(o.buyout)} 원` : '바이아웃 없음'].filter(Boolean).join('\n');
  },

  // 질문 (협상마다 한 번씩)
  QUESTIONS: [['top', '가장 중요하게 보는 게 뭡니까?'], ['rivals', '다른 팀 제안이 있습니까?'], ['years', '계약 기간과 옵션은 어떻게 생각합니까?'], ['role', '역할은 어떻게 생각합니까?']],
  answer(p, S, q) {
    const W = this.wants(p), A = this.agent(p);
    S.asked[q] = true;
    S.log.push({ who: 'me', text: this.QUESTIONS.find(x => x[0] === q)[1] });
    const top = Object.entries(W.w).filter(([k]) => S.mode === 'renew' || k !== 'loyal').sort((a, b) => b[1] - a[1]);   // 다른 팀 선수에게 '지금 팀과의 의리'가 제일 중요하다고 하면 모순
    const txt = {
      top: `선수가 가장 중요하게 보는 건 ${this.TOP[top[0][0]]}이고, 그다음은 ${this.TOP[top[1][0]]}입니다.`,
      rivals: S.mode === 'renew' && !S.rivals && !Market.stove(Clock.today()) ? '계약 기간 중이라 다른 팀이 정식으로 제안할 수는 없죠. 관심을 보인다는 이야기는 들립니다만.' : S.rivals ? (A.kind === 'tough' ? `${S.rivals + 1}개 팀이 구체적인 조건을 보내왔습니다. 시간이 많지 않습니다.` : `${S.rivals}개 팀이 관심을 보이고 있습니다.`) : (A.kind === 'tough' ? '그건 말씀드리기 곤란합니다.' : '아직 구체적인 제안은 없습니다.'),
      years: `${W.years}년을 원합니다. ${W.opt === 'player' ? `${W.years}+1년이라면 연장 선택권(+1년)은 선수가 갖는 조건이어야 합니다.` : W.opt === 'any' ? '+1년 옵션은 크게 상관없습니다.' : '+1년 구단 옵션은 가능하면 피하고 싶습니다.'}`,
      role: W.role === 'starter' && W.s >= 65 ? '선수는 주전으로 뛰길 원합니다. 약속해 주시면 큰 힘이 될 겁니다.' : '경쟁은 각오하고 있습니다. 기회만 주시면 됩니다.',
    }[q];
    S.log.push({ who: 'agent', text: txt });
  },

  // ---------- 채팅 창 ----------
  can(p, mode) {
    if (App.state.unemployed) return '무직 상태에서는 구단 업무를 볼 수 없습니다. 커리어 › 다른 팀 보기에서 새 팀을 구하세요.';
    const hit = Player.find(p.id); if (!hit) return '선수를 찾을 수 없습니다.';
    if (mode === 'transfer') { const b = Transfer.open$(p.id); if (!b || b.status !== 'agreed') return '바이아웃 조항이 있는 선수만 계약 기간 중에 데려올 수 있습니다.'; }
    if (mode === 'fa' && !p.free && !(Player.days(p) < 0)) return `계약 기간 중인 선수입니다. 계약이 끝나는 ${p.contractEnd ? p.contractEnd.replace(/-/g, '.') : '-'} 이후에 협상할 수 있습니다.`;
    const S = Contract.st().neg[p.id];
    if (S && S.cool && S.cool > Clock.today()) return `협상이 결렬됐습니다. ${S.cool.replace(/-/g, '.')}부터 다시 협상할 수 있습니다.`;
    return null;
  },
  open(pid, mode = 'renew') {
    const hit = Player.find(pid); if (!hit) return;
    const { p, t } = hit;
    if (!Contract.agent(p) && mode !== 'transfer') return this.sheet(pid, mode);   // 1군 · OVR 75 이상은 에이전트 (js/contract.js agent). 바이아웃 영입은 2군 · 아카데미 선수라도 에이전트와 개인 조건부터
    const no = this.can(p, mode); if (no) { UI.toast(no, 3200); return; }
    const S = this.session(p, mode), A = this.agent(p), my = Roster.team();
    const cur = !p.free ? Contract.of(p, t) : null;
    document.querySelectorAll('.ng-back').forEach(x => x.remove());
    const back = document.createElement('div');
    back.className = 'ng-back';
    const opts = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('');
    const room = () => Club.wageRoom(my) + (mode === 'renew' && cur ? cur.salary : 0);
    back.innerHTML = `
      <div class="ng" role="dialog" aria-modal="true">
        <button class="pp-x" aria-label="닫기">×</button>
        <aside class="ng-side" style="--c:${t.color || '#555'}">
          ${G.face(p, 'ng-ph')}
          <b class="ng-name">${G.ovr(p, 'lg')}${UI.esc(p.name)}</b>
          <span class="ng-sub">${G.pos(p.role, true)} · ${p.age || '-'}세 · ${UI.esc(t.short)}</span>
          <dl class="cr-dl">
            <dt>현재 계약</dt><dd>${cur ? `${Player.money(cur.salary)} · ${Contract.label(cur)}` : '없음 (FA)'}</dd>
            <dt>에이전트</dt><dd>${UI.esc(A.name)} <small>${UI.esc(A.agency)}</small></dd>
            <dt>성향</dt><dd>${this.KIND[A.kind][0]}</dd>
            <dt>연봉 여유</dt><dd class="ng-room"></dd>
            ${my.league === 'LCK' ? '<dt>균형 지출 부담금</dt><dd class="ng-tax"></dd>' : ''}
          </dl>
          <div class="ng-pat"><span>인내심</span><div class="ng-pbar"></div></div>
        </aside>
        <section class="ng-main">
          <div class="ng-head">${({ renew: '재계약 협상', fa: 'FA 계약 협상', transfer: `바이아웃 영입 · 개인 조건 협상 <small>합의하면 바이아웃 ${Player.money((Transfer.open$(p.id) || {}).fee || 0)} 원 지급</small>` })[mode]} <small>${UI.esc(my.name)}</small></div>
          <div class="ng-log"></div>
          <div class="ng-qs"></div>
          <form class="ng-form" novalidate>
            <label><span>연봉 (억 원)</span><input name="salary" type="number" step="any" min="0.1"></label>
            <label><span>보장 기간${typeof Life !== 'undefined' && Life.maxYears(p) != null && Life.maxYears(p) <= 3 ? ` <small>입대 기한까지 최대 ${Math.max(1, Life.maxYears(p))}년</small>` : ''}</span><select name="years">${[1, 2, 3].filter(y => y === 1 || typeof Life === 'undefined' || Life.maxYears(p) == null || y <= Life.maxYears(p)).map(y => `<option value="${y}">${y}년</option>`).join('')}</select></label>
            <label><span>+1년 연장 옵션</span><select name="option"><option value="">없음</option><option value="player">+1년 · 선수가 결정</option><option value="team">+1년 · 구단이 결정</option></select></label>
            <div class="ng-term"><span>계약 형태</span><b></b></div>
            <label><span>계약금 (억 원)</span><input name="signing" type="number" step="any" min="0" value="0"></label>
            <label><span>역할 약속</span><select name="promise">${opts(Contract.PROMISE, 'none')}</select></label>
            <label><span>계약 종류</span><select name="core"><option value="1">핵심 플랜 · 바이아웃 없음</option><option value="0">로테이션 · 바이아웃 조항</option>${typeof Prospect !== 'undefined' && mode === 'renew' && Prospect.can(p) ? '<option value="2">유망주 보호 · 고액 바이아웃 (요구 연봉 +10%)</option>' : ''}</select></label>
            <label class="ng-bo"><span>바이아웃 (억 원) <small>낮을수록 선수가 좋아합니다</small></span><input name="buyout" type="number" step="any" min="0.5"></label>
            <div class="ng-bonus"><span>성과 보너스</span>${Object.entries(Contract.BONUS).map(([k, l]) => `<label><input type="checkbox" name="bonus" value="${k}"> ${l}</label>`).join('')}</div>
            <div class="ng-act"><button type="button" class="btn-ghost ng-quit">협상 종료</button><button type="submit" class="btn-primary ng-send">제안 보내기</button></div>
          </form>
        </section>
      </div>`;
    document.body.appendChild(back);
    const f = $('.ng-form', back);
    // 휴대폰: 버튼 줄을 창 맨 아래로 (입력 칸 안에 있으면 그 칸이 보일 때만 아래에 붙는다)
    if (matchMedia('(max-width: 760px)').matches) { f.id = 'ng-form-live'; const act = $('.ng-act', back); act.querySelector('.ng-send').setAttribute('form', 'ng-form-live'); act.classList.add('ng-act-bottom'); back.querySelector('.ng').appendChild(act); }
    f.salary.value = ((S.deal || S.bid) ? (S.deal || S.bid).salary : S.ask).toFixed(1);
    f.years.value = String(this.wants(p).years);
    { const sug = Contract.boSuggest(p, my, { salary: +f.salary.value || 1, end: Contract.addYears(Contract.seasonEnd(my), +f.years.value || 1) }), prev = S.deal || S.bid;
      const starterHere = !my.players.some(x => x !== p && x.role === p.role && !x.sub && Contract.score(x, my) > Contract.score(p, my) + 2);
      f.core.value = prev ? (prev.prot && f.core.querySelector('[value="2"]') ? '2' : prev.core === false ? '0' : '1') : starterHere ? '1' : '0'; f.buyout.value = String(prev && prev.buyout || sug); }
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); Router.go(Router.current()); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    const draw = () => {
      $('.ng-log', back).innerHTML = S.log.map(m => `<div class="ng-msg ${m.who}"><b>${m.who === 'me' ? '나' : UI.esc(A.name)}</b><p>${UI.esc(m.text).replace(/\n/g, '<br>')}</p></div>`).join('');
      $('.ng-log', back).scrollTop = 1e6;
      $('.ng-pbar', back).innerHTML = Array.from({ length: S.max }, (_, i) => `<i class="${i < S.patience ? 'on' : ''}"></i>`).join('');
      $('.ng-term b', back).textContent = Contract.term(+f.years.value, f.option.value || null);
      { const bo = $('.ng-bo', back); if (bo) bo.style.display = f.core.value !== '0' ? 'none' : ''; }
      const rm = room(), off = +f.salary.value || 0;
      const tx = $('.ng-tax', back); if (tx) { const a = Club.tax(my), b = Club.tax(my, { pid: p.id, salary: off }); tx.innerHTML = `${Player.money(b.tax)} <small>${b.tax > a.tax ? `+${Player.money(b.tax - a.tax)}` : '변화 없음'}</small>`; }
      $('.ng-room', back).innerHTML = `<span class="${rm - off < 0 ? 'warn' : ''}">${rm - off >= 0 ? '' : '−'}${Player.money(Math.abs(rm - off))}</span> <small>제안 후</small>`;
      const over = S.done || S.cool;
      $('.ng-qs', back).innerHTML = S.pending ? `<small class="ng-hold">검토 중 · ${Fmt.dayLabel(Market.deadline(p))} 결정 — 조건을 올려 다시 제안할 수 있습니다</small>` : over ? (this.held(S) ? `<button class="btn-primary ng-sign">계약서에 사인</button><small class="ng-hold">${S.hold.replace(/-/g, '.')}까지 사인하지 않으면 합의가 무효가 됩니다</small>` : '') : this.QUESTIONS.filter(([k]) => !S.asked[k]).map(([k, l]) => `<button class="btn-ghost btn-sm" data-q="${k}">${l}</button>`).join('');
      $$('input,select,button', f).forEach(x => { if (!x.classList.contains('ng-quit')) x.disabled = !!over; });
      { const sd = $('.ng-send', back); if (sd) sd.disabled = !!over; }
      $$('[data-q]', back).forEach(b => b.onclick = () => { this.answer(p, S, b.dataset.q); draw(); });
      const sign = $('.ng-sign', back); if (sign) sign.onclick = () => { if (this.finish(p, t, S, mode)) close(); else draw(); };
    };
    f.oninput = draw;
    f.onsubmit = e => {
      e.preventDefault();
      const core = f.core.value === '1', prot = f.core.value === '2', o = { prot, salary: Contract.r1(+f.salary.value || 0), years: +f.years.value, option: f.option.value || null, signing: Contract.r1(+f.signing.value || 0), promise: f.promise.value, core, buyout: core || prot ? null : (+f.buyout.value || null), bonus: $$('[name=bonus]:checked', f).map(x => x.value) };
      if (o.salary <= 0) { UI.toast('연봉을 입력하세요'); return; }
      this.offer(p, S, o); draw();
    };
    $('.ng-quit', back).onclick = close;
    back.addEventListener('click', e => { if (e.target === back || e.target.closest('.pp-x')) close(); });
    draw();
  },

  // 합의 후 사인 대기: 이 기간에는 다른 팀이 데려가지 않는다. 지나면 합의가 무효
  HOLD: 3,
  held(S) { return !!(S && S.done && S.deal && !S.signed && !S.lapsed && S.hold && S.hold >= Clock.today()); },
  // 사인할 수 있는 상태인지 (그사이 다른 팀과 계약했거나 이적 합의가 깨졌으면 불가)
  signable(p, t, S, mode) {
    if (!this.held(S)) return '합의 기한이 지났습니다. 다시 협상해야 합니다.';
    if (mode === 'fa' && !p.free && !(Player.days(p) < 0)) return `${Sim.josa(p.name, '은', '는')} 이미 ${Sim.josa(t.short, '과', '와')} 계약했습니다.`;
    if (mode === 'transfer') { const b = Transfer.open$(p.id); if (!b || b.status !== 'agreed') return '구단 간 이적 합의가 유효하지 않습니다.'; }
    if (mode === 'renew' && !Player.isMine(t)) return `${Sim.josa(p.name, '은', '는')} 이미 팀을 떠났습니다.`;
    // 연봉 예산: 이 계약으로 선수단 연봉이 예산의 65%를 넘으면 이사회 승인이 필요하다.
    //   조금(예산의 5% 안) 넘으면 이사회 신뢰가 55 이상일 때 마지못해 승인(신뢰 -2), 그보다 많이 넘으면 신뢰 75 이상이어야 승인(신뢰 -5)
    const my = Roster.team(), cur = mode === 'renew' && !p.free ? Contract.of(p, t).salary : 0, after = Club.wageRoom(my) + cur - ((S.deal || {}).salary || 0), B = Club.budget(my), trust = World.rel().board;
    if (after < 0 && !(mode === 'renew' && ((S.deal || {}).salary || 0) <= cur)) {
      const need = after >= -B * .05 ? 55 : 75;
      if (trust < need) return `이사회가 예산 초과 계약을 승인하지 않았습니다. 이 계약이면 연봉 예산을 ${Player.money(-after)} 원 넘습니다. 다른 선수를 내보내 여유를 만들거나 연봉을 낮춰 주세요.`;
      S._overBudget = need === 55 ? 2 : 5;
    }
    return null;
  },

  // 사인: 계약 기록 · 계약금 장부 · 메시지
  finish(p, t, S, mode) {
    const no = this.signable(p, t, S, mode); if (no) { UI.toast(no, 3200); return false; }
    if (mode === 'transfer') {   // 바이아웃 지급: 선수와 합의한 뒤 마지막에 (구단은 거절할 수 없다)
      const b = Transfer.open$(p.id), fee = b ? b.fee : 0, bal = typeof Fin !== 'undefined' ? Fin.bal(Roster.team()) : 999;
      if (fee > bal + Club.budget(Roster.team()) * .1) { UI.toast(`구단 잔고(${Player.money(Math.max(0, bal))} 원)로는 바이아웃 ${Player.money(fee)} 원을 낼 수 없습니다.`, 3800); return false; }
      if (!confirm(`${t.short}에 바이아웃 ${Player.money(fee)} 원을 지급하고 ${p.name} 영입을 확정할까요?\n\n(구단 잔고 ${Player.money(bal)} 원)`)) return false;
    }
    const my = Roster.team(), o = S.deal, cur = !p.free ? Contract.of(p, t) : null;
    const fee = mode === 'transfer' ? (Transfer.open$(p.id) || {}).fee : 0;
    // 계약 기간은 이번 시즌부터 센다 (예전에는 재계약 때 남은 계약 끝에 덧붙여, 여러 번 재계약하면 2035년처럼 끝없이 늘었다). 남은 기간보다 짧아지지는 않는다
    const end = mode === 'renew' ? Contract.renewEnd(my, o.years, cur && cur.end) : Contract.addYears(Contract.seasonEnd(my), o.years);
    if (S._overBudget) { World.apply({ board: -S._overBudget }, {}); Inbox.push({ from: { name: '이사회', role: 'board' }, subject: '예산 초과 계약 승인', body: `${Sim.josa(p.name, '과', '와')}의 계약은 연봉 예산을 넘지만 이번에는 승인했습니다. 앞으로 지출을 줄여 주시기 바랍니다.` }); S._overBudget = 0; }
    if (mode === 'transfer') Transfer.complete(p.id);
    Contract.sign(p.id, my.id, { salary: o.salary, end, option: o.option, core: o.core !== false, buyout: o.core === false ? (o.buyout || (o.prot ? Contract.boSuggest(p, my, { salary: o.salary, end }) : null)) : null, promise: o.promise, bonus: o.bonus, signing: o.signing, years: o.years });
    if (mode === 'transfer') { const from = App.db.teams.find(x => x.id === t.id); Inbox.push({ from: { name: `${t.short} 단장`, role: 'board' }, subject: `${t.short}: ${p.name} 바이아웃 수령 확인`, body: `바이아웃 ${Player.money(fee || 0)} 원을 받았습니다. 계약서 조항대로 이적을 허락합니다. ${p.name} 선수의 앞날을 응원합니다.` }); void from; }
    if (p.gen && Squad.gen()[p.id]) { Squad.gen()[p.id].contractEnd = end; Squad.apply(); }   // 아카데미 출신(생성 유스): 계약 만료일은 유스 기록에
    if (typeof Prospect !== 'undefined' && mode === 'renew') { if (o.prot) { if (!Prospect.st()[p.id] && typeof Rel !== 'undefined') Rel.add(p.id, 3, '유망주 보호 계약'); Prospect.lock(p); } else delete Prospect.st()[p.id]; }
    if (o.signing) World.ledger().push({ date: Clock.today(), label: `${p.name} 계약금`, amount: -Math.round(o.signing * 1e8) });
    if (o.promise === 'starter' || o.promise === 'rotation') (App.state.promises ||= []).push({ pid: p.id, kind: o.promise, date: Clock.today(), due: end, src: 'contract' });
    S.done = true; S.signed = true;
    Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: mode === 'renew' ? `${p.name} 재계약 완료` : `${p.name} 영입 완료`,
      body: `${Sim.josa(p.name, '과', '와')} 계약을 마쳤습니다. 오피셜은 내일 발표됩니다.\n\n${this.offerText(o)}\n계약 만료: ${Contract.label({ end, option: o.option })}` });
    const lbl = Contract.label({ end, option: o.option });
    Market.post(mode === 'renew' ? `[오피셜] ${my.short}, ${Sim.josa(p.name, '과', '와')} 재계약` : `[오피셜] ${p.name}, ${my.short} 입단`,
      mode === 'renew' ? `${Sim.josa(my.name, '이', '가')} ${G.ROLE_KO[p.role] || ''} ${Sim.josa(p.name, '과', '와')} 재계약했습니다. 계약은 ${lbl}까지입니다.`
        : mode === 'transfer' ? `${Sim.josa(my.name, '이', '가')} ${t.name}의 ${G.ROLE_KO[p.role] || ''} ${p.name}의 바이아웃 ${Player.money(fee || 0)} 원을 지급하고 영입했습니다. 계약은 ${lbl}까지입니다.`
        : `FA ${Sim.josa(p.name, '이', '가')} ${Sim.josa(my.name, '과', '와')} 계약했습니다. 계약은 ${lbl}까지입니다.`, p.id, 1);
    UI.toast(mode === 'renew' ? `${p.name} 재계약 완료` : `${p.name} 영입 완료`);
    return true;
  },

  // ---------- 2군·아카데미·코치: 계약서 한 장 ----------
  sheet(pid, mode) {
    if (App.state.unemployed) { UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다. 커리어 › 다른 팀 보기에서 새 팀을 구하세요.', 3500); return; }
    const { p, t } = Player.find(pid), my = Roster.team();
    if (mode === 'fa') { const no = this.can(p, mode); if (no) { UI.toast(no, 3200); return; } }
    const tier = p.role === 'COACH' ? 'first' : Contract.tier(p);
    const cur = !p.free ? Contract.of(p, t) : null;
    const ask = Contract.r1(Math.max(Contract.pay(p, Contract.score(p, t), my.league) * 1.05, cur ? cur.salary : 0));
    const bid = mode === 'transfer' ? Transfer.open$(p.id) : null, coach = p.role === 'COACH';
    const sug = coach ? 0 : Contract.boSuggest(p, my, { salary: ask, end: Contract.addYears(Contract.seasonEnd(my), 2) }), defCore = coach || (tier === 'first' && !p.sub);
    UI.modal({
      title: `${p.name} — ${mode === 'renew' ? '재계약' : mode === 'transfer' ? '바이아웃 영입' : '계약'} (${coach ? '코칭스태프' : Squad.LV[tier] || '1군'})`,
      body: `<div class="neg">
        <div class="neg-row"><span>현재 연봉</span><b>${cur ? Player.money(cur.salary) + ' 원' : '없음'}</b></div>
        <div class="neg-row"><span>요구 연봉</span><b>${Player.money(ask)} 원</b></div>
        <label class="field"><span>제시 연봉 (억 원)</span><input class="sh-sal" type="number" step="0.05" min="0.05" value="${ask.toFixed(1)}"></label>
        <label class="field"><span>계약 기간</span><select class="sh-yrs"><option value="1">1년</option><option value="2" selected>2년</option><option value="3">3년</option></select></label>
        ${coach ? '' : `<label class="field"><span>계약 종류</span><select class="sh-core"><option value="1" ${defCore ? 'selected' : ''}>핵심 플랜 · 바이아웃 없음</option><option value="0" ${defCore ? '' : 'selected'}>로테이션 · 바이아웃 조항</option>${typeof Prospect !== 'undefined' && t.id === my.id && Prospect.can(p) ? `<option value="2" ${Prospect.st()[p.id] ? 'selected' : ''}>유망주 보호 · 고액 바이아웃 (요구 연봉 +10%)</option>` : ''}</select></label>
        <label class="field"><span>바이아웃 (억 원)</span><input class="sh-bo" type="number" step="0.5" min="0.5" value="${sug}"></label>`}
        ${bid ? `<p class="cr-note">계약서에 사인하면 ${UI.esc(t.short)}에 바이아웃 ${Player.money(bid.fee)} 원을 지급합니다.</p>` : ''}
        <p class="cr-note">${Sim.josa(p.role === 'COACH' ? '코칭스태프' : '2군·아카데미 선수', '은', '는')} 계약서 한 장으로 처리합니다. 요구 연봉 이상이면 사인합니다.</p></div>`,
      actions: [{ label: '취소' }, {
        label: '계약서 보내기', primary: true, onClick: back => {
          const sal = Contract.r1(+$('.sh-sal', back).value || 0), yrs = +$('.sh-yrs', back).value;
          const prot = !coach && ($('.sh-core', back) || {}).value === '2';   // 유망주 보호: 요구 연봉 +10% (js/prospect.js)
          const core = coach || (!prot && ($('.sh-core', back) || {}).value !== '0'), bo = core || prot ? null : (+($('.sh-bo', back) || {}).value || null);
          if (prot && sal < ask * Prospect.RAISE * .97) { UI.toast(`${p.name} 측이 유망주 보호 계약이면 ${Player.money(Contract.r1(ask * Prospect.RAISE))} 원은 받아야 한다고 합니다.`, 3400); return false; }
          if (sal < ask * .97 * (bo && bo < sug ? .97 : 1)) { UI.toast(`${p.name} 측이 거절했습니다. ${Player.money(ask)} 원은 받아야 한다고 합니다.`, 3200); return false; }
          if (bid) { const bal = typeof Fin !== 'undefined' ? Fin.bal(my) : 999; if (bid.fee > bal + Club.budget(my) * .1) { UI.toast(`구단 잔고로는 바이아웃 ${Player.money(bid.fee)} 원을 낼 수 없습니다.`, 3500); return false; } if (!confirm(`${t.short}에 바이아웃 ${Player.money(bid.fee)} 원을 지급하고 영입을 확정할까요?`)) return false; Transfer.complete(p.id); }
          // 2군 · 아카데미 · 코치 재계약도 1군과 같은 기준 (예전에는 남은 계약 끝에 덧붙어 계속 길어졌다)
          const end = p.gen ? Store.addDays(Clock.today(), 365 * yrs) : mode === 'renew' ? Contract.renewEnd(my, yrs, cur && cur.end) : Contract.addYears(Contract.seasonEnd(my), yrs);
          if (p.gen) { Squad.gen()[p.id].contractEnd = end; Squad.apply(); }
          else Contract.sign(p.id, my.id, { salary: sal, end, years: yrs, option: null, bonus: [], core, buyout: bo || (prot ? Contract.boSuggest(p, my, { salary: sal, end }) : null) });
          if (typeof Prospect !== 'undefined' && t.id === my.id) { if (prot) { if (!Prospect.st()[p.id] && typeof Rel !== 'undefined') Rel.add(p.id, 3, '유망주 보호 계약'); Prospect.lock(p); } else delete Prospect.st()[p.id]; }
          Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} ${mode === 'renew' ? '재계약' : '계약'} 완료`, body: `${Sim.josa(p.name, '과', '와')} 연봉 ${Player.money(sal)} 원, ${yrs}년 계약을 맺었습니다.${p.gen ? '' : ' 오피셜은 내일 발표됩니다.'}` });
          if (!p.gen) Market.post(mode === 'renew' ? `[오피셜] ${my.short}, ${Sim.josa(p.name, '과', '와')} 재계약` : `[오피셜] ${p.name}, ${my.short} 입단`, `${Sim.josa(my.name, '이', '가')} ${p.role === 'COACH' ? '코치' : `${Squad.LV[tier] || '1군'} ${G.ROLE_KO[p.role] || ''}`} ${Sim.josa(p.name, '과', '와')} ${yrs}년 계약을 맺었습니다.`, p.id, 1);
          UI.toast('계약을 마쳤습니다'); Router.go(Router.current());
        },
      }],
    });
  },
};

// 합의만 하고 사인하지 않은 계약: 마지막 날 알리고, 기한이 지나면 무효
Engine.on(today => {
  Object.values(Contract.st().neg || {}).forEach(S => {
    if (!S.done || !S.deal || S.signed || S.lapsed || !S.hold) return;
    const hit = Player.find(S.pid); if (!hit) return;
    if (S.hold === today) Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${hit.p.name} 계약서 사인 마감 오늘`, priority: 'todo', ctx: { pid: S.pid, player: hit.p.name },
      body: `${hit.p.name} 측과 합의한 계약서에 아직 사인하지 않았습니다. 오늘 안에 사인하지 않으면 합의가 무효가 됩니다.\n\n${Neg.offerText(S.deal)}`,
      choices: [{ label: '계약서에 사인', act: 'negSign', reply: '계약서에 사인했습니다.' }, { label: '사인하지 않는다', act: 'negDrop', reply: '합의를 없던 일로 했습니다.' }] });
    if (S.hold < today) { S.lapsed = true; Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${hit.p.name} 계약 합의 무효`, body: `기한 안에 계약서에 사인하지 않아 ${hit.p.name} 측과의 합의가 무효가 됐습니다. 다시 협상해야 합니다.` }); }
  });
});
Engine.ACTS.negSign = m => { const S = Contract.st().neg[m.ctx.pid], hit = Player.find(m.ctx.pid); if (S && hit) Neg.finish(hit.p, hit.t, S, S.mode); };
Engine.ACTS.negDrop = m => { const S = Contract.st().neg[m.ctx.pid]; if (S) S.lapsed = true; };
