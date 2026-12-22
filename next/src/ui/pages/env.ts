// 게임 화면 모듈이 함께 쓰는 전역 통로. $는 link()가 채운다
import type { Env } from '../../core/env';
import { flags } from '../../game/flags';
export let $ = {} as Env;
export const ENV = ['$', '$$', 'Act', 'App', 'Awards', 'Away', 'Bonus', 'CStats', 'Career', 'Champions', 'Clock', 'Cloud', 'Club', 'CompResults', 'Cond', 'Contract', 'Coupon', 'CupDraft', 'Draft', 'Engine', 'Fantasy', 'Fmt', 'G', 'Inbox', 'JunglePet', 'Kit3', 'LMHash', 'LPL', 'Lapse', 'Lines', 'Live', 'Locker', 'Market', 'Mastery', 'Match', 'MatchLock', 'Meta2', 'Music', 'NAV', 'Nav', 'Neg', 'PStats', 'Packs', 'Patch', 'Persona', 'Player', 'Portal', 'Prospect', 'Ranking', 'Register', 'Rel', 'Results', 'Rift', 'Rivalry', 'Roster', 'Router', 'SaveSystem', 'Schedule', 'Scrim', 'Season', 'Sim', 'Sim3', 'SoloQ', 'Spells', 'Squad', 'Stats', 'Store', 'Style', 'Training', 'Traits', 'UI', 'Views', 'Vision', 'World'] as const;
export function link(env: Env) { $ = env; flags.pages = true; }
