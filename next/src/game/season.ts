// 시즌 · 대회 진행 (3.0.0 7단계): 옛 js/season.js + swiss.js + kespa.js + lpl.js + register.js
//   Season을 감싸는 다른 파일들(awards · board · champledger · lockerui · meta2 · newsgen · pstats · actlog)은 그 파일을 옮길 때 편다
//   Results 보강(옛 season.js 끝)은 results 모듈이 생기면 그쪽으로 · Views(화면 등록)는 10단계에서 화면 모듈로
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { Dict } from '../engine/types';
import { flags } from './flags';
import { recordsRate, recordsChampions } from './records';
let $: any = {};
export const ENV = ['$', '$$', 'App', 'BRACKETS', 'Career', 'Champions', 'Clock', 'Coach', 'Cond', 'CupDraft', 'Draft', 'Engine', 'Fantasy', 'Fmt', 'G', 'Ident', 'Inbox', 'Market', 'Mastery', 'Meta2', 'Player', 'Portal', 'Recap', 'Results', 'Rivalry', 'Roster', 'Schedule', 'Sim', 'Store', 'Talk', 'UI', 'Views'] as const;
export function link(env: any) { $ = env; flags.season = true; }
// 시리즈 기록 뒤 처리 (옛 lockerui · newsgen · meta2 · actlog) — 각 모듈이 넣는다 (flatSeries일 때)
export const seriesAfter: { locker: any; news: any; meta: any; act: any } = { locker: null, news: null, meta: null, act: null };

// ---------- js/season.js ----------
export const Season: Dict = {
  st() { return ($.App.state.season ||= {}); },
  gameResult(g: any) {
    return { win: g.side[g.over.win].t.id, side: g.over.win, t: g.t, kills: { B: g.side.B.kills, R: g.side.R.kills }, mvp: g.over.mvp.p.id,
      teams: { B: g.side.B.t.id, R: g.side.R.t.id }, stats: g.pl.map((p: any) => [p.p.id, p.c, p.k, p.d, p.a, Math.round(p.cs), p.p.name, Math.round(p.dmg || 0)]) };   // 이름: 나중에 팀을 떠나도 경기 리포트에 남게
  },
  // 표기: 스크림은 승패와 상관없이 정한 판수를 다 치르므로 'Bo3 · 2세트'가 아니라 '스크림 3판 · 2판째'
  tag(series: any, game: any) { return series.fixed ? `스크림 ${series.fixed}판 · ${game}판째` : `Bo${series.bo} · ${game}세트`; },
  seriesScore(series: any) { const sc: Dict = {}; series.games.forEach((x: any) => { if (x.result) sc[x.result.win] = (sc[x.result.win] || 0) + 1; }); return sc; },
  seriesOver(series: any) { if (series.fixed) return series.games.filter((x: any) => x.result).length >= series.fixed; const need = Math.ceil((series.bo || 1) / 2); return Object.values(this.seriesScore(series)).some((v: any) => v >= need); },
  // 시리즈를 끝까지 자동으로 (이미 치른 세트는 그대로 두고 이어서)
  autoSeries(m: any, series: any) {
    series ||= { key: m.id, bo: m.bo || 1, games: [] };
    series.games = series.games.filter((x: any) => x.result);
    let guard = 0;
    while (!this.seriesOver(series) && guard++ < 7) {
      const last = series.games[series.games.length - 1];
      // 1세트는 t1이 블루, 이후에는 진 팀이 블루
      const blue = !last ? m.t1 : last.result.win === m.t1 ? m.t2 : m.t1, red = blue === m.t1 ? m.t2 : m.t1;
      const us = $.App.state.teamId === blue ? 'B' : $.App.state.teamId === red ? 'R' : null;
      const S = $.Draft.make({ series, teams: { B: blue, R: red }, us, mode: 'delegate', official: true });
      $.Draft.auto(S);
      const g = $.Sim.create(S, S.game); let n = 0; while (!g.over && n++ < 4000) $.Sim.step(g);
      series.games[series.games.length - 1].result = this.gameResult(g);
    }
    return series;
  },
  // 코치에게 맡기기 · 결과만 보기: 계산은 autoSeries와 똑같이, 다만 12ms씩 나눠 화면이 멈추지 않게 (세트당 약 1초씩 멈추던 것). 그동안 '코치가 경기 중' 표시로 다른 조작을 막는다
  async simAsync(S: any) {
    const g = $.Sim.create(S, S.game); let n = 0;
    while (!g.over && n < 4000) { const t = performance.now(); while (!g.over && n++ < 4000 && performance.now() - t < 12) $.Sim.step(g); if (!g.over) await new Promise((r: any) => setTimeout(r, 0)); }
    return g;
  },
  busyOn(msg: any = '코치가 경기를 치르는 중…') { const o = document.createElement('div'); o.className = 'busy-ov'; o.innerHTML = `<div><i class="busy-sp"></i><b>${msg}</b></div>`; document.body.appendChild(o); return () => o.remove(); },
  async autoSeriesAsync(m: any, series: any) {
    series ||= { key: m.id, bo: m.bo || 1, games: [] };
    series.games = series.games.filter((x: any) => x.result);
    let guard = 0;
    while (!this.seriesOver(series) && guard++ < 7) {
      const last = series.games[series.games.length - 1];
      const blue = !last ? m.t1 : last.result.win === m.t1 ? m.t2 : m.t1, red = blue === m.t1 ? m.t2 : m.t1;
      const us = $.App.state.teamId === blue ? 'B' : $.App.state.teamId === red ? 'R' : null;
      const S = $.Draft.make({ series, teams: { B: blue, R: red }, us, mode: 'delegate', official: true });
      $.Draft.auto(S);
      const g = await this.simAsync(S);
      series.games[series.games.length - 1].result = this.gameResult(g);
    }
    return series;
  },
  async delegateAsync(m: any) {
    const off = this.busyOn();
    try {
      const plan = ($.App.state.plans || {})[m.id], d = $.App.state.draft;
      const series = await this.autoSeriesAsync(m, plan ? plan.series : d && d.series && d.series.key === m.id ? d.series : null);
      if (this.st()[m.id]) return series;
      this.recordSeries(m.id, series);
      if ($.App.state.draft && $.App.state.draft.series && $.App.state.draft.series.key === m.id) $.App.state.draft = null;
      return series;
    } finally { off(); }
  },
  // 경량 시뮬 (다른 팀끼리의 경기): 주전 평균 OVR + 코치 + 그날 컨디션으로 세트 승패만 빠르게 정한다
  // 같은 동작(하루 진행 등) 안에서는 팀 전력을 한 번만 계산 — AI 영입 판단이 팀마다 리그 전체 전력을 수천 번 다시 계산하던 것 (2026-12-09)
  _pwc: null,
  power(t: any) {
    if (!this._pwc) { this._pwc = new Map(); queueMicrotask(() => { this._pwc = null; }); }
    const k = t.id + ':' + t.players.length, v = this._pwc.get(k); if (v !== undefined) return v;
    const r = this._power(t); this._pwc.set(k, r); return r;
  },
  _power(t: any) { const l = $.Draft.lineup(t).filter(Boolean), C = typeof $.Cond !== 'undefined'; return (l.reduce((a: any, p: any) => a + (p.ovr || 60) + (C ? $.Cond.ovr(p) : 0), 0) / (l.length || 1)) - (5 - l.length) * 4 + (($.Coach.team(t).draft + $.Coach.team(t).tactic) / 2 - 10) * .25 + (C ? $.Cond.team(t, l) : 0); },
  lightSeries(m: any) {
    const r = $.Sim.rng(($.App.state.seed || '') + ':light:' + m.id), t1 = $.Schedule.team(m.t1), t2 = $.Schedule.team(m.t2);
    const cx = (t: any) => ($.Coach.tacticFor(t, m.id, m.bo) - $.Coach.team(t).tactic) * .25;   // 큰 무대 · 대대대 · 연승연패 특성
    const p1 = this.power(t1) + cx(t1) + (r() - .5) * 5, p2 = this.power(t2) + cx(t2) + (r() - .5) * 5, series: Dict = { key: m.id, bo: m.bo || 1, games: [] };
    let guard = 0;
    while (!this.seriesOver(series) && guard++ < 7) {
      const pre = typeof $.Meta2 !== 'undefined' && $.App.state.meta2 ? $.Meta2.lightDraft(t1, t2, r, series.games) : null;   // 팀 메타 인식으로 밴픽 → 챔피언 실제 강도(패치 · 숨은 카드)가 승부에 조금
      const w1 = r() < 1 / (1 + Math.exp(-(p1 - p2 + (pre ? pre.edge : 0) + (r() - .5) * 4) / 8)), win = w1 ? m.t1 : m.t2, wt = w1 ? t1 : t2;
      const kw = 14 + Math.floor(r() * 12), kl = Math.floor(kw * (.4 + r() * .45)),   /* 정밀 엔진 평균(이긴 팀 약 20 · 진 팀 약 13킬)에 맞춤 — 예전에는 빠른 시뮬 킬이 적어 우리 팀(정밀 엔진) 선수만 통계 상위에 몰렸다 */ mvp = $.Draft.lineup(wt).filter(Boolean)[Math.floor(r() * 5)] || {};
      const res: Dict = { win, side: w1 ? 'B' : 'R', t: 1500 + Math.floor(r() * 900), kills: { B: w1 ? kw : kl, R: w1 ? kl : kw }, mvp: mvp.id || null, teams: { B: m.t1, R: m.t2 }, stats: [] };
      res.stats = this.fakeStats(res, t1, t2, r, series.games, pre); if (res.stats.length) res.mvp = this.fakeMvp(res);
      series.games.push({ game: series.games.length + 1, ...(pre ? { bans: pre.bans } : {}), picks: { B: res.stats.slice(0, 5).map((x: any) => ({ c: x[1], pid: x[0] })), R: res.stats.slice(5).map((x: any) => ({ c: x[1], pid: x[0] })) }, result: res });
    }
    return series;
  },
  // 빠른 시뮬 세트의 선수 기록 [pid, 챔피언, K, D, A, CS, 이름, 피해량] — 킬은 포지션 · OVR 가중으로 나누고, 데스는 상대 킬만큼, 어시스트는 킬마다 팀원 확률로
  //   챔피언은 그 선수의 주력 챔피언에서 (같은 세트 · 같은 매치에서 겹치지 않게)
  FK: { k: { TOP: 1, JGL: .85, MID: 1.1, BOT: 1.7, SUP: .35 }, d: { TOP: .9, JGL: 1.3, MID: 1, BOT: .9, SUP: .8 }, a: { TOP: .42, JGL: .62, MID: .55, BOT: .5, SUP: .78 },   // 정밀 엔진 비중에 맞춤 (킬: 원딜 약 35% · 미드 22% · 탑 20% · 정글 16% · 서폿 8%)
    cs: { TOP: 8.2, JGL: 6.1, MID: 8.7, BOT: 9.5, SUP: 1.3 }, dpm: { TOP: 480, JGL: 400, MID: 580, BOT: 640, SUP: 210 } },   // 정밀 엔진 평균(탑 470 · 정글 420 · 미드 570 · 원딜 670 · 서폿 200)에 맞춤
  fakeStats(res: any, t1: any, t2: any, r: any, prev: any = [], pre: any = null) {
    const L = [$.Draft.lineup(t1), $.Draft.lineup(t2)]; if (L.some((l: any) => l.filter(Boolean).length < 5)) return [];
    const used = new Set(prev.flatMap((x: any) => [...(x.picks.B || []), ...(x.picks.R || [])].map((p: any) => p.c))), F = this.FK, min = res.t / 60;
    const pickW = (ps: any, key: any) => { const w = ps.map((p: any) => F[key][p.role] * Math.pow((p.ovr || 70) / 80, key === 'd' ? -2 : 2)); let x = r() * w.reduce((a: any, b: any) => a + b, 0); for (let i = 0; i < ps.length; i++) { x -= w[i]; if (x <= 0) return i; } return ps.length - 1; };
    const out: any[] = [];
    [['B', L[0]], ['R', L[1]]].forEach(([k, ps]: any) => {
      const o = k === 'B' ? 'R' : 'B', won = res.win === (k === 'B' ? t1.id : t2.id), kk = Array(5).fill(0), dd = Array(5).fill(0), aa = Array(5).fill(0);
      for (let i = 0; i < res.kills[k]; i++) { const j = pickW(ps, 'k'); kk[j]++; ps.forEach((p: any, q: any) => { if (q !== j && r() < F.a[p.role]) aa[q]++; }); }
      for (let i = 0; i < res.kills[o]; i++) dd[pickW(ps, 'd')]++;
      ps.forEach((p: any, j: any) => {
        // 주력 챔피언 중 그 포지션 챔피언 · 지금 메타 가중 (베타 제보: AI끼리 경기에서 엉뚱한 픽 — 솔랭에서 한 다른 포지션 챔피언까지 골랐고, 피어리스로 다 쓰면 챔피언이 비었다)
        const T: Dict = { S: 2.2, A: 1.5, B: 1, C: .7, D: .45 }, mw = (c: any) => T[$.Draft.tier ? $.Draft.tier(c) : 'C'] || .7;
        let mains = typeof $.Mastery !== 'undefined' && $.Mastery.mains ? $.Mastery.mains(p).filter((e: any) => !used.has(e[0]) && $.Draft.fits(e[0], p.role)).map(([c, w]: any) => [c, w * mw(c)]) : [];
        if (!mains.length) mains = $.Champions.list.filter((c: any) => (c.positions || []).includes(p.role) && !used.has(c.id)).map((c: any) => [c.id, mw(c.id)]).sort((a: any, b: any) => b[1] - a[1]).slice(0, 12);   // 주력을 다 쓰면 그 포지션 메타 챔피언
        const c = pre && pre.picks[k][j] && pre.picks[k][j].c ? pre.picks[k][j].c : mains.length ? $.Mastery.wpick(mains, r()) : null; if (c) used.add(c);
        const q = .9 + ((p.ovr || 70) - 70) / 150, wf = won ? 1.05 : .95, n = () => .85 + r() * .3;
        out.push([p.id, c, kk[j], dd[j], aa[j], Math.round(F.cs[p.role] * min * q * wf * n()), 0, Math.round(F.dpm[p.role] * min * q * wf * n() * (1 + (kk[j] - 2) * .02))]);
      });
    });
    return out;
  },
  fakeMvp(res: any) {
    const wk = res.side === 'B' ? res.stats.slice(0, 5) : res.stats.slice(5);
    const tot = wk.reduce((s: any, x: any) => s + (x[7] || 0), 0) || 1;
    const tk = Math.max(1, res.kills[res.side] || wk.reduce((s: any, x: any) => s + x[2], 0)), role = (pid: any) => (($.Player.find(pid) || {}).p || {}).role;
    return wk.map((x: any) => [x[0], role(x[0]) ? this.perfR(role(x[0]), x[2], x[3], x[4], (x[7] || 0) / tot, (x[2] + x[4]) / tk) : this.perf(x[2], x[3], x[4], (x[7] || 0) / tot)]).sort((a: any, b: any) => b[1] - a[1])[0][0];
  },
  // 최종: 무직(해임된 뒤)이면 우리 경기 없음 (옛 board.js, 구단 모듈이 있으면)
  today() { return flags.club && $.App.state.unemployed ? null : Season.todayBase(); },
  // 오늘 아직 치르지 않은 우리 경기
  todayBase() { const my = $.App.state.teamId, d = $.Clock.today(); return $.Schedule.matches.find((m: any) => (m.t1 === my || m.t2 === my) && m.t1 && m.t2 && m.t.slice(0, 10) === d && !this.st()[m.id]) || null; },
  // 경기를 코치에게 맡기고 결과만 (이미 치른 세트는 그대로 두고 남은 세트를 정식 엔진으로)
  delegate(m: any) {
    const plan = ($.App.state.plans || {})[m.id], d = $.App.state.draft;
    const series = this.autoSeries(m, plan ? plan.series : d && d.series && d.series.key === m.id ? d.series : null);
    this.recordSeries(m.id, series);
    if ($.App.state.draft && $.App.state.draft.series && $.App.state.draft.series.key === m.id) $.App.state.draft = null;
    return series;
  },
  // 공식전 시리즈 기록 → 그 뒤: 라커룸 교체 출전 되돌리기(옛 lockerui) → 경기 뒤 기사(옛 newsgen) → 메타 기록(옛 meta2) → 활동 기록(옛 actlog).
  //   네 파일이 모두 새것이면(flatSeries) 여기서 차례대로, 아니면 옛 파일들이 감싼다 (seriesAfter가 비어 기록만)
  recordSeries(id: any, series: any) {
    const A = seriesAfter; if (!A.act) return this.recordBase(id, series);
    const had = this.st()[id];
    this.recordBase(id, series);
    try { A.locker(id); } catch (e: any) { console.warn('[locker]', e); }
    if (had) return;
    try { const m = $.Schedule.all.find((x: any) => x.id === id); if (m) A.news(m); } catch (e: any) { console.warn('[newsgen]', e); }
    if (this.st()[id]) try { A.meta(id, series); } catch (e: any) { console.warn('[meta2]', e); }
    A.act.call(this, id, series, had);
  },
  recordBase(id: any, series: any) {
    const m = $.Schedule.all.find((x: any) => x.id === id); if (!m || this.st()[id]) return;
    const sc = this.seriesScore(series), s1 = sc[m.t1] || 0, s2 = sc[m.t2] || 0;
    this.st()[id] = { e: m.event, t1: m.t1, t2: m.t2, s1, s2, w: s1 > s2 ? 1 : 2, games: series.games.filter((x: any) => x.result).map((x: any) => ({ win: x.result.win, t: x.result.t, k: x.result.kills, mvp: x.result.mvp, teams: x.result.teams, ...(x.result.stats && x.result.stats.length ? { s: x.result.stats } : { picks: { B: (x.picks.B || []).map((p: any) => p.c), R: (x.picks.R || []).map((p: any) => p.c) } }) })) };
    this.rate(series, m);
    if (typeof $.Mastery !== 'undefined' && $.Mastery.base) $.Mastery.fromSeries(series, m);   // 공식전 숙련도
    if (typeof $.Cond !== 'undefined' && !this._stale) $.Cond.after(m, series);
    if (typeof $.Talk !== 'undefined' && !this._stale) $.Talk.after(m, series);
    if (typeof $.Rivalry !== 'undefined') $.Rivalry.after(m, series);
    this.resolve();
    this.inject();
    const my = $.App.state.teamId, t1 = $.Schedule.team(m.t1), t2 = $.Schedule.team(m.t2);
    if ((m.t1 === my || m.t2 === my) && !$.App.state.unemployed) {
      const won = (m.t1 === my) === (s1 > s2), ev = $.Schedule.eventOf(m);
      const rv = typeof $.Rivalry !== 'undefined' && $.Rivalry.ofMatch(m);
      const W = s1 > s2 ? t1 : t2, Lt = s1 > s2 ? t2 : t1, ws = Math.max(s1, s2), ls = Math.min(s1, s2);
      if (typeof $.Recap !== 'undefined') $.Recap.post(m, '결과'); else $.Market.post(`[결과] ${t1.short} ${s1}:${s2} ${t2.short}${rv ? ` · ${rv.name}` : ''}`, `${ev ? ev.label + ' ' : ''}${rv ? `라이벌전 '${rv.name}'에서` : '경기에서'} ${$.Sim.josa(W.name, '이', '가')} ${$.Sim.josa(Lt.name, '을', '를')} ${ws}:${$.Sim.josa(ls, '으로', '로')} ${ls ? '꺾었습니다' : '완파했습니다'}.`, null);
      // 결과 메시지 시각: 오늘 경기면 경기 시작 + 세트당 약 50분, 지난 경기를 오늘 처리하면 아침
      const end = m.t.slice(0, 10) === $.Clock.today() ? Math.min(23 * 60 + 50, +m.t.slice(11, 13) * 60 + +m.t.slice(14, 16) + (s1 + s2) * 50) : 8 * 60, time = `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
      if (typeof $.Inbox !== 'undefined') $.Inbox.push({ time, from: { name: '코칭스태프', role: 'coach' }, subject: `${won ? '승리' : '패배'} — ${t1.short} ${s1}:${s2} ${t2.short}`, link: 'match-history', body: (() => { const us = m.t1 === my ? s1 : s2, them = m.t1 === my ? s2 : s1, o = m.t1 === my ? t2 : t1; return `${ev ? ev.label + ' 경기에서 ' : ''}${won ? `${$.Sim.josa(o.name, '을', '를')} ${us}:${$.Sim.josa(them, '으로', '로')} 이겼습니다.` : `${o.name}에 ${us}:${$.Sim.josa(them, '으로', '로')} 졌습니다.`}\n\n경기 기록에서 세트별 내용을 볼 수 있습니다.`; })() });
    }
  },
  // 경기 평점 (1~10): 정식 엔진 경기는 KDA·승패·POG로, 경량 시뮬은 승패와 약간의 편차로. 선수마다 최근 5경기만 둔다
  // 한 경기 평점. 보통 승리 7점대 · 캐리 8~9 · 패배 4~5 (예전 식은 이긴 팀 대부분이 10점 상한에 걸렸다)
  rating(k: any, d: any, a: any, won: any, mvp: any, role: any, share: any, kp: any) { return 5.5 + (won ? .5 : -.4) + (role ? this.perfR(role, k, d, a, share, kp) : this.perf(k, d, a)) + (mvp ? .7 : 0); },
  // 포지션 기준 활약 (POG · 평점): 포지션 평균(엔진 측정값)과 비교한다. 서폿 · 정글은 어시 · 킬 관여, 원딜 · 미드 · 탑은 킬 · 피해 비중을 더 본다
  //   예전 식은 포지션 구분 없이 킬 · 딜 위주라 POG가 원딜 33% · 서폿 8%로 쏠렸다 (베타 제보)
  PB: { TOP: { k: 3, d: 2.6, a: 4.1, sh: .2 }, JGL: { k: 3, d: 4.3, a: 4.9, sh: .17 }, MID: { k: 4.5, d: 3.1, a: 4, sh: .26 }, BOT: { k: 3.6, d: 2.8, a: 4.8, sh: .26 }, SUP: { k: 1.5, d: 2.9, a: 5.9, sh: .11 } },
  PW: { TOP: { k: .22, a: .1, d: .32, sh: 5, kp: .7 }, JGL: { k: .21, a: .15, d: .26, sh: 3.5, kp: 1.5 }, MID: { k: .21, a: .1, d: .3, sh: 5, kp: .6 }, BOT: { k: .16, a: .07, d: .3, sh: 3.4, kp: .4 }, SUP: { k: .2, a: .16, d: .3, sh: 3, kp: 1.25 } },
  perfR(role: any, k: any, d: any, a: any, share: any, kp: any) {
    const B = this.PB[role] || this.PB.MID, W = this.PW[role] || this.PW.MID;
    return .35 + W.k * (k - B.k) + W.a * (a - B.a) - W.d * (d - B.d) + (share != null ? W.sh * (share - B.sh) : 0) + (kp != null ? W.kp * (kp - .55) : 0);
  },
  // 한 세트 활약 점수: 평점과 POG가 같은 기준을 쓴다 (예전에는 POG가 킬 위주라 데스가 많은 선수가 평점 1위 선수 대신 POG를 받았다 — 베타 제보). dmgShare: 팀 피해량 중 비율(동점 정리용)
  perf(k: any, d: any, a: any, dmgShare: any = 0) { return k * .22 + a * .09 - d * .3 + dmgShare * .5; },
  // 최종: 세트마다 시즌 기록 · 대회별 선수 기록 · 챔피언 통계를 쌓는다 (옛 awards · pstats · champledger, 기록 모듈이 있으면)
  rate(series: any, m: any) { Season.rateBase(series, m); if (flags.records) recordsRate(series, m); },
  rateBase(series: any, m: any) {
    const R = ($.App.state.ratings ||= {}), push = (id: any, v: any) => { if (!id) return; const l = R[id] ||= []; l.push(Math.round(Math.max(3, Math.min(10, v)) * 10) / 10); if (l.length > 5) l.shift(); };
    series.games.forEach((x: any, gi: any) => {
      const res = x.result; if (!res) return;
      if (res.stats && res.stats.length) { const tk: Dict = { B: 0, R: 0 }, td: Dict = { B: 0, R: 0 }; res.stats.forEach((x: any, i: any) => { const k0 = i < 5 ? 'B' : 'R'; tk[k0] += x[2]; td[k0] += x[7] || 0; }); res.stats.forEach(([pid, , k, d, a, , , dm]: any, i: any) => { const t = $.Player.find(pid), won = t && t.t.id === res.win, sd = i < 5 ? 'B' : 'R'; push(pid, Season.rating(k, d, a, won, res.mvp === pid, t && t.p.role, (dm || 0) / Math.max(1, td[sd]), (k + a) / Math.max(1, tk[sd]))); }); }
      else [m.t1, m.t2].forEach((tid: any) => { const t = $.Schedule.team(tid); if (!t) return; $.Draft.lineup(t).forEach((p: any, i: any) => { if (p) push(p.id, 6.3 + (tid === res.win ? .6 : -.5) + ($.G.rand(p.id + m.id + gi, 'rt') - .5) * 2 + (res.mvp === p.id ? .9 : 0)); }); });
    });
  },
  // 경기일이 지난 경기 처리 (하루에 많아야 수십 경기). 결과가 나올 때마다 다음 대진이 채워지므로 날짜순으로 하나씩
  process(today: any) {
    if (!$.App.db || !$.Schedule.all || !$.Champions.list || !$.Mastery.pools) return;
    const my = $.App.state.teamId;
    this.resolve();
    for (let guard = 0; guard < 3000; guard++) {
      const m = $.Schedule.all.find((m: any) => m.t1 && m.t2 && m.t.slice(0, 10) < today && !this.st()[m.id]); if (!m) break;
      const plan = ($.App.state.plans || {})[m.id], mine = !$.App.state.unemployed && (m.t1 === my || m.t2 === my);
      // 우리 경기를 직접 치르지 않고 넘겼으면 코치가 정식 엔진으로 대신 치른다. 나머지는 경량 시뮬
      // 사흘 넘게 지난 경기가 이제야 처리되면(예전 버전 세이브의 대진 · 늦게 채워진 슬롯) 우리 경기도 조용히 결과만 — 라커룸 한마디 · 컨디션 변화 없이
      //   (베타 제보: LCK 정규 시즌 중에 이미 끝난 퍼스트 스탠드의 G2전 패배 라커룸 메시지가 떴다)
      const stale = m.t.slice(0, 10) < $.Store.addDays(today, -3);
      const series = mine && !stale ? this.autoSeries(m, plan ? plan.series : null) : this.lightSeries(m);
      this._stale = stale; try { this.recordSeries(m.id, series); } finally { this._stale = false; }
    }
    // 같은 날 앞 경기 결과로 그날 다음 대진이 정해지는 대회(EWC · 퍼스트 스탠드 조별, KeSPA컵, MSI 플레이인 등):
    //   오늘 경기 중 '우리 경기 또는 아직 대진이 비어 있는 경기'보다 앞 시간의 다른 팀 경기는 오늘 미리 처리한다.
    //   예전에는 다음 날에야 처리돼 우리 대진이 그날이 지난 뒤 정해지고, 다음 날 코치가 대신 치러 버렸다 (베타 제보: 일부 대회가 멈추지 않고 즉시 계산)
    if (!$.App.state.unemployed) for (let guard = 0; guard < 60; guard++) {
      this.resolve();
      const todays = $.Schedule.all.filter((m: any) => m.t.slice(0, 10) === today && !m.dead && !this.st()[m.id]);
      const gate = todays.filter((m: any) => !m.t1 || !m.t2 || m.t1 === my || m.t2 === my).reduce((t: any, m: any) => (!t || m.t < t ? m.t : t), null);
      if (!gate) break;
      const m = todays.filter((m: any) => m.t1 && m.t2 && m.t1 !== my && m.t2 !== my && m.t < gate).sort((a: any, b: any) => a.t.localeCompare(b.t))[0]; if (!m) break;
      this.recordSeries(m.id, this.lightSeries(m));
    }
  },

  // ---------- 대진 채우기 ----------
  // 템플릿에 팀이 비어 있는 경기(플레이오프 · 국제대회 · 앞 단계 순위로 갈리는 2단계 정규 시즌)를 순위와 대진 결과로 채운다.
  // - 'S:n' 슬롯: 앞 단계(dependsOn)가 끝나면 그 순위 n위
  // - 빈 슬롯: 라운드(탭)별로, 앞 라운드가 끝나면 살아남은 팀끼리. 진출팀은 정해지는 순간 App.state.brk 에 고정
  // 결과에 팀을 같이 저장하므로 일정을 다시 만들어도(Schedule.build) 같은 대진이 나온다.
  // 진출팀 수 (없으면 경기 수로 추정)
  Q: { 'lck-cup': 8, 'lck-rtm': 4, 'lck-playin': 4, 'lck-po': 6, 'lpl-s1': 2, 'lpl-s1po': 12, 'lpl-s2po': 10, 'lpl-gf': 8, 'lpl-rf': 4, 'lec-versuspo': 8, 'lec-springpo': 6, 'lec-summerpo': 6,
    'lcs-lockin': 8, 'lcs-springpo': 6, 'lcs-summerpo': 6, 'first-stand': 8, msi: 10, ewc: 16, 'worlds-playin': 4, worlds: 16, kespa: 10 },
  INTL: ['LCK', 'LPL', 'LEC', 'LCS', 'LCK', 'LPL', 'LEC', 'LCS', 'LCK', 'LPL'],
  // 실제 대진 연결표 (tools/bracket-wire.py → js/brackets-data.js, 2026 실제 경기에서 뽑음). 경기 순서(시간순)마다 [팀1, 팀2]
  //   R5 = 앞 단계 순위 5위(대회 안에 정해진 경기가 있으면 그 순위) · LCK2 = LCK 2위(국제대회) · X = 게임에 없는 팀 자리(남은 팀 중 다음 순위)
  //   Q1 = 앞 플레이-인 진출 1번 · W3 / L3 = 3번 경기 승자 / 패자 · adv: 이 대회에서 본선에 올라가는 팀 · top: 최종 순위 앞자리
  //   예전에는 모든 대진을 '몇 패 전까지 살아남은 팀끼리'로 채워 Road to MSI(실제 6팀)를 4팀으로 치르고, 진 팀이 다음 라운드에 다시 나오기도 했다 (베타 제보)
  get WIRE() { return (this._wire ||= { ...(typeof $.BRACKETS !== 'undefined' ? $.BRACKETS : {}), ...this.WIRE_EXTRA }); },
  // 수집 데이터에 없는 대회의 연결표 (Road to EWC 2026 실제 대진). seedFrom: 시드 = 그 대회의 지금까지 순위, 디펜딩 챔피언(전년도 EWC 우승팀)은 뺀다
  WIRE_EXTRA: {
    // LCK 플레이-인 (실제 규정): 1라운드 레전드 5위 vs 라이즈 1위(승자 플레이오프) · 라이즈 2위 vs 3위, 2라운드 1경기 패자 vs 2경기 승자. 시드는 pool()의 그룹 순서
    'lck-playin': { m: [['R5', 'R6'], ['R7', 'R8'], ['L0', 'W1']], adv: ['W2', 'W0'] },
    // LPL 지역 결승 (실제: 챔피언십 포인트 상위 4팀, 이미 진출한 팀 제외 → 게임: 그랜드 파이널 3~6위). 1경기 승자 진출, 1경기 패자 vs 2경기 승자
    'lpl-rf': { m: [['R1', 'R2'], ['R3', 'R4'], ['L0', 'W1']], adv: ['W0', 'W2'] },
    'lck-ewcq': { seedFrom: 'lck-r12', exclude: 'ewc', n: 9, adv: ['W11', 'W13', 'L13'],
      m: [['R8', 'R9'], ['R2', 'R7'], ['R3', 'R6'], ['R1', 'W0'], ['R4', 'R5'], ['W1', 'W2'], ['W3', 'W4'], ['L1', 'L2'], ['L3', 'L4'], ['L6', 'W7'], ['L5', 'W8'], ['W5', 'W6'], ['W9', 'W10'], ['L11', 'W12']] },
  },
  defender(e: any, base: any) { return ($.App.state.champs || {})[`${e.year - 1}:${base}`] || (this.WIRE[base] || {}).def; },
  // EWC의 LCK 자리: Road to MSI 우승팀 → Road to EWC 진출 2팀(승자조 결승 승자 · 최종전 승자, Road to MSI 우승팀과 겹치면 최종전 패자) → 나머지 순위
  lckEwc(e: any) {
    const rk = this.leagueRank('LCK', e.year, e.start), q = $.Schedule.events.find((x: any) => x.base === 'lck-ewcq' && x.year === e.year), W = this.WIRE['lck-ewcq'];
    const ms = q ? this.byTime(this.bracket(q.id)) : [], adv = ms.length === W.m.length ? W.adv.map((s: any) => this.wireAt(ms, s)).filter(Boolean) : [];
    const rtm = $.Schedule.events.find((x: any) => x.base === 'lck-rtm' && x.year === e.year), top = rtm ? this.ranking(rtm)[0] : rk[0];
    return [...new Set([top, ...adv.filter((t: any) => t !== top).slice(0, 2), ...adv, ...rk])].filter(Boolean);
  },
  byTime(l: any) { return [...l].sort((a: any, b: any) => a.t.localeCompare(b.t)); },
  isWL(s: any) { return /^[WL]\d+$/.test(s); },
  wireAt(ms: any, s: any) { const m = ms[+s.slice(1)]; return m && this.rec(m) ? (s[0] === 'W' ? this.winner(m) : this.loser(m)) : null; },
  wireFeed(e: any, Wd: any) { return Wd.feed && $.Schedule.events.find((x: any) => x.base === Wd.feed && x.year === e.year); },
  // 시드 칸('경기:쪽') → 팀
  // 시드는 한 번 정해지면 고정한다 (App.state.wseed). 예전에는 날마다 다시 계산해, 동률 순서(전력)가 바뀌면 같은 팀이 한 라운드에 두 번 배정되고 대회가 멈췄다
  wireSeeds(e: any, Wd: any, l: any) {
    const C = ($.App.state.wseed ||= {}); if (C[e.id]) return C[e.id];
    const r = this.wireSeeds0(e, Wd, l); if (r) C[e.id] = r; return r;
  },
  wireSeeds0(e: any, Wd: any, l: any) {
    const fixed = l.filter((m: any) => !m.open || m.seeds);
    if (fixed.length ? !fixed.every((m: any) => m.dead || this.rec(m)) : !this.sourcesDone(e)) return null;
    let order = fixed.length ? this.standings(fixed, e.league === 'INTL' ? null : e.league) : this.pool(e);
    { const co = fixed.length && typeof $.CupDraft !== 'undefined' ? $.CupDraft.order(e, fixed) : null; if (co) order = co; }   // LCK컵 그룹 대항전 (js/cupdraft.js)
    if (Wd.seedFrom && $.Clock.today() < e.start) return null;   // 시드는 대회가 시작되는 날의 순위로 (그 전에 고정되지 않게)
    if (Wd.seedFrom) { const src = $.Schedule.events.find((x: any) => x.base === Wd.seedFrom && x.year === e.year), def = Wd.exclude && this.defender(e, Wd.exclude);
      order = this.standings($.Schedule.all.filter((m: any) => src && m.event === src.id && m.t.slice(0, 10) < e.start), e.league).filter((t: any) => t !== def).slice(0, Wd.n); }
    const f = this.wireFeed(e, Wd), feedT = new Set(f ? this.brk()[f.id] || [] : []);
    const out: Dict = {}, used = new Set(), lr: Dict = {}, xs: any[] = [];
    // DEF = 디펜딩 챔피언 (전년도 이 대회 우승팀, 게임 첫 해는 실제 우승팀)을 먼저 정한다. 순위로도 자격이 되면 그 리그는 다음 순위 팀이 한 자리 더 받는다
    const seats: any[] = []; Wd.m.forEach((p: any, i: any) => p.forEach((s: any, j: any) => { if (!this.isWL(s) && s[0] !== 'Q') seats.push([i + ':' + j, s]); }));
    seats.sort((a: any, c: any) => ((c[1] === 'DEF') as any) - ((a[1] === 'DEF') as any));
    for (const [key, s] of seats) {
      const mm = s.match(/^([A-Z]+)(\d+)$/);
      let t: any = null;
      if (s === 'DEF') t = this.defender(e, e.base);
      else if (mm && mm[1] === 'R') t = order[+mm[2] - 1];
      else if (mm) { const L = (lr[mm[1]] ||= e.base === 'ewc' && mm[1] === 'LCK' ? this.lckEwc(e) : this.leagueRank(mm[1], e.year, e.start)); t = L.slice(+mm[2] - 1).find((x: any) => !used.has(x) && !feedT.has(x)); }
      if (!t || used.has(t) || feedT.has(t)) { xs.push(key); continue; }   // X · 없는 순위 · 겹치는 팀은 남은 팀 중 다음 순위로
      used.add(t); out[key] = t;
    }
    // X 채우기 — 리그 대회: 남은 팀 중 다음 순위. 국제대회: 출전 팀이 가장 적은 리그의 다음 순위 팀(같으면 LCK · LPL · LEC · LCS 순),
    //   이 대회가 진출팀을 보내는 본선에 직접 나가는 팀은 빼고 (예전에는 순위표 맨 위부터 채워 월즈에 LCK 6팀, 플레이-인에 LCK 1위가 들어갔다)
    if (e.league !== 'INTL') {
      const fill = order.filter((t: any) => !used.has(t) && !feedT.has(t));
      for (const key of xs) { const t = fill.shift(); if (!t) return null; used.add(t); out[key] = t; }
      return out;
    }
    const next = $.Schedule.events.find((x: any) => x.year === e.year && (this.WIRE[x.base] || {}).feed === e.base), skip = new Set(feedT);
    if (next) (this.WIRE[next.base].m.flat()).forEach((s: any) => { const mm = /^(LCK|LPL|LEC|LCS)(\d+)$/.exec(s); if (mm) { const t = (lr[(mm[1] as any)] ||= this.leagueRank(mm[1], e.year, e.start))[+mm[2]! - 1]; if (t) skip.add(t); } });
    const LG = ['LCK', 'LPL', 'LEC', 'LCS'], cnt = (lg: any) => [...used].filter((t: any) => ($.Schedule.team(t) || {}).league === lg).length;
    for (const key of xs) {
      const lg = LG.map((x: any) => [x, cnt(x), (lr[x] ||= this.leagueRank(x, e.year, e.start)).find((t: any) => !used.has(t) && !skip.has(t))]).filter((x: any) => x[2]).sort((a: any, c: any) => a[1] - c[1])[0];
      if (!lg) return null; used.add(lg[2]); out[key] = lg[2];
    }
    return out;
  },
  wireQual(e: any, Wd: any) {
    const f = this.wireFeed(e, Wd); if (!Wd.feed) return []; if (!f) return null;
    const W = this.WIRE[Wd.feed], ms = this.byTime(this.bracket(f.id)); if (!W || ms.length !== W.m.length) return null;
    const q = W.adv.map((s: any) => this.wireAt(ms, s)); return q.every(Boolean) ? q : null;
  },
  wire(e: any, br: any, Wd: any, l: any) {
    const ms = this.byTime(br); let seeds: any, qual: any;
    const src = (s: any, i: any, j: any) => {
      if (this.isWL(s)) return this.wireAt(ms, s);
      if (s[0] === 'Q') { if (qual === undefined) qual = this.wireQual(e, Wd); return qual && qual[+s.slice(1) - 1]; }
      if (seeds === undefined) seeds = this.wireSeeds(e, Wd, l); return seeds && seeds[i + ':' + j];
    };
    let ch = false;
    const today = $.Clock.today();
    ms.forEach((m: any, i: any) => {
      if (this.rec(m) || m.void) return;
      const a = src(Wd.m[i][0], i, 0), b = src(Wd.m[i][1], i, 1);
      if (a && b && a !== b) { if (m.t1 !== a || m.t2 !== b) { m.t1 = a; m.t2 = b; ch = true; } return; }
      // 성립할 수 없는 경기: 앞 경기(승자 · 패자 자리)가 모두 끝났는데 같은 팀이 되거나 앞 경기가 없어졌고 날짜가 지났으면 취소한다.
      //   예전 규칙으로 치른 세이브(0.10.8 전)에서 LCK컵 결승이 성립하지 않아 '미정'으로 남고, 그 뒤 대회(Road to EWC · MSI · EWC)가 앞 대회를 기다리며 모두 멈췄다 (베타 제보)
      const refs = Wd.m[i].filter((s: any) => this.isWL(s)).map((s: any) => ms[+s.slice(1)]);
      if (refs.length === 2 && refs.every((r: any) => r && (r.void || this.rec(r))) && m.t.slice(0, 10) < today) { m.void = true; m.t1 = m.t2 = null; ch = true; }   // void: 대진 자리는 남기고(연결표 경기 수 유지) 치른 것으로 본다
    });
    if (seeds === undefined) seeds = this.wireSeeds(e, Wd, l);
    if (qual === undefined) qual = Wd.feed ? this.wireQual(e, Wd) : [];
    if (seeds) { const b = this.brk(), list = [...new Set([...Object.values(seeds), ...(qual || [])])]; if (JSON.stringify(b[e.id]) !== JSON.stringify(list)) b[e.id] = list; }
    return ch;
  },
  brk() { return ($.App.state.brk ||= {}); },
  rec(m: any) { return this.st()[m.id]; },
  pair(m: any) { const r = this.rec(m); return r && r.t1 ? [r.t1, r.t2] : [m.t1, m.t2]; },
  winner(m: any) { const r = this.rec(m); if (!r) return null; const [a, b] = this.pair(m); return r.w === 1 ? a : b; },
  loser(m: any) { const r = this.rec(m); if (!r) return null; const [a, b] = this.pair(m); return r.w === 1 ? b : a; },
  evMatches(id: any) {
    if (!this._em) { this._em = {}; $.Schedule.all.forEach((m: any) => { (this._em[m.event] ||= []).push(m); }); }
    return this._em[id] || [];
  },
  pw(id: any) { return ((this._pw ||= {})[id] ??= this.power($.Schedule.team(id) || {})); },
  done(id: any) { const l = this.evMatches(id); return l.length > 0 && l.every((m: any) => m.dead || m.void || this.rec(m)); },
  // 순위 (경기 승 → 세트 득실 → 전력)
  standings(matches: any, league: any) {
    const rows: Dict = {};
    if (league) $.App.db.teams.filter((t: any) => t.league === league).forEach((t: any) => { rows[t.id] = { id: t.id, w: 0, l: 0, d: 0 }; });
    matches.forEach((m: any) => {
      const r = this.rec(m); if (!r) return; const [a, b] = this.pair(m);
      [[a, r.s1 - r.s2, r.w === 1], [b, r.s2 - r.s1, r.w === 2]].forEach(([id, d, win]: any) => { const x = rows[id] ||= { id, w: 0, l: 0, d: 0 }; win ? x.w++ : x.l++; x.d += d; });
    });
    return Object.values(rows).sort((a: any, b: any) => b.w - a.w || b.d - a.d || this.pw(b.id) - this.pw(a.id)).map((x: any) => x.id);
  },
  byPower(league: any) { return $.App.db.teams.filter((t: any) => t.league === league).map((t: any) => t.id).sort((a: any, b: any) => this.pw(b) - this.pw(a)); },
  bracket(id: any) { return this.evMatches(id).filter((m: any) => m.open && !m.seeds && !m.dead); },
  // 대회 최종 순위: 우승 · 준우승 · 나머지는 승패 (대진이 없으면 순위표)
  ranking(e: any) {
    const br = this.bracket(e.id), Wd = this.WIRE[e.base];
    if (Wd && Wd.top && br.length === Wd.m.length) { const ms = this.byTime(br), top = Wd.top.map((s: any) => this.wireAt(ms, s)).filter(Boolean); return [...new Set([...top, ...this.standings(br).filter((id: any) => !top.includes(id))])]; }
    if (!br.length) return this.standings(this.evMatches(e.id).filter((m: any) => !m.dead), e.league === 'INTL' ? null : e.league);
    const fin = br.filter((m: any) => this.rec(m)).at(-1), champ = fin && this.winner(fin), ru = fin && this.loser(fin);
    let rest = this.standings(br).filter((id: any) => id !== champ && id !== ru);
    // 더블 엘리미네이션(패자조가 있는 대진): 늦게 떨어진 팀이 위 — 승패만 보면 패자조 3라운드에서 진 팀이 2라운드에서 진 팀보다 아래로 갈 수 있다 (월즈 시드가 뒤바뀌던 문제)
    if (Wd && Wd.m && Wd.m.some((x: any) => x.some((s: any) => /^L\d/.test(s)))) {
      const out: Dict = {}; this.byTime(br).forEach((m: any) => { if (!this.rec(m)) return; const l = this.loser(m); if (l) out[l] = m.t; });
      const at = (id: any) => out[id] || '', pos = new Map(rest.map((id: any, i: any) => [id, i]));
      rest = [...rest].sort((a: any, b: any) => at(b).localeCompare(at(a)) || (pos.get(a) as any) - (pos.get(b) as any));
    }
    return [champ, ru, ...rest].filter(Boolean);
  },
  // 리그의 최근 성적 순위 (국제대회 진출용): 그해 date 전에 끝난 마지막 단계의 순위, 나머지는 전력순
  leagueRank(league: any, Y: any, date: any) {
    const e = $.Schedule.events.filter((x: any) => x.league === league && x.year === Y && ['regular', 'playoffs'].includes(x.kind) && x.end < date && this.done(x.id)).sort((a: any, b: any) => a.end.localeCompare(b.end)).at(-1);
    let r = e ? this.ranking(e) : [];
    // LPL 월즈 시드: 그랜드 파이널 우승 · 준우승, 그다음 지역 결승 진출 2팀 (예전에는 지역 결승 우승팀이 1시드가 됐다)
    if (e && e.base === 'lpl-rf') { const gf = $.Schedule.events.find((x: any) => x.base === 'lpl-gf' && x.year === Y), G = gf ? this.ranking(gf) : [], ms = this.byTime(this.bracket(e.id)), q = ['W0', 'W2'].map((s: any) => ms.length === 3 ? this.wireAt(ms, s) : null).filter(Boolean);
      r = [...new Set([...G.slice(0, 2), ...q, ...r, ...G])]; }
    return [...r, ...this.byPower(league).filter((id: any) => !r.includes(id))];
  },
  // 바로 다음 대회로 이어지는 플레이-인 (같은 리그, 열흘 안에 이어짐. LCK 플레이-인 → 플레이오프, 월즈 플레이-인 → 월즈)
  near(a: any, b: any) { return a !== b && /playin/.test(a.base) && a.year === b.year && a.league === b.league && a.end <= b.start && $.Fmt.daysBetween(a.end, b.start) <= 10; },
  feedOf(e: any) { return $.Schedule.events.find((x: any) => this.near(x, e) && this.bracket(x.id).length); },
  feeds(e: any) { return $.Schedule.events.find((x: any) => this.near(e, x) && this.bracket(x.id).length); },
  // 진출 후보 순서
  pool(e: any) {
    const Y = e.year;
    if (e.league === 'INTL') {
      const lists = Object.fromEntries(['LCK', 'LPL', 'LEC', 'LCS'].map((l: any) => [l, this.leagueRank(l, Y, e.start)])), out: any[] = [];
      for (let i = 0; out.length < 40 && i < 120; i++) { const x = lists[this.INTL[i % this.INTL.length]].shift(); if (x && !out.includes(x)) out.push(x); }
      return out;
    }
    if (e.kind === 'event') return this.byPower(e.league);
    const regs = $.Schedule.events.filter((x: any) => x.league === e.league && x.year === Y && x.kind === 'regular' && x.end <= e.start).sort((a: any, b: any) => a.end.localeCompare(b.end));
    const last = regs.at(-1); if (!last) return this.byPower(e.league);
    if (e.base === 'lpl-gf' && typeof LPL !== 'undefined') { const o = LPL.order(e); if (o) return o; }   // 그랜드 파이널: 어센드 1~8위 + 너바나 1 · 2위 (js/lpl.js)
    // LPL 지역 결승: 그랜드 파이널 3위부터 (1 · 2위는 이미 월즈 진출 — 실제 챔피언십 포인트 대신)
    if (e.base === 'lpl-rf') { const gf = $.Schedule.events.find((x: any) => x.base === 'lpl-gf' && x.year === Y); if (gf && this.done(gf.id)) return this.ranking(gf).slice(2); }
    const src = [last, regs.find((x: any) => x.id === last.dependsOn)].filter(Boolean);
    const all = this.standings(src.flatMap((x: any) => this.evMatches(x.id).filter((m: any) => !m.dead)), e.league);
    // LCK 3~4라운드: 레전드 그룹(1~2라운드 1~5위)이 먼저, 그다음 라이즈 그룹 — 그룹 안에서 1~4라운드 합산 성적 순 (실제 규정)
    //   예전에는 10팀 전체 승수 순이라 라이즈 그룹 팀이 플레이오프에 직행하거나 플레이-인 대진이 실제와 달랐다
    if (last.base === 'lck-r34' && src[1]) { const leg = new Set(this.standings(this.evMatches(src[1].id).filter((m: any) => !m.dead), e.league).slice(0, 5)); return [...all.filter((id: any) => leg.has(id)), ...all.filter((id: any) => !leg.has(id))]; }
    return all;
  },
  sourcesDone(e: any) {
    if (e.kind === 'event') return true;
    const before = $.Schedule.events.filter((x: any) => x.year === e.year && x.kind !== 'event' && x.kind !== 'stove' && !x.past && x.end <= e.start && (e.league === 'INTL' ? x.league !== 'INTL' : x.league === e.league && x.kind === 'regular'));
    if (e.base === 'lpl-rf') { const gf = $.Schedule.events.find((x: any) => x.base === 'lpl-gf' && x.year === e.year); if (gf && !this.done(gf.id)) return false; }   // 지역 결승 시드는 그랜드 파이널 순위로 — 끝난 뒤에 정한다
    return before.every((x: any) => this.done(x.id));
  },
  // 진출팀 (정해지면 고정)
  entrants(e: any, inEvent: any) {
    const b = this.brk(); if (b[e.id]) return b[e.id];
    const Q = this.Q[e.base] || Math.min(16, this.bracket(e.id).length + 1);
    let list: any;
    if (inEvent) {
      const fixed = this.evMatches(e.id).filter((m: any) => !m.open || m.seeds);
      if (!fixed.every((m: any) => m.dead || this.rec(m))) return null;
      list = this.standings(fixed, e.league === 'INTL' ? null : e.league);
    } else {
      const feed = this.feedOf(e), next = this.feeds(e);
      if (feed ? !this.done(feed.id) : !this.sourcesDone(e)) return null;
      if (feed) { const fe = b[feed.id] || [], ch = this.ranking(feed)[0]; list = [...this.pool(feed).filter((id: any) => !fe.includes(id)).slice(0, Q - 1), ch]; }
      else if (next) list = this.pool(e).slice((this.Q[next.base] || 8) - 1);
      else list = this.pool(e);
    }
    list = [...new Set(list.filter(Boolean))].slice(0, Q);
    if (list.length < 2) return null;
    return (b[e.id] = list);
  },
  // 라운드 하나를 채운다: 지기 전까지(L패) 살아남은 팀 중에서. 첫 라운드는 하위 시드부터(상위 시드 부전승), 이후는 덜 치른 팀 → 덜 진 팀, 결승은 최고 성적 둘
  KO: /^(Quarterfinals|Semifinals|Third-Place Match|Finals)$/,
  fillRound(round: any, prev: any, ents: any, isFirst: any, isLast: any, L: any, W: any = Infinity) {
    const rec: Dict = {}; ents.forEach((id: any, i: any) => { rec[id] = { id, seed: i, p: 0, w: 0, l: 0 }; });
    prev.forEach((m: any) => { const w = rec[this.winner(m)], l = rec[this.loser(m)]; if (w) { w.p++; w.w++; } if (l) { l.p++; l.l++; } });
    const cand = Object.values(rec).filter((x: any) => x.l < L && x.w < W), k = round.length;
    let pick: any;
    if (isLast) pick = cand.sort((a: any, b: any) => a.l - b.l || b.w - a.w || a.seed - b.seed).slice(0, 2);
    else if (isFirst && cand.length > 2 * k) pick = cand.sort((a: any, b: any) => b.seed - a.seed).slice(0, 2 * k);
    else pick = cand.sort((a: any, b: any) => a.p - b.p || a.l - b.l || a.seed - b.seed).slice(0, 2 * Math.min(k, Math.floor(cand.length / 2)));
    pick.sort((a: any, b: any) => a.l - b.l || a.seed - b.seed);
    const pairs: any[] = [];
    while (pick.length > 1) {
      const a = pick.shift(); let j = pick.length - 1;
      for (let i = pick.length - 1; i >= 0; i--) if (pick[i].l === a.l) { j = i; break; }
      pairs.push([a.id, pick.splice(j, 1)[0].id]);
    }
    if (W !== Infinity) {   // 스위스: 진출 · 탈락이 걸린 경기(2승끼리 · 2패끼리)는 Bo3 자리, 나머지는 Bo1 자리 (예전에는 시간순이라 2승 팀 진출전이 Bo1이었다 — 베타 제보)
      const dec = (p: any) => rec[p[0]].w === W - 1 || rec[p[0]].l === L - 1, d = pairs.filter(dec), n = pairs.filter((p: any) => !dec(p));
      round.forEach((m: any) => { const p = m.bo > 1 ? (d.shift() || n.shift()) : (n.shift() || d.shift()); if (p) { m.t1 = p[0]; m.t2 = p[1]; } else m.dead = true; });
      return;
    }
    round.forEach((m: any, i: any) => { if (pairs[i]) { m.t1 = pairs[i][0]; m.t2 = pairs[i][1]; } else m.dead = true; });
  },
  resolve() {
    if (!$.App.db || !$.Schedule.all || !$.Schedule.all.length || !$.Schedule.events) return;
    this._em = null; this._pw = {};
    const evs = $.Schedule.events.filter((e: any) => !e.past && e.kind !== 'stove').sort((a: any, b: any) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
    for (let pass = 0; pass < 40; pass++) {
      let changed = false;
      for (const e of evs) {
        const l = this.evMatches(e.id);
        // 저장된 결과의 팀이 우선
        l.forEach((m: any) => { const r = this.rec(m); if (r && r.t1 && (!m.t1 || !m.t2)) { m.t1 = r.t1; m.t2 = r.t2; } else if (!r && m.t1 && m.t1 === m.t2) { m.t1 = m.t2 = null; changed = true; } });   /* 안전장치: 같은 팀끼리 잡힌 안 치른 경기는 비우고 다시 채운다 (베타 제보: KeSPA컵 4강 GEN vs GEN) */
        // 스위스 (월즈 · LCS Lock-In): 매 라운드 추첨 (js/swiss.js). 이미 예전 방식으로 치르던 대회는 예전 연결표 그대로
        // LPL 1 · 2스플릿 플레이오프: 그룹별 시드 · 상대 지목 (js/lpl.js). 이미 예전 방식으로 치르던 대회는 그대로
        if (['lpl-s1po', 'lpl-s2po'].includes(e.base) && typeof LPL !== 'undefined' && (($.App.state.lplpo || {})[e.id] || !l.some((m: any) => this.rec(m)))) { if (LPL.process(e, l)) changed = true; continue; }
        // KeSPA컵: 실제 2026 진행 방식 (js/kespa.js). 이미 예전 방식으로 치르던 대회는 그대로
        if (e.base === 'kespa' && typeof KeSPA !== 'undefined' && (KeSPA.st()[e.id] || !l.some((m: any) => this.rec(m)))) { if (KeSPA.process(e, l)) changed = true; continue; }
        if (typeof Swiss !== 'undefined' && Swiss.CFG[e.base] && (Swiss.st()[e.id] || !l.some((m: any) => this.rec(m)) || Swiss.adopt(e, l))) { if (Swiss.process(e, l)) changed = true; continue; }
        // 'S:n' → 앞 단계 n위
        const sd = l.filter((m: any) => m.seeds && (!m.t1 || !m.t2) && !m.dead);
        const lplSeeds = sd.length && typeof LPL !== 'undefined' ? LPL.seeds(e) : null;   // LPL 2 · 3스플릿: 앞 플레이오프 결과로 그룹 (js/lpl.js)
        if (sd.length && e.dependsOn && this.done(e.dependsOn) && lplSeeds !== 'wait') {
          const rank = lplSeeds || this.standings(this.evMatches(e.dependsOn).filter((m: any) => !m.dead), e.league);
          sd.forEach((m: any) => { m.t1 = rank[m.seeds[0] - 1]; m.t2 = rank[m.seeds[1] - 1]; if (!m.t1 || !m.t2) m.dead = true; });
          changed = true;
        }
        // 대진 (라운드 = 탭)
        const br = this.bracket(e.id); if (!br.length) continue;
        const Wd = this.WIRE[e.base]; if (Wd && Wd.m.length === br.length) { if (this.wire(e, br, Wd, l)) changed = true; continue; }
        const inEvent = l.some((m: any) => !m.open || m.seeds);
        // 라운드: 시간순으로 탭이 바뀔 때마다 새 라운드 (승자조·패자조의 같은 이름 라운드는 따로)
        const rounds: any[] = []; [...br].sort((a: any, b: any) => a.t.localeCompare(b.t)).forEach((m: any) => { const r = rounds.at(-1); r && r.tab === (m.tab || '') ? r.list.push(m) : rounds.push({ tab: m.tab || '', list: [m] }); });
        // 토너먼트(8강 · 4강 · 3·4위전 · 결승)가 토너먼트 라운드 뒤에 오면: 바로 앞 라운드 승자끼리 (3·4위전은 패자끼리), 경기 순서대로
        //   예전에는 'L패 전까지 생존' 규칙을 그대로 써서 8강 패자가 4강에 올라가고 8강 승자가 탈락하기도 했다 (베타 제보: 월즈 8강 승리 후 일정 종료)
        let ko = false;
        const koSrc = (i: any) => { const tab = rounds[i].tab; if (!this.KO.test(tab) || i < 1) return null; let src = rounds[i - 1]; if (tab === 'Finals' && src.tab === 'Third-Place Match') src = rounds[i - 2];
          return src && this.KO.test(src.tab) && src.list.filter((m: any) => !m.dead).length === rounds[i].list.filter((m: any) => !m.dead).length * 2 ? src : null; };
        for (let i = 1; i < rounds.length; i++) {
          const tab = rounds[i].tab, src = koSrc(i); if (!src) continue;
          const rd = rounds[i].list.filter((m: any) => !m.dead).sort((a: any, b: any) => a.t.localeCompare(b.t)), sl = src.list.filter((m: any) => !m.dead).sort((a: any, b: any) => a.t.localeCompare(b.t));
          if (rd.some((m: any) => this.rec(m)) || !sl.every((m: any) => this.rec(m))) continue;
          const pick = tab === 'Third-Place Match' ? (m: any) => this.loser(m) : (m: any) => this.winner(m);
          if (rd.some((m: any, j: any) => pick(sl[2 * j]) === pick(sl[2 * j + 1]))) { rounds[i].dup = true; rd.forEach((m: any) => { m.t1 = m.t2 = null; }); continue; }   /* 같은 팀이 되면 일반 규칙으로 */
          rd.forEach((m: any, j: any) => { const a = pick(sl[2 * j]), b = pick(sl[2 * j + 1]); if (m.t1 !== a || m.t2 !== b) { m.t1 = a; m.t2 = b; ko = true; } });
        }
        if (ko) { changed = true; continue; }
        for (let i = 0; i < rounds.length; i++) {
          const rd = rounds[i].list.filter((m: any) => !m.dead);
          if (koSrc(i) && !rounds[i].dup) continue;   // 위에서 채운다
          if (!rd.length || rd.every((m: any) => m.t1 && m.t2)) continue;
          const prev = rounds.slice(0, i).flatMap((r: any) => r.list).filter((m: any) => !m.dead);
          if (!prev.every((m: any) => this.rec(m))) break;
          const ents = this.entrants(e, inEvent); if (!ents) break;
          const n = br.length, Q = ents.length, L = n <= Q - 1 ? 1 : n <= 2 * Q - 1 ? 2 : 3;
          // 월즈 스위스 스테이지: 3승 진출 · 3패 탈락 (3승 팀은 더 치르지 않는다)
          const W = e.base === 'worlds' && !this.KO.test(rounds[i].tab) ? 3 : Infinity;
          this.fillRound(rd, prev, ents, i === 0, i === rounds.length - 1, L, W);
          changed = true;
          break;
        }
      }
      if (!changed) break;
    }
    if ($.Schedule.all.some((m: any) => m.dead)) { $.Schedule.all = $.Schedule.all.filter((m: any) => !m.dead); this._em = null; }
    this.champions();
    this._em = null;
  },
  // 번호가 어긋난 결과 정리 (베타 제보: LPL 그랜드 파이널에 LEC 팀, LEC 플레이오프에 LCS 팀 · 아직 안 열린 경기 결과)
  //   결과는 '연도-m번호'로 저장하는데, 예전 버전에서 일정 번호가 한 번 바뀐 세이브는 그 전에 저장한 결과가 10칸 앞 경기에 붙어 있었다.
  //   그 경기 날짜가 되면 저장된 결과의 팀이 대진을 차지해 다른 리그 팀이 플레이오프를 치렀다.
  //   지우는 결과: 다른 대회 기록(e) · 리그 대회인데 다른 리그 팀 · 아직 오지 않은 날짜. 지운 경기가 지난 날짜면 다음 진행 때 조용히 다시 치른다
  repair() {
    const S = this.st(), today = $.Clock.today(), byId = new Map($.Schedule.all.map((m: any) => [m.id, m])), lg = (id: any) => ($.Schedule.team(id) || {}).league, hit = new Set();
    for (const [id, r] of Object.entries(S)) {
      const m = byId.get(id); if (!m || !r) continue;
      const other = (r as any).e ? (r as any).e !== (m as any).event : (m as any).league !== 'INTL' && [(r as any).t1, (r as any).t2].some((t: any) => t && lg(t) && lg(t) !== (m as any).league);
      if (other || (m as any).t.slice(0, 10) > today) { delete S[id]; hit.add((m as any).event); if ((m as any).open) { (m as any).t1 = (m as any).t2 = null; } }
    }
    if (!hit.size) return 0;
    // 그 결과로 정해진 우승 · 진출 · 시드도 다시 (다른 리그 팀이 들어간 것만 — 국제대회는 우승만)
    const C = $.App.state.champs || {}, B = $.App.state.brk || {}, W = $.App.state.wseed || {};
    $.Schedule.events.filter((e: any) => e.year === $.Clock.year(today) || hit.has(e.id)).forEach((e: any) => {
      const foreign = (l: any) => e.league !== 'INTL' && (l || []).some((t: any) => t && lg(t) && lg(t) !== e.league);
      if (hit.has(e.id) || foreign([C[e.id]])) delete C[e.id];
      if (foreign(B[e.id])) delete B[e.id];
      if (foreign(Object.values(W[e.id] || {}))) delete W[e.id];
    });
    console.info('[season] 어긋난 경기 결과 정리', [...hit]);
    return hit.size;
  },
  qual(b: any) { return /rtm|-rf$|playin|ewcq/.test(b || ''); },   // 예선 대회 (1위 = 진출, 우승 아님)
  // 우승 소식 (한 번만)
  // 최종: 새 우승이 정해지면 시상 (옛 awards, 기록 모듈이 있으면)
  champions() { if (!flags.records) return Season.championsBase(); recordsChampions(() => Season.championsBase()); },
  championsBase() {
    const c = ($.App.state.champs ||= {});
    Object.keys(c).forEach((id: any) => { const e = $.Schedule.byEvent && $.Schedule.byEvent[id]; if (e && this.qual(e.base)) delete c[id]; });   // 예전 저장에 우승으로 남은 예선 1위 정리
    $.Schedule.events.filter((e: any) => !e.past && e.kind !== 'stove' && !c[e.id] && this.bracket(e.id).length >= 3 && !this.qual(e.base) && this.done(e.id)).forEach((e: any) => {   /* 예선(플레이-인 · Road to MSI · 월즈 선발전 · Road to EWC)은 우승이 아니다 — 소식 · 우승 기록 없음 */
      const id = this.ranking(e)[0], t = $.Schedule.team(id); if (!t) return;
      c[e.id] = id;
      if (typeof $.Market !== 'undefined' && $.Market.post) $.Market.post(`[우승] ${t.short} ${e.label} 우승`, `${$.Sim.josa(t.name, '이', '가')} ${e.label} 정상에 올랐습니다.`, null);
      if (id === $.App.state.teamId && typeof $.Inbox !== 'undefined') $.Inbox.push({ from: { name: '구단 사무국', role: 'board' }, subject: `${e.label} 우승!`, link: 'match-history', body: `${e.label} 우승을 축하합니다. 구단 모두가 자랑스러워합니다.` });
    });
  },
  // Results.list = 이 커리어에서 치른 경기만 (실제 지난 시즌 기록은 보여 주지 않는다)
  inject() {
    if (!$.Results.list) return;
    $.Results._base ||= $.Results.list.slice();
    const cur = $.Schedule.all.filter((m: any) => this.st()[m.id]).map((m: any) => { const r = this.st()[m.id], e = $.Schedule.eventOf(m); return { id: m.id, e: m.event, league: m.league, t1: m.t1, t2: m.t2, s1: r.s1, s2: r.s2, w: r.w, tab: m.tab || '', kst: $.Schedule.kst ? m.t : m.t, cur: true, n1: ($.Schedule.team(m.t1) || {}).name, n2: ($.Schedule.team(m.t2) || {}).name, evName: e ? e.label : m.event }; });
    $.Results.list = cur;
  },
};

// ---------- js/swiss.js ----------
export const Swiss: Dict = {
  CFG: {
    worlds: { rounds: 5, W: 3, L: 3, tab: (r: any) => 'Round ' + r, ko: 'worlds', name: '월즈 스위스 스테이지' },
    'lcs-lockin': { rounds: 3, W: 9, L: 9, tab: (r: any) => 'Swiss Round ' + r, ko: 'lockin', name: 'LCS Lock-In 스위스' },
  },
  st() { return ($.App.state.swiss ||= {}); },
  rng(seed: any) { return $.Ident.rng(($.App.state.seed || '') + ':swiss:' + seed); },
  T(id: any) { return ($.Schedule.team(id) || {}).short || id; },
  lg(id: any) { return ($.Schedule.team(id) || {}).league || '?'; },

  // 참가팀 (시드 순): 월즈는 리그별 1~4시드, Lock-In은 LCS 팀 (지난 시즌 순)
  entrants(e: any) {
    if (e.base === 'worlds') { if (!Season.sourcesDone(e)) return null; const out: any[] = []; [1, 2, 3, 4].forEach((s: any) => ['LCK', 'LPL', 'LEC', 'LCS'].forEach((L: any) => { const id = Season.leagueRank(L, e.year, e.start).filter((x: any) => !out.some((o: any) => o.id === x))[0];   /* 이미 뽑은 팀 제외 (예전에는 팀 객체와 id를 비교해 같은 팀이 4번 들어갔다) */ if (id) out.push({ id, seed: s, lg: L }); })); return out; }
    if (e.base === 'lcs-lockin') return Season.byPower('LCS').slice(0, 8).map((id: any, i: any) => ({ id, seed: i + 1, lg: 'LCS' }));
    return null;
  },
  // 전적: { id: { w, l, gd, opp: Set } } (지금까지 기록된 스위스 경기)
  records(e: any, S: any) {
    const R: Dict = {}, at = (id: any) => (R[id] ||= { w: 0, l: 0, gd: 0, opp: new Set() });   // 대진에만 있고 참가팀 목록에 없는 팀(예전 저장)도 전적을 만든다
    (S.teams || []).forEach((t: any) => at(t.id));
    (S.rounds || []).forEach((rd: any) => (rd.pairs || []).forEach(([a, b]: any, k: any) => { if (!a || !b) return; at(a).opp.add(b); at(b).opp.add(a); const m = rd.mid && Season.evMatches(e.id).find((x: any) => x.id === rd.mid[k]); const r = m && Season.rec(m); if (!r) return;
      const w = Season.winner(m), d = Math.abs(r.s1 - r.s2); if (R[w]) { R[w].w++; R[w].gd += d; } const lo = w === a ? b : a; if (R[lo]) { R[lo].l++; R[lo].gd -= d; } }));
    return R;
  },
  // 한 묶음(pool) 짝짓기: 금지(bad) 조건을 피하는 완전 매칭을 무작위 순서로 찾고, 추첨 연출(무효 포함)을 만든다
  match(pool: any, bad: any, rng: any, pool2: any) {
    const A = pool2 ? pool : null;
    const solve: any = (left: any, right: any) => {
      if (A) { if (!left.length) return []; const a = left[0]; for (const b of right.slice().sort(() => rng() - .5)) { if (bad(a, b)) continue; const rest: any = solve(left.slice(1), right.filter((x: any) => x !== b)); if (rest) return [[a, b], ...rest]; } return null; }
      if (!left.length) return []; const a = left[0];
      for (const b of left.slice(1).sort(() => rng() - .5)) { if (bad(a, b)) continue; const rest: any = solve(left.slice(1).filter((x: any) => x !== b)); if (rest) return [[a, b], ...rest]; }
      return null;
    };
    const order = pool.slice().sort(() => rng() - .5);
    const pairs = A ? solve(order, pool2.slice()) : solve(order);
    if (!pairs) return null;
    // 연출: 첫 팀을 뽑고, 남은 팀 중에서 상대를 뽑는다. 금지 상대가 남아 있으면 가끔 먼저 뽑혀 무효가 된다
    const steps: any[] = [], left = new Set(A ? pool2 : pool);
    pairs.forEach(([a, b]: any) => { left.delete(a); const nope = [...left].filter((x: any) => x !== b && bad(a, x)); if (nope.length && rng() < .65) steps.push({ a, b: nope[Math.floor(rng() * nope.length)], void: true }); steps.push({ a, b }); left.delete(b); });
    return { pairs, steps };
  },
  drawRound(e: any, S: any, r: any) {
    const C = this.CFG[e.base], R = this.records(e, S), rng = this.rng(e.id + ':r' + r);
    if (r === 1) {
      if (e.base === 'worlds') { const p1 = S.teams.filter((t: any) => t.seed <= 2).map((t: any) => t.id), p2 = S.teams.filter((t: any) => t.seed > 2).map((t: any) => t.id); const m = this.match(p1, (a: any, b: any) => this.lg(a) === this.lg(b), rng, p2) || this.match(p1, () => false, rng, p2); return { pools: [{ key: '1라운드 (1·2시드 vs 3·4시드)', ...m, why: '같은 리그' }] }; }
      const m = this.match(S.teams.map((t: any) => t.id), () => false, rng); return { pools: [{ key: '0-0', ...m }] };
    }
    const act = S.teams.map((t: any) => t.id).filter((id: any) => R[id].w < C.W && R[id].l < C.L), by: Dict = {};
    act.forEach((id: any) => { (by[R[id].w + '-' + R[id].l] ||= []).push(id); });
    const keys = Object.keys(by).sort((x: any, y: any) => { const [aw, al] = x.split('-').map(Number), [bw, bl] = y.split('-').map(Number); return (bw - bl) - (aw - al) || bw - aw; });
    return { pools: keys.map((k: any) => { const m = this.match(by[k], (a: any, b: any) => !!(R[a] && R[a].opp.has(b)), rng) || this.match(by[k], () => false, rng); return { key: k, ...m, why: '이미 맞붙음' }; }) };
  },
  // 예전 세이브 (0.3.11): 스위스 추첨이 생기기 전에 결과가 저장된 대회는 예전 고정 대진표로 이어져, 결과에 따라 이미 맞붙은 팀과 다시 만났다
  //   (베타 제보: 1R GIANTX → 2R T1 → 3R GIANTX). 토너먼트에 들어가기 전이면 치른 라운드는 그대로 두고, 아직 한 경기도 안 치른 라운드부터 추첨으로 짠다
  adopt(e: any, l: any) {
    const C = this.CFG[e.base]; if (!C || this.st()[e.id]) return false;
    const sw = new Set(Array.from({ length: C.rounds }, (_: any, i: any) => C.tab(i + 1)));
    if (l.some((m: any) => Season.rec(m) && !sw.has(m.tab || ''))) return false;   // 토너먼트까지 치렀으면 예전 대진표 그대로
    const rounds: any[] = [];
    for (let r = 1; r <= C.rounds; r++) {
      const ms = Season.byTime(l.filter((m: any) => m.tab === C.tab(r) && !m.dead && m.t1 && m.t2));
      if (!ms.some((m: any) => Season.rec(m))) break;
      rounds.push({ pools: [{ key: r + '라운드 (예전 대진표)', why: '', steps: [], pairs: ms.map((m: any) => Season.pair(m)) }], pairs: ms.map((m: any) => Season.pair(m)), mid: ms.map((m: any) => m.id), date: $.Clock.today() });
    }
    if (!rounds.length) return false;
    const seeds = Object.fromEntries((this.entrants(e) || []).map((t: any) => [t.id, t]));
    const ids = [...new Set([...rounds.flatMap((rd: any) => rd.pairs.flat()), ...Object.keys(seeds)])].filter(Boolean);   // 1라운드에 비어 있던 자리가 있어도 모든 팀이 들어가게
    this.st()[e.id] = { teams: ids.map((id: any) => seeds[id] || { id, seed: 0, lg: this.lg(id) }), rounds };
    return true;
  },
  // ---------- Season.process 에서 부른다 ----------
  process(e: any, l: any) {
    const C = this.CFG[e.base], S = (this.st()[e.id] ||= { rounds: [] }); let ch = false;
    if (!S.teams) { const today = $.Clock.today(), open = [e.pub, $.Store.addDays(e.start, -7)].filter(Boolean).sort().pop(); if (today < open) return false;   // 일정 발표 뒤, 시작 일주일 전부터 (다음 해 대회를 미리 추첨하지 않게)
      const t = this.entrants(e); if (!t) return false; S.teams = t; }
    // 예전 저장: 대진에는 있는데 참가팀 목록에 없는 팀을 채운다 (대시보드 'opp' 오류)
    S.rounds.forEach((rd: any) => (rd.pairs || []).flat().forEach((id: any) => { if (id && !S.teams.some((t: any) => t.id === id)) { S.teams.push({ id, seed: 0, lg: this.lg(id) }); ch = true; } }));
    const b = Season.brk(), ids = S.teams.map((t: any) => t.id); if (JSON.stringify(b[e.id]) !== JSON.stringify(ids)) { b[e.id] = ids; ch = true; }
    for (let r = 1; r <= C.rounds; r++) {
      const slots = Season.byTime(l.filter((m: any) => m.tab === C.tab(r) && !m.dead));
      if (!S.rounds[r - 1]) {
        if (r > 1 && !S.rounds[r - 2]) break;
        if (r > 1 && !(S.rounds[r - 2].mid || []).every((id: any) => { const m = l.find((x: any) => x.id === id); return m && Season.rec(m); })) break;
        const d = this.drawRound(e, S, r), pairs = d.pools.flatMap((p: any) => p.pairs || []);
        if (!pairs.length) break;
        S.rounds[r - 1] = { pools: d.pools.map((p: any) => ({ key: p.key, why: p.why, steps: p.steps || [], pairs: p.pairs || [] })), pairs, date: $.Clock.today() };
        this.notify(e, r);
      }
      const rd = S.rounds[r - 1];
      if (!rd.mid) {   // 경기 자리 배정: 월즈는 진출 · 탈락전(2승 · 2패 묶음)을 Bo3 자리에
        const R = this.records(e, { teams: S.teams, rounds: S.rounds.slice(0, r - 1) }), dec = ([a]: any) => e.base === 'worlds' && (R[a].w === C.W - 1 || R[a].l === C.L - 1);
        const free = slots.slice(), mid: any[] = [];
        rd.pairs.forEach((p: any) => { const want = dec(p) ? 3 : 1, k = e.base === 'worlds' ? free.findIndex((m: any) => m.bo === want) : 0, m = free.splice(k >= 0 ? k : 0, 1)[0]; mid.push(m ? m.id : null); });
        rd.mid = mid;
      }
      rd.pairs.forEach(([a, c]: any, k: any) => { const m = l.find((x: any) => x.id === rd.mid[k]); if (m && !Season.rec(m) && (m.t1 !== a || m.t2 !== c)) { m.t1 = a; m.t2 = c; ch = true; } });
    }
    if (this.ko(e, S, l)) ch = true;
    return ch;
  },
  done(e: any, S: any, l: any) { const C = this.CFG[e.base]; return S.rounds.length === C.rounds && S.rounds.every((rd: any) => (rd.mid || []).every((id: any) => { const m = l.find((x: any) => x.id === id); return m && Season.rec(m); })); },
  set(m: any, a: any, b: any) { if (!m || Season.rec(m) || !a || !b) return false; if (m.t1 !== a || m.t2 !== b) { m.t1 = a; m.t2 = b; return true; } return false; },
  // 스위스 뒤 토너먼트
  ko(e: any, S: any, l: any) {
    if (!this.done(e, S, l)) return false;
    const R = this.records(e, S), C = this.CFG[e.base], sw = new Set(Array.from({ length: C.rounds }, (_: any, i: any) => C.tab(i + 1))), ko = Season.byTime(l.filter((m: any) => !m.dead && !sw.has(m.tab || '')));   // 스위스 라운드 탭만 뺀다 ('Playoffs Round 1'은 토너먼트)
    let ch = false;
    if (C.ko === 'worlds') {
      if (!S.qf) {
        const q = S.teams.map((t: any) => t.id).filter((id: any) => R[id].w >= C.W), x30 = q.filter((id: any) => R[id].l === 0), x32 = q.filter((id: any) => R[id].l === 2), x31 = q.filter((id: any) => R[id].l === 1), rng = this.rng(e.id + ':qf');
        const lowPool = [...x32, ...x31.slice()].slice(0, x30.length), m1 = this.match(x30, (a: any, b: any) => this.lg(a) === this.lg(b), rng, x32.length >= x30.length ? x32 : lowPool) || this.match(x30, () => false, rng, x32.length >= x30.length ? x32 : lowPool);
        const used = new Set(m1.pairs.flat()), rest = q.filter((id: any) => !used.has(id)), m2 = this.match(rest, (a: any, b: any) => this.lg(a) === this.lg(b), rng) || this.match(rest, () => false, rng);
        const P = [m1.pairs[0], m2.pairs[0], m1.pairs[1], m2.pairs[1]].filter(Boolean);   // 두 3-0 팀은 다른 쪽 대진 (8강 0 · 1 → 4강 0, 8강 2 · 3 → 4강 1)
        S.qf = { pairs: P, pools: [{ key: '8강 (3-0 vs 3-2)', why: '같은 리그', steps: m1.steps, pairs: m1.pairs }, { key: '8강 (나머지)', why: '같은 리그', steps: m2.steps, pairs: m2.pairs }] };
        this.notify(e, 'qf');
      }
      const qf = ko.filter((m: any) => m.tab === 'Quarterfinals'), sf = ko.filter((m: any) => m.tab === 'Semifinals'), fi = ko.filter((m: any) => m.tab === 'Finals');
      S.qf.pairs.forEach((p: any, k: any) => { if (this.set(qf[k], p[0], p[1])) ch = true; });
      const w = (m: any) => m && Season.rec(m) ? Season.winner(m) : null;
      if (this.set(sf[0], w(qf[0]), w(qf[1]))) ch = true; if (this.set(sf[1], w(qf[2]), w(qf[3]))) ch = true;
      if (this.set(fi[0], w(sf[0]), w(sf[1]))) ch = true;
      return ch;
    }
    // LCS Lock-In
    const ids = S.teams.map((t: any) => t.id), gd = (a: any, b: any) => R[b].gd - R[a].gd || Season.pw(b) - Season.pw(a);
    const t30 = ids.filter((id: any) => R[id].w === 3), t21 = ids.filter((id: any) => R[id].w === 2).sort(gd), t12 = ids.filter((id: any) => R[id].w === 1).sort(gd);
    const lc = ko.find((m: any) => m.tab === 'Last Chance'), po = ko.filter((m: any) => m.tab !== 'Last Chance'), w = (m: any) => m && Season.rec(m) ? Season.winner(m) : null, lo = (m: any) => m && Season.rec(m) ? Season.loser(m) : null;
    if (this.set(lc, t12[1], t12[2])) ch = true;
    const s1 = t30[0], s5 = t12[0], s6 = w(lc);
    if (!S.pick && s1) { const c = t21.slice().sort((a: any, b: any) => Season.pw(a) - Season.pw(b))[0]; S.pick = c; if (typeof $.Market !== 'undefined') $.Market.post(`[LCS Lock-In] ${this.T(s1)}, 1라운드 상대로 ${this.T(c)} 지목`, `스위스 3-0으로 1시드를 얻은 ${$.Sim.josa(this.T(s1), '이', '가')} 플레이오프 1라운드 상대로 ${$.Sim.josa(this.T(c), '을', '를')} 골랐습니다.`); }
    const oth = t21.filter((x: any) => x !== S.pick);
    if (this.set(po[0], s1, S.pick)) ch = true; if (this.set(po[1], oth[0], oth[1])) ch = true;
    if (this.set(po[2], lo(po[0]), s6)) ch = true; if (this.set(po[3], lo(po[1]), s5)) ch = true;
    if (this.set(po[4], w(po[0]), w(po[1]))) ch = true; if (this.set(po[5], w(po[2]), w(po[3]))) ch = true;
    if (this.set(po[6], lo(po[4]), w(po[5]))) ch = true; if (this.set(po[7], w(po[4]), w(po[6]))) ch = true;
    return ch;
  },
  // 추첨 소식: 우리 팀이 나가면 메시지, 아니면 뉴스
  notify(e: any, r: any) {
    const S = this.st()[e.id], mine = S.teams.some((t: any) => t.id === $.App.state.teamId), lab = r === 'qf' ? '8강 대진 추첨' : `${r}라운드 대진 추첨`;
    if (typeof $.Market !== 'undefined') $.Market.post(`[${this.CFG[e.base].name}] ${lab}`, `${e.label} ${lab} 결과가 나왔습니다.`);
    if (mine && typeof $.Inbox !== 'undefined') $.Inbox.push({ from: { name: '대회 사무국', role: 'media' }, subject: `${e.label} ${lab}`, link: 'match-swiss', body: `${lab}이 진행됐습니다. 추첨 화면에서 과정을 볼 수 있습니다.` });
  },
};

// ---------- js/kespa.js ----------
export const KeSPA: Dict = {
  st() { return ($.App.state.kespa ||= {}); },
  groups(e: any) {
    const S = this.st(); if (S[e.id]) return S[e.id];
    const open = [e.pub, $.Store.addDays(e.start, -7)].filter(Boolean).sort().pop(); if ($.Clock.today() < open) return null;
    const r = Season.leagueRank('LCK', e.year, e.start).slice(0, 10), A: any[] = [], B: any[] = [];
    r.forEach((id: any, i: any) => ([0, 3, 4, 7, 8].includes(i) ? A : B).push(id));
    if (A.length !== 5 || B.length !== 5) return null;
    return (S[e.id] = { A, B });
  },
  rank(L: any, rows: any) { return L.slice().sort((a: any, b: any) => rows[b].w - rows[a].w || rows[b].d - rows[a].d || Season.pw(b) - Season.pw(a)); },
  process(e: any, l: any) {
    const g = this.groups(e); if (!g) return false;
    let ch = false;
    const b = Season.brk(), ids = [...g.A, ...g.B]; if (JSON.stringify(b[e.id]) !== JSON.stringify(ids)) { b[e.id] = ids; ch = true; }
    const ms = Season.byTime(l.filter((m: any) => !m.dead)), grp = ms.filter((m: any) => /^Group/.test(m.tab || '')), ko = ms.filter((m: any) => !/^Group/.test(m.tab || ''));
    const set = (m: any, a: any, c: any) => { if (!m || Season.rec(m) || !a || !c) return; if (m.t1 !== a || m.t2 !== c) { m.t1 = a; m.t2 = c; ch = true; } };
    // 그룹: 교차 라운드로빈 (5라운드 × 5경기)
    const pairs: any[] = []; for (let k = 0; k < 5; k++) for (let i = 0; i < 5; i++) pairs.push([g.A[i], g.B[(i + k) % 5]]);
    grp.forEach((m: any, i: any) => { if (pairs[i]) set(m, pairs[i][0], pairs[i][1]); });
    if (!grp.length || !grp.every((m: any) => Season.rec(m))) return ch;
    const rows: Dict = {}; ids.forEach((id: any) => { rows[id] = { w: 0, d: 0 }; });
    grp.forEach((m: any) => { const r = Season.rec(m), w = Season.winner(m), lo = Season.loser(m); if (rows[w]) { rows[w].w++; rows[w].d += Math.abs(r.s1 - r.s2); } if (rows[lo]) rows[lo].d -= Math.abs(r.s1 - r.s2); });
    const A = this.rank(g.A, rows), B = this.rank(g.B, rows);
    g.rankA = A; g.rankB = B;
    const W = (m: any) => m && Season.rec(m) ? Season.winner(m) : null, L = (m: any) => m && Season.rec(m) ? Season.loser(m) : null, k = (i: any) => ko[i];
    set(k(0), A[3], B[3]); set(k(1), A[2], B[2]); set(k(2), A[1], B[1]); set(k(3), A[0], B[0]);           // 최종 예선 1라운드
    set(k(4), L(k(3)), W(k(2))); set(k(5), L(k(2)), W(k(1))); set(k(6), L(k(1)), W(k(0)));               // 2라운드
    set(k(7), L(k(4)), W(k(5))); set(k(8), L(k(5)), W(k(6)));                                             // 3라운드
    set(k(9), L(k(7)), W(k(8)));                                                                          // 4라운드
    set(k(10), W(k(7)), W(k(9)));                                                                         // 8강
    set(k(11), W(k(4)), W(k(10)));                                                                        // 4강
    set(k(12), W(k(3)), W(k(11)));                                                                        // 결승
    return ch;
  },
};

// ---------- js/lpl.js ----------
export const LPL: Dict = {
  st() { return ($.App.state.lplg ||= {}); },
  ev(base: any, Y: any) { return $.Schedule.events.find((x: any) => x.base === base && x.year === Y); },
  comps(e: any, pre: any) {   // 일정 템플릿 경기로 이어진 토큰 묶음 (그룹)
    const adj: Dict = {}; (e.slots || []).forEach((s: any) => { if (s.a && s.b && s.a.startsWith(pre) && s.b.startsWith(pre)) { (adj[s.a] ||= new Set()).add(s.b); (adj[s.b] ||= new Set()).add(s.a); } });
    const seen = new Set(), out: any[] = [];
    Object.keys(adj).forEach((t: any) => { if (seen.has(t)) return; const c: any[] = [], q = [t]; seen.add(t); while (q.length) { const u = q.pop(); c.push(u); adj[u].forEach((v: any) => { if (!seen.has(v)) { seen.add(v); q.push(v); } }); } out.push(c); });
    return out.sort((a: any, b: any) => b.length - a.length);
  },
  num: (t: any) => +String(t).split(':')[1]!,
  // 1스플릿 토큰 → 팀 (Schedule.buildSeason 이 부른다). 첫 해는 템플릿 그대로
  mapS1(e: any, Y: any) {
    if (typeof Season === 'undefined') return null;
    if (Y > $.Schedule.BASE + 1) { const gf = this.ev('lpl-gf', Y - 1); if (gf && !Season.done(gf.id) && !(this.st()[Y] || {}).s1) return null; }   // 전 시즌이 끝나야 그룹을 정한다 (그 전엔 임시 배치, 끝나면 일정을 다시 짠다)
    const G = this.groupsS1(Y); if (!G) return null;
    const cs = this.comps(e, 'T:'); if (cs.length !== 3 || cs[0].length !== 6) return null;
    const per = cs.slice(1).find((c: any) => c.includes('T:team-we') || c.includes('T:edward-gaming')) || cs[1], nir = cs.slice(1).find((c: any) => c !== per), m: Dict = {};
    [[cs[0], G.asc], [per, G.per], [nir, G.nir]].forEach(([toks, teams]: any) => toks.slice().sort().forEach((t: any, i: any) => { if (teams[i]) m[t] = teams[i]; }));
    return Object.keys(m).length === 14 ? m : null;
  },
  groupsS1(Y: any) {
    const S = (this.st()[Y] ||= {}); if (S.s1) return S.s1;
    const ids = $.App.db.teams.filter((t: any) => t.league === 'LPL').map((t: any) => t.id); if (ids.length !== 14) return null;
    const r = Season.leagueRank('LPL', Y - 1, `${Y - 1}-12-31`).filter((id: any) => ids.includes(id));
    return (S.s1 = { asc: r.slice(0, 6), per: r.slice(6, 10), nir: r.slice(10, 14) });
  },
  // 1스플릿 그룹 (일정에 실제로 배치된 경기에서 읽는다)
  s1(Y: any) {
    const S = (this.st()[Y] ||= {}); if (S.s1) return S.s1;
    const e = this.ev('lpl-s1', Y); if (!e) return null;
    const id = (t: any) => t.slice(2), ms = Season.evMatches(e.id), adj: Dict = {};
    ms.forEach((m: any) => { if (m.t1 && m.t2) { (adj[m.t1] ||= new Set()).add(m.t2); (adj[m.t2] ||= new Set()).add(m.t1); } });
    const seen = new Set(), cs: any[] = [];
    Object.keys(adj).forEach((t: any) => { if (seen.has(t)) return; const c: any[] = [], q = [t]; seen.add(t); while (q.length) { const u = q.pop(); c.push(u); adj[u].forEach((v: any) => { if (!seen.has(v)) { seen.add(v); q.push(v); } }); } cs.push(c); });
    cs.sort((a: any, b: any) => b.length - a.length); if (cs.length !== 3) return null;
    const per = cs.slice(1).find((c: any) => c.includes('team-we') || c.includes('edward-gaming')) || cs[1];
    return (S.s1 = { asc: cs[0], per, nir: cs.slice(1).find((c: any) => c !== per) });
  },
  // 그룹 순위 (그 정규 대회 경기만)
  rankIn(e: any, teams: any) {
    const rows: Dict = {}; teams.forEach((id: any) => { rows[id] = { id, w: 0, d: 0 }; });
    Season.evMatches(e.id).filter((m: any) => !m.dead).forEach((m: any) => { const r = Season.rec(m); if (!r) return; const w = Season.winner(m), l = Season.loser(m), d = Math.abs(r.s1 - r.s2); if (rows[w]) { rows[w].w++; rows[w].d += d; } if (rows[l]) rows[l].d -= d; });
    return teams.slice().sort((a: any, b: any) => rows[b].w - rows[a].w || rows[b].d - rows[a].d || Season.pw(b) - Season.pw(a));
  },
  // 2 · 3스플릿 그룹: 앞 플레이오프 결과로
  groups(Y: any, k: any) {
    const S = (this.st()[Y] ||= {}); if (S[k]) return S[k];
    const po = this.ev(k === 's2' ? 'lpl-s1po' : 'lpl-s2po', Y); if (!po || !Season.done(po.id)) return null;
    const ids = $.App.db.teams.filter((t: any) => t.league === 'LPL').map((t: any) => t.id), ranked = Season.ranking(po).filter((id: any) => ids.includes(id));
    if (k === 's2') { const rest = ids.filter((id: any) => !ranked.includes(id)).sort((a: any, b: any) => Season.pw(b) - Season.pw(a)); const all = [...ranked, ...rest]; return (S.s2 = { asc: all.slice(0, 8), nir: all.slice(8, 14) }); }
    // 3스플릿: 본선 8팀 어센드 · 플레이-인(첫 4경기) 패자 4팀 너바나
    const pi = Season.byTime(Season.evMatches(po.id).filter((m: any) => !m.dead)).slice(0, 4).map((m: any) => Season.loser(m)).filter(Boolean), ent = Season.brk()[po.id] || [];
    return (S.s3 = { asc: ranked.filter((id: any) => ent.includes(id) && !pi.includes(id)).slice(0, 8), nir: pi });
  },
  // 'S:n' 토큰용 순서 (Season.process 가 부른다): 템플릿 그룹 묶음마다 그 그룹 팀을 순위대로
  seeds(e: any) {
    const k = e.base === 'lpl-s2' ? 's2' : e.base === 'lpl-s3' ? 's3' : null; if (!k) return null;
    const G = this.groups(e.year, k); if (!G) return 'wait';
    const tplE = ($.Schedule.tpl.events || []).find((x: any) => x.id === e.base); if (!tplE) return null;
    const cs = this.comps(tplE, 'S:'); if (cs.length !== 2) return null;
    const out: any[] = []; [[cs[0], G.asc], [cs[1], G.nir]].forEach(([toks, teams]: any) => toks.slice().sort((a: any, b: any) => this.num(a) - this.num(b)).forEach((t: any, i: any) => { out[this.num(t) - 1] = teams[i]; }));
    return out;
  },
  // 플레이오프 시드 순서 (그룹별 정규시즌 순위)
  order(e: any) {
    const Y = e.year;
    if (e.base === 'lpl-s1po') { const R = this.ev('lpl-s1', Y), G = this.s1(Y); if (!R || !G || !Season.done(R.id)) return null; return [...this.rankIn(R, G.asc), ...this.rankIn(R, G.per), ...this.rankIn(R, G.nir).slice(0, 2)]; }
    if (e.base === 'lpl-s2po') { const R = this.ev('lpl-s2', Y), G = this.groups(Y, 's2'); if (!R || !G || !Season.done(R.id)) return null; return [...this.rankIn(R, G.asc), ...this.rankIn(R, G.nir).slice(0, 4)]; }
    if (e.base === 'lpl-gf') { const R = this.ev('lpl-s3', Y), G = this.groups(Y, 's3'); if (!R || !G || !Season.done(R.id)) return null; return [...this.rankIn(R, G.asc), ...this.rankIn(R, G.nir)]; }
    return null;
  },
  // 대진표 승자조 · 패자조 표시 (경기 시간순 번호 — process와 같은 순서). 대진 틀(BRACKETS)은 실제 LPL 기록 순서라 이 대진과 맞지 않는다
  //   1스플릿: 플레이-인 0·1 = 윗줄(지면 2라운드로) · 2·3 = 아랫줄(지면 탈락) · 4·5 = 플레이-인 2라운드(지면 탈락), 본선은 base 6부터
  LOW: { 'lpl-s1po': [2, 3, 4, 5, 12, 13, 14, 15, 17, 18], 'lpl-s2po': [10, 11, 12, 13, 15, 16] },
  // 1 · 2스플릿 플레이오프 (플레이-인 + 상대 지목 + 더블 엘리미네이션)
  process(e: any, l: any) {
    const O = this.order(e); if (!O) return false;
    const P = (($.App.state.lplpo ||= {})[e.id] ||= {}), ms = Season.byTime(l.filter((m: any) => !m.dead)), W = (m: any) => m && Season.rec(m) ? Season.winner(m) : null, L = (m: any) => m && Season.rec(m) ? Season.loser(m) : null;
    let ch = false; const set = (m: any, a: any, b: any) => { if (!m || Season.rec(m) || !a || !b) return; if (m.t1 !== a || m.t2 !== b) { m.t1 = a; m.t2 = b; ch = true; } };
    const b0 = Season.brk(); if (JSON.stringify(b0[e.id]) !== JSON.stringify(O)) { b0[e.id] = O; ch = true; }
    const R = (n: any) => O[n - 1]; let quals: any, base: any;
    if (e.base === 'lpl-s1po') {
      set(ms[0], R(5), R(8)); set(ms[1], R(6), R(7)); set(ms[2], R(9), R(12)); set(ms[3], R(10), R(11));
      const rem = [L(ms[0]), L(ms[1]), W(ms[2]), W(ms[3])];
      if (rem.every(Boolean)) { rem.sort((a: any, b: any) => O.indexOf(a) - O.indexOf(b)); set(ms[4], rem[0], rem[3]); set(ms[5], rem[1], rem[2]); }
      quals = [W(ms[0]), W(ms[1]), W(ms[4]), W(ms[5])]; base = 6;
    } else {
      set(ms[0], R(7), R(10)); set(ms[1], R(8), R(9)); set(ms[2], R(5), R(12)); set(ms[3], R(6), R(11));
      quals = [W(ms[0]), W(ms[1]), W(ms[2]), W(ms[3])]; base = 4;
    }
    // 상대 지목: 어센드 1~4위가 순서대로 남은 통과 팀 중 가장 약한 팀
    if (quals.every(Boolean) && !P.picks) {
      const left = quals.slice(), picks: any[] = [];
      [1, 2, 3, 4].forEach((s: any) => { left.sort((a: any, b: any) => Season.pw(a) - Season.pw(b)); picks.push(left.shift()); });
      P.picks = picks;
      if (typeof $.Market !== 'undefined') $.Market.post(`[LPL] ${e.label} 본선 상대 지목`, [1, 2, 3, 4].map((s: any, i: any) => `${Swiss.T(R(s))} → ${Swiss.T(picks[i])}`).join('\n'));
    }
    if (P.picks) {
      const c = P.picks, k = (i: any) => ms[base + i];
      set(k(0), R(1), c[0]); set(k(1), R(4), c[3]); set(k(2), R(2), c[1]); set(k(3), R(3), c[2]);   // 1·4번 시드 쪽, 2·3번 시드 쪽
      set(k(4), W(k(0)), W(k(1))); set(k(5), W(k(2)), W(k(3)));                                      // 승자조 2라운드
      set(k(6), L(k(0)), L(k(1))); set(k(7), L(k(2)), L(k(3)));                                      // 패자조 1라운드
      set(k(8), L(k(5)), W(k(6))); set(k(9), L(k(4)), W(k(7)));                                      // 패자조 2라운드
      set(k(10), W(k(4)), W(k(5))); set(k(11), W(k(8)), W(k(9)));                                    // 승자조 결승 · 패자조 3라운드
      set(k(12), L(k(10)), W(k(11))); set(k(13), W(k(10)), W(k(12)));                                // 패자조 결승 · 결승
    }
    return ch;
  },
};

// ---------- js/register.js ----------
export const Register: Dict = {
  st() { return ($.App.state.reg ||= {}); },
  // 등록 단위: 월즈 플레이-인과 본선은 한 번에
  key(e: any) { return `${e.year}:${/^worlds/.test(e.base) ? 'worlds' : e.base}`; },
  name(e: any) { return /^worlds/.test(e.base) ? `${e.year} 월드 챔피언십` : e.label; },
  needSub(e: any) { return /^worlds/.test(e.base); },
  // 우리 팀이 나가는 국제대회 (진출 확정)
  events() {
    // 판타지는 등록 없음: 내 팀 선수는 지금 주전 카드 5장뿐이라, 대회 중 카드를 바꾸면 등록한 선수가 팀에서 사라져 "미드 주전이 없어 경기에 나갈 수 없습니다"로 막혔다 (베타 제보)
    if (typeof $.Fantasy !== 'undefined' && $.Fantasy.on()) return [];
    const my = $.App.state.teamId, b = $.App.state.brk || {};
    return $.Schedule.events.filter((e: any) => e.league === 'INTL' && !e.past && (b[e.id] || []).includes(my) && $.Clock.today() <= e.end);
  },
  pending() { return this.events().filter((e: any) => !this.st()[this.key(e)]); },
  deadline(e: any) { const first = this.events().filter((x: any) => this.key(x) === this.key(e)).map((x: any) => x.start).sort()[0] || e.start; return $.Store.addDays(first, -1); },
  pool() { const t = $.Roster.team(); return [...t.players, ...(t.cl || [])].filter((p: any) => p.role !== 'COACH'); },
  // 자동 등록: 지금 주전 + 남은 선수 중 가장 높은 OVR 1명
  autoPick() {
    // 지정 주전 기준 (휴가 · 선수단 일정으로 오늘 빠진 주전도 주전으로 — 예전에는 휴가 중인 주전이 후보로 등록됐다)
    const t = $.Roster.team(), line = this.designated(t), starters: Dict = {};
    $.G.ROLES.forEach((r: any, i: any) => { if (line[i]) starters[r] = line[i].id; });
    const rest = this.pool().filter((p: any) => !Object.values(starters).includes(p.id)).sort((a: any, b: any) => (b.ovr || 0) - (a.ovr || 0));
    return { starters, subs: rest.slice(0, 1).map((p: any) => p.id) };
  },
  // 지금 진행 중인 국제대회의 등록 명단 (없으면 null)
  active() {
    const d = $.Clock.today(), e = this.events().find((x: any) => x.start <= d && d <= x.end);
    return e ? this.st()[this.key(e)] || null : null;
  },
  // ---------- AI 팀 등록 명단 ----------
  // AI 팀도 국제대회 동안은 등록한 선수만 뛴다: 대회 기간에 처음 경기를 볼 때 그날 주전 5명 + 후보 2명으로 등록해 둔다.
  //   예전에는 AI 팀은 등록 규칙이 없어, 대회 도중 선수가 빠지면 등록하지 않은 2군 · FA가 결승에 나왔다 (베타 제보)
  aiSt() { return ($.App.state.regAI ||= {}); },
  eventFor(t: any, d: any = $.Clock.today()) { const b = $.App.state.brk || {}; return ($.Schedule.events || []).find((e: any) => e.league === 'INTL' && e.start <= d && d <= e.end && (b[e.id] || []).includes(t.id)) || null; },
  forTeam(t: any) {
    if (t.id === $.App.state.teamId) return this.active();
    const e = this.eventFor(t); if (!e) return null;
    const S = (this.aiSt()[this.key(e)] ||= {});
    if (!S[t.id]) {
      const line = $.Draft.lineup(t, true), starters: Dict = {};
      $.G.ROLES.forEach((r: any, i: any) => { if (line[i]) starters[r] = line[i].id; });
      const used = new Set(Object.values(starters)), subs = [...t.players, ...(t.cl || [])].filter((p: any) => p.role !== 'COACH' && !used.has(p.id)).sort((a: any, b: any) => (b.ovr || 0) - (a.ovr || 0)).slice(0, 2).map((p: any) => p.id);
      S[t.id] = { starters, subs, auto: true };
    }
    return S[t.id];
  },
  // 등록 명단 → 경기 라인업: 등록 주전 (지금도 그 팀 소속일 때) → 같은 포지션 등록 후보. AI 팀은 그래도 비면 마지막 수단으로 대신 뛸 선수
  // 선수단 화면에서 정한 주전 (휴가 여부와 상관없이)
  designated(t: any) { return $.G.ROLES.map((r: any) => [...t.players].filter((p: any) => p.role === r).sort((a: any, b: any) => (a.sub - b.sub) || (b.ovr || 0) - (a.ovr || 0))[0] || null); },
  lineupOf(t: any, reg: any) {
    const mine = t.id === $.App.state.teamId, used = new Set(), D = mine ? this.designated(t) : [];
    const on = (id: any) => { const h = id && $.Player.find(id); return h && h.t.id === t.id && h.p.role !== 'COACH' ? h.p : null; };
    const inReg = (id: any) => Object.values(reg.starters || {}).includes(id) || (reg.subs || []).includes(id);
    return $.G.ROLES.map((r: any, i: any) => {
      // 우리 팀: 등록 명단 안에서는 선수단 화면의 주전이 먼저 뛴다 (후보로 등록된 주전도 선수단에서 주전으로 두면 출전)
      let p = mine && D[i] && inReg(D[i].id) ? on(D[i].id) : null;
      if (!p) p = on(reg.starters[r]);
      if (!p) p = (reg.subs || []).map(on).find((q: any) => q && q.role === r && !used.has(q.id)) || null;
      if (!p && !mine) p = $.Draft.standIn(t, r);
      if (p) used.add(p.id); return p;
    });
  },
  // 매일: 진출 확정 알림 · 마감일 자동 등록
  daily(today: any) {
    this.events().forEach((e: any) => {
      const k = this.key(e), dl = this.deadline(e);
      if (!this.st()[k] && $.Engine.once('regmsg:' + k)) $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${this.name(e)} 로스터 등록 (${$.Fmt.dayLabel(dl)}까지)`, priority: 'todo', link: 'match-register',
        body: `${this.name(e)} 진출이 확정됐습니다. ${$.Fmt.dayLabel(dl)}까지 출전 로스터를 등록해 주십시오.\n\n주전 5명과 후보를 등록합니다.${this.needSub(e) ? ' 월즈는 후보 1명 이상이 필수입니다.' : ''} 등록한 선수만 대회에 나갈 수 있습니다. 기한까지 등록하지 않으면 지금 주전으로 자동 등록합니다.` });
      if (!this.st()[k] && today >= dl) {
        const a = this.autoPick(); this.st()[k] = { ...a, auto: true };
        $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${this.name(e)} 로스터 자동 등록`, link: 'match-register', body: `기한까지 등록이 없어 지금 주전 5명${$.Sim.josa(a.subs.length ? '과 후보 1명' : '', '으로', '로')} 등록했습니다.${this.needSub(e) && !a.subs.length ? '\n\n후보가 없어 월즈 등록 요건(후보 1명)을 채우지 못했습니다. 2군에서 선수를 올리거나 영입하십시오.' : ''}` });
      }
    });
  },

  // ---------- 화면 ----------
  async render(el: any) {
    await Promise.all([$.Portal.ready, $.Results.load()]);
    const evs = this.events(), seen = new Set(), list = evs.filter((e: any) => { const k = this.key(e); if (seen.has(k)) return false; seen.add(k); return true; });
    if (!list.length) { el.innerHTML = `<div class="cr-page">${$.Career.head('국제대회 로스터 등록', '진출이 확정된 국제대회가 없습니다.')}</div>`; return; }
    const e = list.find((x: any) => x.id === this.cur) || list[0]; this.cur = e.id;
    const k = this.key(e), saved = this.st()[k], d = this.draftFor(k, saved), pool = this.pool(), locked = $.Clock.today() > this.deadline(e);
    const opt = (r: any) => pool.filter((p: any) => p.role === r).map((p: any) => `<option value="${p.id}" ${d.starters[r] === p.id ? 'selected' : ''}>${$.UI.esc(p.name)} · OVR ${p.ovr || '-'}${p.level === 'cl' ? ' (2군)' : ''}</option>`).join('');
    const subs = pool.filter((p: any) => !Object.values(d.starters).includes(p.id));
    const ok = $.G.ROLES.every((r: any) => d.starters[r]) && (!this.needSub(e) || d.subs.length >= 1) && d.subs.length <= 2;
    el.innerHTML = `
      <div class="cr-page">
        ${$.Career.head('국제대회 로스터 등록', `${$.UI.esc(this.name(e))} · 마감 ${$.Fmt.dayLabel(this.deadline(e))}${saved ? (saved.auto ? ' · 자동 등록됨' : ' · 등록 완료') : ''}. 주전 5명 + 후보 최대 2명${this.needSub(e) ? ' (월즈는 후보 1명 필수)' : ''}. 등록한 선수끼리는 마감 뒤에도 선수단 화면에서 주전을 바꾸면 그대로 출전합니다. 대회 기간에는 등록한 선수만 뛸 수 있습니다.`)}
        ${list.length > 1 ? `<div class="seg rg-ev">${list.map((x: any) => `<button class="${x === e ? 'on' : ''}" data-e="${x.id}">${$.UI.esc(this.name(x))}</button>`).join('')}</div>` : ''}
        <div class="cr-grid">
          <div class="card"><div class="card-head"><h3>주전</h3></div>
            ${$.G.ROLES.map((r: any) => `<label class="rg-row">${$.G.pos(r, true)}<select class="ch-sort rg-st" data-r="${r}" ${locked ? 'disabled' : ''}><option value="">— 선택 —</option>${opt(r)}</select></label>`).join('')}
          </div>
          <div class="card"><div class="card-head"><h3>후보 <small>${d.subs.length}명</small></h3></div>
            ${subs.map((p: any) => `<label class="rg-row rg-sub"><input type="checkbox" value="${p.id}" ${d.subs.includes(p.id) ? 'checked' : ''} ${locked ? 'disabled' : ''}>${$.G.face(p, 'pl-ph xs')}${$.G.ovr(p)}<b>${$.UI.esc(p.name)}</b>${$.G.pos(p.role)}${p.level === 'cl' ? '<small>2군</small>' : ''}</label>`).join('') || '<p class="ms-none">후보로 올릴 선수가 없습니다. 2군에서 올리거나 영입하세요.</p>'}
          </div>
        </div>
        <div class="card rg-foot"><span class="cr-dim">${ok ? '등록 요건을 채웠습니다.' : this.needSub(e) && !d.subs.length ? '월즈는 후보 1명 이상을 등록해야 합니다.' : '포지션마다 주전을 고르고, 후보는 2명까지입니다.'}</span>
          ${locked ? '<b>마감됨</b>' : `<button class="btn-ghost rg-auto">지금 주전으로 채우기</button><button class="btn-primary rg-save" ${ok ? '' : 'disabled'}>등록</button>`}</div>
      </div>`;
    const ev = $.$('.rg-ev', el); if (ev) ev.onclick = (x: any) => { const b = x.target.closest('button'); if (b) { this.cur = b.dataset.e; this.render(el); } };
    if (locked) return;
    $.$$('.rg-st', el).forEach((s: any) => s.onchange = () => { d.starters[s.dataset.r] = s.value || null; d.subs = d.subs.filter((id: any) => id !== s.value); this.render(el); });
    $.$$('.rg-sub input', el).forEach((c: any) => c.onchange = () => { d.subs = c.checked ? [...d.subs, c.value] : d.subs.filter((id: any) => id !== c.value); this.render(el); });
    $.$('.rg-auto', el).onclick = () => { Object.assign(d, JSON.parse(JSON.stringify(this.autoPick()))); this.render(el); };
    $.$('.rg-save', el).onclick = () => { this.st()[k] = { starters: { ...d.starters }, subs: [...d.subs] }; delete this._d[k]; $.UI.toast(`${this.name(e)} 로스터를 등록했습니다`); this.render(el); };
  },
  _d: {},
  draftFor(k: any, saved: any) { return (this._d[k] ||= JSON.parse(JSON.stringify(saved ? { starters: saved.starters, subs: saved.subs } : this.autoPick()))); },
};

// js/season.js 자리
export function install1() {
// Results 보강: 새 시즌 대회 이름 · 정규 시즌 목록
(() => {
  const load = $.Results.load.bind($.Results);
  $.Results.load = () => load().then(() => Season.inject());
  const ev = $.Results.ev.bind($.Results);
  $.Results.ev = (id: any) => ($.Results.meta.events || {})[id] || ($.Schedule.byEvent && $.Schedule.byEvent[id] ? { name: $.Schedule.byEvent[id].label, league: $.Schedule.byEvent[id].league, kind: $.Schedule.byEvent[id].kind } : ev(id));
  // 공식 순위 (0.4): 그룹으로 나뉜 정규 단계는 위 그룹 팀이 먼저 (그룹 안에서는 승 → 세트 득실)
  //   LCK 3·4라운드: 레전드 그룹(1·2라운드 1~5위)이 1~5위, 라이즈 그룹이 6~10위 — 성적은 1~4라운드 합산 (실제 규정)
  //   LPL 스플릿 1: 어센드 → 중위 → 너바나 그룹 / 스플릿 2 · 3: 상위 → 하위 그룹
  //   예전에는 그룹을 무시한 승수 순이라, 레전드 5위 팀이 승수가 적으면 10위로 잡혀 이사회 목표 · 대시보드 · 뉴스가 어긋났다 (베타 제보)
  $.Results.groups = (e: any) => {
    if (!e) return null;
    try {
      if (e.base === 'lck-r34') {
        const r12 = $.Schedule.events.find((x: any) => x.base === 'lck-r12' && x.year === e.year); if (!r12) return null;
        const leg = Season.standings(Season.evMatches(r12.id).filter((m: any) => !m.dead), e.league).slice(0, 5); if (leg.length < 5) return null;
        const all = $.App.db.teams.filter((t: any) => t.league === e.league).map((t: any) => t.id);
        return { stats: [r12.id, e.id], list: [['레전드 그룹', leg], ['라이즈 그룹', all.filter((id: any) => !leg.includes(id))]] };
      }
      if (typeof LPL !== 'undefined' && e.base === 'lpl-s1') { const G = LPL.s1(e.year); return G ? { stats: [e.id], list: [['어센드 그룹', G.asc], ['중위 그룹', G.per], ['너바나 그룹', G.nir]] } : null; }
      if (typeof LPL !== 'undefined' && (e.base === 'lpl-s2' || e.base === 'lpl-s3')) { const G = LPL.groups(e.year, e.base === 'lpl-s2' ? 's2' : 's3'); return G ? { stats: [e.id], list: [['상위 그룹', G.asc], ['하위 그룹', G.nir]] } : null; }
    } catch (x: any) { return null; }
    return null;
  };
  // ids가 그룹 단계 하나면(또는 '정규 시즌 종합'에 LCK 3·4라운드가 진행 중이면) 그룹 순서 · 그룹 표시(r.g), 아니면 예전 승수 순 그대로
  $.Results.officialTable = (league: any, ids: any) => {
    const evOf = (id: any) => $.Schedule.byEvent && $.Schedule.byEvent[id];
    const played = (id: any) => $.Results.list.some((m: any) => m.e === id && m.league === league);
    const gid = ids.length === 1 ? ids[0] : ids.filter((id: any) => played(id)).map(evOf).filter((e: any) => e && e.base === 'lck-r34').map((e: any) => e.id)[0];
    const G = gid && $.Results.groups(evOf(gid));
    if (!G) return $.Results.table(league, ids);
    const statIds = ids.length === 1 ? G.stats : [...new Set([...ids, ...G.stats])];
    const rows = $.Results.table(league, statIds), by = Object.fromEntries(rows.map((r: any) => [r.t.id, r])), out: any[] = [];
    G.list.forEach(([name, teams]: any) => teams.map((id: any) => by[id]).filter(Boolean).sort((a: any, b: any) => b.w - a.w || (b.sw - b.sl) - (a.sw - a.sl) || b.sw - a.sw).forEach((r: any) => out.push({ ...r, g: name })));
    rows.filter((r: any) => !out.some((x: any) => x.t.id === r.t.id)).forEach((r: any) => out.push(r));
    return out;
  };
  $.Results.rankOf = (league: any, id: any) => { const cur = $.Results.current(league), rows = $.Results.officialTable(league, cur.ids), i = rows.findIndex((r: any) => r.t.id === id); return { rank: i >= 0 ? i + 1 : rows.length || null, rows, cur, row: rows[i] || null }; };
  const reg = $.Results.regularEvents.bind($.Results);
  $.Results.regularEvents = (league: any) => {
    return Object.values($.Schedule.byEvent || {}).filter((e: any) => e.league === league && e.kind === 'regular' && e.year === $.Schedule.season()).sort((a: any, b: any) => a.start.localeCompare(b.start)).map((e: any) => e.id);
  };
})();

$.Engine.on((today: any) => { Season.process(today); });
}
// js/swiss.js 자리
export function install2() {
// ---------- 추첨 화면 (경기 > 스위스 추첨): 라운드를 고르면 추첨을 한 장면씩 다시 보여 준다 ----------
Object.assign(Swiss, {
  // 지금 볼 대회: 진행 중이거나 가장 최근에 추첨한 스위스 대회
  current() {
    const S = this.st(), evs = $.Schedule.events.filter((e: any) => this.CFG[e.base] && S[e.id] && S[e.id].rounds.length).sort((a: any, b: any) => b.start.localeCompare(a.start));
    return evs.find((e: any) => e.id === this.cur) || evs[0] || null;
  },
  logo(id: any, big?: any) { const t = $.Schedule.team(id); return t ? $.G.team(t, big ? 'sm' : 'xs') : ''; },
  render(el: any) {
    const e = this.current();
    if (!e) { el.innerHTML = `<div class="cr-page">${$.Career.head('스위스 추첨', '아직 추첨한 스위스 스테이지가 없습니다. 월즈 · LCS Lock-In이 시작되면 라운드마다 여기서 추첨을 볼 수 있습니다.')}</div>`; return; }
    const S = this.st()[e.id], R = this.records(e, S), list = [...S.rounds.map((rd: any, i: any) => ({ k: 'r' + (i + 1), lab: `${i + 1}라운드`, rd })), ...(S.qf ? [{ k: 'qf', lab: '8강', rd: S.qf }] : [])];
    const sel = list.find((x: any) => x.k === this.sel) || list[list.length - 1]; this.sel = sel.k;
    const evs = $.Schedule.events.filter((x: any) => this.CFG[x.base] && this.st()[x.id] && this.st()[x.id].rounds.length);
    el.innerHTML = `<div class="cr-page">
      ${$.Career.head(`${e.label} · 스위스 추첨`, '같은 전적끼리 추첨합니다. 이미 맞붙은 상대(1라운드는 같은 리그)가 뽑히면 무효로 하고 다시 뽑습니다.')}
      ${evs.length > 1 ? `<div class="seg sw-ev">${evs.map((x: any) => `<button class="${x === e ? 'on' : ''}" data-e="${x.id}">${$.UI.esc(x.label)}</button>`).join('')}</div>` : ''}
      <div class="sw-tabs">${list.map((x: any) => `<button class="${x === sel ? 'on' : ''}" data-k="${x.k}">${x.lab}</button>`).join('')}<button class="btn-ghost btn-sm sw-replay">↻ 다시 보기</button></div>
      <div class="sw-stage">${sel.rd.pools.map((p: any, i: any) => `<div class="card sw-pool" data-i="${i}"><div class="card-head"><h3>${$.UI.esc(/^\d/.test(p.key) ? p.key + ' 묶음' : p.key)}</h3><small>${p.pairs.length}경기</small></div>
        <div class="sw-pot"></div><div class="sw-msg"></div><div class="sw-pairs"></div></div>`).join('')}</div>
      <div class="card"><div class="card-head"><h3>전적</h3></div><div class="sw-rec">${S.teams.slice().sort((a: any, b: any) => (R[b.id].w - R[b.id].l) - (R[a.id].w - R[a.id].l) || R[b.id].w - R[a.id].w).map((t: any) => { const x = R[t.id], C = this.CFG[e.base], st = x.w >= C.W ? 'q' : x.l >= C.L ? 'x' : '';
        return `<span class="sw-r ${st}">${this.logo(t.id)}<b>${$.UI.esc(this.T(t.id))}</b><i>${x.w}-${x.l}</i></span>`; }).join('')}</div></div>
    </div>`;
    el.querySelectorAll('.sw-tabs [data-k]').forEach((b: any) => b.onclick = () => { this.sel = b.dataset.k; this.render(el); });
    el.querySelectorAll('.sw-ev [data-e]').forEach((b: any) => b.onclick = () => { this.cur = b.dataset.e; this.sel = null; this.render(el); });
    el.querySelector('.sw-replay').onclick = () => this.play(el, sel, e, true);
    const key = e.id + ':' + sel.k, seen = ($.App.state.swissSeen ||= {});
    this.play(el, sel, e, !seen[key]); seen[key] = 1;
  },
  // 연출: 묶음마다 남은 팀(항아리)에서 한 팀 → 상대를 뽑는다. 무효면 빨갛게 표시하고 되돌린다
  play(el: any, sel: any, e: any, anim: any) {
    clearTimeout(this._tm);
    const pools = [...el.querySelectorAll('.sw-pool')], q: any[] = [];
    sel.rd.pools.forEach((p: any, i: any) => {
      const box = pools[i], left = new Set(p.pairs.flat());
      const pot = () => { box.querySelector('.sw-pot').innerHTML = [...left].map((id: any) => `<span class="sw-ball">${this.logo(id)}${$.UI.esc(this.T(id))}</span>`).join('') || '<small class="cr-dim">추첨 끝</small>'; };
      box.querySelector('.sw-pairs').innerHTML = ''; box.querySelector('.sw-msg').innerHTML = ''; pot();
      p.steps.forEach((s: any) => {
        q.push(() => { box.querySelector('.sw-msg').innerHTML = `${this.logo(s.a, 1)} <b>${$.UI.esc(this.T(s.a))}</b> 추첨 …`; });
        q.push(() => {
          if (s.void) { box.querySelector('.sw-msg').innerHTML = `${this.logo(s.a, 1)} <b>${$.UI.esc(this.T(s.a))}</b> vs ${this.logo(s.b, 1)} <b>${$.UI.esc(this.T(s.b))}</b> <em class="sw-void">무효 — ${$.UI.esc(p.why || '이미 맞붙음')}, 다시 추첨</em>`; return; }
          left.delete(s.a); left.delete(s.b); pot();
          box.querySelector('.sw-msg').innerHTML = `${this.logo(s.a, 1)} <b>${$.UI.esc(this.T(s.a))}</b> vs ${this.logo(s.b, 1)} <b>${$.UI.esc(this.T(s.b))}</b> <em class="sw-ok">확정</em>`;
          box.querySelector('.sw-pairs').insertAdjacentHTML('beforeend', `<div class="sw-pair ${[s.a, s.b].includes($.App.state.teamId) ? 'me' : ''}">${this.logo(s.a)}<b>${$.UI.esc(this.T(s.a))}</b><span>vs</span><b>${$.UI.esc(this.T(s.b))}</b>${this.logo(s.b)}</div>`);
        });
      });
    });
    if (!anim) { q.forEach((f: any) => f()); return; }
    const run = (i: any) => { if (i >= q.length || !el.isConnected) return; q[i](); this._tm = setTimeout(() => run(i + 1), i % 2 ? 650 : 900); };
    run(0);
  },
} as Dict);
$.Views['match-swiss'] = (el: any) => Swiss.render(el);
}
// js/kespa.js 자리
export function install3() {

}
// js/lpl.js 자리
export function install4() {
// 전 시즌 그랜드 파이널이 끝나면 다음 1스플릿 일정을 그룹 기준으로 다시 짠다
$.Engine.on((today: any) => {
  try {
    if (!$.App.state.teamId || typeof $.Schedule === 'undefined' || !$.Schedule.events) return;
    const Y = +today.slice(0, 4) + 1, gf = LPL.ev('lpl-gf', Y - 1), s1 = LPL.ev('lpl-s1', Y);
    if (gf && s1 && Season.done(gf.id) && !(LPL.st()[Y] || {}).s1 && !Season.evMatches(s1.id).some((m: any) => Season.rec(m))) { $.Schedule.key = null; if ($.Schedule.ensure) $.Schedule.ensure(); }
  } catch (e: any) { console.error('[lpl]', e); }
});
}
// js/register.js 자리
export function install5() {
$.Views['match-register'] = (el: any) => Register.render(el);
$.Engine.on((today: any) => { if ($.App.state.teamId && !$.App.state.unemployed && $.Schedule.events) Register.daily(today); });
}
