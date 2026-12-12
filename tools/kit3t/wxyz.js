// Kit3 테스트: W · X · Y · Z
const { add, ok } = { add: Kit3Test.add.bind(Kit3Test), ok: Kit3Test.ok };
add('Yasuo', 'Q 1 · 2번째는 안 띄우고 3번째만 띄운다', T => {
  const X = T.arena('Yasuo', 'Garen', { dist: 2 }); const up = () => X.has(X.v, 'knockup');
  ok(X.ready('Q', { mode: 'stab' }) && !X.ready('Q', { mode: 'wind' }), '처음부터 회오리'); X.cast('Q', { mode: 'stab' }); ok(!up(), '1번째 띄움'); X.reset();
  X.cast('Q', { mode: 'stab' }); ok(!up(), '2번째 띄움'); X.reset(); ok(X.ready('Q', { mode: 'wind' }), '3번째 회오리 안 됨'); X.cast('Q', { mode: 'wind' }); ok(up(), '3번째 안 띄움'); ok(Kit3.stk(X.a, 'q') === 0, '중첩 안 지워짐'); });
add('Yasuo', 'E 같은 대상에게는 10초에 한 번 · 쓸수록 강해짐', T => { const X = T.arena('Yasuo', 'Garen', { dist: 2, foes: ['Ornn'] }); X.cast('E', { tg: X.v }); const d1 = X.dmgTo(); X.reset(); ok(!Kit3.hitsOf(X.a, X.sk('E'), X.v.pos, X.v, X.V).length, '같은 대상 다시'); const o = X.V[1]; X.cast('E', { tg: o }); ok(Kit3.stk(X.a, 'e') === 2, '중첩 ' + Kit3.stk(X.a, 'e')); });
add('Yasuo', 'R 공중에 뜬 적이 없으면 못 쓴다 · 뜨면 쓴다 · 방관 · Q 초기화', T => {
  const X = T.arena('Yasuo', 'Garen', { dist: 3, lvl: 11 }); ok(!Kit3.hitsOf(X.a, X.sk('R'), X.v.pos, X.v, X.V).length, '안 떴는데 대상');
  Kit3.add(X.g, X.v, 'knockup', 1, 1, null); X.a.cd2.Q = X.g.tt + 3; X.cast('R'); ok(X.dmgTo() > 0 && X.has(X.a, 'armPen') && !(X.a.cd2.Q > X.g.tt), 'R 효과 빠짐'); });
add('Yasuo', '옛 층 챔피언이 띄운 것도 R 대상', T => { const X = T.arena('Yasuo', 'Garen', { dist: 3, lvl: 11, allies: ['Malphite'] }); const m = X.A[1]; m.pos = [X.v.pos[0] - 1, X.v.pos[1]]; const s = Sim3.kit(m).find(x => x.key === 'R'); Sim3.cast(X.g, X.f, m, { s, tg: X.v, to: [...X.v.pos], hits: [X.v] }, X.V, X.A); ok(Kit3.hitsOf(X.a, X.sk('R'), X.v.pos, X.v, X.V).length === 1, '말파 궁 뒤 대상 없음'); });
add('Yasuo', '치명타 확률 2배', T => { const X = T.arena('Yasuo', 'Garen', { dist: 1, items: [] }); const A = CStats.now(X.a); const c0 = A.crit; A.crit = .3; let n = 0; let i = 0; X.g.r = () => (i++ % 100) / 100; for (let k = 0; k < 400; k++) { const ctx = { r: { p: A.ad }, crit: X.g.r() < A.crit, A }; Kit3.S.Yasuo.P.hit(X.g, X.a, X.v, ctx); if (ctx.crit) n++; } A.crit = c0; ok(n > 400 * .5 && n < 400 * .7, '치명타 ' + n + '/400'); });
add('Zed', 'Q: 그림자가 있으면 같은 대상에 더 (두 번째부터 60%)', T => { const X = T.arena('Zed', 'Garen', { dist: 3 }); X.cast('Q'); const d1 = X.dmgTo(); X.heal(); X.reset(); X.cast('W', { stage: 0 }); X.run(.5, { act: false }); X.heal(); X.cast('Q', { force: 1 }); ok(X.dmgTo() > d1 * 1.4, `${d1} → ${X.dmgTo()}`); });
add('Zed', 'W 다시 쓰면 그림자와 자리 바꾸기', T => { const X = T.arena('Zed', 'Garen', { dist: 4 }); const p0 = [...X.a.pos]; X.cast('W', { stage: 0 }); X.run(.75, { act: false }); const sh = Kit3.st(X.a).units.find(u => u.name === 'shadow'); ok(sh, '그림자 없음'); const sp = [...sh.pos]; X.cast('W', { stage: 1, force: 1 }); ok(Sim.dist(X.a.pos, sp) < .5, '안 바뀜'); });
add('Zed', 'R: 대상 뒤 · 0.75초 대상 지정 불가 · 3초 뒤 준 피해 비례 터짐', T => { const X = T.arena('Zed', 'Garen', { dist: 3, lvl: 11 }); X.cast('R', { stage: 0 }); ok(X.has(X.a, 'untarget'), '지정 가능'); const d0 = X.dmgTo(); X.cast('Q', { force: 1 }); const d1 = X.dmgTo(); X.run(3.25, { act: false }); ok(X.dmgTo() > d1 + (d1 - d0) * .2, `터짐 없음 ${d0} ${d1} ${X.dmgTo()}`); ok(Kit3.st(X.a).units.some(u => u.name === 'rshadow'), '원래 자리 그림자 없음'); });
add('Zed', 'E가 챔피언을 맞히면 W 재사용 대기 감소', T => { const X = T.arena('Zed', 'Garen', { dist: 1.5 }); X.a.cd2.W = X.g.tt + 10; X.cast('E'); ok(X.a.cd2.W <= X.g.tt + 8.01, '감소 없음 ' + (X.a.cd2.W - X.g.tt)); });
const hitW = (X, n = 1, p = X.a, v = X.v) => { for (let i = 0; i < n; i++) Kit3.oneHit(X.g, p, v, X.f, {}, CStats.now(p)); };
const tt = X => X.g.tt;
add('Warwick', 'Q 물기: 최대 체력 비례 피해 + 회복 · 길게 누르면 대상 뒤로', T => { const X = T.arena('Warwick', 'Ornn', { dist: 2 }); X.a.hp = .5; X.cast('Q', { mode: 'tap' }); ok(X.dmgTo() > 0 && X.a.hp > .5, '피해 · 회복 없음'); const Y = T.arena('Warwick', 'Ornn', { dist: 2 }); const s0 = Y.v.pos[0] - Y.a.pos[0]; Y.cast('Q', { mode: 'hold' }); ok(Math.sign(Y.v.pos[0] - Y.a.pos[0]) !== Math.sign(s0), '뒤로 안 넘어감'); });
add('Warwick', 'E 피해 감소 → 다시 쓰면 주변 공포 · 안 쓰면 2.5초 뒤 저절로', T => { const X = T.arena('Warwick', 'Garen', { dist: 1.5 }); X.cast('E', { stage: 0 }); ok(X.has(X.a, 'dr'), '피해 감소 없음'); X.run(.75, { act: false }); X.cast('E', { stage: 1, force: 1 }); ok(X.has(X.v, 'fear'), '공포 없음'); const Y = T.arena('Warwick', 'Garen', { dist: 1.5 }); Y.cast('E', { stage: 0 }); Y.run(2.75, { act: false }); ok(Y.has(Y.v, 'fear'), '자동 포효 없음'); });
add('Warwick', 'R 1.5초 제압 · 채널링 동안 피해 · 회복', T => { const X = T.arena('Warwick', 'Jinx', { dist: 5, lvl: 11 }); X.a.hp = .5; X.cast('R'); ok(X.has(X.v, 'suppress'), '제압 없음'); const d1 = X.dmgTo(); X.run(1.25, { act: false }); ok(X.dmgTo() > d1 * 3 && X.a.hp > .5, `피해 ${d1} → ${X.dmgTo()} · 체력 ${X.a.hp.toFixed(2)}`); });
add('Warwick', 'W: 체력 50% 아래 대상에게 공속', T => { const X = T.arena('Warwick', 'Garen', { dist: 1 }); const A = CStats.now(X.a); X.a.hitTo = X.v; const a1 = Kit3.S.Warwick.P.as(X.a, A, 1); X.v.hp = .4; const a2 = Kit3.S.Warwick.P.as(X.a, A, 1); X.v.hp = .2; const a3 = Kit3.S.Warwick.P.as(X.a, A, 1); ok(a1 === 1 && a2 > 1.5 && a3 > a2, `${a1} ${a2} ${a3}`); });

add('Xayah', 'Q 깃털 둘 → E로 불러들이면 피해 · 3개 이상이면 속박', T => { const X = T.arena('Xayah', 'Garen', { dist: 3 }); X.cast('Q'); ok(Kit3.st(X.a).fea.length === 2, '깃털 ' + Kit3.st(X.a).fea.length); ok(X.ready('E'), 'E 준비 안 됨'); const d1 = X.dmgTo(); X.cast('E'); ok(X.dmgTo() > d1 && !X.has(X.v, 'root'), '깃털 둘인데 속박/피해 없음'); ok(!Kit3.st(X.a).fea.length && !X.ready('E'), '깃털 안 사라짐');
  const Y = T.arena('Xayah', 'Garen', { dist: 3 }); Y.cast('Q'); hitW(Y, 1); Y.reset(); ok(Kit3.st(Y.a).fea.length === 3, '평타 깃털 ' + Kit3.st(Y.a).fea.length); Y.cast('E'); ok(Y.has(Y.v, 'root'), '3개인데 속박 없음'); });
add('Xayah', 'R 대상 지정 불가 · 1초 뒤 피해 · 깃털 다섯', T => { const X = T.arena('Xayah', 'Garen', { dist: 3, lvl: 11 }); X.cast('R'); ok(X.has(X.a, 'untarget') && X.dmgTo() === 0, '바로 맞음'); X.run(1, { act: false }); ok(X.dmgTo() > 0 && Kit3.st(X.a).fea.length === 5, `피해 ${X.dmgTo()} 깃털 ${Kit3.st(X.a).fea.length}`); });
add('Xayah', 'W 공속 · 평타 25% 더', T => { const X = T.arena('Xayah', 'Garen', { dist: 3 }); hitW(X); const d0 = X.dmgTo(); X.heal(); Kit3.st(X.a).stk = {}; X.cast('W'); Kit3.st(X.a).stk = {}; hitW(X); ok(X.has(X.a, 'as') && X.dmgTo() > d0 * 1.15, `${d0} → ${X.dmgTo()}`); });

add('Xerath', 'E 멀리서 맞을수록 기절이 길다', T => { const X = T.arena('Xerath', 'Garen', { dist: 1.5 }); X.cast('E'); const s1 = Kit3.live(X.v, tt(X)).find(x => x.type === 'stun'); const Y = T.arena('Xerath', 'Garen', { dist: 7 }); Y.cast('E'); const s2 = Kit3.live(Y.v, tt(Y)).find(x => x.type === 'stun'); ok(s1 && s2 && s2.until - tt(Y) > (s1.until - tt(X)) * 1.8, '기절 ' + (s1 && s1.until - tt(X)) + ' / ' + (s2 && s2.until - tt(Y))); });
add('Xerath', 'W 중심은 66.7% 더 (0.5초 뒤 떨어짐)', T => { const X = T.arena('Xerath', 'Garen', { dist: 5 }); X.cast('W'); ok(X.dmgTo() === 0, '바로 맞음'); const avg = off => { let s = 0; for (let i = 0; i < 8; i++) { X.heal(); X.reset(); X.cast('W', { to: [X.v.pos[0] + off, X.v.pos[1]] }); X.run(.75, { act: false }); s += X.dmgTo(); } return s / 8; }; const c = avg(0), e = avg(1.5); ok(c > e * 1.35 && e > 0, `중심 ${c} · 가장자리 ${e}`); });
add('Xerath', 'R 채널링 동안 랭크만큼(4 · 5 · 6발)', T => { const X = T.arena('Xerath', 'Ornn', { dist: 8, lvl: 6 }); X.v.hp = 1; const one = () => X.dmgTo(); X.cast('R'); const d1 = one(); X.run(4, { act: false }); ok(Math.abs(X.dmgTo() / d1 - 4) < .6, `1랭크 ${(X.dmgTo() / d1).toFixed(2)}발`); const Y = T.arena('Xerath', 'Ornn', { dist: 8, lvl: 16 }); Y.cast('R'); const e1 = Y.dmgTo(); Y.run(4, { act: false }); ok(Math.abs(Y.dmgTo() / e1 - 6) < .8, `3랭크 ${(Y.dmgTo() / e1).toFixed(2)}발`); });
add('Xerath', 'R은 맵 전체 저격 대상 (사거리 5000)', T => { const X = T.arena('Xerath', 'Garen', { dist: 3, lvl: 11 }); const s = X.sk('R'); ok(s.fx.r >= 3000 && s.dmg, '전역 궁 아님'); });

add('XinZhao', 'Q 세 번째 평타가 띄운다 · 다른 스킬 쿨 감소', T => { const X = T.arena('XinZhao', 'Garen', { dist: 1 }); X.a.cd2.W = tt(X) + 6; X.cast('Q'); hitW(X, 2); ok(!X.has(X.v, 'knockup'), '2타에 뜸'); hitW(X); ok(X.has(X.v, 'knockup'), '3타에 안 뜸'); ok(X.a.cd2.W <= tt(X) + 3.01, 'W 쿨 ' + (X.a.cd2.W - tt(X))); });
add('XinZhao', 'E 도전 대상에게는 더 멀리서 돌진', T => { const X = T.arena('XinZhao', 'Jinx', { dist: 6 }); ok(!Kit3.hitsOf(X.a, X.sk('E'), X.v.pos, X.v, X.V).length, '도전 없이 닿음'); Kit3.addMark(X.g, X.a, X.v, 'chal', 1, 1, 3); ok(Kit3.hitsOf(X.a, X.sk('E'), X.v.pos, X.v, X.V).length === 1, '도전인데 못 닿음'); X.cast('E'); ok(Sim.dist(X.a.pos, X.v.pos) < 2 && X.has(X.a, 'as'), '돌진 · 공속 없음'); });
add('XinZhao', 'R 도전 대상은 안 밀고 나머지만 밀어냄 · 멀리서 오는 피해 무시', T => { const X = T.arena('XinZhao', 'Garen', { dist: 1.5, lvl: 11, foes: ['Ornn'] }); X.V[1].pos = [X.a.pos[0] + .5, X.a.pos[1] + 1]; Kit3.addMark(X.g, X.a, X.v, 'chal', 1, 1, 3); const p0 = [...X.v.pos], o0 = Sim.dist(X.V[1].pos, X.a.pos); X.cast('R'); ok(Sim.dist(p0, X.v.pos) < .3, '도전 대상이 밀림'); ok(Sim.dist(X.V[1].pos, X.a.pos) > o0 + 2, '다른 적이 안 밀림'); const ctx = { fr: .2 }; const far = { ...X.v, pos: [X.a.pos[0] + 8, X.a.pos[1]] }; Kit3.S.XinZhao.P.take(X.g, far, X.a, ctx); ok(ctx.fr === 0, '먼 피해 그대로'); });

add('Yone', 'Q 두 번 맞히면 3번째는 돌진 + 띄움', T => { const X = T.arena('Yone', 'Garen', { dist: 2 }); X.cast('Q', { mode: 'stab' }); X.reset(); X.cast('Q', { mode: 'stab' }); X.reset(); ok(!X.has(X.v, 'knockup') && X.ready('Q', { mode: 'storm' }), '3번째 준비 안 됨'); X.cast('Q', { mode: 'storm' }); ok(X.has(X.v, 'knockup'), '안 띄움'); });
add('Yone', 'E 5초 뒤 몸으로 돌아오며 쌓은 피해를 고정 피해로', T => { const X = T.arena('Yone', 'Garen', { dist: 3 }); const p0 = [...X.a.pos]; X.cast('E', { stage: 0 }); ok(Sim.dist(p0, X.a.pos) > 1.5, '돌진 안 함'); X.cast('Q', { mode: 'stab', force: 1 }); const d1 = X.dmgTo(); ok(X.v.k3.ym && X.v.k3.ym.d > 0, '쌓인 피해 없음'); X.run(5.25, { act: false }); ok(Sim.dist(p0, X.a.pos) < .3, '안 돌아옴'); ok(X.dmgTo() > d1 * 1.15, `${d1} → ${X.dmgTo()}`); });
add('Yone', 'W 혼합 피해 + 챔피언 맞히면 보호막', T => { const X = T.arena('Yone', 'Garen', { dist: 2 }); X.cast('W'); ok(X.dmgTo() > 0 && X.a.sh && X.a.sh.v > 0, '보호막 없음'); });
add('Yone', 'R 직선 끝 대상 뒤로 · 끌어와 띄움', T => { const X = T.arena('Yone', 'Garen', { dist: 4, lvl: 11 }); X.cast('R'); ok(X.has(X.v, 'stun') || X.cc(X.v), '묶음 없음'); ok(X.a.pos[0] > X.v.pos[0] - .2, '대상 뒤로 안 감'); X.run(.5, { act: false }); ok(X.has(X.v, 'knockup'), '띄움 없음'); });

add('Yorick', 'Q 챔피언을 치면 무덤 · 무덤 3개면 각성으로 망령', T => { const X = T.arena('Yorick', 'Garen', { dist: 1 }); Kit3.st(X.a).gr = []; X.cast('Q'); hitW(X); ok((Kit3.st(X.a).gr || []).length === 1, '무덤 ' + (Kit3.st(X.a).gr || []).length); ok(!X.ready('Q2'), '무덤 1개에 각성'); Kit3.st(X.a).gr.push([...X.a.pos], [...X.a.pos]); ok(X.ready('Q2'), '3개인데 각성 안 됨'); X.cast('Q2'); ok(Kit3.st(X.a).units.filter(u => u.name === 'walker').length === 3 && !Kit3.st(X.a).gr.length, '망령 수'); });
add('Yorick', 'E 방어력 감소 · 둔화 · 무덤에서 망령', T => { const X = T.arena('Yorick', 'Garen', { dist: 3 }); Kit3.st(X.a).gr = [[...X.a.pos]]; X.cast('E'); X.run(.5, { act: false }); ok(X.has(X.v, 'arm') && X.has(X.v, 'ms') && X.dmgTo() > 0, 'E 효과 없음'); ok(Kit3.st(X.a).units.some(u => u.name === 'walker'), '망령 없음'); });
add('Yorick', 'R 처녀 + 망령, 망령이 공격한다', T => { const X = T.arena('Yorick', 'Garen', { dist: 2, lvl: 11 }); Kit3.st(X.a).gr = []; X.cast('R'); const U = Kit3.st(X.a).units; ok(U.some(u => u.name === 'maiden') && U.filter(u => u.name === 'walker').length === 3, '소환 수'); X.run(2, { act: false }); ok(X.dmgTo() > 0, '소환수 공격 없음'); });
add('Yorick', 'W 가두기 (0.75초 뒤 속박)', T => { const X = T.arena('Yorick', 'Garen', { dist: 3 }); X.cast('W'); ok(!X.has(X.v, 'root'), '바로 묶음'); X.run(1, { act: false }); ok(X.has(X.v, 'root'), '안 묶음'); });

add('Yunara', 'Q 해방 중첩 8 → 해방(공속 · 주변 적에게 퍼짐)', T => { const X = T.arena('Yunara', 'Garen', { dist: 3, foes: ['Ornn'] }); X.V[1].pos = [X.v.pos[0], X.v.pos[1] + 1]; ok(!X.ready('Q'), '중첩 없이 해방'); hitW(X, 4); ok(X.ready('Q'), '4타(8중첩)에 준비 안 됨'); X.cast('Q'); ok(X.has(X.a, 'as') && X.has(X.a, 'yunQ'), '해방 안 됨'); hitW(X); ok(X.dmgTo(X.V[1]) > 0, '퍼지지 않음'); });
add('Yunara', 'R 초월: W2 · E2로 바뀌고 15초 뒤 돌아옴', T => { const X = T.arena('Yunara', 'Garen', { dist: 4, lvl: 11 }); ok(X.ready('W') && !X.ready('W2'), '처음부터 W2'); X.cast('R'); ok(X.ready('W2') && X.ready('E2') && !X.ready('W') && X.has(X.a, 'yunQ'), '초월 스킬 아님'); X.cast('W2'); ok(X.dmgTo() > 0 && X.has(X.v, 'ms'), 'W2 효과 없음'); X.run(15.25, { act: false }); ok(Kit3.st(X.a).form === '' && X.ready('E'), '안 돌아옴'); });
add('Yunara', 'E 근접 적이 붙으면 쓴다 (가속)', T => { const X = T.arena('Yunara', 'Garen', { dist: 1 }); const s = X.sk('E'), w = s.k3.when(X.g, X.f, X.a, X.V, X.A); ok(w && w.v > 0, '안 씀'); X.cast('E'); ok(X.has(X.a, 'ms'), '가속 없음'); });

add('Yuumi', 'W 아군에게 붙으면 대상 지정 불가 · 함께 움직임', T => { const X = T.arena('Yuumi', 'Garen', { dist: 3, allies: ['Jinx'] }); const J = X.A[1]; X.cast('W', { ally: J }); ok(X.has(X.a, 'untarget') && Sim.dist(X.a.pos, J.pos) < .1, '안 붙음'); J.pos = [J.pos[0] - 3, J.pos[1]]; X.run(.5, { act: false }); ok(Sim.dist(X.a.pos, J.pos) < .1 && X.has(X.a, 'untarget'), '안 따라감'); J.dead = true; X.run(.5, { act: false }); ok(!Kit3.st(X.a).tog.W, '아군 죽어도 붙어 있음'); });
add('Yuumi', 'E 붙어 있으면 아군에게 보호막 + 공속', T => { const X = T.arena('Yuumi', 'Garen', { dist: 3, allies: ['Jinx'] }); const J = X.A[1]; X.cast('W', { ally: J }); X.cast('E'); ok(J.sh && J.sh.v > 0 && X.has(J, 'as'), '아군 효과 없음'); });
add('Yuumi', 'Q 붙어 있으면 강화 (피해 · 둔화 더) · 혼자면 보통 투사체', T => { const X = T.arena('Yuumi', 'Garen', { dist: 3, allies: ['Jinx'] }); ok(X.ready('Q', { mode: 'solo' }) && !X.ready('Q', { mode: 'att' }), '혼자인데 강화 Q'); ok(X.sk('Q', { mode: 'solo' }).k3.hit !== 'sure', '혼자 Q가 반드시 맞음'); X.cast('Q', { mode: 'solo' }); const d1 = X.dmgTo(); X.heal(); X.reset(); X.cast('W', { ally: X.A[1] }); ok(!X.ready('Q', { mode: 'solo' }), '붙었는데 보통 Q'); X.cast('Q', { mode: 'att' }); ok(X.dmgTo() > d1 * 1.2, `${d1} → ${X.dmgTo()}`); });
add('Yuumi', 'R 파도 여러 번 · 둔화 중첩 · 아군 회복', T => { const X = T.arena('Yuumi', 'Garen', { dist: 4, lvl: 11, allies: ['Jinx'] }); const J = X.A[1]; J.pos = [X.a.pos[0] + 1, X.a.pos[1]]; J.hp = .5; X.cast('R'); const d1 = X.dmgTo(); X.run(2.8, { act: false }); ok(X.dmgTo() > d1 * 1.5, `${d1} → ${X.dmgTo()}`); const s = Kit3.live(X.v, tt(X)).find(x => x.id === 'yuR'); ok(s && s.v <= -.3, '둔화 중첩 ' + (s && s.v)); ok(J.hp > .5, '아군 회복 없음'); });

add('Zaahen', 'Q 다음 평타 두 번 + 회복 → 다시 쓰면 다음 평타 띄움', T => { const X = T.arena('Zaahen', 'Garen', { dist: 1 }); hitW(X); const d0 = X.dmgTo(); X.heal(); X.a.hp = .5; X.cast('Q', { stage: 0 }); hitW(X); ok(X.dmgTo() > d0 * 2.2 && X.a.hp > .5, `${d0} → ${X.dmgTo()}`); X.run(.5, { act: false }); X.cast('Q', { stage: 1, force: 1 }); hitW(X); ok(X.has(X.v, 'knockup'), '안 띄움'); });
add('Zaahen', '패시브: 챔피언을 칠수록 공격력 · 가득 차면 부활', T => { const X = T.arena('Zaahen', 'Garen', { dist: 1 }); const ad0 = Kit3.stat(X.a).ad; hitW(X, 10); ok(Kit3.stat(X.a).ad > ad0 + 15, `${ad0} → ${Kit3.stat(X.a).ad}`); ok(X.has(X.a, 'revive'), '부활 없음'); });
add('Zaahen', 'W 끌어당김', T => { const X = T.arena('Zaahen', 'Garen', { dist: 4 }); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('W'); ok(Sim.dist(X.a.pos, X.v.pos) < d0 - 1.5 && X.dmgTo() > 0, `${d0} → ${Sim.dist(X.a.pos, X.v.pos)}`); });
add('Zaahen', 'R 내려찍기 + 피해 비례 회복', T => { const X = T.arena('Zaahen', 'Garen', { dist: 3, lvl: 11 }); X.a.hp = .5; X.cast('R'); X.run(1, { act: false }); ok(X.dmgTo() > 0 && X.a.hp > .5, '피해 · 회복 없음'); });

add('Zac', 'Q 붙잡고 다음 평타가 두 번째 타격', T => { const X = T.arena('Zac', 'Garen', { dist: 3 }); X.cast('Q'); const d1 = X.dmgTo(); X.heal(); hitW(X); const d2 = X.dmgTo(); const Y = T.arena('Zac', 'Garen', { dist: 3 }); hitW(Y); ok(d2 > Y.dmgTo() + d1 * .7, `두 번째 ${d2} · 그냥 ${Y.dmgTo()}`); });
add('Zac', 'E 충전 뒤 도약 · 착지 띄움', T => { const X = T.arena('Zac', 'Garen', { dist: 6 }); X.cast('E'); ok(!X.has(X.v, 'knockup'), '바로 띄움'); X.run(1.75, { act: false }); ok(X.has(X.v, 'knockup') && Sim.dist(X.a.pos, X.v.pos) < 2.5, '도약 · 띄움 없음'); });
add('Zac', 'R 첫 튕김은 밀어내고, 다음 튕김은 50%', T => { const X = T.arena('Zac', 'Garen', { dist: 1, lvl: 11 }); X.cast('R'); ok(X.has(X.v, 'knockback'), '안 밀림'); const d1 = X.dmgTo(); X.v.pos = [...X.a.pos]; X.run(1, { act: false }); const d2 = X.dmgTo() - d1; ok(d2 > d1 * .35 && d2 < d1 * .65, `첫 ${d1} 다음 ${d2}`); });
add('Zac', '패시브: 죽을 피해에 세포 분열 부활', T => { const X = T.arena('Zac', 'Garen', { dist: 3 }); Kit3.S.Zac.P.tick(X.g, X.a); X.g.r = () => .99; Sim3.deal(X.g, X.v, X.a, 2, X.f, { tag: 'auto' }); ok(!X.a.dead, '부활 안 함'); });

add('Zeri', 'Q 재사용 대기 = 1 / 공속 · 번개탄(E)이면 관통', T => { const X = T.arena('Zeri', 'Garen', { dist: 4, foes: ['Ornn'] }); X.V[1].pos = [X.v.pos[0] + 1, X.v.pos[1]]; const s = X.sk('Q'); ok(Kit3.cdOf(X.a, s) < 1.6, 'Q 쿨 ' + Kit3.cdOf(X.a, s)); X.cast('Q'); ok(X.dmgTo() > 0 && X.dmgTo(X.V[1]) === 0, '첫 대상에서 안 멈춤'); X.reset(); X.heal(); X.cast('E', { force: 1 }); X.cast('Q', { force: 1 }); ok(X.dmgTo(X.V[1]) > 0, '관통 안 함'); });
add('Zeri', '평타: 충전 가득이면 강한 마법 한 방 · 아니면 Q 연사(물리) · 낮은 체력은 전기로 처형', T => { const X = T.arena('Zeri', 'Garen', { dist: 4 }); const P = Kit3.S.Zeri.P, A = CStats.now(X.a), c = () => ({ r: { p: A.ad, m: 0, t: 0 }, A, crit: false });
  const c1 = c(); P.hit(X.g, X.a, X.v, c1); ok(c1.r.m > 0 && !c1.r.p, '충전 한 방 아님'); const c2 = c(); Kit3.st(X.a).last.Q = -99; P.hit(X.g, X.a, X.v, c2); ok(c2.r.p > 0 && !c2.miss, 'Q 연사 아님'); Kit3.st(X.a).last.Q = X.g.tt; const c3 = c(); P.hit(X.g, X.a, X.v, c3); ok(c3.miss, '방금 Q 쐈는데 평타');
  X.v.hp = 50 / CStats.now(X.v).maxHP; Kit3.st(X.a).last.Q = -99; hitW(X); ok(X.v.dead, '처형 안 됨'); });
add('Zeri', 'R 맞히면 과충전(공속 상한 넘김) · Q 연쇄', T => { const X = T.arena('Zeri', 'Garen', { dist: 3, lvl: 11, foes: ['Ornn'] }); X.V[1].pos = [X.v.pos[0] + 2, X.v.pos[1] + 2]; X.cast('R'); ok(X.has(X.a, 'zeriR') && X.has(X.a, 'asUncap'), '과충전 없음'); const o = X.dmgTo(X.V[1]); X.cast('Q', { force: 1 }); ok(X.dmgTo(X.V[1]) > o, '연쇄 없음'); });

add('Ziggs', 'W 적을 폭발 중심에서 밀어냄 · 자기 발밑이면 도주', T => { const X = T.arena('Ziggs', 'Garen', { dist: 4 }); const d0 = Sim.dist(X.a.pos, X.v.pos); X.cast('W', { mode: 'hit', to: [X.v.pos[0] - 1, X.v.pos[1]] }); ok(Sim.dist(X.a.pos, X.v.pos) > d0 + 1.5 && X.has(X.v, 'knockback'), '안 밀림');
  const Y = T.arena('Ziggs', 'Garen', { dist: 1, hp: { me: .2 } }); const p0 = [...Y.a.pos]; Y.cast('W', { mode: 'flee' }); ok(Sim.dist(p0, Y.a.pos) > 3, '안 도망감'); });
add('Ziggs', 'R 중심 밖은 65% · 맵 전체 사거리', T => { const X = T.arena('Ziggs', 'Garen', { dist: 6, lvl: 11 }); ok(X.sk('R').fx.r >= 3000, '전역 아님'); const avg = off => { let s = 0; for (let i = 0; i < 8; i++) { X.heal(); X.reset(); X.cast('R', { to: [X.v.pos[0] + off, X.v.pos[1]] }); X.run(1.25, { act: false }); s += X.dmgTo(); } return s / 8; }; const c = avg(0), e = avg(2.5); ok(e / c > .5 && e / c < .85, `중심 ${c} 가장자리 ${e}`); });
add('Ziggs', '패시브 다음 평타 추가 피해 · 스킬 쓰면 빨리 돌아옴', T => { const X = T.arena('Ziggs', 'Garen', { dist: 3 }); hitW(X); const d1 = X.dmgTo(); X.heal(); hitW(X); ok(d1 > X.dmgTo() * 1.3, '추가 피해 없음'); const k = Kit3.st(X.a), p = k.pAt; X.cast('Q'); ok(k.pAt < p - 3, '감소 없음'); });
add('Ziggs', 'E 지뢰밭: 닿은 지뢰만 터진다 · 같은 대상 두 번째부터 40%', T => {
  const Y = T.arena('Ziggs', 'Garen', { dist: 4 }); Kit3.hurt(Y.g, Y.a, Y.v, Kit3.scale(Kit3.amt(Y.a, 'E', Y.v), .2), Y.f, 'skill:E'); const m1 = Y.dmgTo();
  const X = T.arena('Ziggs', 'Garen', { dist: 4, foes: ['Ornn'] }); const o = X.V[1]; o.pos = [X.v.pos[0], X.v.pos[1] + 3.5]; X.cast('E'); ok(X.dmgTo() === 0, '바로 터짐'); X.run(.5, { act: false });
  const r = X.dmgTo() / m1; ok(r > 1.9 && r < 2.5 && X.has(X.v, 'ms'), `가운데 선 대상 ${X.dmgTo()} / 지뢰 하나 ${m1} = ${r.toFixed(2)}`); ok(X.dmgTo(o) === 0, '지뢰 밖 대상이 맞음');
  o.pos = [X.v.pos[0] + 2 * Math.cos(.5), X.v.pos[1] + 2 * Math.sin(.5)]; X.run(.5, { act: false }); ok(X.dmgTo(o) > 0, '바깥 고리 지뢰에 닿았는데 안 터짐'); });
add('Ziggs', 'Q 튕기는 폭탄: 850 밖 대상은 튕겨서 맞히고, 먼저 떨어진 자리에 적이 있으면 거기서 터진다', T => {
  const X = T.arena('Ziggs', 'Garen', { dist: 7, foes: ['Ornn'] }); const o = X.V[1]; o.pos = [X.a.pos[0] + 725 / 150, X.a.pos[1]];
  X.cast('Q'); ok(X.dmgTo(o) > 0 && X.dmgTo() === 0, `첫 자리 ${X.dmgTo(o)} · 대상 ${X.dmgTo()}`); X.reset(); o.pos = [X.a.pos[0], X.a.pos[1] + 8]; X.cast('Q'); ok(X.dmgTo() > 0, '튕겨서 못 맞힘');
  const Y = T.arena('Ziggs', 'Garen', { dist: 9.6 }); ok(!Kit3.hitsOf(Y.a, Y.sk('Q'), Y.v.pos, Y.v, Y.V).length, '1400 밖이 맞음'); });

add('Zilean', 'Q 폭탄 3초 뒤 폭발 · 두 개면 바로 터지며 기절 (W로 되감기)', T => { const X = T.arena('Zilean', 'Garen', { dist: 4 }); X.cast('Q'); ok(X.dmgTo() === 0, '바로 터짐'); X.run(3.25, { act: false }); ok(X.dmgTo() > 0 && !X.has(X.v, 'stun'), '3초 뒤 안 터짐');
  const Y = T.arena('Zilean', 'Garen', { dist: 4 }); Y.cast('Q'); ok(!Y.ready('Q') && Y.ready('W'), 'W 준비 안 됨'); Y.cast('W'); ok(Y.ready('Q'), '되감기 안 됨'); Y.cast('Q'); ok(Y.has(Y.v, 'stun') && Y.dmgTo() > 0, '두 번째 폭탄 기절 없음'); Y.run(3.25, { act: false }); });
add('Zilean', 'R 죽을 피해를 받으면 부활', T => { const X = T.arena('Zilean', 'Garen', { dist: 3, lvl: 11, allies: ['Jinx'] }); const J = X.A[1]; X.cast('R', { ally: J }); Sim3.deal(X.g, X.v, J, 2, X.f, { tag: 'auto' }); ok(!J.dead && J.hp > .3, '부활 안 함'); });
add('Zilean', 'E 적 둔화 / 아군 가속', T => { const X = T.arena('Zilean', 'Garen', { dist: 3, allies: ['Jinx'] }); X.cast('E', { mode: 'slow' }); ok(X.has(X.v, 'ms'), '둔화 없음'); X.reset(); X.cast('E', { mode: 'haste', ally: X.A[1] }); ok(Kit3.sum(X.A[1], 'ms', tt(X)) > .3, '가속 없음'); });

const zq = X => { X.cast('Q', { stage: 0 }); X.run(.25, { act: false }); X.cast('Q', { stage: 1, force: 1 }); };
add('Zoe', 'Q 돌려 보내면 멀리서 더 아프다', T => { const X = T.arena('Zoe', 'Garen', { dist: 2 }); zq(X); const n = X.dmgTo(); X.heal(); X.reset(); X.run(1.5, { act: false }); X.v.pos = [X.a.pos[0] + 9, X.a.pos[1]]; zq(X); ok(X.dmgTo() > n * 1.18, `가까이 ${n} 멀리 ${X.dmgTo()}`); });
add('Zoe', 'E 1.4초 뒤 잠 · 잠든 대상 다음 피해 더 (E 피해만큼까지)', T => { const X = T.arena('Zoe', 'Garen', { dist: 4 }); zq(X); const n = X.dmgTo(); X.heal(); X.reset(); X.run(1.5, { act: false }); X.cast('E'); ok(!X.has(X.v, 'sleep'), '바로 잠'); X.run(1.5, { act: false }); ok(X.has(X.v, 'sleep'), '안 잠'); const d1 = X.dmgTo(); zq(X); const q2 = X.dmgTo() - d1; ok(!X.has(X.v, 'sleep'), '안 깸'); ok(q2 > n * 1.45, `잠 ${q2} · 보통 ${n}`); });
add('Zoe', 'R 앞으로 넘어갔다 1초 뒤 제자리', T => { const X = T.arena('Zoe', 'Garen', { dist: 7, lvl: 11 }); const p0 = [...X.a.pos]; X.cast('R'); ok(Sim.dist(p0, X.a.pos) > 3, '안 넘어감'); X.run(1.25, { act: false }); ok(Sim.dist(p0, X.a.pos) < .3, '안 돌아옴'); });
add('Zoe', '패시브: 스킬 뒤 다음 평타 추가 피해', T => { const X = T.arena('Zoe', 'Garen', { dist: 3 }); hitW(X); const d0 = X.dmgTo(); X.heal(); X.cast('W'); X.heal(); hitW(X); ok(X.dmgTo() > d0 * 1.5, `${d0} → ${X.dmgTo()}`); });

add('Zyra', 'W 씨앗 → E가 지나가면 식물 · 식물이 공격', T => { const X = T.arena('Zyra', 'Garen', { dist: 4 }); Kit3.st(X.a).sd = []; X.cast('W'); ok(Kit3.st(X.a).sd.length === 1, '씨앗 없음'); X.cast('E'); ok(X.has(X.v, 'root'), '속박 없음'); ok(Kit3.st(X.a).units.some(u => u.name === 'lash') && !Kit3.st(X.a).sd.length, '식물 안 자람'); const d1 = X.dmgTo(); X.run(2, { act: false }); ok(X.dmgTo() > d1, '식물 공격 없음'); });
add('Zyra', 'R 2초 뒤 띄움', T => { const X = T.arena('Zyra', 'Garen', { dist: 4, lvl: 11 }); X.cast('R'); ok(X.dmgTo() > 0 && !X.has(X.v, 'knockup'), '바로 띄움'); X.run(2, { act: false }); ok(X.has(X.v, 'knockup'), '안 띄움'); });
add('Zyra', 'Q 씨앗 → 원거리 식물', T => { const X = T.arena('Zyra', 'Garen', { dist: 4 }); Kit3.st(X.a).sd = [{ pos: [...X.v.pos], until: tt(X) + 30 }]; X.cast('Q'); X.run(.75, { act: false }); ok(X.dmgTo() > 0 && Kit3.st(X.a).units.some(u => u.name === 'spit'), '식물 없음'); });

// ---------- 근사 걷어 내기 (실제 메커니즘) ----------
add('Yasuo', 'W 바람 벽: 벽 너머 원거리 평타는 막고 근접 평타 · 벽 옆은 못 막는다 · 4초', T => {
  const X = T.arena('Yasuo', 'Jinx', { dist: 6, foes: ['Garen'] }); const J = X.v, G = X.V[1]; G.pos = [X.a.pos[0] + 1, X.a.pos[1]];
  X.cast('W'); X.a.sh = null; const h0 = X.a.hp; Sim3.deal(X.g, J, X.a, .1, X.f, { tag: 'auto' }); ok(X.a.hp === h0, '원거리 평타가 들어옴');
  Sim3.deal(X.g, G, X.a, .1, X.f, { tag: 'auto' }); ok(X.a.hp < h0, '근접 평타가 막힘');
  const h1 = X.a.hp; J.pos = [X.a.pos[0], X.a.pos[1] + 6]; Sim3.deal(X.g, J, X.a, .1, X.f, { tag: 'auto' }); ok(X.a.hp < h1, '벽 옆에서 쏜 것도 막힘');
  J.pos = [X.a.pos[0] + 6, X.a.pos[1]]; X.run(4.25, { act: false }); X.a.sh = null; const h2 = X.a.hp; Sim3.deal(X.g, J, X.a, .1, X.f, { tag: 'auto' }); ok(X.a.hp < h2, '4초 뒤에도 막음'); });
add('Warwick', 'R 도약 거리 = 이동 속도 × 2.5', T => {
  const X = T.arena('Warwick', 'Jinx', { dist: 7.5, lvl: 11, items: [] }); const s = X.sk('R');
  ok(!Kit3.hitsOf(X.a, s, X.v.pos, X.v, X.V).length, '기본 이동 속도로 1125를 닿음 ' + CStats.now(X.a).ms);
  Kit3.add(X.g, X.a, 'ms', 1, 5, X.a); ok(Kit3.hitsOf(X.a, s, X.v.pos, X.v, X.V).length === 1, '빨라졌는데 못 닿음');
  X.cast('R', { force: 1 }); ok(X.has(X.v, 'suppress') && Sim.dist(X.a.pos, X.v.pos) < 1.5, '도약 · 제압 없음 ' + Sim.dist(X.a.pos, X.v.pos).toFixed(2)); });
add('Xerath', 'Q 충전: 가까우면 0.5초 뒤, 멀면 충전(최대 1.5초) + 0.5초 뒤 · 그 사이 빠지면 안 맞음', T => {
  const X = T.arena('Xerath', 'Garen', { dist: 3 }); X.cast('Q'); ok(X.dmgTo() === 0, '바로 맞음'); X.run(.5, { act: false }); ok(X.dmgTo() > 0, '0.5초 뒤 안 맞음');
  const Y = T.arena('Xerath', 'Garen', { dist: 8 }); Y.cast('Q'); Y.run(.75, { act: false }); ok(Y.dmgTo() === 0, '멀리 있는데 충전 없이 맞음'); Y.run(1, { act: false }); ok(Y.dmgTo() > 0, '충전 뒤 안 맞음');
  const Z = T.arena('Xerath', 'Garen', { dist: 8 }); Z.cast('Q'); Z.v.pos = [Z.v.pos[0], Z.v.pos[1] + 3]; Z.run(2, { act: false }); ok(Z.dmgTo() === 0, '빠졌는데 맞음'); });
add('XinZhao', 'W 휘두르기(앞 부채꼴)와 찌르기(직선, 둔화 · 도전)는 따로', T => {
  const X = T.arena('XinZhao', 'Garen', { dist: 5, foes: ['Ornn'] }); const o = X.V[1]; o.pos = [X.a.pos[0] + 1.3, X.a.pos[1] + 1.5];
  X.cast('W'); ok(X.dmgTo(o) > 0 && !X.has(o, 'ms') && !Kit3.mark(o, 'chal', X.a), '옆 대상: 휘두르기만이 아님');
  ok(X.dmgTo() > 0 && X.has(X.v, 'ms') && Kit3.mark(X.v, 'chal', X.a), '직선 대상: 찌르기 효과 없음');
  const Y = T.arena('XinZhao', 'Garen', { dist: 1.5 }); Y.cast('W'); ok(Y.dmgTo() > X.dmgTo(), `가까이(둘 다) ${Y.dmgTo()} · 멀리(찌르기만) ${X.dmgTo()}`); });
add('Yorick', '무덤: 웨이브 정리 Q로 생김 · 30초 · 근처(1000)만 각성', T => {
  const X = T.arena('Yorick', 'Garen', { dist: 2 }); const k = Kit3.st(X.a), P = Kit3.S.Yorick.P; k.gr = [];
  X.a.farmN = { Q: 1 }; P.tick(X.g, X.a); ok(!k.gr.length, '처음부터 무덤'); X.a.farmN.Q = 2; P.tick(X.g, X.a); ok(k.gr.length === 1, '웨이브 Q에 무덤 없음');
  const far = [X.a.pos[0] + 10, X.a.pos[1]]; far.until = X.g.tt + 30; k.gr.push(far, [...X.a.pos]); ok(!X.ready('Q2'), '먼 무덤까지 셈'); k.gr.push([...X.a.pos]); ok(X.ready('Q2'), '근처 셋인데 각성 안 됨');
  X.cast('Q2'); ok(k.gr.length === 1 && k.gr[0] === far, '먼 무덤까지 깨움');
  X.run(30.25, { act: false }); Kit3.S.Yorick.Q2.need(X.a); ok(!k.gr.length, '30초 지나도 남음'); });
add('Zac', '젤리: 스킬이 맞으면 떨어지고 주우면 회복 · W 재사용 대기 1초', T => {
  const X = T.arena('Zac', 'Garen', { dist: 1, r: .5 }); X.cast('W'); const k = Kit3.st(X.a); ok((k.goo || []).length === 1, '젤리 ' + (k.goo || []).length);
  X.a.hp = .5; const w0 = X.a.cd2.W - X.g.tt; X.run(1, { act: false }); ok(X.a.hp > .52 && !k.goo.length, '안 주움 ' + X.a.hp.toFixed(3)); ok(X.a.cd2.W - X.g.tt < w0 - 1.9, 'W 감소 없음');
  const Y = T.arena('Zac', 'Garen', { dist: 1, r: .5 }); Y.cast('W'); Y.run(7, { act: false, only: [] }); Y.a.pos = [Y.a.pos[0] - 20, Y.a.pos[1]]; ok(!(Kit3.st(Y.a).goo || []).length || Kit3.st(Y.a).goo.every(x => x.until <= Y.g.tt), '6초 지나도 남음'); });
add('Zac', 'E 충전: 가까우면 빨리 · 멀면 늦게 착지', T => {
  const X = T.arena('Zac', 'Garen', { dist: 3 }); X.cast('E'); X.run(.75, { act: false }); ok(X.has(X.v, 'knockup'), '가까운데 0.75초에 안 떨어짐');
  const Y = T.arena('Zac', 'Garen', { dist: 7 }); Y.cast('E'); Y.run(.75, { act: false }); ok(!Y.has(Y.v, 'knockup'), '멀리 있는데 0.75초에 떨어짐'); Y.run(1, { act: false }); ok(Y.has(Y.v, 'knockup'), '충전 뒤 안 떨어짐');
  const Z = T.arena('Zac', 'Garen', { dist: 7 }); Z.cast('E'); Kit3.add(Z.g, Z.a, 'stun', 1, 1, Z.v); Z.run(2, { act: false }); ok(!Z.has(Z.v, 'knockup'), '충전 중 기절했는데 뜀'); });
add('Zac', '세포 분열: 젤리를 다 깨면 죽고, 남으면 8초 뒤 남은 만큼 되살아남', T => {
  const X = T.arena('Zac', 'Garen', { dist: 12 }); Sim3.deal(X.g, X.v, X.a, 2, X.f, { tag: 'auto' }); ok(!X.a.dead && X.has(X.a, 'stasis'), '분열 안 함');
  X.run(8.5, { act: false }); ok(!X.a.dead && !X.has(X.a, 'stasis') && X.a.hp > .25, '되살아남 없음 ' + X.a.hp.toFixed(2));
  Sim3.deal(X.g, X.v, X.a, 2, X.f, { tag: 'auto' }); ok(X.a.dead, '300초 안에 또 분열');
  const Y = T.arena('Zac', 'Garen', { dist: 1 }); Kit3.add(Y.g, Y.v, 'adF', 3000, 20, Y.v); Sim3.deal(Y.g, Y.v, Y.a, 2, Y.f, { tag: 'auto' }); ok(!Y.a.dead, '분열 안 함'); Y.run(3, { act: false }); ok(Y.a.dead, '젤리가 다 깨졌는데 살아남'); });
add('Zeri', 'W 펄스가 벽에 닿으면 레이저: 벽 너머 적도 치명타로', T => {
  const X = T.arena('Zeri', 'Garen', { dist: 4 }); X.cast('W'); const d0 = X.dmgTo();
  let spot = null; for (let y = 10; y < 90 && !spot; y += .5) for (let x = 10; x < 90; x += .5) { if (Rift.wall([x - 3, y]) || !Rift.wall([x, y]) || Rift.wall([x + 3, y]) || Rift.wall([x - 1, y])) continue; spot = [x, y]; break; }
  ok(spot, '벽 자리 없음'); const Y = T.arena('Zeri', 'Garen', { dist: 4 }); Y.a.pos = [spot[0] - 3, spot[1]]; Y.v.pos = [spot[0] + 3, spot[1]];
  ok(Kit3.hitsOf(Y.a, Y.sk('W'), Y.v.pos, Y.v, Y.V).length === 1, '벽 너머 대상 안 맞음'); Y.cast('W'); ok(Y.dmgTo() > d0 * 1.4, `레이저 ${Y.dmgTo()} · 보통 ${d0}`); });
add('Zyra', '덩굴 채찍 둔화는 채찍마다 겹친다', T => {
  const X = T.arena('Zyra', 'Garen', { dist: 4 }); Kit3.st(X.a).sd = [{ pos: [X.v.pos[0] - 1, X.v.pos[1]], until: X.g.tt + 30 }, { pos: [X.v.pos[0] - 1, X.v.pos[1] + .5], until: X.g.tt + 30 }];
  X.cast('E'); ok(Kit3.st(X.a).units.filter(u => u.name === 'lash').length === 2, '채찍 둘 아님'); Kit3.clear(X.v, x => x.type === 'ms'); X.run(1.25, { act: false }); ok(Kit3.sum(X.v, 'ms', X.g.tt) <= -.55, '둔화 ' + Kit3.sum(X.v, 'ms', X.g.tt)); });
