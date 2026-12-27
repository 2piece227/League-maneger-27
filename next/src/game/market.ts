// 선수 시장 (3.0.0 7단계): 옛 js/market.js + stove.js + coachmkt.js를 한 모듈로
//   Market.expire(옛 coachmkt) · shop(옛 stove) · free · write(옛 contract2) · poach(옛 prospect) 감싸기를 한 벌로 폈다 (기본 계산은 xxxBase)
//   아직 옛 파일인 negotiate3의 Market.util 감싸기는 그대로 (협상 모듈을 옮길 때 편다)
//   확인: node tools/golden/record-career.js 400 --check tools/golden/career-golden.json --next finance,contract,market
import type { Team, Player, ContractInfo } from '../types/game';
import type { Dict } from '../engine/types';
import { flags } from './flags';
import * as Res from '../rules/residency';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['App', 'Champions', 'Clock', 'Club', 'Coach', 'Contract', 'Deal', 'Engine', 'Fame', 'Fin', 'Fmt', 'G', 'Inbox', 'Lapse', 'Neg', 'Persona', 'Player', 'Rivalry', 'Roster', 'Schedule', 'Sim', 'Squad', 'StaffC', 'Store', 'Surplus'] as const;
export function link(env: Env) { $ = env; flags.market = true; }

const teamOf = (pid: string) => { const h = $.Player.find(pid); return h && !h.p.free ? h : null; };

export const Market: Dict = {
  news() { return ($.Contract.st().news ||= []); },
  post(title: string, body: string, pid: string | null | undefined, delay: number = 0, extra: any) { const n = this.news(); n.unshift({ date: delay ? $.Store.addDays($.Clock.today(), delay) : $.Clock.today(), title, body, pid, ...(extra || {}) });   /* extra.aw: 시상 기사 포스터 (js/awardpost.js) */ if (n.length > 300) n.length = 300; },
  fa() { return ($.Contract.st().fa ||= {}); },
  ai() { return $.App.db.teams.filter((t) => $.App.state.unemployed || t.id !== $.App.state.teamId); },
  /** 같은 기사가 늘 똑같은 문장으로 나오지 않게 하나를 고른다 (사람 · 날짜마다 정해져 있다) */
  say(key: string, L: string[]) { return L[Math.floor(this.rnd('say', key, $.Clock.today()) * L.length)]!; },
  /** 입단 기사에 붙는 한 줄: 나이와 기량을 보고 고른다 */
  joinLine(p: Player, t: Team) {
    const r = $.G.ROLE_KO[p.role] || '', o = p.ovr || 0, a = p.age || 0;
    if (p.role === 'COACH' || !r) return '';
    return ' ' + this.say('join' + p.id, o >= 85 ? [`리그 정상급 ${r}의 합류로 전력이 크게 오를 전망입니다.`, `팬들은 벌써 새 ${r}의 첫 경기를 기다리고 있습니다.`, `우승을 노리는 영입이라는 평가가 나옵니다.`]
      : a && a <= 20 ? [`${a}세 ${r}로, 구단은 앞으로의 성장을 기대하고 있습니다.`, `어린 ${r}에게 기회를 주는 선택입니다.`, `${t.short}에서 얼마나 성장할지 관심이 모입니다.`]
      : a >= 26 ? [`경험 많은 ${r}로, 어린 선수들을 이끄는 역할도 기대됩니다.`, `${a}세 베테랑의 새로운 도전입니다.`, `큰 경기 경험이 팀에 도움이 될 전망입니다.`]
      : [`${r} 자리의 새 얼굴입니다.`, `새 팀에서 다시 경쟁을 시작합니다.`, `구단은 ${r} 전력을 채웠다는 평가입니다.`]);
  },
  rnd(...k: any[]) { return $.G.rand(($.App.state.seed || '') + '|' + k.join('|'), 'mk'); },
  stove(today: string) { return $.Schedule.events.some((e) => e.kind === 'stove' && e.start <= today && today <= e.end); },
  stoveOf(today: string) { return $.Schedule.events.find((e) => e.kind === 'stove' && e.start <= today && today <= e.end) || null; },

  // ---------- 구단 사정 ----------
  // 이 연봉을 감당하나: LCK는 상위 5인 연봉 합이 재정 등급별 한도 안 (T1 · HLE처럼 부담금을 감수하는 구단은 더), 해외는 연봉 예산 안
  affords(t: Team, p: Player, salary: number) {
    if (t.league !== 'LCK') return $.Club.wageRoom(t) + $.Player.salary(p, t) - salary > -$.Club.budget(t) * ($.App.state.econV2 && t.id !== $.App.state.teamId ? .12 : .05);   // 1.1.0 새 커리어: 예산이 빡빡해진 만큼 AI 구단은 조금 넘겨도 된다 (3시즌 시뮬에서 LEC · LCS 전력이 계속 빠지던 문제)
    if (salary <= 3) return true;
    const lim = $.Club.CAP.LCK.cap * ({ 5: 3.75, 4: 2, 3: 1.35, 2: 1.1, 1: 1 }[Math.max(t.fin || 2, (t.rep || 2) - 1)] || 1.1);
    return $.Club.tax(t, { pid: p.id, salary }).used <= lim;
  },
  style(t: Team) {
    if ($.Club.wageRoom(t) < -$.Club.budget(t) * .15 && (t.fin || 2) <= 3) return 'austerity';
    if ((t.fin || 2) >= 4 || (t.rep || 2) >= 4) return 'contend';
    if ((t.rep || 2) <= 2 && (t.fin || 2) <= 2) return 'develop';
    return 'stable';
  },
  STYLE_KO: { contend: '우승 도전', stable: '안정', develop: '육성', austerity: '긴축' },
  GEN: { contend: 1.08, stable: 1, develop: .97, austerity: .93 },                                  // 구단 씀씀이 (요구 연봉 대비)
  gen(t: Team, p: Player, k: string) { return this.GEN[this.style(t)] * (.96 + this.rnd(p.id, t.id, k || 'g') * .12); },
  bestBuyout(t: Team, role: string) { const my = $.App.state.teamId, bal = typeof $.Fin !== 'undefined' ? $.Fin.bal(t) : 50; return Math.max(0, ...$.App.db.teams.filter((x) => x.id !== t.id && x.id !== my).flatMap((x) => x.players.filter((p: Player) => p.role === role && !p.free).map((p: Player) => ({ p, c: $.Contract.of(p, x) }))).filter(({ c }) => c.buyout && !c.core && c.buyout <= bal * .6).map(({ p }) => p.ovr || 0)); },
  best(t: Team, role: string, except?: Player) { return t.players.filter((x: Player) => x.role === role && x !== except).reduce((b: number, x: Player) => Math.max(b, $.Contract.score(x, t)), 0); },
  bestOvr(t: Team, role: string, except?: Player) { return t.players.filter((x: Player) => x.role === role && x !== except && !x.free).reduce((b: number, x: Player) => Math.max(b, x.ovr || 0), 0); },
  level(t: Team) { const v = $.G.ROLES.map((r) => this.best(t, r)).filter(Boolean); return v.length ? v.reduce((a: number, b: number) => a + b, 0) / v.length : 70; },
  order(sty: string, t: Team) {
    if (sty === 'develop') return (a: any, b: any) => (b.s + ((b.p.age || 25) <= 21 ? ((b.p.pa || 0) - (b.p.ca || 0)) * 6 : 0)) - (a.s + ((a.p.age || 25) <= 21 ? ((a.p.pa || 0) - (a.p.ca || 0)) * 6 : 0));
    if (sty === 'austerity') return (a: any, b: any) => b.s / Math.max(.3, $.Contract.pay(b.p, b.s, t.league)) - a.s / Math.max(.3, $.Contract.pay(a.p, a.s, t.league));
    return (a: any, b: any) => b.s - a.s;
  },
  // LCK 구단의 외국인 선수 (용병 비선호): 한 팀 1명 · 리그 전체 3명까지, OVR 80 이상이면서 그 포지션 선수(비었으면 FA 한국 선수)보다 8 이상 나을 때만, 그래도 12%
  //   (예전에는 경로마다 달라 업그레이드는 금지 · FA 15% · 사전 계약과 바이아웃은 제한이 없었다)
  importOk(t: Team, p: Player, k: string = '') {
    const cap = Res.capOn($.App.state);   // 새 커리어: 실제 규정(선발 2명까지)이 옛 임의 제한(한 팀 1명 · 리그 3명)을 대신한다. 한국 선수를 먼저 찾는 성향은 그대로
    if (cap && !Res.room(t, p, $.G.ROLES)) return false;
    if (t.league !== 'LCK' || p.nation === 'South Korea' || !p.nation) return true;
    const imp = (x: Player) => x.role !== 'COACH' && x.nation && x.nation !== 'South Korea';
    if (!cap && t.players.some((x: Player) => x !== p && imp(x))) return false;                                                       // 한 팀 1명
    if (!cap && $.App.db.teams.filter((x) => x.league === 'LCK').reduce((s: number, x) => s + x.players.filter((y: Player) => y !== p && imp(y)).length, 0) >= 3) return false;   // 리그 전체 3명까지
    if ((p.ovr || 0) < 80) return false;
    // 비교 대상: 그 포지션 지금 선수, 비어 있으면 FA 시장의 가장 나은 한국 선수 (스토브 초반 빈자리에 용병이 몰리지 않게)
    const cur = this.bestOvr(t, p.role, p) || Math.max(0, ...(($.App.db.free || {}).players || []).filter((x) => x.role === p.role && x.nation === 'South Korea').map((x) => x.ovr || 0));
    if ((p.ovr || 0) < cur + 8) return false;
    return this.rnd(p.id, t.id, 'imp' + k) < .12;
  },
  // 이 팀과 이야기할 수 있나 (거절 · 용병) + 감당되나
  can(t: Team, p: Player, salary: number, today: string) { return !(typeof $.Persona !== 'undefined' && $.Persona.refuses(p, t, today)) && this.importOk(t, p) && this.affords(t, p, salary); },

  // ---------- 계약 쓰기 (Squad.apply는 나중에 한 번) ----------
  writeBase(p: Player, t: Team, c: ContractInfo) { $.Contract.put(p.id, { ...c, team: t.id }, ($.Player.find(p.id) || {}).t === t ? 'renew' : 'sign'); $.Contract.moveTo(p.id, t.id); (this._in[t.id] ||= []).push(p); },
  // 오늘 계약했지만 아직 명단(t.players)에 안 들어간 선수: 명단은 하루 처리가 끝나고 한 번에 다시 짠다 (저장하지 않음)
  _in: {} as Record<string, Player[]>,
  // FA 결정일: 이 팀 제안이 아직 유효한가. 제안한 뒤 그 자리가 찼으면 지금 주전보다 확실히 나을 때만
  //   (예전에는 5명인 팀이면 무조건 유효해서, 주전과 다시 계약한 뒤에도 고민하던 다른 선수가 그대로 들어왔다 — 베타 제보: 한화 Career 재계약 뒤 Kael 입단)
  open(t: Team, p: Player, o: Dict) {
    const L = [...new Set([...t.players, ...(this._in[t.id] || [])])], same = L.filter((y) => y.role === p.role && y !== p);
    if (!same.length) return true;
    if (same.length >= 2 || L.length >= 10) return false;
    const top = Math.max(...same.map((y) => y.ovr || 0));
    return top < (p.ovr || 0) - 3 || (L.length < 6 && !!o.cur && top <= o.cur);   // cur: 제안할 때 그 자리 주전 OVR (0이면 빈자리였다)
  },
  freeBase(p: Player) { $.Contract.moveTo(p.id, 'free'); delete $.Contract.st().contracts[p.id]; },
  deal(p: Player, t: Team, gen: number = 1, mode: string = 'fa') { return $.Deal.offer(p, t, gen, mode); },

  // ---------- 만료일: 재계약 or FA ----------
  expireBase(today: string) {
    let changed = false;
    this.ai().forEach((t: Team) => {
      // 코치: 대부분 1년 연장, 일부(헤드 코치 제외 · 3명 이상일 때)는 FA 코치 시장으로
      const goFA: any[] = [];
      (t.staff || []).forEach((p: Player, i: number) => { const c = $.Contract.of(p, t); if (!c.end || $.Contract.due(c.end) >= today) return;
        if (i > 0 && t.staff.length - goFA.length >= 3 && typeof $.StaffC !== 'undefined' && this.rnd(p.id, c.end, 'cfa') < .35) { goFA.push(p); return; }
        const end = $.Contract.addYears(c.end, 1); $.Contract.put(p.id, { ...c, end }, 'auto'); p.contractEnd = end; });
      goFA.forEach((p: any) => { delete $.Contract.st().contracts[p.id]; $.StaffC.move(p, t.id, null); this.post(`[FA] ${p.name} 코치, ${$.Sim.josa(t.short, '과', '와')} 계약 만료`, `${t.name}의 ${p.name} 코치가 재계약하지 않고 FA 코치 시장에 나왔습니다.`, null); });
      [...t.players, ...(t.cl || [])].forEach((p: Player) => {
        const c = $.Contract.of(p, t); if (!c.end || $.Contract.due(c.end) >= today) return;
        changed = true;
        // 1.1.0 공식 흐름 (js/stove.js): AI 구단은 실제 결과대로 재계약 · 결별
        const sv = typeof Stove !== 'undefined' ? Stove.verdict(p, t) : null;
        if (sv === 'stay') { $.Contract.put(p.id, { ...this.deal(p, t, 1, 'renew'), team: t.id }, 'renew'); return; }   // 그 자리 그대로 (2군은 2군)
        if (sv === 'leave') { this.free(p); if (p.level !== 'cl') $.Lapse.add(p, t); if ($.Contract.score(p, t) >= 65) this.post(`[FA] ${p.name}, ${$.Sim.josa(t.short, '과', '와')} 계약 만료 — FA 시장으로`, `${t.name}의 ${$.G.ROLE_KO[p.role] || ''} ${p.name}(${p.age || '-'}세)가 재계약하지 않고 FA 시장에 나왔습니다.`, p.id); return; }
        if (p.made) { $.Contract.put(p.id, { ...c, end: $.Contract.addYears(c.end, 1 + (this.rnd(p.id, 'm') > .5 ? 1 : 0)) }, 'auto', true); return; }
        const s = $.Contract.score(p, t), cl = p.level === 'cl', top = !cl && s >= this.best(t, p.role, p) - 3, P0 = $.Persona.of(p);
        const stay = (cur: ContractInfo) => $.Deal.rate(p, t, { ...cur, promise: cur.promise || 'none' }, 'renew') >= 1;   // 선수: 이 조건이면 남는가 (재계약 입장 포함)
        // 선수 옵션: 지금 조건 그대로 남을 만하면 행사 · 구단 옵션: 주전급이고 감당되면 행사
        if (c.option === 'player' && P0.tag !== 'career' && stay(c)) { $.Contract.put(p.id, { ...c, end: $.Contract.addYears(c.end, 1), option: null }, 'option', true); return; }
        if (c.option === 'team' && top && P0.tag !== 'career' && this.affords(t, p, c.salary)) { $.Contract.put(p.id, { ...c, end: $.Contract.addYears(c.end, 1), option: null }, 'option', true); return; }
        // 구단: 붙잡고 싶은가 + 돈이 되는가 / 선수: 표준 제안에 남는가 / 1군이 막힌 2군 유망주는 대체로 기회를 찾아 떠난다
        const one = P0.tag === 'oneclub' && P0.club === t.id, offer = this.deal(p, t, one ? 1 : this.gen(t, p, 'r'), 'renew');
        const afford = cl || one || this.affords(t, p, offer.salary);
        const keep = afford && (one || (cl ? (p.ovr || 0) >= 70 || this.rnd(p.id, 'k') < .45 : top ? this.rnd(p.id, 'k') < .8 : this.rnd(p.id, 'k') < .35));
        const blocked = cl && (p.ovr || 0) >= 76 && t.players.some((x: Player) => x.role === p.role && !x.sub && (x.ovr || 0) - (p.ovr || 0) >= 8);
        const ok = (one || stay(offer)) && P0.tag !== 'career' && !(blocked && this.rnd(p.id, c.end, 'blk') < .75 + P0.w.play * .2);
        if (!afford && !cl && s >= 75) p._capOut = t.id;
        if (keep && ok) {
          this.write(p, t, offer);
          if (s >= 75) this.post(`[오피셜] ${t.short}, ${$.Sim.josa(p.name, '과', '와')} 재계약`, `${$.Sim.josa(t.name, '이', '가')} ${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '과', '와')} 재계약했습니다. 계약은 ${$.Contract.label(offer)}까지입니다.`, p.id);
        } else {
          this.free(p); if (!cl) $.Lapse.add(p, t);
          if (blocked) this.post(`[FA] 유망주 ${p.name}, 1군 기회 찾아 FA 시장으로`, `${t.name} 2군의 ${$.G.ROLE_KO[p.role] || ''} ${p.name}(${p.age || '-'}세 · OVR ${p.ovr})이 1군 자리를 찾아 FA 시장에 나왔습니다.`, p.id);
          else if (s >= 65 || (cl && (p.ovr || 0) >= 74)) this.post(`[FA] ${p.name}, ${$.Sim.josa(t.short, '과', '와')} 계약 만료 — FA 시장으로`, `${t.name}의 ${$.G.ROLE_KO[p.role] || ''} ${p.name}(${p.age || '-'}세)가 ${p._capOut === t.id ? '구단 재정 사정으로' : keep ? '조건이 맞지 않아' : '재계약하지 않고'} FA 시장에 나왔습니다.`, p.id);
        }
      });
    });
    if (changed) $.Squad.apply();
  },

  // ---------- FA 제안 ----------
  // 제안 넣기: 이 팀의 표준 제안을 FA 제안 목록에 (며칠 유효)
  bidAdd(p: Player, t: Team, today: string, k: string = 'm') {
    const o: Dict = { ...this.deal(p, t, this.gen(t, p, k)), team: t.id, until: $.Store.addDays(today, 2 + Math.floor(this.rnd(p.id, 'u') * 3)), cur: this.bestOvr(t, p.role) };
    (this.fa()[p.id] ||= []).push(o); this.deadline(p, today); this.buzz(p, t, today);
  },
  // 스토브: 주전보다 확실히 나은 FA가 감당되면 제안 (육성형은 21세 이하 유망주를 더 반긴다). 한 포지션 2명까지
  upgrade(t: Team, sty: string, today: string) {
    if (this.rnd(t.id, today, 'upg') > (sty === 'contend' ? .35 : .25)) return false;
    const F = this.fa(), free = $.App.db.free!.players;
    for (const role of $.G.ROLES) {
      if (t.players.filter((x: Player) => x.role === role).length >= 2 || (typeof Stove !== 'undefined' && Stove.incoming(t, role, today))) continue;
      const st = t.players.filter((x: Player) => x.role === role).sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0]; if (!st) continue;
      const c: Player | undefined = $.Persona.hold(() => free.filter((p) => p.role === role && (p.ovr || 0) >= (st.ovr || 0) + ((st.ovr || 0) >= 85 ? 9 : sty === 'develop' && (p.age || 30) <= 21 ? 2 : 4) && !this.resting(p.id, today) && !(F[p.id] || []).some((o: ContractInfo) => o.team === t.id)
        && $.Persona.rank(t) != null && !$.Persona.refuses(p, t, today) && this.importOk(t, p) && this.affords(t, p, $.Deal.ask(p, t)))   // can과 같은 판정 (요구 연봉은 마지막에만 계산)
        .sort((a, b) => (b.ovr || 0) + $.Persona.likes(b, t) * 6 - (a.ovr || 0) - $.Persona.likes(a, t) * 6)[0]);
      if (!c) continue;
      this.bidAdd(c, t, today);
      return true;
    }
    return false;
  },
  // 우승 도전 팀: FA에 쓸 만한 선수가 없으면 다른 AI 팀의 바이아웃 조항 선수를 바이아웃 금액에 데려온다 (선수 동의 = 계약 엔진)
  poachBase(t: Team, g: any, today: string) {
    if (this.rnd(t.id, today, 'poach') > .3) return false;
    const my = $.App.state.teamId, M = $.Contract.st(), bal = typeof $.Fin !== 'undefined' ? $.Fin.bal(t) : 50;
    const cands = $.App.db.teams.filter((x) => x.id !== t.id && x.id !== my && (x.league === t.league || ['LCK', 'LPL'].includes(t.league)))
      .flatMap((x) => [...x.players, ...(x.cl || [])].filter((p: Player) => p.role === g.role && !p.free && !(M.contracts[p.id] && M.contracts[p.id].signed > $.Store.addDays(today, -90))).map((p: Player) => ({ p, x, s: $.Contract.score(p, t), c: $.Contract.of(p, x) })))
      .filter(({ p, s, c }) => !(typeof Stove !== 'undefined' && Stove.locked(p)) && c.buyout && !c.core && c.buyout <= bal * .6 && s > g.cur + 6 && this.importOk(t, p, 'po'))
      .map((x) => ({ ...x, o: this.deal(x.p, t, 1.08) })).filter((x) => this.affords(t, x.p, x.o.salary) && $.Deal.ok(x.p, t, x.o) && $.Deal.rate(x.p, t, x.o) >= $.Deal.rate(x.p, x.x, { ...x.c, promise: x.c.promise || 'none' }, 'renew'))   // 지금 팀보다 나은 조건이어야 응한다
      .sort((a, b) => b.s - a.s);
    const c = cands[0]; if (!c) return false;
    const fee = c.c.buyout;
    if (typeof $.Fin !== 'undefined') { $.Fin.add(t, 'transfer', -fee!); $.Fin.add(c.x, 'transfer', fee); }
    this.write(c.p, t, c.o);
    this.post(`[오피셜] ${c.p.name}, 바이아웃으로 ${c.x.short} → ${t.short}`, `${$.Sim.josa(t.name, '이', '가')} ${c.x.name}의 ${$.G.ROLE_KO[g.role]} ${c.p.name}의 바이아웃 ${$.Player.money(fee!)} 원을 지급하고 영입했습니다. ${t.short}의 ${$.G.ROLE_KO[g.role]} 공백을 메우기 위한 선택입니다.`, c.p.id);
    return true;
  },
  shopBase(today: string) {
    const stove = this.stove(today), free = $.App.db.free!.players, F = this.fa();
    let changed = false; this._in = {};
    this.ai().forEach((t: Team) => {
      const n = (r: string) => t.players.filter((x: Player) => x.role === r).length, bids = new Set(Object.entries(F).filter(([pid, os]: any) => os.some((o: ContractInfo) => o.team === t.id && (!o.until || o.until >= today)) && !$.Neg.held($.Contract.st().neg[pid])).map(([pid]) => $.Player.find(pid)?.p.role)), asked = (r: string) => bids.has(r);   /* 기한이 지난 제안 · 우리와 합의해 사인 대기 중인 선수에게 넣은 제안은 치지 않는다 (예전에는 그 제안이 계속 남아 AI가 빈자리를 영영 안 채웠다 — 베타 제보: 개막까지 GEN 2명) */
      const sty = $.Persona.hold(() => this.style(t)), lv = this.level(t), slack = ({ contend: 5, stable: 7, develop: 10, austerity: 12 } as Dict)[sty];
      const gaps = $.G.ROLES.filter((r) => n(r) < 2 && !asked(r) && !(typeof Stove !== 'undefined' && Stove.incoming(t, r, today))).map((role) => ({ role, cur: this.best(t, role) })).map((g) => ({ ...g, weak: g.cur > 0 && g.cur < lv - slack })).sort((a, b) => a.cur - b.cur);
      if (stove && this.upgrade(t, sty, today)) { changed = true; return; }
      const VS = ($.Contract.st().vac ||= {}); $.G.ROLES.forEach((r) => { if (n(r)) delete VS[t.id + ':' + r]; });   // 빈자리가 난 날: 채워지면 지운다 (예전에는 몇 해 전 날짜가 남아, 다음 스토브리그에 자리가 비자마자 '오래 빈 자리'로 보고 급히 아무나 채웠다)
      const g = gaps[0]; if (!g) return;
      const empty = !g.cur, vk = t.id + ':' + g.role; if (empty) VS[vk] ||= today;
      const stale = empty && $.Fmt.daysBetween(VS[vk], today) >= (stove ? 28 : 14);
      if (!empty && !(g.weak && stove && t.players.length < 7 && this.rnd(t.id, today, 'shopw') < (sty === 'contend' ? .8 : sty === 'stable' ? .5 : .25)) && (t.players.length >= 6 || this.rnd(t.id, today, 'shop') > (stove ? .35 : .08))) return;
      if (!stove && !empty) return;
      const room = $.Club.wageRoom(t) + (empty ? 3 : 0) + ($.App.state.econV2 ? $.Club.budget(t) * .08 : 0);   // 1.1.0 새 커리어: AI 영입 여유 (예산 8%)
      const cands: { p: Player; s: number; ask: number }[] = $.Persona.hold(() => free.filter((p) => p.role === g.role && !this.resting(p.id, today) && !(F[p.id] || []).some((o: ContractInfo) => o.team === t.id)).map((p) => ({ p, s: $.Contract.score(p, t), ask: 0 }))
        .filter((x) => { $.Persona.rank(t); const min = g.cur + (g.cur >= 80 ? 9 : 4); if (!(x.s + 15 > min)) return false; if ($.Persona.likes(x.p, t)) x.s += 15; if (!(x.s > min)) return false; x.ask = $.Deal.ask(x.p, t); return true; })   // 점수가 모자란 후보는 성향 · 요구 연봉을 계산하지 않는다 (rank: 하루짜리 전력 캐시는 늘 같은 때 채운다)
        .filter(({ p, s, ask }) => (s < 85 || (t.rep || 2) >= 3 || $.Persona.likes(p, t)) && ask <= room && this.importOk(t, p) && this.affords(t, p, ask))
        .sort(this.order(sty, t)));
      const st = this.stoveOf(today);
      const late = !st || $.Fmt.daysBetween(st.start, today) >= ({ contend: 21, stable: 10, develop: 4, austerity: 6 } as Dict)[sty];
      const bestFa = Math.max(0, ...cands.filter((x) => !$.Persona.refuses(x.p, t, today)).map((x) => x.p.ovr || 0));
      if (stove && (empty || g.weak) && sty === 'contend' && (!bestFa || bestFa < this.bestBuyout(t, g.role) - 5) && this.poach(t, g, today)) { changed = true; return; }   // FA가 없거나 확실히 처지면 바이아웃 선수
      const pick = stale || (empty && late && (t.cl || []).some((p: Player) => p.role === g.role)) ? null : cands.find((x) => !$.Persona.refuses(x.p, t, today));
      // 우승 도전 팀: 시장에 나온 잉여 선수(이적료)가 FA 후보보다 확실히 나으면 그쪽을 산다 (0.3.26)
      if (stove && sty === 'contend' && (empty || g.weak) && typeof $.Surplus !== 'undefined' && $.Surplus.buyFor(t, g.role, ((pick && pick.p.ovr) || 0) + 4, today)) { changed = true; return; }
      if (pick) { this.bidAdd(pick.p, t, today); return; }
      if (empty) {
        const fits = (p: Player) => !Res.capOn($.App.state) || Res.room(t, p, $.G.ROLES);
        const up = (t.cl || []).filter((p: Player) => p.role === g.role).sort((a: Player, b: Player) => ((fits(b) as any) - (fits(a) as any)) || (b.ca || 0) - (a.ca || 0))[0];
        if (up) { $.Contract.moveTo(up.id, t.id); changed = true; this.post(`${t.short}, 2군 ${up.name} 1군 콜업`, `${$.Sim.josa(t.name, '이', '가')} 비어 있던 ${$.G.ROLE_KO[g.role]} 자리에 2군 ${$.Sim.josa(up.name, '을', '를')} 올렸습니다.`, up.id); }
        else if (!stove || stale || (st && $.Fmt.daysBetween(st.start, today) >= 14)) {
          // 2군도 없으면 그 포지션 FA 중 감당되는 가장 나은 선수와 바로 계약 (주전 없이 공식전에 나가지 않게 — 이때는 용병 비선호를 따지지 않는다)
          const pool = free.filter((p) => p.role === g.role && !$.Neg.held($.Contract.st().neg[p.id])), fit = pool.filter((p) => this.affords(t, p, $.Deal.ask(p, t)));
          const loc = (x: any) => (t.league === 'LCK' && x.nation && x.nation !== 'South Korea') || !fits(x) ? 1 : 0;   // LCK는 한국 선수 먼저
          const kor = pool.filter((x) => !loc(x)), fitK = fit.filter((x) => !loc(x));   // 한국 선수가 있으면 감당되는 한국 선수 → 가장 싼 한국 선수 → 그다음 용병
          const fb = fitK.length ? fitK.sort((a, b) => $.Contract.score(b, t) - $.Contract.score(a, t))[0] : kor.length ? kor.sort((a, b) => $.Deal.ask(a, t) - $.Deal.ask(b, t))[0] : (fit.length ? fit.sort((a, b) => $.Contract.score(b, t) - $.Contract.score(a, t)) : pool.sort((a, b) => $.Deal.ask(a, t) - $.Deal.ask(b, t)))[0];
          if (fb) { this.write(fb, t, this.deal(fb, t)); changed = true; this.post(`[오피셜] ${fb.name}, ${t.short} 입단`, `${$.Sim.josa(t.name, '이', '가')} 비어 있던 ${$.G.ROLE_KO[g.role]} 자리에 FA ${$.Sim.josa(fb.name, '을', '를')} 영입했습니다.`, fb.id); }
        }
      }
    });
    if (stove && this.oneYear(today)) changed = true;
    if (this.decide(today)) changed = true;
    if (changed) $.Squad.apply();
  },
  // 판타지: 은퇴 · 입대에서 돌아온 선수(life.back)는 스토브리그가 아니어도 데려간다. 주전보다 나은 팀만, 팀마다 하루 한 명 · 하루 모두 8명까지 (며칠에 걸쳐 흩어지게)
  //   OVR은 강화분을 뺀 값으로 견주고, 밀려난 주전의 강화 단계를 새 주전이 이어받는다 (안 그러면 강화된 옛 주전에 밀려 벤치에 앉는다)
  returnees(today: string) {
    const back = $.App.state.life.back as Dict | undefined, FZ = $.App.state.fantasy as Dict | undefined; if (!back || !FZ || this.stove(today)) return false;
    const ai: Dict = (FZ.ai ||= {}), raw = (p: Player): number => p._fzUp != null && p.ovr === p._fzOvr ? p._fzBase : p.ovr || 0, used = new Set<string>(), F = this.fa(), teams = this.ai() as Team[];
    const open = $.App.db.free!.players.filter((p) => back[p.id]), ids = new Set(open.map((p) => p.id)); Object.keys(back).forEach((id) => { if (!ids.has(id)) delete back[id]; });
    open.sort((a, b) => raw(b) - raw(a)).forEach((p) => {
      if (used.size >= 8) return;
      const L = teams.filter((t) => !used.has(t.id) && t.players.length < 12).map((t) => ({ t, same: t.players.filter((x: Player) => x.role === p.role).sort((a, b) => raw(b) - raw(a)) }))
        .filter((x) => raw(p) >= (x.same[0] ? raw(x.same[0]) : 0) + 2 && !$.Persona.refuses(p, x.t, today) && this.importOk(x.t, p, 'back')).map((x) => {
          const ask = $.Deal.ask(p, x.t), room = $.Club.wageRoom(x.t) + $.Club.budget(x.t) * .1, k = [1, .85, .7, .55].find((r) => ask * r <= room && this.affords(x.t, p, ask * r)); return { ...x, pay: k ? $.Contract.r1(ask * k) : 0 };
        }).filter((x) => x.pay > 0).sort((a, b) => b.pay + (b.t.rep || 2) * 1.5 + $.Persona.likes(p, b.t) * 3 - a.pay - (a.t.rep || 2) * 1.5 - $.Persona.likes(p, a.t) * 3);
      const x = L[0]; if (!x) return;
      const d = this.deal(p, x.t), old = x.same[0], out = x.same.length >= 2 ? x.same[x.same.length - 1]! : null; used.add(x.t.id); delete F[p.id]; delete back[p.id];
      if (out) { this.free(out); back[out.id] = 1; }   // 밀려난 후보도 더 약한 팀이 데려갈 수 있다
      if (old) ai[p.id] = Math.max(ai[p.id] || 0, ai[old.id] || 0);
      this.write(p, x.t, { ...d, salary: x.pay });
      this.post(`[오피셜] ${p.name}, ${x.t.short} 입단`, `현역으로 돌아온 ${$.Sim.josa(p.name, '이', '가')} ${$.Sim.josa(x.t.name, '과', '와')} 계약했습니다.`, p.id);
    });
    if (used.size) $.Squad.apply();
    return used.size > 0;
  },
  // 스토브 마지막 주: 요구액을 맞춰 줄 팀이 없어 남은 최고 선수(OVR 88+)는 몸값을 낮춰 1년만 계약한다 (예전에는 OVR 95+ 선수가 몇 해씩 무소속으로 남았다)
  oneYear(today: string) {
    const st = this.stoveOf(today), left = st ? $.Fmt.daysBetween(today, st.end) : 99; if (left > 6) return false;
    const F = this.fa(), NG = $.Contract.st().neg, used = new Set<string>();
    const open = $.App.db.free!.players.filter((p) => p.role !== 'COACH' && !this.resting(p.id, today) && (left <= 1 || !(F[p.id] || []).length) && !(NG[p.id] && !NG[p.id].done && !NG[p.id].lapsed)).sort((a, b) => (b.ovr || 0) - (a.ovr || 0));
    // 이 팀이 줄 수 있는 연봉 (요구액의 55%까지 깎아서라도). 못 데려오면 0
    const pay = (t: Team, p: Player) => {
      if (used.has(t.id) || used.has(p.id) || t.players.length >= 12 || $.Persona.refuses(p, t, today) || !this.importOk(t, p, 'one')) return 0;
      const ask = $.Deal.ask(p, t), room = $.Club.wageRoom(t) + $.Club.budget(t) * .1, k = [1, .85, .7, .55].find((x) => ask * x <= room && this.affords(t, p, ask * x));
      return k ? $.Contract.r1(ask * k) : 0;
    };
    const sign = (t: Team, p: Player, salary: number) => {
      used.add(t.id).add(p.id); const d = this.deal(p, t), same = t.players.filter((y: Player) => y.role === p.role).sort((a: Player, b: Player) => (a.ovr || 0) - (b.ovr || 0));
      if (same.length >= 2) { this.free(same[0]!); this.post(`[오피셜] ${t.short}, ${$.Sim.josa(same[0]!.name, '과', '와')} 계약 해지`, `${$.Sim.josa(t.name, '이', '가')} ${$.G.ROLE_KO[p.role]} 보강을 앞두고 ${$.Sim.josa(same[0]!.name, '과', '와')} 상호 합의로 계약을 해지했습니다.`, same[0]!.id); }   // 후보까지 두 명이면 한 자리를 비운다
      delete F[p.id];
      this.write(p, t, { ...d, salary, years: 1, end: $.Contract.addYears($.Contract.seasonEnd(t), 1), option: null });
      this.post(`[오피셜] ${p.name}, ${t.short} 1년 계약`, `스토브리그 막바지까지 팀을 찾던 ${$.Sim.josa(p.name, '이', '가')} 몸값을 낮추고 ${$.Sim.josa(t.name, '과', '와')} 1년 계약을 맺었습니다. 다음 시즌 뒤 다시 시장의 평가를 받습니다.`, p.id);
    };
    open.filter((p) => (p.ovr || 0) >= 88).forEach((p) => {
      const L = (this.ai() as Team[]).filter((t) => this.need(t, p)).map((t) => ({ t, v: pay(t, p) })).filter((x) => x.v > 0).sort((a, b) => b.v + (b.t.rep || 2) * 1.5 + $.Persona.likes(p, b.t) * 3 - a.v - (a.t.rep || 2) * 1.5 - $.Persona.likes(p, a.t) * 3);
      if (L[0]) sign(L[0].t, p, L[0].v);
    });
    // 팀 전력에 비해 한 자리만 크게 처지는 팀(2군에서 올린 선수뿐인 자리 등)은 남은 FA 중 가장 나은 선수로 메운다
    (this.ai() as Team[]).forEach((t) => {
      const V = $.G.ROLES.map((role) => ({ role, v: this.bestOvr(t, role) as number })).filter((x) => x.v > 0).sort((a, b) => a.v - b.v), w = V[0]; if (!w || used.has(t.id) || w.v >= V.reduce((s, x) => s + x.v, 0) / V.length - 10) return;
      const p = open.find((x) => x.role === w.role && (x.ovr || 0) >= w.v + 6 && pay(t, x) > 0); if (p) sign(t, p, pay(t, p));
    });
    return used.size > 0;
  },
  // ---------- FA의 선택: 결정일에 받은 제안 중 rate가 가장 높은 곳 ----------
  //   rate 0.9 미만은 받아들이지 않는다. FA로 오래 남을수록 눈높이가 내려간다 (2주 뒤부터 일주일에 0.02, 최저 0.7)
  floor(p: Player, today: string) { const L = $.Lapse.of(p.id), since = L ? L.date : today, wk = Math.max(0, $.Fmt.daysBetween(since, today) - 14) / 7; return Math.max(.7, .9 - wk * .02); },
  decide(today: string) {
    const F = this.fa(), NG = $.Contract.st().neg, D = this.dls(); let changed = false;
    const ids = new Set([...Object.keys(F), ...Object.keys(NG).filter((k) => NG[k].pending), ...Object.keys(D)]);
    [...ids].forEach((pid) => {
      const offers = F[pid] || [], hit = $.Player.find(pid), S = NG[pid], mine = S && S.pending && S.bid;
      if (!hit || !hit.p.free) { delete F[pid]; delete D[pid]; if (S && S.pending) { S.pending = false; S.done = true; S.lost = true; } return; }
      if (!offers.length && !mine) { delete D[pid]; return; }
      if ($.Neg.held(S)) { delete F[pid]; delete D[pid]; return; }   // 우리와 합의해 사인 대기: 다른 팀 제안은 접는다
      const dl = this.deadline(hit.p, today);
      if (mine) this.nudge(hit.p, S, dl, today);
      if (dl >= today) { this.raise(hit.p, today); this.eve(hit.p, dl, today); return; }   // 결정일 당일까지는 기다린다 (그날 우리가 조건을 올리거나 합의할 수 있게). 예전에는 결정일이 시작되자마자 정해져 당일에 가 보면 이미 다른 팀과 계약해 있었다 — 베타 제보
      if ($.Lapse.waits(hit.p) && $.Lapse.of(pid).team === $.App.state.teamId) return;   // 만료 열흘: 원 소속팀(우리) 제안을 기다린다
      const p = hit.p, fl = this.floor(p, today);
      const ok = $.Persona.hold(() => this.ranked(p).filter(({ o, u }: any) => { if (o.mine) return u >= fl; const t = $.App.db.teams.find((y) => y.id === o.team); return t && u >= fl && (!Res.capOn($.App.state) || Res.room(t, p, $.G.ROLES)) && this.open(t, p, o) && !$.Persona.refuses(p, t, today); }));   // 그 자리 선수보다 확실히 나은 보강이면 로스터가 6명 이상이어도 유효 (0.3.26: 2군에서 올린 선수가 있다고 한화의 Kiin 제안이 계속 무효가 됐다)
      const o = ok.length ? ok[0].o : null, n = ok.length;
      delete F[pid]; delete D[pid];
      if (mine) {
        S.pending = false;
        if (o && o.mine) {
          S.done = true; S.deal = S.bid; S.hold = $.Store.addDays(today, $.Neg.HOLD);
          S.log.push({ who: 'agent', text: `선수가 ${n > 1 ? `${n}개 팀 제안을 놓고 고민한 끝에 ` : ''}${$.Sim.josa($.Roster.team().short, '을', '를')} 택했습니다. 서류를 준비하겠습니다.\n\n(${S.hold.replace(/-/g, '.')}까지 계약서에 사인해 주세요)` });
          $.Inbox.push({ from: { name: `${$.Neg.agent(p).name} (${p.name} 에이전트)`, role: 'agent' }, subject: `${p.name}, 우리 팀을 택했다`, priority: 'todo', ctx: { pid, player: p.name },
            body: `${p.name} 측에서 연락이 왔습니다. ${n > 1 ? `${n}개 팀의 제안을 비교한 끝에 ` : ''}${$.Sim.josa($.Roster.team().short, '을', '를')} 택했다고 합니다.\n\n${$.Neg.offerText(S.deal)}\n\n${S.hold.replace(/-/g, '.')}까지 계약서에 사인하지 않으면 합의는 무효가 됩니다.`,
            choices: [{ label: '계약서에 사인', act: 'negSign', reply: '계약서에 사인했습니다.' }, { label: '나중에', act: 'none', reply: '협상 창에서 사인할 수 있습니다.' }] });
          return;
        }
        S.done = true; S.lost = true;
        const wt = o && $.App.db.teams.find((x) => x.id === o.team);
        const msg = wt ? `선수는 ${$.Sim.josa(wt.short, '을', '를')} 택했습니다. ${this.why(p, wt, S.bid, o)}` : '선수가 이번에는 어느 팀과도 계약하지 않기로 했습니다.';
        S.log.push({ who: 'agent', text: `죄송합니다. ${msg}` });
        $.Inbox.push({ from: { name: `${$.Neg.agent(p).name} (${p.name} 에이전트)`, role: 'agent' }, subject: `${p.name}, 다른 팀을 택했다`, priority: 'normal', ctx: { pid }, body: `${p.name} 측에서 연락이 왔습니다. 좋은 제안 감사하지만, ${msg}${n > 1 ? `\n\n${n}개 팀이 경쟁했습니다.` : ''}` });
        S._told = true;
      }
      if (!o) return;
      const best = $.App.db.teams.find((x) => x.id === o.team), stove = this.stove(today);
      const weak = ok.every(({ o: x }: { o: { team: string } }) => (($.App.db.teams.find((y) => y.id === x.team) || {}).rep || 2) <= 2);   // 1순위만 약팀이고 강팀 제안도 있었는데 1년을 쉬던 것 (18개 팀 제안을 받고도)
      if ((p.ovr || 0) >= 80 && weak && (p.age || 25) >= 23 && $.Persona.of(p).w.play < .6 && this.rnd(pid, today, 'rest') < .2) {   // 높은 OVR 선수에게 약팀 제안만 왔다면 휴식을 택하기도 한다
        const nx = $.Schedule.events.find((e) => e.kind === 'stove' && e.start > today), until = stove ? (nx ? nx.start : $.Store.addDays(today, 300)) : $.Store.addDays(today, 90);
        ($.Contract.st().rest ||= {})[pid] = until;
        this.post(`[FA] ${p.name}, 휴식 선언`, this.say('rest' + pid, [
          `FA ${$.Sim.josa(p.name, '이', '가')} ${ok.length}개 팀의 제안을 받았지만 원하는 조건이 아니라며 휴식하기로 했습니다.`,
          `${ok.length}개 팀이 손을 내밀었지만 ${p.name}의 마음을 움직이지는 못했습니다. 잠시 쉬면서 다음을 준비합니다.`,
          `${$.Sim.josa(p.name, '이', '가')} ${ok.length}개 팀과의 협상을 모두 정리하고 쉬어 가기로 했습니다. "서두르지 않겠다"는 뜻을 전했습니다.`,
        ]) + (stove && nx ? ' 다음 스토브리그까지 다른 구단의 제안을 받지 않을 전망입니다.' : ` ${$.Fmt.dayLabel(until)}까지 다른 구단의 제안을 받지 않을 전망입니다.`), pid);
        return;
      }
      const t = best, { team, until, mine: _m, cur: _c, ...deal } = o; void team; void until; void _m; void _c;
      this.write(p, t, deal.salary ? deal : this.deal(p, t)); changed = true;
      const back = p._o && p._o.team === t!.id;
      this.post(back ? `[오피셜] ${p.name}, ${t!.short} 잔류` : `[오피셜] ${p.name}, ${t!.short} 입단`,
        (back ? `FA ${$.Sim.josa(p.name, '이', '가')} 원 소속팀 ${$.Sim.josa(t!.name, '과', '와')} 다시 계약했습니다.` : `FA ${$.Sim.josa(p.name, '이', '가')} ${$.Sim.josa(t!.name, '과', '와')} 계약했습니다.` + (n > 1 ? '' : this.joinLine(p, t!))) + (n > 1 ? ` ${n}개 팀이 경쟁한 끝에 ${$.Sim.josa(t!.short, '을', '를')} 택했습니다.` : ''), p.id);
      const neg = $.Contract.st().neg[pid], talking = !!(neg && !neg.signed && neg.mode === 'fa' && $.Fmt.daysBetween(neg.date, today) <= 14);
      const from = p._o && p._o.team ? $.App.db.teams.find((x) => x.id === p._o!.team) : null, myT = $.Roster.team();
      const shortl = $.Player.shortlist().includes(pid), rival = [t!.id, from && from.id].some((id) => id && $.Rivalry.isRival(id)), local = myT && [t, from].some((x) => x && x.league === myT.league && x.id !== myT.id);
      if (!$.App.state.unemployed && !(neg && neg._told) && (talking || shortl || rival || local))
        $.Inbox.push({ from: { name: '스카우트 팀', role: 'coach' }, subject: `${p.name}, ${$.Sim.josa(t!.short, '과', '와')} 계약${rival ? ' (라이벌)' : ''}`, priority: talking ? 'todo' : 'normal', link: 'portal-news', ctx: { pid },
          body: `${talking ? (neg.deal ? '합의했지만 사인하지 않았던 ' : '협상 중이던 ') : shortl ? '관심 목록에 있던 ' : rival ? '라이벌 구단 관련 소식입니다. ' : ''}${$.Sim.josa(p.name, '이', '가')} ${$.Sim.josa(t!.name, '과', '와')} 계약했습니다.` });
      if (neg) { neg.done = true; neg.lapsed = true; }
    });
    return changed;
  },

  // ---------- AI 입찰 경쟁 (0.3.26) ----------
  //   결정일 전에 자기 제안이 1순위가 아니고 그 자리가 급하면(빈자리 · 확실한 보강) 제안을 올린다: 하루 한 번 +8%, 최대 2번
  //   상한 = 이 팀에서의 요구액 × 구단 성향 · 재정 (우승 도전 · 재정 5가 가장 높다). 감당되는 연봉 안에서만
  //   예전에는 처음 금액을 끝까지 고수해, 돈 많은 팀이 경쟁에서 밀리고 남은 선수(Morgan · Soboro급)로 빈자리를 채웠다 (베타 제보)
  CAP: { contend: 1.3, stable: 1.18, develop: 1.08, austerity: 1.04 },
  need(t: Team, p: Player) { const cur = this.bestOvr(t, p.role, p); return !cur || cur < (p.ovr || 0) - 3; },
  raise(p: Player, today: string) {
    const L = this.fa()[p.id] || []; if (L.length + (this.offersFor(p).some((o: ContractInfo) => o.mine) ? 1 : 0) < 2) return;
    const R = this.ranked(p), top = R[0]; if (!top) return;
    L.forEach((o: ContractInfo) => {
      if (o === top.o || (o.raised || 0) >= 2 || o.lastRaise === today) return;
      const t = $.App.db.teams.find((x) => x.id === o.team); if (!t || !this.need(t, p)) return;
      const cap = $.Deal.ask(p, t) * (this.CAP[this.style(t)] || 1.1) * (1 + Math.max(0, (t.fin || 2) - 3) * .05), nx = $.Contract.r1(Math.min(cap, o.salary * 1.08));
      if (nx <= o.salary + .05 || !this.affords(t, p, nx)) return;
      o.salary = nx; o.raised = (o.raised || 0) + 1; o.lastRaise = today;
    });
  },
  // ---------- FA 경쟁 정보 ----------
  rivals(pid: string) { return (this.fa()[pid] || []).length; },
  buzz(p: Player, t: Team, today: string) {
    const L = this.offersFor(p), n = L.length; if (n !== 2 && n !== 4) return;
    if (!this.near(p, L, 82)) return;
    if (!$.Engine.once(`buzz:${p.id}:${n}:${($.Lapse.of(p.id) || {}).date || ''}`)) return;
    const names = L.map((o: ContractInfo) => ($.App.db.teams.find((x) => x.id === o.team) || {}).short).filter(Boolean);
    this.post(`[루머] FA ${p.name}, ${n}개 구단 영입 경쟁`, `FA 시장에 나온 ${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '을', '를')} 두고 ${names.join(' · ')} 등 ${n}개 구단이 영입 경쟁을 벌이고 있다는 소식입니다. ${p.name} 측은 제안을 모두 들어 본 뒤 ${$.Fmt.dayLabel(this.deadline(p, today))} 무렵 결정할 것으로 알려졌습니다.`, p.id);
  },
  near(p: Player, L: ContractInfo[], star: number) {
    const o = p.ovr || 0, my = $.Roster.team(); if (o >= star) return true; if (o < 75 || !my) return false;
    return L.some((x: ContractInfo) => x.mine || ($.App.db.teams.find((t) => t.id === x.team) || {}).league === my.league) || $.Player.shortlist().includes(p.id);
  },
  eve(p: Player, dl: string, today: string) {
    if (today !== dl) return;   /* 결정일 당일: 막판 저울질 소문 */
    const R = this.ranked(p); if (R.length < 2 || !this.near(p, R.map((x: any) => x.o), 85) || !$.Engine.once('eve:' + p.id + dl)) return;
    const a = $.App.db.teams.find((x) => x.id === R[0].o.team), b = $.App.db.teams.find((x) => x.id === R[1].o.team); if (!a || !b) return;
    this.post(`[루머] ${p.name}, ${a.short} · ${b.short} 막판 저울질`, this.say('dl' + p.id, [
      `FA ${$.Sim.josa(p.name, '이', '가')} 결정을 앞두고 있습니다. 업계에서는 ${$.Sim.josa(a.short, '과', '와')} ${$.Sim.josa(b.short, '이', '가')} 마지막까지 경쟁하고 있다고 전합니다. 이르면 내일 행선지가 정해질 전망입니다.`,
      `${p.name}의 선택지가 ${$.Sim.josa(a.short, '과', '와')} ${$.Sim.josa(b.short, '으로', '로')} 좁혀졌다는 소식입니다. 두 팀 모두 최종 조건을 전한 것으로 알려졌습니다.`,
      `${a.short}일까, ${b.short}일까. ${p.name} 측은 "아직 정해진 것은 없다"고 했지만 발표가 임박했다는 관측이 나옵니다.`,
      `${$.Sim.josa(p.name, '을', '를')} 두고 ${$.Sim.josa(a.short, '과', '와')} ${$.Sim.josa(b.short, '이', '가')} 막바지 협상을 벌이고 있습니다. 하루 이틀 안에 결론이 날 전망입니다.`,
    ]), p.id);
  },
  nudge(p: any, S: any, dl: any, today: any) {
    const R = this.ranked(p), top = R[0]; if (!top || top.o.mine) return;
    const t = $.App.db.teams.find((x) => x.id === top.o.team); if (!t || (S.warned ||= {})[t.id]) return;
    S.warned[t.id] = today;
    const money = this.pay(p, top.o) > this.pay(p, S.bid) * 1.03;
    S.patience = Math.min(S.max, (S.patience || 0) + 1);
    S.log.push({ who: 'agent', text: `${t.short} 쪽에서 ${money ? '더 높은 금액을' : '좋은 조건을'} 제시해 왔습니다. 지금으로선 선수 마음이 그쪽으로 조금 기울어 있습니다. ${$.Fmt.dayLabel(dl)}에 결정하니 조건을 다시 보시려면 그 전에 말씀해 주세요.` });
    $.Inbox.push({ from: { name: `${$.Neg.agent(p).name} (${p.name} 에이전트)`, role: 'agent' }, subject: `${p.name}: 다른 구단이 ${money ? '더 높은 금액을' : '좋은 조건을'} 제시`, priority: 'todo', ctx: { pid: p.id, player: p.name },
      body: `${t.short} 쪽에서 ${money ? '우리보다 높은 금액을' : '선수가 끌릴 만한 조건을'} 제시했습니다. 지금으로선 선수 마음이 그쪽으로 조금 기울어 있습니다.\n\n선수는 ${$.Fmt.dayLabel(dl)}에 결정합니다. 그 전에 조건을 올려 다시 제안할 수 있습니다.`,
      choices: [{ label: '협상 창 열기', act: 'negOpen', reply: '협상 창을 열었습니다.' }, { label: '지금 조건 유지', act: 'none', reply: '지금 조건으로 결정을 기다립니다.' }] });
  },
  dls() { return ($.Contract.st().fadl ||= {}); },
  deadline(p: Player, today: string = $.Clock.today()) {
    const D = this.dls(); if (D[p.id]) return D[p.id];
    const o = p.ovr || 0, r = this.rnd(p.id, today, 'dl'), stove = this.stove(today);
    let d = o >= 85 ? 7 + r * 7 : o >= 75 ? 4 + r * 4 : 2 + r * 2;
    if (!stove) d = Math.max(2, d / 2);
    return (D[p.id] = $.Store.addDays(today, Math.round(d)));
  },
  // 제안 하나의 연봉 (계약금은 연수로 나눠). 예전 세이브의 배수형 제안(mult)도 읽는다
  pay(p: any, o: any) { if (o.salary != null) return o.salary + (o.signing || 0) / (o.years || 1); const t = $.App.db.teams.find((x) => x.id === o.team); return t ? (o.mult || 1) * $.Contract.pay(p, $.Contract.score(p, t), t.league) : 0; },
  // 제안 하나의 매력 = 계약 엔진 rate (우리 제안 · AI 제안 같은 저울)
  // 최종: FA 결정 — 비전 제시에 끌린 만큼 우리 제안이 더 매력적 (옛 negotiate3 · 협상 모듈이 있으면)
  util(p: Player, o: ContractInfo, pay0: any) { return Market.utilBase(p, o, pay0) + (flags.neg && o.mine ? (($.Neg.Pitch.open(p) || {}).u || 0) * 1.5 : 0); },
  utilBase(p: Player, o: ContractInfo) {
    const t = $.App.db.teams.find((x) => x.id === o.team); if (!t) return -9;
    const sheet = o.salary != null ? o : { ...this.deal(p, t), salary: this.pay(p, o) };
    return $.Deal.rate(p, t, { ...sheet, promise: sheet.promise || 'none' }, 'fa');
  },
  offersFor(p: Player) {
    const S = $.Contract.st().neg[p.id], list = [...(this.fa()[p.id] || [])];
    if (S && S.pending && S.bid) { list.push({ ...S.bid, team: $.App.state.teamId, mine: true }); const pl = typeof Stove !== 'undefined' && Stove.on() && Stove.rival(p, list); if (pl) list.push(pl); }   // 1.1.0: 공식 행선지 팀도 겨룬다 (js/stove.js rival)
    return list;
  },
  ranked(p: Player) { return this.offersFor(p).map((o: ContractInfo) => ({ o, u: this.util(p, o) })).sort((a: any, b: any) => b.u - a.u); },
  // 우리가 요구액을 맞춘 제안: 경쟁이 없거나 압도적이면 바로, 아니면 결정일까지 비교
  bid(p: Player, o: any) {
    const ai = this.fa()[p.id] || [];
    if (!ai.length && (p.ovr || 0) < 80) return 'now';
    const me = this.util(p, { ...o, team: $.App.state.teamId, mine: true }), best = Math.max(-9, ...ai.map((x: any) => this.util(p, x)));
    if (ai.length && me - best >= .15) return 'now';
    this.deadline(p); return 'wait';
  },
  why(p: any, t: any, mineO: any, w: any) {
    const P = $.Persona.of(p);
    if ($.Persona.likes(p, t)) return P.favCoach.length && !P.fav.includes(t.id) ? '함께하고 싶은 코치가 있는 팀이라고 합니다.' : P.tag === 'oneclub' ? `${t.short}에서 커리어를 끝내고 싶다고 합니다.` : `${$.Sim.josa(t.short, '은', '는')} 선수에게 특별한 팀이라고 합니다.`;
    if (w && mineO && this.pay(p, w) > this.pay(p, mineO) * 1.04) return '연봉 조건이 더 좋았다고 합니다.';
    if ($.Persona.rank(t) < $.Persona.rank($.Roster.team())) return '우승 가능성을 가장 크게 봤다고 합니다.';
    return '팀 분위기와 조건을 두루 따져 봤다고 합니다.';
  },
  resting(pid: string, today: string = $.Clock.today()) { const u = ($.Contract.st().rest || {})[pid]; return !!u && today < u; },

  // ---------- 최종 (덮어쓰기를 편 것) ----------
  // 만료 처리: 만료된 AI 코치를 먼저 (옛 coachmkt) → 기본
  expire(today: string) { try { CoachMkt.expire(today); } catch (e: any) { console.warn('[cm]', e); } return Market.expireBase(today); },
  // AI 쇼핑: 스토브 공식 흐름 정리를 먼저 (옛 stove) → 기본
  shop(today: string) { if (Stove.day(today)) $.Squad.apply(); return Market.shopBase(today); },
  // AI 구단 방출 · 재계약 안 함: 떠난 기록 (옛 contract2) → 기본
  free(p: Player) { const h = teamOf(p.id); if (h) $.Persona.leave(p, h.t, $.Player.days(p) != null && $.Player.days(p)! > 1 ? 'released' : 'expired'); return Market.freeBase(p); },
  // AI 구단 영입 · 재계약: 다른 팀 선수면 떠난 기록 (옛 contract2) → 기본
  write(p: Player, t: Team, c: ContractInfo) { const h = teamOf(p.id); if (h && h.t.id !== t.id) $.Persona.leave(p, h.t, 'moved'); return Market.writeBase(p, t, c); },
  // 아카데미 빼 가기: 보호 선수는 드물게만 (원래 판정 위에 10%, 옛 prospect) — 그동안만 Contract.of가 보호 선수를 '핵심 플랜'으로 보이게
  poach(t: Team, g: any, today: string) {
    const of1 = $.Contract.of;
    $.Contract.of = function (p, x) { const c = of1.call(this, p, x); return c.protect && $.G.rand(p.id + today + t.id, 'mpt') > .1 ? { ...c, buyout: null, core: true } : c; };
    try { return Market.poachBase(t, g, today); } finally { $.Contract.of = of1; }
  },
};

// ---------- 2027 스토브리그 공식 흐름 (옛 stove.js) ----------
export const Stove: Dict = {
  D: null, P: null,
  END: '2027-03-31',
  load(d: any, clTeams: any) { this.D = d && d.result ? d : null; this.P = null; this.CLT = clTeams || []; },
  on() { return !!(this.D && $.App.state && $.App.state.stoveV2 && $.Clock.today() <= this.END); },
  my() { return $.App.state.unemployed ? null : $.App.state.teamId; },
  // 선수별 계획: { from, to(1군 팀 id | null 무소속 | 'out' 게임 밖), cl(2군으로), leave(떠난 날), join(들어간 날) }
  plans() {
    if (this.P) return this.P;
    const P: Dict = {}, first = new Set($.App.db.teams.map((t) => t.id)), clp: Dict = {};
    $.App.db.teams.forEach((t) => { if (t.clTeam) clp[t.clTeam.id] = t.id; });
    (this.CLT || []).forEach((c: any) => { if (c.parent) clp[c.id] = c.parent; });
    const norm = (id: string | null) => id == null ? [null, false] : first.has(id) ? [id, false] : clp[id] ? [clp[id], true] : ['out', false];
    const byP: Dict = {};
    (this.D.moves || []).filter((m: any) => m.status !== 'temp_sub').forEach((m: any) => (byP[m.id] ||= []).push(m));
    Object.entries(byP).forEach(([pid, L]) => {
      const R = this.D.result[pid]; if (!R || R.to === undefined) return;
      const [to, cl] = norm(R.to), [from] = norm(R.from), day = (s?: string) => s ? s.slice(0, 10) : null;
      const lv = L.find((m: any) => m.dir === 'leave'), jn = [...L].reverse().find((m: any) => m.dir === 'join');
      P[pid] = { from, to, cl, leave: day(lv && lv.date), join: to && to !== 'out' ? day(jn && jn.date) : null };
    });
    return (this.P = P);
  },
  // 느슨한 유도 (1.1.0 사용자 결정 2026-12-07): 계획마다 세이브별로 따를지 정한다 (약 80%). 따르지 않는 계획 · 상황이 안 맞아 깨진 계획은
  //   그 선수에 대해 아무 유도도 하지 않는다 (일반 AI 규칙 그대로). 그래서 세이브마다 스토브가 조금씩 다르게 흘러간다
  RATE: .8,
  dead() { return ($.App.state.stoveX ||= {}); },
  drop(pid: string, why: string) { this.dead()[pid] = why || 1; },
  follows(pid: string) { return !this.dead()[pid] && $.G.rand(($.App.state.seed || '') + pid, 'stvA') < this.RATE; },
  plan(p: Player) { if (!this.on() || !p) return null; const P = this.plans()[p.id]; return P && this.follows(p.id) ? P : null; },
  // 상황이 맞나: 들어갈 팀에 그 포지션 자리가 있고 (같은 포지션 2명이 모두 더 낫지 않음) · 연봉을 크게 넘지 않는다
  fits(p: Player, X: Team) {
    const same = X.players.filter((x: Player) => x.id !== p.id && x.role === p.role);
    if (same.length >= 2 && same.every((x: Player) => (x.ovr || 0) >= (p.ovr || 0))) return false;
    const o = Market.deal(p, X, 1.05, 'fa'); return $.Club.wageRoom(X) + $.Club.budget(X) * .2 >= o.salary;
  },
  // 우리가 협상 중인 FA의 '공식 행선지' 제안: 그 팀은 실제 입단을 기다리느라(incoming) 시장에 제안을 넣지 않으므로,
  //   결정일에 우리 제안 혼자 남지 않게 그 팀 제안을 같이 올려 겨루게 한다 (예전에는 기본 요구액만 맞춰도 Zeus를 데려올 수 있었다)
  //   계획이 살아 있을 때만: 따르는 계획 · 그 팀 자리와 연봉이 맞음 · 입단 예정일 2주 안
  rival(p: any, list: any, today: any = $.Clock.today()) {
    const P = this.plan(p); if (!P || !P.to || P.to === 'out' || P.cl) return null;
    const X = $.App.db.teams.find((t) => t.id === P.to), my = this.my(); if (!X || X.id === my || list.some((o: any) => o.team === X.id)) return null;
    if (P.join && today > $.Store.addDays(P.join, 14)) return null;
    if (!this.fits(p, X)) return null;
    return { ...Market.deal(p, X, 1.05, 'fa'), team: X.id, plan: true };
  },
  // 실제로 다른 팀으로 간 선수의 그 팀 (관심 구단)
  want(p: Player) { const P = this.plan(p); return P && P.to && P.to !== 'out' ? P.to : null; },
  // 계약 판단 가중치 (Deal.judge): 실제로 간 팀 +, 실제로 떠난 팀 · 다른 팀 −. 우리 팀이 끼면 이 정도 차이를 돈 · 조건으로 넘어설 수 있다
  weight(p: Player, t: Team) {
    const P = this.plan(p); if (!P || !t) return 0;
    if (P.to === t.id) return .08;
    if (P.to === 'out') return -.1;
    return P.from === t.id ? -.1 : P.to ? -.06 : 0;
  },
  // AI 구단: 계약 만료 선수를 남길지 (stay) · 내보낼지 (leave). 기록이 없는 선수는 실제로 남았다
  verdict(p: Player, t: Team) {
    if (!this.on() || !t || t.id === this.my() || p.made || p.gen) return null;
    const P = this.plan(p);
    if (!P) return this.D.result[p.id] || !this.follows(p.id) ? null : 'stay';   // 기록 없는(실제로 남은) 선수도 약 80%만 무조건 재계약
    return P.to === t.id ? 'stay' : 'leave';
  },
  // AI 구단의 제안을 받지 않는다 (공식 결과를 기다림): 이유 키 또는 null
  refuses(p: Player, t: Team, today: string = $.Clock.today()) {
    const P = this.plan(p); if (!P || !t || t.id === this.my() || t.id === P.to) return null;
    if (P.to === 'out') return 'plan';
    if (P.to) return today <= $.Store.addDays(P.join || today, 14) ? 'plan' : null;
    return today <= (this.D.asOf || today) ? 'plan' : null;   // 아직 실제로도 무소속: 기준일까지는 그대로
  },
  // 이 팀에 그 포지션으로 실제 들어올 선수가 아직 안 왔나 (AI가 그 자리를 다른 FA로 먼저 채우지 않게)
  incoming(t: Team, role: string, today: string = $.Clock.today()) {
    if (!this.on() || !t || t.id === this.my()) return false;
    // 계획 목록은 불러올 때 한 번 만들고 바뀌지 않는다 → 들어갈 팀별로 묶어 두고 그 팀 것만 본다 (예전: 매번 전체 계획을 훑음 · 결과 같음)
    const PL = this.plans(); if (this._btP !== PL) { this._btP = PL; this._bt = {}; Object.entries(PL).forEach((e: any) => (this._bt[e[1].to] ||= []).push(e)); }
    return (this._bt[t.id] || []).some(([pid, P]: any) => {
      if (P.to !== t.id || P.cl || !this.follows(pid)) return false;
      const hit = $.Player.find(pid); if (!hit || hit.p.role !== role || hit.t.id === t.id) return false;
      // 계획이 깨졌으면 기다리지 않는다: 우리 팀이 먼저 데려갔거나 · 원래 팀 말고 다른 팀에 있거나 · 입단 예정일 2주가 지났으면 그 자리는 일반 AI 규칙으로 채운다
      //   (예전에는 이런 경우에도 3월 31일까지 그 포지션을 비워 뒀다)
      const my = this.my(), cur = hit.p.free ? null : hit.t.id;
      if (cur && (cur === my || cur !== P.from)) return false;
      if (P.join && today > $.Store.addDays(P.join, 14)) return false;
      return true;
    });
  },
  // AI끼리 일반 이적(잉여 매물 · 바이아웃 영입)에서 빼는 선수: 실제로 남았거나 실제로 옮긴 선수. 실제 무소속 · 생성 선수만 일반 시장
  locked(p: Player) { if (!this.on() || !p || p.made || p.gen || !this.follows(p.id)) return false; const P = this.plans()[p.id]; return P ? P.to !== null : !!this.real(p); },
  real(p: Player) { return (this._real ||= new Set($.App.db.teams.flatMap((t) => [...(t._base ? t._base.players || [] : []), ...t.players, ...(t.cl || [])]).filter((x: Player) => !x.made && !x.gen).map((x: Player) => x.id))).has(p.id); },
  // 매일: 계약 기간 중 이동(방출 · 이적) · FA 입단 · 게임 밖으로
  day(today: string) {
    if (!this.on()) return false;
    const my = this.my(), M = $.Contract.st();
    let changed = false;
    Object.entries(this.plans()).forEach(([pid, P]: any) => {
      if (!this.follows(pid)) return;
      const hit = $.Player.find(pid); if (!hit || hit.p.role === 'COACH') return;
      const p = hit.p, cur = p.free ? null : hit.t.id;
      if (cur && cur === P.to) return;                                              // 이미 도착
      if (my && (cur === my || P.to === my)) return;                              // 우리 팀이 끼면 일반 규칙으로
      const neg = M.neg[pid];
      if (neg && neg.pending) return;                                               // 우리가 협상 중: 결정일에 겨룬다
      const X = P.to && P.to !== 'out' ? $.App.db.teams.find((t) => t.id === P.to) : null;
      // 계약 기간 중 떠남: 이적 날이 되면 바로 옮기고, 아니면 FA로
      // 들어갈 팀 사정이 안 맞으면(자리 · 연봉) 계획을 접는다: 계약 중인 선수는 그대로 남고, FA는 일반 시장으로
      if (X && P.join && today >= P.join && !P.cl && !this.fits(p, X)) { this.drop(pid, 'fit'); return; }
      if (cur && P.leave && today >= P.leave && cur === P.from) {
        if (X && P.join && today >= P.join) { this.sign(p, X, P, hit.t); changed = true; return; }
        Market.free(p); if (typeof $.Lapse !== 'undefined') $.Lapse.add(p, hit.t); changed = true;
        if (!X) this.out(p, P);
        return;
      }
      if (X && P.join && today >= P.join && (!cur || cur === P.from)) { this.sign(p, X, P, cur ? hit.t : null); changed = true; return; }   // FA 입단 · 떠남 기록 없는 이적(2군 → 다른 팀 등)
      if (!cur && P.to === 'out') this.out(p, P);
    });
    if (changed) $.Squad.apply();
    return changed;
  },
  sign(p: Player, X: Team, P: any, from: Team | null) {
    const o = Market.deal(p, X, 1.05, 'fa');
    $.Contract.put(p.id, { ...o, team: X.id }, 'sign');
    $.Contract.moveTo(p.id, P.cl ? X.id + ':cl' : X.id);
    delete Market.fa()[p.id]; delete Market.dls()[p.id];
    const xs = P.cl ? X.clTeam ? X.clTeam.short : X.short + ' 2군' : X.short;
    if (from) Market.post(`[오피셜] ${p.name}, ${from.short} → ${xs}`, `${$.Sim.josa(X.name, '이', '가')} ${from.name}의 ${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '을', '를')} 영입했습니다.`, p.id);
    else Market.post(`[오피셜] ${p.name}, ${xs} 입단`, `FA ${$.Sim.josa(p.name, '이', '가')} ${$.Sim.josa(X.name + (P.cl ? ' 2군' : ''), '과', '와')} 계약했습니다.${P.cl ? '' : Market.joinLine(p, X)}`, p.id);
  },
  out(p: Player, P: any) {
    const R = ($.Contract.st().rest ||= {}); if (R[p.id]) return;
    R[p.id] = '2027-11-16';   // 게임 밖 리그 · 은퇴: 다음 스토브까지 시장에 나오지 않는다
  },
};

// ---------- 코치 시장 (옛 coachmkt.js) ----------
export const CoachMkt: Dict = {
  r(k: string) { return $.G.rand(($.App.state.seed || '') + ':cm:' + k, 'cm'); },
  st() { const s = $.StaffC.st(); s.since ||= {}; s.needHead ||= {}; return s; },
  ai() { return $.App.db.teams.filter((t) => t.id !== $.App.state.teamId && (t.staff || []).length); },
  q(t: Team) { return 7 + $.Fame.team(t) * .06; },                                   // 구단 눈높이 (코치 능력치 평균 기준, 7~13)
  stats(c: Player, t: Team) { return $.StaffC.st().stats[c.id] || c.stats || $.Coach.of(c, t); },
  v(c: Player, t: Team) { return $.StaffC.sum(this.stats(c, t)) / 4; },
  want(t: Team) { return $.Fame.team(t) >= 70 ? 4 : 3; },                            // 구단이 두고 싶은 코치 수
  head(t: Team, c: Player) { return $.Coach.headOf(t) === c; },

  // ---------- 사전 계약 (0.6.0): 계약 만료 90일 안의 다른 팀 코치와 미리 합의 → 만료되면 바로 우리 팀으로 ----------
  PRE_DAYS: 90,
  pre(id: string) { const x = (this.st().pre ||= {})[id]; return x && x.team === $.App.state.teamId ? x : null; },
  pending() { return Object.values(this.st().pre || {}).filter((x: any) => x.team === $.App.state.teamId).length; },
  preJoin(p: Player, from: Team, today: string) {
    const s = this.st(), x = this.pre(p.id); if (!x) { if (s.pre) delete s.pre[p.id]; return false; }
    const my = $.Roster.team(); delete s.pre[p.id];
    if (!my || $.App.state.unemployed || (my.staff || []).length >= $.StaffC.MAX) {
      $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} 코치 사전 계약 무산`, body: `코칭스태프가 이미 ${$.StaffC.MAX}명이라 ${p.name} 코치가 합류하지 못했습니다. 코치는 FA 시장에 나옵니다.` });
      return false;
    }
    const head = from && $.Coach.headOf(from) === p;
    if (from) { delete $.Contract.st().contracts[p.id]; if (head) s.needHead[from.id] = 1; }
    $.StaffC.move(p, from ? from.id : x.fromFree || null, my.id, { salary: x.salary, end: $.Contract.addYears($.Contract.seasonEnd(my), x.years), years: x.years });
    delete s.since[p.id];
    Market.post(`[오피셜] ${my.short}, ${p.name} 코치 합류 (사전 계약)`, `${from ? `${from.name}과의 계약이 끝난 ` : ''}${p.name} 코치가 사전 계약대로 ${my.name}에 합류했습니다. 계약 ${x.years}년.`, null);
    $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} 코치가 합류했습니다`, link: 'club-staff', body: `사전 계약한 ${p.name} 코치가 오늘 코칭스태프에 합류했습니다.` });
    return true;
  },
  // 사전 계약한 코치가 만료 전에 소속 팀에서 풀렸으면(코칭스태프 개편 등) 바로 데려온다
  preSweep(today: string) {
    Object.keys(this.st().pre || {}).forEach((id) => {
      if ($.App.db.teams.some((t) => (t.staff || []).some((c) => c.id === id))) return;
      const c = this.pool().find((x: any) => x.c.id === id); if (c) { this.st().pre[id].fromFree = c.from; this.preJoin(c.c, null, today); } else delete this.st().pre[id];
    });
  },

  // ---------- 만료: 재계약 or 결별 ----------
  expire(today: string) {
    const s = this.st();
    this.ai().forEach((t: Team) => { const H = $.Coach.headOf(t); [...t.staff].forEach((p: Player) => {
      const c = $.Contract.of(p, t); if (!c.end || $.Contract.due(c.end) >= today) return;
      if (this.preJoin(p, t, today)) return;   // 우리와 사전 계약한 코치: 재계약 없이 바로 합류
      const v = this.v(p, t), q = this.q(t), head = H === p;   // 헤드 코치는 처리 전에 정한다 (한 명이 떠나면 다음 코치가 헤드로 잡혀 줄줄이 '헤드 코치 결별'이 되던 문제)
      let keep = .75 + Math.max(-.3, Math.min(.15, (v - q) * .08));
      if (head) keep += .1;
      const leave = v >= q + 2.5 && this.r(p.id + c.end + 'lv') < .35;      // 더 큰 무대를 찾아 떠난다
      if (!leave && this.r(p.id + c.end + 'kp') < keep) {
        const y = this.r(p.id + c.end + 'y') < .5 ? 1 : 2, end = $.Contract.addYears(c.end, y);
        const salary = $.Contract.r1(Math.max(c.salary || 0, $.StaffC.salaryFor(this.stats(p, t), t)) * (1 + Math.max(0, v - q) * .03));
        $.Contract.put(p.id, { ...c, salary, end, years: y }, 'renew'); p.contractEnd = end;
        if (head && ['LCK', 'LPL'].includes(t.league)) Market.post(`[오피셜] ${t.short}, ${p.name} 헤드 코치와 재계약`, `${$.Sim.josa(t.name, '이', '가')} ${p.name} 헤드 코치와 ${y}년 재계약을 맺었습니다.`, null);
        return;
      }
      if (head) s.needHead[t.id] = 1;
      delete $.Contract.st().contracts[p.id]; $.StaffC.move(p, t.id, null); s.since[p.id] = today;
      Market.post(`[FA] ${p.name}${head ? ' 헤드' : ''} 코치, ${$.Sim.josa(t.short, '과', '와')} 결별`, `${t.name}의 ${p.name}${head ? ' 헤드' : ''} 코치가 ${leave ? '더 큰 무대에 도전하겠다며 재계약하지 않고' : '재계약하지 않고'} FA 코치 시장에 나왔습니다.`, null);
    }); });
  },

  // ---------- FA 코치 목록 (무소속 + 코치 풀) ----------
  pool() {
    const s = this.st(), out: any[] = [];
    (($.App.db.free || {}).players || []).filter((p) => p.role === 'COACH' && !(s.rem.free || {})[p.id]).forEach((c) => out.push({ c, from: 'free' }));
    s.pool.forEach((c: Player) => out.push({ c, from: null }));
    return out;
  },
  // 막 FA가 된 코치는 며칠 동안 AI 구단이 데려가지 않는다 (만료 다음 날 바로 팔려 우리 구단이 문의조차 못 하던 문제)
  HOLD: 5,
  fresh(c: Player, today: string) { const d = this.st().since[c.id]; return !!d && $.Fmt.daysBetween(d, today) < this.HOLD;
  },
  // 코치가 이 구단을 받아들이나: 명성이 실력에 한참 못 미치면 망설인다
  accepts(c: Player, t: Team, v: number, today: string) { return !this.pre(c.id) && this.local(c, t) && (this.q(t) >= v - 2.5 || this.r(c.id + t.id + today + 'ac') < .25); },
  // 지역: LCK는 한국인 코치, LPL은 중국 · 한국 코치를 쓴다 (유럽 코치가 LCK 팀으로 가던 문제)
  local(c: Player, t: Team) { const n = c.nation || 'South Korea'; return t.league === 'LCK' ? n === 'South Korea' : t.league === 'LPL' ? ['China', 'South Korea', 'Taiwan'].includes(n) : true; },
  sign(x: any, t: Team, today: string, head: boolean) {
    const s = this.st(), st: Dict = { ...this.stats(x.c, t) }; if (head) st.head = true;
    s.stats[x.c.id] = st; delete s.since[x.c.id];
    const y = this.r(x.c.id + today + 'sy') < .5 ? 1 : 2;
    $.StaffC.move(x.c, x.from, t.id, { salary: $.StaffC.salaryFor(st, t), end: $.Contract.addYears($.Contract.seasonEnd(t), y), years: y });
    if (head) delete s.needHead[t.id];
    Market.post(head ? `[오피셜] ${t.short}, ${x.c.name} 헤드 코치 선임` : `[오피셜] ${t.short}, ${x.c.name} 코치 영입`, `${$.Sim.josa(t.name, '이', '가')} ${x.from === 'free' || x.c.made ? 'FA ' : ''}${$.Sim.josa(x.c.name, '과', '와')} ${y}년 계약을 맺었습니다.${head ? ' 새 시즌 코칭스태프를 이끕니다.' : ''}`, null);
  },
  // ---------- 스토브리그: 빈자리 · 헤드 코치 · 업그레이드 ----------
  shop(today: string) {
    if (!Market.stove(today)) return;
    const s = this.st(), last = $.Schedule.events.some((e) => e.kind === 'stove' && e.end === today);
    // 스토브리그가 열리면 새 FA 코치가 시장에 나온다 (2군 코치 출신 · 은퇴 선수 출신) — 없으면 몇 년 뒤 FA 코치가 바닥난다
    if ($.Engine.once('cmSeed:' + today.slice(0, 4) + (+today.slice(5, 7) >= 9 ? 'b' : 'a'))) {
      const F = ['draft', 'tactic', 'develop', 'manage', 'any'];
      for (let i = 0; i < 8; i++) { const c = $.StaffC.gen(F[i % 5], i === 0 ? 13.5 + this.r(today + 'sq' + i) * 2.5 : 9.5 + this.r(today + 'sq' + i) * 4, 'cms' + today + i); /* 0.6.0: 실제 LCK 코치 평균(능력치 14 안팎)에 견줄 만하게 — 예전 8~11.5는 쓸 데가 없었다. 한 명은 상위권 */ if (i % 4 === 3) c.nation = 'China'; else c.nation = 'South Korea'; s.stats[c.id] = c.stats; const { stats, kind, ...o } = c; s.pool.push(o); s.since[c.id] = today; }
    }
    this.ai().concat($.App.db.teams.filter((t) => t.id !== $.App.state.teamId && !(t.staff || []).length && ['LCK', 'LPL', 'LEC', 'LCS'].includes(t.league))).forEach((t: Team) => {
      t.staff ||= [];
      const needHead = !!s.needHead[t.id], short = t.staff.length < this.want(t);
      if (!last && this.r(t.id + today + 'go') > .2) return;              // 스토브리그 동안 고르게
      const L = this.pool().map((x: any) => ({ ...x, v: this.v(x.c, t) })).filter((x: any) => !this.fresh(x.c, today) && this.accepts(x.c, t, x.v, today)).sort((a: any, b: any) => b.v - a.v);
      if ((needHead || short) && t.staff.length < $.StaffC.MAX) {
        const pick = needHead ? L[0] : L.find((x: any) => x.v >= this.q(t) - 3) || (last ? L[0] : null);
        if (pick) { this.sign(pick, t, today, needHead); return; }
      }
      // 우승 도전 구단: 가장 약한 코치보다 확실히 나은 FA가 있으면 바꾼다 (스토브리그에 한 번)
      if (!short && Market.style(t) === 'contend' && L.length) {
        const worst = t.staff.filter((c: Player) => !this.head(t, c)).map((c: Player) => ({ c, v: this.v(c, t) })).sort((a, b) => a.v - b.v)[0];
        if (worst && L[0].v >= worst.v + 2 && $.Engine.once('cmUp:' + t.id + ':' + today.slice(0, 4))) {
          delete $.Contract.st().contracts[worst.c.id]; $.StaffC.move(worst.c, t.id, null); s.since[worst.c.id] = today;
          Market.post(`[오피셜] ${t.short}, ${$.Sim.josa(worst.c.name, '과', '와')} 결별`, `${$.Sim.josa(t.name, '이', '가')} 코칭스태프를 개편합니다. ${worst.c.name} 코치는 FA 코치 시장에 나옵니다.`, null);
          this.sign(L[0], t, today, false);
        }
      }
      // 스토브리그 마지막 날까지 코치가 2명이 안 되면 새 코치(2군 코치 출신 등)를 뽑는다
      if (last) while (t.staff.length < 2) { const g = $.StaffC.gen('any', this.q(t) - 1, today + t.id + t.staff.length); this.sign({ c: g, from: null }, t, today, !!s.needHead[t.id]); }
      if (last) delete s.needHead[t.id];
    });
    // 1년 넘게 팀을 못 찾은 FA 코치(생성 코치)는 조용히 떠난다 (코치 풀이 끝없이 커지지 않게)
    if (last) s.pool = s.pool.filter((c: Player) => !(c.made && s.since[c.id] && $.Fmt.daysBetween(s.since[c.id], today) > 400));
  },
};

// market.js 자리: 매일 만료 · 쇼핑 · 협상 답
export function install1() {
$.Engine.on((today: string) => { if (!$.App.db.free) return; Market.expire(today); Market.shop(today); });

// 날짜 고정 기사(패치·시즌 결산)는 뉴스 탭을 안 열어도 그날 날짜로 남긴다
$.Engine.on((today: string) => {
  const s = ($.App.state.newsSeen ||= {}), t = $.Roster.team();
  if (typeof $.Champions !== 'undefined' && $.Champions.meta) s['patch:' + $.Champions.meta.patch] ||= today;
  if (t) s[`recap:${t.id}:${$.Schedule.BASE}`] ||= today;
});
$.Engine.ACTS.negOpen = (m: any) => { if (m.ctx && m.ctx.pid) setTimeout(() => $.Neg.open(m.ctx.pid, ($.Contract.st().neg[m.ctx.pid] || {}).mode || 'fa'), 50); };
// (벤치에 묶인 1군급 선수 정리는 js/surplus.js — 잉여 선수 · 이적 요청 · 밀려난 주전을 이적료를 붙여 시장에 내놓는다)

}
// coachmkt.js 자리: 매일 코치 시장
export function install3() {
  $.Engine.on((today: string) => { if (!$.App.db || !$.App.db.free) return; try { CoachMkt.preSweep(today); CoachMkt.shop(today); } catch (e: any) { console.warn('[cm]', e); } });
}
