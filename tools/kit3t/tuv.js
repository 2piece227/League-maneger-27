// Kit3 테스트: T · U · V
const { add, ok } = { add: Kit3Test.add.bind(Kit3Test), ok: Kit3Test.ok };
const hit = (X, n = 1, v = X.v) => { for (let i = 0; i < n; i++) Kit3.oneHit(X.g, X.a, v, X.f, {}, CStats.now(X.a)); };
const lost = q => Math.round((1 - q.hp) * CStats.now(q).maxHP);
const tick = X => { X.g.t += 1; X.g.tt = X.g.t; Sim.T = X.g.t; X.g.pl.forEach(p => { if (!p.dead) for (const fn of Sim3.H.tick) fn(X.g, p); }); };
// 맵에서 자리 찾기: 벽 바로 옆(벽 아님) · 둘레 3칸에 벽이 없는 곳
const spots = (g, near) => { const out = []; for (let x = 8; x < 92; x += .7) for (let y = 8; y < 92; y += .7) { const p = [x, y]; if (Kit3.isWall(g, p) || Kit3.inBush(p)) continue; if (near ? Kit3.wallNear(g, p, 1.3) : !Kit3.wallNear(g, p, 3)) out.push(p); } return out; };

// 탐 켄치
add('TahmKench', 'Q: 미식가 3중첩이면 기절 · 없으면 둔화만', T => {
  const X = T.arena('TahmKench', 'Jinx', { dist: 3 }); X.cast('Q'); ok(!X.has(X.v, 'stun') && X.has(X.v, 'ms'), '중첩 없이 기절');
  const Y = T.arena('TahmKench', 'Jinx', { dist: 1.5 }); hit(Y, 3); Y.cast('Q'); ok(Y.has(Y.v, 'stun'), '3중첩인데 기절 없음'); ok(!Kit3.mark(Y.v, 'taste', Y.a), '중첩 안 지워짐'); });
add('TahmKench', 'R(적): 3중첩일 때만 · 삼키면 제압 + 대상 지정 불가 → 2.5초 뒤 뱉으며 피해', T => {
  const X = T.arena('TahmKench', 'Jinx', { dist: 1.5, lvl: 11 }); ok(!Kit3.hitsOf(X.a, X.sk('R', { mode: 'foe' }), X.v.pos, X.v, X.V).length, '중첩 없이 삼킴');
  hit(X, 3); X.heal(); X.cast('R', { mode: 'foe' }); ok(X.has(X.v, 'suppress') && X.has(X.v, 'untarget'), '제압 · 지정 불가 없음'); const d0 = X.dmgTo(); X.run(2.75, { act: false }); ok(X.dmgTo() > d0 + 100, `뱉기 피해 ${d0} → ${X.dmgTo()}`); });
add('TahmKench', 'R(아군): 삼켜 보호막', T => { const X = T.arena('TahmKench', 'Zed', { dist: 3, lvl: 11, allies: ['Jinx'] }); X.cast('R', { mode: 'ally', ally: X.A[1] }); ok(X.A[1].sh && X.A[1].sh.v > .2 && X.has(X.A[1], 'untarget'), '아군 보호 없음'); });
add('TahmKench', 'E: 받은 피해 일부가 회색 체력 → 보호막', T => { const X = T.arena('TahmKench', 'Garen', { dist: 1.5 }); Sim3.deal(X.g, X.v, X.a, .3, X.f, { tag: 'auto' }); const gr = Kit3.st(X.a).grey; ok(gr > .03, '회색 체력 ' + gr); X.cast('E'); ok(X.a.sh && Math.abs(X.a.sh.v - gr) < 1e-6 && !Kit3.st(X.a).grey, '보호막 안 됨'); });
add('TahmKench', 'W: 1.35초 뒤 지점에 떨어져 띄움', T => { const X = T.arena('TahmKench', 'Jinx', { dist: 5 }); X.cast('W'); ok(!X.has(X.v, 'knockup'), '바로 띄움'); X.run(1.5, { act: false }); ok(X.has(X.v, 'knockup') && Sim.dist(X.a.pos, X.v.pos) < 1.5, '착지 안 함'); });

// 탈리야
add('Taliyah', 'Q: 쓴 자리가 가공된 땅 → 그 위에서는 큰 바위(둔화)', T => {
  const X = T.arena('Taliyah', 'Garen', { dist: 4 }); ok(X.ready('Q', { mode: 'shard' }) && !X.ready('Q', { mode: 'rock' }), '처음부터 바위'); X.cast('Q', { mode: 'shard' }); X.reset();
  ok(X.ready('Q', { mode: 'rock' }) && !X.ready('Q', { mode: 'shard' }), '땅 위인데 바위 아님'); X.cast('Q', { mode: 'rock' }); ok(X.has(X.v, 'ms'), '바위 둔화 없음'); });
add('Taliyah', 'E 바위 지대 위로 W로 밀면 기절', T => { const X = T.arena('Taliyah', 'Garen', { dist: 4 }); X.cast('W', { force: 1 }); X.run(1, { act: false }); ok(!X.has(X.v, 'stun'), 'E 없이 기절');
  const Y = T.arena('Taliyah', 'Garen', { dist: 4 }); Y.cast('E'); Y.cast('W'); Y.run(1, { act: false }); ok(Y.has(Y.v, 'stun'), 'E 위 W 기절 없음'); });
add('Taliyah', '바위 타기: 싸움 밖 · 지형 근처에서만 이속', T => { const X = T.arena('Taliyah', 'Garen', { dist: 4 }); X.g.fights = []; const P = Kit3.S.Taliyah.P;
  X.a.pos = spots(X.g, false)[0]; P.tick(X.g, X.a); ok(!X.has(X.a, 'ms'), '벌판에서 이속'); X.a.pos = spots(X.g, true)[0]; P.tick(X.g, X.a); ok(X.has(X.a, 'ms'), '벽 옆인데 이속 없음'); });
add('Taliyah', 'R: 싸움 안에서도 벽으로 가른다 · 벽 효과', T => { const X = T.arena('Taliyah', 'Garen', { dist: 4, lvl: 11 }); ok(X.ready('R'), 'R 못 씀'); X.cast('R'); ok((X.g.k3w || []).length === 1, '벽 없음'); });

// 탈론
add('Talon', '상처 3중첩 대상에게 평타 → 출혈', T => { const X = T.arena('Talon', 'Garen', { dist: 1 }); X.cast('W'); X.reset(); X.cast('Q'); ok(Kit3.mark(X.v, 'wound', X.a) === 2, '중첩 ' + Kit3.mark(X.v, 'wound', X.a)); X.run(1, { act: false }); ok(Kit3.mark(X.v, 'wound', X.a) === 3, 'W 돌아올 때 중첩 없음'); hit(X); ok((X.v.dots || []).some(d => d.id === 'talP'), '출혈 없음'); });
add('Talon', 'W 갔다가 돌아오며 한 번 더 + 둔화', T => { const X = T.arena('Talon', 'Garen', { dist: 3 }); X.cast('W'); const d1 = X.dmgTo(); ok(!X.has(X.v, 'ms'), '나갈 때 둔화'); X.run(1, { act: false }); ok(X.dmgTo() > d1 * 1.6 && X.has(X.v, 'ms'), `돌아옴 ${d1} → ${X.dmgTo()}`); });
add('Talon', 'Q 근접이면 치명타 · 처치하면 쿨 절반', T => {
  const X = T.arena('Talon', 'Garen', { dist: 3.8 }); X.cast('Q'); const far = X.dmgTo(); const Y = T.arena('Talon', 'Garen', { dist: 3.5 }); Y.v.pos[0] = Y.a.pos[0] + 4.6; Y.cast('Q'); ok(X.dmgTo() > Y.dmgTo() * 1.5, `근접 ${far} 멀리 ${Y.dmgTo()}`);
  const Z = T.arena('Talon', 'Garen', { dist: 3, hp: { foe: .05 } }); Z.cast('Q'); const full = Kit3.cdOf(Z.a, Z.sk('Q')); ok(Z.v.dead && Z.a.cd2.Q - Z.g.tt < full * .6, '처치 후 쿨 ' + (Z.a.cd2.Q - Z.g.tt)); });
add('Talon', 'E: 바로 옆 지형만 넘는다 · 같은 지형은 한동안 못 넘음', T => {
  const X = T.arena('Talon', 'Garen', { dist: 2, hp: { me: .2 } }), E = X.sk('E').k3, put = p => { X.a.pos = [...p]; X.v.pos = [p[0] + 1, p[1] + 1]; };
  put(spots(X.g, false)[0]); ok(!E.when(X.g, X.f, X.a, X.V, X.A), '벌판에서 넘기');
  const at = spots(X.g, true).find(p => { put(p); return E.when(X.g, X.f, X.a, X.V, X.A); }); ok(at, '넘을 벽 자리 없음'); put(at);
  const w = E.when(X.g, X.f, X.a, X.V, X.A); X.cast('E', { to: w.to }); ok(Sim.dist(X.a.pos, at) > 1 && !Kit3.isWall(X.g, X.a.pos), '안 넘음 ' + X.a.pos);
  X.reset(); put(at); const w2 = E.when(X.g, X.f, X.a, X.V, X.A); ok(!w2 || Sim.dist(w2.to, w.to) > 2, '같은 벽을 바로 또 넘음'); });
add('Talon', 'R: 은신(대상 지정 불가) · 칼날이 돌아오며 두 번', T => { const X = T.arena('Talon', 'Garen', { dist: 2, lvl: 11 }); X.cast('R'); ok(X.has(X.a, 'untarget'), '은신 없음'); const d1 = X.dmgTo(); X.run(1.5, { act: false }); ok(X.dmgTo() > d1 * 1.7, `${d1} → ${X.dmgTo()}`); });

// 타릭
add('Taric', 'E: 1초 뒤 기절', T => { const X = T.arena('Taric', 'Garen', { dist: 3 }); X.cast('E'); ok(!X.has(X.v, 'stun'), '바로 기절'); X.run(1, { act: false }); ok(X.has(X.v, 'stun') && X.dmgTo() > 0, '1초 뒤 기절 없음'); });
add('Taric', 'W로 연결한 아군 쪽에서도 E가 나간다', T => {
  const X = T.arena('Taric', 'Garen', { dist: 3, allies: ['Jinx'] }); const j = X.A[1]; j.pos = [X.a.pos[0], X.a.pos[1] + 7]; X.v.pos = [j.pos[0] + 2.5, j.pos[1]];
  X.cast('W', { ally: j }); ok(Kit3.st(X.a).bound === j && j.sh && X.a.sh, '연결 · 보호막 없음'); X.reset(); X.cast('E', { force: 1 }); X.run(1, { act: false }); ok(X.has(X.v, 'stun'), '아군 쪽 기절 없음'); });
add('Taric', 'R: 2.5초 뒤 나 · 주변 아군 무적', T => { const X = T.arena('Taric', 'Garen', { dist: 3, lvl: 11, allies: ['Jinx'] }); X.cast('R'); ok(!X.has(X.a, 'invuln'), '바로 무적'); X.run(2.5, { act: false }); ok(X.has(X.a, 'invuln') && X.has(X.A[1], 'invuln'), '무적 없음'); });
add('Taric', '허세: 스킬 뒤 평타 2번 추가 피해 + 기본 스킬 쿨 감소', T => { const X = T.arena('Taric', 'Garen', { dist: 1 }); hit(X); const d0 = X.dmgTo(); X.heal(); X.cast('E', { force: 1 }); const c0 = X.a.cd2.E; X.heal(); hit(X); ok(X.dmgTo() > d0 * 1.3 && X.a.cd2.E < c0 - .9, `평타 ${d0} → ${X.dmgTo()} 쿨 ${(c0 - X.a.cd2.E).toFixed(2)}`); });

// 티모
add('Teemo', 'Q 실명: 평타 못 함', T => { const X = T.arena('Teemo', 'Jinx', { dist: 3 }); X.cast('Q'); ok(X.has(X.v, 'blind') && !Kit3.canAct(X.v, X.g.tt, 'atk') && Kit3.canAct(X.v, X.g.tt, 'sk'), '실명 아님'); });
add('Teemo', 'E: 평타에 추가 피해 + 4초 독', T => { const X = T.arena('Teemo', 'Garen', { dist: 3 }); hit(X); ok((X.v.dots || []).some(d => d.id === 'teemoE'), '독 없음'); });
add('Teemo', '게릴라전: 1.5초 가만히 → 은신 · 평타로 깨면 기습 공속', T => { const X = T.arena('Teemo', 'Garen', { dist: 5 }); X.g.fights = []; const P = Kit3.S.Teemo.P;
  P.tick(X.g, X.a); X.g.tt += 1; P.tick(X.g, X.a); ok(!X.has(X.a, 'untarget'), '1초 만에 은신'); X.g.tt += 1; P.tick(X.g, X.a); ok(X.has(X.a, 'untarget') && !X.has(X.a, 'as'), '은신 없음');
  hit(X); ok(!X.has(X.a, 'untarget') && X.has(X.a, 'as'), '깨도 기습 없음');
  const Y = T.arena('Teemo', 'Garen', { dist: 5 }); Y.g.fights = []; Kit3.S.Teemo.P.tick(Y.g, Y.a); for (let i = 0; i < 3; i++) { Y.g.tt += 1; Y.a.pos = [Y.a.pos[0] + .5, Y.a.pos[1]]; Kit3.S.Teemo.P.tick(Y.g, Y.a); } ok(!Y.has(Y.a, 'untarget'), '움직이는데 은신'); });
add('Teemo', 'R 버섯: 밟으면 독 + 둔화 · 충전 3개', T => {
  const X = T.arena('Teemo', 'Garen', { dist: 3, lvl: 6 }); X.cast('R', { to: [...X.v.pos] }); ok(!X.has(X.v, 'ms'), '무장 전에 터짐'); X.run(1, { act: false }); ok(X.has(X.v, 'ms') && (X.v.dots || []).some(d => d.id === 'teemoR'), '안 터짐');
  X.run(.5, { act: false }); X.cast('R', { to: [70, 70] }); X.run(.5, { act: false }); X.cast('R', { to: [72, 70] }); X.run(.5, { act: false }); ok(!X.ready('R'), '네 번째도 바로'); });

// 쓰레쉬
add('Thresh', 'Q: 맞히면 기절 + 끌어옴 → 다시 쓰면 날아감', T => { const X = T.arena('Thresh', 'Jinx', { dist: 6 }); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('Q', { stage: 0 }); ok(X.has(X.v, 'stun'), '기절 없음'); X.run(.75, { act: false }); ok(Sim.dist(X.a.pos, X.v.pos) < d0 - 1, '안 끌림');
  X.cast('Q', { stage: 1, force: 1 }); ok(Sim.dist(X.a.pos, X.v.pos) < 1.2, '안 날아감'); });
add('Thresh', 'R 사형장: 처음 부순 적만 피해 · 모두 둔화', T => { const X = T.arena('Thresh', 'Garen', { dist: 1.5, lvl: 11, foes: ['Jinx'] }); X.V[1].pos = [X.a.pos[0] - 1.5, X.a.pos[1]]; X.cast('R', { to: [...X.a.pos] }); X.run(1, { act: false });
  ok(X.V.every(q => X.has(q, 'ms')), '둔화 없음'); ok(X.V.filter(q => lost(q) > 0).length === 1, '피해 대상 ' + X.V.map(lost)); });
add('Thresh', '영혼: 근처에서 죽은 적 미니언 3분의 1 · 적 챔피언 1', T => { const X = T.arena('Thresh', 'Garen', { dist: 3 }); const s0 = Kit3.stk(X.a, 'soul'), w = { s: .5, n: 6, p: [X.a.pos[0] + 2, X.a.pos[1]] };
  X.g.wv.mid.R.push(w); tick(X); w.n = 0; tick(X); ok(Kit3.stk(X.a, 'soul') - s0 === 2, '미니언 6 → 영혼 ' + (Kit3.stk(X.a, 'soul') - s0));
  const far = { s: .5, n: 6, p: [X.a.pos[0] + 30, X.a.pos[1]] }; X.g.wv.mid.R.push(far); tick(X); far.n = 0; tick(X); ok(Kit3.stk(X.a, 'soul') - s0 === 2, '먼 미니언도 영혼');
  Kit3.S.Thresh.P.kill(X.g, X.a, X.v, true); ok(Kit3.stk(X.a, 'soul') - s0 === 3, '챔피언 영혼 없음'); X.g.t += 600; tick(X); ok(Kit3.stk(X.a, 'soul') - s0 === 3, '시간만으로 영혼'); });
add('Thresh', 'W 랜턴: 나와 아군 보호막 · E 패시브 평타 추가 피해', T => { const X = T.arena('Thresh', 'Zed', { dist: 2, allies: ['Jinx'] }); X.cast('W', { ally: X.A[1] }); ok(X.A[1].sh && X.a.sh, '보호막 없음');
  const Y = T.arena('Thresh', 'Zed', { dist: 1 }); Y.g.tt += 10; hit(Y); const d1 = Y.dmgTo(); Y.heal(); hit(Y); ok(d1 > Y.dmgTo() * 1.3, `쉬다 친 ${d1} · 바로 ${Y.dmgTo()}`); });

// 트리스타나
add('Tristana', 'E 폭탄: 평타마다 중첩, 4중첩이면 바로 터지고 W 초기화', T => { const X = T.arena('Tristana', 'Garen', { dist: 3 }); X.cast('E'); ok(!X.dmgTo(), 'E 바로 피해'); X.a.cd2.W = X.g.tt + 10; hit(X, 3); const d3 = X.dmgTo(); ok(Kit3.st(X.v).tb, '폭탄 없음'); hit(X);
  ok(!Kit3.st(X.v).tb && X.dmgTo() - d3 > d3 * .6 && !(X.a.cd2.W > X.g.tt), `터짐 ${d3} → ${X.dmgTo()} W ${X.a.cd2.W - X.g.tt}`); });
add('Tristana', 'E 폭탄: 4초 뒤 저절로 터짐', T => { const X = T.arena('Tristana', 'Garen', { dist: 3 }); X.cast('E'); X.run(4, { act: false }); ok(X.dmgTo() > 0 && !Kit3.st(X.v).tb, '안 터짐'); });
add('Tristana', 'R: 멀리 밀치고 기절', T => { const X = T.arena('Tristana', 'Zed', { dist: 2, lvl: 11 }); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('R'); ok(Sim.dist(X.a.pos, X.v.pos) > d0 + 3 && X.has(X.v, 'stun'), `${d0} → ${Sim.dist(X.a.pos, X.v.pos)}`); });
add('Tristana', '패시브: 레벨이 오르면 사거리', T => { const X = T.arena('Tristana', 'Garen', { dist: 3, lvl: 1 }); Kit3.S.Tristana.P.tick(X.g, X.a); const r1 = X.a.rng; X.a.lvl = 18; Kit3.S.Tristana.P.tick(X.g, X.a); ok(Math.abs(X.a.rng - r1 - 1) < .01, `${r1} → ${X.a.rng}`); });

// 트런들
add('Trundle', 'R: 절반은 바로, 나머지는 4초 동안 · 방어력 · 마저 훔치기 · 회복', T => { const X = T.arena('Trundle', 'Ornn', { dist: 2, lvl: 11, hp: { me: .5 } }); X.cast('R'); const d1 = X.dmgTo(), h1 = X.a.hp;
  ok(Kit3.sum(X.v, 'armF', X.g.tt) < 0 && Kit3.sum(X.a, 'armF', X.g.tt) > 0 && h1 > .5, '훔치기 · 회복 없음'); X.run(4.25, { act: false }); ok(X.dmgTo() > d1 * 1.7 && X.a.hp > h1, `${d1} → ${X.dmgTo()}`); });
add('Trundle', 'Q: 다음 평타 강화 + 공격력 훔치기', T => { const X = T.arena('Trundle', 'Garen', { dist: 1 }); X.cast('Q'); hit(X); ok(Kit3.sum(X.a, 'adF', X.g.tt) > 0 && Kit3.sum(X.v, 'adF', X.g.tt) < 0, '공격력 훔치기 없음'); });
add('Trundle', 'W 안에서는 받는 회복 25% 증가 (패시브 회복)', T => { const X = T.arena('Trundle', 'Garen', { dist: 3, hp: { me: .3 } }); Kit3.S.Trundle.P.kill(X.g, X.a, X.v); const h0 = X.a.hp - .3;
  X.a.hp = .3; X.cast('W', { to: [...X.a.pos] }); X.run(.5, { act: false }); X.a.hp = .3; Kit3.S.Trundle.P.kill(X.g, X.a, X.v); ok(Math.abs((X.a.hp - .3) / h0 - 1.25) < .02, `${h0} → ${X.a.hp - .3}`); });
add('Trundle', 'E 기둥: 지형이 되어 막는다', T => { const X = T.arena('Trundle', 'Garen', { dist: 4 }); X.cast('E'); ok((X.g.k3w || []).length === 1 && Kit3.blocked(X.g, X.g.k3w[0].at), '기둥 없음'); ok(X.has(X.v, 'ms'), '둔화 없음'); });

// 트린다미어
add('Tryndamere', 'R: 5초 동안 죽지 않는다', T => { const X = T.arena('Tryndamere', 'Garen', { dist: 1, lvl: 11 }); X.cast('R'); Sim3.deal(X.g, X.v, X.a, 5, X.f, { tag: 'auto' }); ok(!X.a.dead && X.a.hp > 0, '죽음'); });
add('Tryndamere', 'R: 기절 중에도 죽을 피해를 받으면 켠다', T => { const X = T.arena('Tryndamere', 'Garen', { dist: 1, lvl: 11 }); Kit3.add(X.g, X.a, 'stun', 1, 2, X.v); Sim3.deal(X.g, X.v, X.a, 5, X.f, { tag: 'auto' }); ok(!X.a.dead && X.a.cd2.R > X.g.tt && Kit3.st(X.a).res >= 50, '죽음 · 궁 안 켜짐'); });
add('Tryndamere', 'Q: 분노를 모두 써서 회복 (분노가 많을수록 더)', T => { const X = T.arena('Tryndamere', 'Garen', { dist: 1 }); X.a.hp = .3; Kit3.st(X.a).res = 0; X.cast('Q', { force: 1 }); const h0 = X.a.hp - .3; X.reset(); X.a.hp = .3; Kit3.st(X.a).res = 100; X.cast('Q', { force: 1 }); ok(X.a.hp - .3 > h0 * 2 && Kit3.st(X.a).res === 0, `${h0} vs ${X.a.hp - .3}`); });
add('Tryndamere', '분노 100이면 치명타 확률 +50%', T => { const X = T.arena('Tryndamere', 'Garen', { dist: 1, items: [] }); const A = CStats.now(X.a), mk = () => ({ r: { p: A.ad, m: 0, t: 0 }, crit: false, A: { ...A, crit: 0 } });
  X.g.r = () => .3; Kit3.st(X.a).res = 0; let c = mk(); Kit3.S.Tryndamere.P.hit(X.g, X.a, X.v, c); ok(!c.crit, '분노 0에 치명타'); Kit3.st(X.a).res = 100; c = mk(); Kit3.S.Tryndamere.P.hit(X.g, X.a, X.v, c); ok(c.crit, '분노 100에 치명타 없음'); });

// 트위스티드 페이트
add('TwistedFate', '골드 카드: 다음 평타 기절', T => { const X = T.arena('TwistedFate', 'Garen', { dist: 3 }); X.cast('W', { mode: 'gold' }); ok(!X.has(X.v, 'stun'), '바로 기절'); hit(X); ok(X.has(X.v, 'stun') && X.dmgTo() > 0, '기절 없음'); });
add('TwistedFate', '레드 카드: 대상 둘레 적 모두 피해 + 둔화', T => { const X = T.arena('TwistedFate', 'Garen', { dist: 3, foes: ['Jinx'] }); X.V[1].pos = [X.v.pos[0] + .8, X.v.pos[1]]; X.cast('W', { mode: 'red' }); hit(X); ok(X.V.every(q => X.has(q, 'ms') && lost(q) > 0), '범위 아님'); });
add('TwistedFate', 'R 운명: 전장 합류 궁 — 싸움 안에서 안 쓴다', T => { const X = T.arena('TwistedFate', 'Garen', { dist: 3, lvl: 11 }); ok(!X.ready('R'), 'R 준비됨'); });
add('TwistedFate', 'E: 4번째 평타마다 추가 피해', T => { const X = T.arena('TwistedFate', 'Garen', { dist: 3 }); const L0 = []; for (let i = 0; i < 4; i++) { const h = X.v.hp; hit(X); L0.push(h - X.v.hp); } ok(L0[3] > L0[0] * 1.5, L0.map(x => x.toFixed(3)).join(',')); });

// 트위치
add('Twitch', '맹독: 평타마다 중첩(최대 6) · 고정 지속 피해', T => { const X = T.arena('Twitch', 'Garen', { dist: 3 }); hit(X, 8); ok(Kit3.mark(X.v, 'venom', X.a) === 6 && (X.v.dots || []).some(d => d.id === 'twP' && d.d.t > 0), '중첩 ' + Kit3.mark(X.v, 'venom', X.a)); });
add('Twitch', 'E: 맹독 중첩이 많을수록 아프다 · 맹독 없으면 대상 아님', T => { const X = T.arena('Twitch', 'Garen', { dist: 3, lvl: 11 }); ok(!Kit3.hitsOf(X.a, X.sk('E'), X.v.pos, X.v, X.V).length, '맹독 없이 대상'); hit(X); X.heal(); X.v.dots = []; X.cast('E'); const d1 = X.dmgTo();
  X.heal(); X.reset(); Kit3.addMark(X.g, X.a, X.v, 'venom', 5, 6, 6); X.v.dots = []; X.cast('E'); ok(X.dmgTo() > d1 * 2, `1중첩 ${d1} · 6중첩 ${X.dmgTo()}`); });
add('Twitch', 'R: 사거리 +300 · 평타가 뒤의 적도 관통', T => { const X = T.arena('Twitch', 'Garen', { dist: 3, lvl: 11, foes: ['Jinx'] }); X.V[1].pos = [X.v.pos[0] + 1.5, X.v.pos[1]]; const r0 = X.a.rng; X.cast('R'); ok(Math.abs(X.a.rng - r0 - 2) < .01, '사거리 ' + r0 + '→' + X.a.rng); hit(X); ok(lost(X.V[1]) > 0, '관통 없음'); });
add('Twitch', 'Q: 맹독 묻은 적이 죽으면 초기화 · 공속', T => { const X = T.arena('Twitch', 'Garen', { dist: 3 }); X.cast('Q'); X.a.cd2.Q = X.g.tt + 20; X.run(1, { act: false }); hit(X); ok(X.has(X.a, 'as'), '매복 공속 없음'); Kit3.S.Twitch.P.kill(X.g, X.a, X.v, true); ok(!(X.a.cd2.Q > X.g.tt), '초기화 없음'); });

add('Twitch', 'Q 매복: 1초 지연 중엔 그대로 · 위장 10초 넘게 · 평타로 깨면 공속', T => { const X = T.arena('Twitch', 'Garen', { dist: 3 }); X.cast('Q'); hit(X); ok(!X.has(X.a, 'as') && !X.has(X.a, 'untarget'), '지연 중 효과');
  X.run(1, { act: false }); ok(X.has(X.a, 'untarget'), '위장 없음'); X.run(8, { act: false }); ok(X.has(X.a, 'untarget') && !X.has(X.a, 'as'), '위장이 일찍 끝남'); hit(X); ok(!X.has(X.a, 'untarget') && X.has(X.a, 'as'), '깨도 공속 없음'); });

// 우디르
add('Udyr', '1레벨부터 R(폭풍 자세) — 주변 피해 + 둔화', T => { const X = T.arena('Udyr', 'Garen', { dist: 1.5, lvl: 1 }); ok(X.ready('R'), '1레벨 R 안 됨'); X.cast('R'); X.run(2, { act: false }); ok(X.dmgTo() > 0 && X.has(X.v, 'ms'), '폭풍 피해 없음'); });
add('Udyr', '자세를 바꾸면 다른 자세는 1.5초 못 씀', T => { const X = T.arena('Udyr', 'Garen', { dist: 1.5, lvl: 6 }); X.cast('Q'); ok(!X.ready('E'), '바로 E'); X.run(1.5, { act: false }); ok(X.ready('E'), '1.5초 뒤에도 E 안 됨'); });
add('Udyr', '각성: 들어간 자세를 5초 안에 다시 쓰면 (그 자세만)', T => { const X = T.arena('Udyr', 'Garen', { dist: 1.5, lvl: 6 }); X.cast('Q'); ok(!X.ready('Q2'), '바로 각성'); X.run(.5, { act: false }); ok(X.ready('Q2') && !X.ready('W2'), '각성 Q 안 됨');
  X.cast('Q2'); X.run(2, { act: false }); X.cast('W', { force: 1 }); X.run(.5, { act: false }); ok(!X.ready('W2'), '각성 공용 쿨 없음'); });
add('Udyr', 'E: 다음 평타 기절 — 같은 대상은 6초에 한 번', T => { const X = T.arena('Udyr', 'Garen', { dist: 1.5 }); X.cast('E'); hit(X); ok(X.has(X.v, 'stun'), '기절 없음'); Kit3.clear(X.v, x => x.type === 'stun'); X.v.cc = 0; X.reset(); X.cast('E'); hit(X); ok(!X.has(X.v, 'stun'), '6초 안에 또 기절'); });
add('Udyr', '랭크: 네 스킬 모두 6랭크 · R 먼저 (11레벨 R 6랭크 폭풍 한 번 50 + 17.5% AP)', T => { const X = T.arena('Udyr', 'Ornn', { dist: 1.5, lvl: 11 }); X.cast('R'); X.run(.5, { act: false });
  const want = Sim3.frac(X.a, X.v, { m: 50 + .175 * Kit3.stat(X.a).ap }) * Sim3.mul(X.g, X.a, X.v, true) * Sim3.sx(X.a) * CStats.now(X.v).maxHP; ok(Math.abs(X.dmgTo() - want) <= 2, `폭풍 ${X.dmgTo()} · 6랭크 ${Math.round(want)}`); });

// 우르곳
add('Urgot', 'E: 보호막 · 기절 + 등 뒤로 던짐', T => { const X = T.arena('Urgot', 'Jinx', { dist: 3 }); X.cast('E'); ok(X.has(X.v, 'stun') && X.a.sh, '기절 · 보호막 없음'); X.run(.5, { act: false }); ok(X.v.pos[0] < X.a.pos[0], '안 넘김'); });
add('Urgot', 'R: 25% 아래면 끌어와 처형 · 위면 사슬만', T => { const X = T.arena('Urgot', 'Jinx', { dist: 6, lvl: 11, hp: { foe: .3 } }); X.cast('R'); X.run(2, { act: false }); ok(X.v.dead, '처형 안 함');
  const Y = T.arena('Urgot', 'Garen', { dist: 6, lvl: 11 }); Y.cast('R'); Y.run(2, { act: false }); ok(!Y.v.dead && Y.has(Y.v, 'ms'), '체력 많은데 처형'); });
add('Urgot', 'W: 4초 동안 기관총 (표식 대상 우선)', T => { const X = T.arena('Urgot', 'Garen', { dist: 2, foes: ['Jinx'] }); X.V[1].pos = [X.a.pos[0], X.a.pos[1] + 2.5]; X.cast('Q'); X.run(.75, { act: false }); X.reset(); X.heal(); X.cast('W'); X.run(3, { act: false }); ok(lost(X.v) > lost(X.V[1]) && lost(X.v) > 0, X.V.map(lost).join(',')); });
add('Urgot', '다리 산탄: 다리마다 재사용 대기 · 방향이 바뀌면 다른 다리가 쏜다', T => { const X = T.arena('Urgot', 'Ornn', { dist: 1.5, lvl: 11 }); X.a.srcK = {}; hit(X); const p1 = X.a.srcK['skill:P'] || 0; hit(X); const p2 = X.a.srcK['skill:P'] || 0;
  ok(p1 > 0 && Math.abs(p2 - p1) < 1e-9, `첫 ${p1} 둘째 ${p2}`); X.v.pos = [X.a.pos[0] - 1.5, X.a.pos[1]]; hit(X); ok((X.a.srcK['skill:P'] || 0) > p2 * 1.5, '반대쪽 다리 안 쏨'); });

// 바루스
add('Varus', '역병: 평타 3중첩 → 스킬이 터뜨림 (추가 피해 + 기본 스킬 쿨 감소)', T => { const X = T.arena('Varus', 'Ornn', { dist: 4 }); X.cast('Q', { mode: 'tap' }); const d0 = X.dmgTo(); X.heal(); X.reset(); hit(X, 3); X.heal(); X.a.cd2.E = X.g.tt + 10; X.cast('Q', { mode: 'tap' });
  ok(X.dmgTo() > d0 * 1.25 && !Kit3.mark(X.v, 'blight', X.a) && X.a.cd2.E < X.g.tt + 9, `${d0} → ${X.dmgTo()} E ${(X.a.cd2.E - X.g.tt).toFixed(1)}`); });
add('Varus', 'Q 길게가 짧게보다 멀리 · 세게', T => { const X = T.arena('Varus', 'Ornn', { dist: 4 }); X.cast('Q', { mode: 'tap' }); const d0 = X.dmgTo(); X.heal(); X.reset(); X.cast('Q', { mode: 'full' }); ok(X.dmgTo() > d0 * 1.3, `${d0} → ${X.dmgTo()}`); ok(X.sk('Q', { mode: 'full' }).fx.r > X.sk('Q', { mode: 'tap' }).fx.r + 4, '사거리'); });
add('Varus', 'R: 속박 → 2초 안에 떠나지 않은 옆 적에게 퍼짐', T => { const X = T.arena('Varus', 'Garen', { dist: 5, lvl: 11, foes: ['Jinx'] }); X.V[1].pos = [X.v.pos[0] + 1.5, X.v.pos[1] + 1]; X.cast('R'); ok(X.has(X.v, 'root') && !X.has(X.V[1], 'root'), '첫 대상만'); X.run(2.25, { act: false }); ok(X.has(X.V[1], 'root'), '안 퍼짐'); });

// 베인
add('Vayne', 'W 은화살: 같은 대상 3번째마다 고정 피해', T => { const X = T.arena('Vayne', 'Ornn', { dist: 3 }); const L0 = []; for (let i = 0; i < 3; i++) { const h = X.v.hp; hit(X); L0.push(h - X.v.hp); } ok(L0[2] > L0[0] * 1.5 && !Kit3.mark(X.v, 'silver', X.a), L0.map(x => x.toFixed(3)).join(',')); });
add('Vayne', 'E: 벽이 없으면 밀기만 · 벽에 박으면 기절 + 추가 피해', T => {
  const X = T.arena('Vayne', 'Garen', { dist: 3 }); X.cast('E'); ok(!X.has(X.v, 'stun'), '벽 없이 기절'); const d0 = X.dmgTo();
  const Y = T.arena('Vayne', 'Garen', { dist: 3 }); const w = Rift.wall; Rift.wall = p => p[0] > Y.v.pos[0] + 1; try { Y.cast('E'); } finally { Rift.wall = w; } ok(Y.has(Y.v, 'stun') && Y.dmgTo() > d0 * 2, `기절 없음 ${d0} ${Y.dmgTo()}`); });
add('Vayne', 'R 중 Q 구르기는 1초 은신 · Q 쿨 감소', T => { const X = T.arena('Vayne', 'Garen', { dist: 4, lvl: 11 }); const c0 = Kit3.cdOf(X.a, X.sk('Q')); X.cast('Q'); ok(!X.has(X.a, 'untarget'), 'R 없이 은신'); X.reset(); X.cast('R'); X.cast('Q'); ok(X.has(X.a, 'untarget') && Kit3.cdOf(X.a, X.sk('Q')) < c0 * .8, '은신 · 쿨 감소 없음'); });

// 베이가
add('Veigar', 'R: 잃은 체력이 많을수록 (최대 2배)', T => { const X = T.arena('Veigar', 'Ornn', { dist: 3, lvl: 11 }); X.cast('R'); const d0 = X.dmgTo(); X.heal(); X.reset(); X.v.hp = .3; X.cast('R'); const d1 = Math.round((.3 - Math.max(0, X.v.hp)) * CStats.now(X.v).maxHP); ok(d1 > d0 * 1.6 || X.v.dead, `${d0} vs ${d1}`); });
add('Veigar', 'E 감옥: 테두리에 걸린 적 기절', T => { const X = T.arena('Veigar', 'Garen', { dist: 4 }); const w = X.sk('E').k3.when(X.g, X.f, X.a, X.V, X.A); ok(w, '쓸 자리 없음'); X.cast('E', { to: w.to }); X.run(.75, { act: false }); ok(X.has(X.v, 'stun'), '기절 없음'); });
add('Veigar', '스킬로 챔피언 맞히면 중첩 → 주문력', T => { const X = T.arena('Veigar', 'Garen', { dist: 4 }); const ap0 = Kit3.stat(X.a).ap; X.cast('Q'); ok(Kit3.stk(X.a, 'evil') === 1 && Kit3.stat(X.a).ap > ap0, '중첩 없음'); });
add('Veigar', 'Q 막타: 웨이브에 쓴 Q마다 그사이 CS만큼 (최대 2)', T => { const X = T.arena('Veigar', 'Garen', { dist: 4 }); const P = Kit3.S.Veigar.P, s0 = Kit3.stk(X.a, 'evil');
  X.a.cs += 10; P.tick(X.g, X.a); ok(Kit3.stk(X.a, 'evil') === s0, 'Q 없이 중첩'); X.a.farmN = { Q: 1 }; P.tick(X.g, X.a); ok(Kit3.stk(X.a, 'evil') === s0 + 2, '중첩 ' + (Kit3.stk(X.a, 'evil') - s0));
  X.a.cs += 1; X.a.farmN.Q = 2; P.tick(X.g, X.a); ok(Kit3.stk(X.a, 'evil') === s0 + 3, 'CS 1에 ' + (Kit3.stk(X.a, 'evil') - s0)); });
add('Veigar', 'Q는 앞의 둘만 맞힌다', T => { const X = T.arena('Veigar', 'Garen', { dist: 3, foes: ['Jinx', 'Ornn'] }); X.V.forEach((q, i) => { q.pos = [X.a.pos[0] + 2 + i * 1.2, X.a.pos[1]]; }); ok(Kit3.hitsOf(X.a, X.sk('Q'), X.V[2].pos, X.v, X.V).length === 2, '셋 다 맞음'); });

// 벨코즈
add('Velkoz', '분해 3중첩 → 고정 피해 + 연구 표식', T => { const X = T.arena('Velkoz', 'Garen', { dist: 4 }); X.cast('Q'); X.reset(); X.cast('E'); X.run(.5, { act: false }); ok(Kit3.mark(X.v, 'deco', X.a) === 2, '중첩 ' + Kit3.mark(X.v, 'deco', X.a)); X.reset(); X.cast('Q'); ok(!Kit3.mark(X.v, 'deco', X.a) && Kit3.mark(X.v, 'research', X.a), '터짐 · 연구 없음'); });
add('Velkoz', 'R: 2.6초 채널 · 연구된 적은 고정 피해', T => { const X = T.arena('Velkoz', 'Ornn', { dist: 4, lvl: 11 }); X.a.srcK = {}; X.cast('R'); X.run(2.75, { act: false }); const r0 = X.a.srcK['skill:R'] || 0; ok(r0 > 0 && !Kit3.st(X.a).chan, '채널 안 끝남');
  X.heal(); X.reset(); X.a.srcK = {}; X.v.k3.mk = {}; Kit3.addMark(X.g, X.a, X.v, 'research', 1, 1, 9); X.cast('R'); X.run(2.75, { act: false }); const r1 = X.a.srcK['skill:R'] || 0; ok(r1 > r0 * 1.15, `R 피해 보통 ${Math.round(r0)} · 연구 ${Math.round(r1)}`); });
add('Velkoz', 'E 띄움 · W 두 번 피해 (충전 2)', T => { const X = T.arena('Velkoz', 'Garen', { dist: 4 }); X.cast('E'); X.run(.5, { act: false }); ok(X.has(X.v, 'knockup'), '안 뜸'); X.heal(); X.cast('W'); X.run(.5, { act: false }); const d1 = X.dmgTo(); X.run(.75, { act: false }); ok(X.dmgTo() > d1 * 1.8, `${d1} → ${X.dmgTo()}`); });

// 벡스
add('Vex', '파멸: 첫 기본 스킬이 공포 · 다음 것은 재사용 대기', T => { const X = T.arena('Vex', 'Garen', { dist: 3 }); X.cast('Q'); ok(X.has(X.v, 'fear'), '공포 없음'); Kit3.clear(X.v, x => x.type === 'fear'); X.v.cc = 0; X.reset(); X.cast('E'); ok(!X.has(X.v, 'fear'), '또 공포'); });
add('Vex', '우울: 돌진한 적에게 표식 → 평타가 터뜨림', T => { const X = T.arena('Vex', 'Garen', { dist: 3 }); X.v.dash = X.g.t + 1; Kit3.S.Vex.P.tick(X.g, X.a); ok(Kit3.mark(X.v, 'gloom', X.a), '표식 없음'); hit(X); const d1 = X.dmgTo(); ok(!Kit3.mark(X.v, 'gloom', X.a), '안 터짐'); X.heal(); hit(X); ok(d1 > X.dmgTo() * 1.5, `${d1} vs ${X.dmgTo()}`); });
add('Vex', 'R: 표식 → 다시 쓰면 돌진해 큰 피해 · 표식 대상 처치하면 초기화', T => { const X = T.arena('Vex', 'Garen', { dist: 8, lvl: 11 }); X.cast('R', { stage: 0 }); ok(Kit3.mark(X.v, 'vexR', X.a), '표식 없음'); const d1 = X.dmgTo(); X.run(.75, { act: false }); X.cast('R', { stage: 1, force: 1 });
  ok(Sim.dist(X.a.pos, X.v.pos) < 2 && X.dmgTo() > d1 * 1.5, '돌진 · 피해 없음'); Kit3.S.Vex.P.kill(X.g, X.a, X.v, true); ok(X.a.cd2.R <= X.g.tt + .6, '초기화 없음'); });

// 바이
add('Vi', 'W 연타: 3타마다 최대 체력 비례 + 방어력 감소 + 공속', T => { const X = T.arena('Vi', 'Ornn', { dist: 1 }); hit(X, 2); ok(!X.has(X.v, 'arm'), '2타에 터짐'); hit(X); ok(X.has(X.v, 'arm') && X.has(X.a, 'as'), '3타 효과 없음'); });
add('Vi', 'R: 대상 띄움 · 지나는 길의 적은 밀치고 기절', T => { const X = T.arena('Vi', 'Jinx', { dist: 5, lvl: 11, foes: ['Garen'] }); X.V[1].pos = [X.a.pos[0] + 2.5, X.a.pos[1]]; X.cast('R'); ok(X.has(X.v, 'knockup') && X.has(X.V[1], 'stun') && X.has(X.a, 'unstop'), '효과 없음'); X.run(1, { act: false }); ok(X.dmgTo() > 0, '피해 없음'); });
add('Vi', 'Q 길게가 짧게보다 아프다 · E 충전 2개', T => { const X = T.arena('Vi', 'Ornn', { dist: 2 }); X.cast('Q', { mode: 'tap' }); const d0 = X.dmgTo(); X.heal(); X.reset(); X.cast('Q', { mode: 'full' }); ok(X.dmgTo() > d0 * 2, `${d0} → ${X.dmgTo()}`);
  X.cast('E'); X.run(.5, { act: false }); X.cast('E'); X.run(.5, { act: false }); ok(!X.ready('E'), '세 번째 E'); });

// 비에고
add('Viego', 'Q 표식 → 다음 평타가 두 번 치고 회복', T => { const X = T.arena('Viego', 'Garen', { dist: 1.5, hp: { me: .5 } }); X.cast('Q'); ok(Kit3.mark(X.v, 'vgQ', X.a), '표식 없음'); const h0 = X.a.hp; hit(X); ok(X.a.hp > h0 && !Kit3.mark(X.v, 'vgQ', X.a), '회복 없음'); });
add('Viego', 'R: 가장 다친 적에게 큰 피해 · 나머지 밀침', T => { const X = T.arena('Viego', 'Garen', { dist: 3, lvl: 11, foes: ['Jinx'] }); const j = X.V[1]; j.pos = [X.v.pos[0] + .6, X.v.pos[1] + .4]; j.hp = .3; X.cast('R'); ok(X.has(j, 'ms') && !X.has(X.v, 'ms'), '둔화 대상 틀림'); });
add('Viego', 'E 안개: 안에 있을 때만 공속', T => { const X = T.arena('Viego', 'Garen', { dist: 3 }); X.cast('E'); X.run(.5, { act: false }); ok(X.has(X.a, 'as'), '안개 안 공속 없음');
  X.a.pos = [X.a.pos[0] - 12, X.a.pos[1] + 12]; X.run(.75, { act: false }); ok(!X.has(X.a, 'as'), '안개 밖에서도 공속'); });
add('Viego', '빙의: 처치 관여 → R 곧 무료 · 회복', T => { const X = T.arena('Viego', 'Garen', { dist: 3, lvl: 11, hp: { me: .5 } }); X.a.cd2.R = X.g.tt + 60; Kit3.S.Viego.P.kill(X.g, X.a, X.v, true); ok(X.a.cd2.R <= X.g.tt + 1.5 && X.has(X.a, 'untarget'), 'R · 지정 불가 없음'); X.run(1, { act: false }); ok(X.a.hp > .5, '회복 없음'); });
add('Viego', '빙의: 1초 뒤 상대 기본 스킬 · 자기 R · 10초 뒤 돌아옴', T => {
  const X = T.arena('Viego', 'Ahri', { dist: 3, lvl: 11 }); Kit3.S.Viego.P.kill(X.g, X.a, X.v, true); X.run(1.1, { act: false });
  ok(X.a.c === 'Ahri' && X.a.vgC === 'Viego', '빙의 안 됨 ' + X.a.c);
  const kit = X.kit(); ok(kit.some(s => s.key[0] === 'Q' && s.k3 && (s.k3 === Kit3.S.Ahri.Q || Object.values(Kit3.S.Ahri.Q.modes || {}).includes(s.k3))), '아리 Q 없음');
  ok(kit.some(s => s.key[0] === 'R' && s.k3 && (s.k3 === Kit3.S.Viego.R || Object.values(Kit3.S.Viego.R.modes || {}).includes(s.k3))), '비에고 R 없음');
  const h0 = X.v.hp; X.cast('Q', { force: true }); X.run(1.5, { act: false }); ok(X.v.hp < h0, '빌린 Q 피해 없음');
  ok(CStats.now(X.a).maxHP === CStats.now(Object.assign({}, X.a, { c: 'Viego', vgC: null, _csk: null, _cs: null })).maxHP, '스탯이 비에고 것이 아님');
  X.run(9.5, { act: false }); ok(X.a.c === 'Viego' && !X.a.vgC, '돌아오지 않음 ' + X.a.c);
});

// 빅토르
add('Viktor', 'Q: 보호막 + 다음 평타 강화', T => { const X = T.arena('Viktor', 'Garen', { dist: 3 }); hit(X); const d0 = X.dmgTo(); X.heal(); X.cast('Q'); ok(X.a.sh && X.a.sh.v > 0, '보호막 없음'); const d1 = X.dmgTo(); hit(X); ok(X.dmgTo() - d1 > d0 * 1.5, `보통 ${d0} · 강화 ${X.dmgTo() - d1}`); });
add('Viktor', 'W: 계속 서 있으면 5중첩 기절', T => { const X = T.arena('Viktor', 'Garen', { dist: 3 }); X.cast('W'); X.run(1, { act: false }); ok(X.has(X.v, 'ms') && !X.has(X.v, 'stun'), '둔화 · 이른 기절'); X.run(1.25, { act: false }); ok(X.has(X.v, 'stun'), '기절 없음'); });
add('Viktor', 'R 폭풍: 따라다니며 1초마다 피해', T => { const X = T.arena('Viktor', 'Garen', { dist: 3, lvl: 11 }); X.cast('R'); const d1 = X.dmgTo(); X.v.pos = [X.v.pos[0] + 1.5, X.v.pos[1]]; X.run(3, { act: false }); ok(X.dmgTo() > d1 * 2, `${d1} → ${X.dmgTo()}`); });
add('Viktor', '파편: 대포 미니언 몫(CS의 일부 × 10)', T => { const X = T.arena('Viktor', 'Garen', { dist: 3 }); X.g.t = 600; const P = Kit3.S.Viktor.P; P.tick(X.g, X.a); const f0 = Kit3.st(X.a).frag || 0; X.a.cs += 19; P.tick(X.g, X.a);
  const d = (Kit3.st(X.a).frag || 0) - f0; ok(Math.abs(d - 9) < .01, '대포 몫 ' + d); });
add('Viktor', '파편 100개면 E 강화(1초 뒤 여진)', T => { const X = T.arena('Viktor', 'Garen', { dist: 3 }); X.a.cs = 0; X.cast('E'); X.run(1.25, { act: false }); const d0 = X.dmgTo(); X.heal(); X.reset(); X.a.cs = 120; X.cast('E'); X.run(1.25, { act: false }); ok(X.dmgTo() > d0 * 1.3, `${d0} → ${X.dmgTo()}`); });

// 블라디미르
add('Vladimir', '핏빛 계약: 주문력 160% → 추가 체력 · 추가 체력 3.3% → 주문력 (서로 다시 셈 안 함)', T => { const X = T.arena('Vladimir', 'Garen', { dist: 3, items: [] }); const hp0 = CStats.now(X.a).maxHP;
  Kit3.addX(X.g, X.a, 'ap', 200); const ap1 = CStats.now(X.a).ap; Kit3.S.Vladimir.P.tick(X.g, X.a); const A = CStats.now(X.a);
  ok(Math.abs(A.maxHP - hp0 - 1.6 * ap1) < 1, `체력 ${hp0} → ${A.maxHP} (주문력 ${ap1})`); ok(Kit3.stat(X.a).ap - ap1 < 1, '체력에서 온 주문력이 다시 셈 ' + (Kit3.stat(X.a).ap - ap1));
  Kit3.addX(X.g, X.a, 'hp', 1000); Kit3.S.Vladimir.P.tick(X.g, X.a); ok(Math.abs(Kit3.stat(X.a).ap - ap1 - 33) < 1, '추가 체력 → 주문력 ' + (Kit3.stat(X.a).ap - ap1)); });
add('Vladimir', 'W 피웅덩이: 2초 대상 지정 불가 · 주변 피해 · 회복', T => { const X = T.arena('Vladimir', 'Garen', { dist: 1.5, hp: { me: .6 } }); X.cast('W'); ok(X.has(X.a, 'untarget'), '지정 가능'); const h0 = X.a.hp; X.run(2, { act: false }); ok(X.dmgTo() > 0 && X.a.hp > h0 - .001, '피해 · 회복 없음'); });
add('Vladimir', 'Q: 두 번 쓴 뒤 세 번째는 강화 (1.85배)', T => { const X = T.arena('Vladimir', 'Ornn', { dist: 3 }); const L0 = []; for (let i = 0; i < 3; i++) { const h = X.v.hp; X.reset(); X.cast('Q'); L0.push(h - X.v.hp); } ok(L0[2] > L0[0] * 1.6, L0.map(x => x.toFixed(3)).join(',')); });
add('Vladimir', 'R: 4초 동안 받는 피해 10% 증가 → 터지며 피해', T => { const X = T.arena('Vladimir', 'Garen', { dist: 3, lvl: 11 }); X.cast('R'); ok(X.has(X.v, 'vuln') && !X.dmgTo(), '바로 피해 · 증폭 없음'); X.run(4.25, { act: false }); ok(X.dmgTo() > 0, '안 터짐'); });

// 볼리베어
add('Volibear', 'Q: 다음 평타가 덮쳐 기절', T => { const X = T.arena('Volibear', 'Garen', { dist: 1 }); X.cast('Q'); ok(X.has(X.a, 'ms'), '이속 없음'); hit(X); ok(X.has(X.v, 'stun'), '기절 없음'); });
add('Volibear', 'W: 상처 표식 대상에게 다시 쓰면 더 아프고 회복', T => { const X = T.arena('Volibear', 'Ornn', { dist: 1, hp: { me: .5 } }); X.cast('W'); const d1 = X.dmgTo(), h1 = X.a.hp; X.reset(); X.cast('W'); ok(X.dmgTo() - d1 > d1 * 1.3 && X.a.hp > h1, `${d1} → ${X.dmgTo() - d1}`); });
add('Volibear', 'E: 2초 뒤 번개 · 안에 있으면 보호막', T => { const X = T.arena('Volibear', 'Garen', { dist: 1 }); X.cast('E', { to: [X.a.pos[0] + .5, X.a.pos[1]] }); ok(!X.dmgTo(), '바로 피해'); X.run(2, { act: false }); ok(X.dmgTo() > 0 && X.a.sh && X.a.sh.v > 0, '번개 · 보호막 없음'); });
add('Volibear', 'R: 1초 뒤 착지 피해 · 12초 추가 체력', T => { const X = T.arena('Volibear', 'Garen', { dist: 3, lvl: 11 }); const m0 = CStats.now(X.a).maxHP; X.cast('R'); ok(X.has(X.a, 'unstop') && Math.abs(CStats.now(X.a).maxHP - m0 - 350) < 1 && X.a.hp > .999, '도약 · 체력 없음');
  X.run(12, { act: false }); ok(Math.abs(CStats.now(X.a).maxHP - m0) < 1, '12초 뒤에도 체력 ' + CStats.now(X.a).maxHP); X.run(1, { act: false }); ok(X.dmgTo() > 0, '착지 피해 없음'); });
