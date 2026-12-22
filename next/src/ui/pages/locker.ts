// 라커룸 (옛 js/lockerui.js)
import type { DraftState } from '../../draft/types';
import type { Dict } from '../../engine/types';
import type { Player, Team } from '../../types/game';
import { flatSeries } from '../../game/flags';
import { seriesAfter } from '../../game/season';
import { showLocker } from '../react';
import * as Res from '../../rules/residency';
import { $ } from './env';

export function install() {
// 라커룸 (개편): 밴픽 · 전술과 같은 전용 화면.
//   왼쪽: 세트 리포트 (결과 · 오브젝트 · 라인 골드 · 선수 평점) + 고른 승리 공식이 얼마나 먹혔나
//   가운데: 회의 (코치 · 선수 대화, 감독의 선택은 카드로)
//   오른쪽: 다음 세트에 가져갈 결정 요약
//   대본 · 효과(script · react · choose · finish)는 locker.js 그대로 쓴다.
Object.assign($.Locker, {
  // 이 세트에 쓴 우리 전술 (밴픽 기록에서)
  usedPlan(L: any) {
    const S = $.App.state.draft, g = S && S.series && S.series.key === L.key ? S.series.games.find((x: DraftState) => x.game === L.game) : null, T = g && g.tactics && g.tactics[L.us];
    return T && T.plan ? T.plan : null;
  },
  // 승리 공식 평가: [잘됨/보통/안됨, 문장]
  planCheck(L: any, P: any) {
    const W = $.Draft.WIN[P.win]; if (!W) return null;
    const m = Math.round(L.t / 60), key = P.key && L.pl.find((x: any) => x.id === P.key);
    let v = 0, txt = '';
    if (P.win === 'early') { const d = L.early.us - L.early.them; v = d >= 3 ? 1 : d <= -2 ? -1 : 0; txt = `15분 전 킬 ${L.early.us} : ${L.early.them}${v > 0 ? ' — 초반을 잡았습니다' : v < 0 ? ' — 초반 주도권을 내줬습니다' : ''}`; }
    else if (P.win === 'drag') { const d = L.drag.us - L.drag.them; v = L.soul === 'us' || d >= 2 ? 1 : L.soul === 'them' || d <= -2 ? -1 : 0; txt = `드래곤 ${L.drag.us} : ${L.drag.them}${L.soul ? ` · 영혼 ${L.soul === 'us' ? '확보' : '내줌'}` : ''}`; }
    else if (P.win === 'pick') { const d = L.kills.us - L.kills.them; v = d >= 6 ? 1 : d <= -4 ? -1 : 0; txt = `킬 ${L.kills.us} : ${L.kills.them}${v > 0 ? ' — 잘 끊어 냈습니다' : v < 0 ? ' — 오히려 우리가 잘렸습니다' : ''}`; }
    else if (P.win === 'split') { const d = L.towers.us - L.towers.them; v = d >= 3 ? 1 : d <= -2 ? -1 : 0; txt = `포탑 ${L.towers.us} : ${L.towers.them}${(L.lanes.TOP || 0) > 800 ? ' · 탑이 앞섰습니다' : ''}`; }
    else if (P.win === 'late') { v = m >= 30 ? (L.won ? 1 : 0) : L.won ? 0 : -1; txt = `${m}분 경기${m >= 30 ? ' — 원하던 후반까지 갔습니다' : ' — 후반까지 못 버텼습니다'}`; }
    const kt = key ? `핵심 ${key.name} 평점 ${key.r.toFixed(1)}${key.r >= 7.5 ? ' — 제 몫을 했습니다' : key.r < 5.5 ? ' — 막혔습니다' : ''}` : '';
    return { n: W.n, v, txt, kt, aggr: ($.Draft.AGGR.find((a: string[]) => a[0] === P.aggr) || [])[1], custom: P.custom };
  },
  // ---------- 팀 토크 (FM식) ----------
  //   선수마다 상태(자신감 · 집중 · 들뜸 · 무덤덤 · 긴장 · 의기소침 · 투지)가 있고, 감독은 대상(팀 · 라인 · 선수) × 톤 × 메시지를 고른다.
  //   반응은 대사 대신 상태 변화 + 짧은 한마디. 효과는 다음 세트 집중(OVR 보정)과 사기에 작게. 같은 선수에게 너무 많이 말하면 역효과.
  ST: { fired: ['투지', 2, 'g'], conf: ['자신감', 1, 'g'], focus: ['집중', 1, 'g'], flat: ['무덤덤', 0, 'n'], cocky: ['들뜸', -1, 'w'], nerv: ['긴장', -1, 'w'], down: ['의기소침', -2, 'b'] },
  TONES: [['calm', '차분하게'], ['firm', '단호하게'], ['passion', '열정적으로'], ['enc', '다독이며']],
  MSG: {
    praise: ['잘했다. 이 흐름 그대로 가자', '네가 오늘 제일 잘했다'],
    keep: ['들뜨지 마라. 아직 안 끝났다', '한 판 이긴 걸로 만족하지 마'],
    demand: ['더 보여줄 수 있잖아', '이번엔 네가 해 줘야 한다'],
    expect: ['다음 판도 이길 거라고 믿는다', '너라면 해낼 거라고 본다'],
    faith: ['한 판 졌다고 끝난 거 아니다', '난 너를 믿는다'],
    disap: ['이건 우리 경기력이 아니다', '오늘 너한테는 실망했다'],
    relax: ['부담 갖지 말고 하던 대로 하자', '결과는 신경 쓰지 말고 네 플레이 해'],
  },
  // 메시지 × 지금 상태 → 반응 점수 (-2 ~ +2)
  FX: {
    praise: { fired: 0, conf: 1, focus: 1, flat: 1, cocky: -1, nerv: 1, down: 0 },
    keep: { fired: 1, conf: 1, focus: 0, flat: 0, cocky: 2, nerv: -1, down: -2 },
    demand: { fired: -1, conf: 1, focus: 1, flat: 2, cocky: 1, nerv: -1, down: -1 },
    expect: { fired: 0, conf: 1, focus: 1, flat: 1, cocky: -1, nerv: -1, down: 0 },
    faith: { fired: 0, conf: 0, focus: 1, flat: 1, cocky: -1, nerv: 2, down: 2 },
    disap: { fired: -1, conf: -1, focus: 0, flat: 1, cocky: 2, nerv: -2, down: -2 },
    relax: { fired: -1, conf: -1, focus: 0, flat: -1, cocky: -1, nerv: 2, down: 1 },
  },
  msgsFor(L: any, solo?: boolean | string) {
    const p = solo && L.pl.find((x: any) => x.id === solo), out = L.won ? ['praise', 'keep', 'demand', 'expect', 'relax'] : ['faith', 'disap', 'relax', 'demand', 'expect'];
    if (!L.won && p && p.r >= 7) out.unshift('praise');   // 지고도 잘한 선수
    if (L.won && p && p.r < 5.6) out.push('disap');
    return out;
  },
  stateOf(L: any, x: any) {
    const m = this.mind(x.id), mo = ($.World.morale() || {})[x.id] || 0, died = (L.early15 || {})[x.id] || 0;
    if (L.won) { if (x.r >= 8 && m.amb >= 14 && !m.vet) return 'cocky'; if (x.r >= 7) return 'conf'; if (x.r < 5.5) return m.calm <= 10 ? 'nerv' : 'flat'; return mo < 0 ? 'flat' : 'focus'; }
    if (x.r < 5.5 || died >= 3) return m.calm <= 10 && !m.iron ? 'down' : 'nerv';
    if (x.r >= 7.5) return m.vet || m.iron ? 'focus' : 'flat';
    return m.calm <= 8 ? 'nerv' : 'flat';
  },
  tt(L: any) {
    if (!L.tt) { const st: Dict = {}; L.pl.filter((x: any) => x.side === L.us).forEach((x: any) => { st[x.id] = this.stateOf(L, x); }); L.tt = { st, st0: { ...st }, n: {}, log: [], line: {}, tone: 'calm', target: 'team' }; }
    return L.tt;
  },
  // 한 선수에게 한 말의 결과 (미리 보기용으로도 쓴다)
  judge(L: any, pid: string, msg: string, tone: string, many: boolean) {
    const T = this.tt(L), m = this.mind(pid), s = T.st[pid], n = T.n[pid] || 0;
    let v = (this.FX as Dict)[msg][s] ?? 0;
    const hard = msg === 'demand' || msg === 'disap' || msg === 'keep';
    if (tone === 'firm' && hard) v += m.iron || m.vet || m.amb >= 14 ? 1 : m.calm <= 9 ? -1 : 0;
    if (tone === 'passion') v = v > 0 ? v + (m.wild || m.young ? 1 : 0) : v - (m.calm <= 10 ? 1 : 0);
    if (tone === 'calm' && v < 0) v += 1;
    if (tone === 'enc' && (msg === 'faith' || msg === 'praise' || msg === 'relax')) v += m.young || m.calm <= 10 ? 1 : 0;
    if (tone === 'enc' && hard) v -= 1;
    // 성격: 베테랑 · 강철 멘탈은 위로보다 요구에, 어린 선수 · 멘탈이 약한 선수는 위로에, 야망이 큰 선수는 칭찬에 들뜬다
    if ((m.vet || m.iron) && (msg === 'faith' || msg === 'relax')) v -= 1;
    if ((m.vet || m.iron) && msg === 'demand') v += 1;
    if ((m.young || m.calm <= 9) && (msg === 'faith' || msg === 'relax') && v > 0) v += 1;
    if ((m.young || m.calm <= 9) && msg === 'disap') v -= 1;
    if (m.amb >= 15 && msg === 'praise' && s !== 'down') v -= 1;
    if (n >= 2) v -= n - 1;   // 같은 선수에게 세 번째부터는 잔소리
    v = Math.max(-2, Math.min(2, Math.round(v)));
    if (many && v === 2) v = 1;   // 여럿에게 하는 말은 한 명에게 하는 말보다 덜 닿는다
    const ns = v >= 2 ? (s === 'nerv' || s === 'down' ? 'focus' : 'fired') : v === 1 ? (s === 'conf' || s === 'cocky' ? 'conf' : 'focus') : v === 0 ? s : v === -1 ? (msg === 'praise' || msg === 'expect' ? 'cocky' : s === 'down' ? 'down' : 'nerv') : 'down';
    return { v, ns, nag: n >= 2 };
  },
  LINES: {
    fired: ['좋아요. 다음 판은 제가 찢을게요.', '네! 바로 보여드릴게요.', '피가 끓네요. 가시죠.', '이번엔 제가 끝내겠습니다.'],
    conf: ['네, 이 감 그대로 갈게요.', '걱정 마세요. 느낌 좋습니다.', '알겠습니다. 하던 대로요.'],
    focus: ['네, 집중하겠습니다.', '알겠어요. 기본부터 할게요.', '정신 차리고 할게요.', '네. 다시 맞춰 볼게요.'],
    flat: ['...네.', '알겠습니다.', '네, 그렇게 할게요.'],
    cocky: ['솔직히 상대 별거 없던데요.', '이번 판도 쉽게 갈 것 같아요.', '네네, 알죠.'],
    nerv: ['...네, 해 볼게요.', '부담되긴 하네요.', '제가 또 실수하면 어떡하죠.'],
    down: ['...죄송합니다.', '제가 다 망친 것 같아요.', '...네.'],
    nag: ['감독님, 알겠다니까요.', '네… 몇 번째인지.', '이제 그만 말씀하셔도 돼요.'],
  },
  apply(L: any, msg: string) {
    const T = this.tt(L), mine = L.pl.filter((x: any) => x.side === L.us), grp: Dict = { top: ['TOP', 'JGL'], mid: ['MID'], bot: ['BOT', 'SUP'] };
    const ids = T.target === 'team' ? mine.map((x: any) => x.id) : grp[T.target] ? mine.filter((x: any) => grp[T.target].includes(x.role)).map((x: any) => x.id) : [T.target];
    const txt = (this.MSG as Dict)[msg][T.target === 'team' || grp[T.target] ? 0 : 1];
    const to = T.target === 'team' ? '팀 전체' : grp[T.target] ? ({ top: '탑 · 정글', mid: '미드', bot: '바텀' } as Dict)[T.target] : (mine.find((x: any) => x.id === T.target) || {}).name;
    T.log.push({ who: 'me', to, tone: (this.TONES.find((t: string[]) => t[0] === T.tone) || [])[1], text: txt });
    const res = ids.map((pid: string) => ({ pid, ...this.judge(L, pid, msg, T.tone, ids.length > 1) }));
    res.forEach((r: any) => { T.st[r.pid] = r.ns; T.n[r.pid] = (T.n[r.pid] || 0) + 1; const pool = r.nag ? this.LINES.nag : (this.LINES as Dict)[r.ns]; T.line[r.pid] = pool[Math.floor($.G.rand(L.key + L.game + r.pid + T.log.length, 'tt') * pool.length) % pool.length]; });
    // 대표 반응 1~2명 (변화가 큰 순)
    res.slice().sort((a: any, b: any) => Math.abs(b.v) - Math.abs(a.v)).slice(0, ids.length > 1 ? 2 : 1).forEach((r: any) => T.log.push({ who: r.pid, text: T.line[r.pid], st: r.ns }));
    if (T.target !== 'team' && !grp[T.target] && typeof $.Rel !== 'undefined') $.Rel.add(T.target, Math.sign(res[0].v) * 2, `라커룸: ${txt}`);
  },
  // 코치 조언: 팀 전체에 가장 잘 먹힐 톤 × 메시지, 그리고 따로 챙길 선수
  advise(L: any) {
    const T = this.tt(L), mine = L.pl.filter((x: any) => x.side === L.us);
    let best: any = null; this.TONES.forEach(([tone]: any) => this.msgsFor(L).forEach((msg: string) => { const v = mine.reduce((a: number, x: any) => a + this.judge(L, x.id, msg, tone, true).v, 0); if (!best || v > best.v) best = { tone, msg, v }; }));
    const worry = mine.filter((x: any) => ['down', 'cocky', 'nerv'].includes(T.st[x.id])).sort((a: any, b: any) => (this.ST as Dict)[T.st[a.id]][1] - (this.ST as Dict)[T.st[b.id]][1])[0];
    const mood = (() => { const c: Dict = {}; mine.forEach((x: any) => { const g = (this.ST as Dict)[T.st[x.id]][2]; c[g] = (c[g] || 0) + 1; }); return c.b || c.w >= 3 ? '분위기가 가라앉아 있습니다' : c.g >= 4 ? '분위기가 좋습니다' : '분위기는 무난합니다'; })();
    return { best, worry, mood };
  },
  async render(el: HTMLElement) {
    el.innerHTML = '<div class="placeholder-view"><p>라커룸 준비 중…</p></div>';
    await Promise.all([$.Portal.ready, $.Champions.load(), $.Mastery.load()]);   // 새로고침 직후 라커룸으로 바로 올 수 있다
    const L = this.st(); if (!L && $.MatchLock.on()) return $.Router.go('match-draft');
    if (L) { L.sc ||= this.script(L); this.tt(L); }
    showLocker(el, this, L);
  },
  // 교체는 이 시리즈에만: 처음 바꿀 때 원래 주전 지정을 기억해 두고, 시리즈가 끝나면 되돌린다 (Locker.subRestore)
  subIn(p: Player, key: string) {
    const st = ($.App.state.starters ||= {}), X = $.App.state.lockerSub;
    if (!X || X.key !== key) { if (X) this.subRestore(); $.App.state.lockerSub = { key, prev: {} }; }
    const prev = $.App.state.lockerSub.prev; if (!(p.role in prev)) prev[p.role] = st[p.role] ?? null;
    st[p.role] = p.id; $.Squad.apply();
  },
  subRestore() {
    const X = $.App.state.lockerSub; if (!X) return; $.App.state.lockerSub = null;
    const st = ($.App.state.starters ||= {}); Object.entries(X.prev).forEach(([r, id]: any) => { if (id == null) delete st[r]; else st[r] = id; });
    $.Squad.apply();
  },
  // 선수 교체 (디스코드 의견): 다음 세트에 뛸 선수를 라커룸에서 바로 바꾼다 — 이 시리즈에만 (끝나면 원래 주전으로) (국제대회는 등록 명단 안에서만)
  //   subRows: [포지션, 지금 나갈 선수, 바꿀 수 있는 선수들] (바꿀 선수가 있는 포지션만)
  subRows(my: Team) {
    const reg = typeof $.Register !== 'undefined' && $.Register.forTeam(my), inReg = (id: string) => !reg || Object.values(reg.starters || {}).includes(id) || (reg.subs || []).includes(id);
    const line = $.Draft.lineup(my);
    return $.G.ROLES.map((r, i) => { const cur = line[i], alt = my.players.filter((p: Player) => p.role === r && p !== cur && inReg(p.id) && !Res.over($.App.state, line.map((x: Player | null, j: number) => j === i ? p : x), my.league)); return alt.length ? [r, cur, alt] : null; }).filter(Boolean);
  },
  swapIn(pid: string, L: any, u: string) { const h = $.Player.find(pid); if (h && h.t.id === $.Roster.team().id) { this.subIn(h.p, L.key); $.UI.toast(`${h.p.name} → 다음 ${u} ${$.G.ROLE_KO[h.p.role]} 출전`); } },
  // 다음 세트로: 팀 토크 결과(상태 → 집중 보정 · 사기)를 시리즈에 남기고 밴픽 시작
  finish(skip: boolean) {
    const L = this.st(); if (!L) return;
    const S = $.App.state.draft; if (!S || S.series.key !== L.key) { $.App.state.locker = null; $.Router.go('portal-overview'); return; }
    const T = this.tt(L);
    if (skip && !T.log.length) { const A = this.advise(L); if (A.best) { T.target = 'team'; T.tone = A.best.tone; this.apply(L, A.best.msg); } }   // 코치에게 맡기면 코치 추천대로 한마디
    const boost: Dict = {}, mor = $.World.morale();
    Object.keys(T.st).forEach((pid) => { if (T.st[pid] === T.st0[pid] && !T.n[pid]) return; const v = (this.ST as Dict)[T.st[pid]][1]; boost[pid] = v; if (Math.abs(v) >= 2 || (T.n[pid] && v)) mor[pid] = (mor[pid] || 0) + Math.sign(v); });
    const series = S.series, sc = L.sc || this.script(L), tp = sc.topics.find((x: any) => x.id === 'plan'), rp = tp && tp.plans.find((x: any) => x[0] === tp.rec);
    series.plan = rp ? { banRole: rp[3], focus: rp[4] || null } : { banRole: null, focus: null };   // 밴 방향 · 공략 라인은 코치가 정한다 (작전은 전술 화면에서)
    series.boost = boost;
    const best = L.pl.filter((x: any) => x.side === L.us).sort((a: any, b: any) => b.r - a.r)[0];
    series.oppPlan = { banRole: best ? best.role : null, focus: null };
    const side = L.picks.side || (L.scrim ? (L.game % 2 ? 'R' : 'B') : L.won ? 'R' : 'B');
    $.App.state.locker = null;
    $.Draft.start({ opp: L.oppTeam, side, mode: L.mode, bo: L.bo, key: L.official ? L.key : null, continueSeries: true });
    $.Router.go('match-draft');
  },
} as Dict);

// 시리즈가 끝나면 라커룸 교체를 되돌린다: 공식 경기 기록 때 + 매일 (스크림 · 중간에 그만둔 시리즈)
(() => {
  const after = (id: string) => { if ($.App.state.lockerSub && $.App.state.lockerSub.key === id) $.Locker.subRestore(); };   // 시리즈가 끝나면 교체 출전 되돌리기
  if (flatSeries()) seriesAfter.locker = after;   // 시즌 모듈의 recordSeries에서 (season.ts)
  else { const rec = $.Season.recordSeries.bind($.Season); $.Season.recordSeries = (id: any, series: any) => { const r = rec(id, series); try { after(id); } catch (e: any) { console.warn('[locker]', e); } return r; }; }
  $.Engine.daily.unshift(() => { const X = $.App.state.lockerSub; if (!X) return; const S = $.App.state.draft; if (!S || !S.series || S.series.key !== X.key || $.Season.seriesOver(S.series)) $.Locker.subRestore(); });
})();
}
