// 판타지 모드 미리보기 (0.5.1 베타): 팩 상점 · 팩깡 · 전광판 연출
//   판타지 모드 본편 전에 연출만 먼저 — 코인은 무제한, 뽑은 카드는 저장하지 않는다 (커리어 › 팩 미리보기)
//   전광판: 좋은 카드(OVR 86+ · ICON)는 국적 → 포지션 → 팀(ICON은 리그) → 카드 순서로 한 단계씩 뜬다. 화면을 누르면 다음 단계, '건너뛰기'는 바로 카드
//   효과음 · 브금: PackFX.SOUND / PackFX.BGM 에 파일 경로를 넣으면 그 순간에 재생된다 (지금은 비어 있어 소리 없음)
const PackFX = {
  // 효과음 자리 (키 → 파일 경로). 예: open: 'audio/pack/open.mp3'
  SOUND: { shop: '', open: '', shake: '', flare: '', nation: '', role: '', team: '', card: '', walkout: '', icon: '', reveal: '' },
  BGM: { shop: '', walkout: '' },
  vol: .8, _bgm: null,
  sfx(k) { const u = this.SOUND[k]; if (!u) return; try { const a = new Audio(u); a.volume = this.vol; a.play().catch(() => {}); } catch (e) {} },
  bgm(k) {
    const u = this.BGM[k]; if (this._bgm && this._bgm.k === k) return; this.stopBgm(); if (!u) return;
    try { const a = new Audio(u); a.loop = true; a.volume = this.vol * .6; a.play().catch(() => {}); this._bgm = { k, a }; if (typeof Music !== 'undefined' && Music.pause) Music.pause(); } catch (e) {}
  },
  stopBgm() { if (this._bgm) { this._bgm.a.pause(); this._bgm = null; } },
};

const Packs = {
  // 카드 종류: 라이브(지금 선수) · 시즌 카드("15 Faker" · "20 Faker" · "22 Faker", data/past — 준비 중) · ICON(연도와 상관없이 각 리그를 빛낸 레전드)
  ICON_DESC: '각 리그를 빛낸 레전드들',
  // ICON (LCK 우선, OVR은 임시 — 직접 정할 값)
  ICONS: [
    { id: 'icon-faker', name: 'Faker', role: 'MID', nation: 'South Korea', league: 'LCK', ovr: 103 },
    { id: 'icon-bengi', name: 'Bengi', role: 'JGL', nation: 'South Korea', league: 'LCK', ovr: 100 },
    { id: 'icon-wolf', name: 'Wolf', role: 'SUP', nation: 'South Korea', league: 'LCK', ovr: 100 },
    { id: 'icon-bang', name: 'Bang', role: 'BOT', nation: 'South Korea', league: 'LCK', ovr: 101 },
    { id: 'icon-pray', name: 'PraY', role: 'BOT', nation: 'South Korea', league: 'LCK', ovr: 100 },
    { id: 'icon-smeb', name: 'Smeb', role: 'TOP', nation: 'South Korea', league: 'LCK', ovr: 101 },
    { id: 'icon-pawn', name: 'PawN', role: 'MID', nation: 'South Korea', league: 'LCK', ovr: 100 },
    { id: 'icon-cuvee', name: 'CuVee', role: 'TOP', nation: 'South Korea', league: 'LCK', ovr: 100 },
  ],
  // 팩: 장수 · 가격 · 등급별 확률 (bronze < 75 · silver 75~81 · gold 82~87 · elite 88+ · icon)
  LIST: [
    { id: 'bronze', name: '브론즈 팩', n: 3, price: 2000, odds: { bronze: .75, silver: .22, gold: .03 } },
    { id: 'silver', name: '실버 팩', n: 5, price: 7500, odds: { bronze: .3, silver: .55, gold: .14, elite: .01 } },
    { id: 'gold', name: '골드 팩', n: 5, price: 25000, odds: { silver: .4, gold: .5, elite: .095, icon: .005 } },
    { id: 'premium', name: '프리미엄 골드 팩', n: 7, price: 60000, odds: { silver: .2, gold: .6, elite: .18, icon: .02 }, sure: 'gold' },
    { id: 'icon', name: 'ICON 팩', n: 1, price: 300000, odds: { icon: 1 }, desc: '각 리그를 빛낸 레전드들' },
  ],
  tierOf(o) { return o >= 99 ? 'icon' : o >= 88 ? 'elite' : o >= 82 ? 'gold' : o >= 75 ? 'silver' : 'bronze'; },
  TIER_KO: { bronze: '브론즈', silver: '실버', gold: '골드', elite: '엘리트', icon: 'ICON' },
  coins: 500000, opened: [], tab: 'shop',
  pool() {
    if (this._pool) return this._pool;
    const L = ['LCK', 'LPL', 'LEC', 'LCS'], out = { bronze: [], silver: [], gold: [], elite: [], icon: [] };
    App.db.teams.filter(t => L.includes(t.league)).forEach(t => t.players.forEach(p => { if (!p.ovr || p.role === 'COACH') return; out[this.tierOf(Math.min(98, p.ovr))].push({ id: p.id, name: p.name, role: p.role, nation: p.nation, ovr: p.ovr, photo: p.photo, team: t, league: t.league }); }));
    out.icon = (this.iconData || this.ICONS).map(x => ({ ...x, ovr: x.ovr || 95, tmp: !x.ovr, icon: true }));   // ovr을 아직 안 정한 ICON은 임시 95
    return (this._pool = out);
  },
  roll(pk, r) { let v = r, last = null; for (const [k, w] of Object.entries(pk.odds)) { last = k; v -= w; if (v <= 0) return k; } return last; },
  open(pk) {
    const P = this.pool(), cards = [];
    for (let i = 0; i < pk.n; i++) {
      let k = this.roll(pk, Math.random()); if (i === 0 && pk.sure && ['bronze', 'silver'].includes(k)) k = pk.sure;
      const L = P[k].length ? P[k] : P.gold; cards.push(L[Math.floor(Math.random() * L.length)]);
    }
    return cards.sort((a, b) => b.ovr - a.ovr);
  },
  // ---------- 카드 ----------
  flagUrl(n, w = 320) { const h = G.NATION[n]; return h ? `https://flagcdn.com/w${w}/${h[0]}.png` : ''; },
  card(c, cls = '') {
    const tr = c.icon ? 'icon' : this.tierOf(c.ovr), f = this.flagUrl(c.nation, 80);
    const full = c.icon && c.photo;   // ICON 사진은 카드 전체 배경으로
    return `<div class="pk-card t-${tr} ${cls}${full ? ' art' : ''}"${c.icon ? ` data-icon="${c.id}"` : ''}${full ? ` style="--art:url('${UI.esc(new URL(c.photo, location.href).href)}')"` : ''}>
      <div class="pk-ovr"${c.tmp ? ' title="OVR 미정 (임시)"' : ''}><b>${c.ovr}${c.tmp ? '<sup>*</sup>' : ''}</b><span>${G.ROLE_KO[c.role]}</span></div>
      <div class="pk-art">${full ? '' : c.photo ? `<img src="${UI.esc(c.photo)}" alt="" onerror="this.remove()">` : `<i>${UI.esc(c.name.slice(0, 1))}</i>`}</div>
      <div class="pk-name">${c.season ? `<small class="pk-yy">${UI.esc(c.season)}</small>` : ''}${UI.esc(c.name)}</div>
      ${!c.icon && c.trait && c.trait.name ? `<div class="pk-trait" title="${UI.esc(c.trait.desc || '')}">✦ ${UI.esc(c.trait.name)}</div>` : ''}
      <div class="pk-meta">${f ? `<img class="pk-flag" src="${f}" alt="">` : ''}${c.icon ? `<span class="pk-lg">${UI.esc(c.league)}</span><span class="pk-ictag">ICON</span>` : `${G.team(c.team, 'xs')}<span class="pk-lg">${UI.esc(c.league)}</span>`}</div>
    </div>`;
  },
  // ---------- 상점 ----------
  // ICON 데이터: data/icons.json (ovr 90~110 · 전용 특성). 없으면 위 임시 목록
  load() { return this._ld ||= fetch('data/icons.json').then(r => r.ok ? r.json() : null).then(d => { if (d && d.icons) { this.iconData = d.icons; this._pool = null; } }).catch(() => {}); },
  // ICON 세부 능력치: OVR에 맞춰 포지션 기준값을 고르게 올린다 (ICON은 능력치 상한 22 — 99를 넘는 OVR을 위해). 판타지 모드 경기에서 쓴다
  iconAttrs(x) {
    // ICON은 능력치 상한 25 (OVR 99를 넘기 위해). 포지션 목표 평균 주변으로 흩뿌린 뒤 평균을 OVR에 맞춘다
    const MAX = 25, ca = Attributes.caFor(x.ovr || 95, x.role), r = Sim.rng('icon:' + x.id), cap = v => Math.max(1, Math.min(MAX, v));
    const spread = keys => Object.fromEntries(Object.keys(keys).map(k => [k, cap(ca + (r() - .5) * 5)]));
    const a = { physical: spread(Attributes.groups.physical.keys), macro: spread(Attributes.groups.macro.keys), mental: spread(Attributes.groups.mental.keys), role: spread(Attributes.role[x.role] || {}), hidden: {} };
    for (let i = 0; i < 4; i++) { const k = ca / (Attributes.raw(a, x.role) || 1); ['physical', 'macro', 'mental', 'role'].forEach(g => Object.keys(a[g]).forEach(q => { a[g][q] = cap(a[g][q] * k); })); }
    ['physical', 'macro', 'mental', 'role'].forEach(g => Object.keys(a[g]).forEach(q => { a[g][q] = Math.round(a[g][q] * 10) / 10; }));
    const up = x.trait && x.trait.fx && x.trait.fx.attrGroup;   // 전용 특성: 능력치 분류 전체 +n (예: 고전파 = 기술 전부 +2)
    if (up && a[up[0]]) Object.keys(a[up[0]]).forEach(q => { a[up[0]][q] = Math.round(cap(a[up[0]][q] + up[1]) * 10) / 10; });
    return a;
  },
  // ---------- ICON 프로필 ----------
  profile(x) {
    const a = this.iconAttrs(x), up = x.trait && x.trait.fx && x.trait.fx.attrGroup, live = x.photoOf && Player.find(x.photoOf);
    const card = { ...x, icon: true, photo: x.photo || (live && live.p.photo) };
    const G2 = Attributes.groups, skip = Attributes.SKIP[x.role] || [];
    const bar = (g, k, label) => { const v = a[g][k]; return `<div class="ip-attr"><span>${label}</span><i><b style="width:${Math.min(100, v / 25 * 100)}%"></b></i><em>${Math.round(v)}</em></div>`; };
    const grp = (g, label, keys) => `<div class="ip-grp"><h4>${label}</h4>${Object.entries(keys).filter(([k]) => !skip.includes(k)).map(([k, l]) => bar(g, k, l)).join('')}</div>`;
    const tr = (x.traits || []).map(id => Traits.byId && Traits.byId[id]).filter(Boolean);
    const pool = x.champs && x.champs.length ? x.champs.map(c => ({ c })) : live ? Mastery.pool(live.p.id).slice().sort((p, q) => (q.g || 0) - (p.g || 0)).slice(0, 5) : [];
    const flag = this.flagUrl(x.nation, 80);
    const ov = document.createElement('div'); ov.className = 'ip-stage';
    ov.innerHTML = `<div class="ip-box">
      <div class="ip-left"><div class="ip-flip" title="카드를 눌러 뒤집기"><div class="ip-in">
          <div class="ip-front">${this.card(card, 'big2 in')}</div>
          <div class="ip-back"><div class="ip-bk"><span class="ip-icon">ICON</span><h3>${UI.esc(x.name)}</h3><small>${UI.esc(x.league)} 레전드 · ${G.ROLE_KO[x.role]}</small>
            <p class="ip-desc">ICON — 각 리그를 빛낸 레전드들. 한 시즌이 아니라 커리어 전체를 기리는 카드입니다.</p>
            ${x.bio ? `<p class="ip-bio">${UI.esc(x.bio)}</p>` : '<p class="ip-bio">약력 준비 중</p>'}</div></div>
        </div></div><p class="ip-tag">카드를 눌러 뒤집기</p></div>
      <div class="ip-right">
        <div class="ip-head"><div><span class="ip-icon">ICON</span><span class="ip-lg">${UI.esc(x.league)} 레전드</span>
          <h2>${UI.esc(x.name)}</h2><p>${flag ? `<img src="${flag}" alt="">` : ''}${UI.esc(G.nationName(x.nation))} · ${G.ROLE_KO[x.role]}</p></div>
          <div class="ip-ovr"><b>${x.ovr}</b><small>OVR</small></div></div>
        <div class="ip-attrs">${grp('physical', G2.physical.label, G2.physical.keys)}${grp('macro', G2.macro.label, G2.macro.keys)}${grp('mental', G2.mental.label, G2.mental.keys)}${grp('role', '포지션 특화', Attributes.role[x.role])}</div>
        <h4 class="ip-h">특성</h4>
        <div class="ip-traits">${tr.map(t => `<div class="ip-tr"><span>${t.icon || '★'}</span><div><b>${UI.esc(t.name)}</b><p>${UI.esc(t.desc)}</p></div></div>`).join('')}
          ${x.trait ? `<div class="ip-tr"><span>${x.trait.icon || '✦'}</span><div><b>${UI.esc(x.trait.name)}</b><p>${UI.esc(x.trait.desc || '')}</p></div></div>` : ''}</div>
        ${pool.length ? `<h4 class="ip-h">대표 챔피언</h4><div class="ip-champs">${pool.map(e => `<div>${SoloQ.ic(e.c)}<small>${UI.esc((Champions.byId[e.c] || {}).name || e.c)}</small></div>`).join('')}</div>` : ''}
      </div>
      <div class="ip-foot"><button class="ip-close">닫기</button><span>LM 27 · 판타지 모드 — 개발 중</span></div>
    </div>`;
    document.body.appendChild(ov);
    ov.onclick = e => { if (e.target === ov || e.target.closest('.ip-close')) return ov.remove(); const f = e.target.closest('.ip-flip'); if (f) f.classList.toggle('flip'); };
  },
  async render(el) {
    await this.load(); if (typeof Traits !== 'undefined') Traits.load();
    this.el = el; PackFX.bgm('shop');
    el.innerHTML = `<div class="cr-page pk-page">
      <div class="card pk-head"><div><h2>판타지 팩 <small>미리보기</small></h2><p>판타지 모드 본편 전에 팩깡 · 전광판 연출을 먼저 체험하는 화면입니다. 코인은 무제한이고 뽑은 카드는 저장되지 않습니다. ICON OVR은 임시 값입니다.</p></div><div class="pk-coins">🪙 ${this.coins.toLocaleString()}</div></div>
      <div class="pk-shop">${this.LIST.map(pk => `<button class="pk-pack p-${pk.id}" data-pack="${pk.id}"><div class="pk-box"><span>${UI.esc(pk.name)}</span><small>${pk.n}장</small>${pk.desc ? `<em>${UI.esc(pk.desc)}</em>` : ''}</div>
        <div class="pk-odds">${Object.entries(pk.odds).map(([k, w]) => `<span class="t-${k}">${this.TIER_KO[k]} ${w * 100 < 1 ? (w * 100).toFixed(1) : Math.round(w * 100)}%</span>`).join('')}</div><b class="pk-price">🪙 ${pk.price.toLocaleString()}</b></button>`).join('')}</div>
      <div class="card"><div class="card-head"><h3>ICON <small>각 리그를 빛낸 레전드들 · 카드를 누르면 프로필</small></h3></div>
        ${['LCK', 'LPL', 'LEC', 'LCS'].map(lg => `<div class="pk-iclg"><b>${lg}</b><div class="pk-grid">${this.pool().icon.filter(x => x.league === lg).sort((a, b) => b.ovr - a.ovr).map(c => this.card(c, 'xs')).join('')}</div></div>`).join('')}</div>
      ${this.opened.length ? `<div class="card"><div class="card-head"><h3>방금 뽑은 카드 <small>${this.opened.length}장</small></h3></div><div class="pk-grid">${this.opened.slice(0, 40).map(c => this.card(c, 'sm')).join('')}</div></div>` : ''}
    </div>`;
    el.onclick = e => { const ic = e.target.closest('[data-icon]'); if (ic) { const x = this.pool().icon.find(y => y.id === ic.dataset.icon); if (x) this.profile(x); return; } const b = e.target.closest('[data-pack]'); if (!b) return; const pk = this.LIST.find(x => x.id === b.dataset.pack); this.coins = Math.max(0, this.coins - pk.price) || 500000; PackFX.sfx('open'); this.play(pk, this.open(pk)); };
  },
  // ---------- 팩깡 · 전광판 ----------
  play(pk, cards) {
    const best = cards[0], walk = best.icon || best.ovr >= 86, tr = best.icon ? 'icon' : this.tierOf(best.ovr);
    const ov = document.createElement('div'); ov.className = `pk-stage f-${walk ? tr : 'none'}`; document.body.appendChild(ov);
    const S = { i: 0, done: false }, steps = [];
    const flag = this.flagUrl(best.nation);
    // 1) 팩 흔들림 → 2) 불꽃(등급 색) → 3) 국적 → 4) 포지션 → 5) 팀 / 리그 → 6) 카드 → 7) 나머지 카드
    steps.push(() => { PackFX.sfx('shake'); return `<div class="pk-big-pack p-${pk.id} shake"><span>${UI.esc(pk.name)}</span></div><p class="pk-tap">화면을 눌러 열기</p>`; });
    if (walk) {
      steps.push(() => { PackFX.sfx('flare'); PackFX.bgm('walkout'); return `<div class="pk-flare"></div><div class="pk-beams">${'<i></i>'.repeat(9)}</div>`; });
      steps.push(() => { PackFX.sfx('nation'); return `<div class="pk-beams">${'<i></i>'.repeat(9)}</div><div class="pk-board"><div class="pk-step in">${flag ? `<img class="pk-bflag" src="${flag}" alt="">` : ''}<b>${UI.esc(G.nationName(best.nation))}</b></div></div>`; });
      steps.push(() => { PackFX.sfx('role'); return `<div class="pk-beams">${'<i></i>'.repeat(9)}</div><div class="pk-board"><div class="pk-step in">${G.pos(best.role, true)}<b class="pk-role">${best.role}</b><small>${G.ROLE_KO[best.role]}</small></div></div>`; });
      steps.push(() => { PackFX.sfx(best.icon ? 'icon' : 'team'); return `<div class="pk-beams">${'<i></i>'.repeat(9)}</div><div class="pk-board"><div class="pk-step in">${best.icon ? `<b class="pk-lgbig">${UI.esc(best.league)}</b><small class="pk-ic">ICON</small>` : `${G.team(best.team, 'pk-logo')}<b>${UI.esc(best.team.short)}</b><small>${UI.esc(best.league)}</small>`}</div></div>`; });
    }
    const rv = steps.length;
    steps.push(() => { PackFX.sfx(walk ? 'walkout' : 'card'); return `${walk ? `<div class="pk-beams">${'<i></i>'.repeat(9)}</div>` : ''}<div class="pk-reveal">${this.card(best, 'big in')}</div>`; });
    if (cards.length > 1) steps.push(() => { PackFX.sfx('reveal'); return `<div class="pk-rest"><h3>${UI.esc(pk.name)} — ${cards.length}장</h3><div class="pk-grid">${cards.map((c, i) => this.card(c, `sm in d${Math.min(i, 9)}`)).join('')}</div></div>`; });
    const draw = () => {
      ov.innerHTML = `<div class="pk-scene">${steps[S.i]()}</div><div class="pk-ctl">${S.i < steps.length - 1 ? '<button class="pk-skip">건너뛰기</button>' : ''}<button class="pk-close">${S.i < steps.length - 1 ? '닫기' : '확인'}</button></div>`;
    };
    const close = () => { this.opened = [...cards, ...this.opened].slice(0, 80); PackFX.stopBgm(); PackFX.bgm('shop'); ov.remove(); if (this.el && Router.current() === 'career-packs') this.render(this.el); };
    ov.onclick = e => {
      if (e.target.closest('.pk-close')) return close();
      if (e.target.closest('.pk-skip')) { S.i = S.i < rv ? rv : steps.length - 1; return draw(); }
      if (S.i < steps.length - 1) { S.i++; draw(); }
    };
    draw();
  },
};
Views['career-packs'] = el => window.LM_BETA ? Packs.render(el) : Router.go('career-profile');   // 판타지 팩은 베타에서만
