// Kit3 메커니즘 테스트 (브라우저): await import('/tools/kit3-test.js'); await Kit3Test.setup(); Kit3Test.runAll()
//  실험장: 실제 경기(Sim.create)를 만들고, 시험할 선수들만 남긴 뒤(나머지는 귀환 중으로 빼 둔다) 가까이 세워 싸움 하나를 연다
//  테스트는 tools/kit3t/*.js가 Kit3Test.add('Poppy', '이름', X => { ... 실패면 throw }) 로 등록한다
window.Kit3Test = {
  T: {},
  add(c, name, fn) { (this.T[c] ||= []).push({ name, fn }); },
  async setup() {
    if (!window.LMBench) await import('/tools/bench.js');
    await LMBench.setup('t1'); Sim.V3 = true;
    const fs = ['a', 'bcde', 'fghij', 'kl', 'mno', 'pqr', 's', 'tuv', 'wxyz'];
    for (const f of fs) { try { await import('/tools/kit3t/' + f + '.js'); } catch (e) { /* 없는 묶음 */ } }
  },
  // 실험장: me(B팀) 챔피언 · foe(R팀) 챔피언(들) · 거리(맵 단위, 1 = 150 유닛) · 레벨
  //  opt: { lvl, dist, foes: [...], allies: [...], hp: {me, foe}, r: 0~1 고정 난수(기본 0 = 다 맞는다), items }
  arena(me, foe = 'Garen', opt = {}) {
    const lck = App.db.teams.filter(t => t.league === 'LCK').map(t => t.id);
    const S = Draft.make({ series: { key: 'k3t' + Math.random(), bo: 1, games: [] }, teams: { B: lck[0], R: lck[1] } }); Draft.auto(S);
    const al = opt.allies || [], fo = [foe, ...(opt.foes || [])], fill = ['Garen', 'Ornn', 'Nautilus', 'Sona', 'Ashe', 'Malphite', 'Lux', 'Braum', 'Jinx', 'Leona'];
    const mine = [me, ...al], used = new Set([...mine, ...fo]), free = fill.filter(c => !used.has(c));
    const roles = G.ROLES;
    S.picks.B.forEach((x, i) => { x.c = mine[i] || free.shift(); }); S.picks.R.forEach((x, i) => { x.c = fo[i] || free.shift(); }); S.bans = { B: [], R: [] };
    const g = Sim.create(S, 1);
    g.t = opt.t ?? 900; Sim.T = g.t;
    const L = opt.lvl ?? 11;
    g.pl.forEach(p => { p.lvl = L; p.inv = opt.items ? opt.items.slice() : []; p._cs = null; p.hp = 1; p.mpCur = 9999; p.cd2 = {}; p.dead = false; p.recall = null; p.k2 = null; p.k3 = null; Sim.refresh(p); p.mpCur = p.mpMax; });
    Sim3.init(g);
    const B = g.pl.filter(p => p.side === 'B'), R = g.pl.filter(p => p.side === 'R');
    const A = mine.map(c => B.find(p => p.c === c)), V = fo.map(c => R.find(p => p.c === c));
    if (A.some(x => !x) || V.some(x => !x)) throw new Error('실험장 챔피언 배치 실패 ' + [...mine, ...fo].join(','));
    g.sk = []; g.fx = g.fx || [];
    const at = opt.at || [50, 50], d = opt.dist ?? 3;
    A.forEach((p, i) => { p.pos = [at[0] - d / 2, at[1] + i * 1.2]; });
    V.forEach((p, i) => { p.pos = [at[0] + d / 2, at[1] + i * 1.2]; });
    [...B.filter(p => !A.includes(p)), ...R.filter(p => !V.includes(p))].forEach(p => { p.recall = { at: 1e9 }; p.pos = Sim.fountain(p.side); });
    if (opt.hp) { if (opt.hp.me != null) A[0].hp = opt.hp.me; if (opt.hp.foe != null) V[0].hp = opt.hp.foe; }
    const f = { id: ++g.fid, at: [...at], r: 20, t0: g.t, bonus: 0, kills: { B: 0, R: 0 }, size: A.length + V.length, mem: new Set([...A, ...V]), dmg: new Map(), quiet: 0, dive: {} };
    g.fights = [f];
    const rv = opt.r ?? 0; if (rv != null) g.r = () => rv;
    Kit3.g = g; g.tt = g.t;
    const X = { g, f, a: A[0], v: V[0], A, V, us: A, foes: V };
    // 스킬 강제로 쓰기: key 'Q' · mode · stage · tg(기본 첫 상대) · to
    X.kit = (p = X.a) => Sim3.kit(p);
    X.sk = (key, o = {}, p = X.a) => Sim3.kit(p).find(s => s.key === key && (o.mode == null || s.mode === o.mode) && (o.stage == null || s.stage === o.stage));
    X.ready = (key, o = {}, p = X.a) => { const s = X.sk(key, o, p); return !!s && Sim3.ready(g, p, s); };
    X.cast = (key, o = {}, p = X.a) => {
      const s = X.sk(key, o, p); if (!s) throw new Error('스킬 없음 ' + key + JSON.stringify(o));
      const side = p.side, foes = g.pl.filter(q => q.side !== side && !q.dead && f.mem.has(q)), us = g.pl.filter(q => q.side === side && !q.dead && f.mem.has(q));
      const tg = o.tg || X.v;
      const ob = s.k3 ? (s.kind === 'ally' || s.kind === 'self' ? { s, tg: o.ally || tg, to: [...(o.to || (o.ally || tg || p).pos)], hits: s.kind === 'self' && (s.k3.fx || []).length ? Kit3.hitsOf(p, s, [...p.pos], tg, foes) : [], ally: o.ally ? [o.ally] : s.kind === 'ally' ? [p] : [] } : { s, tg, to: o.to || [...tg.pos], hits: Kit3.hitsOf(p, s, o.to || [...tg.pos], tg, foes) }) : { s, tg, to: [...tg.pos], hits: [tg] };
      if (!o.force && !Sim3.ready(g, p, s)) throw new Error('준비 안 됨 ' + key);
      return Sim3.cast(g, f, p, ob, foes, us);
    };
    // 시간 흐르기: n초 (0.25초씩 — 싸움은 엔진 fightTick, 판단 · 평타 포함). auto=false면 아무도 행동하지 않고 시간만 (지연 효과 · 지속 피해)
    X.run = (sec = 1, o = {}) => {
      for (let i = 0; i < Math.round(sec * 4); i++) {
        g.tt = (g.tt ?? g.t) + .25;
        if (o.act !== false) { for (const p of [...f.mem]) if (!p.dead && !(o.only && !o.only.includes(p))) Sim3.act(g, f, p, false); }
        else { Kit3.flush(g, g.tt); Kit3.zoneTick(g, 1); [...f.mem].forEach(p => { if (p.k3) Kit3.sub(g, f, p, g.pl.filter(q => q.side !== p.side && !q.dead && f.mem.has(q))); }); }
        if (Math.abs(g.tt - Math.round(g.tt)) < 1e-6) { g.t = Math.round(g.tt); Sim.T = g.t; Sim3.dotTick(g); g.pl.forEach(p => { if (!p.dead) for (const fn of Sim3.H.tick) fn(g, p); }); Kit3.zoneTick(g); }
      }
    };
    X.dmgTo = (q = X.v) => Math.round((1 - q.hp) * CStats.now(q).maxHP);
    X.has = (q, type) => Kit3.is(q, type, g.tt ?? g.t);
    X.cc = q => (q.cc || 0) > (g.tt ?? g.t);
    X.heal = () => g.pl.forEach(p => { p.hp = 1; p.sh = null; });
    X.reset = () => g.pl.forEach(p => { p.cd2 = {}; p.mpCur = p.mpMax; });
    return X;
  },
  ok(c, msg) { if (!c) throw new Error(msg || '실패'); },
  run(c) {
    const out = [];
    for (const t of this.T[c] || []) { try { t.fn(this); out.push({ c, name: t.name, ok: true }); } catch (e) { out.push({ c, name: t.name, ok: false, err: String(e && e.message || e).slice(0, 200) }); } }
    return out;
  },
  runAll(only) { return Object.keys(this.T).filter(c => !only || only.includes(c)).flatMap(c => this.run(c)); },
};
