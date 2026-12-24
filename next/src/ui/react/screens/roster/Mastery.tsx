// 로스터 > 챔피언 숙련도: 선수마다 챔피언 칩 + 고른 선수의 챔피언 풀 표. 계산은 game/mastery.ts Mastery
import { useGame, useRedraw, type Game } from '../../game';
import { cx, Face, HeadStats, Ovr, PageHead, RoleIcon, SubTag, useChampName, useScrollTo } from '../../common';

export function MasteryPage({ mastery }: { mastery: Game }) {
  const { G, Roster } = useGame(), redraw = useRedraw(), [detail, goDetail] = useScrollTo(), t = Roster.team();
  const ps: Game[] = t.players.filter((p: Game) => p.role !== 'COACH').sort((a: Game, b: Game) => (a.sub - b.sub) || G.ROLES.indexOf(a.role) - G.ROLES.indexOf(b.role));
  const picked = ps.find(p => p.id === mastery.selId) || ps[0];
  const skilled = new Set(ps.flatMap(p => mastery.pool(p.id).filter((e: Game) => e.m >= 13).map((e: Game) => e.c)));
  const { from, scrapedAt } = mastery.meta;
  return (
    <div className="ms-page">
      <div className="ms-main">
        <PageHead title={<>{'챔피언 숙련도 '}<small>{t.name}</small></>} sub={`${(from || '2024').slice(0, 4)}년 이후 프로 공식 경기 기록 기준 (이 커리어에서 치른 경기 포함) · 숙련도 0~20 · 단계가 오를수록 필요한 경험이 커짐`}>
          <HeadStats items={[['시그니처', ps.reduce((n, p) => n + mastery.signatures(p.id).length, 0)], ['숙련 챔피언 (13+)', skilled.size]]} />
        </PageHead>
        <div className="ms-legend">
          <span><i className="ms-m m4">18+</i>최상급</span><span><i className="ms-m m3">13+</i>숙련</span>
          <span><i className="ms-m m2">9+</i>사용 가능</span><span><i className="ms-m m1">~8</i>미숙</span>
          <span><i className="ms-sig static">SIG</i>시그니처 — 리그 최상급 장인 챔피언 (숙련도 18+, 선수당 최대 2개)</span>
        </div>
        <div className="ms-list">{ps.map(p => {
          const pool: Game[] = mastery.pool(p.id);
          return (
            <div key={p.id} className={cx('card ms-row', p === picked && 'sel')} data-id={p.id} onClick={() => { mastery.selId = p.id; goDetail(); redraw(); }}>
              <div className="ms-pl"><Face p={p} /><div><Ovr p={p} /><b>{p.name}</b>{p.sub && <SubTag />}<div className="ms-pl-pos"><RoleIcon role={p.role} label /><small>{`${pool.length}개 챔피언 · ${pool.reduce((s, e) => s + e.g, 0)}판`}</small></div></div></div>
              <div className="ms-chips">{pool.length ? pool.slice(0, 10).map(e => <MasteryChip key={e.c} e={e} />) : <span className="ms-none">프로 경기 기록 없음</span>}</div>
            </div>);
        })}</div>
      </div>
      <aside className="card ms-detail" ref={detail}>{picked && <Detail key={picked.id + mastery.sort} p={picked} mastery={mastery} onSort={k => { mastery.sort = k; redraw(); }} />}</aside>
    </div>
  );
}

function Detail({ p, mastery, onSort }: { p: Game; mastery: Game; onSort: (k: string) => void }) {
  const { Champions } = useGame(), name = useChampName(), wr = (e: Game): number => mastery.wr(e), signatures: Game[] = mastery.signatures(p.id);
  const by: Record<string, (a: Game, b: Game) => number> = { m: (a, b) => b.mv - a.mv, g: () => 0, wr: (a, b) => wr(b) - wr(a), g26: (a, b) => b.g26 - a.g26 };
  const pool: Game[] = [...mastery.pool(p.id)].sort((a, b) => by[mastery.sort]!(a, b) || b.g - a.g);
  const th = (k: string, label: string) => <th className={cx('num sortable', mastery.sort === k && 'desc')} data-sort={k} onClick={() => onSort(k)}>{label}</th>;
  return (
    <>
      <div className="ms-d-head"><Face p={p} /><div><h3><Ovr p={p} size="lg" />{p.name}</h3><div className="ms-pl-pos"><RoleIcon role={p.role} label /><small>{p.nativeName || p.realName || ''}</small></div></div></div>
      {signatures.length > 0 && <><h4>시그니처</h4><div className="ms-sigs">{signatures.map(e => <MasteryChip key={e.c} e={e} big />)}</div></>}
      <h4>{'챔피언 풀 '}<small>{`${pool.length}개`}</small></h4>
      {pool.length ? (
        <div className="ms-table-wrap"><table className="rs-table ms-table">
          <thead><tr><th>챔피언</th>{th('m', '숙련도')}<th>다음 단계</th>{th('g', '판수')}{th('wr', '승률')}<th className="num">KDA</th>{th('g26', mastery.recent())}</tr></thead>
          <tbody>{pool.map(e => (
            <tr key={e.c}>
              <td><div className="ms-c"><img src={Champions.byId[e.c].icon} alt="" loading="lazy" />{name(e.c)}{e.sig && <i className="ms-sig static">SIG</i>}</div></td>
              <td className="num"><MasteryLevel m={e.m} plain /></td>
              <td><NextLevel e={e} mastery={mastery} /></td>
              <td className="num">{e.g}</td>
              <td className={cx('num', e.g > 0 && (wr(e) >= 60 ? 'good' : wr(e) < 45 && 'bad'))}>{e.g ? wr(e) + '%' : '-'}</td>
              <td className="num">{e.g ? mastery.kda(e) : '-'}</td>
              <td className="num dim">{e.g26 || '-'}</td>
            </tr>))}</tbody>
        </table></div>) : <p className="ms-none">기록이 없어 숙련도를 계산할 수 없습니다.</p>}
    </>
  );
}

function MasteryLevel({ m, plain }: { m: number; plain?: boolean }) {
  return <b className={cx('ms-m', useGame().Mastery.tier(m), !plain && 'num')}>{m}</b>;
}

function NextLevel({ e, mastery }: { e: Game; mastery: Game }) {
  const n = mastery.nextLevel(e), width = Math.round(e.next * 100) + '%';
  return n ? <div className="ms-next" title={`다음 단계(${e.m + 1})까지 ${width} · 대회 약 ${n}판 필요`}><i style={{ width }} /></div> : <div className="ms-next max"><i style={{ width: '100%' }} /></div>;
}

/** 챔피언 얼굴 + 숙련도 숫자. big: 이름까지 */
export function MasteryChip({ e, big }: { e: Game; big?: boolean }) {
  const { Champions, Mastery } = useGame(), c = Champions.byId[e.c];
  if (!c) return null;
  return (
    <div className={cx('ms-chip', e.sig && 'sig', big && 'big')} title={`${c.name} · ${e.icon ? 'ICON 숙련도 20' : e.g ? `${e.g}판 ${Mastery.wr(e)}% · KDA ${Mastery.kda(e)}` : '공식 경기 기록 없음'}`}>
      <div className="ms-ic"><img src={c.icon} alt="" loading="lazy" />{e.sig && <i className="ms-sig">SIG</i>}</div>
      <MasteryLevel m={e.m} />
      {big && <span>{c.name}</span>}
    </div>
  );
}
