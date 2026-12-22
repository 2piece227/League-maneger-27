// 경기 › 챔피언 통계 (챔피언별 · 선수별). 자료와 고른 값(f)은 game/records.ts CLedger
import { ChampIcon, cx, Empty, LEAGUES_INTL, PageHead, percent, PlayerTag, Seg, Select, SortTh, TeamTag, useChampName } from '../../common';
import { useGame, useRedraw, type Game } from '../../game';

export function ChampStats({ ledger }: { ledger: Game }) {
  const redraw = useRedraw(), f = ledger.f, { season, events, sets, champs, players, teams } = ledger.table();
  const set = (change: Game) => { Object.assign(f, change); redraw(); };
  const sort = (k: string) => set(f.sort === k ? { desc: !f.desc } : { sort: k, desc: true });
  const byChamp = f.mode === 'champ', rows = byChamp ? champs : players;
  return (
    <div className="cr-page">
      <PageHead title={<>챔피언 통계 <small>{f.ev === 'career' ? '통산' : `${season} 시즌`}</small></>} sub="공식 경기 세트 기록 · 열 이름을 누르면 정렬 · 선수를 누르면 프로필 · 이 화면이 생긴 뒤 치른 경기부터 집계됩니다" />
      <div className="ch-bar">
        <Seg className="cs-md" data="m" items={[['champ', '챔피언별'], ['player', '선수별']]} value={f.mode} onPick={mode => set({ mode, sort: 'g', desc: true })} />
        <Seg className="cs-lg" data="l" items={LEAGUES_INTL} value={f.league} onPick={league => set({ league, ev: 'all', team: 'all' })} />
        <Select data-cs="ev" value={f.ev} onPick={ev => set({ ev })} items={[['all', `${season} 시즌 전체`], ['career', '통산 (모든 시즌)'], ...events.slice().reverse().map((e: Game) => [e.id, e.label])]} />
        <span className="ch-count">{byChamp ? `${rows.length}개 챔피언 · ${sets}세트` : `${rows.length}명`}</span>
      </div>
      <div className="card rs-table-wrap" style={{ padding: 0 }}>
        {!rows.length ? <Empty padded title="아직 기록이 없습니다">이 화면이 생긴 뒤 치른 공식 경기부터 챔피언 기록이 쌓입니다.</Empty>
          : byChamp ? <ByChamp rows={rows} state={f} onSort={sort} />
            : <>
              <div className="cs-team"><Select data-cs="team" value={f.team} onPick={team => set({ team })} items={[['all', '모든 팀'], ...teams.map((t: Game) => [t.id, t.name])]} /></div>
              <ByPlayer rows={rows} state={f} onSort={sort} />
            </>}
      </div>
    </div>
  );
}

interface TableProps { rows: Game[]; state: Game; onSort: (k: string) => void }

function ByChamp({ rows, state, onSort }: TableProps) {
  const { Player } = useGame(), name = useChampName(), th = (k: string, label: string) => <SortTh k={k} label={label} state={state} className="cs-h" onSort={onSort} />;
  const tone = (x: Game) => x.g < 3 ? '' : x.wr >= .6 ? 'good' : x.wr <= .4 ? 'bad' : '';
  return (
    <table className="rs-table cs-table">
      <thead><tr><th className="num">#</th><th>챔피언</th>{th('g', '픽')}{th('pr', '픽률')}{th('w', '승')}{th('wr', '승률')}{th('kda', 'KDA')}<th>많이 쓴 선수</th></tr></thead>
      <tbody>{rows.map((x, i) => (
        <tr key={x.c}>
          <td className="num">{i + 1}</td><td><div className="ms-c"><ChampIcon id={x.c} />{name(x.c)}</div></td>
          <td className="num">{x.g}</td><td className="num">{percent(x.pr)}</td><td className="num">{x.w}</td><td className={cx('num', tone(x))}>{percent(x.wr)}</td><td className="num">{x.kda.toFixed(1)}</td>
          <td className="cs-users">{x.users.map(([pid, r]: [string, number[]]) => <span key={pid} data-pid={pid} onClick={() => Player.open(pid)}><b>{(Player.find(pid) || { p: { name: pid } }).p.name}</b>{` ${r[0]}판 ${percent(r[1]! / r[0]!)}`}</span>)}</td>
        </tr>
      ))}</tbody>
    </table>
  );
}

function ByPlayer({ rows, state, onSort }: TableProps) {
  const { Player, Roster } = useGame(), my = Roster.team(), name = useChampName(), th = (k: string, label: string) => <SortTh k={k} label={label} state={state} className="cs-h" onSort={onSort} />;
  return (
    <table className="rs-table cs-table">
      <thead><tr><th className="num">#</th><th>선수</th><th>팀</th>{th('g', '세트')}{th('wr', '승률')}{th('n', '챔피언 수')}<th>챔피언 (판 · 승률)</th></tr></thead>
      <tbody>{rows.slice(0, 200).map((r, i) => (
        <tr key={r.pid} data-pid={r.pid} className={cx(r.t && r.t.id === my.id && 'mine')} onClick={() => Player.open(r.pid)}>
          <td className="num">{i + 1}</td><td><PlayerTag player={r.p} /></td><td>{r.t ? <TeamTag team={r.t} /> : '-'}</td>
          <td className="num">{r.g}</td><td className="num">{percent(r.wr)}</td><td className="num">{r.n}</td>
          <td className="cs-pool">{r.list.slice(0, 6).map((x: Game) => <span key={x.c} title={`${name(x.c)} ${x.g}판 ${x.w}승`}><ChampIcon id={x.c} /><small>{`${x.g} · ${percent(x.w / x.g)}`}</small></span>)}</td>
        </tr>
      ))}</tbody>
    </table>
  );
}
