// 거주 선수 · 비거주 선수(용병) 규정: 선발 5명 중 거주 선수 3명 이상 = 비거주 선수는 2명까지 (4대 리그 공통)
//   새 커리어부터(state.impRule). 예전 세이브 · 판타지 · 레거시에는 없다
//   2027 LCK 공식 규정집(2026-12-18 개정) 2.7.1(거주 선수 = 한국 국적 · 영주권) · 2.7.2(선발 3명 이상, 어기면 기권패 · 몰수패), LPL · LEC · LCS도 선발 비거주 2명까지
//   규정이 바뀌면 MAX의 숫자만 고친다 (5 = 제한 없음)
import type { Dict } from '../engine/types';

export const MAX: Record<string, number> = { LCK: 2, LPL: 2, LEC: 2, LCS: 2 };

// 거주 선수로 보는 국적
const EMEA = ['Albania', 'Algeria', 'Armenia', 'Austria', 'Azerbaijan', 'Bahrain', 'Belarus', 'Belgium', 'Bosnia and Herzegovina', 'Bulgaria', 'Croatia', 'Cyprus', 'Czech Republic', 'Denmark', 'Egypt',
  'Estonia', 'Finland', 'France', 'Georgia', 'Germany', 'Greece', 'Hungary', 'Iceland', 'Ireland', 'Israel', 'Italy', 'Jordan', 'Kazakhstan', 'Kosovo', 'Kuwait', 'Latvia', 'Lebanon', 'Lithuania', 'Luxembourg', 'Malta',
  'Moldova', 'Montenegro', 'Morocco', 'Netherlands', 'North Macedonia', 'Norway', 'Palestine', 'Poland', 'Portugal', 'Qatar', 'Romania', 'Russia', 'Saudi Arabia', 'Serbia', 'Slovakia', 'Slovenia', 'Spain', 'Sweden',
  'Switzerland', 'Syria', 'Tunisia', 'Turkey', 'Türkiye', 'Ukraine', 'United Arab Emirates', 'United Kingdom'];
// LCS: 북미 + 라틴아메리카(2026 · 2027은 LCS · CBLOL 모두 거주 선수) + 오세아니아
const AMERICAS = ['United States', 'Canada', 'Australia', 'New Zealand', 'Argentina', 'Bolivia', 'Chile', 'Colombia', 'Costa Rica', 'Cuba', 'Dominican Republic', 'Ecuador', 'El Salvador', 'Guatemala', 'Honduras', 'Mexico',
  'Nicaragua', 'Panama', 'Paraguay', 'Peru', 'Puerto Rico', 'Uruguay', 'Venezuela'];
const HOME: Record<string, Set<string>> = { LCK: new Set(['South Korea']), LPL: new Set(['China']), LEC: new Set(EMEA), LCS: new Set(AMERICAS) };

// 국적은 다르지만 그 리그의 거주 선수인 선수 (선수 id → 리그). 리그피디아 선수 정보의 Residency 값 (2026-12-22, 선수 355명을 대조)
//   한 번에 한 지역만 되지만(2.7.1.3), 자기 나라 리그로 돌아오면 국적으로 다시 거주 선수가 되는 것으로 본다 (LCK의 Scout)
export const RESIDENT: Record<string, string> = {
  scout: 'LPL', rookie: 'LPL', '1xn': 'LPL', chesterbb: 'LPL', busio: 'LEC', slowq: 'LEC',
  impact: 'LCS', corejj: 'LCS', inspired: 'LCS', 'berserker-kim-min-cheol': 'LCS', cryogen: 'LCS',
};

export const capOn = (state: Dict | null | undefined): boolean => !!(state && state.impRule);
export const maxOf = (league: string): number => MAX[league] ?? 5;
/** 이 리그에서 비거주 선수인가 (국적을 모르면 거주 선수로 본다) */
export function isImport(p: Dict | null | undefined, league: string): boolean {
  if (!p || p.role === 'COACH' || !p.nation || !HOME[league]) return false;
  return !HOME[league]!.has(p.nation) && RESIDENT[p.id] !== league;
}
export const imports = (line: (Dict | null | undefined)[], league: string): number => line.reduce((n: number, p) => n + (isImport(p, league) ? 1 : 0), 0);
/** 규정보다 많은 비거주 선수 수 (0 = 문제없음) */
export const over = (state: Dict, line: (Dict | null)[], league: string): number => capOn(state) ? Math.max(0, imports(line, league) - maxOf(league)) : 0;

/** p가 이 팀에서 주전이 되어도 규정에 맞나: 다른 포지션 1군 최고 선수 가운데 비거주 선수가 자리를 남겨 두었는지 */
export function room(t: Dict, p: Dict, roles: string[]): boolean {
  if (!isImport(p, t.league)) return true;
  const best = roles.filter(r => r !== p.role).map(r => (t.players as Dict[]).filter(x => x.role === r && x !== p).reduce((a: Dict | null, x) => (!a || (x.ovr || 0) > (a.ovr || 0) ? x : a), null));
  return imports(best, t.league) < maxOf(t.league);
}

/** AI 팀 선발을 규정에 맞춘다: OVR 손해가 가장 적은 자리부터 거주 선수로 바꾼다. find(포지션) = 대신 뛸 수 있는 선수들 */
export function fit(line: (Dict | null)[], league: string, roles: string[], find: (role: string) => Dict[]): (Dict | null)[] {
  const out = [...line];
  for (let n = imports(out, league) - maxOf(league); n > 0; n--) {
    let at = -1, alt: Dict | null = null, loss = Infinity;
    out.forEach((p, i) => {
      if (!isImport(p, league)) return;
      const c = find(roles[i]!).filter(x => !isImport(x, league)).sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0];
      if (c && (p!.ovr || 0) - (c.ovr || 0) < loss) { at = i; alt = c; loss = (p!.ovr || 0) - (c.ovr || 0); }
    });
    if (at < 0) break;
    out[at] = alt;
  }
  return out;
}
