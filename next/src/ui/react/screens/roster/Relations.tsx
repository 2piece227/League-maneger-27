// 로스터 > 선수 관계: 감독과의 관계 · 선수끼리 호흡 · 소통. 계산은 game/fame.ts Relations.data
import { useGame, type Game } from '../../game';
import { CardHead, cx, Face, HeadStats, Morale, Ovr, PageHead, RoleIcon } from '../../common';

export function RelationsPage({ data }: { data: Game }) {
  const { team, players, line, chem, comm, average, warm, cold, foreign } = data;
  return (
    <div className="cr-page">
      <PageHead title={<>{'선수 관계 '}<small>{team.name}</small></>} sub="감독과의 관계는 면담 · 약속 · 라커룸 한마디 · 트레이드설 같은 일로 움직입니다. 재계약 협상과 이적 요청에 크게, 경기력에는 아주 조금 영향을 줍니다.">
        <HeadStats items={[['평균 관계', average], ['두터움 이상', warm], ['서먹함 이하', cold.length, cold.length > 0 && 'warn'], ['팀합', <>{chem.toFixed(1)}<small>/12</small></>]]} />
      </PageHead>
      {cold.length > 0 && <div className="card rl-alert"><b>관계가 나쁜 선수</b><span>{`${cold.map((p: Game) => p.name).join(', ')} — 재계약 협상이 어렵고, 계속 나빠지면 이적을 요청할 수 있습니다. 면담이나 약속으로 풀어 보세요.`}</span></div>}
      <div className="card" style={{ padding: 0 }}><div className="card-head" style={{ padding: '14px 16px 0' }}><h3>감독과의 관계</h3></div>
        <table className="rs-table rl-table"><thead><tr><th>포지션</th><th>선수</th><th>관계</th><th>사기</th><th>최근 변화</th><th /></tr></thead><tbody>{players.map((p: Game) => <Row key={p.id} p={p} />)}</tbody></table>
      </div>
      <div className="cr-grid">
        <div className="card"><CardHead title="선수 간 호흡" small="주전끼리 같이 뛴 기간" />
          {line.length >= 2 ? <Chemistry line={line} /> : <p className="ms-none">주전이 두 명 이상이어야 볼 수 있습니다.</p>}
          <p className="cr-dim rl-note">같이 뛴 첫 1년 동안 빠르게 오르고, 그 뒤로는 천천히 오릅니다. 팀합은 주전 다섯의 평균이며 경기력에 더해집니다.</p></div>
        <div className="card"><CardHead title="소통" />
          {foreign.length ? foreign.map((x: Game) => <Language key={x.p.id} p={x.p} years={x.years} />) : <p className="ms-none">주전이 모두 리그 공용어를 씁니다.</p>}
          <p className="cr-dim rl-note">{`${comm ? `소통 문제로 경기력 ${comm.toFixed(1)} (최대 -3). ` : ''}리그 언어와 다른 선수는 팀에서 3년이 지나면 문제가 사라집니다.`}</p></div>
      </div>
    </div>
  );
}

function Row({ p }: { p: Game }) {
  const { Meet, Rel, Relations, Roster } = useGame(), v = Rel.of(p.id), log: Game[] = Rel.log(p.id).slice(0, 3), left = Meet.left(p.id);
  return (
    <tr>
      <td><RoleIcon role={p.role} /></td>
      <td><div className="pl-cell"><Face p={p} /><div><Ovr p={p} /><b>{p.name}</b>{p.sub && <>{' '}<small>(후보)</small></>}</div></div></td>
      <td className="rl-v"><div className={cx('rl-bar', v >= 60 ? 'good' : v >= 40 ? 'mid' : 'bad')}><i style={{ width: v + '%' }} /></div><b>{Rel.word(p.id)}</b><small>{v}</small></td>
      <td><Morale value={Roster.status(p).morale} /></td>
      <td className="rl-log">{log.length ? log.map((e, i) => <div key={i}><em className={e.v > 0 ? 'up' : 'dn'}>{(e.v > 0 ? '▲' : '▼') + Math.abs(e.v)}</em>{` ${e.why || '기타'} `}<small>{Relations.ago(e.d)}</small></div>) : <small className="cr-dim">아직 변화 없음</small>}</td>
      <td><button className="btn-ghost btn-sm rl-meet" data-meet={p.id} onClick={() => Meet.open(p.id)}>{left ? `면담 (${left}일 뒤)` : '면담'}</button></td>
    </tr>
  );
}

// 팀합 표: 두 선수가 지금 팀에서 같이 보낸 기간
function Chemistry({ line }: { line: Game[] }) {
  const { Cond } = useGame(), head = (p: Game) => <th key={p.id}><RoleIcon role={p.role} /><span>{p.name}</span></th>;
  return (
    <table className="rl-grid"><thead><tr><th />{line.map(head)}</tr></thead>
      <tbody>{line.map(a => <tr key={a.id}>{head(a)}{line.map(b => {
        if (a === b) return <td key={b.id} className="self" />;
        const y = Cond.together(a, b);
        return <td key={b.id} className={'c' + Math.min(4, Math.floor(Cond.chemOf(y) / 3))} title={`${a.name} · ${b.name} 같이 뛴 기간 ${y.toFixed(1)}년`}>{y >= 1 ? y.toFixed(1) + '년' : Math.round(y * 12) + '개월'}</td>;
      })}</tr>)}</tbody></table>
  );
}

function Language({ p, years }: { p: Game; years: number }) {
  const { G } = useGame();
  return <div className="rl-lang"><Face p={p} /><div><b>{p.name}</b><small>{`${G.nationName(p.nation)} · 팀에서 ${years.toFixed(1)}년`}</small></div>
    <span className={years < 1 ? 'bad' : years < 2 ? 'mid' : 'good'}>{years < 1 ? '소통 문제 큼' : years < 2 ? '조금 불편' : years < 3 ? '거의 없음' : '문제없음'}</span></div>;
}
