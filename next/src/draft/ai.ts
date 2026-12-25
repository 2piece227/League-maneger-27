// 타입 검사 켬 (6단계 정리: 밴픽 상태 DraftState는 draft/types.ts, 나머지 인자는 아직 any)
// 밴픽 AI 1차 옮김 (js/draft.js에서 그대로). 화면 코드(setup · board · tacticsView …)는 옮기지 않는다
//   전역 대신 link(env)로 받은 값을 쓴다. 같은 시드에서 옛 밴픽과 같은 결과 (tools/golden/check-draft.js)
//   6단계 정리: 옛 meta2 · away가 바꿔 끼우던 share · metaNow · metaMap · lineup을 여기 한 곳에. 남은 2차: Math.exp/log/log1p/pow → DMath (정답지가 바뀌므로 별도 기록)
import type { Team, Player } from '../types/game';
import { rulesAt } from '../rules';
import * as Res from '../rules/residency';
import { part } from '../engine/types';
import type { Dict } from '../engine/types';
import type { DraftState } from './types';
import type { Env } from '../core/env';
let $ = {} as Env;   // 전역 묶음: 쓰는 순간에 읽는다 (브라우저는 전역을 늦게 찾는 Proxy, 서버는 그냥 객체)
export const ENV = ['App', 'Champions', 'Stats', 'Mastery', 'Coach', 'Clock', 'Fmt', 'G', 'Patch', 'Meta2', 'Register', 'Sim', 'Style', 'Roster', 'Away'] as const;
export function link(env: Env) { $ = env; }


// 밴픽 규칙 · AI: Draft 객체에 덮어쓴다 (M · 캐시 · 화면 상태는 건드리지 않는다)
export const draftAI: any = part({
  ORDER: [['B', 'ban'], ['R', 'ban'], ['B', 'ban'], ['R', 'ban'], ['B', 'ban'], ['R', 'ban'],
    ['B', 'pick'], ['R', 'pick'], ['R', 'pick'], ['B', 'pick'], ['B', 'pick'], ['R', 'pick'],
    ['R', 'ban'], ['B', 'ban'], ['R', 'ban'], ['B', 'ban'],
    ['R', 'pick'], ['B', 'pick'], ['B', 'pick'], ['R', 'pick']],
  PHASE: (i: number) => i < 6 ? '밴 1단계' : i < 12 ? '픽 1단계' : i < 16 ? '밴 2단계' : '픽 2단계',

  team(id: string) { return $.App.db.teams.find((t) => t.id === id); },
  side(S: DraftState, k: string) { return this.team(S.teams[k]); },
  // ---------- 코치 ----------
  // 밴픽 역량: 스태프 중 밴픽 능력치가 가장 높은 코치가 밴픽을 맡는다 (헤드 코치는 ×1.15 — js/coaches.js). 세트 상황(특성)은 coachR
  coachR(S: DraftState, k: string) { return $.Coach.draftR(S, k); },

  // ---------- 평가 ----------
  lineup(t: Team, raw?: boolean) {
    // 우리 팀: 휴가 · 일정 중인 선수는 빼고 (스크림 · 훈련용). 공식전 날에는 휴가를 끝낸다 — 옛 js/away.js가 감싸던 것 (6단계 정리)
    if (t && t.id === $.App.state.teamId && !(typeof $.Register !== 'undefined' && !raw && $.Register.forTeam(t))) {
      $.Away.st(); const today = $.Clock.today();
      if (t.players.some((p: Player) => $.Away.on(p.id, today))) {
        const pick = (L: any, r: any) => L.filter((p: any) => p.role === r && !$.Away.on(p.id, today)).sort((a: any, b: any) => (a.sub - b.sub) || (b.ovr || 0) - (a.ovr || 0))[0];
        return $.G.ROLES.map((r) => pick(t.players, r) || pick(t.cl || [], r) || null);   // 대신 뛸 1군 후보가 없으면 2군에서
      }
    }
    // 국제대회 기간: 등록한 선수만 (우리 팀 · AI 팀 모두 — js/register.js). raw면 등록 명단을 보지 않는다 (등록할 명단을 고를 때)
    const reg = !raw && t && typeof $.Register !== 'undefined' && $.Register.forTeam(t);
    if (reg) return $.Register.lineupOf(t, reg);
    const line = $.G.ROLES.map((r) => { const ps = t.players.filter((p) => p.role === r).sort((a: any, b: any) => (a.sub - b.sub) || (b.ovr || 0) - (a.ovr || 0)); return ps[0] || this.standIn(t, r); });
    // 비거주 선수 규정: AI 팀(무직일 때 옛 팀 포함)은 넘는 만큼 거주 선수로 바꿔 나온다. 우리 팀은 감독이 직접 고른다 (matchDay에서 막는다)
    if (!t || (t.id === $.App.state.teamId && !$.App.state.unemployed) || !Res.over($.App.state, line, t.league)) return line;
    const fa = ($.App.db.free && $.App.db.free.players) || [];
    const res = (l: any, r: any) => (l || []).filter((p: any) => p.role === r && (p.ovr || 0) > 0 && !line.includes(p) && !Res.isImport(p, t.league));
    return Res.fit(line, t.league, $.G.ROLES, (r) => { const own = [...res(t.players, r), ...res(t.cl, r), ...res(t.academy, r)]; return own.length ? own : res(fa, r); });
  },
  // 상대 팀(AI) 1군에 빈 포지션이 있으면 경기 때만 대신 뛸 선수: 2군 · 아카데미 → 그 포지션 FA (스토브리그 트라이아웃처럼).
  // 계약은 하지 않는다 (빈자리는 Market.shop이 콜업 · 영입으로 채운다). 우리 팀은 대신 채우지 않는다 (출전 불가 안내)
  standIn(t: Team, r: string) {
    if (!t || t.id === $.App.state.teamId) return null;
    const ok = (p: Player) => p && p.role === r && (p.ovr || 0) > 0, by = (a: Player, b: Player) => (b.ovr || 0) - (a.ovr || 0);
    return [...(t.cl || []), ...(t.academy || [])].filter(ok).sort(by)[0] || (($.App.db.free && $.App.db.free.players) || []).filter(ok).sort(by)[0] || null;
  },
  // 실제 강도 순위 (경기 엔진의 메타 보정 · 추천 값): 메타 변화(Meta2.target) · 패치까지 반영 — 옛 js/meta2.js가 바꿔 끼우던 것을 여기 한 곳에 (6단계 정리)
  metaMap() {
    const key = $.Clock.today() + ':' + $.Patch.st().list.length; if (this._meta && this._metaK === key) return this._meta;
    const ranked = $.Champions.list.map((ch: any) => [ch.id, $.Meta2.target(ch.id)]).filter(([, g]: any) => g > 0).sort((a: any, b: any) => b[1] - a[1]);
    this._meta = {}; ranked.forEach(([c]: any, i: number) => { this._meta[c] = Math.pow(1 - i / ranked.length, 1.6); }); this._metaK = key; return this._meta;
  },
  meta(c: string) { return this.metaMap()[c] || 0; },
  // 메타 등급: 지금 패치 메타(metaNow) 순위 상위 5% S · 15% A · 35% B (메타 탭과 같은 기준)
  tierMap() {
    const day = $.Clock.today(); if (this._tier && this._tier.day === day) return this._tier.m;
    const r = $.Champions.list.map((ch: any) => [ch.id, this.M ? this.metaNow(ch.id) : this.meta(ch.id)]).filter((x: any) => x[1] > 0).sort((a: any, b: any) => b[1] - a[1]), m = {};
    r.forEach(([c]: any, i: number) => { (m as Dict)[c] = i < r.length * .05 ? 'S' : i < r.length * .15 ? 'A' : i < r.length * .35 ? 'B' : 'C'; });
    this._tier = { day, m }; return m;
  },
  tier(c: string) { return this.tierMap()[c] || 'C'; },
  mast(p: any, c: string) { const e = p && $.Mastery.pool(p.id).find((x: any) => x.c === c); return e ? { m: e.m, sig: e.sig } : { m: 0, sig: false }; },
  fits(c: string, r: string) { const ch = $.Champions.byId[c]; return !ch || !(ch.positions || []).length || ch.positions.includes(r); },
  taken(S: DraftState) { return new Set([...S.bans.B, ...S.bans.R, ...S.picks.B.map((x) => x.c), ...S.picks.R.map((x) => x.c), ...(S.fearless || [])].filter(Boolean)); },
  openRoles(S: DraftState, k: string) { return $.G.ROLES.filter((r) => !S.picks[k]!.some((x) => x.role === r)); },
  // 이 챔피언이 이 팀 이 포지션에 주는 값 (숙련 45% · 메타 25% · 조합 보완 20% · 시그니처 10%)
  value(S: DraftState, k: any, c: any, r: any) {
    const t = this.side(S, k), p = this.lineup(t)[$.G.ROLES.indexOf(r)], ms = this.mast(p, c), st = $.Style.of(c);
    const comp = $.Style.comp(S.picks[k]!.map((x) => x.c)), why = [];
    let need = 0;
    if (comp.n >= 1 && !comp.front && st.front) { need += .5; why.push('앞라인 필요'); }
    if (comp.n >= 2 && comp.ap < .25 && st.ap >= .5) { need += .35; why.push('AP 딜 보완'); }
    if (comp.n >= 2 && comp.ap > .7 && st.ap <= .5) { need += .35; why.push('AD 딜 보완'); }
    if (comp.n >= 1 && comp.engage < .5 && st.engage >= .6) { need += .3; why.push('이니시 보완'); }
    // 실데이터: 상대가 이미 고른 같은 포지션 챔피언과의 매치업, 우리 팀 챔피언과의 시너지
    let mu = 0, sy = 0;
    if (typeof $.Stats !== 'undefined') {
      const opp = S.picks[k === 'B' ? 'R' : 'B'].find((x) => x.role === r);
      if (opp) { const m = $.Stats.matchup(r, c, opp.c); mu = m.wr - .5; if (m.g >= 3 && Math.abs(mu) >= .04) why.push(`${$.Champions.byId[opp.c].name} 상대 ${Math.round(m.wr * 100)}% (${m.g}판)`); }
      S.picks[k]!.forEach((x) => { const q = $.Stats.synergy(r, c, x.role, x.c); if (q) { sy += q.wr - .5; if (q.g >= 4 && q.wr >= .55) why.push(`${$.Sim.josa($.Champions.byId[x.c].name, '과', '와')} 시너지 ${Math.round(q.wr * 100)}%`); } });
    }
    const v = .4 * ms.m / 20 + .22 * this.meta(c) + .18 * Math.min(1, need) + (ms.sig ? .1 : 0) + mu * .6 + sy * .4;
    if (ms.sig) why.unshift(`${p.name} 시그니처`); else if (ms.m >= 12) why.unshift(`${p.name} 숙련 ${ms.m}`);
    if (this.meta(c) >= .8) why.push('S티어 메타');
    return { v, why, p, m: ms.m, sig: ms.sig };
  },

  // ---------- 프로 밴픽 학습 모델 (data/draft-model.json, tools/draft-learn.py) ----------
  // 2023~2026 4대 리그·국제대회 밴픽을 "그 순간의 판단 기준"으로 학습한 페이즈별 가중치. 챔피언 이름은 학습에 쓰지 않아 메타가 바뀌어도 같은 논리로 고른다.
  PHASE_OF: (i: number) => i < 6 ? 'ban1' : i === 6 ? 'first' : i < 12 ? 'pick1' : i < 16 ? 'ban2' : i < 19 ? 'pick2' : 'last',
  // 포지션 비율 (밴픽 데이터) + 메타 변화로 숨은 카드 포지션 열기: 공식전에 등장했거나 우리가 알면 (옛 js/meta2.js가 감싸던 것)
  share(c: string) {
    const r = (this.M && this.M.roles[$.Stats.name(c)]) || (() => { const ps = ($.Champions.byId[c] || {}).positions || []; return Object.fromEntries(ps.map((p: string) => [p, 1 / ps.length])); })();
    if (!$.App.state || !$.App.state.meta2) return r;
    const add = $.Meta2.live().filter((x: any) => x.c === c && x.stage !== 'nerfed' && (x.stage !== 'hidden' || $.Meta2.knows($.Meta2.my(), x)));
    if (!add.length) return r; const o = { ...r }; add.forEach((x: any) => { o[x.role] = Math.max(o[x.role] || 0, .4); }); return o;
  },
  fitsR(c: string, r: string) { return (this.share(c)[r] || 0) >= .15; },
  // 선수 숙련: 최근 40게임 중 그 챔피언을 쓴 횟수 근사 (학습 때 팀 기록과 같은 단위)
  comf(t: Team, c: string, roles: string[]) {
    const line = this.lineup(t); let v = 0, who = null;
    roles.forEach((r: string) => {
      if (!this.fitsR(c, r)) return;
      const p = line[$.G.ROLES.indexOf(r)]; if (!p) return;
      const pool = $.Mastery.pool(p.id), e = pool.find((x: any) => x.c === c); if (!e) return;
      const tot = pool.reduce((a: number, x: any) => a + (x.g26 || 0), 0), n = (e.g26 || 0) * 40 / Math.max(40, tot) + Math.min(.6, (e.g || 0) / 60);
      const q = Math.log1p(n); if (q > v) { v = q; who = p; }
    });
    return { v, who };
  },
  feats(S: DraftState, k: string, c: string) {
    const o = k === 'B' ? 'R' : 'B', openK = this.openRoles(S, k), openO = this.openRoles(S, o), nm = $.Stats.name(c), M = this.M;
    const sh = this.share(c), flex = Object.values(sh).filter((v: any) => v >= .1).length / 3;
    const fit = openK.some((r: string) => this.fitsR(c, r)) ? 1 : 0, fitO = openO.some((r: string) => this.fitsR(c, r)) ? 1 : 0;
    const ck = this.comf(this.side(S, k), c, openK), co = this.comf(this.side(S, o), c, openO);
    let syn = 0, synW = null; S.picks[k]!.forEach((x) => { const v = M.pairs[[nm, $.Stats.name(x.c)].sort().join('|')] || 0; if (v > syn) { syn = v; synW = x.c; } });
    let counter = 0, cW = null; S.picks[o].forEach((x) => { if (openK.includes(x.role) && this.fitsR(c, x.role)) { const m = $.Stats.matchup(x.role, c, x.c), v = m.wr - .5; if (v > counter) { counter = v; cW = { c: x.c, m }; } } });
    let threat = 0, tW = null; S.picks[k]!.forEach((x) => { if (this.fitsR(c, x.role)) { const m = $.Stats.matchup(x.role, c, x.c), v = m.wr - .5; if (v > threat) { threat = v; tW = { c: x.c, m }; } } });
    return { x: [typeof $.Meta2 !== 'undefined' && $.App.state.meta2 ? $.Meta2.seenFor(S, k, c) : $.Coach.has(this.side(S, k), 'insight') ? this.metaNow(c) : this.metaNow(c) * .6 + this.blend(nm) * .4, ck.v,   /* 통찰력이 없으면 패치 메타를 늦게 따라간다 */ co.v, flex, fit, fitO, syn, counter, threat, $.Stats.wr(c) - .5], ck, co, synW, cW, tW };
  },
  // 게임 안 메타: 시즌 전체 픽밴 비율을 기준으로, 2주마다 바뀌는 "패치"가 챔피언마다 위아래로 흔든다 (같은 메타가 시즌 내내 고정되지 않게)
  // 시즌 메타 = 2026 프로 밴픽률 70% + 상위권 솔랭 밴픽률 30% (솔랭 자료 data/soloq-meta.json 이 없으면 프로만)
  //   레거시: 그달의 실제 메타 (meta_by, tools/past-meta.py) — 리메이크 · 큰 패치가 나온 때에 맞춰 바뀐다
  blend(nm: string) {
    if (this.M && this.M.meta_by) return (this.M.meta_by[$.Clock.today().slice(5, 7)] || this.M.meta)[nm] || 0;
    const pro = this.M ? (this.M.meta_season || this.M.meta)[nm] || 0 : 0, sq = $.Stats.soloq && $.Stats.soloq.champs;
    return sq ? pro * .7 + ((sq[nm] || {}).presence || 0) * .3 : pro;
  },
  // 메타 등급 · 화면: 우리 팀이 인식하는 메타 (옛 js/meta2.js가 바꿔 끼우던 것 — 예전의 14일 달력 무작위 흔들림은 쓰지 않는다)
  metaNow(c: string) { return $.Meta2.seen($.Roster.team(), c); },
  // 화면(카드 · 정보 · 목록 등급): 퍼지고 있는 숨은 카드까지 넣은 값 — 코치 노트의 픽밴(Meta2.seenFor)과 같은 기준 (제보: 노트는 66%인데 등급표에는 없음)
  metaShow(c: string) {
    if (!this.M) return this.meta(c); const t = $.Roster.team(); let v = this.metaNow(c);
    if ($.App.state.meta2) $.Meta2.live().forEach((x: { c: string }) => { if (x.c === c) v = Math.max(v, $.Meta2.seenKey(t, x)); });
    return v;
  },
  tierShow(c: string) {
    const t = this.tier(c); if (!this.M || !(this.metaShow(c) > this.metaNow(c))) return t;
    const v = this.metaShow(c), n = $.Champions.list.length, i = $.Champions.list.filter((ch: { id: string }) => ch.id !== c && this.metaNow(ch.id) > v).length;
    return i < n * .05 ? 'S' : i < n * .15 ? 'A' : i < n * .35 ? 'B' : t;
  },
  // 픽 순서별 포지션 비율 (프로 피어리스 시기): 탑·서폿을 늦게 고르는 경향 등
  slotRole(S: DraftState, c: string, k: string) { const sr = this.M.slot_role && this.M.slot_role[S.step]; if (!sr) return 0; const open = this.openRoles(S, k).filter((r: string) => this.fitsR(c, r)); return open.length ? Math.log(Math.max(...open.map((r: string) => sr[r] || .02)) * 5) : 0; },
  bestRole(S: DraftState, k: string, c: string) {
    const open = this.openRoles(S, k), sh = this.share(c), line = this.lineup(this.side(S, k));
    return open.filter((r: string) => this.fitsR(c, r)).sort((a: string, b: string) => ((sh[b] || 0) + this.mast(line[$.G.ROLES.indexOf(b)], c).m / 20) - ((sh[a] || 0) + this.mast(line[$.G.ROLES.indexOf(a)], c).m / 20))[0] || open[0];
  },
  // 추천 이유: 점수에 가장 크게 기여한 기준 두 개
  reasons(x: any, W: number[], kind: string) {
    const f = x.f, nm = (c: string) => $.Champions.byId[c] ? $.Champions.byId[c].name : c, ban = kind === 'ban';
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
    const why = W.map((w: number, j: number) => ({ j, v: w * f.x[j] })).filter((e) => e.v > .05 && text[e.j]).sort((a, b) => b.v - a.v).map((e) => text[e.j]!()).filter(Boolean);
    return why.slice(0, 2).length ? why.slice(0, 2) : [ban ? '상대 조합 견제' : '무난한 선택'];
  },
  // 코치 추천 (n개). 페이즈별 학습 가중치로 점수를 매긴다. 역량이 낮을수록 잡음이 크고, 상대 분석(상대 숙련·카운터·우리 카운터 견제) 비중이 줄어든다
  suggest(S: DraftState, k: string, n: number = 3) {
    if (!this.M) return this.suggestOld(S, k, n);
    const i = S.step, kind = this.ORDER[i][1], mode = rulesAt($.Clock.today()).fearless ? 'fearless' : 'classic', w = ((this.M.by_mode || {})[mode] || this.M.phases)[this.PHASE_OF(i)] || this.M.phases[this.PHASE_OF(i)],   // 피어리스면 피어리스 시기 가중치, 아니면(레거시 2024년까지) 그 전 시기 가중치
      taken = this.taken(S), r20 = this.coachR(S, k) / 20, joker = $.Coach.has(this.side(S, k), 'joker');
    const insight = .5 + .5 * r20, W = w.map((v: number, j: number) => [2, 7, 8].includes(j) ? v * insight : v);
    const out: any = [], L0 = this.lineup, lc = new Map();
    // 이 추천 안에서는 라인업이 바뀌지 않는다: 팀마다 한 번만 짠다 (챔피언마다 두 번씩 다시 짜던 것 — 같은 결과)
    this.lineup = function (t: Team, raw?: boolean) { if (raw !== undefined) return L0.call(this, t, raw); if (!lc.has(t)) lc.set(t, L0.call(this, t)); return lc.get(t); };
    try { $.Champions.list.forEach((ch: any) => {
      const c = ch.id; if (taken.has(c)) return;
      const f = this.feats(S, k, c); if (kind === 'pick' && !f.x[4]) return;
      out.push({ c, f, s: W.reduce((a: number, v: number, j: number) => a + v * f.x[j], 0) + (kind === 'pick' ? this.slotRole(S, c, k) : 0) + (kind === 'ban' ? this.planBan(S, k, c) : 0) + ($.G.rand(`${S.id}:${i}:${k}:${c}`, 'cn') - .5) * Math.max(0, 1 - r20) * 1.6 + (joker && kind === 'pick' && f.x[0] < .08 ? f.x[1] * .5 : 0) });   // 조커픽: 메타 밖이어도 선수가 잘하는 챔피언
    }); } finally { this.lineup = L0; }
    out.sort((a: any, b: any) => b.s - a.s);
    return out.slice(0, n).map((x: any) => ({ c: x.c, s: x.s, role: kind === 'pick' ? this.bestRole(S, k, x.c) : undefined, why: this.reasons(x, W, kind) }));
  },
  // (모델 파일이 없을 때 쓰는 예전 규칙)
  suggestOld(S: DraftState, k: any, n: any = 3) {
    const step = this.ORDER[S.step], taken = this.taken(S), r20 = this.coachR(S, k) / 20;
    const noise = (c: any) => ($.G.rand(`${S.id}:${S.step}:${k}:${c}`, 'cn') - .5) * (1 - r20) * .5;
    const opp = k === 'B' ? 'R' : 'B', out: any = [];
    $.Champions.list.forEach((ch: any) => {
      const c = ch.id; if (taken.has(c)) return;
      if (step[1] === 'pick') {
        this.openRoles(S, k).filter((r: any) => this.fits(c, r)).forEach((r: any) => { const x = this.value(S, k, c, r); out.push({ c, role: r, s: x.v + noise(c), why: x.why }); });
      } else {
        let best: any = null;
        this.openRoles(S, opp).filter((r: any) => this.fits(c, r)).forEach((r: any) => { const x = this.value(S, opp, c, r); if (!best || x.v > best.v) best = { ...x, r }; });
        if (!best) return;
        const why = best.sig ? [`상대 ${best.p.name} 시그니처`] : best.m >= 12 ? [`상대 ${best.p.name} 숙련 ${best.m}`] : [];
        if (this.meta(c) >= .8) why.push('S티어 메타');
        out.push({ c, s: best.v * (.6 + .4 * r20) + this.meta(c) * .15 + noise(c), why: why.length ? why : ['상대 조합 견제'] });
      }
    });
    out.sort((a: any, b: any) => b.s - a.s);
    const seen = new Set(); return out.filter((x: any) => !seen.has(x.c) && seen.add(x.c)).slice(0, n);
  },


  // 드래프트 상태 만들기 (us: 우리 진영, 없으면 AI 대 AI)
  make({ series, teams, us = null, mode = 'delegate', official = false }: any) {
    const rules = rulesAt($.Clock.today());   // 그해 규칙: 피어리스 · 오브젝트
    return {
      id: `${series.key}:${series.games.length + 1}:${Date.now().toString(36)}`, series, game: series.games.length + 1, mode, mode0: mode, us,   // mode0: 세트를 시작할 때 고른 방식 (중간에 코치에게 맡겨도 다음 세트는 원래대로)
      teams, bans: { B: [], R: [] }, picks: { B: [], R: [] }, step: 0, done: false, phase: 'draft',
      fearless: rules.fearless ? series.games.flatMap((g: DraftState) => [...g.picks.B, ...g.picks.R].map((x) => x.c)) : [], official,
      ...(rules.objectives && { objectives: rules.objectives }),
    };
  },
  // 우리가 공식전에 쓴 팀 전술 (감독 프로필의 즐겨 쓰는 전술)
  // 양 팀 코치가 끝까지 고르고 전술까지 확정 (AI 경기 · 자동 진행)
  auto(S: DraftState) { while (!S.done) this.aiAct(S); S.phase = 'ready'; S.series.games.push({ game: S.game, teams: S.teams, bans: S.bans, picks: S.picks, tactics: S.tactics }); return S; },
  act(S: DraftState, c: string, role?: string | null) {
    const [k, kind] = this.ORDER[S.step];
    if (kind === 'ban') S.bans[k]!.push(c);
    else {
      const r = role && this.openRoles(S, k).includes(role) ? role : this.openRoles(S, k).find((x: string) => this.fits(c, x)) || this.openRoles(S, k)[0];
      const p = this.lineup(this.side(S, k))[$.G.ROLES.indexOf(r)];
      S.picks[k]!.push({ c, role: r, pid: p ? p.id : null });
      this.assign(S, k);
    }
    S.step++; this.sel = null; this.selRole = null; this.left = this.TIME;
    if (S.step >= this.ORDER.length) { S.done = true; S.phase = 'tactics'; this.initTactics(S); }
  },
  // 픽은 포지션 없이 고른다. 고를 때마다 지금까지 고른 챔피언을 가장 그럴듯한 포지션에 다시 배치한다
  //   (챔피언 포지션 비율 × 3 + 그 자리 선수 숙련 / 20 의 합이 가장 큰 배치). 상대 AI도 같은 식으로 우리 포지션을 짐작한다.
  //   최종 배치는 밴픽이 끝난 뒤 전술 화면에서 감독이 바꿀 수 있다 (픽창 스왑)
  assign(S: DraftState, k: string) {
    const P = S.picks[k]; if (!P!.length) return;
    const line = this.lineup(this.side(S, k)), R = $.G.ROLES;
    const sc = P!.map((x) => { const sh = this.M ? this.share(x.c) : Object.fromEntries((($.Champions.byId[x.c] || {}).positions || []).map((r: any) => [r, 1])); return R.map((r, j) => (sh[r] || 0) * 3 + this.mast(line[j], x.c).m / 20); });
    let best: any = null, bs = -1;
    const go = (i: number, used: number, acc: number[], v: number) => { if (i === P!.length) { if (v > bs) { bs = v; best = acc.slice(); } return; } for (let j = 0; j < 5; j++) if (!(used & 1 << j)) { acc.push(j); go(i + 1, used | 1 << j, acc, v + sc[i]![j]!); acc.pop(); } };
    go(0, 0, [], 0);
    P!.forEach((x: any, i) => { const p: any = line[best[i]]; x.role = R[best[i]]; x.pid = p ? p.id : null; });
  },
  // 이 챔피언이 갈 수 있는 (아직 비어 있는) 포지션 후보 — 코치 노트의 포지션 추측에 쓴다
  roleGuess(S: DraftState, k: any, c: any) {
    const taken = S.picks[k]!.filter((x: any) => x.c !== c).map((x: any) => x.role), sh = this.share(c);
    return Object.entries(sh).filter(([r, v]: any) => v >= .15 && !taken.includes(r)).sort((a: any, b: any) => b[1] - a[1]).map(([r]: any) => r);
  },
  // AI(상대 코치, 위임 시 우리 코치): 1순위 추천을 고른다. 밴은 가끔 2순위
  aiAct(S: DraftState) {
    const [k] = this.ORDER[S.step], list = this.suggest(S, k, this.M ? 12 : 3);
    let pick = list[0];
    if (this.M && list.length) {
      // 학습한 점수 = 프로가 고를 확률(로그). 그 확률대로 하나를 뽑아 실제처럼 매번 조금씩 다른 밴픽이 나온다. 코치 역량이 높을수록 1순위에 가깝게
      const T = 1.15 - this.coachR(S, k) / 20 * .25,   // 1.0 = 프로 선택 분포 그대로 (역량 13 코치 ≈ 1.0)
        mx = list[0].s, ws = list.map((x: any) => Math.exp((x.s - mx) / T)), tot = ws.reduce((a: number, b: number) => a + b, 0);
      let r = $.G.rand(S.id + ':' + S.step, 'ai') * tot; for (let j = 0; j < list.length; j++) { r -= ws[j]; if (r <= 0) { pick = list[j]; break; } }
    } else if ($.G.rand(S.id + S.step, 'ai') < .2 && list[1]) pick = list[1];
    pick ||= { c: $.Champions.list.find((ch: any) => !this.taken(S).has(ch.id)).id };
    this.act(S, pick.c, pick.role || (this.ORDER[S.step][1] === 'pick' && this.M ? this.bestRole(S, k, pick.c) : undefined));
  },

  // ---------- 전술 ----------
  TEAM_TAC: {
    late: { n: '후반 도모', d: '라인을 지키며 성장, 3코어 이후 한타로 승부', f: (c: any) => c.late * 1.2 - c.early * .35 + .15 },
    early: { n: '초반 러시', d: '15분 안에 격차를 벌린다. 다이브·인베이드 적극', f: (c: any) => c.early * 1.25 },
    fight: { n: '교전 중시', d: '오브젝트마다 한타를 연다', f: (c: any) => (c.fight * .6 + c.engage * .5) * 1.15 },
    snow: { n: '스노우볼 중시', d: '작은 이득을 시야·오브젝트로 굴린다', f: (c: any) => (c.early * .55 + c.pick * .55) * 1.1 },
    bal: { n: '균형', d: '상황에 맞춰 유연하게', f: () => .5 },
  },
  ROLE_TAC: {
    TOP: [['press', '라인전 압박', (s: any) => s.early * .8 + s.ranged * .25 + s.poke * .2], ['hold', '버티기', (s: any) => s.late * .5 + s.front * .35 + s.peel * .15], ['skirm', '소규모 교전 참여', (s: any) => s.fight * .45 + s.engage * .4 + s.early * .2], ['split', '스플릿', (s: any) => s.split]],
    JGL: [['gank', '초반 갱킹', (s: any) => s.early * .6 + s.pick * .5], ['invade', '카정', (s: any) => s.early * .7 + s.split * .3], ['farm', '성장 우선', (s: any) => s.late * .9], ['obj', '오브젝트 중심', (s: any) => s.fight * .6 + s.engage * .4]],
    MID: [['press', '라인전 압박', (s: any) => s.poke * .5 + s.early * .5 + s.ranged * .1], ['roam', '로밍', (s: any) => s.pick * .85 + s.early * .2], ['farm', '성장 우선', (s: any) => s.late * .95], ['join', '교전 합류', (s: any) => s.fight * .9]],
    BOT: [['press', '라인전 압박', (s: any) => s.early * .85 + s.poke * .3], ['safe', '안정적 성장', (s: any) => s.late * .95], ['join', '교전 합류', (s: any) => s.fight * .8 + s.poke * .25]],
    SUP: [['roam', '로밍', (s: any) => s.pick * .6 + s.engage * .4], ['lane', '바텀 고정', (s: any) => s.early * .45 + s.poke * .35 + s.engage * .25], ['vision', '시야 장악', (s: any) => s.pick * .4 + s.peel * .35 + .15], ['protect', '원딜 보호', (s: any) => s.peel]],
  },
  pct: (v: number) => Math.max(5, Math.min(99, Math.round(v * 100))),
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
  insOf(T: any) { return { ...this.PRESET.bal, focus: 'none', ...(T && T.team && this.PRESET[T.team] || {}), ...(T && T.ins || {}) }; },
  // 코치 의견: 조합과 지시가 어긋나는 곳을 말로 (숫자 없이)
  advice(S: DraftState, k: string) {
    const T = S.tactics[k], I = this.insOf(T), c = $.Style.comp(S.picks[k]!.map((x) => x.c)), top = S.picks[k]!.find((x) => x.role === 'TOP'), ts = top ? $.Style.of(top.c) : null, out = [];
    if (I.aggr === 'aggr' && c.early < .42) out.push(['bad', '초반이 약한 조합인데 적극적으로 싸우면 손해 보는 교전이 많아집니다.']);
    if (I.aggr === 'safe' && c.early > .55) out.push(['bad', '초반이 강한 조합입니다. 신중하게 가면 강점을 못 살립니다.']);
    if (I.aggr === 'safe' && c.late > .55) out.push(['good', '후반을 보는 조합이라 신중한 운영이 잘 맞습니다.']);
    if (I.setup !== 'five' && ts && ts.split < .35) out.push(['bad', `${$.Sim.josa($.Champions.byId[top!.c].name, '은', '는')} 사이드를 혼자 버티기 어려운 챔피언입니다.`]);
    if (I.setup !== 'five' && ts && ts.split > .6) out.push(['good', `${$.Champions.byId[top!.c].name}의 스플릿이 위협적입니다.`]);
    if (I.setup === 'five' && c.fight > .58) out.push(['good', '한타 조합이라 뭉쳐 다니는 게 좋습니다.']);
    if (I.target === 'carry' && c.engage < .4 && c.pick < .45) out.push(['bad', '들어갈 수단이 부족해 상대 딜러까지 닿기 어렵습니다.']);
    if (I.target === 'peel' && c.peel < .35) out.push(['bad', '지켜 줄 챔피언이 부족합니다.']);
    if (I.target === 'front' && c.poke > .55) out.push(['good', '포킹으로 앞라인부터 깎아 들어가는 그림이 좋습니다.']);
    if (I.vision === 'deep' && c.pick > .55) out.push(['good', '끊어 먹는 조합이라 깊은 시야가 잘 맞습니다.']);
    if (!out.length) out.push(['mid', '무난한 운영입니다. 크게 어긋나는 곳은 없습니다.']);
    return out.slice(0, 3);
  },
  teamFits(S: DraftState, k: string) { const c = $.Style.comp(S.picks[k]!.map((x) => x.c)); return Object.fromEntries(Object.entries(this.TEAM_TAC).map(([id, x]: any) => [id, this.pct(x.f(c))])); },
  roleFits(S: DraftState, k: string, r: string) { const x = S.picks[k]!.find((y) => y.role === r); const s = x ? $.Style.of(x.c) : null; return Object.fromEntries(this.ROLE_TAC[r].map(([id, , f]: any) => [id, s ? this.pct(f(s)) : 50])); },
  // 라커룸에서 정한 밴 방향: 그 포지션 상대 선수가 다룰 줄 아는 챔피언에 가산 (상대 팀은 우리 에이스 쪽을 노린다)
  plan(S: DraftState, k: string) { const sr = S.series; return S.us ? (k === S.us ? sr.plan : sr.oppPlan) : null; },
  planBan(S: DraftState, k: string, c: string) {
    const pl = this.plan(S, k); if (!pl || !pl.banRole) return 0;
    const r = pl.banRole, sh = this.share(c)[r] || 0; if (sh < .25) return 0;
    const o = this.lineup(this.side(S, k === 'B' ? 'R' : 'B'))[$.G.ROLES.indexOf(r)], known = o && $.Mastery.pool(o.id).some((e: any) => e.c === c);
    return .6 + (known ? .9 : 0);
  },
  // 코치가 고르는 전술: 적합도 1위 (역량이 낮으면 가끔 2위). 라커룸에서 정한 공략 라인이 있으면 정글은 갱킹, 그 라인은 압박
  coachTac(S: DraftState, k: string) {
    const t = this.coachTac0(S, k), pl = this.plan(S, k), c = $.Style.comp(S.picks[k]!.map((x) => x.c)), top = S.picks[k]!.find((x) => x.role === 'TOP'), ts = top ? $.Style.of(top.c) : null;
    const r20 = this.coachR(S, k) / 20, sharp = $.G.rand(S.id + k, 'ins') < .4 + r20 * .6;     // 역량이 낮으면 세부 지시를 덜 맞춘다
    const I = { ...this.PRESET[t.team], focus: 'none' };
    if (sharp) {
      if (ts) I.setup = ts.split > .55 ? (c.fight < .5 ? '131' : '14') : c.fight > .58 ? 'five' : I.setup;
      I.target = c.engage > .55 || c.pick > .55 ? 'carry' : c.peel > .5 ? 'peel' : I.target;
      I.aggr = c.early > .55 ? 'aggr' : c.late > .55 && c.early < .45 ? 'safe' : I.aggr;
      // 공략 라인: 매치업이 가장 유리한 라인
      const mu = ['TOP', 'MID', 'BOT'].map((r) => { const a = S.picks[k]!.find((x) => x.role === r), b = S.picks[k === 'B' ? 'R' : 'B'].find((x) => x.role === r); return [r, a && b ? $.Stats.matchup(r, a.c, b.c).wr : .5]; }).sort((x, y) => y[1] - x[1])[0];
      if (mu![1] > .54) I.focus = ({ TOP: 'top', MID: 'mid', BOT: 'bot' } as Dict)[mu![0]];
    }
    if (pl && pl.focus) { I.focus = pl.focus; const r = ({ top: 'TOP', mid: 'MID', bot: 'BOT' } as Dict)[pl.focus]; t.roles.JGL = 'gank'; if (r && this.ROLE_TAC[r].some((x: any) => x[0] === 'press')) t.roles[r] = 'press'; }
    t.ins = I;
    return t;
  },
  coachTac0(S: DraftState, k: any) {
    const r20 = this.coachR(S, k) / 20, best = (fits: any, key: any) => { const l = Object.entries(fits).sort((a: any, b: any) => b[1] - a[1]); return ($.G.rand(S.id + key + k, 'tac') < (1 - r20) * .6 && l[1] ? l[1] : l[0])![0]; };  // 역량 13이면 약 20% 확률로 2순위
    return { team: best(this.teamFits(S, k), 'team'), roles: Object.fromEntries($.G.ROLES.map((r) => [r, best(this.roleFits(S, k, r), r)])) };
  },
  initTactics(S: DraftState) {
    if (!S.us) { S.tactics = { B: this.coachTac(S, 'B'), R: this.coachTac(S, 'R') }; S.rec = S.tactics.B; return; }
    const opp = S.us === 'B' ? 'R' : 'B';
    S.rec = this.coachTac(S, S.us);
    S.tactics = { [opp]: this.coachTac(S, opp), [S.us]: JSON.parse(JSON.stringify(S.rec)) };   // 코치 안에서 시작해 감독이 고친다
  },
  fitTotal(S: DraftState, k: string) {
    const T = S.tactics[k]; if (!T || !T.team) return null;
    const tf = this.teamFits(S, k)[T.team], rf = $.G.ROLES.map((r) => T.roles[r] ? this.roleFits(S, k, r)[T.roles[r]] : null).filter((v: number) => v != null);
    return Math.round(tf * .5 + (rf.reduce((a: number, v: number) => a + v, 0) / (rf.length || 1)) * .5);
  },
});
