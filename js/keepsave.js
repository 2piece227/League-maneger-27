// 중요한 순간마다 이어하기 사본 저장 (2.0.4): 강제 새로고침(휴대폰 메모리 부족 등)이 와도 방금 한 일이 남게
//   평소 저장(20초마다 · 화면이 가려질 때 — js/save.js)은 그대로 두고, 아래 순간이 끝나면 바로 한 번 더 남긴다 (SaveSystem.keep(true))
//   · 날짜 진행이 끝났을 때(멈춘 날까지)   · 경기(세트) 시작   · 코치에게 맡긴 경기 결과   · 선수 영입 · 재계약 확정   · 바이아웃 · 이적 완료
//   경기(세트마다) · 스크림 끝은 js/live.js · js/scrim.js가 이미 저장한다. 판타지는 keep이 하나뿐인 저장 칸에 바로 쓴다
(() => {
  const keep = () => setTimeout(() => { try { SaveSystem.keep(true); } catch (e) { console.warn('[keep]', e); } }, 0);   // 감싼 처리 · 뒤따르는 기록이 다 끝난 뒤
  const after = (o, name) => {
    if (!o || typeof o[name] !== 'function') return;
    const f = o[name];
    o[name] = function (...a) { const r = f.apply(this, a); if (r && typeof r.then === 'function') r.then(keep, () => {}); else keep(); return r; };
  };
  if (typeof Engine !== 'undefined') after(Engine, 'continue');
  if (typeof Season !== 'undefined') after(Season, 'delegateAsync');
  if (typeof Neg !== 'undefined') after(Neg, 'finish');
  if (typeof Transfer !== 'undefined') { after(Transfer, 'complete'); after(Transfer, 'sell'); }
  if (typeof Live !== 'undefined') after(Live, 'start');   // 경기(세트) 시작: 밴픽 · 전술 확정 상태를 남긴다
})();

// 경기를 보던 중 강제 새로고침되면 (2.0.4): 보던 세트를 처음부터 다시 시작하지 않고, 보던 시각까지 빠르게 계산해 그 자리부터 이어서 보여 준다
//   경기 계산은 밴픽 · 전술이 같으면 언제나 같은 결과라(시드가 밴픽 id), 같은 경기를 그 시각까지 다시 돌리면 같은 장면이 된다
//   보던 시각은 이 탭(sessionStorage)에만 1초마다 남긴다. 세트가 끝나면 지운다 (세트 결과는 js/live.js가 저장)
//   경기 중 직접 바꾼 지시가 있으면 그 이후 장면은 조금 달라질 수 있다 (지시는 다시 적용되지 않음)
(() => {
  if (typeof Live === 'undefined') return;
  const KEY = 'lm27.liveT';
  const get = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  const put = v => { try { v ? sessionStorage.setItem(KEY, JSON.stringify(v)) : sessionStorage.removeItem(KEY); } catch (e) {} };
  const adv0 = Live.advance;
  Live.advance = function (dt) {
    const r = adv0.call(this, dt), g = this.g, S = g && g.S;
    if (S && S.id) { if (g.over) { if (this._ltK) { put(null); this._ltK = null; } } else if (!this._ltA || performance.now() - this._ltA > 1000) { this._ltA = performance.now(); this._ltK = S.id; put({ id: S.id, game: S.game, t: g.t }); } }
    return r;
  };
  const render0 = Live.render;
  Live.render = function (el) {
    const S = App.state.draft, L = get();
    if (!this.g && S && L && L.id === S.id && L.game === S.game && L.t > 0 && !(S.series && (S.series.games || []).find(x => x.game === S.game && x.result))) {
      try {
        Draft.useTac(S); const g = Sim.create(S, S.game); let n = 0;
        while (!g.over && g.t < L.t && n++ < 4000) Sim.step(g);
        if (!g.over) { this.g = g; this.speed = this.prefSpeed(); this.feedSeen = 0; this.banners = []; UI.toast('보던 경기를 이어서 보여 줍니다', 2600); }
        else put(null);
      } catch (e) { console.warn('[live] 이어 보기', e); this.g = null; put(null); }
    }
    return render0.call(this, el);
  };
})();
