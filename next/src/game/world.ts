// @ts-nocheck
// 시계 · 밴픽 AI · 뉴스 · 하루 진행 · 대회 결과 · 라커룸 (3.0.0 7단계): 옛 js/clock.js + draft.js + news.js + engine.js + results.js + locker.js
//   하루 진행(World · Engine · Proc · Events)과 받은 편지함(Inbox). 뒤 파일 · 옮긴 모듈이 감싸는 것은 그쪽 install에 (2차에서 정리). 화면(Views · render)은 10단계
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
let $: any = {};
export const ENV = ['$', '$$', 'App', 'Attributes', 'Career', 'Champions', 'Coach', 'Community', 'Contract', 'CupDraft', 'Data', 'Faces', 'Fantasy', 'Fmt', 'G', 'Icons', 'Links', 'Live', 'Manager', 'Mastery', 'Match', 'MatchLock', 'Meta2', 'Music', 'Nav', 'Patch', 'Player', 'Portal', 'Register', 'Rel', 'Results', 'Rivalry', 'Roster', 'Router', 'SaveSystem', 'Schedule', 'Scrim', 'Season', 'Sim', 'SoloQ', 'Squad', 'Stats', 'Store', 'Traits', 'Transfer', 'Tutorial', 'UI', 'Views'] as const;
export function link(env) { $ = env; }

// ---------- js/clock.js ----------
export const Clock = {
  START: '2026-11-16', // 커리어 시작일: 2026 월즈 결승(11월 15일 한국 시간 새벽) 다음 날 = 스토브리그 첫날
  today() { return (typeof $.App !== 'undefined' && $.App.state && $.App.state.date) || this.START; },
  year(d = this.today()) { return +d.slice(0, 4); },
  // 계속 버튼(Engine.continue)이 하루씩 넘긴다
  set(ymd) { $.App.state.date = ymd; },
};

// ---------- js/draft.js ----------
export const Style = {
  DIMS: { early: '초반', late: '후반', fight: '한타', pick: '끊기', split: '스플릿', poke: '포킹', engage: '이니시', peel: '보호' },
  ROLE_W: {
    ASSASSIN: { early: .7, pick: .9, split: .3 }, BURST: { pick: .7, poke: .3, fight: .4 }, BATTLEMAGE: { fight: .9, late: .4 },
    ARTILLERY: { poke: 1, late: .4 }, MAGE: { fight: .5, late: .5, poke: .3 }, MARKSMAN: { late: .9, fight: .6 },
    FIGHTER: { early: .5, split: .5, fight: .4 }, JUGGERNAUT: { split: .5, fight: .6, early: .4 }, DIVER: { engage: .7, pick: .5, early: .5 },
    SKIRMISHER: { split: .8, late: .5, early: .2 }, TANK: { engage: .6, fight: .7, peel: .3 }, VANGUARD: { engage: 1, fight: .8 },
    WARDEN: { peel: 1, fight: .4 }, CATCHER: { pick: 1, engage: .6, early: .4 }, ENCHANTER: { peel: .9, late: .5 },
    SUPPORT: { peel: .3 }, SPECIALIST: { late: .4, split: .3, poke: .3 },
  },
  FIX: {
    Kassadin: { late: 1, early: .1 }, Kayle: { late: 1, early: 0 }, Vayne: { late: 1, early: .2 }, Jinx: { late: 1, early: .2 }, KogMaw: { late: 1, early: .1 },
    Azir: { late: .9, early: .3 }, Ryze: { late: .8 }, Smolder: { late: 1, early: .1 }, Aphelios: { late: .9 }, Zeri: { late: .9 }, Viktor: { late: .8 },
    Gwen: { late: .8, split: .7 }, Fiora: { split: 1, late: .7 }, Jax: { split: .9, late: .8 }, Camille: { split: .9, pick: .7 }, Yorick: { split: 1 }, Tryndamere: { split: 1 },
    Draven: { early: 1, late: .5 }, Lucian: { early: .9 }, Kalista: { early: .9, engage: .4 }, Renekton: { early: 1 }, Pantheon: { early: 1, pick: .7 },
    LeeSin: { early: .9, pick: .8 }, Elise: { early: 1, pick: .8 }, Nidalee: { early: .9, poke: .6 }, Xinzhao: { early: .9, engage: .6 }, Jayce: { early: .8, poke: .9 },
    Leblanc: { early: .8, pick: 1 }, Rumble: { early: .7, fight: 1 }, Rell: { engage: 1, fight: .9 }, Nautilus: { engage: 1, pick: .8 }, Leona: { engage: 1, early: .7 },
    Ashe: { pick: .7, engage: .6, late: .6 }, Varus: { poke: .9 }, Ezreal: { poke: .9, late: .7 }, Xerath: { poke: 1 }, Ziggs: { poke: 1, late: .5 },
    Maokai: { engage: .9, peel: .6 }, Sejuani: { engage: 1, fight: .9 }, Orianna: { fight: 1, late: .7 }, Galio: { engage: .8, pick: .6, fight: .8 },
    Taliyah: { pick: .7, early: .6 }, Sylas: { fight: .8, pick: .6 }, Corki: { late: .8, poke: .7 }, Lulu: { peel: 1, late: .6 }, Braum: { peel: 1, engage: .5 },
  },
  cache: {},
  of(c) {
    if (this.cache[c]) return this.cache[c];
    const ch = $.Champions.byId[c] || { roles: [] }, s = Object.fromEntries(Object.keys(this.DIMS).map(k => [k, 0]));
    (ch.roles || []).forEach(r => Object.entries(this.ROLE_W[r] || {}).forEach(([k, v]) => { s[k] = Math.max(s[k], v); }));
    Object.assign(s, this.FIX[c] || {});
    // 실데이터: 짧은 경기(27분 미만) 승률과 긴 경기(33분 이상) 승률 차이로 초반/후반 성향을 보정
    if (typeof $.Stats !== 'undefined' && $.Stats.of(c) && $.Stats.of(c).g >= 15) {
      const [e, , l] = $.Stats.curve(c), d = Math.max(-.5, Math.min(.5, (e - l) * 3));
      s.early = s.early * .5 + (.5 + d) * .5; s.late = s.late * .5 + (.5 - d) * .5;
      s.real = true;
    }
    const roles = ch.roles || [];
    s.front = roles.some(r => ['TANK', 'VANGUARD', 'WARDEN', 'JUGGERNAUT'].includes(r)) ? 1 : 0;
    s.ap = ch.damageType === 'MAGIC_DAMAGE' ? 1 : ch.damageType === 'MIXED_DAMAGE' ? .5 : 0;
    s.ranged = ch.attackType === 'RANGED' ? 1 : 0;
    return (this.cache[c] = s);
  },
  // 조합 성향: 다섯 챔피언 평균 (이니시·보호는 가장 강한 챔피언 기준을 섞는다)
  comp(cs) {
    const list = cs.filter(Boolean).map(c => this.of(c)), n = list.length || 1, o = {};
    Object.keys(this.DIMS).forEach(k => { const avg = list.reduce((a, s) => a + s[k], 0) / n, mx = Math.max(0, ...list.map(s => s[k])); o[k] = ['engage', 'peel'].includes(k) ? avg * .5 + mx * .5 : avg; });
    o.front = list.reduce((a, s) => a + s.front, 0); o.ap = list.reduce((a, s) => a + s.ap, 0) / n; o.n = list.length;
    return o;
  },
};

// ---------- js/draft.js ----------
export const Draft = {
  ORDER: [['B', 'ban'], ['R', 'ban'], ['B', 'ban'], ['R', 'ban'], ['B', 'ban'], ['R', 'ban'],
    ['B', 'pick'], ['R', 'pick'], ['R', 'pick'], ['B', 'pick'], ['B', 'pick'], ['R', 'pick'],
    ['R', 'ban'], ['B', 'ban'], ['R', 'ban'], ['B', 'ban'],
    ['R', 'pick'], ['B', 'pick'], ['B', 'pick'], ['R', 'pick']],
  PHASE: i => i < 6 ? '밴 1단계' : i < 12 ? '픽 1단계' : i < 16 ? '밴 2단계' : '픽 2단계',
  // 밴픽 타이머: 30 · 60 · 90초 · 끄기 (베타 건의: 30초는 고민하기에 짧다). 고른 값은 다음 밴픽에도
  TIMES: [30, 60, 90, 0],
  TIME: (() => { try { const v = localStorage.getItem('lm27.drtime'); return v == null ? 30 : +v || 30; } catch (e) { return 30; } })(),
  roleF: 'ALL', q: '', sel: null, selRole: null, timerOn: (() => { try { return localStorage.getItem('lm27.drtime') !== '0'; } catch (e) { return true; } })(), left: 30, _tick: null, _ai: null,

  st() { return $.App.state.draft || null; },
  team(id) { return $.App.db.teams.find(t => t.id === id); },
  side(S, k) { return this.team(S.teams[k]); },

  // ---------- 코치 ----------
  // 밴픽 역량: 스태프 중 밴픽 능력치가 가장 높은 코치가 밴픽을 맡는다 (헤드 코치는 ×1.15 — js/coaches.js). 세트 상황(특성)은 coachR
  coach(t) { const c = $.Coach.team(t), p = c.by.draft; return p ? { name: p.name, r: c.draft, p } : { name: '코치 없음', r: 6, p: null }; },
  coachR(S, k) { return $.Coach.draftR(S, k); },
  coachRating(s, t) { return Math.round($.Coach.val(s, t, 'draft')); },
  grade(r) { return r >= 17 ? '최상급' : r >= 13 ? '우수' : r >= 9 ? '보통' : r >= 5 ? '미흡' : '부족'; },

  // ---------- 평가 ----------
  lineup(t, raw) {
    // 국제대회 기간: 등록한 선수만 (우리 팀 · AI 팀 모두 — js/register.js). raw면 등록 명단을 보지 않는다 (등록할 명단을 고를 때)
    const reg = !raw && t && typeof $.Register !== 'undefined' && $.Register.forTeam(t);
    if (reg) return $.Register.lineupOf(t, reg);
    return $.G.ROLES.map(r => { const ps = t.players.filter(p => p.role === r).sort((a, b) => (a.sub - b.sub) || (b.ovr || 0) - (a.ovr || 0)); return ps[0] || this.standIn(t, r); }); },
  // 상대 팀(AI) 1군에 빈 포지션이 있으면 경기 때만 대신 뛸 선수: 2군 · 아카데미 → 그 포지션 FA (스토브리그 트라이아웃처럼).
  // 계약은 하지 않는다 (빈자리는 Market.shop이 콜업 · 영입으로 채운다). 우리 팀은 대신 채우지 않는다 (출전 불가 안내)
  standIn(t, r) {
    if (!t || t.id === $.App.state.teamId) return null;
    const ok = p => p && p.role === r && (p.ovr || 0) > 0, by = (a, b) => (b.ovr || 0) - (a.ovr || 0);
    return [...(t.cl || []), ...(t.academy || [])].filter(ok).sort(by)[0] || (($.App.db.free && $.App.db.free.players) || []).filter(ok).sort(by)[0] || null;
  },
  metaMap() {
    if (this._meta) return this._meta;
    const agg = {};
    if (this.M) $.Champions.list.forEach(ch => { agg[ch.id] = this.blend(ch.nameEn); });
    else Object.values($.Mastery.pools || {}).forEach(l => l.forEach(e => { agg[e.c] = (agg[e.c] || 0) + (e.g26 || 0); }));
    const ranked = Object.entries(agg).filter(([, g]) => g > 0).sort((a, b) => b[1] - a[1]);
    this._meta = {}; ranked.forEach(([c], i) => { this._meta[c] = Math.pow(1 - i / ranked.length, 1.6); });
    return this._meta;
  },
  meta(c) { return this.metaMap()[c] || 0; },
  // 메타 등급: 지금 패치 메타(metaNow) 순위 상위 5% S · 15% A · 35% B (메타 탭과 같은 기준)
  tierMap() {
    const day = Clock.today(); if (this._tier && this._tier.day === day) return this._tier.m;
    const r = $.Champions.list.map(ch => [ch.id, this.M ? this.metaNow(ch.id) : this.meta(ch.id)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), m = {};
    r.forEach(([c], i) => { m[c] = i < r.length * .05 ? 'S' : i < r.length * .15 ? 'A' : i < r.length * .35 ? 'B' : 'C'; });
    this._tier = { day, m }; return m;
  },
  tier(c) { return this.tierMap()[c] || 'C'; },
  mast(p, c) { const e = p && $.Mastery.pool(p.id).find(x => x.c === c); return e ? { m: e.m, sig: e.sig } : { m: 0, sig: false }; },
  fits(c, r) { const ch = $.Champions.byId[c]; return !ch || !(ch.positions || []).length || ch.positions.includes(r); },
  taken(S) { return new Set([...S.bans.B, ...S.bans.R, ...S.picks.B.map(x => x.c), ...S.picks.R.map(x => x.c), ...(S.fearless || [])].filter(Boolean)); },
  openRoles(S, k) { return $.G.ROLES.filter(r => !S.picks[k].some(x => x.role === r)); },
  // 이 챔피언이 이 팀 이 포지션에 주는 값 (숙련 45% · 메타 25% · 조합 보완 20% · 시그니처 10%)
  value(S, k, c, r) {
    const t = this.side(S, k), p = this.lineup(t)[$.G.ROLES.indexOf(r)], ms = this.mast(p, c), st = Style.of(c);
    const comp = Style.comp(S.picks[k].map(x => x.c)), why = [];
    let need = 0;
    if (comp.n >= 1 && !comp.front && st.front) { need += .5; why.push('앞라인 필요'); }
    if (comp.n >= 2 && comp.ap < .25 && st.ap >= .5) { need += .35; why.push('AP 딜 보완'); }
    if (comp.n >= 2 && comp.ap > .7 && st.ap <= .5) { need += .35; why.push('AD 딜 보완'); }
    if (comp.n >= 1 && comp.engage < .5 && st.engage >= .6) { need += .3; why.push('이니시 보완'); }
    // 실데이터: 상대가 이미 고른 같은 포지션 챔피언과의 매치업, 우리 팀 챔피언과의 시너지
    let mu = 0, sy = 0;
    if (typeof $.Stats !== 'undefined') {
      const opp = S.picks[k === 'B' ? 'R' : 'B'].find(x => x.role === r);
      if (opp) { const m = $.Stats.matchup(r, c, opp.c); mu = m.wr - .5; if (m.g >= 3 && Math.abs(mu) >= .04) why.push(`${$.Champions.byId[opp.c].name} 상대 ${Math.round(m.wr * 100)}% (${m.g}판)`); }
      S.picks[k].forEach(x => { const q = $.Stats.synergy(r, c, x.role, x.c); if (q) { sy += q.wr - .5; if (q.g >= 4 && q.wr >= .55) why.push(`${$.Sim.josa($.Champions.byId[x.c].name, '과', '와')} 시너지 ${Math.round(q.wr * 100)}%`); } });
    }
    const v = .4 * ms.m / 20 + .22 * this.meta(c) + .18 * Math.min(1, need) + (ms.sig ? .1 : 0) + mu * .6 + sy * .4;
    if (ms.sig) why.unshift(`${p.name} 시그니처`); else if (ms.m >= 12) why.unshift(`${p.name} 숙련 ${ms.m}`);
    if (this.meta(c) >= .8) why.push('S티어 메타');
    return { v, why, p, m: ms.m, sig: ms.sig };
  },
  // ---------- 프로 밴픽 학습 모델 (data/draft-model.json, tools/draft-learn.py) ----------
  // 2023~2026 4대 리그·국제대회 밴픽을 "그 순간의 판단 기준"으로 학습한 페이즈별 가중치. 챔피언 이름은 학습에 쓰지 않아 메타가 바뀌어도 같은 논리로 고른다.
  M: null,
  PHASE_OF: i => i < 6 ? 'ban1' : i === 6 ? 'first' : i < 12 ? 'pick1' : i < 16 ? 'ban2' : i < 19 ? 'pick2' : 'last',
  share(c) { const r = this.M && this.M.roles[$.Stats.name(c)]; if (r) return r; const ps = ($.Champions.byId[c] || {}).positions || []; return Object.fromEntries(ps.map(p => [p, 1 / ps.length])); },
  fitsR(c, r) { return (this.share(c)[r] || 0) >= .15; },
  // 선수 숙련: 최근 40게임 중 그 챔피언을 쓴 횟수 근사 (학습 때 팀 기록과 같은 단위)
  comf(t, c, roles) {
    const line = this.lineup(t); let v = 0, who = null;
    roles.forEach(r => {
      if (!this.fitsR(c, r)) return;
      const p = line[$.G.ROLES.indexOf(r)]; if (!p) return;
      const pool = $.Mastery.pool(p.id), e = pool.find(x => x.c === c); if (!e) return;
      const tot = pool.reduce((a, x) => a + (x.g26 || 0), 0), n = (e.g26 || 0) * 40 / Math.max(40, tot) + Math.min(.6, (e.g || 0) / 60);
      const q = Math.log1p(n); if (q > v) { v = q; who = p; }
    });
    return { v, who };
  },
  feats(S, k, c) {
    const o = k === 'B' ? 'R' : 'B', openK = this.openRoles(S, k), openO = this.openRoles(S, o), nm = $.Stats.name(c), M = this.M;
    const sh = this.share(c), flex = Object.values(sh).filter(v => v >= .1).length / 3;
    const fit = openK.some(r => this.fitsR(c, r)) ? 1 : 0, fitO = openO.some(r => this.fitsR(c, r)) ? 1 : 0;
    const ck = this.comf(this.side(S, k), c, openK), co = this.comf(this.side(S, o), c, openO);
    let syn = 0, synW = null; S.picks[k].forEach(x => { const v = M.pairs[[nm, $.Stats.name(x.c)].sort().join('|')] || 0; if (v > syn) { syn = v; synW = x.c; } });
    let counter = 0, cW = null; S.picks[o].forEach(x => { if (openK.includes(x.role) && this.fitsR(c, x.role)) { const m = $.Stats.matchup(x.role, c, x.c), v = m.wr - .5; if (v > counter) { counter = v; cW = { c: x.c, m }; } } });
    let threat = 0, tW = null; S.picks[k].forEach(x => { if (this.fitsR(c, x.role)) { const m = $.Stats.matchup(x.role, c, x.c), v = m.wr - .5; if (v > threat) { threat = v; tW = { c: x.c, m }; } } });
    return { x: [typeof $.Meta2 !== 'undefined' && $.App.state.meta2 ? $.Meta2.seenFor(S, k, c) : $.Coach.has(this.side(S, k), 'insight') ? this.metaNow(c) : this.metaNow(c) * .6 + this.blend(nm) * .4, ck.v,   /* 통찰력이 없으면 패치 메타를 늦게 따라간다 */ co.v, flex, fit, fitO, syn, counter, threat, $.Stats.wr(c) - .5], ck, co, synW, cW, tW };
  },
  // 게임 안 메타: 시즌 전체 픽밴 비율을 기준으로, 2주마다 바뀌는 "패치"가 챔피언마다 위아래로 흔든다 (같은 메타가 시즌 내내 고정되지 않게)
  // 시즌 메타 = 2026 프로 밴픽률 70% + 상위권 솔랭 밴픽률 30% (솔랭 자료 data/soloq-meta.json 이 없으면 프로만)
  blend(nm) {
    const pro = this.M ? (this.M.meta_season || this.M.meta)[nm] || 0 : 0, sq = $.Stats.soloq && $.Stats.soloq.champs;
    return sq ? pro * .7 + ((sq[nm] || {}).presence || 0) * .3 : pro;
  },
  metaNow(c) {
    const nm = $.Stats.name(c), base = this.blend(nm);
    const patch = Math.floor($.Fmt.daysBetween(`${Clock.year()}-01-01`, Clock.today()) / 14);
    const r1 = $.G.rand(nm + ':patch:' + Clock.year() + ':' + patch, 'mt'), r2 = $.G.rand(nm + ':patch:' + Clock.year() + ':' + (patch - 1), 'mt');
    // 패치: 패치 AI가 있으면 그 조정값이 주된 흐름, 무작위 흔들림은 작게
    const pa = typeof $.Patch !== 'undefined' && $.Patch.st().list.length, adj = pa ? $.Patch.adj(c) : 0;
    const shift = Math.exp(adj * .3 + ((r1 - .5) * .9 + (r2 - .5) * .45) * (pa ? .4 : 1));
    return Math.min(.9, base * shift + (base < .02 && r1 > .97 ? .12 : 0));   // 가끔 안 쓰이던 챔피언이 떠오른다
  },
  // 픽 순서별 포지션 비율 (프로 피어리스 시기): 탑·서폿을 늦게 고르는 경향 등
  slotRole(S, c, k) { const sr = this.M.slot_role && this.M.slot_role[S.step]; if (!sr) return 0; const open = this.openRoles(S, k).filter(r => this.fitsR(c, r)); return open.length ? Math.log(Math.max(...open.map(r => sr[r] || .02)) * 5) : 0; },
  bestRole(S, k, c) {
    const open = this.openRoles(S, k), sh = this.share(c), line = this.lineup(this.side(S, k));
    return open.filter(r => this.fitsR(c, r)).sort((a, b) => ((sh[b] || 0) + this.mast(line[$.G.ROLES.indexOf(b)], c).m / 20) - ((sh[a] || 0) + this.mast(line[$.G.ROLES.indexOf(a)], c).m / 20))[0] || open[0];
  },
  // 추천 이유: 점수에 가장 크게 기여한 기준 두 개
  reasons(x, W, kind) {
    const f = x.f, nm = c => $.Champions.byId[c] ? $.Champions.byId[c].name : c, ban = kind === 'ban';
    const text = [
      () => `메타 우선 (픽밴 ${Math.round(f.x[0] * 100)}%)`,
      () => f.ck.who ? `${f.ck.who.name} 숙련` : '우리 팀 숙련',
      () => f.co.who ? (ban ? `상대 ${f.co.who.name} 숙련 견제` : `상대 ${f.co.who.name} 챔프 선점`) : '상대 숙련 견제',
      () => '플렉스 (포지션 숨기기)', null,
      () => ban ? '상대 남은 포지션' : null,
      () => f.synW ? `${$.Sim.josa(nm(f.synW), '과', '와')} 조합` : null,
      () => f.cW ? `${nm(f.cW.c)} 상대 ${Math.round(f.cW.m.wr * 100)}%${f.cW.m.g ? ` (${f.cW.m.g}판)` : ''}` : null,
      () => f.tW ? (ban ? `우리 ${nm(f.tW.c)} 카운터 차단` : null) : null,
      () => '최근 승률 높음',
    ];
    const why = W.map((w, j) => ({ j, v: w * f.x[j] })).filter(e => e.v > .05 && text[e.j]).sort((a, b) => b.v - a.v).map(e => text[e.j]()).filter(Boolean);
    return why.slice(0, 2).length ? why.slice(0, 2) : [ban ? '상대 조합 견제' : '무난한 선택'];
  },
  // 코치 추천 (n개). 페이즈별 학습 가중치로 점수를 매긴다. 역량이 낮을수록 잡음이 크고, 상대 분석(상대 숙련·카운터·우리 카운터 견제) 비중이 줄어든다
  suggest(S, k, n = 3) {
    if (!this.M) return this.suggestOld(S, k, n);
    const i = S.step, kind = this.ORDER[i][1], w = ((this.M.by_mode || {}).fearless || this.M.phases)[this.PHASE_OF(i)] || this.M.phases[this.PHASE_OF(i)],   // 게임은 피어리스 규칙이라 피어리스 시기 가중치
      taken = this.taken(S), r20 = this.coachR(S, k) / 20, joker = $.Coach.has(this.side(S, k), 'joker');
    const insight = .5 + .5 * r20, W = w.map((v, j) => [2, 7, 8].includes(j) ? v * insight : v);
    const out = [], L0 = this.lineup, lc = new Map();
    // 이 추천 안에서는 라인업이 바뀌지 않는다: 팀마다 한 번만 짠다 (챔피언마다 두 번씩 다시 짜던 것 — 같은 결과)
    this.lineup = function (t, raw) { if (raw !== undefined) return L0.call(this, t, raw); if (!lc.has(t)) lc.set(t, L0.call(this, t)); return lc.get(t); };
    try { $.Champions.list.forEach(ch => {
      const c = ch.id; if (taken.has(c)) return;
      const f = this.feats(S, k, c); if (kind === 'pick' && !f.x[4]) return;
      out.push({ c, f, s: W.reduce((a, v, j) => a + v * f.x[j], 0) + (kind === 'pick' ? this.slotRole(S, c, k) : 0) + (kind === 'ban' ? this.planBan(S, k, c) : 0) + ($.G.rand(`${S.id}:${i}:${k}:${c}`, 'cn') - .5) * Math.max(0, 1 - r20) * 1.6 + (joker && kind === 'pick' && f.x[0] < .08 ? f.x[1] * .5 : 0) });   // 조커픽: 메타 밖이어도 선수가 잘하는 챔피언
    }); } finally { this.lineup = L0; }
    out.sort((a, b) => b.s - a.s);
    return out.slice(0, n).map(x => ({ c: x.c, s: x.s, role: kind === 'pick' ? this.bestRole(S, k, x.c) : undefined, why: this.reasons(x, W, kind) }));
  },
  // (모델 파일이 없을 때 쓰는 예전 규칙)
  suggestOld(S, k, n = 3) {
    const step = this.ORDER[S.step], taken = this.taken(S), r20 = this.coachR(S, k) / 20;
    const noise = c => ($.G.rand(`${S.id}:${S.step}:${k}:${c}`, 'cn') - .5) * (1 - r20) * .5;
    const opp = k === 'B' ? 'R' : 'B', out = [];
    $.Champions.list.forEach(ch => {
      const c = ch.id; if (taken.has(c)) return;
      if (step[1] === 'pick') {
        this.openRoles(S, k).filter(r => this.fits(c, r)).forEach(r => { const x = this.value(S, k, c, r); out.push({ c, role: r, s: x.v + noise(c), why: x.why }); });
      } else {
        let best = null;
        this.openRoles(S, opp).filter(r => this.fits(c, r)).forEach(r => { const x = this.value(S, opp, c, r); if (!best || x.v > best.v) best = { ...x, r }; });
        if (!best) return;
        const why = best.sig ? [`상대 ${best.p.name} 시그니처`] : best.m >= 12 ? [`상대 ${best.p.name} 숙련 ${best.m}`] : [];
        if (this.meta(c) >= .8) why.push('S티어 메타');
        out.push({ c, s: best.v * (.6 + .4 * r20) + this.meta(c) * .15 + noise(c), why: why.length ? why : ['상대 조합 견제'] });
      }
    });
    out.sort((a, b) => b.s - a.s);
    const seen = new Set(); return out.filter(x => !seen.has(x.c) && seen.add(x.c)).slice(0, n);
  },

  // ---------- 진행 ----------
  start(o) {
    const my = $.Roster.team(), opp = this.team(o.opp);
    const prev = this.st(), series = o.continueSeries && prev && prev.series ? prev.series : { key: o.key || (o.scrim ? 'scrim:' + o.scrim : 'practice:' + Clock.today() + ':' + opp.id), bo: o.bo || 1, games: [], ...(o.fixed ? { fixed: o.fixed } : {}) };
    const us = o.side || 'B', scrim = o.scrim || (o.continueSeries && prev && prev.scrim) || null;
    $.App.state.draft = this.make({ series, teams: us === 'B' ? { B: my.id, R: opp.id } : { B: opp.id, R: my.id }, us, mode: o.mode, official: !!o.key });
    if (scrim) $.App.state.draft.scrim = scrim;
    this.sel = null; this.selRole = null; this.left = this.TIME;
    if (typeof $.Music !== 'undefined') $.Music.decider($.App.state.draft);   // Bo5 5세트: 입장 음악
  },
  // 드래프트 상태 만들기 (us: 우리 진영, 없으면 AI 대 AI)
  make({ series, teams, us = null, mode = 'delegate', official = false }) {
    return {
      id: `${series.key}:${series.games.length + 1}:${Date.now().toString(36)}`, series, game: series.games.length + 1, mode, mode0: mode, us,   // mode0: 세트를 시작할 때 고른 방식 (중간에 코치에게 맡겨도 다음 세트는 원래대로)
      teams, bans: { B: [], R: [] }, picks: { B: [], R: [] }, step: 0, done: false, phase: 'draft',
      fearless: series.games.flatMap(g => [...g.picks.B, ...g.picks.R].map(x => x.c)), official,
    };
  },
  // 우리가 공식전에 쓴 팀 전술 (감독 프로필의 즐겨 쓰는 전술)
  useTac(S) { if (!S.official || !S.us) return; const t = (S.tactics[S.us] || {}).team; if (t) { const u = ($.App.state.tacUse ||= {}); u[t] = (u[t] || 0) + 1; } },
  // 양 팀 코치가 끝까지 고르고 전술까지 확정 (AI 경기 · 자동 진행)
  auto(S) { while (!S.done) this.aiAct(S); S.phase = 'ready'; S.series.games.push({ game: S.game, teams: S.teams, bans: S.bans, picks: S.picks, tactics: S.tactics }); return S; },
  act(S, c, role) {
    const [k, kind] = this.ORDER[S.step];
    if (kind === 'ban') S.bans[k].push(c);
    else {
      const r = role && this.openRoles(S, k).includes(role) ? role : this.openRoles(S, k).find(x => this.fits(c, x)) || this.openRoles(S, k)[0];
      const p = this.lineup(this.side(S, k))[$.G.ROLES.indexOf(r)];
      S.picks[k].push({ c, role: r, pid: p ? p.id : null });
      this.assign(S, k);
    }
    S.step++; this.sel = null; this.selRole = null; this.left = this.TIME;
    if (S.step >= this.ORDER.length) { S.done = true; S.phase = 'tactics'; this.initTactics(S); }
  },
  // 픽은 포지션 없이 고른다. 고를 때마다 지금까지 고른 챔피언을 가장 그럴듯한 포지션에 다시 배치한다
  //   (챔피언 포지션 비율 × 3 + 그 자리 선수 숙련 / 20 의 합이 가장 큰 배치). 상대 AI도 같은 식으로 우리 포지션을 짐작한다.
  //   최종 배치는 밴픽이 끝난 뒤 전술 화면에서 감독이 바꿀 수 있다 (픽창 스왑)
  assign(S, k) {
    const P = S.picks[k]; if (!P.length) return;
    const line = this.lineup(this.side(S, k)), R = $.G.ROLES;
    const sc = P.map(x => { const sh = this.M ? this.share(x.c) : Object.fromEntries((($.Champions.byId[x.c] || {}).positions || []).map(r => [r, 1])); return R.map((r, j) => (sh[r] || 0) * 3 + this.mast(line[j], x.c).m / 20); });
    let best = null, bs = -1;
    const go = (i, used, acc, v) => { if (i === P.length) { if (v > bs) { bs = v; best = acc.slice(); } return; } for (let j = 0; j < 5; j++) if (!(used & 1 << j)) { acc.push(j); go(i + 1, used | 1 << j, acc, v + sc[i][j]); acc.pop(); } };
    go(0, 0, [], 0);
    P.forEach((x, i) => { const p = line[best[i]]; x.role = R[best[i]]; x.pid = p ? p.id : null; });
  },
  // 이 챔피언이 갈 수 있는 (아직 비어 있는) 포지션 후보 — 코치 노트의 포지션 추측에 쓴다
  roleGuess(S, k, c) {
    const taken = S.picks[k].filter(x => x.c !== c).map(x => x.role), sh = this.share(c);
    return Object.entries(sh).filter(([r, v]) => v >= .15 && !taken.includes(r)).sort((a, b) => b[1] - a[1]).map(([r]) => r);
  },
  // AI(상대 코치, 위임 시 우리 코치): 1순위 추천을 고른다. 밴은 가끔 2순위
  aiAct(S) {
    const [k] = this.ORDER[S.step], list = this.suggest(S, k, this.M ? 12 : 3);
    let pick = list[0];
    if (this.M && list.length) {
      // 학습한 점수 = 프로가 고를 확률(로그). 그 확률대로 하나를 뽑아 실제처럼 매번 조금씩 다른 밴픽이 나온다. 코치 역량이 높을수록 1순위에 가깝게
      const T = 1.15 - this.coachR(S, k) / 20 * .25,   // 1.0 = 프로 선택 분포 그대로 (역량 13 코치 ≈ 1.0)
        mx = list[0].s, ws = list.map(x => Math.exp((x.s - mx) / T)), tot = ws.reduce((a, b) => a + b, 0);
      let r = $.G.rand(S.id + ':' + S.step, 'ai') * tot; for (let j = 0; j < list.length; j++) { r -= ws[j]; if (r <= 0) { pick = list[j]; break; } }
    } else if ($.G.rand(S.id + S.step, 'ai') < .2 && list[1]) pick = list[1];
    pick ||= { c: $.Champions.list.find(ch => !this.taken(S).has(ch.id)).id };
    this.act(S, pick.c, pick.role || (this.ORDER[S.step][1] === 'pick' && this.M ? this.bestRole(S, k, pick.c) : undefined));
  },
  ourTurn(S) { return !S.done && this.ORDER[S.step][0] === S.us && S.mode === 'direct'; },

  // ---------- 전술 ----------
  TEAM_TAC: {
    late: { n: '후반 도모', d: '라인을 지키며 성장, 3코어 이후 한타로 승부', f: c => c.late * 1.2 - c.early * .35 + .15 },
    early: { n: '초반 러시', d: '15분 안에 격차를 벌린다. 다이브·인베이드 적극', f: c => c.early * 1.25 },
    fight: { n: '교전 중시', d: '오브젝트마다 한타를 연다', f: c => (c.fight * .6 + c.engage * .5) * 1.15 },
    snow: { n: '스노우볼 중시', d: '작은 이득을 시야·오브젝트로 굴린다', f: c => (c.early * .55 + c.pick * .55) * 1.1 },
    bal: { n: '균형', d: '상황에 맞춰 유연하게', f: () => .5 },
  },
  ROLE_TAC: {
    TOP: [['press', '라인전 압박', s => s.early * .8 + s.ranged * .25 + s.poke * .2], ['hold', '버티기', s => s.late * .5 + s.front * .35 + s.peel * .15], ['skirm', '소규모 교전 참여', s => s.fight * .45 + s.engage * .4 + s.early * .2], ['split', '스플릿', s => s.split]],
    JGL: [['gank', '초반 갱킹', s => s.early * .6 + s.pick * .5], ['invade', '카정', s => s.early * .7 + s.split * .3], ['farm', '성장 우선', s => s.late * .9], ['obj', '오브젝트 중심', s => s.fight * .6 + s.engage * .4]],
    MID: [['press', '라인전 압박', s => s.poke * .5 + s.early * .5 + s.ranged * .1], ['roam', '로밍', s => s.pick * .85 + s.early * .2], ['farm', '성장 우선', s => s.late * .95], ['join', '교전 합류', s => s.fight * .9]],
    BOT: [['press', '라인전 압박', s => s.early * .85 + s.poke * .3], ['safe', '안정적 성장', s => s.late * .95], ['join', '교전 합류', s => s.fight * .8 + s.poke * .25]],
    SUP: [['roam', '로밍', s => s.pick * .6 + s.engage * .4], ['lane', '바텀 고정', s => s.early * .45 + s.poke * .35 + s.engage * .25], ['vision', '시야 장악', s => s.pick * .4 + s.peel * .35 + .15], ['protect', '원딜 보호', s => s.peel]],
  },
  pct: v => Math.max(5, Math.min(99, Math.round(v * 100))),
  // ---------- 팀 지시 (전술 = 경기 중 판단 기준. 승률 보정 숫자는 없다) ----------
  INS: {
    aggr: ['교전 성향', [['safe', '신중', '유리할 때만 싸운다. 체력이 조금만 빠져도 물러난다'], ['norm', '보통', '상황을 보고 싸운다'], ['aggr', '적극', '조금 불리해도 먼저 건다. 딜교환·다이브가 잦다']]],
    obj: ['오브젝트', [['drag', '드래곤 중심', '드래곤은 끝까지 다투고 유충·전령·바론은 상황 보고'], ['bal', '균형', '나오는 대로'], ['top', '유충·전령·바론', '탑 쪽 오브젝트를 먼저 챙기고 드래곤은 내주기도']]],
    setup: ['운영 구도', [['five', '5인 뭉치기', '중반부터 다섯이 같이 다닌다'], ['14', '1-4', '탑이 사이드를 맡고 넷이 뭉친다'], ['131', '1-3-1', '탑·원딜이 양쪽 사이드, 셋이 가운데']]],
    focus: ['공략 라인', [['top', '탑'], ['mid', '미드'], ['bot', '바텀'], ['none', '정하지 않음']]],
    target: ['한타 목표', [['carry', '딜러 노리기', '뒤쪽 딜러부터 노린다'], ['front', '앞라인부터', '가까운 적부터 차례로'], ['peel', '우리 딜러 보호', '우리 원딜·미드를 지키며 싸운다']]],
    vision: ['시야', [['deep', '깊게', '상대 정글까지 와드. 갱을 미리 보고 오브젝트 준비가 빠르다. 와드 박다 잡히기도'], ['norm', '보통', '강가 위주'], ['home', '우리 정글 위주', '카정을 잘 막지만 오브젝트 준비가 늦다']]],
  },
  // 팀 전술 이름은 지시 묶음(프리셋)
  PRESET: {
    late: { aggr: 'safe', obj: 'bal', setup: 'five', target: 'peel', vision: 'home' },
    early: { aggr: 'aggr', obj: 'top', setup: '14', target: 'carry', vision: 'deep' },
    fight: { aggr: 'aggr', obj: 'drag', setup: 'five', target: 'front', vision: 'norm' },
    snow: { aggr: 'norm', obj: 'drag', setup: '14', target: 'carry', vision: 'deep' },
    bal: { aggr: 'norm', obj: 'bal', setup: '14', target: 'front', vision: 'norm' },
  },
  insOf(T) { return { ...this.PRESET.bal, focus: 'none', ...(T && T.team && this.PRESET[T.team] || {}), ...(T && T.ins || {}) }; },
  // 코치 의견: 조합과 지시가 어긋나는 곳을 말로 (숫자 없이)
  advice(S, k) {
    const T = S.tactics[k], I = this.insOf(T), c = Style.comp(S.picks[k].map(x => x.c)), top = S.picks[k].find(x => x.role === 'TOP'), ts = top ? Style.of(top.c) : null, out = [];
    if (I.aggr === 'aggr' && c.early < .42) out.push(['bad', '초반이 약한 조합인데 적극적으로 싸우면 손해 보는 교전이 많아집니다.']);
    if (I.aggr === 'safe' && c.early > .55) out.push(['bad', '초반이 강한 조합입니다. 신중하게 가면 강점을 못 살립니다.']);
    if (I.aggr === 'safe' && c.late > .55) out.push(['good', '후반을 보는 조합이라 신중한 운영이 잘 맞습니다.']);
    if (I.setup !== 'five' && ts && ts.split < .35) out.push(['bad', `${$.Sim.josa($.Champions.byId[top.c].name, '은', '는')} 사이드를 혼자 버티기 어려운 챔피언입니다.`]);
    if (I.setup !== 'five' && ts && ts.split > .6) out.push(['good', `${$.Champions.byId[top.c].name}의 스플릿이 위협적입니다.`]);
    if (I.setup === 'five' && c.fight > .58) out.push(['good', '한타 조합이라 뭉쳐 다니는 게 좋습니다.']);
    if (I.target === 'carry' && c.engage < .4 && c.pick < .45) out.push(['bad', '들어갈 수단이 부족해 상대 딜러까지 닿기 어렵습니다.']);
    if (I.target === 'peel' && c.peel < .35) out.push(['bad', '지켜 줄 챔피언이 부족합니다.']);
    if (I.target === 'front' && c.poke > .55) out.push(['good', '포킹으로 앞라인부터 깎아 들어가는 그림이 좋습니다.']);
    if (I.vision === 'deep' && c.pick > .55) out.push(['good', '끊어 먹는 조합이라 깊은 시야가 잘 맞습니다.']);
    if (!out.length) out.push(['mid', '무난한 운영입니다. 크게 어긋나는 곳은 없습니다.']);
    return out.slice(0, 3);
  },
  teamFits(S, k) { const c = Style.comp(S.picks[k].map(x => x.c)); return Object.fromEntries(Object.entries(this.TEAM_TAC).map(([id, x]) => [id, this.pct(x.f(c))])); },
  roleFits(S, k, r) { const x = S.picks[k].find(y => y.role === r); const s = x ? Style.of(x.c) : null; return Object.fromEntries(this.ROLE_TAC[r].map(([id, , f]) => [id, s ? this.pct(f(s)) : 50])); },
  // 라커룸에서 정한 밴 방향: 그 포지션 상대 선수가 다룰 줄 아는 챔피언에 가산 (상대 팀은 우리 에이스 쪽을 노린다)
  plan(S, k) { const sr = S.series; return S.us ? (k === S.us ? sr.plan : sr.oppPlan) : null; },
  planBan(S, k, c) {
    const pl = this.plan(S, k); if (!pl || !pl.banRole) return 0;
    const r = pl.banRole, sh = this.share(c)[r] || 0; if (sh < .25) return 0;
    const o = this.lineup(this.side(S, k === 'B' ? 'R' : 'B'))[$.G.ROLES.indexOf(r)], known = o && $.Mastery.pool(o.id).some(e => e.c === c);
    return .6 + (known ? .9 : 0);
  },
  // 코치가 고르는 전술: 적합도 1위 (역량이 낮으면 가끔 2위). 라커룸에서 정한 공략 라인이 있으면 정글은 갱킹, 그 라인은 압박
  coachTac(S, k) {
    const t = this.coachTac0(S, k), pl = this.plan(S, k), c = Style.comp(S.picks[k].map(x => x.c)), top = S.picks[k].find(x => x.role === 'TOP'), ts = top ? Style.of(top.c) : null;
    const r20 = this.coachR(S, k) / 20, sharp = $.G.rand(S.id + k, 'ins') < .4 + r20 * .6;     // 역량이 낮으면 세부 지시를 덜 맞춘다
    const I = { ...this.PRESET[t.team], focus: 'none' };
    if (sharp) {
      if (ts) I.setup = ts.split > .55 ? (c.fight < .5 ? '131' : '14') : c.fight > .58 ? 'five' : I.setup;
      I.target = c.engage > .55 || c.pick > .55 ? 'carry' : c.peel > .5 ? 'peel' : I.target;
      I.aggr = c.early > .55 ? 'aggr' : c.late > .55 && c.early < .45 ? 'safe' : I.aggr;
      // 공략 라인: 매치업이 가장 유리한 라인
      const mu = ['TOP', 'MID', 'BOT'].map(r => { const a = S.picks[k].find(x => x.role === r), b = S.picks[k === 'B' ? 'R' : 'B'].find(x => x.role === r); return [r, a && b ? $.Stats.matchup(r, a.c, b.c).wr : .5]; }).sort((x, y) => y[1] - x[1])[0];
      if (mu[1] > .54) I.focus = { TOP: 'top', MID: 'mid', BOT: 'bot' }[mu[0]];
    }
    if (pl && pl.focus) { I.focus = pl.focus; const r = { top: 'TOP', mid: 'MID', bot: 'BOT' }[pl.focus]; t.roles.JGL = 'gank'; if (r && this.ROLE_TAC[r].some(x => x[0] === 'press')) t.roles[r] = 'press'; }
    t.ins = I;
    return t;
  },
  coachTac0(S, k) {
    const r20 = this.coachR(S, k) / 20, best = (fits, key) => { const l = Object.entries(fits).sort((a, b) => b[1] - a[1]); return ($.G.rand(S.id + key + k, 'tac') < (1 - r20) * .6 && l[1] ? l[1] : l[0])[0]; };  // 역량 13이면 약 20% 확률로 2순위
    return { team: best(this.teamFits(S, k), 'team'), roles: Object.fromEntries($.G.ROLES.map(r => [r, best(this.roleFits(S, k, r), r)])) };
  },
  initTactics(S) {
    if (!S.us) { S.tactics = { B: this.coachTac(S, 'B'), R: this.coachTac(S, 'R') }; S.rec = S.tactics.B; return; }
    const opp = S.us === 'B' ? 'R' : 'B';
    S.rec = this.coachTac(S, S.us);
    S.tactics = { [opp]: this.coachTac(S, opp), [S.us]: JSON.parse(JSON.stringify(S.rec)) };   // 코치 안에서 시작해 감독이 고친다
  },
  fitTotal(S, k) {
    const T = S.tactics[k]; if (!T || !T.team) return null;
    const tf = this.teamFits(S, k)[T.team], rf = $.G.ROLES.map(r => T.roles[r] ? this.roleFits(S, k, r)[T.roles[r]] : null).filter(v => v != null);
    return Math.round(tf * .5 + (rf.reduce((a, v) => a + v, 0) / (rf.length || 1)) * .5);
  },
  confirm(S) {
    const T = S.tactics[S.us];
    if ($.G.ROLES.some(r => !T.roles[r])) { $.UI.toast('다섯 포지션 전술을 모두 골라 주세요'); return false; }
    T.ins = this.insOf(T);
    S.phase = 'ready';
    S.series.games.push({ game: S.game, teams: S.teams, bans: S.bans, picks: S.picks, tactics: S.tactics });
    ($.App.state.plans ||= {})[S.series.key] = { series: S.series, date: Clock.today() };
    return true;
  },

  // 경기날: 이 경기의 밴픽이 진행 중이면 이어서, 아니면 준비 화면으로
  // 주전이 비어 있는 포지션 (공식전은 5포지션이 다 차야 치른다)
  missing(t = $.Roster.team()) { return $.G.ROLES.filter((r, i) => !this.lineup(t)[i]); },
  matchDay() {
    const m = $.Season.today(); if (!m) return;
    let miss = this.missing();
    // 주전이 비었으면 그 포지션 2군 선수 중 가장 나은 선수를 1군으로 올린다 (못 채워서 진행이 막히지 않게). 국제대회 등록 명단 기간에는 명단을 바꿀 수 없으니 그대로
    const my = $.Roster.team(), up = [];
    if (miss.length && !(typeof $.Register !== 'undefined' && $.Register.forTeam(my))) {
      miss.forEach(r => { const p = (my.cl || []).filter(x => x.role === r).sort((a, b) => (b.ca || b.ovr || 0) - (a.ca || a.ovr || 0))[0]; if (p && $.Squad.move(p.id, 'first')) up.push(p); });
      if (up.length) {
        Inbox.push({ from: { name: '코칭스태프', role: 'coach' }, subject: `${up.map(p => p.name).join(' · ')} 1군 콜업 (공석)`, priority: 'todo', link: 'roster-first-team', body: `오늘 경기에 나갈 ${up.map(p => $.G.ROLE_KO[p.role]).join('·')} 주전이 없어 2군에서 ${up.map(p => p.name).join(' · ')} 선수를 1군으로 올렸습니다. 로스터에서 바꿀 수 있습니다.` });
        miss = this.missing();
      }
    }
    if (miss.length) {
      const txt = miss.map(r => $.G.ROLE_KO[r]).join('·');
      $.UI.toast(`${txt} 주전이 없어 경기에 나갈 수 없습니다. 1군 로스터를 채워 주세요.`, 5000);
      if (Engine.once('miss:' + m.id + ':' + miss.join())) Inbox.push({ from: { name: '코칭스태프', role: 'coach' }, subject: `오늘 경기 출전 불가 — ${txt} 공석`, priority: 'urgent', link: 'roster-first-team', body: `오늘 경기에 나갈 ${txt} 선수가 1군에 없습니다.

2군에서 올리거나 FA를 영입해 5포지션을 채워야 경기를 치를 수 있습니다.` });
      $.Router.go('roster-first-team'); return;
    }
    const S = this.st(); if (S && S.series && S.series.key !== m.id) $.App.state.draft = null;
    // 준비 화면 없이 바로 밴픽으로 (1세트는 일정의 앞 팀이 블루)
    if (!this.st()) { const my = $.Roster.team(); this.start({ opp: m.t1 === my.id ? m.t2 : m.t1, side: m.t1 === my.id ? 'B' : 'R', mode: 'direct', bo: m.bo, key: m.id }); }
    $.Router.go('match-draft');
  },

  // ---------- 화면 ----------
  async render(el) {
    el.innerHTML = '<div class="placeholder-view"><p>밴픽 준비 중…</p></div>';
    await Promise.all([$.Portal.ready, $.Mastery.load(), $.Champions.load(), $.Results.load(), $.Stats.load()]);
    this.el = el; clearInterval(this._tick); clearTimeout(this._ai);
    const S = this.st();
    // 오늘 경기가 있으면 준비 화면 대신 그 경기 밴픽으로 (경기로 버튼과 같은 흐름)
    if (!S && $.Season.today() && !this.missing().length) return this.matchDay();
    if (!S) return $.Router.go('portal-overview');   // 진행 중인 밴픽이 없으면 (예전 '밴픽 준비' 화면은 없앴다)
    // 세트가 끝나고 라커룸 회의가 남아 있으면 그쪽으로
    if ($.App.state.locker && $.App.state.locker.key === S.series.key) return $.Router.go('match-locker');
    if (S.phase === 'draft') return this.board(el, S);
    return this.tacticsView(el, S);
  },

  setup(el, preset = {}) {
    const my = $.Roster.team(), nm = $.Schedule.forTeam(my.id).find(m => m.t.slice(0, 10) >= Clock.today() && !$.Season.st()[m.id]), nOpp = nm && $.Schedule.opponent(nm, my.id);
    const opp = this.team(preset.opp) || nOpp || $.App.db.teams.find(t => t.league === my.league && t.id !== my.id);
    const co = this.coach(my), oc = this.coach(opp);
    const teams = $.App.db.teams.filter(t => t.id !== my.id).sort((a, b) => (a.league !== my.league) - (b.league !== my.league) || a.league.localeCompare(b.league) || a.name.localeCompare(b.name));
    el.innerHTML = `
      <div class="cr-page">
        ${$.Career.head(nm && nOpp && nOpp.id === opp.id && nm.t.slice(0, 10) === Clock.today() ? '경기날 — 밴픽 준비' : '밴픽 준비', '실제 대회와 같은 순서로 밴픽을 진행합니다 (밴 3·3 → 픽 1·2·2·1 → 밴 2·2 → 픽 1·2·1). 같은 시리즈에서 이미 나온 챔피언은 다시 쓸 수 없습니다(피어리스). 전술을 확정하면 바로 경기가 시작됩니다.')}
        <div class="dr-setup">
          <div class="card dr-vs">
            <div class="dr-vs-side">${$.G.team(my, 'lg')}<b>${$.UI.esc(my.name)}</b><small>코치 ${$.UI.esc(co.name)} · 밴픽 ${co.r}/20</small></div>
            <div class="dr-vs-mid"><b>VS</b>${nOpp && nOpp.id === opp.id ? `<small>${$.UI.esc($.Schedule.eventOf(nm).label)} · ${$.Fmt.dateTime(nm.t)} · Bo${nm.bo}${nm.t.slice(0, 10) === Clock.today() ? ' · <em class="dr-today">오늘 경기</em>' : ''}</small>` : '<small>연습 밴픽</small>'}<button class="btn-primary dr-go">밴픽 시작</button>${nm && nOpp && nOpp.id === opp.id && nm.t.slice(0, 10) === Clock.today() ? '<button class="btn-ghost dr-skip">코치에게 맡기고 결과만 보기</button>' : ''}</div>
            <div class="dr-vs-side">${$.G.team(opp, 'lg')}<b>${$.UI.esc(opp.name)}</b><small>코치 ${$.UI.esc(oc.name)} · 밴픽 ${oc.r}/20</small></div>
          </div>
          <div class="card dr-form">
            <label><span>상대</span><select class="ch-sort dr-opp">${teams.map(t => `<option value="${t.id}" ${t.id === opp.id ? 'selected' : ''}>${t.league} · ${$.UI.esc(t.name)}${nOpp && t.id === nOpp.id ? ' (다음 경기)' : ''}</option>`).join('')}</select></label>
            <label><span>진영</span><div class="seg dr-side"><button class="on" data-v="B">블루 진영</button><button data-v="R">레드 진영</button></div></label>
            <label><span>방식</span><div class="seg dr-mode"><button class="on" data-v="direct">직접하기</button><button data-v="delegate">위임하기</button></div></label>
            <p class="dr-mode-desc">직접하기: 감독이 고르고, 코치 추천 3개가 옆에 뜹니다. 코치 밴픽 역량이 높을수록 추천이 정확합니다.</p>
            <label><span>시리즈</span><div class="seg dr-bo"><button class="${nm && nOpp && nOpp.id === opp.id && nm.bo === 1 ? 'on' : ''}" data-v="1">단판</button><button class="${!nm || !nOpp || nOpp.id !== opp.id || nm.bo === 3 ? 'on' : ''}" data-v="3">Bo3</button><button class="${nm && nOpp && nOpp.id === opp.id && nm.bo === 5 ? 'on' : ''}" data-v="5">Bo5</button></div></label>
          </div>
          <div class="card dr-coach-card">
            <div class="card-head"><h3>코치 밴픽 역량</h3></div>
            ${[[my, co], [opp, oc]].map(([t, c]) => `<div class="dr-co-row">${c.p ? $.G.face(c.p, 'pl-ph') : '<div class="pl-ph pl-ph-empty">?</div>'}<div><b>${$.UI.esc(c.name)}</b><small>${$.UI.esc(t.short)} 밴픽 담당 코치</small></div><div class="dr-co-bar"><i style="width:${c.r / 20 * 100}%"></i></div><b class="num">${c.r}</b><span class="cr-dim">${this.grade(c.r)}</span></div>`).join('')}
            <p class="cr-dim dr-note">밴픽 역량은 코치 추천의 정확도, 상대 분석(밴) 비중, 전술 추천에 영향을 줍니다. 위임하면 이 코치가 우리 차례를 대신 고릅니다.</p>
          </div>
        </div>
      </div>`;
    const pick = (cls, cb) => $.$(cls, el).onclick = e => { const b = e.target.closest('button'); if (!b) return; $.$$(cls + ' button', el).forEach(x => x.classList.toggle('on', x === b)); cb && cb(b.dataset.v); };
    pick('.dr-side'); pick('.dr-bo');
    pick('.dr-mode', v => { $.$('.dr-mode-desc', el).textContent = v === 'direct' ? '직접하기: 감독이 고르고, 코치 추천 3개가 옆에 뜹니다. 코치 밴픽 역량이 높을수록 추천이 정확합니다.' : `위임하기: 코치 ${co.name}(밴픽 ${co.r}/20)이(가) 우리 차례를 대신 고르고 전술도 추천대로 채워 둡니다. 감독은 지켜보다가 전술만 고칠 수 있습니다.`; });
    $.$('.dr-opp', el).onchange = e => this.setup(el, { opp: e.target.value });
    const sk = $.$('.dr-skip', el);
    if (nm && nm.t.slice(0, 10) === Clock.today() && this.missing().length) { $.$('.dr-go', el).disabled = true; if (sk) sk.disabled = true; $.UI.toast(`${this.missing().map(r => $.G.ROLE_KO[r]).join('·')} 주전이 없어 공식전을 치를 수 없습니다.`, 4000); }
    if (sk) sk.onclick = () => {
      sk.disabled = true;
      $.Season.delegateAsync(nm).then(s => { const sc = $.Season.seriesScore(s), o = $.Schedule.opponent(nm, my.id);
      $.UI.toast(`${my.short} ${sc[my.id] || 0} : ${sc[o.id] || 0} ${o.short} — 코치가 치른 결과입니다`, 4000);
      $.Router.go('match-history'); });
    };
    $.$('.dr-go', el).onclick = () => {
      const v = c => $.$(c + ' .on', el).dataset.v, oppId = $.$('.dr-opp', el).value;
      const official = nOpp && nOpp.id === oppId && nm.t.slice(0, 10) === Clock.today();   // 다른 날 경기는 연습 밴픽으로
      this.start({ opp: oppId, side: v('.dr-side'), mode: v('.dr-mode'), bo: +v('.dr-bo'), key: official ? nm.id : null });
      this.render(el);
    };
  },

  slot(S, k, i) {
    const t = this.side(S, k), x = S.picks[k][i], p = x ? $.Player.find(x.pid)?.p : this.lineup(t)[i];
    const cur = !S.done && this.ORDER[S.step][0] === k && this.ORDER[S.step][1] === 'pick' && S.picks[k].length === i;
    const hover = cur && this.sel && k === S.us ? this.sel : null, c = x ? x.c : hover, ch = c && $.Champions.byId[c];
    const role = x ? x.role : cur && k === S.us && this.sel ? (this.selRole || this.openRoles(S, k).find(r => this.fits(this.sel, r))) : null;
    const pp = role ? this.lineup(t)[$.G.ROLES.indexOf(role)] : null;
    return `<div class="dr-slot ${k === 'B' ? 'blue' : 'red'} ${cur ? 'cur' : ''} ${x ? 'locked' : ''} ${hover ? 'hover' : ''}" ${ch ? `style="--sp:url('${new URL(ch.splash, location.href).href}')"` : ''}>
      <div class="dr-slot-in">
        ${ch ? `<b class="dr-ch">${$.UI.esc(ch.name)}</b>` : `<b class="dr-ch dim">${cur ? '선택 중…' : ''}</b>`}
        ${pp || (x && p) ? `<span class="dr-pl">${$.G.pos((x ? x.role : role))}${$.UI.esc((pp || p).name)}${(() => { const m = this.mast(pp || p, c); return c && m.m ? `<i class="dr-m ${m.sig ? 'sig' : ''}">${m.sig ? 'SIG' : m.m}</i>` : ''; })()}</span>` : ''}
      </div></div>`;
  },
  banRow(S, k) {
    const cur = !S.done && this.ORDER[S.step][0] === k && this.ORDER[S.step][1] === 'ban';
    return `<div class="dr-bans ${k === 'B' ? 'blue' : 'red'}">${Array.from({ length: 5 }, (_, i) => { const c = S.bans[k][i], hv = cur && i === S.bans[k].length && k === S.us && this.sel; const id = c || (hv ? this.sel : null); return `<div class="dr-ban ${cur && i === S.bans[k].length ? 'cur' : ''} ${i === 2 ? 'gap' : ''}">${id ? $.SoloQ.ic(id) : ''}</div>`; }).join('')}</div>`;
  },

  board(el, S) {
    const B = this.side(S, 'B'), R = this.side(S, 'R'), step = this.ORDER[S.step], mine = this.ourTurn(S);
    const keep = (el.querySelector('.dr-grid') || {}).scrollTop || 0;
    const taken = this.taken(S), ourT = this.side(S, S.us), ourLine = this.lineup(ourT);
    const actK = step[0], actT = this.side(S, actK);
    el.innerHTML = `
      <div class="dr-board">
        <div class="dr-top">
          <div class="dr-team blue ${actK === 'B' ? 'act' : ''}">${$.G.team(B, 'lg')}<div><b>${$.UI.esc(B.name)}</b><small>블루 진영${S.us === 'B' ? ' · 우리 팀' : ''}</small></div></div>
          <div class="dr-center">
            <small>${S.series.bo > 1 ? `${$.Season.tag(S.series, S.game)}${S.fearless.length ? ` · 피어리스 ${S.fearless.length}개 사용 불가` : ''}` : '단판'}</small>
            <b>${this.PHASE(S.step)}</b>
            <span class="dr-turn ${actK === 'B' ? 'blue' : 'red'}">${$.UI.esc(actT.short)} ${step[1] === 'ban' ? '밴' : '픽'}${S.mode === 'delegate' && actK === S.us ? ' (코치 위임)' : ''}</span>
            <em class="dr-timer ${mine && this.timerOn ? '' : 'off'}">${mine && this.timerOn ? this.left : ''}</em>
          </div>
          <div class="dr-team red ${actK === 'R' ? 'act' : ''}"><div><b>${$.UI.esc(R.name)}</b><small>레드 진영${S.us === 'R' ? ' · 우리 팀' : ''}</small></div>${$.G.team(R, 'lg')}</div>
        </div>
        <div class="dr-banbar">${this.banRow(S, 'B')}<div class="dr-steps">${this.ORDER.map(([k, kind], i) => `<i class="${k === 'B' ? 'b' : 'r'} ${kind} ${i < S.step ? 'done' : i === S.step ? 'now' : ''}"></i>`).join('')}</div>${this.banRow(S, 'R')}</div>
        <div class="dr-main">
          <div class="dr-col">${[0, 1, 2, 3, 4].map(i => this.slot(S, 'B', i)).join('')}</div>
          <div class="dr-pool">
            <div class="dr-filter">
              <div class="seg dr-rf">${['ALL', ...$.G.ROLES].map(r => `<button class="${this.roleF === r ? 'on' : ''}" data-r="${r}">${r === 'ALL' ? '전체' : $.G.pos(r)}</button>`).join('')}</div>
              <input class="ch-search dr-q" type="search" placeholder="챔피언 검색" value="${$.UI.esc(this.q)}">
            </div>
            <div class="dr-grid"></div>
            <div class="dr-act">
              <div class="dr-coach">
                <div class="dr-coach-h">${(() => { const c = this.coach(ourT); return `${c.p ? $.G.face(c.p, 'pl-ph') : ''}<div><b>코치 ${$.UI.esc(c.name)}의 추천</b><small>밴픽 역량 ${c.r}/20 · ${this.grade(c.r)}</small></div>`; })()}</div>
                <div class="dr-sugs">${actK === S.us ? this.suggest(S, S.us, 3).map((x, i) => `<button class="dr-sug" data-c="${x.c}" data-role="${x.role || ''}">${$.SoloQ.ic(x.c)}<div><b>${i + 1}. ${$.UI.esc($.Champions.byId[x.c].name)}${x.role ? ` ${$.G.pos(x.role)}` : ''}</b><small>${$.UI.esc(x.why.slice(0, 2).join(' · '))}</small></div></button>`).join('') : `<p class="cr-dim">상대 ${$.UI.esc(actT.short)} 차례입니다…</p>`}</div>
              </div>
              <div class="dr-lock">
                ${mine && step[1] === 'pick' && this.sel ? `<small class="dr-swaphint">챔피언만 고르세요. 누가 어떤 챔피언을 쓸지는 밴픽이 끝난 뒤 바꿀 수 있습니다 (픽창 스왑)</small>` : ''}
                <button class="btn-primary dr-lockin" ${mine && this.sel ? '' : 'disabled'}>${step[1] === 'ban' ? '밴 확정' : '선택 확정'}</button>
                <div class="dr-tools"><button class="btn-ghost dr-timer-t" title="누를 때마다 30초 → 60초 → 90초 → 끄기">타이머 ${this.timerOn ? this.TIME + '초' : '꺼짐'}</button>${S.mode === 'direct' ? '<button class="btn-ghost dr-deleg">코치에게 맡기기</button>' : S.us ? '<button class="btn-primary dr-take">직접 하기</button>' : ''}${S.official || S.scrim ? '<button class="btn-ghost dr-result">결과만 보기</button>' : '<button class="btn-ghost dr-quit">밴픽 그만두기</button>'}</div>
              </div>
            </div>
          </div>
          <div class="dr-col">${[0, 1, 2, 3, 4].map(i => this.slot(S, 'R', i)).join('')}</div>
        </div>
      </div>`;
    this.drawGrid(S, taken, ourLine);
    this.fit(el); $.$('.dr-grid', el).scrollTop = keep;
    $.$('.dr-rf', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; this.roleF = b.dataset.r; this.board(el, S); };
    $.$('.dr-q', el).oninput = e => { this.q = e.target.value; this.drawGrid(S, taken, ourLine); };
    $.$('.dr-grid', el).onclick = e => { const b = e.target.closest('[data-c]'); if (!b || !mine || b.classList.contains('off')) return; this.sel = b.dataset.c; this.selRole = null; this.reboard(el, S); };
    $.$('.dr-sugs', el).onclick = e => { const b = e.target.closest('[data-c]'); if (!b || !mine) return; this.sel = b.dataset.c; this.selRole = b.dataset.role || null; this.reboard(el, S); };
    const rb = $.$('.dr-role', el); if (rb) rb.onclick = e => { const b = e.target.closest('button'); if (!b) return; this.selRole = b.dataset.r; this.reboard(el, S); };
    $.$('.dr-lockin', el).onclick = () => { if (!mine || !this.sel) return; this.act(S, this.sel, this.selRole); this.next(el, S); };
    $.$('.dr-timer-t', el).onclick = () => { const cur = this.timerOn ? this.TIME : 0, nx = this.TIMES[(this.TIMES.indexOf(cur) + 1) % this.TIMES.length]; this.timerOn = nx > 0; if (nx) this.TIME = nx; try { localStorage.setItem('lm27.drtime', String(nx)); } catch (x) {} this.left = this.TIME; this.board(el, S); };
    const dg = $.$('.dr-deleg', el); if (dg) dg.onclick = () => { S.mode = 'delegate'; this.next(el, S); };
    const tk = $.$('.dr-take', el); if (tk) tk.onclick = () => { clearTimeout(this._ai); S.mode = 'direct'; S.mode0 = 'direct'; this.left = this.TIME; this.next(el, S); };   // 코치에게 맡겼다가 다시 직접
    const rs = $.$('.dr-result', el); if (rs) rs.onclick = () => {
      if (S.scrim) { if (!confirm('남은 판을 코치가 치르고 결과만 볼까요?')) return; clearInterval(this._tick); clearTimeout(this._ai); const sc = $.Scrim.find(S.scrim); $.Scrim.autoPlayAsync(sc, S.series).then(r => { $.Scrim.finish(S.scrim, r);  $.UI.toast(`스크림 ${sc.result}`, 3500); $.Router.go('training-scrims'); }); return; }
      const m = $.Schedule.all.find(x => x.id === S.series.key); if (!m || !confirm('남은 세트를 코치가 치르고 결과만 볼까요?')) return;
      clearInterval(this._tick); clearTimeout(this._ai);
      const my = $.Roster.team(); $.Season.delegateAsync(m).then(s2 => { const sc = $.Season.seriesScore(s2), o = $.Schedule.opponent(m, my.id);
      $.UI.toast(`${my.short} ${sc[my.id] || 0} : ${sc[o.id] || 0} ${o.short} — 코치가 치른 결과입니다`, 4000); $.Router.go('match-history'); });
    };
    const qt = $.$('.dr-quit', el); if (qt) qt.onclick = () => { if (!confirm('진행 중인 밴픽을 그만둘까요?')) return; clearInterval(this._tick); clearTimeout(this._ai); $.App.state.draft = null; this.render(el); };
    this.drive(el, S);
  },
  // 보드 높이를 화면에 맞춘다 (태블릿에서도 확정 버튼이 항상 보이게)
  fit(el) { const b = el.querySelector('.dr-board'); if (!b) return; const tc = document.querySelector('.tb-clock'), bar = tc && getComputedStyle(tc).position === 'fixed' ? tc.offsetHeight : 0;   // 휴대폰은 날짜 바가 아래에 붙는다
    b.style.height = Math.max(400, window.innerHeight - b.getBoundingClientRect().top - (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--footer-h')) || 34) - bar - 4) + 'px'; },
  // 챔피언을 고르는 동안에는 타이머·상대 차례 예약을 건드리지 않고 화면만 다시 그린다
  reboard(el, S) { const t = this._tick, a = this._ai, left = this.left; this._noDrive = true; this.board(el, S); this._noDrive = false; this._tick = t; this._ai = a; this.left = left; const tm = $.$('.dr-timer', el); if (tm && this.timerOn) tm.textContent = left; },
  drawGrid(S, taken, ourLine) {
    const q = this.q.trim().toLowerCase(), mine = this.ourTurn(S), pick = this.ORDER[S.step][1] === 'pick';
    const open = this.openRoles(S, S.us);
    const list = $.Champions.list.filter(c => (this.roleF === 'ALL' || (c.positions || []).includes(this.roleF)) && (!q || c.name.toLowerCase().includes(q) || c.nameEn.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    $.$('.dr-grid', this.el).innerHTML = list.map(c => {
      const off = taken.has(c.id), fl = (S.fearless || []).includes(c.id);
      // 우리 선수 숙련 표시: 픽 차례면 남은 포지션 선수 중 최고
      let best = null;
      if (pick && !off) open.filter(r => this.fits(c.id, r)).forEach(r => { const m = this.mast(ourLine[$.G.ROLES.indexOf(r)], c.id); if (!best || m.m > best.m) best = m; });
      return `<button class="dr-c ${off ? 'off' : ''} ${fl ? 'fl' : ''} ${this.sel === c.id ? 'sel' : ''} ${mine ? '' : 'wait'}" data-c="${c.id}" title="${$.UI.esc(c.name)} · ${this.tier(c.id)}티어">
        <img src="${c.icon}" alt="" loading="lazy">${best && best.m >= 9 ? `<i class="dr-m ${best.sig ? 'sig' : ''}">${best.sig ? 'SIG' : best.m}</i>` : ''}${this.tier(c.id) === 'S' && !off ? '<i class="dr-t">S</i>' : ''}<span>${$.UI.esc(c.name)}</span></button>`;
    }).join('');
  },
  // 다음 차례: 상대(또는 위임한 우리 코치)는 잠깐 고민하는 척하고 고른다. 우리 차례면 타이머
  drive(el, S) {
    if (this._noDrive) return;
    clearInterval(this._tick); clearTimeout(this._ai);
    if (S.done) return;
    if (!this.ourTurn(S)) { this._ai = setTimeout(() => { if (this.st() !== S || !document.body.contains(el)) return; this.aiAct(S); this.next(el, S); }, S.mode === 'delegate' ? 700 : 1100); return; }
    if (!this.timerOn) return;
    this._tick = setInterval(() => {
      if (this.st() !== S || !document.body.contains(el)) { clearInterval(this._tick); return; }
      if (typeof $.Tutorial !== 'undefined' && $.Tutorial.box) return;   // 코치 안내를 읽는 동안은 시간이 안 간다
      this.left--; const tm = $.$('.dr-timer', el); if (tm) tm.textContent = this.left;
      if (this.left <= 0) { clearInterval(this._tick); const top = this.suggest(S, S.us, 1)[0]; this.act(S, this.sel || top.c, this.sel ? this.selRole : top.role); $.UI.toast('시간 초과: 선택된 챔피언(없으면 코치 1순위)으로 확정했습니다'); this.next(el, S); }
    }, 1000);
  },
  next(el, S) { if (S.done) this.tacticsView(el, S); else this.board(el, S); },

  // ---------- 전술 화면 ----------
  bars(S, k) {
    const c = Style.comp(S.picks[k].map(x => x.c));
    return `<div class="dr-dims">${Object.entries(Style.DIMS).map(([d, l]) => `<div class="dr-dim"><span>${l}</span><div class="dr-dbar"><i style="width:${Math.round(c[d] * 100)}%"></i></div></div>`).join('')}
      <div class="dr-dim"><span>딜 구성</span><div class="dr-mix"><i class="ad" style="width:${Math.round((1 - c.ap) * 100)}%">AD</i><i class="ap" style="width:${Math.round(c.ap * 100)}%">AP</i></div></div>
      <div class="dr-dim"><span>앞라인</span><b>${c.front}명</b></div></div>`;
  },
  tacticsView(el, S) {
    clearInterval(this._tick); clearTimeout(this._ai);
    const us = S.us, opp = us === 'B' ? 'R' : 'B', T = S.tactics[us], my = this.side(S, us), ot = this.side(S, opp), ready = S.phase === 'ready';
    T.ins = this.insOf(T); const I = T.ins, R = this.insOf(S.rec);
    const played = (S.series.games.find(x => x.game === S.game) || {}).result || null;
    // 우리 조합: 픽창 스왑 — 챔피언 둘을 차례로 누르면 서로 바뀐다 (선수 · 라인은 그대로, 챔피언만). 선수 이름과 그 챔피언 숙련도를 보여 준다
    const line = this.lineup(my), canSwap = k => k === us && !ready && !played;
    const champRow = k => `<div class="dr-picks-row${canSwap(k) ? ' dr-swap' : ''}">${S.picks[k].slice().sort((a, b) => k === us ? $.G.ROLES.indexOf(a.role) - $.G.ROLES.indexOf(b.role) : 0).map(x => {   /* 상대는 픽 순서대로 (포지션은 경기 시작 직전 공개) */ const pl = k === us ? line[$.G.ROLES.indexOf(x.role)] : null, ms = pl ? this.mast(pl, x.c) : null, off = !this.fits(x.c, x.role);
      return canSwap(k) ? `<button class="dr-pk${this._swap === x.role ? ' on' : ''}${off ? ' off-role' : ''}" data-swap="${x.role}" title="눌러서 다른 챔피언과 바꾸기">${$.SoloQ.ic(x.c)}<small>${$.G.pos(x.role)} ${$.UI.esc(pl ? pl.name : '공석')}</small><em class="dr-ms">${ms && ms.m ? `숙련 ${ms.m}${ms.sig ? ' ★' : ''}` : '기록 없음'}</em></button>`
        : `<div class="dr-pk">${$.SoloQ.ic(x.c)}<small>${k === us ? $.G.pos(x.role) : $.UI.esc(($.Champions.byId[x.c] || {}).name || '')}</small></div>`; }).join('')}<span class="dr-bn">${S.bans[k].map(c => $.SoloQ.ic(c, 'ban')).join('')}</span></div>`;
    const star = on => on ? ' <i class="dr-star">★</i>' : '';
    const adv = this.advice(S, us);
    el.innerHTML = `
      <div class="cr-page dr-tac">
        ${$.Career.head(`전술 <small>${S.series.bo > 1 ? `${$.Season.tag(S.series, S.game)} · ${S.series.fixed ? '스크림' : '매치'} 스코어 ${$.UI.esc(my.short)} ${$.Season.seriesScore(S.series)[my.id] || 0} : ${$.Season.seriesScore(S.series)[ot.id] || 0} ${$.UI.esc(ot.short)}` : '단판'}</small>`, played ? `${S.game}세트는 ${$.UI.esc($.Schedule.team(played.win).short)} 승리로 끝났습니다 (${$.Sim.clock(played.t)} · 킬 ${played.kills.B}:${played.kills.R}).` : '전술은 경기 중 판단 기준입니다. 조합과 맞지 않는 지시는 경기에서 불리한 싸움으로 돌아옵니다. ★는 코치 추천.')}
        <div class="dr-tac-top">
          <div class="card"><div class="card-head"><h3>${$.G.team(my, 'xs')} ${$.UI.esc(my.short)} 조합 <small>${!ready && !played ? '챔피언 둘을 눌러 서로 바꿀 수 있습니다' : '우리 팀'}</small></h3></div>${champRow(us)}${this.bars(S, us)}</div>
          <div class="card dr-advice"><div class="card-head"><h3>코치 의견</h3><small>${$.UI.esc(this.coach(my).name)}</small></div>${adv.map(([t, x]) => `<p class="adv ${t}">${$.UI.esc(x)}</p>`).join('')}${ready ? '<em class="dr-saved">전술 확정됨</em>' : ''}</div>
          <div class="card"><div class="card-head"><h3>${$.G.team(ot, 'xs')} ${$.UI.esc(ot.short)} 조합 <small>상대</small></h3></div>${champRow(opp)}${this.bars(S, opp)}</div>
        </div>
        <div class="card"><div class="card-head"><h3>팀 지시</h3><div class="dr-presets">${Object.entries(this.TEAM_TAC).map(([id, x]) => `<button class="btn-ghost sm dr-pre ${T.team === id ? 'on' : ''}" data-pre="${id}" title="${$.UI.esc(x.d)}" ${ready ? 'disabled' : ''}>${x.n}${star(S.rec.team === id)}</button>`).join('')}</div></div>
          <div class="dr-ins">${Object.entries(this.INS).map(([key, [label, opts]]) => `<div class="dr-ins-row"><span>${label}</span><div class="seg">${opts.map(([v, n, d]) => `<button class="${I[key] === v ? 'on' : ''}" data-ins="${key}" data-v="${v}" title="${$.UI.esc(d || '')}" ${ready ? 'disabled' : ''}>${n}${star(R[key] === v)}</button>`).join('')}</div></div>`).join('')}</div>
        </div>
        <div class="card"><div class="card-head"><h3>포지션별 지시</h3></div>
          <div class="dr-rt">${$.G.ROLES.map(r => { const x = S.picks[us].find(y => y.role === r), p = x && $.Player.find(x.pid)?.p; return `
            <div class="dr-rt-row"><div class="dr-rt-who">${x ? $.SoloQ.ic(x.c) : ''}<div>${$.G.pos(r)} <b>${p ? $.UI.esc(p.name) : '공석'}</b><small>${x ? $.UI.esc($.Champions.byId[x.c].name) : ''}</small></div></div>
              <div class="dr-rt-opts">${this.ROLE_TAC[r].map(([id, n]) => `<button class="dr-opt sm ${T.roles[r] === id ? 'on' : ''}" data-role="${r}" data-v="${id}" ${ready ? 'disabled' : ''}><b>${n}${star(S.rec.roles[r] === id)}</b></button>`).join('')}</div></div>`; }).join('')}</div>
        </div>
        <div class="dr-tac-foot"><span class="dr-series">${S.series.bo > 1 ? `${$.Season.tag(S.series, S.game)} · ${$.UI.esc(my.short)} ${$.Season.seriesScore(S.series)[my.id] || 0} : ${$.Season.seriesScore(S.series)[ot.id] || 0} ${$.UI.esc(ot.short)}` : '단판'} · ★ 코치 추천</span>
          ${ready ? (() => {
            const over = played && $.Season.seriesOver(S.series), real = S.official || S.scrim;
            if (over) return `<span class="cr-dim">경기가 끝났습니다.</span><button class="btn-primary dr-done">${real ? '계속' : '밴픽 마치기'}</button>`;
            if (played) return `<span class="cr-dim">${S.game}${S.series.fixed ? '판이' : '세트가'} 끝났습니다.</span><button class="btn-primary dr-nextset">${S.game + 1}${S.series.fixed ? '판' : '세트'} 밴픽 →</button>`;
            return `<span class="cr-dim">밴픽·전술이 저장됐습니다.</span><button class="btn-primary dr-watch">${S.game}세트 경기 시작</button>${$.MatchLock.on() ? '' : '<button class="btn-ghost dr-done">밴픽 마치기</button>'}`;
          })()
          : `<button class="btn-ghost dr-rec">코치 추천대로</button><button class="btn-primary dr-ok">전술 확정 · 경기 시작 ▶</button>`}
        </div>
      </div>`;
    el.querySelector('.dr-tac').onclick = e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.swap) {   // 픽창 스왑
        const r = b.dataset.swap;
        if (!this._swap) this._swap = r;
        else if (this._swap === r) this._swap = null;
        else { const P = S.picks[us], a = P.find(x => x.role === this._swap), c = P.find(x => x.role === r); if (a && c) [a.c, c.c] = [c.c, a.c]; this._swap = null; }
        return this.tacticsView(el, S);
      }
      if (b.dataset.pre) { T.team = b.dataset.pre; T.ins = { ...this.PRESET[T.team], focus: I.focus }; }
      else if (b.dataset.ins) { T.ins = { ...I, [b.dataset.ins]: b.dataset.v }; }
      else if (b.dataset.role) T.roles[b.dataset.role] = b.dataset.v;
      else if (b.classList.contains('dr-rec')) { T.team = S.rec.team; T.roles = { ...S.rec.roles }; T.ins = { ...this.insOf(S.rec) }; }
      else if (b.classList.contains('dr-watch')) return $.Live.start(S);
      else if (b.classList.contains('dr-ok')) { if (!this.confirm(S)) return; return $.Live.start(S); }
      else if (b.classList.contains('dr-done')) {
        const real = S.official || S.scrim; $.App.state.draft = null;
        return real ? $.Router.go(S.official ? 'portal-overview' : 'training-scrims') : this.render(el);
      }
      // 라커룸 기록이 없을 때 (예전 저장): 진 팀이 블루로 다음 세트
      else if (b.classList.contains('dr-nextset')) {
        const lost = played.win !== my.id;
        this.start({ opp: ot.id, side: lost ? 'B' : 'R', mode: S.mode0 || S.mode, bo: S.series.bo, key: S.official ? S.series.key : null, continueSeries: true });
        return this.render(el);
      }
      else return;
      this.tacticsView(el, S);
    };
  },
};

// ---------- js/news.js ----------
export const News = {
  today() { return Clock.today(); },
  cat: 'all',
  CATS: { all: '전체', transfer: '이적시장', league: '리그', soloq: '솔랭', team: '우리 팀', patch: '패치' },

  async items() {
    await Promise.all([$.Portal.ready, $.Mastery.load(), $.Results.load(), $.Champions.load()]);
    const t = $.Roster.team(), today = this.today(), d = n => $.Store.addDays(today, -n);
    // 처음 실린 날을 저장해 두는 기사(패치·결산 등): 날이 지나도 날짜가 따라 움직이지 않는다
    const seen = k => (($.App.state.newsSeen ||= {})[k] ||= today);
    const out = [];
    // 진행 중인 국제대회 (실제)
    try {
    $.Schedule.events.filter(e => e.past && e.end >= today).forEach(e => out.push({
      cat: 'league', date: today, title: `${e.label}, ${$.Fmt.dayLabel(e.end)} 결승`, body: `${$.Sim.josa(e.label, '이', '가')} 막바지에 접어들었습니다. 결승이 끝나면 다음 날부터 스토브리그가 시작됩니다.`, link: '#portal-calendar',
    }));
    } catch (e) { console.warn('[news] 기사 묶음 제외', e); }
    // FA 시장: 개장 2주 전에 예고, 개장일에 개장 기사 (날짜 고정)
    try {
    const stove = $.Schedule.events.find(e => e.kind === 'stove' && e.end >= today && $.Store.addDays(e.start, -14) <= today);
    if (stove && today < stove.start) out.push({ cat: 'transfer', date: $.Store.addDays(stove.start, -14), title: `FA 시장 ${$.Fmt.dayLabel(stove.start)} 개장 예정`, body: `각 구단의 재계약 협상 마감이 다가오고 있습니다. 계약이 끝나는 선수들은 ${$.Fmt.dayLabel(stove.start)}부터 자유롭게 협상할 수 있습니다.`, link: '#recruit-fa' });
    else if (stove) out.push({ cat: 'transfer', date: stove.start, title: `FA 시장 개장 — ${$.Fmt.dayLabel(stove.end)}까지`, body: `스토브리그가 시작됐습니다. 계약이 끝난 선수들은 이제 어느 팀과도 협상할 수 있습니다. FA 시장은 ${$.Fmt.dayLabel(stove.end)}까지 열립니다.`, link: '#recruit-fa' });
    } catch (e) { console.warn('[news] 기사 묶음 제외', e); }
    // 이적설: 계약 만료 10~30일 전(선수마다 고정)에 한 번 나온다. 이미 끝난 계약·무소속은 빼고
    try {
    const rumorDay = p => $.Store.addDays(p.contractEnd, -(10 + Math.floor($.G.rand(p.id + p.contractEnd, 'rd') * 21)));
    $.App.db.teams.flatMap(x => x.players.map(p => ({ p, t: x }))).filter(({ p, t: x }) => x.id !== t.id && !p.free && p.contractEnd && p.contractEnd > today && rumorDay(p) <= today)
      .sort((a, b) => $.Player.value(b.p, b.t) - $.Player.value(a.p, a.t)).slice(0, 6).forEach(({ p, t: x }) => {
        const to = $.App.db.teams.filter(y => y.id !== x.id && !(typeof $.Fantasy !== 'undefined' && $.Fantasy.on() && y.id === $.App.state.teamId) && (y.rep || 2) >= (x.rep || 2) - 1)[Math.floor($.G.rand(p.id, 'rumor') * 6)] || $.App.db.teams[0];
        out.push({ cat: 'transfer', date: rumorDay(p), title: `[이적설] ${p.name}, ${$.Sim.josa(x.short, '과', '와')} 계약 만료 앞두고 ${to.short} 관심설`, body: `${x.name}의 ${$.G.ROLE_KO[p.role]} ${p.name}(${p.age}세)의 계약이 ${p.contractEnd.replace(/-/g, '.')}에 끝납니다. 업계에서는 ${$.Sim.josa(to.name, '이', '가')} 영입을 검토하고 있다는 이야기가 나옵니다.`, pid: p.id, link: '#recruit-fa' });
      });
    } catch (e) { console.warn('[news] 기사 묶음 제외', e); }
    // 이적시장 오피셜 (다른 구단 AI 결과, 최근 30일)
    try {
    ($.App.state.market?.news || []).filter(n => n.date >= d(30) && n.date <= today).forEach(n => {
      const cat = /^\[(패치|패치 예고|메타)\]/.test(n.title) ? 'patch' : /^\[(결과|우승|이슈|이변|연승|연패|프리뷰|결승 프리뷰|개막|파워랭킹|주간 결산|최종 순위|국제|올프로|LCK 어워드|파이널 MVP|LPL|LCK컵|아시안게임|LCS Lock-In[^\]]*|[^\]]*스위스[^\]]*)\]/.test(n.title) ? 'league' : 'transfer';
      out.push({ cat, date: n.date, title: n.title, body: n.body, pid: n.pid, link: { patch: '#match-meta', league: '#match-results', transfer: '#recruit-fa' }[cat] });
    });
    } catch (e) { console.warn('[news] 기사 묶음 제외', e); }
    // 일정 발표 예정
    try {
    const rel = $.Schedule.nextRelease(t.league);
    if (rel && $.Store.addDays(rel.pub, -21) <= today) out.push({ cat: 'league', date: $.Store.addDays(rel.pub, -21), title: `${rel.label} 대진 ${$.Fmt.dayLabel(rel.pub)}경 발표 예정`, body: `${$.Sim.josa(rel.label, '은', '는')} ${$.Fmt.dayLabel(rel.start)} 개막합니다. 대진과 경기 일정은 개막 약 ${rel.lead}일 전에 공개될 예정입니다.`, link: '#portal-fixtures' });
    } catch (e) { console.warn('[news] 기사 묶음 제외', e); }
    // 솔랭 1위
    try {
    const sq = ($.SoloQ.cache || $.SoloQ.build()).ladder[0];
    if (sq) out.push({ cat: 'soloq', date: today, title: `${$.SoloQ.SERVER[t.league]} 서버 솔랭 1위는 '${sq.name}'`, body: `${sq.type === 'pro' ? `${sq.team.name}의 ${sq.name}` : `${$.SoloQ.TYPES[sq.type][0]} '${sq.name}'`}${$.Sim.josa(sq.name, '이', '가').slice(sq.name.length)} ${sq.lpNow.toLocaleString()} LP로 1위를 지키고 있습니다. 승률 ${$.SoloQ.wr(sq)}%.${sq.prodigy ? ' 프로팀 스카우트들의 관심도 쏠리고 있습니다.' : ''}`, link: '#training-soloq', pid: sq.player && sq.player.id });
    } catch (e) { console.warn('[news] 기사 묶음 제외', e); }
    // 시그니처 조명
    try {
    const sigs = Object.entries($.Mastery.pools).flatMap(([pid, l]) => l.filter(e => e.sig).map(e => ({ pid, e })));
    const pick = sigs[Math.floor($.G.rand(today, 'sig') * sigs.length)];
    if (pick) { const hit = $.Player.find(pick.pid), c = $.Champions.byId[pick.e.c]; if (hit && c) out.push({ cat: 'league', date: today, title: `[분석] ${hit.p.name}의 ${c.name}, 최근 3시즌 ${pick.e.g}판 승률 ${$.Mastery.wr(pick.e)}%`, body: `${hit.t.name} ${hit.p.name}의 시그니처 챔피언 ${c.name}. 상대 팀들은 밴픽에서 이 챔피언을 먼저 의식할 수밖에 없습니다.`, pid: hit.p.id, link: '#match-meta' }); }
    } catch (e) { console.warn('[news] 기사 묶음 제외', e); }
    // 패치
    try {
    out.push({ cat: 'patch', date: seen('patch:' + $.Champions.meta.patch), title: `패치 ${$.Champions.meta.patch} 적용`, body: `새 시즌을 앞두고 패치 ${$.Sim.josa($.Champions.meta.patch, '이', '가')} 적용됐습니다. 프로 경기 픽 순위는 메타·패치 노트에서 확인할 수 있습니다.`, link: '#match-meta' });
    } catch (e) { console.warn('[news] 기사 묶음 제외', e); }
    // 우리 팀
    try {
    const exp = t.players.filter(p => !p.free && p.contractEnd && p.contractEnd > today && $.Player.days(p) <= 30);
    if (exp.length) out.push({ cat: 'team', date: $.Store.addDays(exp.map(p => p.contractEnd).sort()[0], -30), title: `${t.short}, ${exp.map(p => p.name).join('·')} 재계약 여부 주목`, body: `${t.name}의 ${exp.length}명이 곧 계약 만료를 맞습니다. 팬들의 시선이 재계약 협상에 쏠리고 있습니다.`, link: '#roster-contracts' });
    } catch (e) { console.warn('[news] 기사 묶음 제외', e); }
    // 감독 부임 기사 (커리어 시작일 · 팀을 옮긴 날)
    try {
    const mg = $.App.state.manager; if (mg) { const since = (($.App.state.jobs || []).at(-1) || {}).until || (mg.createdAt || Clock.START).slice(0, 10); out.push({ cat: 'team', date: since, hire: true, title: `[오피셜] ${t.name}, 신임 감독 ${mg.displayName || mg.name} 선임`, body: `${$.Sim.josa(t.name, '이', '가')} ${mg.displayName || mg.name} 감독과 계약했습니다. ${({ 'ex-pro': '프로게이머', coach: '코치', analyst: '분석관', caster: '해설·방송인', amateur: '아마추어' })[mg.background.type] || '지도자'} 출신으로, 팬들의 관심이 쏠리고 있습니다.` }); }
    } catch (e) { console.warn('[news] 기사 묶음 제외', e); }
    // 최근 30일 기사만 (날짜가 고정된 기사는 시간이 지나면 자연히 내려간다)
    return out.filter(x => x.date <= today && x.date >= d(30)).sort((a, b) => b.date.localeCompare(a.date));
  },

  shown: 40,
  ncm(x) { try { return $.Community.count(x.hire ? $.Community.hire() : $.Community.comments(x)); } catch (e) { console.warn('[news] 댓글', e); return 0; } },
  open: null,          // 열어 둔 기사 (날짜|제목)
  key(x) { return x.date + '|' + x.title; },
  OUTLETS: ['협곡일보', 'e스포츠 투데이', '리그 위클리', '게임 데일리', '소환사 신문'],
  REPORTERS: ['김하늘', '이도윤', '박서연', '최민재', '정유나', '한지호', '오세린', '강태민'],
  // 카드 · 기사 그림: 선수 사진 또는 팀 로고 (프로필로 넘어가는 링크는 걸지 않는다)
  visual(x, cls) {
    const F = $.Community.find(x), hit = x.pid && $.Player.find(x.pid);
    const t = (hit && hit.t && hit.t.id !== 'free' ? hit.t : null) || F.teams[0];
    // 사진을 못 불러오면 팀 로고(없으면 분류 글자)로 바꾼다
    const fb = t ? this.teamPic(t, cls) : `<div class="${cls} nw-logo"><b>${{ patch: '패치', soloq: '솔랭', league: 'LoL', transfer: 'FA', team: '팀' }[x.cat] || 'LoL'}</b></div>`;
    if (hit && hit.p.photo) return `<img class="${cls}" src="${hit.p.photo}" alt="" referrerpolicy="no-referrer" loading="lazy" data-fb="${$.UI.esc(fb)}" onerror="this.outerHTML=this.dataset.fb">`;
    if (t) return fb;
    return `<div class="${cls} nw-logo"><b>${{ patch: '패치', soloq: '솔랭', league: 'LoL', transfer: 'FA', team: '팀' }[x.cat] || 'LoL'}</b></div>`;
  },
  teamPic(t, cls) { return `<div class="${cls} nw-logo" style="--c:${t.color || '#334'}">${t.logo ? `<img src="${t.logo}" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('b'),{textContent:'${$.UI.esc(t.short)}'}))">` : `<b>${$.UI.esc(t.short)}</b>`}</div>`; },
  // 기사 본문: 리드 문단 + 종류별 배경 문단 + 핵심 정보
  article(x) {
    const k = $.Community.kind(x), F = $.Community.find(x), paras = [x.body || ''], facts = [];
    const p = F.p, t1 = F.teams[0], t2 = F.teams[1];
    const rank = t => { if (!t) return null; const cur = $.Results.current(t.league), rows = $.Results.officialTable(t.league, cur.ids), i = rows.findIndex(r => r.t.id === t.id); return i >= 0 ? { n: i + 1, name: cur.name, r: rows[i] } : null; };
    const rv = t1 && t2 ? $.Rivalry.of(t1.id, t2.id) : null;
    if (k === 'win' && t1 && t2) {
      const a = rank(t1), b = rank(t2);
      if (a && b) paras.push(`현재 ${a.name} 순위는 ${t1.short} ${a.n}위(${a.r.w}승 ${a.r.l}패), ${t2.short} ${b.n}위(${b.r.w}승 ${b.r.l}패)입니다.`);
      const h = $.Results.h2h(t1.id, t2.id); if (h.length) { const w = h.filter(m => $.Results.won(m, t1.id)).length; paras.push(`${String(Clock.START).slice(0, 4)}년 이후 두 팀의 상대 전적은 ${t1.short} 기준 ${w}승 ${h.length - w}패입니다.`); }
    }
    if (rv) paras.push(`두 팀의 맞대결은 '${rv.name}'${rv.alt ? `(${rv.alt})` : ''}${$.Sim.josa(rv.alt || rv.name, '으로', '로').slice((rv.alt || rv.name).length)} 불립니다. ${rv.desc}`);
    if (k === 'title' && t1) { const n = Object.values($.App.state.champs || {}).filter(id => id === t1.id).length; paras.push(`${$.Sim.josa(t1.short, '은', '는')} ${String(Clock.START).slice(0, 4)}년 이후 ${n}번째 우승을 차지했습니다.${$.Rivalry.forTeam(t1.id).length ? ` 라이벌 ${$.Rivalry.forTeam(t1.id).map(r => $.Schedule.team($.Rivalry.other(r, t1.id)).short).join('·')} 팬들의 속은 쓰릴 듯합니다.` : ''}`); }
    if (p && ['sign', 'fa', 'rumor', 'trade', 'rest', 'release', 'soloq', 'analysis'].includes(k)) {
      facts.push(['선수', `${p.name}${p.nativeName || p.realName ? ` (${p.nativeName || p.realName})` : ''}`], ['포지션', $.G.ROLE_KO[p.role] || '-'], ['나이', p.age ? p.age + '세' : '-'], ['국적', $.G.nationName(p.nation)], ['오버롤', p.ovr || '-']);
      if (F.pt && F.pt.id !== 'free') facts.push(['현 소속', F.pt.name]);
      if (p.contractEnd) facts.push(['계약 만료', p.contractEnd.replace(/-/g, '.')]);
      const sig = ($.Mastery.signatures ? $.Mastery.signatures(p.id) : []).map(e => ($.Champions.byId[e.c] || {}).name).filter(Boolean);
      if (sig.length) facts.push(['시그니처', sig.join(', ')]);
      if ((k === 'sign' && $.Community.signKind(x) === 'join') || k === 'trade') paras.push(`${p.name}의 합류로 ${(F.teams.find(y => y.id === (F.pt || {}).id) || t1 || { short: '새 팀' }).short}의 ${$.G.ROLE_KO[p.role] || ''} 자리는 한층 두터워졌습니다. 시즌이 시작되면 주전 경쟁 결과를 지켜볼 만합니다.`);
      if (k === 'rumor') paras.push('구단은 아직 공식 입장을 내지 않았습니다. 이적 시장에서는 이런 이야기가 오피셜로 이어지는 경우도, 소문으로 끝나는 경우도 많습니다.');
    }
    if (k === 'patch') { const list = (x.body || '').split(/ \/ |적용됐습니다\. /).slice(1).filter(Boolean); if (list.length) { paras.length = 1; paras[0] = (x.body || '').split('적용됐습니다.')[0] + '적용됐습니다. 바뀐 챔피언은 아래와 같습니다.'; facts.push(...list.map(l => { const m = l.match(/^(.+?) ([▲▼]) (.+)$/); return m ? [m[1], `${m[2] === '▲' ? '<em class="up">▲ 버프</em>' : '<em class="dn">▼ 너프</em>'} ${$.UI.esc(m[3])}`] : ['', $.UI.esc(l)]; })); } }
    const seed = this.key(x), by = `${$.Community.pick(seed, 'o', this.OUTLETS)} ${$.Community.pick(seed, 'r', this.REPORTERS)} 기자`;
    return { paras: paras.filter(Boolean), facts, by, teams: F.teams.slice(0, 2), p, rv };
  },
  // 기사 하나가 깨져도(지난 선수 · 없어진 챔피언 등) 뉴스 화면 전체가 빈 화면이 되지 않게: 깨진 기사만 빼고 그린다
  async render(el) {
    try { await this.render0(el); } catch (e) {
      console.error('[news]', e);
      // 열어 둔 기사 하나가 깨진 경우: 그 기사만 닫고 목록으로 (예전에는 open이 남아 뉴스 화면이 계속 오류였다)
      if (this.open) { this.open = null; try { await this.render0(el); $.UI.toast('이 기사를 열지 못했습니다. 다른 기사는 그대로 볼 수 있습니다', 3500); return; } catch (e2) { e = e2; console.error('[news] 목록', e2); } }
      el.innerHTML = `<div class="cr-page">${$.Career.head('뉴스', 'e스포츠 소식')}<div class="card"><p>뉴스를 불러오지 못했습니다. 디스코드에 이 문구와 함께 제보해 주세요.</p><small class="muted">${$.UI.esc(String(e && e.message || e))}</small></div></div>`;
    }
  },
  async render0(el) {
    const items = (await this.items()).filter(x => { try { this.visual(x, 'nw-ph'); $.Community.find(x); return true; } catch (e) { console.warn('[news] 기사 제외', x && x.title, e); return false; } });
    if (this.open) { const x = items.find(i => this.key(i) === this.open); if (x) return this.read(el, x, items); this.open = null; }
    const all = items.filter(x => this.cat === 'all' || x.cat === this.cat), list = all.slice(0, this.shown);
    const [hero, ...rest] = list;
    const card = (x, big = false) => `<button class="card nw-card ${big ? 'hero' : ''}" data-k="${$.UI.esc(this.key(x))}">
        ${this.visual(x, 'nw-ph')}
        <div class="nw-txt"><span class="nw-tag ${x.cat}">${this.CATS[x.cat]}</span><small>${$.Fmt.dayLabel(x.date)}</small>
        <b>${$.UI.esc(x.title)}</b><p>${$.UI.esc(x.body)}</p><small class="nw-cm">💬 댓글 ${this.ncm(x)}</small></div></button>`;
    el.innerHTML = `
      <div class="cr-page">
        ${$.Career.head('뉴스', 'e스포츠 소식 · 기사를 누르면 본문과 커뮤니티 반응을 볼 수 있습니다')}
        <div class="ch-bar"><div class="seg nw-cat">${Object.entries(this.CATS).map(([k, l]) => `<button class="${this.cat === k ? 'on' : ''}" data-c="${k}">${l}</button>`).join('')}</div></div>
        ${hero ? card(hero, true) : '<p class="ms-none">기사가 없습니다.</p>'}
        <div class="nw-grid">${rest.map(x => card(x)).join('')}</div>
        ${all.length > list.length ? `<div class="nw-more-wrap"><button class="btn-ghost nw-more">더 보기 (${all.length - list.length}개 남음)</button></div>` : ''}
      </div>`;
    $.$('.nw-cat', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; this.cat = b.dataset.c; this.shown = 40; this.render(el); };
    const more = $.$('.nw-more', el); if (more) more.onclick = () => { this.shown += 40; this.render(el); };
    el.querySelectorAll('.nw-card').forEach(a => a.onclick = () => { this.open = a.dataset.k; el.scrollTop = 0; this.render(el); });
  },
  // 기사 화면: 본문 · 핵심 정보 · 관련 바로가기 · 커뮤니티 반응 · 다른 기사
  read(el, x, items) {
    const A = this.article(x), list = x.hire ? $.Community.hire() : $.Community.comments(x), my = $.App.state.teamId;
    const others = items.filter(y => y !== x).slice(0, 8);
    el.innerHTML = `
      <div class="cr-page nw-read">
        <div class="nw-read-top"><button class="btn-ghost nw-back">← 뉴스 목록</button></div>
        <div class="nw-read-grid">
          <article class="card nw-art">
            <div class="nw-art-meta"><span class="nw-tag ${x.cat}">${this.CATS[x.cat]}</span><small>${$.Fmt.dayLabel(x.date)} · ${$.UI.esc(A.by)}</small>${A.rv ? $.Rivalry.badge(A.rv) : ''}</div>
            <h1>${$.Links.text(x.title)}</h1>
            <div class="nw-art-hero">${A.teams.length >= 2 && !A.p ? A.teams.map(t => this.teamPic(t, 'nw-big')).join('<b class="nw-vs">VS</b>') : this.visual(x, 'nw-big')}</div>
            ${A.paras.map(t => `<p>${$.Links.text(t)}</p>`).join('')}
            ${A.facts.length ? `<dl class="nw-facts">${A.facts.map(([k, v]) => `<dt>${$.UI.esc(String(k))}</dt><dd>${typeof v === 'string' && v.includes('<em') ? v : $.Links.text(String(v))}</dd>`).join('')}</dl>` : ''}
            <div class="nw-rel">
              ${A.p ? `<button class="btn-ghost nw-go" data-pp-open="${A.p.id}">${$.UI.esc(A.p.name)} 프로필</button>` : ''}
              ${A.teams.map(t => `<button class="btn-ghost nw-go" data-team="${t.id}">${$.UI.esc(t.short)} ${t.id === my ? '로스터' : '분석'}</button>`).join('')}
              ${x.link && x.link !== '#portal-news' ? `<button class="btn-ghost nw-go" data-link="${x.link}">관련 화면</button>` : ''}
            </div>
          </article>
          <aside class="card nw-side"><h4>다른 기사</h4>${others.map(y => `<button class="nw-side-row" data-k="${$.UI.esc(this.key(y))}"><span class="nw-tag ${y.cat}">${this.CATS[y.cat]}</span><b>${$.UI.esc(y.title)}</b><small>${$.Fmt.dayLabel(y.date)}</small></button>`).join('')}</aside>
        </div>
        <section class="card nw-cm-box"><div class="card-head"><h3>커뮤니티 반응 <small>댓글 ${$.Community.count(list)}</small></h3></div>${$.Community.html(list || [])}</section>
      </div>`;
    $.$('.nw-back', el).onclick = () => { this.open = null; this.render(el); };
    el.querySelectorAll('.nw-side-row').forEach(b => b.onclick = () => { this.open = b.dataset.k; el.scrollTop = 0; this.render(el); });
    el.querySelectorAll('.nw-go').forEach(b => b.onclick = () => {
      if (b.dataset.ppOpen) return $.Player.open(b.dataset.ppOpen);
      if (b.dataset.team) { this.open = null; if (b.dataset.team === my) return $.Router.go('roster-first-team'); $.Match.oppId = b.dataset.team; return $.Router.go('match-opponent'); }
      if (b.dataset.link) { this.open = null; location.hash = b.dataset.link; }
    });
  },

  async messages(el) {
    await $.Portal.ready;
    el.innerHTML = '<div class="portal portal-full"><section class="msg-panel panel" id="msg-panel"></section></div>';
    $.Portal.renderMessages();
  },
};

// ---------- js/engine.js ----------
export const Inbox = {
  list() { return ($.App.state.inbox ||= []); },
  find(id) { return this.list().find(m => m.id === id); },

  // msg: { from:{name,role}, subject, body, priority('normal'|'todo'|'urgent'), choices?, link?, required?, stop? }
  push(msg) {
    $.App.state.msgSeq = ($.App.state.msgSeq || 0) + 1;
    const m = {
      id: 'g' + $.App.state.msgSeq, date: Clock.today(), time: msg.time || Engine.clockTime(),
      priority: 'normal', read: false, isNew: true, ...msg,
    };
    // 같은 날 메시지는 시각 순서대로 (목록은 최신이 위)
    const L = this.list(), key = x => (x.date || '') + ' ' + (x.time || ''), i = L.findIndex(x => key(x) <= key(m));
    i < 0 ? L.push(m) : L.splice(i, 0, m);
    Engine.today.push(m);
    return m;
  },

  // 답이 필요한(선택지가 있고 아직 안 고른) 메시지
  pending() { return this.list().filter(m => m.choices && m.answered == null && !m.expired); },
  blocking() { return this.pending().filter(m => m.required); },

  answer(id, i) {
    const m = this.find(id);
    if (!m || m.answered != null || m.expired) return;
    const c = m.choices[i];
    let out = c;
    // 결과가 확률로 갈리는 선택지: odds = 숫자 또는 관계 수치 이름(board 등, 0~100 → 확률)
    if (c.outcomes) {
      const p = typeof c.odds === 'number' ? c.odds : World.rel()[c.odds] / 100;
      out = $.G.rand($.App.state.seed + m.id, 'odds') < p ? c.outcomes[0] : c.outcomes[1];
    }
    if (typeof $.Rel !== 'undefined') $.Rel.why = m.subject;            // 관계 기록에 남길 이유
    const fx = World.apply(out.fx || {}, m.ctx || {});
    if (out.act) Engine.ACTS[out.act](m, out.arg);
    if (typeof $.Rel !== 'undefined') $.Rel.why = null;
    m.answered = i;
    m.done = true;
    m.reply = Events.fill(out.reply || '', m.ctx || {});
    m.fxText = fx;
  },
};

// ---------- js/engine.js ----------
export const World = {
  KEYS: { board: '이사회 신뢰', squad: '선수단 신뢰', fans: '팬 지지', media: '미디어 관계' },

  // 처음에는 감독 배경·평판으로 정한 값에서 출발
  rel() {
    if (!$.App.state.rel) {
      const base = $.Career.baseRelations($.App.state.manager);
      $.App.state.rel = Object.fromEntries(Object.keys(this.KEYS).map((k, i) => [k, base[i][1]]));
    }
    return $.App.state.rel;
  },
  morale() { return ($.App.state.morale ||= {}); },
  // 감독 평판 변화 기록 (커리어 › 감독 › 평판의 '평판 기록'에 보인다)
  repLog(label, v) { const L = ($.App.state.repLog ||= []); L.push([Clock.today(), String(label).slice(0, 60), v]); if (L.length > 200) L.splice(0, L.length - 200); },
  ledger() { return ($.App.state.ledger ||= []); },

  // fx: { board, squad, fans, media, rep, money, morale(대상 선수), moraleAll } → 바뀐 내용 문구
  apply(fx, ctx) {
    const out = [], r = this.rel(), clamp = v => Math.max(0, Math.min(100, v));
    Object.entries(fx).forEach(([k, v]) => {
      if (!v) return;
      const sign = v > 0 ? '+' : '';
      if (k in this.KEYS) { r[k] = clamp(r[k] + v); out.push(`${this.KEYS[k]} ${sign}${v}`); }
      else if (k === 'rep' && $.App.state.manager) { $.App.state.manager.reputation = clamp($.App.state.manager.reputation + v); World.repLog(ctx.rep || (typeof $.Rel !== 'undefined' && $.Rel.why) || (ctx.ledger || '').replace(/ 상금$/, '') || '기타', v); out.push(`감독 평판 ${sign}${v}`); }
      else if (k === 'money') { this.ledger().push({ date: Clock.today(), label: ctx.ledger || '기타', amount: v }); out.push(`구단 수입 ${sign}${$.Player.money(v / 1e8)} 원`); }
      else if (k === 'morale' && ctx.pid) { const m = this.morale(); m[ctx.pid] = (m[ctx.pid] || 0) + v * $.Coach.moraleMul($.Roster.team(), v);   /* 선수 관리 · 정신적 지주 */ out.push(`${ctx.player} 사기 ${sign}${v}`); }
      else if (k === 'moraleAll') { const m = this.morale(), f = $.Coach.moraleMul($.Roster.team(), v); $.Roster.team().players.forEach(p => m[p.id] = (m[p.id] || 0) + v * f); out.push(`선수단 사기 ${sign}${v}`); }
    });
    return out.join(' · ');
  },
};

// ---------- js/engine.js ----------
export const Engine = {
  today: [],       // 오늘 새로 온 메시지
  daily: [],       // 매일 실행할 처리 (fn(today) → 멈출 이유 문자열 또는 없음)
  MAX_DAYS: 7,     // 아무 일이 없어도 한 번에 최대 일주일까지만
  busy: false,
  // 처리 연출 시간(ms): 시작 로딩 · 하루당 · 멈출 때 결과를 보여주는 시간
  DELAY: { start: 1300, day: 1900, stop: 2300 },
  delay(k) { return this.DELAY[k] * ({ slow: 1.6, normal: 1, fast: .45 }[$.App.state.settings.simSpeed] || 1); },

  on(fn) { this.daily.push(fn); },
  // 메시지 시각: 그날 앞 메시지보다 10~40분 뒤 (첫 메시지는 9~11시)
  clockTime() {
    const d = Clock.today(), r = $.G.rand($.App.state.seed + d, 'time' + this.today.length), last = Inbox.list().filter(x => x.date === d).map(x => x.time || '').sort().at(-1);
    let min = last ? +last.slice(0, 2) * 60 + +last.slice(3, 5) + 10 + Math.floor(r * 4) * 10 : 9 * 60 + Math.floor(r * 12) * 10;
    min = Math.min(min, 23 * 60 + 50);
    return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  },
  rnd(salt) { return $.G.rand(($.App.state.seed || '') + '|' + Clock.today(), salt); },

  // 계속 버튼: 안에서 오류가 나면 아무 반응 없이 멈춰 보이던 것을, 오류 문구를 띄워 제보할 수 있게
  async continue() {
    try { return await this.continue0(); } catch (e) {
      console.error('[continue]', e); this.busy = false;
      $.UI.toast('날짜를 넘기지 못했습니다: ' + (e && e.message || e) + ' — 이 문구를 디스코드에 제보해 주세요', 8000);
    }
  },
  async continue0() {
    // 처리 중에 다시 누르면 그날까지만 처리하고 멈춘다
    if (this.busy) { this.stopReq = true; Proc.status('이 날짜까지만 처리하고 멈춥니다'); return; }
    if (!$.App.state.teamId) return;
    // 경기 중에는 날짜를 넘기지 않고 경기 화면으로 돌려보낸다
    if ($.MatchLock.on()) { $.Router.go($.MatchLock.home()); return; }
    const block = Inbox.blocking()[0];
    if (block) {
      $.UI.toast('먼저 답해야 하는 메시지가 있습니다');
      $.Portal.openId = block.id;
      $.Router.go('portal-messages');
      return;
    }
    // LCK컵 그룹 드래프트 날: 날짜를 넘기지 않고 드래프트 화면으로
    if (typeof $.CupDraft !== 'undefined' && $.CupDraft.todayLive()) { $.Router.go('match-cupdraft'); return; }
    // 경기날: 계속을 누르면 날짜를 넘기지 않고 경기(밴픽) 화면으로 간다
    if ($.Season.today()) { Draft.matchDay(); return; }
    if ($.Scrim.today()) { $.Scrim.go(); return; }
    this.busy = true; this.stopReq = false;
    let reason = null, days = 0;
    const got = [];
    try {
      await Promise.all([$.Portal.ready, Events.load(), $.Mastery.load(), $.Champions.load(), $.Results.load()]);
      Inbox.list().forEach(m => m.isNew = false);
      await Proc.open();
      await new Promise(r => setTimeout(r, this.delay('start'))); // 패널이 뜬 뒤 첫 처리까지 잠깐 로딩
      while (!reason && days < this.MAX_DAYS && !this.stopReq) {
        reason = this.step();
        days++;
        got.unshift(...[...this.today].reverse());
        $.$$('.tb-date').forEach(el => el.textContent = $.Fmt.date(Clock.today()));
        await Proc.day(got, days, reason);
        await new Promise(r => setTimeout(r, this.delay(reason ? 'stop' : 'day')));
      }
    } finally {
      this.busy = false;
      Proc.close();
    }
    if ($.SaveSystem.autosave()) console.info('[save] 자동 저장');
    await $.Portal.setTeam($.Roster.team());
    $.Nav.render($.Router.current());
    // 경기날·스크림 날에는 멈추기만 한다. 경기 준비를 마치고 [경기로]를 누르면 시작 (그때부터 경기가 끝날 때까지 잠김)
    if (typeof $.CupDraft !== 'undefined' && $.CupDraft.todayLive()) { $.UI.toast('오늘은 LCK컵 그룹 드래프트 날입니다', 3500); $.Router.go('match-cupdraft'); return; }
    if ($.Season.today()) { $.UI.toast(`${reason || '오늘은 경기날입니다'} · 준비가 끝나면 [경기로]를 누르세요`, 4000); return; }
    if ($.Scrim.today()) { $.UI.toast('오늘은 스크림 날입니다 · 준비가 끝나면 [스크림으로]를 누르세요', 4000); return; }
    $.UI.toast(reason || (this.stopReq ? '진행을 멈췄습니다' : `${days}일이 지났습니다`));
  },

  // 하루 진행. 멈춰야 하면 이유를 돌려준다.
  step() {
    this.today = [];
    Clock.set($.Store.addDays(Clock.today(), 1));
    let reason = null;
    for (const fn of this.daily) {
      try { const r = fn(Clock.today()); reason = reason || r; } catch (e) { console.error('[engine]', e); }
    }
    // 그날 처리 중에 대진이 채워진 우리 경기(플레이오프·국제대회)도 경기날로 멈춘다.
    // (경기일 확인이 대진 채우기보다 먼저 돌아서, 멈추지 않고 다음 날 코치가 대신 치르던 문제)
    if (!reason && typeof $.Season !== 'undefined') { const m = $.Season.today(); if (m) reason = `오늘 ${$.Schedule.opponent(m, $.App.state.teamId).short}전 경기날입니다`; }
    const important = this.today.find(m => m.stop || m.priority !== 'normal' || m.choices);
    return reason || (important ? `새 메시지: ${important.subject}` : null);
  },

  flags() { return ($.App.state.flags ||= {}); },
  once(key) { const f = this.flags(); if (f[key]) return false; f[key] = Clock.today(); return true; },

  // 선택지에 붙는 코드 동작
  ACTS: {
    link(m, route) { $.Router.go(route); },
    scrimAccept(m, a) { ($.App.state.scrims ||= []).push({ id: 's' + Date.now().toString(36) + a.team, team: a.team, date: Clock.today(), sets: 3, status: 'accepted', on: a.on, incoming: true }); },   /* id를 바로 붙인다: 예전에는 다음 날 처리 때 붙어서, 당일 수락한 스크림은 [스크림으로]를 눌러도 밴픽에 못 들어가고 날짜도 못 넘겼다 (베타 제보) */
    promise(m, a) { ($.App.state.promises ||= []).push({ pid: m.ctx.pid, kind: a, date: Clock.today(), due: $.Store.addDays(Clock.today(), 60) }); },
    budgetAsk(m, ok) { if (ok) World.ledger().push({ date: Clock.today(), label: '이사회 추가 예산', amount: 500000000 }); },
    academy(m) { $.Squad.addGen(JSON.parse(JSON.stringify(m.ctx.acc)), 'academy'); $.Squad.apply(); },
    interview(m) { const a = $.Career.apps()[m.ctx.tid]; if (a) { a.status = '면접 예정'; a.on = $.Store.addDays(Clock.today(), 2); } },
    declineJob(m) { const a = $.Career.apps()[m.ctx.tid]; if (a) a.status = '거절함'; },
    takeJob(m) { Engine.switchTeam($.Schedule.team(m.ctx.tid)); },
  },

  switchTeam(t) {
    const old = $.Roster.team();
    ($.App.state.jobs ||= []).push({ team: old.id, until: Clock.today() });
    $.App.state.teamId = t.id;
    $.App.state.applications = {};
    $.App.state.rel = null; World.rel();
    $.App.state.morale = {};
    $.App.state.squad = {}; $.App.state.clTable = null;   // 성장 기록(App.state.dev)은 리그 전체 선수 것이라 지우지 않는다 // 하부 선수단은 옛 구단에 남는다 (생성 유스는 소속(org)이 있어 그대로 둔다 — 비우면 리그 전체 아카데미가 사라졌다)
    $.Squad.apply();
    $.Contract.grace(t);   // 부임하자마자 계약이 끝나는 선수는 열흘 유예
    Inbox.push({ from: { name: `${t.short} 사무국장`, role: 'board' }, subject: `${t.name} 감독 부임을 환영합니다`, priority: 'urgent', stop: true,
      body: `${t.name} 구단을 대표해 환영 인사를 드립니다.\n\n이사회의 기대는 '${t.boardGoal || '좋은 성적'}'입니다. 선수단과 코칭스태프 소개는 로스터 화면에서 확인해 주십시오.` });
  },
};

// ---------- js/engine.js ----------
export const Proc = {
  el: null,
  newsIdx: 0,

  async open() {
    this.close();
    this.news = await News.items();
    this.newsIdx = 0;
    const el = document.createElement('div');
    el.className = 'proc-back';
    el.innerHTML = `
      <div class="proc">
        <div class="proc-title">처리 중<span class="proc-status"></span></div>
        <div class="proc-grid">
          <div class="proc-left">
            <div class="proc-day"></div>
            <div class="proc-msgs"><h4>수신한 메시지</h4><div class="proc-msg-list"><p class="proc-none">아직 새 메시지가 없습니다</p></div></div>
          </div>
          <div class="proc-right">
            <div class="proc-news"></div>
            <div class="proc-cal"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('on'));
    this.el = el;
    $.$$('.btn-continue').forEach(b => { b.classList.add('busy'); b.dataset.label = b.firstChild.textContent; b.firstChild.textContent = '처리 중 '; b.style.setProperty('--p', '0%'); });
    this.drawDay(null);
    this.drawCal();
  },

  close() {
    $.$$('.btn-continue').forEach(b => { b.classList.remove('busy'); if (b.dataset.label) b.firstChild.textContent = b.dataset.label; });
    if (!this.el) return;
    const el = this.el; this.el = null;
    el.classList.remove('on');
    setTimeout(() => el.remove(), 250);
  },

  status(t) { const s = this.el && $.$('.proc-status', this.el); if (s) s.textContent = ' · ' + t; },

  async day(got, n, reason) {
    if (!this.el) return;
    $.$$('.btn-continue').forEach(b => b.style.setProperty('--p', Math.min(100, n / Engine.MAX_DAYS * 100) + '%'));
    // 뉴스는 날짜가 바뀌면 새로 만들고 하루에 한 건씩 넘긴다
    this.news = await News.items();
    this.newsIdx++;
    this.drawDay(reason);
    this.drawMsgs(got);
    this.drawNews();
    this.drawCal();
  },

  drawDay(reason) {
    const t = $.Roster.team(), d = Clock.today();
    const nm = $.Schedule.next(t.id, d);
    let next;
    if (nm) {
      const o = $.Schedule.opponent(nm, t.id), ev = $.Schedule.eventOf(nm);
      next = `<small>다음 경기</small><span>${$.G.team(o, 'xs')} ${$.UI.esc(o.short)} (${nm.t1 === t.id ? '홈' : '원정'}) · ${$.Fmt.daysBetween(d, nm.t) || '오늘'}${$.Fmt.daysBetween(d, nm.t) ? '일 내' : ''}</span><span class="proc-sub">${$.UI.esc(ev.short || ev.label)}</span>`;
    } else {
      const e = $.Schedule.firstEvent(t.league);
      next = e ? `<small>다음 대회</small><span>${$.UI.esc(e.label)}</span><span class="proc-sub">개막까지 ${$.Fmt.daysBetween(d, e.start)}일 · 일정 발표 전</span>` : '<small>다음 경기</small><span>일정 없음</span>';
    }
    $.$('.proc-day', this.el).innerHTML = `
      <div class="proc-date"><b>${$.Fmt.dayLabel(d)}</b>${reason ? '<i class="proc-stop">멈춤</i>' : '<i class="proc-spin"></i>'}</div>
      <div class="proc-next">${next}</div>
      ${reason ? `<div class="proc-reason">${$.UI.esc(reason)}</div>` : ''}`;
    $.$('.proc-day', this.el).style.setProperty('--c', t.color || '#c8a24a');
  },

  drawMsgs(got) {
    if (!got.length) return;
    const groups = {};
    got.forEach(m => (groups[m.date] = groups[m.date] || []).push(m));
    $.$('.proc-msg-list', this.el).innerHTML = Object.entries(groups).map(([date, ms]) => `
      <div class="proc-msg-day">${$.Fmt.dayLabel(date)}</div>
      ${ms.map(m => `<div class="proc-msg pr-${m.priority}"><span>${$.UI.esc(m.from.name)}</span><b>${$.UI.esc(m.subject)}</b><time>${m.time}</time></div>`).join('')}`).join('');
  },

  drawNews() {
    const list = this.news || [];
    if (!list.length) return;
    const x = list[this.newsIdx % list.length];
    const hit = x.pid && $.Player.find(x.pid);
    const team = hit ? hit.t : $.Roster.team();
    $.$('.proc-news', this.el).innerHTML = `
      <div class="proc-news-img" style="--c:${team.color || '#334'}">${hit && hit.p.photo ? $.G.face(hit.p, 'proc-face') : $.G.team(team, 'xl')}</div>
      <div class="proc-news-txt"><span class="nw-tag ${x.cat}">${News.CATS[x.cat]}</span>
        <b>${$.UI.esc(x.title)}</b><p>${$.UI.esc(x.body)}</p>
        <small>${$.Fmt.dayLabel(x.date)} · ${$.UI.esc(team.name)}</small></div>`;
    const n = $.$('.proc-news', this.el);
    n.classList.remove('flip'); void n.offsetWidth; n.classList.add('flip');
  },

  drawCal() {
    const t = $.Roster.team(), d = Clock.today();
    const days = $.Portal.week(d, t, 2);
    $.$('.proc-cal', this.el).innerHTML = `
      <h4>${Clock.year(d)} 달력</h4>
      <div class="proc-cal-grid">${$.Fmt.DOW.slice(1).concat('일').map(w => `<span class="proc-dow">${w}</span>`).join('')}
        ${days.map(x => `<div class="proc-cell ${x.date === d ? 'today' : x.date < d ? 'past' : ''}">
          <span>${+x.date.slice(8) === 1 || x === days[0] ? `${+x.date.slice(5, 7)}월 ` : ''}${+x.date.slice(8)}</span>
          <div>${x.events.map(e => `<i class="ev ev-${e.type}" title="${$.UI.esc(e.label)}">${$.Icons.event[e.type] || ''}</i>`).join('')}</div>
          ${x.events.filter(e => e.type !== 'training').map(e => `<small>${$.UI.esc(e.label)}</small>`).join('')}
        </div>`).join('')}</div>`;
  },
};

// ---------- js/engine.js ----------
export const Events = {
  defs: null,
  MEDIA: ['협곡일보', 'e스포츠 투데이', '게임인사이트', '롤포커스', '스포츠 아레나'],   // 가상 매체 (실제 언론사 이름으로 기사를 지어내지 않는다)

  async load() {
    if (this.defs) return this.defs;
    try { this.defs = (await fetch('data/events.json').then(r => r.json())).events; }
    catch (e) { console.warn('[events] 로드 실패', e); this.defs = []; }
    return this.defs;
  },

  stove(d) { return $.Schedule.events.some(e => e.kind === 'stove' && e.start <= d && d <= e.end); },
  matchOn(d) { const t = $.Roster.team(); return $.Schedule.matches.some(m => (m.t1 === t.id || m.t2 === t.id) && m.t.slice(0, 10) === d); },

  COND: {
    stove: d => Events.stove(d),
    season: d => !Events.stove(d),
    noMatch: d => !Events.matchOn(d) && !Events.matchOn($.Store.addDays(d, 1)),
    hasExpiring: () => $.Roster.team().players.some(p => { const x = $.Player.days(p); return x != null && x >= 0 && x <= 30; }),
    hasSub: () => $.Roster.team().players.some(p => p.sub),
    boardLow: () => World.rel().board < 45,
  },

  PICK: {
    player: (r, t) => t.players.filter(p => !p.sub),
    expiring: (r, t) => t.players.filter(p => { const x = $.Player.days(p); return x != null && x >= 0 && x <= 30; }),
    sub: (r, t) => t.players.filter(p => p.sub),
    star: (r, t) => [...t.players.filter(p => !p.sub)].sort((a, b) => $.Player.value(b, t) - $.Player.value(a, t)).slice(0, 2),
  },

  ctx(def, today) {
    const t = $.Roster.team(), r = s => Engine.rnd(def.id + s);
    const pick = arr => arr[Math.floor(r(arr.length + '') * arr.length)];
    const ctx = {
      myTeam: t.name, myShort: t.short, season: $.Schedule.season(), media: pick(this.MEDIA),
      coach: ((t.staff || [])[1] || (t.staff || [])[0] || {}).name || '코치', ledger: def.ledger,
    };
    if (def.pick) {
      const p = pick(this.PICK[def.pick](r, t));
      if (!p) return null;
      Object.assign(ctx, { pid: p.id, player: p.name, role: $.G.ROLE_KO[p.role] });
    }
    if (def.team) {
      const o = pick($.App.db.teams.filter(x => x.league === t.league && x.id !== t.id));
      Object.assign(ctx, { tid: o.id, team: o.name, teamShort: o.short, on: $.Store.addDays(today, 1 + Math.floor(r('on') * 3)) });
      ctx.onLabel = $.Fmt.dayLabel(ctx.on);
    }
    return ctx;
  },

  // {player}이(가) · {team}과(와) 처럼 빈칸 뒤 조사는 채운 말에 맞춘다
  fill(s, ctx) {
    const P = { '이(가)': ['이', '가'], '을(를)': ['을', '를'], '은(는)': ['은', '는'], '과(와)': ['과', '와'], '(으)로': ['으로', '로'] };
    return String(s).replace(/\{(\w+)\}(이\(가\)|을\(를\)|은\(는\)|과\(와\)|\(으\)로)?/g, (m, k, j) => !(k in ctx) ? m : j ? $.Sim.josa(ctx[k], ...P[j]) : ctx[k]);
  },

  // 하루에 무작위 이벤트는 최대 하나
  run(today) {
    if ($.App.state.unemployed) return;                             // 무직이면 구단 이벤트는 오지 않는다
    if (!this.defs) { this.load(); return; }                     // 이벤트 목록을 아직 못 읽었으면 오늘은 건너뛴다
    const last = ($.App.state.evLast ||= {});
    const FZ = typeof $.Fantasy !== 'undefined' && $.Fantasy.on(), FZ_OFF = ['player-contract-talk', 'board-checkin', 'rumor-poach'];   // 판타지: 계약 · 이사회 · 영입설 이벤트 없음
    const ok = this.defs.filter(d => !(FZ && FZ_OFF.includes(d.id)) && (d.cond || []).every(c => this.COND[c](today))
      && (!d.once || !last[d.id]) && (!last[d.id] || $.Fmt.daysBetween(last[d.id], today) >= (d.cooldown || 14)));
    for (const def of ok) {
      if (Engine.rnd(def.id) >= def.chance) continue;
      const ctx = this.ctx(def, today);
      if (!ctx) continue;
      last[def.id] = today;
      const f = s => this.fill(s, ctx);
      Inbox.push({
        from: { name: f(def.from.name), role: def.from.role }, subject: f(def.subject), body: f(def.body),
        priority: def.priority || 'normal', link: def.link, required: def.required, ctx, ev: def.id,
        choices: def.choices && def.choices.map(c => ({ ...c, label: f(c.label), arg: c.arg === '$team' ? { team: ctx.tid, on: ctx.on } : c.arg })),
      });
      return;
    }
  },
};

// ---------- js/engine.js ----------
export const KEEP_ACTS = ['optExercise', 'optDecline', 'negSign', 'interview', 'declineJob', 'takeJob', 'mgrExtend', 'mgrSign', 'mgrRenew', 'mgrLeave'];

// ---------- js/results.js ----------
export const CompResults = {
  league: null, eventId: null, status: 'done', teamId: 'all',

  rec(m) { return ($.App.state.season || {})[m.id]; },
  leagueOf(m) { return m.league === 'INTL' ? 'INTL' : m.league; },
  events(league) {
    const Y = $.Schedule.season();
    return $.Schedule.events.filter(e => e.league === league && e.kind !== 'stove' && e.kind !== 'event' && (e.year === Y || e.past) && $.Schedule.all.some(m => m.event === e.id))
      .sort((a, b) => a.start.localeCompare(b.start));
  },
  // 기본 대회: 결과가 있는 가장 최근 대회 (없으면 가장 가까운 대회)
  pickEvent(league) {
    const evs = this.events(league); if (!evs.length) return null;
    const played = evs.filter(e => $.Schedule.all.some(m => m.event === e.id && this.rec(m)));
    return (played[played.length - 1] || evs.find(e => e.end >= Clock.today()) || evs[0]).id;
  },
  // 이변: 전력(주전 OVR 등) 차이가 3 이상 나는 약팀이 이겼을 때
  upset(m) {
    const r = this.rec(m); if (!r) return false;
    const w = r.w === 1 ? r.t1 : r.t2, l = r.w === 1 ? r.t2 : r.t1;
    try { return $.Season.pw(l) - $.Season.pw(w) >= 3; } catch (e) { return false; }
  },
  team(id, cls, win) {
    const t = $.Schedule.team(id);
    if (!t) return `<span class="fx-team tbd ${cls}"><i class="fx-tbd">?</i><b>미정</b></span>`;
    return `<span class="fx-team ${cls} ${win === true ? 'cr-win' : win === false ? 'cr-lose' : ''}">${$.G.team(t, 'xs')}<b>${$.UI.esc(t.short)}</b></span>`;
  },

  async render(el) {
    el.innerHTML = '<div class="placeholder-view"><p>대회 결과를 불러오는 중…</p></div>';
    await $.Portal.ready; await $.Schedule.load(); await $.Champions.load();
    const my = $.Roster.team();
    this.league ||= my.league;
    const evs = this.events(this.league);
    if (!evs.some(e => e.id === this.eventId)) this.eventId = this.pickEvent(this.league);
    const teams = $.App.db.teams.filter(t => this.league === 'INTL' ? $.Schedule.all.some(m => m.event === this.eventId && (m.t1 === t.id || m.t2 === t.id)) : t.league === this.league).sort((a, b) => a.short.localeCompare(b.short));
    if (this.teamId !== 'all' && !teams.some(t => t.id === this.teamId)) this.teamId = 'all';
    el.innerHTML = `
      <div class="fx-page">
        <div class="fx-main">
          <div class="card rs-head">
            <div class="rs-title"><h2>대회 결과 <small>${$.Schedule.season()} 시즌</small></h2>
              <span>다른 팀 경기까지 모든 결과를 봅니다 · 경기를 누르면 세트별 리포트</span></div>
            <div class="rs-stats cr-sum"></div>
          </div>
          <div class="ch-bar">
            <div class="seg cr-lg">${['LCK', 'LPL', 'LEC', 'LCS', 'INTL'].map(l => `<button class="${this.league === l ? 'on' : ''}" data-l="${l}">${l === 'INTL' ? '국제대회' : l}</button>`).join('')}</div>
            <select class="ch-sort cr-ev">${evs.map(e => `<option value="${e.id}" ${this.eventId === e.id ? 'selected' : ''}>${$.UI.esc(e.label)}</option>`).join('') || '<option>대회 없음</option>'}</select>
            <select class="ch-sort cr-tm"><option value="all">모든 팀</option>${teams.map(t => `<option value="${t.id}" ${this.teamId === t.id ? 'selected' : ''}>${$.UI.esc(t.name)}</option>`).join('')}</select>
            <div class="seg cr-st">${[['done', '결과'], ['next', '예정'], ['all', '전체']].map(([k, n]) => `<button class="${this.status === k ? 'on' : ''}" data-s="${k}">${n}</button>`).join('')}</div>
          </div>
          <div class="fx-list cr-list"></div>
        </div>
        <aside class="card fx-side cr-side"></aside>
      </div>`;
    $.$('.cr-lg', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; this.league = b.dataset.l; this.eventId = null; this.teamId = 'all'; this.render(el); };
    $.$('.cr-ev', el).onchange = e => { this.eventId = e.target.value; this.render(el); };
    $.$('.cr-tm', el).onchange = e => { this.teamId = e.target.value; this.draw(el); };
    $.$('.cr-st', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; this.status = b.dataset.s; $.$$('.cr-st button', el).forEach(x => x.classList.toggle('on', x === b)); this.draw(el); };
    $.$('.cr-list', el).onclick = e => { const r = e.target.closest('[data-mid]'); if (r) { e.stopPropagation(); this.report(r.dataset.mid); } };
    $.$('.cr-side', el).onclick = e => { const r = e.target.closest('[data-mid]'), p = e.target.closest('[data-pid]'); if (r) this.report(r.dataset.mid); else if (p) $.Player.open(p.dataset.pid); };
    this.draw(el);
  },

  draw(el) {
    const my = $.App.state.teamId, all = $.Schedule.all.filter(m => m.event === this.eventId && !m.dead && !m.void);
    let list = all.filter(m => this.teamId === 'all' || m.t1 === this.teamId || m.t2 === this.teamId);
    if (this.status === 'done') list = list.filter(m => this.rec(m));
    if (this.status === 'next') list = list.filter(m => !this.rec(m));
    list.sort((a, b) => this.status === 'done' ? b.t.localeCompare(a.t) || b.order - a.order : a.t.localeCompare(b.t));   // 결과는 최근 경기부터
    const done = all.filter(m => this.rec(m)), ev = $.Schedule.byEvent[this.eventId];
    $.$('.cr-sum', el).innerHTML = `<div><span class="k">치른 경기</span><b>${done.length} / ${all.length}</b></div><div><span class="k">이변</span><b>${done.filter(m => this.upset(m)).length}</b></div><div><span class="k">기간</span><b>${ev ? ev.start.slice(5).replace('-', '.') + '–' + ev.end.slice(5).replace('-', '.') : '-'}</b></div>`;
    let lastMonth = '', lastDay = '';
    $.$('.cr-list', el).innerHTML = list.length ? list.map(m => {
      const r = this.rec(m), ym = m.t.slice(0, 7), day = m.t.slice(0, 10);
      const head = ym !== lastMonth ? `<h3 class="fx-month">${+ym.slice(0, 4)}년 ${+ym.slice(5, 7)}월</h3>` : '';
      const dayCell = day !== lastDay ? `<div class="fx-day"><b>${+day.slice(8)}</b><span>${$.Fmt.dow(day)}</span></div>` : '<div class="fx-day"></div>';
      lastMonth = ym; lastDay = day;
      const t1 = r ? r.t1 : m.t1, t2 = r ? r.t2 : m.t2, w1 = r ? r.w === 1 : null;
      return `${head}
        <div class="fx-row cr-row ${t1 === my || t2 === my ? 'mine' : ''} ${r ? 'played' : ''}" ${r ? `data-mid="${m.id}"` : ''}>
          ${dayCell}
          <span class="fx-time num">${m.t.slice(11, 16)}</span>
          <span class="fx-tab cr-tab">${$.UI.esc($.G.tab(m.tab))}</span>
          <div class="fx-vs">${this.team(t1, 'l', r ? w1 : null)}${r ? `<b class="fx-score">${r.s1} : ${r.s2}</b>` : '<i>vs</i>'}${this.team(t2, 'r', r ? !w1 : null)}</div>
          <span class="fx-bo">Bo${m.bo}</span>
          <span class="cr-tag">${r ? (this.upset(m) ? '<em class="cr-upset">이변</em>' : '') + '<i class="cr-go">리포트 ›</i>' : ''}</span>
        </div>`;
    }).join('') : `<div class="card fx-empty"><b>${this.status === 'done' ? '아직 치른 경기가 없습니다' : '남은 경기가 없습니다'}</b>${ev && !$.Schedule.released(ev) ? `<span>${$.UI.esc(ev.short)} 대진은 ${$.Fmt.dayLabel(ev.pub)}경 발표됩니다.</span>` : ''}</div>`;
    $.$('.cr-side', el).innerHTML = this.side(all, done);
  },

  // 오른쪽: 이 대회 순위(정규 단계) · 이변 · 최다 POG
  side(all, done) {
    const ev = $.Schedule.byEvent[this.eventId]; if (!ev) return '';
    let html = `<h3 class="fx-side-h ev-link" data-ev="${ev.id}" title="대회 페이지 (순위 · 대진표)">${$.UI.esc(ev.label)} ›</h3>`;
    if (ev.kind === 'regular' && ev.league !== 'INTL') {
      const rows = $.Results.table(ev.league, [ev.id]).slice(0, 10), my = $.App.state.teamId;
      html += rows.length ? `<h4>순위</h4><table class="rs-table cr-mini"><tbody>${rows.map((r, i) => `<tr class="${r.t.id === my ? 'mine' : ''}"><td class="num">${i + 1}</td><td><span class="fx-team">${$.G.team(r.t, 'xs')}<b>${$.UI.esc(r.t.short)}</b></span></td><td class="num">${r.w}-${r.l}</td><td class="num ${r.sw - r.sl > 0 ? 'good' : r.sw - r.sl < 0 ? 'bad' : ''}">${r.sw - r.sl > 0 ? '+' : ''}${r.sw - r.sl}</td></tr>`).join('')}</tbody></table>` : '';
    }
    const champ = done.length === all.length && all.length ? (() => { const f = [...all].sort((a, b) => b.t.localeCompare(a.t))[0], r = this.rec(f); return r && /final|결승/i.test(f.tab || '') ? $.Schedule.team(r.w === 1 ? r.t1 : r.t2) : null; })() : null;
    if (champ) html += `<div class="cr-champ">🏆 우승 <span class="fx-team">${$.G.team(champ, 'xs')}<b>${$.UI.esc(champ.name)}</b></span></div>`;
    const ups = done.filter(m => this.upset(m)).sort((a, b) => b.t.localeCompare(a.t)).slice(0, 5);
    html += `<h4>이변 <small>${ups.length ? '' : '없음'}</small></h4>${ups.map(m => { const r = this.rec(m); return `<div class="fx-row compact cr-row played" data-mid="${m.id}"><span class="fx-time num">${m.t.slice(5, 10).replace('-', '.')}</span><div class="fx-vs">${this.team(r.t1, 'l', r.w === 1)}<b class="fx-score">${r.s1} : ${r.s2}</b>${this.team(r.t2, 'r', r.w === 2)}</div></div>`; }).join('')}`;
    const pog = {};
    done.forEach(m => (this.rec(m).games || []).forEach(g => { if (g.mvp) pog[g.mvp] = (pog[g.mvp] || 0) + 1; }));
    const top = Object.entries(pog).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (top.length) html += `<h4>POG 순위</h4>${top.map(([pid, n]) => { const x = $.Player.find(pid); return `<div class="cr-pog" data-pid="${pid}">${x ? $.G.team(x.t, 'xs') : ''}<b>${$.UI.esc(x ? x.p.name : pid)}</b><span class="num">${n}회</span></div>`; }).join('')}`;
    return html;
  },

  // 빠른 시뮬(다른 팀끼리)은 밴픽 기록이 없다: 처음 리포트를 열 때 그 경기 두 팀 코치가 했을 법한 밴픽을 한 번 만들어 둔다
  fillPicks(m, r) {
    if (typeof Draft === 'undefined') return;
    const prev = [];
    r.games.forEach((g, i) => {
      if ((!g.picks || !g.picks.B.length) && g.s && g.s.length === 10 && g.s.every(x => x[1])) { g.picks = { B: g.s.slice(0, 5).map(x => x[1]), R: g.s.slice(5).map(x => x[1]) }; }
      if (!g.picks || !g.picks.B.length) {
        try {
          const series = { key: 'view:' + m.id, bo: m.bo || 1, games: prev.map(x => ({ game: x.game, picks: x.picks, result: {} })) };
          const S = Draft.make({ series, teams: g.teams || { B: r.t1, R: r.t2 }, us: null, official: false });
          Draft.auto(S);
          g.picks = { B: S.picks.B.map(p => p.c), R: S.picks.R.map(p => p.c) }; g.pp = { B: S.picks.B.map(p => p.pid), R: S.picks.R.map(p => p.pid) }; g.gen = 1;
        } catch (e) { g.picks = { B: [], R: [] }; }
      }
      prev.push({ game: i + 1, picks: { B: g.picks.B.map(c => ({ c })), R: g.picks.R.map(c => ({ c })) } });
    });
  },

  report(mid) {
    const m = $.Schedule.all.find(x => x.id === mid), r = m && this.rec(m); if (!r) return;
    this.fillPicks(m, r);
    const t1 = $.Schedule.team(r.t1), t2 = $.Schedule.team(r.t2), ev = $.Schedule.eventOf(m), nm = id => { const x = $.Player.find(id); return x ? x.p.name : '?'; };
    const sets = (r.games || []).map((g, i) => {
      const teams = g.teams || { B: r.t1, R: r.t2 }, k = g.k || { B: 0, R: 0 }, side = s => $.Schedule.team(teams[s]);
      const won = s => teams[s] === g.win;
      const stats = g.s && g.s.length ? g.s : null;
      const lane = s => (g.picks && g.picks[s] || []).map((c, j) => {
        const st = stats && stats.find(x => x[1] === c), pid = !st && g.pp && g.pp[s][j];
        return `<div class="cr-pk">${$.SoloQ.ic(c)}<span>${st ? `<b>${$.UI.esc($.Player.find(st[0]) ? nm(st[0]) : st[6] || '?')}</b><small class="num">${st[2]}/${st[3]}/${st[4]} · CS ${st[5]}${st[7] ? ` · DPM ${Math.round(st[7] / Math.max(1, (g.t || 1800) / 60))}` : ''} · ${$.UI.esc(($.Champions.byId[c] || {}).name || '')}</small>` : `${pid ? `<b>${$.UI.esc(nm(pid))}</b>` : ''}<small>${$.UI.esc(($.Champions.byId[c] || {}).name || '')}</small>`}</span></div>`;
      }).join('');
      return `<div class="cr-set">
        <div class="cr-set-h"><b>${i + 1}세트</b><span class="num">${$.Sim.clock(g.t || 0)}</span><span>POG <b>${$.UI.esc(g.mvp ? nm(g.mvp) : '-')}</b></span></div>
        <div class="cr-set-b">
          <div class="cr-side-col ${won('B') ? 'w' : 'l'}"><div class="cr-sh"><i class="cr-blue">블루</i>${side('B') ? $.G.team(side('B'), 'xs') : ''}<b>${$.UI.esc((side('B') || {}).short || '')}</b><em>${won('B') ? '승' : '패'}</em><span class="num">${k.B}킬</span></div>${lane('B')}</div>
          <div class="cr-side-col ${won('R') ? 'w' : 'l'}"><div class="cr-sh"><i class="cr-red">레드</i>${side('R') ? $.G.team(side('R'), 'xs') : ''}<b>${$.UI.esc((side('R') || {}).short || '')}</b><em>${won('R') ? '승' : '패'}</em><span class="num">${k.R}킬</span></div>${lane('R')}</div>
        </div>
        ${g.gen ? '<small class="cr-note">빠른 시뮬 경기: 세트 결과 · POG만 기록되고, 밴픽은 두 팀 코치 성향으로 정리했습니다 (선수별 KDA 없음)</small>' : ''}
      </div>`;
    }).join('');
    $.UI.modal({
      title: `<div class="cr-mh"><b>${$.UI.esc(t1.name)}</b><span class="num">${r.s1} : ${r.s2}</span><b>${$.UI.esc(t2.name)}</b></div><small class="cr-msub">${ev ? `<span class="ev-link" data-ev="${ev.id}">${$.UI.esc(ev.label)}</span>` : ''} · ${$.UI.esc($.G.tab(m.tab))} · ${m.t.slice(0, 10).replace(/-/g, '.')} · Bo${m.bo}${this.upset(m) ? ' · <em class="cr-upset">이변</em>' : ''}</small>`,
      body: `<div class="cr-report">${sets || '<p class="ms-none">세트 기록이 없습니다.</p>'}</div>`,
    });
  },
};

// ---------- js/locker.js ----------
export const Locker = {
  st() { return $.App.state.locker || null; },
  // Live.finish 에서: 방금 세트를 요약해 두고 라커룸으로
  open(S, g) { this.prepare(S, g); $.Router.go('match-locker'); },
  // 세트가 끝나자마자 회의 내용을 만들어 저장한다 (이미 만든 세트면 그대로 둔다)
  prepare(S, g) {
    const cur = this.st(); if (cur && cur.key === S.series.key && cur.game === S.game) return;
    const us = S.teams.B === $.App.state.teamId ? 'B' : 'R', them = us === 'B' ? 'R' : 'B', won = g.over.win === us;
    const rate = p => Math.round(Math.max(3, Math.min(10, $.Season.rating(p.k, p.d, p.a, p.side === g.over.win, g.over.mvp === p))) * 10) / 10;
    const pl = g.pl.map(p => ({ id: p.p.id, name: p.name, role: p.role, side: p.side, c: p.c, k: p.k, d: p.d, a: p.a, gold: Math.round(p.gold), r: rate(p) }));
    const lane = r => { const a = pl.find(x => x.side === us && x.role === r), b = pl.find(x => x.side === them && x.role === r); return a && b ? a.gold - b.gold : 0; };
    const early = s => g.kills.filter(x => x.t < 900 && x.k.side === s).length;
    const ojg = g.pl.find(p => p.side === them && p.role === 'JGL');
    // 상대 정글이 초반(15분 전)에 킬을 낸 라인
    const gankLanes = {}; g.kills.filter(x => x.t < 900 && x.k === ojg).forEach(x => { const l = ['top', 'mid', 'bot'].sort((a, b) => $.Sim.distLane(x.at, a) - $.Sim.distLane(x.at, b))[0]; gankLanes[l] = (gankLanes[l] || 0) + 1; });
    // 누가 15분 전에 잘렸나 · 누구에게 가장 많이 당했나 · 퍼스트 블러드 · 큰 오브젝트
    const early15 = {}, byKiller = {}; g.kills.forEach(x => { if (x.v.side === us) { if (x.t < 900) early15[x.v.p.id] = (early15[x.v.p.id] || 0) + 1; byKiller[x.k.p.id] = (byKiller[x.k.p.id] || 0) + 1; } });
    const nem = Object.entries(byKiller).sort((a, b) => b[1] - a[1])[0];
    const fb = g.kills[0] ? { side: g.kills[0].k.side === us ? 'us' : 'them', t: g.kills[0].t, v: g.kills[0].v.p.id } : null;
    const soul = g.side[us].drag.length >= 4 ? 'us' : g.side[them].drag.length >= 4 ? 'them' : null;
    $.App.state.locker = {
      early15, nemesis: nem ? { id: nem[0], n: nem[1] } : null, fb, soul, elder: { us: g.side[us].elder || 0, them: g.side[them].elder || 0 },
      key: S.series.key, game: S.game, us, them, won, t: g.t, kills: { us: g.side[us].kills, them: g.side[them].kills },
      drag: { us: g.side[us].drag.length, them: g.side[them].drag.length }, baron: { us: g.side[us].baron, them: g.side[them].baron }, towers: { us: g.side[them].down, them: g.side[us].down },
      lanes: Object.fromEntries($.G.ROLES.map(r => [r, lane(r)])), early: { us: early(us), them: early(them) }, gankLanes, pl,
      oppTeam: Draft.side(S, them).id, mode: S.mode, bo: S.series.bo, scrim: S.scrim || null, official: !!S.official,
      step: 0, log: [], picks: {},
    };
  },
  coach() { const t = $.Roster.team(); return ((t.staff || [])[1] || (t.staff || [])[0] || { name: '코치' }); },
  // 선수 성격: 침착함(멘탈) · 야망(숨은) · 특성
  mind(pid) {
    const hit = $.Player.find(pid), p = hit ? hit.p : {}, a = p.attributes || {}, tr = (typeof $.Traits !== 'undefined' ? $.Traits.of(pid) : []).map(t => t.id);
    return { calm: (a.mental || {}).composure || 12, amb: (a.hidden || {}).ambition || 11, vet: tr.includes('veteran') || (p.age || 20) >= 26, iron: tr.includes('iron-mind'), wild: tr.includes('dice') || tr.includes('killer'), young: (p.age || 20) <= 20, p };
  },
  laneOf: { TOP: 'top', JGL: 'jgl', MID: 'mid', BOT: 'bot', SUP: 'bot' },
  laneKo: { top: '탑', mid: '미드', bot: '바텀', jgl: '정글', fight: '한타' },

  // 회의 대본: [말하는 사람, 문장] 과 선택 주제
  // 코치는 경기 기록에서 결정적인 원인 하나와 고칠 점을, 선수는 자기 포지션 시점에서 말한다. 다음 세트 계획은 근거가 붙은 안 중에서 고른다.
  LANE_ROLE: { TOP: 'top', MID: 'mid', BOT: 'bot' },
  script(L) {
    const mine = L.pl.filter(x => x.side === L.us), theirs = L.pl.filter(x => x.side === L.them);
    const worst = mine.slice().sort((a, b) => a.r - b.r)[0], best = mine.slice().sort((a, b) => b.r - a.r)[0], star = theirs.slice().sort((a, b) => b.r - a.r)[0];
    const opp = $.Schedule.team(L.oppTeam), cn = id => ($.Champions.byId[id] || {}).name || id, nameOf = id => (L.pl.find(x => x.id === id) || {}).name || '';
    const vs = r => theirs.find(x => x.role === r), lanes = ['TOP', 'MID', 'BOT'].map(r => [r, L.lanes[r] || 0]).sort((a, b) => a[1] - b[1]);
    const lost = lanes[0], ahead = lanes[2], k = v => (Math.abs(v) / 1000).toFixed(1) + 'K';
    const fed = Object.entries(L.early15 || {}).sort((a, b) => b[1] - a[1])[0];
    const gl = Object.entries(L.gankLanes || {}).sort((a, b) => b[1] - a[1])[0];
    const say = [];
    // 1. 코치: 결정적 원인 + 고칠 점
    const reasons = [];
    if (L.won) {
      if (L.soul === 'us') reasons.push([4, `드래곤 영혼까지 가져간 게 결정적이었습니다.`]);
      if (L.baron.us > L.baron.them) reasons.push([3, `바론을 ${L.baron.us}번 챙기면서 굳혔고요.`]);
      if (ahead[1] > 1500) reasons.push([3 + ahead[1] / 2000, `${$.G.ROLE_KO[ahead[0]]} 라인에서 ${k(ahead[1])} 앞선 게 끝까지 이어졌습니다.`]);
      if (L.early.us >= L.early.them + 3) reasons.push([3, `15분 전 교전에서 ${L.early.us}:${$.Sim.josa(L.early.them, '으로', '로')} 주도권을 잡았습니다.`]);
      reasons.push([1, `한타 집중력이 좋았습니다.`]);
    } else {
      if (fed && fed[1] >= 3) reasons.push([2 + fed[1], `${nameOf(fed[0])} 선수가 15분 전에만 ${fed[1]}번 잘렸어요. 거기서 흐름이 넘어갔습니다.`]);
      if (lost[1] < -1500) reasons.push([2 + -lost[1] / 2000, `${$.G.ROLE_KO[lost[0]]} 맞대결에서 골드가 ${k(lost[1])} 벌어졌습니다${vs(lost[0]) ? ` — ${cn(vs(lost[0]).c)} 상대가 버거웠어요` : ''}.`]);
      if (L.soul === 'them') reasons.push([4, `드래곤 영혼을 내준 뒤로 한타가 안 됐습니다.`]);
      else if (L.drag.them >= L.drag.us + 2) reasons.push([3, `드래곤을 ${L.drag.them}:${$.Sim.josa(L.drag.us, '으로', '로')} 내줬어요. 오브젝트 앞 시야가 없었습니다.`]);
      if (L.baron.them > L.baron.us) reasons.push([2.5, `바론을 내주면서 사실상 끝났습니다.`]);
      reasons.push([1, `한타에서 앞라인이 먼저 무너졌습니다.`]);
    }
    reasons.sort((a, b) => b[0] - a[0]);
    say.push(['coach', `${L.game}${L.scrim ? '판' : '세트'} ${L.won ? '가져왔습니다' : '내줬습니다'}. 킬은 ${L.kills.us} 대 ${$.Sim.josa(String(L.kills.them), '이었고요', '였고요')}. ${reasons[0][1]}`]);
    if (reasons[1] && reasons[1][0] > 1) say.push(['coach', reasons[1][1]]);
    if (L.nemesis && L.nemesis.n >= 4) say.push(['coach', `상대 ${nameOf(L.nemesis.id)}에게만 ${L.nemesis.n}번 잡혔습니다. 저 ${$.Sim.josa(cn((L.pl.find(x => x.id === L.nemesis.id) || {}).c), '을', '를')} 막을 방법이 필요해요.`]);
    else if (gl && gl[1] >= 2) say.push(['coach', `상대 정글이 초반에 ${this.laneKo[gl[0]]} 쪽만 ${gl[1]}번 왔습니다. 동선을 읽고 대비해야 합니다.`]);
    // 2. 선수: 자기 포지션 시점
    const line = (p, good) => {
      const m = this.mind(p.id), lr = this.LANE_ROLE[p.role], d = L.lanes[p.role] || 0, o = vs(p.role), died = (L.early15 || {})[p.id] || 0;
      if (good) {
        if (p.role === 'JGL') return `초반 동선이 잘 맞았어요. 다음 판도 ${gl ? '같은 쪽' : '라인 상황 보고'} 먼저 풀게요.`;
        if (p.role === 'SUP') return '시야는 제가 계속 잡을게요. 들어갈 때 콜만 주세요.';
        return d > 1000 ? `${$.Sim.josa(cn(p.c), '으로', '로')} 라인전 이겼어요. ${m.amb >= 14 ? '다음 판도 저한테 몰아주세요.' : '이쪽은 걱정 안 하셔도 돼요.'}` : '한타 각이 잘 보였어요. 하던 대로 가면 될 것 같아요.';
      }
      if (p.role === 'JGL') return died >= 2 ? '제가 동선 들켜서 계속 먼저 잡혔어요. 시야부터 잡고 움직일게요.' : '오브젝트 앞에서 제가 판단이 늦었어요. 다음엔 먼저 자리 잡을게요.';
      if (p.role === 'SUP') return died >= 2 ? '와드 박다가 너무 많이 잘렸어요. 혼자 깊게 안 들어갈게요.' : '로밍 타이밍이 계속 엇갈렸어요. 바텀에 더 붙어 있을게요.';
      if (m.calm <= 9 && died >= 3) return '죄송해요… 제가 너무 많이 말렸어요.';
      if (d < -1000 && o) return `${cn(o.c)} 상대로 라인전이 생각보다 힘들어요.${gl && gl[0] === lr ? ' 상대 정글까지 오니까 버티기가 어려웠어요.' : ''}`;
      return m.wild ? '그 싸움은 될 줄 알았는데… 다음엔 제가 풀어 볼게요.' : '한타에서 제 자리를 못 잡았어요. 다음엔 집중할게요.';
    };
    if (best.r >= 7) say.push([best.id, line(best, true)]);
    if (worst.id !== best.id && worst.r < 6) say.push([worst.id, line(worst, false)]);
    if (star && star.r >= 7.5) { const me = mine.find(x => x.role === star.role); if (me && me.id !== worst.id) say.push([me.id, `${opp.short} ${star.name}의 ${$.Sim.josa(cn(star.c), '이', '가')} 오늘 제일 위험했어요. 다음 판엔 꼭 대비해야 해요.`]); }
    // 3. 주제
    const topics = [];
    if (worst.r < 5.6 && worst.id !== best.id) topics.push({ id: 'talk', pid: worst.id, ask: `${worst.name}에게 한마디 하시겠습니까?`, opts: [['enc', '격려한다', `${worst.name}, 괜찮아. 한 판 졌다고 네 실력이 어디 가는 거 아니야. 네 플레이 해.`], ['firm', '강하게 말한다', `${worst.name}, 이렇게 하면 다음 판 장담 못 한다. 정신 차려.`], ['calm', '무리하지 말라고 한다', `${worst.name}, 지금은 뭐 하려고 하지 마. 기본만 하자. 보여줄 건 더 큰 무대에서 보여줘.`], ['none', '넘어간다', '(아무 말 없이 다음으로 넘어간다)']] });
    else if (best.r >= 8.2) topics.push({ id: 'praise', pid: best.id, ask: `${$.Sim.josa(best.name, '이', '가')} 경기를 지배했습니다.`, opts: [['praise', '칭찬한다', `${best.name}, 좋았어. 다음 판도 그 감 그대로.`], ['steady', '들뜨지 말라고 한다', `${best.name}, 잘했는데 아직 안 끝났다. 들뜨지 말자.`], ['none', '넘어간다', '(고개만 끄덕인다)']] });
    // 다음 세트 계획: 근거가 붙은 안 (밴 방향 + 공략 라인을 한 번에)
    const plans = [];
    if (star && star.r >= 7) plans.push(['star', `${star.name} 묶기`, `상대 에이스 ${star.name}(${$.G.ROLE_KO[star.role]}) 쪽 챔피언을 밴으로 묶습니다.`, star.role, null, `밴은 ${star.name} 쪽으로 간다. 그 선수 손에 맞는 챔피언은 다 빼.`]);
    if (ahead[1] > 800) plans.push(['ahead', `${$.G.ROLE_KO[ahead[0]]} 몰아주기`, `이긴 ${$.G.ROLE_KO[ahead[0]]} 라인(+${k(ahead[1])})에 정글 동선을 몰아 더 굴립니다.`, ahead[0], this.LANE_ROLE[ahead[0]], `${$.Sim.josa($.G.ROLE_KO[ahead[0]], '이', '가')} 이기고 있으니 거기를 더 키운다. 정글은 그쪽으로.`]);
    if (lost[1] < -800) plans.push(['help', `${$.G.ROLE_KO[lost[0]]} 지원`, `밀린 ${$.G.ROLE_KO[lost[0]]}(${k(lost[1])} 열세)를 정글이 받쳐 주고, 상대 그 라인 챔피언을 밴합니다.`, lost[0], this.LANE_ROLE[lost[0]], `${$.Sim.josa($.G.ROLE_KO[lost[0]], '을', '를')} 살린다. 밴은 그쪽 상대 챔피언, 정글은 초반에 거기부터.`]);
    if (L.drag.them >= L.drag.us + 2 || L.soul === 'them') plans.push(['drag', '드래곤 싸움 준비', '바텀 주도권을 잡고 드래곤 앞 시야를 먼저 잡습니다.', 'BOT', 'bot', '이번엔 드래곤을 안 준다. 바텀부터 이기고 시야 먼저.']);
    const rec = plans.find(p => p[0] === (L.won ? 'ahead' : 'help')) || plans[0];
    if (plans.length) topics.push({ id: 'plan', ask: `다음 세트 어떻게 갈까요?${rec ? ` 저는 '${rec[1]}' 쪽이 좋아 보입니다.` : ''}`, rec: rec && rec[0], plans,
      opts: [...plans.map(p => [p[0], p[1], p[5]]), ['none', '코치에게 맡긴다', '밴과 동선은 코치 판단대로 가자.']] });
    if (!L.won && !L.scrim) topics.push({ id: 'side', ask: '진영은 우리가 고릅니다.', opts: [['B', '블루', '블루로 가자. 첫 픽 가져간다.'], ['R', '레드', '레드로 가자. 마지막 픽으로 받아친다.']] });
    return { say, topics };
  },

  // 선수의 대답과 효과 (숫자는 보이지 않는다)
  react(pid, tone) {
    const m = this.mind(pid), name = m.p.name || '선수';
    // 효과: 다음 세트 OVR 보정 · 사기
    let v = 0, line = '';
    if (tone === 'enc') { v = m.calm <= 11 || m.young ? 2 : 1; line = m.calm <= 11 ? '...네. 감사합니다. 다음 판은 제대로 할게요.' : '네, 알겠습니다.'; }
    else if (tone === 'firm') { const good = m.iron || m.amb >= 14 || m.vet; v = good ? 2 : m.calm <= 9 ? -2 : 0; line = good ? '알겠습니다. 다음 판 보여드릴게요.' : m.calm <= 9 ? '...네.' : '네. 집중하겠습니다.'; }
    else if (tone === 'calm') { v = m.wild ? 2 : m.calm <= 10 ? 1 : 0; line = m.wild ? '...알겠어요. 무리 안 할게요.' : '네, 기본부터 할게요.'; }
    else if (tone === 'praise') { v = m.amb >= 15 && !m.vet ? 0 : 1; line = m.amb >= 15 ? '당연하죠. 이번 판도 캐리할게요.' : '감사합니다! 계속 이렇게 갈게요.'; }
    else if (tone === 'steady') { v = m.vet || m.calm >= 13 ? 1 : 0; line = m.vet ? '네, 아직 한 판 남았죠.' : '네... 알겠습니다.'; }
    return { v, line, name };
  },

  // ---------- 화면 ----------
  async render(el) {
    el.innerHTML = '<div class="placeholder-view"><p>라커룸 준비 중…</p></div>';
    await Promise.all([$.Portal.ready, $.Champions.load(), $.Mastery.load()]);   // 새로고침 직후 라커룸으로 바로 올 수 있다
    const L = this.st();
    if (!L) { if ($.MatchLock.on()) return $.Router.go('match-draft'); el.innerHTML = `<div class="cr-page">${$.Career.head('라커룸', '경기 전 라커룸 토크가 없습니다.')}</div>`; return; }
    this.el = el; L.sc ||= this.script(L);
    const my = $.Roster.team(), opp = $.Schedule.team(L.oppTeam);
    el.innerHTML = `<div class="lk-wrap">
      <div class="lk-head">${$.G.team(my, 'sm')}<div><b>라커룸</b><small>${$.UI.esc(my.short)} vs ${$.UI.esc(opp.short)} · ${L.game}세트 ${L.won ? '승리' : '패배'} 후</small></div><button class="btn-ghost lk-skip">코치에게 맡기고 다음 세트</button></div>
      <div class="lk-chat"></div>
      <div class="lk-opts"></div>
    </div>`;
    $.$('.lk-skip', el).onclick = () => this.finish(true);
    this.chat = $.$('.lk-chat', el); this.opts = $.$('.lk-opts', el);
    // 이미 지난 대화는 그대로 다시 그린다
    L.log.forEach(x => this.bubble(x, false));
    this.run();
  },
  face(who) {
    if (who === 'me') { const m = $.App.state.manager || {}; return `<div class="lk-av me">${(m.avatar || m.photo) && typeof $.Faces !== 'undefined' ? $.Faces.manager(m) : '감'}</div>`; }
    if (who === 'coach') { const c = this.coach(); return c.photo ? $.G.face(c, 'lk-av') : '<div class="lk-av">코</div>'; }
    const hit = $.Player.find(who); return hit ? $.G.face(hit.p, 'lk-av') : '<div class="lk-av">?</div>';
  },
  nameOf(who) { if (who === 'me') return '감독'; if (who === 'coach') return `${this.coach().name} 코치`; const hit = $.Player.find(who); return hit ? hit.p.name : ''; },
  bubble(x, anim = true) {
    const d = document.createElement('div'); d.className = `lk-msg ${x.who === 'me' ? 'me' : ''} ${anim ? 'new' : ''}`;
    d.innerHTML = `${this.face(x.who)}<div><small>${$.UI.esc(this.nameOf(x.who))}</small><p>${$.UI.esc(x.text)}</p></div>`;
    this.chat.appendChild(d); this.chat.scrollTop = this.chat.scrollHeight;
  },
  push(who, text) { const L = this.st(); if (!L) return; const x = { who, text }; L.log.push(x); this.bubble(x); },
  // 대본을 한 줄씩 (타이핑하듯 약간의 간격)
  async run() {
    const L = this.st(), el = this.el;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const gone = () => this.st() !== L || !document.body.contains(el);   // 회의를 건너뛰었거나 화면을 떠났다
    while (L.step < L.sc.say.length) {
      if (gone()) return;
      await wait(L.log.length ? 650 : 250);
      if (gone()) return;
      const [who, text] = L.sc.say[L.step]; L.step++; this.push(who, text);
    }
    const ti = L.step - L.sc.say.length, tp = L.sc.topics[ti];
    if (!tp) return this.end();
    await wait(500); if (gone()) return;
    if (!L.asked || L.asked !== tp.id) { this.push('coach', tp.ask); L.asked = tp.id; }
    this.opts.innerHTML = tp.opts.map(o => `<button class="${o[0] === tp.rec ? 'btn-primary' : 'btn-ghost'}" data-v="${o[0]}">${$.UI.esc(o[1])}</button>`).join('');
    this.opts.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return;
      this.opts.innerHTML = ''; this.opts.onclick = null;
      this.choose(tp, b.dataset.v);
      L.step++; await wait(400); this.run();
    };
  },
  choose(tp, v) {
    const L = this.st(), o = tp.opts.find(x => x[0] === v);
    this.push('me', o[2]); L.picks[tp.id] = v;
    if ((tp.id === 'talk' || tp.id === 'praise') && v !== 'none') {
      const r = this.react(tp.pid, v); (L.boost ||= {})[tp.pid] = r.v;
      const mor = World.morale(); mor[tp.pid] = (mor[tp.pid] || 0) + Math.sign(r.v);
      if (typeof $.Rel !== 'undefined') $.Rel.add(tp.pid, Math.sign(r.v) * 2, `라커룸: ${o[1]}`);
      setTimeout(() => this.push(tp.pid, r.line), 450);
    }
    if (tp.id === 'plan' && v !== 'none') {
      const p = tp.plans.find(x => x[0] === v); L.picks.ban = p[3]; L.picks.focus = p[4] || 'none';
      setTimeout(() => this.push('coach', `알겠습니다. 밴은 상대 ${$.G.ROLE_KO[p[3]]} 쪽 위주로${p[4] ? `, 정글 동선은 ${this.laneKo[p[4]]} 쪽부터` : ''} 준비하겠습니다.`), 450);
      const jg = L.pl.find(x => x.side === L.us && x.role === 'JGL'); if (jg && p[4]) setTimeout(() => this.push(jg.id, `네, ${this.laneKo[p[4]]} 쪽 먼저 볼게요.`), 900);
    }
  },
  end() {
    const L = this.st();
    this.push('coach', `좋습니다. ${L.game + 1}${L.scrim ? '판' : '세트'} 밴픽 들어가겠습니다.`);
    this.opts.innerHTML = `<button class="btn-primary lk-go">${L.game + 1}${L.scrim ? '판' : '세트'} 밴픽으로 →</button>`;
    $.$('.lk-go', this.opts).onclick = () => this.finish(false);
  },
  // 다음 세트로: 선택을 시리즈에 남기고 밴픽 시작
  finish(skip) {
    const L = this.st(); if (!L) return;
    const S = $.App.state.draft; if (!S || S.series.key !== L.key) { $.App.state.locker = null; $.Router.go('portal-overview'); return; }
    if (skip) { const sc = L.sc || this.script(L), tp = sc.topics.find(x => x.id === 'plan'); if (tp && L.picks.ban == null) { const p = tp.plans.find(x => x[0] === tp.rec); if (p) { L.picks.ban = p[3]; L.picks.focus = p[4] || 'none'; } } }
    const series = S.series;
    series.plan = { banRole: L.picks.ban && L.picks.ban !== 'none' ? L.picks.ban : null, focus: L.picks.focus && L.picks.focus !== 'none' ? L.picks.focus : null };
    series.boost = L.boost || {};
    // 상대: 우리 쪽에서 가장 잘한 선수의 포지션을 묶으러 온다
    const best = L.pl.filter(x => x.side === L.us).sort((a, b) => b.r - a.r)[0];
    series.oppPlan = { banRole: best ? best.role : null, focus: null };
    const side = L.picks.side || (L.scrim ? (L.game % 2 ? 'R' : 'B') : L.won ? 'R' : 'B');
    $.App.state.locker = null;
    Draft.start({ opp: L.oppTeam, side, mode: L.mode, bo: L.bo, key: L.official ? L.key : null, continueSeries: true });
    $.Router.go('match-draft');
  },
};

// js/clock.js 자리
export function install1() {

}
// js/draft.js 자리
export function install2() {
$.Views['match-draft'] = el => Draft.render(el);
}
// js/news.js 자리
export function install3() {
$.Views['portal-news'] = el => News.render(el);
$.Views['portal-messages'] = el => News.messages(el);


// 다른 화면으로 가면 열어 둔 기사는 닫는다 (뉴스 탭을 다시 누르면 목록부터)
$.Router.onRoute(r => { if (r !== 'portal-news') News.open = null; });
}
// js/engine.js 자리
export function install4() {
Engine.on(today => {
  // 생일: 나이 갱신 (1군·2군·아카데미·스태프·FA 모두)
  const md = today.slice(5);
  $.Player.all().forEach(({ p }) => { if (p.birthdate && p.birthdate.slice(5) === md) p.age = $.Data.ageOn(p.birthdate, today); });
});

Engine.on(today => {
  // 대회 일정 발표 · 개막 · 스토브리그 개장
  const t = $.Roster.team();
  let reason = null;
  $.Schedule.eventsFor(t.league).filter(e => !e.past).forEach(e => {
    if (e.kind !== 'stove' && e.pub <= today && e.start > today && Engine.once('pub:' + e.id)) {
      const mine = $.Schedule.matches.filter(m => m.event === e.id && (m.t1 === t.id || m.t2 === t.id));
      const first = mine.sort((a, b) => a.t.localeCompare(b.t))[0];
      Inbox.push({ from: { name: `${e.league === 'ALL' ? '대회' : e.league} 운영사무국`, role: 'media' }, subject: `${e.label} 대진·일정 발표`, priority: 'normal', stop: true, link: 'portal-fixtures',
        body: `${e.label} 대진과 경기 일정이 공개됐습니다.\n\n${first ? `${t.short}의 첫 경기는 ${$.Fmt.dateTime(first.t)} ${$.Schedule.team($.Schedule.opponent(first, t.id).id).name}전입니다.` : '대진은 경기 일정 화면에서 확인할 수 있습니다.'}` });
    }
    if (e.start === today && Engine.once('start:' + e.id)) {
      Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: e.kind === 'stove' ? `${e.label} 개장` : `${e.label} 개막`, priority: 'normal', stop: true, link: e.kind === 'stove' ? 'recruit-fa' : 'portal-fixtures',
        body: e.kind === 'stove' ? '계약이 끝난 선수들과 자유롭게 협상할 수 있습니다. FA 시장을 확인해 주십시오.' : `오늘 ${$.Sim.josa(e.label, '이', '가')} 시작됩니다.` });
    }
  });
  // 경기일
  const m = $.Schedule.matches.find(x => (x.t1 === t.id || x.t2 === t.id) && x.t.slice(0, 10) === today);
  if (m && !$.App.state.unemployed && !($.App.state.season || {})[m.id]) reason = `오늘 ${$.Schedule.opponent(m, t.id).short}전 경기날입니다`;
  // 스크림 날도 멈춘다 (안 멈추면 그날이 지나가 코치가 대신 치르고 결과만 왔다)
  const sc = !reason && !$.App.state.unemployed && typeof $.Scrim !== 'undefined' && $.Scrim.today();
  if (sc) reason = `오늘 ${$.Sim.josa(($.Schedule.team(sc.team) || {}).short || '', '과', '와')} 스크림이 있습니다`;
  return reason;
});

// 우리 팀 계약 만료 처리는 js/contract.js

// 스크림 답장 · 결과는 js/scrim.js

Engine.on(today => {
  // 솔랭 테스트 제의: 수락/거절 → 일주일 테스트 → 결과
  const offers = $.App.state.testOffers || {};
  Object.entries(offers).forEach(([id, o]) => {
    if (!o.name) return; // 이름 없이 저장된 옛 제의는 건너뜀
    const r = salt => $.G.rand($.App.state.seed + id + o.date, salt);
    const from = { name: o.name, role: 'player' };
    if (!o.status && $.Fmt.daysBetween(o.date, today) >= 1 + Math.floor(r('w') * 2)) {
      const p = o.type === 'streamer' ? .35 : o.type === 'otp' ? .6 : .88;
      if (r('yes') < p) {
        o.status = 'testing'; o.until = $.Store.addDays(today, 7);
        Inbox.push({ from, subject: `[테스트 수락] ${o.name}`, link: 'training-soloq', body: `연락 주셔서 감사합니다! 테스트에 참가하겠습니다.\n\n${$.Fmt.dayLabel(o.until)}까지 일주일간 챌린저스 선수들과 함께 테스트를 받습니다.` });
      } else {
        o.status = 'declined';
        Inbox.push({ from, subject: `[테스트 거절] ${o.name}`, link: 'training-soloq', body: o.type === 'streamer' ? '좋게 봐주셔서 감사하지만, 지금은 방송에 집중하고 싶습니다.' : '감사한 제안이지만 지금은 학업과 개인 사정으로 어렵습니다.' });
      }
    }
    if (o.status === 'testing' && o.until <= today) {
      // 등급: 현재 기량과 잠재력으로. 코치도 가끔 낮게 본다.
      if (o.ca == null) { o.ca = 5 + (100 - (o.rank || 100)) / 20; o.pa = o.ca + r('pa') * 4; o.attrs = $.Attributes.generate(o.role, o.ca, o.pa, $.SoloQ.rng('attrs:' + id)); }
      const g = o.ca >= 9.5 || o.pa >= 14 ? 0 : o.pa >= 11 ? 1 : 2;
      const roll = r('grade') < .15 ? Math.min(2, g + 1) : g;
      o.status = 'done'; o.grade = ['합격 권고', '보류', '불합격'][roll];
      Inbox.push({
        from: { name: `${(($.Roster.team().staff || [])[1] || {}).name || '2군'} 코치`, role: 'coach' }, subject: `${o.name} 테스트 결과: ${o.grade}`, priority: roll < 2 ? 'todo' : 'normal',
        body: `${$.G.ROLE_KO[o.role]} ${o.name}(${o.age}세)의 일주일 테스트가 끝났습니다.\n\n현재 기량 ${$.Attributes.starText(o.ca)}\n잠재력 ${$.Attributes.starText(o.pa)}\n\n${['피지컬과 라인전은 바로 2군 주전감입니다. 계약을 추천합니다.', '재능은 보이지만 팀 게임 이해도가 아직 부족합니다. 판단은 감독님께 맡기겠습니다.', '솔랭 성적만큼의 팀 게임은 보여주지 못했습니다. 계약은 추천하지 않습니다.'][roll]}`,
        ctx: { acc: { id, name: o.name, role: o.role, age: o.age, grade: o.grade, ca: o.ca, pa: o.pa, attrs: o.attrs } },
        choices: roll < 2 ? [{ label: '아카데미 연습생 계약 제안', act: 'academy', reply: '선수가 기뻐하며 연습생 계약서에 서명했습니다. 아카데미 명단에 추가됩니다.', fx: { squad: 1 } }, { label: '이번에는 보내기', reply: '선수에게 감사 인사와 함께 결과를 전했습니다.' }] : undefined,
      });
    }
  });
});

Engine.on(today => {
  // 이력서: 서류 결과 → 면접 → 최종 제안. 지원 사실이 현 구단에 알려질 수도 있다.
  const apps = $.App.state.applications || {};
  const P = { hi: .8, mid: .5, lo: .2, no: .03 };
  Object.entries(apps).forEach(([tid, a]) => {
    const t = $.Schedule.team(tid); if (!t) return;
    const r = salt => $.G.rand($.App.state.seed + tid + a.date, salt);
    const p = P[$.Manager.chance($.App.state.manager, t)[1]];
    const from = { name: `${t.short} 사무국`, role: 'board' };
    if (a.status === '서류 검토 중' && $.Fmt.daysBetween(a.date, today) >= 3 + Math.floor(r('w') * 4)) {
      if (r('doc') < p) {
        a.status = '면접 제안';
        Inbox.push({ from, subject: `${t.name} 감독직 면접 제안`, priority: 'todo', ctx: { tid },
          body: `보내주신 이력서를 인상 깊게 검토했습니다.\n\n이틀 뒤 구단 사무실에서 면접을 진행하고 싶습니다. 참석 여부를 알려 주십시오.`,
          choices: [{ label: '면접에 응한다', act: 'interview', reply: '면접 일정을 확정했습니다.' }, { label: '정중히 사양한다', act: 'declineJob', reply: '면접을 사양한다고 회신했습니다.' }] });
      } else {
        a.status = '불합격';
        Inbox.push({ from, subject: `${t.name} 감독직 지원 결과`, body: '지원해 주셔서 감사합니다. 신중히 검토했으나 이번에는 다른 후보와 함께하기로 했습니다.' });
      }
      if (!$.App.state.unemployed && r('leak') < .3) Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: '다른 구단 지원 소문에 대해', priority: 'urgent', ctx: {},
        body: `감독님이 ${t.short}에 이력서를 냈다는 이야기가 이사회에 들어왔습니다. 사실이라면 유감입니다.`,
        choices: [{ label: '사실이다. 솔직하게 인정한다', fx: { board: -4 }, reply: '이사회는 실망했지만 솔직함은 인정했습니다.' }, { label: '헛소문이다', outcomes: [{ fx: { board: -1 }, reply: '이사회가 일단 해명을 받아들였습니다.' }, { fx: { board: -8, media: -2 }, reply: '거짓 해명이 기사로 드러나 이사회의 신뢰가 크게 떨어졌습니다.' }], odds: .6 }] });
    }
    if (a.status === '면접 예정' && a.on <= today) {
      if (r('int') < Math.min(.85, p + .15)) {
        a.status = '최종 제안';
        Inbox.push({ from, subject: `${t.name}, 감독직 공식 제안`, priority: 'urgent', ctx: { tid }, stop: true,
          body: `면접에서 보여주신 비전에 이사회가 깊은 인상을 받았습니다.\n\n${t.name}의 새 감독으로 모시고 싶습니다. 수락하시면 즉시 부임하게 됩니다. 이사회 기대는 '${t.boardGoal || '좋은 성적'}'입니다.`,
          choices: [{ label: `수락하고 ${$.Sim.josa(t.short, '으로', '로')} 간다`, act: 'takeJob', reply: `${t.name} 감독직을 수락했습니다.` }, { label: '거절한다', act: 'declineJob', reply: '제안을 거절했습니다. 현 구단에 남습니다.' }] });
      } else {
        a.status = '불합격';
        Inbox.push({ from, subject: `${t.name} 면접 결과`, body: '면접에 응해 주셔서 감사합니다. 고심 끝에 다른 후보를 선임하기로 했습니다.' });
      }
    }
  });
});

Engine.on(today => Events.run(today));
// 답하지 않은 제안은 기한이 지나면 넘어간다 (날짜가 있는 요청은 그날이 지나면, 이벤트·이적 제안은 7일 뒤).
// 꼭 답해야 하는 메시지(required)와 계약 옵션·구직처럼 자기 기한이 따로 있는 메시지는 건드리지 않는다.
Engine.on(today => {
  Inbox.list().forEach(m => {
    if (!m.choices || m.answered != null || m.expired || m.required) return;
    // 자기 기한이 따로 있는 메시지(계약 옵션 · 사인 대기 · 구직 · 감독 재계약)는 제외. 나머지 선택 메시지(이벤트 · 인터뷰 · 면담 · 트레이드 · 이적 제안)는 모두 만료 대상
    if (m.choices.some(c => KEEP_ACTS.includes(c.act))) return;
    const bid = m.ctx && m.ctx.bid, ctx = m.ctx || {};
    // 기한: 날짜가 있는 요청은 그날, 경기 전 티저는 그 경기일, 그 밖에는 7일
    const mt = ctx.mid && ($.Schedule.all || []).find(x => x.id === ctx.mid);
    const live = m.from && /기자회견|라커룸/.test(m.from.name || '');   // 예전 세이브의 경기 후 기자회견 · 선수단 한마디: 그날까지
    if (today <= (ctx.on || (mt ? mt.t.slice(0, 10) : live ? m.date : $.Store.addDays(m.date, 7)))) return;
    m.expired = true; m.done = true;
    if (bid && typeof $.Transfer !== 'undefined') { const b = $.Transfer.bids().find(x => x.id === bid); if (b && b.status === 'pending') b.status = 'rejected'; }
  });
});
}
// js/results.js 자리
export function install5() {
$.Views['match-results'] = el => CompResults.render(el);
}
// js/locker.js 자리
export function install6() {
$.Views['match-locker'] = el => Locker.render(el);
}
