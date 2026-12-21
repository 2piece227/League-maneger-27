// 밴픽 타입 (6단계 정리 · 1차): 밴픽 상태(S)의 주요 칸만 적는다. 나머지는 [이름: string]: any
/** 한 진영의 픽 */
export interface DraftPick { c: string; role: string; pid?: string; [k: string]: any }
/** 밴픽 상태 (Draft.make가 만들고 act · aiAct가 한 칸씩 채운다) */
export interface DraftState {
  /** 진영별 팀 id */ teams: Record<string, string>;
  bans: { B: string[]; R: string[]; [k: string]: string[] }; picks: { B: DraftPick[]; R: DraftPick[]; [k: string]: DraftPick[] };
  /** 지금 차례 (ORDER 번호) */ step: number; done?: boolean;
  /** 우리 진영 ('B' | 'R' | null = 둘 다 AI) */ us: string | null;
  series: any; tactics: Record<string, any>;
  [k: string]: any;
}
