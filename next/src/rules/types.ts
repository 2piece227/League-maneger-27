// 그해 규칙 한 벌. 게임 모듈은 모드를 묻지 않고 rulesAt(날짜)의 답만 본다
/** 오브젝트: 지금 게임과 다른 것만 적는다 (초) */
export interface ObjectiveRules {
  /** 공허 유충이 나오는가 */
  grubs: boolean;
  /** 전령 [등장, 사라짐] */
  herald: [number, number];
  /** 전령을 [이 시각 전에 잡으면, 이만큼 뒤] 한 번 더 */
  heraldAgain: [number, number];
}
export interface EraRules {
  /** 피어리스 드래프트 (같은 시리즈에서 쓴 챔피언을 다시 못 고른다) */
  fearless: boolean;
  /** 새 시즌 기본 메타를 그해 실제 프로 밴픽 자료로 둔다 (끄면 게임 안 기록과 섞는다) */
  realMeta: boolean;
  /** 시작 아이템: now = 정글 펫 · 세계 지도집, s12 = 잉걸불 칼 · 서폿 퀘스트 아이템 넷 */
  startItems: 'now' | 's12';
  /** 커리어 기록을 랭킹에 올린다 */
  ranking: boolean;
  /** 샐러리캡 · 사치세가 있는 리그 */
  salaryCap: string[];
  /** null = 지금 게임 그대로 */
  objectives: ObjectiveRules | null;
}
