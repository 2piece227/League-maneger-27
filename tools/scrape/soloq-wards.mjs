// 솔랭 와드 설치 위치 (경기 타임라인의 WARD_PLACED) → data/soloq-wards.json
// Riot 타임라인은 와드 좌표를 주지 않는다: 설치한 선수의 위치를 앞뒤 1분 프레임 사이에서 시각 비율로 이어 추정한다 (오차가 크다 — 경향을 보는 용도)
//  dt: 가까운 프레임까지의 시간(초). 짧을수록 정확하다
// 쓰는 곳: 엔진 와드 자리(js/vision.js RIVER · OWN)와 비교
// 실행: NODE_USE_ENV_PROXY=1 node tools/scrape/soloq-wards.mjs [게임 수]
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
const games = (await readFile(path.join(HERE, 'out', 'soloq-games.jsonl'), 'utf8')).split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(x => x.dur >= 900).slice(0, +process.argv[2] || 400);
const W = []; let n = 0;
const q = [...games];
const POS = { TOP: 'TOP', JUNGLE: 'JGL', MIDDLE: 'MID', BOTTOM: 'BOT', UTILITY: 'SUP' };
await Promise.all(Array.from({ length: 6 }, async () => {
  while (q.length) {
    const G = q.shift(), t = await riot(`/lol/match/v5/matches/${G.id}/timeline`);
    if (!t || !t.info) continue;
    n++; if (n % 50 === 0) console.log(n, '게임');
    const F = t.info.frames, who = Object.fromEntries(G.p.map(p => [p.i, p]));
    const at = (pid, ms) => {
      const i = Math.min(F.length - 1, Math.floor(ms / 60000)), j = Math.min(F.length - 1, i + 1);
      const a = F[i].participantFrames[pid], b = F[j].participantFrames[pid]; if (!a || !b || !a.position || !b.position) return null;
      const f = j === i ? 0 : (ms - F[i].timestamp) / Math.max(1, F[j].timestamp - F[i].timestamp);
      return { x: Math.round(a.position.x + (b.position.x - a.position.x) * f), y: Math.round(a.position.y + (b.position.y - a.position.y) * f), dt: Math.round(Math.min(ms - F[i].timestamp, F[j].timestamp - ms) / 1000) };
    };
    for (const f of F) for (const e of f.events || []) {
      if (e.type !== 'WARD_PLACED' || !e.creatorId || e.wardType === 'UNDEFINED' || e.wardType === 'TEEMO_MUSHROOM') continue;
      const p = who[e.creatorId], s = at(e.creatorId, e.timestamp); if (!p || !s) continue;
      W.push({ g: G.id, t: Math.round(e.timestamp / 1000), type: e.wardType, pos: POS[p.pos] || p.pos, side: p.t === 100 ? 'B' : 'R', c: p.c, ...s });
    }
  }
}));
// 맵 %: 엔진과 같은 기준 (x 왼쪽 → 오른쪽, y 위 → 아래, 블루 진영 아래 왼쪽). 레드 와드는 블루 기준으로 뒤집어 합친 칸(own)도 같이
const M = 14870, pct = (x, y) => [Math.round(x / M * 1000) / 10, Math.round((1 - y / M) * 1000) / 10];
const out = W.map(w => { const [px, py] = pct(w.x, w.y); return [w.t, w.type[0], w.pos, w.side, px, py, w.dt]; });
await writeFile(path.join(ROOT, 'data', 'soloq-wards.json'), JSON.stringify({ meta: { source: 'Riot 솔랭 경기 타임라인 (KR, 15분 이상)', games: n, wards: out.length,
  cols: ['t(초)', '종류 Y=장신구 S=시야 C=제어 B=망원형', '포지션', '진영', 'x%', 'y%(위=0)', '가까운 프레임까지 초'], note: '위치는 설치한 선수의 앞뒤 1분 위치를 이어 추정한 값 (dt가 작을수록 정확)' }, w: out }));
console.log('완료', n, '게임', out.length, '와드');
