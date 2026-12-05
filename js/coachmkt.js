// 코치 스토브리그 (0.4.0): 다른 구단 코칭스태프도 계약이 끝나면 재계약 · 결별을 정하고, 스토브리그에 FA 코치를 영입한다
//   예전: AI 구단 코치는 거의 자동 1년 연장 (일부만 FA), FA 코치를 데려가는 일은 1년에 한 번 있을까 말까였다
//   만료: 구단 눈높이(명성) 대비 코치 실력으로 재계약 여부를 정한다 (헤드 코치는 조금 더 붙잡는다). 구단보다 실력이 확실히 좋은 코치는 더 큰 무대를 찾아 떠나기도 한다
//   영입: 스토브리그 동안 코치가 모자라거나 헤드 코치를 잃은 구단이 FA 코치(무소속 · 코치 풀)를 데려간다. 우승을 노리는 구단은 가장 약한 코치를 더 나은 FA로 바꾸기도 한다
//   코치도 구단을 고른다: 명성이 자기 실력에 한참 못 미치는 구단은 거절할 수 있다. 우리 구단도 같은 FA 코치를 두고 경쟁한다 (코치 찾기)
const CoachMkt = {
  r(k) { return G.rand((App.state.seed || '') + ':cm:' + k, 'cm'); },
  st() { const s = StaffC.st(); s.since ||= {}; s.needHead ||= {}; return s; },
  ai() { return App.db.teams.filter(t => t.id !== App.state.teamId && (t.staff || []).length); },
  q(t) { return 7 + Fame.team(t) * .06; },                                   // 구단 눈높이 (코치 능력치 평균 기준, 7~13)
  stats(c, t) { return StaffC.st().stats[c.id] || c.stats || Coach.of(c, t); },
  v(c, t) { return StaffC.sum(this.stats(c, t)) / 4; },
  want(t) { return Fame.team(t) >= 70 ? 4 : 3; },                            // 구단이 두고 싶은 코치 수
  head(t, c) { return Coach.headOf(t) === c; },

  // ---------- 사전 계약 (0.6.0): 계약 만료 90일 안의 다른 팀 코치와 미리 합의 → 만료되면 바로 우리 팀으로 ----------
  PRE_DAYS: 90,
  pre(id) { const x = (this.st().pre ||= {})[id]; return x && x.team === App.state.teamId ? x : null; },
  pending() { return Object.values(this.st().pre || {}).filter(x => x.team === App.state.teamId).length; },
  preJoin(p, from, today) {
    const s = this.st(), x = this.pre(p.id); if (!x) { if (s.pre) delete s.pre[p.id]; return false; }
    const my = Roster.team(); delete s.pre[p.id];
    if (!my || App.state.unemployed || (my.staff || []).length >= StaffC.MAX) {
      Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} 코치 사전 계약 무산`, body: `코칭스태프가 이미 ${StaffC.MAX}명이라 ${p.name} 코치가 합류하지 못했습니다. 코치는 FA 시장에 나옵니다.` });
      return false;
    }
    const head = from && Coach.headOf(from) === p;
    if (from) { delete Contract.st().contracts[p.id]; if (head) s.needHead[from.id] = 1; }
    StaffC.move(p, from ? from.id : x.fromFree || null, my.id, { salary: x.salary, end: Contract.addYears(Contract.seasonEnd(my), x.years), years: x.years });
    delete s.since[p.id];
    Market.post(`[오피셜] ${my.short}, ${p.name} 코치 합류 (사전 계약)`, `${from ? `${from.name}과의 계약이 끝난 ` : ''}${p.name} 코치가 사전 계약대로 ${my.name}에 합류했습니다. 계약 ${x.years}년.`, null);
    Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} 코치가 합류했습니다`, link: 'club-staff', body: `사전 계약한 ${p.name} 코치가 오늘 코칭스태프에 합류했습니다.` });
    return true;
  },
  // 사전 계약한 코치가 만료 전에 소속 팀에서 풀렸으면(코칭스태프 개편 등) 바로 데려온다
  preSweep(today) {
    Object.keys(this.st().pre || {}).forEach(id => {
      if (App.db.teams.some(t => (t.staff || []).some(c => c.id === id))) return;
      const c = this.pool().find(x => x.c.id === id); if (c) { this.st().pre[id].fromFree = c.from; this.preJoin(c.c, null, today); } else delete this.st().pre[id];
    });
  },

  // ---------- 만료: 재계약 or 결별 ----------
  expire(today) {
    const s = this.st();
    this.ai().forEach(t => { const H = Coach.headOf(t); [...t.staff].forEach(p => {
      const c = Contract.of(p, t); if (!c.end || Contract.due(c.end) >= today) return;
      if (this.preJoin(p, t, today)) return;   // 우리와 사전 계약한 코치: 재계약 없이 바로 합류
      const v = this.v(p, t), q = this.q(t), head = H === p;   // 헤드 코치는 처리 전에 정한다 (한 명이 떠나면 다음 코치가 헤드로 잡혀 줄줄이 '헤드 코치 결별'이 되던 문제)
      let keep = .75 + Math.max(-.3, Math.min(.15, (v - q) * .08));
      if (head) keep += .1;
      const leave = v >= q + 2.5 && this.r(p.id + c.end + 'lv') < .35;      // 더 큰 무대를 찾아 떠난다
      if (!leave && this.r(p.id + c.end + 'kp') < keep) {
        const y = this.r(p.id + c.end + 'y') < .5 ? 1 : 2, end = Contract.addYears(c.end, y);
        const salary = Contract.r1(Math.max(c.salary || 0, StaffC.salaryFor(this.stats(p, t), t)) * (1 + Math.max(0, v - q) * .03));
        Contract.put(p.id, { ...c, salary, end, years: y }, 'renew'); p.contractEnd = end;
        if (head && ['LCK', 'LPL'].includes(t.league)) Market.post(`[오피셜] ${t.short}, ${p.name} 헤드 코치와 재계약`, `${Sim.josa(t.name, '이', '가')} ${p.name} 헤드 코치와 ${y}년 재계약을 맺었습니다.`, null);
        return;
      }
      if (head) s.needHead[t.id] = 1;
      delete Contract.st().contracts[p.id]; StaffC.move(p, t.id, null); s.since[p.id] = today;
      Market.post(`[FA] ${p.name}${head ? ' 헤드' : ''} 코치, ${Sim.josa(t.short, '과', '와')} 결별`, `${t.name}의 ${p.name}${head ? ' 헤드' : ''} 코치가 ${leave ? '더 큰 무대에 도전하겠다며 재계약하지 않고' : '재계약하지 않고'} FA 코치 시장에 나왔습니다.`, null);
    }); });
  },

  // ---------- FA 코치 목록 (무소속 + 코치 풀) ----------
  pool() {
    const s = this.st(), out = [];
    ((App.db.free || {}).players || []).filter(p => p.role === 'COACH' && !(s.rem.free || {})[p.id]).forEach(c => out.push({ c, from: 'free' }));
    s.pool.forEach(c => out.push({ c, from: null }));
    return out;
  },
  // 막 FA가 된 코치는 며칠 동안 AI 구단이 데려가지 않는다 (만료 다음 날 바로 팔려 우리 구단이 문의조차 못 하던 문제)
  HOLD: 5,
  fresh(c, today) { const d = this.st().since[c.id]; return !!d && Fmt.daysBetween(d, today) < this.HOLD;
  },
  // 코치가 이 구단을 받아들이나: 명성이 실력에 한참 못 미치면 망설인다
  accepts(c, t, v, today) { return !this.pre(c.id) && this.local(c, t) && (this.q(t) >= v - 2.5 || this.r(c.id + t.id + today + 'ac') < .25); },
  // 지역: LCK는 한국인 코치, LPL은 중국 · 한국 코치를 쓴다 (유럽 코치가 LCK 팀으로 가던 문제)
  local(c, t) { const n = c.nation || 'South Korea'; return t.league === 'LCK' ? n === 'South Korea' : t.league === 'LPL' ? ['China', 'South Korea', 'Taiwan'].includes(n) : true; },
  sign(x, t, today, head) {
    const s = this.st(), st = { ...this.stats(x.c, t) }; if (head) st.head = true;
    s.stats[x.c.id] = st; delete s.since[x.c.id];
    const y = this.r(x.c.id + today + 'sy') < .5 ? 1 : 2;
    StaffC.move(x.c, x.from, t.id, { salary: StaffC.salaryFor(st, t), end: Contract.addYears(Contract.seasonEnd(t), y), years: y });
    if (head) delete s.needHead[t.id];
    Market.post(head ? `[오피셜] ${t.short}, ${x.c.name} 헤드 코치 선임` : `[오피셜] ${t.short}, ${x.c.name} 코치 영입`, `${Sim.josa(t.name, '이', '가')} ${x.from === 'free' || x.c.made ? 'FA ' : ''}${Sim.josa(x.c.name, '과', '와')} ${y}년 계약을 맺었습니다.${head ? ' 새 시즌 코칭스태프를 이끕니다.' : ''}`, null);
  },
  // ---------- 스토브리그: 빈자리 · 헤드 코치 · 업그레이드 ----------
  shop(today) {
    if (!Market.stove(today)) return;
    const s = this.st(), last = Schedule.events.some(e => e.kind === 'stove' && e.end === today);
    // 스토브리그가 열리면 새 FA 코치가 시장에 나온다 (2군 코치 출신 · 은퇴 선수 출신) — 없으면 몇 년 뒤 FA 코치가 바닥난다
    if (Engine.once('cmSeed:' + today.slice(0, 4) + (+today.slice(5, 7) >= 9 ? 'b' : 'a'))) {
      const F = ['draft', 'tactic', 'develop', 'manage', 'any'];
      for (let i = 0; i < 8; i++) { const c = StaffC.gen(F[i % 5], i === 0 ? 13.5 + this.r(today + 'sq' + i) * 2.5 : 9.5 + this.r(today + 'sq' + i) * 4, 'cms' + today + i); /* 0.6.0: 실제 LCK 코치 평균(능력치 14 안팎)에 견줄 만하게 — 예전 8~11.5는 쓸 데가 없었다. 한 명은 상위권 */ if (i % 4 === 3) c.nation = 'China'; else c.nation = 'South Korea'; s.stats[c.id] = c.stats; const { stats, kind, ...o } = c; s.pool.push(o); s.since[c.id] = today; }
    }
    this.ai().concat(App.db.teams.filter(t => t.id !== App.state.teamId && !(t.staff || []).length && ['LCK', 'LPL', 'LEC', 'LCS'].includes(t.league))).forEach(t => {
      t.staff ||= [];
      const needHead = !!s.needHead[t.id], short = t.staff.length < this.want(t);
      if (!last && this.r(t.id + today + 'go') > .2) return;              // 스토브리그 동안 고르게
      const L = this.pool().map(x => ({ ...x, v: this.v(x.c, t) })).filter(x => !this.fresh(x.c, today) && this.accepts(x.c, t, x.v, today)).sort((a, b) => b.v - a.v);
      if ((needHead || short) && t.staff.length < StaffC.MAX) {
        const pick = needHead ? L[0] : L.find(x => x.v >= this.q(t) - 3) || (last ? L[0] : null);
        if (pick) { this.sign(pick, t, today, needHead); return; }
      }
      // 우승 도전 구단: 가장 약한 코치보다 확실히 나은 FA가 있으면 바꾼다 (스토브리그에 한 번)
      if (!short && Market.style(t) === 'contend' && L.length) {
        const worst = t.staff.filter(c => !this.head(t, c)).map(c => ({ c, v: this.v(c, t) })).sort((a, b) => a.v - b.v)[0];
        if (worst && L[0].v >= worst.v + 2 && Engine.once('cmUp:' + t.id + ':' + today.slice(0, 4))) {
          delete Contract.st().contracts[worst.c.id]; StaffC.move(worst.c, t.id, null); s.since[worst.c.id] = today;
          Market.post(`[오피셜] ${t.short}, ${Sim.josa(worst.c.name, '과', '와')} 결별`, `${Sim.josa(t.name, '이', '가')} 코칭스태프를 개편합니다. ${worst.c.name} 코치는 FA 코치 시장에 나옵니다.`, null);
          this.sign(L[0], t, today, false);
        }
      }
      // 스토브리그 마지막 날까지 코치가 2명이 안 되면 새 코치(2군 코치 출신 등)를 뽑는다
      if (last) while (t.staff.length < 2) { const g = StaffC.gen('any', this.q(t) - 1, today + t.id + t.staff.length); this.sign({ c: g, from: null }, t, today, !!s.needHead[t.id]); }
      if (last) delete s.needHead[t.id];
    });
    // 1년 넘게 팀을 못 찾은 FA 코치(생성 코치)는 조용히 떠난다 (코치 풀이 끝없이 커지지 않게)
    if (last) s.pool = s.pool.filter(c => !(c.made && s.since[c.id] && Fmt.daysBetween(s.since[c.id], today) > 400));
  },
};
(() => {
  const ex0 = Market.expire.bind(Market);
  Market.expire = function (today) { try { CoachMkt.expire(today); } catch (e) { console.warn('[cm]', e); } return ex0(today); };   // 만료된 AI 코치를 먼저 처리 (예전 자동 1년 연장은 남은 코치가 없어 건너뛴다)
  Engine.on(today => { if (!App.db || !App.db.free) return; try { CoachMkt.preSweep(today); CoachMkt.shop(today); } catch (e) { console.warn('[cm]', e); } });
})();
