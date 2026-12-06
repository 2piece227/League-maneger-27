// 판타지: 상대 AI 팀도 "강화"한다 — 내 팀이 강해질수록 리그 상위 팀 선수에게 강화 단계(+1 ~ +10)가 붙는다
//   강화 OVR은 내 카드와 같은 표 (Fantasy.UP: +10 = OVR +25)
//   매주(월요일) 한 번: 내 주전 평균 OVR(M)을 재서 리그마다 목표선을 정한다
//     리그 1위(지금 전력 순) 목표 = M + 리그 보정(LCK +1 · LPL 0 · LEC −2 · LCS −4) + 연패 보호, 2위부터 순위마다 −3
//     선수마다 목표까지 모자란 만큼 강화 단계를 정하되, 한 주에 +1씩만 오른다 (천천히 따라온다) · 내려가지는 않는다
//   내 팀이 나가는 국제대회 상대(다른 리그 팀)도 그 팀 리그의 보정으로 같이 계산한다
//   저장: App.state.fantasy.ai = { 선수 id: 단계 }, aiWk = 마지막으로 계산한 주
//   선수 능력치는 건드리지 않는다 — 경기 엔진이 읽는 OVR에만 강화분을 얹는다 (성장 · 노쇠 기록에 섞이지 않게)
const FzAI = {
  OFF: { LCK: 1, LPL: 0, LEC: -2, LCS: -4 }, GAP: 3,
  A() { const F = Fantasy.F(); return (F.ai ||= {}); },
  lv(p) { return (p && Fantasy.on() && this.A()[p.id]) || 0; },
  base(p) { return p._fzUp != null && p.ovr === p._fzOvr ? p._fzBase : p.ovr; },

  // 강화분을 OVR에 얹는다 (Squad.apply 뒤 · 하루마다). 여러 번 불러도 한 번만 얹힌다
  apply() {
    if (!Fantasy.on() || !App.db) return;
    const A = this.A(), my = Fantasy.F().team;
    const one = p => {
      if (!p || p.fz || p.role === 'COACH' || p.ovr == null) return;
      const lv = A[p.id] || 0; if (!lv && p._fzUp == null) return;
      const b = this.base(p), up = Fantasy.UP[lv] || 0;
      p._fzBase = b; p._fzUp = up; p.ovr = p._fzOvr = b + up; p.lv = lv;
    };
    App.db.teams.forEach(t => { if (t.id !== my) [...t.players, ...(t.cl || [])].forEach(one); });
    ((App.db.free || {}).players || []).forEach(one);
  },

  // 모자란 OVR → 강화 단계 (목표를 넘지 않는 가장 높은 단계)
  need(d) { if (d <= 0) return 0; let i = 0; while (i < 10 && Fantasy.UP[i + 1] <= d) i++; return i; },
  monday(d) { const t = new Date(d + 'T00:00:00Z'), w = (t.getUTCDay() + 6) % 7; return Store.addDays(d, -w); },

  week() {
    if (!Fantasy.on() || !App.db) return;
    const F = Fantasy.F(), today = Clock.today(), wk = this.monday(today);
    if (F.aiWk === wk) return; F.aiWk = wk;
    const my = App.db.teams.find(t => t.id === F.team); if (!my) return;
    const M = Fantasy.avg(Fantasy.starters(my));
    // 연패 보호: 최근 10경기 승률이 40% 아래면 목표 −2, 80% 위면 +2
    const fm = typeof Match !== 'undefined' ? Match.form(my.id, 10) : [], wr = fm.length >= 5 ? fm.filter(x => x === 'W').length / fm.length : .6;
    const adj = wr < .4 ? -2 : wr > .8 ? 2 : 0;
    // 대상: 내 리그 + 내가 나가는 (곧 열리는) 국제대회 참가 팀
    const ids = new Set(App.db.teams.filter(t => t.league === my.league).map(t => t.id)), b = App.state.brk || {};
    (Schedule.events || []).filter(e => e.league === 'INTL' && !e.past && (b[e.id] || []).includes(my.id) && today <= e.end && Store.addDays(today, 14) >= e.start)
      .forEach(e => (b[e.id] || []).forEach(id => ids.add(id)));
    ids.delete(my.id);
    const A = this.A(), ups = [];
    const byLg = {};
    App.db.teams.filter(t => ids.has(t.id)).forEach(t => (byLg[t.league] ||= []).push(t));
    Object.entries(byLg).forEach(([lg, ts]) => {
      const st = t => Fantasy.starters(t), bavg = t => { const s = st(t); return s.length ? s.reduce((a, p) => a + this.base(p), 0) / s.length : 0; };
      ts.sort((x, y) => bavg(y) - bavg(x)).forEach((t, i) => {
        const tgt = M + (this.OFF[lg] ?? -2) + adj - this.GAP * i;
        st(t).forEach(p => {
          const want = this.need(tgt - this.base(p)), cur = A[p.id] || 0;
          if (want > cur) { A[p.id] = cur + 1; ups.push([t, p, cur + 1]); }
        });
      });
    });
    this.apply();
    if (ups.length) {
      const top = ups.sort((x, y) => y[2] - x[2]).slice(0, 8);
      Inbox.push({ from: { name: '판타지 리그', role: 'board' }, subject: `이번 주 상대 팀 강화 소식 — ${ups.length}명 강화`, priority: 'normal', link: 'match-next',
        body: `내 팀 주전 평균 OVR ${M.toFixed(1)}에 맞춰 상대 팀들이 카드를 강화했습니다.\n\n${top.map(([t, p, lv]) => `· ${t.short || t.name} ${p.name} (${p.role}) → +${lv}`).join('\n')}${ups.length > top.length ? `\n· 외 ${ups.length - top.length}명` : ''}\n\n경기 전 화면에서 라인별 카드를 비교할 수 있습니다.` });
    }
  },

  // ---------- 경기 전 카드 비교 ----------
  cardOf(p, t) {
    if (p.fz) { const c = Fantasy.card(p.fz); if (c) return Fantasy.view(c); }
    return { id: p.id, name: p.name, role: p.role, ovr: p.ovr, lv: p.fz ? 0 : this.lv(p), photo: p.photo, nation: p.nation, team: t, league: t.league, trait: null };
  },
  odds(a, b) { return Math.max(1, Math.min(99, Math.round(100 / (1 + Math.exp(-(a - b) / 4))))); },   // 대략 — 평균 OVR 차이만 본다
  vsHtml(my, opp) {
    const L = Draft.lineup(my), R = Draft.lineup(opp), av = l => Fantasy.avg(l.filter(Boolean));
    const ma = av(L), oa = av(R), pct = this.odds(ma, oa);
    const rows = G.ROLES.map((r, i) => {
      const a = L[i], b = R[i], d = (a ? a.ovr : 0) - (b ? b.ovr : 0);
      return `<div class="vs-row"><div class="vs-c">${a ? Packs.card(this.cardOf(a, my), 'xs') : '<div class="vs-empty">공석</div>'}</div>
        <div class="vs-mid"><span class="vs-role">${G.pos(r)}</span><b class="${d > 0 ? 'up' : d < 0 ? 'dn' : ''}">${d > 0 ? '+' : ''}${d}</b></div>
        <div class="vs-c">${b ? Packs.card(this.cardOf(b, opp), 'xs') : '<div class="vs-empty">공석</div>'}</div></div>`;
    }).join('');
    return `<div class="vs">
      <div class="vs-top"><div>${G.team(my, 'md')}<b>${UI.esc(my.short || my.name)}</b><small>평균 ${ma.toFixed(1)}</small></div>
        <div class="vs-odds"><small>예상 승률</small><b>${pct}%</b><i><u style="width:${pct}%"></u></i></div>
        <div>${G.team(opp, 'md')}<b>${UI.esc(opp.short || opp.name)}</b><small>평균 ${oa.toFixed(1)}</small></div></div>
      ${rows}
      <p class="vs-note">상대 카드의 <b>+숫자</b>는 강화 단계입니다. 내 팀이 강해질수록 상대도 매주 강화합니다 (리그 난이도: LCK 최상 · LPL 상 · LEC 중 · LCS 하).</p>
    </div>`;
  },
  _shown: {},
  // 경기로 → 밴픽 전에 한 번 카드 비교
  preMatch(go) {
    const m = Season.today(), my = Roster.team(); if (!m || !my) return go();
    const opp = App.db.teams.find(t => t.id === (m.t1 === my.id ? m.t2 : m.t1));
    if (!opp || this._shown[m.id] || Draft.st()) return go();
    this._shown[m.id] = 1;
    const back = UI.modal({ title: '오늘의 매치업', body: this.vsHtml(my, opp), actions: [{ label: '나중에', onClick: () => { if (Router.current() === 'match-draft') Router.go('match-next'); } }, { label: '밴픽 시작', primary: true, onClick: () => { setTimeout(go, 0); } }] });
    back.querySelector('.modal').classList.add('vs-modal');
  },
};

// 연결: Squad.apply 뒤(Fantasy.inject) · 하루마다(Fantasy.daily) · 경기로(Draft.matchDay)
(() => {
  const inj = Fantasy.inject; Fantasy.inject = function (...a) { const r = inj.apply(this, a); try { FzAI.apply(); } catch (e) { console.warn('[fzai]', e); } return r; };
  const dly = Fantasy.daily; Fantasy.daily = function (...a) { const r = dly.apply(this, a); try { FzAI.week(); FzAI.apply(); } catch (e) { console.warn('[fzai]', e); } return r; };
  const md = Draft.matchDay; Draft.matchDay = function (...a) {
    if (!Fantasy.on() || Draft.missing().length) return md.apply(this, a);
    FzAI.preMatch(() => md.apply(Draft, a));
  };
})();
