// 서버 저장 맞추기 (옛 js/fzsrv.js)
import type { Dict } from '../../engine/types';
import { $ } from './env';
import { Fantasy } from './club';
import { FzEvent } from './events';
import { Packs } from './packs';
import { Wallet } from './wallet';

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
    ['rs27', 'puz'].forEach((id) => {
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
        const tok: Dict = {}; ['rs27', 'puz'].forEach((id) => { const X = (F.evx || {})[id]; if (X) tok[id] = Math.max(0, Math.round(X.tok || 0)); });
        await this.call('fz_bal_init', { p_prot: Math.max(0, Math.round(F.prot || 0)), p_tok: tok });
        if (F.puzzle) await this.call('fz_puz_init', { p_have: F.puzzle.have || {}, p_rew: F.puzzle.rew || {} });
        S = await this.call('fz_state');
      }
      if (S && S.ok) this.ok = true;
      this.apply(S);
    } catch (e: any) {}
  },

  // ---------- 보호권 ----------
  prot(reason: string, n: number, ref: string) {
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
  // 퍼즐 조각 쿠폰: { ok, used, msg, have } · 서버 오류면 { ok: false, msg }
  async puzCoupon(hash: string) {
    try { return await this.call('fz_puz_coupon', { p_hash: hash }); } catch (e) { return { ok: false, msg: this.bad(e) }; }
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

export function install() {

(() => {
  // 주간 초기화: 실제 시간 한국 월요일 0시 (팩 주간 한도 · 픽업 교체 · 이벤트 주간 미션 · 이벤트 상점 주간 한도)
  if (typeof Packs !== 'undefined') Packs.week = () => FzSrv.weekNo();
  if (typeof FzEvent !== 'undefined') FzEvent.monday = () => FzSrv.monday();
  // 지갑을 맞출 때 나머지 재화도 같이
  if (typeof Wallet !== 'undefined') { const s0 = Wallet.sync; Wallet.sync = async function (...a: any[]) { const r = await s0.apply(this, a); try { await FzSrv.sync(); } catch (e: any) {} return r; }; }
})();
}
