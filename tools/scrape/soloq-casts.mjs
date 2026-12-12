// 솔랭 챔피언별 스킬 시전 횟수 (경기 기록의 spell1~4Casts = Q · W · E · R) → data/soloq-casts.json
// soloq-games.mjs로 받은 게임(tools/scrape/out/soloq-games.jsonl)을 다시 받아, 챔피언마다 경기당 · 분당 Q · W · E · R 시전 수를 센다
// 쓰는 곳: 엔진 Kit3 스킬 사용 빈도 맞추기 (tools/kit3-smoke.js · 전체 경기 비교)
// 실행: NODE_USE_ENV_PROXY=1 node tools/scrape/soloq-casts.mjs [게임 수]   (tools/scrape/.env 의 RIOT_KEY 또는 환경변수)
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
const ids = (await readFile(path.join(HERE, 'out', 'soloq-games.jsonl'), 'utf8')).split('\n').filter(Boolean).map(l => JSON.parse(l).id).slice(0, +process.argv[2] || 800);
const C = {}; let n = 0, mins = 0;
const q = [...ids];
await Promise.all(Array.from({ length: 6 }, async () => {
  while (q.length) {
    const id = q.shift(), m = await riot(`/lol/match/v5/matches/${id}`);
    if (!m || !m.info || m.info.queueId !== 420 || m.info.gameDuration < 900) continue;
    const min = m.info.gameDuration / 60; n++; mins += min; if (n % 50 === 0) console.log(n, '게임');
    for (const p of m.info.participants) {
      const x = (C[p.championName] ||= { g: 0, min: 0, Q: 0, W: 0, E: 0, R: 0, pos: {} });
      x.g++; x.min += min; x.pos[p.teamPosition] = (x.pos[p.teamPosition] || 0) + 1;
      x.Q += p.spell1Casts || 0; x.W += p.spell2Casts || 0; x.E += p.spell3Casts || 0; x.R += p.spell4Casts || 0;
    }
  }
}));
const out = {}, r1 = v => Math.round(v * 10) / 10;
for (const [c, x] of Object.entries(C).sort()) {
  out[c] = { g: x.g, min: r1(x.min / x.g), pos: Object.entries(x.pos).sort((a, b) => b[1] - a[1])[0][0],
    game: Object.fromEntries(['Q', 'W', 'E', 'R'].map(k => [k, r1(x[k] / x.g)])), perMin: Object.fromEntries(['Q', 'W', 'E', 'R'].map(k => [k, Math.round(x[k] / x.min * 100) / 100])) };
}
await writeFile(path.join(ROOT, 'data', 'soloq-casts.json'), JSON.stringify({ meta: { source: 'Riot 솔랭 경기 기록 (KR, 15분 이상)', games: n, avgMin: r1(mins / Math.max(1, n)), note: 'game: 경기당 시전 수 · perMin: 분당 시전 수 (Q · W · E · R = spell1~4Casts, 재시전 · 토글도 1회씩 셈)' }, champs: out }, null, 0).replace(/},"/g, '},\n"'));
console.log('완료', n, '게임', Object.keys(out).length, '챔피언');
