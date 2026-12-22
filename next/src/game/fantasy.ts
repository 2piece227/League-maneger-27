// 판타지 · 카드팩 · 온라인 대전 · 랭킹 · 서버 지갑 · 조작 감지 (3.0.0 9단계): 옛 js/packs.js + fantasy.js + fzai.js + online.js + online-match.js + ranking.js + wallet.js + fzsrv.js + fzverify.js + fzdraw.js + fzduel.js + guard.js
//   1차는 그대로 옮김 (감싸기도 옛 순서대로). 화면(Views)은 10단계
//   Guard.fromGame: 게임 코드에서 온 호출인지 스택 주소로 본다 — 새 구조에서는 게임 코드가 next-build/game.js에 있어 그 주소도 게임 코드로 본다
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
let $: any = {};
export const ENV = ['Act', 'App', 'Attributes', 'Avatar', 'Board', 'BoardMeet', 'Career', 'Chal', 'Champions', 'Clock', 'Cloud', 'CloudSave', 'Coach', 'Cond', 'Contract', 'Coupon', 'Data', 'Draft', 'Engine', 'G', 'Game', 'Inbox', 'LMHash', 'Live', 'MOCK', 'Manager', 'Mastery', 'MasteryModel', 'Match', 'MetaView', 'Music', 'NAV', 'NAV_GONE', 'NAV_ICON', 'Nav', 'Neg', 'Patch', 'Play', 'Player', 'Register', 'Rel', 'Roster', 'Router', 'SaveSystem', 'Schedule', 'Scrim', 'Season', 'Settings', 'Sim', 'SoloQ', 'Squad', 'Stats', 'Store', 'Trade', 'Traits', 'Transfer', 'UI', 'Views', 'Vote', 'nameBanned'] as const;
import type { Dict } from '../engine/types';
import { flags, flatSquad } from './flags';
export function link(env: any) { $ = env; }

// ---------- js/packs.js ----------
export const PackFX: Dict = {
  // 효과음 자리 (키 → 파일 경로). 예: open: 'audio/pack/open.mp3'
  SOUND: { shop: '', open: '', shake: '', monitor: '', flare: '', nation: 'assets/sfx/packs/whoosh.mp3', role: 'assets/sfx/packs/whoosh.mp3', team: 'assets/sfx/packs/whoosh.mp3', card: 'assets/sfx/packs/whoosh.mp3', cheer: 'assets/sfx/packs/cheer.mp3?v=2', upgrade: 'assets/sfx/packs/whoosh.mp3', walkout: 'assets/sfx/packs/whoosh.mp3', icon: 'assets/sfx/packs/whoosh.mp3', reveal: '' },
  // 전광판(모니터에 빨려 들어간 뒤 ~ 카드 공개)에서만 튼다 — shop: LIVE · STAFF 전광판 / icon: ICON 전광판. 나머지 카드 목록으로 넘어가면 줄어들며 꺼진다
  BGM: { shop: 'assets/sfx/packs/shop-worlds26.mp3', icon: 'assets/sfx/packs/icon-hof.mp3', rs: 'sc:rise-ft-the-glitch-mob-mako-1@37' },   // sc:사운드클라우드 곡@시작 초 (라이엇 공식 사운드클라우드 · RS27 = RISE 37초부터)
  // 파일이 없을 때 쓰는 기본음
  SYN: { shake: 'rumble', monitor: 'riser', flare: 'riser', nation: 'boom', role: 'boom', team: 'boom', icon: 'boom', card: 'boom', walkout: 'boom', cheer: 'cheer', reveal: 'whoosh', open: 'whoosh' },
  vol: .8, _bgm: null,
  // 배경 음악 설정을 따른다: 음악을 끄거나 재생기를 숨기면 팩 소리도 끄고, 음량도 같이
  muted() { return typeof $.Music !== 'undefined' && $.Music.pref && (!$.Music.pref.on || $.Music.pref.hide); },
  mv() { return typeof $.Music !== 'undefined' && $.Music.pref ? $.Music.pref.vol / 100 : 1; },
  resume() { if (this._mu && typeof $.Music !== 'undefined' && $.Music.play) { this._mu = 0; if ($.Music.pref.on && !$.Music.pref.hide && !$.Music.held) $.Music.play(); } },
  sfx(k: any) {
    if (this.muted()) return;
    const u = this.SOUND[k];
    if (!u) { if (this.SYN[k]) this.synth(this.SYN[k]); return; }
    try { const a = new Audio(u); a.volume = this.vol * this.mv(); a.play().catch(() => {}); } catch (e: any) {}
  },
  // 사운드클라우드 브금: 화면 밖 퍼가기 재생기 (팩을 열기 전에 미리 만들어 둔다 — warm)
  scPrep(slug: any) {
    if (this._sc && this._sc.slug === slug) return this._sc;
    if (this._sc) this._sc.f.remove();
    const f = document.createElement('iframe'); f.allow = 'autoplay'; f.title = 'RS27 브금'; f.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px;border:0';
    f.src = 'https://w.soundcloud.com/player/?url=' + encodeURIComponent('https://soundcloud.com/leagueoflegends/' + slug) + '&auto_play=false&visual=false'; document.body.appendChild(f);
    const o = this._sc = { slug, f, ready: false, q: [] };
    const go = () => { (o as any).w = (window as any).SC.Widget(f); (o as any).w.bind((window as any).SC.Widget.Events.READY, () => { o.ready = true; o.q.splice(0).forEach((g: any) => g()); }); };
    if ((window as any).SC && (window as any).SC.Widget) go(); else { const s = document.createElement('script'); s.src = 'https://w.soundcloud.com/player/api.js'; s.onload = go; document.head.appendChild(s); }
    return o;
  },
  scBgm(k: any, u: any) {
    const [slug, at] = u.slice(3).split('@'), o = this.scPrep(slug), ms = (+at || 0) * 1000; let vol = this.vol * .5 * this.mv();
    const run = (g: any) => o.ready ? g() : o.q.push(g);
    const a: Dict = { get volume() { return vol; }, set volume(v: any) { vol = v; if (o.ready && !a.dead) o.w.setVolume(Math.round(v * 100)); }, pause() { a.dead = 1; run(() => o.w.pause()); } };
    run(() => { if (a.dead) return; o.w.setVolume(Math.round(vol * 100)); o.w.seekTo(ms); o.w.play();
      setTimeout(() => { if (!a.dead) o.w.getPosition((p: any) => { if (p < ms - 1500) o.w.seekTo(ms); }); }, 600); });   // 재생 전 seekTo가 무시되는 경우가 있어 한 번 더
    this._bgm = { k, a }; if (typeof $.Music !== 'undefined' && $.Music.playing && $.Music.pause) { this._mu = 1; $.Music.pause(); }
  },
  bgm(k: any) {
    const u = this.BGM[k]; if (!u || this.muted() || (this._bgm && this._bgm.k === k)) return; this.stopBgm();
    if (u.startsWith('sc:')) { try { this.scBgm(k, u); } catch (e: any) {} return; }
    try { const a = new Audio(u); a.loop = true; a.volume = this.vol * .5 * this.mv(); a.play().catch(() => {}); this._bgm = { k, a }; if (typeof $.Music !== 'undefined' && $.Music.playing && $.Music.pause) { this._mu = 1; $.Music.pause(); } } catch (e: any) {}
  },
  fadeBgm(ms: any = 900) { const b = this._bgm; if (!b) return; this._bgm = null; this.stopCheer(); clearTimeout(this._dk); const v0 = b.a.volume, t0 = Date.now(), f = () => { const k = Math.min(1, (Date.now() - t0) / ms); b.a.volume = v0 * (1 - k); if (k < 1) requestAnimationFrame(f); else { b.a.pause(); this.resume(); } }; f(); },
  stopBgm() { this.stopCheer(); if (this._bgm) { this._bgm.a.pause(); this._bgm = null; } clearTimeout(this._dk); this.resume(); },
  // 환호성: 크게, 그동안 브금은 낮춘다 (팩 소리에 묻히지 않게)
  cheer() { if (this.muted()) return; const b = this._bgm; if (b) { b.a.volume = this.vol * .15 * this.mv(); clearTimeout(this._dk); this._dk = setTimeout(() => { if (this._bgm === b) b.a.volume = this.vol * .5 * this.mv(); }, 4500); } const u = this.SOUND.cheer; if (!u) return this.synth('cheer'); try { this.stopCheer(); const a = new Audio(u); a.volume = this.mv(); a.play().catch(() => {}); this._ch = a; } catch (e: any) {} },
  stopCheer() { if (this._ch) { this._ch.pause(); this._ch = null; } },
  // 팩 화면을 떠나면 브금도 끈다 (판타지 창단 화면은 라우트가 그대로라 예외)
  // ---------- Web Audio 기본음 ----------
  ac() { try { const C = window.AudioContext || (window as any).webkitAudioContext; if (!C) return null; this._ac ||= new C(); if (this._ac.state === 'suspended') this._ac.resume(); return this._ac; } catch (e: any) { return null; } },
  noise(ac: any, sec: any) { const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * sec), ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = ac.createBufferSource(); n.buffer = b; return n; },
  env(ac: any, g: any, t: any, pts: any) { g.gain.setValueAtTime(0.0001, t); pts.forEach(([dt, v, lin]: any) => lin ? g.gain.linearRampToValueAtTime(v, t + dt) : g.gain.exponentialRampToValueAtTime(Math.max(.0001, v), t + dt)); },
  synth(kind: any) {
    if (this.muted()) return;
    const ac = this.ac(); if (!ac) return; const t = ac.currentTime + .02, out = ac.createGain(); out.gain.value = this.vol * this.mv(); out.connect(ac.destination);
    const chain = (...n: any[]) => { n.reduce((a: any, b: any) => (a.connect(b), b)); return n[0]; };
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

// ---------- js/packs.js ----------
export const Packs: Dict = {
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
  rsAttrs(x: any) {
    const h = $.Player.find(x.pid), A = h && h.p.attributes; if (!A) return $.Attributes.generate(x.role, $.Attributes.caFor(x.ovr, x.role), 20, $.Sim.rng('rs:' + x.id));
    const a = JSON.parse(JSON.stringify(A)), G4 = ['physical', 'macro', 'mental', 'role'];
    for (let i = 0; i < 6; i++) { const b = $.Attributes.ovrFree(a, x.role) || 1; if (Math.abs(b - x.ovr) < .5) break; const k = x.ovr / b; G4.forEach((g: any) => Object.keys(a[g] || {}).forEach((q: any) => { a[g][q] *= k; })); }
    G4.forEach((g: any) => Object.keys(a[g] || {}).forEach((q: any) => { a[g][q] = Math.round(a[g][q] * 10) / 10; }));
    return a;
  },
  // 팩 = 후보 조건(라인 · 리그 · 최소 OVR) + 확률 곡선. FC 모바일처럼 조건에 맞는 선수는 전부 목록에 있지만,
  // 뽑힐 무게 = 1 / (1 + e^((OVR − mid) / k)) 라서 mid보다 높을수록 급격히 희귀해진다 (최상위는 사실상 안 나온다)
  //   ICON 팩이 아니면 ICON 무게 ×0.1 · 픽업 선수 ×3 (픽업 팩은 ×pickup)
  //   sure: 앞 칸부터 최소 OVR 확정 (예: [80] = 1장은 80+) · bulk: 10개 묶음 (9개 값 · 문자열이면 그 팩 1개 덤) · limit: 주간 한도 · pity: 천장 집계 대상
  RK: { TOP: '탑', JGL: '정글', MID: '미드', BOT: '원딜', SUP: '서포터' },
  LGS: ['LCK', 'LPL', 'LEC', 'LCS'],
  LIST: [
    ...['TOP', 'JGL', 'MID', 'BOT', 'SUP'].map((r: any) => ({ id: 'start-' + r, g: 'start', role: r, name: '스타터 팩', n: 1, price: 0, live: 1, mid: 77, k: 2.5 })),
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
    ...[50, 100, 200, 1000].map((n: any) => ({ id: 'adm-top' + n, g: 'admin', top: n, name: `TOP ${n} 동일 확률 팩`, n: 1, price: 1000, mid: 80, k: 3, skin: 'k-hl', desc: `모든 카드 OVR 상위 ${n}장 · 같은 확률` })),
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
  matCard(tier: any, i: any) { const [name, role, nation, region] = this.MAT_P[i], [, ref] = this.MAT[tier];
    return { id: `mat-${tier}-${name.toLowerCase()}`, name, role, nation, league: region, mat: tier, ovr: ref }; },
  matOf(id: any) { const m = /^mat-(bronze|silver|gold|dia)-(.+)$/.exec(id || ''); if (!m) return null; const i = this.MAT_P.findIndex((p: any) => p[0].toLowerCase() === m[2]); return i < 0 ? null : this.matCard(m[1], i); },
  CL_W: .25,   // 2군 카드 가중치: 2군이 들어와도 팩 등급 확률이 크게 안 흔들리게
  PITY: { e: 120, i: 600, p: 30 },   // ELITE(90+) · ICON 천장 (카드 장수) · 픽업 천장 (픽업 팩 개수)
  coins: 500000, opened: [], sel: { role: 'MID', league: 'LCK', scout: 'MID', 'icon-pick': 'LCK', 'staff-field': 'draft' }, pity: { e: 0, i: 0, p: 0 }, used: { wk: null },
  mk(id: any, extra: any) { let fix = 0; if (!extra && typeof id === 'string' && id.includes(':')) { [id, extra] = id.split(':'); fix = 1; }   // 'role:TOP' = 탑 고정 라인 팩 (보상 팩)
    const b = this.LIST.find((x: any) => x.id === id); if (!b) return null; const v = extra || this.sel[id], pk: Dict = { ...b };
    if (b.choose === 'role') { pk.role = v || 'MID'; if (fix) { pk.fixed = 1; delete pk.choose; } } if (b.choose === 'league') pk.league = v || 'LCK'; if (b.choose === 'field') pk.field = v || 'draft'; return pk; },
  FIELD: { draft: '밴픽', manage: '관리', tactic: '전술', develop: '육성' },
  usedN(pk: any) { const w = this.week(); if (this.used.wk !== w) this.used = { wk: w }; return this.used[pk.id] || 0; },
  // 픽업: 주마다 현역 OVR 88+ 중 2명 (주 번호로 고정)
  pickups() { const w = this.week(); if (this._pk && this._pk.w === w) return this._pk.ids;
    const L = this.pool().live.filter((c: any) => c.ovr >= 88).sort((a: any, b: any) => a.id < b.id ? -1 : 1), r = $.Sim.rng('pickup:' + w), ids: any[] = [];
    while (ids.length < 2 && ids.length < L.length) { const c = L[Math.floor(r() * L.length)]; if (!ids.includes(c.id)) ids.push(c.id); }
    this._pk = { w, ids }; return ids; },
  cands(pk: any) {
    const P = this.pool(), L = pk.staff ? P.staff : pk.iconOnly ? P.icon : pk.rsOnly ? P.rs : pk.live ? P.live : P.all;
    return L.filter((c: any) => (!pk.role || c.role === pk.role) && (!pk.league || c.league === pk.league) && (!pk.min || c.ovr >= pk.min) && (!pk.only || pk.only.includes(c.id)));
  },
  odds(pk: any) {
    if (pk.mat) { const O: any[] = []; Object.entries(pk.mat).forEach(([t, p]: any) => this.MAT_P.forEach((x: any, i: any) => O.push({ c: this.matCard(t, i), p: p / this.MAT_P.length }))); return O.sort((a: any, b: any) => b.c.ovr - a.c.ovr); }
    const L = this.cands(pk), up = this.pickups();
    if (pk.flat) return L.map((c: any) => ({ c, p: 1 / L.length }));   // 관리자: 후보 전원 같은 확률
    if (pk.top) { const T = L.filter((c: any) => !c.staff).sort((a: any, b: any) => b.ovr - a.ovr).slice(0, pk.top); return T.map((c: any) => ({ c, p: 1 / T.length })); }
    const w = L.map((c: any) => (c.icon && !pk.iconOnly ? .1 : 1) * (c.cl ? this.CL_W : 1) * (up.includes(c.id) ? pk.pickup || 3 : 1) * (!c.icon && c.ovr >= 90 ? pk.eMul || 1 : 1) * (c.rs ? pk.rsMul || 1 : 1) / (1 + Math.exp(((pk.field ? 30 + c.st[pk.field] * 3.4 : c.ovr) - pk.mid) / pk.k)));
    const s = w.reduce((a: any, b: any) => a + b, 0) || 1;
    return L.map((c: any, i: any) => ({ c, p: w[i] / s })).sort((a: any, b: any) => b.c.ovr - a.c.ovr || b.p - a.p);
  },
  tierP(pk: any) { if (pk.mat) return Object.entries(pk.mat).map(([t, p]: any) => ['m-' + t, p]); const o: Dict = {}; this.odds(pk).forEach(({ c, p }: any) => { const t = c.icon ? 'icon' : this.tierOf(c.ovr); o[t] = (o[t] || 0) + p; }); return ['base', 'star', 'elite', 'icon'].filter((t: any) => o[t] > 0).map((t: any) => [t, o[t]]); },
  pct(p: any) { const v = p * 100; return v >= 10 ? v.toFixed(0) + '%' : v >= 1 ? v.toFixed(1) + '%' : v >= .01 ? v.toFixed(2) + '%' : v > 0 ? v.toPrecision(2).replace(/e-(\d+)/, (m: any, e: any) => '×10⁻' + e) + '%' : '0%'; },
  tierOf(o: any) { return o >= 90 ? 'elite' : o >= 80 ? 'star' : 'base'; },   // 현역 카드 (ICON은 c.icon으로 따로) · 스타 기준 71 → 80 (스타가 너무 흔했다 — 베타 피드백)
  TIER_KO: { base: '베이스', star: '스타', elite: '엘리트', icon: 'ICON', 'm-bronze': '브론즈', 'm-silver': '실버', 'm-gold': '골드', 'm-dia': '다이아' },
  // 시즌 카드: 연도마다 무늬 · 모양이 바뀐다 (4가지가 돌아가며) · 'LIVE 27'
  yy() { let y = 0; try { y = typeof $.Schedule !== 'undefined' && $.Schedule.season ? +$.Schedule.season() : 0; } catch (e: any) {} return y > 2000 ? y : 2027; },
  pool() {
    if (this._pool) return this._pool;
    const out: Dict = { base: [], star: [], elite: [], icon: [], live: [] };
    // 카드 소속 = 원래(시즌 시작) 소속팀: 게임 속 이적 · 방출 · 판타지 FA 처리를 따라가지 않는다 (Faker가 이적해도 T1 카드)
    const home = (p: any) => $.App.db.teams.find((x: any) => x.id === ((p._o && p._o.team) || p.team));
    // 2군(CL · 아카데미) 실명 선수도 현역 카드 — 게임이 만든 가상 2군(p.made)은 빼고, 카드 팀은 1군 팀 (T1 2군 Cloud → T1 카드)
    const seen = new Set();
    const clIds = new Set($.App.db.teams.flatMap((t: any) => (t.cl || []).map((p: any) => p.id)));
    [...$.App.db.teams.map((t: any) => [...t.players, ...(t.cl || [])]), ($.App.db.free && $.App.db.free.players) || []].flat().forEach((p: any) => { if (!p.ovr || p.role === 'COACH' || p.gen || p.made || p.rookie || p.fz || seen.has(p.id)) return; seen.add(p.id); const t = home(p); if (!t || !this.LGS.includes(t.league)) return;
      const c: Dict = { id: p.id, name: p.name, role: p.role, nation: p.nation, ovr: typeof FzAI !== 'undefined' ? FzAI.base(p) : p.ovr,   // 판타지 AI 강화분(+1~)은 카드 OVR에 넣지 않는다 (HongQ 89가 90 엘리트로 나왔다)
        photo: p.photo, team: t, league: t.league, ...(clIds.has(p.id) ? { cl: 1 } : {}) }; out[this.tierOf(p.ovr)].push(c); out.live.push(c); });
    out.icon = (this.iconData || this.ICONS).map((x: any) => ({ ...x, ovr: x.ovr || x.suggest || 100, tmp: !x.ovr, icon: true }));   // ovr을 아직 안 정한 ICON은 커리어 기록 참고값(suggest) · 없으면 100
    const TM = (id: any) => id && ($.App.db.teams.find((x: any) => x.id === id) || $.App.db.teams.find((x: any) => x.clTeam && x.clTeam.id === id));
    out.rs = this.RS27.map(([pid, ovr, tm, ph]: any) => { const h = $.Player.find(pid), t = TM(tm) || (h && h.t); if (!h || !t) return null;
      return { id: 'rs27-' + pid, pid, rs: 1, season: 'RS27', name: h.p.name, role: h.p.role, nation: h.p.nation, ovr, photo: ph ? `assets/img/rs27/${pid}.webp` : h.p.photo, team: t, league: t.league || 'LCK' }; }).filter(Boolean);
    out.all = [...out.live, ...out.rs, ...out.icon];
    out.staff = [];
    $.App.db.teams.filter((t: any) => this.LGS.includes(t.league)).forEach((t: any) => (t.staff || []).forEach((s: any) => { const c = typeof $.Coach !== 'undefined' ? $.Coach.of(s, t) : null; if (!c) return;
      const st: Dict = { draft: c.draft, manage: c.manage, tactic: c.tactic, develop: c.develop }, avg = (st.draft + st.manage + st.tactic + st.develop) / 4, tr = (c.traits || []).map((k: any) => $.Coach.TRAITS[k]).filter(Boolean);
      out.staff.push({ id: s.id, name: s.name, role: 'COACH', staff: true, head: !!c.head, nation: s.nation, photo: s.photo, team: t, league: t.league, st, traits: tr.map((x: any) => x[0]), ovr: Math.min(99, Math.round(30 + avg * 3.4 + (c.head ? 2 : 0) + tr.length)) }); }));
    return (this._pool = out);
  },
  draw(O: any) { let r = Math.random(); for (const o of O) { r -= o.p; if (r <= 0) return o.c; } return O[O.length - 1].c; },
  // 한 팩 열기. 천장: ELITE 120장 · ICON 600장 (카드 장수, 고급 · 픽업 팩만 센다) · 천장 80%부터 ELITE 확률이 조금씩 오른다 (소프트 천장)
  //   픽업 팩 30개 동안 픽업 선수가 안 나오면 다음 팩 1장은 픽업 선수
  open(pk: any) {
    if (pk.mat) { const O = this.odds(pk); return Array.from({ length: pk.n }, () => this.draw(O)).sort((a: any, b: any) => b.ovr - a.ovr); }
    const cards: any[] = [], P = this.PITY, sure = pk.sure || [], up = this.pickups();
    const forcePick = pk.pickup && this.pity.p >= P.p - 1;
    for (let i = 0; i < pk.n; i++) {
      let q: Dict = { ...pk, min: Math.max(pk.min || 0, sure[i] || 0) };
      if (pk.pity) {
        if (this.pity.i >= P.i - 1) q = { ...q, iconOnly: 1, min: 0 };
        else if (this.pity.e >= P.e - 1) q.min = 90;
        else if (this.pity.e > P.e * .8) q.eMul = (pk.eMul || 1) + 4 * (this.pity.e - P.e * .8) / (P.e * .2);
      }
      if (forcePick && i === 0) q = { ...q, only: up, min: 0 };
      const O = this.odds(q); let c = this.draw(O);
      if (pk.scout) for (let t = 0; t < 30 && cards.some((x: any) => x.id === c.id && !!x.icon === !!c.icon); t++) c = this.draw(O);   // 3장 중 1장: 같은 카드가 두 번 나오지 않게
      cards.push(c);
      if (pk.pity) { const el = c.icon || c.ovr >= 90; this.pity.e = el ? 0 : this.pity.e + 1; this.pity.i = c.icon ? 0 : this.pity.i + 1; }
    }
    if (pk.pickup) this.pity.p = cards.some((c: any) => up.includes(c.id)) ? 0 : this.pity.p + 1;
    return pk.scout ? cards : cards.sort((a: any, b: any) => b.ovr - a.ovr);
  },
  // ---------- 카드 ----------
  flagUrl(n: any, w: any = 320) { const h = $.G.NATION[n]; return h ? `https://flagcdn.com/w${w}/${h[0]}.png` : ''; },
  // 카드 사진 · 국기는 화면 가까이 올 때 받는다 (data-src — 아래 「카드 사진 미리 받기」가 보이는 화면 위아래 4장 거리 안에 들어오면 src로 바꾼다).
  //   카드 수백 장인 내 카드 · 컬렉션에서 사진을 한꺼번에 받아 메모리를 크게 쓰던 것 (2.0.4)
  card(c: any, cls: any = '') {
    if (c.staff) return this.staffCard(c, cls);
    if (c.mat) return this.matHtml(c, cls);
    const tr = c.icon ? 'icon' : this.tierOf(c.ovr), f = this.flagUrl(c.nation, 80);
    const full = c.icon && c.photo, Y = this.yy() % 100;   // ICON 사진은 카드 전체 배경으로
    return `<div class="pk-card ${c.rs ? `t-rs rs-sv live sz3 ${c.ovr >= 94 ? 'rs-top ' : ''}` : `t-${tr} ${c.icon ? '' : `live sz${this.yy() % 4} `}`}${cls}${full ? ' art' : ''}${full && c.photoFit === 'head' ? ' head' : ''}"${c.icon ? ` data-icon="${c.id}"` : c.staff ? '' : ` data-live="${c.id}"`}${full ? ` style="--art:url('${$.UI.esc(new URL(c.photo, location.href).href)}')"` : ''}>
      ${c.icon ? '' : `<span class="pk-wm">${c.rs ? 27 : Y}</span>`}
      ${full ? '<i class="pk-photo"></i>' : ''}${c.rs && c.ovr >= 94 ? '<i class="rs-fx"><s></s><b></b></i>' : ''}<div class="pk-ovr"${c.tmp ? ' title="OVR 미정 (임시)"' : ''}><b>${c.ovr}${c.tmp ? '<sup>*</sup>' : ''}</b><span class="pk-pos">${c.role}</span>${c.lv ? `<em class="pk-lv l${c.lv >= 8 ? 3 : c.lv >= 5 ? 2 : 1}">${c.lv}</em>` : ''}</div>
      <div class="pk-art">${full ? '' : c.photo ? `<img data-src="${$.UI.esc(c.photo)}" alt="" decoding="async" data-pf="${$.UI.esc(c.name.slice(0, 1))}">` : `<i data-n="${$.UI.esc(c.name.slice(0, 1))}">${$.UI.esc(c.name.slice(0, 1))}</i>`}</div>
      <div class="pk-name">${c.season && !c.rs ? `<small class="pk-yy">${$.UI.esc(c.season)}</small>` : ''}${$.UI.esc(c.name)}</div>
      ${!c.icon && c.trait && c.trait.name ? `<div class="pk-trait" title="${$.UI.esc(c.trait.desc || '')}">✦ ${$.UI.esc(c.trait.name)}</div>` : ''}
      <div class="pk-meta">${f ? `<img class="pk-flag" data-src="${f}" alt="">` : ''}${c.icon ? `${this.lgLogo(c.league, 'sm')}<span class="pk-ictag">ICON</span>` : `${$.G.team(c.team, 'xs')}${this.lgMark(c.league)}`}</div>
    </div>`;
  },
  // 재료 카드: OVR 대신 등급 보석 · '강화 재료' 띠 — 한눈에 선수 카드와 다르게
  matHtml(c: any, cls: any = '') {
    const [tk] = this.MAT[c.mat] || ['재료'], f = this.flagUrl(c.nation, 80);
    return `<div class="pk-card pk-mat m-${c.mat} ${cls}" data-mat="${$.UI.esc(c.id)}" title="강화 재료 · ${tk} (게이지 기준 OVR ${c.ovr})">
      <div class="pm-gem"><i></i><b>${tk}</b></div><span class="pm-pos">${c.role}</span>
      <div class="pm-mono">${$.UI.esc(c.name.slice(0, 1).toUpperCase())}</div>
      <div class="pk-name">${$.UI.esc(c.name)}</div>
      <div class="pk-meta">${f ? `<img class="pk-flag" data-src="${f}" alt="">` : ''}${this.lgMark(c.league)}</div>
      <div class="pm-band">강화 재료</div>
    </div>`;
  },
  staffCard(c: any, cls: any = '') {
    const tr = this.tierOf(c.ovr), f = this.flagUrl(c.nation, 80), Y = this.yy() % 100;
    return `<div class="pk-card t-${tr} live staff sz${this.yy() % 4} ${cls}" data-staff="${c.id}"><span class="pk-wm">${Y}</span>
      <div class="pk-ovr"><b>${c.ovr}</b><span class="pk-pos">${c.head ? 'HEAD' : 'COACH'}</span></div>
      <div class="pk-art">${c.photo ? `<img data-src="${$.UI.esc(c.photo)}" alt="" onerror="this.remove()">` : `<i data-n="${$.UI.esc(c.name.slice(0, 1))}">${$.UI.esc(c.name.slice(0, 1))}</i>`}</div>
      <div class="pk-name">${$.UI.esc(c.name)}</div>
      <div class="pk-cst">${Object.entries(this.FIELD).map(([k, v]: any) => `<span><small>${v}</small><b>${((v: any) => Number.isInteger(+v) ? v : (+v).toFixed(1))(c.st[k])}</b></span>`).join('')}</div>
      ${c.traits.length ? `<div class="pk-trait">✦ ${$.UI.esc(c.traits[0])}${c.traits.length > 1 ? ` +${c.traits.length - 1}` : ''}</div>` : ''}
      <div class="pk-meta">${f ? `<img class="pk-flag" data-src="${f}" alt="">` : ''}${$.G.team(c.team, 'xs')}${this.lgMark(c.league)}</div>
    </div>`;
  },
  // ---------- 상점 ----------
  // ICON 데이터: data/icons.json (ovr 100~119 · 전용 특성). 없으면 위 임시 목록
  load() { return this._ld ||= fetch('data/icons.json').then((r: any) => r.ok ? r.json() : null).then((d: any) => { if (d && d.icons) { this.iconData = d.icons; this._pool = null; } }).catch(() => {}); },
  // ICON 세부 능력치: OVR에 맞춰 포지션 기준값을 고르게 올린다 (ICON은 능력치 상한 22 — 99를 넘는 OVR을 위해). 판타지 모드 경기에서 쓴다
  iconAttrs(x: any) {
    // ICON은 능력치 상한 30 (현역은 20 · OVR 99를 크게 넘기 위해). 포지션 목표 평균 주변으로 넓게 흩뿌려 강점이 드러나게 한 뒤 평균을 OVR에 맞춘다
    const MAX = 30, ca = $.Attributes.caFor(x.ovr || x.suggest || 100, x.role), r = $.Sim.rng('icon:' + x.id), cap = (v: any) => Math.max(1, Math.min(MAX, v));
    const spread = (keys: any) => Object.fromEntries(Object.keys(keys).map((k: any) => [k, cap(ca + (r() - .5) * 8)]));
    const a: Dict = { physical: spread($.Attributes.groups.physical.keys), macro: spread($.Attributes.groups.macro.keys), mental: spread($.Attributes.groups.mental.keys), role: spread($.Attributes.role[x.role] || {}), hidden: {} };
    for (let i = 0; i < 4; i++) { const k = ca / ($.Attributes.raw(a, x.role) || 1); ['physical', 'macro', 'mental', 'role'].forEach((g: any) => Object.keys(a[g]).forEach((q: any) => { a[g][q] = cap(a[g][q] * k); })); }
    ['physical', 'macro', 'mental', 'role'].forEach((g: any) => Object.keys(a[g]).forEach((q: any) => { a[g][q] = Math.round(a[g][q] * 10) / 10; }));
    const up = x.trait && x.trait.fx && x.trait.fx.attrGroup;   // 전용 특성: 능력치 분류 전체 +n (예: 고전파 = 기술 전부 +2)
    if (up && a[up[0]]) Object.keys(a[up[0]]).forEach((q: any) => { a[up[0]][q] = Math.round(cap(a[up[0]][q] + up[1]) * 10) / 10; });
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
  profile(x: any, o: any = {}) {
    if (x.staff) return this.staffProfile(x, o);
    const IC = !!x.icon, RS = !!x.rs, real = !IC && $.Player.find(x.pid || x.id), live = IC ? x.photoOf && $.Player.find(x.photoOf) : real;
    const a = o.attr || (IC ? this.iconAttrs(x) : RS ? this.rsAttrs(x) : real && real.p.attributes); if (!a) return;
    const MAXV = Math.max(IC ? 30 : 20, ...(['physical', 'macro', 'mental', 'role'].flatMap((g: any) => Object.values(a[g] || {})) as any)), YY = x.yy || this.yy() % 100;
    const card = IC ? { ...x, icon: true, photo: x.photo || (live && live.p.photo) } : x;
    const G2 = $.Attributes.groups, skip = $.Attributes.SKIP[x.role] || [];
    // o.base: 강화·진화 전 기본 능력치. 기본값을 보여주고, 오른 만큼은 초록 막대 + 초록 +n
    const B = o.base || a;
    const bar = (g: any, k: any, label: any) => { const v = a[g][k], b0 = Math.min(v, (B[g] || {})[k] ?? v), d = Math.round(v) - Math.round(b0), w = (x: any) => Math.min(100, x / MAXV * 100);
      return `<div class="ip-attr"><span>${label}</span><i><b style="width:${w(b0)}%"></b>${d > 0 ? `<b class="ip-up" style="left:${w(b0)}%;width:${Math.max(0, w(v) - w(b0))}%"></b>` : ''}</i><em>${Math.round(b0)}${d > 0 ? `<u class="ip-plus">+${d}</u>` : ''}</em></div>`; };
    const grp = (g: any, label: any, keys: any) => `<div class="ip-grp"><h4>${label}</h4>${Object.entries(keys).filter(([k]: any) => !skip.includes(k)).map(([k, l]: any) => bar(g, k, l)).join('')}</div>`;
    const tr = IC ? (x.traits || []).map((id: any) => $.Traits.byId && $.Traits.byId[id]).filter(Boolean) : (typeof $.Traits !== 'undefined' ? $.Traits.of(x.pid || x.id) : []).filter(Boolean);
    const pool = x.champs && x.champs.length ? x.champs.map((c: any) => ({ c })) : live ? $.Mastery.pool(live.p.id).slice().sort((p: any, q: any) => (q.g || 0) - (p.g || 0)).slice(0, 5) : [];
    const flag = this.flagUrl(x.nation, 80);
    const ov = document.createElement('div'); ov.className = `ip-stage${IC ? '' : RS ? ` t-${this.tierOf(x.ovr)} sz3 rs` : ` t-${this.tierOf(x.ovr)} sz${(x.yy || this.yy()) % 4}`}`;   // 현역 카드: 등급 색 · 시즌 무늬
    ov.innerHTML = `<div class="ip-box">
      <div class="ip-left"><div class="ip-flip" title="카드를 눌러 뒤집기"><div class="ip-in">
          <div class="ip-front">${this.card(card, 'big2 in')}</div>
          <div class="ip-back"><div class="ip-bk"><span class="ip-icon">${IC ? 'ICON' : RS ? 'RS 27' : `LIVE ${YY}`}</span><h3>${$.UI.esc(x.name)}</h3><small>${IC ? `${$.UI.esc(x.league)} 레전드` : `${$.UI.esc((x.team || {}).name || x.league || '')}`} · ${$.G.ROLE_KO[x.role]}</small>
            <p class="ip-desc">${IC ? 'ICON — 각 리그를 빛낸 레전드들. 한 시즌이 아니라 커리어 전체를 기리는 카드입니다.' : RS ? 'RS 27 — 라이징 스타 27. 2027 시즌 떠오르는 신인을 기리는 카드로, 실제보다 높은 특별 OVR이 고정됩니다.' : `LIVE ${YY} — 20${YY} 시즌 능력치를 담은 카드입니다. 판타지 카드는 뽑은 날 능력치 그대로 고정됩니다.`}</p>
            ${IC ? (x.bio ? `<p class="ip-bio">${$.UI.esc(x.bio)}</p>` : '<p class="ip-bio">약력 준비 중</p>') : `<p class="ip-bio">${$.UI.esc($.G.nationName(x.nation))} · ${$.UI.esc(x.league || '')} · OVR ${x.ovr} · ${this.TIER_KO[this.tierOf(x.ovr)]}</p>`}
            <div class="ip-sfx"><b>카드 시즌 효과</b>${(IC ? this.SEASON_FX.icon : RS ? this.SEASON_FX.rs : this.SEASON_FX.live).map((t: any) => `<span>${t}</span>`).join('')}</div></div></div>
        </div></div><p class="ip-tag">카드를 눌러 뒤집기</p></div>
      <div class="ip-right">
        <div class="ip-head"><div><span class="ip-icon">${IC ? 'ICON' : RS ? 'RS 27' : `LIVE ${YY}`}</span><span class="ip-lg">${IC ? `${$.UI.esc(x.league)} 레전드` : `${$.UI.esc((x.team || {}).short || '')} · ${$.UI.esc(x.league || '')}`}</span>
          <h2>${$.UI.esc(x.name)}</h2><p>${flag ? `<img src="${flag}" alt="">` : ''}${$.UI.esc($.G.nationName(x.nation))} · ${$.G.ROLE_KO[x.role]}</p></div>
          <div class="ip-ovr"><b>${x.ovr}</b><small>${x.lv ? `${x.lv}강` : 'OVR'}</small></div></div>
        <div class="ip-attrs">${grp('physical', G2.physical.label, G2.physical.keys)}${grp('macro', G2.macro.label, G2.macro.keys)}${grp('mental', G2.mental.label, G2.mental.keys)}${grp('role', '포지션 특화', $.Attributes.role[x.role])}</div>
        <h4 class="ip-h">특성</h4>
        <div class="ip-traits">${tr.map((t: any) => `<div class="ip-tr"><span>${t.icon || '★'}</span><div><b>${$.UI.esc(t.name)}</b><p>${$.UI.esc(t.desc)}</p></div></div>`).join('')}
          ${x.trait ? `<div class="ip-tr"><span>${x.trait.icon || '✦'}</span><div><b>${$.UI.esc(x.trait.name)}</b><p>${$.UI.esc(x.trait.desc || '')}</p></div></div>` : ''}</div>
        ${pool.length ? `<h4 class="ip-h">대표 챔피언</h4><div class="ip-champs">${pool.map((e: any) => `<div>${$.SoloQ.ic(e.c)}<small>${$.UI.esc(($.Champions.byId[e.c] || {}).name || e.c)}</small></div>`).join('')}</div>` : ''}
      </div>
      <div class="ip-foot"><button class="ip-close">닫기</button>${o.acts ? `<div class="ip-acts">${o.acts}</div>` : ''}<span>LM 27 · 판타지 카드</span></div>
    </div>`;
    document.body.appendChild(ov);
    ov.onclick = (e: any) => { if (e.target === ov || e.target.closest('.ip-close')) return ov.remove(); const ia = e.target.closest('[data-ipa]'); if (ia) { ov.remove(); return o.onAct && o.onAct(ia.dataset.ipa); } const f = e.target.closest('.ip-flip'); if (f) f.classList.toggle('flip'); };
  },
  // 코치 카드 프로필
  staffProfile(x: any, o: any = {}) {
    const tr = this.tierOf(x.ovr), Y = x.yy || this.yy() % 100, st = x.st || {}, flag = this.flagUrl(x.nation, 80);
    const desc = typeof $.Coach !== 'undefined' ? (x.traits || []).map((n: any) => Object.values($.Coach.TRAITS).find((t: any) => t[0] === n)).filter(Boolean) : [];
    const ov = document.createElement('div'); ov.className = `ip-stage t-${tr} sz${(x.yy || this.yy()) % 4}`;
    ov.innerHTML = `<div class="ip-box"><div class="ip-left"><div class="ip-front">${this.card(x, 'big2 in')}</div></div>
      <div class="ip-right"><div class="ip-head"><div><span class="ip-icon">STAFF ${Y}</span><span class="ip-lg">${$.UI.esc((x.team || {}).short || '')} · ${$.UI.esc(x.league || '')}</span>
        <h2>${$.UI.esc(x.name)}</h2><p>${flag ? `<img src="${flag}" alt="">` : ''}${$.UI.esc($.G.nationName(x.nation))} · ${x.head ? '헤드 코치' : '코치'}</p></div><div class="ip-ovr"><b>${x.ovr}</b><small>OVR</small></div></div>
        <div class="ip-attrs"><div class="ip-grp"><h4>코칭 능력치</h4>${Object.entries(this.FIELD).map(([k, l]: any) => `<div class="ip-attr"><span>${l}</span><i><b style="width:${Math.min(100, (st[k] || 0) / 20 * 100)}%"></b></i><em>${st[k] ?? '-'}</em></div>`).join('')}</div></div>
        <h4 class="ip-h">특성</h4><div class="ip-traits">${desc.map((t: any) => `<div class="ip-tr"><span>✦</span><div><b>${$.UI.esc(t[0])}</b><p>${$.UI.esc(t[1] || '')}</p></div></div>`).join('') || '<p class="pk-note">특성 없음</p>'}</div></div>
      <div class="ip-foot"><button class="ip-close">닫기</button>${o.acts ? `<div class="ip-acts">${o.acts}</div>` : ''}<span>LM 27 · 판타지 카드</span></div></div>`;
    document.body.appendChild(ov);
    ov.onclick = (e: any) => { if (e.target === ov || e.target.closest('.ip-close')) return ov.remove(); const ia = e.target.closest('[data-ipa]'); if (ia) { ov.remove(); return o.onAct && o.onAct(ia.dataset.ipa); } };
  },
  // 어느 화면이든 카드를 누르면 프로필 (팩깡 연출 · 프로필 창 안은 제외). 판타지 내 카드는 Fantasy가 먼저 처리한다
  openAny(el: any) {
    const P = this.pool();
    if (el.dataset.icon) { const x = P.icon.find((y: any) => y.id === el.dataset.icon); return x && this.profile(x); }
    if (el.dataset.live) { const x = P.live.find((y: any) => y.id === el.dataset.live) || P.rs.find((y: any) => y.id === el.dataset.live); return x && this.profile(x); }
    if (el.dataset.staff) { const x = P.staff.find((y: any) => y.id === el.dataset.staff); return x && this.profile(x); }
  },
  // 리그 로고 (assets/leagues) — 어두운 로고는 CSS에서 밝게
  // 전광판에 쓰는 이미지(뒷배경 · 국기 · 팀 로고 · 리그 로고 · 선수 사진)는 팩을 열기 전에 미리 받아 둔다 — 안 그러면 처음 열 때 전광판이 뜬 뒤에야 뒷배경이 늦게 채워진다
  BG: { live: 'assets/img/packs/bg-live.webp', icon: 'assets/img/packs/bg-icon.webp', rs: 'assets/img/packs/bg-rs27.webp' }, _img: {},
  preImg(u: any) { if (!u || this._img[u]) return; const im = new Image(); im.decoding = 'async'; im.src = u; this._img[u] = im; if (im.decode) im.decode().catch(() => {}); },
  warm(c: any) { Object.values(this.BG).forEach((u: any) => this.preImg(u)); if (!c) return;
    if (c.rs) { this.preImg(this.BG.rs); try { PackFX.scPrep(PackFX.BGM.rs.slice(3).split('@')[0]); } catch (e: any) {} }
    this.preImg(this.flagUrl(c.nation)); this.preImg(c.photo); if (c.team && c.team.logo) this.preImg(c.team.logo); if (c.icon && this.LGS.includes(c.league)) this.preImg(`assets/leagues/${c.league.toLowerCase()}.png`); },
  // 카드 아래 리그 표시: LCK · LPL · LEC · LCS는 리그 로고, 그 밖(CL 등)은 글자
  lgMark(lg: any) { return this.LGS.includes(lg) ? this.lgLogo(lg, 'sm pk-lgi') : `<span class="pk-lg">${$.UI.esc(lg || '')}</span>`; },
  lgLogo(lg: any, cls: any = '') { return this.LGS.includes(lg) ? `<img class="lg-logo lg-${lg.toLowerCase()} ${cls}" src="assets/leagues/${lg.toLowerCase()}.png" alt="${lg}" title="${lg}">` : `<b>${$.UI.esc(lg || '')}</b>`; },
  // ---------- 팩 디자인 ----------
  skin(pk: any) { return pk.g === 'start' ? 'k-start' : pk.choose === 'league' && !pk.iconOnly ? 'k-lg lg-' + pk.league : pk.skin || ''; },
  packArt(pk: any, cls: any = '') {
    const em = pk.logo ? `<img class="pk-trophy" src="assets/img/trophy/${pk.logo}.png" alt="">` : pk.staff ? `<b>${pk.field ? this.FIELD[pk.field] : pk.id === 'staff-prem' ? 'STAFF<br>PRE' : 'STAFF'}</b>` : pk.iconOnly ? (pk.league ? this.lgLogo(pk.league) : '<b>ICON</b>') : pk.role ? $.G.pos(pk.role) : pk.league ? this.lgLogo(pk.league) : `<b>${({ rookie: 'ROOKIE', pro: 'PRO', plus: 'PRO+', highlight: 'HL', mega: 'MEGA', pickup: 'PICK<br>UP', 'adm-top50': 'TOP<br>50', 'adm-top100': 'TOP<br>100', 'adm-top200': 'TOP<br>200', 'adm-top1000': 'TOP<br>1000', 'elite-pick': 'ELITE<br>PICK', rs27: 'RS<br>27', 'rs27-85': 'RS<br>85+', 'rs27-pick': 'RS<br>PICK', 'rs-up': 'RS<br>UP' } as Dict)[pk.id] || 'LM'}</b>`;
    const tag = ({ start: 'STARTER', shop: 'SEASON 27', prem: 'PREMIUM', pickup: 'PICK UP', special: 'REWARD', staff: 'COACHING STAFF', admin: 'ADMIN TEST', event: 'RISING STAR 27', evshop: 'RISING STAR 27' } as Dict)[pk.g] || '';
    return `<div class="pk-box ${this.skin(pk)} ${cls}"><span class="pk-tag">${tag}</span><span class="pk-n">${pk.n}장</span><div class="pk-em">${em}</div>
      <div class="pk-bn">${pk.role && pk.g !== 'start' ? this.RK[pk.role] + ' ' : pk.g === 'start' ? this.RK[pk.role] + ' ' : ''}${pk.league && !pk.iconOnly ? pk.league + ' ' : ''}${$.UI.esc(pk.name)}${pk.desc ? `<small>${$.UI.esc(pk.desc)}</small>` : ''}</div></div>`;
  },
  chooser(pk: any) {
    if (!pk.choose) return '';
    const L = pk.choose === 'role' ? Object.keys(this.RK) : pk.choose === 'field' ? Object.keys(this.FIELD) : this.LGS;
    return `<div class="pk-roles">${L.map((v: any) => `<button data-sel="${pk.id}" data-v="${v}" class="${pk.role === v || pk.league === v || pk.field === v ? 'on' : ''}" title="${this.RK[v] || this.FIELD[v] || v}">${pk.choose === 'role' ? $.G.pos(v) : pk.choose === 'field' ? `<b>${this.FIELD[v]}</b>` : this.lgLogo(v)}</button>`).join('')}</div>`;
  },
  packCard(base: any) {
    const pk = this.mk(base.id) || base, n = pk.limit ? this.usedN(pk) : 0, tn = pk.total ? this.totN(pk) : 0, out = (pk.limit && n >= pk.limit) || (pk.total && tn >= pk.total);
    const bonus = typeof pk.bulk === 'string' ? this.LIST.find((x: any) => x.id === pk.bulk) : null, sid = pk.g === 'start' ? ` data-role="${pk.role}"` : '';
    return `<div class="pk-pack${out ? ' out' : ''}">${this.packArt(pk)}${this.chooser(pk)}
      <div class="pk-odds">${this.tierP(pk).map(([t, p]: any) => `<span class="t-${t}">${this.TIER_KO[t]} ${this.pct(p)}</span>`).join('')}</div>
      <div class="pk-buy"><button data-buy="${pk.id}" data-x="1"${sid}${out ? ' disabled' : ''}>${pk.price ? '🪙 ' + pk.price.toLocaleString() : '무료'}</button>
        ${pk.bulk ? `<button data-buy="${pk.id}" data-x="10">10개 🪙 ${(pk.price * 9).toLocaleString()}${bonus ? `<small>+ ${$.UI.esc(bonus.name)}</small>` : ''}</button>` : ''}</div>
      <div class="pk-pf">${pk.total ? `<span class="pk-lim">이벤트 기간 ${tn}/${pk.total}</span>` : pk.limit ? `<span class="pk-lim">이번 주 ${n}/${pk.limit}</span>` : '<span></span>'}<button class="pk-ob" data-odds="${pk.id}"${sid}>확률</button></div></div>`;
  },
  // 이벤트 기간 구매 횟수 (pk.total): 판타지는 저장에 (F.tot), 미리보기는 이 화면 동안만
  tot: {},
  totS() { return typeof Fantasy !== 'undefined' && Fantasy.on() ? (Fantasy.F().tot ||= {}) : this.tot; },
  totN(pk: any) { return this.totS()[pk.id] || 0; },
  totAdd(pk: any) { const T = this.totS(); T[pk.id] = (T[pk.id] || 0) + 1; },
  // 상점 맨 위: 진행 중인 이벤트의 기간 한정 팩 (미리보기에서는 항상)
  evShop(FZ: any) {
    const L = this.LIST.filter((pk: any) => pk.g === 'evshop' && (!FZ || typeof FzEvent === 'undefined' || FzEvent.live(pk.ev))); if (!L.length) return '';
    const E = typeof FzEvent !== 'undefined' ? FzEvent.ev('rs27') : null;
    return `<div class="pk-sec pk-evsec"><h3>RS27 이벤트 <small>기간 한정${E ? ` · ~ ${E.until.slice(5).replace('-', '.')}까지` : ''} · 이벤트 기간 동안 ${L[0].total}번까지 · RS27 카드는 다른 팩에서도 나옵니다</small></h3><div class="pk-shop">${L.map((pk: any) => this.packCard(pk)).join('')}</div></div>`;
  },
  // 카드 시즌 표시 (확률표 등): RS27 · ICON · LIVE 27 · 스태프 · 재료
  seaOf(c: any) { const Y = this.yy() % 100; return c.rs ? [c.season || 'RS' + Y, 's-rs'] : c.icon ? ['ICON', 's-icon'] : c.mat ? ['재료', 's-mat'] : c.staff ? [`STAFF ${Y}`, 's-staff'] : [`LIVE ${Y}`, 's-live']; },
  showOdds(pk: any, onClose: any) {   // onClose: 닫으면 돌아갈 창 (예: 보상 팩 정보)
    const ov = document.createElement('div'), up = this.pickups(); ov.className = 'pk-ov';
    const draw = () => { const O = this.odds(pk), best = O.reduce((m: any, o: any) => o.c.ovr > m.c.ovr ? o : m, O[0]);
      const tabs = pk.choose ? (pk.choose === 'role' ? Object.keys(this.RK) : pk.choose === 'field' ? Object.keys(this.FIELD) : this.LGS) : null;
      ov.innerHTML = `<div class="pk-ovb"><div class="pk-ovh"><div><h3>${pk.g === 'start' ? this.RK[pk.role] + ' ' : ''}${$.UI.esc(pk.name)} <small>확률 · 1장당${pk.sure ? ' · 확정 칸 제외' : ''}</small></h3>
        <p>${pk.mat ? `재료 카드 ${this.MAT_P.length}명 × 등급 — 등급이 강화 게이지 기준값입니다 (${Object.values(this.MAT).map(([k, v]: any) => k + ' ' + v).join(' · ')})` : `후보 ${O.length}명 전부 나올 수 있습니다.`} ${pk.mat ? '' : best ? `최고 OVR ${$.UI.esc(best.c.name)} (${best.c.ovr}) ${this.pct(best.p)}` : ''}</p></div><button class="pk-ovx">닫기</button></div>
        ${tabs ? `<div class="pk-ovr-tabs">${tabs.map((r: any) => `<button data-r="${r}" class="${r === pk.role || r === pk.league || r === pk.field ? 'on' : ''}">${this.RK[r] || this.FIELD[r] || r}</button>`).join('')}</div>` : ''}
        <div class="pk-odds">${this.tierP(pk).map(([t, p]: any) => `<span class="t-${t}">${this.TIER_KO[t]} ${this.pct(p)}</span>`).join('')}</div>
        <div class="pk-odds pk-seas">${(() => { const M: Dict = {}; O.forEach(({ c, p }: any) => { const [n, k] = this.seaOf(c); (M[n] ||= [k, 0])[1] += p; }); return Object.entries(M).map(([n, [k, p]]: any) => `<span><q class="pk-sea ${k}">${n}</q> ${this.pct(p)}</span>`).join(''); })()}</div>
        <div class="pk-ovl">${O.map(({ c, p }: any) => `<div class="pk-orow t-${c.mat ? 'm-' + c.mat : c.icon ? 'icon' : this.tierOf(c.ovr)}${up.includes(c.id) ? ' up' : ''}"><b>${c.mat ? this.MAT[c.mat][0] : c.ovr}</b><span>${c.staff ? (c.head ? '헤드' : '코치') + (pk.field ? ' · ' + c.st[pk.field] : '') : $.G.ROLE_KO[c.role]}</span><em>${$.UI.esc(c.name)}${up.includes(c.id) ? ' <u>PICK UP</u>' : ''}</em><q class="pk-sea ${this.seaOf(c)[1]}">${this.seaOf(c)[0]}</q><small>${c.mat ? $.UI.esc(c.league) : c.icon ? 'ICON · ' + c.league : $.UI.esc(c.team.short)}</small><i>${this.pct(p)}</i></div>`).join('')}</div></div>`; };
    draw(); document.body.appendChild(ov);
    ov.onclick = (e: any) => { if (e.target === ov || e.target.closest('.pk-ovx')) { ov.remove(); return onClose && onClose(); } const t = e.target.closest('[data-r]'); if (t) { pk = { ...pk, [pk.choose]: t.dataset.r }; draw(); } };
  },
  // 판타지 리그 승급 보상 (판타지 모드 본편에서 — 지금은 안내만)
  PROMO: [['아이언', '-'], ['브론즈', '프로 팩 ×3'], ['실버', '프로 플러스 팩'], ['골드', '하이라이트 팩'], ['플래티넘', '스카우트 팩'], ['다이아', '메가 팩'], ['마스터', 'ELITE 선택 (90+ 3장 중 1장)'], ['챌린저', 'ICON 확정 팩']],
  async render(el: any) {
    await this.load(); if (typeof $.Traits !== 'undefined') $.Traits.load();
    this.el = el; this.warm();
    const FZ = typeof Fantasy !== 'undefined' && Fantasy.on();
    const P = this.PITY, up = this.pickups().map((id: any) => this.pool().live.find((c: any) => c.id === id)).filter(Boolean), pkp = this.LIST.find((x: any) => x.id === 'pickup');
    const days = 7 - ((new Date(($.Schedule.today ? $.Schedule.today() : '2027-01-04') + 'T00:00:00Z').getUTCDay() + 6) % 7);
    const bar = (v: any, m: any, lb: any) => `<div class="pk-pity"><span>${lb}</span><div><i style="width:${Math.min(100, v / m * 100)}%"></i></div><b>${m - v}</b></div>`;
    el.innerHTML = `<div class="cr-page pk-page">
      <div class="card pk-head"><div>${FZ ? '<h2>팩 상점 <small>판타지</small></h2><p>경기에서 번 코인으로 팩을 삽니다. 뽑은 카드는 <a href="#fantasy-club">내 카드</a>에 쌓이고, 빈 라인은 바로 주전이 됩니다.<br>' : '<h2>판타지 팩 <small>미리보기</small></h2><p>판타지 모드 본편 전에 팩깡 · 전광판 연출을 먼저 체험하는 화면입니다. 코인은 무제한이고 뽑은 카드는 저장되지 않습니다.<br>'}모든 팩은 조건에 맞는 선수가 <b>전부</b> 후보에 있고, OVR이 높을수록 확률이 급격히 낮아집니다. <b>확률</b>을 누르면 선수별 확률이 나옵니다.</p></div><div class="pk-coins">${FZ && Fantasy.admin() ? '<b class="fz-adm">관리자</b> 🪙 ∞' : `🪙 ${this.coins.toLocaleString()}`}</div></div>
      <div class="pk-top">
        <div class="card pk-banner"><div class="pk-bh"><b>PICK UP</b><span>이번 주 픽업 · ${days}일 남음</span></div>
          <div class="pk-bbody"><div class="pk-grid">${up.map((c: any) => this.card(c, 'sm')).join('')}</div>
            <div class="pk-binfo"><p>픽업 팩에서 픽업 선수 확률 <b>×${pkp.pickup}</b> · 다른 팩에서도 <b>×3</b></p>${bar(this.pity.p, P.p, '픽업 천장 (팩)')}<div class="pk-shop one">${this.packCard(pkp)}</div></div></div></div>
        <div class="card pk-side"><h3>천장 <small>고급 · 픽업 팩 카드 장수</small></h3>${bar(this.pity.e, P.e, 'ELITE (90+)')}${bar(this.pity.i, P.i, 'ICON')}
          <p class="pk-note">남은 장수 안에 반드시 나옵니다. ELITE는 천장 80%부터 확률이 조금씩 오릅니다.</p>
          ${FZ ? `<h3>코인 버는 법</h3><p class="pk-note">공식 경기 승리 🪙 ${Fantasy.WIN.toLocaleString()} + 재료 카드 1장 · 패배 🪙 ${Fantasy.LOSS.toLocaleString()} · 남는 카드는 <a href="#fantasy-club">내 카드</a>에서 판매</p>
            <p class="pk-note"><b>대회 순위 보상</b> (코인 · 🛡 강화 보호권) — 정규 시즌 1위 🪙 50,000 + 🛡2 · 플레이오프 우승 🪙 80,000 + 🛡3 · 국제대회 우승 🪙 150,000 + 🛡5 · 예선(플레이-인 · Road to MSI · 월즈 선발전 · Road to EWC)은 우승이 아니라 1위 🪙 30,000 + 🛡1, 보상 팩 없음. 꼴찌여도 🪙 8,000</p>
            <p class="pk-note"><b>우승 보상 팩</b> — 월즈: 월즈 우승 팩 (모든 카드 OVR 상위 50장) · MSI: MSI 우승 팩 (상위 100장) · 퍼스트 스탠드 · EWC: ELITE 선택 팩 · 리그 최종 플레이오프: ICON 확정 팩 · 다른 플레이오프: 하이라이트 팩 · 정규 시즌 · 컵: 프로 플러스 팩</p>` : `<h3>판타지 리그 승급 보상 <small>첫 승급 1회 · 판타지 모드에서</small></h3><div class="pk-promo">${this.PROMO.map(([t, r]: any) => `<div><b>${t}</b><span>${r}</span></div>`).join('')}</div>`}</div>
      </div>
      ${this.evShop(FZ)}
      ${this.GROUPS.filter(([g]: any) => g === 'admin' ? FZ && typeof Fantasy !== 'undefined' && Fantasy.admin() : !FZ || !['start', 'special', 'event'].includes(g)).map(([g, h, d]: any) => `<div class="pk-sec"><h3>${h} <small>${d}</small></h3><div class="pk-shop">${this.LIST.filter((pk: any) => pk.g === g && (pk.price || !FZ)).map((pk: any) => this.packCard(pk)).join('')}</div></div>`).join('')}
      ${FZ && (Fantasy.F().gift || []).length ? `<div class="pk-sec pk-gifts"><h3>받은 보상 팩 <small>대회 우승 · 이벤트 보상 — 눌러서 여세요</small></h3><div class="pk-shop">${Fantasy.F().gift.map((id: any, i: any) => { const pk = this.mk(id); return pk ? `<div class="pk-pack">${this.packArt(pk)}<div class="pk-odds">${this.tierP(pk).map(([t, p]: any) => `<span class="t-${t}">${this.TIER_KO[t]} ${this.pct(p)}</span>`).join('')}</div><div class="pk-buy"><button data-gift="${i}">열기</button><button data-odds="${pk.id}">확률</button></div></div>` : ''; }).join('')}</div></div>` : ''}
      ${this.opened.length ? `<div class="card"><div class="card-head"><h3>방금 뽑은 카드 <small>${this.opened.length}장</small></h3></div><div class="pk-grid">${this.opened.slice(0, 40).map((c: any) => this.card(c, 'sm')).join('')}</div></div>` : ''}
    </div>`;
    el.onclick = (e: any) => {
      if (e.target.closest('[data-icon],[data-live],[data-staff]')) return;   // 카드 → 프로필 (전역)
      const sl = e.target.closest('[data-sel]'); if (sl) { this.sel[sl.dataset.sel] = sl.dataset.v; return this.render(el); }
      const ob = e.target.closest('[data-odds]'); if (ob) return this.showOdds(this.mk(ob.dataset.odds));
      const gb = e.target.closest('[data-gift]');
      if (gb && FZ && Fantasy.srvNo()) return;   // 서버 전용
      if (gb && FZ && FzDraw.on() && !Fantasy.admin()) { const F = Fantasy.F(), i = +gb.dataset.gift, gid = F.gift[i]; if (!gid || gb._w) return; gb._w = 1; return FzDraw.ent(gid, 1, () => this.render(el), () => { F.gift.splice(F.gift.indexOf(gid), 1); }); }   // 받은 보상 팩: 서버가 뽑는다
      if (gb && FZ) { const F = Fantasy.F(), i = +gb.dataset.gift, pk = this.mk(F.gift[i]); if (!pk) return; F.gift.splice(i, 1); PackFX.sfx('open');   // 보상 팩: 목록에서 빼고 바로 연다 (빼는 것도 같은 저장에 묶인다)
        const cs = this.open(pk); if (pk.scout) { Fantasy.pendScout(pk, cs); return this.play(pk, cs, (sel: any) => { Fantasy.gain(sel); Fantasy.pendScout(null); this.render(el); }); }
        if (typeof FzEvent !== 'undefined') FzEvent.hit('pack');
        Fantasy.gain(cs); return this.play(pk, cs, () => this.render(el)); }
      const b = e.target.closest('[data-buy]'); if (!b || b.disabled) return;
      const pk = this.mk(b.dataset.buy), x = +b.dataset.x || 1; if (!pk) return;
      if (pk.g === 'admin' && !(typeof Fantasy !== 'undefined' && Fantasy.admin())) return $.UI.toast('관리자 전용 팩입니다');   // 화면에 안 보여도 구매 단계에서 한 번 더 막는다
      if (pk.limit && this.usedN(pk) >= pk.limit) return;
      if (pk.total && this.totN(pk) >= pk.total) return $.UI.toast('이벤트 기간 구매 횟수를 다 썼습니다');
      if (pk.ev && FZ && typeof FzEvent !== 'undefined' && !FzEvent.live(pk.ev)) return $.UI.toast('이벤트가 끝난 팩입니다');
      const cost = pk.price * (x === 10 ? 9 : 1);
      if (FZ) { if (!pk.price) return; if (this.coins < cost) return $.UI.toast(`코인이 부족합니다 (🪙 ${(cost - this.coins).toLocaleString()} 더 필요)`); }
      // 판타지 · 서버 뽑기: 서버가 코인을 빼고 카드를 뽑는다 (js/fzdraw.js)
      if (FZ && Fantasy.srvNo()) return;   // 서버 전용: 서버가 뽑는다
      if (FZ && FzDraw.on() && !(typeof Fantasy !== 'undefined' && Fantasy.admin())) { if (b._wait) return; b._wait = 1; return FzDraw.buy(pk, x, () => this.render(el)).finally(() => { b._wait = 0; }); }
      // 판타지: 서버 지갑이 차감을 확인한 뒤에 연다 (js/wallet.js). 관리자 모드는 그대로
      if (FZ && typeof Wallet !== 'undefined' && !(typeof Fantasy !== 'undefined' && Fantasy.admin()) && !b._paid) {
        if (b._wait) return; b._wait = 1;
        return Wallet.spend(cost, 'pack', `${pk.id}:${x === 10 ? 10 : 1}`).then((ok: any) => { b._wait = 0; if (!ok || !b.isConnected) return; b._paid = 1; try { b.click(); } finally { b._paid = 0; } });
      }
      const paid = !!b._paid;
      if (pk.limit) this.used[pk.id] = this.usedN(pk) + 1;
      if (pk.total) this.totAdd(pk);
      if (FZ && typeof FzEvent !== 'undefined') FzEvent.hit('pack', x === 10 ? 10 : 1);
      if (!paid) this.coins = FZ ? this.coins - cost : Math.max(0, this.coins - cost) || 500000; PackFX.sfx('open');   // 서버가 이미 뺐으면(paid) 화면 코인도 이미 맞춰져 있다
      const got = (cards: any) => { if (FZ) Fantasy.gain(cards); return cards; };
      if (x === 10) { const bonus = typeof pk.bulk === 'string' ? this.mk(pk.bulk) : null, cards: any[] = [];
        for (let i = 0; i < 10; i++) cards.push(...this.open(pk)); if (bonus) cards.push(...this.open(bonus));
        return this.play({ ...pk, bulkOf: 10, bonusName: bonus && bonus.name }, got(cards.sort((a: any, c: any) => c.ovr - a.ovr))); }
      if (pk.scout && FZ) { const cs = this.open(pk); Fantasy.pendScout(pk, cs); return this.play(pk, cs, (sel: any) => { Fantasy.gain(sel); Fantasy.pendScout(null); this.render(el); }); }   // 스카우트: 고른 1장만 (고르기 전 3장은 저장해 둔다)
      this.play(pk, got(this.open(pk)));
    };
  },
  title(pk: any) { return `${pk.role ? this.RK[pk.role] + ' ' : ''}${pk.league && !pk.iconOnly ? pk.league + ' ' : ''}${$.UI.esc(pk.name)}${pk.bulkOf ? ' ×' + pk.bulkOf + (pk.bonusName ? ' + ' + $.UI.esc(pk.bonusName) : '') : ''}`; },
  // ---------- 팩깡 · 전광판 ----------
  // done(받은 카드들): 판타지 창단처럼 상점 밖에서 열 때 — 닫으면 호출
  play(pk: any, cards: any, done: any) {
    // 스카우트(3장 중 1장): 다른 팩처럼 가장 좋은 카드로 전광판을 띄운 뒤, 마지막 화면에서 1장을 고른다. 고르기 전엔 닫을 수 없다 (새로고침하면 같은 3장)
    const SC = !!pk.scout, best = SC ? cards.reduce((a: any, c: any) => (c.ovr > a.ovr ? c : a), cards[0]) : cards[0], walk = !best.mat && (best.icon || best.ovr >= 80), tr = best.icon ? 'icon' : this.tierOf(best.ovr);
    this.warm(best);
    const ov = document.createElement('div'); ov.className = `pk-stage f-${walk ? tr : 'none'}${best.icon ? '' : ` sz${best.rs ? 3 : this.yy() % 4}`}${best.rs ? ' rs' : ''}`; document.body.appendChild(ov);
    const S: Dict = { i: 0, timer: null, pick: -1 }, steps: any[] = [], flag = this.flagUrl(best.nation);
    // 전광판은 뽑힌 카드 디자인을 따라간다: 시즌 무늬 · 모양(연도 % 4) · 등급 색 · 연도 워터마크 · LIVE YY / ICON 칩
    const Y = this.yy() % 100, beams = `<div class="pk-arena"><i class="sl l"></i><i class="sl r"></i><div class="pk-crowd"></div></div>`;
    const board = (inner: any) => `<div class="pk-board"><i class="pb-pat"></i><span class="pb-wm">${best.icon ? 'ICON' : best.rs ? 27 : Y}</span><span class="pb-ed">${best.icon ? 'ICON' : best.staff ? `STAFF <b>${Y}</b>` : best.rs ? 'RS <b>27</b>' : `LIVE <b>${Y}</b>`}</span><div class="pk-step in">${inner}</div></div>`;
    // 단계: { html, ms(이 시간이 지나면 저절로 다음), scr(모니터 속 화면 질감) }
    // 1) 팩 흔들림 → 2) 모니터 속으로 → 3) 국적 → 4) 포지션 → 5) 팀 / 리그 → 6) 카드 + 환호 → 7) 나머지 카드
    // 전광판 없이 여는 팩: 흔들리던 팩이 하얗게 번쩍이며 터지고, 흰 화면이 걷히면서 카드가 나온다
    steps.push({ ms: 0, idle: 1, run: () => this.packArt(pk, 'big idle') + '<p class="pk-tap">팩을 눌러 여세요</p>' });
    steps.push({ ms: walk ? 1300 : 1150, run: () => { PackFX.sfx('shake'); return this.packArt(pk, 'big shake') + (walk ? '' : '<div class="pk-whiteout"></div>'); } });
    if (walk) {
      steps.push({ ms: 1900, run: () => { PackFX.sfx('monitor'); PackFX.bgm(best.icon ? 'icon' : best.rs ? 'rs' : 'shop'); return `<div class="pk-mon"><div class="pk-mon-scr"><b>LM 27</b><small>LIVE</small></div><div class="pk-mon-stand"></div></div><div class="pk-flash"></div>`; } });
      steps.push({ ms: 1700, scr: 1, bg: 1, run: () => { PackFX.sfx('nation'); return `<div class="pk-unflash"></div>${beams}${board(`${flag ? `<img class="pk-bflag" src="${flag}" alt="">` : ''}<b>${$.UI.esc($.G.nationName(best.nation))}</b>`)}`; } });
      steps.push({ ms: 1500, scr: 1, bg: 1, run: () => { PackFX.sfx('role'); return `${beams}${board(`${best.staff ? `<b class="pk-role">COACH</b><small>${best.head ? '헤드 코치' : '코칭스태프'}</small>` : `${$.G.pos(best.role)}<b class="pk-role">${best.role}</b><small>${$.G.ROLE_KO[best.role]}</small>`}`)}`; } });
      steps.push({ ms: 1800, scr: 1, bg: 1, run: () => { PackFX.sfx(best.icon ? 'icon' : 'team'); return `${beams}${board(`${best.icon ? `${this.lgLogo(best.league, 'board')}<small class="pk-ic">ICON</small>` : `${$.G.team(best.team, 'pk-logo')}<b>${$.UI.esc(best.team.short)}</b><small>${$.UI.esc(best.league)}</small>`}`)}`; } });
    }
    const rv = steps.length, conf = () => Array.from({ length: 34 }, (_: any, i: any) => `<i style="left:${(i * 37) % 100}%;animation-delay:${(i % 9) * .12}s;animation-duration:${2.2 + (i % 5) * .35}s;--r:${(i * 53) % 360}deg"></i>`).join('');
    steps.push({ ms: cards.length > 1 ? (walk ? 4200 : 2600) : 0, bg: walk, run: () => {
      PackFX.sfx(walk ? 'walkout' : 'card'); if (walk) setTimeout(() => PackFX.cheer(), 350);
      return walk ? `<div class="pk-burst"></div><div class="pk-ring"></div>${beams}<div class="pk-conf">${conf()}</div><div class="pk-reveal">${this.card(best, 'big in')}</div>` : `<div class="pk-unflash"></div><div class="pk-reveal">${this.card(best, 'big in')}</div>`;
    } });
    const pickGrid = () => `<div class="pk-rest"><h3>${this.title(pk)} — ${S.pick < 0 ? '1장을 고르세요' : '선택 완료'}</h3>
      <div class="pk-grid pk-scout">${cards.map((c: any, i: any) => `<div class="pk-sc${S.pick === i ? ' on' : S.pick >= 0 ? ' off' : ''}" data-pick="${i}">${this.card(c, 'in d' + i)}${S.pick < 0 ? '<button>이 카드 선택</button>' : ''}</div>`).join('')}</div></div>`;
    if (cards.length > 1) steps.push({ ms: 0, run: () => { if (S.pick < 0) { PackFX.fadeBgm(); PackFX.sfx('reveal'); } if (SC) return pickGrid(); return `<div class="pk-rest"><h3>${this.title(pk)} — ${cards.length}장</h3><div class="pk-grid">${cards.slice(0, 6).map((c: any, i: any) => this.card(c, `sm in d${i}`)).join('')}</div></div>`; },
      // 카드가 많으면 한 프레임에 다 그리지 않고 6장씩 나눠 붙인다 (느린 기기에서 결과 화면으로 넘어갈 때 끊기지 않게) — 등장 연출은 같은 순서로 이어진다
      after: (ov: any) => { let k = 6; const g = ov.querySelector('.pk-rest .pk-grid'); if (!g || SC) return;
        const add = () => { if (!g.isConnected || k >= cards.length) return; g.insertAdjacentHTML('beforeend', cards.slice(k, k + 6).map((c: any, j: any) => this.card(c, `sm in d${j}`)).join('')); k += 6; requestAnimationFrame(add); };
        requestAnimationFrame(add); } });
    const last = () => S.i >= steps.length - 1;
    const draw = () => {
      clearTimeout(S.timer); const st = steps[S.i];
      ov.classList.toggle('scr', !!st.scr); ov.classList.toggle('bgimg', !!st.bg);
      ov.innerHTML = `<div class="pk-scene">${st.run()}</div><div class="pk-ctl">${!last() ? '<button class="pk-skip">건너뛰기</button>' : ''}${SC && S.pick < 0 ? '' : `<button class="pk-close">${!last() ? '닫기' : '확인'}</button>`}</div>`;
      if (st.after) st.after(ov);
      if (st.ms && !last()) S.timer = setTimeout(() => { if (ov.isConnected) { S.i++; draw(); } }, st.ms);   // 전광판은 누르지 않아도 저절로 넘어간다
    };
    const close = () => { clearTimeout(S.timer); const got = SC ? [cards[S.pick]] : cards; this.opened = [...got, ...this.opened].slice(0, 80); PackFX.stopBgm(); ov.remove(); if (done) return done(got); if (this.el && ['career-packs', 'fantasy-shop'].includes($.Router.current())) this.render(this.el); };
    ov.onclick = (e: any) => {
      if (e.target.closest('.pk-close')) return close();
      if (SC && last()) { const p = e.target.closest('[data-pick]'); if (p && S.pick < 0) { S.pick = +p.dataset.pick; const c = cards[S.pick]; PackFX.sfx(c.icon || c.ovr >= 90 ? 'walkout' : 'card'); if (c.icon || c.ovr >= 90) setTimeout(() => PackFX.cheer(), 350); draw(); } return; }
      if (e.target.closest('.pk-skip')) { S.i = S.i < rv ? rv : steps.length - 1; return draw(); }
      if (steps[S.i].idle && !e.target.closest('.pk-box')) return;   // 처음엔 팩을 눌러야 열린다
      if (!last()) { S.i++; draw(); }   // 누르면 빨리 넘기기
    };
    draw();
  },
};

// ---------- js/fantasy.js ----------
export const Fantasy: Dict = {
  LGS: ['LCK', 'LPL', 'LEC', 'LCS'], ROLES: ['TOP', 'JGL', 'MID', 'BOT', 'SUP'],
  S: null,
  teams(lg: any) { return $.App.db.teams.filter((t: any) => t.league === lg); },
  starters(t: any) { return this.ROLES.map((r: any) => t.players.filter((p: any) => p.role === r && !p.sub).sort((a: any, b: any) => (b.ovr || 0) - (a.ovr || 0))[0]).filter(Boolean); },
  avg(L: any) { return L.length ? L.reduce((a: any, p: any) => a + (p.ovr || 0), 0) / L.length : 0; },
  diff(lg: any) { return ({ LCK: ['최상', 5], LPL: ['상', 4], LEC: ['중', 3], LCS: ['하', 2] } as Dict)[lg]; },
  // 떠나는 선수 · 코치: 전원 FA (다른 팀 로스터에 끼워 넣으면 원래 선수와 꼬인다)
  departures(t: any) { return [...t.players.filter((p: any) => p.role !== 'COACH').map((p: any) => ({ p })), ...(t.staff || []).map((s: any) => ({ p: { ...s, role: 'COACH' } }))]; },
  async start() {
    await Packs.load(); if (typeof $.Traits !== 'undefined') $.Traits.load();
    this.S = this.setupLoad() || { step: 1, lg: 'LCK', team: null, slots: {}, staff: null, lucky: this.ROLES[Math.floor(Math.random() * 5)] };   // lucky: 스타터 5개 중 한 라인은 OVR 80+ 확정 (어느 라인인지는 비밀)
    const ov = document.createElement('div'); ov.className = 'fz-stage'; document.body.appendChild(ov); this.ov = ov;
    ov.onclick = (e: any) => this.click(e); this.draw();
  },
  close() { PackFX.stopBgm(); this.ov && this.ov.remove(); this.ov = null; },
  // 창단 진행은 브라우저에 남긴다: 스타터 팩 결과가 마음에 안 든다고 닫거나 새로고침해서 다시 뽑지 못하게 (무한 리세마라 방지)
  //   카드는 id만 — 다시 열 때 팩 후보에서 찾는다
  SETUP: 'lm27.fzSetup',
  setupSave() {
    const S = this.S; if (!S) return; const id = (c: any) => c && { id: c.id, icon: c.icon ? 1 : 0, staff: c.staff ? 1 : 0 };
    try { localStorage.setItem(this.SETUP, JSON.stringify({ step: S.step, lg: S.lg, team: S.team, lucky: S.lucky, slots: Object.fromEntries(Object.entries(S.slots).map(([r, c]: any) => [r, id(c)])), staff: S.staff ? S.staff.map(id) : null })); } catch (e: any) {}
  },
  findCard(x: any) { if (!x) return null; if (String(x.id).startsWith('mat-')) return Packs.matOf(x.id); const P = Packs.pool(); if (String(x.id).startsWith('rs27-')) return P.rs.find((c: any) => c.id === x.id) || null; return (x.staff ? P.staff : x.icon ? P.icon : P.live).find((c: any) => c.id === x.id) || P.all.find((c: any) => c.id === x.id) || null; },
  setupLoad() {
    let o: any = null; try { o = JSON.parse((localStorage.getItem(this.SETUP) as any)); } catch (e: any) {} if (!o || !o.lucky) return null;
    const slots: Dict = {}; Object.entries(o.slots || {}).forEach(([r, x]: any) => { const c = this.findCard(x); if (c) slots[r] = c; });
    const staff = o.staff ? o.staff.map((x: any) => this.findCard(x)).filter(Boolean) : null;
    return { step: o.step || 1, lg: o.lg || 'LCK', team: o.team || null, lucky: o.lucky, slots, staff: staff && staff.length ? staff : null };
  },
  draw() {
    this.setupSave();
    const S = this.S, steps = ['팀 선택', '창단', '시즌 준비'];
    this.ov.innerHTML = `<div class="fz-top"><div class="fz-brand"><b>FANTASY</b><span>판타지 모드</span></div>
      <div class="fz-steps">${steps.map((s: any, i: any) => `<span class="${S.step === i + 1 ? 'on' : S.step > i + 1 ? 'done' : ''}"><i>${i + 1}</i>${s}</span>`).join('')}</div>
      <button class="fz-x" data-a="close">닫기</button></div>
      <div class="fz-body">${S.step === 1 ? this.stepTeam() : this.stepBuild()}</div>`;
  },
  // ---------- 1) 팀 선택 ----------
  stepTeam() {
    const S = this.S, T = this.teams(S.lg), t = T.find((x: any) => x.id === S.team);
    return `<div class="fz-pick"><div class="fz-left">
        <div class="fz-lgs">${this.LGS.map((l: any) => `<button data-lg="${l}" class="${l === S.lg ? 'on' : ''}">${Packs.lgLogo(l)}<span>${l}</span><small>난이도 ${this.diff(l)[0]}</small></button>`).join('')}</div>
        <div class="fz-teams">${T.map((x: any) => `<button data-team="${x.id}" class="${x.id === S.team ? 'on' : ''}" style="--c:${x.color || '#888'}">${$.G.team(x, 'fz-tlogo')}<b>${$.UI.esc(x.short)}</b><small>${$.UI.esc(x.name)}</small></button>`).join('')}</div>
      </div>
      <div class="fz-detail">${t ? this.teamDetail(t) : `<div class="fz-empty"><b>어느 팀으로 다시 시작할까요?</b><p>고른 팀의 선수와 코칭스태프는 <b>전원 FA가 됩니다.</b><br>팀 이름 · 로고 · 리그 자리만 남고, 카드로 새 로스터를 꾸립니다.<br><br>내 카드는 실제 선수와 별개인 <b>클론</b>이라, FA가 된 Faker가 다른 팀과 계약하면 내 Faker 카드와 맞붙을 수도 있습니다.</p></div>`}</div></div>`;
  },
  teamDetail(t: any) {
    const D = this.departures(t), dl = this.diff(t.league);
    return `<div class="fz-th" style="--c:${t.color || '#888'}">${$.G.team(t, 'fz-biglogo')}<div><small>${t.league}</small><h2>${$.UI.esc(t.name)}</h2>
        <p>난이도 ${'★'.repeat(dl[1])}${'☆'.repeat(5 - dl[1])} <b>${dl[0]}</b> · 상대 팀 주전 평균 OVR ${this.avg(this.teams(t.league).filter((x: any) => x.id !== t.id).flatMap((x: any) => this.starters(x))).toFixed(1)}</p></div></div>
      <h4>떠나는 선수 · 코칭스태프 <small>${D.length}명 — 전원 FA</small></h4>
      <div class="fz-leave">${D.map(({ p, to }: any) => `<div><span class="fz-r">${p.role === 'COACH' ? '코치' : p.role}</span><b>${$.UI.esc(p.name)}</b>${p.ovr ? `<em>${p.ovr}</em>` : '<em></em>'}<i>→</i><small class="fz-fa">FA</small></div>`).join('')}</div>
      <button class="fz-go" data-a="found">${$.UI.esc(t.short)}(으)로 창단하기</button>`;
  },
  // ---------- 2) 창단 ----------
  stepBuild() {
    const S = this.S, t = $.App.db.teams.find((x: any) => x.id === S.team), done = this.ROLES.every((r: any) => S.slots[r]) && S.staff;
    const slot = (key: any, card: any, pk: any, lab: any) => `<div class="fz-slot${card ? ' got' : ''}">${card ? Packs.card(card, 'sm in') : `<div class="fz-ph">${key === 'STAFF' ? '<b>COACH</b>' : $.G.pos(key)}<span>${lab}</span></div>`}
      ${card ? '' : `<button data-open="${pk}">${Packs.packArt(Packs.mk(pk), 'mini')}<span>열기</span></button>`}</div>`;
    return `<div class="fz-build"><div class="fz-bh">${$.G.team(t, 'fz-tlogo')}<div><h2>${$.UI.esc(t.name)} 창단</h2><p>빈 자리마다 스타터 팩을 열어 채우세요. 스타터 팩은 그 라인 현역 선수만 나오고, <b>다섯 라인 중 한 곳은 OVR 80+ 확정</b>입니다. 스태프 스타터에서는 코치 3명이 나옵니다.</p></div>
        ${done ? '' : '<button class="fz-all" data-a="all">남은 팩 모두 열기</button>'}</div>
      <div class="fz-slots">${this.ROLES.map((r: any) => slot(r, S.slots[r], 'start-' + r, $.G.ROLE_KO[r])).join('')}<div class="fz-sep"></div>${S.staff ? `<div class="fz-slot got fz-staff3">${S.staff.map((c: any) => Packs.card(c, 'xs in')).join('')}</div>` : slot('STAFF', null, 'staff-start', '코칭스태프 3명')}</div>
      ${done ? this.summary(t) : ''}</div>`;
  },
  summary(t: any) {
    const S = this.S, mine = this.ROLES.map((r: any) => S.slots[r]), my = this.avg(mine), others = this.teams(t.league).filter((x: any) => x.id !== t.id);
    const rank = 1 + others.filter((x: any) => this.avg(this.starters(x)) > my).length, n = others.length + 1;
    const goal = rank <= 2 ? '정규 시즌 우승' : rank <= Math.ceil(n / 2) ? '플레이오프 진출' : rank < n ? '꼴찌 탈출 · 플레이오프 경쟁' : '첫 승 · 꼴찌 탈출';
    return `<div class="fz-sum"><div><small>팀 평균 OVR</small><b>${my.toFixed(1)}</b></div><div><small>예상 순위</small><b>${t.league} ${rank}위</b><em>/ ${n}팀</em></div>
      <div><small>구단 목표</small><b>${goal}</b></div><div><small>시작 코인</small><b>🪙 50,000</b></div>
      <label class="fz-name"><small>감독 이름</small><input id="fz-mname" maxlength="16" value="${$.UI.esc(this.S.mname || '')}" placeholder="이름을 입력하세요"></label>
      <button class="fz-go" data-a="season">첫 시즌 시작</button></div>`;
  },
  open(id: any, after: any) {
    if (this.S.srv) return FzDraw.setupOpen(id, after);   // 서버가 스타터 팩을 뽑는다 (js/fzdraw.js)
    if (!(typeof $.Coupon !== 'undefined' && $.Coupon.isDev())) { $.UI.toast('서버에 연결된 뒤 열 수 있어요 — 창단을 다시 눌러 주세요', 3500); return after && after(); }   // 서버 전용: 관리자만 브라우저에서
    const key = id === 'staff-start' ? 'STAFF' : id.slice(6), pk: Dict = { ...Packs.mk(id), ...(key === this.S.lucky ? { sure: [80] } : {}) };
    const got = Packs.open(pk); if (got[0]) { if (key === 'STAFF') this.S.staff = got; else this.S.slots[key] = got[0]; } this.setupSave();   // 결과는 연출 전에 확정 · 저장
    Packs.play(pk, got, () => { if (this.ov) this.draw(); if (after) after(); });
  },
  click(e: any) {
    const S = this.S, a = e.target.closest('[data-a]'), act = a && a.dataset.a;
    if (act === 'close') return this.close();
    const lg = e.target.closest('[data-lg]'); if (lg) { S.lg = lg.dataset.lg; S.team = null; return this.draw(); }
    const tm = e.target.closest('[data-team]'); if (tm) { S.team = tm.dataset.team; return this.draw(); }
    if (act === 'found') { if (a.disabled) return; a.disabled = true; return FzDraw.found(S).then(() => { if (!S.srv && !(typeof $.Coupon !== 'undefined' && $.Coupon.isDev())) { a.disabled = false; return $.UI.toast('서버에 연결할 수 없어 창단할 수 없어요 — 잠시 후 다시 시도해 주세요', 4000); } S.step = 2; this.setupSave(); this.draw(); }); }   // 서버를 쓰면 여기서 새 판타지 지갑 · 스타터 팩
    const op = e.target.closest('[data-open]'); if (op) return this.open(op.dataset.open);
    if (act === 'all') {   // 남은 팩을 하나씩 차례로 (연출은 각각)
      const left = [...this.ROLES.filter((r: any) => !S.slots[r]).map((r: any) => 'start-' + r), ...(S.staff ? [] : ['staff-start'])];
      const next = () => { const id = left.shift(); if (id && this.ov) this.open(id, next); }; return next();
    }
    if (act === 'season') return this.begin();
  },

  // ================= 본편 =================
  on() { return !!($.App.state && $.App.state.fantasy); },
  F() { const F = $.App.state.fantasy; if (F && F.admin && F.adk !== 2) { delete F.admin; F.coins = 50000; F.prot = 0; F.exAdmin = 1; } if (F && F.exAdmin && !F.cfx && !this._cfx && $.App.db && $.App.db.teams) this.confiscate(F); if (F && F.icv !== 2) this.icUp(F); if (F && F.tmv !== 1 && Packs.iconData) { F.tmv = 1; (F.cards || []).forEach((c: any) => { if (c.icon || c.staff || c.rs) return; const x = Packs.pool().live.find((i: any) => i.id === c.id); if (x) c.tm = x.team.id; }); }   // 예전 카드: 이적한 팀으로 찍힌 소속을 원래 팀으로
    if (F && F.ovv !== 1 && Packs.iconData && $.App.db && $.App.db.teams) { F.ovv = 1; (F.cards || []).forEach((c: any) => { if (c.icon || c.staff || c.mat || c.season) return; const x = Packs.pool().live.find((i: any) => i.id === c.id), [p] = this.src(c.id); if (x) c.ovr = x.ovr; if (p && p.attributes) c.attr = JSON.parse(JSON.stringify(p.attributes)); }); this._cl = {}; }   // 예전 카드: AI 강화 · 성장으로 오른 OVR · 능력치를 초기값으로 (2026-12-08)
    return F; },
  // 예전 관리자 이름(비통한비버통)으로 만든 저장: 카드 · 보상 팩 · 스카우트 대기를 모두 몰수하고 새 팀처럼 시작 카드(라인별 1장 + 코치)만 준다
  confiscate(F: any) {
    this._cfx = true;
    try {
      F.cfx = 1; F.cards = []; F.lineup = {}; F.staff = []; F.gift = []; delete F.scout; F.coins = 50000; F.prot = 0;
      const got = [...this.ROLES.map((r: any) => (Packs.open(Packs.mk('start-' + r)) || [])[0]), ...(Packs.open(Packs.mk('staff-start')) || [])].filter(Boolean);
      this.gain(got);
      if (typeof $.Inbox !== 'undefined') $.Inbox.push({ from: { name: '판타지', role: 'coach' }, subject: '관리자 테스트 저장 정리', priority: 'high', link: 'fantasy-club',
        body: '이 저장은 예전 관리자 테스트 이름으로 만들어져, 관리자 권한과 그동안 모은 카드 · 보상 팩을 회수했습니다. 시작 카드(라인별 1장 · 코치)와 코인 50,000으로 다시 시작합니다. 이 저장은 랭킹에 오르지 않습니다.' });
      if (typeof $.SaveSystem !== 'undefined' && $.App.careerActive) $.SaveSystem.commit();
    } catch (e: any) { console.error('[fantasy] confiscate', e); }
    this._cfx = false;
  },
  // ICON OVR 개편 (최저 95 → 100, 전원 +5): 이미 뽑은 ICON 카드도 지금 ICON 데이터의 OVR · 능력치로 맞춘다
  icUp(F: any) {
    if (typeof Packs === 'undefined' || !Packs.iconData) return;   // ICON 데이터를 읽은 뒤에 한 번
    (F.cards || []).forEach((c: any) => { if (!c.icon) return; const x = Packs.pool().icon.find((i: any) => i.id === c.id); if (x) { c.ovr = x.ovr; c.attr = Packs.iconAttrs(x); } else c.ovr = (c.ovr || 95) + 5; });
    F.icv = 2; this._cl = {};
  },
  MAT_SELL: { bronze: 1000, silver: 2000, gold: 3500, dia: 6000 },
  MAT_WIN: { bronze: .75, silver: .22, gold: .03 },   // 승리할 때마다 재료 카드 1장
  // 판매가: OVR 6마다 2배 (60 → 100 · 70 → 300 · 80 → 1,000 · 90 → 3,200 · 100 → 10,200). 예전 값(70 → 3,000)은 루키 팩을 사서 팔기만 해도 4배가 남았다 — 베타 제보
  SELL: (c: any) => c.mat ? Fantasy.MAT_SELL[c.mat] || 500 : Math.max(100, Math.round(Math.pow(2, (Fantasy.cur(c) - 60) / 6)) * 100),
  // ---------- 강화 (+1~+10) ----------
  //   누적 OVR: UP[lv] · 풀게이지 성공 확률: RATE[목표 단계] · 실패하면 항상 -1 (0 아래로는 안 내려감) · 재료는 성공 · 실패 모두 사라진다
  //   게이지 기준 = 지금 OVR(기본 + 강화) — 낮은 카드를 높게 올릴수록 더 비싼 재료가 든다
  UP: [0, 2, 4, 6, 8, 11, 13, 15, 18, 21, 25],   // 2026-12-11: 초반도 단계마다 +2로 체감되게, 5강(+3) · 10강(+4)에 큰 점프 (총합 +25 그대로)
  RATE: [0, 100, 95, 90, 80, 70, 55, 45, 35, 25, 15],
  MAXLV: 10, MATS: 3,
  cur(c: any) { return (c.ovr || 0) + this.UP[c.lv || 0]; },
  //   기준 상한 REF: 지금 OVR이 95를 넘는 카드(ICON · 고강화)도 95짜리 재료면 된다 — 114 ICON이 재료가 없어 못 키우는 일이 없게
  REF: 95,
  need(c: any) { return Math.min(this.REF, c.ovr || 0) + this.STEP[(c.lv || 0) + 1]; },   // 기본 OVR 기준 (강화로 오른 OVR은 안 봄 — FC 모바일 방식) + 도전 단계가 높을수록 조금씩 더 높은 재료
  STEP: [0, 0, 0, 0, 1, 1, 2, 2, 3, 4, 5],   // 목표 단계별 기준 OVR 가산 (10강 도전 = 기본 +5)
  SAME: 5,   // 같은 선수 카드를 재료로 쓰면 OVR +5로 친다
  // 재료 1장: 재료 기본 OVR − 대상 기본 OVR(최대 95). 같으면 34% (+2%/1, 최대 50) · 낮으면 1 낮을 때마다 ×0.8, −11에서 멈춤 (−1 27% · −5 11% · −11 2.9%) → 같은 OVR 3장이면 풀게이지
  //   양쪽 다 강화로 오른 OVR은 안 본다 (FC 모바일 진화 방식) — 고강화일수록 재료 구하기가 끝없이 어려워지지 않게
  fill(mat: any, tgt: any) { const d = Math.max(-11, (mat.ovr || 0) + (mat.id === tgt.id ? this.SAME : 0) - this.need(tgt)); return d >= 0 ? Math.min(50, 34 + 2 * d) : Math.round(34 * Math.pow(.8, -d) * 10) / 10; },
  chance(c: any, sel: any) { return Math.min(100, this.gauge(c, sel.map((u: any) => this.card(u))) * this.RATE[(c.lv || 0) + 1] / 100 * this.coachMul()); },
  // ---------- 코치 '육성' 능력치 → 강화 성공 확률: 판타지 카드는 자라지 않으니, 육성 능력치를 강화에 쓴다 ----------
  //   배치된 코치마다 (육성 − 8) × 1% (0 아래는 0) — 육성 12 코치 3명이면 ×1.12, 육성 20 코치 3명이면 ×1.36
  DEV_BASE: 8, DEV_PER: .01,
  coachDev() { const F = this.F(); return F ? F.staff.map((u: any) => this.card(u)).filter(Boolean).reduce((s: any, c: any) => s + Math.max(0, ((c.st || {}).develop || 0) - this.DEV_BASE), 0) : 0; },
  coachMul() { return 1 + this.coachDev() * this.DEV_PER; },
  gauge(tgt: any, mats: any) { return Math.min(100, Math.round(mats.reduce((a: any, m: any) => a + this.fill(m, tgt), 0) * 10) / 10); },
  // 강화가 반영된 능력치 (모든 능력치를 같은 비율로 — 상한 없음)
  attrOf(c: any) {
    const a = JSON.parse(JSON.stringify(c.attr || {})); if (!c.lv || c.staff) return a;
    const b = $.Attributes.ovrFree(a, c.role), k = (b + this.UP[c.lv]) / (b || 1);
    ['physical', 'macro', 'mental', 'role'].forEach((g: any) => Object.keys(a[g] || {}).forEach((q: any) => { a[g][q] = Math.round(a[g][q] * k * 10) / 10; }));
    return a;
  },
  WIN: 6000, LOSS: 2000,
  ADMIN: '6912a533aad0a0dffea3ef38ac362773742424e5222d37d4e904acf9f22e6756', ADMINS: ['8475305659335041bb8c535b29d2baabc3b68434d19c6c26d90684401af3b054'], INF: 999999999,   // 관리자 감독 이름: 원문 대신 SHA-256 (js/sha.js)   // ADMINS: 관리자 모드를 같이 쓰는 감독 이름 (2026-12-06 추가)
    // 2026-12-05 바꿈 — 예전 관리자 이름(비통한비버통)으로 만든 저장은 F()에서 관리자 권한을 거둔다
  admin() { return this.on() && !!(this.F() || {}).admin; },
  // 서버 전용 (2.0.4): 재화 · 카드가 바뀌는 일은 서버(SQL)에서만 — 서버에 연결되기 전에는 막는다 (관리자 모드는 예외)
  srvNo() { const F = $.App.state && $.App.state.fantasy; if (!F || F.admin || (typeof FzDraw !== 'undefined' && FzDraw.on())) return false; $.UI.toast('서버에 연결된 뒤 할 수 있어요 — 잠시 후 다시 시도해 주세요', 3500); try { Wallet.sync(); } catch (e: any) {} return true; },
  begin() {
    const S = this.S, t = $.App.db.teams.find((x: any) => x.id === S.team), inp = document.getElementById('fz-mname'), name = ((inp && (inp as any).value) || '').trim();
    if (!name) { S.mname = ''; $.UI.toast('감독 이름을 입력해 주세요'); inp && inp.focus(); return; }
    if (typeof $.nameBanned === 'function' && $.nameBanned(name)) { $.UI.toast('사용할 수 없는 이름입니다'); inp && inp.focus(); return; }
    $.SaveSystem.dropFantasy();   // 판타지는 저장 1칸 — 새로 시작하면 예전 판타지는 지운다 (타이틀에서 확인을 받는다)
    // ADMINS 이름은 같은 이름의 디스코드 계정으로 로그인해 있어야 관리자 모드 (이름만 따라 쳐서는 켜지지 않게)
    const discordAs = (n: any) => { if (typeof $.Cloud === 'undefined' || !$.Cloud.member()) return false; const u = $.Cloud.user(), m = u.user_metadata || {}, c = m.custom_claims || {};
      return (u.app_metadata || {}).provider === 'discord' && [c.global_name, m.full_name, m.name, m.user_name, m.preferred_username].some((x: any) => x && String(x).trim() === n); };
    const nh = $.LMHash(name), admin = nh === this.ADMIN || (this.ADMINS.includes(nh) && discordAs(name)) || (typeof $.Coupon !== 'undefined' && $.Coupon.isDev());   // 쿠폰으로 받은 개발자 권한 (js/coupon.js)
    const F: Dict = { v: 1, team: t.id, n: 0, cards: [], lineup: {}, staff: [], coins: admin ? this.INF : 50000, ...(admin ? { admin: 1, adk: 2, prot: 999 } : {}), pity: { e: 0, i: 0, p: 0 }, used: { wk: null }, paid: {}, W: 0, L: 0, since: $.Clock.today() };
    $.App.state.fantasy = F;   // gain()이 F를 쓴다 — 아래 Game.start가 상태를 새로 만들 때 함께 넘긴다
    [...this.ROLES.map((r: any) => S.slots[r]), ...(S.staff || [])].filter(Boolean).forEach((c: any) => this.gain([c]));
    const m: Dict = { name, nick: '', display: 'name', displayName: name, birthdate: '1992-06-15', nation: 'South Korea', birthplace: '', languages: ['ko', 'en'],
      background: { type: 'coach', role: 'MID', years: 4, peak: 'first', formerTeam: null }, coachYears: 5, avatar: typeof $.Avatar !== 'undefined' ? $.Avatar.defaults() : {} };
    m.age = $.Store.ageOn(m.birthdate, $.Clock.today()); m.reputation = $.Manager.startRep(m); m.createdAt = $.Clock.today();
    $.App.state.manager = m; this.close();
    $.Game.start(m, t, { fantasy: F }); $.App.show('game'); $.SaveSystem.commit();
    if (admin) setTimeout(() => $.UI.toast('관리자 모드: 코인 · 강화 보호권 무제한, 팩 주간 한도 없음', 4000), 800);
  },
  // ---------- 카드 → 저장용 스냅숏 (능력치는 뽑은 날 그대로 고정) ----------
  src(id: any) { for (const t of [...$.App.db.teams, $.App.db.free].filter(Boolean)) for (const p of [...t.players, ...(t.cl || []), ...(t.staff || [])]) if (p.id === id) return [p, t]; return [null, null]; },
  snap(c: any) {
    if (c.mat) return { id: c.id, name: c.name, role: c.role, nation: c.nation, league: c.league, ovr: c.ovr, mat: c.mat };   // 재료 카드: 등급(= 게이지 기준 OVR)만
    const o: Dict = { id: c.id, name: c.name, role: c.role, nation: c.nation, photo: c.photo, league: c.league, tm: c.team && c.team.id, ovr: c.ovr, yy: Packs.yy() % 100 };
    if (c.icon) { o.icon = 1; o.attr = Packs.iconAttrs(c);   // ICON 프로필과 같은 능력치
      o.photoFit = c.photoFit; o.trait = c.trait; }
    else if (c.staff) { const [s, t] = this.src(c.id); Object.assign(o, { staff: 1, head: c.head, st: c.st, traits: c.traits, birthdate: s && s.birthdate, coach: s ? JSON.parse(JSON.stringify($.Coach.of(s, t))) : null }); if (o.coach) o.coach.head = false; }
    else if (c.rs) { const [p] = this.src(c.pid); Object.assign(o, { rs: 1, season: c.season, pid: c.pid, attr: Packs.rsAttrs(c), birthdate: p && p.birthdate, yy: 27 }); }   // RS27: 카드 OVR에 맞춘 능력치 (고정)
    else { const [p] = this.src(c.id); o.attr = p && p.attributes ? JSON.parse(JSON.stringify(p.attributes)) : $.Attributes.generate(c.role, $.Attributes.caFor(c.ovr, c.role), 20, $.Squad.rng('fz:' + c.id)); o.birthdate = p && p.birthdate; }
    return o;
  },
  gain(cards: any) {
    const F = this.F(); if (!F) return;
    cards.forEach((c: any) => {
      const o: Dict = { ...this.snap(c), uid: c._u || ++F.n, got: $.Clock.today() }; if (c._u) F.n = Math.max(F.n || 0, c._u);   // _u: 서버가 뽑아 붙인 번호 (js/fzdraw.js)
      F.cards.push(o); if (!c.mat && !c.staff) (F.seen ||= {})[this.colKey(o)] = 1;
      if (!c._u) FzVer.card(o);   // 서버 카드 기록 (js/fzverify.js)
      if (o.mat) return;
      if (o.staff) { if (F.staff.length < 3) F.staff.push(o.uid); }
      else if (!F.lineup[o.role]) F.lineup[o.role] = o.uid;
    });
    if ($.App.careerActive && typeof $.Squad !== 'undefined') $.Squad.apply();
    if ($.App.careerActive) this.saveSoon();   // 뽑은 카드는 저장 (불러오기로 되돌릴 수 없게)
  },
  // 판타지 저장 예약: 저장(압축)이 무거워(느린 기기에서 수백 ms) 팩 연출 중에 하면 화면이 끊긴다
  //   → 팩 · 퍼즐 연출 화면이 닫힌 뒤 한 번에 저장. 여러 번 불러도 한 번. 창을 닫거나 다른 앱으로 가면 바로 저장 (되돌리기 방지 유지)
  saveSoon() {
    this._dirty = 1; if (this._cmt) return;
    if (!this._cmtHook) { this._cmtHook = 1; addEventListener('pagehide', () => this.flush()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.flush(); }); }
    const run = () => { if (document.querySelector('.pk-stage')) { this._cmt = setTimeout(run, 400); return; } this._cmt = 0; this.flush(); };
    this._cmt = setTimeout(run, 150);
  },
  flush() { if (!this._dirty) return; clearTimeout(this._cmt); this._cmt = 0; this._dirty = 0; try { $.SaveSystem.commit(); } catch (e: any) {} },
  // 스카우트 팩(3장 중 1장): 고르기 전에 닫거나 새로고침해도 같은 3장이 다시 나온다
  pendScout(pk: any, cards: any) {
    const F = this.F(); if (!F) return;
    if (pk) F.scout = { pk: JSON.parse(JSON.stringify(pk)), ids: cards.map((c: any) => ({ id: c.id, icon: c.icon ? 1 : 0, staff: c.staff ? 1 : 0 })) }; else delete F.scout;
    $.SaveSystem.commit();
  },
  resumeScout(after: any) {
    const F = this.F(); if (!F || !F.scout || document.querySelector('.pk-stage')) return false;
    if (FzDraw.on() && !F.admin) return FzDraw.resumeScout(after);
    if (!F.admin) return false;   // 서버 전용: 서버에 연결되면 이어서 고른다   // 서버에 맡겨 둔 3장에서 고른다
    const pk = F.scout.pk, cs = F.scout.ids.map((x: any) => this.findCard(x)).filter(Boolean); if (cs.length !== F.scout.ids.length) { this.pendScout(null); return false; }
    Packs.play(pk, cs, (sel: any) => { this.gain(sel); this.pendScout(null); if (after) after(); }); return true;
  },
  card(uid: any) { return uid == null ? undefined : this.F().cards.find((c: any) => String(c.uid) === String(uid)); },   // 'fz-12'에서 떼어 낸 문자열도 받는다
  // 카드 프로필 (ICON은 원래 ICON 정보 — 특성 · 약력 · 대표 챔피언 — 에 이 카드의 능력치)
  // 판타지 카드 프로필 + 할 일 (주전 · 배치 · 판매)
  show(c: any) {
    if (c.mat) return this.matShow(c);
    const F = this.F(), base = c.icon ? (Packs.pool().icon.find((x: any) => x.id === c.id) || {}) : {}, on = Object.values(F.lineup).includes(c.uid) || F.staff.includes(c.uid);
    const b = (a: any, l: any, p?: any) => `<button data-ipa="${a}" class="${p ? 'pri' : ''}">${l}</button>`;
    const acts = (c.staff ? (F.staff.includes(c.uid) ? b('unstaff', '배치 해제') : b('staff', '스태프로 배치', 1)) : F.lineup[c.role] === c.uid ? '<em>주전</em>' : b('start', `${$.G.ROLE_KO[c.role]} 주전으로`, 1))
      + (c.staff ? '' : (c.lv || 0) < this.MAXLV ? b('up', `${(c.lv || 0) + 1}강 도전`) : '<em>최대 강화</em>')
      + (on ? '' : b('sell', `판매 🪙 ${this.SELL(c).toLocaleString()}`));
    Packs.profile({ ...base, ...this.view(c), traits: c.icon ? base.traits : c.traits }, { attr: this.attrOf(c), base: c.attr, acts, onAct: (a: any) => this.act(this._el, a, c.uid) });
  },
  // 재료 카드: 프로필 대신 짧은 안내 + 판매
  matShow(c: any) {
    const [tk, ref] = Packs.MAT[c.mat] || ['재료', c.ovr];
    $.UI.modal({ title: `강화 재료 · ${tk}`, body: `<div class="fz-matinfo">${Packs.card(c)}<div><p><b>${$.UI.esc(c.name)}</b> <small>${$.UI.esc(c.league)} · ${$.G.ROLE_KO[c.role] || c.role}</small></p>
        <p>강화 재료 전용 카드입니다. 경기에는 나갈 수 없습니다.</p><p>강화 게이지에서 <b>OVR ${ref}</b> 카드로 칩니다 (기준 OVR ${ref} 이상인 강화라면 1장에 34%+).</p></div></div>`,
      actions: [{ label: '닫기' }, { label: `판매 🪙 ${this.SELL(c).toLocaleString()}`, primary: true, onClick: () => this.act(this._el, 'sell', c.uid) }] });
  },
  // 화면용 카드 (Packs.card가 쓰는 모양)
  view(c: any) { return { ...c, ovr: this.cur(c), team: $.App.db.teams.find((x: any) => x.id === c.tm) || { short: c.tm || '', league: c.league }, st: c.st || {}, traits: c.traits || [] }; },
  // ---------- 클론: 경기 엔진이 쓰는 선수 · 코치 객체 ----------
  _cl: {},
  clone(c: any) {
    const id = 'fz-' + c.uid; let p = this._cl[id];
    if (!p) {
      p = this._cl[id] = { id, name: c.name, role: c.role, nation: c.nation, photo: c.photo, birthdate: c.birthdate || '2003-01-01', contractEnd: '2099-11-16', fz: c.uid, card: true, icon: !!c.icon };
    }
    p.attributes = this.attrOf(c);   // 카드 능력치 그대로 (노쇠 · 성장 없음) + 강화
    p.team = this.F().team; p.level = 'first'; p.age = $.Data.ageOn(p.birthdate, $.Clock.today()); p.lv = c.lv || 0;
    const b0 = $.Attributes.ovrFree(c.attr, c.role);   // OVR 상한 없음 (판타지)
    p.ovr = (c.icon || c.rs ? Math.max(c.ovr, b0) : b0) + this.UP[c.lv || 0];   // ICON: 카드 OVR + 전용 특성 보너스(능력치 분류 +n)
    $.Squad.rate(p); p.pa = p.ca;   // 카드는 자라지 않는다 (뽑은 시즌 능력치)
    return p;
  },
  staffClone(c: any) {
    const id = 'fz-' + c.uid;
    if (c.coach) $.Coach.data[id] = { ...c.coach, head: false };
    return (this._cl[id] ||= { id, name: c.name, role: 'COACH', nation: c.nation, photo: c.photo, birthdate: c.birthdate, fz: c.uid, card: true, team: this.F().team });
  },
  _inj: 0,
  inject() {
    if (!this.on() || this._inj || !$.App.db) return; this._inj = 1;
    try {
      const F = this.F(), t = $.App.db.teams.find((x: any) => x.id === F.team); if (!t) return;
      if (!F.init) {   // 처음 한 번: 실제 선수는 정해 둔 팀으로 (2군은 FA). 이적 기록으로 남아 저장 · 불러오기에도 그대로
        F.init = 1;
        t.players.filter((p: any) => !p.fz).forEach((p: any) => $.Contract.moveTo(p.id, 'free'));   // 전원 FA
        (t.cl || []).forEach((p: any) => $.Contract.moveTo(p.id, 'free'));
        $.Squad.apply();
      }
      if (!t._fzStaff) { t._fzStaff = 1; const fr = $.App.db.free; (t.staff || []).filter((s: any) => !s.fz).forEach((s: any) => { if (fr) (fr.staff ||= []).push({ ...s, team: 'free', free: true }); }); }
      t.cl = []; t.academy = [];
      const st = $.App.state.starters = {};
      this.ROLES.forEach((r: any) => { const u = F.lineup[r]; if (u && this.card(u)) (st as Dict)[r] = 'fz-' + u; });
      t.players = this.ROLES.map((r: any) => this.card(F.lineup[r])).filter(Boolean).map((c: any) => this.clone(c));   // 팀 선수는 주전 5명뿐 — 후보는 카드로만 (선수 상태 · 관계 · 숙련도 같은 화면에 안 나온다)
      t.players.sort((a: any, b: any) => ((((st as Dict)[b.role] === b.id) as any) - (((st as Dict)[a.role] === a.id) as any)) || (b.ovr - a.ovr)); $.MOCK.markSubs(t.players);
      t.staff = F.staff.map((u: any) => this.card(u)).filter(Boolean).map((c: any) => this.staffClone(c));
      if (typeof $.Traits !== 'undefined') $.Traits.cache = null;
    } finally { this._inj = 0; }
  },
  // ---------- 경기 보상 (하루가 넘어갈 때) ----------
  // ---------- 순위 보상: 내 팀이 뛴 대회가 끝나면 순위대로 코인 + 강화 보호권 ----------
  //   [코인, 보호권] — 정규 시즌: 1 · 2 · 3~4위 · 상위 절반 · 나머지 / 플레이오프 · 컵 · 국제대회: 우승 · 준우승 · 4강 · 나머지
  PRIZE: {
    regular: [[50000, 2], [35000, 1], [25000, 1], [15000, 0], [8000, 0]],
    playoffs: [[80000, 3], [50000, 2], [30000, 1], [20000, 1], [20000, 1]],
    event: [[40000, 2], [25000, 1], [15000, 0], [10000, 0], [10000, 0]],
    intl: [[150000, 5], [100000, 3], [60000, 2], [30000, 1], [30000, 1]],
    qual: [[30000, 1], [20000, 1], [15000, 0], [10000, 0], [10000, 0]],   // 예선 (플레이-인 · Road to MSI · 월즈 선발전 · Road to EWC): 우승이 아니라 진출 — 보상 팩 없음
  },
  // 우승 보상 팩 (코인 · 보호권에 더해서): 대회 기본 id → 팩. 목록에 없으면 플레이오프류 = 하이라이트 팩 · 정규 / 컵 / KeSPA = 프로 플러스 팩. null = 팩 없음
  CHAMP: { worlds: 'worlds', msi: 'msi', 'first-stand': 'elite-pick', ewc: 'elite-pick', 'lck-po': 'icon-sure', 'lpl-gf': 'icon-sure', 'lec-summerpo': 'icon-sure', 'lcs-summerpo': 'icon-sure', },
  champPack(e: any) { const b = e.base || String(e.id).split(':').pop(); if ($.Season.qual(b)) return null; if (b in this.CHAMP) return this.CHAMP[b]; return e.kind === 'playoffs' ? 'highlight' : e.kind === 'regular' || e.kind === 'event' ? 'plus' : null; },
  prizeOf(kind: any, place: any, n: any) { const T = this.PRIZE[kind] || this.PRIZE.event; return T[place === 1 ? 0 : place === 2 ? 1 : place <= 4 ? 2 : place <= Math.ceil(n / 2) ? 3 : 4]; },
  ranks() {
    const F = this.F(), my = F.team, ev = (F.ev ||= {});
    ($.Schedule.events || []).forEach((e: any) => {
      if (ev[e.id] || e.kind === 'stove' || e.past || e.start < F.since || !$.Season.done(e.id)) return;
      const ms = $.Season.evMatches(e.id); if (!ms.some((m: any) => $.Season.pair(m).includes(my))) return;
      const R = $.Season.ranking(e), place = R.indexOf(my) + 1; if (!place) return;
      const q = $.Season.qual(e.base), [c, pr] = this.prizeOf(q ? 'qual' : e.kind, place, R.length); ev[e.id] = { place, c, pr };
      FzVer.prize(e.id, place, R.length, c, pr); try { typeof $.Act !== 'undefined' && $.Act.gain('prize', c, `대회 상금 · ${place}위`); } catch (x: any) {}
      const gid = place === 1 ? this.champPack(e) : null, gpk = gid && Packs.LIST.find((x: any) => x.id === gid); if (gpk) { (F.gift ||= []).push(gid); ev[e.id].gift = gid; }
      const pl = `${q ? '예선 ' : ''}${place}위`, msg = `${e.label || e.name} ${pl} — 🪙 +${c.toLocaleString()}${pr ? ` · 강화 보호권 +${pr}` : ''}${gpk ? ` · 🎁 ${gpk.name}` : ''}`;
      $.UI.toast(`판타지 순위 보상: ${msg}`, 5000);
      $.Inbox.push({ from: { name: '판타지', role: 'coach' }, subject: `판타지 순위 보상: ${e.label || e.name} ${pl}`, priority: 'normal', link: 'fantasy-club',
        body: `${e.label || e.name}이(가) 끝났습니다. 최종 ${pl} (${R.length}팀).\n\n보상: 🪙 ${c.toLocaleString()}${pr ? `, 강화 보호권 ${pr}장` : ''}${gpk ? `, ${gpk.name} (팩 상점 → 받은 보상 팩에서 열기)` : ''}\n\n강화 보호권: 강화에 실패해도 단계가 내려가지 않습니다 (강화 화면에서 사용).` });
    });
  },
  daily() {
    if (!this.on() || typeof $.Schedule === 'undefined' || !$.Schedule.matches) return;
    try { this.ranks(); } catch (e: any) { console.warn('[fantasy] 순위 보상', e); }
    const F = this.F(), my = F.team; let got = 0, w = 0, l = 0;
    $.Schedule.matches.forEach((m: any) => {
      if ((m.t1 !== my && m.t2 !== my) || F.paid[m.id] || !$.Season.rec(m)) return;
      F.paid[m.id] = 1; const won = $.Season.winner(m) === my; won ? w++ : l++; got += won ? this.WIN : this.LOSS; FzVer.match(m.id, won, won ? this.WIN : this.LOSS);   // 경기마다 서버에 (서버가 경기 자리 · 리그 · 횟수를 확인)
    });
    try { FzEvent.settle(); } catch (e: any) {}
    if (!got) return;
    try { FzEvent.hit('play', w + l); if (w) FzEvent.hit('win', w); } catch (e: any) {}
    F.W += w; F.L += l;   // 코인은 위에서 경기마다 (Wallet.gain)
    try { if (typeof $.Act !== 'undefined') { if (w) $.Act.ev('fz_match', 'win', w, 0, `판타지 경기 · 승리 ${w}`); if (l) $.Act.ev('fz_match', 'loss', l, 0, `판타지 경기 · 패배 ${l}`); $.Act.gain('match', got, `경기 보상 · ${w}승 ${l}패`); } } catch (x: any) {}
    const srvMat = !F.admin, mats = w && !srvMat ? Packs.open({ mat: this.MAT_WIN, n: w }) : []; if (mats.length) this.gain(mats);
    if (w && srvMat) FzDraw.winMats(w);   // 서버 전용: 서버가 재료 카드를 뽑는다 (연결 전이면 모아 두었다가)   // 서버가 재료 카드를 뽑는다 (경기 보상 확인 뒤)
    $.UI.toast(`판타지 보상: ${w ? `승리 ${w}` : ''}${w && l ? ' · ' : ''}${l ? `패배 ${l}` : ''} → 🪙 +${got.toLocaleString()}${mats.length ? ` · 재료 카드 ${mats.map((c: any) => Packs.MAT[c.mat][0]).join(' · ')}` : ''}`, 3500);
  },
  // ---------- 메뉴: 판타지 탭 추가 · 커리어 전용 화면 끄기 ----------
  GONE: { 'roster-challengers': 'fantasy-club', 'roster-academy': 'fantasy-club', 'roster-contracts': 'fantasy-club', 'recruit-search': 'fantasy-shop', 'recruit-fa': 'fantasy-shop', 'recruit-youth': 'fantasy-shop',
    'recruit-teams': 'fantasy-shop', 'recruit-coaches': 'fantasy-shop', 'recruit-retired': 'fantasy-shop', 'recruit-shortlist': 'fantasy-shop', 'recruit-offers': 'fantasy-club', 'career-packs': 'fantasy-shop', 'club-staff': 'fantasy-club', 'club-salary-cap': 'fantasy-club', 'club-finance': 'fantasy-club', 'club-sponsors': 'fantasy-club', 'club-board': 'fantasy-history', 'club-meeting': 'fantasy-history', 'club-history': 'fantasy-history', 'career-ranking': 'fantasy-ranking', 'career-chal': 'career-profile', 'career-reputation': 'career-profile', 'roster-relations': 'roster-condition' },
  // 판타지 메뉴 모양 — 관리자 통계 표도 이걸 그대로 써서 새 탭이 생기면 자동 반영
  navEdit(N: any) {
    N.splice(1, 0, { id: 'event', label: '이벤트', icon: 'gift', tabs: [['daily', '일일보상'], ['trade', '교환'], ['coupon', '쿠폰센터'], ['more', '기간 이벤트']] });   // 홈과 판타지 사이 (2026-12-08)
    N.splice(2, 0, { id: 'fantasy', label: '판타지', icon: 'cards', tabs: [['club', '내 카드'], ['collection', '컬렉션'], ['shop', '팩 상점'], ['online', '온라인 대련'], ['ranking', '랭킹'], ['history', '구단 역사']] });
    const R = N.find((m: any) => m.id === 'roster'); R.tabs = R.tabs.filter((t: any) => t[0] !== 'contracts'); R.tabs.forEach((t: any) => { if (t[3]) t[3] = t[3].filter((g: any) => !['roster-challengers', 'roster-academy', 'roster-relations'].includes(g[0])); });   // 선수 관계 · 팀합 화면도 없음
    const i = N.findIndex((m: any) => m.id === 'recruit'); if (i >= 0) N.splice(i, 1);
    const C = N.find((m: any) => m.id === 'club'); C.tabs = C.tabs.filter((t: any) => !['money', 'staff', 'board', 'meeting'].includes(t[0]));   // 재정 · 스폰서 · 샐러리캡도 없음 (코인만) C.tabs.forEach(t => { if (t[3]) t[3] = t[3].filter(g => g[0] !== 'club-salary-cap'); });
    const ci = N.findIndex((m: any) => m.id === 'club'); if (ci >= 0 && !N[ci].tabs.some((t: any) => t[0] !== 'history')) N.splice(ci, 1);   // 구단 역사만 남으면 구단 메뉴는 빼고 판타지 > 구단 역사로 (2026-12-15)
    const K = N.find((m: any) => m.id === 'career'); K.tabs = K.tabs.filter((t: any) => t[0] !== 'packs' && t[0] !== 'ranking' && t[0] !== 'chal');
    K.tabs.forEach((t: any) => { if (t[3]) t[3] = t[3].filter((g: any) => g[0] !== 'career-reputation'); });   // 평판(감독 구직 수준)은 커리어 전용   // 랭킹은 판타지 > 랭킹 하나만
    return N;
  },
  nav() {
    if (!this.on() || this._nav) return; this._nav = 1;
    $.NAV_ICON.cards = 'M4 7h11v14H4zM9 3h11v14';
    $.NAV_ICON.gift = 'M3 9h18v4H3zM5 13h14v8H5zM12 9v12M12 9c-2-4-6-4-6-1s4 1 6 1c2 0 6 2 6-1s-4-3-6 1';
    this.navEdit($.NAV);
    Object.assign($.NAV_GONE, this.GONE); $.Nav.DEFAULT = 'portal-overview';
  },
  // ---------- 컬렉션: 카드 시즌별 도감 — 한 번이라도 가진 카드는 공개, 아직 못 뽑은 카드는 검은 카드에 ? ----------
  //   새 시즌은 SEASONS에 한 줄 추가: cards()가 그 시즌 카드 목록 (아직 안 나온 시즌은 slots만 — 전부 ?)
  SEASONS: [
    { id: 'live', name: 'LIVE 27', desc: '4대 리그 현역 선수 · 1군과 2군(CL · 아카데미)', cards: () => Packs.pool().live, key: (c: any) => 'l:' + c.id },
    { id: 'icon', name: 'ICON', desc: '각 리그를 빛낸 레전드', cards: () => Packs.pool().icon, key: (c: any) => 'i:' + c.id },
    { id: 'rs27', name: 'RS27', desc: '라이징 스타 27 — 2027 시즌 유망 신인 24명', cards: () => Packs.pool().rs, key: (c: any) => 'RS27:' + c.id },
    { id: 'allpro26', name: 'AP26', desc: 'ALL-PRO 26 — 2026 올해의 선수 · 라인별 3명', slots: 15, soon: 1, bg: 'assets/img/packs/bg-allpro26.webp' },   // 표시 이름은 AP26 (설명에만 ALL-PRO 26 전체 이름) · bg: 카드 · 전광판 뒷배경 (아직 안 씀)
  ],
  colKey(c: any) { return (c.icon ? 'i:' : c.season ? c.season + ':' : 'l:') + c.id; },
  collection(el: any) {
    const F = this.F(); F.seen ||= {}; F.cards.forEach((c: any) => { if (!c.mat && !c.staff) F.seen[this.colKey(c)] = 1; });   // 팔거나 강화 재료로 써도 도감에는 남는다
    const sel = this.SEASONS.find((x: any) => x.id === this._col) || this.SEASONS[0];
    const unk = (lb: any = '') => `<div class="pk-card xs fz-unk"><b>?</b>${lb ? `<small>${lb}</small>` : ''}</div>`;
    const stat = (S: any) => { const L = S.cards ? S.cards() : []; const n = L.filter((c: any) => F.seen[S.key(c)]).length; return [n, L.length || S.slots || 0]; };
    const grid = (L: any) => `<div class="pk-grid fz-colg">${L.map((c: any) => F.seen[sel.key(c)] ? Packs.card(c, 'xs') : unk()).join('')}</div>`;
    let body: any;
    if (sel.soon) body = `<p class="fz-colsoon">공개 예정 — 시즌이 열리면 여기에 카드가 채워집니다.</p>${sel.id === 'allpro26' && typeof $.Vote !== 'undefined' && $.Vote.on() && $.Vote.open() ? `<div class="fz-vote">${$.Vote.sample()}<div><b>AP26 선수는 투표로 정합니다</b><p>라인별 1~3명을 골라 주세요. 투표하면 출시 때 AP26 카드 1장을 무작위로 드립니다.</p><button class="btn-primary" data-vote>투표하러 가기</button></div></div>` : ''}<div class="pk-grid fz-colg">${Array.from({ length: sel.slots }, (_: any, i: any) => unk(['TOP', 'JGL', 'MID', 'BOT', 'SUP'][i % 5])).join('')}</div>`;
    else { const L = sel.cards().slice().sort((a: any, b: any) => b.ovr - a.ovr || (a.name < b.name ? -1 : 1));
      body = Packs.LGS.map((lg: any) => { const M = L.filter((c: any) => c.league === lg); if (!M.length) return ''; const n = M.filter((c: any) => F.seen[sel.key(c)]).length;
        const M2 = M.filter((c: any) => c.cl);
        return `<div class="fz-collg"><div class="fz-colh">${Packs.lgLogo(lg, 'big')}<b>${lg}</b><small>${n} / ${M.length}</small></div>${M2.length ? `<h4 class="fz-colsub">1군</h4>${grid(M.filter((c: any) => !c.cl))}<h4 class="fz-colsub">2군 · 아카데미</h4>${grid(M2)}` : grid(M)}</div>`; }).join(''); }
    const [n, N] = stat(sel);
    el.innerHTML = `<div class="cr-page pk-page">
      <div class="card pk-head"><div><h2>컬렉션 <small>판타지</small></h2><p>한 번이라도 뽑은 카드가 시즌별로 채워집니다. 판매하거나 강화 재료로 써도 기록은 남아요. 아직 못 뽑은 카드는 <b>?</b>로 보입니다.</p></div></div>
      <div class="fz-coltabs">${this.SEASONS.map((S: any) => { const [a, b] = stat(S); return `<button data-col="${S.id}" class="${S.id === sel.id ? 'on' : ''}"><b>${S.name}</b><small>${S.soon ? '공개 예정' : `${a} / ${b}`}</small></button>`; }).join('')}</div>
      <div class="card"><div class="card-head"><h3>${sel.name} <small>${sel.desc}</small></h3></div>
        ${sel.soon ? '' : `<div class="fz-colbar"><i style="width:${N ? n / N * 100 : 0}%"></i><span>${n} / ${N} · ${N ? Math.floor(n / N * 100) : 0}%</span></div>`}
        ${body}</div></div>`;
    el.onclick = (e: any) => { if (e.target.closest('[data-vote]')) return $.Vote.show(); const t = e.target.closest('[data-col]'); if (t) { this._col = t.dataset.col; this.collection(el); } };
  },
  // ---------- 내 카드 화면 ----------
  club(el: any) {
    const F = this.F(), t = $.App.db.teams.find((x: any) => x.id === F.team), mine = F.cards.filter((c: any) => !c.staff && !c.mat).sort((a: any, b: any) => this.cur(b) - this.cur(a)), staff = F.cards.filter((c: any) => c.staff).sort((a: any, b: any) => b.ovr - a.ovr), mats = F.cards.filter((c: any) => c.mat).sort((a: any, b: any) => b.ovr - a.ovr || b.uid - a.uid);
    const used = (u: any) => Object.values(F.lineup).includes(u) || F.staff.includes(u);
    const slot = (r: any) => { const c = this.card(F.lineup[r]); return `<div class="fc-slot">${c ? `<div data-uid="${c.uid}">${Packs.card(this.view(c), 'sm')}</div>` : `<div class="fz-ph">${$.G.pos(r)}<span>${$.G.ROLE_KO[r]}</span><small>빈 자리</small></div>`}<b>${$.G.ROLE_KO[r]}</b></div>`; };
    const avg = this.avg(this.ROLES.map((r: any) => this.card(F.lineup[r])).filter(Boolean).map((c: any) => ({ ovr: this.cur(c) })));
    el.innerHTML = `<div class="cr-page fc-page">
      <div class="card fc-head">${$.G.team(t, 'fz-tlogo')}<div><h2>${$.UI.esc(t.name)} <small>판타지</small></h2><p>${F.W}승 ${F.L}패 · 카드 ${mine.length}장 · 스태프 ${staff.length}장 · 주전 평균 OVR <b>${avg.toFixed(1)}</b></p></div>
        <div class="pk-coins">${F.admin ? '<b class="fz-adm">관리자</b> 🪙 ∞ <small>🛡 ∞</small>' : `🪙 ${F.coins.toLocaleString()} <small>🛡 ${F.prot || 0}</small>`}</div><a class="btn-primary" href="#fantasy-shop">팩 상점</a></div>
      <div class="card"><div class="card-head"><h3>주전 라인업 <small>카드를 누르면 카드 프로필 · 주전 지정 · 판매</small></h3><button class="btn-primary sm" data-best title="선수 · 코치를 기준을 골라 자동으로 구성합니다">최적 팀 자동 구성</button></div>
        <div class="fc-line">${this.ROLES.map(slot).join('')}<div class="fz-sep"></div>${[0, 1, 2].map((i: any) => { const c = this.card(F.staff[i]); return `<div class="fc-slot">${c ? `<div data-uid="${c.uid}">${Packs.card(this.view(c), 'sm')}</div>` : `<div class="fz-ph"><b>COACH</b><small>빈 자리</small></div>`}<b>코치 ${i + 1}</b></div>`; }).join('')}</div></div>
      <div class="card"><div class="card-head"><h3>🎮 선수 카드 <small>${mine.length}장</small></h3><button class="btn-ghost sm" data-bulk>일괄 판매</button></div><div class="pk-grid fc-grid">${mine.map((c: any) => `<div data-uid="${c.uid}" class="${used(c.uid) ? 'fc-on' : ''}">${Packs.card(this.view(c), 'sm')}</div>`).join('')}</div></div>
      <div class="card"><div class="card-head"><h3>🧑‍🏫 코치 카드 <small>${staff.length}장 · 최대 3명 배치 · 배치한 코치의 육성 능력치가 강화 성공 확률을 올립니다: 지금 ×${this.coachMul().toFixed(2)}</small></h3><button class="btn-ghost sm" data-bulk="co">일괄 판매</button></div><div class="pk-grid fc-grid">${staff.map((c: any) => `<div data-uid="${c.uid}" class="${used(c.uid) ? 'fc-on' : ''}">${Packs.card(this.view(c), 'sm')}</div>`).join('') || '<p class="pk-note">스태프 팩에서 코치 카드를 뽑을 수 있습니다.</p>'}</div></div>
      <div class="card"><div class="card-head"><h3>재료 카드 <small>${mats.length}장 · 강화 전용 (경기 출전 불가) · ${Object.entries(Packs.MAT).map(([k, [n]]: any) => `${n} ${mats.filter((c: any) => c.mat === k).length}`).join(' · ')}</small></h3><button class="btn-ghost sm" data-bulk="mat">일괄 판매</button></div><div class="pk-grid fc-grid">${mats.map((c: any) => `<div data-uid="${c.uid}">${Packs.card(c, 'sm')}</div>`).join('') || '<p class="pk-note">팩 상점의 재료 팩 · 경기 승리로 얻습니다. 강화할 때 재료로 쓰세요.</p>'}</div></div>
    </div>`;
    this._el = el;
    // 선수 · 코치 · 재료 카드 묶음 접기 (제목 줄 누르기) — 접은 상태는 이 기기에 기억
    { let FO: Dict = {}; try { FO = JSON.parse(localStorage.getItem('lm27.fzFold') || '{}'); } catch (e: any) {}
      el.querySelectorAll('.card').forEach((cd: any) => { const h = cd.querySelector(':scope > .card-head h3'); const m = h && /(선수|코치|재료) 카드/.exec(h.textContent); if (!m) return;
        const k = m[1]; cd.classList.add('fz-fold'); cd.classList.toggle('folded', !!FO[k]);
        cd.querySelector(':scope > .card-head').addEventListener('click', (ev: any) => { if (ev.target.closest('button,a,select')) return; ev.stopPropagation(); const f = cd.classList.toggle('folded'); FO[k] = f ? 1 : 0; try { localStorage.setItem('lm27.fzFold', JSON.stringify(FO)); } catch (e: any) {} }); }); }
    el.onclick = (e: any) => { if (e.target.closest('[data-best]')) return this.bestTeam(el); { const bk = e.target.closest('[data-bulk]'); if (bk) return this.bulkSell(bk.dataset.bulk || 'pl'); } const u = e.target.closest('[data-uid]'); if (u) { const c = this.card(+u.dataset.uid); if (c) this.show(c); } };   // 카드를 누르면 프로필 · 주전 지정 · 배치 · 판매
  },
  // ---------- 일괄 판매 ----------
  //   조건(OVR 이하 · 중복만 · 재료 포함)으로 고른 뒤, 미리보기에서 카드를 눌러 빼거나 넣고 한 번에 판다
  //   주전 · 배치한 코치 카드는 언제나 제외. ICON · 강화한 카드는 켜야만 들어간다
  BULK_KEY: 'lm27.fzBulk',
  //   kind: 'pl' 선수 (기존 그대로) · 'co' 코치 카드 · 'mat' 재료 카드
  bulkSell(kind: any = 'pl') {
    const F = this.F(), KEY = kind === 'pl' ? this.BULK_KEY : this.BULK_KEY + '.' + kind; let o: Dict = {}; try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e: any) {}
    o = { max: 79, dup: false, mat: false, icon: false, lv: false, ...o };
    const off = new Set(), used = (u: any) => Object.values(F.lineup).includes(u) || F.staff.includes(u);
    const pick = () => {
      if (kind === 'mat') return F.cards.filter((c: any) => c.mat);
      if (kind === 'co') {
        const best: Dict = {};
        if (o.dup) F.cards.filter((c: any) => c.staff).forEach((c: any) => { const b = best[c.id]; if (!b || (used(c.uid) && !used(b.uid)) || (used(c.uid) === used(b.uid) && this.cur(c) > this.cur(b))) best[c.id] = c; });
        return F.cards.filter((c: any) => c.staff && !used(c.uid) && (!o.dup || best[c.id].uid !== c.uid) && (o.max >= 999 || this.cur(c) <= o.max)).sort((a: any, b: any) => this.cur(b) - this.cur(a));
      }
      const L = F.cards.filter((c: any) => !c.staff && !used(c.uid) && (c.mat ? o.mat : (o.icon || !c.icon) && (o.lv || !c.lv)));
      const best: Dict = {};   // 중복만: 같은 선수는 가장 좋은 카드 1장 남김 (주전으로 쓰는 카드가 있으면 그 카드)
      if (o.dup) F.cards.filter((c: any) => !c.staff && !c.mat).forEach((c: any) => { const b = best[c.id]; if (!b || (used(c.uid) && !used(b.uid)) || (used(c.uid) === used(b.uid) && this.cur(c) > this.cur(b))) best[c.id] = c; });
      const out = L.filter((c: any) => c.mat || ((!o.dup || best[c.id].uid !== c.uid) && (o.max >= 999 || this.cur(c) <= o.max)));
      return out.sort((a: any, b: any) => ((!!a.mat as any) - (!!b.mat as any)) || this.cur(b) - this.cur(a));
    };
    const back = $.UI.modal({ title: kind === 'co' ? '코치 카드 일괄 판매' : kind === 'mat' ? '재료 카드 일괄 판매' : '일괄 판매', body: '<div class="bk-sell"></div>', actions: [{ label: '취소' }, { label: '판매', primary: true, onClick: () => {
      const L = pick().filter((c: any) => !off.has(c.uid)); if (!L.length) { $.UI.toast('팔 카드가 없습니다'); return false; }
      const sum = L.reduce((a: any, c: any) => a + this.SELL(c), 0), ids = new Set(L.map((c: any) => c.uid));
      if (this.srvNo()) return false;
      if (FzVer.on() && !F.admin) { FzVer.sell(L, (add: any) => { F.cards = F.cards.filter((c: any) => !ids.has(c.uid)); ids.forEach((u: any) => delete this._cl['fz-' + u]); $.UI.toast(`카드 ${L.length}장 판매 · 🪙 +${Number(add).toLocaleString()}`, 4000); $.Squad.apply(); if (this._el && this._el.isConnected) this.club(this._el); }); return; }   // 서버가 판매가를 계산
      F.cards = F.cards.filter((c: any) => !ids.has(c.uid)); Wallet.gain(sum, 'sell', `${L.length}|${Math.min(...(ids as any))}|${Math.max(...(ids as any))}|${sum}`); try { typeof $.Act !== 'undefined' && $.Act.gain('sell', sum, `카드 ${L.length}장 판매`); } catch (x: any) {} ids.forEach((u: any) => delete this._cl['fz-' + u]);
      try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e: any) {}
      $.UI.toast(`카드 ${L.length}장 판매 · 🪙 +${sum.toLocaleString()}`, 4000);
      $.Squad.apply(); if (this._el && this._el.isConnected) this.club(this._el);
    } }] });
    back.querySelector('.modal').classList.add('bk-modal');
    const box = back.querySelector('.bk-sell'), btn = back.querySelector('.modal-foot .btn-primary');
    const draw = () => {
      const L = pick(), on = L.filter((c: any) => !off.has(c.uid)), sum = on.reduce((a: any, c: any) => a + this.SELL(c), 0);
      box.innerHTML = `${kind === 'mat' ? '' : `<div class="bk-f">
          <label class="bk-ovr">OVR <b>${o.max >= 999 ? '전부' : o.max + ' 이하'}</b><input type="range" min="60" max="100" step="1" value="${Math.min(100, o.max >= 999 ? 100 : o.max)}" data-k="max"></label>
          <label><input type="checkbox" data-k="dup" ${o.dup ? 'checked' : ''}> 중복만 (같은 ${kind === "co" ? "코치" : "선수"}는 가장 좋은 1장 남김)</label>
${kind === 'pl' ? `
          <label><input type="checkbox" data-k="mat" ${o.mat ? 'checked' : ''}> 재료 카드 포함</label>
          <label><input type="checkbox" data-k="lv" ${o.lv ? 'checked' : ''}> 강화한 카드 포함</label>
          <label><input type="checkbox" data-k="icon" ${o.icon ? 'checked' : ''}> ICON 포함</label>` : ''}
        </div>`}
        <p class="bk-sum">선택 <b>${on.length}장</b> · 받는 코인 <b>🪙 ${sum.toLocaleString()}</b>${off.size ? ` <small>(${L.length - on.length}장 뺌)</small>` : ''}<small> · 주전 · 배치한 코치는 팔지 않습니다 · 카드를 눌러 빼거나 다시 넣기</small></p>
        <div class="pk-grid fc-grid bk-grid">${L.map((c: any) => `<div data-u="${c.uid}" class="${off.has(c.uid) ? 'bk-off' : 'fc-sel'}">${Packs.card(this.view(c), 'xs')}<span class="bk-pr">🪙 ${this.SELL(c).toLocaleString()}</span></div>`).join('') || '<p class="pk-note">조건에 맞는 카드가 없습니다.</p>'}</div>`;
      btn.textContent = on.length ? `${on.length}장 판매 · 🪙 ${sum.toLocaleString()}` : '판매'; btn.disabled = !on.length;
      box.querySelectorAll('input[data-k]').forEach((i: any) => {
        const val = () => i.type === 'checkbox' ? i.checked : (+i.value >= 100 ? 999 : +i.value);
        if (i.type === 'range') i.oninput = () => { i.previousElementSibling.textContent = +i.value >= 100 ? '전부' : i.value + ' 이하'; };   // 끄는 동안은 글자만, 놓으면 다시 고른다
        i.onchange = () => { o[i.dataset.k] = val(); off.clear(); draw(); };
      });
      box.querySelectorAll('[data-u]').forEach((d: any) => { d.onclick = () => { const u = +d.dataset.u; off.has(u) ? off.delete(u) : off.add(u); draw(); }; });
    };
    draw();
  },
  act(el: any, a: any, uid: any) {
    const F = this.F(), c = this.card(uid); if (!c) return;
    if (a === 'view') return this.show(c);
    if (a === 'up') { document.querySelectorAll('.ip-stage').forEach((x: any) => x.remove()); return this.upgrade(uid); }
    if (a === 'start') F.lineup[c.role] = uid;
    if (a === 'staff') { if (F.staff.length >= 3) return $.UI.toast('스태프는 3명까지 배치할 수 있습니다. 먼저 한 명을 해제하세요'); F.staff.push(uid); }
    if (a === 'unstaff') F.staff = F.staff.filter((x: any) => x !== uid);
    if (a === 'sell' && !c._srv && this.srvNo()) return;
    if (a === 'sell' && FzVer.on() && !F.admin && !c._srv) return FzVer.sell([c], () => { c._srv = 1; this.act(el, a, uid); });   // 서버가 판매가를 계산한 뒤
    if (a === 'sell') { F.cards = F.cards.filter((x: any) => x.uid !== uid); if (!c._srv) Wallet.gain(this.SELL(c), 'sell', `1|${c.uid}|${c.uid}|${this.SELL(c)}`); try { typeof $.Act !== 'undefined' && $.Act.gain('sell', this.SELL(c), `${c.name} 카드 판매`); } catch (x: any) {} delete this._cl['fz-' + uid]; $.UI.toast(`${c.name} 카드 판매 · 🪙 +${this.SELL(c).toLocaleString()}`); }
    if (a === 'start') $.UI.toast(`${c.name} → ${$.G.ROLE_KO[c.role]} 주전`);
    $.Squad.apply(); if (el && el.isConnected && $.Router.current() === 'fantasy-club') this.club(el); else if (typeof $.Nav !== 'undefined') $.Router.go($.Router.current());
  },
  // 최적 팀 자동 구성 (2026-12-15): 누르면 바로 바꾸지 않고 기준을 고른다 — 선수(OVR 기준) · 코치(특성)
  bestTeam(el: any) {
    const F = this.F(), staff = F.cards.filter((c: any) => c.staff), TR: Dict = {};
    const seenT: Dict = {}; staff.forEach((c: any) => (c.traits || []).forEach((t: any) => { (seenT[t] ||= new Set()).add(c.id); }));
    Object.entries(seenT).forEach(([t, S]: any) => { TR[t] = S.size; });
    const trDesc = (n: any) => { try { const x = Object.values($.Coach.TRAITS).find((t: any) => t[0] === n); return x ? (x as Dict)[1] || '' : ''; } catch (e: any) { return ''; } };
    const P = [['cur', '현재 OVR (강화 포함)', '라인마다 강화까지 더한 지금 OVR이 가장 높은 카드'], ['base', '기본 OVR (강화 전)', '강화 전 카드 OVR이 가장 높은 카드 — 같으면 현재 OVR'], ['lv', '강화 단계', '강화를 가장 많이 한 카드 — 같으면 현재 OVR'], ['keep', '선수는 그대로', '선수 라인업은 바꾸지 않음']];
    const C = [['ovr', '코치 OVR 순', '특성과 상관없이 OVR이 높은 코치 3명'], ...Object.keys(TR).sort((a: any, b: any) => TR[b] - TR[a] || a.localeCompare(b)).map((t: any) => ['t:' + t, `✦ ${t}`, `${trDesc(t) ? trDesc(t) + ' · ' : ''}이 특성 코치 ${TR[t]}명 중 OVR 높은 순`]), ['keep', '코치는 그대로', '코치 배치는 바꾸지 않음']];
    const f1 = (x: any) => x ? x.toFixed(1) : '-';
    const ovrOf = (nm: any, v: any) => { const o = this.bestOvr(this.bestPick(nm === 'btp' ? v : 'keep', nm === 'btc' ? v : 'keep')); return nm === 'btp' ? `주전 평균 OVR ${f1(o.pl)}` : `코치 평균 OVR ${f1(o.co)}`; };
    const opt = (nm: any, L: any, on: any) => L.map(([v, l, d]: any) => `<label class="bt-opt"><input type="radio" name="${nm}" value="${$.UI.esc(v)}"${v === on ? ' checked' : ''}><span><b>${$.UI.esc(l)} <em class="bt-ovr">${ovrOf(nm, v)}</em></b><small>${$.UI.esc(d)}</small></span></label>`).join('');
    const back = $.UI.modal({ title: '최적 팀 자동 구성', body: `<div class="bt-set"><p class="bt-sum"></p><h4>선수 — 어떤 기준으로 고를까요?</h4><div class="bt-list">${opt('btp', P, 'cur')}</div>
      <h4>코치 — 어떤 특성으로 3명을 고를까요?</h4>${staff.length ? `<div class="bt-list bt-co">${opt('btc', C, 'ovr')}</div><p class="pk-note">특성을 고르면 그 특성을 가진 코치를 OVR 높은 순으로 넣고, 3명이 안 되면 남은 자리는 다른 코치 중 OVR 높은 순으로 채워요.</p>` : '<p class="pk-note">가진 코치 카드가 없어요.</p>'}</div>`,
      actions: [{ label: '취소' }, { label: '구성하기', primary: true, onClick: () => { const b = [...(document.querySelectorAll('.modal-back .bt-set') as any)].pop(); const v = (n: any) => (b.querySelector(`input[name="${n}"]:checked`) || {}).value; this.bestApply(el, v('btp') || 'cur', v('btc') || 'keep'); } }] });
    // 고른 기준으로 구성하면 몇 OVR이 되는지 (지금 → 구성 후)
    const bx = back.querySelector('.bt-set'), sum = bx.querySelector('.bt-sum');
    const upd = () => { const v = (n: any) => (bx.querySelector(`input[name="${n}"]:checked`) || {}).value || 'keep', now = this.bestOvr({ lineup: F.lineup, staff: F.staff }), o = this.bestOvr(this.bestPick(v('btp'), v('btc'))), d = (a: any, b: any) => { const x = b - a; return Math.abs(x) < .05 ? '' : ` <i class="${x > 0 ? 'up' : 'dn'}">${x > 0 ? '+' : ''}${x.toFixed(1)}</i>`; };
      sum.innerHTML = `구성 후 — 주전 평균 OVR <b>${f1(o.pl)}</b>${d(now.pl, o.pl)}${staff.length ? ` · 코치 평균 OVR <b>${f1(o.co)}</b>${d(now.co, o.co)}` : ''} <small>(지금 ${f1(now.pl)}${staff.length ? ` · ${f1(now.co)}` : ''})</small>`; };
    bx.addEventListener('change', upd); upd();
  },
  // 고르기만 (적용 X): 선수 기준 pm → 라인업, 코치 기준 cm → 스태프 3명. 미리보기 OVR과 실제 적용이 같은 결과를 쓴다
  bestPick(pm: any, cm: any) {
    const F = this.F(), lineup: Dict = { ...F.lineup }; let staff = F.staff.slice(), trN = 0;
    if (pm !== 'keep') {
      const key = pm === 'base' ? (a: any, b: any) => (b.ovr - a.ovr) || (this.cur(b) - this.cur(a)) : pm === 'lv' ? (a: any, b: any) => ((b.lv || 0) - (a.lv || 0)) || (this.cur(b) - this.cur(a)) : (a: any, b: any) => this.cur(b) - this.cur(a) || b.ovr - a.ovr;
      this.ROLES.forEach((r: any) => { const b = F.cards.filter((c: any) => !c.staff && !c.mat && c.role === r).sort(key)[0]; if (b) lineup[r] = b.uid; });
    }
    if (cm !== 'keep') {
      const all = F.cards.filter((c: any) => c.staff).sort((a: any, b: any) => b.ovr - a.ovr), seen = new Set(), st: any[] = [];
      const add = (c: any) => { if (st.length < 3 && !seen.has(c.id)) { seen.add(c.id); st.push(c.uid); return true; } return false; };
      if (cm.startsWith('t:')) { const t = cm.slice(2); all.filter((c: any) => (c.traits || []).includes(t)).forEach((c: any) => { if (add(c)) trN++; }); }
      all.forEach(add); staff = st;
    }
    return { lineup, staff, trN };
  },
  // 미리보기: 주전 5명 평균 OVR(강화 포함) · 코치 3명 평균 OVR
  bestOvr(pk: any) {
    const avg = (L: any) => L.length ? L.reduce((a: any, b: any) => a + b, 0) / L.length : 0;
    const pl = this.ROLES.map((r: any) => this.card(pk.lineup[r])).filter(Boolean).map((c: any) => this.cur(c)), co = pk.staff.map((u: any) => this.card(u)).filter(Boolean).map((c: any) => c.ovr || 0);
    return { pl: avg(pl), plN: pl.length, co: avg(co), coN: co.length };
  },
  bestApply(el: any, pm: any, cm: any) {
    const F = this.F(), pk = this.bestPick(pm, cm), trN = pk.trN; let ch = 0;
    if (pm !== 'keep') this.ROLES.forEach((r: any) => { if (pk.lineup[r] != null && F.lineup[r] !== pk.lineup[r]) { F.lineup[r] = pk.lineup[r]; ch++; } });
    if (cm !== 'keep') { const st = pk.staff; if (st.join() !== F.staff.join()) { if (st.some((u: any) => !F.staff.includes(u)) || st.length !== F.staff.length) ch++; F.staff = st; } }
    $.UI.toast(ch ? `팀을 구성했어요${cm.startsWith('t:') ? ` — '${cm.slice(2)}' 코치 ${trN}명${trN < 3 ? ' + OVR 순 채움' : ''}` : ''}` : '이미 그 기준의 최적 팀이에요');
    $.Squad.apply(); if (typeof Fantasy.saveSoon === 'function') Fantasy.saveSoon();
    if (el && el.isConnected) this.club(el);
  },

  // ---------- 선수단 화면(판타지): 후보 · 코치는 카드로 ----------
  bench() {
    const F = this.F(), on = (u: any) => Object.values(F.lineup).includes(u), pl = F.cards.filter((c: any) => !c.staff && !c.mat && !on(c.uid)).sort((a: any, b: any) => this.cur(b) - this.cur(a));
    const st = F.staff.map((u: any) => this.card(u)).filter(Boolean), cd = (c: any) => `<div data-uid="${c.uid}">${Packs.card(this.view(c), 'sm')}</div>`;
    return `<div class="panel fz-bench" onclick="const u=event.target.closest('[data-uid]');if(u){const c=Fantasy.card(+u.dataset.uid);if(c)Fantasy.show(c)}">
        <div class="panel-title">코칭스태프 <small>${st.length}/3</small></div><div class="pk-grid fc-grid">${st.map(cd).join('') || '<p class="pk-note">배치된 코치가 없습니다.</p>'}</div>
        <div class="panel-title">후보 카드 <small>${pl.length}장 · 누르면 주전 지정 · 강화 · 판매</small></div><div class="pk-grid fc-grid">${pl.map(cd).join('') || '<p class="pk-note">후보 카드가 없습니다.</p>'}</div>
      </div>`;
  },
  // ---------- 강화 화면 ----------
  SKIP_KEY: 'lm27.fzUgSkip', SORT_KEY: 'lm27.fzUgSort', WARN_KEY: 'lm27.fzUgNoWarn',
  // 재료로 갈면 아까운 카드: ICON · 강화된 카드 · OVR 80 이상
  precious(x: any) { return !!(x && !x.mat && (x.icon || x.lv || (x.ovr || 0) >= 80)); },
  // 강화 전후 능력치 차이 (이름 · 전 · 후 · 차이), 많이 바뀐 순
  attrDiff(A0: any, A1: any) {
    const lab = this._lab ||= Object.assign({}, ...Object.values($.Attributes.groups).map((g: any) => g.keys), ...Object.values($.Attributes.role));
    const out: any[] = [];
    ['physical', 'macro', 'mental', 'role'].forEach((g: any) => Object.keys({ ...(A0[g] || {}), ...(A1[g] || {}) }).forEach((k: any) => {
      const a = (A0[g] || {})[k] || 0, b = (A1[g] || {})[k] || 0; if (Math.abs(b - a) >= .05) out.push({ n: lab[k] || k, a, b, d: b - a });
    }));
    return out.sort((x: any, y: any) => Math.abs(y.d) - Math.abs(x.d));
  },
  f1(v: any) { return (Math.round(v * 10) / 10).toFixed(1); },
  rowsHtml(L: any) {
    const sg = (v: any) => (v > 0 ? '+' : '') + this.f1(v);
    return `<div class="ua-row ovr" style="--i:0"><span>OVR</span><b>${L.o0}</b><em>→</em><b>${L.o1}</b><small class="${L.o1 > L.o0 ? 'up' : L.o1 < L.o0 ? 'dn' : ''}">${L.o1 === L.o0 ? '±0' : (L.o1 > L.o0 ? '+' : '') + (L.o1 - L.o0)}</small></div>`
      + (L.rows.length ? L.rows.map((r: any, i: any) => `<div class="ua-row" style="--i:${i + 1}"><span>${r.n}</span><b>${this.f1(r.a)}</b><em>→</em><b>${this.f1(r.b)}</b><small class="${r.d > 0 ? 'up' : 'dn'}">${sg(r.d)}</small></div>`).join('') : '<p class="ua-none">능력치 변화 없음</p>');
  },
  // 결과 요약 (강화 창 오른쪽): OVR 변화 + 많이 바뀐 능력치
  lastHtml(L: any) {
    const t = L.res === 'ok' ? `성공 · ${L.lv}강` : L.res === 'kept' ? `실패 · 보호권으로 ${L.lv}강 유지` : `실패 · ${L.lv0}강 → ${L.lv}강`;
    return `<div class="ug-last ${L.res}"><b>${t}</b> <span>OVR ${L.o0} → ${L.o1}</span>${L.rows.length ? `<div>${L.rows.slice(0, 8).map((r: any) => `<i class="${r.d > 0 ? 'up' : 'dn'}">${r.n} ${r.d > 0 ? '+' : ''}${this.f1(r.d)}</i>`).join('')}${L.rows.length > 8 ? `<i>외 ${L.rows.length - 8}개</i>` : ''}</div>` : ''}</div>`;
  },
  // 강화 연출: 재료가 빨려 들어감 → 충전 → 결과(성공 빛 · 실패 균열 · 보호막) → 오른 능력치. 건너뛰기 가능
  ugPlay(ov: any, d: any, sfx: any, done: any) {
    const L = d.last, el = document.createElement('div'), T: any[] = [], at = (ms: any, f: any) => T.push(setTimeout(f, ms)), n = d.mats.length;
    el.className = 'ug-anim';
    el.innerHTML = `<div class="ua-sky"></div><div class="ua-core"><i class="ua-ring"></i><i class="ua-ring r2"></i><i class="ua-rays"></i>
        <div class="ua-card">${d.pre}</div>${d.mats.map((h: any, i: any) => `<div class="ua-mat" style="--a:${Math.round(i * 360 / n + (n === 2 ? 0 : -90))}deg;--d:${i * .12}s">${h}</div>`).join('')}
        ${Array.from({ length: 14 }, (_: any, i: any) => `<i class="ua-spark" style="--a:${i * 360 / 14}deg;--l:${90 + (i % 3) * 40}px"></i>`).join('')}</div>
      <p class="ua-cap">${L.nx}강 도전</p><div class="ua-out"></div><button class="ua-skip">건너뛰기 ▶▶</button>`;
    ov.appendChild(el);
    const card = el.querySelector('.ua-card'), cap = el.querySelector('.ua-cap'), out = el.querySelector('.ua-out'), btn = el.querySelector('.ua-skip');
    let shown = false, ended = false;
    const reveal = () => {
      if (shown) return; shown = true;
      el.classList.add('reveal', L.res); card!.innerHTML = d.post + (L.res === 'no' ? '<i class="ug-boom"></i>' : '');
      cap!.textContent = L.res === 'ok' ? `강화 성공! ${L.lv}강` : L.res === 'kept' ? `실패 · 보호권으로 ${L.lv}강 유지` : `강화 실패 · ${L.lv}강`;
      sfx();
    };
    const stats = () => { reveal(); if (ended) return; ended = true; out!.innerHTML = this.rowsHtml(L); el.classList.add('done'); btn!.textContent = '확인'; };
    const close = () => { T.forEach(clearTimeout); el.remove(); done(); };
    el.onclick = (e: any) => { e.stopPropagation(); if (e.target.closest('.ua-skip')) { if (ended) close(); else { T.forEach(clearTimeout); el.classList.add('fast'); stats(); } } };
    at(60, () => el.classList.add('feed'));
    at(950, () => { el.classList.add('charge'); cap!.textContent = '강화 중…'; PackFX.sfx('shake'); });
    at(2400, reveal);
    at(3000, stats);
  },
  upgrade(uid: any) {
    const F = this.F(), c = this.card(uid); if (!c || c.staff) return;
    const used = (u: any) => Object.values(F.lineup).includes(u) || F.staff.includes(u);
    const ov = document.createElement('div'); ov.className = 'ug-stage'; document.body.appendChild(ov);
    let sel: any[] = [], busy = 0, res: any = null, guard = false, last: any = null, skip = false;
    let warn: any = null, noWarn = false;
    try { skip = !!$.Store.get(this.SKIP_KEY); noWarn = !!$.Store.get(this.WARN_KEY); } catch (e: any) {}
    // 재료 정렬 (기억함). ICON도 똑같이 정렬 — 대신 아까운 카드를 갈 때 경고
    const SORTS = [['cheap', '싼 재료 먼저'], ['fill', '게이지 많이 차는 순'], ['ovrD', 'OVR 높은 순'], ['ovrA', 'OVR 낮은 순'], ['role', '같은 포지션 먼저'], ['new', '최근 얻은 순']];
    let sort = 'cheap'; try { const v = $.Store.get(this.SORT_KEY); if (SORTS.some((x: any) => x[0] === v)) sort = v; } catch (e: any) {}
    const cmp = (a: any, b: any) => (({
      cheap: () => this.cur(a) - this.cur(b), fill: () => this.fill(b, c) - this.fill(a, c) || this.cur(a) - this.cur(b), ovrD: () => this.cur(b) - this.cur(a), ovrA: () => this.cur(a) - this.cur(b),
      role: () => ((b.role === c.role) as any) - ((a.role === c.role) as any) || this.cur(a) - this.cur(b), new: () => b.uid - a.uid }) as Dict)[sort]();
    const draw = () => {
      // 다시 그려도 보던 자리 그대로 (예전에는 재료를 누를 때마다 맨 위로 튀었다 — 베타 제보)
      const box0 = ov.querySelector('.ug-box'), y0 = box0 ? box0.scrollTop : 0, py0 = ov.scrollTop;
      const lv = c.lv || 0, nx = lv + 1, g = this.gauge(c, sel.map((u: any) => this.card(u))), p = this.chance(c, sel);
      const pool = F.cards.filter((x: any) => x.uid !== uid && !x.staff && !used(x.uid)).sort(cmp);
      ov.innerHTML = `<div class="ug-box">
        <div class="ug-top"><h3>카드 강화</h3><button class="ug-x" data-u="close">닫기</button></div>
        <div class="ug-main">
          <div class="ug-card${res ? ' ' + res : ''}">${Packs.card(this.view(c), 'in')}${res === 'no' ? '<i class="ug-boom"></i>' : ''}${res ? `<b class="ug-res">${res === 'ok' ? `성공! ${c.lv}강` : res === 'kept' ? `실패 · 보호권으로 ${c.lv || 0}강 유지` : `강화 실패 → ${c.lv || 0}강`}</b>` : ''}</div>
          <div class="ug-info">${res && last ? this.lastHtml(last) : ''}${lv >= this.MAXLV ? '<p class="ug-big">최대 강화 (10강)</p>' : `
            <p class="ug-big">${lv}강 → <b>${nx}강</b></p>
            <p>OVR <b>${this.cur(c)}</b> → <b class="up">${c.ovr + this.UP[nx]}</b> <small>(+${this.UP[nx] - this.UP[lv]})</small></p>
            <div class="ug-gauge"><i style="width:${g}%"></i><span>게이지 ${g}%</span></div>
            <p>성공 확률 <b class="ug-p">${p.toFixed(p < 10 ? 1 : 0)}%</b> <small>· 풀게이지 ${this.RATE[nx]}%${this.coachDev() ? ` · 코치 육성 보너스 ×${this.coachMul().toFixed(2)}` : ''}</small></p>
            ${lv ? `<label class="ug-prot${F.prot ? '' : ' off'}"><input type="checkbox" data-u="prot"${guard && F.prot ? ' checked' : ''}${F.prot ? '' : ' disabled'}> 🛡 강화 보호권 사용 <small>보유 ${F.prot || 0}장 · 실패해도 단계 유지 · 쓰면 성공 · 실패 모두 1장 소모</small></label>` : ''}
            <p class="ug-note">${lv ? (guard && F.prot ? '실패해도 <b>단계가 그대로</b>입니다 (보호권).' : `실패하면 <b>${lv - 1}강</b>으로 떨어집니다.`) : '실패하면 재료만 사라집니다.'} 재료는 성공 · 실패 모두 사라집니다.<br>재료 기본 OVR이 <b>${this.need(c)}</b>${this.STEP[nx] ? ` (기본 ${Math.min(this.REF, c.ovr)} + ${nx}강 도전 +${this.STEP[nx]})` : ''}${c.ovr > this.REF ? ` · 기본 OVR ${c.ovr}이지만 기준은 ${this.REF}까지만` : ''} 이상이면 1장에 34% 이상 — 3장이면 풀게이지. 1 낮을 때마다 20%씩 줄고 11 낮은 데서 멈춥니다. 같은 선수 카드는 +${this.SAME}로 칩니다. 강화로 오른 OVR은 보지 않습니다.</p>
            <button class="ug-go" data-u="go"${sel.length && !busy ? '' : ' disabled'}>강화하기</button>
            <label class="ug-skipc"><input type="checkbox" data-u="skip"${skip ? ' checked' : ''}> 애니메이션 스킵 <small>결과와 오른 능력치만 바로 봅니다</small></label>`}</div>
        </div>
        <div class="ug-mh"><h4>재료 <small>${sel.length}/${this.MATS} · 주전 · 배치된 카드는 쓸 수 없습니다</small></h4>
          <select class="ug-sort" data-u="sort" aria-label="재료 정렬">${SORTS.map(([k, l]: any) => `<option value="${k}"${k === sort ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="ug-pool">${pool.map((x: any) => `<div data-m="${x.uid}" class="${sel.includes(x.uid) ? 'on' : ''}">${Packs.card(this.view(x), 'xs')}<small>${this.precious(x) ? '<b class="ug-warn-i" title="중요 카드">⚠</b>' : ''}${this.fill(x, c)}%</small></div>`).join('') || '<p class="pk-note">재료로 쓸 카드가 없습니다. 팩에서 카드를 더 모으세요.</p>'}</div>
        ${warn ? `<div class="ug-warn"><div><h4>⚠ 중요 카드가 재료에 있습니다</h4>
          <p>${warn.map((x: any) => `<b>${x.icon ? 'ICON ' : ''}${$.UI.esc(x.name || x.nick || '')}</b> <small>OVR ${this.cur(x)}${x.lv ? ` · ${x.lv}강` : ''}</small>`).join('<br>')}</p>
          <p class="ug-note">재료로 쓴 카드는 성공 · 실패와 상관없이 사라집니다.</p>
          <label><input type="checkbox" data-u="nowarn"> 다시 묻지 않기 <small>(설정은 이 창에서 바꿀 수 있습니다)</small></label>
          <div class="ug-warn-b"><button data-u="wno">취소</button><button class="ug-go" data-u="wyes">그래도 강화</button></div></div></div>` : ''}
        <label class="ug-skipc"><input type="checkbox" data-u="warnopt"${noWarn ? '' : ' checked'}> 중요 카드(ICON · 강화된 카드 · OVR 80+)를 재료로 쓸 때 경고</label>
      </div>`;
      const box1 = ov.querySelector('.ug-box'); if (box1) box1.scrollTop = y0; ov.scrollTop = py0;
    };
    ov.onchange = (e: any) => { const t = e.target; if (t.dataset && t.dataset.u === 'sort') { sort = t.value; try { $.Store.set(this.SORT_KEY, sort); } catch (x: any) {} draw(); } };
    ov.onclick = (e: any) => {
      e.stopPropagation();   // 다시 그리면 누른 요소가 떨어져 나가 전역 카드 클릭(프로필)이 열리므로
      if (busy) return;
      const u = e.target.closest('[data-u]'), m = e.target.closest('[data-m]');
      if (u && u.dataset.u === 'close' || e.target === ov) { ov.remove(); $.Squad.apply(); if (this._el && this._el.isConnected && $.Router.current() === 'fantasy-club') this.club(this._el); return; }
      if (u && u.dataset.u === 'prot') { guard = !!u.checked; return draw(); }
      if (u && u.dataset.u === 'skip') { skip = !!u.checked; try { $.Store.set(this.SKIP_KEY, skip ? 1 : 0); } catch (e: any) {} return; }
      if (u && u.dataset.u === 'warnopt') { noWarn = !u.checked; try { $.Store.set(this.WARN_KEY, noWarn ? 1 : 0); } catch (e: any) {} return; }
      if (u && u.dataset.u === 'nowarn') return;
      if (u && u.dataset.u === 'wno') { warn = null; return draw(); }
      if (u && u.dataset.u === 'wyes') { const nw = ov.querySelector('[data-u="nowarn"]'); if (nw && (nw as any).checked) { noWarn = true; try { $.Store.set(this.WARN_KEY, 1); } catch (e: any) {} } warn = null; }
      else if (warn) return;
      if (m) { const x = +m.dataset.m; res = null; sel = sel.includes(x) ? sel.filter((y: any) => y !== x) : sel.length < this.MATS ? [...sel, x] : sel; return draw(); }
      if (u && (u.dataset.u === 'go' || u.dataset.u === 'wyes') && sel.length && (c.lv || 0) < this.MAXLV) {
        if (u.dataset.u === 'go' && !noWarn) { const pr = sel.map((y: any) => this.card(y)).filter((x: any) => this.precious(x)); if (pr.length) { warn = pr; return draw(); } }
        // 서버 검증(js/fzverify.js)이 켜져 있으면 성공 여부 · 보호권 · 재료를 서버가 정한다 (확률은 같은 식)
        if (!u._srv && this.srvNo()) return;
        if (FzVer.on() && !F.admin && !u._srv) { busy = 1; draw(); return FzVer.up(c, sel, guard).then((r: any) => { busy = 0; if (!r) return draw(); u._srv = r; try { ov.onclick!(({ target: u, stopPropagation() {} } as any)); } finally { u._srv = null; } }); }
        const srv = u._srv, lv0 = c.lv || 0, nx = lv0 + 1, ok = srv ? !!srv.success : Math.random() * 100 < this.chance(c, sel);
        const A0 = this.attrOf(c), o0 = this.cur(c), pre = Packs.card(this.view(c), 'in'), mats = sel.map((y: any) => this.card(y)).filter(Boolean).map((x: any) => Packs.card(this.view(x), 'xs'));
        // 결과는 먼저 정한다 (연출 도중 닫아도 결과는 그대로)
        F.cards = F.cards.filter((x: any) => !sel.includes(x.uid)); sel.forEach((y: any) => delete this._cl['fz-' + y]); sel = [];
        const keep = srv ? !!srv.keep : !ok && guard && F.prot > 0 && lv0 > 0;
        if (srv) { if (srv.prot != null) F.prot = +srv.prot; if (!F.prot) guard = false; }
        else if (guard && F.prot > 0 && lv0 > 0) { if (F.admin) F.prot = 999; else FzSrv.prot('use', 1, `${c.uid}:${lv0}`); if (!F.prot) guard = false; }   // 보호권: 서버에서 1장 (js/fzsrv.js)
        c.lv = srv ? srv.lv : ok ? nx : keep ? lv0 : Math.max(0, lv0 - 1); if (!c.lv) delete c.lv;
        res = ok ? 'ok' : keep ? 'kept' : 'no';
        try { if (typeof $.Act !== 'undefined') { $.Act.ev('enhance', ok ? 'ok' : 'fail', 1, 0, `강화 · ${c.name || ''} +${lv0} → +${c.lv || 0} ${ok ? '성공' : keep ? '실패 (보호권)' : '실패'}`); if (keep) $.Act.ev('enhance', 'prot', 1, 0, '강화 보호권 사용'); } } catch (x: any) {}
        try { FzEvent.hit('up'); } catch (e: any) {}
        $.SaveSystem.commit();   // 강화 결과는 연출 전에 저장
        last = { res, nx, lv0, lv: c.lv || 0, o0, o1: this.cur(c), rows: this.attrDiff(A0, this.attrOf(c)) };
        const fin = () => { PackFX.sfx(ok ? 'upgrade' : 'shake'); if (ok && nx >= 7) PackFX.cheer(); };
        if (skip) { fin(); return draw(); }
        busy = 1; draw();
        this.ugPlay(ov, { pre, post: Packs.card(this.view(c), 'in'), mats, last }, fin, () => { busy = 0; draw(); });
      }
    };
    draw();
  },
};

// ---------- js/fantasy.js ----------
export const FzEvent: Dict = {
  // 일일보상: 실제 시간 · 한국 오전 10시 초기화, 하루 한 번 🪙 200. 월~일 주간 달력, 매주 새로. 그 주 7일을 다 받으면 🪙 200 추가 (2026-12-08)
  DAILY: 200, WEEK_BONUS: 200,
  today() { return new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10); },
  // 일일보상 날짜: 실제 시간 · 한국 오전 10시에 바뀐다 (10시 전에는 전날로 친다)
  RESET_H: 10,
  // 보상 날짜 d가 열리는 시각 (그날 한국 오전 10시) · 남은 시간 글자
  openAt(d: any) { return new Date(d + 'T00:00:00Z').getTime() + (this.RESET_H - 9) * 36e5; },
  left(ms: any) { ms = Math.max(0, ms); const h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4), sec = Math.floor(ms % 6e4 / 1e3), p = (n: any) => String(n).padStart(2, '0');
    return h >= 24 ? `${Math.floor(h / 24)}일 ${h % 24}시간` : `${p(h)}:${p(m)}:${p(sec)}`; },
  rday() { return new Date(Date.now() + (9 - this.RESET_H) * 36e5).toISOString().slice(0, 10); },
  head(t: any, d: any) { return `<div class="card pk-head"><div><h2>${t} <small>이벤트</small></h2><p>${d}</p></div></div>`; },
  // 이번 주 월요일부터 7일 (한국 날짜 'YYYY-MM-DD')
  week() {
    const t = this.rday(), d = new Date(t + 'T00:00:00Z'), off = (d.getUTCDay() + 6) % 7;
    return Array.from({ length: 7 }, (_: any, i: any) => new Date(d.getTime() + (i - off) * 864e5).toISOString().slice(0, 10));
  },
  daily(el: any) {
    const F = Fantasy.F(), D = (F.daily ||= { n: 0, last: '' }), days = (D.days ||= {}), bon = (D.bonus ||= {});
    const t = this.rday(), W = this.week(), wk = W[0], done = !!days[t], got = W.filter((x: any) => days[x]).length, full = got === 7;
    const DN = ['월', '화', '수', '목', '금', '토', '일'];
    el.innerHTML = this.head('일일보상', `매일 🪙 ${this.DAILY} — 실제 시간으로 하루 한 번, 매일 오전 10시(한국 시간)에 초기화돼요. 이번 주 7일을 모두 받으면 🪙 ${this.WEEK_BONUS} 추가! 달력은 매주 월요일 오전 10시에 새로 시작합니다.`) + `
      <div class="card"><div class="card-head"><h3>이번 주 <small>${W[0].slice(5).replace('-', '.')} ~ ${W[6].slice(5).replace('-', '.')} · ${got}/7일</small></h3></div>
        <div class="fe-days">${W.map((x: any, i: any) => { const st = days[x] ? 'got' : x === t ? 'now' : x < t ? 'miss' : 'soon';
          return `<div class="fe-day ${st}"><small>${DN[i]}</small><span class="fe-dt">${+x.slice(8)}</span><b>🪙 ${this.DAILY}</b><em>${st === 'got' ? '받음 ✓' : st === 'now' ? '오늘' : st === 'miss' ? '놓침' : ''}</em>${st === 'now' ? `<span class="fe-cd" data-cd="end" data-d="${x}"></span>` : st === 'soon' ? `<span class="fe-cd soon" data-cd="open" data-d="${x}"></span>` : ''}</div>`; }).join('')}</div>
        <div class="fe-bonus ${bon[wk] ? 'got' : ''}"><span>주간 개근 보너스</span><b>🪙 ${this.WEEK_BONUS}</b><i><u style="width:${got / 7 * 100}%"></u></i><em>${bon[wk] ? '받음 ✓' : W.some((x: any) => x < t && !days[x]) ? '이번 주는 놓쳤어요' : `${got}/7`}</em></div>
        <div class="fe-act"><button class="btn-primary" data-claim ${done ? 'disabled' : ''}>${done ? '오늘 보상을 받았어요 · 내일 오전 10시에 다시 받을 수 있어요' : '오늘 보상 받기'}</button>${done ? '<p class="fe-next">다음 보상까지 <b data-cd="next"></b></p>' : ''}<p class="pk-note">지금까지 ${D.n}일 받음</p></div></div>`;
    // 남은 시간: 1초마다 갱신 (화면을 떠나면 멈춤). 초기화 시각이 지나면 화면을 다시 그린다
    clearInterval(this._tm);
    const nextAt = this.openAt(t) + 864e5;
    const tick = () => {
      if (!el.isConnected || !el.querySelector('.fe-days')) return clearInterval(this._tm);
      const now = Date.now(); if (now >= nextAt) return this.daily(el);
      el.querySelectorAll('[data-cd]').forEach((e: any) => { const k = e.dataset.cd;
        e.textContent = k === 'next' ? this.left(nextAt - now) : k === 'end' ? `${this.left(nextAt - now)} 남음` : `${this.left(this.openAt(e.dataset.d) - now)} 후 열림`; });
    };
    tick(); this._tm = setInterval(tick, 1000);
    el.querySelector('[data-claim]').onclick = () => {
      if (days[this.rday()]) return;
      days[this.rday()] = 1; D.n++; D.last = this.rday();
      let add = this.DAILY, msg = `일일보상 — 🪙 +${this.DAILY}`;
      if (W.every((x: any) => days[x]) && !bon[wk]) { bon[wk] = 1; add += this.WEEK_BONUS; msg += ` · 주간 개근 보너스 🪙 +${this.WEEK_BONUS}!`; }
      if (!F.admin) Wallet.gain(add, 'daily', this.rday()); try { typeof $.Act !== 'undefined' && $.Act.gain('daily', add, '일일보상'); } catch (x: any) {}
      Object.keys(days).forEach((k: any) => { if (k < W[0]) delete days[k]; });   // 지난 주 기록은 지운다 (저장 크기)
      Fantasy.saveSoon();
      $.UI.toast(msg, 3500); this.daily(el); this.badge();
    };
  },
  coupon(el: any) {
    const used = ($.App.state && $.App.state.coupons) || {}, today = this.today();
    const L = Object.entries($.Coupon.LIST).filter(([, c]: any) => !c.hidden && (!c.until || c.until >= today)).reverse();
    // 비밀 코드(해시로 둔 쿠폰)는 코드를 보여 주지 않는다 — 사용 기록은 입력한 원문으로 남으니 해시로 맞춰 본다
    const usedK = (k: any) => k[0] === '#' ? Object.keys(used).some((u: any) => typeof $.LMHash === 'function' && '#' + $.LMHash(u) === k) : !!used[k];   // 최신 쿠폰이 앞, 오래된 쿠폰은 뒤 (LIST에 나중에 추가한 게 최신)
    el.innerHTML = this.head('쿠폰센터', '받은 쿠폰 코드를 입력하세요. 대소문자 · 띄어쓰기는 상관없고, 쿠폰마다 한 번씩만 받을 수 있어요.') + `
      <div class="card"><div class="fe-cp"><input id="fe-coupon" type="text" maxlength="40" placeholder="쿠폰 코드 입력" autocomplete="off" spellcheck="false"><button class="btn-primary" data-use>사용</button></div></div>
      <h3 class="fe-cps-h">쿠폰 목록 <small>${L.length}개 · 사용하기를 누르면 코드가 입력돼요</small></h3>${L.length ? `<div class="fe-cps">${L.map(([k, c]: any) => `<div class="card fe-cpi${usedK(k) && !c.infinite ? ' used' : ''}"><div><b>${$.UI.esc(c.name || (k[0] === '#' ? '쿠폰' : k))}</b>${k[0] === '#' ? '' : `<small>${$.UI.esc(k)}</small>`}${c.desc ? `<p>${$.UI.esc(c.desc)}</p>` : ''}</div>${usedK(k) && !c.infinite ? '<em>사용함 ✓</em>' : k[0] === '#' ? '<em class="fe-cp-sec">코드 입력</em>' : `<button class="btn-ghost sm" data-fill="${$.UI.esc(k)}">사용하기</button>`}</div>`).join('')}</div>` : '<div class="card"><p class="pk-note">지금 받을 수 있는 쿠폰이 없어요.</p></div>'}`;
    const inp = el.querySelector('#fe-coupon'), go = () => { const r = $.Coupon.redeem(inp.value); $.UI.toast(r.ok ? r.msg : r, 3200); if (r.ok) { this.coupon(el); this.badge(); } };
    inp.oninput = () => { const p = inp.selectionStart; inp.value = inp.value.toUpperCase(); inp.setSelectionRange(p, p); };
    inp.onkeydown = (e: any) => { if (e.key === 'Enter') go(); };
    el.querySelector('[data-use]').onclick = go;
    el.querySelectorAll('[data-fill]').forEach((b: any) => b.onclick = () => { inp.value = b.dataset.fill; inp.focus(); inp.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
  },
};

// ---------- js/fzai.js ----------
export const FzAI: Dict = {
  OFF: { LCK: 1, LPL: 0, LEC: -2, LCS: -4 }, GAP: 3,
  A() { const F = Fantasy.F(); return (F.ai ||= {}); },
  lv(p: any) { return (p && Fantasy.on() && this.A()[p.id]) || 0; },
  base(p: any) { return p._fzUp != null && p.ovr === p._fzOvr ? p._fzBase : p.ovr; },

  // 강화분을 OVR에 얹는다 (Squad.apply 뒤 · 하루마다). 여러 번 불러도 한 번만 얹힌다
  apply() {
    if (!Fantasy.on() || !$.App.db) return;
    const A = this.A(), my = Fantasy.F().team;
    const one = (p: any) => {
      if (!p || p.fz || p.role === 'COACH' || p.ovr == null) return;
      const lv = A[p.id] || 0; if (!lv && p._fzUp == null) return;
      const b = this.base(p), up = Fantasy.UP[lv] || 0;
      p._fzBase = b; p._fzUp = up; p.ovr = p._fzOvr = b + up; p.lv = lv;
    };
    $.App.db.teams.forEach((t: any) => { if (t.id !== my) [...t.players, ...(t.cl || [])].forEach(one); });
    (($.App.db.free || {}).players || []).forEach(one);
  },

  // 모자란 OVR → 강화 단계 (목표를 넘지 않는 가장 높은 단계)
  need(d: any) { if (d <= 0) return 0; let i = 0; while (i < 10 && Fantasy.UP[i + 1] <= d) i++; return i; },
  monday(d: any) { const t = new Date(d + 'T00:00:00Z'), w = (t.getUTCDay() + 6) % 7; return $.Store.addDays(d, -w); },

  week() {
    if (!Fantasy.on() || !$.App.db) return;
    const F = Fantasy.F(), today = $.Clock.today(), wk = this.monday(today);
    if (F.aiWk === wk) return; F.aiWk = wk;
    const my = $.App.db.teams.find((t: any) => t.id === F.team); if (!my) return;
    const M = Fantasy.avg(Fantasy.starters(my));
    // 연패 보호: 최근 10경기 승률이 40% 아래면 목표 −2, 80% 위면 +2
    const fm = typeof $.Match !== 'undefined' ? $.Match.form(my.id, 10) : [], wr = fm.length >= 5 ? fm.filter((x: any) => x === 'W').length / fm.length : .6;
    const adj = wr < .4 ? -2 : wr > .8 ? 2 : 0;
    // 대상: 내 리그 + 내가 나가는 (곧 열리는) 국제대회 참가 팀
    const ids = new Set($.App.db.teams.filter((t: any) => t.league === my.league).map((t: any) => t.id)), b = $.App.state.brk || {};
    ($.Schedule.events || []).filter((e: any) => e.league === 'INTL' && !e.past && (b[e.id] || []).includes(my.id) && today <= e.end && $.Store.addDays(today, 14) >= e.start)
      .forEach((e: any) => (b[e.id] || []).forEach((id: any) => ids.add(id)));
    ids.delete(my.id);
    const A = this.A(), ups: any[] = [];
    const byLg: Dict = {};
    $.App.db.teams.filter((t: any) => ids.has(t.id)).forEach((t: any) => (byLg[t.league] ||= []).push(t));
    Object.entries(byLg).forEach(([lg, ts]: any) => {
      const st = (t: any) => Fantasy.starters(t), bavg = (t: any) => { const s = st(t); return s.length ? s.reduce((a: any, p: any) => a + this.base(p), 0) / s.length : 0; };
      ts.sort((x: any, y: any) => bavg(y) - bavg(x)).forEach((t: any, i: any) => {
        const tgt = M + (this.OFF[lg] ?? -2) + adj - this.GAP * i;
        st(t).forEach((p: any) => {
          const want = this.need(tgt - this.base(p)), cur = A[p.id] || 0;
          if (want > cur) { A[p.id] = cur + 1; ups.push([t, p, cur + 1]); }
        });
      });
    });
    this.apply();
    if (ups.length) {
      const top = ups.sort((x: any, y: any) => y[2] - x[2]).slice(0, 8);
      $.Inbox.push({ from: { name: '판타지 리그', role: 'board' }, subject: `이번 주 상대 팀 강화 소식 — ${ups.length}명 강화`, priority: 'normal', link: 'match-next',
        body: `내 팀 주전 평균 OVR ${M.toFixed(1)}에 맞춰 상대 팀들이 카드를 강화했습니다.\n\n${top.map(([t, p, lv]: any) => `· ${t.short || t.name} ${p.name} (${p.role}) → +${lv}`).join('\n')}${ups.length > top.length ? `\n· 외 ${ups.length - top.length}명` : ''}\n\n경기 전 화면에서 라인별 카드를 비교할 수 있습니다.` });
    }
  },

  // ---------- 경기 전 카드 비교 ----------
  cardOf(p: any, t: any) {
    if (p.fz) { const c = Fantasy.card(p.fz); if (c) return Fantasy.view(c); }
    return { id: p.id, name: p.name, role: p.role, ovr: p.ovr, lv: p.fz ? 0 : this.lv(p), photo: p.photo, nation: p.nation, team: t, league: t.league, trait: null };
  },
  odds(a: any, b: any) { return Math.max(1, Math.min(99, Math.round(100 / (1 + Math.exp(-(a - b) / 4))))); },   // 대략 — 평균 OVR 차이만 본다
  vsHtml(my: any, opp: any) {
    const L = $.Draft.lineup(my), R = $.Draft.lineup(opp), av = (l: any) => Fantasy.avg(l.filter(Boolean));
    const ma = av(L), oa = av(R), pct = this.odds(ma, oa);
    const rows = $.G.ROLES.map((r: any, i: any) => {
      const a = L[i], b = R[i], d = (a ? a.ovr : 0) - (b ? b.ovr : 0);
      return `<div class="vs-row"><div class="vs-c">${a ? Packs.card(this.cardOf(a, my), 'xs') : '<div class="vs-empty">공석</div>'}</div>
        <div class="vs-mid"><span class="vs-role">${$.G.pos(r)}</span><b class="${d > 0 ? 'up' : d < 0 ? 'dn' : ''}">${d > 0 ? '+' : ''}${d}</b></div>
        <div class="vs-c">${b ? Packs.card(this.cardOf(b, opp), 'xs') : '<div class="vs-empty">공석</div>'}</div></div>`;
    }).join('');
    return `<div class="vs">
      <div class="vs-top"><div>${$.G.team(my, 'md')}<b>${$.UI.esc(my.short || my.name)}</b><small>평균 ${ma.toFixed(1)}</small></div>
        <div class="vs-odds"><small>예상 승률</small><b>${pct}%</b><i><u style="width:${pct}%"></u></i></div>
        <div>${$.G.team(opp, 'md')}<b>${$.UI.esc(opp.short || opp.name)}</b><small>평균 ${oa.toFixed(1)}</small></div></div>
      ${rows}
      <p class="vs-note">상대 카드의 <b>+숫자</b>는 강화 단계입니다. 내 팀이 강해질수록 상대도 매주 강화합니다 (리그 난이도: LCK 최상 · LPL 상 · LEC 중 · LCS 하).</p>
    </div>`;
  },
  _shown: {},
  // 경기로 → 밴픽 전에 한 번 카드 비교
  preMatch(go: any) {
    const m = $.Season.today(), my = $.Roster.team(); if (!m || !my) return go();
    const opp = $.App.db.teams.find((t: any) => t.id === (m.t1 === my.id ? m.t2 : m.t1));
    if (!opp || this._shown[m.id] || $.Draft.st()) return go();
    this._shown[m.id] = 1;
    const back = $.UI.modal({ title: '오늘의 매치업', body: this.vsHtml(my, opp), actions: [{ label: '나중에', onClick: () => { if ($.Router.current() === 'match-draft') $.Router.go('match-next'); } }, { label: '밴픽 시작', primary: true, onClick: () => { setTimeout(go, 0); } }] });
    back.querySelector('.modal').classList.add('vs-modal');
  },
};

// ---------- js/online.js ----------
export const Online: Dict = {
  ws: null, code: null, slot: 0, room: null, chat: [], meta: null, el: null, tries: 0, want: false, stage: null, chatOpen: false, unread: 0, sub: null,
  RULES: {
    sets: { label: '세트', opts: [[1, '단판'], [3, '3판 2선승'], [5, '5판 3선승']] },
    fearless: { label: '피어리스 드래프트', opts: [[false, '끄기'], [true, '켜기']] },
    enh: { label: '강화 수치', opts: [[true, '적용'], [false, '기본 OVR만']] },
    timer: { label: '픽 제한 시간', opts: [[30, '30초'], [60, '60초'], [0, '없음']] },
  },
  CH: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  me() { let id: any; try { id = localStorage.getItem('lm27.oid'); } catch (e: any) {} if (!id) { id = 'u' + Array.from(crypto.getRandomValues(new Uint8Array(10)), (b: any) => b.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem('lm27.oid', id); } catch (e: any) {} } return id; },
  server() { let o = ''; try { o = localStorage.getItem('lm27.oserver') || ''; } catch (e: any) {} if (o) return o; return /(^|\.)lm27\.party$|\.workers\.dev$/.test(location.hostname) ? location.origin : ''; },
  newCode() { return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b: any) => this.CH[b % this.CH.length]).join(''); },
  // 내 팀 정보: 대기실에 보여 줄 주전 5명 (가벼운 카드 정보만)
  mine() {
    const F = Fantasy.F(), t = $.App.db.teams.find((x: any) => x.id === F.team) || {};
    const lite = (c: any) => { const v = Fantasy.view(c); return { name: v.name, role: v.role, ovr: v.ovr, nation: v.nation, photo: v.photo, icon: v.icon, lv: v.lv, league: v.league, tm: v.tm, yy: v.yy, photoFit: v.photoFit, team: { id: v.team.id, short: v.team.short, logo: v.team.logo, league: v.team.league, color: v.team.color } }; };
    return { name: ($.App.state.manager && $.App.state.manager.name) || '감독', team: t.name || '', cards: Fantasy.ROLES.map((r: any) => Fantasy.card(F.lineup[r])).filter(Boolean).map(lite) };
  },
  // ---------- 연결 ----------
  join(code: any) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return $.UI.toast('방 코드는 6자리입니다 (영문 · 숫자)');
    const base = this.server(); if (!base) return $.UI.toast('온라인 대련은 lm27.party에서만 할 수 있습니다');
    this.close(true); this.code = code; this.want = true; this.chat = []; this.meta = null; this.tries = 0; this.open();
  },
  open() {
    const ws = this.ws = new WebSocket(this.server().replace(/^http/, 'ws') + '/api/room/' + this.code);
    ws.onopen = () => { this.tries = 0; ws.send(JSON.stringify({ t: 'hello', id: this.me(), ...this.mine() })); };
    ws.onmessage = (e: any) => { let m: any; try { m = JSON.parse(e.data); } catch (x: any) { return; } this.on(m); };
    ws.onclose = () => { if (this.ws !== ws) return; this.ws = null; if (this.want && this.tries++ < 8) { setTimeout(() => this.want && !this.ws && this.open(), 800 * this.tries); } this.draw(); };
  },
  send(o: any) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); },
  close(silent: any) { this.want = false; const ws = this.ws; this.ws = null; if (ws) { try { if (!silent) ws.send(JSON.stringify({ t: 'leave' })); ws.close(); } catch (e: any) {} } if (!silent) { this.code = null; this.room = null; this.slot = 0; this.draw(); } },
  on(m: any) {
    if (m.t === 'hi') { this.slot = m.slot; this.chat = m.chat || []; }
    else if (m.t === 'state') { const was = this.room && this.room.phase; this.room = m.room; if (m.room.phase === 'meta' && was !== 'meta') this.metaStart(); }
    else if (m.t === 'chat') { this.chat.push(m); if (this.chat.length > 80) this.chat.shift();
      const live = this.stage && document.body.contains(this.stage);
      if (m.slot !== this.slot) { if (live && !this.chatOpen) { this.unread++; const u = this.stage.querySelector('.ols-unread'); if (u) { u.textContent = this.unread; u.hidden = false; } } else if (!live && !this.here()) $.UI.toast(`💬 ${m.name}: ${m.text}`, 3000); }
      return this.chatDraw(); }
    else if (m.t === 'relay') { if (m.kind === 'meta') { this.meta = m.data; } }
    else if (m.t === 'err') { $.UI.toast(m.msg); if (m.full) { this.want = false; this.code = null; } }
    this.draw();
  },
  here() { return this.el && document.body.contains(this.el); },
  host() { return this.room && this.room.seats[1] && this.room.seats[1].id === this.me(); },
  // 경기 입장 연출: VS (3초) → "메타를 확인하세요" (1.6초) → 메타 (12초) → 방장이 밴픽으로 넘긴다
  T: { vs: 3000, title: 4600, end: 16600 },
  timeline(t0: any) {
    clearInterval(this._mt); this._t0 = t0; let last: any = null;
    const tick = () => {
      const e = Date.now() - this._t0, sub = e < this.T.vs ? 'vs' : e < this.T.title ? 'title' : 'meta';
      this._left = Math.max(0, Math.ceil((this.T.end - e) / 1000));
      if (sub !== last) { last = sub; this.sub = sub; this.draw(); } else { const n = this.stage && this.stage.querySelector('.ols-left'); if (n) n.textContent = this._left; }
      if (e >= this.T.end) { clearInterval(this._mt); if (this.host() && this.room && this.room.phase === 'meta') this.send({ t: 'phase', v: 'draft' }); }
    };
    this._mt = setInterval(tick, 200); tick();
  },
  // ---------- 화면 ----------
  view(el: any) { this.el = el; this.draw(); },
  draw() {
    const R = this.room, live = !!(this.code && R && R.phase !== 'lobby');
    if (live) { if (R.phase === 'meta' && !this._t0) this.timeline(Date.now() - this.T.title); this.stageDraw(); } else this.stageOff();
    const el = this.el; if (!this.here()) return;
    const inp = el.querySelector('#ol-msg'), keep = inp ? [inp.value, document.activeElement === inp] : null;   // 다시 그려도 쓰던 채팅은 남긴다
    this.draw0(el);
    const ni = keep && el.querySelector('#ol-msg'); if (ni) { ni.value = keep[0]; if (keep[1]) ni.focus(); }
  },
  draw0(el: any) {
    if (!this.code) return this.entry(el);
    const R = this.room;
    if (!R) { el.innerHTML = `<div class="cr-page ol-page"><div class="card ol-wait"><h2>방 ${this.code}</h2><p>${this.ws ? '연결하는 중…' : '연결이 끊겼습니다. 다시 연결하는 중…'}</p><button class="btn-ghost" data-o="leave">나가기</button></div></div>`; return this.bind(); }
    if (R.phase !== 'lobby') { el.innerHTML = `<div class="cr-page ol-page"><div class="card ol-wait"><h2>대련 진행 중</h2></div></div>`; return; }
    this.lobby(el);
  },
  entry(el: any) {
    const ok = !!this.server(), F = Fantasy.F(), ready = Fantasy.ROLES.every((r: any) => Fantasy.card(F.lineup[r]));
    el.innerHTML = `<div class="cr-page ol-page">
      <div class="card pk-head"><div><h2>온라인 대련 <small>베타</small></h2><p>친구와 방 코드로 만나 내 판타지 팀끼리 겨룹니다. 방장이 룰을 정하고, 둘 다 준비하면 메타 확인 → 밴픽 → 경기를 같이 봅니다. 승패는 코인 보상 없이 전적만 남습니다.</p></div></div>
      ${typeof $.Cloud !== 'undefined' ? $.Cloud.box() : ''}
      ${!ok ? '<div class="card ol-warn">온라인 대련은 <b>lm27.party</b>에서만 할 수 있습니다.</div>' : !ready ? '<div class="card ol-warn">주전 다섯 자리를 모두 채워야 대련에 나갈 수 있습니다 (<a href="#fantasy-club">내 카드</a>).</div>' : ''}
      <div class="ol-entry">
        <div class="card"><h3>방 만들기</h3><p class="pk-note">코드를 친구에게 알려 주세요. 방을 만든 사람이 1P(방장)입니다.</p><button class="btn-primary" data-o="make"${ok && ready ? '' : ' disabled'}>방 만들기</button></div>
        <div class="card"><h3>코드로 입장</h3><div class="ol-join"><input id="ol-code" maxlength="6" placeholder="6자리 코드" autocomplete="off"><button class="btn-primary" data-o="join"${ok && ready ? '' : ' disabled'}>입장</button></div></div>
      </div></div>`;
    this.bind(); if (typeof $.Cloud !== 'undefined') $.Cloud.bind(el);
    const inp = el.querySelector('#ol-code'); if (inp) inp.onkeydown = (e: any) => { if (e.key === 'Enter') this.join(inp.value); };
  },
  seat(n: any) {
    const R = this.room, s = R.seats[n], me = s && s.id === this.me();
    if (!s) return `<div class="ol-seat empty"><b class="ol-tag">${n}P</b><p>상대를 기다리는 중…<br><small>코드 <b>${this.code}</b>를 알려 주세요</small></p></div>`;
    const avg = s.cards.length ? s.cards.reduce((a: any, c: any) => a + (c.ovr || 0), 0) / s.cards.length : 0;
    return `<div class="ol-seat${s.ready ? ' ready' : ''}${me ? ' me' : ''}"><div class="ol-sh"><b class="ol-tag">${n}P${n === 1 ? ' · 방장' : ''}</b><i class="ol-dot${s.on ? ' on' : ''}" title="${s.on ? '접속 중' : '연결 끊김'}"></i>
      <div><b>${$.UI.esc(s.name)}</b>${me ? ' <small>(나)</small>' : ''}<small>${$.UI.esc(s.team)} · 주전 평균 OVR ${avg.toFixed(1)}</small></div><span class="ol-rd">${s.ready ? '준비 완료' : '대기 중'}</span></div>
      <div class="pk-grid ol-cards">${s.cards.map((c: any) => Packs.card(c, 'xs')).join('')}</div></div>`;
  },
  lobby(el: any) {
    const R = this.room, H = this.host(), mine = R.seats[this.slot], both = R.seats[1] && R.seats[2] && R.seats[1].ready && R.seats[2].ready;
    const rule = ([k, d]: any) => `<label class="ol-rule"><span>${d.label}</span>${H ? `<select data-rule="${k}">${d.opts.map(([v, n]: any) => `<option value="${v}"${R.rules[k] === v ? ' selected' : ''}>${n}</option>`).join('')}</select>` : `<b>${(d.opts.find(([v]: any) => v === R.rules[k]) || [0, '-'])[1]}</b>`}</label>`;
    el.innerHTML = `<div class="cr-page ol-page">
      <div class="card ol-top"><div><small>방 코드</small><b class="ol-code">${this.code}</b></div><button class="btn-ghost" data-o="copy">코드 복사</button><div class="ol-sp"></div><button class="btn-ghost" data-o="leave">나가기</button></div>
      <div class="ol-seats">${this.seat(1)}<b class="ol-vs">VS</b>${this.seat(2)}</div>
      <div class="ol-cols">
        <div class="card"><div class="card-head"><h3>룰 <small>${H ? '방장이 정합니다 — 바꾸면 둘 다 준비를 다시 합니다' : '방장이 정합니다'}</small></h3></div><div class="ol-rules">${Object.entries(this.RULES).map(rule).join('')}</div>
          <p class="pk-note">진영: 1세트는 1P 블루, 다음 세트부터는 진 쪽이 고릅니다.</p>
          <div class="ol-act"><button class="${mine && mine.ready ? 'btn-ghost' : 'btn-primary'}" data-o="ready">${mine && mine.ready ? '준비 취소' : '준비'}</button>${H ? `<button class="btn-primary" data-o="start"${both ? '' : ' disabled'}>시작</button>` : ''}</div></div>
        ${this.chatBox()}
      </div></div>`;
    this.bind();
  },
  side(n: any, cls: any) { const s = this.room.seats[n]; if (!s) return ''; const avg = s.cards.length ? s.cards.reduce((a: any, c: any) => a + (c.ovr || 0), 0) / s.cards.length : 0;
    return `<div class="ols-team ${cls}"><small>${n}P${n === 1 ? ' · BLUE' : ' · RED'}</small><h2>${$.UI.esc(s.name)}</h2><p>${$.UI.esc(s.team)} · 평균 OVR <b>${avg.toFixed(1)}</b></p><div class="ols-cards">${s.cards.map((c: any, i: any) => `<div style="--d:${i * 90}ms">${Packs.card(c, 'xs')}</div>`).join('')}</div></div>`; },
  stageBody(sub: any) {
    if (sub === 'vs') return `<div class="ols-vs">${this.side(1, 'b')}<div class="ols-vsm"><b>VS</b><small>SET 1</small></div>${this.side(2, 'r')}</div>`;
    if (sub === 'title') return `<div class="ols-title"><small>PRE-GAME</small><h1>메타를 확인하세요</h1><p>방장 패치 기준 · 포지션별 상위 챔피언</p></div>`;
    if (sub === 'meta') {
      const M = this.meta, CH = (r: any) => (M && M[r] || []).map(([c, t]: any, i: any) => `<div class="ol-mc t-${t}" style="--d:${i * 50}ms">${$.MetaView.ic(c)}<span>${$.UI.esc($.MetaView.nm(c))}</span><b>${t}</b></div>`).join('');
      return `<div class="ols-meta"><div class="ols-mh"><div><small>PRE-GAME</small><h2>메타를 확인하세요</h2></div><div class="ols-cd"><b class="ols-left">${this._left ?? 12}</b><small>초 뒤 밴픽</small></div></div>
        ${M ? `<div class="ol-mgrid">${$.G.ROLES.map((r: any) => `<div class="ols-role"><h4>${$.G.pos(r)} ${$.G.ROLE_KO[r]}</h4>${CH(r)}</div>`).join('')}</div>` : '<p class="ols-wait">방장 화면에서 메타를 받는 중…</p>'}</div>`;
    }
    return `<div class="ols-title"><small>BAN / PICK</small><h1>밴픽</h1><p>실시간 밴픽 · 경기 같이 보기는 다음 업데이트에서 이어집니다.</p>${this.host() ? '<button class="btn-primary" data-o="lobby">대기실로</button>' : '<p class="ols-wait">방장이 대기실로 돌아가면 함께 돌아갑니다.</p>'}</div>`;
  },
  chatBox() { return `<div class="card ol-chat"><div class="card-head"><h3>채팅</h3></div><div class="ol-log">${this.chatHtml()}</div><div class="ol-say"><input id="ol-msg" maxlength="200" placeholder="메시지 입력 (Enter)" autocomplete="off"><button class="btn-ghost" data-o="say">보내기</button></div></div>`; },
  chatHtml() { return this.chat.map((m: any) => `<p class="${m.slot === this.slot ? 'me' : ''}"><b>${m.slot}P ${$.UI.esc(m.name)}</b>${$.UI.esc(m.text)}</p>`).join('') || '<p class="pk-note">아직 메시지가 없습니다.</p>'; },
  chatDraw() { document.querySelectorAll('.ol-log').forEach((L: any) => { L.innerHTML = this.chatHtml(); L.scrollTop = L.scrollHeight; }); },
  say(this: any, root: any = this.el) { const i = root.querySelector('#ol-msg'); if (!i) return; const v = i.value.trim(); if (!v) return; this.send({ t: 'chat', text: v }); i.value = ''; i.focus(); },
  bind(this: any, el: any = this.el) {
    const L = el.querySelector('.ol-log'); if (L) L.scrollTop = L.scrollHeight;
    const i = el.querySelector('#ol-msg'); if (i) i.onkeydown = (e: any) => { if (e.key === 'Enter' && !e.isComposing) this.say(el); };
    el.onchange = (e: any) => { const s = e.target.closest('[data-rule]'); if (!s) return; const k = s.dataset.rule, d = this.RULES[k], o = d.opts.find(([v]: any) => String(v) === s.value); if (o) this.send({ t: 'rules', rules: { [k]: o[0] } }); };
    el.onclick = (e: any) => {
      const b = e.target.closest('[data-o]'); if (!b || b.disabled) return; const o = b.dataset.o;
      if (o === 'make') this.join(this.newCode());
      else if (o === 'join') this.join(el.querySelector('#ol-code').value);
      else if (o === 'leave') this.close();
      else if (o === 'copy') { try { navigator.clipboard.writeText(this.code); $.UI.toast('방 코드를 복사했습니다'); } catch (x: any) { $.UI.toast('코드: ' + this.code); } }
      else if (o === 'ready') { const s = this.room.seats[this.slot]; this.send({ t: 'ready', v: !(s && s.ready) }); }
      else if (o === 'start') this.send({ t: 'start' });
      else if (o === 'lobby') this.send({ t: 'phase', v: 'lobby' });
      else if (o === 'say') this.say(el);
      else if (o === 'chat') { this.chatOpen = !this.chatOpen; this.unread = 0; el.querySelector('.ols-chat').classList.toggle('open', this.chatOpen); const u = el.querySelector('.ols-unread'); if (u) u.hidden = true; if (this.chatOpen) { const q = el.querySelector('#ol-msg'); q && q.focus(); const L2 = el.querySelector('.ol-log'); if (L2) L2.scrollTop = L2.scrollHeight; } }
      else if (o === 'forfeit') { if (confirm('대련에서 나갈까요? 진행 중인 대련은 끝나고 방에서 나갑니다.')) this.close(); }
    };
  },
};

// ---------- js/ranking.js ----------
export const Ranking: Dict = {
  BOARDS: [
    ['fz_value', '판타지 구단 가치', '가진 카드(재료 제외)의 판매가 합'],
    ['fz_duel', '판타지 대련', '온라인 대련 승수 (같으면 승률)'],
    ['career', '커리어 감독 티어', '감독 점수(우승 포인트 + 업적 포인트 + 국제대회 · 승리)로 아이언 ~ 마스터 · 마스터 중 10위 안 그랜드마스터, 3위 안 챌린저'],
  ],
  TROPHY: { worlds: 100, msi: 60, fs: 40, ewc: 40, league: 40, cup: 25, kespa: 15, other: 10 },
  // ---------- 감독 티어 (커리어 랭킹): 감독 점수로 아이언 ~ 마스터, 마스터부터는 순위로 그랜드마스터(10위 안) · 챌린저(3위 안) ----------
  //   아이언 ~ 다이아몬드는 IV → I 네 단계, 단계 안 진행도는 LP(0~99)
  //   기준: 첫 시즌 우승 하나 · 20승 정도면 브론즈, 한 시즌 대회를 휩쓸면 골드 · 플래티넘, 여러 시즌 왕조를 쌓으면 다이아 · 마스터
  TIERS: [['iron', '아이언', 0, '#8b8f99'], ['bronze', '브론즈', 400, '#b0703f'], ['silver', '실버', 1200, '#b9c4d4'], ['gold', '골드', 2500, '#e0b84f'], ['plat', '플래티넘', 4500, '#3fc6b2'], ['emerald', '에메랄드', 7500, '#2ecc71'], ['dia', '다이아몬드', 12000, '#6aa8ff'], ['master', '마스터', 20000, '#c06cff']],
  TOP: [['gm', '그랜드마스터', 10, '#ff5a5a'], ['chal', '챌린저', 3, '#ffd86b']],
  tier(score: any, rank: any) {
    score = Number(score) || 0; const T = this.TIERS; let i = 0; while (i + 1 < T.length && score >= T[i + 1][2]) i++;
    const [k, name, lo, color] = T[i];
    if (k === 'master') {
      const top = rank ? [...this.TOP].reverse().find((x: any) => rank <= x[2]) : null;   // 챌린저 먼저
      const t = top || T[i];
      return { k: t[0], name: t[1], short: t[1], div: '', color: t[3], lp: Math.floor(score - lo), label: `${t[1]} ${Math.floor(score - lo).toLocaleString('ko-KR')}LP`, next: null };
    }
    const hi = T[i + 1][2], step = (hi - lo) / 4, d = Math.min(3, Math.floor((score - lo) / step)), lp = Math.min(99, Math.floor((score - lo - d * step) / step * 100));
    const div = ['IV', 'III', 'II', 'I'][d], nx = d < 3 ? `${name} ${['IV', 'III', 'II', 'I'][d + 1]}` : `${T[i + 1][1]} IV`;
    return { k, name, short: `${name} ${div}`, div, color, lp, label: `${name} ${div} · ${lp}LP`, next: nx, need: Math.ceil(lo + (d + 1) * step - score) };
  },
  // 티어 엠블럼: 날개 모양 문장 (SVG). 티어가 오를수록 뿔 · 가운데 창 · 큰 날개가 붙는다. size: sm | md | lg | xl
  EMB: { iron: ['#a89a93', '#5e504a', '#2a211e'], bronze: ['#f0b090', '#a8634a', '#43241a'], silver: ['#f2f7ff', '#93a2b8', '#36404f'], gold: ['#ffe6a0', '#cf963c', '#563510'],
    plat: ['#b5f6ff', '#36a9c4', '#0e3c48'], emerald: ['#9ff5bf', '#1fa35e', '#09361d'], dia: ['#d4e0ff', '#5b7be6', '#18215c'], master: ['#f5c4ff', '#a64fd6', '#36114c'],
    gm: ['#ffc0b0', '#d6402c', '#470c08'], chal: ['#fff5cc', '#e3b84e', '#1f4f9e'] },
  emblem(t: any, size: any = 'sm') {
    const k = this.EMB[t.k] ? t.k : 'iron', [hi, mid, lo] = this.EMB[k], lv = ['iron', 'bronze', 'silver', 'gold', 'plat', 'emerald', 'dia', 'master', 'gm', 'chal'].indexOf(k), id = 'rke' + k;
    const wing = lv >= 7 ? 'M50 66 L33 52 L12 46 L0 12 L20 24 L34 18 L50 32 L66 18 L80 24 L100 12 L88 46 L67 52 Z' : 'M50 64 L35 50 L13 43 L4 18 L22 27 L36 23 L50 35 L64 23 L78 27 L96 18 L87 43 L65 50 Z';
    const horns = lv >= 4 ? `<path d="M39 27 L${lv >= 7 ? 24 : 29} ${lv >= 7 ? -2 : 2} L46 22 Z M61 27 L${lv >= 7 ? 76 : 71} ${lv >= 7 ? -2 : 2} L54 22 Z" fill="url(#${id})" stroke="${lo}" stroke-width="1.2" stroke-linejoin="round"/>` : '';
    const flare = lv >= 7 ? `<path d="M12 46 L-4 30 L8 34 Z M88 46 L104 30 L92 34 Z" fill="url(#${id})" stroke="${lo}" stroke-width="1"/>` : '';
    const spear = lv >= 6 ? `<path d="M50 30 L45 14 L50 0 L55 14 Z" fill="url(#${id}h)" stroke="${lo}" stroke-width="1"/>` : '';
    const blue = k === 'chal' ? `<path d="${wing}" fill="none" stroke="#7fc4ff" stroke-width="1.6" opacity=".9"/>` : '';
    return `<i class="rk-emb ${size} t-${k}" title="${$.UI.esc(t.short || t.name)}"><svg viewBox="0 -2 100 70" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></linearGradient>
        <linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="${k === 'chal' ? '#7fc4ff' : hi}"/></linearGradient></defs>
      ${flare}${horns}${spear}<path d="${wing}" fill="url(#${id})" stroke="${lo}" stroke-width="1.6" stroke-linejoin="round"/>${blue}
      <path d="M50 60 L39 49 L24 44 L19 31 L34 35 L50 45 L66 35 L81 31 L76 44 L61 49 Z" fill="${lo}" opacity=".45"/>
      <path d="M20 34 L36 38 M23 41 L38 44 M80 34 L64 38 M77 41 L62 44" stroke="${hi}" stroke-width="1" opacity=".55" fill="none"/>
      <path d="M50 58 L40 47 L50 38 L60 47 Z" fill="url(#${id}h)" stroke="${lo}" stroke-width="1.2"/><path d="M50 52 L45 47 L50 42 L55 47 Z" fill="${k === 'chal' ? '#7fc4ff' : '#fff'}" opacity=".75"/>
      <path d="M14 40 L9 24 L24 31 M86 40 L91 24 L76 31" fill="none" stroke="${hi}" stroke-width="1.2" opacity=".7"/></svg></i>`;
  },
  // 지금 커리어 저장의 감독 점수 (랭킹에 올리는 값과 같다)
  careerScore() {
    if (!$.App.state || !$.App.state.manager || typeof $.Career === 'undefined') return null;
    let S: any; try { S = $.Career.stats(); } catch (e: any) { return null; }
    const intl = new Set((S.intl || []).map((e: any) => e.year + ':' + e.base.replace('-playin', ''))).size;
    const R = typeof $.Chal !== 'undefined' ? $.Chal.eval() : null, cp = R ? R.total : 0;   // 업적 포인트 (js/challenges.js)
    const trophy = S.titles.reduce((s: any, t: any) => s + (this.TROPHY[t.kind] || 10), 0) * 10;
    return { S, R, intl, cp, trophy, score: trophy + intl * 30 + S.won.length + cp };
  },
  KEY: 'lm27.rank', EVERY: 5 * 60 * 1000,
  _last: {}, _at: {}, _t: 0, _el: null,
  pref() { try { return JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch (e: any) { return {}; } },
  setPref(p: any) { try { localStorage.setItem(this.KEY, JSON.stringify(p)); } catch (e: any) {} },
  on() { return typeof $.Cloud !== 'undefined' && $.Cloud.on(); },
  joined() { return this.on() && typeof $.Cloud !== 'undefined' && $.Cloud.member() && !this.pref().off && !(typeof $.CloudSave !== 'undefined' && $.CloudSave.ns() === 'dev'); },   // 관리자 빌드(개발 중 · 관리자 기능)는 라이브 랭킹에 올리지 않는다
  team(id: any) { return (($.App.db && $.App.db.teams) || []).find((t: any) => t.id === id) || null; },
  fz() { return typeof Fantasy !== 'undefined' && Fantasy.on && Fantasy.on() && $.App.state && $.App.state.fantasy; },
  // ---------- 지금 저장에서 점수 계산 ----------
  mine() {
    const out: any[] = [];
    if (!$.App.state) return out;
    if (this.fz()) {
      const F = Fantasy.F(); if (!F || F.admin || F.exAdmin) return out;   // 관리자 이름(무제한 코인)은 랭킹에 올리지 않는다
      const cards = (F.cards || []).filter((c: any) => !c.mat);
      const value = cards.reduce((s: any, c: any) => s + (Fantasy.SELL(c) || 0), 0);
      const line = Fantasy.ROLES.map((r: any) => Fantasy.card(F.lineup[r])).filter(Boolean);
      const ovr = line.length ? Math.round(line.reduce((s: any, c: any) => s + Fantasy.cur(c), 0) / line.length) : 0;
      out.push({ board: 'fz_value', team: F.team, score: value, detail: { ovr, n: cards.length } });
      const d = F.duel || { w: 0, l: 0 };
      if (d.w + d.l > 0) out.push({ board: 'fz_duel', team: F.team, score: d.w * 1000 + Math.min(999, Math.round(d.w / (d.w + d.l) * 999)), detail: { w: d.w, l: d.l } });
    } else if ($.App.state.manager && typeof $.Career !== 'undefined') {
      const C = this.careerScore(); if (!C) return out;
      const { S, R, intl, cp, score } = C;
      out.push({ board: 'career', team: '', score,   // 커리어는 감독 전체 기록 — 팀을 붙이지 않는다
        detail: { t: S.titles.length, i: intl, w: S.won.length, g: S.games.length, s: S.seasons || 0, cp, gr: this.tier(score).short, tt: R && R.titles.length ? R.titles[R.titles.length - 1] : '' } });
    }
    return out;
  },
  // 이름: 직접 바꾼 이름(이 기기 → 계정에 저장된 것) → 기본 이름
  //   기본 이름에 구글 실명을 쓰지 않는다 (베타 제보: 구글 로그인하면 랭킹에 실명이 떴다) — 디스코드 표시 이름은 닉네임이라 그대로
  //   직접 바꾼 이름은 계정(user_metadata.lm_name)에도 저장해서 다른 기기에서 로그인해도 같은 이름으로 올라간다
  chosen() { const p = this.pref(), m = (typeof $.Cloud !== 'undefined' && ($.Cloud.user() || {}).user_metadata) || {}; return String(p.name || m.lm_name || '').trim().slice(0, 16); },
  defName() {
    const u = (typeof $.Cloud !== 'undefined' && $.Cloud.user()) || {}, m = u.user_metadata || {}, c = m.custom_claims || {};
    const prov = u.app_metadata && u.app_metadata.provider;
    const nick = prov === 'discord' ? (c.global_name || m.user_name || m.name || '') : '';
    return String(nick || `감독${String(u.id || '').replace(/-/g, '').slice(0, 4).toUpperCase()}`).slice(0, 16);
  },
  name() { return (this.chosen() || this.defName() || '감독').slice(0, 16); },
  // 기기 번호 (랭킹 전용 · 플레이 통계 번호와 따로): 여러 기기에서 같은 계정으로 할 때 어느 기기 기록인지 구분
  dev() { try { let d = localStorage.getItem('lm27.rankDev'); if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem('lm27.rankDev', d); } return d; } catch (e: any) { return 'x'; } },
  // 서버에 올라가 있는 내 기록 (판마다 한 번만 읽는다)
  _srv: {},
  async srv(board: any) {
    if (board in this._srv) return this._srv[board];
    const sb = await $.Cloud.sb(), u = $.Cloud.user(); if (!sb || !u) return null;
    const { data } = await sb.from('rankings').select('score,detail').eq('board', board).eq('user_id', u.id).maybeSingle();
    return (this._srv[board] = data || null);
  },
  // ---------- 올리기: 로그인하면 자동 (빠지기를 누르기 전까지) ----------
  async submit(force: any) {
    if (!this.joined()) return 0;
    const rows = this.mine(); if (!rows.length) return 0;
    let n = 0;
    for (const r of rows) {
      const k = JSON.stringify(r);
      if (!force && this._last[r.board] === k) continue;
      // 서버는 같은 판에 20초 안에 다시 올리면 조용히 무시한다 → 그 안이면 보내지 않고 잠시 뒤 다시 보낸다
      //   (예전에는 무시된 것도 '올렸다'고 기억해서, 점수가 또 바뀔 때까지 옛 점수가 남았다 — 베타 제보: 과제 화면은 실버인데 랭킹은 브론즈)
      const wait = 21000 - (Date.now() - (this._at[r.board] || 0));
      if (wait > 0) { clearTimeout(this._retry); this._retry = setTimeout(() => this.tick(true), wait + 300); continue; }
      // 계정 하나에 한 줄: 세이브가 계정을 따라가므로(js/cloudsave.js) 같은 판(같은 커리어 · 판타지)이면 늘 새 점수로 바꾸고,
      //   계정의 다른 커리어 기록은 내 점수가 더 높을 때만 바꾼다 (새 커리어를 시작해도 계정 최고 기록이 내려가지 않게)
      //   예전 기록(판 표시 cid가 없고 기기 번호 dv만 있는 것)은 같은 기기일 때만 같은 판으로 본다
      const dv = this.dev(), cid = this.fz() ? 'fz' : $.SaveSystem.cid(), cur = await this.srv(r.board).catch(() => null), cd = cur && cur.detail;
      const same = cd && (cd.cid ? cd.cid === cid : cd.dv === dv);
      if (cur && !same && r.score < cur.score) { this._last[r.board] = k; continue; }
      const t = this.team(r.team), detail: Dict = { ...r.detail, tn: t ? (t.short || t.name || '') : '', dv, cid };
      this._at[r.board] = Date.now();
      await $.Cloud.call('submit_score', { p_board: r.board, p_name: this.name(), p_team: r.team, p_score: r.score, p_detail: detail });
      this._srv[r.board] = { score: r.score, detail };
      this._last[r.board] = k; n++;
    }
    return n;
  },
  async join() {
    if (!$.Cloud.member()) { $.Cloud.login('discord', 'rank'); return false; }
    const p = this.pref(); this.setPref({ ...p, off: false });
    try { const n = await this.submit(true); $.UI.toast(n ? '랭킹에 내 기록을 올렸습니다' : '랭킹에 참여했습니다. 게임을 진행하면 기록이 올라갑니다', 3000); return true; }
    catch (e: any) { $.UI.toast('랭킹 연결 실패: ' + e.message, 4500); return false; }
  },
  async rename() {
    const name = (prompt('랭킹에 표시할 이름 (1~16자 · 비우면 기본 이름 ' + this.defName() + ')', this.chosen()) ?? null); if (name == null) return false;
    const v = name.trim().slice(0, 16), p = this.pref(); this.setPref({ ...p, name: v, asked: true });
    try {
      const sb = await $.Cloud.sb(); if (sb) await sb.auth.updateUser({ data: { lm_name: v } }).catch(() => {});   // 다른 기기에서도 같은 이름
      await $.Cloud.call('rename_ranker', { p_name: v || this.defName() }); return true;
    } catch (e: any) { $.UI.toast('이름을 바꾸지 못했습니다: ' + e.message, 4000); return false; }
  },
  async leave() {
    if (!confirm('랭킹에서 내 기록을 모두 지울까요? (다시 참여하기 전까지 자동으로 올라가지 않습니다)')) return false;
    try { await $.Cloud.call('leave_ranking'); } catch (e: any) { $.UI.toast('지우지 못했습니다: ' + e.message, 4000); return false; }
    this.setPref({ ...this.pref(), off: true }); this._last = {}; $.UI.toast('랭킹에서 빠졌습니다'); return true;
  },
  tick(retry: any) { if (!this.joined() || (document.hidden && !retry)) return; this.submit().then((n: any) => { const el = [...(document.querySelectorAll('.modal-back .rk') as any)].pop(); if (n && retry && el && el.dataset.board) this.draw(el, el.dataset.board); }).catch((e: any) => console.warn('[ranking]', e)); },   // 미뤘다 올린 뒤 랭킹 창이 열려 있으면 다시 그린다
  // ---------- 읽기 ----------
  async top(board: any, limit: any = 50) {
    const sb = await $.Cloud.sb(); if (!sb) throw new Error('서버에 연결하지 못했습니다');
    const { data, error, count } = await sb.from('rankings').select('user_id,name,team,score,detail,updated_at', { count: 'exact' }).eq('board', board).order('score', { ascending: false }).order('updated_at').limit(limit);
    if (error) throw new Error(error.message);
    return { rows: data || [], total: count || 0 };
  },
  async myRank(board: any) {
    const sb = await $.Cloud.sb(), u = $.Cloud.user(); if (!sb || !u) return null;
    const { data } = await sb.from('rankings').select('name,team,score,detail,updated_at').eq('board', board).eq('user_id', u.id).maybeSingle();
    if (!data) return null;
    const { count } = await sb.from('rankings').select('user_id', { count: 'exact', head: true }).eq('board', board).gt('score', data.score);
    return { ...data, rank: (count || 0) + 1 };
  },
  fmt(board: any, r: any) {
    const d = r.detail || {};
    if (board === 'fz_value') return [`🪙 ${Number(r.score).toLocaleString('ko-KR')}`, `주전 OVR ${d.ovr || '-'} · 카드 ${d.n || 0}장`];
    if (board === 'fz_duel') { const g = (d.w || 0) + (d.l || 0); return [`${d.w || 0}승 ${d.l || 0}패`, `승률 ${g ? Math.round(d.w / g * 100) : 0}%`]; }
    return [`${Number(r.score).toLocaleString('ko-KR')}점`, `우승 ${d.t || 0} · 업적 ${(d.cp || 0).toLocaleString('ko-KR')}점 · ${d.w || 0}승`];
  },
  // ---------- 화면 ----------
  ICON: { fz_value: '🪙', fz_duel: '⚔️', career: '🏆' },
  // 지금 모드의 순위표만: 판타지 안 → 판타지 순위표, 커리어 안 → 커리어 순위표, 타이틀 등 모드 밖 → 전부
  boards() {
    if (this.fz()) return this.BOARDS.filter((b: any) => b[0].startsWith('fz_'));
    if ($.App.careerActive && $.App.state && $.App.state.manager) return this.BOARDS.filter((b: any) => b[0] === 'career');
    return this.BOARDS;
  },
  // 순위표 HTML (창 · 화면 공용)
  rkHtml(BS: any, def: any) { return `<div class="rk"><div class="rk-acct"></div><div class="rk-tabs">${BS.map(([k, n]: any) => `<button data-rk="${k}"${k === def ? ' class="on"' : ''}><i>${this.ICON[k]}</i><span>${n.replace(/^(판타지|커리어) /, '<small>$1 </small>')}</span></button>`).join('')}</div><div class="rk-body"></div></div>`; },
  rkBind(el: any, def: any) {
    el.querySelectorAll('[data-rk]').forEach((b: any) => b.onclick = () => { el.querySelectorAll('[data-rk]').forEach((x: any) => x.classList.toggle('on', x === b)); this.draw(el, b.dataset.rk); });
    $.Cloud.sb().then(() => this.draw(el, def));
  },
  open(board: any) {
    if (!this.on()) return $.UI.toast('랭킹 서버가 아직 연결되지 않았습니다');
    const BS = this.boards(); let def = board || (this.fz() ? 'fz_value' : $.App.state && $.App.state.manager ? 'career' : 'fz_value');
    if (!BS.some((b: any) => b[0] === def)) def = BS[0][0];
    $.UI.modal({ title: '랭킹', body: this.rkHtml(BS, def), actions: [{ label: '닫기' }] });
    const el = [...(document.querySelectorAll('.modal-back .rk') as any)].pop(); if (!el) return;
    el.closest('.modal').classList.add('rk-modal');
    this.rkBind(el, def);
  },
  avatar(name: any, url: any) { return url ? `<img class="rk-av" src="${$.UI.esc(url)}" alt="" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('i'),{className:'rk-av',textContent:'${$.UI.esc(String(name || '?').slice(0, 1))}'}))">` : `<i class="rk-av">${$.UI.esc(String(name || '?').slice(0, 1))}</i>`; },
  acctDraw(el: any) {
    const box = el.querySelector('.rk-acct'); if (!box) return;
    if (!$.Cloud.member()) {
      box.innerHTML = `<div class="rk-ac out"><div><b>로그인하면 내 기록이 자동으로 올라갑니다</b><small>디스코드 · 구글 계정 하나에 한 자리 · 구글 실명은 올라가지 않고 이름은 직접 정할 수 있음</small></div>${$.Cloud.loginBtns('rank')}</div>`;
      $.Cloud.bindLogin(box); return;
    }
    const m = ($.Cloud.user() || {}).user_metadata || {}, on = this.joined();
    box.innerHTML = `<div class="rk-ac">${this.avatar(this.name(), m.avatar_url)}<div><b>${$.UI.esc(this.name())}</b><small>${$.UI.esc($.Cloud.via())} 계정 · 랭킹 이름${this.chosen() ? '' : ' (기본)'} · ${on ? '<em class="on">랭킹 참여 중 · 자동으로 올라갑니다</em>' : '<em>랭킹에서 빠져 있음</em>'}</small></div>
      <span class="rk-btns">${on ? '<button class="btn-ghost sm" data-rf="name">이름</button><button class="btn-ghost sm" data-rf="leave">빠지기</button>' : '<button class="btn-primary sm" data-rf="join">다시 참여</button>'}<button class="btn-ghost sm" data-rf="out">로그아웃</button></span></div>`;
    box.querySelectorAll('[data-rf]').forEach((b: any) => b.onclick = async () => {
      b.disabled = true; const k = b.dataset.rf;
      const ok = k === 'leave' ? await this.leave() : k === 'name' ? await this.rename() : k === 'out' ? (await $.Cloud.logout(), true) : await this.join();
      b.disabled = false; if (ok) this.draw(el, el.dataset.board);
    });
  },
  async draw(el: any, board: any) {
    const body = el.querySelector('.rk-body'), B = this.BOARDS.find((b: any) => b[0] === board);
    el.dataset.board = board; this.acctDraw(el);
    const can = this.mine().some((r: any) => r.board === board);
    const note = $.Cloud.member() && !can ? `<p class="rk-note">${board === 'career' ? '커리어 저장을 플레이하는 동안' : '판타지 저장을 플레이하는 동안'} 이 랭킹에 기록이 올라갑니다.</p>` : '';
    body.innerHTML = `<p class="rk-desc">${B[2]}</p>${note}<div class="rk-load">불러오는 중…</div>`;
    try {
      if (this.joined()) await this.submit().catch(() => {});
      const [{ rows, total }, me] = await Promise.all([this.top(board), this.myRank(board).catch(() => null)]);
      if (el.dataset.board !== board) return;
      const uid = ($.Cloud.user() || {}).id, team = (r: any) => board === 'career' ? [r.detail && r.detail.tt ? `🎖 ${r.detail.tt}` : '', r.detail && r.detail.s ? `감독 ${r.detail.s}시즌` : ''].filter(Boolean).join(' · ') : (r.detail && r.detail.tn) || ((this.team(r.team) || {}).short) || '';
      const cr = board === 'career', T = (r: any, i: any) => this.tier(r.score, i + 1);
      const tg = (t: any) => `<span class="rk-tg" style="--tc:${t.color}">${$.UI.esc(t.short)}</span>`;
      const pod = (r: any, i: any) => { if (!r) return '<div class="rk-pd empty"></div>'; const [a, b] = this.fmt(board, r), t = cr && T(r, i); return `<div class="rk-pd p${i + 1}${r.user_id === uid ? ' me' : ''}${t ? ` t-${t.k}` : ''}"${t ? ` style="--tc:${t.color}"` : ''}><span class="rk-medal">${i + 1}</span>${this.avatar(r.name)}<b>${$.UI.esc(r.name)}</b>${t ? tg(t) : ''}<small>${$.UI.esc(team(r))}</small><em>${a}</em><span class="rk-sub">${$.UI.esc(b)}</span></div>`; };
      const row = (r: any, i: any) => { const [a, b] = this.fmt(board, r), t = cr && T(r, i); return `<li class="${r.user_id === uid ? 'me' : ''}"><b class="rk-n">${i + 1}</b>${t ? this.emblem(t) : ''}<span class="rk-name">${$.UI.esc(r.name)}${t ? tg(t) : ''}<small>${$.UI.esc(team(r))}</small></span><span class="rk-sc"><b>${a}</b><small>${$.UI.esc(b)}</small></span></li>`; };
      const mineCard = cr ? this.myTier(me, total) : me ? `<div class="rk-me"><span>내 순위</span><b>${me.rank}<small>위</small></b><span>${this.fmt(board, me)[0]} · 참여 ${total.toLocaleString('ko-KR')}명 중</span></div>` : '';
      body.innerHTML = `<p class="rk-desc">${B[2]} · 참여 ${total.toLocaleString('ko-KR')}명</p>${note}${mineCard}${cr ? this.legend() : ''}`
        + (rows.length ? `<div class="rk-podium">${pod(rows[1], 1)}${pod(rows[0], 0)}${pod(rows[2], 2)}</div>${rows.length > 3 ? `<ol class="rk-list" start="4">${rows.slice(3).map((r: any, i: any) => row(r, i + 3)).join('')}</ol>` : ''}`
          : `<div class="rk-load">아직 기록이 없습니다. ${$.Cloud.member() ? '게임을 진행하면 첫 번째로 올라갑니다!' : '로그인하고 첫 번째로 올라가 보세요!'}</div>`);
    } catch (e: any) { if (el.dataset.board === board) body.innerHTML = `<p class="rk-desc">${B[2]}</p><div class="rk-load">랭킹을 불러오지 못했습니다: ${$.UI.esc(e.message)}</div>`; }
  },
  // 커리어: 내 티어 카드 (지금 저장 점수 → 다음 단계까지)
  myTier(me: any, total: any) {
    const C = this.careerScore(), score = C ? C.score : me ? Number(me.score) : null; if (score == null) return '';
    const t = this.tier(score, me && me.rank), pct = t.div ? t.lp : 100;
    return `<div class="rk-mt" style="--tc:${t.color}">${this.emblem(t, 'lg')}<div class="rk-mt-in"><small>내 감독 티어</small><b>${$.UI.esc(t.short)}${t.div ? ` <em>${t.lp}LP</em>` : ` <em>${t.lp.toLocaleString('ko-KR')}LP</em>`}</b>
      <i class="rk-mt-bar"><u style="width:${pct}%"></u></i><span>${t.next ? `${$.UI.esc(t.next)}까지 ${t.need.toLocaleString('ko-KR')}점` : t.k === 'master' ? '10위 안에 들면 그랜드마스터 · 3위 안은 챌린저' : '최상위 티어'} · 감독 점수 ${score.toLocaleString('ko-KR')}${me ? ` · ${me.rank}위 / ${total.toLocaleString('ko-KR')}명` : ''}</span></div></div>`;
  },
  legend() {
    return `<div class="rk-leg">${this.TIERS.map((x: any) => { const t: Dict = { k: x[0], name: x[1], short: x[1], color: x[3] }; return `<span>${this.emblem(t)}<small>${x[2] ? (x[2] >= 10000 ? `${x[2] / 10000}만` : x[2].toLocaleString('ko-KR')) : '0'}</small></span>`; }).join('')}${this.TOP.map((x: any) => `<span>${this.emblem({ k: x[0], name: x[1], short: x[1], color: x[3] })}<small>${x[2]}위</small></span>`).join('')}</div>`;
  },
  // 판타지 온라인 대련 화면 위쪽 한 줄
  box(board: any) {
    if (!this.on()) return '';
    const F = this.fz() ? Fantasy.F() : null, d = (F && F.duel) || { w: 0, l: 0 };
    return `<div class="card cl-acct rk-box"><span>🏆 대련 전적 <b>${d.w}승 ${d.l}패</b>${this.joined() ? ' · 랭킹 참여 중' : $.Cloud.member() ? '' : ' · 로그인하면 랭킹에 자동 등록'}</span><button class="btn-ghost sm" data-rk-open="${board}">랭킹 보기</button></div>`;
  },
  bind(el: any) { el.querySelectorAll('[data-rk-open]').forEach((b: any) => b.onclick = () => this.open(b.dataset.rkOpen)); },
};

// ---------- js/wallet.js ----------
export const Wallet: Dict = {
  ok: false,   // 서버 지갑이 한 번이라도 응답했나 (그 전에는 서버 경로를 쓰지 않는다 — SQL이 없는 서버에서 첫 시도가 실패하지 않게)
  off: false, last: null, _busy: null, _seen: typeof WeakSet !== 'undefined' ? new WeakSet() : new Set(),
  F() { const F = $.App.state && $.App.state.fantasy; return F && typeof F === 'object' && !F.admin ? F : null; },
  can() { return !this.off && typeof $.Cloud !== 'undefined' && $.Cloud.on() && !!this.F(); },   // 서버를 써 볼 수 있나
  live() { return this.ok && this.can(); },   // 서버 지갑이 확인됨
  q(F: any) { return (F._wq ||= []); },   // 아직 서버가 확인하지 않은 받기 (세이브에 함께 저장)
  pend(F: any) { return this.q(F).reduce((s: any, x: any) => s + x.a, 0); },
  missing(e: any) { return /fz_coin|fz_wallet|Could not find the function|does not exist|schema cache|익명 계정이 꺼져|온라인 계정이 꺼져/i.test(String((e && e.message) || e)); },
  show(F: any, server: any) { if (Number.isFinite(server)) { this.last = server; F.coins = server + this.pend(F); } },
  // 받기: 화면에는 바로, 서버에는 뒤에서
  gain(a: any, reason: any, ref: any = '') {
    const F = this.F(); a = Math.round(+a || 0); if (!F || a <= 0) return;
    F.coins = (F.coins || 0) + a;
    // 서버 확인 전 · 연결이 끊겨도 쌓아 두고(세이브에 저장), 연결되면 보낸다
    this.q(F).push({ r: reason, a, ref: String(ref || (reason === 'dup' ? Date.now().toString(36) + Math.random().toString(36).slice(2, 6) : '')) });
    clearTimeout(this._t); this._t = setTimeout(() => this.flush(), 300);
  },
  // 쓰기: 서버가 확인해야 true
  async spend(cost: any, reason: any, ref: any = '') {
    const F = this.F(); cost = Math.round(+cost || 0); if (!F) return true;
    if (this.can() && !this.ok) await this.sync();   // 아직 서버 확인 전이면 먼저
    if (!this.live()) {
      if (this.can() && !this.ok) { $.UI.toast('서버에 연결할 수 없어 코인을 쓸 수 없어요 — 연결된 뒤 다시 시도해 주세요', 4000); return false; }
      $.UI.toast('서버에 연결할 수 없어 코인을 쓸 수 없어요 — 연결된 뒤 다시 시도해 주세요', 4000); return false; }
    try {
      await this.flush(true);
      const d = await $.Cloud.call('fz_coin', { p_reason: reason, p_amount: -cost, p_ref: String(ref) });
      this.show(F, d && d.coins);
      if (!d || !d.ok) { $.UI.toast(d && d.msg ? d.msg : '코인을 쓸 수 없습니다'); return false; }
      return true;
    } catch (e: any) {
      $.UI.toast('서버에 연결할 수 없어 코인을 쓸 수 없어요 — 연결된 뒤 다시 시도해 주세요', 4000); return false;
    }
  },
  // 쌓인 받기를 서버에 보낸다 (순서대로 · 끊기면 멈춤)
  flush(wait: any) {
    if (this._busy) return this._busy;
    const F = this.F(); if (!this.live() || !F) return Promise.resolve();
    this._busy = (async () => {
      try {
        await $.Cloud.ensure();
        const Q = this.q(F);
        while (Q.length) {
          const x = Q[0];
          const d = await $.Cloud.call('fz_coin', { p_reason: x.r, p_amount: x.a, p_ref: x.ref });
          Q.shift();   // 받음 · 이미 받음 · 거절 모두 끝난 것 (거절은 서버가 의심 기록)
          if (d && Number.isFinite(d.coins)) this.show(F, d.coins);
        }
      } catch (e: any) {}   // 끊기면 그대로 두었다가 다음에
      finally { this._busy = null; }
    })();
    return this._busy;
  },
  // 서버 잔액으로 맞추기 (처음 한 번은 지금 세이브의 코인을 서버로 옮긴다 — 서버가 처음일 때만 쓴다)
  async sync() {
    const F = this.F(); if (!this.can() || !F) return;
    try {
      await $.Cloud.ensure();
      const d = await $.Cloud.call('fz_wallet_get', { p_init: Math.max(0, Math.round((F.coins || 0) - this.pend(F))) });
      if (d && d.ok) this.ok = true;
      this.show(F, d && d.coins);
      await this.flush(true);
    } catch (e: any) {}
  },
  // 새 판타지: 서버 지갑도 50,000으로
  async reset() {
    const F = this.F(); if (!this.can() || !F) return;
    F._wq = [];
    try { await $.Cloud.ensure(); const d = await $.Cloud.call('fz_wallet_reset'); this.show(F, d && d.coins); } catch (e: any) {}
  },
};

// ---------- js/fzsrv.js ----------
export const FzSrv: Dict = {
  ok: false,   // 서버(fz_state)가 한 번이라도 응답했나 — 그 전에는 브라우저 경로 (SQL이 없는 서버에서 첫 시도가 실패하지 않게)
  on() { return this.ok && typeof Wallet !== 'undefined' && Wallet.live() && !Wallet.off2; },
  F() { return typeof Wallet !== 'undefined' ? Wallet.F() : null; },
  async call(fn: any, args: any) { await $.Cloud.ensure(); return $.Cloud.call(fn, args || {}); },
  bad(e: any) {
    if (typeof Wallet !== 'undefined' && Wallet.missing(e)) { return '서버 준비 중 — 잠시 뒤 다시 시도해 주세요'; }
    return '서버에 연결할 수 없어요 — 연결된 뒤 다시 시도해 주세요';
  },
  // 한국 시간 기준 월요일 0시 (YYYY-MM-DD) · 주 번호
  kst() { return new Date(Date.now() + 9 * 36e5); },
  monday() { const d = this.kst(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7))).toISOString().slice(0, 10); },
  weekNo() { return Math.floor((Math.floor((Date.now() + 9 * 36e5) / 864e5) + 3) / 7); },

  // ---------- 서버 → 화면 ----------
  apply(S: any) {
    const F = this.F(); if (!F || !S || !S.ok) return;
    const B = S.bal || {};
    if (B.prot != null) F.prot = +B.prot;
    ['rs27', 'puz'].forEach((id: any) => {
      if (typeof FzEvent === 'undefined' || !FzEvent.ev(id)) return;
      const X = FzEvent.st(id);
      if (B['tok:' + id] != null) X.tok = +B['tok:' + id];
      const C = (S.claims || []).filter((c: any) => c.ev === id);
      if (X.d.day === S.rday) { X.d.got = {}; C.filter((c: any) => c.kind === 'd').forEach((c: any) => { X.d.got[c.idx] = 1; }); }
      if (X.w.wk === S.week) { X.w.got = {}; C.filter((c: any) => c.kind === 'w').forEach((c: any) => { X.w.got[c.idx] = 1; }); }
      const Bu = (S.buys || []).filter((b: any) => b.ev === id);
      if (X.buy.wk === S.week) { X.buy.n = {}; Bu.filter((b: any) => b.period === S.week).forEach((b: any) => { X.buy.n[b.item] = b.n; }); }
      X.once = {}; Bu.filter((b: any) => b.period === 'once').forEach((b: any) => { X.once[b.item] = b.n; });
    });
    if (typeof Packs !== 'undefined') { const u: Dict = { wk: Packs.week() }; Object.entries(S.packs || {}).forEach(([k, n]: any) => { u[k] = n; }); Packs.used = u; }
    if (S.puzzle) { const P = (F.puzzle ||= { have: {} }); P.have = { ...(S.puzzle.have || {}) }; P.rew = { ...(S.puzzle.rew || {}) }; }
    try { if (typeof FzEvent !== 'undefined') FzEvent.badge(); } catch (e: any) {}
  },
  // 맞추기: 처음이면 세이브의 보호권 · 토큰 · 퍼즐을 서버로 옮긴다
  async sync() {
    const F = this.F(); if (typeof Wallet === 'undefined' || !Wallet.live() || Wallet.off2 || !F) return;
    try {
      let S = await this.call('fz_state');
      if (S && !S.inited) {
        const tok: Dict = {}; ['rs27', 'puz'].forEach((id: any) => { const X = (F.evx || {})[id]; if (X) tok[id] = Math.max(0, Math.round(X.tok || 0)); });
        await this.call('fz_bal_init', { p_prot: Math.max(0, Math.round(F.prot || 0)), p_tok: tok });
        if (F.puzzle) await this.call('fz_puz_init', { p_have: F.puzzle.have || {}, p_rew: F.puzzle.rew || {} });
        S = await this.call('fz_state');
      }
      if (S && S.ok) this.ok = true;
      this.apply(S);
    } catch (e: any) {}
  },

  // ---------- 보호권 ----------
  prot(reason: any, n: any, ref: any) {
    const F = this.F(); if (!F || !n) return;
    F.prot = Math.max(0, (F.prot || 0) + (reason === 'use' ? -1 : n));   // 화면은 바로 (서버 답으로 다시 맞춘다)
    if (!this.on()) return;
    this.call('fz_prot', { p_reason: reason, p_n: reason === 'use' ? 1 : n, p_ref: String(ref || '') }).then((d: any) => { if (d && d.prot != null) F.prot = +d.prot; }).catch(() => {});
  },

  // ---------- 이벤트 미션 · 상점 · 교환 ----------
  async claim(ev: any, kind: any, i: any, X: any, m: any, after: any) {
    try {
      const d = await this.call('fz_ev_claim', { p_ev: ev, p_kind: kind, p_idx: i });
      if (!d || !d.ok) { if (d && d.dup) (kind === 'daily' ? X.d : X.w).got[i] = 1; $.UI.toast(d && d.msg ? d.msg : '받을 수 없습니다'); return after && after(); }
      (kind === 'daily' ? X.d : X.w).got[i] = 1;
      if (kind === 'daily' && m.k === 'all') X.w.c.days = (X.w.c.days || 0) + 1;
      if (d.bal != null) X.tok = +d.bal;
      if (d.tok) $.UI.toast(ev === 'puz' ? `미션 보상 — 퍼즐 토큰 +${d.tok}` : `미션 보상 🎟 +${d.tok}`);
      FzEvent.save(); FzEvent.badge();
      if (d.pack) return FzEvent.openPack(d.pack, after);
      return after && after();
    } catch (e: any) { $.UI.toast(this.bad(e), 3500); }
  },
  async buy(ev: any, it: any, X: any, b: any, after: any) {
    if (b) b.disabled = true;
    try {
      const d = await this.call('fz_ev_buy', { p_ev: ev, p_item: it.id });
      if (!d || !d.ok) { $.UI.toast(d && d.msg ? d.msg : '살 수 없습니다'); this.sync(); return after && after(); }
      if (d.bal != null) X.tok = +d.bal;
      const n = it.once ? (X.once[it.id] || 0) : (X.buy.n[it.id] || 0); if (it.once) X.once[it.id] = n + 1; else X.buy.n[it.id] = n + 1;
      if (d.prot) { const F = this.F(); if (F && d.protBal != null) F.prot = +d.protBal; FzEvent.save(); $.UI.toast(`강화 보호권 +${d.prot}`); return after && after(); }
      FzEvent.save(); return d.pack ? FzEvent.openPack(d.pack, after) : after && after();
    } catch (e: any) { $.UI.toast(this.bad(e), 3500); if (b) b.disabled = false; }
  },
  // 교환: 서버가 토큰 · 보호권을 준 뒤에 카드를 뺀다
  async trade(c: any, how: any, after: any) {
    const F = this.F(); if (!F) return;
    try {
      const d = await this.call('fz_ev_trade', { p_ev: 'rs27', p_ovr: c.ovr, p_how: how });
      if (!d || !d.ok) { $.UI.toast(d && d.msg ? d.msg : '교환할 수 없습니다'); return after && after(); }
      F.cards = F.cards.filter((x: any) => x !== c); delete Fantasy._cl['fz-' + c.uid]; F.staff = F.staff.filter((x: any) => x !== c.uid);
      if (d.tok) { FzEvent.st('rs27').tok = +d.bal; $.UI.toast(`${c.name} RS27 → 🎟 +${d.tok}`); } else { F.prot = +d.protBal; $.UI.toast(`${c.name} RS27 → 🛡 강화 보호권 +${d.prot}`); }
      try { typeof $.Act !== 'undefined' && $.Act.ev('trade', d.tok ? 'token' : 'prot', 1, 0, `교환 · RS27 ${c.name} (OVR ${c.ovr}) → ${d.tok ? `이벤트 토큰 🎟 ${d.tok}` : `강화 보호권 ${d.prot}장`}`); } catch (x: any) {}
      if ($.App.careerActive) $.SaveSystem.commit(); else FzEvent.save();
      return after && after();
    } catch (e: any) { $.UI.toast(this.bad(e), 3500); }
  },
  // 이벤트 끝: 남은 토큰 → 코인 (서버가 계산)
  async settle() {
    if (typeof FzEvent === 'undefined') return; const t = FzEvent.rday();
    for (const e of [...FzEvent.EVS, FzEvent.PUZ_EV]) {
      if (t <= e.until) continue; const F = this.F(), X = (F.evx || {})[e.id]; if (X && X.conv) continue;
      try {
        const d = await this.call('fz_ev_settle', { p_ev: e.id });
        if (X) { X.conv = 1; X.tok = 0; }
        if (d && d.ok && d.coins) {
          if (d.bal != null) Wallet.show(F, +d.bal);
          $.UI.toast(`${e.name} 이벤트 종료 — 남은 토큰을 🪙 ${Number(d.coins).toLocaleString()}로 바꿨어요`, 4500);
          if (typeof $.Inbox !== 'undefined') $.Inbox.push({ from: { name: '판타지', role: 'coach' }, subject: `${e.name} 이벤트 종료`, link: 'fantasy-shop', body: `${e.title} 이벤트가 끝났습니다. 남은 이벤트 토큰을 🪙 ${Number(d.coins).toLocaleString()}(토큰 1개당 ${e.conv})으로 바꿔 드렸어요.` });
        }
        FzEvent.save();
      } catch (x: any) {}
    }
  },

  // ---------- 퍼즐 ----------
  async puzBuy(n: any) {
    const F = this.F();
    try {
      const d = await this.call('fz_puz_buy', { p_n: n });
      if (d && d.coins != null) Wallet.show(F, +d.coins);
      if (!d || !d.ok) { $.UI.toast(d && d.msg ? d.msg : '살 수 없습니다'); return false; }
      FzEvent.st('puz').tok = +d.tok; return 'srv';
    } catch (e: any) { $.UI.toast(this.bad(e), 3500); return false; }
  },
  async puzPull(n: any) {
    const F = this.F();
    try {
      const d = await this.call('fz_puz_pull', { p_n: n });
      if (!d || !d.ok) { $.UI.toast(d && d.msg ? d.msg : '뽑을 수 없습니다'); return null; }
      const P = (F.puzzle ||= { have: {} }); P.have = { ...d.have }; FzEvent.st('puz').tok = +d.tok;
      const out = d.out || [], PL = (P.pulled ||= {}); out.forEach((o: any) => { PL[o.k] = (PL[o.k] || 0) + 1; });   // 뽑은 기록 (화면용)
      out.coin = d.coin || 0; if (d.coins != null) Wallet.show(F, +d.coins);
      const g = FzEvent.puzReward(true); out.push(...g); out.rw = g.rw;
      Fantasy.saveSoon(); return out;
    } catch (e: any) { $.UI.toast(this.bad(e), 3500); return null; }
  },
  async puzFill(bi: any, k: any) {
    const F = this.F();
    try {
      const d = await this.call('fz_puz_fill', { p_bi: bi, p_k: k });
      if (!d || !d.ok) { if (d && d.msg) $.UI.toast(d.msg); return false; }
      F.puzzle.have = { ...d.have }; FzEvent.puzReward(); Fantasy.saveSoon(); return true;
    } catch (e: any) { $.UI.toast(this.bad(e), 3500); return false; }
  },
  async puzClaim(bi: any, after: any) {
    const F = this.F(), P = F.puzzle;
    try {
      const d = await this.call('fz_puz_claim', { p_b: String(bi) });
      if (!d || !d.ok) { $.UI.toast(d && d.msg ? d.msg : '받을 수 없습니다'); return after && after(); }
      const rw = (P.rew ||= {}); rw[bi] = 1;
      if (bi !== 'sp') { P.have[`4-${bi + 2}`] = 1; $.UI.toast('🧩 비밀 조각 획득! (스페셜 퍼즐판)', 3000);
        if (FzEvent.puzSpFull() && !rw.sp) setTimeout(() => $.UI.toast('✦ 스페셜 퍼즐판 완성! 획득을 눌러 보상을 받으세요', 4000), 1200); }
      FzEvent.save();
      if (d.pack && d.n) return FzEvent.puzOpenMany(d.pack, d.n, after);
      return after && after();
    } catch (e: any) { $.UI.toast(this.bad(e), 3500); }
  },
};

// ---------- js/fzverify.js ----------
export const FzVer: Dict = {
  ok: false,   // 서버에 검증 SQL이 있음 (fz_state2가 응답)
  on() { return this.ok && typeof FzSrv !== 'undefined' && FzSrv.on(); },
  kind(o: any) { return o.mat ? 'mat' : o.staff ? 'staff' : o.icon ? 'icon' : o.rs ? 'rs' : 'live'; },
  // 받기 (뒤에서 순서대로 보낸다 — js/wallet.js 대기열)
  rpc(fn: any, args: any, coins: any = 0) {
    const F = Wallet.F(); if (!F) return;
    if (coins) F.coins = (F.coins || 0) + coins;
    Wallet.q(F).push({ fn, args, a: coins });
    clearTimeout(Wallet._t); Wallet._t = setTimeout(() => Wallet.flush(), 300);
  },
  match(mid: any, won: any, amt: any) { this.rpc('fz_match_reward', { p_mid: mid, p_won: !!won }, amt); },   // 서버 전용: 연결 전이면 모아 두었다가 보낸다
  prize(ev: any, place: any, n: any, coins: any, prot: any) {
    const F = Wallet.F(); if (F && prot) F.prot = (F.prot || 0) + prot;   // 화면은 바로 (서버 답으로 다시 맞춘다)
    this.rpc('fz_prize', { p_ev: ev, p_place: place, p_n: n }, coins);
  },
  scrim(id: any, w: any, l: any, coins: any) { this.rpc('fz_scrim', { p_id: id, p_w: w, p_l: l }, coins); },
  card(o: any) { if (this.on() && Wallet.F()) this.rpc('fz_cards_add', { p_cards: [{ u: o.uid, id: o.id, k: this.kind(o) }] }, 0); },
  // 판매: 서버가 확인하고 판매가를 정한 뒤 done(받은 코인)
  async sell(cards: any, done: any) {
    const F = Wallet.F();
    try {
      await Wallet.flush(true);   // 방금 얻은 카드 기록이 먼저 가게
      const d = await FzSrv.call('fz_sell', { p_cuids: cards.map((c: any) => c.uid) });
      if (d && d.coins != null) Wallet.show(F, +d.coins);
      if (!d || !d.ok) { $.UI.toast(d && d.msg ? d.msg : '팔 수 없습니다', 3500); return; }
      cards.forEach((c: any) => { try { typeof $.Act !== 'undefined' && $.Act.gain('sell', 0, `${c.name} 카드 판매`); } catch (x: any) {} });
      done(d.add);
    } catch (e: any) { $.UI.toast(FzSrv.bad(e), 3500); }
  },
  // 강화: 서버 결과 { success, keep, lv, prot, chance }
  async up(c: any, sel: any, guard: any) {
    try {
      await Wallet.flush(true);
      const F = Wallet.F();
      const d = await FzSrv.call('fz_up', { p_cuid: c.uid, p_mats: sel, p_guard: !!guard, p_staff: (F.staff || []).slice(0, 3) });
      if (!d || !d.ok) { $.UI.toast(d && d.msg ? d.msg : '강화할 수 없습니다', 3500); return null; }
      return d;
    } catch (e: any) { $.UI.toast(FzSrv.bad(e), 3500); return null; }
  },
  // 서버 → 화면: 서버 기록의 강화 단계
  apply(S: any) {
    const F = Wallet.F(); if (!F || !S || !S.cards) return;
    F.cards.forEach((c: any) => { const k = S.cards[c.uid]; if (k) { if (k.lv) c.lv = k.lv; else delete c.lv; } });
  },
  // 처음: 세이브 카드 옮기기 · 리그 정하기
  async setup(S: any) {
    const F = Wallet.F(); if (!F) return;
    if (!S.league) { const t = $.App.db && $.App.db.teams.find((x: any) => x.id === F.team); if (t && t.league) await FzSrv.call('fz_league', { p_league: t.league }); }
    if (!S.cardsIn) await FzSrv.call('fz_cards_migrate', { p_cards: (F.cards || []).map((c: any) => ({ u: c.uid, id: c.id, k: this.kind(c), o: c.ovr, lv: c.lv || 0 })) });
  },
};

// ---------- js/fzdraw.js ----------
export const FzDraw: Dict = {
  ok: false,   // 서버에 뽑기 SQL이 있음 (fz_state3가 응답)
  on() { return this.ok && typeof FzVer !== 'undefined' && FzVer.on(); },
  // 서버 카드 { id, k, u } → 게임 카드 (카드 목록에서 찾아 번호 _u를 붙인다)
  card(x: any) {
    const P = Packs.pool(); let c: any = null;
    if (x.k === 'mat') c = Packs.matOf(x.id);
    else if (x.k === 'staff') c = P.staff.find((s: any) => s.id === x.id);
    else c = P.all.find((s: any) => s.id === x.id && (x.k === 'icon') === !!s.icon && (x.k === 'rs') === !!s.rs);
    return c ? { ...c, _u: x.u } : null;
  },
  cards(L: any) { return (L || []).map((x: any) => this.card(x)).filter(Boolean); },
  show(d: any) {
    const F = Wallet.F(); if (!F || !d) return;
    if (d.coins != null) Wallet.show(F, +d.coins);
    if (d.pity) Packs.pity = { ...Packs.pity, ...d.pity };
  },
  fail(d: any, e: any) { $.UI.toast(e ? FzSrv.bad(e) : d && d.msg ? d.msg : '열 수 없습니다', 3500); },
  // 상점에서 사서 열기
  async buy(pk: any, x: any, after: any) {
    try {
      await Wallet.flush(true);
      const choose = pk.choose === 'role' ? pk.role : pk.choose === 'league' ? pk.league : pk.choose === 'field' ? pk.field : null;
      const d = await FzSrv.call('fz_open', { p_pack: pk.id, p_choose: choose, p_x: x === 10 ? 10 : 1 });
      this.show(d);
      if (!d || !d.ok) return this.fail(d);
      if (pk.limit) Packs.used[pk.id] = Packs.usedN(pk) + 1;
      if (pk.total) Packs.totAdd(pk);
      try { if (typeof FzEvent !== 'undefined') FzEvent.hit('pack', x === 10 ? 10 : 1); } catch (e: any) {}
      PackFX.sfx('open');
      const cs = this.cards(d.cards);
      if (d.scout) return this.scout(pk, cs, after);
      Fantasy.gain(cs);
      Packs.play(x === 10 ? { ...pk, bulkOf: 10 } : pk, cs, after ? () => after() : undefined);
    } catch (e: any) { this.fail(null, e); }
  },
  // 받은 팩 열기 (보상 · 미션 · 퍼즐 · 상점 토큰 팩). before: 열기 성공 뒤 (보상 팩 목록에서 빼기 등)
  async ent(pack: any, n: any = 1, after: any, before: any) {
    try {
      await Wallet.flush(true);
      const d = await FzSrv.call('fz_open_ent', { p_pack: pack, p_n: n, p_choose: null });
      if (!d || !d.ok) { this.fail(d); if (after) after(); return; }
      if (before) before();
      try { if (typeof FzEvent !== 'undefined') FzEvent.hit('pack', n); } catch (e: any) {}
      PackFX.sfx('open');
      const pk = Packs.mk(pack) || { id: pack, name: '팩', n: 1 }, cs = this.cards(d.cards);
      if (d.scout) return this.scout(pk, cs, after);
      Fantasy.gain(cs); FzEvent.save();
      Packs.play(n > 1 ? { ...pk, bulkOf: n } : pk, cs, () => { if (after) after(); });
    } catch (e: any) { this.fail(null, e); if (after) after(); }
  },
  // 스카우트: 서버에 맡긴 3장 중 1장
  scout(pk: any, cs: any, after: any) {
    Fantasy.pendScout(pk, cs);
    Packs.play(pk, cs, (sel: any) => this.pick(cs.indexOf(sel[0]), after));
  },
  async pick(i: any, after: any) {
    try {
      const d = await FzSrv.call('fz_scout_pick', { p_i: i });
      if (!d || !d.ok) { this.fail(d); return after && after(); }
      Fantasy.gain(this.cards(d.cards)); Fantasy.pendScout(null);
      if (after) after();
    } catch (e: any) { this.fail(null, e); }
  },
  resumeScout(after: any) {
    const F = Wallet.F(); if (!F || !F.scout) return false;
    const pk = F.scout.pk, cs = F.scout.ids.map((x: any) => Fantasy.findCard(x)).filter(Boolean);
    if (cs.length !== F.scout.ids.length) { Fantasy.pendScout(null); return false; }
    Packs.play(pk, cs, (sel: any) => this.pick(cs.indexOf(sel[0]), after)); return true;
  },
  // 승리 재료: 경기 보상(서버 확인)이 끝난 뒤 이긴 수만큼
  async winMats(w: any) {
    const F = Wallet.F(); if (!F) return;
    if (!this.on()) { F._mw = (F._mw || 0) + w; return; }   // 서버 연결 전: 모아 두었다가 연결되면
    try {
      await Wallet.flush(true);
      const d = await FzSrv.call('fz_open_ent', { p_pack: 'mat-win', p_n: w, p_choose: null });
      if (!d || !d.ok) return;
      const cs = this.cards(d.cards); Fantasy.gain(cs);
      if (cs.length) $.UI.toast(`재료 카드 ${cs.map((c: any) => Packs.MAT[c.mat][0]).join(' · ')}`, 3000);
    } catch (e: any) {}
  },
  // ---------- 창단 ----------
  //   '창단하기'를 누르면 서버에 새 판타지 지갑(코인 50,000 · 스타터 팩 6개 · 행운 라인)을 만든다 (서버를 쓸 수 있을 때만)
  async found(S: any) {
    if (S.srv) return;
    try {
      if (typeof $.Cloud === 'undefined' || !$.Cloud.on() || Wallet.off) return;
      await $.Cloud.ensure();
      const st = await $.Cloud.call('fz_state3'); if (!st || !st.ok) return;
      const d = await $.Cloud.call('fz_wallet_reset'); if (!d || !d.ok) return;
      const t = $.App.db.teams.find((x: any) => x.id === S.team); if (t && t.league) await $.Cloud.call('fz_league', { p_league: t.league });
      S.srv = 1; S.lucky = d.lucky;   // 행운 라인(80+ 확정)도 서버가 정한다
    } catch (e: any) { /* 서버를 못 쓰면 예전처럼 브라우저가 뽑는다 */ }
  },
  async setupOpen(id: any, after: any) {
    const S = Fantasy.S, key = id === 'staff-start' ? 'STAFF' : id.slice(6);
    try {
      const d = await $.Cloud.call('fz_open_ent', { p_pack: id, p_n: 1, p_choose: null });
      if (!d || !d.ok) { this.fail(d); return after && after(); }
      const got = this.cards(d.cards); if (got[0]) { if (key === 'STAFF') S.staff = got; else S.slots[key] = got[0]; } Fantasy.setupSave();
      Packs.play(Packs.mk(id), got, () => { if (Fantasy.ov) Fantasy.draw(); if (after) after(); });
    } catch (e: any) { this.fail(null, e); if (after) after(); }
  },
};

// ---------- js/guard.js ----------
export const Guard: Dict = {
  SALT: 'lm27·seal·2.0.4',
  OWN: /\/(js\/[\w./-]+|next-build\/game)\.js/,   // 게임 스크립트에서 온 호출인지 (콘솔 · 북마클릿 · 확장 프로그램은 이 주소가 없다). 새 구조는 next-build/game.js
  sent: {},
  //   자기 자리(fromGame · 값 지키기 set)는 뺀다: 옛 구조는 guard.js 주소로 뺐지만 새 구조는 모두 game.js라 자리 순서로 뺀다 (fromGame 다음 줄이 set)
  fromGame() { const L = String(new Error().stack || '').split('\n'), i = L.findIndex((l: any) => /fromGame/.test(l)); return (i >= 0 ? L.slice(i + 2) : L.filter((l: any) => !/guard\.js/.test(l))).some((l: any) => this.OWN.test(l)); },
  F() { const F = $.App.state && $.App.state.fantasy; return F && typeof F === 'object' ? F : null; },
  // 조작 흔적 남기기 · 알리기 (같은 종류는 한 번)
  hit(F: any, kind: any, detail: any) {
    if (!F || F.admin) return;
    if (!F._tp && kind !== 'bad_card') F._tp = kind;   // 이상한 카드는 서버에 기록만 (랭킹은 그대로)
    if (this.sent[kind]) return; this.sent[kind] = 1;
    try {
      if (typeof $.Cloud === 'undefined' || !$.Cloud.on()) return;
      fetch(`${$.Cloud.URL}/rest/v1/rpc/report_flag`, { method: 'POST', headers: { apikey: $.Cloud.KEY, 'Content-Type': 'application/json', ...(typeof $.Play !== 'undefined' && $.Play.auth ? $.Play.auth() : {}) },
        body: JSON.stringify({ p_dev: typeof $.Play !== 'undefined' && $.Play.dev ? $.Play.dev() : null, p_kind: kind, p_detail: detail || {} }) }).catch(() => {});
    } catch (e: any) {}
  },
  // 값 지키기: 게임 코드가 바꾸는 것만 받아들인다
  watch(o: any, key: any, F: any, kind: any) {
    const d = Object.getOwnPropertyDescriptor(o, key); if (d && (d.get || !d.configurable)) return;
    let v = d ? d.value : undefined; const self = this;
    Object.defineProperty(o, key, { configurable: true, enumerable: true,
      get() { return v; },
      set(x: any) {
        if (x !== v && !self.fromGame()) { self.hit(F, kind, { key, from: typeof v === 'number' ? v : null, to: typeof x === 'number' ? x : null }); return; }   // 게임 밖에서 바꾸려 하면 받아들이지 않는다 (값은 그대로)
        v = x; if (key === 'duel' && x && typeof x === 'object') self.watchDuel(x, F);
      } });
  },
  watchDuel(D: any, F: any) { if (!D || typeof D !== 'object') return; this.watch(D, 'w', F, 'tamper_duel'); this.watch(D, 'l', F, 'tamper_duel'); },
  // 봉인값: 코인 · 대련 · 카드 번호 · 카드(번호 · id · OVR · 강화 단계) · 조작 표시
  seal(F: any) {
    const C = (F.cards || []).map((c: any) => `${c.uid}:${c.id}:${c.ovr}:${c.lv || 0}`).join(',');
    return $.LMHash(`${this.SALT}|${Math.round(F.coins || 0)}|${(F.duel || {}).w || 0}-${(F.duel || {}).l || 0}|${F.n || 0}|${F._tp || ''}|${C}`).slice(0, 24);
  },
  // 카드 검사: 번호 중복 · 카드 번호 카운터보다 큰 번호 · 강화 단계 범위
  cards(F: any) {
    const seen = new Set(), max = (typeof Fantasy !== 'undefined' && Fantasy.UP ? Fantasy.UP.length - 1 : 10), bad: any[] = [];
    for (const c of F.cards || []) {
      if (!c || seen.has(c.uid) || !(c.uid > 0) || c.uid > (F.n || 0) || (c.lv || 0) < 0 || (c.lv || 0) > max || !(c.ovr >= 0 && c.ovr <= 130)) bad.push(c && c.uid);
      seen.add(c && c.uid);
    }
    if (bad.length) this.hit(F, 'bad_card', { n: bad.length, uid: bad.slice(0, 10) });
  },
  // 처음 보는 판타지 저장: 봉인 확인 → 카드 검사 → 지키기
  seen: typeof WeakSet !== 'undefined' ? new WeakSet() : new Set(),
  arm() {
    const F = this.F(); if (!F || this.seen.has(F)) return; this.seen.add(F);
    if (F.admin) return;
    try {
      if (F._sg && F._sg !== this.seal(F)) this.hit(F, 'tamper_save', { n: (F.cards || []).length });
      this.cards(F);
      this.watch(F, 'coins', F, 'tamper_coins');
      this.watch(F, 'duel', F, 'tamper_duel'); this.watchDuel(F.duel, F);
    } catch (e: any) { console.warn('[guard]', e); }
  },
};

// js/packs.js 자리
export function install1() {
$.Views['career-packs'] = (el: any) => $.Router.go('career-profile');   // 커리어 메뉴의 '팩 미리보기'는 뺐다 (팩은 판타지 상점에서). 예전 링크는 프로필로

document.addEventListener('click', (e: any) => {
  if (e.defaultPrevented || e.target.closest('.pk-stage, .ip-stage, .ug-stage, button, a, [data-uid]')) return;
  const el = e.target.closest('.pk-card[data-icon], .pk-card[data-live], .pk-card[data-staff]'); if (!el) return;
  Packs.load().then(() => Packs.openAny(el));
});
// 카드 사진 미리 받기 (2.0.4): data-src 사진은 보이는 화면 위아래로 화면 4장 거리 안에 들어오면 받는다
//   (브라우저 기본 loading="lazy"는 거리를 정할 수 없어 크롬 기준 화면 1.5장 정도라, 빠르게 내리면 사진이 잠깐 비었다)
//   스크롤되는 상자(가장 가까운 overflow auto · scroll 조상) 기준으로 잰다. IntersectionObserver가 없는 브라우저는 바로 받는다
(function () {
  const load = (im: any) => { const s = im.getAttribute('data-src'); if (s == null) return; im.removeAttribute('data-src'); im.setAttribute('src', s); };
  if (typeof IntersectionObserver === 'undefined' || typeof MutationObserver === 'undefined') {
    const all = (n: any) => { if (n.nodeType !== 1) return; if (n.hasAttribute && n.hasAttribute('data-src')) load(n); n.querySelectorAll && n.querySelectorAll('img[data-src]').forEach(load); };
    const go = () => { all(document.body); new MutationObserver((ms: any) => ms.forEach((m: any) => m.addedNodes.forEach(all))).observe(document.body, { childList: true, subtree: true }); };
    document.body ? go() : document.addEventListener('DOMContentLoaded', go); return;
  }
  //   재는 대상은 사진이 아니라 카드(내 카드 화면은 카드를 감싼 칸): 화면 밖 카드는 그리기를 건너뛰어(content-visibility) 그 안의 사진으로는 거리를 잴 수 없다
  const IO = new Map(), seen = new WeakSet();
  const rootOf = (el: any) => { for (let x = el.parentElement; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x).overflowY; if (s === 'auto' || s === 'scroll') return x; } return null; };
  const hit = (es: any) => es.forEach((e: any) => { if (!e.isIntersecting) return; const T = e.target; IO.get(T._lzr).unobserve(T); if (T.hasAttribute('data-src')) load(T); T.querySelectorAll('img[data-src]').forEach(load); });
  const obs = (im: any) => {
    const T = im.closest('.fc-grid > div, [data-uid]') || im.closest('.pk-card') || im; if (seen.has(T)) return; seen.add(T);
    const r = rootOf(T); T._lzr = r;
    let io = IO.get(r); if (!io) { io = new IntersectionObserver(hit, { root: r, rootMargin: '400% 0px' }); IO.set(r, io); }
    io.observe(T);
  };
  const scan = (n: any) => { if (n.nodeType !== 1) return; if (n.tagName === 'IMG' && n.hasAttribute('data-src')) obs(n); else if (n.firstElementChild) n.querySelectorAll('img[data-src]').forEach(obs); };
  const go = () => { scan(document.body); new MutationObserver((ms: any) => { for (const m of ms) m.addedNodes.forEach(scan); }).observe(document.body, { childList: true, subtree: true }); };
  document.body ? go() : document.addEventListener('DOMContentLoaded', go);
})();
// 반짝이는 카드(ICON · RS27 94) 렉 줄이기: 화면 밖에 있는 카드는 효과를 멈춘다 (컬렉션처럼 카드가 많은 화면)
(function () {
  if (typeof IntersectionObserver === 'undefined' || typeof MutationObserver === 'undefined') return;
  const io = new IntersectionObserver((es: any) => es.forEach((e: any) => e.target.classList.toggle('fx-off', !e.isIntersecting)), { rootMargin: '100px' });
  const SEL = '.pk-card.t-icon, .pk-card.t-rs', seen = new WeakSet();
  const scan = (root: any) => { if (root.nodeType !== 1) return; if (root.matches && root.matches(SEL) && !seen.has(root)) { seen.add(root); io.observe(root); } root.querySelectorAll && root.querySelectorAll(SEL).forEach((c: any) => { if (!seen.has(c)) { seen.add(c); io.observe(c); } }); };
  const start = () => { scan(document.body); new MutationObserver((ms: any) => ms.forEach((m: any) => m.addedNodes.forEach(scan))).observe(document.body, { childList: true, subtree: true }); };
  document.body ? start() : document.addEventListener('DOMContentLoaded', start);
})();
}
// js/fantasy.js 자리
export function install2() {
// ---------- 커리어 엔진과 연결 ----------
document.addEventListener('DOMContentLoaded', () => {
  if (!flatSquad()) { const ap = $.Squad.apply; $.Squad.apply = function (...a: any[]) { const r = ap.apply(this, a); try { Fantasy.inject(); } catch (e: any) { console.warn('[fantasy]', e); } return r; }; }
  else flags.fzInject = true;   // 선수단 모듈이 있으면 그쪽 apply 끝에서 (squad.ts)
  if (typeof $.Engine !== 'undefined') $.Engine.on(() => { try { Fantasy.daily(); } catch (e: any) { console.warn('[fantasy]', e); } });
  // 판타지에서 끄는 커리어 기능: 이사회(평가 · 회의 · 경질 · 재계약 · 이직 제안) · 트레이드설 · 다른 구단 바이아웃 · 계약 협상
  const off = (O: any, keys: any, msg?: any) => O && keys.forEach((k: any) => { const f = O[k]; if (typeof f === 'function') O[k] = function (...a: any[]) { if (Fantasy.on()) { if (msg) $.UI.toast(msg, 2500); return; } return f.apply(this, a); }; });
  off($.Board, ['fire', 'offersIn', 'monthly', 'meet', 'meetRenew']);
  off(typeof $.BoardMeet !== 'undefined' && $.BoardMeet, ['open', 'ensure']);
  off(typeof $.Trade !== 'undefined' && $.Trade, ['daily', 'rumor', 'propose']);
  off(typeof $.Transfer !== 'undefined' && $.Transfer, ['bidFor']);
  off(typeof $.Neg !== 'undefined' && $.Neg, ['open'], '판타지 모드에서는 계약 협상이 없습니다 — 카드는 팩으로 모읍니다');
  const po = $.Player.open; $.Player.open = function (id: any, ...a: any[]) { if (Fantasy.on() && String(id).startsWith('fz-')) { const c = Fantasy.card(+String(id).slice(3)); if (c) return Fantasy.show(c); } return po.call(this, id, ...a); };   // 내 카드 선수를 누르면 카드 프로필
  // 판타지에서 오지 않는 메시지: 이사회 · 재무 · 스폰서 · 에이전트(계약) · 선수 개인 요청(휴가 · 불만 — 카드는 사람이 아니다) · 2군 · 아카데미 · 유망주
  const ip = $.Inbox.push; $.Inbox.push = function (m: any, ...a: any[]) {
    if (Fantasy.on() && m && ((m.from && ['board', 'agent', 'player'].includes(m.from.role)) || /\[CL\]|2군|콜업|아카데미|유망주|챌린저스|연습생|스폰서|예산|연봉|재계약|계약 만료/.test(m.subject || ''))) return m;
    return ip.call(this, m, ...a);
  };
  const mv = $.Contract.moveTo; $.Contract.moveTo = function (pid: any, to: any) { if (Fantasy.on() && String(pid).startsWith('fz-')) return; return mv.call(this, pid, to); };   // 카드 클론은 어디로도 이적하지 않는다
  // 판타지 카드: 감독 관계 · 팀합(호흡) · 언어 소통이 없다 — 팀합은 모든 카드 조합이 같은 중간값(같이 1년 뛴 수준)으로 고정
  const fz = (p: any) => Fantasy.on() && p && String(p.id).startsWith('fz-');
  if (typeof $.Cond !== 'undefined') {
    const cp = $.Cond.parts; $.Cond.parts = function (p: any, ...a: any[]) { const r = cp.call(this, p, ...a); if (fz(p)) { r.total -= r.rel; r.rel = 0; } return r; };
    const ch = $.Cond.chem; $.Cond.chem = function (line: any, ...a: any[]) { return (line || []).some(fz) ? 7 : ch.call(this, line, ...a); };
    const cm = $.Cond.comm; $.Cond.comm = function (t: any, line: any, ...a: any[]) { return (line || []).some(fz) ? 0 : cm.call(this, t, line, ...a); };
  }
  if (typeof $.Rel !== 'undefined') { const ra = $.Rel.add; $.Rel.add = function (pid: any, ...a: any[]) { if (Fantasy.on() && String(pid).startsWith('fz-')) return; return ra.call(this, pid, ...a); }; }
  // 계속: 판타지는 계약 · 이적 같은 끊김이 없으니 한 번에 최대 한 달 (경기날 · 답해야 하는 메시지에서는 그대로 멈춘다)
  if (typeof $.Engine !== 'undefined') { const md = $.Engine.MAX_DAYS; Object.defineProperty($.Engine, 'MAX_DAYS', { get() { return Fantasy.on() ? 30 : md; }, configurable: true }); 
    const dl = $.Engine.delay; $.Engine.delay = function (k: any, ...x: any[]) { const v = dl.call(this, k, ...x); return Fantasy.on() && k === 'day' ? v * .2 : v; }; }   // 하루 넘기는 연출도 빠르게 (한 달 ≈ 11초)
  const nr = $.Nav.render; $.Nav.render = function (...a: any[]) { Fantasy.nav(); return nr.apply(this, a); };
  // 팩 상점의 코인 · 천장 · 주간 한도는 판타지 저장에 (미리보기는 메모리)
  ['coins', 'pity', 'used'].forEach((k: any) => { let v = Packs[k]; Object.defineProperty(Packs, k, { get() { if (k === 'coins' && Fantasy.admin()) Fantasy.F().coins = Fantasy.INF; return Fantasy.on() ? Fantasy.F()[k] : v; }, set(x: any) { if (Fantasy.on()) Fantasy.F()[k] = x; else v = x; } }); });
  const un = Packs.usedN; Packs.usedN = function (...a: any[]) { return Fantasy.admin() ? 0 : un.apply(this, a); };   // 관리자: 주간 한도 없음
});
// 판타지 스크림 보상: 팀합(케미)이 없는 대신 코인 — 경기 보상(승 6,000 · 패 2,000)보다 적게, 판마다
Fantasy.SCRIM_WIN = 800; Fantasy.SCRIM_LOSS = 300;
if (typeof $.Scrim !== 'undefined') { const sf = $.Scrim.finish; $.Scrim.finish = function (id: any, series: any, ...a: any[]) {
  const s0 = this.find(id), had = s0 && s0.result; const r = sf.call(this, id, series, ...a);
  try {
    if (Fantasy.on() && s0 && !had && s0.result) {
      const F = Fantasy.F(), my = $.App.state.teamId, gs = (series.games || []).filter((x: any) => x.result), w = gs.filter((x: any) => x.result.win === my).length, l = gs.length - w;
      const got = w * Fantasy.SCRIM_WIN + l * Fantasy.SCRIM_LOSS;
      if (got && F) { FzVer.scrim('scrim:' + id, w, l, got); try { typeof $.Act !== 'undefined' && $.Act.gain('scrim', got, `스크림 보상 · ${w}승 ${l}패`); } catch (x: any) {} $.UI.toast(`스크림 보상: ${w}승 ${l}패 → 🪙 +${got.toLocaleString()}`, 3500); }
    }
  } catch (e: any) { console.warn('[fantasy] 스크림 보상', e); }
  return r;
}; }
$.Views['fantasy-club'] = async (el: any) => { await Packs.load(); if (!Fantasy.on()) return $.Router.go('portal-overview'); Fantasy.club(el); Fantasy.resumeScout(() => Fantasy.club(el)); };
$.Views['fantasy-collection'] = async (el: any) => { await Packs.load(); if (!Fantasy.on()) return $.Router.go('portal-overview'); Fantasy.collection(el); };
$.Views['fantasy-shop'] = (el: any) => { if (!Fantasy.on()) return $.Router.go('portal-overview'); Packs.render(el); Fantasy.resumeScout(() => Packs.render(el)); };

// ---------- 이벤트 메뉴 (홈과 판타지 사이): 일일보상 · 쿠폰센터 · 추가 이벤트 ----------
// ---------- 기간 이벤트 (이벤트 › 기간 이벤트): 이벤트마다 탭 하나 (RS27 · 나중에 AP26) ----------
//   미션(일간 5 · 주간 4, 실제 시간 · 일일보상처럼 한국 오전 10시 / 월요일 오전 10시 초기화) → 이벤트 토큰 · RS 팩
//   이벤트 상점: 토큰으로 전용 팩 · 재료 · 강화 보호권 · 교환 탭: RS27 카드 → 토큰 / 강화 보호권
//   기간이 끝나면 남은 토큰은 코인으로 조금 바꿔 준다 (conv: 토큰 1개당 코인)
//   저장: App.state.fantasy.evx[이벤트 id] = { tok, d: { day, c, got }, w: { wk, c, got }, buy: { wk, n }, once, conv }
Object.assign(FzEvent, {
  EVS: [
    { id: 'rs27', name: 'RS27', title: 'RISING STAR 27', from: '2026-12-08', until: '2026-12-22', conv: 10,
      desc: '2027 시즌을 빛낼 유망 신인 24명이 RS27 카드로 출시! 미션으로 이벤트 토큰과 RS27 팩을 모으고, 이벤트 상점에서 전용 팩을 사세요. RS27 카드는 상점의 다른 팩에서도 나옵니다.',
      daily: [
        { k: 'play', n: 1, lb: '공식 경기 1판 치르기', tok: 10 },
        { k: 'win', n: 1, lb: '공식 경기 1승', tok: 10 },
        { k: 'pack', n: 1, lb: '팩 1개 열기', tok: 10 },
        { k: 'up', n: 1, lb: '강화 1번 시도', tok: 10 },
        { k: 'all', lb: '오늘의 미션 4개 모두 완료', pack: 'rs27' },
      ],
      weekly: [
        { k: 'days', n: 5, lb: '일간 미션 5일 모두 완료', tok: 50 },
        { k: 'win', n: 10, lb: '공식 경기 10승', tok: 50 },
        { k: 'pack', n: 10, lb: '팩 10개 열기', tok: 30 },
        { k: 'all', lb: '이번 주 미션 3개 모두 완료', pack: 'rs27-85' },
      ],
      // 이벤트 상점: lim = 주간 한도 · once = 이벤트 기간 한도
      shop: [
        { id: 'p1', pack: 'rs27', tok: 60, lim: 5 },
        { id: 'p2', pack: 'rs27-85', tok: 150, lim: 2 },
        { id: 'p3', pack: 'rs27-pick', tok: 400, once: 1 },
        { id: 'm1', pack: 'mat', tok: 20, lim: 10 },
        { id: 'g1', prot: 1, tok: 40, lim: 5, name: '강화 보호권 1장', desc: '강화에 실패해도 단계가 내려가지 않아요' },
      ],
      // 교환: RS27 카드 1장 → 토큰(이벤트 기간에만) 또는 강화 보호권 (2026-12-09 물가 조정)
      //   예전 값은 RS27 팩(60🎟)을 사서 교환하면 평균 76🎟이 돌아와 토큰이 무한히 불었음
      //   → 팩 값의 약 절반만 돌아오게: RS27 팩 60🎟 → 평균 29🎟 · 85+ 팩 150🎟 → 40🎟 · 84 이하는 보호권 교환 없음
      trade: [[94, 120, 3], [88, 45, 1], [85, 30, 1], [0, 20, 0]],
    },
  ],
  // 행운의 퍼즐판 미션 (상시): 퍼즐 토큰(파란 🎟) 지급 · 토큰 1개 = 퍼즐 조각 팩 1번
  PUZ_EV: { id: 'puz', name: '행운의 퍼즐판', title: 'LUCKY PUZZLE', from: '2026-12-08', until: '2026-12-22', conv: 50,   // 끝나면 남은 퍼즐 토큰 1개당 🪙 50
    daily: [
      { k: 'play', n: 1, lb: '공식 경기 1판 치르기', tok: 1 },
      { k: 'win', n: 1, lb: '공식 경기 1승', tok: 1 },
      { k: 'pack', n: 1, lb: '팩 1개 열기', tok: 1 },
      { k: 'up', n: 1, lb: '강화 1번 시도', tok: 1 },
      { k: 'all', lb: '오늘의 미션 4개 모두 완료', tok: 2 },
    ],
    weekly: [
      { k: 'days', n: 5, lb: '일간 미션 5일 모두 완료', tok: 5 },
      { k: 'win', n: 10, lb: '공식 경기 10승', tok: 3 },
      { k: 'pack', n: 10, lb: '팩 10개 열기', tok: 3 },
      { k: 'all', lb: '이번 주 미션 3개 모두 완료', tok: 5 },
    ] },
  PTK_BUY: [[1, 600], [3, 1800], [5, 2900], [10, 5850]],   // 퍼즐 토큰 코인 구매 [개수, 🪙]
  // 퍼즐판 완성 보상 팩 바로 열기: 받은 보상 팩 목록에서 하나 빼서 바로 연다
  // 보상 팩 눌러 자세히 보기: 무슨 팩인지 · 몇 장 · 확률 보기
  puzPackInfo(gid: any, n: any) {
    const pk = Packs.mk(gid); if (!pk) return;
    const tier = Packs.tierP(pk).map(([t, p]: any) => `<span class="t-${t}">${Packs.TIER_KO[t]} ${Packs.pct(p)}</span>`).join('');
    $.UI.modal({ title: `${$.UI.esc(this.pkLabel(pk))} ×${n}`, body: `<div class="pz-pinfo"><div class="pz-pia">${Packs.packArt(pk)}</div><div>
        <p><b>${$.UI.esc(this.pkLabel(pk))}</b> ${n}개 — 한 팩에 카드 ${pk.n}장${n > 1 ? ` (총 ${pk.n * n}장)` : ''}</p>
        ${pk.desc ? `<p class="pk-note">${$.UI.esc(pk.desc)}</p>` : ''}${pk.fixed && pk.role ? `<p class="pk-note">${$.G.ROLE_KO[pk.role] || pk.role} 포지션 선수만 나와요</p>` : ''}
        <p class="pk-note">등급별 확률 (1장당)</p><div class="pk-odds">${tier}</div></div></div>`,
      actions: [{ label: '선수별 확률 보기', onClick: () => { Packs.showOdds(pk, () => this.puzPackInfo(gid, n)); } }, { label: '닫기', primary: true }] });
  },
  puzGiftN(gid: any) { return (Fantasy.F().gift || []).filter((x: any) => x === gid).length; },
  // 획득: 그 보상 팩을 한꺼번에 모두 연다 (루키 팩 10개 → 한 번에 10개)
  puzOpenGift(gid: any, after: any) {
    const F = Fantasy.F(), G = F.gift || [], n = G.filter((x: any) => x === gid).length; if (!n) return $.UI.toast('이미 받은 보상이에요');
    F.gift = G.filter((x: any) => x !== gid); this.puzOpenMany(gid, n, after);
  },
  puzOpenMany(gid: any, n: any, after: any) {
    if (Fantasy.srvNo()) { const F = Fantasy.F(); (F.gift ||= []).push(...Array(n).fill(gid)); return after && after(); }   // 서버 전용: 보상 팩은 그대로 둔다
    if (FzDraw.on() && !Fantasy.admin()) return FzDraw.ent(gid, n, after);   // 서버가 뽑는다
    const pk = Packs.mk(gid); if (!pk) return after && after();
    if (n === 1) { this.save(); return this.openPack(gid, after); }
    PackFX.sfx('open'); const cs: any[] = []; for (let i = 0; i < n; i++) cs.push(...Packs.open(pk));
    cs.sort((a: any, b: any) => b.ovr - a.ovr); Fantasy.gain(cs); this.save();
    Packs.play({ ...pk, bulkOf: n }, cs, () => { if (after) after(); });
  },
  ptkBuyHtml(F: any, X: any) {
    return `<div class="card"><div class="card-head"><h3>퍼즐 토큰 추가 구매 <small>코인으로 구매 · 퍼즐 토큰 1개 = 퍼즐 조각 팩 1번</small></h3></div>
      <div class="pz-tbuy pz-tbuy4">${this.PTK_BUY.map(([n, c]: any) => `<button class="pz-tb" data-tb="${n}" ${!F.admin && (F.coins || 0) < c ? 'disabled' : ''}><span class="pz-tbn">${this.ptk()}<b>×${n}</b></span><span class="pz-tbc">🪙 ${c.toLocaleString()}</span></button>`).join('')}</div>
      <p class="pk-note pz-tbh">보유 🪙 <b>${F.admin ? '∞' : (F.coins || 0).toLocaleString()}</b> · 퍼즐 토큰 <b>${X.tok.toLocaleString()}</b> · 이벤트가 끝나면 남은 토큰은 1개당 🪙 ${this.PUZ_EV.conv}로 바뀌어요</p></div>`;
  },
  // 퍼즐 토큰 추가 구매 창 (코인)
  ptkBuy(after: any) {
    const F = Fantasy.F();
    const back = $.UI.modal({ title: '퍼즐 토큰 추가 구매', body: `<p class="pk-note">코인으로 퍼즐 토큰을 살 수 있어요. 퍼즐 토큰 1개 = 퍼즐 조각 팩 1번.</p>
      <div class="pz-tbuy">${this.PTK_BUY.map(([n, c]: any) => `<button class="pz-tb" data-tb="${n}"><span class="pz-tbn">${this.ptk()}<b>×${n}</b></span><span class="pz-tbc">🪙 ${c.toLocaleString()}</span></button>`).join('')}</div>
      <p class="pk-note pz-tbh">보유 🪙 <b data-tbc>${F.admin ? '∞' : (F.coins || 0).toLocaleString()}</b> · 퍼즐 토큰 <b data-tbt>${this.st('puz').tok.toLocaleString()}</b></p>`,
      actions: [{ label: '닫기', primary: true, onClick: () => { if (after) after(); } }] });
    back.querySelectorAll('[data-tb]').forEach((b: any) => b.onclick = () => {
      const [n, c] = this.PTK_BUY.find((x: any) => x[0] === +b.dataset.tb), X = this.st('puz');
      if (!F.admin && (F.coins || 0) < c) return $.UI.toast('코인이 부족합니다');
      const go = (r?: any) => { if (r !== 'srv') X.tok += n; this.save();
        $.UI.toast(`퍼즐 토큰 +${n} (🪙 -${c.toLocaleString()})`);
        back.querySelector('[data-tbc]').textContent = F.admin ? '∞' : F.coins.toLocaleString(); back.querySelector('[data-tbt]').textContent = X.tok.toLocaleString(); };
      if (F.admin) return go(); b.disabled = true; (Fantasy.srvNo() ? Promise.resolve(false) : FzSrv.puzBuy(n)).then((ok: any) => { b.disabled = false; if (ok) go(ok); });   // 서버가 코인을 빼고 토큰을 준다
    });
    back.addEventListener('click', (e: any) => { if (e.target === back && after) after(); });
  },
  ptk(n?: any) { return `<span class="fe-ptk">🎟</span>${n != null ? ` ${n}` : ''}`; },   // 퍼즐 토큰: 이벤트 토큰 그림 그대로 파란색
  ev(id: any) { return id === 'puz' ? this.PUZ_EV : this.EVS.find((e: any) => e.id === id) || null; },
  live(id: any) { const e = this.ev(id), t = this.rday(); return !!e && t >= e.from && t <= e.until; },
  lives() { return this.EVS.filter((e: any) => this.live(e.id)); },
  monday() { const t = this.rday(), d = new Date(t + 'T00:00:00Z'); return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); },
  st(id: any) {
    const F = Fantasy.F(), X = ((F.evx ||= {})[id] ||= { tok: 0, d: {}, w: {}, buy: {}, once: {} }), t = this.rday(), wk = this.monday();
    if (X.d.day !== t) X.d = { day: t, c: {}, got: {} };
    if (X.w.wk !== wk) X.w = { wk, c: {}, got: {} };
    if (X.buy.wk !== wk) X.buy = { wk, n: {} };
    return X;
  },
  // 미션 집계: 판타지 경기 결과(Fantasy.daily) · 팩 열기(js/packs.js) · 강화(Fantasy 강화 화면)
  hit(k: any, n: any = 1) {
    if (!Fantasy.on() || !n) return;
    [...this.lives(), this.PUZ_EV].forEach((e: any) => { const X = this.st(e.id); X.d.c[k] = (X.d.c[k] || 0) + n; if (e.weekly.some((m: any) => m.k === k)) X.w.c[k] = (X.w.c[k] || 0) + n; });
  },
  // 미션 상태: 'got' 받음 · 'ok' 받을 수 있음 · 'no' 진행 중
  mState(e: any, X: any, kind: any, i: any) {
    const L = e[kind], m = L[i], S = kind === 'daily' ? X.d : X.w;
    if (S.got[i]) return 'got';
    if (m.k === 'all') return L.every((x: any, j: any) => x.k === 'all' || S.got[j]) ? 'ok' : 'no';
    return (S.c[m.k] || 0) >= m.n ? 'ok' : 'no';
  },
  prog(e: any, X: any, kind: any, i: any) { const L = e[kind], m = L[i], S = kind === 'daily' ? X.d : X.w; if (m.k === 'all') { const o = L.filter((x: any) => x.k !== 'all'); return [o.filter((x: any) => S.got[L.indexOf(x)]).length, o.length]; } return [Math.min(m.n, S.c[m.k] || 0), m.n]; },
  claimable(id: any) { const e = this.ev(id); if (!e || !this.live(id) || !Fantasy.on()) return false; const X = this.st(id); return ['daily', 'weekly'].some((k: any) => (e as Dict)[k].some((m: any, i: any) => this.mState(e, X, k, i) === 'ok')); },
  // 팩 바로 열기 (스카우트형은 고르기 전까지 저장)
  openPack(id: any, after: any) {
    if (Fantasy.srvNo()) return after && after();   // 서버 전용 (받은 팩은 서버에 남아 있다)
    if (FzDraw.on() && !Fantasy.admin()) return FzDraw.ent(id, 1, after);   // 서버가 뽑는다
    const pk = Packs.mk(id); if (!pk) return;
    PackFX.sfx('open'); const cs = Packs.open(pk);
    if (pk.scout) { Fantasy.pendScout(pk, cs); return Packs.play(pk, cs, (sel: any) => { Fantasy.gain(sel); Fantasy.pendScout(null); if (after) after(); }); }
    Fantasy.gain(cs); Packs.play(pk, cs, () => { if (after) after(); });
  },
  save() { Fantasy.saveSoon(); },
  // 이벤트가 끝나면: 남은 토큰 → 코인 (한 번)
  settle() {
    if (!Fantasy.on()) return; if (FzSrv.on()) { FzSrv.settle(); return; }
    if (!Fantasy.F().admin) return;   // 서버 전용: 서버에 연결되면 서버가 바꾼다   // 서버가 남은 토큰을 코인으로
    const F = Fantasy.F(), t = this.rday();
    [...this.EVS, this.PUZ_EV].forEach((e: any) => { const X = (F.evx || {})[e.id]; if (!X || X.conv || t <= e.until) return; X.conv = 1; const c = (X.tok || 0) * e.conv; X.tok = 0; if (!c) return;
      if (!F.admin) Wallet.gain(c, 'event', e.id); try { typeof $.Act !== 'undefined' && $.Act.gain('event', c, `${e.name} 이벤트 토큰 전환`); } catch (x: any) {}
      $.UI.toast(`${e.name} 이벤트 종료 — 남은 토큰을 🪙 ${c.toLocaleString()}로 바꿨어요`, 4500);
      if (typeof $.Inbox !== 'undefined') $.Inbox.push({ from: { name: '판타지', role: 'coach' }, subject: `${e.name} 이벤트 종료`, link: 'fantasy-shop', body: `${e.title} 이벤트가 끝났습니다. 남은 이벤트 토큰을 🪙 ${c.toLocaleString()}(토큰 1개당 ${e.conv})으로 바꿔 드렸어요.` }); });
  },
  left2(e: any) { return this.left(this.openAt(e.until) + 864e5 - Date.now()); },
  // ---------- 추가 이벤트: 퍼즐 이벤트 (2026-12-08) ----------
  //   퍼즐판 3개 × 9조각 (1-1 ~ 3-9). 퍼즐 토큰으로 조각 팩을 열면 27조각 중 하나가 같은 확률로 나온다 (중복 가능)
  //   처음 나온 조각은 그 퍼즐판 자리에 끼워지고, 이미 있는 조각은 중복으로 따로 센다. 저장: F.puzzle.have { '1-1': 개수 }
  PUZ: {
    boards: [
      { name: '퍼즐판 1', img: 'assets/img/puzzle/p1.webp', ar: '1000 / 562' },   // ar: 그림 비율 (판 모양이 그림을 따른다)
      { name: '퍼즐판 2', img: 'assets/img/puzzle/p2.webp', ar: '1200 / 630' },
      { name: '퍼즐판 3', img: 'assets/img/puzzle/p3.webp', ar: '236 / 420' },
      // 스페셜 퍼즐판 (2×2): 조각 팩으로는 안 나온다. 4-1 = 비밀 쿠폰 · 4-2~4-4 = 퍼즐판 1~3 완성 보상 (확정). 뒤 그림 안 보임
      { name: '스페셜 퍼즐판', img: 'assets/img/puzzle/p4.webp?v=3', ar: '1 / 1', n: 2, special: 1 },
    ],
    MULTI: 3,   // 퍼즐 토큰 1개당 1번 · 3개 뽑기 = 토큰 3개 (할인 없음)
  },
  // 퍼즐판 SVG: 뒤에 완성 그림을 흐리게 깔고, 조각은 직소 퍼즐 모양(볼록 · 오목)으로 잘라 끼운다
  //   이웃한 두 조각은 같은 경계선을 쓰므로 빈틈없이 맞물린다. 경계마다 볼록 방향은 판 번호로 고정
  puzGeo(bi: any) {
    const B = this.PUZ.boards[bi], N = B!.n || 3;
    const [W, Hh] = String(B!.ar || '1 / 1').split('/').map(Number), cw = W! / N, ch = Hh! / N, m = Math.min(cw, ch);
    let seed = (bi + 1) * 9301; const rnd = () => (seed = (seed * 16807) % 2147483647) % 2 ? 1 : -1;
    const R = (n: any) => Array.from({ length: n }, (_: any, i: any) => i), hs = R(N - 1).map(() => R(N).map(rnd)), vs = R(N).map(() => R(N - 1).map(rnd));   // hs[r][c]: r행 아래 경계 · vs[r][c]: c열 오른쪽 경계
    const f = (n: any) => Math.round(n * 10) / 10;
    // (x0,y0)→(x1,y1) 경계. bv: 볼록이 튀어나가는 절대 방향 벡터 (없으면 직선)
    const edge = (x0: any, y0: any, x1: any, y1: any, bv: any) => {
      if (!bv) return `L${f(x1)},${f(y1)}`;
      const P = (a: any, k: any) => `${f(x0 + (x1 - x0) * a + bv[0] * k * m)},${f(y0 + (y1 - y0) * a + bv[1] * k * m)}`;
      return `L${P(.36, 0)}C${P(.42, 0)} ${P(.28, .22)} ${P(.5, .22)}C${P(.72, .22)} ${P(.58, 0)} ${P(.64, 0)}L${f(x1)},${f(y1)}`;
    };
    const piece = (r: any, c: any) => { const x = c * cw, y = r * ch;
      return `M${f(x)},${f(y)}` + edge(x, y, x + cw, y, r > 0 && [0, hs[r - 1]![c]]) + edge(x + cw, y, x + cw, y + ch, c < N - 1 && [vs[r]![c], 0])
        + edge(x + cw, y + ch, x, y + ch, r < N - 1 && [0, hs[r]![c]]) + edge(x, y + ch, x, y, c > 0 && [vs[r]![c - 1], 0]) + 'Z'; };
    return { B, N, W, Hh, cw, ch, m, piece };
  },
  puzSvg(B: any, bi: any, H: any, done: any) {
    const { N, W, Hh, cw, ch, m, piece } = this.puzGeo(bi), f = (n: any) => Math.round(n * 10) / 10;
    const id = `pz${bi}`, img = $.UI.esc(B.img);
    let defs = '', cells = '';
    for (let i = 0; i < N * N; i++) { const r = Math.floor(i / N), c = i % N, k = `${bi + 1}-${i + 1}`, d = piece(r, c);
      if (H[k]) { defs += `<clipPath id="${id}-${i}"><path d="${d}"/></clipPath>`;
        cells += `<g class="pz-pc" data-k="${k}"><image href="${img}" width="${W}" height="${Hh}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id}-${i})"/><path d="${d}" class="pz-ln"/></g>`; }
      else cells += `<g class="pz-hole" data-k="${k}"><path d="${d}"/></g>`; }
    return `<svg class="pz-grid pz-svg${done ? ' done' : ''}${B.special ? ' sp' : ''}" viewBox="0 0 ${W} ${Hh}" style="width:min(100%, ${Math.round(300 * W! / Hh!)}px)"><defs>${defs}</defs>
      ${B.special ? '' : `<image href="${img}" width="${W}" height="${Hh}" preserveAspectRatio="xMidYMid slice" class="pz-ghost"/>`}${cells}</svg>`;
  },
  // 조각 하나 그림 (결과 창 · 중복 목록): 그 조각 모양 그대로 잘라서 보여 준다
  puzPiece(k: any, cls: any = '') {
    const [b, n] = k.split('-').map(Number), bi = b - 1, i = n - 1, { B, N, W, Hh, cw, ch, m, piece } = this.puzGeo(bi), r = Math.floor(i / N), c = i % N, pad = m * .25;
    const x = c * cw - pad, y = r * ch - pad, w = cw + pad * 2, h = ch + pad * 2, id = `pzp${b}${n}${Math.random().toString(36).slice(2, 6)}`, d = piece(r, c);
    return `<svg class="pz-thumb ${cls}" viewBox="${x} ${y} ${w} ${h}" style="aspect-ratio:${w} / ${h}"><defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><image href="${$.UI.esc(B!.img)}" width="${W}" height="${Hh}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/><path d="${d}" class="pz-ln"/></svg>`;
  },
  puzPull(n: any) {
    const F = Fantasy.F(), P = (F.puzzle ||= { have: {} }), X = this.st('puz');   // 퍼즐 토큰 1개 = 1번 (3개 뽑기도 할인 없이 3개)
    if (!F.admin && X.tok < n) { $.UI.toast('퍼즐 토큰이 부족합니다 — 위 미션으로 모을 수 있어요'); return null; }
    if (!F.admin) X.tok -= n;
    const out: any[] = [];
    for (let i = 0; i < n; i++) {
      const k = `${1 + Math.floor(Math.random() * this.puzReg().length)}-${1 + Math.floor(Math.random() * 9)}`;   // 일반 퍼즐판 27조각 같은 확률 (스페셜 판은 안 나옴)
      const isNew = !P.have[k]; P.have[k] = (P.have[k] || 0) + 1; out.push({ k, isNew });
      const PL = (P.pulled ||= {}); PL[k] = (PL[k] || 0) + 1;   // 뽑은 기록 (조각별 뽑은 횟수)
    }
    const dn = out.filter((o: any) => !o.isNew).length; (out as any).coin = dn * this.DUP_COIN; if ((out as any).coin && !F.admin) Wallet.gain((out as any).coin, 'dup');
    const g = this.puzReward(true); out.push(...g); (out as any).rw = (g as any).rw;
    Fantasy.saveSoon();
    return out;
  },
  puzReg() { return this.PUZ.boards.filter((B: any) => !B.special); },
  // 퍼즐판 1~3 완성 보상 팩 (받은 보상 팩 → 팩 상점에서 연다) + 스페셜 조각 4-(번호+1)
  PUZ_RW: [['rookie', 10], ['role:TOP', 1], ['role:MID', 1]],   // [팩 id, 개수]
  PUZ_SP: { pack: 'rs-up', n: 2 },   // 스페셜 퍼즐판 완성 보상
  // 보상 미리보기: 작은 팩 그림 ×1 + 검은 퍼즐 조각(스페셜 판 조각 · 스포 방지) ×1
  pkLabel(pk: any) { return pk.fixed && pk.role ? `${$.G.ROLE_KO[pk.role] || pk.role} ${pk.name}` : pk.name; },
  puzRwHtml(bi: any, got: any) {
    const [gid, n] = this.PUZ_RW[bi] || [], pk = gid && Packs.mk(gid), left = got && gid ? this.puzGiftN(gid) : 0, ready = !got && this.puzFull(bi);
    return `<div class="pz-rw${got ? ' got' : ''}"><span class="pz-rwl">완성 보상${got ? ' · 받음 ✓' : ''}</span>${ready ? `<button class="btn-primary sm pz-rwo" data-pzclaim="${bi}">획득</button>` : left ? `<button class="btn-primary sm pz-rwo" data-pzgift="${gid}">획득</button>` : ''}
      ${pk ? `<span class="pz-rwi pz-rwp" data-pzinfo="${gid}:${n}" title="눌러서 팩 정보 · 확률 보기"><span class="pz-mini">${Packs.packArt(pk)}</span><b>${$.UI.esc(this.pkLabel(pk))} ×${n}</b></span>` : ''}
      <span class="pz-rwi" title="스페셜 퍼즐 조각 (무엇이 나올지는 비밀)">${this.puzPiece(`4-${bi + 2}`, 'blk')}<b>×1</b></span></div>`;
  },
  // 일반 퍼즐판 bi(0~2)를 다 채우면 스페셜 조각 4-(bi+2)를 확정으로 한 번 준다. 받은 조각 목록을 돌려준다
  // 완성 확인: 보상은 자동으로 주지 않는다 — 퍼즐판 아래 [획득]을 눌러야 비밀 조각 + 보상 팩(바로 열림)을 받는다. 여기서는 완성 알림만 (판마다 한 번)
  puzFull(bi: any) { const H = Fantasy.F().puzzle.have; for (let i = 1; i <= 9; i++) if (!H[`${bi + 1}-${i}`]) return false; return true; },
  puzSpFull() { const H = Fantasy.F().puzzle.have, si = this.PUZ.boards.findIndex((B: any) => B.special); return si >= 0 && [1, 2, 3, 4].every((i: any) => H[`${si + 1}-${i}`]); },
  puzReward(quiet?: any) {
    const F = Fantasy.F(), P = F.puzzle, rw = (P.rew ||= {}), an = (P.ann ||= {}), got: any[] = [], msg: any[] = [];
    this.puzReg().forEach((B: any, bi: any) => { if (rw[bi] || an[bi] || !this.puzFull(bi)) return; an[bi] = 1; msg.push(`🎉 <b>${B.name} 완성!</b> 퍼즐판 아래 <b>획득</b>을 눌러 보상을 받으세요`); });
    if (!rw.sp && !an.sp && this.puzSpFull()) { an.sp = 1; msg.push(`✦ <b>스페셜 퍼즐판 완성!</b> <b>획득</b>을 눌러 보상을 받으세요`); }
    (got as any).rw = msg;
    if (msg.length && !quiet) $.UI.modal({ title: '🧩 퍼즐판 완성', body: `<div class="pz-rwbox">${msg.map((m: any) => `<p>${m}</p>`).join('')}</div>`, actions: [{ label: '확인', primary: true }] });
    return got;
  },
  // [획득]: bi = 0~2 (일반 판: 비밀 조각 + 보상 팩) · 'sp' (스페셜 판: 보상 팩). 팩은 한 번에 모두 열린다
  puzClaim(bi: any, after: any) {
    if (Fantasy.srvNo()) return after && after();
    if (FzSrv.on()) return FzSrv.puzClaim(bi, after);   // 서버가 완성을 확인하고 보상 팩을 정한다
    const F = Fantasy.F(), P = F.puzzle, H = P.have, rw = (P.rew ||= {});
    if (bi === 'sp') { if (rw.sp || !this.puzSpFull()) return; rw.sp = 1; this.save(); return this.puzOpenMany(this.PUZ_SP.pack, this.PUZ_SP.n, after); }
    if (rw[bi] || !this.puzFull(bi)) return;
    const [gid, n] = this.PUZ_RW[bi] || []; rw[bi] = 1; H[`4-${bi + 2}`] = 1; this.save();
    $.UI.toast(`🧩 비밀 조각 획득! (스페셜 퍼즐판)`, 3000);
    if (this.puzSpFull() && !rw.sp) setTimeout(() => $.UI.toast('✦ 스페셜 퍼즐판 완성! 획득을 눌러 보상을 받으세요', 4000), 1200);
    if (gid && n) this.puzOpenMany(gid, n, after); else if (after) after();
  },
  // 퍼즐 조각 팩 (선수 팩 디자인 · 여는 연출을 따른다)
  DUP_COIN: 100,   // 중복 조각이 나오면 1개당 🪙 100
  DUP_FILL: 10,   // 한 퍼즐판의 중복 조각이 이만큼 모이면 원하는 빈 칸 하나를 채울 수 있다
  puzArt(n: any, cls: any = '') {
    const ic = '<svg viewBox="0 0 64 64" class="pz-ic"><path d="M10 14h14a6 6 0 1 1 10 0h14v14a6 6 0 1 0 0 10v14H34a6 6 0 1 1-10 0H10V38a6 6 0 1 0 0-10z"/></svg>';
    return `<div class="pk-box k-puz ${cls}"><span class="pk-tag">PUZZLE EVENT</span>${n ? `<span class="pk-n">${n}조각</span>` : ''}<div class="pk-em">${ic}</div><div class="pk-bn">퍼즐 조각 팩<small>${n ? `조각 ${n}개` : '1개 · 3개 뽑기'}</small></div></div>`;
  },
  // 확률: 퍼즐판 3개 × 9조각 = 27조각, 모두 같은 확률
  puzN() { return this.puzReg().length * 9; },
  puzPct() { return (100 / this.puzN()).toFixed(2) + '%'; },
  // 확률표는 팩 상점 확률표와 같은 창(pk-ov)·같은 줄 모양으로
  puzOdds() {
    const pc = this.puzPct(), R = this.puzReg(), ov = document.createElement('div'); ov.className = 'pk-ov';
    ov.innerHTML = `<div class="pk-ovb"><div class="pk-ovh"><div><h3>퍼즐 조각 팩 <small>확률 · 1번 뽑기당</small></h3>
      <p>조각 ${this.puzN()}개 전부 같은 확률(${pc})로 나옵니다. 이미 가진 조각도 다시 나올 수 있고, 3개 뽑기는 1개 뽑기를 3번 한 것과 같아요.</p></div><button class="pk-ovx">닫기</button></div>
      <div class="pk-odds">${R.map((B: any) => `<span>${$.UI.esc(B.name)} ${(100 / R.length).toFixed(2)}%</span>`).join('')}</div>
      <div class="pk-ovl">${R.map((B: any, bi: any) => `<details class="pz-ogrp"${bi ? '' : ' open'}><summary><b>${$.UI.esc(B.name)}</b><span>조각 9개 · 합계 ${(100 / R.length).toFixed(2)}%</span></summary>${Array.from({ length: 9 }, (_: any, i: any) => `<div class="pk-orow t-star pz-orow"><span class="pz-oth">${this.puzPiece(`${bi + 1}-${i + 1}`)}</span><span>${$.UI.esc(B.name)} 조각</span><em>${pc}</em></div>`).join('')}</details>`).join('')}</div></div>`;
    document.body.appendChild(ov);
    ov.onclick = (e: any) => { if (e.target === ov || e.target.closest('.pk-ovx')) ov.remove(); };
  },
  puzOpen(n: any, out: any, done: any) {
    const fx = (k: any) => { try { if (typeof PackFX !== 'undefined') PackFX.sfx(k); } catch (e: any) {} };
    const ov = document.createElement('div'); ov.className = 'pk-stage f-none pz-stage'; document.body.appendChild(ov);
    let st = 0, tm: any;
    const nw = out.filter((o: any) => o.isNew).length;
    const sc = (h: any) => `<div class="pk-scene">${h}</div><div class="pk-ctl">${st < 2 ? '<button class="pk-skip">건너뛰기</button>' : ''}<button class="pk-close">${st < 2 ? '닫기' : '확인'}</button></div>`;
    const draw = () => {
      clearTimeout(tm);
      if (st === 0) ov.innerHTML = sc(this.puzArt(n, 'big idle') + '<p class="pk-tap">팩을 눌러 여세요</p>');
      else if (st === 1) { fx('shake'); ov.innerHTML = sc(this.puzArt(n, 'big shake') + '<div class="pk-whiteout"></div>'); tm = setTimeout(() => { if (ov.isConnected) { st = 2; draw(); } }, 1150); }
      else { fx('card'); ov.innerHTML = sc(`<div class="pk-unflash"></div><div class="pk-reveal pz-reveal"><h3>퍼즐 조각 ${out.length}개</h3><div class="pz-res">${out.map((o: any, i: any) => `<span class="pz-rchip ${o.isNew ? 'new' : ''}" style="animation-delay:${i * .18}s">${this.puzPiece(o.k)}<em>${o.reward !== undefined ? '완성 보상!' : o.isNew ? 'NEW' : '중복'}</em></span>`).join('')}</div><p class="pk-note">새 조각 ${nw}개 · 중복 ${out.length - nw}개${out.coin ? ` — 중복 보상 🪙 +${out.coin.toLocaleString()}` : ''}</p>${(out.rw || []).length ? `<div class="pz-rwbox">${out.rw.map((m: any) => `<p>${m}</p>`).join('')}</div>` : ''}</div>`); }
    };
    ov.onclick = (e: any) => {
      if (e.target.closest('.pk-close')) { clearTimeout(tm); ov.remove(); return done && done(); }
      if (e.target.closest('.pk-skip')) { st = 2; return draw(); }
      if (st === 0) { st = 1; draw(); }
    };
    draw();
  },
  // 한 퍼즐판의 중복 조각 수 · 중복 10개를 써서 빈 칸 k를 채운다 (많이 겹친 조각부터 쓴다)
  puzDup(H: any, bi: any) { let n = 0; for (let i = 1; i <= 9; i++) n += Math.max(0, (H[`${bi + 1}-${i}`] || 0) - 1); return n; },
  puzFill(bi: any, k: any) {
    const F = Fantasy.F(), H = F.puzzle.have; if (H[k] || this.puzDup(H, bi) < this.DUP_FILL) return false;
    for (let left = this.DUP_FILL; left > 0; left--) {
      let best: any = null; for (let i = 1; i <= 9; i++) { const q = `${bi + 1}-${i}`; if ((H[q] || 0) > 1 && (!best || H[q] > H[best])) best = q; }
      H[best]--;
    }
    H[k] = 1; this.puzReward();
    Fantasy.saveSoon();
    return true;
  },
  more(el: any) {
    if (this._ev === 'puzzle') return this.puzzle(el);
    const E = this.lives();
    if (!E.length && !this.PUZ) { el.innerHTML = this.head('기간 이벤트', '기간 한정 이벤트가 여기에 열립니다.') + '<div class="card"><p class="pk-note" style="text-align:center;padding:40px 0">지금 진행 중인 기간 이벤트가 없습니다. 새 이벤트가 열리면 여기에서 알려 드릴게요.</p></div>'; return; }
    if (!E.length) { this._ev = 'puzzle'; return this.puzzle(el); }
    const e = E.find((x: any) => x.id === this._ev) || E[0]; this._ev = e!.id;
    const FZ = Fantasy.on(), X = FZ ? this.st(e!.id) : null, sub = this._evTab || 'mission';
    const tabs = this.evTabs(e!.id, FZ);
    const hero = `<div class="card fe-evhero ev-${e!.id}"><div><small>${e!.title}</small><h2>${e!.name} 출시 이벤트</h2><p>${e!.desc}</p></div>
      <div class="fe-evside"><span>~ ${e!.until.slice(5).replace('-', '.')} 오전 10시 · <b data-cd2></b> 남음</span>${FZ ? `<b class="fe-tok">🎟 ${X.tok.toLocaleString()}</b><small>이벤트 토큰 · 끝나면 1개당 🪙 ${e!.conv}</small>` : ''}</div></div>`;
    const sw = `<div class="fe-evsub"><button data-sub="mission" class="${sub === 'mission' ? 'on' : ''}">미션${FZ && this.claimable(e!.id) ? '<i class="fe-ndot"></i>' : ''}</button><button data-sub="shop" class="${sub === 'shop' ? 'on' : ''}">이벤트 상점</button></div>`;
    if (!FZ) { el.innerHTML = this.head('기간 이벤트', '') + tabs + hero + '<div class="card"><p class="pk-note">판타지 모드에서 참여할 수 있어요.</p></div>'; return; }
    const rew = (m: any) => m.pack ? `<span class="fe-rw pk">🎁 ${$.UI.esc(Packs.mk(m.pack).name)}</span>` : `<span class="fe-rw">🎟 ${m.tok}</span>`;
    const list = (kind: any, h: any, note: any) => `<div class="card"><div class="card-head"><h3>${h} <small>${note}</small></h3></div><div class="fe-ms">${(e as Dict)[kind].map((m: any, i: any) => { const s = this.mState(e, X, kind, i), [a, b] = this.prog(e, X, kind, i);
      return `<div class="fe-m ${s}${m.k === 'all' ? ' fin' : ''}"><div class="fe-mt"><b>${$.UI.esc(m.lb)}</b><i><u style="width:${b ? a / b * 100 : 0}%"></u></i><small>${a} / ${b}</small></div>${rew(m)}<button class="${s === 'ok' ? 'btn-primary' : 'btn-ghost'} sm" data-claim="${kind}:${i}" ${s === 'ok' ? '' : 'disabled'}>${s === 'got' ? '받음 ✓' : s === 'ok' ? '받기' : '진행 중'}</button></div>`; }).join('')}</div></div>`;
    const body = sub === 'mission'
      ? list('daily', '일간 미션', '매일 오전 10시(한국 시간) 초기화 · 4개를 다 받으면 RS27 팩') + list('weekly', '주간 미션', '매주 월요일 오전 10시 초기화 · 3개를 다 받으면 RS27 85+ 팩')
      : `<div class="card"><div class="card-head"><h3>이벤트 상점 <small>이벤트 토큰으로 구매 · 팩은 바로 열려요</small></h3><b class="fe-tok sm">🎟 ${X.tok.toLocaleString()}</b></div><div class="fe-shop">${e!.shop.map((it: any) => {
          const pk = it.pack && Packs.mk(it.pack), n = it.once ? (X.once[it.id] || 0) : (X.buy.n[it.id] || 0), max = it.once || it.lim, out = n >= max, poor = X.tok < it.tok;
          return `<div class="fe-it${out ? ' out' : ''}">${pk ? Packs.packArt(pk) : `<div class="pk-box k-mat2"><span class="pk-tag">ITEM</span><div class="pk-em"><b>🛡</b></div><div class="pk-bn">${$.UI.esc(it.name)}<small>${$.UI.esc(it.desc || '')}</small></div></div>`}
            ${pk ? `<div class="pk-odds">${Packs.tierP(pk).map(([t, p]: any) => `<span class="t-${t}">${Packs.TIER_KO[t]} ${Packs.pct(p)}</span>`).join('')}</div>` : ''}
            <div class="pk-buy"><button data-buy2="${it.id}" ${out || poor ? 'disabled' : ''}>🎟 ${it.tok}</button>${pk ? `<button data-odds2="${pk.id}">확률</button>` : ''}</div>
            <div class="pk-pf"><span class="pk-lim">${it.once ? `이벤트 기간 ${n}/${max}` : `이번 주 ${n}/${max}`}</span></div></div>`; }).join('')}</div></div>`;
    el.innerHTML = this.head('기간 이벤트', '진행 중인 이벤트 — 미션과 이벤트 상점') + tabs + hero + sw + body;
    clearInterval(this._tm2); const cd = () => { const b = el.querySelector('[data-cd2]'); if (!b) return clearInterval(this._tm2); b.textContent = this.left2(e); }; cd(); this._tm2 = setInterval(cd, 1000);
    const redraw = () => { if (el.isConnected) this.more(el); };
    el.onclick = (ev: any) => {
      const t = ev.target.closest('[data-ev]'); if (t) { this._ev = t.dataset.ev; return redraw(); }
      const sb = ev.target.closest('[data-sub]'); if (sb) { this._evTab = sb.dataset.sub; return redraw(); }
      const od = ev.target.closest('[data-odds2]'); if (od) return Packs.showOdds(Packs.mk(od.dataset.odds2));
      const c = ev.target.closest('[data-claim]');
      if (c && !c.disabled) { const [kind, i] = c.dataset.claim.split(':'), m = (e as Dict)[kind][+i];
        if (this.mState(e, X, kind, +i) !== 'ok') return;
        if (Fantasy.srvNo()) return;
        if (FzSrv.on()) { c.disabled = true; return FzSrv.claim(e!.id, kind, +i, X, m, redraw); }   // 서버가 미션 보상을 준다
        (kind === 'daily' ? X.d : X.w).got[i] = 1;
        if (kind === 'daily' && m.k === 'all') X.w.c.days = (X.w.c.days || 0) + 1;
        if (m.tok) { X.tok += m.tok; $.UI.toast(`미션 보상 🎟 +${m.tok}`); }
        this.save(); this.badge();
        if (m.pack) return this.openPack(m.pack, redraw);
        return redraw(); }
      const b = ev.target.closest('[data-buy2]');
      if (b && !b.disabled) { const it = e!.shop.find((x: any) => x.id === b.dataset.buy2); if (!it || !this.live(e!.id)) return;
        const n = it.once ? (X.once[it.id] || 0) : (X.buy.n[it.id] || 0); if (n >= (it.once || it.lim)!) return; if (X.tok < it.tok) return $.UI.toast('이벤트 토큰이 부족합니다');
        if (Fantasy.srvNo()) return;
        if (FzSrv.on()) return FzSrv.buy(e!.id, it, X, b, redraw);   // 서버가 토큰을 빼고 한도를 센다
        X.tok -= it.tok; if (it.once) X.once[it.id] = n + 1; else X.buy.n[it.id] = n + 1;
        if (it.prot) { Fantasy.F().prot = (Fantasy.F().prot || 0) + it.prot; this.save(); $.UI.toast(`강화 보호권 +${it.prot}`); return redraw(); }
        this.save(); return this.openPack(it.pack, redraw); }
    };
  },
  // 기간 이벤트 탭 줄: 진행 중 이벤트들 + 행운의 퍼즐판 (RS27 옆)
  evTabs(cur: any, FZ: any) {
    return `<div class="fe-evtabs">${this.lives().map((x: any) => `<button data-ev="${x.id}" class="${x.id === cur ? 'on' : ''}">${x.name}${FZ && this.claimable(x.id) ? '<i class="fe-ndot"></i>' : ''}</button>`).join('')}<button data-ev="puzzle" class="${cur === 'puzzle' ? 'on' : ''}">행운의 퍼즐판${FZ && this.claimable('puz') ? '<i class="fe-ndot"></i>' : ''}</button></div>`;
  },
  // 이벤트 › 기간 이벤트 › 행운의 퍼즐판 (2026-12-08: RS27 옆 탭으로)
  puzzle(el: any) {
    this._ev = 'puzzle';
    if (!Fantasy.on()) { el.innerHTML = this.head('기간 이벤트', '') + this.evTabs('puzzle', false) + '<div class="card"><p class="pk-note">판타지 모드에서 참여할 수 있어요.</p></div>'; el.onclick = (ev: any) => { const t = ev.target.closest('[data-ev]'); if (t) { this._ev = t.dataset.ev; this.more(el); } }; return; }
    const F = Fantasy.F(), P = (F.puzzle ||= { have: {} }), H = P.have, Z = this.PUZ, NF = this.DUP_FILL;
    const dups = Object.entries(H).filter(([, c]: any) => c > 1).sort(([a]: any, [b]: any) => a.localeCompare(b, undefined, { numeric: true }));
    const dupN = dups.reduce((a: any, [, c]: any) => a + c - 1, 0);
    const board = (B: any, bi: any) => { const got = Array.from({ length: 9 }, (_: any, i: any) => !!H[`${bi + 1}-${i + 1}`]).filter(Boolean).length, d = this.puzDup(H, bi), can = d >= NF && got < 9, pick = this._pzPick === bi && can;
      return `<div class="card pz-board${pick ? ' picking' : ''}" data-bi="${bi}"><div class="pz-bh"><b>${$.UI.esc(B.name)}</b><small>${got}/9${got === 9 ? ' · 완성!' : ''}</small></div>${this.puzSvg(B, bi, H, got === 9)}
        <div class="pz-bar"><div class="pz-bt"><span>중복 조각</span><b>${Math.min(d, NF)}/${NF}${d > NF ? ` <small>(보유 ${d})</small>` : ''}</b></div><i><u style="width:${Math.min(100, d / NF * 100)}%"></u></i>
          ${this.puzRwHtml(bi, !!(P.rew || {})[bi])}${got === 9 ? '<p class="pz-bn">완성한 퍼즐판이에요</p>' : pick ? `<p class="pz-bn on">채울 빈 칸을 눌러 주세요 <button class="btn-ghost sm" data-pzc>취소</button></p>` : can ? `<button class="btn-primary sm pz-fillb" data-pzf="${bi}">중복 ${NF}개로 원하는 칸 채우기</button>` : `<p class="pz-bn">중복 ${NF}개를 모으면 원하는 칸을 골라 채울 수 있어요</p>`}</div></div>`; };
    const E2 = this.PUZ_EV, PX = this.st('puz');
    const mlist = (kind: any, h: any, note: any) => `<div class="card"><div class="card-head"><h3>${h} <small>${note}</small></h3></div><div class="fe-ms">${(E2 as Dict)[kind].map((m: any, i: any) => { const s = this.mState(E2, PX, kind, i), [a, b] = this.prog(E2, PX, kind, i);
      return `<div class="fe-m ${s}${m.k === 'all' ? ' fin' : ''}"><div class="fe-mt"><b>${$.UI.esc(m.lb)}</b><i><u style="width:${b ? a / b * 100 : 0}%"></u></i><small>${a} / ${b}</small></div><span class="fe-rw">${this.ptk(m.tok)}</span><button class="${s === 'ok' ? 'btn-primary' : 'btn-ghost'} sm" data-pclaim="${kind}:${i}" ${s === 'ok' ? '' : 'disabled'}>${s === 'got' ? '받음 ✓' : s === 'ok' ? '받기' : '진행 중'}</button></div>`; }).join('')}</div></div>`;
    const sub = this._pzSub || 'board', mOk = this.claimable('puz');
    const hero = `<div class="card fe-evhero ev-puz"><div><small>LUCKY PUZZLE</small><h2>🧩 행운의 퍼즐판</h2><p>미션으로 퍼즐 토큰을 모아 퍼즐 조각 팩을 열고, 조각을 끼워 그림을 완성하세요! 퍼즐판을 완성할 때마다 보상 팩과 비밀 조각을 드리고, 비밀 조각을 모두 모으면 스페셜 퍼즐판 보상까지.</p></div>
      <div class="fe-evside"><span>~ ${E2.until.slice(5).replace('-', '.')} 오전 10시 · <b data-cd3></b> 남음</span><b class="fe-tok">${this.ptk(PX.tok.toLocaleString())}</b><small>퍼즐 토큰 · 끝나면 1개당 🪙 ${E2.conv}</small></div></div>`;
    const psw = `<div class="fe-evsub"><button data-psub="mission" class="${sub === 'mission' ? 'on' : ''}">미션${mOk ? '<i class="fe-ndot"></i>' : ''}</button><button data-psub="board" class="${sub === 'board' ? 'on' : ''}">퍼즐판</button><button data-psub="buy" class="${sub === 'buy' ? 'on' : ''}">추가 구매</button></div>`;
    el.innerHTML = this.head('기간 이벤트', '행운의 퍼즐판 — 퍼즐 조각을 모아 그림을 완성하고 보상을 받아요.') + this.evTabs('puzzle', true) + `
      ${hero}${psw}${sub === 'buy' ? this.ptkBuyHtml(F, PX) : sub === 'mission' ? mlist('daily', '일간 미션', '매일 오전 10시(한국 시간) 초기화') + mlist('weekly', '주간 미션', '매주 월요일 오전 10시 초기화') : `
      <div class="card pz-top"><div><h3>행운의 퍼즐판</h3><p>퍼즐 조각 팩을 열면 퍼즐판 3개의 27조각 중 하나가 <b>같은 확률</b>로 나와요. 새 조각은 퍼즐판 자기 자리에 끼워지고, 이미 가진 조각은 <b>중복</b>으로 모여요. 한 퍼즐판의 중복이 ${NF}개가 되면 원하는 칸을 골라 채울 수 있어요.</p></div></div>
      <div class="pz-packs"><div class="pk-pack pz-pack">${this.puzArt(0)}
        <div class="pk-odds pz-eq"><span>모든 조각 동일 확률 · 조각당 ${this.puzPct()}</span></div>
        <div class="pk-buy"><button data-pz="1" ${!F.admin && PX.tok < 1 ? 'disabled' : ''}>1개 뽑기 · ${this.ptk(1)}</button><button data-pz="${Z.MULTI}" ${!F.admin && PX.tok < Z.MULTI ? 'disabled' : ''}>${Z.MULTI}개 뽑기 · ${this.ptk(Z.MULTI)}</button></div>
        <div class="pk-pf"><span></span><button class="pk-ob" data-pzodds>확률</button></div></div></div>
      <div class="pz-boards">${this.puzReg().map(board).join('')}</div>
      ${Z.boards.map((B: any, bi: any) => [B, bi]).filter(([B]: any) => B.special).map(([B, bi]: any) => { const got = [1, 2, 3, 4].filter((i: any) => H[`${bi + 1}-${i}`]).length, src = ['관리자 쿠폰', '퍼즐판 1 완성', '퍼즐판 2 완성', '퍼즐판 3 완성'];
        return `<div class="card pz-board pz-spb"><div class="pz-bh"><b>✦ ${$.UI.esc(B.name)}</b><small>${got}/4${got === 4 ? ' · 완성!' : ''}</small></div><div class="pz-spw">${this.puzSvg(B, bi, H, got === 4)}
          <ul class="pz-src">${src.map((t: any, i: any) => `<li class="${H[`${bi + 1}-${i + 1}`] ? 'on' : ''}"><span>${t}</span><em>${H[`${bi + 1}-${i + 1}`] ? '획득 ✓' : '미획득'}</em></li>`).join('')}</ul></div>
          <div class="pz-rw${(P.rew || {}).sp ? ' got' : ''}"><span class="pz-rwl">완성 보상${(P.rew || {}).sp ? ' · 받음 ✓' : ''}</span>${!(P.rew || {}).sp && this.puzSpFull() ? `<button class="btn-primary sm pz-rwo" data-pzclaim="sp">획득</button>` : (P.rew || {}).sp && this.puzGiftN(this.PUZ_SP.pack) ? `<button class="btn-primary sm pz-rwo" data-pzgift="${this.PUZ_SP.pack}">획득</button>` : ''}${(() => { const pk = Packs.mk(this.PUZ_SP.pack); return pk ? `<span class="pz-rwi pz-rwp" data-pzinfo="${this.PUZ_SP.pack}:${this.PUZ_SP.n}" title="눌러서 팩 정보 · 확률 보기"><span class="pz-mini">${Packs.packArt(pk)}</span><b>${$.UI.esc(pk.name)} ×${this.PUZ_SP.n}</b></span>` : ''; })()}</div>
          <p class="pz-bn">조각 팩으로는 나오지 않는 스페셜 퍼즐이에요. 조각 하나는 관리자 쿠폰, 나머지 셋은 퍼즐판 1~3을 완성하면 하나씩 확정으로 드려요.</p></div>`; }).join('')}
      ${(() => { const PL = P.pulled || {}, tot = Object.values(PL).reduce((a: any, b: any) => a + b, 0);
        return `<div class="card pz-dup"><div class="card-head"><h3>뽑은 조각 <small>총 ${tot}개 뽑음</small></h3></div>${tot ? this.puzReg().map((B: any, bi: any) => { const ks = Array.from({ length: 9 }, (_: any, i: any) => `${bi + 1}-${i + 1}`), sum = ks.reduce((a: any, k: any) => a + (PL[k] || 0), 0);
          return `<div class="pz-pl"><h4>${$.UI.esc(B.name)} <small>${sum}개</small></h4><div class="pz-dups">${ks.map((k: any) => `<span class="pz-dchip${PL[k] ? '' : ' none'}">${this.puzPiece(k)}<b>×${PL[k] || 0}</b></span>`).join('')}</div></div>`; }).join('') : '<p class="pk-note">아직 뽑은 조각이 없어요.</p>'}</div>`; })()}
      <div class="pz-dev"><button class="btn-ghost sm" data-pzreset>퍼즐 초기화 (개발용)</button></div>`}`;
    el.querySelectorAll('[data-pz]').forEach((b: any) => b.onclick = () => {
      const n = +b.dataset.pz, show = (out: any) => this.puzOpen(n, out, () => { this.puzzle(el); out.forEach((o: any) => { const c = el.querySelector(`.pz-pc[data-k="${o.k}"]`); if (c && o.isNew) c.classList.add('pop'); }); });
      if (Fantasy.srvNo()) return;
      if (FzSrv.on() && !F.admin) { b.disabled = true; return FzSrv.puzPull(n).then((out: any) => { b.disabled = false; if (out) show(out); }); }   // 서버가 뽑는다
      const out = this.puzPull(n); if (!out) return; show(out);
    });
    clearInterval(this._tm3); const cd3 = () => { const b = el.querySelector('[data-cd3]'); if (!b) return clearInterval(this._tm3); b.textContent = this.left2(E2); }; cd3(); this._tm3 = setInterval(cd3, 1000);
    const od = el.querySelector('[data-pzodds]'); if (od) od.onclick = () => this.puzOdds();
    el.onclick = (ev: any) => { const t = ev.target.closest('[data-ev]'); if (t && t.dataset.ev !== 'puzzle') { this._ev = t.dataset.ev; this.more(el); return; }
      const tb = ev.target.closest('.pz-tb[data-tb]');
      if (tb && !tb.disabled) { const [n, c] = this.PTK_BUY.find((x: any) => x[0] === +tb.dataset.tb), X = this.st('puz');
        if (!F.admin && (F.coins || 0) < c) return $.UI.toast('코인이 부족합니다');
        const go = (r?: any) => { if (r !== 'srv') X.tok += n; this.save(); $.UI.toast(`퍼즐 토큰 +${n} (🪙 -${c.toLocaleString()})`); if (el.isConnected) this.puzzle(el); };
        if (F.admin) return go(); tb.disabled = true; (Fantasy.srvNo() ? Promise.resolve(false) : FzSrv.puzBuy(n)).then((ok: any) => { tb.disabled = false; if (ok) go(ok); }); return; }   // 서버가 코인을 빼고 토큰을 준다   // 서버가 차감을 확인한 뒤
      const pi = ev.target.closest('[data-pzinfo]'); if (pi) { const [g, n] = pi.dataset.pzinfo.split(/:(?=\d+$)/); return this.puzPackInfo(g, +n); }
      const pc = ev.target.closest('[data-pzclaim]'); if (pc) { const v = pc.dataset.pzclaim; return this.puzClaim(v === 'sp' ? 'sp' : +v, () => { if (el.isConnected) this.puzzle(el); }); }
      const pg = ev.target.closest('[data-pzgift]'); if (pg) return this.puzOpenGift(pg.dataset.pzgift, () => { if (el.isConnected) this.puzzle(el); });
      const ps = ev.target.closest('[data-psub]'); if (ps) { this._pzSub = ps.dataset.psub; return this.puzzle(el); }
      if (ev.target.closest('[data-ptbuy]')) return this.ptkBuy(() => { if (el.isConnected) this.puzzle(el); });
      const c = ev.target.closest('[data-pclaim]'); if (!c || c.disabled) return;
      const [kind, i] = c.dataset.pclaim.split(':'), m = (E2 as Dict)[kind][+i]; if (this.mState(E2, PX, kind, +i) !== 'ok') return;
      if (Fantasy.srvNo()) return;
      if (FzSrv.on()) { c.disabled = true; return FzSrv.claim('puz', kind, +i, PX, m, () => this.puzzle(el)); }
      (kind === 'daily' ? PX.d : PX.w).got[i] = 1;
      if (kind === 'daily' && m.k === 'all') PX.w.c.days = (PX.w.c.days || 0) + 1;
      PX.tok += m.tok; $.UI.toast(`미션 보상 — 퍼즐 토큰 +${m.tok}`); this.save(); this.badge(); this.puzzle(el); };
    el.querySelectorAll('[data-pzf]').forEach((b: any) => b.onclick = () => { this._pzPick = +b.dataset.pzf; this.puzzle(el); });
    const cc = el.querySelector('[data-pzc]'); if (cc) cc.onclick = () => { this._pzPick = null; this.puzzle(el); };
    el.querySelectorAll('.pz-board.picking .pz-hole').forEach((h: any) => h.onclick = () => {
      const bi = +h.closest('.pz-board').dataset.bi, k = h.dataset.k;
      const done = () => { this._pzPick = null; this.puzzle(el); const c = el.querySelector(`.pz-pc[data-k="${k}"]`); if (c) c.classList.add('pop'); $.UI.toast(`중복 조각 ${NF}개로 ${$.UI.esc(Z.boards[bi]!.name)} 한 칸을 채웠어요`, 3000); };
      if (Fantasy.srvNo()) return;
      if (FzSrv.on() && !F.admin) return FzSrv.puzFill(bi, k).then((ok: any) => { if (ok) done(); });   // 서버가 채운다
      if (!this.puzFill(bi, k)) return;
      this._pzPick = null; this.puzzle(el); const c = el.querySelector(`.pz-pc[data-k="${k}"]`); if (c) c.classList.add('pop');
      $.UI.toast(`중복 조각 ${NF}개로 ${$.UI.esc(Z.boards[bi]!.name)} 한 칸을 채웠어요`, 3000);
    });
    const rs = el.querySelector('[data-pzreset]'); if (rs) rs.onclick = () => {
      if (!confirm('퍼즐 진행(모은 조각 · 중복)을 모두 지울까요? 개발 테스트용입니다.')) return;
      F.puzzle = { have: {} }; this._pzPick = null;
      Fantasy.saveSoon();
      $.UI.toast('퍼즐을 초기화했어요'); this.puzzle(el);
    };
  },
  // 교환: RS27 카드 → 이벤트 토큰(진행 중일 때) 또는 강화 보호권. 주전 · 강화한 카드는 빼고 고른다
  trade(el: any) {
    const FZ = Fantasy.on(), e = this.ev('rs27');
    if (!FZ) { el.innerHTML = this.head('교환', 'RS27 카드를 이벤트 토큰이나 강화 보호권으로 바꿀 수 있어요.') + '<div class="card"><p class="pk-note">판타지 모드에서 쓸 수 있어요.</p></div>'; return; }
    const F = Fantasy.F(), on = (u: any) => Object.values(F.lineup || {}).includes(u), L = F.cards.filter((c: any) => c.rs).sort((a: any, b: any) => b.ovr - a.ovr || a.uid - b.uid), lv = this.live('rs27');
    const val = (c: any) => (e as any)!.trade.find(([m]: any) => c.ovr >= m), X = lv ? this.st('rs27') : null;
    el.innerHTML = this.head('교환', `RS27 카드 1장을 ${lv ? '이벤트 토큰이나 ' : ''}강화 보호권(OVR 85 이상)으로 바꿀 수 있어요. 주전으로 뛰는 카드는 교환할 수 없어요.`) + `
      <div class="card"><div class="card-head"><h3>RS27 카드 <small>${L.length}장${lv ? ` · 🎟 ${X.tok.toLocaleString()} 보유` : ' · 이벤트가 끝나 토큰 교환은 닫혔어요'}</small></h3></div>
        <div class="fe-trg">${L.length ? L.map((c: any) => { const [, tk, pr] = val(c), busy = on(c.uid), arm: any = this._arm === c.uid;
          return `<div class="fe-tr${busy ? ' busy' : ''}"><div data-uid="${c.uid}">${Packs.card(Fantasy.view(c), 'xs')}</div><div class="fe-tra">${busy ? '<small>주전 출전 중</small>' : `${lv ? `<button class="btn-ghost sm${arm === 'tok' ? ' arm' : ''}" data-tr="${c.uid}:tok">🎟 ${tk}</button>` : ''}${pr ? `<button class="btn-ghost sm" data-tr="${c.uid}:prot">🛡 ${pr}</button>` : ''}`}${c.lv ? `<small>${c.lv}강</small>` : ''}</div></div>`; }).join('')
          : '<p class="pk-note" style="padding:20px 0">RS27 카드가 없어요. 이벤트 미션 · 이벤트 상점 · 팩에서 얻을 수 있어요.</p>'}</div></div>`;
    el.onclick = (ev: any) => {
      const b = ev.target.closest('[data-tr]'); if (!b) return;
      const [u, how] = b.dataset.tr.split(':'), c = F.cards.find((x: any) => String(x.uid) === u); if (!c || on(c.uid)) return;
      const key = u + ':' + how; if (this._arm !== key) { this._arm = key; el.querySelectorAll('.arm').forEach((x: any) => { x.classList.remove('arm'); x.textContent = x.dataset.t || x.textContent; }); b.dataset.t = b.textContent; b.classList.add('arm'); b.textContent = '한 번 더 누르면 교환'; return; }
      this._arm = null; const [, tk, pr] = val(c);
      if (Fantasy.srvNo()) return;
      if (FzSrv.on()) { if (how === 'prot' && !pr) return; return FzSrv.trade(c, how, () => this.trade(el)); }   // 서버가 토큰 · 보호권을 준 뒤 카드를 뺀다
      F.cards = F.cards.filter((x: any) => x !== c); delete Fantasy._cl['fz-' + c.uid]; F.staff = F.staff.filter((x: any) => x !== c.uid);
      if (how === 'prot' && !pr) return;
      if (how === 'tok' && this.live('rs27')) { this.st('rs27').tok += tk; $.UI.toast(`${c.name} RS27 → 🎟 +${tk}`); } else { F.prot = (F.prot || 0) + pr; $.UI.toast(`${c.name} RS27 → 🛡 강화 보호권 +${pr}`); }
      try { typeof $.Act !== 'undefined' && $.Act.ev('trade', how === 'tok' && this.live('rs27') ? 'token' : 'prot', 1, 0, `교환 · RS27 ${c.name} (OVR ${c.ovr}) → ${how === 'tok' && this.live('rs27') ? `이벤트 토큰 🎟 ${tk}` : `강화 보호권 ${pr}장`}`); } catch (x: any) {}
      if ($.App.careerActive) $.SaveSystem.commit(); else this.save();
      this.trade(el);
    };
  },
} as Dict);
// 안 받은 보상 표시: 이벤트 메뉴 글씨 오른쪽 위 빨간 점 (오늘 일일보상 · 안 쓴 쿠폰). 해당 탭에도 점
FzEvent.todo = function () {
  if (!Fantasy.on()) return {};
  const F = $.App.state.fantasy || {}, D = F.daily || {}, used = ($.App.state && $.App.state.coupons) || {}, t = this.today();
  const daily = !(D.days || {})[this.rday()], coupon = Object.entries($.Coupon.LIST).some(([k, c]: any) => !c.hidden && !c.infinite && !(k[0] === '#' ? Object.keys(used).some((u: any) => typeof $.LMHash === 'function' && '#' + $.LMHash(u) === k) : used[k]) && (!c.until || c.until >= t));
  return { daily, coupon, more: this.EVS.some((e: any) => this.claimable(e.id)) || this.claimable('puz') };
};
FzEvent.badge = function () {
  const T = this.todo(), any = T.daily || T.coupon || T.more;
  document.querySelectorAll('a[href^="#event-"]').forEach((a: any) => {
    const tab = a.getAttribute('href').slice(7), top = a.classList.contains('tb-link');   // tb-link = 대메뉴 '이벤트'
    a.classList.toggle('fe-dot', top ? !!any : !!T[tab]);
  });
};
// 메인 메뉴 오른쪽(설정 옆): 코인 · 강화 보호권 상시 표시 (판타지 모드)
FzEvent.wallet = function () {
  const sb = document.getElementById('sidebar'); if (!sb) return;
  let w = document.getElementById('fz-wallet');
  if (!Fantasy.on() || !$.App.state.fantasy) { if (w) w.remove(); return; }
  if (!w) { w = document.createElement('a'); w.id = 'fz-wallet'; (w as any).href = '#fantasy-shop'; w.title = '보유 코인 · 강화 보호권 (누르면 팩 상점)'; sb.appendChild(w); }
  const F = $.App.state.fantasy, txt = F.admin ? '🪙 ∞ · 🛡 ∞' : `🪙 ${(F.coins || 0).toLocaleString()} · 🛡 ${F.prot || 0}`;
  if (w.dataset.t !== txt) { w.dataset.t = txt; w.innerHTML = F.admin ? '<span>🪙 ∞</span><span>🛡 ∞</span>' : `<span>🪙 ${(F.coins || 0).toLocaleString()}</span><span>🛡 ${F.prot || 0}</span>`; }
};
setInterval(() => { try { FzEvent.badge(); FzEvent.wallet(); } catch (e: any) {} }, 700);
$.Views['event-daily'] = (el: any) => FzEvent.daily(el);
$.Views['event-trade'] = (el: any) => FzEvent.trade(el);
$.Views['event-coupon'] = (el: any) => FzEvent.coupon(el);
$.Views['event-more'] = (el: any) => FzEvent.more(el);
$.Views['event-puzzle'] = (el: any) => { FzEvent._ev = 'puzzle'; FzEvent.more(el); };
$.Views['fantasy-history'] = (el: any) => $.Views['club-history'](el);
}
// js/fzai.js 자리
export function install3() {

// 연결: Squad.apply 뒤(Fantasy.inject) · 하루마다(Fantasy.daily) · 경기로(Draft.matchDay)
(() => {
  const inj = Fantasy.inject; Fantasy.inject = function (...a: any[]) { const r = inj.apply(this, a); try { FzAI.apply(); } catch (e: any) { console.warn('[fzai]', e); } return r; };
  const dly = Fantasy.daily; Fantasy.daily = function (...a: any[]) { const r = dly.apply(this, a); try { FzAI.week(); FzAI.apply(); } catch (e: any) { console.warn('[fzai]', e); } return r; };
  const md = $.Draft.matchDay; $.Draft.matchDay = function (...a: any[]) {
    if (!Fantasy.on() || $.Draft.missing().length) return md.apply(this, a);
    FzAI.preMatch(() => md.apply($.Draft, a));
  };
})();
}
// js/online.js 자리
export function install4() {
$.Views['fantasy-online'] = async (el: any) => { await Packs.load(); if (!Fantasy.on()) return $.Router.go('portal-overview'); Online.view(el); };
}
// js/online-match.js 자리
export function install5() {
// 온라인 대련 경기 (2 · 3 · 4단계): 실시간 밴픽 → 같은 시드로 두 화면이 같은 경기를 본다 → 세트 결과 · 다음 세트 · 시리즈 결과
//   밴픽: 한 수마다 relay 'mv' { set, step, c, role } — 서버가 번호를 매겨 두 화면에 같은 순서로 보낸다. 규칙 검사(차례 · 이미 쓴 챔피언)는 두 화면이 똑같이 한다
//   경기: Draft.make + Draft.act + Sim.create (커리어와 같은 엔진). 두 화면이 같은 입력을 쓰도록 로컬 저장에 따라 달라지는 값(패치 보정 · 컨디션 · 숙련도 · 특성)은
//         방장이 보낸 패치 표와 카드 스냅샷(숙련도 · 특성)만 쓴다. 시드는 방 시드 + 세트 번호
//   결과: 두 화면이 각자 계산하지만 점수는 방장 화면 결과(relay 'res')를 기준으로 한다 (브라우저마다 소수 계산이 아주 드물게 다를 때 대비)
//   다음 세트: 둘 다 '다음 세트'(relay 'nx')를 누르면 시작. 진 쪽이 블루
(() => {
  const isOl = (id: any) => typeof id === 'string' && id.startsWith('ol-');
  // ICON 카드: 모든 챔피언 숙련 최대 (시그니처는 스냅샷의 sig). 예전에는 숙련 상위 14개만 보내서, 전부 20인 ICON은 아무 14개만 남고 나머지 챔피언이 '기록 없음'이 됐다 (베타 제보)
  const iconMast = (c: any) => { const sig = new Set((c.m || []).filter((e: any) => e.sig).map((e: any) => e.c)), M = (typeof $.MasteryModel !== 'undefined' && $.MasteryModel.MAX) || 20;
    return ($.Champions.list || []).map((ch: any) => ({ c: ch.id, m: M, sig: sig.has(ch.id), g: 0 })); };
  // ---------- 엔진 연결: 'ol-' 팀 · 선수는 Online.T에서 찾고, 로컬 상태 대신 스냅샷을 쓴다 ----------
  const hook = () => {
    if ((hook as any).done) return; (hook as any).done = true;
    const dt = $.Draft.team; $.Draft.team = function (id: any) { return isOl(id) ? Online.TM[id] : dt.apply(this, arguments); };
    const pf = $.Player.find; $.Player.find = function (id: any) { if (isOl(id)) { for (const t of Object.values(Online.TM)) { const p = (t as any).players.find((x: any) => x.id === id); if (p) return { p, t }; } return null; } return pf.apply(this, arguments); };
    const mp = $.Mastery.pool; $.Mastery.pool = function (pid: any) { if (isOl(pid)) { const h = $.Player.find(pid); return (h && h.p.mast) || []; } return mp.apply(this, arguments); };
    if (typeof $.Traits !== 'undefined' && $.Traits.of) { const to = $.Traits.of; $.Traits.of = function (pid: any) { if (isOl(pid)) { const h = $.Player.find(pid); return ((h && h.p.tr) || []).map((id: any) => $.Traits.byId && $.Traits.byId[id]).filter(Boolean); } return to.apply(this, arguments); }; }
    if (typeof $.Cond !== 'undefined') {
      const co = $.Cond.ovr; $.Cond.ovr = function (p: any) { return p && isOl(p.id) ? 0 : co.apply(this, arguments); };
      const cf = $.Cond.of; $.Cond.of = function (pid: any) { return isOl(pid) ? 0 : cf.apply(this, arguments); };
      const ct = $.Cond.team; $.Cond.team = function (t: any) { return t && isOl(t.id) ? 0 : ct.apply(this, arguments); };
    }
    if (typeof $.Register !== 'undefined' && $.Register.forTeam) { const rf = $.Register.forTeam; $.Register.forTeam = function (t: any) { return t && isOl(t.id) ? null : rf.apply(this, arguments); }; }
    if (typeof $.Patch !== 'undefined') {
      const pp = $.Patch.pow; if (pp) $.Patch.pow = function (c: any, r: any) { return Online.simOn ? +((Online.pow || {})[c + '|' + r] || 0) : pp.apply(this, arguments); };
      const pa = $.Patch.adj; $.Patch.adj = function (c: any) { return Online.simOn ? +((Online.pow || {})[c + '|'] || 0) : pa.apply(this, arguments); };
    }
    // 경기 화면 진행(Live)도 공유 패치 수치로 계산: 예전에는 미리 계산만 공유값, 중계는 각자 로컬 패치값이라 같은 판 결과가 갈렸음
    if (typeof $.Sim !== 'undefined' && $.Sim.step) { const st = $.Sim.step; $.Sim.step = function (g: any) { return g && g.S && g.S.online && !Online.simOn ? Online.sim(() => st.apply(this, arguments)) : st.apply(this, arguments); }; }
    const tv = $.Draft.tacticsView; $.Draft.tacticsView = function (el: any, S: any) { if (!S || !S.online) return tv.apply(this, arguments); Online.sim(() => tv.call(this, el, S)); Online.tacPost(el); };
    const cr = $.Draft.coachR; $.Draft.coachR = function (S: any, k: any) { return S && S.online ? 10 : cr.apply(this, arguments); };   // 온라인: 코치 없이 같은 기준
    const lf = $.Live.finish; $.Live.finish = function () { const g = this.g; if (g && g.S && g.S.online) return Online.liveOver(g); return lf.apply(this, arguments); };
  };

  Object.assign(Online, {
    TM: {}, M: null, pow: null, simOn: false, tiers: null, _replay: null,
    // 같은 입력으로만 계산되게: 패치 보정을 방장 표로 바꾸고 계산
    sim(fn: any) { this.simOn = true; try { return fn(); } finally { this.simOn = false; } },
    // 내 카드 스냅샷 (대기실 표시 + 경기 계산용 숙련도 · 특성)
    mine() {
      const F = Fantasy.F(), t = $.App.db.teams.find((x: any) => x.id === F.team) || {};
      const lite = (c: any) => { const v = Fantasy.view(c), id = 'fz-' + c.uid;
        let m: any[] = []; try { m = $.Mastery.pool(id).slice().sort((a: any, b: any) => (b.m || 0) - (a.m || 0)).slice(0, c.icon ? 14 : 40).map((e: any) => ({ c: e.c, m: e.m || 0, sig: !!e.sig, g: e.g || 0 })); } catch (e: any) {}   // ICON은 받는 쪽에서 전 챔피언 20으로 채운다 (teamOf)
        let tr: any[] = []; try { tr = ($.Traits.of ? $.Traits.of(id) : []).map((x: any) => x.id); } catch (e: any) {}
        return { u: c.uid, cid: c.id, name: v.name, role: v.role, ovr: v.ovr, base: c.ovr, nation: v.nation, photo: v.photo, icon: v.icon, lv: v.lv, league: v.league, tm: v.tm, yy: v.yy, photoFit: v.photoFit, m, tr,
          team: { id: v.team.id, short: v.team.short, logo: v.team.logo, league: v.team.league, color: v.team.color } }; };
      const cards = Fantasy.ROLES.map((r: any) => Fantasy.card(F.lineup[r])).filter(Boolean).map(lite);
      if (cards[0]) cards[0]._ft = { short: t.short || '', logo: t.logo || '', color: t.color || '#888', league: t.league || '' };
      return { name: ($.App.state.manager && $.App.state.manager.name) || '감독', team: t.name || '', cards };
    },
    // 자리(1 · 2)의 팀: 대기실 스냅샷으로 만든다 (두 화면이 같은 자료)
    teamOf(n: any) {
      const s = this.room.seats[n] || {}, cards = s.cards || [], ft = (cards[0] && cards[0]._ft) || {}, enh = this.room.rules.enh !== false;
      const t: Dict = { id: 'ol-' + n, name: s.team || s.name || n + 'P', short: (ft.short || s.name || n + 'P').slice(0, 6), league: ft.league || 'LCK', color: ft.color || (n === 1 ? '#3b7bff' : '#e2575c'), logo: ft.logo || '', staff: [], cl: [], rep: 3 };
      t.players = cards.map((c: any, i: any) => ({ id: `ol-${n}-${c.role || i}`, name: c.name, role: c.role, ovr: enh ? c.ovr : (c.base || c.ovr), photo: c.photo, nation: c.nation, sub: false, mast: c.icon ? iconMast(c) : c.m || [], tr: c.tr || [], age: 22 }));
      return t;
    },
    need() { return Math.ceil((this.room.rules.sets || 1) / 2); },
    score() { const sc: Dict = { 1: 0, 2: 0 }; ((this.M && (this.M as any).series.games) || []).forEach((x: any) => { if (x.result) sc[+String(x.result.win).slice(3)]++; }); return sc; },
    over() { const sc = this.score(), n = this.need(); return sc[1] >= n ? 1 : sc[2] >= n ? 2 : 0; },
    blueSlot() { const G0 = this.M!.series.games.filter((x: any) => x.result); if (!G0.length) return 1; const last = G0[G0.length - 1], w = +String(last.result.win).slice(3); return w === 1 ? 2 : 1; },   // 진 쪽이 블루
    // ---------- 시작 · 세트 ----------
    matchStart() {
      hook();
      this.TM = { "ol-1": this.teamOf(1), "ol-2": this.teamOf(2) };
      this.M = { set: 0, series: { key: 'online:' + this.code, bo: this.room.rules.sets || 1, games: [] }, S: null, sub: 'draft', hostRes: {}, nx: {}, done: false };
      this.setStart();
    },
    setStart() {
      const M = this.M; M!.set++; M!.nx = {}; M!.seen = {}; M!.spd = null; M!.pz = false; M!.skip = 0; M!.sub = 'draft';
      const b = this.blueSlot(), teams: Dict = { B: 'ol-' + b, R: 'ol-' + (b === 1 ? 2 : 1) };
      const S = $.Draft.make({ series: M!.series, teams, us: this.slot === b ? 'B' : 'R', mode: 'direct' });
      S.id = `ol:${this.room.seed}:${M!.set}`; S.online = true; S.game = M!.set; if (!this.room.rules.fearless) S.fearless = [];
      M!.S = S; this.dsel = null; this.drole = null; $.Draft.sel = null; $.Draft.sels = []; $.Draft.q = ''; $.Draft.roleF = 'ALL'; this.turnAt = Date.now();
      try { $.Draft.overlay(this.introHtml(), 2400); } catch (e: any) {}
      this.stageDraw(true);
    },
    // relay 처리 (서버 순서 그대로)
    relay(m: any) {
      const d = m.data || {}, M = this.M;
      if (m.kind === 'meta') { this.meta = d.tiers || d; this.pow = d.pow || this.pow || {}; return; }
      if (!M) return;
      if (m.kind === 'mv') return this.move(d);
      if (m.kind === 'tac') return this.tacIn(d);
      if (m.kind === 'res' && d.set) { (M as any).hostRes[d.set] = d; return; }
      if (m.kind === 'spd' && d.set === (M as any).set) { (M as any).spd = d.s; (M as any).pz = !!d.pz; if (!this.host()) this.liveApply(); return; }
      if (m.kind === 'skip' && d.set === (M as any).set) { (M as any).skip = 1; if (!this.host()) this.liveApply(); return; }
      if (m.kind === 'seen' && d.set === (M as any).set) { ((M as any).seen ||= {})[m.from] = 1; this.bgSkip(); return this.resDraw(); }
      if (m.kind === 'nx' && d.set === (M as any).set) { (M as any).nx[m.from] = 1; if ((M as any).nx[1] && (M as any).nx[2] && (M as any).sub === 'res') this.setStart(); else this.resDraw(); }
    },
    move(d: any) {
      const M = this.M, S = M && (M as any).S; if (!S || (S as any).done || d.set !== (M as any).set || d.step !== (S as any).step) return;
      if (!$.Champions.byId[d.c] || $.Draft.taken(S).has(d.c)) return;
      try { this.sim(() => $.Draft.act(S, d.c, d.role || null)); } catch (e: any) { console.error('[online act]', e); }
      this.dsel = null; this.drole = null; this.turnAt = Date.now();
      if ($.Draft.ORDER[d.step][1] === 'pick') { const k = $.Draft.ORDER[d.step][0]; try { $.Draft._reveal = [{ c: d.c, k, n: (S as any).picks[k].length }]; $.Draft.overlay($.Draft.revealHtml(S), 1700); } catch (e: any) {} $.Draft._reveal = null; }
      if ((S as any).step >= $.Draft.ORDER.length) { (S as any).done = true; this.draftDone(); } else this.draftDraw();
    },
    // ---------- 밴픽 화면 ----------
    myTurn() { const S = this.M!.S, st = $.Draft.ORDER[S.step]; return !!st && st[0] === S.us && !S.done; },
    tierOf(c: any, r?: any) { const T = this.meta || {}; const L = r && r !== 'ALL' ? [r] : $.G.ROLES; let best: any = null; L.forEach((x: any) => { const e = (T[x] || []).find((y: any) => y[0] === c); if (e && (!best || e[1] < best)) best = e[1]; }); return best; },
    pool() {
      const S = this.M!.S, taken = $.Draft.taken(S), q = (this.dq || '').trim().toLowerCase(), rf = this.drf || 'ALL', rank: Dict = { S: 0, A: 1, B: 2, C: 3 };
      return $.Champions.list.filter((ch: any) => (rf === 'ALL' || (ch.positions || []).includes(rf)) && (!q || ch.name.toLowerCase().includes(q) || (ch.nameEn || '').toLowerCase().includes(q) || ch.id.toLowerCase().includes(q)))
        .map((ch: any) => ({ ch, t: this.tierOf(ch.id, rf), used: taken.has(ch.id) }))
        .sort((a: any, b: any) => (a.used - b.used) || ((a.t ? rank[a.t] : 9) - (b.t ? rank[b.t] : 9)) || a.ch.name.localeCompare(b.ch.name, 'ko'));
    },
    // 시간이 다 되면: 밴은 메타 1순위, 픽은 빈 포지션에 맞는 메타 1순위
    autoPick(k: any) {
      const S = this.M!.S, taken = $.Draft.taken(S), kind = $.Draft.ORDER[S.step][1], rank: Dict = { S: 0, A: 1, B: 2, C: 3 };
      const roles = kind === 'pick' ? $.Draft.openRoles(S, k) : $.G.ROLES;
      const L: any[] = []; roles.forEach((r: any) => (((this.meta || {})[r]) || []).forEach(([c, t]: any) => { if (!taken.has(c) && $.Champions.byId[c]) L.push([c, rank[t] ?? 5, r]); }));
      L.sort((a: any, b: any) => a[1] - b[1]);
      if (L.length) return { c: L[0][0], role: kind === 'pick' ? L[0][2] : null };
      const any = $.Champions.list.find((ch: any) => !taken.has(ch.id) && (kind === 'ban' || roles.some((r: any) => $.Draft.fits(ch.id, r))));
      return any ? { c: any.id, role: null } : null;
    },
    lock(c: any, role: any, by?: any) { const S = this.M!.S; if (!c) return; this.send({ t: 'relay', kind: 'mv', data: { set: this.M!.set, step: S.step, c, role: role || null, by: by || null } }); },
    tick() {
      const M = this.M; if (M && (M as any).sub === 'tac' && (M as any).S) return this.tacTick();
      if (!M || (M as any).sub !== 'draft' || !(M as any).S || (M as any).S.done) return;
      const lim = +this.room.rules.timer || 0, el = this.stage && this.stage.querySelector('.od-time'); if (!lim) { if (el) el.textContent = '∞'; return; }
      const left = Math.ceil((this.turnAt + lim * 1000 - Date.now()) / 1000); if (el) { el.textContent = Math.max(0, left); el.classList.toggle('low', left <= 10); }
      const S = (M as any).S, k = $.Draft.ORDER[S.step][0];
      if (left <= 0 && this.myTurn() && this._autoStep !== S.step) { this._autoStep = S.step; const a = $.Draft.sel && !$.Draft.taken(S).has($.Draft.sel) ? { c: $.Draft.sel, role: null } : this.autoPick(k); if (a) this.lock(a.c, a.role, 'time'); }
      // 상대가 끊겼거나 응답이 없으면 (제한 시간 + 8초) 내 화면이 대신 둔다
      if (left <= -8 && !this.myTurn() && this._autoStep !== S.step) { this._autoStep = S.step; const a = this.autoPick(k); if (a) this.lock(a.c, a.role, 'away'); }
    },
    // ---------- 밴픽 화면: 커리어 밴픽 보드(draftui.js의 d2)를 그대로 쓴다. 코치 노트 자리에 채팅 ----------
    //   칸 · 밴 · 정보 카드 · 챔피언 목록은 Draft.slot/banRow/card/drawGrid. 확정만 relay로 보낸다 (두 화면이 같은 순서로 Draft.act)
    tm(t: any, cls: any) { return $.G.team(t, cls).replace(/ data-tt="[^"]*"/, ''); },
    seatName(k: any) { const t = $.Draft.side(this.M!.S, k); return (this.room.seats[+t.id.slice(3)] || {}).name || t.short; },
    // 메타 등급은 방장이 보낸 표 기준 (두 화면이 같은 등급을 본다)
    withTier(fn: any) { const t0 = $.Draft.tier; $.Draft.tier = (c: any) => this.tierOf(c) || 'C'; try { return this.sim(fn); } finally { $.Draft.tier = t0; } },
    draftBody() {
      const M = this.M, S = M!.S, st = $.Draft.ORDER[Math.min(S.step, $.Draft.ORDER.length - 1)], k = st[0], mine = this.myTurn(), us = S.us, sc = this.score();
      const B = $.Draft.side(S, 'B'), R = $.Draft.side(S, 'R'), lim = +this.room.rules.timer || 0, nB = +B.id.slice(3), nR = +R.id.slice(3);
      const side = (k2: any) => `<section class="d2-team ${k2 === 'B' ? 'b' : 'r'}"><h4>${k2 === 'B' ? `<span>${$.UI.esc(this.seatName('B'))} · 블루</span>` : `<span>레드 · ${$.UI.esc(this.seatName('R'))}</span>`}</h4>${[0, 1, 2, 3, 4].map((i: any) => $.Draft.slot(S, k2, i)).join('')}
        <p class="d2-hint">${k2 === us ? '포지션은 고른 챔피언에 맞춰 자동으로 배치됩니다.' : '상대 픽은 순서대로 놓입니다.'}</p></section>`;
      return this.withTier(() => `
      <div class="d2 od2">
        <header class="d2-top">
          <div class="d2-tm">${this.tm(B, 'lg')}<b>${$.UI.esc(this.seatName('B'))}</b><small>블루${us === 'B' ? ' · 나' : ''}</small>${M!.series.bo > 1 ? `<span class="d2-sc">${sc[nB] || 0}</span>` : ''}</div>
          <div class="d2-mid">
            <div class="d2-ev">SET ${M!.set}${M!.series.bo > 1 ? ' · ' + M!.series.bo + '판 ' + this.need() + '선승' : ' · 단판'}${(S.fearless || []).length ? ' · 피어리스' : ''}</div>
            <div class="d2-ph"><span>${$.Draft.PHASE(S.step)}</span><b class="${k === 'B' ? 'b' : 'r'}${mine ? ' od-me' : ''}">${mine ? '▶ 내 차례' : $.UI.esc(this.seatName(k)) + ' 차례 · 기다리는 중'} · ${st[1] === 'ban' ? '밴' : '픽'}</b><em class="dr-timer od-time ${mine ? 'on' : ''}">${lim || '∞'}</em></div>
            <div class="d2-steps">${$.Draft.ORDER.map(([k2, kind]: any, i: any) => `<i class="${i < S.step ? k2.toLowerCase() : i === S.step ? 'now' : ''} ${kind}"></i>`).join('')}</div>
          </div>
          <div class="d2-tm r">${M!.series.bo > 1 ? `<span class="d2-sc">${sc[nR] || 0}</span>` : ''}<small>${us === 'R' ? '나 · ' : ''}레드</small><b>${$.UI.esc(this.seatName('R'))}</b>${this.tm(R, 'lg')}</div>
        </header>
        <div class="d2-bans"><div class="d2-bside">${$.Draft.banRow(S, 'B')}</div><div class="d2-lock">${(S.fearless || []).length ? `<b>${S.fearless.length}</b>피어리스로 잠김` : ''}</div><div class="d2-bside r">${$.Draft.banRow(S, 'R')}</div></div>
        <main class="d2-main">
          ${side('B')}
          <section class="d2-pool">
            <div class="d2-bar">
              <div class="d2-tabs">${['ALL', ...$.G.ROLES].map((r: any) => `<button class="${$.Draft.roleF === r ? 'on' : ''}" data-r="${r}">${r === 'ALL' ? '전체' : $.G.pos(r) + $.G.ROLE_KO[r]}</button>`).join('')}</div>
              <input class="d2-q" type="search" placeholder="챔피언 검색" value="${$.UI.esc($.Draft.q)}" autocomplete="off">
              <select class="d2-sort">${[['meta', '메타 등급'], ['us', '내 숙련도'], ['opp', '상대 숙련도'], ['name', '이름']].map(([v, l]: any) => `<option value="${v}" ${$.Draft.sort === v ? 'selected' : ''}>정렬: ${l}</option>`).join('')}</select>
            </div>
            <div class="d2-legend"><span><i class="d2-t S">S</i> 메타 등급 (방장 패치)</span><span><i class="d2-s">SIG</i> 내 시그니처</span><span><i class="d2-o"></i> 상대가 잘함</span><span>두 번 누르면 바로 확정</span></div>
            <div class="d2-grid"></div>
            ${$.Draft.card(S)}
          </section>
          ${side('R')}
          <aside class="d2-coach od-chat">
            <div class="d2-ch-h"><div><b>채팅</b><small>${$.UI.esc(this.seatName('B'))} vs ${$.UI.esc(this.seatName('R'))}</small></div></div>
            <div class="ol-log od-log">${this.chatHtml()}</div>
            <div class="od-say"><input id="ol-msg" class="od-msg" maxlength="200" placeholder="메시지 입력 (Enter)" autocomplete="off"><button class="btn-primary" data-o="say2">보내기</button></div>
          </aside>
        </main>
      </div>`);
    },
    gridDraw(b: any) { const S = this.M!.S, e0 = $.Draft.el; $.Draft.el = b; try { this.withTier(() => $.Draft.drawGrid(S)); } finally { $.Draft.el = e0; } },
    draftDraw() {
      const b = this.stage && this.stage.querySelector('.ols-body'); if (!b || !this.M || (this.M as any).sub !== 'draft') return;
      const q = b.querySelector('.d2-q'), m = b.querySelector('.od-msg'), act = document.activeElement, foc = q && act === q ? 'q' : m && act === m ? 'm' : '';
      const gs = (b.querySelector('.d2-grid') || {}).scrollTop || 0, mv = m ? m.value : '';
      b.innerHTML = this.draftBody(); this.gridDraw(b);
      const g = b.querySelector('.d2-grid'); if (g) g.scrollTop = gs;
      const m2 = b.querySelector('.od-msg'); if (m2) m2.value = mv;
      const L = b.querySelector('.od-log'); if (L) L.scrollTop = L.scrollHeight;
      if (foc) { const n = b.querySelector(foc === 'q' ? '.d2-q' : '.od-msg'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
      this.tick(); this.topDraw(); this.turnAlert();
    },
    // 내 차례가 되면: 화면 테두리가 빛나고, 가운데에 '내 차례' 배너 · 짧은 알림음, 다른 탭을 보고 있으면 탭 제목이 깜빡인다
    turnAlert() {
      const M = this.M, S = M && (M as any).S, mine = !!(S && (M as any).sub === 'draft' && this.myTurn()), st = this.stage; if (!st) return;
      st.classList.toggle('od-myturn', mine);
      const key = mine ? (M as any).set + ':' + (S as any).step : null;
      if (mine && this._turnKey !== key) {
        this._turnKey = key; const kind = $.Draft.ORDER[(S as any).step][1] === 'ban' ? '밴' : '픽';
        const bn = document.createElement('div'); bn.className = 'od-turn-bn'; bn.innerHTML = `<small>${$.Draft.PHASE((S as any).step)}</small><b>내 차례</b><span>챔피언을 ${kind}하세요</span>`;
        st.appendChild(bn); setTimeout(() => bn.remove(), 1600);
        this.ding();
        if (document.hidden) this.titleBlink(`▶ 내 차례 (${kind})`);
      }
      if (!mine) this._turnKey = null;
    },
    ding() {
      try { const ac = PackFX.ac(); if (!ac) return; const v = ((typeof $.Settings !== 'undefined' && $.Settings.load().volume) ?? 60) / 100; if (v <= 0) return;
        [[880, 0], [1320, .11]].forEach(([f, t]: any) => { const o = ac.createOscillator(), gn = ac.createGain(); o.type = 'sine'; o.frequency.value = f; const t0 = ac.currentTime + t;
          gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(.18 * Math.max(.3, v), t0 + .02); gn.gain.exponentialRampToValueAtTime(.001, t0 + .35); o.connect(gn).connect(ac.destination); o.start(t0); o.stop(t0 + .4); }); } catch (e: any) {}
    },
    titleBlink(txt: any) {
      if (this._blink) return; const t0 = document.title; let on = false;
      this._blink = setInterval(() => { if (!document.hidden || !this.M || (this.M as any).sub !== 'draft' || !this.myTurn()) { clearInterval(this._blink); this._blink = null; document.title = t0; return; } on = !on; document.title = on ? txt : t0; }, 900);
    },
    introHtml() {
      const M = this.M, S = M!.S, B = $.Draft.side(S, 'B'), R = $.Draft.side(S, 'R'), sc = this.score(), nB = +B.id.slice(3), nR = +R.id.slice(3);
      return `<div class="d2-intro"><div class="d2-vs">
        <div class="d2-vsd">${this.tm(B, 'xl')}<b>${$.UI.esc(this.seatName('B'))}</b><small>블루 진영${S.us === 'B' ? ' · 나' : ''}</small></div>
        <div class="d2-vsc"><small>온라인 대련 · SET ${M!.set}</small>${M!.series.bo > 1 ? `<b>${sc[nB] || 0} : ${sc[nR] || 0}</b><em>${M!.series.bo}판 ${this.need()}선승</em>` : '<b>VS</b><em>단판</em>'}</div>
        <div class="d2-vsd r">${this.tm(R, 'xl')}<b>${$.UI.esc(this.seatName('R'))}</b><small>레드 진영${S.us === 'R' ? ' · 나' : ''}</small></div>
      </div><div class="d2-lt">밴픽 준비 중…</div><div class="d2-lbar"><i></i></div></div>`;
    },
    choose(c: any) { if (!c) return; $.Draft.sel = c; this.dsel = c; this.draftDraw(); },
    lockSel() { const c = $.Draft.sel; if (!this.myTurn() || !c || $.Draft.taken(this.M!.S).has(c)) return; this.lock(c, null); },
    draftBind(b: any) {
      b.addEventListener('input', (e: any) => { if (e.target.classList.contains('d2-q')) { $.Draft.q = e.target.value; this.gridDraw(b); } });
      b.addEventListener('change', (e: any) => { if (e.target.classList.contains('d2-sort')) { $.Draft.sort = e.target.value; this.gridDraw(b); } });
      b.addEventListener('keydown', (e: any) => { if (e.target.classList.contains('od-msg') && e.key === 'Enter' && !e.isComposing) this.say(b.querySelector('.od-chat')); });
      b.addEventListener('click', (e: any) => {
        if (!this.M || (this.M as any).sub !== 'draft') return;
        if (e.target.closest('[data-o="say2"]')) return this.say(b.querySelector('.od-chat'));
        const tab = e.target.closest('.d2-tabs [data-r]'); if (tab) { $.Draft.roleF = tab.dataset.r; return this.draftDraw(); }
        if (e.target.closest('.dr-lockin')) return this.lockSel();
        const pb = e.target.closest('[data-pair]'); if (pb) return;
        const c = e.target.closest('.d2-grid [data-c]'); if (c && !c.classList.contains('off')) return this.choose(c.dataset.c);   // 상대 차례에도 눌러서 정보를 볼 수 있다
      });
      b.addEventListener('dblclick', (e: any) => { const c = e.target.closest('.d2-grid [data-c]'); if (c && !c.classList.contains('off') && this.myTurn()) { $.Draft.sel = c.dataset.c; this.lockSel(); } });
    },
    // ---------- 밴픽 끝 → 경기 ----------
    // ---------- 밴픽 끝 → 전술 회의 (60초) → 경기 ----------
    //   커리어 전술 화면(tacticsui.js)을 그대로 쓴다. 확정하면 relay 'tac' { set, k, T, picks } — 픽 스왑까지 담는다
    //   두 진영이 다 오면 같은 입력으로 경기를 계산한다. 시간이 지나면 지금 고른 전술로 자동 확정, 상대가 끝내 안 보내면 상대 코치 추천으로
    TAC_TIME: 60,
    draftDone() {
      const M = this.M, S = M!.S;
      if (!S.tactics || !S.tactics[S.us] || !S.tactics[S.us].plan) this.sim(() => $.Draft.initTactics(S));
      M!.tac = {}; M!.tacAt = Date.now(); M!.tacSent = false; $.Draft._swap = null;
      try { const t0 = $.Draft.st; $.Draft.st = () => S; try { $.Draft.overlay($.Draft.doneHtml(S).replace('전술 회의로 넘어갑니다…', `전술 회의 ${this.TAC_TIME}초`), 2600); } finally { $.Draft.st = t0; } } catch (e: any) {}
      M!.sub = 'tac'; this.stageDraw(true);
      const early = M!.tacEarly && M!.tacEarly[M!.set]; if (early) Object.values(early).forEach((d: any) => this.tacIn(d));
    },
    tacDraw() { const b = this.stage && this.stage.querySelector('.ols-body'); if (!b || !this.M || (this.M as any).sub !== 'tac') return; $.Draft.tacticsView(b, (this.M as any).S); },
    // 커리어 전술 화면을 온라인에 맞게: 타이머 · 확정 버튼 · 코치 이름 · 팀 툴팁
    tacPost(el: any) {
      const M = this.M; if (!M || (M as any).sub !== 'tac') return;
      el.querySelectorAll('[data-tt]').forEach((x: any) => x.removeAttribute('data-tt'));
      const ph = el.querySelector('.d2-ph'); if (ph) ph.innerHTML = `<span>전술 회의</span><em class="dr-timer od-tac-time on">${Math.max(0, Math.ceil(((M as any).tacAt + this.TAC_TIME * 1000 - Date.now()) / 1000))}</em>`;
      const ch = el.querySelector('.t3-right .d2-ch-h'); if (ch) ch.innerHTML = '<div><b>전술 분석</b><small>두 조합을 비교한 조언입니다</small></div>';
      const ft = el.querySelector('.dr-tac-foot'), opp = (M as any).S.us === 'B' ? 'R' : 'B';
      if (ft) ft.innerHTML = (M as any).tacSent
        ? `<span class="cr-dim">전술을 확정했습니다. ${(M as any).tac[opp] ? '' : $.UI.esc(this.seatName(opp)) + ' 님의 전술을 기다리는 중…'}</span><button class="btn-primary" disabled>확정 완료</button>`
        : `<span class="cr-dim">★ 추천 · ${this.TAC_TIME}초 안에 확정하지 않으면 지금 고른 전술로 시작합니다${(M as any).tac[opp] ? ' · 상대는 확정했습니다' : ''}</span><button class="btn-ghost dr-rec">추천대로</button><button class="btn-primary od-tac-ok">전술 확정 ▶</button>`;
      if ((M as any).tacSent) el.querySelectorAll('.t3-main button').forEach((x: any) => { x.disabled = true; });
      if (!el._olTac) { el._olTac = 1; el.addEventListener('click', (e: any) => { if (e.target.closest('.od-tac-ok')) { e.stopPropagation(); this.tacSend(); } }, true); }
    },
    tacPack(k: any, T: any) { const S = this.M!.S; return { set: this.M!.set, k, T: JSON.parse(JSON.stringify({ ...T, ins: $.Draft.insOf(T) })), picks: S.picks[k].map((x: any) => ({ c: x.c, role: x.role, pid: x.pid })) }; },
    tacSend(by?: any) {
      const M = this.M, S = M && (M as any).S; if (!S || (M as any).sub !== 'tac' || (M as any).tacSent) return;
      const T = (S as any).tactics[(S as any).us]; if ($.G.ROLES.some((r: any) => !T.roles[r])) T.roles = { ...((S as any).rec || {}).roles, ...T.roles };
      (M as any).tacSent = true; this.send({ t: 'relay', kind: 'tac', data: { ...this.tacPack((S as any).us, T), by: by || null } }); this.tacDraw();
    },
    tacIn(d: any) {
      const M = this.M; if (!M || !d || !d.k) return;
      if (d.set !== (M as any).set || (M as any).sub !== 'tac') { if (d.set >= (M as any).set) (((M as any).tacEarly ||= {})[d.set] ||= {})[d.k] = d; return; }   // 아직 밴픽 연출 중이면 받아 둔다
      if ((M as any).tac[d.k]) return;   // 먼저 온 것만 (서버 순서)
      (M as any).tac[d.k] = d;
      if ((M as any).tac.B && (M as any).tac.R) return this.tacGo(); this.tacDraw();
    },
    // 상대가 응답이 없을 때: 상대 코치 추천 전술 (두 화면이 같은 값을 계산한다)
    tacAway(k: any) { const S = this.M!.S; return this.sim(() => $.Draft.applyPlan(S, k, $.Draft.recPlan(S, k))); },
    tacGo() {
      const M = this.M, S = M!.S;
      ['B', 'R'].forEach((k: any) => { const d = M!.tac[k]; const ok = (d.picks || []).length === 5 && d.picks.every((x: any) => $.Champions.byId[x.c] && $.G.ROLES.includes(x.role)) && new Set(d.picks.map((x: any) => x.c)).size === 5 && d.picks.every((x: any) => S.picks[k].some((y: any) => y.c === x.c));
        if (ok) S.picks[k] = d.picks.map((x: any) => ({ c: x.c, role: x.role, pid: x.pid }));
        S.tactics[k] = d.T && d.T.roles ? d.T : this.tacAway(k); S.tactics[k].ins = $.Draft.insOf(S.tactics[k]); });
      S.phase = 'ready';
      M!.series.games.push({ game: S.game, teams: S.teams, bans: S.bans, picks: S.picks, tactics: S.tactics });
      // 결과를 먼저 끝까지 계산해 둔다 (방장 결과를 점수 기준으로 보낸다)
      //   한 번에 끝까지 계산하면 0.5~2초 멈춰서, 10ms씩 나눠 계산 (결과는 같음). 경기 화면은 계산이 끝난 뒤에 연다 (두 계산이 섞이지 않게)
      M!.myRes = null; M!.simDone = false; const setNo = M!.set;
      // 미리 계산한 결과는 방장만 보낸다 → 손님은 계산하지 않고 바로 경기 화면으로 (손님만 늦게 시작해 결과를 못 보던 문제 방지)
      let g: any = null, n = 0; if (this.host()) { try { g = this.sim(() => $.Sim.create(S, S.game)); } catch (e: any) { console.error('[online sim]', e); } } if (!g) M!.simDone = true;
      const fin = () => {
        if (this.M !== M || M!.set !== setNo) return;
        const res = g && g.over ? { win: g.over.win, t: g.t, k: [g.side.B.kills, g.side.R.kills] } : null;
        M!.myRes = res; M!.simDone = true;
        if (this.host() && res) this.send({ t: 'relay', kind: 'res', data: { set: M!.set, win: +S.teams[res.win].slice(3), t: res.t, k: res.k } });
      };
      const run = () => {
        if (this.M !== M || M!.set !== setNo || !g) return;
        try { this.sim(() => { const t0 = performance.now(), lim = document.hidden ? 1e9 : 10; while (!g.over && n++ < 6000 && performance.now() - t0 < lim) $.Sim.step(g); }); } catch (e: any) { console.error('[online sim]', e); g = null; return fin(); }
        if (g.over || n >= 6000) fin(); else setTimeout(run, 0);
      };
      if (g) run();
      M!.sub = 'ready'; this.stageDraw(true);
      clearTimeout(this._go); const t0 = Date.now(); const go = () => { if (this.M !== M || M!.set !== setNo) return; if (!M!.simDone || Date.now() - t0 < 3800) { this._go = setTimeout(go, 100); return; } this.liveStart(); }; this._go = setTimeout(go, 100);
    },
    tacTick() {
      const M = this.M, S = M!.S, left = Math.ceil((M!.tacAt + this.TAC_TIME * 1000 - Date.now()) / 1000), opp = S.us === 'B' ? 'R' : 'B';
      const el = this.stage && this.stage.querySelector('.od-tac-time'); if (el) { el.textContent = Math.max(0, left); el.classList.toggle('low', left <= 10); }
      if (left <= 0 && !M!.tacSent) this.tacSend('time');
      if (left <= -8 && !M!.tac[opp] && M!.awayTac !== M!.set) { M!.awayTac = M!.set; this.send({ t: 'relay', kind: 'tac', data: { ...this.tacPack(opp, this.tacAway(opp)), by: 'away' } }); }
    },
    readyBody() {
      const S = this.M!.S, row = (k: any) => { const t = $.Draft.side(S, k); return `<div class="od-sum ${k === 'B' ? 'b' : 'r'}"><h4>${$.UI.esc((this.room.seats[+t.id.slice(3)] || {}).name || t.short)} <small>${k === 'B' ? 'BLUE' : 'RED'}</small></h4><div>${S.picks[k].slice().sort((a: any, b: any) => $.G.ROLES.indexOf(a.role) - $.G.ROLES.indexOf(b.role)).map((x: any) => { const ch = $.Champions.byId[x.c] || {}, p = $.Player.find(x.pid); return `<span><img src="${ch.icon}" alt=""><b>${$.UI.esc(ch.name || x.c)}</b><small>${$.UI.esc(p ? p.p.name : '')}</small></span>`; }).join('')}</div></div>`; };
      return `<div class="ols-title od-ready"><small>SET ${this.M!.set}</small><h1>밴픽 완료</h1>${row('B')}${row('R')}<p class="ols-wait">곧 경기가 시작됩니다…</p></div>`;
    },
    async liveStart() {
      const M = this.M; if (!M || (M as any).sub !== 'ready') return;
      (M as any).sub = 'live'; this.stageDraw(true);
      const b = this.stage.querySelector('.ols-body'), host = document.createElement('div'); host.className = 'ol-live-host'; b.replaceChildren(host);
      $.Live.g = this.sim(() => $.Sim.create((M as any).S, (M as any).S.game)); $.Live.speed = this.host() ? $.Live.prefSpeed() : ((M as any).spd || 1); $.Live.feedSeen = 0; $.Live.banners = []; $.Live.capQ = []; $.Live.capSeen = 0;
      await $.Live.render(host);
      host.querySelectorAll('.lv-exit').forEach((x: any) => x.remove());
      this.liveCtl(host);
    },
    // 배속 · 일시정지 · 결과로: 방장만 정하고 손님 화면은 따라간다 (relay 'spd' { s, pz } · 'skip'). 예전에는 각자 바꿀 수 있어 두 화면 진행이 어긋났다 (베타 제보)
    liveCtl(host: any) {
      const M = this.M, c = host.querySelector('.lv-ctrl'); if (!c) return;
      if (this.host()) {
        const send = () => setTimeout(() => this.send({ t: 'relay', kind: 'spd', data: { set: M!.set, s: $.Live.speed, pz: !$.Live.playing && !($.Live.g && $.Live.g.over) } }), 0);
        c.querySelectorAll('.lv-speed button, .lv-pause').forEach((b: any) => b.addEventListener('click', send));
        const sk = c.querySelector('.lv-skip'); if (sk) sk.addEventListener('click', () => this.send({ t: 'relay', kind: 'skip', data: { set: M!.set } }), true);
        send();
        c.insertAdjacentHTML('beforeend', '<small class="od-ctl-note">배속 · 일시정지는 상대 화면에도 똑같이 적용됩니다</small>');
      } else {
        c.classList.add('od-guest');
        c.insertAdjacentHTML('beforeend', '<small class="od-ctl-note">배속 · 일시정지 · 결과로는 방장이 정합니다</small>');
        this.liveApply();
      }
    },
    // 다른 탭을 보는 동안에는 중계 화면(애니메이션)이 멈춘다 → 상대가 이미 경기를 다 봤으면 결과로 바로 넘긴다 (다음 세트가 안 넘어가던 원인)
    bgSkip() {
      const M = this.M; if (!M || (M as any).sub !== 'live' || !document.hidden || !Object.keys((M as any).seen || {}).some((n: any) => +n !== this.slot)) return;
      const g = $.Live.g, sk = $.Live.el && $.Live.el.querySelector('.lv-skip'); if (g && !g.over && sk) sk.click();
    },
    liveApply() {
      const M = this.M; if (!M || (M as any).sub !== 'live' || !$.Live.g || $.Live.g.S !== (M as any).S || !$.Live.el) return;
      const g = $.Live.g, el = $.Live.el;
      if ((M as any).skip) { if (!g.over) { const sk = el.querySelector('.lv-skip'); if (sk) sk.click(); } return; }
      const s = (M as any).spd || 1; if ($.Live.speed !== s) { $.Live.acc = ($.Live.acc || 0) * $.Live.speed / s; $.Live.speed = s; }
      el.querySelectorAll('.lv-speed button').forEach((b: any) => b.classList.toggle('on', +b.dataset.s === s));
      if (!g.over) { $.Live.playing = !(M as any).pz; const pb = el.querySelector('.lv-pause'); if (pb) pb.textContent = (M as any).pz ? '방장이 일시정지' : '일시정지'; }
    },
    liveStop() { try { $.Live.playing = false; clearInterval($.Live.timer); cancelAnimationFrame($.Live.raf); } catch (e: any) {} },
    // 세트 끝: 방장 결과가 있으면 그것으로 기록
    liveOver(g: any) {
      const M = this.M; if (!M || (M as any).S !== g.S) return;
      const game = (M as any).series.games.find((x: any) => x.game === g.S.game); if (!game) return;
      if (!game.result) {
        const local = +g.S.teams[g.over.win].slice(3), hr = (M as any).hostRes[(M as any).set], win = hr ? hr.win : local;
        game.result = { ...$.Season.gameResult(g), win: 'ol-' + win }; (M as any).diff = !!(hr && hr.win !== local);
        if (!this.host() && !hr) (M as any).waitHost = true;
      }
      if ((M as any).sub !== 'res') this.send({ t: 'relay', kind: 'seen', data: { set: (M as any).set } });   // 상대 화면에 '경기 끝까지 봤음' 표시
      (M as any).sub = 'res'; const ov = $.Live.el && $.Live.el.querySelector('.lv-over'); if (ov) { ov.innerHTML = ''; ov.classList.add('od-ovr'); }
      this.liveStop(); this.resDraw();
      const fin = this.over(); if (fin && !(M as any).done) { (M as any).done = true; this.record(fin); }
    },
    record(w: any) { try { const F = Fantasy.F(); const r = (F.duel ||= { w: 0, l: 0 }); if (w === this.slot) r.w++; else r.l++; } catch (e: any) {} },
    resHtml() {
      const M = this.M, game = M!.series.games.find((x: any) => x.game === M!.set), w = game && game.result ? +String(game.result.win).slice(3) : 0, sc = this.score(), fin = this.over(), me = this.slot, S = this.room.seats;
      const nm = (n: any) => $.UI.esc((S[n] || {}).name || n + 'P');
      const btn = fin ? (this.host() ? '<button class="btn-primary" data-o="lobby">대기실로</button>' : '<p class="ols-wait">방장이 대기실로 돌아가면 함께 돌아갑니다.</p>')
        : `<button class="btn-primary" data-o="nx"${M!.nx[me] ? ' disabled' : ''}>${M!.nx[me] ? '상대를 기다리는 중…' : '다음 세트'}</button><small class="od-nx">${[1, 2].map((n: any) => `${nm(n)} ${M!.nx[n] ? '<b class="ok">준비 ✓</b>' : n === me || (M!.seen || {})[n] ? '결과 보는 중' : '<b class="wt">아직 경기 보는 중…</b>'}`).join(' · ')}</small>`;
      return `<div class="od-res ${w === me ? 'win' : 'lose'}"><small>SET ${M!.set}${fin ? ' · 대련 종료' : ''}</small><b>${fin ? (fin === me ? '대련 승리' : '대련 패배') : w === me ? 'VICTORY' : 'DEFEAT'}</b>
        <div class="od-sc"><span>${nm(1)}</span><em>${sc[1]} : ${sc[2]}</em><span>${nm(2)}</span></div>
        ${M!.diff ? '<p class="od-diff">두 화면의 경기 계산이 달라 방장 화면 결과로 기록했습니다.</p>' : ''}${btn}</div>`;
    },
    resDraw() {
      const M = this.M; if (!M || (M as any).sub !== 'res') return; this.topDraw();
      let ov = $.Live.el && $.Live.el.isConnected && $.Live.el.querySelector('.lv-over');
      if (!ov) { const b = this.stage && this.stage.querySelector('.ols-body'); if (!b) return; ov = b.querySelector('.od-ovr') || (() => { const d = document.createElement('div'); d.className = 'od-ovr solo'; b.replaceChildren(d); return d; })(); }
      ov.classList.add('od-ovr'); ov.innerHTML = this.resHtml();
    },
    topDraw() {
      const st = this.stage; if (!st) return; const sc = this.M ? this.score() : { 1: 0, 2: 0 }, b = st.querySelector('.ols-score b'); if (b) b.textContent = `${sc[1]} : ${sc[2]}`;
      const i = st.querySelector('.ols-info'); if (i && this.M) i.textContent = `SET ${(this.M as any).set} · ${(this.RULES.sets.opts.find(([v]: any) => v === this.room.rules.sets) || [0, ''])[1]}${this.room.rules.fearless ? ' · 피어리스' : ''}`;
    },
  } as Dict);

  // ---------- 기존 흐름에 끼우기 ----------
  const on0 = Online.on;
  Online.on = function (m: any) {
    if (m.t === 'hi' && Array.isArray(m.relays)) this._replay = m.relays;
    if (m.t === 'relay') { if (m.kind === 'meta') { this.meta = (m.data && m.data.tiers) || m.data; this.pow = (m.data && m.data.pow) || {}; return this.draw(); } this.relay(m); return; }
    if (m.t === 'state') {
      const was = this.room && this.room.phase; on0.call(this, m);
      const ph = this.room && this.room.phase;
      if (ph === 'draft' && !this.M) { this.matchStart(); const R = this._replay; this._replay = null; if (R) R.forEach((x: any) => x.kind === 'meta' ? (this.meta = x.data.tiers || x.data, this.pow = x.data.pow || {}) : this.relay(x)); }
      if (ph !== 'draft' && this.M) {
        // 아직 결과 화면까지 못 간 세트가 있는데 방장이 대기실로 돌아가면: 방장이 보낸 결과로 채워 대련 기록이 빠지지 않게 (2026-12-10)
        const M = this.M; try { if (!M.done) { (M.series.games || []).forEach((x: any) => { const hr = (M.hostRes || {})[x.game]; if (!x.result && hr) x.result = { win: 'ol-' + hr.win }; }); const fin = this.over(); if (fin) { M.done = true; this.record(fin); } } } catch (e: any) {}
        this.liveStop(); clearTimeout(this._go); this.M = null; this.draw();
      }
      return;
    }
    return on0.call(this, m);
  };
  // 메타 확인: 방장이 포지션별 티어 + 패치 보정 표를 보낸다 (두 화면이 같은 경기 계산)
  Online.metaStart = function () {
    if (this.host()) {
      const T = $.MetaView.roleTiers(), tiers = Object.fromEntries(Object.entries(T).map(([r, L]: any) => [r, L.map((x: any) => [x.c, x.t])])), pow: Dict = {};
      try { $.Champions.list.forEach((ch: any) => { const a = $.Patch.adj(ch.id); if (a) pow[ch.id + '|'] = Math.round(a * 1e4) / 1e4; $.G.ROLES.forEach((r: any) => { const v = $.Patch.pow ? $.Patch.pow(ch.id, r) : 0; if (v) pow[ch.id + '|' + r] = Math.round(v * 1e4) / 1e4; }); }); } catch (e: any) {}
      this.meta = tiers; this.pow = pow; this.send({ t: 'relay', kind: 'meta', data: { tiers, pow } });
    }
    this.timeline(Date.now());
  };
  // 무대: 틀(위 · 아래 · 채팅)은 한 번만 만들고, 본문은 단계가 바뀔 때만 다시 그린다 (밴픽 · 관전 화면이 채팅 때문에 다시 그려지지 않게)
  const body0 = Online.stageBody;
  Online.stageDraw = function (force: any) {
    let st = this.stage, fresh = false;
    if (!st || !document.body.contains(st)) { st = this.stage = document.createElement('div'); document.body.appendChild(st); document.body.classList.add('ol-live'); fresh = true; }
    const R = this.room, S = R.seats, nm = (n: any) => S[n] ? $.UI.esc(S[n].name) : '-';
    const sub = this.M ? this.M.sub : R.phase === 'meta' ? this.sub || 'meta' : R.phase;
    st.className = `ol-stage s-${sub}`;
    if (fresh) {
      st.innerHTML = `<div class="ols-top"><b class="ols-brand">LM 27<span>RANKED DUEL</span></b>
          <div class="ols-score"><span class="b">${nm(1)}</span><b>0 : 0</b><span class="r">${nm(2)}</span></div>
          <div class="ols-info"></div><button class="ols-x" data-o="forfeit">나가기</button></div>
        <div class="ols-body"></div>
        <div class="ols-chat${this.chatOpen ? ' open' : ''}"><button class="ols-ct" data-o="chat">채팅 <b class="ols-unread"${this.unread ? '' : ' hidden'}>${this.unread}</b></button>
          <div class="ols-cb"><div class="ol-log">${this.chatHtml()}</div><div class="ol-say"><input id="ol-msg" maxlength="200" placeholder="메시지 입력 (Enter)" autocomplete="off"><button class="btn-ghost" data-o="say">보내기</button></div></div></div>`;
      this.bind(st);
      const b = st.querySelector('.ols-body'); this.draftBind(b);
      b.addEventListener('click', (e: any) => { const o = e.target.closest('[data-o]'); if (!o || o.disabled) return; if (o.dataset.o === 'nx' && this.M) { this.send({ t: 'relay', kind: 'nx', data: { set: this.M.set } }); } });
      clearInterval(this._dt); this._dt = setInterval(() => { if (!this.stage || !document.body.contains(this.stage)) return clearInterval(this._dt); this.tick(); }, 250);
    }
    const key = sub + ':' + (this.M ? this.M.set : 0) + ':' + (sub === 'meta' ? !!this.meta : '');
    if (force || fresh || key !== this._bodyKey) {
      this._bodyKey = key; const b = st.querySelector('.ols-body');
      if (sub === 'draft' && this.M) this.draftDraw();
      else if (sub === 'tac') this.tacDraw();
      else if (sub === 'ready') b.innerHTML = this.readyBody();
      else if (sub === 'live') { /* liveStart가 채운다 */ }
      else if (sub === 'res') this.resDraw();
      else b.innerHTML = body0.call(this, sub);
    }
    this.topDraw();
  };
  document.addEventListener('visibilitychange', () => { try { Online.bgSkip(); } catch (e: any) {} });
  Online.stageOff = function () { clearInterval(this._mt); clearInterval(this._dt); this._t0 = null; this.liveStop(); if (this.stage) { this.stage.remove(); this.stage = null; } this._bodyKey = null; document.body.classList.remove('ol-live'); };
  // 메타 화면 (상위 8개만 보여 준다)
  Online.stageBody = function (sub: any) {
    if (sub === 'meta') {
      const M = this.meta, CH = (r: any) => (M && M[r] || []).slice(0, 8).map(([c, t]: any, i: any) => `<div class="ol-mc t-${t}" style="--d:${i * 50}ms">${$.MetaView.ic(c)}<span>${$.UI.esc($.MetaView.nm(c))}</span><b>${t}</b></div>`).join('');
      return `<div class="ols-meta"><div class="ols-mh"><div><small>PRE-GAME</small><h2>메타를 확인하세요</h2></div><div class="ols-cd"><b class="ols-left">${this._left ?? 12}</b><small>초 뒤 밴픽</small></div></div>
        ${M ? `<div class="ol-mgrid">${$.G.ROLES.map((r: any) => `<div class="ols-role"><h4>${$.G.pos(r)} ${$.G.ROLE_KO[r]}</h4>${CH(r)}</div>`).join('')}</div>` : '<p class="ols-wait">방장 화면에서 메타를 받는 중…</p>'}</div>`;
    }
    if (sub === 'draft') return '<div class="ols-title"><small>BAN / PICK</small><h1>밴픽 준비 중…</h1></div>';
    return body0.call(this, sub);
  };
  // 채팅이 와도 무대 본문은 다시 그리지 않는다 (위의 stageDraw가 key로 막는다). 대기실 문구 수정
  const lobby0 = Online.lobby;
  Online.lobby = function (el: any) { lobby0.call(this, el); const n = el.querySelector('.ol-cols .pk-note'); if (n) n.textContent = '진영: 1세트는 1P가 블루, 다음 세트부터는 앞 세트에서 진 쪽이 블루입니다.'; };
  // 메타 단계가 끝나면 방장이 밴픽으로 (기존 timeline 그대로) — 그 전에 챔피언 자료를 읽어 둔다
  Promise.resolve().then(() => { try { $.Champions.load && $.Champions.load(); $.Stats.load && $.Stats.load(); $.Mastery.load && $.Mastery.load(); } catch (e: any) {} });
})();
}
// js/ranking.js 자리
export function install6() {
setInterval(() => Ranking.tick(), Ranking.EVERY);
setTimeout(() => Ranking.tick(), 30000);   // 켠 뒤 30초에 한 번 (예전에는 첫 업로드까지 5분 — 짧게 하고 끄면 갱신이 안 됐다)
document.addEventListener('visibilitychange', () => { if (document.hidden) Ranking.tick(true); });   // 다른 탭으로 가거나 창을 닫기 전에도
// 대련이 끝나면 바로 올린다
if (typeof Online !== 'undefined' && Online.record) { const rec = Online.record.bind(Online); Online.record = function (w: any) { rec(w); setTimeout(() => Ranking.tick(), 500); }; }
// 로그인하면 바로 한 번 올린다
if (typeof $.Cloud !== 'undefined' && $.Cloud.sub) { let was: any = null; $.Cloud.sub(() => { const m = $.Cloud.member(); if (m && was === false) setTimeout(() => Ranking.tick(), 1500); was = m; }); }

// 모드 안 랭킹 화면 (커리어 > 랭킹 · 판타지 > 랭킹): 창을 띄우지 않고 화면에 바로 순위표 (지금 모드 순위표만)
Ranking.page = function (el: any, def: any) {
  const head = typeof $.Career !== 'undefined' && $.Career.head ? $.Career.head('랭킹', (Ranking.fz() ? '다른 구단과 구단 가치 · 대련 순위를 비교해요.' : '다른 감독들과 순위를 비교해요.') + ' 디스코드 · 구글로 로그인하면 자동으로 참여합니다.') : '<h2>랭킹</h2>';
  if (!Ranking.on()) { el.innerHTML = `<div class="cr-page rk-page">${head}<div class="card"><p>랭킹 서버가 아직 연결되지 않았습니다</p></div></div>`; return; }
  const BS = Ranking.boards(); if (!BS.some((b: any) => b[0] === def)) def = BS[0][0];
  el.innerHTML = `<div class="cr-page rk-page">${head}<div class="card rk-inline">${Ranking.rkHtml(BS, def)}</div></div>`;
  Ranking.rkBind(el.querySelector('.rk'), def);
};
$.Views['career-ranking'] = (el: any) => Ranking.page(el, 'career');
$.Views['fantasy-ranking'] = (el: any) => Ranking.page(el, 'fz_value');
}
// js/wallet.js 자리
export function install7() {

(() => {
  if (typeof Fantasy === 'undefined') return;
  // 판타지 저장을 처음 볼 때마다 서버 잔액으로 맞춘다 (불러오기 · 새로고침 복귀 · 관리자 모드 해제)
  const look = () => { const F = Wallet.F(); if (F && !Wallet._seen.has(F)) { Wallet._seen.add(F); Wallet.sync(); } };
  const F0 = Fantasy.F; Fantasy.F = function (...a: any[]) { const r = F0.apply(this, a); try { look(); } catch (e: any) {} return r; };
  // 새 판타지 시작
  if (Fantasy.begin) { const b0 = Fantasy.begin; Fantasy.begin = function (...a: any[]) { const r = b0.apply(this, a); try { const F = Wallet.F(); if (F) { Wallet._seen.add(F); Wallet.reset(); } } catch (e: any) {} return r; }; }
  // 1분마다 서버 잔액으로 다시 맞추고, 쌓인 받기를 보낸다 (화면에 돌아올 때도)
  setInterval(() => { try { look(); Wallet.sync(); } catch (e: any) {} }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') try { Wallet.sync(); } catch (e: any) {} });
})();
}
// js/fzsrv.js 자리
export function install8() {

(() => {
  // 주간 초기화: 실제 시간 한국 월요일 0시 (팩 주간 한도 · 픽업 교체 · 이벤트 주간 미션 · 이벤트 상점 주간 한도)
  if (typeof Packs !== 'undefined') Packs.week = () => FzSrv.weekNo();
  if (typeof FzEvent !== 'undefined') FzEvent.monday = () => FzSrv.monday();
  // 지갑을 맞출 때 나머지 재화도 같이
  if (typeof Wallet !== 'undefined') { const s0 = Wallet.sync; Wallet.sync = async function (...a: any[]) { const r = await s0.apply(this, a); try { await FzSrv.sync(); } catch (e: any) {} return r; }; }
})();
}
// js/fzverify.js 자리
export function install9() {

(() => {
  if (typeof Wallet === 'undefined' || typeof FzSrv === 'undefined') return;
  // 대기열: 함수 요청(fn)도 보낸다
  const f0 = Wallet.flush;
  Wallet.flush = function (wait: any) {
    if (this._busy) return this._busy;
    const F = this.F(); if (!this.live() || !F) return Promise.resolve();
    if (!this.q(F).some((x: any) => x.fn)) return f0.call(this, wait);
    this._busy = (async () => {
      try {
        await $.Cloud.ensure();
        const Q = this.q(F); let rej = false;
        while (Q.length) {
          const x = Q[0];
          const d = x.fn ? await $.Cloud.call(x.fn, x.args) : await $.Cloud.call('fz_coin', { p_reason: x.r, p_amount: x.a, p_ref: x.ref });
          Q.shift();
          if (d && d.ok === false) rej = true;   // 서버가 거절 (의심 기록) — 화면을 서버 값으로 다시
          if (d && Number.isFinite(d.coins)) this.show(F, d.coins);
          if (x.fn === 'fz_prize' && d && d.protBal != null) F.prot = +d.protBal;
        }
        if (rej) setTimeout(() => this.sync(), 0);
      } catch (e: any) {}
      finally { this._busy = null; }
    })();
    return this._busy;
  };
  // 맞추기: 검증 SQL이 있으면 fz_state2 (카드 기록 · 리그 포함)
  const s0 = FzSrv.sync;
  FzSrv.sync = async function () {
    const F = this.F(); if (typeof Wallet === 'undefined' || !Wallet.live() || Wallet.off2 || !F) return;
    try {
      let S = await this.call('fz_state2');
      FzVer.ok = true;
      if (S && !S.inited) { await s0.call(this); S = await this.call('fz_state2'); }
      if (S && (!S.cardsIn || !S.league)) { await FzVer.setup(S); S = await this.call('fz_state2'); }
      if (S && S.ok) this.ok = true;
      this.apply(S); FzVer.apply(S);
    } catch (e: any) { if (Wallet.missing(e)) { FzVer.ok = false; return s0.call(this); } }
  };
  // 교환: 서버 기록의 카드로
  const t0 = FzSrv.trade;
  FzSrv.trade = async function (c: any, how: any, after: any) {
    if (!FzVer.on()) return t0.call(this, c, how, after);
    const F = this.F(); if (!F) return;
    try {
      await Wallet.flush(true);
      const d = await this.call('fz_trade', { p_cuid: c.uid, p_how: how });
      if (!d || !d.ok) { $.UI.toast(d && d.msg ? d.msg : '교환할 수 없습니다'); return after && after(); }
      F.cards = F.cards.filter((x: any) => x !== c); delete Fantasy._cl['fz-' + c.uid]; F.staff = F.staff.filter((x: any) => x !== c.uid);
      if (d.tok) { FzEvent.st('rs27').tok = +d.bal; $.UI.toast(`${c.name} RS27 → 🎟 +${d.tok}`); } else { F.prot = +d.protBal; $.UI.toast(`${c.name} RS27 → 🛡 강화 보호권 +${d.prot}`); }
      if ($.App.careerActive) $.SaveSystem.commit(); else FzEvent.save();
      return after && after();
    } catch (e: any) { $.UI.toast(this.bad(e), 3500); }
  };
  // 새 판타지: 서버 기록을 비운 뒤 스타터 카드 · 리그를 다시
  const r0 = Wallet.reset;
  Wallet.reset = async function () {
    await r0.call(this);
    const F = this.F(); if (!F || !FzVer.on()) return;
    F._wq = [];
    const t = $.App.db && $.App.db.teams.find((x: any) => x.id === F.team);
    try {
      if (t && t.league) await FzSrv.call('fz_league', { p_league: t.league });
      await FzSrv.call('fz_cards_add', { p_cards: (F.cards || []).map((c: any) => ({ u: c.uid, id: c.id, k: FzVer.kind(c) })) });
    } catch (e: any) {}
  };
})();
}
// js/fzdraw.js 자리
export function install10() {

(() => {
  if (typeof FzSrv === 'undefined' || typeof Wallet === 'undefined') return;
  // 맞추기: 뽑기 SQL이 있으면 fz_state3 (천장 · 픽업 · 받은 팩 · 스카우트)
  const s0 = FzSrv.sync;
  FzSrv.sync = async function () {
    await s0.call(this);
    if (!FzVer.ok) { FzDraw.ok = false; return; }
    try {
      const S = await this.call('fz_state3'); FzDraw.ok = true;
      const F = Wallet.F(); if (F && F._mw && FzDraw.on()) { const n = F._mw; F._mw = 0; FzDraw.winMats(n); }
      if (S.pity) Packs.pity = { ...Packs.pity, ...S.pity };
      if (S.pickups && S.pickups.length) Packs._pk = { w: Packs.week(), ids: S.pickups };   // 이번 주 픽업은 서버가 정한 2명
    } catch (e: any) { if (Wallet.missing(e)) FzDraw.ok = false; }
  };
  // 새 판타지: 창단 때 서버에서 이미 새로 만들었으면(스타터 카드가 서버에 있다) 다시 비우지 않는다
  const r0 = Wallet.reset;
  Wallet.reset = async function () {
    const S = typeof Fantasy !== 'undefined' && Fantasy.S;
    if (S && S.srv) { FzDraw.ok = true; FzVer.ok = true; return this.sync(); }
    return r0.call(this);
  };
})();
}
// js/fzduel.js 자리
export function install11() {
// 판타지 온라인 대련 결과 서버 확인 (2.0.4) — supabase/migrations/20261224000001_fz_duel.sql
//   대련을 시작하면 서로 서버 계정 번호를 주고받고(relay 'uid'), 대련이 끝나면 각자 결과를 서버에 보낸다
//   두 사람의 보고가 맞을 때만 서버가 승패를 센다 · 판타지 대련 랭킹은 서버가 센 승패로
(() => {
  if (typeof Online === 'undefined') return;
  const myUid = () => (typeof $.Cloud !== 'undefined' && $.Cloud.user && $.Cloud.user()) ? $.Cloud.user().id : null;
  const sendUid = (o: any) => { try { const u = myUid(); if (u) o.send({ t: 'relay', kind: 'uid', data: { uid: u } }); } catch (e: any) {} };
  // 계정 번호 주고받기
  if (Online.matchStart) { const m0 = Online.matchStart; Online.matchStart = function (...a: any[]) { const r = m0.apply(this, a); sendUid(this); return r; }; }
  const on0 = Online.on;
  Online.on = function (m: any) {
    if (m && m.t === 'relay' && m.kind === 'uid') { if (m.from !== this.slot && m.data && m.data.uid) { this._oppUid = String(m.data.uid); checkOpp(this); } else if (m.from === this.slot && !this._uidSent) this._uidSent = 1; return; }
    if (m && m.t === 'hi') { this._oppUid = null; this._chk = null; this._noRank = 0; }
    return on0.call(this, m);
  };
  if (Online.relay) { const r0 = Online.relay; Online.relay = function (x: any) { if (x && x.kind === 'uid') { if (x.from !== this.slot && x.data && x.data.uid) { this._oppUid = String(x.data.uid); checkOpp(this); } return; } return r0.call(this, x); }; }   // 다시 들어왔을 때 (지난 relay 다시 처리)
  // 상대 팀 확인 (supabase/migrations/20261226000000_fz_secure.sql): 상대 주전 카드(번호 · 카드 · OVR)가 서버 카드 기록과 맞는지
  //   안 맞으면 대련을 끝낸다. 카드 번호를 안 보내는 상대(예전 버전)는 대련은 하되 서버에 결과를 보내지 않는다 (랭킹에 안 셈)
  //   서버에 확인 함수가 아직 없으면 예전처럼
  const checkOpp = (o: any) => {
    const opp = o._oppUid, seat = o.room && o.room.seats && o.room.seats[o.slot === 1 ? 2 : 1];
    if (!opp || !seat || o._chk === opp || typeof $.Cloud === 'undefined' || !$.Cloud.on() || !myUid()) return;
    o._chk = opp; o._noRank = 0;
    const cards = (seat.cards || []).map((c: any) => ({ u: c.u, id: c.cid, ovr: c.ovr, base: c.base }));
    if (!cards.length || cards.some((c: any) => c.u == null || !c.id)) { o._noRank = 1; return; }
    $.Cloud.call('fz_team_check', { p_uid: opp, p_cards: cards }).then((d: any) => {
      if (!d || d.ok !== false || o._oppUid !== opp) return;
      o._noRank = 1; $.UI.toast('상대 팀 카드가 서버 기록과 맞지 않아 대련을 끝냅니다', 5000);
      try { o.close(); } catch (e: any) {} try { o.draw && o.draw(); } catch (e: any) {}
    }).catch((e: any) => { if (!(typeof Wallet !== 'undefined' && Wallet.missing(e))) console.warn('[fzduel] 상대 팀 확인', e.message); });
  };
  // 결과 보내기
  if (Online.record) {
    const rec0 = Online.record;
    Online.record = function (w: any) {
      const r = rec0.call(this, w);
      try {
        const key = `${this.code}:${this.room && this.room.seed}`, opp = this._oppUid;
        if (opp && !this._noRank && this.room && this.room.seed && typeof $.Cloud !== 'undefined' && $.Cloud.on() && myUid())
          $.Cloud.call('fz_duel_report', { p_key: key, p_opp: opp, p_win: w === this.slot }).then((d: any) => {
            if (d && d.tally) { const F = Fantasy.F(); if (F) F.duel = { w: d.tally.w, l: d.tally.l }; }   // 화면 승패도 서버 값으로
          }).catch(() => {});
      } catch (e: any) {}
      return r;
    };
  }
})();
}
// js/guard.js 자리
export function install12() {

(() => {
  if (typeof $.LMHash !== 'function') return;
  // 판타지 저장을 쓰는 곳마다 먼저 지키기를 건다 (불러오기 · 새 판타지 · 새로고침 복귀 모두 Fantasy.F를 거친다)
  if (typeof Fantasy !== 'undefined' && Fantasy.F) { const F0 = Fantasy.F; Fantasy.F = function (...a: any[]) { const r = F0.apply(this, a); try { Guard.arm(); } catch (e: any) {} return r; }; }
  setInterval(() => { try { Guard.arm(); } catch (e: any) {} }, 3000);   // Fantasy.F를 거치지 않고 바뀐 경우
  // 저장할 때 봉인값을 새로 붙인다
  if (typeof $.SaveSystem !== 'undefined') { const s0 = $.SaveSystem.snapshot; $.SaveSystem.snapshot = function (...a: any[]) { const F = Guard.F(); if (F && !F.admin) { try { Guard.arm(); F._sg = Guard.seal(F); } catch (e: any) {} } return s0.apply(this, a); }; }
  // 랭킹에 올릴 때 조작 표시를 함께 보낸다 → 서버는 의심 기록만 남긴다 (자동으로 숨기지 않음)
  if (typeof Ranking !== 'undefined' && Ranking.mine) { const m0 = Ranking.mine; Ranking.mine = function (...a: any[]) { const out = m0.apply(this, a), F = Guard.F(); if (F && F._tp) out.forEach((r: any) => { if (/^fz_/.test(r.board)) r.detail = { ...r.detail, tp: F._tp }; }); return out; }; }
})();
}
