// 협상 테이블: 선수 계약 협상(재계약 · FA · 바이아웃 · 사전 계약) · 코치 재계약 · 코치 계약서. 규칙은 game/neg.ts Neg
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useGame, useRedraw, type Game } from '../../game';
import { imports, maxOf } from '../../../../rules/residency';
import { cx, dots, Face, Ovr, RoleIcon, TeamLogo } from '../../common';

const ROLE_ASK = [['none', '약속 없음'], ['rotation', '로테이션'], ['starter', '주전 보장']] as [string, string][];
const STANCE: Record<string, [string, string]> = { early: ['조기 재계약 의향', 'good'], cond: ['조건부 잔류', 'warn'], market: ['시장 평가 원함', 'warn'], leave: ['떠날 생각', 'bad'], retire: ['은퇴 고민', 'bad'] };
const TITLE: Record<string, string> = { renew: '재계약 협상', fa: 'FA 계약 협상', transfer: '바이아웃 영입 · 개인 조건', pre: '사전 계약 협상' };

/** 숫자 칸: 많이 · 조금 줄이기, 직접 쓰기, 조금 · 많이 늘리기. 쓴 값은 다 쓴 뒤(칸을 벗어나거나 Enter)에 받는다 */
function NumBox({ k, value, step, min, off, onSet }: { k: string; value: number; step: number; min?: number; off?: boolean; onSet: (v: number) => void }) {
  const input = useRef<HTMLInputElement>(null), set = useRef(onSet), shown = (+value || 0).toFixed(1);
  set.current = onSet;
  useLayoutEffect(() => { input.current!.value = shown; });
  useEffect(() => { const el = input.current!, done = () => set.current(+el.value || 0); el.addEventListener('change', done); return () => el.removeEventListener('change', done); }, []);
  const button = (d: number, sign: string) => <button type="button" data-d={d} disabled={off} onClick={() => onSet((+value || 0) + d)}>{sign}</button>;
  return <div className="nx-num" data-k={k}>{button(-step * 10, '−')}{button(-step, '‹')}<input ref={input} type="number" step="any" min={min} defaultValue={shown} disabled={off} />{button(step, '›')}{button(step * 10, '+')}</div>;
}

/** 여러 개 중 하나: [값, 이름, 못 고름] */
function Choice({ k, items, value, off, onPick }: { k: string; items: [string | number, string, boolean?][]; value: string | number; off?: boolean; onPick: (v: string) => void }) {
  return <div className="nx-seg" data-k={k}>{items.map(([v, label, no]) => <button key={v} type="button" data-v={v} className={String(value) === String(v) ? 'on' : ''} disabled={off || no} onClick={() => onPick(String(v))}>{label}</button>)}</div>;
}

/** 조건 한 줄: 이름 | 우리 제안 | 상대 요구 (ok: 맞는지, 모르면 비움) */
function Term({ k, label, unit, stars, ok, need, children }: { k?: string; label: string; unit?: string; stars?: ReactNode; ok?: boolean | null; need: ReactNode; children: ReactNode }) {
  const [cls, mark, state] = ok === true ? ['', '✓', 'ok'] : ok === false ? ['x', '!', 'no'] : ['q', '·', ''];
  return (
    <div className={cx('nx-row', state)} data-row={k}>
      <div className="nx-k">{unit ? label + ' ' : label}{unit && <small>{unit}</small>}{stars}</div>
      <div className="nx-ctl">{children}</div>
      <div className="nx-req"><i className={cx('nx-chk', cls)}>{mark}</i><span>{need}</span></div>
    </div>);
}

function Say({ mine, first, text }: { mine?: boolean; first: string; text: string }) {
  return <div className={cx('nx-say', mine ? 'm' : 'a')}>{!mine && <i className="nx-av sm">{first}</i>}<p>{text.split('\n').map((line, i) => <Fragment key={i}>{i > 0 && <br />}{line}</Fragment>)}</p></div>;
}

// ---------- 선수 협상 ----------
export function Negotiation({ neg, p, t, mode, S, init, close }: { neg: Game; p: Game; t: Game; mode: string; S: Game; init: Game; close: () => void }) {
  const { Contract, Market, Persona, Player, Roster, Squad, Transfer, Fmt, UI } = useGame(), redraw = useRedraw();
  const { o, maxY, canProt, canCore } = init, my = Roster.team(), A = neg.agent(p), W = neg.wants(p), M = (v: number): string => Player.money(v);
  const cur = !p.free ? Contract.of(p, t) : null, bid = mode === 'transfer' ? Transfer.open$(p.id) : null, st = mode === 'renew' ? Persona.stance(p, my) : null, cond = st && st.k === 'cond' ? st.cond : null;
  const [who] = useState(() => <div className="nx-pl"><Face p={p} className="nx-ph" /><div><b><Ovr p={p} size="lg" />{p.name}</b><span><RoleIcon role={p.role} label />{` · ${p.age || '-'}세 · ${p.free ? 'FA' : t.short} · ${Squad.LV[Contract.tier(p)] || '1군'}`}</span></div></div>);   // 여는 순간의 기량 그대로
  const impNote = Roster.isImport(p) ? `비거주 선수 · 선발은 ${maxOf(my.league)}명까지 (지금 다른 비거주 주전 ${imports(my.players.filter((x: Game) => !x.sub && x.id !== p.id && x.role !== p.role), my.league)}명)` : '';
  const over = !!(S.done || S.cool), raise = o.prot ? neg.protRaise() : 1, fit = neg.fits(p, S, o, maxY, cond), sug = neg.boSuggest(p, o);
  const change = (k: string, v: unknown) => { o[k] = v; redraw(); };
  const setNum = (k: string, min: number) => (v: number) => change(k, Math.max(min, Contract.r1(v)));
  const pickKind = (v: string) => { o.core = v === 'core'; o.prot = v === 'prot'; if (v === 'rot' && !o.buyout) o.buyout = sug; redraw(); };
  const kind = o.prot ? 'prot' : o.core ? 'core' : 'rot';
  // 연봉 · 역할을 얼마나 중요하게 보는지 (물어본 뒤에만)
  const stars = (v: number) => S.asked.top && v != null && <i className="nx-imp" title="선수가 중요하게 보는 정도">{'★'.repeat(v >= .45 ? 3 : v >= .3 ? 2 : 1)}</i>;

  const send = () => {
    if (neg.held(S)) { if (neg.finish(p, t, S, mode)) close(); else redraw(); return; }
    if (S.done || S.cool || S.refused) return;
    const offer = { prot: !!o.prot, salary: Contract.r1(o.salary || 0), years: o.years, option: o.option || null, signing: Contract.r1(o.signing || 0), promise: o.promise || 'none', core: !!o.core, buyout: neg.asBid(o).buyout || null, bonus: [...o.bonus] };
    if (offer.salary <= 0) { UI.toast('연봉을 입력하세요'); return; }
    neg.offer(p, S, offer); redraw();
  };
  const takeCounter = (x: Game, now: boolean) => { Object.assign(o, x, { bonus: [...(x.bonus || [])] }); if (now) send(); else redraw(); };
  const pitch = (k: string) => {
    const refused = !!S.refused;
    if (neg.Pitch.pitch(p, S, k) && refused) { neg.pitchReopen(p); neg.table(p, t, mode); return; }   // 대화가 열렸다: 새 협상으로
    redraw();
  };

  return (
    <div className="nx" role="dialog" aria-modal="true" style={{ '--c': t.color || '#3a4a6a' } as React.CSSProperties}>
      <header className="nx-hd">
        {who}
        <div className="nx-title"><small>{my.name}</small><b>{TITLE[mode] || '계약 협상'}</b><span>{
          mode === 'pre' && cur ? `${t.short} 계약이 끝나는 ${Fmt.dayLabel(cur.end)} 다음 날 합류 · 지금 팀 연봉 ${M(cur.salary)} 원`
            : bid ? `합의하면 ${t.short}에 바이아웃 ${M(bid.fee)} 원 지급`
              : cur ? `현재 ${M(cur.salary)} 원 · ${Contract.label(cur)}까지 · ${Contract.clauseText(cur)}` : '현재 계약 없음'}{impNote && <><br />{impNote}</>}</span></div>
        <div className="nx-ag"><i className="nx-av">{A.name.slice(0, 1)}</i><div><b>{A.name}</b><span>{A.agency + ' · '}<em className={cx('nx-kind', A.kind)}>{neg.KIND[A.kind][0]}</em></span></div>
          <div className="nx-pat"><small>인내심</small><div className="nx-pips">{Array.from({ length: S.max }, (_, i) => <i key={i} className={i < S.patience ? 'on' : ''} />)}</div></div></div>
        <button className="nx-x" aria-label="닫기" onClick={close}>×</button>
      </header>
      <div className="nx-body">
        <section className="nx-terms">
          <div className="nx-th"><h3>계약 조건</h3>{st && STANCE[st.k] && <em className={cx('nx-stance', STANCE[st.k]![1])} title={st.why.join(', ')}>{STANCE[st.k]![0]}</em>}<Mood mood={neg.mood(p, S, o)} /></div>
          <div className="nx-head"><span>항목</span><span>우리 제안</span><span>에이전트 요구</span></div>
          <div className="nx-rows">
            <Term k="salary" label="연봉" unit="억 원 / 년" stars={stars(W.w.money)} ok={fit.salary} need={!S.ask ? <small>대화가 열리면 알 수 있습니다</small> : <>{`${M(neg.needSalary(p, S, neg.asBid(o)))} 원 `}<small>지금 조건 기준 · 다른 조건을 맞추면 내려갑니다</small>{cond && cond.salary && <small>{`잔류 조건 ${M(cond.salary)} 원 이상`}</small>}{raise > 1 && <small>보호 +10%</small>}</>}>
              <NumBox k="salary" value={o.salary} step={.1} min={.05} off={over} onSet={setNum('salary', .05)} />
              <div className="nx-quick">{([['ask', '요구액', 1], ['95', '−5%', .95], ['90', '−10%', .9]] as [string, string, number][]).map(([q, label]) => <button key={q} type="button" data-q={q} disabled={over} onClick={() => { const a = S.ask * raise; change('salary', Contract.r1(q === 'ask' ? a : a * +q / 100)); }}>{label}</button>)}</div>
            </Term>
            <Term k="years" label="계약 기간" ok={fit.years} need={<>{`${Math.min(maxY, W.years)}년` + (maxY < 3 ? ' ' : '')}{maxY < 3 && <small>{`입대 기한까지 최대 ${maxY}년`}</small>}</>}><Choice k="years" items={[1, 2, 3].map(y => [y, y + '년', y > maxY])} value={o.years} off={over} onPick={v => change('years', +v)} /></Term>
            <Term k="option" label="+1년 옵션" ok={fit.option} need={fit.option == null ? <small>기간을 물어보면 알 수 있습니다</small> : ({ player: '+1년 선수 옵션 원함', any: '상관없음', none: '구단 옵션은 피하고 싶음' } as Record<string, string>)[W.opt]}><Choice k="option" items={[['', '없음'], ['player', '선수 옵션'], ['team', '구단 옵션']]} value={o.option ?? ''} off={over} onPick={v => change('option', v || null)} /></Term>
            <Term k="promise" label="팀 내 역할" stars={stars(W.w.play)} ok={fit.promise} need={W.role === 'starter' && W.s >= 65 ? (cond && cond.promise ? <b className="must">주전 보장 필수</b> : '주전 보장 원함') : '상관없음'}><Choice k="promise" items={ROLE_ASK} value={o.promise ?? ''} off={over} onPick={v => change('promise', v)} /></Term>
            <Term k="kind" label="계약 종류" need="바이아웃이 낮을수록 선호">
              <Choice k="kind" items={[...(canCore ? [['core', '핵심 플랜']] : []), ['rot', '로테이션 · 바이아웃'], ...(canProt ? [['prot', '유망주 보호']] : [])] as [string, string][]} value={kind} off={over} onPick={pickKind} />
              <div className="nx-kind-note">{!canCore && kind === 'rot' && <small>{'핵심 플랜은 1군 선수만 맺을 수 있습니다' + (canProt ? ' · 유망주는 유망주 보호로 지키세요' : '')}</small>}
                {kind === 'core' ? '바이아웃 없음 — 다른 구단이 데려갈 수 없습니다 (1군에서 빠져 두 달이 지나면 선수가 바이아웃 조항을 요구합니다)' : kind === 'prot' ? '고액 보호 바이아웃 (요구 연봉 +10%, 팀당 2명)'
                  : <>{'바이아웃 '}<NumBox k="buyout" value={o.buyout} step={.5} min={.5} off={over} onSet={setNum('buyout', .5)} /><small>{`권장 ${M(sug)} 원`}</small></>}</div>
            </Term>
            <Term k="signing" label="계약금" unit="억 원" need={<small>있으면 연봉 부담을 덜 수 있습니다</small>}><NumBox k="signing" value={o.signing} step={.5} min={0} off={over} onSet={setNum('signing', 0)} /></Term>
            <Term k="bonus" label="성과 보너스" need={<small>조건을 이루면 연봉의 비율만큼 지급 · 클수록 만족</small>}><BonusChips o={o} off={over} onToggle={k => change('bonus', o.bonus.includes(k) ? o.bonus.filter((x: string) => x !== k) : [...o.bonus, k])} /></Term>
          </div>
          <Totals my={my} p={p} cur={mode === 'renew' ? cur : null} o={o} />
        </section>
        <section className="nx-talk">
          <Log log={S.log} first={A.name.slice(0, 1)} />
          <div className="nx-offers">{(mode === 'fa' || mode === 'pre') && <RivalOffers p={p} S={S} kind={A.kind} list={neg.rivalOffers(p)} />}</div>
          <div className="nx-ctr">{S.counter && !over && !S.pending && <div className="nx-cc"><small>에이전트 역제안</small>{[['a', 'A안', S.counter], ['b', 'B안', S.counterB]].map(([k, name, x]) => x && (
            <div key={k} className="nx-cc-r"><span><em>{name}</em><Sheet x={x} /></span><button type="button" className="btn-primary btn-sm" data-cc={k} onClick={() => takeCounter(x, true)}>이 조건으로 제안</button><button type="button" className="btn-ghost btn-sm" data-ccl={k} onClick={() => takeCounter(x, false)}>불러오기</button></div>))}</div>}</div>
          <div className="nx-qs">{!over && !S.pending && neg.QUESTIONS.filter(([k]: [string]) => !S.asked[k]).map(([k, label]: [string, string]) => <button key={k} type="button" data-ask={k} onClick={() => { neg.answer(p, S, k); redraw(); }}>{label}</button>)}</div>
          <div className="nx-pitch"><Vision neg={neg} p={p} S={S} onPitch={pitch} /></div>
        </section>
      </div>
      <footer className="nx-ft"><Note neg={neg} p={p} S={S} deadline={() => Fmt.dayLabel(Market.deadline(p))} /><button className="btn-ghost nx-quit" onClick={close}>협상 종료</button>
        {neg.held(S) ? <button className="btn-primary nx-send" data-sign="1" onClick={send}>계약서에 사인</button> : <button className="btn-primary nx-send" disabled={!!(over || S.refused)} onClick={send}>제안하기</button>}</footer>
    </div>
  );
}

function Mood({ mood: [label, cls, width] }: { mood: [string, string, number] }) {
  return <div className="nx-mood"><small>에이전트 반응</small><div className={cx('nx-meter', cls)}><i style={{ width: width + '%' }} /></div><b className={cls}>{label}</b></div>;
}

/** 대화. 새 말이 붙을 때마다 맨 아래로 */
function Log({ log, first }: { log: Game[]; first: string }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { box.current!.scrollTop = 1e6; });
  return <div className="nx-log" ref={box}>{log.map((m, i) => <Say key={i} mine={m.who === 'me'} first={first} text={String(m.text ?? '')} />)}</div>;
}

function BonusChips({ o, off, onToggle }: { o: Game; off: boolean; onToggle: (k: string) => void }) {
  const { Bonus, Contract, Player } = useGame();
  return <div className="nx-chips">{Object.entries(Contract.BONUS as Record<string, string>).map(([k, label]) => { const pct = Math.round(Bonus.RATE[k] * 100); return (
    <button key={k} type="button" data-b={k} className={o.bonus.includes(k) ? 'on' : ''} disabled={off} title={`조건을 이루면 연봉의 ${pct}%를 지급합니다`} onClick={() => onToggle(k)}>{label + ' '}<small>{`${pct}% · ${Player.money(Bonus.amount(o.salary, k))}`}</small></button>); })}</div>;
}

/** 이 제안이면: 연봉 예산 여유 · 균형 지출 부담금(LCK) · 총 계약 규모. cur은 재계약일 때 지금 계약 */
function Totals({ my, p, cur, o }: { my: Game; p: Game; cur: Game; o: Game }) {
  const { Club, Contract, Player } = useGame(), M = (v: number): string => Player.money(v), left = Club.wageRoom(my) + (cur ? cur.salary : 0) - (o.salary || 0);
  const tax = my.league === 'LCK' && Club.capOn('LCK') ? { now: Club.tax(my).tax, then: Club.tax(my, { pid: p.id, salary: o.salary || 0 }).tax } : null;
  return (
    <div className="nx-fin">
      <div><small>연봉 예산 여유 (제안 후)</small><b className={left < 0 ? 'neg' : ''}>{(left < 0 ? '−' : '') + M(Math.abs(left))}</b><em>{cur && `지금 연봉 ${M(cur.salary)}`}</em></div>
      {tax && <div><small>균형 지출 부담금</small><b>{M(tax.then)}</b><em className={tax.then > tax.now ? 'neg' : ''}>{tax.then > tax.now ? '+' + M(tax.then - tax.now) : '변화 없음'}</em></div>}
      <div><small>총 계약 규모</small><b>{M(Contract.r1((o.salary || 0) * o.years + (o.signing || 0)))}</b><em>{`${o.years}년${o.signing ? ` · 계약금 ${M(o.signing)}` : ''}`}</em></div>
    </div>);
}

/** 받은 제안 (FA · 사전 계약): 에이전트 성격에 따라 보이는 정도가 다르다 — 강경: 구단 · 연봉 / 무난: 수 · 대략 최고액 / 우호: 수만 */
function RivalOffers({ p, S, kind, list }: { p: Game; S: Game; kind: string; list: Game[] }) {
  const { Fmt, Market, Player } = useGame(), M = (v: number): string => Player.money(v), decide = Market.dls()[p.id];
  if (!list.length && !S.pending) return null;
  return (
    <div className="nx-of"><small>{'이 선수가 받은 제안' + (decide ? ` · 결정 ${Fmt.dayLabel(decide)}` : '')}</small>
      {kind === 'tough' ? list.map((x, i) => <span key={i}><TeamLogo team={x.t} size="xs" />{` ${x.t.short} `}<b>{M(x.v)}</b></span>)
        : kind === 'normal' ? <span>{`${list.length}개 구단 · 최고 `}<b>{M(Math.max(1, Math.round(list[0] ? list[0].v : 0)))}</b>{' 안팎'}</span>
          : <span>{`${list.length}개 구단에서 제안 `}<small>(금액은 말하지 않습니다)</small></span>}
      {S.pending && <span className="me">{'우리 제안 '}<b>{M((S.bid || {}).salary || 0)}</b>{' · 검토 중'}</span>}</div>);
}

/** 역제안 조건 한 줄 */
function Sheet({ x }: { x: Game }) {
  const { Contract, Player } = useGame(), M = (v: number): string => Player.money(v);
  const rest = [`${x.years}년${x.option ? ' + ' + Contract.OPT[x.option] : ''}`, x.promise && x.promise !== 'none' && Contract.PROMISE[x.promise], x.prot ? '유망주 보호' : x.core ? '핵심 플랜' : x.buyout && `바이아웃 ${M(x.buyout)}`, x.signing && `계약금 ${M(x.signing)}`].filter(Boolean);
  return <>{'연봉 '}<b>{M(x.salary)}</b>{rest.map(r => ' · ' + r).join('')}</>;
}

/** 비전 제시: 협상마다 두 번까지 (대화를 거절한 우승 지향 선수에게도) */
function Vision({ neg, p, S, onPitch }: { neg: Game; p: Game; S: Game; onPitch: (k: string) => void }) {
  const box = useRef<HTMLDetailsElement>(null), used = S.pitches || {}, n = Object.keys(used).length;
  useLayoutEffect(() => { if (box.current) box.current.open = !!(neg._ptOpen || S.refused); });
  if (S.cool || (S.done && !S.refused) || S.pending || (S.refused && S.refused !== 'win')) return null;
  return (
    <details className="nx-pt" ref={box} onToggle={e => { neg._ptOpen = e.currentTarget.open; }}><summary>{'비전 제시 '}<small>{`${2 - n}번 남음 · 선수 성향에 맞는 약속일수록 효과가 큽니다`}</small></summary>
      <div className="nx-pt-list">{neg.Pitch.cards(p, S.mode).map((c: Game) => { const u = used[c.k], dots = Math.max(1, Math.round(c.cred * 3)); return (
        <button key={c.k} type="button" data-pitch={c.k} disabled={!!u || n >= 2} className={u ? (u.ok ? 'ok' : 'no') : ''} onClick={() => onPitch(c.k)}><b>{c.label}</b><small>{c.sub}</small><i>{`설득력 ${'●'.repeat(dots)}${'○'.repeat(3 - dots)}${u ? (u.ok ? ' · 통했다' : ' · 안 통했다') : ''}`}</i></button>); })}</div></details>);
}

/** 맨 아래 안내 한 줄 */
function Note({ neg, S, deadline }: { neg: Game; p: Game; S: Game; deadline: () => string }) {
  return <div className="nx-note">{neg.held(S) ? <>{'합의했습니다 · '}<b>{dots(S.hold)}</b>까지 사인하지 않으면 무효가 됩니다</>
    : S.refused ? '선수 측이 지금은 협상하지 않겠다고 합니다' : S.cool ? `협상이 결렬됐습니다 · ${dots(S.cool)}부터 다시 협상할 수 있습니다`
      : S.pending ? <>{'다른 팀 제안과 함께 검토 중 · '}<b>{deadline()}</b>{' 결정 — 조건을 올려 다시 제안할 수 있습니다'}</>
        : S.done ? '협상이 끝났습니다' : `제안 ${S.rounds}회 · 인내심이 바닥나면 7일 동안 다시 협상할 수 없습니다`}</div>;
}

// ---------- 코치 ----------
/** 우리 코치 재계약: 연봉 · 기간만. sign이 참을 돌려주면 닫는다 */
export function CoachRenewal({ p, t, cur, ask, sign, close }: { p: Game; t: Game; cur: Game; ask: number; sign: (o: { salary: number; years: number }) => boolean; close: () => void }) {
  const { Contract, Player, Roster } = useGame(), redraw = useRedraw(), M = (v: number): string => Player.money(v), o = useRef({ salary: ask, years: 2 }).current;
  return (
    <div className="nx nx-coach" style={{ '--c': t.color || '#3a4a6a' } as React.CSSProperties}>
      <header className="nx-hd"><div className="nx-pl"><Face p={p} className="nx-ph" /><div><b>{p.name}</b><span>{`코칭스태프 · ${t.short}`}</span></div></div>
        <div className="nx-title"><small>{Roster.team().name}</small><b>코치 재계약</b><span>{`현재 ${M(cur.salary || 0)} 원 · ${Contract.label(cur)}까지`}</span></div><div /><button className="nx-x" aria-label="닫기" onClick={close}>×</button></header>
      <div className="nx-body">
        <section className="nx-terms"><div className="nx-th"><h3>계약 조건</h3></div><div className="nx-head"><span>항목</span><span>우리 제안</span><span>코치 요구</span></div>
          <div className="nx-rows">
            <Term label="연봉" unit="억 원 / 년" ok={o.salary >= ask * .97} need={`${M(ask)} 원`}><NumBox k="salary" value={o.salary} step={.1} onSet={v => { o.salary = Math.max(.1, Contract.r1(v)); redraw(); }} /></Term>
            <Term label="계약 기간" ok need="상관없음"><Choice k="years" items={[[1, '1년'], [2, '2년'], [3, '3년']]} value={o.years} onPick={v => { o.years = +v; redraw(); }} /></Term>
          </div></section>
        <section className="nx-talk"><div className="nx-log"><Say first={p.name.slice(0, 1)} text={`감독님, 계속 함께하자고 해 주셔서 감사합니다. 연봉은 ${M(ask)} 원이면 좋겠습니다.`} /></div></section></div>
      <footer className="nx-ft"><div className="nx-note">코치는 바이아웃 없이 계약합니다 · 요구 연봉 이상이면 사인합니다</div><button className="btn-ghost nx-quit" onClick={close}>닫기</button><button className="btn-primary nx-send" onClick={() => { if (sign(o)) close(); }}>계약하기</button></footer>
    </div>
  );
}

/** FA 코치 계약서 한 장. 쓴 값은 form에 담긴다 */
export function CoachContract({ now, ask, form }: { now: number | null; ask: number; form: { salary: number; years: number } }) {
  const { Player } = useGame();
  return (
    <div className="neg">
      <div className="neg-row"><span>현재 연봉</span><b>{now != null ? Player.money(now) + ' 원' : '없음'}</b></div>
      <div className="neg-row"><span>요구 연봉</span><b>{Player.money(ask) + ' 원'}</b></div>
      <label className="field"><span>제시 연봉 (억 원)</span><input className="sh-sal" type="number" step="0.05" min="0.05" defaultValue={ask.toFixed(1)} onChange={e => { form.salary = +e.target.value || 0; }} /></label>
      <label className="field"><span>계약 기간</span><select className="sh-yrs" defaultValue="2" onChange={e => { form.years = +e.target.value; }}><option value="1">1년</option><option value="2">2년</option><option value="3">3년</option></select></label>
      <p className="cr-note">코칭스태프는 계약서 한 장으로 처리합니다. 요구 연봉 이상이면 사인합니다.</p>
    </div>);
}
