// 메모리 비교 (3.0.0 12단계): 옛 구조(index.html)와 새 구조(next.html)를 같은 조작으로 재서 JS 메모리(가비지 정리 뒤)를 비교
//   node tools/golden/measure-memory.js [--days 60] [--runs 3]
//   시점: 처음 화면 → 커리어 시작 → N일 진행 → 경기 중계 한 판(30초) → 화면 20개 돌기. 휴대폰 크기 · 시드 고정
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; }, DAYS = +(arg('--days') || 60), RUNS = +(arg('--runs') || 3);
const type = f => /\.m?js$/.test(f) ? 'text/javascript' : /\.css$/.test(f) ? 'text/css' : /\.json$/.test(f) ? 'application/json' : /\.svg$/.test(f) ? 'image/svg+xml' : 'text/html';
const serve = P => http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, u === '/' ? 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': type(f) }); fs.createReadStream(f).pipe(r); }).listen(P);
async function measure(b, page, P) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), pg = await ctx.newPage(), cdp = await ctx.newCDPSession(pg), out = {};
  await pg.addInitScript(() => { let s = 20261221; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await pg.route('**/*', r => r.request().url().startsWith('http://localhost:' + P) ? r.continue() : r.abort());
  await cdp.send('HeapProfiler.enable');
  const heap = async k => { for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage'); const h = await cdp.send('Runtime.getHeapUsage'); const m = await cdp.send('Performance.getMetrics').catch(() => ({ metrics: [] })); out[k] = { used: h.usedSize, nodes: (m.metrics.find(x => x.name === 'Nodes') || {}).value, listeners: (m.metrics.find(x => x.name === 'JSEventListeners') || {}).value }; };
  await cdp.send('Performance.enable');
  await pg.goto(`http://localhost:${P}/${page}`, { waitUntil: 'load' }); await pg.waitForTimeout(3000); await heap('처음 화면');
  await pg.evaluate(async () => { await import('/tools/bench.js'); await LMBench.setup(); Sim.V3 = true; App.show('game'); }); await pg.waitForTimeout(800); await heap('커리어 시작');
  await pg.evaluate(D => { for (let d = 0; d < D; d++) { let g = 0; while (g++ < 20) { const blk = Inbox.blocking()[0]; if (blk) { Inbox.answer(blk.id, 0); continue; } const m = Season.today(); if (m) { Season.delegate(m); continue; } const sc = Scrim.today(); if (sc) { try { const s = Scrim.autoPlay(sc); if (Scrim.finish) Scrim.finish(sc, s); } catch (e) {} if (Scrim.today() === sc) sc.status = 'cancelled'; continue; } break; } Engine.step(); } }, DAYS);
  await pg.waitForTimeout(500); await heap(`${DAYS}일 진행`);
  await pg.evaluate(() => { const S = { id: 'mem', series: { key: 'mem', bo: 1, games: [] }, game: 1, teams: { B: App.db.teams[0].id, R: App.db.teams[1].id }, bans: { B: [], R: [] }, picks: { B: [], R: [] }, tactics: {}, us: 'B', done: false, mode: 'direct' }; try { Draft.start && 0; } catch (e) {} });
  const live = await pg.evaluate(() => { try { Draft.matchDay(); const S = Draft.st(); if (!S) return false; clearTimeout(Draft._ai); clearInterval(Draft._tick); Draft.auto(S); Live.start(S); return true; } catch (e) { return String(e); } });
  if (live === true) { await pg.waitForTimeout(30000); await heap('중계 30초'); }
  const routes = await pg.evaluate(() => NAV.flatMap(m => m.tabs.map(t => m.id + '-' + t[0])).slice(0, 20));
  for (const r of routes) { await pg.evaluate(r => Router.go(r), r); await pg.waitForTimeout(250); }
  await heap('화면 20개 뒤');
  await ctx.close(); return out;
}
(async () => {
  const b = await chromium.launch(), s1 = serve(5601), s2 = serve(5602), R = { old: [], next: [] };
  for (let i = 0; i < RUNS; i++) { R.old.push(await measure(b, '', 5601)); R.next.push(await measure(b, 'next.html', 5602)); }
  const med = (L, k, f) => { const v = L.map(x => x[k] && x[k][f]).filter(x => x != null).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null; };
  const MB = v => v == null ? '-' : (v / 1048576).toFixed(1) + 'MB';
  console.log(`시점 | 옛 JS | 새 JS | 차이 | 옛 DOM 노드 | 새 DOM 노드   (가운데 값, ${RUNS}번)`);
  for (const k of Object.keys(R.old[0])) { const a = med(R.old, k, 'used'), n = med(R.next, k, 'used'); console.log(`${k} | ${MB(a)} | ${MB(n)} | ${a && n ? ((n - a) / a * 100).toFixed(1) + '%' : '-'} | ${med(R.old, k, 'nodes')} | ${med(R.next, k, 'nodes')}`); }
  if (process.env.DUMP) fs.writeFileSync(process.env.DUMP, JSON.stringify(R, null, 1));
  await b.close(); s1.close(); s2.close();
})();
