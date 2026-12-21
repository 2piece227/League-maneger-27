// 과거 시즌 선수별 경기 지표 (1군 + 2군) → data/past/{YEAR}-stats.json
//   지금 선수용 tools/scrape/player-stats.mjs 와 같은 항목 (분당 CS · 골드 · 딜 · 시야, 팀 킬 · 팀 골드, 국제전)
//   1군: 그해 LCK · LPL · LEC · LCS  /  2군: LCK CL · LDL · NA Academy (유럽 2군은 여러 지역 리그에 흩어져 있어 뺌)
//   2군 선수는 이름 · 생일 · 국적도 받는다 (1군은 data/past/{YEAR}.json 에 있다)
// 실행: YEAR=2022 node tools/scrape/past-stats.mjs
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, api, inList, OUT, log } from './lp.mjs';

const Y = +(process.env.YEAR || 2022);
const FIRST = Y <= 2015 ? { LCK: 'Champions', LPL: 'LPL', LEC: 'EU LCS', LCS: 'NA LCS' }
  : Y <= 2018 ? { LCK: 'LCK', LPL: 'LPL', LEC: 'EU LCS', LCS: 'NA LCS' } : Y >= 2025 ? { LCK: 'LCK', LPL: 'LPL', LEC: 'LEC', LCS: 'LTA North' } : { LCK: 'LCK', LPL: 'LPL', LEC: 'LEC', LCS: 'LCS' };   // 2025: LCS → LTA North
const SECOND = { 'LCK Challengers League': Y <= 2018 ? 'Challengers Korea' : 'LCK CL', 'LoL Development League': 'LDL', 'NA Academy League': 'NA Academy League' };
const ROLE = { Top: 'TOP', Jungle: 'JGL', Mid: 'MID', Bot: 'BOT', ADC: 'BOT', Support: 'SUP' };
const INTL = [`${Y} Mid-Season Invitational%`, `${Y} Season World Championship%`];

await init();
const rowsOf = async params => {
  const out = [];
  for (let off = 0; ; off += 500) {
    const j = await api({ action: 'cargoquery', limit: '500', offset: String(off), ...params });
    if (j.error) throw new Error(j.error.info);
    const r = (j.cargoquery || []).map(x => x.title); out.push(...r);
    if (r.length < 500) return out;
  }
};
const FIELDS = 'SP.Link=Link,SP.Team=Team,SP.Role=Role,SP.Side=Side,SP.PlayerWin=Win,COUNT(*)=G,SUM(SP.Kills)=K,SUM(SP.Deaths)=D,SUM(SP.Assists)=A,SUM(SP.CS)=CS,SUM(SP.Gold)=Gold,SUM(SP.DamageToChampions)=Dmg,SUM(SP.VisionScore)=VS,SUM(SG.Gamelength_Number)=Min,SUM(SG.Team1Kills)=K1,SUM(SG.Team2Kills)=K2,SUM(SG.Team1Gold)=G1,SUM(SG.Team2Gold)=G2';
const grouped = pat => rowsOf({ tables: 'ScoreboardPlayers=SP,ScoreboardGames=SG', join_on: 'SP.GameId=SG.GameId', fields: FIELDS, where: `SG.OverviewPage LIKE "${pat}"`, group_by: 'SP.Link,SP.Team,SP.Role,SP.Side,SP.PlayerWin' });

const P = {};
const add = (r, lg, lvl, intl) => {
  const n = x => +x || 0, side1 = r.Side === '1';
  const p = (P[r.Link] ||= { link: r.Link, lg: {}, teams: {}, roles: {}, s: null, intl: null });
  const key = intl ? 'intl' : 's';
  const s = (p[key] ||= { g: 0, w: 0, k: 0, d: 0, a: 0, cs: 0, gold: 0, dmg: 0, vs: 0, min: 0, tk: 0, tg: 0 });
  s.g += n(r.G); if (r.Win === 'Yes') s.w += n(r.G);
  s.k += n(r.K); s.d += n(r.D); s.a += n(r.A); s.cs += n(r.CS); s.gold += n(r.Gold); s.dmg += n(r.Dmg); s.vs += n(r.VS); s.min += n(r.Min);
  s.tk += n(side1 ? r.K1 : r.K2); s.tg += n(side1 ? r.G1 : r.G2);
  if (!intl) {
    p.lg[lg + '|' + lvl] = (p.lg[lg + '|' + lvl] || 0) + n(r.G);
    p.teams[r.Team] = (p.teams[r.Team] || 0) + n(r.G);
    if (ROLE[r.Role]) p.roles[ROLE[r.Role]] = (p.roles[ROLE[r.Role]] || 0) + n(r.G);
  }
};
for (const [lg, pre] of Object.entries(FIRST)) { const r = await grouped(`${pre}/${Y} Season/%`); r.forEach(x => add(x, lg, 'first')); log(`  1군 ${lg}: ${r.length}줄`); }
for (const [lg, pre] of Object.entries(SECOND)) { const r = await grouped(`${pre}/${Y} Season/%`); r.forEach(x => add(x, lg, 'cl')); log(`  2군 ${lg}: ${r.length}줄`); }
for (const pat of INTL) { const r = await grouped(pat); r.forEach(x => add(x, null, null, true)); log(`  국제전 ${pat}: ${r.length}줄`); }

const top = o => Object.entries(o).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
const list = Object.values(P).filter(p => p.s && p.s.g >= 3).map(p => {
  const [lg, lvl] = (top(p.lg) || '|').split('|');
  return { link: p.link, league: lg, lvl, team: top(p.teams), role: top(p.roles), ...p.s, intl: p.intl };
});
// 2군 선수 정보
const cl = list.filter(p => p.lvl === 'cl').map(p => p.link), info = {};
for (let i = 0; i < cl.length; i += 50)
  (await rowsOf({ tables: 'Players', fields: 'ID,OverviewPage,Name,NativeName,NationalityPrimary,Country,Birthdate', where: inList('OverviewPage', cl.slice(i, i + 50)) })).forEach(r => { info[r.OverviewPage] = r; });
list.forEach(p => { const f = info[p.link]; if (f) Object.assign(p, { name: f.ID || p.link, realName: f.Name || null, nativeName: f.NativeName || null, nation: f.NationalityPrimary || f.Country || null, birth: f.Birthdate || null }); });

await writeFile(path.join(OUT, 'past', `${Y}-stats.json`), JSON.stringify({ year: Y, scrapedAt: new Date().toISOString(), source: 'Leaguepedia ScoreboardPlayers+ScoreboardGames · Players', players: list }));
log(`선수 ${list.length}명 (1군 ${list.filter(p => p.lvl === 'first').length} · 2군 ${list.filter(p => p.lvl === 'cl').length})`);
