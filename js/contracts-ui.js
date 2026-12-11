// 계약 현황 (계약 v2 4단계, 0.3.18): FM식 한 화면 — 위 KPI · 처리할 일 · 계약 표(정렬 · 필터) · 약속 · 만료 타임라인
//   예전 화면(선수 카드 격자)은 위험한 순서로 카드만 늘어놓아, 이번에 처리할 사람과 전체 그림이 한눈에 안 보였다
//   코칭스태프 재계약도 협상 테이블 모양으로 (연봉 · 기간만, 바이아웃 없음)
const CView = {
  f: 'all', sort: 'risk', dir: 1,
  M: v => Player.money(v), esc: s => UI.esc(String(s ?? '')),
  lvl(p) { return p.role === 'COACH' ? '코치' : p.level === 'cl' ? '2군' : p.level === 'academy' ? '아카데미' : p.sub ? '1군 후보' : '1군 주전'; },
  rows(t) {
    const all = [...t.players, ...(t.cl || []), ...(t.staff || [])];
    return all.map(p => {
      const c = Contract.of(p, t), d = c.end ? Fmt.daysBetween(Clock.today(), Contract.due(c.end)) : null, st = p.role === 'COACH' ? null : Persona.stance(p, t);
      const pre = (App.state.preAI || {})[p.id], prot = typeof Prospect !== 'undefined' && p.role !== 'COACH' && Prospect.on(p, t);
      const risk = pre ? 4 : p.role !== 'COACH' && Contract.starter(p) && c.buyout && !prot ? 3 : d != null && d <= 60 ? 2 : st && ['leave', 'market'].includes(st.k) ? 1 : 0;
      return { p, c, d, st, pre, prot, risk, sal: c.salary || 0 };
    });
  },
  async render(el) {
    await Promise.all([Portal.ready, Mastery.load(), Traits.load()]);
    const t = Roster.team(), R = this.rows(t), M = this.M, esc = this.esc, my = t;
    const players = R.filter(x => x.p.role !== 'COACH'), first = R.filter(x => x.p.level !== 'cl' && x.p.role !== 'COACH');
    const total = first.reduce((s, x) => s + x.sal, 0), lim = Club.budget(t) * .65;
    const soon = players.filter(x => x.d != null && x.d <= 60).length, exposed = players.filter(x => x.risk === 3).length;
    const protN = typeof Prospect !== 'undefined' ? Prospect.mine().length : 0, preIn = Object.keys((App.state.pre || {})).length, preOut = players.filter(x => x.pre).length;
    // 처리할 일
    const todo = [];
    R.filter(x => x.pre).forEach(x => todo.push({ cls: 'bad', p: x.p, t: `${(App.db.teams.find(y => y.id === x.pre.team) || {}).short || '다른 팀'}과 사전 계약 합의 — 계약이 끝나면 떠납니다`, btn: null }));
    Object.values(Contract.st().neg || {}).filter(S => Neg.held(S)).forEach(S => { const h = Player.find(S.pid); if (h) todo.push({ cls: 'good', p: h.p, t: `합의 완료 · ${S.hold.replace(/-/g, '.')}까지 사인`, btn: ['사인', `data-sign="${S.pid}"`] }); });
    players.filter(x => x.risk === 3).forEach(x => todo.push({ cls: 'warn', p: x.p, t: `주전인데 바이아웃 ${M(x.c.buyout)} 조항 — 다른 구단이 내면 막을 수 없습니다`, btn: ['재계약', `data-neg="${x.p.id}"`] }));
    const held = new Set(todo.filter(x => x.cls === 'good').map(x => x.p.id));   // 합의를 마친 선수는 '계약 만료' 줄을 다시 띄우지 않는다 (같은 선수가 두 번 뜨던 문제)
    players.filter(x => x.d != null && x.d <= 60 && !x.pre && !held.has(x.p.id)).sort((a, b) => a.d - b.d).forEach(x => todo.push({ cls: x.d <= 14 ? 'bad' : 'warn', p: x.p, t: `${x.d < 0 ? '계약 만료 — 오늘 처리됩니다' : x.d === 0 ? '계약 만료 오늘' : `계약 만료 ${x.d}일 전`}${x.st ? ` · ${x.st.label}` : ''}`, btn: ['재계약', `data-neg="${x.p.id}"`] }));
    (typeof Lapse !== 'undefined' ? Lapse.mine() : []).filter(x => !held.has(x.p.id)).forEach(x => todo.push({ cls: 'warn', p: x.p, t: `계약 만료 · ${Lapse.waits(x.p) ? '우리 제안을 기다리는 중' : '다른 팀 제안도 듣는 중'}`, btn: ['재계약', `data-re="${x.p.id}"`], ty: x.p.id }));
    // 표
    const F = { all: () => true, first: x => x.p.role !== 'COACH' && x.p.level !== 'cl', cl: x => x.p.level === 'cl', staff: x => x.p.role === 'COACH' };
    const key = { risk: x => -x.risk * 1e5 + (x.d ?? 9999), name: x => x.p.name, sal: x => -x.sal, end: x => x.d ?? 9999, ovr: x => -(x.p.ovr || 0) };
    const list = R.filter(F[this.f] || F.all).sort((a, b) => { const A = key[this.sort](a), B = key[this.sort](b); return (A > B ? 1 : A < B ? -1 : 0) * this.dir; });
    const kind = x => x.p.role === 'COACH' ? '<span class="cv-k">코치</span>' : x.prot ? '<span class="cv-k prot">유망주 보호</span>' : x.c.core ? '<span class="cv-k core">핵심 플랜</span>' : '<span class="cv-k rot">로테이션</span>';
    const row = x => { const { p, c, d, st } = x, pct = d == null ? 0 : Math.max(2, Math.min(100, d / 1095 * 100));
      return `<tr class="r${x.risk}" data-id="${p.id}"><td><div class="cv-p">${G.face(p, 'pl-ph')}${p.role !== 'COACH' ? G.ovr(p) : ''}<b>${esc(p.name)}</b>${p.role !== 'COACH' ? G.pos(p.role) : ''}</div></td>
        <td>${this.lvl(p)}</td><td>${kind(x)}</td><td class="num">${M(x.sal)}</td>
        <td><div class="cv-end"><span>${c.end ? c.end.replace(/-/g, '.') : '-'}${c.option ? ` <small>+1 ${esc(Contract.OPT[c.option])}</small>` : ''}${(c.bonus || []).length && typeof Bonus !== 'undefined' ? ` <small title="${esc(c.bonus.map(k => `${Contract.BONUS[k]} ${Player.money(Bonus.amount(c.salary, k))}`).join(' · '))}">보너스 ${c.bonus.length}</small>` : ''}</span><i><b class="${d != null && d <= 60 ? 'warn' : ''}" style="width:${pct}%"></b></i></div></td>
        <td class="num">${p.role === 'COACH' || c.core ? '<small class="cr-dim">없음</small>' : c.buyout ? M(c.buyout) : '-'}</td>
        <td>${x.pre ? '<span class="cv-st b">사전 계약 · 떠남</span>' : st ? `<span class="cv-st ${st.cls}" title="${esc(Persona.stanceText(st))}">${esc(st.label)}</span><small>${esc(st.why.slice(0, 2).join(' · '))}</small>` : ''}</td>
        <td><button class="btn-ghost btn-sm" data-neg="${p.id}" ${x.pre ? 'disabled' : ''}>재계약</button></td></tr>`; };
    const th = (k, l, cls = '') => `<th class="${cls} ${this.sort === k ? 'on' : ''}" data-sort="${k}">${l}${this.sort === k ? (this.dir > 0 ? ' ▾' : ' ▴') : ''}</th>`;
    // 만료 타임라인: 시즌별로 풀리는 연봉 (1군 · 2군)
    const yrs = {}; players.forEach(x => { if (!x.c.end) return; const y = +x.c.end.slice(0, 4); (yrs[y] ||= { s: 0, n: 0 }); yrs[y].s += x.sal; yrs[y].n++; });
    const yk = Object.keys(yrs).sort().slice(0, 5), ymax = Math.max(1, ...yk.map(y => yrs[y].s));
    // 약속
    const ids = new Set(R.map(x => x.p.id)), PK = { starter: '주전 보장', rotation: '로테이션 보장', title: '2년 안에 우승 도전', partners: '동료와 함께', title1: '올해 우승 (연봉 양보)', playoff: '플레이오프 진출', rebuild: '리빌딩 · 2년 안 플레이오프' };
    const proms = (App.state.promises || []).filter(x => !x.over && ids.has(x.pid));
    el.innerHTML = `
      <div class="cr-page cv">
        <div class="card cv-head">
          <div class="cv-title"><h2>계약 현황 <small>${esc(my.name)}</small></h2><span>계약은 계약서대로 — 핵심 플랜은 바이아웃이 없고, 로테이션 · 유망주 보호의 바이아웃은 재계약 전까지 그대로입니다.</span></div>
          <div class="cv-kpi">
            <div><small>1군 연봉 / 한도</small><b class="${total > lim ? 'warn' : ''}">${M(Contract.r1(total))}</b><em>/ ${M(Math.round(lim))}</em><i><b style="width:${Math.min(100, total / lim * 100)}%"></b></i></div>
            <div><small>60일 내 만료</small><b class="${soon ? 'warn' : ''}">${soon}</b></div>
            <div><small>바이아웃 노출 주전</small><b class="${exposed ? 'warn' : ''}">${exposed}</b></div>
            <div><small>유망주 보호</small><b>${protN}<em>/2</em></b></div>
            <div><small>사전 계약</small><b>${preIn}<em> 들어옴</em> · <span class="${preOut ? 'warn' : ''}">${preOut}</span><em> 나감</em></b></div>
          </div>
        </div>
        <div class="cv-top">
          <div class="card cv-todo"><div class="card-head"><h3>처리할 일 <small>${todo.length ? todo.length + '건' : '없음'}</small></h3></div>
            ${todo.length ? todo.slice(0, 10).map(x => `<div class="cv-td ${x.cls}">${G.face(x.p, 'pl-ph')}<div><b>${esc(x.p.name)}</b><span>${esc(x.t)}</span></div>${x.btn ? `<button class="btn-primary btn-sm" ${x.btn[1]}>${x.btn[0]}</button>` : ''}${x.ty ? `<button class="btn-ghost btn-sm" data-ty="${x.ty}">Thank you</button>` : ''}</div>`).join('') : '<p class="cr-dim cv-none">지금 급한 계약 일은 없습니다.</p>'}
          </div>
          <div class="card cv-time"><div class="card-head"><h3>만료 타임라인 <small>시즌별로 풀리는 연봉</small></h3></div>
            <div class="cv-bars">${yk.map(y => `<div><i style="height:${Math.max(4, yrs[y].s / ymax * 100)}%"></i><b>${M(Contract.r1(yrs[y].s))}</b><small>${y} · ${yrs[y].n}명</small></div>`).join('')}</div>
          </div>
        </div>
        <div class="card cv-table">
          <div class="card-head"><h3>계약</h3><div class="seg cv-f">${[['all', '전체'], ['first', '1군'], ['cl', '2군'], ['staff', '코치']].map(([k, l]) => `<button data-f="${k}" class="${this.f === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
          <div class="rs-table-wrap"><table class="rs-table"><thead><tr>${th('name', '이름')}<th>위치</th><th>종류</th>${th('sal', '연봉', 'num')}${th('end', '만료')}<th class="num">바이아웃</th>${th('risk', '입장')}<th></th></tr></thead><tbody>${list.map(row).join('')}</tbody></table></div>
        </div>
        ${(() => { if (typeof Prospect === 'undefined') return '';
          const mine = Prospect.mine(), cand = [...t.players, ...(t.cl || []), ...(t.academy || [])].filter(p => p.role !== 'COACH' && Prospect.elig(p) && !mine.includes(p.id));
          if (!mine.length && !cand.length) return '';
          const row = (p, on) => { const c = Contract.of(p, t); return `<div class="cv-pr">${G.face(p, 'pl-ph')}<b>${esc(p.name)}</b><span>${this.lvl(p)} · ${p.age}세 · 예상 최고 OVR ${Prospect.top(p)}${on ? ` · 보호 바이아웃 <b>${M(c.buyout)}</b>` : ''}</span>${on ? '<small>보호 중 — 재계약 · 만료 · 이적 때까지</small>' : `<button class="btn-primary btn-sm" data-prot="${p.id}" ${mine.length >= Prospect.MAX ? 'disabled' : ''}>보호 계약</button>`}</div>`; };
          return `<div class="card cv-prom"><div class="card-head"><h3>유망주 보호 <small>${mine.length}/${Prospect.MAX} · 만 20세 이하 · 예상 최고 OVR 85 이상 · 2군 · 아카데미 · 1군 후보. 재계약 때 '유망주 보호'를 고르면 고액 보호 바이아웃이 붙습니다 (요구 연봉 +10%)</small></h3></div>
            ${mine.map(id => Player.find(id)).filter(Boolean).map(h => row(h.p, true)).join('')}${cand.map(p => row(p, false)).join('')}</div>`; })()}
        <div class="card cv-prom"><div class="card-head"><h3>지켜야 할 약속 <small>계약 때 한 약속 · 비전 제시</small></h3></div>
          ${proms.length ? proms.map(x => { const h = Player.find(x.pid); return `<div class="cv-pr ${x.strikes ? 'warn' : ''}">${h ? G.face(h.p, 'pl-ph') : ''}<b>${esc(h ? h.p.name : x.pid)}</b><span>${PK[x.kind] || x.kind}${x.kind === 'partners' ? ` — ${esc((x.mates || []).map(id => (Player.find(id) || { p: { name: id } }).p.name).join(', '))}` : ''}</span><small>${x.kind === 'title' ? `${x.due} 시즌까지 리그 3위 안` : x.kind === 'playoff' || x.kind === 'rebuild' ? `${x.due} 시즌까지 플레이오프` : x.due ? `${String(x.due).replace(/-/g, '.')}까지` : ''}${x.strikes ? ' · 경고 ' + x.strikes + '회' : ''}</small></div>`; }).join('') : '<p class="cr-dim cv-none">지금 지켜야 할 약속이 없습니다.</p>'}
        </div>
      </div>`;
    el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { this.f = b.dataset.f; this.render(el); });
    el.querySelectorAll('[data-sort]').forEach(h => h.onclick = () => { if (this.sort === h.dataset.sort) this.dir *= -1; else { this.sort = h.dataset.sort; this.dir = 1; } this.render(el); });
    el.onclick = e => {
      const b = e.target.closest('button');
      if (b && b.dataset.neg) { e.stopPropagation(); Neg.open(b.dataset.neg, 'renew'); return; }
      if (b && b.dataset.prot) { e.stopPropagation(); Neg._preProt = b.dataset.prot; Neg.open(b.dataset.prot, 'renew'); return; }
      if (b && b.dataset.re) { Neg.open(b.dataset.re, 'fa'); return; }
      if (b && b.dataset.sign) { const S = Contract.st().neg[b.dataset.sign], h = Player.find(b.dataset.sign); if (S && h && Neg.finish(h.p, h.t, S, S.mode)) this.render(el); return; }
      if (b && b.dataset.ty) { Lapse.thank(b.dataset.ty); this.render(el); return; }
      const tr = e.target.closest('tr[data-id]'); if (tr && !b) Player.open(tr.dataset.id);
    };
  },
};
if (typeof Views !== 'undefined') Views['roster-contracts'] = el => CView.render(el);

// 코칭스태프 재계약: 협상 테이블 모양 (연봉 · 기간만). 영입(FA 코치)은 코치 찾기 그대로
(() => {
  if (typeof Neg === 'undefined') return;
  const open0 = Neg.open.bind(Neg);
  Neg.open = function (pid, mode = 'renew') {
    const h = Player.find(pid);
    if (!h || h.p.role !== 'COACH' || mode !== 'renew' || !Player.isMine(h.t)) return open0(pid, mode);
    const { p, t } = h, my = Roster.team(), cur = Contract.of(p, t), M = v => Player.money(v), esc = s => UI.esc(String(s ?? ''));
    if (App.state.unemployed) { UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다.', 3000); return; }
    const ask = Contract.r1(Math.max(Contract.pay(p, Contract.score(p, t), my.league) * 1.05, cur.salary || 0));
    const o = { salary: ask, years: 2 };
    document.querySelectorAll('.ng-back, .nx-back').forEach(x => x.remove());
    const back = document.createElement('div'); back.className = 'nx-back';
    back.innerHTML = `<div class="nx nx-coach" style="--c:${t.color || '#3a4a6a'}">
      <header class="nx-hd"><div class="nx-pl">${G.face(p, 'nx-ph')}<div><b>${esc(p.name)}</b><span>코칭스태프 · ${esc(t.short)}</span></div></div>
        <div class="nx-title"><small>${esc(my.name)}</small><b>코치 재계약</b><span>현재 ${M(cur.salary || 0)} 원 · ${esc(Contract.label(cur))}까지</span></div><div></div><button class="nx-x" aria-label="닫기">×</button></header>
      <div class="nx-body"><section class="nx-terms"><div class="nx-th"><h3>계약 조건</h3></div><div class="nx-head"><span>항목</span><span>우리 제안</span><span>코치 요구</span></div><div class="nx-rows"></div></section>
        <section class="nx-talk"><div class="nx-log"><div class="nx-say a"><i class="nx-av sm">${esc(p.name.slice(0, 1))}</i><p>감독님, 계속 함께하자고 해 주셔서 감사합니다. 연봉은 ${M(ask)} 원이면 좋겠습니다.</p></div></div></section></div>
      <footer class="nx-ft"><div class="nx-note">코치는 바이아웃 없이 계약합니다 · 요구 연봉 이상이면 사인합니다</div><button class="btn-ghost nx-quit">닫기</button><button class="btn-primary nx-send">계약하기</button></footer></div>`;
    document.body.appendChild(back);
    const draw = () => {
      back.querySelector('.nx-rows').innerHTML = `
        <div class="nx-row ${o.salary >= ask * .97 ? 'ok' : 'no'}"><div class="nx-k">연봉 <small>억 원 / 년</small></div><div class="nx-ctl"><div class="nx-num" data-k="salary"><button type="button" data-d="-1">−</button><button type="button" data-d="-0.1">‹</button><input type="number" step="any" value="${o.salary.toFixed(1)}"><button type="button" data-d="0.1">›</button><button type="button" data-d="1">+</button></div></div><div class="nx-req"><i class="nx-chk ${o.salary >= ask * .97 ? '' : 'x'}">${o.salary >= ask * .97 ? '✓' : '!'}</i><span>${M(ask)} 원</span></div></div>
        <div class="nx-row ok"><div class="nx-k">계약 기간</div><div class="nx-ctl"><div class="nx-seg" data-k="years">${[1, 2, 3].map(y => `<button type="button" data-v="${y}" class="${o.years === y ? 'on' : ''}">${y}년</button>`).join('')}</div></div><div class="nx-req"><i class="nx-chk">✓</i><span>상관없음</span></div></div>`;
      requestAnimationFrame(() => back.classList.add('on'));
    };
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); Router.go(Router.current()); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('nx-x') || b.classList.contains('nx-quit')) return close();
      if (b.dataset.d) { o.salary = Math.max(.1, Contract.r1(o.salary + +b.dataset.d)); draw(); return; }
      if (b.dataset.v) { o.years = +b.dataset.v; draw(); return; }
      if (b.classList.contains('nx-send')) {
        if (o.salary < ask * .97) { UI.toast(`${p.name} 코치가 ${M(ask)} 원은 받아야 한다고 합니다.`, 3000); return; }
        const end = Contract.renewEnd(my, o.years, cur.end);
        Contract.put(p.id, { ...cur, salary: o.salary, end, years: o.years, core: true, buyout: null }, 'renew'); p.contractEnd = end; Squad.apply();
        Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} 코치 재계약 완료`, body: `${p.name} 코치와 연봉 ${M(o.salary)} 원, ${o.years}년 계약을 맺었습니다. 계약은 ${end.replace(/-/g, '.')}까지입니다.` });
        UI.toast('코치 재계약을 마쳤습니다'); close();
      }
    });
    back.addEventListener('change', e => { const n = e.target.closest('.nx-num'); if (n) { o.salary = Math.max(.1, Contract.r1(+e.target.value || 0)); draw(); } });
    draw();
  };
})();
