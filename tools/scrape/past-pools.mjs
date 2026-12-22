// 레거시 모드: 시작 연도까지 최근 3시즌 프로 경기 챔피언 기록 → data/past/<연도>/champion-pools.json (js/mastery.js가 읽는 형식)
//   시작 때 있는 선수(1군 · 2군)는 시작 전 3시즌, 나중에 데뷔하는 선수(debuts)는 데뷔한 해까지의 기록 (데뷔 해 솜씨)
// 실행: YEAR=2022 node tools/scrape/past-pools.mjs   (로그인 정보가 없으면 익명, 느림. 받은 부분은 .cache에 남는다)
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, api, inList, OUT, log } from './lp.mjs';

const Y = +(process.env.YEAR || 2022), DIR = path.join(OUT, 'past', String(Y));
const J = async f => JSON.parse(await readFile(f, 'utf8'));
const champs = (await J(path.join(OUT, 'champions.json'))).champions;
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const champId = Object.fromEntries(champs.flatMap(c => [[norm(c.nameEn), c.id], [norm(c.id), c.id]]));
const start = [...(await J(path.join(DIR, 'players.json'))).players, ...(await J(path.join(DIR, 'cl.json'))).players].filter(p => p.role !== 'COACH' && p.sourcePage).map(p => ({ id: p.id, link: p.sourcePage }));
const debuts = (await J(path.join(OUT, 'past', `${Y}-debuts.json`))).players.filter(p => p.link).map(p => ({ id: p.id, link: p.link, y: +String(p.join || p.debut || p.year).slice(0, 4) }));
// 독립 2군 출신 신인(tools/past-build.py가 더함)은 등장표에 없다 → 2군 명단의 페이지 이름으로
const clLink = Object.fromEntries((await J(path.join(OUT, 'past', `${Y}-cl.json`))).players.map(p => [p.id, p.link])), has = new Set(debuts.map(p => p.id));
(await J(path.join(DIR, 'debuts.json'))).players.filter(p => !has.has(p.id) && clLink[p.id]).forEach(p => debuts.push({ id: p.id, link: clLink[p.id], y: +p.join.slice(0, 4) }));
await init();

async function grouped(list, from, to) {
  const rows = [], links = [...new Set(list.map(p => p.link))];
  for (let i = 0; i < links.length; i += 40) {
    for (let off = 0; ; off += 500) {
      const j = await api({
        action: 'cargoquery', tables: 'ScoreboardPlayers', fields: 'Link,Champion,PlayerWin=Win,YEAR(DateTime_UTC)=Yr,COUNT(*)=G,SUM(Kills)=K,SUM(Deaths)=D,SUM(Assists)=A',
        where: `${inList('Link', links.slice(i, i + 40))} AND DateTime_UTC >= "${from}-01-01" AND DateTime_UTC < "${to}-01-01"`,
        group_by: 'Link,Champion,PlayerWin,YEAR(DateTime_UTC)', limit: '500', offset: String(off),
      });
      const b = (j.cargoquery || []).map(r => r.title); rows.push(...b);
      if (b.length < 500) break;
    }
    log(`  선수 ${Math.min(i + 40, links.length)}/${links.length}`);
  }
  return rows;
}
const pools = {}, unknown = new Set();
const put = (list, rows, keep, recent) => {
  const by = {}; rows.forEach(r => (by[r.Link.toLowerCase()] ||= []).push(r));
  for (const p of list) {
    const m = {};
    for (const r of by[p.link.toLowerCase()] || []) {
      if (!keep(p, +r.Yr)) continue;
      const c = champId[norm(r.Champion)]; if (!c) { unknown.add(r.Champion); continue; }
      const e = m[c] ||= { c, g: 0, w: 0, k: 0, d: 0, a: 0, g26: 0 }, g = +r.G;
      e.g += g; if (r.Win === 'Yes') e.w += g; e.k += +r.K || 0; e.d += +r.D || 0; e.a += +r.A || 0; if (+r.Yr === recent(p)) e.g26 += g;
    }
    const L = Object.values(m).sort((a, b) => b.g - a.g); if (L.length) pools[p.id] = L;
  }
};
log(`시작 선수 ${start.length}명`); put(start, await grouped(start, Y - 3, Y), () => true, () => Y - 1);
log(`데뷔 선수 ${debuts.length}명`); put(debuts, await grouped(debuts, Y - 1, 2027), (p, y) => y <= p.y, p => p.y);
if (unknown.size) console.warn('매칭 안 된 챔피언:', [...unknown].join(', '));
await writeFile(path.join(DIR, 'champion-pools.json'), JSON.stringify({ meta: { source: 'Leaguepedia ScoreboardPlayers', from: `${Y - 3}-01-01`, recentFrom: `${Y - 1}-01-01`, scrapedAt: `${Y - 1}-12-31`, players: Object.keys(pools).length }, pools }));
log(`저장: ${Object.keys(pools).length}명 / ${start.length + debuts.length}명`);
