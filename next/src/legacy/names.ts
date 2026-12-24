// 레거시: 구단 이름 · 약칭 · 로고를 실제로 바뀐 날에 맞춘다 (DWG KIA → 2023년 Dplus Kia). 자료 data/past/team-names.json
//   팀 자료를 새로 읽을 때와 날마다 부른다. 여러 번 불러도 같다
import type { Dict } from '../engine/types';
import { legacyYear } from './mode';
import { past } from './source';

import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['App', 'Market', 'Sim'] as const;
export function link(env: Env) { $ = env; }

type Row = [string, string, string, string];   // [날짜, 이름, 약칭, 로고]
const FIELDS = ['name', 'short', 'logo'] as const;
export function syncNames(today: string): void {
  if (!legacyYear() || !$.App.db || !$.App.db.teams) return;
  for (const t of $.App.db.teams as unknown as Dict[]) {
    const L: Row[] | undefined = past.names[t.id]; if (!L) continue;
    const o: Dict = (t._name0 ||= { name: t.name, short: t.short, logo: t.logo }), r = L.filter(x => x[0] <= today).at(-1), n: Dict = r ? { name: r[1], short: r[2], logo: r[3] } : o;
    if (t.name === n.name && t.short === n.short && t.logo === n.logo) continue;
    const from = t.name; FIELDS.forEach(k => { t[k] = n[k]; });
    if (r && r[0] === today && $.App.state.teamId && from !== n.name) $.Market.post(`[오피셜] ${from}, ${$.Sim.josa(n.name, '으로', '로')} 새 출발`, `${from} 구단이 오늘부터 ${n.name}(${n.short}) 이름으로 리그에 참가합니다. 선수단과 기록은 그대로 이어집니다.`, null);
  }
}
