// 이벤트 메뉴: 일일보상 · 쿠폰 · 기간 이벤트 · 퍼즐 (옛 js/fantasy.js)
import type { Dict } from '../../engine/types';
import { showApGift, openPackInfo, showCoupons, showDaily, showEvent, showNoEvent, showPuzzle, showTrade } from '../../ui/react';
import { $ } from './env';
import { Fantasy } from './club';
import { FzDraw } from './draw';
import { PackFX } from './pack-fx';
import { Packs } from './packs';
import { FzSrv } from './server';
import { Wallet } from './wallet';

export const FzEvent: Dict = {
  // 일일보상: 실제 시간 · 한국 오전 10시 초기화, 하루 한 번 🪙 200. 월~일 주간 달력, 매주 새로. 그 주 7일을 다 받으면 🪙 200 추가 (2026-12-08)
  DAILY: 200, WEEK_BONUS: 200,
  today() { return new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10); },
  // 일일보상 날짜: 실제 시간 · 한국 오전 10시에 바뀐다 (10시 전에는 전날로 친다)
  RESET_H: 10,
  // 보상 날짜 d가 열리는 시각 (그날 한국 오전 10시) · 남은 시간 글자
  openAt(d: any) { return new Date(d + 'T00:00:00Z').getTime() + (this.RESET_H - 9) * 36e5; },
  left(ms: any) { ms = Math.max(0, ms); const h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4), sec = Math.floor(ms % 6e4 / 1e3), p = (n: any) => String(n).padStart(2, '0');
    return h >= 24 ? `${Math.floor(h / 24)}일 ${h % 24}시간` : `${p(h)}:${p(m)}:${p(sec)}`; },
  rday() { return new Date(Date.now() + (9 - this.RESET_H) * 36e5).toISOString().slice(0, 10); },
  // 이번 주 월요일부터 7일 (한국 날짜 'YYYY-MM-DD')
  week() {
    const t = this.rday(), d = new Date(t + 'T00:00:00Z'), off = (d.getUTCDay() + 6) % 7;
    return Array.from({ length: 7 }, (_: any, i) => new Date(d.getTime() + (i - off) * 864e5).toISOString().slice(0, 10));
  },
  daily(el: any) {
    const F = Fantasy.F(), D = (F.daily ||= { n: 0, last: '' }), days = (D.days ||= {}), bon = (D.bonus ||= {});
    const W = this.week(), wk = W[0];
    const redraw = () => { if (el.isConnected) this.daily(el); };
    showDaily(el, this, redraw, () => {
      if (days[this.rday()]) return;
      days[this.rday()] = 1; D.n++; D.last = this.rday();
      let add = this.DAILY, msg = `일일보상 — 🪙 +${this.DAILY}`;
      if (W.every((x: any) => days[x]) && !bon[wk]) { bon[wk] = 1; add += this.WEEK_BONUS; msg += ` · 주간 개근 보너스 🪙 +${this.WEEK_BONUS}!`; }
      if (!F.admin) Wallet.gain(add, 'daily', this.rday()); try { typeof $.Act !== 'undefined' && $.Act.gain('daily', add, '일일보상'); } catch (x: any) {}
      Object.keys(days).forEach((k) => { if (k < W[0]) delete days[k]; });   // 지난 주 기록은 지운다 (저장 크기)
      Fantasy.saveSoon();
      $.UI.toast(msg, 3500); this.daily(el); this.badge();
    });
  },
  coupon(el: any) {
    const used = ($.App.state && $.App.state.coupons) || {}, today = this.today();
    const L = Object.entries($.Coupon.LIST).filter(([, c]: any) => !c.hidden && (!c.until || c.until >= today)).reverse();
    // 비밀 코드(해시로 둔 쿠폰)는 코드를 보여 주지 않는다 — 사용 기록은 입력한 원문으로 남으니 해시로 맞춰 본다
    const usedK = (k: any) => k[0] === '#' ? Object.keys(used).some((u) => typeof $.LMHash === 'function' && '#' + $.LMHash(u) === k) : !!used[k];   // 최신 쿠폰이 앞, 오래된 쿠폰은 뒤 (LIST에 나중에 추가한 게 최신)
    showCoupons(el, L.map(([k, c]: any) => ({ code: k[0] === '#' ? undefined : k, name: c.name || (k[0] === '#' ? '쿠폰' : k), desc: c.desc, used: usedK(k) && !c.infinite })),
      async (code) => { const r = await $.Coupon.redeem(code); $.UI.toast(r.ok ? r.msg : r, 3200); if (r.ok) { if (el.isConnected) this.coupon(el); this.badge(); } });
  },
};

export function install() {
// ---------- 이벤트 메뉴 (홈과 판타지 사이): 일일보상 · 쿠폰센터 · 추가 이벤트 ----------
// ---------- 기간 이벤트 (이벤트 › 기간 이벤트): 이벤트마다 탭 하나 (RS27 · 나중에 AP26) ----------
//   미션(일간 5 · 주간 4, 실제 시간 · 일일보상처럼 한국 오전 10시 / 월요일 오전 10시 초기화) → 이벤트 토큰 · RS 팩
//   이벤트 상점: 토큰으로 전용 팩 · 재료 · 강화 보호권 · 교환 탭: RS27 카드 → 토큰 / 강화 보호권
//   기간이 끝나면 남은 토큰은 코인으로 조금 바꿔 준다 (conv: 토큰 1개당 코인)
//   저장: App.state.fantasy.evx[이벤트 id] = { tok, d: { day, c, got }, w: { wk, c, got }, buy: { wk, n }, once, conv }
Object.assign(FzEvent, {
  EVS: [
    { id: 'rs27', name: 'RS27', title: 'RISING STAR 27', from: '2026-12-08', until: '2026-12-22', conv: 10,
      desc: '2027 시즌을 빛낼 유망 신인 24명이 RS27 카드로 출시! 미션으로 이벤트 토큰과 RS27 팩을 모으고, 이벤트 상점에서 전용 팩을 사세요. RS27 카드는 상점의 다른 팩에서도 나옵니다.',
      daily: [
        { k: 'play', n: 1, lb: '공식 경기 1판 치르기', tok: 10 },
        { k: 'win', n: 1, lb: '공식 경기 1승', tok: 10 },
        { k: 'pack', n: 1, lb: '팩 1개 열기', tok: 10 },
        { k: 'up', n: 1, lb: '강화 1번 시도', tok: 10 },
        { k: 'all', lb: '오늘의 미션 4개 모두 완료', pack: 'rs27' },
      ],
      weekly: [
        { k: 'days', n: 5, lb: '일간 미션 5일 모두 완료', tok: 50 },
        { k: 'win', n: 10, lb: '공식 경기 10승', tok: 50 },
        { k: 'pack', n: 10, lb: '팩 10개 열기', tok: 30 },
        { k: 'all', lb: '이번 주 미션 3개 모두 완료', pack: 'rs27-85' },
      ],
      // 이벤트 상점: lim = 주간 한도 · once = 이벤트 기간 한도
      shop: [
        { id: 'p1', pack: 'rs27', tok: 60, lim: 5 },
        { id: 'p2', pack: 'rs27-85', tok: 150, lim: 2 },
        { id: 'p3', pack: 'rs27-pick', tok: 400, once: 1 },
        { id: 'm1', pack: 'mat', tok: 20, lim: 10 },
        { id: 'g1', prot: 1, tok: 40, lim: 5, name: '강화 보호권 1장', desc: '강화에 실패해도 단계가 내려가지 않아요' },
      ],
      // 교환: RS27 카드 1장 → 토큰(이벤트 기간에만) 또는 강화 보호권 (2026-12-09 물가 조정)
      //   예전 값은 RS27 팩(60🎟)을 사서 교환하면 평균 76🎟이 돌아와 토큰이 무한히 불었음
      //   → 팩 값의 약 절반만 돌아오게: RS27 팩 60🎟 → 평균 29🎟 · 85+ 팩 150🎟 → 40🎟 · 84 이하는 보호권 교환 없음
      trade: [[94, 120, 3], [88, 45, 1], [85, 30, 1], [0, 20, 0]],
    },
  ],
  // 퍼즐판 완성 보상 팩 바로 열기: 받은 보상 팩 목록에서 하나 빼서 바로 연다
  // 보상 팩 눌러 자세히 보기: 무슨 팩인지 · 몇 장 · 확률 보기
  puzPackInfo(gid: any, n: any) {
    const pk = Packs.mk(gid); if (!pk) return;
    openPackInfo(`${this.pkLabel(pk)} ×${n}`, pk, n, [{ label: '선수별 확률 보기', onClick: () => { Packs.showOdds(pk, () => this.puzPackInfo(gid, n)); } }, { label: '닫기', primary: true }]);
  },
  puzGiftN(gid: any) { return (Fantasy.F().gift || []).filter((x: any) => x === gid).length; },
  // 획득: 그 보상 팩을 한꺼번에 모두 연다 (루키 팩 10개 → 한 번에 10개)
  puzOpenGift(gid: any, after: any) {
    const F = Fantasy.F(), G = F.gift || [], n = G.filter((x: any) => x === gid).length; if (!n) return $.UI.toast('이미 받은 보상이에요');
    F.gift = G.filter((x: any) => x !== gid); this.puzOpenMany(gid, n, after);
  },
  puzOpenMany(gid: any, n: any, after: any) {
    if (Fantasy.srvNo()) { const F = Fantasy.F(); (F.gift ||= []).push(...Array(n).fill(gid)); return after && after(); }   // 서버 전용: 보상 팩은 그대로 둔다
    if (FzDraw.on() && !Fantasy.admin()) return FzDraw.ent(gid, n, after);   // 서버가 뽑는다
    const pk = Packs.mk(gid); if (!pk) return after && after();
    if (n === 1) { this.save(); return this.openPack(gid, after); }
    PackFX.sfx('open'); const cs: any[] = []; for (let i = 0; i < n; i++) cs.push(...Packs.open(pk));
    cs.sort((a: any, b: any) => b.ovr - a.ovr); Fantasy.gain(cs); this.save();
    Packs.play({ ...pk, bulkOf: n }, cs, () => { if (after) after(); });
  },
  ev(id: string) { return id === this.PUZ_EV.id ? this.PUZ_EV : this.EVS.find((e: any) => e.id === id) || null; },
  live(id: string) { const e = this.ev(id), t = this.rday(); return !!e && t >= e.from && t <= e.until; },
  lives() { return this.EVS.filter((e: any) => this.live(e.id)); },
  monday() { const t = this.rday(), d = new Date(t + 'T00:00:00Z'); return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); },
  st(id: string) {
    const F = Fantasy.F(), X = ((F.evx ||= {})[id] ||= { tok: 0, d: {}, w: {}, buy: {}, once: {} }), t = this.rday(), wk = this.monday();
    if (X.d.day !== t) X.d = { day: t, c: {}, got: {} };
    X.o ||= { c: {}, got: {} };   // 이벤트 기간 동안 한 번 (퍼즐판 이벤트 퀘스트)
    if (X.w.wk !== wk) X.w = { wk, c: {}, got: {} };
    if (X.buy.wk !== wk) X.buy = { wk, n: {} };
    return X;
  },
  // 미션 집계: 판타지 경기 결과(Fantasy.daily) · 팩 열기(js/packs.js) · 강화(Fantasy 강화 화면)
  hit(k: string, n: number = 1) {
    if (!Fantasy.on() || !n) return;
    [...this.lives(), ...(this.live(this.PUZ_EV.id) ? [this.PUZ_EV] : [])].forEach((e: any) => { const X = this.st(e.id); if (e.once) X.o.c[k] = (X.o.c[k] || 0) + n; X.d.c[k] = (X.d.c[k] || 0) + n; if (e.weekly.some((m: any) => m.k === k)) X.w.c[k] = (X.w.c[k] || 0) + n; });
  },
  /** 미션 종류별 기록: 일간 · 주간 · 기간 중 한 번 */
  bag(X: Dict, kind: string) { return kind === 'daily' ? X.d : kind === 'weekly' ? X.w : X.o; },
  // 미션 상태: 'got' 받음 · 'ok' 받을 수 있음 · 'no' 진행 중
  mState(e: any, X: any, kind: string, i: number) {
    const L = e[kind], m = L[i], S = this.bag(X, kind);
    if (S.got[i]) return 'got'; if (!this.live(e.id)) return 'no';
    if (m.k === 'all') return L.every((x: any, j: number) => x.k === 'all' || S.got[j]) ? 'ok' : 'no';
    return (S.c[m.k] || 0) >= m.n ? 'ok' : 'no';
  },
  prog(e: any, X: any, kind: any, i: any) { const L = e[kind], m = L[i], S = this.bag(X, kind); if (m.k === 'all') { const o = L.filter((x: any) => x.k !== 'all'); return [o.filter((x: any) => S.got[L.indexOf(x)]).length, o.length]; } return [Math.min(m.n, S.c[m.k] || 0), m.n]; },
  claimable(id: string) { const e = this.ev(id); if (!e || !this.live(id) || !Fantasy.on()) return false; const X = this.st(id); return ['daily', 'weekly', 'once'].some((k) => ((e as Dict)[k] || []).some((m: any, i: number) => this.mState(e, X, k, i) === 'ok')); },
  // 팩 바로 열기 (스카우트형은 고르기 전까지 저장)
  openPack(id: any, after: any) {
    if (Fantasy.srvNo()) return after && after();   // 서버 전용 (받은 팩은 서버에 남아 있다)
    if (FzDraw.on() && !Fantasy.admin()) return FzDraw.ent(id, 1, after);   // 서버가 뽑는다
    const pk = Packs.mk(id); if (!pk) return;
    PackFX.sfx('open'); const cs = Packs.open(pk);
    if (pk.scout) { Fantasy.pendScout(pk, cs); return Packs.play(pk, cs, (sel: any) => { Fantasy.gain(sel); Fantasy.pendScout(null); if (after) after(); }); }
    Fantasy.gain(cs); Packs.play(pk, cs, () => { if (after) after(); });
  },
  save() { Fantasy.saveSoon(); },
  // 이벤트가 끝나면: 남은 토큰 → 코인 (한 번)
  settle() {
    if (!Fantasy.on()) return; if (FzSrv.on()) { FzSrv.settle(); return; }
    if (!Fantasy.F().admin) return;   // 서버 전용: 서버에 연결되면 서버가 바꾼다   // 서버가 남은 토큰을 코인으로
    const F = Fantasy.F(), t = this.rday();
    [...this.EVS, this.PTK_OLD].forEach((e: any) => { const X = (F.evx || {})[e.id]; if (!X || X.conv || t <= e.until) return; X.conv = 1; const c = (X.tok || 0) * e.conv; X.tok = 0; if (!c) return;
      if (!F.admin) Wallet.gain(c, 'event', e.id); try { typeof $.Act !== 'undefined' && $.Act.gain('event', c, `${e.name} 이벤트 토큰 전환`); } catch (x: any) {}
      $.UI.toast(`${e.name} 이벤트 종료 — 남은 토큰을 🪙 ${c.toLocaleString()}로 바꿨어요`, 4500);
      if (typeof $.Inbox !== 'undefined') $.Inbox.push({ from: { name: '판타지', role: 'coach' }, subject: `${e.name} 이벤트 종료`, link: 'fantasy-shop', body: `${e.title} 이벤트가 끝났습니다. 남은 이벤트 토큰을 🪙 ${c.toLocaleString()}(토큰 1개당 ${e.conv})으로 바꿔 드렸어요.` }); });
  },
  left2(e: any) { return this.left(this.openAt(e.until) + 864e5 - Date.now()); },
  more(el: any) {
    if (this._ev === 'puzzle') return this.puzzle(el);
    if (this._ev === 'ap26') return showApGift(el, this, () => { if (el.isConnected) this.more(el); });
    const E = this.lives();
    if (!E.length && !this.PUZ) return showNoEvent(el);
    if (!E.length) { this._ev = 'puzzle'; return this.puzzle(el); }
    const e = E.find((x: any) => x.id === this._ev) || E[0]; this._ev = e!.id;
    showEvent(el, this, e, () => { if (el.isConnected) this.more(el); });
  },
  // ---------- AP26 투표 보상 (이벤트 › 기간 이벤트 › AP26) ----------
  //   투표한 로그인 계정마다 1번 · AP26 1ST ~ 3RD 같은 확률 (서버 ap26_gift — supabase/migrations/20261230000000_fz_ap26.sql)
  //   gift: 서버 상태 { member, voted, open, got, card } · null 아직 모름 · err 연결 안 됨
  gift: null, giftErr: false,
  async giftLoad() {
    this.giftErr = false;
    try {
      if (!$.Cloud.on()) throw new Error('off');
      await $.Cloud.sb();
      this.gift = $.Cloud.user() ? await $.Cloud.call('ap26_gift_state') : { member: false };
      this.giftFix();
    } catch { this.gift = null; this.giftErr = true; }
  },
  // 서버는 카드를 줬는데 응답이 끊겨 화면에 없는 경우: 다시 넣는다
  giftFix() {
    const c = this.gift && this.gift.card, F = Fantasy.on() && Fantasy.F(); if (!c || !F || !FzDraw.on() || F.cards.some((x: { uid: number }) => x.uid === c.u)) return;
    const got = FzDraw.cards([c]); if (got.length) { Fantasy.gain(got); this.save(); $.UI.toast(`${got[0].name} AP26 카드를 다시 받아 왔습니다`, 3500); }
  },
  async giftOpen(after?: () => void) {
    if (this._gb) return; this._gb = 1;
    try {
      if (!FzDraw.on()) { $.UI.toast('서버와 연결된 판타지에서 받을 수 있습니다', 3500); return; }
      await Wallet.flush(true);
      const d = await FzSrv.call('ap26_gift');
      if (!d || !d.ok) { FzDraw.fail(d); await this.giftLoad(); return; }
      const cs = FzDraw.cards(d.cards); this.gift = { ...this.gift, got: true, card: d.cards[0] };
      PackFX.sfx('open'); Fantasy.gain(cs); this.save();
      Packs.play(Packs.mk('ap26-vote'), cs, () => after?.());
    } catch (e) { FzDraw.fail(null, e); await this.giftLoad(); }
    finally { this._gb = 0; after?.(); }
  },
  // 이벤트 › 기간 이벤트 › 2026 한 해를 돌아보며 (RS27 옆 탭). 퀘스트 · 조각 · 보상은 puzzle.ts
  puzzle(el: any) {
    this._ev = 'puzzle'; if (Fantasy.on()) this.puzP();
    showPuzzle(el, this, () => { if (el.isConnected) this.more(el); }); this._pzEl = el;
  },
  // 미션 보상 받기 (b: 누른 단추)
  claim(e: any, kind: any, i: any, b: any, redraw: any) {
    const X = this.st(e.id), m = e[kind][i]; if (this.mState(e, X, kind, i) !== 'ok') return;
    if (Fantasy.srvNo()) return;
    if (FzSrv.on()) { b.disabled = true; return FzSrv.claim(e.id, kind, i, X, m, redraw); }   // 서버가 미션 보상을 준다
    (kind === 'daily' ? X.d : X.w).got[i] = 1;
    if (kind === 'daily' && m.k === 'all') X.w.c.days = (X.w.c.days || 0) + 1;
    if (m.tok) { X.tok += m.tok; $.UI.toast(`미션 보상 🎟 +${m.tok}`); }
    this.save(); this.badge();
    if (m.pack) return this.openPack(m.pack, redraw);
    redraw();
  },
  // 이벤트 상점: 지금까지 산 개수 (이벤트 기간 한도 once · 주간 한도 lim) · 사기
  bought(X: any, it: any) { return it.once ? (X.once[it.id] || 0) : (X.buy.n[it.id] || 0); },
  buyItem(e: any, it: any, b: any, redraw: any) {
    if (!this.live(e.id)) return;
    const X = this.st(e.id), n = this.bought(X, it); if (n >= (it.once || it.lim)) return; if (X.tok < it.tok) return $.UI.toast('이벤트 토큰이 부족합니다');
    if (Fantasy.srvNo()) return;
    if (FzSrv.on()) return FzSrv.buy(e.id, it, X, b, redraw);   // 서버가 토큰을 빼고 한도를 센다
    X.tok -= it.tok; if (it.once) X.once[it.id] = n + 1; else X.buy.n[it.id] = n + 1;
    if (it.prot) { Fantasy.F().prot = (Fantasy.F().prot || 0) + it.prot; this.save(); $.UI.toast(`강화 보호권 +${it.prot}`); return redraw(); }
    this.save(); this.openPack(it.pack, redraw);
  },
  // 교환: RS27 카드 → 이벤트 토큰(진행 중일 때) 또는 강화 보호권. 주전 · 강화한 카드는 빼고 고른다
  trade(el: any) { showTrade(el, this, () => { if (el.isConnected) this.trade(el); }); },
  tradeOf(c: any) { return this.ev('rs27').trade.find(([m]: any) => c.ovr >= m); },   // [기준 OVR, 토큰, 보호권]
  exchange(c: any, how: any, redraw: any) {
    const F = Fantasy.F(); this._arm = null; if (!F.cards.includes(c) || Object.values(F.lineup || {}).includes(c.uid)) return;
    const [, tk, pr] = this.tradeOf(c), tok = how === 'tok' && this.live('rs27');
    if (Fantasy.srvNo()) return;
    if (how === 'prot' && !pr) return;
    if (FzSrv.on()) return FzSrv.trade(c, how, redraw);   // 서버가 토큰 · 보호권을 준 뒤 카드를 뺀다
    F.cards = F.cards.filter((x: any) => x !== c); delete Fantasy._cl['fz-' + c.uid]; F.staff = F.staff.filter((x: any) => x !== c.uid);
    if (tok) { this.st('rs27').tok += tk; $.UI.toast(`${c.name} RS27 → 🎟 +${tk}`); } else { F.prot = (F.prot || 0) + pr; $.UI.toast(`${c.name} RS27 → 🛡 강화 보호권 +${pr}`); }
    try { typeof $.Act !== 'undefined' && $.Act.ev('trade', tok ? 'token' : 'prot', 1, 0, `교환 · RS27 ${c.name} (OVR ${c.ovr}) → ${tok ? `이벤트 토큰 🎟 ${tk}` : `강화 보호권 ${pr}장`}`); } catch (x: any) {}
    if ($.App.careerActive) $.SaveSystem.commit(); else this.save();
    redraw();
  },
} as Dict);
// 안 받은 보상 표시: 이벤트 메뉴 글씨 오른쪽 위 빨간 점 (오늘 일일보상 · 안 쓴 쿠폰). 해당 탭에도 점
FzEvent.todo = function () {
  if (!Fantasy.on()) return {};
  const F = $.App.state.fantasy || {}, D = F.daily || {}, used = ($.App.state && $.App.state.coupons) || {}, t = this.today();
  const daily = !(D.days || {})[this.rday()], coupon = Object.entries($.Coupon.LIST).some(([k, c]: any) => !c.hidden && !c.infinite && !(k[0] === '#' ? Object.keys(used).some((u) => typeof $.LMHash === 'function' && '#' + $.LMHash(u) === k) : used[k]) && (!c.until || c.until >= t));
  return { daily, coupon, more: this.EVS.some((e: any) => this.claimable(e.id)) || this.claimable('puz') };
};
FzEvent.badge = function () {
  const T = this.todo(), any = T.daily || T.coupon || T.more;
  document.querySelectorAll('a[href^="#event-"]').forEach((a) => {
    const tab = a.getAttribute('href')!.slice(7), top = a.classList.contains('tb-link');   // tb-link = 대메뉴 '이벤트'
    a.classList.toggle('fe-dot', top ? !!any : !!T[tab]);
  });
};
// 메인 메뉴 오른쪽(설정 옆): 코인 · 강화 보호권 상시 표시 (판타지 모드)
FzEvent.wallet = function () {
  const sb = document.getElementById('sidebar'); if (!sb) return;
  let w = document.getElementById('fz-wallet');
  if (!Fantasy.on() || !$.App.state.fantasy) { if (w) w.remove(); return; }
  if (!w) { w = document.createElement('a'); w.id = 'fz-wallet'; (w as any).href = '#fantasy-shop'; w.title = '보유 코인 · 강화 보호권 (누르면 팩 상점)'; sb.appendChild(w); }
  const F = $.App.state.fantasy, txt = F.admin ? '🪙 ∞ · 🛡 ∞' : `🪙 ${(F.coins || 0).toLocaleString()} · 🛡 ${F.prot || 0}`;
  if (w.dataset.t !== txt) { w.dataset.t = txt; w.innerHTML = F.admin ? '<span>🪙 ∞</span><span>🛡 ∞</span>' : `<span>🪙 ${(F.coins || 0).toLocaleString()}</span><span>🛡 ${F.prot || 0}</span>`; }
};
setInterval(() => { try { FzEvent.badge(); FzEvent.wallet(); } catch (e: any) {} }, 700);
$.Views['event-daily'] = (el: any) => FzEvent.daily(el);
$.Views['event-trade'] = (el: any) => FzEvent.trade(el);
$.Views['event-coupon'] = (el: any) => FzEvent.coupon(el);
$.Views['event-more'] = (el: any) => FzEvent.more(el);
$.Views['event-puzzle'] = (el: any) => { FzEvent._ev = 'puzzle'; FzEvent.more(el); };
$.Views['fantasy-history'] = (el: any) => $.Views['club-history'](el);
}
