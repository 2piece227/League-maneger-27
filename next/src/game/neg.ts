// 계약 협상 (3.0.0 7단계): 옛 js/negotiate.js + negotiate2.js + negotiate3.js
//   1차 옮김: Neg 안의 덮어쓰기(open · table · session · finish · can · judge · offer …)는 옛 파일 자리 순서대로 installN()에서 그대로 감싼다 (화면 코드가 많아 2차에서 한 벌로)
//   다른 모듈에서 편 것: negotiate3의 Persona.refuses(비전 제시로 열린 대화, transfer.ts) · Market.util(비전에 끌린 만큼, market.ts) · Trade.propose(잦은 문의 거절, club.ts)
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { Player, Team } from '../types/game';
import type { Dict } from '../engine/types';
import { flags } from './flags';
import { openCoachContract, openCoachRenewal, openNegotiation } from '../ui/react';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['$', '$$', 'App', 'Awards', 'Bonus', 'Clock', 'Club', 'CoachMkt', 'Contract', 'Deal', 'Engine', 'Fame', 'Fin', 'Fmt', 'G', 'Inbox', 'Life', 'Market', 'Persona', 'Player', 'Prospect', 'Rel', 'Roster', 'Router', 'Schedule', 'Season', 'Sim', 'Squad', 'StaffC', 'Store', 'Trade', 'Transfer', 'UI', 'World'] as const;
export function link(env: Env) { $ = env; flags.neg = true; }

// ---------- js/negotiate.js ----------
export const Neg: Dict = {
  KIND: { tough: ['강경', 4, .03, .2], normal: ['무난', 5, 0, .3], kind: ['우호', 6, -.04, .4] }, // 이름 · 인내심 · 요구 기준 · 양보 폭
  KO1: ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신'],
  KO2: ['민수', '지훈', '현우', '성진', '재원', '동현', '태영', '승호', '준혁', '상우', '영민', '도윤'],
  EN1: ['Daniel', 'Lucas', 'Marco', 'Thomas', 'Kevin', 'Jonas', 'Alex', 'Ryan', 'Leo', 'Chris'],
  EN2: ['Weber', 'Laurent', 'Novak', 'Hansen', 'Ruiz', 'Fischer', 'Moreau', 'Clark', 'Berg', 'Costa'],
  CN1: ['王', '李', '张', '刘', '陈', '杨', '赵', '黄'],
  CN2: ['磊', '伟', '杰', '涛', '鹏', '超', '浩', '宇'],
  AGENCY: ['넥스트레벨', 'GG 매니지먼트', 'P1 에이전시', '스타필드 스포츠', '라인업 엔터', '블루포인트'],

  pick(a: string[], r: number) { return a[Math.floor(r * a.length) % a.length]; },
  agent(p: Player) {
    const r = (k: number | string) => $.G.rand(p.id, 'ag' + k), x = r('k');
    const kind = x < .3 ? 'tough' : x < .8 ? 'normal' : 'kind';
    const name = p.nation === 'South Korea' ? this.pick(this.KO1, r(1)) + this.pick(this.KO2, r(2))
      : p.nation === 'China' ? this.pick(this.CN1, r(1)) + this.pick(this.CN2, r(2)) : `${this.pick(this.EN1, r(1))} ${this.pick(this.EN2, r(2))}`;
    return { name, kind, agency: this.pick(this.AGENCY, r(3)) };
  },
  TOP: { money: '연봉', play: '출전 시간', win: '우승할 수 있는 팀', home: '익숙한 리그에서 뛰는 것', loyal: '지금 팀과의 의리' },

  // 협상 상태 (저장): 같은 선수와 3일 안에 다시 열면 이어간다
  session(p: Player, mode: string) {
    const M = $.Contract.st(), my = $.Roster.team(), old = M.neg[p.id];
    if (old && old.cool && old.cool > $.Clock.today()) return old;
    if (old && !old.done && !old.cool && $.Fmt.daysBetween(old.date, $.Clock.today()) <= 3 && old.mode === mode) return old;
    if (this.held(old) && old.mode === mode) return old;                                       // 합의했지만 아직 사인 전
    if (old && old.pending && old.mode === mode) return old;                                   // 다른 제안과 함께 검토 중
    if (old && old.lost && old.mode === mode && $.Player.find(p.id) && $.Player.find(p.id)!.p.free && $.Fmt.daysBetween(old.date, $.Clock.today()) <= 3) return old;
    const A = this.agent(p), W = this.wants(p), K = this.KIND[A.kind];
    const hit = $.Player.find(p.id), cur = hit && !p.free ? $.Contract.of(p, hit.t) : null;
    // 시기: 계약이 많이 남은 재계약은 급할 게 없고, 다른 팀이 계약 기간 중인 선수에게 제안할 수는 없다 (만료 60일 안 · 스토브리그에만 관심이 붙는다)
    const left = mode === 'renew' && cur && cur.end ? $.Fmt.daysBetween($.Clock.today(), cur.end) : null, stove = $.Market.stove($.Clock.today());
    const phase = mode === 'renew' ? (left == null || left <= 90 ? 'late' : left > 400 ? 'early' : 'mid') : mode === 'fa' ? (stove ? 'stove' : 'season') : 'transfer';   // 만료 임박은 남은 기간으로만 (예전에는 스토브리그면 2년 남은 계약도 '만료가 얼마 안 남았다'고 했다)
    const rivals = mode === 'transfer' ? 0 : mode === 'fa' && $.Market.rivals(p.id) ? $.Market.rivals(p.id) : mode === 'renew' ? (phase === 'late' ? Math.floor($.G.rand(p.id + $.Clock.year(), 'riv') * (W.s >= 75 ? 4 : 2)) : 0) : 1 + Math.floor($.G.rand(p.id + $.Clock.year(), 'riv') * (W.s >= 75 ? 4 : 2));
    // 요구 연봉: 계약 엔진(js/deal.js Deal.ask) — AI 구단과 같은 계산 (명성 · 리그 · 전력 · 선호 구단 · 의리 · 수상 경력)
    let ask = $.Deal.ask(p, my, mode === 'renew' ? 'renew' : 'fa', { phase, cur });
    // 실제 경쟁 제안이 있으면(FA · 사전 계약) 최고 제안 × (1.04 + 강경 웃돈 + 경쟁 수 최대 +6%)보다는 낮추지 않는다
    { const R0 = (mode === 'fa' || mode === 'pre') && typeof $.Market !== 'undefined' ? ($.Market.fa()[p.id] || []).map((o: any) => $.Market.pay(p, o)).filter((v: any) => v > 0) : [];
      if (R0.length) ask = Math.max(ask, Math.max(...R0) * (1.04 + Math.max(0, K[2]) * 2 + .02 * Math.min(3, R0.length))); }
    const disc = mode === 'renew' ? 0 : $.Fame.discount(my, p);                                   // (첫인사 문구용) 명문 할인
    const P = typeof $.Persona !== 'undefined' ? $.Persona.of(p) : null, likes = P && $.Persona.likes(p, my);
    // 아예 이야기하지 않는 경우 (AI 구단도 같은 기준: js/persona.js refuses)
    const no = mode !== 'renew' ? $.Persona.refuses(p, my) : null;
    if (no) {
      const fav = $.Persona._fav, homeLg = p.nation === 'South Korea' ? 'LCK' : 'LPL', club = P.club && $.App.db.teams.find((x) => x.id === P.club);
      const txt = (({
        homecoming: `솔직하게 말씀드리겠습니다. 선수는 ${fav ? fav.short : '친정팀'} 복귀를 가장 먼저 생각하고 있습니다. 그쪽 이야기가 정리되기 전에는 다른 팀과 조건을 논의하지 않겠다고 합니다.`,
        oneclub: `선수는 ${club ? club.short : '원 소속팀'}과의 이야기를 먼저 마무리하고 싶어 합니다. 지금은 다른 팀 제안을 듣지 않겠다고 합니다.`,
        home: `선수가 아직 해외 진출은 생각하지 않고 있습니다. 스토브리그 초반에는 ${homeLg} 팀들 이야기만 들어 보겠다고 합니다.`,
        win: `돌려 말하지 않겠습니다. 선수는 다음 시즌 우승을 노릴 수 있는 팀을 원합니다. 지금 ${my.short} 전력으로는 선수를 설득하기 어렵습니다.`,
      }) as Dict)[no];
      const S = M.neg[p.id] = { pid: p.id, mode, date: $.Clock.today(), patience: 0, max: K[1], ask: 0, ask0: 0, rivals, asked: {}, log: [] as any[], rounds: 0, done: true, refused: no };
      S.log.push({ who: 'agent', text: `${my.name} 측 연락 감사합니다. ${p.name} 선수 에이전트 ${A.name}(${A.agency})입니다.\n\n${txt}` });
      return S;
    }
    const hon = typeof $.Awards !== 'undefined' ? $.Awards.best(p) : null;   // (첫인사 문구용) 수상 경력 — 연봉 보정은 Deal.ask
    { const tr = $.Contract.tier(p), fl = tr === 'first' ? $.Contract.MIN.first : $.Contract.MIN[tr] * ($.Contract.LG[my.league] || .8);   // 최저 연봉은 1군 · 2군 · 아카데미별 (2군 · 아카데미도 같은 협상 화면을 쓴다)
      ask = $.Contract.r1(Math.min($.Fame.cap(my.league), Math.max(fl, ask))); }   // LPL 개인 연봉 상한
    const S = M.neg[p.id] = { pid: p.id, mode, date: $.Clock.today(), patience: K[1], max: K[1], ask, ask0: ask, rivals, asked: {}, log: [] as any[], rounds: 0 };
    const opening = `${my.name} 측 연락 감사합니다. ${p.name} 선수 에이전트 ${A.name}(${A.agency})입니다.\n\n`
      + (mode === 'renew' ? ({
          early: `계약이 아직 ${Math.round(left! / 30)}개월 남았는데 벌써 연장 이야기라니 반갑네요. 서두를 이유는 없으니, 미리 묶어 두시려면 그만한 대우가 필요합니다. `,
          mid: `계약이 ${left != null ? `${Math.max(1, Math.round(left / 30))}개월` : ''} 남아 있어서 ${stove ? '스토브리그라도 ' : ''}차분히 이야기할 수 있겠네요. `,
          late: (left != null && left <= 0 ? '계약이 오늘 끝납니다. ' : `계약 만료가 ${left != null ? `${left}일` : '얼마 안'} 남았습니다. `) + (rivals ? '다른 팀들도 연락을 해 오고 있어서 시간이 많지는 않습니다. ' : ''),
        } as Dict)[phase] + this.stanceLine(p, my) : mode === 'fa' && phase === 'season' ? `시즌 중이라 선수도 빨리 뛸 팀을 정하고 싶어 합니다. ` : mode === 'fa' && rivals ? `스토브리그라 여러 팀이 선수에게 관심을 보이고 있습니다. ` : mode === 'transfer' ? `바이아웃 조항 이야기는 들었습니다. 선수도 ${my.short} 이적에 관심이 있습니다. ` : `선수는 새 팀을 찾고 있고, ${rivals}개 팀과 이야기 중입니다. `)
      + (disc >= .03 ? `${my.short}에서 뛸 수 있다면 연봉은 어느 정도 양보할 수 있습니다. ` : '')
      + (likes ? (P.favCoach.length && !P.fav.includes(my.id) ? '선수가 이 팀 코치진과 꼭 함께하고 싶어 합니다. ' : P.tag === 'oneclub' ? `선수는 ${my.short}에서 커리어를 끝내고 싶어 합니다. ` : `선수에게 ${$.Sim.josa(my.short, '은', '는')} 특별한 팀입니다. `) : '')
      + (hon ? `선수는 ${hon.label} 경력이 있습니다. 그에 맞는 대우를 기대합니다. ` : '')
      + `연봉은 최소 ${$.Player.money(ask)} 원, 계약 기간은 ${W.years}년을 생각하고 있습니다.${W.role === 'starter' && W.s >= 65 ? ' 주전으로 뛰는 것도 중요합니다.' : ''}`;
    S.log.push({ who: 'agent', text: opening });
    return S;
  },

  // 재계약 첫마디의 선수 입장: 실제 재계약 입장(js/persona.js stance)과 같은 말 (예전에는 늘 '남는 쪽을 먼저 생각'이라고 했다)
  stanceLine(p: Player, my: Team) {
    const st = $.Persona.stance(p, my); if (!st) return '';
    const why = st.why.length ? st.why.join(', ') : '';
    return (({
      early: `선수는 ${my.short}에 남고 싶어 합니다. 조건만 무난하면 오래 끌 생각은 없습니다. `,
      cond: st.cond && st.cond.promise ? `선수는 남을 생각이 있지만, 주전으로 뛰는 게 보장돼야 합니다. ` : st.cond && st.cond.rel ? '선수가 남기 전에 감독님과 먼저 이야기를 나누고 싶어 합니다. ' : `선수는 남을 생각이 있습니다. 다만 그에 맞는 대우를 원합니다. `,
      market: `솔직히 말씀드리면, 선수는 계약이 끝나면 시장에서 평가를 받아 보고 싶어 합니다${why ? ` (${why})` : ''}. 지금 붙잡으시려면 웃돈이 필요합니다. `,
      leave: `돌려 말하지 않겠습니다. 선수는 이번 계약을 끝으로 떠날 생각이 큽니다${why ? ` (${why})` : ''}. 그 부분이 풀리지 않으면 재계약은 어렵습니다. `,
      retire: `선수가 ${st.why.includes('병역') ? '병역 문제로' : '은퇴를 두고'} 고민하고 있습니다. 긴 계약은 부담스러워합니다. `,
    }) as Dict)[st.k] || '';
  },

  say: {
    accept: ['좋습니다. 이 조건이면 선수도 만족할 겁니다. 서류를 준비하겠습니다.', '선수와 통화했습니다. 이 조건으로 사인하겠다고 합니다.'],
    counter: ['거의 다 왔습니다. 다만 몇 가지는 조정이 필요합니다.', '선수 측 입장을 정리해서 말씀드리겠습니다.', '생각보다 차이가 크진 않네요. 조금만 더 맞춰 주시죠.'],
    low: ['솔직히 이 제안은 진지하게 받아들이기 어렵습니다.', '선수 가치를 너무 낮게 보시는 것 같습니다. 이런 식이면 오래 이야기하기 힘듭니다.'],
    quit: ['더 이야기해 봐야 서로 시간 낭비일 것 같습니다. 협상은 여기까지 하겠습니다.'],
    why: {
      money: (a: any) => `연봉은 ${$.Player.money(a)} 원은 돼야 합니다.`,
      years: (a: any, W: any) => `계약 기간은 ${W.years}년을 원합니다.`,
      teamopt: () => '구단 옵션은 선수에게 불리해서 받기 어렵습니다.',
      wantopt: (a: any, W: any) => `${W.years}+1년처럼 1년 연장 선수 옵션을 넣어 주셨으면 합니다.`,
      role: () => '주전 보장 없이는 선수가 망설입니다.',
      // 재계약 입장: 예전에는 감점만 하고 이유를 말하지 않아, 에이전트가 같은 연봉만 되풀이했다 (베타 제보)
      market: () => '선수가 시장에서 평가를 받아 보고 싶어 합니다. 조건이 확실히 좋아야 남습니다.',
      leave: (a: any, W: any, st: any) => `솔직히 선수가 팀을 떠날 생각이 큽니다${st && st.why ? ` (${st.why})` : ''}.${st && st.why && st.why.includes('출전 기회') ? ' 주전 보장을 약속하시면 이야기가 달라질 수 있습니다.' : ' 연봉을 꽤 올려야 마음을 돌릴 수 있습니다.'}`,
      retire: () => '선수가 은퇴를 고민하고 있습니다. 연봉으로 마음을 돌리기는 어렵습니다.',
    },
  },
  offerText(o: any) {
    return [`연봉 ${$.Player.money(o.salary)} 원 · ${$.Contract.term(o.years, o.option)}`,
      o.signing ? `계약금 ${$.Player.money(o.signing)} 원` : '', o.promise && o.promise !== 'none' ? $.Contract.PROMISE[o.promise] : '',
      (o.bonus || []).length ? `보너스: ${o.bonus.map((b: any) => typeof $.Bonus !== 'undefined' ? `${$.Bonus.label(b)} ${$.Player.money($.Bonus.amount(o.salary, b))} 원` : $.Contract.BONUS[b]).join(', ')}` : '', o.prot ? '유망주 보호 · 고액 바이아웃' : o.core ? '핵심 플랜 계약 (바이아웃 없음)' : o.buyout ? `바이아웃 ${$.Player.money(o.buyout)} 원` : '바이아웃 없음'].filter(Boolean).join('\n');
  },

  // 질문 (협상마다 한 번씩)
  QUESTIONS: [['top', '가장 중요하게 보는 게 뭡니까?'], ['rivals', '다른 팀 제안이 있습니까?'], ['years', '계약 기간과 옵션은 어떻게 생각합니까?'], ['role', '역할은 어떻게 생각합니까?']],
  answer(p: any, S: any, q: any) {
    const W = this.wants(p), A = this.agent(p);
    S.asked[q] = true;
    S.log.push({ who: 'me', text: this.QUESTIONS.find((x: string[]) => x[0] === q)[1] });
    const top = Object.entries(W.w).filter(([k]: any) => S.mode === 'renew' || k !== 'loyal').sort((a: any, b: any) => b[1] - a[1]);   // 다른 팀 선수에게 '지금 팀과의 의리'가 제일 중요하다고 하면 모순
    const txt = ({
      top: `선수가 가장 중요하게 보는 건 ${this.TOP[top[0]![0]]}이고, 그다음은 ${this.TOP[top[1]![0]]}입니다.`,
      rivals: S.mode === 'renew' && !S.rivals && !$.Market.stove($.Clock.today()) ? '계약 기간 중이라 다른 팀이 정식으로 제안할 수는 없죠. 관심을 보인다는 이야기는 들립니다만.' : S.rivals ? (A.kind === 'tough' ? `${S.rivals + 1}개 팀이 구체적인 조건을 보내왔습니다. 시간이 많지 않습니다.` : `${S.rivals}개 팀이 관심을 보이고 있습니다.`) : (A.kind === 'tough' ? '그건 말씀드리기 곤란합니다.' : '아직 구체적인 제안은 없습니다.'),
      years: `${W.years}년을 원합니다. ${W.opt === 'player' ? `${W.years}+1년이라면 연장 선택권(+1년)은 선수가 갖는 조건이어야 합니다.` : W.opt === 'any' ? '+1년 옵션은 크게 상관없습니다.' : '+1년 구단 옵션은 가능하면 피하고 싶습니다.'}`,
      role: W.role === 'starter' && W.s >= 65 ? '선수는 주전으로 뛰길 원합니다. 약속해 주시면 큰 힘이 될 겁니다.' : '경쟁은 각오하고 있습니다. 기회만 주시면 됩니다.',
    } as Dict)[q];
    S.log.push({ who: 'agent', text: txt });
  },

  // ---------- 채팅 창 ----------
  can(p: Player, mode: string) {
    if ($.App.state.unemployed) return '무직 상태에서는 구단 업무를 볼 수 없습니다. 커리어 › 다른 팀 보기에서 새 팀을 구하세요.';
    const hit = $.Player.find(p.id); if (!hit) return '선수를 찾을 수 없습니다.';
    if (mode === 'transfer') { const b = $.Transfer.open$(p.id); if (!b || b.status !== 'agreed') return '바이아웃 조항이 있는 선수만 계약 기간 중에 데려올 수 있습니다.'; }
    if (mode === 'fa' && !p.free && !($.Player.days(p)! < 0)) return `계약 기간 중인 선수입니다. 계약이 끝나는 ${p.contractEnd ? p.contractEnd.replace(/-/g, '.') : '-'} 이후에 협상할 수 있습니다.`;
    const S = $.Contract.st().neg[p.id];
    if (S && S.cool && S.cool > $.Clock.today()) return `협상이 결렬됐습니다. ${S.cool.replace(/-/g, '.')}부터 다시 협상할 수 있습니다.`;
    return null;
  },
  open(pid: string, mode: string = 'renew') {
    const hit = $.Player.find(pid); if (!hit) return;
    const { p, t } = hit;
    if (p.role === 'COACH') return mode === 'renew' && $.Player.isMine(t) ? this.renewCoach(p, t) : this.sheet(p, t, mode);
    if ($.App.state.unemployed) { $.UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다. 커리어 › 다른 팀 보기에서 새 팀을 구하세요.', 3500); return; }
    const no = this.can(p, mode); if (no) { $.UI.toast(no, 3200); return; }
    this.table(p, t, mode);
  },
  table(p: Player, t: Team, mode: string) { const S = this.session(p, mode); openNegotiation(this, p, t, mode, S, this.start(p, mode, S)); },

  // ---------- 협상 테이블의 계산 (화면: ui/react/screens/recruit/Negotiation.tsx) ----------
  // 처음 보이는 우리 제안과 고를 수 있는 폭. 이어 하는 협상이면 지난 제안 그대로
  start(p: Player, mode: string, S: any) {
    const W = this.wants(p), my = $.Roster.team(), prev = S.deal || S.bid, life = $.Life.maxYears(p);
    const maxY = life != null ? Math.max(1, Math.min(3, life)) : 3, canProt = mode === 'renew' && $.Prospect.can(p);
    const canCore = p.free || mode !== 'renew' || (p.level || 'first') === 'first';   // 핵심 플랜은 1군 선수만 (0.4.0: 2군 · 아카데미에 핵심 플랜을 걸어 바이아웃을 막는 꼼수 — 2군 유망주는 유망주 보호로)
    const starterHere = !my.players.some((x) => x !== p && x.role === p.role && !x.sub && $.Contract.score(x, my) > $.Contract.score(p, my) + 2);
    const o = prev ? { ...prev, bonus: [...(prev.bonus || [])] } : { salary: S.ask, years: Math.min(maxY, W.years), option: null, signing: 0, promise: 'none', core: starterHere && $.Contract.tier(p) === 'first', prot: false, buyout: null, bonus: [] };
    if (o.years > maxY) o.years = maxY;
    if (this._preProt === p.id && canProt && !prev) { o.prot = true; o.core = false; }   // 계약 현황의 '보호 계약' 버튼으로 열면 유망주 보호를 미리 고른다
    this._preProt = null;
    if (!canCore && o.core) o.core = false;
    if (!o.core && !o.prot && !o.buyout) o.buyout = this.boSuggest(p, o);
    return { o, maxY, canProt, canCore };
  },
  boSuggest(p: Player, o: any) { const my = $.Roster.team(); return $.Contract.r1($.Contract.boSuggest(p, my, { salary: o.salary || 1, end: $.Contract.addYears($.Contract.seasonEnd(my), o.years || 1) })); },
  // 판정에 넣는 모양: 핵심 플랜 · 유망주 보호에는 적어 둔 바이아웃이 없다
  protRaise() { return $.Prospect.RAISE; },
  asBid(o: any) { return { ...o, buyout: o.core || o.prot ? null : o.buyout }; },
  // 조건마다 에이전트 요구에 맞는지 (true · false · 아직 모름 null)
  fits(p: Player, S: any, o: any, maxY: number, cond: any) {
    const W = this.wants(p);
    return {
      salary: o.salary >= this.needSalary(p, S, this.asBid(o)) - .05 && !(cond && cond.salary && o.salary < cond.salary),
      years: o.years === Math.min(maxY, W.years),
      option: S.asked.years || S.rounds > 0 ? !((W.opt === 'player' && o.option !== 'player') || (o.option === 'team' && W.opt !== 'any')) : null,
      promise: !(W.role === 'starter' && W.s >= 65 && o.promise !== 'starter'),
    };
  },
  // 에이전트 반응: [한 마디, 색, 막대 %]
  mood(p: Player, S: any, o: any) {
    if (S.refused) return ['대화 거절', 'bad', 0];
    if (S.cool) return ['결렬', 'bad', 0];
    if (S.done && S.deal) return ['합의', 'good', 100];
    const R = this.judge(p, S, this.asBid(o)), r = R.u / R.need;
    return [...(r >= 1 ? ['받아들일 만함', 'good'] : r >= .93 ? ['조금 모자람', 'warn'] : r >= .8 ? ['차이가 큼', 'warn'] : ['어림없음', 'bad']), Math.max(4, Math.min(100, (r - .6) / .4 * 100))];
  },
  // 이 선수가 받은 다른 팀 제안 (금액 높은 순)
  rivalOffers(p: Player) { return ($.Market.fa()[p.id] || []).map((x: any) => ({ t: $.App.db.teams.find((y) => y.id === x.team), v: $.Contract.r1($.Market.pay(p, x)) })).filter((x: any) => x.t).sort((a: any, b: any) => b.v - a.v); },

  // 합의 후 사인 대기: 이 기간에는 다른 팀이 데려가지 않는다. 지나면 합의가 무효
  HOLD: 3,
  held(S: any) { return !!(S && S.done && S.deal && !S.signed && !S.lapsed && S.hold && S.hold >= $.Clock.today()); },
  // 사인할 수 있는 상태인지 (그사이 다른 팀과 계약했거나 이적 합의가 깨졌으면 불가)
  signable(p: Player, t: Team, S: any, mode: string) {
    if (!this.held(S)) return '합의 기한이 지났습니다. 다시 협상해야 합니다.';
    if (mode === 'fa' && !p.free && !($.Player.days(p)! < 0)) return `${$.Sim.josa(p.name, '은', '는')} 이미 ${$.Sim.josa(t.short, '과', '와')} 계약했습니다.`;
    if (mode === 'transfer') { const b = $.Transfer.open$(p.id); if (!b || b.status !== 'agreed') return '구단 간 이적 합의가 유효하지 않습니다.'; }
    if (mode === 'renew' && !$.Player.isMine(t)) return `${$.Sim.josa(p.name, '은', '는')} 이미 팀을 떠났습니다.`;
    // 연봉 예산: 이 계약으로 선수단 연봉이 예산의 65%를 넘으면 이사회 승인이 필요하다.
    //   조금(예산의 5% 안) 넘으면 이사회 신뢰가 55 이상일 때 마지못해 승인(신뢰 -2), 그보다 많이 넘으면 신뢰 75 이상이어야 승인(신뢰 -5)
    const my = $.Roster.team(), cur = mode === 'renew' && !p.free ? $.Contract.of(p, t).salary : 0, after = $.Club.wageRoom(my) + cur - ((S.deal || {}).salary || 0), B = $.Club.budget(my), trust = $.World.rel().board;
    if (after < 0 && !(mode === 'renew' && ((S.deal || {}).salary || 0) <= cur)) {
      const need = after >= -B * .05 ? 55 : 75;
      if (trust < need) return `이사회가 예산 초과 계약을 승인하지 않았습니다. 이 계약이면 연봉 예산을 ${$.Player.money(-after)} 원 넘습니다. 다른 선수를 내보내 여유를 만들거나 연봉을 낮춰 주세요.`;
      S._overBudget = need === 55 ? 2 : 5;
    }
    return null;
  },

  // 사인: 계약 기록 · 계약금 장부 · 메시지
  finish(p: Player, t: Team, S: any, mode: string) {
    const no = this.signable(p, t, S, mode); if (no) { $.UI.toast(no, 3200); return false; }
    if (mode === 'transfer') {   // 바이아웃 지급: 선수와 합의한 뒤 마지막에 (구단은 거절할 수 없다)
      const b = $.Transfer.open$(p.id), fee = b ? b.fee : 0, bal = typeof $.Fin !== 'undefined' ? $.Fin.bal($.Roster.team()) : 999;
      if (fee > bal + $.Club.budget($.Roster.team()) * .1) { $.UI.toast(`구단 잔고(${$.Player.money(Math.max(0, bal))} 원)로는 바이아웃 ${$.Player.money(fee)} 원을 낼 수 없습니다.`, 3800); return false; }
      if (!confirm(`${t.short}에 바이아웃 ${$.Player.money(fee)} 원을 지급하고 ${p.name} 영입을 확정할까요?\n\n(구단 잔고 ${$.Player.money(bal)} 원)`)) return false;
    }
    const my = $.Roster.team(), o = S.deal, cur = !p.free ? $.Contract.of(p, t) : null;
    const fee = mode === 'transfer' ? ($.Transfer.open$(p.id) || {}).fee : 0;
    // 계약 기간은 이번 시즌부터 센다 (예전에는 재계약 때 남은 계약 끝에 덧붙여, 여러 번 재계약하면 2035년처럼 끝없이 늘었다). 남은 기간보다 짧아지지는 않는다
    const end = mode === 'renew' ? $.Contract.renewEnd(my, o.years, cur && cur.end) : $.Contract.addYears($.Contract.seasonEnd(my), o.years);
    if (S._overBudget) { $.World.apply({ board: -S._overBudget }, {}); $.Inbox.push({ from: { name: '이사회', role: 'board' }, subject: '예산 초과 계약 승인', body: `${$.Sim.josa(p.name, '과', '와')}의 계약은 연봉 예산을 넘지만 이번에는 승인했습니다. 앞으로 지출을 줄여 주시기 바랍니다.` }); S._overBudget = 0; }
    if (mode === 'transfer') $.Transfer.complete(p.id);
    $.Contract.sign(p.id, my.id, { salary: o.salary, end, option: o.option, core: o.core !== false, buyout: o.core === false ? (o.buyout || (o.prot ? $.Contract.boSuggest(p, my, { salary: o.salary, end }) : null)) : null, promise: o.promise, bonus: o.bonus, signing: o.signing, years: o.years });
    if (mode === 'transfer') { const from = $.App.db.teams.find((x) => x.id === t.id); $.Inbox.push({ from: { name: `${t.short} 단장`, role: 'board' }, subject: `${t.short}: ${p.name} 바이아웃 수령 확인`, body: `바이아웃 ${$.Player.money(fee || 0)} 원을 받았습니다. 계약서 조항대로 이적을 허락합니다. ${p.name} 선수의 앞날을 응원합니다.` }); void from; }
    if (p.gen && $.Squad.gen()[p.id]) { $.Squad.gen()[p.id].contractEnd = end; $.Squad.apply(); }   // 아카데미 출신(생성 유스): 계약 만료일은 유스 기록에
    if (typeof $.Prospect !== 'undefined' && mode === 'renew') { if (o.prot) { if (!$.Prospect.st()[p.id] && typeof $.Rel !== 'undefined') $.Rel.add(p.id, 3, '유망주 보호 계약'); $.Prospect.lock(p); } else delete $.Prospect.st()[p.id]; }
    if (o.signing) $.World.ledger().push({ date: $.Clock.today(), label: `${p.name} 계약금`, amount: -Math.round(o.signing * 1e8) });
    if (o.promise === 'starter' || o.promise === 'rotation') ($.App.state.promises ||= []).push({ pid: p.id, kind: o.promise, date: $.Clock.today(), due: end, src: 'contract' });
    S.done = true; S.signed = true;
    $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: mode === 'renew' ? `${p.name} 재계약 완료` : `${p.name} 영입 완료`,
      body: `${$.Sim.josa(p.name, '과', '와')} 계약을 마쳤습니다. 오피셜은 내일 발표됩니다.\n\n${this.offerText(o)}\n계약 만료: ${$.Contract.label({ end, option: o.option })}` });
    const lbl = $.Contract.label({ end, option: o.option });
    $.Market.post(mode === 'renew' ? `[오피셜] ${my.short}, ${$.Sim.josa(p.name, '과', '와')} 재계약` : `[오피셜] ${p.name}, ${my.short} 입단`,
      mode === 'renew' ? `${$.Sim.josa(my.name, '이', '가')} ${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '과', '와')} 재계약했습니다. 계약은 ${lbl}까지입니다.`
        : mode === 'transfer' ? `${$.Sim.josa(my.name, '이', '가')} ${t.name}의 ${$.G.ROLE_KO[p.role] || ''} ${p.name}의 바이아웃 ${$.Player.money(fee || 0)} 원을 지급하고 영입했습니다. 계약은 ${lbl}까지입니다.`
        : `FA ${$.Sim.josa(p.name, '이', '가')} ${$.Sim.josa(my.name, '과', '와')} 계약했습니다. 계약은 ${lbl}까지입니다.`, p.id, 1);
    $.UI.toast(mode === 'renew' ? `${p.name} 재계약 완료` : `${p.name} 영입 완료`);
    return true;
  },

  // ---------- 코칭스태프 ----------
  // FA 코치 영입: 계약서 한 장. 요구 연봉 이상이면 사인한다
  sheet(p: Player, t: Team, mode: string) {
    if ($.App.state.unemployed) { $.UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다. 커리어 › 다른 팀 보기에서 새 팀을 구하세요.', 3500); return; }
    const my = $.Roster.team();
    if (mode === 'fa') {
      const no = this.can(p, mode); if (no) { $.UI.toast(no, 3200); return; }
      if ((my.staff || []).length + $.CoachMkt.pending() >= $.StaffC.MAX) { $.UI.toast(`코칭스태프는 ${$.StaffC.MAX}명까지입니다 (합류 예정 포함). 먼저 자리를 비우세요.`, 3500); return; }
    }
    const cur = !p.free ? $.Contract.of(p, t) : null;
    const ask = $.Contract.r1(Math.max($.Contract.pay(p, $.Contract.score(p, t), my.league) * 1.05, cur ? cur.salary : 0)), what = mode === 'renew' ? '재계약' : '계약';
    openCoachContract({ title: `${p.name} — ${what} (코칭스태프)`, now: cur && cur.salary, ask }, (salary, yrs) => {
      const sal = $.Contract.r1(salary);
      if (sal < ask * .97) { $.UI.toast(`${p.name} 측이 거절했습니다. ${$.Player.money(ask)} 원은 받아야 한다고 합니다.`, 3200); return false; }
      if (this.tooMuch(sal, ask)) return false;
      const end = mode === 'renew' ? $.Contract.renewEnd(my, yrs, cur && cur.end) : $.Contract.addYears($.Contract.seasonEnd(my), yrs);
      const deal = { salary: sal, end, years: yrs, option: null, bonus: [], core: true, buyout: null };
      // 코치의 소속은 코치 장부(StaffC)가 정한다. 예전에는 선수처럼 계약서만 써서, 계약이 끝난 다른 팀 코치가 원래 팀에 남고 우리가 쓴 연봉이 그 팀 장부에 들어갔다
      if ($.Player.isMine(t)) $.Contract.sign(p.id, my.id, deal); else $.StaffC.move(p, t.id, my.id, deal);
      $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} ${what} 완료`, body: `${$.Sim.josa(p.name, '과', '와')} 연봉 ${$.Player.money(sal)} 원, ${yrs}년 계약을 맺었습니다. 오피셜은 내일 발표됩니다.` });
      $.Market.post(mode === 'renew' ? `[오피셜] ${my.short}, ${$.Sim.josa(p.name, '과', '와')} 재계약` : `[오피셜] ${p.name}, ${my.short} 입단`, `${$.Sim.josa(my.name, '이', '가')} 코치 ${$.Sim.josa(p.name, '과', '와')} ${yrs}년 계약을 맺었습니다.`, p.id, 1);
      $.UI.toast('계약을 마쳤습니다'); $.Router.go($.Router.current());
      return true;
    });
  },
  // 요구액의 3배가 넘는 연봉은 이사회가 막는다 (0을 잘못 붙인 계약 방지)
  tooMuch(v: number, ask: number) { const max = $.Contract.r1(ask * 3); if (v <= max) return false; $.UI.toast(`이사회가 승인하지 않았습니다. 요구 연봉의 3배(${$.Player.money(max)} 원)까지만 제시할 수 있습니다.`, 3500); return true; },
  // 우리 코치 재계약: 협상 테이블 모양 (연봉 · 기간만)
  renewCoach(p: Player, t: Team) {
    const my = $.Roster.team(), cur = $.Contract.of(p, t);
    if ($.App.state.unemployed) { $.UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다.', 3000); return; }
    const ask = $.Contract.r1(Math.max($.Contract.pay(p, $.Contract.score(p, t), my.league) * 1.05, cur.salary || 0));
    openCoachRenewal(p, t, cur, ask, (o) => {
      if (o.salary < ask * .97) { $.UI.toast(`${p.name} 코치가 ${$.Player.money(ask)} 원은 받아야 한다고 합니다.`, 3000); return false; }
      if (this.tooMuch(o.salary, ask)) return false;
      const end = $.Contract.renewEnd(my, o.years, cur.end);
      $.Contract.put(p.id, { ...cur, salary: o.salary, end, years: o.years, core: true, buyout: null }, 'renew'); p.contractEnd = end; $.Squad.apply();
      $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} 코치 재계약 완료`, body: `${p.name} 코치와 연봉 ${$.Player.money(o.salary)} 원, ${o.years}년 계약을 맺었습니다. 계약은 ${end.replace(/-/g, '.')}까지입니다.` });
      $.UI.toast('코치 재계약을 마쳤습니다');
      return true;
    });
  },
};

// js/negotiate.js 자리
export function install1() {

// 합의만 하고 사인하지 않은 계약: 마지막 날 알리고, 기한이 지나면 무효
$.Engine.on((today: string) => {
  Object.values($.Contract.st().neg || {}).forEach((S: any) => {
    if (!S.done || !S.deal || S.signed || S.lapsed || !S.hold) return;
    const hit = $.Player.find(S.pid); if (!hit) return;
    if (S.hold === today) $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${hit.p.name} 계약서 사인 마감 오늘`, priority: 'todo', ctx: { pid: S.pid, player: hit.p.name },
      body: `${hit.p.name} 측과 합의한 계약서에 아직 사인하지 않았습니다. 오늘 안에 사인하지 않으면 합의가 무효가 됩니다.\n\n${Neg.offerText(S.deal)}`,
      choices: [{ label: '계약서에 사인', act: 'negSign', reply: '계약서에 사인했습니다.' }, { label: '사인하지 않는다', act: 'negDrop', reply: '합의를 없던 일로 했습니다.' }] });
    if (S.hold < today) { S.lapsed = true; $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${hit.p.name} 계약 합의 무효`, body: `기한 안에 계약서에 사인하지 않아 ${hit.p.name} 측과의 합의가 무효가 됐습니다. 다시 협상해야 합니다.` }); }
  });
});
$.Engine.ACTS.negSign = (m: any) => { const S = $.Contract.st().neg[m.ctx.pid], hit = $.Player.find(m.ctx.pid); if (S && hit && !Neg.finish(hit.p, hit.t, S, S.mode)) m.choices[0].reply = `${Neg.signable(hit.p, hit.t, S, S.mode) || '계약을 마무리하지 못했습니다.'}\n\n오늘 안에 문제를 풀면 협상 창에서 다시 사인할 수 있습니다.`; };   // 이사회가 막았는데도 '사인했습니다'라고 답하던 것
$.Engine.ACTS.negDrop = (m: any) => { const S = $.Contract.st().neg[m.ctx.pid]; if (S) S.lapsed = true; };
}
// js/negotiate3.js 자리
export function install3() {
(() => {
  if (typeof Neg === 'undefined') return;
  const M$ = (v: number) => $.Player.money(v), today = () => $.Clock.today();
  const R1 = (v: number) => Math.ceil(v * 10 - 1e-9) / 10;   // 역제안 연봉은 올림 (반올림으로 기준에 못 미치지 않게)

  // ================= 에이전트 대사 =================
  const pick = (arr: string[], seed: string) => arr[Math.floor($.G.rand(seed, 'ln') * arr.length) % arr.length];
  const L: Dict = {
    hi: { tough: ['{my} 측이군요. {p} 선수 에이전트 {a}({ag})입니다. 시간이 많지 않으니 본론부터 하죠.', '{a}입니다. {p} 선수 건이라면 조건부터 분명히 해 두겠습니다.'],
      normal: ['{my} 측 연락 감사합니다. {p} 선수 에이전트 {a}({ag})입니다.', '안녕하세요, {p} 선수를 맡고 있는 {a}({ag})입니다.'],
      kind: ['연락 주셔서 반갑습니다. {p} 선수 에이전트 {a}({ag})입니다. 좋은 이야기 나눴으면 합니다.', '{a}({ag})입니다. {p} 선수도 {my} 이야기를 반가워하더군요.'] },
    want: { tough: ['연봉 {ask} 원 아래로는 이야기하기 어렵습니다. 기간은 {y}년.', '최소 {ask} 원, {y}년입니다. 거기서 시작하죠.'],
      normal: ['연봉은 {ask} 원, 계약 기간은 {y}년 정도를 생각하고 있습니다.', '선수가 원하는 건 연봉 {ask} 원에 {y}년 계약입니다.'],
      kind: ['연봉은 {ask} 원 정도면 좋겠고, 기간은 {y}년을 생각하고 있습니다. 나머지는 함께 맞춰 보죠.', '{ask} 원, {y}년이면 선수도 기쁘게 사인할 겁니다.'] },
    role: ['주전으로 뛰는 것도 선수에게 중요합니다.', '출전 시간 이야기는 꼭 짚고 넘어가야 합니다.'],
    pre: ['계약이 {end}에 끝나는 건 알고 계시죠. 지금 팀과는 아직 정리된 게 없습니다. 조건이 좋으면 미리 약속할 수 있습니다.', '{end} 이후의 이야기라면 들어 보겠습니다. 다만 지금 팀에 알려지면 곤란하니 조용히 진행하죠.'],
    // 지난번 제안과 비교
    up: ['지난번보다 {d} 올리셨네요. 성의는 알겠습니다.', '조건을 올려 주신 건 선수에게 잘 전하겠습니다.', '{d} 올라온 건 의미가 있습니다.'],
    same: ['같은 조건을 다시 주셨네요. 이걸로는 달라지는 게 없습니다.', '지난번과 똑같은 제안입니다. 선수 측 생각도 그대로입니다.'],
    tweak: ['다른 조건을 손봐 주신 건 좋습니다.', '연봉 말고 다른 부분을 바꿔 주셨군요. 선수에게 의미가 있습니다.'],
    down: ['오히려 조건이 나빠졌습니다. 어떤 뜻인지 모르겠군요.', '지난번보다 낮은 제안입니다. 협상을 이어 가려는 건지 의문입니다.'],
    gap: {
      near: { tough: ['거의 다 왔습니다. 하지만 마지막 한 걸음은 그쪽 몫입니다.'], normal: ['거의 다 왔습니다. 조금만 더 맞춰 주시죠.', '차이가 크지 않네요.'], kind: ['정말 거의 다 왔어요. 조금만 더 힘써 주시면 됩니다.'] },
      mid: { tough: ['아직 차이가 있습니다.', '이 조건으로는 선수를 설득할 수 없습니다.'], normal: ['아직 몇 가지 차이가 있습니다.', '선수 측 입장을 정리해서 말씀드리겠습니다.'], kind: ['아직 거리가 좀 있지만 충분히 좁힐 수 있다고 봅니다.'] },
      far: { tough: ['솔직히 이 제안은 진지하게 받아들이기 어렵습니다.', '선수 가치를 너무 낮게 보시는군요. 이런 식이면 오래 못 갑니다.'], normal: ['차이가 꽤 큽니다. 선수가 실망할 것 같습니다.'], kind: ['음, 이 조건은 선수에게 전하기 조금 민망하네요.'] },
    },
    why: {
      money: ['연봉은 최소 {ask} 원은 돼야 합니다.', '연봉이 기대에 못 미칩니다 — {ask} 원 선은 맞춰 주셔야 합니다.'],
      years: ['기간은 {y}년을 원합니다.', '{y}년 계약이 선수에게 맞습니다.'],
      teamopt: ['구단 옵션은 선수에게 불리해서 받기 어렵습니다.'],
      wantopt: ['1년 연장 선택권은 선수가 갖고 싶어 합니다.', '+1년 선수 옵션을 넣어 주시면 좋겠습니다.'],
      role: ['주전 보장 없이는 선수가 망설입니다.', '출전 시간이 확실하지 않으면 어렵습니다.'],
      buyout: ['선수가 바이아웃 조항을 원합니다. 더 큰 무대로 갈 길은 열어 두고 싶어 합니다.'],
      market: ['선수가 시장 평가를 받아 보고 싶어 합니다. 그 마음을 돌릴 만한 조건이어야 합니다.'],
      leave: ['솔직히 선수가 떠날 생각이 큽니다. 마음을 돌리려면 확실한 무언가가 필요합니다.'],
      retire: ['선수가 은퇴를 고민 중입니다. 긴 계약은 부담스러워합니다.'],
    },
    propA: ['{sheet}이면 바로 사인하겠습니다.', '정리하면 {sheet}. 이 조건이면 됩니다.'],
    propB: ['지금 조건 그대로 가시려면 연봉을 {b} 원으로 맞춰 주셔야 합니다.', '아니면 다른 조건은 그대로 두고 연봉만 {b} 원으로 올려 주셔도 됩니다.'],
    rival: { tough: ['참고로 {teamS} 연봉 {v} 원을 제시했습니다.', '{team} 쪽은 이미 {v} 원을 불렀습니다. 서두르시는 게 좋을 겁니다.'], normal: ['다른 팀에서도 {v} 원 안팎의 제안이 와 있습니다.'], kind: ['다른 팀 제안도 있긴 하지만, 선수는 {my} 이야기를 먼저 듣고 싶어 합니다.'] },
    deal: { tough: ['좋습니다. 이 조건이면 받아들이죠. 서류를 보내 주십시오.'], normal: ['좋습니다. 이 조건이면 선수도 만족할 겁니다. 서류를 준비하겠습니다.', '선수와 통화했습니다. 이 조건으로 사인하겠다고 합니다.'], kind: ['정말 잘됐네요! 선수도 기뻐합니다. 서류 준비하겠습니다.'] },
    quit: { tough: ['여기까지 하죠. 시간 낭비입니다.'], normal: ['더 이야기해 봐야 서로 시간 낭비일 것 같습니다. 협상은 여기까지 하겠습니다.'], kind: ['아쉽지만 이번에는 여기까지인 것 같습니다. 다음에 좋은 인연이 있으면 좋겠네요.'] },
    patience: ['슬슬 인내심이 바닥나고 있습니다.', '다음 제안이 마지막 기회라고 생각해 주십시오.'],
  };
  const fill = (s: string, x: any) => s.replace(/\{(\w+)\}/g, (m: string, k: string) => x[k] ?? m);
  const sheetText = (o: any) => [`연봉 ${M$(o.salary)} 원`, `${o.years}년${o.option ? ` + ${$.Contract.OPT[o.option]}` : ''}`, o.promise && o.promise !== 'none' ? $.Contract.PROMISE[o.promise] : '', o.prot ? '유망주 보호' : o.core ? '핵심 플랜' : o.buyout ? `바이아웃 ${M$(o.buyout)} 원` : '', o.signing ? `계약금 ${M$(o.signing)} 원` : ''].filter(Boolean).join(' · ');
  const say = (p: Player, S: any, key: string, x: any = {}) => { const A = Neg.agent(p), src = L[key]; const arr = Array.isArray(src) ? src : src[A.kind] || src.normal; return fill(pick(arr, p.id + S.date + key + S.rounds + (S.log || []).length)!, x); };

  // ================= 선수 조건표 · 판정 =================
  // 계약 기간 허용 범위: 선호 ±1년 (병역 기한 · 3년 상한 안). 범위 안이면 감점 없음
  const yrsRange0 = (p: any, W: any) => { const mx = typeof $.Life !== 'undefined' && $.Life.maxYears(p) != null ? Math.max(1, Math.min(3, $.Life.maxYears(p))) : 3; const pref = Math.min(mx, W.years); return { pref, lo: Math.max(1, pref - ((p.age || 22) >= 27 ? 0 : 1)), hi: Math.min(mx, pref + 1), mx }; };
  const yrsRange = (p: Player, W: any) => $.Deal.range(p, W), buyCare = (p: Player) => $.Deal.buyCare(p);
  // 바이아웃을 원하는 선수: 야망이 크거나 커리어 우선 · 해외 진출 의향
  const buyCare0 = (p: any) => { const P = typeof $.Persona !== 'undefined' ? $.Persona.of(p) : null, amb = ((p.attributes || {}).hidden || {}).ambition || 11; return P && (P.tag === 'career' || P.tag === 'abroad') ? .7 : amb >= 15 ? .5 : 0; };
  // 판정 · 선수의 바람: 계약 엔진(js/deal.js) 그대로 — 우리 팀 기준. AI 구단도 같은 함수로 판단한다 (0.4)
  Neg.wants = function (p: Player) { return $.Deal.wants(p, $.Roster.team()); };
  Neg.judge = function (p: Player, S: any, o: any) {
    const R = $.Deal.judge(p, $.Roster.team(), o, { mode: S.mode === 'renew' ? 'renew' : 'fa', ask: S.ask, rounds: S.rounds, pitchU: S.pitchU });
    // 비전으로 마음을 돌린 계약은 2년까지: 선수는 약속이 지켜지는지 보고 다시 정하고 싶어 한다
    if (S.pitches && Object.values(S.pitches).some((x: any) => x.ok) && o.years > 2) { R.u -= .15; R.terms.vision = -.15; if (!R.why.includes('years')) R.why.push('years'); }
    return R;
  };



  // 이 조건표에서 합의에 필요한 연봉 (다른 조건은 그대로)
  // 지금 조건표 기준으로 실제 필요한 연봉 (화면의 '에이전트 요구'): 다른 조건을 맞추면 내려가고, 모자라면 올라간다
  Neg.needSalary = (p: Player, S: any, o: any) => { if (!S.ask) return 0; const R = Neg.judge(p, S, o), mul = o.prot && typeof $.Prospect !== 'undefined' ? $.Prospect.RAISE : 1; return Math.max(.1, R1(o.salary + (R.need - R.u) * S.ask * mul)); };
  const salaryFor = (p: Player, S: any, o: any, margin: number = .012) => { const R = Neg.judge(p, S, o), mul = o.prot && typeof $.Prospect !== 'undefined' ? $.Prospect.RAISE : 1; return R1(Math.max(o.salary, o.salary + (R.need + margin - R.u) * S.ask * mul)); };
  // 에이전트 역제안: A안 — 선수가 원하는 조건으로 고친 조건표, B안 — 우리 조건 그대로 + 필요한 연봉
  const counterOf = (p: Player, S: any, o: any) => {
    const W = Neg.wants(p), Y = yrsRange(p, W), st = S.mode === 'renew' && typeof $.Persona !== 'undefined' ? $.Persona.stance(p, $.Roster.team()) : null;
    const a: Dict = { ...o, bonus: [...(o.bonus || [])] };
    if (a.years < Y.lo || a.years > Y.hi) a.years = Y.pref;
    const vis = S.pitches && Object.values(S.pitches).some((x: any) => x.ok); if (vis && a.years > 2) a.years = 2;   // 비전 계약은 2년까지
    if (W.opt === 'player' && a.option !== 'player') a.option = 'player'; else if (a.option === 'team' && W.opt !== 'any') a.option = null;
    if ((W.role === 'starter' && W.s >= 65) || (st && st.cond && st.cond.promise)) a.promise = 'starter';
    if (buyCare(p) && a.core && !a.prot) { a.core = false; a.buyout = $.Contract.boSuggest(p, $.Roster.team(), { salary: a.salary, end: $.Contract.addYears($.Contract.seasonEnd($.Roster.team()), a.years) }); }
    a.salary = salaryFor(p, S, a); if (st && st.cond && st.cond.salary) a.salary = Math.max(a.salary, st.cond.salary);
    const b: Dict = { ...o, bonus: [...(o.bonus || [])] }; if (vis && b.years > 2) b.years = 2; b.salary = salaryFor(p, S, b); if (st && st.cond && st.cond.salary) b.salary = Math.max(b.salary, st.cond.salary);
    const same = a.years === b.years && a.option === b.option && a.promise === b.promise && a.core === b.core;
    return { a, b: same ? null : b };
  };

  // ================= 제안 → 에이전트 답 (예전 Neg.offer 대체) =================
  Neg.offer = function (p: Player, S: any, o: any) {
    const A = this.agent(p), K = this.KIND[A.kind], R = this.judge(p, S, o), my = $.Roster.team();
    S.rounds++;
    S.log.push({ who: 'me', text: this.offerText(o) });
    const eff = o.salary + (o.signing || 0) / o.years, prev = S.lastEff, prevU = S.lastU;
    S.lastEff = eff; S.lastU = R.u;
    if (R.u >= R.need && (S.mode === 'fa') && (S.pending || $.Market.bid(p, o) === 'wait')) {
      const up = !S.pending; S.pending = true; S.bid = o; S.date = today();
      const dl = $.Market.deadline(p), n = $.Market.rivals(p.id);
      S.log.push({ who: 'agent', text: up ? `좋은 조건입니다. 다만 선수가 ${n ? `다른 팀 ${n}곳의 제안도 받아 둔 상태라` : '다른 팀 이야기도 들어 보고 싶어 해서'} 함께 검토하겠습니다. ${$.Fmt.dayLabel(dl)}까지 답을 드리겠습니다.\n\n(그 전에 조건을 올려 다시 제안할 수 있습니다)` : `수정 조건 잘 받았습니다. 선수에게 전달하겠습니다. 결정은 ${$.Fmt.dayLabel(dl)}입니다.` });
      return 'wait';
    }
    if (R.u >= R.need) {
      S.done = true; S.deal = o; S.hold = $.Store.addDays(today(), this.HOLD); S.counter = null;
      S.log.push({ who: 'agent', text: say(p, S, 'deal') + `\n\n(${S.hold.replace(/-/g, '.')}까지 계약서에 사인해 주세요. 그때까지는 다른 팀과 계약하지 않습니다)` });
      return 'deal';
    }
    // 인내심: 모욕적인 제안 −2, 조건을 올려 오면 그대로(단, 6번째 제안부터는 −1), 같거나 낮추면 −1
    const gap = R.need - R.u, improved = prevU != null && R.u > prevU + .012;
    const cost = gap > .25 ? 2 : improved && S.rounds < 6 ? 0 : 1;
    S.patience -= cost;
    if (S.patience <= 0) {
      S.cool = $.Store.addDays(today(), 7); S.counter = null;
      if (S.mode === 'transfer') { const b = $.Transfer.open$(p.id); if (b) b.status = 'rejected'; }
      S.log.push({ who: 'agent', text: say(p, S, 'quit') + '\n\n(7일 동안 다시 협상할 수 없습니다)' });
      if ($.Player.isMine($.Player.find(p.id)!.t)) { const m = $.World.morale(); m[p.id] = (m[p.id] || 0) - 2; }
      return 'quit';
    }
    // 양보: 조건을 올려 오면 에이전트도 요구를 낮춘다 (성격별 폭). 강경한 에이전트는 모욕적인 제안에 요구를 올린다
    const mul = o.prot && typeof $.Prospect !== 'undefined' ? $.Prospect.RAISE : 1, a = S.ask * mul;
    if (eff < a) { const k = K[3] * (improved ? 1 : prev == null ? .7 : .35); S.ask = $.Contract.r1(Math.max(eff / mul, (a - (a - eff) * k) / mul)); }
    if (gap > .25 && A.kind === 'tough') S.ask = $.Contract.r1(S.ask * 1.03);
    const C = counterOf(p, S, o); S.counter = C.a; S.counterB = C.b;
    // 대사: 지난번과 비교 → 차이 → 조건별 불만(최대 2개) → 경쟁 구단 → 역제안
    const lines: any[] = [];
    if (prev != null) lines.push(eff > prev + .05 ? say(p, S, 'up', { d: M$($.Contract.r1(eff - prev)) + ' 원' }) : eff < prev - .05 ? say(p, S, 'down') : improved ? say(p, S, 'tweak') : say(p, S, 'same'));
    { const gk = gap > .25 ? 'far' : gap > .08 ? 'mid' : 'near'; lines.push(pick(L.gap[gk][A.kind] || L.gap[gk].normal, p.id + S.rounds + 'gp')); }
    const W = this.wants(p), st = R.st;
    R.why.filter((k: string, i: number, a2: string[]) => a2.indexOf(k) === i && L.why[k] && !(k === 'money' && C.b)).slice(0, 2).forEach((k: string) => lines.push(fill(pick(L.why[k], p.id + k + S.rounds)!, { ask: M$(C.b ? C.b.salary : C.a.salary), y: yrsRange(p, W).pref })));
    if (S.mode === 'fa' && S.rounds % 2 === 1) { const r = rivalBest(p); if (r) lines.push(fill(pick(L.rival[A.kind], p.id + S.rounds + 'rv')!, { team: r.t.short, teamS: $.Sim.josa(r.t.short, '이', '가'), v: M$(A.kind === 'normal' ? Math.max(1, Math.round(r.v)) : r.v), my: my.short })); }
    lines.push(fill(pick(L.propA, p.id + S.rounds + 'pa')!, { sheet: sheetText(C.a) }));
    if (C.b) lines.push(fill(pick(L.propB, p.id + S.rounds + 'pb')!, { b: M$(C.b.salary) }));   // 두 안은 아래 '에이전트 역제안' 카드에도 정리된다
    if (S.patience <= 1) lines.push(pick(L.patience, p.id + S.rounds + 'pt'));
    S.log.push({ who: 'agent', text: lines.filter(Boolean).join('\n'), counter: true });
    void st;
    return 'counter';
  };
  // AI 구단 제안도 선수가 받아들일 만한지 같은 기준으로 본다 (계약 v2 3단계): 선수의 최저선 = 시장 연봉 × 리그 · 우승 웃돈 × (1 − 양보 폭)
  Neg.aiAccepts = function (p: any, t: any, o: any) { return $.Deal.rate(p, t, { ...o, promise: o.promise || 'none' }) >= .9; };   // (예전 호출 호환)

  // 경쟁 구단 최고 제안 (FA): 실제로 들어와 있는 AI 제안
  const rivalBest = (p: Player) => { const L2 = ($.Market.fa()[p.id] || []).map((o: any) => ({ t: $.App.db.teams.find((x) => x.id === o.team), v: $.Contract.r1($.Market.pay(p, o)) })).filter((x: any) => x.t).sort((a: any, b: any) => b.v - a.v); return L2[0] || null; };
  Neg.rivalBest = rivalBest;

  // ================= 협상 시작: 첫인사 새로 쓰기 · 비전 제시 상태 =================
  const sess0 = Neg.session.bind(Neg);
  Neg.session = function (p: Player, mode: string) {
    const before = $.Contract.st().neg[p.id], S = sess0(p, mode);
    if (S === before || S.v2) return S;
    S.v2 = true; S.pitches = { ...((Pitch.open(p) || {}).pitches || {}) }; S.pitchU = (Pitch.open(p) || {}).u || 0;
    const A = this.agent(p), W = this.wants(p), my = $.Roster.team(), t = ($.Player.find(p.id) || {}).t;
    if (S.refused) { if (S.refused === 'win') S.log[0].text += '\n\n(우승 가능성을 걱정하는 선수입니다. 아래 「비전 제시」로 프로젝트를 설득해 볼 수 있습니다)'; return S; }
    const head = say(p, S, 'hi', { p: p.name, a: A.name, ag: A.agency, my: my.short });
    // 예전 첫인사에서 상황 설명(남은 기간 · 입장 · 명문 할인 · 수상 경력)만 살리고, 요구 조건 문장은 새로 쓴다
    const body = (S.log[0].text.split('\n\n')[1] || '').replace(/연봉은 최소 .*?생각하고 있습니다\.( 주전으로 뛰는 것도 중요합니다\.)?/, '').replace(/바이아웃 조항 이야기는 들었습니다\. 선수도 [^.]*\. /, mode === 'transfer' ? '바이아웃 조항 이야기는 들었습니다. ' : '').trim();
    const pre = mode === 'pre' ? fill(pick(L.pre, p.id + 'pre')!, { end: $.Fmt.dayLabel($.Contract.of(p, t!).end || today()) }) + ' ' : '';
    const want = say(p, S, 'want', { ask: M$(S.ask), y: yrsRange(p, W).pref }) + (W.role === 'starter' && W.s >= 65 ? ' ' + pick(L.role, p.id + 'rl') : '');
    let rv = ''; if (mode === 'fa') { const r = rivalBest(p); if (r) rv = '\n\n' + fill(pick(L.rival[A.kind], p.id + 'rv0')!, { team: r.t.short, teamS: $.Sim.josa(r.t.short, '이', '가'), v: M$(A.kind === 'normal' ? Math.max(1, Math.round(r.v)) : r.v), my: my.short }); }
    S.log[0].text = `${head}\n\n${pre}${body ? body + ' ' : ''}${want}${S.pitchU ? '\n\n감독님이 말씀하신 계획은 선수도 잘 들었습니다.' : ''}${rv}`;
    return S;
  };
  // 사인: 사전 계약은 지금 계약하지 않고 약속만 기록 · 비전 약속 기록
  const fin0 = Neg.finish.bind(Neg);
  Neg.finish = function (p: Player, t: Team, S: any, mode: string) {
    if (mode === 'pre') return Pre.agree(p, t, S);
    const ok = fin0(p, t, S, mode);
    if (ok) Pitch.record(p, S);
    return ok;
  };
  const can0 = Neg.can.bind(Neg);
  Neg.can = function (p: Player, mode: string) {
    if (mode === 'pre') { if ($.App.state.unemployed) return can0(p, 'fa'); const w = Pre.why(p); if (w) return w; const S = $.Contract.st().neg[p.id]; if (S && S.cool && S.cool > today()) return `협상이 결렬됐습니다. ${S.cool.replace(/-/g, '.')}부터 다시 협상할 수 있습니다.`; return null; }
    if (mode === 'renew') { const x = ($.App.state.preAI || {})[p.id]; if (x) return `${p.name}${$.Sim.josa(p.name, '은', '는').slice(p.name.length)} 이미 ${$.Sim.josa(($.App.db.teams.find((t) => t.id === x.team) || {}).short || '다른 팀', '과', '와')} 사전 계약에 합의했습니다. 계약이 끝나면 떠납니다.`; }
    return can0(p, mode);
  };

  // ================= 비전 제시 =================
  const Pitch: Dict = {
    st() { return ($.App.state.pitch ||= {}); },
    open(p: Player) { const x = this.st()[p.id]; return x && x.team === $.App.state.teamId && x.until >= today() ? x : null; },
    // 카드별 감독 대사 · 에이전트 반응 (통함 / 선수가 신경 쓰는 부분이 아님 / 믿기 어려움)
    TALK: {
      core: { me: '{p} 선수를 우리 팀의 중심으로 만들겠습니다. 경기 운영도, 밴픽도 선수를 기준으로 짭니다.',
        ok: ['에이스 대우라는 말에 선수 눈빛이 달라졌습니다. 진지하게 생각해 보겠답니다.', '선수는 팀의 중심이 되는 걸 원해 왔습니다. 그 약속이라면 이야기가 달라집니다.'],
        fit: ['선수가 바라는 건 그쪽이 아닌 것 같습니다. 중심이 되는 것보다 다른 걸 더 봅니다.'], cred: ['같은 포지션에 더 좋은 선수가 있는데 팀의 중심이라는 말을 믿기는 어렵다고 합니다.', '말씀은 좋지만, 지금 팀 사정으로는 그 약속이 와닿지 않는다고 합니다.'] },
      partners: { me: '{mates} 함께 뜁니다. 이 선수들과 같은 팀이면 어떤 그림이 나올지 생각해 보십시오.',
        ok: ['그 이름들은 선수에게도 크게 와닿았습니다. 함께 뛰는 그림을 그려 보는 것 같습니다.', '선수가 그 동료들을 높게 평가합니다. 이야기가 달라질 수 있겠네요.'],
        fit: ['동료가 누군지는 선수에게 큰 기준이 아닌 것 같습니다.'], cred: ['솔직히 그 라인업으로 우승을 다투기는 어렵다고 봅니다.', '좋은 선수들이지만 선수가 기대하는 수준과는 거리가 있다고 합니다.'] },
      title: { me: '2년 안에 우승에 도전하는 팀을 만들겠습니다. 그 중심에 {p} 선수가 있어야 합니다.',
        ok: ['우승이라는 말에 선수가 크게 반응했습니다. 감독님 계획을 믿어 보겠답니다.', '선수가 가장 원하는 게 우승입니다. 그 약속이라면 진지하게 듣겠습니다.'],
        fit: ['선수는 당장의 우승보다 다른 걸 더 중요하게 봅니다.'], cred: ['지금 전력과 구단 사정을 보면 2년 안에 우승은 어렵다고 봅니다. 약속만으로는 부족합니다.', '감독님 말씀을 믿고 싶지만, 아직은 근거가 부족하다고 합니다.'] },
      growth: { me: '{p} 선수에게 충분한 출전 기회를 주겠습니다. 여기서 한 단계 더 성장할 수 있습니다.',
        ok: ['출전 기회가 선수에게는 제일 중요합니다. 그 약속이면 마음이 움직일 겁니다.', '선수가 더 성장하고 싶어 합니다. 좋은 제안이네요.'],
        fit: ['선수는 이미 경험이 많아서 성장 이야기보다는 다른 조건을 봅니다.'], cred: ['같은 포지션 경쟁이 치열한데 출전을 보장한다는 말은 믿기 어렵다고 합니다.'] },
      sacrifice: { me: '{p} 선수, 우리는 올해 우승을 노립니다. 그러려면 모두가 조금씩 양보해야 합니다. 연봉을 함께 낮춰 주시면, 그만큼 우승할 수 있는 선수단을 지키겠습니다.',
        ok: ['선수가 우승을 위해서라면 양보하겠다고 합니다. 대신 약속은 꼭 지켜 달라고 합니다.', '쉽지 않은 결정이지만, 선수도 이 팀으로 우승하고 싶어 합니다. 받아들이겠답니다.'],
        fit: ['선수는 우승보다 자기 몫을 더 중요하게 봅니다. 연봉 양보는 어렵다고 합니다.'], cred: ['솔직히 이 전력으로 올해 우승을 장담하긴 어렵다고 봅니다. 연봉을 깎을 이유가 없다고 합니다.'] },
      playoff: { me: '이번 시즌 우리는 플레이오프에 갑니다. {p} 선수가 그 자리에 함께 있어야 합니다.',
        ok: ['플레이오프라면 선수도 납득합니다. 약속만 지켜 주신다면요.', '선수는 큰 무대에서 뛰고 싶어 합니다. 플레이오프 약속이면 이야기가 됩니다.'],
        fit: ['선수는 플레이오프보다 다른 조건을 더 봅니다.'], cred: ['솔직히 지금 전력으로 플레이오프는 장담하기 어렵다고 봅니다.', '작년 성적을 보면 그 약속은 믿기 어렵다고 합니다.'] },
      project: { me: '우리는 새 팀을 만드는 중입니다. {p} 선수가 그 첫 번째 퍼즐이 되어 주십시오.',
        ok: ['새 팀을 처음부터 함께 만든다는 이야기에 선수가 관심을 보였습니다.', '선수가 감독님 계획에 흥미를 느낍니다. 이야기를 더 들어 보겠답니다.'],
        fit: ['선수는 리빌딩 팀보다는 당장 결과를 낼 수 있는 팀을 원합니다.'], cred: ['감독님 이름만으로는 그 계획을 믿기 어렵다고 합니다.'] },
    },
    cards(p: Player, mode: string) {
      const my = $.Roster.team(), P = $.Persona.of(p), w = P.w, amb = (((p.attributes || {}).hidden || {}).ambition || 11) / 20, rep = (($.App.state.manager || {}).reputation || 40) / 100;
      const mates = [...my.players].filter((x) => x.id !== p.id && x.role !== p.role && x.role !== 'COACH').sort((a, b) => (b.ovr || 0) - (a.ovr || 0)).slice(0, 2);
      const bestHere = !my.players.some((x) => x.id !== p.id && x.role === p.role && (x.ovr || 0) > (p.ovr || 0) + 1);
      const avgMate = mates.length ? mates.reduce((s: number, x) => s + (x.ovr || 70), 0) / mates.length : 70, rk = $.Persona.rank(my), young = (p.age || 22) <= 22;
      // 남발 제한: 아직 지키는 중인 비전 약속이 많을수록 설득력이 떨어진다 ('말만 많은 감독') — 약속 하나당 −12%, 최저 40%
      const ids = new Set([...my.players, ...(my.cl || [])].map((x) => x.id)), act = ($.App.state.promises || []).filter((x: any) => !x.over && ids.has(x.pid) && (x.src === 'vision' || x.vision)).length, ov = Math.max(.4, 1 - act * .12);
      const E = !!$.App.state.econV2, L0 = [
        { k: 'core', label: '팀의 중심으로 만들겠다', sub: bestHere ? '에이스 대우 · 주전 보장 약속' : '이 포지션에 더 좋은 선수가 있어 설득력이 떨어집니다', fit: w.win * .3 + w.play * .5 + amb * .4, cred: bestHere ? .95 : .35 },
        { k: 'partners', label: mates.length ? `${$.Sim.josa(mates.map((x) => x.name).join(' · '), '과', '와')} 함께 뛴다` : '좋은 동료들과 함께 뛴다', sub: '이미 함께하는 핵심 선수 (떠나보내면 약속 위반)', fit: w.win * .9 + .1, cred: Math.max(.1, Math.min(1, (avgMate - 70) / 22)), mates: mates.map((x) => x.id) },
        { k: 'title', label: '2년 안에 우승에 도전하겠다', sub: '두 시즌 안에 리그 3위 안 (못 지키면 선수 신뢰 ↓)', fit: w.win * 1.1, cred: Math.max(.15, Math.min(1, rep * .6 + (1 - rk) * .5)) },
        { k: 'growth', label: '출전 기회와 성장을 보장한다', sub: young ? '젊은 선수에게 잘 통합니다 · 로테이션 이상 약속' : '경력 선수에게는 덜 와닿습니다', fit: w.play * .9 + (young ? .35 : 0), cred: bestHere ? 1 : .7 },
        // 1.1.0 새 커리어(econV2): 80대 선수는 '플레이오프 진출' 약속을 원한다. 못 지키면 바이아웃 조항이 생기고 이적을 요청한다
        ...(E && rk > .2 ? [{ k: 'playoff', label: `${Neg.poSeason(my)} 시즌 플레이오프에 가겠다`, sub: '그 시즌 리그 플레이오프 진출 (못 지키면 바이아웃 조항 · 이적 요청)', fit: w.win * .9 + ((p.ovr || 0) >= 80 && (p.ovr || 0) < 90 ? .25 : 0), cred: Math.max(.15, Math.min(1, (1 - rk) * .8 + rep * .4)) }] : []),
        ...(mode === 'renew' ? [] : [{ k: 'project', label: '리빌딩의 첫 번째 퍼즐이 되어 달라', sub: E ? '두 시즌 안에 플레이오프 진출 (못 지키면 바이아웃 조항 · 이적 요청) · 감독 평판이 높을수록 설득력이 있습니다' : '감독 평판이 높을수록 설득력이 있습니다', fit: amb * .5 + w.loyal * .4 + (rk >= .5 ? .25 : 0), cred: Math.max(.15, rep) }]),
        ...(mode === 'renew' && rk <= .35 ? [{ k: 'sacrifice', label: '우승을 위해 연봉을 함께 양보해 달라', sub: '강팀 재계약 전용 · 올해 우승 또는 리그 1위를 못 하면 선수가 재계약을 거부합니다', fit: w.win * .9 + w.loyal * .6, cred: Math.min(1, (1 - rk) * .6 + rep * .4), big: true }] : []),
      ];
      return L0.map((c) => ({ ...c, cred: c.cred * ov, sub: act >= 2 ? `${c.sub} · 지키는 중인 약속이 ${act}개라 설득력이 떨어집니다` : c.sub }));
    },
    // 하나 제시: 성공하면 협상 만족도 ↑ (거절 상태였으면 대화가 열린다), 실패하면 인내심 −1. 협상마다 두 번까지
    pitch(p: Player, S: any, k: string) {
      const c = this.cards(p, S.mode).find((x: any) => x.k === k); if (!c || S.pitches[k] || Object.keys(S.pitches).length >= 2) return null;
      const T = this.TALK[k], my = $.Roster.team(), mates = (c.mates || []).map((id: any) => ($.Player.find(id) || { p: { name: id } }).p.name);
      const sc = c.fit * c.cred, r = $.G.rand(p.id + S.date + k, 'pch'), ok = S.refused ? sc + r * .15 > .36 : sc + r * .22 > .3;   // 대화를 거절한 스타의 마음을 돌리기는 더 어렵다
      S.pitches[k] = ok ? { ok: true, mates: c.mates } : { ok: false };
      S.log.push({ who: 'me', text: `✦ ${fill(T.me, { p: p.name, mates: mates.length ? $.Sim.josa(mates.join(' · '), '과', '와') : '좋은 동료들과' })}`, pitch: k });   // 감독의 말
      void my;
      if (ok) {
        const u = Math.min(c.big ? .15 : .12, .03 + sc * .14); S.pitchU = Math.min(.18, (S.pitchU || 0) + u);
        this.st()[p.id] = { team: $.App.state.teamId, until: $.Store.addDays(today(), 30), u: S.pitchU, pitches: S.pitches };
        S.log.push({ who: 'agent', text: pick(T.ok, p.id + k + 'ok') });
      } else {
        S.patience = Math.max(S.refused ? 0 : 1, S.patience - 1);
        S.log.push({ who: 'agent', text: pick(c.fit < c.cred * .6 || c.fit < .3 ? T.fit : T.cred, p.id + k + 'no') });   // 선수가 원하는 게 아니었나, 믿기 어려웠나
      }
      return ok;
    },
    // 계약서에 사인하면 약속으로 남긴다
    record(p: Player, S: any) {
      if (!S || !S.pitches) return;
      const P = ($.App.state.promises ||= []), my = $.Roster.team(), end = ($.Contract.st().contracts[p.id] || {}).end;
      Object.entries(S.pitches).forEach(([k, x]: any) => {
        if (!x.ok) return;
        if (k === 'core') P.push({ pid: p.id, kind: 'starter', date: today(), due: end, src: 'contract', vision: 'core' });
        else if (k === 'growth') P.push({ pid: p.id, kind: 'rotation', date: today(), due: end, src: 'contract', vision: 'growth' });
        else if (k === 'title') P.push({ pid: p.id, kind: 'title', date: today(), due: String($.Schedule.season() + 1), src: 'vision', team: my.id });
        else if (k === 'sacrifice') P.push({ pid: p.id, kind: 'title1', date: today(), due: String($.Schedule.season()), src: 'vision', team: my.id });
        else if (k === 'playoff') P.push({ pid: p.id, kind: 'playoff', date: today(), due: String(Neg.poSeason(my)), src: 'vision', team: my.id });
        else if (k === 'project' && $.App.state.econV2) P.push({ pid: p.id, kind: 'rebuild', date: today(), due: String(Neg.poSeason(my) + 1), src: 'vision', team: my.id });
        else if (k === 'partners') P.push({ pid: p.id, kind: 'partners', mates: x.mates || [], date: today(), due: $.Store.addDays(today(), 365), src: 'vision', team: my.id });
      });
      delete this.st()[p.id];
    },
  };
  Neg.Pitch = Pitch;
  // 비전 제시로 대화가 열린 선수: '우승 가능성' 거절을 풀어 준다 (우리 팀만, 30일)
  if (!flags.transfer && typeof $.Persona !== 'undefined') { const ref0 = $.Persona.refuses.bind($.Persona); $.Persona.refuses = function (p: any, t: any, d: any) { const r = ref0(p, t, d); if (r === 'win' && t && t.id === $.App.state.teamId && Pitch.open(p)) return null; return r; }; }
  // FA 결정: 비전에 끌린 만큼 우리 제안이 더 매력적
  if (!flags.market && typeof $.Market !== 'undefined') { const util0 = $.Market.util.bind($.Market); $.Market.util = function (p: any, o: any, pay0: any) { return util0(p, o, pay0) + (o.mine ? ((Pitch.open(p) || {}).u || 0) * 1.5 : 0); }; }
  // 그 시즌 리그 플레이오프(lck-po · lpl-s1po/s2po · lec/lcs 스플릿 플레이오프. 플레이-인 · Road to MSI 제외)에 한 번이라도 나갔나. 대진 기록이 없으면 리그 순위 상위 60%
  Neg.madePO = function (t: any, Y: any) {
    const b = $.App.state.brk || {}; let any = false;
    const hit = Object.entries(b).some(([id, l]: any) => { const e = $.Schedule.byEvent[id]; if (!id.startsWith(Y + ':') || !e || e.league !== t.league || e.kind !== 'playoffs' || !/po$/.test(e.base || '')) return false; any = true; return (l || []).includes(t.id); });
    if (hit || any) return hit;
    try { const r = $.Season.leagueRank(t.league, Y, $.Store.addDays($.Schedule.worldsEnd(Y), 1)), n = $.App.db.teams.filter((x) => x.league === t.league).length; const i = r.indexOf(t.id); return i >= 0 && i < Math.ceil(n * .6); } catch (e: any) { return true; }
  };
  // 플레이오프 약속의 기한 시즌: 이번 시즌 리그 플레이오프가 모두 시작됐으면 (이미 결과가 정해졌으니) 다음 시즌
  Neg.poSeason = function (t: Team) {
    const Y = $.Schedule.season(), d = today(), po = $.Schedule.events.filter((e) => e.league === t.league && e.year === Y && e.kind === 'playoffs' && /po$/.test(e.base || ''));
    return po.length && po.every((e) => e.start <= d) ? Y + 1 : Y;
  };
  Neg.pitchReopen = function (p: any) { const M = $.Contract.st(); delete M.neg[p.id]; };
  // 비전 약속 확인: 동료 약속(떠나보내면 바로) · 우승 도전(기한 시즌 월즈 다음 날, 리그 3위 안)
  $.Engine.on((d: string) => {
    const t = $.Roster.team(); if (!t || $.App.state.unemployed) return;
    const ids = new Set([...t.players, ...(t.cl || [])].map((x) => x.id)), mor = $.World.morale();
    ($.App.state.promises || []).filter((x: any) => x.src === 'vision' && !x.over && x.team === t.id).forEach((pr: any) => {
      const hit = $.Player.find(pr.pid); if (!hit || hit.t.id !== t.id) { pr.over = true; return; }
      const broke = (why: any) => { pr.over = true; pr.broken = true; ($.App.state.visionBroken ||= {})[pr.pid] = d;   // 비전 약속을 어기면 2년 동안 재계약을 거부한다 (Deal.stance)
 mor[pr.pid] = (mor[pr.pid] || 0) - 4; if (typeof $.Rel !== 'undefined') $.Rel.add(pr.pid, -10, '비전 약속 위반'); $.World.apply({ squad: -2 }, {});
        $.Inbox.push({ from: { name: hit.p.name, role: 'player', photo: hit.p.photo }, subject: `${hit.p.name}, 약속이 지켜지지 않았습니다`, priority: 'urgent', link: 'roster-first-team', body: `감독님, 계약할 때 ${why}\n\n솔직히 실망했습니다. 이 팀에서의 미래를 다시 생각해 보겠습니다.` }); };
      if (pr.kind === 'partners') { if (pr.due < d) { pr.over = true; return; } const gone = (pr.mates || []).filter((id: any) => !ids.has(id) && !$.Life.gone(id)).map((id: any) => ($.Player.find(id) || { p: { name: id } }).p.name); if (gone.length) broke(`${gone.join(', ')} 선수와 함께 뛴다고 하셨는데 이미 팀을 떠났습니다.`); }
      if (pr.kind === 'title1' && $.Schedule.worldsEnd && d === $.Store.addDays($.Schedule.worldsEnd(+pr.due), 2)) {   // 연봉 양보: 그 시즌 우승(아무 대회) 또는 리그 1위
        let first = false; try { first = $.Season.leagueRank(t.league, +pr.due, d).indexOf(t.id) === 0; } catch (e: any) { first = false; }
        const won = Object.entries($.App.state.champs || {}).some(([id, w2]) => id.startsWith(pr.due + ':') && w2 === t.id);
        if (first || won) { pr.over = true; if (typeof $.Rel !== 'undefined') $.Rel.add(pr.pid, 8, '연봉 양보에 보답 (우승)'); } else broke('올해 우승을 위해 연봉을 양보해 달라고 하셨습니다. 결과가 이렇다면 다음 계약은 생각해 봐야겠습니다.');
      }
      // 1.1.0 플레이오프 · 리빌딩 약속: 기한 시즌에 리그 플레이오프를 한 번도 못 가면 위반 + 바이아웃 조항(시세의 70%) · 이적 요청
      if ((pr.kind === 'playoff' || pr.kind === 'rebuild') && $.Schedule.worldsEnd && d === $.Store.addDays($.Schedule.worldsEnd(+pr.due), 2)) {
        const yrs = pr.kind === 'rebuild' ? [+pr.due - 1, +pr.due] : [+pr.due];
        if (yrs.some((Y) => Neg.madePO(t, Y))) { pr.over = true; if (typeof $.Rel !== 'undefined') $.Rel.add(pr.pid, 5, '플레이오프 약속을 지킴'); }
        else {
          broke(pr.kind === 'playoff' ? '이번 시즌 플레이오프에 가겠다고 하셨습니다.' : '두 시즌 안에 플레이오프에 가는 팀을 만들겠다고 하셨습니다.');
          const c = $.Contract.st().contracts[pr.pid];
          if (c && !c.prot) { const bo = $.Contract.r1($.Contract.boSuggest(hit.p, t, c) * .7); $.Contract.put(pr.pid, { ...c, core: false, buyout: bo }, 'auto', true); ($.Contract.st().listed ||= {})[pr.pid] = d;
            $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${hit.p.name}, 바이아웃 ${$.Player.money(bo)} 원 조항 발동 · 이적 요청`, priority: 'urgent', link: 'roster-contracts', ctx: { pid: pr.pid },
              body: `플레이오프 약속이 지켜지지 않아 ${hit.p.name} 측 에이전트가 계약서의 약속 조항을 들고 왔습니다. 계약은 그대로지만 이제 바이아웃 ${$.Player.money(bo)} 원이 붙고, 선수는 이적을 원합니다.` }); }
        }
      }
      if (pr.kind === 'title' && $.Schedule.worldsEnd && d === $.Store.addDays($.Schedule.worldsEnd(+pr.due), 2)) {
        let rank = 99; try { rank = $.Season.leagueRank(t.league, +pr.due, d).indexOf(t.id); } catch (e: any) { /* 순위를 못 구하면 지킨 것으로 */ rank = 0; }
        if (rank >= 0 && rank <= 2) { pr.over = true; if (typeof $.Rel !== 'undefined') $.Rel.add(pr.pid, 6, '우승 도전 약속을 지킴'); } else broke('2년 안에 우승에 도전하는 팀을 만들겠다고 하셨습니다.');
      }
    });
  });

  // ================= 사전 계약 =================
  const Pre: Dict = {
    WIN: 90,
    st() { return ($.App.state.pre ||= {}); },        // 우리가 다른 팀 선수와: pid → { from, deal, end, date }
    ai() { return ($.App.state.preAI ||= {}); },      // 다른 팀이 우리 선수와: pid → { team, date }
    left(p: Player, t: Team) { const c = $.Contract.of(p, t); return c.end ? $.Fmt.daysBetween(today(), $.Contract.due(c.end)) : null; },
    // 협상할 수 없는 이유 (없으면 null)
    why(p: Player) {
      const hit = $.Player.find(p.id); if (!hit || p.free) return '계약 중인 선수가 아닙니다.';
      const t = hit.t; if (t.id === $.App.state.teamId) return '우리 선수입니다.';
      if (p.role === 'COACH') return '코치는 FA로만 영입할 수 있습니다.';
      if (p.gen && p.level === 'academy') return '아카데미 선수는 유망주 영입 제안으로 데려옵니다.';
      if (this.st()[p.id]) return '이미 사전 계약에 합의한 선수입니다.';
      const d = this.left(p, t); if (d == null) return '계약 정보가 없습니다.';
      if ($.Contract.of(p, t).option === 'team') return `${$.Sim.josa(t.short, '이', '가')} 1년 연장 구단 옵션을 갖고 있어 아직 사전 계약을 할 수 없습니다.`;
      if (d > this.WIN) return `사전 계약은 계약 만료 ${this.WIN}일 전부터 협상할 수 있습니다 (${$.Fmt.dayLabel($.Store.addDays(today(), d - this.WIN))}부터).`;
      if ($.Persona.stays(p, t, 'pre' + ($.Contract.of(p, t).end || ''))) return `${p.name} 측이 지금 팀과 재계약을 먼저 이야기하고 있다고 합니다.`;
      return null;
    },
    open(p: Player) { return this.why(p) == null; },
    GRACE: 7,
    offer() { return ($.App.state.preOffer ||= {}); },   // 다른 팀이 우리 선수에게 낸 사전 계약 제안 (합의 전 · 붙잡을 기회): pid → { team, until, salary, years, end }
    agreeAI(p: Player, t: Team, d: string) {
      const my = $.Roster.team();
      this.ai()[p.id] = { team: t.id, date: d };
      $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name}, ${$.Sim.josa(t.short, '과', '와')} 사전 계약 합의`, priority: 'urgent', link: 'roster-contracts',
        body: `${$.Sim.josa(p.name, '이', '가')} 계약 만료(${$.Fmt.dayLabel($.Contract.of(p, my).end)}) 뒤 ${t.name}에 합류하기로 사전 합의했습니다.\n\n남은 계약 기간 동안은 우리 선수지만 재계약 · 트레이드는 할 수 없고, 다른 팀이 바이아웃으로 데려가지도 않습니다.` });
      $.Market.post(`[루머] ${p.name}, 계약 만료 뒤 ${$.Sim.josa(t.short, '으로', '로')}`, `${$.Sim.josa(my.name, '과', '와')} 계약이 끝나는 ${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '이', '가')} ${$.Sim.josa(t.name, '과', '와')} 사전 합의를 마쳤다는 소식입니다.`, p.id);
    },
    // 합의: 계약은 만료 다음 날 맺는다
    agree(p: Player, t: Team, S: any) {
      if (!Neg.held(S)) { $.UI.toast('합의 기한이 지났습니다. 다시 협상해야 합니다.', 3000); return false; }
      const hit = $.Player.find(p.id); if (!hit || hit.t.id !== t.id) { $.UI.toast(`${p.name}의 상황이 바뀌어 사전 계약을 맺을 수 없습니다.`, 3000); return false; }
      const my = $.Roster.team(), c = $.Contract.of(p, t), y0 = +($.Contract.due(c.end) || today()).slice(0, 4), base = `${y0}-${$.Contract.endDay(my)}`;
      const end = $.Contract.addYears(base, S.deal.years);
      this.st()[p.id] = { from: t.id, deal: S.deal, end, date: today(), at: c.end };
      S.signed = true;
      $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${p.name} 사전 계약 합의`, link: 'roster-contracts',
        body: `${p.name} 측과 사전 계약에 합의했습니다. ${t.short}와의 계약이 끝나면(${$.Fmt.dayLabel(c.end)}) 바로 합류합니다.\n\n${Neg.offerText(S.deal)}\n계약 만료: ${end.replace(/-/g, '.')}\n\n(그 전에 다른 팀으로 이적하거나 지금 팀과 재계약하면 무효가 됩니다)` });
      if ((p.ovr || 0) >= 78) $.Market.post(`[루머] ${p.name}, 계약 만료 뒤 ${my.short}행 합의설`, `${$.Sim.josa(t.name, '과', '와')} 계약이 끝나는 ${$.G.ROLE_KO[p.role] || ''} ${$.Sim.josa(p.name, '이', '가')} ${$.Sim.josa(my.name, '과', '와')} 사전 합의를 마쳤다는 이야기가 나옵니다.`, p.id);
      $.UI.toast(`${p.name} 사전 계약 합의`, 3000);
      return true;
    },
  };
  Neg.Pre = Pre;
  // 만료일: 우리가 맺은 사전 계약 실행 (AI 구단의 만료 처리보다 먼저) · 우리 선수와 다른 팀의 사전 계약 실행 (우리 만료 처리보다 먼저)
  $.Engine.daily.unshift((d: string) => {
    if (!$.App.state.teamId) return;
    const my = $.Roster.team();
    Object.entries(Pre.st()).forEach(([pid, x]: any) => {
      const hit = $.Player.find(pid); if (!hit) { delete Pre.st()[pid]; return; }
      const to = x.to && x.to !== my.id ? $.App.db.teams.find((y) => y.id === x.to) : null, say = !to && !$.App.state.unemployed;   // to: 감독이 떠난 옛 구단이 합의한 선수
      if (hit.t.id === (to || my).id) { delete Pre.st()[pid]; return; }
      if (hit.t.id !== x.from || ($.Contract.of(hit.p, hit.t).end || '') !== (x.at || '')) {   // 다른 팀으로 갔거나 지금 팀과 재계약
        delete Pre.st()[pid]; if (say) $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${hit.p.name} 사전 계약 무효`, body: `${hit.p.name}의 상황이 바뀌어(이적 · 재계약) 사전 계약이 무효가 됐습니다.` }); return; }
      if (!($.Contract.due(x.at) < d)) return;
      delete Pre.st()[pid];
      $.Contract.sign(pid, (to || my).id, { ...x.deal, end: x.end, core: x.deal.core !== false, buyout: x.deal.core === false ? x.deal.buyout || null : null });
      if (say) Pitch.record(hit.p, $.Contract.st().neg[pid]);
      if (say && (x.deal.promise === 'starter' || x.deal.promise === 'rotation')) ($.App.state.promises ||= []).push({ pid, kind: x.deal.promise, date: d, due: x.end, src: 'contract' });
      if (say) $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${hit.p.name} 합류 (사전 계약)`, priority: 'urgent', link: 'roster-first-team', body: `${hit.t.short}와의 계약이 끝나 ${hit.p.name} 선수가 사전 계약대로 합류했습니다. 계약은 ${x.end.replace(/-/g, '.')}까지입니다.` });
      $.Market.post(`[오피셜] ${hit.p.name}, ${$.Sim.josa((to || my).short, '으로', '로')} — 사전 계약`, `${$.Sim.josa(hit.t.name, '과', '와')} 계약이 끝난 ${$.G.ROLE_KO[hit.p.role] || ''} ${$.Sim.josa(hit.p.name, '이', '가')} 사전 합의대로 ${(to || my).name}에 합류했습니다.`, pid);
    });
    Object.entries(Pre.ai()).forEach(([pid, x]: any) => {
      const hit = $.Player.find(pid); if (!hit || hit.t.id !== my.id) { delete Pre.ai()[pid]; return; }
      const c = $.Contract.of(hit.p, my); if (!c.end || !($.Contract.due(c.end) < d)) return;
      const t = $.App.db.teams.find((y) => y.id === x.team); delete Pre.ai()[pid]; if (!t) return;
      if (typeof $.Persona !== 'undefined') $.Persona.leave(hit.p, my, 'expired');
      $.Contract.sign(pid, t.id, $.Market.deal(hit.p, t, 1.08)); $.Squad.apply();
      $.Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: `${hit.p.name}, ${$.Sim.josa(t.short, '으로', '로')} 떠났습니다`, priority: 'urgent', link: 'roster-first-team', body: `계약이 끝난 ${$.Sim.josa(hit.p.name, '이', '가')} 사전 계약대로 ${t.name}에 합류했습니다.` });
      $.Market.post(`[오피셜] ${hit.p.name}, ${my.short} 떠나 ${$.Sim.josa(t.short, '으로', '로')} — 사전 계약`, `${$.Sim.josa(my.name, '과', '와')} 계약이 끝난 ${$.G.ROLE_KO[hit.p.role] || ''} ${$.Sim.josa(hit.p.name, '이', '가')} 사전 합의대로 ${t.name}에 합류했습니다.`, pid);
    });
  });
  // 다른 구단도 우리 선수와 사전 계약을 노린다 (같은 규칙): 만료 90일 안 · 남을 생각이 없는 선수 · 그 포지션이 아쉬운 팀
  $.Engine.on((d: string) => {
    const my = $.Roster.team(); if (!my || $.App.state.unemployed || $.G.rand(($.App.state.seed || '') + d, 'preai') > .25) return;
    const cands = [...my.players, ...(my.cl || [])].filter((p) => p.role !== 'COACH' && !p.gen && $.Contract.of(p, my).option !== 'team' && !Pre.ai()[p.id] && !Pre.offer()[p.id] && !Neg.held($.Contract.st().neg[p.id]) && (p.ovr || 0) >= 72).filter((p) => { const l = Pre.left(p, my); return l != null && l >= 0 && l <= Pre.WIN && !$.Persona.stays(p, my, 'pre' + ($.Contract.of(p, my).end || '')); });
    if (!cands.length) return;
    const p = cands[Math.floor($.G.rand(d, 'prep') * cands.length)];
    if ($.G.rand(p!.id + d, 'prer') > .12) return;   // 한 선수에게 매일 붙지는 않는다
    const s = $.Contract.score(p, my);
    const buyers = $.Market.ai().filter((t: Team) => $.Market.importOk(t, p, 'pre') && (p!.nation !== 'South Korea' || ['LCK', 'LPL'].includes(t.league)) && $.Market.best(t, p!.role) < s - 2 && $.Market.affords(t, p, $.Contract.pay(p, s, t.league)) && !$.Persona.refuses(p, t, d));
    if (!buyers.length) return;
    const t = buyers.sort((a: any, b: any) => $.Persona.appeal(p, b, 1) - $.Persona.appeal(p, a, 1))[0];
    // 0.6.0 (디스코드 제보): 바로 합의하지 않고, 에이전트가 먼저 제안 내용을 알려 준다 — 7일 안에 재계약하면 남고, 아니면 사전 계약
    const o = $.Market.deal(p, t, 1.08), e0 = $.Contract.of(p!, my).end, w = $.Store.addDays(d, Pre.GRACE), last = e0 ? $.Store.addDays($.Contract.due(e0), -1) : w, until = w < last ? w : (last > d ? last : d);
    Pre.offer()[p!.id] = { team: t.id, date: d, until, salary: o.salary, years: o.years, end: $.Contract.of(p!, my).end || '' };
    $.Inbox.push({ from: { name: `${p!.name} 에이전트`, role: 'agent' }, subject: `${p!.name}, ${t.short}에게서 사전 계약 제안 — 연봉 ${$.Player.money(o.salary)} 원`, priority: 'urgent', link: 'roster-contracts', ctx: { pid: p!.id },
      body: `감독님, ${t.name}에서 ${p!.name}에게 계약 만료(${$.Fmt.dayLabel($.Contract.of(p!, my).end)}) 뒤 합류하는 사전 계약을 제안했습니다.\n\n제안: 연봉 ${$.Player.money(o.salary)} 원 · ${o.years}년\n\n${$.Fmt.dayLabel(until)}까지 재계약 이야기가 없으면 선수는 이 제안을 받아들일 생각입니다. 붙잡으시려면 그 전에 재계약을 맺어 주세요.`,
      choices: [{ label: '재계약 협상을 연다', act: 'preKeep', reply: '재계약 협상을 엽니다.' }, { label: '보내 준다', act: 'preLet', reply: `${p!.name}의 사전 계약을 막지 않기로 했습니다.` }] });
    $.Market.post(`[이적설] ${p!.name}, ${t.short}에게서 사전 계약 제안`, `${$.Sim.josa(my.name, '과', '와')} 계약이 끝나는 ${$.G.ROLE_KO[p!.role] || ''} ${$.Sim.josa(p!.name, '이', '가')} ${t.name}로부터 사전 계약 제안을 받았다는 소식입니다. 선수 측은 ${my.short}의 재계약 제안을 기다리고 있다고 합니다.`, p!.id);
  });
  // 제안 기한: 그사이 재계약했으면 잔류, 아니면 사전 계약 합의
  $.Engine.on((d: string) => {
    const my = $.Roster.team(); if (!my) return;
    Object.entries(Pre.offer()).forEach(([pid, x]: any) => {
      const hit = $.Player.find(pid);
      if (!hit || hit.t.id !== my.id || hit.p.free || $.Contract.of(hit.p, my).option === 'team') { delete Pre.offer()[pid]; return; }   // 구단 옵션이 남은 선수는 데려갈 수 없다 (예전 세이브에 남은 제안 정리)
      const t = $.App.db.teams.find((y) => y.id === x.team);
      if (($.Contract.of(hit.p, my).end || '') !== x.end || !t) {   // 재계약했다
        delete Pre.offer()[pid];
        if (t) $.Market.post(`[오피셜] ${hit.p.name}, ${$.Sim.josa(my.short, '과', '와')} 재계약 — ${t.short} 제안 거절`, `${t.name}의 사전 계약 제안을 받았던 ${$.Sim.josa(hit.p.name, '이', '가')} ${my.name}에 남기로 했습니다.`, pid);
        return;
      }
      if (d < x.until && !x.let) return;
      delete Pre.offer()[pid]; Pre.agreeAI(hit.p, t, d);
    });
  });
  $.Engine.ACTS.preKeep = (m: any) => { if (m.ctx && m.ctx.pid) setTimeout(() => Neg.open(m.ctx.pid, 'renew'), 50); };
  $.Engine.ACTS.preLet = (m: any) => { const x = m.ctx && Pre.offer()[m.ctx.pid]; if (x) x.let = 1; };
  // 우리 선수가 다른 팀과 사전 합의했으면 표준 조건 재계약도 막는다
  if ($.Engine.ACTS.stdRenew) { const sr0 = $.Engine.ACTS.stdRenew; $.Engine.ACTS.stdRenew = (m: any) => { const x = ($.App.state.preAI || {})[m.ctx.pid]; if (x) { m.choices[0].reply = '선수가 이미 다른 팀과 사전 계약에 합의해 재계약할 수 없습니다.'; return; } return sr0(m); }; }

  // ================= 관심 문의 =================
  const Inq: Dict = {
    st() { return ($.App.state.inq ||= {}); },
    ask(pid: string) {
      const hit = $.Player.find(pid); if (!hit) return; const { p, t } = hit, my = $.Roster.team(), S = this.st();
      if (p.free || t.id === 'free') { Neg.open(pid, 'fa'); return; }   // FA는 문의할 것 없이 바로 협상
      if ($.App.state.unemployed) { $.UI.toast('무직 상태에서는 구단 업무를 볼 수 없습니다.', 3000); return; }
      if (S[pid] && $.Fmt.daysBetween(S[pid], today()) < 30) { $.UI.toast(`${p.name}에 대해서는 ${$.Fmt.dayLabel($.Store.addDays(S[pid], 30))}부터 다시 문의할 수 있습니다.`, 3200); return; }
      S[pid] = today();
      // 같은 구단에 60일 안에 세 번째 문의면 그 구단이 불쾌해한다 (트레이드 · 문의 30일 거절)
      const angry = ($.App.state.inqT ||= {}), list = (angry[t.id] ||= []).filter((x: any) => $.Fmt.daysBetween(x, today()) < 60); list.push(today()); angry[t.id] = list;
      const c = $.Contract.of(p, t), st = $.Persona.stance(p, t), A = Neg.agent(p), l = Pre.left(p, t), myAppeal = $.Persona.appeal(p, my, 1), theirs = $.Persona.appeal(p, t, 1);
      const club = c.prot ? `구단은 '구단의 미래'로 보고 있습니다. 계약서의 유망주 보호 바이아웃 ${M$(c.buyout!)} 원 말고는 방법이 없습니다.` : c.core || !c.buyout ? `팔 생각이 없다고 합니다 (${c.core ? '핵심 플랜 계약' : '바이아웃 조항 없음'}).` : `계약서에 바이아웃 ${M$(c.buyout)} 원이 있습니다. 선수와 개인 조건이 맞으면 막을 수 없다는 입장입니다.`;
      const lean = st && ['leave', 'market'].includes(st.k) ? `선수가 새 도전에 관심이 있다고 합니다${st.why.length ? ` (${st.why.join(', ')})` : ''}.` : myAppeal > theirs + .15 ? `선수도 ${my.short}에 호감이 있다고 합니다.` : '선수는 지금 팀에 비교적 만족하고 있다고 합니다.';
      const pre = l == null ? '' : l <= Pre.WIN ? (Pre.open(p) ? `\n\n계약이 ${$.Fmt.dayLabel(c.end)}에 끝나 지금 사전 계약 협상이 가능합니다.` : `\n\n계약이 ${$.Fmt.dayLabel(c.end)}에 끝나지만, ${Pre.why(p)}`) : `\n\n계약은 ${$.Fmt.dayLabel(c.end)}까지입니다. 사전 계약 협상은 ${$.Fmt.dayLabel($.Store.addDays(today(), l - Pre.WIN))}부터 가능합니다.`;
      const est = $.Contract.pay(p, $.Contract.score(p, my), my.league);
      const choices: any[] = [];
      if (Pre.open(p)) choices.push({ label: '사전 계약 협상 시작', act: 'preOpen', reply: '사전 계약 협상을 시작합니다.' });
      if (c.buyout && !c.core) choices.push({ label: '바이아웃 영입 협상', act: 'buyOpen', reply: '바이아웃 영입 협상을 시작합니다.' });
      choices.push({ label: '알겠습니다', act: 'none', reply: '문의 결과를 확인했습니다.' });
      $.Inbox.push({ from: { name: `${t.short} 단장 · ${A.name}`, role: 'board' }, subject: `${p.name} 관심 문의 결과`, priority: 'todo', ctx: { pid, player: p.name },
        body: `${t.short}에 ${p.name} 선수에 대해 문의했습니다.\n\n■ 구단: ${club}\n■ 선수 (에이전트 ${A.name}): ${lean}\n■ 예상 연봉 요구: ${M$($.Contract.r1(est * .95))} ~ ${M$($.Contract.r1(est * 1.2))} 원${pre}${list.length >= 3 ? `\n\n※ ${t.short} 쪽에서 최근 문의가 잦다며 불쾌해합니다. 한동안 트레이드 제안을 받지 않겠다고 합니다.` : ''}`, choices });
      if (list.length >= 3) ($.App.state.inqBan ||= {})[t.id] = $.Store.addDays(today(), 30);
      if ((p.ovr || 0) >= 80 && $.G.rand(pid + today(), 'inql') < .35) { $.Market.post(`[루머] ${my.short}, ${p.name}에 관심`, `${$.Sim.josa(my.name, '이', '가')} ${t.name}의 ${$.G.ROLE_KO[p.role] || ''} ${p.name}에 대해 문의했다는 이야기가 나옵니다.`, pid); if ((((p.attributes || {}).hidden || {}).ambition || 11) >= 14) { const m = $.World.morale(); m[pid] = (m[pid] || 0) - 1; } }
      $.UI.toast(`${t.short}에 ${p.name} 관심 문의를 보냈습니다 — 메시지를 확인하세요`, 3200);
      $.Router.go('portal-messages');
    },
  };
  Neg.Inq = Inq;
  $.Engine.ACTS.preOpen = (m: any) => { if (m.ctx && m.ctx.pid) setTimeout(() => Neg.open(m.ctx.pid, 'pre'), 50); };
  $.Engine.ACTS.buyOpen = (m: any) => { if (m.ctx && m.ctx.pid) setTimeout(() => $.Transfer.open(m.ctx.pid), 50); };
  // 문의가 잦아 불쾌해진 구단은 트레이드 제안을 받지 않는다
  if (!flags.club && typeof $.Trade !== 'undefined') { const tp0 = $.Trade.propose.bind($.Trade); $.Trade.propose = function (theirId: any) { const h = $.Player.find(theirId), ban = h && ($.App.state.inqBan || {})[h.t.id]; if (ban && ban > today()) { $.UI.toast(`${$.Sim.josa(h.t.short, '이', '가')} 잦은 문의에 불쾌해하며 ${$.Fmt.dayLabel(ban)}까지 제안을 받지 않겠다고 합니다.`, 3500); return; } return tp0(theirId); }; }
})();
}
