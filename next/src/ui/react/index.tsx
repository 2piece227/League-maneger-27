// React로 옮긴 화면을 옛 코드에서 부르는 입구: 이름이 show…면 화면(상자) 전체, open…이면 팝업, mount…면 화면 한쪽
import type { ReactNode } from 'react';
import { lazyGlobals } from '../../core/env';
import { GLOBALS, type Game, type Globals } from './game';
import { mountReact, openModal, openStage, showReact, type Stage } from './mount';
import { ChampStats } from './screens/ChampStats';
import { MatchHistory } from './screens/MatchHistory';
import { NewsPage } from './screens/News';
import { PlayTime, PlayTimePage } from './screens/PlayTime';
import { PlayerStats } from './screens/PlayerStats';
import { ReportBody, ReportTitle, ResultsPage } from './screens/Results';
import { Standings } from './screens/Standings';
import { Compare } from './screens/Compare';
import { Condition } from './screens/Condition';
import { Contracts } from './screens/Contracts';
import { MasteryPage } from './screens/Mastery';
import { RelationsPage } from './screens/Relations';
import { Roster } from './screens/Roster';
import { Academy, Challengers } from './screens/SecondTeam';
import { SoloQPage } from './screens/SoloQ';
import { PersonalTraining, PracticePicker, Scrims, TeamTraining } from './screens/Training';
import { BoardPage, HistoryPage, MeetingRoom } from './screens/Board';
import { ChallengesPage } from './screens/Challenges';
import { FinancePage, SalaryCap, SponsorOffers, Sponsors } from './screens/Finance';
import { FreeAgents, OffersPage, RetiredPage, SearchPage, ShortlistPage, TeamsPage, YouthPage } from './screens/Recruit';
import { CoachFindPage, StaffPage } from './screens/Staff';
import { OddsSheet, CardVersus } from './screens/FantasyCard';
import { BestTeam, BulkSell, ClubPage, CollectionPage, MatInfo, type BestPick, type BulkSale } from './screens/FantasyClub';
import { CouponPage, DailyPage, EventHead, EventPage, TradePage } from './screens/FantasyEvents';
import { DraftChat, OnlinePage, OnlineStage, SetResult } from './screens/FantasyOnline';
import { RankingBoard, RankingPage } from './screens/Ranking';
import { PackStage, type PackSceneProps } from './screens/FantasyPlay';
import { CardProfile, StaffProfile, type CardAct, type ProfileData } from './screens/FantasyProfile';
import { BoardsDone, PackInfo, PuzzleOdds, PuzzlePage, PuzzleStage, type Pull } from './screens/FantasyPuzzle';
import { FantasySetup } from './screens/FantasySetup';
import { ShopPage } from './screens/FantasyShop';
import { Upgrade, type UpView } from './screens/FantasyUpgrade';
import { Settings, type SettingsOptions } from './Settings';

const game = lazyGlobals(GLOBALS) as Globals;

export const mountSettings = (box: Element, settings: Game, options: SettingsOptions = {}) => mountReact(box, game, <Settings game={game} settings={settings} options={options} />);
export const mountPlayTime = (box: Element, play: Game) => mountReact(box, game, <PlayTime play={play} />);
export const showPlayTime = (el: Element, play: Game) => showReact(el, game, <PlayTimePage play={play} />);
export const showNews = (el: Element, news: Game, items: Game[]) => showReact(el, game, <NewsPage news={news} items={items} />);
export const showPlayerStats = (el: Element, stats: Game) => showReact(el, game, <PlayerStats stats={stats} />);
export const showChampStats = (el: Element, ledger: Game) => showReact(el, game, <ChampStats ledger={ledger} />);
export const showStandings = (el: Element, match: Game) => showReact(el, game, <Standings match={match} />);
export const showMatchHistory = (el: Element, match: Game) => showReact(el, game, <MatchHistory match={match} />);
export const showResults = (el: Element, results: Game) => showReact(el, game, <ResultsPage results={results} />);
export const openReport = (m: Game, r: Game, upset: boolean) => openModal(game, { title: <ReportTitle m={m} r={r} upset={upset} />, body: <ReportBody m={m} r={r} upset={upset} /> });

// 선수단
export const showRoster = (el: Element, roster: Game) => showReact(el, game, <Roster roster={roster} />);
export const showCondition = (el: Element, player: Game) => showReact(el, game, <Condition player={player} />);
export const showContracts = (el: Element, view: Game) => showReact(el, game, <Contracts view={view} />);
export const showCompare = (el: Element, player: Game) => showReact(el, game, <Compare player={player} />);
export const showMastery = (el: Element, mastery: Game) => showReact(el, game, <MasteryPage mastery={mastery} />);
export const showRelations = (el: Element, data: Game) => showReact(el, game, <RelationsPage data={data} />);
export const showChallengers = (el: Element, squad: Game) => showReact(el, game, <Challengers squad={squad} />);
export const showAcademy = (el: Element, squad: Game) => showReact(el, game, <Academy squad={squad} />);

// 훈련
export const showTeamTraining = (el: Element, training: Game) => showReact(el, game, <TeamTraining training={training} />);
export const showPersonalTraining = (el: Element, training: Game) => showReact(el, game, <PersonalTraining training={training} />);
export const showScrims = (el: Element, training: Game) => showReact(el, game, <Scrims training={training} />);
export const showSoloQ = (el: Element, soloq: Game) => showReact(el, game, <SoloQPage soloq={soloq} />);
export function openPracticePicker(p: Game, choose: (champ: string) => void, actions: Game[]) {
  const close = openModal(game, { title: `${p.name} 연습 챔피언`, body: <PracticePicker p={p} onPick={c => { close(); choose(c); }} />, actions });
}

// 영입
export const showSearch = (el: Element, recruit: Game) => showReact(el, game, <SearchPage recruit={recruit} />);
export const showShortlist = (el: Element, recruit: Game) => showReact(el, game, <ShortlistPage recruit={recruit} />);
export const showFreeAgents = (el: Element, recruit: Game) => showReact(el, game, <FreeAgents recruit={recruit} />);
export const showTeams = (el: Element, recruit: Game) => showReact(el, game, <TeamsPage recruit={recruit} />);
export const showOffers = (el: Element) => showReact(el, game, <OffersPage />);
export const showYouth = (el: Element, view: Game) => showReact(el, game, <YouthPage view={view} />);
export const showRetired = (el: Element, view: Game) => showReact(el, game, <RetiredPage view={view} />);
export const showCoachFind = (el: Element, find: Game) => showReact(el, game, <CoachFindPage find={find} />);

// 구단 · 업적
export const showFinance = (el: Element, club: Game) => showReact(el, game, <FinancePage club={club} />);
export const showSalaryCap = (el: Element, club: Game) => showReact(el, game, <SalaryCap club={club} />);
export const showSponsors = (el: Element, club: Game, find: (slot: number, redraw: () => void) => void) => showReact(el, game, <Sponsors club={club} onFind={find} />);
export function openSponsorOffers(slot: number, offers: Game[], sign: (offer: Game) => void) {
  let at = 0;
  openModal(game, { title: `${game.Fin.SLOTS[slot][0]} 스폰서 제안`, body: <SponsorOffers slot={slot} offers={offers} onPick={i => { at = i; }} />, actions: [{ label: '나중에' }, { label: '계약', primary: true, onClick: () => sign(offers[at]) }] });
}
export const showStaff = (el: Element, club: Game) => showReact(el, game, <StaffPage club={club} />);
export const showBoard = (el: Element, club: Game) => showReact(el, game, <BoardPage club={club} />);
export const showMeeting = (el: Element, meet: Game) => showReact(el, game, <MeetingRoom meet={meet} />);
export const showHistory = (el: Element, club: Game) => showReact(el, game, <HistoryPage club={club} />);
export const showChallenges = (el: Element, chal: Game) => showReact(el, game, <ChallengesPage chal={chal} />);

// 판타지
export const showShop = (el: Element, packs: Game, redraw: () => void) => showReact(el, game, <ShopPage packs={packs} redraw={redraw} />);
/** 확률표. onClose: 닫으면 돌아갈 창 (예: 보상 팩 정보) */
export function openOdds(pk: Game, onClose?: () => void) {
  const st = openStage(game, 'pk-ov'), close = () => { st.close(); onClose?.(); };
  const draw = () => st.draw(<OddsSheet pk={pk} onClose={close} onPick={v => { pk = { ...pk, [pk.choose]: v }; draw(); }} />);
  draw(); st.el.onclick = e => { if (e.target === st.el) close(); };
}
/** 카드 프로필 무대. act: 아래 할 일 단추를 누르면 (무대를 닫은 뒤) */
function openProfile(className: string, act: ((key: string) => void) | undefined, view: (pick: (key: string) => void, close: () => void) => ReactNode) {
  const st = openStage(game, className); st.draw(view(k => { st.close(); act?.(k); }, st.close));
  st.el.onclick = e => { if (e.target === st.el) st.close(); };
}
export const openCardProfile = (className: string, data: ProfileData, act?: (key: string) => void) => openProfile(className, act, (pick, close) => <CardProfile data={data} onAct={pick} onClose={close} />);
export const openStaffProfile = (className: string, data: { x: Game; yy: number; traits: [string, string][]; acts?: CardAct[] }, act?: (key: string) => void) => openProfile(className, act, (pick, close) => <StaffProfile {...data} onAct={pick} onClose={close} />);
/** 팩 열기 무대: 장면을 그리는 함수 · 닫는 함수 · 상자를 돌려준다 */
export function openPackStage(className: string): Stage & { scene: (p: PackSceneProps) => void } {
  const st = openStage(game, className); return { ...st, scene: p => st.draw(<PackStage {...p} />) };
}
export const showClub = (el: Element, fz: Game) => showReact(el, game, <ClubPage fz={fz} el={el} />);
export const showCollection = (el: Element, fz: Game) => showReact(el, game, <CollectionPage fz={fz} />);
export const openMatInfo = (c: Game, name: string, power: number, actions: Game[]) => openModal(game, { title: `강화 재료 · ${name}`, body: <MatInfo c={c} power={power} />, actions });
export const openBulkSell = (title: string, sale: BulkSale, sell: () => boolean | void) => openModal(game, { title, body: <BulkSell sale={sale} />, actions: [{ label: '취소' }, { label: '판매', primary: true, onClick: sell }] });
export const openBestTeam = (data: { players: [string, string, string][]; coaches: [string, string, string][] | null }, pick: BestPick, apply: () => void) => openModal(game, { title: '최적 팀 자동 구성', body: <BestTeam {...data} pick={pick} />, actions: [{ label: '취소' }, { label: '구성하기', primary: true, onClick: apply }] });
export function openUpgradeStage(): Stage & { view: (v: UpView) => void } {
  const st = openStage(game, 'ug-stage'); return { ...st, view: v => st.draw(<Upgrade v={v} />) };
}
/** 창단 무대. draw(): fz.S를 고친 뒤 다시 그린다 */
export function openSetupStage(fz: Game): Stage & { redraw: () => void } {
  const st = openStage(game, 'fz-stage'); return { ...st, redraw: () => st.draw(<FantasySetup fz={fz} />) };
}
// 이벤트
export const showDaily = (el: Element, ev: Game, redraw: () => void, claim: () => void) => showReact(el, game, <DailyPage ev={ev} onReset={redraw} onClaim={claim} />);
export const showCoupons = (el: Element, list: Parameters<typeof CouponPage>[0]['list'], use: (code: string) => void) => showReact(el, game, <CouponPage list={list} onUse={use} />);
export const showEvent = (el: Element, ev: Game, e: Game, redraw: () => void) => showReact(el, game, <EventPage ev={ev} e={e} redraw={redraw} />);
export const showNoEvent = (el: Element) => showReact(el, game, <><EventHead title="기간 이벤트" desc="기간 한정 이벤트가 여기에 열립니다." /><div className="card"><p className="pk-note" style={{ textAlign: 'center', padding: '40px 0' }}>지금 진행 중인 기간 이벤트가 없습니다. 새 이벤트가 열리면 여기에서 알려 드릴게요.</p></div></>);
export const showPuzzle = (el: Element, ev: Game, redraw: () => void) => showReact(el, game, <PuzzlePage ev={ev} redraw={redraw} />);
export const showTrade = (el: Element, ev: Game, redraw: () => void) => showReact(el, game, <TradePage ev={ev} redraw={redraw} />);
export const openPackInfo = (title: string, pk: Game, n: number, actions: Game[]) => openModal(game, { title, body: <PackInfo pk={pk} n={n} />, actions });
export const openBoardsDone = (boards: string[]) => openModal(game, { title: '🧩 퍼즐판 완성', body: <BoardsDone boards={boards} />, actions: [{ label: '확인', primary: true }] });
export function openPuzzleOdds() {
  const st = openStage(game, 'pk-ov'); st.draw(<PuzzleOdds onClose={st.close} />); st.el.onclick = e => { if (e.target === st.el) st.close(); };
}
export function openPuzzleStage(n: number, pulls: Pull[], coin: number, done: string[]): Stage & { step: (step: number) => void } {
  const st = openStage(game, 'pk-stage f-none pz-stage'); return { ...st, step: step => st.draw(<PuzzleStage step={step} n={n} pulls={pulls} coin={coin} done={done} />) };
}
// 라인별 카드 비교: 다음 경기 화면에 끼우기 · 밴픽 전에 뜨는 창
const lastModal = () => Array.from(document.querySelectorAll('.modal-back > .modal')).pop()!;
export const addCardVersus = (el: Element, my: Game, opp: Game) => mountReact(el, game, <CardVersus my={my} opp={opp} />);
export function openCardVersus(my: Game, opp: Game, actions: Game[]) {
  openModal(game, { title: '오늘의 매치업', body: <CardVersus my={my} opp={opp} />, actions }); lastModal().classList.add('vs-modal');
}
// 랭킹
export const showRanking = (el: Element, rk: Game, def: string) => showReact(el, game, <RankingPage rk={rk} def={def} />);
export function openRanking(rk: Game, def: string) {
  openModal(game, { title: '랭킹', body: <RankingBoard rk={rk} def={def} popup />, actions: [{ label: '닫기' }] }); lastModal().classList.add('rk-modal');
}
// 온라인 대련
export const showOnline = (el: Element, ol: Game) => showReact(el, game, <OnlinePage ol={ol} />);
export const addDraftChat = (el: Element, ol: Game) => mountReact(el, game, <DraftChat ol={ol} />);
export const showSetResult = (el: Element, ol: Game) => showReact(el, game, <SetResult ol={ol} />);
/** 대련 무대. paint(단계, 가운데 칸 열쇠) */
export function openOnlineStage(ol: Game): Stage & { paint: (sub: string, bodyKey: string) => void } {
  const st = openStage(game, 'ol-stage'); return { ...st, paint: (sub, bodyKey) => st.draw(<OnlineStage ol={ol} sub={sub} bodyKey={bodyKey} />) };
}
