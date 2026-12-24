// 뉴스 기사 (3.0.0 7단계): 옛 js/newsgen.js + newsgen2.js
//   한 벌로 편 것: NewsGen.weekly(주간 결산 + 메타 기사, 옛 newsgen2) · NewsGen.after(순위 기준 이변 · 다른 팀 리뷰, 옛 newsgen2 — 옛 판은 afterOld) · metaWeek는 NewsGen 안으로
//   그대로 감싸는 것: Season.recordSeries의 경기 뒤 기사 (라커룸 · 메타 기록 · 활동 기록과 같은 사슬이라 그 파일들을 옮길 때 한 벌로)
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { LeagueEvent, ScheduledMatch, MatchResult } from '../types/game';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['App', 'Champions', 'Clock', 'Draft', 'Engine', 'Fmt', 'G', 'Market', 'Match', 'PStats', 'Player', 'Results', 'Rivalry', 'Roster', 'Schedule', 'Season', 'Sim', 'Store'] as const;
import type { Dict } from '../engine/types';
import { flags, flatSeries } from './flags';
import { seriesAfter } from './season';
export function link(env: Env) { $ = env; flags.news = true; }

// ---------- js/newsgen.js ----------
export const NewsGen: Dict = {
  st() { return ($.App.state.ng ||= { done: {}, cap: {}, pwr: {} }); },
  once(key: string) { const D = this.st().done; if (D[key]) return false; D[key] = 1; return true; },
  cap(today: string, n: number = 2) { const C = this.st().cap; if ((C[today] || 0) >= n) return false; C[today] = (C[today] || 0) + 1; return true; },
  lg() { const t = $.Roster.team(); return t ? t.league : 'LCK'; },
  mine(e: LeagueEvent) { return e && (e.league === this.lg() || e.league === 'INTL'); },
  T(id: string) { return $.Schedule.team(id); },
  rec(m: ScheduledMatch) { return ($.App.state.season || {})[m.id]; },
  pw(id: string) { try { return $.Season.pw(id); } catch (e: any) { return 70; } },
  // 최근 경기 흐름: +n 연승 / -n 연패
  streak(id: string) { const L = $.Results.forTeam(id); let n = 0, s = 0; for (let i = L.length - 1; i >= 0; i--) { const w = $.Results.won(L[i], id) ? 1 : -1; if (!s) s = w; if (w !== s) break; n++; } return s * n; },
  keyPlayer(tid: string, Y: number) { if (typeof $.PStats === 'undefined') return null; return $.PStats.yearRows(Y).filter((r: any) => r.t && r.t.id === tid && r.g >= 3).sort((a: any, b: any) => b.rat - a.rat)[0] || null; },
  form(id: string) { return ($.Match.form(id) || []).join(''); },

  day(today: string) {
    if (!$.App.db || !$.Schedule.events || !$.App.state.teamId) return;
    const Y = $.Schedule.season(), evs = $.Schedule.events.filter((e) => e.year === Y && this.mine(e) && ['regular', 'playoffs', 'intl'].includes(e.kind));
    evs.forEach((e) => {
      if ($.Store.addDays(e.start, -3) === today && $.Schedule.released(e) && this.once('open:' + e.id)) this.opening(e);
      if (e.start === today && e.kind === 'regular' && e.league !== 'INTL' && this.once('pwr:' + e.id)) this.power(e);
      if (e.end < today && this.once('end:' + e.id)) this.ending(e);
    });
    if (new Date(today + 'T00:00:00Z').getUTCDay() === 1) { const e = evs.find((x) => x.kind === 'regular' && x.league === this.lg() && x.start < today && $.Store.addDays(x.end, 2) >= today); if (e && this.once('wk:' + today)) this.weekly(e, today); }
    const tm = $.Store.addDays(today, 1);
    $.Schedule.all.filter((m) => m.t1 && m.t2 && m.t.slice(0, 10) === tm && this.mine($.Schedule.eventOf(m))).forEach((m) => this.preview(m));
  },

  // ---------- 개막 프리뷰 ----------
  opening(e: LeagueEvent) {
    const ids = [...new Set($.Schedule.all.filter((m) => m.event === e.id).flatMap((m) => [m.t1, m.t2]).filter(Boolean))];
    if (!ids.length) { $.Market.post(`[개막] ${e.label} ${$.Fmt.dayLabel(e.start)} 개막`, `${$.Sim.josa(e.label, '이', '가')} 곧 시작됩니다. 진출팀은 앞 대회 결과가 나오면 확정됩니다.`, null); return; }
    const R = ids.map((id: string) => ({ t: this.T(id), v: this.pw(id) })).filter((x) => x.t).sort((a, b) => b.v - a.v);
    const fav = R.slice(0, 2), dark = R[Math.min(R.length - 1, 3 + Math.floor($.G.rand(e.id, 'dk') * 2))], my = R.find((x) => x.t.id === $.App.state.teamId);
    const body = [`${$.Sim.josa(e.label, '이', '가')} ${$.Fmt.dayLabel(e.start)} 막을 올립니다. ${ids.length}팀이 ${$.Fmt.dayLabel(e.end)}까지 경쟁합니다.`, '',
      `우승 후보: ${fav.map((x) => x.t.name).join(', ')}`, dark && !fav.includes(dark) ? `다크호스: ${dark.t.name}` : '',
      my ? `${my.t.short} 전망: 전력 ${R.indexOf(my) + 1}위권 — ${R.indexOf(my) < 2 ? '우승을 노릴 전력입니다.' : R.indexOf(my) < 5 ? '상위권 진입이 목표입니다.' : '반전이 필요한 시즌입니다.'}` : '',
      ...fav.map((x) => { const k = this.keyPlayer(x.t.id, e.year); return k ? `${x.t.short} 핵심: ${k.p.name}` : ''; })].filter(Boolean).join('\n');
    $.Market.post(`[개막] ${e.label} 개막 — 우승 후보 ${fav.map((x) => x.t.short).join(' · ')}`, body, null);
  },
  // ---------- 파워랭킹 (정규 시즌 시작일) ----------
  power(e: LeagueEvent) {
    const prev = this.st().pwr[e.league] || [], tb = $.Results.table(e.league, $.Results.mainEvents(e.league));
    const R = $.App.db.teams.filter((t) => t.league === e.league).map((t) => { const r = tb.find((x: any) => x.t.id === t.id); return { t, v: this.pw(t.id) + (r ? (r.w - r.l) * .3 : 0) + this.streak(t.id) * .15 }; }).sort((a, b) => b.v - a.v);
    this.st().pwr[e.league] = R.map((x) => x.t.id);
    const mv = (id: string) => { const i = prev.indexOf(id), j = R.findIndex((x) => x.t.id === id); return i < 0 ? '' : i > j ? ` ▲${i - j}` : i < j ? ` ▼${j - i}` : ' -'; };
    const note = (x: any) => { const s = this.streak(x.t.id); return s >= 3 ? `${s}연승 중` : s <= -3 ? `${-s}연패 중` : ''; };
    $.Market.post(`[파워랭킹] ${e.label} — 1위 ${R[0]!.t.short}, 2위 ${R[1]!.t.short}`, `${e.label} 개막에 맞춘 파워랭킹입니다.\n\n${R.map((x, i) => `${i + 1}. ${x.t.name}${mv(x.t.id)}${note(x) ? ' · ' + note(x) : ''}`).join('\n')}`, null);
  },
  // ---------- 주간 결산 (월요일) ----------
  // 최종: 주간 결산 날 메타 기사도 (옛 newsgen2)
  weekly(e: LeagueEvent, today: string) { NewsGen.weeklyBase(e, today); try { this.metaWeek(e, today); } catch (x: any) { console.warn('[news meta]', x); } },
  // 주간 메타: 이번 주 리그 경기에서 가장 많이 나온 챔피언 · 승률 (월요일, 주간 결산과 같이 · 옛 newsgen2)
  metaWeek(e: LeagueEvent, today: string) {
  const from = $.Store.addDays(today, -7), ms = $.Schedule.all.filter((m) => m.event === e.id && m.t.slice(0, 10) >= from && m.t.slice(0, 10) < today && this.rec(m)); if (ms.length < 3) return;
  const c: Dict = {}; let games = 0;
  ms.forEach((m) => (this.rec(m).games || []).forEach((g: any) => { const st = g.s || g.stats || []; if (st.length !== 10) return; games++; const wb = (g.teams || {}).B === g.win; st.forEach((x: (number | string)[], i: number) => { const r = (c[x[1]!] ||= { n: 0, w: 0 }); r.n++; if ((i < 5) === wb) r.w++; }); }));
  if (games < 4) return;
  const L = Object.entries(c).map(([id, r]) => ({ id, ...r, nm: Recap.cn(id) })).sort((a: any, b: any) => b.n - a.n), top = L.slice(0, 5), best = L.filter((x: any) => x.n >= 3).sort((a: any, b: any) => b.w / b.n - a.w / a.n)[0], worst = L.filter((x: any) => x.n >= 3).sort((a: any, b: any) => a.w / a.n - b.w / b.n)[0];
  const wk = $.G.tab(ms[ms.length - 1]!.tab), pc = (x: any) => Math.round(x.w / x.n * 100);
  $.Market.post(`[분석] ${e.league} ${wk} 메타 — 가장 많이 나온 챔피언은 ${top[0].nm}`, [`이번 주 ${games}세트에서 나온 챔피언을 정리했다.`, '', '많이 나온 챔피언', ...top.map((x: any, i) => `${i + 1}. ${x.nm} — ${x.n}회 · 승률 ${pc(x)}%`), '',
    best ? `가장 잘 이긴 챔피언: ${best.nm} (${best.n}회 ${pc(best)}%)` : '', worst && worst !== best ? `고전한 챔피언: ${worst.nm} (${worst.n}회 ${pc(worst)}%)` : ''].filter((x) => x !== '').join('\n'), null);
  },
  weeklyBase(e: LeagueEvent, today: string) {
    const from = $.Store.addDays(today, -7), ms = $.Schedule.all.filter((m) => m.event === e.id && m.t.slice(0, 10) >= from && m.t.slice(0, 10) < today && this.rec(m)); if (ms.length < 3) return;
    const tb = $.Results.table(e.league, [e.id]), lead = tb[0], pog: Dict = {};
    ms.forEach((m) => (this.rec(m).games || []).forEach((g: any) => { if (g.mvp) pog[g.mvp] = (pog[g.mvp] || 0) + 1; }));
    const best = Object.entries(pog).sort((a, b) => b[1] - a[1])[0], bp = best && $.Player.find(best[0]);
    const ups = ms.filter((m) => { const r = this.rec(m), w = r.w === 1 ? r.t1 : r.t2, l = r.w === 1 ? r.t2 : r.t1; return this.pw(l) - this.pw(w) >= 3; });
    const wk = $.G.tab(ms[ms.length - 1]!.tab);
    const lines = ms.map((m) => { const r = this.rec(m); return `${this.T(r.t1).short} ${r.s1}:${r.s2} ${this.T(r.t2).short}`; });
    const hot = tb.map((r: any) => ({ r, s: this.streak(r.t.id) })).sort((a: any, b: any) => b.s - a.s)[0];
    $.Market.post(`[주간 결산] ${e.league} ${wk} — ${lead ? `${lead.t.short} 선두` : ''}${bp ? `, 이번 주 POG ${bp.p.name}` : ''}`,
      [`${e.label} ${wk} 결산입니다.`, '', '이번 주 결과', ...lines, '', `순위: ${tb.slice(0, 4).map((r: any, i: number) => `${i + 1}위 ${r.t.short}(${r.w}-${r.l})`).join(' · ')}`,
        hot && hot.s >= 3 ? `상승세: ${hot.r.t.short} ${hot.s}연승` : '', bp ? `이번 주 POG: ${bp.p.name} (${bp.t.short}, ${best[1]}회)` : '', ups.length ? `이변: ${ups.map((m) => { const r = this.rec(m); return `${this.T(r.t1).short} ${r.s1}:${r.s2} ${this.T(r.t2).short}`; }).join(', ')}` : ''].filter((x) => x !== '').join('\n'), bp ? bp.p.id : null);
  },
  // ---------- 빅매치 · 결승 프리뷰 (전날) ----------
  preview(m: ScheduledMatch) {
    const e = $.Schedule.eventOf(m), rv = typeof $.Rivalry !== 'undefined' && $.Rivalry.ofMatch(m), fin = /^(Grand )?Finals?$/i.test(m.tab);
    const tb = e!.kind === 'regular' ? $.Results.table(e!.league, [e!.id]) : [], ri = (id: string) => tb.findIndex((r: any) => r.t.id === id);
    const top = tb.length >= 6 && ri(m.t1) >= 0 && ri(m.t1) < 3 && ri(m.t2) >= 0 && ri(m.t2) < 3;
    if (!rv && !fin && !top && !(e!.kind === 'playoffs' && /Round [34]/.test(m.tab))) return;
    if (!this.once('pv:' + m.id)) return;
    const a = this.T(m.t1), b = this.T(m.t2), h = $.Results.h2h(a.id, b.id), aw = h.filter((x: any) => $.Results.won(x, a.id)).length;
    const La = $.Draft.lineup(a), Lb = $.Draft.lineup(b);
    const mu = $.G.ROLES.map((r, i) => { const x = La[i], y = Lb[i]; if (!x || !y) return ''; const d = (x.ovr || 0) - (y.ovr || 0); return `${$.G.ROLE_KO[r]}: ${x.name} ${x.ovr} vs ${y.ovr} ${y.name}${Math.abs(d) >= 4 ? (d > 0 ? ` (${a.short} 우위)` : ` (${b.short} 우위)`) : ''}`; }).filter(Boolean);
    const ka = this.keyPlayer(a.id, e!.year), kb = this.keyPlayer(b.id, e!.year);
    const head = fin ? `[결승 프리뷰] ${a.short} vs ${b.short}, ${e!.short || e!.label} 우승컵의 주인은?` : `[프리뷰] ${rv ? rv.name + ' ' : ''}${a.short} vs ${b.short}${top ? ' — 상위권 맞대결' : ''}`;
    $.Market.post(head, [`내일 ${m.t.slice(11, 16)} ${e!.label} ${$.G.tab(m.tab)} · Bo${m.bo}`, '',
      `최근 5경기: ${a.short} ${this.form(a.id) || '-'} / ${b.short} ${this.form(b.id) || '-'}`, h.length ? `상대 전적: ${a.short} ${aw}승 ${h.length - aw}패` : '상대 전적: 첫 맞대결',
      tb.length && ri(a.id) >= 0 ? `순위: ${a.short} ${ri(a.id) + 1}위 · ${b.short} ${ri(b.id) + 1}위` : '', '', '포지션 맞대결', ...mu, '',
      ka || kb ? `주목할 선수: ${[ka, kb].filter(Boolean).map((k: any) => `${k.p.name}(평점 ${k.rat.toFixed(1)})`).join(' · ')}` : ''].filter((x) => x !== null).join('\n').replace(/\n{3,}/g, '\n\n'), null);
  },
  // ---------- 대회 종료: 최종 순위 · 국제대회 지역 성적 ----------
  ending(e: LeagueEvent) {
    if (e.kind === 'regular' && e.league !== 'INTL') {
      const tb = $.Results.table(e.league, [e.id]); if (tb.length < 4) return;
      $.Market.post(`[최종 순위] ${e.label} — 1위 ${tb[0].t.short}`, `${e.label} 일정이 모두 끝났습니다.\n\n${tb.map((r: any, i: number) => `${i + 1}. ${r.t.name} ${r.w}승 ${r.l}패 (세트 ${r.sw - r.sl > 0 ? '+' : ''}${r.sw - r.sl})`).join('\n')}`, null);
    } else if (e.kind === 'intl') {
      const ms = $.Schedule.all.filter((m) => m.event === e.id && this.rec(m)); if (!ms.length) return;
      const last: Dict = {}; ms.forEach((m) => { const r = this.rec(m); [r.t1, r.t2].forEach((id: string) => { last[id] = m; }); });
      const champ = ($.App.state.champs || {})[e.id], by: Dict = {};
      Object.entries(last).forEach(([id, m]) => { const t = this.T(id); if (!t) return; const stage = id === champ ? '우승' : $.G.tab(m.tab); (by[t.league] ||= []).push(`${t.short}(${stage})`); });
      $.Market.post(`[국제] ${e.label} 지역별 성적${champ ? ` — 우승 ${this.T(champ).short} (${this.T(champ).league})` : ''}`, Object.entries(by).map(([lg, l]) => `${lg}: ${l.join(', ')}`).join('\n'), null);
    }
  },
  // ---------- 경기 결과 직후: 이변 · 연승 · 연패 ----------
  // 최종: 경기 직후 — 이변 판단을 순위 기준으로, 크게 다룰 다른 팀 경기에는 리뷰 기사 (옛 newsgen2)
  after(m: ScheduledMatch) {
    const e = $.Schedule.eventOf(m); if (!this.mine(e)) return;
    const r = this.rec(m); if (!r) return;
    const my = $.App.state.teamId, mine = r.t1 === my || r.t2 === my, today = $.Clock.today(), up = Recap.upset(m, r);
    if (!mine) {
      if (up && this.cap(today)) Recap.post(m, '이변');
      else if (Recap.notable(m, r) && this.cap(today, 3)) Recap.post(m, '결과');
    } else if (up && this.cap(today)) {
      const s = Recap.story(m, r); $.Market.post(`[이변] ${up.w ? `${up.w}위 ` : ''}${s.W.short}, ${up.l ? `${up.l}위 ` : ''}${s.L.short} 잡았다 — ${s.W.short} ${s.ws}:${s.ls} ${s.L.short}`, `${e!.label}에서 이변이 일어났다. ${up.w ? `순위표 ${up.w}위 ${$.Sim.josa(s.W.short, '이', '가')} ${up.l}위 ${$.Sim.josa(s.L.short, '을', '를')}` : `전력상 열세로 평가받던 ${$.Sim.josa(s.W.name, '이', '가')} ${$.Sim.josa(s.L.name, '을', '를')}`} ${s.ws}:${$.Sim.josa(s.ls, '으로', '로')} 꺾었다.`, null);
    }
    [[r.w === 1 ? r.t1 : r.t2, 1], [r.w === 1 ? r.t2 : r.t1, -1]].forEach(([id, sg]) => {
      const s = this.streak(id), t = this.T(id); if (!t) return;
      if (sg > 0 && [5, 7, 10, 15].includes(s) && this.cap(today, 3)) $.Market.post(`[연승] ${t.short} ${s}연승 질주`, $.Market.say('ws' + id, [
        `${$.Sim.josa(t.name, '이', '가')} ${s}연승을 달리고 있다. 최근 경기력이면 당분간 막기 어려워 보인다.`,
        `누가 ${$.Sim.josa(t.short, '을', '를')} 멈출까. 어느새 ${s}연승, 다음 상대의 부담이 커졌다.`,
        `${t.name}의 기세가 식지 않는다. ${s}경기를 내리 이기며 분위기를 완전히 가져왔다.`,
        `${s}연승. ${$.Sim.josa(t.short, '은', '는')} 지는 법을 잊은 듯하다. 팬들의 기대도 함께 커지고 있다.`,
      ]), null);
      if (sg < 0 && [4, 6, 8].includes(-s) && this.cap(today, 3)) $.Market.post(`[연패] ${t.short} ${-s}연패 늪`, $.Market.say('ls' + id, [
        `${$.Sim.josa(t.name, '이', '가')} ${-s}연패에 빠졌다. 분위기 반전이 시급하다.`,
        `${t.name}의 부진이 길어지고 있다. 벌써 ${-s}경기째 승리가 없다.`,
        `${-s}연패. ${$.Sim.josa(t.short, '은', '는')} 어디서부터 풀어야 할지 고민이 깊다. 팬들의 한숨도 늘었다.`,
        `또 졌다. ${$.Sim.josa(t.name, '이', '가')} ${-s}연패로 내려앉으며 순위 싸움에서 밀리고 있다.`,
      ]) + (id === my || -s < 6 ? '' : ' 감독 교체설까지 흘러나온다.'), null);
    });
  },
};

// ---------- js/newsgen2.js ----------
export const Recap: Dict = {
  T(id: string) { return $.Schedule.team(id); },
  cn(c: string) { return ($.Champions.byId[c] || {}).name || c; },
  P(id: string) { const h = $.Player.find(id); return h ? h.p : null; },
  pick(seed: string, arr: string[]) { return arr[Math.floor($.G.rand(seed, 'rc') * arr.length) % arr.length]; },
  streak(id: string) { try { const L = $.Results.forTeam(id); let n = 0, s = 0; for (let i = L.length - 1; i >= 0; i--) { const w = $.Results.won(L[i], id) ? 1 : -1; if (!s) s = w; if (w !== s) break; n++; } return s * n; } catch (e: any) { return 0; } },
  // 이 경기 직전까지의 연패 (방금 경기를 뺀 흐름)
  prevStreak(id: string) { try { const L = $.Results.forTeam(id).slice(0, -1); let n = 0, s = 0; for (let i = L.length - 1; i >= 0; i--) { const w = $.Results.won(L[i], id) ? 1 : -1; if (!s) s = w; if (w !== s) break; n++; } return s * n; } catch (e: any) { return 0; } },
  // 세트 하나 요약: 이긴 팀, 시간, 킬, POG
  game(g: any, i: number) {
    const st = g.s || g.stats || [], mvp = st.find((r: (number | string)[]) => r[0] === g.mvp), w = this.T(g.win), side = (g.teams || {}).B === g.win ? 'B' : 'R', k = g.k || g.kills || {};
    const kw = k[side] ?? 0, kl = k[side === 'B' ? 'R' : 'B'] ?? 0, min = Math.round((g.t || 0) / 60);
    return { n: i + 1, w, min, kw, kl, mvp: mvp ? { name: mvp[6] || (this.P(mvp[0]) || {}).name || '', c: this.cn(mvp[1]), kda: `${mvp[2]}/${mvp[3]}/${mvp[4]}`, k: mvp[2], d: mvp[3], a: mvp[4] } : null };
  },
  // 시리즈 POG: 이긴 팀 선수 중에서만 (이긴 세트 POG 횟수 → 시리즈 KDA 순). 진 팀이 딴 세트의 POG가 시리즈 POG로 나오던 문제 (베타 제보: DK 피터가 T1 POG)
  pogOf(r: MatchResult, wId: string) {
    const gs = r.games || [], c: Dict = {}; gs.forEach((g) => { if (g.mvp && g.win === wId) c[g.mvp] = (c[g.mvp] || 0) + 1; });
    const sc = (id: string) => gs.reduce((a: number, g) => { const x = (g.s || g.stats || []).find((y: (number | string)[]) => y[0] === id); return a + (x ? x[2] + x[4] * .6 - x[3] : 0); }, 0);
    let ids = Object.keys(c);
    if (!ids.length) { const side = (g: any) => ((g.teams || {}).B === wId ? 0 : 5); const st0 = gs.find((g) => (g.s || g.stats || []).length === 10 && g.win === wId); ids = st0 ? (st0.s || st0.stats).slice(side(st0), side(st0) + 5).map((x) => x[0]) : []; }
    return ids.sort((a, b) => (c[b] || 0) - (c[a] || 0) || sc(b) - sc(a))[0] || null;
  },
  final(m: ScheduledMatch) { return /^(grand )?finals?$/i.test((m && m.tab) || ''); },
  story(m: ScheduledMatch, r: MatchResult) {
    const wId = r.w === 1 ? r.t1 : r.t2, lId = r.w === 1 ? r.t2 : r.t1, W = this.T(wId), L = this.T(lId), ws = Math.max(r.s1, r.s2), ls = Math.min(r.s1, r.s2);
    const G0 = (r.games || []).map((g, i: number) => this.game(g, i)), first = r.games && r.games[0];
    const pogId = this.pogOf(r, wId), pogRows = pogId ? (r.games || []).flatMap((g) => (g.s || g.stats || []).filter((x: (number | string)[]) => x[0] === pogId)) : [];
    const pog = pogRows.length ? { id: pogId, name: pogRows[0]![6] || (this.P(pogId) || {}).name, c: this.cn(pogRows[0]![1]), k: pogRows.reduce((a: any, x) => a + x[2], 0), d: pogRows.reduce((a: any, x) => a + x[3], 0), a: pogRows.reduce((a: any, x) => a + x[4], 0) } : null;
    const rv = typeof $.Rivalry !== 'undefined' && $.Rivalry.ofMatch(m);
    const prevL = this.prevStreak(wId), cur = this.streak(wId);
    // 역전: 처음 몇 세트를 연달아 내줬나 (down) · 그 뒤 내리 이겼나 (straight) — 패패승승승을 '1세트 내주고'라고 쓰던 문제 (베타 제보)
    const GW = (r.games || []).map((g) => g.win); let down = 0; while (down < GW.length && GW[down] === lId) down++;
    const straight = down > 0 && GW.slice(down).every((x: string) => x === wId);
    return { W, L, ws, ls, G: G0, pog, rv, down, straight, comeback: ws >= 2 && first && first.win === lId, sweep: ls === 0 && ws >= 2, full: ws + ls === (m.bo || 1) && m.bo > 1, endL: prevL <= -3 ? -prevL : 0, runW: cur >= 4 ? cur : 0, e: $.Schedule.eventOf(m), fin: this.final(m) };
  },
  title(m: ScheduledMatch, s: any, tag: string = '결과') {
    const sc = `${s.W.short} ${s.ws}:${s.ls} ${s.L.short}`, pogBig = s.pog && s.pog.d === 0 && s.pog.k + s.pog.a >= 10;
    if (s.fin) return s.comeback ? `[${tag}] ${s.W.short}, ${s.down}세트 먼저 내주고 뒤집어 우승! — ${sc}` : s.sweep ? `[${tag}] ${s.W.short}, ${s.L.short} ${s.ws}:0 완파하고 우승 — ${sc}` : s.full ? `[${tag}] 풀세트 결승 끝에 ${s.W.short} 우승 — ${sc}` : `[${tag}] ${s.W.short} 우승! 결승에서 ${s.L.short} 꺾었다 — ${sc}`;
    if (s.comeback) return s.down >= 2 && s.straight ? `[${tag}] ${s.W.short} 패패승승승 리버스 스윕! 0:${s.down}에서 ${s.L.short} 꺾었다 — ${sc}` : `[${tag}] ${s.W.short} 역전승! ${s.down}세트 먼저 내주고 ${s.L.short} 꺾었다 — ${sc}`;
    if (s.endL) return `[${tag}] ${s.W.short}, ${s.endL}연패 끊었다 — ${sc}`;
    if (s.rv && !s.full) return `[${tag}] ${s.rv.name}, 웃은 쪽은 ${s.W.short} — ${sc}`;
    if (pogBig) return `[${tag}] '${s.pog.name}' ${s.pog.c} 노데스 원맨쇼 — ${sc}`;
    if (s.full) return `[${tag}] 풀세트 혈투 끝에 ${s.W.short} 웃었다 — ${sc}`;
    if (s.runW) return `[${tag}] ${s.W.short} ${s.runW}연승 행진 — ${sc}`;
    if (s.sweep) return `[${tag}] ${s.W.short}, ${s.L.short}에 ${s.ws}:0 완승 — ${sc}`;
    return `[${tag}] ${sc}${s.rv ? ` · ${s.rv.name}` : ''}`;
  },
  // 인터뷰: POG(이긴 팀)와 진 팀 감독 한마디. 같은 경기는 늘 같은 문장
  quotes(m: ScheduledMatch, s: any) {
    const seed = m.id, out: any[] = [];
    if (s.pog) {
      const pool = s.fin ? ['우승이라니 아직 실감이 안 나요. 같이 고생한 팀원들, 응원해 주신 팬분들께 정말 감사합니다.', '이 트로피 하나 보고 1년을 달려왔어요. 오늘은 마음껏 기뻐하겠습니다.', s.comeback ? '먼저 지고 나서도 아무도 포기하지 않았어요. 그래서 우승할 수 있었던 것 같아요.' : '결승이라 긴장됐는데, 하던 대로 하자고 했던 게 통했습니다.']
        : s.comeback ? (s.down >= 2 ? ['0:2가 됐을 때 다들 아무 말도 안 했어요. 한 세트만 따자고 했는데 그게 세 세트가 됐네요.', '벼랑 끝이라 오히려 편하게 했던 것 같아요. 뒤집어서 정말 기쁩니다.'] : [`${s.down}세트 지고 나서 다들 말없이 리플레이만 봤어요. 그게 오히려 약이 됐습니다.`, '지고 시작해서 더 집중했던 것 같아요. 뒤집어서 기분이 두 배로 좋네요.'])
        : s.full ? ['마지막 세트는 손이 떨릴 정도였어요. 팀원들 믿고 했습니다.', '풀세트까지 갈 줄은 몰랐는데, 끝까지 버틴 게 컸습니다.']
        : s.sweep ? [`${$.Sim.josa(s.pog.c, '은', '는')} 연습 때부터 자신 있던 카드라 편하게 했습니다.`, '준비한 게 그대로 나와서 쉽게 풀렸어요. 다음 경기도 이렇게 하겠습니다.']
        : ['팀원들이 판을 잘 깔아줘서 저는 숟가락만 얹었어요.', `${$.Sim.josa(s.L.short, '이', '가')} 강한 팀이라 많이 준비했습니다. 결과가 따라와서 다행이에요.`, '아직 고칠 게 많아요. 오늘은 이긴 것만 챙겨 가겠습니다.'];
      out.push(`"${this.pick(seed + 'q1', pool)}" — ${s.pog.name} (${s.W.short}, POG)`);
    }
    const lc = (s.L.staff || [])[0], lcName = lc && lc.name ? `${lc.name} 감독` : `${s.L.short} 감독`;
    const lp = s.fin ? ['결승까지 와 준 선수들이 자랑스럽다. 마지막 한 걸음이 모자랐다.', '준우승이 가장 아프다. 이 기분 잊지 않고 다시 이 자리로 돌아오겠다.'] : s.ls === 0 ? ['준비한 게 하나도 안 나왔다. 선수들보다 내 책임이 크다.', '밴픽부터 밀렸다. 돌아가서 처음부터 다시 보겠다.'] : ['한 끗이 모자랐다. 그래도 경기력은 올라오고 있다.', '마지막 한타 판단이 아쉽다. 다음엔 그 장면을 이기겠다.'];
    out.push(`"${this.pick(seed + 'q2', lp)}" — ${lcName} (${s.L.short})`);
    return out;
  },
  body(m: ScheduledMatch, s: any) {
    const e = s.e, tab = $.G.tab ? $.G.tab(m.tab) : m.tab, lead: any[] = [];
    lead.push(`${e ? e.label + ' ' : ''}${tab || ''}에서 ${$.Sim.josa(s.W.name, '이', '가')} ${$.Sim.josa(s.L.name, '을', '를')} ${s.ws}:${$.Sim.josa(s.ls, '으로', '로')} ${s.ls ? '꺾었다' : '완파했다'}.`.replace(/\s+에서/, '에서'));
    if (s.fin) lead.push(`${$.Sim.josa(s.W.short, '은', '는')} 이 승리로 ${e ? e.label + ' ' : ''}우승을 차지했다.`);
    if (s.comeback) lead.push(s.straight ? `${s.down}세트를 먼저 내준 뒤 내리 ${s.ws}세트를 따내는 ${s.down >= 2 ? '리버스 스윕' : '역전승'}이었다.` : `${s.down}세트를 먼저 내줬지만 끝내 승부를 뒤집었다.`);
    else if (s.full) lead.push('마지막 세트까지 가는 접전이었다.');
    if (s.endL) lead.push(`${$.Sim.josa(s.W.short, '은', '는')} 이 승리로 ${s.endL}연패에서 벗어났다.`);
    else if (s.runW) lead.push(`${$.Sim.josa(s.W.short, '은', '는')} ${s.runW}연승을 달렸다.`);
    if (s.rv) lead.push(`라이벌전 '${s.rv.name}'의 이번 승자는 ${s.W.short}다.`);
    const sets = s.G.map((g: any) => `${g.n}세트 — ${g.w ? g.w.short : ''} 승 · ${g.min}분 · 킬 ${g.kw}:${g.kl}${g.mvp ? ` · POG ${g.mvp.name} (${g.mvp.c} ${g.mvp.kda})` : ''}`);
    const out = [lead.join(' '), '', ...sets];
    if (s.pog) out.push('', `시리즈 POG는 ${s.pog.name}. ${s.pog.c} 등으로 합계 ${s.pog.k}킬 ${s.pog.d}데스 ${s.pog.a}어시스트를 기록했다.`);
    if (e && e.kind === 'regular') { try { const tb = $.Results.table(e.league, [e.id]), iw = tb.findIndex((x: any) => x.t.id === s.W.id), il = tb.findIndex((x: any) => x.t.id === s.L.id); if (iw >= 0 && il >= 0) out.push(`이 경기로 ${$.Sim.josa(s.W.short, '은', '는')} ${tb[iw].w}승 ${tb[iw].l}패(${iw + 1}위), ${$.Sim.josa(s.L.short, '은', '는')} ${tb[il].w}승 ${tb[il].l}패(${il + 1}위)가 됐다.`); } catch (x: any) {} }
    out.push('', ...this.quotes(m, s));
    return out.join('\n');
  },
  // 정규 시즌이 몇 경기 지났으면 순위로, 아니면 전력으로 이변을 판단한다
  upset(m: ScheduledMatch, r: MatchResult) {
    const e = $.Schedule.eventOf(m), wId = r.w === 1 ? r.t1 : r.t2, lId = r.w === 1 ? r.t2 : r.t1;
    if (e && e.kind === 'regular') { try { const tb = $.Results.table(e.league, [e.id]), iw = tb.findIndex((x: any) => x.t.id === wId), il = tb.findIndex((x: any) => x.t.id === lId), gp = tb[iw] ? tb[iw].w + tb[iw].l : 0;
      if (gp >= 4 && iw >= 0 && il >= 0) return iw - il >= 4 ? { w: iw + 1, l: il + 1 } : null; } catch (x: any) {} }
    return NewsGen.pw(lId) - NewsGen.pw(wId) >= 3.5 ? {} : null;
  },
  // 크게 다룰 경기: 우리 경기 · 라이벌전 · 결승 · 상위권 맞대결 · 이변
  notable(m: ScheduledMatch, r: MatchResult) {
    const e = $.Schedule.eventOf(m); if (!e) return false;
    if (typeof $.Rivalry !== 'undefined' && $.Rivalry.ofMatch(m)) return true;
    if (/Final/i.test(m.tab || '') || e.kind === 'playoffs' || e.kind === 'intl') return true;
    try { const tb = $.Results.table(e.league, [e.id]), i1 = tb.findIndex((x: any) => x.t.id === r.t1), i2 = tb.findIndex((x: any) => x.t.id === r.t2); if (tb.length >= 6 && i1 >= 0 && i1 < 3 && i2 >= 0 && i2 < 3) return true; } catch (x: any) {}
    return !!this.upset(m, r);
  },
  post(m: ScheduledMatch, tag: string) { const r = ($.App.state.season || {})[m.id]; if (!r) return; const s = this.story(m, r); $.Market.post(this.title(m, s, tag), this.body(m, s), s.pog ? s.pog.id : null); },
};

// js/newsgen.js 자리
export function install1() {
$.Engine.on((today: string) => { try { NewsGen.day(today); } catch (e: any) { console.warn('[newsgen]', e); } });
if (flatSeries()) seriesAfter.news = (m: ScheduledMatch) => NewsGen.after(m);   // 시즌 모듈의 recordSeries에서 (season.ts)
else (() => { const rec = $.Season.recordSeries.bind($.Season); $.Season.recordSeries = (id: any, series: any) => { const had = !!($.App.state.season || {})[id]; rec(id, series); if (had) return; try { const m = $.Schedule.all.find((x) => x.id === id); if (m) NewsGen.after(m); } catch (e: any) { console.warn('[newsgen]', e); } }; })();
}
// js/newsgen2.js 자리
export function install2() {}   // (옛 newsgen2의 감싸기는 NewsGen 안에서 한 벌)
