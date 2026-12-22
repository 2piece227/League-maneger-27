// React로 옮긴 화면을 옛 코드에서 부르는 입구: 이름이 show…면 화면(상자) 전체, open…이면 팝업, mount…면 화면 한쪽
import { lazyGlobals } from '../../core/env';
import { GLOBALS, type Game, type Globals } from './game';
import { drawReact, htmlOf, mountReact, openModal, showReact } from './mount';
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
import { Ballot, Sample, VotePopup } from './screens/Awards';
import { BanRow, ChampGrid, DraftBoard, DraftDone, DraftIntro, PickCard, PickReveal, PickSlot, type Side } from './screens/Draft';
import { Tactics, type OnlineTactics } from './screens/DraftTactics';
import { LiveResult, LiveScreen, NoLive } from './screens/Live';
import { LockerRoom, NoLocker } from './screens/Locker';
import { EventPage } from './screens/MatchEvent';
import { CupDraftPage, CupGroups, RegisterPage, SwissPage } from './screens/MatchDraws';
import { NextMatch, Opponent } from './screens/MatchPrep';
import { MetaPage } from './screens/Meta';
import { CoachFindPage, StaffPage } from './screens/Staff';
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

// 경기
export const showNextMatch = (el: Element, match: Game) => showReact(el, game, <NextMatch match={match} />);
export const showOpponent = (el: Element, match: Game) => showReact(el, game, <Opponent match={match} />);
export const showMeta = (el: Element, meta: Game) => showReact(el, game, <MetaPage meta={meta} />);
export const showEvent = (el: Element, page: Game) => showReact(el, game, <EventPage page={page} />);
export const showRegister = (el: Element, reg: Game) => showReact(el, game, <RegisterPage reg={reg} />);
export const showSwiss = (el: Element, swiss: Game) => showReact(el, game, <SwissPage swiss={swiss} />);
export const showCupDraft = (el: Element, cup: Game) => showReact(el, game, <CupDraftPage cup={cup} />);
export const showCupGroups = (el: Element, cup: Game) => showReact(el, game, <CupGroups cup={cup} />);
/** 올프로 감독 투표 용지. submit이 false를 돌려주면 닫지 않는다. cancel: 제출 없이 닫을 때('나중에' · 바탕) */
export function openBallot(data: { year: string; due: string; picks: Record<string, string[]>; cands: Record<string, Game[]> }, { submit, cancel }: { submit: () => boolean; cancel: () => void }) {
  openModal(game, { title: `${data.year} LCK 올프로 투표`, body: <Ballot {...data} />, onBackdrop: cancel, actions: [{ label: '나중에', onClick: cancel }, { label: '투표 제출', primary: true, onClick: submit }] });
}
/** 카드 도감(HTML 글자)에 끼우는 AP26 카드 시안 */
export const voteSample = () => htmlOf(game, <Sample />);
export const openVote = (vote: Game, load: () => Promise<void>) => openModal(game, { title: 'AP26 올프로 투표', body: <VotePopup vote={vote} load={load} />, className: 'vt-modal' });
// 밴픽 · 전술 (Draft.board · tacticsView가 차례마다 다시 부른다)
export const showDraft = (el: HTMLElement, S: Game) => drawReact(el, game, <DraftBoard el={el} S={S} />);
export const showTactics = (el: HTMLElement, S: Game, act: (kind: string, v?: string, key?: string) => void, online?: OnlineTactics) => drawReact(el, game, <Tactics S={S} act={act} online={online} />);
export const showDraftIntro = (el: HTMLElement, S: Game) => showReact(el, game, <DraftIntro S={S} />);
export const showReveal = (el: HTMLElement, S: Game, picks: Game[]) => showReact(el, game, <PickReveal S={S} picks={picks} />);
export const showDone = (el: HTMLElement, S: Game, foot: string) => showReact(el, game, <DraftDone S={S} foot={foot} />);
/** 온라인 대련 보드(아직 HTML 글자)에 끼우는 조각 */
export const champGrid = (el: HTMLElement, S: Game) => showReact(el, game, <ChampGrid S={S} />);
export const draftHtml = {
  slot: (S: Game, k: Side, i: number) => htmlOf(game, <PickSlot S={S} k={k} i={i} />),
  bans: (S: Game, k: Side) => htmlOf(game, <BanRow S={S} k={k} />),
  card: (S: Game) => htmlOf(game, <PickCard S={S} />),
};
export const showLocker = (el: Element, locker: Game, L: Game | null) => showReact(el, game, L ? <LockerRoom locker={locker} L={L} /> : <NoLocker />);
export const showLive = (el: Element, g: Game) => showReact(el, game, <LiveScreen g={g} />);
export const showLiveResult = (el: Element, g: Game, over: boolean, next: () => void, back: () => void) => showReact(el, game, <LiveResult g={g} over={over} next={next} back={back} />);
export const showNoLive = (el: Element, ready: Game | null, start: () => void, quick: () => void) => showReact(el, game, <NoLive ready={ready} start={start} quick={quick} />);
