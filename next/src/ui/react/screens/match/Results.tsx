// 경기 › 대회 결과: 목록 · 오른쪽 요약 · 세트별 리포트 팝업. 고른 값(league · eventId · teamId · status)과 계산은 game/world.ts CompResults
import { Fragment } from 'react';
import { ChampIcon, cx, goodBad, HeadStats, LEAGUES_INTL, PageHead, Seg, Select, signed, TeamLogo, TeamTag } from '../../common';
import { useGame, useRedraw, type Game } from '../../game';

const md = (day: string) => day.slice(5, 10).replace('-', '.');

export function ResultsPage({ results }: { results: Game }) {
  const { Schedule } = useGame(), redraw = useRedraw();
  const { events, teams } = results.choices(), { all, list, done, ev } = results.matches();
  const set = (change: Game) => { Object.assign(results, change); redraw(); };
  return (
    <div className="fx-page">
      <div className="fx-main">
        <PageHead title={<>대회 결과 <small>{`${Schedule.season()} 시즌`}</small></>} sub="다른 팀 경기까지 모든 결과를 봅니다 · 경기를 누르면 세트별 리포트">
          <HeadStats className="cr-sum" items={[['치른 경기', `${done.length} / ${all.length}`], ['이변', done.filter((m: Game) => results.upset(m)).length], ['기간', ev ? `${md(ev.start)}–${md(ev.end)}` : '-']]} />
        </PageHead>
        <div className="ch-bar">
          <Seg className="cr-lg" data="l" items={LEAGUES_INTL} value={results.league} onPick={league => set({ league, eventId: null, teamId: 'all' })} />
          <Select className="cr-ev" value={results.eventId ?? ''} onPick={eventId => set({ eventId })} items={events.length ? events.map((e: Game) => [e.id, e.label]) : [['', '대회 없음']]} />
          <Select className="cr-tm" value={results.teamId} onPick={teamId => set({ teamId })} items={[['all', '모든 팀'], ...teams.map((t: Game) => [t.id, t.name])]} />
          <Seg className="cr-st" data="s" items={[['done', '결과'], ['next', '예정'], ['all', '전체']]} value={results.status} onPick={status => set({ status })} />
        </div>
        <div className="fx-list cr-list"><MatchList results={results} list={list} ev={ev} /></div>
      </div>
      <aside className="card fx-side cr-side">{ev && <Side results={results} all={all} done={done} ev={ev} />}</aside>
    </div>
  );
}

function MatchList({ results, list, ev }: { results: Game; list: Game[]; ev: Game }) {
  const { App, Fmt, G, Schedule } = useGame(), my = App.state.teamId;
  if (!list.length) return (
    <div className="card fx-empty">
      <b>{results.status === 'done' ? '아직 치른 경기가 없습니다' : '남은 경기가 없습니다'}</b>
      {ev && !Schedule.released(ev) && <span>{`${ev.short} 대진은 ${Fmt.dayLabel(ev.pub)}경 발표됩니다.`}</span>}
    </div>
  );
  return <>{list.map((m, i) => {
    const r = results.rec(m), before = i ? list[i - 1].t : '', day = m.t.slice(0, 10), newMonth = m.t.slice(0, 7) !== before.slice(0, 7);
    const t1 = r ? r.t1 : m.t1, t2 = r ? r.t2 : m.t2, w1 = r ? r.w === 1 : null;
    return (
      <Fragment key={m.id}>
        {newMonth && <h3 className="fx-month">{`${+m.t.slice(0, 4)}년 ${+m.t.slice(5, 7)}월`}</h3>}
        <div className={cx('fx-row cr-row', (t1 === my || t2 === my) && 'mine', r && 'played')} data-mid={r ? m.id : undefined} onClick={r ? e => { e.stopPropagation(); results.report(m.id); } : undefined}>
          {day !== before.slice(0, 10) ? <div className="fx-day"><b>{+day.slice(8)}</b><span>{Fmt.dow(day)}</span></div> : <div className="fx-day" />}
          <span className="fx-time num">{m.t.slice(11, 16)}</span>
          <span className="fx-tab cr-tab">{G.tab(m.tab)}</span>
          <div className="fx-vs"><Side1 id={t1} side="l" win={w1} />{r ? <b className="fx-score">{`${r.s1} : ${r.s2}`}</b> : <i>vs</i>}<Side1 id={t2} side="r" win={r ? !w1 : null} /></div>
          <span className="fx-bo">{`Bo${m.bo}`}</span>
          <span className="cr-tag">{r && <>{results.upset(m) && <em className="cr-upset">이변</em>}<i className="cr-go">리포트 ›</i></>}</span>
        </div>
      </Fragment>
    );
  })}</>;
}

/** 경기 줄의 한쪽 팀 (이기면 cr-win, 지면 cr-lose, 아직이면 null) */
function Side1({ id, side, win }: { id: string; side: 'l' | 'r'; win: boolean | null }) {
  const team = useGame().Schedule.team(id);
  if (!team) return <span className={'fx-team tbd ' + side}><i className="fx-tbd">?</i><b>미정</b></span>;
  return <TeamTag team={team} className={cx(side, win === true && 'cr-win', win === false && 'cr-lose')} />;
}

/** 오른쪽: 이 대회 순위(정규 단계) · 우승 · 이변 · 최다 POG */
function Side({ results, all, done, ev }: { results: Game; all: Game[]; done: Game[]; ev: Game }) {
  const { App, Player } = useGame(), my = App.state.teamId, { table, champ, upsets, pog } = results.summary(all, done, ev);
  return <>
    <h3 className="fx-side-h ev-link" data-ev={ev.id} title="대회 페이지 (순위 · 대진표)">{`${ev.label} ›`}</h3>
    {table.length > 0 && <>
      <h4>순위</h4>
      <table className="rs-table cr-mini"><tbody>{table.map((r: Game, i: number) => (
        <tr key={r.t.id} className={cx(r.t.id === my && 'mine')}><td className="num">{i + 1}</td><td><TeamTag team={r.t} /></td><td className="num">{`${r.w}-${r.l}`}</td><td className={cx('num', goodBad(r.sw - r.sl))}>{signed(r.sw - r.sl)}</td></tr>
      ))}</tbody></table>
    </>}
    {champ && <div className="cr-champ">🏆 우승 <TeamTag team={champ} full /></div>}
    <h4>이변 <small>{upsets.length ? '' : '없음'}</small></h4>
    {upsets.map((m: Game) => {
      const r = results.rec(m);
      return (
        <div key={m.id} className="fx-row compact cr-row played" data-mid={m.id} onClick={() => results.report(m.id)}>
          <span className="fx-time num">{md(m.t)}</span>
          <div className="fx-vs"><Side1 id={r.t1} side="l" win={r.w === 1} /><b className="fx-score">{`${r.s1} : ${r.s2}`}</b><Side1 id={r.t2} side="r" win={r.w === 2} /></div>
        </div>
      );
    })}
    {pog.length > 0 && <>
      <h4>POG 순위</h4>
      {pog.map(([pid, n]: [string, number]) => { const x = Player.find(pid); return <div key={pid} className="cr-pog" data-pid={pid} onClick={() => Player.open(pid)}>{x && <TeamLogo team={x.t} size="xs" />}<b>{x ? x.p.name : pid}</b><span className="num">{`${n}회`}</span></div>; })}
    </>}
  </>;
}

// ---------- 세트별 리포트 팝업 ----------
interface ReportProps { m: Game; r: Game; upset: boolean }

export function ReportTitle({ m, r, upset }: ReportProps) {
  const { G, Schedule } = useGame(), ev = Schedule.eventOf(m);
  return <>
    <div className="cr-mh"><b>{Schedule.team(r.t1)!.name}</b><span className="num">{`${r.s1} : ${r.s2}`}</span><b>{Schedule.team(r.t2)!.name}</b></div>
    <small className="cr-msub">{ev && <span className="ev-link" data-ev={ev.id}>{ev.label}</span>}{` · ${G.tab(m.tab)} · ${m.t.slice(0, 10).replace(/-/g, '.')} · Bo${m.bo}`}{upset && <> · <em className="cr-upset">이변</em></>}</small>
  </>;
}

export function ReportBody({ r }: ReportProps) {
  const games: Game[] = r.games || [];
  return <div className="cr-report">{games.length ? games.map((g, i) => <SetReport key={i} g={g} no={i + 1} r={r} />) : <p className="ms-none">세트 기록이 없습니다.</p>}</div>;
}

function SetReport({ g, no, r }: { g: Game; no: number; r: Game }) {
  const { Player, Sim } = useGame(), mvp = g.mvp && Player.find(g.mvp);
  return (
    <div className="cr-set">
      <div className="cr-set-h"><b>{`${no}세트`}</b><span className="num">{Sim.clock(g.t || 0)}</span><span>POG <b>{g.mvp ? (mvp ? mvp.p.name : '?') : '-'}</b></span></div>
      <div className="cr-set-b"><SetSide g={g} side="B" r={r} /><SetSide g={g} side="R" r={r} /></div>
      {g.gen && <small className="cr-note">빠른 시뮬 경기: 세트 결과 · POG만 기록되고, 밴픽은 두 팀 코치 성향으로 정리했습니다 (선수별 KDA 없음)</small>}
    </div>
  );
}

function SetSide({ g, side, r }: { g: Game; side: 'B' | 'R'; r: Game }) {
  const { Schedule } = useGame(), id = (g.teams || { B: r.t1, R: r.t2 })[side], team = Schedule.team(id), won = id === g.win;
  return (
    <div className={'cr-side-col ' + (won ? 'w' : 'l')}>
      <div className="cr-sh"><i className={side === 'B' ? 'cr-blue' : 'cr-red'}>{side === 'B' ? '블루' : '레드'}</i><TeamLogo team={team} size="xs" /><b>{(team || {}).short || ''}</b><em>{won ? '승' : '패'}</em><span className="num">{`${(g.k || { B: 0, R: 0 })[side]}킬`}</span></div>
      {((g.picks && g.picks[side]) || []).map((c: string, j: number) => <Pick key={j} g={g} champ={c} pid={g.pp && g.pp[side][j]} />)}
    </div>
  );
}

/** 픽 한 줄. 기록(g.s)이 있으면 KDA · CS · DPM, 없으면 선수 이름과 챔피언만 */
function Pick({ g, champ, pid }: { g: Game; champ: string; pid?: string }) {
  const { Champions, Player } = useGame(), s = g.s && g.s.find((x: Game) => x[1] === champ), name = (Champions.byId[champ] || {}).name || '';
  const who = (id: string, other: string) => { const h = Player.find(id); return h ? h.p.name : other; };
  return (
    <div className="cr-pk"><ChampIcon id={champ} /><span>
      {s ? <><b>{who(s[0], s[6] || '?')}</b><small className="num">{`${s[2]}/${s[3]}/${s[4]} · CS ${s[5]}${s[7] ? ` · DPM ${Math.round(s[7] / Math.max(1, (g.t || 1800) / 60))}` : ''} · ${name}`}</small></>
        : <>{pid && <b>{who(pid, '?')}</b>}<small>{name}</small></>}
    </span></div>
  );
}
