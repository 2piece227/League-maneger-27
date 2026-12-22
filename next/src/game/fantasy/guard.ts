// 조작 감지 (옛 js/guard.js)
import type { Dict } from '../../engine/types';
import { $ } from './env';
import { Fantasy } from './club';
import { Ranking } from './ranking';

export const Guard: Dict = {
  SALT: 'lm27·seal·2.0.4',
  OWN: /\/(js\/[\w./-]+|next-build\/game)\.js/,   // 게임 스크립트에서 온 호출인지 (콘솔 · 북마클릿 · 확장 프로그램은 이 주소가 없다). 새 구조는 next-build/game.js
  sent: {},
  //   자기 자리(fromGame · 값 지키기 set)는 뺀다: 옛 구조는 guard.js 주소로 뺐지만 새 구조는 모두 game.js라 자리 순서로 뺀다 (fromGame 다음 줄이 set)
  fromGame() { const L = String(new Error().stack || '').split('\n'), i = L.findIndex((l) => /fromGame/.test(l)); return (i >= 0 ? L.slice(i + 2) : L.filter((l) => !/guard\.js/.test(l))).some((l) => this.OWN.test(l)); },
  F() { const F = $.App.state && $.App.state.fantasy; return F && typeof F === 'object' ? F : null; },
  // 조작 흔적 남기기 · 알리기 (같은 종류는 한 번)
  hit(F: any, kind: string, detail: any) {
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
  watch(o: any, key: string, F: any, kind: string) {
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

export function install() {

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
