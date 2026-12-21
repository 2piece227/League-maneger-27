// 정답지 대조 (Node): node tools/golden/check-node.js [판 수] [--next map,…]
//   --next: 새 구조로 옮긴 모듈을 끼워서 돌린다 (tools/golden/node-engine.js의 NEXT)
//   정답지의 경기 입력만으로 옛 엔진을 Node에서 다시 돌려, 브라우저에서 기록한 결과와 같은지 본다
const G = require(process.env.GOLDEN || './v3-golden.json'), A = process.argv.slice(2), ni = A.indexOf('--next'), next = ni >= 0 ? A.splice(ni, 2)[1].split(',') : [], N = +(A[0] || G.games.length);
(async () => {
  const E = await require('./node-engine').load({ next }); let ok = 0; const bad = [], t0 = Date.now();
  for (const x of G.games.slice(0, N)) {
    const r = E.run(x.input), want = { win: x.win, mvp: x.mvp, t: x.t, side: x.side, pl: x.pl };
    if (JSON.stringify(r) === JSON.stringify(want)) ok++; else bad.push([x.id, r.win + ' ' + r.t + 's', want.win + ' ' + want.t + 's']);
  }
  console.log((next.length ? '새 구조: ' + next.join(', ') + ' · ' : '') + `같음 ${ok}/${N} · ${Math.round((Date.now() - t0) / N)}ms/판` + (bad.length ? '\n다름 ' + bad.slice(0, 8).map(b => b.join(' : ')).join('\n     ') : ''));
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
