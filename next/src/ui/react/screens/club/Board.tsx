// 구단 > 이사회 · 이사회 회의실 · 구단 역사. 계산과 회의 진행은 game/club.ts Club · Board · BoardMeet
import { Fragment, useEffect, useLayoutEffect, useRef } from 'react';
import { useGame, useRedraw, type Game } from '../../game';
import { CardHead, cx, dots, Img, OldHtml, PageHead, Stars, TeamLogo } from '../../common';

// ---------- 이사회 ----------
export function BoardPage({ club }: { club: Game }) {
  const { Schedule } = useGame(), { trust, message, goals } = club.boardData();
  return (
    <div className="cr-page">
      <PageHead title="이사회 기대치" sub={`${Schedule.season()} 시즌 이사회 목표와 지금 달성 정도입니다.`} />
      <Contract />
      <div className="cr-grid">
        <div className="card cr-rep-main"><span className="cr-rep-k">이사회 신뢰</span><b className="cr-rep-l">{trust >= 70 ? '굳건함' : trust >= 50 ? '보통' : trust >= 30 ? '불안' : '위기'}</b>
          <div className="cr-ladder"><div className="cr-ladder-bar"><i style={{ width: trust + '%' }} /></div></div><small>신뢰가 바닥나면 경질될 수 있습니다.</small></div>
        <div className="card"><CardHead title="이사회 메시지" /><p className="cr-bg">{`"${message}"`}</p></div>
      </div>
      <div className="card"><CardHead title="시즌 목표" />
        <table className="rs-table"><thead><tr><th>분야</th><th>목표</th><th>중요도</th><th>현재</th></tr></thead>
          <tbody>{goals.map(([area, goal, weight, [text, cls]]: [string, string, number, [string, string]]) => <tr key={area}><td><b>{area}</b></td><td>{goal}</td><td><Stars n={weight} /></td><td><span className={'ot-st ' + cls}>{text}</span></td></tr>)}</tbody></table>
      </div>
    </div>
  );
}
/** 회의가 잡혀 있으면 안내, 아니면 감독 계약 요약 */
function Contract() {
  const { App, Board, BoardMeet, Fin, Router } = useGame(), c = Board.contract(), go = () => Router.go('club-meeting'), st = BoardMeet.st();
  if (!c) return null;
  if (BoardMeet.pending()) return <div className="card bm-banner on"><div><b>{BoardMeet.CALL}</b><span>{BoardMeet.why()}</span></div><button className="btn-primary" onClick={go}>회의실로</button></div>;
  const text = (c.goal ? `목표 ${c.goal.text} (리그 ${c.goal.rank}위${c.goal.rank > 1 ? ' 안' : ''})` : '') + (c.budget ? ` · 영입 예산 ${Fin.money(c.budget.transfer)}` : '') + (c.leaving ? ' · 재계약 거절함' : c.renewed ? ' · 재계약 완료' : '');
  return <div className="card bm-banner"><div><b>{'감독 계약 ' + (c.to ? dots(c.to) + '까지' : '')}</b><span>{text}</span></div>{st && st.team === App.state.teamId && <button className="btn-ghost" onClick={go}>지난 회의 기록</button>}</div>;
}

// ---------- 회의실 ----------
const AGENDA: Record<string, string> = { goal: '시즌 목표', budget: '예산', wage: '연봉 예산', transfer: '영입 예산', years: '계약 기간', renew: '재계약 기간', sign: '서명' };
export function MeetingRoom({ meet }: { meet: Game }) {
  const { App, Router, World } = useGame(), redraw = useRedraw(), log = useRef<HTMLDivElement>(null), D = meet.st(), exit = () => Router.go('club-board');
  // 이사회가 답하는 데 시간이 걸린다(타이머) → 답이 오면 게임 쪽에서 다시 그리라고 부른다
  useEffect(() => { meet.redraw = redraw; return () => { if (meet.redraw === redraw) meet.redraw = null; }; }, [meet, redraw]);
  useLayoutEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; });
  if (!D || D.team !== App.state.teamId) return <div className="cr-page"><div className="card"><h3>이사회 회의실</h3><p className="cr-dim">지금 잡힌 이사회 회의가 없습니다.</p><button className="btn-ghost" onClick={exit}>이사회 화면으로</button></div></div>;
  const t = App.db.teams.find((x: Game) => x.id === D.team), now = meet.item(), first = D.kind === 'first', renew = D.kind === 'renew', season = D.kind === 'season';
  const [mood, moodCls] = D.mood >= 3 ? ['만족', 'good'] : D.mood <= -5 ? ['불편', 'bad'] : D.mood < 0 ? ['신중', 'warn'] : ['보통', ''];
  const name = (App.state.manager || {}).name || '감독', options: Game[] = D.done || D.busy ? [] : meet.opts();
  return (
    <div className={cx('bm', first && !D.done && 'bm-full')}>
      <header className="bm-hd"><TeamLogo team={t} size="bm-logo" /><div><b>{first ? (D.legacy ? '이사회 정기 회의' : '부임 첫 이사회 미팅') : season ? '새 시즌 이사회 회의' : '이사회 회의실'}</b><span>{`${t!.name} · ${renew ? '감독 재계약' : season ? (D.only ? '시즌 예산' : '시즌 목표 · 예산') : '감독 계약 조건'}`}</span></div>
        <div className="bm-steps">{D.agenda.map((a: string, i: number) => <i key={a} className={D.agreed[a] || (a === 'sign' && D.done) ? 'ok' : i === D.step && !D.done ? 'now' : ''}>{AGENDA[a]}</i>)}</div>
        <div className="bm-trust"><small>이사회 신뢰</small><b>{Math.round(World.rel().board)}</b>{D.mood !== 0 && <em className={D.mood > 0 ? 'pos' : 'neg'}>{(D.mood > 0 ? '+' : '') + D.mood}</em>}</div></header>
      <div className="bm-body">
        <section className="bm-room">
          <div className="bm-table">
            <div className="bm-seat b"><span className="bm-av" style={{ '--c': t!.color || '#3a4a6a' } as React.CSSProperties}>대표</span><div><b>{t!.short + ' 대표이사'}</b><small>이사진 4명 배석</small></div><em className={cx('bm-mood', moodCls)}>{mood}</em></div>
            <div className="bm-seat m"><div><b>{name}</b><small>감독</small></div><span className="bm-av me">{name.slice(0, 1)}</span></div>
          </div>
          <div className="bm-log" ref={log}>{D.log.map((x: Game, i: number) => <div key={i} className={cx('bm-say', x.who, x.mood > 0 ? 'up' : x.mood < 0 && 'down')}><p dangerouslySetInnerHTML={{ __html: x.text }} /></div>)}{D.busy && <div className="bm-say b typing"><p><i /><i /><i /></p></div>}</div>
          <div className="bm-act">{meet.splits() && !D.done && !D.busy && ['budget', 'sign'].includes(now) && <Split meet={meet} t={t} onChange={redraw} />}{D.done ? <button className="btn-ghost" onClick={exit}>회의실 나가기</button>
            : now === 'sign' ? <button className="bm-sign" onClick={() => meet.sign()}>{renew ? '재계약서에 서명' : season ? (D.only ? '시즌 예산 확정' : '목표 · 예산 확정') : '계약서에 서명'}</button>
            : options.map((o, i) => <button key={i} className="bm-opt" data-i={i} onClick={() => meet.pick(i)}><b>{o.label}</b>{o.sub && <small>{o.sub}</small>}</button>)}</div>
        </section>
        <aside className="bm-side">
          <div className="bm-card"><h4>{renew ? '재계약 조건' : season ? '이번 시즌' : '계약 조건'}</h4><Terms meet={meet} t={t} /></div>
          <div className="bm-card"><h4>참고</h4>
            <p>이사회는 감독 평판과 구단 위상을 보고 조건을 정합니다. 무리한 요구는 거절될 수 있고, 거절되면 신뢰가 깎입니다.</p>
            <p>{renew ? '재계약을 거절하면 계약이 끝날 때까지 팀을 맡고, 그 사이 다른 팀의 면접 제안을 기다립니다.' : '시즌 목표를 크게 밑돌면 신뢰가 떨어지고, 바닥나면 경질될 수 있습니다.'}</p></div>
        </aside>
      </div>
    </div>
  );
}
/** 지금까지 정한 조건들 */
function Terms({ meet, t }: { meet: Game; t: Game }) {
  const D = meet.st(), d = D.deal, money = meet.money.bind(meet), end = +useGame().Board.contract().to.slice(0, 4);
  const B = meet.splits() && meet.budgets(t);
  const goal: [string, string, string, string[]] = ['goal', D.kind === 'renew' ? '다음 시즌 목표' : '시즌 목표', d.goalText, [`리그 ${d.rank}위${d.rank > 1 ? ' 안' : ''}`]];
  const only = !!D.only, terms: [string, string, string, string[]][] = D.kind === 'season' ? [goal, ...(B ? [['budget', '총예산', money(B.total), [`연봉 ${money(B.wage)} · 영입 ${money(B.transfer)}`]] as [string, string, string, string[]]] : [])] : D.kind === 'renew' ? [goal, ['transfer', '영입 예산', money(d.transfer), []], ['renew', '재계약 기간', `${d.years}년 · ${end + d.years}.11.30까지`, []]]
    : [goal, ['budget', '총예산', money(B.total), [`연봉 ${money(B.wage)} · 영입 ${money(B.transfer)}`]], ['years', '계약 기간', d.years + '년', d.years === 1 ? ['결과를 보고 결정'] : []]];
  return <>{terms.map(([k, label, text, notes]) => { const [cls, state] = D.agreed[k] || (only && k === 'goal') || (k === 'budget' && D.agreed.transfer) ? ['ok', '합의'] : D.agenda.indexOf(k) === D.step ? ['now', '논의 중'] : ['', '대기']; return (
    <div key={k} className={cx('bm-term', cls)}><span>{label}</span><b>{text + (notes.length ? ' ' : '')}{notes.map((n, i) => <Fragment key={n}>{i > 0 && ' '}<small>{n}</small></Fragment>)}</b><em>{state}</em></div>); })}</>;
}
/** 총예산을 연봉 ↔ 영입으로 나누는 막대. 오른쪽(+)이 '영입에 더' — deal.shift는 + 가 연봉 쪽이라 부호가 반대다 */
function Split({ meet, t, onChange }: { meet: Game; t: Game; onChange: () => void }) {
  const { wage, transfer, total, shift } = meet.budgets(t), [toTransfer, toWage] = meet.range(t), { Club } = useGame(), end = Club.expiring(t), pay = Club.payroll(t) - end.pay, money = meet.money.bind(meet);
  return (
    <div className="bm-split"><h4>{'예산 나누기 '}<small>{'총 ' + money(total)}</small></h4>
      <div className="bm-sv"><div><small>선수 연봉</small><b className="bm-w">{money(wage)}</b></div><div><small>영입 (바이아웃 · 이적료)</small><b className="bm-t">{money(transfer)}</b></div></div>
      <input type="range" className="bm-slide" aria-label="연봉과 영입 예산 나누기" min={-toWage} max={-toTransfer} step="1" value={-shift} onChange={e => { meet.st().deal.shift = -e.target.value; onChange(); }} />
      <div className="bm-sl"><span>← 연봉에 더</span><span>영입에 더 →</span></div><p className="bm-rm">{`${end.n ? '계약이 남은 선수 연봉' : '지금 선수단 연봉'} ${money(pay)} · ` + (wage >= pay ? `여유 ${money(wage - pay)}` : `${money(pay - wage)} 모자람`)}</p></div>
  );
}

// ---------- 구단 역사 ----------
export function HistoryPage({ club }: { club: Game }) {
  const { App, Fame, G, Results, Rivalry, Schedule } = useGame(), { t, titles, season, events, record } = club.historyData(), fame = Fame.team(t), rivals: Game[] = Rivalry.forTeam(t.id);
  return (
    <div className="cr-page">
      <div className="card cr-id"><TeamLogo team={t} size="lg" /><div className="cr-id-main"><h2>{t.name}</h2><div className="cr-id-meta">{`${t.league} · ${G.country(t)} · 구단 평판 `}<Stars n={t.rep || 2} />{' '}<b>{fame}</b>{' ' + Fame.teamTitle(fame)}</div></div>
        <div className="cr-id-rep"><span>월즈 우승</span><b>{titles.length + '회'}</b></div></div>
      <div className="cr-grid">
        <div className="card"><CardHead title="월드 챔피언십 우승" />
          {titles.length ? <div className="hs-titles">{titles.map((w: Game) => <div key={w.year} className="hs-title"><Img src={w.photo} fallback={null} /><b>{w.year}</b><span>{w.team}</span></div>)}</div> : <p className="ms-none">아직 월즈 우승이 없습니다. 첫 우승의 주인공이 되어 보세요.</p>}
        </div>
        <div className="card"><CardHead title={`${season} 시즌`}><a href="#match-history">경기 기록</a></CardHead>
          <p className="pp-line">{'전체 '}<b>{`${record.w}승 ${record.l}패`}</b></p>
          {events.length ? events.map(([id, v]: [string, Game]) => <div key={id} className={cx('mh-row hs-ev', v.w >= v.l ? 'w' : 'l')}><span>{Results.ev(id).name}</span><b>{`${v.w}승 ${v.l}패`}</b></div>) : <p className="ms-none">기록 없음</p>}
        </div>
      </div>
      {rivals.length > 0 && <div className="card"><CardHead title="라이벌" /><div className="rv-list">{rivals.map(r => { const o = Schedule.team(Rivalry.other(r, t.id)), rec = t.id === App.state.teamId && Rivalry.record(r); return (
        <div key={r.name} className="rv-row"><TeamLogo team={o} size="sm" /><div><OldHtml html={Rivalry.badge(r)} />{' '}<b>{'vs ' + o!.name}</b><p>{r.desc}</p></div>{rec && <span className="num">{`${rec.w}승 ${rec.l}패`}</span>}</div>); })}</div></div>}
    </div>
  );
}
