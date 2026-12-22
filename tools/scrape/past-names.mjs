// 레거시 모드: 선수 실명 · 모국어 이름 (Leaguepedia Players) → data/past/<연도>-names.json { 페이지(소문자): [realName, nativeName, 국적, 생일] }. tools/past-build.py가 읽는다
// 실행: YEAR=2022 node tools/scrape/past-names.mjs
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, cargo, inList, OUT, log } from './lp.mjs';
const Y = process.env.YEAR || '2022', DIR = path.join(OUT, 'past', Y), J = async f => JSON.parse(await readFile(path.join(DIR, f), 'utf8')).players;
const links = [...new Set([...await J('players.json'), ...await J('cl.json')].map(p => p.sourcePage).filter(Boolean))];
const out = JSON.parse(await readFile(path.join(OUT, 'past', `${Y}-names.json`), 'utf8').catch(() => '{}'));   // 받아 둔 이름은 남긴다 (past-build.py가 옛 이름 · 새 이름 페이지가 같은 사람인지 볼 때 쓴다)
await init();
for (let i = 0; i < links.length; i += 100) {
  (await cargo({ tables: 'Players', fields: 'OverviewPage,Name,NativeName,Country,NationalityPrimary,Birthdate', where: inList('OverviewPage', links.slice(i, i + 100)) })).forEach(r => { out[r.OverviewPage.toLowerCase()] = [r.Name || null, r.NativeName || null, r.NationalityPrimary || r.Country || null, r.Birthdate || null]; });
  log(`  ${Math.min(i + 100, links.length)}/${links.length}`);
}
// 페이지 이름이 바뀐 선수: 옛 이름 → 지금 페이지
const miss = links.filter(l => !out[l.toLowerCase()]);
if (miss.length) {
  const red = await cargo({ tables: 'PlayerRedirects', fields: 'AllName,OverviewPage', where: inList('AllName', miss) }), to = Object.fromEntries(red.map(r => [r.AllName.toLowerCase(), r.OverviewPage]));
  const pg = [...new Set(Object.values(to))], by = {};
  if (pg.length) (await cargo({ tables: 'Players', fields: 'OverviewPage,Name,NativeName,Country,NationalityPrimary,Birthdate', where: inList('OverviewPage', pg) })).forEach(r => { by[r.OverviewPage] = r; });
  miss.forEach(l => { const r = by[to[l.toLowerCase()]]; if (r) out[l.toLowerCase()] = [r.Name || null, r.NativeName || null, r.NationalityPrimary || r.Country || null, r.Birthdate || null]; });
}
await writeFile(path.join(OUT, 'past', `${Y}-names.json`), JSON.stringify(out));
log(`이름 ${Object.keys(out).length}명 · 없음: ${links.filter(l => !out[l.toLowerCase()]).join(', ')}`);
