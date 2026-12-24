// 메타 (옛 js/metaview.js)
import type { Dict } from '../../engine/types';
import type { Team } from '../../types/game';
import { showMeta } from '../react';
import { $ } from './env';

export function install() {
// 메타 화면 (0.5.0): 상태 바 · 티어 / 기록 / 패치 노트 탭 · 주목할 흐름
//   티어는 '우리 팀이 인식하는 메타'(분석력에 따라 실제보다 늦다), 기록은 실제 공식전 픽 · 밴 · 승률
const MetaView: Dict = {
  tab: 'tier', lg: null, scope: 'patch', role: 'ALL', sort: 'pb', sel: null,
  // 포지션별 등급: 그 포지션에서 쓰이는 챔피언을 우리 인식 메타 순으로 S 2 · A 4 · B 6 · C 나머지 (상위 16)
  roleTiers(t: Team = $.Roster.team()) {
    const out: Dict = {};
    $.G.ROLES.forEach((r) => {
      const L = $.Champions.list.filter((ch: any) => ($.Draft.share(ch.id)[r] || 0) >= .15).map((ch: any) => { let v = $.Meta2.seen(t, ch.id) * (.55 + .45 * Math.min(1, $.Draft.share(ch.id)[r] * 1.4)); const x = $.Meta2.sl(ch.id, r); if (x) v = Math.max(v, $.Meta2.seenKey(t, x) * 1.1); return { c: ch.id, v, hot: !!x && ['emerged', 'rising', 'dominant'].includes(x.stage), sec: !!x && x.stage === 'hidden' }; })
        .sort((a: any, b: any) => b.v - a.v).slice(0, 16);
      out[r] = L.map((x: any, i: number) => ({ ...x, t: i < 2 ? 'S' : i < 6 ? 'A' : i < 12 ? 'B' : 'C' }));
    });
    return out;
  },
  flat() { const m: Dict = {}; Object.entries(this.roleTiers()).forEach(([r, L]: any) => L.forEach((x: any) => { m[x.c + '@' + r] = x.t; })); return m; },
  nm(c: any) { return ($.Champions.byId[c] || {}).name || c; },
  ic(c: any, t: any) { const ch = $.Champions.byId[c]; return ch ? `<img src="${ch.icon}" alt="" loading="lazy"${t ? ` title="${$.UI.esc(t)}"` : ''}>` : ''; },
  // 주목할 흐름: 떠오르는 픽 · 분석관 리포트('low' 분석력 낮음 · 'none' 없음 · { 챔피언, 포지션 }) · 이번 패치에서 바뀐 우리 주전의 주력 챔피언
  trends() {
    const t = $.Roster.team(), iq = $.Meta2.iq(t);
    const hint = (() => {
      if (iq < .3) return 'low';
      const hid = $.Meta2.live().find((x: any) => x.stage === 'hidden' && !$.Meta2.knows(t, x)), wk = Math.floor($.Fmt.daysBetween('2026-01-05', $.Clock.today()) / 7);
      if (!hid) return 'none';
      // 약 70%만 정확: 나머지는 엉뚱한 조합을 짚는다
      let c = hid.c, r = hid.role;
      if ($.G.rand($.App.state.seed + ':hint:' + wk, 'mh') > .7) { const L = $.Champions.list.filter((ch: any) => (ch.positions || []).length > 1); const ch = L[Math.floor($.G.rand($.App.state.seed + ':hint2:' + wk, 'mh') * L.length)]; c = ch.id; r = ch.positions.find((p: any) => ($.Draft.share(ch.id)[p] || 0) < .15) || ch.positions[1]; }
      return { c, r };
    })();
    const last = $.Patch.st().list.at(-1), impact: any[] = [];
    if (t && last) t.players.filter((p) => !p.sub).forEach((p) => { const pool = $.Mastery.pool(p.id); $.Patch.changesOf(last).forEach((x: any) => { const e = pool.find((q: any) => q.c === x.c); if (e && e.m >= 12) impact.push({ p, x }); }); });
    return { rising: $.Meta2.rising(), hint, last, impact };
  },
  async render(el: HTMLElement) { await $.Match.ready(); await $.Champions.load(); await $.Stats.load(); showMeta(el, this); },
};
$.Views['match-meta'] = (el: HTMLElement) => MetaView.render(el);
// 지난 패치 대비 등급: 포지션별 등급을 저장
$.Meta2.snapshot = function () { try { this.st().snap = MetaView.flat(); } catch (e: any) { console.warn('[meta]', e); } };
  return { MetaView };
}
