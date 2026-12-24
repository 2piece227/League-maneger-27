// 계약 현황 (옛 js/contracts-ui.js)
import type { Dict } from '../../engine/types';
import type { Player, PlayerHit, Team } from '../../types/game';
import { showContracts } from '../react';
import { $ } from './env';

export function install() {
// 계약 현황 (계약 v2 4단계, 0.3.18): FM식 한 화면 — 위 KPI · 처리할 일 · 계약 표(정렬 · 필터) · 약속 · 만료 타임라인
//   예전 화면(선수 카드 격자)은 위험한 순서로 카드만 늘어놓아, 이번에 처리할 사람과 전체 그림이 한눈에 안 보였다
//   코칭스태프 재계약도 협상 테이블 모양으로 (연봉 · 기간만, 바이아웃 없음)
const CView: Dict = {
  f: 'all', sort: 'risk', dir: 1,
  M: (v: any) => $.Player.money(v), esc: (s: any) => $.UI.esc(String(s ?? '')),
  lvl(p: Player) { return p.role === 'COACH' ? '코치' : p.level === 'cl' ? '2군' : p.level === 'academy' ? '아카데미' : p.sub ? '1군 후보' : '1군 주전'; },
  rows(t: Team) {
    const all = [...t.players, ...(t.cl || []), ...(t.staff || [])];
    return all.map((p: Player) => {
      const c = $.Contract.of(p, t), d = c.end ? $.Fmt.daysBetween($.Clock.today(), $.Contract.due(c.end)) : null, st = p.role === 'COACH' ? null : $.Persona.stance(p, t);
      const pre = ($.App.state.preAI || {})[p.id], prot = typeof $.Prospect !== 'undefined' && p.role !== 'COACH' && $.Prospect.on(p, t);
      const risk = pre ? 4 : p.role !== 'COACH' && $.Contract.starter(p) && c.buyout && !prot ? 3 : d != null && d <= 60 ? 2 : st && ['leave', 'market'].includes(st.k) ? 1 : 0;
      return { p, c, d, st, pre, prot, risk, sal: c.salary || 0 };
    });
  },
  // 화면에 보일 것: 요약(k) · 처리할 일 · 시즌별로 풀리는 연봉 · 계약 표 · 유망주 보호 · 약속
  data() {
    const t = $.Roster.team(), R: any[] = this.rows(t), M = $.Player.money.bind($.Player), byDay = (a: any, b: any) => a.d - b.d;
    const players = R.filter((x: any) => x.p.role !== 'COACH'), exposed = players.filter((x: any) => x.risk === 3), soon = players.filter((x: any) => x.d != null && x.d <= 60);
    const guards = $.Prospect.mine(), guarded = guards.map((id: string) => $.Player.find(id)).filter(Boolean).map((h: PlayerHit) => h.p);
    const k = { total: players.filter((x: any) => x.p.level !== 'cl').reduce((s: number, x: any) => s + x.sal, 0), limit: $.Club.budget(t) * .65, soon: soon.length, exposed: exposed.length,
      protected: guards.length, preIn: Object.keys($.App.state.pre || {}).length, preOut: players.filter((x: any) => x.pre).length };
    const held = Object.values($.Contract.st().neg || {}).filter((S: any) => $.Neg.held(S)).map((S: any) => ({ S, h: $.Player.find(S.pid) })).filter((x) => x.h);
    const todo = [
      ...R.filter((x: any) => x.pre).map((x: any) => ({ cls: 'bad', p: x.p, text: `${$.Sim.josa(($.App.db.teams.find((y) => y.id === x.pre.team) || {}).short || '다른 팀', '과', '와')} 사전 계약 합의 — 계약이 끝나면 떠납니다` })),
      ...held.map(({ S, h }) => ({ cls: 'good', p: h!.p, text: `합의 완료 · ${S.hold.replace(/-/g, '.')}까지 사인`, act: 'sign' })),
      ...exposed.map((x: any) => ({ cls: 'warn', p: x.p, text: `주전인데 바이아웃 ${M(x.c.buyout)} 조항 — 다른 구단이 내면 막을 수 없습니다`, act: 'neg' })),
      ...soon.filter((x: any) => !x.pre).sort(byDay).map((x: any) => ({ cls: x.d <= 14 ? 'bad' : 'warn', p: x.p, text: `${x.d < 0 ? '계약 만료 — 오늘 처리됩니다' : x.d === 0 ? '계약 만료 오늘' : `계약 만료 ${x.d}일 전`}${x.st ? ` · ${x.st.label}` : ''}`, act: 'neg' })),
      ...$.Lapse.mine().map((x: any) => ({ cls: 'warn', p: x.p, text: `계약 만료 · ${$.Lapse.waits(x.p) ? '우리 제안을 기다리는 중' : '다른 팀 제안도 듣는 중'}`, act: 're' })),
    ];
    const F: Dict = { all: () => true, first: (x: any) => x.p.role !== 'COACH' && x.p.level !== 'cl', cl: (x: any) => x.p.level === 'cl', staff: (x: any) => x.p.role === 'COACH' };
    const key: Dict = { risk: (x: any) => -x.risk * 1e5 + (x.d ?? 9999), name: (x: any) => x.p.name, sal: (x: any) => -x.sal, end: (x: any) => x.d ?? 9999 };
    const list = R.filter(F[this.f]).sort((a: any, b: any) => { const A = key[this.sort](a), B = key[this.sort](b); return (A > B ? 1 : A < B ? -1 : 0) * this.dir; });
    const years: Dict = {}; players.forEach((x: any) => { if (!x.c.end) return; const y = x.c.end.slice(0, 4); (years[y] ||= { year: y, sum: 0, count: 0 }); years[y].sum += x.sal; years[y].count++; });
    const ids = new Set(R.map((x: any) => x.p.id)), promises = ($.App.state.promises || []).filter((x: any) => !x.over && ids.has(x.pid)).map((x: any) => ({ pid: x.pid, strikes: x.strikes, ...this.promise(x) }));
    return { t, k, todo, list, years: Object.keys(years).sort().slice(0, 5).map((y) => years[y]), guarded, promises,
      candidates: [...t.players, ...(t.cl || []), ...(t.academy || [])].filter((p) => p.role !== 'COACH' && $.Prospect.elig(p) && !guards.includes(p.id)) };
  },
  PROMISE: { starter: '주전 보장', rotation: '로테이션 보장', title: '2년 안에 우승 도전', partners: '동료와 함께', title1: '올해 우승 (연봉 양보)', playoff: '플레이오프 진출', rebuild: '리빌딩 · 2년 안 플레이오프' },
  promise(x: any) {
    const mates = () => (x.mates || []).map((id: string) => ($.Player.find(id) || { p: { name: id } }).p.name).join(', ');
    return { text: (this.PROMISE[x.kind] || x.kind) + (x.kind === 'partners' ? ` — ${mates()}` : ''),
      until: x.kind === 'title' ? `${x.due} 시즌까지 리그 3위 안` : x.kind === 'playoff' || x.kind === 'rebuild' ? `${x.due} 시즌까지 플레이오프` : x.due ? `${String(x.due).replace(/-/g, '.')}까지` : '' };
  },
  thank(pid: string) { $.Lapse.thank(pid); },
  // 화면: ui/react/screens/roster/Contracts.tsx
  async render(el: HTMLElement) { await Promise.all([$.Portal.ready, $.Mastery.load(), $.Traits.load()]); showContracts(el, this); },
};
if (typeof $.Views !== 'undefined') $.Views['roster-contracts'] = (el: HTMLElement) => CView.render(el);

  return { CView };
}
