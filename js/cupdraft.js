// LCK컵 그룹 드래프트 + 그룹 대항전 (새 세이브: App.state.cupV2. 예전 세이브는 아래 legacy 방식 그대로)
//   드래프트: 전 시즌 1 · 2시드가 바론 · 장로 그룹 주장. 그룹이 번갈아(바론 → 장로 → …) 한 팀씩 지목해 자기 그룹으로 데려온다.
//     지목하는 팀은 그 그룹에 가장 마지막으로 들어온 팀 (주장 → 주장이 지목한 팀 → …: 지목 릴레이). 한 번 지목하면 되돌릴 수 없다.
//     AI는 자기 그룹이 승리 그룹이 되는 게 우선이라 남은 팀 중 전력이 강한 팀을 데려온다 (가끔 오차). 우리 차례면 직접 고른다.
//     드래프트 날(일정 발표 이틀 전)에 LCK 팀이면 경기날처럼 멈춘다. 그날이 지나도 끝나지 않았으면 사무국이 대신 마무리한다.
//   그룹 대항전 (실제 2026 규칙): 상대 그룹하고만 붙는다. Bo3 승 1점 · 슈퍼위크 Bo5 승 2점 → 승점이 많은 그룹이 승리 그룹 (동점이면 세트 득실)
//     플레이오프 직행 = 승리 그룹 1 · 2위 + 패배 그룹 1위, 플레이-인 = 승리 그룹 3~5위 + 패배 그룹 2~4위 (시리즈 승수 순), 패배 그룹 5위 탈락
//     슈퍼위크(Bo5)는 같은 순번끼리 (주장끼리 · 첫 지목끼리 …)
//   저장: App.state.cupDraft[연도] = { A, B, log: [[지목한 팀, 지목된 팀, 그룹]], done, by }
const CupDraft = {
  st() { return (App.state.cupDraft ||= {}); },
  v2() { return !!App.state.cupV2; },
  seeds(Y) {
    const tpl = Schedule.tpl, ids = App.db.teams.filter(t => t.league === 'LCK').map(t => t.id);
    let order = Y === Schedule.BASE + 1 ? ((tpl.meta.seeds || {}).LCK || []) : (typeof Season !== 'undefined' && Season.leagueRank ? Season.leagueRank('LCK', Y - 1, `${Y - 1}-12-31`) : []);
    order = order.filter(id => ids.includes(id));
    return [...order, ...ids.filter(id => !order.includes(id))];
  },
  ev(Y) { return Schedule.events.find(x => x.year === Y && x.base === 'lck-cup'); },
  day(Y) { const e = this.ev(Y); return e ? Store.addDays(e.pub, -2) : null; },   // 드래프트 날
  pw(id) { const t = Schedule.team(id); return t && typeof Season !== 'undefined' ? Season.power(t) : 60; },
  mineIn(Y) { const t = Roster.team(); return !!t && t.league === 'LCK' && !App.state.unemployed && this.seeds(Y).includes(t.id); },

  // ---------- 진행 상태 ----------
  fresh(Y) { const s = this.seeds(Y); return { A: [s[0]], B: [s[1]], log: [], done: false }; },
  // 지금 차례: { g: 'A' | 'B', by: 지목하는 팀 } (끝났으면 null)
  turn(d) { const n = d.A.length + d.B.length; if (n >= 10) return null; const g = d.log.length % 2 ? 'B' : 'A', L = d[g]; return { g, by: L[L.length - 1] }; },
  left(Y, d) { const used = new Set([...d.A, ...d.B]); return this.seeds(Y).filter(id => !used.has(id)); },
  aiPick(Y, d, by) {
    const L = this.left(Y, d);
    return L.map(id => [id, this.pw(id) + (G.rand((App.state.seed || '') + Y + by + id, 'cd2') - .5) * 4]).sort((a, b) => b[1] - a[1])[0][0];   // 전력순 + 가끔 오차
  },
  pick(Y, d, id) {
    const t = this.turn(d); if (!t || d.A.includes(id) || d.B.includes(id)) return;
    d[t.g].push(id); d.log.push([t.by, id, t.g]);
    if (!this.turn(d)) this.finish(Y, d);
  },
  // AI 차례를 한 번 진행 (우리 차례면 멈춤). 진행했으면 true
  aiStep(Y, d) { const t = this.turn(d); if (!t || (this.mineIn(Y) && t.by === App.state.teamId)) return false; this.pick(Y, d, this.aiPick(Y, d, t.by)); return true; },
  finish(Y, d) {
    d.done = true; d.by = d.by || 'live';
    Schedule.key = null; if (Schedule.ensure) Schedule.ensure();
    const T = id => (Schedule.team(id) || {}).short || id;
    if (typeof Market !== 'undefined') Market.post(`[LCK컵] ${Y} 그룹 드래프트 결과`, `바론 그룹: ${d.A.map(T).join(' · ')}\n장로 그룹: ${d.B.map(T).join(' · ')}\n\n두 그룹은 서로 맞붙고, 승점이 많은 그룹이 승리 그룹이 됩니다.`);
  },
  // 드래프트 상태 (새 방식). 드래프트 날 전에는 아직 저장하지 않은 빈 상태
  cur(Y) { const S = this.st(); return S[Y] || (S[Y] = this.fresh(Y)); },
  todayLive() { if (!this.v2() || !App.state.teamId || typeof Schedule === 'undefined' || !Schedule.events) return false; const Y = Schedule.season(), d = this.day(Y); if (!d || Clock.today() !== d || !this.mineIn(Y)) return false; return !this.cur(Y).done; },

  // ---------- 일정 연결 ----------
  get(Y) {
    if (!this.v2()) return this.legacyGet(Y);
    const S = this.st(); if (S[Y] && S[Y].done) return S[Y];
    // 드래프트 전 · 중: 임시로 AI끼리 끝까지 돌린 결과 (저장하지 않는다)
    const d = JSON.parse(JSON.stringify(S[Y] || this.fresh(Y)));
    let k = 0; while (this.turn(d) && k++ < 20) { const t = this.turn(d), id = this.aiPick(Y, d, t.by); d[t.g].push(id); d.log.push([t.by, id, t.g]); }
    return d;
  },
  tokenGroups(e) {
    const adj = {}; e.slots.forEach(s => { if (s.a && s.b && s.a.startsWith('T:') && s.b.startsWith('T:')) { (adj[s.a] ||= new Set()).add(s.b); (adj[s.b] ||= new Set()).add(s.a); } });
    const col = {}, toks = Object.keys(adj);
    toks.forEach(t0 => { if (col[t0] != null) return; col[t0] = 0; const q = [t0]; while (q.length) { const u = q.shift(); adj[u].forEach(v => { if (col[v] == null) { col[v] = 1 - col[u]; q.push(v); } }); } });
    return [toks.filter(t => col[t] === 0).sort(), toks.filter(t => col[t] === 1).sort(), col];
  },
  // Schedule.buildSeason 이 부른다: 토큰 → 팀. 새 방식은 슈퍼위크(Bo5)를 같은 순번끼리 (마지막 경기 = 주장끼리)
  map(e, Y) {
    const [g0, g1, col] = this.tokenGroups(e); if (g0.length !== 5 || g1.length !== 5) return null;
    const d = this.get(Y), m = {};
    if (this.v2()) {
      const sw = e.slots.filter(s => s.bo === 5 && s.a && s.b && s.a.startsWith('T:') && s.b.startsWith('T:')).sort((a, b) => b.t.localeCompare(a.t));
      if (sw.length === 5) { sw.forEach((s, i) => { const [x, y] = col[s.a] === 0 ? [s.a, s.b] : [s.b, s.a]; m[x] = d.A[i]; m[y] = d.B[i]; }); if (Object.keys(m).length === 10) return m; }
    }
    g0.forEach((t, i) => { m[t] = d.A[i]; }); g1.forEach((t, i) => { m[t] = d.B[i]; });
    return m;
  },
  // ---------- 그룹 대항전 ----------
  battle(Y, ms) {
    const d = this.get(Y), gOf = id => d.A.includes(id) ? 'A' : d.B.includes(id) ? 'B' : null, P = { A: 0, B: 0 }, SD = { A: 0, B: 0 }, row = {};
    [...d.A, ...d.B].forEach(id => { row[id] = { id, w: 0, l: 0, sd: 0 }; });
    ms.forEach(m => { const r = Season.rec(m); if (!r) return; const [a, b] = Season.pair(m), w = r.w === 1 ? a : b, l = r.w === 1 ? b : a, ds = Math.abs(r.s1 - r.s2);
      if (row[w]) { row[w].w++; row[w].sd += ds; } if (row[l]) { row[l].l++; row[l].sd -= ds; }
      const g = gOf(w); if (g) { P[g] += m.bo === 5 ? 2 : 1; SD[g] += ds; SD[g === 'A' ? 'B' : 'A'] -= ds; } });
    const win = P.A !== P.B ? (P.A > P.B ? 'A' : 'B') : SD.A !== SD.B ? (SD.A > SD.B ? 'A' : 'B') : 'A';
    const rank = L => L.map(id => row[id]).sort((x, y) => y.w - x.w || y.sd - x.sd || this.pw(y.id) - this.pw(x.id)).map(x => x.id);
    return { P, SD, win, W: rank(d[win]), L: rank(d[win === 'A' ? 'B' : 'A']), row };
  },
  // Season.wireSeeds0 이 부른다: 조별리그가 끝난 뒤 대진 순서 (R1~R10)
  order(e, ms) {
    if (!this.v2() || e.base !== 'lck-cup') return null;
    const B = this.battle(e.year, ms), pi = [...B.W.slice(2), ...B.L.slice(1, 4)].sort((x, y) => B.row[y].w - B.row[x].w || B.row[y].sd - B.row[x].sd || this.pw(y) - this.pw(x));
    return [B.W[0], B.W[1], B.L[0], ...pi, B.L[4]];
  },

  // ---------- 매일 ----------
  daily(today) {
    if (!this.v2()) return this.legacyDaily(today);
    const Y = Schedule.season(), e = this.ev(Y), D = this.day(Y); if (!e || !D) return;
    const S = this.st();
    if (this.mineIn(Y) && today === Store.addDays(D, -7) && Engine.once('cupd-pre:' + Y)) {
      const s = this.seeds(Y), T = id => Schedule.team(id).short;
      Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${Y} LCK컵 그룹 드래프트 (${Fmt.dayLabel(D)})`, link: 'match-cupdraft',
        body: `${Fmt.dayLabel(D)}에 LCK컵 그룹 드래프트가 열립니다.\n\n주장: ${T(s[0])}(바론 그룹) · ${T(s[1])}(장로 그룹)\n지목된 팀이 그 그룹의 다음 팀을 지목합니다. 두 그룹은 서로 맞붙고, 승점이 많은 그룹이 승리 그룹이 됩니다.` });
    }
    if (today === D && !(S[Y] && S[Y].done)) {
      if (this.mineIn(Y)) return 'LCK컵 그룹 드래프트 날입니다';
      const d = this.cur(Y); let k = 0; while (this.turn(d) && k++ < 20) this.aiStep(Y, d);
    }
    if (today > D && S[Y] && !S[Y].done) { const d = S[Y]; let k = 0; while (this.turn(d) && k++ < 20) { const t = this.turn(d); this.pick(Y, d, this.aiPick(Y, d, t.by)); } d.by = 'auto'; }   // 그날 안 끝냈으면 사무국이 마무리
  },

  // ---------- 화면 ----------
  async render(el) {
    await Portal.ready;
    if (!this.v2()) return this.legacyRender(el);
    const Y = Schedule.season(), e = this.ev(Y), D = this.day(Y), my = App.state.teamId, T = id => Schedule.team(id);
    if (!e || !D) { el.innerHTML = `<div class="cr-page">${Career.head('LCK컵 그룹 드래프트', '이번 시즌 LCK컵 일정이 아직 없습니다.')}</div>`; return; }
    const S = this.st(), today = Clock.today(), live = today === D && this.mineIn(Y) && !(S[Y] && S[Y].done), before = today < D;
    const d = live || (S[Y] && S[Y].done) ? this.cur(Y) : this.fresh(Y);
    const t = this.turn(d), myTurn = live && t && t.by === my, seeds = this.seeds(Y), rank = id => seeds.indexOf(id) + 1;
    const sum = L => L.reduce((a, id) => a + this.pw(id), 0) / L.length;
    const col = (g, name) => {
      const L = d[g], mine = L.includes(my);
      return `<div class="card cd-group ${t && t.g === g && !d.done ? 'turn' : ''}"><div class="card-head"><h3>${name} <small>주장 ${UI.esc(T(L[0]).short)}</small></h3><span class="cd-pw">평균 전력 <b>${sum(L).toFixed(1)}</b></span></div>
        ${[0, 1, 2, 3, 4].map(i => { const id = L[i], lg = d.log.find(x => x[1] === id); return id ? `<div class="cd-slot ${id === my ? 'me' : ''}"><span class="cd-n">${i ? i + '픽' : '주장'}</span>${G.team(T(id), 'xs')}<b>${UI.esc(T(id).name)}</b><small>${rank(id)}시드${lg ? ` · ${UI.esc(T(lg[0]).short)} 지목` : ''}</small></div>` : `<div class="cd-slot empty"><span class="cd-n">${i}픽</span><i>${t && t.g === g && L.length === i ? `${UI.esc(T(L[L.length - 1]).short)}의 지목 차례` : '—'}</i></div>`; }).join('')}
        ${mine ? '<div class="cd-mine">우리 그룹</div>' : ''}</div>`;
    };
    const head = before ? `${Fmt.dayLabel(D)}에 열립니다. 주장(전 시즌 1 · 2위)이 먼저 지목하고, 지목된 팀이 그 그룹의 다음 팀을 지목합니다.`
      : live ? (myTurn ? '<b class="cd-call">우리 차례입니다 — 다음 팀을 지목해 주세요</b>' : `${UI.esc(Sim.josa(T(t.by).short, '이', '가'))} 고르는 중…`)
      : d.done ? `드래프트가 끝났습니다${d.by === 'auto' ? ' (사무국이 마무리)' : ''}. 두 그룹은 서로 맞붙고, 승점이 많은 그룹이 승리 그룹이 됩니다.` : '드래프트 진행 중';
    const left = this.left(Y, d);
    el.innerHTML = `<div class="cr-page">
      ${Career.head(`${Y} LCK컵 그룹 드래프트`, head)}
      <div class="cd-board">${col('A', '바론 그룹')}${col('B', '장로 그룹')}</div>
      ${left.length ? `<div class="card"><div class="card-head"><h3>남은 팀 <small>${left.length}팀 · 전력순</small></h3></div>
        <div class="cd-left">${left.slice().sort((a, b) => this.pw(b) - this.pw(a)).map(id => { const rv = typeof Rivalry !== 'undefined' && Rivalry.of(my, id);
          return `<button class="cd-card ${myTurn ? '' : 'off'}" data-t="${id}" ${myTurn ? '' : 'disabled'}>${G.team(T(id), 'sm')}<b>${UI.esc(T(id).name)}</b><small>전력 ${this.pw(id).toFixed(1)} · 지난 시즌 ${rank(id)}위${rv ? ` · <em>⚔ ${UI.esc(rv.name)}</em>` : ''}</small>${myTurn ? '<span class="btn-primary btn-sm">지목</span>' : ''}</button>`; }).join('')}</div></div>` : ''}
      ${d.log.length ? `<div class="card"><div class="card-head"><h3>지목 기록</h3></div><ol class="cd-log">${d.log.map(([a, b, g]) => `<li>${G.team(T(a), 'xs')} <b>${UI.esc(T(a).short)}</b>${Sim.josa(T(a).short, '이', '가').slice(T(a).short.length)} ${G.team(T(b), 'xs')} <b>${UI.esc(T(b).short)}</b>${Sim.josa(T(b).short, '을', '를').slice(T(b).short.length)} 지목 <small>${g === 'A' ? '바론' : '장로'}</small></li>`).join('')}</ol></div>` : ''}
    </div>`;
    el.querySelectorAll('.cd-card:not(.off)').forEach(b => b.onclick = () => { this.pick(Y, d, b.dataset.t); UI.toast(`${Sim.josa(T(b.dataset.t).short, '을', '를')} 지목했습니다`, 1600); this.render(el); });
    // AI 차례는 한 팀씩 보여 준다
    clearTimeout(this._tm);
    if (live && t && !myTurn) this._tm = setTimeout(() => { if (!el.isConnected || Router.current() !== 'match-cupdraft') return; this.aiStep(Y, d); this.render(el); }, 1100);
    if (d.done && live === false && today === D) Nav.continueLabel();
  },

  // ---------- 예전 세이브 (cupV2 없음): 이전 방식 그대로 ----------
  legacyPick(Y, cap, left) { const w = left.map((id, i) => [id, (i + 1) * (.6 + G.rand((App.state.seed || '') + Y + cap + id, 'cd'))]); return w.sort((a, b) => b[1] - a[1])[0][0]; },
  legacyAuto(Y) { const s = this.seeds(Y), A = [s[0]], B = [s[1]], left = s.slice(2); for (let i = 0; left.length; i++) { const cap = i % 2 ? B[0] : A[0], pick = this.legacyPick(Y, cap, left); left.splice(left.indexOf(pick), 1); (i % 2 ? B : A).push(pick); } return { A, B }; },
  legacyGet(Y) {
    const S = this.st(); if (S[Y]) return S[Y];
    const r = this.legacyAuto(Y), d = { A: r.A, B: r.B, by: 'auto' };
    if (Y === Schedule.BASE + 1 || (typeof Season !== 'undefined' && Season.done && Season.done(`${Y - 1}:lck-po`))) S[Y] = d;
    return d;
  },
  legacyDaily(today) {
    if (App.state.unemployed || !Roster.team()) return;
    const Y = Schedule.season(), e = this.ev(Y), s = this.seeds(Y); if (!e || !(s.indexOf(App.state.teamId) < 2 && Roster.team().league === 'LCK') || today >= e.pub) return;
    const d = this.legacyGet(Y);
    if (d.by !== 'user' && Engine.once('cupdraft:' + Y)) Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${Y} LCK컵 그룹 드래프트 (${Fmt.dayLabel(e.pub)}까지)`, priority: 'todo', link: 'match-cupdraft',
      body: `지난 시즌 성적으로 우리 팀이 LCK컵 그룹 주장이 됐습니다.\n\n상대 주장과 번갈아 나머지 팀을 우리 그룹으로 데려옵니다. 두 그룹은 서로 맞붙습니다. ${Fmt.dayLabel(e.pub)} 일정 발표 전까지 정하지 않으면 사무국이 대신 정합니다.` });
  },
  legacyRender(el) {
    const Y = Schedule.season(), T = id => Schedule.team(id), d = this.legacyGet(Y);
    el.innerHTML = `<div class="cr-page">${Career.head(`${Y} LCK컵 그룹`, '이 세이브는 예전 방식의 그룹 배정을 씁니다. 새 드래프트는 새 커리어부터 적용됩니다.')}<div class="cd-board">${[['A', '바론 그룹'], ['B', '장로 그룹']].map(([g, n]) => `<div class="card cd-group"><div class="card-head"><h3>${n}</h3></div>${d[g].map(id => `<div class="cd-slot">${G.team(T(id), 'xs')}<b>${UI.esc(T(id).name)}</b></div>`).join('')}</div>`).join('')}</div></div>`;
  },
};
Views['match-cupdraft'] = el => CupDraft.render(el);
Engine.on(today => { if (App.state.teamId && Schedule.events && Schedule.tpl) return CupDraft.daily(today); });
