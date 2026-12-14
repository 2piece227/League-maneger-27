// 중계 (개편): 시간마다 나오던 일반론을 줄이고, 조용할 때만 실제 경기 숫자로 말한다. 작은 싸움은 누가 누구를 잡았는지 말한다.
//   - 흐름 해설(filler): 90초마다 무조건 → 직전 35초 동안 아무 말이 없을 때만. 소재는 노데스 · 딜량 1위 · 와드 차이 · 드래곤 영혼 경쟁 · 라인 CS 차이
//   - 작은 싸움(킬 1~2개): '{팀}이 1킬 챙깁니다' 대신 선수 이름으로
//   - 앞뒤 안 맞는 말 막기: 크게 뒤진 팀에게 '밀어요 · 계속 싸움 걸어요' 금지, 같은 선수 얘기를 해설이 연달아 두 번 하지 않기
Object.assign(Lines.L, {
  kill1: { who: 'cast', jin: ['{k}, {v}! 잡습니다, 잡습니다!', '{v}, 잡혔습니다! {k}!', '{k}! {v} 끊어 냅니다!'], castle: ['{k:이} {v:을} 잡아냅니다!', '{v}, 빠질 수 있나요? 못 빠집니다! {k}!', '{k}, {v:을} 끊어 냅니다!'] },
  kill1At: { who: 'cast', jin: ['{where}! {k}! {v} 잡습니다!', '{where}에서 {v}, 잡혔습니다! {k}!'], castle: ['{where}에서 {k:이} {v:을} 잡아냅니다!', '{where}, {v} 빠질 수 있나요? 못 빠집니다! {k}!', '{where}, {k:이} {v:을} 끊어 냅니다!'] },
  trade11: { who: 'cast', jin: ['{v1} 잡히고, {v2}! 1대1! 1대1!', '{k1:이} {v1:을}, 바로 {k2:이} {v2:을}! 1대1!'], castle: ['{k1:이} {v1:을} 잡지만, {k2:이} 바로 갚아 줍니다!', '{v1} 잡히고 {v2}도 쓰러집니다! 하나씩 주고받습니다!'] },
  kill2: { who: 'cast', jin: ['{t}! {v1}, {v2}! 둘! 둘!', '{v1}에 {v2}까지! {t}, 더블!'], castle: ['칠 수 있나요? 잡아냅니다! {v1}, 그리고 {v2}! {t}!', '{t:이} 둘을 잡아냅니다! {v1}, {v2}!'] },
  noDeath: { who: 'anal', all: ['{p}, 아직 한 번도 안 죽었어요. {k}킬 0데스로 판을 끌고 가고 있다고 보시면 될 것 같고요.', '{p:은} 지금 {k}킬 0데스입니다. 결국 이 선수를 못 잡으면 한타가 쉽지 않아 보여요.'], cloud: ['{p} 노데스! {k}킬 0데스예요! 이 선수 못 잡으면 못 이겨요!', '{p}, {k}킬 0데스! 상대 지금 \'쟤 어떻게 잡아?\' 이거예요!'] },
  dmgLead: { who: 'anal', all: ['지금 딜량 1위는 {p}, {c:으로} 벌써 {d}을 넣었습니다.', '딜량 보시면 {p:이} 제일 많아요. {c:으로} {d}, 한타마다 제 몫을 하고 있는 것 같습니다.'], cloud: ['{p} 딜 보세요! {c:으로} 벌써 {d}! 혼자 다 하고 있어요!', '{c} 딜이 좀 이상합니다! {p}, {d}예요!'] },
  wardGap: { who: 'anal', all: ['와드 수 {a} 대 {b}. {t:이} 시야를 훨씬 많이 잡고 있어요. 다음 오브젝트는 {t} 쪽이 편해 보입니다.', '시야 점수를 보시면 {a} 대 {b}예요. 사실 이런 차이가 오브젝트 앞에서 크게 나오거든요.'], cloud: ['와드 {a} 대 {b}! {t:이} 맵을 다 보고 있어요! 상대는 들어갈 데가 없어요!'] },
  dragRace: { who: 'anal', all: ['드래곤 {a} 대 {b}. {t:은} 영혼까지 {n}마리 남았습니다.', '드래곤 스코어 {a} 대 {b}예요. 결국 다음 드래곤 싸움이 꽤 중요해 보입니다.'], cloud: ['드래곤 {a} 대 {b}! {t}, 영혼까지 {n}마리! 다음 용은 무조건 싸워야 돼요!', '이번 턴은 용 먹어야 돼요! {a} 대 {b}, 또 주면 크게 흔들려요!'] },
  goldPlayer: { who: 'anal', all: ['골드 1위는 {p}. {c:으로} 아이템이 상대보다 한 단계 앞서 있는 것 같고요.'], cloud: ['{p}, 골드 제일 많아요! {c} 템 보세요, 벌써 다 나왔어요!'] },
});

Object.assign(Sim, {
  // 조용할 때 하는 말: 실제 숫자로. 말했으면 true
  statTalk(g, m) {
    const S = (g.stat ||= {}), C = [], p2 = p => p.name;
    ['B', 'R'].forEach(k => {
      g.pl.filter(p => p.side === k && p.k >= 4 && p.d === 0 && m >= 12 && !(S.nd || {})[p.name]).forEach(p => C.push(['noDeath', { p: p2(p), k: p.k }, () => { (S.nd ||= {})[p.name] = 1; }]));
    });
    if (m >= 15 && (!S.dmgT || g.t - S.dmgT > 600)) { const p = g.pl.slice().sort((a, b) => (b.dmg || 0) - (a.dmg || 0))[0]; if (p && p.dmg > 6000) C.push(['dmgLead', { p: p.name, c: this.cn(p), d: p.dmg >= 10000 ? (p.dmg / 10000).toFixed(1) + '만' : Math.round(p.dmg / 1000) + '천' }, () => { S.dmgT = g.t; }]); }
    if (m >= 14 && (!S.wardT || g.t - S.wardT > 480)) { const w = g.wards || [], a = w.filter(x => x.side === 'B').length, b = w.filter(x => x.side === 'R').length; if (Math.abs(a - b) >= 4) C.push(['wardGap', { a, b, t: g.side[a > b ? 'B' : 'R'].t.short }, () => { S.wardT = g.t; }]); }
    { const a = g.side.B.drag.length, b = g.side.R.drag.length, key = a + ':' + b; if (Math.max(a, b) >= 2 && a !== b && Math.max(a, b) < 4 && S.drag !== key && !this.elder(g)) C.push(['dragRace', { a, b, t: g.side[a > b ? 'B' : 'R'].t.short, n: 4 - Math.max(a, b) }, () => { S.drag = key; }]); }
    if (m >= 18 && (!S.goldT || g.t - S.goldT > 720)) { const p = g.pl.slice().sort((a, b) => b.gold - a.gold)[0]; if (p) C.push(['goldPlayer', { p: p.name, c: this.cn(p) }, () => { S.goldT = g.t; }]); }
    if (m < 12) { const lp = g.pl.filter(p => p.side === 'B' && p.role !== 'JGL' && p.role !== 'SUP').sort((a, b) => Math.abs(b.mu.gd) - Math.abs(a.mu.gd))[0], o = lp && g.pl.find(q => q.side === 'R' && q.role === lp.role);
      if (lp && Math.abs(lp.mu.gd) > 40 && !(S.cs || {})[lp.role]) C.push(['csLead', { role: G.ROLE_KO[lp.role], p: lp.mu.gd > 0 ? lp.name : o.name }, () => { (S.cs ||= {})[lp.role] = 1; }]); }
    if (!C.length) return false;
    const [key, v, done] = C[Math.floor(g.r() * C.length)];
    if (this.line(g, key, v)) { done(); return true; }
    return false;
  },
  // 흐름 해설: 3분 사이 격차 급변(역전 · 추격)은 언제든, 나머지는 조용할 때만
  filler(g, m) {
    if (g.t % 60 === 0) {
      (g.leadHist ||= []).push(this.lead(g, 'B'));
      const h = g.leadHist, now = h[h.length - 1], before = h[h.length - 4];
      if (before != null && Math.abs(before) > 3000) {
        const k = before > 0 ? 'B' : 'R', o = this.other(k), ks = g.side[k].t.short, os = g.side[o].t.short, cur = k === 'B' ? now : -now, was = Math.abs(before);
        if (cur < 0) { this.line(g, 'leadFlip', { t: os }); g.leadHist = [now]; return; }
        if (was - cur > 2500) { this.line(g, 'leadCut', { t: ks, was: (was / 1000).toFixed(1), cur: (cur / 1000).toFixed(1) }); g.leadHist = [now]; return; }
      }
    }
    if (g.t % 30 || g.over) return;
    const last = g.comm[g.comm.length - 1], quiet = !last || g.t - last.t >= 35;
    const dg = this.lead(g, 'B'), s = g.side[dg > 0 ? 'B' : 'R'], lastL = g.leadSaid;
    const big = Math.abs(dg) > 3000 && (lastL == null || Math.sign(lastL) !== Math.sign(dg) || Math.abs(dg - lastL) >= 2500);
    if (big && g.t % 90 === 0) { g.leadSaid = dg; return this.line(g, m > 25 ? 'leadBigLate' : 'leadBig', { t: s.t.short, o: g.side[dg > 0 ? 'R' : 'B'].t.short, gk: (Math.abs(dg) / 1000).toFixed(1) }); }
    if (!quiet) return;
    const ultDown = k => g.pl.filter(p => p.side === k && !p.dead && p.lvl >= 6 && (p.ultAt || 0) > g.t).length, uB = ultDown('B'), uR = ultDown('R');
    if (m >= 8 && Math.abs(uB - uR) >= 2 && g.r() < .5) { const dn = uB > uR ? 'B' : 'R'; return this.line(g, 'ultTurn', { d: g.side[dn].t.short, n: Math.max(uB, uR), u: g.side[this.other(dn)].t.short }); }
    if (this.statTalk(g, m)) return;
    if (m < 10) { if ((g.earlyN || 0) < 2 && g.t >= 150) { g.earlyN = (g.earlyN || 0) + 1; this.line(g, 'early'); } return; }   // 라인전 일반론은 한 경기 두 번까지
    if (g.r() < .5) this.flow(g, m);
    else if (m >= 20 && !g.fights.length && !(g.lateSaid)) { g.lateSaid = 1; Math.abs(dg) < 3000 ? this.line(g, 'lateClose') : this.line(g, 'lateBig', { t: s.t.short, o: g.side[dg > 0 ? 'R' : 'B'].t.short }); }
  },
  // 운영 해설: 크게 뒤진 팀에는 '적극적으로 싸운다'를 붙이지 않고, 아무 데나 붙는 일반론(사이드 · 시야)은 뺐다
  flow(g, m) {
    const out = [];
    ['B', 'R'].forEach(k => {
      const s = g.side[k], t = s.t.short, top = g.pl.find(p => p.side === k && p.role === 'TOP'), bot = g.pl.find(p => p.side === k && p.role === 'BOT'), o = g.side[this.other(k)], ld = this.lead(g, k);
      if (s.ins.setup === '131' && !top.dead && !bot.dead) out.push(['split131', { t, a: top.name, b: bot.name }]);
      if (s.ins.setup === 'five' && m >= 18) out.push(['five', { t }]);
      if (top.tac === 'split' && !top.dead && ld > -4000) out.push(['topSplit', { p: top.name }]);
      if (s.comp.late - o.comp.late > .12 && ld < 2000 && ld > -6000) out.push(['lateComp', { t }]);
      if (s.comp.early - o.comp.early > .12 && m >= 18 && ld < 2000) out.push(['earlyStall', { t }]);
      if (s.ins.vision === 'deep' && ld > -3000) out.push(['deepWard', { t }]);
      if (s.ins.aggr === 'aggr' && ld > -2500) out.push(['aggr', { t }]);
      const carry = g.pl.filter(p => p.side === k && this.isCarry(p)).sort((a, b) => b.gold - a.gold)[0];
      if (carry && carry.k >= 4 && carry.d <= 1 && !(g.fedSaid || {})[carry.name]) out.push(['fed', { p: carry.name, k: carry.k, d: carry.d, c: this.cn(carry) }]);
    });
    const fresh = out.filter(([k, v]) => !(g.said || {})[this.lt(g, k, v)]); if (!fresh.length) return;
    const [key, v] = this.pick(g, fresh);
    if (key === 'fed') (g.fedSaid ||= {})[v.p] = 1;
    this.line(g, key, v);
  },
});

(() => {
  // 작은 싸움은 선수 이름으로
  const fe0 = Sim.fightEnd, sf0 = Sim.sayFight;
  Sim.fightEnd = function (g, f) { g._fx = f; try { return fe0.call(this, g, f); } finally { g._fx = null; } };
  Sim.sayFight = function (g, res, where) {
    const f = g._fx || (res && res.at ? { t0: g.t - 15, at: res.at } : null);   // 싸움 객체 없이 결과만 오는 경우: 그 자리 근처 최근 15초 킬
    if (res && f && !res.ace && !(res.big && res.n + res.t >= 3) && res.n + res.t >= 1 && res.n + res.t <= 2) {
      const ks = g.kills.filter(x => x.t >= f.t0 && (!f.mem || f.mem.has(x.v) || Sim.dist(x.at, f.at) < 20));
      if (ks.length === 1) { const x = ks[0]; return this.line(g, where ? 'kill1At' : 'kill1', { k: x.k.name, v: x.v.name, where }); }
      if (ks.length === 2 && ks[0].k.side !== ks[1].k.side) return this.line(g, 'trade11', { k1: ks[0].k.name, v1: ks[0].v.name, k2: ks[1].k.name, v2: ks[1].v.name });
      if (ks.length === 2) return this.line(g, 'kill2', { t: g.side[ks[0].k.side].t.short, v1: ks[0].v.name, v2: ks[1].v.name });
    }
    return sf0.call(this, g, res, where);
  };
  // 크게 뒤진 팀에는 '포탑 무시하고 밀어요'를 붙이지 않는다
  const line0 = Sim.line;
  Sim.line = function (g, key, v) {
    if (key === 'siegeDive' && v && v.t) { const k = g.side.B.t.short === v.t ? 'B' : 'R'; if (this.lead(g, k) < -3000) return null; }
    return line0.call(this, g, key, v);
  };
  // 해설이 같은 선수 얘기를 3초 안에 두 번 하지 않는다 (갱킹 계획 + 갱킹 각 같은 겹침)
  const say0 = Sim.say;
  Sim.say = function (g, who, text) {
    const last = g.comm[g.comm.length - 1];
    const an = w => w === 'anal' || w === 'hype';   // 해설 두 명 (왕자 · 구름)
    if (an(who) && last && an(last.who) && g.t - last.t <= 3 && g.pl.some(p => p.name.length >= 2 && text.includes(p.name) && last.text.includes(p.name))) return;
    return say0.call(this, g, who, text);
  };
})();
