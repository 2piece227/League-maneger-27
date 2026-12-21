// 기록 없는 선수(생성 유스 · 기록 없는 2군)의 챔피언 폭 (0.3.2)
//  예전 문제 (베타 제보: Olno 탑 스몰더 · 마오카이 · 워윅, Judo 미드 코그모 · 브랜드):
//   · 그 포지션이 '가능한' 챔피언 60여 개에서 무작위 6개 → 프로가 거의 안 쓰는 챔피언도 같은 확률
//   · 6개가 같은 비중이라 주력이 없고 폭이 넓어지지 않았다
//   · 예전 간이 경기 버그(포지션 무관 챔피언)로 쌓인 엉뚱한 기록이 남아 있었다
//  이제: 실제 프로 기록(포지션별 판수)이 많은 챔피언일수록 잘 뽑히고, 8개 중 주력 2~3개 비중이 크다.
//   예전 세이브는 한 번, 포지션에 안 맞거나 그 포지션에서 거의 안 쓰는 챔피언 기록을 새 주력 챔피언으로 옮긴다 (감독이 연습시킨 챔피언은 그대로)
(() => {
  if (typeof Mastery === 'undefined') return;
  const W = [10, 8, 6, 4, 3, 2, 2, 1];
  let freq = null;
  // 포지션별 실제 프로 판수 (data/champion-pools.json의 실제 선수 기록을 그 선수 포지션으로 모은다)
  const roleFreq = () => {
    if (freq || !Mastery.base || !App.db) return freq;
    const F = {}; G.ROLES.forEach(r => { F[r] = {}; });
    for (const [pid, list] of Object.entries(Mastery.base)) {
      const h = Player.find(pid), r = h && h.p.role; if (!F[r]) continue;
      list.forEach(e => { if (Draft.fits(e.c, r)) F[r][e.c] = (F[r][e.c] || 0) + (e.g || 0); });
    }
    if (!Object.values(F).some(x => Object.keys(x).length > 10)) return null;   // 아직 선수 데이터가 덜 읽혔다
    freq = F; return F;
  };
  const noRecord = p => !(Mastery.base && Mastery.base[p.id] && Mastery.base[p.id].length);
  // 기록 없는 선수의 기본 챔피언 8개 (선수마다 고정)
  // 같은 선수 · 포지션이면 결과가 늘 같다 (선수 id 고정 난수 + 한 번 읽은 빈도표) → 기억해 둔다. 빈도표가 바뀌면 비운다
  let seedF = null, seedC = new Map();
  const seed = p => {
    const F = roleFreq(), f = F && F[p.role]; if (!f) return null;
    if (seedF !== F) { seedF = F; seedC = new Map(); }
    const sk = p.id + '|' + p.role; if (seedC.has(sk)) return seedC.get(sk);
    const res = seed1(p, f); seedC.set(sk, res); return res;
  };
  const seed1 = (p, f) => {
    const cand = Object.entries(f).filter(([c]) => Champions.byId[c]).map(([c, n]) => [c, Math.pow(n, .8)]), out = [];
    for (let i = 0; out.length < 8 && cand.length && i < 60; i++) {
      const tot = cand.reduce((a, x) => a + x[1], 0); let v = G.rand(p.id, 'gp' + i) * tot, k = 0;
      for (; k < cand.length - 1; k++) { v -= cand[k][1]; if (v <= 0) break; }
      out.push(cand[k][0]); cand.splice(k, 1);
    }
    return out.map((c, i) => [c, W[i] || 1]);
  };
  const practiced = pid => { const S = typeof SoloQ !== 'undefined' ? SoloQ : null; if (!S) return new Set(); return new Set([...((S.practiceLog && S.practiceLog()[pid]) || []), ...(S.practice && S.practice()[pid] ? [S.practice()[pid]] : [])].map(x => x.c)); };

  const mains0 = Mastery.mains.bind(Mastery);
  Mastery.mains = function (p) {
    if (!p || !noRecord(p)) return mains0(p);
    const S = seed(p); if (!S) return mains0(p);
    const pr = practiced(p.id), w = new Map(S);
    this.pool(p.id).forEach(e => { if (!Draft.fits(e.c, p.role) && !pr.has(e.c)) return; w.set(e.c, (w.get(e.c) || 0) + (e.g || 0) + (e.solo || 0) * .05); });
    return [...w.entries()];
  };

  // 기록 없는 선수의 기본 숙련도 (2.0.1, 디스코드 제보: 가상 선수 숙련도가 아예 0)
  //  아카데미 · 솔랭에서 쌓았을 경험을 기본 챔피언 8개에 나눠 준다 (나이 · OVR이 높을수록 조금 더).
  //  원본(base)은 그대로 두고 합칠 때만 끼워 넣는다 → noRecord · 예전 세이브 정리 판단은 그대로.
  const synC = new Map();
  const synth = () => {
    if (!App.db || !roleFreq()) return null;
    const out = {};
    Player.all().forEach(({ p }) => {
      if (!p || !G.ROLES.includes(p.role) || !noRecord(p)) return;
      const S = seed(p); if (!S) return;
      const age = p.age || 19, ovr = p.ovr || 60, tot = Math.max(10, Math.min(45, Math.round(14 + (age - 17) * 4 + (ovr - 60) * .4)));
      const k = p.id + '|' + p.role + '|' + tot; let L = synC.get(k);
      if (!L) {
        const sw = S.reduce((a, x) => a + x[1], 0);
        L = S.map(([c, w]) => { const g = Math.max(1, Math.round(tot * w / sw)), wn = Math.round(g * (.45 + G.rand(p.id, 'sw' + c) * .1)); return { c, g, w: wn, k: g * 3, d: g * 3, a: g * 6, est: true }; });
        synC.set(k, L);
      }
      out[p.id] = L;
    });
    return out;
  };
  const merge0 = Mastery.merge.bind(Mastery);
  Mastery.merge = function () {
    const b = this.base; let syn = null;
    try { syn = synth(); } catch (e) { console.warn('[mxSyn]', e); }
    this._synMiss = null;
    if (syn) this.base = Object.assign({}, b, syn);
    try { merge0(); } finally { this.base = b; }
  };
  // 합친 뒤에 새로 생긴 선수(유스 생성 등) · 선수 데이터가 늦게 읽힌 경우: 한 번 다시 합친다
  const pool0 = Mastery.pool.bind(Mastery);
  Mastery.pool = function (pid) {
    const L = pool0(pid); if (L.length || !pid || /^fz-/.test(pid) || !this.base) return L;
    const miss = (this._synMiss ||= new Set()); if (miss.has(pid)) return L;
    miss.add(pid);
    const h = Player.find(pid); if (!h || !G.ROLES.includes(h.p.role) || !noRecord(h.p) || !seed(h.p)) return L;
    this.merge(); this.recalc(); (this._synMiss ||= new Set()).add(pid);
    return pool0(pid);
  };

  // 예전 세이브 정리 (한 번): 포지션에 안 맞거나(감독 연습 제외) 기록 없는 선수의 비주류 챔피언 기록 → 새 주력 챔피언으로
  const fix = () => {
    if (App.state.mxFix1 || !App.state.teamId || !App.db || !Mastery.base) return false;
    const F = roleFreq(); if (!F) return false;
    App.state.mxFix1 = true;
    const X = Mastery.extra();
    for (const [pid, cs] of Object.entries(X)) {
      const h = Player.find(pid); if (!h || !F[h.p.role] || h.p.role === 'COACH') continue;
      const p = h.p, nr = noRecord(p), pr = practiced(pid), base = new Set(((Mastery.base || {})[pid] || []).map(e => e.c));
      const top = new Set(Object.entries(F[p.role]).sort((a, b) => b[1] - a[1]).slice(0, 30).map(x => x[0]));
      const S = nr ? seed(p) : (mains0(p).filter(([c]) => Draft.fits(c, p.role)).sort((a, b) => b[1] - a[1]).slice(0, 5));
      if (!S || !S.length) continue;
      const tot = S.reduce((a, x) => a + x[1], 0);
      for (const [c, x] of Object.entries(cs)) {
        if (pr.has(c) || base.has(c)) continue;
        const bad = !Draft.fits(c, p.role) || (nr && !top.has(c)); if (!bad) continue;
        S.forEach(([c2, w]) => { const y = Mastery.slot(pid, c2); y.s += x.s * w / tot; });
        const y = Mastery.slot(pid, S[0][0]); y.g += x.g; y.w += x.w; y.k += x.k; y.d += x.d; y.a += x.a;
        delete cs[c];
      }
    }
    return true;
  };
  const run = () => { try { if (fix()) { Mastery.merge(); Mastery.recalc(); } } catch (e) { console.warn('[mxFix]', e); } };
  const load0 = Mastery.load.bind(Mastery);
  Mastery.load = function () { return load0().then(r => { run(); return r; }); };
  const refresh0 = Mastery.refresh.bind(Mastery);
  Mastery.refresh = function () { if (!App.state.mxFix1 && this.base) { this.dirty = true; run(); } return refresh0(); };
  Engine.on(() => { if (!App.state.mxFix1 && Mastery.base) run(); });
})();
