// 훈련 (옛 js/trainui.js)
import { showTeamTraining } from '../react';
import { $ } from './env';

export function install() {
// 훈련 화면 개편 + 코치에게 맡기기, 다음 상대 확정 알림
//   팀 훈련: 위 팔레트에서 활동을 고르고 칸을 눌러 칠한다 (예전에는 칸을 누를 때마다 활동이 돌아가며 바뀌었다). 요일마다 이번 주 경기 · 스크림 · 일정 표시
//   코치에게 맡기기: 매일 시기(스토브 · 시즌 · 결전 주간)와 피로를 보고 코치가 주간 계획을 고르고, 개인 훈련(집중 분야 · 강도)도 정한다
//   다음 상대 확정: 플레이오프 · 국제대회에서 우리 다음 경기 상대가 정해지면 진행을 멈추고 알린다 (상위 시드라 기다리는 경우 등)
(() => {
  const T = $.Training;
  // ---------- 코치에게 맡기기 ----------
  T.autoPick = function () {
    const today = $.Clock.today(), F = this.st(), my = $.App.state.teamId;
    if (typeof $.Market !== 'undefined' && $.Market.stove(today)) return ['stove', '비시즌이라 쉬면서 개인 기량을 다집니다'];
    const nx = $.Schedule.next(my, today), e = nx && $.Schedule.eventOf(nx), soon = nx && $.Fmt.daysBetween(today, nx.t.slice(0, 10)) <= 7;
    if (soon && e && (e.kind === 'playoffs' || e.kind === 'intl' || e.league === 'INTL')) return ['big', '중요한 경기가 다가와 스크림 · 리뷰 위주로 갑니다'];
    if (F.fat > 62) return ['light', '피로가 쌓여 저녁 스크림을 휴식으로 바꿨습니다'];
    return ['season', '정규 시즌 기본 계획입니다'];
  };
  T.PRESETS.light = { label: '회복 주간 (피로 관리)', grid: T.PRESETS.season.grid.map((r: string) => r.split(',').map((a: string, i: number) => i === 2 && (a === 'scrim' || a === 'soloq') ? 'rest' : a).join(',')) };
  const plan = T.plan.bind(T);
  T.plan = function () {
    const s = plan();
    if (s.auto) { const [k, why] = this.autoPick(); if (s.preset !== k || !s.grid) { s.preset = k; s.grid = this.PRESETS[k].grid.map((r: string) => r.split(',')); } s.why = why; }
    return s;
  };
  // 개인 훈련 자동: 가장 약한 능력치 묶음을 집중, 컨디션이 낮으면 가볍게
  T.GROUP_FOCUS = { physical: 'mechanics', macro: 'macro', mental: 'mental', role: 'lane' };
  T.autoInd = function () {
    const t = $.Roster.team(), s = ($.App.state.individual ||= {}); if (!t) return;
    t.players.filter((p) => p.role !== 'COACH').forEach((p: any) => {
      const A = p.attributes || {}, avg = (g: any) => { const v = Object.values(A[g] || {}).filter((x: any) => typeof x === 'number'); return v.length ? v.reduce((a: number, b: any) => a + b, 0) / v.length : 99; };
      const g = Object.keys(this.GROUP_FOCUS).sort((a, b) => avg(a) - avg(b))[0], cond = ($.Cond.st().f[p.id] || 0);
      s[p.id] = { ...(s[p.id] || {}), focus: this.GROUP_FOCUS[(g as any)] || 'teamfight', int: cond < -.3 ? 'low' : cond > .3 ? 'high' : 'mid' };
    });
  };
  const daily = T.daily.bind(T);
  T.daily = function (today: string) { const s = this.plan(); if (s.auto && this.dayIdx(today) === 0) this.autoInd(); return daily(today); };

  // ---------- 팀 훈련 화면: ui/react/screens/training/Training.tsx ----------
  T.brush = 'scrim';
  T.weekInfo = function () {
    const today = $.Clock.today(), mon = $.Store.addDays(today, -this.dayIdx(today)), my = $.App.state.teamId;
    return this.DAYS.map((d: string, j: number) => {
      const day = $.Store.addDays(mon, j), m = $.Schedule.forTeam(my).find((x) => x.t.slice(0, 10) === day), sc = ($.App.state.scrims || []).find((x) => x.on === day && x.status === 'accepted');
      const ev = typeof $.Away !== 'undefined' && $.Away.teamOn(day);
      return { day, today: day === today, tag: m ? `vs ${($.Schedule.opponent(m, my) || {}).short || '?'}` : ev ? '일정' : sc ? `스크림 ${($.Schedule.team(sc.team) || {}).short || ''}` : '', kind: m ? 'match' : ev ? 'ev' : sc ? 'scrim' : '' };
    });
  };
  T.schedule = async function (el: HTMLElement) { await $.Portal.ready; showTeamTraining(el, this); };
  // ---------- 다음 상대 확정 알림 ----------
  $.Engine.on((today: string) => {
    try {
      const my = $.App.state.teamId; if (!my || $.App.state.unemployed || !$.Schedule.matches) return;
      const S = ($.App.state.oppSeen ||= { init: false, ids: {} });
      const L = $.Schedule.forTeam(my).filter((m) => m.t1 && m.t2 && m.t.slice(0, 10) >= today && !$.Season.st()[m.id]);
      if (!S.init) { L.forEach((m) => { S.ids[m.id] = m.t1 + m.t2; }); S.init = true; return; }
      L.forEach((m) => {
        const k = m.t1 + m.t2; if (S.ids[m.id] === k) return; S.ids[m.id] = k;
        const e = $.Schedule.eventOf(m); if (!e || !(e.kind === 'playoffs' || e.kind === 'intl' || e.league === 'INTL' || /po|playoff|final/i.test(e.base || ''))) return;
        const o = $.Schedule.opponent(m, my); if (!o) return;
        $.Inbox.push({ from: { name: '분석관', role: 'coach' }, subject: `다음 상대 확정 — ${o.name}`, priority: 'urgent', stop: true, link: 'match-next',
          body: `${e.label || ''} 다음 경기 상대가 ${$.Sim.josa(o.name, '으로', '로')} 정해졌습니다.\n\n${$.Fmt.dayLabel(m.t.slice(0, 10))} · ${m.bo ? `${m.bo}판 ${Math.ceil(m.bo / 2)}선승` : ''}\n\n상대 분석과 훈련 계획을 점검해 보세요.` });
      });
    } catch (e: any) { console.warn('[oppSeen]', e); }
  });
})();
$.Views['training-schedule'] = (el: HTMLElement) => $.Training.schedule(el);
}
