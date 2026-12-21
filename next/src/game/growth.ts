// @ts-nocheck
// 성장 · 컨디션 · 훈련 (3.0.0 7단계): 옛 js/growth.js + condition.js + training.js + practice.js
//   Training.daily를 감싸는 away.js · Cond를 감싸는 fantasy · online-match는 그 파일을 옮길 때 편다. practice의 SoloQ · Mastery 감싸기는 install4에서 그대로
//   training의 매일 처리는 옛 코드처럼 DOMContentLoaded 때 등록한다 (등록 순서 = 하루 처리 순서)
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import { flags } from './flags';
let $: any = {};
export const ENV = ['$', '$$', 'App', 'Away', 'Career', 'Champions', 'Clock', 'Coach', 'Draft', 'Engine', 'Fame', 'Fmt', 'G', 'Inbox', 'Loan', 'Market', 'Mastery', 'MasteryModel', 'Player', 'Portal', 'Rel', 'Roster', 'Schedule', 'Scrim', 'Season', 'Sim', 'SoloQ', 'Store', 'Traits', 'UI', 'Views', 'World'] as const;
export function link(env) { $ = env; flags.growth = true; }

// ---------- js/growth.js ----------
export const Growth = {
  st() { return ($.App.state.growth ||= { snap: null, up: {}, hist: {} }); },
  mine() {
    const t = $.Roster.team(); if (!t) return [];
    const loans = typeof $.Loan !== 'undefined' ? Object.keys($.Loan.st()).map(id => $.Player.find(id)).filter(Boolean).map(h => [h.p, `임대 · ${h.t.short}`]) : [];
    return [...t.players.map(p => [p, '1군']), ...(t.cl || []).map(p => [p, '2군']), ...(t.academy || []).map(p => [p, '아카데미']), ...loans].filter(([p]) => p.role !== 'COACH');
  },
  mOf(pid, c) { const e = $.Mastery.pool(pid).find(x => x.c === c); return e ? Math.round(e.m * 10) / 10 : 0; },
  snapshot(today) {
    const prac = $.App.state.practice || {}, o = {}, m = {};
    this.mine().forEach(([p]) => { o[p.id] = p.ovr || 0; const x = prac[p.id]; if (x) m[p.id] = { c: x.c, v: this.mOf(p.id, x.c) }; });
    return { date: today, o, m };
  },
  // 선수별 OVR 기록: 매월 1일 (최대 36개)
  record(today) {
    if (today.slice(8) !== '01') return;
    const H = this.st().hist;
    this.mine().forEach(([p]) => { const l = H[p.id] ||= []; if (!l.length || l[l.length - 1][0] !== today) l.push([today, p.ovr || 0]); if (l.length > 36) l.shift(); });
  },
  week(today) {
    if (new Date(today + 'T00:00:00Z').getUTCDay() !== 1) return;   // 월요일
    const S = this.st(), prev = S.snap, cur = this.snapshot(today);
    S.snap = cur;
    if (!prev || $.App.state.unemployed) return;
    const rows = this.mine(), up = [], down = [], prac = [], stall = [];
    rows.forEach(([p, lv]) => {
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
      if ((p.age || 30) <= 23 && left > .3 && $.Fmt.daysBetween(S.up[p.id], today) >= 28) stall.push(`• ${p.name} (${lv}) — 4주 넘게 성장이 없습니다. ${lv === '1군' && p.sub ? '벤치에서는 성장이 느립니다. 출전 기회나 2군 경기가 필요합니다.' : '출전 시간을 늘려 보세요.'}`);
    });
    if (!up.length && !down.length && !prac.length && !stall.length) return;
    const sec = (h, l) => l.length ? `${h}\n${l.join('\n')}` : '';
    const body = [sec('[성장]', up), sec('[하락]', down), sec('[연습 챔피언]', prac), sec('[주의]', stall)].filter(Boolean).join('\n\n');
    const coach = ((($.Roster.team().staff || [])[1] || ($.Roster.team().staff || [])[0]) || {}).name || '코치';
    $.Inbox.push({ from: { name: `${coach} 코치`, role: 'coach' }, subject: `주간 성장 리포트 — ${up.length ? `${up.length}명 성장` : '변화 요약'}${stall.length ? ` · 정체 ${stall.length}명` : ''}`, link: 'training-individual',
      body: `지난 한 주 선수들의 변화입니다.\n\n${body}` });
  },
  // 프로필용 작은 그래프 (월별 OVR)
  spark(pid) {
    const l = (this.st().hist || {})[pid]; if (!l || l.length < 2) return '';
    const vs = l.map(x => x[1]), lo = Math.min(...vs) - 1, hi = Math.max(...vs) + 1, W = 160, H = 36;
    const pts = vs.map((v, i) => `${(i / (vs.length - 1) * W).toFixed(1)},${(H - (v - lo) / (hi - lo) * H).toFixed(1)}`).join(' ');
    const d = vs[vs.length - 1] - vs[0];
    return `<div class="gr-spark" title="월별 OVR (${l[0][0].slice(0, 7)} ~ ${l[l.length - 1][0].slice(0, 7)})"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2"/></svg><small>${l.length}개월 ${d > 0 ? '+' : ''}${d}</small></div>`;
  },
};

// ---------- js/condition.js ----------
export const Cond = {
  st() { const s = ($.App.state.cond ||= { f: {}, streak: {}, season: null }); return s; },
  ALL() { return [...$.App.db.teams.flatMap(t => [...t.players, ...(t.cl || [])]), ...(($.App.db.free && $.App.db.free.players) || [])].filter(p => p.role !== 'COACH'); },
  consistency(p) { return ((p.attributes || {}).hidden || {}).consistency || 11; },
  // 폭: 꾸준함에 반비례 · 불굴의 방패 0.6배 · 주사위 2배
  amp(p) { return (5 + (20 - this.consistency(p)) / 19 * 2) * (typeof $.Traits !== 'undefined' && $.Traits.cfg ? $.Traits.fx(p.id, 'formAmp', 1) : 1); },
  // 월즈 기간 (월즈의 남자)
  worldsOn() { const d = $.Clock.today(); return $.Schedule.events.some(e => /^worlds/.test(e.base) && e.start <= d && d <= e.end); },
  half: v => Math.round(v * 2) / 2,
  // 시즌 시작: 모두 새로 (같은 커리어 · 같은 시즌이면 같은 값)
  ensure() {
    const S = this.st(), Y = $.Schedule.season();
    if (S.season === Y) return;
    S.season = Y; S.f = {}; S.streak = {};
    this.ALL().forEach(p => { const r = $.G.rand(($.App.state.seed || '') + ':cond:' + Y + ':' + p.id, 'c0'); S.f[p.id] = this.half((r * 2 - 1) * this.amp(p)); });
  },
  // 대황란 (도란 전용): 하루 중 낮은 확률로 최고의 상태 (그날만). 같은 세이브 · 같은 날이면 같은 결과
  peak(pid) { if (typeof $.Traits === 'undefined' || !$.Traits.cfg) return 0; const p = $.Traits.fx(pid, 'peakDay', 0); return p && $.G.rand(($.App.state.seed || '') + ':peak:' + $.Clock.today() + ':' + pid, 'pk') < p ? $.Traits.fx(pid, 'peakV', 24) : 0; },
  // 춘제 (샤오후 전용): 스플릿 2 시작 ~ MSI 끝
  spring() { const d = $.Clock.today(), y = d.slice(0, 4), E = $.Schedule.events || [], a = E.find(e => /s2$|spring$/.test(e.base || '') && e.start.startsWith(y)), b = E.find(e => e.base === 'msi' && e.start.startsWith(y)); return !!a && !!b && a.start <= d && d <= b.end; },
  of(pid) {
    this.ensure();
    { const pk = this.peak(pid); if (pk) return pk; }
    if (typeof $.Traits !== 'undefined' && $.Traits.cfg && $.Traits.has(pid, 'worlds') && this.worldsOn()) { const hit = $.Player.find(pid); if (hit) return this.amp(hit.p); }
    return this.st().f[pid] || 0;
  },
  // 화면용 0~100 · 말
  pct(p) { const a = this.amp(p); return Math.min(100, Math.round(50 + this.of(p.id) / a * 45)); },
  word(p) { const v = this.of(p.id) / this.amp(p); return v >= .6 ? '최상' : v >= .2 ? '좋음' : v > -.2 ? '보통' : v > -.6 ? '나쁨' : '최악'; },

  // 시리즈가 끝난 뒤: 양 팀 선수 컨디션 변동
  after(m, series) {
    this.ensure();
    const S = this.st(), sc = $.Season.seriesScore(series);
    [m.t1, m.t2].forEach(tid => {
      const t = $.Schedule.team(tid); if (!t) return;
      const won = (sc[tid] || 0) > (sc[tid === m.t1 ? m.t2 : m.t1] || 0);
      const st = S.streak[tid] || 0; S.streak[tid] = won ? Math.max(1, st + 1) : Math.min(-1, st - 1);
      const played = new Set(series.games.flatMap(x => x.result && x.result.stats ? x.result.stats.map(s => s[0]) : []));
      const line = $.Draft.lineup(t).filter(Boolean).map(p => p.id);
      [...t.players, ...(t.cl || [])].forEach(p => {
        if (p.role === 'COACH') return;
        const r = salt => $.G.rand(($.App.state.seed || '') + m.id + p.id, salt), a = this.amp(p), cur = S.f[p.id] || 0;
        let d;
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
    t.players.forEach(p => {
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
  counselText(p) {
    const r = k => $.G.rand(p.id + $.Clock.today().slice(0, 7), 'cs' + k), pick = (k, a) => a[Math.floor(r(k) * a.length)];
    const open = pick('o', ['감독님, 요즘 제 플레이가 마음에 안 듭니다.', '감독님, 잠깐 시간 괜찮으세요? 요즘 경기가 잘 안 풀려서요.', '감독님, 솔직히 요즘 많이 답답합니다.', '감독님, 최근 경기 보셨으면 아시겠지만 제 폼이 많이 떨어졌어요.']);
    const role = { TOP: ['라인전에서 자꾸 손해를 보고 시작해요.', '텔레포트 타이밍을 계속 놓치고 있어요.'], JGL: ['동선을 짜도 자꾸 한 박자씩 늦어요.', '갱킹 각이 보여도 확신이 안 서서 망설이게 돼요.'], MID: ['라인전은 버티는데 합류 타이밍을 계속 놓쳐요.', '스킬이 손에 안 붙는 느낌이에요.'], BOT: ['한타에서 자리를 자꾸 잘못 잡아요.', '라인전 딜교환에서 계속 손해를 봐요.'], SUP: ['이니시 각이 보여도 손이 늦게 나가요.', '시야 동선이 계속 꼬여요.'] }[p.role] || ['연습 때도 손이 안 따라와요.'];
    const close = (p.age || 20) >= 25 ? pick('c', ['예전처럼 하려면 뭘 바꿔야 할지 같이 이야기해 보고 싶습니다.', '경험으로 버티는 것도 한계가 있네요. 감독님 의견을 듣고 싶습니다.'])
      : pick('c', ['어떻게 해야 할지 모르겠어요. 이야기 좀 하고 싶습니다.', '혼자 해결해 보려 했는데 잘 안 돼요. 조언 부탁드립니다.']);
    return `${open} ${pick('r', role)}\n\n${close}`;
  },
  // 면담 결과 (숫자는 보이지 않는다)
  counselAct(pid, how) {
    const hit = $.Player.find(pid); if (!hit) return;
    const p = hit.p, a = this.amp(p), mor = $.World.morale(), calm = ((p.attributes || {}).mental || {}).composure || 12, amb = ((p.attributes || {}).hidden || {}).ambition || 11, vet = (p.age || 20) >= 26;
    const gain = { enc: calm <= 11 ? 2.5 : 1.5, rest: 2, review: vet ? 2.5 : 2, firm: amb >= 14 || vet ? 3 : calm <= 9 ? -1 : 1 }[how];
    const S = this.st(); S.f[pid] = Math.max(-a, Math.min(a, this.half((S.f[pid] || 0) + gain)));
    const dm = ({ enc: 1, rest: 1, review: 1, firm: gain > 1 ? 1 : -2 })[how]; mor[pid] = (mor[pid] || 0) + dm;
    if (typeof $.Rel !== 'undefined') $.Rel.add(pid, dm * 3, `면담: ${({ enc: '다독임', rest: '휴식', review: '영상 분석', firm: '질책' })[how]}`);
  },

  // ---------- 팀합 · 언어 ----------
  together(a, b, date = $.Clock.today()) {
    const ja = $.Fame.joined(a), jb = $.Fame.joined(b); if (!ja || !jb) return 0;
    const from = ja > jb ? ja : jb; return Math.max(0, $.Fmt.daysBetween(from, date) / 365);
  },
  chemOf(y) { return y <= 1 ? 7 * y : Math.min(12, 7 + 2.5 * (y - 1)); },
  // 팀합 0~12 (주전 다섯의 쌍 평균)
  chem(line) {
    const ps = line.filter(Boolean); if (ps.length < 2) return 0;
    let s = 0, n = 0; ps.forEach((a, i) => ps.slice(i + 1).forEach(b => { s += this.chemOf(this.together(a, b)); n++; }));
    return s / n;
  },
  LEAGUE_LANG: { LCK: 'ko', LPL: 'zh', LEC: 'en', LCS: 'en' },
  langOf(nation) { return nation === 'South Korea' ? 'ko' : ['China', 'Taiwan', 'Hong Kong', 'Macau', 'Macao'].includes(nation) ? 'zh' : 'en'; },
  // 소통 문제 (0 ~ -3): 리그 언어와 다른 주전이 그 팀에서 보낸 기간
  comm(t, line) {
    const L = this.LEAGUE_LANG[t.league]; if (!L) return 0;
    let v = 0;
    line.filter(Boolean).forEach(p => { if (this.langOf(p.nation) === L) return; const j = $.Fame.joined(p), y = j ? $.Fmt.daysBetween(j, $.Clock.today()) / 365 : 0; v -= y < 1 ? 1.5 : y < 2 ? .6 : y < 3 ? .2 : 0; });
    return Math.max(-3, v);
  },
  morale(pid) { const m = ($.World.morale()[pid] || 0); return Math.max(-1.5, Math.min(1.5, m * .25)); },
  // 엔진에 들어가는 개인 보정 (OVR 단위)
  ovr(p) { return this.parts(p).total; },
  parts(p) { if (p && (p.fz || /^fz-/.test(p.id || ''))) return { form: 0, morale: 0, rel: 0, total: 0 };   // 판타지 카드: 강화 말고는 OVR이 오르내리지 않는다
    const form = this.of(p.id), morale = this.morale(p.id), rel = typeof $.Rel !== 'undefined' ? $.Rel.ovr(p.id) : 0; return { form, morale, rel, total: form + morale + rel }; },
  hist(pid) { return ((this.st().hist || {})[pid] || []); },
  // 팀 보정 (tpow 단위): 팀합 최대 +3, 소통 최대 -3
  team(t, line) { return this.chem(line) * .25 + this.comm(t, line) + (typeof Training !== 'undefined' && Training.teamPow ? Training.teamPow(t) : 0); },
};

// ---------- js/training.js ----------
export const Training = {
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
    const s = ($.App.state.training ||= {});
    // 직접 고친 적이 없으면 시기에 맞는 기본 계획을 따른다 (시즌이 시작됐는데 '스토브' 계획이 그대로 남지 않게)
    const want = typeof $.Market !== 'undefined' && $.Market.stove($.Clock.today()) ? 'stove' : 'season';
    const plain = s.grid && this.PRESETS[s.preset] && JSON.stringify(s.grid) === JSON.stringify(this.PRESETS[s.preset].grid.map(r => r.split(',')));   // 기본 계획 그대로인가 (고친 계획은 건드리지 않는다)
    if (!s.grid || (!s.touched && plain && s.preset !== want && s.preset !== 'big')) { s.preset = want; s.grid = this.PRESETS[want].grid.map(r => r.split(',')); }
    return s;
  },
  today() { return $.Clock.today(); },

  // ---------- 훈련 효과 (매일) ----------
  // 그날 요일 칸 3개로: 휴식은 컨디션 회복 · 피로 감소, 스크림·리뷰는 팀워크, 솔랭·스크림·강한 개인 훈련은 피로, 미팅은 사기
  // 팀워크(0~10, 처음 5)는 경기에서 팀 힘으로(6 = 다른 팀과 같음, -0.9 ~ +0.6), 피로(0~100)가 60을 넘으면 매일 컨디션이 깎인다
  EFF: { rest: { cond: .25, fat: -12 }, scrim: { tw: .07, fat: 4 }, review: { tw: .05, fat: 1 }, soloq: { fat: 2 }, ind: { fat: 3 }, meet: { mor: 1 }, media: { fat: 1 } },
  st() { const s = ($.App.state.trainFx ||= { tw: 5, fat: 25 }); return s; },
  dayIdx(d) { return (new Date(d + 'T00:00:00').getDay() + 6) % 7; },   // 월 = 0
  weekFx(grid) {
    const o = { cond: 0, tw: 0, fat: 0, mor: 0 }; grid.flat().forEach(a => { const e = this.EFF[a] || {}; Object.keys(o).forEach(k => { o[k] += e[k] || 0; }); });
    o.tw -= .03 * 7; o.fat -= 3 * 7; return o;   // 팀워크는 하루 0.03씩, 피로는 하루 3씩 자연히 빠진다
  },
  // 최종: 팀 일정 날은 훈련 없음 · 휴가 · 일정 중인 선수는 훈련 효과(컨디션)를 받지 않는다 (옛 away.js, 일정 모듈이 있으면)
  daily(today) {
    if (!flags.away) return Training.dailyBase(today);
    if ($.Away.teamOn(today)) return;
    const t = $.Roster.team(), S = Cond.st(), keep = {};
    if (t && S) t.players.forEach(p => { if ($.Away.on(p.id, today)) keep[p.id] = S.f[p.id]; });
    Training.dailyBase(today);
    if (S) Object.entries(keep).forEach(([pid, v]) => { S.f[pid] = v; });
  },
  dailyBase(today) {
    const t = $.Roster.team(); if (!t || $.App.state.unemployed) return;
    const s = this.plan(), F = this.st(), acts = s.grid[this.dayIdx(today)] || [], ind = $.App.state.individual || {};
    let cond = 0, tw = -.03, fat = -3, mor = 0;
    acts.forEach(a => { const e = this.EFF[a] || {}; cond += e.cond || 0; tw += e.tw || 0; fat += e.fat || 0; mor += e.mor || 0; });
    F.tw = Math.max(0, Math.min(10, F.tw + tw)); F.fat = Math.max(0, Math.min(100, F.fat + fat));
    const S = Cond.st();
    t.players.forEach(p => {
      if (p.role === 'COACH') return;
      const a = Cond.amp(p), it = (ind[p.id] || {}).int, d = cond + (F.fat > 60 ? -(F.fat - 60) / 80 : F.fat < 25 ? .08 : 0) + (it === 'high' ? -.12 : it === 'low' ? .06 : 0);
      if (d) S.f[p.id] = Math.max(-a, Math.min(a, Math.round(((S.f[p.id] || 0) + d) * 100) / 100));
    });
    if (mor) { const M = $.World.morale(); t.players.forEach(p => { if ((M[p.id] || 0) < 3 && $.G.rand(p.id + today, 'mt') < .25) M[p.id] = (M[p.id] || 0) + mor; }); }
  },
  // 경기에 들어가는 팀워크 보정 (tpow 단위, 우리 팀만 — 다른 팀은 늘 보통)
  teamPow(t) { return t && t.id === $.App.state.teamId && !$.App.state.unemployed ? (this.st().tw - 6) * .15 : 0; },

  // ---------- 팀 훈련 일정 ----------
  async schedule(el) {
    await $.Portal.ready;
    const s = this.plan(), keys = Object.keys(this.ACT);
    const count = {}; s.grid.flat().forEach(a => count[a] = (count[a] || 0) + 1);
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head">
          <div class="rs-title"><h2>팀 훈련 일정</h2><span>칸을 누르면 활동이 바뀝니다 · 매일 그날 요일의 계획대로 컨디션 · 팀워크 · 피로가 움직입니다</span></div>
          <select class="ch-sort tr-preset">${Object.entries(this.PRESETS).map(([k, p]) => `<option value="${k}" ${s.preset === k ? 'selected' : ''}>${p.label}</option>`).join('')}</select>
        </div>
        <div class="card tr-wrap">
          <div class="tr-grid">
            <div></div>${this.DAYS.map(d => `<div class="tr-day">${d}</div>`).join('')}
            ${this.SLOTS.map((sl, i) => `<div class="tr-slot">${sl}</div>${s.grid.map((day, j) => { const a = day[i], [l, c] = this.ACT[a]; return `<button class="tr-cell" data-d="${j}" data-s="${i}" style="--c:${c}">${l}</button>`; }).join('')}`).join('')}
          </div>
        </div>
        <div class="cr-grid">
          <div class="card"><div class="card-head"><h3>주간 비중</h3></div>
            ${keys.map(k => { const v = Math.round((count[k] || 0) / 21 * 100); return `<div class="cr-meter"><span><i class="tr-dot" style="background:${this.ACT[k][1]}"></i>${this.ACT[k][0]}</span><div class="cr-bar"><i style="width:${v}%;background:${this.ACT[k][1]}"></i></div><b class="num">${count[k] || 0}</b></div>`; }).join('')}
          </div>
          ${(() => { const F = this.st(), w = this.weekFx(s.grid), sg = v => (v > 0 ? '▲' : v < 0 ? '▼' : '–') + ' ' + Math.abs(v).toFixed(1);
            return `<div class="card"><div class="card-head"><h3>지금 상태 · 이 계획의 한 주</h3></div>
            ${$.Career.meter('팀워크', Math.round(F.tw * 10))}<p class="tr-fx">${(() => { const d = Math.round(w.tw * 100) / 10; return d >= .1 ? `이 계획이면 한 주에 약 ${d} 오릅니다.` : d <= -.1 ? `이 계획이면 한 주에 약 ${-d} 떨어집니다.` : '이 계획이면 지금 수준을 유지합니다.'; })()} 스크림과 리뷰로 오르고, 안 하면 조금씩 떨어집니다. 60을 넘으면 경기에서 다른 팀보다 손발이 잘 맞습니다.</p>
            ${$.Career.meter('피로', Math.round(F.fat), 'inv')}<p class="tr-fx">${w.fat <= -F.fat ? '쉬는 날이 넉넉해 한 주면 피로가 거의 풀립니다.' : w.fat < 0 ? `이 계획이면 한 주에 약 ${Math.round(-w.fat)} 줄어듭니다.` : `이 계획이면 한 주에 약 ${Math.round(w.fat)} 쌓입니다.`} 60을 넘으면 매일 선수 컨디션이 깎이고, 25 아래면 조금씩 오릅니다.</p>
            <p class="tr-fx">휴식은 컨디션을 회복하고, 미팅은 선수 사기를 올리고, 솔랭은 개인 훈련에서 정한 연습 챔피언 숙련도를 올립니다.</p></div>`; })()}
        </div>
      </div>`;
    $.$('.tr-preset', el).onchange = e => { s.preset = e.target.value; s.touched = true; s.grid = this.PRESETS[s.preset].grid.map(r => r.split(',')); this.schedule(el); };
    $.$('.tr-grid', el).onclick = e => {
      const c = e.target.closest('.tr-cell'); if (!c) return;
      const row = s.grid[+c.dataset.d], i = +c.dataset.s;
      row[i] = keys[(keys.indexOf(row[i]) + 1) % keys.length]; s.touched = true;
      this.schedule(el);
    };
  },

  // ---------- 개인 훈련 ----------
  FOCUS: [['lane', '라인전'], ['macro', '운영·시야'], ['teamfight', '한타'], ['mechanics', '피지컬'], ['champ', '챔피언 연습'], ['mental', '멘탈 관리']],
  INT: [['low', '가볍게'], ['mid', '보통'], ['high', '강하게']],
  async individual(el) {
    await Promise.all([$.Portal.ready, $.Mastery.load(), $.Champions.load()]);
    const t = $.Roster.team(), s = ($.App.state.individual ||= {});
    el.innerHTML = `
      <div class="cr-page">
        ${$.Career.head('개인 훈련', `선수마다 집중 분야와 강도를 정합니다. 연습 챔피언은 다음 날부터 ${$.SoloQ.PRACTICE_DAYS}일 동안 솔랭에서 그 챔피언을 자주 하게 합니다.`)}
        <div class="card rs-table-wrap" style="padding:0">
          <table class="rs-table in-table"><thead><tr><th>선수</th><th>집중 분야</th><th>강도</th><th>연습 챔피언</th><th>컨디션</th></tr></thead>
          <tbody>${t.players.map(p => {
            const cur = s[p.id] ||= { focus: this.FOCUS[Math.floor($.G.rand(p.id, 'fc') * 4)][0], int: 'mid' };
            const prac = ($.App.state.practice || {})[p.id];
            const st = $.Roster.status(p);
            return `<tr data-id="${p.id}">
              <td><div class="pl-cell">${$.G.face(p, 'pl-ph')}<div>${$.G.ovr(p)}<b>${$.UI.esc(p.name)}</b>${$.G.pos(p.role)}</div></div></td>
              <td><select class="ch-sort" data-k="focus">${this.FOCUS.map(([v, l]) => `<option value="${v}" ${cur.focus === v ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
              <td><div class="seg in-int">${this.INT.map(([v, l]) => `<button data-k="int" data-v="${v}" class="${cur.int === v ? 'on' : ''}">${l}</button>`).join('')}</div></td>
              <td><div class="ms-c">${prac ? $.SoloQ.ic(prac.c) : ''}<select class="ch-sort" data-k="prac"><option value="">지정 안 함</option>${$.Champions.list.filter(c => c.positions.includes(p.role)).sort((a, b) => a.name.localeCompare(b.name, 'ko')).map(c => `<option value="${c.id}" ${prac && prac.c === c.id ? 'selected' : ''}>${$.UI.esc(c.name)}</option>`).join('')}</select>${prac ? `<small class="cr-dim">${prac.from === $.SoloQ.today() ? '내일부터' : $.SoloQ.pracDaysLeft(p.id) > 0 ? `${$.SoloQ.pracDaysLeft(p.id)}일 남음` : '끝'}</small>` : ''}</div></td>
              <td style="min-width:140px">${$.Career.meter('', st.condition)}</td>
            </tr>`;
          }).join('')}</tbody></table>
        </div>
      </div>`;
    $.$('.in-table', el).addEventListener('change', e => {
      const tr = e.target.closest('tr');
      if (e.target.dataset.k === 'prac') { $.SoloQ.setPractice(tr.dataset.id, e.target.value || null); $.UI.toast(e.target.value ? '연습 챔피언을 지정했습니다. 내일부터 반영됩니다' : '연습 지시를 거뒀습니다'); this.individual(el); return; }
      s[tr.dataset.id][e.target.dataset.k] = e.target.value; $.UI.toast('개인 훈련을 바꿨습니다');
    });
    $.$('.in-table', el).addEventListener('click', e => {
      const b = e.target.closest('button[data-k]'); if (!b) return;
      const tr = b.closest('tr'); s[tr.dataset.id].int = b.dataset.v;   // 강도: 강하게는 매일 컨디션 -0.12, 가볍게는 +0.06 (Training.daily)
      $.$$('button', b.parentNode).forEach(x => x.classList.toggle('on', x === b));
    });
  },

  scrimState(s) {
    if (!s.status) return '<span class="ot-st seeking">답변 대기</span>';
    if (s.status === 'declined') return '<span class="ot-st stable">거절됨</span>';
    if (s.status === 'cancelled') return '<span class="ot-st stable">취소됨 (공식전)</span>';
    if (s.result) return `<span class="ot-st mine">결과 ${s.result}</span>`;
    return `<span class="ot-st vacant">${$.Fmt.dayLabel(s.on)} 확정${s.on === this.today() ? ' · 오늘' : ''}</span>`;
  },

  // ---------- 스크림 ----------
  async scrims(el) {
    await $.Portal.ready;
    const t = $.Roster.team(), booked = ($.App.state.scrims ||= []);
    const others = $.App.db.teams.filter(x => x.id !== t.id && x.league === t.league);
    const intl = $.App.db.teams.filter(x => x.league !== t.league).sort((a, b) => (b.rep || 0) - (a.rep || 0)).slice(0, 4);
    const avail = x => $.G.rand(x.id, 'scrim:' + this.today()) > .35;
    const row = x => {
      const b = booked.find(s => s.team === x.id && (!s.status || (s.status === 'accepted' && !s.result)));
      return `<div class="sm-row">${$.G.team(x, 'sm')}<div><b>${$.UI.esc(x.name)}</b><span>${x.league} · ${$.UI.stars(x.rep || 2)}</span></div>
        <span class="sm-av ${avail(x) ? 'ok' : 'no'}">${avail(x) ? '이번 주 가능' : '일정 꽉 참'}</span>
        <button class="btn-ghost sm-btn" data-t="${x.id}" ${!avail(x) || b ? 'disabled' : ''}>${b ? '신청함' : '신청'}</button></div>`;
    };
    el.innerHTML = `
      <div class="cr-page">
        ${$.Career.head('스크림', '날짜와 판수를 정해 신청합니다. 상대가 수락하면 그날 계속 버튼이 "스크림으로"가 되고, 실제 경기처럼 밴픽 → 전술 → 관전으로 치릅니다. 공식 기록에는 남지 않습니다.')}
        ${$.Scrim.today() ? `<div class="card nx-draft"><span>오늘 ${$.UI.esc($.Sim.josa($.Schedule.team($.Scrim.today().team).name, '과', '와'))} 스크림이 있습니다.</span><button class="btn-primary sm-go">스크림 시작</button></div>` : ''}
        <div class="cr-grid">
          <div class="card"><div class="card-head"><h3>같은 리그 팀</h3></div>${others.map(row).join('')}</div>
          <div class="card"><div class="card-head"><h3>해외 팀 (온라인·부트캠프)</h3></div>${intl.map(row).join('')}
            <h4 class="sv-h">신청한 스크림</h4>
            ${booked.length ? booked.slice().reverse().slice(0, 12).map(s => { const x = $.Schedule.team(s.team); return `<div class="sm-row">${$.G.team(x, 'xs')}<div><b>${$.UI.esc(x.name)}</b><span>${s.on ? $.Fmt.dayLabel(s.on) : s.date.replace(/-/g, '.')} · ${s.incoming ? '요청받음' : '신청'} · ${s.sets}판</span></div>${this.scrimState(s)}</div>`; }).join('') : '<p class="ms-none">아직 신청한 스크림이 없습니다.</p>'}
          </div>
        </div>
      </div>`;
    const go = el.querySelector('.sm-go'); if (go) go.onclick = () => $.Scrim.go();
    el.querySelector('.cr-grid').onclick = e => {
      const b = e.target.closest('.sm-btn'); if (!b || b.disabled) return;
      const x = $.Schedule.team(b.dataset.t), days = $.Scrim.days(x.id);
      if (!days.length) { $.UI.toast('앞으로 7일 안에 양 팀 모두 비는 날이 없습니다'); return; }
      $.UI.modal({ title: `${x.name} 스크림 신청`, body: `<label class="rg-row"><span>날짜</span><select class="ch-sort sm-day">${days.map(d => `<option value="${d}">${$.Fmt.dayLabel(d)}</option>`).join('')}</select></label>
        <label class="rg-row"><span>판수</span><select class="ch-sort sm-sets"><option value="3">3판</option><option value="5">5판</option><option value="2">2판</option></select></label><p class="cr-dim">공식전이 있는 날은 고를 수 없습니다.</p>`,
        actions: [{ label: '취소' }, { label: '신청', primary: true, onClick: () => {
          const on = document.querySelector('.sm-day').value, sets = +document.querySelector('.sm-sets').value;
          booked.push({ id: 's' + Date.now().toString(36), team: x.id, date: this.today(), on, sets }); $.UI.toast('스크림을 신청했습니다'); this.scrims(el);
        } }] });
    };
  },
};

// ---------- js/practice.js ----------
export const Practice = {
  SHARE: .55, SHARE_FOCUS: .75, XP: 3, XP_FOCUS: 5,
  focus(pid) { return (($.App.state.individual || {})[pid] || {}).focus === 'champ'; },
  // 숙련도 진행 (다음 단계까지 %, 대략 며칠)
  info(pid, c) {
    const e = $.Mastery.pool(pid).find(x => x.c === c), stove = typeof $.Market !== 'undefined' && $.Market.stove($.Clock.today());
    const per = (stove ? 6 : 3) * (this.focus(pid) ? this.SHARE_FOCUS * this.XP_FOCUS : this.SHARE * this.XP) * $.MasteryModel.SOLO_XP;
    if (!e) return { m: 0, next: 0, days: null, per };
    return { m: e.m, next: e.next || 0, days: e.m >= $.MasteryModel.MAX ? 0 : Math.max(1, Math.ceil((e.need || 0) / Math.max(.01, per))), per };
  },
  // 챔피언 고르기 창: 포지션 챔피언 → 나머지, 검색
  pick(p, done) {
    const cur = ($.SoloQ.practice()[p.id] || {}).c, mine = Object.fromEntries($.Mastery.pool(p.id).map(e => [e.c, e.m]));
    const list = $.Champions.list.slice().sort((a, b) => (b.positions.includes(p.role) - a.positions.includes(p.role)) || (mine[b.id] || 0) - (mine[a.id] || 0) || a.name.localeCompare(b.name, 'ko'));
    const cell = c => `<button class="pc2-ch ${c.id === cur ? 'on' : ''} ${c.positions.includes(p.role) ? '' : 'off'}" data-c="${c.id}" data-n="${$.UI.esc(c.name)} ${$.UI.esc(c.nameEn || '')}"><img src="${c.icon}" alt="" loading="lazy"><b>${$.UI.esc(c.name)}</b>${mine[c.id] ? `<i class="${$.Mastery.tier(mine[c.id])}">${mine[c.id]}</i>` : ''}</button>`;
    $.UI.modal({ title: `${p.name} 연습 챔피언`, body: `<input class="ch-search pc2-q" type="search" placeholder="챔피언 검색"><p class="cr-dim pc2-note">${$.G.ROLE_KO[p.role] || ''} 챔피언이 먼저 나옵니다. 다른 포지션 챔피언도 연습할 수 있습니다. 숫자는 지금 숙련도.</p><div class="pc2-grid">${list.map(cell).join('')}</div>`,
      actions: [{ label: '닫기' }, ...(cur ? [{ label: '연습 그만두기', onClick: () => { $.SoloQ.setPractice(p.id, null); done && done(); } }] : [])] });
    const root = document.querySelector('#modal-root') || document;
    const q = root.querySelector('.pc2-q'); if (q) { q.oninput = () => { const v = q.value.trim().toLowerCase(); root.querySelectorAll('.pc2-ch').forEach(b => { b.style.display = !v || b.dataset.n.toLowerCase().includes(v) ? '' : 'none'; }); }; setTimeout(() => q.focus(), 50); }
    root.querySelectorAll('.pc2-ch').forEach(b => b.onclick = () => { $.SoloQ.setPractice(p.id, b.dataset.c); $.UI.toast(`${p.name} — ${$.Champions.byId[b.dataset.c].name} 연습을 시작합니다 (내일부터)`); document.querySelectorAll('#modal-root .modal-foot button')[0]?.click(); done && done(); });
  },
  // 연습 챔피언 칸 (아이콘 · 숙련도 · 진행)
  slot(p) {
    const x = $.SoloQ.practice()[p.id], c = x && $.Champions.byId[x.c];
    if (!c) return `<button class="pc2-slot empty" data-pick="${p.id}"><i>＋</i><span>연습 챔피언 정하기</span></button>`;
    const I = this.info(p.id, x.c);
    return `<button class="pc2-slot" data-pick="${p.id}"><img src="${c.icon}" alt=""><div><b>${$.UI.esc(c.name)} <i class="${$.Mastery.tier(I.m)}">${I.m}</i></b><div class="pc2-prog"><i style="width:${Math.round(I.next * 100)}%"></i></div><small>${x.from >= $.Clock.today() ? '내일부터 연습' : I.m >= $.MasteryModel.MAX ? '최고 숙련도' : `다음 단계까지 약 ${I.days}일${this.focus(p.id) ? ' · 집중 연습' : ''}`}</small></div></button>`;
  },
};

// js/growth.js 자리
export function install1() {
$.Engine.on(today => { Growth.record(today); Growth.week(today); });
}
// js/condition.js 자리
export function install2() {
$.Engine.ACTS.counsel = (m, how) => Cond.counselAct(m.ctx.pid, how);

// 대황란: 우리 선수에게 터진 날은 아침에 알려 준다
$.Engine.on(today => {
  const t = typeof $.Roster !== 'undefined' && $.Roster.team(); if (!t || $.App.state.unemployed || typeof $.Traits === 'undefined' || !$.Traits.cfg) return;
  t.players.forEach(p => { if (p.role !== 'COACH' && $.Traits.has(p.id, 'daehwang') && Cond.peak(p.id) && $.Engine.once('peak:' + p.id + ':' + today))
    $.Inbox.push({ from: { name: '코칭스태프', role: 'coach' }, subject: `🌪️ ${p.name}, 대황란!`, link: 'roster-first-team', body: `오늘 ${p.name}의 상태가 심상치 않습니다. 연습에서 손이 보이지 않을 정도입니다 — 오늘 하루는 최고의 상태입니다 (내일이면 원래대로 돌아옵니다).` }); });
});

}
// js/training.js 자리
export function install3() {

$.Views['training-schedule'] = el => Training.schedule(el);
$.Views['training-individual'] = el => Training.individual(el);
$.Views['training-scrims'] = el => Training.scrims(el);
window.addEventListener("DOMContentLoaded", () => $.Engine.on(today => Training.daily(today)));

}
// js/practice.js 자리
export function install4() {
(() => {
  // 기간 없음: 지정한 다음 날부터 바꿀 때까지
  $.SoloQ.pracOn = function (pid, date) {
    const cur = this.practice()[pid], list = [...(this.practiceLog()[pid] || []), ...(cur ? [cur] : [])];
    for (let i = list.length - 1; i >= 0; i--) { const x = list[i]; if (date > x.from && (!x.to || date <= x.to)) return x.c; }
    return null;
  };
  $.SoloQ.pracDaysLeft = function (pid) { return this.practice()[pid] ? Infinity : 0; };
  // 솔랭 숙련도: 연습 판 비중 · 경험치 ↑
  $.Mastery.soloDay = function (today) {
    const stove = typeof $.Market !== 'undefined' && $.Market.stove(today), n = stove ? 6 : 3;
    $.App.db.teams.forEach(t => { const wide = $.Coach.has(t, 'pool-wide') ? 1.4 : 1; [...t.players, ...(t.cl || [])].forEach(p => {
      if (p.role === 'COACH' || p.free) return;
      if (typeof $.Away !== 'undefined' && $.Away.on && $.Away.on(p.id, today) && $.Away.on(p.id, today).kind === 'leave') return;   // 휴가 중
      const pc = $.SoloQ.pracOn(p.id, today), mains = this.mains(p), f = pc && Practice.focus(p.id);
      for (let i = 0; i < n; i++) { const x = $.G.rand(p.id + today, 'mxs' + i); if (pc && x < (f ? Practice.SHARE_FOCUS : Practice.SHARE)) this.addSolo(p.id, pc, (f ? Practice.XP_FOCUS : Practice.XP) * wide); else this.addSolo(p.id, this.wpick(mains, $.G.rand(p.id + today, 'mxw' + i)), wide); }
    }); });
  };

  // ---------- 개인 훈련 화면 ----------
  Training.individual = async function (el) {
    await Promise.all([$.Portal.ready, $.Mastery.load(), $.Champions.load()]);
    const t = $.Roster.team(), s = ($.App.state.individual ||= {}), auto = this.plan().auto;
    const ps = t.players.filter(p => p.role !== 'COACH');
    el.innerHTML = `
      <div class="cr-page pc2">
        <div class="card tr2-head"><div><h2>개인 훈련</h2><span>집중 분야 · 강도 · 연습 챔피언을 선수마다 정합니다. 연습 챔피언은 바꿀 때까지 계속 솔랭에서 연습합니다.</span></div>
          <button class="tr2-auto ${auto ? 'on' : ''}"><i></i>코치에게 맡기기</button></div>
        ${auto ? '<p class="pc2-auto">코치가 매주 월요일 선수별로 가장 약한 분야를 집중 훈련하고 컨디션에 맞춰 강도를 정합니다. 연습 챔피언은 직접 정할 수 있습니다.</p>' : ''}
        <div class="pc2-cards">${ps.map(p => {
          const cur = s[p.id] ||= { focus: this.FOCUS[Math.floor($.G.rand(p.id, 'fc') * 4)][0], int: 'mid' }, st = $.Roster.status(p);
          return `<div class="card pc2-card" data-id="${p.id}">
            <div class="pc2-who">${$.G.face(p, 'pl-ph')}<div><b>${$.G.ovr(p)}${$.UI.esc(p.name)}</b><span>${$.G.pos(p.role)}${typeof $.Away !== 'undefined' ? $.Away.tag(p) : ''}</span></div><div class="pc2-cond"><small>컨디션</small><b class="${st.condition < 40 ? 'neg' : ''}">${st.condition}</b></div></div>
            <div class="pc2-row"><span>집중 분야</span><div class="pc2-chips ${auto ? 'dis' : ''}">${this.FOCUS.map(([v, l]) => `<button data-k="focus" data-v="${v}" class="${cur.focus === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
            <div class="pc2-row"><span>강도</span><div class="seg pc2-int ${auto ? 'dis' : ''}">${this.INT.map(([v, l]) => `<button data-k="int" data-v="${v}" class="${cur.int === v ? 'on' : ''}">${l}</button>`).join('')}</div><small class="pc2-intnote">${cur.int === 'high' ? '성장 ↑ · 컨디션 매일 조금 ↓' : cur.int === 'low' ? '컨디션 회복 · 성장 ↓' : ''}</small></div>
            <div class="pc2-row"><span>연습 챔피언</span>${Practice.slot(p)}</div>
          </div>`; }).join('')}</div>
      </div>`;
    $.$('.tr2-auto', el).onclick = () => { const S = this.plan(); S.auto = !S.auto; if (S.auto) { S.preset = null; S.touched = false; this.plan(); this.autoInd(); } this.individual(el); };
    el.querySelector('.pc2-cards').onclick = e => {
      const pk = e.target.closest('[data-pick]'); if (pk) { const h = $.Player.find(pk.dataset.pick); if (h) Practice.pick(h.p, () => this.individual(el)); return; }
      const b = e.target.closest('button[data-k]'); if (!b) return;
      const S = this.plan(); if (S.auto) { S.auto = false; $.UI.toast('직접 바꿔서 코치 맡기기를 껐습니다'); }
      const id = b.closest('.pc2-card').dataset.id; s[id][b.dataset.k] = b.dataset.v; this.individual(el);
    };
  };

  // ---------- 솔랭 순위: 위에 우리 선수 줄 · 연습 지시는 같은 고르기 창 ----------
  const render = $.SoloQ.render.bind($.SoloQ);
  $.SoloQ.render = async function (el) {
    await render(el);
    const { ladder, team } = this.cache || this.build(), main = el.querySelector('.sq-main'); if (!main) return;
    const ps = team.players.filter(p => p.role !== 'COACH');
    const strip = document.createElement('div'); strip.className = 'sq2-mine';
    strip.innerHTML = ps.map(p => { const a = ladder.find(x => x.player && x.player.id === p.id); return `<div class="card sq2-p ${a ? '' : 'out'}" data-acc="${a ? a.id : ''}">
        <div class="sq2-top">${$.G.face(p, 'pl-ph')}<div><b>${$.UI.esc(p.name)}</b><span>${$.G.pos(p.role)}</span></div><div class="sq2-rank">${a ? `<b>${a.rank}</b><small>위</small>` : '<small>100위 밖</small>'}</div></div>
        <div class="sq2-mid">${a ? `<span>${a.lpNow.toLocaleString()} LP</span><em class="${a.delta > 0 ? 'pos' : a.delta < 0 ? 'neg' : ''}">${a.delta > 0 ? '▲' + a.delta : a.delta < 0 ? '▼' + -a.delta : '–'}</em><span>${this.wr(a)}%</span>` : '<span>최근 판수가 적습니다</span>'}</div>
        ${Practice.slot(p)}</div>`; }).join('');
    main.insertBefore(strip, main.children[1] || null);
    strip.onclick = e => {
      const pk = e.target.closest('[data-pick]'); if (pk) { const h = $.Player.find(pk.dataset.pick); if (h) Practice.pick(h.p, () => { this.cache = null; this.render(el); }); return; }
      const c = e.target.closest('.sq2-p'); if (c && c.dataset.acc) { this.selId = c.dataset.acc; this.drawTable(el); this.drawDetail(el); }
    };
  };
  // 상세의 연습 지시 칸 → 고르기 창
  const dd = $.SoloQ.drawDetail.bind($.SoloQ);
  $.SoloQ.drawDetail = function (el) {
    dd(el);
    const box = el.querySelector('.sq-detail'), sel = box && box.querySelector('.sq-prac-sel'); if (!sel) return;
    const a = this.cache.ladder.find(x => x.id === this.selId); if (!a || !a.player) return;
    const wrap = sel.closest('.sq-box'); wrap.innerHTML = `<div class="sq-box-head"><b>연습 챔피언</b><small>바꿀 때까지 솔랭에서 계속 연습합니다</small></div>${Practice.slot(a.player)}`;
    wrap.querySelector('[data-pick]').onclick = () => Practice.pick(a.player, () => { this.cache = null; this.render(el); });
  };
})();

}
