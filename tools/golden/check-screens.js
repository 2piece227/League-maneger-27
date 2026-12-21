// 화면 비교 (3.0.0 10단계): 같은 시드로 커리어를 시작해 화면(라우트)을 모두 돌며 옛 구조(index.html)와 새 구조(next.html)의 그림을 비교
//   node tools/golden/check-screens.js [최대 화면 수=250] [--days 하루 진행 수=40] [--pages 옛,새 (기본 ,next.html — 빈 칸은 index.html)]
//   React는 읽힐 때 무작위 수를 한 번 뽑는다 → 커리어를 시작하기 직전에 시드를 다시 맞춘다
//   휴대폰 크기(390×844) · 페이지 오류도 모은다. 다르면 처음 다른 곳을 보여 준다
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), MAX = +process.argv[2] || 250, arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; }, DAYS = +(arg('--days') || 40);
const type = f => /\.m?js$/.test(f) ? 'text/javascript' : /\.css$/.test(f) ? 'text/css' : /\.json$/.test(f) ? 'application/json' : /\.svg$/.test(f) ? 'image/svg+xml' : /\.png$/.test(f) ? 'image/png' : /\.webp$/.test(f) ? 'image/webp' : 'text/html';
const serve = P => http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, u === '/' ? 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': type(f) }); fs.createReadStream(f).pipe(r); }).listen(P);
async function sweep(b, page, P, routes) {
  const pg = await b.newPage({ viewport: { width: 390, height: 844 } }), errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await pg.addInitScript(() => { let s = 20261221; window.__seed = v => { s = v; }; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; const T = Date.UTC(2026, 11, 21, 3); const D = Date; window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [T + (performance.now() | 0) * 0])); } static now() { return T; } }; });
  await pg.route('**/*', r => r.request().url().startsWith('http://localhost:' + P) ? r.continue() : r.abort());
  await pg.goto(`http://localhost:${P}/${page}`, { waitUntil: 'load' }); await pg.waitForTimeout(2500);
  await pg.evaluate(async D => { await import('/tools/bench.js'); __seed(20261221); await LMBench.setup(); App.state.seed = 'screens'; Sim.V3 = true;
    for (let d = 0; d < D; d++) { let g = 0; while (g++ < 20) { const blk = Inbox.blocking()[0]; if (blk) { Inbox.answer(blk.id, 0); continue; } const m = Season.today(); if (m) { Season.delegate(m); continue; } const sc = Scrim.today(); if (sc) { try { const s = Scrim.autoPlay(sc); if (Scrim.finish) Scrim.finish(sc, s); } catch (e) {} if (Scrim.today() === sc) sc.status = 'cancelled'; continue; } break; } Engine.step(); } }, DAYS);
  const shots = {}, seen = new Set(routes || []), queue = [...(routes || [])];
  const grab = () => pg.evaluate(() => [...document.querySelectorAll('#tb-tabs a, #subtabs a, #game-body a[href^="#"], nav a[href^="#"], .sb a[href^="#"], #sidebar a[href^="#"]')].map(a => a.getAttribute('href').slice(1)).filter(Boolean));
  if (!routes) { await pg.evaluate(() => Router.go('portal-overview')); await pg.waitForTimeout(500); for (const r of [...await grab(), ...await pg.evaluate(() => NAV.flatMap(m => m.tabs.map(t => m.id + '-' + t[0])))]) if (!seen.has(r)) { seen.add(r); queue.push(r); } }
  for (let i = 0; i < queue.length && i < MAX; i++) {
    const r = queue[i]; const before = errs.length;
    await pg.evaluate(r => Router.go(r), r); await pg.waitForTimeout(350);
    // '많이 본 화면'(pl-top)은 실제 시간을 세어 옛/옛도 달라 빼고 비교한다
    shots[r] = { html: await pg.evaluate(() => { const b = document.querySelector('#game-body'); const src = b || document.body, su = src.querySelector('#st-set'); if (su) return su.innerText;   // 설정 화면은 React라 태그가 다르다 → check-settings.js에서 자세히 비교
      return src.innerHTML.replace(/\?v=[\w.]+/g, '?v=').replace(/<ol class="pl-top">.*?<\/ol>/gs, '<ol class="pl-top">(실제 시간)</ol>'); }), errs: errs.slice(before) };
    if (!routes) for (const x of await grab()) if (!seen.has(x) && !/^(player|team|coach|match|news|staff)-/.test(x)) { seen.add(x); queue.push(x); }
  }
  await pg.close(); return { shots, order: queue.slice(0, MAX), errs };
}
(async () => {
  const s1 = serve(5571), s2 = serve(5572), b = await chromium.launch(), t0 = Date.now();
  const [pa, pb] = (arg('--pages') || ',next.html').split(','), A = await sweep(b, pa, 5571), B = await sweep(b, pb, 5572, A.order);
  let same = 0; const diff = [];
  for (const r of A.order) { const a = A.shots[r], n = B.shots[r]; if (n && a.html === n.html) same++; else diff.push(r); }
  console.log(`화면 ${A.order.length}개 · 같음 ${same} · 다름 ${diff.length} (${((Date.now() - t0) / 1000).toFixed(0)}초)`);
  for (const r of diff.slice(0, 8)) { const a = A.shots[r].html, n = (B.shots[r] || {}).html || ''; let i = 0; while (i < a.length && a[i] === n[i]) i++; console.log(` - ${r}: 옛 …${a.slice(Math.max(0, i - 60), i + 100)}…\n        새 …${n.slice(Math.max(0, i - 60), i + 100)}…`); }
  const ea = [...new Set(A.errs)], eb = [...new Set(B.errs)];
  console.log('페이지 오류 — 옛', ea.length, JSON.stringify(ea.slice(0, 5)), '· 새', eb.length, JSON.stringify(eb.slice(0, 5)));
  if (process.env.DUMP) fs.writeFileSync(process.env.DUMP, JSON.stringify({ A, B }, null, 1));
  await b.close(); s1.close(); s2.close();
})();
