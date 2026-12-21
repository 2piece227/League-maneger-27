// 밴픽 (3.0.0 6단계): Style · 밴픽 AI를 옛 전역 객체에 설치한다
//   install(Draft, Style, env): js/draft.js를 읽은 바로 뒤에 부른다. 옛 Draft · Style의 규칙 · AI 부분을 새 모듈 것으로 바꾸고,
//   뒤에 읽는 파일들(meta2 · away · draftui · tacticsui · online-match)의 덮어쓰기는 지금처럼 그 위에 얹힌다
//   env: 전역 묶음. 쓰는 순간에 읽으므로 draft.js보다 늦게 정의되는 Coach · Mastery 등도 된다
//     브라우저: globalEnv() (전역을 늦게 찾는 Proxy), 서버 · 시험: 값을 담은 객체 (Style은 넘긴 Style)
import { style, link as linkStyle } from './style';
import { draftAI, link as linkAI, ENV } from './ai';
export { ENV };
type Obj = Record<string, unknown>;
// 브라우저 전역 묶음: ENV 이름마다 처음 쓸 때 전역에서 찾아 값으로 바꿔 둔다 (그 뒤로는 보통 속성처럼 빠르다)
export function globalEnv(extra: Obj = {}): Obj {
  const ev = globalThis.eval as (s: string) => unknown;   // 간접 eval: 전역 범위에서 이름을 찾는다 (const 전역 포함)
  const env: Obj = {};
  for (const n of ENV) {
    if (n in extra) { env[n] = extra[n]; continue; }
    Object.defineProperty(env, n, { configurable: true, enumerable: true, get() {
      let v: unknown; try { v = ev(n); } catch { return undefined; }
      if (v !== undefined) Object.defineProperty(env, n, { value: v, enumerable: true });   // 찾은 전역은 기억한다 (전역 객체는 바뀌지 않는다 — 안의 값만 바뀐다)
      return v;
    } });
  }
  return env;
}
export function install(Draft: Obj, Style: Obj, env?: Obj) {
  Object.assign(Style, style, { cache: {} });
  Object.assign(Draft, draftAI, { _meta: null, _tier: null });
  const e = env ? { ...env, Style } : globalEnv({ Style });
  linkStyle(e); linkAI(e);
}
