// @ts-nocheck
// 메타 변화 (3.0.0 7단계): 옛 js/meta2.js
//   그대로 감싸는 것: Draft.share · metaNow · metaMap (밴픽 모듈 쪽 정리 때) · Season.recordSeries의 메타 기록 (라커룸 · 뉴스 · 활동 기록과 같은 사슬이라 10단계에서 함께)
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
let $: any = {};
export const ENV = ['App', 'Champions', 'Clock', 'Coach', 'Draft', 'Engine', 'Fmt', 'G', 'Inbox', 'Market', 'Mastery', 'Patch', 'Player', 'Roster', 'Schedule', 'Season', 'Stats'] as const;
export function link(env) { $ = env; }

// ---------- js/meta2.js ----------
export const Meta2 = {
  st() { const s = ($.App.state.meta2 ||= {}); s.cons ||= {}; s.know ||= {}; s.rec ||= {}; s.n ||= {}; s.sleep ||= []; s.snap ||= {}; s.base ||= null; return s; },
  my() { return $.Roster.team(); },
  key(c, r) { return c + '@' + r; },
  // 기본 메타: 처음엔 2026 프로 + 솔랭 픽밴률. 시즌이 끝날 때마다(프리시즌 대규모 패치) 지난 기본값 50% + 그 시즌 실제 공식전 픽밴률 50%로 바뀐다
  //   → 한 해 지배한 챔피언은 다음 해에도 강하게 시작하지만, 안 쓰이면 점점 내려온다 (2026 메타에 영원히 묶이지 않게)
  base(c) { const b = this.st().base; return b && c in b ? b[c] : $.Draft.blend($.Stats.name(c)); },
  // 실제 강도: 기본값 × 패치 보정 + 상향 덧셈 (기본값이 0이어도 크게 상향되면 메타에 들어올 수 있다)
  target(c) { const a = $.Patch.adj(c); return Math.min(.9, this.base(c) * Math.exp(a * .3) + Math.max(0, a) * .025); },
  // 지난 시즌 실제 픽밴률 (모든 리그 · 국제전 합산)
  seasonPresence(Y) {
    const s = this.st(), y = String(Y % 100), pb = {}; let games = 0;
    Object.entries(s.rec).filter(([v]) => v.split('.')[0] === y).forEach(([v, L]) => Object.entries(L).forEach(([lg, A]) => { games += (s.n[v] || {})[lg] || 0; Object.entries(A).forEach(([k, a]) => { if (k.startsWith('b|')) pb[k.slice(2)] = (pb[k.slice(2)] || 0) + a; else { const c = k.split('|')[0]; pb[c] = (pb[c] || 0) + a[0]; } }); }));
    return { games, pb };
  },
  rebase(Y) {
    const { games, pb } = this.seasonPresence(Y - 1); if (games < 300) return false;
    const s = this.st(), nb = {}; $.Champions.list.forEach(ch => { nb[ch.id] = Math.round((this.base(ch.id) * .5 + Math.min(1, (pb[ch.id] || 0) / games) * .5) * 1e4) / 1e4; });
    s.base = nb; (s.hist ||= []).push({ y: Y, games }); return true;
  },
  // 분석력 0~0.85
  iq(t) {
    if (!t) return .1;
    let v = ($.Coach.has(t, 'insight') ? .5 : .08) + Math.min(.15, Math.max(0, ((t.rep || 2) - 2) * .05));
    const m = $.App.state.manager; if (t.id === $.App.state.teamId && m && m.background && m.background.type === 'analyst') v += .3;
    return Math.min(.85, v);
  },
  seen(t, c) { const tg = this.target(c), cs = this.st().cons[c] ?? tg; return cs + (tg - cs) * this.iq(t); },
  // ---------- 숨은 카드 ----------
  live() { return this.st().sleep.filter(x => x.stage !== 'over'); },
  sl(c, r) { return this.st().sleep.find(x => x.c === c && x.role === r && x.stage !== 'over') || null; },
  sleepPow(c, r) { const x = r && this.sl(c, r); return !x ? 0 : x.stage === 'nerfed' ? -1 : x.pow; },
  keyTarget(x) { return x.stage === 'nerfed' ? .02 : .62; },
  knows(t, x) { return !!(t && (this.st().know[t.id] || {})[this.key(x.c, x.role)]); },
  seenKey(t, x) {
    const k = this.key(x.c, x.role), cs = this.st().cons[k] || 0, tg = this.keyTarget(x);
    if (this.knows(t, x) && x.stage !== 'nerfed') return Math.max(cs, tg * .85);
    return x.stage === 'hidden' ? 0 : cs + (tg - cs) * this.iq(t) * .5;
  },
  // 숨은 카드 후보: 포지션 데이터에는 있는데 프로에서 거의 안 쓰는 조합 → 없으면 그 포지션 비주류 챔피언
  spawn(date) {
    const s = this.st(), Y = $.Schedule.season(); if (s.sleep.filter(x => x.y === Y).length >= 2) return;
    const R = k => $.G.rand(($.App.state.seed || '') + ':slp:' + date + k, 'sl');
    const role = $.G.ROLES[Math.floor(R('r') * 5)], taken = new Set(s.sleep.map(x => x.c));
    const off = $.Champions.list.filter(ch => !taken.has(ch.id) && (ch.positions || []).includes(role) && ($.Draft.share(ch.id)[role] || 0) < .08 && this.base(ch.id) < .25);
    const low = $.Champions.list.filter(ch => !taken.has(ch.id) && ($.Draft.share(ch.id)[role] || 0) >= .15 && this.base(ch.id) < .03);
    const pool = off.length && R('p') < .7 ? off : low.length ? low : off; if (!pool.length) return;
    const ch = pool[Math.floor(R('c') * pool.length)];
    s.sleep.push({ c: ch.id, role, pow: Math.round((2.6 + R('w') * 1.2) * 10) / 10, stage: 'hidden', born: date, y: Y });
  },
  // 다음 패치에 대폭 너프할 숨은 카드
  nerfDue(date) { return this.live().filter(x => x.stage === 'dominant' && x.dom && $.Fmt.daysBetween(x.dom, date) >= 28); },
  nerfed(c, r, date) {
    const x = this.sl(c, r); if (!x) return; x.stage = 'nerfed'; x.nerf = date;
  },
  post(title, body) { $.Market.post(title, body, null); },
  tn(id) { const t = $.App.db.teams.find(x => x.id === id); return t ? t.short : id; },
  label(x) { return `${$.G.ROLE_KO[x.role]} ${$.Champions.byId[x.c].name}`; },
  weekly(today) {
    const s = this.st(), mine = this.my();
    this.live().filter(x => x.stage === 'hidden').forEach(x => {
      // 다른 팀 발견 (분석력 높은 팀일수록)
      if (!x.by && $.G.rand(($.App.state.seed || '') + today + x.c, 'sd') < .14) {
        const T = $.App.db.teams.filter(t => t.id !== $.App.state.teamId && ['LCK', 'LPL', 'LEC', 'LCS'].includes(t.league)), w = T.map(t => this.iq(t)), tot = w.reduce((a, b) => a + b, 0);
        let v = $.G.rand(($.App.state.seed || '') + today + x.c, 'sdt') * tot, pick = T[0]; for (let i = 0; i < T.length; i++) { v -= w[i]; if (v <= 0) { pick = T[i]; break; } }
        x.by = pick.id; (s.know[pick.id] ||= {})[this.key(x.c, x.role)] = 1;
      }
      // 우리 팀 발견: 분석력 + 스크림
      if (mine && !$.App.state.unemployed && !this.knows(mine, x) && $.G.rand(($.App.state.seed || '') + today + x.c, 'sme') < .03 + this.iq(mine) * .18) {
        (s.know[mine.id] ||= {})[this.key(x.c, x.role)] = 1; x.mine = today;
        $.Inbox.push({ from: { name: '분석관', role: 'coach' }, subject: `숨은 카드 발견 — ${this.label(x)}`, priority: 'todo', link: 'match-meta',
          body: `스크림에서 ${$.Champions.byId[x.c].name}를 ${$.G.ROLE_KO[x.role]}로 실험해 봤는데 생각보다 훨씬 좋았습니다.\n\n아직 다른 팀들은 모르는 카드일 수 있습니다. 공식전에서 먼저 꺼내면 상대가 밴하지 않을 겁니다. 다만 한 번 보여 주면 금방 퍼집니다.` });
      }
    });
  },
  daily(today) {
    const s = this.st();
    // 합의 메타는 실제 강도를 천천히 따라간다 (하루 약 5%)
    $.Champions.list.forEach(ch => { const tg = this.target(ch.id), c = s.cons[ch.id]; s.cons[ch.id] = c == null ? tg : Math.round((c + (tg - c) * .05) * 1e4) / 1e4; });
    this.live().forEach(x => {
      const k = this.key(x.c, x.role), tg = this.keyTarget(x), rate = { hidden: 0, emerged: .008, rising: .03, dominant: .05, nerfed: .09 }[x.stage] || 0, c = s.cons[k] || 0;
      s.cons[k] = Math.round((c + (tg - c) * rate) * 1e4) / 1e4;
      const nm = this.label(x);
      if (x.stage === 'emerged' && s.cons[k] >= .22) { x.stage = 'rising'; this.post(`[메타] '${nm}' 열풍 — 리그 곳곳에서 따라 한다`, `${this.tn(x.by || '')}${x.by ? '이(가) 처음 꺼낸 ' : ''}${nm}가 빠르게 퍼지고 있습니다. 승률이 높아 다른 팀들도 연구에 들어갔다는 소식입니다.`); }
      else if (x.stage === 'rising' && s.cons[k] >= .45) { x.stage = 'dominant'; x.dom = today; this.post(`[메타] ${nm}, 사실상 필밴 — 판을 지배하는 카드`, `${nm}가 밴픽의 중심이 됐습니다. 풀어 주면 가져가고, 가져가면 이긴다는 평가입니다. 너프 요구가 커지고 있습니다.`); }
      else if (x.stage === 'nerfed' && s.cons[k] < .08) { x.stage = 'over'; this.post(`[메타] ${nm}의 시대, 막을 내리다`, `대폭 하향 이후 ${nm}는 대회에서 자취를 감췄습니다. 한동안 판을 흔들었던 카드는 이렇게 역사 속으로 들어갑니다.`); }
      else if (x.stage === 'emerged' && x.seen && $.Fmt.daysBetween(x.seen, today) > 70) x.stage = 'over';   // 퍼지지 못하고 사라진 카드
      else if (x.stage === 'hidden' && $.Fmt.daysBetween(x.born, today) > 200) x.stage = 'over';
    });
    // 시즌 중 숨은 카드: 대규모 패치 때 하나, 4~7월 패치 때 가끔
    const P = $.Patch.st().list.at(-1);
    if (P && P.date === today) { if (P.big ? $.G.rand(($.App.state.seed || '') + today, 'spb') < .85 : (+today.slice(5, 7) >= 4 && +today.slice(5, 7) <= 7 && $.G.rand(($.App.state.seed || '') + today, 'spm') < .3)) this.spawn(today); }
    if ($.Fmt.daysBetween('2026-01-05', today) % 7 === 0) this.weekly(today);
  },
  // ---------- 기록 ----------
  roleMap() { const d = $.Clock.today(); if (this._rm && this._rm.d === d) return this._rm.m; const m = new Map(); $.Player.all().forEach(({ p }) => { if (p.role && p.role !== 'COACH') m.set(p.id, p.role); }); this._rm = { d, m }; return m; },
  record(id, series) {
    const m = $.Schedule.all.find(x => x.id === id); if (!m) return;
    const ev = $.Schedule.byEvent[m.event] || {}, lg = ev.league === 'INTL' ? 'INTL' : (m.league || ev.league || 'ETC'), big = ev.league === 'INTL' || ev.kind === 'playoffs';
    const s = this.st(), v = $.Patch.cur(), R = (s.rec[v] ||= {}), A = (R[lg] ||= {}), N = (s.n[v] ||= {}), rm = this.roleMap();
    series.games.filter(g => g.result).forEach(g => {
      N[lg] = (N[lg] || 0) + 1;
      const win = g.result.win, st = g.result.stats || [], teams = g.result.teams || {};
      const rows = st.length ? st.map((x, i) => ({ c: x[1], pid: x[0], k: i < 5 ? 'B' : 'R' })) : ['B', 'R'].flatMap(k => ((g.picks || {})[k] || []).map(x => ({ c: x.c, pid: x.pid, role: x.role, k })));
      rows.forEach(x => {
        if (!x.c) return; const role = x.role || rm.get(x.pid) || $.Patch.roleOf({ c: x.c }) || 'MID', key = x.c + '|' + role, won = teams[x.k] === win;
        const a = (A[key] ||= [0, 0]); a[0]++; if (won) a[1]++;
        const sx = this.sl(x.c, role);
        if (sx) {
          const kk = this.key(x.c, role);
          if (sx.stage === 'hidden') { sx.stage = 'emerged'; sx.seen = $.Clock.today(); sx.by ||= teams[x.k]; const tm = this.tn(teams[x.k]); this.post(`[메타] 깜짝 카드! ${tm}, ${this.label(sx)} 꺼내 들었다`, `${tm}이(가) ${ev.short || ev.name || '공식전'}에서 ${this.label(sx)}를 선보였습니다.${won ? ' 결과는 승리. 상대는 준비가 안 된 모습이었습니다.' : ' 이번에는 졌지만 가능성을 보였다는 평가입니다.'} 다른 팀들도 주목하고 있습니다.`); }
          if (sx.stage !== 'nerfed') s.cons[kk] = Math.min(.7, (s.cons[kk] || 0) + (won ? .045 : -.01) * (big ? 2 : 1));
          (s.know[teams[x.k]] ||= {})[kk] = 1;
        }
      });
      Object.values(g.bans || {}).flat().forEach(c => { if (c) A['b|' + c] = (A['b|' + c] || 0) + 1; });
    });
  },
  // 지난 패치 대비 등급 (패치 직전 우리 팀 등급)
  snapshot() { const s = this.st(); s.snap = { ...($.Draft.tierMap ? $.Draft.tierMap() : {}) }; },
  // 이번 시즌 존재감 (패치 AI 대상 고르기): 공식전 픽 + 밴률, 기록이 적으면 합의 메타
  presence() {
    const s = this.st(), Y = String($.Schedule.season() % 100), out = {}, pk = {}, bn = {}; let games = 0;
    Object.entries(s.rec).filter(([v]) => v.split('.')[0] === Y).forEach(([v, L]) => Object.entries(L).forEach(([lg, A]) => { games += (s.n[v] || {})[lg] || 0; Object.entries(A).forEach(([k, a]) => { if (k.startsWith('b|')) bn[k.slice(2)] = (bn[k.slice(2)] || 0) + a; else { const c = k.split('|')[0]; pk[c] = (pk[c] || 0) + a[0]; } }); }));
    $.Champions.list.forEach(ch => { const m = s.cons[ch.id] ?? this.target(ch.id), ing = games >= 40 ? Math.min(1, ((pk[ch.id] || 0) + (bn[ch.id] || 0)) / games) : null; out[ch.id] = ing == null ? m : ing * .6 + m * .4; });
    return out;
  },
  // 메타 화면 기록 표: 리그 · 기간
  table(lg, scope) {
    const s = this.st(), cur = $.Patch.cur(), Y = cur.split('.')[0], vs = scope === 'patch' ? [cur] : Object.keys(s.rec).filter(v => v.split('.')[0] === Y);
    const rows = {}, ban = {}; let games = 0;
    vs.forEach(v => Object.entries(s.rec[v] || {}).forEach(([l, A]) => { if (lg !== 'ALL' && l !== lg) return; games += (s.n[v] || {})[l] || 0;
      Object.entries(A).forEach(([k, a]) => { if (k.startsWith('b|')) { ban[k.slice(2)] = (ban[k.slice(2)] || 0) + a; return; } const [c, r] = k.split('|'); const x = (rows[c] ||= { c, p: 0, w: 0, roles: {} }); x.p += a[0]; x.w += a[1]; x.roles[r] = (x.roles[r] || 0) + a[0]; }); }));
    Object.keys(ban).forEach(c => { rows[c] ||= { c, p: 0, w: 0, roles: {} }; });
    return { games, list: Object.values(rows).map(x => ({ ...x, b: ban[x.c] || 0, role: Object.entries(x.roles).sort((a, b) => b[1] - a[1])[0]?.[0] || $.Patch.roleOf({ c: x.c }) }  /* 밴만 된 챔피언: 실제 프로 기록상 주 포지션 (럼블 = 탑) */)) };
  },
  // 떠오르는 픽: 이번 패치 픽률이 지난 패치의 1.8배 이상 (4픽 이상) · 퍼지는 숨은 카드
  rising() {
    const s = this.st(), L = $.Patch.st().list, cur = $.Patch.cur(), prev = L.length >= 2 ? L.at(-2).v : null, out = [];
    this.live().filter(x => ['emerged', 'rising', 'dominant'].includes(x.stage)).forEach(x => out.push({ c: x.c, role: x.role, why: { emerged: '깜짝 등장', rising: '빠르게 퍼지는 중', dominant: '필밴급' }[x.stage], hot: true }));
    if (prev) {
      const rate = v => { const n = Object.values(s.n[v] || {}).reduce((a, b) => a + b, 0) || 0, m = {}; Object.values(s.rec[v] || {}).forEach(A => Object.entries(A).forEach(([k, a]) => { if (!k.startsWith('b|')) { const c = k.split('|')[0]; m[c] = (m[c] || 0) + a[0]; } })); return { n, m }; };
      const A = rate(cur), B = rate(prev);
      if (A.n >= 15 && B.n) Object.entries(A.m).filter(([c, p]) => p >= 4 && p / A.n >= ((B.m[c] || 0) / B.n) * 1.8 && !out.some(x => x.c === c)).sort((a, b) => b[1] - a[1]).slice(0, 4).forEach(([c, p]) => out.push({ c, why: `픽률 ${Math.round(p / A.n * 100)}% (지난 패치 ${Math.round((B.m[c] || 0) / B.n * 100)}%)` }));
    }
    return out.slice(0, 6);
  },
  // ---------- 빠른 시뮬(다른 팀 경기) 밴픽: 팀 메타 인식으로 밴 5 · 픽, 챔피언 강도는 승부에 조금 ----------
  lightDraft(t1, t2, r, prev) {
    const L = [$.Draft.lineup(t1), $.Draft.lineup(t2)]; if (L.some(l => l.filter(Boolean).length < 5)) return null;
    const used = new Set(prev.flatMap(x => [...((x.picks || {}).B || []), ...((x.picks || {}).R || [])].map(p => p.c))), T = [t1, t2], bans = { B: [], R: [] }, picks = { B: [], R: [] };
    const pre = new Map();   // 팀별 후보 목록은 이 밴픽 안에서 바뀌지 않아 한 번만 만든다 (밴마다 다시 만들던 것 — 같은 순서 · 같은 값)
    const top = (t, k) => { let A = pre.get(t); if (!A) { const live = this.live().filter(x => this.seenKey(t, x) >= .3).map(x => [x.c, this.seenKey(t, x) + .2]); pre.set(t, A = [...live, ...$.Champions.list.map(ch => [ch.id, this.seen(t, ch.id)])]); } const L2 = A.filter(([c]) => !used.has(c) && !bans.B.includes(c) && !bans.R.includes(c)).sort((a, b) => b[1] - a[1]).slice(0, 12); return L2; };
    ['B', 'R'].forEach((k, i) => { for (let j = 0; j < 5; j++) { const L2 = top(T[i], k), c = L2.length ? $.Mastery.wpick(L2, r()) : null; if (c) bans[k].push(c); } });
    const out = new Set([...used, ...bans.B, ...bans.R]);
    ['B', 'R'].forEach((k, i) => L[i].forEach(p => {
      const t = T[i], sx = this.live().find(x => x.role === p.role && !out.has(x.c) && x.stage !== 'nerfed' && this.seenKey(t, x) >= .15);
      let c = null;
      if (sx && r() < Math.min(.7, this.seenKey(t, sx) * 1.2)) c = sx.c;
      if (!c && r() < .25) {   // 메타 챔피언을 따라 새로 꺼내기 (주력이 아니어도) — 이렇게 쓰인 판이 숙련도로 쌓인다
        const L2 = $.Champions.list.filter(ch => !out.has(ch.id) && ($.Draft.share(ch.id)[p.role] || 0) >= .15).map(ch => [ch.id, this.seen(t, ch.id)]).sort((a, b) => b[1] - a[1]).slice(0, 6);
        if (L2.length) c = $.Mastery.wpick(L2, r());
      }
      if (!c) {
        let mains = $.Mastery.mains ? $.Mastery.mains(p).filter(e => !out.has(e[0]) && $.Draft.fits(e[0], p.role)).map(([c2, w]) => [c2, w * (.4 + this.seen(t, c2) * 3)]) : [];
        if (!mains.length) mains = $.Champions.list.filter(ch => (ch.positions || []).includes(p.role) && !out.has(ch.id)).map(ch => [ch.id, this.seen(t, ch.id)]).sort((a, b) => b[1] - a[1]).slice(0, 12);
        c = mains.length ? $.Mastery.wpick(mains, r()) : null;
      }
      if (c) out.add(c); picks[k].push({ c, role: p.role });
    }));
    const pw = k => picks[k].reduce((a, x) => a + (x.c ? $.Patch.pow(x.c, x.role) : 0), 0);
    return { bans, picks, edge: (pw('B') - pw('R')) * .3 };
  },
  // 밴픽 AI (정밀 엔진 경기): 그 팀의 메타 인식. 열린 포지션의 숨은 카드는 알면 높게
  seenFor(S, k, c) {
    const t = $.Draft.side(S, k), open = $.Draft.openRoles(S, k); let v = this.seen(t, c);
    this.live().forEach(x => { if (x.c === c && open.includes(x.role)) v = Math.max(v, this.seenKey(t, x)); });
    return v;
  },
};

// js/meta2.js 자리
export function install1() {

// ---------- 연결 ----------
(() => {
  // 밴픽 데이터: 숨은 카드 포지션 열기 (공식전에 등장했거나 우리가 알면)
  const share0 = $.Draft.share.bind($.Draft);
  $.Draft.share = function (c) {
    const r = share0(c); if (!$.App.state || !$.App.state.meta2) return r;
    const add = Meta2.live().filter(x => x.c === c && x.stage !== 'nerfed' && (x.stage !== 'hidden' || Meta2.knows(Meta2.my(), x)));
    if (!add.length) return r; const o = { ...r }; add.forEach(x => { o[x.role] = Math.max(o[x.role] || 0, .4); }); return o;
  };
  // 메타 등급 · 화면: 우리 팀이 인식하는 메타 (예전: 14일 달력 무작위 흔들림)
  $.Draft.metaNow = function (c) { return Meta2.seen($.Roster.team(), c); };
  // 실제 강도 순위 (경기 엔진의 메타 보정 · 추천 값): 패치까지 반영
  $.Draft.metaMap = function () {
    const key = $.Clock.today() + ':' + $.Patch.st().list.length; if (this._meta && this._metaK === key) return this._meta;
    const ranked = $.Champions.list.map(ch => [ch.id, Meta2.target(ch.id)]).filter(([, g]) => g > 0).sort((a, b) => b[1] - a[1]);
    this._meta = {}; ranked.forEach(([c], i) => { this._meta[c] = Math.pow(1 - i / ranked.length, 1.6); }); this._metaK = key; return this._meta;
  };
  // 공식전 기록
  const rec0 = $.Season.recordSeries.bind($.Season);
  $.Season.recordSeries = function (id, series) { const had = !!this.st()[id]; const r = rec0(id, series); if (!had && this.st()[id]) { try { Meta2.record(id, series); } catch (e) { console.warn('[meta2]', e); } } return r; };
  $.Engine.on(today => { if ($.App.state.teamId && $.Champions.list && $.Schedule.events) { try { Meta2.daily(today); } catch (e) { console.warn('[meta2]', e); } } });
})();
}
