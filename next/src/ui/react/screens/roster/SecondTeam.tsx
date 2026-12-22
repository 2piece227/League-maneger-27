// 로스터 > 챌린저스 · 아카데미. 자료와 이동 규칙은 game/squad.ts Squad
import type { ReactNode } from 'react';
import { useGame, useRedraw, type Game } from '../../game';
import { CardHead, cx, dots, HeadStats, OldHtml, PageHead, PlayerCell, RoleIcon, signed, Stars, TeamLogo } from '../../common';

export function Challengers({ squad }: { squad: Game }) {
  const { App, Loan, Router } = useGame(), redraw = useRedraw(), d = squad.clData(), { t, ct, standings, last, played } = d;
  const auto = App.state.clAuto !== false, loan = Loan.card();
  return (
    <div className="cr-page">
      <div className="card rs-head">
        <div className="rs-title"><h2>{ct ? <><TeamLogo team={{ ...ct, color: t.color }} size="xs" />{' ' + ct.name}</> : '챌린저스'}</h2><span>2군입니다. 경기는 2군 코치가 맡고, 결과와 내부 평가만 보고받습니다.</span>
          <button className="btn-ghost btn-sm" style={{ marginLeft: 10 }} title="2군 선수가 팀을 떠나 포지션이 비면 아카데미에서 바로 올립니다" onClick={() => { App.state.clAuto = !auto; Router.go(Router.current()); }}>{`자동 충원 ${auto ? '켜짐' : '꺼짐'}`}</button></div>
        <HeadStats items={[['인원', `${t.cl.length}/${squad.CL_MAX}`], ['CL 순위', played ? `${standings.findIndex((r: Game) => r.id === t.id) + 1}위` : '-'], ['2군 코치', squad.coach()]]} />
      </div>
      {t.league !== 'LCK' && <div className="card ac-empty"><p className="ms-none">{`${ct.made ? '실제 2군 데이터가 없어 생성 선수로 꾸린 2군입니다.' : `최근 출전 대회: ${ct.circuit || '-'}`} 매월 2군 대회 순위가 메시지로 옵니다.`}</p><Places list={App.state.secResults} of={10} /></div>}
      <Players list={t.cl} squad={squad} onChange={redraw}>챌린저스 선수가 없습니다.</Players>
      {loan && <OldHtml html={loan} />}
      {t.league === 'LCK' && (
        <div className="sqv-two">
          <div className="card"><CardHead title={`LCK CL ${d.year} 순위`} />
            <table className="rs-table"><thead><tr><th className="num">#</th><th>팀</th><th className="num">승</th><th className="num">패</th><th className="num">세트</th></tr></thead>
              <tbody>{standings.map((r: Game, i: number) => <tr key={r.id} className={cx(r.id === t.id && 'mine')}><td className="num">{i + 1}</td><td>{d.name(r.id).name || d.name(r.id).short}</td><td className="num">{r.w}</td><td className="num">{r.l}</td><td className="num">{signed(r.sw - r.sl)}</td></tr>)}</tbody></table>
            {d.start && <p className="ms-none" style={{ padding: '10px 14px' }}>{`시즌은 ${dots(d.start)}에 시작합니다.`}</p>}</div>
          <div className="card"><CardHead title="최근 경기" />
            {last.length ? last.map((g: Game, i: number) => { const home = g.a === t.id, a = home ? g.sa : g.sb, b = home ? g.sb : g.sa; return <div key={i} className={cx('sqv-res', a > b ? 'w' : 'l')}><span>{g.d.slice(5).replace('-', '.')}</span><b>{`${a}:${b}`}</b><span>{`vs ${d.name(home ? g.b : g.a).short}`}</span></div>; })
              : <p className="ms-none" style={{ padding: '10px 14px' }}>아직 경기가 없습니다.</p>}</div>
        </div>)}
    </div>
  );
}

export function Academy({ squad }: { squad: Game }) {
  const { App } = useGame(), redraw = useRedraw(), t = squad.team(), res: Game[] = App.state.acResults || [], latest = res[res.length - 1];
  return (
    <div className="cr-page">
      <PageHead title="아카데미" sub="연습생입니다. 인원 제한은 없고, 매월 아카데미 대회에 5명 이상이면 참가합니다. 잘하는 선수는 챌린저스로 올리세요.">
        <HeadStats items={[['연습생', `${t.academy.length}명`], ['최근 대회', latest ? latest.place + '위' : '-']]} />
      </PageHead>
      <Players list={t.academy} squad={squad} onChange={redraw}>아직 연습생이 없습니다. 훈련 › 솔랭 순위에서 테스트를 제의해 보세요.</Players>
      {res.length > 0 && <div className="card"><CardHead title="아카데미 대회" /><Places list={res} of={12} /></div>}
    </div>
  );
}

/** 월별 대회 순위 최근 6번 */
function Places({ list, of }: { list?: Game[]; of: number }) {
  return <>{(list || []).slice(-6).reverse().map((r, i) => <div key={i} className={cx('sqv-res', r.place <= 3 && 'w')}><span>{r.d.slice(0, 7).replace('-', '.')}</span><b>{`${r.place}위`}</b><span>{`${of}팀 중`}</span></div>)}</>;
}

function Players({ list, squad, onChange, children }: { list: Game[]; squad: Game; onChange: () => void; children: ReactNode }) {
  const { Attributes, Loan, Player } = useGame();
  return (
    <div className="card rs-table-wrap" style={{ padding: 0 }}><table className="rs-table sqv-table">
      <thead><tr><th>이름</th><th>포지션</th><th className="num">나이</th><th>현재 기량</th><th>잠재력</th><th>계약</th><th /></tr></thead>
      <tbody>{list.length ? list.map(p => (
        <tr key={p.id} data-pid={p.id} className="sq-click" onClick={e => { if (!(e.target as Element).closest('button')) Player.open(p.id); }}>
          <td><PlayerCell p={p} real={p.nativeName || p.realName || (p.gen ? '아카데미 출신' : '')} /></td>
          <td><RoleIcon role={p.role} /></td><td className="num">{p.age || '-'}</td>
          <td>{p.ca != null ? <Stars n={Attributes.stars(p.ca)} /> : '-'}</td>
          <td>{p.pa != null ? <span className="sq-pot"><Stars n={Attributes.stars(p.pa)} /><small>{`최고 ${squad.potRange(p)}`}</small></span> : '-'}</td>
          <td>{p.contractEnd ? p.contractEnd.slice(0, 7).replace('-', '.') : '-'}</td>
          <td className="sq-acts">
            {squad.actions(p).map(([to, label, primary]: [string, string, boolean]) => <button key={to} className={cx(primary ? 'btn-primary' : 'btn-ghost', 'btn-sm')} data-mv={to} onClick={() => squad.act(p, to, onChange)}>{label}</button>)}
            {Loan.can(p) && <button className="btn-ghost btn-sm" data-loan={p.id} onClick={() => Loan.ask(p, onChange)}>임대</button>}
          </td>
        </tr>)) : <tr><td colSpan={7} className="ms-none" style={{ textAlign: 'center', padding: 30 }}>{children}</td></tr>}</tbody>
    </table></div>
  );
}
