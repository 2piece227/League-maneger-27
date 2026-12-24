// 대회 페이지 (옛 js/eventpage.js)
import type { Dict } from '../../engine/types';
import type { LeagueEvent, ScheduledMatch } from '../../types/game';
import { showMatchEvent } from '../react';
import { $ } from './env';

export function install(this: any) {
// 대회 페이지 (베타 건의): 대회 이름을 누르면 개요 · 순위 · 대진표 · 일정 · 결과 · 통계
//   + 경기 당일 아침 '오늘의 경기' 프리뷰 메시지 (대회 · 라운드 · 순위 영향 · 상대 폼 · 경계 선수)
const EventPage: Dict = {
  id: null, tab: 'over',
  ev() { return $.Schedule.byEvent && $.Schedule.byEvent[this.id]; },
  // 대회 고르기 (베타 제보: 다른 화면에서 대회를 연 뒤에는 대회 탭에서 바꿀 방법이 없었다). 이번 · 지난 시즌, 리그별로: [묶음 이름, 대회들]
  choices() {
    const Y = $.Schedule.season(), G = [['LCK', 'LCK'], ['INTL', '국제대회'], ['LPL', 'LPL'], ['LEC', 'LEC'], ['LCS', 'LCS']];
    const evs = $.Schedule.events.filter((e) => (e.year === Y || e.year === Y - 1) && e.kind !== 'stove' && $.Schedule.all.some((m) => m.event === e.id)).sort((a, b) => b.year - a.year || a.start.localeCompare(b.start));
    return [Y, Y - 1].flatMap((y) => G.map(([lg, nm]) => [`${y} ${nm}`, evs.filter((e) => e.year === y && e.league === lg)])).filter(([, l]) => l!.length);
  },
  // 탭에서 바로 열면: 우리 팀이 나가는 진행 중 대회 → 다음 대회 → 마지막 대회 (예전에는 탭이 숨겨져 다른 화면을 거쳐야 했다 — 베타 제보)
  pick() {
    const my = $.App.state.teamId, t = $.Roster.team(), today = $.Clock.today(), Y = $.Schedule.season();
    const mine = (e: any) => $.Schedule.all.some((m) => m.event === e.id && (m.t1 === my || m.t2 === my)) || (e.league === (t && t.league));
    const evs = $.Schedule.events.filter((e) => e.year === Y && e.kind !== 'stove' && e.kind !== 'event' && mine(e)).sort((a, b) => a.start.localeCompare(b.start));
    const e = evs.find((x) => x.start <= today && x.end >= today) || evs.find((x) => x.start > today) || evs.at(-1);
    return e && e.id;
  },
  rec(m: ScheduledMatch) { return ($.App.state.season || {})[m.id]; },
  open(id?: string) { if (!id || !$.Schedule.byEvent[id]) return; this.id = id; this.tab = 'over'; $.Router.go('match-event'); },
  matches(this: any, id: string = this.id) { return $.Schedule.all.filter((m) => m.event === id && !m.dead && !m.void).sort((a, b) => a.t.localeCompare(b.t)); },
  // 녹아웃(대진표)인 라운드: 주차 · 그룹 · 스위스가 아닌 것. 월즈 1~5라운드는 스위스
  knock(e: LeagueEvent, tab: string) { if (/Week|Groups? (Day|Stage)|^Day \d|^Rumble|Swiss|Tiebreak|Last Chance/i.test(tab)) return false; if (e.base === 'worlds' && /^Round \d/.test(tab)) return false; return true; },
  // 스위스 방식인가: 레거시(2022) 월즈 · 락인은 조별 리그라 경기 이름으로 가린다
  swiss(e: LeagueEvent) { return (e.base === 'worlds' || e.base === 'lcs-lockin') && !$.Schedule.all.some((m) => m.event === e.id && /^Day \d/.test(m.tab)); },
  // 실제 첫 경기 · 마지막 경기 날짜 (한국 시간). 자료의 기간은 현지 날짜라 월즈 · LEC · LCS 결승이 하루 뒤인데 '종료'로 나왔다
  span(e: LeagueEvent, ms: ScheduledMatch[]): [string, string] { const d = ms.map((m) => m.t.slice(0, 10)).sort(); return d.length ? [d[0]!, d[d.length - 1]!] : [e.start, e.end]; },
  // 조별 리그가 있는 대회: [단계 이름, 순위] (A조 · B조 …, 럼블 스테이지). 없으면 null
  stages(e: LeagueEvent, group: ScheduledMatch[]): [string, Dict[]][] | null {
    if (!group.some((m) => /^(Groups? )?Day \d|^Rumble/.test(m.tab)) || !group.some((m) => m.x || /^Day \d/.test(m.tab))) return null;
    const by: Record<string, ScheduledMatch[]> = {};
    if (group.some((m) => m.x)) group.forEach((m) => { (by[m.x && m.x.st === 'r' ? '럼블 스테이지' : `${m.x ? m.x.g : ''}조`] ||= []).push(m); });
    else {   // 조 이름이 없는 대회(락인): 서로 붙는 팀끼리 한 조
      const of: Record<string, number> = {}; let n = 0;
      group.forEach((m) => { if (!m.t1 || !m.t2) return; const a = of[m.t1], b = of[m.t2], k = a ?? b ?? n++; if (a != null && b != null && a !== b) Object.keys(of).forEach((id) => { if (of[id] === b) of[id] = a; }); of[m.t1] = of[m.t2] = k; });
      const ks = [...new Set(Object.values(of))]; group.forEach((m) => { if (m.t1) (by[`${'ABCD'[ks.indexOf(of[m.t1]!)] || ''}조`] ||= []).push(m); });
    }
    return Object.entries(by).sort((a, b) => +(a[0] === '럼블 스테이지') - +(b[0] === '럼블 스테이지') || a[0].localeCompare(b[0])).map(([k, l]) => {
      const order: string[] = $.Season.standings(l.filter((m) => !m.dead), null);   // 진출 팀을 정하는 순서 그대로
      return [k, (this.rows(l) as Dict[]).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))];
    });
  },
  win(m: ScheduledMatch) { const r = this.rec(m); return r ? (r.w === 1 ? r.t1 : r.t2) : null; },
  T(id: string | null) { return $.Schedule.team(id); },
  // 지난 우승팀: 이 커리어에서 같은 대회의 이전 해 우승
  past(e: LeagueEvent) { return Object.entries($.App.state.champs || {}).filter(([id]) => id !== e.id && ($.Schedule.byEvent[id] || {} as Dict).base === e.base).map(([id, tid]) => [$.Schedule.byEvent[id]!.year, tid]).sort((a: any, b: any) => b[0] - a[0]); },
  cupGroups(e: LeagueEvent) { if (e.base !== 'lck-cup' || typeof $.CupDraft === 'undefined') return null; try { const d = $.CupDraft.get(e.year); if (!d || !d.A || !d.B) return null; if (!$.CupDraft.v2()) return { '바론 그룹': d.A, '장로 그룹': d.B };
    const ms = $.Schedule.all.filter((m) => m.event === e.id && !m.open), B = $.CupDraft.battle(e.year, ms), tag = (g: string) => ms.some((m) => $.Season.rec(m)) ? ` · 승점 ${B.P[g]}${B.win === g ? ' (승리 그룹)' : ''}` : '';
    return { ['바론 그룹' + tag('A')]: d.A, ['장로 그룹' + tag('B')]: d.B }; } catch (x: any) { return null; } },
  champion(e: LeagueEvent) { return ($.App.state.champs || {})[e.id] || null; },
  format(e: LeagueEvent, ms: ScheduledMatch[]) {
    const tabs = [...new Set(ms.map((m: ScheduledMatch) => m.tab))], ko = tabs.filter((t: string) => this.knock(e, t)), grp = tabs.filter((t: string) => !this.knock(e, t)), bo = [...new Set(ms.map((m: ScheduledMatch) => m.bo))].sort();
    const parts: any[] = [];
    if (grp.length) parts.push(this.swiss(e) ? '스위스 스테이지' : /^Groups?|^Day \d/i.test((grp[0] as any)) ? '그룹 스테이지' + (/Rumble/.test(grp.join()) ? ' → 럼블 스테이지' : '') : `풀리그 (${grp.length}주)`);
    if (ko.length) parts.push(`${/Play-In/i.test(ko.join()) ? '플레이-인 + ' : ''}토너먼트 ${ko.filter((t: string) => !/Play-In|Knight/i.test(t)).length}라운드`);
    return `${parts.join(' → ')} · ${bo.map((b: number) => 'Bo' + b).join(' / ')}`;
  },

  async view(el: HTMLElement) { await $.Portal.ready; await $.Schedule.load(); showMatchEvent(el, this); },
  // ms: 이 대회의 모든 경기 · done: 치른 경기 · ko: 토너먼트 · group: 그 밖(풀리그 · 스위스)
  data(e: LeagueEvent) {
    const ms = this.matches();
    return { ms, done: ms.filter((m: ScheduledMatch) => this.rec(m)), my: $.App.state.teamId, ko: ms.filter((m: ScheduledMatch) => this.knock(e, m.tab)), group: ms.filter((m: ScheduledMatch) => !this.knock(e, m.tab)) };
  },
  // 순위 (풀리그 · 그룹 · 스위스): 승 → 패 → 세트 득실
  rows(group: ScheduledMatch[]) {
    const rows: Dict = {};
    group.forEach((m: ScheduledMatch) => { const r = this.rec(m); [m.t1, m.t2].forEach((id: string | null) => { if (id) rows[id] ||= { id, w: 0, l: 0, sw: 0, sl: 0, g: m.group }; }); if (!r) return;
      [[r.t1, r.s1, r.s2, r.w === 1], [r.t2, r.s2, r.s1, r.w === 2]].forEach(([id, a, b, won]) => { const x = rows[id] ||= { id, w: 0, l: 0, sw: 0, sl: 0 }; won ? x.w++ : x.l++; x.sw += a; x.sl += b; }); });
    return Object.values(rows).sort((a: any, b: any) => b.w - a.w || a.l - b.l || (b.sw - b.sl) - (a.sw - a.sl));
  },
  // 대진표: 라운드(탭)마다 한 열 + 승자조 · 패자조 표시
  bracket(e: LeagueEvent, ko: ScheduledMatch[]) {
    const cols: any[] = [];
    ko.forEach((m: ScheduledMatch) => { let c = cols.find((x: any) => x.tab === m.tab); if (!c) cols.push(c = { tab: m.tab, ms: [], t: m.t }); c.ms.push(m); });
    // 열 순서: 라운드 번호 → 결승은 맨 끝 (예전에는 첫 경기 날짜순이라 4라운드 승자조 결승이 3라운드 패자조보다 앞에 왔다)
    const rk = (c: any) => { const n = /Round (\d+)/i.exec(c.tab); return /Final/i.test(c.tab) && !/Semi|Quarter/i.test(c.tab) ? 1e3 : n ? +n[1]! : null; };
    cols.sort((a: any, b: any) => { const x = rk(a), y = rk(b); return x != null && y != null && x !== y ? x - y : a.t.localeCompare(b.t); });
    // 더블 엘리미네이션: 대진 연결(W · L)로 승자조 · 패자조를 표시한다
    const W = typeof $.Season !== 'undefined' && $.Season.WIRE[e.base], side = new Map();
    const LO = typeof $.LPL !== 'undefined' && $.LPL.LOW && $.LPL.LOW[e.base];
    if (LO) { const byT = [...ko].sort((a, b) => a.t.localeCompare(b.t)), last = byT.length - 1; byT.forEach((m, i) => { if (i < last) side.set(m.id, LO.includes(i) ? '패자조' : '승자조'); }); }   // LPL 플레이오프: 대진을 js/lpl.js가 직접 짠다 (대진 틀 순서와 다름 — 진 팀이 승자조로 보였다)
    else if (W && W.m && W.m.length === ko.length && W.m.some((x: string[]) => x.some((s: string) => /^L\d/.test(s)))) {
      const low: any[] = []; W.m.forEach((x: string[], i: number) => { low[i] = x.some((s: string) => /^L\d/.test(s) || (/^W\d/.test(s) && low[+s.slice(1)])); });
      const byT = [...ko].sort((a: ScheduledMatch, b: ScheduledMatch) => a.t.localeCompare(b.t)), last = byT.length - 1;
      byT.forEach((m: ScheduledMatch, i) => { if (i < last) side.set(m.id, low[i] ? '패자조' : '승자조'); });
    }
    return { cols, side };
  },

  // ---------- 경기 당일 프리뷰 ----------
  preview(today: string) {
    if ($.App.state.unemployed || typeof $.Season === 'undefined') return;
    const m = $.Season.today(); if (!m) return;
    const P = ($.App.state.preview ||= {}); if (P[m.id]) return; P[m.id] = 1;
    const my = $.App.state.teamId, e = $.Schedule.eventOf(m), o = $.Schedule.opponent(m, my); if (!e || !o) return;
    const lines = [`${e.label} · ${$.G.tab(m.tab)} · Bo${m.bo} · ${m.t.slice(11, 16)}`];
    const rv = typeof $.Rivalry !== 'undefined' && $.Rivalry.ofMatch(m); if (rv) lines.push(`라이벌전 '${rv.name}'`);
    if (!this.knock(e, m.tab) && e.kind === 'regular') {
      const tb = $.Results.table(e.league, [e.id]), ri = tb.findIndex((r: any) => r.t.id === my), oi = tb.findIndex((r: any) => r.t.id === o.id);
      if (ri >= 0) {
        const sim = (won: boolean) => { const c = tb.map((r: any) => ({ id: r.t.id, w: r.w + (r.t.id === my ? +won : r.t.id === o.id ? +!won : 0), l: r.l + (r.t.id === my ? +!won : r.t.id === o.id ? +won : 0), d: r.sw - r.sl })); c.sort((a: any, b: any) => b.w - a.w || a.l - b.l || b.d - a.d); return c.findIndex((x: any) => x.id === my) + 1; };
        lines.push(`현재 ${ri + 1}위 (${tb[ri].w}승 ${tb[ri].l}패)${oi >= 0 ? ` · 상대 ${oi + 1}위 (${tb[oi].w}승 ${tb[oi].l}패)` : ''}`, `이기면 ${sim(true)}위 · 지면 ${sim(false)}위`);
      }
    } else if (!this.knock(e, m.tab)) lines.push(this.swiss(e) ? '스위스 스테이지 경기입니다.' : '조별 리그 경기입니다. 조 순위로 다음 단계 진출이 정해집니다.');
    else lines.push(/^(Grand )?Finals?$/i.test(m.tab) ? '결승전입니다. 이기면 우승입니다.' : '토너먼트 경기입니다. 지면 탈락하거나 하위 대진으로 내려갑니다.');
    const form = $.Match.form(o.id), h = $.Results.h2h(my, o.id), hw = h.filter((x: any) => $.Results.won(x, my)).length;
    lines.push(`상대 최근 5경기 ${form.join('') || '-'}${h.length ? ` · 상대 전적 ${hw}승 ${h.length - hw}패` : ''}`);
    const key = typeof $.PStats !== 'undefined' ? $.PStats.rows(Object.keys($.PStats.st()).filter((id) => id.startsWith(e.year + ':'))).filter((r: any) => r.t && r.t.id === o.id && r.g >= 3).sort((a: any, b: any) => b.rat - a.rat)[0] : null;
    if (key) lines.push(`경계할 선수: ${key.p.name} (평점 ${key.rat.toFixed(1)} · KDA ${key.kda.toFixed(1)} · POG ${key.pog})`);
    const big = /^(Grand )?Finals?$/i.test(m.tab) ? '결승' : e.kind === 'intl' ? '국제대회' : e.kind === 'playoffs' ? '플레이오프' : rv ? '라이벌전' : '';
    $.Inbox.push({ time: '09:00', from: { name: '전력분석관', role: 'coach' }, subject: `오늘의 경기${big ? ` [${big}]` : ''} — ${o.short}전 (${e.short || e.label})`, link: 'match-next', body: lines.join('\n') });
  },
};
$.Views['match-event'] = (el: HTMLElement) => EventPage.view(el);
$.Engine.on((today: string) => { try { EventPage.preview(today); } catch (e: any) { console.warn('[preview]', e); } });
// 대회 이름(data-ev)을 누르면 대회 페이지
// 탭 줄 · 메뉴의 '대회'를 누르면 우리 팀 진행 중 대회로 돌아간다 (다른 화면에서 연 대회가 계속 남아 있던 문제)
document.addEventListener('click', (e: any) => { if (!e.target.closest('a[href="#match-event"]')) return; EventPage.id = null; EventPage.tab = 'over'; if ($.Router.current() === 'match-event') setTimeout(() => $.Nav.render('match-event')); }, true);   // 이미 대회 화면이면 주소가 같아 다시 그리지 않으므로 직접
document.addEventListener('click', (e: any) => { const x = e.target.closest('[data-ev]'); if (x && $.Schedule.byEvent && $.Schedule.byEvent[x.dataset.ev]) { e.preventDefault(); e.stopPropagation(); const back = x.closest('.modal-back'); if (back) { const b = $.$('.modal-foot button', back); if (b) b.click(); } EventPage.open(x.dataset.ev); } }, true);   // 캡처: 경기 행(리포트 열기)보다 먼저
  return { EventPage };
}
