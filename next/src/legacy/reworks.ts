// 완전히 리메이크된 챔피언: 게임 날짜가 리메이크 전이면 옛 챔피언으로 (이름 · 아이콘 · 기본 능력치 · 스킬 · 피해), 나온 날부터 지금 챔피언
//   자료 data/past/old-champs.json (tools/past-rework.py) · 스킬 동작 engine/combat/kits-old.ts (Kit3.OLD)
//   날짜가 바뀔 때마다 timeline.released()가 부른다. 여러 번 불러도 같다
import type { Dict } from '../engine/types';
import { legacyYear } from './mode';
import { syncPatches, syncRoles } from './patches';
import { playDay } from './patchnotes';
import { past } from './source';

import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['App', 'CStats', 'Champions', 'Draft', 'Kit3', 'Market', 'Patch', 'Schedule', 'Skills', 'Store'] as const;
export function link(env: Env) { $ = env; }

const SHOW = ['title', 'stats', 'passive', 'spells', 'positions'];
const now: Dict = {};        // 지금 챔피언 자료 (되돌릴 때)
const on = new Set<string>();   // 지금 옛 모습인 챔피언

/** 오늘 옛 모습이어야 하는 챔피언 */
export const oldOn = (today: string): string[] => legacyYear() ? Object.keys(past.old).filter(c => today < past.old[c].date) : [];

export function syncReworks(today: string): boolean {   // false = 아직 자료를 다 읽지 않았다
  if (!legacyYear() || !$.CStats || !$.CStats.base || !Object.keys($.CStats.base).length || !$.Champions.byId || !$.Kit3 || !$.Draft.M || !Object.keys(past.old).length || !$.Schedule.events.length) return false;
  today = playDay(today);   // 국제대회 기간에는 대회 전 패치 그대로
  const want = new Set(oldOn(today)); let ch = false;
  for (const c of Object.keys(past.old)) {
    const O = past.old[c], C = $.Champions.byId[c], S = $.CStats; if (!C || !$.Kit3.OLD[c]) continue;
    if (want.has(c) === on.has(c) && (!on.has(c) || S.base[c] === O.base)) continue;   // 자료를 다시 읽었으면(해 바뀜) 다시 바꾼다
    ch = true; if (S._o) { delete S._o.b[c]; delete S._o.d[c]; }   // 게임 안 패치 수치의 원본도 새로
    if (want.has(c)) {
      now[c] = { base: S.base[c], dmg: S.dmg[c], fx: S.fx[c], kit: on.has(c) ? now[c].kit : $.Kit3.S[c], show: on.has(c) ? now[c].show : Object.fromEntries(SHOW.map(k => [k, C[k]])) };
      S.base[c] = O.base; S.dmg[c] = O.dmg; S.fx[c] = O.fx; $.Kit3.S[c] = $.Kit3.OLD[c]; SHOW.forEach(k => { C[k] = O[k]; }); on.add(c);
    } else {
      const N = now[c]; S.base[c] = N.base; S.dmg[c] = N.dmg; S.fx[c] = N.fx; $.Kit3.S[c] = N.kit; Object.assign(C, N.show); on.delete(c);
      if ($.App.state.teamId && today < $.Store.addDays(O.date, 60)) $.Market.post(`[패치] ${C.name} 전면 리메이크 적용`, `${C.name}의 스킬과 능력치가 모두 새로 바뀌었습니다. 새 스킬은 ${C.spells.map((s: Dict) => s.name.split('/')[0].trim()).join(' · ')}입니다. 대회에서는 바뀐 모습으로 나옵니다.`, null);
    }
    delete $.Skills.cache[c];
  }
  if (syncPatches(today, on)) ch = true;
  syncRoles(today, on);
  if (ch && $.App.state.teamId) $.Patch.overlay();
  return true;
}
