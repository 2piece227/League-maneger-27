// 패치 · 메타 변화 (3.0.0 7단계): 옛 js/patch.js + meta2.js
//   그대로 감싸는 것: Patch의 CStats.load · Sim.create(경기 엔진 쪽 정리 때) · meta2의 Draft.share · metaNow · metaMap (밴픽 모듈 쪽 정리 때) · Season.recordSeries의 메타 기록 (라커룸 · 뉴스 · 활동 기록과 같은 사슬이라 10단계에서 함께)
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { GameState } from '../types/game';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['App', 'CStats', 'Champions', 'Clock', 'Coach', 'Draft', 'Engine', 'Fmt', 'G', 'Inbox', 'Market', 'Mastery', 'Player', 'Roster', 'Schedule', 'Season', 'Sim', 'Stats', 'Store'] as const;
import { major, realChanges, realPatches, realPlan, realVer } from '../legacy/patchnotes';
import { rulesAt, rulesOf } from '../rules';
import type { Dict } from '../engine/types';
import { flags, flatSeries } from './flags';
import { seriesAfter } from './season';
export function link(env: Env) { $ = env; flags.meta = true; }

// ---------- js/patch.js ----------
export const Patch: Dict = {
  st() { const s = ($.App.state.patch ||= { list: [], adj: {} } as unknown as GameState['patch']); s.adj ||= {}; s.data ||= {}; s.list ||= []; return s; },
  adj(c: any) { return this.st().adj[c] || 0; },
  real(d: string = $.Clock.today()): boolean { return realPatches(d); },   // 레거시: 실제 패치를 따라간다
  changesOf(P: Dict): Dict[] { return P.real ? realChanges(P.real) : P.changes; },
  // 경기 엔진이 쓰는 챔피언 강도 (패치 방향 + 숨은 카드)
  pow(c: any, role: any) { return this.adj(c) + (typeof Meta2 !== 'undefined' ? Meta2.sleepPow(c, role) : 0); },
  label(Y: any, n: any) { return `${major(Y)}.${n}`; },
  cur() { if (this.real()) return realVer($.Clock.today()); const p = this.st().list.at(-1); return p ? p.v : `${major($.Schedule.season())}.0`; },
  R(k: any) { return $.G.rand(($.App.state.seed || '') + ':patch:' + k, 'pt'); },

  // ---------- 달력 ----------
  intl(Y: any) { return $.Schedule.events.filter((e: any) => e.year === Y && e.league === 'INTL'); },
  worlds(Y: any) { return this.intl(Y).find((e: any) => e.base === 'worlds'); },
  // 이 날 국제대회 고정 기간인가 (그 대회)
  locked(d: any) { return $.Schedule.events.find((e: any) => e.league === 'INTL' && e.base !== 'worlds' && d >= $.Store.addDays(e.start, -7) && d <= e.end) || null; },
  plan(Y: any) {
    if (this.real(`${Y}-01-01`)) return realPlan(Y);
    const c = (this._cal ||= {}), key = Y + ':' + $.Schedule.events.length; if (c[key]) return c[key];   // 다음 해 일정이 나중에 생기면 다시 계산 (예전: 일정이 생기기 전 달력이 굳어 3년 차부터 프리시즌 패치 · 월즈 고정이 빠졌다)
    const out: any[] = [], stove = $.Schedule.events.find((e: any) => e.kind === 'stove' && e.year === Y), W = this.worlds(Y), last = W ? $.Store.addDays(W.start, -28) : `${Y}-09-25`;
    if (stove) out.push({ date: $.Store.addDays(stove.start, 21), big: true });
    for (let d = `${Y}-01-07`; d <= last; d = $.Store.addDays(d, 14)) if (!this.locked(d)) out.push({ date: d });
    const lastI = out.map((x: any) => x.date).filter((d: any) => d <= last).length - 1; if (lastI > 0) out[lastI].worlds = true;
    return (c[key] = out);
  },
  nextDate(today: any) { const S = $.Schedule.season(); for (const Y of this.real(today) ? [S - 1, S, S + 1] : [S, S + 1]) { const n = this.plan(Y).find((x: any) => x.date > today); if (n) return { ...n, Y }; } return null; },
  state(today: any = $.Clock.today()) {
    const W = this.worlds($.Schedule.season()), lk = this.locked(today), nx = this.nextDate(today), lastP = this.st().list.at(-1);
    const wLock = W && today <= W.end && lastP && lastP.worlds;
    return { lock: lk, wLock: wLock ? W : null, next: nx, days: nx ? $.Fmt.daysBetween(today, nx.date) : null };
  },

  // ---------- 수치 ----------
  // 스킬 · 스탯 하나를 골라 pct만큼 바꾼다 (값은 보기 좋게 반올림)
  STAT: { ad: ['기본 공격력', .028, 1], hp: ['기본 체력', .022, 5], arm: ['기본 방어력', .045, 1], adL: ['레벨당 공격력', .05, .1], hpL: ['레벨당 체력', .05, 1], mr: ['기본 마법 저항력', .045, 1] },
  nice(v: any, step: any) { return Math.round(v / step) * step; },
  stepOf(v: any) { return v >= 200 ? 10 : v >= 40 ? 5 : v >= 10 ? 1 : .5; },
  fmt(v: any) { return Array.isArray(v) ? v.map((x: any) => +x.toFixed(1)).join('/') : String(+(+v).toFixed(1)); },
  orig(c: any, f: any) { const O = $.CStats._o || {}; if (f.length === 1) { const d = (($.CStats.dmg || {})[c] || {})[f]; return ((O.d || {})[c] || {})[f] || (d ? (Array.isArray(d.b) ? d.b.slice() : d.b) : null); } const b = ($.CStats.base || {})[c]; return (((O.b || {})[c] || {})[f]) ?? (b ? b[f] : null); },
  // 바뀔 줄 만들기: d(강도 단위)를 실제 수치로
  lines(c: any, d: any, R: any, n: any = 1) {
    const ch = $.Champions.byId[c] || {}, sk = Object.keys(($.CStats.dmg || {})[c] || {}).filter((k: any) => { const x = $.CStats.dmg[c][k]; return x && x.b && (Array.isArray(x.b) ? x.b.some((v: any) => v > 0) : x.b > 0); });
    const S = this.st(), cur = S.data[c] || {}, used = new Set(), out: any[] = [];
    for (let i = 0; i < n; i++) {
      let f: any;
      if (sk.length && R('k' + i) < .7) f = sk.filter((k: any) => !used.has(k))[Math.floor(R('kk' + i) * sk.length)] || sk[0];
      else { const st = Object.keys(this.STAT).filter((k: any) => !used.has(k) && this.orig(c, k) != null); f = st[Math.floor(R('st' + i) * st.length)]; }
      if (!f || used.has(f)) continue; used.add(f);
      const o = this.orig(c, f); if (o == null) continue;
      const k = f.length === 1 ? .045 : this.STAT[f][1], p0 = cur[f] || 0, p1 = Math.max(-.35, Math.min(.35, p0 + d / n * k * (1.6 + R('m' + i) * .8) / 2));
      const show = (p: any) => Array.isArray(o) ? o.map((v: any) => this.nice(v * (1 + p), this.stepOf(v))) : this.nice(o * (1 + p), f.length === 1 ? this.stepOf(o) : this.STAT[f][2]);
      let from = show(p0), to = show(p1);
      if (this.fmt(from) === this.fmt(to)) { const st = Array.isArray(o) ? null : (f.length === 1 ? this.stepOf(o) : this.STAT[f][2]); to = Array.isArray(o) ? from.map((v: any, j: any) => v + Math.sign(d) * this.stepOf(o[j])) : from + Math.sign(d) * st; }
      const pct = Array.isArray(o) ? to.reduce((a: any, v: any, j: any) => a + (o[j] ? v / o[j] - 1 : 0), 0) / to.length : to / o - 1;
      const sp = f.length === 1 ? ((ch.spells || []).find((s: any) => s.key === f) || {}).name : null;
      out.push({ f, pct, from, to, txt: f.length === 1 ? `${f} - ${(sp || f).split('/')[0].trim()}: 피해량 ${this.fmt(from)} → ${this.fmt(to)}` : `${this.STAT[f][0]}: ${this.fmt(from)} → ${this.fmt(to)}` });
    }
    return out;
  },
  // 저장된 수치를 엔진 데이터(CStats)에 덮어쓴다. 원본은 CStats._o에 한 번만 보관
  overlay() {
    if (typeof $.CStats === 'undefined' || !$.CStats.base || !Object.keys($.CStats.base).length) return;
    const O = ($.CStats._o ||= { b: {}, d: {} }), S = this.st();
    Object.entries(O.b).forEach(([c, o]: any) => { if ($.CStats.base[c]) Object.assign($.CStats.base[c], o); });
    Object.entries(O.d).forEach(([c, m]: any) => Object.entries(m).forEach(([k, v]: any) => { const x = (($.CStats.dmg || {})[c] || {})[k]; if (x) x.b = Array.isArray(v) ? v.slice() : v; }));
    Object.entries(S.data).forEach(([c, m]: any) => Object.entries(m).forEach(([f, p]: any) => {
      if (f.length === 1) { const x = (($.CStats.dmg || {})[c] || {})[f]; if (!x) return; ((O.d[c] ||= {})[f]) ??= Array.isArray(x.b) ? x.b.slice() : x.b; const o = O.d[c][f]; x.b = Array.isArray(o) ? o.map((v: any) => v * (1 + p)) : o * (1 + p); }
      else { const b = $.CStats.base[c]; if (!b || b[f] == null) return; ((O.b[c] ||= {})[f]) ??= b[f]; b[f] = O.b[c][f] * (1 + p); }
    }));
  },

  // ---------- 패치 내용 정하기 (예고 때) ----------
  presence() { return typeof Meta2 !== 'undefined' ? Meta2.presence() : {}; },
  // 패치 한 줄 설명: 그 챔피언의 주 포지션(숨은 카드면 그 포지션) · 바뀐 수치 종류에 맞춘다 (예전: 포지션 상관없이 무작위 — 정글 바이에 '라인전 부담')
  NOTE_UP: ['교전 능력을 끌어올립니다', '라인전 부담을 덜어 줍니다', '중반 이후 존재감을 살립니다'],

  NOTE_ROLE: {
    up: { TOP: ['라인전 부담을 덜어 줍니다', '스플릿 푸시 위협을 살립니다', '한타에서 버티는 힘을 높입니다'],
      JGL: ['초반 정글링 속도를 높입니다', '갱킹 위협을 살립니다', '오브젝트 싸움에서 힘을 실어 줍니다'],
      MID: ['라인전 부담을 덜어 줍니다', '로밍 영향력을 살립니다', '한타 영향력을 높입니다'],
      BOT: ['라인전 부담을 덜어 줍니다', '후반 화력을 살립니다', '교전 지속 피해를 높입니다'],
      SUP: ['봇 2:2 주도권을 높입니다', '교전 개시 능력을 살립니다', '아군 보호 능력을 높입니다'] },
    dn: { TOP: ['라인전에서 지나치게 강합니다', '혼자서 게임을 너무 쉽게 풀어 갑니다', '프로 무대에서 지나치게 자주 등장합니다'],
      JGL: ['초반 갱킹 압박이 지나치게 강합니다', '정글 장악력을 낮춥니다', '오브젝트 싸움에서 지나치게 강합니다'],
      MID: ['라인전에서 지나치게 강합니다', '로밍 압박이 지나치게 강합니다', '너무 안정적인 성능을 낮춥니다'],
      BOT: ['라인전에서 지나치게 강합니다', '후반 화력이 지나치게 강합니다', '너무 안정적인 성능을 낮춥니다'],
      SUP: ['봇 주도권이 지나치게 강합니다', '교전 개시가 지나치게 쉽습니다', '프로 무대에서 지나치게 자주 등장합니다'] },
  },
  roleOf(x: any) { if (x.sleeper) return x.sleeper; const sh = $.Draft.share(x.c); return Object.entries(sh).sort((a: any, b: any) => b[1] - a[1])[0]?.[0] || (($.Champions.byId[x.c] || {}).positions || [])[0] || 'MID'; },
  noteFor(x: any, r: any) {
    const up = x.d > 0, f = (x.lines || []).map((l: any) => l.f), tank = f.length && f.every((k: any) => ['hp', 'arm', 'mr', 'hpL'].includes(k)), late = f.length && f.every((k: any) => ['adL', 'hpL'].includes(k));
    if (x.sleeper) return `${$.G.ROLE_KO[x.sleeper]} 기용을 겨냥한 대폭 하향입니다`;
    if (tank) return up ? '생존력을 높입니다' : '초반 생존력을 낮춥니다';
    if (late) return up ? '성장 이후 힘을 살립니다' : '후반 성장 폭을 줄입니다';
    if (!x.d) return '수치를 다듬었습니다';
    const L = this.NOTE_ROLE[up ? 'up' : 'dn'][this.roleOf(x)] || (up ? this.NOTE_UP : this.NOTE_DN);
    return L[Math.floor(r * L.length)];
  },
  // 예전 세이브의 무작위 설명은 보여 줄 때 다시 맞춘다
  noteOf(x: any) { return !x.note || this.NOTE_UP.includes(x.note) || this.NOTE_DN.includes(x.note) ? this.noteFor(x, $.G.rand(x.c + (x.lines || []).length, 'nt')) : x.note; },
  NOTE_DN: ['너무 안정적인 성능을 낮춥니다', '초반 압박이 지나치게 강합니다', '프로 무대에서 지나치게 자주 등장합니다'],
  make(date: any, big: any, worlds: any) {
    const S = this.st(), Y = $.Schedule.season(), n = S.list.filter((p: any) => p.y === Y).length + 1, v = this.label(Y, n), R = (k: any) => this.R(v + ':' + k);
    const pres = this.presence(), ranked = Object.entries(pres).filter(([, x]: any) => x > .01).sort((a: any, b: any) => b[1] - a[1]);
    const hot = new Set(typeof Meta2 !== 'undefined' ? Meta2.live().filter((x: any) => x.stage !== 'hidden').map((x: any) => x.c) : []);   // 퍼지고 있는 숨은 카드는 버프하지 않는다
    const changes: any[] = [], has = (c: any) => changes.some((x: any) => x.c === c) || hot.has(c);
    // 숨은 카드 대폭 너프: 4주 넘게 판을 지배했으면
    (typeof Meta2 !== 'undefined' ? Meta2.nerfDue(date) : []).forEach((x: any) => { changes.push({ c: x.c, d: -3.5, big: true, sleeper: x.role, note: `${$.G.ROLE_KO[x.role]} 기용을 겨냥한 대폭 하향입니다` }); });
    const last = (S.list.at(-1) || { changes: [] }).changes.filter((x: any) => x.d < 0).map((x: any) => x.c);
    ranked.slice(0, big ? 7 : 4).forEach(([c, p]: any) => { if (has(c) || R('n' + c) > .78 - (p > .45 ? .3 : 0) + (last.includes(c) ? .25 : 0)) return; changes.push({ c, d: -Math.min(2.5, Math.round((.6 + p * 2.2 + R('s' + c)) * 10) / 10) }); });
    // 상향: 포지션별로 (프리시즌 5개 포지션 모두 · 평소 3개 포지션). 그 포지션 존재감 5위 아래에서 고르고, 35%는 거의 안 쓰이는 하위권에서 (돌고 도는 메타)
    const roles = $.G.ROLES.map((r: any) => [r, R('rl' + r)]).sort((a: any, b: any) => a[1] - b[1]).map((x: any) => x[0]).slice(0, big ? 5 : 3);
    roles.forEach((r: any) => {
      const L = $.Champions.list.filter((ch: any) => ($.Draft.share(ch.id)[r] || 0) >= .15).map((ch: any) => [ch.id, pres[ch.id] || 0]).sort((a: any, b: any) => b[1] - a[1]).slice(5).filter(([c]: any) => !has(c)); if (!L.length) return;
      const deep = R('dp' + r) < .35, half = Math.floor(L.length / 2), pool = deep ? L.slice(half) : L.slice(0, Math.max(1, half));
      const [c] = pool[Math.floor(R('b' + r) * pool.length)];
      changes.push({ c, d: Math.round(((deep ? 1.3 : .6) + R('bs' + c) * 1.2) * 10) / 10 });
    });
    if (R('god') < .18) { const L = $.Champions.list.map((ch: any) => [ch.id, pres[ch.id] || 0]).filter(([c]: any) => !has(c)).sort((a: any, b: any) => b[1] - a[1]).slice(10), [c] = L[Math.floor(R('gi') * L.length)] || []; if (c) changes.push({ c, d: 2.2, big: true }); }   // 가끔 하나는 크게 (어느 순위든)
    changes.forEach((x: any) => { x.lines = this.lines(x.c, x.d, (k: any) => R(x.c + k), x.big ? 2 : Math.abs(x.d) >= 1.6 ? 2 : 1); x.note ||= this.noteFor(x, R('nt' + x.c)); });
    return { v, y: Y, date, big: !!big, worlds: !!worlds, changes: changes.filter((x: any) => x.lines.length) };
  },
  // ---------- 적용 ----------
  apply(P: any) {
    const S = this.st();
    if (typeof Meta2 !== 'undefined') Meta2.snapshot();   // 지난 패치 대비 등급 변화용
    if (P.big && typeof Meta2 !== 'undefined') Meta2.rebase(P.y);   // 시즌 기본 메타 갱신
    if (P.big) { Object.keys(S.adj).forEach((c: any) => { S.adj[c] = Math.round(S.adj[c] * .5 * 10) / 10; if (Math.abs(S.adj[c]) < .2) delete S.adj[c]; }); Object.values(S.data).forEach((m: any) => Object.keys(m).forEach((f: any) => { m[f] *= .5; })); }   // 프리시즌: 지난 조정을 절반 되돌린다
    P.changes.forEach((x: any) => {
      S.adj[x.c] = Math.max(-4, Math.min(4, (S.adj[x.c] || 0) + x.d));
      x.lines.forEach((l: any) => { (S.data[x.c] ||= {})[l.f] = l.pct; });
      if (x.sleeper && typeof Meta2 !== 'undefined') Meta2.nerfed(x.c, x.sleeper, P.date);
    });
    this.post(P);
  },
  // 목록에 넣고 기사 · 코치 메시지
  post(P: Dict) {
    const S = this.st(), CH = this.changesOf(P), many = CH.length > 24;   // 많으면 기사에는 크게 바뀐 챔피언만
    S.list.push(P); if (S.list.length > 60) S.list.splice(0, S.list.length - 60);
    this.overlay();
    if ($.Draft) { $.Draft._meta = null; $.Draft._tier = null; }
    const nm = (c: any) => $.Champions.byId[c].name, up = CH.filter((x: any) => x.d > 0), dn = CH.filter((x: any) => x.d < 0);
    $.Market.post(`[패치] ${P.v} ${P.big ? '프리시즌 대규모 ' : P.worlds ? '월즈 ' : ''}패치 적용 — ${dn.slice(0, 3).map((x: any) => nm(x.c)).join('·')}${dn.length ? ' 너프' : ''}${up.length ? `${dn.length ? ', ' : ''}${up.slice(0, 3).map((x: any) => nm(x.c)).join('·')} 버프` : ''}${dn.length + up.length ? '' : '밸런스 조정'}`,
      `패치 ${$.Sim.josa(P.v, '이', '가')} 적용됐습니다.${P.worlds ? ' 월드 챔피언십은 이 패치로 치러집니다.' : ''} 메타가 자리 잡기까지는 1~2주가 걸릴 전망입니다. ${CH.slice(0, 24).map((x: any) => `${nm(x.c)} ${x.d > 0 ? '▲' : x.d < 0 ? '▼' : '·'} ${x.lines.map((l: any) => l.txt).join(', ')}`).join(' / ')}${many ? ` / 외 ${CH.length - 24}명` : ''}`, null);
    const t = $.Roster.team(); if (!t || $.App.state.unemployed) return;
    const tips = (many ? up.slice(0, 12) : up).map((x: any) => { const ch = $.Champions.byId[x.c], r = this.roleOf(x), p = t.players.find((q: any) => q.role === r && !q.sub); if (!p) return null; const e = $.Mastery.pool(p.id).find((q: any) => q.c === x.c); return (!e || e.m < 12) ? { p: p.name, c: ch.name } : null; }).filter(Boolean);
    if (tips.length) $.Inbox.push({ from: { name: '코칭스태프', role: 'coach' }, subject: `패치 ${P.v} — 연습이 필요한 챔피언`, link: 'training-individual', body: `이번 패치로 ${$.Sim.josa(tips.map((x: any) => x.c).join(', '), '이', '가')} 좋아졌는데, ${tips.map((x: any) => `${x.p}의 ${x.c}`).join(', ')} 숙련도가 아직 낮습니다.\n\n개인 훈련에서 연습 챔피언으로 지정하는 걸 추천합니다.` });
  },
  preview(P: any) {
    const CH = this.changesOf(P);
    const nm = (c: any) => $.Champions.byId[c].name, up = CH.filter((x: any) => x.d > 0), dn = CH.filter((x: any) => x.d < 0), sl = CH.filter((x: any) => x.sleeper);
    $.Market.post(`[패치 예고] ${P.v} — ${sl.length ? `${sl.map((x: any) => `${$.G.ROLE_KO[x.sleeper]} ${nm(x.c)}`).join('·')} 대폭 너프, ` : ''}${dn.filter((x: any) => !x.sleeper).slice(0, 2).map((x: any) => nm(x.c)).join('·')}${dn.filter((x: any) => !x.sleeper).length ? ' 너프' : ''}${up.length ? `${dn.length ? ', ' : ''}${up.slice(0, 2).map((x: any) => nm(x.c)).join('·')} 버프` : ''} 예정`,
      `다음 주 ${$.Fmt.dayLabel(P.date)} 적용될 패치 ${P.v} 내용이 공개됐습니다.${P.worlds ? ' 이 패치가 월드 챔피언십 패치가 됩니다.' : ''} ${CH.slice(0, 24).map((x: any) => `${nm(x.c)} ${x.d > 0 ? '▲' : x.d < 0 ? '▼' : '·'} ${x.lines.map((l: any) => l.txt).join(', ')}`).join(' / ')}`, null);
    const t = $.Roster.team(); if (!t || $.App.state.unemployed) return;
    const hit = dn.map((x: any) => { const p = t.players.find((q: any) => !q.sub && ($.Mastery.pool(q.id).find((e: any) => e.c === x.c) || {}).m >= 14); return p ? `${p.name}의 ${nm(x.c)}` : null; }).filter(Boolean);
    if (hit.length) $.Inbox.push({ from: { name: '분석관', role: 'coach' }, subject: `패치 ${P.v} 예고 — 우리 팀 영향`, link: 'match-meta', body: `다음 주 패치에서 ${$.Sim.josa(hit.join(', '), '이', '가')} 하향됩니다.\n\n대체 챔피언 연습을 미리 시작하는 게 좋겠습니다.` });
  },
  // 레거시: 실제 패치 날에 실제 내용. 수치는 legacy/patches.ts가 이미 바꾸므로 번호와 날짜만 남긴다
  realDaily(today: string) {
    const S = this.st(), Y = $.Schedule.season(), y = +today.slice(0, 4), days = [...realPlan(y - 1), ...realPlan(y), ...realPlan(y + 1)];
    if (S.list.some((p: Dict) => !p.real) || Object.keys(S.adj).length) { S.list = []; S.adj = {}; S.data = {}; }   // 예전 저장의 지어낸 패치는 지운다
    const stove = $.Schedule.events.find((e: Dict) => e.kind === 'stove' && e.year === Y);
    if (stove && today === $.Store.addDays(stove.start, 21)) { Meta2.snapshot(); Meta2.rebase(Y); }
    const pack = (x: Dict) => ({ v: x.v, y: x.y, date: x.date, real: x.real, big: x.big, worlds: x.worlds, changes: [] });
    const now = days.filter((x: Dict) => x.date === today), soon = days.find((x: Dict) => x.date === $.Store.addDays(today, 7));
    if (now.length) { if (S.next && S.next.date === today) S.next = null; Meta2.snapshot(); now.forEach((x: Dict) => { if (realChanges(x.real).length) this.post(pack(x)); }); if ($.Draft) { $.Draft._meta = null; $.Draft._tier = null; } }
    if (soon && realChanges(soon.real).length) { S.next = pack(soon); this.preview(S.next); }
    this.intlNote(today);
  },
  intlNote(today: string) {
    $.Schedule.events.filter((e: any) => e.league === 'INTL' && e.start === $.Store.addDays(today, 7)).forEach((e: any) => { if ($.Engine.once('ptIntl:' + e.id)) $.Market.post(`[국제] ${e.name}, 패치 ${$.Sim.josa(this.cur(), '으로', '로')} 진행`, `${e.name}${e.base === 'worlds' ? '' : '는 대회가 끝날 때까지'} 패치 ${$.Sim.josa(this.cur(), '으로', '로')} 치러집니다. 대회 기간에는 새 패치가 적용되지 않습니다.`, null); });
  },
  daily(today: any) {
    const S = this.st(), Y = $.Schedule.season();
    if (S.list.some((p: any) => p.date === today)) return;
    if (this.real(today)) return this.realDaily(today);
    const days = [...this.plan(Y), ...this.plan(Y + 1)];
    // 1주 전 예고
    const soon = days.find((x: any) => x.date === $.Store.addDays(today, 7));
    if (soon && !(S.next && S.next.date === soon.date)) { S.next = this.make(soon.date, soon.big, soon.worlds); if (S.next.changes.length) this.preview(S.next); }
    // 적용
    const now = days.find((x: any) => x.date === today);
    if (now) { const P = S.next && S.next.date === today ? S.next : this.make(today, now.big, now.worlds); S.next = null; if (P.changes.length) this.apply(P); }
    this.intlNote(today);   // 국제대회 패치 안내 (대회 1주 전)
  },
  // 메타 화면 패치 노트 (예전 호출 호환)
  notes() { return ''; },
};

// ---------- js/meta2.js ----------
export const Meta2: Dict = {
  st() { const s = ($.App.state.meta2 ||= {}); s.cons ||= {}; s.know ||= {}; s.rec ||= {}; s.n ||= {}; s.sleep ||= []; s.snap ||= {}; s.base ||= null; return s; },
  my() { return $.Roster.team(); },
  key(c: any, r: any) { return c + '@' + r; },
  // 기본 메타: 처음엔 2026 프로 + 솔랭 픽밴률. 시즌이 끝날 때마다(프리시즌 대규모 패치) 지난 기본값 50% + 그 시즌 실제 공식전 픽밴률 50%로 바뀐다
  //   → 한 해 지배한 챔피언은 다음 해에도 강하게 시작하지만, 안 쓰이면 점점 내려온다 (2026 메타에 영원히 묶이지 않게)
  base(c: any) { const b = this.st().base; return b && c in b ? b[c] : $.Draft.blend($.Stats.name(c)); },
  // 실제 강도: 기본값 × 패치 보정 + 상향 덧셈 (기본값이 0이어도 크게 상향되면 메타에 들어올 수 있다)
  //   레거시: 달마다의 실제 메타에 그때 패치가 이미 들어 있어, 게임 안 패치 몫은 줄인다
  target(c: any) { const a = Patch.adj(c); const k = $.Draft.M && $.Draft.M.meta_by ? .35 : 1; return Math.min(.9, this.base(c) * Math.exp(a * .3 * k) + Math.max(0, a) * .025 * k); },
  // 지난 시즌 실제 픽밴률 (모든 리그 · 국제전 합산)
  seasonPresence(Y: any) {
    const s = this.st(), y = String(major(Y)), pb: Dict = {}; let games = 0;
    Object.entries(s.rec).filter(([v]: any) => v.split('.')[0] === y).forEach(([v, L]: any) => Object.entries(L).forEach(([lg, A]: any) => { games += (s.n[v] || {})[lg] || 0; Object.entries(A).forEach(([k, a]: any) => { if (k.startsWith('b|')) pb[k.slice(2)] = (pb[k.slice(2)] || 0) + a; else { const c = k.split('|')[0]; pb[c] = (pb[c] || 0) + a[0]; } }); }));
    return { games, pb };
  },
  rebase(Y: any) {
    if (rulesOf(Y).realMeta) { const s = this.st(); s.base = null; (s.hist ||= []).push({ y: Y, real: true }); return true; }   // 그해 실제 프로 밴픽 자료가 새 기본 메타 (게임 안 기록과 섞지 않는다)
    const { games, pb } = this.seasonPresence(Y - 1); if (games < 300) return false;
    const s = this.st(), nb: Dict = {}; $.Champions.list.forEach((ch: any) => { nb[ch.id] = Math.round((this.base(ch.id) * .5 + Math.min(1, (pb[ch.id] || 0) / games) * .5) * 1e4) / 1e4; });
    s.base = nb; (s.hist ||= []).push({ y: Y, games }); return true;
  },
  // 분석력 0~0.85
  iq(t: any) {
    if (!t) return .1;
    let v = ($.Coach.has(t, 'insight') ? .5 : .08) + Math.min(.15, Math.max(0, ((t.rep || 2) - 2) * .05));
    const m = $.App.state.manager; if (t.id === $.App.state.teamId && m && m.background && m.background.type === 'analyst') v += .3;
    return Math.min(.85, v);
  },
  seen(t: any, c: any) { const tg = this.target(c), cs = this.st().cons[c] ?? tg; return cs + (tg - cs) * this.iq(t); },
  // ---------- 숨은 카드 ----------
  live() { return this.st().sleep.filter((x: any) => x.stage !== 'over'); },
  sl(c: any, r: any) { return this.st().sleep.find((x: any) => x.c === c && x.role === r && x.stage !== 'over') || null; },
  sleepPow(c: any, r: any) { const x = r && this.sl(c, r); return !x ? 0 : x.stage === 'nerfed' ? -1 : x.pow; },
  keyTarget(x: any) { return x.stage === 'nerfed' ? .02 : .62; },
  knows(t: any, x: any) { return !!(t && (this.st().know[t.id] || {})[this.key(x.c, x.role)]); },
  seenKey(t: any, x: any) {
    const k = this.key(x.c, x.role), cs = this.st().cons[k] || 0, tg = this.keyTarget(x);
    if (this.knows(t, x) && x.stage !== 'nerfed') return Math.max(cs, tg * .85);
    return x.stage === 'hidden' ? 0 : cs + (tg - cs) * this.iq(t) * .5;
  },
  // 숨은 카드 후보: 포지션 데이터에는 있는데 프로에서 거의 안 쓰는 조합 → 없으면 그 포지션 비주류 챔피언
  spawn(date: any) {
    if (Patch.real()) return;   // 레거시: 실제 패치를 따라가는 동안에는 지어낸 숨은 카드가 없다
    const s = this.st(), Y = $.Schedule.season(); if (s.sleep.filter((x: any) => x.y === Y).length >= 2) return;
    const R = (k: any) => $.G.rand(($.App.state.seed || '') + ':slp:' + date + k, 'sl');
    const role = $.G.ROLES[Math.floor(R('r') * 5)], taken = new Set(s.sleep.map((x: any) => x.c));
    const off = $.Champions.list.filter((ch: any) => !taken.has(ch.id) && (ch.positions || []).includes(role) && ($.Draft.share(ch.id)[role!] || 0) < .08 && this.base(ch.id) < .25);
    const low = $.Champions.list.filter((ch: any) => !taken.has(ch.id) && ($.Draft.share(ch.id)[role!] || 0) >= .15 && this.base(ch.id) < .03);
    const pool = off.length && R('p') < .7 ? off : low.length ? low : off; if (!pool.length) return;
    const ch = pool[Math.floor(R('c') * pool.length)];
    s.sleep.push({ c: ch.id, role, pow: Math.round((2.6 + R('w') * 1.2) * 10) / 10, stage: 'hidden', born: date, y: Y });
  },
  // 다음 패치에 대폭 너프할 숨은 카드
  nerfDue(date: any) { return this.live().filter((x: any) => x.stage === 'dominant' && x.dom && $.Fmt.daysBetween(x.dom, date) >= 28); },
  nerfed(c: any, r: any, date: any) {
    const x = this.sl(c, r); if (!x) return; x.stage = 'nerfed'; x.nerf = date;
  },
  post(title: any, body: any) { $.Market.post(title, body, null); },
  tn(id: any) { const t = $.App.db.teams.find((x: any) => x.id === id); return t ? t.short : id; },
  label(x: any) { return `${$.G.ROLE_KO[x.role]} ${$.Champions.byId[x.c].name}`; },
  weekly(today: any) {
    const s = this.st(), mine = this.my();
    this.live().filter((x: any) => x.stage === 'hidden').forEach((x: any) => {
      // 다른 팀 발견 (분석력 높은 팀일수록)
      if (!x.by && $.G.rand(($.App.state.seed || '') + today + x.c, 'sd') < .14) {
        const T = $.App.db.teams.filter((t: any) => t.id !== $.App.state.teamId && ['LCK', 'LPL', 'LEC', 'LCS'].includes(t.league)), w = T.map((t: any) => this.iq(t)), tot = w.reduce((a: any, b: any) => a + b, 0);
        let v = $.G.rand(($.App.state.seed || '') + today + x.c, 'sdt') * tot, pick = T[0]; for (let i = 0; i < T.length; i++) { v -= w[i]; if (v <= 0) { pick = T[i]; break; } }
        x.by = pick!.id; (s.know[pick!.id] ||= {})[this.key(x.c, x.role)] = 1;
      }
      // 우리 팀 발견: 분석력 + 스크림
      if (mine && !$.App.state.unemployed && !this.knows(mine, x) && $.G.rand(($.App.state.seed || '') + today + x.c, 'sme') < .03 + this.iq(mine) * .18) {
        (s.know[mine.id] ||= {})[this.key(x.c, x.role)] = 1; x.mine = today;
        $.Inbox.push({ from: { name: '분석관', role: 'coach' }, subject: `숨은 카드 발견 — ${this.label(x)}`, priority: 'todo', link: 'match-meta',
          body: `스크림에서 ${$.Sim.josa($.Champions.byId[x.c].name, '을', '를')} ${$.Sim.josa($.G.ROLE_KO[x.role], '으로', '로')} 실험해 봤는데 생각보다 훨씬 좋았습니다.\n\n아직 다른 팀들은 모르는 카드일 수 있습니다. 공식전에서 먼저 꺼내면 상대가 밴하지 않을 겁니다. 다만 한 번 보여 주면 금방 퍼집니다.` });
      }
    });
  },
  daily(today: any) {
    const s = this.st();
    // 합의 메타는 실제 강도를 천천히 따라간다 (하루 약 5%)
    $.Champions.list.forEach((ch: any) => { const tg = this.target(ch.id), c = s.cons[ch.id]; s.cons[ch.id] = c == null ? tg : Math.round((c + (tg - c) * .05) * 1e4) / 1e4; });
    this.live().forEach((x: any) => {
      const k = this.key(x.c, x.role), tg = this.keyTarget(x), rate = ({ hidden: 0, emerged: .008, rising: .03, dominant: .05, nerfed: .09 } as Dict)[x.stage] || 0, c = s.cons[k] || 0;
      s.cons[k] = Math.round((c + (tg - c) * rate) * 1e4) / 1e4;
      const nm = this.label(x);
      if (x.stage === 'emerged' && s.cons[k] >= .22) { x.stage = 'rising'; this.post(`[메타] '${nm}' 열풍 — 리그 곳곳에서 따라 한다`, `${x.by ? $.Sim.josa(this.tn(x.by), '이', '가') + ' 처음 꺼낸 ' : ''}${$.Sim.josa(nm, '이', '가')} 빠르게 퍼지고 있습니다. 승률이 높아 다른 팀들도 연구에 들어갔다는 소식입니다.`); }
      else if (x.stage === 'rising' && s.cons[k] >= .45) { x.stage = 'dominant'; x.dom = today; this.post(`[메타] ${nm}, 사실상 필밴 — 판을 지배하는 카드`, `${$.Sim.josa(nm, '이', '가')} 밴픽의 중심이 됐습니다. 풀어 주면 가져가고, 가져가면 이긴다는 평가입니다. 너프 요구가 커지고 있습니다.`); }
      else if (x.stage === 'nerfed' && s.cons[k] < .08) { x.stage = 'over'; this.post(`[메타] ${nm}의 시대, 막을 내리다`, `대폭 하향 이후 ${$.Sim.josa(nm, '은', '는')} 대회에서 자취를 감췄습니다. 한동안 판을 흔들었던 카드는 이렇게 역사 속으로 들어갑니다.`); }
      else if (x.stage === 'emerged' && x.seen && $.Fmt.daysBetween(x.seen, today) > 70) x.stage = 'over';   // 퍼지지 못하고 사라진 카드
      else if (x.stage === 'hidden' && $.Fmt.daysBetween(x.born, today) > 200) x.stage = 'over';
    });
    // 시즌 중 숨은 카드: 대규모 패치 때 하나, 4~7월 패치 때 가끔
    const P = Patch.st().list.at(-1);
    if (P && P.date === today) { if (P.big ? $.G.rand(($.App.state.seed || '') + today, 'spb') < .85 : (+today.slice(5, 7) >= 4 && +today.slice(5, 7) <= 7 && $.G.rand(($.App.state.seed || '') + today, 'spm') < .3)) this.spawn(today); }
    if ($.Fmt.daysBetween('2026-01-05', today) % 7 === 0) this.weekly(today);
  },
  // ---------- 기록 ----------
  roleMap() { const d = $.Clock.today(); if (this._rm && this._rm.d === d) return this._rm.m; const m = new Map(); $.Player.all().forEach(({ p }: any) => { if (p.role && p.role !== 'COACH') m.set(p.id, p.role); }); this._rm = { d, m }; return m; },
  record(id: any, series: any) {
    const m = $.Schedule.all.find((x: any) => x.id === id); if (!m) return;
    const ev = $.Schedule.byEvent[m.event] || {} as Dict, lg = ev.league === 'INTL' ? 'INTL' : (m.league || ev.league || 'ETC'), big = ev.league === 'INTL' || ev.kind === 'playoffs';
    const s = this.st(), v = Patch.cur(), R = (s.rec[v] ||= {}), A = (R[lg] ||= {}), N = (s.n[v] ||= {}), rm = this.roleMap();
    series.games.filter((g: any) => g.result).forEach((g: any) => {
      N[lg] = (N[lg] || 0) + 1;
      const win = g.result.win, st = g.result.stats || [], teams = g.result.teams || {};
      const rows = st.length ? st.map((x: any, i: any) => ({ c: x[1], pid: x[0], k: i < 5 ? 'B' : 'R' })) : ['B', 'R'].flatMap((k: any) => ((g.picks || {})[k] || []).map((x: any) => ({ c: x.c, pid: x.pid, role: x.role, k })));
      rows.forEach((x: any) => {
        if (!x.c) return; const role = x.role || rm.get(x.pid) || Patch.roleOf({ c: x.c }) || 'MID', key = x.c + '|' + role, won = teams[x.k] === win;
        const a = (A[key] ||= [0, 0]); a[0]++; if (won) a[1]++;
        const sx = this.sl(x.c, role);
        if (sx) {
          const kk = this.key(x.c, role);
          if (sx.stage === 'hidden') { sx.stage = 'emerged'; sx.seen = $.Clock.today(); sx.by ||= teams[x.k]; const tm = this.tn(teams[x.k]); this.post(`[메타] 깜짝 카드! ${tm}, ${this.label(sx)} 꺼내 들었다`, `${$.Sim.josa(tm, '이', '가')} ${ev.short || ev.name || '공식전'}에서 ${$.Sim.josa(this.label(sx), '을', '를')} 선보였습니다.${won ? ' 결과는 승리. 상대는 준비가 안 된 모습이었습니다.' : ' 이번에는 졌지만 가능성을 보였다는 평가입니다.'} 다른 팀들도 주목하고 있습니다.`); }
          if (sx.stage !== 'nerfed') s.cons[kk] = Math.min(.7, (s.cons[kk] || 0) + (won ? .045 : -.01) * (big ? 2 : 1));
          (s.know[teams[x.k]] ||= {})[kk] = 1;
        }
      });
      Object.values(g.bans || {}).flat().forEach((c: any) => { if (c) A['b|' + c] = (A['b|' + c] || 0) + 1; });
    });
  },
  // 이번 시즌 존재감 (패치 AI 대상 고르기): 공식전 픽 + 밴률, 기록이 적으면 합의 메타
  presence() {
    const s = this.st(), Y = String(major($.Schedule.season())), out: Dict = {}, pk: Dict = {}, bn: Dict = {}; let games = 0;
    Object.entries(s.rec).filter(([v]: any) => v.split('.')[0] === Y).forEach(([v, L]: any) => Object.entries(L).forEach(([lg, A]: any) => { games += (s.n[v] || {})[lg] || 0; Object.entries(A).forEach(([k, a]: any) => { if (k.startsWith('b|')) bn[k.slice(2)] = (bn[k.slice(2)] || 0) + a; else { const c = k.split('|')[0]; pk[c] = (pk[c] || 0) + a[0]; } }); }));
    $.Champions.list.forEach((ch: any) => { const m = s.cons[ch.id] ?? this.target(ch.id), ing = games >= 40 ? Math.min(1, ((pk[ch.id] || 0) + (bn[ch.id] || 0)) / games) : null; out[ch.id] = ing == null ? m : ing * .6 + m * .4; });
    return out;
  },
  // 메타 화면 기록 표: 리그 · 기간
  table(lg: any, scope: any) {
    const s = this.st(), cur = Patch.cur(), Y = cur.split('.')[0], vs = scope === 'patch' ? [cur] : Object.keys(s.rec).filter((v: any) => v.split('.')[0] === Y);
    const rows: Dict = {}, ban: Dict = {}; let games = 0;
    vs.forEach((v: any) => Object.entries(s.rec[v] || {}).forEach(([l, A]: any) => { if (lg !== 'ALL' && l !== lg) return; games += (s.n[v] || {})[l] || 0;
      Object.entries(A).forEach(([k, a]: any) => { if (k.startsWith('b|')) { ban[k.slice(2)] = (ban[k.slice(2)] || 0) + a; return; } const [c, r] = k.split('|'); const x = (rows[c] ||= { c, p: 0, w: 0, roles: {} }); x.p += a[0]; x.w += a[1]; x.roles[r] = (x.roles[r] || 0) + a[0]; }); }));
    Object.keys(ban).forEach((c: any) => { rows[c] ||= { c, p: 0, w: 0, roles: {} }; });
    return { games, list: Object.values(rows).map((x: any) => ({ ...x, b: ban[x.c] || 0, role: Object.entries(x.roles).sort((a: any, b: any) => b[1] - a[1])[0]?.[0] || Patch.roleOf({ c: x.c }) }  /* 밴만 된 챔피언: 실제 프로 기록상 주 포지션 (럼블 = 탑) */)) };
  },
  // 떠오르는 픽: 이번 패치 픽률이 지난 패치의 1.8배 이상 (4픽 이상) · 퍼지는 숨은 카드
  rising() {
    const s = this.st(), L = Patch.st().list, cur = Patch.cur(), prev = L.length >= 2 ? L.at(-2).v : null, out: any[] = [];
    this.live().filter((x: any) => ['emerged', 'rising', 'dominant'].includes(x.stage)).forEach((x: any) => out.push({ c: x.c, role: x.role, why: ({ emerged: '깜짝 등장', rising: '빠르게 퍼지는 중', dominant: '필밴급' } as Dict)[x.stage], hot: true }));
    if (prev) {
      const rate = (v: any) => { const n = Object.values(s.n[v] || {}).reduce((a: any, b: any) => a + b, 0) || 0, m: Dict = {}; Object.values(s.rec[v] || {}).forEach((A: any) => Object.entries(A).forEach(([k, a]: any) => { if (!k.startsWith('b|')) { const c = k.split('|')[0]; m[c] = (m[c] || 0) + a[0]; } })); return { n, m }; };
      const A = rate(cur), B = rate(prev);
      if ((A.n as any) >= 15 && B.n) Object.entries(A.m as Dict).filter(([c, p]: any) => p >= 4 && p / (A.n as any) >= ((B.m[c] || 0) / (B.n as any)) * 1.8 && !out.some((x: any) => x.c === c)).sort((a: any, b: any) => b[1] - a[1]).slice(0, 4).forEach(([c, p]: any) => out.push({ c, why: `픽률 ${Math.round(p / (A.n as any) * 100)}% (지난 패치 ${Math.round((B.m[c] || 0) / (B.n as any) * 100)}%)` }));
    }
    return out.slice(0, 6);
  },
  // ---------- 빠른 시뮬(다른 팀 경기) 밴픽: 팀 메타 인식으로 밴 5 · 픽, 챔피언 강도는 승부에 조금 ----------
  lightDraft(t1: any, t2: any, r: any, prev: any) {
    const L = [$.Draft.lineup(t1), $.Draft.lineup(t2)]; if (L.some((l: any) => l.filter(Boolean).length < 5)) return null;
    if (!rulesAt($.Clock.today()).fearless) prev = [];
    const used = new Set(prev.flatMap((x: any) => [...((x.picks || {}).B || []), ...((x.picks || {}).R || [])].map((p: any) => p.c))), T = [t1, t2], bans: Dict = { B: [], R: [] }, picks: Dict = { B: [], R: [] };
    const pre = new Map();   // 팀별 후보 목록은 이 밴픽 안에서 바뀌지 않아 한 번만 만든다 (밴마다 다시 만들던 것 — 같은 순서 · 같은 값)
    const top = (t: any, k: any) => { let A = pre.get(t); if (!A) { const live = this.live().filter((x: any) => this.seenKey(t, x) >= .3).map((x: any) => [x.c, this.seenKey(t, x) + .2]); pre.set(t, A = [...live, ...$.Champions.list.map((ch: any) => [ch.id, this.seen(t, ch.id)])]); } const L2 = A.filter(([c]: any) => !used.has(c) && !bans.B.includes(c) && !bans.R.includes(c)).sort((a: any, b: any) => b[1] - a[1]).slice(0, 12); return L2; };
    ['B', 'R'].forEach((k: any, i: any) => { for (let j = 0; j < 5; j++) { const L2 = top(T[i], k), c = L2.length ? $.Mastery.wpick(L2, r()) : null; if (c) bans[k].push(c); } });
    const out = new Set([...used, ...bans.B, ...bans.R]);
    ['B', 'R'].forEach((k: any, i: any) => L[i].forEach((p: any) => {
      const t = T[i], sx = this.live().find((x: any) => x.role === p.role && !out.has(x.c) && x.stage !== 'nerfed' && this.seenKey(t, x) >= .15);
      let c: any = null;
      if (sx && r() < Math.min(.7, this.seenKey(t, sx) * 1.2)) c = sx.c;
      if (!c && r() < .25) {   // 메타 챔피언을 따라 새로 꺼내기 (주력이 아니어도) — 이렇게 쓰인 판이 숙련도로 쌓인다
        const L2 = $.Champions.list.filter((ch: any) => !out.has(ch.id) && ($.Draft.share(ch.id)[p.role] || 0) >= .15).map((ch: any) => [ch.id, this.seen(t, ch.id)]).sort((a: any, b: any) => b[1] - a[1]).slice(0, 6);
        if (L2.length) c = $.Mastery.wpick(L2, r());
      }
      if (!c) {
        let mains = $.Mastery.mains ? $.Mastery.mains(p).filter((e: any) => !out.has(e[0]) && $.Draft.fits(e[0], p.role)).map(([c2, w]: any) => [c2, w * (.4 + this.seen(t, c2) * 3)]) : [];
        if (!mains.length) mains = $.Champions.list.filter((ch: any) => (ch.positions || []).includes(p.role) && !out.has(ch.id)).map((ch: any) => [ch.id, this.seen(t, ch.id)]).sort((a: any, b: any) => b[1] - a[1]).slice(0, 12);
        c = mains.length ? $.Mastery.wpick(mains, r()) : null;
      }
      if (c) out.add(c); picks[k].push({ c, role: p.role });
    }));
    const pw = (k: any) => picks[k].reduce((a: any, x: any) => a + (x.c ? Patch.pow(x.c, x.role) : 0), 0);
    return { bans, picks, edge: (pw('B') - pw('R')) * .3 };
  },
  // 밴픽 AI (정밀 엔진 경기): 그 팀의 메타 인식. 열린 포지션의 숨은 카드는 알면 높게
  seenFor(S: any, k: any, c: any) {
    const t = $.Draft.side(S, k), open = $.Draft.openRoles(S, k); let v = this.seen(t, c);
    this.live().forEach((x: any) => { if (x.c === c && open.includes(x.role)) v = Math.max(v, this.seenKey(t, x)); });
    return v;
  },
};

// js/patch.js 자리
export function install1() {
$.Engine.on((today: string) => { if ($.App.state.teamId && $.Champions.list && $.Schedule.events) { try { Patch.daily(today); } catch (e: any) { console.warn('[patch]', e); } } });
// 엔진 데이터가 읽히면 · 경기가 시작될 때 패치 수치를 덮어쓴다
(() => {
  if (typeof $.CStats !== 'undefined') { const l0 = $.CStats.load.bind($.CStats); $.CStats.load = function () { return l0().then((r: any) => { try { Patch.overlay(); } catch (e: any) { console.warn('[patch]', e); } return r; }); }; }
  if (typeof $.Sim !== 'undefined') { const c0 = $.Sim.create.bind($.Sim); $.Sim.create = function (...a: any[]) { try { Patch.overlay(); } catch (e: any) { console.warn('[patch]', e); } return c0(...a); }; }
})();
}
// js/meta2.js 자리
export function install2() {

// ---------- 연결 ----------
(() => {
  // 밴픽 쪽(share · metaNow · metaMap)은 밴픽 모듈(draft/ai.ts)이 Meta2를 직접 읽는다 (6단계 정리)
  // 공식전 기록
  if (flatSeries()) seriesAfter.meta = (id: string, series: any) => Meta2.record(id, series);   // 시즌 모듈의 recordSeries에서 (season.ts)
  else { const rec0 = $.Season.recordSeries.bind($.Season);
  $.Season.recordSeries = function (id: any, series: any) { const had = !!this.st()[id]; const r = rec0(id, series); if (!had && this.st()[id]) { try { Meta2.record(id, series); } catch (e: any) { console.warn('[meta2]', e); } } return r; }; }
  $.Engine.on((today: string) => { if ($.App.state.teamId && $.Champions.list && $.Schedule.events) { try { Meta2.daily(today); } catch (e: any) { console.warn('[meta2]', e); } } });
})();
}
