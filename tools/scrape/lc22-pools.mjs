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
// 이름을 바꾼 선수(예: Jenax → JNX)는 기록이 페이지 두 개로 갈린다 → 실명 + 생일이 같은 페이지를 함께 받아 합친다
const names = await J(path.join(OUT, 'past', `${Y}-names.json`)), person = {}, who = l => { const n = names[l.toLowerCase()]; return n && n[0] && n[3] ? n[0].toLowerCase() + '|' + n[3] : null; };
[...(await J(path.join(OUT, 'past', `${Y}.json`))).players, ...(await J(path.join(OUT, 'past', `${Y}-cl.json`))).players].forEach(p => { const w = p.link && who(p.link); if (w) (person[w] ||= new Set()).add(p.link); });
const same = {}, mine = new Set(list.map(p => p.link.toLowerCase()));
list.forEach(p => { const w = who(p.link); if (w && person[w]) same[p.id] = [...person[w]].filter(l => !mine.has(l.toLowerCase())); });
await init();
const by = {}, links = [...new Set(list.map(p => p.link))], unknown = new Set(), more = [...new Set(Object.values(same).flat())];
while (links.length % 40 && more.length) links.push('');   // 받아 둔 묶음(.cache)을 그대로 쓰도록 덧붙일 페이지는 새 묶음으로
links.push(...more); if (more.length) log('이름을 바꾼 페이지:', more.join(', '));
for (let i = 0; i < links.length; i += 40) {
  for (let off = 0; ; off += 500) {
    const j = await api({
      action: 'cargoquery', tables: 'ScoreboardPlayers', fields: 'Link,Champion,PlayerWin=Win,YEAR(DateTime_UTC)=Yr,COUNT(*)=G,SUM(Kills)=K,SUM(Deaths)=D,SUM(Assists)=A',
      where: `${inList('Link', links.slice(i, i + 40).filter(Boolean))} AND DateTime_UTC >= "${FROM}-01-01" AND DateTime_UTC < "${Y + 1}-01-01"`,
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
  for (const r of [p.link, ...(same[p.id] || [])].flatMap(l => by[l.toLowerCase()] || [])) {
    const c = champId[norm(r.Champion)]; if (!c) { unknown.add(r.Champion); continue; }
    const e = m[c] ||= { c, g: 0, w: 0, k: 0, d: 0, a: 0, g26: 0 }, g = +r.G;
    e.g += g; if (r.Win === 'Yes') e.w += g; e.k += +r.K || 0; e.d += +r.D || 0; e.a += +r.A || 0; if (+r.Yr === Y) e.g26 += g;
  }
  const L = Object.values(m).sort((a, b) => b.g - a.g || (a.c < b.c ? -1 : 1)); if (L.length) pools[p.id] = L;
}
if (unknown.size) console.warn('매칭 안 된 챔피언:', [...unknown].join(', '));
await writeFile(path.join(OUT, 'past', `${Y}-lc-pools.json`), JSON.stringify({ meta: { source: 'Leaguepedia ScoreboardPlayers', from: `${FROM}-01-01`, to: `${Y}-12-31`, players: Object.keys(pools).length }, pools }));
log(`저장: ${Object.keys(pools).length}명 / ${list.length}명`);
