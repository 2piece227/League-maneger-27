// 경기 입력: 경기 하나를 돌리는 데 필요한 "게임 바깥" 값 전부
//   옛 엔진은 Sim.create(S)에서 전역(App.state · Player · Cond · Coach · Traits · Mastery · Patch · Schedule)을 직접 읽었다
//   새 엔진은 이 덩어리 하나와 고정 데이터(챔피언 · 아이템 · 상성표 — data/*.json)만 받는다 → 브라우저 · 서버 어디서든 같은 결과
//   tools/golden/record.js가 옛 코드로 이 값을 만들어 정답지에 함께 남긴다 (같은 이름 · 같은 뜻)

export type Side = 'B' | 'R';
export type Role = 'TOP' | 'JGL' | 'MID' | 'BOT' | 'SUP';
export const ROLES: readonly Role[] = ['TOP', 'JGL', 'MID', 'BOT', 'SUP'];

/** 밴픽 지시 (옛 Draft.insOf) */
export interface Instructions {
  aggr: 'safe' | 'norm' | 'aggr';
  obj: string;
  setup: string;
  target: string;
  vision: string;
  focus: string;   // 'none' | 라인
}

/** 조합 성향 (옛 Style.comp) */
export interface CompStyle {
  early: number; late: number; fight: number; pick: number; split: number; poke: number;
  engage: number; peel: number; front: number; ap: number; n: number;
}

export interface SideInput {
  team: { id: string; name: string; short: string; league: string };
  coach: number;              // 옛 Coach.tacticFor — 코치 전술 능력치 (6~20)
  coachTraits: string[];      // 옛 Coach.team(t).traits (예: 'teamfight' · 'macro-god' · 'comeback-arch')
  fit: number;                // 옛 Draft.fitTotal (없으면 50)
  picks: string[];            // 고른 순서대로 챔피언 id (시너지 · 조합 성향 합을 옛 코드와 같은 순서로 더해야 소수점까지 같다)
  syn: number;                // 픽 조합 시너지 합 (옛 Stats.synergy: wr - .5 합)
  tac: string;                // 팀 작전 (옛 S.tactics[k].team, 없으면 'bal')
  ins: Instructions;
  focus: string | null;       // 공략 라인 (지시 우선, 없으면 라커룸 계획)
  comp: CompStyle;
  condTeam: number;           // 옛 Cond.team — 팀합 + 소통 (특성의 팀 사기 더하기 전)
}

export interface PlayerInput {
  side: Side;
  role: Role;
  c: string;                  // 챔피언 id
  pid: string | null;         // 선수 id (공석이면 null)
  name: string;
  ovr: number;                // 경기 OVR: 기본 + 라커룸 한마디 + 컨디션 (특성 보정 전)
  attributes: Record<string, number>;
  traits: string[];           // 특성 id (판타지 아이콘 카드는 'ic:카드' 같은 전용 id)
  traitFx: Record<string, Record<string, number>>;  // 특성마다 효과 (옛 Traits.byId[id].fx). 경기에서는 차례로 Object.assign해 합친다
  mainTop3: string[];         // 숙련도 판수 상위 3 챔피언 (특성 mainOvr용)
  mastTop4: string[];         // 숙련도 점수 상위 4 챔피언 (해설: 상대가 주력 챔피언을 밴했나)
  cond: number;               // 옛 Cond.of — 컨디션 (특성 carryTeam용)
  m: number; sig: boolean;    // 숙련도 · 시그니처 (옛 Draft.mast)
  patch: number;              // 패치 강도 (옛 Patch.pow)
  meta: number;               // 메타 점수 (옛 Draft.meta)
  roleTac: string | undefined;// 포지션 작전 (옛 S.tactics[k].roles[role])
}

export interface MatchInput {
  id: string;                 // 시드: 옛 S.id (무작위 흐름 = seeded(id + ':sim'))
  gameNo: number;
  big: boolean;               // 플레이오프 · 국제대회
  decider: boolean;           // 5세트 2:2
  rivalry: { name: string; desc: string; score: number } | null;
  patchData: Record<string, Record<string, number>>;  // 패치로 바뀐 챔피언 수치 배율 (옛 App.state.patch.data: 챔피언 → 스킬 글자(Q · W …) 또는 기본 스탯 이름 → +비율)
  bans: Record<Side, string[]>;  // 밴 (해설에 쓴다)
  sides: Record<Side, SideInput>;
  players: PlayerInput[];     // B 다섯 + R 다섯, 진영 안에서는 포지션 순서 (TOP → SUP)
  /** 시리즈 상황 (다전제 2세트부터 중계 · 세트 끝 처리가 읽는다). 없으면 단판 */
  series?: { bo: number; score: Record<string, number>; done: number };
  /** 중계 톤 (옛 Sim.tone: 대회 이름 · 결승 · 순위 · 연승 — 시즌 기록에서 계산한 값을 그대로). 없으면 엔진이 계산 */
  tone?: { big: boolean; decider: boolean; ev: string; final?: boolean; rank: { B: number; R: number } | null; streak: Record<string, number> };
}
