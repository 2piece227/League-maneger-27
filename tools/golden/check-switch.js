// 베타 전체에 새 구조를 열 때 확인: 같은 주소 · 같은 브라우저에서 옛 구조 ↔ 새 구조를 오가도 저장이 이어지는가, index.html이 새 구조로 보내는가
//   node tools/golden/check-switch.js [--root 폴더(기본 저장소)] [--days 40] [--port 5571]
//   A: 옛 구조로 40일 → 저장 → 새 구조에서 불러와 20일 → 저장 → 옛 구조에서 불러와 10일. B: 쭉 옛 구조로 70일. 두 결과(저장 상태)가 같아야 한다. 휴대폰 크기 · 페이지 오류도 본다
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, root = path.resolve(arg('--root', path.resolve(__dirname, '../..'))), PORT = +arg('--port', 5571), DAYS = +arg('--days', 40);
const type = f => ({ '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' })[path.extname(f)] || 'text/html';
const tools = path.resolve(__dirname, '..');   // 베타 폴더에는 시험 도구가 없을 수 있어 여기 것을 쓴다
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]).replace(/^\/play/, ''); if (u === '/') u = '/index.html'; if (u === '/next') u = '/next.html'; const f = u.startsWith('/tools/') ? path.join(tools, u.slice(6)) : path.join(root, u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': type(f) }); fs.createReadStream(f).pipe(r); }).listen(PORT);
const fixed = () => { let s = 7; window.__seed = v => { s = v; }; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; const T = Date.UTC(2026, 11, 21, 3), D = Date; window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [T])); } static now() { return T; } }; };
async function page(ctx, url, host = 'localhost') {
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(e.message)); await pg.addInitScript(fixed);
  await pg.goto(`http://${host}:${PORT}/play/${url}`, { waitUntil: 'load' }); await pg.waitForFunction(() => typeof App !== 'undefined' && App.db && App.db.teams, null, { timeout: 60000 }); await pg.waitForTimeout(800);
  await pg.evaluate(() => { for (const k of Object.keys(Tutorial)) if (typeof Tutorial[k] === 'function' && /^(ask|offer|start|run|auto|show|page)/.test(k)) Tutorial[k] = () => {}; Sim.V3 = true; Sim.V35 = false; }); return pg;
}
const walk = (pg, days, seed) => pg.evaluate(async ([n, seed]) => { __seed(seed); await Results.load(); for (let d = 0; d < n; d++) { let g = 0; while (g++ < 20) { const blk = Inbox.blocking()[0]; if (blk) { Inbox.answer(blk.id, 0); continue; } const m = Season.today(); if (m) { Season.delegate(m); continue; } const sc = Scrim.today(); if (sc) { sc.status = 'cancelled'; continue; } break; } Engine.step(); } return Clock.today(); }, [days, seed]);
const save = pg => pg.evaluate(async () => { const k = SaveSystem.ckey(SaveSystem.cid(), 'main'), ok = SaveSystem.put(k, SaveSystem.snapshot()); if (typeof BigStore !== 'undefined' && BigStore.flush) await BigStore.flush(); await new Promise(r => setTimeout(r, 1500)); return ok && k; });
const load = async (pg, k) => { await Promise.all([pg.waitForEvent('load').catch(() => {}), pg.evaluate(k => { SaveSystem.load(k); }, k)]); await pg.waitForFunction(() => typeof App !== 'undefined' && App.careerActive && App.db, null, { timeout: 60000 }); await pg.waitForTimeout(1500); await pg.evaluate(() => { for (const k of Object.keys(Tutorial)) if (typeof Tutorial[k] === 'function' && /^(ask|offer|start|run|auto|show|page)/.test(k)) Tutorial[k] = () => {}; Sim.V3 = true; Sim.V35 = false; }); };
const start = pg => pg.evaluate(async () => { await import('/tools/bench.js'); __seed(7); await LMBench.setup(); App.state.seed = 'switch'; });
const state = pg => pg.evaluate(() => { const o = SaveSystem.snapshot(); return JSON.parse(JSON.stringify(o.state)); });
async function trip(b, urls) {   // urls: 구간마다 여는 주소
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), errs = []; await ctx.route('**/*', r => r.request().url().includes(':' + PORT + '/') ? r.continue() : r.abort());
  let k = null, pg; for (const [i, u] of urls.entries()) { pg = await page(ctx, u); if (k) await load(pg, k); else await start(pg); const isNew = await pg.evaluate(() => !!window.LM_NEXT); const day = await walk(pg, [DAYS, DAYS / 2, DAYS / 4][i] | 0, 100 + i); k = await save(pg); console.log(`  ${isNew ? '새' : '옛'} 구조 → ${day}${k ? '' : ' (저장 실패)'}`); errs.push(...pg.errs); if (i < urls.length - 1) await pg.close(); }
  const s = await state(pg); await ctx.close(); return { s, errs };
}
const diff = (a, b, p = '', out = []) => { if (out.length > 9) return out; if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], p + '.' + k, out); } else if (a !== b) out.push(`${p}: ${String(JSON.stringify(a)).slice(0, 90)} ↔ ${String(JSON.stringify(b)).slice(0, 90)}`); return out; };
(async () => {
  let bad = 0; const b = await chromium.launch({ args: ['--host-resolver-rules=MAP beta.lm27.party 127.0.0.1, MAP lm27.party 127.0.0.1'] });
  // 1) 주소 이동: 베타 주소는 새 구조로(물음표 뒤 · # 뒤도 그대로), ?old와 정식 주소는 옛 구조 그대로
  for (const [host, q, want] of [['beta.lm27.party', '?code=abc#portal-news', /\/play\/next(\.html)?\?code=abc/], ['beta.lm27.party', '?old', /\/play\/\?old/], ['lm27.party', '', /\/play\/$/]]) {
    const c = await b.newContext({ ignoreHTTPSErrors: true }), pg = await c.newPage(); await pg.route('**/*', r => r.request().url().includes(':' + PORT + '/') ? r.continue() : r.abort());
    await pg.goto(`http://${host}:${PORT}/play/${q}`, { waitUntil: 'commit' }); await pg.waitForTimeout(1500); const u = await pg.evaluate(() => (window.LM_NEXT ? '새 ' : '옛 ') + location.href), ok = want.test(u); if (!ok) bad++; console.log(ok ? '맞음' : '틀림', host + '/play/' + q, '→', u); await c.close(); }
  // 2) 저장 오가기
  const [A, B] = await Promise.all([trip(b, ['index.html?old', 'next.html', 'index.html?old']), trip(b, ['index.html?old', 'index.html?old', 'index.html?old'])]);
  const h = x => crypto.createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 12), d = diff(A.s, B.s); if (d.length) bad++; console.log(`오가기 ${h(A.s)} · 쭉 옛 구조 ${h(B.s)} — ${d.length ? '다름' : '같음'}`); d.forEach(x => console.log('   ' + x));
  const errs = [...new Set([...A.errs, ...B.errs])]; if (errs.length) { bad++; console.log('페이지 오류', errs); } else console.log('페이지 오류 없음');
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
