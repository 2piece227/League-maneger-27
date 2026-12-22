// 경기 › 경기 기록 (우리 팀이 치른 경기, 시즌별 탭). 자료와 고른 시즌(hSeason)은 game/core.ts Match
import { cx, HeadStats, PageHead, percent, Seg, TeamLogo } from '../../common';
import { useGame, useRedraw, type Game } from '../../game';

export function MatchHistory({ match }: { match: Game }) {
  const { Results, Roster } = useGame(), redraw = useRedraw(), t = Roster.team();
  const { years, season, list, byEvent, rec, sets } = match.historyData();
  const hint = '경기를 치르면 여기에 쌓입니다';
  return (
    <div className="cr-page">
      <PageHead title={<>경기 기록 <small>{t.name}</small></>}
        sub={years.length > 1 ? (list.length ? '' : hint) : `${season} 시즌${list.length ? '' : ` · ${hint}`}`}
        below={years.length > 1 && <>{' '}<Seg className="mh-season" data="s" style={{ marginTop: 8 }} items={years.map((y: string) => [y, `${y} 시즌`])} value={season} onPick={y => { match.hSeason = y; redraw(); }} /></>}>
        <HeadStats items={[['경기', `${rec.w}승 ${rec.l}패`], ['세트', `${sets.w}-${sets.l}`], ['승률', list.length ? percent(rec.w / list.length) : '-']]} />
      </PageHead>
      {Object.entries(byEvent).map(([id, ms]: [string, Game]) => {
        const w = ms.filter((m: Game) => Results.won(m, t.id)).length;
        return (
          <div key={id} className="card mh-card">
            <div className="card-head"><h3>{`${Results.ev(id).name} `}<small>{`${w}승 ${ms.length - w}패`}</small></h3></div>
            {ms.map((m: Game, i: number) => <Row key={m.id || i} m={m} teamId={t.id} match={match} />)}
          </div>
        );
      })}
      {!list.length && <div className="card fx-empty"><b>기록이 없습니다</b></div>}
    </div>
  );
}

/** 경기 한 줄: 누르면 세트별 리포트 */
function Row({ m, teamId, match }: { m: Game; teamId: string; match: Game }) {
  const { CompResults, G, Results } = useGame(), o = match.oppOf(m, teamId), win = Results.won(m, teamId);
  return (
    <div className={cx('mh-row', win ? 'w' : 'l', m.id && 'cr-row played')} data-mid={m.id || undefined} onClick={m.id && CompResults ? () => CompResults.report(m.id) : undefined}>
      <span className="num">{m.kst.slice(5, 10).replace('-', '.')}</span>
      <span className="fx-team">{o.logo && <TeamLogo team={o} size="xs" />}<b>{o.short || o.name || '?'}</b></span>
      <span className="mh-tab">{G.tab(m.tab)}</span><b className="mh-score">{match.score(m, teamId)}</b><i>{win ? '승' : '패'}</i>
    </div>
  );
}
