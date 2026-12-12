// Kit3 테스트: S
const { add, ok } = { add: Kit3Test.add.bind(Kit3Test), ok: Kit3Test.ok };
const hit = (X, n = 1, a = X.a, v = X.v) => { for (let i = 0; i < n; i++) Kit3.oneHit(X.g, a, v, X.f, {}, CStats.now(a)); };
const tt = X => X.g.tt ?? X.g.t;
const by = (X, p, id) => Kit3.live(p, tt(X)).some(x => x.id === id);

// 사미라
add('Samira', '서로 다른 공격을 이어야 스타일이 쌓인다 (같은 평타만은 1)', T => { const X = T.arena('Samira', 'Garen', { dist: 1.2 }); hit(X, 3); ok(Kit3.stk(X.a, 'style') === 1, '평타 3번 ' + Kit3.stk(X.a, 'style')); X.cast('Q', { mode: 'slash' }); hit(X); ok(Kit3.stk(X.a, 'style') === 3, '평타-Q-평타 ' + Kit3.stk(X.a, 'style')); });
add('Samira', 'R은 스타일 6중첩일 때만 · 2초 동안 주변 난사 · 스타일 소모', T => {
  const X = T.arena('Samira', 'Garen', { dist: 1.2, lvl: 11 }); ok(!X.ready('R'), '중첩 없이 R');
  hit(X); X.cast('Q', { mode: 'slash' }); hit(X); X.cast('W'); hit(X); X.cast('E'); ok(Kit3.stk(X.a, 'style') === 6, '스타일 ' + Kit3.stk(X.a, 'style'));
  ok(X.ready('R'), 'R 준비 안 됨'); X.heal(); X.cast('R'); X.run(2.25, { act: false }); const ex = Sim3.frac(X.a, X.v, Kit3.amt(X.a, 'R', X.v)) * CStats.now(X.v).maxHP; ok(X.dmgTo() > ex * .6, `R 피해 ${X.dmgTo()} · 10발 ${Math.round(ex)}`); ok(Kit3.stk(X.a, 'style') === 0, '스타일 안 씀'); });
add('Samira', 'E 처치 관여하면 E 초기화', T => { const X = T.arena('Samira', 'Ashe', { dist: 3, hp: { foe: .02 } }); X.cast('E'); ok(X.v.dead, '안 죽음 ' + X.v.hp); ok(!(X.a.cd2.E > tt(X) + .1), 'E 쿨 ' + (X.a.cd2.E - tt(X))); });
add('Samira', 'W 원거리 평타를 막는다', T => { const X = T.arena('Samira', 'Jinx', { dist: 3 }); X.cast('W'); Sim3.oneHit(X.g, X.v, X.a, X.f, {}, CStats.now(X.v)); ok(X.dmgTo(X.a) === 0, '막지 못함 ' + X.dmgTo(X.a)); });
add('Samira', 'W 투사체 스킬은 막고 지역 스킬은 그대로', T => { const X = T.arena('Samira', 'Jinx', { dist: 2, foes: ['Garen'] }); X.cast('W'); Sim3.deal(X.g, X.v, X.a, .05, X.f, { tag: 'skill:W' }); ok(X.dmgTo(X.a) === 0, '진 W(투사체)를 못 막음 ' + X.dmgTo(X.a)); Sim3.deal(X.g, X.V[1], X.a, .05, X.f, { tag: 'skill:E' }); ok(X.dmgTo(X.a) > 0, '가렌 E(지역)까지 막음'); });

// 세주아니
add('Sejuani', 'E는 냉기 4중첩 대상만 · 기절 · 얼음 표식은 다음 평타가 깬다', T => {
  const X = T.arena('Sejuani', 'Garen', { dist: 1 }); ok(!Kit3.hitsOf(X.a, X.sk('E'), X.v.pos, X.v, X.V).length, '중첩 없이 E');
  hit(X, 4); ok(Kit3.mark(X.v, 'frost', X.a) === 4, '냉기 ' + Kit3.mark(X.v, 'frost', X.a)); X.cast('E'); ok(X.has(X.v, 'stun') && Kit3.mark(X.v, 'frozen', X.a), '기절 · 얼음 없음');
  X.heal(); hit(X); const d1 = X.dmgTo(); X.heal(); hit(X); ok(d1 > X.dmgTo() + CStats.now(X.v).maxHP * .04, `얼음 깨기 ${d1} · 보통 ${X.dmgTo()}`); });
add('Sejuani', 'R 425 넘게 날아가면 강화 (피해 · 1.5초 기절)', T => {
  const X = T.arena('Sejuani', 'Garen', { dist: 2, lvl: 11 }); X.cast('R'); const d1 = X.dmgTo(), c1 = X.v.cc - tt(X);
  const Y = T.arena('Sejuani', 'Garen', { dist: 5, lvl: 11 }); Y.cast('R'); const c2 = Y.v.cc - tt(Y);
  ok(Y.dmgTo() > d1 * 1.4 && c2 > c1 + .3, `가까이 ${d1}/${c1.toFixed(2)} 멀리 ${Y.dmgTo()}/${c2.toFixed(2)}`); });
add('Sejuani', '서리 갑옷: 챔피언에게 맞으면 3초 뒤 사라진다', T => { const X = T.arena('Sejuani', 'Garen', { dist: 1 }); ok(by(X, X.a, 'sejFA'), '갑옷 없음'); Sim3.deal(X.g, X.v, X.a, .05, X.f, { tag: 'auto' }); X.run(1, { act: false }); ok(by(X, X.a, 'sejFA'), '바로 사라짐'); X.run(2.5, { act: false }); ok(!by(X, X.a, 'sejFA'), '안 사라짐'); });
add('Sejuani', '근처 아군 근접 평타도 냉기를 쌓는다', T => { const X = T.arena('Sejuani', 'Ashe', { dist: 2, allies: ['Garen'] }); const m = X.A[1]; m.pos = [X.v.pos[0] - 1, X.v.pos[1]]; Sim3.oneHit(X.g, m, X.v, X.f, {}, CStats.now(m)); ok(Kit3.mark(X.v, 'frost', X.a) === 1, '냉기 ' + Kit3.mark(X.v, 'frost', X.a)); });

// 세나
add('Senna', 'W 1초 뒤 대상과 주변 적 속박', T => { const X = T.arena('Senna', 'Garen', { dist: 4, foes: ['Ornn'] }); X.cast('W'); ok(!X.has(X.v, 'root'), '바로 속박'); X.run(1.25, { act: false }); ok(X.has(X.v, 'root') && X.has(X.V[1], 'root'), '속박 없음'); });
add('Senna', 'Q 적 피해 · 선 위 아군 회복', T => { const X = T.arena('Senna', 'Ashe', { dist: 4, allies: ['Jinx'] }); const j = X.A[1]; j.pos = [X.a.pos[0] + 2, X.a.pos[1]]; j.hp = .5; X.cast('Q'); ok(X.dmgTo() > 0, '피해 없음'); ok(j.hp > .5, '아군 회복 없음'); });
add('Senna', '평타가 안개를 묻히고 다음 평타가 거둬 영혼 +1', T => { const X = T.arena('Senna', 'Garen', { dist: 3 }); const s0 = Kit3.stk(X.a, 'soul'); hit(X); ok(Kit3.mark(X.v, 'mist', X.a), '안개 없음'); hit(X); ok(Kit3.stk(X.a, 'soul') >= s0 + 1, `영혼 ${s0} → ${Kit3.stk(X.a, 'soul')}`); });
add('Senna', '근처 아군이 잡은 미니언(CS)에서 안개 망령 → 영혼 28%', T => { const X = T.arena('Senna', 'Garen', { dist: 4, allies: ['Jinx'] }); const P = Kit3.S.Senna.P, j = X.A[1]; P.tick(X.g, X.a); const s0 = Kit3.stk(X.a, 'soul'); j.cs = (j.cs || 0) + 10; P.tick(X.g, X.a); const d = Kit3.stk(X.a, 'soul') - s0; ok(Math.abs(d - 2.8) < .05, '영혼 +' + d.toFixed(2)); j.pos = [X.a.pos[0] + 30, X.a.pos[1]]; j.cs += 10; const s1 = Kit3.stk(X.a, 'soul'); P.tick(X.g, X.a); ok(Kit3.stk(X.a, 'soul') - s1 < .1, '멀리 있는 아군 CS도 셈'); });
add('Senna', 'E 위장: 가까운 적이 없으면 대상 지정 불가 · 가까우면 보인다 · 평타를 치면 풀린다', T => {
  const X = T.arena('Senna', 'Garen', { dist: 6 }); X.cast('E'); X.run(.25, { act: false }); ok(Kit3.untargetable(X.a, tt(X)), '멀리 있는데 위장 아님'); ok(X.has(X.a, 'ms'), '이동 속도 없음');
  Sim3.oneHit(X.g, X.a, X.v, X.f, {}, CStats.now(X.a)); ok(!Kit3.untargetable(X.a, tt(X)), '평타 뒤에도 위장'); X.run(1, { act: false }); ok(!Kit3.untargetable(X.a, tt(X)), '1.75초 전에 다시 위장'); X.run(1, { act: false }); ok(Kit3.untargetable(X.a, tt(X)), '1.75초 뒤 다시 위장 안 됨');
  const Y = T.arena('Senna', 'Garen', { dist: 2 }); Y.cast('E'); Y.run(.25, { act: false }); ok(!Kit3.untargetable(Y.a, tt(Y)), '가까운 적에게도 숨음'); });
add('Senna', 'R 전역: 멀리 있는 적도 맞고 자신 보호막', T => { const X = T.arena('Senna', 'Garen', { dist: 25, lvl: 11 }); X.cast('R'); ok(X.dmgTo() > 0, '피해 없음'); ok(X.a.sh && X.a.sh.v > 0, '보호막 없음'); });

// 세라핀
add('Seraphine', '메아리: 2중첩이면 다음 기본 스킬이 두 번', T => { const X = T.arena('Seraphine', 'Garen', { dist: 4 }); X.cast('Q'); const d1 = X.dmgTo(); X.heal(); X.reset(); X.cast('Q'); ok(d1 > X.dmgTo() * 1.7, `메아리 ${d1} · 한 번 ${X.dmgTo()}`); });
add('Seraphine', 'E: 둔화된 적은 속박 · 묶인 적은 기절', T => {
  const X = T.arena('Seraphine', 'Garen', { dist: 4 }); Kit3.st(X.a).echo = 0; X.cast('E'); ok(X.has(X.v, 'ms') && !X.has(X.v, 'root'), '첫 E에 속박'); X.reset(); X.cast('E'); ok(X.has(X.v, 'root'), '둔화된 적 속박 없음');
  const Y = T.arena('Seraphine', 'Garen', { dist: 4 }); Kit3.st(Y.a).echo = 0; Kit3.add(Y.g, Y.v, 'stun', 1, 1, null); Y.cast('E'); ok(Kit3.live(Y.v, tt(Y)).some(x => x.type === 'stun' && x.src === Y.a), '묶인 적 기절 없음'); });
add('Seraphine', 'R 챔피언을 맞힐 때마다 더 멀리', T => { const X = T.arena('Seraphine', 'Garen', { dist: 6, lvl: 11, foes: ['Ornn'] }); X.V[1].pos = [X.a.pos[0] + 13, X.a.pos[1]]; ok(Kit3.hitsOf(X.a, X.sk('R'), X.v.pos, X.v, X.V).length === 2, '이어지지 않음'); X.v.pos = [X.a.pos[0] + 6, X.a.pos[1] + 5]; ok(Kit3.hitsOf(X.a, X.sk('R'), X.V[1].pos, X.V[1], X.V).length === 0, '1200 넘게 닿음'); });
add('Seraphine', 'W 보호막 (이미 보호막이면 2.5초 뒤 회복)', T => { const X = T.arena('Seraphine', 'Garen', { dist: 4 }); Kit3.st(X.a).echo = 0; X.a.hp = .5; X.cast('W'); ok(X.a.sh && X.a.sh.v > 0, '보호막 없음'); X.reset(); X.cast('W'); X.a.sh = null; X.run(2.5, { act: false }); ok(X.a.hp > .5, '회복 없음'); });

// 세트
add('Sett', '오른 주먹(두 번째 평타) 추가 피해', T => { const X = T.arena('Sett', 'Garen', { dist: 1 }); hit(X); const d1 = X.dmgTo(); X.heal(); hit(X); ok(X.dmgTo() > d1 * 1.2, `왼 ${d1} 오른 ${X.dmgTo()}`); });
add('Sett', 'W 받은 피해(투지)가 많을수록 강하고 보호막', T => {
  const X = T.arena('Sett', 'Garen', { dist: 3 }); X.cast('W'); const d1 = X.dmgTo();
  const Y = T.arena('Sett', 'Garen', { dist: 3 }); Sim3.deal(Y.g, Y.v, Y.a, .3, Y.f, { tag: 'auto' }); ok(Kit3.st(Y.a).grit > 0, '투지 없음'); Y.cast('W');
  ok(Y.dmgTo() > d1 * 1.3 && Y.a.sh && Y.a.sh.v > 0, `투지 없이 ${d1} · 있을 때 ${Y.dmgTo()}`); });
add('Sett', 'E 앞뒤에 적이 있으면 기절 · 한쪽이면 끌기만', T => {
  const X = T.arena('Sett', 'Garen', { dist: 2, foes: ['Ornn'] }); X.V[1].pos = [X.a.pos[0] - 2, X.a.pos[1]]; X.cast('E'); ok(X.has(X.v, 'stun') && X.has(X.V[1], 'stun'), '양쪽인데 기절 없음');
  const Y = T.arena('Sett', 'Garen', { dist: 2.5 }); const d0 = Sim.dist(Y.a.pos, Y.v.pos); Y.cast('E'); ok(!Y.has(Y.v, 'stun') && Sim.dist(Y.a.pos, Y.v.pos) < d0 - .5, '한쪽인데 기절 · 안 끌림'); });
add('Sett', 'R 제압 · 앞으로 메치기 · 대상 추가 체력 비례', T => { const X = T.arena('Sett', 'Ornn', { dist: 2, lvl: 11, items: ['Warmog\'s Armor'].map(n => (App.db.items || []).find(i => i.name === n)).filter(Boolean) }); const p0 = [...X.v.pos]; X.cast('R'); ok(X.has(X.v, 'suppress'), '제압 없음'); ok(Sim.dist(p0, X.v.pos) > 3, '안 날아감'); ok(X.dmgTo() > 0, '피해 없음'); });

// 샤코
add('Shaco', 'W 상자: 공포 + 5초 사격', T => { const X = T.arena('Shaco', 'Garen', { dist: 2 }); X.cast('W'); ok(X.has(X.v, 'fear'), '공포 없음'); const d1 = X.dmgTo(); X.run(3, { act: false }); ok(X.dmgTo() > d1, '사격 없음'); });
add('Shaco', 'R 분신 소환 · 죽으면 폭발해 공포', T => { const X = T.arena('Shaco', 'Garen', { dist: 2, lvl: 11 }); X.cast('R'); const u = Kit3.st(X.a).units.find(x => x.name === 'clone'); ok(u, '분신 없음'); u.pos = [...X.v.pos]; u.hp = 0; X.run(1, { act: false }); ok(X.has(X.v, 'fear') && X.dmgTo() > 0, '폭발 없음'); });
add('Shaco', 'Q 대상 뒤로 순간 이동 · 다음 평타 강화', T => { const X = T.arena('Shaco', 'Garen', { dist: 3 }); hit(X); const d0 = X.dmgTo(); X.heal(); X.cast('Q', { mode: 'go' }); ok(Sim.dist(X.a.pos, X.v.pos) < 1.2, '안 붙음'); hit(X); ok(X.dmgTo() > d0 * 1.5, `보통 ${d0} · 강화 ${X.dmgTo()}`); });
add('Shaco', 'E 체력 30% 아래면 1.5배', T => { const X = T.arena('Shaco', 'Garen', { dist: 3 }); X.cast('E'); const d1 = X.dmgTo(); X.heal(); X.reset(); X.v.hp = .25; X.cast('E'); const d2 = (.25 - X.v.hp) * CStats.now(X.v).maxHP; ok(d2 > d1 * 1.4, `${d1} → ${Math.round(d2)}`); });
add('Shaco', '뒤치기: 대상이 다른 쪽을 보고 있을 때 등 뒤에서만', T => {
  const X = T.arena('Shaco', 'Garen', { dist: 1, allies: ['Ornn'] }); const o = X.A[1]; o.pos = [X.v.pos[0] + 1, X.v.pos[1]];
  X.v.hitTo = X.a; X.v.hitAt = X.g.t; hit(X); const d0 = X.dmgTo(); X.heal(); X.v.hitTo = o; X.v.hitAt = X.g.t; hit(X); ok(X.dmgTo() > d0 * 1.1, `앞 ${d0} · 뒤 ${X.dmgTo()}`); });
add('Shaco', 'Q 투명(2.5초~) · 평타를 치면 풀린다', T => { const X = T.arena('Shaco', 'Garen', { dist: 3 }); X.cast('Q', { mode: 'go' }); X.run(1, { act: false }); ok(Kit3.untargetable(X.a, tt(X)), '투명 아님'); hit(X); ok(!Kit3.untargetable(X.a, tt(X)), '평타 뒤에도 투명'); });
add('Shaco', 'W 상자: 둘레에 적이 하나면 강화 피해', T => {
  const X = T.arena('Shaco', 'Garen', { dist: 2 }); X.cast('W'); X.heal(); X.run(2, { act: false }); const d1 = X.dmgTo();
  const Y = T.arena('Shaco', 'Garen', { dist: 2, foes: ['Ornn'] }); Y.V[1].pos = [Y.v.pos[0], Y.v.pos[1] + .5]; Y.cast('W'); Y.heal(); Y.run(2, { act: false }); const d2 = Y.dmgTo() + Y.dmgTo(Y.V[1]);
  ok(d1 > d2 * 1.4, `혼자 ${d1} · 둘 합 ${d2}`); });

// 쉔
add('Shen', 'Q: 검이 챔피언을 지나면 강화 평타 + 공속', T => {
  const X = T.arena('Shen', 'Garen', { dist: 2 }); Kit3.st(X.a).blade = [X.v.pos[0] + 2, X.v.pos[1]]; X.cast('Q'); ok(X.has(X.v, 'ms'), '둔화 없음'); ok(Kit3.st(X.a).next.some(x => x.add === 'Q2') && X.has(X.a, 'as'), '강화 없음');
  const Y = T.arena('Shen', 'Garen', { dist: 2 }); Kit3.st(Y.a).blade = [...Y.a.pos]; Y.cast('Q'); ok(Kit3.st(Y.a).next.some(x => x.add === 'Q') && !Y.has(Y.a, 'as'), '검이 안 지났는데 강화'); });
add('Shen', 'W: 검 둘레 아군은 평타를 맞지 않는다', T => { const X = T.arena('Shen', 'Jinx', { dist: 3, allies: ['Ashe'] }); const s = X.A[1]; Kit3.st(X.a).blade = [...s.pos]; X.cast('W'); Kit3.zoneTick(X.g); Sim3.oneHit(X.g, X.v, s, X.f, {}, CStats.now(X.v)); ok(X.dmgTo(s) === 0, '막지 못함 ' + X.dmgTo(s)); });
add('Shen', 'E 돌진 도발 · 패시브 보호막', T => { const X = T.arena('Shen', 'Garen', { dist: 3 }); X.cast('E'); ok(X.has(X.v, 'taunt'), '도발 없음'); ok(X.a.sh && X.a.sh.v > 0, '기 보호막 없음'); });
add('Shen', 'R: 싸움 안에서 위험한 아군을 지킨다 · 합류 궁과 재사용 대기 공유', T => { const X = T.arena('Shen', 'Garen', { dist: 3, lvl: 11 }); ok(X.ready('R'), 'R 못 씀'); const Y = T.arena('Shen', 'Garen', { dist: 3, lvl: 11 }); Sim.useUlt(Y.g, Y.a); ok(!Y.ready('R'), '합류 뒤에도 R 준비됨'); });

// 쉬바나
add('Shyvana', 'R: 분노 100이면 용 변신 · 분노가 초당 5 닳으면 사람으로', T => { const X = T.arena('Shyvana', 'Garen', { dist: 3, lvl: 11 }); ok(X.ready('R'), 'R 준비 안 됨'); X.cast('R'); ok(Kit3.st(X.a).form === 'D' && X.dmgTo() > 0, '변신 · 피해 없음'); ok(!X.ready('R'), '용인데 R'); X.run(15, { act: false }); ok(Kit3.st(X.a).form === 'D', '15초 만에 사람으로'); X.run(6, { act: false }); ok(Kit3.st(X.a).form === '', '사람으로 안 돌아옴'); });
add('Shyvana', 'W 불길 3초 · 평타마다 1초 연장(최대 4번)', T => { const X = T.arena('Shyvana', 'Garen', { dist: 1 }); X.cast('W'); const k = Kit3.st(X.a), left = () => k.wz.until - tt(X); ok(Math.abs(left() - 3) < .01, '지속 ' + left()); hit(X, 6); ok(Math.abs(left() - 7) < .01, '연장 ' + left()); X.run(6.5, { act: false }); ok(X.has(X.a, 'shyW'), '연장된 불길이 일찍 꺼짐'); X.run(1, { act: false }); ok(!X.has(X.a, 'shyW'), '안 꺼짐'); });
add('Shyvana', 'E 표식 대상에게 평타 최대 체력 비례', T => { const X = T.arena('Shyvana', 'Garen', { dist: 1 }); hit(X); const d1 = X.dmgTo(); X.cast('E'); X.heal(); hit(X); ok(X.dmgTo() > d1 + CStats.now(X.v).maxHP * .015, `${d1} → ${X.dmgTo()}`); });
add('Shyvana', 'E 용이면 강화 + 불바다', T => { const X = T.arena('Shyvana', 'Garen', { dist: 3 }); X.cast('E'); const d1 = X.dmgTo(); const Y = T.arena('Shyvana', 'Garen', { dist: 3 }); Kit3.st(Y.a).form = 'D'; Y.cast('E'); ok(Y.dmgTo() > d1 * 1.3, `${d1} → ${Y.dmgTo()}`); const d2 = Y.dmgTo(); Y.run(2, { act: false }); ok(Y.dmgTo() > d2, '불바다 없음'); });

// 신지드
add('Singed', 'Q 토글: 켜면 독 · 마나 소모', T => { const X = T.arena('Singed', 'Garen', { dist: 1.5 }); const m0 = X.a.mpCur; X.cast('Q'); ok(Kit3.st(X.a).tog.Q, '안 켜짐'); X.run(2, { act: false }); ok(X.dmgTo() > 0 && X.a.mpCur < m0 - 20, `피해 ${X.dmgTo()} 마나 ${Math.round(m0 - X.a.mpCur)}`); });
add('Singed', 'E 머리 위로 던지기 · 접착제에 떨어지면 속박', T => {
  const X = T.arena('Singed', 'Garen', { dist: 1 }); const behind = [X.a.pos[0] - 2, X.a.pos[1]]; X.cast('W', { to: behind }); X.cast('E');
  ok(X.v.pos[0] < X.a.pos[0], '뒤로 안 넘어감'); ok(X.has(X.v, 'root'), '접착제 위인데 속박 없음');
  const Y = T.arena('Singed', 'Garen', { dist: 1 }); Y.cast('E'); ok(!Y.has(Y.v, 'root'), '접착제 없이 속박'); });
add('Singed', '패시브: 지나친 챔피언마다 이동 속도 25% 중첩', T => { const X = T.arena('Singed', 'Garen', { dist: 1, foes: ['Ornn'] }); X.V[1].pos = [X.a.pos[0], X.a.pos[1] + 1]; Kit3.S.Singed.P.tick(X.g, X.a); ok(Kit3.stk(X.a, 'slip') === 2 && Math.abs(Kit3.sum(X.a, 'ms', tt(X)) - .5) < .01, '중첩 ' + Kit3.stk(X.a, 'slip')); Kit3.S.Singed.P.tick(X.g, X.a); ok(Kit3.stk(X.a, 'slip') === 2, '같은 챔피언으로 바로 또 쌓임'); });
add('Singed', 'Q 독 구름은 지나간 자리에 남는다', T => { const X = T.arena('Singed', 'Garen', { dist: 1 }); X.cast('Q'); X.run(.5, { act: false }); X.a.pos = [X.a.pos[0] - 6, X.a.pos[1]]; X.v.dots = []; X.heal(); X.run(1.5, { act: false }); ok(X.dmgTo() > 0, '남은 구름 피해 없음'); X.run(3, { act: false }); X.v.dots = []; X.heal(); X.run(2, { act: false }); ok(X.dmgTo() === 0, '구름이 3.25초 넘게 남음 ' + X.dmgTo()); });
add('Singed', 'R 능력치 · 독에 치유 감소', T => { const X = T.arena('Singed', 'Garen', { dist: 1, lvl: 11 }); X.cast('R'); ok(X.has(X.a, 'apF') && X.has(X.a, 'armF'), '능력치 없음'); X.cast('Q'); X.run(1, { act: false }); ok(X.v.gw && X.v.gw.until > X.g.t, '치유 감소 없음'); });

// 사이온
add('Sion', 'Q 길게: 1.5초 모아 띄우고 기절 · 짧게: 둔화만', T => { const X = T.arena('Sion', 'Garen', { dist: 2 }); X.cast('Q', { mode: 'full' }); ok(!X.has(X.v, 'stun'), '모으기 전에 기절'); X.run(1.5, { act: false }); ok(X.has(X.v, 'stun') && X.dmgTo() > 0, '기절 없음'); const Y = T.arena('Sion', 'Garen', { dist: 2 }); Y.cast('Q', { mode: 'tap' }); ok(!Y.has(Y.v, 'stun') && Y.has(Y.v, 'ms'), '짧게인데 기절'); });
add('Sion', 'W 보호막 → 3초 뒤 터뜨리기', T => { const X = T.arena('Sion', 'Garen', { dist: 2 }); X.cast('W', { stage: 0 }); ok(X.a.sh && X.a.sh.v > 0, '보호막 없음'); ok(!X.ready('W', { stage: 1 }), '바로 터짐'); X.run(3, { act: false }); ok(X.ready('W', { stage: 1 }), '3초 뒤 못 터뜨림'); X.cast('W', { stage: 1 }); ok(X.dmgTo() > 0, '피해 없음'); });
add('Sion', '패시브: 죽은 자리에서 잠깐 더 싸운다', T => { const X = T.arena('Sion', 'Garen', { dist: 1 }); X.a.hp = .01; Sim3.deal(X.g, X.v, X.a, .5, X.f, { tag: 'auto' }); ok(X.a.dead, '안 죽음'); X.run(2, { act: false }); ok(X.dmgTo() > 0, '죽은 뒤 피해 없음'); });
add('Sion', '패시브: 되살아난 몸은 체력이 닳아 끝난다 · 흡혈로 버틴다', T => {
  const zone = X => (X.g.k3z || []).find(z => z.a === X.a && z.Z.ghost && z.until > tt(X));
  const X = T.arena('Sion', 'Garen', { dist: 30 }); X.a.hp = .01; Sim3.deal(X.g, X.v, X.a, .5, X.f, { tag: 'auto' }); ok(zone(X), '되살아남 없음');
  let n = 0; while (zone(X) && n < 240) { X.run(.25, { act: false }); n++; } ok(n > 16 && n < 120, '지속 ' + n / 4 + '초');
  const Y = T.arena('Sion', 'Garen', { dist: 1, lvl: 11 }); Y.a.hp = .01; Sim3.deal(Y.g, Y.v, Y.a, .5, Y.f, { tag: 'auto' }); let m = 0; while (zone(Y) && m < 240) { Y.run(.25, { act: false }); Y.v.hp = 1; m++; } ok(m > n, `흡혈로 더 버텨야 ${n / 4} → ${m / 4}초`); });
add('Sion', 'W 기본 지속: 처치 관여 체력 +15 · CS마다 +4', T => { const X = T.arena('Sion', 'Garen', { dist: 2 }); const h0 = CStats.now(X.a).maxHP; Kit3.S.Sion.P.kill(X.g, X.a, X.v); ok(Math.abs(CStats.now(X.a).maxHP - h0 - 15) < .5, '처치 ' + (CStats.now(X.a).maxHP - h0)); Kit3.S.Sion.P.tick(X.g, X.a); X.a.cs = (X.a.cs || 0) + 10; Kit3.S.Sion.P.tick(X.g, X.a); ok(Math.abs(CStats.now(X.a).maxHP - h0 - 55) < .5, 'CS ' + (CStats.now(X.a).maxHP - h0)); });
add('Sion', 'R 오래(멀리서) 달려올수록 강하다 · 기절도 길다', T => { const X = T.arena('Sion', 'Garen', { dist: 2.5, lvl: 11 }); const p0 = [...X.a.pos]; X.cast('R'); const d1 = X.dmgTo(), c1 = X.v.cc - tt(X); X.heal(); X.reset(); X.run(2, { act: false }); X.a.pos = [...p0]; X.v.pos = [p0[0] + 11, p0[1]]; X.cast('R'); const c2 = X.v.cc - tt(X); ok(X.dmgTo() > d1 * 1.4 && c2 > c1 + .6, `가까이 ${d1}/${c1.toFixed(2)}초 멀리 ${X.dmgTo()}/${c2.toFixed(2)}초`); });

// 시비르
add('Sivir', 'Q 부메랑: 돌아오며 한 번 더', T => { const X = T.arena('Sivir', 'Garen', { dist: 4 }); X.cast('Q'); const d1 = X.dmgTo(); X.run(1, { act: false }); ok(X.dmgTo() > d1 * 1.7, `${d1} → ${X.dmgTo()}`); });
add('Sivir', 'W 평타가 주변 적에게 튕긴다', T => { const X = T.arena('Sivir', 'Garen', { dist: 3, foes: ['Ornn'] }); X.cast('W'); hit(X); ok(X.dmgTo(X.V[1]) > 0, '튕김 없음'); });
add('Sivir', 'E 주문 방어막: 상태이상을 막고 회복', T => { const X = T.arena('Sivir', 'Garen', { dist: 3 }); X.a.hp = .5; X.cast('E'); ok(!Kit3.add(X.g, X.a, 'stun', 1, 1, X.v), '기절 안 막음'); X.run(1.5, { act: false }); ok(X.a.hp > .5, '회복 없음'); });
add('Sivir', 'E 주문 방어막: 스킬 피해도 막고 그다음 스킬은 들어온다', T => { const X = T.arena('Sivir', 'Garen', { dist: 3 }); X.a.hp = .5; X.cast('E'); Sim3.deal(X.g, X.v, X.a, .1, X.f, { tag: 'skill:Q' }); ok(Math.abs(X.a.hp - .5) < 1e-9, '스킬 피해 안 막음'); X.run(.5, { act: false }); ok(X.a.hp > .5, '막고 회복 없음'); const h = X.a.hp; Sim3.deal(X.g, X.v, X.a, .1, X.f, { tag: 'skill:Q' }); ok(X.a.hp < h - .05, '두 번째도 막음'); });
add('Sivir', 'R 아군 이동 속도 · 평타마다 기본 스킬 쿨 감소', T => { const X = T.arena('Sivir', 'Garen', { dist: 3, lvl: 11, allies: ['Jinx'] }); X.cast('R'); ok(X.has(X.A[1], 'ms'), '아군 이속 없음'); X.a.cd2.Q = tt(X) + 5; hit(X); ok(Math.abs(X.a.cd2.Q - tt(X) - 4.5) < .01, 'Q 쿨 ' + (X.a.cd2.Q - tt(X))); });

// 스카너
add('Skarner', 'Q 바위: 3번째 평타에 둔화 · 다 쓰면 던지기 불가', T => { const X = T.arena('Skarner', 'Garen', { dist: 1 }); X.cast('Q', { stage: 0 }); hit(X, 2); ok(!by(X, X.v, 'skarQ'), '2타에 둔화'); hit(X); ok(by(X, X.v, 'skarQ'), '3타 둔화 없음'); X.run(.5, { act: false }); ok(!X.ready('Q', { stage: 1 }), '바위 없이 던지기'); });
add('Skarner', 'Q 던지기: 바위가 있으면 멀리 있는 적에게', T => { const X = T.arena('Skarner', 'Garen', { dist: 4 }); X.cast('Q', { stage: 0 }); X.run(.5, { act: false }); ok(X.ready('Q', { stage: 1 }), '던지기 안 됨'); X.cast('Q', { stage: 1 }); ok(X.dmgTo() > 0 && by(X, X.v, 'skarQ') === false && X.has(X.v, 'ms'), '던지기 효과 없음'); ok(!X.ready('Q', { stage: 1 }), '두 번 던짐'); });
add('Skarner', 'E 붙잡아 벽에 박으면 기절 · 쿨 감소', T => {
  const X = T.arena('Skarner', 'Garen', { dist: 3, allies: ['Jinx'] }); X.A[1].pos = [X.v.pos[0] + 5, X.v.pos[1]]; const v0 = [...X.v.pos], w = Rift.wall; Rift.wall = p => p[0] > v0[0] + 1;
  try { X.cast('E'); } finally { Rift.wall = w; } const s = X.sk('E'); ok(X.has(X.v, 'stun') && X.has(X.v, 'suppress'), '기절 · 제압 없음'); ok(X.a.cd2.E - tt(X) < Kit3.cdOf(X.a, s) * .7, '쿨 감소 없음'); });
add('Skarner', 'R 최대 3명까지 제압', T => { const X = T.arena('Skarner', 'Garen', { dist: 2, lvl: 11, foes: ['Ornn', 'Nautilus', 'Leona'] }); X.V.forEach((q, i) => { q.pos = [X.a.pos[0] + 1.2 + i * .6, X.a.pos[1]]; }); X.cast('R'); ok(X.V.filter(q => X.has(q, 'suppress')).length === 3, '제압 ' + X.V.filter(q => X.has(q, 'suppress')).length); });

// 스몰더
add('Smolder', 'Q 25중첩부터 주변 폭발', T => { const X = T.arena('Smolder', 'Garen', { dist: 3, foes: ['Ornn'] }); ok(Kit3.stk(X.a, 'drag') >= 25, '중첩 ' + Kit3.stk(X.a, 'drag')); ok(Kit3.hitsOf(X.a, X.sk('Q'), X.v.pos, X.v, X.V).length === 2, '폭발 없음'); Kit3.st(X.a).stk.drag = { n: 10 }; ok(Kit3.hitsOf(X.a, X.sk('Q'), X.v.pos, X.v, X.V).length === 1, '25 전에 폭발'); });
add('Smolder', 'Q 225중첩: 6.5% 아래 처형', T => {
  const X = T.arena('Smolder', 'Garen', { dist: 3 }); Kit3.st(X.a).stk.drag = { n: 200 }; X.cast('Q'); const fr = 1 - X.v.hp;
  const Y = T.arena('Smolder', 'Garen', { dist: 3, hp: { foe: fr + .05 } }); Kit3.st(Y.a).stk.drag = { n: 230 }; Y.cast('Q'); ok(Y.v.dead, '처형 안 됨 ' + Y.v.hp.toFixed(3));
  const Z = T.arena('Smolder', 'Garen', { dist: 3, hp: { foe: fr + .05 } }); Kit3.st(Z.a).stk.drag = { n: 200 }; Z.cast('Q'); ok(!Z.v.dead, '225 전에 처형'); });
add('Smolder', 'R 중앙 1.5배 · 둔화 · 자기 회복', T => { const X = T.arena('Smolder', 'Garen', { dist: 4, lvl: 11 }); X.a.hp = .5; X.cast('R'); const d1 = X.dmgTo(); ok(X.has(X.v, 'ms') && X.a.hp > .5, '둔화 · 회복 없음'); const avg = off => { let s = 0; for (let i = 0; i < 8; i++) { X.heal(); X.reset(); X.cast('R', { to: [X.v.pos[0], X.v.pos[1] + off] }); X.run(1, { act: false }); s += X.dmgTo(); } return s / 8; }; const c = avg(0), e = avg(2.5); ok(c > e * 1.25, `중앙 ${c} 가장자리 ${e}`); });
add('Smolder', '싸움 밖: 웨이브 정리 Q · 라인 견제 적중으로 중첩', T => { const X = T.arena('Smolder', 'Garen', { dist: 4 }); const P = Kit3.S.Smolder.P; Kit3.st(X.a).stk.drag = { n: 10 }; X.a.farmN = { Q: 0 }; P.tick(X.g, X.a); X.a.farmN.Q = 3; P.tick(X.g, X.a); ok(Kit3.stk(X.a, 'drag') === 13, '웨이브 Q ' + Kit3.stk(X.a, 'drag')); X.g.sk.push({ t: X.g.t, i: X.g.pl.indexOf(X.a), key: 'W', kit: true, hit: [X.g.pl.indexOf(X.v)] }); P.tick(X.g, X.a); P.tick(X.g, X.a); ok(Kit3.stk(X.a, 'drag') === 14, '견제 ' + Kit3.stk(X.a, 'drag')); });
add('Smolder', 'Q 125중첩: 갈래 불꽃이 뒤의 적을 맞힌다', T => { const mk = n => { const X = T.arena('Smolder', 'Garen', { dist: 3, foes: ['Ornn'] }); X.V[1].pos = [X.v.pos[0] + 3, X.v.pos[1]]; Kit3.st(X.a).stk.drag = { n }; X.cast('Q'); return X.dmgTo(X.V[1]); }; ok(mk(100) === 0, '125 전에 갈래'); ok(mk(130) > 0, '갈래 불꽃 없음'); });
add('Smolder', 'W 챔피언 맞으면 주변 폭발', T => { const X = T.arena('Smolder', 'Garen', { dist: 4, foes: ['Ornn'] }); X.V[1].pos = [X.v.pos[0] + 1, X.v.pos[1] + 1.5]; X.cast('W'); ok(X.dmgTo(X.V[1]) > 0, '폭발 없음'); });

// 소나 (채움 목록에 소나가 있어 아군 · 상대를 직접 지정)
add('Sona', '파워 코드: 기본 스킬 3번 뒤 평타 강화 (마지막 W면 피해 감소)', T => {
  const X = T.arena('Sona', 'Garen', { dist: 3, allies: ['Jinx'], foes: [] }); hit(X); const d0 = X.dmgTo(); X.heal();
  X.cast('Q'); X.cast('E'); X.cast('W', { ally: X.A[1] }); ok(Kit3.stk(X.a, 'chord') === 3, '코드 ' + Kit3.stk(X.a, 'chord')); X.heal(); hit(X);
  ok(X.dmgTo() > d0 * 1.5 && X.has(X.v, 'amp'), `보통 ${d0} 강화 ${X.dmgTo()}`); });
add('Sona', 'Q 가까운 두 적만', T => { const X = T.arena('Sona', 'Garen', { dist: 2, allies: ['Jinx'], foes: ['Ornn', 'Leona'] }); ok(Kit3.hitsOf(X.a, X.sk('Q'), X.a.pos, X.v, X.V).length === 2, '대상 수'); });
add('Sona', 'W 자신 + 다친 아군 회복', T => { const X = T.arena('Sona', 'Garen', { dist: 3, allies: ['Jinx'], foes: [] }); X.a.hp = .5; X.A[1].hp = .5; X.A[1].pos = [X.a.pos[0], X.a.pos[1] + 1]; X.cast('W', { ally: X.A[1] }); ok(X.a.hp > .5 && X.A[1].hp > .5, '회복 없음'); });
add('Sona', '라인 견제 Q가 챔피언을 맞히면 아첼레란도', T => { const X = T.arena('Sona', 'Garen', { dist: 3, allies: ['Jinx'], foes: [] }); const P = Kit3.S.Sona.P; X.a.pos = Sim.fountain(X.a.side); P.tick(X.g, X.a); const s0 = Kit3.stk(X.a, 'acc'); X.g.sk.push({ t: X.g.t, i: X.g.pl.indexOf(X.a), key: 'Q', kit: true, hit: [X.g.pl.indexOf(X.v)] }); P.tick(X.g, X.a); ok(Kit3.stk(X.a, 'acc') - s0 >= 1, '견제 적중 ' + (Kit3.stk(X.a, 'acc') - s0)); });
add('Sona', 'R 직선 기절', T => { const X = T.arena('Sona', 'Garen', { dist: 4, lvl: 11, allies: ['Jinx'], foes: [] }); X.cast('R'); ok(X.has(X.v, 'stun'), '기절 없음'); });

// 소라카
add('Soraka', 'W 아군 회복 · 체력 10% 소모 (회복 지속 중이면 덜)', T => {
  const X = T.arena('Soraka', 'Garen', { dist: 4, allies: ['Jinx'] }); const j = X.A[1]; j.hp = .4; j.pos = [X.a.pos[0], X.a.pos[1] + 1]; X.cast('W', { ally: j }); ok(j.hp > .4, '회복 없음'); const c1 = 1 - X.a.hp; ok(c1 > .08, '체력 소모 ' + c1);
  X.heal(); X.reset(); Kit3.add(X.g, X.a, 'rejuv', 1, 2.5, X.a); X.cast('W', { ally: j }); ok(1 - X.a.hp < c1 * .5, '회복 지속 중 소모 ' + (1 - X.a.hp)); });
add('Soraka', 'E 침묵 → 1.5초 뒤 속박', T => { const X = T.arena('Soraka', 'Garen', { dist: 4 }); X.cast('E'); ok(X.has(X.v, 'silence') && !X.has(X.v, 'root'), '침묵 없음'); X.run(1.5, { act: false }); ok(X.has(X.v, 'root'), '속박 없음'); });
add('Soraka', 'R: 자기 싸움 밖에서도 다른 싸움의 아군을 살린다', T => { const X = T.arena('Soraka', 'Garen', { dist: 3, lvl: 11, allies: ['Jinx'] }); X.f.mem.delete(X.a); X.a.pos = [X.a.pos[0] - 40, X.a.pos[1]]; X.A[1].hp = .2; Kit3.S.Soraka.P.tick(X.g, X.a); ok(X.A[1].hp > .3, '회복 없음 ' + X.A[1].hp.toFixed(2)); ok(X.a.cd2.R > tt(X), 'R 쿨 없음'); });
add('Soraka', 'Q 적중하면 회복 지속', T => { const X = T.arena('Soraka', 'Garen', { dist: 4 }); X.a.hp = .5; X.cast('Q'); X.run(1.5, { act: false }); ok(X.dmgTo() > 0 && X.a.hp > .5, '회복 없음'); });

// 스웨인
add('Swain', 'R 토글: 주변 흡수(피해 + 회복) · 2초 뒤 악마 불꽃', T => { const X = T.arena('Swain', 'Garen', { dist: 2, lvl: 11 }); X.a.hp = .5; X.cast('R'); ok(!X.ready('R2'), '바로 불꽃'); X.run(2, { act: false }); ok(X.dmgTo() > 0 && X.a.hp > .5, '흡수 없음'); ok(X.ready('R2'), '2초 뒤 불꽃 안 됨'); X.cast('R2'); ok(X.has(X.v, 'ms'), '불꽃 둔화 없음'); });
add('Swain', 'E 속박 → 끌어오기', T => { const X = T.arena('Swain', 'Garen', { dist: 4 }); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('E'); ok(X.has(X.v, 'root'), '속박 없음'); X.run(.75, { act: false }); ok(Sim.dist(X.a.pos, X.v.pos) < d0 - 1, '안 끌려옴'); });
add('Swain', '영혼 조각: 처치 · W 적중마다 영구 체력 15', T => { const X = T.arena('Swain', 'Garen', { dist: 6 }); const h0 = CStats.now(X.a).maxHP; Kit3.S.Swain.P.kill(X.g, X.a, X.v); ok(Math.abs(CStats.now(X.a).maxHP - h0 - 15) < .5, '처치 ' + (CStats.now(X.a).maxHP - h0)); X.cast('W'); X.run(1.5, { act: false }); ok(Math.abs(CStats.now(X.a).maxHP - h0 - 30) < .5, 'W ' + (CStats.now(X.a).maxHP - h0)); });
add('Swain', 'W 1.5초 뒤 폭발', T => { const X = T.arena('Swain', 'Garen', { dist: 6 }); X.cast('W'); ok(X.dmgTo() === 0, '바로 피해'); X.run(1.5, { act: false }); ok(X.dmgTo() > 0 && X.has(X.v, 'ms'), '폭발 없음'); });

// 사일러스
add('Sylas', 'R 강탈: 1단 사슬로 대상의 궁을 빼앗고 2단으로 쓴다', T => {
  const X = T.arena('Sylas', 'Malphite', { dist: 3, lvl: 11, foes: ['Garen'] }); X.a.stealR = null; ok(!X.ready('R', { stage: 1 }), '빼앗기 전에 2단');
  X.cast('R', { stage: 0, tg: X.V[1] }); ok(X.a.stealR && X.a.stealR.from === 'Garen', '가렌 궁을 못 빼앗음 ' + (X.a.stealR || {}).from); ok(X.dmgTo(X.V[1]) === 0, '1단에 피해');
  const Y = T.arena('Sylas', 'Malphite', { dist: 3, lvl: 11, foes: ['Garen'] }); Y.cast('R', { stage: 0, tg: Y.v }); ok(Y.a.stealR.from === 'Malphite', '말파이트 궁을 못 빼앗음'); Y.run(.5, { act: false }); ok(Y.ready('R', { stage: 1 }), '2단 준비 안 됨'); Y.cast('R', { stage: 1, tg: Y.v }); ok(Y.V.some(q => Y.dmgTo(q) > 0 || Y.cc(q)), '강탈 궁 효과 없음'); });
add('Sylas', 'W 잃은 체력이 많을수록 더 회복', T => { const X = T.arena('Sylas', 'Garen', { dist: 2, hp: { me: .9 } }); X.cast('W'); const h1 = X.a.hp - .9; const Y = T.arena('Sylas', 'Garen', { dist: 2, hp: { me: .3 } }); Y.cast('W'); ok(Y.a.hp - .3 > h1 * 1.4, `${h1.toFixed(3)} → ${(Y.a.hp - .3).toFixed(3)}`); });
add('Sylas', 'E 2단: 사슬 기절 → 끌려가 띄움', T => { const X = T.arena('Sylas', 'Garen', { dist: 4 }); X.cast('E', { stage: 0, to: [X.a.pos[0] + 1, X.a.pos[1]] }); X.run(.25, { act: false }); X.cast('E', { stage: 1 }); ok(X.has(X.v, 'stun') && Sim.dist(X.a.pos, X.v.pos) < 1.2, '기절 · 끌려감 없음'); X.run(.25, { act: false }); ok(X.has(X.v, 'knockup'), '띄움 없음'); });
add('Sylas', '패시브: 회오리 평타는 마법 피해 · 공속 125% 더', T => { const X = T.arena('Sylas', 'Garen', { dist: 1 }); X.cast('W'); ok(X.has(X.a, 'as'), '공속 없음'); X.heal(); const m0 = X.a.srcK && X.a.srcK.auto || 0; const fr = Sim3.frac; let mag = 0; Sim3.frac = function (a, v, d) { if (a === X.a && d && d.m > 0 && !(d.p > 0)) mag++; return fr.call(this, a, v, d); }; try { hit(X); } finally { Sim3.frac = fr; } ok(mag > 0 && X.dmgTo() > 0, '마법 피해 아님'); ok(!X.has(X.a, 'as'), '중첩을 다 써도 공속'); });
add('Sylas', '패시브: 스킬 뒤 평타가 주변에도', T => { const X = T.arena('Sylas', 'Garen', { dist: 1, foes: ['Ornn'] }); X.cast('W'); hit(X); ok(X.dmgTo(X.V[1]) > 0, '주변 피해 없음'); });

// 신드라
add('Syndra', 'E: 구체에 밀린 적은 기절 · 아니면 밀치기만', T => { const X = T.arena('Syndra', 'Garen', { dist: 3 }); X.cast('E'); ok(!X.has(X.v, 'stun'), '구체 없이 기절'); const Y = T.arena('Syndra', 'Garen', { dist: 3 }); Y.cast('Q'); Y.run(.75, { act: false }); Y.cast('E'); ok(Y.has(Y.v, 'stun'), '구체 있는데 기절 없음'); });
add('Syndra', 'R 땅의 구체가 많을수록 강하다', T => { const X = T.arena('Syndra', 'Garen', { dist: 3, lvl: 11 }); X.cast('R'); const d1 = X.dmgTo(); const Y = T.arena('Syndra', 'Garen', { dist: 3, lvl: 11 }); for (let i = 0; i < 4; i++) { Y.reset(); Y.cast('Q'); Y.run(.75, { act: false }); } Y.heal(); Y.cast('R'); ok(Y.dmgTo() > d1 * 1.8, `${d1} → ${Y.dmgTo()}`); });
add('Syndra', '조각: 같은 챔피언에게 4초 안 스킬 피해 두 번 (8초에 한 번)', T => { const X = T.arena('Syndra', 'Garen', { dist: 3, lvl: 11 }); const n0 = Kit3.stk(X.a, 'spl'); Sim3.deal(X.g, X.a, X.v, .01, X.f, { tag: 'skill:Q' }); Sim3.deal(X.g, X.a, X.v, .01, X.f, { tag: 'skill:W' }); ok(Kit3.stk(X.a, 'spl') === n0, '같은 순간 두 번에 조각'); X.run(1, { act: false }); Sim3.deal(X.g, X.a, X.v, .01, X.f, { tag: 'lane:E' }); ok(Kit3.stk(X.a, 'spl') === n0 + 3, '조각 ' + (Kit3.stk(X.a, 'spl') - n0)); X.run(1, { act: false }); Sim3.deal(X.g, X.a, X.v, .01, X.f, { tag: 'skill:Q' }); X.run(1, { act: false }); Sim3.deal(X.g, X.a, X.v, .01, X.f, { tag: 'skill:Q' }); ok(Kit3.stk(X.a, 'spl') === n0 + 3, '8초 안에 또'); });
add('Syndra', 'Q 40조각부터 충전 2개', T => { const X = T.arena('Syndra', 'Garen', { dist: 3, lvl: 11 }); Kit3.st(X.a).stk.spl = { n: 40 }; X.cast('Q'); X.run(.5, { act: false }); ok(X.ready('Q'), '두 번째 충전 없음'); X.cast('Q'); X.run(.5, { act: false }); ok(!X.ready('Q'), '세 번째도 됨'); const Y = T.arena('Syndra', 'Garen', { dist: 3, lvl: 3 }); Kit3.st(Y.a).stk.spl = { n: 0 }; Y.cast('Q'); Y.run(.5, { act: false }); ok(!Y.ready('Q'), '40 전에 충전'); });
add('Syndra', 'R 100조각이면 15% 아래 처형', T => {
  const X = T.arena('Syndra', 'Garen', { dist: 3, lvl: 11 }); X.cast('R'); const fr = 1 - X.v.hp;
  const Y = T.arena('Syndra', 'Garen', { dist: 3, lvl: 11, hp: { foe: fr + .1 } }); Y.cast('R'); ok(!Y.v.dead, '조각 없이 처형');
  const Z = T.arena('Syndra', 'Garen', { dist: 3, lvl: 11, hp: { foe: fr + .1 } }); Kit3.st(Z.a).stk.spl = { n: 100 }; Z.cast('R'); ok(Z.v.dead, '처형 안 됨'); });
