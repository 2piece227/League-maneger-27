// @ts-nocheck
// 밴픽 AI 1차 옮김 (js/draft.js에서 그대로). 화면 코드(setup · board · tacticsView …)는 옮기지 않는다
//   전역 대신 link(env)로 받은 값을 쓴다. 같은 시드에서 옛 밴픽과 같은 결과 (tools/golden/check-draft.js)
//   2차: 타입 · Math.exp/log/log1p/pow → DMath (log1p 추가 필요) — 정답지가 바뀌므로 별도 기록
let $: any = {};   // 전역 묶음: 쓰는 순간에 읽는다 (브라우저는 전역을 늦게 찾는 Proxy, 서버는 그냥 객체)
export const ENV = ['App', 'Champions', 'Stats', 'Mastery', 'Coach', 'Clock', 'Fmt', 'G', 'Patch', 'Meta2', 'Register', 'Sim', 'Style', 'Roster'] as const;
export function link(env) { $ = env; }


// 밴픽 규칙 · AI: Draft 객체에 덮어쓴다 (M · 캐시 · 화면 상태는 건드리지 않는다)
export const draftAI = {
  ORDER: [['B', 'ban'], ['R', 'ban'], ['B', 'ban'], ['R', 'ban'], ['B', 'ban'], ['R', 'ban'],
    ['B', 'pick'], ['R', 'pick'], ['R', 'pick'], ['B', 'pick'], ['B', 'pick'], ['R', 'pick'],
    ['R', 'ban'], ['B', 'ban'], ['R', 'ban'], ['B', 'ban'],
    ['R', 'pick'], ['B', 'pick'], ['B', 'pick'], ['R', 'pick']],
  PHASE: i => i < 6 ? '밴 1단계' : i < 12 ? '픽 1단계' : i < 16 ? '밴 2단계' : '픽 2단계',

  team(id) { return $.App.db.teams.find(t => t.id === id); },
  side(S, k) { return this.team(S.teams[k]); },
  // ---------- 코치 ----------
  // 밴픽 역량: 스태프 중 밴픽 능력치가 가장 높은 코치가 밴픽을 맡는다 (헤드 코치는 ×1.15 — js/coaches.js). 세트 상황(특성)은 coachR
  coachR(S, k) { return $.Coach.draftR(S, k); },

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
    const day = $.Clock.today(); if (this._tier && this._tier.day === day) return this._tier.m;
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
    const t = this.side(S, k), p = this.lineup(t)[$.G.ROLES.indexOf(r)], ms = this.mast(p, c), st = $.Style.of(c);
    const comp = $.Style.comp(S.picks[k].map(x => x.c)), why = [];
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
    const patch = Math.floor($.Fmt.daysBetween(`${$.Clock.year()}-01-01`, $.Clock.today()) / 14);
    const r1 = $.G.rand(nm + ':patch:' + $.Clock.year() + ':' + patch, 'mt'), r2 = $.G.rand(nm + ':patch:' + $.Clock.year() + ':' + (patch - 1), 'mt');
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


  // 드래프트 상태 만들기 (us: 우리 진영, 없으면 AI 대 AI)
  make({ series, teams, us = null, mode = 'delegate', official = false }) {
    return {
      id: `${series.key}:${series.games.length + 1}:${Date.now().toString(36)}`, series, game: series.games.length + 1, mode, mode0: mode, us,   // mode0: 세트를 시작할 때 고른 방식 (중간에 코치에게 맡겨도 다음 세트는 원래대로)
      teams, bans: { B: [], R: [] }, picks: { B: [], R: [] }, step: 0, done: false, phase: 'draft',
      fearless: series.games.flatMap(g => [...g.picks.B, ...g.picks.R].map(x => x.c)), official,
    };
  },
  // 우리가 공식전에 쓴 팀 전술 (감독 프로필의 즐겨 쓰는 전술)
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
    const T = S.tactics[k], I = this.insOf(T), c = $.Style.comp(S.picks[k].map(x => x.c)), top = S.picks[k].find(x => x.role === 'TOP'), ts = top ? $.Style.of(top.c) : null, out = [];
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
  teamFits(S, k) { const c = $.Style.comp(S.picks[k].map(x => x.c)); return Object.fromEntries(Object.entries(this.TEAM_TAC).map(([id, x]) => [id, this.pct(x.f(c))])); },
  roleFits(S, k, r) { const x = S.picks[k].find(y => y.role === r); const s = x ? $.Style.of(x.c) : null; return Object.fromEntries(this.ROLE_TAC[r].map(([id, , f]) => [id, s ? this.pct(f(s)) : 50])); },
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
    const t = this.coachTac0(S, k), pl = this.plan(S, k), c = $.Style.comp(S.picks[k].map(x => x.c)), top = S.picks[k].find(x => x.role === 'TOP'), ts = top ? $.Style.of(top.c) : null;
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
};
