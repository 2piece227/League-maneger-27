// 프로 경기 시간대별 킬 · 골드 · 팀 내 피해 비중 → data/pro-timeline.json
// 출처: lolesports 공식 통계 피드 (esports-api.lolesports.com 일정 · feed.lolesports.com 라이브 통계)
//  절대 피해량은 없고 팀 내 비중(championDamageShare)만 있다. 시간은 첫 프레임 기준 실제 시계라 정지(퍼즈) 시간이 섞일 수 있다
// 실행: NODE_USE_ENV_PROXY=1 node tools/scrape/pro-timeline.mjs [리그 slug=lck] [최대 경기 수=400]
import { writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const KEY = '0TvQnueqKa5mxJntVWt0w4LpLfEkrV1Ta8rQBb9Z';   // lolesports 웹사이트가 쓰는 공개 키
const [SLUG = 'lck', MAX = '400'] = process.argv.slice(2);
const CP = [8, 14, 20, 25];                                      // 기록하는 시점 (분)
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, api) {
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(url, api ? { headers: { 'x-api-key': KEY } } : {});
      if (r.status === 204) return null;
      if (r.ok) return await r.json();
      if (r.status === 404 || r.status === 400) return null;
    } catch { }
    await sleep(1500 * (i + 1));
  }
  return null;
}
const API = 'https://esports-api.lolesports.com/persisted/gw', FEED = 'https://feed.lolesports.com/livestats/v1';
const iso = ms => new Date(Math.floor(ms / 10000) * 10000).toISOString().replace('.000', '');

const lg = (await get(`${API}/getLeagues?hl=ko-KR`, 1)).data.leagues.find(l => l.slug === SLUG);
const matches = [];
let page = null;
for (let i = 0; i < 12 && matches.length < +MAX; i++) {
  const s = await get(`${API}/getSchedule?hl=ko-KR&leagueId=${lg.id}${page ? '&pageToken=' + page : ''}`, 1);
  if (!s) break;
  const ev = s.data.schedule.events.filter(e => e.state === 'completed' && e.type === 'match' && e.startTime >= '2025-01-01');
  matches.push(...ev.map(e => ({ id: e.match.id, t: e.startTime })));
  page = s.data.schedule.pages.older; if (!page) break;
}
console.log('경기(매치)', matches.length);

const games = [];
const done = new Set();
async function oneGame(gid) {
  const w0 = await get(`${FEED}/window/${gid}`); if (!w0 || !w0.frames || !w0.frames.length) return null;
  const meta = w0.gameMetadata, t0 = Date.parse(w0.frames[0].rfc460Timestamp);
  const roles = [...meta.blueTeamMetadata.participantMetadata, ...meta.redTeamMetadata.participantMetadata].map(p => [p.championId, p.role]);
  const snap = async m => {
    const at = iso(t0 + m * 60000), w = await get(`${FEED}/window/${gid}?startingTime=${at}`); if (!w || !w.frames || !w.frames.length) return null;
    const f = w.frames[0], d = await get(`${FEED}/details/${gid}?startingTime=${at}`), df = d && d.frames && d.frames[0];
    return {
      m, state: w.frames[w.frames.length - 1].gameState,
      k: [f.blueTeam.totalKills, f.redTeam.totalKills], gold: [f.blueTeam.totalGold, f.redTeam.totalGold],
      tw: [f.blueTeam.towers, f.redTeam.towers], dr: [f.blueTeam.dragons.length, f.redTeam.dragons.length], br: [f.blueTeam.barons, f.redTeam.barons],
      share: df ? df.participants.map(p => +(p.championDamageShare || 0).toFixed(4)) : null,
      lvl: [...f.blueTeam.participants, ...f.redTeam.participants].map(p => p.level),
    };
  };
  const out = { id: gid, roles, cp: [] };
  for (const m of CP) { const s = await snap(m); if (!s) break; out.cp.push(s); if (s.state === 'finished') break; }
  // 끝: 5분씩 넘어가며 finished를 찾고, 그 안에서 1분씩
  let last = out.cp[out.cp.length - 1]; if (!last) return null;
  let m = last.m;
  while (last.state !== 'finished' && m < 70) { m += 5; const s = await snap(m); if (!s) break; if (s.state === 'finished') { for (let x = m - 4; x <= m; x++) { const s2 = await snap(x); if (s2 && s2.state === 'finished') { last = s2; break; } } break; } last = s; }
  if (last.state !== 'finished') return null;
  out.end = last; out.len = last.m;
  return out;
}
const q = [...matches];
await Promise.all(Array.from({ length: 4 }, async () => {
  while (q.length) {
    const mt = q.shift(), ev = await get(`${API}/getEventDetails?hl=ko-KR&id=${mt.id}`, 1);
    const gs = ev && ev.data.event.match ? ev.data.event.match.games.filter(g => g.state === 'completed') : [];
    for (const g of gs) {
      if (done.has(g.id)) continue; done.add(g.id);
      const r = await oneGame(g.id); if (r) { r.date = mt.t.slice(0, 10); games.push(r); }
      if (games.length % 20 === 0 && r) console.log(games.length, '판');
    }
  }
}));
await writeFile(path.join(ROOT, 'data/pro-timeline.json'), JSON.stringify({ meta: { source: 'lolesports 공식 통계 피드 (' + SLUG + ', 2025~)', games: games.length, note: 'k 팀 킬 누적 · gold 팀 골드 · share 팀 내 챔피언 피해 비중(0~1) · 시간은 첫 프레임 기준 (정지 시간 포함 가능)' }, games }));
console.log('끝', games.length, '판');
