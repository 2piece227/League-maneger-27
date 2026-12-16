// 솔랭 챔피언별 스킬 선마 순서 (경기 타임라인의 SKILL_LEVEL_UP) → data/soloq-skillorder.json
// soloq-games.mjs로 받은 게임(tools/scrape/out/soloq-games.jsonl)의 타임라인을 받아, 챔피언마다 가장 흔한 '먼저 마스터한 순서'(예: QEW)와 1~3레벨 순서를 센다
// 쓰는 곳: 엔진 v3 스킬 랭크 (js/combat3.js rank) — 예전에는 레벨에 따라 Q · W · E가 똑같이 올랐다
// 실행: NODE_USE_ENV_PROXY=1 node tools/scrape/soloq-skillorder.mjs [게임 수]   (tools/scrape/.env 의 RIOT_KEY 또는 환경변수)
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
const ids = (await readFile(path.join(HERE, 'out', 'soloq-games.jsonl'), 'utf8')).split('\n').filter(Boolean).map(l => JSON.parse(l).id).slice(0, +process.argv[2] || 600);
const K = ['', 'Q', 'W', 'E', 'R'], C = {};
let n = 0;
const q = [...ids];
await Promise.all(Array.from({ length: 6 }, async () => {
  while (q.length) {
    const id = q.shift(), [m, t] = [await riot(`/lol/match/v5/matches/${id}`), await riot(`/lol/match/v5/matches/${id}/timeline`)];
    if (!m || !m.info || !t || !t.info) continue;
    n++; if (n % 50 === 0) console.log(n, '게임');
    const ups = {};
    for (const f of t.info.frames) for (const e of f.events || []) if (e.type === 'SKILL_LEVEL_UP' && e.levelUpType === 'NORMAL') (ups[e.participantId] ||= []).push(K[e.skillSlot]);
    for (const p of m.info.participants) {
      const seq = ups[p.participantId]; if (!seq || seq.length < 13) continue;
      const r = { Q: 0, W: 0, E: 0 }, done = [];
      for (const k of seq) { if (k === 'R') continue; r[k]++; if (r[k] === 5) done.push(k); }
      const rest = ['Q', 'W', 'E'].filter(k => !done.includes(k)).sort((a, b) => r[b] - r[a]), max = [...done, ...rest].join('');
      const first = seq.filter(k => k !== 'R').slice(0, 3).join('');
      const x = (C[p.championName] ||= { g: 0, max: {}, first: {} }); x.g++; x.max[max] = (x.max[max] || 0) + 1; x.first[first] = (x.first[first] || 0) + 1;
    }
  }
}));
const top = o => Object.entries(o).sort((a, b) => b[1] - a[1])[0];
const out = {};
for (const [c, x] of Object.entries(C).sort()) { const [mx, mn] = top(x.max), [f] = top(x.first); out[c] = { g: x.g, max: mx, share: +(mn / x.g).toFixed(2), first: f }; }
await writeFile(path.join(ROOT, 'data', 'soloq-skillorder.json'), JSON.stringify({ meta: { source: 'Riot 솔랭 경기 타임라인 (KR)', games: n, note: 'max: 먼저 마스터한 순서 · first: 1~3레벨에 찍은 순서 · share: max가 나온 비율' }, champs: out }, null, 0).replace(/},"/g, '},\n"'));
console.log('완료', n, '게임', Object.keys(out).length, '챔피언');
