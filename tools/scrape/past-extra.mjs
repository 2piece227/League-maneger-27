// 과거 시즌 OVR 보조 자료 → data/past/{YEAR}-extra.json
//   splits : 선수별 · 대회 페이지별 기록 (꾸준함: 스프링 · 서머를 따로 본다)
//   awards : 그해 리그 시상 (올프로 1st · 2nd · 3rd, 정규 시즌 MVP) — 대회 페이지 위키 문법의 {{SeasonAward}}에서 읽는다
//   titles : 우승 기록 (그해 끝까지). y < YEAR 는 이전 경력, y = YEAR 는 그해 우승
// 실행: YEAR=2022 node tools/scrape/past-extra.mjs   (data/past/{YEAR}.json 이 먼저 있어야 한다)
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, api, inList, OUT, log } from './lp.mjs';

const Y = +(process.env.YEAR || 2022);
const base = JSON.parse(await readFile(path.join(OUT, 'past', `${Y}.json`), 'utf8'));
const byLink = Object.fromEntries(base.players.map(p => [p.link.toLowerCase(), p.id]));
const pidOf = l => byLink[String(l || '').toLowerCase()];
const LG = Y <= 2015 ? { LCK: 'Champions', LPL: 'LPL', LEC: 'EU LCS', LCS: 'NA LCS' }
  : Y <= 2018 ? { LCK: 'LCK', LPL: 'LPL', LEC: 'EU LCS', LCS: 'NA LCS' } : { LCK: 'LCK', LPL: 'LPL', LEC: 'LEC', LCS: 'LCS' };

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

// ---------- 스플릿별 기록 (선수 × 대회 페이지로 묶어서 받는다) ----------
const splits = {};
const SUM = 'SP.Link=Link,SG.OverviewPage=Page,COUNT(*)=G,SUM(SP.Kills)=K,SUM(SP.Deaths)=D,SUM(SP.Assists)=A,SUM(SP.Gold)=Gold,SUM(SG.Gamelength_Number)=Min,SUM(SP.DamageToChampions)=Dmg';
const pats = [...Object.values(LG).map(l => `${l}/${Y} Season/%`), `${Y} Mid-Season Invitational%`, `${Y} Season World Championship%`];
for (const pat of pats) {
  const where = `SG.OverviewPage LIKE "${pat}"`;
  const q = w => rowsOf({ tables: 'ScoreboardPlayers=SP,ScoreboardGames=SG', join_on: 'SP.GameId=SG.GameId', fields: SUM, where: w, group_by: 'SP.Link,SG.OverviewPage' });
  const all = await q(where), win = await q(where + ' AND SP.PlayerWin="Yes"');
  const W = Object.fromEntries(win.map(r => [r.Link + '|' + r.Page, +r.G]));
  all.forEach(r => {
    const id = pidOf(r.Link); if (!id) return;
    (splits[id] ||= {})[r.Page] = { g: +r.G, w: W[r.Link + '|' + r.Page] || 0, k: +r.K, d: +r.D, a: +r.A, gold: +r.Gold, min: +r.Min, dmg: +r.Dmg };
  });
  log(`  ${pat}: ${all.length}줄`);
}

// ---------- 리그 시상 (올프로 · MVP) ----------
const awards = {};
const award = (id, x) => { if (id) (awards[id] ||= []).push(x); };
for (const [lg, l] of Object.entries(LG)) for (const sp of ['Spring Season', 'Summer Season']) {
  const page = `${l}/${Y} Season/${sp}`;
  const wiki = async pg => (await api({ action: 'parse', page: pg, prop: 'wikitext', redirects: '1' })).parse?.wikitext?.['*'] || '';
  let t = await wiki(page);
  if (!/\{\{SeasonAward\|/.test(t) && t.includes('/Individual Awards')) t = await wiki(page + '/Individual Awards');   // LPL: 시상이 하위 페이지에 있다
  const split = sp.split(' ')[0];
  for (const m of t.matchAll(/\{\{SeasonAward\|([^}]*)\}\}/g)) {
    const f = Object.fromEntries(m[1].split('|').map(s => s.split(/=(.*)/s)).map(([k, v]) => [k.trim(), v === undefined ? true : v.trim()]));
    const kind = f.mvp ? 'mvp' : f.proteam ? 'allpro1' : /2nd/i.test(f.award || '') ? 'allpro2' : /3rd/i.test(f.award || '') ? 'allpro3' : /1st/i.test(f.award || '') ? 'allpro1' : null;
    if (!kind) continue;
    const names = String(f.players || f.player || '').split(',').map(s => s.trim()).filter(Boolean);
    names.forEach(n => award(pidOf(n), { lg, split, kind }));
  }
  log(`  시상 ${page}: ${(t.match(/SeasonAward\|/g) || []).length}건`);
}

// ---------- 우승 (그해까지) ----------
const res = await rowsOf({ tables: 'TournamentResults=TR,Tournaments=T', join_on: 'TR.OverviewPage=T.OverviewPage', fields: 'TR.Event=Event,TR.Team=Team,TR.OverviewPage=Page,TR.Date=Date', where: `TR.Place='1' AND TR.Date < '${Y + 1}-01-01' AND ((T.TournamentLevel='Primary' AND T.IsQualifier='0' AND T.Region IN ('Korea','China','EMEA','Europe','North America','International')) OR TR.Event LIKE 'Worlds %' OR TR.Event LIKE 'Champions %' OR TR.Event LIKE 'MSI %')`, order_by: 'TR.Date DESC' });
const KEEP = /^Worlds \d{4}$|Playoffs|Finals|Grand Final|World Championship|Mid-Season Invitational|^MSI \d{4}$|Champions (Spring|Summer|Winter)/;
const DROP = /Showmatch|Play-In|Road to|Regional|Qualifier|Rounds|All-Star|Rift Rivals|IEM|Intel Extreme|Cup/;
const kindOf = e => /World Championship|^Worlds \d/.test(e) ? 'worlds' : /Mid-Season|^MSI/.test(e) ? 'msi' : 'league';
const wins = res.filter(r => KEEP.test(r.Event) && !DROP.test(r.Event));
const pages = [...new Set(wins.map(w => w.Page))], roster = [];
for (let i = 0; i < pages.length; i += 30) roster.push(...await rowsOf({ tables: 'TournamentPlayers', fields: 'Player,Team,OverviewPage', where: inList('OverviewPage', pages.slice(i, i + 30)) }));
const under = (r, pg) => r.OverviewPage === pg || r.OverviewPage.startsWith(pg + '/');
const miss = pages.filter(pg => !roster.some(r => under(r, pg)));
for (let i = 0; i < miss.length; i += 10) roster.push(...await rowsOf({ tables: 'TournamentPlayers', fields: 'Player,Team,OverviewPage', where: miss.slice(i, i + 10).map(pg => `OverviewPage LIKE "${pg.replace(/"/g, '\\"')}/%"`).join(' OR ') }));
const titles = {};
for (const w of wins) roster.filter(r => under(r, w.Page) && r.Team === w.Team).forEach(r => {
  const id = pidOf(r.Player); if (!id) return;
  const L = (titles[id] ||= []);
  if (!L.some(x => x.label === w.Event)) L.push({ y: +String(w.Date).slice(0, 4), k: kindOf(w.Event), label: w.Event, team: w.Team });
});
log(`  우승 대회 ${wins.length}개, 우승 기록 있는 선수 ${Object.keys(titles).length}명`);

await writeFile(path.join(OUT, 'past', `${Y}-extra.json`), JSON.stringify({ year: Y, scrapedAt: new Date().toISOString(), source: 'Leaguepedia ScoreboardPlayers · 대회 페이지 SeasonAward · TournamentResults', splits, awards, titles }));
log('완료');
