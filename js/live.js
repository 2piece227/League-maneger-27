// 경기 관전: 옵저버 중계 화면 (엔진은 js/matchsim.js)
// 화면 전체를 덮는 오버레이로 띄우고, 창 크기에 맞춰 맵 크기를 정한다 (태블릿에서도 스크롤 없이 한 화면).
const Live = {
  g: null, speed: 1, tab: (() => { try { return localStorage.getItem('lm27.lvtab') || 'comm'; } catch (e) { return 'comm'; } })(),
  // 마지막으로 고른 배속 (다음 경기에도 유지 — 베타 피드백: 매 경기 2배속을 다시 눌러야 했다)
  prefSpeed() { try { const v = +localStorage.getItem('lm27.lvspeed'); return this.SPEEDS && this.SPEEDS.includes(v) ? v : 1; } catch (e) { return 1; } }, timer: null, raf: null, tickAt: 0, feedSeen: 0, banners: [], bannerOn: false,
  SPEEDS: [1, 2, 4, 8],
  vmode: (() => { try { return localStorage.getItem('lm27.lvvis') || 'off'; } catch (e) { return 'off'; } })(),   // 시야 보기: off · all(양 팀) · B · R
  mode: (() => { try { return localStorage.getItem('lm27.lvmode') || 'hl'; } catch (e) { return 'hl'; } })(),   // hl 하이라이트 · full 전체 보기
  // 하이라이트 보기의 진행 속도 배율: 조용할 때 2배, 장면이 클수록 느리게 (5인 이상 한타는 0.15배 = 거의 실시간)
  pace(g) {
    if (this.mode !== 'hl' || g.over) return 1;
    const big = g.fights.reduce((a, f) => Math.max(a, f.size), 0);
    if (big) return big >= 5 ? .15 : big >= 3 ? .28 : .5;
    if (g.t < 12) return 1;
    // 곧 붙을 것 같으면 미리 늦춘다: 양 팀 셋 이상이 10 안쪽으로 가까워졌을 때
    const A = g.pl.filter(p => !p.dead && !p.recall), close = A.filter(p => A.some(q => q.side !== p.side && Sim.dist(p.pos, q.pos) < 10)); if (close.length >= 3 && g.t > 840) return .7;
    if (g.pl.some(p => p.tpCh)) return .6;
    const lk = g.kills[g.kills.length - 1]; if (lk && g.t - lk.t <= 3) return .5;
    if (Object.values(g.obj).some(ob => ob.prog && (ob.prog.B || ob.prog.R))) return .8;
    if (g.side.B.nxhp < 1 || g.side.R.nxhp < 1 || g.side.B.nexusT < 2 || g.side.R.nexusT < 2) return .6;
    return 2;
  },
  start(S) { Draft.useTac(S); this.g = Sim.create(S, S.game); this.speed = this.prefSpeed(); this.feedSeen = 0; this.banners = []; Router.go('match-live'); },
  // 정글 캠프 아이콘 (그림 파일 없이 작은 SVG): 블루 · 레드는 버프 색 문장, 일반 캠프는 마리 수만큼 점, 바위게는 청록
  CAMP_KO: { JB: '블루 파수꾼', JD: '붉은 덩굴정령', JG: '심술두꺼비', JW: '어스름 늑대', JR: '칼날부리', JK: '돌거북', crab: '바위게' },
  campIco(n) {
    const dots = { JG: [[12, 12, 5]], JW: [[8, 13, 3.6], [16, 13, 3.6], [12, 7, 2.6]], JR: [[12, 9, 3.4], [7, 15, 2.4], [12, 16.5, 2.4], [17, 15, 2.4]], JK: [[9, 12, 4.4], [16, 13, 3.2]] }[n];
    const body = n === 'JB' || n === 'JD' ? '<path d="M12 4 L18 12 L12 20 L6 12 Z" fill="#fff" opacity=".9"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>'
      : n === 'crab' ? '<path d="M6 14 Q12 6 18 14 Z" fill="#fff" opacity=".85"/>' : dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity=".85"/>`).join('');
    return `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="currentColor"/>${body}</svg>`;
  },
  ico(n, cls = '') { return `<img class="ob-ic ${cls}" src="assets/obj/${n}.png" alt="">`; },
  // 인벤토리: 아이템 6칸(제어 와드 포함) + 장신구
  // 정글 펫 아이템: 자란 단계(●●○)와 강타 강화 표시
  // 점수표 10명 (가운데 카드 · KDA 버튼 창)
  boardHTML(g) {
    return `<div class="lv-board">${G.ROLES.map(r => { const a = g.pl.find(p => p.side === 'B' && p.role === r), b = g.pl.find(p => p.side === 'R' && p.role === r);
      return `<div class="br"><span class="its">${this.inventory(a)}</span><em class="lvl">${a.lvl}</em><span class="kda">${a.k}/${a.d}/${a.a}</span><span class="cs">${Math.round(a.cs)}</span>${SoloQ.ic(a.c)}<i class="${a.gold >= b.gold ? 'b' : 'r'}">${a.gold >= b.gold ? '◀' : '▶'} ${(Math.abs(a.gold - b.gold) / 1000).toFixed(1)}K</i>${SoloQ.ic(b.c)}<span class="cs">${Math.round(b.cs)}</span><span class="kda">${b.k}/${b.d}/${b.a}</span><em class="lvl">${b.lvl}</em><span class="its r">${this.inventory(b)}</span></div>`; }).join('')}</div>`;
  },
  inventory(p) { const pet = it => p.role === 'JGL' && p.build.start && it.n === p.build.start.n && p.pet; return [...p.inv.map(it => pet(it) ? `<span class="it-pet s${p.pet}" title="정글 펫 · ${JunglePet.NAME[p.pet - 1]}${p.pet === 3 ? ' (강타 강화)' : ''}">${Stats.icon(it)}<b>${'●'.repeat(p.pet)}${'○'.repeat(3 - p.pet)}</b></span>` : Stats.icon(it)), p.wards ? `<span class="it-w">${Stats.icon(p.build.ward)}<b>${p.wards}</b></span>` : '', p.trinket ? `<span class="it-t">${Stats.icon(p.trinket)}</span>` : '', p.smite2 && p.petItem ? `<span class="it-smite" title="강타 강화 (정글 펫 완전 성장)">${Stats.icon(p.petItem)}</span>` : ''].join(''); },
  // 시리즈 스코어 (이 세트 전까지 + 끝났으면 이 세트 포함)
  score(S) { const sc = Season.seriesScore(S.series); return { B: sc[S.teams.B] || 0, R: sc[S.teams.R] || 0, need: S.series.fixed || Math.ceil((S.series.bo || 1) / 2) }; },   // 스크림: 정한 판수만큼 칸
  pips(n, need, cls) { if (need <= 1) return ''; return `<span class="lv-pips ${cls}">${Array.from({ length: need }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`; },

  async render(el) {
    clearInterval(this.timer); cancelAnimationFrame(this.raf); this.el = el;
    try {
      await Promise.all([Portal.ready, Mastery.load(), Champions.load(), Stats.load()]);
      if (!this.g || this.g.S !== App.state.draft && MatchLock.on()) { if (MatchLock.on()) return Router.go('match-draft'); return this.empty(el); }
      this.build(el);
    } catch (e) {
      console.error('[live]', e);
      el.innerHTML = `<div class="cr-page"><div class="card fx-empty"><b>경기 화면을 여는 중 문제가 생겼습니다</b><span>${UI.esc(String(e && e.message || e))}</span><a class="btn-ghost" href="#portal-overview">포털로</a></div></div>`;
    }
  },
  build(el) {
    const g = this.g, S = g.S, B = g.side.B.t, R = g.side.R.t, sc = this.score(S);
    const info = `${S.series.bo > 1 ? Season.tag(S.series, S.game) : '단판'} · ${S.official ? '공식 경기' : S.scrim ? '스크림' : '연습 경기'}`;
    // 중계 화면 (2026-12-11 개편, LCK 옵저버 화면 분석 기준): 경기 화면(지도)이 화면 전체, 카메라가 장면을 따라간다
    //   위: 가운데 점수판(드래곤 · 바론 · 포탑 · 골드 · 킬) + 경기 시간 · 세트 칸 / 양 끝: 오브젝트 타이머
    //   양옆 가장자리: 얇은 선수 카드 5장씩 / 아래 띠: 선택 선수 상세 · 블루 선수 캠 · 정보 카드(점수표 · 이야깃거리 · 골드 흐름) · 레드 선수 캠 · 미니맵
    //   한타 중에는 아래 띠의 캠 · 정보 카드를 내려 화면을 넓힌다. 바론 버프 중에는 파워플레이, 억제기가 깨지면 재생성 타이머
    el.innerHTML = `
      <div class="lv-full lv4"><div class="lv-wrap"><div class="lv-bc">
        <div class="lv-view"><div class="lv-map"><div class="lv-zoom"><img class="lv-bg" src="assets/map/rift.webp" alt=""><svg class="lv-svg" viewBox="0 0 100 100" preserveAspectRatio="none">${this.structures()}</svg><div class="lv-camps"></div><div class="lv-objs"></div></div></div><canvas class="lv-cv"></canvas><div class="lv-feed"></div></div>
        <div class="lv-top">
          <div class="lv-sb">
            <div class="lv-tm b">${G.team(B, 'sm')}<b>${UI.esc(B.short)}</b><span class="lv-sp b" title="세트 승리">${this.pips(sc.B, sc.need, 'b')}</span></div>
            <div class="lv-st b"><span class="dr" title="드래곤"></span><span class="bn" title="바론"></span><span class="tw" title="부순 포탑"></span><span class="gd" title="팀 골드"></span><b class="lv-k"></b></div>
            <div class="lv-vs">${this.ico('kills', 'sw')}</div>
            <div class="lv-st r"><b class="lv-k"></b><span class="gd" title="팀 골드"></span><span class="tw" title="부순 포탑"></span><span class="bn" title="바론"></span><span class="dr" title="드래곤"></span></div>
            <div class="lv-tm r"><span class="lv-sp r" title="세트 승리">${this.pips(sc.R, sc.need, 'r')}</span><b>${UI.esc(R.short)}</b>${G.team(R, 'sm')}</div>
          </div>
          <div class="lv-sb2"><span class="lv-dr b"></span><em class="lv-clock"></em><span class="lv-dr r"></span></div>
        </div>
        <div class="lv-corner l"><div class="lv-otm top"></div><div class="lv-cbar">${MatchLock.on() ? '' : '<button class="lv-btn lv-exit" title="밴픽 화면으로">✕</button>'}<small class="lv-info">${UI.esc(info)}</small></div></div>
        <div class="lv-corner r"><div class="lv-otm drag"></div><div class="lv-cbar">
          <button class="lv-btn lv-pause" title="일시정지">❚❚</button>
          <div class="seg lv-speed">${this.SPEEDS.map(s => `<button class="${this.speed === s ? 'on' : ''}" data-s="${s}">${s}x</button>`).join('')}</div>
          <button class="lv-btn lv-skip" title="남은 경기를 바로 계산">결과로</button>
          <button class="lv-btn lv-kda${this.kdaOn ? ' on' : ''}" title="점수표: KDA · CS · 골드 · 아이템 (단축키 Tab)">KDA</button>
          <details class="lv-opt"><summary class="lv-btn" title="보기 설정">보기 ▾</summary><div class="lv-optbox">
            <label>화면</label><div class="seg lv-camm" title="자동 카메라: 싸움 · 오브젝트 · 선수를 따라가며 확대합니다. 전체 지도: 협곡 전체를 한 화면에">${[['auto', '자동 카메라'], ['manual', '수동'], ['map', '전체 지도']].map(([m, n]) => `<button class="${this.camMode === m ? 'on' : ''}" data-c="${m}">${n}</button>`).join('')}</div>
            <label>배율</label><div class="seg lv-zf" title="카메라 확대 배율 (자동 · 수동 카메라). 수동 카메라는 끌어서 옮기고, 휠 · 두 손가락으로 확대합니다">${this.ZF.map(([v, n]) => `<button class="${this.zf === v ? 'on' : ''}" data-z="${v}">${n}</button>`).join('')}</div>
            <label>진행</label><div class="seg lv-mode" title="하이라이트: 평소에는 빠르게 넘기고, 교전 · 오브젝트 · 순간이동 때는 느리게 보여 줍니다">${[['hl', '하이라이트'], ['full', '전체 보기']].map(([m, n]) => `<button class="${this.mode === m ? 'on' : ''}" data-m="${m}">${n}</button>`).join('')}</div>
            <label>시야</label><div class="seg lv-vis" title="시야 보기: 와드와 시야가 닿는 곳. 한 팀을 고르면 그 팀이 못 보는 곳은 어둡게, 안 보이는 상대는 숨깁니다">${[['off', '끄기'], ['all', '양 팀'], ['B', B.short], ['R', R.short]].map(([m, n]) => `<button class="${this.vmode === m ? 'on' : ''}" data-v="${m}">${UI.esc(n)}</button>`).join('')}</div>
            <span class="lv-vispct"></span>
          </div></details>
        </div></div>
        <div class="lv-side b"></div><div class="lv-side r"></div>
        <div class="lv-inh b"></div><div class="lv-inh r"></div>
        <div class="lv-kfeed"></div>
        <div class="lv-capbar"><div class="lv-cap"></div><button class="lv-btn lv-dopen" title="지난 해설 · 오브젝트 기록">해설 기록</button></div>
        <div class="lv-drawer${this.drawer ? ' on' : ''}">
          <div class="seg lv-tabs">${[['comm', '해설'], ['evs', '기록']].map(([v, n]) => `<button class="${(this.tab || 'comm') === v ? 'on' : ''}" data-tab="${v}">${n}</button>`).join('')}<button class="lv-dclose" title="닫기">✕</button></div>
          <div class="lv-feedbox t-${this.tab || 'comm'}"><div class="lv-evs"></div><div class="lv-comm"></div></div>
        </div>
        <div class="lv-bot">
          <div class="lv-sel"></div>
          <div class="lv-pcam b"></div>
          <div class="lv-card"></div>
          <div class="lv-pcam r"></div>
          <div class="lv-mini"><canvas></canvas></div>
        </div>
        <div class="lv-kdabox${this.kdaOn ? ' on' : ''}"></div>
        <div class="lv-over"></div>
      </div></div></div>`;
    $('.lv-dopen', el).onclick = () => { this.drawer = !this.drawer; $('.lv-drawer', el).classList.toggle('on', this.drawer); const c = $('.lv-comm', el); c.scrollTop = c.scrollHeight; };
    $('.lv-dclose', el).onclick = () => { this.drawer = false; $('.lv-drawer', el).classList.remove('on'); };
    $('.lv-tabs', el).onclick = e => { const b = e.target.closest('button[data-tab]'); if (!b) return; this.tab = b.dataset.tab; try { localStorage.setItem('lm27.lvtab', this.tab); } catch (x) {} $$('.lv-tabs button[data-tab]', el).forEach(x => x.classList.toggle('on', x === b)); $('.lv-feedbox', el).className = 'lv-feedbox t-' + this.tab; const c = $('.lv-comm', el); c.scrollTop = c.scrollHeight; };
    $('.lv-speed', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; this.acc = this.acc * this.speed / +b.dataset.s; this.speed = +b.dataset.s; try { localStorage.setItem('lm27.lvspeed', String(this.speed)); } catch (x) {} $$('.lv-speed button', el).forEach(x => x.classList.toggle('on', x === b)); };
    $('.lv-mode', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; this.mode = b.dataset.m; try { localStorage.setItem('lm27.lvmode', this.mode); } catch (x) {} $$('.lv-mode button', el).forEach(x => x.classList.toggle('on', x === b)); };
    $('.lv-camm', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c === 'manual' && this.camMode !== 'manual') { const z = this.zm || { x: 50, y: 50, s: 1.3 }; this.cm = { x: z.x, y: z.y, s: Math.max(1, z.s / (this.zf || 1)) }; } this.camMode = b.dataset.c; $('.lv-view', el).classList.toggle('lv-manual', this.camMode === 'manual'); try { localStorage.setItem('lm27.lvcam', this.camMode); } catch (x) {} $$('.lv-camm button', el).forEach(x => x.classList.toggle('on', x === b)); this.fit(); };
    const setKda = on => { this.kdaOn = on; try { localStorage.setItem('lm27.lvkda', on ? '1' : ''); } catch (x) {} $('.lv-kda', el).classList.toggle('on', on); const bx = $('.lv-kdabox', el); bx.classList.toggle('on', on); if (on) bx.innerHTML = this.boardHTML(g); };
    $('.lv-kda', el).onclick = () => setKda(!this.kdaOn); $('.lv-kdabox', el).onclick = () => setKda(false);
    if (this._kdaKey) window.removeEventListener('keydown', this._kdaKey);
    this._kdaKey = e => { if (e.key !== 'Tab' || !this.el || !document.body.contains(this.el) || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) return; e.preventDefault(); setKda(!this.kdaOn); }; window.addEventListener('keydown', this._kdaKey);
    $('.lv-zf', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; this.zf = +b.dataset.z; try { localStorage.setItem('lm27.lvzoom', String(this.zf)); } catch (x) {} $$('.lv-zf button', el).forEach(x => x.classList.toggle('on', x === b)); };
    this.manualCam(el);
    $('.lv-vis', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; this.vmode = b.dataset.v; try { localStorage.setItem('lm27.lvvis', this.vmode); } catch (x) {} $$('.lv-vis button', el).forEach(x => x.classList.toggle('on', x === b)); };
    $('.lv-pause', el).onclick = e => { if (g.over) return; this.playing = !this.playing; const b = e.target.closest('button'); b.textContent = this.playing ? '❚❚' : '▶'; b.title = this.playing ? '일시정지' : '계속'; b.classList.toggle('on', !this.playing); };
    // 결과로: 남은 경기를 한 번에 계산하면 0.5~1초 멈춰서, 프레임마다 10ms씩 나눠 계산 (결과는 같음)
    $('.lv-skip', el).onclick = () => {
      if (g.skipped) return; this.playing = false; g.skipped = true; const b = $('.lv-skip', el); if (b) { b.disabled = true; b.textContent = '계산 중…'; }
      const done = () => { this.feedSeen = g.feed.length; this.banners = []; this.capQ = []; this.capSeen = g.comm.length; this.acc = 1e9; this.draw(); this.finish(); };
      const run = () => { const t = performance.now(); while (!g.over && performance.now() - t < 10) Sim.step(g); if (g.over) done(); else requestAnimationFrame(run); };
      run();
    };
    const ex = $('.lv-exit', el); if (ex) ex.onclick = () => { this.playing = false; Router.go('match-draft'); };
    // 미니맵을 누르면 카메라를 그 자리로 (자동 카메라는 6초 뒤 다시 장면을 따라간다)
    $('.lv-mini canvas', el).onclick = e => { const r = e.target.getBoundingClientRect(); if (this.camMode === 'manual') { const m = this.cm ||= { x: 50, y: 50, s: 1.3 }; m.x = (e.clientX - r.left) / r.width * 100; m.y = (e.clientY - r.top) / r.height * 100; return; } this.cf = { x: (e.clientX - r.left) / r.width * 100, y: (e.clientY - r.top) / r.height * 100, s: 1.15, kind: 'user', at: performance.now(), hold: performance.now() + 6000 }; };
    this.feedSeen = Math.max(this.feedSeen, g.feed.length); this.banners = []; this.bannerOn = false;
    this.fit(); this._fit ||= (() => { if (this.el && document.body.contains(this.el)) this.fit(); }); window.removeEventListener('resize', this._fit); window.addEventListener('resize', this._fit);
    this.acc = 0; this.pk = 1; this.zm = null; this.cf = null; this.cardAt = 0; this.capQ = []; this.capSeen = g.comm.length; this.capUntil = 0;
    this.playing = !g.over; this.draw(); this.animate();
    if (g.over) this.finish();
  },
  camMode: (() => { try { return localStorage.getItem('lm27.lvcam') || 'auto'; } catch (e) { return 'auto'; } })(),   // auto 자동 카메라 · manual 수동(끌기 · 휠 · 두 손가락) · map 전체 지도
  ZF: [[.85, '작게'], [1, '기본'], [1.2, '크게'], [1.45, '아주 크게']],
  zf: (() => { try { const v = +localStorage.getItem('lm27.lvzoom'); return [.85, 1, 1.2, 1.45].includes(v) ? v : 1; } catch (e) { return 1; } })(),   // 카메라 배율 (자동 · 수동)
  ZB: 1.15,   // 기본 확대 (2026-12-12: 기본 카메라를 조금 더 당겨 달라는 요청)
  kdaOn: (() => { try { return localStorage.getItem('lm27.lvkda') === '1'; } catch (e) { return false; } })(),
  // 수동 카메라: 지도를 끌어서 옮기고, 휠 · 두 손가락으로 확대 (미니맵을 누르면 그 자리로)
  manualCam(el) {
    const v = $('.lv-view', el); if (!v) return; v.classList.toggle('lv-manual', this.camMode === 'manual');
    const pts = new Map(); let pinch = null;
    const cm = () => (this.cm ||= { x: (this.zm || {}).x ?? 50, y: (this.zm || {}).y ?? 50, s: 1.3 });
    const clampS = s => Math.max(1, Math.min(3.2, s));
    v.addEventListener('pointerdown', e => { if (this.camMode !== 'manual' || e.target.closest('button, a, .lv-kdabox')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: cm().s }; } try { v.setPointerCapture(e.pointerId); } catch (x) {} });
    v.addEventListener('pointermove', e => {
      if (this.camMode !== 'manual' || !pts.has(e.pointerId)) return; const was = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      const c = cm(), sc = (this.mw || 1) * (this.cam ? this.cam.s : c.s) / 100;
      if (pts.size >= 2 && pinch) { const [a, b] = [...pts.values()]; c.s = clampS(pinch.s * Math.hypot(a[0] - b[0], a[1] - b[1]) / (pinch.d || 1)); return; }
      c.x = Math.max(0, Math.min(100, c.x - (e.clientX - was[0]) / sc / (pts.size || 1))); c.y = Math.max(0, Math.min(100, c.y - (e.clientY - was[1]) / sc / (pts.size || 1)));
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
    v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
    v.addEventListener('wheel', e => { if (this.camMode !== 'manual') return; e.preventDefault(); const c = cm(); c.s = clampS(c.s * Math.exp(-e.deltaY * .0015)); }, { passive: false });
  },
  // 경기 화면 크기: 자동 카메라는 화면을 꽉 채운다(넘치는 부분은 카메라가 옮겨 다닌다), 전체 지도는 화면 안에 다 들어오게
  fit() {
    const v = this.el && this.el.querySelector('.lv-view'), map = v && v.querySelector('.lv-map'); if (!map) return;
    const VW = Math.max(100, v.clientWidth), VH = Math.max(100, v.clientHeight), r = 1000 / 946, cover = this.camMode !== 'map';
    // 전체 지도: 위 점수판과 아래 띠 사이에 지도 전체가 보이게
    const bot = this.el.querySelector('.lv-bot'), top = this.el.querySelector('.lv-sb'), bh = bot && getComputedStyle(bot).position !== 'fixed' ? bot.offsetHeight : 0, th = top ? top.offsetHeight + 4 : 0;
    this.mTop = th; this.mAvail = Math.max(100, VH - bh - th);
    const mw = cover ? Math.max(VW, VH * r) : Math.min(VW, this.mAvail * r);
    this.vw = VW; this.vh = VH; this.mw = Math.round(mw); this.mh = Math.round(mw / r);
    map.style.width = this.mw + 'px'; map.style.height = this.mh + 'px';
    if (this.mob == null) this.mob = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
    const d = Math.min(this.mob ? 1.5 : 2, window.devicePixelRatio || 1), cv = v.querySelector('.lv-cv');   // 휴대폰은 1.5배까지 (그림 메모리 절반 가까이)
    if (cv) { cv.width = Math.round(VW * d); cv.height = Math.round(VH * d); this.dpr = d; this.ctx = cv.getContext('2d'); }
    const mc = this.el.querySelector('.lv-mini canvas');
    if (mc) { const box = mc.parentNode, s = Math.max(60, Math.min(box.clientWidth, box.clientHeight) - 8); mc.style.width = mc.style.height = s + 'px'; mc.width = mc.height = Math.round(s * d); this.ms = s; this.mctx = mc.getContext('2d'); }
    this._zk = null;
  },
  structures() {
    Rift.init();
    const out = [];
    ['B', 'R'].forEach(k => ['top', 'mid', 'bot'].forEach(l => {
      Rift.TOWER[k][l].forEach((n, i) => { const [x, y] = Rift.pos(n); out.push(`<circle class="tw ${k.toLowerCase()}" data-tw="${k}-${l}-${i}" cx="${x}" cy="${y}" r="1.25"/>`); });
      const [x, y] = Rift.INHIB[k][l]; out.push(`<circle class="ih ${k.toLowerCase()}" data-ih="${k}-${l}" cx="${x}" cy="${y}" r="1.4"/>`);
    }));
    // 쌍둥이 포탑
    ['B', 'R'].forEach(k => [0, 1].forEach(ti => { const [x, y] = Rift.twin(k, ti); out.push(`<circle class="tw ${k.toLowerCase()}" data-nt="${k}-${ti}" cx="${x}" cy="${y}" r="1.1"/>`); }));
    return out.join('');
  },
  // 한 틱(경기 1초) = 실제 0.1초 / 배속 (1배속 = 경기 10초가 실제 1초). 화면 프레임마다 시간을 쌓고, 한 틱이 차면 그 프레임에서 바로 다음 틱을 계산한다
  TICK: 100,
  advance(dt) {
    // 느려질 때는 바로. 빨라지는 건 장면이 끝나고 2.5초 지난 뒤부터 천천히 (잠깐 빨라졌다 다시 느려지는 출렁임을 막는다)
    const g = this.g, want = this.pace(g), nowT = performance.now(), old = this.period;
    if (want < this.pk - .01) { this.pk += (want - this.pk) * .35; this.slowAt = nowT; }
    else if (want > this.pk && nowT - (this.slowAt || 0) > 2500) this.pk += Math.min(want - this.pk, dt / 1000 * .3);
    const period = this.period = this.TICK / (this.speed * this.pk);
    if (old && old !== period) this.acc *= period / old;   // 속도가 바뀌어도 쌓인 시간이 한꺼번에 여러 틱으로 터지지 않게
    if (!this.playing || g.over) return;
    this.acc += Math.min(dt, 250);                                   // 탭이 잠깐 멈췄다 돌아와도 한꺼번에 몰아 돌지 않게
    let n = 0; const t0 = performance.now();
    while (this.acc >= period && !g.over && n++ < 40) {
      // 한 프레임에 계산은 12ms까지: 느린 기기에서 밀린 틱을 몰아 돌다 0.3~0.4초씩 멈추던 것 (밀린 시간은 버림 = 실제 배속만 조금 느려짐)
      if (n > 1 && performance.now() - t0 > 12) { this.acc = Math.min(this.acc, period); break; }
      this.acc -= period;
      try { Sim.step(g); } catch (e) { console.error('[sim]', e); this.playing = false; UI.toast('경기 진행 중 오류: ' + e.message, 5000); return; }
      this.dirty = true;
    }
    if (g.over) { this.playing = false; this.acc = period; setTimeout(() => this.finish(), 900 / this.speed); }
  },
  // v3 교전: 0.25초마다 남긴 자리 · 체력(p.tr4 = [[때(0~1), 자리, 체력]])을 시간대로 따라 그린다 — 스킬이 그려지는 때와 맞는다
  tr4(g, p) { const T = p.tr4; return T && p.tr4T === g.t && T.length > 1 ? T : null; },
  posAt(g, p, f) {
    const T = this.tr4(g, p); if (!T) return this.at(p.trail, f) || p.pos;
    if (f <= T[0][0]) return T[0][1];
    for (let i = 1; i < T.length; i++) if (f <= T[i][0]) { const a = T[i - 1], b = T[i], q = b[0] > a[0] ? (f - a[0]) / (b[0] - a[0]) : 1; return [a[1][0] + (b[1][0] - a[1][0]) * q, a[1][1] + (b[1][1] - a[1][1]) * q]; }
    return T[T.length - 1][1];
  },
  hpAt(g, p, f) { const T = this.tr4(g, p); if (!T) return p.hp; let h = T[0][2]; for (const x of T) if (x[0] <= f + 1e-6) h = x[2]; return h; },
  shown(g, p, f) { return !p.dead || (!!this.tr4(g, p) && p.deadF > 0 && f < p.deadF); },
  // 틱 사이: 각 선수가 지나간 길(trail)을 따라 부드럽게 그린다
  at(trail, f) {
    if (!trail || trail.length < 2) return trail ? trail[trail.length - 1] : null;
    let total = 0; const seg = [];
    for (let i = 1; i < trail.length; i++) { const d = Math.hypot(trail[i][0] - trail[i - 1][0], trail[i][1] - trail[i - 1][1]); seg.push(d); total += d; }
    let rest = f * total;
    for (let i = 0; i < seg.length; i++) { if (rest <= seg[i] || i === seg.length - 1) { const q = seg[i] ? Math.min(1, rest / seg[i]) : 1; return [trail[i][0] + (trail[i + 1][0] - trail[i][0]) * q, trail[i][1] + (trail[i + 1][1] - trail[i][1]) * q]; } rest -= seg[i]; }
    return trail[trail.length - 1];
  },
  animate() {
    cancelAnimationFrame(this.raf);
    let last = performance.now();
    const tick = now => {
      if (!this.el || !document.body.contains(this.el) || !this.el.querySelector('.lv-wrap')) return;
      this.advance(now - last); last = now;
      // 옆 패널 · 점수(DOM)는 초당 최대 10번만 (맵 그림은 매 프레임). 빠른 배속에서 매 프레임 DOM을 다시 쓰던 렉 (2026-12-10)
      if (this.dirty && (this.g.over || now - (this._dAt || 0) >= 100)) { this.dirty = false; this._dAt = now; this.draw(); }
      const g = this.g, f = g.over ? 1 : Math.min(1, this.acc / (this.period || this.TICK / this.speed));
      this.camera(g, now); this.caption(now);
      this.paint(g, f); this.mini(g, f);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  },
  // 카메라 대상 (자동 카메라): 한타 > 오브젝트 · 교전이 날 것 같은 무리 > 한 선수를 7초씩 따라가기. 전체 지도는 큰 한타만 당겨 본다
  camTarget(g, now) {
    const big = g.over ? null : g.fights.filter(x => x.size >= 3).sort((a, b) => b.size - a.size)[0];
    if (this.camMode === 'map') {
      const f = this.mode === 'hl' && big && big.size >= 4 ? big : null;
      if (f) this.zHold = { at: f.at, until: now + 1300 };
      const h = f ? f.at : this.zHold && this.zHold.until > now ? this.zHold.at : null;
      return h ? { x: h[0], y: h[1], s: 1.8 } : { x: 50, y: 50, s: 1 };
    }
    if (this.camMode === 'manual') { const m = this.cm ||= { x: 50, y: 50, s: 1.3 }; return { x: m.x, y: m.y, s: m.s, kind: 'manual' }; }
    const c = this.cf ||= { x: 50, y: 50, s: 1.1, kind: '', at: 0, ev: 0 };
    if (big) { Object.assign(c, { x: big.at[0], y: big.at[1], s: big.size >= 6 ? 1.4 : 1.28, kind: 'fight', at: now, hold: now + 2600 }); this.fightUntil = now + 3500; return c; }
    if ((c.kind === 'fight' || c.kind === 'user') && now < c.hold) return c;
    if (now - c.ev < 600) return c; c.ev = now;
    const A = g.pl.filter(p => !p.dead && !p.recall);
    let best = null, bs = 0;
    for (const p of A) {
      const near = A.filter(q => Sim.dist(p.pos, q.pos) < 14), foe = near.some(q => q.side !== p.side);
      let s = near.reduce((a, q) => a + (q.side !== p.side ? 3 : 1), 0) + (foe ? 2 : 0) + (p.tpCh ? 2 : 0);
      for (const o of ['drag', 'baron', 'herald', 'grubs']) if (Sim.objUp(g, o) && Sim.dist(p.pos, Rift.pos(Sim.PIT[o])) < 12) s += 3;
      if (s > bs) { bs = s; best = near; }
    }
    if (best && bs >= 7 && (c.kind === 'grp' || now - c.at > 2500)) {
      Object.assign(c, { x: best.reduce((a, q) => a + q.pos[0], 0) / best.length, y: best.reduce((a, q) => a + q.pos[1], 0) / best.length, s: 1.2 });
      if (c.kind !== 'grp') { c.kind = 'grp'; c.at = now; }
      return c;
    }
    // 조용할 때: 선수 한 명을 7초씩 (정글 → 미드 → 탑 → 원딜 → 서폿, 양 팀 번갈아)
    let p = c.kind === 'solo' && g.pl[c.pi];
    if (!p || p.dead || p.recall || now - c.at > 7000) {
      const order = [1, 6, 2, 7, 0, 5, 3, 8, 4, 9].map(i => g.pl[i]).filter(Boolean);
      for (let n = 0; n < order.length; n++) { c.ord = ((c.ord ?? -1) + 1) % order.length; const q = order[c.ord]; if (!q.dead && !q.recall) { p = q; break; } }
      if (!p) return c; c.pi = g.pl.indexOf(p); c.kind = 'solo'; c.at = now;
    }
    Object.assign(c, { x: p.pos[0], y: p.pos[1], s: 1.12 });
    return c;
  },
  // 카메라: 지도 층(.lv-zoom)을 대상 쪽으로 부드럽게 옮기고 당긴다. 캔버스는 paint에서 같은 변환으로 그린다
  camera(g, now) {
    const T = this.camTarget(g, now), mul = this.camMode === 'auto' ? this.ZB * this.zf : this.camMode === 'manual' ? this.zf : 1, ts = T.s * mul;   // 배율: 자동은 기본 확대 × 옵션, 수동은 옵션만
    const z = this.zm ||= { x: T.x, y: T.y, s: ts }, k = T.kind === 'manual' ? .35 : T.kind === 'fight' ? .09 : .045;
    z.x += (T.x - z.x) * k; z.y += (T.y - z.y) * k; z.s += (ts - z.s) * (T.kind === 'manual' ? .35 : k * .8);
    const W = this.mw, H = this.mh, VW = this.vw, VH = this.vh, s = z.s, cy = VH * (this.camMode === 'map' ? .5 : .44);   // 아래 띠가 덮는 만큼 화면 중심을 조금 위로
    const fitc = (v, len, V) => len * s <= V ? (V - len * s) / 2 : Math.max(V - len * s, Math.min(0, v));
    const tx = fitc(VW / 2 - z.x / 100 * W * s, W, VW);
    const ty = this.camMode === 'map' && H * s <= (this.mAvail || VH) ? (this.mTop || 0) + ((this.mAvail || VH) - H * s) / 2 : fitc(cy - z.y / 100 * H * s, H, VH);
    this.cam = { tx, ty, s };
    const key = `${s.toFixed(3)},${tx.toFixed(1)},${ty.toFixed(1)}`; if (key === this._zk) return; this._zk = key;
    const el = this.el && this.el.querySelector('.lv-zoom'); if (el) el.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${s.toFixed(4)})`;
    // 한타 모드: 아래 띠의 선수 캠 · 정보 카드를 내린다 (한타가 끝나고 잠시 뒤 복귀)
    const fight = this.camMode !== 'map' && now < (this.fightUntil || 0), root = this.el.querySelector('.lv4'); if (root && root._f !== fight) { root._f = fight; root.classList.toggle('lv-fight', fight); }
  },
  // 미니맵: 협곡 전체 · 포탑 · 선수 · 지금 카메라가 보는 곳(흰 네모)
  mini(g, f) {
    const c = this.mctx; if (!c) return;
    const d = this.dpr || 1, S = this.ms, now = g.t + (g.over ? 0 : f), TAU = Math.PI * 2, bg = this.simg('assets/map/rift.webp');
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, S, S);
    if (bg.complete && bg.naturalWidth) { c.globalAlpha = .9; c.drawImage(bg, 0, 0, S, S); c.globalAlpha = 1; } else { c.fillStyle = '#0b1410'; c.fillRect(0, 0, S, S); }
    const P = v => v / 100 * S, col = k => k === 'B' ? '#3b8cff' : '#ef4b5f';
    ['B', 'R'].forEach(k => ['top', 'mid', 'bot'].forEach(l => Rift.TOWER[k][l].forEach((n, i) => { if (g.side[k].thp[l][i] <= 0) return; const [x, y] = Rift.pos(n); c.fillStyle = col(k); c.fillRect(P(x) - 2.5, P(y) - 2.5, 5, 5); })));
    const r = Math.max(5, S * .036);
    for (const p of g.pl) {
      if (!this.shown(g, p, f)) continue;
      const pos = this.posAt(g, p, f), x = P(pos[0]), y = P(pos[1]), im = this.icon(p);
      c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip(); if (im.complete && im.naturalWidth) c.drawImage(im, x - r, y - r, r * 2, r * 2); else { c.fillStyle = col(p.side); c.fill(); } c.restore();
      c.lineWidth = 1.6; c.strokeStyle = col(p.side); c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    }
    const cm = this.cam; if (cm && this.camMode !== 'map') { const sc = S / (this.mw * cm.s); c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,.9)'; c.strokeRect(-cm.tx * sc, -cm.ty * sc, this.vw * sc, this.vh * sc); }
  },
  // 자막 해설: 맵 아래쪽에 한 줄씩. 선수 이름이 나오면 그 선수 사진, 아니면 중계진 표시
  caption(now) {
    const g = this.g, box = this.el && this.el.querySelector('.lv-cap'); if (!box) return;
    for (; this.capSeen < g.comm.length; this.capSeen++) this.capQ.push(g.comm[this.capSeen]);
    // 지나간 장면 자막은 버린다: 오래 묵은 말(배속이 빠를수록 여유를 더 준다), 이미 결과가 뒤따라 나온 '위험해요' 콜
    const gt = g.t, keep = Math.max(10, 3 * this.speed), rd = Math.pow(this.speed, .3), URG = c => Lines.URGENT.includes(c.key);   // 키로 (문장이 바뀌어도 그대로)
    this.capQ = this.capQ.filter((c, i, a) => gt - c.t <= keep && !(URG(c) && a.slice(i + 1).some(d => d.t - c.t <= 8 && !URG(d))));
    if (this.capQ.length > 2) this.capQ = this.capQ.slice(-2);
    // 한 줄은 최소 2.8초(배속에 따라 조금 줄어든다)는 읽을 수 있게 둔다. 그 뒤 새 장면(5초 이상 뒤)이 밀려 있으면 넘긴다
    const cur = this.capCur, behind = cur && this.capQ.length && this.capQ[this.capQ.length - 1].t - cur.t >= 5 && now >= this.capShown + 2800 / rd;
    if (now < this.capUntil && !behind) return;
    const c = this.capQ.shift();
    if (!c && now < this.capUntil + 900) return;   // 다음 말이 없으면 조금 더 남겨 두었다가 내린다
    if (!c && box.closest('.lv3')) return;   // 중계 배치: 아래 띠에 자리가 있으니 다음 말이 나올 때까지 마지막 줄을 그대로 둔다
    if (!c) { if (box.firstChild && !box.firstChild.classList.contains('out')) { box.firstChild.classList.add('out'); this.capCur = null; setTimeout(() => { if (box.firstChild && box.firstChild.classList.contains('out')) box.innerHTML = ''; }, 220); } return; }
    this.capCur = c; this.capShown = now;
    const p = g.pl.filter(x => x.name && x.name.length >= 2 && c.text.includes(x.name)).sort((a, b) => c.text.indexOf(a.name) - c.text.indexOf(b.name))[0];
    const who = c.by || Sim.voice(g, c.who) || '', face = p && p.p.photo ? `<img class="${p.side === 'B' ? 'b' : 'r'}" src="${p.p.photo}" alt="" referrerpolicy="no-referrer" onerror="this.outerHTML='<i class=&quot;${c.who}&quot;>${UI.esc(who.slice(0, 1))}</i>'">` : p ? `<span class="${p.side === 'B' ? 'b' : 'r'}">${SoloQ.ic(p.c)}</span>` : `<i class="${c.who}">${UI.esc(who.slice(0, 1))}</i>`;
    box.innerHTML = `<div class="lv-cap-in ${c.who}">${face}<div><b>${UI.esc(who)}</b><p>${UI.esc(c.text)}</p></div></div>`;
    this.capUntil = now + Math.max(3200, Math.min(5600, 1800 + c.text.length * 65)) / rd;   // 글자 수만큼 읽을 시간
  },
  // 맵 위 챔피언 · 효과를 캔버스 한 장에 그린다 (프레임마다). f = 이번 틱의 진행도 0~1
  // 챔피언 그림: 폼에 따라 바뀌는 챔피언 (메가 나르)
  FORM_PIC: { 'Gnar.M': 'assets/champions/icon/Gnar_M.webp' },
  picOf(p) { return (p.form && this.FORM_PIC[p.c + '.' + p.form]) || (Champions.byId[p.c] || {}).icon; },
  icon(p) { const src = this.picOf(p), m = (this.imgs ||= new Map()); let im = m.get(src); if (!im) { im = new Image(); im.src = src; m.set(src, im); } return im; },
  // 자원 막대: 마나 · 기력(노랑) · 나르 분노(주황, 메가일 때는 남은 시간) · 럼블 열기(빨강, 과열이면 깜빡임). 없으면 null
  res(g, p) {
    if (p.c === 'Gnar') return p.form === 'M' ? [Math.max(0, ((p.mega || 0) - g.t) / 15), 'rage mega', '메가 나르'] : [(p.rage || 0) / 100, 'rage', `분노 ${Math.round(p.rage || 0)}`];
    if (p.c === 'Rumble' && p.heat != null) return [(p.heat || 0) / 100, (p.over || 0) > g.t ? 'heat over' : 'heat', `열기 ${Math.round(p.heat || 0)}`];
    if (p.enMax) return [(p.en ?? p.enMax) / p.enMax, 'en', `기력 ${Math.round(p.en ?? p.enMax)}`];
    if (p.mpMax) return [p.mpCur / p.mpMax, 'mp', `마나 ${Math.round(p.mpCur)}`];
    return null;
  },
  // 효과용 챔피언 얼굴 (동그라미 + 테두리)
  face(c, champ, x, y, r, stroke, a = 1) {
    const im = this.icon({ c: champ }); c.save(); c.globalAlpha = Math.max(0, Math.min(1, a));
    c.fillStyle = '#0b111d'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    if (im.complete && im.naturalWidth) { c.save(); c.beginPath(); c.arc(x, y, r - 1, 0, Math.PI * 2); c.clip(); c.drawImage(im, x - r, y - r, r * 2, r * 2); c.restore(); }
    c.lineWidth = 2.5; c.strokeStyle = stroke; c.beginPath(); c.arc(x, y, r - 1, 0, Math.PI * 2); c.stroke(); c.restore();
  },
  MOFF: [[0, 0], [.9, .5], [-.8, .6], [.3, -.9], [-.9, -.5], [1.2, -.6], [-.2, 1.2], [.2, -1.7]],   // 미니언 점 자리 (맵 %)
  paint(g, f) {
    const c = this.ctx; if (!c) return;
    const cm = this.cam || { tx: 0, ty: 0, s: 1 }, d = this.dpr, W = this.mw, H = this.mh, X = v => v * W / 100, Y = v => v * H / 100, now = g.t + (g.over ? 0 : f), R = Math.max(13, (this.vh || 600) * .024) * Math.pow(cm.s, .4) / cm.s, TAU = Math.PI * 2;
    // 캔버스는 화면 크기, 그림은 지도 좌표로 그리고 카메라 변환(이동 · 확대)을 걸어 둔다 (확대해도 선명하게)
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height); c.setTransform(d * cm.s, 0, 0, d * cm.s, d * cm.tx, d * cm.ty);
    const col = k => k === 'B' ? '59,140,255' : '239,75,95';
    // 효과: 귀환(점선 고리가 돌고 흰 고리가 차오른다) · 텔레포트(도착 지점 고리 + 출발 지점) · 교전 · 파괴
    for (const e of g.fx) {
      const q = Math.max(0, Math.min(1, (now - e.t) / (e.dur || 2))), x = X(e.at[0]), y = Y(e.at[1]);
      if (e.type === 'recall') {
        c.save(); c.translate(x, y); c.rotate(now * 1.6); c.setLineDash([R * .5, R * .35]); c.lineWidth = 2; c.strokeStyle = `rgba(${e.side === 'B' ? '142,197,255' : '255,176,188'},.9)`; c.beginPath(); c.arc(0, 0, R * 1.35, 0, TAU); c.stroke(); c.restore();
        c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(x, y, R * 1.35, -Math.PI / 2, -Math.PI / 2 + TAU * q); c.stroke();
      } else if (e.type === 'tp') {
        const pc = e.side === 'B' ? '197,140,255' : '255,154,208';
        c.lineWidth = 2; c.strokeStyle = `rgba(${pc},${.5 + q * .5})`; c.fillStyle = `rgba(${pc},${.12 + q * .2})`; c.beginPath(); c.arc(x, y, R * (2 - q * .7), 0, TAU); c.fill(); c.stroke();
        c.strokeStyle = `rgba(${pc},${.8 * (1 - q)})`; c.beginPath(); c.arc(X(e.from[0]), Y(e.from[1]), R * (1 + q * .6), 0, TAU); c.stroke();
        if (e.c) { this.face(c, e.c, x, y, R * (1.3 - q * .3), `rgb(${pc})`, .5 + q * .5); c.font = `700 ${Math.round(R * .85)}px sans-serif`; c.textAlign = 'center'; c.fillStyle = `rgba(${pc},1)`; c.fillText(e.name || '', x, y - R * 2.2); }
      } else if (e.type === 'beam') {
        // 맵을 가로지르는 궁: 쏜 곳에서 맞은 곳까지 빛줄기, 끝에 챔피언 얼굴
        //  e.fly: 실제 비행 시간(엔진 초). 머리가 그 시간 동안 날아가고 꼬리는 짧게 — 광선처럼 한순간에 닿지 않는다
        const fx0 = X(e.from[0]), fy0 = Y(e.from[1]), el = now - e.t, fl = e.fly || .6, pr = Math.min(1, el / fl), tl = Math.max(0, pr - Math.min(.35, .9 / Math.max(1, fl * 3)));
        const hx = fx0 + (x - fx0) * pr, hy = fy0 + (y - fy0) * pr, a = el <= fl ? 1 : Math.max(0, 1 - (el - fl) / .8);
        c.lineCap = 'round'; c.strokeStyle = `rgba(255,236,160,${.35 * a})`; c.lineWidth = R * 1.1; c.beginPath(); c.moveTo(fx0 + (x - fx0) * tl, fy0 + (y - fy0) * tl); c.lineTo(hx, hy); c.stroke();
        c.strokeStyle = `rgba(255,255,255,${.9 * a})`; c.lineWidth = 2.5; c.beginPath(); c.moveTo(fx0 + (x - fx0) * tl, fy0 + (y - fy0) * tl); c.lineTo(hx, hy); c.stroke();
        this.face(c, e.c, hx, hy, R * 1.05, `rgb(${col(e.side)})`, a);
      } else if (e.type === 'whiff') {
        // 날아간 궁이 빗나감: 떨어진 자리에 옅은 고리만
        c.strokeStyle = `rgba(200,210,230,${.5 * (1 - q)})`; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, R * (1 + q), 0, TAU); c.stroke();
      } else if (e.type === 'ult') {
        // 한타를 가른 궁: 큰 고리 + 챔피언 얼굴 + 궁 이름
        const a = 1 - Math.max(0, q - .7) / .3, rr = R * (2.2 + q * 1.6);
        c.strokeStyle = `rgba(${col(e.side)},${.8 * a})`; c.lineWidth = 3; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.stroke();
        c.fillStyle = `rgba(255,220,140,${.12 * a})`; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill();
        this.face(c, e.c, x, y - rr - R * .2, R * 1.25, `rgb(${col(e.side)})`, a);
        c.font = `700 ${Math.round(R * .95)}px sans-serif`; c.textAlign = 'center'; c.fillStyle = `rgba(255,236,170,${a})`; c.strokeStyle = `rgba(0,0,0,${.8 * a})`; c.lineWidth = 3;
        c.strokeText(e.name || '', x, y - rr - R * 1.7); c.fillText(e.name || '', x, y - rr - R * 1.7);
      } else if (e.type === 'dark') {
        // 녹턴 궁: 맵 전체가 잠깐 어두워진다
        c.fillStyle = `rgba(0,0,8,${.45 * (1 - q)})`; c.fillRect(0, 0, W, H);
      } else {
        const big = e.type === 'fight' ? 2 : 1.4, rr = R * big * (.6 + q), gr = c.createRadialGradient(x, y, 0, x, y, rr), a = 1 - q;
        gr.addColorStop(0, e.type === 'fight' ? `rgba(255,210,120,${.5 * a})` : `rgba(255,255,255,${.8 * a})`); gr.addColorStop(.6, `rgba(255,130,60,${.2 * a})`); gr.addColorStop(1, 'rgba(255,120,60,0)');
        c.fillStyle = gr; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill();
      }
    }
    // 미니언 웨이브: 무리마다 남은 수만큼 작은 점 (슈퍼 미니언이 낀 무리는 큰 점 하나 더). 틱 사이는 걸어온 만큼 이어 그린다
    if (g.wv) for (const l of Sim.LANES3) for (const k of ['B', 'R']) for (const w of g.wv[l][k]) {
      const a = w.pp || w.p, px = a[0] + (w.p[0] - a[0]) * (g.over ? 1 : f), py = a[1] + (w.p[1] - a[1]) * (g.over ? 1 : f), n = Math.min(8, Math.ceil(w.n)), r = Math.max(1.6, R * .17);
      c.fillStyle = Sim.buffed(g, k, w.p) ? (k === 'B' ? '#a98bff' : '#c77dff') : k === 'B' ? '#7db8ff' : '#ff8d9b'; c.strokeStyle = 'rgba(5,8,14,.9)'; c.lineWidth = 1;   // 바론 버프 미니언은 보라색
      for (let i = 0; i < n; i++) { const o = this.MOFF[i]; c.beginPath(); c.arc(X(px + o[0]), Y(py + o[1]), i === 0 && w.sup ? r * 1.9 : r, 0, TAU); c.fill(); c.stroke(); }
    }
    // 협곡의 전령 (깔린 뒤 포탑으로 걸어간다)
    if (g.hu) for (const k of ['B', 'R']) { const h = g.hu[k]; if (!h) continue; const x = X(h.pos[0]), y = Y(h.pos[1]), r = Math.max(5, R * .55);
      c.fillStyle = k === 'B' ? '#8f6bff' : '#c25dff'; c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.font = `700 ${Math.round(r * 1.1)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('전', x, y + .5);
      c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x - r, y - r - 6, r * 2, 3); c.fillStyle = '#d9b3ff'; c.fillRect(x - r, y - r - 6, r * 2 * Math.max(0, h.hp), 3); }
    // 시야 보기: 한 팀을 고르면 그 팀 시야 밖은 어둡게, 안 보이는 상대는 숨긴다. 양 팀은 각 팀 시야를 옅은 색으로
    const vm = this.vmode, srcOf = k => typeof Vision !== 'undefined' ? Vision.sources(g, k) : [];
    if (vm === 'B' || vm === 'R') {
      const fog = this.fog ||= document.createElement('canvas'); if (fog.width !== c.canvas.width || fog.height !== c.canvas.height) { fog.width = c.canvas.width; fog.height = c.canvas.height; } const fc = fog.getContext('2d'); fc.setTransform(1, 0, 0, 1, 0, 0); fc.globalCompositeOperation = 'source-over'; fc.clearRect(0, 0, fog.width, fog.height);
      fc.setTransform(d * cm.s, 0, 0, d * cm.s, d * cm.tx, d * cm.ty); fc.fillStyle = 'rgba(2,4,10,.74)'; fc.fillRect(-cm.tx / cm.s, -cm.ty / cm.s, this.vw / cm.s, this.vh / cm.s); fc.globalCompositeOperation = 'destination-out';
      for (const [sx, sy, r] of srcOf(vm)) { const gx = X(sx), gy = Y(sy), rr = X(r), gd = fc.createRadialGradient(gx, gy, rr * .7, gx, gy, rr); gd.addColorStop(0, 'rgba(0,0,0,1)'); gd.addColorStop(1, 'rgba(0,0,0,0)'); fc.fillStyle = gd; fc.beginPath(); fc.arc(gx, gy, rr, 0, TAU); fc.fill(); }
      fc.globalCompositeOperation = 'source-over'; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(fog, 0, 0); c.restore();
    } else if (vm === 'all') {
      for (const k of ['B', 'R']) { c.fillStyle = `rgba(${col(k)},.07)`; for (const [sx, sy, r] of srcOf(k)) { c.beginPath(); c.arc(X(sx), Y(sy), X(r), 0, TAU); c.fill(); } }
    }
    // 와드: 노란 마름모(투명 와드, 남은 시간만큼 테두리) · 분홍 마름모(제어 와드). 한 팀 보기에서는 그 팀 와드 + 그 팀 시야 안의 상대 제어 와드만
    for (const w of g.wards || []) {
      if ((vm === 'B' || vm === 'R') && w.side !== vm && !(w.type === 'control' && typeof Vision !== 'undefined' && Vision.seen(g, vm, w.at))) continue;
      const x = X(w.at[0]), y = Y(w.at[1]), s = R * .55;
      c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.fillStyle = w.type === 'control' ? '#ff4fa3' : '#ffd84a'; c.strokeStyle = `rgb(${col(w.side)})`; c.lineWidth = 1.6; c.fillRect(-s / 2, -s / 2, s, s); c.strokeRect(-s / 2, -s / 2, s, s); c.restore();
      if (w.type === 'stealth') { const left = Math.max(0, Math.min(1, (w.until - now) / (w.until - w.t))); c.strokeStyle = 'rgba(255,216,74,.55)'; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, s * 1.15, -Math.PI / 2, -Math.PI / 2 + TAU * left); c.stroke(); }
    }
    const hide = (vm === 'B' || vm === 'R') && typeof Vision !== 'undefined' ? p => p.side !== vm && !Vision.seen(g, vm, p.pos) : () => false;
    const P = g.pl.map(p => ({ p, pos: this.posAt(g, p, f) })).filter(o => this.shown(g, o.p, f) && !hide(o.p));
    // 스킬 연출(하이라이트): 밀침 · 끌어당김은 맞은 선수를 잠깐 밀어 그리고, 띄움은 위로 띄운다
    const SK = (g.sk || []).filter(e => (this.mode === 'hl' || e.kit) && now - e.t >= 0 && now - e.t < this.fxDur(e));   // 키트 챔피언 스킬은 전체 보기에서도
    for (const e of SK) {
      if (!['back', 'pull', 'up'].includes(e.cc)) continue;
      const a = now - e.t, env = Math.sin(Math.min(1, a / 1.1) * Math.PI);
      for (const o of P) {
        if (!e.hit.includes(g.pl.indexOf(o.p))) continue;
        if (e.cc === 'up') { o.lift = Math.max(o.lift || 0, env * R * 1.1); continue; }
        const src = e.kind === 'dash' || e.kind === 'init' ? e.to : e.from, d = Sim.dist(o.pos, src) || 1, k = (e.cc === 'back' ? 2.6 : -Math.min(2.2, d * .6)) * env;
        o.pos = [o.pos[0] + (o.pos[0] - src[0]) / d * k, o.pos[1] + (o.pos[1] - src[1]) / d * k];
      }
    }
    this.skillFx(c, g, SK, P, now, X, Y, R, col);
    const where = new Map(P.map(o => [o.p, o.pos]));
    if (g.v3 && typeof Kit3 !== 'undefined') this.k3Paint(c, g, X, Y, R, col, where, vm, f);   // v3: 지역 · 벽 · 소환수 · 죽은 뒤 효과
    // 공격선: 이번 1초에 누가 누구를 쳤나 (원거리는 가늘고 길게, 근접은 굵고 짧게 보인다)
    c.lineCap = 'round';
    for (const { p, pos } of P) {
      const t = p.hitAt === g.t && p.hitTo && where.get(p.hitTo); if (!t) continue;
      c.strokeStyle = `rgba(${col(p.side)},${(.75 - f * .5).toFixed(2)})`; c.lineWidth = p.rng > 5 ? 1.6 : 2.6; c.beginPath(); c.moveTo(X(pos[0]), Y(pos[1])); c.lineTo(X(t[0]), Y(t[1])); c.stroke();
    }
    // 포탑: 깎인 체력 막대(외곽 포탑은 14분까지 방패 5칸) · 이번 1초에 쏜 포탑은 대상까지 노란 선
    if (g.tw) for (const k of ['B', 'R']) for (const tw of Sim.twList(g, k)) {
      const x = X(tw.pos[0]), y = Y(tw.pos[1]), st = g.tw[tw.key];
      if (tw.hp < 1) {
        const bw = R * 2, bh = Math.max(3, R * .2), bx = x - bw / 2, by = y - R * .95;
        c.fillStyle = 'rgba(5,8,14,.85)'; c.fillRect(bx - 1, by - 1, bw + 2, bh + 2); c.fillStyle = k === 'B' ? '#3b8cff' : '#ef4b5f'; c.fillRect(bx, by, bw * Math.max(0, tw.hp), bh);
        if (tw.i === 0 && g.t < 840) { c.fillStyle = 'rgba(5,8,14,.9)'; for (let i = 1; i < 5; i++) c.fillRect(bx + bw * i / 5 - .5, by, 1, bh); }
      }
      if (st && st.at === g.t && st.to) {
        const t = st.to.role ? where.get(st.to) : st.to.p; if (!t) continue;
        c.strokeStyle = `rgba(255,214,90,${(.95 - f * .6).toFixed(2)})`; c.lineWidth = st.to.role ? 2.6 : 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(X(t[0]), Y(t[1])); c.stroke();
        if (st.to.role) { c.strokeStyle = `rgba(255,120,60,${(.8 - f * .5).toFixed(2)})`; c.lineWidth = 2; c.beginPath(); c.arc(X(t[0]), Y(t[1]), R * 1.25, 0, TAU); c.stroke(); }
      }
    }
    // 챔피언: 아래쪽에 있는 선수가 위에 그려진다
    P.sort((a, b) => a.pos[1] - b.pos[1]);
    const R0 = R;
    for (const { p, pos, lift } of P) {
      const mega = p.c === 'Gnar' && p.form === 'M', R = mega ? R0 * 1.3 : R0;   // 메가 나르는 크게 (그림도 메가 나르)
      const x = X(pos[0]), y = Y(pos[1]) - (lift || 0), im = this.icon(p);
      // 부쉬에 숨어 상대가 못 보는 선수는 반투명 (한 팀 시야 보기에서는 아예 숨는다)
      c.globalAlpha = typeof Vision !== 'undefined' && vm !== 'B' && vm !== 'R' && Vision.bushAt(pos) >= 0 && !Vision.seen(g, p.side === 'B' ? 'R' : 'B', pos) ? .5 : 1;
      const k3s = g.v3 && p.k3 && typeof Kit3 !== 'undefined' ? this.k3State(g, p) : null; if (k3s) { c.globalAlpha *= k3s.alpha; this.k3Ring(c, k3s, x, y, R, TAU, now); }
      if (lift) { c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x, y + lift + R * .7, R * .8, R * .3, 0, 0, TAU); c.fill(); }
      // 키트 상태: 럼블 과열(붉은 주황) · 위험 상태(옅게) · 크산테 총공세(모래색)
      if (p.kit) { const ring = (p.kit.over || 0) > now ? '230,80,20,.45' : p.kit.allout > now ? '214,184,120,.4' : p.kit.heat >= 50 ? '255,154,60,.18' : null; if (ring) { c.fillStyle = `rgba(${ring})`; c.beginPath(); c.arc(x, y, R * 1.45, 0, TAU); c.fill(); } }
      if ((p.mega || 0) > now) { c.fillStyle = 'rgba(255,120,40,.28)'; c.beginPath(); c.arc(x, y, R * 1.45, 0, TAU); c.fill(); }
      c.save(); c.shadowColor = p.recall ? 'rgba(90,170,255,.9)' : 'rgba(0,0,0,.8)'; c.shadowBlur = p.recall ? 12 : 5; c.fillStyle = '#0b111d'; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill(); c.restore();
      if (im.complete && im.naturalWidth) { c.save(); c.beginPath(); c.arc(x, y, R - 1, 0, TAU); c.clip(); c.drawImage(im, x - R, y - R, R * 2, R * 2); c.restore(); }
      c.lineWidth = 2; c.strokeStyle = `rgb(${col(p.side)})`; c.beginPath(); c.arc(x, y, R - 1, 0, TAU); c.stroke();
      // 체력 막대
      const bw = R * 1.9, bh = Math.max(3, R * .22), bx = x - bw / 2, by = y + R + 2;
      c.fillStyle = 'rgba(5,8,14,.85)'; c.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      const hp = this.hpAt(g, p, f), shv = p.sh && p.sh.until > g.t ? p.sh.v : 0, hs = Math.max(1, hp + shv), hw = bw * Math.max(0, Math.min(1, hp)) / hs;
      c.fillStyle = hp > .5 ? '#4cd964' : hp > .25 ? '#f0b400' : '#ef4b5f'; c.fillRect(bx, by, hw, bh);
      const gry = g.v3 && this.hudF && (this.hudF.me.get(p) || {}).grey, gw = gry > 0 ? Math.min(bw - hw, bw * gry / hs) : 0; if (gw > 0) { c.fillStyle = 'rgba(165,170,180,.85)'; c.fillRect(bx + hw, by, gw, bh); }   // 회색 체력 (파이크 · 문도 W · 탐 켄치 · 세트 투지)
      if (shv > 0) { c.fillStyle = '#f4f6fb'; c.fillRect(bx + hw + gw, by, Math.min(bw - hw - gw, bw * shv / hs), bh); }   // 보호막
      if (p.kit && p.kit.allout > now) { c.fillStyle = 'rgba(120,110,95,.75)'; c.fillRect(bx + bw * .65, by, bw * .35, bh); c.fillStyle = '#d6b878'; c.fillRect(bx + bw * .65 - 1, by - 1, 2, bh + 2); }   // 총공세 체력 상한 65%
      if (k3s) this.k3Over(c, k3s, x, y, R, TAU);
      if (g.v3) { this.castMark(c, g, p, x, y, R, TAU, now, k3s); this.k3Marks(c, g, p, x, y, R, TAU, now); this.buffBadges(c, g, p, x, y, R, TAU); this.ultBadge(c, g, p, x, y, R, TAU); }
    }
    c.globalAlpha = 1;
    this.skillPops(c, g, SK, P, now, X, Y, R, col);
  },
  // ---------- v3 (Kit3) 전용 그림 ----------
  //  소환수 이름 → 표시 (글자 · 크기 · 모양). face: 시전자 얼굴을 반투명하게 (분신 · 그림자)
  K3U: {
    sold: ['병', .5], tibbers: ['티', .75], daisy: ['데', .75], maiden: ['처', .7], walker: ['구', .45], voidling: ['공', .4], tur: ['포', .5], apex: ['포', .65],
    tent: ['촉', .5], spl: ['거', .35], wolf: ['늑', .6], flag: ['깃', .5], box: ['상', .45], sentry: ['포', .45], pack: ['개', .4], pack2: ['개', .4],
    spit: ['꽃', .45], lash: ['덩', .45], keg: ['keg'], sph: ['orb'], dagger: ['blade'], clone: ['face'], decoy: ['face'], shadow: ['face'], rshadow: ['face'],
  },
  K3CC: [['suppress', '제압'], ['stasis', '경직'], ['knockup', '에어본'], ['stun', '기절'], ['polymorph', '변이'], ['sleep', '수면'], ['charm', '매혹'], ['taunt', '도발'], ['fear', '공포'], ['root', '속박'], ['silence', '침묵']],
  k3Paint(c, g, X, Y, R, col, where, vm, f = 1) {
    const K = Kit3, t = K.t(g), TAU = Math.PI * 2, seen = (side, pos) => !(vm === 'B' || vm === 'R') || side === vm || typeof Vision === 'undefined' || Vision.seen(g, vm, pos);
    // 화면 표(kits3/hud.js): 챔피언별 고유 상태 → 이번 그림에서 쓸 몫 (얼굴 · 표식은 뒤에서, 바닥 설치물은 여기서)
    const HU = (this.hudF = { me: new Map(), on: new Map() });
    // 토글 (애니비아 R · 아무무 W · 카서스 E · 스웨인 R): 켜져 있는 동안 그 범위
    for (const p of g.pl) {
      const k = p.k3; if (!k || p.dead || !k.tog) continue;
      for (const key of Object.keys(k.tog)) {
        if (!k.tog[key]) continue; const sk = K.kit(p).find(s2 => s2.key === key), T = sk && sk.k3 && sk.k3.toggle; if (!T || !T.rad) continue;
        const at = T.at === 'to' && k.togTo ? k.togTo : this.posAt(g, p, f); if (!seen(p.side, at)) continue;
        const x = X(at[0]), y = Y(at[1]), rr = X(T.rad / K.U), rgb = col(p.side);
        c.fillStyle = `rgba(${rgb},.14)`; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill(); c.strokeStyle = `rgba(${rgb},.75)`; c.lineWidth = 1.8; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.stroke();
      }
    }
    if (K.HUD) for (const p of g.pl) { const fn = p.k3 && K.HUD[p.c]; if (!fn) continue; let h; try { h = fn(p.k3, p, t, g) || {}; } catch (e) { continue; } HU.me.set(p, h);
      for (const o of h.on || []) { if (!o.q) continue; const L = HU.on.get(o.q) || []; L.push({ src: p, key: o.key, n: o.n, max: o.max, until: 1e9 }); HU.on.set(o.q, L); }
      for (const o of h.ground || []) {
        if (!o.p || !seen(p.side, o.p)) continue; const x = X(o.p[0]), y = Y(o.p[1]), rgb = o.col || col(p.side);
        if (o.kind === 'dot') { c.fillStyle = `rgba(${rgb},.9)`; c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, Math.max(2.5, R * (o.r || .22)), 0, TAU); c.fill(); c.stroke(); }
        else if (o.kind === 'ball') { const rr = R * .38, gr = c.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(1, 'rgba(210,160,60,.6)'); c.fillStyle = gr; c.beginPath(); c.arc(x, y + (o.on ? -R * 1.1 : 0), rr, 0, TAU); c.fill(); c.strokeStyle = `rgb(${col(p.side)})`; c.lineWidth = 1.5; c.stroke(); }
        else if (o.kind === 'smoke') { const rr = X(o.r || 2); c.fillStyle = 'rgba(150,160,180,.32)'; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill(); }
        else if (o.kind === 'ring') { const src = o.key && this.skIcon(g, p.c, o.key), im = src && this.simg(src), rr = R * (o.r || .45); c.fillStyle = `rgba(${rgb},.9)`; c.beginPath(); c.arc(x, y, rr + 1.5, 0, TAU); c.fill(); if (im && im.complete && im.naturalWidth) { c.save(); c.beginPath(); c.arc(x, y, rr, 0, TAU); c.clip(); c.drawImage(im, x - rr, y - rr, rr * 2, rr * 2); c.restore(); } }
        else if (o.kind === 'face') { this.face(c, o.c || p.c, x, y, R * .8, `rgba(${col(p.side)},.85)`, o.faint ? .3 : .5); c.setLineDash([3, 3]); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, R * .95, 0, TAU); c.stroke(); c.setLineDash([]); }
      }
    }
    const posOf = p => where.get(p) || p.pos;
    // 벽 (애니비아 W · 탈리야 R · 오른 기둥 등): 굵은 얼음 · 돌 띠
    for (const w of g.k3w || []) {
      if (w.until <= t) continue;
      const [p0, p1] = K.wallEnds(w), al = Math.min(1, (w.until - t) / .5);
      const ln = (w2, st) => { c.strokeStyle = st; c.lineWidth = w2; c.beginPath(); c.moveTo(X(p0[0]), Y(p0[1])); c.lineTo(X(p1[0]), Y(p1[1])); c.stroke(); };
      c.lineCap = 'round'; ln(R * .95, `rgba(8,10,16,${.85 * al})`); ln(R * .78, `rgba(${col(w.side)},${al})`); ln(R * .5, `rgba(${w.ornn ? '196,150,110' : '205,225,250'},${al})`);   // 검은 테 · 팀 색 · 돌(오른 기둥) / 얼음
    }
    // 지역 (장판 · 오라 · 늑대 영역 등): 팀 색 원, 끝나 갈수록 옅게. ghost: 죽은 챔피언이 남아 움직이는 몫 (사이온 패시브)
    for (const z of g.k3z || []) {
      if (z.until <= t) continue;
      if (z.Z.unit && (z.Z.unit.until <= t || z.Z.unit.hp <= 0)) continue;
      if (z.Z.show === 0) {   // 판정만 하는 넓은 지역은 원을 그리지 않고, 실제 모양(덫 · 불길 선)만
        const zal = Math.min(1, (z.until - t) / .6), rgb = col(z.a.side);
        if (z.Z.marks) for (const m of z.Z.marks() || []) { if (!seen(z.a.side, m.p)) continue; const mx = X(m.p[0]), my = Y(m.p[1]), mr = Math.max(R * .3, X(m.r / K.U)); c.fillStyle = `rgba(${rgb},${.35 * zal})`; c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fill(); c.strokeStyle = `rgba(255,255,255,${.8 * zal})`; c.lineWidth = 1.4; c.stroke(); }
        const sg = z.Z.seg && z.Z.seg(z); if (sg && seen(z.a.side, sg[0])) { c.save(); c.lineCap = 'round'; c.strokeStyle = `rgba(255,120,40,${.35 * zal})`; c.lineWidth = Math.max(4, X(sg[2] / K.U)); c.beginPath(); c.moveTo(X(sg[0][0]), Y(sg[0][1])); c.lineTo(X(sg[1][0]), Y(sg[1][1])); c.stroke(); c.restore(); }
        continue;
      }
      const at = z.Z.unit ? z.Z.unit.pos : z.at || posOf(z.a), x = X(at[0]), y = Y(at[1]), al = Math.min(1, (z.until - t) / .6), side = z.a.side;
      if (!seen(side, at)) continue;
      if (z.Z.ghost) {
        const left = Math.max(0, Math.min(1, (z.until - t) / (z.Z.dur || 6)));
        c.save(); c.globalAlpha = .45 + .2 * al; c.fillStyle = 'rgba(150,160,190,.35)'; c.beginPath(); c.arc(x, y, R * 1.5, 0, TAU); c.fill(); c.restore();
        this.face(c, z.a.c, x, y, R * 1.05, 'rgba(190,200,225,.95)', .62 * al + .1);
        c.strokeStyle = `rgba(${col(side)},.95)`; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, R * 1.3, -Math.PI / 2, -Math.PI / 2 + TAU * left); c.stroke();
        c.font = `700 ${Math.round(R * .62)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.8)'; c.fillStyle = '#e6ebff';
        c.strokeText(z.Z.ghost === 1 ? '부활' : z.Z.ghost, x, y - R * 1.75); c.fillText(z.Z.ghost === 1 ? '부활' : z.Z.ghost, x, y - R * 1.75);
        continue;
      }
      const rr = X((z.Z.show || z.Z.rad || 300) / K.U); if (rr > X(25)) continue;   // 맵 절반을 덮는 지역은 그리지 않는다
      if (z.Z.look === 'cone') {   // 부채꼴 (코르키 E · 럼블 Q): 지금 바라보는 쪽으로
        const fc = K.facing(g, z.a), an = Math.atan2(fc[1], fc[0]), h = (z.Z.ang || 30) * Math.PI / 180, rgb = col(side);
        c.fillStyle = `rgba(255,150,60,${.22 * al})`; c.strokeStyle = `rgba(${rgb},${.7 * al})`; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y); c.arc(x, y, rr, an - h, an + h); c.closePath(); c.fill(); c.stroke();
        continue;
      }
      if (z.Z.look === 'ring') {   // 고리 (아칼리 패시브): 금빛 점선 테두리만
        c.save(); c.setLineDash([R * .4, R * .25]); c.strokeStyle = `rgba(255,214,110,${.85 * al})`; c.lineWidth = 2.2; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.stroke(); c.restore();
        continue;
      }
      if (z.Z.look === 'smoke') {   // 연막 (아칼리 장막): 회색 구름 덩어리
        c.save(); c.globalAlpha = .75 * al;
        for (let i = 0; i < 7; i++) { const an = i * TAU / 7 + t * .3, ox = x + Math.cos(an) * rr * .45, oy = y + Math.sin(an) * rr * .45, gr = c.createRadialGradient(ox, oy, 0, ox, oy, rr * .65); gr.addColorStop(0, 'rgba(150,160,175,.55)'); gr.addColorStop(1, 'rgba(110,120,140,0)'); c.fillStyle = gr; c.beginPath(); c.arc(ox, oy, rr * .65, 0, TAU); c.fill(); }
        c.fillStyle = 'rgba(140,150,165,.35)'; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill(); c.restore();
        continue;
      }
      const ally = z.Z.ally && !(z.Z.fx || []).length, rgb = ally ? '120,230,170' : col(side);
      c.fillStyle = `rgba(${rgb},${.13 * al})`; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill();
      c.setLineDash([R * .35, R * .25]); c.strokeStyle = `rgba(${rgb},${.6 * al})`; c.lineWidth = 1.4; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.stroke(); c.setLineDash([]);
    }
    // 소환수 · 설치물
    for (const p of g.pl) {
      const k = p.k3; if (!k) continue;
      // 자이라 씨앗: 작은 초록 점
      for (const s of k.sd || []) { if (s.until <= t || !seen(p.side, s.pos)) continue; c.fillStyle = 'rgba(120,200,90,.9)'; c.strokeStyle = `rgb(${col(p.side)})`; c.lineWidth = 1; c.beginPath(); c.arc(X(s.pos[0]), Y(s.pos[1]), R * .2, 0, TAU); c.fill(); c.stroke(); }
      for (const u of k.units || []) {
        if (u.until <= t || u.hp <= 0 || !u.pos || !seen(p.side, u.pos)) continue;
        const up = this.tr4(g, u) ? this.posAt(g, u, f) : u.pos;
        const [lab, sz] = this.K3U[u.name] || [String(u.name || '?')[0].toUpperCase(), .45], x = X(up[0]), y = Y(up[1]), al = Math.min(1, (u.until - t) / .5);
        if (lab === 'face') { this.face(c, p.c, x, y, R * .85, `rgba(${col(p.side)},.9)`, .5 * al); c.setLineDash([3, 3]); c.strokeStyle = `rgba(255,255,255,${.6 * al})`; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, R * 1.02, 0, TAU); c.stroke(); c.setLineDash([]); continue; }
        if (lab === 'orb') { const gr = c.createRadialGradient(x, y, 0, x, y, R * .42); gr.addColorStop(0, `rgba(235,200,255,${al})`); gr.addColorStop(1, `rgba(150,70,220,${.25 * al})`); c.fillStyle = gr; c.beginPath(); c.arc(x, y, R * .42, 0, TAU); c.fill(); continue; }
        if (lab === 'blade') { const air = u.land && u.land > t; c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.globalAlpha = air ? .45 : .95; c.shadowColor = `rgba(${col(p.side)},1)`; c.shadowBlur = 6; c.fillStyle = '#eef2f8'; c.strokeStyle = `rgb(${col(p.side)})`; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -R * .7); c.lineTo(R * .16, R * .25); c.lineTo(-R * .16, R * .25); c.closePath(); c.fill(); c.stroke(); c.fillStyle = `rgb(${col(p.side)})`; c.fillRect(-R * .26, R * .25, R * .52, R * .12); c.fillRect(-R * .07, R * .37, R * .14, R * .3); c.restore(); continue; }   // 카타리나 단검 (날아가는 중이면 옅게)
        if (lab === 'keg') { c.fillStyle = `rgba(150,96,48,${al})`; c.strokeStyle = `rgb(${col(p.side)})`; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, R * .38, 0, TAU); c.fill(); c.stroke(); c.strokeStyle = 'rgba(40,24,10,.9)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x - R * .38, y); c.lineTo(x + R * .38, y); c.stroke(); continue; }
        // 소환수: 그 소환수를 부른 스킬 아이콘 (궁이면 크게 + 금테), 아이콘이 없으면 글자
        const ult = u.key && u.key[0] === 'R', r = R * (ult ? Math.max(sz, .7) : sz), src = u.key && this.skIcon(g, u.c || p.c, u.key), im = src && this.simg(src), ok = im && im.complete && im.naturalWidth;
        c.save(); c.globalAlpha = al; c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 4; c.fillStyle = `rgba(${col(p.side)},.92)`; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.restore();
        if (ok) { c.save(); c.globalAlpha = al; c.beginPath(); c.arc(x, y, r - 1, 0, TAU); c.clip(); c.drawImage(im, x - r, y - r, r * 2, r * 2); c.restore(); }
        c.strokeStyle = ult ? `rgba(255,213,74,${al})` : `rgba(${col(p.side)},${al})`; c.lineWidth = ult ? 2.4 : 1.8; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
        if (!ok) { c.font = `800 ${Math.round(r * 1.15)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = `rgba(255,255,255,${al})`; c.fillText(lab, x, y + .5); }
        if (u.hp < 1 && u.S && u.S.tank !== false) { const bw = r * 2; c.fillStyle = 'rgba(5,8,14,.85)'; c.fillRect(x - r, y + r + 1, bw, 2.5); c.fillStyle = '#4cd964'; c.fillRect(x - r, y + r + 1, bw * Math.max(0, u.hp), 2.5); }
      }
    }
  },
  // 챔피언 몸의 상태: 사후 활동(카서스 · 코그모) · 경직(존야 · 부활 알) · 죽지 않음 · 대상 지정 불가 · 위장 · 군중 제어
  k3State(g, p) {
    const K = Kit3, t = K.t(g), L = K.live(p, t), has = ty => L.find(x => x.type === ty), k = p.k3, o = { alpha: 1 };
    if (k.zomb) { o.zomb = 1; o.alpha = .55; }
    const st = has('stasis'); if (st) o.stasis = String(st.id || '').startsWith('rev:') ? st.id.slice(4) || 'rev' : 'z';
    const nd = has('nodie'); if (nd && !o.zomb) o.nodie = 1;
    if (L.some(x => x.type === 'revive' && x.id === 'zilR')) o.zil = 1;
    if (!o.zomb && !o.stasis && has('untarget')) o.alpha = .55;
    if (has('unseen')) o.alpha = Math.min(o.alpha, .4);
    if (has('stealth')) o.alpha = Math.min(o.alpha, .45);   // 은신 (아칼리 장막 · 이블린 등): 흐리게
    if (!o.stasis) for (const [ty, nm] of this.K3CC) if (has(ty)) { o.cc = nm; break; }
    if (has('unstop')) o.unst = 1;
    if (has('invuln')) o.inv = 1;
    if (has('sshield')) o.ssh = 1;
    return o;
  },
  k3Ring(c, s, x, y, R, TAU, now) {
    if (s.zomb) { c.save(); c.globalAlpha = 1; c.fillStyle = 'rgba(150,140,210,.3)'; c.beginPath(); c.arc(x, y, R * 1.5, 0, TAU); c.fill(); c.restore(); }
    if (s.nodie) { c.save(); c.globalAlpha = 1; c.setLineDash([4, 3]); c.strokeStyle = 'rgba(255,90,60,.9)'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, R * 1.35, 0, TAU); c.stroke(); c.restore(); }
    if (s.zil) { c.save(); c.globalAlpha = 1; c.translate(x, y); c.rotate(now * 2); c.setLineDash([R * .3, R * .2]); c.strokeStyle = 'rgba(255,214,110,.9)'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, R * 1.4, 0, TAU); c.stroke(); c.restore(); }
  },
  k3Over(c, s, x, y, R, TAU) {
    c.save(); c.globalAlpha = 1;
    if (s.stasis === 'egg') {   // 애니비아 알
      c.fillStyle = 'rgba(175,225,255,.88)'; c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, R * .85, R * 1.1, 0, 0, TAU); c.fill(); c.stroke();
      c.strokeStyle = 'rgba(90,160,220,.8)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - R * .5, y - R * .1); c.lineTo(x - R * .15, y + R * .15); c.lineTo(x + R * .15, y - R * .15); c.lineTo(x + R * .5, y + R * .1); c.stroke();
    } else if (s.stasis === 'zacP') {   // 자크 세포 분열: 초록 덩어리 넷
      c.fillStyle = 'rgba(110,210,90,.9)'; c.strokeStyle = 'rgba(30,90,30,.9)'; c.lineWidth = 1;
      for (let i = 0; i < 4; i++) { const an = i * Math.PI / 2 + Math.PI / 4; c.beginPath(); c.arc(x + Math.cos(an) * R * .95, y + Math.sin(an) * R * .95, R * .38, 0, TAU); c.fill(); c.stroke(); }
    } else if (s.stasis) {   // 경직 (존야 · 바드 궁 · 부활 직후): 금빛 덮개
      c.fillStyle = 'rgba(255,212,90,.38)'; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill(); c.strokeStyle = 'rgba(255,220,120,.95)'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, R + 1, 0, TAU); c.stroke();
    }
    const tag = s.zomb ? '사후' : s.stasis && s.stasis !== 'z' ? '부활' : s.cc;
    if (tag) { c.font = `700 ${Math.round(R * .58)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.85)'; c.fillStyle = s.zomb ? '#d8d0ff' : s.stasis ? '#ffe08a' : '#ffffff'; c.strokeText(tag, x, y - R * 1.45); c.fillText(tag, x, y - R * 1.45); }
    c.restore();
  },
  // 스킬 효과: 돌진 꼬리 · 도주 · 직선 · 원형 · 부채꼴 · 대상 · 전역 · 팀원 버프 · 본인 버프 · 묶음
  // 스킬 아이콘 주소 (키트 → 챔피언 자료)
  skIcon(g, c, key) {
    const k = (key || 'R')[0], ch = (typeof Champions !== 'undefined' && Champions.byId[c]) || {}, sp = k === 'P' ? ch.passive : (ch.spells || []).find(x => x.key === k);
    return (sp && sp.icon) || '';
  },
  // 시전 표시 (v3): 차징 — 얼굴 둘레에 차오르는 흰 고리 · 저지 불가 — 주황 굵은 테 + '저지불가' (상태이상 글자가 없을 때)
  //  상태가 1초보다 짧아 틱 끝에서는 안 보이므로 시전 기록(g.sk의 chg · unst)으로 그린다
  castMark(c, g, p, x, y, R, TAU, now, k3s) {
    const i = g.pl.indexOf(p), SK = g.sk || []; let ch = null, un = 0;
    for (let j = SK.length - 1; j >= 0 && j >= SK.length - 60; j--) {
      const e = SK[j]; if (e.i !== i || e.t > now) continue; if (now - e.t > 6) break;
      if (e.chg && !ch && now < e.t + e.chg) ch = (now - e.t) / e.chg;
      if (e.unst && now < e.t + e.unst) un = 1;
    }
    if (k3s && k3s.unst) un = 1;
    if (k3s && k3s.inv) { c.save(); c.strokeStyle = 'rgba(255,236,150,.95)'; c.lineWidth = 3.5; c.shadowColor = 'rgba(255,230,120,1)'; c.shadowBlur = 10; c.beginPath(); c.arc(x, y, R + 3, 0, TAU); c.stroke(); c.restore();
      if (!k3s.cc) { c.font = `700 ${Math.round(R * .52)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.85)'; c.fillStyle = '#ffe680'; c.strokeText('무적', x, y - R * 2.05); c.fillText('무적', x, y - R * 2.05); } un = 0; }
    if (k3s && k3s.ssh) { c.save(); c.strokeStyle = 'rgba(215,170,255,.95)'; c.lineWidth = 2.5; c.setLineDash([R * .3, R * .15]); c.beginPath(); c.arc(x, y, R + 4, 0, TAU); c.stroke(); c.restore(); }   // 주문 보호막
    if (un) { c.save(); c.strokeStyle = 'rgba(255,150,40,.95)'; c.lineWidth = 3.5; c.shadowColor = 'rgba(255,150,40,.9)'; c.shadowBlur = 8; c.beginPath(); c.arc(x, y, R + 2.5, 0, TAU); c.stroke(); c.restore();
      if (!(k3s && (k3s.cc || k3s.zomb || k3s.stasis))) { c.font = `700 ${Math.round(R * .52)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.85)'; c.fillStyle = '#ffb04a'; c.strokeText('저지불가', x, y - R * 2.05); c.fillText('저지불가', x, y - R * 2.05); } }
    if (ch != null) { c.save(); c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, R + 5.5, 0, TAU); c.stroke(); c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, R + 5.5, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, ch)); c.stroke(); c.restore(); }
  },
  // 표식 · 강화 평타 (v3, 모든 챔피언 공통)
  //  표식(k3.mk): 맞은 챔피언 얼굴 왼쪽 위에 남긴 스킬 아이콘 + 중첩 수 (아칼리 E · 브랜드 · 베인 W …). 남은 시간이 1초 안이면 깜빡
  //  강화 평타(k3.next · k3.emp): 얼굴 둘레 금빛 고리 + 아래 왼쪽에 그 스킬 아이콘
  k3Marks(c, g, p, x, y, R, TAU, now) {
    const k = p.k3; if (!k) return;
    const t = typeof Kit3 !== 'undefined' ? Kit3.t(g) : g.t, HU = this.hudF || { me: new Map(), on: new Map() }, h = HU.me.get(p) || {};
    const ms = [...Object.values(k.mk || {}).filter(m => m.until > t && m.n > 0 && m.src && !m.src.dead), ...(HU.on.get(p) || [])].slice(0, 3);
    ms.forEach((m, j) => {
      const r = R * .36, mx = x - R * .78 - j * r * 1.7, my = y - R * .78, src = this.skIcon(g, m.src.c, m.key || 'P'), im = src && this.simg(src), ok = im && im.complete && im.naturalWidth;
      const al = m.until - t < 1 ? .45 + .45 * Math.abs(Math.sin(now * 8)) : 1;
      c.save(); c.globalAlpha = al; c.fillStyle = `rgba(${m.src.side === 'B' ? '70,140,255' : '235,75,90'},.95)`; c.beginPath(); c.arc(mx, my, r + 1.5, 0, TAU); c.fill();
      if (ok) { c.beginPath(); c.arc(mx, my, r, 0, TAU); c.clip(); c.drawImage(im, mx - r, my - r, r * 2, r * 2); }
      c.restore();
      if (m.n > 1 || (m.max && m.max > 1)) { c.font = `800 ${Math.round(R * .42)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.9)'; c.fillStyle = '#fff'; c.strokeText(m.n, mx, my + r * 1.25); c.fillText(m.n, mx, my + r * 1.25); }
    });
    const nx = (k.next || []).find(n => n.until > t && n.n > 0) || (k.emp && k.emp.until > t ? k.emp : null) || (h.emp ? { key: typeof h.emp === 'string' ? h.emp : 'P' } : null);
    // 화면 표: 중첩 숫자 (오른쪽 아래) · 자원 막대 (체력 막대 아래) · 폼 글자
    if (h.n != null && h.n !== 0) {
      const r = Math.max(5, R * .34), bx = x + R * .85, by = y + R * .72, src = h.nKey && this.skIcon(g, p.vgC || p.c, h.nKey), im = src && this.simg(src), full = h.nMax && h.n >= h.nMax;
      c.save(); c.fillStyle = full ? 'rgba(255,214,110,.95)' : 'rgba(5,8,14,.92)'; c.beginPath(); c.arc(bx, by, r + 1.5, 0, TAU); c.fill(); if (im && im.complete && im.naturalWidth) { c.globalAlpha = .55; c.beginPath(); c.arc(bx, by, r, 0, TAU); c.clip(); c.drawImage(im, bx - r, by - r, r * 2, r * 2); } c.restore();
      c.font = `800 ${Math.round(r * 1.25)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.9)'; c.fillStyle = full ? '#ffe680' : '#fff'; const tx = String(Math.round(h.n)); c.strokeText(tx, bx, by + .5); c.fillText(tx, bx, by + .5);
    }
    const bw = R * 1.9, bh = Math.max(3, R * .22), rby = y + R + 2 + bh + 2;
    if (h.res && h.res[1]) { c.fillStyle = 'rgba(5,8,14,.85)'; c.fillRect(x - bw / 2 - 1, rby - 1, bw + 2, Math.max(2, bh * .6) + 2); c.fillStyle = `rgb(${h.res[2] || '230,200,90'})`; c.fillRect(x - bw / 2, rby, bw * Math.max(0, Math.min(1, h.res[0] / h.res[1])), Math.max(2, bh * .6)); }
    if (h.form) { c.font = `700 ${Math.round(R * .42)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'top'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.85)'; c.fillStyle = '#cfe3ff'; const fy = rby + (h.res ? bh + 2 : 0); c.strokeText(h.form, x, fy); c.fillText(h.form, x, fy); }
    if (nx) {
      c.save(); c.strokeStyle = `rgba(255,214,110,${.6 + .35 * Math.abs(Math.sin(now * 5))})`; c.lineWidth = 2.5; c.shadowColor = 'rgba(255,200,80,.9)'; c.shadowBlur = 7; c.beginPath(); c.arc(x, y, R + 1.5, 0, TAU); c.stroke(); c.restore();
      const src = this.skIcon(g, p.vgC || p.c, nx.key || 'P'), im = src && this.simg(src), r = R * .32, bx = x - R * .8, by = y + R * .55;
      if (im && im.complete && im.naturalWidth) { c.save(); c.fillStyle = 'rgba(255,214,110,.95)'; c.beginPath(); c.arc(bx, by, r + 1.5, 0, TAU); c.fill(); c.beginPath(); c.arc(bx, by, r, 0, TAU); c.clip(); c.drawImage(im, bx - r, by - r, r * 2, r * 2); c.restore(); }
    }
  },
  // 궁 효과가 남아 있으면 얼굴 오른쪽 위에 궁 아이콘 + 남은 시간 원 (올라프 R처럼 늘어나면 원이 다시 찬다)
  ultBadge(c, g, p, x, y, R, TAU) {
    const L = typeof Kit3 !== 'undefined' && Kit3.ultLeft(g, p); if (!L) return;
    const src = this.skIcon(g, p.vgC || p.c, 'R'), r = Math.max(7, R * .5), bx = x + R * .82, by = y - R * .82, q = Math.max(0, Math.min(1, L[0] / L[1]));
    c.save(); c.fillStyle = 'rgba(5,8,14,.9)'; c.beginPath(); c.arc(bx, by, r + 2.5, 0, TAU); c.fill();
    const im = src && this.simg(src);
    c.beginPath(); c.arc(bx, by, r, 0, TAU); c.clip();
    if (im && im.complete && im.naturalWidth) c.drawImage(im, bx - r, by - r, r * 2, r * 2); else { c.fillStyle = '#6a4bd0'; c.fill(); }
    c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.moveTo(bx, by); c.arc(bx, by, r, -Math.PI / 2 + TAU * q, -Math.PI / 2 + TAU); c.closePath(); c.fill();   // 지나간 몫은 어둡게
    c.restore();
    c.lineWidth = 2.2; c.strokeStyle = '#ffd54a'; c.beginPath(); c.arc(bx, by, r + 1.2, -Math.PI / 2, -Math.PI / 2 + TAU * q); c.stroke();
    c.font = `700 ${Math.max(8, r * .9)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 2.5; c.strokeStyle = 'rgba(0,0,0,.85)'; const tx = L[0] >= 10 ? Math.round(L[0]) : L[0].toFixed(1);
    c.strokeText(tx, bx, by + r + 6); c.fillStyle = '#ffe680'; c.fillText(tx, bx, by + r + 6);
  },
  // Q · W · E 자기 강화 (잭스 E · 코그모 W · 시비르 W …): 얼굴 오른쪽에 작은 아이콘 + 남은 시간 고리 (청록)
  buffBadges(c, g, p, x, y, R, TAU) {
    // 재시전 가능 (아칼리 R2 · 리 신 Q2 …): 얼굴 왼쪽에 그 스킬 아이콘 + 단계 숫자 + 남은 창 (흰 고리, 아직 못 쓰면 흐리게)
    const RC = typeof Kit3 !== 'undefined' && Kit3.recastLeft ? Kit3.recastLeft(g, p) : [];
    RC.forEach(([key, st, left, tot, ok], i) => {
      const r = Math.max(6, R * .4), bx = x - R * 1.15, by = y - R * .1 + i * r * 2.5, q = Math.max(0, Math.min(1, left / tot)), src = this.skIcon(g, p.vgC || p.c, key), im = src && this.simg(src);
      c.save(); c.globalAlpha = ok ? 1 : .5; c.fillStyle = 'rgba(5,8,14,.92)'; c.beginPath(); c.arc(bx, by, r + 2, 0, TAU); c.fill(); c.beginPath(); c.arc(bx, by, r, 0, TAU); c.clip();
      if (im && im.complete && im.naturalWidth) c.drawImage(im, bx - r, by - r, r * 2, r * 2); else { c.fillStyle = '#556'; c.fill(); }
      c.restore(); c.save(); c.globalAlpha = ok ? 1 : .5;
      c.lineWidth = 2; c.strokeStyle = '#ffffff'; c.beginPath(); c.arc(bx, by, r + 1.2, -Math.PI / 2, -Math.PI / 2 + TAU * q); c.stroke();
      c.font = `800 ${Math.round(r * 1.05)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.9)'; c.fillStyle = '#fff'; c.strokeText(st, bx + r * .75, by + r * .7); c.fillText(st, bx + r * .75, by + r * .7); c.restore();
    });
    const L = typeof Kit3 !== 'undefined' && Kit3.buffLeft ? Kit3.buffLeft(g, p) : []; if (!L.length) return;
    L.forEach(([key, left, tot], i) => {
      const r = Math.max(5, R * .34), bx = x + R * 1.05, by = y + R * .05 + i * r * 2.5, q = Math.max(0, Math.min(1, left / tot)), src = this.skIcon(g, p.vgC || p.c, key), im = src && this.simg(src);
      c.save(); c.fillStyle = 'rgba(5,8,14,.9)'; c.beginPath(); c.arc(bx, by, r + 2, 0, TAU); c.fill(); c.beginPath(); c.arc(bx, by, r, 0, TAU); c.clip();
      if (im && im.complete && im.naturalWidth) c.drawImage(im, bx - r, by - r, r * 2, r * 2); else { c.fillStyle = '#2a8a9a'; c.fill(); }
      c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.moveTo(bx, by); c.arc(bx, by, r, -Math.PI / 2 + TAU * q, -Math.PI / 2 + TAU); c.closePath(); c.fill(); c.restore();
      c.lineWidth = 1.8; c.strokeStyle = '#5fe0e8'; c.beginPath(); c.arc(bx, by, r + 1, -Math.PI / 2, -Math.PI / 2 + TAU * q); c.stroke();
    });
  },
  simg(src) { const m = (this.sims ||= new Map()); let im = m.get(src); if (!im) { im = new Image(); im.src = src; m.set(src, im); } return im; },
  // 스킬 연출 시간 (게임 초): 채널링 · 장판은 그만큼 길게
  fxDur(e) {
    if (e.hop) return .8;
    const b = e.key === 'R' ? 2.4 : 1.6, f = e.fx, te = e.tele || 0; if (!f) return b + te;   // tele: 모으는 시간만큼 뒤에 터진다
    return te + Math.max(b, f.ch ? f.ch / 2 + 1 : 0, f.z ? f.z / 2 + .8 : 0, this.flyT(e) + .8);
  },
  // 투사체 비행 시간 (엔진 초 = 실제 초 ÷ 2): 실제 속도 그대로. 예전에는 0.9초에서 잘라 맵을 가로지르는 궁도 한순간에 닿아 보였다
  flyT(e) { const f = e.fx; if (!f || !f.spd || !e.from || !e.to) return 0; return Math.max(.06, Math.hypot(e.to[0] - e.from[0], e.to[1] - e.from[1]) * 150 / f.spd / 2); },
  // 스킬 효과 (수치 연출, data/skill-fx.json): 실제 사거리 · 폭 · 반경 · 각도 · 투사체 속도 · 발사 수 · 채널링 · 장판 · 돌진 · 순간이동 · 회피
  //  게임 단위 150 = 맵 1. 엔진 1초 ≈ 실제 2초라 투사체 비행 · 채널링 시간은 절반으로
  skillFx(c, g, SK, P, now, X, Y, R, col) {
    if (!SK.length) return;
    const TAU = Math.PI * 2, U = 150, posOf = i => { const o = P.find(o => o.p === g.pl[i]); return o && o.pos; };
    const KC = { atk: null, dash: null, init: '255,196,70', esc: '235,240,255', ally: '90,230,140', self: '255,226,110' };
    const LEG = { line: 'line', circle: 'circle', cone: 'cone', target: 'target', global: 'global' };
    c.save(); c.lineCap = 'round';
    for (const e of SK) {
      const a0 = now - e.t, te = e.tele || 0;
      if (te && a0 < te && e.tline) {   // 직선으로 모으는 중: 쏠 방향 띠(점선 테두리) + 앞으로 차오른다
        const pl0 = g.pl[e.i], me0 = posOf(e.i) || e.from, dx = e.to[0] - me0[0], dy = e.to[1] - me0[1], L0 = Math.hypot(dx, dy) || 1, len = e.tline[0] / U, ux = dx / L0, uy = dy / L0, rgb0 = e.col || col(pl0.side), pr = a0 / te;
        const x0 = X(me0[0]), y0 = Y(me0[1]), ww = Math.max(4, X(e.tline[1] / U) * 2);
        c.lineCap = 'butt'; c.strokeStyle = `rgba(${rgb0},.28)`; c.lineWidth = ww; c.beginPath(); c.moveTo(x0, y0); c.lineTo(X(me0[0] + ux * len), Y(me0[1] + uy * len)); c.stroke();
        c.strokeStyle = `rgba(${rgb0},${.4 + .35 * pr})`; c.beginPath(); c.moveTo(x0, y0); c.lineTo(X(me0[0] + ux * len * pr), Y(me0[1] + uy * len * pr)); c.stroke(); c.lineCap = 'round';
        continue;
      }
      if (te && a0 < te) {   // 모으는 중: 범위 테두리(점선) + 안쪽이 차오른다
        const pl0 = g.pl[e.i], cen = e.tself ? (posOf(e.i) || e.from) : e.to, cx = X(cen[0]), cy = Y(cen[1]), rr = X(e.trad / U), rgb0 = e.col || col(pl0.side), pr = a0 / te;
        c.fillStyle = `rgba(${rgb0},.10)`; c.beginPath(); c.arc(cx, cy, rr, 0, TAU); c.fill();
        c.fillStyle = `rgba(${rgb0},${.12 + .2 * pr})`; c.beginPath(); c.arc(cx, cy, rr * pr, 0, TAU); c.fill();
        c.setLineDash([R * .3, R * .2]); c.strokeStyle = `rgba(${rgb0},.9)`; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, rr, 0, TAU); c.stroke(); c.setLineDash([]);
        continue;
      }
      const a = a0 - te, dur = this.fxDur(e) - te, q = a / dur, al = Math.min(1, Math.max(0, 1 - q) * (e.kit ? 1.5 : 1)), me = posOf(e.i) || e.from, pl = g.pl[e.i];
      const rgb = e.col || KC[e.kind] || col(pl.side), big = e.key === 'R' ? 1.3 : 1, f = e.fx;
      const S = e.wall ? 'wall' : f ? f.s : (e.kind === 'dash' || e.kind === 'esc' || (e.kind === 'init' && !e.shape)) ? 'dash' : e.kind === 'self' ? 'self' : LEG[e.shape] || 'target';
      const fr = e.from, fx = X(fr[0]), fy = Y(fr[1]), dxm = e.to[0] - fr[0], dym = e.to[1] - fr[1], Lm = Math.hypot(dxm, dym) || 1, ux = dxm / Lm, uy = dym / Lm;
      const rngM = f && f.r ? Math.min(40, f.r / U) : 8, Rr = X(rngM);
      const tt = f && f.spd ? this.flyT(e) : .12;   // 비행 시간 (실제 속도)
      const chE = f && f.ch ? f.ch / 2 : 0, n = f && f.n ? f.n : chE ? Math.max(2, Math.round(f.ch * 1.5)) : 1;
      const hitPos = (e.hit || []).map(posOf).filter(Boolean);
      // 채널링: 시전자 주변이 맥박치듯 (그동안 제자리)
      if (chE && a < chE) { c.strokeStyle = `rgba(${rgb},${.7})`; c.lineWidth = 2; c.beginPath(); c.arc(X(me[0]), Y(me[1]), R * (1.35 + Math.sin(a * 12) * .12), 0, TAU); c.stroke(); }
      if (e.kind === 'ally' && e.ally && e.ally.length) {
        e.ally.forEach(i => { const p = posOf(i); if (!p) return; c.strokeStyle = `rgba(${rgb},${.85 * al})`; c.lineWidth = 2.5; c.beginPath(); c.arc(X(p[0]), Y(p[1]), R * (1.25 + Math.sin(a * 8) * .08) * big, 0, TAU); c.stroke();
          c.fillStyle = `rgba(${rgb},${.15 * al})`; c.fill(); if (i !== e.i) { c.lineWidth = 1.2; c.beginPath(); c.moveTo(X(me[0]), Y(me[1])); c.lineTo(X(p[0]), Y(p[1])); c.stroke(); } });
      } else switch (S) {
        case 'line': {
          // 여러 발이면 채널링 동안 나눠 쏜다 (진 궁 4발). 관통 못 하면 처음 맞은 대상에서 멈춘다
          const wpx = Math.max(2, X((f && f.w || 90) / U));
          for (let k = 0; k < n; k++) {
            const ak = a - (n > 1 ? k * chE / n : 0); if (ak < 0 || ak > tt + .55) continue;
            const stop = (e.kit ? !e.pierce : f && f.stop) && hitPos.length ? Math.hypot(X(hitPos[0][0]) - fx, Y(hitPos[0][1]) - fy) : Rr;
            const pr = Math.min(1, ak / tt), fade = 1 - Math.max(0, (ak - tt) / .55), L = stop * pr, ex = fx + ux * L, ey = fy + uy * L;
            c.strokeStyle = `rgba(${rgb},${.28 * fade})`; c.lineWidth = wpx; c.beginPath(); c.moveTo(fx, fy); c.lineTo(ex, ey); c.stroke();
            c.strokeStyle = `rgba(255,255,255,${.55 * fade})`; c.lineWidth = 1.2; c.stroke();
            if (pr < 1 || ak < tt + .1) { c.fillStyle = `rgba(${rgb},${.95 * fade})`; c.beginPath(); c.arc(ex, ey, Math.max(2.5, wpx * .55), 0, TAU); c.fill(); c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1; c.stroke(); }
          }
          break;
        }
        case 'cone': {
          const mx = X(fr[0]), my = Y(fr[1]), ang = Math.atan2(dym, dxm), half = (f && f.ang || 60) * Math.PI / 360, rr = (e.rng ? X(e.rng) : Rr) * Math.min(1, .3 + a * 4);
          const reps = chE ? n : 1;
          for (let k = 0; k < reps; k++) { const ak = a - (reps > 1 ? k * chE / reps : 0); if (ak < 0 || ak > .7 + (reps > 1 ? 0 : dur)) continue; const fd = reps > 1 ? 1 - ak / .7 : al;
            c.fillStyle = `rgba(${rgb},${.22 * fd})`; c.beginPath(); c.moveTo(mx, my); c.arc(mx, my, rr, ang - half, ang + half); c.closePath(); c.fill(); c.strokeStyle = `rgba(${rgb},${.75 * fd})`; c.lineWidth = 1.5; c.stroke(); }
          break;
        }
        case 'circle': {
          const cm = Lm > rngM ? [fr[0] + ux * rngM, fr[1] + uy * rngM] : e.to, cx = X(cm[0]), cy = Y(cm[1]), rr = X((f && f.rad || 260) / U) * (e.kit && !f ? big : 1);
          if (f && f.spd && a < tt) { const pr = a / tt; c.fillStyle = `rgba(${rgb},.9)`; c.beginPath(); c.arc(fx + (cx - fx) * pr, fy + (cy - fy) * pr, Math.max(2.5, R * .3), 0, TAU); c.fill(); break; }
          const land = Math.max(0, a - (f && f.spd ? tt : 0)), zone = f && f.z ? f.z / 2 : 0, fd = zone ? (land < zone ? 1 : Math.max(0, 1 - (land - zone) / .6)) : al;
          c.fillStyle = `rgba(${rgb},${(zone ? .14 : .2) * fd})`; c.beginPath(); c.arc(cx, cy, rr * Math.min(1, .5 + land * 3), 0, TAU); c.fill();
          c.strokeStyle = `rgba(${rgb},${.85 * fd})`; c.lineWidth = 2; c.stroke();
          break;
        }
        case 'aura': {
          const rr = X((f && f.rad || 300) / U) * Math.min(1, .4 + a * 3);
          c.fillStyle = `rgba(${rgb},${.18 * al})`; c.beginPath(); c.arc(X(me[0]), Y(me[1]), rr, 0, TAU); c.fill(); c.strokeStyle = `rgba(${rgb},${.85 * al})`; c.lineWidth = 2; c.stroke();
          break;
        }
        case 'target': {
          const tp = hitPos[0] || e.to, tx = X(tp[0]), ty = Y(tp[1]), mx = X(me[0]), my = Y(me[1]);
          if (f && f.spd && a < tt) { const pr = a / tt; c.strokeStyle = `rgba(${rgb},.35)`; c.lineWidth = 1.2; c.beginPath(); c.moveTo(mx, my); c.lineTo(tx, ty); c.stroke(); c.fillStyle = `rgba(${rgb},.95)`; c.beginPath(); c.arc(mx + (tx - mx) * pr, my + (ty - my) * pr, Math.max(2.5, R * .28), 0, TAU); c.fill(); }
          else { c.strokeStyle = `rgba(${rgb},${.8 * al})`; c.lineWidth = 2; c.beginPath(); c.moveTo(mx, my); c.lineTo(tx, ty); c.stroke(); c.beginPath(); c.arc(tx, ty, R * (.6 + q * .9), 0, TAU); c.stroke(); }
          break;
        }
        case 'dash': case 'blink': {
          // 돌진: 굵은 꼬리 · 순간이동: 점선 + 양 끝 번쩍임. 범위가 있으면 도착 지점에 원
          const endM = e.hop ? e.to : Lm > rngM ? [fr[0] + ux * rngM, fr[1] + uy * rngM] : e.to, moved = Sim.dist(me, fr) > .8, end = moved ? me : endM, ex = X(end[0]), ey = Y(end[1]);
          const pr = Math.min(1, a / (S === 'blink' ? .05 : .3));
          if (S === 'blink') { c.setLineDash([3, 5]); c.strokeStyle = `rgba(${rgb},${.7 * al})`; c.lineWidth = 2; c.beginPath(); c.moveTo(fx, fy); c.lineTo(ex, ey); c.stroke(); c.setLineDash([]);
            [[fx, fy], [ex, ey]].forEach(([x, y]) => { c.fillStyle = `rgba(255,255,255,${.5 * al})`; c.beginPath(); c.arc(x, y, R * (.5 + q), 0, TAU); c.fill(); }); }
          else if (e.hop) {
            // 암베사 도약: 출발 자리에 잔상 고리 + 짧은 꼬리
            const ga = Math.max(0, 1 - a / .8); c.strokeStyle = `rgba(${rgb},${.8 * ga})`; c.lineWidth = 2; c.setLineDash([3, 3]); c.beginPath(); c.arc(fx, fy, R * .95, 0, TAU); c.stroke(); c.setLineDash([]);
            c.strokeStyle = `rgba(${rgb},${.7 * ga})`; c.lineWidth = R * .35; c.beginPath(); c.moveTo(fx, fy); c.lineTo(ex, ey); c.stroke();
          }
          else { c.setLineDash(e.kind === 'esc' ? [4, 5] : []); c.strokeStyle = `rgba(${rgb},${.55 * al})`; c.lineWidth = R * (e.hop ? .45 : .7) * big; c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx + (ex - fx) * pr, fy + (ey - fy) * pr); c.stroke(); c.setLineDash([]); }
          if (f && f.rad && a >= .25) { const rr = X(f.rad / U) * Math.min(1, .5 + (a - .25) * 3); c.fillStyle = `rgba(${rgb},${.2 * al})`; c.beginPath(); c.arc(ex, ey, rr, 0, TAU); c.fill(); c.strokeStyle = `rgba(${rgb},${.85 * al})`; c.lineWidth = 2; c.stroke(); }
          break;
        }
        case 'global': {
          c.strokeStyle = `rgba(${rgb},${.7 * al})`; c.lineWidth = 6; c.strokeRect(3, 3, X(100) - 6, Y(100) - 6);
          if (!e.far && e.kind !== 'dash' && (!f || f.w)) {   // 싸움 안에서 쓴 전역 궁: 쏜 곳에서 날아가는 투사체 (실제 속도)
            const tx = X(e.to[0]), ty = Y(e.to[1]), pr = Math.min(1, a / Math.max(.2, tt)), hx = fx + (tx - fx) * pr, hy = fy + (ty - fy) * pr, tl = Math.max(0, pr - .12);
            const w = Math.max(R * .4, X(((f && f.w) || 160) / U));
            c.strokeStyle = `rgba(255,240,180,${.35 * al})`; c.lineWidth = w; c.beginPath(); c.moveTo(fx + (tx - fx) * tl, fy + (ty - fy) * tl); c.lineTo(hx, hy); c.stroke();
            c.fillStyle = `rgba(255,250,220,${.95 * al})`; c.beginPath(); c.arc(hx, hy, w * .7, 0, TAU); c.fill();
          }
          break;
        }
        case 'wall': {
          const tx = X(e.to[0]), ty = Y(e.to[1]), px = -uy, py = ux, h = X(4) * Math.min(1, a * 4);
          c.strokeStyle = `rgba(${rgb},${.5 * al})`; c.lineWidth = X(2.2); c.beginPath(); c.moveTo(tx - px * h, ty - py * h); c.lineTo(tx + px * h, ty + py * h); c.stroke();
          c.strokeStyle = `rgba(255,230,200,${.7 * al})`; c.lineWidth = 1.5; c.stroke();
          break;
        }
        case 'self': default: {
          c.strokeStyle = `rgba(${rgb},${.8 * al})`; c.lineWidth = 2.5; c.beginPath(); c.arc(X(me[0]), Y(me[1]), R * (1.3 + q * .5) * big, 0, TAU); c.stroke();
        }
      }
      // 회피: 빗나간 논타겟 스킬은 대상 위에 '회피'
      if (e.miss && e.miss.length && a > tt * .8 && a < tt + 1.1) e.miss.forEach(i => { const p = posOf(i); if (!p) return; const k = Math.min(1, (tt + 1.1 - a) * 2);
        c.font = `800 ${Math.round(R * .62)}px sans-serif`; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = `rgba(0,0,0,${.85 * k})`; c.fillStyle = `rgba(210,235,255,${k})`;
        const y = Y(p[1]) - R * 1.5 - (a - tt) * R * .6; c.strokeText('회피', X(p[0]), y); c.fillText('회피', X(p[0]), y); });
      // 묶음(기절 · 속박 등): 맞은 선수 머리 위에 도는 별
      if (e.cc === 'stun') e.hit.forEach(i => { const p = posOf(i); if (!p) return; for (let k = 0; k < 3; k++) { const an = a * 5 + k * TAU / 3; c.fillStyle = `rgba(255,230,90,${al})`; c.beginPath(); c.arc(X(p[0]) + Math.cos(an) * R * .8, Y(p[1]) - R * 1.35 + Math.sin(an) * R * .25, R * .17, 0, TAU); c.fill(); } });
    }
    c.restore();
  },
  // 스킬 아이콘: 챔피언 옆에 쓴 순서대로 잠깐씩 (궁은 크게 + 이름)
  skillPops(c, g, SK, P, now, X, Y, R, col) {
    if (!SK.length) return;
    const by = new Map(); SK.forEach(e => { if (e.hop || !e.icon) return; if (!by.has(e.i)) by.set(e.i, []); by.get(e.i).push(e); });
    for (const [i, list] of by) {
      const o = P.find(o => o.p === g.pl[i]); if (!o) continue;
      const x = X(o.pos[0]), y = Y(o.pos[1]) - (o.lift || 0), side = col(g.pl[i].side);
      const arr = list.sort((a, b) => a.t - b.t).slice(-3);
      arr.forEach((e, k) => {
        const a = now - e.t, dur = Math.min(2.4, this.fxDur(e)), al = Math.min(1, a * 6, (dur - a) * 3), slide = Math.max(0, 1 - a * 5) * R;
        const s = e.key === 'R' ? R * 1.25 : R * .9, px = x + R * 1.05 + slide, py = y - R * .9 + (k - (arr.length - 1) / 2) * (s + 3);
        const im = this.simg(e.icon);
        c.save(); c.globalAlpha = Math.max(0, al);
        c.fillStyle = '#0b111d'; c.fillRect(px - 1, py - 1, s + 2, s + 2);
        if (im.complete && im.naturalWidth) c.drawImage(im, px, py, s, s);
        if (e.form === 'mega') { c.fillStyle = 'rgba(255,110,30,.35)'; c.fillRect(px, py, s, s); }
        c.lineWidth = e.key === 'R' ? 2 : 1.2; c.strokeStyle = e.key === 'R' ? '#ffd36a' : `rgb(${side})`; c.strokeRect(px - .5, py - .5, s + 1, s + 1);
        c.font = `800 ${Math.round(s * .42)}px sans-serif`; c.textAlign = 'center'; c.fillStyle = '#fff'; c.strokeStyle = 'rgba(0,0,0,.9)'; c.lineWidth = 2.5;
        c.strokeText(e.key[0], px + s * .82, py + s * .98); c.fillText(e.key[0], px + s * .82, py + s * .98);
        if (e.key === 'R' || e.form === 'mega') {
          const t = (e.form === 'mega' && e.key !== 'R' ? '메가 ' : '') + e.name;
          c.font = `700 ${Math.round(R * .78)}px sans-serif`; c.textAlign = 'left';
          c.strokeText(t, px + s + 4, py + s * .68); c.fillStyle = e.key === 'R' ? '#ffe2a0' : '#ffb078'; c.fillText(t, px + s + 4, py + s * .68);
        }
        c.restore();
      });
    }
  },
  draw() {
    const g = this.g, el = this.el; if (!el || !document.body.contains(el) || !el.querySelector('.lv-wrap')) return;
    const gb = Sim.gold(g, 'B'), gr = Sim.gold(g, 'R'), now = performance.now();
    // 값이 바뀔 때만 DOM에 쓴다 (같은 값을 다시 써도 레이아웃을 다시 계산하게 됨)
    const tx = (n, v) => { if (n && n._t !== (v = String(v))) { n._t = v; n.textContent = v; } }, sw = (n, w) => { if (n && n._w !== w) { n._w = w; n.style.width = w; } };
    const set = (sel, html, root = el) => { const n = typeof sel === 'string' ? $(sel, root) : sel; if (n && n._h !== html) { n._h = html; n.innerHTML = html; } };   // 내용이 바뀔 때만 다시 그린다
    if (this.kdaOn) set('.lv-kdabox', `<div class="hd"><b>점수표</b><small>KDA · CS · 골드 차이 · 아이템 — 누르면 닫힘</small></div>${this.boardHTML(g)}`);
    const esc = UI.esc, sh = k => esc(g.side[k].t.short);
    // ── 위 점수판: 드래곤 · 바론 · 포탑 · 골드 · 킬 (레드는 거울 배치) ──
    ['B', 'R'].forEach(k => {
      const s = g.side[k], o = Sim.other(k), st = $('.lv-st.' + k.toLowerCase(), el); if (!st) return;
      tx($('.lv-k', st), s.kills); set($('.gd', st), `${this.ico('icon_gold')}${((k === 'B' ? gb : gr) / 1000).toFixed(1)}K`);
      set($('.tw', st), `${this.ico('tower')}${g.side[o].down}`); set($('.bn', st), `${this.ico('baron')}${s.baron || 0}`); set($('.dr', st), `${this.ico('dragon_infernal')}${s.drag.length}`);
      // 시간 줄 양옆: 먹은 드래곤 속성 (영혼이면 강조)
      set('.lv-dr.' + k.toLowerCase(), (k === 'B' ? s.drag : s.drag.slice().reverse()).map(d => `<i title="${d[0]} 드래곤">${this.ico(d[1])}</i>`).join('') + (s.drag.length >= 4 ? '<b class="soul" title="드래곤 영혼">영혼</b>' : ''));
    });
    tx($('.lv-clock', el), Sim.clock(g.t));
    const vis = g.vis || {}; set('.lv-vispct', `시야 장악 <b class="b">${sh('B')} ${vis.B || 0}%</b> · <b class="r">${sh('R')} ${vis.R || 0}%</b> · 와드 ${(g.wards || []).filter(w => w.side === 'B').length}:${(g.wards || []).filter(w => w.side === 'R').length}`);
    // ── 양 끝 오브젝트 타이머: 왼쪽 = 위쪽 둥지(유충 → 전령 → 바론), 오른쪽 = 드래곤. 살아 있으면 LIVE. 바론 버프 중이면 왼쪽이 파워플레이 ──
    const tm = o => { const ob = g.obj[o]; if (!ob || !ob.at || (ob.until && g.t >= ob.until)) return null; return Sim.objUp(g, o) ? 'LIVE' : Sim.clock(Math.max(0, ob.at - g.t)); };
    const ppK = ['B', 'R'].find(k => (g.side[k].baronUntil || 0) > g.t);
    if (ppK) {
      const pp = (this._pp && this._pp.k === ppK && this._pp.until === g.side[ppK].baronUntil) ? this._pp : (this._pp = { k: ppK, until: g.side[ppK].baronUntil, g0: Sim.gold(g, ppK) });
      set('.lv-otm.top', `<div class="lv-pp ${ppK === 'B' ? 'b' : 'r'}"><b>${sh(ppK)}</b><em>${Sim.clock(Math.max(0, pp.until - g.t))}</em>${this.ico('baron')}<span>+${Math.round(Sim.gold(g, ppK) - pp.g0).toLocaleString()} G</span></div><small class="lv-pps">BARON POWER PLAY</small>`);
    } else {
      const ups = (g.t < 1185 ? ['grubs', 'herald'] : []).concat(g.t >= 840 ? ['baron'] : []).map(o => [o, tm(o)]).filter(x => x[1]);
      set('.lv-otm.top', ups.map(([o, t]) => `<span class="lv-ot ${t === 'LIVE' ? 'live' : ''}" title="${Sim.OBJ[o]}">${this.ico(Sim.ICON[o])}<b>${t}</b></span>`).join(''));
    }
    { const n = g.side.B.drag.length + g.side.R.drag.length, el2 = Sim.elder(g), t = tm('drag'), ic = el2 ? 'dragon_elder' : g.dragSeq[Math.min(n, 2)][1];
      set('.lv-otm.drag', t ? `<span class="lv-ot ${t === 'LIVE' ? 'live' : ''}" title="${el2 ? '장로 드래곤' : g.dragSeq[Math.min(n, 2)][0] + ' 드래곤'}"><b>${t}</b>${this.ico(ic)}</span>` : ''); }
    // ── 지도 위 오브젝트 · 정글 캠프 ──
    set('.lv-objs', ['drag', 'grubs', 'herald', 'baron'].filter(o => Sim.objUp(g, o)).map(o => {
      const [x, y] = Rift.pos(Sim.PIT[o]), n = g.side.B.drag.length + g.side.R.drag.length;
      const el2 = o === 'drag' && Sim.elder(g), ic = el2 ? 'dragon_elder' : o === 'drag' ? g.dragSeq[Math.min(n, 2)][1] : Sim.ICON[o], nm = el2 ? '장로 드래곤' : o === 'drag' ? `${g.dragSeq[Math.min(n, 2)][0]} 드래곤` : Sim.OBJ[o];
      const ob = g.obj[o], pr = ob.prog || {}, hp = Math.max(0, 1 - Math.max(pr.B || 0, pr.R || 0) / Sim.objNeed(g, o)), who = (pr.B || 0) >= (pr.R || 0) ? 'b' : 'r';
      return `<div class="lv-obj ${o}" style="left:${x}%;top:${y}%" title="${nm}">${this.ico(ic)}<i class="lv-ohp ${hp < 1 ? who : ''}"><b style="width:${(hp * 100).toFixed(0)}%"></b></i>${o === 'grubs' ? `<em class="lv-ogn">${ob.left ?? 3}</em>` : ''}</div>`;
    }).join(''));
    if (g.camps) set('.lv-camps', Object.entries(g.camps).map(([k, c]) => {
      const [x, y] = Rift.pos(k), left = Math.ceil(c.at - g.t), up = left <= 0;
      return `<div class="lv-camp ${c.n} ${up ? 'up' : 'dn'}" style="left:${x}%;top:${y}%" title="${this.CAMP_KO[c.n]}${up ? '' : ` · ${Sim.clock(left)} 뒤`}">${this.campIco(c.n)}${up ? '' : `<em>${left >= 60 ? Sim.clock(left) : left}</em>`}</div>`;
    }).join(''));
    ['B', 'R'].forEach(k => ['top', 'mid', 'bot'].forEach(l => {
      Rift.TOWER[k][l].forEach((n, i) => { const c = el.querySelector(`[data-tw="${k}-${l}-${i}"]`), dn = g.side[k].thp[l][i] <= 0; if (c && c._dn !== dn) { c._dn = dn; c.classList.toggle('down', dn); } });
      const ih = el.querySelector(`[data-ih="${k}-${l}"]`); if (ih) ih.classList.toggle('down', !g.side[k].inhib[l]);
    }));
    ['B', 'R'].forEach(k => g.side[k].ntp.forEach((h, ti) => { const c = el.querySelector(`[data-nt="${k}-${ti}"]`); if (c) c.classList.toggle('down', h <= 0); }));
    // ── 양옆 선수 카드 (얇게): 이름 · 소환사 주문 · 초상화(레벨 · 궁극기 · 부활 시간) · 체력 · 자원 ──
    if (!el.querySelector('.lv-pc')) ['B', 'R'].forEach(k => {
      $('.lv-side.' + k.toLowerCase(), el).innerHTML = g.pl.filter(p => p.side === k).map(p => `
        <div class="lv-pc" data-i="${g.pl.indexOf(p)}">
          <small class="nm"><em>${sh(k)}</em> ${esc(p.name)}</small>
          <div class="row"><div class="ss"></div><div class="pic">${SoloQ.ic(p.c)}<i class="lv"></i><em class="rs"></em><b class="ult" title="궁극기"></b></div></div>
          <div class="bar hp"><i></i><b></b></div><div class="bar mp"><i></i></div>
        </div>`).join('');
    });
    const ultUp = p => p.lvl >= 6 && g.t >= Math.max(p.ultAt || 0, (p.cd2 || {}).R || 0);
    $$('.lv-pc', el).forEach(row => {
      const p = g.pl[row.dataset.i], dd = !!p.dead; if (row._dd !== dd) { row._dd = dd; row.classList.toggle('dead', dd); }
      tx(row.querySelector('.lv'), p.lvl); tx(row.querySelector('.rs'), p.dead ? Math.max(0, Math.ceil(p.dead - g.t)) : '');
      const u = row.querySelector('.ult'), uc = 'ult' + (p.lvl < 6 ? ' no' : ultUp(p) ? ' up' : ''); if (u.className !== uc) u.className = uc;
      const shv = p.sh && p.sh.until > g.t ? p.sh.v : 0, hs = Math.max(1, p.hp + shv);
      sw(row.querySelector('.hp i'), (Math.max(0, p.hp) / hs * 100).toFixed(1) + '%'); sw(row.querySelector('.hp b'), (shv / hs * 100).toFixed(1) + '%');
      const mpb = row.querySelector('.mp'), rs = this.res(g, p), mv = rs ? '' : 'hidden'; if (mpb._v !== mv) { mpb._v = mv; mpb.style.visibility = mv; }
      if (rs) { const cl = 'bar mp ' + rs[1]; if (mpb.className !== cl) mpb.className = cl; sw(mpb.firstChild, Math.round(Math.max(0, Math.min(1, rs[0])) * 100) + '%'); if (mpb.title !== rs[2]) mpb.title = rs[2]; }
      const pic = row.querySelector('.pic img'), src = this.picOf(p); if (pic && pic.getAttribute('src') !== src) { pic.src = src; row.classList.toggle('mega', p.form === 'M'); }
      const ssb = row.querySelector('.ss'); if (p.ss && typeof Spells !== 'undefined') { const sk = p.ss.map(s => s + ':' + Math.max(0, Math.ceil(((p.ssCd || {})[s] || 0) - g.t))).join(','); if (ssb.dataset.k !== sk) { ssb.dataset.k = sk; ssb.innerHTML = p.ss.map(s => { const r = Math.max(0, Math.ceil(((p.ssCd || {})[s] || 0) - g.t)); return `<span class="${r ? 'cd' : ''}" title="${Spells.KO[s]}"><img src="${Spells.icon(s)}" alt="">${r ? `<b>${r}</b>` : ''}</span>`; }).join(''); } }
    });
    // ── 억제기 재생성 타이머: 억제기를 잃은 팀 쪽, 선수 카드 아래 ──
    ['B', 'R'].forEach(k => { const s = g.side[k], ire = s.ire || {}, any = ['top', 'mid', 'bot'].some(l => !s.inhib[l]);
      set('.lv-inh.' + k.toLowerCase(), any ? `<b>INHIBITOR</b>${['top', 'mid', 'bot'].map(l => { const left = !s.inhib[l] && ire[l] ? Math.max(0, ire[l] - g.t) : 0; return `<div class="${left ? 'on' : ''}"><span>${Sim.laneKo(l)}</span><em>${Sim.clock(left)}</em></div>`; }).join('')}` : ''); });
    // ── 킬 피드: 미니맵 위, 최근 사건 몇 개 (경기 시간 25초 동안) ──
    set('.lv-kfeed', g.feed.filter(f => g.t - f.t <= 25).slice(-4).map(f => f.obj
      ? `<div class="lv-kf ${f.side === 'B' ? 'b' : 'r'}">${G.team(g.side[f.side].t, 'xs')}<b>${sh(f.side)}</b>${this.ico(f.icon)}<em>${esc(f.txt || '')}</em></div>`
      : `<div class="lv-kf ${f.killer.side === 'B' ? 'b' : 'r'}">${SoloQ.ic(f.killer.c)}<b>${esc(f.killer.name)}</b>${this.ico('kills', 'sw')}${SoloQ.ic(f.victim.c)}<em>${esc(f.victim.name)}</em></div>`).join(''));
    for (; this.feedSeen < g.feed.length; this.feedSeen++) this.banners.push(g.feed[this.feedSeen]);
    this.banner();
    // ── 아래 띠: 선택 선수(카메라가 보는 선수) 상세 ──
    const z = this.zm || { x: 50, y: 50 }, cf = this.cf, alive = g.pl.filter(p => !p.dead);
    let sel = cf && cf.kind === 'solo' && g.pl[cf.pi];
    if (!sel || sel.dead) sel = (alive.length ? alive : g.pl).slice().sort((a, b) => Sim.dist(a.pos, [z.x, z.y]) - Sim.dist(b.pos, [z.x, z.y]))[0];
    if (sel !== this.selP && (!this.selAt || now - this.selAt > 2500 || !this.selP || this.selP.dead)) { this.selP = sel; this.selAt = now; }
    sel = this.selP;
    const sb = $('.lv-sel', el);
    if (sb && sel) {
      if (sb._p !== sel) { sb._p = sel; sb._h = null;
        sb.innerHTML = `<div class="hd ${sel.side === 'B' ? 'b' : 'r'}"><em>${sh(sel.side)}</em><b>${esc(sel.name)}</b><span>${esc(Sim.cn(sel))}</span></div>
          <div class="mid"><div class="pic">${SoloQ.ic(sel.c)}<i class="lv"></i></div><div class="bars"><div class="bar hp"><i></i><span></span></div><div class="bar mp"><i></i><span></span></div></div></div>
          <div class="sts"></div><div class="sk"></div>`; }
      const cs = typeof CStats !== 'undefined' && CStats.now(sel), mhp = cs ? cs.maxHP : 0, rs = this.res(g, sel);
      tx($('.lv', sb), sel.lvl); sw($('.hp i', sb), (Math.max(0, sel.hp) * 100).toFixed(1) + '%'); tx($('.hp span', sb), mhp ? `${Math.round(Math.max(0, sel.hp) * mhp)} / ${Math.round(mhp)}` : `${Math.round(sel.hp * 100)}%`);
      const mb = $('.mp', sb); if (rs) { const cl = 'bar mp ' + rs[1]; if (mb.className !== cl) mb.className = cl; sw(mb.firstChild, Math.round(Math.max(0, Math.min(1, rs[0])) * 100) + '%'); tx($('span', mb), rs[1] === 'mp' ? `${Math.round(sel.mpCur)} / ${Math.round(sel.mpMax)}` : rs[2]); } else { sw(mb.firstChild, '0%'); tx($('span', mb), ''); }
      set($('.sts', sb), cs ? `<span title="공격력">⚔ ${Math.round(cs.ad)}</span><span title="방어력">🛡 ${Math.round(cs.arm)}</span><span title="공격 속도">» ${cs.as.toFixed(2)}</span><span title="주문력">✦ ${Math.round(cs.ap)}</span><span title="마법 저항력">◈ ${Math.round(cs.mr)}</span><span title="이동 속도">➜ ${Math.round(cs.ms * (sel.msF || 1))}</span>` : '');
      const ch = Champions.byId[sel.c] || {}, kit = g.v3 && typeof Sim3 !== 'undefined' ? Sim3.kit(sel) : [], cd = sel.cd2 || {};
      const sk = ['Q', 'W', 'E', 'R'].map(k => { const kk = kit.find(x => x.key === k), sp = (ch.spells || []).find(x => x.key === k) || {}, ic = (kk && kk.icon) || sp.icon || '', left = Math.max(0, Math.ceil((k === 'R' ? Math.max(cd.R || 0, sel.ultAt || 0) : cd[k] || 0) - g.t)), off = k === 'R' && sel.lvl < 6;
        return `<span class="${off ? 'off' : left ? 'cd' : ''}" title="${esc(sp.name || k)}">${ic ? `<img src="${ic}" alt="">` : ''}<i>${k}</i>${left && !off ? `<b>${left}</b>` : ''}</span>`; }).join('')
        + (sel.ss || []).map(s => { const r = Math.max(0, Math.ceil(((sel.ssCd || {})[s] || 0) - g.t)); return `<span class="ss ${r ? 'cd' : ''}" title="${Spells.KO[s]}"><img src="${Spells.icon(s)}" alt="">${r ? `<b>${r}</b>` : ''}</span>`; }).join('');
      set($('.sk', sb), sk);
    }
    // ── 선수 캠: 지금 보는 라인의 맞상대 둘 (선수 사진, 없으면 이니셜) ──
    ['B', 'R'].forEach(k => {
      const p = sel && g.pl.find(q => q.side === k && q.role === sel.role); const cam = $('.lv-pcam.' + k.toLowerCase(), el); if (!cam || !p) return;
      if (cam._p === p) return; cam._p = p;
      const ini = `<div class="lv-cam-empty">${esc((p.name || '?')[0])}</div>`;
      cam.innerHTML = `${p.p.photo ? `<img src="${p.p.photo}" alt="" referrerpolicy="no-referrer" onerror="this.outerHTML='${ini.replace(/"/g, '&quot;')}'">` : ini}<b>${esc(p.name.toUpperCase())}</b><small>${G.pos(p.role)}${esc(Sim.cn(p))}</small>`;
    });
    // ── 가운데 정보 카드: 점수표(10명) → 이야깃거리 → 골드 흐름을 12초씩 번갈아 ──
    if (!this.cardAt || now - this.cardAt > 12000) { this.cardAt = now; this.cardN = ((this.cardN ?? -1) + 1) % 3; this.story = this.cardN === 1 ? this.pickStory(g) : null; if (this.cardN === 1 && !this.story) this.cardN = 2; }
    const card = $('.lv-card', el);
    if (card) {
      const mode = this.cardN === 0 ? 'board' : this.cardN === 1 ? 'story' : 'graph'; if (card._m !== mode) { card._m = mode; card.className = 'lv-card ' + mode; card._h = null; }
      if (mode === 'board') set(card, this.boardHTML(g));
      else if (mode === 'story') {
        // 선수가 주인공인 이야기(노데스 · 딜량 · 연승)는 선수 사진, 챔피언 이야기(상성 · 드래곤)는 챔피언 그림. 사진이 없거나 안 뜨면 챔피언 그림으로
        const s = this.story, sp = `assets/champions/splash/${s.c}.webp`, ph = s.pp && s.pp.p && s.pp.p.photo;
        const art = ph ? `<img class="ph" src="${ph}" alt="" referrerpolicy="no-referrer" onerror="this.className='sp';this.onerror=null;this.src='${sp}'">` : `<img class="sp" src="${sp}" alt="">`;
        set(card, `<div class="lv-story ${s.side || ''}"><div class="art">${art}</div><div class="tx"><em>${esc(s.tag)}</em><b>${esc(s.main)}</b>${s.rec ? `<strong class="rec">${s.rec[0]}<small>승</small> ${s.rec[1]}<small>패</small></strong>` : ''}${s.sub ? `<span>${esc(s.sub)}</span>` : ''}</div></div>`); }
      else if (g.t % 10 === 0 || !card._h || g.over) {
        const lh = (g._lh ||= []); if (!lh.length || g.t - lh[lh.length - 1][0] >= 20 || g.over) { if (!lh.length || lh[lh.length - 1][0] !== g.t) lh.push([g.t, Sim.lead(g, 'B')]); }
        const T = Math.max(1500, g.t), M = Math.max(3000, ...lh.map(x => Math.abs(x[1]))), px = t => (t / T * 100).toFixed(1), py = v => (20 - v / M * 18).toFixed(1);
        const pts = lh.map(([t, v]) => `${px(t)},${py(v)}`).join(' '), area = `0,20 ${pts} ${px(lh[lh.length - 1][0])},20`, lead = Sim.lead(g, 'B');
        const dots = g.ev.filter(e => /drag|baron|elder/.test(e.kind) || /드래곤|바론/.test(e.txt)).map(e => `<circle cx="${px(e.t)}" cy="${e.side === 'B' ? 3 : 37}" r="1.6" class="${e.side === 'B' ? 'b' : 'r'}"></circle>`).join('');
        set(card, `<div class="lv-graph"><div class="lv-graph-h"><span>골드 차이</span><b class="${lead >= 0 ? 'b' : 'r'}">${lead >= 0 ? sh('B') : sh('R')} +${(Math.abs(lead) / 1000).toFixed(1)}K</b></div><svg viewBox="0 0 100 40" preserveAspectRatio="none"><line x1="0" y1="20" x2="100" y2="20" class="mid"/><clipPath id="lvgB"><rect x="0" y="0" width="100" height="20"/></clipPath><clipPath id="lvgR"><rect x="0" y="20" width="100" height="20"/></clipPath><polygon points="${area}" class="ab" clip-path="url(#lvgB)"/><polygon points="${area}" class="ar" clip-path="url(#lvgR)"/><polyline points="${pts}" class="ln"/>${dots}</svg></div>`);
      }
    }
    // 골드 흐름 기록은 카드가 안 보일 때도 쌓는다
    { const lh = (g._lh ||= []); if (!lh.length || g.t - lh[lh.length - 1][0] >= 20) lh.push([g.t, Sim.lead(g, 'B')]); }
    set('.lv-evs', g.ev.slice(-7).reverse().map(e => `<div class="lv-ev ${e.side === 'B' ? 'b' : 'r'}"><span>${Sim.clock(e.t)}</span>${this.ico(e.icon)}<b>${sh(e.side)}</b> ${esc(e.txt)}</div>`).join('') || '<p class="cr-dim">오브젝트·포탑 기록</p>');
    const comm = $('.lv-comm', el);
    if (comm.dataset.n != g.comm.length) {
      comm.dataset.n = g.comm.length;
      comm.innerHTML = g.comm.slice(-30).map(c => `<div class="lv-line ${c.who}"><span>${Sim.clock(c.t)}</span><b>${esc(c.by || Sim.voice(g, c.who))}</b><p>${esc(c.text)}</p></div>`).join('');
      comm.scrollTop = comm.scrollHeight;
    }
  },
  // 정보 카드 이야깃거리: 경기에서 실제로 일어난 일 중 하나 (연승 · 노데스 · 딜량 1위 · 드래곤 경쟁 · 상성)
  pickStory(g) {
    const out = [], T = (Sim.tone && g.tone) || {}, m = Sim.min(g), sh = k => g.side[k].t.short;
    ['B', 'R'].forEach(k => { if ((T.streak || {})[k] >= 3) { const p = g.pl.filter(q => q.side === k).sort((a, b) => b.gold - a.gold)[0]; out.push({ c: p.c, pp: p, side: k.toLowerCase(), tag: '연승', main: `${sh(k)} ${T.streak[k]}연승 중`, sub: `${T.ev || '이번 대회'} 연승 기록` }); } });
    g.pl.filter(p => p.k >= 3 && p.d === 0).forEach(p => out.push({ c: p.c, pp: p, side: p.side.toLowerCase(), tag: '노데스', main: p.name, sub: `${Sim.cn(p)} · ${p.k}킬 ${p.a}어시스트 0데스` }));
    if (m >= 10) { const p = g.pl.slice().sort((a, b) => (b.dmg || 0) - (a.dmg || 0))[0]; if (p && p.dmg > 3000) out.push({ c: p.c, pp: p, side: p.side.toLowerCase(), tag: '딜량 1위', main: p.name, sub: `${Sim.cn(p)} · 챔피언 피해 ${(p.dmg / 1000).toFixed(1)}K` }); }
    { const a = g.side.B.drag.length, b = g.side.R.drag.length; if (a + b >= 2 && a !== b) { const k = a > b ? 'B' : 'R', p = g.pl.find(q => q.side === k && q.role === 'JGL'); out.push({ c: p.c, side: k.toLowerCase(), tag: '드래곤', main: `${sh('B')} ${a} : ${b} ${sh('R')}`, sub: `${sh(k)}, 영혼까지 ${Math.max(0, 4 - Math.max(a, b))}마리` }); } }
    if (m < 14) g.pl.filter(p => p.side === 'B' && p.mu && p.mu.g >= 5 && Math.abs(p.mu.wr - .5) >= .06).forEach(p => { const o = g.pl.find(q => q.side === 'R' && q.role === p.role), fav = p.mu.wr > .5 ? p : o, wr = Math.round((fav === p ? p.mu.wr : 1 - p.mu.wr) * 100); out.push({ c: fav.c, side: fav.side.toLowerCase(), tag: `${G.ROLE_KO[p.role]} 상성`, main: `${Sim.cn(fav)} vs ${Sim.cn(fav === p ? o : p)}`, rec: [Math.round(p.mu.g * wr / 100), p.mu.g - Math.round(p.mu.g * wr / 100)], sub: `프로 경기 상대 전적 · 승률 ${wr}%` }); });
    // 선수의 이 챔피언 전적 (2024년 이후 프로 경기 + 커리어에서 쌓인 판). 아주 잘하거나 유난히 못한 챔피언만, 많아야 둘
    g.pl.map(p => { const e = typeof Mastery !== 'undefined' && p.p && Mastery.pool(p.p.id).find(x => x.c === p.c); if (!e || e.g < 5) return null; const wr = e.w / e.g; return wr >= .75 || wr <= .3 ? { p, e, x: Math.abs(wr - .5) * Math.sqrt(e.g) } : null; })
      .filter(Boolean).sort((a, b) => b.x - a.x).slice(0, 2)
      .forEach(({ p, e }) => out.push({ c: p.c, pp: p, side: p.side.toLowerCase(), tag: '챔피언 전적', main: `${p.name} · ${Sim.cn(p)}`, rec: [e.w, e.g - e.w], sub: `프로 경기 ${e.g}판 · 승률 ${Math.round(e.w / e.g * 100)}%` }));
    if (!out.length) return null;
    const fresh = out.filter(s => s.main !== this._lastStory), s = (fresh.length ? fresh : out)[Math.floor(Math.random() * (fresh.length || out.length))]; this._lastStory = s.main; return s;
  },
  // 가운데 알림: 처치 · 오브젝트를 하나씩 1.6초 (한꺼번에 많이 밀리면 최근 것만)
  banner() {
    if (this.bannerOn || !this.el) return;
    const box = this.el.querySelector('.lv-feed'); if (!box) return;
    if (this.banners.length > 3) this.banners = this.banners.slice(-2);
    const f = this.banners.shift(); if (!f) { box.innerHTML = ''; return; }
    const g = this.g; this.bannerOn = true;
    box.innerHTML = f.obj
      ? `<div class="lv-kill obj ${f.side === 'B' ? 'b' : 'r'}">${G.team(g.side[f.side].t, 'sm')}<span><b>${UI.esc(g.side[f.side].t.short)}</b> ${UI.esc(f.txt)}</span>${this.ico(f.icon, 'lg')}</div>`
      : `<div class="lv-kill ${f.killer.side === 'B' ? 'b' : 'r'}">${SoloQ.ic(f.killer.c)}<span><b>${UI.esc(g.side[f.killer.side].t.short)} ${UI.esc(f.killer.name)}</b> ${f.first ? '퍼스트 블러드!' : '처치'} <b>${UI.esc(g.side[f.victim.side].t.short)} ${UI.esc(f.victim.name)}</b></span>${SoloQ.ic(f.victim.c)}</div>`;
    setTimeout(() => { this.bannerOn = false; this.banner(); }, 1600);
  },
  finish() {
    const g = this.g, w = g.side[g.over.win], el = this.el, S = g.S;
    if (!el || !document.body.contains(el) || !el.querySelector('.lv-over')) return;
    const game = S.series.games.find(x => x.game === S.game); if (game && !game.result) game.result = Season.gameResult(g);
    const plan = (App.state.plans || {})[S.series.key]; if (plan) plan.series = S.series;
    const my = App.state.teamId, sc = this.score(S), over = Season.seriesOver(S.series), set2 = (q, h) => { const n = $(q, el); if (n) n.innerHTML = h; };
    if (over && S.official) { if (typeof Act !== 'undefined') Act._direct = 1; try { Season.recordSeries(S.series.key, S.series); } finally { if (typeof Act !== 'undefined') Act._direct = 0; } }
    if (S.us && g.over.win === S.us && !g.skipped && typeof Music !== 'undefined') Music.victory(over && !S.scrim ? 'match' : 'set');   /* 결과로 건너뛴 경기는 승리 음악 없음 */   // 승리 음악 (세트 · 매치)
    if (over && S.scrim) Scrim.finish(S.scrim, S.series);
    // 시리즈가 안 끝났으면 라커룸을 바로 준비해 둔다 (새로고침해도 라커룸으로 이어진다)
    if (!over) Locker.prepare(S, g);
    // 세트마다 진행을 바로 남긴다: 시리즈 중간에 페이지가 다시 읽혀도 '이어하기'로 라커룸부터 이어진다 (스크림 끝은 Scrim.finish가 저장)
    if (!(over && S.scrim)) try { SaveSystem.keep(true); } catch (e) { console.warn('[live] 저장', e); }
    // 상단 매치 스코어 갱신
    set2('.lv-sp.b', this.pips(sc.B, sc.need, 'b')); set2('.lv-sp.r', this.pips(sc.R, sc.need, 'r'));
    const mine = w.t.id === my, us = S.teams.B === my ? 'B' : 'R', them = us === 'B' ? 'R' : 'B';
    $('.lv-over', el).innerHTML = `<div class="lv-res ${mine ? 'win' : 'lose'}"><small>${Sim.clock(g.t)}${S.series.bo > 1 ? ` · ${S.game}${S.series.fixed ? '판' : '세트'}` : ''}</small><b>${mine ? 'VICTORY' : 'DEFEAT'}</b><span>${G.team(w.t, 'sm')} ${UI.esc(w.t.name)} 승리 · 킬 ${g.side.B.kills} : ${g.side.R.kills}</span>
      ${S.series.fixed ? `<span class="lv-series">스크림 ${S.game}/${S.series.fixed}판 · ${UI.esc(g.side[us].t.short)} ${sc[us]}승 ${sc[them]}패${over ? ` · 스크림 종료 — ${sc[us] > sc[them] ? '우세' : sc[us] < sc[them] ? '열세' : '동률'}` : ''}</span>` : S.series.bo > 1 ? `<span class="lv-series">매치 스코어 ${UI.esc(g.side[us].t.short)} ${sc[us]} : ${sc[them]} ${UI.esc(g.side[them].t.short)}${over ? ' · 경기 종료' : ''}</span>` : ''}
      <div class="lv-mvp">${SoloQ.ic(g.over.mvp.c)}<div><small>POG</small><b>${UI.esc(g.over.mvp.name)}</b><span>${g.over.mvp.k}/${g.over.mvp.d}/${g.over.mvp.a}</span></div></div>
      <div class="lv-res-btn">${!over ? `<button class="btn-primary lv-next">라커룸으로 → <small class="lv-cd"></small></button>` : `<button class="btn-primary lv-back">${S.official || S.scrim ? '계속' : '닫기'}</button>`}${!over ? '<button class="btn-ghost lv-stay">결과 더 보기</button>' : ''}</div></div>`;
    clearInterval(this._cd);
    // 다음 세트 전에 라커룸 회의 (진영 선택 · 밴 방향 · 선수에게 한마디)
    const next = () => { clearInterval(this._cd); Router.go('match-locker'); };
    const bk = $('.lv-back', el);
    if (bk) bk.onclick = () => { if (S.official || S.scrim) App.state.draft = null; Router.go(S.official ? 'portal-overview' : S.scrim ? 'training-scrims' : 'match-draft'); };
    const nx = $('.lv-next', el);
    if (nx) {
      nx.onclick = next;
      // FM처럼 잠시 뒤 다음 세트 밴픽으로 자동으로 넘어간다 (결과 더 보기를 누르면 멈춘다)
      let left = 8; const cd = $('.lv-cd', el); cd.textContent = `(${left})`;
      this._cd = setInterval(() => { if (!document.body.contains(nx)) { clearInterval(this._cd); return; } left--; cd.textContent = `(${left})`; if (left <= 0) next(); }, 1000);
      $('.lv-stay', el).onclick = e => { clearInterval(this._cd); cd.textContent = ''; e.target.remove(); };
    }
  },
  empty(el) {
    const S = App.state.draft, ready = S && S.phase === 'ready' && !(S.series.games.find(x => x.game === S.game) || {}).result;
    el.innerHTML = `<div class="cr-page">${Career.head('경기 관전', '밴픽과 전술을 확정하면 경기를 옵저버 화면으로 볼 수 있습니다.')}
      <div class="card fx-empty"><b>${ready ? `${UI.esc(Draft.side(S, 'B').short)} vs ${UI.esc(Draft.side(S, 'R').short)} ${S.game}세트 준비 완료` : '관전할 경기가 없습니다'}</b><span>${ready ? '밴픽과 전술이 확정돼 있습니다.' : '경기날에는 계속 버튼이 경기로 바뀝니다. 연습으로 한 판 보려면 아래 버튼을 누르세요.'}</span>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:12px;flex-wrap:wrap">${ready ? '<button class="btn-primary lv-go">경기 시작</button>' : ''}<button class="${ready ? 'btn-ghost' : 'btn-primary'} lv-quick">빠른 연습 경기 (양 팀 코치 밴픽)</button></div></div></div>`;
    const go = $('.lv-go', el); if (go) go.onclick = () => { this.g = Sim.create(S, S.game); this.speed = this.prefSpeed(); this.feedSeen = 0; this.render(el); };
    $('.lv-quick', el).onclick = () => {
      const my = Roster.team(), nm = Schedule.next(my.id, Clock.today()), opp = (nm && Schedule.opponent(nm, my.id)) || App.db.teams.find(t => t.league === my.league && t.id !== my.id);
      Draft.start({ opp: opp.id, side: 'B', mode: 'delegate', bo: 1 });
      const D = Draft.st(); while (!D.done) Draft.aiAct(D); Draft.confirm(D);
      this.g = Sim.create(D, D.game); this.speed = this.prefSpeed(); this.feedSeen = 0; this.render(el);
    };
  },
};

Views['match-live'] = el => Live.render(el);
// 중계 화면을 떠나면 그림판 참조와 안개용 보조 그림판(중계 화면 크기만큼 메모리)을 놓아준다. 경기 상태(Live.g)는 그대로 — 다시 들어오면 새로 만든다 (2.0.4)
if (typeof Router !== 'undefined' && Router.onRoute) Router.onRoute(r => { if (r === 'match-live') return; Live.ctx = null; if (Live.fog) { Live.fog.width = Live.fog.height = 0; Live.fog = null; } });
