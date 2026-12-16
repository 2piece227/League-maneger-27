// 은퇴 선수: 영입 › 찾기 › 은퇴 선수 + 은퇴한 선수 프로필 (팀 경력 · 우승 경력)
//   은퇴하면 로스터에서 빠져 Player.find로는 못 찾는다 → Life.st().retired에 남긴 정보(js/life.js)로 따로 보여 준다
//   예전 세이브의 은퇴 기록은 이름 · 포지션 · 팀 · 나이 · OVR만 있다 (사진 · 국적은 기본 데이터에서 찾을 수 있으면 채운다)
const Retired = {
  WHY: { age: '은퇴', military: '입대 전 은퇴', unsigned: '팀을 못 찾고 은퇴', service: '전역 후 은퇴' },
  f: { q: '', role: 'ALL', year: 'ALL', sort: 'date' },
  // 게임 시작 때 데이터(_o · 원본)에서 사진 · 국적 등을 찾아 채운다
  base(id) { const F = App.db && App.db.free, all = [...((F && F._base) || []), ...((App.db && App.db.base) || [])]; return all.find(p => p.id === id) || null; },
  list() {
    const R = (typeof Life !== 'undefined' ? Life.st().retired : {}) || {};
    return Object.entries(R).map(([id, r]) => { const b = r.nation ? null : this.base(id); return { id, name: r.name || id, role: r.role, nation: r.nation || (b && b.nation) || '', photo: r.photo || (b && b.photo) || null, realName: r.realName || (b && b.realName) || '', nativeName: r.nativeName || (b && b.nativeName) || '', birthdate: r.birthdate || (b && b.birthdate) || '', age: r.age, ovr: r.ovr, team: r.team, sub: r.sub, date: r.date || '', why: r.why }; })
      .filter(x => x.role && x.role !== 'COACH');
  },
  team(id) { return id && id !== 'free' ? (App.db.teams || []).find(t => t.id === id) || null : null; },
  p(x) { return { id: x.id, name: x.name, role: x.role, nation: x.nation, photo: x.photo, realName: x.realName, nativeName: x.nativeName, birthdate: x.birthdate, age: x.age, ovr: x.ovr, free: true, retired: true }; },
  render(el) {
    const L0 = this.list(), years = [...new Set(L0.map(x => x.date.slice(0, 4)).filter(Boolean))].sort().reverse(), f = this.f;
    const L = L0.filter(x => (f.role === 'ALL' || x.role === f.role) && (f.year === 'ALL' || x.date.startsWith(f.year)) && (!f.q || x.name.toLowerCase().includes(f.q.toLowerCase()) || (x.nativeName || '').includes(f.q)))
      .sort((a, b) => f.sort === 'ovr' ? (b.ovr || 0) - (a.ovr || 0) : f.sort === 'titles' ? this.cups(b) - this.cups(a) : b.date.localeCompare(a.date) || (b.ovr || 0) - (a.ovr || 0));
    const sel = (k, opts) => `<select class="ch-sort" data-f="${k}">${opts.map(([v, l]) => `<option value="${v}" ${f[k] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    el.innerHTML = `<div class="cr-page">
      ${Career.head('은퇴 선수', '이 커리어에서 은퇴한 선수들. 행을 누르면 팀 경력 · 우승 경력을 볼 수 있습니다.')}
      <div class="ch-bar">
        <input class="ch-search rt-q" type="search" placeholder="이름 검색" value="${UI.esc(f.q)}">
        ${sel('role', [['ALL', '모든 포지션'], ...G.ROLES.map(r => [r, G.ROLE_KO[r]])])}
        ${sel('year', [['ALL', '모든 해'], ...years.map(y => [y, y + '년'])])}
        ${sel('sort', [['date', '최근 은퇴 순'], ['ovr', '은퇴 때 OVR 순'], ['titles', '우승 많은 순']])}
        <span class="ch-count">${L.length}명</span>
      </div>
      <div class="card rs-table-wrap" style="padding:0"><table class="rs-table rt-table"><thead><tr><th>선수</th><th>마지막 팀</th><th>포지션</th><th class="num">은퇴 나이</th><th class="num">OVR</th><th>은퇴</th><th class="num">우승</th></tr></thead><tbody>
      ${L.map(x => { const t = this.team(x.team), n = this.cups(x); return `<tr data-rid="${UI.esc(x.id)}" style="cursor:pointer"><td><div class="pl-cell">${G.face(this.p(x), 'pl-ph')}<div><b>${UI.esc(x.name)}</b><small class="pl-real">${UI.esc(x.nativeName || x.realName || '')}</small></div></div></td>
        <td>${t ? `<span class="fx-team">${G.team(t, 'xs')}<b>${UI.esc(x.sub || t.short)}</b></span>` : '<span class="cr-dim">FA</span>'}</td>
        <td>${x.role ? G.pos(x.role) : '-'}</td><td class="num">${x.age || '-'}</td><td class="num">${x.ovr ? G.ovr(x) : '-'}</td>
        <td><small>${x.date ? x.date.slice(0, 7).replace('-', '.') : '-'} · ${this.WHY[x.why] || '은퇴'}</small></td><td class="num">${n || '<span class="cr-dim">-</span>'}</td></tr>`; }).join('') || '<tr><td colspan="7" class="ms-none" style="text-align:center;padding:30px">아직 은퇴한 선수가 없습니다. 시즌이 끝나면(월즈 결승 다음 날) 은퇴하는 선수가 생깁니다.</td></tr>'}
      </tbody></table></div></div>`;
    UI.lazyRows && UI.lazyRows($('.rt-table tbody', el));
    $$('select[data-f]', el).forEach(s => s.onchange = () => { f[s.dataset.f] = s.value; this.render(el); });
    const q = $('.rt-q', el); q.onchange = e => { f.q = e.target.value; this.render(el); };
    $('.rt-table', el).onclick = e => { const r = e.target.closest('[data-rid]'); if (r) this.open(r.dataset.rid); };
  },
  cups(x) { return typeof PPCareer !== 'undefined' ? PPCareer.titles({ id: x.id }).filter(h => PPCareer.TEAMK.includes(h.k)).length : 0; },
  // 은퇴 선수 프로필: 기본 정보 + 팀 경력 + 우승 경력 (Player.open과 같은 창 모양)
  async open(id) {
    const x = this.list().find(r => r.id === id); if (!x) return;
    if (typeof PPCareer !== 'undefined') await PPCareer.load();
    const p = this.p(x), t = this.team(x.team);
    document.querySelectorAll('.pp-back').forEach(b => b.remove());
    const back = document.createElement('div'); back.className = 'pp-back';
    back.innerHTML = `<div class="pp" role="dialog" aria-modal="true">
        <button class="pp-x" aria-label="닫기">×</button>
        <div class="pp-head" style="--c:${(t && t.color) || '#555'}">
          <div class="pp-photo-wrap">${G.face(p, 'pp-photo')}</div>
          <div class="pp-id">
            <div class="pp-team"><span class="ct-st fa">은퇴</span><span>${x.date ? Fmt.dayLabel(x.date) : ''} · ${this.WHY[x.why] || '은퇴'}</span></div>
            <h2>${x.ovr ? G.ovr(x, 'xl') : ''}${UI.esc(x.name)}</h2>
            <div class="pp-sub">${UI.esc(x.nativeName || x.realName || '')}</div>
            <div class="pp-tags">${x.role ? G.pos(x.role, true) : ''}${x.nation ? `<span class="nat">${G.flag(x.nation)} ${G.nationName(x.nation)}</span>` : ''}${x.age ? `<span>은퇴 때 ${x.age}세</span>` : ''}</div>
          </div>
        </div>
        <div class="pc-tabs"><button class="on" data-tab="car">팀 경력</button><button data-tab="cup">우승 경력${this.cups(x) ? ` <small>${this.cups(x)}</small>` : ''}</button></div>
        <div class="pc-pane on" data-tab="car" style="padding:16px 24px">${typeof PPCareer !== 'undefined' ? PPCareer.careerHtml(p, null) : ''}</div>
        <div class="pc-pane" data-tab="cup" style="padding:16px 24px">${typeof PPCareer !== 'undefined' ? PPCareer.trophyHtml(p) : ''}</div>
        <div class="pp-foot"><span class="cr-dim" style="font-size:12px">마지막 소속: ${t ? UI.esc(x.sub || t.name) : 'FA'}${x.birthdate ? ` · 생년월일 ${x.birthdate.replace(/-/g, '.')}` : ''}</span></div>
      </div>`;
    document.body.appendChild(back);
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('click', e => { if (e.target === back || e.target.closest('.pp-x')) close(); });
    const tabs = back.querySelector('.pc-tabs');
    tabs.onclick = e => { const b = e.target.closest('button'); if (!b) return; tabs.querySelectorAll('button').forEach(y => y.classList.toggle('on', y === b)); back.querySelectorAll('.pc-pane').forEach(y => y.classList.toggle('on', y.dataset.tab === b.dataset.tab)); };
  },
};
Views['recruit-retired'] = el => Retired.render(el);
// 뉴스 · 기록 등에서 은퇴한 선수를 누르면 (로스터에 없어 그냥은 안 열림) 은퇴 선수 프로필로
(() => {
  const open = Player.open;
  Player.open = function (id, ...a) {
    if (id && typeof Life !== 'undefined' && Life.st().retired[id] && !Player.find(id)) return Retired.open(id);
    return open.call(this, id, ...a);
  };
})();
