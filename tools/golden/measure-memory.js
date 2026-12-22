// 메모리 비교 (3.0.0 12단계): 옛 구조(index.html)와 새 구조(next.html)를 같은 조작으로 재서 메모리(가비지 정리 뒤)를 비교
//   전체 = 힙 스냅숏의 모든 칸 합 (JS 객체 · 코드 + 소스 글자 + DOM). JS 힙만 보면 소스 글자(수 MB)가 빠진다. 그림 · 화면 합성 메모리는 들어 있지 않다
//   node tools/golden/measure-memory.js [--days 60] [--runs 1]
//   시점: 처음 화면 → 커리어 시작 → N일 진행 → 경기 중계 한 판(10초) → 화면 20개 돌기. 휴대폰 크기 · 시드 고정
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; }, DAYS = +(arg('--days') || 60), RUNS = +(arg('--runs') || 1);
const type = f => /\.m?js$/.test(f) ? 'text/javascript' : /\.css$/.test(f) ? 'text/css' : /\.json$/.test(f) ? 'application/json' : /\.svg$/.test(f) ? 'image/svg+xml' : 'text/html';
const serve = P => http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, u === '/' ? 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': type(f) }); fs.createReadStream(f).pipe(r); }).listen(P);
async function measure(b, page, P) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), pg = await ctx.newPage(), cdp = await ctx.newCDPSession(pg), out = {};
  await pg.addInitScript(() => { let s = 20261221; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await pg.route('**/*', r => r.request().url().startsWith('http://localhost:' + P) ? r.continue() : r.abort());
  await cdp.send('HeapProfiler.enable');
  const heap = async k => { for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage'); const h = await cdp.send('Runtime.getHeapUsage'); const m = await cdp.send('Performance.getMetrics').catch(() => ({ metrics: [] })); const ch = [], on = e => ch.push(e.chunk); cdp.on('HeapProfiler.addHeapSnapshotChunk', on); await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }); cdp.off('HeapProfiler.addHeapSnapshotChunk', on);
    const S = JSON.parse(ch.join('')), F = S.snapshot.meta.node_fields, sz = F.indexOf('self_size'), nn = F.indexOf('name'); let total = 0, src = 0; for (let i = 0; i < S.nodes.length; i += F.length) { total += S.nodes[i + sz]; if (/ExternalStringData/.test(S.strings[S.nodes[i + nn]])) src += S.nodes[i + sz]; }
    out[k] = { total, src, used: h.usedSize, nodes: (m.metrics.find(x => x.name === 'Nodes') || {}).value, listeners: (m.metrics.find(x => x.name === 'JSEventListeners') || {}).value }; };
  await cdp.send('Performance.enable');
  await pg.goto(`http://localhost:${P}/${page}`, { waitUntil: 'load' }); await pg.waitForTimeout(3000); await heap('처음 화면');
  await pg.evaluate(async () => { await import('/tools/bench.js'); await LMBench.setup(); Sim.V3 = true; App.show('game'); }); await pg.waitForTimeout(800); await heap('커리어 시작');
  await pg.evaluate(D => { for (let d = 0; d < D; d++) { let g = 0; while (g++ < 20) { const blk = Inbox.blocking()[0]; if (blk) { Inbox.answer(blk.id, 0); continue; } const m = Season.today(); if (m) { Season.delegate(m); continue; } const sc = Scrim.today(); if (sc) { try { const s = Scrim.autoPlay(sc); if (Scrim.finish) Scrim.finish(sc, s); } catch (e) {} if (Scrim.today() === sc) sc.status = 'cancelled'; continue; } break; } Engine.step(); } }, DAYS);
  await pg.waitForTimeout(500); await heap(`${DAYS}일 진행`);
  const live = await pg.evaluate(() => { try { Draft.matchDay(); const S = Draft.st(); if (!S) return false; clearTimeout(Draft._ai); clearInterval(Draft._tick); Draft.auto(S); Live.start(S); return true; } catch (e) { return String(e); } });
  if (live === true) { await pg.waitForTimeout(10000); await heap('중계 10초'); }
  const routes = await pg.evaluate(() => NAV.flatMap(m => m.tabs.map(t => m.id + '-' + t[0])).slice(0, 20));
  for (const r of routes) { await pg.evaluate(r => Router.go(r), r); await pg.waitForTimeout(250); }
  await heap('화면 20개 뒤');
  await ctx.close(); return out;
}
(async () => {
  const b = await chromium.launch(), s1 = serve(5601), s2 = serve(5602), R = { old: [], next: [] };
  for (let i = 0; i < RUNS; i++) { const [o, n] = await Promise.all([measure(b, '', 5601), measure(b, 'next.html', 5602)]); R.old.push(o); R.next.push(n); }
  const med = (L, k, f) => { const v = L.map(x => x[k] && x[k][f]).filter(x => x != null).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null; };
  const MB = v => v == null ? '-' : (v / 1048576).toFixed(1) + 'MB';
  console.log(`시점 | 옛 전체 | 새 전체 | 차이 | 옛 JS 힙 | 새 JS 힙 | 옛 소스 | 새 소스   (${RUNS}번)`);
  for (const k of Object.keys(R.old[0])) { const a = med(R.old, k, 'total'), n = med(R.next, k, 'total'); console.log([k, MB(a), MB(n), ((n - a) / a * 100).toFixed(1) + '%', ...['used', 'src'].flatMap(f => [MB(med(R.old, k, f)), MB(med(R.next, k, f))])].join(' | ')); }
  if (process.env.DUMP) fs.writeFileSync(process.env.DUMP, JSON.stringify(R, null, 1));
  await b.close(); s1.close(); s2.close();
})();
