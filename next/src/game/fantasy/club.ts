// 판타지 구단: 저장 · 선수 · 강화 · 경기 보상 (옛 js/fantasy.js)
import type { Dict } from '../../engine/types';
import type { ManagerInfo, Player, ScheduledMatch, Team } from '../../types/game';
import { openBestTeam, openBulkSell, openMatInfo, openSetupStage, openUpgradeStage, showClub, showCollection } from '../../ui/react';
import { flags, flatSquad } from '../flags';
import { $ } from './env';
import { FzDraw } from './draw';
import { FzEvent } from './events';
import { PackFX } from './pack-fx';
import { Packs } from './packs';
import { FzSrv } from './server';
import { FzVer } from './verify';
import { Wallet } from './wallet';

export const Fantasy: Dict = {
  LGS: ['LCK', 'LPL', 'LEC', 'LCS'], ROLES: ['TOP', 'JGL', 'MID', 'BOT', 'SUP'],
  S: null,
  teams(lg: string) { return $.App.db.teams.filter((t) => t.league === lg); },
  starters(t: Team) { return this.ROLES.map((r: string) => t.players.filter((p: Player) => p.role === r && !p.sub).sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0]).filter(Boolean); },
  avg(L: any) { return L.length ? L.reduce((a: number, p: any) => a + (p.ovr || 0), 0) / L.length : 0; },
  diff(lg: string) { return ({ LCK: ['최상', 5], LPL: ['상', 4], LEC: ['중', 3], LCS: ['하', 2] } as Dict)[lg]; },
  // 떠나는 선수 · 코치: 전원 FA (다른 팀 로스터에 끼워 넣으면 원래 선수와 꼬인다)
  departures(t: Team) { return [...t.players.filter((p: Player) => p.role !== 'COACH').map((p: Player) => ({ p })), ...(t.staff || []).map((s: Player) => ({ p: { ...s, role: 'COACH' } }))]; },
  async start() {
    await Packs.load(); if (typeof $.Traits !== 'undefined') $.Traits.load();
    this.S = this.setupLoad() || this.fresh();
    this.st = openSetupStage(this); this.ov = this.st.el; this.draw(); this.resume();
  },
  fresh() { return { step: 1, lg: 'LCK', team: null, slots: {}, staff: null, lucky: this.ROLES[Math.floor(Math.random() * 5)] }; },   // lucky: 스타터 5개 중 한 라인은 OVR 80+ 확정 (어느 라인인지는 비밀)
  dev() { return typeof $.Coupon !== 'undefined' && $.Coupon.isDev(); },
  // 창단을 하다 만 저장(새로고침 · 앱 종료): 서버의 안 연 스타터 팩 · 받은 카드와 맞으면 이어서, 맞지 않으면 팀 선택부터 (js/fzdraw.js resume)
  resume() {
    const S = this.S; if (S.step !== 2 || (!S.srv && this.dev())) return;
    S.wait = FzDraw.resume(S).then((ok: any) => {
      S.wait = null; if (ok !== false || this.S !== S || !this.ov) return;
      this.S = this.fresh(); this.draw(); $.UI.toast('이어서 할 창단 기록이 없어 팀 선택부터 다시 시작해요', 4000);
    });
  },
  // 서버 창단이 확인된 뒤에 go() — 확인 중이면 기다리고, 연결이 안 되면 알린다
  ready(go: any) {
    const S = this.S; if (!S.wait && (S.srv || this.dev())) return go();
    if (!S.wait) this.resume();
    return S.wait.then(() => { if (this.S !== S || !this.ov) return; if (S.srv) return go(); $.UI.toast('서버에 연결할 수 없어요 — 잠시 후 다시 시도해 주세요', 3500); });
  },
  close() { PackFX.stopBgm(); if (this.st) this.st.close(); this.ov = this.st = null; },
  // 창단 진행은 브라우저에 남긴다: 스타터 팩 결과가 마음에 안 든다고 닫거나 새로고침해서 다시 뽑지 못하게 (무한 리세마라 방지)
  //   카드는 id만 — 다시 열 때 팩 후보에서 찾는다
  SETUP: 'lm27.fzSetup',
  setupSave() {
    const S = this.S; if (!S) return; const id = (c: any) => c && { id: c.id, icon: c.icon ? 1 : 0, staff: c.staff ? 1 : 0, u: c._u };   // u: 서버 카드 번호
    try { localStorage.setItem(this.SETUP, JSON.stringify({ step: S.step, srv: S.srv, lg: S.lg, team: S.team, lucky: S.lucky, slots: Object.fromEntries(Object.entries(S.slots).map(([r, c]: any) => [r, id(c)])), staff: S.staff ? S.staff.map(id) : null })); } catch (e: any) {}
  },
  findCard(x: any) { if (!x) return null; if (String(x.id).startsWith('mat-')) return Packs.matOf(x.id); const P = Packs.pool(); if (String(x.id).startsWith('rs27-')) return P.rs.find((c: any) => c.id === x.id) || null; return (x.staff ? P.staff : x.icon ? P.icon : P.live).find((c: any) => c.id === x.id) || P.all.find((c: any) => c.id === x.id) || null; },
  setupLoad() {
    let o: any = null; try { o = JSON.parse((localStorage.getItem(this.SETUP) as any)); } catch (e: any) {} if (!o || !o.lucky) return null;
    const card = (x: any) => { const c = this.findCard(x); return c && x.u ? { ...c, _u: x.u } : c; };
    const slots: Dict = {}; Object.entries(o.slots || {}).forEach(([r, x]: any) => { const c = card(x); if (c) slots[r] = c; });
    const staff = o.staff ? o.staff.map((x: any) => card(x)).filter(Boolean) : null;
    return { step: o.step || 1, srv: o.srv, lg: o.lg || 'LCK', team: o.team || null, lucky: o.lucky, slots, staff: staff && staff.length ? staff : null };
  },
  draw() { this.setupSave(); this.st.redraw(); },
  open(id: string, after: any) {
    if (this.S.srv) return FzDraw.setupOpen(id, after);   // 서버가 스타터 팩을 뽑는다 (js/fzdraw.js)
    const key = id === 'staff-start' ? 'STAFF' : id.slice(6), pk: Dict = { ...Packs.mk(id), ...(key === this.S.lucky ? { sure: [80] } : {}) };
    const got = Packs.open(pk); if (got[0]) { if (key === 'STAFF') this.S.staff = got; else this.S.slots[key] = got[0]; } this.setupSave();   // 결과는 연출 전에 확정 · 저장
    Packs.play(pk, got, () => { if (this.ov) this.draw(); if (after) after(); });
  },
  // 창단하기 (b: 누른 단추). 서버를 쓰면 여기서 새 판타지 지갑 · 스타터 팩
  found(b: any) {
    const S = this.S; b.disabled = true;
    return FzDraw.found(S).then(() => { if (!S.srv && !this.dev()) { b.disabled = false; return $.UI.toast('서버에 연결할 수 없어 창단할 수 없어요 — 잠시 후 다시 시도해 주세요', 4000); } S.step = 2; this.setupSave(); this.draw(); });
  },
  // 남은 팩을 하나씩 차례로 (연출은 각각)
  openAll() {
    const S = this.S, left = [...this.ROLES.filter((r: string) => !S.slots[r]).map((r: string) => 'start-' + r), ...(S.staff ? [] : ['staff-start'])];
    const next = () => { const id = left.shift(); if (id && this.ov) this.open(id, next); }; next();
  },

  // ================= 본편 =================
  on() { return !!($.App.state && $.App.state.fantasy); },
  F() { const F = $.App.state.fantasy; if (F && F.admin && F.adk !== 2) { delete F.admin; F.coins = 50000; F.prot = 0; F.exAdmin = 1; } if (F && F.exAdmin && !F.cfx && !this._cfx && $.App.db && $.App.db.teams) this.confiscate(F); if (F && F.icv !== 2) this.icUp(F); if (F && F.tmv !== 1 && Packs.iconData) { F.tmv = 1; (F.cards || []).forEach((c: any) => { if (c.icon || c.staff || c.rs) return; const x = Packs.pool().live.find((i: any) => i.id === c.id); if (x) c.tm = x.team.id; }); }   // 예전 카드: 이적한 팀으로 찍힌 소속을 원래 팀으로
    if (F && F.ovv !== 1 && Packs.iconData && $.App.db && $.App.db.teams) { F.ovv = 1; (F.cards || []).forEach((c: any) => { if (c.icon || c.staff || c.mat || c.season) return; const x = Packs.pool().live.find((i: any) => i.id === c.id), [p] = this.src(c.id); if (x) c.ovr = x.ovr; if (p && p.attributes) c.attr = JSON.parse(JSON.stringify(p.attributes)); }); this._cl = {}; }   // 예전 카드: AI 강화 · 성장으로 오른 OVR · 능력치를 초기값으로 (2026-12-08)
    return F; },
  // 예전 관리자 이름(비통한비버통)으로 만든 저장: 카드 · 보상 팩 · 스카우트 대기를 모두 몰수하고 새 팀처럼 시작 카드(라인별 1장 + 코치)만 준다
  confiscate(F: any) {
    this._cfx = true;
    try {
      F.cfx = 1; F.cards = []; F.lineup = {}; F.staff = []; F.gift = []; delete F.scout; F.coins = 50000; F.prot = 0;
      const got = [...this.ROLES.map((r: string) => (Packs.open(Packs.mk('start-' + r)) || [])[0]), ...(Packs.open(Packs.mk('staff-start')) || [])].filter(Boolean);
      this.gain(got);
      if (typeof $.Inbox !== 'undefined') $.Inbox.push({ from: { name: '판타지', role: 'coach' }, subject: '관리자 테스트 저장 정리', priority: 'high', link: 'fantasy-club',
        body: '이 저장은 예전 관리자 테스트 이름으로 만들어져, 관리자 권한과 그동안 모은 카드 · 보상 팩을 회수했습니다. 시작 카드(라인별 1장 · 코치)와 코인 50,000으로 다시 시작합니다. 이 저장은 랭킹에 오르지 않습니다.' });
      if (typeof $.SaveSystem !== 'undefined' && $.App.careerActive) $.SaveSystem.commit();
    } catch (e: any) { console.error('[fantasy] confiscate', e); }
    this._cfx = false;
  },
  // ICON OVR 개편 (최저 95 → 100, 전원 +5): 이미 뽑은 ICON 카드도 지금 ICON 데이터의 OVR · 능력치로 맞춘다
  icUp(F: any) {
    if (typeof Packs === 'undefined' || !Packs.iconData) return;   // ICON 데이터를 읽은 뒤에 한 번
    (F.cards || []).forEach((c: any) => { if (!c.icon) return; const x = Packs.pool().icon.find((i: any) => i.id === c.id); if (x) { c.ovr = x.ovr; c.attr = Packs.iconAttrs(x); } else c.ovr = (c.ovr || 95) + 5; });
    F.icv = 2; this._cl = {};
  },
  MAT_SELL: { bronze: 1000, silver: 2000, gold: 3500, dia: 6000 },
  MAT_WIN: { bronze: .75, silver: .22, gold: .03 },   // 승리할 때마다 재료 카드 1장
  // 판매가: OVR 6마다 2배 (60 → 100 · 70 → 300 · 80 → 1,000 · 90 → 3,200 · 100 → 10,200). 예전 값(70 → 3,000)은 루키 팩을 사서 팔기만 해도 4배가 남았다 — 베타 제보
  SELL: (c: any) => c.mat ? Fantasy.MAT_SELL[c.mat] || 500 : Math.max(100, Math.round(Math.pow(2, (Fantasy.cur(c) - 60) / 6)) * 100),
  // ---------- 강화 (+1~+10) ----------
  //   누적 OVR: UP[lv] · 풀게이지 성공 확률: RATE[목표 단계] · 실패하면 항상 -1 (0 아래로는 안 내려감) · 재료는 성공 · 실패 모두 사라진다
  //   게이지 기준 = 지금 OVR(기본 + 강화) — 낮은 카드를 높게 올릴수록 더 비싼 재료가 든다
  UP: [0, 2, 4, 6, 8, 11, 13, 15, 18, 21, 25],   // 2026-12-11: 초반도 단계마다 +2로 체감되게, 5강(+3) · 10강(+4)에 큰 점프 (총합 +25 그대로)
  RATE: [0, 100, 95, 90, 80, 70, 55, 45, 35, 25, 15],
  MAXLV: 10, MATS: 3,
  cur(c: any) { return (c.ovr || 0) + this.UP[c.lv || 0]; },
  //   기준 상한 REF: 지금 OVR이 95를 넘는 카드(ICON · 고강화)도 95짜리 재료면 된다 — 114 ICON이 재료가 없어 못 키우는 일이 없게
  REF: 95,
  need(c: any) { return Math.min(this.REF, c.ovr || 0) + this.STEP[(c.lv || 0) + 1]; },   // 기본 OVR 기준 (강화로 오른 OVR은 안 봄 — FC 모바일 방식) + 도전 단계가 높을수록 조금씩 더 높은 재료
  STEP: [0, 0, 0, 0, 1, 1, 2, 2, 3, 4, 5],   // 목표 단계별 기준 OVR 가산 (10강 도전 = 기본 +5)
  SAME: 5,   // 같은 선수 카드를 재료로 쓰면 OVR +5로 친다
  // 재료 1장: 재료 기본 OVR − 대상 기본 OVR(최대 95). 같으면 34% (+2%/1, 최대 50) · 낮으면 1 낮을 때마다 ×0.8, −11에서 멈춤 (−1 27% · −5 11% · −11 2.9%) → 같은 OVR 3장이면 풀게이지
  //   양쪽 다 강화로 오른 OVR은 안 본다 (FC 모바일 진화 방식) — 고강화일수록 재료 구하기가 끝없이 어려워지지 않게
  fill(mat: any, tgt: any) { const d = Math.max(-11, (mat.ovr || 0) + (mat.id === tgt.id ? this.SAME : 0) - this.need(tgt)); return d >= 0 ? Math.min(50, 34 + 2 * d) : Math.round(34 * Math.pow(.8, -d) * 10) / 10; },
  chance(c: any, sel: number[]) { return Math.min(100, this.gauge(c, sel.map((u: number) => this.card(u))) * this.RATE[(c.lv || 0) + 1] / 100 * this.coachMul()); },
  // ---------- 코치 '육성' 능력치 → 강화 성공 확률: 판타지 카드는 자라지 않으니, 육성 능력치를 강화에 쓴다 ----------
  //   배치된 코치마다 (육성 − 8) × 0.5% (0 아래는 0) — 육성 12 코치 3명이면 ×1.06, 육성 20 코치 3명이면 ×1.18
  DEV_BASE: 8, DEV_PER: .005,   // 2026-12-22: 너무 높다는 의견으로 1% → 0.5%
  coachDev() { const F = this.F(); return F ? F.staff.map((u: number) => this.card(u)).filter(Boolean).reduce((s: number, c: any) => s + Math.max(0, ((c.st || {}).develop || 0) - this.DEV_BASE), 0) : 0; },
  coachMul() { return 1 + this.coachDev() * this.DEV_PER; },
  gauge(tgt: any, mats: any) { return Math.min(100, Math.round(mats.reduce((a: number, m: any) => a + this.fill(m, tgt), 0) * 10) / 10); },
  // 강화가 반영된 능력치 (모든 능력치를 같은 비율로 — 상한 없음)
  attrOf(c: any) {
    const a = JSON.parse(JSON.stringify(c.attr || {})); if (!c.lv || c.staff) return a;
    const b = $.Attributes.ovrFree(a, c.role), k = (b + this.UP[c.lv]) / (b || 1);
    ['physical', 'macro', 'mental', 'role'].forEach((g) => Object.keys(a[g] || {}).forEach((q) => { a[g][q] = Math.round(a[g][q] * k * 10) / 10; }));
    return a;
  },
  WIN: 6000, LOSS: 2000,
  ADMIN: '6912a533aad0a0dffea3ef38ac362773742424e5222d37d4e904acf9f22e6756', ADMINS: ['8475305659335041bb8c535b29d2baabc3b68434d19c6c26d90684401af3b054'], INF: 999999999,   // 관리자 감독 이름: 원문 대신 SHA-256 (js/sha.js)   // ADMINS: 관리자 모드를 같이 쓰는 감독 이름 (2026-12-06 추가)
    // 2026-12-05 바꿈 — 예전 관리자 이름(비통한비버통)으로 만든 저장은 F()에서 관리자 권한을 거둔다
  admin() { return this.on() && !!(this.F() || {}).admin; },
  // 서버 전용 (2.0.4): 재화 · 카드가 바뀌는 일은 서버(SQL)에서만 — 서버에 연결되기 전에는 막는다 (관리자 모드는 예외)
  srvNo() { const F = $.App.state && $.App.state.fantasy; if (!F || F.admin || (typeof FzDraw !== 'undefined' && FzDraw.on())) return false; $.UI.toast('서버에 연결된 뒤 할 수 있어요 — 잠시 후 다시 시도해 주세요', 3500); try { Wallet.sync(); } catch (e: any) {} return true; },
  begin() {
    const S = this.S, t = $.App.db.teams.find((x) => x.id === S.team), inp = document.getElementById('fz-mname'), name = ((inp && (inp as any).value) || '').trim();
    if (!name) { S.mname = ''; $.UI.toast('감독 이름을 입력해 주세요'); inp && inp.focus(); return; }
    // 관리자 감독 이름은 금지 이름이기도 하다 → 베타(숨김 빌드 · 내 컴퓨터)에서만 통과. 라이브 주소에서는 막힌다 (사용자 결정 2026-12-22)
    const beta = typeof $.CloudSave !== 'undefined' && $.CloudSave.ns() === 'dev' && $.LMHash(name) === this.ADMIN;
    if (!beta && typeof $.nameBanned === 'function' && $.nameBanned(name)) { $.UI.toast('사용할 수 없는 이름입니다'); inp && inp.focus(); return; }
    $.SaveSystem.dropFantasy();   // 판타지는 저장 1칸 — 새로 시작하면 예전 판타지는 지운다 (타이틀에서 확인을 받는다)
    // ADMINS 이름은 같은 이름의 디스코드 계정으로 로그인해 있어야 관리자 모드 (이름만 따라 쳐서는 켜지지 않게)
    const discordAs = (n: any) => { if (typeof $.Cloud === 'undefined' || !$.Cloud.member()) return false; const u = $.Cloud.user(), m = u.user_metadata || {}, c = m.custom_claims || {};
      return (u.app_metadata || {}).provider === 'discord' && [c.global_name, m.full_name, m.name, m.user_name, m.preferred_username].some((x: any) => x && String(x).trim() === n); };
    const nh = $.LMHash(name), admin = nh === this.ADMIN || (this.ADMINS.includes(nh) && discordAs(name)) || (typeof $.Coupon !== 'undefined' && $.Coupon.isDev());   // 쿠폰으로 받은 개발자 권한 (js/coupon.js)
    const F: Dict = { v: 1, team: t!.id, n: 0, cards: [], lineup: {}, staff: [], coins: admin ? this.INF : 50000, ...(admin ? { admin: 1, adk: 2, prot: 999 } : {}), pity: { e: 0, i: 0, p: 0 }, used: { wk: null }, paid: {}, W: 0, L: 0, since: $.Clock.today() };
    $.App.state.fantasy = F;   // gain()이 F를 쓴다 — 아래 Game.start가 상태를 새로 만들 때 함께 넘긴다
    [...this.ROLES.map((r: string) => S.slots[r]), ...(S.staff || [])].filter(Boolean).forEach((c: any) => this.gain([c]));
    const m: Dict = { name, nick: '', display: 'name', displayName: name, birthdate: '1992-06-15', nation: 'South Korea', birthplace: '', languages: ['ko', 'en'],
      background: { type: 'coach', role: 'MID', years: 4, peak: 'first', formerTeam: null }, coachYears: 5, avatar: typeof $.Avatar !== 'undefined' ? $.Avatar.defaults() : {} };
    m.age = $.Store.ageOn(m.birthdate, $.Clock.today()); m.reputation = $.Manager.startRep(m); m.createdAt = $.Clock.today();
    $.App.state.manager = m as ManagerInfo; this.close();
    $.Game.start(m, t, { fantasy: F }); $.App.show('game'); $.SaveSystem.commit();
    if (admin) setTimeout(() => $.UI.toast('관리자 모드: 코인 · 강화 보호권 무제한, 팩 주간 한도 없음', 4000), 800);
  },
  // ---------- 카드 → 저장용 스냅숏 (능력치는 뽑은 날 그대로 고정) ----------
  src(id: string) { for (const t of [...$.App.db.teams, $.App.db.free].filter(Boolean)) for (const p of [...t!.players, ...(t!.cl || []), ...(t!.staff || [])]) if (p.id === id) return [p, t]; const h = Packs.who(id); if (h) return [h.p, h.t]; for (const t of $.App.db.teams) for (const s of t._staff0 || []) if (s.id === id) return [s, t]; return [null, null]; },   // 은퇴 · 입대한 선수, 팀을 옮긴 코치는 원래 명단에서
  snap(c: any) {
    if (c.mat) return { id: c.id, name: c.name, role: c.role, nation: c.nation, league: c.league, ovr: c.ovr, mat: c.mat };   // 재료 카드: 등급(= 게이지 기준 OVR)만
    const o: Dict = { id: c.id, name: c.name, role: c.role, nation: c.nation, photo: c.photo, league: c.league, tm: c.team && c.team.id, ovr: c.ovr, yy: Packs.yy() % 100 };
    if (c.icon) { o.icon = 1; o.attr = Packs.iconAttrs(c);   // ICON 프로필과 같은 능력치
      o.photoFit = c.photoFit; o.trait = c.trait; }
    else if (c.staff) { const [s, t] = this.src(c.id); Object.assign(o, { staff: 1, head: c.head, st: c.st, traits: c.traits, birthdate: s && s.birthdate, coach: s ? JSON.parse(JSON.stringify($.Coach.of(s, t))) : null }); if (o.coach) o.coach.head = false; }
    else if (c.rs) { const [p] = this.src(c.pid); Object.assign(o, { rs: 1, season: c.season, pid: c.pid, attr: Packs.rsAttrs(c), birthdate: p && p.birthdate, yy: 27 }); }   // RS27: 카드 OVR에 맞춘 능력치 (고정)
    else { const [p] = this.src(c.id); o.attr = p && p.attributes ? JSON.parse(JSON.stringify(p.attributes)) : $.Attributes.generate(c.role, $.Attributes.caFor(c.ovr, c.role), 20, $.Squad.rng('fz:' + c.id)); o.birthdate = p && p.birthdate; }
    return o;
  },
  gain(cards: any) {
    const F = this.F(); if (!F) return;
    cards.forEach((c: any) => {
      if (c._u && F.cards.some((x: Dict) => x.uid === c._u)) return;   // 서버 기록에 맞추면서 이미 들어온 카드
      const o: Dict = { ...this.snap(c), uid: c._u || ++F.n, got: $.Clock.today() }; if (c._u) F.n = Math.max(F.n || 0, c._u);   // _u: 서버가 뽑아 붙인 번호 (js/fzdraw.js)
      F.cards.push(o); if (!c.mat && !c.staff) (F.seen ||= {})[this.colKey(o)] = 1;
      if (!c._u) FzVer.card(o);   // 서버 카드 기록 (js/fzverify.js)
      if (o.mat) return;
      if (o.staff) { if (F.staff.length < 3) F.staff.push(o.uid); }
      else if (!F.lineup[o.role]) F.lineup[o.role] = o.uid;
    });
    if ($.App.careerActive && typeof $.Squad !== 'undefined') $.Squad.apply();
    if ($.App.careerActive) this.saveSoon();   // 뽑은 카드는 저장 (불러오기로 되돌릴 수 없게)
  },
  // 판타지 저장 예약: 저장(압축)이 무거워(느린 기기에서 수백 ms) 팩 연출 중에 하면 화면이 끊긴다
  //   → 팩 · 퍼즐 연출 화면이 닫힌 뒤 한 번에 저장. 여러 번 불러도 한 번. 창을 닫거나 다른 앱으로 가면 바로 저장 (되돌리기 방지 유지)
  saveSoon() {
    this._dirty = 1; if (this._cmt) return;
    if (!this._cmtHook) { this._cmtHook = 1; addEventListener('pagehide', () => this.flush()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.flush(); }); }
    const run = () => { if (document.querySelector('.pk-stage')) { this._cmt = setTimeout(run, 400); return; } this._cmt = 0; this.flush(); };
    this._cmt = setTimeout(run, 150);
  },
  flush() { if (!this._dirty) return; clearTimeout(this._cmt); this._cmt = 0; this._dirty = 0; try { $.SaveSystem.commit(); } catch (e: any) {} },
  // 스카우트 팩(3장 중 1장): 고르기 전에 닫거나 새로고침해도 같은 3장이 다시 나온다
  pendScout(pk: any, cards: any) {
    const F = this.F(); if (!F) return;
    if (pk) F.scout = { pk: JSON.parse(JSON.stringify(pk)), ids: cards.map((c: any) => ({ id: c.id, icon: c.icon ? 1 : 0, staff: c.staff ? 1 : 0 })) }; else delete F.scout;
    $.SaveSystem.commit();
  },
  resumeScout(after: any) {
    const F = this.F(); if (!F || !F.scout || document.querySelector('.pk-stage')) return false;
    if (FzDraw.on() && !F.admin) return FzDraw.resumeScout(after);
    if (!F.admin) return false;   // 서버 전용: 서버에 연결되면 이어서 고른다   // 서버에 맡겨 둔 3장에서 고른다
    const pk = F.scout.pk, cs = F.scout.ids.map((x: any) => this.findCard(x)).filter(Boolean); if (cs.length !== F.scout.ids.length) { this.pendScout(null); return false; }
    Packs.play(pk, cs, (sel: any) => { this.gain(sel); this.pendScout(null); if (after) after(); }); return true;
  },
  card(uid?: number | string) { return uid == null ? undefined : this.F().cards.find((c: any) => String(c.uid) === String(uid)); },   // 'fz-12'에서 떼어 낸 문자열도 받는다
  // 카드 프로필 (ICON은 원래 ICON 정보 — 특성 · 약력 · 대표 챔피언 — 에 이 카드의 능력치)
  // 판타지 카드 프로필 + 할 일 (주전 · 배치 · 판매)
  show(c: any) {
    if (c.mat) return this.matShow(c);
    const F = this.F(), base = c.icon ? (Packs.pool().icon.find((x: any) => x.id === c.id) || {}) : {}, on = Object.values(F.lineup).includes(c.uid) || F.staff.includes(c.uid);
    const acts: any[] = [c.staff ? (F.staff.includes(c.uid) ? { key: 'unstaff', label: '배치 해제' } : { key: 'staff', label: '스태프로 배치', primary: true }) : F.lineup[c.role] === c.uid ? { label: '주전' } : { key: 'start', label: `${$.G.ROLE_KO[c.role]} 주전으로`, primary: true }];
    if (!c.staff) acts.push((c.lv || 0) < this.MAXLV ? { key: 'up', label: `${(c.lv || 0) + 1}강 도전` } : { label: '최대 강화' });
    if (!on) acts.push({ key: 'sell', label: `판매 🪙 ${this.SELL(c).toLocaleString()}` });
    Packs.profile({ ...base, ...this.view(c), traits: c.icon ? base.traits : c.traits }, { attr: this.attrOf(c), base: c.attr, acts, onAct: (a: string) => this.act(this._el, a, c.uid) });
  },
  // 재료 카드: 프로필 대신 짧은 안내 + 판매
  matShow(c: any) {
    const [tk, ref] = Packs.MAT[c.mat] || ['재료', c.ovr];
    openMatInfo(c, tk, ref, [{ label: '닫기' }, { label: `판매 🪙 ${this.SELL(c).toLocaleString()}`, primary: true, onClick: () => this.act(this._el, 'sell', c.uid) }]);
  },
  // 화면용 카드 (ui/react FantasyCard가 쓰는 모양)
  view(c: any) { return { ...c, ovr: this.cur(c), team: $.App.db.teams.find((x) => x.id === c.tm) || { short: c.tm || '', league: c.league }, st: c.st || {}, traits: c.traits || [] }; },
  // ---------- 클론: 경기 엔진이 쓰는 선수 · 코치 객체 ----------
  _cl: {},
  clone(c: any) {
    const id = 'fz-' + c.uid; let p = this._cl[id];
    if (!p) {
      p = this._cl[id] = { id, name: c.name, role: c.role, nation: c.nation, photo: c.photo, birthdate: c.birthdate || '2003-01-01', contractEnd: '2099-11-16', fz: c.uid, card: true, icon: !!c.icon };
    }
    p.attributes = this.attrOf(c);   // 카드 능력치 그대로 (노쇠 · 성장 없음) + 강화
    p.team = this.F().team; p.level = 'first'; p.age = $.Data.ageOn(p.birthdate, $.Clock.today()); p.lv = c.lv || 0;
    const b0 = $.Attributes.ovrFree(c.attr, c.role);   // OVR 상한 없음 (판타지)
    p.ovr = (c.icon || c.rs ? Math.max(c.ovr, b0) : b0) + this.UP[c.lv || 0];   // ICON: 카드 OVR + 전용 특성 보너스(능력치 분류 +n)
    $.Squad.rate(p); p.pa = p.ca;   // 카드는 자라지 않는다 (뽑은 시즌 능력치)
    return p;
  },
  staffClone(c: any) {
    const id = 'fz-' + c.uid;
    if (c.coach) $.Coach.data[id] = { ...c.coach, head: false };
    return (this._cl[id] ||= { id, name: c.name, role: 'COACH', nation: c.nation, photo: c.photo, birthdate: c.birthdate, fz: c.uid, card: true, team: this.F().team });
  },
  _inj: 0,
  inject() {
    if (!this.on() || this._inj || !$.App.db) return; this._inj = 1;
    try {
      const F = this.F(), t = $.App.db.teams.find((x) => x.id === F.team); if (!t) return;
      if (!F.init) {   // 처음 한 번: 실제 선수는 정해 둔 팀으로 (2군은 FA). 이적 기록으로 남아 저장 · 불러오기에도 그대로
        F.init = 1;
        t.players.filter((p) => !p.fz).forEach((p) => $.Contract.moveTo(p.id, 'free'));   // 전원 FA
        (t.cl || []).forEach((p) => $.Contract.moveTo(p.id, 'free'));
        $.Squad.apply();
      }
      if (!t._fzStaff) { t._fzStaff = 1; const fr = $.App.db.free; (t.staff || []).filter((s) => !s.fz).forEach((s) => { if (fr) (fr.staff ||= []).push({ ...s, team: 'free', free: true }); }); }
      t.cl = []; t.academy = [];
      const st = $.App.state.starters = {};
      this.ROLES.forEach((r: string) => { const u = F.lineup[r]; if (u && this.card(u)) (st as Dict)[r] = 'fz-' + u; });
      t.players = this.ROLES.map((r: string) => this.card(F.lineup[r])).filter(Boolean).map((c: any) => this.clone(c));   // 팀 선수는 주전 5명뿐 — 후보는 카드로만 (선수 상태 · 관계 · 숙련도 같은 화면에 안 나온다)
      t.players.sort((a, b) => ((((st as Dict)[b.role] === b.id) as any) - (((st as Dict)[a.role] === a.id) as any)) || (b.ovr - a.ovr)); $.MOCK.markSubs(t.players);
      t.staff = F.staff.map((u: number) => this.card(u)).filter(Boolean).map((c: any) => this.staffClone(c));
      if (typeof $.Traits !== 'undefined') $.Traits.cache = null;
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
  champPack(e: any) { const b = e.base || String(e.id).split(':').pop(); if ($.Season.qual(b)) return null; if (b in this.CHAMP) return this.CHAMP[b]; return e.kind === 'playoffs' ? 'highlight' : e.kind === 'regular' || e.kind === 'event' ? 'plus' : null; },
  prizeOf(kind: string, place: number, n: number) { const T = this.PRIZE[kind] || this.PRIZE.event; return T[place === 1 ? 0 : place === 2 ? 1 : place <= 4 ? 2 : place <= Math.ceil(n / 2) ? 3 : 4]; },
  ranks() {
    const F = this.F(), my = F.team, ev = (F.ev ||= {});
    ($.Schedule.events || []).forEach((e) => {
      if (ev[e.id] || e.kind === 'stove' || e.past || e.start < F.since || !$.Season.done(e.id)) return;
      const ms = $.Season.evMatches(e.id); if (!ms.some((m: ScheduledMatch) => $.Season.pair(m).includes(my))) return;
      const R = $.Season.ranking(e), place = R.indexOf(my) + 1; if (!place) return;
      const q = $.Season.qual(e.base), [c, pr] = this.prizeOf(q ? 'qual' : e.kind, place, R.length); ev[e.id] = { place, c, pr };
      FzVer.prize(e.id, place, R.length, c, pr); try { typeof $.Act !== 'undefined' && $.Act.gain('prize', c, `대회 상금 · ${place}위`); } catch (x: any) {}
      const gid = place === 1 ? this.champPack(e) : null, gpk = gid && Packs.LIST.find((x: any) => x.id === gid); if (gpk) { (F.gift ||= []).push(gid); ev[e.id].gift = gid; }
      const pl = `${q ? '예선 ' : ''}${place}위`, msg = `${e.label || e.name} ${pl} — 🪙 +${c.toLocaleString()}${pr ? ` · 강화 보호권 +${pr}` : ''}${gpk ? ` · 🎁 ${gpk.name}` : ''}`;
      $.UI.toast(`판타지 순위 보상: ${msg}`, 5000);
      $.Inbox.push({ from: { name: '판타지', role: 'coach' }, subject: `판타지 순위 보상: ${e.label || e.name} ${pl}`, priority: 'normal', link: 'fantasy-club',
        body: `${$.Sim.josa(e.label || e.name, '이', '가')} 끝났습니다. 최종 ${pl} (${R.length}팀).\n\n보상: 🪙 ${c.toLocaleString()}${pr ? `, 강화 보호권 ${pr}장` : ''}${gpk ? `, ${gpk.name} (팩 상점 → 받은 보상 팩에서 열기)` : ''}\n\n강화 보호권: 강화에 실패해도 단계가 내려가지 않습니다 (강화 화면에서 사용).` });
    });
  },
  daily() {
    if (!this.on() || typeof $.Schedule === 'undefined' || !$.Schedule.matches) return;
    try { this.ranks(); } catch (e: any) { console.warn('[fantasy] 순위 보상', e); }
    const F = this.F(), my = F.team; let got = 0, w = 0, l = 0;
    $.Schedule.matches.forEach((m) => {
      if ((m.t1 !== my && m.t2 !== my) || F.paid[m.id] || !$.Season.rec(m)) return;
      F.paid[m.id] = 1; const won = $.Season.winner(m) === my; won ? w++ : l++; got += won ? this.WIN : this.LOSS; FzVer.match(m.id, won, won ? this.WIN : this.LOSS);   // 경기마다 서버에 (서버가 경기 자리 · 리그 · 횟수를 확인)
    });
    try { FzEvent.settle(); } catch (e: any) {}
    if (!got) return;
    try { FzEvent.hit('play', w + l); if (w) FzEvent.hit('win', w); } catch (e: any) {}
    F.W += w; F.L += l;   // 코인은 위에서 경기마다 (Wallet.gain)
    try { if (typeof $.Act !== 'undefined') { if (w) $.Act.ev('fz_match', 'win', w, 0, `판타지 경기 · 승리 ${w}`); if (l) $.Act.ev('fz_match', 'loss', l, 0, `판타지 경기 · 패배 ${l}`); $.Act.gain('match', got, `경기 보상 · ${w}승 ${l}패`); } } catch (x: any) {}
    const srvMat = !F.admin, mats = w && !srvMat ? Packs.open({ mat: this.MAT_WIN, n: w }) : []; if (mats.length) this.gain(mats);
    if (w && srvMat) FzDraw.winMats(w);   // 서버 전용: 서버가 재료 카드를 뽑는다 (연결 전이면 모아 두었다가)   // 서버가 재료 카드를 뽑는다 (경기 보상 확인 뒤)
    $.UI.toast(`판타지 보상: ${w ? `승리 ${w}` : ''}${w && l ? ' · ' : ''}${l ? `패배 ${l}` : ''} → 🪙 +${got.toLocaleString()}${mats.length ? ` · 재료 카드 ${mats.map((c: any) => Packs.MAT[c.mat][0]).join(' · ')}` : ''}`, 3500);
  },
  // ---------- 메뉴: 판타지 탭 추가 · 커리어 전용 화면 끄기 ----------
  GONE: { 'roster-challengers': 'fantasy-club', 'roster-academy': 'fantasy-club', 'roster-contracts': 'fantasy-club', 'recruit-search': 'fantasy-shop', 'recruit-fa': 'fantasy-shop', 'recruit-youth': 'fantasy-shop',
    'recruit-teams': 'fantasy-shop', 'recruit-coaches': 'fantasy-shop', 'recruit-retired': 'fantasy-shop', 'recruit-shortlist': 'fantasy-shop', 'recruit-offers': 'fantasy-club', 'career-packs': 'fantasy-shop', 'club-staff': 'fantasy-club', 'club-salary-cap': 'fantasy-club', 'club-finance': 'fantasy-club', 'club-sponsors': 'fantasy-club', 'club-board': 'fantasy-history', 'club-meeting': 'fantasy-history', 'club-history': 'fantasy-history', 'career-ranking': 'fantasy-ranking', 'career-chal': 'career-profile', 'career-reputation': 'career-profile', 'roster-relations': 'roster-condition' },
  // 판타지 메뉴 모양 — 관리자 통계 표도 이걸 그대로 써서 새 탭이 생기면 자동 반영
  navEdit(N: any) {
    N.splice(1, 0, { id: 'event', label: '이벤트', icon: 'gift', tabs: [['daily', '일일보상'], ['trade', '교환'], ['coupon', '쿠폰센터'], ['more', '기간 이벤트']] });   // 홈과 판타지 사이 (2026-12-08)
    N.splice(2, 0, { id: 'fantasy', label: '판타지', icon: 'cards', tabs: [['club', '내 카드'], ['collection', '컬렉션'], ['shop', '팩 상점'], ['online', '온라인 대련'], ['ranking', '랭킹'], ['history', '구단 역사']] });
    const R = N.find((m: any) => m.id === 'roster'); R.tabs = R.tabs.filter((t: any) => t[0] !== 'contracts'); R.tabs.forEach((t: any) => { if (t[3]) t[3] = t[3].filter((g: string[]) => !['roster-challengers', 'roster-academy', 'roster-relations'].includes(g[0]!)); });   // 선수 관계 · 팀합 화면도 없음
    const i = N.findIndex((m: any) => m.id === 'recruit'); if (i >= 0) N.splice(i, 1);
    const C = N.find((m: any) => m.id === 'club'); C.tabs = C.tabs.filter((t: any) => !['money', 'staff', 'board', 'meeting'].includes(t[0]));   // 재정 · 스폰서 · 샐러리캡도 없음 (코인만) C.tabs.forEach(t => { if (t[3]) t[3] = t[3].filter(g => g[0] !== 'club-salary-cap'); });
    const ci = N.findIndex((m: any) => m.id === 'club'); if (ci >= 0 && !N[ci].tabs.some((t: string[]) => t[0] !== 'history')) N.splice(ci, 1);   // 구단 역사만 남으면 구단 메뉴는 빼고 판타지 > 구단 역사로 (2026-12-15)
    const K = N.find((m: any) => m.id === 'career'); K.tabs = K.tabs.filter((t: any) => t[0] !== 'packs' && t[0] !== 'ranking' && t[0] !== 'chal');
    K.tabs.forEach((t: any) => { if (t[3]) t[3] = t[3].filter((g: string[]) => g[0] !== 'career-reputation'); });   // 평판(감독 구직 수준)은 커리어 전용   // 랭킹은 판타지 > 랭킹 하나만
    return N;
  },
  nav() {
    if (!this.on() || this._nav) return; this._nav = 1;
    $.NAV_ICON.cards = 'M4 7h11v14H4zM9 3h11v14';
    $.NAV_ICON.gift = 'M3 9h18v4H3zM5 13h14v8H5zM12 9v12M12 9c-2-4-6-4-6-1s4 1 6 1c2 0 6 2 6-1s-4-3-6 1';
    this.navEdit($.NAV);
    Object.assign($.NAV_GONE, this.GONE); $.Nav.DEFAULT = 'portal-overview';
  },
  // ---------- 컬렉션: 카드 시즌별 도감 — 한 번이라도 가진 카드는 공개, 아직 못 뽑은 카드는 검은 카드에 ? ----------
  //   새 시즌은 SEASONS에 한 줄 추가: cards()가 그 시즌 카드 목록 (아직 안 나온 시즌은 slots만 — 전부 ?)
  SEASONS: [
    { id: 'live', name: 'LIVE 27', desc: '4대 리그 현역 선수 · 1군과 2군(CL · 아카데미)', cards: () => Packs.pool().live, key: (c: any) => 'l:' + c.id },
    { id: 'icon', name: 'ICON', desc: '각 리그를 빛낸 레전드', cards: () => Packs.pool().icon, key: (c: any) => 'i:' + c.id },
    { id: 'rs27', name: 'RS27', desc: '라이징 스타 27 — 2027 시즌 유망 신인 24명', cards: () => Packs.pool().rs, key: (c: any) => 'RS27:' + c.id },
    { id: 'allpro26', name: 'AP26', desc: 'ALL-PRO 26 — 2026 올해의 선수 · 라인별 3명', slots: 15, soon: 1, bg: 'assets/img/packs/bg-allpro26.webp' },   // 표시 이름은 AP26 (설명에만 ALL-PRO 26 전체 이름) · bg: 카드 · 전광판 뒷배경 (아직 안 씀)
  ],
  colKey(c: any) { return (c.icon ? 'i:' : c.season ? c.season + ':' : 'l:') + c.id; },
  collection(el: HTMLElement) {
    const F = this.F(); F.seen ||= {}; F.cards.forEach((c: any) => { if (!c.mat && !c.staff) F.seen[this.colKey(c)] = 1; });   // 팔거나 강화 재료로 써도 도감에는 남는다
    showCollection(el, this);
  },
  // ---------- 내 카드 화면 ----------
  club(el: HTMLElement) { this._el = el; showClub(el, this); },
  // ---------- 일괄 판매 ----------
  //   조건(OVR 이하 · 중복만 · 재료 포함)으로 고른 뒤, 미리보기에서 카드를 눌러 빼거나 넣고 한 번에 판다
  //   주전 · 배치한 코치 카드는 언제나 제외. ICON · 강화한 카드는 켜야만 들어간다
  BULK_KEY: 'lm27.fzBulk',
  //   kind: 'pl' 선수 (기존 그대로) · 'co' 코치 카드 · 'mat' 재료 카드
  bulkSell(kind: any = 'pl') {
    const F = this.F(), KEY = kind === 'pl' ? this.BULK_KEY : this.BULK_KEY + '.' + kind; let o: Dict = {}; try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e: any) {}
    o = { max: 79, dup: false, mat: false, icon: false, lv: false, ...o };
    const off = new Set<number>(), used = (u: any) => Object.values(F.lineup).includes(u) || F.staff.includes(u);
    const pick = () => {
      if (kind === 'mat') return F.cards.filter((c: any) => c.mat);
      if (kind === 'co') {
        const best: Dict = {};
        if (o.dup) F.cards.filter((c: any) => c.staff).forEach((c: any) => { const b = best[c.id]; if (!b || (used(c.uid) && !used(b.uid)) || (used(c.uid) === used(b.uid) && this.cur(c) > this.cur(b))) best[c.id] = c; });
        return F.cards.filter((c: any) => c.staff && !used(c.uid) && (!o.dup || best[c.id].uid !== c.uid) && (o.max >= 999 || this.cur(c) <= o.max)).sort((a: any, b: any) => this.cur(b) - this.cur(a));
      }
      const L = F.cards.filter((c: any) => !c.staff && !used(c.uid) && (c.mat ? o.mat : (o.icon || !c.icon) && (o.lv || !c.lv)));
      const best: Dict = {};   // 중복만: 같은 선수는 가장 좋은 카드 1장 남김 (주전으로 쓰는 카드가 있으면 그 카드)
      if (o.dup) F.cards.filter((c: any) => !c.staff && !c.mat).forEach((c: any) => { const b = best[c.id]; if (!b || (used(c.uid) && !used(b.uid)) || (used(c.uid) === used(b.uid) && this.cur(c) > this.cur(b))) best[c.id] = c; });
      const out = L.filter((c: any) => c.mat || ((!o.dup || best[c.id].uid !== c.uid) && (o.max >= 999 || this.cur(c) <= o.max)));
      return out.sort((a: any, b: any) => ((!!a.mat as any) - (!!b.mat as any)) || this.cur(b) - this.cur(a));
    };
    openBulkSell(kind === 'co' ? '코치 카드 일괄 판매' : kind === 'mat' ? '재료 카드 일괄 판매' : '일괄 판매', { kind, o, off, list: pick }, () => {
      const L = pick().filter((c: any) => !off.has(c.uid)); if (!L.length) { $.UI.toast('팔 카드가 없습니다'); return false; }
      const sum = L.reduce((a: number, c: any) => a + this.SELL(c), 0), ids = new Set(L.map((c: any) => c.uid));
      if (this.srvNo()) return false;
      if (FzVer.on() && !F.admin) { FzVer.sell(L, (add: any) => { F.cards = F.cards.filter((c: any) => !ids.has(c.uid)); ids.forEach((u: any) => delete this._cl['fz-' + u]); $.UI.toast(`카드 ${L.length}장 판매 · 🪙 +${Number(add).toLocaleString()}`, 4000); $.Squad.apply(); if (this._el && this._el.isConnected) this.club(this._el); }); return; }   // 서버가 판매가를 계산
      F.cards = F.cards.filter((c: any) => !ids.has(c.uid)); Wallet.gain(sum, 'sell', `${L.length}|${Math.min(...(ids as any))}|${Math.max(...(ids as any))}|${sum}`); try { typeof $.Act !== 'undefined' && $.Act.gain('sell', sum, `카드 ${L.length}장 판매`); } catch (x: any) {} ids.forEach((u: any) => delete this._cl['fz-' + u]);
      try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e: any) {}
      $.UI.toast(`카드 ${L.length}장 판매 · 🪙 +${sum.toLocaleString()}`, 4000);
      $.Squad.apply(); if (this._el && this._el.isConnected) this.club(this._el);
    });
  },
  act(el: HTMLElement, a: string, uid: number) {
    const F = this.F(), c = this.card(uid); if (!c) return;
    if (a === 'view') return this.show(c);
    if (a === 'up') { document.querySelectorAll('.ip-stage').forEach((x) => x.remove()); return this.upgrade(uid); }
    if (a === 'start') F.lineup[c.role] = uid;
    if (a === 'staff') { if (F.staff.length >= 3) return $.UI.toast('스태프는 3명까지 배치할 수 있습니다. 먼저 한 명을 해제하세요'); F.staff.push(uid); }
    if (a === 'unstaff') F.staff = F.staff.filter((x: number) => x !== uid);
    if (a === 'sell' && !c._srv && this.srvNo()) return;
    if (a === 'sell' && FzVer.on() && !F.admin && !c._srv) return FzVer.sell([c], () => { c._srv = 1; this.act(el, a, uid); });   // 서버가 판매가를 계산한 뒤
    if (a === 'sell') { F.cards = F.cards.filter((x: any) => x.uid !== uid); if (!c._srv) Wallet.gain(this.SELL(c), 'sell', `1|${c.uid}|${c.uid}|${this.SELL(c)}`); try { typeof $.Act !== 'undefined' && $.Act.gain('sell', this.SELL(c), `${c.name} 카드 판매`); } catch (x: any) {} delete this._cl['fz-' + uid]; $.UI.toast(`${c.name} 카드 판매 · 🪙 +${this.SELL(c).toLocaleString()}`); }
    if (a === 'start') $.UI.toast(`${c.name} → ${$.G.ROLE_KO[c.role]} 주전`);
    $.Squad.apply(); if (el && el.isConnected && $.Router.current() === 'fantasy-club') this.club(el); else if (typeof $.Nav !== 'undefined') $.Router.go($.Router.current());
  },
  // 최적 팀 자동 구성 (2026-12-15): 누르면 바로 바꾸지 않고 기준을 고른다 — 선수(OVR 기준) · 코치(특성)
  bestTeam(el: HTMLElement) {
    const F = this.F(), staff = F.cards.filter((c: any) => c.staff), TR: Dict = {};
    const seenT: Dict = {}; staff.forEach((c: any) => (c.traits || []).forEach((t: string) => { (seenT[t] ||= new Set()).add(c.id); }));
    Object.entries(seenT).forEach(([t, S]) => { TR[t] = S.size; });
    const trDesc = (n: string) => { try { const x = Object.values($.Coach.TRAITS).find((t: any) => t[0] === n); return x ? (x as Dict)[1] || '' : ''; } catch (e: any) { return ''; } };
    const P = [['cur', '현재 OVR (강화 포함)', '라인마다 강화까지 더한 지금 OVR이 가장 높은 카드'], ['base', '기본 OVR (강화 전)', '강화 전 카드 OVR이 가장 높은 카드 — 같으면 현재 OVR'], ['lv', '강화 단계', '강화를 가장 많이 한 카드 — 같으면 현재 OVR'], ['keep', '선수는 그대로', '선수 라인업은 바꾸지 않음']];
    const C = [['ovr', '코치 OVR 순', '특성과 상관없이 OVR이 높은 코치 3명'], ...Object.keys(TR).sort((a, b) => TR[b] - TR[a] || a.localeCompare(b)).map((t) => ['t:' + t, `✦ ${t}`, `${trDesc(t) ? trDesc(t) + ' · ' : ''}이 특성 코치 ${TR[t]}명 중 OVR 높은 순`]), ['keep', '코치는 그대로', '코치 배치는 바꾸지 않음']];
    const pick = { pl: 'cur', co: staff.length ? 'ovr' : 'keep' };
    openBestTeam({ players: P as any, coaches: staff.length ? C as any : null }, pick, () => this.bestApply(el, pick.pl, pick.co));
  },
  // 고르기만 (적용 X): 선수 기준 pm → 라인업, 코치 기준 cm → 스태프 3명. 미리보기 OVR과 실제 적용이 같은 결과를 쓴다
  bestPick(pm: string, cm: string) {
    const F = this.F(), lineup: Dict = { ...F.lineup }; let staff = F.staff.slice(), trN = 0;
    if (pm !== 'keep') {
      const key = pm === 'base' ? (a: any, b: any) => (b.ovr - a.ovr) || (this.cur(b) - this.cur(a)) : pm === 'lv' ? (a: any, b: any) => ((b.lv || 0) - (a.lv || 0)) || (this.cur(b) - this.cur(a)) : (a: any, b: any) => this.cur(b) - this.cur(a) || b.ovr - a.ovr;
      this.ROLES.forEach((r: string) => { const b = F.cards.filter((c: any) => !c.staff && !c.mat && c.role === r).sort(key)[0]; if (b) lineup[r] = b.uid; });
    }
    if (cm !== 'keep') {
      const all = F.cards.filter((c: any) => c.staff).sort((a: any, b: any) => b.ovr - a.ovr), seen = new Set(), st: any[] = [];
      const add = (c: any) => { if (st.length < 3 && !seen.has(c.id)) { seen.add(c.id); st.push(c.uid); return true; } return false; };
      if (cm.startsWith('t:')) { const t = cm.slice(2); all.filter((c: any) => (c.traits || []).includes(t)).forEach((c: any) => { if (add(c)) trN++; }); }
      all.forEach(add); staff = st;
    }
    return { lineup, staff, trN };
  },
  // 미리보기: 주전 5명 평균 OVR(강화 포함) · 코치 3명 평균 OVR
  bestOvr(pk: any) {
    const avg = (L: number[]) => L.length ? L.reduce((a: number, b: number) => a + b, 0) / L.length : 0;
    const pl = this.ROLES.map((r: string) => this.card(pk.lineup[r])).filter(Boolean).map((c: any) => this.cur(c)), co = pk.staff.map((u: number) => this.card(u)).filter(Boolean).map((c: any) => c.ovr || 0);
    return { pl: avg(pl), plN: pl.length, co: avg(co), coN: co.length };
  },
  bestApply(el: HTMLElement, pm: string, cm: string) {
    const F = this.F(), pk = this.bestPick(pm, cm), trN = pk.trN; let ch = 0;
    if (pm !== 'keep') this.ROLES.forEach((r: string) => { if (pk.lineup[r] != null && F.lineup[r] !== pk.lineup[r]) { F.lineup[r] = pk.lineup[r]; ch++; } });
    if (cm !== 'keep') { const st = pk.staff; if (st.join() !== F.staff.join()) { if (st.some((u: number) => !F.staff.includes(u)) || st.length !== F.staff.length) ch++; F.staff = st; } }
    $.UI.toast(ch ? `팀을 구성했어요${cm.startsWith('t:') ? ` — '${cm.slice(2)}' 코치 ${trN}명${trN < 3 ? ' + OVR 순 채움' : ''}` : ''}` : '이미 그 기준의 최적 팀이에요');
    $.Squad.apply(); if (typeof Fantasy.saveSoon === 'function') Fantasy.saveSoon();
    if (el && el.isConnected) this.club(el);
  },

  // ---------- 선수단 화면(판타지): 후보 · 코치는 카드로 ----------
  // ---------- 강화 화면 ----------
  SKIP_KEY: 'lm27.fzUgSkip', SORT_KEY: 'lm27.fzUgSort', WARN_KEY: 'lm27.fzUgNoWarn',
  // 재료로 갈면 아까운 카드: ICON · 강화된 카드 · OVR 80 이상
  precious(x: any) { return !!(x && !x.mat && (x.icon || x.lv || (x.ovr || 0) >= 80)); },
  // 강화 전후 능력치 차이 (이름 · 전 · 후 · 차이), 많이 바뀐 순
  attrDiff(A0: any, A1: any) {
    const lab = this._lab ||= Object.assign({}, ...Object.values($.Attributes.groups).map((g: any) => g.keys), ...Object.values($.Attributes.role));
    const out: any[] = [];
    ['physical', 'macro', 'mental', 'role'].forEach((g) => Object.keys({ ...(A0[g] || {}), ...(A1[g] || {}) }).forEach((k) => {
      const a = (A0[g] || {})[k] || 0, b = (A1[g] || {})[k] || 0; if (Math.abs(b - a) >= .05) out.push({ n: lab[k] || k, a, b, d: b - a });
    }));
    return out.sort((x: any, y: any) => Math.abs(y.d) - Math.abs(x.d));
  },
  // 강화 연출: 재료가 빨려 들어감 → 충전 → 결과(성공 빛 · 실패 균열 · 보호막) → 오른 능력치. 건너뛰기 가능
  ugPlay(a: any, draw: any, sfx: any, done: any) {   // a: ui/react FantasyUpgrade의 UpAnim. 돌려주는 함수 = 건너뛰기 / 확인 단추
    const L = a.last, T: any[] = [], at = (ms: number, f: any) => T.push(setTimeout(f, ms)), step = (c: string) => { if (c) a.cls.push(c); draw(); };
    const reveal = () => {
      if (a.shown) return; a.shown = true;
      a.cap = L.res === 'ok' ? `강화 성공! ${L.lv}강` : L.res === 'kept' ? `실패 · 보호권으로 ${L.lv}강 유지` : `강화 실패 · ${L.lv}강`;
      step('reveal'); sfx();
    };
    const stats = () => { reveal(); if (a.ended) return; a.ended = true; step('done'); };
    step('');
    at(60, () => step('feed'));
    at(950, () => { a.cap = '강화 중…'; step('charge'); PackFX.sfx('shake'); });
    at(2400, reveal);
    at(3000, stats);
    return () => { T.forEach(clearTimeout); if (a.ended) return done(); step('fast'); stats(); };
  },
  upgrade(uid: number) {
    const F = this.F(), c = this.card(uid); if (!c || c.staff) return;
    const used = (u: number) => Object.values(F.lineup).includes(u) || F.staff.includes(u), st = openUpgradeStage();
    let sel: any[] = [], busy = 0, res: any = null, guard = false, last: any = null, skip = false, anim: any = null, skipAnim: any = () => {};
    let warn: any = null, noWarn = false;
    const keepSet = (k: string, v: number | string) => { try { $.Store.set(k, v); } catch (e: any) {} };
    try { skip = !!$.Store.get(this.SKIP_KEY); noWarn = !!$.Store.get(this.WARN_KEY); } catch (e: any) {}
    // 재료 정렬 (기억함). ICON도 똑같이 정렬 — 대신 아까운 카드를 갈 때 경고
    const SORTS: [string, string][] = [['cheap', '싼 재료 먼저'], ['fill', '게이지 많이 차는 순'], ['ovrD', 'OVR 높은 순'], ['ovrA', 'OVR 낮은 순'], ['role', '같은 포지션 먼저'], ['new', '최근 얻은 순']];
    let sort = 'cheap'; try { const v = $.Store.get(this.SORT_KEY); if (SORTS.some((x) => x[0] === v)) sort = v; } catch (e: any) {}
    const cmp = (a: any, b: any) => (({
      cheap: () => this.cur(a) - this.cur(b), fill: () => this.fill(b, c) - this.fill(a, c) || this.cur(a) - this.cur(b), ovrD: () => this.cur(b) - this.cur(a), ovrA: () => this.cur(a) - this.cur(b),
      role: () => ((b.role === c.role) as any) - ((a.role === c.role) as any) || this.cur(a) - this.cur(b), new: () => b.uid - a.uid }) as Dict)[sort]();
    const close = () => { st.close(); $.Squad.apply(); if (this._el && this._el.isConnected && $.Router.current() === 'fantasy-club') this.club(this._el); };
    const free = (f: any) => (...a: any[]) => { if (!busy) f(...a); };   // 연출 · 서버 답을 기다리는 동안에는 누르지 못한다
    const draw = () => st.view({
      c, sel, busy: !!busy, res, last, guard, skip, noWarn, warn, sort, sorts: SORTS, anim, pool: F.cards.filter((x: any) => x.uid !== uid && !x.staff && !used(x.uid)).sort(cmp),
      close: free(close), setGuard: free((v: boolean) => { guard = v; draw(); }), setSkip: free((v: boolean) => { skip = v; keepSet(this.SKIP_KEY, v ? 1 : 0); draw(); }), setNoWarn: free((v: boolean) => { noWarn = v; keepSet(this.WARN_KEY, v ? 1 : 0); draw(); }),
      setSort: (v) => { sort = v; keepSet(this.SORT_KEY, v); draw(); }, unwarn: free(() => { warn = null; draw(); }), skipAnim: () => skipAnim(),
      toggle: free((x: number) => { if (warn) return; res = null; sel = sel.includes(x) ? sel.filter((y: number) => y !== x) : sel.length < this.MATS ? [...sel, x] : sel; draw(); }),
      go: free(() => { if (warn) return; const pr = noWarn ? [] : sel.map((y: number) => this.card(y)).filter((x: any) => this.precious(x)); if (pr.length) { warn = pr; return draw(); } go(); }),
      goAnyway: free((noMore: boolean) => { if (noMore) { noWarn = true; keepSet(this.WARN_KEY, 1); } warn = null; go(); }),
    });
    // 서버 검증(js/fzverify.js)이 켜져 있으면 성공 여부 · 보호권 · 재료를 서버가 정한다 (확률은 같은 식). srv: 서버의 답
    const go = (srv?: any): any => {
      if (!sel.length || (c.lv || 0) >= this.MAXLV) return;
      if (!srv && this.srvNo()) return;
      if (FzVer.on() && !F.admin && !srv) { busy = 1; draw(); return FzVer.up(c, sel, guard).then((r: any) => { busy = 0; if (!r) return draw(); go(r); }); }
      const lv0 = c.lv || 0, nx = lv0 + 1, ok = srv ? !!srv.success : Math.random() * 100 < this.chance(c, sel);
      const A0 = this.attrOf(c), o0 = this.cur(c), pre = this.view(c), mats = sel.map((y: number) => this.card(y)).filter(Boolean).map((x: any) => this.view(x));
      // 결과는 먼저 정한다 (연출 도중 닫아도 결과는 그대로)
      F.cards = F.cards.filter((x: any) => !sel.includes(x.uid)); sel.forEach((y: number) => delete this._cl['fz-' + y]); sel = [];
      const keep = srv ? !!srv.keep : !ok && guard && F.prot > 0 && lv0 > 0;
      if (srv) { if (srv.prot != null) F.prot = +srv.prot; if (!F.prot) guard = false; }
      else if (guard && F.prot > 0 && lv0 > 0) { if (F.admin) F.prot = 999; else FzSrv.prot('use', 1, `${c.uid}:${lv0}`); if (!F.prot) guard = false; }   // 보호권: 서버에서 1장 (js/fzsrv.js)
      c.lv = srv ? srv.lv : ok ? nx : keep ? lv0 : Math.max(0, lv0 - 1); if (!c.lv) delete c.lv;
      res = ok ? 'ok' : keep ? 'kept' : 'no';
      try { if (typeof $.Act !== 'undefined') { $.Act.ev('enhance', ok ? 'ok' : 'fail', 1, 0, `강화 · ${c.name || ''} +${lv0} → +${c.lv || 0} ${ok ? '성공' : keep ? '실패 (보호권)' : '실패'}`); if (keep) $.Act.ev('enhance', 'prot', 1, 0, '강화 보호권 사용'); } } catch (x: any) {}
      try { FzEvent.hit('up'); } catch (e: any) {}
      $.SaveSystem.commit();   // 강화 결과는 연출 전에 저장
      last = { res, nx, lv0, lv: c.lv || 0, o0, o1: this.cur(c), rows: this.attrDiff(A0, this.attrOf(c)) };
      const fin = () => { PackFX.sfx(ok ? 'upgrade' : 'shake'); if (ok && nx >= 7) PackFX.cheer(); };
      if (skip) { fin(); return draw(); }
      busy = 1; anim = { last, pre, post: this.view(c), mats, cls: [], cap: `${nx}강 도전`, shown: false, ended: false };
      skipAnim = this.ugPlay(anim, draw, fin, () => { busy = 0; anim = null; draw(); });
    };
    st.el.onclick = (e) => { e.stopPropagation(); if (e.target === st.el && !busy) close(); };   // 전역 카드 클릭(프로필)이 열리지 않게
    draw();
  },
};

export function install() {
// ---------- 커리어 엔진과 연결 ----------
document.addEventListener('DOMContentLoaded', () => {
  if (!flatSquad()) { const ap = $.Squad.apply; $.Squad.apply = function (...a: any[]) { const r = ap.apply(this, a); try { Fantasy.inject(); } catch (e: any) { console.warn('[fantasy]', e); } return r; }; }
  else flags.fzInject = true;   // 선수단 모듈이 있으면 그쪽 apply 끝에서 (squad.ts)
  if (typeof $.Engine !== 'undefined') $.Engine.on(() => { try { Fantasy.daily(); } catch (e: any) { console.warn('[fantasy]', e); } });
  // 판타지에서 끄는 커리어 기능: 이사회(평가 · 회의 · 경질 · 재계약 · 이직 제안) · 트레이드설 · 다른 구단 바이아웃 · 계약 협상
  const off = (O: any, keys: string[], msg?: string) => O && keys.forEach((k: string) => { const f = O[k]; if (typeof f === 'function') O[k] = function (...a: any[]) { if (Fantasy.on()) { if (msg) $.UI.toast(msg, 2500); return; } return f.apply(this, a); }; });
  off($.Board, ['fire', 'offersIn', 'monthly', 'meet', 'meetRenew']);
  off(typeof $.BoardMeet !== 'undefined' && $.BoardMeet, ['open', 'ensure']);
  off(typeof $.Trade !== 'undefined' && $.Trade, ['daily', 'rumor', 'propose']);
  off(typeof $.Transfer !== 'undefined' && $.Transfer, ['bidFor']);
  off(typeof $.Neg !== 'undefined' && $.Neg, ['open'], '판타지 모드에서는 계약 협상이 없습니다 — 카드는 팩으로 모읍니다');
  const po = $.Player.open; $.Player.open = function (id: string, ...a: any[]) { if (Fantasy.on() && String(id).startsWith('fz-')) { const c = Fantasy.card(+String(id).slice(3)); if (c) return Fantasy.show(c); } return po.call(this, id, ...a); };   // 내 카드 선수를 누르면 카드 프로필
  // 판타지에서 오지 않는 메시지: 이사회 · 재무 · 스폰서 · 에이전트(계약) · 선수 개인 요청(휴가 · 불만 — 카드는 사람이 아니다) · 2군 · 아카데미 · 유망주
  const ip = $.Inbox.push; $.Inbox.push = function (m: any, ...a: any[]) {
    if (Fantasy.on() && m && ((m.from && ['board', 'agent', 'player'].includes(m.from.role)) || /\[CL\]|2군|콜업|아카데미|유망주|챌린저스|연습생|스폰서|예산|연봉|재계약|계약 만료/.test(m.subject || ''))) return m;
    return ip.call(this, m, ...a);
  };
  const mv = $.Contract.moveTo; $.Contract.moveTo = function (pid: string, to: string) { if (Fantasy.on() && String(pid).startsWith('fz-')) return; return mv.call(this, pid, to); };   // 카드 클론은 어디로도 이적하지 않는다
  // 판타지 카드: 감독 관계 · 팀합(호흡) · 언어 소통이 없다 — 팀합은 모든 카드 조합이 같은 중간값(같이 1년 뛴 수준)으로 고정
  const fz = (p: Player) => Fantasy.on() && p && String(p.id).startsWith('fz-');
  if (typeof $.Cond !== 'undefined') {
    const cp = $.Cond.parts; $.Cond.parts = function (p: Player, ...a: any[]) { const r = cp.call(this, p, ...a); if (fz(p)) { r.total -= r.rel; r.rel = 0; } return r; };
    const ch = $.Cond.chem; $.Cond.chem = function (line: Player[], ...a: any[]) { return (line || []).some(fz) ? 7 : ch.call(this, line, ...a); };
    const cm = $.Cond.comm; $.Cond.comm = function (t: Team, line: Player[], ...a: any[]) { return (line || []).some(fz) ? 0 : cm.call(this, t, line, ...a); };
  }
  if (typeof $.Rel !== 'undefined') { const ra = $.Rel.add; $.Rel.add = function (pid: string, ...a: any[]) { if (Fantasy.on() && String(pid).startsWith('fz-')) return; return ra.call(this, pid, ...a); }; }
  // 계속: 판타지는 계약 · 이적 같은 끊김이 없으니 한 번에 최대 한 달 (경기날 · 답해야 하는 메시지에서는 그대로 멈춘다)
  if (typeof $.Engine !== 'undefined') { const md = $.Engine.MAX_DAYS; Object.defineProperty($.Engine, 'MAX_DAYS', { get() { return Fantasy.on() ? 30 : md; }, configurable: true }); 
    const dl = $.Engine.delay; $.Engine.delay = function (k: any, ...x: any[]) { const v = dl.call(this, k, ...x); return Fantasy.on() && k === 'day' ? v * .2 : v; }; }   // 하루 넘기는 연출도 빠르게 (한 달 ≈ 11초)
  const nr = $.Nav.render; $.Nav.render = function (...a: any[]) { Fantasy.nav(); return nr.apply(this, a); };
  // 팩 상점의 코인 · 천장 · 주간 한도는 판타지 저장에 (미리보기는 메모리)
  ['coins', 'pity', 'used'].forEach((k) => { let v = Packs[k]; Object.defineProperty(Packs, k, { get() { if (k === 'coins' && Fantasy.admin()) Fantasy.F().coins = Fantasy.INF; return Fantasy.on() ? Fantasy.F()[k] : v; }, set(x: any) { if (Fantasy.on()) Fantasy.F()[k] = x; else v = x; } }); });
  const un = Packs.usedN; Packs.usedN = function (...a: any[]) { return Fantasy.admin() ? 0 : un.apply(this, a); };   // 관리자: 주간 한도 없음
});
// 판타지 스크림 보상: 팀합(케미)이 없는 대신 코인 — 경기 보상(승 6,000 · 패 2,000)보다 적게, 판마다
Fantasy.SCRIM_WIN = 800; Fantasy.SCRIM_LOSS = 300;
if (typeof $.Scrim !== 'undefined') { const sf = $.Scrim.finish; $.Scrim.finish = function (id: any, series: any, ...a: any[]) {
  const s0 = this.find(id), had = s0 && s0.result; const r = sf.call(this, id, series, ...a);
  try {
    if (Fantasy.on() && s0 && !had && s0.result) {
      const F = Fantasy.F(), my = $.App.state.teamId, gs = (series.games || []).filter((x: any) => x.result), w = gs.filter((x: any) => x.result.win === my).length, l = gs.length - w;
      const got = w * Fantasy.SCRIM_WIN + l * Fantasy.SCRIM_LOSS;
      if (got && F) { FzVer.scrim('scrim:' + id, w, l, got); try { typeof $.Act !== 'undefined' && $.Act.gain('scrim', got, `스크림 보상 · ${w}승 ${l}패`); } catch (x: any) {} $.UI.toast(`스크림 보상: ${w}승 ${l}패 → 🪙 +${got.toLocaleString()}`, 3500); }
    }
  } catch (e: any) { console.warn('[fantasy] 스크림 보상', e); }
  return r;
}; }
$.Views['fantasy-club'] = async (el: HTMLElement) => { await Packs.load(); if (!Fantasy.on()) return $.Router.go('portal-overview'); Fantasy.club(el); Fantasy.resumeScout(() => Fantasy.club(el)); };
$.Views['fantasy-collection'] = async (el: HTMLElement) => { await Packs.load(); if (!Fantasy.on()) return $.Router.go('portal-overview'); Fantasy.collection(el); };
$.Views['fantasy-shop'] = (el: HTMLElement) => { if (!Fantasy.on()) return $.Router.go('portal-overview'); Packs.render(el); Fantasy.resumeScout(() => Packs.render(el)); };
}
