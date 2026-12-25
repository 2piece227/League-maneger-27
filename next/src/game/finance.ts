// 구단 재정 (3.0.0 7단계): 옛 js/finance.js + finance2.js + finance3.js를 한 모듈로
//   덮어쓰기 겹(annual · yearEnd · mkDeal · budgetMul을 파일마다 감싸던 것)을 한 벌로 폈다. 기본 계산은 xxxBase 이름으로 남겼다
//   매일 처리(Engine.on) 등록은 옛 파일 자리에서 그대로: install1(finance.js 자리) · install2(finance2.js) · install3(finance3.js)
//     — 등록 순서가 하루 처리 순서라 결과가 바뀌지 않게. 확인: node tools/golden/record-career.js 400 --check tools/golden/career-golden.json --next finance
//   전역은 $.이름으로 읽는다 (core/env.ts). 화면 코드(재정 화면 굿즈 상위)는 10단계에서 화면 모듈로
import type { Team, Player } from '../types/game';
import type { Dict } from '../engine/types';
import type { GameState } from '../types/game';
import { legacyYear } from '../legacy/mode';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['App', 'G', 'Fame', 'Club', 'Store', 'Clock', 'Roster', 'World', 'Inbox', 'Player', 'Schedule', 'Coach', 'Fmt', 'Market', 'Away', 'Engine', 'Season', 'Sim', 'Awards', 'Fantasy', 'FameDyn', 'Persona', 'UI', 'MatchLock', 'Contract', 'StaffC'] as const;
export function link(env: Env) { $ = env; }

export const Fin: Dict = {
  // 모기업 형태: parent 대기업 지원형 · investor 투자 유치형 · self 자립형
  OWNER: { t1: 'parent', 'gen-g': 'investor', 'hanwha-life-esports': 'parent', 'kt-rolster': 'parent', 'dplus-kia': 'investor', 'nongshim-redforce': 'parent', 'hanjin-brion': 'parent', 'kiwoom-drx': 'investor', 'bnk-fearx': 'parent', 'dn-soopers': 'parent' },
  OWNER_KO: { parent: '대기업 지원형', investor: '투자 유치형', self: '자립형' },
  LG: { LCK: 1, LPL: 1.1, LEC: .7, LCS: .8 },
  SHARE: { LCK: 8, LPL: 9, LEC: 5, LCS: 5 },
  SLOTS: [['메인 파트너', '통신·금융'], ['유니폼 스폰서', '자동차·식품·의류'], ['장비 파트너', '주변기기'], ['음료 파트너', '에너지 음료'], ['가구 파트너', '게이밍 의자'], ['디지털 파트너', '플랫폼·앱'],
    ['기타 파트너', '기타'], ['기타 파트너', '기타'], ['기타 파트너', '기타'], ['기타 파트너', '기타'], ['기타 파트너', '기타'], ['기타 파트너', '기타']],
  CORE: 6,   // 앞 6칸은 업종 슬롯, 뒤는 실제 명단에 남는 스폰서를 담는 기타 파트너 (AI가 임의로 채우지 않는다)
  // 실제 스폰서를 업종으로 나눈다 (예전에는 명단 순서대로 넣어 SK텔레콤이 유니폼, SOOP이 음료 칸에 들어가고 9번째 레드불은 빠졌다)
  CAT: [
    [0, /SK Telecom|^SKT |^kt$|Hanwha Life|BNK|Woori|Kbank|Bank|Financial|DN Solutions|HANJIN|nongshim$|Kiwoom|Kia|Weibo$|Bilibili$|JD\.com|Orange|Movistar|Credit Agricole|Audi|Hycan|DreamSmart|Ninebot/i],
    [1, /Nike|Adidas|Puma|Descente|GOALSTUDIO|Brooks Brothers|Rockport|Millet|FCMM|Red Sea Global|Air Busan|Cruise|Otoki|Shin Ramyun|Nongshim Mall|bread|Chevrolet|CUPRA|Mercedes|BMW|Topsports|Celio|Charal|SAUCONY|Lilbetter|W\.Y\.W\.K|DIOR|Aldi|Denglao|Mahou/i],
    [2, /Logitech|Razer|SteelSeries|Corsair|HyperX|Zowie|Samsung|LG UltraGear|Klevv|MSI|ASUS|ROG|Intel|GIGABYTE|Xtrfy|Redmi|iQOO|TCL|Philips|EVNIA|iGame|ZOTAC|Starforge|i-Rocks|NETGEAR|RhinoShield|Fulllife/i],
    [3, /Red\s?Bull|MONSTER|Cider|Baeksansoo|Coca-Cola|Mirinda|NOCCO|luckin|coffee|Exxon/i],
    [4, /Secretlab|DXRacer|Anda Seat|BACKFORCE/i],
    [5, /SOOP|CHZZK|Huya|Douyu|Kuaishou|Spotify|ABLY|Twitch|YOUR\.GG|LOLQ|WILLBE|TapTap|Zhanqi|Bixin|Qiyou|KT_Y|Socios|Tradeit|white\.market/i],
  ],
  OWNER_SPON: { 'dplus-kia': 'Kia', 'kiwoom-drx': 'Kiwoom Securities' },   // 실제 명단이 비어 있는 팀: 팀 이름에 들어 있는 네이밍 스폰서만
  names: {},
  st() { const s = ($.App.state.fin ||= {} as GameState['fin']); ['bal', 'last', 'neg', 'spon', 'srch'].forEach((k) => s[k] ||= {}); return s; },
  r(...k: any[]) { return $.G.rand(($.App.state.seed || '') + ':fin:' + k.join(':'), 'fn'); },
  owner(t: Team) { return this.OWNER[t.id] || (t.league === 'LPL' ? 'parent' : t.league === 'LCK' ? 'parent' : 'investor'); },
  fame(t: Team) { return typeof $.Fame !== 'undefined' ? $.Fame.team(t) : 50; },

  // ---------- 연간 수입 · 지출 (억 원) ----------
  annualBase(t: Team) {
    const L = this.LG[t.league] || 1, f = this.fame(t), fin = t.fin || 2, own = this.owner(t);
    const stars = t.players.filter((p: Player) => typeof $.Fame !== 'undefined' && $.Fame.player && $.Fame.player(p) >= 80).length, pay = $.Club.payroll(t);
    const inc: Dict = {
      league: this.SHARE[t.league] || 8,
      parent: own === 'parent' ? 6 + fin * 5 + pay * .35 : own === 'investor' ? 3 + fin * 3 + pay * .3 : 0,   // 고정 지원 + 연봉 일부 부담
      sponsor: this.sponsorIncome(t),
      stream: (Math.pow(f / 100, 1.5) * 14 + stars * 4) * L,
    };
    const exp: Dict = { pay, staff: $.Club.staffPay(t), ops: (10 + f * .15) * L, tax: t.league === 'LCK' ? ($.Club.tax(t).tax || 0) : 0 };
    return { inc, exp, ti: Object.values(inc).reduce((a: number, b: number) => a + b, 0), te: Object.values(exp).reduce((a: number, b: number) => a + b, 0) };
  },
  INC_KO: { league: '리그 분배금', parent: '모기업 지원', sponsor: '스폰서', stream: '스트리밍·굿즈', prize: '상금', bonus: '스폰서 보너스', ledger: '이적료·계약금 등' },
  EXP_KO: { pay: '선수 연봉', staff: '스태프 인건비', ops: '숙소·운영', tax: '샐러리캡 부담금' },
  bal(t: Team) { const s = this.st(); if (s.bal[t.id] == null) s.bal[t.id] = Math.round((10 + (t.fin || 2) * 12 + this.fame(t) * .2) * (this.LG[t.league] || 1) * 10) / 10; return s.bal[t.id]; },
  // 연간 지출 합계만 (annual(t).te와 같은 값 · 같은 순서로 더함). 예산 배율은 지출만 보므로 수입 · 스폰서 · 예산 재귀 계산을 건너뛴다 (최적화 2026-12-15)
  //   annual을 감싸는 finance2 · finance3은 수입만 바꾸고 지출은 그대로라 결과가 같다. 스폰서 계약 생성(ensure)은 annual처럼 그대로 일어나게 둔다
  te(t: Team) {
    const L = this.LG[t.league] || 1, f = this.fame(t);
    const pay = $.Club.payroll(t); this.ensure(t);
    const exp: Dict = { pay, staff: $.Club.staffPay(t), ops: (10 + f * .15) * L, tax: t.league === 'LCK' ? ($.Club.tax(t).tax || 0) : 0 };
    return Object.values(exp).reduce((a: number, b: number) => a + b, 0);
  },
  // 예산 배율: 적자면 줄고 넉넉하면 는다 (Club.budget에 곱한다)
  budgetMulBase(t: Team) { if (!$.App.state || !$.App.state.fin) return 1; const b = this.st().bal[t.id]; if (b == null) return 1; const a = this.te(t) || 1; return b < -a * .3 ? .7 : b < 0 ? .85 : b > a * 1.5 ? 1.1 : 1; },

  // ---------- 매달 1일 정산 ----------
  // 예전 버그로 망가진 세이브 정리: 코치 연봉이 100억을 넘으면(0을 잘못 붙인 계약) 능력에 맞는 연봉으로, 그 탓에 불어난 AI 구단 잔고(1만 억 넘음)는 처음 값으로
  heal() {
    const s = this.st(), C = $.Contract.st().contracts, my = $.App.state.teamId;
    $.App.db.teams.forEach((t) => {
      (t.staff || []).forEach((p: Player) => { const c = C[p.id]; if (c && !(c.salary <= 100)) c.salary = $.StaffC.salaryFor($.Coach.of(p, t), t); });
      if (t.id !== my && s.bal[t.id] != null && !(Math.abs(s.bal[t.id]) <= 1e4)) { delete s.bal[t.id]; if (s.extra) delete s.extra[t.id]; }
    });
  },
  monthly(today: string) {
    this.heal();
    const s = this.st(), mk = $.Store.addDays(today, -1).slice(0, 7), my = $.App.state.teamId;
    $.App.db.teams.forEach((t) => {
      const A = this.annual(t), inc = Object.fromEntries(Object.entries(A.inc).map(([k, v]: any) => [k, v / 12])), exp = Object.fromEntries(Object.entries(A.exp).map(([k, v]: any) => [k, v / 12]));
      const extra = (s.extra || {})[t.id] || {}; Object.entries(extra).forEach(([k, v]: any) => { inc[k] = (inc[k] || 0) + v; });
      if (t.id === my) { const led = $.World.ledger().filter((x: any) => (x.date || '').slice(0, 7) === mk).reduce((a: number, x: any) => a + x.amount / 1e8, 0); if (led) inc.ledger = led; }
      const net = (Object.values(inc).reduce((a: any, b: any) => a + b, 0) as any) - (Object.values(exp).reduce((a: any, b: any) => a + b, 0) as any);
      s.bal[t.id] = Math.round((this.bal(t) + net) * 100) / 100;
      if (t.id === my) { (s.hist ||= []).push({ m: mk, inc, exp, net, bal: s.bal[t.id] }); if (s.hist.length > 36) s.hist.shift(); }
      s.neg[t.id] = s.bal[t.id] < 0 ? (s.neg[t.id] || 0) + 1 : 0;
    });
    s.extra = {};
    // 답할 메시지가 이미 지나간 재계약 제안 정리 (예전 세이브에 '재계약 제안 도착'이 계속 남던 것)
    Object.keys(s.pend || {}).forEach((i) => { if (!$.Inbox.pending().some((m: { ctx?: Dict; choices?: { act: string }[] }) => m.ctx && String(m.ctx.slot) === i && m.choices!.some((c) => c.act === 'sponRenew'))) delete s.pend[i]; });
    // 우리 팀 적자 압박
    const t = $.Roster.team(); if (!t || $.App.state.unemployed) return;
    const n = s.neg[t.id], b = s.bal[t.id];
    if (n >= 1) {
      $.World.apply({ board: n >= 3 ? -3 : -1 }, {});
      if (n === 1 || n % 3 === 0) $.Inbox.push({ from: { name: '재무 담당', role: 'board' }, subject: `구단 잔고 적자 (${this.money(b)})`, priority: n >= 3 ? 'todo' : 'normal', link: 'club-finance',
        body: `구단 잔고가 ${n}달째 적자입니다 (${this.money(b)}).\n\n적자가 이어지면 이사회 신뢰가 떨어지고, 영입 예산이 줄어듭니다.${n >= 3 ? '\n이사회가 비용 절감을 강하게 요구하고 있습니다.' : ''}` });
    }
  },
  add(t: Team, k: string, v: number) { const s = this.st(); ((s.extra ||= {})[t.id] ||= {})[k] = (((s.extra[t.id] || {})[k]) || 0) + v; },
  money(v: number) { return (v < 0 ? '−' : '') + $.Player.money(Math.abs(v)); },

  // ---------- 스폰서 ----------
  load(d: any) { this.names = Object.fromEntries(Object.entries((d && d.teams) || {}).map(([id, v]: any) => [id, (v.sponsors || []).map((x: any) => String(x.name || '').replace(/[\[\]]|https?:\/\/\S+\s?/g, '').replace(/\u202f/g, ' ').trim()).filter((n: string) => n && !/^Inc\.?$/.test(n))])); },
  // 두 단어 이상인 스폰서 이름 (SK Telecom의 'SK'가 SK Gaming으로 읽히지 않게 — 글 속 링크 · 기사 관련 팀)
  words() { return [...new Set(Object.values(this.names).flat())].filter((n) => /\s/.test(n as string)) as string[]; },
  // 글에서 스폰서 이름을 가린다 (팀 이름은 그대로)
  mask(txt: string) {
    const sp = this.words(), W = [...sp, ...$.App.db.teams.map((t) => t.name).filter(Boolean)].sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return sp.length ? txt.replace(new RegExp(`(?<![A-Za-z0-9])(${W.join('|')})(?![A-Za-z0-9])`, 'g'), (m) => sp.includes(m) ? '\u25a1'.repeat(m.length) : m) : txt;
  },
  // 실제 명단 → 슬롯 배치: 업종이 맞는 첫 스폰서를 그 칸에, 메인은 모기업(팀 이름과 겹치는 회사) 우선, 남는 스폰서는 기타 파트너
  arrange(t: Team) {
    const real = [...(this.names[t.id] || [])]; if (!real.length && !legacyYear() && this.OWNER_SPON[t.id]) real.push(this.OWNER_SPON[t.id]);
    const out = Array(this.SLOTS.length).fill(null), used = new Set();
    const tw = (t.name + ' ' + t.short).toLowerCase(), owner = real.find((n: string) => !n.toLowerCase().startsWith(t.short.toLowerCase() + ' ') && n.toLowerCase().split(/\s+/).some((w: string) => w.length >= 2 && tw.includes(w.toLowerCase())));   // 구단 자체 브랜드(T1 Esports Academy 등)는 제외
    if (owner) { out[0] = owner; used.add(owner); }
    this.CAT.forEach(([i, re]: any) => { if (out[i]) return; const n = real.find((x: string) => !used.has(x) && re.test(x)); if (n) { out[i] = n; used.add(n); } });
    let k = this.CORE; real.filter((n: string) => !used.has(n)).forEach((n: string) => { if (k < this.SLOTS.length) out[k++] = n; });
    return out;
  },
  appeal(t: Team) { return this.fame(t); },
  slotValue(t: Team, i: number, perf: number = 1) { const f = this.appeal(t), L = this.LG[t.league] || 1; return Math.round((i === 0 ? 2 + f * .09 : i >= this.CORE ? .15 + f * .008 : .4 + f * .025) * L * perf * 10) / 10; },   // 기타 파트너는 작은 금액
  // 성과 지수: 올해 국제대회 진출 · 우승
  perf(t: Team, Y: number) {
    const b = $.App.state.brk || {}, intl = Object.entries(b).some(([id, l]: any) => id.startsWith(Y + ':') && ($.Schedule.byEvent[id] || {}).league === 'INTL' && l.includes(t.id));
    const won = Object.entries($.App.state.champs || {}).some(([id, w]) => id.startsWith(Y + ':') && w === t.id);
    return { intl, won, mul: 1 + (intl ? .1 : 0) + (won ? .15 : 0) };
  },
  mkDealBase(t: Team, i: number, name: string | null, start: string, perf: number = 1, salt: string = '') {
    const yrs = 1 + Math.floor(this.r('yr', t.id, i, start, salt) * 3), v = this.slotValue(t, i, perf) * (.85 + this.r('v', t.id, i, start, salt) * .3);
    return { slot: i, name, value: Math.round(v * 10) / 10, start, end: `${+start.slice(0, 4) + yrs - (start.slice(5) >= '07' ? 0 : 1)}-12-31`, bonus: { intl: Math.round(v * .15 * 10) / 10, won: Math.round(v * .25 * 10) / 10 } };
  },
  // 처음: 실제 명단을 슬롯 순서대로, 없으면 업종명. 실제 명단이 적은 팀은 빈 슬롯이 조금 있다
  ensure(t: Team) {
    const s = this.st();
    // 예전 세이브(순서대로 배치)는 한 번 다시 배치한다: 같은 칸의 금액 · 기간은 그대로 두고 이름만 업종에 맞게, 늘어난 기타 파트너 칸은 새 계약
    if (s.spon[t.id] && s.sponV !== 2) { s.sponV2 ||= {}; if (!s.sponV2[t.id]) { const names = this.arrange(t), old = s.spon[t.id]; s.spon[t.id] = this.SLOTS.map((_: any, i: any) => { const nm = names[i]; if (i < this.CORE) return old[i] ? { ...old[i], name: nm || null } : nm ? this.mkDeal(t, i, nm, $.Clock.today()) : null; return nm ? this.mkDeal(t, i, nm, $.Clock.today()) : null; }); s.sponV2[t.id] = 1; } }
    if (s.spon[t.id]) return s.spon[t.id];
    const names = this.arrange(t), start = $.Clock.START; (s.sponV2 ||= {})[t.id] = 1;
    s.spon[t.id] = this.SLOTS.map((_: string[], i: number) => {
      const nm = names[i] || null;
      if (i >= this.CORE) return nm ? this.mkDeal(t, i, nm, start) : null;
      if (!nm && i >= 2 && this.r('vac', t.id, i) < .15) return null;
      return this.mkDeal(t, i, nm, start);
    });
    return s.spon[t.id];
  },
  label(t: Team, d: any) { return d.name || `${this.SLOTS[d.slot][1]} 업계 파트너`; },
  sponsorIncome(t: Team) { return this.ensure(t).filter(Boolean).reduce((a: number, d: any) => a + d.value, 0) * (typeof $.Coach !== 'undefined' && $.Coach.has(t, 'star') ? 1.08 : 1); },
  // 12/31 만료 · 결산(월즈 다음 날) 보너스
  yearEndBase(today: string) {
    const s = this.st(), my = $.App.state.teamId;
    $.App.db.teams.forEach((t) => {
      const L = this.ensure(t), P = this.perf(t, +today.slice(0, 4));
      L.forEach((d: any, i: number) => {
        if (!d || d.end > today) return;
        const nd = this.mkDeal(t, i, d.name, $.Store.addDays(today, 1), P.mul, 'renew');
        if (t.id === my && !$.App.state.unemployed) {
          L[i] = null; (s.pend ||= {})[i] = nd;
          $.Inbox.push({ from: { name: '마케팅 담당', role: 'board' }, subject: `스폰서 재계약 제안 — ${this.label(t, d)}`, priority: 'todo', link: 'club-sponsors', ctx: { slot: i, on: $.Store.addDays(today, 7) },
            body: `${this.label(t, d)} (${this.SLOTS[i][0]}) 계약이 끝났습니다. 재계약 조건을 보내왔습니다.\n\n연 ${this.money(nd.value)} (이전 ${this.money(d.value)}) · ${nd.end.slice(0, 4)}년 말까지\n성과 보너스: 국제대회 진출 ${this.money(nd.bonus.intl)} · 우승 ${this.money(nd.bonus.won)}`,
            choices: [{ label: '재계약', act: 'sponRenew', reply: '재계약을 맺었습니다.' }, { label: '거절 (새 스폰서 찾기)', act: 'sponDecline', reply: '재계약을 거절했습니다.' }] });
        } else L[i] = nd;
      });
      // AI 구단은 빈 슬롯을 가끔 채운다
      if (t.id !== my) L.forEach((d: any, i: number) => { if (!d && i < this.CORE && this.r('fill', t.id, i, today) < .5) L[i] = this.mkDeal(t, i, null, $.Store.addDays(today, 1)); });
    });
  },
  seasonBonus(Y: number) {
    $.App.db.teams.forEach((t) => {
      const P = this.perf(t, Y), L = this.ensure(t).filter(Boolean); if (!P.intl && !P.won) return;
      const v = L.reduce((a: number, d: any) => a + (P.intl ? d.bonus.intl : 0) + (P.won ? d.bonus.won : 0), 0); if (v > 0) this.add(t, 'bonus', v);
      if (t.id === $.App.state.teamId && !$.App.state.unemployed && v > 0) $.Inbox.push({ from: { name: '마케팅 담당', role: 'board' }, subject: `스폰서 성과 보너스 ${this.money(v)}`, link: 'club-finance', body: `올해 ${P.won ? '우승' : ''}${P.won && P.intl ? '과 ' : ''}${P.intl ? '국제대회 진출' : ''}로 스폰서 성과 보너스 ${$.Sim.josa(this.money(v), '이', '가')} 다음 달 정산에 들어옵니다.` });
    });
  },
  // 상금: 대회 우승 (실제 상금 규모를 단순화)
  PRIZE: { worlds: 6, msi: 3, ewc: 4, 'first-stand': 1.5 },
  prizeCheck() {
    const s = this.st(); if (!s.prizeSeen) { s.prizeSeen = {}; Object.keys($.App.state.champs || {}).forEach((id) => { s.prizeSeen[id] = 1; }); }   // 처음에는 이미 끝난 대회 상금을 주지 않는다
    const seen = s.prizeSeen;
    Object.entries($.App.state.champs || {}).forEach(([id, w]) => {
      if (seen[id]) return; seen[id] = 1;
      const e = $.Schedule.byEvent[id], t = $.App.db.teams.find((x) => x.id === w); if (!e || !t) return;
      const v = e.league === 'INTL' ? (this.PRIZE[(e.base || '').replace(/-.*$/, '')] ?? this.PRIZE[e.base] ?? 1.5) : e.kind === 'playoffs' ? 1.2 * (this.LG[e.league] || 1) : .6;
      this.add(t, 'prize', v);
    });
  },
  // 공석 스폰서 찾기: 제안 3개 (30일에 한 번)
  offers(t: Team, i: number) {
    const today = $.Clock.today(), key = t.id + ':' + i, s = this.st();
    if (s.srch[key] && $.Fmt.daysBetween(s.srch[key], today) < 30) return null;
    s.srch[key] = today;
    const P = this.perf(t, $.Clock.year());
    return [0, 1, 2].map((k) => { const d = this.mkDeal(t, i, null, today, P.mul * [.8, 1, 1.15][k]!, 'off' + k); d.value = Math.round(d.value * [1, .95, .9][k]! * 10) / 10; return d; });
  },

  // ---------- (옛 finance2) 굿즈 · 모기업 보전 · 월즈 스킨 ----------
  COVER: { parent: .86, investor: .78, self: 0 },
  goods: (p: Player) => {
  if (!p || p.role === 'COACH' || p.level === 'cl' || p.level === 'academy') return 0;
  if ($.Fame.icon(p)) return 9;   // 종목 간판
  return Math.round(Math.pow(Math.max(0, $.Fame.player(p) - 40) / 60, 2) * 3 * 10) / 10;
  },
  SKIN_SEED: { 2025: 't1', 2026: 'bilibili-gaming' },   // 게임 시작 전 우승 (스킨 정산이 게임 중에 들어온다)
  worldsWinner: (Y: number) => {
  const seed = legacyYear() ? ({ 2021: 'edward-gaming' } as Dict)[Y] : Fin.SKIN_SEED[Y]; if (seed) return seed;   // 레거시: 2025 · 2026 우승도 그 세이브의 결과를 따른다
  const hit = Object.entries($.App.state.champs || {}).find(([id]) => id.startsWith(Y + ':') && /worlds/.test(typeof $.Awards !== 'undefined' ? $.Awards.base(id) : id));
  return hit ? hit[1] : null;
  },
  skinValue: (t: Team) => {
  const top = t.players.filter((p: Player) => p.role !== 'COACH').map((p: Player) => $.Fame.icon(p) ? 130 : $.Fame.player(p)).sort((a: number, b: number) => b - a).slice(0, 5);
  return Math.round((12 + Fin.fame(t) * .08 + top.reduce((s: number, v: number) => s + v / 100 * 2.5, 0)) * 10) / 10;
  },

  // 답하지 않고 기한이 지난 재계약 제안: 마케팅 담당이 제안한 조건 그대로 맺는다 (예전에는 말없이 스폰서를 잃고 '재계약 제안 도착'이 계속 남았다)
  late(slot: number) {
    const s = Fin.st(), d = (s.pend || {})[slot], t = $.Roster.team(); if (!d) return; delete s.pend[slot];
    if (!t || $.App.state.unemployed || Fin.ensure(t)[slot]) return; Fin.ensure(t)[slot] = d;
    $.Inbox.push({ from: { name: '마케팅 담당', role: 'board' }, subject: `스폰서 재계약 — ${Fin.label(t, d)}`, link: 'club-sponsors', body: `${Fin.label(t, d)}의 재계약 제안에 답할 기한이 지나, 제안받은 조건 그대로 재계약했습니다.\n\n연 ${Fin.money(d.value)} · ${d.end.slice(0, 4)}년 말까지` });
  },

  // ---------- 최종 계산 (덮어쓰기를 편 것) ----------
  // 연간 수입 · 지출: 기본 → 굿즈 · 모기업이 실제 적자를 메움 (옛 finance2) → 모기업 투자 배율 (옛 finance3)
  annual(t: Team) {
    const A = Fin.annualBase(t), L = Fin.LG[t.league] || 1, f = Fin.fame(t), own = Fin.owner(t);
    delete A.inc.stream;
    A.inc.goodsTeam = (Math.pow(f / 100, 1.5) * 12 + 2) * L;
    A.inc.goodsPlayer = t.players.reduce((s: number, p: Player) => s + Fin.goods(p), 0) * L;
    const other = A.inc.league + A.inc.sponsor + A.inc.goodsTeam + A.inc.goodsPlayer;
    let approved: any;
    if (Fin._inA) approved = A.te;   // Club.budget → budgetMul → annual 재귀 방지 (지출만 쓰는 호출)
    else { Fin._inA = true; try { approved = $.Club.budget(t); } finally { Fin._inA = false; } }
    const cov = Fin.COVER[own] || 0;
    // 실제 적자만큼만 메운다 (이사회 승인 예산 × 보전율이 한도). 예산을 넘게 쓰면 넘은 만큼은 구단 잔고에서 나간다
    if ($.App.state && $.App.state.econV2) {
      // 1.1.0 새 커리어: 예산이 실제 연봉에 맞춰 줄었으므로 '예산 × 보전율' 한도 대신, 연봉 한도(예산의 65%)를 넘긴 만큼만 덜 메운다
      //   (예전 한도를 그대로 두면 예산이 줄어든 팀이 운영비 때문에 해마다 적자가 났다). 투자 유치형은 넘긴 몫을 조금 더 떠안는다
      //   넘긴 몫을 떠안는 건 우리 구단만: AI 구단은 재계약으로 연봉이 조금씩 넘는데, 그때마다 잔고가 줄면 예산 배율이 깎여 더 넘는 악순환이 생긴다 (3시즌 시뮬)
      const over = Fin._inA || t.id !== $.App.state.teamId || $.App.state.unemployed ? 0 : Math.max(0, $.Club.payroll(t) - approved * .65);
      A.inc.parent = cov ? Math.max(own === 'parent' ? 6 : 3, A.te - other + (own === 'parent' ? 2 : 0) - over * (own === 'parent' ? 1 : 1.15)) : 0;
    } else
    A.inc.parent = cov ? Math.max(own === 'parent' ? 6 : 3, Math.min(A.te - other + (own === 'parent' ? 2 : 0), approved * cov - other)) : 0;
    A.ti = Object.values(A.inc).reduce((a: any, b: any) => a + b, 0);
    const k = F3.inv(t); if (k !== 1 && A.inc.parent) { A.inc.parent *= k; A.ti = Object.values(A.inc).reduce((a: any, b: any) => a + b, 0); }
    return A;
  },
  // 예산 배율: 기본 × 투자 배율의 절반 (옛 finance3)
  budgetMul(t: Team) { return Fin.budgetMulBase(t) * (1 + (F3.inv(t) - 1) * .5); },
  // 연말: 경쟁 업체로 갈아타기로 한 칸부터 바꾸고 (옛 finance3) → 만료 · 재계약 → 월즈 우승 스킨 정산 (옛 finance2)
  yearEnd(today: string) {
    $.App.db.teams.forEach((t) => { const L = Fin.ensure(t); L.forEach((d: any, i: number) => { if (d && d.swap && d.end <= today) { const nd: Dict = { ...d.swap }; delete nd.rival; L[i] = nd; } }); });
    Fin.yearEndBase(today);
    const s = Fin.st(), Y = +today.slice(0, 4), wY = Y - 1;
    if ((s.skin ||= {})[wY]) return;
    const id = Fin.worldsWinner(wY), t = id && $.App.db.teams.find((x) => x.id === id); if (!t) return;
    s.skin[wY] = 1;
    const v = Fin.skinValue(t); Fin.add(t, 'skin', v);
    if (t.id === $.App.state.teamId && !$.App.state.unemployed) $.Inbox.push({ from: { name: '마케팅 담당', role: 'board' }, subject: `${wY} 월즈 우승 스킨 판매 정산 ${Fin.money(v)}`, link: 'club-finance',
      body: `${wY} 월즈 우승 기념 스킨의 ${Y}년 판매 정산금 ${$.Sim.josa(Fin.money(v), '이', '가')} 다음 달 정산에 들어옵니다.\n\n스킨 판매는 팀 명성과 우승 멤버들의 인기에 따라 달라집니다.` });
  },
  // 재계약 금액: 스폰서 관계 1당 ±3% (최대 ±15%), 재계약하면 관계는 새로 쌓는다 (옛 finance2)
  mkDeal(t: Team, i: number, name: string | null, start: string, perf: number = 1, salt: string = '') {
    if (salt === 'renew' && t.id === $.App.state.teamId) { const M = SponEv.mood(), v = M[i] || 0; perf *= 1 + Math.max(-.15, Math.min(.15, v * .03)); M[i] = 0; }
    return Fin.mkDealBase(t, i, name, start, perf, salt);
  },
};

// ---------- (옛 finance2) 스폰서 행사 ----------

// ---------- 스폰서 행사 ----------
//   실제 스폰서 이름으로 행사 요청이 온다 (업종별 내용). 전원 참석 · 대표 선수만 · 거절
//   행사비는 스폰서 연간 계약액에 비례. 응한 만큼 그 스폰서의 '관계'가 쌓여 재계약 금액에 반영된다 (거절하면 깎인다)
const EV: Dict = {
  0: ['브랜드 팬 사인회', '본사 홍보관에서 팬 사인회를 열고 싶어 합니다'], 1: ['새 유니폼 화보 촬영', '다음 시즌 유니폼 화보와 광고 촬영을 요청했습니다'],
  2: ['신제품 체험 콘텐츠', '신제품을 써 보는 체험 영상 촬영을 요청했습니다'], 3: ['TV 광고 촬영', 'TV · 온라인 광고 촬영을 요청했습니다'],
  4: ['게이밍 의자 홍보 콘텐츠', '숙소에서 제품을 쓰는 홍보 콘텐츠를 찍고 싶어 합니다'], 5: ['라이브 방송 이벤트', '플랫폼에서 선수단 라이브 방송 이벤트를 열고 싶어 합니다'],
  x: ['SNS 홍보 콘텐츠', '짧은 SNS 홍보 콘텐츠 촬영을 요청했습니다'],
};
const SponEv: Dict = {
  mood() { return (Fin.st().sponMood ||= {}); },
  daily(today: string) {
    const t = $.Roster.team(); if (!t || $.App.state.unemployed || (typeof $.MatchLock !== 'undefined' && $.MatchLock.on())) return;
    const off = $.Market.stove(today), r = Fin.r('sev', today);
    if (r > (off ? .045 : .022) || !$.Engine.once('sponEv:' + today.slice(0, 7) + (r < .011 ? 'b' : ''))) return;
    const L = Fin.ensure(t).map((d: any, i: number) => d && d.name ? [d, i] : null).filter(Boolean); if (!L.length) return;
    const [d, i] = L[Math.floor(Fin.r('sevp', today) * L.length)], [name, what] = EV[i] || EV.x, nm = Fin.label(t, d);
    const fee = Math.max(.1, Math.round(d.value * (i === 0 ? .1 : .07) * 10) / 10);
    const won = (v: number) => v >= 1 ? Fin.money(v) + ' 원' : `${Math.round(v * 1e4).toLocaleString()}만 원`;   // 억으로 반올림하면 전원 · 한 명 행사비가 같아 보인다
    const day = $.Away.nextFree(today, 3), dl = $.Fmt.dayLabel(day);
    const star = t.players.filter((p) => p.role !== 'COACH' && !p.sub).sort((a, b) => ($.Fame.icon(b) ? 200 : $.Fame.player(b)) - ($.Fame.icon(a) ? 200 : $.Fame.player(a)))[0];
    $.Inbox.push({ from: { name: `${nm} 마케팅팀`, role: 'board' }, subject: `${nm} — ${name} 참석 요청 (${dl})`, priority: 'todo', ctx: { slot: i, ledger: `${nm} ${name}`, ev: `${nm} ${name}`, date: day, pid: star && star.id, on: $.Store.addDays(day, -1) },
      body: `${nm}(${$.Sim.josa(Fin.SLOTS[i][0], '이', '가').replace(/(이|가)$/, ')$1')} ${what}.\n\n일정: ${dl} 하루 — 전원 참석이면 그날은 훈련 · 스크림이 없습니다.\n행사비: 전원 참석 ${won(fee)}${star ? ` · ${star.name}만 참석 ${won(fee * .6)}` : ''}\n스폰서와의 관계는 다음 재계약 금액에 반영됩니다.`,
      choices: [
        { label: '선수단 전원 참석', act: 'sponEv', arg: 'all', fx: { money: Math.round(fee * 1e8), board: 1, fans: 1 }, reply: `${dl} 선수단 일정으로 잡았습니다. 스폰서가 반가워합니다.` },
        star && { label: `${star.name}만 보낸다`, act: 'sponEv', arg: 'star', fx: { money: Math.round(fee * .6 * 1e8) }, reply: `${dl}에 ${$.Sim.josa(star.name, '이', '가')} 대표로 참석합니다.` },
        { label: '일정상 거절한다', act: 'sponEv', arg: 'no', fx: { board: -1 }, reply: '스폰서가 아쉬워했습니다. 다음 재계약 때 영향이 있을 수 있습니다.' },
      ].filter(Boolean) });
  },
};

// ---------- (옛 finance3) 모기업 투자 · 스폰서 조항 ----------
const F3: Dict = {
  RANGE: { parent: [.8, 1.2, 1], investor: [.65, 1.35, 1.75] },
  // 시작할 때 모기업 · 투자사 지원 배율 (기본 1.0): 디플러스 기아는 재정이 위태로운 편 (2026-12-16 사용자 결정) — 적자를 다 메워 주지 않고, 영입 예산도 조금 깎인다. 해마다 30%씩 1.0 쪽으로 돌아간다
  INV0: { 'dplus-kia': .85 },
  st() { const s = Fin.st(); s.inv ||= {}; s.invF ||= {}; return s; },
  inv(t: Team) { return (t && this.st().inv[t.id]) || 1; },
  on() { return !!($.App.state && $.App.state.teamId && $.App.db && $.App.db.teams && !(typeof $.Fantasy !== 'undefined' && $.Fantasy.on && $.Fantasy.on())); },
  mine(t: Team) { return t && t.id === $.App.state.teamId && !$.App.state.unemployed; },
  post(title: string, body: string, fk: string) { if (typeof $.FameDyn !== 'undefined') $.FameDyn.post(title, body, null, fk); else $.Market.post(title, body, null); },
  pick(arr: string[], k: string) { return arr[Math.floor($.G.rand(k + $.Clock.today(), 'f3') * arr.length)]; },

  // ---------- 1) 모기업 투자 ----------
  review(today: string) {
    const s = this.st(), Y = +today.slice(0, 4);
    if (s.invY == null) { s.invY = today.slice(5) >= '11-16' ? Y : Y - 1; $.App.db.teams.forEach((t) => { s.invF[t.id] = Fin.fame(t); if (this.INV0[t.id] && s.inv[t.id] == null) s.inv[t.id] = this.INV0[t.id]; }); return; }   // 처음(새 커리어 · 예전 세이브): 기준 명성만 기록
    if (s.invY >= Y) return; s.invY = Y; const first = false;
    $.App.db.teams.forEach((t) => {
      const own = Fin.owner(t), R = this.RANGE[own], f = Fin.fame(t);
      const f0 = s.invF[t.id] ?? $.Fame.base(t); s.invF[t.id] = f;
      if (!R || first) return;                                       // 자립형 · 첫해(기준만 기록)
      const P = Fin.perf(t, Y), prev = this.inv(t);
      let d = (Math.max(-6, Math.min(6, f - f0)) * .02 + (P.won && P.intl ? .04 : 0) + (P.intl && f < 80 ? .03 : 0) - (!P.intl && f >= 85 ? .04 : 0)) * R[2];   // 국제대회 진출은 기대가 낮던 팀만 · 강팀이 못 가면 감점
      let tag: any = null;
      if ($.App.state.econV2) {
        // 1.1.0 새 커리어 (디스코드 피드백): 강팀이 해마다 증액받지 않게, 대신 부자 구단의 '반등 투자'와 가난한 구단의 '긴축'
        //   · 이미 최정상(명성 90+)이면 우승해도 증액 보너스 없음 — 우승 상금 · 스폰서 보너스로 충분 (매년 우승 → 매년 증액 방지)
        //   · 재정 4~5 구단이 국제대회를 못 가면: 감점 대신 3년에 한 번 '반등 투자' +8% (그 뒤 2년은 예전처럼 감점)
        //   · 재정 1~2 구단이 리그 하위권(전력 하위 30%)이면 '긴축' −7% (재정 위기 구단의 탱킹) · 3년에 한 번
        //   · 국제대회 진출 보너스는 작년에 못 갔던 팀만
        const fin = Math.round(t.fin || 2), rb = (s.reb ||= {}), rk = typeof $.Persona !== 'undefined' ? $.Persona.rank(t) : .5;
        if (P.won && P.intl && f >= 90) d -= .04 * R[2];
        // 국제대회 진출 보너스는 '작년에는 못 갔던' 팀만: 해마다 나가는 LEC · LCS 상위 팀이 매년 증액받아 상한(+35%)에 붙어 있던 문제 (3시즌 시뮬)
        if (P.intl && f < 80 && Fin.perf(t, Y - 1).intl) d -= .03 * R[2];
        if (!P.intl && fin >= 4 && f >= 70 && !(rb[t.id] && Y - rb[t.id] < 3)) { d += ((f >= 85 ? .04 : 0) + .08) * R[2]; rb[t.id] = Y; tag = 'reb'; }
        else if (fin <= 2 && rk >= .7 && !P.intl && !((s.cut ||= {})[t.id] && Y - s.cut[t.id] < 3)) { d -= .07 * R[2]; s.cut[t.id] = Y; tag = 'cut'; }   // 3년에 한 번 (해마다 깎이면 바닥에 붙어 약팀이 계속 약해진다)
      }
      let nv = Math.round(Math.max(R[0], Math.min(R[1], 1 + (prev - 1) * .7 + d)) * 100) / 100;
      // 우승한 해에는 지원을 줄이지 않는다 (베타 제보: 그랜드슬램을 해도 '우승의 홍보 효과'를 이유로 지원 축소 — 명성이 100에 막혀 오를 수 없고, 작년 증액분이 보통 쪽으로 돌아가며 깎였다)
      if (P.won && nv < prev) nv = prev;
      s.inv[t.id] = nv;
      const ch = nv - prev; if (Math.abs(ch) < .06) return;
      const loud = Math.abs(ch) >= .1 || this.mine(t) || (t.league === $.App.state.leagueId && Math.abs(ch) >= .08);   // 소식은 큰 변화 · 우리 리그 위주
      const up = ch > 0, who = own === 'parent' ? '모기업' : '투자사', pct = Math.round(Math.abs(nv - 1) * 100);
      const why = tag === 'reb' ? '부진 탈출을 위한 반등 투자' : tag === 'cut' ? '계속된 부진과 재정 부담' : P.won ? '우승의 홍보 효과' : P.intl ? '국제무대 진출' : f > f0 + 1 ? '높아진 구단 위상' : f < f0 - 1 ? '떨어진 구단 위상' : !P.intl && f >= 85 ? '국제대회 진출 실패' : '최근 성적';
      const head = up ? this.pick([`${t.short} ${who}, 지원 확대 결정`, `${t.short}, ${who} 지갑 열었다`, `${t.short} ${who} "다음 시즌 더 투자한다"`], t.id)
        : this.pick([`${t.short} ${who}, 지원 축소`, `${t.short}, ${who} 투자 기조 '긴축'`, `${t.short} ${who} 지원 줄어든다`], t.id);
      if (loud) this.post(`[구단] ${head}`, `${$.Sim.josa(why, '을', '를')} 이유로 ${t.name}의 ${$.Sim.josa(who, '이', '가')} 다음 시즌 지원 규모를 ${up ? '늘리기' : '줄이기'}로 했습니다. 지원 규모는 평소보다 ${nv >= 1 ? pct + '% 많은' : pct + '% 적은'} 수준이 될 전망입니다.`, up ? 'invUp' : 'invDown');
      if (this.mine(t)) $.Inbox.push({ from: { name: '재무 담당', role: 'board' }, subject: `${who} 지원 ${up ? '확대' : '축소'}: 평소의 ${Math.round(nv * 100)}%`, priority: up ? 'normal' : 'todo', link: 'club-finance',
        body: `${$.Sim.josa(who, '이', '가')} ${$.Sim.josa(why, '을', '를')} 보고 다음 시즌 지원 규모를 정했습니다.\n\n${who} 지원금: 평소의 ${Math.round(prev * 100)}% → ${Math.round(nv * 100)}%\n영입 예산: 평소보다 ${nv >= 1 ? '+' : '−'}${Math.round(Math.abs(nv - 1) * 50)}% 안팎\n\n구단 명성과 국제무대 성적이 다음 해 지원 규모를 좌우합니다.` });
    });
  },

  // ---------- 2~4) 스폰서 ----------
  fair(t: Team, i: number) { return Fin.slotValue(t, i, Fin.perf(t, $.Clock.year()).mul); },
  named(d: any, i: number) { return !!d && (d.name || i < Fin.CORE); },
  sponsors(today: string) {
    const crisis = ($.App.state.fameS && $.App.state.fameS.crisis) || {};
    $.App.db.teams.forEach((t) => {
      const L = Fin.ensure(t);
      L.forEach((d: any, i: number) => {
        if (!this.named(d, i) || d.swap || (d.touch && d.touch > $.Store.addDays(today, -365))) return;
        const fv = this.fair(t, i), r = d.value ? fv / d.value : 1, R = $.G.rand(t.id + i + today, 'f3s'), nm = Fin.label(t, d), main = i === 0;
        // 2) 성적 조항: 감액 · 해지
        const deep = !!crisis[t.id];
        if ((r < .8 || (deep && r < .95)) && R < (deep ? .35 : .2)) {
          d.touch = today;
          if (r < .6 && i >= 1) {                       // 해지 (메인 파트너는 감액까지만)
            L[i] = null;
            this.post(`[스폰서] ${nm}, ${$.Sim.josa(t.short, '과', '와')} 계약 조기 해지`, `${$.Sim.josa(nm, '이', '가')} ${$.Sim.josa(t.name, '과', '와')}의 ${Fin.SLOTS[i][0]} 계약을 기한 전에 끝냈습니다. 떨어진 구단 가치${deep ? '와 재정 불안' : ''}이 이유로 꼽힙니다.`, 'sponCut');
            if (this.mine(t)) $.Inbox.push({ from: { name: '마케팅 담당', role: 'board' }, subject: `${nm} 계약 해지 통보`, priority: 'todo', link: 'club-sponsors', body: `${$.Sim.josa(nm, '이', '가')} 계약서의 성적 조항을 들어 ${Fin.SLOTS[i][0]} 계약을 해지했습니다 (연 ${Fin.money(d.value)}).\n\n빈 슬롯은 스폰서 화면에서 새 스폰서를 찾을 수 있습니다. 구단 명성이 회복되면 조건도 좋아집니다.` });
          } else {
            const old = d.value; d.value = Math.round(d.value * .8 * 10) / 10; d.bonus = { intl: Math.round(d.bonus.intl * .8 * 10) / 10, won: Math.round(d.bonus.won * .8 * 10) / 10 };
            if (main || this.mine(t)) this.post(`[스폰서] ${nm}, ${t.short} 후원 규모 축소`, `${$.Sim.josa(nm, '이', '가')} 계약서의 성적 조항에 따라 ${t.name} 후원 금액을 줄였습니다.`, 'sponCut');
            if (this.mine(t)) $.Inbox.push({ from: { name: '마케팅 담당', role: 'board' }, subject: `${nm} 후원 금액 조정 (${Fin.money(old)} → ${Fin.money(d.value)})`, link: 'club-sponsors', body: `${$.Sim.josa(nm, '이', '가')} 성적 조항에 따라 ${Fin.SLOTS[i][0]} 후원 금액을 20% 줄였습니다.\n\n연 ${Fin.money(old)} → ${Fin.money(d.value)} · 계약 기간은 그대로 (${d.end.slice(0, 4)}년 말까지)` });
          }
          return;
        }
        // 3) 증액 · 1년 연장 제안
        if (r > 1.2 && R < .25) {
          d.touch = today;
          const nd: Dict = { ...d, value: Math.round(fv * .95 * 10) / 10, end: `${+d.end.slice(0, 4) + 1}-12-31` }; nd.bonus = { intl: Math.round(nd.value * .15 * 10) / 10, won: Math.round(nd.value * .25 * 10) / 10 };
          if (this.mine(t)) $.Inbox.push({ from: { name: `${nm} 마케팅팀`, role: 'board' }, subject: `${nm} — 후원 증액 · 연장 제안`, priority: 'todo', link: 'club-sponsors', ctx: { slot: i, deal: nd },
            body: `${t.name}의 높아진 위상을 보고 ${$.Sim.josa(nm, '이', '가')} 계약을 고쳐 쓰자고 제안했습니다.\n\n연 ${Fin.money(d.value)} → ${Fin.money(nd.value)} · 기간 ${d.end.slice(0, 4)}년 말 → ${nd.end.slice(0, 4)}년 말 (1년 연장)\n\n거절하면 지금 계약 그대로 갑니다. 만료 때 시세로 다시 협상할 수 있습니다.`,
            choices: [{ label: '수락한다', act: 'f3Raise', reply: '증액 · 연장 계약을 맺었습니다.' }, { label: '지금 계약 유지', act: 'f3Keep', reply: '지금 계약을 유지합니다.' }] });
          else { L[i] = nd; if (main) this.post(`[스폰서] ${nm}, ${t.short} 후원 증액 · 연장`, `${$.Sim.josa(nm, '이', '가')} ${$.Sim.josa(t.name, '과', '와')}의 계약을 1년 연장하고 후원 금액을 늘렸습니다.`, 'sponUp'); }
          return;
        }
        // 4) 경쟁 업체 접근: 올해 끝나는 칸 · 업종 슬롯만
        if (i < Fin.CORE && d.end.slice(0, 4) === today.slice(0, 4) && today.slice(5) >= '06' && r > 1.1 && R < .3) {
          d.touch = today;
          const bid = Fin.mkDeal(t, i, null, `${+today.slice(0, 4) + 1}-01-01`, Fin.perf(t, $.Clock.year()).mul, 'rival'); bid.value = Math.round(Math.max(bid.value, d.value * 1.15) * 1.05 * 10) / 10; bid.bonus = { intl: Math.round(bid.value * .15 * 10) / 10, won: Math.round(bid.value * .25 * 10) / 10 }; bid.rival = 1;
          const rn = `${Fin.SLOTS[i][1]} 업계의 경쟁 업체`;
          if (this.mine(t)) $.Inbox.push({ from: { name: '마케팅 담당', role: 'board' }, subject: `${Fin.SLOTS[i][0]} — 경쟁 업체가 접근했습니다`, priority: 'todo', link: 'club-sponsors', ctx: { slot: i, deal: bid },
            body: `${$.Sim.josa(nm, '과', '와')}의 ${Fin.SLOTS[i][0]} 계약이 올해 말 끝납니다. ${$.Sim.josa(rn, '이', '가')} 더 큰 금액으로 자리를 원합니다.\n\n지금: ${nm} 연 ${Fin.money(d.value)}\n제안: 연 ${Fin.money(bid.value)} · ${bid.end.slice(0, 4)}년 말까지 (내년 1월부터)\n\n갈아타면 ${$.Sim.josa(nm, '과', '와')}는 올해 말로 끝납니다. 남으면 연말에 ${$.Sim.josa(nm, '과', '와')} 평소대로 재계약 협상을 합니다.`,
            choices: [{ label: '연말에 경쟁 업체로 갈아탄다', act: 'f3Swap', reply: '연말에 새 스폰서로 바꾸기로 했습니다.' }, { label: `${$.Sim.josa(nm, '과', '와')} 간다`, act: 'f3Keep', reply: `${$.Sim.josa(nm, '과', '와')}의 관계를 지키기로 했습니다.` }] });
          else { d.swap = bid; if (main) this.post(`[스폰서] ${t.short} 메인 스폰서 바뀐다`, `${$.Sim.josa(nm, '과', '와')} ${t.name}의 동행이 올해로 끝납니다. 같은 업종 경쟁 업체가 더 큰 금액을 내걸고 자리를 차지했습니다.`, 'sponRival'); }
        }
      });
    });
  },
};

// finance.js 자리: 스폰서 재계약 답 · 매일 정산
export function install1() {
$.Engine.ACTS.sponRenew = (m: any) => { const s = Fin.st(), i = m.ctx.slot, t = $.Roster.team(), d = (s.pend || {})[i]; if (!d) return; delete s.pend[i]; if (Fin.ensure(t)[i]) { m.choices[0].reply = '그 자리에는 이미 새 스폰서가 있어 재계약하지 않았습니다.'; return; } Fin.ensure(t)[i] = d; };
$.Engine.ACTS.sponDecline = (m: any) => { const s = Fin.st(); delete (s.pend || {})[m.ctx.slot]; };
$.Engine.on((today: string) => {
  try {
    if (!$.App.state.teamId) return;
    if (today.slice(8) === '01') Fin.monthly(today);
    if (today.slice(5) === '12-31') Fin.yearEnd(today);
    const cy = +today.slice(0, 4); if (today === $.Store.addDays($.Schedule.worldsEnd(cy), 1)) Fin.seasonBonus(cy);
    Fin.prizeCheck();
  } catch (e: any) { console.error('[fin]', e); }
});
}
// finance2.js 자리: 수입 이름 · 재정 화면 굿즈 상위 · 스폰서 행사 · 레드불 초청전
export function install2() {
  Object.assign(Fin.INC_KO, { goodsTeam: '팀 굿즈·중계', goodsPlayer: '선수 굿즈', skin: '월즈 스킨 정산' });
  $.Engine.ACTS.sponEv = (m: any, how: any) => {
    const M = SponEv.mood(), k = m.ctx.slot, t = $.Roster.team();
    M[k] = Math.max(-5, Math.min(5, (M[k] || 0) + (({ all: 1, star: .5, no: -1 }) as Dict)[how]));
    const d = m.ctx.date || $.Clock.today();
    if (how === 'all') { $.Away.teamEvent(d, m.ctx.ev || '스폰서 행사'); $.Engine.ACTS.condAll(m, -.3); }
    if (how === 'star' && m.ctx.pid) $.Away.set(m.ctx.pid, 'event', d, d, m.ctx.ev || '스폰서 행사');
  };
  $.Engine.on((today: string) => { try { if ($.App.state.teamId) SponEv.daily(today); } catch (e: any) { console.warn('[sponEv]', e); } });
  (window as any).SponEv = SponEv;
  // ---------- 스폰서 주관 대회: 레드불 (Red Bull League of Its Own) ----------
  //   레드불이 스폰서인 팀은 매년 스토브리그(12월 초)에 초청전 초대를 받는다. 다른 리그 강팀과 한 판 — 출전료 + 승리 상금, 레드불과의 관계
  const RB = /Red\s?Bull/i;
  $.Engine.on((today: string) => {
    try {
      const t = $.Roster.team(); if (!t || $.App.state.unemployed || today.slice(5) !== '12-05') return;
      const L = Fin.ensure(t), i = L.findIndex((d: any) => d && RB.test(d.name || '')); if (i < 0 || !$.Engine.once('rbInv:' + today.slice(0, 4))) return;
      const pool = $.App.db.teams.filter((x) => x.league !== t.league && ['LPL', 'LEC', 'LCK'].includes(x.league)).sort((a, b) => $.Season.power(b) - $.Season.power(a)).slice(0, 4);
      const o = pool[Math.floor(Fin.r('rbo', today) * pool.length)] || $.App.db.teams.find((x) => x.id !== t.id);
      const p = Math.max(.2, Math.min(.8, .5 + ($.Season.power(t) - $.Season.power(o)) / 40)), fee = 1, prize = 1.5, day = $.Away.nextFree(today, 6), dl = $.Fmt.dayLabel(day);
      $.Inbox.push({ from: { name: 'Red Bull 이스포츠', role: 'board' }, subject: `Red Bull League of Its Own ${today.slice(0, 4)} 초청`, priority: 'todo', ctx: { slot: i, ledger: 'Red Bull 초청전', date: day, rb: { date: day, tid: t.id, o: o!.id, p, fee, prize }, on: $.Store.addDays(day, -1) },
        body: `레드불이 주관하는 초청전 'Red Bull League of Its Own'에 ${$.Sim.josa(t.name, '을', '를')} 초대합니다.\n\n일정: ${dl} (그날은 선수단 전원 일정 — 훈련 · 스크림 없음)\n상대: ${o!.name} (${o!.league})\n출전료 ${Fin.money(fee)} · 승리 상금 ${Fin.money(prize)}\n\n쇼매치라 순위에는 영향이 없지만, 팬들과 스폰서가 크게 주목하는 무대입니다. 선수들은 조금 지칩니다.`,
        choices: [
          { label: '참가한다', act: 'rbEv', arg: 'go', reply: `참가하기로 했습니다. ${dl}에 ${$.Sim.josa(o!.short, '과', '와')} 겨룹니다.` },
          { label: '이번에는 사양한다', act: 'rbEv', arg: 'no', fx: { board: -1 }, reply: '레드불이 아쉬워했습니다.' },
        ] });
    } catch (e: any) { console.warn('[rb]', e); }
  });
  $.Engine.ACTS.rbEv = (m: any, how: any) => {
    const M = SponEv.mood(), k = m.ctx.slot;
    M[k] = Math.max(-5, Math.min(5, (M[k] || 0) + (how === 'no' ? -2 : 2)));
    if (how !== 'no') { $.Away.teamEvent(m.ctx.date || $.Clock.today(), 'Red Bull 초청전'); if (m.ctx.rb) Fin.st().rb = m.ctx.rb; }
  };
  // 초청전 당일: 결과가 나온다 (예전에는 참가를 누르는 순간 며칠 뒤 경기의 결과가 나왔다)
  $.Engine.on((today: string) => {
    const s = Fin.st(), R = s.rb, t = $.Roster.team(); if (!R || today < R.date) return;
    delete s.rb; if (!t || t.id !== R.tid || $.App.state.unemployed) return;
    const o = $.App.db.teams.find((x) => x.id === R.o), on = o ? o.short : '상대', win = Fin.r('rbw', R.date) < R.p, ctx = { ledger: 'Red Bull 초청전' };
    $.Engine.ACTS.condAll({ ctx }, -.3);
    const fx = $.World.apply(win ? { money: Math.round((R.fee + R.prize) * 1e8), fans: 4, board: 2, moraleAll: 1 } : { money: Math.round(R.fee * 1e8), fans: 1 }, ctx);
    $.Inbox.push({ from: { name: 'Red Bull 이스포츠', role: 'board' }, subject: win ? `초청전 승리 — ${$.Sim.josa(on, '을', '를')} 꺾었습니다` : `초청전 패배 — ${on}에 졌습니다`,
      body: (win ? `Red Bull 초청전에서 ${$.Sim.josa(on, '을', '를')} 꺾었습니다! 레드불 무대에서 이겨 팬들이 열광합니다.` : `Red Bull 초청전에서 ${on}에 졌습니다. 그래도 팬들은 즐거운 쇼매치였다고 합니다.`) + `\n\n${fx}` });
  });
}
// finance3.js 자리: 투자 · 스폰서 조항 답 · 매일 처리
export function install3() {
  (window as any).F3 = F3;
  $.Engine.ACTS.f3Raise = (m: any) => { const t = $.Roster.team(), L = t && Fin.ensure(t), i = m.ctx.slot; if (L && L[i] && m.ctx.deal) L[i] = { ...m.ctx.deal, touch: $.Clock.today() }; };
  $.Engine.ACTS.f3Swap = (m: any) => { const t = $.Roster.team(), L = t && Fin.ensure(t), i = m.ctx.slot; if (L && L[i] && m.ctx.deal) L[i].swap = m.ctx.deal; };
  $.Engine.ACTS.f3Keep = () => {};
  $.Engine.on((today: string) => {
    if (!F3.on()) return;
    try {
      if (today.slice(5) === '11-16' || F3.st().invY == null) F3.review(today);
      if (today.slice(8) === '01' && $.App.state.fin) F3.sponsors(today);
    } catch (e: any) { console.warn('[fin3]', e); }
  });
}
