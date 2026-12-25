// LC22 (레거시 2022) 카드 — 2022 시즌 4대 리그 선수 전원 (1군 · 2군)
//   명단 · OVR · 능력치 · 사진 · 팀은 data/lc22.json (tools/lc22-build.py가 레거시 모드 데이터로 만든다). 여기에는 선수를 적지 않는다
//   packs.js · fantasy.js를 고치지 않고 함수를 감싸서 더한다 (index.html에서 ap26.js 뒤)
const LC22 = {
  // false: 공개 전 — 데이터도 받지 않고 팩 · 확률표 · 컬렉션에 나오지 않는다. 미리 보기는 콘솔에서 LC22.preview()
  OPEN: true,
  // true: 컬렉션에만 연다 (팩 · 확률표에는 그대로 나오지 않는다). 데이터는 LC22 탭을 열 때 받는다. 새 구조(3.0.0)에서만
  COL: true, N: 656,   // N: 전체 장수 (데이터를 받기 전 표시용 · tools/lc22-build.py가 확인)
  BACK: { desc: '2022 시즌 그때의 실력 그대로 돌아온 카드입니다.', fx: ['2022년까지의 실제 챔피언 숙련도', 'OVR은 강화로만 오름'] },   // 카드 뒷면 문구
  // 2022에만 있는 전용 특성 (data/past/2022/traits.json과 같은 값). 나머지는 data/traits.json
  TR: [
    {"id": "shonen", "icon": "📖", "name": "소년 만화", "desc": "기적이 일어날 확률이 높아집니다. 불리한 경기를 뒤집는 힘이 커집니다.", "fx": {"behindScale": 2.5}, "exclusive": true},
    {"id": "ossns", "icon": "🧭", "name": "ㅇㅅㄴㅅ", "desc": "운영 능력치가 오릅니다.", "fx": {"at": {"mapAwareness": 2, "rotation": 2, "objective": 2, "vision": 1, "teamfight": 1}}, "exclusive": true},
    {"id": "perfectionist", "icon": "🎯", "name": "완벽주의", "desc": "컨디션의 영향이 커집니다. 컨디션이 좋으면 더 잘하고, 나쁘면 더 아쉽습니다.", "fx": {"formFx": 1.5}, "exclusive": true},
    {"id": "early-jungle", "icon": "⏱️", "name": "15분 세체정", "desc": "경기 시작 후 15분까지 기량이 오릅니다.", "fx": {"earlyOvr": 3}, "exclusive": true},
  ],
  data: null,
  load() { return this._ld ||= fetch('data/lc22.json').then(r => r.ok ? r.json() : null).then(d => { if (d) { this.data = d; this._L = null; Packs._pool = null; if (typeof Traits !== 'undefined') Traits.cache = null; } }).catch(() => { this._ld = null; }); },
  list() {
    if (!this.data) return []; if (this._L) return this._L;
    const D = this.data, U = u => u.replace('~', D.ph), keys = o => Object.keys(o), zip = (k, v) => Object.fromEntries(k.map((x, i) => [x, v[i]])), A = Attributes;
    const T = Object.fromEntries(Object.entries(D.teams).map(([id, [name, short, league, logo]]) => [id, { id, name, short, league, logo: U(logo) }]));
    return (this._L = D.players.map(([k, name, role, nation, tm, ovr, [t, o, m, s], ph, birthdate, cl, cp, tr]) => ({
      id: 'lc22-' + k, pid: '22-' + k, lc: 1, season: 'LC22', yy: 22, name, role, nation, team: T[tm], league: T[tm].league, ovr, photo: U(ph), birthdate, ...(cl ? { cl: 1 } : {}),
      attr: { physical: zip(keys(A.groups.physical.keys), t), macro: zip(keys(A.groups.macro.keys), o), mental: zip(keys(A.groups.mental.keys), m), role: zip(keys(A.role[role] || {}), s), hidden: {} },
      cp, tr: tr || [], champs: cp.slice().sort((a, b) => b[1] - a[1]).slice(0, 5).map(e => e[0]),
    })));
  },
  find(id) { return this.list().find(c => c.id === id) || null; },
  // 챔피언 숙련도: 2022년까지의 실제 기록으로 계산 (지금 선수 기록을 쓰지 않는다)
  mastery(c) {
    const M = MasteryModel, L = (c.cp || []).map(([ch, g, w, k, d, a, g26]) => { const e = { c: ch, g, w, k, d, a, g26 }, r = M.calc(e); return Object.assign(e, { xp: r.xp, mv: r.value, m: r.level, next: r.next, need: r.need, sig: false }); }).sort((a, b) => b.mv - a.mv || b.g - a.g);
    L.filter(e => e.m >= M.SIG_MIN).slice(0, M.SIG_MAX).forEach(e => { e.sig = true; }); return L;
  },
  card(c, cls = '') {
    const e = UI.esc, f = Packs.flagUrl(c.nation, 80), n = e(c.name.slice(0, 1));
    return `<div class="pk-card t-lc ${cls}" data-live="${e(c.id)}">
      <div class="pk-art">${c.photo ? `<img data-src="${e(c.photo)}" alt="" decoding="async" data-pf="${n}">` : `<i data-n="${n}">${n}</i>`}</div><i class="lc-shade"></i>
      <div class="pk-ovr"><b>${c.ovr}</b><span class="pk-pos">${c.role}</span>${c.lv ? `<em class="pk-lv l${c.lv >= 8 ? 3 : c.lv >= 5 ? 2 : 1}">${c.lv}</em>` : ''}</div>
      <div class="pk-name">${e(c.name)}</div>
      <div class="pk-meta">${f ? `<img class="pk-flag" data-src="${f}" alt="${e(G.nationName(c.nation))}">` : ''}${c.team && c.team.logo ? G.team(c.team, 'xs') : `<b>${e((c.team || {}).short || '')}</b>`}${Packs.lgMark(c.league)}</div>
    </div>`;
  },
  dress(ov, c) {
    ov.classList.add('lc'); ov.querySelectorAll('.ip-icon').forEach(x => { x.textContent = 'LC 22'; });
    const d = ov.querySelector('.ip-desc'), s = ov.querySelector('.ip-sfx'), b = ov.querySelector('.ip-bio');
    if (d) { d.textContent = this.BACK.desc || '문구 준비 중'; d.classList.toggle('lc-todo', !this.BACK.desc); }
    if (b) b.textContent = `${c.nation ? G.nationName(c.nation) + ' · ' : ''}${c.league} · OVR ${c.ovr} · 2022 ${c.cl ? '2군' : '1군'}`;
    if (s) { if (this.BACK.fx.length) s.innerHTML = '<b>카드 시즌 효과</b>' + this.BACK.fx.map(t => `<span>${UI.esc(t)}</span>`).join(''); else s.remove(); }
  },
  async preview(n = 60) {   // 개발용: OVR 높은 순으로 n장 (LC22.preview(999) = 전부)
    await this.load(); const L = this.list().slice().sort((a, b) => b.ovr - a.ovr).slice(0, n), ov = document.createElement('div'); ov.className = 'ap-prev';
    ov.innerHTML = `<button class="btn-ghost sm">닫기</button>${[[0, '1군'], [1, '2군']].map(([k, t]) => { const M = L.filter(c => !!c.cl === !!k); return M.length ? `<h3>${t} ${M.length}장</h3><div class="pk-grid">${M.map(c => this.card(c)).join('')}</div>` : ''; }).join('')}`;
    ov.onclick = e => { if (e.target.closest('button')) return ov.remove(); const k = e.target.closest('[data-live]'); if (k) { e.stopPropagation(); Packs.profile(this.find(k.dataset.live)); } };
    document.body.appendChild(ov); return L.length;
  },
};
{
  const P = { pool: Packs.pool, card: Packs.card, profile: Packs.profile, openAny: Packs.openAny, seaOf: Packs.seaOf, load: Packs.load };
  Object.assign(Packs, {
    load() { const a = P.load.call(this); return LC22.OPEN ? Promise.all([a, LC22.load()]) : a; },
    pool() { const o = P.pool.call(this); if (!o.lc) { o.lc = LC22.list(); if (LC22.OPEN) o.all = [...o.all, ...o.lc]; } return o; },
    card(c, cls) { return c && c.lc ? LC22.card(c, cls) : P.card.call(this, c, cls); },
    profile(x, o = {}) {
      if (!x || !x.lc) return P.profile.call(this, x, o);
      const n = document.querySelectorAll('.ip-stage').length, r = P.profile.call(this, x, { ...o, attr: o.attr || x.attr }), L = document.querySelectorAll('.ip-stage');
      if (L.length > n) LC22.dress(L[L.length - 1], x); return r;
    },
    openAny(el) { const c = String(el.dataset.live || '').startsWith('lc22-') && LC22.find(el.dataset.live); return c ? this.profile(c) : P.openAny.call(this, el); },
    seaOf(c) { return c.lc ? ['LC22', 's-lc'] : P.seaOf.call(this, c); },
  });
  // 특성: 카드 자료(tr)의 2022년 특성. 카드 번호(22-…)로 묻든 내 선수 번호(fz-…)로 묻든 같다
  if (typeof Traits !== 'undefined') {
    const B = Traits.build;
    Traits.build = function (...a) {
      const m = B.apply(this, a); LC22.TR.forEach(t => { this.byId[t.id] ||= t; });
      const ok = L => (L || []).filter(id => this.byId[id]);
      LC22.list().forEach(c => { m[c.pid] ||= ok(c.tr); });   // 레거시 모드에서는 그 커리어의 값을 그대로 둔다
      if (typeof Fantasy !== 'undefined' && App.state && App.state.fantasy) [...(App.state.fantasy.cards || []), ...((App.state.fantasy.xmas || {}).cards || [])].forEach(c => { if (c.lc) { const t = ok(c.tr || (LC22.find(c.id) || {}).tr); m['fz-' + c.uid] = t; m[c.pid] ||= t; } });
      return m;
    };
  }
  const M = Mastery.pool;
  Mastery.pool = function (pid) {
    if (typeof Fantasy !== 'undefined' && /^fz-/.test(pid || '') && App.state && App.state.fantasy) { const c = Fantasy.card(pid.slice(3)); if (c && c.lc) return LC22['_m' + c.id] ||= LC22.mastery(c); }
    return M.call(this, pid);
  };
  if (typeof Fantasy !== 'undefined') {
    const F = { snap: Fantasy.snap, findCard: Fantasy.findCard, view: Fantasy.view };
    Object.assign(Fantasy, {
      // 2022년 팀은 지금 게임에 없을 수 있어 팀 이름 · 로고도 카드에 함께 저장
      snap(c) { if (!c.lc) return F.snap.call(this, c); const { team: t, attr, cp, ...o } = c; return { ...o, tm: t.id, tn: t, attr: JSON.parse(JSON.stringify(attr)), cp, birthdate: c.birthdate || '1999-01-01' }; },
      view(c) { const v = F.view.call(this, c); return c.lc && c.tn ? { ...v, team: c.tn } : v; },
      findCard(x) { return x && String(x.id).startsWith('lc22-') ? LC22.find(x.id) : F.findCard.call(this, x); },
    });
    if (LC22.OPEN || (LC22.COL && typeof __GAME !== 'undefined')) Fantasy.SEASONS.push({ id: 'lc22', slots: LC22.N, load: () => LC22.load(), name: 'LC22', desc: '레거시 2022 — 2022 시즌 4대 리그 선수 전원 · 1군과 2군', cards: () => Packs.pool().lc, key: c => 'LC22:' + c.id });
  }
}
