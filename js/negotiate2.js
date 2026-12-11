// 계약 협상 테이블 (0.3.14 · FM 방식): 1군 · 2군 · 아카데미 모두 같은 화면에서 에이전트와 협상한다
//   예전: 1군급은 작은 채팅 창, 2군 · 아카데미는 계약서 한 장 → 두 경로가 따로 놀아 요구액이 어긋났다 (베타 제보)
//   화면: 위 — 선수 · 현재 계약 · 에이전트 · 인내심 / 왼쪽 — 계약 조건표(우리 제안 · 에이전트 요구 · 충족 여부) / 오른쪽 — 에이전트와 대화 · 질문
//   아래 — 재정 영향 · 협상 종료 · 제안하기 (합의하면 계약서에 사인)
//   판정 · 대사 · 사인은 기존 Neg(js/negotiate.js) 그대로 쓴다. 코칭스태프는 계약서 한 장(Neg.sheet) 유지
(() => {
  if (typeof Neg === 'undefined') return;
  const open0 = Neg.open.bind(Neg);
  const M = v => Player.money(v), esc = s => UI.esc(String(s ?? ''));
  const ROLE_ASK = { starter: '주전 보장', rotation: '로테이션', none: '약속 없음' };

  Neg.open = function (pid, mode = 'renew') {
    const hit = Player.find(pid); if (!hit) return;
    const { p, t } = hit;
    if (p.role === 'COACH') return this.sheet(pid, mode);
    if (App.state.unemployed) { UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다. 커리어 › 다른 팀 보기에서 새 팀을 구하세요.', 3500); return; }
    const no = this.can(p, mode); if (no) { UI.toast(no, 3200); return; }
    try { return this.table(p, t, mode); } catch (e) { console.error('[nego]', e); return open0(pid, mode); }   // 새 화면에 문제가 있으면 예전 창으로
  };

  Neg.table = function (p, t, mode) {
    const S = this.session(p, mode), A = this.agent(p), W = this.wants(p), my = Roster.team(), K = this.KIND[A.kind];
    const cur = !p.free ? Contract.of(p, t) : null, tier = Contract.tier(p);
    const maxY = typeof Life !== 'undefined' && Life.maxYears(p) != null ? Math.max(1, Math.min(3, Life.maxYears(p))) : 3;
    const canProt = typeof Prospect !== 'undefined' && mode === 'renew' && Prospect.can(p);
    const prev = S.deal || S.bid;
    const starterHere = !my.players.some(x => x !== p && x.role === p.role && !x.sub && Contract.score(x, my) > Contract.score(p, my) + 2);
    // 우리 제안 (화면 상태)
    const o = prev ? { ...prev, bonus: [...(prev.bonus || [])] } : { salary: S.ask, years: Math.min(maxY, W.years), option: null, signing: 0, promise: 'none', core: starterHere && tier === 'first', prot: false, buyout: null, bonus: [] };
    if (o.years > maxY) o.years = maxY;
    const kind = () => o.prot ? 'prot' : o.core ? 'core' : 'rot';
    const sug = () => Contract.r1(Contract.boSuggest(p, my, { salary: o.salary || 1, end: Contract.addYears(Contract.seasonEnd(my), o.years || 1) }));
    if (this._preProt === p.id && canProt && !prev) { o.prot = true; o.core = false; }
    const canCore = p.free || mode !== 'renew' || (p.level || 'first') === 'first';   // 핵심 플랜은 1군 선수만 (0.4.0: 2군 · 아카데미에 핵심 플랜을 걸어 바이아웃을 막는 꼼수 — 2군 유망주는 유망주 보호로)
    if (!canCore && o.core) { o.core = false; if (!o.prot && !o.buyout) o.buyout = sug(); }   // 계약 현황의 '보호 계약' 버튼으로 열면 유망주 보호를 미리 고른다
    this._preProt = null;
    if (!o.core && !o.prot && !o.buyout) o.buyout = sug();

    document.querySelectorAll('.ng-back, .nx-back').forEach(x => x.remove());
    const back = document.createElement('div'); back.className = 'nx-back';
    const title = { renew: '재계약 협상', fa: 'FA 계약 협상', transfer: '바이아웃 영입 · 개인 조건', pre: '사전 계약 협상' }[mode] || '계약 협상';
    const bid = mode === 'transfer' ? Transfer.open$(p.id) : null;
    const st = mode === 'renew' && typeof Persona !== 'undefined' ? Persona.stance(p, my) : null;
    const STK = { early: ['조기 재계약 의향', 'good'], cond: ['조건부 잔류', 'warn'], market: ['시장 평가 원함', 'warn'], leave: ['떠날 생각', 'bad'], retire: ['은퇴 고민', 'bad'] };
    back.innerHTML = `
      <div class="nx" role="dialog" aria-modal="true" style="--c:${t.color || '#3a4a6a'}">
        <header class="nx-hd">
          <div class="nx-pl">${G.face(p, 'nx-ph')}<div><b>${G.ovr(p, 'lg')}${esc(p.name)}</b><span>${G.pos(p.role, true)} · ${p.age || '-'}세 · ${esc(p.free ? 'FA' : t.short)} · ${esc(Squad.LV[tier] || '1군')}</span></div></div>
          <div class="nx-title"><small>${esc(my.name)}</small><b>${title}</b>${mode === 'pre' && cur ? `<span>${esc(t.short)} 계약이 끝나는 ${esc(Fmt.dayLabel(cur.end))} 다음 날 합류 · 지금 팀 연봉 ${M(cur.salary)} 원</span>` : bid ? `<span>합의하면 ${esc(t.short)}에 바이아웃 ${M(bid.fee)} 원 지급</span>` : cur ? `<span>현재 ${M(cur.salary)} 원 · ${esc(Contract.label(cur))}까지 · ${esc(Contract.clauseText ? Contract.clauseText(cur) : '')}</span>` : '<span>현재 계약 없음</span>'}</div>
          <div class="nx-ag"><i class="nx-av">${esc(A.name.slice(0, 1))}</i><div><b>${esc(A.name)}</b><span>${esc(A.agency)} · <em class="nx-kind ${A.kind}">${K[0]}</em></span></div>
            <div class="nx-pat"><small>인내심</small><div class="nx-pips"></div></div></div>
          <button class="nx-x" aria-label="닫기">×</button>
        </header>
        <div class="nx-body">
          <section class="nx-terms">
            <div class="nx-th"><h3>계약 조건</h3>${st && STK[st.k] ? `<em class="nx-stance ${STK[st.k][1]}" title="${esc(st.why.join(', '))}">${STK[st.k][0]}</em>` : ''}<div class="nx-mood"></div></div>
            <div class="nx-head"><span>항목</span><span>우리 제안</span><span>에이전트 요구</span></div>
            <div class="nx-rows"></div>
            <div class="nx-fin"></div>
          </section>
          <section class="nx-talk">
            <div class="nx-log"></div>
            <div class="nx-offers"></div>
            <div class="nx-ctr"></div>
            <div class="nx-qs"></div>
            <div class="nx-pitch"></div>
          </section>
        </div>
        <footer class="nx-ft"><div class="nx-note"></div><button class="btn-ghost nx-quit">협상 종료</button><button class="btn-primary nx-send">제안하기</button></footer>
      </div>`;
    document.body.appendChild(back);
    const $b = s => back.querySelector(s);

    const mul = () => o.prot && typeof Prospect !== 'undefined' ? Prospect.RAISE : 1;
    const known = k => k === 'salary' || k === 'years' || k === 'promise' || S.asked[k === 'option' ? 'years' : k] || (k === 'option' && S.rounds > 0);
    const reqText = {
      salary: () => !S.ask ? '<small>대화가 열리면 알 수 있습니다</small>' : `${M(this.needSalary ? this.needSalary(p, S, { ...o, buyout: o.core || o.prot ? null : o.buyout }) : Contract.r1(S.ask * mul()))} 원 <small>지금 조건 기준 · 다른 조건을 맞추면 내려갑니다</small>${st && st.k === 'cond' && st.cond && st.cond.salary ? ` <small>잔류 조건 ${M(st.cond.salary)} 원 이상</small>` : ''}${mul() > 1 ? ' <small>보호 +10%</small>' : ''}`,
      years: () => `${Math.min(maxY, W.years)}년${maxY < 3 ? ` <small>입대 기한까지 최대 ${maxY}년</small>` : ''}`,
      option: () => known('option') ? ({ player: '+1년 선수 옵션 원함', any: '상관없음', none: '구단 옵션은 피하고 싶음' })[W.opt] : '<small>기간을 물어보면 알 수 있습니다</small>',
      promise: () => W.role === 'starter' && W.s >= 65 ? (st && st.cond && st.cond.promise ? '<b class="must">주전 보장 필수</b>' : '주전 보장 원함') : '상관없음',
      kind: () => '바이아웃이 낮을수록 선호',
      signing: () => '<small>있으면 연봉 부담을 덜 수 있습니다</small>',
      bonus: () => '<small>조건을 이루면 연봉의 비율만큼 지급 · 클수록 만족</small>',
    };
    const okOf = {
      salary: () => (this.needSalary ? o.salary >= this.needSalary(p, S, { ...o, buyout: o.core || o.prot ? null : o.buyout }) - .05 : o.salary + (o.signing || 0) / o.years >= S.ask * mul() * .97) && !(st && st.k === 'cond' && st.cond && st.cond.salary && o.salary < st.cond.salary),
      years: () => o.years === Math.min(maxY, W.years),
      option: () => known('option') ? !((W.opt === 'player' && o.option !== 'player') || (o.option === 'team' && W.opt !== 'any')) : null,
      promise: () => !(W.role === 'starter' && W.s >= 65 && o.promise !== 'starter'),
    };
    const seg = (k, list) => `<div class="nx-seg" data-k="${k}">${list.map(([v, l, dis]) => `<button type="button" data-v="${v}" class="${String(o[k] ?? '') === String(v) ? 'on' : ''}" ${dis ? 'disabled' : ''}>${l}</button>`).join('')}</div>`;
    const num = (k, step, min) => `<div class="nx-num" data-k="${k}"><button type="button" data-d="${-step * 10}">−</button><button type="button" data-d="${-step}">‹</button><input type="number" step="any" min="${min}" value="${(+o[k] || 0).toFixed(1)}"><button type="button" data-d="${step}">›</button><button type="button" data-d="${step * 10}">+</button></div>`;
    const stars = k => { if (!S.asked.top) return ''; const v = { salary: W.w.money, promise: W.w.play }[k]; return v == null ? '' : `<i class="nx-imp" title="선수가 중요하게 보는 정도">${'★'.repeat(v >= .45 ? 3 : v >= .3 ? 2 : 1)}</i>`; };
    const row = (k, label, ctl) => { const ok = okOf[k] ? okOf[k]() : undefined; return `<div class="nx-row ${ok === true ? 'ok' : ok === false ? 'no' : ''}" data-row="${k}"><div class="nx-k">${label}${stars(k)}</div><div class="nx-ctl">${ctl}</div><div class="nx-req">${ok === true ? '<i class="nx-chk">✓</i>' : ok === false ? '<i class="nx-chk x">!</i>' : '<i class="nx-chk q">·</i>'}<span>${reqText[k]()}</span></div></div>`; };

    const drawRows = () => {
      const over = !!(S.done || S.cool);
      $b('.nx-rows').innerHTML = [
        row('salary', '연봉 <small>억 원 / 년</small>', num('salary', .1, .05) + `<div class="nx-quick"><button type="button" data-q="ask">요구액</button><button type="button" data-q="95">−5%</button><button type="button" data-q="90">−10%</button></div>`),
        row('years', '계약 기간', seg('years', [1, 2, 3].map(y => [y, y + '년', y > maxY]))),
        row('option', '+1년 옵션', seg('option', [['', '없음'], ['player', '선수 옵션'], ['team', '구단 옵션']])),
        row('promise', '팀 내 역할', seg('promise', [['none', ROLE_ASK.none], ['rotation', ROLE_ASK.rotation], ['starter', ROLE_ASK.starter]])),
        row('kind', '계약 종류', `<div class="nx-seg" data-k="kind">${[...(canCore ? [['core', '핵심 플랜']] : []), ['rot', '로테이션 · 바이아웃'], ...(canProt ? [['prot', '유망주 보호']] : [])].map(([v, l]) => `<button type="button" data-v="${v}" class="${kind() === v ? 'on' : ''}">${l}</button>`).join('')}</div>`
          + `<div class="nx-kind-note">${!canCore && kind() === 'rot' ? '<small>핵심 플랜은 1군 선수만 맺을 수 있습니다' + (canProt ? ' · 유망주는 유망주 보호로 지키세요' : '') + '</small> ' : ''}${kind() === 'core' ? '바이아웃 없음 — 다른 구단이 데려갈 수 없습니다 (1군에서 빠져 두 달이 지나면 선수가 바이아웃 조항을 요구합니다)' : kind() === 'prot' ? '고액 보호 바이아웃 (요구 연봉 +10%, 팀당 2명)' : `바이아웃 ${num('buyout', .5, .5)}<small>권장 ${M(sug())} 원</small>`}</div>`),
        row('signing', '계약금 <small>억 원</small>', num('signing', .5, 0)),
        row('bonus', '성과 보너스', `<div class="nx-chips">${Object.entries(Contract.BONUS).map(([k, l]) => `<button type="button" data-b="${k}" class="${o.bonus.includes(k) ? 'on' : ''}" title="조건을 이루면 연봉의 ${typeof Bonus !== 'undefined' ? Math.round(Bonus.RATE[k] * 100) : 0}%를 지급합니다">${l}${typeof Bonus !== 'undefined' ? ` <small>${Math.round(Bonus.RATE[k] * 100)}% · ${Player.money(Bonus.amount(o.salary, k))}</small>` : ''}</button>`).join('')}</div>`),
      ].join('');
      back.querySelectorAll('.nx-rows button, .nx-rows input').forEach(x => { x.disabled = x.disabled || over; });
    };
    const drawMood = () => {
      const over = S.done || S.cool;
      let lab, cls, w;
      if (S.refused) { lab = '대화 거절'; cls = 'bad'; w = 0; }
      else if (S.cool) { lab = '결렬'; cls = 'bad'; w = 0; }
      else if (S.done && S.deal) { lab = '합의'; cls = 'good'; w = 100; }
      else { const R = this.judge(p, S, { ...o, buyout: o.core || o.prot ? null : o.buyout }), r = R.u / R.need; w = Math.max(4, Math.min(100, (r - .6) / .4 * 100)); [lab, cls] = r >= 1 ? ['받아들일 만함', 'good'] : r >= .93 ? ['조금 모자람', 'warn'] : r >= .8 ? ['차이가 큼', 'warn'] : ['어림없음', 'bad']; }
      $b('.nx-mood').innerHTML = `<small>에이전트 반응</small><div class="nx-meter ${cls}"><i style="width:${w}%"></i></div><b class="${cls}">${lab}</b>`;
      void over;
    };
    const drawFin = () => {
      // 다른 선수에게 이미 걸어 둔 약속(합의 후 사인 대기 · 답을 기다리는 제안)도 예산에서 뺀다 — 예전엔 사인 전 연봉이 빠지지 않아 예산보다 많이 약속할 수 있었다
      let held = 0, heldN = 0;
      Object.values(Contract.st().neg || {}).forEach(T => { if (!T || T.pid === p.id || T.signed || T.lapsed || T.cool || T.refused) return; const d = Neg.held(T) ? T.deal : T.pending && !T.done ? T.bid : null; if (!d || !d.salary) return; const now = T.mode === 'renew' ? ((Contract.rec && Contract.rec(T.pid)) || {}).salary || 0 : 0; const add = Math.max(0, d.salary - now); if (add) { held += add; heldN++; } });
      const room = Club.wageRoom(my) + (mode === 'renew' && cur ? cur.salary : 0) - held, left = room - (o.salary || 0);
      let tax = '';
      if (my.league === 'LCK' && Club.tax) { const a = Club.tax(my), b2 = Club.tax(my, { pid: p.id, salary: o.salary || 0 }); tax = `<div><small>균형 지출 부담금</small><b>${M(b2.tax)}</b><em class="${b2.tax > a.tax ? 'neg' : ''}">${b2.tax > a.tax ? '+' + M(b2.tax - a.tax) : '변화 없음'}</em></div>`; }
      const total = (o.salary || 0) * o.years + (o.signing || 0);
      $b('.nx-fin').innerHTML = `<div><small>연봉 예산 여유 (제안 후)</small><b class="${left < 0 ? 'neg' : ''}">${left < 0 ? '−' : ''}${M(Math.abs(left))}</b><em>${[cur && mode === 'renew' ? `지금 연봉 ${M(cur.salary)}` : '', heldN ? `협상 중 ${heldN}건 ${M(held)} 반영` : ''].filter(Boolean).join(' · ')}</em></div>${tax}<div><small>총 계약 규모</small><b>${M(Contract.r1(total))}</b><em>${o.years}년${o.signing ? ` · 계약금 ${M(o.signing)}` : ''}</em></div>`;
    };
    const drawTalk = () => {
      const log = $b('.nx-log');
      log.innerHTML = S.log.map(m => `<div class="nx-say ${m.who === 'me' ? 'm' : 'a'}">${m.who === 'me' ? '' : `<i class="nx-av sm">${esc(A.name.slice(0, 1))}</i>`}<p>${esc(m.text).replace(/\n/g, '<br>')}</p></div>`).join('');
      log.scrollTop = 1e6;
      const over = S.done || S.cool;
      // 받은 제안 (FA · 사전 계약): 에이전트 성격에 따라 보이는 정도가 다르다 — 강경: 구단 · 연봉 / 무난: 수 · 대략 최고액 / 우호: 수만
      if (mode === 'fa' || mode === 'pre') {
        const RL = ((typeof Market !== 'undefined' && Market.fa()[p.id]) || []).map(x => ({ t: App.db.teams.find(y => y.id === x.team), v: Contract.r1(Market.pay(p, x)) })).filter(x => x.t).sort((a, b) => b.v - a.v);
        const dl = (typeof Market !== 'undefined' && Market.dls()[p.id]) || null;
        $b('.nx-offers').innerHTML = RL.length || S.pending ? `<div class="nx-of"><small>이 선수가 받은 제안${dl ? ` · 결정 ${esc(Fmt.dayLabel(dl))}` : ''}</small>
          ${A.kind === 'tough' ? RL.map(x => `<span>${G.team(x.t, 'xs')} ${esc(x.t.short)} <b>${M(x.v)}</b></span>`).join('') : !RL.length ? '<span>다른 구단 제안은 아직 없습니다</span>' : A.kind === 'normal' ? `<span>${RL.length}개 구단 · 최고 <b>${M(Math.max(1, Math.round(RL[0].v)))}</b> 안팎</span>` : `<span>${RL.length}개 구단에서 제안 <small>(금액은 말하지 않습니다)</small></span>`}
          ${S.pending ? `<span class="me">우리 제안 <b>${M((S.bid || {}).salary || 0)}</b> · 검토 중</span>` : ''}</div>` : '';
      }
      // 에이전트 역제안 (A안: 선수가 원하는 조건표 · B안: 우리 조건 그대로 + 필요한 연봉)
      const sheet = x => [`연봉 <b>${M(x.salary)}</b>`, `${x.years}년${x.option ? ' + ' + esc(Contract.OPT[x.option]) : ''}`, x.promise && x.promise !== 'none' ? esc(Contract.PROMISE[x.promise]) : '', x.prot ? '유망주 보호' : x.core ? '핵심 플랜' : x.buyout ? `바이아웃 ${M(x.buyout)}` : '', x.signing ? `계약금 ${M(x.signing)}` : ''].filter(Boolean).join(' · ');
      $b('.nx-ctr').innerHTML = S.counter && !over && !S.pending ? `<div class="nx-cc"><small>에이전트 역제안</small>
        <div class="nx-cc-r"><span><em>A안</em>${sheet(S.counter)}</span><button type="button" class="btn-primary btn-sm" data-cc="a">이 조건으로 제안</button><button type="button" class="btn-ghost btn-sm" data-ccl="a">불러오기</button></div>
        ${S.counterB ? `<div class="nx-cc-r"><span><em>B안</em>${sheet(S.counterB)}</span><button type="button" class="btn-primary btn-sm" data-cc="b">이 조건으로 제안</button><button type="button" class="btn-ghost btn-sm" data-ccl="b">불러오기</button></div>` : ''}</div>` : '';
      // 비전 제시: 협상마다 두 번까지 (대화를 거절한 우승 지향 선수에게도)
      const PT = this.Pitch, used = S.pitches || {}, nUsed = Object.keys(used).length, canPitch = PT && !S.cool && !(S.done && !S.refused) && !S.pending && (!S.refused || S.refused === 'win');
      $b('.nx-pitch').innerHTML = canPitch ? `<details class="nx-pt" ${this._ptOpen || S.refused ? 'open' : ''}><summary>비전 제시 <small>${2 - nUsed}번 남음 · 선수 성향에 맞는 약속일수록 효과가 큽니다</small></summary>
        <div class="nx-pt-list">${PT.cards(p, S.mode).map(c => { const u = used[c.k]; return `<button type="button" data-pitch="${c.k}" ${u || nUsed >= 2 ? 'disabled' : ''} class="${u ? (u.ok ? 'ok' : 'no') : ''}"><b>${esc(c.label)}</b><small>${esc(c.sub)}</small><i>설득력 ${'●'.repeat(Math.max(1, Math.round(c.cred * 3)))}${'○'.repeat(3 - Math.max(1, Math.round(c.cred * 3)))}${u ? (u.ok ? ' · 통했다' : ' · 안 통했다') : ''}</i></button>`; }).join('')}</div></details>` : '';
      { const dt = $b('.nx-pt'); if (dt) dt.ontoggle = () => { this._ptOpen = dt.open; }; }
      $b('.nx-qs').innerHTML = over || S.pending ? '' : this.QUESTIONS.filter(([k]) => !S.asked[k]).map(([k, l]) => `<button type="button" data-ask="${k}">${l}</button>`).join('');
      $b('.nx-pips').innerHTML = Array.from({ length: S.max }, (_, i) => `<i class="${i < S.patience ? 'on' : ''}"></i>`).join('');
    };
    const drawFoot = () => {
      const send = $b('.nx-send'), note = $b('.nx-note');
      if (this.held(S)) { send.textContent = '계약서에 사인'; send.disabled = false; send.dataset.sign = '1'; note.innerHTML = `합의했습니다 · <b>${S.hold.replace(/-/g, '.')}</b>까지 사인하지 않으면 무효가 됩니다`; return; }
      delete send.dataset.sign; send.textContent = '제안하기';
      send.disabled = !!(S.done || S.cool || S.refused);
      note.innerHTML = S.refused ? '선수 측이 지금은 협상하지 않겠다고 합니다' : S.cool ? `협상이 결렬됐습니다 · ${S.cool.replace(/-/g, '.')}부터 다시 협상할 수 있습니다` : S.pending ? `다른 팀 제안과 함께 검토 중 · <b>${Fmt.dayLabel(Market.deadline(p))}</b> 결정 — 조건을 올려 다시 제안할 수 있습니다` : S.done ? '협상이 끝났습니다' : `제안 ${S.rounds}회 · 인내심이 바닥나면 7일 동안 다시 협상할 수 없습니다`;
    };
    const draw = () => { drawRows(); drawMood(); drawFin(); drawTalk(); drawFoot(); };

    // 입력
    const setNum = (k, v) => { o[k] = Math.max(k === 'signing' ? 0 : k === 'buyout' ? .5 : .05, Contract.r1(v)); };
    back.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      const sg = b.closest('.nx-seg'), nm = b.closest('.nx-num');
      if (sg && b.dataset.v != null) {
        const k = sg.dataset.k, v = b.dataset.v;
        if (k === 'kind') { o.core = v === 'core'; o.prot = v === 'prot'; if (v === 'rot' && !o.buyout) o.buyout = sug(); }
        else if (k === 'years') o.years = +v; else if (k === 'option') o.option = v || null; else o[k] = v;
        draw(); return;
      }
      if (nm && b.dataset.d) { const k = nm.dataset.k; setNum(k, (+o[k] || 0) + +b.dataset.d); draw(); return; }
      if (b.dataset.q) { const a = S.ask * mul(); o.salary = Contract.r1(b.dataset.q === 'ask' ? a : a * +b.dataset.q / 100); draw(); return; }
      if (b.dataset.b) { const i = o.bonus.indexOf(b.dataset.b); if (i >= 0) o.bonus.splice(i, 1); else o.bonus.push(b.dataset.b); draw(); return; }
      if (b.dataset.ask) { this.answer(p, S, b.dataset.ask); draw(); return; }
      if (b.dataset.cc || b.dataset.ccl) { const x = (b.dataset.cc || b.dataset.ccl) === 'a' ? S.counter : S.counterB; if (!x) return; Object.assign(o, { ...x, bonus: [...(x.bonus || [])] }); if (b.dataset.cc) { $b('.nx-send').click(); return; } draw(); return; }
      if (b.dataset.pitch) {
        const wasRefused = !!S.refused, ok = this.Pitch.pitch(p, S, b.dataset.pitch);
        if (ok && wasRefused) { this.pitchReopen(p); back.remove(); document.removeEventListener('keydown', onKey); return this.table(p, t, mode); }   // 대화가 열렸다: 새 협상으로
        draw(); return;
      }
    });
    back.addEventListener('change', e => { const nm = e.target.closest('.nx-num'); if (nm) { setNum(nm.dataset.k, +e.target.value || 0); draw(); } });
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); Router.go(Router.current()); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    $b('.nx-x').onclick = close; $b('.nx-quit').onclick = close;
    $b('.nx-send').onclick = () => {
      if ($b('.nx-send').dataset.sign) { if (this.finish(p, t, S, mode)) close(); else draw(); return; }
      const offer = { prot: !!o.prot, salary: Contract.r1(o.salary || 0), years: o.years, option: o.option || null, signing: Contract.r1(o.signing || 0), promise: o.promise || 'none', core: !!o.core, buyout: o.core || o.prot ? null : (o.buyout || null), bonus: [...o.bonus] };
      if (offer.salary <= 0) { UI.toast('연봉을 입력하세요'); return; }
      this.offer(p, S, offer); draw();
    };
    draw();
    requestAnimationFrame(() => back.classList.add('on'));
  };
})();
