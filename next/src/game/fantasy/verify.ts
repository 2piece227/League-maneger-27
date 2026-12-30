// 서버 경기 확인 (옛 js/fzverify.js)
import type { Dict } from '../../engine/types';
import { $ } from './env';
import { Fantasy } from './club';
import { FzDraw } from './draw';
import { FzEvent } from './events';
import { FzSrv } from './server';
import { Wallet } from './wallet';

export const FzVer: Dict = {
  ok: false,   // 서버에 검증 SQL이 있음 (fz_state2가 응답)
  on() { return this.ok && typeof FzSrv !== 'undefined' && FzSrv.on(); },
  kind(o: any) { return o.mat ? 'mat' : o.staff ? 'staff' : o.icon ? 'icon' : o.rs ? 'rs' : o.lc ? 'lc' : o.ap ? 'ap' : 'live'; },
  // 받기 (뒤에서 순서대로 보낸다 — js/wallet.js 대기열)
  rpc(fn: string, args: any, coins: number = 0) {
    const F = Wallet.F(); if (!F) return;
    if (coins) F.coins = (F.coins || 0) + coins;
    Wallet.q(F).push({ fn, args, a: coins });
    clearTimeout(Wallet._t); Wallet._t = setTimeout(() => Wallet.flush(), 300);
  },
  match(mid: string, won: boolean, amt: number) { this.rpc('fz_match_reward', { p_mid: mid, p_won: !!won }, amt); },   // 서버 전용: 연결 전이면 모아 두었다가 보낸다
  prize(ev: string, place: number, n: number, coins: number, prot: number) {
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
      if (!d || !d.ok) { if (!(await this.heal(d))) $.UI.toast(d && d.msg ? d.msg : '팔 수 없습니다', 3500); return; }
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
      if (!d || !d.ok) { if (!(await this.heal(d))) $.UI.toast(d && d.msg ? d.msg : '강화할 수 없습니다', 3500); return null; }
      return d;
    } catch (e: any) { $.UI.toast(FzSrv.bad(e), 3500); return null; }
  },
  // 서버 → 화면: 서버 기록의 강화 단계
  apply(S: any) {
    const F = Wallet.F(); if (!F || !S || !S.cards) return;
    F.cards.forEach((c: any) => { const k = S.cards[c.uid]; if (k) { if (k.lv) c.lv = k.lv; else delete c.lv; } });
  },
  // 서버에는 있는데 화면에 없는 카드가 있나 (받자마자 꺼지거나 연결이 끊겨 저장되지 않은 카드 — '카드가 사라졌다' 제보)
  //   같은 판타지의 저장일 때만: 화면의 카드 절반 이상이 서버 기록에 있어야 한다 (예전 판타지 저장에 지금 판타지 카드가 섞이지 않게)
  _miss: '',
  miss(S: Dict): boolean {
    const F = Wallet.F(); if (!F || F.admin || !S || !S.cards || !F.cards.length || Wallet.q(F).length) return false;
    const had = new Set<string>(F.cards.map((c: Dict) => String(c.uid))), own = Object.keys(S.cards), lost = own.filter((u) => !had.has(u));
    if (!lost.length || (own.length - lost.length) * 2 < had.size) return false;
    const k = lost.join(); if (k === this._miss) return false; this._miss = k; return true;   // 게임이 모르는 카드면 되풀이하지 않는다
  },
  // 카드 목록을 서버 기록에 맞춘다: 이미 팔거나 쓴 카드는 빼고, 빠진 카드는 넣는다
  //   저장이 서버 기록과 다를 때만 부른다 (저장 되돌리기 뒤 · 화면에 빠진 카드가 있을 때 · 서버가 '기록에 없는 카드'라고 답했을 때). 서버에 아예 기록이 없는 카드는 건드리지 않는다
  async fix(): Promise<number> {
    const F = Wallet.F(); if (!F || F.admin || !this.on()) return -1;
    await Wallet.flush(true); if (Wallet.q(F).length) return -1;
    const d = await FzSrv.call('fz_cards_diff', { p_have: F.cards.map((c: Dict) => c.uid) }); if (!d || !d.ok || Wallet.F() !== F) return -1;
    const gone = new Set<number>(d.gone), had = new Set<number>(F.cards.map((c: Dict) => c.uid)), add = (d.add as Dict[]).filter((x) => !had.has(x.u)), lv: Dict = { ...d.lv };
    add.forEach((x) => { lv[x.u] = x.lv; });
    if (gone.size) {
      F.cards = F.cards.filter((c: Dict) => !gone.has(c.uid)); gone.forEach((u) => delete Fantasy._cl['fz-' + u]); F.staff = F.staff.filter((u: number) => !gone.has(u));
      Fantasy.ROLES.forEach((r: string) => { if (gone.has(F.lineup[r])) delete F.lineup[r]; });
    }
    const got = FzDraw.cards(add); if (got.length) Fantasy.gain(got);
    F.cards.forEach((c: Dict) => { const n = +(lv[c.uid] ?? c.lv ?? 0); if (n !== (c.lv || 0)) { if (n) c.lv = n; else delete c.lv; delete Fantasy._cl['fz-' + c.uid]; } });
    // 주전이 빠진 자리는 가진 카드 중 가장 좋은 카드로
    Fantasy.ROLES.forEach((r: string) => { if (Fantasy.card(F.lineup[r])) return; const b = F.cards.filter((c: Dict) => !c.staff && !c.mat && c.role === r).sort((x: Dict, y: Dict) => Fantasy.cur(y) - Fantasy.cur(x))[0]; if (b) F.lineup[r] = b.uid; });
    delete F.fix; const n = gone.size + got.length;
    if (n) { if ($.App.careerActive && typeof $.Squad !== 'undefined') $.Squad.apply(); $.UI.toast(`카드 목록을 서버 기록에 맞췄습니다 (넣음 ${got.length} · 뺌 ${gone.size})`, 5000); if (Fantasy._el && Fantasy._el.isConnected) Fantasy.club(Fantasy._el); }
    if ($.App.careerActive) $.SaveSystem.commit();
    return n;
  },
  // 서버가 카드를 거절했다: 목록을 맞춰 본다. 고친 것이 있으면 true (알림은 fix가 띄운다)
  async heal(d: Dict | null): Promise<boolean> { if (!d || !/기록되지 않은 카드/.test(d.msg || '')) return false; try { return (await this.fix()) > 0; } catch { return false; } },
  // 처음: 세이브 카드 옮기기 · 리그 정하기
  async setup(S: any) {
    const F = Wallet.F(); if (!F) return;
    if (!S.league) { const t = $.App.db && $.App.db.teams.find((x) => x.id === F.team); if (t && t.league) await FzSrv.call('fz_league', { p_league: t.league }); }
    if (!S.cardsIn) await FzSrv.call('fz_cards_migrate', { p_cards: (F.cards || []).map((c: any) => ({ u: c.uid, id: c.id, k: this.kind(c), o: c.ovr, lv: c.lv || 0 })) });
  },
};

export function install() {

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
          if (d && d.ok === false && x.fn === 'fz_scrim') $.UI.toast('스크림 보상이 들어오지 않았어요 — 하루에 받을 수 있는 횟수를 다 썼습니다. 조금 뒤에 다시 받을 수 있어요', 5000);   // 말없이 코인이 빠져 버그로 보였다 (제보)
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
      if (F.fix || FzVer.miss(S)) setTimeout(() => FzVer.fix().catch(() => {}), 0);   // 되돌린 저장: 카드 목록을 서버 기록에 맞춘다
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
      if (!d || !d.ok) { if (!(await FzVer.heal(d))) $.UI.toast(d && d.msg ? d.msg : '교환할 수 없습니다'); return after && after(); }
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
    const t = $.App.db && $.App.db.teams.find((x) => x.id === F.team);
    try {
      if (t && t.league) await FzSrv.call('fz_league', { p_league: t.league });
      await FzSrv.call('fz_cards_add', { p_cards: (F.cards || []).map((c: any) => ({ u: c.uid, id: c.id, k: FzVer.kind(c) })) });
    } catch (e: any) {}
  };
})();
}
