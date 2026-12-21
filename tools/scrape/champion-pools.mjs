// 선수별 챔피언 폭 (최근 3시즌 프로 경기 기록) → data/champion-pools.json
// Leaguepedia ScoreboardPlayers를 선수·챔피언별로 묶어 판수·승수·KDA를 받고 숙련도(1~20)와 시그니처를 계산한다.
// 실행: node tools/scrape/champion-pools.mjs   (champions.json, players.json 이 먼저 있어야 함)
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, api, inList, OUT, log } from './lp.mjs';

const FROM = process.env.FROM || '2024-01-01';   // FROM=2021-01-01: 최근 기록이 거의 없는 선수만 더 예전 기록까지 (ONLY와 함께)
const RECENT = '2026-01-01';

// 1군(players.json) + 2군(cl.json) + 직접 추가한 FA(custom.json, sourcePage가 없으면 이름). 예전에는 1군만 받아 2군 · 추가 선수는 숙련도가 모두 0이었다
const read = async f => { try { return JSON.parse(await readFile(path.join(OUT, f), 'utf8')); } catch { return {}; } };
const players = [...(await read('players.json')).players || [], ...((await read('cl.json')).players || []), ...(((await read('custom.json')).freeAgents || []).map(p => ({ ...p, sourcePage: p.sourcePage || p.name })))]
  .filter(p => p.role !== 'COACH' && p.sourcePage).filter((p, i, a) => a.findIndex(q => q.id === p.id) === i)
  .filter(p => !process.env.ONLY || process.env.ONLY.split(',').includes(p.id));   // ONLY=id,id: 그 선수만 받아 기존 파일에 합친다 (다른 선수 수치는 그대로)
const champs = JSON.parse(await readFile(path.join(OUT, 'champions.json'), 'utf8')).champions;
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const champId = Object.fromEntries(champs.flatMap(c => [[norm(c.nameEn), c.id], [norm(c.id), c.id]]));
const byLink = Object.fromEntries(players.map(p => [p.sourcePage, p.id]));

await init();

// 그룹 쿼리: 한 번에 선수 40명씩
async function grouped(where) {
  const rows = [];
  const links = Object.keys(byLink);
  for (let i = 0; i < links.length; i += 40) {
    for (let offset = 0; ; offset += 500) {
      const j = await api({
        action: 'cargoquery', tables: 'ScoreboardPlayers',
        fields: 'Link,Champion,COUNT(*)=G,SUM(Kills)=K,SUM(Deaths)=D,SUM(Assists)=A',
        where: `${inList('Link', links.slice(i, i + 40))} AND ${where}`,
        group_by: 'Link,Champion', limit: '500', offset: String(offset),
      });
      const batch = (j.cargoquery || []).map(r => r.title);
      rows.push(...batch);
      if (batch.length < 500) break;
    }
    log(`  선수 ${Math.min(i + 40, links.length)}/${links.length}`);
  }
  return rows;
}

log('전체 기록');
const all = await grouped(`DateTime_UTC >= "${FROM}"`);
log('승리 기록');
const wins = await grouped(`DateTime_UTC >= "${FROM}" AND PlayerWin = "Yes"`);
log(`최근 시즌 (${RECENT.slice(0, 4)})`);
const recent = await grouped(`DateTime_UTC >= "${RECENT}"`);

const key = r => r.Link + '|' + r.Champion;
const winMap = Object.fromEntries(wins.map(r => [key(r), +r.G]));
const recentMap = Object.fromEntries(recent.map(r => [key(r), +r.G]));
const unknown = new Set();

// 원본 기록만 저장한다. 숙련도·시그니처는 게임 안에서 js/mastery-model.js 로 계산 (솔랭·대회로 계속 변하므로)
const pools = {};
for (const r of all) {
  const pid = byLink[r.Link];
  const cid = champId[norm(r.Champion)];
  if (!pid) continue;
  if (!cid) { unknown.add(r.Champion); continue; }
  (pools[pid] ||= []).push({ c: cid, g: +r.G, w: winMap[key(r)] || 0, k: +r.K, d: +r.D, a: +r.A, g26: recentMap[key(r)] || 0 });
}
Object.values(pools).forEach(l => l.sort((x, y) => y.g - x.g));
if (unknown.size) console.warn('매칭 안 된 챔피언:', [...unknown].join(', '));

const noData = players.filter(p => !pools[p.id]).map(p => p.name);
if (process.env.ONLY) { const old = await read('champion-pools.json'); Object.assign(old.pools, pools); await writeFile(path.join(OUT, 'champion-pools.json'), JSON.stringify(old)); log(`합침: ${Object.keys(pools).join(', ')} · 기록 없음 ${noData.join(', ') || '-'}`); process.exit(0); }
await writeFile(path.join(OUT, 'champion-pools.json'), JSON.stringify({
  meta: { source: 'Leaguepedia ScoreboardPlayers', from: FROM, recentFrom: RECENT, scrapedAt: new Date().toISOString(), players: Object.keys(pools).length },
  pools,
}));
log(`선수 ${Object.keys(pools).length}명, 기록 없음 ${noData.length}명`);
if (noData.length) console.log('기록 없음:', noData.join(', '));
