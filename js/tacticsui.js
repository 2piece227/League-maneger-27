// 전술 화면 (개편): 핵심 세 가지만 고르고, 자세한 지시는 '세부 설정'에 접어 둔다.
//   1) 승리 공식 — 카드 하나가 팀 지시 6가지(교전 · 오브젝트 · 운영 구도 · 공략 라인 · 한타 목표 · 시야)와 포지션별 지시를 한 번에 채운다
//   2) 핵심 선수 — 그 선수 라인을 공략 라인으로 (정글이 그쪽부터 간다)
//   3) 공격성 — 신중 · 보통 · 적극
//   경기 엔진은 예전과 같은 T.team · T.ins · T.roles를 읽는다. 세부 설정을 직접 고치면 T.plan.custom = true (승리 공식을 다시 고르면 초기화)
Object.assign(Draft, {
  WIN: {
    early: { n: '초반 굴리기', d: '15분 안에 라인과 정글에서 격차를 벌린다. 다이브와 갱킹이 잦다.', team: 'early', ins: { obj: 'top', setup: '14', target: 'carry', vision: 'deep' }, roles: { TOP: 'press', JGL: 'gank', MID: 'roam', BOT: 'press', SUP: 'roam' }, fit: c => c.early * 1.25 },
    drag: { n: '드래곤 한타', d: '드래곤마다 다섯이 모여 한타를 연다. 앞라인부터 무너뜨린다.', team: 'fight', ins: { obj: 'drag', setup: 'five', target: 'front', vision: 'norm' }, roles: { TOP: 'skirm', JGL: 'obj', MID: 'join', BOT: 'join', SUP: 'vision' }, fit: c => (c.fight * .6 + c.engage * .5) * 1.15 },
    pick: { n: '끊어 먹기', d: '깊은 시야로 혼자 다니는 적을 잡아 굴린다. 상대 딜러를 노린다.', team: 'snow', ins: { obj: 'drag', setup: '14', target: 'carry', vision: 'deep' }, roles: { TOP: 'skirm', JGL: 'gank', MID: 'roam', BOT: 'join', SUP: 'roam' }, fit: c => (c.early * .55 + c.pick * .55) * 1.1 },
    split: { n: '스플릿 운영', d: '탑이 사이드를 흔들고, 나머지는 반대편 오브젝트를 노린다.', team: 'bal', ins: { obj: 'top', setup: '131', target: 'front', vision: 'norm' }, roles: { TOP: 'split', JGL: 'obj', MID: 'join', BOT: 'safe', SUP: 'vision' }, fit: (c, ts) => (ts ? ts.split : .3) * 1.05 + c.late * .15 },
    late: { n: '버티고 후반', d: '라인을 지키며 성장해 3코어 이후 한타로 이긴다. 우리 딜러를 지킨다.', team: 'late', ins: { obj: 'bal', setup: 'five', target: 'peel', vision: 'home' }, roles: { TOP: 'hold', JGL: 'farm', MID: 'farm', BOT: 'safe', SUP: 'protect' }, fit: c => c.late * 1.2 - c.early * .35 + .15 },
  },
  AGGR: [['safe', '신중', '유리할 때만 싸운다'], ['norm', '보통', '상황을 보고 싸운다'], ['aggr', '적극', '조금 불리해도 먼저 건다']],
  LANE: { TOP: 'top', MID: 'mid', BOT: 'bot', SUP: 'bot', JGL: 'none' },
  winFits(S, k) {
    const c = Style.comp(S.picks[k].map(x => x.c)), top = S.picks[k].find(x => x.role === 'TOP'), ts = top ? Style.of(top.c) : null;
    return Object.fromEntries(Object.entries(this.WIN).map(([id, w]) => [id, this.pct(w.fit(c, ts))]));
  },
  // 핵심 3가지 → 엔진이 읽는 전술
  applyPlan(S, k, P) {
    const W = this.WIN[P.win] || this.WIN.drag, ins = { ...W.ins, aggr: P.aggr || 'norm', focus: 'none' }, roles = { ...W.roles };
    const r = P.key && (S.picks[k].find(x => x.pid === P.key) || {}).role;
    if (r === 'JGL') roles.JGL = P.win === 'late' ? 'farm' : P.win === 'early' || P.win === 'pick' ? 'invade' : 'obj';
    else if (r) { ins.focus = this.LANE[r]; if (r !== 'SUP' && P.win === 'early') roles[r] = 'press'; if (r === 'BOT' && P.win !== 'early') roles.SUP = 'protect'; }
    return { team: W.team, ins, roles, plan: { ...P, custom: false } };
  },
  // 코치 추천: 적합도 1위 승리 공식 (역량이 낮으면 가끔 2위) · 숙련이 가장 높은 선수 · 조합에 맞는 공격성
  recPlan(S, k) {
    const f = Object.entries(this.winFits(S, k)).sort((a, b) => b[1] - a[1]), r20 = this.coachR(S, k) / 20;
    const win = (G.rand(S.id + 'win' + k, 'tac') < (1 - r20) * .5 && f[1] ? f[1] : f[0])[0];
    const pl = this.plan(S, k), c = Style.comp(S.picks[k].map(x => x.c));
    let key = null;
    if (pl && pl.focus) { const r = { top: 'TOP', mid: 'MID', bot: 'BOT' }[pl.focus], x = S.picks[k].find(y => y.role === r); key = x && x.pid; }   // 라커룸에서 정한 공략 라인
    if (!key) key = (S.picks[k].filter(x => x.pid && x.role !== 'SUP').map(x => { const p = Player.find(x.pid)?.p, m = this.mast(p, x.c); return { pid: x.pid, v: m.m + (m.sig ? 5 : 0) + (p ? (p.ovr || 70) / 10 : 0) }; }).sort((a, b) => b.v - a.v)[0] || {}).pid || null;
    const aggr = c.early > .55 ? 'aggr' : c.late > .55 && c.early < .45 ? 'safe' : 'norm';
    return { win, key, aggr };
  },
  tacLine(S, k, P) {   // 코치 한 줄: 이 승리 공식이 왜 맞는지 / 왜 무리인지
    const fit = this.winFits(S, k)[P.win], W = this.WIN[P.win], who = P.key && Player.find(P.key)?.p;
    const base = fit >= 60 ? `'${W.n}'은(는) 이 조합과 잘 맞습니다.` : fit >= 42 ? `'${W.n}'도 가능하지만 조합이 딱 맞지는 않습니다.` : `'${W.n}'은(는) 이 조합으로는 무리입니다. 다른 공식을 권합니다.`;
    return base.replace('은(는)', this.J(W.n, '은', '는')) + (who ? ` ${UI.esc(who.name)} 선수를 중심으로 풀겠습니다.` : '');
  },
});

(() => {
  const init0 = Draft.initTactics;
  Draft.initTactics = function (S) {
    init0.call(this, S);
    if (!S.us) return;
    S.recPlan = this.recPlan(S, S.us); S.rec = this.applyPlan(S, S.us, S.recPlan);
    S.tactics[S.us] = JSON.parse(JSON.stringify(S.rec));
  };
})();

Object.assign(Draft, {
  tacticsView(el, S) {
    clearInterval(this._tick); clearTimeout(this._ai);
    const us = S.us, opp = us === 'B' ? 'R' : 'B', my = this.side(S, us), ot = this.side(S, opp), ready = S.phase === 'ready';
    let T = S.tactics[us];
    if (!T.plan) { S.recPlan ||= this.recPlan(S, us); const keep = { ...T }; T = S.tactics[us] = { ...this.applyPlan(S, us, S.recPlan), ...(keep.team ? { team: keep.team, ins: this.insOf(keep), roles: keep.roles } : {}) }; T.plan.custom = !!keep.team; }   // 예전 저장
    if (!S.rec || !S.rec.plan) { S.recPlan ||= this.recPlan(S, us); S.rec = this.applyPlan(S, us, S.recPlan); }
    T.ins = this.insOf(T); const I = T.ins, R = this.insOf(S.rec), P = T.plan, RP = S.rec.plan;
    const played = (S.series.games.find(x => x.game === S.game) || {}).result || null, lock = ready || !!played;
    const sc = Season.seriesScore(S.series), fits = this.winFits(S, us), ct = this.coach(my);
    const mine = S.picks[us].slice().sort((a, b) => G.ROLES.indexOf(a.role) - G.ROLES.indexOf(b.role));
    const star = on => on ? '<i class="t3-star" title="코치 추천">★</i>' : '';
    const card = x => { const ch = Champions.byId[x.c] || {}, p = Player.find(x.pid)?.p, ms = p ? this.mast(p, x.c) : { m: 0 }, off = !this.fits(x.c, x.role);
      return `<button class="t3-pc ${this._swap === x.role ? 'on' : ''} ${P.key === x.pid ? 'key' : ''} ${off ? 'off-role' : ''}" data-swap="${x.role}" ${lock ? 'disabled' : ''} style="background-image:url('${new URL(ch.splash || '', location.href).href}')">
        <span class="t3-pos">${G.pos(x.role)}${UI.esc(p ? p.name : '공석')}${P.key === x.pid ? '<em>핵심</em>' : ''}</span><b>${UI.esc(ch.name || x.c)}</b><small>${ms.m ? `숙련 ${ms.m}${ms.sig ? ' · SIG' : ''}` : '기록 없음'}${off ? ' · 주 포지션 아님' : ''}</small></button>`; };
    const cU = Style.comp(S.picks[us].map(x => x.c)), cO = Style.comp(S.picks[opp].map(x => x.c));
    const adv = this.advice(S, us);
    el.innerHTML = `
      <div class="d2 d3 dr-tac">
        <header class="d2-top">
          <div class="d2-tm">${G.team(this.side(S, 'B'), 'lg')}<b>${UI.esc(this.side(S, 'B').name)}</b><small>블루${us === 'B' ? ' · 우리' : ''}</small>${S.series.bo > 1 ? `<span class="d2-sc">${sc[this.side(S, 'B').id] || 0}</span>` : ''}</div>
          <div class="d2-mid"><div class="d2-ev">${S.series.bo > 1 ? UI.esc(Season.tag(S.series, S.game)) : '단판'}</div><div class="d2-ph"><span>전술 회의</span></div></div>
          <div class="d2-tm r">${S.series.bo > 1 ? `<span class="d2-sc">${sc[this.side(S, 'R').id] || 0}</span>` : ''}<small>${us === 'R' ? '우리 · ' : ''}레드</small><b>${UI.esc(this.side(S, 'R').name)}</b>${G.team(this.side(S, 'R'), 'lg')}</div>
        </header>
        <main class="t3-main">
          <section class="t3-left dr-tac-top">
            <h4>${UI.esc(my.short)} 조합 <small>${lock ? '' : '두 장을 눌러 서로 바꾸기'}</small></h4>
            ${mine.map(card).join('')}
          </section>
          <section class="t3-center">
            <div class="t3-step"><h3><i>1</i>승리 공식 <small>이 경기를 어떻게 이길지 하나만 고르세요</small></h3>
              <div class="t3-wins">${Object.entries(this.WIN).sort((a, b) => fits[b[0]] - fits[a[0]]).map(([id, w]) => `<button class="t3-win ${P.win === id ? 'on' : ''} ${fits[id] < 42 ? 'bad' : ''}" data-win="${id}" ${lock ? 'disabled' : ''}>
                <b>${w.n}${star(RP.win === id)}</b><p>${w.d}</p><div class="t3-fit"><span>조합 적합</span><div><i style="width:${fits[id]}%"></i></div><em>${fits[id] >= 60 ? '잘 맞음' : fits[id] >= 42 ? '보통' : '무리'}</em></div></button>`).join('')}</div></div>
            <div class="t3-row2">
              <div class="t3-step"><h3><i>2</i>핵심 선수 <small>정글 동선과 공략 라인이 이 선수 쪽으로</small></h3>
                <div class="t3-keys">${mine.map(x => { const p = Player.find(x.pid)?.p; return p ? `<button class="${P.key === x.pid ? 'on' : ''}" data-key="${x.pid}" ${lock ? 'disabled' : ''}>${G.pos(x.role)}${UI.esc(p.name)}${star(RP.key === x.pid)}</button>` : ''; }).join('')}</div></div>
              <div class="t3-step"><h3><i>3</i>공격성</h3>
                <div class="seg t3-aggr">${this.AGGR.map(([v, n, d]) => `<button class="${I.aggr === v ? 'on' : ''}" data-aggr="${v}" title="${d}" ${lock ? 'disabled' : ''}>${n}${star(RP.aggr === v)}</button>`).join('')}</div></div>
            </div>
            <details class="t3-detail" ${this._detailOpen ? 'open' : ''}><summary>세부 설정 <small>${P.custom ? '직접 바꾼 내용이 있습니다 · 승리 공식을 다시 고르면 초기화' : '승리 공식이 채워 둔 값입니다. 필요할 때만 바꾸세요'}</small></summary>
              <div class="dr-ins">${Object.entries(this.INS).map(([key, [label, opts]]) => `<div class="dr-ins-row"><span>${label}</span><div class="seg">${opts.map(([v, n, d]) => `<button class="${I[key] === v ? 'on' : ''}" data-ins="${key}" data-v="${v}" title="${UI.esc(d || '')}" ${lock ? 'disabled' : ''}>${n}${star(R[key] === v)}</button>`).join('')}</div></div>`).join('')}</div>
              <div class="dr-rt">${G.ROLES.map(r => { const x = S.picks[us].find(y => y.role === r), p = x && Player.find(x.pid)?.p; return `<div class="dr-rt-row"><div class="dr-rt-who">${G.pos(r)}<b>${p ? UI.esc(p.name) : '공석'}</b></div><div class="dr-rt-opts">${this.ROLE_TAC[r].map(([id, n]) => `<button class="dr-opt sm ${T.roles[r] === id ? 'on' : ''}" data-role="${r}" data-v="${id}" ${lock ? 'disabled' : ''}>${n}${star(S.rec.roles[r] === id)}</button>`).join('')}</div></div>`; }).join('')}</div>
            </details>
          </section>
          <aside class="t3-right">
            <div class="d2-ch-h">${ct.p ? G.face(ct.p, 'pl-ph') : '<div class="pl-ph pl-ph-empty">?</div>'}<div><b>${UI.esc(ct.name)} 코치</b><small>밴픽 ${ct.r}/20 · ${this.grade(ct.r)}</small></div></div>
            <div class="t3-coach dr-advice">
              <p class="t3-say">${this.tacLine(S, us, P)}</p>
              ${adv.map(([t, x]) => `<p class="adv ${t}">${UI.esc(x)}</p>`).join('')}
            </div>
            <div class="t3-cmp"><h5>조합 비교 <span><i class="u"></i>${UI.esc(my.short)} <i class="o"></i>${UI.esc(ot.short)}</span></h5>
              ${Object.entries(Style.DIMS).map(([d, l]) => `<div class="t3-dim"><span>${l}</span><div><i class="u" style="width:${Math.round(cU[d] * 100)}%"></i><i class="o" style="width:${Math.round(cO[d] * 100)}%"></i></div></div>`).join('')}</div>
            <div class="t3-opp"><h5>${UI.esc(ot.short)} 조합 <small>포지션은 경기 시작 때 공개</small></h5><div>${S.picks[opp].map(x => `<span title="${UI.esc((Champions.byId[x.c] || {}).name || '')}">${SoloQ.ic(x.c)}</span>`).join('')}</div>
              <div class="t3-bans">${[...S.bans[us], ...S.bans[opp]].map(c => SoloQ.ic(c, 'ban')).join('')}</div></div>
          </aside>
        </main>
        <footer class="t3-foot dr-tac-foot">
          <span class="cr-dim">${played ? `${S.game}${S.series.fixed ? '판' : '세트'}는 ${UI.esc(Schedule.team(played.win).short)} 승리로 끝났습니다 (${Sim.clock(played.t)} · 킬 ${played.kills.B}:${played.kills.R}).` : `★ 코치 추천 · ${UI.esc(my.short)} ${sc[my.id] || 0} : ${sc[ot.id] || 0} ${UI.esc(ot.short)}`}</span>
          ${ready ? (() => {
            const over = played && Season.seriesOver(S.series), real = S.official || S.scrim;
            if (over) return `<button class="btn-primary dr-done">${real ? '계속' : '밴픽 마치기'}</button>`;
            if (played) return `<button class="btn-primary dr-nextset">${S.game + 1}${S.series.fixed ? '판' : '세트'} 밴픽 →</button>`;
            return `<button class="btn-primary dr-watch">${S.game}세트 경기 시작</button>${MatchLock.on() ? '' : '<button class="btn-ghost dr-done">밴픽 마치기</button>'}`;
          })() : `<button class="btn-ghost dr-rec">코치 추천대로</button><button class="btn-primary dr-ok">전술 확정 · 경기 시작 ▶</button>`}
        </footer>
      </div>`;
    const dt = el.querySelector('.t3-detail'); if (dt) dt.ontoggle = () => { this._detailOpen = dt.open; };
    el.querySelector('.dr-tac').onclick = e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      const set = P2 => { S.tactics[us] = this.applyPlan(S, us, P2); };
      if (b.dataset.swap) {   // 픽창 스왑: 챔피언만 바꾼다 (선수 · 라인은 그대로)
        const r = b.dataset.swap;
        if (!this._swap) this._swap = r; else if (this._swap === r) this._swap = null;
        else { const PK = S.picks[us], a = PK.find(x => x.role === this._swap), c = PK.find(x => x.role === r); if (a && c) [a.c, c.c] = [c.c, a.c]; this._swap = null; if (!P.custom) set(P); }
      }
      else if (b.dataset.win) set({ ...P, win: b.dataset.win });
      else if (b.dataset.key) set({ ...P, key: b.dataset.key });
      else if (b.dataset.aggr) { if (P.custom) { T.ins = { ...I, aggr: b.dataset.aggr }; T.plan.aggr = b.dataset.aggr; } else set({ ...P, aggr: b.dataset.aggr }); }
      else if (b.dataset.ins) { T.ins = { ...I, [b.dataset.ins]: b.dataset.v }; T.plan.custom = true; if (b.dataset.ins === 'aggr') T.plan.aggr = b.dataset.v; }
      else if (b.dataset.role) { T.roles[b.dataset.role] = b.dataset.v; T.plan.custom = true; }
      else if (b.classList.contains('dr-rec')) S.tactics[us] = JSON.parse(JSON.stringify(S.rec));
      else if (b.classList.contains('dr-watch')) return Live.start(S);
      else if (b.classList.contains('dr-ok')) { if (!this.confirm(S)) return; return Live.start(S); }
      else if (b.classList.contains('dr-done')) { const real = S.official || S.scrim; App.state.draft = null; return real ? Router.go(S.official ? 'portal-overview' : 'training-scrims') : this.render(el); }
      else if (b.classList.contains('dr-nextset')) { const lost = played.win !== my.id; this.start({ opp: ot.id, side: lost ? 'B' : 'R', mode: S.mode0 || S.mode, bo: S.series.bo, key: S.official ? S.series.key : null, continueSeries: true }); return this.render(el); }
      else return;
      this.tacticsView(el, S);
    };
  },
});
