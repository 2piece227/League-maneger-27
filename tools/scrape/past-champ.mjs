// 레거시 모드: 그해 프로 경기 챔피언 기록 · 밴픽 (4대 리그 + MSI · 월즈) → tools/scrape/out/past-{YEAR}-sp.json · past-{YEAR}-pb.json
//   tools/past-champ.py 가 이것으로 data/past/{YEAR}/champ-stats.json · draft-model.json 을 만든다
//   (지금 게임용 tools/scrape/champ-stats.mjs · drafts.mjs 와 같은 항목)
// 실행: YEAR=2022 node tools/scrape/past-champ.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { init, cargo, log } from './lp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const Y = +(process.env.YEAR || 2022);
const LG = Y <= 2018 ? ['Champions/%', 'LCK/%', 'LPL/%', 'EU LCS/%', 'NA LCS/%'] : Y >= 2025 ? ['LCK/%', 'LPL/%', 'LEC/%', 'LTA North/%', 'LTA/%', '%First Stand%'] : ['LCK/%', 'LPL/%', 'LEC/%', 'LCS/%'];
const lg = A => '(' + [...LG, '%Mid-Season Invitational%', '%World Championship%'].map(p => `${A}.OverviewPage LIKE "${p}"`).join(' OR ') + ')';
const when = `SG.DateTime_UTC >= "${Y}-01-01" AND SG.DateTime_UTC < "${Y + 1}-01-01"`;

await init();
await mkdir(path.join(HERE, 'out'), { recursive: true });
const sp = await cargo({
  tables: 'ScoreboardPlayers=SP,ScoreboardGames=SG', joinOn: 'SP.GameId=SG.GameId',
  fields: 'SP.GameId=G,SP.Champion=C,SP.IngameRole=R,SP.Side=S,SP.PlayerWin=W,SP.Items=I,SP.SummonerSpells=SS,SP.Kills=K,SP.Deaths=D,SP.Assists=A,SP.Gold=Gold,SP.CS=CS,SG.Gamelength_Number=Len,SG.DateTime_UTC=Dt',
  where: `${when} AND ${lg('SG')}`, orderBy: 'SP.GameId,SP.Side,SP.IngameRole',
});
await writeFile(path.join(HERE, `out/past-${Y}-sp.json`), JSON.stringify(sp));
log(`선수 기록 ${sp.length}행`);
const cols = [];
for (const t of [1, 2]) for (let i = 1; i <= 5; i++) cols.push(`PB.Team${t}Ban${i}=b${t}${i}`, `PB.Team${t}Pick${i}=p${t}${i}`, `PB.Team${t}Role${i}=r${t}${i}`);
const pb = await cargo({
  tables: 'PicksAndBansS7=PB,ScoreboardGames=SG', joinOn: 'PB.GameId=SG.GameId',
  fields: ['PB.GameId=G', 'PB.OverviewPage=O', 'PB.Winner=W', 'SG.DateTime_UTC=D', 'SG.Patch=P', ...cols].join(','),
  where: `${when} AND ${lg('PB')}`, orderBy: 'SG.DateTime_UTC',
});
await writeFile(path.join(HERE, `out/past-${Y}-pb.json`), JSON.stringify(pb));
log(`밴픽 ${pb.length}게임`);
