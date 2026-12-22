const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
// 판타지 정답지 (3.0.0 9단계): node tools/golden/record-fantasy.js [일수=200] [--page next.html] [--check 파일] [--out 파일] [--port 5550]
//   고정 시드로 판타지(KT · 고정 스타터 카드)를 시작해 하루씩 넘긴다 (경기 = 코치에게 맡기기). 10일마다 상태 해시 · 코인 · 승패를 남긴다
//   창단은 원래 서버(fz_found)를 거치지만 여기서는 스타터 칸을 직접 채우고 Fantasy.begin()을 부른다 (서버 연결 없음)
//   끝에 조작 감지 확인: 게임 밖(평가 코드)에서 코인을 바꾸면 값이 그대로이고 tamper_coins 표시가 남아야 한다
const root = path.resolve(__dirname, '../..'), args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const PAGE = opt('--page') || 'index.html', P = +(opt('--port') || 5550), D = +(args.find(x => /^\d+$/.test(x) && x !== opt('--port')) || 200);
const OUT = opt('--out') || path.join(__dirname, 'fantasy-golden.json'), CHECK = opt('--check');
const MIME = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(P);
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 390, height: 844 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(() => {
    let s = 20261221; window.__seed = v => { s = v; }; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const now = 1797800000000, tick = () => now, D0 = Date;   // 시계는 멈춰 둔다: 부를 때마다 흐르면 화면 코드가 시계를 몇 번 보느냐에 따라 경기까지 달라진다
    window.Date = class extends D0 { constructor(...a) { super(...(a.length ? a : [tick()])); } static now() { return tick(); } };
    try { localStorage.clear(); } catch (e) {}
  });
  await pg.route('**/*', r => r.request().url().startsWith('http://localhost:' + P) ? r.continue() : r.abort());
  await pg.goto('http://localhost:' + P + '/' + PAGE, { waitUntil: 'load' }); await pg.waitForTimeout(2500);
  const res = await pg.evaluate(async D => {
    __seed(20261221); Sim.V3 = true; Sim.V35 = false;
    await Packs.load(); if (typeof Traits !== 'undefined') await Traits.load();
    await Promise.all([Events.load(), Results.load()].map(p => p && p.catch ? p.catch(() => null) : p));
    const Pl = Packs.pool(), by = (L, f) => L.filter(f).sort((a, b) => (a.id > b.id ? 1 : -1));
    const slots = {}; Fantasy.ROLES.forEach(r => { slots[r] = by(Pl.live, c => c.role === r && (c.ovr || 0) >= 88)[0] || by(Pl.live, c => c.role === r)[0]; });
    Fantasy.S = { step: 2, lg: 'LCK', team: 'kt-rolster', slots, staff: by(Pl.staff, () => true).slice(0, 3), lucky: 'MID' };
    const inp = document.createElement('input'); inp.id = 'fz-mname'; inp.value = '테스트감독'; document.body.appendChild(inp);
    Fantasy.ov = document.createElement('div'); Fantasy.begin(); inp.remove();
    const H = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, '0'); };
    const J = v => { try { return JSON.stringify(v); } catch (e) { return 'ERR'; } };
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
    // 조작 감지: 게임 밖(이 평가 코드)에서 코인을 바꾸면 받아들이지 않고 표시
    const F = App.state.fantasy, c0 = F.coins; F.coins = c0 + 999999;
    const tamper = { kept: F.coins === c0, tp: F._tp || null };
    return { out, log: log.length, matches: log.filter(x => x[1] === 'match').length, tamper };
  }, D);
  const tam = res.tamper.kept && res.tamper.tp === 'tamper_coins' ? '조작 감지 정상' : '조작 감지 이상 ' + JSON.stringify(res.tamper);
  if (CHECK) {
    const g = JSON.parse(fs.readFileSync(CHECK, 'utf8')); let bad = null;
    for (let i = 0; i < g.out.length && !bad; i++) {
      const a = g.out[i], c = res.out[i]; if (!c) { bad = `${a.day}: 기록 없음`; break; }
      const diff = ['coins', 'W', 'L', 'cards', 'tp'].filter(k => a[k] !== c[k]); Object.keys({ ...(a.st || {}), ...(c.st || {}) }).forEach(k => { if ((a.st || {})[k] !== (c.st || {})[k]) diff.push('st.' + k); });
      if (diff.length) bad = `${a.day}: ${diff.slice(0, 12).join(' · ')}`;
    }
    console.log(bad ? `판타지 어긋남 — 처음: ${bad}` : `판타지 ${g.out.length}개 시점 모두 같음 (경기 ${res.matches} · ${tam})`);
  } else {
    fs.writeFileSync(OUT, JSON.stringify({ days: D, made: new Date().toISOString().slice(0, 10), ...res }));
    console.log(`판타지 ${D}일 기록 · 경기 ${res.matches} · 코인 ${res.out[res.out.length - 1].coins} · ${tam} · ${path.relative(root, OUT)}`);
  }
  if (errs.length) console.log('페이지 오류 ' + errs.length + ': ' + [...new Set(errs)].slice(0, 4).join(' | '));
  await b.close(); srv.close();
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
