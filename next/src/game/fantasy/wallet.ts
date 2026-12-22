// 서버 지갑 (옛 js/wallet.js)
import type { Dict } from '../../engine/types';
import { $ } from './env';
import { Fantasy } from './club';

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

export function install() {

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
