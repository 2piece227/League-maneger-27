// 그해 국제대회 방식 (data/past/<연도>/intl.json): MSI = 리그당 2팀 · 조별 리그 → 럼블 → 4강, 월즈 = 리그당 4팀 · 조별 리그 → 8강
//   경기의 x = { st: 'g' 조별 | 'r' 럼블 | 'k' 토너먼트, g: 조, a · b: 자리 이름 } (season-template의 칸에서 그대로 온다)
//   자리 이름: LCK1 = 리그 시드, A1 = A조 1위, S1 = 럼블 1위
import type { LeagueEvent, ScheduledMatch } from '../types/game';
import type { Dict } from '../engine/types';
import { legacyYear } from './mode';
import { past } from './source';

import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['App', 'Schedule', 'Season'] as const;
export function link(env: Env) { $ = env; }

const LEAGUES = ['LCK', 'LPL', 'LEC', 'LCS'];
const eventOf = (id: string) => $.Schedule.byEvent && $.Schedule.byEvent[id];
/** 조별 리그가 있는 그해 방식의 국제대회인가 */
export const isPastIntl = (e: LeagueEvent): boolean => !!e && legacyYear() > 0 && !!past.intl[e.base];
export const isPastIntlId = (id: string): boolean => legacyYear() > 0 && isPastIntl(eventOf(id)!);

// 출전 자리: MSI = 스프링 순위, 월즈 = 서머 우승 · 준우승 + 지역 결승 통과 2팀(LCK · LPL), 나머지 리그는 서머 플레이오프 순위
function worldsSeeds(lg: string, e: LeagueEvent): string[] | null {
  const S = $.Season, l = lg.toLowerCase(), f = (b: string) => $.Schedule.events.find((x) => x.year === e.year && x.base === b), po = f(l + '-summerpo') || f(l + '-champ'), rf = f(l + '-rf');
  if (!po || !S.done(po.id)) return null;
  const R = S.ranking(po);
  if (!rf) return [...new Set<string>([...R, ...S.byPower(lg)])];
  if (!S.done(rf.id)) return null;
  const ms = S.byTime(S.bracket(rf.id)), q = [ms[0] && S.winner(ms[0]), ms[2] && S.winner(ms[2])];
  return [...new Set<string>([...R.slice(0, 2), ...q, ...R, ...S.byPower(lg)].filter(Boolean))];
}
function seats(e: LeagueEvent): Dict | null {
  const C = ($.App.state.lgSeat ||= {}); if (C[e.id]) return C[e.id];
  if (!$.Season.sourcesDone(e)) return null;
  const S: Dict = {};
  for (const lg of LEAGUES) {
    const L: string[] | null = e.base === 'worlds' ? worldsSeeds(lg, e) : $.Season.leagueRank(lg, e.year, e.start); if (!L) return null;
    L.slice(0, 4).forEach((id, i) => { S[lg + (i + 1)] = id; });
  }
  return (C[e.id] = S);
}
// 끝난 단계의 순위 자리
function places(e: any): Dict {
  const S = $.Season, ms = S.evMatches(e.id), P: Dict = {}, of = (st: string) => ms.filter((m: any) => m.x && m.x.st === st), g = of('g'), r = of('r');
  const over = (l: any[]) => l.length > 0 && l.every(m => m.dead || S.rec(m)), rank = (l: any[], k: string) => S.standings(l.filter(m => !m.dead), null).forEach((id: string, i: number) => { P[k + (i + 1)] = id; });
  if (!over(g)) return P;
  new Set(g.map((m: ScheduledMatch) => m.x.g)).forEach((k: any) => rank(g.filter((m: any) => m.x.g === k), k));
  if (over(r)) rank(r, 'S');
  return P;
}
/** 조별 리그 · 럼블 경기에 팀을 채운다 (토너먼트는 연결표 + wireSeeds) */
export function fillIntl(): void {
  if (!legacyYear()) return;
  $.Season._em = null;
  $.Schedule.events.forEach((e) => {
    if (e.past || !isPastIntl(e)) return;
    try {
      let S: Dict | null | undefined, P: Dict | undefined;
      $.Season.evMatches(e.id).filter((m: ScheduledMatch) => m.x && m.x.st !== 'k').forEach((m: ScheduledMatch) => {
        const r = $.Season.rec(m); if (r && r.t1) { m.t1 = r.t1; m.t2 = r.t2; m.open = false; return; }
        const src = m.x.st === 'g' ? (S === undefined ? (S = seats(e)) : S) : (P ??= places(e)), a = src && src[m.x.a], b = src && src[m.x.b];
        if (a && b && a !== b) { m.t1 = a; m.t2 = b; m.open = false; }
      });
    } catch (er) { console.warn('[legacy]', er); }
  });
}
const summerPo = (e: LeagueEvent) => legacyYear() > 0 && /-rf$/.test(e.base) ? $.Schedule.events.find((x) => x.year === e.year && x.base === e.league.toLowerCase() + '-summerpo') : null;
/** 대진 시드: 그해 방식으로 정했으면 표, 아직 정할 수 없으면 null, 지금 방식대로면 undefined */
export function pastSeeds(e: LeagueEvent, Wd: any): Dict | null | undefined {
  if (isPastIntl(e)) {
    const P = places(e), out: Dict = {}; let ok = true;
    Wd.m.forEach((pr: string[], i: number) => pr.forEach((x: string, j: number) => { if (/^[WL]\d+$/.test(x)) return; out[i + ':' + j] = P[x]; if (!P[x]) ok = false; }));
    return ok ? out : null;
  }
  const po = summerPo(e); return po && !$.Season.done(po.id) ? null : undefined;   // 지역 결승은 서머 플레이오프가 끝난 뒤 (우승 · 준우승은 월즈 직행)
}
/** 지역 결승 자리 R3~ = 월즈에 바로 가는 두 팀을 뺀 서머 순위 */
export function pastPool(e: LeagueEvent, list: string[]): string[] {
  const po = summerPo(e); if (!po || !$.Season.done(po.id)) return list;
  const D: string[] = $.Season.ranking(po).slice(0, 2); return [...D, ...list.filter(id => !D.includes(id))];
}
