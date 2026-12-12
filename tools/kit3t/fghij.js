// Kit3 테스트: F · G · H · I · J  (가렌 · 징크스를 시험할 때는 상대를 Ornn으로 — 실험장 채움 목록에 둘 다 있다)
const { add, ok } = { add: Kit3Test.add.bind(Kit3Test), ok: Kit3Test.ok };
const hit = (X, n = 1, a = X.a, v = X.v) => { for (let i = 0; i < n; i++) Kit3.oneHit(X.g, a, v, X.f, {}, CStats.now(a)); };
const clr = (q, type) => { Kit3.clear(q, x => x.type === type); q.cc = 0; };
const zones = X => (X.g.k3z || []).filter(z => z.a === X.a && z.until > X.g.tt);
const unitsOf = (X, name) => Kit3.st(X.a).units.filter(u => u.name === name && u.until > X.g.tt);

// ---------- 피들스틱 ----------
add('Fiddlesticks', 'Q 공포 · 공포에 걸렸던 대상에게는 공포 없이 2배', T => {
  const X = T.arena('Fiddlesticks', 'Garen', { dist: 3 }); X.cast('Q'); ok(X.has(X.v, 'fear') && X.has(X.v, 'ms'), '공포 · 둔화 없음'); const d1 = X.dmgTo();
  X.heal(); X.reset(); clr(X.v, 'fear'); X.cast('Q'); ok(!X.has(X.v, 'fear'), '다시 공포'); ok(X.dmgTo() > d1 * 1.8, `${d1} → ${X.dmgTo()}`); });
add('Fiddlesticks', 'W 2초 채널링 피해 · 회복 · 끝까지 하면 쿨 60% 반환', T => {
  const X = T.arena('Fiddlesticks', 'Garen', { dist: 2 }); X.a.hp = .5; X.cast('W'); const cd0 = X.a.cd2.W - X.g.tt; X.run(2.25, { act: false });
  ok(X.dmgTo() > 0 && X.a.hp > .5, `피해 ${X.dmgTo()} 체력 ${X.a.hp}`); ok(X.a.cd2.W - X.g.tt < cd0 * .5, '쿨 반환 없음 ' + (X.a.cd2.W - X.g.tt).toFixed(1)); });
add('Fiddlesticks', 'E 가운데 맞으면 침묵', T => { const X = T.arena('Fiddlesticks', 'Garen', { dist: 4 }); X.cast('E'); ok(X.has(X.v, 'silence') && X.has(X.v, 'ms'), '침묵 · 둔화 없음'); });
add('Fiddlesticks', 'R 1.5초 채널링 뒤 순간 이동 · 5초 폭풍', T => {
  const X = T.arena('Fiddlesticks', 'Garen', { dist: 5, lvl: 11 }); const p0 = [...X.a.pos]; X.cast('R'); X.run(1, { act: false }); ok(Sim.dist(p0, X.a.pos) < .1 && X.dmgTo() === 0, '채널링 전에 이동 · 피해');
  X.run(.75, { act: false }); ok(Sim.dist(X.a.pos, X.v.pos) < 1.5, '이동 안 함'); X.run(3, { act: false }); ok(X.dmgTo() > 300, '폭풍 피해 ' + X.dmgTo()); });
add('Fiddlesticks', '패시브 매복: 적 챔피언 시야 밖 + 2.5초 전투 밖이면 켜지고 · 보이면 1초 뒤 꺼진다 · 방금 싸웠으면 안 켜짐', T => {
  const X = T.arena('Fiddlesticks', 'Garen', { dist: 12 }), P = Kit3.S.Fiddlesticks.P; P.tick(X.g, X.a); ok(Kit3.st(X.a).amb, '시야 밖인데 매복 아님');
  X.a.pos = [X.v.pos[0] - 4, X.v.pos[1]]; X.g.tt += .5; P.tick(X.g, X.a); ok(Kit3.st(X.a).amb, '유예 없음'); X.g.tt += 1; P.tick(X.g, X.a); ok(!Kit3.st(X.a).amb, '보이는데 매복');
  const Y = T.arena('Fiddlesticks', 'Garen', { dist: 12 }); Kit3.st(Y.a).cT = Y.g.tt - 1; P.tick(Y.g, Y.a); ok(!Kit3.st(Y.a).amb, '방금 싸웠는데 매복'); });
add('Fiddlesticks', '패시브: 숨어 있다 쓴 첫 피해 스킬은 공포', T => { const X = T.arena('Fiddlesticks', 'Garen', { dist: 4 }); Kit3.st(X.a).amb = true; X.cast('E'); ok(X.has(X.v, 'fear'), '공포 없음'); X.reset(); clr(X.v, 'fear'); Kit3.clear(X.v, () => true); X.v.k3.mk = {}; X.cast('E'); ok(!X.has(X.v, 'fear'), '두 번째도 공포'); });

// ---------- 피오라 ----------
const fioSet = (X, d, at = 0) => { Kit3.st(X.v).fioV = { [X.a.c + X.a.side]: { d, at: X.g.tt + at, until: X.g.tt + at + 15 } }; };   // 급소 방향 (0 동 · 1 남 · 2 서 · 3 북 — 피오라는 서쪽에 선다)
add('Fiora', '급소: 드러난 방향에서 치면 고정 피해 · 회복, 터진 뒤 1.75초는 다음 급소 없음', T => {
  const X = T.arena('Fiora', 'Garen', { dist: 1 }); X.a.hp = .5; fioSet(X, 2); hit(X); const d1 = X.dmgTo(); ok(X.a.hp > .5, '급소 회복 없음');
  const m = X.v.k3.fioV[X.a.c + X.a.side]; ok(m.at > X.g.tt + 1.5 && m.d !== 2, '다음 급소 ' + JSON.stringify(m)); X.heal(); hit(X); ok(X.dmgTo() < d1 * .8, `첫 타 ${d1} 둘째 ${X.dmgTo()}`); });
add('Fiora', '급소가 반대쪽이면 평타 두 번 돌아 들어간 뒤 셋째에 터진다 · Q는 바로 급소 쪽으로', T => {
  const X = T.arena('Fiora', 'Garen', { dist: 1 }); fioSet(X, 0); hit(X); const d1 = X.dmgTo(); hit(X); ok(X.v.k3.fioV[X.a.c + X.a.side].d === 0, '돌다 터짐');
  const e = X.a.pos[0] - X.v.pos[0]; ok(e > .5, '동쪽으로 안 돎 ' + e.toFixed(2)); X.heal(); hit(X); ok(X.dmgTo() > d1 * 1.3, `돌기 ${d1} 터짐 ${X.dmgTo()}`);
  const Y = T.arena('Fiora', 'Garen', { dist: 2.5 }); fioSet(Y, 0); Y.a.hp = .5; Y.cast('Q'); ok(Y.a.pos[0] > Y.v.pos[0] && Y.a.hp > .5, 'Q 급소 안 찌름'); });
add('Fiora', 'R 급소 4개 모두 터뜨리면 승리의 춤 (회복 지역)', T => {
  const X = T.arena('Fiora', 'Garen', { dist: 1, lvl: 11 }); X.cast('R'); X.run(.5, { act: false }); X.reset(); X.cast('Q'); ok(X.v.k3.fioR.left.length === 3, 'Q 급소 ' + X.v.k3.fioR.left);
  for (let i = 0; i < 8 && X.v.k3.fioR.left.length; i++) hit(X); ok(!X.v.k3.fioR.left.length, '남은 급소 ' + X.v.k3.fioR.left); ok(zones(X).length === 1, '승리 지역 없음'); });
add('Fiora', 'W 받아치기: 피해 무효 · 이동 불가 상태이상을 막으면 기절, 피해만 막으면 둔화', T => {
  const X = T.arena('Fiora', 'Garen', { dist: 3 }); X.cast('W'); Sim3.deal(X.g, X.v, X.a, .3, X.f, { tag: 'skill:Q' }); ok(X.a.hp === 1, '피해 받음'); Kit3.add(X.g, X.a, 'stun', 1, 1, X.v); ok(!X.has(X.a, 'stun'), '기절 먹음'); X.run(.5, { act: false }); ok(X.has(X.v, 'stun'), '기절 없음');
  const Y = T.arena('Fiora', 'Garen', { dist: 3 }); Y.cast('W'); Sim3.deal(Y.g, Y.v, Y.a, .3, Y.f, { tag: 'skill:Q' }); Kit3.add(Y.g, Y.a, 'ms', -.3, 1, Y.v); Y.run(.5, { act: false }); ok(!Y.has(Y.v, 'stun') && Y.has(Y.v, 'ms'), '피해만 막았는데 기절'); });
add('Fiora', 'E 두 번째 평타 치명타', T => { const X = T.arena('Fiora', 'Garen', { dist: 1 }); fioSet(X, 0, 99); X.cast('E'); hit(X); ok(X.has(X.v, 'ms'), '첫 타 둔화 없음'); X.heal(); hit(X); const c = X.dmgTo(); X.heal(); hit(X); ok(c > X.dmgTo() * 1.4, `치명타 ${c} 보통 ${X.dmgTo()}`); });

// ---------- 피즈 ----------
add('Fizz', '패시브: 받는 피해 고정 감소', T => { const X = T.arena('Fizz', 'Garen', { dist: 2 }); const m = CStats.now(X.a).maxHP; Sim3.deal(X.g, X.v, X.a, 40 / m, X.f, { tag: 'auto' }); ok((1 - X.a.hp) * m < 37, '감소 없음 ' + ((1 - X.a.hp) * m).toFixed(1)); });
add('Fizz', 'E 대상 지정 불가 → 0.75초 뒤 착지 피해', T => { const X = T.arena('Fizz', 'Garen', { dist: 2 }); X.cast('E'); ok(X.has(X.a, 'untarget') && X.dmgTo() === 0, '바로 피해 · 지정 가능'); X.run(1, { act: false }); ok(X.dmgTo() > 0 && X.has(X.v, 'ms'), '착지 피해 없음'); });
add('Fizz', 'R 2초 뒤 상어 · 멀리 던질수록 강함 · 붙은 대상 띄움', T => {
  const X = T.arena('Fizz', 'Garen', { dist: 2.5, lvl: 11 }); X.cast('R'); ok(X.dmgTo() === 0, '바로 피해'); X.run(2.25, { act: false }); ok(X.has(X.v, 'knockup'), '안 뜸'); const d1 = X.dmgTo();
  X.heal(); X.reset(); clr(X.v, 'knockup'); X.v.pos = [X.a.pos[0] + 7.5, X.a.pos[1]]; X.cast('R'); X.run(2.25, { act: false }); ok(X.dmgTo() > d1 * 1.4, `가까이 ${d1} 멀리 ${X.dmgTo()}`); });   // 같은 경기장 (선수 손맛이 같게)
add('Fizz', 'W 다음 평타 강화 → 5초 평타 추가 피해 · 평타 출혈', T => { const X = T.arena('Fizz', 'Garen', { dist: 1 }); X.cast('W'); hit(X); ok(Kit3.st(X.a).fw > X.g.tt, '5초 강화 없음'); ok((X.v.dots || []).some(d => d.id === 'fizW'), '출혈 없음'); });

// ---------- 갈리오 ----------
add('Galio', 'W 1.25초 모아 도발 · 피해 감소(마법 > 물리) · 끊기면 모은 만큼 바로 터진다', T => {
  const X = T.arena('Galio', 'Garen', { dist: 1.5 }), hurt = d => { X.a.hp = 1; Kit3.st(X.a).mSh = null; Kit3.hurt(X.g, X.v, X.a, d, X.f, 'skill:Q'); const r = 1 - X.a.hp; X.a.hp = 1; return r; };
  const m0 = hurt({ m: 200 }), p0 = hurt({ p: 200 }); X.cast('W'); ok(Kit3.st(X.a).gwDR > X.g.tt, '피해 감소 없음'); const m1 = hurt({ m: 200 }), p1 = hurt({ p: 200 });
  ok(m1 < m0 * .8 && p1 < p0 && p1 / p0 > m1 / m0, `마법 ${m0.toFixed(3)} → ${m1.toFixed(3)} 물리 ${p0.toFixed(3)} → ${p1.toFixed(3)}`);
  X.run(1.25, { act: false }); ok(X.has(X.v, 'taunt') && X.dmgTo() > 0, '도발 없음'); const d1 = X.dmgTo();
  const Y = T.arena('Galio', 'Garen', { dist: 1.5 }); Y.cast('W'); Y.run(.25, { act: false }); Kit3.add(Y.g, Y.a, 'stun', 1, 1, Y.v); ok(Y.has(Y.v, 'taunt') && !Kit3.st(Y.a).chan, '끊겼는데 안 터짐'); ok(Y.dmgTo() > 0 && Y.dmgTo() < d1, `덜 모음 ${Y.dmgTo()} 다 모음 ${d1}`); });
add('Galio', 'W 패시브: 마법 보호막은 마법 피해만 막고 · 피해 없이 지나면 다시 찬다', T => {
  const X = T.arena('Galio', 'Garen', { dist: 2 }); ok(Kit3.st(X.a).mSh && Kit3.st(X.a).mSh.v > .05, '보호막 없음'); Kit3.hurt(X.g, X.v, X.a, { m: 60 }, X.f, 'skill:Q'); ok(X.a.hp === 1, '마법 피해 받음');
  Kit3.hurt(X.g, X.v, X.a, { p: 60 }, X.f, 'skill:Q'); ok(X.a.hp < 1, '물리도 막음'); const v0 = Kit3.st(X.a).mSh.v; X.g.tt += 13; Kit3.S.Galio.P.tick(X.g, X.a); ok(Kit3.st(X.a).mSh.v > v0, '다시 안 참'); });
add('Galio', 'E 첫 챔피언까지 돌진 · 띄움', T => { const X = T.arena('Galio', 'Garen', { dist: 3.5 }); const p0 = [...X.a.pos]; X.cast('E'); ok(X.has(X.v, 'knockup') && Sim.dist(p0, X.a.pos) > 1.5, '띄움 · 돌진 없음'); });
add('Galio', 'R: 싸움 안에서도 씀 · 착지 띄움 · 합류 궁과 재사용 대기 공유', T => { const X = T.arena('Galio', 'Garen', { dist: 2, lvl: 11 }); ok(X.ready('R'), '싸움 안에서 못 씀'); X.cast('R'); ok(X.has(X.v, 'knockup') && X.dmgTo() > 0, '착지 효과 없음'); ok((X.a.ultAt || 0) > X.g.t + 30, '합류 궁 재사용 대기 안 돎'); const Y = T.arena('Galio', 'Garen', { dist: 2, lvl: 11 }); Sim.useUlt(Y.g, Y.a); ok(!Y.ready('R'), '합류 뒤에도 R 준비됨'); });
add('Galio', '패시브: 5초마다 범위 마법 평타', T => { const X = T.arena('Galio', 'Garen', { dist: 1, foes: ['Ornn'] }); X.V[1].pos = [X.v.pos[0], X.v.pos[1] + .8]; hit(X); const d1 = X.dmgTo(); ok(X.dmgTo(X.V[1]) > 0, '주변 피해 없음'); X.heal(); hit(X); ok(X.dmgTo() < d1, `강화 ${d1} 보통 ${X.dmgTo()}`); });

// ---------- 갱플랭크 ----------
add('Gangplank', 'E 화약통은 익어야 Q로 터진다 · 터지면 Q보다 아프고 둔화', T => {
  const X = T.arena('Gangplank', 'Garen', { dist: 3, lvl: 11 }); X.g.r = () => .99; X.cast('Q', { mode: 'shot' }); const d0 = X.dmgTo(); X.heal(); X.reset();   // 적이 통을 안 친다 · 치명타 없음
  X.cast('E'); ok(!X.ready('Q', { mode: 'keg' }), '바로 터뜨릴 수 있음'); X.run(2.25, { act: false }); X.reset(); ok(X.ready('Q', { mode: 'keg' }), '익었는데 못 씀');
  X.cast('Q', { mode: 'keg' }); ok(X.dmgTo() > d0 * 1.3 && X.has(X.v, 'ms'), `총격 ${d0} 화약통 ${X.dmgTo()}`); ok(!unitsOf(X, 'keg').length, '화약통 남음'); });
add('Gangplank', 'E 적이 통을 평타로 치면 안 터지고 없어진다 · 갱플랭크는 평타로 터뜨린다', T => {
  const X = T.arena('Gangplank', 'Garen', { dist: 1, lvl: 11 }); X.cast('E'); X.run(2.25, { act: false }); ok(!unitsOf(X, 'keg').length && X.dmgTo() === 0, '적이 쳤는데 남음 · 터짐');
  const Y = T.arena('Gangplank', 'Garen', { dist: 1, lvl: 11 }); Y.g.r = () => .99; Y.cast('E'); Y.run(2.25, { act: false }); hit(Y); ok(!unitsOf(Y, 'keg').length && Y.dmgTo() > 0 && Y.has(Y.v, 'ms'), '평타로 안 터짐'); });
add('Gangplank', 'E 충전 개수는 랭크마다 (3 · 3 · 4 · 4 · 5)', T => { const X = T.arena('Gangplank', 'Garen', { dist: 3, lvl: 11 }); X.g.r = () => .99; let n = 0; for (let i = 0; i < 8; i++) { X.a.cd2.E = 0; if (!X.ready('E')) break; X.cast('E'); n++; } const want = [3, 3, 4, 4, 5][Sim3.rank(X.a, 'E') - 1]; ok(n === want, `충전 ${n} (랭크 ${Sim3.rank(X.a, 'E')} → ${want})`); });
add('Gangplank', 'W 속박 · 둔화 정화 + 회복', T => { const X = T.arena('Gangplank', 'Garen', { dist: 3 }); X.a.hp = .5; Kit3.add(X.g, X.a, 'root', 1, 2, X.v); X.cast('W'); ok(!X.has(X.a, 'root') && X.a.hp > .55, '정화 · 회복 없음'); });
add('Gangplank', 'R 맵 전체 · 8초 동안 계속 피해', T => { const X = T.arena('Gangplank', 'Garen', { dist: 3, lvl: 11 }); ok(X.sk('R').fx.r >= 3000, '전역 아님'); X.cast('R'); X.run(1, { act: false }); const d1 = X.dmgTo(); X.run(3, { act: false }); ok(d1 > 0 && X.dmgTo() > d1 * 2.5, `${d1} → ${X.dmgTo()}`); });

// ---------- 가렌 (상대 Ornn) ----------
add('Garen', 'Q 이속 · 다음 평타 침묵 + 추가 피해', T => { const X = T.arena('Garen', 'Ornn', { dist: 1 }); hit(X); const d0 = X.dmgTo(); X.heal(); X.cast('Q'); ok(X.has(X.a, 'ms'), '이속 없음'); hit(X); ok(X.has(X.v, 'silence') && X.dmgTo() > d0 * 1.5, `침묵 · 피해 ${d0} → ${X.dmgTo()}`); });
add('Garen', 'E 3초 회전 · 6번 맞으면 방어력 감소', T => { const X = T.arena('Garen', 'Ornn', { dist: 1.5 }); X.cast('E'); X.run(1, { act: false }); ok(!X.has(X.v, 'arm'), '처음부터 방깎'); X.run(2.25, { act: false }); ok(X.has(X.v, 'arm') && X.dmgTo() > 0, '방깎 없음'); });
add('Garen', 'R 잃은 체력이 많을수록 강한 고정 피해', T => { const X = T.arena('Garen', 'Ornn', { dist: 2, lvl: 16 }); X.cast('R'); const d1 = X.dmgTo(); const Y = T.arena('Garen', 'Ornn', { dist: 2, lvl: 16, hp: { foe: .5 } }); Y.cast('R'); const d2 = Math.round((.5 - Y.v.hp) * CStats.now(Y.v).maxHP); ok(d2 > d1 * 1.4, `${d1} → ${d2}`); });
add('Garen', '용기: CS · 처치마다 방어 · 마저 0.2 (최대 30)', T => { const X = T.arena('Garen', 'Ornn', { dist: 2 }); const A0 = CStats.now(X.a).arm; X.a.cs = 100; Kit3.S.Garen.P.tick(X.g, X.a); ok(Math.abs(CStats.now(X.a).arm - A0 - 20) < .5, `${A0} → ${CStats.now(X.a).arm}`); X.a.cs = 400; Kit3.S.Garen.P.tick(X.g, X.a); ok(Math.abs(CStats.now(X.a).arm - A0 - 30) < .5, '최대 30 아님'); });
add('Garen', 'E 회전 수는 3초에 7번 (회전 간격 = 3 / 횟수) · 도는 동안 평타 없이 움직인다', T => { const X = T.arena('Garen', 'Ornn', { dist: 1.5 }); X.cast('E'); ok(X.has(X.a, 'disarm') && (X.a.castUntil || 0) <= X.g.tt, '묶임'); let n = 0; const h0 = Kit3.hurt; Kit3.hurt = function (g, a, q, d, f, tag) { if (tag === 'skill:E') n++; return h0.apply(this, arguments); }; try { X.run(3.25, { act: false }); } finally { Kit3.hurt = h0; } const A = CStats.now(X.a), want = 7 + Math.floor(Math.max(0, A.as / (CStats.of('Garen').as || .625) - 1) / .25); ok(n === want && n >= 7, `회전 ${n} (공속으로 ${want})`); });
add('Garen', 'W 피해 감소 + 보호막', T => { const X = T.arena('Garen', 'Ornn', { dist: 2 }); X.cast('W'); ok(X.has(X.a, 'dr') && X.a.sh && X.a.sh.v > 0, '없음'); });

// ---------- 나르 ----------
add('Gnar', '분노 100이면 거대 나르 · 폼 스킬 바뀜 · 15초 뒤 돌아와 지침', T => {
  const X = T.arena('Gnar', 'Garen', { dist: 2 }); ok(X.ready('Q') && !X.ready('Q2') && !X.ready('R'), '작은 나르 스킬'); Kit3.st(X.a).res = 97; hit(X);
  ok(Kit3.st(X.a).form === 'M' && X.ready('Q2') && X.ready('W2') && X.ready('R') && !X.ready('Q'), '거대 변신 안 됨'); const h0 = CStats.now(X.a).maxHP;
  X.run(4.25, { act: false }); ok(X.a.rng < 4.2 && CStats.now(X.a).maxHP > h0 + 100, '4초 뒤 몸이 안 커짐 ' + X.a.rng.toFixed(2)); X.a.hp = .5;
  X.run(15.25, { act: false }); ok(Math.abs(X.a.hp - .5) < .02 && CStats.now(X.a).maxHP < h0 + 1, '체력 비율 · 최대 체력'); ok(Kit3.st(X.a).form === '' && Kit3.st(X.a).tired > X.g.tt, '안 돌아옴'); Kit3.st(X.a).res = 99; hit(X); ok(Kit3.st(X.a).form === '', '지쳤는데 변신'); });
add('Gnar', 'W 과잉 활동: 3타째 최대 체력 비례 + 이속', T => { const X = T.arena('Gnar', 'Garen', { dist: 2 }); hit(X, 2); ok(Kit3.mark(X.v, 'hyper', X.a) === 2, '중첩'); const d2 = X.dmgTo(); hit(X); ok(!Kit3.mark(X.v, 'hyper', X.a) && X.has(X.a, 'ms') && X.dmgTo() - d2 > d2 / 2 * 1.5, '3타 터짐 없음'); });
add('Gnar', 'R 벽에 박으면 기절 + 50% · 아니면 둔화', T => {
  const X = T.arena('Gnar', 'Garen', { dist: 1.5, lvl: 11 }); Kit3.st(X.a).form = 'M'; const p0 = [...X.v.pos]; X.cast('R'); X.run(.5, { act: false }); ok(!X.has(X.v, 'stun') && X.has(X.v, 'ms'), '벽 없이 기절'); const d1 = X.dmgTo();
  X.heal(); X.reset(); Kit3.clear(X.v, () => true); X.v.cc = 0; X.v.pos = p0; const w = Rift.wall; Rift.wall = p => p[0] > X.v.pos[0] + 1; try { X.cast('R'); } finally { Rift.wall = w; } ok(X.has(X.v, 'stun') && X.dmgTo() > d1 * 1.3, `벽 기절 · 피해 ${d1} → ${X.dmgTo()}`); });   // 같은 경기장
add('Gnar', 'Q 부메랑을 받으면 전체 쿨 40% · 바위를 주우면 70% 반환', T => {
  const X = T.arena('Gnar', 'Garen', { dist: 3 }); X.cast('Q'); const full = Kit3.cdOf(X.a, X.sk('Q')), c0 = X.a.cd2.Q - X.g.tt; X.run(1.25, { act: false }); ok(X.a.cd2.Q - X.g.tt < c0 - full * .35, `부메랑 ${c0.toFixed(1)} → ${(X.a.cd2.Q - X.g.tt).toFixed(1)}`);
  const Y = T.arena('Gnar', 'Garen', { dist: 2 }); Kit3.st(Y.a).form = 'M'; Y.cast('Q2'); const b0 = Y.a.cd2.Q2 - Y.g.tt; Y.run(1.25, { act: false }); ok(Y.a.cd2.Q2 - Y.g.tt < b0 - full * .6, `바위 ${b0.toFixed(1)} → ${(Y.a.cd2.Q2 - Y.g.tt).toFixed(1)}`); });
add('Gnar', '작은 Q와 거대 Q는 재사용 대기를 같이 쓴다', T => { const X = T.arena('Gnar', 'Garen', { dist: 3 }); X.cast('Q'); Kit3.st(X.a).form = 'M'; ok(!X.ready('Q2'), 'Q2 따로 돎'); });

// ---------- 그라가스 ----------
add('Gragas', 'E 첫 대상 기절 · 맞히면 쿨 40% 감소', T => { const X = T.arena('Gragas', 'Garen', { dist: 3 }); const full = Kit3.cdOf(X.a, X.sk('E')); X.cast('E'); ok(X.has(X.v, 'stun'), '기절 없음'); ok(X.a.cd2.E - X.g.tt < full * .65, '쿨 감소 없음'); });
add('Gragas', 'R 술통 폭발로 밀려난다', T => { const X = T.arena('Gragas', 'Garen', { dist: 4, lvl: 11 }); const p0 = [...X.v.pos]; X.cast('R'); ok(Sim.dist(p0, X.v.pos) > 2.5 && X.dmgTo() > 0, '안 밀림 ' + Sim.dist(p0, X.v.pos).toFixed(1)); });
add('Gragas', 'Q 떨어져 2초 익으면 터진다(150%) · 빠져나가려 하면 일찍 · 멀리 벗어나면 안 맞음', T => {
  const X = T.arena('Gragas', 'Garen', { dist: 4 }); X.cast('Q'); X.run(1.5, { act: false }); ok(X.dmgTo() === 0, '익기 전에 터짐'); X.run(1.25, { act: false }); ok(X.dmgTo() > 0 && X.has(X.v, 'ms'), '안 터짐'); const full = X.dmgTo();
  X.heal(); X.reset(); clr(X.v, 'ms'); const at = [...X.v.pos]; X.cast('Q'); X.run(.75, { act: false }); X.v.pos = [at[0] + 2, at[1]]; X.run(.5, { act: false }); ok(X.dmgTo() > 0 && X.dmgTo() < full * .9, `일찍 ${X.dmgTo()} 다 익음 ${full}`);
  const Y = T.arena('Gragas', 'Garen', { dist: 4 }); Y.cast('Q'); Y.v.pos = [Y.v.pos[0] + 5, Y.v.pos[1]]; Y.run(4.5, { act: false }); ok(Y.dmgTo() === 0, '빠져나갔는데 맞음'); });
add('Gragas', 'W 피해 감소 · 다음 평타 범위', T => { const X = T.arena('Gragas', 'Garen', { dist: 1, foes: ['Ornn'] }); X.V[1].pos = [X.v.pos[0], X.v.pos[1] + .8]; X.cast('W'); ok(X.has(X.a, 'dr'), '피해 감소 없음'); hit(X); ok(X.dmgTo(X.V[1]) > 0, '주변 피해 없음'); });

// ---------- 그레이브즈 ----------
add('Graves', '산탄: 가까울수록 아프다', T => { const X = T.arena('Graves', 'Garen', { dist: 1 }); const p0 = [...X.v.pos], dx = X.v.pos[0] - X.a.pos[0], dy = X.v.pos[1] - X.a.pos[1], L = Math.hypot(dx, dy) || 1; const avg = d => { let s = 0; for (let i = 0; i < 8; i++) { X.heal(); X.v.pos = [X.a.pos[0] + dx / L * d, X.a.pos[1] + dy / L * d]; hit(X); s += X.dmgTo(); } return s / 8; }; const n = avg(1), f = avg(3.5); ok(n > f * 1.2, `가까이 ${n} 멀리 ${f}`); });
add('Graves', '2발 쏘면 재장전 (다음 발은 재장전 속도) · E는 한 발 장전', T => { const X = T.arena('Graves', 'Garen', { dist: 2, lvl: 1 }); hit(X); ok(Kit3.st(X.a).shell === 1, '탄 ' + Kit3.st(X.a).shell); hit(X); ok(Kit3.st(X.a).shell === 0, '탄 ' + Kit3.st(X.a).shell); X.a.inv = []; const v = Kit3.S.Graves.P.as(X.a, CStats.now(X.a), 2); ok(v <= .66, '재장전 상한 없음 ' + v); X.cast('E'); ok(Kit3.st(X.a).shell === 1, 'E 장전 없음'); });
add('Graves', 'E 방어력 중첩 (챔피언 쪽 2중첩)', T => { const X = T.arena('Graves', 'Garen', { dist: 3 }); X.cast('E'); X.reset(); X.cast('E'); ok(Kit3.st(X.a).grit.n === 4 && X.has(X.a, 'armF'), '중첩 ' + Kit3.st(X.a).grit.n); });
add('Graves', 'R 첫 대상 큰 피해 · 뒤쪽 감소 피해 · 반동', T => { const X = T.arena('Graves', 'Garen', { dist: 3, lvl: 11, foes: ['Ornn'] }); X.V[1].pos = [X.v.pos[0] + 2, X.v.pos[1]]; const p0 = [...X.a.pos]; X.cast('R'); ok(X.dmgTo() > 0 && X.dmgTo(X.V[1]) > 0, '피해 없음'); ok(Sim.dist(p0, X.a.pos) > 2, '반동 없음'); });
add('Graves', 'Q 지나가며 + 1초 뒤 터짐', T => { const X = T.arena('Graves', 'Garen', { dist: 3 }); X.cast('Q'); const d1 = X.dmgTo(); X.run(1, { act: false }); ok(X.dmgTo() > d1 * 1.5, `${d1} → ${X.dmgTo()}`); });

// ---------- 그웬 ----------
add('Gwen', 'Q 평타 중첩만큼 더 자른다', T => { const X = T.arena('Gwen', 'Garen', { dist: 1.5 }); X.cast('Q'); const d1 = X.dmgTo(); X.heal(); X.reset(); hit(X, 4); X.heal(); ok(Kit3.stk(X.a, 'snip') === 4, '중첩 ' + Kit3.stk(X.a, 'snip')); X.cast('Q'); ok(X.dmgTo() > d1 * 1.3 && Kit3.stk(X.a, 'snip') === 0, `${d1} → ${X.dmgTo()}`); });
add('Gwen', 'R 세 번 · 바늘 1 · 3 · 5개', T => { const X = T.arena('Gwen', 'Garen', { dist: 4, lvl: 11 }); X.cast('R', { stage: 0 }); const d1 = X.dmgTo(); X.run(1, { act: false }); X.cast('R', { stage: 1 }); const d2 = X.dmgTo() - d1; X.run(1, { act: false }); X.cast('R', { stage: 2 }); const d3 = X.dmgTo() - d1 - d2; ok(d2 > d1 * 2.5 && d3 > d2 * 1.4, `${d1} ${d2} ${d3}`); ok(!X.ready('R', { stage: 0 }), '쿨 안 돎'); });
add('Gwen', 'E 돌진 · 첫 평타가 E 쿨 절반 · 평타 추가 피해', T => { const X = T.arena('Gwen', 'Garen', { dist: 3 }); X.cast('E'); const c0 = X.a.cd2.E - X.g.tt; hit(X); ok(X.a.cd2.E - X.g.tt < c0 * .6, 'E 쿨 그대로'); });
add('Gwen', 'W 안개: 안개 밖의 적은 못 맞힌다 · 안의 적은 맞힌다 · 방어 · 마저', T => {
  const X = T.arena('Gwen', 'Garen', { dist: 5 }); X.cast('W'); ok(X.has(X.a, 'armF'), '방어 없음'); Kit3.hurt(X.g, X.v, X.a, { p: 300 }, X.f, 'skill:Q'); ok(X.a.hp === 1, '밖에서 맞힘');
  X.v.pos = [X.a.pos[0] + 2, X.a.pos[1]]; Kit3.hurt(X.g, X.v, X.a, { p: 300 }, X.f, 'skill:Q'); ok(X.a.hp < 1, '안에서 못 맞힘'); });

// ---------- 헤카림 ----------
add('Hecarim', 'Q 맞힐수록 강해지고 재사용 대기 짧아짐', T => { const X = T.arena('Hecarim', 'Garen', { dist: 1.5 }); const c0 = Kit3.cdOf(X.a, X.sk('Q')); X.cast('Q'); const d1 = X.dmgTo(); X.heal(); X.reset(); X.cast('Q'); X.heal(); X.reset(); X.cast('Q'); ok(X.dmgTo() > d1 && Kit3.cdOf(X.a, X.sk('Q')) < c0 - 2, '중첩 효과 없음'); });
add('Hecarim', 'R 돌진 · 도착 지점 공포', T => { const X = T.arena('Hecarim', 'Garen', { dist: 5, lvl: 11 }); const p0 = [...X.a.pos]; X.cast('R'); ok(Sim.dist(p0, X.a.pos) > 3 && X.has(X.v, 'fear'), '돌진 · 공포 없음'); });
add('Hecarim', 'W 안에서 준 피해로 회복', T => { const X = T.arena('Hecarim', 'Garen', { dist: 1.5 }); X.a.hp = .5; X.cast('W'); X.run(2, { act: false }); ok(X.dmgTo() > 0 && X.a.hp > .5, '회복 없음'); });
add('Hecarim', 'E 멀리서 달려올수록 아프고 멀리 민다', T => { const X = T.arena('Hecarim', 'Garen', { dist: 1.5 }); let p0 = [...X.v.pos]; X.cast('E'); const d1 = X.dmgTo(), k1 = Sim.dist(p0, X.v.pos);
  X.heal(); X.reset(); Kit3.clear(X.v, () => true); X.v.cc = 0; X.v.pos = [X.a.pos[0] + 6.5, X.a.pos[1]]; p0 = [...X.v.pos]; X.cast('E'); ok(X.dmgTo() > d1 * 1.3 && Sim.dist(p0, X.v.pos) > k1 + .4, `가까이 ${d1}/${k1.toFixed(1)} 멀리 ${X.dmgTo()}/${Sim.dist(p0, X.v.pos).toFixed(1)}`); });
add('Hecarim', 'E 대상에게 달려가 밀치고 기절', T => { const X = T.arena('Hecarim', 'Garen', { dist: 4 }); X.cast('E'); ok(X.has(X.v, 'stun') && X.has(X.v, 'knockback') && X.dmgTo() > 0, '없음'); });

// ---------- 하이머딩거 ----------
add('Heimerdinger', 'Q 포탑이 서서 쏜다 · 3개까지', T => { const X = T.arena('Heimerdinger', 'Garen', { dist: 3 }); X.cast('Q'); ok(unitsOf(X, 'tur').length === 1, '포탑 없음'); X.run(2, { act: false }); ok(X.dmgTo() > 0, '포탑 피해 없음'); for (let i = 0; i < 3; i++) { X.a.cd2.Q = 0; Kit3.st(X.a).ammo.Q.n = 3; X.cast('Q'); } ok(unitsOf(X, 'tur').length === 3, '포탑 ' + unitsOf(X, 'tur').length); });
add('Heimerdinger', 'R 업그레이드: 강화 W만 · 쓰면 강화 사라지고 W도 쿨', T => { const X = T.arena('Heimerdinger', 'Garen', { dist: 4, lvl: 11 }); X.cast('W'); const d0 = X.dmgTo(); X.heal(); X.reset(); X.cast('R'); ok(X.ready('W2') && !X.ready('W'), '강화 W 아님'); X.cast('W2'); ok(X.dmgTo() > d0 * 2.5, `${d0} → ${X.dmgTo()}`); ok(!X.ready('W2') && !X.ready('W'), '강화 남음'); });
add('Heimerdinger', 'E 가운데 기절', T => { const X = T.arena('Heimerdinger', 'Garen', { dist: 4 }); X.cast('E'); ok(X.has(X.v, 'stun') && X.has(X.v, 'ms'), '기절 없음'); });

// ---------- 흐웨이 ----------
add('Hwei', 'EQ 공포 · EW 1초 뒤 속박 · EE 가운데로 끌기 (같은 칸 쿨 공유)', T => {
  const X = T.arena('Hwei', 'Garen', { dist: 4 }); X.cast('E', { mode: 'eq' }); ok(X.has(X.v, 'fear'), '공포 없음'); ok(!X.ready('E', { mode: 'ew' }), 'E 쿨 따로');
  X.reset(); clr(X.v, 'fear'); X.cast('E', { mode: 'ew' }); ok(!X.has(X.v, 'root'), '바로 속박'); X.run(1, { act: false }); ok(X.has(X.v, 'root'), '속박 없음');
  const Y = T.arena('Hwei', 'Garen', { dist: 4 }); const to = [Y.v.pos[0] + 1.5, Y.v.pos[1]]; Y.cast('E', { mode: 'ee', to }); Y.run(.75, { act: false }); ok(Sim.dist(Y.v.pos, to) < .3, '안 끌림'); });
add('Hwei', '패시브: 표식 대상에 두 번째 스킬 → 폭발', T => { const X = T.arena('Hwei', 'Garen', { dist: 4 }); X.cast('Q', { mode: 'qq' }); ok(Kit3.mark(X.v, 'hweiP', X.a), '표식 없음'); const d1 = X.dmgTo(); X.reset(); X.cast('E', { mode: 'eq' }); const d2 = X.dmgTo(); X.run(1, { act: false }); ok(!Kit3.mark(X.v, 'hweiP', X.a) && X.dmgTo() > d2, `폭발 없음 ${d1} ${d2} ${X.dmgTo()}`); });
add('Hwei', 'WE 9초 동안 평타 · 스킬 적중 3번 추가 마법 피해', T => { const X = T.arena('Hwei', 'Garen', { dist: 3 }); hit(X); const d0 = X.dmgTo(); X.heal(); X.cast('W', { mode: 'we' }); ok(Kit3.st(X.a).hwe && Kit3.st(X.a).hwe.n === 3, '버프 없음'); hit(X); ok(X.dmgTo() > d0 + 8 && Kit3.st(X.a).hwe.n === 2, `평타 ${d0} → ${X.dmgTo()}`);
  X.heal(); X.reset(); X.cast('Q', { mode: 'qq' }); ok(Kit3.st(X.a).hwe.n === 1, '스킬 적중에 안 씀 ' + Kit3.st(X.a).hwe.n); X.g.tt += 10; X.heal(); hit(X); ok(Kit3.st(X.a).hwe.n === 1, '9초 지나도 씀'); });
add('Hwei', 'R 3초 뒤 폭발', T => { const X = T.arena('Hwei', 'Garen', { dist: 5, lvl: 11 }); X.cast('R'); ok(X.has(X.v, 'ms'), '둔화 없음'); X.run(2, { act: false }); const d1 = X.dmgTo(); X.run(1.25, { act: false }); ok(X.dmgTo() > d1 + 120, `${d1} → ${X.dmgTo()}`); });
add('Hwei', 'WW 보호막 · QW 혼자면 잃은 체력 비례로 더', T => { const X = T.arena('Hwei', 'Garen', { dist: 4 }); X.cast('W', { mode: 'ww' }); ok(X.a.sh && X.a.sh.v > 0, '보호막 없음'); X.cast('Q', { mode: 'qw' }); X.run(1, { act: false }); const d1 = X.dmgTo(); const Y = T.arena('Hwei', 'Garen', { dist: 4, hp: { foe: .3 } }); Y.cast('Q', { mode: 'qw' }); Y.run(1, { act: false }); ok((.3 - Y.v.hp) * CStats.now(Y.v).maxHP > d1 * 2, '처형 피해 없음'); });

// ---------- 일라오이 ----------
add('Illaoi', 'Q 촉수 강타 · 챔피언 맞히면 회복', T => { const X = T.arena('Illaoi', 'Garen', { dist: 3 }); X.a.hp = .5; X.cast('Q'); ok(X.dmgTo() > 0 && X.a.hp > .5, '없음'); });
add('Illaoi', 'W 근처 촉수가 모두 내려친다', T => { const X = T.arena('Illaoi', 'Garen', { dist: 2 }); Kit3.st(X.a).units.length = 0; X.cast('W'); const d0 = X.dmgTo(); X.heal(); X.reset(); const S = Kit3.S.Illaoi; S._tent(X.g, X.a, [X.v.pos[0] + 1, X.v.pos[1] + 1]); S._tent(X.g, X.a, [X.v.pos[0] - 1, X.v.pos[1] + 1]); X.cast('W'); ok(X.dmgTo() > d0 * 1.5, `촉수 없이 ${d0} 있으면 ${X.dmgTo()}`); });
add('Illaoi', '패시브: 촉수는 가까운 벽에 저절로 생긴다 (싸움 밖에서도) · 벽 없으면 안 생김', T => {
  const X = T.arena('Illaoi', 'Garen', { dist: 3 }); Kit3.st(X.a).units.length = 0; Kit3.st(X.a).tNext = 0; Kit3.S.Illaoi.P.tick(X.g, X.a); const u = unitsOf(X, 'tent')[0]; ok(u && Kit3.wallNear(X.g, u.pos, 1.2), '벽 촉수 없음 ' + (u && u.pos));
  const w = Kit3.isWall; Kit3.isWall = () => false; try { const Y = T.arena('Illaoi', 'Garen', { dist: 3 }); Kit3.st(Y.a).units.length = 0; Kit3.st(Y.a).tNext = 0; Kit3.S.Illaoi.P.tick(Y.g, Y.a); ok(!unitsOf(Y, 'tent').length, '벽 없는데 촉수'); } finally { Kit3.isWall = w; } });
add('Illaoi', 'E 영혼: 영혼을 치면 본체가 일부(완화 전) 받고 · 영혼이 죽으면 그릇(둔화) · 촉수가 그릇을 스스로 친다', T => {
  const X = T.arena('Illaoi', 'Garen', { dist: 3 }); X.cast('E'); const sp = Kit3.st(X.a).spirit; ok(sp && Kit3.mark(X.v, 'spirit', X.a), '영혼 없음');
  hit(X); const d1 = X.dmgTo(); const Y = T.arena('Illaoi', 'Garen', { dist: 3 }); hit(Y); ok(d1 > 0 && d1 < Y.dmgTo(), `영혼 전달 ${d1} 그냥 ${Y.dmgTo()}`);
  X.run(3.25, { act: false }); ok(!Kit3.mark(X.v, 'vessel', X.a), '시간만 지났는데 그릇'); sp.hp = 1; hit(X); ok(Kit3.mark(X.v, 'vessel', X.a) && X.has(X.v, 'ms') && !Kit3.st(X.a).spirit, '그릇 없음');
  Kit3.S.Illaoi._tent(X.g, X.a, [X.v.pos[0] + 1, X.v.pos[1]]); X.heal(); X.run(3, { act: false }); ok(X.dmgTo() > 0, '촉수가 안 침'); });
add('Illaoi', 'R 맞힌 챔피언마다 촉수 · W 쿨 절반', T => { const X = T.arena('Illaoi', 'Garen', { dist: 2, lvl: 11, foes: ['Ornn'] }); X.V[1].pos = [X.a.pos[0] + 1, X.a.pos[1] - 1.5]; const n0 = unitsOf(X, 'tent').length, c0 = Kit3.cdOf(X.a, X.sk('W')); X.cast('R'); ok(unitsOf(X, 'tent').length === n0 + 2, '촉수 ' + unitsOf(X, 'tent').length); ok(Kit3.cdOf(X.a, X.sk('W')) < c0 * .6, 'W 쿨 그대로'); });

// ---------- 이렐리아 ----------
add('Irelia', 'Q 불안정 표식(E) 대상이면 바로 다시', T => { const X = T.arena('Irelia', 'Garen', { dist: 3 }); X.cast('Q'); ok(X.a.cd2.Q > X.g.tt + 1, '표식 없이 초기화'); X.reset(); X.cast('E'); ok(Kit3.mark(X.v, 'unst', X.a), '표식 없음'); X.cast('Q'); ok(X.a.cd2.Q <= X.g.tt + .21 && !Kit3.mark(X.v, 'unst', X.a), '초기화 안 됨'); });
add('Irelia', '패시브: 스킬 적중으로 4중첩 → 공속 · 평타 추가 피해', T => { const X = T.arena('Irelia', 'Garen', { dist: 2, foes: ['Ornn', 'Sona'] }); X.V.forEach((q, i) => { q.pos = [X.v.pos[0] + i * .3, X.v.pos[1] + i * .3]; }); hit(X); const d0 = X.dmgTo(); X.heal(); X.cast('E'); X.cast('Q'); ok(Kit3.stk(X.a, 'fer') === 4 && X.has(X.a, 'as'), '중첩 ' + Kit3.stk(X.a, 'fer')); X.heal(); hit(X); ok(X.dmgTo() > d0, '추가 피해 없음'); });
add('Irelia', 'R 칼날 울타리: 처음 지나는 적은 피해 + 둔화 90%', T => { const X = T.arena('Irelia', 'Garen', { dist: 3, lvl: 11 }); X.cast('R'); const d1 = X.dmgTo(); clr(X.v, 'ms'); X.run(.5, { act: false }); ok(!X.has(X.v, 'ms') && X.dmgTo() === d1, '안 지났는데 맞음');
  X.v.pos = [X.v.pos[0] + 3, X.v.pos[1]]; X.run(.5, { act: false }); ok(X.has(X.v, 'ms') && X.dmgTo() > d1 * 1.6, `울타리 ${d1} → ${X.dmgTo()}`); X.v.pos = [X.v.pos[0] - 3, X.v.pos[1]]; X.run(.5, { act: false }); const d2 = X.dmgTo(); X.v.pos = [X.v.pos[0] + 3, X.v.pos[1]]; X.run(.5, { act: false }); ok(X.dmgTo() === d2, '두 번 맞음'); });
add('Irelia', 'W 모으는 동안 피해 감소 → 휘두름', T => { const X = T.arena('Irelia', 'Garen', { dist: 1.5 }); X.cast('W'); ok(X.has(X.a, 'dr') && X.dmgTo() === 0, '피해 감소 없음'); X.run(1, { act: false }); ok(X.dmgTo() > 0, '휘두름 없음'); });

// ---------- 아이번 ----------
add('Ivern', 'Q 속박 · 근접 아군이 따라 뛰어간다', T => { const X = T.arena('Ivern', 'Garen', { dist: 4, allies: ['Ornn'] }); const al = X.A[1]; al.pos = [X.a.pos[0], X.a.pos[1] + 1]; const d0 = Sim.dist(al.pos, X.v.pos); X.cast('Q'); ok(X.has(X.v, 'root'), '속박 없음'); ok(Sim.dist(al.pos, X.v.pos) < d0 - 2, '아군 안 감'); });
add('Ivern', 'E 아군 보호막 → 2초 뒤 폭발 둔화', T => { const X = T.arena('Ivern', 'Garen', { dist: 3, allies: ['Ashe'] }); const al = X.A[1]; al.pos = [X.v.pos[0] - 1, X.v.pos[1]]; X.cast('E', { ally: al }); ok(al.sh && al.sh.v > 0, '보호막 없음'); X.run(2.25, { act: false }); ok(X.dmgTo() > 0 && X.has(X.v, 'ms'), '폭발 없음'); });
add('Ivern', 'W 덤불 안 아군(옛 층 포함) 평타 추가 마법 피해 · 나오면 1.5초 뒤 끝', T => { const X = T.arena('Ivern', 'Garen', { dist: 4, allies: ['Ashe'] }); const al = X.A[1]; al.pos = [X.a.pos[0], X.a.pos[1] + .5]; Sim3.oneHit(X.g, al, X.v, X.f, {}, CStats.now(al)); const d0 = X.dmgTo(); X.heal(); X.cast('W', { tg: X.a, to: [...X.a.pos] }); X.run(.5, { act: false }); ok(unitsOf(X, 'brush').length === 1, '덤불 없음'); Sim3.oneHit(X.g, al, X.v, X.f, {}, CStats.now(al)); const d1 = X.dmgTo(); ok(d1 > d0, `${d0} → ${d1}`);
  al.pos = [X.a.pos[0], X.a.pos[1] + 5]; X.run(2, { act: false }); X.heal(); Sim3.oneHit(X.g, al, X.v, X.f, {}, CStats.now(al)); ok(X.dmgTo() < d1, '나왔는데 그대로'); });
add('Ivern', 'W 맵 덤불 안의 아이번 평타도 강화', T => { const X = T.arena('Ivern', 'Garen', { dist: 1 }); hit(X); const d0 = X.dmgTo(); X.heal(); const w = Kit3.inBush; Kit3.inBush = () => true; try { hit(X); } finally { Kit3.inBush = w; } ok(X.dmgTo() > d0 + 8, `${d0} → ${X.dmgTo()}`); });
add('Ivern', 'R 데이지: 싸우고 같은 대상 3타째 띄움', T => { const X = T.arena('Ivern', 'Garen', { dist: 1.5, lvl: 11 }); X.cast('R'); ok(unitsOf(X, 'daisy').length === 1, '데이지 없음'); X.run(4.5, { act: false }); ok(X.dmgTo() > 0, '데이지 피해 없음'); ok(Kit3.st(X.a).dsCd > 0, '띄움 없음'); });

// ---------- 잔나 ----------
add('Janna', 'R 밀어내고 채널링 동안 아군 회복', T => { const X = T.arena('Janna', 'Garen', { dist: 1.5, lvl: 11, allies: ['Ashe'] }); X.A[1].pos = [X.a.pos[0], X.a.pos[1] + 1]; X.A[1].hp = .4; const p0 = [...X.v.pos]; X.cast('R'); ok(Sim.dist(p0, X.v.pos) > 2, '안 밀림'); X.run(3, { act: false }); ok(X.A[1].hp > .55, '회복 ' + X.A[1].hp.toFixed(2)); });
add('Janna', 'E 아군 보호막 + 공격력', T => { const X = T.arena('Janna', 'Garen', { dist: 3, allies: ['Ashe'] }); X.cast('E', { ally: X.A[1] }); ok(X.A[1].sh && X.A[1].sh.v > 0 && X.has(X.A[1], 'adF'), '없음'); });
add('Janna', 'W 둔화 · 적중하면 E 쿨 20% 반환', T => { const X = T.arena('Janna', 'Garen', { dist: 3, allies: ['Ashe'] }); X.cast('E', { ally: X.A[1] }); const e0 = X.a.cd2.E - X.g.tt; X.cast('W'); ok(X.has(X.v, 'ms'), '둔화 없음'); ok(X.a.cd2.E - X.g.tt < e0 - 1, 'E 반환 없음'); });
add('Janna', 'Q 가까이 오면 바로(0.5초 띄움) · 멀면 3초 모아 더 아프고 오래 띄움', T => { const X = T.arena('Janna', 'Garen', { dist: 3 }); X.cast('Q', { mode: 'tap' }); ok(X.has(X.v, 'knockup'), '띄움 없음'); const d1 = X.dmgTo();
  const Y = T.arena('Janna', 'Garen', { dist: 8 }); Y.g.r = () => 0; Y.cast('Q', { mode: 'full' }); Y.run(2.5, { act: false }); ok(Y.dmgTo() === 0, '모으기 전에 맞음'); Y.run(.75, { act: false }); ok(Y.has(Y.v, 'knockup') && Y.dmgTo() > d1 * 1.3, `바로 ${d1} 모아서 ${Y.dmgTo()}`); });

// ---------- 자르반 4세 ----------
add('JarvanIV', 'E 깃발 → Q로 끌려가며 띄움 (깃발 없으면 안 띄움)', T => {
  const X = T.arena('JarvanIV', 'Garen', { dist: 3 }); X.cast('Q'); ok(!X.has(X.v, 'knockup') && X.has(X.v, 'arm'), '깃발 없이 띄움 · 방깎 없음'); X.reset();
  const fl = [X.v.pos[0] + .5, X.v.pos[1]]; X.cast('E', { to: fl }); ok(unitsOf(X, 'flag').length === 1, '깃발 없음'); X.cast('Q'); ok(X.has(X.v, 'knockup') && Sim.dist(X.a.pos, fl) < .5, '깃발 연계 안 됨'); });
add('JarvanIV', 'R 뛰어들어 피해 · 지형 고리: 걸어서는 못 나가고 돌진은 넘는다', T => { const X = T.arena('JarvanIV', 'Garen', { dist: 3.5, lvl: 11 }); X.cast('R'); ok(X.dmgTo() > 0 && Sim.dist(X.a.pos, X.v.pos) < 1, '없음'); ok((X.g.k3w || []).filter(w => w.jv).length === 8, '벽 없음');
  const c = [...X.a.pos]; X.v.pos = [c[0] + 3.5, c[1]]; X.run(.5, { act: false }); ok(Sim.dist(X.v.pos, c) < 350 / 150, '걸어 나감 ' + Sim.dist(X.v.pos, c).toFixed(2));
  Sim3.move(X.g, X.v, [c[0] + 4, c[1]]); X.run(.5, { act: false }); ok(Sim.dist(X.v.pos, c) > 350 / 150, '돌진도 막힘'); X.run(3, { act: false }); ok(!(X.g.k3w || []).some(w => w.jv && w.until > X.g.t), '벽이 안 사라짐'); });
add('JarvanIV', '패시브: 현재 체력 8% (같은 대상 6초에 한 번)', T => { const X = T.arena('JarvanIV', 'Garen', { dist: 1 }); hit(X); const d1 = X.dmgTo(); X.heal(); hit(X); ok(d1 > X.dmgTo() * 1.3, `${d1} ${X.dmgTo()}`); });
add('JarvanIV', 'W 둔화 + 맞힌 챔피언 수만큼 보호막', T => { const X = T.arena('JarvanIV', 'Garen', { dist: 2 }); X.cast('W'); ok(X.has(X.v, 'ms') && X.a.sh && X.a.sh.v > 0, '없음'); });

// ---------- 잭스 ----------
add('Jax', 'E 평타 회피 · 1.5초 뒤 기절 · 피한 만큼 더 아프게', T => {
  const X = T.arena('Jax', 'Garen', { dist: 1.5 }); X.cast('E'); X.run(1.5, { act: false }); const d0 = X.dmgTo(); ok(X.has(X.v, 'stun') && d0 > 0, '기절 없음');
  const Y = T.arena('Jax', 'Garen', { dist: 1.5 }); Y.cast('E'); for (let i = 0; i < 5; i++) Sim3.deal(Y.g, Y.v, Y.a, .05, Y.f, { tag: 'auto' }); ok(Y.a.hp === 1, '평타 맞음'); Y.run(1.5, { act: false }); ok(Y.dmgTo() > d0 * 1.6, `${d0} → ${Y.dmgTo()}`); });
add('Jax', 'R 패시브: 3타마다 추가 마법 (R 켜면 2타마다) · 방어 · 마저', T => { const X = T.arena('Jax', 'Garen', { dist: 1, lvl: 11 }); hit(X, 2); const d2 = X.dmgTo(); hit(X); ok(X.dmgTo() - d2 > d2 / 2 * 1.5, '3타 추가 없음'); X.cast('R'); ok(X.has(X.a, 'armF') && X.has(X.a, 'mrF'), '방어 없음'); X.heal(); hit(X); const e1 = X.dmgTo(); hit(X); ok(X.dmgTo() - e1 > e1 * 1.5, 'R 중 2타 추가 없음'); });
add('Jax', 'W 강화가 Q 도약에 실린다', T => { const X = T.arena('Jax', 'Garen', { dist: 4 }); X.cast('Q'); const d0 = X.dmgTo(); X.heal(); X.reset(); X.cast('W'); X.cast('Q'); ok(X.dmgTo() > d0 * 1.3 && !Kit3.st(X.a).next.length, `${d0} → ${X.dmgTo()}`); });

// ---------- 제이스 ----------
add('Jayce', '1레벨부터 변신 · 망치는 근접 · 대포는 원거리', T => { const X = T.arena('Jayce', 'Garen', { dist: 3, lvl: 1 }); ok(X.ready('Q') && !X.ready('Q2') && X.a.rng < 4, '망치 시작 아님'); X.cast('R'); ok(Kit3.st(X.a).form === 'C' && X.ready('Q2') && !X.ready('Q') && X.a.rng > 5.5, '대포 안 됨'); });
add('Jayce', '대포 Q가 가속 관문과 함께면 40% 더', T => { const X = T.arena('Jayce', 'Garen', { dist: 4 }); X.cast('R'); X.a.cd2.E2 = X.g.tt + 99; X.cast('Q2'); const d0 = X.dmgTo(); X.heal(); X.reset(); X.cast('Q2'); ok(X.dmgTo() > d0 * 1.3 && X.a.cd2.E2 > X.g.tt, `${d0} → ${X.dmgTo()}`); });
add('Jayce', '망치 E 밀어내기 · 변신 뒤 첫 평타 강화', T => { const X = T.arena('Jayce', 'Garen', { dist: 1.5 }); const p0 = [...X.v.pos]; X.cast('E'); ok(Sim.dist(p0, X.v.pos) > 2.5, '안 밀림'); X.cast('R'); hit(X); ok(X.has(X.v, 'arm'), '대포 변신 평타 방깎 없음'); });

// ---------- 진 ----------
add('Jhin', '4번째 탄 확정 치명타 + 잃은 체력 비례', T => { const X = T.arena('Jhin', 'Garen', { dist: 3 }); hit(X, 3); const d3 = X.dmgTo(); hit(X); ok(X.dmgTo() - d3 > d3 / 3 * 1.6, `3발 ${d3} 4번째 ${X.dmgTo() - d3}`); });
add('Jhin', '4발째 뒤 재장전 2.5초 · 공속은 기본 공속에 묶인다', T => { const X = T.arena('Jhin', 'Garen', { dist: 3 }); hit(X, 4); ok(Math.abs(Champs3.as(X.a) - .4) < .01, '재장전 ' + Champs3.as(X.a)); Kit3.st(X.a).sh = 1; ok(Champs3.as(X.a) <= (CStats.of('Jhin').as || .625) + 1e-6, '공속 ' + Champs3.as(X.a)); });
add('Jhin', 'E 연꽃 덫: 무장 뒤 밟으면 2초 둔화 → 폭발 · 표식', T => { const X = T.arena('Jhin', 'Garen', { dist: 4 }); X.v.pos = [X.a.pos[0] + 9, X.a.pos[1]]; const at = [X.a.pos[0] + 4, X.a.pos[1]]; X.cast('E', { to: at, tg: X.v }); X.run(1.5, { act: false }); ok(X.dmgTo() === 0, '안 밟았는데 터짐');
  X.v.pos = [...at]; X.run(.5, { act: false }); ok(X.has(X.v, 'ms') && X.dmgTo() === 0, '둔화 없음 · 바로 터짐'); X.run(2, { act: false }); ok(X.dmgTo() > 0 && Kit3.mark(X.v, 'jhM', X.a), '폭발 없음'); });
add('Jhin', 'W 표식(최근 피해) 대상만 속박', T => { const X = T.arena('Jhin', 'Garen', { dist: 6 }); X.cast('W'); ok(!X.has(X.v, 'root'), '표식 없이 속박'); X.reset(); X.cast('W'); ok(X.has(X.v, 'root'), '표식 있는데 속박 없음'); });
add('Jhin', 'R 채널링 4발 · 싸움 밖에서는 못 씀', T => { const X = T.arena('Jhin', 'Garen', { dist: 10, lvl: 11 }); const f = X.g.fights; X.g.fights = []; ok(!X.ready('R'), '싸움 밖 사용'); X.g.fights = f; X.cast('R'); X.run(4.25, { act: false }); ok(Kit3.st(X.a).jRn === 4 && X.dmgTo() > 250, `발 ${Kit3.st(X.a).jRn} 피해 ${X.dmgTo()}`); });

// ---------- 징크스 (상대 Ornn) ----------
add('Jinx', 'Q 로켓: 사거리 증가 · 주변 범위 피해 / 미니건: 공속 중첩', T => {
  const X = T.arena('Jinx', 'Ornn', { dist: 3, foes: ['Sona'] }); X.V[1].pos = [X.v.pos[0], X.v.pos[1] + .8]; const r0 = X.a.rng; hit(X, 2); ok(X.has(X.a, 'as') && Kit3.stk(X.a, 'rev') === 2, '미니건 중첩 없음'); ok(X.dmgTo(X.V[1]) === 0, '미니건 범위');
  X.cast('Q'); ok(X.a.rng > r0 + .5, '사거리 그대로'); hit(X); ok(X.dmgTo(X.V[1]) > 0, '로켓 범위 없음'); X.reset(); X.cast('Q'); ok(Math.abs(X.a.rng - r0) < .01, '사거리 안 돌아옴'); });
add('Jinx', 'R 멀리 날아갈수록 강하다 · 맵 전체', T => { const X = T.arena('Jinx', 'Ornn', { dist: 2, lvl: 11 }); ok(X.sk('R').fx.s === 'global', '전역 아님'); X.cast('R'); const d1 = X.dmgTo(); const Y = T.arena('Jinx', 'Ornn', { dist: 10, lvl: 11 }); Y.cast('R'); ok(Y.dmgTo() > d1 * 2, `가까이 ${d1} 멀리 ${Y.dmgTo()}`); });
add('Jinx', 'E 덫 3개: 1.15초 무장 뒤 닿으면 속박 1.5초 + 피해 (챔피언마다 한 번)', T => { const X = T.arena('Jinx', 'Ornn', { dist: 4 }); X.cast('E', { tg: X.v, to: [...X.v.pos] }); X.run(.75, { act: false }); ok(!X.has(X.v, 'root'), '바로 속박'); X.run(.75, { act: false }); ok(X.has(X.v, 'root') && X.dmgTo() > 0, '속박 없음'); const d1 = X.dmgTo(); clr(X.v, 'root'); X.v.pos = [X.v.pos[0], X.v.pos[1] + 1.5]; X.run(1, { act: false }); ok(X.dmgTo() === d1, '두 번 걸림'); });
add('Jinx', '패시브: 처치 관여하면 공속 · 이속 · 공속 상한 무시', T => { const X = T.arena('Jinx', 'Ornn', { dist: 4, hp: { foe: .01 } }); hit(X); ok(X.v.dead, '안 죽음'); ok(X.has(X.a, 'asUncap') && X.has(X.a, 'as') && X.has(X.a, 'ms'), '신난다 없음'); });
