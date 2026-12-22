// 코칭스태프 계약 · 코치 찾기 (3.0.0 7단계): 옛 js/staffc.js
//   staffc의 Squad.apply 뒤 처리(StaffC.apply)는 선수단 모듈이 있으면 그쪽 Squad.apply에서 한 벌로 (squad.ts)
//   Club.staff · Player.open 화면 감싸기는 10단계
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { Dict } from '../engine/types';
import { flags } from './flags';
let $: any = {};
export const ENV = ['$', 'App', 'Career', 'Clock', 'Club', 'Coach', 'CoachMkt', 'Contract', 'Engine', 'Fame', 'Fmt', 'G', 'Ident', 'Inbox', 'KEEP_ACTS', 'Market', 'Player', 'Roster', 'Router', 'Sim', 'Squad', 'Store', 'UI', 'Views', 'World'] as const;
export function link(env: any) { $ = env; flags.staff = true; }

// ---------- js/staffc.js ----------
export const StaffC: Dict = {
  st() { const s = ($.App.state.sx ||= {}); s.add ||= {}; s.rem ||= {}; s.stats ||= {}; s.cands ||= []; s.pool ||= []; s.renew ||= {}; return s; },
  my() { return $.Roster.team(); },
  r(k: any) { return $.G.rand(($.App.state.seed || '') + ':sx:' + k, 'sx'); },
  ROLES: [['any', '역할 무관'], ['draft', '밴픽'], ['tactic', '전술'], ['develop', '육성'], ['manage', '선수 관리']],
  MAX: 6,
  NICK: ['Ares', 'Bean', 'Cain', 'Daeny', 'Edge', 'Flame', 'Ghost', 'Hope', 'Ian', 'Joker', 'Kane', 'Lilac', 'Moon', 'Nova', 'Orca', 'Pilot', 'Quill', 'Rookie', 'Sage', 'Tiger', 'Umbra', 'Vex', 'Wolf', 'Xeno', 'Yeti', 'Zest', 'Blank', 'Crow', 'Dove', 'Ember', 'Frost', 'Glow', 'Haze', 'Iris', 'Jade', 'Kite', 'Lumen', 'Mist', 'Nimbus', 'Onyx'],
  apply() {
    const s = this.st();
    // 처음 한 번: FA 코치 8명 (2군 코치 출신 · 은퇴 선수 출신 — 스토브리그에 데려올 수 있게)
    if (!s.seeded && $.App.state && $.App.state.teamId && typeof $.Clock !== 'undefined') {
      s.seeded = 1; const F = ['draft', 'tactic', 'develop', 'manage'];
      for (let i = 0; i < 8; i++) { const c = this.gen(F[i % 4], 9.5 + (i % 4) * 1.4 + (i >= 4 ? 1.5 : 0), 'seed' + ($.App.state.seed || '') + i); s.stats[c.id] = c.stats; const { stats, ...o } = c; s.pool.push(o); }
    }
    // 코치가 옮겨 간 팀(add)이 소유자: 원래 팀 기본 명단에도 남아 있으면 뺀다 (시즌이 바뀌며 팀 ID · 명단이 새로 깔려 데려온 코치가 이전 팀 소속으로도 잡히고, 계약 연장 창이 이전 팀으로 뜨던 문제)
    const own: Dict = {}; Object.entries(s.add).forEach(([tid, L]: any) => (L || []).forEach((o: any) => { own[o.id] = tid; }));
    const me = $.App.state && $.App.state.teamId; (s.add[me] || []).forEach((o: any) => { own[o.id] = me; });
    $.App.db.teams.forEach((t: any) => {
      const rem = s.rem[t.id] || {}; t.staff = (t.staff || []).filter((x: any) => !rem[x.id] && (!own[x.id] || own[x.id] === t.id));
      (s.add[t.id] || []).forEach((o: any) => { if (!t.staff.some((x: any) => x.id === o.id)) t.staff.push({ ...o, team: t.id }); });
    });
    if ($.App.db.free && s.rem.free) $.App.db.free.players = $.App.db.free.players.filter((x: any) => !s.rem.free[x.id]);   // FA 목록에서 데려간 코치
    Object.entries(s.stats).forEach(([id, v]: any) => { $.Coach.data[id] = v; });
    $.Coach._c = {};
  },
  sum(c: any) { return $.Coach.STATS.reduce((a: any, [k]: any) => a + (c[k] || 0), 0); },
  salaryFor(st: any, t: any) { const avg = this.sum(st) / 4; return $.Contract.r1(Math.max(.3, (.4 + Math.max(0, avg - 7) * .32) * (({ LCK: 1, LPL: 1.2, LEC: .7, LCS: .8 } as Dict)[(t || this.my()).league] || 1) * (st.traits.length ? 1.2 : 1))); },
  // 코치 옮기기 (to 없으면 FA 풀로)
  move(c: any, fromId: any, toId: any, contract: any) {
    const s = this.st(), clean: Dict = { id: c.id, name: c.name, realName: c.realName || '', nativeName: c.nativeName || '', nation: c.nation || '', photo: c.photo || null, role: 'COACH', age: c.age, made: c.made };
    if (fromId) { (s.rem[fromId] ||= {})[c.id] = 1; s.add[fromId] = (s.add[fromId] || []).filter((x: any) => x.id !== c.id); }
    if (!s.stats[c.id]) s.stats[c.id] = c.stats || $.Coach.of(c, $.App.db.teams.find((x: any) => x.id === fromId) || this.my());
    if (toId) { if (s.rem[toId]) delete s.rem[toId][c.id]; (s.add[toId] ||= []).push({ ...clean, team: toId }); s.pool = s.pool.filter((x: any) => x.id !== c.id); if (contract) $.Contract.put(c.id, { ...contract, team: toId }, 'sign'); }
    else if (!s.pool.some((x: any) => x.id === c.id)) s.pool.push(clean);
    this.apply();
  },
  // 후보 만들기
  gen(focus: any, q: any, salt: any) {
    const r = $.Ident.rng('sxgen:' + salt), nick = this.NICK[Math.floor(r() * this.NICK.length)] + (r() < .3 ? String(Math.floor(r() * 9) + 1) : '');
    const id = 'cx-' + salt.replace(/[^a-z0-9]/gi, '').slice(-12) + Math.floor(r() * 1e4), nat = r() < .85 ? 'South Korea' : 'China';
    const st: Dict = { traits: [], head: false }; $.Coach.STATS.forEach(([k]: any) => { st[k] = Math.max(4, Math.min(18, Math.round(q + (r() - .5) * 5 + (k === focus ? 3 : 0)))); });
    if (r() < .25) { const pool = Object.keys($.Coach.TRAITS).filter((k: any) => !$.Coach.TRAITS[k][3] && (focus === 'any' || $.Coach.TRAITS[k][2] === focus)); if (pool.length) st.traits.push(pool[Math.floor(r() * pool.length)]); }
    const kind = r() < .5 ? '2군 코치 출신' : '은퇴 선수 출신 신인 코치';
    const o = $.Ident.fill({ id, name: nick, nation: nat, role: 'COACH' }, { ref: $.Clock.today(), age: 27 + Math.floor(r() * 12) });
    return { ...o, made: true, kind, stats: st };
  },
  post(focus: any) {
    const s = this.st(), t = this.my(); if (!t) return;
    s.ad = { focus, date: $.Clock.today(), ready: $.Store.addDays($.Clock.today(), 5) }; s.cands = [];
    $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `코치 채용 공고를 올렸습니다 (${this.ROLES.find((x: any) => x[0] === focus)[1]})`, link: 'club-staff', body: '5일 뒤 지원자 명단을 정리해 드리겠습니다.' });
  },
  daily(today: any) {
    const s = this.st(), t = this.my(); if (!t || $.App.state.unemployed) return;
    // 채용 공고 → 지원자
    if (s.ad && !s.ad.done && today >= s.ad.ready) {
      const f = s.ad.focus, q = 9 + $.Fame.team(t) * .06, n = 3 + Math.floor(this.r(today + 'n') * 3);
      const fa = s.pool.slice(0, 2).map((c: any) => ({ ...c, kind: 'FA 코치', stats: s.stats[c.id] || $.Coach.of(c, t) }));
      s.cands = [...fa, ...Array.from({ length: Math.max(1, n - fa.length) }, (_: any, i: any) => this.gen(f, q + (this.r(today + i) - .4) * 4, today + ':' + i))];
      s.cands.forEach((c: any) => { c.ask = this.salaryFor(c.stats, t); });
      s.ad.done = true;
      $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `코치 지원자 ${s.cands.length}명`, priority: 'todo', link: 'club-staff', body: `채용 공고에 ${s.cands.length}명이 지원했습니다. 코칭스태프 화면에서 확인하고 계약할 수 있습니다.` });
    }
    // 재계약: 만료 60일 전
    (t.staff || []).forEach((p: any) => {
      const c = $.Contract.of(p, t); if (!c.end) return;
      const left = $.Fmt.daysBetween(today, c.end);
      if (left === 60 && !s.renew[p.id + c.end]) {
        s.renew[p.id + c.end] = 1;
        const st = $.Coach.of(p, t), raise = $.Contract.r1(c.salary * (1.05 + Math.min(.2, Math.max(0, this.sum(st) / 4 - 10) * .03)));
        $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} 코치 계약 만료 60일 전`, priority: 'todo', link: 'club-staff', ctx: { pid: p.id, end: c.end, raise, on: c.end },
          body: `${p.name} 코치의 계약이 ${$.Fmt.dayLabel(c.end)}에 끝납니다.\n\n지금 연봉 ${$.Player.money(c.salary)} 원 · 재계약 요구 ${$.Player.money(raise)} 원\n능력치: ${$.Coach.STATS.map(([k, l]: any) => `${l} ${((v: any) => Number.isInteger(+v) ? v : (+v).toFixed(1))(st[k])}`).join(' · ')}${st.traits.length ? `\n특성: ${st.traits.map((x: any) => ($.Coach.TRAITS[x] || [x])[0]).join(', ')}` : ''}${$.App.state.sxAuto === false ? '\n\n코치 계약 자동 연장이 꺼져 있어, 답하지 않으면 계약이 끝나는 날 팀을 떠납니다.' : ''}`,
          choices: [{ label: `2년 재계약 (${$.Player.money(raise)})`, act: 'sxRenew', arg: 2, reply: '2년 재계약을 맺었습니다.' }, { label: `1년 재계약 (${$.Player.money(raise)})`, act: 'sxRenew', arg: 1, reply: '1년 재계약을 맺었습니다.' }, { label: '계약이 끝나면 내보낸다', act: 'sxLet', reply: '계약이 끝나면 팀을 떠납니다.' }] });
      }
      if ((s.renew['let:' + p.id] || $.App.state.sxAuto === false) && today >= c.end) {   // 자동 연장을 끈 커리어: 재계약하지 않은 코치는 끝나는 날 떠난다 (설정 › 코치 계약 자동 연장)
       delete s.renew['let:' + p.id]; this.move(p, t.id, null); $.Market.post(`[오피셜] ${t.short}, ${p.name} 코치와 결별`, `${$.Sim.josa(t.name, '이', '가')} 계약이 끝난 ${p.name} 코치와 작별했습니다.`, null); }
    });
    // 코치 빼가기
    const stove = $.Market.stove(today);
    if (false && this.r(today + 'poach') < (stove ? .012 : .003)) {   // 0.3.7: 코치는 FA로만 옮긴다 (보상금 빼가기 없음)
      const mine = (t.staff || []).map((p: any) => [p, this.sum($.Coach.of(p, t))]).sort((a: any, b: any) => b[1] - a[1])[0];
      if (mine && !s.renew['poach:' + mine[0].id + today.slice(0, 4)]) {
        const [p, v] = mine, buyers = $.App.db.teams.filter((x: any) => x.id !== t.id && (x.staff || []).length && this.sum($.Coach.of($.Coach.headOf(x) || x.staff[0], x)) < v - 2);
        const b = buyers[Math.floor(this.r(today + 'pb') * buyers.length)];
        if (b) {
          s.renew['poach:' + p.id + today.slice(0, 4)] = 1;
          const fee = $.Contract.r1(Math.max(.3, $.Contract.of(p, t).salary * .6));
          $.Inbox.push({ from: { name: `${b.short} 사무국`, role: 'board' }, subject: `${b.short}, ${p.name} 코치를 헤드 코치로 원합니다`, priority: 'todo', link: 'club-staff', ctx: { pid: p.id, to: b.id, fee, ledger: `${p.name} 코치 이적 보상금`, on: $.Store.addDays(today, 5) },
            body: `${$.Sim.josa(b.name, '이', '가')} ${p.name} 코치에게 헤드 코치 자리를 제안했습니다. 코치도 관심이 있다고 합니다.\n\n보내 주면 보상금 ${$.Player.money(fee)} 원을 받습니다. 붙잡으려면 연봉을 올려 줘야 하고, 그래도 떠날 수 있습니다.`,
            choices: [{ label: `보내 준다 (보상금 ${$.Player.money(fee)})`, act: 'sxPoach', arg: 'go', fx: { money: Math.round(fee * 1e8) }, reply: `${p.name} 코치가 ${b.short}의 헤드 코치가 됩니다.` }, { label: '연봉 30% 인상으로 붙잡는다', act: 'sxPoach', arg: 'keep', reply: '코치에게 인상안을 전했습니다.' }] });
        }
      }
    }
    // AI 구단 코치 교체 (스토브리그)
    if (false && stove && this.r(today + 'ai') < .05) {   // 0.4.0: 코치 스토브리그(js/coachmkt.js)로 옮겼다
      const ai = $.App.db.teams.filter((x: any) => x.id !== t.id && (x.staff || []).length >= 2 && ['LCK', 'LPL'].includes(x.league)), x = ai[Math.floor(this.r(today + 'ax') * ai.length)];
      if (x && $.Engine.once('sxAi:' + x.id + ':' + today.slice(0, 4))) {
        const worst = x.staff.slice().sort((a: any, b: any) => this.sum($.Coach.of(a, x)) - this.sum($.Coach.of(b, x)))[0];
        const nw = s.pool.length && this.r(today + 'ap') < .5 ? { ...s.pool[0], stats: s.stats[s.pool[0].id] } : this.gen('any', 8 + $.Fame.team(x) * .06, today + x.id);
        this.move(worst, x.id, null);
        s.stats[nw.id] = nw.stats || $.Coach.of(nw, x); this.move({ ...nw }, null, x.id, { salary: this.salaryFor(s.stats[nw.id], x), end: $.Contract.addYears($.Contract.seasonEnd(x), 1), years: 1 });
        $.Market.post(`[오피셜] ${x.short}, 코칭스태프 개편 — ${nw.name} 코치 영입`, `${$.Sim.josa(x.name, '이', '가')} ${$.Sim.josa(worst.name, '과', '와')} 결별하고 ${nw.name} 코치를 새로 영입했습니다.`, null);
      }
    }
  },
  hire(i: any) {
    const s = this.st(), t = this.my(), c = s.cands[i]; if (!c) return;
    if ((t.staff || []).length >= this.MAX) { $.UI.toast(`코칭스태프는 ${this.MAX}명까지입니다. 먼저 한 명을 내보내세요.`, 3500); return; }
    $.UI.modal({ title: `${c.name} 코치 계약`, body: `<p>${$.UI.esc(c.kind)} · 요구 연봉 <b>${$.Player.money(c.ask)} 원</b></p><label class="rg-row"><span>계약 기간</span><select class="ch-sort sx-yrs"><option value="1">1년</option><option value="2" selected>2년</option><option value="3">3년</option></select></label><p class="cr-dim">스태프 인건비는 구단 지출(재정)에 들어갑니다.</p>`,
      actions: [{ label: '취소' }, { label: '계약', primary: true, onClick: () => {
        const y = +((document.querySelector('.sx-yrs') || {}) as any).value || 2;
        s.stats[c.id] = c.stats; this.move(c, null, t.id, { salary: c.ask, end: $.Contract.addYears($.Contract.seasonEnd(t), y), years: y });
        s.cands.splice(i, 1);
        $.Market.post(`[오피셜] ${t.short}, ${c.name} 코치 영입`, `${$.Sim.josa(t.name, '이', '가')} ${c.name} 코치와 ${y}년 계약을 맺었습니다.`, null);
        $.UI.toast(`${c.name} 코치와 계약했습니다`); $.Router.go('club-staff');
      } }] });
  },
  fire(p: any) {
    const t = this.my(), c = $.Contract.of(p, t), yrs = c.end ? Math.max(0, $.Fmt.daysBetween($.Clock.today(), c.end) / 365) : 0, pen = $.Contract.r1(c.salary * yrs * .5), inSeason = !$.Market.stove($.Clock.today());
    $.UI.modal({ title: `${p.name} 코치 해임`, body: `<p>남은 계약 연봉의 절반인 <b>${$.Player.money(pen)} 원</b>을 위약금으로 내고 바로 내보냅니다.</p>${inSeason ? '<p class="cr-dim">시즌 중이라 선수단 분위기가 조금 흔들립니다.</p>' : ''}`,
      actions: [{ label: '취소' }, { label: '해임', primary: true, onClick: () => {
        if (pen > 0) $.World.ledger().push({ date: $.Clock.today(), label: `${p.name} 코치 위약금`, amount: -Math.round(pen * 1e8) });
        if (inSeason) $.World.apply({ squad: -2 }, {});
        delete $.Contract.st().contracts[p.id]; this.move(p, t.id, null);
        $.Market.post(`[오피셜] ${t.short}, ${p.name} 코치 해임`, `${$.Sim.josa(t.name, '이', '가')} ${p.name} 코치와의 계약을 해지했습니다.`, null);
        document.querySelectorAll('.pp-back').forEach((x: any) => x.remove()); $.Router.go('club-staff');
      } }] });
  },
};

// ---------- js/staffc.js ----------
export const CoachFind: Dict = {
  filter: 'all', sort: 'sum',
  list() {
    const my = $.App.state.teamId, S = StaffC.st(), out: any[] = [];
    (($.App.db.free || {}).players || []).filter((p: any) => p.role === 'COACH').forEach((p: any) => out.push({ c: p, t: null, from: 'free' }));
    S.pool.filter((p: any) => !out.some((x: any) => x.c.id === p.id)).forEach((p: any) => out.push({ c: p, t: null, from: null }));
    $.App.db.teams.filter((t: any) => t.id !== my).forEach((t: any) => (t.staff || []).forEach((p: any) => out.push({ c: p, t, from: t.id })));
    return out.map((x: any) => { const st = S.stats[x.c.id] || $.Coach.of(x.c, x.t || $.Roster.team()); return { ...x, st, sum: StaffC.sum(st), head: x.t && $.Coach.headOf(x.t) === x.c }; });
  },
  render(el: any) {
    const L0 = this.list(), my = $.Roster.team();
    const L = L0.filter((x: any) => this.filter === 'all' || (this.filter === 'fa' ? !x.t : x.t)).sort((a: any, b: any) => this.sort === 'sum' ? b.sum - a.sum : (b.st[this.sort] || 0) - (a.st[this.sort] || 0));
    const pay = (x: any) => x.t ? $.Contract.of(x.c, x.t).salary : StaffC.salaryFor(x.st, my);
    el.innerHTML = `<div class="cr-page">
      ${$.Career.head('코치 찾기', `FA 코치는 바로 계약합니다. 다른 팀 코치는 계약 만료 ${$.CoachMkt.PRE_DAYS}일 전부터 사전 계약을 맺어 만료되면 데려올 수 있습니다. 우리 코칭스태프 ${(my.staff || []).length}/${StaffC.MAX}명`)}
      <div class="ch-bar"><div class="seg cf-f">${[['all', `전체 ${L0.length}`], ['fa', `FA ${L0.filter((x: any) => !x.t).length}`], ['team', `다른 팀 ${L0.filter((x: any) => x.t).length}`]].map(([k, l]: any) => `<button class="${this.filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
        <select class="ch-sort cf-s">${[['sum', '능력치 합'], ...$.Coach.STATS].map(([k, l]: any) => `<option value="${k}" ${this.sort === k ? 'selected' : ''}>${l} 순</option>`).join('')}</select></div>
      <div class="card rs-table-wrap" style="padding:0"><table class="rs-table cf-table"><thead><tr><th>코치</th><th>소속</th>${$.Coach.STATS.map(([, l]: any) => `<th class="num">${l}</th>`).join('')}<th>특성</th><th class="num">연봉</th><th></th></tr></thead><tbody>
      ${L.map((x: any, i: any) => `<tr><td><div class="pl-cell">${$.G.face(x.c, 'pl-ph')}<div><b>${$.UI.esc(x.c.name)}</b><small class="pl-real">${$.UI.esc(x.c.nativeName || x.c.realName || '')}</small></div></div></td>
        <td>${x.t ? `<span class="fx-team">${$.G.team(x.t, 'xs')}<b>${$.UI.esc(x.t.short)}</b>${x.head ? '<small class="rc-lv">헤드</small>' : ''}</span>` : '<span class="ct-st ok">FA</span>'}</td>
        ${$.Coach.STATS.map(([k]: any) => `<td class="num"><b class="${x.st[k] >= 16 ? 'cf-hi' : ''}">${((v: any) => Number.isInteger(+v) ? v : (+v).toFixed(1))(x.st[k])}</b></td>`).join('')}
        <td>${(x.st.traits || []).map((k: any) => `<i class="cf-tr" title="${$.UI.esc(($.Coach.TRAITS[k] || [])[1] || '')}">${$.UI.esc(($.Coach.TRAITS[k] || [k])[0])}</i>`).join('') || '<span class="cr-dim">-</span>'}</td>
        <td class="num">${$.Player.money(pay(x))}</td>
        <td>${x.t ? this.preCell(x, L0.indexOf(x)) : `<button class="btn-primary btn-sm cf-go" data-i="${L0.indexOf(x)}">계약</button>`}</td></tr>`).join('') || '<tr><td colspan="9" class="ms-none" style="text-align:center;padding:30px">해당하는 코치가 없습니다.</td></tr>'}
      </tbody></table></div></div>`;
    $.UI.lazyRows($.$(".cf-table tbody", el));
    el.querySelector('.cf-f').onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; this.filter = b.dataset.f; this.render(el); };
    el.querySelector('.cf-s').onchange = (e: any) => { this.sort = e.target.value; this.render(el); };
    el.querySelectorAll('.cf-go').forEach((b: any) => b.onclick = () => this.offer(L0[+b.dataset.i], el));
    el.querySelectorAll('.cf-pre').forEach((b: any) => b.onclick = () => this.preOffer(L0[+b.dataset.i], el));
  },
  // 다른 팀 코치 칸: 계약 중 · 만료일 / 만료 90일 안이면 사전 계약 버튼 / 이미 합의했으면 합류 예정
  preCell(x: any, i: any) {
    const c = $.Contract.of(x.c, x.t), due = c.end ? $.Contract.due(c.end) : null, left = due ? $.Fmt.daysBetween($.Clock.today(), due) : 1e9;
    if ($.CoachMkt.pre(x.c.id)) return `<span class="ct-st ok" style="white-space:nowrap">사전 계약 · ${$.Fmt.dayLabel($.Store.addDays(due, 1))} 합류</span>`;
    const tag = `<span class="cr-dim" style="font-size:12px;white-space:nowrap">계약 중 · ${c.end ? $.Fmt.dayLabel(c.end) + ' 만료' : '-'}</span>`;
    return left >= 0 && left <= $.CoachMkt.PRE_DAYS ? `${tag} <button class="btn-ghost btn-sm cf-pre" data-i="${i}">사전 계약</button>` : tag;
  },
  preOffer(x: any, el: any) {
    const my = $.Roster.team(), S = StaffC.st(), c = $.Contract.of(x.c, x.t), due = $.Contract.due(c.end);
    if ((my.staff || []).length + $.CoachMkt.pending() >= StaffC.MAX) { $.UI.toast(`코칭스태프는 ${StaffC.MAX}명까지입니다 (합류 예정 포함). 먼저 자리를 비우세요.`, 3500); return; }
    if ((S.cool || {})[x.c.id] > $.Clock.today()) { $.UI.toast(`${x.c.name} 코치는 최근 제안을 거절했습니다. ${$.Fmt.dayLabel(S.cool[x.c.id])}부터 다시 제안할 수 있습니다.`, 3500); return; }
    if (!$.CoachMkt.local(x.c, my)) { $.UI.toast(`${x.c.name} 코치는 ${my.league} 팀으로 오지 않습니다 (지역).`, 3500); return; }
    const base = $.Contract.r1(Math.max(c.salary || 0, StaffC.salaryFor(x.st, my)) * 1.1), v = StaffC.sum(x.st) / 4, q = $.CoachMkt.q(my);
    const chance = (up: any) => Math.max(.08, Math.min(.92, .5 + ((my.rep || 2) - (x.t.rep || 2)) * .12 + (q - v) * .04 - (x.head ? .2 : 0) + up * 1.2));
    const pct = (up: any) => Math.round(chance(up) * 100);
    $.UI.modal({ title: `${x.c.name} 코치 사전 계약`, body: `<p>${$.UI.esc(x.t.name)} 소속${x.head ? ' 헤드 코치' : ''} · 계약 ${$.Fmt.dayLabel(c.end)} 만료 → <b>${$.Fmt.dayLabel($.Store.addDays(due, 1))} 합류</b> · 보상금 없음</p>
      <label class="rg-row"><span>연봉</span><select class="ch-sort cf-pay">${[0, .1, .2, .35].map((u: any) => `<option value="${u}">${$.Player.money($.Contract.r1(base * (1 + u)))} 원${u ? ` (+${Math.round(u * 100)}%)` : ''} · 수락 가능성 ${pct(u)}%</option>`).join('')}</select></label>
      <label class="rg-row"><span>계약 기간</span><select class="ch-sort cf-yrs"><option value="1">1년</option><option value="2" selected>2년</option><option value="3">3년</option></select></label>
      <p class="cr-dim">합의하면 지금 소속 팀과의 계약이 끝나는 다음 날 우리 팀에 합류합니다 (그 사이 다른 팀과 재계약하지 않습니다). 거절하면 30일 동안 다시 제안할 수 없습니다.</p>`,
      actions: [{ label: '취소' }, { label: '제안 보내기', primary: true, onClick: () => {
        const up = +((document.querySelector('.cf-pay') || {}) as any).value || 0, y = +((document.querySelector('.cf-yrs') || {}) as any).value || 2;
        if ($.G.rand(($.App.state.seed || '') + x.c.id + $.Clock.today(), 'cfpre') > chance(up)) {
          (S.cool ||= {})[x.c.id] = $.Store.addDays($.Clock.today(), 30);
          $.Inbox.push({ from: { name: x.c.name, role: 'coach' }, subject: `${x.c.name} 코치, 사전 계약을 거절했습니다`, body: `${x.t.short}에서의 일을 먼저 정리하고 싶다며 정중히 거절했습니다.` });
          $.UI.toast(`${x.c.name} 코치가 거절했습니다`, 3000); return;
        }
        ($.CoachMkt.st().pre ||= {})[x.c.id] = { team: my.id, from: x.t.id, salary: $.Contract.r1(base * (1 + up)), years: y, on: $.Clock.today() };
        S.stats[x.c.id] = x.st;
        $.Market.post(`[사전 계약] ${x.c.name} 코치, ${$.Sim.josa(my.short, '과', '와')} 합의`, `${x.t.name}의 ${x.c.name} 코치가 계약이 끝나는 대로 ${my.name}에 합류하기로 했습니다.`, null);
        $.UI.toast(`${x.c.name} 코치와 사전 계약했습니다 — ${$.Fmt.dayLabel($.Store.addDays(due, 1))} 합류`, 3500); this.render(el);
      } }] });
  },
  offer(x: any, el: any) {
    if (x.t) { $.UI.toast(`코치는 FA로만 영입할 수 있습니다. ${x.c.name} 코치는 ${x.t.short}과의 계약이 끝나면 FA가 됩니다.`, 3500); return; }
    const my = $.Roster.team(), S = StaffC.st();
    if ((my.staff || []).length >= StaffC.MAX) { $.UI.toast(`코칭스태프는 ${StaffC.MAX}명까지입니다. 먼저 한 명을 내보내세요.`, 3500); return; }
    if ((S.cool || {})[x.c.id] > $.Clock.today()) { $.UI.toast(`${x.c.name} 코치는 최근 제안을 거절했습니다. ${$.Fmt.dayLabel(S.cool[x.c.id])}부터 다시 제안할 수 있습니다.`, 3500); return; }
    const ask = $.Contract.r1((x.t ? $.Contract.of(x.c, x.t).salary * 1.2 : StaffC.salaryFor(x.st, my))), fee = x.t ? $.Contract.r1(Math.max(.5, $.Contract.of(x.c, x.t).salary * 1.5)) : 0;
    const p = x.t ? Math.max(.1, Math.min(.9, .45 + ((my.rep || 2) - (x.t.rep || 2)) * .15 - (x.head ? .25 : 0))) : 1;
    $.UI.modal({ title: `${x.c.name} 코치 ${x.t ? '영입 제안' : '계약'}`, body: `<p>${x.t ? `${$.UI.esc(x.t.name)} 소속${x.head ? ' 헤드 코치' : ''} · 보상금 <b>${$.Player.money(fee)} 원</b> · ` : 'FA · '}요구 연봉 <b>${$.Player.money(ask)} 원</b></p>
      <label class="rg-row"><span>계약 기간</span><select class="ch-sort cf-yrs"><option value="1">1년</option><option value="2" selected>2년</option><option value="3">3년</option></select></label>
      ${x.t ? `<p class="cr-dim">코치가 거절할 수도 있습니다 (팀 명성 차이${x.head ? ' · 지금 헤드 코치라 떠나기 어려워합니다' : ''}). 거절하면 30일 동안 다시 제안할 수 없습니다.</p>` : ''}`,
      actions: [{ label: '취소' }, { label: x.t ? '제안 보내기' : '계약', primary: true, onClick: () => {
        const y = +((document.querySelector('.cf-yrs') || {}) as any).value || 2;
        if (x.t && $.G.rand(($.App.state.seed || '') + x.c.id + $.Clock.today(), 'cfo') > p) { (S.cool ||= {})[x.c.id] = $.Store.addDays($.Clock.today(), 30); $.Inbox.push({ from: { name: x.c.name, role: 'coach' }, subject: `${x.c.name} 코치, 제안을 거절했습니다`, body: `${x.t.short}에서 하던 일을 마무리하고 싶다며 정중히 거절했습니다.` }); $.UI.toast(`${x.c.name} 코치가 거절했습니다`); this.render(el); return; }
        if (fee) $.World.ledger().push({ date: $.Clock.today(), label: `${x.c.name} 코치 영입 보상금`, amount: -Math.round(fee * 1e8) });
        S.stats[x.c.id] = x.st; StaffC.move(x.c, x.from, my.id, { salary: ask, end: $.Contract.addYears($.Contract.seasonEnd(my), y), years: y });
        $.Market.post(`[오피셜] ${my.short}, ${x.c.name} 코치 영입`, `${$.Sim.josa(my.name, '이', '가')} ${x.t ? `${x.t.short}의 ` : 'FA '}${$.Sim.josa(x.c.name, '과', '와')} ${y}년 계약을 맺었습니다.`, null);
        $.UI.toast(`${x.c.name} 코치와 계약했습니다`); this.render(el);
      } }] });
  },
};

// js/staffc.js 자리
export function install1() {
$.Engine.ACTS.sxRenew = (m: any, y: any) => { const h = $.Player.find(m.ctx.pid); if (!h) return; const c = $.Contract.of(h.p, h.t); $.Contract.put(h.p.id, { ...c, salary: m.ctx.raise, end: $.Contract.addYears(c.end, y || 1), years: y || 1 }, 'renew'); h.p.contractEnd = $.Contract.st().contracts[h.p.id].end; };
$.Engine.ACTS.sxLet = (m: any) => { StaffC.st().renew['let:' + m.ctx.pid] = 1; };
$.Engine.ACTS.sxPoach = (m: any, how: any) => {
  const h = $.Player.find(m.ctx.pid), to = $.App.db.teams.find((x: any) => x.id === m.ctx.to); if (!h || !to) return;
  const go = () => { StaffC.st().stats[h.p.id] = { ...$.Coach.of(h.p, h.t), head: true }; StaffC.move(h.p, h.t.id, to.id, { salary: $.Contract.r1($.Contract.of(h.p, h.t).salary * 1.4), end: $.Contract.addYears($.Contract.seasonEnd(to), 2), years: 2 }); $.Market.post(`[오피셜] ${to.short}, ${h.p.name} 헤드 코치 선임`, `${$.Sim.josa(to.name, '이', '가')} ${h.t.short}의 ${$.Sim.josa(h.p.name, '을', '를')} 헤드 코치로 데려왔습니다.`, null); };
  if (how === 'go') { go(); return; }
  if ($.G.rand(m.id, 'keep') < .6) { const c = $.Contract.of(h.p, h.t); $.Contract.put(h.p.id, { ...c, salary: $.Contract.r1(c.salary * 1.3) }, 'renew'); $.Inbox.push({ from: { name: h.p.name, role: 'coach' }, subject: `${h.p.name} 코치, 남기로 했습니다`, body: '좋은 제안이었지만, 이 팀에서 하던 일을 마무리하고 싶습니다.' }); }
  else { go(); $.Inbox.push({ from: { name: h.p.name, role: 'coach' }, subject: `${h.p.name} 코치, 결국 떠납니다`, body: '감독님 배려는 감사합니다. 그래도 헤드 코치로 도전해 보고 싶습니다. 보상금 없이 떠나게 되어 죄송합니다.' }); }
};
['sxRenew', 'sxLet'].forEach((a: any) => { if (typeof $.KEEP_ACTS !== 'undefined' && !$.KEEP_ACTS.includes(a)) $.KEEP_ACTS.push(a); });
(() => {
  if (!flags.squad) $.Squad.apply = ((ap: any) => (...a: any[]) => { const r = ap(...a); try { if ($.App.db && $.App.state) StaffC.apply(); } catch (e: any) { console.warn('[sx]', e); } return r; })($.Squad.apply);   // 선수단 모듈이 있으면 Squad.apply에서 (squad.ts)
  $.Engine.on((today: any) => { try { if ($.App.state.teamId) StaffC.daily(today); } catch (e: any) { console.warn('[sx]', e); } });
  // 코칭스태프 화면: 채용 공고 · 지원자
  const staff = $.Club.staff.bind($.Club);
  $.Club.staff = async (el: any) => {
    await staff(el);
    const s = StaffC.st(), t = $.Roster.team(), grid = el.querySelector('.sf-grid'); if (!grid) return;
    grid.querySelectorAll('.sf-card.empty').forEach((x: any) => x.remove());
    const box = document.createElement('div'); box.className = 'card sx-hire';
    const ad = s.ad && !s.ad.done;
    box.innerHTML = `<h3>코치 채용 <small>${(t.staff || []).length}/${StaffC.MAX}명</small></h3>
      <label class="sx-auto" style="display:flex;align-items:center;gap:8px;margin:4px 0 10px;font-size:13px;cursor:pointer"><input type="checkbox" class="sx-auto-cb" ${$.App.state.sxAuto !== false ? 'checked' : ''}><span>코치 계약 자동 연장 <small class="cr-dim">(설정과 같은 항목 · 끄면 재계약하지 않은 코치는 계약이 끝나는 날 떠납니다)</small></span></label>
      ${ad ? `<p>채용 공고 진행 중 (${StaffC.ROLES.find((x: any) => x[0] === s.ad.focus)[1]}) · ${$.Fmt.dayLabel(s.ad.ready)}에 지원자 정리</p>` : `<div class="sx-post"><select class="ch-sort sx-focus">${StaffC.ROLES.map(([k, l]: any) => `<option value="${k}">${l}</option>`).join('')}</select><button class="btn-primary sx-go">채용 공고 올리기</button></div>`}
      ${s.cands.length ? `<div class="sx-cands">${s.cands.map((c: any, i: any) => `<div class="sx-cand"><div class="sx-ch"><b>${$.UI.esc(c.name)}</b><span>${$.UI.esc(c.kind)} · ${c.age || '-'}세</span></div>
        <div class="sx-st">${$.Coach.STATS.map(([k, l]: any) => `<span><small>${l}</small><b class="${c.stats[k] >= 15 ? 'hi' : ''}">${((v: any) => Number.isInteger(+v) ? v : (+v).toFixed(1))(c.stats[k])}</b></span>`).join('')}</div>
        ${c.stats.traits.length ? `<div class="sx-tr">${c.stats.traits.map((x: any) => `<i title="${$.UI.esc(($.Coach.TRAITS[x] || [])[1] || '')}">${$.UI.esc(($.Coach.TRAITS[x] || [x])[0])}</i>`).join('')}</div>` : ''}
        <div class="sx-ft"><span>요구 연봉 <b>${$.Player.money(c.ask)}</b></span><button class="btn-ghost sx-hire-btn" data-i="${i}">계약</button></div></div>`).join('')}</div>` : ''}`;
    grid.after(box);
    (box.querySelector('.sx-auto-cb') as any)!.onchange = (e: any) => { $.App.state.sxAuto = e.target.checked; $.UI.toast(e.target.checked ? '코치 계약 자동 연장 켜짐' : '코치 계약 자동 연장 꺼짐 — 재계약하지 않은 코치는 계약이 끝나면 떠나요', 3500); };   // 설정 › 코치 계약 자동 연장과 같은 값
    const go = box.querySelector('.sx-go'); if (go) (go as any).onclick = () => { StaffC.post((box.querySelector('.sx-focus') as any)!.value); $.Router.go('club-staff'); };
    box.querySelectorAll('.sx-hire-btn').forEach((b: any) => b.onclick = () => StaffC.hire(+b.dataset.i));
  };
  // 코치 프로필: 해임 버튼
  const open = $.Player.open.bind($.Player);
  $.Player.open = async function (id: any) {
    await open(id);
    const h = this.find(id), back = document.querySelector('.pp-back'); if (!h || !back || h.p.role !== 'COACH' || h.t.id !== $.App.state.teamId) return;
    const foot = back.querySelector('.pp-foot'); if (!foot) return;
    const b = document.createElement('button'); b.className = 'btn-ghost'; b.textContent = '해임'; b.onclick = () => StaffC.fire(h.p); foot.insertBefore(b, foot.firstChild);
  };
})();

// ---------- 코치 검색 (영입 › 선수 찾기 › 코치) ----------
//   FA 코치(무소속 · 해임 · 은퇴 후 대기)는 바로 계약, 다른 팀 코치는 보상금을 주고 영입 제안 (코치가 거절할 수 있다 — 팀 명성 차이)
$.Views['recruit-coaches'] = (el: any) => CoachFind.render(el);
}
