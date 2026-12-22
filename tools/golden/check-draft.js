// 밴픽 AI 정답지 대조 (3.0.0 6단계): node tools/golden/check-draft.js [판 수=200] [--next] [--port 5542]
//   v3-golden.json의 밴 · 픽 · 전술(입력의 tac · ins)과 지금 밴픽 AI 결과를 비교한다. 같은 준비(LMBench · 고정 시드)로
//   --next: js/draft.js를 읽은 바로 뒤에 next/src/draft(새 모듈)를 설치한다 (뒤 파일들의 덮어쓰기는 그 위에 그대로)
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '../..'), args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const P = +(opt('--port') || 5542), N = +(args.find(x => /^\d+$/.test(x) && x !== opt('--port')) || 200), NEXT = args.includes('--next');
const gold = JSON.parse(fs.readFileSync(path.join(__dirname, 'v3-golden.json'), 'utf8')).games.slice(0, N);
let bundle = '';
if (NEXT) {
  const esbuild = require(path.join(root, 'next/node_modules/esbuild'));
  bundle = esbuild.buildSync({ entryPoints: [path.join(root, 'next/src/draft/index.ts')], bundle: true, format: 'iife', globalName: '__DRAFT', write: false, target: 'es2022' }).outputFiles[0].text;
}
const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (NEXT && u === '/js/draft.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(fs.readFileSync(path.join(root, 'js/draft.js'), 'utf8') + '\n' + bundle + '\n__DRAFT.install(Draft, Style);\n'); } const f = path.join(root, u === '/' ? 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(P);
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(args.includes('--v') ? e.stack : e.message));
  await pg.addInitScript(() => { let s = 20261221; window.__seed = v => { s = v; }; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await pg.route('**/*', r => r.request().url().startsWith('http://localhost:' + P) ? r.continue() : r.abort());
  await pg.goto('http://localhost:' + P + '/', { waitUntil: 'load' }); await pg.waitForTimeout(2500);
  const t0 = Date.now();
  const res = await pg.evaluate(async ({ N, NEXT }) => {
    if (NEXT && typeof __DRAFT === 'undefined') throw new Error('새 밴픽 모듈이 설치되지 않음');
    await import('/tools/bench.js'); __seed(20261221); const now0 = Date.now; Date.now = () => 1797800000000; try { await LMBench.setup(); } finally { Date.now = now0; } Sim.V3 = true; Sim.V35 = false; App.state.seed = 'golden';
    const out = [];
    for (let i = 0; i < N; i++) {
      const [a, b] = LMBench.pairs[Math.floor(i / 2) % LMBench.pairs.length], key = 'gm' + i;
      const S = Draft.make({ series: { key, bo: 1, games: [] }, teams: { B: i % 2 ? b : a, R: i % 2 ? a : b } }); S.id = key + ':1'; Draft.auto(S);
      out.push({ bans: S.bans, picks: S.picks.B.concat(S.picks.R).map(x => x.c), roles: S.picks.B.concat(S.picks.R).map(x => x.role), tac: { B: S.tactics.B.team, R: S.tactics.R.team }, ins: { B: Draft.insOf(S.tactics.B), R: Draft.insOf(S.tactics.R) }, fit: { B: Draft.fitTotal(S, 'B') || 50, R: Draft.fitTotal(S, 'R') || 50 } });
      Sim.create(S, 1);   // 기록 때처럼 경기 준비까지 (상태가 다음 판에 이어질 수 있어서)
    }
    return out;
  }, { N, NEXT });
  let ok = 0; const bad = [];
  res.forEach((r, i) => {
    const g = gold[i], I = g.input, diff = [];
    if (JSON.stringify(r.bans) !== JSON.stringify(g.bans)) diff.push('밴');
    if (JSON.stringify(r.picks) !== JSON.stringify(g.picks)) diff.push('픽');
    ['B', 'R'].forEach(k => { const s = I.sides[k]; if (r.tac[k] !== s.tac) diff.push(k + ' 전술'); if (JSON.stringify(r.ins[k]) !== JSON.stringify(s.ins)) diff.push(k + ' 지시'); if (r.fit[k] !== s.fit) diff.push(k + ' 적합도'); });
    const roles = I.players.map(p => p.side + p.role + p.c).sort().join(), mine = r.roles.map((x, j) => (j < 5 ? 'B' : 'R') + x + r.picks[j]).sort().join(); if (roles !== mine) diff.push('포지션');
    diff.length ? bad.push(g.id + ': ' + diff.join(' · ') + (args.includes('--v') ? '\n  ' + JSON.stringify([r.bans, r.picks]) : '')) : ok++;
  });
  console.log(`밴픽 ${NEXT ? '(새 모듈)' : '(옛 코드)'} ${ok}/${res.length} 일치 · ${((Date.now() - t0) / 1000).toFixed(1)}초` + (bad.length ? '\n' + bad.slice(0, 10).join('\n') : '') + (errs.length ? '\n페이지 오류: ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); srv.close(); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
