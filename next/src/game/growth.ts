// 성장 · 컨디션 · 훈련 (3.0.0 7단계): 옛 js/growth.js + condition.js + training.js + practice.js
//   Training.daily를 감싸는 away.js · Cond를 감싸는 fantasy · online-match는 그 파일을 옮길 때 편다. practice의 SoloQ · Mastery 감싸기는 install4에서 그대로
//   training의 매일 처리는 옛 코드처럼 DOMContentLoaded 때 등록한다 (등록 순서 = 하루 처리 순서)
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { Player, ScheduledMatch, Team } from '../types/game';
import { openPracticePicker, openScrimRequest, showPersonalTraining, showScrims } from '../ui/react';
import type { Dict } from '../engine/types';
import { flags } from './flags';
import type { GameState } from '../types/game';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['$', '$$', 'App', 'Away', 'Career', 'Champions', 'Clock', 'Coach', 'Draft', 'Engine', 'Fame', 'Fmt', 'G', 'Inbox', 'Loan', 'Market', 'Mastery', 'MasteryModel', 'Player', 'Portal', 'Rel', 'Roster', 'Schedule', 'Scrim', 'Season', 'Sim', 'SoloQ', 'Store', 'Traits', 'UI', 'Views', 'World'] as const;
export function link(env: Env) { $ = env; flags.growth = true; }

// ---------- js/growth.js ----------
export const Growth: Dict = {
  st() { return ($.App.state.growth ||= { snap: null, up: {}, hist: {} }); },
  mine() {
    const t = $.Roster.team(); if (!t) return [];
    const loans = typeof $.Loan !== 'undefined' ? Object.keys($.Loan.st()).map((id) => $.Player.find(id)).filter(Boolean).map((h) => [h!.p, `임대 · ${h!.t.short}`]) : [];
    return [...t.players.map((p) => [p, '1군']), ...(t.cl || []).map((p) => [p, '2군']), ...(t.academy || []).map((p) => [p, '아카데미']), ...loans].filter(([p]: any) => p.role !== 'COACH');
  },
  mOf(pid: any, c: any) { const e = $.Mastery.pool(pid).find((x: any) => x.c === c); return e ? Math.round(e.m * 10) / 10 : 0; },
  snapshot(today: string) {
    const prac = $.App.state.practice || {}, o: Dict = {}, m: Dict = {};
    this.mine().forEach(([p]: any) => { o[p.id] = p.ovr || 0; const x = prac[p.id]; if (x) m[p.id] = { c: x.c, v: this.mOf(p.id, x.c) }; });
    return { date: today, o, m };
  },
  // 선수별 OVR 기록: 매월 1일 (최대 36개)
  record(today: string) {
    if (today.slice(8) !== '01') return;
    const H = this.st().hist;
    this.mine().forEach(([p]: any) => { const l = H[p.id] ||= []; if (!l.length || l[l.length - 1][0] !== today) l.push([today, p.ovr || 0]); if (l.length > 36) l.shift(); });
  },
  week(today: string) {
    if (new Date(today + 'T00:00:00Z').getUTCDay() !== 1) return;   // 월요일
    const S = this.st(), prev = S.snap, cur = this.snapshot(today);
    S.snap = cur;
    if (!prev || $.App.state.unemployed) return;
    const rows = this.mine(), up: any[] = [], down: any[] = [], prac: any[] = [], stall: any[] = [];
    rows.forEach(([p, lv]: any) => {
      const a = prev.o[p.id], b = cur.o[p.id];
      if (a != null && b > a) { up.push(`▲ ${p.name} (${lv} · ${$.G.ROLE_KO[p.role]}) OVR ${a} → ${b}`); S.up[p.id] = today; }
      else if (a != null && b < a) down.push(`▼ ${p.name} (${lv}) OVR ${a} → ${b}${(p.age || 0) >= 27 ? ' — 나이에 따른 하락' : ''}`);
      S.up[p.id] ||= today;
      const pm = prev.m[p.id], cm = cur.m[p.id];
      if (cm) {
        // 연습은 지정한 다음 날부터 SoloQ.PRACTICE_DAYS일만 효과가 있다
        const c = $.Champions.byId[cm.c], nm = c ? c.name : cm.c, x = ($.App.state.practice || {})[p.id] || {}, end = $.Store.addDays(x.from || today, $.SoloQ.PRACTICE_DAYS);
        const from = pm && pm.c === cm.c ? pm.v : null, gain = from != null ? `숙련 ${from} → ${cm.v}` : `숙련 ${cm.v}`;
        prac.push(`• ${p.name} — ${nm} 연습 ${Math.max(1, $.Fmt.daysBetween(x.from || today, today))}일째 · ${gain}`);   // 연습은 바꿀 때까지 계속 (js/practice.js)
      }
      const left = (p.pa || 0) - (p.ca || 0);
      // 4주마다 한 번만 (같은 선수가 매주 적히던 것) · 이미 뛰고 있는 선수에게 '출전 시간'을 권하지 않는다
      const still = $.Fmt.daysBetween(S.up[p.id], today);
      if ((p.age || 30) <= 23 && left > .3 && still >= 28 && still % 28 < 7) stall.push(`• ${p.name} (${lv}) — ${Math.floor(still / 7)}주째 성장이 없습니다. ${lv === '1군' && p.sub ? '벤치에서는 성장이 느립니다. 출전 기회나 2군 경기가 필요합니다.' : lv === '2군' ? '1군 공식전에 나가면 더 빨리 성장합니다.' : '육성 능력이 좋은 코치가 있으면 더 빨리 성장합니다.'}`);
    });
    if (!up.length && !down.length && !prac.length && !stall.length) return;
    const sec = (h: string, l: string[]) => l.length ? `${h}\n${l.join('\n')}` : '';
    const body = [sec('[성장]', up), sec('[하락]', down), sec('[연습 챔피언]', prac), sec('[주의]', stall)].filter(Boolean).join('\n\n');
    const coach = ((($.Roster.team().staff || [])[1] || ($.Roster.team().staff || [])[0]) || {}).name || '코치';
    $.Inbox.push({ from: { name: `${coach} 코치`, role: 'coach' }, subject: `주간 성장 리포트 — ${up.length ? `${up.length}명 성장` : '변화 요약'}${stall.length ? ` · 정체 ${stall.length}명` : ''}`, link: 'training-individual',
      body: `지난 한 주 선수들의 변화입니다.\n\n${body}` });
  },
  // 프로필용 작은 그래프 (월별 OVR)
  spark(pid: string) {
    const l = (this.st().hist || {})[pid]; if (!l || l.length < 2) return '';
    const vs = l.map((x: (number | string)[]) => x[1]), lo = Math.min(...vs) - 1, hi = Math.max(...vs) + 1, W = 160, H = 36;
    const pts = vs.map((v: number, i: number) => `${(i / (vs.length - 1) * W).toFixed(1)},${(H - (v - lo) / (hi - lo) * H).toFixed(1)}`).join(' ');
    const d = vs[vs.length - 1] - vs[0];
    return `<div class="gr-spark" title="월별 OVR (${l[0][0].slice(0, 7)} ~ ${l[l.length - 1][0].slice(0, 7)})"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2"/></svg><small>${l.length}개월 ${d > 0 ? '+' : ''}${d}</small></div>`;
  },
};

// ---------- js/condition.js ----------
export const Cond: Dict = {
  st() { const s = ($.App.state.cond ||= { f: {}, streak: {}, season: null }); return s; },
  ALL() { return [...$.App.db.teams.flatMap((t) => [...t.players, ...(t.cl || [])]), ...(($.App.db.free && $.App.db.free.players) || [])].filter((p: Player) => p.role !== 'COACH'); },
  consistency(p: Player) { return ((p.attributes || {}).hidden || {}).consistency || 11; },
  // 폭: 꾸준함에 반비례 · 불굴의 방패 0.6배 · 주사위 2배
  amp(p: Player) { return (5 + (20 - this.consistency(p)) / 19 * 2) * (typeof $.Traits !== 'undefined' && $.Traits.cfg ? $.Traits.fx(p.id, 'formAmp', 1) : 1); },
  // 월즈 기간 (월즈의 남자)
  worldsOn() { const d = $.Clock.today(); return $.Schedule.events.some((e) => /^worlds/.test(e.base) && e.start <= d && d <= e.end); },
  half: (v: number) => Math.round(v * 2) / 2,
  // 시즌 시작: 모두 새로 (같은 커리어 · 같은 시즌이면 같은 값)
  ensure() {
    const S = this.st(), Y = $.Schedule.season();
    if (S.season === Y) return;
    S.season = Y; S.f = {}; S.streak = {};
    this.ALL().forEach((p: Player) => { const r = (s: string) => $.G.rand(($.App.state.seed || '') + ':cond:' + Y + ':' + p.id, s); S.f[p.id] = this.half((r('c0') + r('c1') - 1) * this.amp(p)); });   // 두 번 뽑아 평균: 보통이 흔하고 바닥 · 최상은 드물게 (첫날부터 컨디션 5%인 주전이 흔했다)
  },
  // 대황란 (도란 전용): 하루 중 낮은 확률로 최고의 상태 (그날만). 같은 세이브 · 같은 날이면 같은 결과
  peak(pid: string) { if (typeof $.Traits === 'undefined' || !$.Traits.cfg) return 0; const p = $.Traits.fx(pid, 'peakDay', 0); return p && $.G.rand(($.App.state.seed || '') + ':peak:' + $.Clock.today() + ':' + pid, 'pk') < p ? $.Traits.fx(pid, 'peakV', 24) : 0; },
  // 춘제 (샤오후 전용): 스플릿 2 시작 ~ MSI 끝
  spring() { const d = $.Clock.today(), y = d.slice(0, 4), E = $.Schedule.events || [], a = E.find((e) => /s2$|spring$/.test(e.base || '') && e.start.startsWith(y)), b = E.find((e) => e.base === 'msi' && e.start.startsWith(y)); return !!a && !!b && a.start <= d && d <= b.end; },
  of(pid: string) {
    this.ensure();
    { const pk = this.peak(pid); if (pk) return pk; }
    if (typeof $.Traits !== 'undefined' && $.Traits.cfg && $.Traits.has(pid, 'worlds') && this.worldsOn()) { const hit = $.Player.find(pid); if (hit) return this.amp(hit.p); }
    return this.st().f[pid] || 0;
  },
  // 화면용 0~100 · 말
  pct(p: Player) { const a = this.amp(p); return Math.min(100, Math.round(50 + this.of(p.id) / a * 45)); },
  word(p: Player) { const v = this.of(p.id) / this.amp(p); return v >= .6 ? '최상' : v >= .2 ? '좋음' : v > -.2 ? '보통' : v > -.6 ? '나쁨' : '최악'; },

  // 시리즈가 끝난 뒤: 양 팀 선수 컨디션 변동
  after(m: ScheduledMatch, series: any) {
    this.ensure();
    const S = this.st(), sc = $.Season.seriesScore(series);
    [m.t1, m.t2].forEach((tid: string) => {
      const t = $.Schedule.team(tid); if (!t) return;
      const won = (sc[tid] || 0) > (sc[tid === m.t1 ? m.t2 : m.t1] || 0);
      const st = S.streak[tid] || 0; S.streak[tid] = won ? Math.max(1, st + 1) : Math.min(-1, st - 1);
      const played = new Set(series.games.flatMap((x: any) => x.result && x.result.stats ? x.result.stats.map((s: (number | string)[]) => s[0]) : []));
      const line = $.Draft.lineup(t).filter(Boolean).map((p: Player) => p.id);
      [...t.players, ...(t.cl || [])].forEach((p) => {
        if (p.role === 'COACH') return;
        const r = (salt: string) => $.G.rand(($.App.state.seed || '') + m.id + p.id, salt), a = this.amp(p), cur = S.f[p.id] || 0;
        let d: any;
        if (played.has(p.id) || (!played.size && line.includes(p.id))) {
          // 주전: 이겼는지 · 연승/연패 흐름 · 강철 멘탈
          const streak = S.streak[tid], iron = typeof $.Traits !== 'undefined' && $.Traits.has && $.Traits.has(p.id, 'iron-mind'), CT = $.Coach.team(t), cw = CT.traits.has('comeback-will'), ws = CT.traits.has('win-streak');
          let up = ($.Traits.cfg && this.spring() ? $.Traits.fx(p.id, 'springForm', 0) : 0) + .5 + (won ? .12 : -.12) + (streak <= -2 ? -.07 * Math.min(4, -streak - 1) : 0) * (iron ? .3 : 1) * (cw ? .3 : 1) + (cw && streak <= -2 ? .08 : 0) + (ws && streak >= 2 ? .08 : 0);   // 절치부심 · 승승장구 (코치 특성)
          const keep = 1.25 - CT.manage / 20 * .5;   // 선수 관리: 떨어지는 폭
          const mag = .5 + Math.floor(r('m') * 5) * .5;                                      // 0.5 ~ 2.5
          d = r('u') < up ? mag * (streak >= 2 ? 1 + .15 * Math.min(4, streak - 1) * (ws ? 1.5 : 1) : 1) : -mag * Math.max(.5, keep) * (iron ? .5 : 1) * (!won && $.Traits.cfg ? $.Traits.fx(p.id, 'lossDrop', 1) : 1);
        } else d = (Math.floor(r('s') * 9) - 4) * .5;                                          // 후보 · 2군: -2 ~ +2
        let nf = Math.max(-a, Math.min(a, this.half(cur * .95 + d)));
        // 통치자: 한 번은 바닥(0 아래)으로 떨어지지 않고 버틴다. 다시 폭의 절반 위로 올라오면 재충전
        if ($.Traits.cfg && $.Traits.has(p.id, 'ruler')) { const F = (S.floor ||= {}); if (nf < 0 && !F[p.id]) { nf = .5; F[p.id] = 1; } else if (nf >= a * .5) F[p.id] = 0; }
        S.f[p.id] = nf;
        const H = (S.hist ||= {}), h = (H[p.id] ||= []); h.push(nf); if (h.length > 12) h.shift();   // 최근 12경기 컨디션 흐름
      });
    });
    this.counsel();
  },
  // 컨디션이 많이 떨어진 우리 선수: 감독 면담 신청 (30일에 한 번)
  counsel() {
    const t = $.Roster.team(); if (!t || $.App.state.unemployed) return;
    t.players.forEach((p) => {
      if (p.role === 'COACH' || this.of(p.id) > -.7 * this.amp(p)) return;
      if (this._sent === $.Clock.today()) return;   // 하루에 한 명만 (여럿이 같은 날 면담을 신청하지 않게)
      const k = 'counsel:' + p.id + ':' + $.Clock.today().slice(0, 7);
      if (!$.Engine.once(k)) return;
      this._sent = $.Clock.today();
      $.Inbox.push({ from: { name: p.name, role: 'player', photo: p.photo }, subject: `${p.name}, 감독님과 이야기하고 싶다고 합니다`, priority: 'todo', ctx: { pid: p.id, player: p.name },
        body: this.counselText(p),
        choices: [
          { label: '괜찮다고 다독인다', act: 'counsel', arg: 'enc', reply: '선수에게 지금 흐름은 금방 돌아온다고 다독였습니다.' },
          { label: '며칠 쉬게 해 준다', act: 'counsel', arg: 'rest', reply: '선수에게 며칠 머리를 식히라고 했습니다.' },
          { label: '같이 영상을 보며 원인을 찾는다', act: 'counsel', arg: 'review', reply: '선수와 경기 영상을 같이 보며 무엇이 안 되는지 정리했습니다.' },
          { label: '프로답게 이겨내라고 한다', act: 'counsel', arg: 'firm', reply: '선수에게 스스로 이겨내야 한다고 말했습니다.' },
        ] });
    });
  },
  // 면담 신청 글: 선수마다 다르게 (포지션별 고민 · 나이에 따라 말투)
  counselText(p: any) {
    const r = (k: any) => $.G.rand(p.id + $.Clock.today().slice(0, 7), 'cs' + k), pick = (k: any, a: any) => a[Math.floor(r(k) * a.length)];
    const open = pick('o', ['감독님, 요즘 제 플레이가 마음에 안 듭니다.', '감독님, 잠깐 시간 괜찮으세요? 요즘 경기가 잘 안 풀려서요.', '감독님, 솔직히 요즘 많이 답답합니다.', '감독님, 최근 경기 보셨으면 아시겠지만 제 폼이 많이 떨어졌어요.']);
    const role = ({ TOP: ['라인전에서 자꾸 손해를 보고 시작해요.', '텔레포트 타이밍을 계속 놓치고 있어요.'], JGL: ['동선을 짜도 자꾸 한 박자씩 늦어요.', '갱킹 각이 보여도 확신이 안 서서 망설이게 돼요.'], MID: ['라인전은 버티는데 합류 타이밍을 계속 놓쳐요.', '스킬이 손에 안 붙는 느낌이에요.'], BOT: ['한타에서 자리를 자꾸 잘못 잡아요.', '라인전 딜교환에서 계속 손해를 봐요.'], SUP: ['이니시 각이 보여도 손이 늦게 나가요.', '시야 동선이 계속 꼬여요.'] } as Dict)[p.role] || ['연습 때도 손이 안 따라와요.'];
    const close = (p.age || 20) >= 25 ? pick('c', ['예전처럼 하려면 뭘 바꿔야 할지 같이 이야기해 보고 싶습니다.', '경험으로 버티는 것도 한계가 있네요. 감독님 의견을 듣고 싶습니다.'])
      : pick('c', ['어떻게 해야 할지 모르겠어요. 이야기 좀 하고 싶습니다.', '혼자 해결해 보려 했는데 잘 안 돼요. 조언 부탁드립니다.']);
    return `${open} ${pick('r', role)}\n\n${close}`;
  },
  // 면담 결과 (숫자는 보이지 않는다)
  counselAct(pid: any, how: any) {
    const hit = $.Player.find(pid); if (!hit) return;
    const p = hit.p, a = this.amp(p), mor = $.World.morale(), calm = ((p.attributes || {}).mental || {}).composure || 12, amb = ((p.attributes || {}).hidden || {}).ambition || 11, vet = (p.age || 20) >= 26;
    const gain = ({ enc: calm <= 11 ? 2.5 : 1.5, rest: 2, review: vet ? 2.5 : 2, firm: amb >= 14 || vet ? 3 : calm <= 9 ? -1 : 1 } as Dict)[how];
    const S = this.st(); S.f[pid] = Math.max(-a, Math.min(a, this.half((S.f[pid] || 0) + gain)));
    const dm = (({ enc: 1, rest: 1, review: 1, firm: gain > 1 ? 1 : -2 }) as Dict)[how]; mor[pid] = (mor[pid] || 0) + dm;
    if (typeof $.Rel !== 'undefined') $.Rel.add(pid, dm * 3, `면담: ${(({ enc: '다독임', rest: '휴식', review: '영상 분석', firm: '질책' }) as Dict)[how]}`);
  },

  // ---------- 팀합 · 언어 ----------
  together(a: Player, b: Player, date: string = $.Clock.today()) {
    const ja = $.Fame.joined(a), jb = $.Fame.joined(b); if (!ja || !jb) return 0;
    const from = ja > jb ? ja : jb; return Math.max(0, $.Fmt.daysBetween(from, date) / 365);
  },
  chemOf(y: number) { return y <= 1 ? 7 * y : Math.min(12, 7 + 2.5 * (y - 1)); },
  // 팀합 0~12 (주전 다섯의 쌍 평균)
  chem(line: Player[]) {
    const ps = line.filter(Boolean); if (ps.length < 2) return 0;
    let s = 0, n = 0; ps.forEach((a: Player, i: number) => ps.slice(i + 1).forEach((b: Player) => { s += this.chemOf(this.together(a, b)); n++; }));
    return s / n;
  },
  LEAGUE_LANG: { LCK: 'ko', LPL: 'zh', LEC: 'en', LCS: 'en' },
  langOf(nation: string) { return nation === 'South Korea' ? 'ko' : ['China', 'Taiwan', 'Hong Kong', 'Macau', 'Macao'].includes(nation) ? 'zh' : 'en'; },
  // 소통 문제 (0 ~ -3): 리그 언어와 다른 주전이 그 팀에서 보낸 기간
  comm(t: Team, line: Player[]) {
    const L = this.LEAGUE_LANG[t.league]; if (!L) return 0;
    let v = 0;
    line.filter(Boolean).forEach((p: Player) => { if (this.langOf(p.nation) === L) return; const j = $.Fame.joined(p), y = j ? $.Fmt.daysBetween(j, $.Clock.today()) / 365 : 0; v -= y < 1 ? 1.5 : y < 2 ? .6 : y < 3 ? .2 : 0; });
    return Math.max(-3, v);
  },
  morale(pid: string) { const m = ($.World.morale()[pid] || 0); return Math.max(-1.5, Math.min(1.5, m * .25)); },
  // 엔진에 들어가는 개인 보정 (OVR 단위)
  ovr(p: Player) { return this.parts(p).total; },
  parts(p: Player) { if (p && (p.fz || /^fz-/.test(p.id || ''))) return { form: 0, morale: 0, rel: 0, total: 0 };   // 판타지 카드: 강화 말고는 OVR이 오르내리지 않는다
    const form = this.of(p.id) * (typeof $.Traits !== 'undefined' && $.Traits.cfg ? $.Traits.fx(p.id, 'formFx', 1) : 1), morale = this.morale(p.id), rel = typeof $.Rel !== 'undefined' ? $.Rel.ovr(p.id) : 0; return { form, morale, rel, total: form + morale + rel }; },
  hist(pid: string) { return ((this.st().hist || {})[pid] || []); },
  // 팀 보정 (tpow 단위): 팀합 최대 +3, 소통 최대 -3
  team(t: Team, line: Player[]) { return this.chem(line) * .25 + this.comm(t, line) + (typeof Training !== 'undefined' && Training.teamPow ? Training.teamPow(t) : 0); },
};

// ---------- js/training.js ----------
export const Training: Dict = {
  ACT: {
    scrim: ['스크림', '#3aa0ff'], soloq: ['솔랭', '#a770ff'], review: ['리뷰·분석', '#c8a24a'], ind: ['개인 훈련', '#3fbf7f'],
    meet: ['미팅', '#f0a54a'], media: ['미디어', '#e2577f'], rest: ['휴식', '#3a4660'],
  },
  SLOTS: ['오전', '오후', '저녁'],
  DAYS: ['월', '화', '수', '목', '금', '토', '일'],
  // 시기별 기본 주간 계획
  PRESETS: {
    stove: { label: '스토브 (비시즌)', grid: ['rest,ind,soloq', 'rest,review,soloq', 'rest,ind,soloq', 'meet,scrim,soloq', 'rest,ind,soloq', 'rest,rest,soloq', 'rest,rest,rest'] },
    season: { label: '정규 시즌', grid: ['rest,review,soloq', 'ind,scrim,scrim', 'review,scrim,soloq', 'ind,scrim,scrim', 'meet,review,soloq', 'media,scrim,soloq', 'rest,rest,soloq'] },
    big: { label: '결전 주간 (플레이오프)', grid: ['review,scrim,scrim', 'review,scrim,scrim', 'ind,scrim,review', 'review,scrim,scrim', 'meet,review,rest', 'media,rest,rest', 'rest,rest,rest'] },
  },
  plan() {
    const s = ($.App.state.training ||= {} as GameState['training']);
    // 직접 고친 적이 없으면 시기에 맞는 기본 계획을 따른다 (시즌이 시작됐는데 '스토브' 계획이 그대로 남지 않게)
    const want = typeof $.Market !== 'undefined' && $.Market.stove($.Clock.today()) ? 'stove' : 'season';
    const plain = s.grid && this.PRESETS[s.preset] && JSON.stringify(s.grid) === JSON.stringify(this.PRESETS[s.preset].grid.map((r: string) => r.split(',')));   // 기본 계획 그대로인가 (고친 계획은 건드리지 않는다)
    if (!s.grid || (!s.touched && plain && s.preset !== want && s.preset !== 'big')) { s.preset = want; s.grid = this.PRESETS[want].grid.map((r: string) => r.split(',')); }
    return s;
  },
  today() { return $.Clock.today(); },

  // ---------- 훈련 효과 (매일) ----------
  // 그날 요일 칸 3개로: 휴식은 컨디션 회복 · 피로 감소, 스크림·리뷰는 팀워크, 솔랭·스크림·강한 개인 훈련은 피로, 미팅은 사기
  // 팀워크(0~10, 처음 5)는 경기에서 팀 힘으로(6 = 다른 팀과 같음, -0.9 ~ +0.6), 피로(0~100)가 60을 넘으면 매일 컨디션이 깎인다
  EFF: { rest: { cond: .25, fat: -12 }, scrim: { tw: .07, fat: 4 }, review: { tw: .05, fat: 1 }, soloq: { fat: 2 }, ind: { fat: 3 }, meet: { mor: 1 }, media: { fat: 1 } },
  st() { const s = ($.App.state.trainFx ||= { tw: 5, fat: 25 }); return s; },
  dayIdx(d: string) { return (new Date(d + 'T00:00:00').getDay() + 6) % 7; },   // 월 = 0
  weekFx(grid: string[][]) {
    const o: Dict = { cond: 0, tw: 0, fat: 0, mor: 0 }; grid.flat().forEach((a: string) => { const e = this.EFF[a] || {}; Object.keys(o).forEach((k) => { o[k] += e[k] || 0; }); });
    o.tw -= .03 * 7; o.fat -= 3 * 7; return o;   // 팀워크는 하루 0.03씩, 피로는 하루 3씩 자연히 빠진다
  },
  // 최종: 팀 일정 날은 훈련 없음 · 휴가 · 일정 중인 선수는 훈련 효과(컨디션)를 받지 않는다 (옛 away.js, 일정 모듈이 있으면)
  daily(today: string) {
    if (!flags.away) return Training.dailyBase(today);
    if ($.Away.teamOn(today)) return;
    const t = $.Roster.team(), S = Cond.st(), keep: Dict = {};
    if (t && S) t.players.forEach((p) => { if ($.Away.on(p.id, today)) keep[p.id] = S.f[p.id]; });
    Training.dailyBase(today);
    if (S) Object.entries(keep).forEach(([pid, v]) => { S.f[pid] = v; });
  },
  dailyBase(today: string) {
    const t = $.Roster.team(); if (!t || $.App.state.unemployed) return;
    const s = this.plan(), F = this.st(), acts = s.grid[this.dayIdx(today)] || [], ind = $.App.state.individual || {};
    let cond = 0, tw = -.03, fat = -3, mor = 0;
    acts.forEach((a: string) => { const e = this.EFF[a] || {}; cond += e.cond || 0; tw += e.tw || 0; fat += e.fat || 0; mor += e.mor || 0; });
    F.tw = Math.max(0, Math.min(10, F.tw + tw)); F.fat = Math.max(0, Math.min(100, F.fat + fat));
    const S = Cond.st();
    t.players.forEach((p) => {
      if (p.role === 'COACH') return;
      const a = Cond.amp(p), it = (ind[p.id] || {}).int, d = cond + (F.fat > 60 ? -(F.fat - 60) / 80 : F.fat < 25 ? .08 : 0) + (it === 'high' ? -.12 : it === 'low' ? .06 : 0);
      if (d) S.f[p.id] = Math.max(-a, Math.min(a, Math.round(((S.f[p.id] || 0) + d) * 100) / 100));
    });
    if (mor) { const M = $.World.morale(); t.players.forEach((p) => { if ((M[p.id] || 0) < 3 && $.G.rand(p.id + today, 'mt') < .25) M[p.id] = (M[p.id] || 0) + mor; }); }
  },
  // 경기에 들어가는 팀워크 보정 (tpow 단위, 우리 팀만 — 다른 팀은 늘 보통)
  teamPow(t: Team) { return t && t.id === $.App.state.teamId && !$.App.state.unemployed ? (this.st().tw - 6) * .15 : 0; },

  // ---------- 팀 훈련 일정 ----------

  // ---------- 개인 훈련 ----------
  FOCUS: [['lane', '라인전'], ['macro', '운영·시야'], ['teamfight', '한타'], ['mechanics', '피지컬'], ['champ', '챔피언 연습'], ['mental', '멘탈 관리']],
  INT: [['low', '가볍게'], ['mid', '보통'], ['high', '강하게']],


  // ---------- 스크림 ----------
  // 화면: ui/react/screens/training/Training.tsx (팀 훈련 · 개인 훈련 · 스크림)
  scrimData() {
    const t = $.Roster.team(), booked = ($.App.state.scrims ||= []), today = $.Clock.today();
    return { booked, home: $.App.db.teams.filter((x) => x.id !== t.id && x.league === t.league),
      abroad: $.App.db.teams.filter((x) => x.league !== t.league).sort((a, b) => (b.rep || 0) - (a.rep || 0)).slice(0, 4),
      free: (x: Team) => $.G.rand(x.id, 'scrim:' + today) > .35,
      asked: (x: Team) => booked.some((s) => s.team === x.id && (!s.status || (s.status === 'accepted' && !s.result))) };
  },
  async scrims(el: HTMLElement) { await $.Portal.ready; showScrims(el, this); },
  askScrim(x: Team, done: () => void) {
    const days = $.Scrim.days(x.id);
    if (!days.length) { $.UI.toast('앞으로 7일 안에 양 팀 모두 비는 날이 없습니다'); return; }
    openScrimRequest(x, days, (on: string, sets: number) => {
      ($.App.state.scrims ||= []).push({ id: 's' + Date.now().toString(36), team: x.id, date: $.Clock.today(), on, sets }); $.UI.toast('스크림을 신청했습니다'); done();
    });
  },
  // 선수의 개인 훈련 (없으면 처음 값을 정해 둔다)
  goal(p: Player) { return (($.App.state.individual ||= {})[p.id] ||= { focus: this.FOCUS[Math.floor($.G.rand(p.id, 'fc') * 4)][0], int: 'mid' }); },
  async individual(el: HTMLElement) { await Promise.all([$.Portal.ready, $.Mastery.load(), $.Champions.load()]); showPersonalTraining(el, this); },
};

// ---------- js/practice.js ----------
export const Practice: Dict = {
  SHARE: .55, SHARE_FOCUS: .75, XP: 3, XP_FOCUS: 5,
  focus(pid: string) { return (($.App.state.individual || {})[pid] || {}).focus === 'champ'; },
  // 숙련도 진행 (다음 단계까지 %, 대략 며칠)
  info(pid: string, c: string) {
    const e = $.Mastery.pool(pid).find((x: any) => x.c === c), stove = typeof $.Market !== 'undefined' && $.Market.stove($.Clock.today());
    const per = (stove ? 6 : 3) * (this.focus(pid) ? this.SHARE_FOCUS * this.XP_FOCUS : this.SHARE * this.XP) * $.MasteryModel.SOLO_XP;
    if (!e) return { m: 0, next: 0, days: null, per };
    return { m: e.m, next: e.next || 0, days: e.m >= $.MasteryModel.MAX ? 0 : Math.max(1, Math.ceil((e.need || 0) / Math.max(.01, per))), per };
  },
  // 챔피언 고르기 창
  pick(p: Player, done: any) {
    const cur = $.SoloQ.practice()[p.id], set = (c: any) => { $.SoloQ.setPractice(p.id, c); done && done(); };
    const choose = (c: string) => { $.UI.toast(`${p.name} — ${$.Champions.byId[c].name} 연습을 시작합니다 (내일부터)`); set(c); };
    openPracticePicker(p, choose, [{ label: '닫기' }, ...(cur ? [{ label: '연습 그만두기', onClick: () => set(null) }] : [])]);
  },
};

// js/growth.js 자리
export function install1() {
$.Engine.on((today: string) => { Growth.record(today); Growth.week(today); });
}
// js/condition.js 자리
export function install2() {
$.Engine.ACTS.counsel = (m: any, how: any) => Cond.counselAct(m.ctx.pid, how);

// 대황란: 우리 선수에게 터진 날은 아침에 알려 준다
$.Engine.on((today: string) => {
  const t = typeof $.Roster !== 'undefined' && $.Roster.team(); if (!t || $.App.state.unemployed || typeof $.Traits === 'undefined' || !$.Traits.cfg) return;
  t.players.forEach((p) => { if (p.role !== 'COACH' && $.Traits.has(p.id, 'daehwang') && Cond.peak(p.id) && $.Engine.once('peak:' + p.id + ':' + today))
    $.Inbox.push({ from: { name: '코칭스태프', role: 'coach' }, subject: `🌪️ ${p.name}, 대황란!`, link: 'roster-first-team', body: `오늘 ${p.name}의 상태가 심상치 않습니다. 연습에서 손이 보이지 않을 정도입니다 — 오늘 하루는 최고의 상태입니다 (내일이면 원래대로 돌아옵니다).` }); });
});

}
// js/training.js 자리
export function install3() {

$.Views['training-schedule'] = (el: any) => Training.schedule(el);
$.Views['training-individual'] = (el: HTMLElement) => Training.individual(el);
$.Views['training-scrims'] = (el: HTMLElement) => Training.scrims(el);
window.addEventListener("DOMContentLoaded", () => $.Engine.on((today: string) => Training.daily(today)));

}
// js/practice.js 자리
export function install4() {
(() => {
  // 기간 없음: 지정한 다음 날부터 바꿀 때까지
  $.SoloQ.pracOn = function (pid: string, date: string) {
    const cur = this.practice()[pid], list = [...(this.practiceLog()[pid] || []), ...(cur ? [cur] : [])];
    for (let i = list.length - 1; i >= 0; i--) { const x = list[i]; if (date > x.from && (!x.to || date <= x.to)) return x.c; }
    return null;
  };
  $.SoloQ.pracDaysLeft = function (pid: any) { return this.practice()[pid] ? Infinity : 0; };
  // 솔랭 숙련도: 연습 판 비중 · 경험치 ↑
  $.Mastery.soloDay = function (today: string) {
    const stove = typeof $.Market !== 'undefined' && $.Market.stove(today), n = stove ? 6 : 3;
    $.App.db.teams.forEach((t) => { const wide = $.Coach.has(t, 'pool-wide') ? 1.4 : 1; [...t.players, ...(t.cl || [])].forEach((p: Player) => {
      if (p.role === 'COACH' || p.free) return;
      if (typeof $.Away !== 'undefined' && $.Away.on && $.Away.on(p.id, today) && $.Away.on(p.id, today).kind === 'leave') return;   // 휴가 중
      const pc = $.SoloQ.pracOn(p.id, today), mains = this.mains(p), f = pc && Practice.focus(p.id);
      for (let i = 0; i < n; i++) { const x = $.G.rand(p.id + today, 'mxs' + i); if (pc && x < (f ? Practice.SHARE_FOCUS : Practice.SHARE)) this.addSolo(p.id, pc, (f ? Practice.XP_FOCUS : Practice.XP) * wide); else this.addSolo(p.id, this.wpick(mains, $.G.rand(p.id + today, 'mxw' + i)), wide); }
    }); });
  };


})();

}
