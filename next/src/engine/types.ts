// 경기 엔진 타입 (4단계 정리 · 1차): 경기 상태(g) · 경기 속 선수 · 교전의 주요 칸만 적는다
//   나머지 칸은 아직 [이름: string]: any — 타입을 더 붙이면서 줄여 간다 (계획 문서 4단계 '남은 2차 작업')
export type Side = 'B' | 'R';
export type Role = 'TOP' | 'JGL' | 'MID' | 'BOT' | 'SUP';
export type Pt = [number, number];   // [x, y] (맵 0~100)
/** 느슨한 칸 묶음 (해설 값 · 설정 등) */
export type Dict = Record<string, any>;

/** 경기 속 선수 (g.pl의 한 칸) */
export interface MatchPlayer {
  /** 'B' | 'R' */ side: string; /** TOP · JGL · MID · BOT · SUP */ role: string; c: string; name: string; ovr: number;
  pos: Pt; hp: number; /** 부활 시각 (살아 있으면 0 · false) */ dead: any; recall: number;
  k: number; d: number; a: number; gold: number;
  [k: string]: any;
}

/** 진영 하나 (g.side.B / g.side.R) */
export interface TeamSide {
  /** 'B' | 'R' */ k: string; kills: number; drag: any[];
  [k: string]: any;
}

/** 교전 하나 (g.fights의 한 칸) */
export interface Fight {
  id: number; at: Pt; r: number; t0: number; mem: Set<MatchPlayer>;
  [k: string]: any;
}

/** 경기 상태 (Sim.create가 만들고 Sim.step이 1초씩 진행) */
export interface Game {
  /** 경기 시각 (초) */ t: number;
  /** 경기 무작위 (시드 고정) */ r: () => number;
  /** 중계 문구용 무작위: 경기 결과에 영향을 주지 않는다 */ tr: () => number;
  S: any; over: any; feed: any[]; comm: any[]; ev: any[]; kills: any[]; fx: any[]; calm: number;
  pl: MatchPlayer[]; /** 진영 (B · R) */ side: Record<string, TeamSide>; fights: Fight[];
  [k: string]: any;
}

/** 엔진 파트가 돌려주는 객체: 메서드가 여러 파일에 나뉘어 Sim에 합쳐지므로 this는 느슨하게 (값은 그대로 돌려준다) */
export const part = <T>(o: T & ThisType<any>): T => o;
