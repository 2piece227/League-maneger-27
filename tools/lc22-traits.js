// LC22 카드 특성: 레거시 모드 2022를 열어 선수마다 받은 특성을 그대로 꺼낸다 → data/past/2022-lc-traits.json
//   실행: NODE_PATH=$(npm root -g) node tools/lc22-traits.js && python3 tools/lc22-build.py
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), T = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); fs.readFile(path.join(ROOT, u), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(u)] || 'application/octet-stream' }); r.end(b || ''); }); });
srv.listen(0, async () => {
  const at = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), p = await (await b.newContext({ serviceWorkers: 'block' })).newPage();
  await p.addInitScript(() => { try { sessionStorage.setItem('lm27.legacyDb', '2022'); } catch (e) {} });
  await p.route('**/*', r => r.request().url().startsWith(at) ? r.continue() : r.abort());
  await p.goto(at + 'next.html'); await p.waitForTimeout(3500);
  const D = await p.evaluate(async () => { await Traits.load(); Traits.cache = null; const o = {}; Player.all().forEach(({ p }) => { if (p.role !== 'COACH') o[p.id] = Traits.of(p.id).map(t => t.id); }); return o; });
  await b.close(); srv.close();
  const L = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/lc22.json'), 'utf8')).players, out = {}, no = [];
  L.forEach(x => { const t = D['22-' + x[0]]; if (!t) no.push(x[0]); else if (t.length) out[x[0]] = t; });
  if (no.length) console.log('레거시 명단에 없음', no.length, no.slice(0, 20).join(' '));
  fs.writeFileSync(path.join(ROOT, 'data/past/2022-lc-traits.json'), JSON.stringify({ _note: 'LC22 카드 특성 (tools/lc22-traits.js)', traits: out }, null, 0));
  console.log('특성 있는 카드', Object.keys(out).length, '/', L.length);
});
