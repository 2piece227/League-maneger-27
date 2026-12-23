// 판타지 상대 팀 (옛 js/fzai.js)
import type { Dict } from '../../engine/types';
import type { Player, Team } from '../../types/game';
import { openCardVersus } from '../../ui/react';
import { $ } from './env';
import { Fantasy } from './club';

export const FzAI: Dict = {
  OFF: { LCK: 1, LPL: 0, LEC: -2, LCS: -4 }, GAP: 3,
  // 후반 난이도 (2026-12-24, 목표 승률 50~60%): 내 주전 평균이 FROM을 넘으면 SPAN에 걸쳐 서서히 켜진다. 그 아래(초반)는 예전 그대로
  //   GAP: 상대 순위마다 약해지는 폭 3 → 1.5 · STEP: 한 주에 최대 2강 · F.aiX: 최근 승률이 HI를 넘으면 매주 +1, LO보다 낮으면 −1 (0 ~ MAX)
  LATE: { FROM: 85, SPAN: 10, GAP: 1.5, STEP: 2, HI: .6, LO: .5, MAX: 5 },
  A() { const F = Fantasy.F(); return (F.ai ||= {}); },
  lv(p: Player) { return (p && Fantasy.on() && this.A()[p.id]) || 0; },
  base(p: Player) { return p._fzUp != null && p.ovr === p._fzOvr ? p._fzBase : p.ovr; },

  // 강화분을 OVR에 얹는다 (Squad.apply 뒤 · 하루마다). 여러 번 불러도 한 번만 얹힌다
  apply() {
    if (!Fantasy.on() || !$.App.db) return;
    const A = this.A(), my = Fantasy.F().team;
    const one = (p: Player) => {
      if (!p || p.fz || p.role === 'COACH' || p.ovr == null) return;
      const lv = A[p.id] || 0; if (!lv && p._fzUp == null) return;
      const b = this.base(p), up = Fantasy.UP[lv] || 0;
      p._fzBase = b; p._fzUp = up; p.ovr = p._fzOvr = b + up; p.lv = lv;
    };
    $.App.db.teams.forEach((t) => { if (t.id !== my) [...t.players, ...(t.cl || [])].forEach(one); });
    (($.App.db.free || {}).players || []).forEach(one);
  },

  // 모자란 OVR → 강화 단계 (목표를 넘지 않는 가장 높은 단계)
  need(d: number) { if (d <= 0) return 0; let i = 0; while (i < 10 && Fantasy.UP[i + 1] <= d) i++; return i; },
  monday(d: string) { const t = new Date(d + 'T00:00:00Z'), w = (t.getUTCDay() + 6) % 7; return $.Store.addDays(d, -w); },

  week() {
    if (!Fantasy.on() || !$.App.db) return;
    const F = Fantasy.F(), today = $.Clock.today(), wk = this.monday(today);
    if (F.aiWk === wk) return; F.aiWk = wk;
    const my = $.App.db.teams.find((t) => t.id === F.team); if (!my) return;
    const M = Fantasy.avg(Fantasy.starters(my));
    // 연패 보호: 최근 10경기 승률이 40% 아래면 목표 −2, 80% 위면 +2
    const fm = typeof $.Match !== 'undefined' ? $.Match.form(my.id, 10) : [], wr = fm.length >= 5 ? fm.filter((x: string) => x === 'W').length / fm.length : .6;
    const Z = this.LATE, late = Math.max(0, Math.min(1, (M - Z.FROM) / Z.SPAN));
    F.aiX = late && fm.length >= 5 ? Math.max(0, Math.min(Z.MAX, (F.aiX || 0) + (wr > Z.HI ? 1 : wr < Z.LO ? -1 : 0))) : late ? F.aiX || 0 : 0;
    const adj = (wr < .4 ? -2 : wr > .8 ? 2 : 0) * (1 - late) + F.aiX * late, gap = this.GAP - (this.GAP - Z.GAP) * late;
    // 대상: 내 리그 + 내가 나가는 (곧 열리는) 국제대회 참가 팀
    const ids = new Set($.App.db.teams.filter((t) => t.league === my.league).map((t) => t.id)), b = $.App.state.brk || {};
    ($.Schedule.events || []).filter((e) => e.league === 'INTL' && !e.past && (b[e.id] || []).includes(my.id) && today <= e.end && $.Store.addDays(today, 14) >= e.start)
      .forEach((e) => (b[e.id] || []).forEach((id: any) => ids.add(id)));
    ids.delete(my.id);
    const A = this.A(), ups: any[] = [];
    const byLg: Dict = {};
    $.App.db.teams.filter((t) => ids.has(t.id)).forEach((t) => (byLg[t.league] ||= []).push(t));
    Object.entries(byLg).forEach(([lg, ts]) => {
      const st = (t: Team) => Fantasy.starters(t), bavg = (t: Team) => { const s = st(t); return s.length ? s.reduce((a: number, p: Player) => a + this.base(p), 0) / s.length : 0; };
      ts.sort((x: Team, y: Team) => bavg(y) - bavg(x)).forEach((t: Team, i: number) => {
        const tgt = M + (this.OFF[lg] ?? -2) + adj - gap * i;
        st(t).forEach((p: Player) => {
          const want = this.need(tgt - this.base(p)), cur = A[p.id] || 0;
          if (want > cur) { const to = Math.min(want, cur + (late ? Z.STEP : 1)); A[p.id] = to; ups.push([t, p, to]); }
        });
      });
    });
    this.apply();
    if (ups.length) {
      const top = ups.sort((x: any, y: any) => y[2] - x[2]).slice(0, 8);
      $.Inbox.push({ from: { name: '판타지 리그', role: 'board' }, subject: `이번 주 상대 팀 강화 소식 — ${ups.length}명 강화`, priority: 'normal', link: 'match-next',
        body: `내 팀 주전 평균 OVR ${M.toFixed(1)}에 맞춰 상대 팀들이 카드를 강화했습니다.\n\n${top.map(([t, p, lv]: any) => `· ${t.short || t.name} ${p.name} (${p.role}) → +${lv}`).join('\n')}${ups.length > top.length ? `\n· 외 ${ups.length - top.length}명` : ''}\n\n경기 전 화면에서 라인별 카드를 비교할 수 있습니다.` });
    }
  },

  // ---------- 경기 전 카드 비교 ----------
  cardOf(p: Player, t: Team) {
    if (p.fz) { const c = Fantasy.card(p.fz); if (c) return Fantasy.view(c); }
    return { id: p.id, name: p.name, role: p.role, ovr: p.ovr, lv: p.fz ? 0 : this.lv(p), photo: p.photo, nation: p.nation, team: t, league: t.league, trait: null };
  },
  odds(a: number, b: number) { return Math.max(1, Math.min(99, Math.round(100 / (1 + Math.exp(-(a - b) / 4))))); },   // 대략 — 평균 OVR 차이만 본다
  versus(my: Team, opp: Team) {
    const L = $.Draft.lineup(my), R = $.Draft.lineup(opp), av = (l: Player[]) => Fantasy.avg(l.filter(Boolean)), ma = av(L), oa = av(R);
    return { L, R, ma, oa, pct: this.odds(ma, oa) };
  },
  _shown: {},
  // 경기로 → 밴픽 전에 한 번 카드 비교
  preMatch(go: any) {
    const m = $.Season.today(), my = $.Roster.team(); if (!m || !my) return go();
    const opp = $.App.db.teams.find((t) => t.id === (m.t1 === my.id ? m.t2 : m.t1));
    if (!opp || this._shown[m.id] || $.Draft.st()) return go();
    this._shown[m.id] = 1;
    openCardVersus(my, opp, [{ label: '나중에', onClick: () => { if ($.Router.current() === 'match-draft') $.Router.go('match-next'); } }, { label: '밴픽 시작', primary: true, onClick: () => { setTimeout(go, 0); } }]);
  },
};

export function install() {

// 연결: Squad.apply 뒤(Fantasy.inject) · 하루마다(Fantasy.daily) · 경기로(Draft.matchDay)
(() => {
  const inj = Fantasy.inject; Fantasy.inject = function (...a: any[]) { const r = inj.apply(this, a); try { FzAI.apply(); } catch (e: any) { console.warn('[fzai]', e); } return r; };
  const dly = Fantasy.daily; Fantasy.daily = function (...a: any[]) { const r = dly.apply(this, a); try { FzAI.week(); FzAI.apply(); } catch (e: any) { console.warn('[fzai]', e); } return r; };
  const md = $.Draft.matchDay; $.Draft.matchDay = function (...a: any[]) {
    if (!Fantasy.on() || $.Draft.missing().length) return md.apply(this, a);
    FzAI.preMatch(() => md.apply($.Draft, a));
  };
})();
}
