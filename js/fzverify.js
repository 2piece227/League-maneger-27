// 판타지 서버 검증 (2.0.4) — supabase/migrations/20261223000000_fz_verify.sql · 기준 데이터 20261223000001_fz_seed.sql
//   경기 · 대회 · 스크림 보상: 서버가 일정(경기 자리 · 대회) · 리그 · 횟수를 확인하고 금액을 정한다
//   카드: 얻을 때마다 서버에 기록 (서버가 '받을 수 있는 카드 수'와 카드 목록으로 확인). 판매 · 교환 · 강화는 서버 기록의 카드로만
//   강화: 성공 확률 · 결과 · 재료 · 보호권을 서버가 정한다
//   서버에 검증 SQL이 없으면(지갑만 있으면) 예전 방식(js/wallet.js · js/fzsrv.js)으로
const FzVer = {
  ok: false,   // 서버에 검증 SQL이 있음 (fz_state2가 응답)
  on() { return this.ok && typeof FzSrv !== 'undefined' && FzSrv.on(); },
  kind(o) { return o.mat ? 'mat' : o.staff ? 'staff' : o.icon ? 'icon' : o.rs ? 'rs' : 'live'; },
  // 받기 (뒤에서 순서대로 보낸다 — js/wallet.js 대기열)
  rpc(fn, args, coins = 0) {
    const F = Wallet.F(); if (!F) return;
    if (coins) F.coins = (F.coins || 0) + coins;
    Wallet.q(F).push({ fn, args, a: coins });
    clearTimeout(Wallet._t); Wallet._t = setTimeout(() => Wallet.flush(), 300);
  },
  match(mid, won, amt) { if (this.on()) this.rpc('fz_match_reward', { p_mid: mid, p_won: !!won }, amt); else Wallet.gain(amt, 'match', mid); },
  prize(ev, place, n, coins, prot) {
    if (!this.on()) { Wallet.gain(coins, 'prize', ev); if (prot) FzSrv.prot('prize', prot, ev); return; }
    const F = Wallet.F(); if (F && prot) F.prot = (F.prot || 0) + prot;   // 화면은 바로 (서버 답으로 다시 맞춘다)
    this.rpc('fz_prize', { p_ev: ev, p_place: place, p_n: n }, coins);
  },
  scrim(id, w, l, coins) { if (this.on()) this.rpc('fz_scrim', { p_id: id, p_w: w, p_l: l }, coins); else Wallet.gain(coins, 'scrim', id); },
  card(o) { if (this.on() && Wallet.F()) this.rpc('fz_cards_add', { p_cards: [{ u: o.uid, id: o.id, k: this.kind(o) }] }, 0); },
  // 판매: 서버가 확인하고 판매가를 정한 뒤 done(받은 코인)
  async sell(cards, done) {
    const F = Wallet.F();
    try {
      await Wallet.flush(true);   // 방금 얻은 카드 기록이 먼저 가게
      const d = await FzSrv.call('fz_sell', { p_cuids: cards.map(c => c.uid) });
      if (d && d.coins != null) Wallet.show(F, +d.coins);
      if (!d || !d.ok) { UI.toast(d && d.msg ? d.msg : '팔 수 없습니다', 3500); return; }
      cards.forEach(c => { try { typeof Act !== 'undefined' && Act.gain('sell', 0, `${c.name} 카드 판매`); } catch (x) {} });
      done(d.add);
    } catch (e) { UI.toast(FzSrv.bad(e), 3500); }
  },
  // 강화: 서버 결과 { success, keep, lv, prot, chance }
  async up(c, sel, guard) {
    try {
      await Wallet.flush(true);
      const F = Wallet.F();
      const d = await FzSrv.call('fz_up', { p_cuid: c.uid, p_mats: sel, p_guard: !!guard, p_staff: (F.staff || []).slice(0, 3) });
      if (!d || !d.ok) { UI.toast(d && d.msg ? d.msg : '강화할 수 없습니다', 3500); return null; }
      return d;
    } catch (e) { UI.toast(FzSrv.bad(e), 3500); return null; }
  },
  // 서버 → 화면: 서버 기록의 강화 단계
  apply(S) {
    const F = Wallet.F(); if (!F || !S || !S.cards) return;
    F.cards.forEach(c => { const k = S.cards[c.uid]; if (k) { if (k.lv) c.lv = k.lv; else delete c.lv; } });
  },
  // 처음: 세이브 카드 옮기기 · 리그 정하기
  async setup(S) {
    const F = Wallet.F(); if (!F) return;
    if (!S.league) { const t = App.db && App.db.teams.find(x => x.id === F.team); if (t && t.league) await FzSrv.call('fz_league', { p_league: t.league }); }
    if (!S.cardsIn) await FzSrv.call('fz_cards_migrate', { p_cards: (F.cards || []).map(c => ({ u: c.uid, id: c.id, k: this.kind(c), o: c.ovr, lv: c.lv || 0 })) });
  },
};

(() => {
  if (typeof Wallet === 'undefined' || typeof FzSrv === 'undefined') return;
  // 대기열: 함수 요청(fn)도 보낸다
  const f0 = Wallet.flush;
  Wallet.flush = function (wait) {
    if (this._busy) return this._busy;
    const F = this.F(); if (!this.live() || !F) return Promise.resolve();
    if (!this.q(F).some(x => x.fn)) return f0.call(this, wait);
    this._busy = (async () => {
      try {
        await Cloud.ensure();
        const Q = this.q(F); let rej = false;
        while (Q.length) {
          const x = Q[0];
          const d = x.fn ? await Cloud.call(x.fn, x.args) : await Cloud.call('fz_coin', { p_reason: x.r, p_amount: x.a, p_ref: x.ref });
          Q.shift();
          if (d && d.ok === false) rej = true;   // 서버가 거절 (의심 기록) — 화면을 서버 값으로 다시
          if (d && Number.isFinite(d.coins)) this.show(F, d.coins);
          if (x.fn === 'fz_prize' && d && d.protBal != null) F.prot = +d.protBal;
        }
        if (rej) setTimeout(() => this.sync(), 0);
      } catch (e) { if (this.missing(e)) { this.off = true; F._wq = []; } }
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
    } catch (e) { if (Wallet.missing(e)) { FzVer.ok = false; return s0.call(this); } }
  };
  // 교환: 서버 기록의 카드로
  const t0 = FzSrv.trade;
  FzSrv.trade = async function (c, how, after) {
    if (!FzVer.on()) return t0.call(this, c, how, after);
    const F = this.F(); if (!F) return;
    try {
      await Wallet.flush(true);
      const d = await this.call('fz_trade', { p_cuid: c.uid, p_how: how });
      if (!d || !d.ok) { UI.toast(d && d.msg ? d.msg : '교환할 수 없습니다'); return after && after(); }
      F.cards = F.cards.filter(x => x !== c); delete Fantasy._cl['fz-' + c.uid]; F.staff = F.staff.filter(x => x !== c.uid);
      if (d.tok) { FzEvent.st('rs27').tok = +d.bal; UI.toast(`${c.name} RS27 → 🎟 +${d.tok}`); } else { F.prot = +d.protBal; UI.toast(`${c.name} RS27 → 🛡 강화 보호권 +${d.prot}`); }
      if (App.careerActive) SaveSystem.commit(); else FzEvent.save();
      return after && after();
    } catch (e) { UI.toast(this.bad(e), 3500); }
  };
  // 새 판타지: 서버 기록을 비운 뒤 스타터 카드 · 리그를 다시
  const r0 = Wallet.reset;
  Wallet.reset = async function () {
    await r0.call(this);
    const F = this.F(); if (!F || !FzVer.on()) return;
    F._wq = [];
    const t = App.db && App.db.teams.find(x => x.id === F.team);
    try {
      if (t && t.league) await FzSrv.call('fz_league', { p_league: t.league });
      await FzSrv.call('fz_cards_add', { p_cards: (F.cards || []).map(c => ({ u: c.uid, id: c.id, k: FzVer.kind(c) })) });
    } catch (e) {}
  };
})();
