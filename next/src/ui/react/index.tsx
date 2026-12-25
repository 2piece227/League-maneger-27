// React로 옮긴 화면을 옛 코드에서 부르는 입구: 이름이 show…면 화면(상자) 전체, open…이면 팝업, mount…면 화면 한쪽
import type { ReactNode } from 'react';
import { lazyGlobals } from '../../core/env';
import { GLOBALS, type Game, type Globals } from './game';
import { drawReact, mountReact, openModal, openOverlay, openStage, showReact, type Popup, type Stage } from './mount';
import { AdminPage, type AdminTab } from './screens/settings/Admin';
import { CalendarPage, FixturesPage } from './screens/portal/Calendar';
import { OtherTeamsPage, ProfilePage, RecordPage, ReputationPage, Resume } from './screens/career/Career';
import { LegacyYears } from './screens/career/Legacy';
import { HomePage, MessagesPage } from './screens/portal/Portal';
import { SavesPage, SettingsPage } from './screens/settings/Saves';
import { Notice, UpdateList } from './screens/portal/Updates';
import { ChampStats } from './screens/match/ChampStats';
import { MatchHistory } from './screens/match/MatchHistory';
import { NewsPage } from './screens/portal/News';
import { PlayTime, PlayTimePage } from './screens/career/PlayTime';
import { PlayerStats } from './screens/match/PlayerStats';
import { ReportBody, ReportTitle, ResultsPage } from './screens/match/Results';
import { Standings } from './screens/match/Standings';
import { Compare } from './screens/roster/Compare';
import { Condition } from './screens/roster/Condition';
import { Contracts } from './screens/roster/Contracts';
import { MasteryPage } from './screens/roster/Mastery';
import { RelationsPage } from './screens/roster/Relations';
import { Roster } from './screens/roster/Roster';
import { Academy, Challengers } from './screens/roster/SecondTeam';
import { SoloQPage } from './screens/training/SoloQ';
import { PersonalTraining, PracticePicker, Scrims, TeamTraining } from './screens/training/Training';
import { BoardPage, HistoryPage, MeetingRoom } from './screens/club/Board';
import { ChallengesPage } from './screens/career/Challenges';
import { FinancePage, SalaryCap, SponsorOffers, Sponsors } from './screens/club/Finance';
import { FreeAgents, OffersPage, RetiredPage, SearchPage, ShortlistPage, TeamsPage, YouthPage } from './screens/recruit/Recruit';
import { Ballot, VotePopup } from './screens/career/Awards';
import { DraftBoard, DraftDone, DraftIntro, PickReveal } from './screens/match/Draft';
import { Tactics, type OnlineTactics } from './screens/match/DraftTactics';
import { LiveResult, LiveScreen, NoLive } from './screens/match/Live';
import { LockerRoom, NoLocker } from './screens/match/Locker';
import { EventPage as MatchEventPage } from './screens/match/MatchEvent';
import { CupDraftPage, CupGroups, RegisterPage, SwissPage } from './screens/match/MatchDraws';
import { NextMatch, Opponent } from './screens/match/MatchPrep';
import { MetaPage } from './screens/match/Meta';
import { CoachFindPage, StaffPage } from './screens/roster/Staff';
import { CoachContract, CoachRenewal, Negotiation } from './screens/recruit/Negotiation';
import { PlayerProfile, RetiredProfile } from './screens/roster/PlayerProfile';
import { CoachFire, CoachPreOffer, CoachTerms, HotkeyHelp, LoanOffer, MeetingTalk, MutualOffer, NoBuyout, PhotoPick, ProtectedYouth, ReleaseConfirm, ScrimRequest, SearchBox, StoveOnly, TestOffer, TradeOffer, YouthOffer } from './screens/Popups';
import { CardVersus, OddsSheet } from './screens/fantasy/FantasyCard';
import { type BestPick, BestTeam, type BulkSale, BulkSell, ClubPage, CollectionPage, MatInfo } from './screens/fantasy/FantasyClub';
import { ApGiftPage, XmasPage, CouponPage, DailyPage, EventHead, EventPage, TradePage } from './screens/fantasy/FantasyEvents';
import { OnlineDraft, OnlineIntro, OnlinePage, OnlineStage, SetResult } from './screens/fantasy/FantasyOnline';
import { RankingBoard, RankTeam, RankingPage } from './screens/career/Ranking';
import { type PackSceneProps, PackStage } from './screens/fantasy/FantasyPlay';
import { type CardAct, CardProfile, type ProfileData, StaffProfile } from './screens/fantasy/FantasyProfile';
import { PackInfo, PuzzleOdds, PuzzlePage, PuzzleStage, PuzzleStoryView } from './screens/fantasy/FantasyPuzzle';
import type { PuzzleBoard, PuzzlePull } from '../../game/fantasy/puzzle';
import { FantasySetup } from './screens/fantasy/FantasySetup';
import { ShopPage } from './screens/fantasy/FantasyShop';
import { Upgrade, type UpView } from './screens/fantasy/FantasyUpgrade';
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

// 타이틀
export const openLegacyYears = (start: (year: number) => void) => openOverlay(game, 'lgy-back-layer', close => <LegacyYears onClose={close} onStart={y => { close(); start(y); }} />);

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

// 홈 · 일정
export const showHome = (el: Element, portal: Game, data: Game) => showReact(el, game, <HomePage portal={portal} d={data} />);
export const showMessages = (el: Element, portal: Game) => showReact(el, game, <MessagesPage portal={portal} />);
export const showFixtures = (el: Element, fixtures: Game) => showReact(el, game, <FixturesPage fx={fixtures} />);
export const showCalendar = (el: Element, fixtures: Game) => showReact(el, game, <CalendarPage fx={fixtures} />);

// 커리어 · 설정 · 업데이트 노트
export const showProfile = (el: Element, career: Game) => showReact(el, game, <ProfilePage career={career} />);
export const showReputation = (el: Element, career: Game) => showReact(el, game, <ReputationPage career={career} />);
export const showRecord = (el: Element, career: Game, play: Game) => showReact(el, game, <RecordPage career={career} play={play} />);
export const showOtherTeams = (el: Element, career: Game, list: Game[]) => showReact(el, game, <OtherTeamsPage career={career} list={list as []} />);
export function openResume(career: Game, team: Game, send: (cv: Game) => void) {
  const cv = {};
  openModal(game, { title: `${team.name} — 이력서 보내기`, body: <Resume career={career} t={team} cv={cv} />, actions: [{ label: '취소' }, { label: '보내기', primary: true, onClick: () => send(cv) }] });
}
export const showSaves = (el: Element, career: Game) => showReact(el, game, <SavesPage career={career} />);
export const showSettings = (el: Element, settings: Game, toTitle: () => void) => showReact(el, game, <SettingsPage settings={settings} toTitle={toTitle} />);
export const openUpdates = (list: Game[], beta: boolean) => openModal(game, {
  className: 'upd-modal', title: <>업데이트 노트 <small className="upd-cur">{`현재 v${list[0].v} · 지금까지 업데이트 ${list.length}번`}</small></>,
  body: <div className="upd-wrap"><UpdateList list={list} beta={beta} /></div>, actions: [{ label: '닫기', primary: true }],
});
export function openNotice(notice: Game, login: boolean, vote: boolean) {
  const actions = [...(vote ? [{ label: 'AP26 투표하기', onClick: () => { setTimeout(() => game.Vote.show(), 50); } }] : []), { label: '확인', primary: true }];
  openModal(game, { className: 'ntc-modal', title: notice.title, body: <Notice items={notice.items} login={login} vote={vote} />, actions });
}

// 관리자 메뉴
export const showAdmin = (el: Element, log: Game, tab: AdminTab) => showReact(el, game, <AdminPage key={tab} log={log} tab={tab} />);

// 협상
const backToPage = () => game.Router.go(game.Router.current());
export const openNegotiation = (neg: Game, p: Game, t: Game, mode: string, S: Game, init: Game) => openOverlay(game, 'nx-back', close => <Negotiation neg={neg} p={p} t={t} mode={mode} S={S} init={init} close={close} />, { onClose: backToPage });
export const openCoachRenewal = (p: Game, t: Game, cur: Game, ask: number, sign: (o: { salary: number; years: number }) => boolean) => openOverlay(game, 'nx-back', close => <CoachRenewal p={p} t={t} cur={cur} ask={ask} sign={sign} close={close} />, { onClose: backToPage });
export function openCoachContract({ title, now, ask }: { title: string; now: number | null; ask: number }, sign: (salary: number, years: number) => boolean) {
  const form = { salary: +ask.toFixed(1), years: 2 };
  openModal(game, { title, body: <CoachContract now={now} ask={ask} form={form} />, actions: [{ label: '취소' }, { label: '계약서 보내기', primary: true, onClick: () => sign(form.salary, form.years) }] });
}

// 프로필
export const openProfile = (player: Game, p: Game, t: Game, solo: Game) => openOverlay(game, 'pp-back', close => <PlayerProfile player={player} p={p} t={t} solo={solo} close={close} />, { outside: true });
export const openRetired = (x: Game, p: Game, t: Game, why: string) => openOverlay(game, 'pp-back', close => <RetiredProfile x={x} p={p} t={t} why={why} close={close} />, { outside: true });

// 작은 팝업: 취소 · 하기 두 단추짜리는 ask로
const ask = (title: string, body: ReactNode, label: string, onClick: () => unknown) => openModal(game, { title, body, actions: [{ label: '취소' }, { label, primary: true, onClick: () => { onClick(); } }] });
export const openNoBuyout = (p: Game, t: Game, c: Game, actions: Game[]) => openModal(game, { title: `${p.name} 영입 문의`, body: <NoBuyout p={p} t={t} c={c} />, actions });
export const openStoveOnly = (p: Game, next: { start: string; end: string } | null, actions: Game[]) => openModal(game, { title: `${p.name} 바이아웃`, body: <StoveOnly next={next} />, actions });
export const openYouthOffer = (g: Game, info: Game, offer: () => void) => ask(`${g.name} 영입 제안 (${info.from.short} 아카데미)`, <YouthOffer g={g} info={info} />, '제안한다', offer);
export const openProtectedYouth = (g: Game, from: Game, buyout: number, talk: () => void) => ask(`${g.name} 영입 문의 (${from.short})`, <ProtectedYouth g={g} from={from} buyout={buyout} />, '바이아웃 협상하기', talk);
export function openTrade({ p, t, mine, stove, locked }: { p: Game; t: Game; mine: Game[]; stove: boolean; locked: boolean }, offer: (outId: string) => void) {
  const form = { out: mine[0]!.id as string }; ask(`${p.name} 트레이드 제안`, <TradeOffer p={p} t={t} mine={mine} stove={stove} locked={locked} form={form} />, '제안한다', () => offer(form.out));
}
export const openRelease = (p: Game, pay: number, gone: boolean, release: () => void) => ask('방출', <ReleaseConfirm p={p} pay={pay} gone={gone} />, (p.level || 'first') === 'first' && pay >= .1 ? `방출 (${game.Player.money(pay)} 지급)` : '방출', release);
export function openMutual(p: Game, mutual: Game, offer: (pct: number) => void) {
  const form = { pct: .25 }; ask(`${p.name} 상호 계약 해지 제안`, <MutualOffer p={p} mutual={mutual} form={form} />, '제안하기', () => offer(form.pct));
}
export function openLoan(p: Game, loan: Game, dests: Game[], terms: [string, string][], send: (to: string, until: string) => void) {
  const form = { to: dests[0]!.t.id as string, until: terms[0]![0] }; ask(`${p.name} 임대 보내기`, <LoanOffer p={p} loan={loan} dests={dests} terms={terms} form={form} />, '임대 보내기', () => send(form.to, form.until));
}
export function openCoachTerms({ name, ...body }: { name: string; kind: string; ask: number; note?: string; pre: string }, sign: (years: number) => void) {
  const form = { years: '2' }; ask(`${name} 코치 계약`, <CoachTerms {...body} form={form} />, '계약', () => sign(+form.years));
}
export const openCoachFire = (p: Game, pay: number, inSeason: boolean, fire: () => void) => ask(`${p.name} 코치 해임`, <CoachFire pay={pay} inSeason={inSeason} />, '해임', fire);
export function openCoachPreOffer(body: { x: Game; end: string; joins: string; base: number; chance: (up: number) => number }, offer: (up: number, years: number) => void) {
  const form = { up: '0', years: '2' }; ask(`${body.x.c.name} 코치 사전 계약`, <CoachPreOffer {...body} form={form} />, '제안 보내기', () => offer(+form.up, +form.years));
}
export function openScrimRequest(x: Game, days: string[], request: (on: string, sets: number) => void) {
  const form = { on: days[0]!, sets: '3' }; ask(`${x.name} 스크림 신청`, <ScrimRequest days={days} form={form} />, '신청', () => request(form.on, +form.sets));
}
export const openTestOffer = (a: Game, offer: () => void) => ask('테스트 제의', <TestOffer a={a} />, '제의 보내기', offer);
export function openMeeting(meet: Game, p: Game) {
  const done = () => document.querySelectorAll('#modal-root .modal-foot button').forEach(b => { b.textContent = '닫기'; });
  openModal(game, { title: `${game.Sim.josa(p.name, '과', '와')} 면담`, body: <MeetingTalk meet={meet} p={p} onDone={done} />, actions: [{ label: '그만두기' }] });
}
export function openSearch(keys: Game, go: (hit: { pid?: string; tid?: string }) => void) {
  const close = openModal(game, { title: '선수 · 팀 검색', body: <SearchBox keys={keys} onOpen={hit => { close(); go(hit); }} /> });
}
export const openHotkeyHelp = (keys: Game) => openModal(game, { title: '단축키', body: <HotkeyHelp keys={keys} /> });
export function openPhotoPick(title: string, url: string, faces: Game, save: (url: string | null) => void) {
  const form = { url };
  openModal(game, { title, body: <PhotoPick faces={faces} form={form} />, actions: [{ label: '원래대로', onClick: () => { save(null); } }, { label: '취소' }, { label: '저장', primary: true, onClick: () => { save(form.url || null); } }] });
}

// 경기
export const showNextMatch = (el: Element, match: Game) => showReact(el, game, <NextMatch match={match} />);
export const showOpponent = (el: Element, match: Game) => showReact(el, game, <Opponent match={match} />);
export const showMeta = (el: Element, meta: Game) => showReact(el, game, <MetaPage meta={meta} />);
export const showMatchEvent = (el: Element, page: Game) => showReact(el, game, <MatchEventPage page={page} />);
export const showRegister = (el: Element, reg: Game) => showReact(el, game, <RegisterPage reg={reg} />);
export const showSwiss = (el: Element, swiss: Game) => showReact(el, game, <SwissPage swiss={swiss} />);
export const showCupDraft = (el: Element, cup: Game) => showReact(el, game, <CupDraftPage cup={cup} />);
export const showCupGroups = (el: Element, cup: Game) => showReact(el, game, <CupGroups cup={cup} />);
/** 올프로 감독 투표 용지. submit이 false를 돌려주면 닫지 않는다. cancel: 제출 없이 닫을 때('나중에' · 바탕) */
export function openBallot(data: { year: string; due: string; picks: Record<string, string[]>; cands: Record<string, Game[]> }, { submit, cancel }: { submit: () => boolean; cancel: () => void }) {
  openModal(game, { title: `${data.year} LCK 올프로 투표`, body: <Ballot {...data} />, onBackdrop: cancel, actions: [{ label: '나중에', onClick: cancel }, { label: '투표 제출', primary: true, onClick: submit }] });
}
export const openVote = (vote: Game, load: () => Promise<void>) => openModal(game, { title: 'AP26 올프로 투표', body: <VotePopup vote={vote} load={load} />, className: 'vt-modal' });
// 밴픽 · 전술 (Draft.board · tacticsView가 차례마다 다시 부른다)
export const showDraft = (el: HTMLElement, S: Game) => drawReact(el, game, <DraftBoard el={el} S={S} />);
export const showTactics = (el: HTMLElement, S: Game, act: (kind: string, v?: string, key?: string) => void, online?: OnlineTactics) => drawReact(el, game, <Tactics S={S} act={act} online={online} />);
export const showDraftIntro = (el: HTMLElement, S: Game) => showReact(el, game, <DraftIntro S={S} />);
export const showReveal = (el: HTMLElement, S: Game, picks: Game[]) => showReact(el, game, <PickReveal S={S} picks={picks} />);
export const showDone = (el: HTMLElement, S: Game, foot: string) => showReact(el, game, <DraftDone S={S} foot={foot} />);
export const showLocker = (el: Element, locker: Game, L: Game | null) => showReact(el, game, L ? <LockerRoom locker={locker} L={L} /> : <NoLocker />);
export const showLive = (el: Element, g: Game) => showReact(el, game, <LiveScreen g={g} />);
export const showLiveResult = (el: Element, g: Game, over: boolean, next: () => void, back: () => void) => showReact(el, game, <LiveResult g={g} over={over} next={next} back={back} />);
export const showNoLive = (el: Element, ready: Game | null, start: () => void, quick: () => void) => showReact(el, game, <NoLive ready={ready} start={start} quick={quick} />);

// 판타지
export const showShop = (el: Element, packs: Game, redraw: () => void) => showReact(el, game, <ShopPage packs={packs} redraw={redraw} />);
/** 확률표. onClose: 닫으면 돌아갈 창 (예: 보상 팩 정보) */
export function openOdds(pk: Game, onClose?: () => void) {
  const st = openStage(game, 'pk-ov'), close = () => { st.close(); onClose?.(); }; (st.el as Popup)._close = close;
  const draw = () => st.draw(<OddsSheet pk={pk} onClose={close} onPick={v => { pk = { ...pk, [pk.choose]: v }; draw(); }} />);
  draw(); st.el.onclick = e => { if (e.target === st.el) close(); };
}
/** 카드 프로필 무대. act: 아래 할 일 단추를 누르면 (무대를 닫은 뒤) */
function profileStage(className: string, act: ((key: string) => void) | undefined, view: (pick: (key: string) => void, close: () => void) => ReactNode) {
  const st = openStage(game, className); (st.el as Popup)._close = st.close; st.draw(view(k => { st.close(); act?.(k); }, st.close));
  st.el.onclick = e => { if (e.target === st.el) st.close(); };
}
export const openCardProfile = (className: string, data: ProfileData, act?: (key: string) => void) => profileStage(className, act, (pick, close) => <CardProfile data={data} onAct={pick} onClose={close} />);
export const openStaffProfile = (className: string, data: { x: Game; yy: number; traits: [string, string][]; acts?: CardAct[] }, act?: (key: string) => void) => profileStage(className, act, (pick, close) => <StaffProfile {...data} onAct={pick} onClose={close} />);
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
export const showXmas = (el: Element, ev: Game, xm: Game, redraw: () => void) => showReact(el, game, <XmasPage ev={ev} xm={xm} redraw={redraw} />);
export const showApGift = (el: Element, ev: Game, redraw: () => void) => showReact(el, game, <ApGiftPage ev={ev} redraw={redraw} />);
export const showEvent = (el: Element, ev: Game, e: Game, redraw: () => void) => showReact(el, game, <EventPage ev={ev} e={e} redraw={redraw} />);
export const showNoEvent = (el: Element) => showReact(el, game, <><EventHead title="기간 이벤트" desc="기간 한정 이벤트가 여기에 열립니다." /><div className="card"><p className="pk-note" style={{ textAlign: 'center', padding: '40px 0' }}>지금 진행 중인 기간 이벤트가 없습니다. 새 이벤트가 열리면 여기에서 알려 드릴게요.</p></div></>);
export const showPuzzle = (el: Element, ev: Game, redraw: () => void) => showReact(el, game, <PuzzlePage ev={ev} redraw={redraw} />);
export const showTrade = (el: Element, ev: Game, redraw: () => void) => showReact(el, game, <TradePage ev={ev} redraw={redraw} />);
export const openPackInfo = (title: string, pk: Game, n: number, actions: Game[]) => openModal(game, { title, body: <PackInfo pk={pk} n={n} />, actions });
export function openPuzzleOdds() {
  const st = openStage(game, 'pk-ov'); (st.el as Popup)._close = st.close; st.draw(<PuzzleOdds onClose={st.close} />); st.el.onclick = e => { if (e.target === st.el) st.close(); };
}
export const openPuzzleStory = (b: PuzzleBoard) => openModal(game, { title: b.story.sub, body: <PuzzleStoryView b={b} />, actions: [{ label: '닫기', primary: true }] });
export function openPuzzleStage(pulls: PuzzlePull[], coin: number, done: string[]): Stage & { step: (step: number) => void } {
  const st = openStage(game, 'pk-stage f-none pz-stage'); return { ...st, step: step => st.draw(<PuzzleStage step={step} pulls={pulls} coin={coin} done={done} />) };
}
// 라인별 카드 비교: 밴픽 전에 뜨는 창
export function openCardVersus(my: Game, opp: Game, actions: Game[]) {
  openModal(game, { className: 'vs-modal', title: '오늘의 매치업', body: <CardVersus my={my} opp={opp} />, actions });
}
// 랭킹
export const showRanking = (el: Element, rk: Game, def: string) => showReact(el, game, <RankingPage rk={rk} def={def} />);
export function openRanking(rk: Game, def: string) {
  openModal(game, { className: 'rk-modal', title: '랭킹', body: <RankingBoard rk={rk} def={def} popup />, actions: [{ label: '닫기' }] });
}
/** 순위표에서 누른 구단: 주전 5명 */
export function openRankTeam(rk: Game, row: Game, rank: number) {
  openModal(game, { className: 'rk-club-modal', title: `${row.name}의 팀`, body: <RankTeam rk={rk} row={row} rank={rank} />, actions: [{ label: '닫기' }] });
}
// 온라인 대련
export const showOnline = (el: Element, ol: Game) => showReact(el, game, <OnlinePage ol={ol} />);
export const showOnlineDraft = (el: Element, ol: Game, S: Game) => drawReact(el, game, <OnlineDraft ol={ol} S={S} />);
export const showOnlineIntro = (el: Element, ol: Game, S: Game) => showReact(el, game, <OnlineIntro ol={ol} S={S} />);
export const showSetResult = (el: Element, ol: Game) => showReact(el, game, <SetResult ol={ol} />);
/** 대련 무대. paint(단계, 가운데 칸 열쇠) */
export function openOnlineStage(ol: Game): Stage & { paint: (sub: string, bodyKey: string) => void } {
  const st = openStage(game, 'ol-stage'); return { ...st, paint: (sub, bodyKey) => st.draw(<OnlineStage ol={ol} sub={sub} bodyKey={bodyKey} />) };
}
