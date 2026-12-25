// 판타지 · 카드팩 · 온라인 대전 · 랭킹 · 서버 지갑 · 조작 감지 (3.0.0 9단계): 옛 js/packs.js + fantasy.js + fzai.js + online.js + online-match.js + ranking.js + wallet.js + fzsrv.js + fzverify.js + fzdraw.js + fzduel.js + guard.js
//   1차는 그대로 옮김 (감싸기도 옛 순서대로). 화면(Views)은 10단계
//   Guard.fromGame: 게임 코드에서 온 호출인지 스택 주소로 본다 — 새 구조에서는 게임 코드가 next-build/game.js에 있어 그 주소도 게임 코드로 본다
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
export { ENV, link } from './env';
export { PackFX } from './pack-fx';
export { Packs } from './packs';
import { Fantasy } from './club';
export { Fantasy };
export { FzEvent } from './events';
import './puzzle';
export { FzAI } from './ai';
export { Online } from './online';
export { Ranking } from './ranking';
export { Wallet } from './wallet';
export { FzSrv } from './server';
export { FzVer } from './verify';
export { FzDraw } from './draw';
export { Guard } from './guard';

// 옛 파일 자리마다 부르는 연결 (tools/golden/career-next.js). 번호 = 부르는 순서
export { install as install1 } from './packs';
export { install as install3 } from './ai';
export { install as install4 } from './online';
export { install as install5 } from './online-match';
export { install as install6 } from './ranking';
export { install as install7 } from './wallet';
export { install as install8 } from './server';
export { install as install9 } from './verify';
export { install as install10 } from './draw';
export { install as install11 } from './duel';
export { install as install12 } from './guard';
import { install as career } from './club';
import { install as events } from './events';
import { install as xmas, Xmas } from './xmas';
export function install2() { career(); events(); xmas(); Fantasy.santa = () => Xmas.squad(); }
