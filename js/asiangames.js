// 아시안게임 (2026 아이치·나고야는 게임 시작 전 · 다음은 2030 도하, 2034 리야드, 이후 4년마다)
//   8월 1일: 국가대표 감독 선임 (지금 팀이 없는 감독 · 코치 중에서)
//   9월 15일: 국가대표 로스터 발표 → 우리 선수가 뽑히면 차출 요청
//      한국 미필 선수: 사실상 필수 (거절하면 선수 · 팬 · 미디어 반발이 크다) / 군필 · 면제 · 다른 나라: 구단이 고를 수 있다
//   11월 20일 ~ 대회 끝: 차출 선수는 국가대표 소집 (팀 훈련 · 스크림에서 빠진다, js/away.js)
//   12월 1일 ~ 12일: 대회. 선수가 모자란 나라는 가상 선수로 채운다. 한국이 금메달이면 로스터 전원 병역 면제
const AG = {
  HOST: { 2030: '도하', 2034: '리야드' },
  NATIONS: [['South Korea', '대한민국', 76], ['China', '중국', 76], ['Taiwan', '대만', 69], ['Vietnam', '베트남', 69], ['Japan', '일본', 62], ['Hong Kong', '홍콩', 60], ['Thailand', '태국', 58], ['Saudi Arabia', '사우디아라비아', 58],
    ['Philippines', '필리핀', 57], ['Mongolia', '몽골', 57], ['Kazakhstan', '카자흐스탄', 56], ['Indonesia', '인도네시아', 55], ['Malaysia', '말레이시아', 55], ['Singapore', '싱가포르', 54], ['India', '인도', 53], ['Macau', '마카오', 52]],
  st() { return (App.state.ag ||= {}); },
  year(d) { const y = +d.slice(0, 4); return y >= 2030 && (y - 2030) % 4 === 0 ? y : null; },
  host(y) { return this.HOST[y] || ''; },
  label(y) { return `${y} ${this.host(y) ? this.host(y) + ' ' : ''}아시안게임`; },
  r(k) { return G.rand((App.state.seed || '') + ':ag:' + k, 'ag'); },
  all() { return [...App.db.teams.flatMap(t => [...t.players, ...(t.cl || [])].map(p => [p, t])), ...((App.db.free || {}).players || []).map(p => [p, App.db.free])].filter(([p]) => p.role !== 'COACH' && !p.gen); },
  // 나라별 대표: 포지션마다 가장 잘하는 선수 + 후보 1명. 모자라면 가상 선수
  pick(nation, base, skip = {}) {
    const pool = this.all().filter(([p]) => p.nation === nation && !skip[p.id]), out = [];
    G.ROLES.forEach(r => { const c = pool.filter(([p]) => p.role === r && !out.some(x => x && x.p === p)).sort((a, b) => (b[0].ovr || 0) - (a[0].ovr || 0))[0]; out.push(c ? { p: c[0], t: c[1], role: r } : null); });
    const sub = pool.filter(([p]) => !out.some(x => x && x.p === p)).sort((a, b) => (b[0].ovr || 0) - (a[0].ovr || 0))[0];
    const fill = (r, i) => ({ fake: true, role: r, name: `${nation.slice(0, 3).toUpperCase()}-${G.ROLE_KO[r]}`, ovr: Math.round(base + (this.r(nation + r + i) - .5) * 8) });
    return { start: out.map((x, i) => x || fill(G.ROLES[i], i)), sub: sub ? { p: sub[0], t: sub[1] } : null };
  },
  power(R) { return R.start.reduce((s, x) => s + (x.fake ? x.ovr : (x.p.ovr || 60)), 0) / 5; },

  daily(today) {
    const Y = this.year(today); if (!Y || !App.state.teamId) return;
    const S = this.st(), E = (S[Y] ||= {}), md = today.slice(5), my = Roster.team();
    // 1. 감독 선임
    if (md === '08-01' && !E.coach) {
      const free = [...((App.db.free || {}).players || []).filter(p => p.role === 'COACH'), ...((typeof StaffC !== 'undefined' && StaffC.st().pool) || [])];
      const c = free[Math.floor(this.r(Y + 'coach') * Math.max(1, free.length))];
      E.coach = c ? c.name : (typeof StaffC !== 'undefined' ? StaffC.gen('any', 15, 'ag' + Y).name : '국가대표 감독');   // 쉬고 있는 지도자가 없으면 은퇴한 지도자
      Market.post(`[아시안게임] ${this.label(Y)} 국가대표 감독에 ${E.coach}`, `대한민국 e스포츠 국가대표팀 감독으로 ${Sim.josa(E.coach, '이', '가')} 선임됐습니다. 지금 소속팀이 없는 지도자로, 대회 준비에 전념합니다. 로스터는 9월 중순 발표됩니다.`, null);
    }
    // 2. 로스터 발표 · 차출 요청
    if (md === '09-15' && !E.roster) {
      E.roster = {}; E.ask = {};
      this.NATIONS.forEach(([n, , base]) => { const R = this.pick(n, base); E.roster[n] = { start: R.start.map(x => x.fake ? x : { id: x.p.id, role: x.role }), sub: R.sub ? R.sub.p.id : null }; });
      const kr = E.roster['South Korea'], nm = id => (Player.find(id) || { p: { name: id } }).p.name, names = kr.start.map(x => x.fake ? x.name : nm(x.id)).concat(kr.sub ? [nm(kr.sub)] : []);
      Market.post(`[아시안게임] 대한민국 국가대표 로스터 발표`, `${E.coach || '국가대표 감독'} 감독이 ${this.label(Y)} 로스터를 발표했습니다: ${names.join(', ')}`, null);
      this.askMine(Y, today);
    }
    // 3. 소집
    if (md === '11-20' && E.roster && !E.camp) { E.camp = 1; this.called(Y).forEach(id => { if (typeof Away !== 'undefined') Away.set(id, 'event', today, `${Y}-12-12`, `국가대표 소집 (${this.label(Y)})`); }); }
    // 4. 대회
    if (md === '12-05' && E.roster && !E.groups) this.groups(Y);
    if (md === '12-12' && E.groups && !E.done) this.finals(Y);
  },
  called(Y) { const E = this.st()[Y] || {}; if (!E.roster) return []; return Object.values(E.roster).flatMap(R => [...R.start.filter(x => !x.fake).map(x => x.id), ...(R.sub ? [R.sub] : [])]).filter(id => !(E.no || {})[id]); },
  askMine(Y, today) {
    const E = this.st()[Y], my = Roster.team();
    Object.entries(E.roster).forEach(([n, R]) => {
      [...R.start.filter(x => !x.fake).map(x => x.id), ...(R.sub ? [R.sub] : [])].forEach(id => {
        const h = Player.find(id); if (!h || h.t.id !== my.id) return;
        const p = h.p, mand = n === 'South Korea' && Life.mil(p) === 'none', nk = (this.NATIONS.find(x => x[0] === n) || [])[1];
        Inbox.push({ from: { name: `${nk} 국가대표팀`, role: 'board' }, subject: `${p.name}, ${this.label(Y)} 로스터에 차출해도 되겠습니까?`, priority: 'urgent', stop: true, ctx: { pid: id, y: Y, nation: n, mand, on: Store.addDays(today, 7) },
          body: `${nk} 국가대표팀이 ${Sim.josa(p.name, '을', '를')} ${this.label(Y)} 로스터에 뽑았습니다.\n\n소집: 11월 20일 ~ 12월 12일 (이 기간 팀 훈련 · 스크림에서 빠집니다)\n${mand ? '\n미필 선수입니다. 금메달이면 병역 면제를 받을 수 있어 사실상 거절하기 어렵습니다. 거절하면 선수와 팬 · 미디어의 반발이 큽니다.' : n === 'South Korea' ? `\n${Life.mil(p) === 'served' ? '군필' : '병역 면제'} 선수라 구단이 정할 수 있습니다.` : '\n구단이 정할 수 있습니다.'}`,
          choices: [{ label: '차출을 허락한다', act: 'agCall', arg: 'ok', reply: `${p.name}이(가) 국가대표로 나갑니다.` }, { label: mand ? '차출을 거절한다 (반발 큼)' : '차출을 거절한다', act: 'agCall', arg: 'no', reply: mand ? '선수와 팬들이 크게 반발하고 있습니다.' : '국가대표팀이 다른 선수를 뽑습니다.' }] });
      });
    });
  },
  // 조별: 4개 조 · 상위 2팀 8강
  groups(Y) {
    const E = this.st()[Y], P = {}, ord = [...this.NATIONS].sort((a, b) => this.teamPow(Y, b[0]) - this.teamPow(Y, a[0]));
    ord.forEach(([n]) => { P[n] = this.teamPow(Y, n); });
    const G4 = [[], [], [], []]; ord.forEach(([n], i) => { const k = Math.floor(i / 4) % 2 ? 3 - i % 4 : i % 4; G4[k].push(n); });   // 시드 분산
    E.groups = G4.map(g => { const w = {}; g.forEach(n => { w[n] = 0; }); for (let a = 0; a < g.length; a++) for (let b = a + 1; b < g.length; b++) { const x = this.win(Y, g[a], g[b], 'g' + a + b); w[x]++; } return g.slice().sort((a, b) => w[b] - w[a] || P[b] - P[a]).map(n => [n, w[n]]); });
    const ko = this.nk('South Korea'), mine = E.groups.find(g => g.some(([n]) => n === 'South Korea'));
    Market.post(`[아시안게임] 조별 리그 종료 — 대한민국 ${mine.findIndex(([n]) => n === 'South Korea') + 1}위`, E.groups.map((g, i) => `${'ABCD'[i]}조: ${g.map(([n, w]) => `${this.nk(n)} ${w}승`).join(' · ')}`).join('\n'), null);
  },
  finals(Y) {
    const E = this.st()[Y], q = E.groups.map(g => g.slice(0, 2).map(x => x[0]));
    const qf = [[q[0][0], q[1][1]], [q[2][0], q[3][1]], [q[1][0], q[0][1]], [q[3][0], q[2][1]]].map((m, i) => this.win(Y, m[0], m[1], 'qf' + i, 3));
    const sf = [[qf[0], qf[1]], [qf[2], qf[3]]].map((m, i) => this.win(Y, m[0], m[1], 'sf' + i, 5));
    const gold = this.win(Y, sf[0], sf[1], 'f', 5), silver = sf.find(n => n !== gold);
    const lose = [[qf[0], qf[1]], [qf[2], qf[3]]].map((m, i) => m.find(n => n !== sf[i])), bronze = this.win(Y, lose[0], lose[1], 'b', 3);
    E.done = { gold, silver, bronze, qf, sf };
    Market.post(`[아시안게임] ${this.label(Y)} 금메달 ${this.nk(gold)}`, `결승에서 ${Sim.josa(this.nk(gold), '이', '가')} ${Sim.josa(this.nk(silver), '을', '를')} 꺾고 금메달을 땄습니다. 동메달은 ${this.nk(bronze)}.`, null);
    // 메달 기록 · 병역 면제
    const R = E.roster, give = (n, k, lb) => (R[n] ? [...R[n].start.filter(x => !x.fake).map(x => x.id), ...(R[n].sub ? [R[n].sub] : [])] : []).filter(id => !(E.no || {})[id]).forEach(id => { Awards.give(id, Y, k, `${this.label(Y)} ${lb}`); });
    give(gold, 'intl', '금메달'); give(silver, 'ap2', '은메달'); give(bronze, 'ap3', '동메달');
    if (gold === 'South Korea') {
      Player.MIL_WHY['ag' + Y] = `${Y} 아시안게임`;
      const ids = [...R['South Korea'].start.filter(x => !x.fake).map(x => x.id), ...(R['South Korea'].sub ? [R['South Korea'].sub] : [])].filter(id => !(E.no || {})[id]);
      ids.forEach(id => { const h = Player.find(id); if (h && Life.mil(h.p) === 'none') { Life.st().mil[id] = { v: 'exempt', why: 'ag' + Y }; h.p.military = 'exempt'; h.p.militaryWhy = 'ag' + Y; } });
      const mine = ids.map(id => Player.find(id)).filter(h => h && h.t.id === App.state.teamId);
      if (mine.length) { Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `금메달! ${mine.map(h => h.p.name).join(', ')} 병역 면제`, priority: 'urgent', stop: true, body: `${this.label(Y)}에서 대한민국이 금메달을 땄습니다. ${mine.map(h => h.p.name).join(', ')} 선수가 병역 면제를 받았습니다.\n\n이제 입대 걱정 없이 선수 생활을 이어갈 수 있습니다.` }); mine.forEach(h => { const M = World.morale(); M[h.p.id] = (M[h.p.id] || 0) + 3; }); World.apply({ fans: 3 }, {}); }
    }
  },
  nk(n) { return (this.NATIONS.find(x => x[0] === n) || [, n])[1]; },
  teamPow(Y, n) {
    const R = (this.st()[Y].roster || {})[n], E = this.st()[Y]; if (!R) return 50;
    const ps = R.start.map(x => { if (x.fake) return x.ovr; if ((E.no || {})[x.id]) return R.sub && Player.find(R.sub) ? (Player.find(R.sub).p.ovr || 60) - 3 : 55; const h = Player.find(x.id); return h ? h.p.ovr || 60 : 55; });
    return ps.reduce((a, b) => a + b, 0) / 5;
  },
  win(Y, a, b, salt, bo = 1) {
    const pa = this.teamPow(Y, a), pb = this.teamPow(Y, b), p = 1 / (1 + Math.exp(-(pa - pb) / 3.2));
    let wa = 0, wb = 0, k = 0; const need = Math.ceil(bo / 2);
    while (wa < need && wb < need) { G.rand((App.state.seed || '') + Y + salt + a + b + (k++), 'agw') < p ? wa++ : wb++; }
    return wa > wb ? a : b;
  },
};
Engine.ACTS.agCall = (m, how) => {
  const c = m.ctx, E = AG.st()[c.y] || {}, M = World.morale();
  if (how === 'ok') { Rel.add(c.pid, 3, '국가대표 차출 허락'); return; }
  (E.no ||= {})[c.pid] = 1;
  // 대체 발탁: 같은 포지션에서 다음으로 잘하는 선수 (그 팀은 받아들인다)
  const R = (E.roster || {})[c.nation], h0 = Player.find(c.pid);
  if (R && h0) {
    const used = {}; Object.values(E.roster).forEach(r => { r.start.forEach(x => { if (!x.fake) used[x.id] = 1; }); if (r.sub) used[r.sub] = 1; }); Object.assign(used, E.no);
    const alt = AG.all().filter(([p, t]) => p.nation === c.nation && p.role === h0.p.role && !used[p.id] && t.id !== App.state.teamId).sort((a, b) => (b[0].ovr || 0) - (a[0].ovr || 0))[0];
    if (alt) { const i = R.start.findIndex(x => x.id === c.pid); if (i >= 0) R.start[i] = { id: alt[0].id, role: h0.p.role }; else if (R.sub === c.pid) R.sub = alt[0].id; Market.post(`[아시안게임] ${AG.nk(c.nation)} 대표팀, ${h0.p.name} 대신 ${alt[0].name} 발탁`, `${Sim.josa(h0.p.name, '이', '가')} 소속팀 사정으로 빠지면서 ${alt[1].short}의 ${Sim.josa(alt[0].name, '이', '가')} 대신 합류합니다.`, alt[0].id); }
  }
  if (c.mand) { Rel.add(c.pid, -25, '아시안게임 차출 거절 (미필)'); M[c.pid] = (M[c.pid] || 0) - 4; World.apply({ fans: -4, media: -3, board: -2 }, {}); Market.post(`[논란] ${Roster.team().short}, ${Player.find(c.pid).p.name} 아시안게임 차출 거절`, '미필 선수의 차출을 구단이 거절해 팬들 사이에서 논란이 일고 있습니다.', c.pid); }
  else { Rel.add(c.pid, -3, '국가대표 차출 거절'); }
};
Engine.on(today => { try { AG.daily(today); } catch (e) { console.warn('[ag]', e); } });
