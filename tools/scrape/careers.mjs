// 선수 경력 → data/careers.json  (선수 프로필 '팀 경력' · '우승 경력' 탭: js/ppcareer.js)
//   teams:  선수별 소속 이력 (Leaguepedia Tenures, 같은 구단 이름 변경은 합침)
//   titles: 선수별 우승 (TournamentResults 1위 × TournamentPlayers 로스터, 리그 플레이오프/결승 · 국제대회 · 컵대회)
// 실행: node tools/scrape/careers.mjs   (프록시 환경이면 NODE_USE_ENV_PROXY=1)
//   PAST=2022: 레거시 모드 자료 (data/past/2022/ 의 선수 → 같은 폴더 careers.json). 시작 연도 전 기록만, 나중에 데뷔하는 선수는 데뷔 날 전까지
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, api, inList, OUT, log } from './lp.mjs';

const PAST = process.env.PAST || '', DIR = PAST ? path.join(OUT, 'past', PAST) : OUT;
const first = JSON.parse(await readFile(path.join(DIR, 'players.json'), 'utf8')).players;
const cl = JSON.parse(await readFile(path.join(DIR, 'cl.json'), 'utf8')).players;   // 2군 선수도 (베타 제보: 2군 선수 경력이 비어 있었다)
const debuts = PAST ? JSON.parse(await readFile(path.join(OUT, 'past', `${PAST}-debuts.json`), 'utf8')).players.filter(p => p.link).map(p => ({ id: p.id, role: p.role, sourcePage: p.link, cut: p.join })) : [];
const cutOf = p => PAST ? p.cut || `${PAST}-01-01` : '9999';   // 이 날 전 기록만
const players = [...first, ...cl.filter(c => !first.some(f => f.id === c.id)), ...debuts].filter(p => p.role !== 'COACH' && p.sourcePage);
const teamList = JSON.parse(await readFile(path.join(DIR, 'teams.json'), 'utf8')).teams;
const FAMILY = [
  ['T1', 'SK Telecom T1', 'SK Telecom T1 K'], ['Dplus Kia', 'DWG KIA', 'DAMWON Gaming'], ['Kiwoom DRX', 'DRX'], ['Gen.G', 'KSV', 'KSV eSports', 'Samsung Galaxy', 'Samsung Galaxy White', 'Samsung Galaxy Blue'],
  ['DN SOOPers', 'DN Freecs', 'Kwangdong Freecs', 'Afreeca Freecs'], ['BNK FEARX', 'FearX', 'Liiv SANDBOX', 'SANDBOX Gaming'],
  ['HANJIN BRION', 'OKSavingsBank BRION', 'BRION', 'Fredit BRION', 'hyFresh BLADE'], ['Nongshim RedForce', 'Team Dynamics'],
  ['Ninjas in Pyjamas.CN', 'Ninjas in Pyjamas', 'Victory Five'], ['ThunderTalk Gaming', 'Dominus Esports'], ["Anyone's Legend", 'Rare Atom'],
  ['Movistar KOI', 'MAD Lions KOI', 'MAD Lions'], ['GIANTX', 'Excel Esports'], ['Shifters', 'Rogue'], ['Karmine Corp', 'Team BDS'],
  ['Hanwha Life Esports', 'ROX Tigers'],
];
const fam = n => { const f = FAMILY.find(x => x.includes(n)); return f ? f[0] : n; };
const teamId = n => { const f = fam(n), t = teamList.find(t => t.sourcePage === n || fam(t.sourcePage || '') === f); return t ? t.id : null; };
const bySrc = Object.fromEntries(players.map(p => [p.sourcePage.toLowerCase(), p.id]));

await init();

// ---------- 소속 이력 ----------
const ten = [];
for (let i = 0; i < players.length; i += 40) {
  const j = await api({ action: 'cargoquery', tables: 'Tenures', fields: 'Player,Team,DateJoin,DateLeave', where: inList('Player', players.slice(i, i + 40).map(p => p.sourcePage)), limit: '500' });
  if (j.error) throw new Error(j.error.info);
  ten.push(...(j.cargoquery || []).map(r => r.title));
  log(`  소속 이력 ${Math.min(i + 40, players.length)}/${players.length}`);
}
const days = (a, b) => (new Date(b) - new Date(a)) / 864e5;
const teams = {};
for (const p of players) {
  const L = ten.filter(r => r.Player.toLowerCase() === p.sourcePage.toLowerCase() && r.DateJoin && r.DateJoin < cutOf(p)).map(r => r.DateLeave && r.DateLeave >= cutOf(p) ? { ...r, DateLeave: null } : r).sort((a, b) => a.DateJoin.localeCompare(b.DateJoin));
  const out = [];
  for (const r of L) {
    const f = fam(r.Team), last = out.at(-1);
    if (last && last.f === f && (!last.to || days(last.to, r.DateJoin) <= 60)) { last.to = r.DateLeave || null; continue; }   // 같은 구단 연속 기간은 합친다
    out.push({ f, team: teamId(r.Team), name: f, from: r.DateJoin, to: r.DateLeave || null });
  }
  if (out.length) teams[p.id] = out.reverse().map(({ f, ...x }) => x);
}

// ---------- 우승 ----------
const res = [];
for (let off = 0; ; off += 500) {
  const j = await api({ action: 'cargoquery', tables: 'TournamentResults=TR,Tournaments=T', join_on: 'TR.OverviewPage=T.OverviewPage', fields: 'TR.Event=Event,TR.Team=Team,TR.OverviewPage=Page,TR.Date=Date,T.Region=Region', where: "TR.Place='1' AND ((T.TournamentLevel='Primary' AND T.IsQualifier='0' AND T.Region IN ('Korea','China','EMEA','Europe','North America','International','Americas')) OR TR.Event LIKE 'Worlds %' OR TR.Event LIKE 'Champions %' OR TR.Event LIKE 'MSI %')", limit: '500', offset: String(off), order_by: 'TR.Date DESC' });
  if (j.error) throw new Error(j.error.info);
  const rows = (j.cargoquery || []).map(r => r.title); res.push(...rows);
  if (rows.length < 500) break;
}
const KEEP = /^Worlds \d{4}$|Playoffs|Finals|Grand Final|World Championship|Mid-Season Invitational|^MSI \d{4}$|First Stand|Esports World Cup|Cup|Champions (Spring|Summer|Winter)|Asian Games/;
const DROP = /Showmatch|Play-In|Road to|Regional|Qualifier|Rounds|All-Star|Rift Rivals/;
const kind = e => /World Championship|^Worlds \d/.test(e) ? 'worlds' : /Mid-Season|^MSI|First Stand|Esports World Cup|Asian Games/.test(e) ? 'intl' : 'league';
const wins = res.filter(r => KEEP.test(r.Event) && !DROP.test(r.Event) && !/IEM|Intel Extreme/.test(r.Event));
log(`  우승 대회 ${wins.length}개`);
const roster = [];
const pages = [...new Set(wins.map(w => w.Page))];
for (let i = 0; i < pages.length; i += 30) {
  for (let off = 0; ; off += 500) {
    const j = await api({ action: 'cargoquery', tables: 'TournamentPlayers', fields: 'Player,Team,OverviewPage', where: inList('OverviewPage', pages.slice(i, i + 30)), limit: '500', offset: String(off) });
    if (j.error) throw new Error(j.error.info);
    const rows = (j.cargoquery || []).map(r => r.title); roster.push(...rows);
    if (rows.length < 500) break;
  }
  log(`  로스터 ${Math.min(i + 30, pages.length)}/${pages.length}`);
}
// 월즈처럼 로스터가 하위 페이지(…/Main Event)에 있는 대회
const under = (r, pg) => r.OverviewPage === pg || r.OverviewPage.startsWith(pg + '/');
const miss = pages.filter(pg => !roster.some(r => under(r, pg)));
for (let i = 0; i < miss.length; i += 10) {
  for (let off = 0; ; off += 500) {
    const j = await api({ action: 'cargoquery', tables: 'TournamentPlayers', fields: 'Player,Team,OverviewPage', where: miss.slice(i, i + 10).map(pg => `OverviewPage LIKE "${pg.replace(/"/g, '\\"')}/%"`).join(' OR '), limit: '500', offset: String(off) });
    if (j.error) throw new Error(j.error.info);
    const rows = (j.cargoquery || []).map(r => r.title); roster.push(...rows);
    if (rows.length < 500) break;
  }
  log(`  하위 페이지 로스터 ${Math.min(i + 10, miss.length)}/${miss.length}`);
}
const titles = {};
for (const w of wins) {
  roster.filter(r => under(r, w.Page) && fam(r.Team) === fam(w.Team)).forEach(r => {
    const pid = bySrc[(r.Player || '').toLowerCase()]; if (!pid) return;
    if (!(String(w.Date).slice(0, 10) < cutOf(players.find(p => p.id === pid)))) return;
    const L = (titles[pid] ||= []);
    if (!L.some(x => x.label === w.Event)) L.push({ y: +String(w.Date).slice(0, 4), k: kind(w.Event), label: w.Event, team: teamId(w.Team), teamName: fam(w.Team), real: true });
  });
}
// 초기 기록 (Leaguepedia 분류가 달라 위 조회에 안 잡힘): 2013 월즈 · OGN 챔피언스 서머 2013 · 윈터 2013-14 — SK Telecom T1 (K)
const EARLY = [[2013, 'worlds', 'Worlds 2013'], [2013, 'league', 'OGN Champions Summer 2013'], [2014, 'league', 'OGN Champions Winter 2013-14']];
['faker', 'impact'].map(id => PAST ? `${PAST.slice(2)}-${id}` : id).forEach(pid => { if (!players.some(p => p.id === pid)) return; const L = (titles[pid] ||= []); EARLY.forEach(([y, k, label]) => { if (!L.some(x => x.label === label)) L.push({ y, k, label, team: 't1', teamName: 'SK Telecom T1', real: true }); }); });
Object.values(titles).forEach(L => L.sort((a, b) => b.y - a.y));
await writeFile(path.join(DIR, 'careers.json'), JSON.stringify({ meta: { source: 'Leaguepedia Tenures · TournamentResults · TournamentPlayers', scrapedAt: new Date().toISOString(), players: Object.keys(teams).length, withTitles: Object.keys(titles).length }, teams, titles }));
log(`경력 ${Object.keys(teams).length}명 · 우승 기록 ${Object.keys(titles).length}명`);
