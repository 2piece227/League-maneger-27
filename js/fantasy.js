// 판타지 모드 (베타 전용)
//   1) 팀 선택: 고른 팀의 선수 · 코칭스태프는 전원 FA가 된다 (내 카드는 실제 선수와 별개인 클론)
//   2) 창단: 라인별 스타터 팩 5개 + 스태프 스타터 1개를 열어 빈 자리를 채운다 → 첫 평가 (예상 순위 · 목표)
//   3) 첫 시즌 시작: 커리어 엔진 그대로 (일정 · 경기 · 순위) + App.state.fantasy (카드 · 라인업 · 코인 · 천장)
//      Squad.apply 뒤에 내 팀 1군을 카드 클론으로 바꿔 끼운다 (inject). 커리어 세이브와 섞이지 않는다 — fantasy가 없으면 아무것도 안 함
//      꺼 두는 것: 2군 · 아카데미 · 계약 · 영입 메뉴 · 이사회 경질 · 감독 이직 제안
const Fantasy = {
  LGS: ['LCK', 'LPL', 'LEC', 'LCS'], ROLES: ['TOP', 'JGL', 'MID', 'BOT', 'SUP'],
  S: null,
  teams(lg) { return App.db.teams.filter(t => t.league === lg); },
  starters(t) { return this.ROLES.map(r => t.players.filter(p => p.role === r && !p.sub).sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0]).filter(Boolean); },
  avg(L) { return L.length ? L.reduce((a, p) => a + (p.ovr || 0), 0) / L.length : 0; },
  diff(lg) { return { LCK: ['최상', 5], LPL: ['상', 4], LEC: ['중', 3], LCS: ['하', 2] }[lg]; },
  // 떠나는 선수 · 코치: 전원 FA (다른 팀 로스터에 끼워 넣으면 원래 선수와 꼬인다)
  departures(t) { return [...t.players.filter(p => p.role !== 'COACH').map(p => ({ p })), ...(t.staff || []).map(s => ({ p: { ...s, role: 'COACH' } }))]; },
  async start() {
    await Packs.load(); if (typeof Traits !== 'undefined') Traits.load();
    this.S = this.setupLoad() || this.fresh();
    const ov = document.createElement('div'); ov.className = 'fz-stage'; document.body.appendChild(ov); this.ov = ov;
    ov.onclick = e => this.click(e); this.draw(); this.resume();
  },
  fresh() { return { step: 1, lg: 'LCK', team: null, slots: {}, staff: null, lucky: this.ROLES[Math.floor(Math.random() * 5)] }; },   // lucky: 스타터 5개 중 한 라인은 OVR 80+ 확정 (어느 라인인지는 비밀)
  dev() { return typeof Coupon !== 'undefined' && Coupon.isDev(); },
  // 창단을 하다 만 저장(새로고침 · 앱 종료): 서버의 안 연 스타터 팩 · 받은 카드와 맞으면 이어서, 맞지 않으면 팀 선택부터 (js/fzdraw.js resume)
  resume() {
    const S = this.S; if (S.step !== 2 || (!S.srv && this.dev())) return;
    S.wait = FzDraw.resume(S).then(ok => {
      S.wait = null; if (ok !== false || this.S !== S || !this.ov) return;
      this.S = this.fresh(); this.draw(); UI.toast('이어서 할 창단 기록이 없어 팀 선택부터 다시 시작해요', 4000);
    });
  },
  // 서버 창단이 확인된 뒤에 go() — 확인 중이면 기다리고, 연결이 안 되면 알린다
  ready(go) {
    const S = this.S; if (!S.wait && (S.srv || this.dev())) return go();
    if (!S.wait) this.resume();
    return S.wait.then(() => { if (this.S !== S || !this.ov) return; if (S.srv) return go(); UI.toast('서버에 연결할 수 없어요 — 잠시 후 다시 시도해 주세요', 3500); });
  },
  close() { PackFX.stopBgm(); this.ov && this.ov.remove(); this.ov = null; },
  // 창단 진행은 브라우저에 남긴다: 스타터 팩 결과가 마음에 안 든다고 닫거나 새로고침해서 다시 뽑지 못하게 (무한 리세마라 방지)
  //   카드는 id만 — 다시 열 때 팩 후보에서 찾는다
  SETUP: 'lm27.fzSetup',
  setupSave() {
    const S = this.S; if (!S) return; const id = c => c && { id: c.id, icon: c.icon ? 1 : 0, staff: c.staff ? 1 : 0, u: c._u };   // u: 서버 카드 번호
    try { localStorage.setItem(this.SETUP, JSON.stringify({ step: S.step, srv: S.srv, lg: S.lg, team: S.team, lucky: S.lucky, slots: Object.fromEntries(Object.entries(S.slots).map(([r, c]) => [r, id(c)])), staff: S.staff ? S.staff.map(id) : null })); } catch (e) {}
  },
  findCard(x) { if (!x) return null; if (String(x.id).startsWith('mat-')) return Packs.matOf(x.id); const P = Packs.pool(); if (String(x.id).startsWith('rs27-')) return P.rs.find(c => c.id === x.id) || null; return (x.staff ? P.staff : x.icon ? P.icon : P.live).find(c => c.id === x.id) || P.all.find(c => c.id === x.id) || null; },
  setupLoad() {
    let o = null; try { o = JSON.parse(localStorage.getItem(this.SETUP)); } catch (e) {} if (!o || !o.lucky) return null;
    const card = x => { const c = this.findCard(x); return c && x.u ? { ...c, _u: x.u } : c; };
    const slots = {}; Object.entries(o.slots || {}).forEach(([r, x]) => { const c = card(x); if (c) slots[r] = c; });
    const staff = o.staff ? o.staff.map(x => card(x)).filter(Boolean) : null;
    return { step: o.step || 1, srv: o.srv, lg: o.lg || 'LCK', team: o.team || null, lucky: o.lucky, slots, staff: staff && staff.length ? staff : null };
  },
  draw() {
    this.setupSave();
    const S = this.S, steps = ['팀 선택', '창단', '시즌 준비'];
    this.ov.innerHTML = `<div class="fz-top"><div class="fz-brand"><b>FANTASY</b><span>판타지 모드</span></div>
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
      <div class="fz-detail">${t ? this.teamDetail(t) : `<div class="fz-empty"><b>어느 팀으로 다시 시작할까요?</b><p>고른 팀의 선수와 코칭스태프는 <b>전원 FA가 됩니다.</b><br>팀 이름 · 로고 · 리그 자리만 남고, 카드로 새 로스터를 꾸립니다.<br><br>내 카드는 실제 선수와 별개인 <b>클론</b>이라, FA가 된 Faker가 다른 팀과 계약하면 내 Faker 카드와 맞붙을 수도 있습니다.</p></div>`}</div></div>`;
  },
  teamDetail(t) {
    const D = this.departures(t), dl = this.diff(t.league);
    return `<div class="fz-th" style="--c:${t.color || '#888'}">${G.team(t, 'fz-biglogo')}<div><small>${t.league}</small><h2>${UI.esc(t.name)}</h2>
        <p>난이도 ${'★'.repeat(dl[1])}${'☆'.repeat(5 - dl[1])} <b>${dl[0]}</b> · 상대 팀 주전 평균 OVR ${this.avg(this.teams(t.league).filter(x => x.id !== t.id).flatMap(x => this.starters(x))).toFixed(1)}</p></div></div>
      <h4>떠나는 선수 · 코칭스태프 <small>${D.length}명 — 전원 FA</small></h4>
      <div class="fz-leave">${D.map(({ p, to }) => `<div><span class="fz-r">${p.role === 'COACH' ? '코치' : p.role}</span><b>${UI.esc(p.name)}</b>${p.ovr ? `<em>${p.ovr}</em>` : '<em></em>'}<i>→</i><small class="fz-fa">FA</small></div>`).join('')}</div>
      <button class="fz-go" data-a="found">${UI.esc(t.short)}(으)로 창단하기</button>`;
  },
  // ---------- 2) 창단 ----------
  stepBuild() {
    const S = this.S, t = App.db.teams.find(x => x.id === S.team), done = this.ROLES.every(r => S.slots[r]) && S.staff;
    const slot = (key, card, pk, lab) => `<div class="fz-slot${card ? ' got' : ''}">${card ? Packs.card(card, 'sm in') : `<div class="fz-ph">${key === 'STAFF' ? '<b>COACH</b>' : G.pos(key)}<span>${lab}</span></div>`}
      ${card ? '' : `<button data-open="${pk}">${Packs.packArt(Packs.mk(pk), 'mini')}<span>열기</span></button>`}</div>`;
    return `<div class="fz-build"><div class="fz-bh">${G.team(t, 'fz-tlogo')}<div><h2>${UI.esc(t.name)} 창단</h2><p>빈 자리마다 스타터 팩을 열어 채우세요. 스타터 팩은 그 라인 현역 선수만 나오고, <b>다섯 라인 중 한 곳은 OVR 80+ 확정</b>입니다. 스태프 스타터에서는 코치 3명이 나옵니다.</p></div>
        ${done ? '' : '<button class="fz-all" data-a="all">남은 팩 모두 열기</button>'}</div>
      <div class="fz-slots">${this.ROLES.map(r => slot(r, S.slots[r], 'start-' + r, G.ROLE_KO[r])).join('')}<div class="fz-sep"></div>${S.staff ? `<div class="fz-slot got fz-staff3">${S.staff.map(c => Packs.card(c, 'xs in')).join('')}</div>` : slot('STAFF', null, 'staff-start', '코칭스태프 3명')}</div>
      ${done ? this.summary(t) : ''}</div>`;
  },
  summary(t) {
    const S = this.S, mine = this.ROLES.map(r => S.slots[r]), my = this.avg(mine), others = this.teams(t.league).filter(x => x.id !== t.id);
    const rank = 1 + others.filter(x => this.avg(this.starters(x)) > my).length, n = others.length + 1;
    const goal = rank <= 2 ? '정규 시즌 우승' : rank <= Math.ceil(n / 2) ? '플레이오프 진출' : rank < n ? '꼴찌 탈출 · 플레이오프 경쟁' : '첫 승 · 꼴찌 탈출';
    return `<div class="fz-sum"><div><small>팀 평균 OVR</small><b>${my.toFixed(1)}</b></div><div><small>예상 순위</small><b>${t.league} ${rank}위</b><em>/ ${n}팀</em></div>
      <div><small>구단 목표</small><b>${goal}</b></div><div><small>시작 코인</small><b>🪙 50,000</b></div>
      <label class="fz-name"><small>감독 이름</small><input id="fz-mname" maxlength="16" value="${UI.esc(this.S.mname || '')}" placeholder="이름을 입력하세요"></label>
      <button class="fz-go" data-a="season">첫 시즌 시작</button></div>`;
  },
  open(id, after) {
    if (this.S.srv) return FzDraw.setupOpen(id, after);   // 서버가 스타터 팩을 뽑는다 (js/fzdraw.js)
    const key = id === 'staff-start' ? 'STAFF' : id.slice(6), pk = { ...Packs.mk(id), ...(key === this.S.lucky ? { sure: [80] } : {}) };
    const got = Packs.open(pk); if (got[0]) { if (key === 'STAFF') this.S.staff = got; else this.S.slots[key] = got[0]; } this.setupSave();   // 결과는 연출 전에 확정 · 저장
    Packs.play(pk, got, () => { if (this.ov) this.draw(); if (after) after(); });
  },
  click(e) {
    const S = this.S, a = e.target.closest('[data-a]'), act = a && a.dataset.a;
    if (act === 'close') return this.close();
    const lg = e.target.closest('[data-lg]'); if (lg) { S.lg = lg.dataset.lg; S.team = null; return this.draw(); }
    const tm = e.target.closest('[data-team]'); if (tm) { S.team = tm.dataset.team; return this.draw(); }
    if (act === 'found') { if (a.disabled) return; a.disabled = true; return FzDraw.found(S).then(() => { if (!S.srv && !this.dev()) { a.disabled = false; return UI.toast('서버에 연결할 수 없어 창단할 수 없어요 — 잠시 후 다시 시도해 주세요', 4000); } S.step = 2; this.setupSave(); this.draw(); }); }   // 서버를 쓰면 여기서 새 판타지 지갑 · 스타터 팩
    const op = e.target.closest('[data-open]'); if (op) return this.ready(() => this.open(op.dataset.open));
    if (act === 'all') {   // 남은 팩을 하나씩 차례로 (연출은 각각)
      const left = [...this.ROLES.filter(r => !S.slots[r]).map(r => 'start-' + r), ...(S.staff ? [] : ['staff-start'])];
      const next = () => { const id = left.shift(); if (id && this.ov) this.open(id, next); }; return this.ready(next);
    }
    if (act === 'season') return this.ready(() => this.begin());
  },

  // ================= 본편 =================
  on() { return !!(App.state && App.state.fantasy); },
  F() { const F = App.state.fantasy; if (F && F.admin && F.adk !== 2) { delete F.admin; F.coins = 50000; F.prot = 0; F.exAdmin = 1; } if (F && F.exAdmin && !F.cfx && !this._cfx && App.db && App.db.teams) this.confiscate(F); if (F && F.icv !== 2) this.icUp(F); if (F && F.tmv !== 1 && Packs.iconData) { F.tmv = 1; (F.cards || []).forEach(c => { if (c.icon || c.staff || c.rs) return; const x = Packs.pool().live.find(i => i.id === c.id); if (x) c.tm = x.team.id; }); }   // 예전 카드: 이적한 팀으로 찍힌 소속을 원래 팀으로
    if (F && F.ovv !== 1 && Packs.iconData && App.db && App.db.teams) { F.ovv = 1; (F.cards || []).forEach(c => { if (c.icon || c.staff || c.mat || c.season) return; const x = Packs.pool().live.find(i => i.id === c.id), [p] = this.src(c.id); if (x) c.ovr = x.ovr; if (p && p.attributes) c.attr = JSON.parse(JSON.stringify(p.attributes)); }); this._cl = {}; }   // 예전 카드: AI 강화 · 성장으로 오른 OVR · 능력치를 초기값으로 (2026-12-08)
    return F; },
  // 예전 관리자 이름(비통한비버통)으로 만든 저장: 카드 · 보상 팩 · 스카우트 대기를 모두 몰수하고 새 팀처럼 시작 카드(라인별 1장 + 코치)만 준다
  confiscate(F) {
    this._cfx = true;
    try {
      F.cfx = 1; F.cards = []; F.lineup = {}; F.staff = []; F.gift = []; delete F.scout; F.coins = 50000; F.prot = 0;
      const got = [...this.ROLES.map(r => (Packs.open(Packs.mk('start-' + r)) || [])[0]), ...(Packs.open(Packs.mk('staff-start')) || [])].filter(Boolean);
      this.gain(got);
      if (typeof Inbox !== 'undefined') Inbox.push({ from: { name: '판타지', role: 'coach' }, subject: '관리자 테스트 저장 정리', priority: 'high', link: 'fantasy-club',
        body: '이 저장은 예전 관리자 테스트 이름으로 만들어져, 관리자 권한과 그동안 모은 카드 · 보상 팩을 회수했습니다. 시작 카드(라인별 1장 · 코치)와 코인 50,000으로 다시 시작합니다. 이 저장은 랭킹에 오르지 않습니다.' });
      if (typeof SaveSystem !== 'undefined' && App.careerActive) SaveSystem.commit();
    } catch (e) { console.error('[fantasy] confiscate', e); }
    this._cfx = false;
  },
  // ICON OVR 개편 (최저 95 → 100, 전원 +5): 이미 뽑은 ICON 카드도 지금 ICON 데이터의 OVR · 능력치로 맞춘다
  icUp(F) {
    if (typeof Packs === 'undefined' || !Packs.iconData) return;   // ICON 데이터를 읽은 뒤에 한 번
    (F.cards || []).forEach(c => { if (!c.icon) return; const x = Packs.pool().icon.find(i => i.id === c.id); if (x) { c.ovr = x.ovr; c.attr = Packs.iconAttrs(x); } else c.ovr = (c.ovr || 95) + 5; });
    F.icv = 2; this._cl = {};
  },
  MAT_SELL: { bronze: 1000, silver: 2000, gold: 3500, dia: 6000 },
  MAT_WIN: { bronze: .75, silver: .22, gold: .03 },   // 승리할 때마다 재료 카드 1장
  // 판매가: OVR 6마다 2배 (60 → 100 · 70 → 300 · 80 → 1,000 · 90 → 3,200 · 100 → 10,200). 예전 값(70 → 3,000)은 루키 팩을 사서 팔기만 해도 4배가 남았다 — 베타 제보
  SELL: c => c.mat ? Fantasy.MAT_SELL[c.mat] || 500 : Math.max(100, Math.round(Math.pow(2, (Fantasy.cur(c) - 60) / 6)) * 100),
  // ---------- 강화 (+1~+10) ----------
  //   누적 OVR: UP[lv] · 풀게이지 성공 확률: RATE[목표 단계] · 실패하면 항상 -1 (0 아래로는 안 내려감) · 재료는 성공 · 실패 모두 사라진다
  //   게이지 기준 = 지금 OVR(기본 + 강화) — 낮은 카드를 높게 올릴수록 더 비싼 재료가 든다
  UP: [0, 2, 4, 6, 8, 11, 13, 15, 18, 21, 25],   // 2026-12-11: 초반도 단계마다 +2로 체감되게, 5강(+3) · 10강(+4)에 큰 점프 (총합 +25 그대로)
  RATE: [0, 100, 95, 90, 80, 70, 55, 45, 35, 25, 15],
  MAXLV: 10, MATS: 3,
  cur(c) { return (c.ovr || 0) + this.UP[c.lv || 0]; },
  //   기준 상한 REF: 지금 OVR이 95를 넘는 카드(ICON · 고강화)도 95짜리 재료면 된다 — 114 ICON이 재료가 없어 못 키우는 일이 없게
  REF: 95,
  need(c) { return Math.min(this.REF, c.ovr || 0) + this.STEP[(c.lv || 0) + 1]; },   // 기본 OVR 기준 (강화로 오른 OVR은 안 봄 — FC 모바일 방식) + 도전 단계가 높을수록 조금씩 더 높은 재료
  STEP: [0, 0, 0, 0, 1, 1, 2, 2, 3, 4, 5],   // 목표 단계별 기준 OVR 가산 (10강 도전 = 기본 +5)
  SAME: 5,   // 같은 선수 카드를 재료로 쓰면 OVR +5로 친다
  // 재료 1장: 재료 기본 OVR − 대상 기본 OVR(최대 95). 같으면 34% (+2%/1, 최대 50) · 낮으면 1 낮을 때마다 ×0.8, −11에서 멈춤 (−1 27% · −5 11% · −11 2.9%) → 같은 OVR 3장이면 풀게이지
  //   양쪽 다 강화로 오른 OVR은 안 본다 (FC 모바일 진화 방식) — 고강화일수록 재료 구하기가 끝없이 어려워지지 않게
  fill(mat, tgt) { const d = Math.max(-11, (mat.ovr || 0) + (mat.id === tgt.id ? this.SAME : 0) - this.need(tgt)); return d >= 0 ? Math.min(50, 34 + 2 * d) : Math.round(34 * Math.pow(.8, -d) * 10) / 10; },
  chance(c, sel) { return Math.min(100, this.gauge(c, sel.map(u => this.card(u))) * this.RATE[(c.lv || 0) + 1] / 100 * this.coachMul()); },
  // ---------- 코치 '육성' 능력치 → 강화 성공 확률: 판타지 카드는 자라지 않으니, 육성 능력치를 강화에 쓴다 ----------
  //   배치된 코치마다 (육성 − 8) × 0.5% (0 아래는 0) — 육성 12 코치 3명이면 ×1.06, 육성 20 코치 3명이면 ×1.18
  DEV_BASE: 8, DEV_PER: .005,   // 2026-12-22: 너무 높다는 의견으로 1% → 0.5%
  coachDev() { const F = this.F(); return F ? F.staff.map(u => this.card(u)).filter(Boolean).reduce((s, c) => s + Math.max(0, ((c.st || {}).develop || 0) - this.DEV_BASE), 0) : 0; },
  coachMul() { return 1 + this.coachDev() * this.DEV_PER; },
  gauge(tgt, mats) { return Math.min(100, Math.round(mats.reduce((a, m) => a + this.fill(m, tgt), 0) * 10) / 10); },
  // 강화가 반영된 능력치 (모든 능력치를 같은 비율로 — 상한 없음)
  attrOf(c) {
    const a = JSON.parse(JSON.stringify(c.attr || {})); if (!c.lv || c.staff) return a;
    const b = Attributes.ovrFree(a, c.role), k = (b + this.UP[c.lv]) / (b || 1);
    ['physical', 'macro', 'mental', 'role'].forEach(g => Object.keys(a[g] || {}).forEach(q => { a[g][q] = Math.round(a[g][q] * k * 10) / 10; }));
    return a;
  },
  WIN: 6000, LOSS: 2000,
  ADMIN: '6912a533aad0a0dffea3ef38ac362773742424e5222d37d4e904acf9f22e6756', ADMINS: ['8475305659335041bb8c535b29d2baabc3b68434d19c6c26d90684401af3b054'], INF: 999999999,   // 관리자 감독 이름: 원문 대신 SHA-256 (js/sha.js)   // ADMINS: 관리자 모드를 같이 쓰는 감독 이름 (2026-12-06 추가)
    // 2026-12-05 바꿈 — 예전 관리자 이름(비통한비버통)으로 만든 저장은 F()에서 관리자 권한을 거둔다
  admin() { return this.on() && !!(this.F() || {}).admin; },
  // 서버 전용 (2.0.4): 재화 · 카드가 바뀌는 일은 서버(SQL)에서만 — 서버에 연결되기 전에는 막는다 (관리자 모드는 예외)
  srvNo() { const F = App.state && App.state.fantasy; if (!F || F.admin || (typeof FzDraw !== 'undefined' && FzDraw.on())) return false; UI.toast('서버에 연결된 뒤 할 수 있어요 — 잠시 후 다시 시도해 주세요', 3500); try { Wallet.sync(); } catch (e) {} return true; },
  begin() {
    const S = this.S, t = App.db.teams.find(x => x.id === S.team), inp = document.getElementById('fz-mname'), name = ((inp && inp.value) || '').trim();
    if (!name) { S.mname = ''; UI.toast('감독 이름을 입력해 주세요'); inp && inp.focus(); return; }
    // 관리자 감독 이름은 금지 이름이기도 하다 → 베타(숨김 빌드 · 내 컴퓨터)에서만 통과. 라이브 주소에서는 막힌다 (사용자 결정 2026-12-22)
    const beta = typeof CloudSave !== 'undefined' && CloudSave.ns() === 'dev' && LMHash(name) === this.ADMIN;
    if (!beta && typeof nameBanned === 'function' && nameBanned(name)) { UI.toast('사용할 수 없는 이름입니다'); inp && inp.focus(); return; }
    SaveSystem.dropFantasy();   // 판타지는 저장 1칸 — 새로 시작하면 예전 판타지는 지운다 (타이틀에서 확인을 받는다)
    // ADMINS 이름은 같은 이름의 디스코드 계정으로 로그인해 있어야 관리자 모드 (이름만 따라 쳐서는 켜지지 않게)
    const discordAs = n => { if (typeof Cloud === 'undefined' || !Cloud.member()) return false; const u = Cloud.user(), m = u.user_metadata || {}, c = m.custom_claims || {};
      return (u.app_metadata || {}).provider === 'discord' && [c.global_name, m.full_name, m.name, m.user_name, m.preferred_username].some(x => x && String(x).trim() === n); };
    const nh = LMHash(name), admin = nh === this.ADMIN || (this.ADMINS.includes(nh) && discordAs(name)) || (typeof Coupon !== 'undefined' && Coupon.isDev());   // 쿠폰으로 받은 개발자 권한 (js/coupon.js)
    const F = { v: 1, team: t.id, n: 0, cards: [], lineup: {}, staff: [], coins: admin ? this.INF : 50000, ...(admin ? { admin: 1, adk: 2, prot: 999 } : {}), pity: { e: 0, i: 0, p: 0 }, used: { wk: null }, paid: {}, W: 0, L: 0, since: Clock.today() };
    App.state.fantasy = F;   // gain()이 F를 쓴다 — 아래 Game.start가 상태를 새로 만들 때 함께 넘긴다
    [...this.ROLES.map(r => S.slots[r]), ...(S.staff || [])].filter(Boolean).forEach(c => this.gain([c]));
    const m = { name, nick: '', display: 'name', displayName: name, birthdate: '1992-06-15', nation: 'South Korea', birthplace: '', languages: ['ko', 'en'],
      background: { type: 'coach', role: 'MID', years: 4, peak: 'first', formerTeam: null }, coachYears: 5, avatar: typeof Avatar !== 'undefined' ? Avatar.defaults() : {} };
    m.age = Store.ageOn(m.birthdate, Clock.today()); m.reputation = Manager.startRep(m); m.createdAt = Clock.today();
    App.state.manager = m; this.close();
    Game.start(m, t, { fantasy: F }); App.show('game'); SaveSystem.commit();
    if (admin) setTimeout(() => UI.toast('관리자 모드: 코인 · 강화 보호권 무제한, 팩 주간 한도 없음', 4000), 800);
  },
  // ---------- 카드 → 저장용 스냅숏 (능력치는 뽑은 날 그대로 고정) ----------
  src(id) { for (const t of [...App.db.teams, App.db.free].filter(Boolean)) for (const p of [...t.players, ...(t.cl || []), ...(t.staff || [])]) if (p.id === id) return [p, t]; return [null, null]; },
  snap(c) {
    if (c.mat) return { id: c.id, name: c.name, role: c.role, nation: c.nation, league: c.league, ovr: c.ovr, mat: c.mat };   // 재료 카드: 등급(= 게이지 기준 OVR)만
    const o = { id: c.id, name: c.name, role: c.role, nation: c.nation, photo: c.photo, league: c.league, tm: c.team && c.team.id, ovr: c.ovr, yy: Packs.yy() % 100 };
    if (c.icon) { o.icon = 1; o.attr = Packs.iconAttrs(c);   // ICON 프로필과 같은 능력치
      o.photoFit = c.photoFit; o.trait = c.trait; }
    else if (c.staff) { const [s, t] = this.src(c.id); Object.assign(o, { staff: 1, head: c.head, st: c.st, traits: c.traits, birthdate: s && s.birthdate, coach: s ? JSON.parse(JSON.stringify(Coach.of(s, t))) : null }); if (o.coach) o.coach.head = false; }
    else if (c.rs) { const [p] = this.src(c.pid); Object.assign(o, { rs: 1, season: c.season, pid: c.pid, attr: Packs.rsAttrs(c), birthdate: p && p.birthdate, yy: 27 }); }   // RS27: 카드 OVR에 맞춘 능력치 (고정)
    else { const [p] = this.src(c.id); o.attr = p && p.attributes ? JSON.parse(JSON.stringify(p.attributes)) : Attributes.generate(c.role, Attributes.caFor(c.ovr, c.role), 20, Squad.rng('fz:' + c.id)); o.birthdate = p && p.birthdate; }
    return o;
  },
  gain(cards) {
    const F = this.F(); if (!F) return;
    cards.forEach(c => {
      const o = { ...this.snap(c), uid: c._u || ++F.n, got: Clock.today() }; if (c._u) F.n = Math.max(F.n || 0, c._u);   // _u: 서버가 뽑아 붙인 번호 (js/fzdraw.js)
      F.cards.push(o); if (!c.mat && !c.staff) (F.seen ||= {})[this.colKey(o)] = 1;
      if (!c._u) FzVer.card(o);   // 서버 카드 기록 (js/fzverify.js)
      if (o.mat) return;
      if (o.staff) { if (F.staff.length < 3) F.staff.push(o.uid); }
      else if (!F.lineup[o.role]) F.lineup[o.role] = o.uid;
    });
    if (App.careerActive && typeof Squad !== 'undefined') Squad.apply();
    if (App.careerActive) this.saveSoon();   // 뽑은 카드는 저장 (불러오기로 되돌릴 수 없게)
  },
  // 판타지 저장 예약: 저장(압축)이 무거워(느린 기기에서 수백 ms) 팩 연출 중에 하면 화면이 끊긴다
  //   → 팩 · 퍼즐 연출 화면이 닫힌 뒤 한 번에 저장. 여러 번 불러도 한 번. 창을 닫거나 다른 앱으로 가면 바로 저장 (되돌리기 방지 유지)
  saveSoon() {
    this._dirty = 1; if (this._cmt) return;
    if (!this._cmtHook) { this._cmtHook = 1; addEventListener('pagehide', () => this.flush()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.flush(); }); }
    const run = () => { if (document.querySelector('.pk-stage')) { this._cmt = setTimeout(run, 400); return; } this._cmt = 0; this.flush(); };
    this._cmt = setTimeout(run, 150);
  },
  flush() { if (!this._dirty) return; clearTimeout(this._cmt); this._cmt = 0; this._dirty = 0; try { SaveSystem.commit(); } catch (e) {} },
  // 스카우트 팩(3장 중 1장): 고르기 전에 닫거나 새로고침해도 같은 3장이 다시 나온다
  pendScout(pk, cards) {
    const F = this.F(); if (!F) return;
    if (pk) F.scout = { pk: JSON.parse(JSON.stringify(pk)), ids: cards.map(c => ({ id: c.id, icon: c.icon ? 1 : 0, staff: c.staff ? 1 : 0 })) }; else delete F.scout;
    SaveSystem.commit();
  },
  resumeScout(after) {
    const F = this.F(); if (!F || !F.scout || document.querySelector('.pk-stage')) return false;
    if (FzDraw.on() && !F.admin) return FzDraw.resumeScout(after);
    if (!F.admin) return false;   // 서버 전용: 서버에 연결되면 이어서 고른다   // 서버에 맡겨 둔 3장에서 고른다
    const pk = F.scout.pk, cs = F.scout.ids.map(x => this.findCard(x)).filter(Boolean); if (cs.length !== F.scout.ids.length) { this.pendScout(null); return false; }
    Packs.play(pk, cs, sel => { this.gain(sel); this.pendScout(null); if (after) after(); }); return true;
  },
  card(uid) { return uid == null ? undefined : this.F().cards.find(c => String(c.uid) === String(uid)); },   // 'fz-12'에서 떼어 낸 문자열도 받는다
  // 카드 프로필 (ICON은 원래 ICON 정보 — 특성 · 약력 · 대표 챔피언 — 에 이 카드의 능력치)
  // 판타지 카드 프로필 + 할 일 (주전 · 배치 · 판매)
  show(c) {
    if (c.mat) return this.matShow(c);
    const F = this.F(), base = c.icon ? (Packs.pool().icon.find(x => x.id === c.id) || {}) : {}, on = Object.values(F.lineup).includes(c.uid) || F.staff.includes(c.uid);
    const b = (a, l, p) => `<button data-ipa="${a}" class="${p ? 'pri' : ''}">${l}</button>`;
    const acts = (c.staff ? (F.staff.includes(c.uid) ? b('unstaff', '배치 해제') : b('staff', '스태프로 배치', 1)) : F.lineup[c.role] === c.uid ? '<em>주전</em>' : b('start', `${G.ROLE_KO[c.role]} 주전으로`, 1))
      + (c.staff ? '' : (c.lv || 0) < this.MAXLV ? b('up', `${(c.lv || 0) + 1}강 도전`) : '<em>최대 강화</em>')
      + (on ? '' : b('sell', `판매 🪙 ${this.SELL(c).toLocaleString()}`));
    Packs.profile({ ...base, ...this.view(c), traits: c.icon ? base.traits : c.traits }, { attr: this.attrOf(c), base: c.attr, acts, onAct: a => this.act(this._el, a, c.uid) });
  },
  // 재료 카드: 프로필 대신 짧은 안내 + 판매
  matShow(c) {
    const [tk, ref] = Packs.MAT[c.mat] || ['재료', c.ovr];
    UI.modal({ title: `강화 재료 · ${tk}`, body: `<div class="fz-matinfo">${Packs.card(c)}<div><p><b>${UI.esc(c.name)}</b> <small>${UI.esc(c.league)} · ${G.ROLE_KO[c.role] || c.role}</small></p>
        <p>강화 재료 전용 카드입니다. 경기에는 나갈 수 없습니다.</p><p>강화 게이지에서 <b>OVR ${ref}</b> 카드로 칩니다 (기준 OVR ${ref} 이상인 강화라면 1장에 34%+).</p></div></div>`,
      actions: [{ label: '닫기' }, { label: `판매 🪙 ${this.SELL(c).toLocaleString()}`, primary: true, onClick: () => this.act(this._el, 'sell', c.uid) }] });
  },
  // 화면용 카드 (Packs.card가 쓰는 모양)
  view(c) { return { ...c, ovr: this.cur(c), team: App.db.teams.find(x => x.id === c.tm) || { short: c.tm || '', league: c.league }, st: c.st || {}, traits: c.traits || [] }; },
  // ---------- 클론: 경기 엔진이 쓰는 선수 · 코치 객체 ----------
  _cl: {},
  clone(c) {
    const id = 'fz-' + c.uid; let p = this._cl[id];
    if (!p) {
      p = this._cl[id] = { id, name: c.name, role: c.role, nation: c.nation, photo: c.photo, birthdate: c.birthdate || '2003-01-01', contractEnd: '2099-11-16', fz: c.uid, card: true, icon: !!c.icon };
    }
    p.attributes = this.attrOf(c);   // 카드 능력치 그대로 (노쇠 · 성장 없음) + 강화
    p.team = this.F().team; p.level = 'first'; p.age = Data.ageOn(p.birthdate, Clock.today()); p.lv = c.lv || 0;
    const b0 = Attributes.ovrFree(c.attr, c.role);   // OVR 상한 없음 (판타지)
    p.ovr = (c.icon || c.rs ? Math.max(c.ovr, b0) : b0) + this.UP[c.lv || 0];   // ICON: 카드 OVR + 전용 특성 보너스(능력치 분류 +n)
    Squad.rate(p); p.pa = p.ca;   // 카드는 자라지 않는다 (뽑은 시즌 능력치)
    return p;
  },
  staffClone(c) {
    const id = 'fz-' + c.uid;
    if (c.coach) Coach.data[id] = { ...c.coach, head: false };
    return (this._cl[id] ||= { id, name: c.name, role: 'COACH', nation: c.nation, photo: c.photo, birthdate: c.birthdate, fz: c.uid, card: true, team: this.F().team });
  },
  _inj: 0,
  inject() {
    if (!this.on() || this._inj || !App.db) return; this._inj = 1;
    try {
      const F = this.F(), t = App.db.teams.find(x => x.id === F.team); if (!t) return;
      if (!F.init) {   // 처음 한 번: 실제 선수는 정해 둔 팀으로 (2군은 FA). 이적 기록으로 남아 저장 · 불러오기에도 그대로
        F.init = 1;
        t.players.filter(p => !p.fz).forEach(p => Contract.moveTo(p.id, 'free'));   // 전원 FA
        (t.cl || []).forEach(p => Contract.moveTo(p.id, 'free'));
        Squad.apply();
      }
      if (!t._fzStaff) { t._fzStaff = 1; const fr = App.db.free; (t.staff || []).filter(s => !s.fz).forEach(s => { if (fr) (fr.staff ||= []).push({ ...s, team: 'free', free: true }); }); }
      t.cl = []; t.academy = [];
      const st = App.state.starters = {};
      this.ROLES.forEach(r => { const u = F.lineup[r]; if (u && this.card(u)) st[r] = 'fz-' + u; });
      t.players = this.ROLES.map(r => this.card(F.lineup[r])).filter(Boolean).map(c => this.clone(c));   // 팀 선수는 주전 5명뿐 — 후보는 카드로만 (선수 상태 · 관계 · 숙련도 같은 화면에 안 나온다)
      t.players.sort((a, b) => ((st[b.role] === b.id) - (st[a.role] === a.id)) || (b.ovr - a.ovr)); MOCK.markSubs(t.players);
      t.staff = F.staff.map(u => this.card(u)).filter(Boolean).map(c => this.staffClone(c));
      if (typeof Traits !== 'undefined') Traits.cache = null;
    } finally { this._inj = 0; }
  },
  // ---------- 경기 보상 (하루가 넘어갈 때) ----------
  // ---------- 순위 보상: 내 팀이 뛴 대회가 끝나면 순위대로 코인 + 강화 보호권 ----------
  //   [코인, 보호권] — 정규 시즌: 1 · 2 · 3~4위 · 상위 절반 · 나머지 / 플레이오프 · 컵 · 국제대회: 우승 · 준우승 · 4강 · 나머지
  PRIZE: {
    regular: [[50000, 2], [35000, 1], [25000, 1], [15000, 0], [8000, 0]],
    playoffs: [[80000, 3], [50000, 2], [30000, 1], [20000, 1], [20000, 1]],
    event: [[40000, 2], [25000, 1], [15000, 0], [10000, 0], [10000, 0]],
    intl: [[150000, 5], [100000, 3], [60000, 2], [30000, 1], [30000, 1]],
    qual: [[30000, 1], [20000, 1], [15000, 0], [10000, 0], [10000, 0]],   // 예선 (플레이-인 · Road to MSI · 월즈 선발전 · Road to EWC): 우승이 아니라 진출 — 보상 팩 없음
  },
  // 우승 보상 팩 (코인 · 보호권에 더해서): 대회 기본 id → 팩. 목록에 없으면 플레이오프류 = 하이라이트 팩 · 정규 / 컵 / KeSPA = 프로 플러스 팩. null = 팩 없음
  CHAMP: { worlds: 'worlds', msi: 'msi', 'first-stand': 'elite-pick', ewc: 'elite-pick', 'lck-po': 'icon-sure', 'lpl-gf': 'icon-sure', 'lec-summerpo': 'icon-sure', 'lcs-summerpo': 'icon-sure', },
  champPack(e) { const b = e.base || String(e.id).split(':').pop(); if (Season.qual(b)) return null; if (b in this.CHAMP) return this.CHAMP[b]; return e.kind === 'playoffs' ? 'highlight' : e.kind === 'regular' || e.kind === 'event' ? 'plus' : null; },
  prizeOf(kind, place, n) { const T = this.PRIZE[kind] || this.PRIZE.event; return T[place === 1 ? 0 : place === 2 ? 1 : place <= 4 ? 2 : place <= Math.ceil(n / 2) ? 3 : 4]; },
  ranks() {
    const F = this.F(), my = F.team, ev = (F.ev ||= {});
    (Schedule.events || []).forEach(e => {
      if (ev[e.id] || e.kind === 'stove' || e.past || e.start < F.since || !Season.done(e.id)) return;
      const ms = Season.evMatches(e.id); if (!ms.some(m => Season.pair(m).includes(my))) return;
      const R = Season.ranking(e), place = R.indexOf(my) + 1; if (!place) return;
      const q = Season.qual(e.base), [c, pr] = this.prizeOf(q ? 'qual' : e.kind, place, R.length); ev[e.id] = { place, c, pr };
      FzVer.prize(e.id, place, R.length, c, pr); try { typeof Act !== 'undefined' && Act.gain('prize', c, `대회 상금 · ${place}위`); } catch (x) {}
      const gid = place === 1 ? this.champPack(e) : null, gpk = gid && Packs.LIST.find(x => x.id === gid); if (gpk) { (F.gift ||= []).push(gid); ev[e.id].gift = gid; }
      const pl = `${q ? '예선 ' : ''}${place}위`, msg = `${e.label || e.name} ${pl} — 🪙 +${c.toLocaleString()}${pr ? ` · 강화 보호권 +${pr}` : ''}${gpk ? ` · 🎁 ${gpk.name}` : ''}`;
      UI.toast(`판타지 순위 보상: ${msg}`, 5000);
      Inbox.push({ from: { name: '판타지', role: 'coach' }, subject: `판타지 순위 보상: ${e.label || e.name} ${pl}`, priority: 'normal', link: 'fantasy-club',
        body: `${e.label || e.name}이(가) 끝났습니다. 최종 ${pl} (${R.length}팀).\n\n보상: 🪙 ${c.toLocaleString()}${pr ? `, 강화 보호권 ${pr}장` : ''}${gpk ? `, ${gpk.name} (팩 상점 → 받은 보상 팩에서 열기)` : ''}\n\n강화 보호권: 강화에 실패해도 단계가 내려가지 않습니다 (강화 화면에서 사용).` });
    });
  },
  daily() {
    if (!this.on() || typeof Schedule === 'undefined' || !Schedule.matches) return;
    try { this.ranks(); } catch (e) { console.warn('[fantasy] 순위 보상', e); }
    const F = this.F(), my = F.team; let got = 0, w = 0, l = 0;
    Schedule.matches.forEach(m => {
      if ((m.t1 !== my && m.t2 !== my) || F.paid[m.id] || !Season.rec(m)) return;
      F.paid[m.id] = 1; const won = Season.winner(m) === my; won ? w++ : l++; got += won ? this.WIN : this.LOSS; FzVer.match(m.id, won, won ? this.WIN : this.LOSS);   // 경기마다 서버에 (서버가 경기 자리 · 리그 · 횟수를 확인)
    });
    try { FzEvent.settle(); } catch (e) {}
    if (!got) return;
    try { FzEvent.hit('play', w + l); if (w) FzEvent.hit('win', w); } catch (e) {}
    F.W += w; F.L += l;   // 코인은 위에서 경기마다 (Wallet.gain)
    try { if (typeof Act !== 'undefined') { if (w) Act.ev('fz_match', 'win', w, 0, `판타지 경기 · 승리 ${w}`); if (l) Act.ev('fz_match', 'loss', l, 0, `판타지 경기 · 패배 ${l}`); Act.gain('match', got, `경기 보상 · ${w}승 ${l}패`); } } catch (x) {}
    const srvMat = !F.admin, mats = w && !srvMat ? Packs.open({ mat: this.MAT_WIN, n: w }) : []; if (mats.length) this.gain(mats);
    if (w && srvMat) FzDraw.winMats(w);   // 서버 전용: 서버가 재료 카드를 뽑는다 (연결 전이면 모아 두었다가)   // 서버가 재료 카드를 뽑는다 (경기 보상 확인 뒤)
    UI.toast(`판타지 보상: ${w ? `승리 ${w}` : ''}${w && l ? ' · ' : ''}${l ? `패배 ${l}` : ''} → 🪙 +${got.toLocaleString()}${mats.length ? ` · 재료 카드 ${mats.map(c => Packs.MAT[c.mat][0]).join(' · ')}` : ''}`, 3500);
  },
  // ---------- 메뉴: 판타지 탭 추가 · 커리어 전용 화면 끄기 ----------
  GONE: { 'roster-challengers': 'fantasy-club', 'roster-academy': 'fantasy-club', 'roster-contracts': 'fantasy-club', 'recruit-search': 'fantasy-shop', 'recruit-fa': 'fantasy-shop', 'recruit-youth': 'fantasy-shop',
    'recruit-teams': 'fantasy-shop', 'recruit-coaches': 'fantasy-shop', 'recruit-retired': 'fantasy-shop', 'recruit-shortlist': 'fantasy-shop', 'recruit-offers': 'fantasy-club', 'career-packs': 'fantasy-shop', 'club-staff': 'fantasy-club', 'club-salary-cap': 'fantasy-club', 'club-finance': 'fantasy-club', 'club-sponsors': 'fantasy-club', 'club-board': 'fantasy-history', 'club-meeting': 'fantasy-history', 'club-history': 'fantasy-history', 'career-ranking': 'fantasy-ranking', 'career-chal': 'career-profile', 'career-reputation': 'career-profile', 'roster-relations': 'roster-condition' },
  // 판타지 메뉴 모양 — 관리자 통계 표도 이걸 그대로 써서 새 탭이 생기면 자동 반영
  navEdit(N) {
    N.splice(1, 0, { id: 'event', label: '이벤트', icon: 'gift', tabs: [['daily', '일일보상'], ['trade', '교환'], ['coupon', '쿠폰센터'], ['more', '기간 이벤트']] });   // 홈과 판타지 사이 (2026-12-08)
    N.splice(2, 0, { id: 'fantasy', label: '판타지', icon: 'cards', tabs: [['club', '내 카드'], ['collection', '컬렉션'], ['shop', '팩 상점'], ['online', '온라인 대련'], ['ranking', '랭킹'], ['history', '구단 역사']] });
    const R = N.find(m => m.id === 'roster'); R.tabs = R.tabs.filter(t => t[0] !== 'contracts'); R.tabs.forEach(t => { if (t[3]) t[3] = t[3].filter(g => !['roster-challengers', 'roster-academy', 'roster-relations'].includes(g[0])); });   // 선수 관계 · 팀합 화면도 없음
    const i = N.findIndex(m => m.id === 'recruit'); if (i >= 0) N.splice(i, 1);
    const C = N.find(m => m.id === 'club'); C.tabs = C.tabs.filter(t => !['money', 'staff', 'board', 'meeting'].includes(t[0]));   // 재정 · 스폰서 · 샐러리캡도 없음 (코인만) C.tabs.forEach(t => { if (t[3]) t[3] = t[3].filter(g => g[0] !== 'club-salary-cap'); });
    const ci = N.findIndex(m => m.id === 'club'); if (ci >= 0 && !N[ci].tabs.some(t => t[0] !== 'history')) N.splice(ci, 1);   // 구단 역사만 남으면 구단 메뉴는 빼고 판타지 > 구단 역사로 (2026-12-15)
    const K = N.find(m => m.id === 'career'); K.tabs = K.tabs.filter(t => t[0] !== 'packs' && t[0] !== 'ranking' && t[0] !== 'chal');
    K.tabs.forEach(t => { if (t[3]) t[3] = t[3].filter(g => g[0] !== 'career-reputation'); });   // 평판(감독 구직 수준)은 커리어 전용   // 랭킹은 판타지 > 랭킹 하나만
    return N;
  },
  nav() {
    if (!this.on() || this._nav) return; this._nav = 1;
    NAV_ICON.cards = 'M4 7h11v14H4zM9 3h11v14';
    NAV_ICON.gift = 'M3 9h18v4H3zM5 13h14v8H5zM12 9v12M12 9c-2-4-6-4-6-1s4 1 6 1c2 0 6 2 6-1s-4-3-6 1';
    this.navEdit(NAV);
    Object.assign(NAV_GONE, this.GONE); Nav.DEFAULT = 'portal-overview';
  },
  // ---------- 컬렉션: 카드 시즌별 도감 — 한 번이라도 가진 카드는 공개, 아직 못 뽑은 카드는 검은 카드에 ? ----------
  //   새 시즌은 SEASONS에 한 줄 추가: cards()가 그 시즌 카드 목록 (아직 안 나온 시즌은 slots만 — 전부 ?)
  SEASONS: [
    { id: 'live', name: 'LIVE 27', desc: '4대 리그 현역 선수 · 1군과 2군(CL · 아카데미)', cards: () => Packs.pool().live, key: c => 'l:' + c.id },
    { id: 'icon', name: 'ICON', desc: '각 리그를 빛낸 레전드', cards: () => Packs.pool().icon, key: c => 'i:' + c.id },
    { id: 'rs27', name: 'RS27', desc: '라이징 스타 27 — 2027 시즌 유망 신인 24명', cards: () => Packs.pool().rs, key: c => 'RS27:' + c.id },
    { id: 'allpro26', name: 'AP26', desc: 'ALL-PRO 26 — 2026 올해의 선수 · 라인별 3명', slots: 15, soon: 1, bg: 'assets/img/packs/bg-allpro26.webp' },   // 표시 이름은 AP26 (설명에만 ALL-PRO 26 전체 이름) · bg: 카드 · 전광판 뒷배경 (아직 안 씀)
  ],
  colKey(c) { return (c.icon ? 'i:' : c.season ? c.season + ':' : 'l:') + c.id; },
  collection(el) {
    const F = this.F(); F.seen ||= {}; F.cards.forEach(c => { if (!c.mat && !c.staff) F.seen[this.colKey(c)] = 1; });   // 팔거나 강화 재료로 써도 도감에는 남는다
    const sel = this.SEASONS.find(x => x.id === this._col) || this.SEASONS[0];
    const unk = (lb = '') => `<div class="pk-card xs fz-unk"><b>?</b>${lb ? `<small>${lb}</small>` : ''}</div>`;
    const stat = S => { const L = S.cards ? S.cards() : []; const n = L.filter(c => F.seen[S.key(c)]).length; return [n, L.length || S.slots || 0]; };
    const grid = L => `<div class="pk-grid fz-colg">${L.map(c => F.seen[sel.key(c)] ? Packs.card(c, 'xs') : unk()).join('')}</div>`;
    let body;
    if (sel.soon) body = `<p class="fz-colsoon">공개 예정 — 시즌이 열리면 여기에 카드가 채워집니다.</p>${sel.id === 'allpro26' && typeof Vote !== 'undefined' && Vote.on() && Vote.open() ? `<div class="fz-vote">${Vote.sample()}<div><b>AP26 선수는 투표로 정합니다</b><p>라인별 1~3명을 골라 주세요. 투표하면 출시 때 AP26 카드 1장을 무작위로 드립니다.</p><button class="btn-primary" data-vote>투표하러 가기</button></div></div>` : ''}<div class="pk-grid fz-colg">${Array.from({ length: sel.slots }, (_, i) => unk(['TOP', 'JGL', 'MID', 'BOT', 'SUP'][i % 5])).join('')}</div>`;
    else { const L = sel.cards().slice().sort((a, b) => b.ovr - a.ovr || (a.name < b.name ? -1 : 1));
      body = Packs.LGS.map(lg => { const M = L.filter(c => c.league === lg); if (!M.length) return ''; const n = M.filter(c => F.seen[sel.key(c)]).length;
        const M2 = M.filter(c => c.cl);
        return `<div class="fz-collg"><div class="fz-colh">${Packs.lgLogo(lg, 'big')}<b>${lg}</b><small>${n} / ${M.length}</small></div>${M2.length ? `<h4 class="fz-colsub">1군</h4>${grid(M.filter(c => !c.cl))}<h4 class="fz-colsub">2군 · 아카데미</h4>${grid(M2)}` : grid(M)}</div>`; }).join(''); }
    const [n, N] = stat(sel);
    el.innerHTML = `<div class="cr-page pk-page">
      <div class="card pk-head"><div><h2>컬렉션 <small>판타지</small></h2><p>한 번이라도 뽑은 카드가 시즌별로 채워집니다. 판매하거나 강화 재료로 써도 기록은 남아요. 아직 못 뽑은 카드는 <b>?</b>로 보입니다.</p></div></div>
      <div class="fz-coltabs">${this.SEASONS.map(S => { const [a, b] = stat(S); return `<button data-col="${S.id}" class="${S.id === sel.id ? 'on' : ''}"><b>${S.name}</b><small>${S.soon ? '공개 예정' : `${a} / ${b}`}</small></button>`; }).join('')}</div>
      <div class="card"><div class="card-head"><h3>${sel.name} <small>${sel.desc}</small></h3></div>
        ${sel.soon ? '' : `<div class="fz-colbar"><i style="width:${N ? n / N * 100 : 0}%"></i><span>${n} / ${N} · ${N ? Math.floor(n / N * 100) : 0}%</span></div>`}
        ${body}</div></div>`;
    el.onclick = e => { if (e.target.closest('[data-vote]')) return Vote.show(); const t = e.target.closest('[data-col]'); if (t) { this._col = t.dataset.col; this.collection(el); } };
  },
  // ---------- 내 카드 화면 ----------
  club(el) {
    const F = this.F(), t = App.db.teams.find(x => x.id === F.team), mine = F.cards.filter(c => !c.staff && !c.mat).sort((a, b) => this.cur(b) - this.cur(a)), staff = F.cards.filter(c => c.staff).sort((a, b) => b.ovr - a.ovr), mats = F.cards.filter(c => c.mat).sort((a, b) => b.ovr - a.ovr || b.uid - a.uid);
    const used = u => Object.values(F.lineup).includes(u) || F.staff.includes(u);
    const slot = r => { const c = this.card(F.lineup[r]); return `<div class="fc-slot">${c ? `<div data-uid="${c.uid}">${Packs.card(this.view(c), 'sm')}</div>` : `<div class="fz-ph">${G.pos(r)}<span>${G.ROLE_KO[r]}</span><small>빈 자리</small></div>`}<b>${G.ROLE_KO[r]}</b></div>`; };
    const avg = this.avg(this.ROLES.map(r => this.card(F.lineup[r])).filter(Boolean).map(c => ({ ovr: this.cur(c) })));
    el.innerHTML = `<div class="cr-page fc-page">
      <div class="card fc-head">${G.team(t, 'fz-tlogo')}<div><h2>${UI.esc(t.name)} <small>판타지</small></h2><p>${F.W}승 ${F.L}패 · 카드 ${mine.length}장 · 스태프 ${staff.length}장 · 주전 평균 OVR <b>${avg.toFixed(1)}</b></p></div>
        <div class="pk-coins">${F.admin ? '<b class="fz-adm">관리자</b> 🪙 ∞ <small>🛡 ∞</small>' : `🪙 ${F.coins.toLocaleString()} <small>🛡 ${F.prot || 0}</small>`}</div><a class="btn-primary" href="#fantasy-shop">팩 상점</a></div>
      <div class="card"><div class="card-head"><h3>주전 라인업 <small>카드를 누르면 카드 프로필 · 주전 지정 · 판매</small></h3><button class="btn-primary sm" data-best title="선수 · 코치를 기준을 골라 자동으로 구성합니다">최적 팀 자동 구성</button></div>
        <div class="fc-line">${this.ROLES.map(slot).join('')}<div class="fz-sep"></div>${[0, 1, 2].map(i => { const c = this.card(F.staff[i]); return `<div class="fc-slot">${c ? `<div data-uid="${c.uid}">${Packs.card(this.view(c), 'sm')}</div>` : `<div class="fz-ph"><b>COACH</b><small>빈 자리</small></div>`}<b>코치 ${i + 1}</b></div>`; }).join('')}</div></div>
      <div class="card"><div class="card-head"><h3>🎮 선수 카드 <small>${mine.length}장</small></h3><button class="btn-ghost sm" data-bulk>일괄 판매</button></div><div class="pk-grid fc-grid">${mine.map(c => `<div data-uid="${c.uid}" class="${used(c.uid) ? 'fc-on' : ''}">${Packs.card(this.view(c), 'sm')}</div>`).join('')}</div></div>
      <div class="card"><div class="card-head"><h3>🧑‍🏫 코치 카드 <small>${staff.length}장 · 최대 3명 배치 · 배치한 코치의 육성 능력치가 강화 성공 확률을 올립니다: 지금 ×${this.coachMul().toFixed(2)}</small></h3><button class="btn-ghost sm" data-bulk="co">일괄 판매</button></div><div class="pk-grid fc-grid">${staff.map(c => `<div data-uid="${c.uid}" class="${used(c.uid) ? 'fc-on' : ''}">${Packs.card(this.view(c), 'sm')}</div>`).join('') || '<p class="pk-note">스태프 팩에서 코치 카드를 뽑을 수 있습니다.</p>'}</div></div>
      <div class="card"><div class="card-head"><h3>재료 카드 <small>${mats.length}장 · 강화 전용 (경기 출전 불가) · ${Object.entries(Packs.MAT).map(([k, [n]]) => `${n} ${mats.filter(c => c.mat === k).length}`).join(' · ')}</small></h3><button class="btn-ghost sm" data-bulk="mat">일괄 판매</button></div><div class="pk-grid fc-grid">${mats.map(c => `<div data-uid="${c.uid}">${Packs.card(c, 'sm')}</div>`).join('') || '<p class="pk-note">팩 상점의 재료 팩 · 경기 승리로 얻습니다. 강화할 때 재료로 쓰세요.</p>'}</div></div>
    </div>`;
    this._el = el;
    // 선수 · 코치 · 재료 카드 묶음 접기 (제목 줄 누르기) — 접은 상태는 이 기기에 기억
    { let FO = {}; try { FO = JSON.parse(localStorage.getItem('lm27.fzFold') || '{}'); } catch (e) {}
      el.querySelectorAll('.card').forEach(cd => { const h = cd.querySelector(':scope > .card-head h3'); const m = h && /(선수|코치|재료) 카드/.exec(h.textContent); if (!m) return;
        const k = m[1]; cd.classList.add('fz-fold'); cd.classList.toggle('folded', !!FO[k]);
        cd.querySelector(':scope > .card-head').addEventListener('click', ev => { if (ev.target.closest('button,a,select')) return; ev.stopPropagation(); const f = cd.classList.toggle('folded'); FO[k] = f ? 1 : 0; try { localStorage.setItem('lm27.fzFold', JSON.stringify(FO)); } catch (e) {} }); }); }
    el.onclick = e => { if (e.target.closest('[data-best]')) return this.bestTeam(el); { const bk = e.target.closest('[data-bulk]'); if (bk) return this.bulkSell(bk.dataset.bulk || 'pl'); } const u = e.target.closest('[data-uid]'); if (u) { const c = this.card(+u.dataset.uid); if (c) this.show(c); } };   // 카드를 누르면 프로필 · 주전 지정 · 배치 · 판매
  },
  // ---------- 일괄 판매 ----------
  //   조건(OVR 이하 · 중복만 · 재료 포함)으로 고른 뒤, 미리보기에서 카드를 눌러 빼거나 넣고 한 번에 판다
  //   주전 · 배치한 코치 카드는 언제나 제외. ICON · 강화한 카드는 켜야만 들어간다
  BULK_KEY: 'lm27.fzBulk',
  //   kind: 'pl' 선수 (기존 그대로) · 'co' 코치 카드 · 'mat' 재료 카드
  bulkSell(kind = 'pl') {
    const F = this.F(), KEY = kind === 'pl' ? this.BULK_KEY : this.BULK_KEY + '.' + kind; let o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    o = { max: 79, dup: false, mat: false, icon: false, lv: false, ...o };
    const off = new Set(), used = u => Object.values(F.lineup).includes(u) || F.staff.includes(u);
    const pick = () => {
      if (kind === 'mat') return F.cards.filter(c => c.mat);
      if (kind === 'co') {
        const best = {};
        if (o.dup) F.cards.filter(c => c.staff).forEach(c => { const b = best[c.id]; if (!b || (used(c.uid) && !used(b.uid)) || (used(c.uid) === used(b.uid) && this.cur(c) > this.cur(b))) best[c.id] = c; });
        return F.cards.filter(c => c.staff && !used(c.uid) && (!o.dup || best[c.id].uid !== c.uid) && (o.max >= 999 || this.cur(c) <= o.max)).sort((a, b) => this.cur(b) - this.cur(a));
      }
      const L = F.cards.filter(c => !c.staff && !used(c.uid) && (c.mat ? o.mat : (o.icon || !c.icon) && (o.lv || !c.lv)));
      const best = {};   // 중복만: 같은 선수는 가장 좋은 카드 1장 남김 (주전으로 쓰는 카드가 있으면 그 카드)
      if (o.dup) F.cards.filter(c => !c.staff && !c.mat).forEach(c => { const b = best[c.id]; if (!b || (used(c.uid) && !used(b.uid)) || (used(c.uid) === used(b.uid) && this.cur(c) > this.cur(b))) best[c.id] = c; });
      const out = L.filter(c => c.mat || ((!o.dup || best[c.id].uid !== c.uid) && (o.max >= 999 || this.cur(c) <= o.max)));
      return out.sort((a, b) => (!!a.mat - !!b.mat) || this.cur(b) - this.cur(a));
    };
    const back = UI.modal({ title: kind === 'co' ? '코치 카드 일괄 판매' : kind === 'mat' ? '재료 카드 일괄 판매' : '일괄 판매', body: '<div class="bk-sell"></div>', actions: [{ label: '취소' }, { label: '판매', primary: true, onClick: () => {
      const L = pick().filter(c => !off.has(c.uid)); if (!L.length) { UI.toast('팔 카드가 없습니다'); return false; }
      const sum = L.reduce((a, c) => a + this.SELL(c), 0), ids = new Set(L.map(c => c.uid));
      if (this.srvNo()) return false;
      if (FzVer.on() && !F.admin) { FzVer.sell(L, add => { F.cards = F.cards.filter(c => !ids.has(c.uid)); ids.forEach(u => delete this._cl['fz-' + u]); UI.toast(`카드 ${L.length}장 판매 · 🪙 +${Number(add).toLocaleString()}`, 4000); Squad.apply(); if (this._el && this._el.isConnected) this.club(this._el); }); return; }   // 서버가 판매가를 계산
      F.cards = F.cards.filter(c => !ids.has(c.uid)); Wallet.gain(sum, 'sell', `${L.length}|${Math.min(...ids)}|${Math.max(...ids)}|${sum}`); try { typeof Act !== 'undefined' && Act.gain('sell', sum, `카드 ${L.length}장 판매`); } catch (x) {} ids.forEach(u => delete this._cl['fz-' + u]);
      try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
      UI.toast(`카드 ${L.length}장 판매 · 🪙 +${sum.toLocaleString()}`, 4000);
      Squad.apply(); if (this._el && this._el.isConnected) this.club(this._el);
    } }] });
    back.querySelector('.modal').classList.add('bk-modal');
    const box = back.querySelector('.bk-sell'), btn = back.querySelector('.modal-foot .btn-primary');
    const draw = () => {
      const L = pick(), on = L.filter(c => !off.has(c.uid)), sum = on.reduce((a, c) => a + this.SELL(c), 0);
      box.innerHTML = `${kind === 'mat' ? '' : `<div class="bk-f">
          <label class="bk-ovr">OVR <b>${o.max >= 999 ? '전부' : o.max + ' 이하'}</b><input type="range" min="60" max="100" step="1" value="${Math.min(100, o.max >= 999 ? 100 : o.max)}" data-k="max"></label>
          <label><input type="checkbox" data-k="dup" ${o.dup ? 'checked' : ''}> 중복만 (같은 ${kind === "co" ? "코치" : "선수"}는 가장 좋은 1장 남김)</label>
${kind === 'pl' ? `
          <label><input type="checkbox" data-k="mat" ${o.mat ? 'checked' : ''}> 재료 카드 포함</label>
          <label><input type="checkbox" data-k="lv" ${o.lv ? 'checked' : ''}> 강화한 카드 포함</label>
          <label><input type="checkbox" data-k="icon" ${o.icon ? 'checked' : ''}> ICON 포함</label>` : ''}
        </div>`}
        <p class="bk-sum">선택 <b>${on.length}장</b> · 받는 코인 <b>🪙 ${sum.toLocaleString()}</b>${off.size ? ` <small>(${L.length - on.length}장 뺌)</small>` : ''}<small> · 주전 · 배치한 코치는 팔지 않습니다 · 카드를 눌러 빼거나 다시 넣기</small></p>
        <div class="pk-grid fc-grid bk-grid">${L.map(c => `<div data-u="${c.uid}" class="${off.has(c.uid) ? 'bk-off' : 'fc-sel'}">${Packs.card(this.view(c), 'xs')}<span class="bk-pr">🪙 ${this.SELL(c).toLocaleString()}</span></div>`).join('') || '<p class="pk-note">조건에 맞는 카드가 없습니다.</p>'}</div>`;
      btn.textContent = on.length ? `${on.length}장 판매 · 🪙 ${sum.toLocaleString()}` : '판매'; btn.disabled = !on.length;
      box.querySelectorAll('input[data-k]').forEach(i => {
        const val = () => i.type === 'checkbox' ? i.checked : (+i.value >= 100 ? 999 : +i.value);
        if (i.type === 'range') i.oninput = () => { i.previousElementSibling.textContent = +i.value >= 100 ? '전부' : i.value + ' 이하'; };   // 끄는 동안은 글자만, 놓으면 다시 고른다
        i.onchange = () => { o[i.dataset.k] = val(); off.clear(); draw(); };
      });
      box.querySelectorAll('[data-u]').forEach(d => { d.onclick = () => { const u = +d.dataset.u; off.has(u) ? off.delete(u) : off.add(u); draw(); }; });
    };
    draw();
  },
  act(el, a, uid) {
    const F = this.F(), c = this.card(uid); if (!c) return;
    if (a === 'view') return this.show(c);
    if (a === 'up') { document.querySelectorAll('.ip-stage').forEach(x => x.remove()); return this.upgrade(uid); }
    if (a === 'start') F.lineup[c.role] = uid;
    if (a === 'staff') { if (F.staff.length >= 3) return UI.toast('스태프는 3명까지 배치할 수 있습니다. 먼저 한 명을 해제하세요'); F.staff.push(uid); }
    if (a === 'unstaff') F.staff = F.staff.filter(x => x !== uid);
    if (a === 'sell' && !c._srv && this.srvNo()) return;
    if (a === 'sell' && FzVer.on() && !F.admin && !c._srv) return FzVer.sell([c], () => { c._srv = 1; this.act(el, a, uid); });   // 서버가 판매가를 계산한 뒤
    if (a === 'sell') { F.cards = F.cards.filter(x => x.uid !== uid); if (!c._srv) Wallet.gain(this.SELL(c), 'sell', `1|${c.uid}|${c.uid}|${this.SELL(c)}`); try { typeof Act !== 'undefined' && Act.gain('sell', this.SELL(c), `${c.name} 카드 판매`); } catch (x) {} delete this._cl['fz-' + uid]; UI.toast(`${c.name} 카드 판매 · 🪙 +${this.SELL(c).toLocaleString()}`); }
    if (a === 'start') UI.toast(`${c.name} → ${G.ROLE_KO[c.role]} 주전`);
    Squad.apply(); if (el && el.isConnected && Router.current() === 'fantasy-club') this.club(el); else if (typeof Nav !== 'undefined') Router.go(Router.current());
  },
  // 최적 팀 자동 구성 (2026-12-15): 누르면 바로 바꾸지 않고 기준을 고른다 — 선수(OVR 기준) · 코치(특성)
  bestTeam(el) {
    const F = this.F(), staff = F.cards.filter(c => c.staff), TR = {};
    const seenT = {}; staff.forEach(c => (c.traits || []).forEach(t => { (seenT[t] ||= new Set()).add(c.id); }));
    Object.entries(seenT).forEach(([t, S]) => { TR[t] = S.size; });
    const trDesc = n => { try { const x = Object.values(Coach.TRAITS).find(t => t[0] === n); return x ? x[1] || '' : ''; } catch (e) { return ''; } };
    const P = [['cur', '현재 OVR (강화 포함)', '라인마다 강화까지 더한 지금 OVR이 가장 높은 카드'], ['base', '기본 OVR (강화 전)', '강화 전 카드 OVR이 가장 높은 카드 — 같으면 현재 OVR'], ['lv', '강화 단계', '강화를 가장 많이 한 카드 — 같으면 현재 OVR'], ['keep', '선수는 그대로', '선수 라인업은 바꾸지 않음']];
    const C = [['ovr', '코치 OVR 순', '특성과 상관없이 OVR이 높은 코치 3명'], ...Object.keys(TR).sort((a, b) => TR[b] - TR[a] || a.localeCompare(b)).map(t => ['t:' + t, `✦ ${t}`, `${trDesc(t) ? trDesc(t) + ' · ' : ''}이 특성 코치 ${TR[t]}명 중 OVR 높은 순`]), ['keep', '코치는 그대로', '코치 배치는 바꾸지 않음']];
    const f1 = x => x ? x.toFixed(1) : '-';
    const ovrOf = (nm, v) => { const o = this.bestOvr(this.bestPick(nm === 'btp' ? v : 'keep', nm === 'btc' ? v : 'keep')); return nm === 'btp' ? `주전 평균 OVR ${f1(o.pl)}` : `코치 평균 OVR ${f1(o.co)}`; };
    const opt = (nm, L, on) => L.map(([v, l, d]) => `<label class="bt-opt"><input type="radio" name="${nm}" value="${UI.esc(v)}"${v === on ? ' checked' : ''}><span><b>${UI.esc(l)} <em class="bt-ovr">${ovrOf(nm, v)}</em></b><small>${UI.esc(d)}</small></span></label>`).join('');
    const back = UI.modal({ title: '최적 팀 자동 구성', body: `<div class="bt-set"><p class="bt-sum"></p><h4>선수 — 어떤 기준으로 고를까요?</h4><div class="bt-list">${opt('btp', P, 'cur')}</div>
      <h4>코치 — 어떤 특성으로 3명을 고를까요?</h4>${staff.length ? `<div class="bt-list bt-co">${opt('btc', C, 'ovr')}</div><p class="pk-note">특성을 고르면 그 특성을 가진 코치를 OVR 높은 순으로 넣고, 3명이 안 되면 남은 자리는 다른 코치 중 OVR 높은 순으로 채워요.</p>` : '<p class="pk-note">가진 코치 카드가 없어요.</p>'}</div>`,
      actions: [{ label: '취소' }, { label: '구성하기', primary: true, onClick: () => { const b = [...document.querySelectorAll('.modal-back .bt-set')].pop(); const v = n => (b.querySelector(`input[name="${n}"]:checked`) || {}).value; this.bestApply(el, v('btp') || 'cur', v('btc') || 'keep'); } }] });
    // 고른 기준으로 구성하면 몇 OVR이 되는지 (지금 → 구성 후)
    const bx = back.querySelector('.bt-set'), sum = bx.querySelector('.bt-sum');
    const upd = () => { const v = n => (bx.querySelector(`input[name="${n}"]:checked`) || {}).value || 'keep', now = this.bestOvr({ lineup: F.lineup, staff: F.staff }), o = this.bestOvr(this.bestPick(v('btp'), v('btc'))), d = (a, b) => { const x = b - a; return Math.abs(x) < .05 ? '' : ` <i class="${x > 0 ? 'up' : 'dn'}">${x > 0 ? '+' : ''}${x.toFixed(1)}</i>`; };
      sum.innerHTML = `구성 후 — 주전 평균 OVR <b>${f1(o.pl)}</b>${d(now.pl, o.pl)}${staff.length ? ` · 코치 평균 OVR <b>${f1(o.co)}</b>${d(now.co, o.co)}` : ''} <small>(지금 ${f1(now.pl)}${staff.length ? ` · ${f1(now.co)}` : ''})</small>`; };
    bx.addEventListener('change', upd); upd();
  },
  // 고르기만 (적용 X): 선수 기준 pm → 라인업, 코치 기준 cm → 스태프 3명. 미리보기 OVR과 실제 적용이 같은 결과를 쓴다
  bestPick(pm, cm) {
    const F = this.F(), lineup = { ...F.lineup }; let staff = F.staff.slice(), trN = 0;
    if (pm !== 'keep') {
      const key = pm === 'base' ? (a, b) => (b.ovr - a.ovr) || (this.cur(b) - this.cur(a)) : pm === 'lv' ? (a, b) => ((b.lv || 0) - (a.lv || 0)) || (this.cur(b) - this.cur(a)) : (a, b) => this.cur(b) - this.cur(a) || b.ovr - a.ovr;
      this.ROLES.forEach(r => { const b = F.cards.filter(c => !c.staff && !c.mat && c.role === r).sort(key)[0]; if (b) lineup[r] = b.uid; });
    }
    if (cm !== 'keep') {
      const all = F.cards.filter(c => c.staff).sort((a, b) => b.ovr - a.ovr), seen = new Set(), st = [];
      const add = c => { if (st.length < 3 && !seen.has(c.id)) { seen.add(c.id); st.push(c.uid); return true; } return false; };
      if (cm.startsWith('t:')) { const t = cm.slice(2); all.filter(c => (c.traits || []).includes(t)).forEach(c => { if (add(c)) trN++; }); }
      all.forEach(add); staff = st;
    }
    return { lineup, staff, trN };
  },
  // 미리보기: 주전 5명 평균 OVR(강화 포함) · 코치 3명 평균 OVR
  bestOvr(pk) {
    const avg = L => L.length ? L.reduce((a, b) => a + b, 0) / L.length : 0;
    const pl = this.ROLES.map(r => this.card(pk.lineup[r])).filter(Boolean).map(c => this.cur(c)), co = pk.staff.map(u => this.card(u)).filter(Boolean).map(c => c.ovr || 0);
    return { pl: avg(pl), plN: pl.length, co: avg(co), coN: co.length };
  },
  bestApply(el, pm, cm) {
    const F = this.F(), pk = this.bestPick(pm, cm), trN = pk.trN; let ch = 0;
    if (pm !== 'keep') this.ROLES.forEach(r => { if (pk.lineup[r] != null && F.lineup[r] !== pk.lineup[r]) { F.lineup[r] = pk.lineup[r]; ch++; } });
    if (cm !== 'keep') { const st = pk.staff; if (st.join() !== F.staff.join()) { if (st.some(u => !F.staff.includes(u)) || st.length !== F.staff.length) ch++; F.staff = st; } }
    UI.toast(ch ? `팀을 구성했어요${cm.startsWith('t:') ? ` — '${cm.slice(2)}' 코치 ${trN}명${trN < 3 ? ' + OVR 순 채움' : ''}` : ''}` : '이미 그 기준의 최적 팀이에요');
    Squad.apply(); if (typeof Fantasy.saveSoon === 'function') Fantasy.saveSoon();
    if (el && el.isConnected) this.club(el);
  },

  // ---------- 선수단 화면(판타지): 후보 · 코치는 카드로 ----------
  bench() {
    const F = this.F(), on = u => Object.values(F.lineup).includes(u), pl = F.cards.filter(c => !c.staff && !c.mat && !on(c.uid)).sort((a, b) => this.cur(b) - this.cur(a));
    const st = F.staff.map(u => this.card(u)).filter(Boolean), cd = c => `<div data-uid="${c.uid}">${Packs.card(this.view(c), 'sm')}</div>`;
    return `<div class="panel fz-bench" onclick="const u=event.target.closest('[data-uid]');if(u){const c=Fantasy.card(+u.dataset.uid);if(c)Fantasy.show(c)}">
        <div class="panel-title">코칭스태프 <small>${st.length}/3</small></div><div class="pk-grid fc-grid">${st.map(cd).join('') || '<p class="pk-note">배치된 코치가 없습니다.</p>'}</div>
        <div class="panel-title">후보 카드 <small>${pl.length}장 · 누르면 주전 지정 · 강화 · 판매</small></div><div class="pk-grid fc-grid">${pl.map(cd).join('') || '<p class="pk-note">후보 카드가 없습니다.</p>'}</div>
      </div>`;
  },
  // ---------- 강화 화면 ----------
  SKIP_KEY: 'lm27.fzUgSkip', SORT_KEY: 'lm27.fzUgSort', WARN_KEY: 'lm27.fzUgNoWarn',
  // 재료로 갈면 아까운 카드: ICON · 강화된 카드 · OVR 80 이상
  precious(x) { return !!(x && !x.mat && (x.icon || x.lv || (x.ovr || 0) >= 80)); },
  // 강화 전후 능력치 차이 (이름 · 전 · 후 · 차이), 많이 바뀐 순
  attrDiff(A0, A1) {
    const lab = this._lab ||= Object.assign({}, ...Object.values(Attributes.groups).map(g => g.keys), ...Object.values(Attributes.role));
    const out = [];
    ['physical', 'macro', 'mental', 'role'].forEach(g => Object.keys({ ...(A0[g] || {}), ...(A1[g] || {}) }).forEach(k => {
      const a = (A0[g] || {})[k] || 0, b = (A1[g] || {})[k] || 0; if (Math.abs(b - a) >= .05) out.push({ n: lab[k] || k, a, b, d: b - a });
    }));
    return out.sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  },
  f1(v) { return (Math.round(v * 10) / 10).toFixed(1); },
  rowsHtml(L) {
    const sg = v => (v > 0 ? '+' : '') + this.f1(v);
    return `<div class="ua-row ovr" style="--i:0"><span>OVR</span><b>${L.o0}</b><em>→</em><b>${L.o1}</b><small class="${L.o1 > L.o0 ? 'up' : L.o1 < L.o0 ? 'dn' : ''}">${L.o1 === L.o0 ? '±0' : (L.o1 > L.o0 ? '+' : '') + (L.o1 - L.o0)}</small></div>`
      + (L.rows.length ? L.rows.map((r, i) => `<div class="ua-row" style="--i:${i + 1}"><span>${r.n}</span><b>${this.f1(r.a)}</b><em>→</em><b>${this.f1(r.b)}</b><small class="${r.d > 0 ? 'up' : 'dn'}">${sg(r.d)}</small></div>`).join('') : '<p class="ua-none">능력치 변화 없음</p>');
  },
  // 결과 요약 (강화 창 오른쪽): OVR 변화 + 많이 바뀐 능력치
  lastHtml(L) {
    const t = L.res === 'ok' ? `성공 · ${L.lv}강` : L.res === 'kept' ? `실패 · 보호권으로 ${L.lv}강 유지` : `실패 · ${L.lv0}강 → ${L.lv}강`;
    return `<div class="ug-last ${L.res}"><b>${t}</b> <span>OVR ${L.o0} → ${L.o1}</span>${L.rows.length ? `<div>${L.rows.slice(0, 8).map(r => `<i class="${r.d > 0 ? 'up' : 'dn'}">${r.n} ${r.d > 0 ? '+' : ''}${this.f1(r.d)}</i>`).join('')}${L.rows.length > 8 ? `<i>외 ${L.rows.length - 8}개</i>` : ''}</div>` : ''}</div>`;
  },
  // 강화 연출: 재료가 빨려 들어감 → 충전 → 결과(성공 빛 · 실패 균열 · 보호막) → 오른 능력치. 건너뛰기 가능
  ugPlay(ov, d, sfx, done) {
    const L = d.last, el = document.createElement('div'), T = [], at = (ms, f) => T.push(setTimeout(f, ms)), n = d.mats.length;
    el.className = 'ug-anim';
    el.innerHTML = `<div class="ua-sky"></div><div class="ua-core"><i class="ua-ring"></i><i class="ua-ring r2"></i><i class="ua-rays"></i>
        <div class="ua-card">${d.pre}</div>${d.mats.map((h, i) => `<div class="ua-mat" style="--a:${Math.round(i * 360 / n + (n === 2 ? 0 : -90))}deg;--d:${i * .12}s">${h}</div>`).join('')}
        ${Array.from({ length: 14 }, (_, i) => `<i class="ua-spark" style="--a:${i * 360 / 14}deg;--l:${90 + (i % 3) * 40}px"></i>`).join('')}</div>
      <p class="ua-cap">${L.nx}강 도전</p><div class="ua-out"></div><button class="ua-skip">건너뛰기 ▶▶</button>`;
    ov.appendChild(el);
    const card = el.querySelector('.ua-card'), cap = el.querySelector('.ua-cap'), out = el.querySelector('.ua-out'), btn = el.querySelector('.ua-skip');
    let shown = false, ended = false;
    const reveal = () => {
      if (shown) return; shown = true;
      el.classList.add('reveal', L.res); card.innerHTML = d.post + (L.res === 'no' ? '<i class="ug-boom"></i>' : '');
      cap.textContent = L.res === 'ok' ? `강화 성공! ${L.lv}강` : L.res === 'kept' ? `실패 · 보호권으로 ${L.lv}강 유지` : `강화 실패 · ${L.lv}강`;
      sfx();
    };
    const stats = () => { reveal(); if (ended) return; ended = true; out.innerHTML = this.rowsHtml(L); el.classList.add('done'); btn.textContent = '확인'; };
    const close = () => { T.forEach(clearTimeout); el.remove(); done(); };
    el.onclick = e => { e.stopPropagation(); if (e.target.closest('.ua-skip')) { if (ended) close(); else { T.forEach(clearTimeout); el.classList.add('fast'); stats(); } } };
    at(60, () => el.classList.add('feed'));
    at(950, () => { el.classList.add('charge'); cap.textContent = '강화 중…'; PackFX.sfx('shake'); });
    at(2400, reveal);
    at(3000, stats);
  },
  upgrade(uid) {
    const F = this.F(), c = this.card(uid); if (!c || c.staff) return;
    const used = u => Object.values(F.lineup).includes(u) || F.staff.includes(u);
    const ov = document.createElement('div'); ov.className = 'ug-stage'; document.body.appendChild(ov);
    let sel = [], busy = 0, res = null, guard = false, last = null, skip = false;
    let warn = null, noWarn = false;
    try { skip = !!Store.get(this.SKIP_KEY); noWarn = !!Store.get(this.WARN_KEY); } catch (e) {}
    // 재료 정렬 (기억함). ICON도 똑같이 정렬 — 대신 아까운 카드를 갈 때 경고
    const SORTS = [['cheap', '싼 재료 먼저'], ['fill', '게이지 많이 차는 순'], ['ovrD', 'OVR 높은 순'], ['ovrA', 'OVR 낮은 순'], ['role', '같은 포지션 먼저'], ['new', '최근 얻은 순']];
    let sort = 'cheap'; try { const v = Store.get(this.SORT_KEY); if (SORTS.some(x => x[0] === v)) sort = v; } catch (e) {}
    const cmp = (a, b) => ({
      cheap: () => this.cur(a) - this.cur(b), fill: () => this.fill(b, c) - this.fill(a, c) || this.cur(a) - this.cur(b), ovrD: () => this.cur(b) - this.cur(a), ovrA: () => this.cur(a) - this.cur(b),
      role: () => (b.role === c.role) - (a.role === c.role) || this.cur(a) - this.cur(b), new: () => b.uid - a.uid })[sort]();
    const draw = () => {
      // 다시 그려도 보던 자리 그대로 (예전에는 재료를 누를 때마다 맨 위로 튀었다 — 베타 제보)
      const box0 = ov.querySelector('.ug-box'), y0 = box0 ? box0.scrollTop : 0, py0 = ov.scrollTop;
      const lv = c.lv || 0, nx = lv + 1, g = this.gauge(c, sel.map(u => this.card(u))), p = this.chance(c, sel);
      const pool = F.cards.filter(x => x.uid !== uid && !x.staff && !used(x.uid)).sort(cmp);
      ov.innerHTML = `<div class="ug-box">
        <div class="ug-top"><h3>카드 강화</h3><button class="ug-x" data-u="close">닫기</button></div>
        <div class="ug-main">
          <div class="ug-card${res ? ' ' + res : ''}">${Packs.card(this.view(c), 'in')}${res === 'no' ? '<i class="ug-boom"></i>' : ''}${res ? `<b class="ug-res">${res === 'ok' ? `성공! ${c.lv}강` : res === 'kept' ? `실패 · 보호권으로 ${c.lv || 0}강 유지` : `강화 실패 → ${c.lv || 0}강`}</b>` : ''}</div>
          <div class="ug-info">${res && last ? this.lastHtml(last) : ''}${lv >= this.MAXLV ? '<p class="ug-big">최대 강화 (10강)</p>' : `
            <p class="ug-big">${lv}강 → <b>${nx}강</b></p>
            <p>OVR <b>${this.cur(c)}</b> → <b class="up">${c.ovr + this.UP[nx]}</b> <small>(+${this.UP[nx] - this.UP[lv]})</small></p>
            <div class="ug-gauge"><i style="width:${g}%"></i><span>게이지 ${g}%</span></div>
            <p>성공 확률 <b class="ug-p">${p.toFixed(p < 10 ? 1 : 0)}%</b> <small>· 풀게이지 ${this.RATE[nx]}%${this.coachDev() ? ` · 코치 육성 보너스 ×${this.coachMul().toFixed(2)}` : ''}</small></p>
            ${lv ? `<label class="ug-prot${F.prot ? '' : ' off'}"><input type="checkbox" data-u="prot"${guard && F.prot ? ' checked' : ''}${F.prot ? '' : ' disabled'}> 🛡 강화 보호권 사용 <small>보유 ${F.prot || 0}장 · 실패해도 단계 유지 · 쓰면 성공 · 실패 모두 1장 소모</small></label>` : ''}
            <p class="ug-note">${lv ? (guard && F.prot ? '실패해도 <b>단계가 그대로</b>입니다 (보호권).' : `실패하면 <b>${lv - 1}강</b>으로 떨어집니다.`) : '실패하면 재료만 사라집니다.'} 재료는 성공 · 실패 모두 사라집니다.<br>재료 기본 OVR이 <b>${this.need(c)}</b>${this.STEP[nx] ? ` (기본 ${Math.min(this.REF, c.ovr)} + ${nx}강 도전 +${this.STEP[nx]})` : ''}${c.ovr > this.REF ? ` · 기본 OVR ${c.ovr}이지만 기준은 ${this.REF}까지만` : ''} 이상이면 1장에 34% 이상 — 3장이면 풀게이지. 1 낮을 때마다 20%씩 줄고 11 낮은 데서 멈춥니다. 같은 선수 카드는 +${this.SAME}로 칩니다. 강화로 오른 OVR은 보지 않습니다.</p>
            <button class="ug-go" data-u="go"${sel.length && !busy ? '' : ' disabled'}>강화하기</button>
            <label class="ug-skipc"><input type="checkbox" data-u="skip"${skip ? ' checked' : ''}> 애니메이션 스킵 <small>결과와 오른 능력치만 바로 봅니다</small></label>`}</div>
        </div>
        <div class="ug-mh"><h4>재료 <small>${sel.length}/${this.MATS} · 주전 · 배치된 카드는 쓸 수 없습니다</small></h4>
          <select class="ug-sort" data-u="sort" aria-label="재료 정렬">${SORTS.map(([k, l]) => `<option value="${k}"${k === sort ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="ug-pool">${pool.map(x => `<div data-m="${x.uid}" class="${sel.includes(x.uid) ? 'on' : ''}">${Packs.card(this.view(x), 'xs')}<small>${this.precious(x) ? '<b class="ug-warn-i" title="중요 카드">⚠</b>' : ''}${this.fill(x, c)}%</small></div>`).join('') || '<p class="pk-note">재료로 쓸 카드가 없습니다. 팩에서 카드를 더 모으세요.</p>'}</div>
        ${warn ? `<div class="ug-warn"><div><h4>⚠ 중요 카드가 재료에 있습니다</h4>
          <p>${warn.map(x => `<b>${x.icon ? 'ICON ' : ''}${UI.esc(x.name || x.nick || '')}</b> <small>OVR ${this.cur(x)}${x.lv ? ` · ${x.lv}강` : ''}</small>`).join('<br>')}</p>
          <p class="ug-note">재료로 쓴 카드는 성공 · 실패와 상관없이 사라집니다.</p>
          <label><input type="checkbox" data-u="nowarn"> 다시 묻지 않기 <small>(설정은 이 창에서 바꿀 수 있습니다)</small></label>
          <div class="ug-warn-b"><button data-u="wno">취소</button><button class="ug-go" data-u="wyes">그래도 강화</button></div></div></div>` : ''}
        <label class="ug-skipc"><input type="checkbox" data-u="warnopt"${noWarn ? '' : ' checked'}> 중요 카드(ICON · 강화된 카드 · OVR 80+)를 재료로 쓸 때 경고</label>
      </div>`;
      const box1 = ov.querySelector('.ug-box'); if (box1) box1.scrollTop = y0; ov.scrollTop = py0;
    };
    ov.onchange = e => { const t = e.target; if (t.dataset && t.dataset.u === 'sort') { sort = t.value; try { Store.set(this.SORT_KEY, sort); } catch (x) {} draw(); } };
    ov.onclick = e => {
      e.stopPropagation();   // 다시 그리면 누른 요소가 떨어져 나가 전역 카드 클릭(프로필)이 열리므로
      if (busy) return;
      const u = e.target.closest('[data-u]'), m = e.target.closest('[data-m]');
      if (u && u.dataset.u === 'close' || e.target === ov) { ov.remove(); Squad.apply(); if (this._el && this._el.isConnected && Router.current() === 'fantasy-club') this.club(this._el); return; }
      if (u && u.dataset.u === 'prot') { guard = !!u.checked; return draw(); }
      if (u && u.dataset.u === 'skip') { skip = !!u.checked; try { Store.set(this.SKIP_KEY, skip ? 1 : 0); } catch (e) {} return; }
      if (u && u.dataset.u === 'warnopt') { noWarn = !u.checked; try { Store.set(this.WARN_KEY, noWarn ? 1 : 0); } catch (e) {} return; }
      if (u && u.dataset.u === 'nowarn') return;
      if (u && u.dataset.u === 'wno') { warn = null; return draw(); }
      if (u && u.dataset.u === 'wyes') { const nw = ov.querySelector('[data-u="nowarn"]'); if (nw && nw.checked) { noWarn = true; try { Store.set(this.WARN_KEY, 1); } catch (e) {} } warn = null; }
      else if (warn) return;
      if (m) { const x = +m.dataset.m; res = null; sel = sel.includes(x) ? sel.filter(y => y !== x) : sel.length < this.MATS ? [...sel, x] : sel; return draw(); }
      if (u && (u.dataset.u === 'go' || u.dataset.u === 'wyes') && sel.length && (c.lv || 0) < this.MAXLV) {
        if (u.dataset.u === 'go' && !noWarn) { const pr = sel.map(y => this.card(y)).filter(x => this.precious(x)); if (pr.length) { warn = pr; return draw(); } }
        // 서버 검증(js/fzverify.js)이 켜져 있으면 성공 여부 · 보호권 · 재료를 서버가 정한다 (확률은 같은 식)
        if (!u._srv && this.srvNo()) return;
        if (FzVer.on() && !F.admin && !u._srv) { busy = 1; draw(); return FzVer.up(c, sel, guard).then(r => { busy = 0; if (!r) return draw(); u._srv = r; try { ov.onclick({ target: u, stopPropagation() {} }); } finally { u._srv = null; } }); }
        const srv = u._srv, lv0 = c.lv || 0, nx = lv0 + 1, ok = srv ? !!srv.success : Math.random() * 100 < this.chance(c, sel);
        const A0 = this.attrOf(c), o0 = this.cur(c), pre = Packs.card(this.view(c), 'in'), mats = sel.map(y => this.card(y)).filter(Boolean).map(x => Packs.card(this.view(x), 'xs'));
        // 결과는 먼저 정한다 (연출 도중 닫아도 결과는 그대로)
        F.cards = F.cards.filter(x => !sel.includes(x.uid)); sel.forEach(y => delete this._cl['fz-' + y]); sel = [];
        const keep = srv ? !!srv.keep : !ok && guard && F.prot > 0 && lv0 > 0;
        if (srv) { if (srv.prot != null) F.prot = +srv.prot; if (!F.prot) guard = false; }
        else if (guard && F.prot > 0 && lv0 > 0) { if (F.admin) F.prot = 999; else FzSrv.prot('use', 1, `${c.uid}:${lv0}`); if (!F.prot) guard = false; }   // 보호권: 서버에서 1장 (js/fzsrv.js)
        c.lv = srv ? srv.lv : ok ? nx : keep ? lv0 : Math.max(0, lv0 - 1); if (!c.lv) delete c.lv;
        res = ok ? 'ok' : keep ? 'kept' : 'no';
        try { if (typeof Act !== 'undefined') { Act.ev('enhance', ok ? 'ok' : 'fail', 1, 0, `강화 · ${c.name || ''} +${lv0} → +${c.lv || 0} ${ok ? '성공' : keep ? '실패 (보호권)' : '실패'}`); if (keep) Act.ev('enhance', 'prot', 1, 0, '강화 보호권 사용'); } } catch (x) {}
        try { FzEvent.hit('up'); } catch (e) {}
        SaveSystem.commit();   // 강화 결과는 연출 전에 저장
        last = { res, nx, lv0, lv: c.lv || 0, o0, o1: this.cur(c), rows: this.attrDiff(A0, this.attrOf(c)) };
        const fin = () => { PackFX.sfx(ok ? 'upgrade' : 'shake'); if (ok && nx >= 7) PackFX.cheer(); };
        if (skip) { fin(); return draw(); }
        busy = 1; draw();
        this.ugPlay(ov, { pre, post: Packs.card(this.view(c), 'in'), mats, last }, fin, () => { busy = 0; draw(); });
      }
    };
    draw();
  },
};
// ---------- 커리어 엔진과 연결 ----------
document.addEventListener('DOMContentLoaded', () => {
  const ap = Squad.apply; Squad.apply = function (...a) { const r = ap.apply(this, a); try { Fantasy.inject(); } catch (e) { console.warn('[fantasy]', e); } return r; };
  if (typeof Engine !== 'undefined') Engine.on(() => { try { Fantasy.daily(); } catch (e) { console.warn('[fantasy]', e); } });
  // 판타지에서 끄는 커리어 기능: 이사회(평가 · 회의 · 경질 · 재계약 · 이직 제안) · 트레이드설 · 다른 구단 바이아웃 · 계약 협상
  const off = (O, keys, msg) => O && keys.forEach(k => { const f = O[k]; if (typeof f === 'function') O[k] = function (...a) { if (Fantasy.on()) { if (msg) UI.toast(msg, 2500); return; } return f.apply(this, a); }; });
  off(Board, ['fire', 'offersIn', 'monthly', 'meet', 'meetRenew']);
  off(typeof BoardMeet !== 'undefined' && BoardMeet, ['open', 'ensure']);
  off(typeof Trade !== 'undefined' && Trade, ['daily', 'rumor', 'propose']);
  off(typeof Transfer !== 'undefined' && Transfer, ['bidFor']);
  off(typeof Neg !== 'undefined' && Neg, ['open'], '판타지 모드에서는 계약 협상이 없습니다 — 카드는 팩으로 모읍니다');
  const po = Player.open; Player.open = function (id, ...a) { if (Fantasy.on() && String(id).startsWith('fz-')) { const c = Fantasy.card(+String(id).slice(3)); if (c) return Fantasy.show(c); } return po.call(this, id, ...a); };   // 내 카드 선수를 누르면 카드 프로필
  // 판타지에서 오지 않는 메시지: 이사회 · 재무 · 스폰서 · 에이전트(계약) · 선수 개인 요청(휴가 · 불만 — 카드는 사람이 아니다) · 2군 · 아카데미 · 유망주
  const ip = Inbox.push; Inbox.push = function (m, ...a) {
    if (Fantasy.on() && m && ((m.from && ['board', 'agent', 'player'].includes(m.from.role)) || /\[CL\]|2군|콜업|아카데미|유망주|챌린저스|연습생|스폰서|예산|연봉|재계약|계약 만료/.test(m.subject || ''))) return m;
    return ip.call(this, m, ...a);
  };
  const mv = Contract.moveTo; Contract.moveTo = function (pid, to) { if (Fantasy.on() && String(pid).startsWith('fz-')) return; return mv.call(this, pid, to); };   // 카드 클론은 어디로도 이적하지 않는다
  // 판타지 카드: 감독 관계 · 팀합(호흡) · 언어 소통이 없다 — 팀합은 모든 카드 조합이 같은 중간값(같이 1년 뛴 수준)으로 고정
  const fz = p => Fantasy.on() && p && String(p.id).startsWith('fz-');
  if (typeof Cond !== 'undefined') {
    const cp = Cond.parts; Cond.parts = function (p, ...a) { const r = cp.call(this, p, ...a); if (fz(p)) { r.total -= r.rel; r.rel = 0; } return r; };
    const ch = Cond.chem; Cond.chem = function (line, ...a) { return (line || []).some(fz) ? 7 : ch.call(this, line, ...a); };
    const cm = Cond.comm; Cond.comm = function (t, line, ...a) { return (line || []).some(fz) ? 0 : cm.call(this, t, line, ...a); };
  }
  if (typeof Rel !== 'undefined') { const ra = Rel.add; Rel.add = function (pid, ...a) { if (Fantasy.on() && String(pid).startsWith('fz-')) return; return ra.call(this, pid, ...a); }; }
  // 계속: 판타지는 계약 · 이적 같은 끊김이 없으니 한 번에 최대 한 달 (경기날 · 답해야 하는 메시지에서는 그대로 멈춘다)
  if (typeof Engine !== 'undefined') { const md = Engine.MAX_DAYS; Object.defineProperty(Engine, 'MAX_DAYS', { get() { return Fantasy.on() ? 30 : md; }, configurable: true }); 
    const dl = Engine.delay; Engine.delay = function (k, ...x) { const v = dl.call(this, k, ...x); return Fantasy.on() && k === 'day' ? v * .2 : v; }; }   // 하루 넘기는 연출도 빠르게 (한 달 ≈ 11초)
  const nr = Nav.render; Nav.render = function (...a) { Fantasy.nav(); return nr.apply(this, a); };
  // 팩 상점의 코인 · 천장 · 주간 한도는 판타지 저장에 (미리보기는 메모리)
  ['coins', 'pity', 'used'].forEach(k => { let v = Packs[k]; Object.defineProperty(Packs, k, { get() { if (k === 'coins' && Fantasy.admin()) Fantasy.F().coins = Fantasy.INF; return Fantasy.on() ? Fantasy.F()[k] : v; }, set(x) { if (Fantasy.on()) Fantasy.F()[k] = x; else v = x; } }); });
  const un = Packs.usedN; Packs.usedN = function (...a) { return Fantasy.admin() ? 0 : un.apply(this, a); };   // 관리자: 주간 한도 없음
});
// 판타지 스크림 보상: 팀합(케미)이 없는 대신 코인 — 경기 보상(승 6,000 · 패 2,000)보다 적게, 판마다
Fantasy.SCRIM_WIN = 800; Fantasy.SCRIM_LOSS = 300;
if (typeof Scrim !== 'undefined') { const sf = Scrim.finish; Scrim.finish = function (id, series, ...a) {
  const s0 = this.find(id), had = s0 && s0.result; const r = sf.call(this, id, series, ...a);
  try {
    if (Fantasy.on() && s0 && !had && s0.result) {
      const F = Fantasy.F(), my = App.state.teamId, gs = (series.games || []).filter(x => x.result), w = gs.filter(x => x.result.win === my).length, l = gs.length - w;
      const got = w * Fantasy.SCRIM_WIN + l * Fantasy.SCRIM_LOSS;
      if (got && F) { FzVer.scrim('scrim:' + id, w, l, got); try { typeof Act !== 'undefined' && Act.gain('scrim', got, `스크림 보상 · ${w}승 ${l}패`); } catch (x) {} UI.toast(`스크림 보상: ${w}승 ${l}패 → 🪙 +${got.toLocaleString()}`, 3500); }
    }
  } catch (e) { console.warn('[fantasy] 스크림 보상', e); }
  return r;
}; }
Views['fantasy-club'] = async el => { await Packs.load(); if (!Fantasy.on()) return Router.go('portal-overview'); Fantasy.club(el); Fantasy.resumeScout(() => Fantasy.club(el)); };
Views['fantasy-collection'] = async el => { await Packs.load(); if (!Fantasy.on()) return Router.go('portal-overview'); Fantasy.collection(el); };
Views['fantasy-shop'] = el => { if (!Fantasy.on()) return Router.go('portal-overview'); Packs.render(el); Fantasy.resumeScout(() => Packs.render(el)); };

// ---------- 이벤트 메뉴 (홈과 판타지 사이): 일일보상 · 쿠폰센터 · 추가 이벤트 ----------
const FzEvent = {
  // 일일보상: 실제 시간 · 한국 오전 10시 초기화, 하루 한 번 🪙 200. 월~일 주간 달력, 매주 새로. 그 주 7일을 다 받으면 🪙 200 추가 (2026-12-08)
  DAILY: 200, WEEK_BONUS: 200,
  today() { return new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10); },
  // 일일보상 날짜: 실제 시간 · 한국 오전 10시에 바뀐다 (10시 전에는 전날로 친다)
  RESET_H: 10,
  // 보상 날짜 d가 열리는 시각 (그날 한국 오전 10시) · 남은 시간 글자
  openAt(d) { return new Date(d + 'T00:00:00Z').getTime() + (this.RESET_H - 9) * 36e5; },
  left(ms) { ms = Math.max(0, ms); const h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4), sec = Math.floor(ms % 6e4 / 1e3), p = n => String(n).padStart(2, '0');
    return h >= 24 ? `${Math.floor(h / 24)}일 ${h % 24}시간` : `${p(h)}:${p(m)}:${p(sec)}`; },
  rday() { return new Date(Date.now() + (9 - this.RESET_H) * 36e5).toISOString().slice(0, 10); },
  head(t, d) { return `<div class="card pk-head"><div><h2>${t} <small>이벤트</small></h2><p>${d}</p></div></div>`; },
  // 이번 주 월요일부터 7일 (한국 날짜 'YYYY-MM-DD')
  week() {
    const t = this.rday(), d = new Date(t + 'T00:00:00Z'), off = (d.getUTCDay() + 6) % 7;
    return Array.from({ length: 7 }, (_, i) => new Date(d.getTime() + (i - off) * 864e5).toISOString().slice(0, 10));
  },
  daily(el) {
    const F = Fantasy.F(), D = (F.daily ||= { n: 0, last: '' }), days = (D.days ||= {}), bon = (D.bonus ||= {});
    const t = this.rday(), W = this.week(), wk = W[0], done = !!days[t], got = W.filter(x => days[x]).length, full = got === 7;
    const DN = ['월', '화', '수', '목', '금', '토', '일'];
    el.innerHTML = this.head('일일보상', `매일 🪙 ${this.DAILY} — 실제 시간으로 하루 한 번, 매일 오전 10시(한국 시간)에 초기화돼요. 이번 주 7일을 모두 받으면 🪙 ${this.WEEK_BONUS} 추가! 달력은 매주 월요일 오전 10시에 새로 시작합니다.`) + `
      <div class="card"><div class="card-head"><h3>이번 주 <small>${W[0].slice(5).replace('-', '.')} ~ ${W[6].slice(5).replace('-', '.')} · ${got}/7일</small></h3></div>
        <div class="fe-days">${W.map((x, i) => { const st = days[x] ? 'got' : x === t ? 'now' : x < t ? 'miss' : 'soon';
          return `<div class="fe-day ${st}"><small>${DN[i]}</small><span class="fe-dt">${+x.slice(8)}</span><b>🪙 ${this.DAILY}</b><em>${st === 'got' ? '받음 ✓' : st === 'now' ? '오늘' : st === 'miss' ? '놓침' : ''}</em>${st === 'now' ? `<span class="fe-cd" data-cd="end" data-d="${x}"></span>` : st === 'soon' ? `<span class="fe-cd soon" data-cd="open" data-d="${x}"></span>` : ''}</div>`; }).join('')}</div>
        <div class="fe-bonus ${bon[wk] ? 'got' : ''}"><span>주간 개근 보너스</span><b>🪙 ${this.WEEK_BONUS}</b><i><u style="width:${got / 7 * 100}%"></u></i><em>${bon[wk] ? '받음 ✓' : W.some(x => x < t && !days[x]) ? '이번 주는 놓쳤어요' : `${got}/7`}</em></div>
        <div class="fe-act"><button class="btn-primary" data-claim ${done ? 'disabled' : ''}>${done ? '오늘 보상을 받았어요 · 내일 오전 10시에 다시 받을 수 있어요' : '오늘 보상 받기'}</button>${done ? '<p class="fe-next">다음 보상까지 <b data-cd="next"></b></p>' : ''}<p class="pk-note">지금까지 ${D.n}일 받음</p></div></div>`;
    // 남은 시간: 1초마다 갱신 (화면을 떠나면 멈춤). 초기화 시각이 지나면 화면을 다시 그린다
    clearInterval(this._tm);
    const nextAt = this.openAt(t) + 864e5;
    const tick = () => {
      if (!el.isConnected || !el.querySelector('.fe-days')) return clearInterval(this._tm);
      const now = Date.now(); if (now >= nextAt) return this.daily(el);
      el.querySelectorAll('[data-cd]').forEach(e => { const k = e.dataset.cd;
        e.textContent = k === 'next' ? this.left(nextAt - now) : k === 'end' ? `${this.left(nextAt - now)} 남음` : `${this.left(this.openAt(e.dataset.d) - now)} 후 열림`; });
    };
    tick(); this._tm = setInterval(tick, 1000);
    el.querySelector('[data-claim]').onclick = () => {
      if (days[this.rday()]) return;
      days[this.rday()] = 1; D.n++; D.last = this.rday();
      let add = this.DAILY, msg = `일일보상 — 🪙 +${this.DAILY}`;
      if (W.every(x => days[x]) && !bon[wk]) { bon[wk] = 1; add += this.WEEK_BONUS; msg += ` · 주간 개근 보너스 🪙 +${this.WEEK_BONUS}!`; }
      if (!F.admin) Wallet.gain(add, 'daily', this.rday()); try { typeof Act !== 'undefined' && Act.gain('daily', add, '일일보상'); } catch (x) {}
      Object.keys(days).forEach(k => { if (k < W[0]) delete days[k]; });   // 지난 주 기록은 지운다 (저장 크기)
      Fantasy.saveSoon();
      UI.toast(msg, 3500); this.daily(el); this.badge();
    };
  },
  coupon(el) {
    const used = (App.state && App.state.coupons) || {}, today = this.today();
    const L = Object.entries(Coupon.LIST).filter(([, c]) => !c.hidden && (!c.until || c.until >= today)).reverse();
    // 비밀 코드(해시로 둔 쿠폰)는 코드를 보여 주지 않는다 — 사용 기록은 입력한 원문으로 남으니 해시로 맞춰 본다
    const usedK = k => k[0] === '#' ? Object.keys(used).some(u => typeof LMHash === 'function' && '#' + LMHash(u) === k) : !!used[k];   // 최신 쿠폰이 앞, 오래된 쿠폰은 뒤 (LIST에 나중에 추가한 게 최신)
    el.innerHTML = this.head('쿠폰센터', '받은 쿠폰 코드를 입력하세요. 대소문자 · 띄어쓰기는 상관없고, 쿠폰마다 한 번씩만 받을 수 있어요.') + `
      <div class="card"><div class="fe-cp"><input id="fe-coupon" type="text" maxlength="40" placeholder="쿠폰 코드 입력" autocomplete="off" spellcheck="false"><button class="btn-primary" data-use>사용</button></div></div>
      <h3 class="fe-cps-h">쿠폰 목록 <small>${L.length}개 · 사용하기를 누르면 코드가 입력돼요</small></h3>${L.length ? `<div class="fe-cps">${L.map(([k, c]) => `<div class="card fe-cpi${usedK(k) && !c.infinite ? ' used' : ''}"><div><b>${UI.esc(c.name || (k[0] === '#' ? '쿠폰' : k))}</b>${k[0] === '#' ? '' : `<small>${UI.esc(k)}</small>`}${c.desc ? `<p>${UI.esc(c.desc)}</p>` : ''}</div>${usedK(k) && !c.infinite ? '<em>사용함 ✓</em>' : k[0] === '#' ? '<em class="fe-cp-sec">코드 입력</em>' : `<button class="btn-ghost sm" data-fill="${UI.esc(k)}">사용하기</button>`}</div>`).join('')}</div>` : '<div class="card"><p class="pk-note">지금 받을 수 있는 쿠폰이 없어요.</p></div>'}`;
    const inp = el.querySelector('#fe-coupon'), go = async () => { const r = await Coupon.redeem(inp.value); UI.toast(r.ok ? r.msg : r, 3200); if (r.ok) { if (el.isConnected) this.coupon(el); this.badge(); } };
    inp.oninput = () => { const p = inp.selectionStart; inp.value = inp.value.toUpperCase(); inp.setSelectionRange(p, p); };
    inp.onkeydown = e => { if (e.key === 'Enter') go(); };
    el.querySelector('[data-use]').onclick = go;
    el.querySelectorAll('[data-fill]').forEach(b => b.onclick = () => { inp.value = b.dataset.fill; inp.focus(); inp.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
  },
};
// ---------- 기간 이벤트 (이벤트 › 기간 이벤트): 이벤트마다 탭 하나 (RS27 · 나중에 AP26) ----------
//   미션(일간 5 · 주간 4, 실제 시간 · 일일보상처럼 한국 오전 10시 / 월요일 오전 10시 초기화) → 이벤트 토큰 · RS 팩
//   이벤트 상점: 토큰으로 전용 팩 · 재료 · 강화 보호권 · 교환 탭: RS27 카드 → 토큰 / 강화 보호권
//   기간이 끝나면 남은 토큰은 코인으로 조금 바꿔 준다 (conv: 토큰 1개당 코인)
//   저장: App.state.fantasy.evx[이벤트 id] = { tok, d: { day, c, got }, w: { wk, c, got }, buy: { wk, n }, once, conv }
Object.assign(FzEvent, {
  EVS: [
    { id: 'rs27', name: 'RS27', title: 'RISING STAR 27', from: '2026-12-08', until: '2026-12-22', conv: 10,
      desc: '2027 시즌을 빛낼 유망 신인 24명이 RS27 카드로 출시! 미션으로 이벤트 토큰과 RS27 팩을 모으고, 이벤트 상점에서 전용 팩을 사세요. RS27 카드는 상점의 다른 팩에서도 나옵니다.',
      daily: [
        { k: 'play', n: 1, lb: '공식 경기 1판 치르기', tok: 10 },
        { k: 'win', n: 1, lb: '공식 경기 1승', tok: 10 },
        { k: 'pack', n: 1, lb: '팩 1개 열기', tok: 10 },
        { k: 'up', n: 1, lb: '강화 1번 시도', tok: 10 },
        { k: 'all', lb: '오늘의 미션 4개 모두 완료', pack: 'rs27' },
      ],
      weekly: [
        { k: 'days', n: 5, lb: '일간 미션 5일 모두 완료', tok: 50 },
        { k: 'win', n: 10, lb: '공식 경기 10승', tok: 50 },
        { k: 'pack', n: 10, lb: '팩 10개 열기', tok: 30 },
        { k: 'all', lb: '이번 주 미션 3개 모두 완료', pack: 'rs27-85' },
      ],
      // 이벤트 상점: lim = 주간 한도 · once = 이벤트 기간 한도
      shop: [
        { id: 'p1', pack: 'rs27', tok: 60, lim: 5 },
        { id: 'p2', pack: 'rs27-85', tok: 150, lim: 2 },
        { id: 'p3', pack: 'rs27-pick', tok: 400, once: 1 },
        { id: 'm1', pack: 'mat', tok: 20, lim: 10 },
        { id: 'g1', prot: 1, tok: 40, lim: 5, name: '강화 보호권 1장', desc: '강화에 실패해도 단계가 내려가지 않아요' },
      ],
      // 교환: RS27 카드 1장 → 토큰(이벤트 기간에만) 또는 강화 보호권 (2026-12-09 물가 조정)
      //   예전 값은 RS27 팩(60🎟)을 사서 교환하면 평균 76🎟이 돌아와 토큰이 무한히 불었음
      //   → 팩 값의 약 절반만 돌아오게: RS27 팩 60🎟 → 평균 29🎟 · 85+ 팩 150🎟 → 40🎟 · 84 이하는 보호권 교환 없음
      trade: [[94, 120, 3], [88, 45, 1], [85, 30, 1], [0, 20, 0]],
    },
  ],
  // 행운의 퍼즐판 미션 (상시): 퍼즐 토큰(파란 🎟) 지급 · 횟수는 서버 fz_events와 같은 값
  PUZ_EV: { id: 'puz', name: '행운의 퍼즐판', title: 'LUCKY PUZZLE', from: '2026-12-08', until: '2026-12-22', conv: 50,   // 끝나면 남은 퍼즐 토큰 1개당 🪙 50
    daily: [
      { k: 'play', n: 5, lb: '공식 경기 5판 치르기', tok: 1 },
      { k: 'win', n: 3, lb: '공식 경기 3승', tok: 1 },
      { k: 'pack', n: 5, lb: '팩 5개 열기', tok: 1 },
      { k: 'up', n: 5, lb: '강화 5번 시도', tok: 1 },
      { k: 'all', lb: '오늘의 미션 4개 모두 완료', tok: 2 },
    ],
    weekly: [
      { k: 'days', n: 6, lb: '일간 미션 6일 모두 완료', tok: 5 },
      { k: 'win', n: 30, lb: '공식 경기 30승', tok: 3 },
      { k: 'pack', n: 40, lb: '팩 40개 열기', tok: 3 },
      { k: 'all', lb: '이번 주 미션 3개 모두 완료', tok: 5 },
    ] },
  PTK_BUY: [[1, 1800], [3, 5400], [5, 8700], [10, 17550]],   // 퍼즐 토큰 코인 구매 [개수, 🪙] — 서버 fz_puz_buy와 같은 값
  // 퍼즐판 완성 보상 팩 바로 열기: 받은 보상 팩 목록에서 하나 빼서 바로 연다
  // 보상 팩 눌러 자세히 보기: 무슨 팩인지 · 몇 장 · 확률 보기
  puzPackInfo(gid, n) {
    const pk = Packs.mk(gid); if (!pk) return;
    const tier = Packs.tierP(pk).map(([t, p]) => `<span class="t-${t}">${Packs.TIER_KO[t]} ${Packs.pct(p)}</span>`).join('');
    UI.modal({ title: `${UI.esc(this.pkLabel(pk))} ×${n}`, body: `<div class="pz-pinfo"><div class="pz-pia">${Packs.packArt(pk)}</div><div>
        <p><b>${UI.esc(this.pkLabel(pk))}</b> ${n}개 — 한 팩에 카드 ${pk.n}장${n > 1 ? ` (총 ${pk.n * n}장)` : ''}</p>
        ${pk.desc ? `<p class="pk-note">${UI.esc(pk.desc)}</p>` : ''}${pk.fixed && pk.role ? `<p class="pk-note">${G.ROLE_KO[pk.role] || pk.role} 포지션 선수만 나와요</p>` : ''}
        <p class="pk-note">등급별 확률 (1장당)</p><div class="pk-odds">${tier}</div></div></div>`,
      actions: [{ label: '선수별 확률 보기', onClick: () => { Packs.showOdds(pk, () => this.puzPackInfo(gid, n)); } }, { label: '닫기', primary: true }] });
  },
  puzGiftN(gid) { return (Fantasy.F().gift || []).filter(x => x === gid).length; },
  // 획득: 그 보상 팩을 한꺼번에 모두 연다 (루키 팩 10개 → 한 번에 10개)
  puzOpenGift(gid, after) {
    const F = Fantasy.F(), G = F.gift || [], n = G.filter(x => x === gid).length; if (!n) return UI.toast('이미 받은 보상이에요');
    F.gift = G.filter(x => x !== gid); this.puzOpenMany(gid, n, after);
  },
  puzOpenMany(gid, n, after) {
    if (Fantasy.srvNo()) { const F = Fantasy.F(); (F.gift ||= []).push(...Array(n).fill(gid)); return after && after(); }   // 서버 전용: 보상 팩은 그대로 둔다
    if (FzDraw.on() && !Fantasy.admin()) return FzDraw.ent(gid, n, after);   // 서버가 뽑는다
    const pk = Packs.mk(gid); if (!pk) return after && after();
    if (n === 1) { this.save(); return this.openPack(gid, after); }
    PackFX.sfx('open'); const cs = []; for (let i = 0; i < n; i++) cs.push(...Packs.open(pk));
    cs.sort((a, b) => b.ovr - a.ovr); Fantasy.gain(cs); this.save();
    Packs.play({ ...pk, bulkOf: n }, cs, () => { if (after) after(); });
  },
  ptkBuyHtml(F, X) {
    return `<div class="card"><div class="card-head"><h3>퍼즐 토큰 추가 구매 <small>코인으로 구매 · 1개 뽑기에 토큰 2개 · 3개 뽑기에 토큰 5개</small></h3></div>
      <div class="pz-tbuy pz-tbuy4">${this.PTK_BUY.map(([n, c]) => `<button class="pz-tb" data-tb="${n}" ${!F.admin && (F.coins || 0) < c ? 'disabled' : ''}><span class="pz-tbn">${this.ptk()}<b>×${n}</b></span><span class="pz-tbc">🪙 ${c.toLocaleString()}</span></button>`).join('')}</div>
      <p class="pk-note pz-tbh">보유 🪙 <b>${F.admin ? '∞' : (F.coins || 0).toLocaleString()}</b> · 퍼즐 토큰 <b>${X.tok.toLocaleString()}</b> · 이벤트가 끝나면 남은 토큰은 1개당 🪙 ${this.PUZ_EV.conv}로 바뀌어요</p></div>`;
  },
  // 퍼즐 토큰 추가 구매 창 (코인)
  ptkBuy(after) {
    const F = Fantasy.F();
    const back = UI.modal({ title: '퍼즐 토큰 추가 구매', body: `<p class="pk-note">코인으로 퍼즐 토큰을 살 수 있어요. 1개 뽑기에 토큰 2개 · 3개 뽑기에 토큰 5개.</p>
      <div class="pz-tbuy">${this.PTK_BUY.map(([n, c]) => `<button class="pz-tb" data-tb="${n}"><span class="pz-tbn">${this.ptk()}<b>×${n}</b></span><span class="pz-tbc">🪙 ${c.toLocaleString()}</span></button>`).join('')}</div>
      <p class="pk-note pz-tbh">보유 🪙 <b data-tbc>${F.admin ? '∞' : (F.coins || 0).toLocaleString()}</b> · 퍼즐 토큰 <b data-tbt>${this.st('puz').tok.toLocaleString()}</b></p>`,
      actions: [{ label: '닫기', primary: true, onClick: () => { if (after) after(); } }] });
    back.querySelectorAll('[data-tb]').forEach(b => b.onclick = () => {
      const [n, c] = this.PTK_BUY.find(x => x[0] === +b.dataset.tb), X = this.st('puz');
      if (!F.admin && (F.coins || 0) < c) return UI.toast('코인이 부족합니다');
      const go = r => { if (r !== 'srv') X.tok += n; this.save();
        UI.toast(`퍼즐 토큰 +${n} (🪙 -${c.toLocaleString()})`);
        back.querySelector('[data-tbc]').textContent = F.admin ? '∞' : F.coins.toLocaleString(); back.querySelector('[data-tbt]').textContent = X.tok.toLocaleString(); };
      if (F.admin) return go(); b.disabled = true; (Fantasy.srvNo() ? Promise.resolve(false) : FzSrv.puzBuy(n)).then(ok => { b.disabled = false; if (ok) go(ok); });   // 서버가 코인을 빼고 토큰을 준다
    });
    back.addEventListener('click', e => { if (e.target === back && after) after(); });
  },
  ptk(n) { return `<span class="fe-ptk">🎟</span>${n != null ? ` ${n}` : ''}`; },   // 퍼즐 토큰: 이벤트 토큰 그림 그대로 파란색
  ev(id) { return id === 'puz' ? this.PUZ_EV : this.EVS.find(e => e.id === id) || null; },
  live(id) { const e = this.ev(id), t = this.rday(); return !!e && t >= e.from && t <= e.until; },
  lives() { return this.EVS.filter(e => this.live(e.id)); },
  monday() { const t = this.rday(), d = new Date(t + 'T00:00:00Z'); return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); },
  st(id) {
    const F = Fantasy.F(), X = ((F.evx ||= {})[id] ||= { tok: 0, d: {}, w: {}, buy: {}, once: {} }), t = this.rday(), wk = this.monday();
    if (X.d.day !== t) X.d = { day: t, c: {}, got: {} };
    if (X.w.wk !== wk) X.w = { wk, c: {}, got: {} };
    if (X.buy.wk !== wk) X.buy = { wk, n: {} };
    return X;
  },
  // 미션 집계: 판타지 경기 결과(Fantasy.daily) · 팩 열기(js/packs.js) · 강화(Fantasy 강화 화면)
  hit(k, n = 1) {
    if (!Fantasy.on() || !n) return;
    [...this.lives(), this.PUZ_EV].forEach(e => { const X = this.st(e.id); X.d.c[k] = (X.d.c[k] || 0) + n; if (e.weekly.some(m => m.k === k)) X.w.c[k] = (X.w.c[k] || 0) + n; });
  },
  // 미션 상태: 'got' 받음 · 'ok' 받을 수 있음 · 'no' 진행 중
  mState(e, X, kind, i) {
    const L = e[kind], m = L[i], S = kind === 'daily' ? X.d : X.w;
    if (S.got[i]) return 'got';
    if (m.k === 'all') return L.every((x, j) => x.k === 'all' || S.got[j]) ? 'ok' : 'no';
    return (S.c[m.k] || 0) >= m.n ? 'ok' : 'no';
  },
  prog(e, X, kind, i) { const L = e[kind], m = L[i], S = kind === 'daily' ? X.d : X.w; if (m.k === 'all') { const o = L.filter(x => x.k !== 'all'); return [o.filter(x => S.got[L.indexOf(x)]).length, o.length]; } return [Math.min(m.n, S.c[m.k] || 0), m.n]; },
  claimable(id) { const e = this.ev(id); if (!e || !this.live(id) || !Fantasy.on()) return false; const X = this.st(id); return ['daily', 'weekly'].some(k => e[k].some((m, i) => this.mState(e, X, k, i) === 'ok')); },
  // 팩 바로 열기 (스카우트형은 고르기 전까지 저장)
  openPack(id, after) {
    if (Fantasy.srvNo()) return after && after();   // 서버 전용 (받은 팩은 서버에 남아 있다)
    if (FzDraw.on() && !Fantasy.admin()) return FzDraw.ent(id, 1, after);   // 서버가 뽑는다
    const pk = Packs.mk(id); if (!pk) return;
    PackFX.sfx('open'); const cs = Packs.open(pk);
    if (pk.scout) { Fantasy.pendScout(pk, cs); return Packs.play(pk, cs, sel => { Fantasy.gain(sel); Fantasy.pendScout(null); if (after) after(); }); }
    Fantasy.gain(cs); Packs.play(pk, cs, () => { if (after) after(); });
  },
  save() { Fantasy.saveSoon(); },
  // 이벤트가 끝나면: 남은 토큰 → 코인 (한 번)
  settle() {
    if (!Fantasy.on()) return; if (FzSrv.on()) { FzSrv.settle(); return; }
    if (!Fantasy.F().admin) return;   // 서버 전용: 서버에 연결되면 서버가 바꾼다   // 서버가 남은 토큰을 코인으로
    const F = Fantasy.F(), t = this.rday();
    [...this.EVS, this.PUZ_EV].forEach(e => { const X = (F.evx || {})[e.id]; if (!X || X.conv || t <= e.until) return; X.conv = 1; const c = (X.tok || 0) * e.conv; X.tok = 0; if (!c) return;
      if (!F.admin) Wallet.gain(c, 'event', e.id); try { typeof Act !== 'undefined' && Act.gain('event', c, `${e.name} 이벤트 토큰 전환`); } catch (x) {}
      UI.toast(`${e.name} 이벤트 종료 — 남은 토큰을 🪙 ${c.toLocaleString()}로 바꿨어요`, 4500);
      if (typeof Inbox !== 'undefined') Inbox.push({ from: { name: '판타지', role: 'coach' }, subject: `${e.name} 이벤트 종료`, link: 'fantasy-shop', body: `${e.title} 이벤트가 끝났습니다. 남은 이벤트 토큰을 🪙 ${c.toLocaleString()}(토큰 1개당 ${e.conv})으로 바꿔 드렸어요.` }); });
  },
  left2(e) { return this.left(this.openAt(e.until) + 864e5 - Date.now()); },
  // ---------- 추가 이벤트: 퍼즐 이벤트 (2026-12-08) ----------
  //   퍼즐판 3개 × 9조각 (1-1 ~ 3-9). 퍼즐 토큰으로 조각 팩을 열면 27조각 중 하나가 같은 확률로 나온다 (중복 가능)
  //   처음 나온 조각은 그 퍼즐판 자리에 끼워지고, 이미 있는 조각은 중복으로 따로 센다. 저장: F.puzzle.have { '1-1': 개수 }
  PUZ: {
    boards: [
      { name: '퍼즐판 1', img: 'assets/img/puzzle/p1.webp', ar: '1000 / 562' },   // ar: 그림 비율 (판 모양이 그림을 따른다)
      { name: '퍼즐판 2', img: 'assets/img/puzzle/p2.webp', ar: '1200 / 630' },
      { name: '퍼즐판 3', img: 'assets/img/puzzle/p3.webp', ar: '236 / 420' },
      // 스페셜 퍼즐판 (2×2): 조각 팩으로는 안 나온다. 4-1 = 비밀 쿠폰 · 4-2~4-4 = 퍼즐판 1~3 완성 보상 (확정). 뒤 그림 안 보임
      { name: '스페셜 퍼즐판', img: 'assets/img/puzzle/p4.webp?v=3', ar: '1 / 1', n: 2, special: 1 },
    ],
    MULTI: 3, COST: { 1: 2, 3: 5 },   // 뽑는 개수 → 퍼즐 토큰 (1개 뽑기 2 · 3개 뽑기 5) — 서버 fz_puz_pull과 같은 값
  },
  // 퍼즐판 SVG: 뒤에 완성 그림을 흐리게 깔고, 조각은 직소 퍼즐 모양(볼록 · 오목)으로 잘라 끼운다
  //   이웃한 두 조각은 같은 경계선을 쓰므로 빈틈없이 맞물린다. 경계마다 볼록 방향은 판 번호로 고정
  puzGeo(bi) {
    const B = this.PUZ.boards[bi], N = B.n || 3;
    const [W, Hh] = String(B.ar || '1 / 1').split('/').map(Number), cw = W / N, ch = Hh / N, m = Math.min(cw, ch);
    let seed = (bi + 1) * 9301; const rnd = () => (seed = (seed * 16807) % 2147483647) % 2 ? 1 : -1;
    const R = n => Array.from({ length: n }, (_, i) => i), hs = R(N - 1).map(() => R(N).map(rnd)), vs = R(N).map(() => R(N - 1).map(rnd));   // hs[r][c]: r행 아래 경계 · vs[r][c]: c열 오른쪽 경계
    const f = n => Math.round(n * 10) / 10;
    // (x0,y0)→(x1,y1) 경계. bv: 볼록이 튀어나가는 절대 방향 벡터 (없으면 직선)
    const edge = (x0, y0, x1, y1, bv) => {
      if (!bv) return `L${f(x1)},${f(y1)}`;
      const P = (a, k) => `${f(x0 + (x1 - x0) * a + bv[0] * k * m)},${f(y0 + (y1 - y0) * a + bv[1] * k * m)}`;
      return `L${P(.36, 0)}C${P(.42, 0)} ${P(.28, .22)} ${P(.5, .22)}C${P(.72, .22)} ${P(.58, 0)} ${P(.64, 0)}L${f(x1)},${f(y1)}`;
    };
    const piece = (r, c) => { const x = c * cw, y = r * ch;
      return `M${f(x)},${f(y)}` + edge(x, y, x + cw, y, r > 0 && [0, hs[r - 1][c]]) + edge(x + cw, y, x + cw, y + ch, c < N - 1 && [vs[r][c], 0])
        + edge(x + cw, y + ch, x, y + ch, r < N - 1 && [0, hs[r][c]]) + edge(x, y + ch, x, y, c > 0 && [vs[r][c - 1], 0]) + 'Z'; };
    return { B, N, W, Hh, cw, ch, m, piece };
  },
  puzSvg(B, bi, H, done) {
    const { N, W, Hh, cw, ch, m, piece } = this.puzGeo(bi), f = n => Math.round(n * 10) / 10;
    const id = `pz${bi}`, img = UI.esc(B.img);
    let defs = '', cells = '';
    for (let i = 0; i < N * N; i++) { const r = Math.floor(i / N), c = i % N, k = `${bi + 1}-${i + 1}`, d = piece(r, c);
      if (H[k]) { defs += `<clipPath id="${id}-${i}"><path d="${d}"/></clipPath>`;
        cells += `<g class="pz-pc" data-k="${k}"><image href="${img}" width="${W}" height="${Hh}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id}-${i})"/><path d="${d}" class="pz-ln"/></g>`; }
      else cells += `<g class="pz-hole" data-k="${k}"><path d="${d}"/></g>`; }
    return `<svg class="pz-grid pz-svg${done ? ' done' : ''}${B.special ? ' sp' : ''}" viewBox="0 0 ${W} ${Hh}" style="width:min(100%, ${Math.round(300 * W / Hh)}px)"><defs>${defs}</defs>
      ${B.special ? '' : `<image href="${img}" width="${W}" height="${Hh}" preserveAspectRatio="xMidYMid slice" class="pz-ghost"/>`}${cells}</svg>`;
  },
  // 조각 하나 그림 (결과 창 · 중복 목록): 그 조각 모양 그대로 잘라서 보여 준다
  puzPiece(k, cls = '') {
    const [b, n] = k.split('-').map(Number), bi = b - 1, i = n - 1, { B, N, W, Hh, cw, ch, m, piece } = this.puzGeo(bi), r = Math.floor(i / N), c = i % N, pad = m * .25;
    const x = c * cw - pad, y = r * ch - pad, w = cw + pad * 2, h = ch + pad * 2, id = `pzp${b}${n}${Math.random().toString(36).slice(2, 6)}`, d = piece(r, c);
    return `<svg class="pz-thumb ${cls}" viewBox="${x} ${y} ${w} ${h}" style="aspect-ratio:${w} / ${h}"><defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><image href="${UI.esc(B.img)}" width="${W}" height="${Hh}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/><path d="${d}" class="pz-ln"/></svg>`;
  },
  puzPull(n) {
    const F = Fantasy.F(), P = (F.puzzle ||= { have: {} }), X = this.st('puz'), cost = this.PUZ.COST[n];
    if (!F.admin && X.tok < cost) { UI.toast('퍼즐 토큰이 부족합니다 — 위 미션으로 모을 수 있어요'); return null; }
    if (!F.admin) X.tok -= cost;
    const out = [];
    for (let i = 0; i < n; i++) {
      const k = `${1 + Math.floor(Math.random() * this.puzReg().length)}-${1 + Math.floor(Math.random() * 9)}`;   // 일반 퍼즐판 27조각 같은 확률 (스페셜 판은 안 나옴)
      const isNew = !P.have[k]; P.have[k] = (P.have[k] || 0) + 1; out.push({ k, isNew });
      const PL = (P.pulled ||= {}); PL[k] = (PL[k] || 0) + 1;   // 뽑은 기록 (조각별 뽑은 횟수)
    }
    const dn = out.filter(o => !o.isNew).length; out.coin = dn * this.DUP_COIN; if (out.coin && !F.admin) Wallet.gain(out.coin, 'dup');
    const g = this.puzReward(true); out.push(...g); out.rw = g.rw;
    Fantasy.saveSoon();
    return out;
  },
  puzReg() { return this.PUZ.boards.filter(B => !B.special); },
  // 퍼즐판 1~3 완성 보상 팩 (받은 보상 팩 → 팩 상점에서 연다) + 스페셜 조각 4-(번호+1)
  PUZ_RW: [['rookie', 10], ['role:TOP', 1], ['role:MID', 1]],   // [팩 id, 개수]
  PUZ_SP: { pack: 'rs-up', n: 2 },   // 스페셜 퍼즐판 완성 보상
  // 보상 미리보기: 작은 팩 그림 ×1 + 검은 퍼즐 조각(스페셜 판 조각 · 스포 방지) ×1
  pkLabel(pk) { return pk.fixed && pk.role ? `${G.ROLE_KO[pk.role] || pk.role} ${pk.name}` : pk.name; },
  puzRwHtml(bi, got) {
    const [gid, n] = this.PUZ_RW[bi] || [], pk = gid && Packs.mk(gid), left = got && gid ? this.puzGiftN(gid) : 0, ready = !got && this.puzFull(bi);
    return `<div class="pz-rw${got ? ' got' : ''}"><span class="pz-rwl">완성 보상${got ? ' · 받음 ✓' : ''}</span>${ready ? `<button class="btn-primary sm pz-rwo" data-pzclaim="${bi}">획득</button>` : left ? `<button class="btn-primary sm pz-rwo" data-pzgift="${gid}">획득</button>` : ''}
      ${pk ? `<span class="pz-rwi pz-rwp" data-pzinfo="${gid}:${n}" title="눌러서 팩 정보 · 확률 보기"><span class="pz-mini">${Packs.packArt(pk)}</span><b>${UI.esc(this.pkLabel(pk))} ×${n}</b></span>` : ''}
      <span class="pz-rwi" title="스페셜 퍼즐 조각 (무엇이 나올지는 비밀)">${this.puzPiece(`4-${bi + 2}`, 'blk')}<b>×1</b></span></div>`;
  },
  // 일반 퍼즐판 bi(0~2)를 다 채우면 스페셜 조각 4-(bi+2)를 확정으로 한 번 준다. 받은 조각 목록을 돌려준다
  // 완성 확인: 보상은 자동으로 주지 않는다 — 퍼즐판 아래 [획득]을 눌러야 비밀 조각 + 보상 팩(바로 열림)을 받는다. 여기서는 완성 알림만 (판마다 한 번)
  puzFull(bi) { const H = Fantasy.F().puzzle.have; for (let i = 1; i <= 9; i++) if (!H[`${bi + 1}-${i}`]) return false; return true; },
  puzSpFull() { const H = Fantasy.F().puzzle.have, si = this.PUZ.boards.findIndex(B => B.special); return si >= 0 && [1, 2, 3, 4].every(i => H[`${si + 1}-${i}`]); },
  puzReward(quiet) {
    const F = Fantasy.F(), P = F.puzzle, rw = (P.rew ||= {}), an = (P.ann ||= {}), got = [], msg = [];
    this.puzReg().forEach((B, bi) => { if (rw[bi] || an[bi] || !this.puzFull(bi)) return; an[bi] = 1; msg.push(`🎉 <b>${B.name} 완성!</b> 퍼즐판 아래 <b>획득</b>을 눌러 보상을 받으세요`); });
    if (!rw.sp && !an.sp && this.puzSpFull()) { an.sp = 1; msg.push(`✦ <b>스페셜 퍼즐판 완성!</b> <b>획득</b>을 눌러 보상을 받으세요`); }
    got.rw = msg;
    if (msg.length && !quiet) UI.modal({ title: '🧩 퍼즐판 완성', body: `<div class="pz-rwbox">${msg.map(m => `<p>${m}</p>`).join('')}</div>`, actions: [{ label: '확인', primary: true }] });
    return got;
  },
  // [획득]: bi = 0~2 (일반 판: 비밀 조각 + 보상 팩) · 'sp' (스페셜 판: 보상 팩). 팩은 한 번에 모두 열린다
  puzClaim(bi, after) {
    if (Fantasy.srvNo()) return after && after();
    if (FzSrv.on()) return FzSrv.puzClaim(bi, after);   // 서버가 완성을 확인하고 보상 팩을 정한다
    const F = Fantasy.F(), P = F.puzzle, H = P.have, rw = (P.rew ||= {});
    if (bi === 'sp') { if (rw.sp || !this.puzSpFull()) return; rw.sp = 1; this.save(); return this.puzOpenMany(this.PUZ_SP.pack, this.PUZ_SP.n, after); }
    if (rw[bi] || !this.puzFull(bi)) return;
    const [gid, n] = this.PUZ_RW[bi] || []; rw[bi] = 1; H[`4-${bi + 2}`] = 1; this.save();
    UI.toast(`🧩 비밀 조각 획득! (스페셜 퍼즐판)`, 3000);
    if (this.puzSpFull() && !rw.sp) setTimeout(() => UI.toast('✦ 스페셜 퍼즐판 완성! 획득을 눌러 보상을 받으세요', 4000), 1200);
    if (gid && n) this.puzOpenMany(gid, n, after); else if (after) after();
  },
  // 퍼즐 조각 팩 (선수 팩 디자인 · 여는 연출을 따른다)
  DUP_COIN: 100,   // 중복 조각이 나오면 1개당 🪙 100
  DUP_FILL: 10,   // 한 퍼즐판의 중복 조각이 이만큼 모이면 원하는 빈 칸 하나를 채울 수 있다
  puzArt(n, cls = '') {
    const ic = '<svg viewBox="0 0 64 64" class="pz-ic"><path d="M10 14h14a6 6 0 1 1 10 0h14v14a6 6 0 1 0 0 10v14H34a6 6 0 1 1-10 0H10V38a6 6 0 1 0 0-10z"/></svg>';
    return `<div class="pk-box k-puz ${cls}"><span class="pk-tag">PUZZLE EVENT</span>${n ? `<span class="pk-n">${n}조각</span>` : ''}<div class="pk-em">${ic}</div><div class="pk-bn">퍼즐 조각 팩<small>${n ? `조각 ${n}개` : '1개 · 3개 뽑기'}</small></div></div>`;
  },
  // 확률: 퍼즐판 3개 × 9조각 = 27조각, 모두 같은 확률
  puzN() { return this.puzReg().length * 9; },
  puzPct() { return (100 / this.puzN()).toFixed(2) + '%'; },
  // 확률표는 팩 상점 확률표와 같은 창(pk-ov)·같은 줄 모양으로
  puzOdds() {
    const pc = this.puzPct(), R = this.puzReg(), ov = document.createElement('div'); ov.className = 'pk-ov';
    ov.innerHTML = `<div class="pk-ovb"><div class="pk-ovh"><div><h3>퍼즐 조각 팩 <small>확률 · 1번 뽑기당</small></h3>
      <p>조각 ${this.puzN()}개 전부 같은 확률(${pc})로 나옵니다. 이미 가진 조각도 다시 나올 수 있고, 3개 뽑기는 1개 뽑기를 3번 한 것과 같아요.</p></div><button class="pk-ovx">닫기</button></div>
      <div class="pk-odds">${R.map(B => `<span>${UI.esc(B.name)} ${(100 / R.length).toFixed(2)}%</span>`).join('')}</div>
      <div class="pk-ovl">${R.map((B, bi) => `<details class="pz-ogrp"${bi ? '' : ' open'}><summary><b>${UI.esc(B.name)}</b><span>조각 9개 · 합계 ${(100 / R.length).toFixed(2)}%</span></summary>${Array.from({ length: 9 }, (_, i) => `<div class="pk-orow t-star pz-orow"><span class="pz-oth">${this.puzPiece(`${bi + 1}-${i + 1}`)}</span><span>${UI.esc(B.name)} 조각</span><em>${pc}</em></div>`).join('')}</details>`).join('')}</div></div>`;
    document.body.appendChild(ov);
    ov.onclick = e => { if (e.target === ov || e.target.closest('.pk-ovx')) ov.remove(); };
  },
  puzOpen(n, out, done) {
    const fx = k => { try { if (typeof PackFX !== 'undefined') PackFX.sfx(k); } catch (e) {} };
    const ov = document.createElement('div'); ov.className = 'pk-stage f-none pz-stage'; document.body.appendChild(ov);
    let st = 0, tm;
    const nw = out.filter(o => o.isNew).length;
    const sc = h => `<div class="pk-scene">${h}</div><div class="pk-ctl">${st < 2 ? '<button class="pk-skip">건너뛰기</button>' : ''}<button class="pk-close">${st < 2 ? '닫기' : '확인'}</button></div>`;
    const draw = () => {
      clearTimeout(tm);
      if (st === 0) ov.innerHTML = sc(this.puzArt(n, 'big idle') + '<p class="pk-tap">팩을 눌러 여세요</p>');
      else if (st === 1) { fx('shake'); ov.innerHTML = sc(this.puzArt(n, 'big shake') + '<div class="pk-whiteout"></div>'); tm = setTimeout(() => { if (ov.isConnected) { st = 2; draw(); } }, 1150); }
      else { fx('card'); ov.innerHTML = sc(`<div class="pk-unflash"></div><div class="pk-reveal pz-reveal"><h3>퍼즐 조각 ${out.length}개</h3><div class="pz-res">${out.map((o, i) => `<span class="pz-rchip ${o.isNew ? 'new' : ''}" style="animation-delay:${i * .18}s">${this.puzPiece(o.k)}<em>${o.reward !== undefined ? '완성 보상!' : o.isNew ? 'NEW' : '중복'}</em></span>`).join('')}</div><p class="pk-note">새 조각 ${nw}개 · 중복 ${out.length - nw}개${out.coin ? ` — 중복 보상 🪙 +${out.coin.toLocaleString()}` : ''}</p>${(out.rw || []).length ? `<div class="pz-rwbox">${out.rw.map(m => `<p>${m}</p>`).join('')}</div>` : ''}</div>`); }
    };
    ov.onclick = e => {
      if (e.target.closest('.pk-close')) { clearTimeout(tm); ov.remove(); return done && done(); }
      if (e.target.closest('.pk-skip')) { st = 2; return draw(); }
      if (st === 0) { st = 1; draw(); }
    };
    draw();
  },
  // 한 퍼즐판의 중복 조각 수 · 중복 10개를 써서 빈 칸 k를 채운다 (많이 겹친 조각부터 쓴다)
  puzDup(H, bi) { let n = 0; for (let i = 1; i <= 9; i++) n += Math.max(0, (H[`${bi + 1}-${i}`] || 0) - 1); return n; },
  puzFill(bi, k) {
    const F = Fantasy.F(), H = F.puzzle.have; if (H[k] || this.puzDup(H, bi) < this.DUP_FILL) return false;
    for (let left = this.DUP_FILL; left > 0; left--) {
      let best = null; for (let i = 1; i <= 9; i++) { const q = `${bi + 1}-${i}`; if ((H[q] || 0) > 1 && (!best || H[q] > H[best])) best = q; }
      H[best]--;
    }
    H[k] = 1; this.puzReward();
    Fantasy.saveSoon();
    return true;
  },
  more(el) {
    if (this._ev === 'puzzle') return this.puzzle(el);
    const E = this.lives();
    if (!E.length && !this.PUZ) { el.innerHTML = this.head('기간 이벤트', '기간 한정 이벤트가 여기에 열립니다.') + '<div class="card"><p class="pk-note" style="text-align:center;padding:40px 0">지금 진행 중인 기간 이벤트가 없습니다. 새 이벤트가 열리면 여기에서 알려 드릴게요.</p></div>'; return; }
    if (!E.length) { this._ev = 'puzzle'; return this.puzzle(el); }
    const e = E.find(x => x.id === this._ev) || E[0]; this._ev = e.id;
    const FZ = Fantasy.on(), X = FZ ? this.st(e.id) : null, sub = this._evTab || 'mission';
    const tabs = this.evTabs(e.id, FZ);
    const hero = `<div class="card fe-evhero ev-${e.id}"><div><small>${e.title}</small><h2>${e.name} 출시 이벤트</h2><p>${e.desc}</p></div>
      <div class="fe-evside"><span>~ ${e.until.slice(5).replace('-', '.')} 오전 10시 · <b data-cd2></b> 남음</span>${FZ ? `<b class="fe-tok">🎟 ${X.tok.toLocaleString()}</b><small>이벤트 토큰 · 끝나면 1개당 🪙 ${e.conv}</small>` : ''}</div></div>`;
    const sw = `<div class="fe-evsub"><button data-sub="mission" class="${sub === 'mission' ? 'on' : ''}">미션${FZ && this.claimable(e.id) ? '<i class="fe-ndot"></i>' : ''}</button><button data-sub="shop" class="${sub === 'shop' ? 'on' : ''}">이벤트 상점</button></div>`;
    if (!FZ) { el.innerHTML = this.head('기간 이벤트', '') + tabs + hero + '<div class="card"><p class="pk-note">판타지 모드에서 참여할 수 있어요.</p></div>'; return; }
    const rew = m => m.pack ? `<span class="fe-rw pk">🎁 ${UI.esc(Packs.mk(m.pack).name)}</span>` : `<span class="fe-rw">🎟 ${m.tok}</span>`;
    const list = (kind, h, note) => `<div class="card"><div class="card-head"><h3>${h} <small>${note}</small></h3></div><div class="fe-ms">${e[kind].map((m, i) => { const s = this.mState(e, X, kind, i), [a, b] = this.prog(e, X, kind, i);
      return `<div class="fe-m ${s}${m.k === 'all' ? ' fin' : ''}"><div class="fe-mt"><b>${UI.esc(m.lb)}</b><i><u style="width:${b ? a / b * 100 : 0}%"></u></i><small>${a} / ${b}</small></div>${rew(m)}<button class="${s === 'ok' ? 'btn-primary' : 'btn-ghost'} sm" data-claim="${kind}:${i}" ${s === 'ok' ? '' : 'disabled'}>${s === 'got' ? '받음 ✓' : s === 'ok' ? '받기' : '진행 중'}</button></div>`; }).join('')}</div></div>`;
    const body = sub === 'mission'
      ? list('daily', '일간 미션', '매일 오전 10시(한국 시간) 초기화 · 4개를 다 받으면 RS27 팩') + list('weekly', '주간 미션', '매주 월요일 오전 10시 초기화 · 3개를 다 받으면 RS27 85+ 팩')
      : `<div class="card"><div class="card-head"><h3>이벤트 상점 <small>이벤트 토큰으로 구매 · 팩은 바로 열려요</small></h3><b class="fe-tok sm">🎟 ${X.tok.toLocaleString()}</b></div><div class="fe-shop">${e.shop.map(it => {
          const pk = it.pack && Packs.mk(it.pack), n = it.once ? (X.once[it.id] || 0) : (X.buy.n[it.id] || 0), max = it.once || it.lim, out = n >= max, poor = X.tok < it.tok;
          return `<div class="fe-it${out ? ' out' : ''}">${pk ? Packs.packArt(pk) : `<div class="pk-box k-mat2"><span class="pk-tag">ITEM</span><div class="pk-em"><b>🛡</b></div><div class="pk-bn">${UI.esc(it.name)}<small>${UI.esc(it.desc || '')}</small></div></div>`}
            ${pk ? `<div class="pk-odds">${Packs.tierP(pk).map(([t, p]) => `<span class="t-${t}">${Packs.TIER_KO[t]} ${Packs.pct(p)}</span>`).join('')}</div>` : ''}
            <div class="pk-buy"><button data-buy2="${it.id}" ${out || poor ? 'disabled' : ''}>🎟 ${it.tok}</button>${pk ? `<button data-odds2="${pk.id}">확률</button>` : ''}</div>
            <div class="pk-pf"><span class="pk-lim">${it.once ? `이벤트 기간 ${n}/${max}` : `이번 주 ${n}/${max}`}</span></div></div>`; }).join('')}</div></div>`;
    el.innerHTML = this.head('기간 이벤트', '진행 중인 이벤트 — 미션과 이벤트 상점') + tabs + hero + sw + body;
    clearInterval(this._tm2); const cd = () => { const b = el.querySelector('[data-cd2]'); if (!b) return clearInterval(this._tm2); b.textContent = this.left2(e); }; cd(); this._tm2 = setInterval(cd, 1000);
    const redraw = () => { if (el.isConnected) this.more(el); };
    el.onclick = ev => {
      const t = ev.target.closest('[data-ev]'); if (t) { this._ev = t.dataset.ev; return redraw(); }
      const sb = ev.target.closest('[data-sub]'); if (sb) { this._evTab = sb.dataset.sub; return redraw(); }
      const od = ev.target.closest('[data-odds2]'); if (od) return Packs.showOdds(Packs.mk(od.dataset.odds2));
      const c = ev.target.closest('[data-claim]');
      if (c && !c.disabled) { const [kind, i] = c.dataset.claim.split(':'), m = e[kind][+i];
        if (this.mState(e, X, kind, +i) !== 'ok') return;
        if (Fantasy.srvNo()) return;
        if (FzSrv.on()) { c.disabled = true; return FzSrv.claim(e.id, kind, +i, X, m, redraw); }   // 서버가 미션 보상을 준다
        (kind === 'daily' ? X.d : X.w).got[i] = 1;
        if (kind === 'daily' && m.k === 'all') X.w.c.days = (X.w.c.days || 0) + 1;
        if (m.tok) { X.tok += m.tok; UI.toast(`미션 보상 🎟 +${m.tok}`); }
        this.save(); this.badge();
        if (m.pack) return this.openPack(m.pack, redraw);
        return redraw(); }
      const b = ev.target.closest('[data-buy2]');
      if (b && !b.disabled) { const it = e.shop.find(x => x.id === b.dataset.buy2); if (!it || !this.live(e.id)) return;
        const n = it.once ? (X.once[it.id] || 0) : (X.buy.n[it.id] || 0); if (n >= (it.once || it.lim)) return; if (X.tok < it.tok) return UI.toast('이벤트 토큰이 부족합니다');
        if (Fantasy.srvNo()) return;
        if (FzSrv.on()) return FzSrv.buy(e.id, it, X, b, redraw);   // 서버가 토큰을 빼고 한도를 센다
        X.tok -= it.tok; if (it.once) X.once[it.id] = n + 1; else X.buy.n[it.id] = n + 1;
        if (it.prot) { Fantasy.F().prot = (Fantasy.F().prot || 0) + it.prot; this.save(); UI.toast(`강화 보호권 +${it.prot}`); return redraw(); }
        this.save(); return this.openPack(it.pack, redraw); }
    };
  },
  // 기간 이벤트 탭 줄: 진행 중 이벤트들 + 행운의 퍼즐판 (RS27 옆)
  evTabs(cur, FZ) {
    return `<div class="fe-evtabs">${this.lives().map(x => `<button data-ev="${x.id}" class="${x.id === cur ? 'on' : ''}">${x.name}${FZ && this.claimable(x.id) ? '<i class="fe-ndot"></i>' : ''}</button>`).join('')}<button data-ev="puzzle" class="${cur === 'puzzle' ? 'on' : ''}">행운의 퍼즐판${FZ && this.claimable('puz') ? '<i class="fe-ndot"></i>' : ''}</button></div>`;
  },
  // 이벤트 › 기간 이벤트 › 행운의 퍼즐판 (2026-12-08: RS27 옆 탭으로)
  puzzle(el) {
    this._ev = 'puzzle';
    if (!Fantasy.on()) { el.innerHTML = this.head('기간 이벤트', '') + this.evTabs('puzzle', false) + '<div class="card"><p class="pk-note">판타지 모드에서 참여할 수 있어요.</p></div>'; el.onclick = ev => { const t = ev.target.closest('[data-ev]'); if (t) { this._ev = t.dataset.ev; this.more(el); } }; return; }
    const F = Fantasy.F(), P = (F.puzzle ||= { have: {} }), H = P.have, Z = this.PUZ, NF = this.DUP_FILL;
    const dups = Object.entries(H).filter(([, c]) => c > 1).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
    const dupN = dups.reduce((a, [, c]) => a + c - 1, 0);
    const board = (B, bi) => { const got = Array.from({ length: 9 }, (_, i) => !!H[`${bi + 1}-${i + 1}`]).filter(Boolean).length, d = this.puzDup(H, bi), can = d >= NF && got < 9, pick = this._pzPick === bi && can;
      return `<div class="card pz-board${pick ? ' picking' : ''}" data-bi="${bi}"><div class="pz-bh"><b>${UI.esc(B.name)}</b><small>${got}/9${got === 9 ? ' · 완성!' : ''}</small></div>${this.puzSvg(B, bi, H, got === 9)}
        <div class="pz-bar"><div class="pz-bt"><span>중복 조각</span><b>${Math.min(d, NF)}/${NF}${d > NF ? ` <small>(보유 ${d})</small>` : ''}</b></div><i><u style="width:${Math.min(100, d / NF * 100)}%"></u></i>
          ${this.puzRwHtml(bi, !!(P.rew || {})[bi])}${got === 9 ? '<p class="pz-bn">완성한 퍼즐판이에요</p>' : pick ? `<p class="pz-bn on">채울 빈 칸을 눌러 주세요 <button class="btn-ghost sm" data-pzc>취소</button></p>` : can ? `<button class="btn-primary sm pz-fillb" data-pzf="${bi}">중복 ${NF}개로 원하는 칸 채우기</button>` : `<p class="pz-bn">중복 ${NF}개를 모으면 원하는 칸을 골라 채울 수 있어요</p>`}</div></div>`; };
    const E2 = this.PUZ_EV, PX = this.st('puz');
    const mlist = (kind, h, note) => `<div class="card"><div class="card-head"><h3>${h} <small>${note}</small></h3></div><div class="fe-ms">${E2[kind].map((m, i) => { const s = this.mState(E2, PX, kind, i), [a, b] = this.prog(E2, PX, kind, i);
      return `<div class="fe-m ${s}${m.k === 'all' ? ' fin' : ''}"><div class="fe-mt"><b>${UI.esc(m.lb)}</b><i><u style="width:${b ? a / b * 100 : 0}%"></u></i><small>${a} / ${b}</small></div><span class="fe-rw">${this.ptk(m.tok)}</span><button class="${s === 'ok' ? 'btn-primary' : 'btn-ghost'} sm" data-pclaim="${kind}:${i}" ${s === 'ok' ? '' : 'disabled'}>${s === 'got' ? '받음 ✓' : s === 'ok' ? '받기' : '진행 중'}</button></div>`; }).join('')}</div></div>`;
    const sub = this._pzSub || 'board', mOk = this.claimable('puz');
    const hero = `<div class="card fe-evhero ev-puz"><div><small>LUCKY PUZZLE</small><h2>🧩 행운의 퍼즐판</h2><p>미션으로 퍼즐 토큰을 모아 퍼즐 조각 팩을 열고, 조각을 끼워 그림을 완성하세요! 퍼즐판을 완성할 때마다 보상 팩과 비밀 조각을 드리고, 비밀 조각을 모두 모으면 스페셜 퍼즐판 보상까지.</p></div>
      <div class="fe-evside"><span>~ ${E2.until.slice(5).replace('-', '.')} 오전 10시 · <b data-cd3></b> 남음</span><b class="fe-tok">${this.ptk(PX.tok.toLocaleString())}</b><small>퍼즐 토큰 · 끝나면 1개당 🪙 ${E2.conv}</small></div></div>`;
    const psw = `<div class="fe-evsub"><button data-psub="mission" class="${sub === 'mission' ? 'on' : ''}">미션${mOk ? '<i class="fe-ndot"></i>' : ''}</button><button data-psub="board" class="${sub === 'board' ? 'on' : ''}">퍼즐판</button><button data-psub="buy" class="${sub === 'buy' ? 'on' : ''}">추가 구매</button></div>`;
    el.innerHTML = this.head('기간 이벤트', '행운의 퍼즐판 — 퍼즐 조각을 모아 그림을 완성하고 보상을 받아요.') + this.evTabs('puzzle', true) + `
      ${hero}${psw}${sub === 'buy' ? this.ptkBuyHtml(F, PX) : sub === 'mission' ? mlist('daily', '일간 미션', '매일 오전 10시(한국 시간) 초기화') + mlist('weekly', '주간 미션', '매주 월요일 오전 10시 초기화') : `
      <div class="card pz-top"><div><h3>행운의 퍼즐판</h3><p>퍼즐 조각 팩을 열면 퍼즐판 3개의 27조각 중 하나가 <b>같은 확률</b>로 나와요. 새 조각은 퍼즐판 자기 자리에 끼워지고, 이미 가진 조각은 <b>중복</b>으로 모여요. 한 퍼즐판의 중복이 ${NF}개가 되면 원하는 칸을 골라 채울 수 있어요.</p></div></div>
      <div class="pz-packs"><div class="pk-pack pz-pack">${this.puzArt(0)}
        <div class="pk-odds pz-eq"><span>모든 조각 동일 확률 · 조각당 ${this.puzPct()}</span></div>
        <div class="pk-buy"><button data-pz="1" ${!F.admin && PX.tok < Z.COST[1] ? 'disabled' : ''}>1개 뽑기 · ${this.ptk(Z.COST[1])}</button><button data-pz="${Z.MULTI}" ${!F.admin && PX.tok < Z.COST[Z.MULTI] ? 'disabled' : ''}>${Z.MULTI}개 뽑기 · ${this.ptk(Z.COST[Z.MULTI])}</button></div>
        <div class="pk-pf"><span></span><button class="pk-ob" data-pzodds>확률</button></div></div></div>
      <div class="pz-boards">${this.puzReg().map(board).join('')}</div>
      ${Z.boards.map((B, bi) => [B, bi]).filter(([B]) => B.special).map(([B, bi]) => { const got = [1, 2, 3, 4].filter(i => H[`${bi + 1}-${i}`]).length, src = ['쿠폰센터 쿠폰', '퍼즐판 1 완성', '퍼즐판 2 완성', '퍼즐판 3 완성'];
        return `<div class="card pz-board pz-spb"><div class="pz-bh"><b>✦ ${UI.esc(B.name)}</b><small>${got}/4${got === 4 ? ' · 완성!' : ''}</small></div><div class="pz-spw">${this.puzSvg(B, bi, H, got === 4)}
          <ul class="pz-src">${src.map((t, i) => `<li class="${H[`${bi + 1}-${i + 1}`] ? 'on' : ''}"><span>${t}</span><em>${H[`${bi + 1}-${i + 1}`] ? '획득 ✓' : '미획득'}</em></li>`).join('')}</ul></div>
          <div class="pz-rw${(P.rew || {}).sp ? ' got' : ''}"><span class="pz-rwl">완성 보상${(P.rew || {}).sp ? ' · 받음 ✓' : ''}</span>${!(P.rew || {}).sp && this.puzSpFull() ? `<button class="btn-primary sm pz-rwo" data-pzclaim="sp">획득</button>` : (P.rew || {}).sp && this.puzGiftN(this.PUZ_SP.pack) ? `<button class="btn-primary sm pz-rwo" data-pzgift="${this.PUZ_SP.pack}">획득</button>` : ''}${(() => { const pk = Packs.mk(this.PUZ_SP.pack); return pk ? `<span class="pz-rwi pz-rwp" data-pzinfo="${this.PUZ_SP.pack}:${this.PUZ_SP.n}" title="눌러서 팩 정보 · 확률 보기"><span class="pz-mini">${Packs.packArt(pk)}</span><b>${UI.esc(pk.name)} ×${this.PUZ_SP.n}</b></span>` : ''; })()}</div>
          <p class="pz-bn">조각 팩으로는 나오지 않는 스페셜 퍼즐이에요. 조각 하나는 쿠폰센터의 쿠폰, 나머지 셋은 퍼즐판 1~3을 완성하면 하나씩 확정으로 드려요.</p></div>`; }).join('')}
      ${(() => { const PL = P.pulled || {}, tot = Object.values(PL).reduce((a, b) => a + b, 0);
        return `<div class="card pz-dup"><div class="card-head"><h3>뽑은 조각 <small>총 ${tot}개 뽑음</small></h3></div>${tot ? this.puzReg().map((B, bi) => { const ks = Array.from({ length: 9 }, (_, i) => `${bi + 1}-${i + 1}`), sum = ks.reduce((a, k) => a + (PL[k] || 0), 0);
          return `<div class="pz-pl"><h4>${UI.esc(B.name)} <small>${sum}개</small></h4><div class="pz-dups">${ks.map(k => `<span class="pz-dchip${PL[k] ? '' : ' none'}">${this.puzPiece(k)}<b>×${PL[k] || 0}</b></span>`).join('')}</div></div>`; }).join('') : '<p class="pk-note">아직 뽑은 조각이 없어요.</p>'}</div>`; })()}`}`;
    el.querySelectorAll('[data-pz]').forEach(b => b.onclick = () => {
      const n = +b.dataset.pz, show = out => this.puzOpen(n, out, () => { this.puzzle(el); out.forEach(o => { const c = el.querySelector(`.pz-pc[data-k="${o.k}"]`); if (c && o.isNew) c.classList.add('pop'); }); });
      if (Fantasy.srvNo()) return;
      if (FzSrv.on() && !F.admin) { b.disabled = true; return FzSrv.puzPull(n).then(out => { b.disabled = false; if (out) show(out); }); }   // 서버가 뽑는다
      const out = this.puzPull(n); if (!out) return; show(out);
    });
    clearInterval(this._tm3); const cd3 = () => { const b = el.querySelector('[data-cd3]'); if (!b) return clearInterval(this._tm3); b.textContent = this.left2(E2); }; cd3(); this._tm3 = setInterval(cd3, 1000);
    const od = el.querySelector('[data-pzodds]'); if (od) od.onclick = () => this.puzOdds();
    el.onclick = ev => { const t = ev.target.closest('[data-ev]'); if (t && t.dataset.ev !== 'puzzle') { this._ev = t.dataset.ev; this.more(el); return; }
      const tb = ev.target.closest('.pz-tb[data-tb]');
      if (tb && !tb.disabled) { const [n, c] = this.PTK_BUY.find(x => x[0] === +tb.dataset.tb), X = this.st('puz');
        if (!F.admin && (F.coins || 0) < c) return UI.toast('코인이 부족합니다');
        const go = r => { if (r !== 'srv') X.tok += n; this.save(); UI.toast(`퍼즐 토큰 +${n} (🪙 -${c.toLocaleString()})`); if (el.isConnected) this.puzzle(el); };
        if (F.admin) return go(); tb.disabled = true; (Fantasy.srvNo() ? Promise.resolve(false) : FzSrv.puzBuy(n)).then(ok => { tb.disabled = false; if (ok) go(ok); }); return; }   // 서버가 코인을 빼고 토큰을 준다   // 서버가 차감을 확인한 뒤
      const pi = ev.target.closest('[data-pzinfo]'); if (pi) { const [g, n] = pi.dataset.pzinfo.split(/:(?=\d+$)/); return this.puzPackInfo(g, +n); }
      const pc = ev.target.closest('[data-pzclaim]'); if (pc) { const v = pc.dataset.pzclaim; return this.puzClaim(v === 'sp' ? 'sp' : +v, () => { if (el.isConnected) this.puzzle(el); }); }
      const pg = ev.target.closest('[data-pzgift]'); if (pg) return this.puzOpenGift(pg.dataset.pzgift, () => { if (el.isConnected) this.puzzle(el); });
      const ps = ev.target.closest('[data-psub]'); if (ps) { this._pzSub = ps.dataset.psub; return this.puzzle(el); }
      if (ev.target.closest('[data-ptbuy]')) return this.ptkBuy(() => { if (el.isConnected) this.puzzle(el); });
      const c = ev.target.closest('[data-pclaim]'); if (!c || c.disabled) return;
      const [kind, i] = c.dataset.pclaim.split(':'), m = E2[kind][+i]; if (this.mState(E2, PX, kind, +i) !== 'ok') return;
      if (Fantasy.srvNo()) return;
      if (FzSrv.on()) { c.disabled = true; return FzSrv.claim('puz', kind, +i, PX, m, () => this.puzzle(el)); }
      (kind === 'daily' ? PX.d : PX.w).got[i] = 1;
      if (kind === 'daily' && m.k === 'all') PX.w.c.days = (PX.w.c.days || 0) + 1;
      PX.tok += m.tok; UI.toast(`미션 보상 — 퍼즐 토큰 +${m.tok}`); this.save(); this.badge(); this.puzzle(el); };
    el.querySelectorAll('[data-pzf]').forEach(b => b.onclick = () => { this._pzPick = +b.dataset.pzf; this.puzzle(el); });
    const cc = el.querySelector('[data-pzc]'); if (cc) cc.onclick = () => { this._pzPick = null; this.puzzle(el); };
    el.querySelectorAll('.pz-board.picking .pz-hole').forEach(h => h.onclick = () => {
      const bi = +h.closest('.pz-board').dataset.bi, k = h.dataset.k;
      const done = () => { this._pzPick = null; this.puzzle(el); const c = el.querySelector(`.pz-pc[data-k="${k}"]`); if (c) c.classList.add('pop'); UI.toast(`중복 조각 ${NF}개로 ${UI.esc(Z.boards[bi].name)} 한 칸을 채웠어요`, 3000); };
      if (Fantasy.srvNo()) return;
      if (FzSrv.on() && !F.admin) return FzSrv.puzFill(bi, k).then(ok => { if (ok) done(); });   // 서버가 채운다
      if (!this.puzFill(bi, k)) return;
      this._pzPick = null; this.puzzle(el); const c = el.querySelector(`.pz-pc[data-k="${k}"]`); if (c) c.classList.add('pop');
      UI.toast(`중복 조각 ${NF}개로 ${UI.esc(Z.boards[bi].name)} 한 칸을 채웠어요`, 3000);
    });
  },
  // 교환: RS27 카드 → 이벤트 토큰(진행 중일 때) 또는 강화 보호권. 주전 · 강화한 카드는 빼고 고른다
  trade(el) {
    const FZ = Fantasy.on(), e = this.ev('rs27');
    if (!FZ) { el.innerHTML = this.head('교환', 'RS27 카드를 이벤트 토큰이나 강화 보호권으로 바꿀 수 있어요.') + '<div class="card"><p class="pk-note">판타지 모드에서 쓸 수 있어요.</p></div>'; return; }
    const F = Fantasy.F(), on = u => Object.values(F.lineup || {}).includes(u), L = F.cards.filter(c => c.rs).sort((a, b) => b.ovr - a.ovr || a.uid - b.uid), lv = this.live('rs27');
    const val = c => e.trade.find(([m]) => c.ovr >= m), X = lv ? this.st('rs27') : null;
    el.innerHTML = this.head('교환', `RS27 카드 1장을 ${lv ? '이벤트 토큰이나 ' : ''}강화 보호권(OVR 85 이상)으로 바꿀 수 있어요. 주전으로 뛰는 카드는 교환할 수 없어요.`) + `
      <div class="card"><div class="card-head"><h3>RS27 카드 <small>${L.length}장${lv ? ` · 🎟 ${X.tok.toLocaleString()} 보유` : ' · 이벤트가 끝나 토큰 교환은 닫혔어요'}</small></h3></div>
        <div class="fe-trg">${L.length ? L.map(c => { const [, tk, pr] = val(c), busy = on(c.uid), arm = this._arm === c.uid;
          return `<div class="fe-tr${busy ? ' busy' : ''}"><div data-uid="${c.uid}">${Packs.card(Fantasy.view(c), 'xs')}</div><div class="fe-tra">${busy ? '<small>주전 출전 중</small>' : `${lv ? `<button class="btn-ghost sm${arm === 'tok' ? ' arm' : ''}" data-tr="${c.uid}:tok">🎟 ${tk}</button>` : ''}${pr ? `<button class="btn-ghost sm" data-tr="${c.uid}:prot">🛡 ${pr}</button>` : ''}`}${c.lv ? `<small>${c.lv}강</small>` : ''}</div></div>`; }).join('')
          : '<p class="pk-note" style="padding:20px 0">RS27 카드가 없어요. 이벤트 미션 · 이벤트 상점 · 팩에서 얻을 수 있어요.</p>'}</div></div>`;
    el.onclick = ev => {
      const b = ev.target.closest('[data-tr]'); if (!b) return;
      const [u, how] = b.dataset.tr.split(':'), c = F.cards.find(x => String(x.uid) === u); if (!c || on(c.uid)) return;
      const key = u + ':' + how; if (this._arm !== key) { this._arm = key; el.querySelectorAll('.arm').forEach(x => { x.classList.remove('arm'); x.textContent = x.dataset.t || x.textContent; }); b.dataset.t = b.textContent; b.classList.add('arm'); b.textContent = '한 번 더 누르면 교환'; return; }
      this._arm = null; const [, tk, pr] = val(c);
      if (Fantasy.srvNo()) return;
      if (FzSrv.on()) { if (how === 'prot' && !pr) return; return FzSrv.trade(c, how, () => this.trade(el)); }   // 서버가 토큰 · 보호권을 준 뒤 카드를 뺀다
      F.cards = F.cards.filter(x => x !== c); delete Fantasy._cl['fz-' + c.uid]; F.staff = F.staff.filter(x => x !== c.uid);
      if (how === 'prot' && !pr) return;
      if (how === 'tok' && this.live('rs27')) { this.st('rs27').tok += tk; UI.toast(`${c.name} RS27 → 🎟 +${tk}`); } else { F.prot = (F.prot || 0) + pr; UI.toast(`${c.name} RS27 → 🛡 강화 보호권 +${pr}`); }
      try { typeof Act !== 'undefined' && Act.ev('trade', how === 'tok' && this.live('rs27') ? 'token' : 'prot', 1, 0, `교환 · RS27 ${c.name} (OVR ${c.ovr}) → ${how === 'tok' && this.live('rs27') ? `이벤트 토큰 🎟 ${tk}` : `강화 보호권 ${pr}장`}`); } catch (x) {}
      if (App.careerActive) SaveSystem.commit(); else this.save();
      this.trade(el);
    };
  },
});
// 안 받은 보상 표시: 이벤트 메뉴 글씨 오른쪽 위 빨간 점 (오늘 일일보상 · 안 쓴 쿠폰). 해당 탭에도 점
FzEvent.todo = function () {
  if (!Fantasy.on()) return {};
  const F = App.state.fantasy || {}, D = F.daily || {}, used = (App.state && App.state.coupons) || {}, t = this.today();
  const daily = !(D.days || {})[this.rday()], coupon = Object.entries(Coupon.LIST).some(([k, c]) => !c.hidden && !c.infinite && !(k[0] === '#' ? Object.keys(used).some(u => typeof LMHash === 'function' && '#' + LMHash(u) === k) : used[k]) && (!c.until || c.until >= t));
  return { daily, coupon, more: this.EVS.some(e => this.claimable(e.id)) || this.claimable('puz') };
};
FzEvent.badge = function () {
  const T = this.todo(), any = T.daily || T.coupon || T.more;
  document.querySelectorAll('a[href^="#event-"]').forEach(a => {
    const tab = a.getAttribute('href').slice(7), top = a.classList.contains('tb-link');   // tb-link = 대메뉴 '이벤트'
    a.classList.toggle('fe-dot', top ? !!any : !!T[tab]);
  });
};
// 메인 메뉴 오른쪽(설정 옆): 코인 · 강화 보호권 상시 표시 (판타지 모드)
FzEvent.wallet = function () {
  const sb = document.getElementById('sidebar'); if (!sb) return;
  let w = document.getElementById('fz-wallet');
  if (!Fantasy.on() || !App.state.fantasy) { if (w) w.remove(); return; }
  if (!w) { w = document.createElement('a'); w.id = 'fz-wallet'; w.href = '#fantasy-shop'; w.title = '보유 코인 · 강화 보호권 (누르면 팩 상점)'; sb.appendChild(w); }
  const F = App.state.fantasy, txt = F.admin ? '🪙 ∞ · 🛡 ∞' : `🪙 ${(F.coins || 0).toLocaleString()} · 🛡 ${F.prot || 0}`;
  if (w.dataset.t !== txt) { w.dataset.t = txt; w.innerHTML = F.admin ? '<span>🪙 ∞</span><span>🛡 ∞</span>' : `<span>🪙 ${(F.coins || 0).toLocaleString()}</span><span>🛡 ${F.prot || 0}</span>`; }
};
setInterval(() => { try { FzEvent.badge(); FzEvent.wallet(); } catch (e) {} }, 700);
Views['event-daily'] = el => FzEvent.daily(el);
Views['event-trade'] = el => FzEvent.trade(el);
Views['event-coupon'] = el => FzEvent.coupon(el);
Views['event-more'] = el => FzEvent.more(el);
Views['event-puzzle'] = el => { FzEvent._ev = 'puzzle'; FzEvent.more(el); };
Views['fantasy-history'] = el => Views['club-history'](el);
