// 스크림 · 컵 드래프트 · 인터뷰 · 관계 · 커뮤니티 · 면담 · 아시안게임 (3.0.0 7단계): 옛 js/scrim.js + cupdraft.js + interviews.js + community.js + meet.js + asiangames.js
//   한 벌로 편 것: Scrim.days · today · go · Meet.topics · react (옛 away.js의 선수 일정 처리, 일정 모듈이 있으면)
//   그대로 감싸는 것: community의 World.apply(하루 진행 모듈을 옮길 때) · actlog · fantasy의 Scrim.finish · fantasy의 Rel.add. 화면(Views · Community 화면)은 10단계
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { ScheduledMatch, LeagueEvent, Player, Team, Message } from '../types/game';
import type { DraftState } from '../draft/types';
import { openMeeting } from '../ui/react';
import type { Dict } from '../engine/types';
import { showCupDraft, showCupGroups } from '../ui/react';
import { flags } from './flags';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['App', 'Awards', 'Away', 'Career', 'Champions', 'Clock', 'Cond', 'Draft', 'Engine', 'Fame', 'Fin', 'Fmt', 'G', 'Inbox', 'Life', 'Links', 'Market', 'Nav', 'Persona', 'Player', 'Portal', 'Recap', 'Results', 'Rivalry', 'Roster', 'Router', 'SaveSystem', 'Schedule', 'Season', 'Sim', 'StaffC', 'Store', 'UI', 'Views', 'World'] as const;
export function link(env: Env) { $ = env; flags.people = true; }

// ---------- js/scrim.js ----------
export const Scrim: Dict = {
  list() { const L = ($.App.state.scrims ||= []); L.forEach((s, i) => { s.id ||= 's' + i + ':' + s.date + ':' + s.team; }); return L; },   /* id 없는 예전 세이브도 여기서 붙여 막힌 진행을 푼다 */
  // 공식전이 있는 날 (우리 · 상대)
  busy(teamId: string, ymd: string) { return $.Schedule.all.some((m) => (m.t1 === teamId || m.t2 === teamId) && m.t.slice(0, 10) === ymd); },
  // 선수단 일정(away)이 있으면: 팀 일정 날은 잡을 수 없다 · 그날 잡힌 스크림은 취소 · 그날은 스크림을 못 한다
  days(oppId: string) { const L = this.daysBase(oppId); return flags.away ? L.filter((d: string) => !$.Away.teamOn(d)) : L; },
  today() { if (!flags.away) return this.todayBase(); const d = $.Clock.today(), ev = $.Away.teamOn(d); if (!ev) return this.todayBase(); ($.App.state.scrims || []).forEach((s) => { if (s.on === d && !s.result && s.status === 'accepted') { s.status = 'cancelled'; s.why = ev; } }); return null; },
  go(s: any) { if (flags.away) { const ev = $.Away.teamOn(); if (ev) { $.UI.toast(`오늘은 선수단 일정(${ev})이 있어 스크림을 할 수 없습니다.`, 3500); return; } } return this.goBase(s); },
  daysBase(oppId: string) { const out: any[] = []; for (let i = 1; i <= 7; i++) { const d = $.Store.addDays($.Clock.today(), i); if (!this.busy($.App.state.teamId, d) && !this.busy(oppId, d) && !this.list().some((s: any) => s.on === d && s.status !== 'declined')) out.push(d); } return out; },
  todayBase() { const d = $.Clock.today(); return this.list().find((s: any) => s.status === 'accepted' && s.on === d && !s.result) || null; },
  // 스크림 날: 바로 밴픽으로
  goBase(this: any, s: any = this.today()) {
    if (!s) return;
    const miss = $.Draft.missing(); if (miss.length) { $.UI.toast(`${miss.map((r: any) => $.G.ROLE_KO[r]).join('·')} 주전이 없어 스크림을 할 수 없습니다.`, 4000); $.Router.go('roster-first-team'); return; }
    const D = $.Draft.st(); if (!D || D.scrim !== s.id) { $.App.state.draft = null; $.Draft.start({ opp: s.team, side: 'B', mode: 'direct', bo: s.sets, scrim: s.id, fixed: s.sets }); }
    $.Router.go('match-draft');
  },
  find(id: any) { return this.list().find((s: any) => s.id === id); },
  // 남은 판을 코치가 치른다
  autoPlay(s: any, series: any) {
    series ||= { key: 'scrim:' + s.id, bo: s.sets, fixed: s.sets, games: [] };
    series.games = series.games.filter((x: any) => x.result);
    const my = $.App.state.teamId;
    while (series.games.length < s.sets) {
      const blue = series.games.length % 2 ? s.team : my, red = blue === my ? s.team : my;
      const S = $.Draft.make({ series, teams: { B: blue, R: red }, us: blue === my ? 'B' : 'R', mode: 'delegate' });
      $.Draft.auto(S);
      const g = $.Sim.create(S, S.game); let n = 0; while (!g.over && n++ < 4000) $.Sim.step(g);
      series.games[series.games.length - 1].result = $.Season.gameResult(g);
    }
    return series;
  },
  async autoPlayAsync(s: any, series: any) {
    const off = $.Season.busyOn();
    try {
      series ||= { key: 'scrim:' + s.id, bo: s.sets, fixed: s.sets, games: [] };
      series.games = series.games.filter((x: any) => x.result);
      const my = $.App.state.teamId;
      while (series.games.length < s.sets) {
        const blue = series.games.length % 2 ? s.team : my, red = blue === my ? s.team : my;
        const S = $.Draft.make({ series, teams: { B: blue, R: red }, us: blue === my ? 'B' : 'R', mode: 'delegate' });
        $.Draft.auto(S);
        const g = await $.Season.simAsync(S);
        series.games[series.games.length - 1].result = $.Season.gameResult(g);
      }
      return series;
    } finally { off(); }
  },
  // 판마다 한 줄: 승패 · 시간 · 킬 · 가장 잘한 선수 (예전에는 '밀렸습니다' 한 줄뿐이라 어떤 경기였는지 알 수 없었다)
  lines(series: Dict): string {
    const my = $.App.state.teamId;
    return series.games.filter((x: Dict) => x.result).map((x: Dict, i: number) => {
      const r = x.result, us = r.teams && r.teams.R === my ? 'R' : 'B', k = r.kills || {}, mvp = r.mvp && $.Player.find(r.mvp);
      return `${i + 1}판 ${r.win === my ? '승' : '패'} · ${Math.round(r.t / 60)}분 · 킬 ${k[us] || 0}:${k[us === 'B' ? 'R' : 'B'] || 0}${mvp ? ` · 최고의 선수 ${mvp.p.name}` : ''}`;
    }).join('\n');
  },
  finish(id: any, series: any, coach?: boolean) {   // coach: 날이 지나 코치가 대신 치렀다
    const s = this.find(id); if (!s || s.result) return;
    const my = $.App.state.teamId, w = series.games.filter((x: any) => x.result && x.result.win === my).length, n = series.games.filter((x: any) => x.result).length;
    s.result = `${w}:${n - w}`; s.games = series.games.filter((x: any) => x.result).map((x: any) => ({ win: x.result.win, t: x.result.t, k: x.result.kills }));
    const o = $.Schedule.team(s.team), t = $.Roster.team();
    $.Inbox.push({ from: { name: `${((t.staff || [])[1] || (t.staff || [])[0] || {}).name || '코치'} 코치`, role: 'coach' }, subject: `${o!.short} 스크림 결과 ${s.result}`, link: 'training-scrims',
      body: `${$.Sim.josa(o!.name, '과', '와')}의 스크림 ${n}판을 ${$.Sim.josa(s.result, '으로', '로')} 마쳤습니다.${coach ? ' 그날 직접 치르지 않아 코치가 대신 진행했습니다.' : ''}\n\n${this.lines(series)}\n\n${w > n / 2 ? '준비한 운영이 잘 통했습니다.' : w === n / 2 ? '주고받은 스크림이었습니다. 보완할 점을 정리하겠습니다.' : '초반 설계에서 밀렸습니다. 다음 스크림 전에 보완하겠습니다.'}` });
    if ($.App.state.draft && $.App.state.draft.scrim === id) $.App.state.draft = null;
    if ($.App.state.plans) delete $.App.state.plans['scrim:' + id];   // 끝난 스크림의 밴픽 기록은 더 쓰지 않는다 (예전에는 세이브에 계속 쌓였다)
    // 결과가 나오면 바로 저장: 예전에는 날짜를 넘길 때만 저장해, 스크림 뒤 페이지가 다시 읽히면(휴대폰 메모리 부족 · 탭 전환) 스크림과 그날 진행이 사라졌다 — 제보
    //   판타지 보상 · 기록(js/fantasy.js · actlog.js의 감싼 finish)까지 반영된 뒤 저장하도록 한 박자 뒤에
    setTimeout(() => { try { $.SaveSystem.autosave(); $.SaveSystem.keep(true); } catch (e: any) { console.warn('[scrim] 저장', e); } }, 0);
  },
};

// ---------- js/cupdraft.js ----------
export const CupDraft: Dict = {
  st() { return ($.App.state.cupDraft ||= {}); },
  v2() { return !!$.App.state.cupV2; },
  seeds(Y: number) {
    const tpl = $.Schedule.tpl, ids = $.App.db.teams.filter((t) => t.league === 'LCK').map((t) => t.id);
    let order = Y === $.Schedule.BASE + 1 ? ((tpl.meta.seeds || {}).LCK || []) : (typeof $.Season !== 'undefined' && $.Season.leagueRank ? $.Season.leagueRank('LCK', Y - 1, `${Y - 1}-12-31`) : []);
    order = order.filter((id: string) => ids.includes(id));
    return [...order, ...ids.filter((id: string) => !order.includes(id))];
  },
  ev(Y: number) { return $.Schedule.events.find((x) => x.year === Y && x.base === 'lck-cup'); },
  day(Y: number) { const e = this.ev(Y); return e ? $.Store.addDays(e.pub, -2) : null; },   // 드래프트 날
  pw(id: string) { const t = $.Schedule.team(id); return t && typeof $.Season !== 'undefined' ? $.Season.power(t) : 60; },
  mineIn(Y: number) { const t = $.Roster.team(); return !!t && t.league === 'LCK' && !$.App.state.unemployed && this.seeds(Y).includes(t.id); },

  // ---------- 진행 상태 ----------
  fresh(Y: number) { const s = this.seeds(Y); return { A: [s[0]], B: [s[1]], log: [], done: false }; },
  // 지금 차례: { g: 'A' | 'B', by: 지목하는 팀 } (끝났으면 null)
  turn(d: any) { const n = d.A.length + d.B.length; if (n >= 10) return null; const g = d.log.length % 2 ? 'B' : 'A', L = d[g]; return { g, by: L[L.length - 1] }; },
  left(Y: number, d: any) { const used = new Set([...d.A, ...d.B]); return this.seeds(Y).filter((id: string) => !used.has(id)); },
  aiPick(Y: number, d: any, by: string) {
    const L = this.left(Y, d);
    return L.map((id: string) => [id, this.pw(id) + ($.G.rand(($.App.state.seed || '') + Y + by + id, 'cd2') - .5) * 4]).sort((a: any, b: any) => b[1] - a[1])[0][0];   // 전력순 + 가끔 오차
  },
  pick(Y: number, d: any, id: string) {
    const t = this.turn(d); if (!t || d.A.includes(id) || d.B.includes(id)) return;
    d[t.g].push(id); d.log.push([t.by, id, t.g]);
    if (!this.turn(d)) this.finish(Y, d);
  },
  // AI 차례를 한 번 진행 (우리 차례면 멈춤). 진행했으면 true
  aiStep(Y: number, d: any) { const t = this.turn(d); if (!t || (this.mineIn(Y) && t.by === $.App.state.teamId)) return false; this.pick(Y, d, this.aiPick(Y, d, t.by)); return true; },
  finish(Y: number, d: any) {
    d.done = true; d.by = d.by || 'live';
    $.Schedule.key = null; if ($.Schedule.ensure) $.Schedule.ensure();
    const T = (id: string) => ($.Schedule.team(id) || {}).short || id;
    if (typeof $.Market !== 'undefined') $.Market.post(`[LCK컵] ${Y} 그룹 드래프트 결과`, `바론 그룹: ${d.A.map(T).join(' · ')}\n장로 그룹: ${d.B.map(T).join(' · ')}\n\n두 그룹은 서로 맞붙고, 승점이 많은 그룹이 승리 그룹이 됩니다.`);
  },
  // 드래프트 상태 (새 방식). 드래프트 날 전에는 아직 저장하지 않은 빈 상태
  cur(Y: number) { const S = this.st(); return S[Y] || (S[Y] = this.fresh(Y)); },
  todayLive() { if (!this.v2() || !$.App.state.teamId || typeof $.Schedule === 'undefined' || !$.Schedule.events) return false; const Y = $.Schedule.season(), d = this.day(Y); if (!d || $.Clock.today() !== d || !this.mineIn(Y)) return false; return !this.cur(Y).done; },

  // ---------- 일정 연결 ----------
  get(Y: number) {
    if (!this.v2()) return this.legacyGet(Y);
    const S = this.st(); if (S[Y] && S[Y].done) return S[Y];
    // 드래프트 전 · 중: 임시로 AI끼리 끝까지 돌린 결과 (저장하지 않는다)
    const d = JSON.parse(JSON.stringify(S[Y] || this.fresh(Y)));
    let k = 0; while (this.turn(d) && k++ < 20) { const t = this.turn(d), id = this.aiPick(Y, d, t.by); d[t.g].push(id); d.log.push([t.by, id, t.g]); }
    return d;
  },
  tokenGroups(e: any) {
    const adj: Dict = {}; e.slots.forEach((s: any) => { if (s.a && s.b && s.a.startsWith('T:') && s.b.startsWith('T:')) { (adj[s.a] ||= new Set()).add(s.b); (adj[s.b] ||= new Set()).add(s.a); } });
    const col: Dict = {}, toks = Object.keys(adj);
    toks.forEach((t0) => { if (col[t0] != null) return; col[t0] = 0; const q = [t0]; while (q.length) { const u = q.shift(); adj[u!].forEach((v: string) => { if (col[v] == null) { col[v] = 1 - col[u!]; q.push(v); } }); } });
    return [toks.filter((t) => col[t] === 0).sort(), toks.filter((t) => col[t] === 1).sort(), col];
  },
  // Schedule.buildSeason 이 부른다: 토큰 → 팀. 새 방식은 슈퍼위크(Bo5)를 같은 순번끼리 (마지막 경기 = 주장끼리)
  map(e: any, Y: number) {
    const [g0, g1, col] = this.tokenGroups(e); if (g0.length !== 5 || g1.length !== 5) return null;
    const d = this.get(Y), m: Dict = {};
    if (this.v2()) {
      const sw = e.slots.filter((s: any) => s.bo === 5 && s.a && s.b && s.a.startsWith('T:') && s.b.startsWith('T:')).sort((a: any, b: any) => b.t.localeCompare(a.t));
      if (sw.length === 5) { sw.forEach((s: any, i: number) => { const [x, y] = col[s.a] === 0 ? [s.a, s.b] : [s.b, s.a]; m[x] = d.A[i]; m[y] = d.B[i]; }); if (Object.keys(m).length === 10) return m; }
    }
    g0.forEach((t: any, i: any) => { m[t] = d.A[i]; }); g1.forEach((t: any, i: any) => { m[t] = d.B[i]; });
    return m;
  },
  // ---------- 그룹 대항전 ----------
  battle(Y: number, ms: ScheduledMatch[]) {
    const d = this.get(Y), gOf = (id: string) => d.A.includes(id) ? 'A' : d.B.includes(id) ? 'B' : null, P: Dict = { A: 0, B: 0 }, SD: Dict = { A: 0, B: 0 }, row: Dict = {};
    [...d.A, ...d.B].forEach((id: string) => { row[id] = { id, w: 0, l: 0, sd: 0 }; });
    ms.forEach((m: ScheduledMatch) => { const r = $.Season.rec(m); if (!r) return; const [a, b] = $.Season.pair(m), w = r.w === 1 ? a : b, l = r.w === 1 ? b : a, ds = Math.abs(r.s1 - r.s2);
      if (row[w]) { row[w].w++; row[w].sd += ds; } if (row[l]) { row[l].l++; row[l].sd -= ds; }
      const g = gOf(w); if (g) { P[g] += m.bo === 5 ? 2 : 1; SD[g] += ds; SD[g === 'A' ? 'B' : 'A'] -= ds; } });
    const win = P.A !== P.B ? (P.A > P.B ? 'A' : 'B') : SD.A !== SD.B ? (SD.A > SD.B ? 'A' : 'B') : 'A';
    const rank = (L: string[]) => L.map((id: string) => row[id]).sort((x: any, y: any) => y.w - x.w || y.sd - x.sd || this.pw(y.id) - this.pw(x.id)).map((x: any) => x.id);
    return { P, SD, win, W: rank(d[win]), L: rank(d[win === 'A' ? 'B' : 'A']), row };
  },
  // Season.wireSeeds0 이 부른다: 조별리그가 끝난 뒤 대진 순서 (R1~R10)
  order(e: LeagueEvent, ms: ScheduledMatch[]) {
    if (!this.v2() || e.base !== 'lck-cup') return null;
    const B = this.battle(e.year, ms), pi = [...B.W.slice(2), ...B.L.slice(1, 4)].sort((x: string, y: string) => B.row[y].w - B.row[x].w || B.row[y].sd - B.row[x].sd || this.pw(y) - this.pw(x));
    return [B.W[0], B.W[1], B.L[0], ...pi, B.L[4]];
  },

  // ---------- 매일 ----------
  daily(today: string) {
    if (!this.v2()) return this.legacyDaily(today);
    const Y = $.Schedule.season(), e = this.ev(Y), D = this.day(Y); if (!e || !D) return;
    const S = this.st();
    if (this.mineIn(Y) && today === $.Store.addDays(D, -7) && $.Engine.once('cupd-pre:' + Y)) {
      const s = this.seeds(Y), T = (id: string) => $.Schedule.team(id)!.short;
      $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${Y} LCK컵 그룹 드래프트 (${$.Fmt.dayLabel(D)})`, link: 'match-cupdraft',
        body: `${$.Fmt.dayLabel(D)}에 LCK컵 그룹 드래프트가 열립니다.\n\n주장: ${T(s[0])}(바론 그룹) · ${T(s[1])}(장로 그룹)\n지목된 팀이 그 그룹의 다음 팀을 지목합니다. 두 그룹은 서로 맞붙고, 승점이 많은 그룹이 승리 그룹이 됩니다.` });
    }
    if (today === D && !(S[Y] && S[Y].done)) {
      if (this.mineIn(Y)) return 'LCK컵 그룹 드래프트 날입니다';
      const d = this.cur(Y); let k = 0; while (this.turn(d) && k++ < 20) this.aiStep(Y, d);
    }
    if (today > D && S[Y] && !S[Y].done) { const d = S[Y]; let k = 0; while (this.turn(d) && k++ < 20) { const t = this.turn(d); this.pick(Y, d, this.aiPick(Y, d, t.by)); } d.by = 'auto'; }   // 그날 안 끝냈으면 사무국이 마무리
  },

  // ---------- 화면 ----------
  async render(el: HTMLElement) { await $.Portal.ready; (this.v2() ? showCupDraft : showCupGroups)(el, this); },

  // ---------- 예전 세이브 (cupV2 없음): 이전 방식 그대로 ----------
  legacyPick(Y: any, cap: any, left: any) { const w = left.map((id: any, i: any) => [id, (i + 1) * (.6 + $.G.rand(($.App.state.seed || '') + Y + cap + id, 'cd'))]); return w.sort((a: any, b: any) => b[1] - a[1])[0][0]; },
  legacyAuto(Y: any) { const s = this.seeds(Y), A = [s[0]], B = [s[1]], left = s.slice(2); for (let i = 0; left.length; i++) { const cap = i % 2 ? B[0] : A[0], pick = this.legacyPick(Y, cap, left); left.splice(left.indexOf(pick), 1); (i % 2 ? B : A).push(pick); } return { A, B }; },
  legacyGet(Y: number) {
    const S = this.st(); if (S[Y]) return S[Y];
    const r = this.legacyAuto(Y), d: Dict = { A: r.A, B: r.B, by: 'auto' };
    if (Y === $.Schedule.BASE + 1 || (typeof $.Season !== 'undefined' && $.Season.done && $.Season.done(`${Y - 1}:lck-po`))) S[Y] = d;
    return d;
  },
  legacyDaily(today: any) {
    if ($.App.state.unemployed || !$.Roster.team()) return;
    const Y = $.Schedule.season(), e = this.ev(Y), s = this.seeds(Y); if (!e || !(s.indexOf($.App.state.teamId) < 2 && $.Roster.team().league === 'LCK') || today >= e.pub) return;
    const d = this.legacyGet(Y);
    if (d.by !== 'user' && $.Engine.once('cupdraft:' + Y)) $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${Y} LCK컵 그룹 드래프트 (${$.Fmt.dayLabel(e.pub)}까지)`, priority: 'todo', link: 'match-cupdraft',
      body: `지난 시즌 성적으로 우리 팀이 LCK컵 그룹 주장이 됐습니다.\n\n상대 주장과 번갈아 나머지 팀을 우리 그룹으로 데려옵니다. 두 그룹은 서로 맞붙습니다. ${$.Fmt.dayLabel(e.pub)} 일정 발표 전까지 정하지 않으면 사무국이 대신 정합니다.` });
  },
};

// ---------- js/interviews.js ----------
export const Talk: Dict = {
  st() { return ($.App.state.talk ||= { trash: {}, promise: null, predict: {} }); },
  my() { return $.Roster.team(); },
  r(k: string) { return $.G.rand(($.App.state.seed || '') + ':talk:' + k, 'tk'); },
  // 중요 경기: 플레이오프 · 국제대회 · 리그 상위 3팀
  big(m: ScheduledMatch) {
    const e = $.Schedule.eventOf(m); if (e && (e.kind === 'playoffs' || e.kind === 'intl')) return true;
    if (typeof $.Rivalry !== 'undefined' && $.Rivalry.ofMatch(m)) return true;
    const o = $.Schedule.opponent(m, $.App.state.teamId); if (!o) return false;
    const rows = $.Results.officialTable(o.league, $.Results.current(o.league).ids); return rows.slice(0, 3).some((x: any) => x.t.id === o.id);
  },
  push(msg: any) { const { due, ...m } = msg; if (due != null) m.ctx = { ...(m.ctx || {}), on: typeof due === 'string' ? due : $.Store.addDays($.Clock.today(), due) }; $.Inbox.push({ priority: 'todo', ...m }); },   // due: 답변 기한 (일 수 또는 날짜). 지나면 답할 수 없다

  daily(today: string) {
    const t = this.my(); if (!t) return;
    const Y = $.Schedule.season(), S = this.st();
    // 1. 시즌 각오: 첫 공식 대회 7일 전
    const first = $.Schedule.firstEvent(t.league, $.Store.addDays(today, -1));
    if (first && $.Fmt.daysBetween(today, first.start) === 7 && $.Engine.once('talk:season:' + Y)) {
      const rivals = $.App.db.teams.filter((x) => x.league === t.league && x.id !== t.id).sort((a, b) => $.Season.power(b) - $.Season.power(a)).slice(0, 3);
      this.push({ from: { name: '구단 홍보팀', role: 'board' }, subject: `${Y} 시즌 각오 인터뷰`, ctx: {}, due: $.Store.addDays(first.start, -1),
        body: `개막을 앞두고 방송사 인터뷰가 잡혔습니다. 기자가 이번 시즌 목표를 묻습니다.`,
        choices: [
          { label: '"우승 말고는 생각하지 않습니다"', fx: { fans: 4, media: 2, board: 1 }, reply: '팬들이 들끓습니다. 다만 결과가 따라오지 않으면 부담이 될 겁니다.' },
          { label: '"한 경기씩 차근차근 하겠습니다"', fx: { media: 1, squad: 1 }, reply: '무난한 답변이었습니다.' },
          { label: '"국제대회 진출이 첫 목표입니다"', fx: { fans: 2, board: 2 }, reply: '이사회가 현실적인 목표를 반겼습니다.' },
        ] });
      this.push({ from: { name: '방송사 기자', role: 'media' }, subject: `우리 팀 말고 우승 후보를 꼽는다면?`, ctx: {}, due: $.Store.addDays(first.start, -1),
        body: `인터뷰 마지막 질문입니다. "${$.Sim.josa(t.short, '을', '를')} 빼고 이번 시즌 가장 강한 팀은 어디라고 보십니까?"`,
        choices: [...rivals.map((x) => ({ label: x.name, act: 'predict', arg: x.id, fx: { media: 1 }, reply: `${$.Sim.josa(x.short, '을', '를')} 꼽았습니다. 상대 팀 팬들 사이에서 화제가 됐습니다.` })),
          { label: '"우리 팀 말고는 없습니다"', fx: { fans: 2, media: -1 }, reply: '자신감 있는 답변에 팬들이 환호했지만 다른 팀 팬들은 불편해합니다.' }] });
    }
    // 2. 개인 방송 요청 (한 달에 한 번쯤, 비시즌에 더 자주)
    if (this.r(today + 'stream') < ($.Market.stove(today) ? .06 : .025)) {
      const ps = t.players.filter((x: Player) => x.role !== 'COACH'), p = ps[Math.floor(this.r(today + 'sp') * ps.length)];
      const S = ($.App.state.talkGap ||= {}), gap = (d?: string) => !d || $.Fmt.daysBetween(d, today) >= 30, gapP = (d?: string) => !d || $.Fmt.daysBetween(d, today) >= 90;   // 같은 요청이 몇 주마다 돌아오지 않게: 팀 전체 30일 · 같은 선수 90일에 한 번
      if (p && gap(S.stream) && gapP(S['stream:' + p.id]) && $.Engine.once('talk:stream:' + p.id + ':' + today.slice(0, 7)) && (S.stream = S['stream:' + p.id] = today)) this.push({ from: { name: p.name, role: 'player', photo: p.photo }, subject: `${p.name}, 개인 방송을 하고 싶다고 합니다`, due: 3, ctx: { pid: p.id, player: p.name },
        body: [`감독님, 쉬는 날 개인 방송을 좀 하고 싶습니다. 팬들이 계속 요청하기도 하고요. 연습에는 지장 없게 하겠습니다.`, `감독님, 팬분들이 방송 언제 하냐고 계속 물어보셔서요. 쉬는 날에 두세 시간 정도만 켜도 될까요?`, `감독님, 솔랭 방송을 해 보고 싶습니다. 연습 겸 할 수 있어서 손해는 없을 것 같아요.`][Math.floor(this.r(today + 'sv') * 3)],
        choices: [
          { label: '허락한다', fx: { fans: 2, morale: 1 }, act: 'condDelta', arg: -1, reply: '팬들이 반가워합니다. 다만 연습 시간이 조금 줄었습니다.' },
          { label: '시즌 중에는 짧게만 하라고 한다', fx: { fans: 1 }, reply: '선수가 수긍했습니다.' },
          { label: '지금은 연습에 집중하라고 한다', fx: { morale: -1 }, act: 'condDelta', arg: .5, reply: '선수가 조금 서운해합니다.' },
        ] });
    }
    // 3. 스폰서 촬영 (두 달에 한 번쯤)
    if (false && this.r(today + 'spon') < .018 && $.Engine.once('talk:sponsor:' + today.slice(0, 7))) {   // 실제 스폰서 행사로 바뀜 (js/finance2.js SponEv)
      const pay = Math.round((2 + (t.rep || 2)) * 1e7);
      this.push({ from: { name: '구단 마케팅팀', role: 'board' }, subject: '스폰서 광고 촬영 요청', due: 3, ctx: { ledger: '스폰서 촬영' },
        body: `스폰서가 선수단 광고 촬영을 요청했습니다. 하루 일정이 통째로 빠집니다. 촬영비는 약 ${$.Player.money(pay / 1e8)} 원입니다.`,
        choices: [
          { label: '촬영한다', fx: { money: pay, board: 2, fans: 1 }, act: 'condAll', arg: -.5, reply: '촬영을 마쳤습니다. 선수들이 조금 지쳤습니다.' },
          { label: '시즌 일정상 미룬다', fx: { board: -1 }, reply: '스폰서가 아쉬워했습니다.' },
        ] });
    }
    // 4. 중요 경기 전 티저 트래시토크 (2일 전)
    $.Schedule.forTeam(t.id).filter((m) => m.t1 && m.t2 && $.Fmt.daysBetween(today, m.t) === 2 && !$.Season.st()[m.id] && this.big(m)).forEach((m) => {
      if (S.teaser && $.Fmt.daysBetween(S.teaser, today) < 10 && !/^(grand )?finals?$/i.test(m.tab || '')) return;   // 큰 경기가 이어져도 열흘에 한 번까지 (결승은 언제나)
      if (!$.Engine.once('talk:trash:' + m.id)) return;
      S.teaser = today;
      const say = (k: string, L: string[]) => this.say(m.id, 'tz' + k, L), o = $.Schedule.opponent(m, t.id);
      this.push({ from: { name: '구단 콘텐츠팀', role: 'board' }, subject: `${o!.short}전 티저 촬영 — 트래시토크 허용할까요?`, ctx: { mid: m.id },
        body: say('b', [
          `${o!.name}전을 앞두고 티저 영상을 찍습니다. 선수들이 상대를 도발하는 멘트를 넣고 싶어 합니다.`,
          `${o!.name}전 예고 영상 대본이 나왔습니다. 상대 선수 이름을 직접 부르는 장면이 있어 감독님 확인이 필요합니다.`,
          `이틀 뒤 ${o!.name}전입니다. 촬영장에서 선수들이 "이번엔 세게 가자"며 도발 멘트를 여러 개 준비해 왔습니다.`,
          `${o!.name} 쪽 티저에 우리를 겨냥한 듯한 말이 있었습니다. 우리 티저에서도 받아치자는 의견이 나옵니다.`,
        ]) + '\n\n허용하면 분위기는 확실히 올라가지만, 지면 그대로 돌아옵니다.',
        choices: [
          { label: '허용한다', act: 'trash', arg: m.id, fx: { fans: 3, moraleAll: 1, media: 1 }, reply: say('y', ['티저가 화제가 됐습니다. 이제 이겨야 합니다.', '공개하자마자 댓글이 쏟아집니다. 물러설 곳이 없어졌습니다.', '상대 팬들까지 영상을 퍼 나르고 있습니다. 경기 날이 기다려집니다.']) },
          { label: '허용하지 않는다', reply: say('n', ['무난한 티저로 갑니다.', '선수들이 아쉬워하지만 담백한 영상으로 마무리했습니다.', '도발 대신 훈련 장면을 담았습니다.']) },
        ] });
    });
    // 6. 후보 선수의 출전 요청 (후보가 있을 때 두 달에 한 번쯤)
    const lp = $.App.state.lp || {}, subs = t.players.filter((p: Player) => p.sub && p.role !== 'COACH' && !(lp[p.id] && $.Fmt.daysBetween(lp[p.id], today) <= 14));   // 최근 2주 안에 공식전에 뛴 후보(라커룸 교체 · 로테이션)는 출전 기회를 묻지 않는다
    const soon = (a: string, z: string) => $.Schedule.forTeam(t.id).some((m) => { const d = m.t.slice(0, 10); return d > a && d <= z; });
    if (subs.length && !S.promise && this.r(today + 'sub') < .02 && soon(today, $.Store.addDays(today, 14))) {   // 2주 안에 경기가 있을 때만
      const p = subs[Math.floor(this.r(today + 'sb') * subs.length)];
      if ($.Engine.once('talk:sub:' + p.id + ':' + today.slice(0, 7))) this.push({ from: { name: p.name, role: 'player', photo: p.photo }, subject: `${p.name}, 출전 기회를 묻습니다`, due: 3, ctx: { pid: p.id, player: p.name },
        body: `감독님, 저도 준비는 되어 있습니다. 언제쯤 경기에 나갈 수 있을까요?`,
        choices: [
          { label: '2주 안에 기회를 주겠다고 약속한다', act: 'subPromise', arg: p.id, fx: { morale: 2 }, reply: '선수가 기대에 차 있습니다. 약속을 지키지 않으면 실망이 클 겁니다.' },
          { label: '연습에서 증명하라고 한다', fx: { morale: ((p.attributes || {}).hidden || {}).ambition >= 14 ? 1 : -1 }, reply: '선수가 고개를 끄덕였습니다.' },
          { label: '지금은 주전 체제를 바꿀 생각이 없다', fx: { morale: -2, squad: -1 }, reply: '선수가 실망한 기색입니다.' },
        ] });
    }
    // 약속 기한
    if (S.promise && today > S.promise.due) {
      const hit = $.Player.find(S.promise.pid);
      // 그사이 우리 경기가 없었으면 어긴 게 아니다: 다음 경기까지 기다린다 (휴식기에 약속하면 무조건 벌점을 받던 것)
      if (hit && hit.t === t && !soon($.Store.addDays(S.promise.due, -14), $.Store.addDays(today, -1))) { S.promise.due = $.Store.addDays(today, 7); return; }
      if (hit && hit.t === t) { $.World.apply({ morale: -4, squad: -2 }, { pid: hit.p.id, player: hit.p.name, why: '출전 약속 어김' }); $.Inbox.push({ from: { name: hit.p.name, role: 'player', photo: hit.p.photo }, subject: `${hit.p.name}, 약속이 지켜지지 않았다며 실망했습니다`, body: '감독님이 기회를 주신다고 하셨는데… 솔직히 실망했습니다.', priority: 'normal' }); }
      S.promise = null;
    }
  },

  /** 같은 상황에도 말이 매번 똑같지 않게: 경기마다 정해진 한 가지를 고른다 (효과는 같고 말만 다르다) */
  say(id: string, key: string, L: string[]) { return L[Math.floor($.G.rand(($.App.state.seed || '') + id, 'say:' + key) * L.length)]!; },

  // 공식전 시리즈가 끝난 뒤 (Season.recordSeries)
  after(m: ScheduledMatch, series: any) {
    const t = this.my(); if (!t || $.App.state.unemployed || (m.t1 !== t.id && m.t2 !== t.id)) return;
    const S = this.st(), sc = $.Season.seriesScore(series), o = $.Schedule.opponent(m, t.id), won = (sc[t.id] || 0) > (sc[o!.id] || 0);
    // 트래시토크 결과
    if (S.trash[m.id]) {
      delete S.trash[m.id];
      if (won) { $.World.apply({ fans: 2, media: 1 }, {}); $.Market.post(`[이슈] 도발하고 이겼다… ${t.short}, ${o!.short}전 티저 화제`, `경기 전 도발 티저를 공개했던 ${$.Sim.josa(t.name, '이', '가')} ${$.Sim.josa(o!.name, '을', '를')} 꺾었습니다. 팬들은 "말한 대로 했다"며 열광하고 있습니다.`, null); }
      else { $.World.apply({ fans: -5, media: -3, moraleAll: -1 }, { why: '도발 티저 역풍' }); $.Market.post(`[이슈] 도발 티저의 역풍… ${t.short}, ${o!.short}에 패배`, `경기 전 상대를 도발했던 ${$.Sim.josa(t.name, '이', '가')} ${o!.name}에 졌습니다. 커뮤니티에는 조롱 섞인 반응이 쏟아지고 있습니다.`, null); }
    }
    // 후보 약속: 그 선수가 뛰었으면 지킨 것
    if (S.promise && series.games.some((x: any) => x.result && x.result.stats && x.result.stats.some((s: any) => s[0] === S.promise.pid))) { const hit = $.Player.find(S.promise.pid); if (hit) $.World.apply({ morale: 2, squad: 1 }, { pid: hit.p.id, player: hit.p.name, why: '출전 약속 지킴' }); S.promise = null; }
    // ---------- 경기 후 감독 한마디 (FM 팀 토크): 공식 매치마다, 이겼는지 · 졌는지에 따라 선택지가 다르다 ----------
    const ids = new Set(t.players.map((p: Player) => p.id)), pog: Dict = {}, rat: Dict = {};
    series.games.forEach((x: DraftState) => { const r = x.result; if (!r) return; if (r.mvp && ids.has(r.mvp)) pog[r.mvp] = (pog[r.mvp] || 0) + 1; (r.stats || []).forEach(([pid]: [string], i: number) => { if (ids.has(pid)) (rat[pid] ||= []).push($.Season.lineRate(r, i)); }); });
    const avg = (pid: string) => (rat[pid] || []).reduce((a: number, b: number) => a + b, 0) / ((rat[pid] || []).length || 1);
    const best = Object.keys(pog).sort((a, b) => pog[b] - pog[a] || avg(b) - avg(a))[0] || Object.keys(rat).sort((a, b) => avg(b) - avg(a))[0];
    const worst = Object.keys(rat).sort((a, b) => avg(a) - avg(b))[0];
    const fin = /^(grand )?finals?$/i.test(m.tab || ''); const nm = (id: string) => ($.Player.find(id) || { p: { name: '' } }).p.name, sw = (sc[t.id] || 0), sl = (sc[o!.id] || 0), clean = won ? sl === 0 : sw === 0;
    const say = (k: string, L: string[]) => this.say(m.id, k, L), diff = Math.abs(sw - sl);
    if ($.Engine.once('talk:team:' + m.id)) this.push({ from: { name: '라커룸', role: 'coach' }, subject: `${o!.short}전 ${won ? '승리' : '패배'} — 선수단에게 한마디`, priority: 'normal', due: 0, ctx: { best, worst, won, clean },
      body: `${o!.name}전 ${sw}:${sl} ${won ? '승리' : '패배'}. ${say('tb', won ? clean ? [
        '선수들이 라커룸에 모였습니다. 감독님의 한마디를 기다리고 있습니다.', '한 세트도 내주지 않았습니다. 라커룸이 시끌벅적합니다.', '깔끔한 완승입니다. 장비를 정리하던 선수들이 감독님을 바라봅니다.', '웃음소리가 복도까지 들립니다. 들어서자 선수들이 자리에 앉습니다.',
      ] : diff === 1 ? [
        '끝까지 손에 땀을 쥐게 한 경기였습니다. 선수들이 긴 숨을 내쉽니다.', '마지막 세트까지 간 접전이었습니다. 지쳤지만 표정은 밝습니다.', '아슬아슬했지만 이겼습니다. 선수들이 감독님의 한마디를 기다립니다.', '한 끗 차이였습니다. 몇몇은 아직 손이 떨린다고 합니다.',
      ] : ['선수들이 라커룸에 모였습니다. 감독님의 한마디를 기다리고 있습니다.', '한 세트를 내줬지만 흐름은 놓치지 않았습니다. 분위기가 좋습니다.', '선수들이 하이파이브를 나누며 돌아왔습니다.'] : clean ? [
        '라커룸이 조용합니다. 아무도 먼저 입을 열지 않습니다.', '선수들이 라커룸에 모였습니다. 감독님의 한마디를 기다리고 있습니다.', '한 세트도 따내지 못했습니다. 선수들이 바닥만 보고 있습니다.', '헤드셋을 내려놓은 선수들이 말없이 앉아 있습니다.',
      ] : diff === 1 ? [
        '한 세트가 모자랐습니다. 다들 아쉬움을 감추지 못합니다.', '마지막 세트의 한타 하나가 갈랐습니다. 선수들이 그 장면을 곱씹고 있습니다.', '이길 수 있던 경기였습니다. 라커룸 공기가 무겁습니다.', '접전 끝에 졌습니다. 누군가 조용히 책상을 칩니다.',
      ] : ['선수들이 라커룸에 모였습니다. 감독님의 한마디를 기다리고 있습니다.', '한 세트를 따냈지만 뒤집지는 못했습니다. 선수들이 고개를 떨굽니다.', '흐름을 가져올 기회가 있었기에 더 아쉬운 패배입니다.'])}${best ? `\n\n이번 경기 가장 좋았던 선수: ${nm(best)}` : ''}`,
      choices: won ? [
        { label: say('w1', ['"잘했다. 오늘은 마음껏 즐겨라"', '"최고였다. 오늘 저녁은 내가 산다"', '"이 맛에 하는 거다. 푹 쉬어라"', '"오늘만큼은 경기 생각 말고 쉬어라"']), act: 'teamTalk', arg: 'enjoy', reply: say('w1r', ['선수들이 환하게 웃습니다.', '라커룸에 환호성이 터집니다.', '선수들이 벌써 저녁 메뉴를 두고 다툽니다.']) },
        (fin ? { label: '"우승은 오늘까지만 즐기자. 내일부터 다시 시작이다"', act: 'teamTalk', arg: 'focus', reply: '선수들이 고개를 끄덕입니다. 들뜬 분위기가 조금 가라앉았습니다.' } : { label: say('w2', ['"좋았지만 만족하지 마라. 다음 경기가 더 중요하다"', '"오늘 이긴 건 오늘로 끝이다. 다음 상대를 보자"', '"잘했다. 그런데 우리 목표는 여기가 아니다"', '"들뜨지 말자. 내일 연습 시간은 그대로다"']), act: 'teamTalk', arg: 'focus', reply: '선수들이 고개를 끄덕입니다. 들뜬 분위기가 가라앉았습니다.' }),
        ...(best ? [{ label: `"${nm(best)}, 오늘 정말 잘했다"`, act: 'teamTalk', arg: 'praise', reply: `${nm(best)}의 표정이 밝아졌습니다.` }] : []),
        { label: say('w4', ['"이겼어도 실수가 많았다. 반성하자"', '"이겨서 넘어갈 뿐, 졌으면 크게 혼났을 경기다"', '"오늘 리플레이는 다 같이 다시 본다"', '"강팀 상대였으면 졌을 장면이 여럿 있었다"']), act: 'teamTalk', arg: 'harsh', reply: clean ? '완승이었던 만큼 몇몇은 서운한 눈치입니다.' : '선수들이 진지하게 받아들였습니다.' },
      ] : [
        { label: fin ? '"고개 들어라. 결승까지 온 것만으로도 자랑스럽다"' : say('l1', ['"괜찮다. 고개 들어라, 다음에 갚아 주자"', '"한 경기 졌다고 시즌이 끝나지 않는다"', '"너희가 얼마나 준비했는지 내가 안다. 다시 해 보자"', '"오늘은 털어 버리자. 내일 다시 시작이다"']), act: 'teamTalk', arg: 'lift', reply: say('l1r', ['선수들이 조금 기운을 차렸습니다.', '몇몇이 고개를 들고 서로 어깨를 두드립니다.', '"네!" 하는 대답이 생각보다 큽니다.']) },
        { label: say('l2', ['"내 밴픽 탓이다. 너희는 잘 싸웠다"', '"준비를 잘못 시킨 내 책임이다"', '"조합을 어렵게 짰다. 내가 더 고민하마"', '"오늘 진 건 감독이 진 거다"']), act: 'teamTalk', arg: 'blameMe', reply: say('l2r', ['선수들이 감독을 믿는 눈치입니다.', '주장이 "저희도 더 잘하겠습니다"라고 답합니다.', '무거웠던 분위기가 조금 풀립니다.']) },
        { label: say('l3', ['"준비한 걸 하나도 못 보여 줬다. 실망스럽다"', '"이런 경기를 하려고 밤새 연습했나"', '"집중력이 없었다. 변명할 말이 없는 경기다"', '"오늘 같은 모습이면 누구도 못 이긴다"']), act: 'teamTalk', arg: 'angry', reply: clean ? '완패라 선수들도 받아들입니다. 분위기는 무겁습니다.' : '접전이었는데 너무 몰아붙였다는 표정입니다.' },
        ...(worst ? [{ label: `"${nm(worst)}, 오늘은 많이 아쉬웠다"`, act: 'teamTalk', arg: 'single', reply: `${$.Sim.josa(nm(worst), '이', '가')} 고개를 숙입니다.` }] : []),
      ] });
    // 승리 기자회견: 중요한 경기 · 3연승 이상일 때, 일주일에 한 번까지
    const wstreak = $.Results.forTeam(t.id).slice(-3).length === 3 && $.Results.forTeam(t.id).slice(-3).every((x: any) => $.Results.won(x, t.id));
    const wpress = won && (this.big(m) || wstreak) && !(S.wpress && $.Fmt.daysBetween(S.wpress, $.Clock.today()) < 7);
    if (wpress && $.Engine.once('talk:win:' + m.id)) { S.wpress = $.Clock.today(); this.push({ from: { name: '경기 후 기자회견', role: 'media' }, subject: `${o!.short}전 승리 — 소감을 묻습니다`, ctx: {}, due: 0,
      body: `${o!.name}${$.Sim.josa(o!.name, '을', '를').slice(o!.name.length)} ${sw}:${$.Sim.josa(sl, '으로', '로')} 꺾었습니다. ${wstreak ? say('pw', ['연승 행진에 기자들이 비결을 묻습니다.', '요즘 기세가 무섭다며 기자들이 몰려들었습니다.', '"언제까지 이길 것 같으냐"는 질문이 나왔습니다.']) : say('pw', ['중요한 경기를 잡자 기자들이 소감을 묻습니다.', '기자회견장이 가득 찼습니다. 첫 질문은 역시 오늘 승리입니다.', '"승부처가 어디였다고 보느냐"는 질문이 나왔습니다.'])}`,
      choices: [
        { label: say('p1', ['"선수들이 정말 잘해 줬습니다. 선수들 덕분입니다"', '"오늘은 선수들에게 박수를 보내 주세요"', '"저는 한 게 없습니다. 선수들이 만든 승리입니다"']), fx: { squad: 2, fans: 1 }, reply: '선수들이 기사를 보고 뿌듯해합니다.' },
        { label: fin ? '"이 팀이 최고라는 걸 증명했습니다"' : say('p2', ['"준비한 대로 됐습니다. 이대로 우승까지 갑니다"', '"저희를 막을 팀은 없다고 생각합니다"', '"우승 후보가 누군지 보여 드린 경기였습니다"']), fx: { fans: 3, media: 1, board: 1 }, reply: '팬들이 들끓습니다. 기대가 커진 만큼 부담도 생겼습니다.' },
        { label: say('p3', ['"상대도 강했습니다. 운이 조금 따랐습니다"', '"다시 붙으면 결과는 모릅니다. 좋은 상대였습니다"', '"상대가 잘해서 저희도 끝까지 긴장했습니다"']), fx: { media: 2 }, reply: '겸손한 소감이 좋게 받아들여졌습니다.' },
        { label: '"아직 보완할 점이 많습니다"', fx: { board: 2, squad: -1 }, reply: '이사회는 냉정한 평가를 반겼지만 선수들은 조금 김이 샜습니다.' },
      ] }); }
    // 패배 소감
    // 패배 기자회견: 중요한 경기이거나 연패가 시작될 때만, 일주일에 한 번까지 (매 패배마다 똑같은 질문이 오지 않게)
    const streak = $.Results.forTeam(t.id).slice(-2).every((x: any) => !$.Results.won(x, t.id));
    const press = !won && (this.big(m) || streak) && !(S.press && $.Fmt.daysBetween(S.press, $.Clock.today()) < 7);
    if (press) S.press = $.Clock.today();
    if (press && $.Engine.once('talk:loss:' + m.id)) this.push({ from: { name: '경기 후 기자회견', role: 'media' }, subject: `${o!.short}전 패배 — 소감을 묻습니다`, ctx: {}, due: 0,
      body: `${o!.name}에 ${sc[t.id] || 0}:${$.Sim.josa(sc[o!.id] || 0, '으로', '로')} 졌습니다. ${streak ? say('pl', ['연패에 빠지자 기자들이 원인을 묻습니다.', '연패가 길어지자 질문이 날카로워졌습니다.', '"반등할 방법이 있느냐"는 질문이 나왔습니다.']) : say('pl', ['중요한 경기를 내주자 기자들이 원인을 묻습니다.', '"어디서 흐름이 넘어갔느냐"는 질문이 나왔습니다.', '기자회견장 분위기가 무겁습니다. 첫 질문은 패인입니다.'])}`,
      choices: [
        { label: say('q1', ['"상대가 준비를 잘해왔습니다"', '"오늘은 상대가 더 잘했습니다. 축하합니다"', '"상대의 밴픽과 운영이 좋았습니다"']), fx: { media: 2 }, reply: '깔끔한 인정에 여론이 나쁘지 않습니다.' },
        { label: say('q2', ['"밴픽이 전반적으로 아쉬웠습니다. 제 책임입니다"', '"준비 방향이 틀렸습니다. 제가 책임지겠습니다"', '"선수들 탓이 아닙니다. 제 판단이 늦었습니다"']), fx: { squad: 2, board: -1 }, reply: '선수들이 감독이 책임을 졌다고 받아들였습니다.' },
        { label: '"선수들에게 미안하다고 전하고 싶습니다"', fx: { squad: 2, fans: 1, board: -1 }, reply: '팬들이 따뜻하게 반응했습니다.' },
        { label: say('q4', ['"팀 전체적으로 아쉬운 경기였습니다"', '"기본적인 실수가 너무 많았습니다"', '"이런 경기력이면 할 말이 없습니다"']), fx: { squad: -2, board: 1 }, reply: '이사회는 냉정한 평가를 반겼지만 선수단 분위기는 무거워졌습니다.' },
      ] });
  },
};

// ---------- js/community.js ----------
export const Rel: Dict = {
  st() { return ($.App.state.relp ||= {}); },
  of(pid: string) { const s = this.st(); if (s[pid] == null) { const hit = $.Player.find(pid), loy = hit && $.Persona.hid(hit.p, 'loyalty'); s[pid] = Math.round(45 + ((loy || 11) - 11) * 1.2); } return s[pid]; },
  why: null,   // 지금 처리 중인 일 (메시지 제목 등). 관계 기록에 이유로 남는다
  add(pid: string, v: number, why?: string) {
    if (!pid || !v) return; const s = this.st(), before = this.of(pid); s[pid] = Math.max(0, Math.min(100, before + v));
    const L = ($.App.state.relLog ||= {}), l = (L[pid] ||= []); l.push({ d: $.Clock.today(), v: Math.round((s[pid] - before) * 10) / 10, why: why || this.why || '' }); if (l.length > 8) l.shift();
  },
  log(pid: string) { return (($.App.state.relLog || {})[pid] || []).slice().reverse(); },
  word(pid: string) { const v = this.of(pid); return v >= 80 ? '두터움' : v >= 60 ? '좋음' : v >= 40 ? '보통' : v >= 20 ? '서먹함' : '냉랭함'; },
  // OVR 보정 (사기와 같은 자리, ±0.5)
  ovr(pid: string) { return (this.of(pid) - 50) / 100; },
};

// ---------- js/community.js ----------
export const Community: Dict = {
  // 가상의 커뮤니티 (실제 사이트 이름은 쓰지 않는다)
  SITES: [['롤마당', 'a'], ['협곡 갤러리', 'b'], ['인벤토리 게시판', 'c'], ['드래곤 광장', 'd'], ['e스포츠 라운지', 'e'], ['소환사 광장', 'f']],
  NICK_A: ['협곡', '바론', '정글', '미드', '탑', '원딜', '서폿', '와드', '용', '포탑', '한타', '솔랭', '월즈', '롤', '점멸', '귀환', '갱킹', '스틸', '라인', '미니언'],
  NICK_B: ['지박령', '장인', '요정', '러버', '박이', '충', '왕', '마스터', '고인물', '뉴비', '덕후', '중독', '전문가', '수호자', '도둑', '철학자', '평론가'],
  r(seed: string, k: string) { return $.G.rand(seed, 'cm' + k); },
  pick(seed: string, k: string, arr: any) { return arr[Math.floor(this.r(seed, k) * arr.length)]; },
  nick(seed: string, k: string) { const n = this.pick(seed, k + 'a', this.NICK_A) + this.pick(seed, k + 'b', this.NICK_B); return this.r(seed, k + 'n') < .3 ? n + Math.floor(this.r(seed, k + 'd') * 99 + 1) : n; },
  // 기사에서 팀 · 선수 찾기 (제목에 나오는 순서대로. 결과 기사는 앞 팀 점수가 앞)
  find(x: any) {
    const txt = $.Fin.mask(x.title + ' ' + (x.body || '')), at = (t: Team) => { const re = new RegExp(`(^|[^A-Za-z0-9가-힣])${t.short.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`), m = txt.match(re), i = [m ? m.index! + m[1]!.length : -1, t.name ? txt.indexOf(t.name) : -1].filter((v) => v >= 0); return i.length ? Math.min(...i) : -1; };   // 약칭 앞뒤가 다른 글자면 안 된다 (DNS 안의 NS 제외)
    const teams = $.App.db.teams.filter((t) => at(t) >= 0).sort((a, b) => at(a) - at(b)), hit = x.pid && $.Player.find(x.pid);
    return { teams, p: hit ? hit.p : null, pt: hit ? hit.t : null };
  },
  // 지난 1년 리그 경기 승률이 리그 하위 절반이면 '부진'
  weakLast(t: any) {
    if (!t || !t.league || typeof $.Results === 'undefined' || !$.Results.list) return false;
    const from = $.Store.addDays($.Clock.today(), -400), rate = (id: any) => { const ms = $.Results.list.filter((m: any) => m.league === t.league && (m.t1 === id || m.t2 === id) && (m.kst || m.t || '').slice(0, 10) >= from && m.w); if (ms.length < 4) return null; return ms.filter((m: any) => (m.w === 1 ? m.t1 : m.t2) === id).length / ms.length; };
    const mine = rate(t.id); if (mine == null) return false;
    const all = $.App.db.teams.filter((x) => x.league === t.league).map((x) => rate(x.id)).filter((v) => v != null).sort((a, b) => b - a);
    return all.indexOf(mine) >= all.length / 2;
  },
  kind(x: any) {
    const t = x.title;
    if (x.hire) return 'hire';
    if (x.fk && this.POOLS[x.fk]) return x.fk;   // 명성 변화 · 재정 위기 (js/fame2.js)
    if (/^\[Thank you\]/.test(t)) return 'thanks';   // 계약 만료 작별 인사 (js/contract.js Lapse)
    if (/^\[메타\]/.test(t)) return /막을 내리다/.test(t) ? 'metaEnd' : /깜짝/.test(t) ? 'metaNew' : 'metaHot';   // 숨은 카드 (js/meta2.js)
    if (/^\[(패치|패치 예고)\]/.test(t) || /^패치 .*적용/.test(t)) return 'patch';
    // 예전에는 아래 기사들이 분류되지 않아 모두 '정리 깔끔하네 · 오 몰랐던 내용이다' 댓글만 달렸다
    if (/^\[(루머|이적설)\]/.test(t)) return 'rumor';
    if (/^\[아시안게임\]/.test(t)) return 'asian';
    if (/^\[논란\]/.test(t)) return 'controversy';
    if (/^\[복귀\]|병역 면제/.test(t)) return 'militaryBack';
    if (/군 입대/.test(t)) return 'military';
    if (/^\[병역\]|입대 전 마지막/.test(t)) return 'militaryLast';
    if (/현역 은퇴|전역 후 은퇴|코치로 새 출발/.test(t)) return 'retire';
    if (/^\[이적 요청\]/.test(t)) return 'request';
    if (/^\[이적 시장\].*이적 허용/.test(t)) return 'allow';
    if (/대진 추첨|상대 지목|상대로 .* 지목|그룹 드래프트/.test(t)) return 'draw';
    if (/대진 .*발표 예정|, .*결승$/.test(t)) return 'notice';
    if (/FA 시장 .*(개장|예정)/.test(t)) return 'market';
    if (/신인 \d+명|^\[유스\]/.test(t)) return 'rookie';
    if (/코치 영입/.test(t)) return 'coachIn';   // 감독이 아닌 코치 — '감독 바뀌었네' 댓글이 달리던 것
    if (/코치 선임|코칭스태프 개편/.test(t)) return 'coach';
    if (/코치와 결별|코치 해임/.test(t)) return 'coachOut';
    if (/^\[우승\]/.test(t)) return 'title';
    if (/^\[파이널 MVP\]/.test(t)) return 'fmvp';
    if (/^\[올프로\]/.test(t)) return 'allpro';
    if (/^\[LCK 어워드\]/.test(t)) return 'gala';
    if (/역풍|도발.*패배/.test(t)) return 'trashLose';
    if (/도발.*이겼|티저 화제/.test(t)) return 'trashWin';
    if (/트레이드/.test(t)) return /이적설|카드/.test(t) ? 'rumor' : 'trade';
    if (/→|이적료|바이아웃/.test(t)) return 'transfer';
    if (/결별/.test(t)) return /감독과 결별|헤드 코치, /.test(t) ? 'fire' : 'coachOut';
    if (/방출/.test(t)) return 'release';
    if (/휴식/.test(t)) return 'rest';
    if (/^\[(결과|이변)\]/.test(t)) return 'win';
    if (/^\[연승\]/.test(t)) return 'streakW';
    if (/^\[연패\]/.test(t)) return 'streakL';
    if (/^\[결승 프리뷰\]/.test(t)) return 'final';
    if (/^\[프리뷰\]/.test(t)) return 'preview';
    if (/^\[개막\]/.test(t)) return 'opening';
    if (/^\[파워랭킹\]/.test(t)) return 'power';
    if (/^\[주간 결산\]/.test(t)) return 'weekly';
    if (/^\[최종 순위\]/.test(t)) return 'standing';
    if (/^\[국제\]/.test(t)) return 'regional';
    if (/콜업/.test(t)) return 'callup';
    if (/입단|잔류|재계약|영입|이적했|떠나|임대/.test(t)) return 'sign';
    if (/^\[FA\]/.test(t)) return 'fa';
    if (/이적설|관심설/.test(t)) return 'rumor';
    if (/솔랭/.test(t)) return 'soloq';
    if (/^\[분석\]/.test(t)) return 'analysis';
    return 'generic';
  },
  // 문장 틀. {w}이긴 팀 {l}진 팀 {t}주인공 팀 {o}상대/다른 팀 {p}선수 {role}포지션 {rv}라이벌전 이름 {c}챔피언 {nerf}너프된 챔피언 {buff}버프된 챔피언 {pog}POG {sc}스코어
  // 필요한 빈칸을 채울 값이 없으면 그 문장은 쓰지 않는다 (예전에는 '거기' · '그 선수' 같은 말로 채워져 어색했다)
  POOLS: {
    win: {
      neutral: ['오늘은 그냥 {gap} 차이였음', '{gap} 차이 너무 심하게 났다', '{l} 밴픽부터 지고 들어갔다', '{w} 운영 교과서네 그냥', '{min}분 만에 끝나는 게 말이 되냐', '{l} 한타 각을 못 보더라', '{w} 스노우볼 굴리는 거 무슨 기계임', '{l} 오브젝트 앞에서 매번 말리네', '이 경기 다시보기 필수', '중계진 목 다 나갔겠다 ㅋㅋ', '{l} 감코진 밴픽 보고 한숨 나옴', '{w} 지금 폼이면 누가 잡냐'],
      fanW: ['이게 {w}지 ㅋㅋㅋㅋ', '{w} 폼 미쳤다 진짜로', '오늘 저녁은 치킨이다', '가보자고!!!', '{w} 경기는 보는 맛이 있음', '감다살 그 자체', '하이라이트 10번 돌려봄', '이 기세 그대로 끝까지 간다', '오늘 {w} 응원한 사람 다 승리자'],
      fanL: ['{l} 팬인데 오늘은 할 말이 없다', '밴픽 누가 했냐 진짜', '{l} 정글 동선 누가 짰냐', '커뮤 안 들어오려고 했는데 결국 들어옴', '그래도 응원은 한다 {l}', '감다뒤 그 자체', '노트북 덮는다', '{gap}만 버텼어도…', '중꺾마 하자 제발'],
      sweep: ['{sc} 셧아웃 ㄷㄷ', '{l} 한 세트도 못 따냈네', '이건 그냥 체급 차이', '{sc}는 좀 맵다'],
      close: ['풀세트 명경기 인정', '마지막 세트 한타 하나로 갈렸다', '심장 쫄려서 혼났다', '진 팀도 박수 받을 경기', '{l} 이걸 지네 아까비'],
      comeback: ['1세트 내주고 뒤집는 게 근본이지', '역스윕 각 나올 때 소름 돋았다', '{w} 멘탈 뭐임 ㄷㄷ'],
      pog: ['POG {pog} 납득', '{pog} {pogc} 미쳤다', '{pog} {kda} 실화냐', '오늘은 {pog} 원맨쇼', '{pog} 폼 돌아왔다', '{pog} 없었으면 졌다 ㄹㅇ'],
      upset: ['이걸 {w}가 잡네 ㄷㄷ', '오늘 이변 맞지?', '{l} 순위 생각하면 충격패', '{w} 이제 무시 못 한다', '업셋 ㅋㅋㅋㅋ 롤 몰라요'],
      streakW: ['{w} {ws}연승 ㄷㄷ', '{w} 요즘 지는 법을 까먹었네'],
      streakL: ['{l} {ls}연패… 탈출구가 안 보인다', '{l} 이러다 하위권 고정이다'],
      final: ['{w} 우승 ㅊㅊ!!', '결승답게 재밌었다', '{w} 우승 자격 충분하다', '{l} 준우승도 잘했다', '{pog} 결승 체질이네'],
    },
    rivalWin: ['{rv} 이겼다 이번 주는 행복', '{l} 팬들 오늘 조용하네 ㅋㅋㅋ', '{rv}는 이겨야 제맛', '{rv} 승리 짤 만들러 간다', '{l} 상대로는 절대 지면 안 되지'],
    rivalLose: ['{rv} 지는 건 진짜 못 참지', '다른 건 몰라도 {rv}는 이겨야지', '{w} 팬들 신났네 아…', '{rv} 패배는 일주일 간다', '복수전 언제냐'],
    fmvp: {
      neutral: ['{p} 파엠 이견 없음', '결승 {p} 미쳤다 진짜', '{p} 결승 체질이다', '{t} 우승 일등공신 {p}', '큰 경기에서 저렇게 하는 게 클래스지'],
      fanW: ['{p} 사랑한다', '우리 {p} 파엠 ㅠㅠ', '{p} 영구결번 가자'],
      fanL: ['인정할 건 인정한다 {p} 잘했다', '{p} 하나를 못 막았다'],
    },
    allpro: {
      neutral: ['{p} 1st 팀 당연하지', '{role} 1st는 이견 없음', '3rd 팀은 좀 의문인데', '올프로 애들 국제전에서도 보자', '{p} 시즌 내내 꾸준했다'],
      fanW: ['우리 팀 올프로 몇 명이냐 ㅋㅋ', '{p} 1st 축하한다'],
      fanL: ['우리 애들은 왜 없냐', '올프로 투표 다시 해라'],
    },
    gala: {
      neutral: ['올해의 선수 {p} 납득', '{p} 올해 진짜 미쳤었지', '시상식 정장 다들 멋있네 ㅋㅋ', '내년에도 이런 시즌 보자'],
      fanW: ['{p} 상 받는 거 보니 뿌듯하다', '{t} 올해 최고의 해였다'],
      fanL: ['내년엔 우리 차례다'],
    },
    title: {
      neutral: ['{t} 우승 ㅊㅊ!!', '{t} 이번 시즌은 인정할 수밖에', '결승 진짜 역대급이었다', '{t} 왕조 다시 시작하냐', '시즌 내내 제일 꾸준했던 팀', '감코진도 같이 고생했다'],
      fanW: ['울었다 진짜', '{t} 응원한 보람 있다', '우승 굿즈 언제 나오냐 지갑 열려 있다', '오늘 잠 못 잔다 ㅋㅋㅋ', '중꺾마가 이거지'],
      fanL: ['준우승도 잘했다 고생했어', '결승 한타 하나가 너무 아쉽다', '다음엔 우리 차례다'],
    },
    join: ['{p} {t} 오피셜 떴다!!', '{p} {t} 유니폼 상상하니까 어색하네 ㅋㅋ', '{t} 이번 스토브리그 승자다', '{p} 폼만 돌아오면 무섭지', '{t} {role} 걱정 끝났다', '{t} 팬인데 기대 미쳤다', '{p} 데려온 건 진짜 잘했다', '이 영입 맞냐… 일단 지켜본다', '{p} {t}랑 합 잘 맞을 것 같음', '{p} 여기로 올 줄은 몰랐네', '기사 보자마자 로스터부터 다시 봄', '{t} {role} 바뀌면 색깔이 달라지겠는데', '{p} 첫 경기 언제냐 빨리 보고 싶다', '연봉 얼마 받았는지가 더 궁금함', '스크림부터 맞춰 봐야 알지', '{p} 적응만 잘하면 된다', '{t} 나머지 라인은 어쩔 거냐', '{p} 전 팀 팬인데 가서도 잘해라', '이름만 보면 좋은데 합이 문제지', '{t} 조용하더니 이걸 준비했네', '{p} 챔피언 폭이면 밴픽 편해지겠다'],
    callup: ['{p} 드디어 1군이다', '2군에서 보던 애가 벌써 1군이네', '{p} 긴장만 안 하면 된다', '{t} 유망주 키우는 거 좋다', '{t} {role} 자리 급하긴 했지', '신인은 기회 줘 봐야 안다', '{p} 챌린저스 때부터 봤는데 기대된다', '바로 주전으로 쓸까?', '못해도 욕하지 말자 이제 시작이다', '이러다 {p} 대박 나면 웃기겠다', '{t} 돈 안 쓰고 내부에서 해결하네', '첫 경기 상대가 누군지가 중요함'],
    stay: ['{p} 잔류 ㄹㅇ 다행이다', '{t} 프런트 일 좀 하네', '역시 {p}는 {t}에 있어야지', '{p} 남아줘서 고맙다', '{t} 팬들 한숨 돌렸다'],
    thanks: {
      neutral: ['{p} 고생 많았다', '{t}에서 보여준 거 안 잊는다', '{p} 다음 팀 어디 가려나', '{p} 실력이면 새 팀 금방 찾는다', 'Thank you 글 보니까 찡하네'],
      fanW: ['{p} 그동안 고마웠다 진짜…', '{t} 유니폼 입은 {p} 못 보는 거 실화냐', '{p} 덕분에 행복했다', '보내주기 싫다 ㅠㅠ', '{p} 나중에 꼭 돌아와라', '{t} 프런트 대체자 제대로 구해라'],
    },
    thanksStar: ['프런트 뭐 하냐 {p}를 보내?', '{p} 못 잡은 건 프런트 책임이다', '{t}의 상징을 이렇게 보내냐', '{p} 없는 {t}는 상상이 안 된다', '단장 나와라 진짜'],
    thanksWeak: ['솔직히 {t} 성적 보면 떠나는 게 맞다', '{p} 더 좋은 팀 가서 우승해라', '{p} 커리어 생각하면 이해한다', '나도 {p} 따라 응원 팀 옮긴다 ㅋㅋ'],
    THANKS_REPLY: ['ㅠㅠ', '진짜 고마웠다', '좋은 데 가라', '눈물 난다', '어디서든 응원한다'],
    leave: ['{p} 잘 가라… 고마웠다', '{t} 팬인데 보내주자', '{p} 새 팀에서 잘하길', '{t} 이제 {role}는 어쩌냐', '{p} 응원은 계속한다'],
    fa: ['{p} 어디 가냐 진짜', '제발 우리 팀 와라 {p}', '{p} 데려가는 팀이 다음 시즌 다크호스', '{p} 은퇴만 하지 마라', '{role} 급한 팀들 지금 전화 돌리는 중일 듯'],
    rumor: ['찌라시 아니냐', '{p} 진짜 가면 슬플 듯', '출처 어디냐', '이런 소문 나오면 보통 진짜더라', '{t} 오피셜 언제 뜸', '오피셜 뜰 때까지 안 믿는다'],
    trade: ['{p} 트레이드라니 충격', '양쪽 다 이득인 트레이드 같은데', '{t} 이번 트레이드 이해 안 됨', '트레이드 승자는 누구냐', '{p} 새 팀에서 잘하길'],
    trashWin: ['말한 대로 했네 ㅋㅋㅋ', '도발하고 이기는 게 낭만이지', '{w} 티저 맛집', '상대 팀 팬들 조용하다 ㅋㅋ', '이래서 이스포츠 보는 거지'],
    trashLose: ['도발하고 졌네 ㅋㅋㅋㅋ', '티저 찍은 사람 반성해라', '이래서 입 털면 안 된다', '{l} 오늘 커뮤 못 들어가겠다', '다음엔 조용히 이기자'],
    rest: ['{p} 휴식이라니 아쉽다', '쉬고 와서 더 잘하면 된다', '{p} 이대로 은퇴는 아니겠지?', '{p} 정도면 기다려도 됨'],
    release: ['{p} 방출이라니…', '{t} 결단 내렸네', '{p} 새 팀 금방 찾을 듯', '{p} 그동안 고마웠다'],
    fire: ['감독 교체 타이밍 늦었다', '{t} 프런트 조급하다', '새 감독은 누구냐', '감독만의 문제는 아니었는데', '이번엔 제대로 된 사람 데려와라'],
    patch: ['패치 노트 읽고 왔다', '이번 패치 메타 어떻게 될지 궁금', '적응 빠른 팀이 이긴다', '밸런스 팀 일 좀 해라', '숨은 카드 나올 때가 됐는데', '{nerf} 너프 드디어 ㅋㅋ', '{nerf} 장인들 곡소리 들린다', '{nerf} 이제 대회에서 덜 보이겠네', '{buff} 버프면 대회에서 나오겠다', '{buff} 장인 행복회로 돌린다'],
    soloq: ['{p} 솔랭 1위 ㄷㄷ', '솔랭이랑 대회는 다르다 ㅋㅋ', '{p} 손 풀렸네', '대회 앞두고 폼 올라온 듯', '방송 켜면 보러 간다'],
    soloqAm: ['저 정도면 프로팀 데려가야지', '이 사람 누구냐 프로 지망생?', '아마추어가 1위면 프로들 뭐 하냐 ㅋㅋ'],
    analysis: ['{p} {c} 장인 인정', '{c} 밴 안 하면 진다', '{c} 꺼내면 그 판은 끝', '상대 팀들 밴카드 하나 날아가겠다', '{p} {c}는 믿고 본다'],
    streakW: ['{t} 지금 폼이면 아무도 못 막는다', '{t} 연승 어디까지 가냐', '{t} 요즘 지는 법을 까먹었네', '상대 팀들 {t} 분석 빡세게 해야 할 듯', '{t} 팬들 요즘 행복하겠다'],
    streakL: ['{t} 무슨 일 있냐', '{t} 감독 교체 얘기 나오겠다', '연패 끊을 방법이 안 보인다', '라인전부터 다 밀리네', '그래도 응원한다 {t}', '로스터 변화 없이는 힘들 듯'],
    preview: ['이 경기 무조건 본다', '{t} 이긴다에 한 표', '{o} 업셋 각 나온다', '밴픽 싸움에서 갈린다', '예측: 2:1 접전', '{t} 팬인데 솔직히 불안하다'],
    final: ['결승 직관 간다', '{t} 우승 가자', '{o} 우승 가자', '역대급 결승 나올 듯', '이번 결승 3:2 본다', '누가 이기든 명경기 예약'],
    opening: ['드디어 개막이다', '이번 시즌 우승은 {t}', '다크호스 누가 될지 궁금하다', '로스터만 보면 {t} 압도적', '올해는 판도가 다를 것 같다', '우리 팀 플옵만 가자'],
    power: ['순위 납득', '{t} 1위는 인정', '이 순위는 너무 후하다', '{o} 저평가됐다', '파워랭킹은 경기로 보여줘라'],
    weekly: ['이번 주 경기 다 재밌었다', '{t} 기세 무섭다', '순위 싸움 치열하네', '다음 주가 진짜 빅매치', '하위권 반등 좀 보고 싶다'],
    standing: ['최종 순위 납득', '{t} 1위 축하한다', '이제 플레이오프가 진짜다', '막판에 순위 많이 바뀌었네'],
    regional: ['역시 국제전이 제맛', '{t} 믿고 있었다', '이번엔 지역 판도가 바뀌었다', '다른 지역도 많이 올라왔네', '국제전 우승은 아무나 못 한다'],
    transfer: ['{p} 이적료 실화냐', '이적료 보니까 시장 미쳤다', '{p} 새 팀에서 바로 주전이겠지', '{p} 몸값 할 수 있을까', '{t} 이번엔 돈 좀 쓰네', '보낸 팀 팬들 속 쓰리겠다', '이 정도 금액이면 사는 쪽이 진심이다', '{p} 새 유니폼 어색할 듯 ㅋㅋ', '이적료 받고 판 팀도 남는 장사네'],
    allow: ['{p} 드디어 풀리네', '{p} 데려갈 팀 줄 서겠다', '이적 허용이면 이미 행선지 정해진 거 아님?', '{p} 출전 기회만 있으면 잘할 선수', '{t} 리빌딩 들어가나', '{p} 어디로 갈지 궁금하다', '{t} 프런트 결단 빠르네'],
    request: ['{p} 벤치에만 있으니 그럴 만하다', '선수 입장도 이해 간다', '{p} 경기 뛰는 거 보고 싶다', '{t} 주전 경쟁 치열하긴 하지', '{p} 데려갈 팀 분명 있다', '{t} 분위기 괜찮은 거 맞냐'],
    coachIn: ['{t} 코치진 보강하네', '{p} 코치면 선수들 챙기는 건 믿을 만하지', '밴픽이 좀 달라지려나', '코치는 티 안 나게 중요하다', '{t} 요즘 코치진에 돈 쓰는 듯', '{p} 지도자로는 어떨지 궁금', '코치 한 명 온다고 바뀌냐 ㅋㅋ', '피드백 문화부터 바꿔 줘라', '{t} 어린 선수들한테 도움 되겠다', '스태프 많아져도 결국 감독이 문제지', '{p} 전 팀에서 평판 좋았던 걸로 앎'],
    coach: ['{t} 감독 바뀌었네', '새 감독 밴픽 스타일 궁금하다', '{t} 이번엔 진짜 리빌딩이네', '첫 시즌 성적 보고 판단하자', '코치진 바뀌면 운영도 달라지겠지', '{p} 지도자로는 어떨지 궁금', '{t} 프런트 이번 선택은 괜찮아 보인다'],
    coachOut: ['코치진 개편 들어가네', '성적 책임은 누군가 져야지', '{t} 분위기 쇄신하나', '새 코치는 누구냐', '코치만의 문제는 아니었는데'],
    retire: ['{p} 그동안 고생 많았다', '{p} 은퇴라니 한 시대가 끝났다', '{p} 플레이 아직도 기억난다', '은퇴 후에도 행복하길', '세월 참 빠르다', '{p} 은퇴 경기라도 해 줬으면', '{p} 지도자로 다시 보자'],
    military: ['{p} 건강하게 다녀와라', '전역하면 다시 보자 {p}', '{p} 공백 크겠다', '{t} {role} 공백 어떻게 메우냐', '군 문제는 어쩔 수 없지', '{p} 기다릴게'],
    militaryLast: ['{p} 마지막 시즌 불태우자', '입대 전에 우승 하나 하자', '{p} 남은 시간이 아깝다', '{t} 올해가 진짜 승부다', '{p} 이번 시즌 경기는 다 챙겨 본다'],
    militaryBack: ['{p} 돌아온다 ㄷㄷ', '{p} 폼 회복이 관건', '이제 군 걱정 없이 달리자', '{p} 복귀 경기 무조건 본다', '감 찾는 데 얼마나 걸릴까'],
    rookie: ['신인 중에 대어 있냐', '솔랭에서 이름 본 애들 있나', '이번 신인 풀 괜찮다던데', '스카우트들 바빠지겠네', '여기서 다음 슈퍼스타 나온다', '신인은 써 봐야 안다', '아카데미 출신 잘 됐으면'],
    draw: ['대진 운 좋다', '죽음의 조 나왔네', '1라운드부터 빅매치 ㄷㄷ', '대진 보니까 벌써 설렌다', '이 대진이면 결승은 뻔하다', '{t} 대진 꿀이다', '상대 지목하는 거 자신감 보소', '{o} 상대면 해볼 만하다'],
    notice: ['달력에 표시했다', '벌써 그 시즌이네', '시간 진짜 빠르다', '이번엔 우리 팀 잘하자', '대진 빨리 나와라', '직관 표 예매 준비한다'],
    market: ['스토브리그 시작이다 꿀잼 시즌', '우리 팀 프런트 일해라', '대형 FA 어디 갈지 궁금', '오피셜 새로고침 시작', '이번 스토브 판 크게 흔들릴 듯', '찌라시 시즌 개막 ㅋㅋ'],
    asian: ['국대 가즈아', '금메달 가자', '병역 혜택 걸렸다 진짜 중요', '대표팀 로스터 납득', '{p} 국대 뽑힐 만하지', '국가대표 경기는 무조건 본다', '태극마크 무게가 다르다'],
    controversy: ['{t} 이건 좀 아니지', '선수 앞길 막는 거 아니냐', '팀 입장도 이해는 간다', '팬들 화날 만하다', '{p} 본인 의사는 뭐였냐', '이 정도면 해명해야 한다'],
    metaNew: ['{c} 이거 진짜 되네 ㅋㅋ', '{c} 처음 본 사람 손', '상대 표정 보고 싶다 ㅋㅋ', '이런 픽 연구하는 팀이 진짜 잘하는 팀', '솔랭에서 따라 하다 질 각', '다음 경기부터 다들 따라 하겠네', '한 번 보여 줬으니 이제 밴 먹겠다'],
    metaHot: ['{c} 밴 안 하면 진다', '요즘 {c} 안 나오는 경기가 없네', '{c} 너프 언제 함', '밸런스 팀 {c} 안 보이냐', '결국 사지절단 엔딩 각', '{c} 장인들 지금이 전성기다', '솔랭도 {c}밭이다'],
    metaEnd: ['{c} 고생했다 ㅋㅋ', '사지절단 엔딩 역시', '그 시절 {c} 그립다', '너프 한 방에 사라지는 거 보소', '다음 숨은 카드는 뭐냐', '{c} 장인들 묵념'],
    // 명성 변화 (js/fame2.js): fanW = 그 팀(선수) 팬, fanL = 다른 팀 팬
    fameUp: {
      neutral: ['{t} 요즘 폼 보면 납득', '{t} 진짜 많이 컸다', '몇 년 전 {t} 생각하면 격세지감', '이제 {t} 상대로 쉽게 이긴다는 말 못 하지', '{t} 프런트 일 잘하네', '이 정도면 {t} 인정해야지', '{t} 스토브리그 때 큰손 되겠네'],
      fanW: ['드디어 우리도 대접받는다 ㅠㅠ', '{t} 팬 몇 년 차인데 이런 날이 오네', '굿즈 매진 각이다', '이 기세 그대로 가자 {t}', '이제 좀 거만해져도 되냐 ㅋㅋ', '버텨 온 보람이 있다'],
      fanL: ['반짝 아니냐 내년에 보자', '명성은 성적으로 증명해라 ㅋㅋ', '기사가 너무 띄워 주는 듯', '한 시즌 잘한 걸로 호들갑은'],
    },
    fameDown: {
      neutral: ['{t} 요즘 많이 내려왔다', '이름값으로 버티는 것도 한계가 있지', '{t} 리빌딩 각 나온다', '{t} 다시 올라올 수 있을까', '팀 컬러가 없어졌다', '프런트가 답을 내야 할 때', '{t} 이러면 FA들이 안 온다'],
      fanW: ['아… 우리 팀 기사 보기 싫다', '그래도 {t} 응원한다 끝까지', '프런트 책임이다 진짜', '내년엔 반드시 돌아온다', '이 팀 팬 하는 거 수행이다 수행', '감코진 교체 필요하다 봄'],
      fanL: ['명가 타령 이제 끝 ㅋㅋㅋ', '영원한 강팀은 없다', '이날만 기다렸다 ㅋㅋ', '{t} 팬들 오늘 조용하네'],
    },
    fameStarUp: {
      neutral: ['{p} 요즘 폼이면 당연하지', '{p} 국제전에서 보여 준 게 있지', '{p} 이제 진짜 간판이다', '{p} 몸값 오르는 소리 들린다', '{p} 경기는 믿고 본다'],
      fanW: ['우리 {p} 잘 컸다 ㅠㅠ', '{p} 재계약 빨리 해라 프런트', '{p} 유니폼 사러 간다', '{p} 영구결번 가자'],
      fanL: ['솔직히 좀 고평가 아님?', '한 시즌 반짝일 수도'],
    },
    fameStarDown: {
      neutral: ['{p} 요즘 확실히 폼이 떨어졌다', '{p}도 세월은 못 이기나', '{p} 반등할 수 있다고 본다', '{p} 환경 바뀌면 살아날 듯', '스타도 경기에 나와야 스타지'],
      fanW: ['{p} 아직 끝 아니다', '{p} 믿는다 다시 올라온다', '팀이 {p}를 못 살리는 거다'],
      fanL: ['{p} 거품 빠지는 중 ㅋㅋ', '이름값으로 버티던 시절 끝'],
    },
    invUp: ['{t} 모기업 드디어 지갑 연다', '이번 스토브 {t} 큰손 예약', '{t} 성적 내니까 돈이 따라오네', '{t} 대형 FA 하나 지르자', '모기업 회장님 사랑합니다 ㅋㅋ', '투자 늘었으면 이제 우승해야지'],
    invDown: ['{t} 모기업 손 떼는 거 아니냐', '성적 안 나오니까 지원도 끊기네', '{t} 이번 스토브 조용하겠다', '이러다 주전 팔고 리빌딩 각', '모기업이 무슨 죄냐 성적이 문제지', '{t} 팬들 굿즈라도 사 줘야 한다'],
    sponCut: ['스폰서도 성적 보고 움직이네', '{t} 요즘 분위기면 그럴 만하다', '돈줄 끊기면 답 없는데', '{t} 프런트 비상이겠다', '스폰서 빠지는 건 진짜 신호다', '성적 올리면 다시 들어온다'],
    sponUp: ['{t} 스폰서들이 줄을 서네', '잘하니까 돈이 붙는다', '{t} 유니폼 로고 늘어나겠다 ㅋㅋ', '이게 성적의 힘이다', '{t} 이제 돈 걱정은 없겠네'],
    sponRival: ['메인 스폰서 바뀌는 거 실화냐', '{t} 유니폼 바뀌면 어색할 듯', '돈 더 주면 가야지 ㅋㅋ', '{t} 몸값 오른 게 체감된다', '정든 로고였는데 아쉽다'],
    crisis: ['{t} 선수들 월급은 제때 나오냐', '{t} 이러다 시드 파는 거 아님?', '스폰서 빠지면 답 없다', '{t} 모기업 뭐 하냐', '팬들이 굿즈라도 사 줘야 하나', '{t} 스토브리그 조용하겠네', '선수들 이탈 걱정된다', '돈 없으면 결국 성적도 떨어진다'],
    generic: ['정리 깔끔하네', '오 몰랐던 내용이다'],
    hire: [],
  },
  // 대댓글: 원글 시점에 맞춰 (중립 글에는 맞장구, 팬 글에는 상대 팬의 반박 · 드립)
  REPLY: ['ㄹㅇㅋㅋ', '인정', '이게 맞다', '반박 불가', 'ㅇㅈ', '나도 그렇게 봄'],
  REPLY_VS: ['응 아니야', '결과 보고 말해라 ㅋㅋ', '그건 좀 아니지', '행복회로 그만 돌려라', '그래서 몇 등?', 'ㅋㅋ 이건 좀'],
  REPLY_FUN: ['ㅋㅋㅋㅋㅋㅋㅋ', '개웃기네 ㅋㅋ', '이 댓글 박제', '드립 미쳤네', '아 ㅋㅋ 이건 인정'],
  AGO: ['방금', '3분 전', '12분 전', '27분 전', '1시간 전', '2시간 전', '5시간 전'],

  // 이적 기사 종류: 들어옴 · 남음 · 떠남
  signKind(x: any) { const t = x.title; return /재계약|잔류|옵션 행사/.test(t) ? 'stay' : /떠나|결별/.test(t) ? 'leave' : 'join'; },
  // 우리 경기 결과 기사면 저장된 경기 기록에서 POG · 순위 차이를 찾는다
  resultInfo(x: any, w: Team, l: Team) {
    const S = $.App.state.season || {}; if (!w || !l) return {};
    // 기사 날짜(당일 · 전날)에 열린 그 두 팀의 경기를 일정에서 찾아 그 경기의 기록을 쓴다
    //   예전에는 같은 두 팀의 아무 기록이나 집어 와서, 지난 맞대결에 뛴 선수(로스터에 없는 선수)가 POG로 칭찬받았다 (베타 제보: 카림이 뛰었는데 오너 칭찬)
    const days = [x.date, $.Store.addDays(x.date, -1)], ms = ($.Schedule.all || []).filter((m) => [m.t1, m.t2].includes(w.id) && [m.t1, m.t2].includes(l.id) && days.includes(m.t.slice(0, 10)) && S[m.id] && (S[m.id]!.games || []).length);
    const hit = ms.length ? S[ms[ms.length - 1]!.id] : null;
    let pog: any = null, pogc: any = null, kda: any = null, min: any = null, gap: any = null, comeback = false;
    if (hit) {
      // 시리즈 POG는 이긴 팀 선수 중에서 (기사와 같은 규칙 — js/newsgen2.js Recap.pogOf)
      const pid = typeof $.Recap !== 'undefined' ? $.Recap.pogOf(hit, w.id) : null, top = pid ? [pid] : null; const p = top && $.Player.find(top[0]); if (p) pog = p.p.name;
      // POG의 챔피언 · KDA (가장 많이 쓴 챔피언, 시리즈 합계)
      const ps = top ? hit.games.flatMap((g) => (g.s || g.stats || []).filter((r) => r[0] === top[0])) : [];
      if (ps.length) { const cc: Dict = {}; ps.forEach((r) => { cc[r[1]] = (cc[r[1]] || 0) + 1; }); const ch = $.Champions.byId[Object.entries(cc).sort((a, b) => b[1] - a[1])[0]![0]]; pogc = ch ? ch.name : null; const K = ps.reduce((a, r) => [a[0] + r[2], a[1] + r[3], a[2] + r[4]], [0, 0, 0]); kda = `${K[0]}/${K[1]}/${K[2]}`; }
      // 가장 짧은 승리 세트 (25분 안쪽일 때만 말한다)
      const wins = hit.games.filter((g) => g.win === w.id && g.t); const m = wins.length ? Math.min(...wins.map((g) => g.t)) / 60 : 99; if (m < 25) min = Math.round(m);
      // '○○ 차이': 이긴 팀과 진 팀의 포지션별 (킬+어시−데스) 차이가 가장 큰 라인
      const diff = [0, 0, 0, 0, 0]; hit.games.forEach((g) => { const st = g.s || g.stats || [], wb = (g.teams || {}).B === w.id; if (st.length !== 10) return; for (let r = 0; r < 5; r++) { const a = st[wb ? r : r + 5], b = st[wb ? r + 5 : r], v = (q: any) => q[2] + q[4] * .6 - q[3]; diff[r]! += v(a) - v(b); } });
      const gi = diff.indexOf(Math.max(...diff)); if (diff[gi]! >= 6) gap = ['탑', '정글', '미드', '바텀', '서폿'][gi];
      comeback = (hit.games.length >= 3 && hit.games[0]!.win && hit.games[0]!.win !== w.id) as boolean;
    }
    const strk = (id: string) => { try { const L = $.Results.forTeam(id); let n = 0, sgn = 0; for (let i = L.length - 1; i >= 0; i--) { const v = $.Results.won(L[i], id) ? 1 : -1; if (!sgn) sgn = v; if (v !== sgn) break; n++; } return sgn * n; } catch (e: any) { return 0; } };
    const sw = strk(w.id), sl = strk(l.id);
    let upset = false;
    try { const cur = $.Results.current(w.league), rows = $.Results.officialTable(w.league, cur.ids), iw = rows.findIndex((r: any) => r.t.id === w.id), il = rows.findIndex((r: any) => r.t.id === l.id); upset = iw >= 0 && il >= 0 && iw - il >= 4; } catch (e: any) {}
    return { pog, pogc, kda, min, gap, comeback, upset, ws: sw >= 3 ? sw : null, ls: sl <= -3 ? -sl : null };
  },
  comments(x: any) {
    const seed = x.title + x.date; let k = this.kind(x); const F = this.find(x);
    if (k === 'sign') k = this.signKind(x);
    let w = F.teams[0], l = F.teams[1];
    const sc = x.title.match(/(\d+):(\d+)/); if (sc && F.teams.length >= 2 && +sc[1] < +sc[2]) [w, l] = [l, w];
    const t = k === 'leave' ? F.teams[0] || null : F.pt && F.pt.id !== 'free' ? F.pt : F.teams[0] || null, o = F.teams.find((y: Team) => y !== t) || null;
    const rv = F.teams.length >= 2 ? $.Rivalry.of(F.teams[0].id, F.teams[1].id) : null;
    const txt = x.title + ' ' + (x.body || '');
    const nerf = ($.Champions.list || []).find((c: any) => txt.includes(c.name + ' ▼')), buff = ($.Champions.list || []).find((c: any) => txt.includes(c.name + ' ▲')), cAny = ($.Champions.list || []).find((c: any) => txt.includes(c.name));
    const R = k === 'win' ? this.resultInfo(x, w, l) : {}, n1 = sc ? Math.max(+sc[1], +sc[2]) : 0, n2 = sc ? Math.min(+sc[1], +sc[2]) : 0;
    const V: Dict = { w: w && w.short, l: l && l.short, t: t && t.short, o: o && o.short, p: F.p ? F.p.name : (x.title.match(/'([^']+)'/) || [])[1], role: F.p ? $.G.ROLE_KO[F.p.role] : null, rv: rv ? rv.name : null, c: cAny ? cAny.name : null, nerf: nerf && nerf.name, buff: buff && buff.name, pog: R.pog, sc: sc ? `${n1}:${n2}` : null, pogc: R.pogc, kda: R.kda, min: R.min, gap: R.gap, ws: R.ws, ls: R.ls };
    // 빈칸 바로 뒤 조사는 채운 값에 맞춘다 ({t}가 → T1이 · GEN이 / {rv}는 → 통신사 대전은)
    const J: Dict = { 은: ['은', '는'], 는: ['은', '는'], 이: ['이', '가'], 가: ['이', '가'], 을: ['을', '를'], 를: ['을', '를'], 과: ['과', '와'], 와: ['과', '와'], 이랑: ['이랑', '랑'], 랑: ['이랑', '랑'], 으로: ['으로', '로'], 로: ['으로', '로'] };
    const ok = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].every((m: string[]) => V[m[1]!]);
    const fill = (s: string) => s.replace(/\{(\w+)\}(이랑|으로|은|는|이|가|을|를|과|와|랑|로)?(?=[\s.,!?…ㅋ]|$)/g, (m: string, key: string, j?: string) => { const v = V[key]; return j ? $.Sim.josa(v, ...J[j]) : v; }).replace(/\{(\w+)\}/g, (m: string, key: string) => V[key]);
    // 문장 고르기: 종류별 풀 + 시점(중립 · 이긴 팀 팬 · 진 팀 팬) + 경기 사실(완승 · 풀세트 · POG · 이변) + 라이벌전이면 라이벌 팬 반응
    const P = this.POOLS[k] || this.POOLS.generic, lines: any[] = [];
    // 겹치지 않게: 풀을 기사마다 정해진 순서로 섞어 앞에서부터 n개
    const theme: Dict = {}, once = (x: any) => { const m = x.match(/\{(gap|min|kda|pogc|sc|ws|ls)\}/); if (!m) return true; if (theme[m[1]]) return false; theme[m[1]] = 1; return true; };   // 같은 사실(○○ 차이 · 경기 시간 …)은 한 번만
    const fin = k === 'win' && /우승/.test(x.title), finBad = /끝까지 간다|다음|폼이면 누가|연승|하위권/;   // 결승 기사: 시즌이 끝났는데 '다음 경기' 류 댓글은 빼고 우승 반응을 넣는다
    const add = (arr: string[], who: string, n: number) => { const cand = (arr || []).filter(ok).filter((t: string) => !fin || !finBad.test(t)).map((x: string, i: number) => [this.r(seed, who + 'o' + i), x]).sort((a, b) => a[0] - b[0]).map((e: (number | string)[]) => e[1]); let c = 0; for (const text of cand) { if (c >= n) break; if (!once(text)) continue; lines.push({ text, who }); c++; } };
    const heat = (rv ? 3 : 0) + (k === 'title' ? 3 : 0) + (/^fame/.test(k) && w && $.Fame.team(w) >= 80 ? 2 : 0) + (F.p && (F.p.ovr || 0) >= 88 ? 2 : 0) + ($.Rivalry.mine().some((id: string) => F.teams.some((y: Team) => y.id === id)) ? 1 : 0);
    const n = 6 + Math.min(6, heat) + Math.floor(this.r(seed, 'n') * 3);
    if (Array.isArray(P)) add(P, 'n', n);
    else { add(P.neutral, 'n', Math.ceil(n * .4)); add(P.fanW, 'w', Math.ceil(n * .25)); if (k !== 'title' || l) add(P.fanL, 'l', Math.ceil(n * .2)); }   // 우승 기사에 준우승 팀이 안 나오면 '준우승' 팬 글은 뺀다
    if (fin) add(P.final, 'n', 3);
    if (k === 'win') { if (sc && n2 === 0) add(P.sweep, 'sw', 1); if (sc && n2 > 0 && n1 - n2 === 1) add(P.close, 'cl', 2); if (R.pog) add(P.pog, 'pg', 2); if (R.upset) add(P.upset, 'up', 2); if (R.comeback) add(P.comeback, 'cb', 1); if (R.ws) add(P.streakW, 'w', 1); if (R.ls) add(P.streakL, 'l', 1); }
    if (k === 'soloq' && !F.p) add(this.POOLS.soloqAm, 'am', 2);
    if (k === 'thanks' && F.p && w) {   // 작별: 핵심 선수였나 · 팀이 부진했나
      const j = $.Fame.join && $.Fame.join[F.p.id], yrs = j ? $.Fmt.daysBetween(j, $.Clock.today()) / 365 : 0;
      const ov = F.p.ovr || 0, weak = this.weakLast(w), star = ov >= 88 || (yrs >= 3 && ov >= 80);
      // 부진한 팀을 떠나면 이해 · 응원 (팀의 얼굴급 슈퍼스타만 그래도 화낸다), 아니면 핵심 선수를 놓친 프런트에 화낸다
      if (weak && ov < 92) add(this.POOLS.thanksWeak, 'n', 4);
      else if (star) add(this.POOLS.thanksStar, 'w', 3 + (ov >= 92 ? 1 : 0));
    }
    if (rv && k === 'win') { add(this.POOLS.rivalWin, 'rw', 3); add(this.POOLS.rivalLose, 'rl', 2); }
    const used = new Set(), out: any[] = [];
    lines.forEach((L: any, i) => {
      const text = fill(L.text); if (used.has(text)) return; used.add(text);
      const fanT = L.who === 'w' || L.who === 'rw' ? w : L.who === 'l' || L.who === 'rl' ? l : null;
      const site = fanT && this.r(seed, 'fs' + i) < .55 ? [`${fanT.short} 팬 갤러리`, 'fan'] : this.pick(seed, 's' + i, this.SITES);
      const up = Math.floor(this.r(seed, 'u' + i) ** 2 * (300 + heat * 180)), reps: any[] = [];
      const nr = up > 200 ? Math.floor(this.r(seed, 'r' + i) * 3) : this.r(seed, 'r' + i) < .2 ? 1 : 0;
      const fan = ['w', 'l', 'rw', 'rl'].includes(L.who), pool = (j: number) => k === 'thanks' ? this.POOLS.THANKS_REPLY : fan && this.r(seed, 'rv' + i + j) < .6 ? this.REPLY_VS : /ㅋㅋ|드립|짤/.test(text) && this.r(seed, 'rf' + i + j) < .5 ? this.REPLY_FUN : this.REPLY;
      for (let j = 0; j < nr; j++) reps.push({ nick: this.nick(seed, 'rn' + i + j), text: this.pick(seed, 'rp' + i + j, pool(j)), up: Math.floor(this.r(seed, 'ru' + i + j) * up * .4) });
      out.push({ site: site[0], cls: site[1], nick: this.nick(seed, 'nk' + i), text, up, ago: this.pick(seed, 'ag' + i, this.AGO), replies: reps });
    });
    return out.sort((a: any, b: any) => b.up - a.up);
  },
  // 감독 부임 반응: 평판 · 구단 레전드 여부
  hire() {
    const m = $.App.state.manager, t = $.Roster.team(); if (!m || !t) return null;
    const legend = m.background && m.background.formerTeam === t.id, rep = m.reputation || 50, nm = m.displayName || m.name;
    const lines = legend ? [`${$.Sim.josa(nm, '이', '가')} 다시 온다니 ㄷㄷ 기대되면 개추`, `레전드의 귀환이다`, `${t.short}의 피가 흐르는 감독`, `선수 때처럼만 해 줘라 ${nm}`, `이건 낭만이다`, `${t.short} 프런트 이번엔 잘했다`]
      : rep >= 75 ? [`${nm} 감독이면 무조건 우승 후보`, `${t.short} 이번엔 진심이네`, `명장 모셔 왔다 ㅋㅋ`, `선수 영입도 따라오겠네`, `이 감독 밴픽 스타일 좋아함`]
      : rep >= 45 ? [`${nm}? 누구지 찾아보는 중`, `일단 지켜보자`, `${t.short} 프런트 믿어 본다`, `첫 시즌 성적 보고 판단함`, `코치 시절 평판은 좋았다던데`, `밴픽만 잘하면 된다`]
      : [`${$.Sim.josa(nm, '이', '가')} 누군데;;`, `${t.short} 프런트 정신 차려라`, `이거 맞냐…`, `신인 감독 키운다고 생각하자`, `기대는 안 하는데 잘하면 사과함`, `시즌 끝나고 다시 얘기하자`];
    const seed = 'hire' + nm + t.id;
    return lines.map((text, i) => { const s = this.pick(seed, 's' + i, this.SITES); return { site: i < 2 ? `${t.short} 팬 갤러리` : s[0], cls: i < 2 ? 'fan' : s[1], nick: this.nick(seed, 'n' + i), text, up: Math.floor(this.r(seed, 'u' + i) ** 2 * 900), ago: this.pick(seed, 'ag' + i, this.AGO), replies: [] }; }).sort((a, b) => b.up - a.up);
  },
  count(list: any) { return (list || []).reduce((s: number, c: any) => s + 1 + (c.replies || []).length, 0); },
  html(list: any) {
    return `<div class="cm-list">${list.map((c: any) => `<div class="cm-row"><div class="cm-top"><span class="cm-site ${c.cls}">${$.UI.esc(c.site)}</span><b>${$.UI.esc(c.nick)}</b><small>${c.ago || ''}</small><em>▲ ${c.up}</em></div><p>${$.Links.text(c.text)}</p>
      ${(c.replies || []).map((r: any) => `<div class="cm-reply"><span>ㄴ</span><b>${$.UI.esc(r.nick)}</b><p>${$.Links.text(r.text)}</p><em>▲ ${r.up}</em></div>`).join('')}</div>`).join('')}</div>`;
  },
};

// ---------- js/meet.js ----------
export const Meet: Dict = {
  COOL: 14, PROMISE_DAYS: 45, DENY_DAYS: 90,
  st() { return ($.App.state.meet ||= { last: {}, promise: {}, denied: {} }); },
  hid(p: Player, k: string, d: number = 11) { return ((p.attributes || {}).hidden || {})[k] ?? d; },
  ment(p: Player, k: string, d: number = 11) { return ((p.attributes || {}).mental || {})[k] ?? d; },
  left(pid: string) { const l = this.st().last[pid]; return l ? Math.max(0, this.COOL - $.Fmt.daysBetween(l, $.Clock.today())) : 0; },
  // 최근 트레이드설 (45일 안, 아직 면담으로 풀지 않음)
  rumor(pid: string) { const e = Rel.log(pid).find((x: any) => /트레이드설/.test(x.why || '')); return e && $.Fmt.daysBetween(e.d, $.Clock.today()) <= 45 && !(this.st().cleared || {})[pid + e.d] ? e : null; },
  formAvg(p: Player) { const f = $.Roster.status(p).form; return f.reduce((a: number, v: string) => a + +v, 0) / f.length; },

  topics(p: Player) {
    const L = this.topicsBase(p); if (!flags.away) return L;
    const st = $.Roster.status(p); if (!$.Away.on(p.id) && (st.morale <= 2 || (typeof $.Cond !== 'undefined' && ($.Cond.st().f[p.id] || 0) < -.3))) L.push({ k: 'rest', label: '며칠 쉬고 오라고 한다', desc: '이틀 휴가를 줍니다. 그동안 훈련 · 스크림에서 빠집니다.' }); return L;
  },
  topicsBase(p: Player) {
    const lv = p.level || 'first', st = $.Roster.status(p), out: any[] = [];
    out.push({ k: 'praise', label: '최근 활약을 칭찬한다', desc: '폼이 좋을 때 효과가 큽니다. 부진할 때는 빈말로 들릴 수 있어요.' });
    out.push({ k: 'trust', label: '믿고 있다고 다독인다', desc: '사기가 떨어졌거나 부진한 선수에게 잘 통합니다.' });
    out.push({ k: 'demand', label: '더 잘해야 한다고 쓴소리한다', desc: '야망이 크거나 노련한 선수는 자극을 받지만, 여린 선수는 상처받습니다.' });
    if ((lv !== 'first' || p.sub) && !this.st().promise[p.id]) out.push({ k: 'future', label: lv === 'first' ? '주전 기회를 약속한다' : '1군 콜업을 약속한다', desc: `${this.PROMISE_DAYS}일 안에 ${lv === 'first' ? '주전으로 기용' : '1군으로 올리'}지 않으면 크게 실망합니다.` });
    if (this.rumor(p.id)) out.push({ k: 'rumorDeny', label: '트레이드설은 사실무근이라고 한다', desc: `안심시키지만, ${this.DENY_DAYS}일 안에 이 선수를 트레이드하면 선수단 전체가 실망합니다.` },
      { k: 'rumorHonest', label: '팀 사정을 솔직하게 설명한다', desc: '충성도가 높은 선수일수록 이해해 줍니다.' });
    if (st.morale <= 1) out.push({ k: 'listen', label: '고민을 들어 준다', desc: '말없이 들어 주는 것만으로도 풀리는 선수가 있습니다.' });
    return out;
  },

  // 반응: [관계 변화, 사기 변화, 선수의 말]
  react(p: Player, k: string) {
    if (!flags.away || k !== 'rest') return this.reactBase(p, k);
    const from = $.Clock.today(), to = $.Away.clip(from, 2); if (!to) return [0, 0, '오늘 경기가 있어서요… 경기 끝나고 쉬겠습니다.'];
    $.Away.set(p.id, 'leave', from, to, '면담 후 휴식');
    return [5, 2, ['감사합니다. 솔직히 좀 지쳐 있었어요. 푹 쉬고 오겠습니다.', '정말요? 이틀만 쉬어도 훨씬 나을 것 같아요.', '배려해 주셔서 감사합니다. 머리 좀 비우고 오겠습니다.'][Math.floor($.G.rand(p.id + from, 'rest') * 3)]];
  },
  reactBase(p: Player, k: string) {
    const loy = this.hid(p, 'loyalty'), amb = this.hid(p, 'ambition'), calm = this.ment(p, 'composure'), vet = (p.age || 20) >= 25;
    const form = this.formAvg(p), mor = $.Roster.status(p).morale, r = $.G.rand(p.id + $.Clock.today(), 'meet' + k);
    const say = (a: number, b: number, c: string) => [a, b, c];
    switch (k) {
      case 'praise':
        return form >= 7 ? say(6, 1, '감사합니다! 지금 감이 좋아요. 이대로 쭉 가 보겠습니다.')
          : form >= 6 ? say(3, 1, '좋게 봐 주셔서 감사해요. 더 잘할 수 있습니다.')
          : say(r < .5 ? 0 : -1, 0, '…요즘 제 경기력은 제가 제일 잘 알아요. 그래도 말씀은 감사합니다.');
      case 'trust':
        return mor <= 1 || form < 6 ? say(6, 2, vet ? '그렇게 말씀해 주시니 마음이 놓입니다. 다시 제 폼 찾아오겠습니다.' : '정말요? …힘이 나요. 다음 경기는 꼭 보여 드릴게요.')
          : say(2, 0, '네, 감사합니다. 지금은 괜찮아요.');
      case 'demand':
        return amb >= 14 || (vet && calm >= 12) ? say(1, 1, '맞는 말씀입니다. 저도 지금이 만족스럽지 않아요. 바꿔 보겠습니다.')
          : calm <= 9 ? say(-9, -2, '…알겠습니다. (표정이 굳었다)')
          : say(-4, -1, '네… 노력하고 있는데 아쉽네요.');
      case 'future': {
        const lv = p.level || 'first';
        this.st().promise[p.id] = { until: $.Store.addDays($.Clock.today(), this.PROMISE_DAYS), kind: lv === 'first' ? 'starter' : 'first', made: $.Clock.today() };
        return say(amb >= 13 ? 9 : 6, 2, lv === 'first' ? '정말이죠? 그 말 믿고 준비하겠습니다.' : '1군이요? …꼭 기회 잡겠습니다. 감사합니다!');
      }
      case 'rumorDeny':
        this.st().denied[p.id] = $.Clock.today(); this.clear(p.id);
        return say(loy >= 12 ? 12 : 8, 2, '다행이에요. 기사 보고 잠을 못 잤거든요. 그 말 믿겠습니다.');
      case 'rumorHonest':
        this.clear(p.id);
        return loy >= 14 ? say(7, 1, '솔직하게 말씀해 주셔서 감사합니다. 팀 사정은 이해해요. 남는 동안은 최선을 다하겠습니다.')
          : loy >= 10 ? say(3, 0, '…이해는 합니다. 그래도 서운한 건 어쩔 수 없네요.')
          : say(-3, -1, '결국 언제든 보낼 수 있다는 말씀이네요. 저도 제 거취를 생각해 보겠습니다.');
      case 'listen':
        return say(4 + (calm <= 10 ? 2 : 0), 1, '이야기 들어 주셔서 감사해요. 혼자 끙끙 앓고 있었는데 좀 후련해요.');
    }
    return say(0, 0, '네.');
  },
  clear(pid: any) { const e = Rel.log(pid).find((x: any) => /트레이드설/.test(x.why || '')); if (e) (this.st().cleared ||= {})[pid + e.d] = 1; },

  open(pid: string) {
    if ($.App.state.unemployed) { $.UI.toast('무직 상태에서는 선수와 면담할 수 없습니다.', 3000); return; }
    const hit = $.Player.find(pid); if (!hit) return;
    const p = hit.p, wait = this.left(pid);
    if (wait) { $.UI.toast(`${p.name} 선수와는 최근에 면담했습니다. ${wait}일 뒤에 다시 할 수 있어요.`, 3000); return; }
    openMeeting(this, p);
  },
  // 고른 이야기 k를 한다 → 선수의 반응 · 관계가 어떻게 바뀌었는지
  talk(p: Player, k: string, label: string) {
    const pid = p.id, before = Rel.word(pid), [dr, dm, line] = this.react(p, k);
    Rel.add(pid, dr, `면담: ${label}`);
    const mor = $.World.morale(); mor[pid] = (mor[pid] || 0) + dm;
    this.st().last[pid] = $.Clock.today();
    const after = Rel.word(pid);
    $.Inbox.push({ from: { name: p.name, role: 'player', photo: p.photo }, subject: `${$.Sim.josa(p.name, '과', '와')} 면담: ${label}`, body: `“${line}”\n\n감독과의 관계: ${before}${after !== before ? ' → ' + after : ''}` });
    return { label, line, before, after, face: dr >= 5 ? '😊' : dr > 0 ? '🙂' : dr === 0 ? '😐' : dr > -5 ? '😕' : '😠' };
  },

  // 매일: 약속 기한 확인
  daily(today: string) {
    const t = $.Roster.team(); if (!t) return;
    const S = this.st();
    Object.entries(S.promise).forEach(([pid, pr]: any) => {
      const hit = $.Player.find(pid); if (!hit || hit.t !== t) { delete S.promise[pid]; return; }
      const p = hit.p, done = pr.kind === 'starter' ? (p.level === 'first' && !p.sub) : p.level === 'first';
      if (done) { delete S.promise[pid]; Rel.add(pid, 4, '면담 약속을 지킴'); return; }
      if (today < pr.until) return;
      delete S.promise[pid];
      Rel.add(pid, -20, '면담 약속을 어김'); const mor = $.World.morale(); mor[pid] = (mor[pid] || 0) - 3;
      $.Inbox.push({ from: { name: p.name, role: 'player', photo: p.photo }, subject: `${p.name}, 약속에 대해 실망했다고 합니다`, priority: 'todo', link: 'roster-relations',
        body: pr.kind === 'starter' ? '감독님, 주전 기회를 주신다고 하셨잖아요. …솔직히 많이 실망했습니다.' : '1군에 올려 주신다고 하셔서 기다렸는데요. 이제 무슨 말을 믿어야 할지 모르겠어요.' });
    });
  },
  // 트레이드로 보낸 선수에게 '사실무근'이라고 했었다면: 선수단 전체가 실망
  traded(pid: string) {
    const d = this.st().denied[pid]; if (!d || $.Fmt.daysBetween(d, $.Clock.today()) > this.DENY_DAYS) return;
    delete this.st().denied[pid];
    const t = $.Roster.team(); t.players.forEach((p) => Rel.add(p.id, -6, '트레이드설을 부인하고 트레이드'));
    const mor = $.World.morale(); t.players.forEach((p) => { mor[p.id] = (mor[p.id] || 0) - 1; });
    $.Inbox.push({ from: { name: '주장', role: 'player' }, subject: '선수단 분위기가 좋지 않습니다', priority: 'todo', link: 'roster-relations', body: '감독님이 트레이드는 없다고 하셨던 선수가 결국 떠나서, 다들 동요하고 있습니다. 감독님 말을 어디까지 믿어야 하나 하는 분위기예요.' });
  },
};

// ---------- js/asiangames.js ----------
export const AG: Dict = {
  HOST: { 2030: '도하', 2034: '리야드' },
  NATIONS: [['South Korea', '대한민국', 76], ['China', '중국', 76], ['Taiwan', '대만', 69], ['Vietnam', '베트남', 69], ['Japan', '일본', 62], ['Hong Kong', '홍콩', 60], ['Thailand', '태국', 58], ['Saudi Arabia', '사우디아라비아', 58],
    ['Philippines', '필리핀', 57], ['Mongolia', '몽골', 57], ['Kazakhstan', '카자흐스탄', 56], ['Indonesia', '인도네시아', 55], ['Malaysia', '말레이시아', 55], ['Singapore', '싱가포르', 54], ['India', '인도', 53], ['Macau', '마카오', 52]],
  st() { return ($.App.state.ag ||= {}); },
  year(d: string) { const y = +d.slice(0, 4); return y >= 2030 && (y - 2030) % 4 === 0 ? y : null; },
  host(y: any) { return this.HOST[y] || ''; },
  label(y: any) { return `${y} ${this.host(y) ? this.host(y) + ' ' : ''}아시안게임`; },
  r(k: any) { return $.G.rand(($.App.state.seed || '') + ':ag:' + k, 'ag'); },
  // 후보: 1군 · 2군 · 아카데미 · FA 모두 (0.3.11: 예전에는 생성 유스 · 아카데미가 빠져 2030년쯤 최상위권 유스가 뽑히지 않았다)
  all() { return [...$.App.db.teams.flatMap((t) => [...t.players, ...(t.cl || []), ...(t.academy || [])].map((p) => [p, t])), ...(($.App.db.free || {}).players || []).map((p) => [p, $.App.db.free])].filter(([p]) => p!.role !== 'COACH' && p!.nation); },
  // 나라별 대표: 포지션마다 가장 잘하는 선수 + 후보 1명. 모자라면 가상 선수
  // 선발 점수: OVR + 한국 미필 가산 (금메달이면 병역 면제라 미필 선수를 우대한다)
  MIL_BONUS: 3,
  score(p: any, nation: any) { return (p.ovr || 0) + (nation === 'South Korea' && $.Life.mil(p) === 'none' ? this.MIL_BONUS : 0); },
  pick(nation: any, base: any, skip: any = {}) {
    const pool = this.all().filter(([p]: any) => p.nation === nation && !skip[p.id]), out: any[] = [], by = (a: any, b: any) => this.score(b[0], nation) - this.score(a[0], nation);
    $.G.ROLES.forEach((r) => { const c = pool.filter(([p]: any) => p.role === r && !out.some((x: any) => x && x.p === p)).sort(by)[0]; out.push(c ? { p: c[0], t: c[1], role: r } : null); });
    const sub = pool.filter(([p]: any) => !out.some((x: any) => x && x.p === p)).sort(by)[0];
    const fill = (r: any, i: any) => ({ fake: true, role: r, name: `${nation.slice(0, 3).toUpperCase()}-${$.G.ROLE_KO[r]}`, ovr: Math.round(base + (this.r(nation + r + i) - .5) * 8) });
    return { start: out.map((x: any, i) => x || fill($.G.ROLES[i], i)), sub: sub ? { p: sub[0], t: sub[1] } : null };
  },
  // 로스터 한 줄: "탑 Kiin (GEN · 군필)"
  line(x: any, role: any) {
    if (x.fake) return `${$.G.ROLE_KO[x.role]} ${x.name}`;
    const h = $.Player.find(x.id || x); if (!h) return '';
    const m = h.p.nation === 'South Korea' ? (({ none: '미필', served: '군필', exempt: '면제' }) as Dict)[$.Life.mil(h.p)] || '' : '';
    return `${role ? $.G.ROLE_KO[role] + ' ' : ''}${h.p.name} (${h.t.short || 'FA'}${m ? ' · ' + m : ''})`;
  },
  ids(Y: any, n: any) { const E = this.st()[Y], R = E.roster[n]; return R ? [...R.start.filter((x: any) => !x.fake).map((x: any) => x.id), ...(R.sub ? [R.sub] : [])].filter((id: any) => !(E.no || {})[id]) : []; },

  daily(today: string) {
    const Y = this.year(today); if (!Y || !$.App.state.teamId) return;
    const S = this.st(), E = (S[Y] ||= {}), md = today.slice(5);
    // 1. 감독 선임
    if (md === '08-01' && !E.coach) {
      const free = [...(($.App.db.free || {}).players || []).filter((p) => p.role === 'COACH'), ...((typeof $.StaffC !== 'undefined' && $.StaffC.st().pool) || [])];
      const c = free[Math.floor(this.r(Y + 'coach') * Math.max(1, free.length))];
      E.coach = c ? c.name : (typeof $.StaffC !== 'undefined' ? $.StaffC.gen('any', 15, 'ag' + Y).name : '국가대표 감독');   // 쉬고 있는 지도자가 없으면 은퇴한 지도자
      $.Market.post(`[아시안게임] ${this.label(Y)} 국가대표 감독에 ${E.coach}`, `대한민국 e스포츠 국가대표팀 감독으로 ${$.Sim.josa(E.coach, '이', '가')} 선임됐습니다. 지금 소속팀이 없는 지도자로, 대회 준비에 전념합니다.\n\n대회는 ${Y}년 12월 1일부터 12일까지 ${this.host(Y) || '개최지'}에서 열리고, 로스터는 9월 중순 발표됩니다. 금메달을 따면 미필 선수는 병역 면제를 받습니다.`, null);
    }
    // 2. 로스터 발표 · 차출 요청
    if (md === '09-15' && !E.roster) {
      E.roster = {};
      this.NATIONS.forEach(([n, , base]: any) => { const R = this.pick(n, base); E.roster[n] = { start: R.start.map((x: any) => x.fake ? x : { id: x.p.id, role: x.role }), sub: R.sub ? R.sub.p.id : null }; });
      const kr = E.roster['South Korea'], cn = E.roster.China, mil = this.ids(Y, 'South Korea').filter((id: any) => $.Player.find(id) && $.Life.mil($.Player.find(id)!.p) === 'none').length;
      $.Market.post(`[아시안게임] 대한민국 국가대표 로스터 발표 — 미필 ${mil}명`, `${E.coach || '국가대표 감독'} 감독이 ${this.label(Y)} 로스터를 발표했습니다.\n\n${kr.start.map((x: any) => this.line(x, x.role)).join('\n')}\n후보 ${kr.sub ? this.line(kr.sub) : '-'}\n\n"기량이 비슷하면 병역 문제가 걸린 선수에게 기회를 주려 했습니다." — ${E.coach || '감독'}\n\n최대 라이벌 중국은 ${$.Sim.josa(cn.start.filter((x: any) => !x.fake).map((x: any) => ($.Player.find(x.id) || { p: {} }).p.name).join(', '), '으로', '로')} 맞섭니다.`, null);
      this.askMine(Y, today);
    }
    // 3. 소집
    if (md === '11-20' && E.roster && !E.camp) { E.camp = 1; this.called(Y).forEach((id: any) => { if (typeof $.Away !== 'undefined') $.Away.set(id, 'event', today, `${Y}-12-12`, `국가대표 소집 (${this.label(Y)})`); }); $.Market.post(`[아시안게임] 대표팀 소집 — ${$.Sim.josa(this.host(Y) || '개최지', '으로', '로')} 출국 준비`, `대한민국 대표팀이 ${this.label(Y)}을 앞두고 소집됐습니다. 선수들은 대회가 끝나는 12월 12일까지 소속팀을 떠나 합숙합니다.`, null); }
    // 4. 대회 (12/5 조별 · 12/8 8강 · 12/10 4강 · 12/12 결승)
    if (md === '12-05' && E.roster && !E.groups) this.groups(Y);
    if (md === '12-08' && E.groups && !E.qf) this.qf(Y);
    if (md === '12-10' && E.qf && !E.sf) this.sf(Y);
    if (md === '12-12' && E.sf && !E.done) this.finals(Y);
  },
  called(Y: any) { const E = this.st()[Y] || {}; if (!E.roster) return []; return Object.values(E.roster).flatMap((R: any) => [...R.start.filter((x: any) => !x.fake).map((x: any) => x.id), ...(R.sub ? [R.sub] : [])]).filter((id: any) => !(E.no || {})[id]); },
  askMine(Y: any, today: any) {
    const E = this.st()[Y], my = $.Roster.team(); if ($.App.state.unemployed) return;   // 무직이면 옛 구단이 답한다
    Object.entries(E.roster).forEach(([n, R]: any) => {
      [...R.start.filter((x: any) => !x.fake).map((x: any) => x.id), ...(R.sub ? [R.sub] : [])].forEach((id: any) => {
        const h = $.Player.find(id); if (!h || h.t.id !== my.id) return;
        const p = h.p, mand = n === 'South Korea' && $.Life.mil(p) === 'none', nk = (this.NATIONS.find((x: any) => x[0] === n) || [])[1];
        $.Inbox.push({ from: { name: `${nk} 국가대표팀`, role: 'board' }, subject: `${p.name}, ${this.label(Y)} 로스터에 차출해도 되겠습니까?`, priority: 'urgent', stop: true, ctx: { pid: id, y: Y, nation: n, mand, on: $.Store.addDays(today, 7) },
          body: `${nk} 국가대표팀이 ${$.Sim.josa(p.name, '을', '를')} ${this.label(Y)} 로스터에 뽑았습니다.\n\n소집: 11월 20일 ~ 12월 12일 (이 기간 팀 훈련 · 스크림에서 빠집니다)\n${mand ? '\n미필 선수입니다. 금메달이면 병역 면제를 받을 수 있어 사실상 거절하기 어렵습니다. 거절하면 선수와 팬 · 미디어의 반발이 큽니다.' : n === 'South Korea' ? `\n${$.Life.mil(p) === 'served' ? '군필' : '병역 면제'} 선수라 구단이 정할 수 있습니다.` : '\n구단이 정할 수 있습니다.'}`,
          choices: [{ label: '차출을 허락한다', act: 'agCall', arg: 'ok', reply: `${$.Sim.josa(p.name, '이', '가')} 국가대표로 나갑니다.` }, { label: mand ? '차출을 거절한다 (반발 큼)' : '차출을 거절한다', act: 'agCall', arg: 'no', reply: mand ? '선수와 팬들이 크게 반발하고 있습니다.' : '국가대표팀이 다른 선수를 뽑습니다.' }] });
      });
    });
  },
  // 조별: 4개 조 단판 풀리그 · 상위 2팀 8강
  groups(Y: any) {
    const E = this.st()[Y], P: Dict = {}, ord = [...this.NATIONS].sort((a: any, b: any) => this.teamPow(Y, b[0]) - this.teamPow(Y, a[0]));
    ord.forEach(([n]: any) => { P[n] = this.teamPow(Y, n); });
    const G4: any[][] = [[], [], [], []]; ord.forEach(([n]: any, i) => { const k = Math.floor(i / 4) % 2 ? 3 - i % 4 : i % 4; G4[k]!.push(n); });   // 시드 분산
    E.gm = [];
    E.groups = G4.map((g, gi) => { const w: Dict = {}; g.forEach((n: any) => { w[n] = 0; }); for (let a = 0; a < g.length; a++) for (let b = a + 1; b < g.length; b++) { const m = this.match(Y, g[a], g[b], 'g' + gi + a + b, 1); w[m.w]++; E.gm.push({ g: gi, ...m }); } return g.slice().sort((a: any, b: any) => w[b] - w[a] || P[b] - P[a]).map((n: any) => [n, w[n]]); });
    const mine = E.groups.findIndex((g: any) => g.some(([n]: any) => n === 'South Korea')), rank = E.groups[mine].findIndex(([n]: any) => n === 'South Korea') + 1;
    const kr = E.gm.filter((m: any) => m.a === 'South Korea' || m.b === 'South Korea').map((m: any) => `${m.w === 'South Korea' ? '승' : '패'} vs ${this.nk(m.a === 'South Korea' ? m.b : m.a)}`).join(' · ');
    const upset = E.gm.filter((m: any) => P[m.l] - P[m.w] >= 4).map((m: any) => `${$.Sim.josa(this.nk(m.w), '이', '가')} ${$.Sim.josa(this.nk(m.l), '을', '를')} 잡았습니다`);
    $.Market.post(`[아시안게임] 조별 리그 — 대한민국 ${'ABCD'[mine]}조 ${rank}위${rank <= 2 ? ' 8강 진출' : ' 탈락'}`,
      `${this.label(Y)} 조별 리그가 끝났습니다.\n\n대한민국: ${kr}\n\n${E.groups.map((g: any, i: any) => `${'ABCD'[i]}조 — ${g.map(([n, w]: any, k: any) => `${k + 1}. ${this.nk(n)} ${w}승`).join(' · ')}`).join('\n')}${upset.length ? `\n\n이변: ${upset.join(', ')}` : ''}\n\n각 조 1·2위가 8강(3판 2선승)에 오릅니다.`, null);
  },
  qf(Y: any) {
    const E = this.st()[Y], q = E.groups.map((g: any) => g.slice(0, 2).map((x: any) => x[0]));
    E.qf = [[q[0][0], q[1][1]], [q[2][0], q[3][1]], [q[1][0], q[0][1]], [q[3][0], q[2][1]]].map((m, i) => this.match(Y, m[0], m[1], 'qf' + i, 3));
    const kr = E.qf.find((m: any) => m.a === 'South Korea' || m.b === 'South Korea');
    $.Market.post(`[아시안게임] 8강 — ${kr ? (kr.w === 'South Korea' ? `대한민국, ${this.nk(kr.l)} ${$.Sim.josa(kr.s, '으로', '로')} 꺾고 4강` : `대한민국, ${this.nk(kr.w)}에 ${kr.s.split(':').reverse().join(':')} 충격패`) : '대한민국 없는 8강'}`,
      `${E.qf.map((m: any) => `${this.nk(m.w)} ${m.s} ${this.nk(m.l)}`).join('\n')}\n\n4강(5판 3선승)은 12월 10일입니다.`, null);
  },
  sf(Y: any) {
    const E = this.st()[Y], w = E.qf.map((m: any) => m.w);
    E.sf = [[w[0], w[1]], [w[2], w[3]]].map((m, i) => this.match(Y, m[0], m[1], 'sf' + i, 5));
    const kr = E.sf.find((m: any) => m.a === 'South Korea' || m.b === 'South Korea');
    $.Market.post(`[아시안게임] 4강 — ${kr ? (kr.w === 'South Korea' ? `대한민국 결승 진출, 상대는 ${this.nk(E.sf.find((m: any) => m !== kr).w)}` : `대한민국, ${this.nk(kr.w)}에 막혀 동메달 결정전으로`) : `결승은 ${this.nk(E.sf[0].w)} 대 ${this.nk(E.sf[1].w)}`}`,
      `${E.sf.map((m: any) => `${this.nk(m.w)} ${m.s} ${this.nk(m.l)}`).join('\n')}\n\n결승과 동메달 결정전은 12월 12일입니다.`, null);
  },
  finals(Y: any) {
    const E = this.st()[Y], f = this.match(Y, E.sf[0].w, E.sf[1].w, 'f', 5), b = this.match(Y, E.sf[0].l, E.sf[1].l, 'b', 3);
    const gold = f.w, silver = f.l, bronze = b.w;
    E.done = { gold, silver, bronze, final: f, bronzeM: b };
    const mvp = this.ids(Y, gold).map((id: any) => $.Player.find(id)).filter(Boolean).sort((x: any, y: any) => (y.p.ovr || 0) + $.G.rand(Y + y.p.id, 'mvp') * 4 - (x.p.ovr || 0) - $.G.rand(Y + x.p.id, 'mvp') * 4)[0];
    const exempt: any[] = [];
    if (gold === 'South Korea') {
      $.Player.MIL_WHY['ag' + Y] = `${Y} 아시안게임`;
      this.ids(Y, 'South Korea').forEach((id: any) => { const h = $.Player.find(id); if (h && $.Life.mil(h.p) === 'none') { $.Life.st().mil[id] = { v: 'exempt', why: 'ag' + Y }; h.p.military = 'exempt'; h.p.militaryWhy = 'ag' + Y; exempt.push(h); } });
    }
    const ours = this.NATIONS.flatMap(([n]: any) => this.ids(Y, n)).map((id: any) => $.Player.find(id)).filter((h: any) => h && h.t.id === $.App.state.teamId);
    const krRes = gold === 'South Korea' ? (exempt.length ? `병역 면제: ${exempt.map((h: any) => `${h.p.name}(${h.t.short})`).join(', ')}` : '로스터에 미필 선수가 없어 병역 면제 대상은 없습니다.')
      : `대한민국은 ${silver === 'South Korea' ? '은메달' : bronze === 'South Korea' ? '동메달' : '메달을 따지 못했습니다'}${silver === 'South Korea' || bronze === 'South Korea' ? '에 그쳐 병역 면제는 받지 못했습니다' : ''}.`;
    $.Market.post(`[아시안게임] ${this.label(Y)} 금메달 ${this.nk(gold)}${gold === 'South Korea' ? ` — 미필 ${exempt.length}명 병역 면제` : ''}`,
      `결승: ${this.nk(gold)} ${f.s} ${this.nk(silver)}\n동메달 결정전: ${this.nk(bronze)} ${b.s} ${this.nk(b.l)}\n\n🥇 ${this.nk(gold)}  🥈 ${this.nk(silver)}  🥉 ${this.nk(bronze)}\n\n${mvp ? `대회 MVP: ${mvp.p.name} (${this.nk(gold)})\n` : ''}${krRes}${ours.length ? `\n\n우리 팀 선수: ${ours.map((h: any) => h.p.name).join(', ')}` : ''}`, mvp ? mvp.p.id : null);
    // 메달 기록
    const give = (n: any, k: any, lb: any) => this.ids(Y, n).forEach((id: any) => { $.Awards.give(id, Y, k, `${this.label(Y)} ${lb}`); });
    give(gold, 'intl', '금메달'); give(silver, 'ap2', '은메달'); give(bronze, 'ap3', '동메달');
    if (mvp) $.Awards.give(mvp.p.id, Y, 'fmvp', `${this.label(Y)} MVP`);
    const mine = exempt.filter((h: any) => h.t.id === $.App.state.teamId);
    if (mine.length) { $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `금메달! ${mine.map((h: any) => h.p.name).join(', ')} 병역 면제`, priority: 'urgent', stop: true, body: `${this.label(Y)}에서 대한민국이 금메달을 땄습니다. ${mine.map((h: any) => h.p.name).join(', ')} 선수가 병역 면제를 받았습니다.\n\n이제 입대 걱정 없이 선수 생활을 이어갈 수 있습니다.` }); mine.forEach((h: any) => { const M = $.World.morale(); M[h.p.id] = (M[h.p.id] || 0) + 3; }); $.World.apply({ fans: 3 }, {}); }
  },
  nk(n: any) { return (this.NATIONS.find((x: any) => x[0] === n) || [, n])[1]; },
  teamPow(Y: any, n: any) {
    const R = (this.st()[Y].roster || {})[n], E = this.st()[Y]; if (!R) return 50;
    const ps = R.start.map((x: any) => { if (x.fake) return x.ovr; if ((E.no || {})[x.id]) return R.sub && $.Player.find(R.sub) ? ($.Player.find(R.sub)!.p.ovr || 60) - 3 : 55; const h = $.Player.find(x.id); return h ? h.p.ovr || 60 : 55; });
    return ps.reduce((a: any, b: any) => a + b, 0) / 5;
  },
  match(Y: any, a: any, b: any, salt: any, bo: any = 1) {
    const pa = this.teamPow(Y, a), pb = this.teamPow(Y, b), p = 1 / (1 + Math.exp(-(pa - pb) / 3.2));
    let wa = 0, wb = 0, k = 0; const need = Math.ceil(bo / 2);
    while (wa < need && wb < need) { $.G.rand(($.App.state.seed || '') + Y + salt + a + b + (k++), 'agw') < p ? wa++ : wb++; }
    return wa > wb ? { a, b, w: a, l: b, s: `${wa}:${wb}` } : { a, b, w: b, l: a, s: `${wb}:${wa}` };
  },
};

// js/scrim.js 자리
export function install1() {

// 밴픽 기록(App.state.plans)은 그날 경기 계산에만 쓴다: 7일 지난 것은 지워 세이브 크기 · 저장 부담을 줄인다
$.Engine.on((today: string) => {
  const P = $.App.state.plans; if (!P) return;
  const old = $.Store.addDays(today, -7);
  Object.keys(P).forEach((k) => { const d = P[k] && P[k].date; if (!d || d < old) delete P[k]; });
});

// 답장 · 지나간 스크림은 코치가 대신
$.Engine.on((today: string) => {
  const my = $.Roster.team(); if ($.App.state.unemployed) return;
  Scrim.list().forEach((s: any, i: any) => {
    s.id ||= 's' + i + ':' + s.date + ':' + s.team;
    const o = $.Schedule.team(s.team); if (!o) return;
    const r = (salt: any) => $.G.rand($.App.state.seed + s.team + s.date, salt), from: Dict = { name: `${o.short} 코칭스태프`, role: 'coach' };
    if (!s.status && $.Fmt.daysBetween(s.date, today) >= 1) {
      const p = Math.max(.15, Math.min(.92, .72 - ((o.rep || 2) - (my.rep || 2)) * .14 - (o.league !== my.league ? .2 : 0)));
      if (s.on && s.on < today) { s.status = 'declined'; return; }   // 당일(어제 신청한 '내일' 스크림)은 아침에 답이 온다. 예전에는 내일로 신청하면 답장도 없이 늘 거절됐다
      if (r('yes') < p) {
        s.status = 'accepted'; s.on ||= $.Store.addDays(today, 1 + Math.floor(r('on') * 3));
        $.Inbox.push({ from, subject: `${o.short}, 스크림 수락`, link: 'training-scrims', body: `${my.short} 측 스크림 제안을 받아들입니다.\n\n${s.on === today ? '오늘' : $.Fmt.dayLabel(s.on)} 저녁, ${s.sets}판 진행하겠습니다.` });
      } else {
        s.status = 'declined';
        $.Inbox.push({ from, subject: `${o.short}, 스크림 정중히 거절`, link: 'training-scrims', body: '제안 감사합니다. 그날은 일정이 이미 차 있어 어렵겠습니다. 다음 기회에 다시 이야기 나누시죠.' });
      }
    }
    // 잡아 둔 날에 공식전(나중에 대진이 정해진 플레이오프 등)이 생기면 스크림은 취소
    if (s.status === 'accepted' && !s.result && s.on >= today && (Scrim.busy(my.id, s.on) || Scrim.busy(s.team, s.on))) {
      s.status = 'cancelled';
      $.Inbox.push({ from, subject: `${o.short} 스크림 취소 (공식전 일정)`, link: 'training-scrims', body: `${$.Fmt.dayLabel(s.on)}에 공식전 일정이 잡혀 그날 스크림은 취소합니다.` });
      return;
    }
    if (s.status === 'accepted' && s.on < today && !s.result) {
      const D = $.App.state.draft; Scrim.finish(s.id, Scrim.autoPlay(s, D && D.scrim === s.id ? D.series : null), true);
    }
  });
});
}
// js/cupdraft.js 자리
export function install2() {
$.Views['match-cupdraft'] = (el: HTMLElement) => CupDraft.render(el);
$.Engine.on((today: string) => { if ($.App.state.teamId && $.Schedule.events && $.Schedule.tpl) return CupDraft.daily(today); });
}
// js/interviews.js 자리
export function install3() {
$.Engine.ACTS.predict = (m: any, tid: any) => { (Talk.st().predict ||= {})[$.Schedule.season()] = tid; };
// 경기가 이미 끝난 뒤에 답하면 티저는 없던 일 (끝난 경기에 도발 효과만 챙기지 못하게)
$.Engine.ACTS.trash = (m: Message, mid: string) => { if ($.Season.st()[mid]) { m.choices![0]!.reply = '경기가 이미 끝나 티저는 내보내지 않았습니다.'; return; } Talk.st().trash[mid] = true; };
$.Engine.ACTS.subPromise = (m: any, pid: any) => { Talk.st().promise = { pid, due: $.Store.addDays($.Clock.today(), 14) }; };
$.Engine.ACTS.condDelta = (m: any, v: any) => { const S = $.Cond.st(), hit = $.Player.find(m.ctx.pid); if (hit) S.f[m.ctx.pid] = Math.max(-$.Cond.amp(hit.p), Math.min($.Cond.amp(hit.p), (S.f[m.ctx.pid] || 0) + v)); };
$.Engine.ACTS.condAll = (m: any, v: any) => { const S = $.Cond.st(); $.Roster.team().players.forEach((p) => { S.f[p.id] = Math.max(-$.Cond.amp(p), Math.min($.Cond.amp(p), (S.f[p.id] || 0) + v)); }); };
$.Engine.on((today: string) => { if ($.App.state.teamId && !$.App.state.unemployed && $.Schedule.events && $.Results.list) Talk.daily(today); });
// 경기 후 감독 한마디: 선수단 사기 · 관계 (MVP · 부진 선수 개별)
$.Engine.ACTS.teamTalk = (m: any, arg: any) => {
  const c = m.ctx || {}, P = (id: any) => $.Player.find(id), all = (v: any, why?: any) => { const t = $.Roster.team(); if (!t) return; const mo = $.World.morale(); t.players.forEach((p) => { mo[p.id] = (mo[p.id] || 0) + v; }); };
  const one = (id: any, v: any, why: any) => { const h = P(id); if (!h) return; const mo = $.World.morale(); mo[id] = (mo[id] || 0) + v; if (typeof Rel !== 'undefined') Rel.add(id, v > 0 ? 3 : -3, why); };
  if (arg === 'enjoy') { all(2); $.World.apply({ squad: 1 }, {}); }
  else if (arg === 'focus') { all(1); $.World.apply({ board: 1 }, {}); }
  else if (arg === 'praise') { one(c.best, 3, '경기 후 칭찬'); all(1); }
  else if (arg === 'harsh') { all(c.clean ? -2 : -1); $.World.apply({ board: 1, squad: c.clean ? -2 : 0 }, {}); }
  else if (arg === 'lift') { all(1); }
  else if (arg === 'blameMe') { all(1); $.World.apply({ squad: 2, board: -1 }, {}); }
  else if (arg === 'angry') { all(c.clean ? -1 : -2); $.World.apply({ board: 1, squad: c.clean ? 0 : -2 }, {}); }
  else if (arg === 'single') { one(c.worst, -2, '경기 후 공개 지적'); $.World.apply({ board: 1 }, {}); }
};
}
// js/community.js 자리
export function install4() {
(() => {
  const apply = $.World.apply.bind($.World);
  $.World.apply = (fx: any, ctx: any) => {
    const why = ctx && ctx.why;
    if (fx.morale && ctx && ctx.pid) Rel.add(ctx.pid, fx.morale * 3, why);
    if (fx.moraleAll && typeof $.Roster !== 'undefined' && $.Roster.team()) $.Roster.team().players.forEach((p) => Rel.add(p.id, fx.moraleAll * 2, why));
    return apply(fx, ctx);
  };
})();
}
// js/meet.js 자리
export function install5() {
$.Engine.on((today: string) => { if ($.App.state.teamId && !$.App.state.unemployed) Meet.daily(today); });
}
// js/asiangames.js 자리
export function install6() {
$.Engine.ACTS.agCall = (m: any, how: any) => {
  const c = m.ctx, E = AG.st()[c.y] || {}, M = $.World.morale();
  if (how === 'ok') { Rel.add(c.pid, 3, '국가대표 차출 허락'); return; }
  (E.no ||= {})[c.pid] = 1;
  // 대체 발탁: 같은 포지션에서 다음으로 잘하는 선수 (그 팀은 받아들인다)
  const R = (E.roster || {})[c.nation], h0 = $.Player.find(c.pid);
  if (R && h0) {
    const used: Dict = {}; Object.values(E.roster).forEach((r: any) => { r.start.forEach((x: any) => { if (!x.fake) used[x.id] = 1; }); if (r.sub) used[r.sub] = 1; }); Object.assign(used, E.no);
    const alt = AG.all().filter(([p, t]: any) => p.nation === c.nation && p.role === h0.p.role && !used[p.id] && t.id !== $.App.state.teamId).sort((a: any, b: any) => AG.score(b[0], c.nation) - AG.score(a[0], c.nation))[0];
    if (alt) { const i = R.start.findIndex((x: any) => x.id === c.pid); if (i >= 0) R.start[i] = { id: alt[0].id, role: h0.p.role }; else if (R.sub === c.pid) R.sub = alt[0].id; $.Market.post(`[아시안게임] ${AG.nk(c.nation)} 대표팀, ${h0.p.name} 대신 ${alt[0].name} 발탁`, `${$.Sim.josa(h0.p.name, '이', '가')} 소속팀 사정으로 빠지면서 ${alt[1].short}의 ${$.Sim.josa(alt[0].name, '이', '가')} 대신 합류합니다.`, alt[0].id); }
  }
  if (c.mand) { Rel.add(c.pid, -25, '아시안게임 차출 거절 (미필)'); M[c.pid] = (M[c.pid] || 0) - 4; $.World.apply({ fans: -4, media: -3, board: -2 }, {}); $.Market.post(`[논란] ${$.Roster.team().short}, ${$.Player.find(c.pid)!.p.name} 아시안게임 차출 거절`, '미필 선수의 차출을 구단이 거절해 팬들 사이에서 논란이 일고 있습니다.', c.pid); }
  else { Rel.add(c.pid, -3, '국가대표 차출 거절'); }
};
$.Engine.on((today: string) => { try { AG.daily(today); } catch (e: any) { console.warn('[ag]', e); } });
}
