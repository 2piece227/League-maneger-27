// 비거주 선수(용병) 규정 시험: node tools/check-imports.js [팀 id=t1] [일수=400] [--port 5601] [--off] — 먼저 node tools/next-build.js
//   새 커리어를 빠르게 넘기며(우리 경기는 코치에게 맡김) 주마다 모든 팀 선발의 비거주 선수 수를 센다. 2명을 넘거나 빈자리가 있으면 알린다
//   --off: 규정 없이 (예전 세이브처럼) 같은 표
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '..'), args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const P = +(opt('--port') || 5601), pos = args.filter((x, i) => !x.startsWith('--') && args[i - 1] !== '--port'), TEAM = pos[0] || 't1', D = +(pos[1] || 400), OFF = args.includes('--off');
const MIME = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(P);
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route('**/*', r => r.request().url().startsWith('http://localhost:' + P) ? r.continue() : r.abort());
  await pg.goto(`http://localhost:${P}/next.html`, { waitUntil: 'load' }); await pg.waitForTimeout(2500);
  const R = await pg.evaluate(async ([D, TEAM, OFF]) => {
    await import('/tools/bench.js'); await LMBench.setup(TEAM); App.state.seed = 'imports'; Sim.V3 = false;   // 규정 시험이라 가벼운 경기 엔진으로
    await Promise.all([Events.load(), Results.load()].map(p => p && p.catch ? p.catch(() => null) : p));
    const flag = !!App.state.impRule; if (OFF) delete App.state.impRule;
    const HOME = { LCK: ['South Korea'], LPL: ['China'] }, seen = [], bad = {}, moves = {};
    const audit = d => { const row = {}, mine = App.state.teamId;
      App.db.teams.forEach(t => { const l = Draft.lineup(t), n = __GAME.residency ? __GAME.residency.imports(l, t.league) : l.filter(p => p && HOME[t.league] && !HOME[t.league].includes(p.nation)).length, x = (row[t.league] ||= { n: 0, max: 0, two: 0, ovr: 0 });
        x.n += n; x.max = Math.max(x.max, n); if (n === 2) x.two++; x.ovr += l.reduce((s, p) => s + (p ? p.ovr || 0 : 0), 0) / 5;
        if (n > 2) (bad[`${t.short} 비거주 ${n}명${t.id === mine ? ' (내 팀)' : ''}`] ||= []).push(Clock.today()); if (l.some(p => !p)) (bad[`${t.short} 빈자리${t.id === mine ? ' (내 팀)' : ''}`] ||= []).push(Clock.today()); });
      if (d % 100 === 0 || d === D) seen.push([Clock.today(), Object.entries(row).map(([k, x]) => `${k} ${x.n}명(최대 ${x.max} · 2명 팀 ${x.two} · 평균 OVR ${(x.ovr / App.db.teams.filter(t => t.league === k).length).toFixed(1)})`).join('  ')]); };
    audit(0);
    for (let d = 1; d <= D; d++) {
      for (let g = 0; g < 20; g++) {
        const k = Inbox.blocking()[0]; if (k) { Inbox.answer(k.id, 0); continue; }
        if (typeof CupDraft !== 'undefined' && CupDraft.todayLive()) { const Y = Schedule.season(), dd = CupDraft.cur(Y); let t; while ((t = CupDraft.turn(dd))) CupDraft.pick(Y, dd, CupDraft.aiPick(Y, dd, t.by)); continue; }
        const m = Season.today(); if (m) { Season.delegate(m); continue; }
        const sc = Scrim.today(); if (sc) { sc.status = 'cancelled'; continue; } break;
      }
      Engine.step(); if (d % 7 === 0 || d === D) audit(d);
    }
    return { flag, seen, bad };
  }, [D, TEAM, OFF]);
  console.log(`${TEAM} ${D}일 · 규정 ${OFF ? '끔' : R.flag ? '켬' : '없음(!)'}`); R.seen.forEach(x => console.log(x.join('  ')));
  const B = Object.entries(R.bad); console.log(B.length ? '문제: ' + B.map(([k, v]) => `${k} ${v[0]}부터 ${v.length}번`).join(' · ') : '문제 없음');
  if (errs.length) console.log('페이지 오류: ' + [...new Set(errs)].slice(0, 4).join(' | ')); await b.close(); srv.close();
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
