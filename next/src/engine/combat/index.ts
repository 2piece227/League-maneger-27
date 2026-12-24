// 전투 v3 (5단계 1차 옮김): 옛 파일 13개를 옛 index.html 순서대로 설치한다
//   Sim3 · Kit3 · Items3 · Champs3는 먼저 빈 객체로 만들고(createShells), 각 파일이 채운다. 훅(Sim3.hook) · 챔피언 등록(Kit3.add) 순서가 결과를 정한다
import * as combat3 from './combat3';
import * as items3 from './items3';
import * as champs3 from './champs3';
import * as kit3 from './kit3';
import * as kitsA from './kits-a';
import * as kitsBCDE from './kits-bcde';
import * as kitsFGHIJ from './kits-fghij';
import * as kitsKL from './kits-kl';
import * as kitsMNO from './kits-mno';
import * as kitsPQR from './kits-pqr';
import * as kitsS from './kits-s';
import * as kitsTUV from './kits-tuv';
import * as kitsWXYZ from './kits-wxyz';
import * as kitsOld from './kits-old';
import * as kitsPast from './kits-past';

/** 설치 순서 = 옛 파일 이름 (정답지 대조 도구가 옛 파일 자리에 끼운다) */
export const ORDER = [
  ['combat3.js', combat3], ['items3.js', items3], ['champs3.js', champs3], ['kit3.js', kit3],
  ['kits3/a.js', kitsA], ['kits3/bcde.js', kitsBCDE], ['kits3/fghij.js', kitsFGHIJ], ['kits3/kl.js', kitsKL], ['kits3/mno.js', kitsMNO],
  ['kits3/pqr.js', kitsPQR], ['kits3/s.js', kitsS], ['kits3/tuv.js', kitsTUV], ['kits3/wxyz.js', kitsWXYZ],
  ['kits3/old.js', kitsOld],   // 레거시: 리메이크 전 챔피언 (따로 담아만 둔다)
  ['kits3/past.js', kitsPast],   // 레거시: 방식이 바뀐 챔피언의 예전 스킬 (담아만 둔다)
] as const;

/** 전투 엔진의 빈 객체 (Sim3는 판단 엔진 Sim2를 물려받는다) */
export const createShells = (Sim2: object) => ({ Sim3: Object.create(Sim2), Kit3: {}, Items3: {}, Champs3: {} });
