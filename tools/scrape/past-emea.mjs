// LEC 구단의 2군 (유럽 지역 리그) → data/past/{YEAR}-emea.json
//   LEC 2군은 한 리그가 아니라 나라별 리그(LFL · LVP SuperLiga · Prime League · Ultraliga · NLC)와 유럽 마스터스에 흩어져 있어 past-stats.mjs 와 따로 받는다
//   years[해]: 지표 표준화에 쓸 그 리그들 전체 선수 기록 (past-stats.mjs 와 같은 항목). 2군 선수(our)는 해마다 유럽 전체 기록(2부 · 튀르키예 · 이탈리아 등)이라 활동 여부를 알 수 있다
//   teams: 2군 팀 → LEC 팀 이름 ({YEAR}.json) · info: 2군 선수의 이름 · 생일 · 국적
// 실행: YEAR=2022 node tools/scrape/past-emea.mjs
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, api, inList, OUT, log } from './lp.mjs';

const Y = +(process.env.YEAR || 2022), LAST = 2025;
const TEAMS = { 2022: { 'Fnatic TQ': 'Fnatic', 'G2 Arctic': 'G2 Esports', 'MAD Lions Madrid': 'MAD Lions', JDXL: 'Excel Esports', 'SK Gaming Prime': 'SK Gaming', 'Team BDS Academy': 'Team BDS',
  'Vitality.Bee': 'Team Vitality', 'Misfits Premier': 'Misfits Gaming', 'AGO ROGUE': 'Rogue', 'Astralis Talent': 'Astralis' } }[Y];
const TOP = ['LFL', 'LVP SuperLiga', 'LES', 'Prime League 1st Division', 'Ultraliga', 'Rift Legends', 'NLC', 'European Masters', 'EMEA Masters'];
const MAJOR = ['LCK', 'LPL', 'LEC', 'LCS', 'LTA North', 'LCK CL', 'LDL', 'NA Academy League', 'LCK Academy Series'];   // past-stats.mjs 가 이미 받는 대회
const ROLE = { Top: 'TOP', Jungle: 'JGL', Mid: 'MID', Bot: 'BOT', ADC: 'BOT', Support: 'SUP' };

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
const grouped = (y, w) => rowsOf({ tables: 'ScoreboardPlayers=SP,ScoreboardGames=SG', join_on: 'SP.GameId=SG.GameId', fields: FIELDS,
  where: `SG.DateTime_UTC >= "${y}-01-01" AND SG.DateTime_UTC < "${y + 1}-01-01" AND ${w}`, group_by: 'SP.Link,SP.Team,SP.Role,SP.Side,SP.PlayerWin', order_by: 'SP.Link,SP.Team,SP.Role,SP.Side,SP.PlayerWin' });
const top = o => Object.entries(o).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
const sum = rows => {
  const P = {}, n = x => +x || 0;
  rows.forEach(r => {
    const side1 = r.Side === '1', s = (P[r.Link] ||= { link: r.Link, teams: {}, roles: {}, g: 0, w: 0, k: 0, d: 0, a: 0, cs: 0, gold: 0, dmg: 0, vs: 0, min: 0, tk: 0, tg: 0 });
    s.g += n(r.G); if (r.Win === 'Yes') s.w += n(r.G);
    s.k += n(r.K); s.d += n(r.D); s.a += n(r.A); s.cs += n(r.CS); s.gold += n(r.Gold); s.dmg += n(r.Dmg); s.vs += n(r.VS); s.min += n(r.Min);
    s.tk += n(side1 ? r.K1 : r.K2); s.tg += n(side1 ? r.G1 : r.G2);
    s.teams[r.Team] = (s.teams[r.Team] || 0) + n(r.G); const ro = ROLE[r.Role]; if (ro) s.roles[ro] = (s.roles[ro] || 0) + n(r.G);
  });
  return Object.values(P).filter(p => p.g >= 3).map(({ link, teams, roles, ...s }) => ({ link, league: 'EMEA Masters', lvl: 'cl', team: top(teams), role: top(roles), ...s }));
};
const LEAGUES = `(${TOP.map(t => `SG.OverviewPage LIKE "${t}/%"`).join(' OR ')})`, NOTMAJOR = MAJOR.map(t => `SG.OverviewPage NOT LIKE "${t}/%"`).join(' AND ');

const years = {}; let our = null;
for (let y = Y; y <= LAST; y++) {
  const all = sum(await grouped(y, LEAGUES));
  if (!our) our = (await grouped(y, inList('SP.Team', Object.keys(TEAMS)))).reduce((m, r) => ((m[r.Link] = (m[r.Link] || 0) + +r.G), m), {});
  // 그해 2군에서 5경기 이상 뛴 선수. 해마다 유럽 전체 기록으로 바꿔 넣는다 (2022는 2군 팀 기록만: 시즌 중 다른 팀에서 온 선수도 2군 선수로 센다)
  const links = Object.keys(our).filter(l => our[l] >= 5), mine = [];
  for (let i = 0; i < links.length; i += 40) mine.push(...sum(await grouped(y, `${y === Y ? inList('SP.Team', Object.keys(TEAMS)) : NOTMAJOR} AND ${inList('SP.Link', links.slice(i, i + 40))}`)));
  const set = new Set(mine.map(p => p.link)); mine.forEach(p => { p.our = 1; });
  years[y] = [...all.filter(p => !set.has(p.link)), ...mine];
  log(`${y}: 유럽 지역 리그 ${all.length}명 · 우리 2군 선수 ${mine.length}/${links.length}명`);
}
const links = years[Y].filter(p => p.our).map(p => p.link), info = {};
for (let i = 0; i < links.length; i += 50)
  (await rowsOf({ tables: 'Players', fields: 'ID,OverviewPage,Name,NativeName,NationalityPrimary,Country,Birthdate', where: inList('OverviewPage', links.slice(i, i + 50)) }))
    .forEach(f => { info[f.OverviewPage] = { name: f.ID || f.OverviewPage, realName: f.Name || null, nativeName: f.NativeName || null, nation: f.NationalityPrimary || f.Country || null, birth: f.Birthdate || null }; });
await writeFile(path.join(OUT, 'past', `${Y}-emea.json`), JSON.stringify({ year: Y, scrapedAt: new Date().toISOString(), source: 'Leaguepedia ScoreboardPlayers+ScoreboardGames · Players', teams: TEAMS, info, years }));
log(`저장: 2군 ${links.length}명 · 정보 ${Object.keys(info).length}명`);
