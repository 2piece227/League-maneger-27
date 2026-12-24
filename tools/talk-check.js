// 중계 문구가 경기 결과에 영향을 주지 않는지: 같은 경기를 중계 켬 · 끔으로 돌려 매 초 무작위를 쓴 횟수가 같은지 본다
//   브라우저 콘솔(next.html): (await import('/tools/talk-check.js')).run(30)  → { same, diff: [[경기, 갈라진 초]] }
//   다르면 중계 쪽에서 g.r()을 쓴 것 → g.tr()로 바꾼다
export async function run(games = 30) {
  if (!window.LMBench) await import('/tools/bench.js');
  await LMBench.setup();
  const R = { same: 0, diff: [] };
  for (let n = 0; n < games; n++) {
    const [B, r] = LMBench.pairs[(n * 7) % LMBench.pairs.length], S = Draft.make({ series: { key: 'talk' + n, bo: 1, games: [] }, teams: { B, R: r } });
    Draft.auto(S);
    const J = JSON.stringify(S), one = off => {
      const g = Sim.create(JSON.parse(J), 1), r0 = g.r, h = []; let c = 0, k = 0;
      g.r = () => { c++; return r0(); };
      Lines.OFF = off; try { while (!g.over && k++ < 4500) { Sim.step(g); h.push(c); } } finally { Lines.OFF = false; }
      return h;
    };
    const a = one(false), b = one(true); let i = 0; while (i < a.length && a[i] === b[i]) i++;
    if (i === a.length && a.length === b.length) R.same++; else R.diff.push([n, i + 1]);
  }
  return R;
}
