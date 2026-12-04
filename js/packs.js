// 판타지 모드 미리보기 (0.5.1 베타): 팩 상점 · 팩깡 · 전광판 연출
//   판타지 모드 본편 전에 연출만 먼저 — 코인은 무제한, 뽑은 카드는 저장하지 않는다 (커리어 › 팩 미리보기)
//   전광판: 좋은 카드(OVR 86+ · ICON)는 모니터 속으로 빨려 들어간 뒤 국적 → 포지션 → 팀(ICON은 리그) → 카드 순서로 저절로 넘어간다. 화면을 누르면 빨리 넘기기, '건너뛰기'는 바로 카드
//   효과음 · 브금: PackFX.SOUND / PackFX.BGM 에 파일 경로를 넣으면 그 파일이 우선. 효과음이 비어 있으면 Web Audio로 만든 기본음(라이저 · 쿵 · 환호성 등)을 쓴다
const PackFX = {
  // 효과음 자리 (키 → 파일 경로). 예: open: 'audio/pack/open.mp3'
  SOUND: { shop: '', open: '', shake: '', monitor: '', flare: '', nation: '', role: '', team: '', card: '', cheer: '', walkout: '', icon: '', reveal: '' },
  BGM: { shop: '', walkout: '' },
  // 파일이 없을 때 쓰는 기본음
  SYN: { shake: 'rumble', monitor: 'riser', flare: 'riser', nation: 'boom', role: 'boom', team: 'boom', icon: 'boom', card: 'boom', walkout: 'boom', cheer: 'cheer', reveal: 'whoosh', open: 'whoosh' },
  vol: .8, _bgm: null,
  sfx(k) {
    const u = this.SOUND[k];
    if (!u) { if (this.SYN[k]) this.synth(this.SYN[k]); return; }
    try { const a = new Audio(u); a.volume = this.vol; a.play().catch(() => {}); } catch (e) {}
  },
  bgm(k) {
    const u = this.BGM[k]; if (this._bgm && this._bgm.k === k) return; this.stopBgm(); if (!u) return;
    try { const a = new Audio(u); a.loop = true; a.volume = this.vol * .6; a.play().catch(() => {}); this._bgm = { k, a }; if (typeof Music !== 'undefined' && Music.pause) Music.pause(); } catch (e) {}
  },
  stopBgm() { if (this._bgm) { this._bgm.a.pause(); this._bgm = null; } },
  // ---------- Web Audio 기본음 ----------
  ac() { try { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; this._ac ||= new C(); if (this._ac.state === 'suspended') this._ac.resume(); return this._ac; } catch (e) { return null; } },
  noise(ac, sec) { const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * sec), ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = ac.createBufferSource(); n.buffer = b; return n; },
  env(ac, g, t, pts) { g.gain.setValueAtTime(0.0001, t); pts.forEach(([dt, v, lin]) => lin ? g.gain.linearRampToValueAtTime(v, t + dt) : g.gain.exponentialRampToValueAtTime(Math.max(.0001, v), t + dt)); },
  synth(kind) {
    const ac = this.ac(); if (!ac) return; const t = ac.currentTime + .02, out = ac.createGain(); out.gain.value = this.vol; out.connect(ac.destination);
    const chain = (...n) => { n.reduce((a, b) => (a.connect(b), b)); return n[0]; };
    if (kind === 'riser') {   // 모니터로 빨려 들어가는 상승음
      const n = this.noise(ac, 2), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'bandpass'; f.Q.value = 4; f.frequency.setValueAtTime(250, t); f.frequency.exponentialRampToValueAtTime(7000, t + 1.8);
      this.env(ac, g, t, [[1.6, .5], [1.85, .7], [2, .0001]]); chain(n, f, g, out); n.start(t); n.stop(t + 2);
      const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(80, t); o.frequency.exponentialRampToValueAtTime(900, t + 1.85); this.env(ac, og, t, [[1.7, .07], [2, .0001]]);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; chain(o, lp, og, out); o.start(t); o.stop(t + 2);
    } else if (kind === 'boom') {   // 전광판 한 단계가 뜰 때 · 카드가 뜰 때
      const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(38, t + .7); this.env(ac, g, t, [[.01, .9, 1], [.9, .0001]]); chain(o, g, out); o.start(t); o.stop(t + .95);
      const n = this.noise(ac, .3), f = ac.createBiquadFilter(), ng = ac.createGain(); f.type = 'lowpass'; f.frequency.value = 900; this.env(ac, ng, t, [[.005, .45, 1], [.25, .0001]]); chain(n, f, ng, out); n.start(t);
    } else if (kind === 'whoosh') {
      const n = this.noise(ac, .6), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(350, t + .5); this.env(ac, g, t, [[.12, .35], [.55, .0001]]); chain(n, f, g, out); n.start(t);
    } else if (kind === 'rumble') {
      const n = this.noise(ac, .6), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'lowpass'; f.frequency.value = 220; this.env(ac, g, t, [[.08, .5], [.55, .0001]]); chain(n, f, g, out); n.start(t);
    } else if (kind === 'cheer') {   // 관중 환호성: 여러 겹의 웅성거림 + 박수 + "와아" 소리
      const D = 3.6, bus = ac.createGain(); this.env(ac, bus, t, [[.35, .9], [2.2, .7], [D, .0001]]); bus.connect(out);
      for (let i = 0; i < 7; i++) {   // 웅성거림 (대역별 잡음 · 흔들림)
        const n = this.noise(ac, D), f = ac.createBiquadFilter(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain();
        f.type = 'bandpass'; f.frequency.value = 450 + Math.random() * 2200; f.Q.value = 1.2; g.gain.value = .09; l.frequency.value = 3 + Math.random() * 6; lg.gain.value = .06; l.connect(lg); lg.connect(g.gain);
        chain(n, f, g, bus); n.start(t); l.start(t); l.stop(t + D);
      }
      for (let i = 0; i < 26; i++) {   // 박수
        const at = t + .1 + Math.random() * (D - .8), n = this.noise(ac, .05), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'highpass'; f.frequency.value = 1500 + Math.random() * 1500;
        this.env(ac, g, at, [[.003, .12 + Math.random() * .1, 1], [.05, .0001]]); chain(n, f, g, bus); n.start(at);
      }
      for (let i = 0; i < 5; i++) {   // "와아"
        const at = t + Math.random() * .5, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), base = 180 + Math.random() * 160;
        o.type = 'sawtooth'; o.frequency.setValueAtTime(base, at); o.frequency.linearRampToValueAtTime(base * 1.6, at + .5); o.frequency.linearRampToValueAtTime(base * 1.3, at + 2.2);
        f.type = 'bandpass'; f.frequency.value = 800 + Math.random() * 400; f.Q.value = 3; this.env(ac, g, at, [[.3, .05], [2.4, .0001]]); chain(o, f, g, bus); o.start(at); o.stop(at + 2.5);
      }
    }
  },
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
  // 팩 = 후보 조건(라인 · 리그 · 최소 OVR) + 확률 곡선. FC 모바일처럼 조건에 맞는 선수는 전부 목록에 있지만,
  // 뽑힐 무게 = 1 / (1 + e^((OVR − mid) / k)) (ICON 팩이 아니면 ICON은 ×0.1) 라서 mid보다 높을수록 급격히 희귀해진다 (최상위는 사실상 안 나온다)
  RK: { TOP: '탑', JGL: '정글', MID: '미드', BOT: '원딜', SUP: '서포터' },
  LIST: [
    ...['TOP', 'JGL', 'MID', 'BOT', 'SUP'].map(r => ({ id: 'start-' + r, g: 'start', role: r, name: '스타터 팩', n: 1, price: 0, live: 1, mid: 77, k: 2.5 })),
    { id: 'role', g: 'role', pick: 1, name: '라인 팩', n: 3, price: 15000, mid: 80, k: 3 },
    { id: 'role-elite', g: 'role', pick: 1, name: '라인 엘리트 팩', n: 1, price: 50000, min: 84, mid: 90, k: 2.5, skin: 'elite' },
    ...['LCK', 'LPL', 'LEC', 'LCS'].map(l => ({ id: 'lg-' + l, g: 'league', league: l, name: l + ' 팩', n: 5, price: 20000, mid: 80, k: 3 })),
    { id: 'base', g: 'tier', name: '베이스 팩', n: 3, price: 2000, mid: 72, k: 3 },
    { id: 'star', g: 'tier', name: '스타 팩', n: 5, price: 10000, mid: 80, k: 3 },
    { id: 'elite', g: 'tier', name: '엘리트 팩', n: 5, price: 40000, min: 80, mid: 90, k: 2.5 },
    { id: 'premium', g: 'tier', name: '프리미엄 엘리트 팩', n: 7, price: 90000, min: 80, mid: 92, k: 2.5, sure: 90, desc: '1장은 OVR 90+ 확정' },
    { id: 'icon', g: 'tier', name: 'ICON 팩', n: 1, price: 300000, iconOnly: 1, mid: 101, k: 3, desc: '각 리그를 빛낸 레전드들' },
  ],
  GROUPS: [['start', '스타터', '판타지 모드를 시작하면 라인마다 1개씩 무료로 받습니다 (그 라인 현역 선수만)'], ['role', '라인 팩', '원하는 라인을 골라서 엽니다'],
    ['league', '리그 팩', '그 리그 선수만 (ICON 포함)'], ['tier', '등급 팩', '전체 선수 · 비쌀수록 높은 OVR 쪽으로 확률이 쏠립니다']],
  mk(id, role) { const b = this.LIST.find(x => x.id === id); return b && role ? { ...b, role } : b; },
  cands(pk) {
    const P = this.pool(), L = pk.iconOnly ? P.icon : pk.live ? P.live : P.all;
    return L.filter(c => (!pk.role || c.role === pk.role) && (!pk.league || c.league === pk.league) && (!pk.min || c.ovr >= pk.min));
  },
  odds(pk) {
    const L = this.cands(pk), w = L.map(c => (c.icon && !pk.iconOnly ? .1 : 1) / (1 + Math.exp((c.ovr - pk.mid) / pk.k))), s = w.reduce((a, b) => a + b, 0) || 1;
    return L.map((c, i) => ({ c, p: w[i] / s })).sort((a, b) => b.c.ovr - a.c.ovr || b.p - a.p);
  },
  tierP(pk) { const o = {}; this.odds(pk).forEach(({ c, p }) => { const t = c.icon ? 'icon' : this.tierOf(c.ovr); o[t] = (o[t] || 0) + p; }); return ['base', 'star', 'elite', 'icon'].filter(t => o[t] > 0).map(t => [t, o[t]]); },
  pct(p) { const v = p * 100; return v >= 10 ? v.toFixed(0) + '%' : v >= 1 ? v.toFixed(1) + '%' : v >= .01 ? v.toFixed(2) + '%' : v > 0 ? v.toPrecision(2).replace(/e-(\d+)/, (m, e) => '×10⁻' + e) + '%' : '0%'; },
  tierOf(o) { return o >= 90 ? 'elite' : o >= 71 ? 'star' : 'base'; },   // 현역 카드 (ICON은 c.icon으로 따로)
  TIER_KO: { base: '베이스', star: '스타', elite: '엘리트', icon: 'ICON' },
  // 시즌 카드: 연도마다 무늬 · 모양이 바뀐다 (4가지가 돌아가며) · 'LIVE 27'
  yy() { const y = typeof Schedule !== 'undefined' && Schedule.season ? +Schedule.season() : 0; return y > 2000 ? y : 2027; },
  coins: 500000, opened: [], tab: 'shop',
  pool() {
    if (this._pool) return this._pool;
    const L = ['LCK', 'LPL', 'LEC', 'LCS'], out = { base: [], star: [], elite: [], icon: [], live: [] };
    App.db.teams.filter(t => L.includes(t.league)).forEach(t => t.players.forEach(p => { if (!p.ovr || p.role === 'COACH') return; const c = { id: p.id, name: p.name, role: p.role, nation: p.nation, ovr: p.ovr, photo: p.photo, team: t, league: t.league }; out[this.tierOf(p.ovr)].push(c); out.live.push(c); }));
    out.icon = (this.iconData || this.ICONS).map(x => ({ ...x, ovr: x.ovr || x.suggest || 95, tmp: !x.ovr, icon: true }));   // ovr을 아직 안 정한 ICON은 커리어 기록 참고값(suggest) · 없으면 95
    out.all = [...out.live, ...out.icon];
    return (this._pool = out);
  },
  draw(O) { let r = Math.random(); for (const o of O) { r -= o.p; if (r <= 0) return o.c; } return O[O.length - 1].c; },
  open(pk) {
    const O = this.odds(pk), cards = [];
    for (let i = 0; i < pk.n; i++) cards.push(this.draw(i === 0 && pk.sure ? this.odds({ ...pk, min: pk.sure }) : O));
    return cards.sort((a, b) => b.ovr - a.ovr);
  },
  // ---------- 카드 ----------
  flagUrl(n, w = 320) { const h = G.NATION[n]; return h ? `https://flagcdn.com/w${w}/${h[0]}.png` : ''; },
  card(c, cls = '') {
    const tr = c.icon ? 'icon' : this.tierOf(c.ovr), f = this.flagUrl(c.nation, 80);
    const full = c.icon && c.photo, Y = this.yy() % 100;   // ICON 사진은 카드 전체 배경으로
    return `<div class="pk-card t-${tr} ${c.icon ? '' : `live sz${this.yy() % 4} `}${cls}${full ? ' art' : ''}"${c.icon ? ` data-icon="${c.id}"` : ''}${full ? ` style="--art:url('${UI.esc(new URL(c.photo, location.href).href)}')"` : ''}>
      ${c.icon ? '' : `<span class="pk-wm">${Y}</span>`}<span class="pk-ed">${c.icon ? 'ICON' : `LIVE <b>${Y}</b>`}</span>
      <div class="pk-ovr"${c.tmp ? ' title="OVR 미정 (임시)"' : ''}><b>${c.ovr}${c.tmp ? '<sup>*</sup>' : ''}</b><span>${G.ROLE_KO[c.role]}</span></div>
      <div class="pk-art">${full ? '' : c.photo ? `<img src="${UI.esc(c.photo)}" alt="" onerror="this.remove()">` : `<i>${UI.esc(c.name.slice(0, 1))}</i>`}</div>
      <div class="pk-name">${c.season ? `<small class="pk-yy">${UI.esc(c.season)}</small>` : ''}${UI.esc(c.name)}</div>
      ${!c.icon && c.trait && c.trait.name ? `<div class="pk-trait" title="${UI.esc(c.trait.desc || '')}">✦ ${UI.esc(c.trait.name)}</div>` : ''}
      <div class="pk-meta">${f ? `<img class="pk-flag" src="${f}" alt="">` : ''}${c.icon ? `<span class="pk-lg">${UI.esc(c.league)}</span><span class="pk-ictag">ICON</span>` : `${G.team(c.team, 'xs')}<span class="pk-lg">${UI.esc(c.league)}</span>`}</div>
    </div>`;
  },
  // ---------- 상점 ----------
  // ICON 데이터: data/icons.json (ovr 95~114 · 전용 특성). 없으면 위 임시 목록
  load() { return this._ld ||= fetch('data/icons.json').then(r => r.ok ? r.json() : null).then(d => { if (d && d.icons) { this.iconData = d.icons; this._pool = null; } }).catch(() => {}); },
  // ICON 세부 능력치: OVR에 맞춰 포지션 기준값을 고르게 올린다 (ICON은 능력치 상한 22 — 99를 넘는 OVR을 위해). 판타지 모드 경기에서 쓴다
  iconAttrs(x) {
    // ICON은 능력치 상한 30 (현역은 20 · OVR 99를 크게 넘기 위해). 포지션 목표 평균 주변으로 넓게 흩뿌려 강점이 드러나게 한 뒤 평균을 OVR에 맞춘다
    const MAX = 30, ca = Attributes.caFor(x.ovr || x.suggest || 95, x.role), r = Sim.rng('icon:' + x.id), cap = v => Math.max(1, Math.min(MAX, v));
    const spread = keys => Object.fromEntries(Object.keys(keys).map(k => [k, cap(ca + (r() - .5) * 8)]));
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
    const bar = (g, k, label) => { const v = a[g][k]; return `<div class="ip-attr"><span>${label}</span><i><b style="width:${Math.min(100, v / 30 * 100)}%"></b></i><em>${Math.round(v)}</em></div>`; };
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
  // ---------- 팩 디자인 ----------
  skin(pk) { return pk.skin ? 't-' + pk.skin : pk.g === 'start' ? 'k-start' : pk.g === 'role' ? 'k-role' : pk.g === 'league' ? 'k-lg lg-' + pk.league : 't-' + pk.id; },
  packArt(pk, cls = '') {
    const em = pk.role ? G.pos(pk.role) : pk.league ? `<b>${pk.league}</b>` : pk.g === 'role' ? '<b>LANE</b>' : `<b>${pk.id === 'premium' ? 'PRE<br>MIUM' : pk.id.toUpperCase()}</b>`;
    const tag = { start: 'STARTER', role: 'LANE', league: 'LEAGUE', tier: 'SEASON 27' }[pk.g];
    return `<div class="pk-box ${this.skin(pk)} ${cls}"><span class="pk-tag">${tag}</span><span class="pk-n">${pk.n}장</span><div class="pk-em">${em}</div>
      <div class="pk-bn">${pk.role ? this.RK[pk.role] + ' ' : ''}${UI.esc(pk.name)}${pk.desc ? `<small>${UI.esc(pk.desc)}</small>` : ''}</div></div>`;
  },
  packCard(pk) {
    const rep = pk.pick ? { ...pk, role: 'MID' } : pk, roles = Object.keys(this.RK);
    return `<div class="pk-pack${pk.pick ? ' pick' : ''}"${pk.pick ? '' : ` data-pack="${pk.id}"${pk.role ? ` data-role="${pk.role}"` : ''}`}>${this.packArt(pk)}
      ${pk.pick ? `<div class="pk-roles">${roles.map(r => `<button data-pack="${pk.id}" data-role="${r}" title="${this.RK[r]}">${G.pos(r)}</button>`).join('')}</div>` : ''}
      <div class="pk-odds">${this.tierP(rep).map(([t, p]) => `<span class="t-${t}">${this.TIER_KO[t]} ${this.pct(p)}</span>`).join('')}</div>
      <div class="pk-pf"><b class="pk-price">${pk.price ? '🪙 ' + pk.price.toLocaleString() : '무료'}</b><button class="pk-ob" data-odds="${pk.id}"${pk.role ? ` data-role="${pk.role}"` : ''}>확률</button></div></div>`;
  },
  showOdds(pk) {
    const ov = document.createElement('div'); ov.className = 'pk-ov';
    const draw = () => { const O = this.odds(pk), best = O.reduce((m, o) => o.c.ovr > m.c.ovr ? o : m, O[0]);
      ov.innerHTML = `<div class="pk-ovb"><div class="pk-ovh"><div><h3>${pk.role ? this.RK[pk.role] + ' ' : ''}${UI.esc(pk.name)} <small>확률 · 1장당</small></h3>
        <p>후보 ${O.length}명 전부 나올 수 있습니다. ${best ? `최고 OVR ${best.c.name} (${best.c.ovr}) ${this.pct(best.p)}` : ''}</p></div><button class="pk-ovx">닫기</button></div>
        ${pk.pick ? `<div class="pk-ovr-tabs">${Object.keys(this.RK).map(r => `<button data-r="${r}" class="${r === pk.role ? 'on' : ''}">${this.RK[r]}</button>`).join('')}</div>` : ''}
        <div class="pk-odds">${this.tierP(pk).map(([t, p]) => `<span class="t-${t}">${this.TIER_KO[t]} ${this.pct(p)}</span>`).join('')}</div>
        <div class="pk-ovl">${O.map(({ c, p }) => `<div class="pk-orow t-${c.icon ? 'icon' : this.tierOf(c.ovr)}"><b>${c.ovr}</b><span>${G.ROLE_KO[c.role]}</span><em>${UI.esc(c.name)}</em><small>${c.icon ? 'ICON · ' + c.league : UI.esc(c.team.short)}</small><i>${this.pct(p)}</i></div>`).join('')}</div></div>`; };
    draw(); document.body.appendChild(ov);
    ov.onclick = e => { if (e.target === ov || e.target.closest('.pk-ovx')) return ov.remove(); const t = e.target.closest('[data-r]'); if (t) { pk = { ...pk, role: t.dataset.r }; draw(); } };
  },
  async render(el) {
    await this.load(); if (typeof Traits !== 'undefined') Traits.load();
    this.el = el; PackFX.bgm('shop');
    el.innerHTML = `<div class="cr-page pk-page">
      <div class="card pk-head"><div><h2>판타지 팩 <small>미리보기</small></h2><p>판타지 모드 본편 전에 팩깡 · 전광판 연출을 먼저 체험하는 화면입니다. 코인은 무제한이고 뽑은 카드는 저장되지 않습니다.<br>모든 팩은 조건에 맞는 선수가 <b>전부</b> 후보에 있고, OVR이 높을수록 확률이 급격히 낮아집니다. <b>확률</b>을 누르면 선수별 확률이 나옵니다.</p></div><div class="pk-coins">🪙 ${this.coins.toLocaleString()}</div></div>
      ${this.GROUPS.map(([g, h, d]) => `<div class="pk-sec"><h3>${h} <small>${d}</small></h3><div class="pk-shop">${this.LIST.filter(pk => pk.g === g).map(pk => this.packCard(pk)).join('')}</div></div>`).join('')}
      <div class="card"><div class="card-head"><h3>ICON <small>각 리그를 빛낸 레전드들 · 카드를 누르면 프로필</small></h3></div>
        ${['LCK', 'LPL', 'LEC', 'LCS'].map(lg => `<div class="pk-iclg"><b>${lg}</b><div class="pk-grid">${this.pool().icon.filter(x => x.league === lg).sort((a, b) => b.ovr - a.ovr).map(c => this.card(c, 'xs')).join('')}</div></div>`).join('')}</div>
      ${this.opened.length ? `<div class="card"><div class="card-head"><h3>방금 뽑은 카드 <small>${this.opened.length}장</small></h3></div><div class="pk-grid">${this.opened.slice(0, 40).map(c => this.card(c, 'sm')).join('')}</div></div>` : ''}
    </div>`;
    el.onclick = e => {
      const ic = e.target.closest('[data-icon]'); if (ic) { const x = this.pool().icon.find(y => y.id === ic.dataset.icon); if (x) this.profile(x); return; }
      const ob = e.target.closest('[data-odds]'); if (ob) return this.showOdds(this.mk(ob.dataset.odds, ob.dataset.role || (this.mk(ob.dataset.odds).pick ? 'MID' : '')));
      const b = e.target.closest('[data-pack]'); if (!b) return; const pk = this.mk(b.dataset.pack, b.dataset.role); if (!pk || (pk.pick && !pk.role)) return;
      this.coins = Math.max(0, this.coins - pk.price) || 500000; PackFX.sfx('open'); this.play(pk, this.open(pk));
    };
  },
  // ---------- 팩깡 · 전광판 ----------
  play(pk, cards) {
    const best = cards[0], walk = best.icon || best.ovr >= 80, tr = best.icon ? 'icon' : this.tierOf(best.ovr);
    const ov = document.createElement('div'); ov.className = `pk-stage f-${walk ? tr : 'none'}`; document.body.appendChild(ov);
    const S = { i: 0, timer: null }, steps = [], flag = this.flagUrl(best.nation), beams = `<div class="pk-arena"><i class="sl l"></i><i class="sl r"></i><div class="pk-crowd"></div></div>`;
    // 단계: { html, ms(이 시간이 지나면 저절로 다음), scr(모니터 속 화면 질감) }
    // 1) 팩 흔들림 → 2) 모니터 속으로 → 3) 국적 → 4) 포지션 → 5) 팀 / 리그 → 6) 카드 + 환호 → 7) 나머지 카드
    steps.push({ ms: walk ? 1300 : 1000, run: () => { PackFX.sfx('shake'); return this.packArt(pk, 'big shake'); } });
    if (walk) {
      steps.push({ ms: 1900, run: () => { PackFX.sfx('monitor'); PackFX.bgm('walkout'); return `<div class="pk-mon"><div class="pk-mon-scr"><b>LM 27</b><small>LIVE</small></div><div class="pk-mon-stand"></div></div><div class="pk-flash"></div>`; } });
      steps.push({ ms: 1700, scr: 1, run: () => { PackFX.sfx('nation'); return `<div class="pk-unflash"></div>${beams}<div class="pk-board"><div class="pk-step in">${flag ? `<img class="pk-bflag" src="${flag}" alt="">` : ''}<b>${UI.esc(G.nationName(best.nation))}</b></div></div>`; } });
      steps.push({ ms: 1500, scr: 1, run: () => { PackFX.sfx('role'); return `${beams}<div class="pk-board"><div class="pk-step in">${G.pos(best.role)}<b class="pk-role">${best.role}</b><small>${G.ROLE_KO[best.role]}</small></div></div>`; } });
      steps.push({ ms: 1800, scr: 1, run: () => { PackFX.sfx(best.icon ? 'icon' : 'team'); return `${beams}<div class="pk-board"><div class="pk-step in">${best.icon ? `<b class="pk-lgbig">${UI.esc(best.league)}</b><small class="pk-ic">ICON</small>` : `${G.team(best.team, 'pk-logo')}<b>${UI.esc(best.team.short)}</b><small>${UI.esc(best.league)}</small>`}</div></div>`; } });
    }
    const rv = steps.length, conf = () => Array.from({ length: 34 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:${(i % 9) * .12}s;animation-duration:${2.2 + (i % 5) * .35}s;--r:${(i * 53) % 360}deg"></i>`).join('');
    steps.push({ ms: cards.length > 1 ? (walk ? 4200 : 2600) : 0, run: () => {
      PackFX.sfx(walk ? 'walkout' : 'card'); if (walk) setTimeout(() => PackFX.sfx('cheer'), 120);
      return walk ? `<div class="pk-burst"></div><div class="pk-ring"></div>${beams}<div class="pk-conf">${conf()}</div><div class="pk-reveal">${this.card(best, 'big in')}</div>` : `<div class="pk-reveal">${this.card(best, 'big in')}</div>`;
    } });
    if (cards.length > 1) steps.push({ ms: 0, run: () => { PackFX.sfx('reveal'); return `<div class="pk-rest"><h3>${pk.role ? this.RK[pk.role] + ' ' : ''}${UI.esc(pk.name)} — ${cards.length}장</h3><div class="pk-grid">${cards.map((c, i) => this.card(c, `sm in d${Math.min(i, 9)}`)).join('')}</div></div>`; } });
    const last = () => S.i >= steps.length - 1;
    const draw = () => {
      clearTimeout(S.timer); const st = steps[S.i];
      ov.classList.toggle('scr', !!st.scr);
      ov.innerHTML = `<div class="pk-scene">${st.run()}</div><div class="pk-ctl">${!last() ? '<button class="pk-skip">건너뛰기</button>' : ''}<button class="pk-close">${!last() ? '닫기' : '확인'}</button></div>`;
      if (st.ms && !last()) S.timer = setTimeout(() => { if (ov.isConnected) { S.i++; draw(); } }, st.ms);   // 전광판은 누르지 않아도 저절로 넘어간다
    };
    const close = () => { clearTimeout(S.timer); this.opened = [...cards, ...this.opened].slice(0, 80); PackFX.stopBgm(); PackFX.bgm('shop'); ov.remove(); if (this.el && Router.current() === 'career-packs') this.render(this.el); };
    ov.onclick = e => {
      if (e.target.closest('.pk-close')) return close();
      if (e.target.closest('.pk-skip')) { S.i = S.i < rv ? rv : steps.length - 1; return draw(); }
      if (!last()) { S.i++; draw(); }   // 누르면 빨리 넘기기
    };
    draw();
  },
};
Views['career-packs'] = el => window.LM_BETA ? Packs.render(el) : Router.go('career-profile');   // 판타지 팩은 베타에서만
