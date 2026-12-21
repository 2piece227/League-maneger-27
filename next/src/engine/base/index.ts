// 엔진 기본 객체 (5단계 1차 옮김): 챔피언 수치(CStats) · 중계 문구(Lines) · 스킬(Skills · JunglePet) · 라인 스킬(Kits) · 소환사 주문(Spells)
//   옛 파일은 이 객체들을 만들고 Sim 함수를 감쌌다. 감싸기는 flow/core.ts로 옮겼고, 여기서는 빈 객체를 옛 순서대로 채운다
import * as champstats from './champstats';
import * as lines from './lines';
import * as skills from './skills';
import * as kits from './kits';
import * as spells from './spells';

export const ORDER = [['champstats.js', champstats], ['lines.js', lines], ['skills.js', skills], ['kits.js', kits], ['spells.js', spells]] as const;
export const createShells = () => ({ CStats: {}, Lines: {}, Skills: {}, JunglePet: {}, Kits: {}, Spells: {} });
