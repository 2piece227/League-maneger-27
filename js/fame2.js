// 명성 변화 (1.1.0): 구단 · 선수 명성이 성적 · 운영에 따라 오르내린다
//   예전: 명성은 데이터 값 그대로 고정이라, 월즈를 우승해도 · 몇 년을 꼴찌 해도 그대로였다
//   저장: App.state.fameT[팀] · App.state.fameP[선수] = 데이터 값에서 달라진 만큼(델타). 프랜차이즈(근속) 점수는 따로 계속 쌓인다
//   구단 명성이 바뀌면 별(t.rep)도 따라 바뀌어 감독 구인 · 선수 영입 · 스폰서 · 코치 시장 · 연봉 할인 등에 그대로 이어진다. 이사회 기대는 스토브리그마다 새 별로
//
//   오르내리는 이유
//   · 대회 성적: 기대(대회 전 명성 순위) 대비 실제 순위. 대회 무게 — 월즈 1 · MSI .7 · 퍼스트 스탠드 .45 · EWC .35 · 리그 결승 무대 .5 · 그 밖의 플레이오프 · LCK컵 .3 · 정규 시즌 .25
//       우승 · 준우승 보너스, 스위스 탈락처럼 기대보다 일찍 떨어지면 크게 감점
//   · 월즈 진출 실패: 리그에서 진출권 안이 기대되던 팀 (상위일수록 크게). MSI도 리그 1순위 팀이 못 가면 조금
//   · 두 시즌 연속 부진: 작게 한 번 더 (−1)
//   · 운영: 스타 영입(명성 80+ 선수 합류 +1, 90+ · 종목 스타 +2) · 스타 유출(85+ −0.5) · 1년에 감독 두 번 이상 교체(−1.5) · 재정 위기(매달 −0.7, 적자 −0.2)
//   · 해마다 스토브리그: 델타가 10%씩 원래 값으로 돌아간다 (꾸준히 잘해야 유지)
//   · 선수: 수상(월즈 우승 +5 · 국제대회 +3 · 리그 +2 · 파이널 MVP +4 · 올프로 +3/+2/+1 · 올해의 선수 +5 · 신인상 +3) · 주전으로 뛴 대회 성적(팀 변화의 50%, 한 해 −6 ~ +8)
//       시즌 중(5월 · 9월) 계속 쉰 선수: FA −3 · 2군 · 후보 −2 (명성 30 이상)
//   큰 변화(칭호가 바뀜)는 소식(뉴스)으로, 우리 구단은 사무국 메시지로도 알린다
const FameDyn = {
  W: { worlds: 1, msi: .7, 'first-stand': .45, ewc: .35, 'lck-po': .5, 'lpl-gf': .5, 'lec-summerpo': .5, 'lcs-summerpo': .5, kespa: .1 },
  SLOTS: { LCK: 4, LPL: 4, LEC: 3, LCS: 3 },
  AWARD: { worlds: 5, intl: 3, league: 2, fmvp: 4, ap1: 3, ap2: 2, ap3: 1, mvp: 5, roty: 3 },
  on() { return !!(App.state && App.state.teamId && App.db && App.db.teams && !(typeof Fantasy !== 'undefined' && Fantasy.on && Fantasy.on())); },
  st() { const s = (App.state.fameS ||= {}); s.ev ||= {}; s.yr ||= {}; s.head ||= {}; s.at ||= {}; s.crisis ||= {}; App.state.fameT ||= {}; App.state.fameP ||= {}; return s; },
  clamp(v) { return Math.max(0, Math.min(100, v)); },
  // 위로 갈수록 오르기 어렵다 (명성 90 → 40%, 75 이하 그대로)
  up(f, d) { return d > 0 ? d * Math.max(.35, Math.min(1, (102 - f) / 27)) : d; },
  // 1.1.0 새 커리어(fameV2) 구단 명성: 중간대(70 아래)는 빠르게 오르내리고, 꼭대기로 갈수록 오르기도 · 내려가기도 어렵다 (관성)
  //   오를 때: 70 → 100%, 80 → 73%, 90 → 47%, 95 → 33%  ·  내려갈 때: 70 → 100%, 85 → 58%, 90 → 44%, 95 이상 → 30%
  //   한 해에 오를 수 있는 건 +15까지 (한 시즌 골든로드로 하위권 팀이 바로 '세계적인 명문'이 되지 않게),
  //   명성 85 이상에서 한 해에 떨어지는 건 −6까지 (T1 · 젠지 같은 명문이 몇 년 부진했다고 '리그 강호'로 확 내려앉지 않게)
  //   (디스코드 피드백 2026-12-08)
  upT(t, f, d) {
    if (!(App.state && App.state.fameV2)) return this.up(f, d);
    const Y = Clock.today().slice(0, 4), got = ((this.st().yr[t.id] || {})[Y]) || 0;
    if (d > 0) { const v = d * Math.max(.2, Math.min(1, 1 - (f - 70) / 37.5)); return Math.max(0, Math.min(v, 15 - got)); }
    const v = d * Math.max(.3, Math.min(1, 1 - (f - 70) / 36));
    return f >= 85 ? Math.min(0, Math.max(v, -6 - Math.min(0, got))) : v;
  },

  // 소식 제목: 칭호 이름을 그대로 쓰지 않고 기사처럼 (경계 → 문구 후보)
  HEAD: {
    up: { 95: ['이제는 \'명가\'라 불러도 된다', '세계가 아는 이름이 됐다'].map(h => '{t}, ' + h),
      85: ['{t}, 국제무대 단골손님으로 자리매김', '{t}, \'국제전에서도 통하는 팀\' 입증'],
      70: ['{t}, 리그 상위권 터줏대감으로', '{t}, 이제 \'언더독\' 아니다'],
      55: ['{t}, 하위권 꼬리표 뗐다', '{t}, 다시 모여드는 팬심'] },
    down: { 95: ['{t}, 흔들리는 왕좌… 명가 이름값에 금', '{t}, 명가의 자존심에 상처'],
      85: ['{t}, 국제무대 존재감 옅어져', '{t}, \'세계적 강호\' 타이틀 위태'],
      70: ['{t}, 강호 이미지 \'흔들\'', '{t}, 상위권 단골은 옛말?'],
      55: ['{t}, 하위권 추락… 팬심 이탈 우려', '{t}, 긴 암흑기 들어서나'] },
    pUp: { 90: ['세계 정상급 스타 반열에', '이제 세계가 아는 이름'], 75: ['국제무대가 주목하는 이름으로', '리그 밖에서도 통하는 스타로'] },
    pDown: { 90: ['슈퍼스타 아우라 옅어져', '\'월드클래스\' 평가 흔들'], 75: ['존재감 \'주춤\'', '스포트라이트에서 한 발 물러나'] },
  },
  // 소식 올리기: 커뮤니티 반응 종류(fk)를 붙인다 (js/community.js)
  post(title, body, pid, fk) { Market.post(title, body, pid); const n = Market.news()[0]; if (n && n.title === title) n.fk = fk; },

  // ---------- 구단 ----------
  team(t, d, why) {
    if (!t || !d) return 0;
    const T = App.state.fameT, f0 = Fame.team(t), dd = this.upT(t, f0, d); if (!dd) return 0;
    T[t.id] = Math.round(((T[t.id] || 0) + dd) * 100) / 100;
    const f1 = Fame.team(t);
    const y = this.st().yr; ((y[t.id] ||= {})[Clock.today().slice(0, 4)] = ((y[t.id] || {})[Clock.today().slice(0, 4)] || 0) + dd);
    this.sync(t);
    this.newsTeam(t, f0, f1, why);
    return dd;
  },
  newsTeam(t, f0, f1, why) {
    const a = Fame.teamTitle(f0), b = Fame.teamTitle(f1), mine = t.id === App.state.teamId && !App.state.unemployed;
    if (a !== b) {
      const upw = f1 > f0, n = [95, 85, 70, 55].find(v => (f0 < v) !== (f1 < v)), H = (upw ? this.HEAD.up : this.HEAD.down)[n];
      const head = H[Math.floor(G.rand(t.id + Clock.today(), 'fh') * H.length)].replace('{t}', t.short);
      const tail = upw ? `선수 영입과 스폰서 협상에서 ${t.short}의 목소리가 한층 커질 것으로 보입니다.` : `선수 영입과 스폰서 협상에도 적잖은 영향이 있을 것이라는 전망이 나옵니다.`;
      this.post(`[명성] ${head}`, `${why ? why + '. ' : ''}${Sim.josa(t.name, "을", "를")} 바라보는 시선이 달라지고 있습니다. ${tail}\n\n구단 명성 ${Math.round(f0)} → ${Math.round(f1)}`, null, upw ? 'fameUp' : 'fameDown');
    }
    if (mine && (a !== b || Math.abs(f1 - f0) >= 2)) Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `구단 명성 ${f1 > f0 ? '상승' : '하락'}: ${Math.round(f0)} → ${Math.round(f1)}`, link: 'club-history', body: `${why || '최근 일'}로 ${t.name}의 명성이 ${f1 > f0 ? '올랐습니다' : '떨어졌습니다'}. 지금 '${b}'입니다.\n\n구단 명성은 선수 · 코치 영입, 스폰서, 연봉 협상, 이사회 기대에 영향을 줍니다.` });
  },
  // 별(1~5)을 명성에 맞춘다: 원래 별 + (지금 명성의 별 − 원래 명성의 별)
  sync(t) {
    if (!t || t.id === 'free') return;
    t._rep0 ??= t.rep || 2;
    const base = Fame.base(t), now = Fame.team(t);
    t.rep = Math.max(1, Math.min(5, t._rep0 + Fame.stars(now) - Fame.stars(base)));
    const g = (this.st().goal || {})[t.id]; if (g && typeof MOCK !== 'undefined' && MOCK.boardGoals) t.boardGoal = MOCK.boardGoals[g];
  },
  syncAll() { if (!App.db || !App.db.teams) return; App.db.teams.forEach(t => this.sync(t)); },

  // ---------- 선수 ----------
  // ev: 대회 성적에서 온 변화 — 한 해 −6 ~ +8까지만 (선수 한 명이 팀 성적을 다 짊어지지 않게) · quiet: 소식 없이
  player(p, d, why, ev, quiet) {
    if (!p || !d || p.role === 'COACH') return 0;
    const P = App.state.fameP, f0 = Fame.player(p);
    let dd = this.up(f0, d);
    if (ev) { const Y = Clock.today().slice(0, 4), E = (this.st().pev ||= {}), k = p.id + ':' + Y, c = E[k] || 0; dd = Math.max(-6 - c, Math.min(8 - c, dd)); if (!dd) return 0; E[k] = c + dd; }
    P[p.id] = Math.round(((P[p.id] || 0) + dd) * 100) / 100;
    const f1 = Fame.player(p);
    const cross = [90, 75].find(n => (f0 < n) !== (f1 < n));
    const N = (this.st().pn ||= {}); if (cross && !quiet && !Fame.icon(p) && N[p.id] !== Clock.today()) { N[p.id] = Clock.today();
      const h = Player.find(p.id), tn = h && !h.p.free ? h.t.short + ' ' : '', upw = f1 > f0, H = (upw ? this.HEAD.pUp : this.HEAD.pDown)[cross];
      const head = H[Math.floor(G.rand(p.id + Clock.today(), 'fh') * H.length)];
      this.post(`[명성] ${tn}${p.name}, ${head}`, `${why ? why + '. ' : ''}${upw ? `팬들 사이에서 ${p.name}의 이름이 부쩍 자주 오르내리고 있습니다.` : `한때의 존재감과 비교하면 아쉬운 행보라는 평가가 나옵니다.`}\n\n선수 명성 ${Math.round(f0)} → ${Math.round(f1)}`, p.id, upw ? 'fameStarUp' : 'fameStarDown');
    }
    return dd;
  },

  // ---------- 대회 ----------
  weight(e) {
    if (this.W[e.base] != null) return this.W[e.base];
    if (Season.qual(e.base)) return 0;                 // 예선(플레이-인 · Road to MSI · 선발전)은 따로 세지 않는다 (진출 실패로 반영)
    if (e.kind === 'playoffs') return .3;
    if (e.kind === 'regular') return /cup/.test(e.base) ? .3 : .25;
    return e.league === 'INTL' ? .3 : 0;
  },
  // 대회 참가팀의 최종 순위: 대진(토너먼트) 순위 → 그다음 나머지(스위스 · 그룹 탈락)는 승패
  order(e) {
    const ms = Season.evMatches(e.id).filter(m => !m.dead && !m.void), ids = new Set();
    ms.forEach(m => Season.pair(m).forEach(id => { if (id && Schedule.team(id)) ids.add(id); }));
    const top = Season.ranking(e).filter(id => ids.has(id));
    const rest = Season.standings(ms).filter(id => ids.has(id) && !top.includes(id));
    return { list: [...new Set([...top, ...rest, ...ids])], br: Season.bracket(e.id).length > 0 ? new Set(Season.bracket(e.id).flatMap(m => Season.pair(m))) : null };
  },
  event(e) {
    const W = this.weight(e); if (!W) return;
    const { list } = this.order(e), n = list.length; if (n < 2) return;
    const exp = [...list].sort((a, b) => Fame.team(Schedule.team(b)) - Fame.team(Schedule.team(a)));
    const ch = Season.ranking(e)[0], ru = Season.bracket(e.id).length ? Season.ranking(e)[1] : null;
    list.forEach((id, a) => {
      const t = Schedule.team(id); if (!t) return;
      const x = exp.indexOf(id), d = (x - a) / (n - 1);
      const core = W * 6 * d, bonus = id === ch ? W * 4 : id === ru ? W * 1.5 : 0;
      const low = e.kind === 'regular' ? '기대보다 낮은 순위' : '기대보다 일찍 탈락', why = id === ch ? `${e.label} 우승` : d <= -.35 ? `${e.label}에서 ${low}` : d >= .35 ? `${e.label}에서 기대 이상의 성적` : `${e.label} 성적`;
      if (Math.abs(core + bonus) >= .05) this.team(t, core + bonus, why);
      if (Math.abs(core) >= .1) Draft.lineup(t).forEach(p => p && this.player(p, core * .5, why, true));
    });
    if (e.base === 'worlds') this.missed(e, new Set(list), 'worlds');
    if (e.base === 'msi') this.missed(e, new Set(list), 'msi');
  },
  // 진출 실패: 리그 안 명성 순위로 진출권 안이 기대되던 팀
  missed(e, inEv, kind) {
    ['LCK', 'LPL', 'LEC', 'LCS'].forEach(lg => {
      const L = App.db.teams.filter(t => t.league === lg).sort((a, b) => Fame.team(b) - Fame.team(a)), slots = kind === 'worlds' ? this.SLOTS[lg] : 1;
      L.slice(0, slots).forEach((t, i) => {
        if (inEv.has(t.id)) return;
        const d = kind === 'worlds' ? -(2 + 2 * (slots - i) / slots) : -1;
        const why = `${e.label} 진출 실패`;
        this.team(t, d, why);
        Draft.lineup(t).forEach(p => p && this.player(p, d * .5, why, true));
      });
    });
  },
  // 끝난 대회를 한 번씩
  events(today) {
    if (!Schedule.events || !Results.list) return;
    const s = this.st();
    Schedule.events.filter(e => !e.past && e.kind !== 'stove' && !s.ev[e.id] && e.end <= today && Season.done(e.id)).forEach(e => {
      s.ev[e.id] = 1;
      try { this.event(e); } catch (er) { console.warn('[fame]', e.id, er); }
    });
  },

  // ---------- 운영 ----------
  // 1군 합류 · 이탈 (어떤 경로든: 매일 1군 명단을 비교)
  moves() {
    const s = this.st(), first = !Object.keys(s.at).length;
    const now = {};
    App.db.teams.forEach(t => t.players.forEach(p => { if (p.role !== 'COACH') now[p.id] = [t, p]; }));
    if (!first) Object.entries(now).forEach(([pid, [t, p]]) => {
      const was = s.at[pid]; if (was === t.id) return;
      const f = Fame.icon(p) ? 100 : Fame.player(p);
      if (f >= 80) this.team(t, f >= 90 ? 2 : 1, `스타 ${p.name} 영입`);
      const old = was && App.db.teams.find(x => x.id === was);
      if (old && f >= 85) this.team(old, -.5, `${p.name} 이적`);
    });
    s.at = Object.fromEntries(Object.entries(now).map(([pid, [t]]) => [pid, t.id]));
  },
  // 감독(헤드 코치) 교체: 1년에 두 번째부터 감점
  heads(today) {
    const s = this.st();
    App.db.teams.forEach(t => {
      const h = typeof Coach !== 'undefined' && Coach.headOf ? Coach.headOf(t) : (t.staff || [])[0], id = h ? h.id : null, H = (s.head[t.id] ||= { id, at: [] });
      if (H.id === id) return;
      if (H.id && id) this.changed(t, today);
      H.id = id;
    });
  },
  changed(t, today) {
    const H = (this.st().head[t.id] ||= { id: null, at: [] });
    H.at = [...H.at.filter(d => d > Store.addDays(today, -365)), today];
    if (H.at.length >= 2) this.team(t, -1.5, '잦은 감독 교체');
  },
  // 재정: 매달 1일
  money(today) {
    if (typeof Fin === 'undefined' || !App.state.fin) return;
    const s = this.st(), B = Fin.st().bal;
    App.db.teams.forEach(t => {
      const b = B[t.id]; if (b == null) return;
      const a = (Fin.annual(t) || {}).te || 1, deep = b < -a * .3;
      if (deep) {
        if (!s.crisis[t.id]) this.post(`[재정] ${t.short}, 커지는 적자에 재정 위기설`, `${t.name}의 적자 폭이 커지면서 재정 위기설이 돌고 있습니다. 구단 운영과 스토브리그 행보에 제동이 걸릴 수 있다는 우려가 나옵니다.`, null, 'crisis');
        s.crisis[t.id] = 1; this.team(t, -.7, '재정 위기');
      } else { delete s.crisis[t.id]; if (b < 0) this.team(t, -.2, '적자 운영'); }
    });
  },
  // ---------- 해마다 스토브리그 ----------
  yearly(today) {
    const s = this.st(), Y = +today.slice(0, 4);
    if (s.reset === Y) return; s.reset = Y;
    // 두 시즌 연속 부진
    App.db.teams.forEach(t => {
      const y = s.yr[t.id] || {};
      if ((y[Y] || 0) < -2 && (y[Y - 1] || 0) < -2) this.team(t, -1, '두 시즌 연속 부진');
    });
    // 쉬는 선수
    const P = App.state.fameP;
    //   시즌 중 두 번(5월 · 9월) 모두 쉬고 있던 선수만 (스토브리그에 막 FA가 된 선수는 아니다)
    const I = s.idle || {};
    Object.entries(I).forEach(([pid, x]) => {
      if (x.n < 2) return; const h = Player.find(pid), p = h && h.p;
      if (p && p.role !== 'COACH' && !Fame.icon(p) && Fame.player(p) >= 30) this.player(p, x.k === 'free' ? -3 : -2, { free: '한 시즌 무소속', cl: '2군 시즌', sub: '후보 시즌' }[x.k], false, true);
    });
    s.idle = {};
    // 되돌림 10%
    const T = App.state.fameT;
    Object.keys(T).forEach(k => { T[k] = Math.round(T[k] * 90) / 100; });
    Object.keys(P).forEach(k => { P[k] = Math.round(P[k] * 90) / 100; });
    // 새 별 · 이사회 기대
    s.goal = {};
    App.db.teams.forEach(t => { this.sync(t); s.goal[t.id] = t.rep; this.sync(t); });
  },
  // 처음 켜질 때(새 커리어 · 예전 세이브): 이미 끝난 대회는 건너뛰고 지금부터 센다
  init(today) {
    const s = this.st(); if (s.init) return; s.init = 1;
    if (Schedule.events) Schedule.events.filter(e => e.end < today).forEach(e => { s.ev[e.id] = 1; });
    s.reset = today.slice(5) >= '11-16' ? +today.slice(0, 4) : +today.slice(0, 4) - 1;
  },
  idle() {
    const I = (this.st().idle ||= {}), mark = (p, k) => { if (p && p.role !== 'COACH') { const x = (I[p.id] ||= { n: 0 }); x.n++; x.k = k; } };
    ((App.db.free || {}).players || []).forEach(p => mark(p, 'free'));
    App.db.teams.forEach(t => { (t.cl || []).forEach(p => mark(p, 'cl')); t.players.filter(p => p.sub).forEach(p => mark(p, 'sub')); });
  },
  daily(today) {
    if (!this.on() || !Schedule.events) return;
    this.init(today);
    this.events(today);
    this.moves();
    this.heads(today);
    if (today.slice(8) === '01') this.money(today);
    if (['05-01', '09-01'].includes(today.slice(5))) this.idle();
    if (today.slice(5) === '11-16') this.yearly(today);
  },
};

// 수상 → 선수 명성
if (typeof Awards !== 'undefined') {
  const give0 = Awards.give.bind(Awards);
  Awards.give = function (pid, Y, k, label) {
    const had = (this.st().hon[pid] || []).some(h => h.label === label);
    give0(pid, Y, k, label);
    if (!had && FameDyn.on() && FameDyn.AWARD[k]) { const h = Player.find(pid); if (h) FameDyn.player(h.p, FameDyn.AWARD[k], label); }
  };
}
// 우리 감독 경질도 감독 교체로 센다
if (typeof Board !== 'undefined' && Board.fire) {
  const fire0 = Board.fire.bind(Board);
  Board.fire = function (today, ...a) { const t = Roster.team(); const r = fire0(today, ...a); if (t && FameDyn.on()) FameDyn.changed(t, today); return r; };
}
Engine.on(today => { try { FameDyn.daily(today); } catch (e) { console.warn('[fame]', e); } });
