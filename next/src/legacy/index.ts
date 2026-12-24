// 레거시 모드 (3.0.0 BETA): 과거 시즌부터 시작하는 커리어. 설계 docs/legacy-rebuild-design.md
//   게임 모듈을 감싸지 않는다. 모듈이 묻는 것에 답만 한다: 자료(source) · 그해 규칙(../rules) · 실제 선수 시간표(timeline) · 국제대회 방식(intl)
import type { Team } from '../types/game';
import type { Dict } from '../engine/types';
import * as intl from './intl';
import * as mode from './mode';
import * as names from './names';
import * as patches from './patches';
import * as patchnotes from './patchnotes';
import * as reworks from './reworks';
import * as source from './source';
import * as timeline from './timeline';
export { dataFetch } from './source';
export { legacyYear } from './mode';
export { syncNames } from './names';

import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = [...new Set(['App', 'Clock', 'Engine', 'Inbox', 'MOCK', 'Market', 'Schedule', 'Store', 'Swiss', ...intl.ENV, ...mode.ENV, ...names.ENV, ...patches.ENV, ...patchnotes.ENV, ...reworks.ENV, ...source.ENV, ...timeline.ENV])];
export function link(env: Env) { $ = env; [intl, mode, names, patches, patchnotes, reworks, source, timeline].forEach(m => m.link(env)); }

/** 새 커리어 상태에 넣을 값 */
export const startState = (): Dict => mode.legacyYear() ? { legacy: { start: mode.legacyYear() } } : {};
/** 첫날 메시지 · 기사 */
export function welcome(manager: any, team: Team): void {
  const Y = mode.legacyYear(), S = mode.scenario(); if (!S || !team) return;
  const mine = team.id === S.team, rec = ($.App.db.teams.find((t) => t.id === S.team) || {}).name || S.teamName;
  $.Inbox.push({ from: { name: '구단주', role: 'board' }, subject: `레거시 모드 ${Y}: 시즌이 시작됩니다`,
    body: `${Y}년 1월, 실제 선수와 실제 일정으로 시즌이 시작됩니다. 신인은 실제 데뷔 날 실제 팀으로 들어오고, 챔피언은 실제 출시일에 나옵니다.\n\n${mine ? '이 팀은 레거시 추천 팀입니다.' : `${Y} 시즌의 레거시 추천 팀은 ${rec}입니다.`} ${S.why}` });
  $.Market.post(`[레거시 ${Y}] ${team.name}, ${manager && manager.name ? manager.name + ' 감독 체제로 ' : ''}${Y} 시즌 출발`, `실제 ${Y}년 선수단 그대로 새 시즌에 들어갑니다.`, null);
}

// 다른 모듈의 날마다 처리가 모두 등록된 뒤 · 앱이 시작되기 전에 (js/app.js 자리)
export function install1() {
  const Y = mode.legacyYear(); if (!Y) return;
  document.documentElement.classList.add('legacy');
  $.Clock.START = `${Y}-01-01`;   // 스토브리그 막바지
  $.Schedule.EXTRA = [];          // Road to EWC(2026 이벤트) 없음
  $.Swiss.CFG = {};               // 2026 방식 스위스 설정은 끈다 (LCS 락인은 이름만 같고 방식이 다르다)
  const W = ($.MOCK && $.MOCK.worldsHistory) || []; for (let i = W.length - 1; i >= 0; i--) if (+W[i].year >= Y) W.splice(i, 1);   // 그해 이전 월즈 역사만
  const daily = (name: string, f: (today: string) => void) => $.Engine.on((today: string) => { if ($.App.state.legacy) { try { f(today); } catch (e) { console.warn('[legacy] ' + name, e); } } });
  daily('구단 이름', names.syncNames);
  daily('신인', timeline.debuts);
  // 월즈 결승 사흘 뒤 (결산 · 은퇴 다음, 계약 만료 처리보다 먼저)
  daily('이적', today => { if (!$.Schedule.tpl) return; const y = +today.slice(0, 4); if (today === $.Store.addDays($.Schedule.worldsEnd(y), 3)) timeline.realMoves(y + 1); });
  daily('연도 자료', today => { if (today.endsWith('-01-01')) source.syncEra(); });
}
