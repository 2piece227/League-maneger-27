// Kit3 테스트: A
const { add, ok } = { add: Kit3Test.add.bind(Kit3Test), ok: Kit3Test.ok };
add('Azir', 'W 병사 2개 충전 · 병사가 평타 대신 마법 피해', T => { const X = T.arena('Azir', 'Garen', { dist: 3.5 }); X.cast('W'); X.reset(); X.run(.5, { act: false }); X.cast('W'); ok(Kit3.st(X.a).units.filter(u => u.name === 'sold').length === 2, '병사 수'); X.run(.5, { act: false }); X.a.cd2.W = 0; ok(!X.ready('W'), '세 번째도 바로'); const ctx = { r: { p: 100, m: 0, t: 0 }, A: CStats.now(X.a) }; Kit3.S.Azir.P.hit(X.g, X.a, X.v, ctx); ok(ctx.r.m > 0 && ctx.r.p === 0, '병사 찌르기 아님'); });
add('Azir', 'Q 병사 없으면 못 씀 · 있으면 병사가 지점으로', T => { const X = T.arena('Azir', 'Garen', { dist: 4 }); ok(!X.ready('Q'), '병사 없이 Q'); X.cast('W'); X.cast('Q', { force: 1 }); ok(X.dmgTo() > 0, 'Q 피해 없음'); });
add('Azir', 'R 셔플: 병사가 상대 딜러 뒤에 있으면 넘어가서 우리 쪽으로 민다', T => { const X = T.arena('Azir', 'Jinx', { dist: 4, lvl: 11, allies: ['Garen'] }); X.A[1].pos = [X.a.pos[0] - 2, X.a.pos[1]]; X.cast('W'); const s = Kit3.st(X.a).units.find(u => u.name === 'sold'); s.pos = [X.v.pos[0] + .8, X.v.pos[1]]; const dv0 = Sim.dist(X.v.pos, X.A[1].pos); X.cast('R'); ok(Sim.dist(X.v.pos, X.A[1].pos) < dv0 - 1.5, `아군까지 ${dv0.toFixed(1)} → ${Sim.dist(X.v.pos, X.A[1].pos).toFixed(1)}`); });
add('Anivia', 'E 냉기(둔화) 대상에게 2배', T => { const X = T.arena('Anivia', 'Garen', { dist: 3 }); X.cast('E'); const d1 = X.dmgTo(); X.heal(); X.reset(); Kit3.add(X.g, X.v, 'ms', -.3, 2, X.a); X.cast('E'); ok(X.dmgTo() > d1 * 1.8, `${d1} → ${X.dmgTo()}`); });
add('Anivia', 'R 토글: 켜면 매 0.5초 피해 · 마나 소모 · 적이 없으면 꺼진다', T => { const X = T.arena('Anivia', 'Garen', { dist: 3, lvl: 11 }); const m0 = X.a.mpCur; X.cast('R'); ok(Kit3.st(X.a).tog.R, '안 켜짐'); const d1 = X.dmgTo(); X.run(2, { act: false }); ok(X.dmgTo() > d1 * 2 && X.a.mpCur < m0 - 60, `피해 ${d1}→${X.dmgTo()} 마나 ${Math.round(m0 - X.a.mpCur)}`); X.v.pos = [X.v.pos[0] + 20, X.v.pos[1]]; X.run(2.5, { act: false }); ok(!Kit3.st(X.a).tog.R, '안 꺼짐'); });
add('Anivia', '패시브: 죽을 피해에 알로 부활 (240초)', T => { const X = T.arena('Anivia', 'Garen', { dist: 3 }); X.g.pl.forEach(p => { if (p.k3) Kit3.S[p.c] && Kit3.S[p.c].P.tick && Kit3.S[p.c].P.tick(X.g, p); }); X.g.r = () => .99; Sim3.deal(X.g, X.v, X.a, 2, X.f, { tag: 'auto' }); ok(!X.a.dead && X.a.hp > .2, '부활 안 함'); });
add('Anivia', 'Q 기절', T => { const X = T.arena('Anivia', 'Garen', { dist: 4 }); X.cast('Q'); ok(X.has(X.v, 'stun'), '기절 없음'); });
// ----- A 묶음 나머지 -----
const hitA = (X, n = 1, v = X.v) => { for (let i = 0; i < n; i++) Kit3.oneHit(X.g, X.a, v, X.f, {}, CStats.now(X.a)); };
const tt = X => X.g.tt;
// 아트록스
add('Aatrox', 'Q 3단: 뒤로 갈수록 강하고 마지막 뒤 쿨 · 4초 안에 안 쓰면 끝', T => {
  // 실험장 자리에 따라 벽이 끼면 3단이 빗나간다: 맞을 때까지 자리를 바꿔 본다 (최대 4번)
  let X, d1, d2, d3 = 0;
  for (let i = 0; i < 4 && !d3; i++) {
    X = T.arena('Aatrox', 'Garen', { dist: 1.5, lvl: 11 }); X.g.r = () => .5;
    X.cast('Q', { stage: 0 }); d1 = X.dmgTo(); X.heal(); X.run(1.25, { act: false });
    ok(X.ready('Q', { stage: 1 }) && !X.ready('Q', { stage: 0 }), '2단 준비 안 됨'); X.cast('Q', { stage: 1 }); d2 = X.dmgTo(); X.heal(); X.run(1.25, { act: false });
    { const dx = X.v.pos[0] - X.a.pos[0], dy = X.v.pos[1] - X.a.pos[1], L = Math.hypot(dx, dy) || 1; X.v.pos = [X.a.pos[0] + dx / L * 2.7, X.a.pos[1] + dy / L * 2.7]; }
    X.cast('Q', { stage: 2, force: 1 }); X.run(.5, { act: false }); d3 = X.dmgTo();
  }
  ok(d2 > d1 * 1.15 && d3 > d2 * 1.1, `${d1} ${d2} ${d3}`); ok(X.a.cd2.Q > tt(X) + 3, '마지막 뒤 쿨 없음');
  const Y = T.arena('Aatrox', 'Garen', { dist: 1.5, lvl: 11 }); Y.g.r = () => .5; Y.cast('Q', { stage: 0 }); Y.run(4.5, { act: false }); ok(!Y.ready('Q', { stage: 1 }) && Y.a.cd2.Q > Y.g.tt, '4초 뒤에도 재시전');
});
add('Aatrox', 'Q 스윗스팟(칼끝 거리): 70% 더 + 띄움', T => {
  const X = T.arena('Aatrox', 'Garen', { dist: 1.5, lvl: 11 }); X.g.r = () => .5; X.cast('Q', { stage: 0 }); const d0 = X.dmgTo(); ok(!X.has(X.v, 'knockup'), '안쪽인데 띄움');
  X.heal(); X.reset(); Kit3.st(X.a).re.Q = null; X.v.pos = [X.a.pos[0] + 3.6, X.a.pos[1]]; X.cast('Q', { stage: 0 }); ok(X.dmgTo() > d0 * 1.5 && X.has(X.v, 'knockup'), `안 ${d0} 끝 ${X.dmgTo()}`);
});
add('Aatrox', 'W 1.5초 버티면 한 번 더 + 끌어옴 · 벗어나면 없음', T => {
  const X = T.arena('Aatrox', 'Garen', { dist: 3 }); X.cast('W'); const d1 = X.dmgTo(); ok(X.has(X.v, 'ms'), '둔화 없음'); const p0 = [...X.v.pos]; X.v.pos = [p0[0] + 1, p0[1]]; X.run(1.75, { act: false }); ok(X.dmgTo() > d1 * 1.8 && Sim.dist(X.v.pos, p0) < .3, `두 번째 없음 ${d1} ${X.dmgTo()}`);
  const Y = T.arena('Aatrox', 'Garen', { dist: 3 }); Y.cast('W'); const e1 = Y.dmgTo(); Y.v.pos = [Y.v.pos[0] + 4, Y.v.pos[1]]; Y.run(1.75, { act: false }); ok(Y.dmgTo() === e1, '벗어났는데 터짐');
});
add('Aatrox', '패시브 강화 평타(최대 체력 %) + 회복 · 다음은 보통', T => {
  const X = T.arena('Aatrox', 'Garen', { dist: 1 }); X.a.hp = .5; hitA(X); const d1 = X.dmgTo(), h1 = X.a.hp; X.heal(); X.a.hp = .5; hitA(X); ok(d1 > X.dmgTo() * 1.3 && h1 > .5, `강화 ${d1} 보통 ${X.dmgTo()} 회복 ${h1}`);
});
add('Aatrox', 'R 공격력 · 회복 증가, 처치 관여하면 연장', T => {
  const X = T.arena('Aatrox', 'Garen', { dist: 1, lvl: 11 }); const ad0 = Kit3.stat(X.a).ad; X.cast('R'); ok(Kit3.stat(X.a).ad > ad0 * 1.25, '공격력 그대로'); X.run(6, { act: false });
  const u0 = Kit3.st(X.a).st.find(x => x.id === 'aaRon').until; Kit3.S.Aatrox.P.kill(X.g, X.a, X.v, true); ok(Kit3.st(X.a).st.find(x => x.id === 'aaRon').until > u0 + 4, '연장 없음');
});
// 아리
add('Ahri', 'Q 돌아올 때 한 번 더(고정) · 길에서 벗어나면 없음', T => {
  const X = T.arena('Ahri', 'Garen', { dist: 3 }); X.cast('Q'); const d1 = X.dmgTo(); X.run(.75, { act: false }); ok(X.dmgTo() > d1 * 1.6, `${d1} → ${X.dmgTo()}`);
  const Y = T.arena('Ahri', 'Garen', { dist: 3 }); Y.cast('Q'); const e1 = Y.dmgTo(); Y.v.pos = [Y.v.pos[0], Y.v.pos[1] + 5]; Y.run(.75, { act: false }); ok(Y.dmgTo() === e1, '벗어났는데 맞음');
});
add('Ahri', 'W 대상이 하나면 불 셋이 몰린다 (둘이면 나뉨)', T => {
  const X = T.arena('Ahri', 'Garen', { dist: 3, foes: ['Ornn'] }); X.V[1].pos = [X.a.pos[0] + 20, X.a.pos[1]]; X.cast('W'); const d1 = X.dmgTo();
  X.heal(); X.reset(); X.V[1].pos = [X.v.pos[0], X.v.pos[1] + .5]; X.cast('W'); const d2 = X.dmgTo(); ok(X.dmgTo(X.V[1]) > 0 && d2 < d1 * .9, `혼자 ${d1} 둘 ${d2}`);
});
add('Ahri', '패시브: CS 9마다 회복', T => { const X = T.arena('Ahri', 'Garen', { dist: 6 }); X.a.hp = .5; Kit3.S.Ahri.P.tick(X.g, X.a); X.a.cs = (X.a.cs || 0) + 8; Kit3.S.Ahri.P.tick(X.g, X.a); ok(X.a.hp === .5, '8에 회복'); X.a.cs += 1; Kit3.S.Ahri.P.tick(X.g, X.a); ok(X.a.hp > .5, '9에 회복 없음'); });
add('Ahri', 'E 매혹 (랭크 지속) · 끌려옴', T => { const X = T.arena('Ahri', 'Garen', { dist: 4 }); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('E'); ok(X.has(X.v, 'charm') && Sim.dist(X.a.pos, X.v.pos) < d0, '매혹 없음'); });
add('Ahri', 'R 세 번 돌진 · 다 쓴 뒤 처치하면 한 번 더', T => {
  const X = T.arena('Ahri', 'Garen', { dist: 6, lvl: 11 }); const p0 = [...X.a.pos]; X.cast('R', { stage: 0 }); ok(Sim.dist(p0, X.a.pos) > 1.5 && X.dmgTo() > 0, '돌진 · 피해 없음');
  X.run(1.25, { act: false }); X.cast('R', { stage: 1 }); X.run(1.25, { act: false }); X.cast('R', { stage: 2 }); ok(!Kit3.st(X.a).re.R && X.a.cd2.R > tt(X) + 10, '세 번 뒤 끝 아님');
  Kit3.S.Ahri.P.kill(X.g, X.a, X.v, true); ok(X.ready('R', { stage: 2 }), '처치 뒤 재시전 없음');
});
// 아칼리
add('Akali', 'E 뒤로 넘으며 표창 → 재시전은 표식 대상에게 돌진', T => {
  const X = T.arena('Akali', 'Garen', { dist: 3 }); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('E', { stage: 0 }); ok(Sim.dist(X.a.pos, X.v.pos) > d0 + 1 && Kit3.mark(X.v, 'akE', X.a), '뒤로 · 표식 없음');
  const d1 = X.dmgTo(); X.run(.5, { act: false }); X.cast('E', { stage: 1 }); ok(Sim.dist(X.a.pos, X.v.pos) < 1.2 && X.dmgTo() > d1 * 1.8, `돌진 피해 ${d1} → ${X.dmgTo()}`);
});
add('Akali', 'R 두 번째는 잃은 체력에 비례 (최대 3배)', T => {
  const X = T.arena('Akali', 'Garen', { dist: 3, lvl: 11 }); X.cast('R', { stage: 0 }); X.run(2.75, { act: false }); X.heal(); X.cast('R', { stage: 1 }); const full = X.dmgTo();
  X.heal(); X.v.hp = .3; Kit3.st(X.a).re.R = { stage: 1, at: tt(X) - 3, until: tt(X) + 5, t0: tt(X) - 3 }; X.v.pos = [X.a.pos[0] + 3, X.a.pos[1]]; X.cast('R', { stage: 1 }); const low = Math.round((.3 - X.v.hp) * CStats.now(X.v).maxHP);
  ok(low > full * 2.3, `가득 ${full} · 30% ${low}`);
});
add('Akali', 'W 장막: 가만히 있으면 지정 불가 · 평타하면 풀림', T => {
  const X = T.arena('Akali', 'Garen', { dist: 2 }); X.cast('W'); X.run(1.5, { act: false }); ok(Kit3.noTarget(X.a, tt(X)), '지정 가능'); hitA(X); X.run(.75, { act: false }); ok(!Kit3.noTarget(X.a, tt(X)), '평타 뒤에도 숨음');
});
add('Akali', '패시브: 고리 밖으로 걸어 나갔다 오는 동안 평타 없음 → 다음 평타 강화 (한 번)', T => {
  const X = T.arena('Akali', 'Garen', { dist: 2 }); hitA(X); const n0 = X.dmgTo(); X.heal(); X.cast('Q'); X.heal(); X.run(.25, { act: false });
  ok(X.has(X.a, 'disarm'), '걸어 나가는 중인데 평타 가능'); hitA(X); ok(X.dmgTo() === 0, '걸어 나가는 중 평타 ' + X.dmgTo());
  X.run(2, { act: false }); ok(!X.has(X.a, 'disarm') && Kit3.st(X.a).ringOut, '고리 밖 안 됨'); hitA(X); const e1 = X.dmgTo(); X.heal(); hitA(X); ok(e1 > n0 * 1.5 && X.dmgTo() < e1 * .8, `보통 ${n0} 강화 ${e1} 다음 ${X.dmgTo()}`);
});
add('Akali', '패시브: 돌진으로 이미 고리 밖이면 바로 강화', T => {
  const X = T.arena('Akali', 'Garen', { dist: 2 }); hitA(X); const n0 = X.dmgTo(); X.heal(); X.cast('Q'); X.heal(); X.a.pos = [X.v.pos[0] - 4, X.v.pos[1]]; X.run(.25, { act: false });
  ok(Kit3.st(X.a).ringOut && !X.has(X.a, 'disarm'), '밖인데 걷기'); X.a.pos = [X.v.pos[0] - 1, X.v.pos[1]]; hitA(X); ok(X.dmgTo() > n0 * 1.5, `보통 ${n0} 강화 ${X.dmgTo()}`);
});
// 아크샨
add('Akshan', '평타 두 발 · 3중첩 추가 마법 피해 + 보호막', T => {
  const X = T.arena('Akshan', 'Garen', { dist: 3 }); hitA(X); ok(Kit3.mark(X.v, 'akP', X.a) === 2, '중첩 ' + Kit3.mark(X.v, 'akP', X.a)); const d1 = X.dmgTo(); hitA(X); ok(X.dmgTo() - d1 > d1 * 1.2 && X.a.sh && X.a.sh.v > 0 && Kit3.mark(X.v, 'akP', X.a) === 1, `터짐 없음 ${d1} ${X.dmgTo()}`);
});
add('Akshan', 'Q 부메랑 왕복 (돌아오며 한 번 더)', T => { const X = T.arena('Akshan', 'Garen', { dist: 3 }); X.cast('Q'); const d1 = X.dmgTo(); X.run(.75, { act: false }); ok(X.dmgTo() > d1 * 1.6, `${d1} → ${X.dmgTo()}`); });
add('Akshan', 'R 2.5초 정조준 뒤 탄환 · 잃은 체력 많을수록 아프다', T => {
  const X = T.arena('Akshan', 'Garen', { dist: 6, lvl: 11 }); X.cast('R'); ok(X.dmgTo() === 0, '바로 쏨'); X.run(2.75, { act: false }); const full = X.dmgTo(); ok(full > 0, '안 쏨');
  X.heal(); X.reset(); X.v.hp = .4; X.cast('R'); X.run(2.75, { act: false }); const low = Math.round((.4 - Math.max(0, X.v.hp)) * CStats.now(X.v).maxHP); ok(low > full * 1.4, `가득 ${full} · 40% ${low}`);
});
add('Akshan', 'W 악당: 아군을 죽인 적을 처치하면 아군 부활', T => {
  const X = T.arena('Akshan', 'Garen', { dist: 3, allies: ['Lux'] }); const al = X.A[1]; Sim.kill(X.g, X.v, al, []); ok(al.dead > X.g.t + 3, '안 죽음');
  Kit3.S.Akshan.P.kill(X.g, X.a, X.v, true); ok(al.dead <= X.g.t + 1, '부활 안 함 ' + (al.dead - X.g.t));
});
add('Akshan', 'E 벽이 없으면 못 쓴다 · 있으면 벽을 중심으로 돌며 사격', T => {
  const X = T.arena('Akshan', 'Garen', { dist: 3 }); const w = Rift.wall; let r0, r1, p0, p1;
  try { Rift.wall = () => false; ok(!X.ready('E', { stage: 0 }), '벽 없이 그네'); Rift.wall = p => Math.abs(p[1] - X.a.pos[1]) > 2.5; ok(X.ready('E', { stage: 0 }), '벽 있는데 못 씀');
    p0 = [...X.a.pos]; X.cast('E', { stage: 0 }); const s = Kit3.st(X.a).akE; r0 = s.r; X.run(1.5, { act: false }); r1 = Sim.dist(X.a.pos, s.c); p1 = [...X.a.pos]; } finally { Rift.wall = w; }
  ok(X.dmgTo() > 0, '사격 없음'); ok(Sim.dist(p0, p1) > 1 && Math.abs(r1 - r0) < .3, `돌기: 이동 ${Sim.dist(p0, p1).toFixed(2)} 반지름 ${r0.toFixed(2)}→${r1.toFixed(2)}`);
});
// 알리스타
add('Alistar', 'W 혼자: 멀리 날리고 기절 · Q가 준비면 WQ(제자리 띄움 + Q 쿨)', T => {
  const X = T.arena('Alistar', 'Garen', { dist: 3 }); X.a.cd2.Q = tt(X) + 9; ok(!X.ready('W', { mode: 'combo' }), 'Q 없이 콤보'); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('W', { mode: 'solo' }); ok(Sim.dist(X.a.pos, X.v.pos) > 3.5 && X.has(X.v, 'stun'), `안 날아감 ${d0}`);
  const Y = T.arena('Alistar', 'Garen', { dist: 3 }); Y.cast('W', { mode: 'combo' }); ok(Sim.dist(Y.a.pos, Y.v.pos) < 2.5 && Y.has(Y.v, 'knockup') && Y.a.cd2.Q > Y.g.tt + 5, 'WQ 아님');
});
add('Alistar', 'E 다섯 번 짓밟으면 다음 평타 기절', T => {
  const X = T.arena('Alistar', 'Garen', { dist: 1.5 }); X.cast('E'); X.run(2.5, { act: false }); ok(Kit3.st(X.a).eRdy > tt(X), '5중첩 안 됨 ' + Kit3.st(X.a).eN); hitA(X); ok(X.has(X.v, 'stun'), '기절 없음');
});
add('Alistar', 'R 상태이상 해제 + 받는 피해 감소 · 묶이면 스스로', T => {
  const X = T.arena('Alistar', 'Garen', { dist: 1.5, lvl: 11 }); Kit3.add(X.g, X.a, 'stun', 1, 3, X.v); ok(!Kit3.canAct(X.a, tt(X), 'sk'), '기절 안 걸림'); X.run(1, { act: false });
  ok(X.has(X.a, 'dr') && Kit3.canAct(X.a, tt(X), 'sk') && X.a.cd2.R > tt(X), 'R 안 씀');
});
add('Alistar', 'E 0.5초마다 짓밟기 (5초 10번)', T => { const X = T.arena('Alistar', 'Garen', { dist: 1.5 }); X.cast('E'); ok(Kit3.st(X.a).eN === 1, '처음 ' + Kit3.st(X.a).eN); X.run(1, { act: false }); ok(Kit3.st(X.a).eN === 3, '1초 뒤 ' + Kit3.st(X.a).eN); });
add('Alistar', '패시브: 근처에서 우리 CS가 오르면(적 미니언 죽음) 중첩 → 7이면 회복', T => {
  const X = T.arena('Alistar', 'Garen', { dist: 6, allies: ['Jinx'] }), jx = X.A[1]; jx.pos = [X.a.pos[0] + 1, X.a.pos[1]]; Kit3.S.Alistar.P.tick(X.g, X.a);
  jx.cs = (jx.cs || 0) + 3; Kit3.S.Alistar.P.tick(X.g, X.a); ok(Kit3.st(X.a).roar === 3, '중첩 ' + Kit3.st(X.a).roar);
  X.a.hp = .5; jx.hp = .5; jx.cs += 4; Kit3.S.Alistar.P.tick(X.g, X.a); ok(X.a.hp > .5 && jx.hp > .5 && !Kit3.st(X.a).roar, '7중첩 회복 없음');
  jx.pos = [X.a.pos[0] + 20, X.a.pos[1]]; jx.cs += 5; Kit3.S.Alistar.P.tick(X.g, X.a); ok(!Kit3.st(X.a).roar, '멀리서 CS인데 중첩');
});
add('Alistar', 'Q 주변 띄움', T => { const X = T.arena('Alistar', 'Garen', { dist: 1.5 }); X.cast('Q'); ok(X.has(X.v, 'knockup') && X.dmgTo() > 0, '띄움 없음'); });
// 암베사
add('Ambessa', 'Q 맞히면 4초 안 내려찍기 · 빗나가면 없음', T => {
  const X = T.arena('Ambessa', 'Garen', { dist: 1.5 }); X.cast('Q', { stage: 0 }); X.run(.5, { act: false }); ok(X.ready('Q', { stage: 1 }), '두 번째 없음'); const d1 = X.dmgTo(); X.cast('Q', { stage: 1 }); ok(X.dmgTo() > d1 * 1.3, '내려찍기 피해 없음');
  const Y = T.arena('Ambessa', 'Garen', { dist: 1.5 }); Y.v.pos = [Y.a.pos[0] + 15, Y.a.pos[1]]; Y.cast('Q', { stage: 0, force: 1 }); Y.run(.5, { act: false }); ok(!Y.ready('Q', { stage: 1 }), '빗나갔는데 두 번째');
});
add('Ambessa', 'W 막으면 내려치기 50% 강해짐', T => {
  const X = T.arena('Ambessa', 'Garen', { dist: 1.5 }); X.cast('W'); X.run(.75, { act: false }); const d0 = X.dmgTo(); X.heal(); X.reset(); X.cast('W'); Sim3.deal(X.g, X.v, X.a, .02, X.f, { tag: 'auto' }); X.run(.75, { act: false }); ok(X.dmgTo() > d0 * 1.35, `보통 ${d0} 막음 ${X.dmgTo()}`);
});
add('Ambessa', 'E 두 번 휘돈다 · 둔화', T => { const X = T.arena('Ambessa', 'Garen', { dist: 1.5 }); X.cast('E'); const d1 = X.dmgTo(); ok(X.has(X.v, 'ms'), '둔화 없음'); X.run(.5, { act: false }); ok(X.dmgTo() > d1 * 1.7, `${d1} → ${X.dmgTo()}`); });
add('Ambessa', 'R 대상 뒤로 · 제압 → 피해 + 기절', T => { const X = T.arena('Ambessa', 'Garen', { dist: 4, lvl: 11 }); X.cast('R'); ok(X.a.pos[0] > X.v.pos[0] && X.has(X.v, 'suppress'), '뒤로 · 제압 없음'); X.run(1, { act: false }); ok(X.dmgTo() > 0, '피해 없음'); });
add('Ambessa', '옛 층 스킬 배율(1.55배)이 붙지 않는다', T => { const X = T.arena('Ambessa', 'Garen', { dist: 1.5 }); const k = Sim3.mul(X.g, X.a, X.v, true) / Sim3.mul(X.g, X.a, X.v, false); ok(k > .85 && k < 1.15, '배율 ' + k.toFixed(2)); });
// 아무무
add('Amumu', 'Q 2회 충전 · 기절 + 대상에게 날아감', T => { const X = T.arena('Amumu', 'Garen', { dist: 5 }); X.cast('Q'); ok(X.has(X.v, 'stun') && Sim.dist(X.a.pos, X.v.pos) < 1.6, '기절 · 이동 없음'); X.run(3, { act: false }); ok(X.ready('Q'), '두 번째 충전 없음'); X.cast('Q'); X.run(.5, { act: false }); ok(!X.ready('Q'), '세 번째도'); });
add('Amumu', 'W 토글: 켜면 주변 피해 · 마나 · 적이 없으면 꺼진다', T => { const X = T.arena('Amumu', 'Garen', { dist: 1.5 }); const m0 = X.a.mpCur; X.cast('W'); X.run(2, { act: false }); ok(X.dmgTo() > 0 && X.a.mpCur < m0 - 5, '피해 · 마나'); X.v.pos = [X.v.pos[0] + 20, X.v.pos[1]]; X.run(2, { act: false }); ok(!Kit3.st(X.a).tog.W, '안 꺼짐'); });
add('Amumu', 'R 범위 기절 1.5초 + 저주', T => { const X = T.arena('Amumu', 'Garen', { dist: 3, lvl: 11, foes: ['Jinx'] }); X.V[1].pos = [X.a.pos[0], X.a.pos[1] + 2.5]; X.cast('R'); ok(X.has(X.v, 'stun') && X.has(X.V[1], 'stun') && X.has(X.v, 'amuCurse'), '범위 기절 · 저주'); });
add('Amumu', '저주: 받는 마법 피해의 10% 고정 피해 더 · 물리 피해는 그대로', T => {
  const X = T.arena('Amumu', 'Garen', { dist: 2, allies: ['Lux'] }), lux = X.A[1];
  const hit = (tag, cursed) => { X.heal(); Kit3.clear(X.v, () => true); if (cursed) Kit3.S.Amumu.P.hit(X.g, X.a, X.v); Sim3.deal(X.g, lux, X.v, .1, X.f, { tag }); return 1 - X.v.hp; };
  const m0 = hit('skill:Q', false), m1 = hit('skill:Q', true); ok(Math.abs(m1 / m0 - 1.1) < .01, `마법 ${m0.toFixed(3)} → ${m1.toFixed(3)}`);
  const X2 = T.arena('Amumu', 'Garen', { dist: 2, allies: ['Jinx'] }), jx = X2.A[1]; const ph = c => { X2.heal(); Kit3.clear(X2.v, () => true); if (c) Kit3.S.Amumu.P.hit(X2.g, X2.a, X2.v); Sim3.deal(X2.g, jx, X2.v, .1, X2.f, { tag: 'skill:W' }); return 1 - X2.v.hp; };
  const p0 = ph(false), p1 = ph(true); ok(Math.abs(p1 - p0) < 1e-6, `물리 ${p0.toFixed(3)} → ${p1.toFixed(3)}`);
});
add('Amumu', 'E 패시브: 평타 맞으면 E 쿨 감소 · 물리 피해 감소', T => { const X = T.arena('Amumu', 'Garen', { dist: 1.5 }); X.cast('E'); const c0 = X.a.cd2.E; Sim3.deal(X.g, X.v, X.a, .02, X.f, { tag: 'auto' }); ok(X.a.cd2.E < c0 - .7 && X.a.hp > .98, '감소 없음'); });
// 애니
add('Annie', '4중첩이면 다음 Q 기절 · 그다음 Q는 아님', T => { const X = T.arena('Annie', 'Garen', { dist: 3 }); ok(Kit3.stk(X.a, 'pyro') === 4, '시작 4중첩 아님'); X.cast('Q'); ok(X.has(X.v, 'stun'), '기절 없음'); X.run(2, { act: false }); X.reset(); X.cast('Q'); ok(!X.has(X.v, 'stun') && Kit3.stk(X.a, 'pyro') === 1, '또 기절'); });
add('Annie', 'Q로 처치하면 쿨 절반', T => { const X = T.arena('Annie', 'Garen', { dist: 3, hp: { foe: .05 } }); X.cast('Q'); ok(X.v.dead && X.a.cd2.Q - tt(X) < Kit3.cdOf(X.a, X.sk('Q')) * .6, '쿨 그대로'); });
add('Annie', 'R 티버: 소환되어 따라다니며 공격', T => { const X = T.arena('Annie', 'Garen', { dist: 3, lvl: 11 }); X.cast('R'); ok(Kit3.st(X.a).units.some(u => u.name === 'tibbers'), '티버 없음'); const d1 = X.dmgTo(); X.run(3, { act: false }); ok(X.dmgTo() > d1, '티버 공격 없음'); });
add('Annie', 'E 방패 반사: 방패 챔피언을 때린 적만 마법 피해 (적마다 한 번)', T => {
  const X = T.arena('Annie', 'Garen', { dist: 3, allies: ['Jinx'], foes: ['Lux'] }), jx = X.A[1], lux = X.V[1]; X.cast('E', { ally: jx });
  Sim3.deal(X.g, X.v, jx, .02, X.f, { tag: 'auto' }); X.run(.25, { act: false }); const d1 = X.dmgTo(); ok(d1 > 0 && X.dmgTo(lux) === 0, `때린 적 ${d1} · 안 때린 적 ${X.dmgTo(lux)}`);
  Sim3.deal(X.g, X.v, jx, .02, X.f, { tag: 'skill:Q' }); X.run(.25, { act: false }); ok(X.dmgTo() === d1, '두 번 반사');
  X.run(3.5, { act: false }); Sim3.deal(X.g, lux, jx, .02, X.f, { tag: 'auto' }); X.run(.25, { act: false }); ok(X.dmgTo(lux) === 0, '방패 끝났는데 반사');
});
add('Annie', 'R 티버 불꽃 오라: 티버 둘레 적에게 초당 피해 (티버가 치지 않는 적도)', T => {
  const X = T.arena('Annie', 'Garen', { dist: 3, lvl: 11, foes: ['Jinx'] }); X.V[1].pos = [X.v.pos[0] + 30, X.v.pos[1]]; X.cast('R'); const u = Kit3.st(X.a).units.find(x => x.name === 'tibbers');
  u.S = { ...u.S, dmg: null }; const d0 = X.dmgTo(X.V[1]); X.V[1].pos = [u.pos[0] + 1, u.pos[1]]; X.run(2, { act: false }); ok(X.dmgTo(X.V[1]) > d0, '오라 피해 없음');
  u.until = 0; const d1 = X.dmgTo(X.V[1]); X.run(2, { act: false }); ok(X.dmgTo(X.V[1]) === d1, '티버가 없는데 오라');
});
add('Annie', 'E 아군 보호막 · 중첩 하나', T => { const X = T.arena('Annie', 'Garen', { dist: 3, allies: ['Jinx'] }); Kit3.st(X.a).stk.pyro = { n: 1 }; X.cast('E', { ally: X.A[1] }); ok(X.A[1].sh && X.A[1].sh.v > 0 && Kit3.stk(X.a, 'pyro') === 2, '보호막 · 중첩'); });
add('Annie', 'R 티버: 주인 곁의 적에게 걸어가 친다 (가만히 서 있지 않음)', T => { const X = T.arena('Annie', 'Garen', { dist: 3, lvl: 11 }); X.cast('R', { force: 1 }); const u = Kit3.st(X.a).units.find(x => x.name === 'tibbers'); ok(u, '티버 없음'); u.pos = [X.a.pos[0] - 1, X.a.pos[1]]; X.v.pos = [X.a.pos[0] + 5, X.a.pos[1]]; X.heal(); const d0 = Sim.dist(u.pos, X.v.pos); X.run(3, { act: false }); ok(Sim.dist(u.pos, X.v.pos) < 1.6 && X.dmgTo() > 0, `거리 ${d0.toFixed(1)} → ${Sim.dist(u.pos, X.v.pos).toFixed(1)} · 피해 ${X.dmgTo()}`); });
// 아펠리오스
add('Aphelios', '월광 50발을 다 쓰면 다음 무기 · 대기열 순서', T => { const X = T.arena('Aphelios', 'Garen', { dist: 3 }); const w = Kit3.st(X.a).aw; ok(w.main === 'C' && w.off === 'S', '시작 무기'); hitA(X, 50); ok(w.main === 'G' && w.q.join() === 'I,Cr,C', '다음 무기 ' + w.main + ' ' + w.q.join()); });
add('Aphelios', 'W 교체 · Q는 주무기에 따라 (그라비툼 둔화 → Q 속박)', T => {
  const X = T.arena('Aphelios', 'Garen', { dist: 3 }); const w = Kit3.st(X.a).aw; w.main = 'G'; w.off = 'S'; w.q = ['C', 'I', 'Cr'];
  ok(X.ready('Q', { mode: 'G' }) && !X.ready('Q', { mode: 'C' }), '그라비툼 Q 아님'); hitA(X); ok(X.has(X.v, 'grav') && X.has(X.v, 'ms'), '둔화 없음'); X.cast('Q', { mode: 'G' }); ok(X.has(X.v, 'root'), '속박 없음');
  X.cast('W'); X.reset(); ok(w.main === 'S' && w.off === 'G' && X.ready('Q', { mode: 'S' }), '교체 안 됨');
});
add('Aphelios', '칼리버 Q 표식 → 곧 보조무기로 한 발 더', T => { const X = T.arena('Aphelios', 'Garen', { dist: 5 }); X.cast('Q', { mode: 'C' }); const d1 = X.dmgTo(); ok(Kit3.mark(X.v, 'apC', X.a), '표식 없음'); X.run(.75, { act: false }); ok(X.dmgTo() > d1 * 1.3 && !Kit3.mark(X.v, 'apC', X.a), `한 발 없음 ${d1} ${X.dmgTo()}`); });
add('Aphelios', 'R 둘레 대상마다 주무기 한 발 · 세베룸이면 회복', T => { const X = T.arena('Aphelios', 'Garen', { dist: 4, lvl: 11, foes: ['Jinx'] }); X.V[1].pos = [X.v.pos[0], X.v.pos[1] + 1]; const w = Kit3.st(X.a).aw; w.main = 'S'; w.off = 'C'; X.a.hp = .3; X.cast('R'); X.run(.5, { act: false }); ok(X.dmgTo(X.V[1]) > 0 && X.a.hp > .45, `둘레 ${X.dmgTo(X.V[1])} 회복 ${X.a.hp.toFixed(2)}`); });
// 애쉬
add('Ashe', '평타 냉기 둔화 · 치명타는 추가 피해 없이 둔화 2배', T => {
  const X = T.arena('Ashe', 'Garen', { dist: 4 }); const A = CStats.now(X.a), ctx = c => ({ r: { p: A.ad * (c ? 1 + A.critX : 1), m: 0, t: 0 }, crit: c, A });
  const a1 = ctx(false), a2 = ctx(true); Kit3.S.Ashe.P.hit(X.g, X.a, X.v, a1); const s1 = Kit3.max(X.v, 'ms', tt(X)); Kit3.clear(X.v, () => true); Kit3.S.Ashe.P.hit(X.g, X.a, X.v, a2);
  ok(Math.abs(a1.r.p - a2.r.p) < 1, `치명타 피해 ${a1.r.p} ${a2.r.p}`); ok(Kit3.live(X.v, tt(X)).some(x => x.type === 'ms' && x.v < -.35), '둔화 2배 아님'); ok(X.has(X.v, 'ms'), '둔화 없음');
});
add('Ashe', 'Q 집중 4중첩이어야 · 켜면 평타 강해지고 공속', T => { const X = T.arena('Ashe', 'Garen', { dist: 4 }); ok(!X.ready('Q'), '중첩 없이 Q'); hitA(X); const d1 = X.dmgTo(); hitA(X, 3); ok(X.ready('Q'), '4중첩인데 못 씀'); X.cast('Q'); X.heal(); hitA(X); ok(X.dmgTo() > d1 * 1.05 && X.has(X.a, 'as'), `${d1} → ${X.dmgTo()}`); });
add('Ashe', 'R 멀리서 맞힐수록 오래 기절 · 둘레도 피해 · 전역 저격 사거리', T => {
  const X = T.arena('Ashe', 'Garen', { dist: 3, lvl: 11, foes: ['Jinx'] }); X.V[1].pos = [X.v.pos[0], X.v.pos[1] + 1]; X.cast('R'); const s1 = Kit3.st(X.v).st.find(x => x.type === 'stun'); ok(s1 && X.dmgTo(X.V[1]) > 0 && !X.has(X.V[1], 'stun'), '둘레 · 기절');
  const Y = T.arena('Ashe', 'Garen', { dist: 10, lvl: 11 }); Y.cast('R'); const s2 = Kit3.st(Y.v).st.find(x => x.type === 'stun'); ok(s2 && s2.until - Y.g.tt > s1.until - X.g.tt + 1, '거리 비례 아님'); ok(Y.sk('R').fx.r >= 3000, '전역 아님');
});
// 아우렐리온 솔
add('AurelionSol', 'Q 숨결: 1초마다 폭발 · 별가루 +2', T => { const X = T.arena('AurelionSol', 'Garen', { dist: 3 }); X.cast('Q'); X.run(2.5, { act: false }); ok(X.dmgTo() > 0 && Kit3.stk(X.a, 'sd') >= 4, '별가루 ' + Kit3.stk(X.a, 'sd')); });
add('AurelionSol', 'E 블랙홀 끌어당김 · 가운데 처형', T => {
  const X = T.arena('AurelionSol', 'Garen', { dist: 4 }); const c = [...X.v.pos]; X.v.pos = [c[0] + 1.2, c[1]]; X.cast('E', { to: c }); X.run(1.5, { act: false }); ok(Sim.dist(X.v.pos, c) < 1 && X.dmgTo() > 0, '안 끌림');
  X.v.hp = .04; X.run(.5, { act: false }); ok(X.v.dead, '처형 안 함');
});
add('AurelionSol', 'R 별가루 75면 천상의 강림(띄움 + 충격파)', T => {
  const X = T.arena('AurelionSol', 'Garen', { dist: 4, lvl: 11, foes: ['Jinx'] }); X.V[1].pos = [X.v.pos[0] + 5, X.v.pos[1]]; ok(X.ready('R', { mode: 'fall' }) && !X.ready('R', { mode: 'skies' }), '처음부터 강림');
  X.cast('R', { mode: 'fall' }); X.run(1.5, { act: false }); ok(X.has(X.v, 'stun'), '기절 없음'); X.reset(); X.heal(); Kit3.addStk(X.g, X.a, 'sd', 80);
  ok(X.ready('R', { mode: 'skies' }), '강림 안 됨'); X.cast('R', { mode: 'skies' }); X.run(2.25, { act: false }); ok(X.has(X.v, 'knockup') && X.dmgTo(X.V[1]) > 0, '띄움 · 충격파 없음');
});
add('AurelionSol', 'Q 숨결 중: 평타는 못 치고 E는 섞어 쓴다', T => {
  const X = T.arena('AurelionSol', 'Garen', { dist: 3 }); X.cast('Q'); ok(!(X.a.castUntil > X.g.tt), '숨결이 시전 대기를 잡음'); ok(!X.ready('Q'), '숨결 중 Q 다시');
  X.run(.25, { act: false }); ok(X.has(X.a, 'disarm'), '숨결 중 평타 가능'); ok(X.ready('E'), '숨결 중 E 못 씀'); X.cast('E'); ok(Kit3.st(X.a).chan && Kit3.st(X.a).chan.key === 'Q', 'E 쓰니 숨결 끊김');
});
add('AurelionSol', 'E 블랙홀: 0.25초마다 피해', T => { const X = T.arena('AurelionSol', 'Garen', { dist: 4 }); X.cast('E'); X.run(.5, { act: false }); const d1 = X.dmgTo(); X.run(.25, { act: false }); const d2 = X.dmgTo(); X.run(.25, { act: false }); ok(d1 > 0 && d2 > d1 && X.dmgTo() > d2, `${d1} ${d2} ${X.dmgTo()}`); });
add('AurelionSol', 'W 비행하면 Q 재사용 대기 초기화', T => { const X = T.arena('AurelionSol', 'Garen', { dist: 6 }); X.a.cd2.Q = tt(X) + 3; const p0 = [...X.a.pos]; X.cast('W', { tg: X.v }); ok(!(X.a.cd2.Q > tt(X)) && Sim.dist(p0, X.a.pos) > .5, 'Q 그대로 · 이동 없음'); });
// 오로라
add('Aurora', 'Q 표식 → 재시전 거둬들이기 · 안 하면 3.5초 뒤 저절로', T => {
  const X = T.arena('Aurora', 'Garen', { dist: 3 }); X.cast('Q', { stage: 0 }); const d1 = X.dmgTo(); ok(Kit3.mark(X.v, 'auQ', X.a), '표식 없음'); X.run(.5, { act: false }); X.cast('Q', { stage: 1 }); ok(X.dmgTo() > d1 * 1.7 && !Kit3.mark(X.v, 'auQ', X.a), '거둬들이기 없음');
  const Y = T.arena('Aurora', 'Garen', { dist: 3 }); Y.cast('Q', { stage: 0 }); const e1 = Y.dmgTo(); Y.run(3.75, { act: false }); ok(Y.dmgTo() > e1 * 1.7, '자동 거둬들이기 없음');
});
add('Aurora', '패시브 3중첩: 최대 체력 % 추가 피해 + 정령 회복', T => { const X = T.arena('Aurora', 'Garen', { dist: 3 }); hitA(X, 2); const d2 = X.dmgTo(); hitA(X); ok(X.dmgTo() - d2 > d2 * .6 && Kit3.stk(X.a, 'spirit') === 1, '퇴마 없음'); X.a.hp = .5; Kit3.S.Aurora.P.tick(X.g, X.a); ok(X.a.hp > .5, '정령 회복 없음'); });
add('Aurora', 'W 도약 · 보이지 않음 · 처치 관여하면 초기화', T => { const X = T.arena('Aurora', 'Garen', { dist: 2 }); X.cast('W', { to: [X.a.pos[0] - 5, X.a.pos[1]] }); ok(Kit3.untargetable(X.a, tt(X)) && X.a.cd2.W > tt(X), '은신 없음'); Kit3.S.Aurora.P.kill(X.g, X.a, X.v, true); ok(X.ready('W'), '초기화 없음'); });
add('Aurora', 'E 뒤로 밀려나며 둔화', T => { const X = T.arena('Aurora', 'Garen', { dist: 3 }); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('E'); ok(Sim.dist(X.a.pos, X.v.pos) > d0 + 1 && X.has(X.v, 'ms') && X.dmgTo() > 0, '반동 · 둔화'); });
add('Aurora', 'R 충격파 둔화 + 경계 지역(부딪히면 둔화)', T => { const X = T.arena('Aurora', 'Garen', { dist: 4, lvl: 11 }); X.cast('R'); ok(X.dmgTo() > 0 && X.has(X.v, 'ms'), '충격파 없음'); ok((X.g.k3z || []).some(z => z.a === X.a), '경계 없음'); });
