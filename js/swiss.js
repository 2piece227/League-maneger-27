// 스위스 스테이지 (실제 방식): 매 라운드가 끝나면 같은 전적끼리 대진을 새로 추첨한다. 이미 맞붙은 상대가 뽑히면 무효 → 다시 추첨.
//   월즈: 16팀 · 5라운드 · 3승 진출 / 3패 탈락. 진출 · 탈락이 걸린 경기(2승 또는 2패 팀끼리)는 Bo3, 나머지 Bo1.
//     1라운드: 리그 1 · 2시드 포트 vs 3 · 4시드 포트, 같은 리그끼리는 무효. 8강: 3-0 팀은 3-2 팀과, 두 3-0 팀은 다른 쪽 대진, 같은 리그는 되도록 피한다
//   LCS Lock-In: 8팀 · 3라운드 Bo3. 3-0 · 2-1 팀이 1~4시드, 1-2 팀 중 세트 득실 1위가 5시드, 나머지 둘은 단판 최종전(6시드).
//     플레이오프: 3-0 팀이 1라운드 상대를 고른다(AI는 가장 약한 팀) → 더블 엘리미네이션
//   추첨 과정(무효 포함)은 App.state.swiss[대회]에 저장해 추첨 화면(경기 > 스위스 추첨)에서 다시 볼 수 있다
const Swiss = {
  CFG: {
    worlds: { rounds: 5, W: 3, L: 3, tab: r => 'Round ' + r, ko: 'worlds', name: '월즈 스위스 스테이지' },
    'lcs-lockin': { rounds: 3, W: 9, L: 9, tab: r => 'Swiss Round ' + r, ko: 'lockin', name: 'LCS Lock-In 스위스' },
  },
  st() { return (App.state.swiss ||= {}); },
  rng(seed) { return Ident.rng((App.state.seed || '') + ':swiss:' + seed); },
  T(id) { return (Schedule.team(id) || {}).short || id; },
  lg(id) { return (Schedule.team(id) || {}).league || '?'; },

  // 참가팀 (시드 순): 월즈는 리그별 1~4시드, Lock-In은 LCS 팀 (지난 시즌 순)
  entrants(e) {
    if (e.base === 'worlds') { if (!Season.sourcesDone(e)) return null; const out = []; [1, 2, 3, 4].forEach(s => ['LCK', 'LPL', 'LEC', 'LCS'].forEach(L => { const id = Season.leagueRank(L, e.year, e.start).filter(x => !out.some(o => o.id === x))[0];   /* 이미 뽑은 팀 제외 (예전에는 팀 객체와 id를 비교해 같은 팀이 4번 들어갔다) */ if (id) out.push({ id, seed: s, lg: L }); })); return out; }
    if (e.base === 'lcs-lockin') return Season.byPower('LCS').slice(0, 8).map((id, i) => ({ id, seed: i + 1, lg: 'LCS' }));
    return null;
  },
  // 전적: { id: { w, l, gd, opp: Set } } (지금까지 기록된 스위스 경기)
  records(e, S) {
    const R = {}, at = id => (R[id] ||= { w: 0, l: 0, gd: 0, opp: new Set() });   // 대진에만 있고 참가팀 목록에 없는 팀(예전 저장)도 전적을 만든다
    (S.teams || []).forEach(t => at(t.id));
    (S.rounds || []).forEach(rd => (rd.pairs || []).forEach(([a, b], k) => { if (!a || !b) return; at(a).opp.add(b); at(b).opp.add(a); const m = rd.mid && Season.evMatches(e.id).find(x => x.id === rd.mid[k]); const r = m && Season.rec(m); if (!r) return;
      const w = Season.winner(m), d = Math.abs(r.s1 - r.s2); if (R[w]) { R[w].w++; R[w].gd += d; } const lo = w === a ? b : a; if (R[lo]) { R[lo].l++; R[lo].gd -= d; } }));
    return R;
  },
  // 한 묶음(pool) 짝짓기: 금지(bad) 조건을 피하는 완전 매칭을 무작위 순서로 찾고, 추첨 연출(무효 포함)을 만든다
  match(pool, bad, rng, pool2) {
    const A = pool2 ? pool : null;
    const solve = (left, right) => {
      if (A) { if (!left.length) return []; const a = left[0]; for (const b of right.slice().sort(() => rng() - .5)) { if (bad(a, b)) continue; const rest = solve(left.slice(1), right.filter(x => x !== b)); if (rest) return [[a, b], ...rest]; } return null; }
      if (!left.length) return []; const a = left[0];
      for (const b of left.slice(1).sort(() => rng() - .5)) { if (bad(a, b)) continue; const rest = solve(left.slice(1).filter(x => x !== b)); if (rest) return [[a, b], ...rest]; }
      return null;
    };
    const order = pool.slice().sort(() => rng() - .5);
    const pairs = A ? solve(order, pool2.slice()) : solve(order);
    if (!pairs) return null;
    // 연출: 첫 팀을 뽑고, 남은 팀 중에서 상대를 뽑는다. 금지 상대가 남아 있으면 가끔 먼저 뽑혀 무효가 된다
    const steps = [], left = new Set(A ? pool2 : pool);
    pairs.forEach(([a, b]) => { left.delete(a); const nope = [...left].filter(x => x !== b && bad(a, x)); if (nope.length && rng() < .65) steps.push({ a, b: nope[Math.floor(rng() * nope.length)], void: true }); steps.push({ a, b }); left.delete(b); });
    return { pairs, steps };
  },
  drawRound(e, S, r) {
    const C = this.CFG[e.base], R = this.records(e, S), rng = this.rng(e.id + ':r' + r);
    if (r === 1) {
      if (e.base === 'worlds') { const p1 = S.teams.filter(t => t.seed <= 2).map(t => t.id), p2 = S.teams.filter(t => t.seed > 2).map(t => t.id); const m = this.match(p1, (a, b) => this.lg(a) === this.lg(b), rng, p2) || this.match(p1, () => false, rng, p2); return { pools: [{ key: '1라운드 (1·2시드 vs 3·4시드)', ...m, why: '같은 리그' }] }; }
      const m = this.match(S.teams.map(t => t.id), () => false, rng); return { pools: [{ key: '0-0', ...m }] };
    }
    const act = S.teams.map(t => t.id).filter(id => R[id].w < C.W && R[id].l < C.L), by = {};
    act.forEach(id => { (by[R[id].w + '-' + R[id].l] ||= []).push(id); });
    const keys = Object.keys(by).sort((x, y) => { const [aw, al] = x.split('-').map(Number), [bw, bl] = y.split('-').map(Number); return (bw - bl) - (aw - al) || bw - aw; });
    return { pools: keys.map(k => { const m = this.match(by[k], (a, b) => !!(R[a] && R[a].opp.has(b)), rng) || this.match(by[k], () => false, rng); return { key: k, ...m, why: '이미 맞붙음' }; }) };
  },
  // 예전 세이브 (0.3.11): 스위스 추첨이 생기기 전에 결과가 저장된 대회는 예전 고정 대진표로 이어져, 결과에 따라 이미 맞붙은 팀과 다시 만났다
  //   (베타 제보: 1R GIANTX → 2R T1 → 3R GIANTX). 토너먼트에 들어가기 전이면 치른 라운드는 그대로 두고, 아직 한 경기도 안 치른 라운드부터 추첨으로 짠다
  adopt(e, l) {
    const C = this.CFG[e.base]; if (!C || this.st()[e.id]) return false;
    const sw = new Set(Array.from({ length: C.rounds }, (_, i) => C.tab(i + 1)));
    if (l.some(m => Season.rec(m) && !sw.has(m.tab || ''))) return false;   // 토너먼트까지 치렀으면 예전 대진표 그대로
    const rounds = [];
    for (let r = 1; r <= C.rounds; r++) {
      const ms = Season.byTime(l.filter(m => m.tab === C.tab(r) && !m.dead && m.t1 && m.t2));
      if (!ms.some(m => Season.rec(m))) break;
      rounds.push({ pools: [{ key: r + '라운드 (예전 대진표)', why: '', steps: [], pairs: ms.map(m => Season.pair(m)) }], pairs: ms.map(m => Season.pair(m)), mid: ms.map(m => m.id), date: Clock.today() });
    }
    if (!rounds.length) return false;
    const seeds = Object.fromEntries((this.entrants(e) || []).map(t => [t.id, t]));
    const ids = [...new Set([...rounds.flatMap(rd => rd.pairs.flat()), ...Object.keys(seeds)])].filter(Boolean);   // 1라운드에 비어 있던 자리가 있어도 모든 팀이 들어가게
    this.st()[e.id] = { teams: ids.map(id => seeds[id] || { id, seed: 0, lg: this.lg(id) }), rounds };
    return true;
  },
  // ---------- Season.process 에서 부른다 ----------
  process(e, l) {
    const C = this.CFG[e.base], S = (this.st()[e.id] ||= { rounds: [] }); let ch = false;
    if (!S.teams) { const today = Clock.today(), open = [e.pub, Store.addDays(e.start, -7)].filter(Boolean).sort().pop(); if (today < open) return false;   // 일정 발표 뒤, 시작 일주일 전부터 (다음 해 대회를 미리 추첨하지 않게)
      const t = this.entrants(e); if (!t) return false; S.teams = t; }
    // 예전 저장: 대진에는 있는데 참가팀 목록에 없는 팀을 채운다 (대시보드 'opp' 오류)
    S.rounds.forEach(rd => (rd.pairs || []).flat().forEach(id => { if (id && !S.teams.some(t => t.id === id)) { S.teams.push({ id, seed: 0, lg: this.lg(id) }); ch = true; } }));
    const b = Season.brk(), ids = S.teams.map(t => t.id); if (JSON.stringify(b[e.id]) !== JSON.stringify(ids)) { b[e.id] = ids; ch = true; }
    for (let r = 1; r <= C.rounds; r++) {
      const slots = Season.byTime(l.filter(m => m.tab === C.tab(r) && !m.dead));
      if (!S.rounds[r - 1]) {
        if (r > 1 && !S.rounds[r - 2]) break;
        if (r > 1 && !(S.rounds[r - 2].mid || []).every(id => { const m = l.find(x => x.id === id); return m && Season.rec(m); })) break;
        const d = this.drawRound(e, S, r), pairs = d.pools.flatMap(p => p.pairs || []);
        if (!pairs.length) break;
        S.rounds[r - 1] = { pools: d.pools.map(p => ({ key: p.key, why: p.why, steps: p.steps || [], pairs: p.pairs || [] })), pairs, date: Clock.today() };
        this.notify(e, r);
      }
      const rd = S.rounds[r - 1];
      if (!rd.mid) {   // 경기 자리 배정: 월즈는 진출 · 탈락전(2승 · 2패 묶음)을 Bo3 자리에
        const R = this.records(e, { teams: S.teams, rounds: S.rounds.slice(0, r - 1) }), dec = ([a]) => e.base === 'worlds' && (R[a].w === C.W - 1 || R[a].l === C.L - 1);
        const free = slots.slice(), mid = [];
        rd.pairs.forEach(p => { const want = dec(p) ? 3 : 1, k = e.base === 'worlds' ? free.findIndex(m => m.bo === want) : 0, m = free.splice(k >= 0 ? k : 0, 1)[0]; mid.push(m ? m.id : null); });
        rd.mid = mid;
      }
      rd.pairs.forEach(([a, c], k) => { const m = l.find(x => x.id === rd.mid[k]); if (m && !Season.rec(m) && (m.t1 !== a || m.t2 !== c)) { m.t1 = a; m.t2 = c; ch = true; } });
    }
    if (this.ko(e, S, l)) ch = true;
    return ch;
  },
  done(e, S, l) { const C = this.CFG[e.base]; return S.rounds.length === C.rounds && S.rounds.every(rd => (rd.mid || []).every(id => { const m = l.find(x => x.id === id); return m && Season.rec(m); })); },
  set(m, a, b) { if (!m || Season.rec(m) || !a || !b) return false; if (m.t1 !== a || m.t2 !== b) { m.t1 = a; m.t2 = b; return true; } return false; },
  // 스위스 뒤 토너먼트
  ko(e, S, l) {
    if (!this.done(e, S, l)) return false;
    const R = this.records(e, S), C = this.CFG[e.base], sw = new Set(Array.from({ length: C.rounds }, (_, i) => C.tab(i + 1))), ko = Season.byTime(l.filter(m => !m.dead && !sw.has(m.tab || '')));   // 스위스 라운드 탭만 뺀다 ('Playoffs Round 1'은 토너먼트)
    let ch = false;
    if (C.ko === 'worlds') {
      if (!S.qf) {
        const q = S.teams.map(t => t.id).filter(id => R[id].w >= C.W), x30 = q.filter(id => R[id].l === 0), x32 = q.filter(id => R[id].l === 2), x31 = q.filter(id => R[id].l === 1), rng = this.rng(e.id + ':qf');
        const lowPool = [...x32, ...x31.slice()].slice(0, x30.length), m1 = this.match(x30, (a, b) => this.lg(a) === this.lg(b), rng, x32.length >= x30.length ? x32 : lowPool) || this.match(x30, () => false, rng, x32.length >= x30.length ? x32 : lowPool);
        const used = new Set(m1.pairs.flat()), rest = q.filter(id => !used.has(id)), m2 = this.match(rest, (a, b) => this.lg(a) === this.lg(b), rng) || this.match(rest, () => false, rng);
        const P = [m1.pairs[0], m2.pairs[0], m1.pairs[1], m2.pairs[1]].filter(Boolean);   // 두 3-0 팀은 다른 쪽 대진 (8강 0 · 1 → 4강 0, 8강 2 · 3 → 4강 1)
        S.qf = { pairs: P, pools: [{ key: '8강 (3-0 vs 3-2)', why: '같은 리그', steps: m1.steps, pairs: m1.pairs }, { key: '8강 (나머지)', why: '같은 리그', steps: m2.steps, pairs: m2.pairs }] };
        this.notify(e, 'qf');
      }
      const qf = ko.filter(m => m.tab === 'Quarterfinals'), sf = ko.filter(m => m.tab === 'Semifinals'), fi = ko.filter(m => m.tab === 'Finals');
      S.qf.pairs.forEach((p, k) => { if (this.set(qf[k], p[0], p[1])) ch = true; });
      const w = m => m && Season.rec(m) ? Season.winner(m) : null;
      if (this.set(sf[0], w(qf[0]), w(qf[1]))) ch = true; if (this.set(sf[1], w(qf[2]), w(qf[3]))) ch = true;
      if (this.set(fi[0], w(sf[0]), w(sf[1]))) ch = true;
      return ch;
    }
    // LCS Lock-In
    const ids = S.teams.map(t => t.id), gd = (a, b) => R[b].gd - R[a].gd || Season.pw(b) - Season.pw(a);
    const t30 = ids.filter(id => R[id].w === 3), t21 = ids.filter(id => R[id].w === 2).sort(gd), t12 = ids.filter(id => R[id].w === 1).sort(gd);
    const lc = ko.find(m => m.tab === 'Last Chance'), po = ko.filter(m => m.tab !== 'Last Chance'), w = m => m && Season.rec(m) ? Season.winner(m) : null, lo = m => m && Season.rec(m) ? Season.loser(m) : null;
    if (this.set(lc, t12[1], t12[2])) ch = true;
    const s1 = t30[0], s5 = t12[0], s6 = w(lc);
    if (!S.pick && s1) { const c = t21.slice().sort((a, b) => Season.pw(a) - Season.pw(b))[0]; S.pick = c; if (typeof Market !== 'undefined') Market.post(`[LCS Lock-In] ${this.T(s1)}, 1라운드 상대로 ${this.T(c)} 지목`, `스위스 3-0으로 1시드를 얻은 ${Sim.josa(this.T(s1), '이', '가')} 플레이오프 1라운드 상대로 ${Sim.josa(this.T(c), '을', '를')} 골랐습니다.`); }
    const oth = t21.filter(x => x !== S.pick);
    if (this.set(po[0], s1, S.pick)) ch = true; if (this.set(po[1], oth[0], oth[1])) ch = true;
    if (this.set(po[2], lo(po[0]), s6)) ch = true; if (this.set(po[3], lo(po[1]), s5)) ch = true;
    if (this.set(po[4], w(po[0]), w(po[1]))) ch = true; if (this.set(po[5], w(po[2]), w(po[3]))) ch = true;
    if (this.set(po[6], lo(po[4]), w(po[5]))) ch = true; if (this.set(po[7], w(po[4]), w(po[6]))) ch = true;
    return ch;
  },
  // 추첨 소식: 우리 팀이 나가면 메시지, 아니면 뉴스
  notify(e, r) {
    const S = this.st()[e.id], mine = S.teams.some(t => t.id === App.state.teamId), lab = r === 'qf' ? '8강 대진 추첨' : `${r}라운드 대진 추첨`;
    if (typeof Market !== 'undefined') Market.post(`[${this.CFG[e.base].name}] ${lab}`, `${e.label} ${lab} 결과가 나왔습니다.`);
    if (mine && typeof Inbox !== 'undefined') Inbox.push({ from: { name: '대회 사무국', role: 'media' }, subject: `${e.label} ${lab}`, link: 'match-swiss', body: `${lab}이 진행됐습니다. 추첨 화면에서 과정을 볼 수 있습니다.` });
  },
};

// ---------- 추첨 화면 (경기 > 스위스 추첨): 라운드를 고르면 추첨을 한 장면씩 다시 보여 준다 ----------
Object.assign(Swiss, {
  // 지금 볼 대회: 진행 중이거나 가장 최근에 추첨한 스위스 대회
  current() {
    const S = this.st(), evs = Schedule.events.filter(e => this.CFG[e.base] && S[e.id] && S[e.id].rounds.length).sort((a, b) => b.start.localeCompare(a.start));
    return evs.find(e => e.id === this.cur) || evs[0] || null;
  },
  logo(id, big) { const t = Schedule.team(id); return t ? G.team(t, big ? 'sm' : 'xs') : ''; },
  render(el) {
    const e = this.current();
    if (!e) { el.innerHTML = `<div class="cr-page">${Career.head('스위스 추첨', '아직 추첨한 스위스 스테이지가 없습니다. 월즈 · LCS Lock-In이 시작되면 라운드마다 여기서 추첨을 볼 수 있습니다.')}</div>`; return; }
    const S = this.st()[e.id], R = this.records(e, S), list = [...S.rounds.map((rd, i) => ({ k: 'r' + (i + 1), lab: `${i + 1}라운드`, rd })), ...(S.qf ? [{ k: 'qf', lab: '8강', rd: S.qf }] : [])];
    const sel = list.find(x => x.k === this.sel) || list[list.length - 1]; this.sel = sel.k;
    const evs = Schedule.events.filter(x => this.CFG[x.base] && this.st()[x.id] && this.st()[x.id].rounds.length);
    el.innerHTML = `<div class="cr-page">
      ${Career.head(`${e.label} · 스위스 추첨`, '같은 전적끼리 추첨합니다. 이미 맞붙은 상대(1라운드는 같은 리그)가 뽑히면 무효로 하고 다시 뽑습니다.')}
      ${evs.length > 1 ? `<div class="seg sw-ev">${evs.map(x => `<button class="${x === e ? 'on' : ''}" data-e="${x.id}">${UI.esc(x.label)}</button>`).join('')}</div>` : ''}
      <div class="sw-tabs">${list.map(x => `<button class="${x === sel ? 'on' : ''}" data-k="${x.k}">${x.lab}</button>`).join('')}<button class="btn-ghost btn-sm sw-replay">↻ 다시 보기</button></div>
      <div class="sw-stage">${sel.rd.pools.map((p, i) => `<div class="card sw-pool" data-i="${i}"><div class="card-head"><h3>${UI.esc(/^\d/.test(p.key) ? p.key + ' 묶음' : p.key)}</h3><small>${p.pairs.length}경기</small></div>
        <div class="sw-pot"></div><div class="sw-msg"></div><div class="sw-pairs"></div></div>`).join('')}</div>
      <div class="card"><div class="card-head"><h3>전적</h3></div><div class="sw-rec">${S.teams.slice().sort((a, b) => (R[b.id].w - R[b.id].l) - (R[a.id].w - R[a.id].l) || R[b.id].w - R[a.id].w).map(t => { const x = R[t.id], C = this.CFG[e.base], st = x.w >= C.W ? 'q' : x.l >= C.L ? 'x' : '';
        return `<span class="sw-r ${st}">${this.logo(t.id)}<b>${UI.esc(this.T(t.id))}</b><i>${x.w}-${x.l}</i></span>`; }).join('')}</div></div>
    </div>`;
    el.querySelectorAll('.sw-tabs [data-k]').forEach(b => b.onclick = () => { this.sel = b.dataset.k; this.render(el); });
    el.querySelectorAll('.sw-ev [data-e]').forEach(b => b.onclick = () => { this.cur = b.dataset.e; this.sel = null; this.render(el); });
    el.querySelector('.sw-replay').onclick = () => this.play(el, sel, e, true);
    const key = e.id + ':' + sel.k, seen = (App.state.swissSeen ||= {});
    this.play(el, sel, e, !seen[key]); seen[key] = 1;
  },
  // 연출: 묶음마다 남은 팀(항아리)에서 한 팀 → 상대를 뽑는다. 무효면 빨갛게 표시하고 되돌린다
  play(el, sel, e, anim) {
    clearTimeout(this._tm);
    const pools = [...el.querySelectorAll('.sw-pool')], q = [];
    sel.rd.pools.forEach((p, i) => {
      const box = pools[i], left = new Set(p.pairs.flat());
      const pot = () => { box.querySelector('.sw-pot').innerHTML = [...left].map(id => `<span class="sw-ball">${this.logo(id)}${UI.esc(this.T(id))}</span>`).join('') || '<small class="cr-dim">추첨 끝</small>'; };
      box.querySelector('.sw-pairs').innerHTML = ''; box.querySelector('.sw-msg').innerHTML = ''; pot();
      p.steps.forEach(s => {
        q.push(() => { box.querySelector('.sw-msg').innerHTML = `${this.logo(s.a, 1)} <b>${UI.esc(this.T(s.a))}</b> 추첨 …`; });
        q.push(() => {
          if (s.void) { box.querySelector('.sw-msg').innerHTML = `${this.logo(s.a, 1)} <b>${UI.esc(this.T(s.a))}</b> vs ${this.logo(s.b, 1)} <b>${UI.esc(this.T(s.b))}</b> <em class="sw-void">무효 — ${UI.esc(p.why || '이미 맞붙음')}, 다시 추첨</em>`; return; }
          left.delete(s.a); left.delete(s.b); pot();
          box.querySelector('.sw-msg').innerHTML = `${this.logo(s.a, 1)} <b>${UI.esc(this.T(s.a))}</b> vs ${this.logo(s.b, 1)} <b>${UI.esc(this.T(s.b))}</b> <em class="sw-ok">확정</em>`;
          box.querySelector('.sw-pairs').insertAdjacentHTML('beforeend', `<div class="sw-pair ${[s.a, s.b].includes(App.state.teamId) ? 'me' : ''}">${this.logo(s.a)}<b>${UI.esc(this.T(s.a))}</b><span>vs</span><b>${UI.esc(this.T(s.b))}</b>${this.logo(s.b)}</div>`);
        });
      });
    });
    if (!anim) { q.forEach(f => f()); return; }
    const run = i => { if (i >= q.length || !el.isConnected) return; q[i](); this._tm = setTimeout(() => run(i + 1), i % 2 ? 650 : 900); };
    run(0);
  },
});
Views['match-swiss'] = el => Swiss.render(el);
