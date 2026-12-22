// React로 옮긴 화면을 옛 코드에서 부르는 입구: 이름이 show…면 화면(상자) 전체, open…이면 팝업, mount…면 화면 한쪽
import type { ReactNode } from 'react';
import { lazyGlobals } from '../../core/env';
import { GLOBALS, type Game, type Globals } from './game';
import { mountReact, openModal, openOverlay, showReact } from './mount';
import { AdminPage, type AdminTab } from './screens/Admin';
import { CalendarPage, FixturesPage } from './screens/Calendar';
import { OtherTeamsPage, ProfilePage, RecordPage, ReputationPage, Resume } from './screens/Career';
import { HomePage, MessagesPage } from './screens/Portal';
import { SavesPage, SettingsPage } from './screens/Saves';
import { Notice, UpdateList } from './screens/Updates';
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
import { CoachContract, CoachRenewal, Negotiation } from './screens/Negotiation';
import { PlayerProfile, RetiredProfile } from './screens/PlayerProfile';
import { CoachFire, CoachPreOffer, CoachTerms, HotkeyHelp, LoanOffer, MeetingTalk, MutualOffer, NoBuyout, PhotoPick, ProtectedYouth, ReleaseConfirm, ScrimRequest, SearchBox, StoveOnly, TestOffer, TradeOffer, YouthOffer } from './screens/Popups';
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
export function openTrade({ p, t, mine, stove }: { p: Game; t: Game; mine: Game[]; stove: boolean }, offer: (outId: string) => void) {
  const form = { out: mine[0]!.id as string }; ask(`${p.name} 트레이드 제안`, <TradeOffer p={p} t={t} mine={mine} stove={stove} form={form} />, '제안한다', () => offer(form.out));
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
