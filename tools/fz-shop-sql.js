// 상점 팩 정의(next/src/game/fantasy/packs.ts LIST) → supabase/migrations/20270103000000_fz_shop.sql 의 자동 부분
//   팩 숫자 · 기간 · 가격을 바꾸면: node tools/next-build.js --stamp && NODE_PATH=$(npm root -g) node tools/fz-shop-sql.js && python3 tools/sql-all.py
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), T = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => fs.readFile(path.join(ROOT, decodeURIComponent(q.url.split('?')[0])), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); r.end(b || ''); }));
srv.listen(0, async () => {
  const at = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), p = await (await b.newContext({ serviceWorkers: 'block' })).newPage();
  await p.route('**/*', r => r.request().url().startsWith(at) ? r.continue() : r.abort());
  await p.goto(at + 'next.html'); await p.waitForFunction(() => typeof App !== 'undefined' && App.db && App.db.teams && typeof FzEvent !== 'undefined', null, { timeout: 60000 });
  const D = await p.evaluate(async () => {
    await Packs.load();
    const KEEP = ['n', 'mid', 'k', 'sure', 'pity', 'eMul', 'pickup', 'choose', 'min', 'live', 'iconOnly', 'rsOnly', 'lcOnly', 'apOnly', 'noIcon', 'staff', 'top', 'flat', 'mat', 'scout', 'rsMul', 'role', 'league', 'only', 'wt', 'bundle', 'prot'];
    const L = Packs.LIST.filter(x => x.g !== 'admin' && x.g !== 'gift');
    const spec = L.map(x => { const o = Object.fromEntries(Object.entries(x).filter(([k, v]) => KEEP.includes(k) && v)); if (x.apW) o.wt = Object.fromEntries(Packs.odds(x).map(({ c, p }) => [c.id, +(p * 100).toFixed(4)])); return [x.id, o]; });
    return { spec, n: L.map(x => [x.id, x.n || 1, typeof x.bulk === 'string' ? x.bulk : '']), price: L.filter(x => x.price > 0 && x.g !== 'evshop').map(x => [x.id, x.price, x.limit || null, x.total || null, x.from || null, x.until || null]), picks: Packs.PICKS, join: Packs.LC_JOIN };
  });
  await b.close(); srv.close();
  const q = v => v == null ? 'null' : typeof v === 'number' ? String(v) : `'${(typeof v === 'object' ? JSON.stringify(v) : v).replace(/'/g, "''")}'`, rows = L => L.map(r => '  (' + r.map(q).join(', ') + ')').join(',\n');
  const auto = `insert into public.fz_pack_spec (id, spec) values\n${rows(D.spec)}\non conflict (id) do update set spec = excluded.spec;
insert into public.fz_pack_n (id, n, bulk) values\n${rows(D.n)}\non conflict (id) do update set n = excluded.n, bulk = excluded.bulk;
delete from public.fz_prices where pack <> 'rs-up';
insert into public.fz_prices (pack, price, lim, total, from_d, until_d) values\n${rows(D.price)}\non conflict (pack) do update set price = excluded.price, lim = excluded.lim, total = excluded.total, from_d = excluded.from_d, until_d = excluded.until_d;
insert into public.fz_const (k, v) values ('PICKS', ${q(D.picks)}), ('LC_JOIN', ${q('"' + D.join + '"')}) on conflict (k) do update set v = excluded.v;
`;
  const f = path.join(ROOT, 'supabase/migrations/20270103000000_fz_shop.sql'), s = fs.readFileSync(f, 'utf8'), [A, Z] = ['-- <자동>\n', '-- </자동>\n'];
  fs.writeFileSync(f, s.slice(0, s.indexOf(A) + A.length) + auto + s.slice(s.indexOf(Z)));
  console.log('ok', D.spec.length, '팩 ·', D.price.length, '판매');
});
