// 2027 스토브리그 공식 이동 (Leaguepedia RosterChanges, 2026-11-01 이후) → data/stove-2027.json
//   게임은 사용자가 아무것도 건드리지 않으면 이 결과대로 흘러가게 쓴다 (js/stove.js). 실행: node tools/scrape/stove.mjs [--raw]
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, api, inList, OUT, log } from './lp.mjs';

const FROM = process.env.STOVE_FROM || '2026-11-01';
const J = f => readFile(path.join(OUT, f), 'utf8').then(JSON.parse);
const [P, T, CL] = await Promise.all([J('players.json'), J('teams.json'), J('cl.json')]);
const players = [...P.players, ...CL.players].filter(p => p.sourcePage);
const byPage = Object.fromEntries(players.map(p => [p.sourcePage, p]));
const teamByPage = Object.fromEntries([...T.teams, ...CL.teams].filter(t => t.sourcePage).map(t => [t.sourcePage, t]));

await init();
const rows = [];
for (let i = 0; i < players.length; i += 40) {
  const j = await api({ action: 'cargoquery', tables: 'RosterChanges', fields: 'Date_Sort,Player,Direction,Team,Role,RoleModifier,Status,Tournaments', where: `${inList('Player', players.slice(i, i + 40).map(p => p.sourcePage))} AND Date_Sort >= '${FROM}'`, order_by: 'Date_Sort', limit: '500' });
  if (j.error) throw new Error(j.error.info);
  rows.push(...(j.cargoquery || []).map(r => r.title));
  log(`  선수 ${Math.min(i + 40, players.length)}/${players.length} · 기록 ${rows.length}`);
}
if (process.argv.includes('--raw')) { await writeFile(path.join(HERE_OUT(), 'stove-raw.json'), JSON.stringify(rows, null, 1)); }

// 선수마다 날짜순으로 떠남(Leave) · 들어옴(Join)을 이어 붙인다 → 마지막 상태가 2027 소속
const moves = [];
const per = {};
rows.filter(r => r.Status !== 'temp_sub').forEach(r => (per[r.Player] ||= []).push(r));   // 임시 대체 선수(데마시아컵 등)는 소속 변화가 아니다
for (const [page, L] of Object.entries(per)) {
  const p = byPage[page]; if (!p) continue;
  L.sort((a, b) => a['Date Sort'].localeCompare(b['Date Sort']) || (a.Direction === 'Leave' ? -1 : 1));
  for (const r of L) {
    const t = teamByPage[r.Team];
    moves.push({ date: r['Date Sort'], id: p.id, name: p.name, dir: r.Direction === 'Join' ? 'join' : 'leave', team: t ? t.id : null, teamPage: r.Team, role: r.Role, mod: r.RoleModifier || '', status: r.Status || '' });
  }
}
moves.sort((a, b) => a.date.localeCompare(b.date) || (a.dir === 'leave' ? -1 : 1));
// 선수별 2027 결과 요약: 마지막 join 팀 (leave 뒤 join이 없으면 무소속)
const result = {};
for (const m of moves) {
  const R = (result[m.id] ||= { name: m.name, from: (players.find(p => p.id === m.id) || {}).team, to: undefined, date: null });
  if (m.dir === 'join') { R.to = m.team || m.teamPage; R.date = m.date; }
  else if (R.to === undefined || R.to === m.team || R.to === m.teamPage) { R.to = null; R.date = m.date; }
}
await writeFile(path.join(OUT, 'stove-2027.json'), JSON.stringify({ _note: `2027 스토브리그 공식 이동 (Leaguepedia RosterChanges ${FROM}~, tools/scrape/stove.mjs). result: 선수별 2027 소속 (null = 무소속 · 은퇴)`, asOf: new Date().toISOString().slice(0, 10), moves, result }, null, 1));
log(`이동 ${moves.length}건 · 선수 ${Object.keys(result).length}명 → data/stove-2027.json`);
function HERE_OUT() { return path.join(path.dirname(new URL(import.meta.url).pathname), 'out'); }
