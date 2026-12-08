// 재정 2단계
//   1) 굿즈·스트리밍 수입을 팀 명성 몫과 선수 명성 몫으로 나눈다 — 스타를 데려오면 굿즈 매출이 오른다 (종목 간판은 따로 크게)
//   2) 모기업 지원: 고정액이 아니라 '이사회가 승인한 예산 안에서 실제 적자를 메우는 돈' (대기업형은 연 2억 정도 남게).
//      예산 안에서 쓰면 잔고가 유지되고, 넘게 쓰면 그만큼 잔고가 준다. 투자 유치형은 조금 덜 메운다, 자립형은 없음
//   3) 월즈 우승 스킨 정산: 우승 다음 해에 스킨이 나오고, 그해 연말(12/31)에 판매 정산금이 들어온다 (2025 우승 T1 → 2026년 말)
(() => {
  const base = Fin.annual.bind(Fin);
  Fin.COVER = { parent: .86, investor: .78, self: 0 };
  Fin.goods = p => {
    if (!p || p.role === 'COACH' || p.level === 'cl' || p.level === 'academy') return 0;
    if (Fame.icon(p)) return 9;   // 종목 간판
    return Math.round(Math.pow(Math.max(0, Fame.player(p) - 40) / 60, 2) * 3 * 10) / 10;
  };
  Fin.annual = function (t) {
    const A = base(t), L = this.LG[t.league] || 1, f = this.fame(t), own = this.owner(t);
    delete A.inc.stream;
    A.inc.goodsTeam = (Math.pow(f / 100, 1.5) * 12 + 2) * L;
    A.inc.goodsPlayer = t.players.reduce((s, p) => s + this.goods(p), 0) * L;
    const other = A.inc.league + A.inc.sponsor + A.inc.goodsTeam + A.inc.goodsPlayer;
    let approved;
    if (this._inA) approved = A.te;   // Club.budget → budgetMul → annual 재귀 방지 (지출만 쓰는 호출)
    else { this._inA = true; try { approved = Club.budget(t); } finally { this._inA = false; } }
    const cov = this.COVER[own] || 0;
    // 실제 적자만큼만 메운다 (이사회 승인 예산 × 보전율이 한도). 예산을 넘게 쓰면 넘은 만큼은 구단 잔고에서 나간다
    if (App.state && App.state.econV2) {
      // 1.1.0 새 커리어: 예산이 실제 연봉에 맞춰 줄었으므로 '예산 × 보전율' 한도 대신, 연봉 한도(예산의 65%)를 넘긴 만큼만 덜 메운다
      //   (예전 한도를 그대로 두면 예산이 줄어든 팀이 운영비 때문에 해마다 적자가 났다). 투자 유치형은 넘긴 몫을 조금 더 떠안는다
      //   넘긴 몫을 떠안는 건 우리 구단만: AI 구단은 재계약으로 연봉이 조금씩 넘는데, 그때마다 잔고가 줄면 예산 배율이 깎여 더 넘는 악순환이 생긴다 (3시즌 시뮬)
      const over = this._inA || t.id !== App.state.teamId || App.state.unemployed ? 0 : Math.max(0, Club.payroll(t) - approved * .65);
      A.inc.parent = cov ? Math.max(own === 'parent' ? 6 : 3, A.te - other + (own === 'parent' ? 2 : 0) - over * (own === 'parent' ? 1 : 1.15)) : 0;
    } else
    A.inc.parent = cov ? Math.max(own === 'parent' ? 6 : 3, Math.min(A.te - other + (own === 'parent' ? 2 : 0), approved * cov - other)) : 0;
    A.ti = Object.values(A.inc).reduce((a, b) => a + b, 0);
    return A;
  };
  Object.assign(Fin.INC_KO, { goodsTeam: '팀 굿즈·중계', goodsPlayer: '선수 굿즈', skin: '월즈 스킨 정산' });

  // ---------- 월즈 우승 스킨 ----------
  Fin.SKIN_SEED = { 2025: 't1', 2026: 'bilibili-gaming' };   // 게임 시작 전 우승 (스킨 정산이 게임 중에 들어온다)
  Fin.worldsWinner = Y => {
    if (Fin.SKIN_SEED[Y]) return Fin.SKIN_SEED[Y];
    const hit = Object.entries(App.state.champs || {}).find(([id]) => id.startsWith(Y + ':') && /worlds/.test(typeof Awards !== 'undefined' ? Awards.base(id) : id));
    return hit ? hit[1] : null;
  };
  Fin.skinValue = t => {
    const top = t.players.filter(p => p.role !== 'COACH').map(p => Fame.icon(p) ? 130 : Fame.player(p)).sort((a, b) => b - a).slice(0, 5);
    return Math.round((12 + Fin.fame(t) * .08 + top.reduce((s, v) => s + v / 100 * 2.5, 0)) * 10) / 10;
  };
  const ye = Fin.yearEnd.bind(Fin);
  Fin.yearEnd = function (today) {
    ye(today);
    const s = this.st(), Y = +today.slice(0, 4), wY = Y - 1;
    if ((s.skin ||= {})[wY]) return;
    const id = this.worldsWinner(wY), t = id && App.db.teams.find(x => x.id === id); if (!t) return;
    s.skin[wY] = 1;
    const v = this.skinValue(t); this.add(t, 'skin', v);
    if (t.id === App.state.teamId && !App.state.unemployed) Inbox.push({ from: { name: '마케팅 담당', role: 'board' }, subject: `${wY} 월즈 우승 스킨 판매 정산 ${this.money(v)}`, link: 'club-finance',
      body: `${wY} 월즈 우승 기념 스킨의 ${Y}년 판매 정산금 ${this.money(v)}이(가) 다음 달 정산에 들어옵니다.\n\n스킨 판매는 팀 명성과 우승 멤버들의 인기에 따라 달라집니다.` });
  };

  // 재정 화면: 선수 굿즈 매출 상위
  const fin = Club.finance.bind(Club);
  Club.finance = async el => {
    await fin(el);
    const t = Club.team(), box = el.querySelector('.fn2-split > div'); if (!box || !t) return;
    const L = Fin.LG[t.league] || 1, top = t.players.map(p => [p, Fin.goods(p) * L]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (!top.length) return;
    const pEl = document.createElement('p'); pEl.className = 'fn2-goods';
    pEl.innerHTML = `<small>선수 굿즈 상위</small> ${top.map(([p, v]) => `<b>${UI.esc(p.name)}</b> ${Fin.money(Math.round(v * 10) / 10)}`).join(' · ')}`;
    box.appendChild(pEl);
  };

  // ---------- 스폰서 행사 ----------
  //   실제 스폰서 이름으로 행사 요청이 온다 (업종별 내용). 전원 참석 · 대표 선수만 · 거절
  //   행사비는 스폰서 연간 계약액에 비례. 응한 만큼 그 스폰서의 '관계'가 쌓여 재계약 금액에 반영된다 (거절하면 깎인다)
  const EV = {
    0: ['브랜드 팬 사인회', '본사 홍보관에서 팬 사인회를 열고 싶어 합니다'], 1: ['새 유니폼 화보 촬영', '다음 시즌 유니폼 화보와 광고 촬영을 요청했습니다'],
    2: ['신제품 체험 콘텐츠', '신제품을 써 보는 체험 영상 촬영을 요청했습니다'], 3: ['TV 광고 촬영', 'TV · 온라인 광고 촬영을 요청했습니다'],
    4: ['게이밍 의자 홍보 콘텐츠', '숙소에서 제품을 쓰는 홍보 콘텐츠를 찍고 싶어 합니다'], 5: ['라이브 방송 이벤트', '플랫폼에서 선수단 라이브 방송 이벤트를 열고 싶어 합니다'],
    x: ['SNS 홍보 콘텐츠', '짧은 SNS 홍보 콘텐츠 촬영을 요청했습니다'],
  };
  const SponEv = {
    mood() { return (Fin.st().sponMood ||= {}); },
    daily(today) {
      const t = Roster.team(); if (!t || App.state.unemployed || (typeof MatchLock !== 'undefined' && MatchLock.on())) return;
      const off = Market.stove(today), r = Fin.r('sev', today);
      if (r > (off ? .045 : .022) || !Engine.once('sponEv:' + today.slice(0, 7) + (r < .011 ? 'b' : ''))) return;
      const L = Fin.ensure(t).map((d, i) => d && d.name ? [d, i] : null).filter(Boolean); if (!L.length) return;
      const [d, i] = L[Math.floor(Fin.r('sevp', today) * L.length)], [name, what] = EV[i] || EV.x, nm = Fin.label(t, d);
      const fee = Math.max(.1, Math.round(d.value * (i === 0 ? .1 : .07) * 10) / 10);
      const day = Away.nextFree(today, 3), dl = Fmt.dayLabel(day);
      const star = t.players.filter(p => p.role !== 'COACH' && !p.sub).sort((a, b) => (Fame.icon(b) ? 200 : Fame.player(b)) - (Fame.icon(a) ? 200 : Fame.player(a)))[0];
      Inbox.push({ from: { name: `${nm} 마케팅팀`, role: 'board' }, subject: `${nm} — ${name} 참석 요청 (${dl})`, priority: 'todo', ctx: { slot: i, ledger: `${nm} ${name}`, ev: `${nm} ${name}`, date: day, pid: star && star.id, on: Store.addDays(day, -1) },
        body: `${nm}(${Fin.SLOTS[i][0]})이 ${what}.\n\n일정: ${dl} 하루 — 전원 참석이면 그날은 훈련 · 스크림이 없습니다.\n행사비: 전원 참석 ${Fin.money(fee)} · ${star ? `${star.name}만 참석 ${Fin.money(Math.round(fee * .6 * 10) / 10)}` : ''}\n스폰서와의 관계는 다음 재계약 금액에 반영됩니다.`,
        choices: [
          { label: '선수단 전원 참석', act: 'sponEv', arg: 'all', fx: { money: Math.round(fee * 1e8), board: 1, fans: 1 }, reply: `${dl} 선수단 일정으로 잡았습니다. 스폰서가 반가워합니다.` },
          star && { label: `${star.name}만 보낸다`, act: 'sponEv', arg: 'star', fx: { money: Math.round(fee * .6 * 1e8) }, reply: `${dl}에 ${star.name}이(가) 대표로 참석합니다.` },
          { label: '일정상 거절한다', act: 'sponEv', arg: 'no', fx: { board: -1 }, reply: '스폰서가 아쉬워했습니다. 다음 재계약 때 영향이 있을 수 있습니다.' },
        ].filter(Boolean) });
    },
  };
  Engine.ACTS.sponEv = (m, how) => {
    const M = SponEv.mood(), k = m.ctx.slot, t = Roster.team();
    M[k] = Math.max(-5, Math.min(5, (M[k] || 0) + ({ all: 1, star: .5, no: -1 })[how]));
    const d = m.ctx.date || Clock.today();
    if (how === 'all') { Away.teamEvent(d, m.ctx.ev || '스폰서 행사'); Engine.ACTS.condAll(m, -.3); }
    if (how === 'star' && m.ctx.pid) Away.set(m.ctx.pid, 'event', d, d, m.ctx.ev || '스폰서 행사');
  };
  // 재계약 금액: 관계 1당 ±3% (최대 ±15%), 재계약하면 관계는 새로 쌓는다
  const mk = Fin.mkDeal.bind(Fin);
  Fin.mkDeal = function (t, i, name, start, perf = 1, salt = '') {
    if (salt === 'renew' && t.id === App.state.teamId) { const M = SponEv.mood(), v = M[i] || 0; perf *= 1 + Math.max(-.15, Math.min(.15, v * .03)); M[i] = 0; }
    return mk(t, i, name, start, perf, salt);
  };
  Engine.on(today => { try { if (App.state.teamId) SponEv.daily(today); } catch (e) { console.warn('[sponEv]', e); } });
  window.SponEv = SponEv;

  // ---------- 스폰서 주관 대회: 레드불 (Red Bull League of Its Own) ----------
  //   레드불이 스폰서인 팀은 매년 스토브리그(12월 초)에 초청전 초대를 받는다. 다른 리그 강팀과 한 판 — 출전료 + 승리 상금, 레드불과의 관계
  const RB = /Red\s?Bull/i;
  Engine.on(today => {
    try {
      const t = Roster.team(); if (!t || App.state.unemployed || today.slice(5) !== '12-05') return;
      const L = Fin.ensure(t), i = L.findIndex(d => d && RB.test(d.name || '')); if (i < 0 || !Engine.once('rbInv:' + today.slice(0, 4))) return;
      const pool = App.db.teams.filter(x => x.league !== t.league && ['LPL', 'LEC', 'LCK'].includes(x.league)).sort((a, b) => Season.power(b) - Season.power(a)).slice(0, 4);
      const o = pool[Math.floor(Fin.r('rbo', today) * pool.length)] || App.db.teams.find(x => x.id !== t.id);
      const p = Math.max(.2, Math.min(.8, .5 + (Season.power(t) - Season.power(o)) / 40)), fee = 1, prize = 1.5, day = Away.nextFree(today, 6), dl = Fmt.dayLabel(day);
      Inbox.push({ from: { name: 'Red Bull 이스포츠', role: 'board' }, subject: `Red Bull League of Its Own ${today.slice(0, 4)} 초청`, priority: 'todo', ctx: { slot: i, ledger: 'Red Bull 초청전', date: day, on: Store.addDays(day, -1) },
        body: `레드불이 주관하는 초청전 'Red Bull League of Its Own'에 ${Sim.josa(t.name, '을', '를')} 초대합니다.\n\n일정: ${dl} (그날은 선수단 전원 일정 — 훈련 · 스크림 없음)\n상대: ${o.name} (${o.league})\n출전료 ${Fin.money(fee)} · 승리 상금 ${Fin.money(prize)}\n\n쇼매치라 순위에는 영향이 없지만, 팬들과 스폰서가 크게 주목하는 무대입니다. 선수들은 조금 지칩니다.`,
        choices: [
          { label: '참가한다', odds: p, outcomes: [
            { act: 'rbEv', arg: 'win', fx: { money: Math.round((fee + prize) * 1e8), fans: 4, board: 2, moraleAll: 1 }, reply: `${dl} 초청전에서 ${Sim.josa(o.short, '을', '를')} 꺾었습니다! 레드불 무대에서 이겨 팬들이 열광합니다.` },
            { act: 'rbEv', arg: 'lose', fx: { money: Math.round(fee * 1e8), fans: 1 }, reply: `${dl} 초청전에서 ${o.short}에 졌습니다. 그래도 팬들은 즐거운 쇼매치였다고 합니다.` }] },
          { label: '이번에는 사양한다', act: 'rbEv', arg: 'no', fx: { board: -1 }, reply: '레드불이 아쉬워했습니다.' },
        ] });
    } catch (e) { console.warn('[rb]', e); }
  });
  Engine.ACTS.rbEv = (m, how) => {
    const M = SponEv.mood(), k = m.ctx.slot;
    M[k] = Math.max(-5, Math.min(5, (M[k] || 0) + (how === 'no' ? -2 : 2)));
    if (how !== 'no') { Away.teamEvent(m.ctx.date || Clock.today(), 'Red Bull 초청전'); Engine.ACTS.condAll(m, -.3); }
  };
})();
