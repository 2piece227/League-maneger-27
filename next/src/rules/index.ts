// 지금 규칙 고르기. 일반 · 판타지는 언제나 NOW, 레거시는 그해 표(legacy/eras.ts)
import type { EraRules } from './types';
import { legacyYear } from '../legacy/mode';
import { ERAS } from '../legacy/eras';
export type { EraRules, ObjectiveRules } from './types';

export const NOW: EraRules = { fearless: true, realMeta: false, startItems: 'now', ranking: true, salaryCap: ['LCK', 'LEC'], objectives: null };

export function rulesOf(year: number): EraRules {
  if (!legacyYear()) return NOW;
  return (ERAS.find(e => year <= e.until) || { rules: { ...NOW, ranking: false } }).rules;
}
export const rulesAt = (ymd: string): EraRules => rulesOf(+String(ymd).slice(0, 4));
