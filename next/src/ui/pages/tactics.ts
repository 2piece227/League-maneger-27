// 전술 회의 (옛 js/tacticsui.js)
import { isSanta } from '../xmas';
import type { DraftState } from '../../draft/types';
import type { Dict } from '../../engine/types';
import { showTactics } from '../react';
import { $ } from './env';

export function install() {
// 전술 화면 (개편): 핵심 세 가지만 고르고, 자세한 지시는 '세부 설정'에 접어 둔다.
//   1) 승리 공식 — 카드 하나가 팀 지시 6가지(교전 · 오브젝트 · 운영 구도 · 공략 라인 · 한타 목표 · 시야)와 포지션별 지시를 한 번에 채운다
//   2) 핵심 선수 — 그 선수 라인을 공략 라인으로 (정글이 그쪽부터 간다)
//   3) 공격성 — 신중 · 보통 · 적극
//   경기 엔진은 예전과 같은 T.team · T.ins · T.roles를 읽는다. 세부 설정을 직접 고치면 T.plan.custom = true (승리 공식을 다시 고르면 초기화)
Object.assign($.Draft, {
  WIN: {
    early: { n: '초반 굴리기', d: '15분 안에 라인과 정글에서 격차를 벌린다. 다이브와 갱킹이 잦다.', team: 'early', ins: { obj: 'top', setup: '14', target: 'carry', vision: 'deep' }, roles: { TOP: 'press', JGL: 'gank', MID: 'roam', BOT: 'press', SUP: 'roam' }, fit: (c: any) => c.early * 1.25 },
    drag: { n: '드래곤 한타', d: '드래곤마다 다섯이 모여 한타를 연다. 앞라인부터 무너뜨린다.', team: 'fight', ins: { obj: 'drag', setup: 'five', target: 'front', vision: 'norm' }, roles: { TOP: 'skirm', JGL: 'obj', MID: 'join', BOT: 'join', SUP: 'vision' }, fit: (c: any) => (c.fight * .6 + c.engage * .5) * 1.15 },
    pick: { n: '끊어 먹기', d: '깊은 시야로 혼자 다니는 적을 잡아 굴린다. 상대 딜러를 노린다.', team: 'snow', ins: { obj: 'drag', setup: '14', target: 'carry', vision: 'deep' }, roles: { TOP: 'skirm', JGL: 'gank', MID: 'roam', BOT: 'join', SUP: 'roam' }, fit: (c: any) => (c.early * .55 + c.pick * .55) * 1.1 },
    split: { n: '스플릿 운영', d: '탑이 사이드를 흔들고, 나머지는 반대편 오브젝트를 노린다.', team: 'bal', ins: { obj: 'top', setup: '131', target: 'front', vision: 'norm' }, roles: { TOP: 'split', JGL: 'obj', MID: 'join', BOT: 'safe', SUP: 'vision' }, fit: (c: any, ts: any) => (ts ? ts.split : .3) * 1.05 + c.late * .15 },
    late: { n: '버티고 후반', d: '라인을 지키며 성장해 3코어 이후 한타로 이긴다. 우리 딜러를 지킨다.', team: 'late', ins: { obj: 'bal', setup: 'five', target: 'peel', vision: 'home' }, roles: { TOP: 'hold', JGL: 'farm', MID: 'farm', BOT: 'safe', SUP: 'protect' }, fit: (c: any) => c.late * 1.2 - c.early * .35 + .15 },
  },
  AGGR: [['safe', '신중', '유리할 때만 싸운다'], ['norm', '보통', '상황을 보고 싸운다'], ['aggr', '적극', '조금 불리해도 먼저 건다']],
  LANE: { TOP: 'top', MID: 'mid', BOT: 'bot', SUP: 'bot', JGL: 'none' },
  winFits(S: DraftState, k: string) {
    const c = $.Style.comp(S.picks[k]!.map((x) => x.c)), top = S.picks[k]!.find((x) => x.role === 'TOP'), ts = top ? $.Style.of(top.c) : null;
    return Object.fromEntries(Object.entries(this.WIN).map(([id, w]: any) => [id, this.pct(w.fit(c, ts))]));
  },
  // 핵심 3가지 → 엔진이 읽는 전술
  applyPlan(S: DraftState, k: string, P: any) {
    const W = (this.WIN as Dict)[P.win] || this.WIN.drag, ins: Dict = { ...W.ins, aggr: P.aggr || 'norm', focus: 'none' }, roles: Dict = { ...W.roles };
    const r = P.key && (S.picks[k]!.find((x) => x.pid === P.key) || {}).role;
    if (r === 'JGL') roles.JGL = P.win === 'late' ? 'farm' : P.win === 'early' || P.win === 'pick' ? 'invade' : 'obj';
    else if (r) { ins.focus = (this.LANE as Dict)[r]; if (r !== 'SUP' && P.win === 'early') roles[r] = 'press'; if (r === 'BOT' && P.win !== 'early') roles.SUP = 'protect'; }
    return { team: W.team, ins, roles, plan: { ...P, custom: false } };
  },
  // 코치 추천: 적합도 1위 승리 공식 (역량이 낮으면 가끔 2위) · 숙련이 가장 높은 선수 · 조합에 맞는 공격성
  recPlan(S: any, k: any) {
    const f = Object.entries(this.winFits(S, k)).sort((a: any, b: any) => b[1] - a[1]), r20 = this.coachR(S, k) / 20;
    const win = ($.G.rand(S.id + 'win' + k, 'tac') < (1 - r20) * .5 && f[1] ? f[1] : f[0])![0];
    const pl = this.plan(S, k), c = $.Style.comp(S.picks[k].map((x: any) => x.c));
    let key: any = null;
    if (pl && pl.focus) { const r = ({ top: 'TOP', mid: 'MID', bot: 'BOT' } as Dict)[pl.focus], x = S.picks[k].find((y: any) => y.role === r); key = x && x.pid; }   // 라커룸에서 정한 공략 라인
    if (!key) key = (S.picks[k].filter((x: any) => x.pid && x.role !== 'SUP').map((x: any) => { const p = $.Player.find(x.pid)?.p, m = this.mast(p, x.c); return { pid: x.pid, v: m.m + (m.sig ? 5 : 0) + (p ? (p.ovr || 70) / 10 : 0) }; }).sort((a: any, b: any) => b.v - a.v)[0] || {}).pid || null;
    const aggr = c.early > .55 ? 'aggr' : c.late > .55 && c.early < .45 ? 'safe' : 'norm';
    return { win, key, aggr };
  },
  tacLine(S: DraftState, k: string, P: any) {   // 코치 한 줄: 이 승리 공식이 왜 맞는지 / 왜 무리인지
    const fit = this.winFits(S, k)[P.win], W = (this.WIN as Dict)[P.win], who = P.key && $.Player.find(P.key)?.p;
    const base = fit >= 60 ? `'${W.n}'은(는) 이 조합과 잘 맞습니다.` : fit >= 42 ? `'${W.n}'도 가능하지만 조합이 딱 맞지는 않습니다.` : `'${W.n}'은(는) 이 조합으로는 무리입니다. 다른 공식을 권합니다.`;
    return base.replace('은(는)', this.J(W.n, '은', '는')) + (who ? ` ${who.name} 선수를 중심으로 풀겠습니다.` : '');
  },
} as Dict);

(() => {
  const init0 = $.Draft.initTactics;
  $.Draft.initTactics = function (S: DraftState) {
    init0.call(this, S);
    if (!S.us) return;
    S.recPlan = this.recPlan(S, S.us); S.rec = this.applyPlan(S, S.us, S.recPlan);
    S.tactics[S.us] = JSON.parse(JSON.stringify(S.rec));
  };
})();

Object.assign($.Draft, {
  setResult(S: DraftState) { return (S.series.games.find((x: any) => x.game === S.game) || {}).result || null; },
  // online: 온라인 대련에서 다르게 보이는 것 (ui/react/screens/match/DraftTactics.tsx)
  tacticsView(el: HTMLElement, S: DraftState, online: any) {
    this.stop();
    const us = S.us; let T = S.tactics[us!];
    if (!T.plan) { S.recPlan ||= this.recPlan(S, us); const keep: Dict = { ...T }; T = S.tactics[us!] = { ...this.applyPlan(S, us, S.recPlan), ...(keep.team ? { team: keep.team, ins: this.insOf(keep), roles: keep.roles } : {}) }; T.plan.custom = !!keep.team; }   // 예전 저장
    if (!S.rec || !S.rec.plan) { S.recPlan ||= this.recPlan(S, us); S.rec = this.applyPlan(S, us, S.recPlan); }
    T.ins = this.insOf(T);
    showTactics(el, S, (kind, v, key) => this.tacAct(el, S, kind, v, key), online);
  },
  // 전술 화면에서 누른 것. kind: swap 챔피언 바꾸기 · win 승리 공식 · key 핵심 선수 · aggr 공격성 · ins 세부 지시(key 항목) · role 포지션 지시(key 포지션) · rec · ok · watch · done · nextset
  tacAct(el: HTMLElement, S: DraftState, kind: string, v: string, key: any) {
    const us = S.us, T = S.tactics[us!], I = T.ins, P = T.plan, set = (P2: any) => { S.tactics[us!] = this.applyPlan(S, us, P2); };
    if (kind === 'swap') {   // 픽창 스왑: 챔피언만 바꾼다 (선수 · 라인은 그대로)
      if (!this._swap) this._swap = v; else if (this._swap === v) this._swap = null;
      else { const PK = S.picks[us!], a = PK!.find((x: any) => x.role === this._swap), c = PK!.find((x: any) => x.role === v); if (a && c) [a.c, c.c] = [c.c, a.c]; this._swap = null; if (!P.custom) set(P); }
    }
    else if (kind === 'win' || kind === 'key') set({ ...P, [kind]: v });
    else if (kind === 'aggr') { if (P.custom) { T.ins = { ...I, aggr: v }; T.plan.aggr = v; } else set({ ...P, aggr: v }); }
    else if (kind === 'ins') { T.ins = { ...I, [key]: v }; T.plan.custom = true; if (key === 'aggr') T.plan.aggr = v; }
    else if (kind === 'role') { T.roles[key] = v; T.plan.custom = true; }
    else if (kind === 'rec') S.tactics[us!] = JSON.parse(JSON.stringify(S.rec));
    else if (kind === 'watch') return $.Live.start(S);
    else if (kind === 'ok') { if (!this.confirm(S)) return; return $.Live.start(S); }
    else if (kind === 'done') { const real = S.official || S.scrim; $.App.state.draft = null; return real ? $.Router.go(S.official ? 'portal-overview' : isSanta(S.scrim) ? 'event-more' : 'training-scrims') : this.render(el); }
    else if (kind === 'nextset') { const my = this.side(S, us), ot = this.side(S, us === 'B' ? 'R' : 'B'), lost = this.setResult(S).win !== my.id; this.start({ opp: ot.id, side: lost ? 'B' : 'R', mode: S.mode0 || S.mode, bo: S.series.bo, key: S.official ? S.series.key : null, continueSeries: true }); return this.render(el); }
    this.tacticsView(el, S);
  },
} as Dict);
}
