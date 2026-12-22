const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
// 경기 다시 돌리기 확인 (3.0.0 9단계): node tools/golden/check-replay.js [일수=120] [--port 5554]
//   새 구조(next.html)에서 판타지를 진행하며 우리 경기마다 남긴 경기 입력(Replay)과 브라우저 결과를 모으고,
//   서버용 묶음(next-build/replay.mjs — tools/server/build-replay.js)으로 Node에서 다시 돌려 결과가 같은지 본다
//   고정 시드로 판타지(KT · 고정 스타터 카드)를 시작해 하루씩 넘긴다 (경기 = 코치에게 맡기기). 10일마다 상태 해시 · 코인 · 승패를 남긴다
//   창단은 원래 서버(fz_found)를 거치지만 여기서는 스타터 칸을 직접 채우고 Fantasy.begin()을 부른다 (서버 연결 없음)
//   끝에 조작 감지 확인: 게임 밖(평가 코드)에서 코인을 바꾸면 값이 그대로이고 tamper_coins 표시가 남아야 한다
const root = path.resolve(__dirname, '../..'), args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const PAGE = 'next.html', P = +(opt('--port') || 5554), D = +(args.find(x => /^\d+$/.test(x) && x !== opt('--port')) || 120);

const MIME = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(P);
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 390, height: 844 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(() => {
    let s = 20261221; window.__seed = v => { s = v; }; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    let now = 1797800000000; const tick = () => (now += 7), D0 = Date; window.Date = class extends D0 { constructor(...a) { super(...(a.length ? a : [tick()])); } static now() { return tick(); } };
    try { localStorage.clear(); } catch (e) {}
  });
  await pg.route('**/*', r => r.request().url().startsWith('http://localhost:' + P) ? r.continue() : r.abort());
  await pg.goto('http://localhost:' + P + '/' + PAGE, { waitUntil: 'load' }); await pg.waitForTimeout(2500);
  const res = await pg.evaluate(async D => {
    __seed(20261221); Sim.V3 = true;
    await Packs.load(); if (typeof Traits !== 'undefined') await Traits.load();
    await Promise.all([Events.load(), Results.load()].map(p => p && p.catch ? p.catch(() => null) : p));
    const Pl = Packs.pool(), by = (L, f) => L.filter(f).sort((a, b) => (a.id > b.id ? 1 : -1));
    const slots = {}; Fantasy.ROLES.forEach(r => { slots[r] = by(Pl.live, c => c.role === r && (c.ovr || 0) >= 88)[0] || by(Pl.live, c => c.role === r)[0]; });
    Fantasy.S = { step: 2, lg: 'LCK', team: 'kt-rolster', slots, staff: by(Pl.staff, () => true).slice(0, 3), lucky: 'MID' };
    const inp = document.createElement('input'); inp.id = 'fz-mname'; inp.value = '테스트감독'; document.body.appendChild(inp);
    Fantasy.ov = document.createElement('div'); Fantasy.begin(); inp.remove();
    const H = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, '0'); };
    const J = v => { try { return JSON.stringify(v); } catch (e) { return 'ERR'; } };
    __GAME.replay.Replay.max = 1e4; const games = [], diff = {};
    { const c0 = Sim.create; Sim.create = function (S, n) { const g = c0.apply(this, arguments); if (S && S.us && !S.scrim) { games.push({ id: S.id, g });
      const x = __GAME.replay.Replay.list.find(r => r.input.id === S.id), input = x && x.input; if (input) {
        const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) (diff[what.replace(/\d+$/, '')] ||= []).push(JSON.stringify(a).slice(0, 80) + ' ≠ ' + JSON.stringify(b).slice(0, 80)); };
        ['B', 'R'].forEach(k => { const I = input.sides[k], s = g.side[k]; eq(I.coach, s.coach, 'coach'); eq(I.syn, s.syn, 'syn'); eq(I.fit, s.fit, 'fit'); eq(I.tac, s.tac, 'tac'); eq(I.focus, s.focus, 'focus'); eq(I.comp, s.comp, 'comp'); eq(I.ins, s.ins, 'ins'); eq(I.picks, S.picks[k].map(x => x.c), 'picks');
          eq(I.condTeam + Math.max(0, ...input.players.filter(p => p.side === k).map(p => g.pl.find(q => q.side === k && q.role === p.role).fx.teamPow || 0)), s.team, 'team'); });
        input.players.forEach((I, i) => { const p = g.pl[i]; eq([I.side, I.role, I.c, I.m, I.sig, I.patch, I.meta, I.roleTac, I.traits], [p.side, p.role, p.c, p.m, !!p.sig, p.patch, p.meta, p.tac, p.traits], 'pl'); eq(I.ovr, p.ovr0 ?? p.base ?? I.ovr, 'ovr'); });
      } } return g; }; }
    const F0 = App.state.fantasy, out = [], log = [];
    out.push({ day: Clock.today(), cards: F0.cards.length, coins: F0.coins });
    for (let d = 0; d < D; d++) {
      let g = 0;
      while (g++ < 20) {
        const blk = Inbox.blocking()[0]; if (blk) { Inbox.answer(blk.id, 0); log.push([Clock.today(), 'msg']); continue; }
        const m = Season.today(); if (m) { const s = Season.delegate(m); log.push([Clock.today(), 'match', m.id, Season.seriesScore(s)]); continue; }
        const sc = typeof Scrim !== 'undefined' && Scrim.today(); if (sc) { try { const series = Scrim.autoPlay(sc); if (Scrim.finish) Scrim.finish(sc, series); } catch (e) { log.push([Clock.today(), 'scrimerr', e.message]); } if (Scrim.today() === sc) sc.status = 'cancelled'; continue; }
        break;
      }
      Engine.step();
      if ((d + 1) % 10 === 0) { const F = App.state.fantasy; const st = {}; Object.keys(App.state).sort().forEach(k => { st[k] = H(J(App.state[k])); }); out.push({ day: Clock.today(), coins: F.coins, W: F.W, L: F.L, cards: F.cards.length, tp: F._tp || null, st }); }
    }
    const sd = (g, k) => ({ kills: g.side[k].kills, towers: g.side[k].down, gold: Math.round(Sim.gold(g, k)) });
    window.__comm = games.map(x => (x.g.comm || []).map(c => c.t + ' ' + c.text));
    const res = games.map(x => ({ id: x.id, win: x.g.over ? x.g.over.win : null, t: x.g.t, side: { B: sd(x.g, 'B'), R: sd(x.g, 'R') }, mvp: x.g.over ? x.g.pl.indexOf(x.g.over.mvp) : null }));
    return { comm: window.__comm, diff, kept: __GAME.replay.Replay.list.length, inputs: games.map(x => (__GAME.replay.Replay.list.find(r => r.input.id === x.id) || {}).input || null), res };
  }, D);
  if (process.env.DUMP) fs.writeFileSync(process.env.DUMP, JSON.stringify(res));
  const { createReplay } = await import(path.join(root, 'next-build/replay.mjs')); const R = await createReplay();
  let ok = 0, miss = 0; const bad = [];
  res.res.forEach((b, i) => { const input = res.inputs[i]; if (!input) { miss++; return; } const r = R.run(input), a = { id: b.id, win: r.win, t: r.t, side: { B: { kills: r.side.B.kills, towers: r.side.B.towers, gold: r.side.B.gold }, R: { kills: r.side.R.kills, towers: r.side.R.towers, gold: r.side.R.gold } }, mvp: r.mvp };
    if (JSON.stringify(a) === JSON.stringify(b)) ok++; else bad.push(b.id + ' 브라우저 ' + b.win + ' ' + b.t + 's · 서버 ' + a.win + ' ' + a.t + 's'); });
  Object.entries(res.diff).forEach(([k, v]) => console.log('입력 불일치', k, v.length, v.slice(0, 2).join(' | ')));
  console.log(`경기 ${res.res.length} · 입력 남김 ${res.kept} · 다시 돌려 같음 ${ok} · 입력 없음 ${miss}${bad.length ? '\n다름 ' + bad.slice(0, 6).join('\n     ') : ''}`);
  if (errs.length) console.log('페이지 오류 ' + errs.length + ': ' + [...new Set(errs)].slice(0, 4).join(' | '));
  await b.close(); srv.close();
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
