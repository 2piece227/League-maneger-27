// 판타지 서버 검증용 기준 데이터 → SQL (supabase/migrations/20261223000001_fz_seed.sql)
//   카드 목록(id · 종류 · 기본 OVR · 코치 육성) · 대회 · 경기 자리 · 순위 보상표 · 우승 보상 팩 · 팩 장수
//   데이터(선수 · 카드 · 일정 · 보상표)를 바꾸면 다시 만들고 Supabase에 다시 실행한다:  node tools/fz-seed.js
//   (Playwright로 게임을 열어 브라우저 안의 값을 그대로 꺼낸다 — 게임과 서버 기준이 어긋나지 않게)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
(async () => {
  const b = await chromium.launch(); const c = await b.newContext();
  await c.route('**/*', r => { const u = new URL(r.request().url()); if (!/lm27\.party$/.test(u.hostname)) return r.abort(); let f = path.join(ROOT, decodeURIComponent(u.pathname)); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) return r.fulfill({ status: 404 }); r.fulfill({ path: f }); });
  const p = await c.newPage(); await p.goto('https://lm27.party/index.html'); await p.waitForTimeout(3000);
  const D = await p.evaluate(async () => {
    await import('/tools/bench.js'); await LMBench.setup('t1'); await Packs.load(); Packs._pool = null;
    const P = Packs.pool(), kind = c => c.mat ? 'mat' : c.staff ? 'staff' : c.icon ? 'icon' : c.rs ? 'rs' : 'live';
    const pool = [...P.live, ...P.rs, ...P.icon, ...P.staff].map(c => [c.id, kind(c), c.ovr, c.staff ? (c.st || {}).develop || 0 : 0, c.role || '', c.league || '', c.cl ? 1 : 0, c.st ? JSON.stringify(c.st) : null]);
    Object.keys(Packs.MAT).forEach(t => Packs.MAT_P.forEach((x, i) => { const m = Packs.matCard(t, i); pool.push([m.id, 'mat', m.ovr, 0, m.role, m.league, 0, null]); }));
    await Schedule.load(); const tpl = Schedule.tpl;   // 게임이 더한 대회(Road to EWC)까지
    const evs = tpl.events.map(e => [e.id, e.league, e.kind, Season.qual(e.id) ? 'qual' : e.kind, Fantasy.champPack({ base: e.id, id: '0:' + e.id, kind: e.kind }) || '']);
    let n = 0; const slots = []; const X = v => !!v && v.startsWith('X:');
    tpl.events.forEach(e => { const drop = Schedule.DROP.includes(e.id); e.slots.forEach(s => { if (drop || !(X(s.a) || X(s.b))) slots.push([n++, e.id, e.league, drop ? 1 : 0]); }); });   // 게임에 없는 팀(X:)의 경기는 번호를 세지 않는다 (Schedule.buildSeason과 같게)
    const prize = Object.entries(Fantasy.PRIZE).flatMap(([k, rows]) => rows.map((r, i) => [k, i, r[0], r[1]]));
    const packs = Packs.LIST.map(x => [x.id, x.n || 1, typeof x.bulk === 'string' ? x.bulk : '']);
    const KEEP = ['n', 'mid', 'k', 'sure', 'pity', 'eMul', 'pickup', 'choose', 'min', 'live', 'iconOnly', 'rsOnly', 'staff', 'top', 'flat', 'mat', 'scout', 'rsMul', 'role', 'league', 'only'];
    const spec = [...Packs.LIST, { id: 'mat-win', mat: Fantasy.MAT_WIN, n: 1 }].map(x => [x.id, JSON.stringify(Object.fromEntries(Object.entries(x).filter(([k]) => KEEP.includes(k))))]);
    const misc = [['PITY', JSON.stringify(Packs.PITY)], ['CL_W', JSON.stringify(Packs.CL_W)]];
    const lgs = ['LCK', 'LPL', 'LEC', 'LCS'].map(l => [l, App.db.teams.filter(t => t.league === l).length]);
    return { pool, evs, slots, prize, packs, lgs, spec, misc };
  });
  await b.close();
  const q = v => v == null ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
  const ins = (t, cols, rows, conflict) => rows.length ? `insert into public.${t} (${cols}) values\n${rows.map(r => '  (' + r.map(q).join(', ') + ')').join(',\n')}\non conflict ${conflict};\n` : '';
  const sql = `-- 자동 생성: node tools/fz-seed.js (직접 고치지 말 것 — 데이터를 바꾸면 다시 만들어 Supabase에 다시 실행)
-- 판타지 서버 검증 기준: 카드 목록 ${D.pool.length}장 · 대회 ${D.evs.length}개 · 경기 자리 ${D.slots.length}개 · 팩 ${D.packs.length}종
create table if not exists public.fz_pool (id text not null, kind text not null, ovr int not null, dev int not null default 0, primary key (id, kind));
alter table public.fz_pool add column if not exists role text not null default '';
alter table public.fz_pool add column if not exists league text not null default '';
alter table public.fz_pool add column if not exists cl int not null default 0;
alter table public.fz_pool add column if not exists st jsonb;
create table if not exists public.fz_pack_spec (id text primary key, spec jsonb not null);
create table if not exists public.fz_const (k text primary key, v jsonb not null);
create table if not exists public.fz_tmpl_ev (base text primary key, league text not null, kind text not null, prize_kind text not null, champ text not null default '');
create table if not exists public.fz_tmpl_slot (n int primary key, base text not null, league text not null, dropped int not null default 0);
create table if not exists public.fz_prize_tbl (kind text not null, i int not null, coins int not null, prot int not null, primary key (kind, i));
create table if not exists public.fz_pack_n (id text primary key, n int not null, bulk text not null default '');
create table if not exists public.fz_tmpl_league (league text primary key, teams int not null);
alter table public.fz_pool enable row level security; alter table public.fz_tmpl_ev enable row level security; alter table public.fz_tmpl_slot enable row level security;
alter table public.fz_prize_tbl enable row level security; alter table public.fz_pack_n enable row level security; alter table public.fz_tmpl_league enable row level security; alter table public.fz_pack_spec enable row level security; alter table public.fz_const enable row level security;
revoke all on public.fz_pool, public.fz_tmpl_ev, public.fz_tmpl_slot, public.fz_prize_tbl, public.fz_pack_n, public.fz_tmpl_league, public.fz_pack_spec, public.fz_const from anon, authenticated;
${ins('fz_pool', 'id, kind, ovr, dev, role, league, cl, st', D.pool, '(id, kind) do update set ovr = excluded.ovr, dev = excluded.dev, role = excluded.role, league = excluded.league, cl = excluded.cl, st = excluded.st')}
${ins('fz_pack_spec', 'id, spec', D.spec, '(id) do update set spec = excluded.spec')}
${ins('fz_const', 'k, v', D.misc, '(k) do update set v = excluded.v')}
${ins('fz_tmpl_ev', 'base, league, kind, prize_kind, champ', D.evs, '(base) do update set league = excluded.league, kind = excluded.kind, prize_kind = excluded.prize_kind, champ = excluded.champ')}
${ins('fz_tmpl_slot', 'n, base, league, dropped', D.slots, '(n) do update set base = excluded.base, league = excluded.league, dropped = excluded.dropped')}
${ins('fz_prize_tbl', 'kind, i, coins, prot', D.prize, '(kind, i) do update set coins = excluded.coins, prot = excluded.prot')}
${ins('fz_pack_n', 'id, n, bulk', D.packs, '(id) do update set n = excluded.n, bulk = excluded.bulk')}
${ins('fz_tmpl_league', 'league, teams', D.lgs, '(league) do update set teams = excluded.teams')}`;
  fs.writeFileSync(path.join(ROOT, 'supabase/migrations/20261223000001_fz_seed.sql'), sql);
  console.log('ok', D.pool.length, 'cards', D.evs.length, 'events', D.slots.length, 'slots', D.packs.length, 'packs');
})();
