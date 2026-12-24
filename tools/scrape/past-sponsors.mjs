// 레거시 모드: 그해 2월 팀 문서(위키 옛 판)의 스폰서 명단 → data/past/<연도>/sponsors.json (게임이 읽는 형식)
// 실행: YEAR=2022 node tools/scrape/past-sponsors.mjs   (tools/past-build.py 다음)
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, api, OUT, log } from './lp.mjs';
const Y = +(process.env.YEAR || 2022), DIR = path.join(OUT, 'past', String(Y)), day = `${Y}-02-15T00:00:00Z`;
const teams = JSON.parse(await readFile(path.join(DIR, 'teams.json'), 'utf8')).teams, out = {}, none = [];
await init();
// 위키 문법 → [{ name, url }]: [주소 이름] · [[문서|이름]] · 줄바꿈이나 쉼표로 나눈 이름
const parse = v => {
  const L = [];
  v.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '').split(/<br\s*\/?>|\n|\*|(?<=\])\s*,?\s*(?=\[)/i).forEach(s => {
    s = s.trim().replace(/^,|,$/g, '').trim(); if (!s) return;
    const m = s.match(/^\[(https?:\S+)\s+([^\]]+)\]/), w = s.match(/^\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/);
    if (m) L.push({ name: m[2].replace(/'''?/g, '').trim(), url: m[1] });
    else if (w) L.push({ name: w[1].trim() });
    else if (!/^[\[{|]/.test(s)) s.split(/,\s*/).forEach(x => { const n = x.replace(/[\[\]']{2,}/g, '').trim(); if (n) L.push({ name: n }); });
  });
  return L.filter((x, i) => L.findIndex(y => y.name.toLowerCase() === x.name.toLowerCase()) === i);
};
for (const t of teams) {
  let r, m;
  for (const title of [...new Set([t.sourcePage, t.name])]) {   // 지금 문서의 옛 판 → 없거나 비었으면 그때 이름의 문서
    const j = await api({ action: 'query', prop: 'revisions', titles: title, redirects: '1', rvlimit: '1', rvstart: day, rvdir: 'older', rvprop: 'timestamp|content', rvslots: 'main' });
    r = Object.values(j.query.pages)[0].revisions?.[0]; m = (r?.slots.main['*'] || '').match(/\|\s*(?:sponsors?|partners?)\s*=((?:(?!\n\s*(?:\||\}\}|<!--))[\s\S])*)/i);
    if (m && parse(m[1]).length) break;
  }
  const L = m ? parse(m[1]) : [];
  // 위키에 그해 판이 없거나 순서가 어긋난 팀 · 도박 업체는 뺀다
  if (t.name === 'Fredit BRION' && !L.length) L.push({ name: 'Fredit' });
  if (t.name === 'Liiv SANDBOX') L.sort((a, b) => (b.name === 'Liiv') - (a.name === 'Liiv'));
  const bet = L.findIndex(x => /BET$|VIE GG/.test(x.name)); if (bet >= 0) L.splice(bet, 1);
  if (!L.length) none.push(`${t.name}(${r ? r.timestamp.slice(0, 10) + (m ? ' 빈칸' : ' 칸 없음') : '판 없음'})`);
  out[t.id] = { team: t.name, league: t.league, sponsors: L };
  log(t.name, r?.timestamp?.slice(0, 10), L.map(x => x.name).join(', '));
}
console.log('명단 없음:', none.join(', '));
await writeFile(path.join(DIR, 'sponsors.json'), JSON.stringify({ meta: { source: 'Leaguepedia (lol.fandom.com) team infobox, CC BY-SA 3.0', asOf: day.slice(0, 10), note: `레거시 ${Y}: ${Y}년 2월 당시 문서의 명단 (tools/scrape/past-sponsors.mjs)` }, teams: out }));
