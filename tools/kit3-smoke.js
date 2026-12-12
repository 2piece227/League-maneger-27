// Kit3 실제 경기 확인 (node): node tools/kit3-smoke.js 챔피언,챔피언 [판 수=4] [--port 5550]
//  적은 챔피언을 각자 주 포지션에 강제로 넣어 v3 경기를 돌리고, 챔피언마다 경기당 스킬 사용 수 · 분당 피해(출처별) · 승 · 페이지 오류를 출력한다
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '..'), args = process.argv.slice(2), pi = args.indexOf('--port'), P = pi >= 0 ? +args[pi + 1] : 5550;
const pos = args.filter((x, i) => !x.startsWith('--') && i !== pi + 1), list = (pos[0] || '').split(',').filter(Boolean), N = +pos[1] || 4;
const MIME = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(root, u === '/' ? 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(P);
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route('**/*', r => r.request().url().startsWith('http://localhost:' + P) ? r.continue() : r.abort());
  await pg.goto('http://localhost:' + P + '/', { waitUntil: 'load' }); await pg.waitForTimeout(2500);
  const out = await pg.evaluate(async ([L, N]) => {
    await import('/tools/bench.js'); await LMBench.setup('t1'); Sim.V3 = true;
    const O = {}, o = c => (O[c] ||= { g: 0, min: 0, d: {}, cast: {}, wins: 0 });
    Sim3.hook('skill', (g, a, _, ctx) => { if (L.includes(a.c)) { const x = o(a.c); x.cast[ctx.s.key] = (x.cast[ctx.s.key] || 0) + 1; } });
    const role = c => ((Champions.byId[c] || {}).positions || ['MID'])[0];
    const queue = []; for (let i = 0; i < N; i++) L.forEach(c => queue.push(c));
    const lck = App.db.teams.filter(t => t.league === 'LCK').map(t => t.id); let n = 0;
    while (queue.length && n < 200) {
      const S = Draft.make({ series: { key: 'sm' + Math.random(), bo: 1, games: [] }, teams: { B: lck[n % lck.length], R: lck[(n + 3) % lck.length] } }); Draft.auto(S); S.bans = { B: [], R: [] };
      const used = new Set(), put = [];
      for (const side of ['B', 'R']) for (const x of S.picks[side]) { const i = queue.findIndex(c => role(c) === x.role && !used.has(c)); if (i >= 0) { x.c = queue[i]; used.add(x.c); put.push(queue.splice(i, 1)[0]); } }
      if (!put.length) { const c = queue.shift(); const x = S.picks.B[0]; x.c = c; used.add(c); }
      const taken = new Set(); for (const side of ['B', 'R']) for (const x of S.picks[side]) { if (taken.has(x.c)) x.c = ['Garen', 'Ornn', 'Sona', 'Lux', 'Ashe', 'Malphite', 'Braum', 'Jinx', 'Leona', 'Nautilus'].find(c => !taken.has(c)); taken.add(x.c); }
      const g = Sim.create(S, 1); let c = 0; while (!g.over && c++ < 8000) Sim.step(g); n++;
      const win = g.over && g.over.win;
      g.pl.forEach(p => { if (!L.includes(p.c)) return; const x = o(p.c); x.g++; x.min += g.t / 60; if (win === p.side) x.wins++; for (const [k, v] of Object.entries(p.srcK || {})) x.d[k] = (x.d[k] || 0) + v; });
    }
    return O;
  }, [list, N]);
  for (const c of list) { const x = out[c]; if (!x || !x.g) { console.log(c, '경기 없음'); continue; }
    const dpm = Object.values(x.d).reduce((a, b) => a + b, 0) / x.min;
    console.log(`${c} ${x.g}판 승 ${x.wins} · 분당 피해 ${Math.round(dpm)} · 경기당 시전 ${JSON.stringify(Object.fromEntries(Object.entries(x.cast).sort().map(([k, v]) => [k, +(v / x.g).toFixed(1)])))} · 분당 ${JSON.stringify(Object.fromEntries(Object.entries(x.d).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => [k, Math.round(v / x.min)])))}`); }
  console.log(errs.length ? '페이지 오류: ' + [...new Set(errs)].slice(0, 5).join(' | ') : '페이지 오류 없음');
  await b.close(); srv.close();
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
