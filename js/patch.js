// 패치 (0.5.0 개편)
//   달력: 스토브리그 대규모 프리시즌 패치 · 1월 7일부터 2주마다. 국제대회(퍼스트 스탠드 · MSI · EWC)는 1주 전부터 끝날 때까지 패치 없음.
//         월즈는 시작 4주 전 '월즈 패치'가 마지막 — 그 뒤로 월즈가 끝날 때까지 고정
//   예고: 패치 1주 전에 내용이 정해지고 뉴스로 나온다 ([패치 예고]) → 감독이 미리 대비할 수 있다
//   수치: 바뀌는 챔피언마다 실제 스킬 피해(data/skill-dmg.json) · 기본 스탯(data/champ-base.json)을 바꾼다 (예: Q 피해량 80/120/160 → 70/110/150).
//         바뀐 값은 경기 엔진이 그대로 쓴다 (CStats 덮어쓰기). 프리시즌 패치 때 지난 조정을 절반씩 되돌린다
//   대상: 이번 시즌 공식 경기 픽 · 밴(js/meta2.js 기록) 상위는 너프, 프로권 중하위권은 버프, 가끔 좋은 챔피언을 더 좋게.
//         몇 주째 판을 지배한 숨은 카드(js/meta2.js)는 대폭 너프
//   adj[챔피언] (-4~+4): 패치의 큰 방향. 엔진 수행력(Patch.pow) · 메타 목표치(Meta2.target)에 쓴다
const Patch = {
  st() { const s = (App.state.patch ||= { list: [], adj: {} }); s.adj ||= {}; s.data ||= {}; s.list ||= []; return s; },
  adj(c) { return this.st().adj[c] || 0; },
  // 경기 엔진이 쓰는 챔피언 강도 (패치 방향 + 숨은 카드)
  pow(c, role) { return this.adj(c) + (typeof Meta2 !== 'undefined' ? Meta2.sleepPow(c, role) : 0); },
  label(Y, n) { return `${Y % 100}.${n}`; },
  cur() { const p = this.st().list.at(-1); return p ? p.v : `${Schedule.season() % 100}.0`; },
  R(k) { return G.rand((App.state.seed || '') + ':patch:' + k, 'pt'); },

  // ---------- 달력 ----------
  intl(Y) { return Schedule.events.filter(e => e.year === Y && e.league === 'INTL'); },
  worlds(Y) { return this.intl(Y).find(e => e.base === 'worlds'); },
  // 이 날 국제대회 고정 기간인가 (그 대회)
  locked(d) { return Schedule.events.find(e => e.league === 'INTL' && e.base !== 'worlds' && d >= Store.addDays(e.start, -7) && d <= e.end) || null; },
  plan(Y) {
    const c = (this._cal ||= {}), key = Y + ':' + Schedule.events.length; if (c[key]) return c[key];   // 다음 해 일정이 나중에 생기면 다시 계산 (예전: 일정이 생기기 전 달력이 굳어 3년 차부터 프리시즌 패치 · 월즈 고정이 빠졌다)
    const out = [], stove = Schedule.events.find(e => e.kind === 'stove' && e.year === Y), W = this.worlds(Y), last = W ? Store.addDays(W.start, -28) : `${Y}-09-25`;
    if (stove) out.push({ date: Store.addDays(stove.start, 21), big: true });
    for (let d = `${Y}-01-07`; d <= last; d = Store.addDays(d, 14)) if (!this.locked(d)) out.push({ date: d });
    const lastI = out.map(x => x.date).filter(d => d <= last).length - 1; if (lastI > 0) out[lastI].worlds = true;
    return (c[key] = out);
  },
  nextDate(today) { for (const Y of [Schedule.season(), Schedule.season() + 1]) { const n = this.plan(Y).find(x => x.date > today); if (n) return { ...n, Y }; } return null; },
  state(today = Clock.today()) {
    const W = this.worlds(Schedule.season()), lk = this.locked(today), nx = this.nextDate(today), lastP = this.st().list.at(-1);
    const wLock = W && today <= W.end && lastP && lastP.worlds;
    return { lock: lk, wLock: wLock ? W : null, next: nx, days: nx ? Fmt.daysBetween(today, nx.date) : null };
  },

  // ---------- 수치 ----------
  // 스킬 · 스탯 하나를 골라 pct만큼 바꾼다 (값은 보기 좋게 반올림)
  STAT: { ad: ['기본 공격력', .028, 1], hp: ['기본 체력', .022, 5], arm: ['기본 방어력', .045, 1], adL: ['레벨당 공격력', .05, .1], hpL: ['레벨당 체력', .05, 1], mr: ['기본 마법 저항력', .045, 1] },
  nice(v, step) { return Math.round(v / step) * step; },
  stepOf(v) { return v >= 200 ? 10 : v >= 40 ? 5 : v >= 10 ? 1 : .5; },
  fmt(v) { return Array.isArray(v) ? v.map(x => +x.toFixed(1)).join('/') : String(+(+v).toFixed(1)); },
  orig(c, f) { const O = CStats._o || {}; if (f.length === 1) { const d = ((CStats.dmg || {})[c] || {})[f]; return ((O.d || {})[c] || {})[f] || (d ? (Array.isArray(d.b) ? d.b.slice() : d.b) : null); } const b = (CStats.base || {})[c]; return (((O.b || {})[c] || {})[f]) ?? (b ? b[f] : null); },
  // 바뀔 줄 만들기: d(강도 단위)를 실제 수치로
  lines(c, d, R, n = 1) {
    const ch = Champions.byId[c] || {}, sk = Object.keys((CStats.dmg || {})[c] || {}).filter(k => { const x = CStats.dmg[c][k]; return x && x.b && (Array.isArray(x.b) ? x.b.some(v => v > 0) : x.b > 0); });
    const S = this.st(), cur = S.data[c] || {}, used = new Set(), out = [];
    for (let i = 0; i < n; i++) {
      let f;
      if (sk.length && R('k' + i) < .7) f = sk.filter(k => !used.has(k))[Math.floor(R('kk' + i) * sk.length)] || sk[0];
      else { const st = Object.keys(this.STAT).filter(k => !used.has(k) && this.orig(c, k) != null); f = st[Math.floor(R('st' + i) * st.length)]; }
      if (!f || used.has(f)) continue; used.add(f);
      const o = this.orig(c, f); if (o == null) continue;
      const k = f.length === 1 ? .045 : this.STAT[f][1], p0 = cur[f] || 0, p1 = Math.max(-.35, Math.min(.35, p0 + d / n * k * (1.6 + R('m' + i) * .8) / 2));
      const show = (p) => Array.isArray(o) ? o.map(v => this.nice(v * (1 + p), this.stepOf(v))) : this.nice(o * (1 + p), f.length === 1 ? this.stepOf(o) : this.STAT[f][2]);
      let from = show(p0), to = show(p1);
      if (this.fmt(from) === this.fmt(to)) { const st = Array.isArray(o) ? null : (f.length === 1 ? this.stepOf(o) : this.STAT[f][2]); to = Array.isArray(o) ? from.map((v, j) => v + Math.sign(d) * this.stepOf(o[j])) : from + Math.sign(d) * st; }
      const pct = Array.isArray(o) ? to.reduce((a, v, j) => a + (o[j] ? v / o[j] - 1 : 0), 0) / to.length : to / o - 1;
      const sp = f.length === 1 ? ((ch.spells || []).find(s => s.key === f) || {}).name : null;
      out.push({ f, pct, from, to, txt: f.length === 1 ? `${f} - ${(sp || f).split('/')[0].trim()}: 피해량 ${this.fmt(from)} → ${this.fmt(to)}` : `${this.STAT[f][0]}: ${this.fmt(from)} → ${this.fmt(to)}` });
    }
    return out;
  },
  // 저장된 수치를 엔진 데이터(CStats)에 덮어쓴다. 원본은 CStats._o에 한 번만 보관
  overlay() {
    if (typeof CStats === 'undefined' || !CStats.base || !Object.keys(CStats.base).length) return;
    const O = (CStats._o ||= { b: {}, d: {} }), S = this.st();
    Object.entries(O.b).forEach(([c, o]) => { if (CStats.base[c]) Object.assign(CStats.base[c], o); });
    Object.entries(O.d).forEach(([c, m]) => Object.entries(m).forEach(([k, v]) => { const x = ((CStats.dmg || {})[c] || {})[k]; if (x) x.b = Array.isArray(v) ? v.slice() : v; }));
    Object.entries(S.data).forEach(([c, m]) => Object.entries(m).forEach(([f, p]) => {
      if (f.length === 1) { const x = ((CStats.dmg || {})[c] || {})[f]; if (!x) return; ((O.d[c] ||= {})[f]) ??= Array.isArray(x.b) ? x.b.slice() : x.b; const o = O.d[c][f]; x.b = Array.isArray(o) ? o.map(v => v * (1 + p)) : o * (1 + p); }
      else { const b = CStats.base[c]; if (!b || b[f] == null) return; ((O.b[c] ||= {})[f]) ??= b[f]; b[f] = O.b[c][f] * (1 + p); }
    }));
  },

  // ---------- 패치 내용 정하기 (예고 때) ----------
  presence() { return typeof Meta2 !== 'undefined' ? Meta2.presence() : {}; },
  // 패치 한 줄 설명: 그 챔피언의 주 포지션(숨은 카드면 그 포지션) · 바뀐 수치 종류에 맞춘다 (예전: 포지션 상관없이 무작위 — 정글 바이에 '라인전 부담')
  NOTE_UP: ['교전 능력을 끌어올립니다', '라인전 부담을 덜어 줍니다', '중반 이후 존재감을 살립니다'],

  NOTE_ROLE: {
    up: { TOP: ['라인전 부담을 덜어 줍니다', '스플릿 푸시 위협을 살립니다', '한타에서 버티는 힘을 높입니다'],
      JGL: ['초반 정글링 속도를 높입니다', '갱킹 위협을 살립니다', '오브젝트 싸움에서 힘을 실어 줍니다'],
      MID: ['라인전 부담을 덜어 줍니다', '로밍 영향력을 살립니다', '한타 영향력을 높입니다'],
      BOT: ['라인전 부담을 덜어 줍니다', '후반 화력을 살립니다', '교전 지속 피해를 높입니다'],
      SUP: ['봇 2:2 주도권을 높입니다', '교전 개시 능력을 살립니다', '아군 보호 능력을 높입니다'] },
    dn: { TOP: ['라인전에서 지나치게 강합니다', '혼자서 게임을 너무 쉽게 풀어 갑니다', '프로 무대에서 지나치게 자주 등장합니다'],
      JGL: ['초반 갱킹 압박이 지나치게 강합니다', '정글 장악력을 낮춥니다', '오브젝트 싸움에서 지나치게 강합니다'],
      MID: ['라인전에서 지나치게 강합니다', '로밍 압박이 지나치게 강합니다', '너무 안정적인 성능을 낮춥니다'],
      BOT: ['라인전에서 지나치게 강합니다', '후반 화력이 지나치게 강합니다', '너무 안정적인 성능을 낮춥니다'],
      SUP: ['봇 주도권이 지나치게 강합니다', '교전 개시가 지나치게 쉽습니다', '프로 무대에서 지나치게 자주 등장합니다'] },
  },
  roleOf(x) { if (x.sleeper) return x.sleeper; const sh = Draft.share(x.c); return Object.entries(sh).sort((a, b) => b[1] - a[1])[0]?.[0] || ((Champions.byId[x.c] || {}).positions || [])[0] || 'MID'; },
  noteFor(x, r) {
    const up = x.d > 0, f = (x.lines || []).map(l => l.f), tank = f.length && f.every(k => ['hp', 'arm', 'mr', 'hpL'].includes(k)), late = f.length && f.every(k => ['adL', 'hpL'].includes(k));
    if (x.sleeper) return `${G.ROLE_KO[x.sleeper]} 기용을 겨냥한 대폭 하향입니다`;
    if (tank) return up ? '생존력을 높입니다' : '초반 생존력을 낮춥니다';
    if (late) return up ? '성장 이후 힘을 살립니다' : '후반 성장 폭을 줄입니다';
    const L = this.NOTE_ROLE[up ? 'up' : 'dn'][this.roleOf(x)] || (up ? this.NOTE_UP : this.NOTE_DN);
    return L[Math.floor(r * L.length)];
  },
  // 예전 세이브의 무작위 설명은 보여 줄 때 다시 맞춘다
  noteOf(x) { return !x.note || this.NOTE_UP.includes(x.note) || this.NOTE_DN.includes(x.note) ? this.noteFor(x, G.rand(x.c + (x.lines || []).length, 'nt')) : x.note; },
  NOTE_DN: ['너무 안정적인 성능을 낮춥니다', '초반 압박이 지나치게 강합니다', '프로 무대에서 지나치게 자주 등장합니다'],
  make(date, big, worlds) {
    const S = this.st(), Y = Schedule.season(), n = S.list.filter(p => p.y === Y).length + 1, v = this.label(Y, n), R = k => this.R(v + ':' + k);
    const pres = this.presence(), ranked = Object.entries(pres).filter(([, x]) => x > .01).sort((a, b) => b[1] - a[1]);
    const hot = new Set(typeof Meta2 !== 'undefined' ? Meta2.live().filter(x => x.stage !== 'hidden').map(x => x.c) : []);   // 퍼지고 있는 숨은 카드는 버프하지 않는다
    const changes = [], has = c => changes.some(x => x.c === c) || hot.has(c);
    // 숨은 카드 대폭 너프: 4주 넘게 판을 지배했으면
    (typeof Meta2 !== 'undefined' ? Meta2.nerfDue(date) : []).forEach(x => { changes.push({ c: x.c, d: -3.5, big: true, sleeper: x.role, note: `${G.ROLE_KO[x.role]} 기용을 겨냥한 대폭 하향입니다` }); });
    const last = (S.list.at(-1) || { changes: [] }).changes.filter(x => x.d < 0).map(x => x.c);
    ranked.slice(0, big ? 7 : 4).forEach(([c, p]) => { if (has(c) || R('n' + c) > .78 - (p > .45 ? .3 : 0) + (last.includes(c) ? .25 : 0)) return; changes.push({ c, d: -Math.min(2.5, Math.round((.6 + p * 2.2 + R('s' + c)) * 10) / 10) }); });
    // 상향: 포지션별로 (프리시즌 5개 포지션 모두 · 평소 3개 포지션). 그 포지션 존재감 5위 아래에서 고르고, 35%는 거의 안 쓰이는 하위권에서 (돌고 도는 메타)
    const roles = G.ROLES.map(r => [r, R('rl' + r)]).sort((a, b) => a[1] - b[1]).map(x => x[0]).slice(0, big ? 5 : 3);
    roles.forEach(r => {
      const L = Champions.list.filter(ch => (Draft.share(ch.id)[r] || 0) >= .15).map(ch => [ch.id, pres[ch.id] || 0]).sort((a, b) => b[1] - a[1]).slice(5).filter(([c]) => !has(c)); if (!L.length) return;
      const deep = R('dp' + r) < .35, half = Math.floor(L.length / 2), pool = deep ? L.slice(half) : L.slice(0, Math.max(1, half));
      const [c] = pool[Math.floor(R('b' + r) * pool.length)];
      changes.push({ c, d: Math.round(((deep ? 1.3 : .6) + R('bs' + c) * 1.2) * 10) / 10 });
    });
    if (R('god') < .18) { const L = Champions.list.map(ch => [ch.id, pres[ch.id] || 0]).filter(([c]) => !has(c)).sort((a, b) => b[1] - a[1]).slice(10), [c] = L[Math.floor(R('gi') * L.length)] || []; if (c) changes.push({ c, d: 2.2, big: true }); }   // 가끔 하나는 크게 (어느 순위든)
    changes.forEach(x => { x.lines = this.lines(x.c, x.d, k => R(x.c + k), x.big ? 2 : Math.abs(x.d) >= 1.6 ? 2 : 1); x.note ||= this.noteFor(x, R('nt' + x.c)); });
    return { v, y: Y, date, big: !!big, worlds: !!worlds, changes: changes.filter(x => x.lines.length) };
  },
  // ---------- 적용 ----------
  apply(P) {
    const S = this.st();
    if (typeof Meta2 !== 'undefined') Meta2.snapshot();   // 지난 패치 대비 등급 변화용
    if (P.big && typeof Meta2 !== 'undefined') Meta2.rebase(P.y);   // 시즌 기본 메타 갱신
    if (P.big) { Object.keys(S.adj).forEach(c => { S.adj[c] = Math.round(S.adj[c] * .5 * 10) / 10; if (Math.abs(S.adj[c]) < .2) delete S.adj[c]; }); Object.values(S.data).forEach(m => Object.keys(m).forEach(f => { m[f] *= .5; })); }   // 프리시즌: 지난 조정을 절반 되돌린다
    P.changes.forEach(x => {
      S.adj[x.c] = Math.max(-4, Math.min(4, (S.adj[x.c] || 0) + x.d));
      x.lines.forEach(l => { (S.data[x.c] ||= {})[l.f] = l.pct; });
      if (x.sleeper && typeof Meta2 !== 'undefined') Meta2.nerfed(x.c, x.sleeper, P.date);
    });
    S.list.push(P); if (S.list.length > 60) S.list.splice(0, S.list.length - 60);
    this.overlay();
    if (Draft) { Draft._meta = null; Draft._tier = null; }
    const nm = c => Champions.byId[c].name, up = P.changes.filter(x => x.d > 0), dn = P.changes.filter(x => x.d < 0);
    Market.post(`[패치] ${P.v} ${P.big ? '프리시즌 대규모 ' : P.worlds ? '월즈 ' : ''}패치 적용 — ${dn.slice(0, 3).map(x => nm(x.c)).join('·')}${dn.length ? ' 너프' : ''}${up.length ? `, ${up.slice(0, 3).map(x => nm(x.c)).join('·')} 버프` : ''}`,
      `패치 ${Sim.josa(P.v, '이', '가')} 적용됐습니다.${P.worlds ? ' 월드 챔피언십은 이 패치로 치러집니다.' : ''} 메타가 자리 잡기까지는 1~2주가 걸릴 전망입니다. ${P.changes.map(x => `${nm(x.c)} ${x.d > 0 ? '▲' : '▼'} ${x.lines.map(l => l.txt).join(', ')}`).join(' / ')}`, null);
    const t = Roster.team(); if (!t || App.state.unemployed) return;
    const tips = up.map(x => { const ch = Champions.byId[x.c], r = (ch.positions || [])[0], p = t.players.find(q => q.role === r && !q.sub); if (!p) return null; const e = Mastery.pool(p.id).find(q => q.c === x.c); return (!e || e.m < 12) ? { p: p.name, c: ch.name } : null; }).filter(Boolean);
    if (tips.length) Inbox.push({ from: { name: '코칭스태프', role: 'coach' }, subject: `패치 ${P.v} — 연습이 필요한 챔피언`, link: 'training-individual', body: `이번 패치로 ${Sim.josa(tips.map(x => x.c).join(', '), '이', '가')} 좋아졌는데, ${tips.map(x => `${x.p}의 ${x.c}`).join(', ')} 숙련도가 아직 낮습니다.\n\n개인 훈련에서 연습 챔피언으로 지정하는 걸 추천합니다.` });
  },
  preview(P) {
    const nm = c => Champions.byId[c].name, up = P.changes.filter(x => x.d > 0), dn = P.changes.filter(x => x.d < 0), sl = P.changes.filter(x => x.sleeper);
    Market.post(`[패치 예고] ${P.v} — ${sl.length ? `${sl.map(x => `${G.ROLE_KO[x.sleeper]} ${nm(x.c)}`).join('·')} 대폭 너프, ` : ''}${dn.filter(x => !x.sleeper).slice(0, 2).map(x => nm(x.c)).join('·')}${dn.filter(x => !x.sleeper).length ? ' 너프' : ''}${up.length ? `${dn.length ? ', ' : ''}${up.slice(0, 2).map(x => nm(x.c)).join('·')} 버프` : ''} 예정`,
      `다음 주 ${Fmt.dayLabel(P.date)} 적용될 패치 ${P.v} 내용이 공개됐습니다.${P.worlds ? ' 이 패치가 월드 챔피언십 패치가 됩니다.' : ''} ${P.changes.map(x => `${nm(x.c)} ${x.d > 0 ? '▲' : '▼'} ${x.lines.map(l => l.txt).join(', ')}`).join(' / ')}`, null);
    const t = Roster.team(); if (!t || App.state.unemployed) return;
    const hit = dn.map(x => { const p = t.players.find(q => !q.sub && (Mastery.pool(q.id).find(e => e.c === x.c) || {}).m >= 14); return p ? `${p.name}의 ${nm(x.c)}` : null; }).filter(Boolean);
    if (hit.length) Inbox.push({ from: { name: '분석관', role: 'coach' }, subject: `패치 ${P.v} 예고 — 우리 팀 영향`, link: 'match-meta', body: `다음 주 패치에서 ${hit.join(', ')}이(가) 하향됩니다.\n\n대체 챔피언 연습을 미리 시작하는 게 좋겠습니다.` });
  },
  daily(today) {
    const S = this.st(), Y = Schedule.season();
    if (S.list.some(p => p.date === today)) return;
    const days = [...this.plan(Y), ...this.plan(Y + 1)];
    // 1주 전 예고
    const soon = days.find(x => x.date === Store.addDays(today, 7));
    if (soon && !(S.next && S.next.date === soon.date)) { S.next = this.make(soon.date, soon.big, soon.worlds); if (S.next.changes.length) this.preview(S.next); }
    // 적용
    const now = days.find(x => x.date === today);
    if (now) { const P = S.next && S.next.date === today ? S.next : this.make(today, now.big, now.worlds); S.next = null; if (P.changes.length) this.apply(P); }
    // 국제대회 패치 안내 (대회 1주 전)
    Schedule.events.filter(e => e.league === 'INTL' && e.start === Store.addDays(today, 7)).forEach(e => { if (Engine.once('ptIntl:' + e.id)) Market.post(`[국제] ${e.name}, 패치 ${this.cur()}로 진행`, `${e.name}${e.base === 'worlds' ? '' : '는 대회가 끝날 때까지'} 패치 ${this.cur()}로 치러집니다. 대회 기간에는 새 패치가 적용되지 않습니다.`, null); });
  },
  // 메타 화면 패치 노트 (예전 호출 호환)
  notes() { return ''; },
};
Engine.on(today => { if (App.state.teamId && Champions.list && Schedule.events) { try { Patch.daily(today); } catch (e) { console.warn('[patch]', e); } } });
// 엔진 데이터가 읽히면 · 경기가 시작될 때 패치 수치를 덮어쓴다
(() => {
  if (typeof CStats !== 'undefined') { const l0 = CStats.load.bind(CStats); CStats.load = function () { return l0().then(r => { try { Patch.overlay(); } catch (e) { console.warn('[patch]', e); } return r; }); }; }
  if (typeof Sim !== 'undefined') { const c0 = Sim.create.bind(Sim); Sim.create = function (...a) { try { Patch.overlay(); } catch (e) { console.warn('[patch]', e); } return c0(...a); }; }
})();
