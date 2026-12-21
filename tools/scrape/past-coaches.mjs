// 레거시 모드: 그해 1군 코칭스태프 (실제) → data/past/<연도>-coaches.json. 다음에 tools/past-build.py가 players.json에 넣고 능력치를 만든다
// 실행: YEAR=2022 node tools/scrape/past-coaches.mjs
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, cargo, inList, imageUrls, OUT, log } from './lp.mjs';

const Y = +(process.env.YEAR || 2022), DIR = path.join(OUT, 'past');
const EU = Y <= 2018 ? 'EU LCS' : 'LEC', NA = Y <= 2018 ? 'NA LCS' : 'LCS', KR = Y <= 2015 ? 'Champions' : 'LCK';
await init();
// 그해 첫 스플릿(시작 시점) 로스터의 코치. 없는 팀은 같은 해 다른 대회 것
const rows = [];
for (const [lg, pre] of [['LCK', KR], ['LPL', 'LPL'], ['LEC', EU], ['LCS', NA]]) {
  const r = await cargo({ tables: 'TournamentPlayers=TP,Tournaments=T', joinOn: 'TP.OverviewPage=T.OverviewPage', fields: 'TP.Player=Link,TP.Role=Role,TP.Team=Team,TP.OverviewPage=Page,T.DateStart=Start',
    where: `TP.OverviewPage LIKE "${pre}/${Y} Season/%" AND TP.Role LIKE "%Coach%"` });
  r.forEach(x => rows.push({ ...x, league: lg })); log(`${lg}: ${r.length}행`);
}
rows.sort((a, b) => String(a.Start || '9').localeCompare(String(b.Start || '9')));
const first = {}, out = [];
rows.forEach(r => { first[r.Team] ||= r.Page; if (first[r.Team] === r.Page && !out.some(x => x.link === r.Link)) out.push({ link: r.Link, team: r.Team, league: r.league, role: r.Role }); });
const links = out.map(x => x.link), info = [], imgs = [];
for (let i = 0; i < links.length; i += 80) {
  info.push(...await cargo({ tables: 'Players', fields: 'ID,OverviewPage,Name,NativeName,Country,NationalityPrimary,Birthdate', where: inList('OverviewPage', links.slice(i, i + 80)) }));
  imgs.push(...await cargo({ tables: 'PlayerImages', fields: 'FileName,Link,Tournament,IsProfileImage,SortDate', where: inList('Link', links.slice(i, i + 80)) }));
}
// 직책: 그해 1월까지의 합류 기록 중 마지막 (헤드 코치 여부)
const heads = {};
for (let i = 0; i < links.length; i += 40) (await cargo({ tables: 'RosterChanges', fields: 'Player,Team,Role,Date_Sort', where: `${inList('Player', links.slice(i, i + 40))} AND Role LIKE "%Coach%" AND Direction="Join" AND Date_Sort < "${Y}-07-01"`, orderBy: 'Date_Sort ASC' })).forEach(r => { heads[r.Player.toLowerCase()] = r.Role; });
const yr = r => Math.max(0, ...(`${r.Tournament} ${r.FileName}`.match(/20\d\d/g) || []).map(Number));
const pic = {}; imgs.forEach(r => { const k = r.Link.toLowerCase(), v = yr(r) === Y ? 3 : r.IsProfileImage === '1' ? 2 : 1; if (!pic[k] || v > pic[k].v) pic[k] = { v, f: r.FileName }; });
const urls = await imageUrls(Object.values(pic).map(x => x.f)), by = Object.fromEntries(info.map(p => [p.OverviewPage.toLowerCase(), p]));
const list = out.map(x => { const p = by[x.link.toLowerCase()] || {}, f = pic[x.link.toLowerCase()];
  return { ...x, name: p.ID || x.link.replace(/ \(.*\)$/, ''), realName: p.Name || null, nativeName: p.NativeName || null, nation: p.NationalityPrimary || p.Country || null, birth: p.Birthdate || null, photo: (f && urls[f.f]) || null, head: /^head coach$/i.test(heads[x.link.toLowerCase()] || x.role) }; });
await writeFile(path.join(DIR, `${Y}-coaches.json`), JSON.stringify({ year: Y, source: 'Leaguepedia TournamentPlayers · Players · RosterChanges', coaches: list }, null, 1));
log(`코치 ${list.length}명 · 팀 ${new Set(list.map(x => x.team)).size} · 헤드 ${list.filter(x => x.head).length}`);
