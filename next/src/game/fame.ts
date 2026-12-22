// 평판 · 라이벌리 · 선수 관계 화면 (3.0.0 7단계): 옛 js/fame.js + rivalry.js + relations.js
//   명성 변화(FameDyn)는 구단 모듈(club.ts). 선수 관계 화면(Relations)은 10단계에서 화면 모듈로
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { Dict } from '../engine/types';
let $: any = {};
export const ENV = ['App', 'Clock', 'Cond', 'Contract', 'Draft', 'Fmt', 'G', 'Mastery', 'Meet', 'Portal', 'Rel', 'Roster', 'Season', 'UI', 'Views', 'World'] as const;
export function link(env: any) { $ = env; }

// ---------- js/fame.js ----------
export const Fame: Dict = {
  cfg: { teams: {}, players: {}, adjust: {}, icon: [], leagueCap: {},
    salary: { top: 20, curve: .0976, floor: .6, repA: .45, iconRep: 300, cap: {} },
    franchise: { perYear: 3, max: 15, asOf: '2026-11-12' } },
  auto: {}, join: {},
  TITLES: [[90, '세계적인 선수'], [75, '국제적으로 알려짐'], [55, '리그 전역에 알려짐'], [35, '팀 팬층에 알려짐'], [15, '하부 리그에 알려짐'], [0, '무명']],
  TEAM_TITLES: [[95, '세계적인 명문'], [85, '국제 강호'], [70, '리그 강호'], [55, '리그 중견'], [0, '하위권']],

  load(r: any, a: any, tn: any) {
    this.cfg = { ...this.cfg, ...(r || {}) };
    this.auto = (a && a.players) || {};
    this.join = (tn && tn.join) || {};
  },

  // ---------- 팀 ----------
  base(t: any) { return t ? (t.fame != null ? t.fame : this.cfg.teams[t.id] != null ? this.cfg.teams[t.id] : 50) : 50; },
  // 지금 명성 = 데이터 값 + 게임 중 변화 (js/fame2.js FameDyn)
  team(t: any) { if (!t) return 50; const d = $.App.state && $.App.state.fameT && $.App.state.fameT[t.id]; return d ? Math.max(0, Math.min(100, Math.round((this.base(t) + d) * 10) / 10)) : this.base(t); },
  // 기존 별(1~5) 자리: 95+ 5 · 85+ 4 · 70+ 3 · 55+ 2 · 그 아래 1
  stars(f: any) { return f >= 95 ? 5 : f >= 85 ? 4 : f >= 70 ? 3 : f >= 55 ? 2 : 1; },
  teamTitle(f: any) { return this.TEAM_TITLES.find(([n]: any) => f >= n)[1]; },

  // ---------- 선수 ----------
  icon(p: any) { return !!p && this.cfg.icon.includes(p.id); },
  // 지금 팀 입단일: 게임 중 옮겼으면 그 계약일, 아니면 실제 기록
  //   팀을 옮길 때 한 번만 기록한다 (예전에는 계약서 서명일을 써서, 재계약하면 입단일이 그날로 바뀌어 팀합 · 프랜차이즈가 0부터 다시 쌓였다)
  joined(p: any) {
    if (!p || p.free) return null;
    const J = ($.App.state.joinT ||= {}), r = J[p.id]; if (r && r.team === p.team) return r.date;
    let d: any;
    if (!p._o || p._o.team === p.team) d = this.join[p.id] || $.Clock.START;   // 원래 팀: 실제 기록 (없으면 게임 시작일)
    else { const c = $.Contract.st().contracts[p.id]; d = (c && c.signed) || $.Clock.today(); }   // 게임 중 옮김: 옮긴 날
    if ($.App.state.teamId) J[p.id] = { team: p.team, date: d };
    return d;
  },
  // 프랜차이즈 점수: 지금 팀에서 뛴 1년마다 +3, 최대 +15
  franchise(p: any, date: any) {
    const j = this.joined(p), F = this.cfg.franchise;
    if (!j || p.level === 'cl' || p.level === 'academy') return 0;
    const yrs = Math.max(0, $.Fmt.daysBetween(j, date || $.Clock.today()) / 365);
    return Math.min(F.max, Math.round(yrs * F.perYear));
  },
  // 인지도: 기준·자동 값(asOf 날 합계)에서 그날의 프랜차이즈 점수를 뺀 값
  known(p: any) {
    for (const src of [this.cfg.players, this.cfg.adjust, this.auto]) if (src[p.id] != null) {
      const j = this.join[p.id], F = this.cfg.franchise;
      const then = j && p.level !== 'cl' && p.level !== 'academy' ? Math.min(F.max, Math.round(Math.max(0, $.Fmt.daysBetween(j, F.asOf) / 365) * F.perYear)) : 0;
      return src[p.id] - then;
    }
    // 기준·자동 값이 없는 선수(새 유망주·2군 등): OVR로 하부 리그 수준까지만
    return Math.max(0, Math.min(30, Math.round(((p.ovr || 60) - 60) * .9)));
  },
  player(p: any) {
    if (!p) return 0;
    const s = ($.App.state && $.App.state.fame) || {};
    if (s[p.id] != null) return s[p.id];
    const d = ($.App.state && $.App.state.fameP && $.App.state.fameP[p.id]) || 0;   // 게임 중 변화 (js/fame2.js)
    return Math.max(0, Math.min(100, d ? Math.round(this.known(p) + this.franchise(p) + d) : this.known(p) + this.franchise(p)));
  },
  title(p: any) { return this.icon(p) ? '종목 스타' : this.TITLES.find(([n]: any) => this.player(p) >= n)[1]; },
  // 프로필 등에 붙이는 표기: "100 · 세계적인 선수 (프랜차이즈 +13)"
  label(p: any) { const f = this.franchise(p); return `${this.player(p)} · ${this.title(p)}${f >= 9 ? ` <small class="cr-dim">· ${Math.round(f / 3)}년째 한 팀</small>` : ''}`; },

  // ---------- 연봉 ----------
  // 실력 연봉(억): OVR 99 = 20억, OVR 1당 약 10%, 최저 6천만 원
  //   1.1.0 새 커리어(econV2): OVR 80 위로는 1당 약 8.5% (80대와 90대 차이를 줄인다: 80 = 4억 · 85 = 6.1억 · 90 = 9.3억 · 99 = 20억 그대로),
  //     80 아래로는 1당 약 12% (후보 · 2군 연봉이 같이 뛰지 않게: 75 = 2.2억 · 70 = 1.2억)
  skillPay(ovr: any) {
    const S = this.cfg.salary, o = ovr || 60;
    if (!($.App.state && $.App.state.econV2)) return Math.max(S.floor, S.top * Math.exp(S.curve * (o - 99)));
    return Math.max(S.floor, S.top * Math.exp(.085 * (Math.max(80, o) - 99)) * Math.exp(.12 * (Math.min(80, o) - 80)));
  },
  // 평판 배수: 1 + 0.45 × (평판/100)^1.5 → 평판 100 = 1.45배, 종목 간판(평판 300) = 3.34배
  mult(p: any) {
    const S = this.cfg.salary, r = this.icon(p) ? S.iconRep : this.player(p);
    return 1 + S.repA * Math.pow(Math.max(0, r) / 100, 1.5);
  },
  // 리그 개인 연봉 상한 (LPL 20억)
  cap(league: any) { return this.cfg.salary.cap[league] || Infinity; },
  pay(p: any, league: any) { return Math.min(this.cap(league), this.skillPay(p.ovr) * this.mult(p)); },
  // 명문 할인: 팀 평판이 선수 평판보다 10 높을 때마다 요구 연봉 3% 할인, 최대 20%
  discount(t: any, p: any) { return Math.min(.2, Math.max(0, (this.team(t) - (this.icon(p) ? 100 : this.player(p))) / 10 * .03)); },
};

// ---------- js/rivalry.js ----------
export const Rivalry: Dict = {
  LIST: [
    { a: 't1', b: 'gen-g', name: '롤 클라시코', alt: '강남 더비', score: 5, desc: 'LCK 최고 인기 구단과 최강 구단의 맞대결입니다. 결승에서 몇 번이고 다시 만난 두 팀입니다.' },
    { a: 'karmine-corp', b: 'movistar-koi', name: '피레네 더비', alt: '프랑스 vs 스페인', score: 5, desc: '피레네 산맥을 사이에 둔 프랑스와 스페인의 맞대결입니다. 팬덤의 열기로는 LEC에서 가장 뜨거운 라이벌입니다.' },
    { a: 'gen-g', b: 'dplus-kia', name: '북벌전', score: 4, desc: '정상을 지키려는 팀과 다시 올라서려는 팀의 맞대결입니다. 만날 때마다 시즌 흐름이 바뀝니다.' },
    { a: 't1', b: 'kt-rolster', name: '통신사 대전', score: 3.5, desc: '국내 두 통신사 구단의 오랜 맞대결입니다. LCK 역사와 함께해 온 라이벌입니다.' },
  ],
  of(a: any, b: any) { return this.LIST.find((r: any) => (r.a === a && r.b === b) || (r.a === b && r.b === a)) || null; },
  forTeam(id: any) { return this.LIST.filter((r: any) => r.a === id || r.b === id); },
  other(r: any, id: any) { return r.a === id ? r.b : r.a; },
  // 우리 팀의 라이벌 구단 id 목록
  mine() { const id = $.App.state.teamId; return id ? this.forTeam(id).map((r: any) => this.other(r, id)) : []; },
  isRival(id: any) { return this.mine().includes(id); },
  // 별 다섯 칸: 꽉 찬 별 · 반 별(왼쪽만 칠한 별) · 빈 별
  stars(score: any) { const full = Math.floor(score), half = score - full >= .5; return '★'.repeat(full) + (half ? '<s>★</s>' : '') + '<i>' + '★'.repeat(5 - full - (half ? 1 : 0)) + '</i>'; },
  badge(r: any) { return r ? `<span class="rv-badge" title="${$.UI.esc(r.desc)}">⚔ ${$.UI.esc(r.name)} <b>${this.stars(r.score)}</b></span>` : ''; },
  // 경기 기준
  ofMatch(m: any) { return m && m.t1 && m.t2 ? this.of(m.t1, m.t2) : null; },

  // 우리 라이벌전이 끝난 뒤: 팬 · 선수단 분위기 (점수만큼 크게)
  after(m: any, series: any) {
    const my = $.App.state.teamId, r = this.ofMatch(m); if (!r || $.App.state.unemployed || (m.t1 !== my && m.t2 !== my)) return;
    const sc = $.Season.seriesScore(series), o = m.t1 === my ? m.t2 : m.t1, won = (sc[my] || 0) > (sc[o] || 0), k = r.score / 5;
    $.World.apply(won ? { fans: Math.round(3 * k + 1), moraleAll: r.score >= 4 ? 1 : 0 } : { fans: -Math.round(3 * k + 1), moraleAll: r.score >= 4.5 ? -1 : 0 }, { why: `${r.name} ${won ? '승리' : '패배'}` });
    const H = ($.App.state.rivalLog ||= {}), key = [r.a, r.b].join('|'), h = (H[key] ||= { w: 0, l: 0 }); won ? h.w++ : h.l++;
  },
  // 이 커리어에서의 맞대결 전적 (우리 기준)
  record(r: any) { const h = ($.App.state.rivalLog || {})[[r.a, r.b].join('|')]; return h || { w: 0, l: 0 }; },
};

// ---------- js/relations.js ----------
export const Relations: Dict = {
  bar(v: any) { const c = v >= 60 ? 'good' : v >= 40 ? 'mid' : 'bad'; return `<div class="rl-bar ${c}"><i style="width:${v}%"></i></div>`; },
  ago(d: any) { const n = $.Fmt.daysBetween(d, $.Clock.today()); return n <= 0 ? '오늘' : n < 30 ? `${n}일 전` : d.slice(5).replace('-', '.'); },
  async render(el: any) {
    await Promise.all([$.Portal.ready, $.Mastery.load()]);
    const t = $.Roster.team(), ps = t.players.filter((p: any) => p.role !== 'COACH').sort((a: any, b: any) => (a.sub - b.sub) || $.G.ROLES.indexOf(a.role) - $.G.ROLES.indexOf(b.role));
    const line = $.Draft.lineup(t).filter(Boolean), chem = $.Cond.chem(line), comm = $.Cond.comm(t, line);
    const avg = ps.length ? Math.round(ps.reduce((s: any, p: any) => s + $.Rel.of(p.id), 0) / ps.length) : 0;
    const warm = ps.filter((p: any) => $.Rel.of(p.id) >= 75), cold = ps.filter((p: any) => $.Rel.of(p.id) < 35);
    const row = (p: any) => {
      const v = $.Rel.of(p.id), st = $.Roster.status(p), [ml, mc] = $.Roster.MORALE[st.morale], log = $.Rel.log(p.id).slice(0, 3);
      return `<tr>
        <td>${$.G.pos(p.role)}</td>
        <td><div class="pl-cell">${$.G.face(p, 'pl-ph')}<div>${$.G.ovr(p)}<b>${$.UI.esc(p.name)}</b>${p.sub ? ' <small>(후보)</small>' : ''}</div></div></td>
        <td class="rl-v">${this.bar(v)}<b>${$.Rel.word(p.id)}</b><small>${v}</small></td>
        <td><span class="morale ${mc}">${ml}</span></td>
        ${''}
        <td class="rl-log">${log.length ? log.map((e: any) => `<div><em class="${e.v > 0 ? 'up' : 'dn'}">${e.v > 0 ? '▲' : '▼'}${Math.abs(e.v)}</em> ${$.UI.esc(e.why || '기타')} <small>${this.ago(e.d)}</small></div>`).join('') : '<small class="cr-dim">아직 변화 없음</small>'}</td>
      
        <td><button class="btn-ghost btn-sm rl-meet" data-meet="${p.id}">${$.Meet.left(p.id) ? `면담 (${$.Meet.left(p.id)}일 뒤)` : '면담'}</button></td>
      </tr>`;
    };
    // 팀합 표: 두 선수가 지금 팀에서 같이 보낸 기간
    const grid = line.length >= 2 ? `<table class="rl-grid"><thead><tr><th></th>${line.map((p: any) => `<th>${$.G.pos(p.role)}<span>${$.UI.esc(p.name)}</span></th>`).join('')}</tr></thead><tbody>
      ${line.map((a: any) => `<tr><th>${$.G.pos(a.role)}<span>${$.UI.esc(a.name)}</span></th>${line.map((b: any) => {
        if (a === b) return '<td class="self"></td>';
        const y = $.Cond.together(a, b), c = $.Cond.chemOf(y);
        return `<td class="c${Math.min(4, Math.floor(c / 3))}" title="${$.UI.esc(a.name)} · ${$.UI.esc(b.name)} 같이 뛴 기간 ${y.toFixed(1)}년">${y >= 1 ? y.toFixed(1) + '년' : Math.round(y * 12) + '개월'}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table>` : '<p class="ms-none">주전이 두 명 이상이어야 볼 수 있습니다.</p>';
    const L = $.Cond.LEAGUE_LANG[t.league], foreign = line.filter((p: any) => $.Cond.langOf(p.nation) !== L);
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head">
          <div class="rs-title"><h2>선수 관계 <small>${$.UI.esc(t.name)}</small></h2><span>감독과의 관계는 면담 · 약속 · 라커룸 한마디 · 트레이드설 같은 일로 움직입니다. 재계약 협상과 이적 요청에 크게, 경기력에는 아주 조금 영향을 줍니다.</span></div>
          <div class="rs-stats">
            <div><span class="k">평균 관계</span><b>${avg}</b></div>
            <div><span class="k">두터움 이상</span><b>${warm.length}</b></div>
            <div><span class="k">서먹함 이하</span><b class="${cold.length ? 'warn' : ''}">${cold.length}</b></div>
            <div><span class="k">팀합</span><b>${chem.toFixed(1)}<small>/12</small></b></div>
          </div>
        </div>
        ${cold.length ? `<div class="card rl-alert"><b>관계가 나쁜 선수</b><span>${cold.map((p: any) => $.UI.esc(p.name)).join(', ')} — 재계약 협상이 어렵고, 계속 나빠지면 이적을 요청할 수 있습니다. 면담이나 약속으로 풀어 보세요.</span></div>` : ''}
        <div class="card" style="padding:0"><div class="card-head" style="padding:14px 16px 0"><h3>감독과의 관계</h3></div>
          <table class="rs-table rl-table"><thead><tr><th>포지션</th><th>선수</th><th>관계</th><th>사기</th><th>최근 변화</th><th></th></tr></thead><tbody>${ps.map(row).join('')}</tbody></table>
        </div>
        <div class="cr-grid">
          <div class="card"><div class="card-head"><h3>선수 간 호흡 <small>주전끼리 같이 뛴 기간</small></h3></div>${grid}
            <p class="cr-dim rl-note">같이 뛴 첫 1년 동안 빠르게 오르고, 그 뒤로는 천천히 오릅니다. 팀합은 주전 다섯의 평균이며 경기력에 더해집니다.</p></div>
          <div class="card"><div class="card-head"><h3>소통</h3></div>
            ${foreign.length ? foreign.map((p: any) => { const j = Fame.joined(p), y = j ? $.Fmt.daysBetween(j, $.Clock.today()) / 365 : 0; return `<div class="rl-lang">${$.G.face(p, 'pl-ph')}<div><b>${$.UI.esc(p.name)}</b><small>${$.G.nationName(p.nation)} · 팀에서 ${y.toFixed(1)}년</small></div><span class="${y < 1 ? 'bad' : y < 2 ? 'mid' : 'good'}">${y < 1 ? '소통 문제 큼' : y < 2 ? '조금 불편' : y < 3 ? '거의 없음' : '문제없음'}</span></div>`; }).join('') : '<p class="ms-none">주전이 모두 리그 공용어를 씁니다.</p>'}
            <p class="cr-dim rl-note">${comm ? `소통 문제로 경기력 ${comm.toFixed(1)} (최대 -3). ` : ''}리그 언어와 다른 선수는 팀에서 3년이 지나면 문제가 사라집니다.</p></div>
        </div>
      </div>`;
    el.querySelectorAll('[data-meet]').forEach((b: any) => b.onclick = () => $.Meet.open(b.dataset.meet));
  },
};

// js/fame.js 자리
export function install1() {

}
// js/rivalry.js 자리
export function install2() {

}
// js/relations.js 자리
export function install3() {
$.Views['roster-relations'] = (el: any) => Relations.render(el);
}
