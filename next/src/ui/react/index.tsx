// React로 옮긴 화면을 옛 코드에서 부르는 입구: 이름이 show…면 화면(상자) 전체, open…이면 팝업, mount…면 화면 한쪽
import { lazyGlobals } from '../../core/env';
import { GLOBALS, type Game, type Globals } from './game';
import { mountReact, openModal, showReact } from './mount';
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
