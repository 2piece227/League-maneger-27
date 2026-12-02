// 선수 성과 보너스 (0.3.14)
//   예전에는 계약서의 성과 보너스(리그 우승 · 국제대회 진출 · 월즈 우승)가 체크만 되고 돈이 나가지 않았다 — 구단은 비용 없이 선수 만족도만 올렸다
//   이제: 조건을 이루는 순간 그 보너스가 계약서에 있는 우리 선수(1군 · 2군)에게 연봉의 일정 비율을 준다 (재정 기록 · 사무국장 메시지)
//     리그 우승 = 정규 시즌 플레이오프 우승 (LCK 플레이오프 · LPL 그랜드 파이널 등, js/career.js TROPHY_OF 'league')
//     국제대회 진출 = 퍼스트 스탠드 · MSI · EWC · 월즈 진출이 정해질 때마다
//     월즈 우승 = 월즈 우승
const Bonus = {
  RATE: { league: .10, intl: .05, worlds: .20 },
  st() { const s = (App.state.pbon ||= {}); s.seen ||= null; s.paid ||= []; return s; },
  amount(salary, k) { return Contract.r1((salary || 0) * (this.RATE[k] || 0)); },
  label(k) { return `${Contract.BONUS[k]} (연봉의 ${Math.round(this.RATE[k] * 100)}%)`; },
  // 지금까지 일어난 일 (대회 id → 종류)
  events(tid) {
    const out = [];
    Object.entries(App.state.champs || {}).forEach(([id, w]) => {
      const e = Schedule.byEvent[id]; if (!e || w !== tid) return;
      if (e.base === 'worlds') out.push(['worlds:' + id, 'worlds', e]);
      else if (typeof Career !== 'undefined' && Career.TROPHY_OF[e.base] === 'league') out.push(['league:' + id, 'league', e]);
    });
    Object.entries(App.state.brk || {}).forEach(([id, l]) => { const e = Schedule.byEvent[id]; if (e && e.league === 'INTL' && (l || []).includes(tid)) out.push(['intl:' + id, 'intl', e]); });
    return out;
  },
  check() {
    const t = Roster.team(); if (!t || App.state.unemployed || typeof Schedule === 'undefined' || !Schedule.byEvent) return;
    const s = this.st(), ev = this.events(t.id);
    if (!s.seen) { s.seen = {}; ev.forEach(([key]) => { s.seen[key] = 1; }); return; }   // 처음에는 이미 지난 일에 주지 않는다
    ev.forEach(([key, k, e]) => {
      if (s.seen[key]) return; s.seen[key] = 1;
      const M = Contract.st().contracts || {};
      const rows = [...t.players, ...(t.cl || [])].map(p => { const c = M[p.id]; return c && (c.bonus || []).includes(k) ? [p, this.amount(c.salary, k)] : null; }).filter(x => x && x[1] > 0);
      if (!rows.length) return;
      const sum = Contract.r1(rows.reduce((a, r) => a + r[1], 0));
      World.ledger().push({ date: Clock.today(), label: `선수 성과 보너스 — ${e.name} ${Contract.BONUS[k]}`, amount: -Math.round(sum * 1e8) });
      s.paid.push({ date: Clock.today(), ev: e.id, kind: k, sum, n: rows.length });
      Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `선수 성과 보너스 지급 — ${Contract.BONUS[k]} ${Player.money(sum)} 원`, link: 'club-finance',
        body: `${e.name} ${Contract.BONUS[k]}으로 계약서에 성과 보너스가 있는 선수에게 보너스를 지급했습니다.\n\n${rows.map(([p, v]) => `■ ${p.name} ${Player.money(v)} 원`).join('\n')}\n\n합계 ${Player.money(sum)} 원 (연봉의 ${Math.round(this.RATE[k] * 100)}%)` });
    });
  },
};
Engine.on(() => { try { Bonus.check(); } catch (e) { console.warn('[bonus]', e); } });
