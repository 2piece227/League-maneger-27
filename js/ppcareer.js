// 선수 프로필 탭: 프로필 · 팀 경력 · 우승 경력
//   팀 경력: 지금 팀(입단일: Fame.joined) + 게임 중 떠난 팀(Persona.hist = App.state.careerT). 실제 과거 경력은 data/careers.json이 생기면 붙인다
//   우승 경력: Awards 수상 기록(App.state.aw.hon). 대회 우승(worlds · intl · league)은 트로피, 나머지는 개인 수상
const PPCareer = {
  HOW: { expired: '계약 만료', released: '방출', moved: '이적', traded: '트레이드' },
  TEAMK: ['worlds', 'intl', 'league'],
  team(id) { return (App.db.teams || []).find(t => t.id === id) || null; },
  ym(d) { return d ? d.slice(0, 7).replace('-', '.') : '?'; },
  real(p) { return ((App.db.careers || {})[p.id]) || []; },   // 나중에 수집 데이터: [{team, name, from, to}]
  rows(p, t) {
    const R = [];
    if (!p.free && t && t.id !== 'free') R.push({ t, from: Fame.joined(p), to: null, now: true });
    const H = Persona.hist(p).slice().reverse();
    let next = R.length ? R[0].from : Clock.today();
    H.forEach(h => { const tt = this.team(h.team), from = h.yrs ? Store.addDays(h.to, -Math.round(h.yrs * 365)) : null; R.push({ t: tt, name: tt ? null : h.team, from, to: h.to, how: this.HOW[h.how] || '' }); next = from; });
    this.real(p).filter(x => !R.some(r => r.t && r.t.id === x.team && r.from && x.from && r.from.slice(0, 4) === x.from.slice(0, 4))).forEach(x => R.push({ t: this.team(x.team), name: x.name, from: x.from, to: x.to, real: true }));
    return R;
  },
  yrs(a, b) { if (!a) return ''; const d = Fmt.daysBetween(a, b || Clock.today()) / 365; return d < 1 ? `${Math.max(1, Math.round(d * 12))}개월` : `${Math.round(d * 10) / 10}년`; },
  careerHtml(p, t) {
    const R = this.rows(p, t);
    if (!R.length) return '<p class="ms-none">팀 경력이 없습니다.</p>';
    return `<div class="pc-tl">${R.map(r => `<div class="pc-row ${r.now ? 'now' : ''}">
        <i class="pc-dot"></i>
        <div class="pc-logo">${r.t ? G.team(r.t, 'sm') : '<span class="team-badge sm">?</span>'}</div>
        <div class="pc-main"><b>${UI.esc(r.t ? r.t.name : r.name || '알 수 없음')}</b><span>${this.ym(r.from)} ~ ${r.now ? '현재' : this.ym(r.to)}${r.t && r.t.league ? ` · ${r.t.league}` : ''}</span></div>
        <div class="pc-side"><b>${this.yrs(r.from, r.to)}</b>${r.now ? '<em class="g">소속</em>' : r.how ? `<em>${r.how}</em>` : ''}</div>
      </div>`).join('')}</div>
      <p class="pc-note">게임 시작 전 경력은 추후 실제 기록으로 채워집니다.</p>`;
  },
  ICON: { worlds: '🏆', intl: '🌐', league: '🥇', fmvp: '⭐', mvp: '👑', roty: '🌱', ap1: '①', ap2: '②', ap3: '③' },
  trophyHtml(p) {
    const L = Awards.of(p.id), team = L.filter(h => this.TEAMK.includes(h.k)), ind = L.filter(h => !this.TEAMK.includes(h.k));
    if (!L.length) return '<div class="pc-empty"><b>🏆</b><span>아직 우승 기록이 없습니다.</span><small>게임에서 우승하면 여기에 쌓입니다.</small></div>';
    const grp = {}; team.forEach(h => { const k = h.label.replace(/^\d{4}\s*/, '').replace(/ 우승$/, ''); (grp[k] ||= []).push(h); });
    const order = Object.entries(grp).sort((a, b) => this.TEAMK.indexOf(a[1][0].k) - this.TEAMK.indexOf(b[1][0].k) || b[1].length - a[1].length);
    return `${order.length ? `<div class="pc-case">${order.map(([k, hs]) => `<div class="pc-cup ${hs[0].k}"><i>${this.ICON[hs[0].k]}</i><b>${UI.esc(k)}</b><span>×${hs.length}</span></div>`).join('')}</div>` : ''}
      <h4>연도별 기록</h4>
      <div class="pc-list">${L.map(h => { const tt = h.team && this.team(h.team); return `<div class="pc-li ${h.k}"><span>${h.y}</span><i>${this.ICON[h.k] || '·'}</i><b>${UI.esc(h.label)}</b><em>${tt ? UI.esc(tt.short) : ''}</em></div>`; }).join('')}</div>
      ${ind.length ? '' : ''}`;
  },
};
// 수상 기록에 그때 소속팀을 남긴다 (예전 기록은 팀 없이 표시)
(() => {
  const give = Awards.give.bind(Awards);
  Awards.give = (pid, Y, k, label) => { give(pid, Y, k, label); const h = (Awards.st().hon[pid] || []).find(x => x.label === label); const f = Player.find(pid); if (h && !h.team && f && f.t) h.team = f.t.id; };
  const open = Player.open.bind(Player);
  Player.open = async function (id) {
    await open(id);
    const back = document.querySelector('.pp-back'), pp = back && back.querySelector('.pp'), hit = this.find(id);
    if (!pp || !hit) return;
    const { p, t } = hit, head = pp.querySelector('.pp-head'), foot = pp.querySelector('.pp-foot');
    const prof = document.createElement('div'); prof.className = 'pc-pane on'; prof.dataset.tab = 'prof';
    [...pp.children].filter(x => x !== head && x !== foot && !x.classList.contains('pp-x')).forEach(x => prof.appendChild(x));
    const n = Awards.of(p.id).filter(h => PPCareer.TEAMK.includes(h.k)).length;
    const tabs = document.createElement('div'); tabs.className = 'pc-tabs';
    tabs.innerHTML = `<button class="on" data-tab="prof">프로필</button><button data-tab="car">팀 경력</button><button data-tab="cup">우승 경력${n ? ` <small>${n}</small>` : ''}</button>`;
    const car = document.createElement('div'); car.className = 'pc-pane'; car.dataset.tab = 'car';
    const cup = document.createElement('div'); cup.className = 'pc-pane'; cup.dataset.tab = 'cup';
    head.after(tabs); tabs.after(prof, car, cup);
    tabs.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tab === 'car' && !car.innerHTML) car.innerHTML = PPCareer.careerHtml(p, t);
      if (b.dataset.tab === 'cup' && !cup.innerHTML) cup.innerHTML = PPCareer.trophyHtml(p);
      tabs.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      pp.querySelectorAll('.pc-pane').forEach(x => x.classList.toggle('on', x.dataset.tab === b.dataset.tab));
    };
  };
})();
