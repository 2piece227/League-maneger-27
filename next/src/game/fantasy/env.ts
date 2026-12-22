// 판타지 모듈이 함께 쓰는 전역 통로. $는 link()가 채운다
import type { Env } from '../../core/env';
export let $ = {} as Env;
export const ENV = ['Act', 'App', 'Attributes', 'Avatar', 'Board', 'BoardMeet', 'Career', 'Chal', 'Champions', 'Clock', 'Cloud', 'CloudSave', 'Coach', 'Cond', 'Contract', 'Coupon', 'Data', 'Draft', 'Engine', 'G', 'Game', 'Inbox', 'LMHash', 'Live', 'MOCK', 'Manager', 'Mastery', 'MasteryModel', 'Match', 'MetaView', 'Music', 'NAV', 'NAV_GONE', 'NAV_ICON', 'Nav', 'Neg', 'Patch', 'Play', 'Player', 'Register', 'Rel', 'Roster', 'Router', 'SaveSystem', 'Schedule', 'Scrim', 'Season', 'Settings', 'Sim', 'SoloQ', 'Squad', 'Stats', 'Store', 'Trade', 'Traits', 'Transfer', 'UI', 'Views', 'Vote', 'nameBanned'] as const;
export function link(env: Env) { $ = env; }
