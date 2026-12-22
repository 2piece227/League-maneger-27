// 옛 전역 묶음 (3.0.0 1차 옮김): 새 모듈은 전역 이름을 직접 쓰지 않고 `$.이름`으로 읽는다
//   브라우저: lazyGlobals(이름들) — 처음 쓸 때 전역에서 찾아 값으로 바꿔 둔다 (그 뒤로는 보통 속성처럼 빠르다).
//   옛 파일보다 늦게 정의되는 전역도 쓰는 순간에 찾으므로 된다. 서버 · 시험에서는 값을 담은 보통 객체를 넘긴다
import type { KnownGlobals } from '../types/game';
/** 전역 묶음. 타입을 정한 것만 이름을 적고, 나머지는 아직 any */
export interface Env extends KnownGlobals { [name: string]: any }
export function lazyGlobals(names: readonly string[], extra: Partial<Env> = {}): Env {
  const ev = globalThis.eval as (s: string) => unknown;   // 간접 eval: 전역 범위에서 찾는다 (const 전역 포함)
  const env = {} as Env;
  for (const n of names) {
    if (n in extra) { env[n] = extra[n]; continue; }
    Object.defineProperty(env, n, { configurable: true, enumerable: true, get() {
      let v: unknown; try { v = ev(n); } catch { return undefined; }
      if (v !== undefined) Object.defineProperty(env, n, { value: v, enumerable: true });   // 전역 객체는 바뀌지 않는다 (안의 값만 바뀐다)
      return v;
    } });
  }
  return env;
}
