// LC22 카드: 2022 시즌까지 최근 3시즌(2020 ~ 2022) 프로 경기 챔피언 기록 → data/past/2022-lc-pools.json (tools/lc22-build.py가 읽는다)
//   레거시 모드의 past/2022/champion-pools.json은 2022년 시작 전(2019 ~ 2021)까지라 카드에는 2022 시즌이 빠진다 → 카드용으로 따로 받는다
//   LIVE 카드도 최근 3시즌을 쓴다 (champion-pools.mjs)
// 실행: node tools/scrape/lc22-pools.mjs   (익명으로도 된다, 느림. 받은 부분은 .cache에 남는다)
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, api, inList, OUT, log } from './lp.mjs';

const Y = 2022, FROM = Y - 2, DIR = path.join(OUT, 'past', String(Y));
const J = async f => JSON.parse(await readFile(f, 'utf8'));
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const champId = Object.fromEntries((await J(path.join(OUT, 'champions.json'))).champions.flatMap(c => [[norm(c.nameEn), c.id], [norm(c.id), c.id]]));
const list = [...(await J(path.join(DIR, 'players.json'))).players, ...(await J(path.join(DIR, 'cl.json'))).players].filter(p => p.role !== 'COACH' && p.sourcePage).map(p => ({ id: p.id, link: p.sourcePage }));
await init();
const by = {}, links = [...new Set(list.map(p => p.link))], unknown = new Set();
for (let i = 0; i < links.length; i += 40) {
  for (let off = 0; ; off += 500) {
    const j = await api({
      action: 'cargoquery', tables: 'ScoreboardPlayers', fields: 'Link,Champion,PlayerWin=Win,YEAR(DateTime_UTC)=Yr,COUNT(*)=G,SUM(Kills)=K,SUM(Deaths)=D,SUM(Assists)=A',
      where: `${inList('Link', links.slice(i, i + 40))} AND DateTime_UTC >= "${FROM}-01-01" AND DateTime_UTC < "${Y + 1}-01-01"`,
      group_by: 'Link,Champion,PlayerWin,YEAR(DateTime_UTC)', order_by: 'Link,Champion,PlayerWin,YEAR(DateTime_UTC)', limit: '500', offset: String(off),
    });
    const b = (j.cargoquery || []).map(r => r.title); b.forEach(r => (by[r.Link.toLowerCase()] ||= []).push(r));
    if (b.length < 500) break;
  }
  log(`  선수 ${Math.min(i + 40, links.length)}/${links.length}`);
}
const pools = {};
for (const p of list) {
  const m = {};
  for (const r of by[p.link.toLowerCase()] || []) {
    const c = champId[norm(r.Champion)]; if (!c) { unknown.add(r.Champion); continue; }
    const e = m[c] ||= { c, g: 0, w: 0, k: 0, d: 0, a: 0, g26: 0 }, g = +r.G;
    e.g += g; if (r.Win === 'Yes') e.w += g; e.k += +r.K || 0; e.d += +r.D || 0; e.a += +r.A || 0; if (+r.Yr === Y) e.g26 += g;
  }
  const L = Object.values(m).sort((a, b) => b.g - a.g || (a.c < b.c ? -1 : 1)); if (L.length) pools[p.id] = L;
}
if (unknown.size) console.warn('매칭 안 된 챔피언:', [...unknown].join(', '));
await writeFile(path.join(OUT, 'past', `${Y}-lc-pools.json`), JSON.stringify({ meta: { source: 'Leaguepedia ScoreboardPlayers', from: `${FROM}-01-01`, to: `${Y}-12-31`, players: Object.keys(pools).length }, pools }));
log(`저장: ${Object.keys(pools).length}명 / ${list.length}명`);
