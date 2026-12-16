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
const t0 = X => X.g.tt ?? X.g.t;
const cx = X => ({ r: { p: 100, m: 0, t: 0 }, A: CStats.now(X.a), f: X.f });
const wallAt = (fn, body) => { const w = Rift.wall; Rift.wall = fn; try { body(); } finally { Rift.wall = w; } };
// 바드
add('Bard', 'Q 혼자면 둔화만 · 뒤에 두 번째 적이 있으면 둘 다 기절', T => {
  const X = T.arena('Bard', 'Garen', { dist: 3 }); X.cast('Q'); ok(X.has(X.v, 'ms') && !X.has(X.v, 'stun'), '혼자인데 기절');
  const Y = T.arena('Bard', 'Garen', { dist: 3, foes: ['Ornn'] }); Y.V[1].pos = [Y.v.pos[0] + 1.2, Y.v.pos[1]]; Y.cast('Q'); ok(Y.has(Y.v, 'stun') && Y.has(Y.V[1], 'stun'), '둘 다 기절 아님'); });
add('Bard', 'R 범위 안 적은 기절 + 정지(피해 안 받음) · 아군도 정지', T => {
  const X = T.arena('Bard', 'Garen', { dist: 6, lvl: 11, allies: ['Jinx'] }); X.A[1].pos = [X.v.pos[0] - 1, X.v.pos[1]];
  X.cast('R', { to: [...X.v.pos] }); ok(X.has(X.v, 'stun') && X.has(X.v, 'stasis') && X.has(X.A[1], 'stasis'), '정지 빠짐');
  Sim3.deal(X.g, X.A[1], X.v, .3, X.f, { tag: 'auto' }); ok(X.v.hp > .99, '정지 중 피해 ' + X.v.hp); });
add('Bard', 'W 성소: 밟은 아군 회복 · 오래 둘수록 더 · 적이 밟으면 부서짐', T => {
  const X = T.arena('Bard', 'Garen', { dist: 5, allies: ['Jinx'] }); X.A[1].hp = .5; X.cast('W', { ally: X.A[1] }); X.run(.25, { act: false }); const h1 = X.A[1].hp - .5; ok(h1 > .02, '회복 ' + h1);
  const Y = T.arena('Bard', 'Garen', { dist: 5, allies: ['Jinx'] }); const j = Y.A[1], p0 = [...j.pos]; j.pos = [p0[0], p0[1] + 8]; Y.cast('W', { ally: j, to: p0 }); Y.run(10, { act: false }); j.hp = .5; j.pos = [...p0]; Y.run(.25, { act: false }); ok(j.hp - .5 > h1 * 1.5, `바로 ${h1} · 10초 ${j.hp - .5}`);
  const Z = T.arena('Bard', 'Garen', { dist: 5, allies: ['Jinx'] }); const zj = Z.A[1], z0 = [...zj.pos]; zj.pos = [z0[0], z0[1] + 8]; Z.cast('W', { ally: zj, to: z0 }); Z.v.pos = [...z0]; Z.run(.5, { act: false }); Z.v.pos = [z0[0] + 9, z0[1]]; zj.hp = .5; zj.pos = [...z0]; Z.run(.5, { act: false }); ok(zj.hp === .5, '부서지지 않음 ' + zj.hp); });
add('Bard', 'E 벽이 있어야 · 벽 너머로 빠진다', T => {
  const X = T.arena('Bard', 'Garen', { dist: 3 }); const a0 = [...X.a.pos];
  wallAt(() => false, () => ok(!X.ready('E'), '벽 없이 E'));
  wallAt(p => p[0] < a0[0] - 1 && p[0] > a0[0] - 3, () => { ok(X.ready('E'), '벽 있는데 E 안 됨'); X.cast('E'); }); ok(X.a.pos[0] < a0[0] - 3, '안 넘어감 ' + X.a.pos[0].toFixed(1) + ' / ' + a0[0]); });
add('Bard', '패시브 정령: 평타 추가 마법 피해 (다시 모일 때까지 한 번)', T => { const X = T.arena('Bard', 'Garen', { dist: 1 }); hit(X); const d1 = X.dmgTo(); X.heal(); hit(X); ok(d1 > X.dmgTo() * 1.3, `정령 ${d1} · 보통 ${X.dmgTo()}`); });
// 벨베스
add('Belveth', 'E 제자리 연속 베기: 체력 낮은 대상에게 훨씬 아프다', T => {
  const X = T.arena('Belveth', 'Garen', { dist: 1.5 }); X.cast('E'); X.run(1.75, { act: false }); const d1 = X.dmgTo();
  X.heal(); X.reset(); X.v.hp = .3; const h0 = X.dmgTo(); X.cast('E'); ok(X.has(X.a, 'dr'), '피해 감소 없음'); X.run(1.75, { act: false }); ok(X.dmgTo() - h0 > d1 * 2, `가득 ${d1} · 30% ${X.dmgTo() - h0}`); });
add('Belveth', 'Q 방향마다 재사용 대기 · 지나가며 피해', T => {
  const X = T.arena('Belveth', 'Garen', { dist: 3 }); const a0 = [...X.a.pos]; X.cast('Q'); const cd = Kit3.st(X.a).bvQ; ok(cd[0] > t0(X) + 4 && !(cd[1] > t0(X)) && X.dmgTo() > 0 && X.a.pos[0] > a0[0] + 2, `방향 ${cd.map(x => (x - t0(X)).toFixed(1))} 피해 ${X.dmgTo()}`);
  X.run(1, { act: false }); ok(X.ready('Q'), '다른 방향도 못 씀'); X.cast('Q'); ok(Kit3.st(X.a).bvQ.filter(x => x > t0(X)).length === 2, '두 번째는 다른 방향 아님'); });
add('Belveth', 'W 띄우기 · 맞힌 챔피언 쪽 Q 방향은 바로 돌아옴', T => { const X = T.arena('Belveth', 'Garen', { dist: 3 }); X.cast('Q'); X.a.pos = [X.v.pos[0] - 3, X.v.pos[1]]; ok(Kit3.st(X.a).bvQ[0] > t0(X), 'Q 방향 쿨 없음'); X.reset(); X.cast('W'); ok(X.has(X.v, 'knockup') && !(Kit3.st(X.a).bvQ[0] > t0(X)), '돌려받지 못함'); });
add('Belveth', 'R 산호(처치 관여)가 있어야 · 먹으면 진정한 모습(공속)', T => {
  const X = T.arena('Belveth', 'Garen', { dist: 2, lvl: 11 }); ok(!X.ready('R'), '산호 없이 R'); const A = CStats.now(X.a), as0 = Champs3.as(X.a, A);
  Kit3.S.Belveth.P.kill(X.g, X.a, X.v); ok(X.ready('R'), '산호 있는데 R 안 됨'); const hp0 = CStats.now(X.a).maxHP, r0 = X.a.rng; X.cast('R'); ok(X.has(X.a, 'bvTrue') && Champs3.as(X.a, A) > as0, '진정한 모습 아님');
  ok(CStats.now(X.a).maxHP > hp0 + 90 && Math.abs(X.a.rng - r0 - .5) < 1e-6, `체력 ${hp0} → ${CStats.now(X.a).maxHP} 사거리 ${r0} → ${X.a.rng}`); X.run(60.25, { act: false }); ok(Math.abs(CStats.now(X.a).maxHP - hp0) < 1 && Math.abs(X.a.rng - r0) < 1e-6, '60초 뒤 안 돌아옴'); });
add('Belveth', 'R 패시브: 같은 대상 2타마다 고정 피해, 터질수록 커짐', T => { const X = T.arena('Belveth', 'Garen', { dist: 1, lvl: 11 }); const P = Kit3.S.Belveth.P, r = []; for (let i = 0; i < 4; i++) { const c = cx(X); P.hit(X.g, X.a, X.v, c); r.push(c.r.t); } ok(r[0] === 0 && r[1] > 0 && r[2] === 0 && r[3] > r[1] * 1.8, r.map(x => x.toFixed(1)).join(',')); });
// 블리츠크랭크
add('Blitzcrank', 'Q 끌어오기 + 기절', T => { const X = T.arena('Blitzcrank', 'Garen', { dist: 5 }); X.cast('Q'); ok(Sim.dist(X.a.pos, X.v.pos) < 2 && X.has(X.v, 'stun'), '끌기 ' + Sim.dist(X.a.pos, X.v.pos).toFixed(1)); });
add('Blitzcrank', 'E 다음 평타 띄움', T => { const X = T.arena('Blitzcrank', 'Garen', { dist: 1 }); X.cast('E'); ok(!X.has(X.v, 'knockup'), '평타 전에 뜸'); hit(X); ok(X.has(X.v, 'knockup'), '안 뜸'); });
add('Blitzcrank', 'R 사용: 보호막 파괴 · 침묵', T => { const X = T.arena('Blitzcrank', 'Garen', { dist: 2, lvl: 11 }); X.v.sh = { v: .3, until: X.g.t + 9 }; X.cast('R'); ok(!X.v.sh && X.has(X.v, 'silence'), '보호막/침묵'); });
add('Blitzcrank', 'R 패시브: 궁이 돌고 있지 않을 때만 평타 1초 뒤 피해', T => {
  const X = T.arena('Blitzcrank', 'Garen', { dist: 1, lvl: 11 }); hit(X); const d0 = X.dmgTo(); X.run(1.25, { act: false }); ok(X.dmgTo() > d0 + 30, `${d0} → ${X.dmgTo()}`);
  const Y = T.arena('Blitzcrank', 'Garen', { dist: 1, lvl: 11 }); Y.a.cd2.R = t0(Y) + 50; hit(Y); const e0 = Y.dmgTo(); Y.run(1.25, { act: false }); ok(Y.dmgTo() < e0 + 30, '궁 쿨인데 피해'); });
// 브랜드
add('Brand', 'Q는 불씨가 붙은 대상만 기절', T => { const X = T.arena('Brand', 'Garen', { dist: 3 }); X.cast('Q'); ok(!X.has(X.v, 'stun'), '불씨 없이 기절'); X.reset(); X.cast('Q'); ok(X.has(X.v, 'stun'), '불씨 있는데 기절 없음'); });
add('Brand', '불씨 3중첩이면 2초 뒤 폭발 (최대 체력 비례)', T => { const X = T.arena('Brand', 'Garen', { dist: 3 }); for (let i = 0; i < 3; i++) { X.cast('E'); X.reset(); } const d0 = X.dmgTo(); X.run(2.25, { act: false }); ok(X.dmgTo() - d0 > CStats.now(X.v).maxHP * .05, `폭발 ${X.dmgTo() - d0}`); });
add('Brand', 'R 혼자면 대상 · 브랜드 사이로 3번 · 적이 둘이면 둘 사이를 오가며 (3번 · 2번)', T => {
  const X = T.arena('Brand', 'Garen', { dist: 3, lvl: 11, foes: ['Ornn'] }); const o = X.V[1], p0 = [...X.v.pos]; o.pos = [p0[0] + 20, p0[1]]; X.cast('R'); const d1 = X.dmgTo();
  X.heal(); X.reset(); X.v.pos = [...p0]; o.pos = [p0[0] + 1, p0[1]]; X.cast('R'); ok(Math.abs(X.dmgTo() - d1) < d1 * .15 && X.dmgTo(o) > d1 * .4, `혼자 ${d1} · 둘 ${X.dmgTo()} / ${X.dmgTo(o)}`); });
// 브라움
add('Braum', '평타 4번째에 기절', T => { const X = T.arena('Braum', 'Garen', { dist: 1 }); hit(X, 3); ok(!X.has(X.v, 'stun'), '3타 기절'); hit(X); ok(X.has(X.v, 'stun'), '4타 기절 없음'); });
add('Braum', '첫 중첩 뒤 아군 평타도 쌓는다', T => { const X = T.arena('Braum', 'Garen', { dist: 1, allies: ['Jinx'] }); hit(X); const j = X.A[1]; for (let i = 0; i < 3; i++) Sim3.oneHit(X.g, j, X.v, X.f, {}, CStats.now(j)); ok(X.has(X.v, 'stun'), '아군 평타로 안 쌓임 ' + Kit3.mark(X.v, 'conc', X.a)); });
add('Braum', 'E 방패: 첫 공격 무효 · 그 뒤 피해 감소', T => { const X = T.arena('Braum', 'Garen', { dist: 2 }); X.cast('E'); Sim3.deal(X.g, X.v, X.a, .2, X.f, { tag: 'auto' }); ok(X.a.hp > .99, '첫 공격 들어옴'); Sim3.deal(X.g, X.v, X.a, .2, X.f, { tag: 'auto' }); ok(X.a.hp > .85 && X.a.hp < .99, '감소 ' + X.a.hp); });
add('Braum', 'R 첫 대상은 멀수록 오래 띄운다', T => { const u = X => { const s = Kit3.live(X.v, t0(X)).find(x => x.type === 'knockup'); return s ? s.until - t0(X) : 0; }; const X = T.arena('Braum', 'Garen', { dist: 1.5, lvl: 16 }); X.cast('R'); const Y = T.arena('Braum', 'Garen', { dist: 7.5, lvl: 16 }); Y.cast('R'); ok(u(X) > .5 && u(Y) > u(X) + .6, `가까이 ${u(X)} 멀리 ${u(Y)}`); });
add('Braum', 'W 아군에게 날아가 방어력 · 마저', T => { const X = T.arena('Braum', 'Garen', { dist: 3, allies: ['Jinx'] }); X.A[1].pos = [X.a.pos[0], X.a.pos[1] + 4]; X.cast('W', { ally: X.A[1] }); ok(Sim.dist(X.a.pos, X.A[1].pos) < 1.5 && X.has(X.A[1], 'armF') && X.has(X.a, 'armF'), '보호 안 됨'); });
add('Braum', 'E 방패: 앞에서 날아와 몸에 걸리는 투사체만 뒤 아군 대신 맞는다', T => {
  const X = T.arena('Braum', 'Jinx', { dist: 4, allies: ['Ashe'] }); const sh = X.A[1]; sh.pos = [X.a.pos[0] - 1.5, X.a.pos[1]]; X.cast('E');
  Sim3.deal(X.g, X.v, sh, .2, X.f, { tag: 'auto' }); ok(sh.hp > .99 && X.a.hp > .99, `막기 아군 ${sh.hp} 브라움 ${X.a.hp}`);   // 첫 공격: 브라움이 대신 맞고 무효
  Sim3.deal(X.g, X.v, sh, .2, X.f, { tag: 'auto' }); ok(sh.hp > .99 && X.a.hp < .99, `두 번째 아군 ${sh.hp} 브라움 ${X.a.hp}`);
  sh.pos = [X.a.pos[0] - 1.5, X.a.pos[1] + 3]; Sim3.deal(X.g, X.v, sh, .2, X.f, { tag: 'auto' }); ok(sh.hp < .9, '비껴 선 아군도 막음');
  const Y = T.arena('Braum', 'Garen', { dist: 1, allies: ['Ashe'] }); Y.A[1].pos = [Y.a.pos[0] - 1.5, Y.a.pos[1]]; Y.cast('E'); Sim3.deal(Y.g, Y.v, Y.A[1], .2, Y.f, { tag: 'auto' }); ok(Y.A[1].hp < .9, '근접 평타도 막음'); });
// 브라이어
add('Briar', 'Q 기절 + 방어력 · 마저 감소', T => { const X = T.arena('Briar', 'Garen', { dist: 2.5 }); X.cast('Q'); ok(X.has(X.v, 'stun') && X.has(X.v, 'arm') && X.has(X.v, 'mr'), 'Q 효과 빠짐'); });
add('Briar', 'E 벽에 박으면 추가 피해 + 기절 · 아니면 밀기만', T => {
  const X = T.arena('Briar', 'Garen', { dist: 2 }); const v0 = [...X.v.pos]; X.cast('E'); const d1 = X.dmgTo(); ok(!X.has(X.v, 'stun'), '벽 없이 기절');
  X.heal(); X.reset(); X.v.pos = [...v0]; X.v.dots = []; wallAt(p => p[0] > v0[0] + 1, () => X.cast('E')); ok(X.has(X.v, 'stun') && X.dmgTo() > d1 * 1.5, `벽 ${X.dmgTo()} · 그냥 ${d1}`); });
add('Briar', 'W 광란 → 다시 쓰면 한 입(회복)', T => { const X = T.arena('Briar', 'Garen', { dist: 3 }); X.cast('W', { stage: 0 }); ok(X.has(X.a, 'briF') && X.has(X.a, 'as'), '광란 없음'); X.a.hp = .5; X.run(.75, { act: false }); X.cast('W', { stage: 1, force: 1 }); const h0 = X.a.hp; hit(X); ok(X.a.hp > h0 + .04, `회복 ${h0} → ${X.a.hp}`); });
add('Briar', 'R 첫 챔피언에게 날아가 주변 공포 · 혈광증', T => { const X = T.arena('Briar', 'Garen', { dist: 8, lvl: 11, foes: ['Ornn'] }); X.V[1].pos = [X.v.pos[0] + 1, X.v.pos[1] + 1]; X.cast('R'); ok(Sim.dist(X.a.pos, X.v.pos) < 1.5 && X.has(X.V[1], 'fear') && X.has(X.a, 'briR'), 'R 효과 빠짐'); });
add('Briar', '광란 중에는 가장 가까운 적만 친다', T => {
  const X = T.arena('Briar', 'Garen', { dist: 1, foes: ['Jinx'] }); const j = X.V[1]; j.pos = [X.a.pos[0] + .5, X.a.pos[1] + .3]; X.v.hp = .2; j.hp = 1;
  const pick0 = Sim3.autoTarget(X.g, X.f, X.a, X.V); Kit3.add(X.g, X.a, 'briF', 1, 5, X.a); ok(Sim3.autoTarget(X.g, X.f, X.a, X.V) === j, `광란 대상 ${Sim3.autoTarget(X.g, X.f, X.a, X.V).c} (평소 ${pick0.c})`); });
// 케이틀린
add('Caitlyn', '헤드샷: 6번째 평타마다', T => { const X = T.arena('Caitlyn', 'Garen', { dist: 4 }); const P = Kit3.S.Caitlyn.P, hs = []; for (let i = 0; i < 12; i++) { const c = cx(X); P.hit(X.g, X.a, X.v, c); hs.push(c.hs ? 1 : 0); } ok(hs.join('') === '000001000001', hs.join('')); });
add('Caitlyn', 'E 그물: 뒤로 점프 · 맞은 대상은 바로 헤드샷', T => { const X = T.arena('Caitlyn', 'Garen', { dist: 3 }); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('E'); ok(Sim.dist(X.a.pos, X.v.pos) > d0 + 1.5 && X.has(X.v, 'ms'), '점프 · 둔화'); const c = cx(X); Kit3.S.Caitlyn.P.hit(X.g, X.a, X.v, c); ok(c.hs, '헤드샷 아님'); });
add('Caitlyn', 'W 묶인 대상에 덫 → 1초 뒤 속박 + 덫 헤드샷', T => { const X = T.arena('Caitlyn', 'Garen', { dist: 4 }); X.g.r = () => .99; X.v.cc = t0(X) + 2; X.cast('W'); ok(!X.has(X.v, 'root'), '바로 속박'); X.run(1, { act: false }); ok(X.has(X.v, 'root') && Kit3.mark(X.v, 'hsT', X.a), '속박 없음');
  const Y = T.arena('Caitlyn', 'Garen', { dist: 4 }); Y.g.r = () => .99; Y.cast('W'); Y.v.pos = [Y.v.pos[0] + 3, Y.v.pos[1]]; Y.run(1, { act: false }); ok(!Y.has(Y.v, 'root'), '비켜났는데 속박'); });
add('Caitlyn', 'R 1초 조준 뒤 피해 · 조준 중 기절하면 취소', T => { const X = T.arena('Caitlyn', 'Garen', { dist: 10, lvl: 11 }); X.cast('R'); ok(X.dmgTo() === 0, '바로 피해'); X.run(1.25, { act: false }); ok(X.dmgTo() > 0, '피해 없음');
  const Y = T.arena('Caitlyn', 'Garen', { dist: 10, lvl: 11 }); Y.cast('R'); Kit3.add(Y.g, Y.a, 'stun', 1, 1, Y.v); Y.run(1.25, { act: false }); ok(Y.dmgTo() === 0, '끊겼는데 피해'); });
add('Caitlyn', 'W 덫은 남아 있다가 나중에 밟는 적을 묶는다 · 최대 개수', T => {
  const X = T.arena('Caitlyn', 'Garen', { dist: 4, lvl: 11 }); const at = [X.v.pos[0], X.v.pos[1] + 4]; X.cast('W', { to: at }); X.run(3, { act: false }); ok(!X.has(X.v, 'root'), '안 밟았는데 속박');
  X.v.pos = [...at]; X.run(.25, { act: false }); ok(X.has(X.v, 'root'), '밟았는데 속박 없음');
  const n = () => (X.g.k3z || []).filter(z => z.a === X.a && z.Z.trap && z.until > t0(X)).length; for (let i = 0; i < 5; i++) { X.reset(); Kit3.st(X.a).ammo = {}; X.cast('W', { to: [at[0] + 10 + i, at[1]] }); } const mx = [3, 3, 4, 4, 5][Sim3.rank(X.a, 'W') - 1]; ok(n() === mx, `덫 ${n()} / 최대 ${mx}`); });
// 카밀
add('Camille', 'Q 1.5초 뒤 다시 쓰면 강화: 2배 + 고정 피해', T => { const X = T.arena('Camille', 'Garen', { dist: 1 }); X.cast('Q', { stage: 0 }); ok(!X.ready('Q', { stage: 1 }), '바로 강화'); X.run(1.5, { act: false }); ok(X.ready('Q', { stage: 1 }), '1.5초 뒤 강화 안 됨'); X.cast('Q', { stage: 1 }); const c = { ...cx(X), emp: 'Q' }; Kit3.S.Camille.P.hit(X.g, X.a, X.v, c); ok(c.r.t > 30, '고정 피해 ' + c.r.t); });
add('Camille', 'W 1.1초 뒤 판정 · 바깥쪽이면 최대 체력 비례 추가 + 회복', T => { const X = T.arena('Camille', 'Garen', { dist: 1 }); X.cast('W'); ok(X.dmgTo() === 0, '바로 피해'); X.run(1.25, { act: false }); const d1 = X.dmgTo(); X.heal(); X.reset(); X.v.pos = [X.a.pos[0] + 3.5, X.a.pos[1]]; X.a.hp = .5; X.cast('W'); X.run(1.25, { act: false }); ok(d1 > 0 && X.dmgTo() > d1 * 1.3 && X.a.hp > .5, `바깥 ${X.dmgTo()} 안 ${d1} 체력 ${X.a.hp}`);
  const Y = T.arena('Camille', 'Garen', { dist: 3 }); Y.cast('W'); Y.v.pos = [Y.a.pos[0] - 3, Y.a.pos[1]]; Y.run(1.25, { act: false }); ok(Y.dmgTo() === 0, '부채꼴 밖으로 나갔는데 피해');
  const Z = T.arena('Camille', 'Garen', { dist: 3 }); Z.cast('W'); Kit3.add(Z.g, Z.a, 'stun', 1, 1, Z.v); Z.run(1.25, { act: false }); ok(Z.dmgTo() === 0, '기절했는데 피해'); });
add('Camille', 'E 벽이 있어야 · 벽에서 400 유닛 안 챔피언에 박으면 기절', T => { const X = T.arena('Camille', 'Garen', { dist: 4 }); wallAt(() => false, () => ok(!X.ready('E'), '벽 없이 E')); wallAt(p => p[1] > X.a.pos[1] + 3, () => { ok(X.ready('E'), '벽 있는데 E 안 됨'); X.cast('E'); }); ok(X.has(X.v, 'stun'), '기절 없음');
  const Y = T.arena('Camille', 'Garen', { dist: 4 }); wallAt(p => p[0] < Y.a.pos[0] - 3, () => { ok(Y.ready('E'), '뒤 벽인데 E 안 됨'); ok(!Kit3.hitsOf(Y.a, Y.sk('E'), [...Y.v.pos], Y.v, Y.V).length, '벽에서 먼 대상을 노림'); }); });
add('Camille', 'R 대상은 구역을 못 벗어남(0.25초) · 평타 추가 피해', T => { const X = T.arena('Camille', 'Garen', { dist: 2.5, lvl: 11 }); X.cast('R'); const z = Kit3.st(X.a).camZ; X.v.pos = [z.at[0] + 6, z.at[1]]; X.run(.25, { act: false }); ok(Sim.dist(X.v.pos, z.at) <= 425 / 150 + 1e-6, '빠져나감 ' + Sim.dist(X.v.pos, z.at)); const c = cx(X); Kit3.S.Camille.P.hit(X.g, X.a, X.v, c); ok(c.r.m > 0, '추가 피해 없음'); X.run(4, { act: false }); X.v.pos = [z.at[0] + 6, z.at[1]]; X.run(.5, { act: false }); ok(Sim.dist(X.v.pos, z.at) > 5, '끝났는데 묶임'); });
// 카시오페아
add('Cassiopeia', 'E 중독 대상에게 추가 피해', T => { const X = T.arena('Cassiopeia', 'Garen', { dist: 3 }); X.cast('E'); const d1 = X.dmgTo(); X.heal(); X.reset(); X.cast('Q'); X.run(.5, { act: false }); const h0 = X.dmgTo(); X.cast('E'); ok(X.dmgTo() - h0 > d1 * 1.6, `보통 ${d1} 중독 ${X.dmgTo() - h0}`); });
add('Cassiopeia', 'W 구름: 지면 고정 · 둔화 · 피해', T => { const X = T.arena('Cassiopeia', 'Garen', { dist: 3 }); X.cast('W'); X.run(1, { act: false }); ok(X.has(X.v, 'ground') && X.has(X.v, 'ms') && X.dmgTo() > 0, 'W 효과 빠짐'); });
add('Cassiopeia', 'R 바라보는 적 기절 · 등 돌린 적은 둔화', T => { const X = T.arena('Cassiopeia', 'Garen', { dist: 3, lvl: 11 }); X.cast('R'); ok(X.has(X.v, 'stun'), '기절 없음'); const Y = T.arena('Cassiopeia', 'Garen', { dist: 3, lvl: 11 }); Y.v.trail = [[Y.v.pos[0] - 1, Y.v.pos[1]], [...Y.v.pos]]; Y.cast('R'); ok(!Y.has(Y.v, 'stun') && Y.has(Y.v, 'ms'), '등 돌린 적은 둔화'); });
add('Cassiopeia', 'E 회복: 중독 대상에게 준 피해의 12~16%', T => { const X = T.arena('Cassiopeia', 'Garen', { dist: 3 }); X.a.hp = .5; X.cast('E'); ok(X.a.hp === .5, '중독 없이 회복'); X.reset(); Kit3.addMark(X.g, X.a, X.v, 'psn', 1, 1, 3); const h0 = X.dmgTo(); X.cast('E'); const d = X.dmgTo() - h0, got = (X.a.hp - .5) * CStats.now(X.a).maxHP; ok(got > d * .115 && got < d * .165, `피해 ${d} 회복 ${got.toFixed(1)}`); });
// 초가스
add('Chogath', 'Q 0.627초 뒤 띄움', T => { const X = T.arena('Chogath', 'Garen', { dist: 3 }); X.cast('Q'); ok(!X.has(X.v, 'knockup'), '바로 뜸'); X.run(.75, { act: false }); ok(X.has(X.v, 'knockup'), '안 뜸'); });
add('Chogath', 'W 침묵', T => { const X = T.arena('Chogath', 'Garen', { dist: 2 }); X.cast('W'); ok(X.has(X.v, 'silence'), '침묵 없음'); });
add('Chogath', 'R 처치하면 포식 중첩 → 최대 체력', T => { const X = T.arena('Chogath', 'Garen', { dist: 1, lvl: 11, hp: { foe: .1 } }); const h0 = CStats.now(X.a).maxHP; X.cast('R'); ok(X.v.dead && Kit3.stk(X.a, 'feast') === 1, '중첩 없음'); Kit3.S.Chogath.P.tick(X.g, X.a); ok(CStats.now(X.a).maxHP >= h0 + 80, `체력 ${h0} → ${CStats.now(X.a).maxHP}`); });
add('Chogath', '미니언 포식: 싸움 밖 · R이 있으면 CS가 오를 때 R을 써서 먹는다 (최대 6)', T => {
  const X = T.arena('Chogath', 'Garen', { dist: 1, lvl: 11 }); X.g.fights = []; X.v.pos = [X.a.pos[0] + 30, X.a.pos[1]]; const P = Kit3.S.Chogath.P; P.tick(X.g, X.a); X.a.cs = (X.a.cs || 0) + 1; P.tick(X.g, X.a);
  ok(Kit3.stk(X.a, 'feastM') === 1 && X.a.cd2.R > t0(X) + 30, `중첩 ${Kit3.stk(X.a, 'feastM')} 쿨 ${X.a.cd2.R - t0(X)}`); X.a.cs++; P.tick(X.g, X.a); ok(Kit3.stk(X.a, 'feastM') === 1, 'R 쿨인데 또 먹음'); });
add('Chogath', 'E 다음 3타 강화', T => { const X = T.arena('Chogath', 'Garen', { dist: 1 }); X.cast('E'); hit(X); const d1 = X.dmgTo(); X.heal(); hit(X, 2); X.heal(); hit(X); ok(d1 > X.dmgTo() * 1.3 && X.has(X.v, 'ms'), `강화 ${d1} 4타 ${X.dmgTo()}`); });
// 코르키
add('Corki', 'R 충전 · 세 번째는 대형(2배)', T => { const X = T.arena('Corki', 'Garen', { dist: 4, lvl: 11 }); const d = []; for (let i = 0; i < 3; i++) { X.heal(); X.reset(); X.cast('R'); d.push(X.dmgTo()); } ok(d[2] > d[0] * 1.8, d.join(',')); });
add('Corki', '평타가 R 충전 회복을 당긴다', T => { const X = T.arena('Corki', 'Garen', { dist: 3, lvl: 11 }); X.cast('R'); const am = Kit3.st(X.a).ammo.R, n0 = am.next; hit(X); ok(am.next < n0 - 1.5, `${n0} → ${am.next}`); });
add('Corki', 'E 4초 둘레 피해 + 방어 감소', T => { const X = T.arena('Corki', 'Garen', { dist: 2 }); X.cast('E'); X.run(2, { act: false }); ok(X.dmgTo() > 0 && X.has(X.v, 'armF'), 'E 효과 빠짐'); });
add('Corki', '패시브: 평타 추가 고정 피해', T => { const X = T.arena('Corki', 'Garen', { dist: 3 }); const c = cx(X); Kit3.S.Corki.P.hit(X.g, X.a, X.v, c); ok(c.r.t > 10, '고정 ' + c.r.t); });
add('Corki', 'E 바라보는 쪽 부채꼴만', T => { const X = T.arena('Corki', 'Garen', { dist: 2, foes: ['Ornn'] }); const o = X.V[1]; o.pos = [X.a.pos[0] - 2, X.a.pos[1]]; X.a.hitTo = X.v; X.a.hitAt = X.g.t; X.cast('E'); X.run(1, { act: false }); ok(X.dmgTo() > 0 && X.dmgTo(o) === 0, `앞 ${X.dmgTo()} 뒤 ${X.dmgTo(o)}`); });
add('Corki', 'W 지나간 길 전체가 불탄다', T => { const X = T.arena('Corki', 'Garen', { dist: 4, foes: ['Ornn'] }); const a0 = [...X.a.pos], o = X.V[1]; o.pos = [a0[0] + 1.5, a0[1] + .5]; X.v.pos = [a0[0] + 8, a0[1]]; X.cast('W', { mode: 'norm', to: [a0[0] + 4, a0[1]] }); X.run(2.5, { act: false }); ok(X.dmgTo(o) > 0 && X.dmgTo() === 0, `길 위 ${X.dmgTo(o)} 먼 적 ${X.dmgTo()}`); });
add('Corki', '소포: 4분 뒤 본진에서 받으면 다음 W가 특급 배송(먼 거리 · 띄움)', T => {
  const X = T.arena('Corki', 'Garen', { dist: 4, t: 300 }); ok(X.ready('W', { mode: 'norm' }) && !X.ready('W', { mode: 'pkg' }), '소포 없이 특급');
  const p0 = [...X.a.pos]; X.a.pos = [...Sim.fountain(X.a.side)]; Kit3.S.Corki.P.tick(X.g, X.a); X.a.pos = p0; ok(X.ready('W', { mode: 'pkg' }) && !X.ready('W', { mode: 'norm' }), '소포 받았는데 특급 아님');
  X.v.pos = [p0[0] + 5, p0[1]]; X.cast('W', { mode: 'pkg', to: [p0[0] + 10, p0[1]] }); ok(Sim.dist(X.a.pos, p0) > 6 && X.has(X.v, 'knockup'), `이동 ${Sim.dist(X.a.pos, p0).toFixed(1)}`); X.reset(); ok(X.ready('W', { mode: 'norm' }), '쓰고 나서 보통 W 아님'); });
// 다이애나
add('Diana', 'E 달빛 대상이면 재사용 대기 0.25초', T => { const X = T.arena('Diana', 'Garen', { dist: 4 }); X.cast('Q'); ok(Kit3.mark(X.v, 'moon', X.a), '달빛 없음'); X.cast('E'); ok(X.a.cd2.E - t0(X) < .3 && !Kit3.mark(X.v, 'moon', X.a), '초기화 안 됨'); const Y = T.arena('Diana', 'Garen', { dist: 4 }); Y.cast('E'); ok(Y.a.cd2.E - t0(Y) > 5, '달빛 없이 초기화'); });
add('Diana', 'R 끌어당긴 뒤 1초 뒤 폭발 · 챔피언이 많을수록 강함', T => {
  const X = T.arena('Diana', 'Garen', { dist: 3, lvl: 11, foes: ['Ornn'] }); const o = X.V[1], a0 = [...X.a.pos], v0 = [...X.v.pos]; o.pos = [v0[0] + 20, v0[1]];
  X.cast('R'); ok(Sim.dist(X.a.pos, X.v.pos) < Sim.dist(a0, v0) - .8, '안 끌림'); const h0 = X.dmgTo(); X.run(1.25, { act: false }); const d1 = X.dmgTo() - h0; ok(d1 > 0, '폭발 없음');
  X.heal(); X.reset(); X.v.pos = [...v0]; o.pos = [v0[0], v0[1] + 1]; X.cast('R'); const g0 = X.dmgTo(); X.run(1.25, { act: false }); ok(X.dmgTo() - g0 > d1 * 1.1, `1명 ${d1} 2명 ${X.dmgTo() - g0}`); });
add('Diana', '패시브: 3타마다 범위 베기', T => { const X = T.arena('Diana', 'Garen', { dist: 1 }); const P = Kit3.S.Diana.P, m = []; for (let i = 0; i < 3; i++) { const c = cx(X); P.hit(X.g, X.a, X.v, c); m.push(c.r.m); } ok(m[0] === 0 && m[1] === 0 && m[2] > 0, m.join(',')); });
// 문도
add('DrMundo', 'Q 현재 체력 비례 · 체력이 적어도 최소 피해', T => { const X = T.arena('DrMundo', 'Garen', { dist: 3, hp: { foe: .1 } }); const h0 = X.dmgTo(); X.cast('Q'); ok(X.dmgTo() - h0 > 60 && X.has(X.v, 'ms'), '최소 피해 ' + (X.dmgTo() - h0)); });
add('DrMundo', '패시브: 첫 상태이상 무시 (주기)', T => { const X = T.arena('DrMundo', 'Garen', { dist: 2 }); Kit3.S.DrMundo.P.tick(X.g, X.a); ok(!Kit3.add(X.g, X.a, 'stun', 1, 1, X.v), '첫 기절 걸림'); ok(Kit3.add(X.g, X.a, 'stun', 1, 1, X.v, { id: 'x2' }), '두 번째도 막음'); });
add('DrMundo', 'W 받은 피해 저장 → 4초 끝에 저절로 터져 회복', T => { const X = T.arena('DrMundo', 'Garen', { dist: 1.5 }); X.cast('W', { stage: 0 }); Sim3.deal(X.g, X.v, X.a, .3, X.f, { tag: 'auto' }); const h = X.a.hp; X.run(3.5, { act: false }); ok(X.a.hp < h + .05, '4초 전에 터짐'); X.run(.75, { act: false }); ok(X.a.hp > h + .15, `${h} → ${X.a.hp}`); });
add('DrMundo', 'W 1초 뒤 다시 써서 일찍 터뜨림', T => { const X = T.arena('DrMundo', 'Garen', { dist: 1.5 }); X.cast('W', { stage: 0 }); Sim3.deal(X.g, X.v, X.a, .3, X.f, { tag: 'auto' }); ok(!X.ready('W', { stage: 1 }), '바로 다시 쓰기'); X.run(1, { act: false }); const h = X.a.hp; X.cast('W', { stage: 1 }); ok(X.a.hp > h + .15, `${h} → ${X.a.hp}`); const h2 = X.a.hp; X.run(3.5, { act: false }); ok(X.a.hp < h2 + .05, '두 번 터짐'); });
add('DrMundo', '패시브 통: 문도가 밟으면 재사용 대기 15초 감소 · 적이 밟으면 부서짐', T => {
  const mk = foe => { const X = T.arena('DrMundo', 'Garen', { dist: 6 }); const P = Kit3.S.DrMundo.P; P.tick(X.g, X.a); Kit3.add(X.g, X.a, 'stun', 1, 1, X.v); P.tick(X.g, X.a); const k = Kit3.st(X.a), z = X.g.k3z.find(z2 => z2.a === X.a && z2.until > t0(X)), at0 = k.mpAt; ok(z, '통 없음'); if (foe) { X.v.pos = [...z.at]; X.run(.25, { act: false }); X.v.pos = [X.a.pos[0] + 6, X.a.pos[1]]; } X.a.pos = [...z.at]; X.run(.25, { act: false }); return at0 - k.mpAt; };
  ok(Math.abs(mk(false) - 15) < 1e-6, '줍기 ' + mk(false)); ok(mk(true) === 0, '부서지지 않음'); });
add('DrMundo', 'R 잃은 체력 회복 + 10초 재생', T => { const X = T.arena('DrMundo', 'Garen', { dist: 3, lvl: 11 }); X.a.hp = .3; X.cast('R'); const h1 = X.a.hp; ok(h1 > .35, '즉시 회복 ' + h1); X.run(3, { act: false }); ok(X.a.hp > h1 + .04, '재생 ' + X.a.hp); });
// 드레이븐
add('Draven', 'Q 도끼 최대 2개 · 받으면 다시 강화 + W 초기화', T => { const X = T.arena('Draven', 'Garen', { dist: 3 }); const n = () => Kit3.st(X.a).next.filter(x => x.key === 'Q' && x.n > 0).length; X.cast('Q'); X.reset(); X.cast('Q'); X.reset(); X.cast('Q'); ok(n() === 2, '도끼 ' + n()); X.cast('W'); hit(X); ok(n() === 1, '평타 뒤 ' + n()); X.run(2.25, { act: false }); ok(n() === 2 && !(X.a.cd2.W > t0(X)), '받기 실패'); });
add('Draven', 'R 숭배 중첩만큼 처형', T => { const mk = ad => { const X = T.arena('Draven', 'Garen', { dist: 4, lvl: 11 }); Kit3.st(X.a).stk.ador = { n: ad }; X.v.hp = 450 / CStats.now(X.v).maxHP; X.cast('R'); return X.v; }; ok(mk(400).dead && !mk(0).dead, '처형'); });
add('Draven', 'R 첫 챔피언에서 되돌아오며 길 위 적을 다시 · 뒤 적은 나갈 때 안 맞음', T => {
  const X = T.arena('Draven', 'Garen', { dist: 6, lvl: 11, foes: ['Ornn'] }); const o = X.V[1]; o.pos = [X.v.pos[0] + 2, X.v.pos[1]]; X.cast('R'); const d1 = X.dmgTo(); ok(d1 > 0 && X.dmgTo(o) === 0, `첫 ${d1} 뒤 ${X.dmgTo(o)}`);
  X.run(1, { act: false }); ok(X.dmgTo() > d1 * 1.6, `돌아오며 ${X.dmgTo()} / 처음 ${d1}`);
  const Y = T.arena('Draven', 'Garen', { dist: 6, lvl: 11 }); Y.cast('R'); const e1 = Y.dmgTo(); Y.v.pos = [Y.v.pos[0], Y.v.pos[1] + 6]; Y.run(1, { act: false }); ok(Y.dmgTo() === e1, '비켜났는데 또 맞음'); });
add('Draven', 'E 밀치기 + 둔화', T => { const X = T.arena('Draven', 'Garen', { dist: 3 }); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('E'); ok(Sim.dist(X.a.pos, X.v.pos) > d0 + .3 && X.has(X.v, 'ms'), 'E'); });
// 에코
add('Ekko', '공명: 3번째에 추가 피해 + 이속', T => { const X = T.arena('Ekko', 'Garen', { dist: 1 }); hit(X, 2); ok(!X.has(X.a, 'ms'), '2타 이속'); const d2 = X.dmgTo(); hit(X); ok(X.has(X.a, 'ms') && X.dmgTo() - d2 > d2 / 2 * 1.4, '3타 공명'); });
add('Ekko', 'Q 나갔다 돌아오며 두 번', T => { const X = T.arena('Ekko', 'Garen', { dist: 4 }); X.cast('Q'); const d1 = X.dmgTo(); X.run(2.25, { act: false }); ok(X.dmgTo() > d1 * 1.3, `${d1} → ${X.dmgTo()}`); });
add('Ekko', 'W 3.25초 뒤 구체 · 에코가 닿으면 기절 + 보호막', T => { const X = T.arena('Ekko', 'Garen', { dist: 3 }); X.cast('W'); ok(!X.has(X.v, 'stun'), '바로'); X.run(3.5, { act: false }); ok(X.has(X.v, 'stun') && X.a.sh && X.a.sh.v > 0, '기절 · 보호막 없음'); });
add('Ekko', 'W 구체: 에코가 들어가야 터진다 (멀면 E로, E가 없으면 못 들어감)', T => {
  const X = T.arena('Ekko', 'Garen', { dist: 6 }); X.cast('W'); X.run(3.5, { act: false }); ok(!X.has(X.v, 'stun') && X.has(X.v, 'ms'), '멀리서 터짐');
  X.a.pos = [X.v.pos[0] - 1, X.v.pos[1]]; X.run(.25, { act: false }); ok(X.has(X.v, 'stun') && X.a.sh, '걸어 들어갔는데 안 터짐');
  const Y = T.arena('Ekko', 'Garen', { dist: 4.5 }); Y.cast('W'); Y.a.cd2.E = t0(Y) + 20; Y.run(4.75, { act: false }); ok(!Y.has(Y.v, 'stun'), 'E 없는데 들어감');
  const Z = T.arena('Ekko', 'Garen', { dist: 4.5 }); Z.cast('W'); Z.run(3.5, { act: false }); ok(Z.has(Z.v, 'stun') && Z.a.cd2.E > t0(Z) + 3, 'E로 안 들어감'); });
add('Ekko', 'R 4초 전 자리로(0.25초 단위) · 그동안 잃은 체력만큼 더 회복', T => { const X = T.arena('Ekko', 'Garen', { dist: 3, lvl: 11 }); const p0 = [...X.a.pos]; X.run(1, { act: false }); X.a.pos = [p0[0] - 4, p0[1]]; X.run(.25, { act: false }); X.a.pos = [p0[0] - 8, p0[1]]; X.run(4, { act: false }); X.a.hp = .3; X.cast('R'); ok(Sim.dist(X.a.pos, [p0[0] - 4, p0[1]]) < .5 && X.a.hp > .45, `자리 ${X.a.pos[0] - p0[0]} 체력 ${X.a.hp.toFixed(2)}`); });
// 엘리스
add('Elise', '1레벨부터 거미 변신 · 폼마다 스킬', T => { const X = T.arena('Elise', 'Garen', { dist: 2, lvl: 1 }); ok(X.ready('Q') && !X.ready('Q2'), '사람 폼'); X.cast('R'); ok(Kit3.st(X.a).form === 'S' && X.ready('Q2') && !X.ready('Q'), '거미 폼'); });
add('Elise', '사람 스킬이 맞히면 새끼 거미 → 거미 폼에서 소환', T => { const X = T.arena('Elise', 'Garen', { dist: 3, lvl: 6 }); Kit3.st(X.a).spl = 0; X.cast('Q'); ok(Kit3.st(X.a).spl === 1, '모은 수 ' + Kit3.st(X.a).spl); X.cast('R'); ok(Kit3.st(X.a).units.filter(u => u.name === 'spl').length === 1, '소환 안 됨'); X.reset(); X.cast('R'); ok(Kit3.st(X.a).spl === 1, '돌려 넣기'); });
add('Elise', 'E 고치 기절 · 거미 E 대상 지정 불가 → 대상 뒤로', T => { const X = T.arena('Elise', 'Garen', { dist: 4 }); X.cast('E'); ok(X.has(X.v, 'stun'), '기절 없음'); X.cast('R'); X.cast('E2'); ok(X.has(X.a, 'untarget') && X.a.pos[0] > X.v.pos[0], '하강'); });
add('Elise', '거미 폼은 평타 사거리 125', T => { const X = T.arena('Elise', 'Garen', { dist: 2, lvl: 6 }); const r0 = X.a.rng; ok(r0 > 3, '사람 사거리 ' + r0); X.cast('R'); ok(Math.abs(X.a.rng - 125 / 150) < 1e-6, '거미 사거리 ' + X.a.rng); X.reset(); X.cast('R'); ok(X.a.rng === r0, '돌아온 사거리 ' + X.a.rng); });
// 이블린
add('Evelynn', 'Q 표식(다음 3번 추가 피해) · 3번 다시 쓰기', T => { const X = T.arena('Evelynn', 'Garen', { dist: 3 }); X.cast('Q', { stage: 0 }); ok(Kit3.mark(X.v, 'evQ', X.a) === 3, '표식 ' + Kit3.mark(X.v, 'evQ', X.a)); for (const s of [1, 2, 3]) { X.run(.25, { act: false }); X.cast('Q', { stage: s }); } ok(!Kit3.mark(X.v, 'evQ', X.a) && !X.ready('Q', { stage: 0 }), '다시 쓰기'); });
add('Evelynn', 'W 2.5초 지나 터뜨려야 매혹 · 그 전에 스킬로 터뜨리면 둔화만 · 스킬은 아낀다', T => { const X = T.arena('Evelynn', 'Garen', { dist: 1 }); X.cast('W'); hit(X); ok(!X.has(X.v, 'charm'), '바로 매혹'); X.run(2.5, { act: false }); hit(X); ok(X.has(X.v, 'charm') && X.has(X.v, 'mr'), '매혹 없음');
  const Y = T.arena('Evelynn', 'Garen', { dist: 3 }); Y.cast('W'); const o = Kit3.value(Y.g, Y.f, Y.a, Y.sk('Q', { stage: 0 }), Y.V, Y.A, false); ok(!o || o.v < 0, 'Q 아끼지 않음 ' + (o && o.v)); Y.cast('Q', { stage: 0 }); ok(!Y.has(Y.v, 'charm') && Y.has(Y.v, 'ms') && !(Y.v.k3.evW), '일찍 터뜨림 ' + Y.has(Y.v, 'charm')); });
add('Evelynn', 'R 체력 30% 아래 2.4배 · 뒤로 순간이동', T => { const X = T.arena('Evelynn', 'Garen', { dist: 1.5, lvl: 11 }); const a0 = [...X.a.pos]; X.cast('R'); const d1 = X.dmgTo(); ok(Sim.dist(X.a.pos, X.v.pos) > 4, '안 빠짐'); X.heal(); X.reset(); X.a.pos = [...a0]; X.v.hp = .29; const h0 = X.dmgTo(); X.cast('R'); ok(X.dmgTo() - h0 > d1 * 2 || X.v.dead, `보통 ${d1} 낮음 ${X.dmgTo() - h0}`); });
add('Evelynn', '악마의 그늘(4초 동안 피해를 주고받지 않음)에서 나온 E는 돌진 강화', T => { const X = T.arena('Evelynn', 'Garen', { dist: 2.5 }); ok(X.ready('E', { mode: 'emp' }) && !X.ready('E', { mode: 'norm' }), '강화 E 아님'); X.cast('E', { mode: 'emp' }); X.reset(); ok(X.ready('E', { mode: 'norm' }) && !X.ready('E', { mode: 'emp' }), '두 번째도 강화');
  X.run(4, { act: false }); X.reset(); ok(X.ready('E', { mode: 'emp' }), '4초 쉬었는데 강화 아님'); Sim3.deal(X.g, X.v, X.a, .05, X.f, { tag: 'auto' }); ok(!X.ready('E', { mode: 'emp' }), '맞았는데 강화'); });
// 이즈리얼
add('Ezreal', 'Q 맞히면 모든 스킬 재사용 대기 1.5초 감소', T => { const X = T.arena('Ezreal', 'Garen', { dist: 4 }); X.a.cd2.E = t0(X) + 10; X.cast('Q'); ok(X.a.cd2.E <= t0(X) + 8.51, '감소 없음 ' + (X.a.cd2.E - t0(X))); });
add('Ezreal', 'W 표식 → 다음 스킬이 터뜨림', T => { const X = T.arena('Ezreal', 'Garen', { dist: 4 }); X.cast('Q'); const d0 = X.dmgTo(); X.heal(); X.reset(); X.cast('W'); ok(Kit3.mark(X.v, 'ezW', X.a) && X.dmgTo() === 0, 'W 표식'); X.reset(); X.cast('Q'); ok(!Kit3.mark(X.v, 'ezW', X.a) && X.dmgTo() > d0 * 1.2, `터짐 ${X.dmgTo()} Q만 ${d0}`); });
add('Ezreal', '패시브: 스킬 적중마다 공속', T => { const X = T.arena('Ezreal', 'Garen', { dist: 4 }); const A = CStats.now(X.a), as0 = Champs3.as(X.a, A); for (let i = 0; i < 3; i++) { X.reset(); X.cast('Q'); } ok(Champs3.as(X.a, A) > as0 * 1.25, `${as0} → ${Champs3.as(X.a, A)}`); });
add('Ezreal', 'E 뒤로 순간이동 · 표식 대상 우선', T => { const X = T.arena('Ezreal', 'Garen', { dist: 4, foes: ['Ornn'] }); X.V[1].pos = [X.a.pos[0] + 2, X.a.pos[1] + 1]; Kit3.addMark(X.g, X.a, X.v, 'ezW', 1, 1, 4); const h = Kit3.hitsOf(X.a, X.sk('E'), X.V[1].pos, X.V[1], X.V); ok(h[0] === X.v, '표식 대상 아님'); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('E', { tg: X.V[1] }); ok(Sim.dist(X.a.pos, X.v.pos) > d0 && X.dmgTo() > 0, 'E'); });
