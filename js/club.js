// 구단: 재정 · 샐러리캡 · 코칭스태프 · 스폰서 · 이사회 기대치 · 구단 역사
// 금액은 모두 "억 원(환산)". 월별 수지는 시즌 예상 + 장부(World.ledger)
const Club = {
  team() { return Roster.team(); },
  today() { return Clock.today(); },
  r(t, k) { return G.rand(t.id, k); },
  // 시즌 예산(억 원): 재정 등급·리그 기준, 시작 시점 선수 연봉의 1.5배 이상
  // 재정 등급이 기준. 시작 연봉이 그보다 크면 그 연봉의 1.1배까지만 인정한다 (예전에는 1.5배라 연봉이 큰 팀일수록 예산도 커졌다)
  //   1.1.0 새 커리어(econV2): 시작 연봉 + 재정 여유. 여유 = min(시작 연봉 × (H−1), 재정 × 4억) + 3억 (리그 배율). 리그 기준 바닥이 따로 있다
  //     (예전 공식은 재정 바닥이 커서 연봉이 20억인 BFX · DNS도 연봉 여유가 50~75억이었다 — 디스코드 피드백 2026-12-07)
  //     H(재정 1~5) = 1.05 · 1.1 · 1.18 · 1.27 · 1.36. 성적 · 명성에 따른 증감은 모기업 지원 배율(js/finance3.js)이 budgetMul로 붙인다
  pay0(t) { const k = App.state && App.state.econV2 ? '_pay0e' : '_pay0'; return (t[k] ||= (t._base ? t._base.players : t.players).reduce((s, p) => s + Contract.base(p, t).salary, 0)); },
  // 2027 로스터 연봉 (2026-12-16 베타 피드백: 하위권 팀이 너무 여유롭다): 예산 기준을 시작 로스터(2026) 대신 2027 공식 스토브 결과 로스터로.
  //   BFX처럼 2026 주전이 다 떠나고 싼 선수로 채운 팀이 옛 연봉 기준 예산을 그대로 들고 시작해 연봉 여유가 30억 가까이 남던 문제.
  //   데이터에 없는 선수가 들어온 포지션은 리그 연봉 중간값 · 그 팀이 원래 쓰던 1인당 연봉 중 작은 쪽으로 채운다. 한 번 계산해 두고 바뀌지 않는다 (세이브의 bud27 = 새 커리어만)
  pay27(t) {
    if (t._pay27 != null) return t._pay27;
    const R = (typeof Stove !== 'undefined' && Stove.D && Stove.D.result) || {}, T = App.db.teams, first = new Set(T.map(x => x.id)), by = {};
    const add = (p, cur) => { if (!p || p.role === 'COACH') return; const r = R[p.id], to = r && r.to !== undefined ? r.to : cur; if (first.has(to)) (by[to] ||= []).push(p); };
    T.forEach(x => { const B = x._base || { players: x.players, cl: x.cl || [] }; B.players.forEach(p => add(p, x.id)); (B.cl || []).forEach(p => add(p, null)); });
    const F = App.db.free; ((F && (F._base || F.players)) || []).forEach(p => add(p, null));
    const med = {}; T.forEach(x => (by[x.id] || []).forEach(p => (med[x.league] ||= []).push(Contract.base(p, x).salary)));
    Object.values(med).forEach(a => a.sort((a, b) => a - b));
    T.forEach(x => { const L = by[x.id] || [], m = med[x.league] || [1], n0 = ((x._base || x).players || []).filter(p => p.role !== 'COACH').length, fill = Math.min(m[Math.floor(m.length / 2)], this.pay0(x) / Math.max(5, n0));   // 빈 자리: 리그 중간값과 그 팀이 원래 쓰던 1인당 연봉 중 작은 쪽
      x._pay27 = L.reduce((s, p) => s + Contract.base(p, x).salary, 0) + G.ROLES.filter(r => !L.some(p => p.role === r)).length * fill; });
    return t._pay27;
  },
  base0(t) { return App.state && App.state.bud27 && !(typeof Fantasy !== 'undefined' && Fantasy.on && Fantasy.on()) ? this.pay27(t) : this.pay0(t); },
  budgetV2(t) {
    const L = { LCK: 1, LPL: 1.3, LEC: .6, LCS: .7 }[t.league] || 1, f = Math.max(1, Math.min(5, Math.round(t.fin || 2))), p0 = this.base0(t);
    const extra = Math.min(p0 * ([1.05, 1.1, 1.18, 1.27, 1.36][f - 1] - 1), f * 4 * L) + 3 * L, floor = (f * 3 + 10) * L;
    return Math.round(Math.max(floor, p0 + extra) / .65 * (typeof Fin !== 'undefined' ? Fin.budgetMul(t) : 1));
  },
  budget(t) { if (App.state && App.state.econV2) return this.budgetV2(t); return Math.round((Math.round(Math.max(((t.fin || 2) * 40 + 30) * ({ LCK: 1, LPL: 1.3, LEC: .6, LCS: .7 }[t.league] || 1), this.pay0(t) / .65 * 1.02))) * (typeof Fin !== 'undefined' ? Fin.budgetMul(t) : 1)); },   // 잔고 배율 (js/finance.js): 적자면 줄고 넉넉하면 는다
  // 오늘로 계약이 끝나는 선수 (재정 화면용): 커리어 첫날(11/16)에는 2026 계약이 그날 끝나 연봉에 잡혀 있어, 2027 기준 예산보다 크게 넘친 것처럼 빨간 경고가 떴다
  expiring(t) { const d = Clock.today(), L = t.players.filter(p => { const c = Contract.of(p, t); return c && c.end && c.end <= d; }); return { n: L.length, pay: L.reduce((s, p) => s + Player.salary(p, t), 0) }; },
  // 재정 화면의 연간 수지도 오늘 끝나는 계약은 빼고 본다 (첫날 '연 예상 수지 −11억'처럼 끝나는 2026 연봉 기준으로 빨갛게 뜨던 것)
  annualNow(t) { const d = Clock.today(), keep = t.players, L = keep.filter(p => { const c = Contract.of(p, t); return !(c && c.end && c.end <= d); }); if (L.length === keep.length) return Fin.annual(t); t.players = L; try { return Fin.annual(t); } finally { t.players = keep; } },
  wageRoom(t) { return this.budget(t) * .65 - this.payroll(t); },
  payroll(t) { return t.players.reduce((s, p) => s + Player.salary(p, t), 0); },
  staffPay(t) { return (t.staff || []).reduce((s, p) => s + Player.salary(p, t), 0); },
  money: v => Player.money(v),
  bar(label, v, max, color = 'var(--gold)') {
    return `<div class="cr-meter"><span>${label}</span><div class="cr-bar"><i style="width:${Math.min(100, v / max * 100)}%;background:${color}"></i></div><b class="num">${Player.money(v)}</b></div>`;
  },

  // ---------- 재정 ---------- (js/finance.js)
  //   위: 잔고(큰 숫자) · 연봉 예산 사용률 · 영입 예산 · 감독 계약 / 가운데: 수입 · 지출 구성(비중) · 잔고 추이(정산 기록, 없으면 12개월 예상)
  //   아래: 월별 수지 · 주요 스폰서 · 최근 큰 거래(장부)
  async finance(el) {
    await Promise.all([Portal.ready, Mastery.load()]);
    const t = this.team(), A = this.annualNow(t), bal = Fin.bal(t), S = Fin.st(), hist = (S.hist || []).slice(-12), net = A.ti - A.te, M = v => Fin.money(Math.round(v * 10) / 10);
    const c = Board.contract(), wageLim = Club.budget(t) * .65, wage = this.payroll(t) - this.expiring(t).pay, expN = this.expiring(t).n, tLeft = Board.transferLeft(), tTot = c && c.budget ? c.budget.transfer : null;
    const lastNet = hist.length ? hist.at(-1).net : net / 12, negN = S.neg[t.id] || 0;
    // 잔고 추이: 정산 기록 + 앞으로 12개월 예상 (지금 수지 그대로 가면)
    const past = hist.map(x => ({ m: x.m, v: x.bal, real: true })), start = past.length ? past.at(-1) : { m: Clock.today().slice(0, 7), v: bal, real: true };
    const fut = Array.from({ length: 12 }, (_, k) => { const d = new Date(start.m + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + k + 1); return { m: d.toISOString().slice(0, 7), v: start.v + net / 12 * (k + 1), real: false }; });
    const pts = [...(past.length ? past : [start]), ...fut], lo = Math.min(0, ...pts.map(x => x.v)), hi = Math.max(1, ...pts.map(x => x.v)), W = 600, H = 170, P = 8;
    const X = i => P + i / Math.max(1, pts.length - 1) * (W - P * 2), Y = v => P + (hi - v) / (hi - lo || 1) * (H - P * 2);
    const realN = past.length ? past.length : 1, path = (a, b) => pts.slice(a, b).map((x, k) => `${k ? 'L' : 'M'}${X(a + k).toFixed(1)},${Y(x.v).toFixed(1)}`).join(' ');
    const zeroY = Y(0).toFixed(1), endV = pts.at(-1).v;
    const part = (o, tot, ko, cls) => Object.entries(o).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="fn2-row"><span>${ko[k] || k}</span><div class="fn2-bar ${cls}"><i style="width:${Math.max(1.5, v / tot * 100)}%"></i></div><b>${M(v)}</b><em>${Math.round(v / tot * 100)}%</em></div>`).join('');
    const mb = hist.length ? hist : [{ m: Clock.today().slice(0, 7), net: net / 12, est: true }], mx = Math.max(...mb.map(x => Math.abs(x.net))) || 1;
    const spon = Fin.ensure(t).filter(Boolean).sort((a, b) => b.value - a.value).slice(0, 5);
    const led = (World.ledger() || []).slice(-6).reverse();
    const gauge = (v, max, warn) => `<div class="fn2-gauge ${warn ? 'warn' : ''}"><i style="width:${Math.min(100, v / (max || 1) * 100)}%"></i></div>`;
    el.innerHTML = `
      <div class="cr-page fn2">
        <div class="fn2-top">
          <div class="card fn2-hero"><small>구단 잔고 · ${Fin.OWNER_KO[Fin.owner(t)]}</small><b class="${bal < 0 ? 'neg' : ''}">${Fin.money(bal)}</b>
            <span class="${lastNet < 0 ? 'neg' : 'pos'}">${lastNet >= 0 ? '▲' : '▼'} ${M(Math.abs(lastNet))} ${hist.length ? `지난달(${hist.at(-1).m.slice(5)}월) 정산` : '한 달 예상'}</span>
            <p>연 예상 수지 <b class="${net < 0 ? 'neg' : 'pos'}">${net >= 0 ? '+' : '−'}${M(Math.abs(net))}</b>${negN ? ` · <em class="neg">적자 ${negN}개월째</em>` : ''}</p></div>
          <div class="card fn2-kpi"><small>선수 연봉 예산</small><b>${M(wage)} <i>/ ${M(wageLim)}</i></b>${gauge(wage, wageLim, wage > wageLim)}<p>${wage > wageLim ? `예산보다 ${M(wage - wageLim)} 많습니다` : `여유 ${M(wageLim - wage)}`}${expN ? ` <small class="cr-dim">· 오늘 계약이 끝나는 ${expN}명 제외</small>` : ''}</p></div>
          <div class="card fn2-kpi"><small>이번 시즌 영입 예산 <span>바이아웃 · 이적</span></small>${tTot != null ? `<b>${M(Math.max(0, tLeft))} <i>남음 / ${M(tTot)}</i></b>${gauge(tTot - Math.max(0, tLeft), tTot, tLeft < 0)}<p>스토브리그마다 이사회가 새로 정합니다</p>` : '<b>-</b><p>이사회 미팅 뒤 정해집니다</p>'}</div>
          <div class="card fn2-kpi"><small>감독 계약 · 시즌 목표</small><b>${c && c.to ? c.to.replace(/-/g, '.') : '-'}<i>까지</i></b><p>${c && c.goal ? `${UI.esc(c.goal.text)} (리그 ${c.goal.rank}위 안)` : '목표 미정'}</p><p>이사회 신뢰 <b>${Math.round(World.rel().board)}</b></p></div>
        </div>
        <div class="fn2-mid">
          <div class="card fn2-split">
            <div><h3>수입 <small>연 ${M(A.ti)}</small></h3>${part(A.inc, A.ti, Fin.INC_KO, 'inc')}</div>
            <div><h3>지출 <small>연 ${M(A.te)}</small></h3>${part(A.exp, A.te, Fin.EXP_KO, 'exp')}</div>
          </div>
          <div class="card fn2-trend"><h3>잔고 추이 <small>${past.length ? `실제 정산 ${past.length}개월` : '첫 정산 전'} · 점선은 지금 수지 그대로 갈 때 12개월 예상</small></h3>
            <div class="fn2-svgw"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="fn2-svg">
              <line x1="${P}" x2="${W - P}" y1="${zeroY}" y2="${zeroY}" class="zero"/>
              ${realN > 1 ? `<path d="${path(0, realN)}" class="real"/>` : ''}
              <path d="${path(realN - 1, pts.length)}" class="proj ${endV < 0 ? 'neg' : ''}"/>
              ${pts.map((x, i) => `<rect x="${(X(i) - (W / pts.length) / 2).toFixed(1)}" y="0" width="${(W / pts.length).toFixed(1)}" height="${H}" class="hit" data-tip="${x.m.replace('-', '.')} ${x.real ? '잔고' : '예상'} ${Fin.money(Math.round(x.v * 10) / 10)}" data-x="${X(i).toFixed(1)}" data-y="${Y(x.v).toFixed(1)}"/>`).join('')}
              <circle class="dot" r="4" cx="-10" cy="-10"/>
            </svg><div class="fn2-tip"></div></div>
            <div class="fn2-axis"><span>${pts[0].m.replace('-', '.')}</span><span>0억 선</span><span>${pts.at(-1).m.replace('-', '.')} 예상 ${Fin.money(Math.round(endV))}</span></div>
          </div>
        </div>
        <div class="fn2-bot">
          <div class="card"><h3>월별 수지 <small>${hist.length ? `최근 ${hist.length}개월 정산` : '첫 정산 전 · 예상'}</small></h3>
            <div class="fn2-months">${mb.map(x => `<div class="fn2-mo" title="${x.m} ${Fin.money(Math.round(x.net * 10) / 10)}"><div class="up">${x.net >= 0 ? `<i style="height:${x.net / mx * 80}%"><em>+${M(x.net)}</em></i>` : ''}</div><div class="dn">${x.net < 0 ? `<i style="height:${-x.net / mx * 80}%"><em>−${M(-x.net)}</em></i>` : ''}</div><small>${x.est ? '예상' : x.m.slice(5) + '월'}</small></div>`).join('')}</div></div>
          <div class="card"><h3>주요 스폰서 <a class="fn2-link" href="#club-sponsors">전체 →</a></h3>${spon.map(d => `<div class="fn2-sp"><b>${UI.esc(Fin.label(t, d))}</b><span>${Fin.SLOTS[d.slot][0]}</span><em>연 ${Fin.money(d.value)}</em></div>`).join('') || '<p class="cr-dim">스폰서가 없습니다</p>'}</div>
          <div class="card"><h3>최근 큰 거래 <small>이적료 · 바이아웃 · 계약금 · 추가 예산</small></h3>${led.length ? led.map(x => `<div class="fn2-led"><span>${(x.date || '').replace(/-/g, '.').slice(2)}</span><b>${UI.esc(x.label || '기타 지출입')}</b><em class="${x.amount < 0 ? 'neg' : 'pos'}">${x.amount >= 0 ? '+' : '−'}${Fin.money(Math.abs(x.amount) / 1e8)}</em></div>`).join('') : '<p class="cr-dim">아직 기록이 없습니다</p>'}</div>
        </div>
      </div>`;
    // 잔고 추이 마우스 오버: 세로 영역 전체가 맞는 자리 (선이 얇아도 잡히게)
    const svg = $('.fn2-svg', el), tip = $('.fn2-tip', el), dot = $('.fn2-svg .dot', el);
    svg.onmousemove = e => { const r = e.target.closest('.hit'); if (!r) return; dot.setAttribute('cx', r.dataset.x); dot.setAttribute('cy', r.dataset.y); const box = svg.getBoundingClientRect(); tip.textContent = r.dataset.tip; tip.style.left = Math.min(box.width - 150, Math.max(0, r.dataset.x / W * box.width - 70)) + 'px'; tip.style.top = Math.max(0, r.dataset.y / H * box.height - 34) + 'px'; tip.classList.add('on'); };
    svg.onmouseleave = () => { tip.classList.remove('on'); dot.setAttribute('cx', -10); };
  },

  // ---------- 샐러리캡 ----------
  CAP: { LCK: { cap: 40, rule: '상위 5인 연봉 합산', tiers: [[40, 60, '25%'], [60, 80, '35%'], [80, 100, '50%'], [100, 999, '60%']] }, LEC: { cap: 23, rule: 'SFR · 선수단 지출 상한 (환산)', tiers: [[23, 999, '초과분 제재']] } },
  // 상위 5인 합산(LCK) → 구간별 부담금. extra: 이 선수의 연봉을 바꿔 넣어 계산 (협상 중 미리보기)
  tax(t, extra) {
    const C = this.CAP.LCK, pays = t.players.filter(p => !extra || p.id !== extra.pid).map(p => Player.salary(p, t));
    if (extra) pays.push(extra.salary);
    const used = pays.sort((a, b) => b - a).slice(0, 5).reduce((s, v) => s + v, 0);
    const tax = t.league !== 'LCK' ? 0 : C.tiers.reduce((s, [a, b, r]) => s + Math.max(0, Math.min(used, b) - a) * parseFloat(r) / 100, 0);
    return { used, tax: Math.round(tax * 10) / 10 };
  },
  async cap(el) {
    await Promise.all([Portal.ready, Mastery.load()]);
    const t = this.team(), L = App.db.leagues.find(l => l.id === t.league), C = this.CAP[t.league];
    const pays = t.players.map(p => ({ p, v: Player.salary(p, t) })).sort((a, b) => b.v - a.v);
    const top5 = pays.slice(0, 5).reduce((s, x) => s + x.v, 0), all = pays.reduce((s, x) => s + x.v, 0);
    const used = C && t.league === 'LCK' ? top5 : all;
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head">
          <div class="rs-title"><h2>샐러리캡 <small>${t.league}</small></h2><span>${(L ? L.rules : []).map(UI.esc).join(' · ')}</span></div>
          <div class="rs-stats">
            <div><span class="k">${C ? C.rule : '선수단 연봉 합계'}</span><b>${this.money(used)}</b></div>
            <div><span class="k">상한</span><b>${C ? this.money(C.cap) : '없음'}</b></div>
            <div><span class="k">여유</span><b class="${C && used > C.cap ? 'warn' : ''}">${C ? (used > C.cap ? '초과 ' : '') + this.money(Math.abs(C.cap - used)) : '-'}</b></div>
            ${t.league === 'LCK' ? `<div><span class="k">예상 부담금 (11월 1일)</span><b class="${this.tax(t).tax ? 'warn' : ''}">${this.money(this.tax(t).tax)}</b></div>` : ''}
          </div>
        </div>
        ${C ? `<div class="card"><div class="card-head"><h3>상한 사용률</h3></div>
          <div class="cap-bar"><i style="width:${Math.min(100, used / C.cap * 100)}%" class="${used > C.cap ? 'over' : ''}"></i><span style="left:100%">상한</span></div>
          ${C.tiers.length > 1 ? `<div class="cap-tiers">${C.tiers.map(([a, b, r]) => `<div class="${used > a ? 'on' : ''}"><b>${a}억 초과${b < 999 ? ` ~ ${b}억` : ''}</b><span>사치세 ${r}</span></div>`).join('')}</div>` : ''}
        </div>` : '<div class="card fx-empty"><b>이 리그는 연봉 상한이 없습니다</b><span>예산 안에서 자유롭게 계약할 수 있습니다.</span></div>'}
        <div class="card"><div class="card-head"><h3>선수 연봉</h3></div>
          ${pays.map((x, i) => `<div class="cap-row ${t.league === 'LCK' && i < 5 ? 'top' : ''}" data-pid="${x.p.id}">${G.face(x.p, 'pl-ph')}${G.ovr(x.p)}<b>${UI.esc(x.p.name)}</b>${G.pos(x.p.role)}<div class="cr-bar"><i style="width:${x.v / pays[0].v * 100}%;background:var(--gold)"></i></div><span class="num">${this.money(x.v)}</span></div>`).join('')}
          ${t.league === 'LCK' ? '<p class="cr-note">금색 표시 5명이 샐러리캡 계산에 들어갑니다.</p>' : ''}
        </div>
      </div>`;
    el.addEventListener('click', e => { const r = e.target.closest('[data-pid]'); if (r) Player.open(r.dataset.pid); });
  },

  // ---------- 코칭스태프 ----------
  VACANT: [['분석관', '상대·메타 분석'], ['데이터 분석가', '경기 데이터 정리'], ['피지컬 트레이너', '체력·자세 관리'], ['심리 상담사', '멘탈 관리']],
  async staff(el) {
    await Portal.ready;
    const t = this.team(), m = Career.m();
    el.innerHTML = `
      <div class="cr-page">
        ${Career.head('코칭스태프', `${UI.esc(t.name)} 스태프 · 능력치마다 가장 뛰어난 코치가 맡습니다 · 특성은 코치 전원 것을 모두 적용`)}
        ${Coach.teamHtml(t)}
        <div class="sf-grid">
          <div class="card sf-card me"><div class="sf-av">${Faces.manager(m)}</div><b>${UI.esc(m.displayName || m.name)}</b><span>감독 (나)</span><small>${Career.contract(m, t).from.replace(/-/g, '.')} 부임</small></div>
          ${(t.staff || []).map(s => { const [cs, cc] = Player.contractState(s), CT = Coach.team(t), lead = Coach.STATS.filter(([k]) => CT.by[k] === s).map(([, l]) => l); return `
            <div class="card sf-card" data-pid="${s.id}">${G.face(s, 'sf-photo')}<b>${UI.esc(s.name)}</b><span>${CT.head === s ? '헤드 코치' : '코치'}${lead.length ? ' · ' + lead.join('·') + ' 담당' : ''}</span>
              ${Coach.statsHtml(s, t)}
              <small>${G.flag(s.nation)} ${UI.esc(s.nativeName || s.realName || '')}</small>
              <span class="ct-st ${cc}">${cs}</span></div>`; }).join('')}
          ${this.VACANT.map(([r, d]) => `<div class="card sf-card empty"><div class="sf-photo pl-ph-empty">+</div><b>${r}</b><span>${d}</span><button class="btn-ghost sf-hire">채용 공고</button></div>`).join('')}
        </div>
      </div>`;
    el.addEventListener('click', e => {
      if (e.target.closest('.sf-hire')) { UI.toast('스태프 채용 기능 준비 중'); return; } // TODO: 기능 연결 — 스태프 채용
      const r = e.target.closest('[data-pid]'); if (r) Player.open(r.dataset.pid);
    });
  },

  // ---------- 스폰서 ---------- (js/finance.js)
  get SLOTS() { return Fin.SLOTS; },
  sponsorRows(t) { return Fin.ensure(t).map((d, i) => d ? { slot: Fin.SLOTS[i][0], cat: Fin.SLOTS[i][1], st: d.end.slice(0, 4) <= Clock.today().slice(0, 4) ? 'talk' : 'ok', value: d.value, end: d.end, name: Fin.label(t, d), d } : { slot: Fin.SLOTS[i][0], cat: Fin.SLOTS[i][1], st: 'vacant', value: 0 }); },
  sponsorIncome(t) { return Fin.sponsorIncome(t); },
  async sponsors(el) {
    await Portal.ready;
    const t = this.team(), rows = this.sponsorRows(t), total = this.sponsorIncome(t), pend = Fin.st().pend || {};
    const ST = { ok: ['계약 중', 'stable'], talk: ['올해 만료', 'unstable'], vacant: ['공석', 'vacant'] };
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head">
          <div class="rs-title"><h2>스폰서</h2><span>금액은 구단 명성 · 성적에 따라 정해지고, 국제대회 진출 · 우승 때 성과 보너스가 나옵니다</span></div>
          <div class="rs-stats"><div><span class="k">연간 스폰서 수입</span><b>${this.money(total)}</b></div><div><span class="k">스폰서</span><b>${rows.filter(x => x.st !== 'vacant').length}/${rows.length}</b></div></div>
        </div>
        <div class="sp-grid">${rows.map((x, i) => `
          <div class="card sp-card ${x.st}">
            <span class="ot-st ${ST[x.st][1]}">${pend[i] ? '재계약 제안 도착' : ST[x.st][0]}</span>
            <b>${UI.esc(x.st === 'vacant' ? x.slot : x.name)}</b><span class="sp-cat">${x.st === 'vacant' ? x.cat : x.slot}</span>
            ${x.st === 'vacant' ? `<button class="btn-ghost sp-btn" data-slot="${i}">스폰서 찾기</button>` : `<div class="sp-val"><b>${this.money(x.value)}</b><small>연 · ${x.end.slice(0, 4)}년 말까지</small><small>보너스 국제대회 ${this.money(x.d.bonus.intl)} · 우승 ${this.money(x.d.bonus.won)}</small></div>`}
          </div>`).join('')}</div>
      </div>`;
    el.onclick = e => {
      const b = e.target.closest('.sp-btn'); if (!b) return;
      const i = +b.dataset.slot, L = Fin.offers(t, i);
      if (!L) { UI.toast('이 자리는 최근에 알아봤습니다. 30일 뒤 다시 찾을 수 있습니다'); return; }
      UI.modal({ title: `${Fin.SLOTS[i][0]} 스폰서 제안`, body: `<p class="cr-dim">${Fin.SLOTS[i][1]} 업계에서 제안 ${L.length}건이 왔습니다. 하나를 고르세요.</p>
        <div class="ln-list">${L.map((d, k) => `<label class="ln-row"><input type="radio" name="sp" value="${k}" ${k ? '' : 'checked'}><b>연 ${this.money(d.value)}</b><small>${d.end.slice(0, 4)}년 말까지 · 보너스 국제대회 ${this.money(d.bonus.intl)} · 우승 ${this.money(d.bonus.won)}</small></label>`).join('')}</div>`,
        actions: [{ label: '나중에' }, { label: '계약', primary: true, onClick: back => { const k = +(($('input[name="sp"]:checked', back) || {}).value || 0); Fin.ensure(t)[i] = L[k]; UI.toast('스폰서 계약을 맺었습니다'); this.sponsors(el); } }] });
    };
  },

  // ---------- 이사회 기대치 ----------
  // 목표별 현재 상태 [문구, 클래스(seeking 좋음 · unstable 주의 · vacant 위험 · stable 보통)]
  boardStatus(t) {
    const Y = Schedule.season(), mine = Results.list.filter(m => m.cur && String(m.e).startsWith(Y + ':') && (m.t1 === t.id || m.t2 === t.id));
    if (!mine.length) return null;
    const cur = Results.current(t.league), rows = Results.officialTable(t.league, cur.ids), i = rows.findIndex(r => r.t.id === t.id), r = rows[i];
    const n = rows.length, cut = Math.ceil(n * .6);
    const league = !r ? ['기록 없음', 'stable'] : [`${i + 1}위 · ${r.w}승 ${r.l}패 (${cur.name.replace(/ \d{4}$/, '')})`, i < Math.ceil(n * .3) ? 'seeking' : i < cut ? 'stable' : i < n - 2 ? 'unstable' : 'vacant'];
    const intl = Object.entries(App.state.brk || {}).filter(([id, l]) => id.startsWith(Y + ':') && (Schedule.byEvent[id] || {}).league === 'INTL' && l.includes(t.id)).map(([id]) => Schedule.byEvent[id].name);
    const won = Object.entries(App.state.champs || {}).filter(([id, w]) => id.startsWith(Y + ':') && w === t.id).map(([id]) => Schedule.byEvent[id].name);
    const pay = this.payroll(t) + this.staffPay(t), B = this.budget(t);
    const all = mine.length, w = mine.filter(m => Results.won(m, t.id)).length;
    return {
      league, intl: intl.length ? [`${intl.join(' · ')} 진출`, 'seeking'] : ['아직 진출 없음', 'stable'],
      fin: [`인건비 ${this.money(pay)} / 예산 ${this.money(B)}`, pay > B * .75 ? 'vacant' : pay > B * .6 ? 'unstable' : 'seeking'],
      youth: [`2군 출신 1군 ${t.players.filter(p => p.made || (p._o && p._o.level === 'cl')).length}명`, 'stable'],
      fans: [`시즌 ${w}승 ${all - w}패`, w / all >= .6 ? 'seeking' : w / all >= .4 ? 'stable' : 'unstable'],
      won, w, all,
    };
  },
  async board(el) {
    await Promise.all([Portal.ready, Results.load()]);
    const t = this.team(), m = Career.m(), conf = Career.relations(m)[0][1], st = this.boardStatus(t), pre = ['시즌 전', 'stable'];
    const goals = [
      ['리그 성적', t.boardGoal || '플레이오프 진출', 5, st ? st.league : pre],
      ['국제대회', (t.rep || 2) >= 4 ? 'MSI·월즈 진출' : '국제대회 진출 도전', (t.rep || 2) >= 4 ? 4 : 2, st ? st.intl : pre],
      ['재정', '시즌 예산 안에서 운영', 4, st ? st.fin : pre],
      ['유망주 기용', (t.rep || 2) <= 2 ? '2군 유망주 1군 기용' : '2군 유망주 관리', (t.rep || 2) <= 2 ? 4 : 2, st ? st.youth : pre],
      ['팬·미디어', '팬 지지 유지', 3, st ? st.fans : pre],
    ];
    const name = UI.esc(m.displayName || m.name), goal = UI.esc(t.boardGoal || '좋은 성적');
    const msg = !st ? `${Schedule.season()} 시즌 ${Sim.josa(goal, '을', '를')} 기대합니다. 예산은 확정됐으니 개막 전에 로스터를 완성해 주십시오.`
      : st.won.length ? `${st.won.join(', ')} 우승, 축하드립니다. 이 기세로 ${goal}까지 이어가 주십시오.`
      : st.league[1] === 'vacant' ? `시즌 ${st.w}승 ${st.all - st.w}패, 지금 순위는 받아들이기 어렵습니다. 반등 계획을 보여 주십시오.`
      : st.league[1] === 'unstable' ? `시즌 ${st.w}승 ${st.all - st.w}패입니다. ${Sim.josa(goal, '을', '를')} 위해서는 순위를 끌어올려야 합니다.`
      : `시즌 ${st.w}승 ${st.all - st.w}패, 순조롭습니다. ${Sim.josa(goal, '을', '를')} 향해 지금처럼 부탁드립니다.`;
    el.innerHTML = `
      <div class="cr-page">
        ${Career.head('이사회 기대치', `${Schedule.season()} 시즌 이사회 목표와 지금 달성 정도입니다.`)}
        <div class="cr-grid">
          <div class="card cr-rep-main"><span class="cr-rep-k">이사회 신뢰</span><b class="cr-rep-l">${conf >= 70 ? '굳건함' : conf >= 50 ? '보통' : conf >= 30 ? '불안' : '위기'}</b>
            <div class="cr-ladder"><div class="cr-ladder-bar"><i style="width:${conf}%"></i></div></div><small>신뢰가 바닥나면 경질될 수 있습니다.</small></div>
          <div class="card"><div class="card-head"><h3>이사회 메시지</h3></div>
            <p class="cr-bg">"${name} 감독님, ${msg}"</p></div>
        </div>
        <div class="card"><div class="card-head"><h3>시즌 목표</h3></div>
          <table class="rs-table"><thead><tr><th>분야</th><th>목표</th><th>중요도</th><th>현재</th></tr></thead>
          <tbody>${goals.map(([k, g, imp, [txt, cls]]) => `<tr><td><b>${k}</b></td><td>${UI.esc(g)}</td><td>${UI.stars(imp)}</td><td><span class="ot-st ${cls}">${UI.esc(txt)}</span></td></tr>`).join('')}</tbody></table>
        </div>
      </div>`;
  },

  // ---------- 구단 역사 ----------
  ALIAS: { t1: ['T1', 'SK Telecom T1', 'SKT T1'], 'gen-g': ['Gen.G', 'Samsung Galaxy', 'Samsung White'], 'dplus-kia': ['Dplus KIA', 'DAMWON Gaming', 'DWG KIA'], 'kiwoom-drx': ['DRX'], 'edward-gaming': ['EDward Gaming'], 'invictus-gaming': ['Invictus Gaming'], fnatic: ['Fnatic'] },
  async history(el) {
    await Promise.all([Portal.ready, Results.load()]);
    const t = this.team(), names = this.ALIAS[t.id] || [t.name];
    const titles = App.db.history.worlds.filter(w => names.some(n => w.team.toLowerCase() === n.toLowerCase()));
    Object.entries(App.state.champs || {}).filter(([id, w]) => w === t.id && /:worlds$/.test(id)).forEach(([id]) => { const y = +id.slice(0, 4); if (!titles.some(w => +w.year === y)) titles.push({ year: y, team: t.name }); });   // 이 커리어에서 딴 우승
    titles.sort((a, b) => a.year - b.year);
    // 이번 시즌 기록 (시즌 첫 경기 전이면 지난 시즌)
    const all = Results.forTeam(t.id), yr = y => all.filter(m => String(m.e).startsWith(y + ':'));
    let Y = Schedule.season(), list = yr(Y); if (!list.length && yr(Y - 1).length) { Y -= 1; list = yr(Y); }
    const evs = {}, rec = { w: 0, l: 0 };
    list.forEach(m => { const w = Results.won(m, t.id); (evs[m.e] ||= { w: 0, l: 0 }); w ? (evs[m.e].w++, rec.w++) : (evs[m.e].l++, rec.l++); });
    el.innerHTML = `
      <div class="cr-page">
        <div class="card cr-id">${G.team(t, 'lg')}<div class="cr-id-main"><h2>${UI.esc(t.name)}</h2><div class="cr-id-meta">${t.league} · ${UI.esc(G.country(t))} · 구단 평판 ${UI.stars(t.rep || 2)} <b>${Fame.team(t)}</b> ${Fame.teamTitle(Fame.team(t))}</div></div>
          <div class="cr-id-rep"><span>월즈 우승</span><b>${titles.length}회</b></div></div>
        <div class="cr-grid">
          <div class="card"><div class="card-head"><h3>월드 챔피언십 우승</h3></div>
            ${titles.length ? `<div class="hs-titles">${titles.map(w => `<div class="hs-title">${w.photo ? `<img src="${w.photo}" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.remove()">` : ''}<b>${w.year}</b><span>${UI.esc(w.team)}</span></div>`).join('')}</div>` : '<p class="ms-none">아직 월즈 우승이 없습니다. 첫 우승의 주인공이 되어 보세요.</p>'}
          </div>
          <div class="card"><div class="card-head"><h3>${Y} 시즌</h3><a href="#match-history">경기 기록</a></div>
            <p class="pp-line">전체 <b>${rec.w}승 ${rec.l}패</b></p>
            ${Object.entries(evs).map(([id, v]) => `<div class="mh-row hs-ev ${v.w >= v.l ? 'w' : 'l'}"><span>${UI.esc(Results.ev(id).name)}</span><b>${v.w}승 ${v.l}패</b></div>`).join('') || '<p class="ms-none">기록 없음</p>'}
          </div>
        </div>
        ${Rivalry.forTeam(t.id).length ? `<div class="card"><div class="card-head"><h3>라이벌</h3></div><div class="rv-list">${Rivalry.forTeam(t.id).map(r => { const o = Schedule.team(Rivalry.other(r, t.id)), rec = t.id === App.state.teamId ? Rivalry.record(r) : null; return `<div class="rv-row">${G.team(o, 'sm')}<div>${Rivalry.badge(r)} <b>vs ${UI.esc(o.name)}</b><p>${UI.esc(r.desc)}</p></div>${rec ? `<span class="num">${rec.w}승 ${rec.l}패</span>` : ''}</div>`; }).join('')}</div></div>` : ''}
      </div>`;
  },
};

Views['club-finance'] = el => Club.finance(el);
Views['club-salary-cap'] = el => Club.cap(el);
Views['club-staff'] = el => Club.staff(el);
Views['club-sponsors'] = el => Club.sponsors(el);
Views['club-board'] = el => Club.board(el);
Views['club-history'] = el => Club.history(el);
