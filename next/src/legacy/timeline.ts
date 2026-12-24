// 실제 선수들의 시간표: 신인은 실제 데뷔 날 실제 팀으로, 이적은 월즈 뒤 실제 다음 시즌 팀으로, 은퇴는 실제 마지막 해에
//   챔피언은 실제 출시일 3주 뒤부터 대회에서 고를 수 있다
import type { Player, Team } from '../types/game';
import type { Dict } from '../engine/types';
import { legacyYear } from './mode';
import { syncNames } from './names';
import { syncReworks } from './reworks';
import { past } from './source';

import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['App', 'Attributes', 'Clock', 'Contract', 'Data', 'G', 'Ident', 'Inbox', 'Life', 'Market', 'Mastery', 'Player', 'Sim', 'Squad', 'Store'] as const;
export function link(env: Env) { $ = env; }

const seasonEnd = (y: number) => `${y}-11-16`;
const deal = (p: Player, t: Team): Dict | null => { try { return $.Market.deal(p, t, 1, 'fa'); } catch { return null; } };

// ---------- 신인 ----------
function makeDebut(d: Dict, today: string): Dict {
  const A = $.Attributes, r = $.Squad.rng(($.App.state.seed || '') + ':deb:' + d.id), role = d.role;
  const ca = A.caFor(d.ovr, role), pa = A.caFor(Math.max(d.ovr + 1, d.pot || d.ovr + 6), role);
  const p: Dict = { id: d.id, name: d.name, realName: d.realName || '', nativeName: d.nativeName || '', role, nation: d.nation || '', photo: d.photo || null, team: 'free', free: true, contractEnd: null, sub: false,
    debut: d.join, attributes: A.generate(role, ca, pa, r) };
  if (d.birthdate) p.birthdate = d.birthdate;
  if (p.nation === 'South Korea') p.military = past.exempt.includes(d.id) ? 'exempt' : 'none';
  $.Ident.fill(p, { ref: today, age: 18 + Math.floor(r() * 2), level: 'cl' }); p.age = $.Data.ageOn(p.birthdate, today);
  p.ovr = A.overall(p.attributes, role); if (Math.abs(p.ovr - d.ovr) > 1) $.Squad.scaleTo(p, d.ovr);
  p.pa = null; $.Squad.rate(p, 50);
  return p;
}
export function debuts(today: string): void {
  if (!$.App.state.teamId || !$.App.db || !$.App.db.free) return;
  const S = ($.App.state.lgDeb ||= {}), due = past.debuts.filter(d => d.join <= today && !S[d.id]); if (!due.length) return;
  due.forEach(d => { S[d.id] = makeDebut(d, today); });
  $.Squad.apply();   // 먼저 FA 명단에 넣고(addRookies), 실제 데뷔 팀과 계약한다
  const my = $.App.state.teamId, mine: any[] = [], big: any[] = [];
  due.forEach(d => {
    const t = d.team && $.App.db.teams.find((x) => x.id === d.team), h = $.Player.find(d.id); if (!t || !h) return;
    const c = deal(h.p, t);
    $.Contract.put(d.id, { ...(c || {}), salary: (c && c.salary) || .5, end: seasonEnd(+d.join.slice(0, 4) + (d.lvl === 'first' ? 1 : 2)), option: null }, 'sign');
    $.Contract.st().moves[d.id] = d.lvl === 'cl' ? t.id + ':cl' : t.id;
    if (t.id === my) mine.push(h.p); else if ((d.pot || 0) >= 88 || d.lvl === 'first') big.push([h.p, t]);
  });
  $.Squad.apply();
  big.slice(0, 6).forEach(([p, t]) => $.Market.post(`[오피셜] ${t.short}, 신인 ${p.name} 영입`, `${$.Sim.josa(t.name, '이', '가')} ${p.role} ${$.Sim.josa(p.name, '과', '와')} 계약했습니다.`, p.id, 2));
  if (mine.length) $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `신인 ${mine.map(p => p.name).join(' · ')} 합류`, link: 'roster-challengers',
    body: `${mine.map(p => `${p.name}(${p.role})`).join(', ')} 선수가 우리 구단과 첫 계약을 맺었습니다. 선수단 화면에서 확인해 주세요.` });
}
/** 데뷔한 신인을 FA 바탕 명단에 붙인다 (로스터를 다시 만들 때마다) */
export function addRookies(base: Dict[]): void {
  if (!legacyYear()) return;
  const have = new Set(base.map(p => p.id));
  Object.values($.App.state.lgDeb || {}).forEach((p: any) => { if (!have.has(p.id)) base.push(p); });
}

// ---------- 실제 이적 ----------
// 다음 시즌 실제 소속이 있으면: 같은 팀이면 계약을 그 시즌까지 늘리고, 다른 팀이면 옮긴다. 우리 팀 선수 · 우리 팀으로 오는 이동은 건드리지 않는다
export function realMoves(ny: number): void {
  const done = ($.App.state.lgMv ||= {}); if (done[ny]) return; done[ny] = true;
  const C = $.Contract, my = $.App.state.teamId, end = seasonEnd(ny), news: any[] = [];
  Object.entries(past.moves).forEach(([id, M]: [string, any]) => {
    const dest: string | undefined = M[String(ny)]; if (!dest) return;
    const h = $.Player.find(id); if (!h || h.t.id === my || $.Life.gone(id) || h.p.role === 'COACH') return;
    const cl = dest.endsWith(':cl'), tid = cl ? dest.slice(0, -3) : dest; if (tid === my) return;
    const t = $.App.db.teams.find((x) => x.id === tid); if (!t) return;
    const c = C.of(h.p, h.t) || {};
    if (h.t.id === tid) { if (!c.end || c.end < end) C.put(id, { ...c, end }, 'renew'); if (!cl && h.p.level === 'cl') C.st().moves[id] = tid; return; }
    const o = deal(h.p, t);
    C.put(id, { ...(o || c), salary: (o && o.salary) || c.salary || .5, end: o && o.end && o.end > end ? o.end : end, option: null, promise: null }, 'sign');
    C.st().moves[id] = cl ? tid + ':cl' : tid;
    if (!h.t.free && h.t.id !== 'free' && !cl && (h.p.ovr || 0) >= 82) news.push([h.p, h.t, t]);
  });
  $.Squad.apply();
  news.sort((a, b) => (b[0].ovr || 0) - (a[0].ovr || 0)).slice(0, 8).forEach(([p, f, t]) => $.Market.post(`[오피셜] ${p.name}, ${f.short} → ${t.short}`, `${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '이', '가')} ${$.Sim.josa(f.name, '을', '를')} 떠나 ${t.name}에 합류합니다.`, p.id, 3));
}

// ---------- 은퇴 ----------
/** 실제 마지막 해의 시즌 결산에서 은퇴 (1). 기록이 이어지는 선수는 그때까지 은퇴하지 않는다 (0). 게임 규칙대로면 null */
export function realRetire(p: Player, today: string): number | null {
  if (!legacyYear()) return null;
  const y = +today.slice(0, 4), last = past.last[p.id];
  if (last != null) return y >= last ? 1 : 0;
  return /^22-/.test(p.id) && y < 2026 ? 0 : null;
}

// ---------- 챔피언 출시 ----------
const LAG = 21;   // 출시 후 이 날수가 지나야 대회에서 고를 수 있다
let named: unknown = null, rw = '', day = '', from: any[] | null = null, cut: any[] = [];
/** 오늘 고를 수 있는 챔피언 (도감 · 밴픽 모두) */
export function released(all: any[] | null): any[] | null {
  if (!all || !legacyYear()) return all;
  const d = $.Clock.today();
  if ($.App.db && named !== $.App.db.teams) { named = $.App.db.teams; syncNames(d); }   // 팀 자료를 새로 읽었으면 그해 구단 이름으로
  if (rw !== d && syncReworks(d)) rw = d;
  // 출시일이 비어 있으면 아직 안 나온 것으로 본다 (자헨 · 로크가 2022년에 나오던 문제)
  if (d !== day || from !== all) { day = d; from = all; const lim = $.Store.addDays(d, -LAG), n = cut.length; cut = all.filter(c => c.releaseDate && c.releaseDate <= lim); if (n && n !== cut.length) $.Mastery.dirty = true; }   // 새로 나온 챔피언의 숙련 기록도 이때부터
  return cut;
}
