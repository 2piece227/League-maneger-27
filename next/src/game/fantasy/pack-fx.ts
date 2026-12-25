// 카드팩 소리 · 배경 음악
import type { Dict } from '../../engine/types';
import { $ } from './env';

export const PackFX: Dict = {
  // 효과음 자리 (키 → 파일 경로). 예: open: 'audio/pack/open.mp3'
  SOUND: { shop: '', open: '', shake: '', monitor: '', flare: '', nation: 'assets/sfx/packs/whoosh.mp3', role: 'assets/sfx/packs/whoosh.mp3', team: 'assets/sfx/packs/whoosh.mp3', card: 'assets/sfx/packs/whoosh.mp3', cheer: 'assets/sfx/packs/cheer.mp3?v=2', upgrade: 'assets/sfx/packs/whoosh.mp3', walkout: 'assets/sfx/packs/whoosh.mp3', icon: 'assets/sfx/packs/whoosh.mp3', reveal: '' },
  // 전광판(모니터에 빨려 들어간 뒤 ~ 카드 공개)에서만 튼다 — shop: LIVE · STAFF 전광판 / icon: ICON 전광판. 나머지 카드 목록으로 넘어가면 줄어들며 꺼진다
  BGM: { shop: 'assets/sfx/packs/shop-worlds26.mp3', icon: 'assets/sfx/packs/icon-hof.mp3', rs: 'sc:rise-ft-the-glitch-mob-mako-1@37' },   // sc:사운드클라우드 곡@시작 초 (라이엇 공식 사운드클라우드 · RS27 = RISE 37초부터)
  // 파일이 없을 때 쓰는 기본음
  SYN: { shake: 'rumble', monitor: 'riser', flare: 'riser', nation: 'boom', role: 'boom', team: 'boom', icon: 'boom', card: 'boom', walkout: 'boom', cheer: 'cheer', reveal: 'whoosh', open: 'whoosh', snap: 'snap' },
  vol: .8, _bgm: null,
  // 배경 음악 설정을 따른다: 음악을 끄거나 재생기를 숨기면 팩 소리도 끄고, 음량도 같이
  muted() { return typeof $.Music !== 'undefined' && $.Music.pref && (!$.Music.pref.on || $.Music.pref.hide); },
  mv() { return typeof $.Music !== 'undefined' && $.Music.pref ? $.Music.pref.vol / 100 : 1; },
  sv() { const v = typeof $.Settings !== 'undefined' ? $.Settings.load().volume : 70; return Math.max(0, (Number.isFinite(+v) ? +v : 70) / 70); },   // 설정 › 효과음 볼륨 (기본 70 = 원래 크기)
  resume() { if (this._mu && typeof $.Music !== 'undefined' && $.Music.play) { this._mu = 0; if ($.Music.pref.on && !$.Music.pref.hide && !$.Music.held) $.Music.play(); } },
  sfx(k: any) {
    if (this.muted()) return;
    const u = this.SOUND[k];
    if (!u) { if (this.SYN[k]) this.synth(this.SYN[k]); return; }
    try { const a = new Audio(u); a.volume = Math.min(1, this.vol * this.mv() * this.sv()); a.play().catch(() => {}); } catch (e: any) {}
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
    const ac = this.ac(); if (!ac) return; const t = ac.currentTime + .02, out = ac.createGain(); out.gain.value = this.vol * this.mv() * this.sv(); out.connect(ac.destination);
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
    } else if (kind === 'snap') {   // 퍼즐 조각이 딱 끼워지는 소리
      const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(150, t + .09); this.env(ac, g, t, [[.004, .7, 1], [.14, .0001]]); chain(o, g, out); o.start(t); o.stop(t + .16);
      const n = this.noise(ac, .04), f = ac.createBiquadFilter(), ng = ac.createGain(); f.type = 'highpass'; f.frequency.value = 2200; this.env(ac, ng, t, [[.002, .4, 1], [.035, .0001]]); chain(n, f, ng, out); n.start(t);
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
