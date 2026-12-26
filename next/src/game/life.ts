// 선수 생활 · 은퇴 · 성과 보너스 · 상호 해지 (3.0.0 7단계): 옛 js/life.js + bonus.js + mutual.js
//   life의 Squad.apply 감싸기(앞뒤 처리)는 선수단 모듈이 있으면 그쪽 Squad.apply에서 한 벌로 (squad.ts)
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { Player } from '../types/game';
import { addRookies, realRetire } from '../legacy/timeline';
import { openMutual } from '../ui/react';
import type { Dict } from '../engine/types';
import { flags } from './flags';
import type { GameState, Team } from '../types/game';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['$', 'App', 'Attributes', 'Career', 'Clock', 'Coach', 'Contract', 'Data', 'Deal', 'Engine', 'Fmt', 'G', 'Ident', 'Inbox', 'Market', 'Neg', 'Persona', 'Player', 'Rel', 'Roster', 'Schedule', 'Sim', 'Squad', 'Store', 'UI', 'World'] as const;
export function link(env: Env) { $ = env; flags.life = true; }

// ---------- js/life.js ----------
export const Life: Dict = {
  ENLIST_MIN: 2027,          // 유예: 가장 빠른 입대 시즌
  SERVICE_DAYS: 548,         // 18개월
  BACK: [.10, .25],          // 전역 뒤 복귀 확률 (입대 전 OVR 85 이상이면 뒤쪽)
  st() { const s = ($.App.state.life ||= {} as GameState['life']); ['retired', 'service', 'dance', 'mil', 'coaches', 'rookies', 'ask'].forEach((k) => s[k] ||= {}); return s; },
  r(...k: any[]) { return $.G.rand(($.App.state.seed || '') + ':life:' + k.join(':'), 'lf'); },
  year(d: string) { return +String(d).slice(0, 4); },

  // ---------- 병역 ----------
  mil(p: Player) { const o = this.st().mil[p.id]; return o ? o.v : p.military; },
  deadline(p: Player) {
    if (!p || p.role === 'COACH' || p.nation !== 'South Korea' || this.mil(p) !== 'none' || !p.birthdate) return null;
    const ext = (this.st().mil[p.id] || {}).ext;   // 입영 연기 (만 30세까지)
    return Math.max(this.year(p.birthdate) + (ext || 28), this.ENLIST_MIN, this.nextClose());
  },
  // 다음 결산(월즈 다음 날) 연도. 기한이 이미 지났는데 결산을 거치지 않은 선수(예전 세이브 · 결산일을 건너뜀)는 다음 결산에서 처리한다.
  //   예전에는 기한 연도가 지난 채로 남아, 계약할 때마다 만료일이 과거(기한 해 11월)로 잘려 다음 날 바로 '계약 만료'가 됐다 (베타 제보: Teddy)
  nextClose() {
    if (typeof $.Schedule === 'undefined' || !$.Schedule.worldsEnd || !$.Schedule.events || !$.Schedule.tpl) return 0;   // 일정을 읽기 전 (게임 시작 · 불러오기 직후)
    const today = $.Clock.today(), y = this.year(today);
    return today <= $.Store.addDays($.Schedule.worldsEnd(y), 1) ? y : y + 1;
  },
  // 연기 사유: 28세 해에 한 번만 (이미 30세 기준이면 없음)
  canDelay(p: Player, cy: number) { if ((this.st().mil[p.id] || {}).ext || this.year(p.birthdate) + 30 <= cy) return false; const amb = ((p.attributes || {}).hidden || {}).ambition || 11; return (p.ovr || 0) >= 85 || ((p.ovr || 0) >= 80 && amb >= 14); },
  delay(p: Player, t: Team, why: string) {
    this.st().mil[p.id] = { v: 'none', ext: 30, why };
    $.Market.post(`[병역] ${p.name}, 입영 연기`, `${$.Sim.josa(p.name, '이', '가')} 입영을 연기했습니다. ${this.year(p.birthdate) + 30}년 시즌까지 현역으로 뜁니다.`, p.id);
    if (t && t.id === $.App.state.teamId) $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} 입영 연기`, body: `${$.Sim.josa(p.name, '이', '가')} 입영을 연기했습니다 (만 30세 상한). 입대 기한은 ${this.year(p.birthdate) + 30}년 시즌 뒤입니다.` });
  },
  // 계약 가능 최대 연수 (입대 시즌까지). 기한이 없으면 null
  maxYears(p: Player) { const D = this.deadline(p); if (D == null) return null; return Math.max(0, D - this.year($.Contract.seasonEnd($.Player.find(p.id)?.t || {} as Team))); },
  capEnd(p: Player, end: string) { const D = this.deadline(p); if (D == null || !end) return end; const cap = `${D}${end.slice(4)}`; return end > cap ? cap : end; },
  gone(pid: string) { const s = this.st(); return !!(s.retired[pid] || s.service[pid]); },

  // ---------- 로스터 반영 (Squad.apply 앞뒤) ----------
  pre() {
    const F = $.App.db && $.App.db.free; if (!F) return;
    const base = (F._base ||= [...F.players]), have = new Set(base.map((p: any) => p.id));
    Object.values(this.st().rookies).forEach((p: any) => { if (!have.has(p.id)) base.push(p); });
    addRookies(base);   // 레거시: 실제 데뷔한 신인
    if ($.App.state.fantasy) this.unretire(base);
  },
  // 판타지에는 은퇴 · 입대가 없다: 예전 버전에서 떠난 실제 선수를 FA로 돌려놓는다 (다음 스토브리그에 팀들이 데려간다). 전향한 코치 자리는 없앤다. 게임이 만든 선수는 그대로
  unretire(free: Player[]) {
    const s = this.st(), ids = [...new Set([...Object.keys(s.retired), ...Object.keys(s.service)])]; s.ask = {}; if (!ids.length) return;
    const real = new Map<string, Player>(); [...$.App.db.teams.flatMap((t) => t._base ? [...t._base.players, ...(t._base.cl || [])] : [...t.players, ...(t.cl || [])]), ...free].forEach((p: Player) => { if (p.role !== 'COACH' && !p.gen && !p.rookie && !p.fz) real.set(p.id, p); });
    const M = $.Contract.st(), sx = $.App.state.sx || {}, back: string[] = [];
    ids.forEach((id) => {
      const p = real.get(id); if (!p) return;
      delete s.retired[id]; delete s.service[id]; delete s.coaches[id]; delete M.contracts[id]; M.moves[id] = 'free'; back.push(id);
      if (p.nation === 'South Korea') s.mil[id] = { v: 'served' };   // 입대 기한이 다시 걸려 계약이 잘리지 않게
      Object.values((sx.add || {}) as Dict).concat(Object.values((sx.rem || {}) as Dict)).forEach((o: Dict) => { if (Array.isArray(o)) { const i = o.findIndex((x: Dict) => x.id === id); if (i >= 0) o.splice(i, 1); } else delete o[id]; });
      if (sx.pool) sx.pool = sx.pool.filter((x: Dict) => x.id !== id); if (sx.stats) delete sx.stats[id];
    });
    if (back.length) $.App.db.teams.forEach((t) => { if (t.staff) t.staff = t.staff.filter((x: Player) => !back.includes(x.id)); });
    this._back = back;
    s.back ||= {}; back.forEach((id) => { s.back[id] = 1; });   // 시즌 중에도 AI 팀이 데려간다 (Market.returnees)
  },
  _back: null as string[] | null,
  post() {
    const s = this.st(), out = (id: string) => !(s.retired[id] || s.service[id]);
    $.App.db.teams.forEach((t) => {
      t.players = t.players.filter((p: Player) => out(p.id)); if (t.cl) t.cl = t.cl.filter((p: Player) => out(p.id)); if (t.academy) t.academy = t.academy.filter((p: Player) => out(p.id));
      [...t.players, ...(t.cl || []), ...(t.academy || [])].forEach((p: Player) => { const m = s.mil[p.id]; if (m) { p.military = m.v; p.militaryWhy = m.why; } });
    });
    if ($.App.db.free) $.App.db.free.players = $.App.db.free.players.filter((p) => out(p.id));
    // 코치 전향
    let touched = false;
    Object.entries(s.coaches).forEach(([id, c]: any) => {
      const t = $.App.db.teams.find((x) => x.id === c.team); if (!t) return;
      t.staff ||= []; if (!t.staff.some((x) => x.id === id)) { t.staff.push({ ...c.p, id, role: 'COACH', team: t.id, contractEnd: c.end, age: c.p.birthdate ? $.Store.ageOn(c.p.birthdate, $.Clock.today()) : c.p.age }); touched = true; }
      $.Coach.data[id] = c.stats;
    });
    if (touched) $.Coach._c = {};
    const B = this._back; this._back = null;
    if (B && B.length && $.App.state.teamId) $.Market.post(`은퇴 · 입대했던 선수 ${B.length}명, FA로 복귀`, '리그를 떠났던 선수들이 현역으로 돌아옵니다. FA 시장에서 새 팀을 찾습니다.', null, 3);
  },

  // ---------- 매일 ----------
  daily(today: string) {
    const s = this.st(), cy = this.year(today);
    if (today === $.Store.addDays($.Schedule.worldsEnd(cy), 1)) this.close(cy, today);
    if (today.slice(5) === '01-02') { this.lastDance(cy); this.special(cy, today); }
    const stv = $.Schedule.events.find((e) => e.kind === 'stove' && e.end === today); if (stv) this.unsigned(today);
    Object.entries(s.service).forEach(([pid, x]: any) => { if (x.until <= today) this.discharge(pid, x, today); });
    Object.entries(s.ask).forEach(([pid, a]: any) => { if (a.due <= today) { delete s.ask[pid]; const h = $.Player.find(pid); if (h) this.retire(h.p, h.t, 'age'); } });
    if ($.App.state.fantasy) {
      if (!s.back && $.Market.news().some((n: Dict) => /^은퇴 · 입대했던 선수 \d+명, FA로 복귀$/.test(n.title))) { s.back = {}; $.App.db.free!.players.forEach((p) => { if (p.role !== 'COACH' && !p.gen && !p.rookie) s.back[p.id] = 1; }); }   // 3.0.9에서 이미 돌아온 저장
      if (s.back) $.Market.returnees(today);
    }
  },
  // 결산: 입대 → 은퇴 → 신인
  close(cy: number, today: string) {
    const s = this.st(), byLg: Dict = {}, off = !!$.App.state.fantasy;   // 판타지: 상대 팀 선수도 입대 · 은퇴가 없다 (2026-12-24)
    const all = off ? [] : $.Player.all().filter(({ p }) => p.role !== 'COACH' && !p.fz && !this.gone(p.id));   // 판타지 카드는 입대 · 은퇴 없음
    const my = $.App.state.teamId;
    all.forEach(({ p, t }) => {
      const lg = t.league || ($.App.db.teams.find((x) => x.id === p.team) || {}).league || 'FA';
      // 병역: 기한이 된 미필
      if (this.deadline(p) === cy && this.canDelay(p, cy)) { this.delay(p, t, 'top'); return; }
      if (this.deadline(p) === cy) {
        const age = p.age || 28, pr = Math.max(.2, Math.min(.9, .35 + (age - 27) * .1 + (80 - (p.ovr || 70)) * .02));
        if (this.r('enl', p.id, cy) < pr) this.retire(p, t, 'military', true);
        else this.enlist(p, t, today);
        byLg[lg] = (byLg[lg] || 0) + 1; return;
      }
      // 은퇴
      const pr = this.retireP(p, t, today); if (!(pr > 0) || this.r('ret', p.id, cy) >= pr) return;
      byLg[lg] = (byLg[lg] || 0) + 1;
      if (t.id === my && !$.App.state.unemployed && p.level !== 'academy') this.askKeep(p, t, today);
      else this.retire(p, t, 'age', true);
    });
    this.rookies(cy, today, byLg);
    $.Squad.apply();
  },
  retireP(p: Player, t: Team, today: string) {
    const real = realRetire(p, today); if (real != null) return real;   // 레거시: 실제 마지막 해
    const age = p.age || 22, ovr = p.ovr || 60;
    let pr = age < 25 ? 0 : age === 25 ? .01 : age === 26 ? .02 : age === 27 ? .04 : age === 28 ? .07 : age === 29 ? .12 : age === 30 ? .18 : age === 31 ? .26 : .35 + (age - 32) * .08;
    if (p.level === 'cl' && age >= 24 && ovr < 66) pr += .05 * (age - 23);
    pr *= ovr >= 90 ? .3 : ovr >= 85 ? .5 : ovr >= 78 ? .8 : ovr < 65 ? 1.6 : 1.1;
    if (p.free || t.id === 'free') pr *= 1.8;
    const c = $.Contract.of(p, t); if (c && c.end && $.Fmt.daysBetween(today, c.end) > 400) pr *= .4;   // 계약이 1년 넘게 남았으면 잘 안 떠난다
    const amb = ((p.attributes || {}).hidden || {}).ambition || 11; pr *= amb >= 15 ? .7 : amb <= 6 ? 1.2 : 1;
    if (p.gen && age < 26) pr = 0;
    if ((this.st().mil[p.id] || {}).ext) pr = 0;   // 입영을 연기한 선수는 그 기간 현역을 이어간다
    if (ovr >= 95) pr *= .3;
    return Math.min(.95, pr);
  },
  // 스토브리그 끝: 팀 없는 FA
  unsigned(today: string) {
    if ($.App.state.fantasy) return;
    const cy = this.year(today), s = this.st();
    // 1년 넘게 팀을 못 찾은 생성 신인은 조용히 사라진다 (FA 풀이 끝없이 커지지 않게)
    Object.keys(s.rookies).forEach((id) => { const h = $.Player.find(id); if (h && h.t.id === 'free' && +id.split('-')[1]! < cy - 1) delete s.rookies[id]; });
    (($.App.db.free && $.App.db.free.players) || []).forEach((p) => {
      if (p.role === 'COACH' || this.gone(p.id)) return;
      const age = p.age || 22;
      if (age < 24) {   // 젊은 FA는 계속 팀을 찾는다. 다만 기량이 낮으면(OVR 70 미만, 생성 선수는 78 미만) 일부는 꿈을 접는다 (해마다 백 명씩 쌓여 FA 명단이 400명까지 불어났다)
        const N = $.Contract.st().neg[p.id];
        const quit = (p.ovr || 0) < 70 ? .6 : p.gen && (p.ovr || 0) < 78 ? .4 : 0;
        if (!quit || $.Player.shortlist().includes(p.id) || (N && !N.done && !N.lapsed) || this.r('fay', p.id, cy) >= quit) return;
        if (p.gen) { delete $.Squad.gen()[p.id]; delete $.Squad.moves()[p.id]; delete $.Contract.st().contracts[p.id]; } else this.retire(p, $.App.db.free, 'unsigned', true);
        return;
      }
      const ovr = p.ovr || 0, pr = (age >= 27 ? .55 : .3) * (ovr >= 80 ? (age >= 27 ? .12 : 0) : ovr >= 75 ? .25 : 1);   // 아직 한창인 좋은 선수(80+)가 두 달 만에 은퇴하지 않게
      if (this.r('fa', p.id, cy) < pr) this.retire(p, $.App.db.free, 'unsigned', true);
    });
    $.Squad.apply();
  },
  enlist(p: Player, t: Team, today: string) {
    const s = this.st();
    s.service[p.id] = { from: today, until: $.Store.addDays(today, this.SERVICE_DAYS), ovr0: p.ovr || 0, name: p.name, role: p.role, team: t.id, age: p.age, nation: p.nation, realName: p.realName || '', nativeName: p.nativeName || '', birthdate: p.birthdate || '', photo: p.photo || null };
    if (t.id !== 'free' && typeof $.Persona !== 'undefined') $.Persona.leave(p, t, 'military');
    delete $.Contract.st().contracts[p.id];
    $.Market.post(`[병역] ${p.name}, 군 입대`, `${t.name || ''}의 ${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '이', '가')} 병역 의무를 위해 입대합니다. 복무 기간은 18개월입니다.`, p.id);
    if (t.id === $.App.state.teamId) $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} 군 입대`, link: 'roster-first-team', body: `${$.Sim.josa(p.name, '이', '가')} 병역 의무를 위해 입대합니다. 전역은 ${$.Fmt.dayLabel(s.service[p.id].until)} 예정입니다.\n\n그동안 선수는 로스터에서 빠집니다.` });
  },
  discharge(pid: any, x: any, today: any) {
    const s = this.st(); delete s.service[pid];
    if (x.birthdate) x.age = $.Data.ageOn(x.birthdate, today);   // 복무하는 동안에도 나이를 먹는다 (예전: 입대할 때 나이로 돌아왔다)
    const back = this.r('back', pid) < this.BACK[x.ovr0 >= 85 ? 1 : 0];
    if (!back) { s.retired[pid] = { date: today, why: 'service', name: x.name, role: x.role, team: x.team, ovr: x.ovr0, age: x.age, nation: x.nation, realName: x.realName, nativeName: x.nativeName, birthdate: x.birthdate, photo: x.photo }; $.Market.post(`[오피셜] ${x.name}, 전역 후 은퇴`, `${$.Sim.josa(x.name, '이', '가')} 전역과 함께 선수 생활을 마무리합니다.`, pid); $.Squad.apply(); return; }
    s.mil[pid] = { v: 'served' };
    $.Contract.moveTo(pid, 'free'); delete $.Contract.st().contracts[pid];
    $.Squad.apply();
    const h = $.Player.find(pid); if (h && h.p.birthdate) h.p.age = $.Data.ageOn(h.p.birthdate, today);
    if (h && h.p.attributes) {   // 복무 공백: 피지컬 · 반응이 떨어져 돌아온다
      const A = h.p.attributes; Object.keys(A.physical || {}).forEach((k) => { A.physical[k] = Math.max(1, A.physical[k]! - (2 + this.r('dk', pid, k) * 2)); });
      h.p.ovr = $.Attributes.overall(A, h.p.role); $.Squad.dev()[pid] = { ...($.Squad.dev()[pid] || {}), attributes: A };
    }
    $.Market.post(`[복귀] ${x.name}, 전역 후 현역 복귀 선언`, `${$.Sim.josa(x.name, '이', '가')} 전역 후 현역 복귀를 선언했습니다. FA 시장에서 새 팀을 찾습니다.${h ? ` (OVR ${h.p.ovr})` : ''}`, pid);
  },
  // 1월 2일: 올해 입대하는 선수의 라스트 댄스
  lastDance(cy: number) {
    const s = this.st();
    $.Player.all().forEach(({ p, t }) => {
      if (this.deadline(p) !== cy || s.dance[p.id]) return;
      const H = (p.attributes || {}).hidden || {}, fire = (H.ambition || 11) + $.Persona.hid(p, 'loyalty') * .5 + this.r('dance', p.id) * 8 > 18;
      s.dance[p.id] = { y: cy, type: fire ? 'fire' : 'fade' };
      const m = $.World.morale(); m[p.id] = (m[p.id] || 0) + (fire ? 2 : -2);
      if ((p.ovr || 0) >= 80 || t.id === $.App.state.teamId) $.Market.post(`${p.name}, 입대 전 마지막 시즌`, fire ? `${$.Sim.josa(p.name, '이', '가')} 입대 전 마지막 시즌을 맞아 "후회 없이 불태우겠다"고 각오를 밝혔습니다.` : `${p.name}에게 올해는 입대 전 마지막 시즌입니다. 주변에서는 마음이 조금 떠난 것 같다는 이야기도 나옵니다.`, p.id);
      if (t.id === $.App.state.teamId) $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name}, 입대 전 마지막 시즌`, link: 'roster-first-team', body: `${$.Sim.josa(p.name, '은', '는')} 올해 시즌이 끝나면 입대해야 합니다.\n\n${fire ? '마지막 불꽃을 태우겠다며 의욕이 넘칩니다 (사기 상승).' : '마지막이라는 생각에 마음이 조금 떠난 듯합니다 (사기 하락).'}\n계약은 입대 시점을 넘길 수 없습니다.` });
    });
  },
  // 1월 2일: 특수 사유 면제 (요즘은 드물다)
  special(cy: number, today: string) {
    const s = this.st();
    $.Player.all().forEach(({ p }) => {
      if (this.deadline(p) == null || (p.age || 0) < 26 || this.r('sp', p.id, cy) >= .015) return;
      s.mil[p.id] = { v: 'exempt', why: 'special' };
      $.Market.post(`[병역] ${p.name}, 특수 사유로 병역 면제`, `${$.Sim.josa(p.name, '이', '가')} 장기대기 소집해제 등 특수 사유로 병역 의무를 마쳤습니다.`, p.id);
    });
  },
  // 우리 팀: 은퇴 고민 면담
  askKeep(p: Player, t: Team, today: string) {
    this.st().ask[p.id] = { due: $.Store.addDays(today, 7) };
    $.Inbox.push({ from: { name: p.name, role: 'player' }, subject: `${p.name}, 은퇴를 고민하고 있습니다`, priority: 'todo', link: 'roster-first-team', ctx: { pid: p.id },
      body: `감독님, 시즌을 마치고 많이 생각했습니다. 이제 선수 생활을 정리할까 고민하고 있습니다.\n\n붙잡아 주신다면 한 번 더 생각해 보겠습니다. (7일 안에 답이 없으면 은퇴합니다)`,
      choices: [{ label: '붙잡는다 (한 시즌 더)', act: 'lifeKeep', reply: '한 시즌만 더 같이 하자고 설득했습니다.' }, { label: '결정을 존중한다', act: 'lifeLet', reply: '선수의 결정을 존중하기로 했습니다.' }] });
  },
  retire(p: Player, t: Team, why: string, quiet?: boolean) {
    const s = this.st(); if (s.retired[p.id]) return;
    s.retired[p.id] = { date: $.Clock.today(), why, name: p.name, role: p.role, team: t && t.id, age: p.age, ovr: p.ovr, nation: p.nation, realName: p.realName || '', nativeName: p.nativeName || '', birthdate: p.birthdate || '', photo: p.photo || null, sub: p.level === 'cl' && t && t.clTeam ? t.clTeam.name : p.level === 'academy' && t ? t.name + ' 아카데미' : undefined };   // 은퇴 선수 화면(js/retired.js)에서 쓰는 정보
    if (t && t.id !== 'free' && typeof $.Persona !== 'undefined') $.Persona.leave(p, t, 'retired');   // 마지막 팀도 팀 경력에 남긴다
    delete $.Contract.st().contracts[p.id];
    if (p.gen) { delete $.Squad.gen()[p.id]; delete $.Squad.moves()[p.id]; }
    const W = ({ military: '입대를 앞두고', unsigned: '새 팀을 찾지 못하고', age: '', service: '' } as Dict)[why] || '';
    if ((p.ovr || 0) >= 70 || (t && t.id === $.App.state.teamId)) $.Market.post(`[오피셜] ${p.name}, 현역 은퇴`, `${t && t.name ? t.name + '의 ' : ''}${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '이', '가')} ${W ? W + ' ' : ''}현역 은퇴를 발표했습니다.`, p.id);
    if (t && t.id === $.App.state.teamId && why !== 'age') $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} 은퇴`, body: `${$.Sim.josa(p.name, '이', '가')} ${W ? W + ' ' : ''}현역 은퇴를 결정했습니다.` });
    this.toCoach(p, t);
    if (!quiet) $.Squad.apply();
  },
  // 코치 전향: 1군 경험이 있는 23세 이상 일부 → 같은 리그 AI 팀 중 코치가 4명 미만인 팀 (예전 팀 우선)
  toCoach(p: Player, t: Team) {
    if (!p.attributes || p.gen || (p.age || 0) < 23 || p.level === 'academy') return;
    const A = p.attributes, avg = (o: any) => { const v = Object.values(o || {}); return v.length ? (v.reduce((a: any, b: any) => a + b, 0) as any) / v.length : 10; };
    const mac = avg(A.macro), men = avg(A.mental), pr = .25 + ((p.ovr || 0) >= 80 ? .1 : 0) + (mac >= 14 ? .1 : 0);
    if (this.r('coach', p.id) >= pr) return;
    const home = $.App.db.teams.find((x) => x.id === ((p._o || {}).team || p.team)), lg = (t && t.league) || (home || {}).league;   // FA로 은퇴했으면 원 소속 리그
    const ok = (x: Team) => x.id !== $.App.state.teamId && (x.staff || []).length < 5;
    const dest = (t && t.league && ok(t) ? t : null) || (home && ok(home) ? home : null) || $.App.db.teams.filter((x) => x.league === lg && ok(x)).sort((a, b) => this.r('cdest', p.id, a.id) - this.r('cdest', p.id, b.id))[0];
    if (!dest) return;
    const r = (k: number) => this.r('cst', p.id, k), cl = (v: number) => Math.max(3, Math.min(17, Math.round(v)));
    const stats: Dict = { draft: cl(((A.macro || {}).mapAwareness || mac) * .5 + ((A.macro || {}).objective || mac) * .5 - 2 + (r(1) - .5) * 4), manage: cl(men - 2 + (r(2) - .5) * 5), tactic: cl(mac - 2 + (r(3) - .5) * 4), develop: cl(8 + r(4) * 7), head: false,
      traits: r(5) < .3 ? [Object.keys($.Coach.TRAITS).filter((x) => !$.Coach.TRAITS[x][3])[Math.floor(r(6) * 19)]].filter(Boolean) : [] };
    this.st().coaches[p.id] = { team: dest.id, end: `${this.year($.Clock.today()) + 2}-11-16`, stats, p: { name: p.name, realName: p.realName, nativeName: p.nativeName, nation: p.nation, birthdate: p.birthdate, photo: p.photo } };
    $.Market.post(`[오피셜] ${p.name}, ${dest.short} 코치로 새 출발`, `현역에서 물러난 ${$.Sim.josa(p.name, '이', '가')} ${dest.name} 코칭스태프에 합류합니다.`, p.id, 3);
  },
  // 신인: LPL · LEC · LCS에 FA로 (빠진 만큼 + 2)
  rookies(cy: number, today: string, byLg: any) {
    const s = this.st();
    ['LPL', 'LEC', 'LCS'].forEach((lg) => {
      const n = Math.min(10, (byLg[lg] || 0) + 2);
      for (let i = 0; i < n; i++) {
        const id = `rk-${cy}-${lg.toLowerCase()}-${i}`; if (s.rookies[id]) continue;
        const r = $.Squad.rng(($.App.state.seed || '') + ':' + id), role = $.G.ROLES[Math.floor(r() * 5)], age = 17 + Math.floor(r() * 3);
        const nation = $.Squad.NATION[lg][Math.floor(r() * $.Squad.NATION[lg].length)], ovr = 58 + r() * 12, ca = $.Attributes.caFor(ovr, role), pa = $.Attributes.caFor(Math.min(92, ovr + 8 + r() * 18), role);
        const p: Dict = { id, rookie: true, name: $.Squad.uniqueName(r, lg), realName: '', nativeName: '', role, nation, photo: null, team: 'free', free: true, contractEnd: null, sub: false,
          attributes: $.Attributes.generate(role, ca, pa, r) };
        if (nation === 'South Korea') p.military = 'none';
        $.Ident.fill(p, { ref: today, age }); p.age = $.Data.ageOn(p.birthdate, today);
        p.ovr = $.Attributes.overall(p.attributes, role); $.Squad.rate(p, 50);
        s.rookies[id] = p;
      }
      $.Market.post(`${lg} 신인 ${n}명, FA 시장에 등장`, `${lg} 무대를 노리는 신인 ${n}명이 FA 시장에 나왔습니다.`);
    });
  },
};

// ---------- js/bonus.js ----------
export const Bonus: Dict = {
  RATE: { league: .10, intl: .05, worlds: .20 },
  st() { const s = ($.App.state.pbon ||= {}); s.seen ||= null; s.paid ||= []; return s; },
  amount(salary: number, k: string) { return $.Contract.r1((salary || 0) * (this.RATE[k] || 0)); },
  label(k: any) { return `${$.Contract.BONUS[k]} (연봉의 ${Math.round(this.RATE[k] * 100)}%)`; },
  // 지금까지 일어난 일 (대회 id → 종류)
  events(tid: string) {
    const out: any[] = [];
    Object.entries($.App.state.champs || {}).forEach(([id, w]) => {
      const e = $.Schedule.byEvent[id]; if (!e || w !== tid) return;
      if (e.base === 'worlds') out.push(['worlds:' + id, 'worlds', e]);
      else if (typeof $.Career !== 'undefined' && $.Career.TROPHY_OF[e.base] === 'league') out.push(['league:' + id, 'league', e]);
    });
    Object.entries($.App.state.brk || {}).forEach(([id, l]: any) => { const e = $.Schedule.byEvent[id]; if (e && e.league === 'INTL' && (l || []).includes(tid)) out.push(['intl:' + id, 'intl', e]); });
    return out;
  },
  check() {
    const t = $.Roster.team(); if (!t || $.App.state.unemployed || typeof $.Schedule === 'undefined' || !$.Schedule.byEvent) return;
    const s = this.st(), ev = this.events(t.id);
    if (!s.seen) { s.seen = {}; ev.forEach(([key]: any) => { s.seen[key] = 1; }); return; }   // 처음에는 이미 지난 일에 주지 않는다
    ev.forEach(([key, k, e]: any) => {
      if (s.seen[key]) return; s.seen[key] = 1;
      const M = $.Contract.st().contracts || {};
      const rows = [...t.players, ...(t.cl || [])].map((p) => { const c = M[p.id]; return c && (c.bonus || []).includes(k) ? [p, this.amount(c.salary, k)] : null; }).filter((x) => x && x[1] > 0);
      if (!rows.length) return;
      const sum = $.Contract.r1(rows.reduce((a: any, r) => a + r![1], 0));
      $.World.ledger().push({ date: $.Clock.today(), label: `선수 성과 보너스 — ${e.name} ${$.Contract.BONUS[k]}`, amount: -Math.round(sum * 1e8) });
      s.paid.push({ date: $.Clock.today(), ev: e.id, kind: k, sum, n: rows.length });
      $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `선수 성과 보너스 지급 — ${$.Contract.BONUS[k]} ${$.Player.money(sum)} 원`, link: 'club-finance',
        body: `${e.name} ${$.Contract.BONUS[k]}으로 계약서에 성과 보너스가 있는 선수에게 보너스를 지급했습니다.\n\n${rows.map(([p, v]: any) => `■ ${p.name} ${$.Player.money(v)} 원`).join('\n')}\n\n합계 ${$.Player.money(sum)} 원 (연봉의 ${Math.round(this.RATE[k] * 100)}%)` });
    });
  },
};

// ---------- js/mutual.js ----------
export const Mutual: Dict = {
  st() { return ($.App.state.mutual ||= { cd: {}, asked: {} }); },
  team() { return $.Roster.team(); },
  mine(pid: any) { const t = this.team(); return t && [...t.players, ...(t.cl || []), ...(t.academy || [])].find((p: any) => p.id === pid); },
  cool(pid: string) { const d = this.st().cd[pid]; return d && $.Clock.today() < d; },
  // 남은 연봉 (억): 연봉 × 남은 기간
  left(p: Player) { const t = this.team(), c = $.Contract.of(p, t), days = Math.max(0, $.Fmt.daysBetween($.Clock.today(), c.end || p.contractEnd || $.Clock.today())); return Math.round((c.salary || 0) * days / 365 * 10) / 10; },
  recent(p: any) { const lp = ($.App.state.lp || {})[p.id]; return !!lp && $.Fmt.daysBetween(lp, $.Clock.today()) <= 14; },
  played(p: Player) { const lp = ($.App.state.lp || {})[p.id]; return (lp && $.Fmt.daysBetween(lp, $.Clock.today()) <= 30) || this.clPlayed(p); },
  // 2군 경기(챌린저스 · 해외 2군 대회) 출전: 예전에는 1군 공식전만 세어 2군 주전도 '출전 없음'으로 해지를 요청했다
  clPlayed(p: Player) { const d = ($.App.state.clp || {})[p.id]; return !!d && $.Fmt.daysBetween(d, $.Clock.today()) <= 30; },
  // 선수가 팀을 떠나고 싶은 정도 (0~1). 숫자는 화면에 직접 보여 주지 않는다
  want(p: Player) {
    // 해지를 원하는 정도: 출전 상황(후보 · 2군이면 크게, 주전이면 거의 없음) + 성향 + 계약 엔진 보정(시장에서 받을 만한 만족도 − 지금 계약 만족도)
    const P = $.Persona.of(p) || { w: { play: .3, loyal: .3 } }, lv = p.level || 'first', amb = ((p.attributes || {}).hidden || {}).ambition || 11, rel = typeof $.Rel !== 'undefined' ? $.Rel.of(p.id) : 50;
    let v = .1;
    if (lv === 'cl' && this.clPlayed(p)) v += .05 + P.w.play * .15;   // 2군 주전으로 뛰고 있다: 불만이 작다
    else if (lv !== 'first' || (p.sub && !this.recent(p))) v += .3 + P.w.play * .35; else v -= .3;   // 후보라도 최근 2주 안에 뛰었으면(라커룸 교체 · 로테이션) 주전처럼 본다
    if (!this.played(p) && $.App.state.lpAny && $.Fmt.daysBetween($.App.state.lpAny, $.Clock.today()) <= 14) v += .12;   // 시즌 중인데 못 뛰고 있다
    v += (amb - 11) * .02 - P.w.loyal * .35 + (rel < 40 ? .15 : rel > 70 ? -.1 : 0);
    v += (p.ovr || 60) >= 75 ? .1 : (p.ovr || 60) < 62 ? -.2 : 0;   // 다른 팀을 구할 자신이 있나
    { const t = this.team(), c = $.Contract.of(p, t); v += Math.max(-.15, Math.min(.15, (Mutual._alt(p) - $.Deal.rate(p, t, { ...c, promise: c.promise || 'none' }, 'renew')) * .6)); }
    return Math.max(0, Math.min(1, v));
  },
  // 시장 대안: 그 포지션 주전 자리가 아쉬운 다른 구단 중 매력이 가장 큰 곳 (하루 한 번 계산)
  _alt(p: Player) { const k = p.id + $.Clock.today(); this._ac ||= {}; if (this._ac[k] != null) return this._ac[k];
    const L = $.Market.ai().filter((t: Team) => $.Market.bestOvr(t, p.role) < (p.ovr || 0) && $.Market.importOk(t, p, 'mu')).slice(0, 12).map((t: Team) => $.Deal.appeal(p, t));
    return (this._ac[k] = L.length ? Math.max(...L) : .6); },
  odds(p: Player, pct: number) { return Math.max(.03, Math.min(.95, this.want(p) + pct * .8 - .12)); },   // 정산 50%면 예전 100%와 비슷하게
  hint(o: number) { return o >= .7 ? ['받아들일 가능성 높음', 'good'] : o >= .4 ? ['반반', 'mid'] : ['거절할 가능성 높음', 'bad']; },

  // ---------- 우리가 제안 ----------
  OPTIONS: [[0, '정산 없음'], [.25, '남은 연봉 25% 정산'], [.5, '남은 연봉 50% 정산']],   // 100%는 방출과 같다 (0.4.0: 방출 = 동의 없이 남은 연봉 전액)
  ask(p: Player) {
    if ($.App.state.unemployed) return;
    if (this.cool(p.id)) { $.UI.toast(`${p.name} 측과는 ${this.st().cd[p.id].slice(5).replace('-', '.')} 이후에 다시 이야기할 수 있습니다`, 3000); return; }
    openMutual(p, this, (pct: number) => { setTimeout(() => this.propose(p, pct), 50); });
  },
  propose(p: any, pct: any) {
    const ok = $.G.rand(p.id + $.Clock.today() + pct, 'mu') < this.odds(p, pct), ag = $.Neg.agent(p).name;
    if (ok) { this.done(p, pct, 'club'); return; }
    this.st().cd[p.id] = $.Store.addDays($.Clock.today(), 30);
    if (typeof $.Rel !== 'undefined') $.Rel.add(p.id, -6, '상호 해지 제안');
    const why = p.sub || (p.level || 'first') !== 'first' ? (pct < .5 ? '정산 조건이 충분하지 않다고 합니다.' : '아직 이 팀에서 자리를 잡고 싶다고 합니다.') : '주전으로 뛰고 있는 지금 팀을 떠날 생각이 없다고 합니다.';
    $.Inbox.push({ from: { name: `${ag} (${p.name} 에이전트)`, role: 'agent' }, subject: `${p.name}, 상호 해지 제안 거절`, ctx: { pid: p.id }, body: `${p.name} 측이 상호 계약 해지 제안을 거절했습니다. ${why}\n\n선수는 계약대로 팀에 남습니다. 30일 뒤에 다시 이야기할 수 있습니다.` });
    $.UI.toast(`${p.name} 측이 제안을 거절했습니다`, 3000);
  },
  // 해지 성립: 정산금 지급 → FA
  done(p: any, pct: any, by: any) {
    const t = this.team(), pay = Math.round(this.left(p) * pct * 10) / 10;
    if (pay > 0) $.World.ledger().push({ date: $.Clock.today(), label: `${p.name} 상호 해지 정산금`, amount: -Math.round(pay * 1e8) });
    delete this.st().cd[p.id];
    if ($.Squad.vanish(p)) { delete $.Squad.gen()[p.id]; delete $.Squad.moves()[p.id]; $.Squad.apply(); } else $.Contract.release(p.id);   // OVR 55 이하 생성 선수는 사라지고 나머지는 FA로 (0.4.0)
    $.Market.post(`[오피셜] ${t.short}, ${$.Sim.josa(p.name, '과', '와')} 상호 합의로 계약 해지`, `${$.Sim.josa(t.name, '이', '가')} ${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '과', '와')} ${by === 'player' ? '선수 측 요청에 따라' : '논의 끝에'} 상호 합의로 계약을 해지했습니다.${pay ? ` 남은 연봉 일부(${$.Player.money(pay)})를 정산했습니다.` : ''} ${$.Sim.josa(p.name, '은', '는')} FA 신분이 됩니다.`, p.id);
    $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} 상호 계약 해지 완료`, body: `${$.Sim.josa(p.name, '과', '와')}의 계약을 상호 합의로 해지했습니다.${pay ? `\n정산금 ${$.Player.money(pay)} 원을 지급했습니다.` : '\n정산금은 없습니다.'}\n\n선수는 FA 시장으로 나갑니다.` });
    $.UI.toast(`${$.Sim.josa(p.name, '과', '와')} 상호 합의로 계약을 해지했습니다`, 3000);
  },

  // ---------- 선수가 요청 (매일 아주 낮은 확률) ----------
  day(today: string) {
    if ($.App.state.unemployed) return;
    const t = this.team(); if (!t) return;
    const S = this.st(), A = S.asked, L = (S.lv ||= {});
    // 지금 자리(1군 후보 · 2군)에 온 날을 기록한다: 콜업 · 강등 직후에는 요청하지 않는다 (0.4.2: 아카데미에서 막 올라온 선수가 다음 날 해지를 요청하던 문제)
    const cur = [...t.players.filter((p: Player) => p.sub), ...(t.cl || [])], lvOf = (p: Player) => (p.level || 'first') + (p.sub ? 's' : '');
    cur.forEach((p: Player) => { if (!L[p.id] || L[p.id][0] !== lvOf(p)) L[p.id] = [lvOf(p), today]; });
    Object.keys(L).forEach((id) => { if (!cur.some((p: Player) => p.id === id)) delete L[id]; });
    if (S.lastAsk && $.Fmt.daysBetween(S.lastAsk, today) < 90) return;   // 팀 전체에서 90일에 한 번까지 (같은 선수는 180일)
    cur.forEach((p: Player) => {
      if (S.lastAsk === today) return;
      if (p.role === 'COACH' || this.cool(p.id) || (A[p.id] && $.Fmt.daysBetween(A[p.id], today) < 180) || ($.Player.days(p) ?? 0) < 60 || $.Fmt.daysBetween(L[p.id][1], today) < 60) return;
      const w = this.want(p); if (w < .6 || $.G.rand(p.id + today, 'mreq') > .002 + (w - .6) * .01) return;
      A[p.id] = today; S.lastAsk = today;
      const ag = $.Neg.agent(p).name, why = !this.played(p) ? '최근 공식전에 나서지 못하고 있어' : '더 많은 출전 기회를 원해';
      $.Inbox.push({ from: { name: `${ag} (${p.name} 에이전트)`, role: 'agent' }, subject: `${p.name} 측, 상호 계약 해지 요청`, priority: 'todo', ctx: { pid: p.id, player: p.name },
        body: `${p.name} 측에서 연락이 왔습니다. ${why} 상호 합의로 계약을 해지하고 새 팀을 찾고 싶다고 합니다.\n\n남은 연봉(약 ${$.Player.money(this.left(p))})은 받지 않겠다고 합니다.`,
        choices: [
          { label: '수락 (정산 없이 해지)', act: 'mutualOk', reply: '요청을 받아들였습니다. 선수는 FA가 됩니다.' },
          { label: '설득해서 남긴다 (거절)', act: 'mutualNo', reply: '조금만 더 기다려 달라고 설득했습니다. 선수는 아쉬워합니다.' },
          { label: '이적 시장에 내놓는다', act: 'mutualList', reply: '이적 제안을 받아 보기로 했습니다. 좋은 제안이 오면 보내 줍니다.' }] });
    });
  },
};

// js/life.js 자리
export function install1() {
$.Engine.ACTS.lifeKeep = (m: any) => {
  const pid = m.ctx.pid, s = Life.st(); delete s.ask[pid];
  const h = $.Player.find(pid); if (!h || h.t !== $.Roster.team()) { m.choices[0].reply = '이미 팀을 떠난 선수입니다.'; return; }
  const loyal = $.Persona.hid(h.p, 'loyalty'), stay = Life.r('keep', pid, $.Clock.today()) < .45 + loyal / 20 * .3 + (typeof $.Rel !== 'undefined' ? ($.Rel.of(pid) - 50) / 200 : 0);
  if (stay) { const mo = $.World.morale(); mo[pid] = (mo[pid] || 0) + 1; $.Inbox.push({ from: { name: h.p.name, role: 'player' }, subject: `${h.p.name}, 한 시즌 더 뛰기로`, body: '감독님 말씀 듣고 마음을 바꿨습니다. 한 시즌 더 해 보겠습니다.' }); }
  else { $.Inbox.push({ from: { name: h.p.name, role: 'player' }, subject: `${h.p.name}, 은퇴 결정`, body: '붙잡아 주셔서 감사합니다. 그래도 지금이 떠날 때인 것 같습니다.' }); Life.retire(h.p, h.t, 'age'); }
};
$.Engine.ACTS.lifeLet = (m: any) => { const pid = m.ctx.pid; delete Life.st().ask[pid]; const h = $.Player.find(pid); if (h && h.t === $.Roster.team()) Life.retire(h.p, h.t, 'age'); };
if (!flags.squad) (() => {   // 선수단 모듈이 있으면 Squad.apply에서 (squad.ts)
  const apply = $.Squad.apply.bind($.Squad);
  $.Squad.apply = () => { try { Life.pre(); } catch (e: any) { console.warn('[life]', e); } apply(); try { Life.post(); } catch (e: any) { console.warn('[life]', e); } };
})();
$.Engine.on((today: string) => { try { Life.daily(today); } catch (e: any) { console.error('[life]', e); } });
}
// js/bonus.js 자리
export function install2() {
$.Engine.on(() => { try { Bonus.check(); } catch (e: any) { console.warn('[bonus]', e); } });
}
// js/mutual.js 자리
export function install3() {
$.Engine.ACTS.mutualOk = (m: any) => { const p = Mutual.mine(m.ctx.pid); if (p) Mutual.done(p, 0, 'player'); };
$.Engine.ACTS.mutualNo = (m: any) => { if (typeof $.Rel !== 'undefined') $.Rel.add(m.ctx.pid, -5, '상호 해지 요청 거절'); Mutual.st().cd[m.ctx.pid] = $.Store.addDays($.Clock.today(), 30); };
$.Engine.ACTS.mutualList = (m: any) => { ($.Contract.st().listed ||= {})[m.ctx.pid] = $.Clock.today(); };
$.Engine.on((today: string) => { try { Mutual.day(today); } catch (e: any) { console.warn('[mutual]', e); } });
}
