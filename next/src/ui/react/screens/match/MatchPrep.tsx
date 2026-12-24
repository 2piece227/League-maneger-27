// 경기 › 다음 경기 · 상대 분석. 계산은 game/core.ts Match
import { useGame, useRedraw, type Game } from '../../game';
import { CardHead, ChampIcon, cx, Face, Ovr, PageHead, RoleIcon, Seg, TeamLogo } from '../../common';
import { CardVersus } from '../fantasy/FantasyCard';
import { MasteryChip } from '../roster/Mastery';
import { RivalBadge } from '../portal/News';
import { FormDots } from './Standings';

const PREP: [string, string][] = [['#roster-contracts', '계약 만료 선수 정리'], ['#recruit-fa', 'FA 시장에서 빈자리 보강'], ['#training-scrims', '프리시즌 스크림 잡기'], ['#match-meta', '새 패치 메타 확인'], ['#match-opponent', '경쟁 팀 전력 분석']];

/** 판타지에는 계약 · FA · 스크림 대신 카드 준비 */
const PREP_FZ: [string, string][] = [['#fantasy-club', '주전 카드 배치'], ['#fantasy-shop', '팩 열기'], ['#event-daily', '일일보상 받기'], ['#training-scrims', '스크림 잡기'], ['#match-meta', '새 패치 메타 확인'], ['#match-opponent', '경쟁 팀 전력 분석']];

export function NextMatch({ match }: { match: Game }) {
  const { Fantasy, Fmt, G, Results, Rivalry, Schedule } = useGame(), t = match.team(), nm = Schedule.upcoming(t.id, match.today());
  if (!nm) return <BeforeSeason league={t.league} today={match.today()} />;
  const opp = Schedule.opponent(nm, t.id), ev = Schedule.eventOf(nm), rival = Rivalry.ofMatch(nm), order = Schedule.orderLabel(nm);
  const h: Game[] = Results.h2h(t.id, opp ? opp.id : ''), wins = h.filter(m => Results.won(m, t.id)).length;
  return (
    <div className="cr-page">
      <div className="card nx-head">
        <div className="nx-side"><TeamLogo team={t} size="lg" /><b>{t.name}</b><FormDots form={match.form(t.id)} /></div>
        <div className="nx-mid"><span className="ev-link" data-ev={ev!.id}>{ev!.label + (nm.tab ? ' · ' + G.tab(nm.tab) : '')}</span>{rival && <RivalBadge rivalry={rival} />}<b>VS</b><small>{`${Fmt.dateTime(nm.t)} · Bo${nm.bo}${order ? ' · ' + order : ''}`}</small><em>{`D-${Fmt.daysBetween(match.today(), nm.t)}`}</em></div>
        <div className="nx-side">{opp && <TeamLogo team={opp} size="lg" />}<b>{opp ? opp.name : '미정'}</b>{opp && <FormDots form={match.form(opp.id)} />}</div>
      </div>
      {opp && nm.t.slice(0, 10) === match.today() && <div className="nx-draft"><span>오늘 경기입니다. 위의 <b>경기로</b> 버튼을 누르면 밴픽이 시작됩니다.</span></div>}
      {opp && <>
        <div className="cr-grid">
          <div className="card"><CardHead title="상대 전적" small="최근 2시즌" />
            <p className="pp-line">{h.length ? <b>{`${wins}승 ${h.length - wins}패`}</b> : '맞대결 기록 없음'}</p>
            {h.slice(-5).reverse().map((m, i) => <div key={i} className={cx('mh-row', Results.won(m, t.id) ? 'w' : 'l')}><span>{m.kst.slice(5, 10).replace('-', '.')}</span><span>{Results.ev(m.e).name}</span><b>{match.score(m, t.id)}</b></div>)}
          </div>
          <div className="card"><CardHead title="상대 주력 챔피언"><a href="#match-opponent">상대 분석</a></CardHead>
            <div className="ms-chips">{match.teamChamps(opp).map((x: Game) => <MasteryChip key={x.c} e={{ ...x, sig: !!x.sig }} />)}</div>
          </div>
        </div>
        {Fantasy.on() ? <div className="card"><CardHead title="라인별 카드 비교" /><CardVersus my={t} opp={opp} /></div> : <div className="card"><CardHead title="상대 선발 예상" /><Starters team={opp} /></div>}
      </>}
    </div>
  );
}

function BeforeSeason({ league, today }: { league: string; today: string }) {
  const { Fantasy, Fmt, Schedule } = useGame(), ev = Schedule.firstEvent(league), rel = Schedule.nextRelease(league);
  return (
    <div className="cr-page">
      <PageHead title="다음 경기" sub="아직 발표된 공식 경기가 없습니다." />
      <div className="cr-grid">
        <div className="card nx-count">
          <span>{ev ? ev.label + ' 개막까지' : ''}</span>
          <b>{ev ? 'D-' + Fmt.daysBetween(today, ev.start) : '-'}</b>
          <small>{(ev ? Fmt.dayLabel(ev.start) + ' 개막' : '') + (rel ? ` · 대진 ${Fmt.dayLabel(rel.pub)}경 발표` : '')}</small>
        </div>
        <div className="card"><CardHead title="개막 전 준비" /><ul className="nx-todo">{(Fantasy.on() ? PREP_FZ : PREP).map(([href, label]) => <li key={href}><a href={href}>{label}</a></li>)}</ul></div>
      </div>
    </div>
  );
}

/** 주전 다섯 명과 챔피언 폭 */
function Starters({ team }: { team: Game }) {
  const { Mastery, Player } = useGame();
  return <div className="op-roster">{team.players.filter((p: Game) => !p.sub).map((p: Game) => { const pool: Game[] = Mastery.pool(p.id).slice(0, 4); return (
    <div key={p.id} className="op-pl" data-pid={p.id} onClick={() => Player.open(p.id)}><Face p={p} /><div><Ovr p={p} /><b>{p.name}</b><RoleIcon role={p.role} /></div>
      <div className="ms-chips">{pool.length ? pool.map(e => <MasteryChip key={e.c} e={e} />) : <span className="ms-none">기록 없음</span>}</div></div>); })}</div>;
}

export function Opponent({ match }: { match: Game }) {
  const { App, Champions, G, Mastery, Schedule } = useGame(), redraw = useRedraw(), data = match.opponentData();
  if (!data) return <div className="cr-page"><div className="card fx-empty"><b>볼 수 있는 상대 팀이 없습니다</b></div></div>;
  const { t, o, rec, h, wins, rank, soloq, lanes } = data, best = lanes[0], weak = lanes.at(-1);
  return (
    <div className="cr-page">
      <div className="card rs-head">
        <div className="op-title"><TeamLogo team={o} size="lg" /><div className="rs-title"><h2>{o.name + ' '}<small>{o.league}</small></h2><span>{`${Schedule.season()} 시즌 ${rec.w}승 ${rec.l}패${rank ? ` · 정규 시즌 종합 ${rank}위` : ''} · 우리와 ${h.length ? `${wins}승 ${h.length - wins}패` : '맞대결 없음'}`}</span></div></div>
        <select className="ch-sort op-sel" value={o.id} onChange={e => { match.oppId = e.target.value; redraw(); }}>{App.db.teams.filter((x: Game) => x.id !== t.id).map((x: Game) => <option key={x.id} value={x.id}>{`${x.name} (${x.league})`}</option>)}</select>
      </div>
      <div className="cr-grid">
        <div className="card"><CardHead title="전력 요약" />
          <ul className="op-notes">
            <li>가장 강한 라인: <b>{G.ROLE_KO[best[0]]}</b>{` (숙련 15+ 챔피언 ${best[1]}개)`}</li>
            <li>상대적으로 약한 라인: <b>{G.ROLE_KO[weak[0]]}</b></li>
            <li>시그니처 보유: <b>{o.players.reduce((s: number, p: Game) => s + Mastery.signatures(p.id).length, 0) + '개'}</b></li>
            <li>최근 폼 {match.form(o.id).length ? <FormDots form={match.form(o.id)} /> : <span className="cr-dim">치른 경기 없음</span>}</li>
            {soloq.length > 0 && <li>{`솔랭 100위 내 ${soloq.length}명 (최고 ${soloq[0].rank}위 ${soloq[0].name})`}</li>}
          </ul>
        </div>
        <div className="card"><CardHead title="팀 주력 챔피언" small={`시그니처 우선 · ${(Mastery.meta.recentFrom || '').slice(0, 4)} 판수`} />
          <div className="op-champs">{match.teamChamps(o, 10).map((x: Game) => { const c = Champions.byId[x.c]; return c && <div key={x.c}><ChampIcon id={x.c} /><b>{c.name}</b><span>{x.g + '판'}</span>{x.sig > 0 && <><i className="ms-sig static">SIG</i><small>{x.by.join(', ')}</small></>}</div>; })}</div>
        </div>
      </div>
      <div className="card"><div className="card-head"><h3>스쿼드</h3><Seg className="op-sq" data="k" items={[['first', `1군 ${o.players.length}`], ['cl', `2군 ${o.cl.length}`], ['academy', `아카데미 ${o.academy.length}`]]} value={match.oppSq} onPick={k => { match.oppSq = k; redraw(); }} /></div>
        <div className="op-sq-body"><Squad team={o} level={match.oppSq} /></div></div>
    </div>
  );
}

/** 다른 팀 스쿼드: 1군은 챔피언 폭까지, 2군 · 아카데미는 유망주를 훑어보는 표 (베타 건의) */
function Squad({ team, level }: { team: Game; level: string }) {
  if (level === 'first') { const subs = team.players.filter((p: Game) => p.sub); return <><Starters team={team} />{subs.length > 0 && <SquadTable list={subs} title="후보" />}</>; }
  const list = level === 'cl' ? team.cl : team.academy;
  return list.length ? <SquadTable list={list} /> : <p className="ms-none">{`${level === 'cl' ? '2군' : '아카데미'} 선수가 없습니다.`}</p>;
}

function SquadTable({ list, title }: { list: Game[]; title?: string }) {
  const { G, Player, Squad } = useGame(), redraw = useRedraw(), stars: string[] = Player.shortlist(), order = (r: string) => G.ROLES.indexOf(r);
  return <>
    {title && <h4 className="op-cap">{title}</h4>}
    <div className="rs-table-wrap"><table className="rs-table op-sqt">
      <thead><tr><th /><th>선수</th><th>포지션</th><th className="num">나이</th><th className="num">OVR</th><th>잠재력</th><th>계약</th></tr></thead>
      <tbody>{[...list].sort((a, b) => order(a.role) - order(b.role) || (b.ovr || 0) - (a.ovr || 0)).map(p => { const on = stars.includes(p.id); return (
        <tr key={p.id} data-pid={p.id} onClick={() => Player.open(p.id)}><td><button className={cx('op-star', on && 'on')} data-id={p.id} title="관심 목록" onClick={e => { e.stopPropagation(); Player.toggleShortlist(p.id); redraw(); }}>{on ? '★' : '☆'}</button></td>
          <td><b>{p.name}</b>{p.gen && <>{' '}<small className="cr-dim">가상</small></>}</td><td><RoleIcon role={p.role} /></td><td className="num">{p.age || '-'}</td><td className="num">{p.ovr || '-'}</td>
          <td>{p.pa != null ? <small>{Squad.potRange(p, true)}</small> : '-'}</td><td><small>{p.contractEnd ? p.contractEnd.slice(0, 4) : '-'}</small></td></tr>); })}</tbody></table></div>
  </>;
}
