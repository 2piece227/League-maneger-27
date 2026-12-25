// React 부품이 게임 전역(G · UI · Player · App …)을 쓰는 통로. 부품마다 넘기지 않고 useGame()으로 꺼낸다
import type { KnownGlobals } from '../../types/game';
import { createContext, useContext, useReducer } from 'react';

// 게임 모듈은 실행 중에 속성을 더해 가는 객체라 아직 any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Game = any;

// 화면들이 쓰는 전역 이름 (처음 쓸 때 찾는다). 새 화면이 다른 전역을 쓰면 여기 더한다 — 빠뜨리면 타입 검사가 알려 준다
export const GLOBALS = [
  'AP26', 'App', 'Attributes', 'AwardPost', 'Awards', 'Away', 'Backup', 'Board', 'BoardMeet', 'Bonus',
  'Career', 'Champions', 'Clock', 'Cloud', 'CloudSave', 'Club', 'Coach', 'CoachMkt', 'Community', 'CompResults',
  'Cond', 'Contract', 'CStats', 'Draft', 'Faces', 'Fame', 'Fantasy', 'Fin', 'Fmt', 'FzAI', 'FzDraw',
  'FzEvent', 'G', 'GameStubs', 'Growth', 'Icons', 'Inbox', 'JunglePet', 'Links', 'Live', 'Loan',
  'Manager', 'Market', 'Mastery', 'MasteryModel', 'Match', 'MatchLock', 'Meet', 'Meta2', 'Music',
  'Mutual', 'Nav', 'Neg', 'Online', 'Packs', 'Patch', 'Persona', 'Player', 'PPCareer', 'Practice',
  'Prospect', 'PStats', 'Ranking', 'Recruit', 'Rel', 'Relations', 'Results', 'Rift', 'Rivalry',
  'Roster', 'Router', 'SaveSystem', 'Schedule', 'Scrim', 'Season', 'Settings', 'Sim', 'Sim3', 'SoloQ',
  'Spells', 'Squad', 'StaffC', 'Stats', 'Style', 'Trade', 'Traits', 'Transfer', 'Tutorial', 'UI',
  'Vote', 'Wallet', 'World',
] as const;
export type Globals = Record<Exclude<(typeof GLOBALS)[number], keyof KnownGlobals>, Game> & KnownGlobals;

export const GameContext = createContext<Globals | null>(null);
export const useGame = (): Globals => useContext(GameContext)!;

/** 게임 객체(필터 · 정렬 값 등)를 고친 뒤 화면을 다시 그린다. 고른 값은 게임 객체에 남아 화면을 나갔다 와도 그대로다 */
export function useRedraw(): () => void {
  return useReducer((n: number) => n + 1, 0)[1];
}
