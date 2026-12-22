// 엔진 정답지 기록 (3.0.0 구조 개편용): node tools/golden/record.js [판 수=200] [--out 파일] [--port 5541]
//   지금 엔진(v3)으로 고정 시드 경기를 돌려 결과를 JSON으로 남긴다. 새 엔진은 같은 시드로 돌려 이 파일과 똑같아야 한다
//   시드: 밴픽 번호(S.id)를 'gm<번호>:1'로 고정 (평소에는 현재 시각이 섞여 매번 달라진다)
//   대진: LCK 팀끼리 모든 짝을 진영 번갈아. 기록: 밴픽 · 승패 · 시간 · 선수별 K/D/A · 피해 · CS · 골드 · 오브젝트 · 결과 해시
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const root = path.resolve(__dirname, '../..'), args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const N = +(args.find(x => /^\d+$/.test(x) && x !== opt('--port')) || 200), P = +(opt('--port') || 5541), OUT = opt('--out') || path.join(__dirname, 'v3-golden.json');
const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(root, u === '/' ? 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(P);
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  // 페이지 전체의 무작위를 고정: 새 커리어 시드(App.state.seed) · 선수 상태 등이 Math.random · 현재 시각에서 나와 판마다 달라지지 않게
  await pg.addInitScript(() => { let s = 20261221; window.__seed = v => { s = v; }; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await pg.route('**/*', r => r.request().url().startsWith('http://localhost:' + P) ? r.continue() : r.abort());   // 바깥 주소(음악 · 서버)는 막는다
  await pg.goto('http://localhost:' + P + '/', { waitUntil: 'load' }); await pg.waitForTimeout(2500);
  const games = await pg.evaluate(async N => {
    await import('/tools/bench.js'); __seed(20261221); const now0 = Date.now; Date.now = () => 1797800000000; try { await LMBench.setup(); } finally { Date.now = now0; } Sim.V3 = true; Sim.V35 = false; App.state.seed = 'golden';
    const R = v => Math.round(v * 100) / 100, out = [];
    // 경기 입력 (next/src/engine/input.ts의 MatchInput): 옛 Sim.create · traitsIn이 전역에서 읽는 값을 같은 계산으로
    const inputOf = (S, gameNo) => {
      const m0 = Schedule.all && S.series && Schedule.all.find(x => x.id === S.series.key), ev = m0 && Schedule.eventOf(m0);
      const sc = Season.seriesScore(S.series), done = S.series.games.filter(x => x.result).length;
      const sides = {}, players = [];
      ['B', 'R'].forEach(k => {
        const t = Draft.side(S, k), picks = S.picks[k], ins = Draft.insOf(S.tactics[k]);
        let syn = 0; picks.forEach((a, i) => picks.slice(i + 1).forEach(b => { const q = Stats.synergy(a.role, a.c, b.role, b.c); if (q) syn += q.wr - .5; }));
        const pl = (k === S.us ? (S.series || {}).plan : S.us ? (S.series || {}).oppPlan : null) || {};
        const real = [];
        picks.slice().sort((a, b) => G.ROLES.indexOf(a.role) - G.ROLES.indexOf(b.role)).forEach(x => {
          const hit = x.pid && Player.find(x.pid), p = hit ? hit.p : { id: 'x' + x.role, name: '공석', ovr: 55 }, boost = ((S.series && S.series.boost) || {})[p.id] || 0, ms = Draft.mast(p, x.c);
          const ids = Traits.cfg ? Traits.of(p.id).map(t => t.id) : [], fx = {}, traitFx = {}; ids.forEach(id => { Object.assign(fx, Traits.byId[id].fx); traitFx[id] = Traits.byId[id].fx || {}; });
          if (hit) real.push(p);
          players.push({ side: k, role: x.role, c: x.c, pid: hit ? p.id : null, name: p.name, ovr: (p.ovr || 60) + boost + (hit ? Cond.ovr(p) : 0), attributes: p.attributes || {}, traits: ids, traitFx,
            mainTop3: fx.mainOvr ? Mastery.pool(p.id).slice().sort((a, b) => b.g - a.g).slice(0, 3).map(e => e.c) : [], mastTop4: hit ? Mastery.pool(p.id).slice().sort((a, b) => b.m - a.m).slice(0, 4).map(e => e.c) : [], cond: hit ? Cond.of(p.id) : 0, m: ms.m, sig: !!ms.sig,
            patch: typeof Patch !== 'undefined' ? (Patch.pow ? Patch.pow(x.c, x.role) : Patch.adj(x.c)) : 0, meta: Draft.meta(x.c), roleTac: ((S.tactics[k] || {}).roles || {})[x.role] });
        });
        sides[k] = { team: { id: t.id, name: t.name, short: t.short, league: t.league }, coach: Coach.tacticFor(t, S.series && S.series.key, S.series && S.series.bo), coachTraits: [...Coach.team(t).traits],
          fit: Draft.fitTotal(S, k) || 50, picks: picks.map(x => x.c), syn, tac: (S.tactics[k] || {}).team || 'bal', ins, focus: ins.focus !== 'none' ? ins.focus : pl.focus || null, comp: Style.comp(picks.map(x => x.c)), condTeam: Cond.team(t, real) };
      });
      const rv = typeof Rivalry !== 'undefined' && Rivalry.of(sides.B.team.id, sides.R.team.id);
      return { id: S.id, gameNo, big: !!ev && (ev.kind === 'playoffs' || ev.kind === 'intl'), decider: (S.series.bo || 1) === 5 && done === 4 && Object.values(sc).every(v => v === 2),
        rivalry: rv ? { name: rv.name, desc: rv.desc, score: rv.score } : null, patchData: JSON.parse(JSON.stringify(Patch.st().data || {})), bans: { B: (S.bans.B || []).slice(), R: (S.bans.R || []).slice() }, sides, players };
    };
    for (let i = 0; i < N; i++) {
      const [a, b] = LMBench.pairs[Math.floor(i / 2) % LMBench.pairs.length], key = 'gm' + i;
      const S = Draft.make({ series: { key, bo: 1, games: [] }, teams: { B: i % 2 ? b : a, R: i % 2 ? a : b } }); S.id = key + ':1'; Draft.auto(S);
      const input = inputOf(S, 1);
      const g = Sim.create(S, 1);
      // 입력이 옛 Sim.create가 실제로 쓴 값과 같은지 (다르면 기록을 멈춘다)
      const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`입력 불일치 ${S.id} ${what}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };
      ['B', 'R'].forEach(k => { const I = input.sides[k], s = g.side[k]; eq(I.coach, s.coach, k + '.coach'); eq(I.syn, s.syn, k + '.syn'); eq(I.fit, s.fit, k + '.fit'); eq(I.tac, s.tac, k + '.tac'); eq(I.focus, s.focus, k + '.focus'); eq(I.comp, s.comp, k + '.comp'); eq(I.ins, s.ins, k + '.ins'); eq(I.picks, S.picks[k].map(x => x.c), k + '.picks');
        eq(I.condTeam + Math.max(0, ...input.players.filter(p => p.side === k).map(p => g.pl.find(q => q.side === k && q.role === p.role).fx.teamPow || 0)), s.team, k + '.team'); });
      input.players.forEach((I, i) => { const p = g.pl[i]; eq([I.side, I.role, I.c, I.m, I.sig, I.patch, I.meta, I.roleTac, I.traits], [p.side, p.role, p.c, p.m, !!p.sig, p.patch, p.meta, p.tac, p.traits], 'pl' + i); });
      let c = 0; while (!g.over && c++ < 4000) Sim.step(g);
      const sd = k => ({ kills: g.side[k].kills, drag: g.side[k].drag.length, baron: g.side[k].baron, herald: g.side[k].herald, towers: g.side[k].down, gold: Math.round(Sim.gold(g, k)) });
      out.push({ input, id: S.id, teams: S.teams, bans: S.bans, picks: S.picks.B.concat(S.picks.R).map(x => x.c), win: g.over ? g.over.win : null, mvp: g.over ? g.pl.indexOf(g.over.mvp) : null, t: g.t,
        side: { B: sd('B'), R: sd('R') }, pl: g.pl.map(p => [p.c, p.role, p.k, p.d, p.a, R(p.cs || 0), Math.round(p.dmg || 0), Math.round(p.gold || 0)]) });
    }
    return out;
  }, N);
  const hash = crypto.createHash('sha256').update(JSON.stringify(games)).digest('hex').slice(0, 16);
  let src = ''; try { src = require('child_process').execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim(); } catch (e) {}
  fs.writeFileSync(OUT, JSON.stringify({ engine: 'v3', src, n: games.length, hash, made: new Date().toISOString().slice(0, 10), games }));
  const stuck = games.filter(x => !x.win).map(x => x.id); if (stuck.length) console.log('4000초 안에 안 끝난 경기: ' + stuck.join(', '));
  console.log(`${games.length}판 기록 · 해시 ${hash} · ${path.relative(root, OUT)}` + (errs.length ? ' · 페이지 오류 ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); srv.close();
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
