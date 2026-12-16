/* LM 27 — 선수 계약 성향
   FM처럼 숫자는 숨기고 행동으로 드러난다: 재계약 여부 · 요구 연봉 · FA 때 어느 팀을 고르나 · 협상 중 에이전트의 말.
   성향 = 원하는 것의 무게 w { money 연봉 · play 출전 · win 우승 · home 익숙한 리그 · loyal 지금 팀 } + 선호 구단 · 선호 코치 + 꼬리표.
   기본값은 숨겨진 능력치(충성도 · 야망)와 팀에서 보낸 기간으로 자동 계산하고, 실제로 성향이 드러난 선수만 FIX에 적는다.
   2026-27 스토브리그 기준:
     쇼메이커 — 팀이 무너지는 순간에도 연봉을 깎고 DK 재계약 (원클럽맨)
     스매쉬 — 연차는 짧지만 DK 잔류 (의리)
     시우 · 루시드 · 커리어 — 계약이 2027년까지 남았지만 DK가 FA로 풀어 줌 (커리어 우선)
     제우스 — 한화의 돈을 거절하고 T1 복귀 (친정팀 선호, 연봉보다 우승)
     도란 — KRX의 돈을 거절하고 씨맥을 따라 DK (선호 코치) */
const Persona = {
  FIX: {
    showmaker: { tag: 'oneclub', club: 'dplus-kia', w: { money: .1, play: .3, win: .25, home: .5, loyal: 1 }, cut: .82 },
    faker: { tag: 'oneclub', club: 't1', w: { money: .05, play: .3, win: .5, home: .6, loyal: 1 }, cut: .9 },
    'smash-shin-geum-jae': { tag: 'loyal', club: 'dplus-kia', w: { money: .25, play: .45, win: .2, home: .4, loyal: .75 } },
    career: { tag: 'career', w: { money: .3, play: .5, win: .55, home: .3, loyal: 0 }, release: { by: 'dplus-kia', on: '2026-11-17' } },
    siwoo: { tag: 'career', release: { by: 'dplus-kia', on: '2026-11-17' }, w: { money: .3, play: .5, win: .6, home: .3, loyal: 0 } },
    'lucid-choi-yong-hyeok': { tag: 'career', release: { by: 'dplus-kia', on: '2026-11-17' }, w: { money: .3, play: .5, win: .6, home: .3, loyal: 0 } },
    zeus: { until: '2027-03-31', tag: 'homecoming', fav: ['t1'], w: { money: .15, play: .3, win: .65, home: .5, loyal: .1 } },
    'cloud-moon-hyeon-ho': { until: '2027-03-31', tag: 'play', fav: ['gen-g'], w: { money: .15, play: .85, win: .35, home: .5, loyal: .05 } },   // 클라우드 — T1 아카데미에서 1군 기회를 찾아 젠지로 (2026.11.24 실제 이적, 예전엔 한화생명으로 잘못 적혀 있었음)
    'doran-choi-hyeon-jun': { until: '2027-03-31', tag: 'coach', favCoach: ['cvmax'], w: { money: .15, play: .45, win: .35, home: .5, loyal: .1 } },
  },
  // 새 커리어에도 적용하는 지정 성향 (그 팀에 있는 동안만). 디스코드 제안: Bdd — KT와 재계약한 모습을 보면 원클럽맨이 어울림
  TAG: { bdd: { tag: 'oneclub', club: 'kt-rolster', loyal: .9 } },
  LABEL: { oneclub: '원클럽맨', loyal: '의리파', money: '연봉 우선', win: '우승 우선', play: '출전 우선', abroad: '해외 진출 의향', stay: '익숙한 리그 선호' },
  LOY: {},
  // 숨겨진 능력치. 1.1.0 새 커리어(econV2)의 충성도는 실제 경력 기반 값(data/loyalty.json)을 먼저 쓴다 — 숨은 값은 모두 기본값이라 구분이 없었다
  hid(p, k) { if (k === 'loyalty' && App.state && App.state.econV2 && this.LOY[p.id] != null) return this.LOY[p.id]; return ((p.attributes || {}).hidden || {})[k] ?? 11; },
  years(p) { const j = typeof Fame !== 'undefined' && Fame.joined(p); return j ? Math.max(0, Fmt.daysBetween(j, Clock.today()) / 365) : 0; },

  of(p) {
    if (!p) return null;
    const r = k => G.rand(p.id, 'ps' + k), loy = this.hid(p, 'loyalty'), amb = this.hid(p, 'ambition'), yrs = this.years(p);
    const team = (Player.find(p.id) || {}).t;
    // 실제 이적시장에서 드러난 성향(FIX): 기한이 있는 건 그때 한 번만 (제우스의 T1 복귀 등). 원클럽맨 · 의리는 그 팀에 있는 동안만
    // 1.1.0 새 커리어(stoveV2): 특정 선수 예외(FIX) 없이 모두 같은 규칙. 실제 이적 결과는 js/stove.js가 '관심 구단'으로 넣는다
    let F = App.state && App.state.stoveV2 ? null : this.FIX[p.id];
    if (F && ((F.until && Clock.today() > F.until) || (F.club && team && !p.free && team.id !== F.club))) F = null;
    // 연봉은 중하위 선수일수록, 우승은 최상위 선수일수록, 출전은 중상위(주전 경쟁) 선수가 더 원한다
    const ov = p.ovr || 60;
    let w = {
      money: .15 + r(1) * .3 + (amb <= 9 ? .08 : 0) + (ov < 75 ? .1 : 0) - (ov >= 90 ? .08 : 0),
      play: .15 + r(2) * .25 + (ov >= 70 && ov < 85 ? .1 : 0),
      win: .08 + r(3) * .25 + (amb - 10) * .03 + (App.state && App.state.econV2 ? (ov >= 85 ? .08 : 0) + (ov >= 90 ? .1 : 0) + (ov >= 94 ? .12 : 0) : (ov >= 85 ? .18 : 0) + (ov >= 92 ? .15 : 0)),   // 1.1.0 새 커리어: 우승 욕심은 OVR 90부터 크게 (85~89는 플레이오프권이면 충분)
      home: (p.nation === 'South Korea' ? .3 : .15) + r(4) * .25,
      loyal: Math.max(0, Math.min(1, (loy - 9) * .07 + Math.min(4, yrs) * .06 + r(5) * .15)),
    };
    if (F) w = { ...w, ...F.w };
    const TG = this.TAG[p.id] && team && !p.free && team.id === this.TAG[p.id].club ? this.TAG[p.id] : null;
    if (TG) w.loyal = Math.max(w.loyal, TG.loyal);
    // 꼬리표: 지정값 → 가장 두드러진 성향
    let tag = (F && F.tag) || (TG && TG.tag);
    if (!tag) {
      if (w.loyal >= .8 && yrs >= 4) tag = 'oneclub';
      else if (w.loyal >= .6) tag = 'loyal';
      else if (w.home <= .25 && p.nation === 'South Korea') tag = 'abroad';
      else { const top = ['money', 'win', 'play'].sort((a, b) => w[b] - w[a])[0]; tag = w[top] >= .38 ? top : (w.home >= .48 ? 'stay' : null); }
    }
    // 경력에서 생긴 관계: 친정팀(지금 팀이 아니고 오래 뛰다 좋게 떠난 팀) · 피하는 팀(방출 · 트레이드로 내보낸 팀)
    const H = this.hist(p), cur = team && !p.free ? team.id : null;
    let fav = ((F && F.fav) || []).filter(id => id !== cur);
    const home = H.filter(h => h.team !== cur && ['expired', 'moved'].includes(h.how) && h.yrs >= 1.5).sort((a, b) => b.yrs - a.yrs)[0];
    if (home && w.loyal >= .3 && !fav.includes(home.team)) fav.push(home.team);
    if (tag === 'homecoming' && !fav.length) tag = null;                      // 친정팀에 돌아와 있으면 '복귀 희망'은 사라진다
    const sw = typeof Stove !== 'undefined' && Stove.want(p); if (sw && sw !== cur && !fav.includes(sw)) fav.push(sw);   // 1.1.0: 실제로 옮긴 팀 = 관심 구단
    const avoid = H.filter(h => ['released', 'traded'].includes(h.how) && h.team !== cur && Fmt.daysBetween(h.to, Clock.today()) < 365 * 3).map(h => h.team);
    return { w, tag, label: (tag && this.LABEL[tag]) || '', fav, avoid, favCoach: (F && F.favCoach) || [], club: (F && F.club) || (tag === 'oneclub' && team ? team.id : null), cut: (F && F.cut) || (tag === 'oneclub' ? .9 : 1) };
  },
  // ---------- 경력 기록: 팀을 떠날 때 남긴다 (how: expired 계약 만료 · released 방출 · moved 바이아웃/이적 · traded 트레이드) ----------
  hist(p) { return ((App.state || {}).careerT || {})[p.id] || []; },
  leave(p, t, how) {
    if (!p || !t || t.id === 'free' || p.role === 'COACH') return;
    const j = typeof Fame !== 'undefined' ? Fame.joined(p) : null, yrs = j ? Math.max(0, Fmt.daysBetween(j, Clock.today()) / 365) : 0;
    const L = ((App.state.careerT ||= {})[p.id] ||= []); L.push({ team: t.id, lvl: p.level === 'cl' || p.level === 'academy' ? p.level : undefined, sub: p.level === 'cl' && t.clTeam ? t.clTeam.name : p.level === 'academy' ? t.name + ' 아카데미' : undefined, from: j || undefined, to: Clock.today(), yrs: Math.round(yrs * 10) / 10, how }); if (L.length > 8) L.shift();
  },
  // ---------- 재계약 입장 (매년 새로 판단: 계약 만료 1년 안쪽) ----------
  //   early 조기 재계약 · cond 조건부 잔류 · market 시장 평가 원함 · leave 떠날 생각 · retire 은퇴 · 병역 고민
  //   사유는 실제 데이터에서: 팀 성적 · 출전 기회 · 감독과 관계 · 연봉 불만 · 우승 욕심 · 해외 진출 · 병역 · 나이
  STANCE: { early: ['조기 재계약 의향', 'g'], cond: ['조건부 잔류', 'n'], market: ['시장 평가 원함', 'w'], leave: ['떠날 생각', 'b'], retire: ['은퇴 · 병역 고민', 'w'] },
  REASON: { team: '팀 성적', play: '출전 기회', rel: '감독과 관계', money: '연봉', win: '우승 욕심', abroad: '해외 진출', military: '병역', age: '나이', loyal: '팀에 대한 애정', fav: '친정팀', core: '핵심 대우' },
  stance(p, t) {
    if (!p || !t || p.free || p.role === 'COACH') return null;
    const P = this.of(p), w = P.w, c = Contract.of(p, t), mkt = Contract.pay(p, Contract.score(p, t), t.league), yr = (c.end || Clock.today()).slice(0, 4);
    const rk = this.rank(t), rel = typeof Rel !== 'undefined' ? Rel.of(p.id) : 50, mine = t.id === App.state.teamId, age = p.age || 22;
    const neg = [], pos = [];
    let v = .55 + w.loyal * .45 + (G.rand(p.id + yr, 'stn') - .5) * .2;
    if (P.tag === 'oneclub' && P.club === t.id) { v += .5; pos.push('loyal'); }
    if (rk >= .6) { v -= .12 + w.win * .2; neg.push('team'); } else if (rk <= .2) { v += .08; pos.push('team'); }
    const lp = (App.state.lp || {})[p.id], recent = mine && lp && Fmt.daysBetween(lp, Clock.today()) <= 14;   // 최근 2주 안에 공식전에 뛴 후보는 출전 불만으로 치지 않는다
    if (((p.sub && !recent) || p.level === 'cl') && (p.ovr || 0) >= 72) { v -= .1 + w.play * .25; neg.push('play'); }
    if (mine && rel < 35) { v -= .2; neg.push('rel'); } else if (mine && rel >= 70) { v += .08; pos.push('rel'); }
    if ((c.salary || 0) < mkt * .8) { v -= .08 + w.money * .25; neg.push('money'); }
    if (w.win >= .55 && rk >= .4) { v -= .1; if (!neg.includes('team')) neg.push('win'); }
    if (P.tag === 'abroad') { v -= .12; neg.push('abroad'); }
    if (P.fav.length && !P.fav.includes(t.id)) { v -= .15; neg.push('fav'); }
    if (P.avoid && P.avoid.includes(t.id)) v -= .3;
    if (c.core) { v += .05; pos.push('core'); }
    const mil = typeof Life !== 'undefined' && Life.maxYears ? Life.maxYears(p) : null;
    let k = v >= .85 ? 'early' : v >= .58 ? 'cond' : v >= .45 ? ((p.ovr || 0) >= 78 ? 'market' : 'cond') : 'leave';
    if ((mil != null && mil <= 0) || (age >= 30 && (p.ovr || 0) < 78)) { k = 'retire'; neg.unshift(mil != null && mil <= 0 ? 'military' : 'age'); }
    // 조건부 잔류의 조건: 가장 큰 불만부터
    const cond = k === 'cond' ? (neg[0] === 'play' ? { promise: 'starter' } : neg[0] === 'money' || !neg.length ? { salary: Contract.r1(Math.max(mkt, c.salary || 0) * 1.1) } : neg[0] === 'rel' ? { rel: true } : { salary: Contract.r1(Math.max(mkt, c.salary || 0) * 1.05) }) : null;
    return { k, label: this.STANCE[k][0], cls: this.STANCE[k][1], why: (k === 'early' ? pos : neg).slice(0, 3).map(x => this.REASON[x]), cond, v };
  },
  stanceText(S) {
    if (!S) return '';
    const c = S.cond, cw = c ? (c.promise ? '주전 보장이 있으면 남겠다' : c.salary ? `연봉 ${Player.money(c.salary)} 원 이상이면 남겠다` : c.rel ? '감독과 먼저 이야기하고 싶다' : '') : '';
    return `${S.label}${S.why.length ? ` · ${S.why.join(' · ')}` : ''}${cw ? ` — ${cw}` : ''}`;
  },
  // 이 팀이 선호 구단이거나 선호 코치가 있는 팀인가
  likes(p, t) {
    const P = this.of(p); if (!P || !t) return 0;
    if (P.fav.includes(t.id) || P.club === t.id) return 1;
    if (P.favCoach.length && (t.staff || []).some(s => P.favCoach.includes(s.id))) return 1;
    return 0;
  },
  // FA · 이적 때 팀 매력: 연봉 · 우승 가능성 · 리그 · 선호 구단/코치 · 지금 팀과의 의리
  appeal(p, t, pay, fromId) {
    const P = this.of(p), w = P.w;
    const best = Math.max(1, ...App.db.teams.filter(x => x.league === t.league).map(x => (typeof Season !== 'undefined' ? Season.power(x) : 0)));
    const power = Math.pow(typeof Season !== 'undefined' ? Season.power(t) / best : (t.rep || 2) / 5, 6);   // 1위 팀과의 전력 차를 크게 벌려 본다
    const homeLg = p.nation === 'South Korea' ? 'LCK' : p.nation === 'China' ? 'LPL' : null;
    return w.money * pay + w.win * power * 1.4 + w.home * (homeLg ? (t.league === homeLg ? .6 : -.4) : 0) + (t.rep || 2) * .05
      + (fromId && fromId === t.id ? w.loyal * .8 : 0) + this.likes(p, t) * 1.2 + (Coach.has(t, 'network') ? .25 : 0);   // 인맥왕 (코치 특성)
  },
  // 지금 이 팀과는 이야기조차 하지 않는다: 'homecoming' 친정팀이 아직 그 자리를 비워 두고 있다 · 'oneclub' 원 소속팀과 먼저 ·
  //   'home' 스토브 초반엔 익숙한 리그만 · 'win' 우승을 노리는 최상위 선수가 리그 하위권 팀을 스토브 초반에 거절. 이유 키 또는 null
  refuses(p, t, today = Clock.today()) {
    const P = this.of(p); if (!P || !t || this.likes(p, t)) return null;
    const stv = Schedule.events.find(e => e.kind === 'stove' && e.start <= today && today <= e.end), day = stv ? Fmt.daysBetween(stv.start, today) : 999;
    if (P.tag === 'homecoming' && stv) {
      const open = P.fav.map(id => App.db.teams.find(x => x.id === id)).filter(Boolean).find(f => !f.players.some(x => !x.free && x.id !== p.id && x.role === p.role && Contract.score(x, f) >= (p.ovr || 0) - 2));
      if (open) { this._fav = open; return 'homecoming'; }
    }
    if (P.tag === 'oneclub' && P.club && P.club !== t.id && day < 30) return 'oneclub';
    if (P.avoid && P.avoid.includes(t.id) && day < 60) return 'avoid';   // 자기를 방출 · 트레이드한 팀
    const homeLg = p.nation === 'South Korea' ? 'LCK' : p.nation === 'China' ? 'LPL' : null;
    if (homeLg && t.league !== homeLg && P.w.home >= .45 && day < 45) return 'home';
    if ((p.ovr || 0) >= 85 && (P.tag === 'win' || P.w.win >= .55) && this.rank(t) >= .7 && day < 30) return 'win';   // 하위권 팀은 스토브 첫 30일 거절, 그 뒤엔 웃돈 (js/negotiate.js)
    return null;
  },
  // 리그 안 전력 순위 (0 = 1위, 1에 가까울수록 하위권)
  rank(t) {
    if (typeof Season === 'undefined') return .5 - ((t.rep || 2) - 3) * .2;
    const L = App.db.teams.filter(x => x.league === t.league).map(x => Season.power(x)).sort((a, b) => b - a);
    return L.length > 1 ? L.indexOf(Season.power(t)) / (L.length - 1) : 0;
  },
  // 계약이 끝날 때 지금 팀에 남을 마음이 있나 (AI 구단 재계약 · 우리 팀 표준 조건 제안 · 선수 옵션 모두 이 기준)
  //   재계약 입장으로 판단: 조기 재계약은 남고, 조건부는 대체로(구단이 조건을 맞춰 주면) 남고, 시장 평가 · 떠날 생각 · 은퇴는 일단 나간다
  stays(p, t, key = '') {
    const P = this.of(p); if (!P || !t) return false;
    if (P.tag === 'oneclub' && P.club === t.id) return true;
    if (P.tag === 'career' || (P.tag === 'coach' && !this.likes(p, t))) return false;
    const S = this.stance(p, t); if (!S) return false;
    if (p.level === 'cl') return S.k !== 'leave' && G.rand(p.id + key, 'stay') < .85;
    const r = G.rand(p.id + key, 'stay') - (Coach.has(t, 'network') ? .08 : 0);
    return S.k === 'early' ? true : S.k === 'cond' ? r < .75 : S.k === 'market' ? r < .25 : false;
  },
  // 스카우트 보고 한 줄 (숫자 없이)
  line(p) {
    const P = this.of(p); if (!P) return '';
    const t = (Player.find(p.id) || {}).t;
    return ({
      oneclub: `${t ? t.short : '지금 팀'}에서 커리어를 끝내고 싶어 합니다. 재계약이라면 연봉을 양보할 수도 있습니다.`,
      loyal: '지금 팀에 대한 애정이 큽니다. 다른 팀 제안에 잘 흔들리지 않습니다.',
      money: '대우를 가장 중요하게 봅니다. 연봉 경쟁에서 밀리면 붙잡기 어렵습니다.',
      win: '우승할 수 있는 팀을 원합니다. 약팀 제안은 잘 받지 않습니다.',
      play: '주전으로 뛰는 것을 가장 중요하게 봅니다. 후보 자리는 받아들이지 않습니다.',
      abroad: '해외 리그 도전에 관심이 있습니다.',
      stay: '익숙한 리그를 떠나고 싶어 하지 않습니다.',
    })[P.tag] || '특별히 두드러진 성향은 보이지 않습니다.';
  },
};
// 실제 이적시장에서 구단이 계약 기간 중에 풀어 준 선수 (FIX.release): 그날 FA로 풀고 Thank you. 우리가 그 팀을 맡고 있으면 감독이 정한다
Engine.on(today => {
  if (!App.state.teamId || App.state.stoveV2) return;   // 새 커리어는 js/stove.js (공식 흐름)가 처리
  Object.entries(Persona.FIX).forEach(([pid, F]) => {
    const R = F.release; if (!R || today !== R.on || R.by === App.state.teamId) return;
    const hit = Player.find(pid); if (!hit || hit.t.id !== R.by) return;
    Market.free(hit.p); Lapse.add(hit.p, hit.t); Squad.apply(); Lapse.thank(pid, true);
  });
});
