// 커리어 진행 정답지 (3.0.0 7단계): node tools/golden/record-career.js [일수=200] [--out 파일] [--check 파일] [--next 이름,…] [--port 5543] [--page next.html]
//   고정 시드로 새 커리어(T1)를 만들고 하루씩 넘긴다. 감독 몫은 정해진 규칙으로 대신한다:
//   답해야 하는 메시지 = 첫 선택지 · 경기날 = 코치에게 맡기기(Season.delegate) · 스크림 = 자동 · LCK컵 드래프트 = AI 규칙
//   10일마다 저장 상태(App.state 항목별 · 팀 · 선수)의 해시를 남긴다. --check: 기록과 비교해 처음 어긋난 날 · 항목을 알려 준다
//   --next: tools/golden/career-next.js의 표대로 옛 파일 대신(또는 뒤에) 새 모듈을 끼운다
//   --page: index.html 대신 열 페이지 (tools/next-build.js가 만든 next.html — 경기 엔진까지 새 구조)
//   --legacy 2022: 레거시 모드(그해 1월 1일 시작)로 돌린다. 기록은 tools/golden/legacy-golden.json (기본 이름)
//   --team id: 맡을 팀 (기본 t1)
//   경기는 v3(Sim.V3 = true): 실제 사이트(라이브 · 베타)와 같다. 로컬은 원래 v2로 돌아서 2026-12-21에 v3로 다시 기록함
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const root = path.resolve(__dirname, '../..'), args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const P = +(opt('--port') || 5543), D = +(args.find(x => /^\d+$/.test(x) && x !== opt('--port') && x !== opt('--legacy')) || 200);
const LEGACY = opt('--legacy'), TEAM = opt('--team') || 't1';
const OUT = opt('--out') || path.join(__dirname, LEGACY ? 'legacy-golden.json' : 'career-golden.json'), CHECK = opt('--check');
const nextNames = (opt('--next') || '').split(',').filter(Boolean);
let swap = {};   // 옛 파일 경로 → 대신 내보낼 내용
if (nextNames.length) swap = require('./career-next.js').build(nextNames, root);
const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (swap[u] != null) { r.writeHead(200, { 'content-type': u === '/' || u.endsWith('.html') ? 'text/html' : 'text/javascript' }); return r.end(swap[u]); }
  const f = path.join(root, u === '/' ? 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(P);
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  // 무작위 · 시각을 처음부터 고정 (커리어 내내: 저장 상태에 시각이 들어가는 곳이 있어서)
  await pg.addInitScript(() => {
    let s = 20261221; window.__seed = v => { s = v; }; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    let now = 1797800000000; const tick = () => (now += 7), D0 = Date; window.Date = class extends D0 { constructor(...a) { super(...(a.length ? a : [tick()])); } static now() { return tick(); } };
    try { localStorage.clear(); } catch (e) {}
  });
  if (LEGACY) await pg.addInitScript(y => { try { sessionStorage.setItem('lm27.legacyDb', y); } catch (e) {} }, LEGACY);
  await pg.route('**/*', r => r.request().url().startsWith('http://localhost:' + P) ? r.continue() : r.abort());
  await pg.goto('http://localhost:' + P + '/' + (opt('--page') || ''), { waitUntil: 'load' }); await pg.waitForTimeout(2500);
  const t0 = Date.now();
  const res = await pg.evaluate(async ([D, TEAM]) => {
    await import('/tools/bench.js'); __seed(20261221); await LMBench.setup(TEAM); App.state.seed = 'golden-career'; delete App.state.impRule;   // 비거주 선수 규정은 끄고 비교한다 (예전 세이브와 같은 길) — 규정은 tools/check-imports.js
    Sim.V3 = true; Sim.V35 = false;   // 실제 사이트(라이브 · 베타)와 같은 v3 경기
    await Promise.all([Events.load(), Results.load()].map(p => p && p.catch ? p.catch(() => null) : p));
    const H = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, '0'); };
    const J = v => { try { return JSON.stringify(v); } catch (e) { return 'ERR'; } };
    const snap = () => {
      const st = {}; Object.keys(App.state).sort().forEach(k => { st[k] = H(J(App.state[k])); });
      const teams = {}; App.db.teams.forEach(t => { teams[t.id] = H(J(t)); });
      return { day: Clock.today(), st, teams, free: H(J(App.db.free || null)) };
    };
    const out = [], log = [];
    for (let d = 0; d < D; d++) {
      let guard = 0;
      while (guard++ < 20) {
        const blk = Inbox.blocking()[0]; if (blk) { Inbox.answer(blk.id, 0); log.push([Clock.today(), 'msg', blk.subject]); continue; }
        if (typeof CupDraft !== 'undefined' && CupDraft.todayLive()) { const Y = Schedule.season(), dd = CupDraft.cur(Y); let t; while ((t = CupDraft.turn(dd))) CupDraft.pick(Y, dd, CupDraft.aiPick(Y, dd, t.by)); log.push([Clock.today(), 'cupdraft']); continue; }
        const m = Season.today(); if (m) { const s = Season.delegate(m); log.push([Clock.today(), 'match', m.id, Season.seriesScore(s)]); continue; }
        const sc = Scrim.today(); if (sc) { try { const series = Scrim.autoPlay(sc); if (Scrim.finish) Scrim.finish(sc, series); } catch (e) { log.push([Clock.today(), 'scrimerr', e.message]); } if (Scrim.today() === sc) sc.status = 'cancelled'; log.push([Clock.today(), 'scrim', sc.id]); continue; }
        break;
      }
      Engine.step();
      if ((d + 1) % 10 === 0 || d === D - 1) out.push(snap());
    }
    return { snaps: out, log, end: Clock.today() };
  }, [D, TEAM]);
  const hash = crypto.createHash('sha256').update(JSON.stringify(res.snaps)).digest('hex').slice(0, 16);
  const sec = ((Date.now() - t0) / 1000).toFixed(0);
  if (CHECK) {
    const g = JSON.parse(fs.readFileSync(CHECK, 'utf8')); let bad = null;
    for (let i = 0; i < g.snaps.length && !bad; i++) {
      const a = g.snaps[i], c = res.snaps[i]; if (!c) { bad = `${a.day}: 기록 없음`; break; }
      const diff = []; ['st', 'teams'].forEach(x => Object.keys({ ...a[x], ...c[x] }).forEach(k => { if (a[x][k] !== c[x][k]) diff.push(x + '.' + k); })); if (a.free !== c.free) diff.push('free');
      if (diff.length) bad = `${a.day}: ${diff.slice(0, 12).join(' · ')}${diff.length > 12 ? ` 외 ${diff.length - 12}` : ''}`;
    }
    console.log(bad ? `커리어 어긋남 — 처음: ${bad}` : `커리어 ${g.snaps.length}개 시점 모두 같음 (${res.end}까지 · ${sec}초)`);
  } else {
    let src = ''; try { src = require('child_process').execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim(); } catch (e) {}
    fs.writeFileSync(OUT, JSON.stringify({ src, days: D, hash, end: res.end, made: new Date().toISOString().slice(0, 10), snaps: res.snaps, log: res.log }));
    console.log(`커리어 ${D}일 기록 (${res.end}까지) · 해시 ${hash} · 경기 ${res.log.filter(x => x[1] === 'match').length} · 메시지 답 ${res.log.filter(x => x[1] === 'msg').length} · ${sec}초 · ${path.relative(root, OUT)}`);
  }
  if (errs.length) console.log('페이지 오류 ' + errs.length + ': ' + [...new Set(errs)].slice(0, 4).join(' | '));
  await b.close(); srv.close();
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
