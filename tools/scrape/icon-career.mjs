// ICON 커리어 통산 → data/icon-career.json  (ICON OVR 참고값: 직접 정한 OVR과 비교용)
//   data/icons.json의 선수들을 Leaguepedia에서 찾아, 주요 대회(1부 리그 · MSI · 월즈) 전 경기 기록과 우승 기록을 모은다
//   점수는 "꾸준함" 중심: 좋은 시즌 수 > 전성기 > 국제대회 > 우승 (월즈 우승만으로 크게 올리지 않는다)
// 실행: NODE_USE_ENV_PROXY=1 node tools/scrape/icon-career.mjs
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, cargo, inList, OUT, log } from './lp.mjs';

const icons = JSON.parse(await readFile(path.join(OUT, 'icons.json'), 'utf8')).icons;
const ROLE = { Top: 'TOP', Jungle: 'JGL', Mid: 'MID', Bot: 'BOT', ADC: 'BOT', 'Bot Laner': 'BOT', Support: 'SUP' };
const MAJOR = /^(LCK|LPL|LEC|LCS|EU LCS|NA LCS|Champions|OGN Champions|Worlds|MSI|World Championship|Mid-Season Invitational)/i;

await init();

// ---------- 이름 → Leaguepedia 페이지 (동명이인은 포지션 · 국적으로 고른다) ----------
const names = icons.map(x => x.name);
const red = await cargo({ tables: 'PlayerRedirects', fields: 'AllName,OverviewPage', where: inList('AllName', names) });
const pages = [...new Set(red.map(r => r.OverviewPage))];
const info = {};
for (let i = 0; i < pages.length; i += 50) (await cargo({ tables: 'Players', fields: 'OverviewPage,ID,Role,Country,NationalityPrimary', where: inList('OverviewPage', pages.slice(i, i + 50)) })).forEach(r => { info[r.OverviewPage] = r; });
const NAT = { 'South Korea': ['South Korea', 'Korea'], China: ['China'], Taiwan: ['Taiwan'] };
const pick = {};
for (const x of icons) {
  const cand = red.filter(r => r.AllName.toLowerCase() === x.name.toLowerCase()).map(r => info[r.OverviewPage]).filter(Boolean);
  const sc = p => (ROLE[p.Role] === x.role ? 2 : 0) + ((NAT[x.nation] || [x.nation]).includes(p.NationalityPrimary || p.Country) ? 1 : 0);
  cand.sort((a, b) => sc(b) - sc(a));
  pick[x.id] = cand[0] ? cand[0].OverviewPage : x.name;
}
log('이름 확인:', icons.filter(x => pick[x.id] !== x.name).map(x => `${x.name}→${pick[x.id]}`).join(', ') || '전부 그대로');

// ---------- 경기 기록 (주요 대회만) ----------
const links = Object.values(pick), rows = [];
for (let i = 0; i < links.length; i += 6) {
  const r = await cargo({ tables: 'ScoreboardPlayers=SP,ScoreboardGames=SG', joinOn: 'SP.GameId=SG.GameId', where: inList('SP.Link', links.slice(i, i + 6)),
    fields: 'SP.Link=Link,SP.Kills=K,SP.Deaths=D,SP.Assists=A,SP.PlayerWin=Win,SG.OverviewPage=Page,SG.DateTime_UTC=Date' });
  rows.push(...r.filter(x => MAJOR.test(x.Page)));
  log(`경기 ${i + 6}/${links.length}명 · 누적 ${rows.length}행`);
}

// ---------- 우승 (1부 리그 · MSI · 월즈) ----------
const titles = [];
for (let i = 0; i < links.length; i += 10) {
  const r = await cargo({ tables: 'TournamentPlayers=TP,TournamentResults=TR', joinOn: 'TP.OverviewPage=TR.OverviewPage', where: `${inList('TP.Player', links.slice(i, i + 10))} AND TR.Place="1" AND TR.Team=TP.Team`,
    fields: 'TP.Player=Link,TP.OverviewPage=Page,TR.Date=Date' });
  titles.push(...r.filter(x => MAJOR.test(x.Page) && !/Qualifier|Promotion|Cup|Academy|Challengers|Season Opening/i.test(x.Page)));
}

// ---------- 선수별 집계 · 점수 ----------
const out = icons.map(x => {
  const L = pick[x.id], G = rows.filter(r => r.Link === L), years = {};
  let k = 0, d = 0, a = 0, ig = 0, iw = 0;
  G.forEach(r => { const y = (r.Date || '').slice(0, 4), win = r.Win === 'Yes' || r.Win === '1', intl = /World|MSI|Mid-Season/i.test(r.Page);
    const e = (years[y] ||= { g: 0, w: 0 }); e.g++; if (win) e.w++; k += +r.K || 0; d += +r.D || 0; a += +r.A || 0; if (intl) { ig++; if (win) iw++; } });
  // 시즌 가치: 경기 수가 충분하고(30판 기준) 승률이 높을수록. 승률 45% = 0 · 70% = 1
  const sv = Object.entries(years).map(([y, e]) => ({ y, g: e.g, wr: e.w / e.g, v: Math.min(1, e.g / 30) * Math.max(0, Math.min(1.4, (e.w / e.g - .45) / .25)) })).sort((p, q) => q.v - p.v);
  const T = titles.filter(t => t.Link === L), tw = T.filter(t => /World/i.test(t.Page)).length, tm = T.filter(t => /Mid-Season|MSI/i.test(t.Page)).length, td = T.length - tw - tm;
  const g = G.length, w = G.filter(r => r.Win === 'Yes' || r.Win === '1').length;
  return { id: x.id, name: x.name, page: L, league: x.league, role: x.role, g, wr: g ? +(w / g).toFixed(3) : 0, kda: +((k + a) / Math.max(1, d)).toFixed(2),
    seasons: sv.length, goodSeasons: sv.filter(s => s.v >= .6).length, consist: +sv.reduce((s, e) => s + e.v, 0).toFixed(2), peak: +(sv.slice(0, 3).reduce((s, e) => s + e.v, 0) / 3).toFixed(2),
    intlG: ig, intlWr: ig ? +(iw / ig).toFixed(3) : 0, titles: { domestic: td, msi: tm, worlds: tw }, years: Object.fromEntries(sv.sort((p, q) => p.y.localeCompare(q.y)).map(s => [s.y, [s.g, +s.wr.toFixed(2)]])) };
});
const z = f => { const v = out.map(f), m = v.reduce((s, x) => s + x, 0) / v.length, sd = Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length) || 1; return p => (f(p) - m) / sd; };
const zc = z(p => p.consist), zp = z(p => p.peak), zi = z(p => Math.min(150, p.intlG) * (p.intlWr - .4)), zt = z(p => p.titles.domestic + p.titles.msi * 1.5 + p.titles.worlds * 2.5), zg = z(p => Math.sqrt(p.g));
out.forEach(p => { p.score = +(zc(p) * .35 + zp(p) * .2 + zi(p) * .2 + zt(p) * .15 + zg(p) * .1).toFixed(3); });
const hi = Math.max(...out.map(p => p.score)), lo = Math.min(...out.map(p => p.score));
out.forEach(p => { p.auto = Math.round(90 + (p.score - lo) / (hi - lo) * 20); });   // 1위 110 · 꼴찌 90
out.sort((a, b) => b.score - a.score);
await writeFile(path.join(OUT, 'icon-career.json'), JSON.stringify({ scrapedAt: new Date().toISOString().slice(0, 10), note: 'ICON 커리어 통산 참고값 (auto = 90~110). 직접 정한 OVR이 우선', players: out }, null, 1));
log(`ICON ${out.length}명 → data/icon-career.json`);
