// Kit3 테스트 실행 (node): node tools/kit3-run.js [챔피언,챔피언...] [--port 5540]
//  저장소를 작은 http 서버로 띄우고 브라우저에서 tools/kit3-test.js를 돌려 통과 · 실패를 출력한다. 결과는 tools/kit3-result.json
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '..'), args = process.argv.slice(2), pi = args.indexOf('--port'), P = pi >= 0 ? +args[pi + 1] : 5540;
const only = args.find(x => !x.startsWith('--') && x !== String(P)); const list = only ? only.split(',') : null;
const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(root, u === '/' ? 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(P);
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route('**/*', r => r.request().url().startsWith('http://localhost:' + P) ? r.continue() : r.abort());
  await pg.goto('http://localhost:' + P + '/', { waitUntil: 'load' }); await pg.waitForTimeout(2500);
  const out = await pg.evaluate(async L => { await import('/tools/kit3-test.js'); await Kit3Test.setup(); return Kit3Test.runAll(L); }, list);
  const by = {}; out.forEach(r => (by[r.c] ||= []).push(r));
  let ok = 0, n = 0;
  for (const [c, rs] of Object.entries(by)) { const p = rs.filter(r => r.ok).length; ok += p; n += rs.length; console.log(`${p === rs.length ? 'OK ' : 'NG '} ${c} ${p}/${rs.length}`); rs.filter(r => !r.ok).forEach(r => console.log('     ✗ ' + r.name + ' — ' + r.err)); }
  console.log(`합계 ${ok}/${n}` + (errs.length ? ' · 페이지 오류 ' + errs.slice(0, 3).join(' | ') : ''));
  if (!list) fs.writeFileSync(path.join(__dirname, 'kit3-result.json'), JSON.stringify(out, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
