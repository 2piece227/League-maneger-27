// Kit3 테스트: B · C · D · E
const { add, ok } = { add: Kit3Test.add.bind(Kit3Test), ok: Kit3Test.ok };
const hit = (X, n = 1) => { for (let i = 0; i < n; i++) Kit3.oneHit(X.g, X.a, X.v, X.f, {}, CStats.now(X.a)); };
add('Darius', '평타마다 출혈 중첩 (최대 5)', T => { const X = T.arena('Darius', 'Garen', { dist: 1 }); hit(X, 3); ok(Kit3.mark(X.v, 'bleed', X.a) === 3, '3타 ' + Kit3.mark(X.v, 'bleed', X.a)); hit(X, 4); ok(Kit3.mark(X.v, 'bleed', X.a) === 5, '7타 ' + Kit3.mark(X.v, 'bleed', X.a)); });
add('Darius', '5중첩이면 녹서스의 힘 (공격력)', T => { const X = T.arena('Darius', 'Garen', { dist: 1 }); const ad0 = Kit3.stat(X.a).ad; hit(X, 5); ok(Kit3.stat(X.a).ad > ad0 + 50, `${ad0} → ${Kit3.stat(X.a).ad}`); });
add('Darius', 'Q 칼날은 출혈 · 자루는 35%', T => { const X = T.arena('Darius', 'Garen', { dist: 2.5 }); X.cast('Q'); const far = X.dmgTo(); ok(Kit3.mark(X.v, 'bleed', X.a) === 1, '칼날 출혈 없음'); const Y = T.arena('Darius', 'Garen', { dist: .8 }); Y.cast('Q'); ok(Y.dmgTo() < far * .5 && !Kit3.mark(Y.v, 'bleed', Y.a), `자루 ${Y.dmgTo()} 칼날 ${far}`); });
add('Darius', 'E 끌어당김', T => { const X = T.arena('Darius', 'Garen', { dist: 3.2 }); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('E'); ok(Sim.dist(X.a.pos, X.v.pos) < d0 - 1.5, `${d0} → ${Sim.dist(X.a.pos, X.v.pos)}`); });
add('Darius', 'R 출혈 5중첩이면 2배 · 처치하면 초기화', T => {
  const X = T.arena('Darius', 'Garen', { dist: 2, lvl: 11 }); X.cast('R'); const d0 = X.dmgTo();
  const Y = T.arena('Darius', 'Garen', { dist: 2, lvl: 11 }); hit(Y, 5); Y.heal(); Kit3.add(Y.g, Y.a, 'x', 0, .01, Y.a); Y.v.dots = []; Y.cast('R'); ok(Y.dmgTo() > d0 * 1.8, `0중첩 ${d0} · 5중첩 ${Y.dmgTo()}`);
  const Z = T.arena('Darius', 'Garen', { dist: 2, lvl: 11, hp: { foe: .1 } }); Z.cast('R'); ok(Z.v.dead && !(Z.a.cd2.R > Z.g.tt + .5), '처치 후 쿨 ' + (Z.a.cd2.R - Z.g.tt)); });
add('Darius', 'W 다음 평타 강화 + 둔화', T => { const X = T.arena('Darius', 'Garen', { dist: 1 }); X.cast('W'); hit(X); ok(X.has(X.v, 'ms'), '둔화 없음'); });
