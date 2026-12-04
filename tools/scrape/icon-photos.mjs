// ICON 사진: Leaguepedia 선수 사진 (전성기 시즌) → assets/icons/<id>.jpg (이미 사진이 있는 ICON은 건너뛴다)
// 실행: NODE_USE_ENV_PROXY=1 node tools/scrape/icon-photos.mjs
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { init, cargo, inList, imageUrls, OUT, log } from './lp.mjs';

const icons = JSON.parse(await readFile(path.join(OUT, 'icons.json'), 'utf8')).icons;
const careerAll = Object.fromEntries(JSON.parse(await readFile(path.join(OUT, 'icon-career.json'), 'utf8')).players.map(p => [p.id, p])), career = Object.fromEntries(Object.entries(careerAll).map(([k, p]) => [k, p.page]));
await init();
const todo = icons.filter(x => !x.photo), pages = todo.map(x => career[x.id] || x.name);
// PlayerImages: 선수별 시즌 사진 여러 장 → 전성기(경기 수 × 승률이 가장 높은 해)에 가장 가까운 사진
const best = {};
for (const x of todo) { const y = Object.entries((careerAll[x.id] || {}).years || {}).sort((a, b) => b[1][0] * b[1][1] - a[1][0] * a[1][1])[0]; best[x.id] = y ? +y[0] : 2018; }
const rows = [];
for (let i = 0; i < pages.length; i += 10) rows.push(...await cargo({ tables: 'PlayerImages', fields: 'FileName,Link,SortDate,Tournament', where: inList('Link', pages.slice(i, i + 10)) }));
const yr = r => +(((r.SortDate || '') + ' ' + r.Tournament + ' ' + r.FileName).match(/20[12]\d/) || [0])[0];
const pickF = {};
for (const x of todo) {
  const L = rows.filter(r => r.Link.toLowerCase() === (career[x.id] || x.name).toLowerCase() && !/All-?Star|AS\b|Worlds Draw/i.test(r.FileName + r.Tournament));
  L.sort((a, b) => Math.abs(yr(a) - best[x.id]) - Math.abs(yr(b) - best[x.id]) || yr(b) - yr(a)); if (L[0]) pickF[x.id] = L[0].FileName;
}
const urls = await imageUrls(Object.values(pickF));
const got = {};
for (const x of todo) {
  const f = pickF[x.id], u = f && urls[f];
  if (!u) { log('사진 없음:', x.name); continue; }
  const res = await fetch(u); if (!res.ok) { log('받기 실패:', x.name, res.status); continue; }
  const ext = (u.split('?')[0].match(/\.(png|jpe?g|webp)$/i) || [, 'png'])[1].toLowerCase();
  const out = `assets/icons/raw/${x.id.replace('icon-', '')}.${ext}`;
  await writeFile(path.join(OUT, '..', out), Buffer.from(await res.arrayBuffer())); got[x.id] = out; log(x.name, '←', f);
}
await writeFile(path.join(OUT, '..', 'assets/icons/raw/_list.json'), JSON.stringify(got, null, 1));
log(`사진 ${Object.keys(got).length}/${todo.length}`);
