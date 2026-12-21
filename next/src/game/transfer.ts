// @ts-nocheck
// 이적 · 임대 · 잉여 선수 · 계약 판단 · 선수 성향 (3.0.0 7단계): 옛 js/transfer.js + loan.js + surplus.js + deal.js + persona.js
//   한 벌로 편 것: Transfer.complete(옛 genmove) · bidFor(옛 prospect) · Persona.stance/stays/refuses/appeal(옛 deal.js가 Deal 판단으로 바꾼 것)
//   Persona의 옛 판단은 xxxOld로 남겼다 (deal.js 뒤로는 쓰지 않음 — 2차에서 지운다)
//   그대로 감싸는 것: board.js의 Transfer.complete(이사회 예산) · negotiate3의 Persona.refuses — 그 파일을 옮길 때 편다
//   확인: node tools/golden/record-career.js 400 --check tools/golden/career-golden.json --next finance,contract,market,season,growth,transfer
import { flags } from './flags';
let $: any = {};
export const ENV = ['$', '$$', 'App', 'Awards', 'Board', 'Bonus', 'Clock', 'Club', 'Coach', 'Contract', 'Engine', 'Fame', 'Fin', 'Fmt', 'G', 'Inbox', 'Lapse', 'Life', 'MOCK', 'Market', 'Neg', 'PStats', 'Player', 'Prospect', 'Rel', 'Roster', 'Schedule', 'Season', 'Sim', 'Squad', 'Store', 'Stove', 'Trade', 'UI', 'World'] as const;
export function link(env) { $ = env; flags.transfer = true; }

// (옛 genmove) 생성 선수 · 우리 팀
const gen = () => $.Squad.gen(), my = () => $.App.state.teamId;

export const Transfer = {
  bids() { return ($.Contract.st().bids ||= []); },
  open$(pid) { this.sweep(); return this.bids().find(b => b.pid === pid && b.dir === 'in' && ['talk', 'agreed'].includes(b.status)); },
  // 선수가 다른 경로(FA 계약 등)로 팀을 옮기면 그 선수에 대한 진행 중 제안은 무효 (베타 제보: HLE에 보낸 제안이 남아, 선수가 우리 팀에 온 뒤 'T1 → T1' 협상이 열렸다)
  sweep() {
    const my = $.App.state.teamId;
    this.bids().forEach(b => {
      if (!['talk', 'agreed', 'pending'].includes(b.status)) return;
      const hit = $.Player.find(b.pid), owner = b.dir === 'in' ? b.from : my;
      if (hit && !hit.p.free && hit.t.id === owner) return;
      b.status = 'void'; b.why = !hit ? '선수 정보 없음' : hit.t.id === my ? '이미 우리 선수' : hit.p.free ? '선수가 FA가 됨' : `${$.Sim.josa(hit.t.short, '으로', '로')} 이적`;
    });
  },
  // 바이아웃 기간 (0.6.0 · 디스코드 제보): 스토브리그(월즈 결승 다음 날 ~ 새 시즌 개막 전)에만. 시즌 중에는 우리도 AI도 바이아웃으로 데려갈 수 없다
  window() { return $.Market.stove($.Clock.today()); },
  nextStove() { const d = $.Clock.today(); return $.Schedule.events.filter(e => e.kind === 'stove' && e.end >= d).sort((a, b) => a.start.localeCompare(b.start))[0] || null; },
  leaving(p) { return !!(($.App.state.preAI || {})[p.id]); },   // 다른 팀과 사전 계약해 떠나기로 한 우리 선수
  gm(t) { const r = $.G.rand(t.id, 'gm'); return { name: `${t.short} 단장`, kind: r < .35 ? 'tough' : r < .85 ? 'normal' : 'kind' }; },

  // 구단이 생각하는 몸값
  price(p, t) {
    const c = $.Contract.of(p, t), s = $.Contract.score(p, t);
    let v = $.Contract.value(p, t) * (p.sub ? .8 : 1.25);
    if (!t.players.some(x => x !== p && x.role === p.role)) v *= 1.3;        // 대체 선수가 없으면 비싸게
    if ((t.rep || 2) >= 4 && !p.sub) v *= 1.15;
    return { v: $.Contract.r1(Math.max(.5, v)), locked: s >= 88 && (t.rep || 2) >= 4 && c.core && $.Fmt.daysBetween($.Clock.today(), c.end || $.Clock.today()) > 365 };   // 트레이드에서도 핵심 선수는 내주지 않는다
  },

  // ---------- 우리 → 다른 구단: 바이아웃 ----------
  open(pid) {
    if ($.App.state.unemployed) { $.UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다. 커리어 › 다른 팀 보기에서 새 팀을 구하세요.', 3500); return; }
    const hit = $.Player.find(pid); if (!hit) return;
    const { p, t } = hit, my = $.Roster.team();
    if (p.free || $.Player.days(p) < 0) { $.Neg.open(pid, 'fa'); return; }
    if (p.role === 'COACH') { const e = $.Contract.of(p, t).end; $.UI.toast(`코치는 FA로만 영입할 수 있습니다. ${p.name} 코치는 ${e ? $.Fmt.dayLabel(e) + ' ' : ''}계약이 끝나면 FA가 됩니다.`, 3500); return; }
    const c = $.Contract.of(p, t);
    if (!c.buyout) {
      const listed = $.Player.shortlist().includes(pid);
      $.UI.modal({ title: `${p.name} 영입 문의`, body: `<p><b>${$.UI.esc(p.name)}</b>${$.Sim.josa(p.name, '은', '는').slice(p.name.length)} 바이아웃 조항이 없습니다.</p>
        <p class="cr-dim">${c.core ? `${$.UI.esc(t.short)}의 핵심 플랜 계약 선수입니다. ` : ''}계약이 끝나는 ${c.end ? $.Fmt.dayLabel(c.end) : '-'} 이후 FA가 되면 영입할 수 있습니다.</p>`,
        actions: [{ label: '닫기' }, { label: listed ? '관심 목록에 있음' : '관심 목록에 추가', onClick: () => { if (!listed) $.Player.toggleShortlist(pid); } }, { label: '트레이드 제안', primary: true, onClick: () => { setTimeout(() => $.Trade.propose(pid), 30); } }] });
      return;
    }
    let b = this.open$(pid);
    if (b && b.buyout && !this.window()) { b.status = 'void'; b.why = '스토브리그 종료'; b = null; }   // 스토브리그에 시작한 협상도 시즌이 열리면 끝난다
    if (!b && !this.window()) { const n = this.nextStove(); $.UI.modal({ title: `${p.name} 바이아웃`, body: `<p>바이아웃은 <b>스토브리그 기간</b>(월즈 결승 다음 날 ~ 새 시즌 개막 전)에만 지급할 수 있습니다.</p>${n ? `<p class="cr-dim">다음 스토브리그: ${$.Fmt.dayLabel(n.start)} ~ ${$.Fmt.dayLabel(n.end)}</p>` : ''}`, actions: [{ label: '닫기' }, { label: $.Player.shortlist().includes(pid) ? '관심 목록에 있음' : '관심 목록에 추가', onClick: () => { if (!$.Player.shortlist().includes(pid)) $.Player.toggleShortlist(pid); } }] }); return; }
    if (!b) { b = { id: 'b' + Date.now().toString(36), dir: 'in', pid, from: t.id, to: my.id, status: 'agreed', buyout: true, fee: c.buyout, date: $.Clock.today(), log: [] }; this.bids().push(b); }
    b.fee = c.buyout;
    $.Neg.open(pid, 'transfer');
  },
  // 개인 조건까지 합의 → 이적 완료 (Neg.finish 가 부른다)
  completeBase(pid) {
    const b = this.open$(pid); if (!b) return;
    b.status = 'done'; b.done = $.Clock.today();
    $.World.ledger().push({ date: $.Clock.today(), label: `${$.Player.find(pid)?.p.name || pid} 바이아웃`, amount: -Math.round(b.fee * 1e8) });
    const from = $.App.db.teams.find(x => x.id === b.from); if (from && typeof $.Fin !== 'undefined') $.Fin.add(from, 'transfer', b.fee);
  },

  // ---------- 다른 구단 → 우리: 바이아웃 지급 ----------
  //   바이아웃 조항이 있는 우리 선수에게 다른 구단이 개인 조건을 먼저 제시하고, 선수가 동의하면 바이아웃을 지급한다 (구단은 막을 수 없다)
  //   선수가 거절하는 경우: 우리 팀에서 주전 · 관계가 좋음 · 사기가 높음 · 의리
  bidForBase(today) {
    const my = $.Roster.team(), stove = $.Schedule.events.some(e => e.kind === 'stove' && e.start <= today && today <= e.end);
    if (!stove) return;   // 바이아웃은 스토브리그에만 (0.6.0)
    const listed = $.Contract.st().listed || {};
    if ($.Engine.rnd('bid') > (stove ? .06 : .015) + (Object.keys(listed).length ? .1 : 0)) return;
    const cands = [...my.players, ...(my.cl || [])].filter(p => !p.free && !this.leaving(p) && $.Contract.of(p, my).buyout && $.Player.days(p) > 30 && (my.players.includes(p) && !p.sub || listed[p.id] || $.Engine.rnd('cl' + p.id) < .35) && !($.Contract.st().contracts[p.id]?.signed > $.Store.addDays(today, -60)) && !this.bids().some(b => b.pid === p.id && b.dir === 'out' && b.date > $.Store.addDays(today, b.status === 'rejected' ? -90 : -30)));
    if (!cands.length) return;
    const req = cands.filter(p => listed[p.id]);
    const p = (req.length ? req : cands)[Math.floor($.Engine.rnd('who') * (req.length || cands.length))], s = $.Contract.score(p, my), c = $.Contract.of(p, my);
    const buyers = $.App.db.teams.filter(t => t.id !== my.id && ((t.rep || 2) >= (my.rep || 2) - 1 || t.players.filter(x => x.role === p.role).every(x => $.Contract.score(x, t) < s)) && (p.nation !== 'South Korea' || ['LCK', 'LPL'].includes(t.league)) && t.players.filter(x => x.role === p.role).every(x => $.Contract.score(x, t) < s + 4)
      && $.Market.importOk(t, p, 'bo') && $.Club.wageRoom(t) > $.Contract.pay(p, s, t.league) * .5 && (typeof $.Fin === 'undefined' || c.buyout <= $.Fin.bal(t) * .6));   // 잔고의 60% 안에서만 (AI끼리 바이아웃과 같은 기준). 예전에는 잔고가 1.2배만 되면 80억 바이아웃도 바로 냈다
    if (!buyers.length) return;
    const t = buyers[Math.floor($.Engine.rnd('buyer') * buyers.length)], fee = c.buyout;
    const starterThere = t.players.filter(x => x.role === p.role).every(x => $.Contract.score(x, t) < s), rel = typeof $.Rel !== 'undefined' ? $.Rel.of(p.id) : 50, mor = ($.World.morale()[p.id] || 0);
    // 선수의 선택 = 계약 엔진: 새 팀 제안의 만족도 vs 지금 계약으로 남는 만족도 (+ 주전 · 관계 · 사기, 이적 요청 선수는 떠나는 쪽)
    const go = Deal.rate(p, t, $.Market.deal(p, t, 1.05)), cc = $.Contract.of(p, my);
    const stayR = Deal.rate(p, my, { ...cc, promise: cc.promise || 'none' }, 'renew') + ($.Contract.starter(p) ? .05 : 0) + (rel - 50) / 400 + mor * .01 - (listed[p.id] ? .25 : 0) - (starterThere ? .03 : 0);
    const agree = go > stayR + ($.Engine.rnd('agree') - .5) * .1;
    const b = { id: 'b' + Date.now().toString(36) + p.id, dir: 'out', pid: p.id, from: my.id, to: t.id, fee, status: agree ? 'pending' : 'rejected', date: today, buyout: true };
    this.bids().push(b);
    if (agree) {
      this.sell(b);
      $.Inbox.push({ from: { name: `${t.short} 단장`, role: 'board' }, subject: `${t.short}, ${p.name} 바이아웃 ${$.Player.money(fee)} 지급`, priority: 'urgent', link: 'roster-contracts',
        body: `${$.Sim.josa(t.name, '이', '가')} ${p.name}에게 ${starterThere ? '주전 자리를 약속하며 ' : ''}개인 조건을 제시했고, 선수가 동의했습니다. 계약서의 바이아웃 ${$.Player.money(fee)} 원을 지급했습니다.\n\n계약서 조항이라 구단은 이적을 막을 수 없습니다. 이적료는 구단 수입으로 들어옵니다.\n\n(핵심 선수를 지키려면 미리 재계약해 바이아웃 없는 핵심 플랜 계약으로 바꿔 두세요)` });
    } else {
      $.Inbox.push({ from: { name: p.name, role: 'player', photo: p.photo }, subject: `${p.name}, ${t.short}의 제안을 거절했습니다`, link: 'roster-contracts',
        body: `감독님, ${$.Sim.josa(t.short, '이', '가')} 제 바이아웃을 내고 데려가겠다고 연락이 왔었어요. 그래도 저는 여기서 더 해 보고 싶어서 거절했습니다.` });
      if (typeof $.Rel !== 'undefined') $.Rel.add(p.id, 2, `${t.short} 바이아웃 제안 거절`);
    }
  },
  // 다른 구단으로 이적: 이적료 수입 + 새 팀 계약
  sell(b, mult = 1) {
    const hit = $.Player.find(b.pid); if (!hit) return;
    const { p } = hit, t = $.App.db.teams.find(x => x.id === b.to);
    b.fee = $.Contract.r1(b.fee * mult); b.status = 'done'; b.done = $.Clock.today();
    $.World.ledger().push({ date: $.Clock.today(), label: `${p.name} 이적료 수입`, amount: Math.round(b.fee * 1e8) });
    $.Contract.sign(p.id, t.id, $.Market.deal(p, t, 1.05));   // 새 팀 계약도 계약 엔진의 표준 제안
    if (typeof $.Fin !== 'undefined') $.Fin.add(t, 'transfer', -b.fee);
    if (!b.buyout) $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name}, ${$.Sim.josa(t.short, '으로', '로')} 이적 확정`, body: `${$.Sim.josa(p.name, '이', '가')} 이적료 ${$.Player.money(b.fee)} 원에 ${$.Sim.josa(t.name, '으로', '로')} 떠납니다. 오피셜은 내일 발표됩니다.` });
    const my = $.Roster.team();
    $.Market.post(`[오피셜] ${p.name}, ${b.buyout ? '바이아웃으로 ' : ''}${my.short} 떠나 ${$.Sim.josa(t.short, '으로', '로')}`, `${my.name}의 ${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '이', '가')} ${b.buyout ? `바이아웃 ${$.Player.money(b.fee)} 원` : `이적료 ${$.Player.money(b.fee)} 원`}에 ${$.Sim.josa(t.name, '으로', '로')} 이적했습니다.`, p.id, 1);
  },

  // ---------- 최종 (덮어쓰기를 편 것) ----------
  // 이적 완료: 기본 → 다른 팀 생성 선수(아카데미 · 2군 유망주)를 데려왔으면 우리 팀으로 옮기고 명단을 다시 짠다 (옛 genmove)
  complete(pid) {
    if (flags.club) { const b = Transfer.open$(pid), c = $.Board.contract(); if (b && c) c.spent = (c.spent || 0) + b.fee; }   // 바이아웃 지급은 이번 시즌 영입 예산에서 (옛 board.js, 구단 모듈이 있으면)
    const r = Transfer.completeBase(pid);
    const g = gen()[pid];
    if (g && g.org !== my()) { const lv = g.pro || (g.level === 'first' || g.level === 'cl' ? g.level : 'academy'); g.org = my(); delete g.pro; $.Squad.moves()[pid] = lv; }
    $.Squad.apply();
    return r;
  },
  // AI 구단의 우리 선수 영입 제안: 보호 선수는 드물게만 (원래 판정 위에 15%, 옛 prospect) — 그동안만 Contract.of가 보호 선수를 '핵심 플랜'으로
  bidFor(today) {
    const of1 = $.Contract.of;
    $.Contract.of = function (p, t) { const c = of1.call(this, p, t); return c.protect && $.G.rand(p.id + today, 'pt') > .15 ? { ...c, buyout: null, core: true } : c; };
    try { return Transfer.bidForBase(today); } finally { $.Contract.of = of1; }
  },
};

// ---------- 임대 (옛 loan.js) ----------
export const Loan = {
  // 잠정 중단 (베타 제보: 임대 종료일 · 시즌 일정이 엇갈려 대회 도중 로스터가 비는 문제). 다시 열려면 false
  //   중단 중에는 새 임대가 없고, 진행 중이던 임대는 불러올 때 모두 원 소속팀으로 돌아온다
  OFF: true,
  st() { return ($.App.state.loans ||= {}); },
  // 중단: 진행 중인 임대를 모두 끝내고 한 번 알린다
  recallAll() {
    const S = this.st(), L = Object.entries(S); if (!L.length) return;
    L.forEach(([pid]) => { const h = $.Player.find(pid); if (h) delete h.p.loan; delete S[pid]; });
    if (typeof $.Inbox !== 'undefined') $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: '임대 제도 잠정 중단 — 임대 선수 복귀', link: 'roster-first-team',
      body: `임대 제도가 잠정 중단되어 임대 중이던 선수가 모두 돌아왔습니다.\n\n${L.map(([, l]) => `■ ${l.name}`).join('\n')}` });
  },
  active(pid) { const l = this.st()[pid]; return l && $.Clock.today() < l.until ? l : null; },
  can(p) { if (this.OFF) return false; const lv = p.level || 'first'; return !$.App.state.unemployed && p.role !== 'COACH' && !this.active(p.id) && (lv !== 'first' || (p.sub && (p.age || 30) <= 23)); },
  // 행선지: 그 포지션에서 주전으로 뛸 수 있는 팀 (출전 가능성 = 이 선수 점수 − 그 팀 해당 포지션 최고 점수)
  dests(p) {
    const my = $.App.state.teamId, home = $.Roster.team();
    return $.App.db.teams.filter(t => t.id !== my && (t.league === home.league || (t.rep || 2) <= 2)).map(t => {
      const best = $.Market.best(t, p.role), s = $.Contract.score(p, t);
      const top = t.players.filter(x => x.role === p.role).sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0];
      return { t, best, s, d: s - best, ovr: top ? top.ovr : 0 };
    }).filter(x => x.d > -6).sort((a, b) => b.d - a.d || (a.t.rep || 2) - (b.t.rep || 2)).slice(0, 8);
  },
  chance(d) { return d >= 2 ? ['주전 확실', 'good'] : d >= -2 ? ['주전 경쟁', 'mid'] : ['후보 가능성', 'bad']; },
  // 기간: 다음 대회 끝 · 시즌 끝(월즈 결승) 중에서
  terms() {
    const today = $.Clock.today(), Y = $.Schedule.season(), lg = $.Roster.team().league;
    const next = $.Schedule.events.filter(e => e.league === lg && ['regular', 'playoffs'].includes(e.kind) && e.end > $.Store.addDays(today, 30)).sort((a, b) => a.end.localeCompare(b.end))[0];
    const out = []; if (next) out.push([next.end, `${next.short || next.label} 끝까지 (${next.end.slice(5).replace('-', '.')})`]);
    const end = $.Schedule.worldsEnd(Y); if (end > today && (!next || end !== next.end)) out.push([end, `시즌 끝까지 (${end.slice(5).replace('-', '.')})`]);
    if (!out.length) out.push([$.Store.addDays(today, 120), '4개월']);
    return out;
  },
  ask(p, done) {
    const L = this.dests(p), T = this.terms();
    if (!L.length) { $.UI.toast('이 선수를 주전으로 쓸 만한 팀이 없습니다'); return; }
    $.UI.modal({ title: `${$.UI.esc(p.name)} 임대 보내기`, body: `<p class="cr-dim">출전 시간을 얻으면 성장이 빨라집니다. 임대 기간에는 우리 팀에서 쓸 수 없고, 연봉은 임대 팀이 부담합니다.</p>
      <label class="rg-row"><span>기간</span><select class="ch-sort ln-term">${T.map(([v, l]) => `<option value="${v}">${$.UI.esc(l)}</option>`).join('')}</select></label>
      <div class="ln-list">${L.map((x, i) => { const [c, cls] = this.chance(x.d); return `<label class="ln-row"><input type="radio" name="ln" value="${x.t.id}" ${i ? '' : 'checked'}>${$.G.team(x.t, 'xs')}<b>${$.UI.esc(x.t.name)}</b><small>${x.t.league} · ${$.G.ROLE_KO[p.role]} 주전 ${x.ovr ? 'OVR ' + x.ovr : '없음'} (이 선수 ${p.ovr})</small><em class="ln-c ${cls}">${c}</em></label>`; }).join('')}</div>`,
      actions: [{ label: '취소' }, { label: '임대 보내기', primary: true, onClick: back => { const to = ($.$('input[name="ln"]:checked', back) || {}).value, until = $.$('.ln-term', back).value; if (to) this.send(p, to, until); done && done(); } }] });
  },
  send(p, to, until) {
    const t = $.App.db.teams.find(x => x.id === to), my = $.Roster.team();
    this.st()[p.id] = { to, from: my.id, start: $.Clock.today(), until, ovr0: p.ovr || 0, name: p.name, gen: !!p.gen };
    $.Squad.apply();
    $.UI.toast(`${p.name} → ${t.short} 임대 (${until.slice(5).replace('-', '.')}까지)`, 3000);
    $.Market.post(`[오피셜] ${p.name}, ${t.short}로 임대`, `${$.Sim.josa(my.name, '이', '가')} ${$.G.ROLE_KO[p.role]} ${$.Sim.josa(p.name, '을', '를')} ${$.Fmt.dayLabel(until)}까지 ${$.Sim.josa(t.name, '으로', '로')} 임대 보냈습니다. 출전 시간을 얻어 성장하기 위한 선택입니다.`, p.id);
  },
  // Squad.apply 뒤: 임대 중인 선수를 임대 팀 1군으로 옮긴다
  place() {
    const my = $.Roster.team(); if (!my) return;
    if (this.OFF) { if (Object.keys(this.st()).length) { this.recallAll(); $.Squad.apply(); } return; }
    Object.entries(this.st()).forEach(([pid, l]) => {
      if ($.Clock.today() >= l.until) return;
      const lists = [my.players, my.cl || [], my.academy || []], hit = lists.find(L => L.some(p => p.id === pid)); if (!hit) return;
      const p = hit.splice(hit.findIndex(x => x.id === pid), 1)[0], t = $.App.db.teams.find(x => x.id === l.to); if (!t) return;
      p.loan = l; p.level = 'first'; t.players.push(p);
      t.players.sort((a, b) => $.Contract.score(b, t) - $.Contract.score(a, t)); $.MOCK.markSubs(t.players);
    });
  },
  // 매일: 생성 선수는 출전에 따라 성장 · 기간이 끝나면 복귀 + 리포트
  day(today) {
    if (this.OFF) return;
    const S = this.st();
    Object.entries(S).forEach(([pid, l]) => {
      const h = $.Player.find(pid);
      if (today < l.until) { if (h && h.p.gen) { const lp = ($.App.state.lp || {})[pid]; $.Squad.grow(h.p, lp && $.Fmt.daysBetween(lp, today) <= 14 ? 'first' : 'cl'); } return; }
      delete S[pid]; if (h) delete h.p.loan;
      $.Squad.apply();
      const back = $.Player.find(pid), p = back ? back.p : null, t = $.App.db.teams.find(x => x.id === l.to);
      const yr = String(l.start).slice(0, 4), rows = typeof $.PStats !== 'undefined' ? $.PStats.yearRows(yr).concat(String(l.until).slice(0, 4) !== yr ? $.PStats.yearRows(String(l.until).slice(0, 4)) : []).filter(r => r.pid === pid) : [];
      const g = rows.reduce((s, r) => s + r.g, 0), rat = g ? rows.reduce((s, r) => s + r.rat * r.g, 0) / g : 0;
      $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `임대 복귀 — ${l.name} (${t ? t.short : ''})`, link: 'roster-challengers',
        body: `${$.Sim.josa(l.name, '이', '가')} ${t ? t.name : '임대 팀'} 임대를 마치고 돌아왔습니다.\n\n기간 ${l.start.replace(/-/g, '.')} ~ ${l.until.replace(/-/g, '.')}\n공식전 ${g}세트 출전${g ? ` · 평점 ${rat.toFixed(1)}` : ''}\nOVR ${l.ovr0} → ${p ? p.ovr : '-'}\n\n${g >= 10 ? '꾸준히 출전하며 경험을 쌓았습니다.' : '출전 기회가 많지 않았습니다.'} 선수는 2군에 돌아와 있습니다.` });
      if (back && back.p.level === 'first' && back.p.gen !== true && $.Squad.moves()[pid] == null) $.Squad.moves()[pid] = 'cl';
    });
  },
  // 2군 화면 아래: 임대 중인 선수
  card() {
    const L = Object.entries(this.st()).filter(([, l]) => $.Clock.today() < l.until); if (!L.length) return '';
    return `<div class="card"><div class="card-head"><h3>임대 중 <small>${L.length}명</small></h3></div>${L.map(([pid, l]) => { const h = $.Player.find(pid), t = $.App.db.teams.find(x => x.id === l.to);
      return `<div class="ln-cur" data-pid="${pid}">${t ? $.G.team(t, 'xs') : ''}<b>${$.UI.esc(l.name)}</b><small>${t ? t.short : ''} · ${l.until.slice(5).replace('-', '.')}까지 · OVR ${l.ovr0} → ${h ? h.p.ovr : '-'}${h && !h.p.sub ? ' · 주전' : ' · 후보'}</small></div>`; }).join('')}</div>`;
  },
};

// ---------- 잉여 선수 (옛 surplus.js) ----------
export const Surplus = {
  st() { return ($.App.state.surplus ||= {}); },       // pid → { team, date, fee, why }
  bench() { return ($.App.state.benchT ||= {}); },     // pid → 후보가 된 날
  lastSt() { return ($.App.state.lastSt ||= {}); },    // '팀:포지션' → 주전 pid
  WHY: { surplus: '주전 경쟁에서 밀린 잉여 자원', request: '출전 기회를 찾아 이적 요청', displaced: '새 주전 영입으로 자리를 잃음' },
  fee(p, t) { const c = $.Contract.of(p, t); return Math.max($.Contract.BO_MIN.first, Math.round($.Contract.boSuggest(p, t, { ...c, core: false }) * .8 * 2) / 2); },
  list(p, t, why, today) {
    if (this.st()[p.id]) return;
    const fee = this.fee(p, t), c = $.Contract.of(p, t);
    $.Contract.put(p.id, { ...c, core: false, buyout: fee }, 'listed', true);
    this.st()[p.id] = { team: t.id, date: today, fee, why };
    const my = $.Roster.team();
    if ((p.ovr || 0) >= 78 || (my && t.league === my.league)) $.Market.post(why === 'request' ? `[이적 요청] ${t.short} ${p.name}, 출전 기회 찾아 이적 요청` : `[이적 시장] ${t.short}, ${p.name} 이적 허용`,
      why === 'request' ? `${t.name}의 ${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '이', '가')} 출전 기회를 찾아 이적을 요청했습니다. 구단은 이적료 ${$.Player.money(fee)} 원이면 보내 주겠다는 입장입니다.`
        : `${$.Sim.josa(t.name, '이', '가')} ${$.G.ROLE_KO[p.role] || ''} ${p.name}(OVR ${p.ovr})의 이적을 허용했습니다 (${this.WHY[why]}). 이적료는 ${$.Player.money(fee)} 원입니다.`, p.id);
  },
  daily(today) {
    const my = $.App.state.teamId, stove = $.Market.stove(today), S = this.st(), B = this.bench(), LS = this.lastSt();
    $.Market.ai().filter(t => t.id !== my).forEach(t => {
      const P = t.players.filter(x => x.role !== 'COACH' && !x.free);
      $.G.ROLES.forEach(role => {
        const st = P.filter(x => x.role === role && !x.sub).sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0], key = t.id + ':' + role, prev = LS[key];
        P.filter(x => x.role === role && x.sub).forEach(p => {
          B[p.id] ||= today;
          if (S[p.id] || (typeof $.Prospect !== 'undefined' && $.Prospect.on(p, t)) || (typeof $.Stove !== 'undefined' && $.Stove.locked(p))) return;   // 1.1.0: 공식 흐름 선수는 시장에 내놓지 않는다
          const sold = ($.App.state.surplusSold || {})[p.id]; if (sold && $.Fmt.daysBetween(sold, today) < 180) return;   // 이적한 지 180일 안에는 다시 내놓지 않는다
          const benched = $.Fmt.daysBetween(B[p.id], today), P0 = Persona.of(p);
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
    const S = this.st(), my = $.App.state.teamId, bal = typeof $.Fin !== 'undefined' ? $.Fin.bal(t) : 50;
    const c = Object.entries(S).map(([pid, x]) => ({ pid, x, h: $.Player.find(pid) })).filter(({ x, h }) => h && h.t.id === x.team && h.t.id !== t.id && h.t.id !== my && h.p.role === role && (h.p.ovr || 0) >= minOvr && (h.p.ovr || 0) > $.Market.bestOvr(t, role) + 2)
      .map(o => ({ ...o, fee: $.Contract.of(o.h.p, o.h.t).buyout || o.x.fee })).filter(o => o.fee <= bal * .6 && $.Market.importOk(t, o.h.p, 'sb') && !Persona.refuses(o.h.p, t, today))
      .map(o => ({ ...o, deal: $.Market.deal(o.h.p, t, 1.05) })).filter(o => $.Market.affords(t, o.h.p, o.deal.salary)).sort((a, b) => (b.h.p.ovr || 0) - (a.h.p.ovr || 0))[0];
    if (!c) return false;
    const { p, t: from } = c.h;
    if (typeof $.Fin !== 'undefined') { $.Fin.add(t, 'transfer', -c.fee); $.Fin.add(from, 'transfer', c.fee); }
    if (typeof Persona !== 'undefined') Persona.leave(p, from, 'moved');
    $.Market.write(p, t, c.deal); delete S[c.pid]; ($.App.state.surplusSold ||= {})[c.pid] = today;
    $.Market.post(`[오피셜] ${p.name}, ${from.short} → ${t.short} (이적료 ${$.Player.money(c.fee)} 원)`, `${$.Sim.josa(t.name, '이', '가')} ${from.name}의 ${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '을', '를')} 이적료 ${$.Player.money(c.fee)} 원에 데려왔습니다. 주전 자리를 맡습니다.`, c.pid);
    return true;
  },
  // 다른 AI 구단이 사 간다: 그 포지션이 비었거나 확실히 나아지는 팀 · 연봉 여유 · 이적료는 잔고의 60% 안 · 선수가 거절하지 않는 팀
  sell(today, stove) {
    const S = this.st(), my = $.App.state.teamId; let changed = false;
    Object.entries(S).forEach(([pid, x]) => {
      const hit = $.Player.find(pid);
      if (!hit || hit.t.id !== x.team || hit.p.free) { delete S[pid]; return; }   // 이미 떠났다
      const { p, t: from } = hit;
      if (!p.sub) { delete S[pid]; return; }                                     // 다시 주전이 됐다 (이적료 조항은 계약서에 남는다)
      if ($.G.rand(($.App.state.seed || '') + pid + today, 'spl') > (stove ? .25 : .006)) return;   // 시즌 중 이적은 드물다 (실제 리그도 이적 · 바이아웃은 대부분 스토브리그에. 예전 하루 6%라 시즌 중에도 매물이 줄줄이 팔렸다)
      // 안 팔리면 이적료를 내린다: 30일마다 20%씩, 최저 처음의 40% (예전에는 정상급 선수의 이적료가 너무 커 살 팀이 없었다)
      const cut = Math.max(.4, 1 - .2 * Math.floor($.Fmt.daysBetween(x.date, today) / 30)), fee = Math.max($.Contract.BO_MIN.first, Math.round(x.fee * cut * 2) / 2);
      if (fee !== ($.Contract.of(p, from).buyout)) { const c = $.Contract.of(p, from); $.Contract.put(pid, { ...c, core: false, buyout: fee }, 'listed', true); }
      const buyers = $.Market.ai().filter(t => t.id !== from.id && t.id !== my && (p.nation !== 'South Korea' || ['LCK', 'LPL'].includes(t.league)) && $.Market.importOk(t, p, 'sp')
        && t.players.filter(y => y.role === p.role).length < 2 && Math.max(0, ...t.players.filter(y => y.role === p.role && !y.free).map(y => y.ovr || 0)) < (p.ovr || 0) - 2   // 그 팀에서 바로 주전이 될 때만 (실력 기준 — 예전에는 평판이 섞인 점수로 봐 벤치에 앉을 팀으로 팔려 가 다시 매물이 됐다)
        && $.Market.affords(t, p, $.Contract.pay(p, $.Contract.score(p, t), t.league)) && (typeof $.Fin === 'undefined' || fee <= $.Fin.bal(t) * .6) && !Persona.refuses(p, t, today));
      if (!buyers.length) return;
      const t = buyers.sort((a, b) => Persona.appeal(p, b, 1) - Persona.appeal(p, a, 1))[0];
      if (typeof $.Fin !== 'undefined') { $.Fin.add(t, 'transfer', -fee); $.Fin.add(from, 'transfer', fee); }
      if (typeof Persona !== 'undefined') Persona.leave(p, from, 'moved');
      $.Market.write(p, t, $.Market.deal(p, t, 1.05)); delete S[pid]; ($.App.state.surplusSold ||= {})[pid] = today; changed = true;
      $.Market.post(`[오피셜] ${p.name}, ${from.short} → ${t.short} (이적료 ${$.Player.money(fee)} 원)`, `${from.name}의 ${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '이', '가')} 이적료 ${$.Player.money(fee)} 원에 ${$.Sim.josa(t.name, '으로', '로')} 이적했습니다. ${t.short}의 ${$.G.ROLE_KO[p.role] || ''} 자리를 맡습니다.`, pid);
    });
    if (changed) $.Squad.apply();
  },
};

// ---------- 계약 판단 (옛 deal.js, 뒤에 덧붙이던 Object.assign까지 한 객체로) ----------
export const Deal = {
  KIND: { tough: ['강경', 4, .03, .2], normal: ['무난', 5, 0, .3], kind: ['우호', 6, -.04, .4] }, // 이름 · 인내심 · 요구 기준 · 양보 폭
  agent(p) { return $.Neg.agent(p); },
  K(p) { return this.KIND[this.agent(p).kind]; },
  P(p) { return typeof Persona !== 'undefined' ? Persona.of(p) : null; },
  // ---------- 선수의 바람 ----------
  wants(p, t) {
    const r = k => $.G.rand(p.id, 'w' + k), T = t || ($.Player.find(p.id) || {}).t || {}, s = $.Contract.score(p, T), age = p.age || 22, P0 = this.P(p);
    const w = P0 ? { ...P0.w } : { money: .3 + r(1) * .35, play: .15 + r(2) * .25 + (s >= 70 ? .1 : 0), win: .15 + r(3) * .2 + (s >= 80 ? .15 : 0), home: (p.nation === 'South Korea' ? .3 : .15) + r(4) * .2, loyal: r(5) * .35 };
    const mx = typeof $.Life !== 'undefined' ? $.Life.maxYears(p) : null;
    const years = Math.max(1, Math.min(mx ?? 9, age >= 27 ? 2 + (r(6) > .5 ? 1 : 0) : age <= 20 ? 1 + (r(6) > .6 ? 1 : 0) : s >= 85 ? 2 : 1 + (r(6) > .4 ? 1 : 0)));
    return { w, years, opt: s >= 80 ? 'player' : s < 65 ? 'any' : 'none', role: p.sub ? 'rotation' : 'starter', s };
  },
  range(p, W) { const mx = typeof $.Life !== 'undefined' && $.Life.maxYears(p) != null ? Math.max(1, Math.min(3, $.Life.maxYears(p))) : 3; const pref = Math.min(mx, W.years); return { pref, lo: Math.max(1, pref - ((p.age || 22) >= 27 ? 0 : 1)), hi: Math.min(mx, pref + 1), mx }; },
  buyCare(p) { const P0 = this.P(p), amb = ((p.attributes || {}).hidden || {}).ambition || 11; return P0 && P0.tag === 'abroad' ? .7 : amb >= 15 ? .5 : 0; },
  homeLg(p) { return p.nation === 'South Korea' ? 'LCK' : p.nation === 'China' ? 'LPL' : null; },
  // ---------- 이 팀에서 원하는 연봉 ----------
  //   시장 연봉 × 에이전트 여유 × 시기 × 팀 사정(명문 할인 · 고향 리그 · 전력 · 커리어 · 선호 구단 · 피하는 팀 · 친정 · 의리) × 수상 경력
  ask(p, t, mode = 'fa', o = {}) {
    const W = this.wants(p, t), w = W.w, K = this.K(p), P0 = this.P(p), cur = o.cur || null;
    let a = $.Contract.pay(p, W.s, t.league) * (1 + K[2] * 3 + .12);
    if (o.phase === 'early') a *= 1.06; else if (o.phase === 'season') a *= .94;
    if (mode !== 'renew') a *= 1 - (typeof $.Fame !== 'undefined' ? $.Fame.discount(t, p) : 0);
    const hl = this.homeLg(p); if (hl && t.league !== hl) a *= 1 + w.home * .8;                                   // 익숙한 리그를 떠나려면 더 받아야
    const rk = typeof Persona !== 'undefined' ? Persona.rank(t) : .5;
    a *= 1 + w.win * .35 * (rk - .35);                                                                            // 우승 욕심만큼: 강팀은 덜, 약팀은 더
    if (mode !== 'renew' && w.win >= .4 && rk >= .5) a *= 1 + (w.win - .3) * .6 * rk;                             // 우승 지향 선수가 하위권으로 가려면 웃돈
    const likes = typeof Persona !== 'undefined' && Persona.likes(p, t);
    if (likes) a *= .85;                                                                                          // 선호 구단 · 선호 코치
    if (P0 && P0.avoid && P0.avoid.includes(t.id)) a *= 1.3;                                                      // 자기를 내보낸 팀
    if (typeof $.Coach !== 'undefined' && $.Coach.has && $.Coach.has(t, 'network')) a *= .95;                           // 인맥왕 코치
    if (mode === 'renew') {
      a *= 1 - w.loyal * .15 - (typeof $.Fame !== 'undefined' ? $.Fame.franchise(p) : 0) * .01;                       // 재계약 의리 할인 + 프랜차이즈
      if (P0 && P0.tag === 'oneclub' && P0.club === t.id) a *= P0.cut;
      else if (cur && (p.age || 22) < 28) a = Math.max(a, cur.salary * 1.05);                                     // 젊은 선수는 연봉 삭감을 받지 않는다
    } else if (p._o && p._o.team === t.id) a *= 1 - w.loyal * .2;                                                // FA로 나왔다가 원 소속팀으로
    if (typeof $.Awards !== 'undefined' && $.Awards.best(p)) a *= 1 + $.Awards.bump(p);
    const tier = $.Contract.tier(p), fl = tier === 'first' ? $.Contract.MIN.first : $.Contract.MIN[tier] * ($.Contract.LG[t.league] || .8);
    return $.Contract.r1(Math.min(typeof $.Fame !== 'undefined' ? $.Fame.cap(t.league) : Infinity, Math.max(fl, a)));
  },
  // ---------- 판정 ----------
  //   ctx: { mode, ask(그 협상의 지금 요구액), rounds, pitchU, stance(재계약 입장) }
  judge(p, t, o, ctx = {}) {
    const W = this.wants(p, t), K = this.K(p), Y = this.range(p, W), w = W.w, why = [], T = {}, mode = ctx.mode || 'fa';
    const mul = o.prot && typeof $.Prospect !== 'undefined' ? $.Prospect.RAISE : 1, ask = ctx.ask || this.ask(p, t, mode);
    const money = (o.salary + (o.signing || 0) / (o.years || 1)) / ((ask || 1) * mul);
    T.salary = money; if (money < .97) why.push('money');
    if (o.prot) T.prot = .03;
    const out = o.years < Y.lo ? Y.lo - o.years : o.years > Y.hi ? o.years - Y.hi : 0; T.years = -out * .05; if (out) why.push('years');
    T.option = o.option === 'player' ? (W.opt === 'player' ? .08 : .04) : o.option === 'team' ? -(W.opt === 'player' ? .12 : W.opt === 'any' ? .01 : .05) : 0;
    if (o.option === 'team' && W.opt !== 'any') why.push('teamopt');
    if (W.opt === 'player' && o.option !== 'player') why.push('wantopt');
    const better = t.players.some(x => x !== p && x.role === p.role && !x.sub && $.Contract.score(x, t) > W.s + 3);
    if (W.role === 'starter' && W.s >= 65) { if (o.promise === 'starter') T.role = .06 + w.play * .1; else { T.role = -((o.promise === 'rotation' ? .06 : .03) + (better ? .08 : 0) + w.play * .05); why.push('role'); } }
    else T.role = o.promise === 'starter' || o.promise === 'rotation' ? .03 : 0;
    T.bonus = Math.min(.06, (o.bonus || []).reduce((x, k) => x + ((typeof $.Bonus !== 'undefined' && $.Bonus.RATE[k]) || .1) * .18, 0));   // 성과 보너스: 실제로 지급되니(js/bonus.js) 비율이 큰 보너스일수록 반긴다
    if (!o.core && !o.prot && o.buyout) { const sug = $.Contract.boSuggest(p, t, { salary: o.salary, end: $.Contract.addYears($.Contract.seasonEnd(t), o.years) }); T.buyout = .02 + Math.max(0, Math.min(.05, (1 - o.buyout / sug) * .08)); }
    else { const bc = this.buyCare(p); T.buyout = bc && o.core ? -bc * .06 : 0; if (T.buyout < 0) why.push('buyout'); }
    T.team = ((t.rep || 2) - 3) * .02 * (1 + w.win);
    // 1.1.0 새 커리어: 우승을 바라는 선수가 하위권 팀과는 1년 계약이면 받아들이기 쉽다 (다음 해 다시 FA로 나갈 수 있어서)
    if ($.App.state.econV2 && mode !== 'renew' && o.years === 1 && w.win >= .4 && typeof Persona !== 'undefined' && Persona.rank(t) >= .5) { T.short = .05; if (T.years < 0) T.years = Math.max(T.years, -.02); }
    T.plan = typeof $.Stove !== 'undefined' ? $.Stove.weight(p, t) : 0;   // 1.1.0: 실제로 간 팀 +, 떠난 팀 · 다른 팀 − (모든 선수 같은 규칙)
    const hl = this.homeLg(p); T.home = hl && t.league === hl ? .04 * w.home : 0;   // 고향 리그 팀 제안에 조금 더 무게 (0.3.26: 해외 팀이 금액만 높다고 쉽게 데려가지 못하게)
    T.talk = Math.min(.04, (ctx.rounds || 0) * .01);
    T.pitch = ctx.pitchU || 0;
    const st = mode === 'renew' ? (ctx.stance !== undefined ? ctx.stance : typeof Persona !== 'undefined' ? Persona.stance(p, t) : null) : null; T.stance = 0;
    if (st) {
      if (st.k === 'early') T.stance = .06;
      else if (st.k === 'cond' && st.cond) { const met = st.cond.promise ? o.promise === 'starter' : st.cond.salary ? o.salary >= st.cond.salary : true; T.stance = met ? .04 : -.05; if (!met) why.push(st.cond.promise ? 'role' : 'money'); }
      else if (st.k === 'market') { T.stance = $.Player.days(p) > 0 ? -.08 : -.02; why.push('market'); }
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
    const W = this.wants(p, t), Y = this.range(p, W), r = $.Market.rnd(p.id, t.id, 'o' + mode);
    const s = $.Contract.score(p, t), starter = p.level !== 'cl' && p.level !== 'academy' && s >= $.Market.best(t, p.role, p) - 3;
    const years = Y.pref, salary = $.Contract.r1(this.ask(p, t, mode, { cur: mode === 'renew' ? $.Contract.of(p, t) : null }) * gen);
    const o = { salary, years, end: $.Contract.addYears($.Contract.seasonEnd(t), years), option: W.opt === 'player' && gen >= 1.05 ? 'player' : r < .15 && s < 78 ? 'team' : null, promise: starter && W.role === 'starter' && W.s >= 65 ? 'starter' : 'none', bonus: [], signing: 0 };
    o.core = starter; o.buyout = starter ? null : $.Market.rnd(p.id, t.id, 'bo') < .8 ? $.Contract.boSuggest(p, t, o) : null;
    return o;
  },
  // 이 팀에서 FA · 이적 제안이 이 선수에게 통하는가 (거절 사유 · 받아들일 만한 수준)
  ok(p, t, o, mode = 'fa') { return !(typeof Persona !== 'undefined' && Persona.refuses(p, t)) && this.rate(p, t, o, mode) >= .9; },
  STANCE: { early: ['조기 재계약 의향', 'g'], cond: ['조건부 잔류', 'n'], market: ['시장 평가 원함', 'w'], leave: ['떠날 생각', 'b'], retire: ['은퇴 · 병역 고민', 'w'] },
  REASON: { team: '팀 성적', play: '출전 기회', rel: '감독과 관계', money: '연봉', win: '우승 욕심', abroad: '해외 진출', military: '병역', age: '나이', loyal: '팀에 대한 애정', fav: '친정팀', core: '핵심 대우', promise: '지켜지지 않은 약속', title: '우승' },
  _st: {},
  // 재계약 입장: 매일 다시 본다 (팀 성적 · 출전 · 감독 관계 · 연봉 · 약속 · 우승이 바뀌면 입장도 바뀐다)
  stance(p, t) {
    if (!p || !t || p.free || p.role === 'COACH') return null;
    const key = p.id + '|' + t.id + '|' + $.Clock.today(); if (this._st[key] !== undefined) return this._st[key];
    if (Object.keys(this._st).length > 3000) this._st = {};
    const P = Persona.of(p), w = P.w, c = $.Contract.of(p, t), mkt = $.Contract.pay(p, $.Contract.score(p, t), t.league), yr = (c.end || $.Clock.today()).slice(0, 4);
    const rk = Persona.rank(t), rel = typeof $.Rel !== 'undefined' ? $.Rel.of(p.id) : 50, mine = t.id === $.App.state.teamId, age = p.age || 22;
    const neg = [], pos = [];
    let v = .55 + w.loyal * .45 + ($.G.rand(p.id + yr, 'stn') - .5) * .2;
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
    const broken = ($.App.state.promises || []).some(x => x.pid === p.id && (x.strikes || (x.over && x.broken)));
    if (broken) { v -= .2; neg.unshift('promise'); }
    const Y = String($.Schedule.season ? $.Schedule.season() : $.Clock.year()), won = Object.entries($.App.state.champs || {}).some(([id, w2]) => id.startsWith(Y + ':') && w2 === t.id);
    if (won) { v += .06 + w.win * .1; pos.push('title'); }
    const mil = typeof $.Life !== 'undefined' && $.Life.maxYears ? $.Life.maxYears(p) : null;
    const vb = ($.App.state.visionBroken || {})[p.id], burnt = mine && vb && $.Fmt.daysBetween(vb, $.Clock.today()) < 730;   // 비전 약속을 어긴 감독과는 2년 동안 재계약하지 않는다
    if (burnt && !neg.includes('promise')) neg.unshift('promise');
    let k = burnt ? 'leave' : v >= .85 ? 'early' : v >= .58 ? 'cond' : v >= .45 ? ((p.ovr || 0) >= 78 ? 'market' : 'cond') : 'leave';
    if ((mil != null && mil <= 0) || (age >= 30 && (p.ovr || 0) < 78)) { k = 'retire'; neg.unshift(mil != null && mil <= 0 ? 'military' : 'age'); }
    const cond = k === 'cond' ? (neg[0] === 'play' ? { promise: 'starter' } : neg[0] === 'money' || !neg.length ? { salary: $.Contract.r1(Math.max(mkt, c.salary || 0) * 1.1) } : neg[0] === 'rel' ? { rel: true } : { salary: $.Contract.r1(Math.max(mkt, c.salary || 0) * 1.05) }) : null;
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
  refuses(p, t, today = $.Clock.today()) {
    const P = Persona.of(p); if (!P || !t || Persona.likes(p, t)) return null;
    const stv = $.Schedule.events.find(e => e.kind === 'stove' && e.start <= today && today <= e.end), day = stv ? $.Fmt.daysBetween(stv.start, today) : 999;
    const sv = typeof $.Stove !== 'undefined' && $.Stove.refuses(p, t, today); if (sv) return sv;   // 1.1.0 공식 흐름: AI 구단은 실제 결과를 기다린다
    if (P.tag === 'oneclub' && P.club && P.club !== t.id && day < 30) return 'oneclub';
    if (P.avoid && P.avoid.includes(t.id) && day < 60) return 'avoid';
    const hl = this.homeLg(p);
    if (hl && t.league !== hl && P.w.home >= .45 && day < 45) return 'home';
    if ($.App.state.econV2) {   // 1.1.0 새 커리어: 우승권만 고집하는 건 OVR 90+. 85~89는 플레이오프도 어려운 최하위권만 거른다
      const ov = p.ovr || 0, rk = Persona.rank(t), wants = P.tag === 'win' || P.w.win >= .55;
      if (day < 30 && wants && ((ov >= 90 && rk >= .6) || (ov >= 85 && ov < 90 && rk >= .8))) return 'win';
    } else if ((p.ovr || 0) >= 85 && (P.tag === 'win' || P.w.win >= .55) && Persona.rank(t) >= .7 && day < 30) return 'win';
    return null;
  },
  // 팀 매력: 이 팀의 표준 FA 제안에 대한 만족도 (예전 Persona.appeal의 연봉 · 우승 · 리그 · 선호 구단 · 의리 저울을 계약 엔진으로)
  appeal(p, t) { const o = this.offer(p, t, 1, 'fa'); return this.rate(p, t, { ...o, promise: o.promise || 'none' }, 'fa'); },
};

// ---------- 선수 성향 (옛 persona.js) ----------
export const Persona = {
  FIX: {
    showmaker: { tag: 'oneclub', club: 'dplus-kia', w: { money: .1, play: .3, win: .25, home: .5, loyal: 1 }, cut: .82 },
    faker: { tag: 'oneclub', club: 't1', w: { money: .05, play: .3, win: .5, home: .6, loyal: 1 }, cut: .9 },
    'smash-shin-geum-jae': { tag: 'loyal', club: 'dplus-kia', w: { money: .25, play: .45, win: .2, home: .4, loyal: .75 } },
    career: { tag: 'career', w: { money: .3, play: .5, win: .55, home: .3, loyal: 0 }, release: { by: 'dplus-kia', on: '2026-11-17' } },
    siwoo: { tag: 'career', release: { by: 'dplus-kia', on: '2026-11-17' }, w: { money: .3, play: .5, win: .6, home: .3, loyal: 0 } },
    'lucid-choi-yong-hyeok': { tag: 'career', release: { by: 'dplus-kia', on: '2026-11-17' }, w: { money: .3, play: .5, win: .6, home: .3, loyal: 0 } },
    zeus: { until: '2027-03-31', tag: 'homecoming', fav: ['t1'], w: { money: .15, play: .3, win: .65, home: .5, loyal: .1 } },
    'cloud-moon-hyeon-ho': { until: '2027-03-31', tag: 'play', fav: ['gen-g'], w: { money: .15, play: .85, win: .35, home: .5, loyal: .05 } },   // 클라우드 — T1 아카데미에서 1군 기회를 찾아 젠지로 (2026.11.24 실제 이적, 예전엔 한화생명으로 잘못 적혀 있었음)
    'doran-choi-hyeon-jun': { until: '2027-03-31', tag: 'coach', favCoach: ['cvmax'], w: { money: .15, play: .45, win: .35, home: .5, loyal: .1 } },
  },
  // 새 커리어에도 적용하는 지정 성향 (그 팀에 있는 동안만). 디스코드 제안: Bdd — KT와 재계약한 모습을 보면 원클럽맨이 어울림
  TAG: { bdd: { tag: 'oneclub', club: 'kt-rolster', loyal: .9 } },
  LABEL: { oneclub: '원클럽맨', loyal: '의리파', money: '연봉 우선', win: '우승 우선', play: '출전 우선', abroad: '해외 진출 의향', stay: '익숙한 리그 선호' },
  LOY: {},
  // 숨겨진 능력치. 1.1.0 새 커리어(econV2)의 충성도는 실제 경력 기반 값(data/loyalty.json)을 먼저 쓴다 — 숨은 값은 모두 기본값이라 구분이 없었다
  hid(p, k) { if (k === 'loyalty' && $.App.state && $.App.state.econV2 && this.LOY[p.id] != null) return this.LOY[p.id]; return ((p.attributes || {}).hidden || {})[k] ?? 11; },
  years(p) { const j = typeof $.Fame !== 'undefined' && $.Fame.joined(p); return j ? Math.max(0, $.Fmt.daysBetween(j, $.Clock.today()) / 365) : 0; },

  of(p) {
    if (!p) return null;
    const r = k => $.G.rand(p.id, 'ps' + k), loy = this.hid(p, 'loyalty'), amb = this.hid(p, 'ambition'), yrs = this.years(p);
    const team = ($.Player.find(p.id) || {}).t;
    // 실제 이적시장에서 드러난 성향(FIX): 기한이 있는 건 그때 한 번만 (제우스의 T1 복귀 등). 원클럽맨 · 의리는 그 팀에 있는 동안만
    // 1.1.0 새 커리어(stoveV2): 특정 선수 예외(FIX) 없이 모두 같은 규칙. 실제 이적 결과는 js/stove.js가 '관심 구단'으로 넣는다
    let F = $.App.state && $.App.state.stoveV2 ? null : this.FIX[p.id];
    if (F && ((F.until && $.Clock.today() > F.until) || (F.club && team && !p.free && team.id !== F.club))) F = null;
    // 연봉은 중하위 선수일수록, 우승은 최상위 선수일수록, 출전은 중상위(주전 경쟁) 선수가 더 원한다
    const ov = p.ovr || 60;
    let w = {
      money: .15 + r(1) * .3 + (amb <= 9 ? .08 : 0) + (ov < 75 ? .1 : 0) - (ov >= 90 ? .08 : 0),
      play: .15 + r(2) * .25 + (ov >= 70 && ov < 85 ? .1 : 0),
      win: .08 + r(3) * .25 + (amb - 10) * .03 + ($.App.state && $.App.state.econV2 ? (ov >= 85 ? .08 : 0) + (ov >= 90 ? .1 : 0) + (ov >= 94 ? .12 : 0) : (ov >= 85 ? .18 : 0) + (ov >= 92 ? .15 : 0)),   // 1.1.0 새 커리어: 우승 욕심은 OVR 90부터 크게 (85~89는 플레이오프권이면 충분)
      home: (p.nation === 'South Korea' ? .3 : .15) + r(4) * .25,
      loyal: Math.max(0, Math.min(1, (loy - 9) * .07 + Math.min(4, yrs) * .06 + r(5) * .15)),
    };
    if (F) w = { ...w, ...F.w };
    const TG = this.TAG[p.id] && team && !p.free && team.id === this.TAG[p.id].club ? this.TAG[p.id] : null;
    if (TG) w.loyal = Math.max(w.loyal, TG.loyal);
    // 꼬리표: 지정값 → 가장 두드러진 성향
    let tag = (F && F.tag) || (TG && TG.tag);
    if (!tag) {
      if (w.loyal >= .8 && yrs >= 4) tag = 'oneclub';
      else if (w.loyal >= .6) tag = 'loyal';
      else if (w.home <= .25 && p.nation === 'South Korea') tag = 'abroad';
      else { const top = ['money', 'win', 'play'].sort((a, b) => w[b] - w[a])[0]; tag = w[top] >= .38 ? top : (w.home >= .48 ? 'stay' : null); }
    }
    // 경력에서 생긴 관계: 친정팀(지금 팀이 아니고 오래 뛰다 좋게 떠난 팀) · 피하는 팀(방출 · 트레이드로 내보낸 팀)
    const H = this.hist(p), cur = team && !p.free ? team.id : null;
    let fav = ((F && F.fav) || []).filter(id => id !== cur);
    const home = H.filter(h => h.team !== cur && ['expired', 'moved'].includes(h.how) && h.yrs >= 1.5).sort((a, b) => b.yrs - a.yrs)[0];
    if (home && w.loyal >= .3 && !fav.includes(home.team)) fav.push(home.team);
    if (tag === 'homecoming' && !fav.length) tag = null;                      // 친정팀에 돌아와 있으면 '복귀 희망'은 사라진다
    const sw = typeof $.Stove !== 'undefined' && $.Stove.want(p); if (sw && sw !== cur && !fav.includes(sw)) fav.push(sw);   // 1.1.0: 실제로 옮긴 팀 = 관심 구단
    const avoid = H.filter(h => ['released', 'traded'].includes(h.how) && h.team !== cur && $.Fmt.daysBetween(h.to, $.Clock.today()) < 365 * 3).map(h => h.team);
    return { w, tag, label: (tag && this.LABEL[tag]) || '', fav, avoid, favCoach: (F && F.favCoach) || [], club: (F && F.club) || (tag === 'oneclub' && team ? team.id : null), cut: (F && F.cut) || (tag === 'oneclub' ? .9 : 1) };
  },
  // ---------- 경력 기록: 팀을 떠날 때 남긴다 (how: expired 계약 만료 · released 방출 · moved 바이아웃/이적 · traded 트레이드) ----------
  hist(p) { return (($.App.state || {}).careerT || {})[p.id] || []; },
  leave(p, t, how) {
    if (!p || !t || t.id === 'free' || p.role === 'COACH') return;
    const j = typeof $.Fame !== 'undefined' ? $.Fame.joined(p) : null, yrs = j ? Math.max(0, $.Fmt.daysBetween(j, $.Clock.today()) / 365) : 0;
    const L = (($.App.state.careerT ||= {})[p.id] ||= []); L.push({ team: t.id, lvl: p.level === 'cl' || p.level === 'academy' ? p.level : undefined, sub: p.level === 'cl' && t.clTeam ? t.clTeam.name : p.level === 'academy' ? t.name + ' 아카데미' : undefined, from: j || undefined, to: $.Clock.today(), yrs: Math.round(yrs * 10) / 10, how }); if (L.length > 8) L.shift();
  },
  // ---------- 재계약 입장 (매년 새로 판단: 계약 만료 1년 안쪽) ----------
  //   early 조기 재계약 · cond 조건부 잔류 · market 시장 평가 원함 · leave 떠날 생각 · retire 은퇴 · 병역 고민
  //   사유는 실제 데이터에서: 팀 성적 · 출전 기회 · 감독과 관계 · 연봉 불만 · 우승 욕심 · 해외 진출 · 병역 · 나이
  STANCE_OLD: { early: ['조기 재계약 의향', 'g'], cond: ['조건부 잔류', 'n'], market: ['시장 평가 원함', 'w'], leave: ['떠날 생각', 'b'], retire: ['은퇴 · 병역 고민', 'w'] },
  REASON_OLD: { team: '팀 성적', play: '출전 기회', rel: '감독과 관계', money: '연봉', win: '우승 욕심', abroad: '해외 진출', military: '병역', age: '나이', loyal: '팀에 대한 애정', fav: '친정팀', core: '핵심 대우' },
  stanceOld(p, t) {
    if (!p || !t || p.free || p.role === 'COACH') return null;
    const P = this.of(p), w = P.w, c = $.Contract.of(p, t), mkt = $.Contract.pay(p, $.Contract.score(p, t), t.league), yr = (c.end || $.Clock.today()).slice(0, 4);
    const rk = this.rank(t), rel = typeof $.Rel !== 'undefined' ? $.Rel.of(p.id) : 50, mine = t.id === $.App.state.teamId, age = p.age || 22;
    const neg = [], pos = [];
    let v = .55 + w.loyal * .45 + ($.G.rand(p.id + yr, 'stn') - .5) * .2;
    if (P.tag === 'oneclub' && P.club === t.id) { v += .5; pos.push('loyal'); }
    if (rk >= .6) { v -= .12 + w.win * .2; neg.push('team'); } else if (rk <= .2) { v += .08; pos.push('team'); }
    const lp = ($.App.state.lp || {})[p.id], recent = mine && lp && $.Fmt.daysBetween(lp, $.Clock.today()) <= 14;   // 최근 2주 안에 공식전에 뛴 후보는 출전 불만으로 치지 않는다
    if (((p.sub && !recent) || p.level === 'cl') && (p.ovr || 0) >= 72) { v -= .1 + w.play * .25; neg.push('play'); }
    if (mine && rel < 35) { v -= .2; neg.push('rel'); } else if (mine && rel >= 70) { v += .08; pos.push('rel'); }
    if ((c.salary || 0) < mkt * .8) { v -= .08 + w.money * .25; neg.push('money'); }
    if (w.win >= .55 && rk >= .4) { v -= .1; if (!neg.includes('team')) neg.push('win'); }
    if (P.tag === 'abroad') { v -= .12; neg.push('abroad'); }
    if (P.fav.length && !P.fav.includes(t.id)) { v -= .15; neg.push('fav'); }
    if (P.avoid && P.avoid.includes(t.id)) v -= .3;
    if (c.core) { v += .05; pos.push('core'); }
    const mil = typeof $.Life !== 'undefined' && $.Life.maxYears ? $.Life.maxYears(p) : null;
    let k = v >= .85 ? 'early' : v >= .58 ? 'cond' : v >= .45 ? ((p.ovr || 0) >= 78 ? 'market' : 'cond') : 'leave';
    if ((mil != null && mil <= 0) || (age >= 30 && (p.ovr || 0) < 78)) { k = 'retire'; neg.unshift(mil != null && mil <= 0 ? 'military' : 'age'); }
    // 조건부 잔류의 조건: 가장 큰 불만부터
    const cond = k === 'cond' ? (neg[0] === 'play' ? { promise: 'starter' } : neg[0] === 'money' || !neg.length ? { salary: $.Contract.r1(Math.max(mkt, c.salary || 0) * 1.1) } : neg[0] === 'rel' ? { rel: true } : { salary: $.Contract.r1(Math.max(mkt, c.salary || 0) * 1.05) }) : null;
    return { k, label: this.STANCE[k][0], cls: this.STANCE[k][1], why: (k === 'early' ? pos : neg).slice(0, 3).map(x => this.REASON[x]), cond, v };
  },
  stanceText(S) {
    if (!S) return '';
    const c = S.cond, cw = c ? (c.promise ? '주전 보장이 있으면 남겠다' : c.salary ? `연봉 ${$.Player.money(c.salary)} 원 이상이면 남겠다` : c.rel ? '감독과 먼저 이야기하고 싶다' : '') : '';
    return `${S.label}${S.why.length ? ` · ${S.why.join(' · ')}` : ''}${cw ? ` — ${cw}` : ''}`;
  },
  // 이 팀이 선호 구단이거나 선호 코치가 있는 팀인가
  likes(p, t) {
    const P = this.of(p); if (!P || !t) return 0;
    if (P.fav.includes(t.id) || P.club === t.id) return 1;
    if (P.favCoach.length && (t.staff || []).some(s => P.favCoach.includes(s.id))) return 1;
    return 0;
  },
  // FA · 이적 때 팀 매력: 연봉 · 우승 가능성 · 리그 · 선호 구단/코치 · 지금 팀과의 의리
  appealOld(p, t, pay, fromId) {
    const P = this.of(p), w = P.w;
    const best = Math.max(1, ...$.App.db.teams.filter(x => x.league === t.league).map(x => (typeof $.Season !== 'undefined' ? $.Season.power(x) : 0)));
    const power = Math.pow(typeof $.Season !== 'undefined' ? $.Season.power(t) / best : (t.rep || 2) / 5, 6);   // 1위 팀과의 전력 차를 크게 벌려 본다
    const homeLg = p.nation === 'South Korea' ? 'LCK' : p.nation === 'China' ? 'LPL' : null;
    return w.money * pay + w.win * power * 1.4 + w.home * (homeLg ? (t.league === homeLg ? .6 : -.4) : 0) + (t.rep || 2) * .05
      + (fromId && fromId === t.id ? w.loyal * .8 : 0) + this.likes(p, t) * 1.2 + ($.Coach.has(t, 'network') ? .25 : 0);   // 인맥왕 (코치 특성)
  },
  // 지금 이 팀과는 이야기조차 하지 않는다: 'homecoming' 친정팀이 아직 그 자리를 비워 두고 있다 · 'oneclub' 원 소속팀과 먼저 ·
  //   'home' 스토브 초반엔 익숙한 리그만 · 'win' 우승을 노리는 최상위 선수가 리그 하위권 팀을 스토브 초반에 거절. 이유 키 또는 null
  refusesOld(p, t, today = $.Clock.today()) {
    const P = this.of(p); if (!P || !t || this.likes(p, t)) return null;
    const stv = $.Schedule.events.find(e => e.kind === 'stove' && e.start <= today && today <= e.end), day = stv ? $.Fmt.daysBetween(stv.start, today) : 999;
    if (P.tag === 'homecoming' && stv) {
      const open = P.fav.map(id => $.App.db.teams.find(x => x.id === id)).filter(Boolean).find(f => !f.players.some(x => !x.free && x.id !== p.id && x.role === p.role && $.Contract.score(x, f) >= (p.ovr || 0) - 2));
      if (open) { this._fav = open; return 'homecoming'; }
    }
    if (P.tag === 'oneclub' && P.club && P.club !== t.id && day < 30) return 'oneclub';
    if (P.avoid && P.avoid.includes(t.id) && day < 60) return 'avoid';   // 자기를 방출 · 트레이드한 팀
    const homeLg = p.nation === 'South Korea' ? 'LCK' : p.nation === 'China' ? 'LPL' : null;
    if (homeLg && t.league !== homeLg && P.w.home >= .45 && day < 45) return 'home';
    if ((p.ovr || 0) >= 85 && (P.tag === 'win' || P.w.win >= .55) && this.rank(t) >= .7 && day < 30) return 'win';   // 하위권 팀은 스토브 첫 30일 거절, 그 뒤엔 웃돈 (js/negotiate.js)
    return null;
  },
  // 리그 안 전력 순위 (0 = 1위, 1에 가까울수록 하위권)
  rank(t) {
    if (typeof $.Season === 'undefined') return .5 - ((t.rep || 2) - 3) * .2;
    const L = $.App.db.teams.filter(x => x.league === t.league).map(x => $.Season.power(x)).sort((a, b) => b - a);
    return L.length > 1 ? L.indexOf($.Season.power(t)) / (L.length - 1) : 0;
  },
  // 계약이 끝날 때 지금 팀에 남을 마음이 있나 (AI 구단 재계약 · 우리 팀 표준 조건 제안 · 선수 옵션 모두 이 기준)
  //   재계약 입장으로 판단: 조기 재계약은 남고, 조건부는 대체로(구단이 조건을 맞춰 주면) 남고, 시장 평가 · 떠날 생각 · 은퇴는 일단 나간다
  staysOld(p, t, key = '') {
    const P = this.of(p); if (!P || !t) return false;
    if (P.tag === 'oneclub' && P.club === t.id) return true;
    if (P.tag === 'career' || (P.tag === 'coach' && !this.likes(p, t))) return false;
    const S = this.stance(p, t); if (!S) return false;
    if (p.level === 'cl') return S.k !== 'leave' && $.G.rand(p.id + key, 'stay') < .85;
    const r = $.G.rand(p.id + key, 'stay') - ($.Coach.has(t, 'network') ? .08 : 0);
    return S.k === 'early' ? true : S.k === 'cond' ? r < .75 : S.k === 'market' ? r < .25 : false;
  },
  // 스카우트 보고 한 줄 (숫자 없이)
  line(p) {
    const P = this.of(p); if (!P) return '';
    const t = ($.Player.find(p.id) || {}).t;
    return ({
      oneclub: `${t ? t.short : '지금 팀'}에서 커리어를 끝내고 싶어 합니다. 재계약이라면 연봉을 양보할 수도 있습니다.`,
      loyal: '지금 팀에 대한 애정이 큽니다. 다른 팀 제안에 잘 흔들리지 않습니다.',
      money: '대우를 가장 중요하게 봅니다. 연봉 경쟁에서 밀리면 붙잡기 어렵습니다.',
      win: '우승할 수 있는 팀을 원합니다. 약팀 제안은 잘 받지 않습니다.',
      play: '주전으로 뛰는 것을 가장 중요하게 봅니다. 후보 자리는 받아들이지 않습니다.',
      abroad: '해외 리그 도전에 관심이 있습니다.',
      stay: '익숙한 리그를 떠나고 싶어 하지 않습니다.',
    })[P.tag] || '특별히 두드러진 성향은 보이지 않습니다.';
  },

  // ---------- 최종: 재계약 입장 · 남을 마음 · 대화 거절 · 팀 매력은 계약 판단(Deal)으로 (옛 deal.js) ----------
  STANCE: Deal.STANCE, REASON: Deal.REASON,
  stance: (p, t) => Deal.stance(p, t),
  stays: (p, t) => Deal.stays(p, t),
  // 비전 제시로 대화가 열린 선수는 '우승 가능성' 거절을 풀어 준다 (우리 팀만, 옛 negotiate3 · 협상 모듈이 있으면)
  refuses(p, t, today) { const r = Deal.refuses(p, t, today); if (flags.neg && r === 'win' && t && t.id === $.App.state.teamId && $.Neg.Pitch.open(p)) return null; return r; },
  appeal: (p, t) => Deal.appeal(p, t),
};

// persona.js 자리
export function install5() {
// 실제 이적시장에서 구단이 계약 기간 중에 풀어 준 선수 (FIX.release): 그날 FA로 풀고 Thank you. 우리가 그 팀을 맡고 있으면 감독이 정한다
$.Engine.on(today => {
  if (!$.App.state.teamId || $.App.state.stoveV2) return;   // 새 커리어는 js/stove.js (공식 흐름)가 처리
  Object.entries(Persona.FIX).forEach(([pid, F]) => {
    const R = F.release; if (!R || today !== R.on || R.by === $.App.state.teamId) return;
    const hit = $.Player.find(pid); if (!hit || hit.t.id !== R.by) return;
    $.Market.free(hit.p); $.Lapse.add(hit.p, hit.t); $.Squad.apply(); $.Lapse.thank(pid, true);
  });
});
}
// transfer.js 자리
export function install1() {
$.Engine.ACTS.bidAccept = (m, mult) => { const b = Transfer.bids().find(x => x.id === m.ctx.bid); if (b && b.status === 'pending') Transfer.sell(b, mult || 1); };
$.Engine.ACTS.bidReject = m => { const b = Transfer.bids().find(x => x.id === m.ctx.bid); if (b) b.status = 'rejected'; };
$.Engine.on(today => { if ($.Roster.team() && !$.App.state.unemployed) Transfer.bidFor(today); });
}
// loan.js 자리
export function install2() {
(() => {
  if (!flags.squad) {   // 선수단 모듈이 들어오면 Squad.apply에서 (squad.ts)
  const apply = $.Squad.apply.bind($.Squad); $.Squad.apply = () => { apply(); try { Loan.place(); } catch (e) { console.warn('[loan]', e); }
    // 표시용 계약 만료일을 실제 계약에 맞춘다 (로스터를 다 짠 뒤: 2군 생성 선수는 계약 동기화 뒤에 들어와, 연장됐는데도 만료일이 지난 것처럼 보이고 이적료를 요구했다 — 베타 제보)
    try { const M = $.Contract.st().contracts || {}; $.App.db.teams.forEach(t => [...t.players, ...(t.cl || []), ...(t.academy || [])].forEach(p => { const c = M[p.id]; if (c && c.end && !p.free) p.contractEnd = c.end; })); } catch (e) { console.warn('[contract sync]', e); } };
  }
  const btn = $.Squad.buttons.bind($.Squad); $.Squad.buttons = p => btn(p) + (Loan.can(p) ? `<button class="btn-ghost btn-sm" data-loan="${p.id}">임대</button>` : '');
  const bind = $.Squad.bind.bind($.Squad); $.Squad.bind = (box, done) => { bind(box, done); $.$$('[data-loan]', box).forEach(b => b.onclick = e => { e.stopPropagation(); const t = $.Squad.team(), p = [...t.players, ...t.cl, ...t.academy].find(x => x.id === b.dataset.loan); if (p) Loan.ask(p, done); }); };
})();
$.Engine.on(today => { try { Loan.day(today); } catch (e) { console.warn('[loan]', e); } });
}
// surplus.js 자리
export function install3() {
$.Engine.on(today => { if ($.App.state.teamId && $.App.db.free) { try { Surplus.daily(today); } catch (e) { console.error('[surplus]', e); } } });
}
