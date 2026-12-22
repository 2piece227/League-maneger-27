// 밴픽 (3.0.0 6단계): Style · 밴픽 AI를 옛 전역 객체에 설치한다
//   install(Draft, Style, env): js/draft.js를 읽은 바로 뒤에 부른다. 옛 Draft · Style의 규칙 · AI 부분을 새 모듈 것으로 바꾸고,
//   뒤에 읽는 파일들(meta2 · away · draftui · tacticsui · online-match)의 덮어쓰기는 지금처럼 그 위에 얹힌다
//   env: 전역 묶음. 쓰는 순간에 읽으므로 draft.js보다 늦게 정의되는 Coach · Mastery 등도 된다
//     브라우저: globalEnv() (전역을 늦게 찾는 Proxy), 서버 · 시험: 값을 담은 객체 (Style은 넘긴 Style)
import { style, link as linkStyle } from './style';
import { draftAI, link as linkAI, ENV } from './ai';
export { ENV };
type Obj = Record<string, unknown>;
import { lazyGlobals, type Env } from '../core/env';
export const globalEnv = (extra: Obj = {}): Obj => lazyGlobals(ENV, extra);
export function install(Draft: Obj, Style: Obj, env?: Obj) {
  Object.assign(Style, style, { cache: {} });
  Object.assign(Draft, draftAI, { _meta: null, _tier: null });
  const e = env ? { ...env, Style } : globalEnv({ Style });
  linkStyle(e as Env); linkAI(e as Env);
}
