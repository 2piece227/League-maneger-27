// 솔랭 챔피언별 피해 종류 (물리 · 마법 · 고정, 챔피언에게 준 피해) → data/soloq-dmgtype.json
// soloq-games.mjs로 받은 게임(tools/scrape/out/soloq-games.jsonl)의 경기 기록을 다시 받아 집계한다.
// 쓰는 곳: 엔진 v3 검증 — AP 메이지의 물리 피해 ≈ 평타 몫 (tools/dpm-compare.py)
// 실행: NODE_USE_ENV_PROXY=1 node tools/scrape/soloq-dmgtype.mjs   (tools/scrape/.env 의 RIOT_KEY 또는 환경변수)
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..');
const env = Object.fromEntries((await readFile(path.join(HERE, '.env'), 'utf8').catch(() => '')).split(/\r?\n/).map(l => l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map(m => [m[1], m[2]]));
const KEY = env.RIOT_KEY || process.env.RIOT_KEY;
if (!KEY) { console.error('RIOT_KEY 가 없습니다.'); process.exit(1); }
const stamps = [];
async function riot(p) {
  for (let i = 0; i < 6; i++) {
    for (;;) { const now = Date.now(); while (stamps.length && now - stamps[0] > 121500) stamps.shift(); if (stamps.length < 97 && stamps.filter(t => now - t < 1100).length < 18) break; await new Promise(r => setTimeout(r, 300)); }
    stamps.push(Date.now());
    let r; try { r = await fetch(`https://asia.api.riotgames.com${p}`, { headers: { 'X-Riot-Token': KEY } }); } catch { await new Promise(r => setTimeout(r, 3000)); continue; }
    if (r.status === 429) { await new Promise(res => setTimeout(res, (+r.headers.get('retry-after') || 10) * 1000)); continue; }
    if (r.status === 401 || r.status === 403) { console.error('키가 만료됐거나 잘못됐습니다 (HTTP ' + r.status + ').'); process.exit(1); }
    if (r.status >= 500) { await new Promise(res => setTimeout(res, 2000)); continue; }
    return r.ok ? r.json() : null;
  }
  return null;
}
const ids = (await readFile(path.join(HERE, 'out', 'soloq-games.jsonl'), 'utf8')).split('\n').filter(Boolean).map(l => JSON.parse(l).id);
const POS = { TOP: 'TOP', JUNGLE: 'JGL', MIDDLE: 'MID', BOTTOM: 'BOT', UTILITY: 'SUP' }, C = {};
let n = 0;
const q = [...ids];
await Promise.all(Array.from({ length: 6 }, async () => {
  while (q.length) {
    const id = q.shift(), m = await riot(`/lol/match/v5/matches/${id}`); if (!m || !m.info) continue;
    n++; if (n % 100 === 0) console.log(n, '게임');
    for (const p of m.info.participants) {
      const role = POS[p.teamPosition]; if (!role) continue;
      const x = (C[p.championName + '|' + role] ||= { g: 0, ph: 0, mg: 0, tr: 0 });
      x.g++; x.ph += p.physicalDamageDealtToChampions; x.mg += p.magicDamageDealtToChampions; x.tr += p.trueDamageDealtToChampions;
    }
  }
}));
const out = { meta: { source: 'Riot API 경기 기록 · KR 챌린저/그마 솔랭 (soloq-games.jsonl과 같은 게임)', games: n, fields: '[판수, 물리 비율, 마법 비율, 고정 비율]' }, champs: {} };
for (const [k, x] of Object.entries(C)) { const t = x.ph + x.mg + x.tr || 1; out.champs[k] = [x.g, +(x.ph / t).toFixed(3), +(x.mg / t).toFixed(3), +(x.tr / t).toFixed(3)]; }
await writeFile(path.join(ROOT, 'data/soloq-dmgtype.json'), JSON.stringify(out));
console.log('끝', n, '게임 ·', Object.keys(out.champs).length, '챔피언-포지션');
