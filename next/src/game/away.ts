// @ts-nocheck
// 선수 일정 · 휴가 (3.0.0 7단계): 옛 js/away.js
//   away의 Training.daily 감싸기(팀 일정 날 훈련 없음 · 휴가 중인 선수는 훈련 효과 없음)는 성장 모듈이 있으면 그쪽 Training.daily에서 한 벌로 (growth.ts)
//   그대로 감싸는 것: Draft.lineup · Scrim.days/today/go · Meet.topics/react (그 파일을 옮길 때) · Roster.cell · Player.open 화면은 10단계
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import { flags } from './flags';
let $: any = {};
export const ENV = ['App', 'Clock', 'Cond', 'Draft', 'Engine', 'Fmt', 'G', 'Inbox', 'Market', 'Meet', 'Player', 'Register', 'Rel', 'Roster', 'Scrim', 'Store', 'Training', 'UI', 'World'] as const;
export function link(env) { $ = env; flags.away = true; }

// ---------- js/away.js ----------
export const Away = {
  st() { const s = ($.App.state.away ||= {}); s.p ||= {}; s.team ||= {}; return s; },
  my() { return $.App.state.teamId; },
  mine(pid) { const h = $.Player.find(pid); return !!(h && h.t && h.t.id === this.my()); },
  on(pid, d = $.Clock.today()) { const r = this.st().p[pid]; return r && r.from <= d && d <= r.to ? r : null; },
  teamOn(d = $.Clock.today()) { return this.st().team[d] || null; },
  // 이 선수가 오늘 빠지는 이유 (팀 일정 포함)
  why(p, d = $.Clock.today()) { if (!p || !this.mine(p.id)) return null; const r = this.on(p.id, d); if (r) return r; const t = this.teamOn(d); return t ? { kind: 'event', why: t } : null; },
  tag(p) { const r = this.why(p); return r ? `<i class="aw-tag ${r.kind}" title="${$.UI.esc(r.why || '')}">${r.kind === 'leave' ? '휴가' : '일정'}</i>` : ''; },
  matchDay(d) { return typeof $.Scrim !== 'undefined' && $.Scrim.busy(this.my(), d); },
  // 공식전 · 스크림 · 다른 일정이 없는 날 (from 다음 날부터)
  nextFree(from, min = 1) {
    for (let i = min; i < 40; i++) { const d = $.Store.addDays(from, i); if (!this.matchDay(d) && !this.teamOn(d) && !($.App.state.scrims || []).some(s => s.on === d && s.status === 'accepted' && !s.result)) return d; }
    return $.Store.addDays(from, min);
  },
  // 공식전 전날까지로 자른다
  clip(from, days) { let to = from; for (let i = 1; i < days; i++) { const d = $.Store.addDays(from, i); if (this.matchDay(d)) break; to = d; } return this.matchDay(from) ? null : to; },
  set(pid, kind, from, to, why) { this.st().p[pid] = { kind, from, to, why }; },
  teamEvent(d, why) { this.st().team[d] = why; ($.App.state.scrims || []).forEach(s => { if (s.on === d && !s.result && s.status !== 'declined') { s.status = 'cancelled'; } }); },
  recall(pid) {
    const r = this.on(pid); if (!r || r.kind !== 'leave') return;
    const h = $.Player.find(pid); if (!h) return;
    this.st().p[pid] = { ...r, to: $.Store.addDays($.Clock.today(), -1), recalled: $.Clock.today() };
    $.Rel.add(pid, -6, '휴가 중 조기 복귀'); const M = $.World.morale(); M[pid] = (M[pid] || 0) - 1;
    $.Inbox.push({ from: { name: h.p.name, role: 'player', photo: h.p.photo }, subject: `${h.p.name}, 휴가를 줄이고 복귀했습니다`, body: ['…알겠습니다. 바로 복귀하겠습니다.', '네, 팀이 필요하다면 돌아가야죠. 조금 아쉽긴 하네요.', '휴가가 짧아져서 아쉽지만 준비하겠습니다.'][Math.floor($.G.rand(pid + $.Clock.today(), 'rc') * 3)] });
  },

  // ---------- 휴가 요청 ----------
  REASONS: [
    ['가족 결혼식', '형이 결혼을 해서요. 가족 행사라 꼭 가 봐야 할 것 같습니다.', 2],
    ['할머니 병문안', '할머니가 편찮으셔서 병원에 한번 다녀오고 싶습니다.', 2],
    ['번아웃', '요즘 많이 지쳐서요… 며칠만 쉬고 오면 다시 집중할 수 있을 것 같습니다.', 3],
    ['손목 치료', '손목이 계속 시큰거려서 병원에서 제대로 치료를 받고 싶습니다.', 2],
    ['병역 서류', '병무청에 처리할 서류가 있어서 하루 다녀와야 합니다.', 1],
    ['개인 사정', '개인적인 일이 좀 있어서요. 자세히 말씀드리기는 어렵지만 며칠만 부탁드립니다.', 2],
    ['이사', '이번에 부모님 이사를 도와드려야 해서요.', 1],
    ['졸업식', '동생 졸업식이라 가족들이 다 모이는데 저도 가고 싶습니다.', 1],
    ['고향 방문', '고향에 못 간 지 너무 오래돼서 부모님 얼굴 좀 뵙고 오고 싶어요.', 3],
  ],
  daily(today) {
    const t = $.Roster.team(); if (!t || $.App.state.unemployed) return;
    // 공식전 날: 휴가 중인 선수는 돌아온다
    if (this.matchDay(today)) Object.entries(this.st().p).forEach(([pid, r]) => { if (r.kind === 'leave' && r.from <= today && today <= r.to) r.to = $.Store.addDays(today, -1); });   // 휴가만 (국가대표 소집 · 행사 일정은 그대로)
    // 휴가 중: 컨디션 회복 · 사기 조금
    const S = typeof $.Cond !== 'undefined' ? $.Cond.st() : null;
    t.players.forEach(p => { const r = this.on(p.id, today); if (r && r.kind === 'leave' && S) S.f[p.id] = Math.min($.Cond.amp(p), (S.f[p.id] || 0) + .25); });
    // 요청: 스토브리그에 더 자주
    const r = $.G.rand(($.App.state.seed || '') + today, 'awq');
    if (r > ($.Market.stove(today) ? .035 : .015)) return;
    const ps = t.players.filter(p => p.role !== 'COACH' && !this.on(p.id, today)); if (!ps.length) return;
    const p = ps[Math.floor($.G.rand(today, 'awp') * ps.length)], RS = this.REASONS.filter(x => x[0] !== '병역 서류' || ((p.nation || 'South Korea') === 'South Korea' && !['exempt', 'served'].includes(p.military))), [why, line, days] = RS[Math.floor($.G.rand(today + p.id, 'awr') * RS.length)];   // 병역 서류: 병역이 남은 한국 선수만 (대만 선수 HongQ가 병무청에 가던 문제)
    const from = this.nextFree(today, 1), to = this.clip(from, days); if (!to) return;
    if (!$.Engine.once('awReq:' + p.id + ':' + today.slice(0, 7))) return;
    const n = $.Fmt.daysBetween(from, to) + 1;
    $.Inbox.push({ from: { name: p.name, role: 'player', photo: p.photo }, subject: `${p.name}, 휴가를 요청합니다 (${why})`, priority: 'todo', ctx: { pid: p.id, player: p.name, from, to, why, on: $.Store.addDays(from, -1) >= today ? $.Store.addDays(from, -1) : today },
      body: `감독님, ${line}\n\n${$.Fmt.dayLabel(from)}${n > 1 ? ` ~ ${$.Fmt.dayLabel(to)} (${n}일)` : ' 하루'} 쉬고 싶습니다.\n\n(휴가 중에는 훈련 · 스크림에 빠집니다. 공식 경기 전에는 돌아옵니다)`,
      choices: [
        { label: '허락한다', act: 'awLeave', arg: 'ok', reply: '선수가 고마워합니다.' },
        n > 1 && { label: '하루만 허락한다', act: 'awLeave', arg: 'short', reply: '선수가 아쉬워하면서도 받아들였습니다.' },
        { label: '지금은 안 된다고 한다', act: 'awLeave', arg: 'no', reply: '선수가 실망한 눈치입니다.' },
      ].filter(Boolean) });
  },
};

// js/away.js 자리
export function install1() {
$.Engine.ACTS.awLeave = (m, how) => {
  const c = m.ctx, M = $.World.morale(), pid = c.pid, burn = /번아웃|치료/.test(c.why);
  if (how === 'no') { $.Rel.add(pid, burn ? -8 : -5, `휴가 거절 (${c.why})`); M[pid] = (M[pid] || 0) - (burn ? 2 : 1); return; }
  const to = how === 'short' ? c.from : c.to;
  Away.set(pid, 'leave', c.from, to, c.why);
  $.Rel.add(pid, how === 'short' ? 1 : 4, `휴가 허락 (${c.why})`); M[pid] = (M[pid] || 0) + (how === 'short' ? 0 : 1);
};
$.Engine.on(today => { try { if ($.App.state.teamId) Away.daily(today); } catch (e) { console.warn('[away]', e); } });

(() => {
  // 라인업: 우리 팀에서 휴가 · 일정 중인 선수는 빼고 (스크림 · 훈련용). 공식전 날에는 위에서 휴가를 끝낸다
  const lu = $.Draft.lineup.bind($.Draft);
  $.Draft.lineup = function (t, raw) {
    if (!t || t.id !== $.App.state.teamId || (typeof $.Register !== 'undefined' && !raw && $.Register.forTeam(t))) return lu(t, raw);
    const out = Away.st().p, today = $.Clock.today();
    if (!t.players.some(p => Away.on(p.id, today))) return lu(t, raw);
    const pick = (L, r) => L.filter(p => p.role === r && !Away.on(p.id, today)).sort((a, b) => (a.sub - b.sub) || (b.ovr || 0) - (a.ovr || 0))[0];
    return $.G.ROLES.map(r => pick(t.players, r) || pick(t.cl || [], r) || null);   // 대신 뛸 1군 후보가 없으면 2군에서
  };
  // 스크림: 팀 일정 날은 잡을 수 없다 · 그날 스크림이 있으면 막는다
  if (!flags.people) {   // 사람 모듈이 있으면 Scrim · Meet에서 (people.ts)
  const days = $.Scrim.days.bind($.Scrim);
  $.Scrim.days = oppId => days(oppId).filter(d => !Away.teamOn(d));
  // 선수단 일정(스폰서 행사 · 초청전) 날 잡혀 있던 스크림은 취소한다. 예전에는 '오늘 스크림'으로 남아 진행이 막히고 스크림도 못 해 게임이 멈췄다
  const today0 = $.Scrim.today.bind($.Scrim);
  $.Scrim.today = function () { const d = $.Clock.today(), ev = Away.teamOn(d); if (!ev) return today0(); ($.App.state.scrims || []).forEach(s => { if (s.on === d && !s.result && s.status === 'accepted') { s.status = 'cancelled'; s.why = ev; } }); return null; };
  const go = $.Scrim.go.bind($.Scrim);
  $.Scrim.go = function (s) { const ev = Away.teamOn(); if (ev) { $.UI.toast(`오늘은 선수단 일정(${ev})이 있어 스크림을 할 수 없습니다.`, 3500); return; } return go(s); };
  }
  // 훈련: 팀 일정 날은 훈련 없음, 휴가 · 일정 중인 선수는 훈련 효과를 받지 않는다
  if (!flags.growth) { const tr = $.Training.daily.bind($.Training);   // 성장 모듈이 있으면 Training.daily에서 (growth.ts)
  $.Training.daily = function (today) {
    if (Away.teamOn(today)) return;
    const t = $.Roster.team(), S = typeof $.Cond !== 'undefined' ? $.Cond.st() : null, keep = {};
    if (t && S) t.players.forEach(p => { if (Away.on(p.id, today)) keep[p.id] = S.f[p.id]; });
    tr(today);
    if (S) Object.entries(keep).forEach(([pid, v]) => { S.f[pid] = v; });
  } }

  // 로스터 이름 옆 표시
  const cell = $.Roster.cell.bind($.Roster);
  $.Roster.cell = function (p, key) { const h = cell(p, key); return key === 'name' ? h.replace(/<\/b>/, `</b>${Away.tag(p)}`) : h; };
  // 선수 프로필: 휴가 표시 · 빠른 복귀 · 휴가 주기
  const open = $.Player.open.bind($.Player);
  $.Player.open = async function (id) {
    await open(id);
    const back = document.querySelector('.pp-back'), hit = this.find(id); if (!back || !hit || !Away.mine(id) || hit.p.role === 'COACH') return;
    const h2 = back.querySelector('.pp-head h2'); if (h2) h2.insertAdjacentHTML('beforeend', Away.tag(hit.p));
    const foot = back.querySelector('.pp-foot'), r = Away.on(id); if (!foot) return;
    const b = document.createElement('button'); b.className = 'btn-ghost';
    if (r && r.kind === 'leave') { b.textContent = '휴가 중 — 빨리 복귀시키기'; b.title = `${r.why} · ${$.Fmt.dayLabel(r.to)}까지. 복귀시키면 관계가 떨어집니다`; b.onclick = () => { Away.recall(id); back.remove(); this.open(id); }; }
    else if (!r) { b.textContent = '휴가 주기'; b.title = '이틀 쉬게 합니다 (공식전 전날까지)'; b.onclick = () => { const from = $.Clock.today(), to = Away.clip(from, 2); if (!to) { $.UI.toast('오늘은 공식 경기가 있어 휴가를 줄 수 없습니다.'); return; } Away.set(id, 'leave', from, to, '감독이 준 휴식'); $.Rel.add(id, 3, '감독이 휴가를 줌'); const M = $.World.morale(); M[id] = (M[id] || 0) + 1; $.UI.toast(`${hit.p.name}에게 ${$.Fmt.dayLabel(to)}까지 휴가를 줬습니다`); back.remove(); this.open(id); }; }
    else return;
    foot.insertBefore(b, foot.firstChild);
  };
  // 면담: 지쳐 보이거나 사기가 낮으면 '며칠 쉬고 오라고 한다'
  if (!flags.people) {
  const tp = $.Meet.topics.bind($.Meet);
  $.Meet.topics = function (p) { const L = tp(p); const st = $.Roster.status(p); if (!Away.on(p.id) && (st.morale <= 2 || (typeof $.Cond !== 'undefined' && ($.Cond.st().f[p.id] || 0) < -.3))) L.push({ k: 'rest', label: '며칠 쉬고 오라고 한다', desc: '이틀 휴가를 줍니다. 그동안 훈련 · 스크림에서 빠집니다.' }); return L; };
  const rc = $.Meet.react.bind($.Meet);
  $.Meet.react = function (p, k) {
    if (k !== 'rest') return rc(p, k);
    const from = $.Clock.today(), to = Away.clip(from, 2); if (!to) return [0, 0, '오늘 경기가 있어서요… 경기 끝나고 쉬겠습니다.'];
    Away.set(p.id, 'leave', from, to, '면담 후 휴식');
    return [5, 2, ['감사합니다. 솔직히 좀 지쳐 있었어요. 푹 쉬고 오겠습니다.', '정말요? 이틀만 쉬어도 훨씬 나을 것 같아요.', '배려해 주셔서 감사합니다. 머리 좀 비우고 오겠습니다.'][Math.floor($.G.rand(p.id + from, 'rest') * 3)]];
  };
  }
})();
}
