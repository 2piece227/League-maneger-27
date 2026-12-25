// 크리스마스 이벤트 (이벤트 › 기간 이벤트 › 크리스마스): 선물 받기 · 산타와 승부하기. 보상은 서버(fz_xmas_*)가 받은 보상 팩으로 준다
//   산타 팀은 게임 속 팀 명단에 넣지 않는다 (일정 · 순위 · 이적에 섞이지 않게). 'xm-1' ~ 'xm-3' 팀과 'fz-xm…' 선수만 여기서 찾아 준다
import type { Dict } from '../../engine/types';
import type { Player, Team } from '../../types/game';
import { showXmas } from '../../ui/react';
import { isSanta, xmasEvent, xmasNow, xmasWait } from '../../ui/xmas';
import { $ } from './env';
import { Fantasy } from './club';
import { FzDraw } from './draw';
import { FzEvent } from './events';
import { Packs } from './packs';
import { FzSrv } from './server';
import { Wallet } from './wallet';

type Staff = [name: string, draft: number, manage: number, tactic: number, develop: number, traits: string[]];
export interface SantaLevel { n: number; name: string; team: string; short: string; color: string; up: number; ids: string[]; staff: Staff[]; pack: string; cnt: number }
// 첫 번째 코치가 감독. 능력치: DRX는 2022 레거시 값, AP26은 게임 속 값, ICON은 최고 수준으로 정했다
export const SANTA: SantaLevel[] = [
  { n: 1, name: '쉬움', team: '산타 DRX', short: 'DRX', color: '#4b7bff', up: 2, ids: ['lc22-kingen', 'lc22-pyosik', 'lc22-zeka', 'lc22-deft', 'lc22-beryl'], pack: 'pro', cnt: 5,
    staff: [['Ssong', 13, 12, 15, 12, ['macro-god']], ['Mowgli', 14, 10, 11, 9, ['macro-god']], ['Shine', 11, 10, 16, 12, ['big-stage', 'teamfight']]] },
  { n: 2, name: '보통', team: '산타 AP26', short: 'AP26', color: '#d9b65a', up: 4, ids: ['ap26-zeus', 'ap26-canyon', 'ap26-chovy', 'ap26-viper-park-do-hyeon', 'ap26-keria'], pack: 'xmas-ap26', cnt: 1,
    staff: [['Daeny', 20, 17, 19, 16, ['daedaedae']], ['Ryu', 19, 18, 19, 19, ['comeback-will']], ['Homme', 16, 12, 16, 15, ['teamfight']]] },
  { n: 3, name: '어려움', team: '산타 ICON', short: 'ICON', color: '#c8222e', up: 6, ids: ['icon-theshy', 'icon-peanut', 'icon-faker', 'icon-uzi', 'icon-meiko'], pack: 'xmas-top50', cnt: 1,
    staff: [['kkOma', 20, 20, 20, 20, ['macro-god', 'comeback-will']], ['Kim Jeong-soo', 19, 18, 20, 18, ['teamfight']], ['Aaron', 19, 18, 18, 19, ['insight']]] },
];
const LOGO = 'assets/img/xmas/santa-hat.svg', GIFT: [string, number][] = [['pro', 10], ['xmas-top100', 1]];
export const XM_IDS = { LOGO, GIFT };

/** 저장에 남기는 것: gift 선물 받음 · lv 이긴 난이도 · win 서버에 아직 못 알린 승리 · box 받고 아직 안 연 팩 · cards 지금 상대하는 산타 카드 · t 마지막 도전 경기를 시작한 때 · seen 중계로 시작함 */
interface XmasSave { gift?: 1; lv?: number; win?: number; box?: [string, number][]; at?: number; cards?: Dict[]; t?: number; seen?: 1 }
const st = (): XmasSave => (Fantasy.F().xmas ||= {}), peek = (): XmasSave => Fantasy.F().xmas || {};   // peek: 보기만 (저장에 빈 칸을 만들지 않는다)

function cardsOf(L: SantaLevel): Dict[] {
  const P = Packs.pool(), all: Dict[] = [...P.icon, ...(P.ap || []), ...(P.lc || [])];
  return L.ids.map((id) => all.find((c) => c.id === id)).filter((c): c is Dict => !!c).map((c) => ({ ...Fantasy.snap(c), uid: `xm${L.n}${c.role}`, lv: L.up, xm: L.n }));
}
const teams: Record<string, { key: string; t: Team }> = {};
/** 산타 팀 (경기 엔진이 쓰는 모양). 저장해 둔 카드로 만들어 새로고침 뒤에도 이어진다 */
function teamOf(id: string): Team | null {
  const L = SANTA.find((x) => 'xm-' + x.n === id), cards = Fantasy.on() && L && peek().at === L.n && peek().cards; if (!L || !cards) return null;
  const key = cards.map((c: Dict) => c.uid + c.ovr).join() + Fantasy.F().team; if (teams[id] && teams[id]!.key === key) return teams[id]!.t;
  const t = { id, name: L.team, short: L.short, league: 'LCK', color: L.color, logo: LOGO, rep: 5, cl: [], academy: [] } as Dict;
  t.staff = L.staff.map(([name, draft, manage, tactic, develop, traits], i) => { const sid = `xm-c${L.n}${i}`; $.Coach.data[sid] = { draft, manage, tactic, develop, traits, head: !i }; return { id: sid, name, role: 'COACH', team: id }; });
  t.players = cards.map((c: Dict) => Object.assign(Fantasy.clone(c), { team: id, sub: false }));
  teams[id] = { key, t: t as Team }; if (typeof $.Traits !== 'undefined') $.Traits.cache = null;
  return t as Team;
}

export const Xmas = {
  LV: SANTA, GIFT, LOGO,
  state: null as { open: boolean; gift: boolean; lv: number } | null, err: false, busy: false, tab: 'gift' as 'gift' | 'santa',
  save: st, cardsOf, teamOf,
  /** 경기 화면에 띄울 산타 선수들 (특성 표가 쓴다) */
  squad(): { p: Player; t: Team }[] { if (!Fantasy.on() || !peek().at) return []; const t = teamOf('xm-' + peek().at); return t ? t.players.map((p) => ({ p, t })) : []; },
  lv() { return Math.max(this.state ? this.state.lv : 0, peek().lv || 0); },
  gifted() { return this.state ? this.state.gift : !!peek().gift; },
  /** 다음 도전까지 남은 ms. 결과로 건너뛰며 이길 때까지 되풀이하지 못하게, 진 뒤에는 8배속 한 판만큼 지나야 한다. 이미 이긴 난이도는 바로 */
  wait(n: number) { return n > this.lv() ? xmasWait(peek().t) : 0; },
  /** 경기가 시작됨 (새로고침해도 남게 바로 저장) */
  begin(n: number) { if (n <= this.lv()) return; const X = st(); X.t = xmasNow(); X.seen = 1; FzEvent.save(); },
  todo() { return Fantasy.on() && xmasEvent() && (!this.gifted() || !!(peek().box || []).length); },
  async load() {
    this.err = false; if (Fantasy.admin()) { this.state = null; return this.report(); }   // 관리자 모드 저장: 서버 없이 이 저장에만
    try {
      if (!$.Cloud.on() || !FzDraw.on()) throw new Error('off');
      await this.report();
      this.state = await FzSrv.call('fz_xmas_state'); const X = st(); if (this.state!.gift) X.gift = 1; X.lv = this.state!.lv;
    } catch { this.state = null; this.err = true; }
  },
  got(packs: [string, number][]) {   // 받은 보상 팩 목록에도 넣는다: 여기서 안 열어도 팩 상점에서 열 수 있다
    const F = Fantasy.F(), X = st(); FzDraw._gv++;
    packs.forEach(([p, n]) => { (F.gift ||= []).push(...Array(n).fill(p)); (X.box ||= []).push([p, n]); }); FzEvent.save();
  },
  /** 받은 팩을 종류마다 하나씩 차례로 연다 */
  openBox(after: () => void): void {
    const F = Fantasy.F(), X = st(), next = (X.box || [])[0]; if (!next) { FzEvent.save(); return after(); }
    const [id, want] = next, n = Math.min(want, (F.gift || []).filter((g: string) => g === id).length), drop = () => { X.box!.shift(); };
    if (!n) { drop(); return this.openBox(after); }   // 팩 상점에서 이미 열었다
    if (Fantasy.admin()) { drop(); for (let i = 0; i < n; i++) F.gift.splice(F.gift.indexOf(id), 1); return FzEvent.puzOpenMany(id, n, () => this.openBox(after)); }
    let ok = false;
    void FzDraw.ent(id, n, () => { if (ok) this.openBox(after); else after(); }, () => { ok = true; drop(); for (let i = 0; i < n; i++) F.gift.splice(F.gift.indexOf(id), 1); });
  },
  async gift(after: () => void) {
    if (this.busy) return; this.busy = true;
    try {
      if (Fantasy.admin()) { if (st().gift) return; st().gift = 1; this.got(GIFT); this.openBox(after); return; }
      if (!FzDraw.on()) { $.UI.toast('서버와 연결된 판타지에서 받을 수 있습니다', 3500); return; }
      await Wallet.flush(true);
      const d = await FzSrv.call('fz_xmas_gift');
      if (!d || !d.ok) { FzDraw.fail(d); await this.load(); return; }
      st().gift = 1; if (this.state) this.state.gift = true; this.got(d.packs); this.openBox(after);
    } catch (e) { FzDraw.fail(null, e); }
    finally { this.busy = false; after(); }
  },
  /** 이긴 난이도를 서버에 알리고 보상 팩을 받는다 (연결이 끊겼으면 다음에 다시) */
  async report() {
    const X = st(), n = X.win; if (!n) return;
    if (Fantasy.admin()) { delete X.win; this.got([[SANTA[n - 1]!.pack, SANTA[n - 1]!.cnt]]); return; }
    if (!FzDraw.on()) return;
    const d = await FzSrv.call('fz_xmas_win', { p_lv: n }); delete X.win;
    if (d && d.ok) { X.lv = Math.max(X.lv || 0, d.lv); if (this.state) this.state.lv = X.lv; if (d.packs.length) this.got(d.packs); FzEvent.save(); }
    else { X.lv = (d && d.lv) || 0; FzDraw.fail(d); FzEvent.save(); }
  },
  async start(n: number) {
    const L = SANTA[n - 1]; if (!L || n > this.lv() + 1 || !xmasEvent()) return;
    if (this.wait(n)) { $.UI.toast('조금 뒤에 다시 도전할 수 있습니다', 2500); return; }
    await Packs.load(); const cards = cardsOf(L); if (cards.length < 5) { $.UI.toast('산타 팀을 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요', 3500); return; }
    const miss = $.Draft.missing(); if (miss.length) { $.UI.toast('다섯 라인 주전 카드를 먼저 배치해 주세요', 3500); $.Router.go('fantasy-club'); return; }
    const X = st(); X.cards = cards; X.at = n; delete X.seen; $.App.state.draft = null;
    if (typeof $.Traits !== 'undefined') $.Traits.cache = null;   // 같은 날 바꾼 주전의 특성도 새로 읽는다
    $.Draft.start({ opp: 'xm-' + n, side: 'B', mode: 'direct', bo: 1, scrim: 'xmas:' + n });
    $.Router.go('match-draft');
  },
  /** 경기가 끝남 (Scrim.finish 자리). 이긴 난이도가 처음이면 보상 */
  finish(id: string, series: Dict) {
    const n = +id.split(':')[1]!, g = (series.games || []).find((x: Dict) => x.result), won = !!g && g.result.win === $.App.state.teamId;
    if (this.done === series) return won; this.done = series; this.tab = 'santa';
    const X = st(), first = won && n === this.lv() + 1;
    if (first) delete X.t; else if (n > this.lv() && !X.seen) X.t = xmasNow();   // 중계 없이 '결과만 보기'로 끝낸 경기는 여기서부터 센다
    delete X.seen;
    if (first) { X.lv = n; X.win = n; if (this.state) this.state.lv = n; }
    this.last = { n, won, first }; FzEvent.save();
    if (first) void this.report().catch(() => {}).then(() => { if ($.Router.current() === 'event-more') $.Router.go('event-more'); });
    return won;
  },
  done: null as Dict | null, last: null as { n: number; won: boolean; first: boolean } | null,
};

export function install() {
  // 산타 팀 · 선수를 찾는 길 (그 밖의 id는 그대로)
  const santa = (id: unknown): id is string => typeof id === 'string' && /^xm-\d$/.test(id);
  const dt = $.Draft.team; $.Draft.team = function (id: string) { return santa(id) ? teamOf(id) : dt.call(this, id); };
  const sc = $.Schedule.team; $.Schedule.team = function (id: string) { return santa(id) ? teamOf(id) : sc.call(this, id); };
  const pf = $.Player.find; $.Player.find = function (id) { if (typeof id === 'string' && id.startsWith('fz-xm')) return Xmas.squad().find((x) => x.p.id === id) || null; return pf.call(this, id); };
  // 카드 번호 'xm…': 숙련도 · 특성 · 프로필이 내 카드와 같은 길로 찾는다
  const card = Fantasy.card; Fantasy.card = function (uid: number | string) { return typeof uid === 'string' && uid.startsWith('xm') ? (peek().cards || []).find((c) => c.uid === uid) : card.call(this, uid); };
  const show = Fantasy.show; Fantasy.show = function (c: Dict) {
    if (!c.xm) return show.call(this, c);
    const base = c.icon ? Packs.pool().icon.find((x: Dict) => x.id === c.id) || {} : {}; Packs.profile({ ...base, ...this.view(c) }, { attr: this.attrOf(c), base: c.attr });
  };
  const ls = $.Live.start; $.Live.start = function (S: Dict) { if (isSanta(S.scrim)) Xmas.begin(+S.scrim.split(':')[1]!); return ls.call(this, S as never); };
  const find = $.Scrim.find, fin = $.Scrim.finish;
  $.Scrim.find = function (id: string) { return isSanta(id) ? { id, team: 'xm-' + id.split(':')[1], sets: 1 } : find.call(this, id); };
  $.Scrim.finish = function (id: string, series: Dict, ...a: unknown[]) { return isSanta(id) ? Xmas.finish(id, series) : fin.call(this, id, series, ...a); };
  const more = FzEvent.more; FzEvent.more = function (el: HTMLElement) {
    const on = xmasEvent(); if (on && !this._ev) this._ev = 'xmas';
    if (this._ev === 'xmas' && !on) this._ev = null;
    if (this._ev === 'xmas') return showXmas(el, this, Xmas, () => { if (el.isConnected) this.more(el); });
    return more.call(this, el);
  };
  FzEvent.xm = Xmas; FzEvent.xmTodo = () => Xmas.todo();
  const todo = FzEvent.todo; FzEvent.todo = function () { const T = todo.call(this); return Fantasy.on() ? { ...T, more: T.more || Xmas.todo() } : T; };
}
