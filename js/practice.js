// 연습 챔피언 개편 + 개인 훈련 · 솔랭 순위 화면 개편
//   연습 챔피언: 기간 없이 바꿀 때까지 계속 (예전에는 7일마다 다시 지정해야 했다). 모든 챔피언 가능 (포지션 챔피언 먼저)
//   효과: 솔랭에서 연습 챔피언을 자주 하고, 연습 판은 숙련도 경험치를 더 준다 (집중 분야를 '챔피언 연습'으로 두면 더 많이) — 예전에는 솔랭 1판이 대회 1판의 1/80이라 체감이 없었다
//   화면: 개인 훈련은 선수별 카드(집중 분야 · 강도 · 연습 챔피언 숙련도 진행), 솔랭 순위는 위에 우리 선수 줄
const Practice = {
  SHARE: .55, SHARE_FOCUS: .75, XP: 3, XP_FOCUS: 5,
  focus(pid) { return ((App.state.individual || {})[pid] || {}).focus === 'champ'; },
  // 숙련도 진행 (다음 단계까지 %, 대략 며칠)
  info(pid, c) {
    const e = Mastery.pool(pid).find(x => x.c === c), stove = typeof Market !== 'undefined' && Market.stove(Clock.today());
    const per = (stove ? 6 : 3) * (this.focus(pid) ? this.SHARE_FOCUS * this.XP_FOCUS : this.SHARE * this.XP) * MasteryModel.SOLO_XP;
    if (!e) return { m: 0, next: 0, days: null, per };
    return { m: e.m, next: e.next || 0, days: e.m >= MasteryModel.MAX ? 0 : Math.max(1, Math.ceil((e.need || 0) / Math.max(.01, per))), per };
  },
  // 챔피언 고르기 창: 포지션 챔피언 → 나머지, 검색
  pick(p, done) {
    const cur = (SoloQ.practice()[p.id] || {}).c, mine = Object.fromEntries(Mastery.pool(p.id).map(e => [e.c, e.m]));
    const list = Champions.list.slice().sort((a, b) => (b.positions.includes(p.role) - a.positions.includes(p.role)) || (mine[b.id] || 0) - (mine[a.id] || 0) || a.name.localeCompare(b.name, 'ko'));
    const cell = c => `<button class="pc2-ch ${c.id === cur ? 'on' : ''} ${c.positions.includes(p.role) ? '' : 'off'}" data-c="${c.id}" data-n="${UI.esc(c.name)} ${UI.esc(c.nameEn || '')}"><img src="${c.icon}" alt="" loading="lazy"><b>${UI.esc(c.name)}</b>${mine[c.id] ? `<i class="${Mastery.tier(mine[c.id])}">${mine[c.id]}</i>` : ''}</button>`;
    UI.modal({ title: `${p.name} 연습 챔피언`, body: `<input class="ch-search pc2-q" type="search" placeholder="챔피언 검색"><p class="cr-dim pc2-note">${G.ROLE_KO[p.role] || ''} 챔피언이 먼저 나옵니다. 다른 포지션 챔피언도 연습할 수 있습니다. 숫자는 지금 숙련도.</p><div class="pc2-grid">${list.map(cell).join('')}</div>`,
      actions: [{ label: '닫기' }, ...(cur ? [{ label: '연습 그만두기', onClick: () => { SoloQ.setPractice(p.id, null); done && done(); } }] : [])] });
    const root = document.querySelector('#modal-root') || document;
    const q = root.querySelector('.pc2-q'); if (q) { q.oninput = () => { const v = q.value.trim().toLowerCase(); root.querySelectorAll('.pc2-ch').forEach(b => { b.style.display = !v || b.dataset.n.toLowerCase().includes(v) ? '' : 'none'; }); }; setTimeout(() => q.focus(), 50); }
    root.querySelectorAll('.pc2-ch').forEach(b => b.onclick = () => { SoloQ.setPractice(p.id, b.dataset.c); UI.toast(`${p.name} — ${Champions.byId[b.dataset.c].name} 연습을 시작합니다 (내일부터)`); document.querySelectorAll('#modal-root .modal-foot button')[0]?.click(); done && done(); });
  },
  // 연습 챔피언 칸 (아이콘 · 숙련도 · 진행)
  slot(p) {
    const x = SoloQ.practice()[p.id], c = x && Champions.byId[x.c];
    if (!c) return `<button class="pc2-slot empty" data-pick="${p.id}"><i>＋</i><span>연습 챔피언 정하기</span></button>`;
    const I = this.info(p.id, x.c);
    return `<button class="pc2-slot" data-pick="${p.id}"><img src="${c.icon}" alt=""><div><b>${UI.esc(c.name)} <i class="${Mastery.tier(I.m)}">${I.m}</i></b><div class="pc2-prog"><i style="width:${Math.round(I.next * 100)}%"></i></div><small>${x.from >= Clock.today() ? '내일부터 연습' : I.m >= MasteryModel.MAX ? '최고 숙련도' : `다음 단계까지 약 ${I.days}일${this.focus(p.id) ? ' · 집중 연습' : ''}`}</small></div></button>`;
  },
};
(() => {
  // 기간 없음: 지정한 다음 날부터 바꿀 때까지
  SoloQ.pracOn = function (pid, date) {
    const cur = this.practice()[pid], list = [...(this.practiceLog()[pid] || []), ...(cur ? [cur] : [])];
    for (let i = list.length - 1; i >= 0; i--) { const x = list[i]; if (date > x.from && (!x.to || date <= x.to)) return x.c; }
    return null;
  };
  SoloQ.pracDaysLeft = function (pid) { return this.practice()[pid] ? Infinity : 0; };
  // 솔랭 숙련도: 연습 판 비중 · 경험치 ↑
  Mastery.soloDay = function (today) {
    const stove = typeof Market !== 'undefined' && Market.stove(today), n = stove ? 6 : 3;
    App.db.teams.forEach(t => { const wide = Coach.has(t, 'pool-wide') ? 1.4 : 1; [...t.players, ...(t.cl || [])].forEach(p => {
      if (p.role === 'COACH' || p.free) return;
      if (typeof Away !== 'undefined' && Away.on && Away.on(p.id, today) && Away.on(p.id, today).kind === 'leave') return;   // 휴가 중
      const pc = SoloQ.pracOn(p.id, today), mains = this.mains(p), f = pc && Practice.focus(p.id);
      for (let i = 0; i < n; i++) { const x = G.rand(p.id + today, 'mxs' + i); if (pc && x < (f ? Practice.SHARE_FOCUS : Practice.SHARE)) this.addSolo(p.id, pc, (f ? Practice.XP_FOCUS : Practice.XP) * wide); else this.addSolo(p.id, this.wpick(mains, G.rand(p.id + today, 'mxw' + i)), wide); }
    }); });
  };

  // ---------- 개인 훈련 화면 ----------
  Training.individual = async function (el) {
    await Promise.all([Portal.ready, Mastery.load(), Champions.load()]);
    const t = Roster.team(), s = (App.state.individual ||= {}), auto = this.plan().auto;
    const ps = t.players.filter(p => p.role !== 'COACH');
    el.innerHTML = `
      <div class="cr-page pc2">
        <div class="card tr2-head"><div><h2>개인 훈련</h2><span>집중 분야 · 강도 · 연습 챔피언을 선수마다 정합니다. 연습 챔피언은 바꿀 때까지 계속 솔랭에서 연습합니다.</span></div>
          <button class="tr2-auto ${auto ? 'on' : ''}"><i></i>코치에게 맡기기</button></div>
        ${auto ? '<p class="pc2-auto">코치가 매주 월요일 선수별로 가장 약한 분야를 집중 훈련하고 컨디션에 맞춰 강도를 정합니다. 연습 챔피언은 직접 정할 수 있습니다.</p>' : ''}
        <div class="pc2-cards">${ps.map(p => {
          const cur = s[p.id] ||= { focus: this.FOCUS[Math.floor(G.rand(p.id, 'fc') * 4)][0], int: 'mid' }, st = Roster.status(p);
          return `<div class="card pc2-card" data-id="${p.id}">
            <div class="pc2-who">${G.face(p, 'pl-ph')}<div><b>${G.ovr(p)}${UI.esc(p.name)}</b><span>${G.pos(p.role)}${typeof Away !== 'undefined' ? Away.tag(p) : ''}</span></div><div class="pc2-cond"><small>컨디션</small><b class="${st.condition < 40 ? 'neg' : ''}">${st.condition}</b></div></div>
            <div class="pc2-row"><span>집중 분야</span><div class="pc2-chips ${auto ? 'dis' : ''}">${this.FOCUS.map(([v, l]) => `<button data-k="focus" data-v="${v}" class="${cur.focus === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
            <div class="pc2-row"><span>강도</span><div class="seg pc2-int ${auto ? 'dis' : ''}">${this.INT.map(([v, l]) => `<button data-k="int" data-v="${v}" class="${cur.int === v ? 'on' : ''}">${l}</button>`).join('')}</div><small class="pc2-intnote">${cur.int === 'high' ? '성장 ↑ · 컨디션 매일 조금 ↓' : cur.int === 'low' ? '컨디션 회복 · 성장 ↓' : ''}</small></div>
            <div class="pc2-row"><span>연습 챔피언</span>${Practice.slot(p)}</div>
          </div>`; }).join('')}</div>
      </div>`;
    $('.tr2-auto', el).onclick = () => { const S = this.plan(); S.auto = !S.auto; if (S.auto) { S.preset = null; S.touched = false; this.plan(); this.autoInd(); } this.individual(el); };
    el.querySelector('.pc2-cards').onclick = e => {
      const pk = e.target.closest('[data-pick]'); if (pk) { const h = Player.find(pk.dataset.pick); if (h) Practice.pick(h.p, () => this.individual(el)); return; }
      const b = e.target.closest('button[data-k]'); if (!b) return;
      const S = this.plan(); if (S.auto) { S.auto = false; UI.toast('직접 바꿔서 코치 맡기기를 껐습니다'); }
      const id = b.closest('.pc2-card').dataset.id; s[id][b.dataset.k] = b.dataset.v; this.individual(el);
    };
  };

  // ---------- 솔랭 순위: 위에 우리 선수 줄 · 연습 지시는 같은 고르기 창 ----------
  const render = SoloQ.render.bind(SoloQ);
  SoloQ.render = async function (el) {
    await render(el);
    const { ladder, team } = this.cache || this.build(), main = el.querySelector('.sq-main'); if (!main) return;
    const ps = team.players.filter(p => p.role !== 'COACH');
    const strip = document.createElement('div'); strip.className = 'sq2-mine';
    strip.innerHTML = ps.map(p => { const a = ladder.find(x => x.player && x.player.id === p.id); return `<div class="card sq2-p ${a ? '' : 'out'}" data-acc="${a ? a.id : ''}">
        <div class="sq2-top">${G.face(p, 'pl-ph')}<div><b>${UI.esc(p.name)}</b><span>${G.pos(p.role)}</span></div><div class="sq2-rank">${a ? `<b>${a.rank}</b><small>위</small>` : '<small>100위 밖</small>'}</div></div>
        <div class="sq2-mid">${a ? `<span>${a.lpNow.toLocaleString()} LP</span><em class="${a.delta > 0 ? 'pos' : a.delta < 0 ? 'neg' : ''}">${a.delta > 0 ? '▲' + a.delta : a.delta < 0 ? '▼' + -a.delta : '–'}</em><span>${this.wr(a)}%</span>` : '<span>최근 판수가 적습니다</span>'}</div>
        ${Practice.slot(p)}</div>`; }).join('');
    main.insertBefore(strip, main.children[1] || null);
    strip.onclick = e => {
      const pk = e.target.closest('[data-pick]'); if (pk) { const h = Player.find(pk.dataset.pick); if (h) Practice.pick(h.p, () => { this.cache = null; this.render(el); }); return; }
      const c = e.target.closest('.sq2-p'); if (c && c.dataset.acc) { this.selId = c.dataset.acc; this.drawTable(el); this.drawDetail(el); }
    };
  };
  // 상세의 연습 지시 칸 → 고르기 창
  const dd = SoloQ.drawDetail.bind(SoloQ);
  SoloQ.drawDetail = function (el) {
    dd(el);
    const box = el.querySelector('.sq-detail'), sel = box && box.querySelector('.sq-prac-sel'); if (!sel) return;
    const a = this.cache.ladder.find(x => x.id === this.selId); if (!a || !a.player) return;
    const wrap = sel.closest('.sq-box'); wrap.innerHTML = `<div class="sq-box-head"><b>연습 챔피언</b><small>바꿀 때까지 솔랭에서 계속 연습합니다</small></div>${Practice.slot(a.player)}`;
    wrap.querySelector('[data-pick]').onclick = () => Practice.pick(a.player, () => { this.cache = null; this.render(el); });
  };
})();
