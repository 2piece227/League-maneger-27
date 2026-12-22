// 판타지 모드 미리보기 (0.5.1 베타): 팩 상점 · 팩깡 · 전광판 연출
//   판타지 모드 본편 전에 연출만 먼저 — 코인은 무제한, 뽑은 카드는 저장하지 않는다 (커리어 › 팩 미리보기)
//   전광판: 좋은 카드(OVR 86+ · ICON)는 모니터 속으로 빨려 들어간 뒤 국적 → 포지션 → 팀(ICON은 리그) → 카드 순서로 저절로 넘어간다. 화면을 누르면 빨리 넘기기, '건너뛰기'는 바로 카드
//   효과음 · 브금: PackFX.SOUND / PackFX.BGM 에 파일 경로를 넣으면 그 파일이 우선. 효과음이 비어 있으면 Web Audio로 만든 기본음(라이저 · 쿵 · 환호성 등)을 쓴다
const PackFX = {
  // 효과음 자리 (키 → 파일 경로). 예: open: 'audio/pack/open.mp3'
  SOUND: { shop: '', open: '', shake: '', monitor: '', flare: '', nation: 'assets/sfx/packs/whoosh.mp3', role: 'assets/sfx/packs/whoosh.mp3', team: 'assets/sfx/packs/whoosh.mp3', card: 'assets/sfx/packs/whoosh.mp3', cheer: 'assets/sfx/packs/cheer.mp3?v=2', upgrade: 'assets/sfx/packs/whoosh.mp3', walkout: 'assets/sfx/packs/whoosh.mp3', icon: 'assets/sfx/packs/whoosh.mp3', reveal: '' },
  // 전광판(모니터에 빨려 들어간 뒤 ~ 카드 공개)에서만 튼다 — shop: LIVE · STAFF 전광판 / icon: ICON 전광판. 나머지 카드 목록으로 넘어가면 줄어들며 꺼진다
  BGM: { shop: 'assets/sfx/packs/shop-worlds26.mp3', icon: 'assets/sfx/packs/icon-hof.mp3', rs: 'sc:rise-ft-the-glitch-mob-mako-1@37' },   // sc:사운드클라우드 곡@시작 초 (라이엇 공식 사운드클라우드 · RS27 = RISE 37초부터)
  // 파일이 없을 때 쓰는 기본음
  SYN: { shake: 'rumble', monitor: 'riser', flare: 'riser', nation: 'boom', role: 'boom', team: 'boom', icon: 'boom', card: 'boom', walkout: 'boom', cheer: 'cheer', reveal: 'whoosh', open: 'whoosh' },
  vol: .8, _bgm: null,
  // 배경 음악 설정을 따른다: 음악을 끄거나 재생기를 숨기면 팩 소리도 끄고, 음량도 같이
  muted() { return typeof Music !== 'undefined' && Music.pref && (!Music.pref.on || Music.pref.hide); },
  mv() { return typeof Music !== 'undefined' && Music.pref ? Music.pref.vol / 100 : 1; },
  resume() { if (this._mu && typeof Music !== 'undefined' && Music.play) { this._mu = 0; if (Music.pref.on && !Music.pref.hide && !Music.held) Music.play(); } },
  sfx(k) {
    if (this.muted()) return;
    const u = this.SOUND[k];
    if (!u) { if (this.SYN[k]) this.synth(this.SYN[k]); return; }
    try { const a = new Audio(u); a.volume = this.vol * this.mv(); a.play().catch(() => {}); } catch (e) {}
  },
  // 사운드클라우드 브금: 화면 밖 퍼가기 재생기 (팩을 열기 전에 미리 만들어 둔다 — warm)
  scPrep(slug) {
    if (this._sc && this._sc.slug === slug) return this._sc;
    if (this._sc) this._sc.f.remove();
    const f = document.createElement('iframe'); f.allow = 'autoplay'; f.title = 'RS27 브금'; f.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px;border:0';
    f.src = 'https://w.soundcloud.com/player/?url=' + encodeURIComponent('https://soundcloud.com/leagueoflegends/' + slug) + '&auto_play=false&visual=false'; document.body.appendChild(f);
    const o = this._sc = { slug, f, ready: false, q: [] };
    const go = () => { o.w = SC.Widget(f); o.w.bind(SC.Widget.Events.READY, () => { o.ready = true; o.q.splice(0).forEach(g => g()); }); };
    if (window.SC && SC.Widget) go(); else { const s = document.createElement('script'); s.src = 'https://w.soundcloud.com/player/api.js'; s.onload = go; document.head.appendChild(s); }
    return o;
  },
  scBgm(k, u) {
    const [slug, at] = u.slice(3).split('@'), o = this.scPrep(slug), ms = (+at || 0) * 1000; let vol = this.vol * .5 * this.mv();
    const run = g => o.ready ? g() : o.q.push(g);
    const a = { get volume() { return vol; }, set volume(v) { vol = v; if (o.ready && !a.dead) o.w.setVolume(Math.round(v * 100)); }, pause() { a.dead = 1; run(() => o.w.pause()); } };
    run(() => { if (a.dead) return; o.w.setVolume(Math.round(vol * 100)); o.w.seekTo(ms); o.w.play();
      setTimeout(() => { if (!a.dead) o.w.getPosition(p => { if (p < ms - 1500) o.w.seekTo(ms); }); }, 600); });   // 재생 전 seekTo가 무시되는 경우가 있어 한 번 더
    this._bgm = { k, a }; if (typeof Music !== 'undefined' && Music.playing && Music.pause) { this._mu = 1; Music.pause(); }
  },
  bgm(k) {
    const u = this.BGM[k]; if (!u || this.muted() || (this._bgm && this._bgm.k === k)) return; this.stopBgm();
    if (u.startsWith('sc:')) { try { this.scBgm(k, u); } catch (e) {} return; }
    try { const a = new Audio(u); a.loop = true; a.volume = this.vol * .5 * this.mv(); a.play().catch(() => {}); this._bgm = { k, a }; if (typeof Music !== 'undefined' && Music.playing && Music.pause) { this._mu = 1; Music.pause(); } } catch (e) {}
  },
  fadeBgm(ms = 900) { const b = this._bgm; if (!b) return; this._bgm = null; this.stopCheer(); clearTimeout(this._dk); const v0 = b.a.volume, t0 = Date.now(), f = () => { const k = Math.min(1, (Date.now() - t0) / ms); b.a.volume = v0 * (1 - k); if (k < 1) requestAnimationFrame(f); else { b.a.pause(); this.resume(); } }; f(); },
  stopBgm() { this.stopCheer(); if (this._bgm) { this._bgm.a.pause(); this._bgm = null; } clearTimeout(this._dk); this.resume(); },
  // 환호성: 크게, 그동안 브금은 낮춘다 (팩 소리에 묻히지 않게)
  cheer() { if (this.muted()) return; const b = this._bgm; if (b) { b.a.volume = this.vol * .15 * this.mv(); clearTimeout(this._dk); this._dk = setTimeout(() => { if (this._bgm === b) b.a.volume = this.vol * .5 * this.mv(); }, 4500); } const u = this.SOUND.cheer; if (!u) return this.synth('cheer'); try { this.stopCheer(); const a = new Audio(u); a.volume = this.mv(); a.play().catch(() => {}); this._ch = a; } catch (e) {} },
  stopCheer() { if (this._ch) { this._ch.pause(); this._ch = null; } },
  // 팩 화면을 떠나면 브금도 끈다 (판타지 창단 화면은 라우트가 그대로라 예외)
  // ---------- Web Audio 기본음 ----------
  ac() { try { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; this._ac ||= new C(); if (this._ac.state === 'suspended') this._ac.resume(); return this._ac; } catch (e) { return null; } },
  noise(ac, sec) { const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * sec), ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = ac.createBufferSource(); n.buffer = b; return n; },
  env(ac, g, t, pts) { g.gain.setValueAtTime(0.0001, t); pts.forEach(([dt, v, lin]) => lin ? g.gain.linearRampToValueAtTime(v, t + dt) : g.gain.exponentialRampToValueAtTime(Math.max(.0001, v), t + dt)); },
  synth(kind) {
    if (this.muted()) return;
    const ac = this.ac(); if (!ac) return; const t = ac.currentTime + .02, out = ac.createGain(); out.gain.value = this.vol * this.mv(); out.connect(ac.destination);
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
  // RS27 (라이징 스타 27): 2027 시즌 유망 신인 시즌 카드 · OVR 고정 · [선수 id, OVR, 2027 소속팀(스토브 기준 · 2군 팀이면 1군 팀 로고), 전용 사진(assets/img/rs27)]
  //   현역 팩(스타터 · ELITE 선택)에는 안 나오고, 나머지 팩에는 모두 섞인다. 이벤트 › RS27 미션 · 상점 · 확률업 팩 (js/fantasy.js FzEvent)
  RS27: [
    ['haetae', 94, 'kiwoom-drx', 1], ['sharvel', 94, 'gen-g', 1], ['calix-syun-hyun-bin', 94, 'nongshim-redforce', 1], ['jiaqi', 94, 'invictus-gaming', 1], ['cloud-moon-hyeon-ho', 94, 'gen-g', 1],
    ['painter', 89, 't1-esports-academy'], ['eclipse-kim-min-jun', 89, 't1-esports-academy', 1], ['carim', 88, 'dn-soopers-challengers'], ['panther-park-ji-ho', 88, 'hanwha-life-esports-challengers'],
    ['hwichan', 87, 'kt-rolster-challengers'], ['flip-kim-sang-wook', 87, 'dn-soopers-challengers'], ['bluffing', 86, 'dn-soopers'], ['oddeye', 86, 'hanjin-brion-challengers'], ['janus-eom-ye-jun', 86, 'nongshim-esports-academy'],
    ['mihawk', 85, 'nongshim-esports-academy'], ['valiant-han-kang-hyun', 85, 'hanwha-life-esports-challengers'], ['fenrir-park-kang-jun', 85, 'kt-rolster'],
    ['garden-seol-jeong-won', 84, 'hanjin-brion-challengers'], ['jackal-lee-su-min', 84, 'hanwha-life-esports-challengers'], ['cracker-lee-jeong-wook', 83, 'kt-rolster-challengers'], ['lucy-hyun-soo-hoon', 82, 'nongshim-esports-academy'],
    ['lazyfeel', 82, 'kiwoom-drx'], ['solid-nam-hyeon-seo', 81, 'dplus-kia-challengers'], ['grizzly', 80, 'bnk-fearx-youth'],
  ],
  // RS 카드 능력치: 실제 선수 능력치를 같은 비율로 키워 카드 OVR에 맞춘다 (상한 없음 — 판타지)
  rsAttrs(x) {
    const h = Player.find(x.pid), A = h && h.p.attributes; if (!A) return Attributes.generate(x.role, Attributes.caFor(x.ovr, x.role), 20, Sim.rng('rs:' + x.id));
    const a = JSON.parse(JSON.stringify(A)), G4 = ['physical', 'macro', 'mental', 'role'];
    for (let i = 0; i < 6; i++) { const b = Attributes.ovrFree(a, x.role) || 1; if (Math.abs(b - x.ovr) < .5) break; const k = x.ovr / b; G4.forEach(g => Object.keys(a[g] || {}).forEach(q => { a[g][q] *= k; })); }
    G4.forEach(g => Object.keys(a[g] || {}).forEach(q => { a[g][q] = Math.round(a[g][q] * 10) / 10; }));
    return a;
  },
  // 팩 = 후보 조건(라인 · 리그 · 최소 OVR) + 확률 곡선. FC 모바일처럼 조건에 맞는 선수는 전부 목록에 있지만,
  // 뽑힐 무게 = 1 / (1 + e^((OVR − mid) / k)) 라서 mid보다 높을수록 급격히 희귀해진다 (최상위는 사실상 안 나온다)
  //   ICON 팩이 아니면 ICON 무게 ×0.1 · 픽업 선수 ×3 (픽업 팩은 ×pickup)
  //   sure: 앞 칸부터 최소 OVR 확정 (예: [80] = 1장은 80+) · bulk: 10개 묶음 (9개 값 · 문자열이면 그 팩 1개 덤) · limit: 주간 한도 · pity: 천장 집계 대상
  RK: { TOP: '탑', JGL: '정글', MID: '미드', BOT: '원딜', SUP: '서포터' },
  LGS: ['LCK', 'LPL', 'LEC', 'LCS'],
  LIST: [
    ...['TOP', 'JGL', 'MID', 'BOT', 'SUP'].map(r => ({ id: 'start-' + r, g: 'start', role: r, name: '스타터 팩', n: 1, price: 0, live: 1, mid: 77, k: 2.5 })),
    { id: 'rookie', g: 'shop', name: '루키 팩', n: 3, price: 2000, mid: 72, k: 3, bulk: 'pro', skin: 'k-rookie' },
    { id: 'pro', g: 'shop', name: '프로 팩', n: 5, price: 10000, mid: 80, k: 3, bulk: 'plus', skin: 'k-pro' },
    { id: 'role', g: 'shop', choose: 'role', name: '라인 팩', n: 3, price: 15000, mid: 80, k: 3, bulk: 1, skin: 'k-role' },
    { id: 'league', g: 'shop', choose: 'league', name: '리그 팩', n: 5, price: 20000, mid: 80, k: 3, bulk: 1 },
    { id: 'plus', g: 'prem', name: '프로 플러스 팩', n: 5, price: 40000, mid: 82, k: 3, sure: [80], limit: 10, pity: 1, eMul: 2, skin: 'k-plus', desc: '80+ 1장 확정' },
    { id: 'highlight', g: 'prem', name: '하이라이트 팩', n: 3, price: 70000, mid: 84, k: 3, sure: [85], limit: 5, pity: 1, eMul: 2, skin: 'k-hl', desc: '85+ 1장 확정' },
    { id: 'scout', g: 'prem', choose: 'role', scout: 1, name: '스카우트 팩', n: 3, price: 50000, min: 80, mid: 86, k: 3, limit: 3, pity: 1, eMul: 2, skin: 'k-scout', desc: '3장 중 1장 선택' },
    { id: 'mega', g: 'prem', name: '메가 팩', n: 12, price: 150000, mid: 82, k: 3, sure: [80, 80, 80], limit: 2, pity: 1, eMul: 2, skin: 'k-mega', desc: '80+ 3장 확정' },
    { id: 'pickup', g: 'pickup', name: '픽업 팩', n: 3, price: 60000, mid: 84, k: 3, sure: [85], limit: 10, pity: 1, eMul: 2, pickup: 25, skin: 'k-pick', desc: '85+ 1장 · 픽업 확률 업' },
    // 코칭스태프 카드: 실제 코치 능력치(밴픽 · 관리 · 전술 · 육성 1~20)와 특성을 그대로 가져온다 · OVR = 30 + 평균 × 3.4 (+헤드 2 · 특성당 1)
    { id: 'staff-start', g: 'staff', staff: 1, name: '스태프 스타터', n: 3, price: 0, mid: 70, k: 3, skin: 'k-staff', desc: '판타지 시작 시 1개 무료 · 코치 3명' },
    { id: 'staff', g: 'staff', staff: 1, name: '스태프 팩', n: 1, price: 8000, mid: 76, k: 3, bulk: 1, skin: 'k-staff' },
    { id: 'staff-field', g: 'staff', staff: 1, choose: 'field', name: '분야 스태프 팩', n: 1, price: 15000, mid: 80, k: 3, bulk: 1, skin: 'k-staff2', desc: '고른 분야 능력치가 높을수록 확률 업' },
    { id: 'staff-prem', g: 'staff', staff: 1, name: '스태프 프리미엄 팩', n: 3, price: 40000, mid: 82, k: 3, sure: [80], limit: 5, skin: 'k-staff3', desc: '80+ 1장 확정' },
    { id: 'icon-sure', g: 'special', iconOnly: 1, name: 'ICON 확정 팩', n: 1, price: 0, mid: 101, k: 3, skin: 'k-icon', desc: '리그 최종 우승 보상' },
    // 대회 우승 보상 (판타지): 월즈 = 모든 카드 OVR 상위 50장 · MSI = 상위 100장 (둘 다 같은 확률) · 퍼스트 스탠드 / EWC = 현역 90+ 3장 중 1장
    { id: 'worlds', g: 'special', top: 50, logo: 'worlds', name: '월즈 우승 팩', n: 1, price: 0, mid: 101, k: 3, skin: 'k-worlds', desc: '모든 카드 OVR 상위 50장 · 같은 확률' },
    { id: 'msi', g: 'special', top: 100, logo: 'msi', name: 'MSI 우승 팩', n: 1, price: 0, mid: 101, k: 3, skin: 'k-msi', desc: '모든 카드 OVR 상위 100장 · 같은 확률' },
    { id: 'elite-pick', g: 'special', live: 1, min: 90, flat: 1, scout: 1, name: 'ELITE 선택 팩', n: 3, price: 0, mid: 95, k: 3, skin: 'k-elite', desc: '현역 90+ · 3장 중 1장' },
    // 관리자 전용: 현역 OVR 상위 N명 중 동일 확률 — 팩 설계 체감용
    // 모든 선수 카드(현역 + ICON, 앞으로 나올 시즌 카드도) OVR 상위 N장 — TOP 1000은 사실상 전체
    ...[50, 100, 200, 1000].map(n => ({ id: 'adm-top' + n, g: 'admin', top: n, name: `TOP ${n} 동일 확률 팩`, n: 1, price: 1000, mid: 80, k: 3, skin: 'k-hl', desc: `모든 카드 OVR 상위 ${n}장 · 같은 확률` })),
    { id: 'adm-icon', g: 'admin', iconOnly: 1, flat: 1, name: 'ICON 동일 확률 팩', n: 1, price: 1000, mid: 101, k: 3, skin: 'k-icon', desc: '모든 ICON 같은 확률' },
    // 재료 카드: 경기에 못 나가는 강화 전용 카드. 등급(브론즈 · 실버 · 골드 · 다이아)이 강화 게이지 기준값 — OVR 숫자 대신 등급만 보인다
    { id: 'mat', g: 'mat', mat: { bronze: .7, silver: .25, gold: .045, dia: .005 }, name: '재료 팩', n: 3, price: 6000, bulk: 1, skin: 'k-mat', desc: '강화 재료 3장' },
    { id: 'mat-gold', g: 'mat', mat: { gold: .9, dia: .1 }, name: '골드 재료 팩', n: 1, price: 15000, limit: 5, skin: 'k-mat2', desc: '골드 이상 1장 확정' },
    { id: 'icon-pick', g: 'special', iconOnly: 1, choose: 'league', scout: 1, name: 'ICON 선택 팩', n: 3, price: 0, mid: 101, k: 3, skin: 'k-icon', desc: '시즌 최종 챌린저 · 3장 중 1장' },
    // RS27 이벤트 (js/fantasy.js FzEvent): 미션 보상 · 이벤트 상점 팩 — RS27 카드만 (OVR 높을수록 희귀: 94 한 장 약 0.6%)
    { id: 'rs27', g: 'event', rsOnly: 1, name: 'RS27 팩', n: 1, price: 0, mid: 86, k: 3, skin: 'k-rs', desc: 'RS27 24장 중 1장' },
    { id: 'rs27-85', g: 'event', rsOnly: 1, min: 85, name: 'RS27 85+ 팩', n: 1, price: 0, mid: 88, k: 3, skin: 'k-rs', desc: 'RS27 85+ 1장 확정' },
    { id: 'rs27-pick', g: 'event', rsOnly: 1, min: 88, scout: 1, name: 'RS27 선택 팩', n: 3, price: 0, mid: 90, k: 3, skin: 'k-rs', desc: 'RS27 88+ · 3장 중 1장' },
    // 상점 기간 한정: RS27 확률업 (이벤트 기간에만 · total: 이벤트 기간 구매 횟수)
    { id: 'rs-up', g: 'evshop', ev: 'rs27', name: 'RS27 확률업 팩', n: 3, price: 60000, mid: 84, k: 3, sure: [85], rsMul: 9, total: 3, pity: 1, eMul: 2, skin: 'k-rs', desc: '85+ 1장 · RS27 확률 ×9' },
  ],
  GROUPS: [['start', '스타터', '판타지 모드를 시작하면 라인마다 1개씩 무료로 받습니다 (그 라인 현역 선수만)'],
    ['shop', '상설 팩', '단일 또는 10개 묶음 (10개 값 = 9개 · 루키 · 프로는 윗급 팩 1개 덤)'],
    ['prem', '고급 팩', '단일만 · 주간 한도 · 천장 집계'],
    ['staff', '코칭스태프', '감독 · 코치 카드 — 밴픽 · 선수 관리 · 전술 · 육성 능력치와 특성이 그대로 팀에 적용됩니다'],
    ['mat', '재료 카드', '강화 전용 — 경기에는 못 나갑니다. 등급이 높을수록 강화 게이지가 많이 찹니다 (승리할 때도 1장)'],
    ['admin', '관리자 테스트', '관리자 전용 — 모든 카드(현역 + ICON) OVR 상위 N장 · ICON 전원 안에서 모두 같은 확률'],
    ['special', '특별 보상', '상점에서 팔지 않는 팩 — 미리보기에서만 열어볼 수 있습니다'],
    ['event', 'RS27 이벤트 보상', '이벤트 › RS27 미션 · 이벤트 상점에서 받는 팩 — 미리보기에서만 열어볼 수 있습니다']],
  // 재료 등급: 강화 게이지에서 이 OVR 카드로 친다 (게이지 기준 상한 95 = 다이아)
  MAT: { bronze: ['브론즈', 80], silver: ['실버', 86], gold: ['골드', 91], dia: ['다이아', 95] },
  // 재료 카드 얼굴: 4대 리그 밖 지역 스타 (월드 셀렉션) — 실제 경기 능력치는 없고 이름 · 국적 · 지역만
  MAT_P: [['Levi', 'JGL', 'Vietnam', 'VCS'], ['Optimus', 'MID', 'Vietnam', 'VCS'], ['Zeros', 'TOP', 'Vietnam', 'VCS'], ['Kiaya', 'TOP', 'Vietnam', 'VCS'], ['Palette', 'SUP', 'Vietnam', 'VCS'], ['Slayder', 'BOT', 'Vietnam', 'VCS'],
    ['Maple', 'MID', 'Taiwan', 'PCS'], ['Westdoor', 'MID', 'Taiwan', 'PCS'], ['Ziv', 'TOP', 'Taiwan', 'PCS'], ['SwordArt', 'SUP', 'Taiwan', 'PCS'], ['Bebe', 'BOT', 'Taiwan', 'PCS'], ['Hanabi', 'TOP', 'Taiwan', 'PCS'],
    ['Evi', 'TOP', 'Japan', 'LJL'], ['Ceros', 'MID', 'Japan', 'LJL'], ['Yutapon', 'BOT', 'Japan', 'LJL'], ['Steal', 'JGL', 'Japan', 'LJL'],
    ['brTT', 'BOT', 'Brazil', 'CBLOL'], ['Robo', 'TOP', 'Brazil', 'CBLOL'], ['Tinowns', 'MID', 'Brazil', 'CBLOL'], ['Titan', 'BOT', 'Brazil', 'CBLOL'], ['Ranger', 'JGL', 'Brazil', 'CBLOL'],
    ['Oddie', 'JGL', 'Peru', 'LLA'], ['Closer', 'JGL', 'Turkey', 'TCL'], ['Edward', 'SUP', 'Russia', 'LCL'], ['Darien', 'TOP', 'Russia', 'LCL']],
  matCard(tier, i) { const [name, role, nation, region] = this.MAT_P[i], [, ref] = this.MAT[tier];
    return { id: `mat-${tier}-${name.toLowerCase()}`, name, role, nation, league: region, mat: tier, ovr: ref }; },
  matOf(id) { const m = /^mat-(bronze|silver|gold|dia)-(.+)$/.exec(id || ''); if (!m) return null; const i = this.MAT_P.findIndex(p => p[0].toLowerCase() === m[2]); return i < 0 ? null : this.matCard(m[1], i); },
  CL_W: .25,   // 2군 카드 가중치: 2군이 들어와도 팩 등급 확률이 크게 안 흔들리게
  PITY: { e: 120, i: 600, p: 30 },   // ELITE(90+) · ICON 천장 (카드 장수) · 픽업 천장 (픽업 팩 개수)
  coins: 500000, opened: [], sel: { role: 'MID', league: 'LCK', scout: 'MID', 'icon-pick': 'LCK', 'staff-field': 'draft' }, pity: { e: 0, i: 0, p: 0 }, used: { wk: null },
  mk(id, extra) { let fix = 0; if (!extra && typeof id === 'string' && id.includes(':')) { [id, extra] = id.split(':'); fix = 1; }   // 'role:TOP' = 탑 고정 라인 팩 (보상 팩)
    const b = this.LIST.find(x => x.id === id); if (!b) return null; const v = extra || this.sel[id], pk = { ...b };
    if (b.choose === 'role') { pk.role = v || 'MID'; if (fix) { pk.fixed = 1; delete pk.choose; } } if (b.choose === 'league') pk.league = v || 'LCK'; if (b.choose === 'field') pk.field = v || 'draft'; return pk; },
  FIELD: { draft: '밴픽', manage: '관리', tactic: '전술', develop: '육성' },
  // 게임 날짜 기준 주 (월요일 시작) — 주간 한도 · 픽업 교체
  week() { const d = new Date((typeof Schedule !== 'undefined' && Schedule.today ? Schedule.today() : '2027-01-04') + 'T00:00:00Z'); return Math.floor((d.getTime() / 864e5 + 3) / 7); },
  usedN(pk) { const w = this.week(); if (this.used.wk !== w) this.used = { wk: w }; return this.used[pk.id] || 0; },
  // 픽업: 주마다 현역 OVR 88+ 중 2명 (주 번호로 고정)
  pickups() { const w = this.week(); if (this._pk && this._pk.w === w) return this._pk.ids;
    const L = this.pool().live.filter(c => c.ovr >= 88).sort((a, b) => a.id < b.id ? -1 : 1), r = Sim.rng('pickup:' + w), ids = [];
    while (ids.length < 2 && ids.length < L.length) { const c = L[Math.floor(r() * L.length)]; if (!ids.includes(c.id)) ids.push(c.id); }
    this._pk = { w, ids }; return ids; },
  cands(pk) {
    const P = this.pool(), L = pk.staff ? P.staff : pk.iconOnly ? P.icon : pk.rsOnly ? P.rs : pk.live ? P.live : P.all;
    return L.filter(c => (!pk.role || c.role === pk.role) && (!pk.league || c.league === pk.league) && (!pk.min || c.ovr >= pk.min) && (!pk.only || pk.only.includes(c.id)));
  },
  odds(pk) {
    if (pk.mat) { const O = []; Object.entries(pk.mat).forEach(([t, p]) => this.MAT_P.forEach((x, i) => O.push({ c: this.matCard(t, i), p: p / this.MAT_P.length }))); return O.sort((a, b) => b.c.ovr - a.c.ovr); }
    const L = this.cands(pk), up = this.pickups();
    if (pk.flat) return L.map(c => ({ c, p: 1 / L.length }));   // 관리자: 후보 전원 같은 확률
    if (pk.top) { const T = L.filter(c => !c.staff).sort((a, b) => b.ovr - a.ovr).slice(0, pk.top); return T.map(c => ({ c, p: 1 / T.length })); }
    const w = L.map(c => (c.icon && !pk.iconOnly ? .1 : 1) * (c.cl ? this.CL_W : 1) * (up.includes(c.id) ? pk.pickup || 3 : 1) * (!c.icon && c.ovr >= 90 ? pk.eMul || 1 : 1) * (c.rs ? pk.rsMul || 1 : 1) / (1 + Math.exp(((pk.field ? 30 + c.st[pk.field] * 3.4 : c.ovr) - pk.mid) / pk.k)));
    const s = w.reduce((a, b) => a + b, 0) || 1;
    return L.map((c, i) => ({ c, p: w[i] / s })).sort((a, b) => b.c.ovr - a.c.ovr || b.p - a.p);
  },
  tierP(pk) { if (pk.mat) return Object.entries(pk.mat).map(([t, p]) => ['m-' + t, p]); const o = {}; this.odds(pk).forEach(({ c, p }) => { const t = c.icon ? 'icon' : this.tierOf(c.ovr); o[t] = (o[t] || 0) + p; }); return ['base', 'star', 'elite', 'icon'].filter(t => o[t] > 0).map(t => [t, o[t]]); },
  pct(p) { const v = p * 100; return v >= 10 ? v.toFixed(0) + '%' : v >= 1 ? v.toFixed(1) + '%' : v >= .01 ? v.toFixed(2) + '%' : v > 0 ? v.toPrecision(2).replace(/e-(\d+)/, (m, e) => '×10⁻' + e) + '%' : '0%'; },
  tierOf(o) { return o >= 90 ? 'elite' : o >= 80 ? 'star' : 'base'; },   // 현역 카드 (ICON은 c.icon으로 따로) · 스타 기준 71 → 80 (스타가 너무 흔했다 — 베타 피드백)
  TIER_KO: { base: '베이스', star: '스타', elite: '엘리트', icon: 'ICON', 'm-bronze': '브론즈', 'm-silver': '실버', 'm-gold': '골드', 'm-dia': '다이아' },
  // 시즌 카드: 연도마다 무늬 · 모양이 바뀐다 (4가지가 돌아가며) · 'LIVE 27'
  yy() { let y = 0; try { y = typeof Schedule !== 'undefined' && Schedule.season ? +Schedule.season() : 0; } catch (e) {} return y > 2000 ? y : 2027; },
  pool() {
    if (this._pool) return this._pool;
    const out = { base: [], star: [], elite: [], icon: [], live: [] };
    // 카드 소속 = 원래(시즌 시작) 소속팀: 게임 속 이적 · 방출 · 판타지 FA 처리를 따라가지 않는다 (Faker가 이적해도 T1 카드)
    const home = p => App.db.teams.find(x => x.id === ((p._o && p._o.team) || p.team));
    // 2군(CL · 아카데미) 실명 선수도 현역 카드 — 게임이 만든 가상 2군(p.made)은 빼고, 카드 팀은 1군 팀 (T1 2군 Cloud → T1 카드)
    const seen = new Set();
    const clIds = new Set(App.db.teams.flatMap(t => (t.cl || []).map(p => p.id)));
    [...App.db.teams.map(t => [...t.players, ...(t.cl || [])]), (App.db.free && App.db.free.players) || []].flat().forEach(p => { if (!p.ovr || p.role === 'COACH' || p.gen || p.made || p.rookie || p.fz || seen.has(p.id)) return; seen.add(p.id); const t = home(p); if (!t || !this.LGS.includes(t.league)) return;
      const c = { id: p.id, name: p.name, role: p.role, nation: p.nation, ovr: typeof FzAI !== 'undefined' ? FzAI.base(p) : p.ovr,   // 판타지 AI 강화분(+1~)은 카드 OVR에 넣지 않는다 (HongQ 89가 90 엘리트로 나왔다)
        photo: p.photo, team: t, league: t.league, ...(clIds.has(p.id) ? { cl: 1 } : {}) }; out[this.tierOf(p.ovr)].push(c); out.live.push(c); });
    out.icon = (this.iconData || this.ICONS).map(x => ({ ...x, ovr: x.ovr || x.suggest || 100, tmp: !x.ovr, icon: true }));   // ovr을 아직 안 정한 ICON은 커리어 기록 참고값(suggest) · 없으면 100
    const TM = id => id && (App.db.teams.find(x => x.id === id) || App.db.teams.find(x => x.clTeam && x.clTeam.id === id));
    out.rs = this.RS27.map(([pid, ovr, tm, ph]) => { const h = Player.find(pid), t = TM(tm) || (h && h.t); if (!h || !t) return null;
      return { id: 'rs27-' + pid, pid, rs: 1, season: 'RS27', name: h.p.name, role: h.p.role, nation: h.p.nation, ovr, photo: ph ? `assets/img/rs27/${pid}.webp` : h.p.photo, team: t, league: t.league || 'LCK' }; }).filter(Boolean);
    out.all = [...out.live, ...out.rs, ...out.icon];
    out.staff = [];
    App.db.teams.filter(t => this.LGS.includes(t.league)).forEach(t => (t.staff || []).forEach(s => { const c = typeof Coach !== 'undefined' ? Coach.of(s, t) : null; if (!c) return;
      const st = { draft: c.draft, manage: c.manage, tactic: c.tactic, develop: c.develop }, avg = (st.draft + st.manage + st.tactic + st.develop) / 4, tr = (c.traits || []).map(k => Coach.TRAITS[k]).filter(Boolean);
      out.staff.push({ id: s.id, name: s.name, role: 'COACH', staff: true, head: !!c.head, nation: s.nation, photo: s.photo, team: t, league: t.league, st, traits: tr.map(x => x[0]), ovr: Math.min(99, Math.round(30 + avg * 3.4 + (c.head ? 2 : 0) + tr.length)) }); }));
    return (this._pool = out);
  },
  draw(O) { let r = Math.random(); for (const o of O) { r -= o.p; if (r <= 0) return o.c; } return O[O.length - 1].c; },
  // 한 팩 열기. 천장: ELITE 120장 · ICON 600장 (카드 장수, 고급 · 픽업 팩만 센다) · 천장 80%부터 ELITE 확률이 조금씩 오른다 (소프트 천장)
  //   픽업 팩 30개 동안 픽업 선수가 안 나오면 다음 팩 1장은 픽업 선수
  open(pk) {
    if (pk.mat) { const O = this.odds(pk); return Array.from({ length: pk.n }, () => this.draw(O)).sort((a, b) => b.ovr - a.ovr); }
    const cards = [], P = this.PITY, sure = pk.sure || [], up = this.pickups();
    const forcePick = pk.pickup && this.pity.p >= P.p - 1;
    for (let i = 0; i < pk.n; i++) {
      let q = { ...pk, min: Math.max(pk.min || 0, sure[i] || 0) };
      if (pk.pity) {
        if (this.pity.i >= P.i - 1) q = { ...q, iconOnly: 1, min: 0 };
        else if (this.pity.e >= P.e - 1) q.min = 90;
        else if (this.pity.e > P.e * .8) q.eMul = (pk.eMul || 1) + 4 * (this.pity.e - P.e * .8) / (P.e * .2);
      }
      if (forcePick && i === 0) q = { ...q, only: up, min: 0 };
      const O = this.odds(q); let c = this.draw(O);
      if (pk.scout) for (let t = 0; t < 30 && cards.some(x => x.id === c.id && !!x.icon === !!c.icon); t++) c = this.draw(O);   // 3장 중 1장: 같은 카드가 두 번 나오지 않게
      cards.push(c);
      if (pk.pity) { const el = c.icon || c.ovr >= 90; this.pity.e = el ? 0 : this.pity.e + 1; this.pity.i = c.icon ? 0 : this.pity.i + 1; }
    }
    if (pk.pickup) this.pity.p = cards.some(c => up.includes(c.id)) ? 0 : this.pity.p + 1;
    return pk.scout ? cards : cards.sort((a, b) => b.ovr - a.ovr);
  },
  // ---------- 카드 ----------
  flagUrl(n, w = 320) { const h = G.NATION[n]; return h ? `https://flagcdn.com/w${w}/${h[0]}.png` : ''; },
  // 카드 사진 · 국기는 화면 가까이 올 때 받는다 (data-src — 아래 「카드 사진 미리 받기」가 보이는 화면 위아래 4장 거리 안에 들어오면 src로 바꾼다).
  //   카드 수백 장인 내 카드 · 컬렉션에서 사진을 한꺼번에 받아 메모리를 크게 쓰던 것 (2.0.4)
  card(c, cls = '') {
    if (c.staff) return this.staffCard(c, cls);
    if (c.mat) return this.matHtml(c, cls);
    const tr = c.icon ? 'icon' : this.tierOf(c.ovr), f = this.flagUrl(c.nation, 80);
    const full = c.icon && c.photo, Y = this.yy() % 100;   // ICON 사진은 카드 전체 배경으로
    return `<div class="pk-card ${c.rs ? `t-rs rs-sv live sz3 ${c.ovr >= 94 ? 'rs-top ' : ''}` : `t-${tr} ${c.icon ? '' : `live sz${this.yy() % 4} `}`}${cls}${full ? ' art' : ''}${full && c.photoFit === 'head' ? ' head' : ''}"${c.icon ? ` data-icon="${c.id}"` : c.staff ? '' : ` data-live="${c.id}"`}${full ? ` style="--art:url('${UI.esc(new URL(c.photo, location.href).href)}')"` : ''}>
      ${c.icon ? '' : `<span class="pk-wm">${c.rs ? 27 : Y}</span>`}
      ${full ? '<i class="pk-photo"></i>' : ''}${c.rs && c.ovr >= 94 ? '<i class="rs-fx"><s></s><b></b></i>' : ''}<div class="pk-ovr"${c.tmp ? ' title="OVR 미정 (임시)"' : ''}><b>${c.ovr}${c.tmp ? '<sup>*</sup>' : ''}</b><span class="pk-pos">${c.role}</span>${c.lv ? `<em class="pk-lv l${c.lv >= 8 ? 3 : c.lv >= 5 ? 2 : 1}">${c.lv}</em>` : ''}</div>
      <div class="pk-art">${full ? '' : c.photo ? `<img data-src="${UI.esc(c.photo)}" alt="" decoding="async" data-pf="${UI.esc(c.name.slice(0, 1))}">` : `<i data-n="${UI.esc(c.name.slice(0, 1))}">${UI.esc(c.name.slice(0, 1))}</i>`}</div>
      <div class="pk-name">${c.season && !c.rs ? `<small class="pk-yy">${UI.esc(c.season)}</small>` : ''}${UI.esc(c.name)}</div>
      ${!c.icon && c.trait && c.trait.name ? `<div class="pk-trait" title="${UI.esc(c.trait.desc || '')}">✦ ${UI.esc(c.trait.name)}</div>` : ''}
      <div class="pk-meta">${f ? `<img class="pk-flag" data-src="${f}" alt="">` : ''}${c.icon ? `${this.lgLogo(c.league, 'sm')}<span class="pk-ictag">ICON</span>` : `${G.team(c.team, 'xs')}${this.lgMark(c.league)}`}</div>
    </div>`;
  },
  // 재료 카드: OVR 대신 등급 보석 · '강화 재료' 띠 — 한눈에 선수 카드와 다르게
  matHtml(c, cls = '') {
    const [tk] = this.MAT[c.mat] || ['재료'], f = this.flagUrl(c.nation, 80);
    return `<div class="pk-card pk-mat m-${c.mat} ${cls}" data-mat="${UI.esc(c.id)}" title="강화 재료 · ${tk} (게이지 기준 OVR ${c.ovr})">
      <div class="pm-gem"><i></i><b>${tk}</b></div><span class="pm-pos">${c.role}</span>
      <div class="pm-mono">${UI.esc(c.name.slice(0, 1).toUpperCase())}</div>
      <div class="pk-name">${UI.esc(c.name)}</div>
      <div class="pk-meta">${f ? `<img class="pk-flag" data-src="${f}" alt="">` : ''}${this.lgMark(c.league)}</div>
      <div class="pm-band">강화 재료</div>
    </div>`;
  },
  staffCard(c, cls = '') {
    const tr = this.tierOf(c.ovr), f = this.flagUrl(c.nation, 80), Y = this.yy() % 100;
    return `<div class="pk-card t-${tr} live staff sz${this.yy() % 4} ${cls}" data-staff="${c.id}"><span class="pk-wm">${Y}</span>
      <div class="pk-ovr"><b>${c.ovr}</b><span class="pk-pos">${c.head ? 'HEAD' : 'COACH'}</span></div>
      <div class="pk-art">${c.photo ? `<img data-src="${UI.esc(c.photo)}" alt="" onerror="this.remove()">` : `<i data-n="${UI.esc(c.name.slice(0, 1))}">${UI.esc(c.name.slice(0, 1))}</i>`}</div>
      <div class="pk-name">${UI.esc(c.name)}</div>
      <div class="pk-cst">${Object.entries(this.FIELD).map(([k, v]) => `<span><small>${v}</small><b>${(v => Number.isInteger(+v) ? v : (+v).toFixed(1))(c.st[k])}</b></span>`).join('')}</div>
      ${c.traits.length ? `<div class="pk-trait">✦ ${UI.esc(c.traits[0])}${c.traits.length > 1 ? ` +${c.traits.length - 1}` : ''}</div>` : ''}
      <div class="pk-meta">${f ? `<img class="pk-flag" data-src="${f}" alt="">` : ''}${G.team(c.team, 'xs')}${this.lgMark(c.league)}</div>
    </div>`;
  },
  // ---------- 상점 ----------
  // ICON 데이터: data/icons.json (ovr 100~119 · 전용 특성). 없으면 위 임시 목록
  load() { return this._ld ||= fetch('data/icons.json').then(r => r.ok ? r.json() : null).then(d => { if (d && d.icons) { this.iconData = d.icons; this._pool = null; } }).catch(() => {}); },
  // ICON 세부 능력치: OVR에 맞춰 포지션 기준값을 고르게 올린다 (ICON은 능력치 상한 22 — 99를 넘는 OVR을 위해). 판타지 모드 경기에서 쓴다
  iconAttrs(x) {
    // ICON은 능력치 상한 30 (현역은 20 · OVR 99를 크게 넘기 위해). 포지션 목표 평균 주변으로 넓게 흩뿌려 강점이 드러나게 한 뒤 평균을 OVR에 맞춘다
    const MAX = 30, ca = Attributes.caFor(x.ovr || x.suggest || 100, x.role), r = Sim.rng('icon:' + x.id), cap = v => Math.max(1, Math.min(MAX, v));
    const spread = keys => Object.fromEntries(Object.keys(keys).map(k => [k, cap(ca + (r() - .5) * 8)]));
    const a = { physical: spread(Attributes.groups.physical.keys), macro: spread(Attributes.groups.macro.keys), mental: spread(Attributes.groups.mental.keys), role: spread(Attributes.role[x.role] || {}), hidden: {} };
    for (let i = 0; i < 4; i++) { const k = ca / (Attributes.raw(a, x.role) || 1); ['physical', 'macro', 'mental', 'role'].forEach(g => Object.keys(a[g]).forEach(q => { a[g][q] = cap(a[g][q] * k); })); }
    ['physical', 'macro', 'mental', 'role'].forEach(g => Object.keys(a[g]).forEach(q => { a[g][q] = Math.round(a[g][q] * 10) / 10; }));
    const up = x.trait && x.trait.fx && x.trait.fx.attrGroup;   // 전용 특성: 능력치 분류 전체 +n (예: 고전파 = 기술 전부 +2)
    if (up && a[up[0]]) Object.keys(a[up[0]]).forEach(q => { a[up[0]][q] = Math.round(cap(a[up[0]][q] + up[1]) * 10) / 10; });
    return a;
  },
  // 카드 시즌별 효과 (카드 뒷면에 표시). 새 시즌 카드가 생기면 여기에 더한다
  SEASON_FX: {
    icon: ['모든 챔피언 숙련도 20'],
    live: ['실제 선수의 챔피언 숙련도 · 특성', 'OVR은 강화로만 오름'],
    rs: ['RS27 — 2027 라이징 스타 · 유망 신인 특별 OVR', '실제 선수의 챔피언 숙련도 · 특성', 'OVR은 강화로만 오름'],
  },
  // ---------- ICON 프로필 ----------
  // 카드 프로필: ICON · 현역(LIVE) 모두. o.attr: 판타지 카드처럼 고정해 둔 능력치
  profile(x, o = {}) {
    if (x.staff) return this.staffProfile(x, o);
    const IC = !!x.icon, RS = !!x.rs, real = !IC && Player.find(x.pid || x.id), live = IC ? x.photoOf && Player.find(x.photoOf) : real;
    const a = o.attr || (IC ? this.iconAttrs(x) : RS ? this.rsAttrs(x) : real && real.p.attributes); if (!a) return;
    const MAXV = Math.max(IC ? 30 : 20, ...['physical', 'macro', 'mental', 'role'].flatMap(g => Object.values(a[g] || {}))), YY = x.yy || this.yy() % 100;
    const card = IC ? { ...x, icon: true, photo: x.photo || (live && live.p.photo) } : x;
    const G2 = Attributes.groups, skip = Attributes.SKIP[x.role] || [];
    // o.base: 강화·진화 전 기본 능력치. 기본값을 보여주고, 오른 만큼은 초록 막대 + 초록 +n
    const B = o.base || a;
    const bar = (g, k, label) => { const v = a[g][k], b0 = Math.min(v, (B[g] || {})[k] ?? v), d = Math.round(v) - Math.round(b0), w = x => Math.min(100, x / MAXV * 100);
      return `<div class="ip-attr"><span>${label}</span><i><b style="width:${w(b0)}%"></b>${d > 0 ? `<b class="ip-up" style="left:${w(b0)}%;width:${Math.max(0, w(v) - w(b0))}%"></b>` : ''}</i><em>${Math.round(b0)}${d > 0 ? `<u class="ip-plus">+${d}</u>` : ''}</em></div>`; };
    const grp = (g, label, keys) => `<div class="ip-grp"><h4>${label}</h4>${Object.entries(keys).filter(([k]) => !skip.includes(k)).map(([k, l]) => bar(g, k, l)).join('')}</div>`;
    const tr = IC ? (x.traits || []).map(id => Traits.byId && Traits.byId[id]).filter(Boolean) : (typeof Traits !== 'undefined' ? Traits.of(x.pid || x.id) : []).filter(Boolean);
    const pool = x.champs && x.champs.length ? x.champs.map(c => ({ c })) : live ? Mastery.pool(live.p.id).slice().sort((p, q) => (q.g || 0) - (p.g || 0)).slice(0, 5) : [];
    const flag = this.flagUrl(x.nation, 80);
    const ov = document.createElement('div'); ov.className = `ip-stage${IC ? '' : RS ? ` t-${this.tierOf(x.ovr)} sz3 rs` : ` t-${this.tierOf(x.ovr)} sz${(x.yy || this.yy()) % 4}`}`;   // 현역 카드: 등급 색 · 시즌 무늬
    ov.innerHTML = `<div class="ip-box">
      <div class="ip-left"><div class="ip-flip" title="카드를 눌러 뒤집기"><div class="ip-in">
          <div class="ip-front">${this.card(card, 'big2 in')}</div>
          <div class="ip-back"><div class="ip-bk"${IC ? '' : ` data-yy="${YY}"`}><span class="ip-icon">${IC ? 'ICON' : RS ? 'RS 27' : `LIVE ${YY}`}</span><h3>${UI.esc(x.name)}</h3><small>${IC ? `${UI.esc(x.league)} 레전드` : `${UI.esc((x.team || {}).name || x.league || '')}`} · ${G.ROLE_KO[x.role]}</small>
            <p class="ip-desc">${IC ? 'ICON — 각 리그를 빛낸 레전드들. 한 시즌이 아니라 커리어 전체를 기리는 카드입니다.' : RS ? 'RS 27 — 라이징 스타 27. 2027 시즌 떠오르는 신인을 기리는 카드로, 실제보다 높은 특별 OVR이 고정됩니다.' : `LIVE ${YY} — 20${YY} 시즌 능력치를 담은 카드입니다. 판타지 카드는 뽑은 날 능력치 그대로 고정됩니다.`}</p>
            ${IC ? (x.bio ? `<p class="ip-bio">${UI.esc(x.bio)}</p>` : '<p class="ip-bio">약력 준비 중</p>') : `<p class="ip-bio">${UI.esc(G.nationName(x.nation))} · ${UI.esc(x.league || '')} · OVR ${x.ovr} · ${this.TIER_KO[this.tierOf(x.ovr)]}</p>`}
            <div class="ip-sfx"><b>카드 시즌 효과</b>${(IC ? this.SEASON_FX.icon : RS ? this.SEASON_FX.rs : this.SEASON_FX.live).map(t => `<span>${t}</span>`).join('')}</div></div></div>
        </div></div><p class="ip-tag">카드를 눌러 뒤집기</p></div>
      <div class="ip-right">
        <div class="ip-head"><div><span class="ip-icon">${IC ? 'ICON' : RS ? 'RS 27' : `LIVE ${YY}`}</span><span class="ip-lg">${IC ? `${UI.esc(x.league)} 레전드` : `${UI.esc((x.team || {}).short || '')} · ${UI.esc(x.league || '')}`}</span>
          <h2>${UI.esc(x.name)}</h2><p>${flag ? `<img src="${flag}" alt="">` : ''}${UI.esc(G.nationName(x.nation))} · ${G.ROLE_KO[x.role]}</p></div>
          <div class="ip-ovr"><b>${x.ovr}</b><small>${x.lv ? `${x.lv}강` : 'OVR'}</small></div></div>
        <div class="ip-attrs">${grp('physical', G2.physical.label, G2.physical.keys)}${grp('macro', G2.macro.label, G2.macro.keys)}${grp('mental', G2.mental.label, G2.mental.keys)}${grp('role', '포지션 특화', Attributes.role[x.role])}</div>
        <h4 class="ip-h">특성</h4>
        <div class="ip-traits">${tr.map(t => `<div class="ip-tr"><span>${t.icon || '★'}</span><div><b>${UI.esc(t.name)}</b><p>${UI.esc(t.desc)}</p></div></div>`).join('')}
          ${x.trait ? `<div class="ip-tr"><span>${x.trait.icon || '✦'}</span><div><b>${UI.esc(x.trait.name)}</b><p>${UI.esc(x.trait.desc || '')}</p></div></div>` : ''}</div>
        ${pool.length ? `<h4 class="ip-h">대표 챔피언</h4><div class="ip-champs">${pool.map(e => `<div>${SoloQ.ic(e.c)}<small>${UI.esc((Champions.byId[e.c] || {}).name || e.c)}</small></div>`).join('')}</div>` : ''}
      </div>
      <div class="ip-foot"><button class="ip-close">닫기</button>${o.acts ? `<div class="ip-acts">${o.acts}</div>` : ''}<span>LM 27 · 판타지 카드</span></div>
    </div>`;
    document.body.appendChild(ov);
    ov.onclick = e => { if (e.target === ov || e.target.closest('.ip-close')) return ov.remove(); const ia = e.target.closest('[data-ipa]'); if (ia) { ov.remove(); return o.onAct && o.onAct(ia.dataset.ipa); } const f = e.target.closest('.ip-flip'); if (f) f.classList.toggle('flip'); };
  },
  // 코치 카드 프로필
  staffProfile(x, o = {}) {
    const tr = this.tierOf(x.ovr), Y = x.yy || this.yy() % 100, st = x.st || {}, flag = this.flagUrl(x.nation, 80);
    const desc = typeof Coach !== 'undefined' ? (x.traits || []).map(n => Object.values(Coach.TRAITS).find(t => t[0] === n)).filter(Boolean) : [];
    const ov = document.createElement('div'); ov.className = `ip-stage t-${tr} sz${(x.yy || this.yy()) % 4}`;
    ov.innerHTML = `<div class="ip-box"><div class="ip-left"><div class="ip-front">${this.card(x, 'big2 in')}</div></div>
      <div class="ip-right"><div class="ip-head"><div><span class="ip-icon">STAFF ${Y}</span><span class="ip-lg">${UI.esc((x.team || {}).short || '')} · ${UI.esc(x.league || '')}</span>
        <h2>${UI.esc(x.name)}</h2><p>${flag ? `<img src="${flag}" alt="">` : ''}${UI.esc(G.nationName(x.nation))} · ${x.head ? '헤드 코치' : '코치'}</p></div><div class="ip-ovr"><b>${x.ovr}</b><small>OVR</small></div></div>
        <div class="ip-attrs"><div class="ip-grp"><h4>코칭 능력치</h4>${Object.entries(this.FIELD).map(([k, l]) => `<div class="ip-attr"><span>${l}</span><i><b style="width:${Math.min(100, (st[k] || 0) / 20 * 100)}%"></b></i><em>${st[k] ?? '-'}</em></div>`).join('')}</div></div>
        <h4 class="ip-h">특성</h4><div class="ip-traits">${desc.map(t => `<div class="ip-tr"><span>✦</span><div><b>${UI.esc(t[0])}</b><p>${UI.esc(t[1] || '')}</p></div></div>`).join('') || '<p class="pk-note">특성 없음</p>'}</div></div>
      <div class="ip-foot"><button class="ip-close">닫기</button>${o.acts ? `<div class="ip-acts">${o.acts}</div>` : ''}<span>LM 27 · 판타지 카드</span></div></div>`;
    document.body.appendChild(ov);
    ov.onclick = e => { if (e.target === ov || e.target.closest('.ip-close')) return ov.remove(); const ia = e.target.closest('[data-ipa]'); if (ia) { ov.remove(); return o.onAct && o.onAct(ia.dataset.ipa); } };
  },
  // 어느 화면이든 카드를 누르면 프로필 (팩깡 연출 · 프로필 창 안은 제외). 판타지 내 카드는 Fantasy가 먼저 처리한다
  openAny(el) {
    const P = this.pool();
    if (el.dataset.icon) { const x = P.icon.find(y => y.id === el.dataset.icon); return x && this.profile(x); }
    if (el.dataset.live) { const x = P.live.find(y => y.id === el.dataset.live) || P.rs.find(y => y.id === el.dataset.live); return x && this.profile(x); }
    if (el.dataset.staff) { const x = P.staff.find(y => y.id === el.dataset.staff); return x && this.profile(x); }
  },
  // 리그 로고 (assets/leagues) — 어두운 로고는 CSS에서 밝게
  // 전광판에 쓰는 이미지(뒷배경 · 국기 · 팀 로고 · 리그 로고 · 선수 사진)는 팩을 열기 전에 미리 받아 둔다 — 안 그러면 처음 열 때 전광판이 뜬 뒤에야 뒷배경이 늦게 채워진다
  BG: { live: 'assets/img/packs/bg-live.webp', icon: 'assets/img/packs/bg-icon.webp', rs: 'assets/img/packs/bg-rs27.webp' }, _img: {},
  preImg(u) { if (!u || this._img[u]) return; const im = new Image(); im.decoding = 'async'; im.src = u; this._img[u] = im; if (im.decode) im.decode().catch(() => {}); },
  warm(c) { Object.values(this.BG).forEach(u => this.preImg(u)); if (!c) return;
    if (c.rs) { this.preImg(this.BG.rs); try { PackFX.scPrep(PackFX.BGM.rs.slice(3).split('@')[0]); } catch (e) {} }
    this.preImg(this.flagUrl(c.nation)); this.preImg(c.photo); if (c.team && c.team.logo) this.preImg(c.team.logo); if (c.icon && this.LGS.includes(c.league)) this.preImg(`assets/leagues/${c.league.toLowerCase()}.png`); },
  // 카드 아래 리그 표시: LCK · LPL · LEC · LCS는 리그 로고, 그 밖(CL 등)은 글자
  lgMark(lg) { return this.LGS.includes(lg) ? this.lgLogo(lg, 'sm pk-lgi') : `<span class="pk-lg">${UI.esc(lg || '')}</span>`; },
  lgLogo(lg, cls = '') { return this.LGS.includes(lg) ? `<img class="lg-logo lg-${lg.toLowerCase()} ${cls}" src="assets/leagues/${lg.toLowerCase()}.png" alt="${lg}" title="${lg}">` : `<b>${UI.esc(lg || '')}</b>`; },
  // ---------- 팩 디자인 ----------
  skin(pk) { return pk.g === 'start' ? 'k-start' : pk.choose === 'league' && !pk.iconOnly ? 'k-lg lg-' + pk.league : pk.skin || ''; },
  packArt(pk, cls = '') {
    const em = pk.logo ? `<img class="pk-trophy" src="assets/img/trophy/${pk.logo}.png" alt="">` : pk.staff ? `<b>${pk.field ? this.FIELD[pk.field] : pk.id === 'staff-prem' ? 'STAFF<br>PRE' : 'STAFF'}</b>` : pk.iconOnly ? (pk.league ? this.lgLogo(pk.league) : '<b>ICON</b>') : pk.role ? G.pos(pk.role) : pk.league ? this.lgLogo(pk.league) : `<b>${{ rookie: 'ROOKIE', pro: 'PRO', plus: 'PRO+', highlight: 'HL', mega: 'MEGA', pickup: 'PICK<br>UP', 'adm-top50': 'TOP<br>50', 'adm-top100': 'TOP<br>100', 'adm-top200': 'TOP<br>200', 'adm-top1000': 'TOP<br>1000', 'adm-ap26': 'AP<br>26', 'elite-pick': 'ELITE<br>PICK', rs27: 'RS<br>27', 'rs27-85': 'RS<br>85+', 'rs27-pick': 'RS<br>PICK', 'rs-up': 'RS<br>UP' }[pk.id] || 'LM'}</b>`;
    const tag = { start: 'STARTER', shop: 'SEASON 27', prem: 'PREMIUM', pickup: 'PICK UP', special: 'REWARD', staff: 'COACHING STAFF', admin: 'ADMIN TEST', event: 'RISING STAR 27', evshop: 'RISING STAR 27' }[pk.g] || '';
    return `<div class="pk-box ${this.skin(pk)} ${cls}"><span class="pk-tag">${tag}</span><span class="pk-n">${pk.n}장</span><div class="pk-em">${em}</div>
      <div class="pk-bn">${pk.role && pk.g !== 'start' ? this.RK[pk.role] + ' ' : pk.g === 'start' ? this.RK[pk.role] + ' ' : ''}${pk.league && !pk.iconOnly ? pk.league + ' ' : ''}${UI.esc(pk.name)}${pk.desc ? `<small>${UI.esc(pk.desc)}</small>` : ''}</div></div>`;
  },
  chooser(pk) {
    if (!pk.choose) return '';
    const L = pk.choose === 'role' ? Object.keys(this.RK) : pk.choose === 'field' ? Object.keys(this.FIELD) : this.LGS;
    return `<div class="pk-roles">${L.map(v => `<button data-sel="${pk.id}" data-v="${v}" class="${pk.role === v || pk.league === v || pk.field === v ? 'on' : ''}" title="${this.RK[v] || this.FIELD[v] || v}">${pk.choose === 'role' ? G.pos(v) : pk.choose === 'field' ? `<b>${this.FIELD[v]}</b>` : this.lgLogo(v)}</button>`).join('')}</div>`;
  },
  packCard(base) {
    const pk = this.mk(base.id) || base, n = pk.limit ? this.usedN(pk) : 0, tn = pk.total ? this.totN(pk) : 0, out = (pk.limit && n >= pk.limit) || (pk.total && tn >= pk.total);
    const bonus = typeof pk.bulk === 'string' ? this.LIST.find(x => x.id === pk.bulk) : null, sid = pk.g === 'start' ? ` data-role="${pk.role}"` : '';
    return `<div class="pk-pack${out ? ' out' : ''}">${this.packArt(pk)}${this.chooser(pk)}
      <div class="pk-odds">${this.tierP(pk).map(([t, p]) => `<span class="t-${t}">${this.TIER_KO[t]} ${this.pct(p)}</span>`).join('')}</div>
      <div class="pk-buy"><button data-buy="${pk.id}" data-x="1"${sid}${out ? ' disabled' : ''}>${pk.price ? '🪙 ' + pk.price.toLocaleString() : '무료'}</button>
        ${pk.bulk ? `<button data-buy="${pk.id}" data-x="10">10개 🪙 ${(pk.price * 9).toLocaleString()}${bonus ? `<small>+ ${UI.esc(bonus.name)}</small>` : ''}</button>` : ''}</div>
      <div class="pk-pf">${pk.total ? `<span class="pk-lim">이벤트 기간 ${tn}/${pk.total}</span>` : pk.limit ? `<span class="pk-lim">이번 주 ${n}/${pk.limit}</span>` : '<span></span>'}<button class="pk-ob" data-odds="${pk.id}"${sid}>확률</button></div></div>`;
  },
  // 이벤트 기간 구매 횟수 (pk.total): 판타지는 저장에 (F.tot), 미리보기는 이 화면 동안만
  tot: {},
  totS() { return typeof Fantasy !== 'undefined' && Fantasy.on() ? (Fantasy.F().tot ||= {}) : this.tot; },
  totN(pk) { return this.totS()[pk.id] || 0; },
  totAdd(pk) { const T = this.totS(); T[pk.id] = (T[pk.id] || 0) + 1; },
  // 상점 맨 위: 진행 중인 이벤트의 기간 한정 팩 (미리보기에서는 항상)
  evShop(FZ) {
    const L = this.LIST.filter(pk => pk.g === 'evshop' && (!FZ || typeof FzEvent === 'undefined' || FzEvent.live(pk.ev))); if (!L.length) return '';
    const E = typeof FzEvent !== 'undefined' ? FzEvent.ev('rs27') : null;
    return `<div class="pk-sec pk-evsec"><h3>RS27 이벤트 <small>기간 한정${E ? ` · ~ ${E.until.slice(5).replace('-', '.')}까지` : ''} · 이벤트 기간 동안 ${L[0].total}번까지 · RS27 카드는 다른 팩에서도 나옵니다</small></h3><div class="pk-shop">${L.map(pk => this.packCard(pk)).join('')}</div></div>`;
  },
  // 카드 시즌 표시 (확률표 등): RS27 · ICON · LIVE 27 · 스태프 · 재료
  seaOf(c) { const Y = this.yy() % 100; return c.rs ? [c.season || 'RS' + Y, 's-rs'] : c.icon ? ['ICON', 's-icon'] : c.mat ? ['재료', 's-mat'] : c.staff ? [`STAFF ${Y}`, 's-staff'] : [`LIVE ${Y}`, 's-live']; },
  showOdds(pk, onClose) {   // onClose: 닫으면 돌아갈 창 (예: 보상 팩 정보)
    const ov = document.createElement('div'), up = this.pickups(); ov.className = 'pk-ov';
    const draw = () => { const O = this.odds(pk), best = O.reduce((m, o) => o.c.ovr > m.c.ovr ? o : m, O[0]);
      const tabs = pk.choose ? (pk.choose === 'role' ? Object.keys(this.RK) : pk.choose === 'field' ? Object.keys(this.FIELD) : this.LGS) : null;
      ov.innerHTML = `<div class="pk-ovb"><div class="pk-ovh"><div><h3>${pk.g === 'start' ? this.RK[pk.role] + ' ' : ''}${UI.esc(pk.name)} <small>확률 · 1장당${pk.sure ? ' · 확정 칸 제외' : ''}</small></h3>
        <p>${pk.mat ? `재료 카드 ${this.MAT_P.length}명 × 등급 — 등급이 강화 게이지 기준값입니다 (${Object.values(this.MAT).map(([k, v]) => k + ' ' + v).join(' · ')})` : `후보 ${O.length}명 전부 나올 수 있습니다.`} ${pk.mat ? '' : best ? `최고 OVR ${UI.esc(best.c.name)} (${best.c.ovr}) ${this.pct(best.p)}` : ''}</p></div><button class="pk-ovx">닫기</button></div>
        ${tabs ? `<div class="pk-ovr-tabs">${tabs.map(r => `<button data-r="${r}" class="${r === pk.role || r === pk.league || r === pk.field ? 'on' : ''}">${this.RK[r] || this.FIELD[r] || r}</button>`).join('')}</div>` : ''}
        <div class="pk-odds">${this.tierP(pk).map(([t, p]) => `<span class="t-${t}">${this.TIER_KO[t]} ${this.pct(p)}</span>`).join('')}</div>
        <div class="pk-odds pk-seas">${(() => { const M = {}; O.forEach(({ c, p }) => { const [n, k] = this.seaOf(c); (M[n] ||= [k, 0])[1] += p; }); return Object.entries(M).map(([n, [k, p]]) => `<span><q class="pk-sea ${k}">${n}</q> ${this.pct(p)}</span>`).join(''); })()}</div>
        <div class="pk-ovl">${O.map(({ c, p }) => `<div class="pk-orow t-${c.mat ? 'm-' + c.mat : c.icon ? 'icon' : this.tierOf(c.ovr)}${up.includes(c.id) ? ' up' : ''}"><b>${c.mat ? this.MAT[c.mat][0] : c.ovr}</b><span>${c.staff ? (c.head ? '헤드' : '코치') + (pk.field ? ' · ' + c.st[pk.field] : '') : G.ROLE_KO[c.role]}</span><em>${UI.esc(c.name)}${up.includes(c.id) ? ' <u>PICK UP</u>' : ''}</em><q class="pk-sea ${this.seaOf(c)[1]}">${this.seaOf(c)[0]}</q><small>${c.mat ? UI.esc(c.league) : c.icon ? 'ICON · ' + c.league : UI.esc(c.team.short)}</small><i>${this.pct(p)}</i></div>`).join('')}</div></div>`; };
    draw(); document.body.appendChild(ov);
    ov.onclick = e => { if (e.target === ov || e.target.closest('.pk-ovx')) { ov.remove(); return onClose && onClose(); } const t = e.target.closest('[data-r]'); if (t) { pk = { ...pk, [pk.choose]: t.dataset.r }; draw(); } };
  },
  // 판타지 리그 승급 보상 (판타지 모드 본편에서 — 지금은 안내만)
  PROMO: [['아이언', '-'], ['브론즈', '프로 팩 ×3'], ['실버', '프로 플러스 팩'], ['골드', '하이라이트 팩'], ['플래티넘', '스카우트 팩'], ['다이아', '메가 팩'], ['마스터', 'ELITE 선택 (90+ 3장 중 1장)'], ['챌린저', 'ICON 확정 팩']],
  async render(el) {
    await this.load(); if (typeof Traits !== 'undefined') Traits.load();
    this.el = el; this.warm();
    const FZ = typeof Fantasy !== 'undefined' && Fantasy.on();
    const P = this.PITY, up = this.pickups().map(id => this.pool().live.find(c => c.id === id)).filter(Boolean), pkp = this.LIST.find(x => x.id === 'pickup');
    const days = 7 - ((new Date((Schedule.today ? Schedule.today() : '2027-01-04') + 'T00:00:00Z').getUTCDay() + 6) % 7);
    const bar = (v, m, lb) => `<div class="pk-pity"><span>${lb}</span><div><i style="width:${Math.min(100, v / m * 100)}%"></i></div><b>${m - v}</b></div>`;
    el.innerHTML = `<div class="cr-page pk-page">
      <div class="card pk-head"><div>${FZ ? '<h2>팩 상점 <small>판타지</small></h2><p>경기에서 번 코인으로 팩을 삽니다. 뽑은 카드는 <a href="#fantasy-club">내 카드</a>에 쌓이고, 빈 라인은 바로 주전이 됩니다.<br>' : '<h2>판타지 팩 <small>미리보기</small></h2><p>판타지 모드 본편 전에 팩깡 · 전광판 연출을 먼저 체험하는 화면입니다. 코인은 무제한이고 뽑은 카드는 저장되지 않습니다.<br>'}모든 팩은 조건에 맞는 선수가 <b>전부</b> 후보에 있고, OVR이 높을수록 확률이 급격히 낮아집니다. <b>확률</b>을 누르면 선수별 확률이 나옵니다.</p></div><div class="pk-coins">${FZ && Fantasy.admin() ? '<b class="fz-adm">관리자</b> 🪙 ∞' : `🪙 ${this.coins.toLocaleString()}`}</div></div>
      <div class="pk-top">
        <div class="card pk-banner"><div class="pk-bh"><b>PICK UP</b><span>이번 주 픽업 · ${days}일 남음</span></div>
          <div class="pk-bbody"><div class="pk-grid">${up.map(c => this.card(c, 'sm')).join('')}</div>
            <div class="pk-binfo"><p>픽업 팩에서 픽업 선수 확률 <b>×${pkp.pickup}</b> · 다른 팩에서도 <b>×3</b></p>${bar(this.pity.p, P.p, '픽업 천장 (팩)')}<div class="pk-shop one">${this.packCard(pkp)}</div></div></div></div>
        <div class="card pk-side"><h3>천장 <small>고급 · 픽업 팩 카드 장수</small></h3>${bar(this.pity.e, P.e, 'ELITE (90+)')}${bar(this.pity.i, P.i, 'ICON')}
          <p class="pk-note">남은 장수 안에 반드시 나옵니다. ELITE는 천장 80%부터 확률이 조금씩 오릅니다.</p>
          ${FZ ? `<h3>코인 버는 법</h3><p class="pk-note">공식 경기 승리 🪙 ${Fantasy.WIN.toLocaleString()} + 재료 카드 1장 · 패배 🪙 ${Fantasy.LOSS.toLocaleString()} · 남는 카드는 <a href="#fantasy-club">내 카드</a>에서 판매</p>
            <p class="pk-note"><b>대회 순위 보상</b> (코인 · 🛡 강화 보호권) — 정규 시즌 1위 🪙 50,000 + 🛡2 · 플레이오프 우승 🪙 80,000 + 🛡3 · 국제대회 우승 🪙 150,000 + 🛡5 · 예선(플레이-인 · Road to MSI · 월즈 선발전 · Road to EWC)은 우승이 아니라 1위 🪙 30,000 + 🛡1, 보상 팩 없음. 꼴찌여도 🪙 8,000</p>
            <p class="pk-note"><b>우승 보상 팩</b> — 월즈: 월즈 우승 팩 (모든 카드 OVR 상위 50장) · MSI: MSI 우승 팩 (상위 100장) · 퍼스트 스탠드 · EWC: ELITE 선택 팩 · 리그 최종 플레이오프: ICON 확정 팩 · 다른 플레이오프: 하이라이트 팩 · 정규 시즌 · 컵: 프로 플러스 팩</p>` : `<h3>판타지 리그 승급 보상 <small>첫 승급 1회 · 판타지 모드에서</small></h3><div class="pk-promo">${this.PROMO.map(([t, r]) => `<div><b>${t}</b><span>${r}</span></div>`).join('')}</div>`}</div>
      </div>
      ${this.evShop(FZ)}
      ${this.GROUPS.filter(([g]) => g === 'admin' ? FZ && typeof Fantasy !== 'undefined' && Fantasy.admin() : !FZ || !['start', 'special', 'event'].includes(g)).map(([g, h, d]) => `<div class="pk-sec"><h3>${h} <small>${d}</small></h3><div class="pk-shop">${this.LIST.filter(pk => pk.g === g && (pk.price || !FZ)).map(pk => this.packCard(pk)).join('')}</div></div>`).join('')}
      ${FZ && (Fantasy.F().gift || []).length ? `<div class="pk-sec pk-gifts"><h3>받은 보상 팩 <small>대회 우승 · 이벤트 보상 — 눌러서 여세요</small></h3><div class="pk-shop">${Fantasy.F().gift.map((id, i) => { const pk = this.mk(id); return pk ? `<div class="pk-pack">${this.packArt(pk)}<div class="pk-odds">${this.tierP(pk).map(([t, p]) => `<span class="t-${t}">${this.TIER_KO[t]} ${this.pct(p)}</span>`).join('')}</div><div class="pk-buy"><button data-gift="${i}">열기</button><button data-odds="${pk.id}">확률</button></div></div>` : ''; }).join('')}</div></div>` : ''}
      ${this.opened.length ? `<div class="card"><div class="card-head"><h3>방금 뽑은 카드 <small>${this.opened.length}장</small></h3></div><div class="pk-grid">${this.opened.slice(0, 40).map(c => this.card(c, 'sm')).join('')}</div></div>` : ''}
    </div>`;
    el.onclick = e => {
      if (e.target.closest('[data-icon],[data-live],[data-staff]')) return;   // 카드 → 프로필 (전역)
      const sl = e.target.closest('[data-sel]'); if (sl) { this.sel[sl.dataset.sel] = sl.dataset.v; return this.render(el); }
      const ob = e.target.closest('[data-odds]'); if (ob) return this.showOdds(this.mk(ob.dataset.odds));
      const gb = e.target.closest('[data-gift]');
      if (gb && FZ && Fantasy.srvNo()) return;   // 서버 전용
      if (gb && FZ && FzDraw.on() && !Fantasy.admin()) { const F = Fantasy.F(), i = +gb.dataset.gift, gid = F.gift[i]; if (!gid || gb._w) return; gb._w = 1; return FzDraw.ent(gid, 1, () => this.render(el), () => { F.gift.splice(F.gift.indexOf(gid), 1); }); }   // 받은 보상 팩: 서버가 뽑는다
      if (gb && FZ) { const F = Fantasy.F(), i = +gb.dataset.gift, pk = this.mk(F.gift[i]); if (!pk) return; F.gift.splice(i, 1); PackFX.sfx('open');   // 보상 팩: 목록에서 빼고 바로 연다 (빼는 것도 같은 저장에 묶인다)
        const cs = this.open(pk); if (pk.scout) { Fantasy.pendScout(pk, cs); return this.play(pk, cs, sel => { Fantasy.gain(sel); Fantasy.pendScout(null); this.render(el); }); }
        if (typeof FzEvent !== 'undefined') FzEvent.hit('pack');
        Fantasy.gain(cs); return this.play(pk, cs, () => this.render(el)); }
      const b = e.target.closest('[data-buy]'); if (!b || b.disabled) return;
      const pk = this.mk(b.dataset.buy), x = +b.dataset.x || 1; if (!pk) return;
      if (pk.g === 'admin' && !(typeof Fantasy !== 'undefined' && Fantasy.admin())) return UI.toast('관리자 전용 팩입니다');   // 화면에 안 보여도 구매 단계에서 한 번 더 막는다
      if (pk.limit && this.usedN(pk) >= pk.limit) return;
      if (pk.total && this.totN(pk) >= pk.total) return UI.toast('이벤트 기간 구매 횟수를 다 썼습니다');
      if (pk.ev && FZ && typeof FzEvent !== 'undefined' && !FzEvent.live(pk.ev)) return UI.toast('이벤트가 끝난 팩입니다');
      const cost = pk.price * (x === 10 ? 9 : 1);
      if (FZ) { if (!pk.price) return; if (this.coins < cost) return UI.toast(`코인이 부족합니다 (🪙 ${(cost - this.coins).toLocaleString()} 더 필요)`); }
      // 판타지 · 서버 뽑기: 서버가 코인을 빼고 카드를 뽑는다 (js/fzdraw.js)
      if (FZ && Fantasy.srvNo()) return;   // 서버 전용: 서버가 뽑는다
      if (FZ && FzDraw.on() && !(typeof Fantasy !== 'undefined' && Fantasy.admin())) { if (b._wait) return; b._wait = 1; return FzDraw.buy(pk, x, () => this.render(el)).finally(() => { b._wait = 0; }); }
      // 판타지: 서버 지갑이 차감을 확인한 뒤에 연다 (js/wallet.js). 관리자 모드는 그대로
      if (FZ && typeof Wallet !== 'undefined' && !(typeof Fantasy !== 'undefined' && Fantasy.admin()) && !b._paid) {
        if (b._wait) return; b._wait = 1;
        return Wallet.spend(cost, 'pack', `${pk.id}:${x === 10 ? 10 : 1}`).then(ok => { b._wait = 0; if (!ok || !b.isConnected) return; b._paid = 1; try { b.click(); } finally { b._paid = 0; } });
      }
      const paid = !!b._paid;
      if (pk.limit) this.used[pk.id] = this.usedN(pk) + 1;
      if (pk.total) this.totAdd(pk);
      if (FZ && typeof FzEvent !== 'undefined') FzEvent.hit('pack', x === 10 ? 10 : 1);
      if (!paid) this.coins = FZ ? this.coins - cost : Math.max(0, this.coins - cost) || 500000; PackFX.sfx('open');   // 서버가 이미 뺐으면(paid) 화면 코인도 이미 맞춰져 있다
      const got = cards => { if (FZ) Fantasy.gain(cards); return cards; };
      if (x === 10) { const bonus = typeof pk.bulk === 'string' ? this.mk(pk.bulk) : null, cards = [];
        for (let i = 0; i < 10; i++) cards.push(...this.open(pk)); if (bonus) cards.push(...this.open(bonus));
        return this.play({ ...pk, bulkOf: 10, bonusName: bonus && bonus.name }, got(cards.sort((a, c) => c.ovr - a.ovr))); }
      if (pk.scout && FZ) { const cs = this.open(pk); Fantasy.pendScout(pk, cs); return this.play(pk, cs, sel => { Fantasy.gain(sel); Fantasy.pendScout(null); this.render(el); }); }   // 스카우트: 고른 1장만 (고르기 전 3장은 저장해 둔다)
      this.play(pk, got(this.open(pk)));
    };
  },
  title(pk) { return `${pk.role ? this.RK[pk.role] + ' ' : ''}${pk.league && !pk.iconOnly ? pk.league + ' ' : ''}${UI.esc(pk.name)}${pk.bulkOf ? ' ×' + pk.bulkOf + (pk.bonusName ? ' + ' + UI.esc(pk.bonusName) : '') : ''}`; },
  // ---------- 팩깡 · 전광판 ----------
  // done(받은 카드들): 판타지 창단처럼 상점 밖에서 열 때 — 닫으면 호출
  play(pk, cards, done) {
    // 스카우트(3장 중 1장): 다른 팩처럼 가장 좋은 카드로 전광판을 띄운 뒤, 마지막 화면에서 1장을 고른다. 고르기 전엔 닫을 수 없다 (새로고침하면 같은 3장)
    const SC = !!pk.scout, best = SC ? cards.reduce((a, c) => (c.ovr > a.ovr ? c : a), cards[0]) : cards[0], walk = !best.mat && (best.icon || best.ovr >= 80), tr = best.icon ? 'icon' : this.tierOf(best.ovr);
    this.warm(best);
    const ov = document.createElement('div'); ov.className = `pk-stage f-${walk ? tr : 'none'}${best.icon ? '' : ` sz${best.rs ? 3 : this.yy() % 4}`}${best.rs ? ' rs' : ''}`; document.body.appendChild(ov);
    const S = { i: 0, timer: null, pick: -1 }, steps = [], flag = this.flagUrl(best.nation);
    // 전광판은 뽑힌 카드 디자인을 따라간다: 시즌 무늬 · 모양(연도 % 4) · 등급 색 · 연도 워터마크 · LIVE YY / ICON 칩
    const Y = this.yy() % 100, beams = `<div class="pk-arena"><i class="sl l"></i><i class="sl r"></i><div class="pk-crowd"></div></div>`;
    const board = inner => `<div class="pk-board"><i class="pb-pat"></i><span class="pb-wm">${best.icon ? 'ICON' : best.rs ? 27 : best.lc ? 22 : best.ap ? 26 : Y}</span><span class="pb-ed">${best.icon ? 'ICON' : best.staff ? `STAFF <b>${Y}</b>` : best.rs ? 'RS <b>27</b>' : best.lc ? 'LC <b>22</b>' : best.ap ? 'AP <b>26</b>' : `LIVE <b>${Y}</b>`}</span><div class="pk-step in">${inner}</div></div>`;
    // 단계: { html, ms(이 시간이 지나면 저절로 다음), scr(모니터 속 화면 질감) }
    // 1) 팩 흔들림 → 2) 모니터 속으로 → 3) 국적 → 4) 포지션 → 5) 팀 / 리그 → 6) 카드 + 환호 → 7) 나머지 카드
    // 전광판 없이 여는 팩: 흔들리던 팩이 하얗게 번쩍이며 터지고, 흰 화면이 걷히면서 카드가 나온다
    steps.push({ ms: 0, idle: 1, run: () => this.packArt(pk, 'big idle') + '<p class="pk-tap">팩을 눌러 여세요</p>' });
    steps.push({ ms: walk ? 1300 : 1150, run: () => { PackFX.sfx('shake'); return this.packArt(pk, 'big shake') + (walk ? '' : '<div class="pk-whiteout"></div>'); } });
    if (walk) {
      steps.push({ ms: 1900, run: () => { PackFX.sfx('monitor'); PackFX.bgm(best.icon ? 'icon' : best.rs ? 'rs' : 'shop'); return `<div class="pk-mon"><div class="pk-mon-scr"><b>LM 27</b><small>LIVE</small></div><div class="pk-mon-stand"></div></div><div class="pk-flash"></div>`; } });
      steps.push({ ms: 1700, scr: 1, bg: 1, run: () => { PackFX.sfx('nation'); return `<div class="pk-unflash"></div>${beams}${board(`${flag ? `<img class="pk-bflag" src="${flag}" alt="">` : ''}<b>${UI.esc(G.nationName(best.nation))}</b>`)}`; } });
      steps.push({ ms: 1500, scr: 1, bg: 1, run: () => { PackFX.sfx('role'); return `${beams}${board(`${best.staff ? `<b class="pk-role">COACH</b><small>${best.head ? '헤드 코치' : '코칭스태프'}</small>` : `${G.pos(best.role)}<b class="pk-role">${best.role}</b><small>${G.ROLE_KO[best.role]}</small>`}`)}`; } });
      steps.push({ ms: 1800, scr: 1, bg: 1, run: () => { PackFX.sfx(best.icon ? 'icon' : 'team'); return `${beams}${board(`${best.icon ? `${this.lgLogo(best.league, 'board')}<small class="pk-ic">ICON</small>` : `${G.team(best.team, 'pk-logo')}<b>${UI.esc(best.team.short)}</b><small>${UI.esc(best.league)}</small>`}`)}`; } });
    }
    const rv = steps.length, conf = () => Array.from({ length: 34 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:${(i % 9) * .12}s;animation-duration:${2.2 + (i % 5) * .35}s;--r:${(i * 53) % 360}deg"></i>`).join('');
    steps.push({ ms: cards.length > 1 ? (walk ? 4200 : 2600) : 0, bg: walk, run: () => {
      PackFX.sfx(walk ? 'walkout' : 'card'); if (walk) setTimeout(() => PackFX.cheer(), 350);
      return walk ? `<div class="pk-burst"></div><div class="pk-ring"></div>${beams}<div class="pk-conf">${conf()}</div><div class="pk-reveal">${this.card(best, 'big in')}</div>` : `<div class="pk-unflash"></div><div class="pk-reveal">${this.card(best, 'big in')}</div>`;
    } });
    const pickGrid = () => `<div class="pk-rest"><h3>${this.title(pk)} — ${S.pick < 0 ? '1장을 고르세요' : '선택 완료'}</h3>
      <div class="pk-grid pk-scout">${cards.map((c, i) => `<div class="pk-sc${S.pick === i ? ' on' : S.pick >= 0 ? ' off' : ''}" data-pick="${i}">${this.card(c, 'in d' + i)}${S.pick < 0 ? '<button>이 카드 선택</button>' : ''}</div>`).join('')}</div></div>`;
    if (cards.length > 1) steps.push({ ms: 0, run: () => { if (S.pick < 0) { PackFX.fadeBgm(); PackFX.sfx('reveal'); } if (SC) return pickGrid(); return `<div class="pk-rest"><h3>${this.title(pk)} — ${cards.length}장</h3><div class="pk-grid">${cards.slice(0, 6).map((c, i) => this.card(c, `sm in d${i}`)).join('')}</div></div>`; },
      // 카드가 많으면 한 프레임에 다 그리지 않고 6장씩 나눠 붙인다 (느린 기기에서 결과 화면으로 넘어갈 때 끊기지 않게) — 등장 연출은 같은 순서로 이어진다
      after: ov => { let k = 6; const g = ov.querySelector('.pk-rest .pk-grid'); if (!g || SC) return;
        const add = () => { if (!g.isConnected || k >= cards.length) return; g.insertAdjacentHTML('beforeend', cards.slice(k, k + 6).map((c, j) => this.card(c, `sm in d${j}`)).join('')); k += 6; requestAnimationFrame(add); };
        requestAnimationFrame(add); } });
    const last = () => S.i >= steps.length - 1;
    const draw = () => {
      clearTimeout(S.timer); const st = steps[S.i];
      ov.classList.toggle('scr', !!st.scr); ov.classList.toggle('bgimg', !!st.bg);
      ov.innerHTML = `<div class="pk-scene">${st.run()}</div><div class="pk-ctl">${!last() ? '<button class="pk-skip">건너뛰기</button>' : ''}${SC && S.pick < 0 ? '' : `<button class="pk-close">${!last() ? '닫기' : '확인'}</button>`}</div>`;
      if (st.after) st.after(ov);
      if (st.ms && !last()) S.timer = setTimeout(() => { if (ov.isConnected) { S.i++; draw(); } }, st.ms);   // 전광판은 누르지 않아도 저절로 넘어간다
    };
    const close = () => { clearTimeout(S.timer); const got = SC ? [cards[S.pick]] : cards; this.opened = [...got, ...this.opened].slice(0, 80); PackFX.stopBgm(); ov.remove(); if (done) return done(got); if (this.el && ['career-packs', 'fantasy-shop'].includes(Router.current())) this.render(this.el); };
    ov.onclick = e => {
      if (e.target.closest('.pk-close')) return close();
      if (SC && last()) { const p = e.target.closest('[data-pick]'); if (p && S.pick < 0) { S.pick = +p.dataset.pick; const c = cards[S.pick]; PackFX.sfx(c.icon || c.ovr >= 90 ? 'walkout' : 'card'); if (c.icon || c.ovr >= 90) setTimeout(() => PackFX.cheer(), 350); draw(); } return; }
      if (e.target.closest('.pk-skip')) { S.i = S.i < rv ? rv : steps.length - 1; return draw(); }
      if (steps[S.i].idle && !e.target.closest('.pk-box')) return;   // 처음엔 팩을 눌러야 열린다
      if (!last()) { S.i++; draw(); }   // 누르면 빨리 넘기기
    };
    draw();
  },
};
Views['career-packs'] = el => Router.go('career-profile');   // 커리어 메뉴의 '팩 미리보기'는 뺐다 (팩은 판타지 상점에서). 예전 링크는 프로필로

document.addEventListener('click', e => {
  if (e.defaultPrevented || e.target.closest('.pk-stage, .ip-stage, .ug-stage, button, a, [data-uid]')) return;
  const el = e.target.closest('.pk-card[data-icon], .pk-card[data-live], .pk-card[data-staff]'); if (!el) return;
  Packs.load().then(() => Packs.openAny(el));
});
// 카드 사진 미리 받기 (2.0.4): data-src 사진은 보이는 화면 위아래로 화면 4장 거리 안에 들어오면 받는다
//   (브라우저 기본 loading="lazy"는 거리를 정할 수 없어 크롬 기준 화면 1.5장 정도라, 빠르게 내리면 사진이 잠깐 비었다)
//   스크롤되는 상자(가장 가까운 overflow auto · scroll 조상) 기준으로 잰다. IntersectionObserver가 없는 브라우저는 바로 받는다
(function () {
  const load = im => { const s = im.getAttribute('data-src'); if (s == null) return; im.removeAttribute('data-src'); im.setAttribute('src', s); };
  if (typeof IntersectionObserver === 'undefined' || typeof MutationObserver === 'undefined') {
    const all = n => { if (n.nodeType !== 1) return; if (n.hasAttribute && n.hasAttribute('data-src')) load(n); n.querySelectorAll && n.querySelectorAll('img[data-src]').forEach(load); };
    const go = () => { all(document.body); new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(all))).observe(document.body, { childList: true, subtree: true }); };
    document.body ? go() : document.addEventListener('DOMContentLoaded', go); return;
  }
  //   재는 대상은 사진이 아니라 카드(내 카드 화면은 카드를 감싼 칸): 화면 밖 카드는 그리기를 건너뛰어(content-visibility) 그 안의 사진으로는 거리를 잴 수 없다
  const IO = new Map(), seen = new WeakSet();
  const rootOf = el => { for (let x = el.parentElement; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x).overflowY; if (s === 'auto' || s === 'scroll') return x; } return null; };
  const hit = es => es.forEach(e => { if (!e.isIntersecting) return; const T = e.target; IO.get(T._lzr).unobserve(T); if (T.hasAttribute('data-src')) load(T); T.querySelectorAll('img[data-src]').forEach(load); });
  const obs = im => {
    const T = im.closest('.fc-grid > div, [data-uid]') || im.closest('.pk-card') || im; if (seen.has(T)) return; seen.add(T);
    const r = rootOf(T); T._lzr = r;
    let io = IO.get(r); if (!io) { io = new IntersectionObserver(hit, { root: r, rootMargin: '400% 0px' }); IO.set(r, io); }
    io.observe(T);
  };
  const scan = n => { if (n.nodeType !== 1) return; if (n.tagName === 'IMG' && n.hasAttribute('data-src')) obs(n); else if (n.firstElementChild) n.querySelectorAll('img[data-src]').forEach(obs); };
  const go = () => { scan(document.body); new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(scan); }).observe(document.body, { childList: true, subtree: true }); };
  document.body ? go() : document.addEventListener('DOMContentLoaded', go);
})();
// 반짝이는 카드(ICON · RS27 94) 렉 줄이기: 화면 밖에 있는 카드는 효과를 멈춘다 (컬렉션처럼 카드가 많은 화면)
(function () {
  if (typeof IntersectionObserver === 'undefined' || typeof MutationObserver === 'undefined') return;
  const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('fx-off', !e.isIntersecting)), { rootMargin: '100px' });
  const SEL = '.pk-card.t-icon, .pk-card.t-rs', seen = new WeakSet();
  const scan = root => { if (root.nodeType !== 1) return; if (root.matches && root.matches(SEL) && !seen.has(root)) { seen.add(root); io.observe(root); } root.querySelectorAll && root.querySelectorAll(SEL).forEach(c => { if (!seen.has(c)) { seen.add(c); io.observe(c); } }); };
  const start = () => { scan(document.body); new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(scan))).observe(document.body, { childList: true, subtree: true }); };
  document.body ? start() : document.addEventListener('DOMContentLoaded', start);
})();
