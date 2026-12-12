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
add('Poppy', '패시브 방패: 1초 뒤 떨어진 방패를 주우면 보호막 · 적이 먼저 밟으면 부서짐', T => {
  const X = T.arena('Poppy', 'Garen', { dist: 1 }); Kit3.oneHit(X.g, X.a, X.v, X.f, {}, CStats.now(X.a)); ok(!X.a.sh, '바로 보호막'); X.run(1.25, { act: false }); ok(X.a.sh && X.a.sh.v > .05, '보호막 없음');
  const Y = T.arena('Poppy', 'Garen', { dist: 1 }); Kit3.oneHit(Y.g, Y.a, Y.v, Y.f, {}, CStats.now(Y.a)); Y.run(.25, { act: false }); const b = Kit3.st(Y.a).buck; ok(b, '방패 안 떨어짐');
  Y.a.pos = [Y.a.pos[0] - 4, Y.a.pos[1]]; Y.v.pos = [...b.at]; Y.run(1.5, { act: false }); ok(!Y.a.sh && !Kit3.st(Y.a).buck, '적이 밟았는데 남음');
});
const hitP = (X, n = 1, v = X.v) => { for (let i = 0; i < n; i++) Kit3.oneHit(X.g, X.a, v, X.f, {}, CStats.now(X.a)); };
const stOf = (X, q, type) => { const s = Kit3.live(q, X.g.tt).find(x => x.type === type); return s ? s.until - X.g.tt : 0; };

add('Pantheon', '필멸의 의지 5중첩: 다음 기본 스킬 강화 · 쓰면 0', T => { const X = T.arena('Pantheon', 'Garen', { dist: 2 }); ok(Kit3.stk(X.a, 'mw') === 5, '시작 ' + Kit3.stk(X.a, 'mw')); X.cast('W'); const d1 = X.dmgTo(); ok(Kit3.stk(X.a, 'mw') === 0, '안 지워짐'); X.heal(); X.reset(); X.cast('W'); ok(d1 > X.dmgTo() * 1.3 && Kit3.stk(X.a, 'mw') === 1, `강화 ${d1} 보통 ${X.dmgTo()}`); });
add('Pantheon', 'Q 짧게 찌르기는 재사용 대기 60% 돌려받음 · 길게는 그대로', T => { const X = T.arena('Pantheon', 'Garen', { dist: 2 }); const full = Kit3.cdOf(X.a, X.sk('Q', { mode: 'hurl' })); X.cast('Q', { mode: 'thrust' }); ok(X.a.cd2.Q - X.g.tt < full * .45, '찌르기 쿨 ' + (X.a.cd2.Q - X.g.tt)); X.reset(); X.cast('Q', { mode: 'hurl' }); ok(X.a.cd2.Q - X.g.tt > full * .95, '던지기 쿨 ' + (X.a.cd2.Q - X.g.tt)); });
add('Pantheon', 'W 도약 기절 1초', T => { const X = T.arena('Pantheon', 'Garen', { dist: 3.5 }); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('W'); ok(X.has(X.v, 'stun') && Sim.dist(X.a.pos, X.v.pos) < d0 - 1.5, '기절 · 도약 없음'); });
add('Pantheon', 'E 방패 쪽 피해 무효 (뒤는 맞음) · 찌르기 · 끝에 강타', T => {
  const X = T.arena('Pantheon', 'Garen', { dist: 1.5, foes: ['Ornn'] }); const O = X.V[1]; O.pos = [X.a.pos[0] - 2, X.a.pos[1]]; X.cast('E');
  Sim3.deal(X.g, X.v, X.a, .1, X.f, { tag: 'auto' }); ok(X.a.hp === 1, '앞에서 맞음 ' + X.a.hp); Sim3.deal(X.g, O, X.a, .1, X.f, { tag: 'auto' }); ok(X.a.hp < 1, '뒤에서 안 맞음');
  X.run(.75, { act: false }); const d1 = X.dmgTo(); ok(d1 > 0, '찌르기 없음'); X.run(1, { act: false }); ok(X.dmgTo() > d1 * 1.5, `강타 없음 ${d1} → ${X.dmgTo()}`); ok(X.dmgTo(O) === 0, '뒤 적이 찌르기에 맞음');
});
add('Pantheon', 'E는 기절에 끊기지 않는다', T => { const X = T.arena('Pantheon', 'Garen', { dist: 1.5 }); X.cast('E'); X.run(.25, { act: false }); Kit3.add(X.g, X.a, 'stun', 1, 1, X.v); const d0 = X.dmgTo(); X.run(1.5, { act: false }); ok(X.dmgTo() > d0 * 2, `끊김 ${d0} → ${X.dmgTo()}`); });
add('Pantheon', 'R은 합류 궁: 싸움 안에서 쓰지 않는다', T => { const X = T.arena('Pantheon', 'Garen', { dist: 3, lvl: 11 }); ok(!X.ready('R'), 'R 준비됨'); });

add('Pyke', '추가 체력 → 공격력 (14당 1) · 최대 체력은 그대로', T => { const X = T.arena('Pyke', 'Garen', { dist: 3 }); const h0 = CStats.now(X.a).maxHP, ad0 = CStats.now(X.a).ad; const Y = T.arena('Pyke', 'Garen', { dist: 3, items: [{ n: "Sterak's Gage" }] }); const A = CStats.now(Y.a); ok(Math.abs(A.maxHP - h0) < 1 && Math.abs(A.ad - ad0 - 400 / 14) < .5, `체력 ${h0} → ${A.maxHP} · 공격력 ${ad0} → ${A.ad}`); });
add('Pyke', 'W 위장은 평타 · 스킬을 쓰면 풀린다 · 이동 속도는 줄어든다', T => { const X = T.arena('Pyke', 'Garen', { dist: 2 }); X.cast('W', { force: 1 }); const m0 = Kit3.sum(X.a, 'ms', X.g.tt); X.run(2, { act: false }); ok(X.has(X.a, 'untarget') && Kit3.sum(X.a, 'ms', X.g.tt) < m0 - .1, '위장 · 감소'); hitP(X); ok(!X.has(X.a, 'untarget') && !X.has(X.a, 'ms'), '평타해도 위장'); });
add('Pyke', 'Q 갈고리: 끌어온다 · 챔피언을 맞히면 마나 돌려받음', T => { const X = T.arena('Pyke', 'Garen', { dist: 6 }); const m0 = X.a.mpCur, d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('Q', { mode: 'hook' }); ok(Sim.dist(X.a.pos, X.v.pos) < d0 - 2 && X.has(X.v, 'ms'), '안 끌려옴'); ok(Math.abs(X.a.mpCur - m0) < 1, '마나 ' + (m0 - X.a.mpCur)); });
add('Pyke', 'E 1초 뒤 유령이 돌아오며 기절', T => { const X = T.arena('Pyke', 'Garen', { dist: 2 }); X.cast('E'); ok(!X.has(X.v, 'stun'), '바로 기절'); X.run(1.25, { act: false }); ok(X.has(X.v, 'stun') && X.dmgTo() > 0, '기절 없음'); });
add('Pyke', 'R 문턱 이하 처치 (다시 쓸 수 있음) · 위면 문턱 절반 피해', T => {
  const X = T.arena('Pyke', 'Garen', { dist: 3, lvl: 11, hp: { foe: .12 } }); X.cast('R'); X.run(.75, { act: false }); ok(X.v.dead, '처치 못 함'); ok(!(X.a.cd2.R > X.g.tt + .1), '초기화 안 됨');
  const Y = T.arena('Pyke', 'Garen', { dist: 3, lvl: 11 }); Y.cast('R'); Y.run(.75, { act: false }); ok(!Y.v.dead && Y.dmgTo() > 0 && Y.a.cd2.R > Y.g.tt + 10, '체력 많은 대상');
});
add('Pyke', '회색 체력: 받은 피해 일부를 숨어서(W) 회복', T => { const X = T.arena('Pyke', 'Garen', { dist: 2, foes: ['Ornn'] }); Sim3.deal(X.g, X.v, X.a, .2, X.f, { tag: 'auto' }); const k = Kit3.st(X.a), gr = k.grey; ok(gr > .02, '회색 ' + gr); const h0 = X.a.hp; X.cast('W', { force: 1 }); ok(X.a.hp > h0 + gr * .9 && !k.grey && X.has(X.a, 'untarget'), `회복 ${h0} → ${X.a.hp}`); });

add('Qiyana', 'W 원소는 근처 실제 지형에서: 강 없는 곳이면 벽 · 아무것도 없으면 못 씀', T => {
  const X = T.arena('Qiyana', 'Garen', { dist: 3 }); const ir = Kit3.inRiver, ib = Kit3.inBush, w = Rift.wall;
  try {
    Kit3.inRiver = () => false; Kit3.inBush = () => false; Rift.wall = () => false; Kit3.st(X.a).el = ''; Kit3.st(X.a).qiS = null; ok(!X.ready('W'), '원소 없이 W');
    Rift.wall = p => p[0] < X.a.pos[0] - 4; Kit3.st(X.a).qiS = null; X.cast('W'); ok(Kit3.st(X.a).el === 'terrain', '벽 원소 아님 ' + Kit3.st(X.a).el);
  } finally { Kit3.inRiver = ir; Kit3.inBush = ib; Rift.wall = w; }
});
add('Qiyana', '덤불 원소 Q: 투명 · 평타하면 풀림', T => { const X = T.arena('Qiyana', 'Garen', { dist: 3 }); Kit3.st(X.a).el = 'brush'; X.cast('Q', { mode: 'wrath' }); ok(X.has(X.a, 'untarget') && X.has(X.a, 'ms'), '투명 없음'); hitP(X); ok(!X.has(X.a, 'untarget'), '평타해도 투명'); });
add('Qiyana', '원소가 없으면 기본 Q · W로 원소를 얻고 Q 초기화 → 강화 Q', T => { const X = T.arena('Qiyana', 'Garen', { dist: 3 }); Kit3.st(X.a).el = ''; ok(X.ready('Q', { mode: 'edge' }) && !X.ready('Q', { mode: 'wrath' }), '원소 없이 강화'); X.a.cd2.Q = X.g.tt + 5; X.cast('W'); ok(Kit3.st(X.a).el && X.ready('Q', { mode: 'wrath' }), 'W 뒤 강화 Q 아님'); });
add('Qiyana', '강 원소 Q: 속박 · 원소를 쓴다', T => { const X = T.arena('Qiyana', 'Garen', { dist: 3 }); Kit3.st(X.a).el = 'river'; X.cast('Q', { mode: 'wrath' }); ok(X.has(X.v, 'root') && !Kit3.st(X.a).el, '속박 없음'); });
add('Qiyana', '왕실 특권: 같은 대상에게 첫 피해만 추가', T => { const X = T.arena('Qiyana', 'Garen', { dist: 1 }); Kit3.st(X.a).el = ''; const A = CStats.now(X.a), c1 = { r: { p: 100, m: 0, t: 0 }, A }, c2 = { r: { p: 100, m: 0, t: 0 }, A }; Kit3.S.Qiyana.P.hit(X.g, X.a, X.v, c1); Kit3.S.Qiyana.P.hit(X.g, X.a, X.v, c2); ok(c1.r.p > 110 && c2.r.p === 100, `${c1.r.p} · ${c2.r.p}`); });
add('Qiyana', 'R 충격파: 지형 없으면 넉백만 · 강 위면 피해 + 기절 · 벽에 박히면 1초 가까이', T => {
  const ir = Kit3.inRiver, ib = Kit3.inBush, w = Rift.wall;
  try {
    Kit3.inRiver = () => false; Kit3.inBush = () => false; Rift.wall = () => false;
    const X = T.arena('Qiyana', 'Garen', { dist: 2, lvl: 11 }); X.cast('R'); X.run(.5, { act: false }); ok(X.dmgTo() === 0 && !X.has(X.v, 'stun'), '지형 없이 충격파');
    Kit3.inRiver = ir;
    const Y = T.arena('Qiyana', 'Garen', { dist: 2, lvl: 11 }); Y.cast('R'); Y.run(.25, { act: false }); ok(Y.dmgTo() > 0 && Y.has(Y.v, 'stun'), '강 위 충격파 없음');
    Kit3.inRiver = () => false;
    const Z = T.arena('Qiyana', 'Garen', { dist: 2, lvl: 11 }); Rift.wall = p => p[0] > Z.v.pos[0] + 1.5; Z.cast('R'); Z.run(.25, { act: false }); const s = stOf(Z, Z.v, 'stun'); ok(Z.dmgTo() > 0 && s > .75, '벽 충격파 ' + s);
  } finally { Kit3.inRiver = ir; Kit3.inBush = ib; Rift.wall = w; }
});

add('Quinn', 'Q 표식 → 평타가 터뜨려 추가 피해 · W 공속', T => { const X = T.arena('Quinn', 'Garen', { dist: 4 }); Kit3.st(X.a).pAt = X.g.tt + 99; X.cast('Q'); ok(Kit3.mark(X.v, 'qv', X.a) === 1, '표식 없음'); X.heal(); hitP(X); const d1 = X.dmgTo(); ok(!Kit3.mark(X.v, 'qv', X.a) && X.has(X.a, 'as'), '안 터짐'); X.heal(); hitP(X); ok(d1 > X.dmgTo() * 1.2, `표식 ${d1} 보통 ${X.dmgTo()}`); });
add('Quinn', 'E 붙었다가 뒤로 물러난다 · 표식', T => { const X = T.arena('Quinn', 'Garen', { dist: 3 }); X.cast('E'); ok(Kit3.mark(X.v, 'qv', X.a) === 1 && X.dmgTo() > 0, '표식 · 피해 없음'); ok(Sim.dist(X.a.pos, X.v.pos) > 2.8, '안 물러남 ' + Sim.dist(X.a.pos, X.v.pos)); });
add('Quinn', 'R 2초 채널 뒤 이동 속도 · 다시 쓰면 하늘 공격', T => { const X = T.arena('Quinn', 'Garen', { dist: 3, lvl: 11 }); X.cast('R', { stage: 0, force: 1 }); ok(!X.has(X.a, 'quinnR'), '바로 켜짐'); X.run(2.25, { act: false }); ok(X.has(X.a, 'quinnR') && X.has(X.a, 'ms'), '채널 뒤 효과 없음'); X.cast('R', { stage: 1 }); ok(X.dmgTo() > 0 && !X.has(X.a, 'quinnR') && Kit3.mark(X.v, 'qv', X.a), '하늘 공격'); });

add('Rakan', 'Q 맞히면 아군이 원에 들어올 때 바로 회복 · 없으면 3초 뒤', T => {
  const X = T.arena('Rakan', 'Garen', { dist: 4, allies: ['Jinx'] }); const J = X.A[1]; J.hp = .5; J.pos = [X.a.pos[0] - 6, X.a.pos[1]]; X.cast('Q'); X.run(1, { act: false }); ok(J.hp === .5, '멀리 있는데 회복');
  J.pos = [X.a.pos[0], X.a.pos[1] + 1]; X.run(.5, { act: false }); ok(J.hp > .5, '들어왔는데 회복 없음');
  const Y = T.arena('Rakan', 'Garen', { dist: 4 }); Y.a.hp = .5; Y.cast('Q'); Y.run(2.5, { act: false }); ok(Y.a.hp === .5, '3초 전 회복'); Y.run(.75, { act: false }); ok(Y.a.hp > .5, '3초 뒤 회복 없음');
});
add('Rakan', 'R 달리며 여러 적에게 한 번씩 매혹', T => { const X = T.arena('Rakan', 'Garen', { dist: 3, lvl: 11, foes: ['Ornn'] }); const O = X.V[1]; O.pos = [X.v.pos[0] + 2.5, X.v.pos[1] + 1]; X.cast('R'); X.run(2, { act: false }); ok(X.dmgTo() > 0 && X.dmgTo(O) > 0, `피해 ${X.dmgTo()} · ${X.dmgTo(O)}`); const d1 = X.dmgTo(); X.run(1, { act: false }); ok(X.dmgTo() === d1, '같은 적 두 번'); });
add('Rakan', 'W 도약 뒤 띄움', T => { const X = T.arena('Rakan', 'Garen', { dist: 3.5 }); X.cast('W'); X.run(.5, { act: false }); ok(X.has(X.v, 'knockup') && X.dmgTo() > 0, '안 뜸'); });
add('Rakan', 'E 아군 보호막 + 아군에게 · 5초 안에 한 번 더', T => { const X = T.arena('Rakan', 'Garen', { dist: 3, allies: ['Jinx'] }); const J = X.A[1]; J.pos = [X.a.pos[0] - 3, X.a.pos[1]]; X.cast('E', { stage: 0, ally: J }); ok(J.sh && J.sh.v > 0 && Sim.dist(X.a.pos, J.pos) < 1.5, '보호막 · 이동 없음'); X.run(1, { act: false }); ok(X.ready('E', { stage: 1 }), '두 번째 안 됨'); });
add('Rakan', 'R 부딪힌 적 매혹', T => { const X = T.arena('Rakan', 'Garen', { dist: 2, lvl: 11 }); X.cast('R'); X.run(.5, { act: false }); ok(X.has(X.v, 'charm') && X.dmgTo() > 0 && X.has(X.a, 'ms'), '매혹 없음'); });
add('Rakan', '패시브: 깃털 보호막 (맞힐수록 빨리)', T => { const X = T.arena('Rakan', 'Garen', { dist: 2 }); Kit3.S.Rakan.P.fight(X.g, X.a, X.f); ok(X.a.sh && X.a.sh.v > 0, '보호막 없음'); const p = Kit3.st(X.a).pAt; hitP(X); ok(Kit3.st(X.a).pAt === p - 1, '쿨 감소 없음'); });

add('Rammus', 'E 도발 (1.2~2초)', T => { const X = T.arena('Rammus', 'Garen', { dist: 1.5 }); X.cast('E'); ok(X.has(X.v, 'taunt') && stOf(X, X.v, 'taunt') >= 1.15, '도발 ' + stOf(X, X.v, 'taunt')); });
add('Rammus', 'W 방어 증가 · 평타를 치면 반사 피해', T => { const X = T.arena('Rammus', 'Garen', { dist: 1 }); X.cast('W'); ok(X.has(X.a, 'arm'), '방어 증가 없음'); Sim3.deal(X.g, X.v, X.a, .05, X.f, { tag: 'auto' }); ok(X.dmgTo() > 0, '반사 없음'); });
add('Rammus', 'Q 굴러가서 부딪히면 기절 · 둔화 · W를 끝낸다', T => {
  const X = T.arena('Rammus', 'Garen', { dist: 6 }); X.cast('W'); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('Q'); ok(X.dmgTo() === 0 && !X.has(X.a, 'ramW'), '바로 부딪힘 · W 남음');
  let n = 0; while (!X.dmgTo() && n++ < 16) X.run(.25, { act: false }); ok(X.dmgTo() > 0 && X.has(X.v, 'stun') && X.has(X.v, 'ms'), 'Q 효과'); ok(n > 1 && n < 12, '구른 시간 ' + n * .25 + ' (거리 ' + d0 + ')'); ok(!Kit3.st(X.a).roll, '구르기 안 끝남');
});
add('Rammus', 'Q 구르기는 갈수록 빨라진다', T => { const X = T.arena('Rammus', 'Garen', { dist: 10 }); X.cast('Q'); const p0 = [...X.a.pos]; X.run(.5, { act: false }); const s1 = Sim.dist(p0, X.a.pos); const p1 = [...X.a.pos]; X.run(.5, { act: false }); ok(Sim.dist(p1, X.a.pos) > s1 * 1.05, `${s1} → ${Sim.dist(p1, X.a.pos)}`); });
add('Rammus', 'R 구르기 중이면 띄움 · 아니면 둔화만', T => { const X = T.arena('Rammus', 'Garen', { dist: 3, lvl: 11 }); X.cast('R'); ok(!X.has(X.v, 'knockup') && X.has(X.v, 'ms'), '구르기 없이 뜸'); const Y = T.arena('Rammus', 'Garen', { dist: 9, lvl: 11 }); Y.cast('Q'); Y.run(.25, { act: false }); Y.v.pos = [Y.a.pos[0] + 4, Y.a.pos[1]]; Y.cast('R'); ok(Y.has(Y.v, 'knockup') && !Kit3.st(Y.a).roll, '구르기 중 안 뜸'); });

add('RekSai', 'W 땅속 (폼 스킬) ↔ 솟구치기 띄움', T => { const X = T.arena('RekSai', 'Garen', { dist: 1.5 }); ok(X.ready('Q') && !X.ready('Q2'), '땅 위 스킬'); X.cast('W'); ok(Kit3.st(X.a).form === 'B' && X.ready('Q2') && !X.ready('Q'), '땅속 스킬'); X.cast('W2'); ok(Kit3.st(X.a).form === '' && X.has(X.v, 'knockup'), '솟구치기'); });
add('RekSai', 'E 분노 가득이면 125% 고정 피해 (분노 소모)', T => { const X = T.arena('RekSai', 'Ornn', { dist: 1 }); Kit3.st(X.a).res = 0; X.cast('E'); const d1 = X.dmgTo(); X.heal(); X.reset(); Kit3.st(X.a).res = 100; X.cast('E'); ok(X.dmgTo() > d1 * 1.4 && Kit3.st(X.a).res < 100, `${d1} → ${X.dmgTo()} 분노 ${Kit3.st(X.a).res}`); });
add('RekSai', 'R 먹잇감 표식(피해 준 대상)에게만', T => { const X = T.arena('RekSai', 'Garen', { dist: 3, lvl: 11 }); ok(!Kit3.hitsOf(X.a, X.sk('R'), X.v.pos, X.v, X.V).length, '표식 없이 대상'); hitP(X); ok(Kit3.hitsOf(X.a, X.sk('R'), X.v.pos, X.v, X.V).length === 1, '표식 뒤 대상 없음'); X.heal(); X.cast('R'); ok(X.has(X.a, 'untarget'), '땅속 아님'); X.run(1, { act: false }); ok(X.dmgTo() > 0, '피해 없음'); });
add('RekSai', 'W 파고들면 분노를 3초에 걸쳐 써서 회복', T => { const X = T.arena('RekSai', 'Garen', { dist: 4 }); X.a.hp = .5; Kit3.st(X.a).res = 100; X.cast('W'); ok(X.a.hp === .5, '바로 회복'); X.run(1.5, { act: false }); const h1 = X.a.hp; ok(h1 > .5 && Kit3.st(X.a).res > 30 && Kit3.st(X.a).res < 70, `반쯤 ${h1} 분노 ${Kit3.st(X.a).res}`); X.run(1.75, { act: false }); ok(X.a.hp > h1 && Kit3.st(X.a).res < 1, '다 안 씀'); });
add('RekSai', 'Q 다음 평타 3번 강화 · 공속', T => { const X = T.arena('RekSai', 'Garen', { dist: 1 }); X.cast('Q'); ok(X.has(X.a, 'as') && Kit3.st(X.a).next[0].n === 3, '강화 없음'); });

add('Rell', 'W 내려찍기(기절) → 내린 상태 · W2 올라타기', T => { const X = T.arena('Rell', 'Garen', { dist: 2.5 }); X.cast('W'); ok(Kit3.st(X.a).form === 'D' && X.has(X.v, 'stun') && X.a.sh, '내려찍기'); ok(X.ready('W2') && !X.ready('W'), '폼 스킬'); X.cast('W2'); ok(Kit3.st(X.a).form === '' && Kit3.st(X.a).next.length === 1, '올라타기'); });
add('Rell', 'Q 보호막 파괴 + 기절', T => { const X = T.arena('Rell', 'Garen', { dist: 2 }); X.v.sh = { v: .3, until: X.g.t + 10 }; X.cast('Q'); ok(!X.v.sh && X.has(X.v, 'stun') && X.dmgTo() > 0, '보호막 남음'); });
add('Rell', '패시브: 방어 · 마저 깎기 중첩 (자신이 가져감)', T => { const X = T.arena('Rell', 'Garen', { dist: 1 }); hitP(X, 3); ok(Kit3.mark(X.v, 'rellP', X.a) === 3 && Kit3.sum(X.v, 'arm', X.g.tt) < -.08 && Kit3.sum(X.a, 'armF', X.g.tt) > 0, '깎기 없음'); });
add('Rell', 'R 끌어당김 + 0.25초마다 피해', T => { const X = T.arena('Rell', 'Garen', { dist: 3, lvl: 11 }); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('R'); ok(Sim.dist(X.a.pos, X.v.pos) < d0 - .8, '안 끌림'); X.run(.25, { act: false }); const d1 = X.dmgTo(); X.run(.5, { act: false }); ok(d1 > 0 && X.dmgTo() > d1 * 2.5, `${d1} → ${X.dmgTo()}`); });

add('Renata', 'Q 속박 → 다시 쓰면 던져서 부딪힌 적 기절', T => {
  const X = T.arena('Renata', 'Garen', { dist: 4, foes: ['Ornn'] }); X.cast('Q', { stage: 0 }); ok(X.has(X.v, 'root'), '속박 없음');
  const h = Sim.fountain('B'), dx = h[0] - X.v.pos[0], dy = h[1] - X.v.pos[1], l = Math.hypot(dx, dy); const O = X.V[1]; O.pos = [X.v.pos[0] + dx / l * 1.6, X.v.pos[1] + dy / l * 1.6];
  X.run(.5, { act: false }); ok(X.ready('Q', { stage: 1 }), '다시 쓰기 안 됨'); X.cast('Q', { stage: 1 }); ok(X.has(O, 'stun'), '부딪힌 적 기절 없음');
});
add('Renata', 'W 죽을 피해에 되살아났다가 불타 죽는다', T => { const X = T.arena('Renata', 'Garen', { dist: 4, allies: ['Jinx'] }); const J = X.A[1]; X.cast('W', { ally: J }); Sim3.deal(X.g, X.v, J, 2, X.f, { tag: 'auto' }); ok(!J.dead && J.hp > .9, '안 살아남'); X.run(.5, { act: false }); ok(!X.has(J, 'stasis') && J.hp < 1, '불타지 않음'); X.run(4, { act: false }); ok(J.dead, '안 죽음 ' + J.hp); });
add('Renata', 'W 불타는 중 처치에 관여하면 살아남는다 (체력 20%)', T => { const X = T.arena('Renata', 'Garen', { dist: 4, allies: ['Jinx'] }); const J = X.A[1]; X.cast('W', { ally: J }); Sim3.deal(X.g, X.v, J, 2, X.f, { tag: 'auto' }); X.run(.5, { act: false }); J.a = (J.a || 0) + 1; X.run(4, { act: false }); ok(!J.dead && Math.abs(J.hp - .2) < .01, '죽음 ' + J.hp); });
add('Renata', '영향력: 아군 챔피언이 표식 대상을 치면 바로 터진다', T => { const X = T.arena('Renata', 'Garen', { dist: 4, allies: ['Jinx'] }); const J = X.A[1]; hitP(X); ok(Kit3.mark(X.v, 'lev', X.a), '표식 없음'); X.heal(); Sim3.deal(X.g, J, X.v, .01, X.f, { tag: 'auto' }); ok(!Kit3.mark(X.v, 'lev', X.a) && X.dmgTo() > CStats.now(X.v).maxHP * .015, '안 터짐 ' + X.dmgTo()); });
add('Renata', 'E 적 피해 · 둔화 · 자신 보호막', T => { const X = T.arena('Renata', 'Garen', { dist: 3 }); X.cast('E'); ok(X.dmgTo() > 0 && X.has(X.v, 'ms') && X.a.sh && X.a.sh.v > 0, 'E 효과'); });
add('Renata', 'R 광폭화: 맞은 적이 자기 편을 친다', T => { const X = T.arena('Renata', 'Garen', { dist: 4, lvl: 11, foes: ['Ornn'] }); const O = X.V[1]; O.pos = [X.v.pos[0] + .6, X.v.pos[1]]; X.cast('R', { tg: O }); ok(X.has(O, 'taunt') || X.has(X.v, 'taunt'), '광폭화 없음'); X.run(1, { act: false }); ok(X.dmgTo(O) + X.dmgTo(X.v) > 0, '자기 편 안 침'); });

add('Renekton', '분노 50 이상이면 Q 강화 (분노 소모 · 회복 늘어남)', T => { const X = T.arena('Renekton', 'Garen', { dist: 1.5 }); Kit3.st(X.a).res = 0; X.cast('Q'); const d1 = X.dmgTo(); ok(Kit3.st(X.a).res >= 10, '분노 안 참'); X.heal(); X.reset(); Kit3.st(X.a).res = 60; X.cast('Q'); ok(X.dmgTo() > d1 * 1.3 && Kit3.st(X.a).res === 10, `${d1} → ${X.dmgTo()} 분노 ${Kit3.st(X.a).res}`); });
add('Renekton', 'W 다음 평타가 두 번 쳐서 기절 0.75초 · 강화면 1.5초 + 보호막 파괴', T => {
  const X = T.arena('Renekton', 'Garen', { dist: 1.5 }); hitP(X); const d0 = X.dmgTo(); X.heal(); Kit3.st(X.a).res = 0; X.cast('W'); ok(!X.has(X.v, 'stun'), '평타 전 기절'); hitP(X); const s1 = stOf(X, X.v, 'stun'); ok(X.dmgTo() > d0 * 1.4, `평타 ${d0} · W ${X.dmgTo()}`);
  Kit3.clear(X.v, () => true); X.reset(); X.v.sh = { v: .3, until: X.g.t + 10 }; Kit3.st(X.a).res = 50; X.cast('W'); hitP(X); ok(s1 > .6 && s1 < .9 && stOf(X, X.v, 'stun') > 1.3 && !X.v.sh, `${s1} · ${stOf(X, X.v, 'stun')}`);
});
add('Renekton', 'E 자르기가 맞아야 토막내기', T => { const X = T.arena('Renekton', 'Garen', { dist: 2 }); X.cast('E', { stage: 0 }); ok(X.dmgTo() > 0, '자르기 피해'); X.run(.5, { act: false }); ok(Kit3.S.Renekton.E.stages[1].when(X.g, X.f, X.a, X.V) !== null, '토막내기 안 됨'); Kit3.st(X.a).slice = 0; ok(Kit3.S.Renekton.E.stages[1].when(X.g, X.f, X.a, X.V) === null, '빗나가도 토막내기'); });
add('Renekton', 'R 추가 체력(15초 뒤 빠짐) · 주변 피해 · 분노', T => { const X = T.arena('Renekton', 'Garen', { dist: 1.5, lvl: 11 }); const h0 = CStats.now(X.a).maxHP; Kit3.st(X.a).res = 0; X.cast('R'); ok(CStats.now(X.a).maxHP > h0 + 250 && X.a.hp === 1 && Kit3.st(X.a).res >= 20, 'R 효과'); X.run(2, { act: false }); ok(X.dmgTo() > 0, '주변 피해 없음'); X.run(13.5, { act: false }); ok(Math.abs(CStats.now(X.a).maxHP - h0) < 1, '체력 안 빠짐'); });

add('Rengar', '기본 스킬마다 사나움 1 · 4면 다음 스킬 강화(E 속박) 후 0', T => { const X = T.arena('Rengar', 'Garen', { dist: 3 }); Kit3.st(X.a).res = 0; X.cast('E'); ok(Kit3.st(X.a).res === 1 && !X.has(X.v, 'root') && X.has(X.v, 'ms'), '평소 E'); Kit3.clear(X.v, () => true); X.reset(); Kit3.st(X.a).res = 4; X.cast('E'); ok(X.has(X.v, 'root') && Kit3.st(X.a).res === 0 && X.has(X.a, 'ms'), '강화 E'); });
add('Rengar', 'W 회색 체력 회복 · 강화면 정화', T => { const X = T.arena('Rengar', 'Garen', { dist: 1.5 }); Sim3.deal(X.g, X.v, X.a, .3, X.f, { tag: 'auto' }); const h0 = X.a.hp; Kit3.add(X.g, X.a, 'root', 1, 2, X.v); Kit3.st(X.a).res = 4; X.cast('W'); ok(X.a.hp > h0 + .05 && !X.has(X.a, 'root'), `회복 ${h0} → ${X.a.hp} · 속박 ${X.has(X.a, 'root')}`); });
add('Rengar', 'R 다음 평타 100% AD 추가 + 방어력 감소', T => { const X = T.arena('Rengar', 'Garen', { dist: 1, lvl: 11 }); X.cast('R'); ok(X.has(X.a, 'rgR') && X.has(X.a, 'ms'), 'R 효과'); hitP(X); ok(Kit3.sum(X.v, 'armF', X.g.tt) < 0 && !X.has(X.a, 'rgR'), '방어력 감소 없음'); });
add('Rengar', 'R 2초 뒤 위장 → 가까운 적에게 도약 · 사나움은 10초 쉬면 사라짐', T => {
  const X = T.arena('Rengar', 'Garen', { dist: 5, lvl: 11 }); X.cast('R'); X.run(1.5, { act: false }); ok(!X.has(X.a, 'untarget'), '바로 위장'); const d0 = Sim.dist(X.a.pos, X.v.pos); X.run(.75, { act: false }); ok(X.has(X.a, 'untarget') && Sim.dist(X.a.pos, X.v.pos) < Math.min(d0, 3), '위장 · 도약 ' + Sim.dist(X.a.pos, X.v.pos));
  X.cast('E', { force: 1 }); ok(!X.has(X.a, 'untarget') && !X.has(X.a, 'rgR'), 'E를 써도 R 남음');
  const Y = T.arena('Rengar', 'Garen', { dist: 3 }); Kit3.st(Y.a).res = 3; Kit3.st(Y.a).cbt = Y.g.tt; Y.run(5, { act: false }); ok(Kit3.st(Y.a).res === 3, '5초에 사라짐'); Y.run(6, { act: false }); ok(Kit3.st(Y.a).res === 0, '10초 뒤 남음');
});
add('Rengar', 'Q 다음 평타 추가 피해 · 강화면 공속 크게', T => { const X = T.arena('Rengar', 'Garen', { dist: 1, lvl: 11 }); hitP(X); const d0 = X.dmgTo(); X.heal(); Kit3.st(X.a).res = 0; X.cast('Q'); hitP(X); ok(X.dmgTo() > d0 * 1.5, `평타 ${d0} Q ${X.dmgTo()}`); const a1 = Kit3.sum(X.a, 'as', X.g.tt); X.reset(); Kit3.st(X.a).res = 4; X.cast('Q'); ok(Kit3.sum(X.a, 'as', X.g.tt) > a1 + .5, '강화 공속'); });

add('Riven', 'Q 3번 · 3번째만 띄운다', T => { const X = T.arena('Riven', 'Garen', { dist: 2 }); const up = () => X.has(X.v, 'knockup'); X.cast('Q', { stage: 0 }); ok(!up(), '1번째 띄움'); X.run(.5, { act: false }); X.cast('Q', { stage: 1 }); ok(!up(), '2번째 띄움'); X.run(.5, { act: false }); X.cast('Q', { stage: 2 }); ok(up(), '3번째 안 띄움'); ok(X.a.cd2.Q > X.g.tt + 5, '쿨 없음'); });
add('Riven', '스킬마다 룬 충전 · 평타가 소모해 추가 피해', T => { const X = T.arena('Riven', 'Garen', { dist: 1 }); hitP(X); const d0 = X.dmgTo(); X.heal(); X.cast('W'); ok(Kit3.stk(X.a, 'rc') === 1, '충전 없음'); X.heal(); hitP(X); ok(Kit3.stk(X.a, 'rc') === 0 && X.dmgTo() > d0 * 1.2, `${d0} → ${X.dmgTo()}`); });
add('Riven', 'R 공격력 증가 · 바람 가르기는 잃은 체력 비례', T => {
  const X = T.arena('Riven', 'Garen', { dist: 3, lvl: 11 }); const ad0 = Kit3.stat(X.a).ad; X.cast('R', { stage: 0 }); ok(Kit3.stat(X.a).ad > ad0 * 1.2, '공격력 그대로'); X.run(.5, { act: false });
  X.cast('R', { stage: 1 }); const d1 = X.dmgTo(); X.heal(); Kit3.st(X.a).re.R = { stage: 1, at: X.g.tt - 1, until: X.g.tt + 10, t0: X.g.tt }; X.v.hp = .25; const h0 = X.v.hp; X.cast('R', { stage: 1 }); const d2 = Math.round((h0 - X.v.hp) * CStats.now(X.v).maxHP); ok(d2 > d1 * 2.2, `가득 ${d1} · 25% ${d2}`);
});
add('Riven', 'W 기절', T => { const X = T.arena('Riven', 'Garen', { dist: 1.2 }); X.cast('W'); ok(X.has(X.v, 'stun'), '기절 없음'); });

add('Rumble', '열기 50 이상 위험 구역: 기본 스킬 50% 강화', T => { const X = T.arena('Rumble', 'Garen', { dist: 3 }); Kit3.st(X.a).res = 0; X.cast('E'); const d1 = X.dmgTo(); ok(Kit3.st(X.a).res === 20, '열기 ' + Kit3.st(X.a).res); X.heal(); X.reset(); Kit3.clear(X.v, () => true); Kit3.takeMark(X.v, 'rumE', X.a); Kit3.st(X.a).res = 60; X.cast('E'); ok(X.dmgTo() > d1 * 1.35, `${d1} → ${X.dmgTo()}`); });
add('Rumble', '열기 150 과열: 스킬 못 씀 · 평타 강화', T => { const X = T.arena('Rumble', 'Garen', { dist: 1 }); Kit3.st(X.a).res = 140; X.cast('W'); ok(!X.ready('Q') && !X.ready('E'), '과열인데 스킬'); hitP(X); const d1 = X.dmgTo(); ok(X.has(X.a, 'as') && d1 > 0, '과열 공속 없음'); });
add('Rumble', 'E 작살 중첩: 마저 감소 · 둔화가 두 배', T => { const X = T.arena('Rumble', 'Garen', { dist: 3 }); Kit3.st(X.a).res = 0; X.cast('E'); const m1 = Kit3.sum(X.v, 'mr', X.g.tt); X.reset(); X.run(.5, { act: false }); Kit3.st(X.a).res = 0; X.cast('E'); ok(Kit3.sum(X.v, 'mr', X.g.tt) < m1 * 1.9, `${m1} → ${Kit3.sum(X.v, 'mr', X.g.tt)}`); });
add('Rumble', 'R 불바다: 0.75초 뒤 0.5초마다 피해 · 둔화 · 선 밖은 안 맞음', T => {
  const X = T.arena('Rumble', 'Garen', { dist: 4, lvl: 11, foes: ['Ornn'] }); const O = X.V[1]; O.pos = [X.v.pos[0] + 6, X.v.pos[1] + 6]; X.cast('R'); ok(X.dmgTo() === 0, '바로 피해'); X.run(1, { act: false }); const d1 = X.dmgTo(); X.run(1, { act: false });
  ok(d1 > 0 && X.dmgTo() > d1 * 2.5 && X.has(X.v, 'ms'), `불바다 ${d1} → ${X.dmgTo()}`); ok(X.dmgTo(O) === 0, '선 밖 적이 맞음');
});
add('Rumble', 'Q 화염방사: 바라보는 쪽 부채꼴만 · 0.25초마다', T => { const X = T.arena('Rumble', 'Garen', { dist: 2, foes: ['Ornn'] }); const O = X.V[1]; O.pos = [X.a.pos[0] - 2, X.a.pos[1] + .2]; X.a.hitTo = X.v; X.a.hitAt = X.g.t + 9; Kit3.st(X.a).res = 0; X.cast('Q'); X.run(.5, { act: false }); const d1 = X.dmgTo(); X.run(.5, { act: false }); ok(d1 > 0 && X.dmgTo() > d1 * 1.5, `${d1} → ${X.dmgTo()}`); ok(X.dmgTo(O) === 0, '뒤 적이 맞음'); });

add('Ryze', 'W · E가 Q 재사용 대기 초기화 · 룬 2개면 Q 이동 속도', T => { const X = T.arena('Ryze', 'Garen', { dist: 3 }); X.cast('Q'); ok(!X.ready('Q'), 'Q 쿨 없음'); X.cast('E'); ok(X.ready('Q'), 'E 뒤 초기화 안 됨'); X.cast('W'); X.cast('Q'); ok(X.has(X.a, 'ms') && Kit3.stk(X.a, 'rune') === 0, '룬 이동 속도'); });
add('Ryze', 'E 흐름 표식 → W 속박 (표식 소모) · 표식 없으면 둔화', T => { const X = T.arena('Ryze', 'Garen', { dist: 3 }); X.cast('W'); ok(!X.has(X.v, 'root') && X.has(X.v, 'ms'), '표식 없이'); Kit3.clear(X.v, () => true); X.reset(); X.cast('E'); ok(Kit3.mark(X.v, 'flux', X.a), '표식 없음'); X.cast('W'); ok(X.has(X.v, 'root') && !Kit3.mark(X.v, 'flux', X.a), '속박 없음'); });
add('Ryze', 'Q 흐름 대상에게 강화', T => { const X = T.arena('Ryze', 'Garen', { dist: 3, lvl: 11 }); X.cast('Q'); const d1 = X.dmgTo(); X.heal(); X.reset(); Kit3.addMark(X.g, X.a, X.v, 'flux', 1, 1, 4); X.cast('Q'); ok(X.dmgTo() > d1 * 1.4, `${d1} → ${X.dmgTo()}`); });
add('Ryze', '패시브: 주문력 100당 최대 마나 10% · 추가 마나 계수', T => {
  const X = T.arena('Ryze', 'Garen', { dist: 3, items: [{ n: "Archangel's Staff" }] }), Y = T.arena('Ryze', 'Garen', { dist: 3, items: [{ n: "Archangel's Staff" }, { n: "Rabadon's Deathcap" }] });
  const m0 = X.a.mpMax ? CStats.now(X.a).mpMax : 0, m1 = CStats.now(Y.a).mpMax, ap = CStats.now(Y.a).ap, base0 = m0 / (1 + .1 * CStats.now(X.a).ap / 100);
  ok(Math.abs(m1 - base0 * (1 + .1 * ap / 100)) < 2, `마나 ${m0} → ${m1} (주문력 ${ap})`);
});
add('Ryze', 'R 2초 뒤 주변 아군과 함께 순간 이동', T => { const X = T.arena('Ryze', 'Garen', { dist: 3, lvl: 11, allies: ['Jinx'] }); const J = X.A[1]; J.pos = [X.a.pos[0], X.a.pos[1] + .8]; const to = [X.a.pos[0] - 6, X.a.pos[1]]; X.cast('R', { to }); ok(Sim.dist(X.a.pos, to) > 3, '바로 이동'); X.run(2.25, { act: false }); ok(Sim.dist(X.a.pos, to) < 1.5 && Sim.dist(J.pos, to) < 1.5, '이동 안 함'); });
