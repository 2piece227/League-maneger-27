// 판타지 모드 — 시작 흐름 미리보기 (베타 전용)
//   1) 팀 선택: 고른 팀의 선수 · 코칭스태프는 전원 다른 팀으로 떠난다 (내 카드는 실제 선수와 별개인 클론)
//   2) 창단: 라인별 스타터 팩 5개 + 스태프 스타터 1개를 열어 빈 자리를 채운다 → 첫 평가 (예상 순위 · 목표)
//   3) 첫 시즌 시작 — 시즌 진행은 다음 단계 (아직 커리어 세이브와 연결하지 않는다)
const Fantasy = {
  LGS: ['LCK', 'LPL', 'LEC', 'LCS'], ROLES: ['TOP', 'JGL', 'MID', 'BOT', 'SUP'],
  S: null,
  teams(lg) { return App.db.teams.filter(t => t.league === lg); },
  starters(t) { return this.ROLES.map(r => t.players.filter(p => p.role === r && !p.sub).sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0]).filter(Boolean); },
  avg(L) { return L.length ? L.reduce((a, p) => a + (p.ovr || 0), 0) / L.length : 0; },
  diff(lg) { return { LCK: ['최상', 5], LPL: ['상', 4], LEC: ['중', 3], LCS: ['하', 2] }[lg]; },
  // 떠나는 선수 · 코치의 행선지: 같은 리그 다른 팀 (팀 id로 고정 → 다시 골라도 같은 결과)
  departures(t) {
    const others = this.teams(t.league).filter(x => x.id !== t.id), r = Sim.rng('fantasy-leave:' + t.id), pick = () => others[Math.floor(r() * others.length)];
    return [...t.players.filter(p => p.role !== 'COACH').map(p => ({ p, to: pick() })), ...(t.staff || []).map(s => ({ p: { ...s, role: 'COACH' }, to: pick() }))];
  },
  async start() {
    await Packs.load(); if (typeof Traits !== 'undefined') Traits.load();
    this.S = { step: 1, lg: 'LCK', team: null, slots: {}, staff: null };
    const ov = document.createElement('div'); ov.className = 'fz-stage'; document.body.appendChild(ov); this.ov = ov;
    ov.onclick = e => this.click(e); PackFX.bgm('shop'); this.draw();
  },
  close() { PackFX.stopBgm(); this.ov && this.ov.remove(); this.ov = null; },
  draw() {
    const S = this.S, steps = ['팀 선택', '창단', '시즌 준비'];
    this.ov.innerHTML = `<div class="fz-top"><div class="fz-brand"><b>FANTASY</b><span>판타지 모드 <small>미리보기</small></span></div>
      <div class="fz-steps">${steps.map((s, i) => `<span class="${S.step === i + 1 ? 'on' : S.step > i + 1 ? 'done' : ''}"><i>${i + 1}</i>${s}</span>`).join('')}</div>
      <button class="fz-x" data-a="close">닫기</button></div>
      <div class="fz-body">${S.step === 1 ? this.stepTeam() : this.stepBuild()}</div>`;
  },
  // ---------- 1) 팀 선택 ----------
  stepTeam() {
    const S = this.S, T = this.teams(S.lg), t = T.find(x => x.id === S.team);
    return `<div class="fz-pick"><div class="fz-left">
        <div class="fz-lgs">${this.LGS.map(l => `<button data-lg="${l}" class="${l === S.lg ? 'on' : ''}">${Packs.lgLogo(l)}<span>${l}</span><small>난이도 ${this.diff(l)[0]}</small></button>`).join('')}</div>
        <div class="fz-teams">${T.map(x => `<button data-team="${x.id}" class="${x.id === S.team ? 'on' : ''}" style="--c:${x.color || '#888'}">${G.team(x, 'fz-tlogo')}<b>${UI.esc(x.short)}</b><small>${UI.esc(x.name)}</small></button>`).join('')}</div>
      </div>
      <div class="fz-detail">${t ? this.teamDetail(t) : `<div class="fz-empty"><b>어느 팀으로 다시 시작할까요?</b><p>고른 팀의 선수와 코칭스태프는 <b>전원 다른 팀으로 떠납니다.</b><br>팀 이름 · 로고 · 리그 자리만 남고, 카드로 새 로스터를 꾸립니다.<br><br>내 카드는 실제 선수와 별개인 <b>클론</b>이라, 내 Faker 카드와 다른 팀으로 간 Faker가 맞붙을 수도 있습니다.</p></div>`}</div></div>`;
  },
  teamDetail(t) {
    const D = this.departures(t), dl = this.diff(t.league);
    return `<div class="fz-th" style="--c:${t.color || '#888'}">${G.team(t, 'fz-biglogo')}<div><small>${t.league}</small><h2>${UI.esc(t.name)}</h2>
        <p>난이도 ${'★'.repeat(dl[1])}${'☆'.repeat(5 - dl[1])} <b>${dl[0]}</b> · 상대 팀 주전 평균 OVR ${this.avg(this.teams(t.league).filter(x => x.id !== t.id).flatMap(x => this.starters(x))).toFixed(1)}</p></div></div>
      <h4>떠나는 선수 · 코칭스태프 <small>${D.length}명 — 모두 같은 리그 다른 팀으로</small></h4>
      <div class="fz-leave">${D.map(({ p, to }) => `<div><span class="fz-r">${p.role === 'COACH' ? '코치' : p.role}</span><b>${UI.esc(p.name)}</b>${p.ovr ? `<em>${p.ovr}</em>` : '<em></em>'}<i>→</i>${G.team(to, 'xs')}<small>${UI.esc(to.short)}</small></div>`).join('')}</div>
      <button class="fz-go" data-a="found">${UI.esc(t.short)}(으)로 창단하기</button>`;
  },
  // ---------- 2) 창단 ----------
  stepBuild() {
    const S = this.S, t = App.db.teams.find(x => x.id === S.team), done = this.ROLES.every(r => S.slots[r]) && S.staff;
    const slot = (key, card, pk, lab) => `<div class="fz-slot${card ? ' got' : ''}">${card ? Packs.card(card, 'sm in') : `<div class="fz-ph">${key === 'STAFF' ? '<b>COACH</b>' : G.pos(key)}<span>${lab}</span></div>`}
      ${card ? '' : `<button data-open="${pk}">${Packs.packArt(Packs.mk(pk), 'mini')}<span>열기</span></button>`}</div>`;
    return `<div class="fz-build"><div class="fz-bh">${G.team(t, 'fz-tlogo')}<div><h2>${UI.esc(t.name)} 창단</h2><p>빈 자리마다 스타터 팩을 열어 채우세요. 스타터 팩은 그 라인 현역 선수만 나옵니다.</p></div>
        ${done ? '' : '<button class="fz-all" data-a="all">남은 팩 모두 열기</button>'}</div>
      <div class="fz-slots">${this.ROLES.map(r => slot(r, S.slots[r], 'start-' + r, G.ROLE_KO[r])).join('')}<div class="fz-sep"></div>${slot('STAFF', S.staff, 'staff-start', '코칭스태프')}</div>
      ${done ? this.summary(t) : ''}</div>`;
  },
  summary(t) {
    const S = this.S, mine = this.ROLES.map(r => S.slots[r]), my = this.avg(mine), others = this.teams(t.league).filter(x => x.id !== t.id);
    const rank = 1 + others.filter(x => this.avg(this.starters(x)) > my).length, n = others.length + 1;
    const goal = rank <= 2 ? '정규 시즌 우승' : rank <= Math.ceil(n / 2) ? '플레이오프 진출' : rank < n ? '꼴찌 탈출 · 플레이오프 경쟁' : '첫 승 · 꼴찌 탈출';
    return `<div class="fz-sum"><div><small>팀 평균 OVR</small><b>${my.toFixed(1)}</b></div><div><small>예상 순위</small><b>${t.league} ${rank}위</b><em>/ ${n}팀</em></div>
      <div><small>구단 목표</small><b>${goal}</b></div><div><small>시작 코인</small><b>🪙 50,000</b></div>
      <button class="fz-go" data-a="season">첫 시즌 시작</button></div>`;
  },
  open(id, after) {
    const key = id === 'staff-start' ? 'STAFF' : id.slice(6), pk = Packs.mk(id);
    Packs.play(pk, Packs.open(pk), cards => { const c = cards[0]; if (c) { if (key === 'STAFF') this.S.staff = c; else this.S.slots[key] = c; } if (this.ov) { PackFX.bgm('shop'); this.draw(); } if (after) after(); });
  },
  click(e) {
    const S = this.S, a = e.target.closest('[data-a]'), act = a && a.dataset.a;
    if (act === 'close') return this.close();
    const lg = e.target.closest('[data-lg]'); if (lg) { S.lg = lg.dataset.lg; S.team = null; return this.draw(); }
    const tm = e.target.closest('[data-team]'); if (tm) { S.team = tm.dataset.team; return this.draw(); }
    if (act === 'found') { S.step = 2; return this.draw(); }
    const op = e.target.closest('[data-open]'); if (op) return this.open(op.dataset.open);
    if (act === 'all') {   // 남은 팩을 하나씩 차례로 (연출은 각각)
      const left = [...this.ROLES.filter(r => !S.slots[r]).map(r => 'start-' + r), ...(S.staff ? [] : ['staff-start'])];
      const next = () => { const id = left.shift(); if (id && this.ov) this.open(id, next); }; return next();
    }
    if (act === 'season') UI.modal({ title: '첫 시즌 시작', body: '시즌 진행(일정 · 경기 · 보상)은 다음 업데이트에서 이어집니다.<br>지금은 팀 선택과 창단까지 미리 체험할 수 있습니다.' });
  },
};
