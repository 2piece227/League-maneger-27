// @ts-nocheck
// 시상 · 선수 기록 · 챔피언 통계 (3.0.0 7단계): 옛 js/awards.js + pstats.js + champledger.js
//   Season.rate(세트마다 기록) · Season.champions(우승 뒤 시상) 감싸기는 시즌 모듈이 있으면 그쪽에서 한 벌로 (season.ts → recordsRate · recordsChampions)
//   한 벌로 편 것: ppcareer의 Awards.give(소속팀, 영입 모듈이 있으면). 그대로 감싸는 것: fame2의 Awards.give. 화면(Views · 축하 화면)은 10단계
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import { flags } from './flags';
let $: any = {};
export const ENV = ['$', '$$', 'App', 'AwardPost', 'Champions', 'Clock', 'Draft', 'Engine', 'G', 'Inbox', 'Market', 'Player', 'Portal', 'PPCareer', 'Rel', 'Results', 'Roster', 'Router', 'Schedule', 'Season', 'Sim', 'SoloQ', 'UI', 'Views', 'World'] as const;
export function link(env) { $ = env; flags.records = true; }

// ---------- js/awards.js ----------
export const Awards = {
  st() { const s = ($.App.state.aw ||= {}); s.ps ||= {}; s.hon ||= {}; s.fmvp ||= {}; s.allpro ||= {}; s.gala ||= {}; s.cele ||= []; return s; },
  yr(m) { return String(m.event || '').slice(0, 4) || $.Clock.today().slice(0, 4); },

  // ---------- 시즌 기록 ----------
  add(pid, m, v, won, pog, kda) {
    if (!pid || !m) return;
    ($.App.state.lp ||= {})[pid] = $.Clock.today(); $.App.state.lpAny = $.Clock.today();   // 최근 공식전 출전 (성장 출전 보너스: js/squad.js playMul)
    const Y = this.yr(m), P = (this.st().ps[Y] ||= {});
    [m.league || 'INTL', 'ALL'].forEach(k => { const r = ((P[k] ||= {})[pid] ||= [0, 0, 0, 0]); r[0]++; r[1] += won ? 1 : 0; r[2] += pog ? 1 : 0; r[3] = Math.round((r[3] + Math.max(3, Math.min(10, v))) * 10) / 10; if (kda) { r[4] = (r[4] || 0) + kda[0]; r[5] = (r[5] || 0) + kda[1]; r[6] = (r[6] || 0) + kda[2]; } });   // 정밀 엔진 경기(우리 팀)도 경량 시뮬과 같은 1~10 척도
  },
  // 커리어 시작 때 이미 1군이던 선수 (신인상 대상이 아니다)
  vets() { const s = this.st(); if (!s.vets && $.App.db && $.App.db.teams) s.vets = [...$.App.db.teams.flatMap(t => t.players.map(p => p.id)), ...(($.App.db.free || {}).players || []).map(p => p.id)]; /* FA였던 베테랑도 */ return s.vets || []; },
  rookie(pid, Y) {
    if (this.vets().includes(pid)) return false;
    // 실제 경력에 1군 팀 기록이 있으면 신인이 아니다 (2.0.1: 2군에서 시작해 콜업된 Pollu가 신인상을 받던 문제 — 예전에 1군에서 뛰었다)
    const C = typeof $.PPCareer !== 'undefined' && $.PPCareer.data && $.PPCareer.data.teams && $.PPCareer.data.teams[pid];
    if (C && C.some(x => x.team && x.from && x.from < Y + '-01-01')) return false;
    return !Object.entries(this.st().ps).some(([y, P]) => +y < +Y && Object.entries(P).some(([lg, L]) => lg !== 'ALL' && L[pid]));
  },
  // 시즌 점수: 평균 평점 + POG 비율 + 승률 + 기량 조금
  score(r, ovr) { const g = r[0] || 1, kda = r[5] != null ? Math.min(8, ((r[4] || 0) + (r[6] || 0)) / Math.max(1, r[5])) : 3; return r[3] / g + r[2] / g * 1.2 + r[1] / g * .8 + kda * .08 + ((ovr || 75) - 80) * .02; },
  why(pid, Y, lg = 'LCK') { const r = ((this.st().ps[Y] || {})[lg] || {})[pid]; if (!r) return ''; const g = r[0] || 1; return `평점 ${(r[3] / g).toFixed(1)}${r[5] != null ? ` · KDA ${(((r[4] || 0) + (r[6] || 0)) / Math.max(1, r[5])).toFixed(1)}` : ''} · POG ${r[2]}`; },
  ranked(Y, lg, minFrac = .4, hw = 1) {
    const L = (this.st().ps[Y] || {})[lg] || {}, mx = Math.max(0, ...Object.values(L).map(r => r[0]));
    return Object.entries(L).filter(([, r]) => r[0] >= mx * minFrac).map(([pid, r]) => {
      const h = $.Player.find(pid); if (!h || h.p.role === 'COACH' || !$.G.ROLES.includes(h.p.role)) return null;
      return { pid, p: h.p, t: h.t, r, s: this.score(r, h.p.ovr) + this.honorPts(pid, Y) * hw };
    }).filter(Boolean).sort((a, b) => b.s - a.s);
  },
  // 그 해에 뛴 팀 (12월 시상 때는 계약이 끝나 FA인 선수가 많다 → 뉴스에 '무소속'으로 나오던 문제, 2.0.1)
  teamOf(pid, Y) {
    const h = $.Player.find(pid); if (!h) return null;
    if (h.t && h.t.id !== 'free') return h.t;
    const L = ((($.App.state || {}).careerT || {})[pid] || []).filter(x => x.to && x.to >= Y + '-01-01' && !x.lvl);
    const last = L[L.length - 1]; return (last && $.App.db.teams.find(t => t.id === last.team)) || h.t;
  },
  honorPts(pid, Y) { return (this.st().hon[pid] || []).filter(h => h.y === +Y).reduce((s, h) => s + (({ worlds: .6, fmvp: .4, intl: .3, league: .2 })[h.k] || 0), 0); },

  // ---------- 수상 경력 ----------
  // 수상 기록에 그때 소속팀 (옛 ppcareer, 영입 모듈이 있으면)
  give(pid, Y, k, label) { this.giveBase(pid, Y, k, label); if (!flags.recruit) return; const h = (this.st().hon[pid] || []).find(x => x.label === label); const f = $.Player.find(pid); if (h && !h.team && f && f.t) h.team = f.t.id; },
  giveBase(pid, Y, k, label) { const L = (this.st().hon[pid] ||= []); if (!L.some(h => h.label === label)) L.push({ y: +Y, k, label }); },
  of(pid) { return (this.st().hon[pid] || []).slice().sort((a, b) => b.y - a.y); },
  html(p) {
    const L = this.of(p.id); if (!L.length) return '';
    return `<h4>수상 경력</h4><div class="aw-hon">${L.slice(0, 12).map(h => `<span class="aw-chip ${h.k}">${$.UI.esc(h.label)}</span>`).join('')}${L.length > 12 ? `<small>외 ${L.length - 12}개</small>` : ''}</div>`;
  },
  // 에이전트가 근거로 삼는 최근 2년 수상 (연봉 요구 배수)
  W: { worlds: .05, intl: .03, league: .02, fmvp: .04, ap1: .04, ap2: .02, ap3: .01, mvp: .05, roty: .03 },
  bump(p) { const Y = +$.Clock.today().slice(0, 4); return Math.min(.15, this.of(p.id).filter(h => h.y >= Y - 1).reduce((s, h) => s + (this.W[h.k] || 0), 0)); },
  best(p) { const Y = +$.Clock.today().slice(0, 4), L = this.of(p.id).filter(h => h.y >= Y - 1 && this.W[h.k]); return L.sort((a, b) => this.W[b.k] - this.W[a.k])[0] || null; },

  // ---------- 대회 우승 ----------
  qual(b) { return /rtm|-rf$|playin|ewcq/.test(b || ''); },
  QUAL_RE: /Road to|선발전|Regional Finals|지역 결승|Play-?In|플레이 ?인/i,
  KIND: { worlds: 'worlds', msi: 'intl', 'first-stand': 'intl', ewc: 'intl' },
  PRIZE: { worlds: 15, msi: 4, 'first-stand': 2, ewc: 6, 'lck-po': 3, 'lck-cup': 2, kespa: .5 },
  base(eid) { const e = $.Schedule.byEvent && $.Schedule.byEvent[eid]; return e ? e.base : String(eid).split(':')[1] || ''; },
  // 결승 시리즈에서 POG를 가장 많이 받은 우승팀 선수 (같으면 기량)
  finalsMvp(eid, tid) {
    const t = $.Schedule.team(tid); if (!t) return null;
    const m = $.Season.evMatches(eid).filter(x => $.Season.rec(x) && $.Season.winner(x) === tid).sort((a, b) => b.t.localeCompare(a.t))[0];
    const cnt = {}, pf = {}; ((m && $.Season.rec(m).games) || []).forEach(g => { if (g.win === tid && g.mvp) cnt[g.mvp] = (cnt[g.mvp] || 0) + 1; (g.s || []).forEach(x => { pf[x[0]] = (pf[x[0]] || 0) + $.Season.perf(x[2], x[3], x[4]); }); });
    return $.Draft.lineup(t).filter(Boolean).map(p => ({ p, c: cnt[p.id] || 0, f: pf[p.id] || 0 })).sort((a, b) => b.c - a.c || b.f - a.f || (b.p.ovr || 0) - (a.p.ovr || 0))[0]?.p || null;   // POG 횟수 → 결승 시리즈 활약 점수(평점과 같은 기준) → OVR
  },
  won(eid, tid) {
    const e = $.Schedule.byEvent && $.Schedule.byEvent[eid], t = $.Schedule.team(tid); if (!e || !t) return;
    const Y = eid.slice(0, 4), b = e.base, k = this.KIND[b] || 'league', five = $.Draft.lineup(t).filter(Boolean);
    if (this.qual(b)) return;   // 선발전(Road to MSI · 지역 결승 · 플레이인 · EWC 예선)은 우승 기록이 아니다 — 1위로 진출만
    five.forEach(p => this.give(p.id, Y, k, `${e.label} 우승`));
    const fm = /rtm|-rf$|playin|ewcq/.test(b) ? null : this.finalsMvp(eid, tid);   // 선발전에는 파이널 MVP가 없다
    if (fm) {
      this.st().fmvp[eid] = fm.id; this.give(fm.id, Y, 'fmvp', `${e.label} 파이널 MVP`);
      $.Market.post(`[파이널 MVP] ${e.label} — ${fm.name} (${t.short})`, `${e.label} 결승 MVP는 ${t.name}의 ${$.G.ROLE_KO[fm.role] || ''} ${$.Sim.josa(fm.name, '이', '가')} 차지했습니다. 결승 무대에서 팀 우승을 이끈 활약이었습니다.`, fm.id, 0, { aw: { k: 'fmvp', y: +Y, ids: [fm.id], tm: [tid], label: e.label } });
    }
    if (tid === $.App.state.teamId && !$.App.state.unemployed) this.ours(e, t, five, fm);
    if (b === 'lck-po') (this.apStart || this.allPro).call(this, Y);   // 감독 투표가 있으면 투표 뒤 발표 (js/awardpost.js)
  },
  // 우리 팀 우승: 보상 + 축하 화면 예약
  ours(e, t, five, fm) {
    const b = e.base, big = b === 'worlds' ? 3 : this.KIND[b] ? 2 : 1, prize = Math.round((this.PRIZE[b] ?? 1) * 1e8);
    const fx = { board: [5, 7, 10][big - 1], fans: [4, 6, 9][big - 1], media: [2, 3, 5][big - 1], rep: [3, 5, 8][big - 1], moraleAll: big, money: prize };
    const out = $.World.apply(fx, { ledger: `${e.label} 우승 상금` });
    if (fm && five.includes(fm)) $.World.apply({ morale: 2 }, { pid: fm.id, player: fm.name });
    if (typeof $.Rel !== 'undefined') five.forEach(p => $.Rel.add(p.id, 3, `${e.label} 우승`));
    $.Inbox.push({ from: { name: '구단 사무국', role: 'board' }, subject: `${e.label} 우승! 우승 보상`, priority: 'urgent', stop: true, link: 'club-finance',
      body: `${e.label} 우승을 축하합니다.${fm ? ` 파이널 MVP는 ${fm.name} 선수입니다.` : ''}\n\n우승 상금 ${$.Player.money(prize / 1e8)} 원이 구단 수입으로 들어왔습니다.\n${out}` });
    if (fm) $.Inbox.push({ from: { name: fm.name, role: 'player' }, subject: '파이널 MVP를 받았습니다', body: `감독님, 믿고 기용해 주셔서 감사합니다. 이 상은 팀 모두의 것이라고 생각합니다. 다음 대회도 같이 들어 올리고 싶습니다.` });
    this.st().cele.push({ eid: e.id, tid: t.id, fm: fm && fm.id, five: five.map(p => p.id), prize, out });
    setTimeout(() => this.flush(), 400);
  },

  // ---------- 올프로 (LCK 시즌 결승 직후, 월즈 전) ----------
  allPro(Y) {
    const s = this.st(); if (s.allpro[Y]) return;
    const R = this.ranked(Y, 'LCK'); if (R.length < 15) return;
    // 투표 (2.0.5): 미디어 20표 + LCK 감독 10표, 1위 5점 · 2위 3점 · 3위 1점. 우리 팀 감독 표는 감독(사용자)이 직접 낸 표
    const V = (s.apVote || {})[Y] || {}, pts = typeof $.AwardPost !== 'undefined' ? $.AwardPost.count(Y, R, V.mine) : null;
    const teams = [[], [], []];
    $.G.ROLES.forEach(role => R.filter(x => x.p.role === role).map(x => ({ x, v: pts ? pts[x.pid] || 0 : 0 })).sort((a, b) => b.v - a.v || b.x.s - a.x.s).slice(0, 3).forEach((o, i) => teams[i].push(o.x.pid)));
    s.allpro[Y] = { teams, pts: pts || undefined, date: $.Clock.today() };
    if (V.msg) { const m = $.Inbox.find(V.msg); if (m && m.answered == null) m.expired = true; }
    teams.forEach((ids, i) => ids.forEach(pid => this.give(pid, Y, 'ap' + (i + 1), `${Y} LCK 올프로 ${i + 1}${['st', 'nd', 'rd'][i]} 팀`)));
    const vt = pid => pts ? ` · ${pts[pid] || 0}점` : '';
    const nm = pid => { const h = $.Player.find(pid), t = this.teamOf(pid, Y); return h ? `${h.p.name}(${(t || h.t).short} · ${this.why(pid, Y)}${vt(pid)})` : pid; };
    const list = teams.map((ids, i) => `${i + 1}${['st', 'nd', 'rd'][i]} 팀: ${ids.map(nm).join(' · ')}`).join('\n');
    const how = pts ? '\n\n미디어 20표와 LCK 10개 팀 감독 투표로 정했습니다 (1위 5점 · 2위 3점 · 3위 1점).' : '';
    // 팀별로 기사 하나씩 (포스터: 다섯 명 사진 · 소속) — 3rd 팀부터 실어서 목록 맨 위에 1st 팀이 온다
    [2, 1, 0].forEach(i => {
      const ids = teams[i], tag = `${i + 1}${['st', 'nd', 'rd'][i]}`;
      $.Market.post(`[올프로] ${Y} LCK 올프로 ${tag} 팀 — ${ids.map(id => ($.Player.find(id) || { p: { name: id } }).p.name).join(' · ')}`,
        `${Y} 시즌 LCK 올프로 ${tag} 팀이 발표됐습니다. 월드 챔피언십을 앞두고 포지션별로 한 해 최고의 활약을 펼친 선수들입니다.\n\n${$.G.ROLES.map((r, j) => `${$.G.ROLE_KO[r]} ${nm(ids[j])}`).join('\n')}${i === 0 ? `\n\n전체 명단\n${list}${how}` : ''}`,
        ids[2], 0, { aw: { k: 'allpro', y: +Y, i, ids, tm: ids.map(id => (this.teamOf(id, Y) || {}).id || null) } });
    });
    const mine = teams.flatMap((ids, i) => ids.map(pid => ({ pid, i }))).filter(x => { const h = $.Player.find(x.pid); return h && h.t.id === $.App.state.teamId; });
    if (mine.length && !$.App.state.unemployed) {
      mine.forEach(x => { const h = $.Player.find(x.pid); $.World.apply({ morale: 3 - x.i }, { pid: x.pid, player: h.p.name }); });
      $.Inbox.push({ from: { name: 'LCK 운영사무국', role: 'media' }, subject: `${Y} LCK 올프로 — 우리 팀 ${mine.length}명 선정`, link: 'portal-news',
        body: `${Y} LCK 올프로가 발표됐습니다.\n\n${mine.map(x => `${x.i + 1}${['st', 'nd', 'rd'][x.i]} 팀 · ${($.Player.find(x.pid) || { p: {} }).p.name}`).join('\n')}\n\n전체 명단\n${list}` });
    }
  },

  // ---------- 연말 LCK 어워드 (12월) ----------
  GALA: '12-18',
  gala(Y) {
    const s = this.st(); if (s.gala[Y]) return;
    const R = this.ranked(Y, 'LCK'); if (R.length < 15) return;
    const all = this.ranked(Y, 'ALL', .3, 2.5)   // 올해의 선수는 한 해 성적 + 우승 · 파이널 MVP를 크게 본다
     .filter(x => (s.ps[Y].LCK || {})[x.pid]);
    const poy = (all[0] || R[0]).pid, roty = (R.find(x => this.rookie(x.pid, Y)) || {}).pid || null;
    // 올해의 감독: 우승 점수 + 승률이 가장 높은 LCK 팀
    const PTS = { worlds: 10, msi: 6, ewc: 4, 'first-stand': 3, 'lck-po': 5, 'lck-cup': 3, kespa: 1 };
    const champs = Object.entries($.App.state.champs || {}).filter(([id]) => id.startsWith(Y + ':'));
    const coy = $.App.db.teams.filter(t => t.league === 'LCK').map(t => {
      const pts = champs.filter(([, w]) => w === t.id).reduce((a, [id]) => a + (PTS[this.base(id)] || 1), 0);
      const ms = ($.Results.list || []).filter(m => (m.t1 === t.id || m.t2 === t.id) && String(m.e).startsWith(Y + ':') && m.w), wr = ms.length ? ms.filter(m => (m.w === 1 ? m.t1 : m.t2) === t.id).length / ms.length : 0;
      return { t, v: pts + wr * 4 };
    }).sort((a, b) => b.v - a.v)[0].t;
    const myCoach = coy.id === $.App.state.teamId && !$.App.state.unemployed, coach = myCoach ? ($.App.state.manager || {}).name || '감독' : $.Draft.coach(coy).name || `${coy.short} 감독`;
    s.gala[Y] = { poy, roty, coy: coy.id, date: $.Clock.today() };
    this.give(poy, Y, 'mvp', `${Y} LCK 올해의 선수`); if (roty) this.give(roty, Y, 'roty', `${Y} LCK 신인상`);
    const h = id => $.Player.find(id), nm = id => { const x = h(id), t = this.teamOf(id, Y); return x ? `${x.p.name}(${(t || x.t).short})` : '-'; };
    const ap = (s.allpro[Y] || {}).teams, fms = Object.entries(s.fmvp).filter(([id]) => id.startsWith(Y + ':'));
    const body = [`${Y} LCK 어워드가 열렸습니다.`, '', `올해의 선수: ${nm(poy)} — ${this.why(poy, Y)}`, `신인상: ${roty ? `${nm(roty)} — ${this.why(roty, Y)}` : '수상자 없음'}`, `올해의 감독: ${coach} (${coy.short})`,
      ap ? `올프로 1st 팀: ${ap[0].map(nm).join(' · ')}` : '', fms.length ? `\n올해의 파이널 MVP\n${fms.map(([id, pid]) => `${($.Schedule.byEvent[id] || { label: id }).label} — ${nm(pid)}`).join('\n')}` : ''].filter(x => x !== null).join('\n');
    // 상마다 기사 하나씩 (포스터) — 올해의 선수가 목록 맨 위에 오도록 마지막에 싣는다
    const tmOf = id => (this.teamOf(id, Y) || {}).id || null, pn = id => (h(id) || { p: { name: '-' } }).p.name;
    $.Market.post(`[LCK 어워드] ${Y} 올해의 감독 ${coach} (${coy.short})`, `${Y} LCK 어워드 올해의 감독상은 ${coy.name}의 ${$.Sim.josa(coach, '이', '가')} 받았습니다.`, null, 0, { aw: { k: 'coy', y: +Y, ids: [], tm: [coy.id], label: coach } });
    if (roty) $.Market.post(`[LCK 어워드] ${Y} 신인상 ${pn(roty)}`, `${Y} LCK 신인상은 ${nm(roty)}에게 돌아갔습니다. ${this.why(roty, Y)}`, roty, 0, { aw: { k: 'roty', y: +Y, ids: [roty], tm: [tmOf(roty)] } });
    $.Market.post(`[LCK 어워드] ${Y} 올해의 선수 ${pn(poy)}`, body, poy, 0, { aw: { k: 'poy', y: +Y, ids: [poy], tm: [tmOf(poy)] } });
    if ($.App.state.unemployed) return;
    const mine = [[poy, '올해의 선수'], [roty, '신인상']].filter(([id]) => id && h(id) && h(id).t.id === $.App.state.teamId);
    mine.forEach(([id]) => $.World.apply({ morale: 3 }, { pid: id, player: h(id).p.name }));
    if (myCoach) $.World.apply({ rep: 5, board: 3, media: 3 }, { rep: `${Y} LCK 올해의 감독상` });
    if (mine.length || myCoach) $.Inbox.push({ from: { name: 'LCK 운영사무국', role: 'media' }, subject: `${Y} LCK 어워드 — 우리 팀 수상`, priority: 'todo', link: 'portal-news',
      body: `${[...mine.map(([id, l]) => `${l}: ${h(id).p.name}`), myCoach ? `올해의 감독: ${coach}` : ''].filter(Boolean).join('\n')}\n\n축하합니다!\n\n${body}` });
  },

  // ---------- 우승 축하 화면 ----------
  flush() {
    const s = this.st(); if (!s.cele.length || document.querySelector('.aw-cele, .modal-back') || (typeof $.Engine !== 'undefined' && $.Engine.busy)) return;
    if (['match-live', 'match-draft', 'match-locker'].includes($.Router.current()) || !document.querySelector('#screen-game.active, .screen.active#screen-game')) return;
    this.show(s.cele.shift());
  },
  show(c) {
    const e = $.Schedule.byEvent[c.eid] || { label: c.eid }, t = $.Schedule.team(c.tid); if (!t) return;
    // 타이틀 화면의 트로피 SVG를 빌려 온다. 그라데이션 id가 숨겨진 원본을 가리키지 않게 id를 바꾼다
    const trophy = ((document.querySelector('#screen-title svg.trophy') || {}).outerHTML || '').replace(/id="([^"]+)"/g, 'id="aw-$1"').replace(/url\(#([^)]+)\)/g, 'url(#aw-$1)').replace(/href="#([^"]+)"/g, 'href="#aw-$1"');
    const five = c.five.map(id => $.Player.find(id)).filter(Boolean).map(x => x.p);
    const el = document.createElement('div'); el.className = 'aw-cele';
    el.innerHTML = `<div class="aw-conf">${Array.from({ length: 36 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--d:${(i % 7) * .35}s;--c:${['#e8c46a', '#ffffff', t.color || '#c33', '#7fb2ff'][i % 4]}"></i>`).join('')}</div>
      <div class="aw-box" style="--c:${t.color || '#c33'}">
        <div class="aw-trophy">${trophy}</div>
        <small class="aw-ev">${$.UI.esc(e.label)}</small>
        <h2>${$.G.team(t, 'sm')} ${$.UI.esc(t.name)} 우승</h2>
        <div class="aw-five">${five.map(p => `<div class="${p.id === c.fm ? 'fm' : ''}">${$.G.face(p, 'pl-ph')}<b>${$.UI.esc(p.name)}</b><small>${$.G.ROLE_KO[p.role] || ''}${p.id === c.fm ? ' · 파이널 MVP' : ''}</small></div>`).join('')}</div>
        <p class="aw-out">우승 상금 <b>${$.Player.money(c.prize / 1e8)} 원</b>${c.out ? ` · ${$.UI.esc(c.out.split(' · ').filter(x => !/구단 수입/.test(x)).join(' · '))}` : ''}</p>
        <div class="aw-act"><button class="btn-ghost aw-news">기사 보기</button><button class="btn-primary aw-ok">계속</button></div>
      </div>`;
    document.body.appendChild(el);
    const close = () => { el.remove(); setTimeout(() => this.flush(), 300); };
    el.querySelector('.aw-ok').onclick = close;
    el.querySelector('.aw-news').onclick = () => { close(); $.Router.go('portal-news'); };
  },
};

// ---------- js/pstats.js ----------
export const PStats = {
  st() { return ($.App.state.pst ||= {}); },
  add(series, m) {
    if (!m || !m.event) return;
    const E = (this.st()[m.event] ||= {});
    series.games.forEach(x => {
      const res = x.result; if (!res || !res.stats || res.stats.length !== 10) return;
      res.stats.forEach((s, i) => {
        const [pid, , k, d, a, cs, , dmg] = s; if (!pid || String(pid).startsWith('x')) return;
        const side = i < 5 ? 'B' : 'R', tid = (res.teams || {})[side], won = tid === res.win, pog = res.mvp === pid;
        const r = (E[pid] ||= [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, tid]);
        r[0]++; r[1] += won ? 1 : 0; r[2] += k; r[3] += d; r[4] += a; r[5] += cs || 0; r[6] += dmg || 0; r[7] += res.t || 1800; r[8] += pog ? 1 : 0;
        r[9] = Math.round((r[9] + Math.max(3, Math.min(10, $.Season.rating(k, d, a, won, pog)))) * 10) / 10; r[10] += (res.kills || {})[side] || 0; r[11] = tid;
      });
    });
  },
  // 여러 대회 합치기 → 표 한 줄
  rows(ids) {
    const S = this.st(), acc = {};
    ids.forEach(id => Object.entries(S[id] || {}).forEach(([pid, r]) => { const a = (acc[pid] ||= Array(12).fill(0)); for (let i = 0; i < 11; i++) a[i] += r[i]; a[11] = r[11]; }));
    return Object.entries(acc).map(([pid, r]) => {
      const h = $.Player.find(pid), g = r[0] || 1, min = r[7] / 60 || 1;
      return { pid, p: h ? h.p : { id: pid, name: pid, role: '' }, t: $.Schedule.team(r[11]) || (h && h.t), g: r[0], w: r[1], k: r[2], d: r[3], a: r[4],
        kda: (r[2] + r[4]) / Math.max(1, r[3]), kp: r[10] ? (r[2] + r[4]) / r[10] : 0, cspm: r[5] / min, dpm: r[6] / min, rat: r[9] / g, pog: r[8], wr: r[1] / g };
    });
  },
  // 연도 · 리그 전체 (시상 근거)
  yearRows(Y, lg) { return this.rows(Object.keys(this.st()).filter(id => id.startsWith(Y + ':') && (!lg || ($.Schedule.byEvent[id] || {}).league === lg))); },
  basis(pid, Y, lg = 'LCK') { const r = this.yearRows(Y, lg).find(x => x.pid === pid); return r ? `평점 ${r.rat.toFixed(1)} · KDA ${r.kda.toFixed(1)} · POG ${r.pog}` : ''; },

  // ---------- 화면 ----------
  f: { league: null, ev: 'all', role: 'ALL', min: 'auto', sort: 'rat', desc: true },
  COLS: [['g', '세트'], ['wr', '승률'], ['k', 'K'], ['d', 'D'], ['a', 'A'], ['kda', 'KDA'], ['kp', '킬관여'], ['cspm', 'CS/분'], ['dpm', 'DPM'], ['rat', '평점'], ['pog', 'POG']],
  async view(el) {
    await $.Portal.ready; await $.Schedule.load();
    const f = this.f, my = $.Roster.team(); f.league ||= my.league;
    const Y = $.Schedule.season(), evs = $.Schedule.events.filter(e => e.year === Y && (f.league === 'INTL' ? e.league === 'INTL' : e.league === f.league) && this.st()[e.id]);
    if (f.ev !== 'all' && !evs.some(e => e.id === f.ev)) f.ev = 'all';
    let rows = this.rows(f.ev === 'all' ? evs.map(e => e.id) : [f.ev]).filter(r => f.role === 'ALL' || r.p.role === f.role);
    const mx = Math.max(0, ...rows.map(r => r.g)), minG = f.min === 'auto' ? Math.max(1, Math.floor(mx * .4)) : +f.min;
    rows = rows.filter(r => r.g >= minG).sort((a, b) => (f.desc ? -1 : 1) * ((a[f.sort] || 0) - (b[f.sort] || 0)) || b.rat - a.rat);
    const fmt = (k, v) => k === 'wr' || k === 'kp' ? Math.round(v * 100) + '%' : ['kda', 'cspm', 'rat'].includes(k) ? v.toFixed(1) : k === 'dpm' ? Math.round(v) : v;
    const sel = (k, opts) => `<select class="ch-sort" data-ps="${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(f[k]) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head"><div class="rs-title"><h2>선수 통계 <small>${Y} 시즌</small></h2><span>모든 공식 경기의 세트 기록 · 열 이름을 누르면 정렬 · 선수를 누르면 프로필</span></div></div>
        <div class="ch-bar">
          <div class="seg ps-lg">${['LCK', 'LPL', 'LEC', 'LCS', 'INTL'].map(l => `<button class="${f.league === l ? 'on' : ''}" data-l="${l}">${l === 'INTL' ? '국제대회' : l}</button>`).join('')}</div>
          ${sel('ev', [['all', '시즌 전체'], ...evs.map(e => [e.id, e.label])])}
          ${sel('role', [['ALL', '모든 포지션'], ...$.G.ROLES.map(r => [r, $.G.ROLE_KO[r]])])}
          ${sel('min', [['auto', `최소 출전 자동 (${minG}세트)`], ['1', '1세트 이상'], ['5', '5세트 이상'], ['10', '10세트 이상'], ['20', '20세트 이상']])}
          <span class="ch-count">${rows.length}명</span>
        </div>
        <div class="card rs-table-wrap" style="padding:0">
          ${rows.length ? `<table class="rs-table ps-table"><thead><tr><th class="num">#</th><th>선수</th><th>팀</th>${this.COLS.map(([k, l]) => `<th class="num ps-h ${f.sort === k ? 'on' : ''}" data-k="${k}">${l}${f.sort === k ? (f.desc ? ' ▼' : ' ▲') : ''}</th>`).join('')}</tr></thead>
          <tbody>${rows.slice(0, 150).map((r, i) => `<tr data-pid="${r.pid}" class="${r.t && r.t.id === my.id ? 'mine' : ''}"><td class="num">${i + 1}</td><td><span class="ps-pl">${$.G.pos(r.p.role)}<b>${$.UI.esc(r.p.name)}</b></span></td><td>${r.t ? `<span class="fx-team">${$.G.team(r.t, 'xs')}<b>${$.UI.esc(r.t.short)}</b></span>` : '-'}</td>${this.COLS.map(([k]) => `<td class="num ${f.sort === k ? 'ps-on' : ''}">${fmt(k, r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>`
          : `<div class="fx-empty" style="padding:30px"><b>아직 기록이 없습니다</b><span>경기가 끝나면 세트 기록이 쌓입니다.</span></div>`}
        </div>
      </div>`;
    $.$('.ps-lg', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; f.league = b.dataset.l; f.ev = 'all'; this.view(el); };
    $.$$('select[data-ps]', el).forEach(s => s.onchange = () => { f[s.dataset.ps] = s.value; this.view(el); });
    $.$$('.ps-h', el).forEach(h => h.onclick = () => { const k = h.dataset.k; if (f.sort === k) f.desc = !f.desc; else { f.sort = k; f.desc = k !== 'd'; } this.view(el); });
    const tb = $.$('.ps-table', el); if (tb) tb.onclick = e => { const r = e.target.closest('[data-pid]'); if (r) $.Player.open(r.dataset.pid); };
  },
};

// ---------- js/champledger.js ----------
export const CLedger = {
  st() { return ($.App.state.cst ||= {}); },
  add(series, m) {
    if (!m || !m.event) return;
    const E = (this.st()[m.event] ||= { n: 0, c: {}, p: {} });
    series.games.forEach(x => {
      const res = x.result; if (!res || !res.stats || res.stats.length !== 10) return;
      E.n++;
      res.stats.forEach((s, i) => {
        const [pid, c, k, d, a] = s; if (!c) return;
        const won = (res.teams || {})[i < 5 ? 'B' : 'R'] === res.win, put = r => { r[0]++; r[1] += won ? 1 : 0; r[2] += k || 0; r[3] += d || 0; r[4] += a || 0; };
        put(E.c[c] ||= [0, 0, 0, 0, 0]);
        if (pid && !String(pid).startsWith('x')) put((E.p[pid] ||= {})[c] ||= [0, 0, 0, 0, 0]);
      });
    });
  },
  // 여러 대회 합치기
  merge(ids) {
    const S = this.st(), out = { n: 0, c: {}, p: {} }, plus = (a, b) => { for (let i = 0; i < 5; i++) a[i] += b[i]; };
    ids.forEach(id => { const E = S[id]; if (!E) return; out.n += E.n;
      Object.entries(E.c).forEach(([c, r]) => plus(out.c[c] ||= [0, 0, 0, 0, 0], r));
      Object.entries(E.p).forEach(([pid, m]) => Object.entries(m).forEach(([c, r]) => plus((out.p[pid] ||= {})[c] ||= [0, 0, 0, 0, 0], r))); });
    return out;
  },
  // 선수 한 명의 챔피언 기록 (통산 · 판수 순)
  ofPlayer(pid, ids = Object.keys(this.st())) {
    const M = this.merge(ids).p[pid] || {};
    return Object.entries(M).map(([c, r]) => ({ c, g: r[0], w: r[1], kda: (r[2] + r[4]) / Math.max(1, r[3]) })).sort((a, b) => b.g - a.g || b.w - a.w);
  },

  // ---------- 화면 ----------
  f: { league: null, ev: 'all', mode: 'champ', team: 'all', sort: 'g', desc: true },
  async view(el) {
    await $.Portal.ready; await $.Schedule.load(); await $.Champions.load();
    const f = this.f, my = $.Roster.team(); f.league ||= my.league;
    const Y = $.Schedule.season(), S = this.st();
    const evs = $.Schedule.events.filter(e => (f.league === 'INTL' ? e.league === 'INTL' : e.league === f.league) && S[e.id]);
    const cur = evs.filter(e => e.year === Y);
    if (!['all', 'career'].includes(f.ev) && !evs.some(e => e.id === f.ev)) f.ev = 'all';
    const ids = f.ev === 'all' ? cur.map(e => e.id) : f.ev === 'career' ? evs.map(e => e.id) : [f.ev];
    const M = this.merge(ids), pc = v => Math.round(v * 100) + '%', nm = c => ($.Champions.byId[c] || { name: c }).name;
    const who = pid => ($.Player.find(pid) || { p: { name: pid } }).p.name;
    const sel = (k, opts) => `<select class="ch-sort" data-cs="${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(f[k]) === String(v) ? 'selected' : ''}>${$.UI.esc(l)}</option>`).join('')}</select>`;
    const th = (k, l) => `<th class="num cs-h ${f.sort === k ? 'on' : ''}" data-k="${k}">${l}${f.sort === k ? (f.desc ? ' ▼' : ' ▲') : ''}</th>`;
    const ord = (rows, tie) => rows.sort((a, b) => (f.desc ? -1 : 1) * ((a[f.sort] ?? 0) - (b[f.sort] ?? 0)) || tie(a, b));
    let body = '', count = '';
    if (f.mode === 'champ') {
      const rows = ord(Object.entries(M.c).map(([c, r]) => {
        const users = Object.entries(M.p).map(([pid, m]) => [pid, (m[c] || [0, 0])]).filter(x => x[1][0]).sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1]).slice(0, 3);
        return { c, g: r[0], w: r[1], wr: r[1] / r[0], pr: M.n ? r[0] / M.n : 0, kda: (r[2] + r[4]) / Math.max(1, r[3]), users };
      }), (a, b) => b.g - a.g);
      count = `${rows.length}개 챔피언 · ${M.n}세트`;
      body = rows.length ? `<table class="rs-table cs-table"><thead><tr><th class="num">#</th><th>챔피언</th>${th('g', '픽')}${th('pr', '픽률')}${th('w', '승')}${th('wr', '승률')}${th('kda', 'KDA')}<th>많이 쓴 선수</th></tr></thead>
        <tbody>${rows.map((x, i) => `<tr><td class="num">${i + 1}</td><td><div class="ms-c">${$.SoloQ.ic(x.c)}${$.UI.esc(nm(x.c))}</div></td><td class="num">${x.g}</td><td class="num">${pc(x.pr)}</td><td class="num">${x.w}</td><td class="num ${x.g >= 3 ? (x.wr >= .6 ? 'good' : x.wr <= .4 ? 'bad' : '') : ''}">${pc(x.wr)}</td><td class="num">${x.kda.toFixed(1)}</td>
          <td class="cs-users">${x.users.map(([pid, r]) => `<span data-pid="${pid}"><b>${$.UI.esc(who(pid))}</b> ${r[0]}판 ${pc(r[1] / r[0])}</span>`).join('')}</td></tr>`).join('')}</tbody></table>` : '';
    } else {
      let rows = Object.entries(M.p).map(([pid, m]) => {
        const h = $.Player.find(pid), list = Object.entries(m).map(([c, r]) => ({ c, g: r[0], w: r[1] })).sort((a, b) => b.g - a.g || b.w - a.w);
        const g = list.reduce((s, x) => s + x.g, 0), w = list.reduce((s, x) => s + x.w, 0);
        return { pid, p: h ? h.p : { name: pid, role: '' }, t: h && h.t, g, w, wr: g ? w / g : 0, n: list.length, list };
      });
      const tms = [...new Map(rows.filter(r => r.t).map(r => [r.t.id, r.t])).values()].sort((a, b) => a.short.localeCompare(b.short));
      if (f.team !== 'all' && !tms.some(t => t.id === f.team)) f.team = 'all';
      rows = ord(rows.filter(r => f.team === 'all' || (r.t && r.t.id === f.team)), (a, b) => b.g - a.g);
      count = `${rows.length}명`;
      body = (rows.length ? `<div class="cs-team">${sel('team', [['all', '모든 팀'], ...tms.map(t => [t.id, t.name])])}</div>` : '') + (rows.length ? `<table class="rs-table cs-table"><thead><tr><th class="num">#</th><th>선수</th><th>팀</th>${th('g', '세트')}${th('wr', '승률')}${th('n', '챔피언 수')}<th>챔피언 (판 · 승률)</th></tr></thead>
        <tbody>${rows.slice(0, 200).map((r, i) => `<tr data-pid="${r.pid}" class="${r.t && r.t.id === my.id ? 'mine' : ''}"><td class="num">${i + 1}</td><td><span class="ps-pl">${$.G.pos(r.p.role)}<b>${$.UI.esc(r.p.name)}</b></span></td><td>${r.t ? `<span class="fx-team">${$.G.team(r.t, 'xs')}<b>${$.UI.esc(r.t.short)}</b></span>` : '-'}</td><td class="num">${r.g}</td><td class="num">${pc(r.wr)}</td><td class="num">${r.n}</td>
          <td class="cs-pool">${r.list.slice(0, 6).map(x => `<span title="${$.UI.esc(nm(x.c))} ${x.g}판 ${x.w}승">${$.SoloQ.ic(x.c)}<small>${x.g} · ${pc(x.w / x.g)}</small></span>`).join('')}</td></tr>`).join('')}</tbody></table>` : '');
    }
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head"><div class="rs-title"><h2>챔피언 통계 <small>${f.ev === 'career' ? '통산' : `${Y} 시즌`}</small></h2><span>공식 경기 세트 기록 · 열 이름을 누르면 정렬 · 선수를 누르면 프로필 · 이 화면이 생긴 뒤 치른 경기부터 집계됩니다</span></div></div>
        <div class="ch-bar">
          <div class="seg cs-md">${[['champ', '챔피언별'], ['player', '선수별']].map(([v, l]) => `<button class="${f.mode === v ? 'on' : ''}" data-m="${v}">${l}</button>`).join('')}</div>
          <div class="seg cs-lg">${['LCK', 'LPL', 'LEC', 'LCS', 'INTL'].map(l => `<button class="${f.league === l ? 'on' : ''}" data-l="${l}">${l === 'INTL' ? '국제대회' : l}</button>`).join('')}</div>
          ${sel('ev', [['all', `${Y} 시즌 전체`], ['career', '통산 (모든 시즌)'], ...evs.slice().reverse().map(e => [e.id, e.label])])}
          <span class="ch-count">${count}</span>
        </div>
        <div class="card rs-table-wrap" style="padding:0">${body || `<div class="fx-empty" style="padding:30px"><b>아직 기록이 없습니다</b><span>이 화면이 생긴 뒤 치른 공식 경기부터 챔피언 기록이 쌓입니다.</span></div>`}</div>
      </div>`;
    $.$('.cs-md', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; f.mode = b.dataset.m; f.sort = 'g'; f.desc = true; this.view(el); };
    $.$('.cs-lg', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; f.league = b.dataset.l; f.ev = 'all'; f.team = 'all'; this.view(el); };
    $.$$('select[data-cs]', el).forEach(s => s.onchange = () => { f[s.dataset.cs] = s.value; this.view(el); });
    $.$$('.cs-h', el).forEach(h => h.onclick = () => { const k = h.dataset.k; if (f.sort === k) f.desc = !f.desc; else { f.sort = k; f.desc = true; } this.view(el); });
    el.querySelectorAll('.cs-table').forEach(tb => tb.onclick = e => { const r = e.target.closest('[data-pid]'); if (r) $.Player.open(r.dataset.pid); });
  },
};

// ---------- Season.rate · Season.champions에 붙는 처리 (시즌 모듈이 있으면 season.ts가 부른다) ----------
// 세트마다 선수 시즌 기록(옛 awards)
export function awardsRate(series, m) {
    series.games.forEach((x, gi) => {
      const res = x.result; if (!res) return;
      if (res.stats && res.stats.length) res.stats.forEach(([pid, , k, d, a], i) => { const won = res.stats.length === 10 && res.teams ? res.teams[i < 5 ? 'B' : 'R'] === res.win : ($.Player.find(pid) || { t: {} }).t.id === res.win; Awards.add(pid, m, 6.5 + ($.Season.rating(k, d, a, won, res.mvp === pid) - 6.5) * .7, won, res.mvp === pid, [k, d, a]); });   // 정밀 엔진(우리 경기)은 KDA로 평점이 더 벌어져 경량 시뮬 폭에 맞춘다
      else [m.t1, m.t2].forEach(tid => { const t = $.Schedule.team(tid); if (!t) return; $.Draft.lineup(t).forEach(p => { if (!p) return; const won = tid === res.win; Awards.add(p.id, m, 6.3 + (won ? .6 : -.5) + ($.G.rand(p.id + m.id + gi, 'rt') - .5) * 2 + (res.mvp === p.id ? .9 : 0), won, res.mvp === p.id); }); });
    });
}
// 최종 Season.rate 뒤 처리, 옛 순서대로: 시즌 기록(awards) → 대회별 선수 기록(pstats) → 챔피언 통계(champledger)
export function recordsRate(series, m) {
  awardsRate(series, m);
  try { PStats.add(series, m); } catch (e) { console.warn('[pstats]', e); }
  try { CLedger.add(series, m); } catch (e) { console.warn('[cledger]', e); }
}
// 최종 Season.champions: 새 우승이 정해지면 시상 (옛 awards)
export function recordsChampions(champs) {
  const before = new Set(Object.keys($.App.state.champs || {}));
  champs();
  Object.entries($.App.state.champs || {}).filter(([id]) => !before.has(id)).forEach(([id, tid]) => { try { Awards.won(id, tid); } catch (e) { console.warn('[awards]', e); } });
}

// js/awards.js 자리
export function install1() {
// Season.rate: 세트마다 선수 기록을 쌓는다 / Season.champions: 새 우승이 정해지면 시상
if (!flags.season) (() => {   // 시즌 모듈이 있으면 Season.rate · champions에서 (season.ts)
  const rate = $.Season.rate.bind($.Season);
  $.Season.rate = (series, m) => {
    rate(series, m);
    awardsRate(series, m);
  };
  const champs = $.Season.champions.bind($.Season);
  $.Season.champions = () => {
    const before = new Set(Object.keys($.App.state.champs || {}));
    champs();
    Object.entries($.App.state.champs || {}).filter(([id]) => !before.has(id)).forEach(([id, tid]) => { try { Awards.won(id, tid); } catch (e) { console.warn('[awards]', e); } });
  };
})();
$.Engine.on(today => {
  if (!$.App.state.teamId) return;
  Awards.vets();
  if (typeof $.PPCareer !== 'undefined' && !$.PPCareer.data) $.PPCareer.load();   // 신인상 판단에 실제 경력을 쓴다
  if (today.slice(5) === Awards.GALA) Awards.gala(today.slice(0, 4));
});
document.addEventListener('DOMContentLoaded', () => {
  $.Router.onRoute(() => setTimeout(() => Awards.flush(), 600));
  setInterval(() => { if ($.App.state && $.App.state.aw && $.App.state.aw.cele && $.App.state.aw.cele.length) Awards.flush(); }, 2000);
});
}
// js/pstats.js 자리
export function install2() {
$.Views['match-stats'] = el => PStats.view(el);
$.Engine.on(() => {
  const Y = $.Schedule.season && $.Schedule.season(); if (!Y || ($.App.state.pruned || 0) >= Y - 1) return;
  const my = $.App.state.teamId, S = $.App.state.season || {};
  ($.Schedule.all || []).forEach(m => { if (m.year >= Y || m.t1 === my || m.t2 === my) return; const r = S[m.id]; if (r && r.games) r.games.forEach(g => { delete g.s; delete g.picks; delete g.pp; }); });
  $.App.state.pruned = Y - 1;
});
// 2시즌 전보다 오래된 다른 팀 경기는 시리즈 점수만 남긴다 (세트 상세 삭제). 저장 공간: 시즌이 쌓이면 브라우저 한도(약 5MB)를 넘어 저장이 실패했다 — 베타 제보
$.Engine.on(() => {
  const Y = $.Schedule.season && $.Schedule.season(); if (!Y || ($.App.state.pruned2 || 0) >= Y - 2) return;
  const my = $.App.state.teamId, S = $.App.state.season || {};
  ($.Schedule.all || []).forEach(m => { if (m.year >= Y - 1 || m.t1 === my || m.t2 === my) return; const r = S[m.id]; if (r && r.games) delete r.games; });
  $.App.state.pruned2 = Y - 2;
});

// Season.rate 뒤에 대회별 기록을 쌓는다 (Awards 보강 다음)
if (!flags.season) (() => { const rate = $.Season.rate.bind($.Season); $.Season.rate = (series, m) => { rate(series, m); try { PStats.add(series, m); } catch (e) { console.warn('[pstats]', e); } }; })();
}
// js/champledger.js 자리
export function install3() {
$.Views['match-champ-stats'] = el => CLedger.view(el);

// Season.rate 뒤에 챔피언 기록을 쌓는다 (PStats와 같은 자리)
if (!flags.season) (() => { const rate = $.Season.rate.bind($.Season); $.Season.rate = (series, m) => { rate(series, m); try { CLedger.add(series, m); } catch (e) { console.warn('[cledger]', e); } }; })();
}
