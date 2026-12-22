// 경기 › 순위표. 자료와 고른 리그 · 대회(stLeague · stEvent)는 game/core.ts Match
import { Fragment } from 'react';
import { cx, goodBad, LEAGUES, PageHead, percent, Seg, Select, signed, TeamTag } from '../../common';
import { useGame, useRedraw, type Game } from '../../game';

export function Standings({ match }: { match: Game }) {
  const { Fmt, Results, Roster, Schedule } = useGame(), redraw = useRedraw();
  const my = Roster.team(), { events, rows } = match.standingsData(), first = Schedule.firstEvent(match.stLeague);
  const pick = (league: string, event: string) => { match.stLeague = league; match.stEvent = event; redraw(); };
  return (
    <div className="cr-page">
      <PageHead title="순위표" sub={rows.length ? `${Schedule.season()} 시즌` : `${Schedule.season()} 시즌은 ${first ? `${Fmt.dayLabel(first.start)} ${first.short} 개막 후` : '개막 후'} 집계됩니다`} />
      <div className="ch-bar">
        <Seg className="st-lg" data="l" items={LEAGUES} value={match.stLeague} onPick={l => pick(l, 'all')} />
        <Select className="st-ev" value={events.includes(match.stEvent) ? match.stEvent : 'all'} onPick={v => pick(match.stLeague, v)} items={[['all', '정규 시즌 종합'], ...events.map((id: string) => [id, Results.ev(id).name])]} />
      </div>
      <div className="card rs-table-wrap" style={{ padding: 0 }}>
        <table className="rs-table st-table">
          <thead><tr><th className="num">#</th><th>팀</th><th className="num">승</th><th className="num">패</th><th className="num">승률</th><th className="num">세트 득실</th><th>최근 5경기</th></tr></thead>
          <tbody>
            {rows.map((r: Game, i: number) => (
              <Fragment key={r.t.id}>
                {r.g && (i === 0 || rows[i - 1].g !== r.g) && <tr className="st-grp"><td colSpan={7}>{r.g}</td></tr>}
                <tr className={cx(r.t.id === my.id && 'mine')}>
                  <td className="num"><b>{i + 1}</b></td><td><TeamTag team={r.t} full /></td><td className="num">{r.w}</td><td className="num">{r.l}</td><td className="num">{percent(r.w / (r.w + r.l))}</td>
                  <td className={cx('num', goodBad(r.sw - r.sl))}>{signed(r.sw - r.sl)}</td><td><FormDots form={match.form(r.t.id)} /></td>
                </tr>
              </Fragment>
            ))}
            {!rows.length && <tr><td colSpan={7} className="ms-none" style={{ textAlign: 'center', padding: 30 }}>기록 없음</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** 최근 경기 승 · 패 점 */
export function FormDots({ form }: { form: string[] }) {
  return <span className="form">{form.map((r, i) => <i key={i} className={r === 'W' ? 'w' : 'l'} />)}</span>;
}
