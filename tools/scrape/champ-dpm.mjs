// 프로 경기 챔피언별 DPM (챔피언에게 준 피해 ÷ 경기 시간) → data/champ-dpm.json
// 엔진 피해량 검증용 (tools/dpm-compare.py). 경기 전체 합계만 공개돼 있어 시간대 구분은 솔랭 타임라인(soloq-games.mjs)으로 한다.
// 실행: node tools/scrape/champ-dpm.mjs   (FROM=2025-01-01 기본, champ-stats.mjs와 같은 리그 · 대회)
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, cargo, OUT, log } from './lp.mjs';

const FROM = process.env.FROM || '2025-01-01';
const WHERE = `SG.DateTime_UTC >= "${FROM}" AND (SG.OverviewPage LIKE "LCK/%" OR SG.OverviewPage LIKE "LPL/%" OR SG.OverviewPage LIKE "LEC/%" OR SG.OverviewPage LIKE "LCS/%" OR SG.OverviewPage LIKE "%World Championship%" OR SG.OverviewPage LIKE "%Mid-Season Invitational%" OR SG.OverviewPage LIKE "%First Stand%" OR SG.OverviewPage LIKE "%Esports World Cup%")`;

await init();
const rows = await cargo({
  tables: 'ScoreboardPlayers=SP,ScoreboardGames=SG', joinOn: 'SP.GameId=SG.GameId',
  fields: 'SP.GameId=G,SP.Champion=C,SP.IngameRole=R,SP.DamageToChampions=Dmg,SG.Gamelength_Number=Len',
  where: WHERE, orderBy: 'SP.GameId,SP.Side,SP.IngameRole',
});
log(`행 ${rows.length}개`);

const ROLE = { Top: 'TOP', Jungle: 'JGL', Mid: 'MID', Bot: 'BOT', Support: 'SUP' };
const champ = {}, role = {}, games = new Set();
const add = (o, k, dmg, len) => { const x = (o[k] ||= { g: 0, dmg: 0, min: 0 }); x.g++; x.dmg += dmg; x.min += len; };
for (const r of rows) {
  const ro = ROLE[r.R], len = +r.Len, dmg = +r.Dmg;
  if (!ro || !r.C || !(len > 10) || !(dmg > 0)) continue;
  games.add(r.G);
  add(champ, r.C + '|' + ro, dmg, len); add(role, ro, dmg, len);
}
const fin = x => ({ g: x.g, dpm: Math.round(x.dmg / x.min) });
const out = { meta: { source: 'Leaguepedia ScoreboardPlayers.DamageToChampions', from: FROM, games: games.size, scrapedAt: new Date().toISOString() },
  roles: Object.fromEntries(Object.entries(role).map(([k, x]) => [k, fin(x)])),
  champs: Object.fromEntries(Object.entries(champ).map(([k, x]) => [k, fin(x)])) };
await writeFile(path.join(OUT, 'champ-dpm.json'), JSON.stringify(out));
log(`경기 ${games.size} · 챔피언-포지션 ${Object.keys(out.champs).length}`, JSON.stringify(out.roles));
