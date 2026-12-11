// 커리어 업적 (롤 '업적' 방식): 업적마다 아이언 ~ 마스터 7단계, 단계에 오를 때마다 포인트 → 커리어 랭킹 감독 점수에 더한다
//   감독 점수 = 우승 포인트(js/ranking.js TROPHY × 10) + 국제대회 출전 · 승리 + 업적 포인트
//   기록은 세이브(경기 결과 · 우승 · 시상 · 우승 멤버)에서 그때그때 계산한다 → 예전 커리어도 소급, 세이브 하나 기준이라 옮겨 다니며 부풀릴 수 없다
//   단계 기준 th: [아이언, 브론즈, 실버, 골드, 플래티넘, 다이아몬드, 마스터] — null은 그 단계를 건너뛴다 (예: 한 번에 마스터)
//   기획: docs/achievements-plan.md
const Chal = {
  TIERS: [['iron', '아이언', 5], ['bronze', '브론즈', 10], ['silver', '실버', 20], ['gold', '골드', 35], ['plat', '플래티넘', 55], ['dia', '다이아몬드', 80], ['master', '마스터', 120]],
  GRADES: [[0, '언랭'], [60, '아이언'], [200, '브론즈'], [450, '실버'], [900, '골드'], [1600, '플래티넘'], [2600, '다이아몬드'], [4000, '마스터']],
  CATS: [['conquer', '🏆', '정복'], ['intl', '🌍', '국제 무대'], ['play', '⚔️', '경기력'], ['career', '🧠', '감독 커리어'], ['people', '🌱', '선수 · 육성'], ['scene', '🎭', '명장면']],
  N: (a, b, c, d, e, f, g) => [a, b, c, d, e, f, g],

  // ---------- 업적 목록 ----------
  // [id, 분야, 이름, 설명, 단계 기준, 값 함수(ctx), 마스터 칭호]
  list() {
    const _ = null, N = this.N;
    return [
      // 🏆 정복
      ['lck', 'conquer', 'LCK의 왕', 'LCK 우승', N(1, 2, 3, 5, 7, 10, 15), c => c.league('LCK'), 'LCK의 왕'],
      ['lpl', 'conquer', '대륙의 지배자', 'LPL 우승', N(1, 2, 3, 4, 6, 8, 12), c => c.league('LPL'), '대륙의 지배자'],
      ['lec', 'conquer', '유럽의 주인', 'LEC 우승', N(1, 2, 3, 4, 6, 8, 12), c => c.league('LEC'), '유럽의 주인'],
      ['lcs', 'conquer', '북미의 별', 'LCS 우승', N(1, 2, 3, 4, 6, 8, 12), c => c.league('LCS'), '북미의 별'],
      ['cups', 'conquer', '컵 수집가', '컵 대회 · KeSPA컵 우승', N(1, 2, 4, 6, 8, 12, 20), c => c.titles.filter(t => t.kind === 'cup' || t.kind === 'kespa').length],
      ['trophies', 'conquer', '트로피 진열장', '모든 대회 우승 (합계)', N(1, 3, 5, 10, 15, 25, 40), c => c.titles.length],
      ['dynasty', 'conquer', '왕조', '같은 리그 최다 연속 우승 (해마다)', N(_, 2, 3, 4, 5, 6, 8), c => c.dynasty, '왕조'],
      ['leagues', 'conquer', '리그 순회', '우승해 본 리그 수 (LCK · LPL · LEC · LCS)', N(1, _, _, 2, _, 3, 4), c => c.leaguesWon, '리그 정복자'],
      ['unbeaten', 'conquer', '무결점', '한 해 정규 시즌 무패 (시리즈 10승 이상)', N(_, _, _, _, _, 1, 2), c => c.unbeaten, '무결점'],
      ['first', 'conquer', '1위 독식', '정규 시즌 1위로 마치기', N(1, 2, 3, 5, 7, 10, 15), c => c.firstPlace],
      ['finals', 'conquer', '결승 단골', '결승 진출', N(1, 3, 5, 10, 15, 25, 40), c => c.finals.length],
      ['sweep', 'conquer', '압도', '결승을 한 세트도 내주지 않고 우승', N(1, 2, 3, 5, 8, 12, 20), c => c.finals.filter(x => x.win && x.b === 0).length],
      // 🌍 국제 무대 — 약한 리그일수록 크게
      ['w_lck', 'intl', 'LCK, 세계 정상', 'LCK 팀으로 월즈 우승', N(_, _, _, 1, 2, 3, 5), c => c.cup('worlds', 'LCK')],
      ['w_lpl', 'intl', '대륙의 힘', 'LPL 팀으로 월즈 우승', N(_, _, _, 1, 2, 3, 5), c => c.cup('worlds', 'LPL')],
      ['w_lec', 'intl', '유럽의 꿈', 'LEC 팀으로 월즈 우승', N(_, _, _, _, _, 1, 2), c => c.cup('worlds', 'LEC'), '유럽의 꿈'],
      ['w_lcs', 'intl', '북미의 기적', 'LCS 팀으로 월즈 우승', N(_, _, _, _, _, _, 1), c => c.cup('worlds', 'LCS'), '북미의 기적'],
      ['msi', 'intl', '한여름의 왕', 'LCK · LPL 팀으로 MSI 우승', N(1, 2, 3, 4, 5, 7, 10), c => c.cup('msi', 'LCK') + c.cup('msi', 'LPL')],
      ['m_lec', 'intl', '유럽의 반란', 'LEC 팀으로 MSI 우승', N(_, _, _, _, 1, 2, 3), c => c.cup('msi', 'LEC')],
      ['m_lcs', 'intl', '북미의 반란', 'LCS 팀으로 MSI 우승', N(_, _, _, _, _, 1, 2), c => c.cup('msi', 'LCS')],
      ['w_apps', 'intl', '월즈 단골', '월즈 진출', N(1, 2, 3, 5, 7, 10, 15), c => c.worldsYears.length],
      ['w_run', 'intl', '연속 월즈', '월즈 연속 진출', N(_, 2, 3, 4, 5, 7, 10), c => c.run(c.worldsYears)],
      ['w_rep', 'intl', '불멸', '월즈 연속 우승', N(_, _, _, _, _, 2, 3), c => c.run(c.titles.filter(t => t.kind === 'worlds').map(t => +t.e.year)), '불멸'],
      ['slam', 'intl', '그랜드슬램', '한 해에 리그 + MSI + 월즈 우승', N(_, _, _, _, _, _, 1), c => c.slam, '그랜드슬램'],
      ['i_apps', 'intl', '국제대회 단골', '국제 대회 출전', N(1, 3, 5, 8, 12, 18, 25), c => c.intlApps],
      ['i_wins', 'intl', '세계를 상대로', '국제 대회 시리즈 승리', N(3, 10, 25, 50, 100, 175, 250), c => c.ser.filter(x => x.intl && x.win).length],
      ['rival', 'intl', '숙명의 지역 대결', '국제 대회에서 라이벌 리그(LCK ↔ LPL) 팀 상대 시리즈 승리', N(1, 5, 10, 20, 35, 50, 80), c => c.ser.filter(x => x.intl && x.win && x.oppLg === (x.myLg === 'LCK' ? 'LPL' : 'LCK')).length],
      ['regions', 'intl', '세계 일주', '국제 대회에서 이겨 본 지역 수', N(1, 2, 3, 4, 5, 6, 7), c => new Set(c.ser.filter(x => x.intl && x.win && x.oppLg).map(x => x.oppLg)).size],
      ['ewc', 'intl', '사막의 왕', 'EWC 우승', N(1, 2, 3, 4, 5, 7, 10), c => c.titles.filter(t => t.kind === 'ewc').length],
      ['fs', 'intl', '첫 번째 깃발', '퍼스트 스탠드 우승', N(1, 2, 3, 4, 5, 7, 10), c => c.titles.filter(t => t.kind === 'fs').length],
      // ⚔️ 경기력
      ['sets', 'play', '승리의 맛', '세트 승리 (통산)', N(10, 50, 100, 250, 500, 1000, 2000), c => c.S.sets.w],
      ['series', 'play', '시리즈 승자', '시리즈 승리 (통산)', N(5, 25, 50, 100, 200, 400, 700), c => c.ser.filter(x => x.win).length],
      ['streak', 'play', '연승 행진', '시리즈 최다 연승', N(3, 5, 8, 10, 15, 20, 27), c => c.streak],
      ['full', 'play', '한 끗 차', '마지막 세트까지 가서 이긴 시리즈 (2:1 · 3:2)', N(1, 5, 10, 20, 35, 50, 80), c => c.ser.filter(x => x.win && x.a >= 2 && x.b === x.a - 1).length],
      ['shut', 'play', '셧아웃', '한 세트도 안 내준 다전제 승리 (2:0 · 3:0)', N(5, 20, 40, 75, 120, 200, 300), c => c.ser.filter(x => x.win && x.a >= 2 && x.b === 0).length],
      ['bo5', 'play', '다전제 강자', '5판 3선승제 승리', N(1, 5, 10, 20, 35, 50, 80), c => c.ser.filter(x => x.win && x.a === 3).length],
      ['nemesis', 'play', '천적', '한 팀 상대 최다 시리즈 승리', N(3, 5, 10, 15, 25, 40, 60), c => Math.max(0, ...Object.values(c.vs))],
      ['rate', 'play', '시즌 지배', '한 해 시리즈 승률 최고 기록 (20시리즈 이상)', N(55, 60, 65, 70, 75, 80, 90), c => c.bestRate],
      // 🧠 감독 커리어
      ['seasons', 'career', '베테랑 감독', '감독으로 보낸 시즌', N(1, 2, 3, 5, 7, 10, 15), c => c.S.seasons],
      ['played', 'career', '현장의 감독', '지휘한 공식 시리즈', N(10, 50, 100, 200, 400, 700, 1000), c => c.ser.length],
      ['oneclub', 'career', '원클럽맨', '한 팀에서 보낸 시즌 (최장)', N(_, 2, 3, 4, 5, 7, 10), c => c.longest, '원클럽맨'],
      ['journey', 'career', '저니맨', '지휘한 팀 수', N(_, 2, 3, 4, 5, 6, 8), c => c.teams.size, '저니맨'],
      ['four', 'career', '4대 리그', '감독을 해 본 리그 수', N(_, _, 2, _, 3, _, 4), c => c.leaguesCoached, '세계의 감독'],
      ['coy', 'career', '올해의 감독', 'LCK 어워드 올해의 감독 (우리 팀)', N(1, 2, 3, 4, 5, 7, 10), c => c.coy, '명장'],
      // 🌱 선수 · 육성
      ['fmvp', 'people', 'MVP 공장', '우리 선수 파이널 MVP', N(1, 2, 3, 5, 7, 10, 15), c => c.fmvp],
      ['allpro', 'people', '올프로', 'LCK 올프로에 뽑힌 우리 선수 (누적)', N(1, 3, 5, 10, 20, 35, 50), c => c.allpro],
      ['poy', 'people', '올해의 선수', 'LCK 올해의 선수 배출', N(1, 2, 3, 4, 5, 7, 10), c => c.gala('poy')],
      ['roty', 'people', '떡잎', 'LCK 신인상 배출', N(1, 2, 3, 4, 5, 7, 10), c => c.gala('roty')],
      ['faker', 'people', '불사대마왕', '페이커와 함께 든 트로피', N(1, 2, 3, 5, 7, 10, 15), c => c.cele.filter(x => x.five.some(id => id === 'faker' || /^faker-/.test(id))).length, '불사대마왕'],
      ['faker_w', 'people', '전설과 함께', '페이커와 함께 월즈 우승', N(_, _, _, _, _, _, 1), c => c.cele.filter(x => x.base === 'worlds' && x.five.some(id => id === 'faker' || /^faker-/.test(id))).length],
      ['young', 'people', '막내 군단', '주전 5명 모두 20세 이하로 우승', N(_, _, _, _, _, 1, 2), c => c.cele.filter(x => x.ages.length === 5 && x.ages.every(a => a <= 20)).length],
      ['old', 'people', '베테랑 군단', '주전 5명 모두 27세 이상으로 우승', N(_, _, _, _, _, 1, 2), c => c.cele.filter(x => x.ages.length === 5 && x.ages.every(a => a >= 27)).length],
      ['core', 'people', '영원한 동료', '같은 선수와 함께 든 트로피 (최다)', N(2, 3, 5, 7, 10, 15, 20), c => Math.max(0, ...Object.values(c.cele.reduce((o, x) => (x.five.forEach(id => { o[id] = (o[id] || 0) + 1; }), o), {})))],
      // 🎭 명장면
      ['na_hope', 'scene', '북미의 희망', 'LCS 팀으로 월즈 결승 진출', N(_, _, _, _, _, 1, _), c => c.finals.filter(x => x.base === 'worlds' && x.myLg === 'LCS').length],
      ['na_wall', 'scene', '8강의 벽', 'LCS 팀으로 월즈 8강에서 탈락 (위로 포인트)', N(1, 2, 3, 4, 5, 7, 10), c => c.ser.filter(x => !x.win && x.base === 'worlds' && x.myLg === 'LCS' && /quarter/i.test(x.tab)).length],
      ['silver', 'scene', '준우승 장인', '결승 패배', N(1, 2, 3, 5, 7, 10, 15), c => c.finals.filter(x => !x.win).length],
      ['silver3', 'scene', '실버 컬렉터', '결승 3연속 패배', N(_, _, _, 1, _, _, _), c => c.lossRun >= 3 ? 1 : 0],
      ['zero', 'scene', '0의 감독', '한 해 정규 시즌 전패 (시리즈 10패 이상)', N(_, _, _, _, 1, _, _), c => c.winless],
      ['revenge', 'scene', '복수', '작년 결승에서 진 팀을 같은 대회 결승에서 꺾기', N(_, _, _, _, _, 1, 2), c => c.revenge],
      ['deja', 'scene', '데자뷔', '같은 대회 결승에서 같은 상대를 2년 연속 꺾기', N(_, _, _, _, 1, 2, 3), c => c.deja],
      ['rivals', 'scene', '숙명의 라이벌', '같은 팀과 결승에서 만난 횟수 (최다)', N(_, 2, 3, 4, 5, 7, 10), c => Math.max(0, ...Object.values(c.finals.reduce((o, x) => (o[x.opp] = (o[x.opp] || 0) + 1, o), {})))],
      ['lm27', 'scene', 'LM 27', '2027년에 우승', N(_, _, _, 1, _, _, _), c => c.titles.some(t => +t.e.year === 2027) ? 1 : 0],
      ['xmas', 'scene', '크리스마스 출근', '12월 25일에 공식 경기', N(_, _, 1, _, _, _, _), c => c.ser.some(x => x.day.slice(5) === '12-25') ? 1 : 0],
      ['newyear', 'scene', '새해 첫 승', '1월 1일 공식 경기 승리', N(_, _, 1, _, _, _, _), c => c.ser.some(x => x.win && x.day.slice(5) === '01-01') ? 1 : 0],
    ].map(([id, cat, name, desc, th, f, title]) => ({ id, cat, name, desc, th, f, title }));
  },

  // ---------- 기록 모으기 ----------
  ctx() {
    const S = Career.stats(), team = id => App.db.teams.find(t => t.id === id), lg = id => (team(id) || {}).league || '';
    const base = e => String(e || '').split(':').pop().replace(/-playin$/, ''), bkey = b => /^worlds/.test(b) ? 'worlds' : b;
    const ser = S.games.map(({ m, team: my }) => {
      const a1 = m.t1 === my, a = a1 ? m.s1 : m.s2, b = a1 ? m.s2 : m.s1, opp = a1 ? m.t2 : m.t1, bs = bkey(base(m.e));
      return { m, my, opp, a, b, win: a > b, day: (m.kst || '').slice(0, 10), year: String(m.e).slice(0, 4), e: m.e, base: bs, tab: m.tab || '', intl: m.league === 'INTL', myLg: lg(my), oppLg: lg(opp), final: /^(grand )?finals?$/i.test(m.tab || '') };
    }).sort((x, y) => x.m.kst.localeCompare(y.m.kst));
    const titles = S.titles.map(t => ({ ...t, lg: lg(t.team) }));
    const finals = ser.filter(x => x.final);
    const c = { S, ser, titles, finals };
    c.league = L => titles.filter(t => t.kind === 'league' && t.lg === L).length;
    c.cup = (k, L) => titles.filter(t => t.kind === k && t.lg === L).length;
    c.run = years => { const ys = [...new Set(years.map(Number))].sort((a, b) => a - b); let best = 0, cur = 0; ys.forEach((y, i) => { cur = i && y === ys[i - 1] + 1 ? cur + 1 : 1; best = Math.max(best, cur); }); return best; };
    // 왕조: 리그 우승 해마다 (같은 리그)
    c.dynasty = Math.max(0, ...['LCK', 'LPL', 'LEC', 'LCS'].map(L => c.run(titles.filter(t => t.kind === 'league' && t.lg === L).map(t => +t.e.year))));
    c.leaguesWon = new Set(titles.filter(t => t.kind === 'league').map(t => t.lg)).size;
    // 정규 시즌: 무패 · 전패 · 1위
    const reg = {}; ser.forEach(x => { const ev = Schedule.byEvent[x.e]; if (ev && ev.kind === 'regular') (reg[x.e] ||= []).push(x); });
    c.unbeaten = 0; c.winless = 0; c.firstPlace = 0;
    Object.entries(reg).forEach(([id, L]) => {
      const ev = Schedule.byEvent[id]; if (!Season.done(id)) return;
      try { if (Season.ranking(ev)[0] === L[0].my) c.firstPlace++; } catch (e) {}
    });
    // 무패 · 전패: 한 해의 정규 시즌 경기 전부 (단계가 여러 개인 리그도 한 해로 묶는다, 시리즈 10개 이상)
    const ry = {}; Object.entries(reg).forEach(([id, L]) => { if (Season.done(id)) (ry[id.slice(0, 4)] ||= []).push(...L); });
    Object.values(ry).forEach(L => { if (L.length >= 10 && L.every(x => x.win)) c.unbeaten++; if (L.length >= 10 && L.every(x => !x.win)) c.winless++; });
    // 국제대회 출전 · 월즈 진출 연도
    const intl = new Set(S.intl.map(e => e.year + ':' + bkey(base(e.base || e.id))));
    c.intlApps = intl.size; c.worldsYears = [...intl].filter(k => k.endsWith(':worlds')).map(k => +k.split(':')[0]);
    // 그랜드슬램: 같은 해 리그 + MSI + 월즈
    const by = {}; titles.forEach(t => { (by[t.e.year] ||= new Set()).add(t.kind); });
    c.slam = Object.values(by).filter(s => s.has('league') && s.has('msi') && s.has('worlds')).length;
    // 연승 · 상대 전적 · 해마다 승률
    let run = 0; c.streak = 0; c.vs = {}; const yr = {};
    ser.forEach(x => { run = x.win ? run + 1 : 0; c.streak = Math.max(c.streak, run); if (x.win) c.vs[x.opp] = (c.vs[x.opp] || 0) + 1; const r = yr[x.year] ||= [0, 0]; r[x.win ? 0 : 1]++; });
    c.bestRate = Math.max(0, ...Object.values(yr).filter(([w, l]) => w + l >= 20).map(([w, l]) => Math.round(w / (w + l) * 100)));
    // 감독 이력
    c.teams = new Set(S.ten.map(t => t.team));
    c.leaguesCoached = new Set(S.ten.map(t => lg(t.team)).filter(Boolean)).size;
    c.longest = Math.max(0, ...[...c.teams].map(id => new Set(ser.filter(x => x.my === id).map(x => x.year)).size));
    // 시상 (우리 팀 소속일 때)
    const aw = (App.state.aw || {}), mineAt = (tid, y) => S.ten.some(x => x.team === tid && String(x.from).slice(0, 4) <= y && (!x.to || String(x.to).slice(0, 4) >= y));
    const pTeam = pid => { const h = typeof Player !== 'undefined' && Player.find(pid); return h ? h.t.id : null; };
    c.coy = Object.entries(aw.gala || {}).filter(([y, g]) => g && mineAt(g.coy, y)).length;
    c.gala = k => Object.entries(aw.gala || {}).filter(([y, g]) => g && g[k] && mineAt(pTeam(g[k]), y)).length;
    c.allpro = Object.entries(aw.allpro || {}).reduce((s, [y, a]) => s + ((a && a.teams) || []).flat().filter(pid => mineAt(pTeam(pid), y)).length, 0);
    // 우리 팀 우승 멤버 (우승 축하 기록)
    const evEnd = id => (Schedule.byEvent[id] || {}).end || Clock.today();
    c.cele = (aw.cele || []).filter(x => S.ten.some(t => t.team === x.tid)).map(x => ({ ...x, base: bkey(base(x.eid)), five: x.five || [], ages: (x.five || []).map(id => { const h = typeof Player !== 'undefined' && Player.find(id); return h && h.p.birthdate ? Data.ageOn(h.p.birthdate, evEnd(x.eid)) : null; }).filter(a => a != null) }));
    c.fmvp = c.cele.filter(x => x.fm).length;
    // 결승 이야기: 연속 준우승 · 복수 · 데자뷔
    let lr = 0; c.lossRun = 0; finals.forEach(x => { lr = x.win ? 0 : lr + 1; c.lossRun = Math.max(c.lossRun, lr); });
    const fk = x => x.base, prev = (x, d) => finals.find(y => fk(y) === fk(x) && +y.year === +x.year - d);
    c.revenge = finals.filter(x => { const p = prev(x, 1); return x.win && p && !p.win && p.opp === x.opp; }).length;
    c.deja = finals.filter(x => { const p = prev(x, 1); return x.win && p && p.win && p.opp === x.opp; }).length;
    return c;
  },

  // ---------- 단계 · 점수 ----------
  tierOf(th, v) { let t = -1; th.forEach((x, i) => { if (x != null && v >= x) t = i; }); return t; },
  pts(t) { let s = 0; for (let i = 0; i <= t; i++) s += this.TIERS[i][2]; return s; },
  next(th, t) { for (let i = t + 1; i < 7; i++) if (th[i] != null) return i; return -1; },
  eval() {
    if (typeof Career === 'undefined' || !App.state || !App.state.manager) return null;
    let c; try { c = this.ctx(); } catch (e) { console.warn('[chal]', e); return null; }
    const L = this.list().map(x => { let v = 0; try { v = Number(x.f(c)) || 0; } catch (e) {} const t = this.tierOf(x.th, v); return { ...x, v, t, p: this.pts(t), nx: this.next(x.th, t) }; });
    const total = L.reduce((s, x) => s + x.p, 0);
    return { L, total, grade: this.grade(total), titles: L.filter(x => x.title && x.t === 6).map(x => x.title) };
  },
  gColor(g) { return { 아이언: '#8b8f99', 브론즈: '#b0703f', 실버: '#b9c4d4', 골드: '#e0b84f', 플래티넘: '#3fc6b2', 다이아몬드: '#6aa8ff', 마스터: '#c06cff' }[g] || '#4b5563'; },
  grade(p) { let g = this.GRADES[0]; this.GRADES.forEach(x => { if (p >= x[0]) g = x; }); return g[1]; },

  // 하루마다: 새로 오른 단계 알림 (처음 한 번은 조용히 지금 상태만 기억)
  daily() {
    if (typeof Fantasy !== 'undefined' && Fantasy.on()) return;
    const R = this.eval(); if (!R) return;
    this.promo();
    const seen = App.state.chal, now = Object.fromEntries(R.L.map(x => [x.id, x.t]));
    App.state.chal = now; if (!seen) return;
    const ups = R.L.filter(x => x.t > (seen[x.id] ?? -1));
    if (!ups.length) return;
    const line = x => `${x.name} → ${this.TIERS[x.t][1]}${x.t === 6 && x.title ? ` (칭호 '${x.title}')` : ''}`;
    UI.toast(`🏅 업적 달성: ${ups.slice(0, 2).map(line).join(' · ')}${ups.length > 2 ? ` 외 ${ups.length - 2}개` : ''}`, 5000);
    Inbox.push({ from: { name: '커리어 업적', role: 'board' }, subject: `업적 달성 ${ups.length}개 — ${ups[0].name}`, link: 'career-chal',
      body: `${ups.map(x => `· ${line(x)} (+${x.p - this.pts(seen[x.id] ?? -1)}점)`).join('\n')}\n\n업적 포인트 합계 ${R.total.toLocaleString()}점. 업적 포인트는 감독 점수에 더해져 감독 티어 · 커리어 랭킹에 반영됩니다.` });
  },

  // 감독 티어 승급 알림 (단계 IV → I 포함). 처음 한 번은 조용히 지금 티어만 기억 · 강등은 알리지 않는다
  promo() {
    const C = Ranking.careerScore(); if (!C) return;
    const T = Ranking.tier(C.score), ix = Ranking.TIERS.findIndex(x => x[0] === T.k) * 4 + Math.max(0, ['IV', 'III', 'II', 'I'].indexOf(T.div));
    const was = App.state.mtier; App.state.mtier = Math.max(was ?? -1, ix); if (was == null || ix <= was) return;
    const big = Math.floor(ix / 4) > Math.floor(was / 4);
    UI.toast(`${big ? '🎉 감독 티어 승급' : '⬆ 감독 티어 상승'}: ${T.short}`, 5000);
    if (big) Inbox.push({ from: { name: '커리어 업적', role: 'board' }, subject: `감독 티어 승급 — ${T.short}`, link: 'career-chal',
      body: `감독 점수 ${C.score.toLocaleString()}점으로 ${T.name} 티어에 올랐습니다.${T.next ? `\n\n다음 단계 ${T.next}까지 ${T.need.toLocaleString()}점.` : ''}\n\n로그인하면 커리어 랭킹에 이 티어로 올라갑니다.` });
  },

  // ---------- 화면: 커리어 → 업적 ----------
  _cat: 'all',
  view(el) {
    if (typeof Fantasy !== 'undefined' && Fantasy.on()) { el.innerHTML = `<div class="cr-page">${Career.head('업적', '커리어 모드 전용입니다.')}<div class="card"><p class="pk-note">업적는 커리어 모드 감독 기록으로 매깁니다. 판타지에는 없습니다.</p></div></div>`; return; }
    const R = this.eval(); if (!R) { el.innerHTML = '<div class="placeholder-view"><p>업적를 불러오지 못했습니다</p></div>'; return; }
    const C = Ranking.careerScore() || { trophy: 0, score: R.total, intl: 0, S: { won: [] } }, trophy = C.trophy, T = Ranking.tier(C.score);   // 감독 티어: 랭킹과 같은 감독 점수로
    const cats = this.CATS.map(([k, ic, n]) => { const L = R.L.filter(x => x.cat === k); return { k, ic, n, p: L.reduce((s, x) => s + x.p, 0), max: L.reduce((s, x) => s + this.pts(6), 0), done: L.filter(x => x.t >= 0).length, all: L.length }; });
    const draw = () => {
      const L = R.L.filter(x => this._cat === 'all' || x.cat === this._cat).sort((a, b) => (b.t - a.t) || (a.nx < 0) - (b.nx < 0));
      el.innerHTML = `<div class="cr-page ch-page">
        <div class="card ch-head">
          <div class="ch-grade" style="--tc:${T.color}">${Ranking.emblem(T, 'lg')}<div><small>감독 티어</small><b style="color:${T.color}">${UI.esc(T.short)} <em>${T.lp.toLocaleString()}LP</em></b>
            <i class="rk-mt-bar"><u style="width:${T.div ? T.lp : 100}%;background:${T.color}"></u></i><span class="ch-nx">${T.next ? `${UI.esc(T.next)}까지 ${T.need.toLocaleString()}점` : '마스터 · 랭킹 10위 안 그랜드마스터 · 3위 안 챌린저'}</span></div></div>
          <div class="ch-sum"><div><small>감독 점수</small><b>${C.score.toLocaleString()}</b></div><div><small>업적 포인트</small><b>${R.total.toLocaleString()}</b></div><div><small>우승 포인트</small><b>${trophy.toLocaleString()}</b></div><div><small>달성한 업적</small><b>${R.L.filter(x => x.t >= 0).length} / ${R.L.length}</b></div></div>
          ${R.titles.length ? `<div class="ch-titles"><small>칭호</small>${R.titles.map(t => `<span>${UI.esc(t)}</span>`).join('')}</div>` : ''}
          <p class="ch-note">감독 점수 = 우승 포인트 + 업적 포인트 + 국제대회 출전(30) · 승리(1). 이 점수로 감독 티어(아이언 ~ 마스터, 단계마다 IV → I)가 정해지고 커리어 랭킹에 그대로 올라갑니다. 업적는 단계마다 아이언 5 · 브론즈 10 · 실버 20 · 골드 35 · 플래티넘 55 · 다이아 80 · 마스터 120점이 쌓입니다.</p>
        </div>
        <div class="ch-cats"><button data-c="all" class="${this._cat === 'all' ? 'on' : ''}">전체<small>${R.total.toLocaleString()}</small></button>${cats.map(x => `<button data-c="${x.k}" class="${this._cat === x.k ? 'on' : ''}"><i>${x.ic}</i>${x.n}<small>${x.p.toLocaleString()} · ${x.done}/${x.all}</small></button>`).join('')}</div>
        <div class="ch-grid">${L.map(x => this.cell(x)).join('')}</div>
      </div>`;
      el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { this._cat = b.dataset.c; draw(); });
    };
    draw();
  },
  fmtV(x) { return x.id === 'rate' ? `${x.v}%` : x.v.toLocaleString('ko-KR'); },
  cell(x) {
    const T = x.t >= 0 ? this.TIERS[x.t] : null, N = x.nx >= 0 ? this.TIERS[x.nx] : null, goal = N ? x.th[x.nx] : null;
    const lo = x.t >= 0 ? x.th[x.t] : 0, pct = goal == null ? 100 : Math.max(0, Math.min(100, (x.v - lo) / Math.max(1, goal - lo) * 100));
    const steps = x.th.map((v, i) => v == null ? '' : `<i class="t-${this.TIERS[i][0]}${i <= x.t ? ' on' : ''}" title="${this.TIERS[i][1]} ${v}"></i>`).join('');
    return `<div class="ch-c ${T ? 't-' + T[0] : 'none'}">
      <div class="ch-badge">${T ? Ranking.emblem({ k: T[0], name: T[1], short: T[1] }, 'md') : '·'}</div>
      <div class="ch-main"><b>${UI.esc(x.name)}${x.title ? ` <em title="마스터 칭호">🎖 ${UI.esc(x.title)}</em>` : ''}</b><small>${UI.esc(x.desc)}</small>
        <div class="ch-pbar"><u style="width:${pct.toFixed(0)}%"></u></div>
        <div class="ch-foot"><span>${T ? T[1] : '미달성'}${x.p ? ` · ${x.p}점` : ''}</span><span>${N ? `${this.fmtV(x)} / ${x.id === 'rate' ? goal + '%' : goal.toLocaleString('ko-KR')} → ${N[1]}` : `${this.fmtV(x)} · 최고 단계`}</span></div>
        <div class="ch-steps">${steps}</div></div>
    </div>`;
  },
};

Views['career-chal'] = el => Promise.all([Portal.ready, Results.load()]).then(() => Chal.view(el));
if (typeof Engine !== 'undefined') Engine.on(() => { try { Chal.daily(); } catch (e) { console.warn('[chal]', e); } });
