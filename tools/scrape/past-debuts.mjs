// 과거 시즌 신인 정보 → data/past/{YEAR}-debut-info.json
//   후보(시작 연도 자료에 없고 뒤에 처음 나온 선수)는 tools/past-debuts.py 가 먼저 data/past/{YEAR}-debut-cand.json 으로 만든다
//   받는 것: 이름 · 본명 · 국적 · 생일 (Players), 프로 첫 경기 날짜 (어느 대회든), 데뷔 해 우리 리그 첫 경기 날짜
// 실행: YEAR=2022 python3 tools/past-debuts.py --cand && YEAR=2022 node tools/scrape/past-debuts.mjs && YEAR=2022 python3 tools/past-debuts.py
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, api, inList, OUT, log } from './lp.mjs';

const Y = +(process.env.YEAR || 2022);
const cand = JSON.parse(await readFile(path.join(OUT, 'past', `${Y}-debut-cand.json`), 'utf8')).players;
const PRE = y => [y >= 2025 ? 'LTA North' : 'LCS', 'LCK', 'LPL', 'LEC', 'LCK CL', 'LDL', 'NA Academy League'].map(p => `${p}/${y} Season/%`);

await init();
const rowsOf = async params => {
  const out = [];
  for (let off = 0; ; off += 500) {
    const j = await api({ action: 'cargoquery', limit: '500', offset: String(off), ...params });
    if (j.error) throw new Error(j.error.info);
    const r = (j.cargoquery || []).map(x => x.title); out.push(...r);
    if (r.length < 500) return out;
  }
};
const info = {}, first = {}, scope = {};
const links = cand.map(c => c.link);
for (let i = 0; i < links.length; i += 50) {
  const part = links.slice(i, i + 50);
  (await rowsOf({ tables: 'Players', fields: 'ID,OverviewPage,Name,NativeName,NationalityPrimary,Country,Birthdate', where: inList('OverviewPage', part) }))
    .forEach(r => { info[r.OverviewPage.toLowerCase()] = r; });
  (await rowsOf({ tables: 'ScoreboardPlayers=SP,ScoreboardGames=SG', join_on: 'SP.GameId=SG.GameId', fields: 'SP.Link=Link,MIN(SG.DateTime_UTC)=First', where: inList('SP.Link', part), group_by: 'SP.Link' }))
    .forEach(r => { first[r.Link.toLowerCase()] = r.First; });
  log(`  ${Math.min(i + 50, links.length)}/${links.length}`);
}
// 데뷔 해 우리 리그 첫 경기 (2026 데뷔는 지금 게임 자료라 건너뜀)
const byYear = {};
cand.filter(c => c.year <= 2025).forEach(c => (byYear[c.year] ||= []).push(c.link));
for (const [y, ls] of Object.entries(byYear)) {
  const pats = PRE(+y).map(p => `SG.OverviewPage LIKE "${p}"`).join(' OR ');
  for (let i = 0; i < ls.length; i += 50)
    (await rowsOf({ tables: 'ScoreboardPlayers=SP,ScoreboardGames=SG', join_on: 'SP.GameId=SG.GameId', fields: 'SP.Link=Link,MIN(SG.DateTime_UTC)=First', where: `${inList('SP.Link', ls.slice(i, i + 50))} AND (${pats})`, group_by: 'SP.Link' }))
      .forEach(r => { scope[r.Link.toLowerCase()] = r.First; });
  log(`  ${y}년 첫 경기 ${ls.length}명`);
}
const out = {};
for (const l of links) {
  const k = l.toLowerCase(), f = info[k] || {};
  out[k] = { name: f.ID || l, realName: f.Name || null, nativeName: f.NativeName || null, nation: f.NationalityPrimary || f.Country || null,
    birth: f.Birthdate || null, careerFirst: (first[k] || '').slice(0, 10) || null, scopeFirst: (scope[k] || '').slice(0, 10) || null };
}
await writeFile(path.join(OUT, 'past', `${Y}-debut-info.json`), JSON.stringify({ year: Y, scrapedAt: new Date().toISOString(), source: 'Leaguepedia Players · ScoreboardPlayers', players: out }));
log(`신인 정보 ${links.length}명`);
