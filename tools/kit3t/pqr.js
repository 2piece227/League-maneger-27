// Kit3 테스트: P · Q · R
const { add, ok } = { add: Kit3Test.add.bind(Kit3Test), ok: Kit3Test.ok };
add('Poppy', 'Q 두 번 맞는다 (1초 뒤 같은 자리)', T => { const X = T.arena('Poppy', 'Garen', { dist: 2 }); X.cast('Q'); const d1 = X.dmgTo(); X.run(1.25, { act: false }); ok(X.dmgTo() > d1 * 1.6, `${d1} → ${X.dmgTo()}`); });
add('Poppy', 'E 벽이 없으면 밀기만 · 벽에 박으면 기절', T => {
  const X = T.arena('Poppy', 'Garen', { dist: 2 }); X.cast('E'); ok(!X.has(X.v, 'stun'), '벽 없이 기절'); 
  const Y = T.arena('Poppy', 'Garen', { dist: 2 }); Y.v.pos = [Y.a.pos[0] + 2, Y.a.pos[1]]; const w = Rift.wall; Rift.wall = p => p[0] > Y.v.pos[0] + 1; try { Y.cast('E'); } finally { Rift.wall = w; } ok(Y.has(Y.v, 'stun'), '벽에 박아도 기절 없음'); });
add('Poppy', 'R 짧게: 가까이 띄움 · 멀리 안 날림', T => { const X = T.arena('Poppy', 'Garen', { dist: 1.5, lvl: 11 }); const p0 = [...X.v.pos]; X.cast('R', { mode: 'tap' }); ok(X.has(X.v, 'knockup'), '안 뜸'); ok(Sim.dist(p0, X.v.pos) < 1, '날아감'); });
add('Poppy', 'R 길게: 적 본진 쪽으로 멀리', T => { const X = T.arena('Poppy', 'Garen', { dist: 2, lvl: 11 }); const h = Sim.fountain('R'), d0 = Sim.dist(X.v.pos, h); X.cast('R', { mode: 'full' }); ok(Sim.dist(X.v.pos, h) < d0 - 5, `본진까지 ${d0.toFixed(1)} → ${Sim.dist(X.v.pos, h).toFixed(1)}`); });
add('Poppy', 'W 돌진하는 적만 띄운다', T => { const X = T.arena('Poppy', 'Garen', { dist: 2 }); X.v.dash = X.g.t + 1; X.cast('W'); ok(X.has(X.v, 'knockup'), '돌진 중인데 안 뜸'); const Y = T.arena('Poppy', 'Garen', { dist: 2 }); Y.v.dash = 0; Y.cast('W', { force: 1 }); ok(!Y.has(Y.v, 'knockup'), '걷는 적도 뜸'); });
add('Poppy', '패시브: 방패 평타 추가 피해 (주기마다)', T => { const X = T.arena('Poppy', 'Garen', { dist: 1 }); Kit3.oneHit(X.g, X.a, X.v, X.f, {}, CStats.now(X.a)); const d1 = X.dmgTo(); X.heal(); Kit3.oneHit(X.g, X.a, X.v, X.f, {}, CStats.now(X.a)); ok(d1 > X.dmgTo() * 1.15, `방패 ${d1} · 보통 ${X.dmgTo()}`); });
