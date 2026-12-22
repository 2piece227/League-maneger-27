// 레거시 모드 켜고 끄기: 이 페이지가 어느 해 자료로 도는지 (0 = 지금 게임)
//   페이지를 읽을 때 한 번 정한다: 미뤄 둔 커리어(sessionStorage lm27.pending)의 legacy 값, 없으면 이 탭의 lm27.legacyDb
//   다른 해 자료로 바꿀 때는 페이지를 새로 읽는다 (모듈마다 남은 값을 지우지 않아도 되게)
import type { Dict } from '../engine/types';
import { SCENARIOS, type Scenario } from './scenarios';

import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['SaveSystem', 'Store'] as const;
export function link(env: Env) { $ = env; }

const KEY = 'lm27.legacyDb', GO = 'lm27.legacyGo';
const ss = {
  get(k: string): string | null { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string | null) { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); } catch { /* 저장이 막힌 브라우저 */ } },
};

/** 베타 빌드에서만 (lm27.party 정식 주소도 LM_BETA가 켜져 있어 LM_SITE로 가른다) · 로컬 시험 */
export function legacyAllowed(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as any;
  return (!!w.LM_BETA && !w.LM_SITE) || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
}
/** 저장 상태가 레거시 커리어면 시작 연도, 아니면 0 */
export const stateYear = (st: Dict | null | undefined): number => +((st && st.legacy) || {}).start || 0;

let year: number | null = null;
/** 지금 읽은 자료의 시작 연도 (0 = 지금 게임) */
export function legacyYear(): number {
  if (year !== null) return year;
  if (typeof sessionStorage === 'undefined') return (year = 0);
  let y = 0; const pend = $.SaveSystem ? ss.get($.SaveSystem.PENDING) : null;
  if (pend) { try { y = stateYear(($.Store.unpack(pend) || {}).state); } catch { /* 깨진 값 */ } } else y = +(ss.get(KEY) || 0);
  if (!$.SaveSystem) return 0;   // 저장 모듈이 아직 없다 (너무 이른 물음) — 정하지 않는다
  year = legacyAllowed() && SCENARIOS.some(s => s.open && s.year === y) ? y : 0;
  ss.set(KEY, year ? String(year) : null);
  return year;
}
export const scenario = (y: number = legacyYear()): Scenario | null => SCENARIOS.find(s => s.open && s.year === y) || null;

/** 자료를 바꿔 페이지를 새로 읽는다. go: 새로 읽은 뒤 인트로 없이 바로 할 일 ('new' = 새 커리어 …) */
export function switchData(y: number, go: string): void {
  ss.set(KEY, y ? String(y) : null); ss.set($.SaveSystem.PENDING, null); ss.set(GO, go);
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* 주소를 못 바꾸는 환경 */ }
  location.reload();
}
/** 자료를 바꿔 새로 읽은 페이지가 하려던 일 (한 번만) */
export function takeGo(): string | null { const g = ss.get(GO); ss.set(GO, null); return g; }
