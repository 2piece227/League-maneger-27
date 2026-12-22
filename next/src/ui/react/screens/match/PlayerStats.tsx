// 경기 › 선수 통계. 자료와 고른 값(f)은 game/records.ts PStats
import { cx, Empty, LEAGUES_INTL, PageHead, percent, PlayerTag, Seg, Select, SortTh, TeamTag } from '../../common';
import { useGame, useRedraw, type Game } from '../../game';

const show = (key: string, v: number): string | number =>
  key === 'wr' || key === 'kp' ? percent(v) : key === 'kda' || key === 'cspm' || key === 'rat' ? v.toFixed(1) : key === 'dpm' ? Math.round(v) : v;

export function PlayerStats({ stats }: { stats: Game }) {
  const { G, Player, Roster } = useGame(), redraw = useRedraw();
  const f = stats.f, my = Roster.team(), { season, events, rows, min } = stats.table();
  const set = (change: Game) => { Object.assign(f, change); redraw(); };
  const sort = (k: string) => set(f.sort === k ? { desc: !f.desc } : { sort: k, desc: k !== 'd' });
  return (
    <div className="cr-page">
      <PageHead title={<>선수 통계 <small>{`${season} 시즌`}</small></>} sub="모든 공식 경기의 세트 기록 · 열 이름을 누르면 정렬 · 선수를 누르면 프로필" />
      <div className="ch-bar">
        <Seg className="ps-lg" data="l" items={LEAGUES_INTL} value={f.league} onPick={league => set({ league, ev: 'all' })} />
        <Select data-ps="ev" value={f.ev} onPick={ev => set({ ev })} items={[['all', '시즌 전체'], ...events.map((e: Game) => [e.id, e.label])]} />
        <Select data-ps="role" value={f.role} onPick={role => set({ role })} items={[['ALL', '모든 포지션'], ...G.ROLES.map((r: string): [string, string] => [r, G.ROLE_KO[r]!])]} />
        <Select data-ps="min" value={f.min} onPick={v => set({ min: v })} items={[['auto', `최소 출전 자동 (${min}세트)`], ['1', '1세트 이상'], ['5', '5세트 이상'], ['10', '10세트 이상'], ['20', '20세트 이상']]} />
        <span className="ch-count">{`${rows.length}명`}</span>
      </div>
      <div className="card rs-table-wrap" style={{ padding: 0 }}>
        {rows.length ? (
          <table className="rs-table ps-table">
            <thead><tr><th className="num">#</th><th>선수</th><th>팀</th>{stats.COLS.map(([k, label]: [string, string]) => <SortTh key={k} k={k} label={label} state={f} className="ps-h" onSort={sort} />)}</tr></thead>
            <tbody>{rows.slice(0, 150).map((r: Game, i: number) => (
              <tr key={r.pid} data-pid={r.pid} className={cx(r.t && r.t.id === my.id && 'mine')} onClick={() => Player.open(r.pid)}>
                <td className="num">{i + 1}</td><td><PlayerTag player={r.p} /></td><td>{r.t ? <TeamTag team={r.t} /> : '-'}</td>
                {stats.COLS.map(([k]: [string]) => <td key={k} className={cx('num', f.sort === k && 'ps-on')}>{show(k, r[k])}</td>)}
              </tr>
            ))}</tbody>
          </table>
        ) : <Empty padded title="아직 기록이 없습니다">경기가 끝나면 세트 기록이 쌓입니다.</Empty>}
      </div>
    </div>
  );
}
