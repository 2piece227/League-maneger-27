// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — 4단계 1차 옮김: 옛 js/matchsim.js의 Sim을 그대로 옮기고, 여러 파일이 겹겹이 덮던 함수는 v3 한 벌로 합쳤다
//   정답지 200판 대조(--next core) 뒤 타입을 붙이고 나눈다
// 경기 엔진 (임시): 1초 단위 진행. 확률 판정(교전·솔로킬·공성·오브젝트·귀환 결정)은 10초마다 한 번, 이동·귀환·텔레포트는 1초마다. 중계 화면은 js/live.js
// 교전 승률 = 선수 OVR · 챔피언 숙련 · 메타 · 실제 경기 데이터(라인 매치업 · 시간대별 승률 · 시너지)
//   · 조합 성향 · 전술 적합도 · 코치 · 골드 · 버프. 라인전 → 오브젝트 → 한타 → 넥서스.
// 원칙: 모든 사건은 "그 자리에 실제로 있는 선수"끼리만 일어난다. 이동은 라인·정글 길을 따라가고,
//       순간 이동은 귀환 · 부활 · 텔레포트뿐이다. (Sim.audit 을 켜면 이 원칙을 어긴 경우를 기록한다)
// 지형: js/riftwalk.js (맵 이미지에서 뽑은 벽 격자). 이동은 벽을 피해 걷고(Rift.path), 한타는 챔피언 유형별 진형(Sim.form)으로 싸운다
//
// 옮기며 바뀐 것
//   - create · step · decide · refresh · fightTick · tpow · encounter · laning · skirmish · ultReady · target · fightAt · objHit · wardOn:
//     vision.js · spells.js · kits.js · skills.js · engine2.js · patch.js가 덮던 것을 맨 아래 'v3 한 벌'에 순서대로 적었다.
//     v1 갈래(옛 fightTick · tpow · encounter · laning · skirmish · ultReady 본문)는 버림
//   - 이름 뒤 Base: 아직 다른 파일(중계 commentary2/3 · 오브젝트 콜 objcall · kit3)이 덮는 함수의 기본 판. 그 파일을 옮길 때 한 벌로 합친다
//   - 게임 전역(선수 · 패치 · 코치 …)은 받아서 쓴다

export const ENV_NAMES = ["Sim", "Sim2", "Sim3", "Rift", "Vision", "JunglePet", "Spells", "Kits", "Skills", "Patch", "CStats", "Draft", "Stats", "Coach", "Style", "Player", "Cond", "Lines", "Rivalry", "Schedule", "Season", "Traits", "Mastery", "Champions"] as const;

import { setupPart } from './core/setup';
import { commentPart } from './core/comment';
import { xpPart } from './core/xp';
import { shopPart } from './core/shop';
import { structuresPart } from './core/structures';
import { objectivesPart } from './core/objectives';
import { junglePart } from './core/jungle';
import { positionPart } from './core/position';
import { recallPart } from './core/recall';
import { stepPart } from './core/step';
import { v3Part } from './core/v3';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const corePart = (env: Dict) => ({
  ...setupPart(env),
  ...commentPart(env),
  ...xpPart(env),
  ...shopPart(env),
  ...structuresPart(env),
  ...objectivesPart(env),
  ...junglePart(env),
  ...positionPart(env),
  ...recallPart(env),
  ...stepPart(env),
  ...v3Part(env),
});
