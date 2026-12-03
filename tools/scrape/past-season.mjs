// 과거 시즌 카드 데이터 (판타지 모드 · 과거 모드: 15 · 20 · 22 시즌) → data/past/{YEAR}.json
//   그해 LCK · LPL · LEC(2015는 EU LCS) · LCS(2015는 NA LCS) · 국제대회(MSI · 월즈) 경기 기록을 선수별로 묶는다
//   카드 이름: "15 Faker" · "20 Faker" · "22 Faker" (라이브 카드 = 지금 선수 · ICON = 연도와 상관없는 레전드, js/packs.js)
//   OVR: 포지션별 탑급은 직접 정한다 → data/past/{YEAR}-ovr.json (처음 실행 때 포지션별 상위 8명 후보와 참고값을 채운 틀을 만든다, 이미 있으면 덮어쓰지 않음)
//        나머지 선수는 그해 기록 점수로 추정 (포지션 1위 = 99, 직접 정한 값이 있으면 그 값 기준으로 맞춘다 — 나중에 빌드 단계에서)
// 실행: YEAR=2015 node tools/scrape/past-season.mjs    (여러 해: YEAR=2015,2020,2022)
//   Leaguepedia 봇 로그인(.env) 권장 — 익명은 레이트리밋이 빡빡하다. 요청은 .cache에 남아 다시 돌리면 빠르다
//   TEST=1 이면 리그 하나(LCK)만 받아 본다
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { init, cargo, inList, imageUrls, OUT, log } from './lp.mjs';

const YEARS = (process.env.YEAR || '2015').split(',').map(s => +s.trim()).filter(Boolean);
const TEST = process.env.TEST;
const DIR = path.join(OUT, 'past');

// 그해 리그 페이지 (Leaguepedia OverviewPage 앞부분). 2015 한국 리그는 'Champions', 유럽 · 북미는 EU/NA LCS
const LEAGUES = Y => Y <= 2015
  ? { LCK: [`Champions/${Y} Season/%`], LPL: [`LPL/${Y} Season/%`], LEC: [`EU LCS/${Y} Season/%`], LCS: [`NA LCS/${Y} Season/%`] }
  : Y <= 2018
    ? { LCK: [`LCK/${Y} Season/%`], LPL: [`LPL/${Y} Season/%`], LEC: [`EU LCS/${Y} Season/%`], LCS: [`NA LCS/${Y} Season/%`] }
    : { LCK: [`LCK/${Y} Season/%`], LPL: [`LPL/${Y} Season/%`], LEC: [`LEC/${Y} Season/%`], LCS: [`LCS/${Y} Season/%`] };
const INTL = ['%World Championship%', '%Mid-Season Invitational%'];
const ROLE = { Top: 'TOP', Jungle: 'JGL', Mid: 'MID', Bot: 'BOT', ADC: 'BOT', Support: 'SUP' };
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const exists = async f => { try { await access(f); return true; } catch { return false; } };

const champs = JSON.parse(await readFile(path.join(OUT, 'champions.json'), 'utf8')).champions;
const champId = Object.fromEntries(champs.flatMap(c => [[norm(c.nameEn), c.id], [norm(c.id), c.id]]));

await init();
await mkdir(DIR, { recursive: true });

for (const Y of YEARS) {
  log(`=== ${Y}`);
  const L = LEAGUES(Y), rows = [];
  const pages = Object.entries(L).filter(([lg]) => !TEST || lg === 'LCK').flatMap(([lg, pats]) => pats.map(p => [lg, p])).concat(TEST ? [] : INTL.map(p => ['INTL', p]));
  for (const [lg, pat] of pages) {
    const where = `SG.OverviewPage LIKE "${pat}" AND SG.DateTime_UTC >= "${Y}-01-01" AND SG.DateTime_UTC < "${Y + 1}-01-01"`;
    const r = await cargo({
      tables: 'ScoreboardPlayers=SP,ScoreboardGames=SG', joinOn: 'SP.GameId=SG.GameId', where,
      fields: 'SP.Link=Link,SP.Team=Team,SP.Role=Role,SP.Champion=Champ,SP.Kills=K,SP.Deaths=D,SP.Assists=A,SP.CS=CS,SP.Gold=Gold,SP.DamageToChampions=Dmg,SP.PlayerWin=Win,SP.Side=Side,SG.Gamelength_Number=Min,SG.Team1Kills=K1,SG.Team2Kills=K2,SG.OverviewPage=Page',
    });
    r.forEach(x => rows.push({ ...x, lg }));
    log(`${lg} ${pat}: ${r.length}행`);
  }
  // ---------- 선수별 ----------
  const P = {};
  for (const x of rows) {
    const role = ROLE[x.Role]; if (!x.Link || !role) continue;
    const p = (P[x.Link] ||= { link: x.Link, roles: {}, teams: {}, lgs: {}, g: 0, w: 0, k: 0, d: 0, a: 0, cs: 0, gold: 0, dmg: 0, dmgG: 0, min: 0, tk: 0, intl: { g: 0, w: 0, events: {} }, champs: {} });
    const win = x.Win === 'Yes' || x.Win === '1', min = +x.Min || 0, tk = +(x.Side === '1' ? x.K1 : x.K2) || 0;
    p.roles[role] = (p.roles[role] || 0) + 1;
    if (x.lg === 'INTL') { p.intl.g++; if (win) p.intl.w++; const ev = x.Page.split('/')[0]; p.intl.events[ev] = (p.intl.events[ev] || 0) + 1; }
    else { p.teams[x.Team] = (p.teams[x.Team] || 0) + 1; p.lgs[x.lg] = (p.lgs[x.lg] || 0) + 1; }
    p.g++; if (win) p.w++; p.k += +x.K || 0; p.d += +x.D || 0; p.a += +x.A || 0; p.cs += +x.CS || 0; p.gold += +x.Gold || 0; p.min += min; p.tk += tk;
    if (x.Dmg !== '' && x.Dmg != null) { p.dmg += +x.Dmg || 0; p.dmgG += min; }   // 2015 일부 경기는 피해량 기록이 없다
    const c = champId[norm(x.Champ)] || x.Champ, e = (p.champs[c] ||= { c, g: 0, w: 0, k: 0, d: 0, a: 0 });
    e.g++; if (win) e.w++; e.k += +x.K || 0; e.d += +x.D || 0; e.a += +x.A || 0;
  }
  const top = o => Object.entries(o).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  let list = Object.values(P).filter(p => p.g >= 5).map(p => ({
    link: p.link, role: top(p.roles), team: top(p.teams), league: top(p.lgs) || 'INTL', g: p.g, w: p.w,
    kda: Math.round((p.k + p.a) / Math.max(1, p.d) * 100) / 100, k: p.k, d: p.d, a: p.a,
    cspm: p.min ? Math.round(p.cs / p.min * 100) / 100 : null, gpm: p.min ? Math.round(p.gold / p.min) : null, dpm: p.dmgG ? Math.round(p.dmg / p.dmgG) : null, kp: p.tk ? Math.round((p.k + p.a) / p.tk * 1000) / 1000 : null,
    intl: p.intl, champs: Object.values(p.champs).sort((a, b) => b.g - a.g),
  }));
  // ---------- 선수 정보 · 사진 (그해 사진 우선) · 팀 ----------
  const links = list.map(p => p.link), info = {}, photo = {};
  for (let i = 0; i < links.length; i += 50) {
    const part = links.slice(i, i + 50);
    (await cargo({ tables: 'Players', fields: 'ID,OverviewPage,Name,NativeName,NationalityPrimary,Country,Birthdate,Image', where: inList('OverviewPage', part) })).forEach(r => { info[r.OverviewPage] = r; });
    (await cargo({ tables: 'PlayerImages', fields: 'FileName,Link,Tournament,SortDate', where: `${inList('Link', part)} AND (PlayerImages.Tournament LIKE "%${Y}%" OR PlayerImages.SortDate LIKE "${Y}%")` }))
      .forEach(r => { if (!photo[r.Link] || (r.SortDate || '') > (photo[r.Link].SortDate || '')) photo[r.Link] = r; });
  }
  const teamNames = [...new Set(list.map(p => p.team).filter(Boolean))], teamInfo = {};
  for (let i = 0; i < teamNames.length; i += 50) (await cargo({ tables: 'Teams', fields: 'Name,OverviewPage,Short,Image', where: inList('OverviewPage', teamNames.slice(i, i + 50)) })).forEach(r => { teamInfo[r.OverviewPage] = r; });
  const urls = await imageUrls([...list.map(p => (photo[p.link] || {}).FileName || (info[p.link] || {}).Image), ...Object.values(teamInfo).map(t => t.Image)]);
  const yy = String(Y).slice(2);
  list = list.map(p => {
    const f = info[p.link] || {}, t = teamInfo[p.team] || {}, img = (photo[p.link] || {}).FileName || f.Image;
    return { id: `${yy}-${slug(f.ID || p.link)}`, name: f.ID || p.link, card: `${yy} ${f.ID || p.link}`, nation: f.NationalityPrimary || f.Country || null, birth: f.Birthdate || null, photo: img ? urls[img] || null : null, photoYear: !!photo[p.link],
      teamShort: t.Short || p.team, teamLogo: t.Image ? urls[t.Image] || null : null, ...p };
  });
  // ---------- 참고 점수 (포지션 안 순위용) ----------
  //   승률 · KDA · 킬 관여 · 분당 골드 · 분당 피해량을 포지션 안에서 표준화해 합치고, 국제대회 판수 · 승률과 경기 수로 가중
  const byRole = {};
  list.forEach(p => (byRole[p.role] ||= []).push(p));
  Object.values(byRole).forEach(R => {
    const z = k => { const v = R.map(p => p[k]).filter(x => x != null), m = v.reduce((a, b) => a + b, 0) / (v.length || 1), sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length || 1)) || 1; return p => p[k] == null ? 0 : (p[k] - m) / sd; };
    R.forEach(p => { p.wr = p.g ? p.w / p.g : 0; });
    const zw = z('wr'), zk = z('kda'), zp = z('kp'), zg = z('gpm'), zd = z('dpm');
    R.forEach(p => {
      const base = zw(p) * 1.4 + zk(p) * 1 + zp(p) * .6 + zg(p) * .8 + zd(p) * .6, intl = p.intl.g ? Math.min(1.5, p.intl.g / 15) * (p.intl.w / p.intl.g - .4) * 3 : 0;
      p.score = Math.round((base + intl) * Math.min(1, Math.sqrt(p.g / 30)) * 100) / 100;
    });
    R.sort((a, b) => b.score - a.score);
    const hi = R[0].score, lo = R[R.length - 1].score;
    R.forEach(p => { p.suggest = Math.round(70 + (p.score - lo) / Math.max(.01, hi - lo) * 29); });   // 포지션 1위 = 99 · 꼴찌 = 70 (참고값)
  });
  list.sort((a, b) => (a.role || '').localeCompare(b.role || '') || b.score - a.score);
  const out = { year: Y, scrapedAt: new Date().toISOString().slice(0, 10), leagues: L, intl: INTL, games: rows.length / 10, players: list };
  await writeFile(path.join(DIR, `${Y}.json`), JSON.stringify(out));
  log(`${Y}: 선수 ${list.length}명 → data/past/${Y}.json`);
  // OVR 직접 입력 틀 (없을 때만): 포지션별 상위 8명, 참고값 suggest · 직접 정할 ovr(null)
  const ovrF = path.join(DIR, `${Y}-ovr.json`);
  if (!(await exists(ovrF))) {
    const tpl = { year: Y, note: '포지션별 탑급 OVR을 직접 정하는 파일. ovr이 null이면 suggest(기록 참고값)를 쓴다. 포지션 1위 = 99 기준, 압도적 시즌은 99를 넘겨도 된다', players: {} };
    Object.entries(byRole).forEach(([r, R]) => R.slice(0, 8).forEach(p => { tpl.players[p.id] = { card: p.card, role: r, team: p.teamShort, league: p.league, g: p.g, wr: Math.round(p.wr * 100), kda: p.kda, intlG: p.intl.g, suggest: p.suggest, ovr: null }; }));
    await writeFile(ovrF, JSON.stringify(tpl, null, 1));
    log(`OVR 입력 틀 → data/past/${Y}-ovr.json`);
  }
}
