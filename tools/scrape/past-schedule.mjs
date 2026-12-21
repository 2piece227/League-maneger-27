// 과거 시즌 실제 일정 · 결과 · 팀 → data/past/{YEAR}-season.json · {YEAR}-results.json · {YEAR}-teams.json
//   지금 게임의 tools/scrape/schedule.mjs · results.mjs 와 같은 형식이다 (단계별 기간 · 경기 슬롯(시각 · Bo · 주차) · 정해진 대진)
//   팀 토큰은 'T:<{YEAR}-teams.json 의 id>' (그해 4대 리그 팀). 국제대회의 다른 지역 팀은 'X:<이름>'
//   과거 모드는 그해 일정을 그대로 쓴다 (지금 게임처럼 1년 밀지 않는다)
// 실행: YEAR=2022 node tools/scrape/past-schedule.mjs
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, cargo, inList, imageUrls, OUT, log } from './lp.mjs';

const Y = +(process.env.YEAR || 2022);
// [id, OverviewPage, 리그, 표시 이름, 종류]  종류: regular | playoffs | intl | event  (지금 게임 tools/scrape/events.mjs 와 같은 뜻)
const EVENTS = {
  2022: [
    ['lck-spring', 'LCK/2022 Season/Spring Season', 'LCK', '스프링', 'regular'],
    ['lck-springpo', 'LCK/2022 Season/Spring Playoffs', 'LCK', '스프링 플레이오프', 'playoffs'],
    ['lck-summer', 'LCK/2022 Season/Summer Season', 'LCK', '서머', 'regular'],
    ['lck-summerpo', 'LCK/2022 Season/Summer Playoffs', 'LCK', '서머 플레이오프', 'playoffs'],
    ['lck-rf', 'LCK/2022 Season/Regional Finals', 'LCK', '월즈 선발전', 'playoffs'],
    ['lpl-spring', 'LPL/2022 Season/Spring Season', 'LPL', '스프링', 'regular'],
    ['lpl-springpo', 'LPL/2022 Season/Spring Playoffs', 'LPL', '스프링 플레이오프', 'playoffs'],
    ['lpl-summer', 'LPL/2022 Season/Summer Season', 'LPL', '서머', 'regular'],
    ['lpl-summerpo', 'LPL/2022 Season/Summer Playoffs', 'LPL', '서머 플레이오프', 'playoffs'],
    ['lpl-rf', 'LPL/2022 Season/Regional Finals', 'LPL', '월즈 선발전', 'playoffs'],
    ['lec-spring', 'LEC/2022 Season/Spring Season', 'LEC', 'Spring', 'regular'],
    ['lec-springpo', 'LEC/2022 Season/Spring Playoffs', 'LEC', 'Spring 플레이오프', 'playoffs'],
    ['lec-summer', 'LEC/2022 Season/Summer Season', 'LEC', 'Summer', 'regular'],
    ['lec-summerpo', 'LEC/2022 Season/Summer Playoffs', 'LEC', 'Summer 플레이오프', 'playoffs'],
    ['lcs-lockin', 'LCS/2022 Season/Lock In', 'LCS', 'Lock In', 'regular'],
    ['lcs-spring', 'LCS/2022 Season/Spring Season', 'LCS', 'Spring', 'regular'],
    ['lcs-springpo', 'LCS/2022 Season/Spring Playoffs', 'LCS', 'Spring 플레이오프', 'playoffs'],
    ['lcs-summer', 'LCS/2022 Season/Summer Season', 'LCS', 'Summer', 'regular'],
    ['lcs-champ', 'LCS/2022 Season/Championship', 'LCS', 'Championship', 'playoffs'],
    ['msi', '2022 Mid-Season Invitational', 'INTL', 'MSI', 'intl'],
    ['worlds-playin', '2022 Season World Championship/Play-In', 'INTL', '월즈 플레이-인', 'intl'],
    ['worlds', '2022 Season World Championship/Main Event', 'INTL', '월드 챔피언십', 'intl'],
  ],
}[Y];
if (!EVENTS) throw new Error(`${Y}년 대회 목록이 없다`);

const norm = s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const slug = s => s.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const isTbd = s => !s || /^tbd$/i.test(s.trim());
const isStage = tab => /playoff|final|knockout|bracket|play-?in|tiebreak|qualif|last chance|knockouts|quarter|semi/i.test(tab || '');
const dt = m => m.DateTime_UTC || m['DateTime UTC'];

await init();
const pages = EVENTS.map(e => e[1]);
const tours = await cargo({ tables: 'Tournaments', fields: 'OverviewPage,DateStart,Date', where: inList('OverviewPage', pages) });
const range = Object.fromEntries(tours.map(t => [t.OverviewPage, [t.DateStart, t.Date]]));
const matches = [];
for (const page of pages) {
  const rows = await cargo({ tables: 'MatchSchedule', fields: 'OverviewPage,DateTime_UTC,BestOf,Tab,Team1,Team2,Team1Score,Team2Score,Winner', where: `OverviewPage = "${page}"`, orderBy: 'DateTime_UTC' });
  matches.push(...rows);
  log(`  ${page}: ${rows.length}경기`);
}

// 그해 4대 리그 팀 = 각 리그 정규 시즌에 나온 팀
const lgOf = {};
for (const [id, page, league, , kind] of EVENTS) if (league !== 'INTL' && kind === 'regular')
  matches.filter(m => m.OverviewPage === page).forEach(m => [m.Team1, m.Team2].forEach(t => { if (!isTbd(t)) lgOf[t] ||= league; }));
const names = Object.keys(lgOf);
const info = {};
for (let i = 0; i < names.length; i += 50)
  (await cargo({ tables: 'Teams', fields: 'Name,OverviewPage,Short,Image', where: inList('OverviewPage', names.slice(i, i + 50)) })).forEach(r => { info[r.OverviewPage] = r; });
const urls = await imageUrls(Object.values(info).map(t => t.Image).filter(Boolean));
const teams = names.map(n => ({ id: `${String(Y).slice(2)}-${slug(n)}`, league: lgOf[n], name: (info[n] || {}).Name || n, short: (info[n] || {}).Short || n, logo: urls[(info[n] || {}).Image] || null, sourcePage: n }))
  .sort((a, b) => a.league.localeCompare(b.league) || a.name.localeCompare(b.name));
const teamId = Object.fromEntries(teams.map(t => [norm(t.sourcePage), t.id]));
const token = n => isTbd(n) ? null : teamId[norm(n)] ? 'T:' + teamId[norm(n)] : 'X:' + n;

const events = EVENTS.map(([id, page, league, name, kind]) => {
  const rows = matches.filter(m => m.OverviewPage === page && dt(m));
  const slots = rows.map(m => {
    const base = { t: dt(m).replace(' ', 'T') + 'Z', bo: +m.BestOf || 1, tab: m.Tab || '' };
    if (kind !== 'regular' || isStage(m.Tab)) return { ...base, a: null, b: null };
    return { ...base, a: token(m.Team1), b: token(m.Team2) };
  });
  const [start, end] = range[page] || [slots[0]?.t.slice(0, 10), slots.at(-1)?.t.slice(0, 10)];
  return { id, league, name, kind, start, end, published: null, dependsOn: null, slots };
});
const results = [];
for (const [id, page, league] of EVENTS)
  for (const m of matches.filter(x => x.OverviewPage === page)) {
    const t = dt(m); if (!t || !m.Winner) continue;
    const a = token(m.Team1), b = token(m.Team2);
    results.push({ e: id, league, t: t.replace(' ', 'T') + 'Z', bo: +m.BestOf || 1, tab: m.Tab || '', t1: a && a[0] === 'T' ? a.slice(2) : null, t2: b && b[0] === 'T' ? b.slice(2) : null,
      n1: m.Team1, n2: m.Team2, s1: +m.Team1Score || 0, s2: +m.Team2Score || 0, w: +m.Winner });
  }
const meta = { source: 'Leaguepedia Tournaments + MatchSchedule + Teams', year: Y, scrapedAt: new Date().toISOString() };
await writeFile(path.join(OUT, 'past', `${Y}-teams.json`), JSON.stringify({ meta, teams }));
await writeFile(path.join(OUT, 'past', `${Y}-season.json`), JSON.stringify({ meta: { ...meta, baseYear: Y }, events }));
await writeFile(path.join(OUT, 'past', `${Y}-results.json`), JSON.stringify({ meta: { ...meta, events: Object.fromEntries(EVENTS.map(e => [e[0], { league: e[2], name: e[3], kind: e[4] }])) }, matches: results }));
log(`팀 ${teams.length} · 단계 ${events.length} · 경기 슬롯 ${events.reduce((s, e) => s + e.slots.length, 0)} · 결과 ${results.length}`);
