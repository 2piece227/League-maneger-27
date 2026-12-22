// 게임 자료의 타입: 선수 · 팀 · 커리어 상태(App.state) · 저장 파일
//   실제 커리어를 400일 돌려 나온 값으로 적었다. ?가 붙은 칸은 없을 수 있다 (예전 세이브 · 아직 안 생긴 값)
//   안쪽 모양을 아직 정하지 않은 칸은 Dict — 그 기능을 고칠 때 좁힌다
import type { DraftState } from '../draft/types';
import type { Dict } from '../engine/types';

/** 날짜 'YYYY-MM-DD' */
export type Day = string;
/** 선수 id · 팀 id · 대회 id (예: '2027:lck-cup') · 경기 id (예: '2027-m0') */
export type PlayerId = string;
export type TeamId = string;
export type EventId = string;
export type MatchId = string;

// ---------- 선수 ----------
/** 능력치 묶음 (1~20). role은 포지션마다 칸 이름이 다르다 */
export interface PlayerAttributes {
  physical: Record<string, number>; macro: Record<string, number>; mental: Record<string, number>;
  role: Record<string, number>;
  /** consistency · ambition · loyalty · potential */ hidden: Record<string, number>;
}
/** 선수 · 코치 한 명 (코치는 role 'COACH', 능력치 · OVR이 없다) */
export interface Player {
  id: PlayerId; team: TeamId; name: string; realName: string; nativeName: string; nation: string;
  /** TOP · JGL · MID · BOT · SUP · COACH */ role: string;
  birthdate: Day; age: number; photo: string | null; contractEnd: Day | null;
  attributes: PlayerAttributes; ovr: number;
  /** 지금 실력 · 잠재력 (소수점) */ ca: number; pa: number;
  /** 무소속 */ free?: boolean; /** 후보 */ sub?: boolean;
  /** 'cl' 2군 · 'ac' 아카데미 · 없으면 1군 */ level?: string;
  /** exempt · served · none */ military?: string; militaryWhy?: string;
  sourcePage?: string; lastTeam?: TeamId;
  /** 게임이 만든 선수 (아카데미) */ gen?: boolean; org?: string; age0?: number; grade?: string; joined?: Day; ca0?: number; evalCa?: number; pro?: Day;
  made?: boolean; synth?: boolean; synthName?: boolean; nationGuess?: boolean;
  /** 데이터 원본의 소속 · 계약 (되돌릴 때 쓴다) */ _o?: { team: TeamId; free: boolean; end?: Day | null };
  _sc?: number | null;
  [k: string]: any;
}
/** 선수와 그 팀 (Player.find · Player.all이 돌려주는 짝) */
export interface PlayerHit { p: Player; t: Team }

// ---------- 팀 ----------
export interface Team {
  id: TeamId; name: string; short: string; city: string; color: string; logo: string; photo: string | null;
  /** LCK · LPL · LEC · LCS (무소속 묶음은 null) */ league: string;
  /** 명성 · 평판 · 재정 등급 */ fame: number; rep: number; fin: number;
  tags: string[]; boardGoal: string; budget: string; sourcePage: string; rosterFrom: string;
  players: Player[]; /** 2군 */ cl: Player[]; /** 코치 */ staff: Player[]; clStaff: Player[]; academy?: Player[];
  clTeam?: { id: string; name: string; short: string; logo: string; color: string; [k: string]: any };
  [k: string]: any;
}

// ---------- 계약 · 메시지 · 경기 결과 ----------
export interface ContractInfo {
  /** 연봉 (억) */ salary: number; end: Day; team?: TeamId; option: string | null; promise: string | null;
  bonus: any[]; signing: number; years: number | null; buyout: number | null; signed: Day | null; core?: boolean;
  [k: string]: any;
}
/** 받은 메시지 */
export interface Message {
  id: string; date: Day; time: string; /** normal · todo … */ priority: string; read: boolean; isNew: boolean;
  from: { name: string; role: string; photo?: string | null }; subject: string; body: string; link?: string;
  /** 답해야 넘어가는 선택지 */ choices?: { label: string; act: string; arg?: any; reply?: string; [k: string]: any }[];
  ctx?: Dict; [k: string]: any;
}
/** 끝난 경기 하나 (state.season의 한 칸) */
export interface MatchResult {
  e: EventId; t1: TeamId; t2: TeamId; s1: number; s2: number; /** 이긴 쪽 1 · 2 */ w: number;
  games: { win: TeamId; /** 초 */ t: number; k: Record<string, number>; mvp: PlayerId; teams: Record<string, TeamId>; s: any[][]; [k: string]: any }[];
  [k: string]: any;
}

/** 일정의 경기 하나 (Schedule.all의 한 칸) */
export interface ScheduledMatch {
  id: MatchId; event: EventId; league: string; year: number; /** 시작 시각 'YYYY-MM-DDTHH:MM' */ t: string; t1: TeamId; t2: TeamId; bo: number;
  [k: string]: any;
}
/** 대회 · 스플릿 하나 (Schedule.events의 한 칸) */
export interface LeagueEvent {
  id: EventId; league: string; name: string; kind: string; year: number; start: Day; end: Day; /** 일정이 공개되는 날 */ pub: Day; /** 지난 시즌 기록 */ past?: boolean;
  [k: string]: any;
}

// ---------- 커리어 상태 (App.state = 저장되는 것 전부) ----------
export interface ManagerInfo { name: string; displayName?: string; reputation: number; nation?: string; background: { type: string; [k: string]: any }; [k: string]: any }
export interface GameSettings { skipIntro: boolean; simSpeed: string; volume: number; autosave: boolean; [k: string]: any }

export interface GameState {
  settings: GameSettings; manager: ManagerInfo; /** 맡은 팀 (무직이면 없음) */ teamId: TeamId; leagueId: string;
  /** 커리어 번호 (무작위의 바탕) */ seed: string; cid?: string; /** 오늘 */ date?: Day;
  /** 판타지 모드의 상태 */ fantasy?: Dict; /** 레거시 모드의 해 */ legacy?: any;
  /** 비거주 선수 규정 (3.0.0 새 커리어부터) */ impRule?: boolean;

  // 사람 · 계약
  market: { contracts: Record<PlayerId, ContractInfo>; moves: Record<PlayerId, TeamId>; bids: Dict[]; news: Dict[]; neg: Dict; [k: string]: any };
  mgrContract: Dict; life: { mil: Record<PlayerId, Dict>; retired: Record<PlayerId, Dict>; [k: string]: any };
  dev: Record<PlayerId, { ca: number; pa: number; attributes: PlayerAttributes; evalCa?: number; [k: string]: any }>;
  gen: Record<PlayerId, Player>; squad: Record<PlayerId, string>; starters: Record<string, PlayerId>; loans: Record<PlayerId, Dict>;
  shortlist: PlayerId[]; joinT: Record<PlayerId, { team?: TeamId; date: Day }>; chist: Record<PlayerId, Dict[]>; careerT: Record<PlayerId, Dict[]>;

  // 메시지 · 관계 · 컨디션
  inbox: Message[]; msgSeq: number;
  /** 이사회 · 선수단 · 팬 · 언론 신뢰 (0~100) */ rel: { board: number; squad: number; fans: number; media: number; [k: string]: number };
  relp: Record<PlayerId, number>; relLog: Record<PlayerId, { d: Day; v: number; why: string }[]>; morale: Record<PlayerId, number>;
  cond: { f: Record<PlayerId, number>; streak: Record<TeamId, number>; season: number | null; hist?: Record<PlayerId, number[]>; floor?: Record<PlayerId, number>; [k: string]: any };

  // 돈
  fin: { bal: Record<TeamId, number>; [k: string]: any }; ledger: { date: Day; label: string; amount: number }[];

  // 시즌 · 대회
  season: Record<MatchId, MatchResult>; champs: Record<EventId, TeamId>; swiss: Record<EventId, Dict>; kespa: Record<EventId, Dict>; reg: Record<EventId, Dict>;
  scrims: Dict[]; draft?: DraftState | null; locker?: Dict | null; cupDraft?: Dict;
  /** 시상 · 투표 */ aw: Dict;

  // 밴픽 · 메타 · 훈련
  patch: { list: Dict[]; adj: Record<string, number>; data: Record<string, Record<string, number>>; next?: Dict; [k: string]: any };
  /** 숙련도 기록: 선수 → 챔피언 */ mx: Record<PlayerId, Record<string, { g: number; w: number; k: number; d: number; a: number; s: number }>>;
  meta2: Dict; training: { preset: string; grid: string[][]; [k: string]: any };

  /** 나머지: 한 번만 고치는 표시(…Fix1 · …V2)와 기능별 작은 기록 */
  [k: string]: any;
}

// ---------- 저장 파일 ----------
export interface SaveData {
  /** 저장 형식 번호 (save/migrate.ts) */ version: number; /** ISO 시각 */ savedAt: string; date: Day; label: string; fantasy: boolean; legacy?: number;
  team: { id: TeamId; short: string; logo: string; league: string } | null; state: Omit<GameState, 'settings'>;
}

// ---------- 게임 전역 객체 (모듈마다 $.이름으로 부른다) ----------
//   많이 쓰는 것만 적었다. 나머지 이름 · 함수는 아직 any
export interface AppGlobal {
  state: GameState; /** 커리어를 하고 있다 (메인 화면이면 false) */ careerActive: boolean;
  db: { leagues: Dict[]; teams: Team[]; history: Dict; source: string; /** 무소속 묶음 */ free?: Team; [k: string]: any };
  current: Dict; show(name: string, ...a: any[]): any;
  [k: string]: any;
}
export interface PlayerGlobal {
  all(): PlayerHit[]; find(id: PlayerId | null | undefined): PlayerHit | null;
  salary(p: Player, t: Team): number; value(p: Player, t: Team): number; /** '12.5억' */ money(v: number): string; /** 계약이 끝나기까지 */ days(p: Player): number | null;
  [k: string]: any;
}
export interface ClockGlobal { /** 커리어 시작일 */ START: Day; today(): Day; year(d?: Day): number; set(d: Day): void; [k: string]: any }
export interface FmtGlobal { dow(d: Day): string; date(d: Day): string; dayLabel(d: Day): string; /** a → b 며칠 */ daysBetween(a: Day, b: Day): number; dateTime(t: string): string; [k: string]: any }
export interface RosterGlobal { /** 우리 팀 */ team(): Team; [k: string]: any }
export interface ScheduleGlobal {
  events: LeagueEvent[]; all: ScheduledMatch[]; /** 대진이 공개된 경기만 */ matches: ScheduledMatch[]; byEvent: Record<EventId, LeagueEvent>;
  /** 지금 시즌의 해 */ season(today?: Day): number; worldsEnd(year: number): Day; team(id: TeamId | null | undefined): Team | null | undefined;
  eventOf(m: ScheduledMatch): LeagueEvent | undefined; forTeam(id: TeamId): ScheduledMatch[]; forLeague(league: string): ScheduledMatch[]; opponent(m: ScheduledMatch, id: TeamId): Team | null | undefined;
  [k: string]: any;
}
export interface ContractGlobal { of(p: Player, t: Team): ContractInfo; rec(id: PlayerId): ContractInfo | null; addYears(d: Day, n: number): Day; seasonEnd(t: Team): Day; [k: string]: any }
export interface StoreGlobal { addDays(d: Day, n: number): Day; get(k: string): any; set(k: string, v: any, ...a: any[]): boolean; del(k: string): void; [k: string]: any }
/** 화면 공용 이름표 · 색 · 무작위 */
export interface GGlobal { ROLES: string[]; ROLE_KO: Record<string, string>; /** 0~1, 같은 열쇠면 늘 같은 값 */ rand(key: any, salt?: any): number; nationName(n: string): string; [k: string]: any }
export interface UIGlobal { esc(s: any): string; toast(msg: string, ms?: number): void; [k: string]: any }
export interface KnownGlobals {
  App: AppGlobal; Player: PlayerGlobal; Clock: ClockGlobal; Fmt: FmtGlobal; Roster: RosterGlobal; Schedule: ScheduleGlobal; Contract: ContractGlobal; Store: StoreGlobal; G: GGlobal; UI: UIGlobal;
}
