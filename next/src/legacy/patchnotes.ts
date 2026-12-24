// 레거시: 패치노트를 실제 패치로 쓴다. 자료는 patches.ts와 같은 표 (날짜마다 바뀐 값) — 게임이 지어내는 패치는 실제 기록이 끝난 뒤(2026-11-03 다음)에만 나온다
//   국제대회 기간에는 실제처럼 대회 전 패치에 머문다 (playDay). 밀린 패치는 대회가 끝난 다음 날 적용한다
//   수치는 syncPatches가 이미 바꾸므로 여기서는 내용(changes)만 만든다. 저장에는 번호와 날짜만 남긴다
import type { Dict } from '../engine/types';
import { legacyYear } from './mode';
import { past } from './source';

import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['CStats', 'Champions', 'Kit3', 'Schedule', 'Store'] as const;
export function link(env: Env) { $ = env; }

const LOCK = 7;   // 국제대회 이만큼 전의 패치로 대회를 치른다
/** 오늘이 국제대회 고정 기간이면 고정된 날, 아니면 오늘 */
export function playDay(today: string): string {
  const e = ($.Schedule.events || []).find((x: Dict) => x.league === 'INTL' && !x.past && today <= x.end && today >= $.Store.addDays(x.start, -LOCK));
  return e ? $.Store.addDays(e.start, -LOCK) : today;
}
/** 실제 번호 → 화면 번호 (2025년부터 연도를 따른다: 15.4 → 25.4) */
const show = (v: string): string => { const [a, b] = v.split('.').map(Number) as [number, number]; return `${a >= 15 ? a + 10 : a}.${b}`; };
/** 그해 패치 번호의 앞자리 */
export const major = (Y: number): number => Y < 2025 ? Y - 2010 : Y % 100;
const list = (): [string, string][] => past.patchDays;
/** 실제 패치 기록이 있는 날까지인가 */
export const realPatches = (today: string): boolean => legacyYear() > 0 && list().length > 0 && today <= $.Store.addDays(list().at(-1)![1], 27);
/** 그날 대회에서 쓰는 패치 번호 */
export const realVer = (today: string): string => { const d = playDay(today), r = list().filter(x => x[1] <= d).at(-1); return r ? show(r[0]) : `${major(legacyYear()) - 1}.24`; };
/** 그해 패치 달력: 고정 기간에 걸린 패치는 대회 다음 날 */
export function realPlan(Y: number): Dict[] {
  const W = ($.Schedule.events || []).find((e: Dict) => e.base === 'worlds' && e.year === Y && !e.past), L = list().filter(x => +x[1].slice(0, 4) === Y);
  const wv = W ? L.filter(x => x[1] <= $.Store.addDays(W.start, -LOCK)).at(-1) : null;
  return L.map(x => {
    let d = x[1]; const e = ($.Schedule.events || []).find((q: Dict) => q.league === 'INTL' && !q.past && d <= q.end && d > $.Store.addDays(q.start, -LOCK)); if (e) d = $.Store.addDays(e.end, 1);
    return { v: show(x[0]), date: d, real: x[1], y: Y, big: /^(12\.22|1[4-6]\.1)$/.test(x[0]), worlds: x === wv };
  });
}

// ── 바뀐 내용 ──
type Step = [string, unknown, unknown?];
const STAT: Record<string, [string, number]> = { hp: ['기본 체력', 1], hpL: ['레벨당 체력', .5], arm: ['기본 방어력', .5], armL: ['레벨당 방어력', .3], mr: ['기본 마법 저항력', .4], mrL: ['레벨당 마법 저항력', .2], ad: ['기본 공격력', .9], adL: ['레벨당 공격력', .3], as: ['기본 공격 속도', .5], asL: ['레벨당 공격 속도', .2],
  ms: ['이동 속도', 3], range: ['공격 사거리', 1], mp: ['기본 마나', .1], mpL: ['레벨당 마나', .1], hp5: ['체력 재생', .1], hp5L: ['레벨당 체력 재생', .05], mp5: ['마나 재생', .1], mp5L: ['레벨당 마나 재생', .05] };
const RAT: Record<string, string> = { ap: '주문력', ad: '공격력', bad: '추가 공격력' };
const n1 = (v: number) => String(+(+v).toFixed(2)), txt = (v: unknown): string => Array.isArray(v) ? (new Set(v).size === 1 ? n1(v[0]) : v.map(n1).join('/')) : n1(v as number);
const pct = (a: unknown, b: unknown): number => { const A = [a].flat() as number[], B = [b].flat() as number[], s = A.reduce((x, y) => x + y, 0); return s ? B.reduce((x, y) => x + y, 0) / B.length / (s / A.length) - 1 : 0; };
const cache: Record<string, Dict[]> = {};
/** 이 날 실제 패치에서 바뀐 챔피언: d > 0 상향 · d < 0 하향 · 0 조정 */
export function realChanges(day: string): Dict[] {
  if (cache[day]) return cache[day]!;
  const out: Dict[] = [], C = $.Champions.byId;
  for (const c of Object.keys(C)) {
    const O = past.old[c]; if (O && day <= O.date) { if (day === O.date) out.push({ c, d: 0, big: true, lines: [{ txt: '전면 리메이크 — 스킬과 능력치가 모두 바뀝니다' }], note: '새로운 모습으로 돌아옵니다' }); continue; }
    const lines: Dict[] = []; let s = 0; const spell = (q: string) => `${q === 'P' ? '패시브' : q} - ${((q === 'P' ? C[c].passive : (C[c].spells || []).find((x: Dict) => x.key === q)) || { name: q }).name.split('/')[0].trim()}`;
    const step = (v: Step[]): [Step, Step] | null => { const i = v.findIndex(x => x[0] === day); return i > 0 ? [v[i - 1]!, v[i]!] : null; };
    const kit = ($.Kit3.VER[c] || []).some((v: Dict) => v.until === day); if (kit) lines.push({ txt: '스킬 개편 — 일부 스킬의 작동 방식이 바뀝니다' });
    for (const [k, v] of Object.entries(past.damage[c] || {}) as [string, Step[]][]) {
      const x = step(v); if (!x || k[0] === '=' && !/^=[QWERP]\d?$/.test(k)) continue;
      const q = k.replace('=', '')[0]!, [a, b] = x, L: string[] = [];
      if (txt(a[1]) !== txt(b[1])) { L.push(`피해량 ${txt(a[1])} → ${txt(b[1])}`); s += pct(a[1], b[1]) * .8; }
      const ra = Object.fromEntries((a[2] as [number[], string][] || []).map(r => [r[1], r[0]])), rb = Object.fromEntries((b[2] as [number[], string][] || []).map(r => [r[1], r[0]]));
      for (const t of Object.keys(RAT)) if (ra[t] && rb[t] && txt(ra[t]) !== txt(rb[t])) { L.push(`${RAT[t]} 계수 ${txt(ra[t])}% → ${txt(rb[t])}%`); s += pct(ra[t], rb[t]) * .4; }
      if (L.length && !lines.some(l => l.txt.includes(L[0]!))) lines.push({ txt: `${spell(q)}: ${L.join(', ')}` });
    }
    for (const [k, v] of Object.entries(past.patches[c] || {}) as [string, Step[]][]) {
      const x = step(v); if (!x) continue; const [q, f] = k.split('.') as [string, string?], [a, b] = x;
      if (!f) { if (STAT[k] && txt(a[1]) !== txt(b[1])) { lines.push({ f: k, txt: `${STAT[k]![0]}: ${txt(a[1])} → ${txt(b[1])}` }); s += pct(a[1], b[1]) * STAT[k]![1]; } }
      else if (f === 'cd' || f === 'cost') { if (txt(a[1]) !== txt(b[1])) { lines.push({ txt: `${spell(q)}: ${f === 'cd' ? '재사용 대기시간' : '소모값'} ${txt(a[1])} → ${txt(b[1])}` }); s -= pct(a[1], b[1]) * (f === 'cd' ? .6 : .1); } }
    }
    if (lines.length) out.push({ c, d: Math.abs(s) < .004 ? 0 : Math.sign(s) * Math.round(Math.max(.3, Math.min(3, Math.abs(s) * 18)) * 10) / 10, big: kit, lines });
  }
  return cache[day] = out.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
}
