// 서버 뽑기 (옛 js/fzdraw.js)
import type { Dict } from '../../engine/types';
import { $ } from './env';
import { Fantasy } from './club';
import { FzEvent } from './events';
import { PackFX } from './pack-fx';
import { Packs } from './packs';
import { FzSrv } from './server';
import { FzVer } from './verify';
import { Wallet } from './wallet';

export const FzDraw: Dict = {
  ok: false,   // 서버에 뽑기 SQL이 있음 (fz_state3가 응답)
  on() { return this.ok && typeof FzVer !== 'undefined' && FzVer.on(); },
  // 서버 카드 { id, k, u } → 게임 카드 (카드 목록에서 찾아 번호 _u를 붙인다)
  card(x: any) {
    const P = Packs.pool(); let c: any = null;
    if (x.k === 'mat') c = Packs.matOf(x.id);
    else if (x.k === 'staff') c = P.staff.find((s: any) => s.id === x.id);
    else if (x.k === 'ap') c = (P.ap || []).find((s: { id: string }) => s.id === x.id);   // AP26은 보통 팩에 섞이지 않아 all에 없을 수 있다 (js/ap26.js OPEN)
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
      if (d.prot != null) Fantasy.F().prot = +d.prot;
      try { if (typeof FzEvent !== 'undefined') FzEvent.hit('pack', x === 10 ? 10 : 1); } catch (e: any) {}
      PackFX.sfx('open');
      if (pk.pickup) Packs.pickHit((d.cards || []).map((c: { id: string }) => c.id));
      const cs = this.cards(d.cards);
      if (d.scout) return this.scout(pk, cs, after);
      Fantasy.gain(cs);
      Packs.play(x === 10 ? { ...pk, bulkOf: 10 } : pk, cs, after ? () => after() : undefined);
    } catch (e: any) { this.fail(null, e); }
  },
  // 받은 팩 열기 (보상 · 미션 · 퍼즐 · 상점 토큰 팩). before: 열기 성공 뒤 (보상 팩 목록에서 빼기 등)
  async ent(pack: any, n: any = 1, after: any, before: any): Promise<void> {
    // 3장 중 1장 고르는 팩은 여러 개여도 하나씩: 한 번에 열면 카드는 개수 × 3장이 깔리는데 1장만 받아 나머지 팩이 사라졌다 (제보)
    if (n > 1 && (Packs.mk(pack) || {}).scout) return this.ent(pack, 1, () => { if (this._bad) { if (after) after(); } else void this.ent(pack, n - 1, after); }, before);
    this._gv++; this._bad = false;
    try {
      await Wallet.flush(true);
      const d = await FzSrv.call('fz_open_ent', { p_pack: pack, p_n: n, p_choose: null });
      if (!d || !d.ok) { this._bad = true; this.fail(d); await this.gifts(); if (after) after(); return; }   // 서버에 없는 팩이면 목록에서도 정리
      this._gv++; if (before) before();
      try { if (typeof FzEvent !== 'undefined') FzEvent.hit('pack', n); } catch (e: any) {}
      PackFX.sfx('open');
      const pk = Packs.mk(pack) || { id: pack, name: '팩', n: 1 }, cs = this.cards(d.cards);
      if (d.scout) return this.scout(pk, cs, after);
      Fantasy.gain(cs); FzEvent.save();
      Packs.play(n > 1 ? { ...pk, bulkOf: n } : pk, cs, () => { if (after) after(); });
    } catch (e: any) { this._bad = true; this.fail(null, e); if (after) after(); }
  },
  // 받은 보상 팩 목록을 서버 기록과 맞춘다 (서버가 정본). 예전 세이브에 남아 있던 팩은 처음 한 번 서버로 옮긴다
  _bad: false,   // 방금 연 팩이 실패했나 (여러 개를 이어서 열 때 멈춘다)
  _gv: 0,   // 목록이 바뀔 때마다 +1 — 서버 답을 기다리는 사이 바뀌었으면 이번에는 맞추지 않는다
  async gifts(S?: Dict) {
    const F = Wallet.F(); if (!F || Wallet.q(F).length) return;   // 아직 보내지 않은 보상이 있으면 다음에
    const v = this._gv;
    try {
      S ||= await FzSrv.call('fz_state3'); if (!S || S.carried == null) return;   // 서버에 옮기기 SQL이 없음
      let ent = S.ent || {};
      if (!S.carried) { const d = await FzSrv.call('fz_carry', { p_gifts: F.gift || [], p_year: +$.Schedule.season() || 0 }); if (!d || !d.ok) return; ent = d.ent || {}; }
      if (v !== this._gv || Wallet.F() !== F || Wallet.q(F).length) return;
      const left: Dict = {}; (Object.entries(ent) as [string, number][]).forEach(([k, n]) => { if (!/^start-|^staff-start$|^mat-win$/.test(k) && Packs.mk(k)) left[k] = +n; });
      const old: string[] = F.gift || [], keep = old.filter((k) => left[k] > 0 && left[k]--);
      (Object.entries(left) as [string, number][]).forEach(([k, n]) => { for (let i = 0; i < n; i++) keep.push(k); });
      if (keep.join() !== old.join()) { F.gift = keep; FzEvent.save(); }
    } catch { /* 연결 안 됨 — 다음 맞추기에서 다시 */ }
  },
  // 스카우트: 서버에 맡긴 3장 중 1장
  scout(pk: any, cs: any, after: any) {
    Fantasy.pendScout(pk, cs);
    Packs.play(pk, cs, (sel: any) => this.pick(cs.indexOf(sel[0]), after));
  },
  async pick(i: any, after: any) {
    this._gv++;
    try {
      const d = await FzSrv.call('fz_scout_pick', { p_i: i }); this._gv++;
      if (!d || !d.ok) { this.fail(d); return after && after(); }
      Fantasy.gain(this.cards(d.cards)); Fantasy.pendScout(null);
      if (after) after();
    } catch (e: any) { this.fail(null, e); }
  },
  // 운영자가 이 계정에 보낸 편지를 메시지함에 넣는다 (보상은 서버가 보낼 때 이미 넣었다). 저장한 뒤에 받았다고 알린다
  mail(S: Dict) {
    const F = Wallet.F(), L: Dict[] = S.mail || []; if (!F || !L.length || !$.App.careerActive) return;
    const now = L.filter((x) => !$.Inbox.list().some((m: Dict) => m.mail === x.id));
    now.forEach((x) => $.Inbox.push({ from: { name: 'LM27 운영팀', role: 'coach' }, subject: x.subject, body: x.body, priority: 'urgent', link: 'fantasy-shop', mail: x.id }));
    $.SaveSystem.commit();
    if (now.length) $.UI.toast('LM27 운영팀에서 편지가 왔습니다 — 메시지함을 확인해 주세요', 6000);
    FzSrv.call('fz_mail_ack', { p_ids: L.map((x) => x.id) }).catch(() => {});
  },
  // 고르지 않은 스카우트 카드를 서버 기록과 맞춘다: 저장되기 전에 꺼졌으면 다시 고를 수 있게, 이미 골랐으면 지운다
  pend(S: Dict) {
    const F = Wallet.F(); if (!F || S.scout === undefined || document.querySelector('.pk-stage')) return;
    const L: Dict[] | null = S.scout && S.scout.cards, ids = L && L.map((x) => x.id).join(); if (ids === (F.scout ? F.scout.ids.map((x: Dict) => x.id).join() : null)) return;
    if (!L) return Fantasy.pendScout(null);
    const cs = this.cards(L), pk = Packs.mk(S.scout.pack); if (pk && cs.length === L.length) Fantasy.pendScout(pk, cs);
  },
  resumeScout(after: any) {
    const F = Wallet.F(); if (!F || !F.scout) return false;
    const pk = F.scout.pk, cs = F.scout.ids.map((x: any) => Fantasy.findCard(x)).filter(Boolean);
    if (cs.length !== F.scout.ids.length) { Fantasy.pendScout(null); return false; }
    Packs.play(pk, cs, (sel: any) => this.pick(cs.indexOf(sel[0]), after)); return true;
  },
  // 승리 재료: 경기 보상(서버 확인)이 끝난 뒤 이긴 수만큼
  async winMats(w: number) {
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
      const t = $.App.db.teams.find((x) => x.id === S.team); if (t && t.league) await $.Cloud.call('fz_league', { p_league: t.league });
      S.srv = 1; S.lucky = d.lucky;   // 행운 라인(80+ 확정)도 서버가 정한다
    } catch (e: any) { /* 서버를 못 쓰면 예전처럼 브라우저가 뽑는다 */ }
  },
  // 하다 만 창단이 서버 기록과 맞나: 이미 연 자리의 카드가 서버에 있고, 남은 자리의 스타터 팩이 안 열린 채로 있으면 true (연결이 안 되면 undefined)
  async resume(S: any) {
    try {
      await $.Cloud.ensure();
      const st = await $.Cloud.call('fz_state3'); if (!st || !st.ok) return;
      const own: any[] = [...Object.values(S.slots), ...(S.staff || [])], left = [...Fantasy.ROLES.filter((r: any) => !S.slots[r]).map((r: any) => 'start-' + r), ...(S.staff ? [] : ['staff-start'])];
      const ok = own.every(c => c._u && (st.cards || {})[c._u]) && left.every(k => (st.ent || {})[k] > 0);
      if (ok) { S.srv = 1; Fantasy.setupSave(); }
      return ok;
    } catch (e: any) { /* 연결 안 됨 — 저장은 그대로 두고 다음에 다시 */ }
  },
  async setupOpen(id: any, after: any) {
    if (this._so) return; this._so = 1;   // 응답을 기다리는 동안 두 번 눌러도 한 번만 (두 번째가 '받지 않은 팩'으로 거절 · 기록되지 않게)
    const S = Fantasy.S, key = id === 'staff-start' ? 'STAFF' : id.slice(6);
    try {
      const d = await $.Cloud.call('fz_open_ent', { p_pack: id, p_n: 1, p_choose: null });
      if (!d || !d.ok) { this.fail(d); return after && after(); }
      const got = this.cards(d.cards); if (got[0]) { if (key === 'STAFF') S.staff = got; else S.slots[key] = got[0]; } Fantasy.setupSave();
      Packs.play(Packs.mk(id), got, () => { if (Fantasy.ov) Fantasy.draw(); if (after) after(); });
    } catch (e: any) { this.fail(null, e); if (after) after(); }
    finally { this._so = 0; }
  },
};

export function install() {

(() => {
  if (typeof FzSrv === 'undefined' || typeof Wallet === 'undefined') return;
  // 맞추기: 뽑기 SQL이 있으면 fz_state3 (천장 · 픽업 · 받은 팩 · 스카우트)
  const s0 = FzSrv.sync;
  FzSrv.sync = async function () {
    await s0.call(this);
    if (!FzVer.ok) { FzDraw.ok = false; return; }
    try {
      const v = FzDraw._gv, S = await this.call('fz_state3'); FzDraw.ok = true;
      const F = Wallet.F(); if (F && F._mw && FzDraw.on()) { const n = F._mw; F._mw = 0; FzDraw.winMats(n); }
      if (S.tot) Fantasy.F().tot = { ...Fantasy.F().tot, ...S.tot };   // 계정당 구매 횟수는 서버 기록으로
      if (S.pity) Packs.pity = { ...Packs.pity, ...S.pity };
      if (S.pickups && S.pickups.length) Packs._pk = { w: Packs.week(), ids: S.pickups }; if (S.pickGot) Packs.got = { k: Packs.pickKey(), ids: S.pickGot };   // 이번 주 픽업은 서버가 정한 2명
      FzDraw.mail(S);
      if (v === FzDraw._gv) { FzDraw.pend(S); await FzDraw.gifts(S); }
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
