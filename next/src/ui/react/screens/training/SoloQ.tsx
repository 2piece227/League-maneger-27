// 훈련 > 솔랭 순위: 우리 선수 줄 · 상위 100 표 · 고른 소환사 자세히. 계산은 game/mastery.ts SoloQ
import { useGame, useRedraw, type Game } from '../../game';
import { ChampIcon, cx, dots, Face, HeadStats, Ovr, PageHead, RoleIcon, Seg, Stars, TeamLogo, useChampName, useScrollTo, AttrTable } from '../../common';
import { PracticeSlot } from './Training';

export function SoloQPage({ soloq }: { soloq: Game }) {
  const { Schedule } = useGame(), redraw = useRedraw(), again = () => { soloq.cache = null; redraw(); }, [detail, goDetail] = useScrollTo(), { ladder, team }: { ladder: Game[]; team: Game } = soloq.build();
  const isMine = (a: Game): boolean => !!a.team && a.team.id === team.id, mine = ladder.filter(isMine), count = (t: string) => ladder.filter(a => a.type === t).length;
  const set = (x: Game) => { Object.assign(soloq, x); redraw(); }, q = soloq.q.trim().toLowerCase();
  const picked = ladder.find(a => a.id === soloq.selId) || mine[0] || ladder[0]!;
  const rows = ladder.filter(a => (soloq.filter === 'all' || (soloq.filter === 'mine' ? isMine(a) : soloq.filter === 'prodigy' ? a.prodigy : a.type === soloq.filter)) && (!q || a.name.toLowerCase().includes(q)));
  const event = Schedule.eventsOn(team.league, soloq.today()).find((e: Game) => !e.past);
  return (
    <div className="sq-page">
      <div className="sq-main">
        <PageHead title={<>{'솔랭 순위 '}<small>{`${soloq.SERVER[team.league]} 서버 상위 100`}</small></>} sub={`${dots(soloq.today())} 기준 · ${Schedule.season()} 시즌 ${event ? event.short : ''}`}>
          <HeadStats items={[['우리 팀 최고 순위', mine.length ? mine[0]!.rank + '위' : '-'], ['100위 내 우리 선수', mine.length], ['유망주', ladder.filter(a => a.prodigy).length]]} />
        </PageHead>
        <div className="sq2-mine">{team.players.filter((p: Game) => p.role !== 'COACH').map((p: Game) => <OurPlayer key={p.id} p={p} a={mine.find(x => x.player.id === p.id)} soloq={soloq} onPick={id => set({ selId: id })} onChange={again} />)}</div>
        <div className="ch-bar">
          <Seg className="sq-filter" data="f" items={[['all', '전체'], ['mine', `우리 팀 ${mine.length}`], ['pro', `프로 ${count('pro')}`], ['streamer', `스트리머 ${count('streamer')}`], ['amateur', `일반인 ${count('amateur')}`], ['otp', `장인 ${count('otp')}`], ['prodigy', '유망주']]} value={soloq.filter} onPick={filter => set({ filter })} />
          <input className="ch-search sq-search" type="search" placeholder="소환사명 검색" value={soloq.q} onChange={e => set({ q: e.target.value })} />
        </div>
        <div className="card rs-table-wrap sq-wrap">
          <table className="rs-table sq-table">
            <thead><tr><th className="num">#</th><th>소환사</th><th>라인</th><th>티어</th><th className="num">LP</th><th>승패</th><th>모스트</th><th>최근 10판</th></tr></thead>
            <tbody key={soloq.filter + q /* 목록이 바뀌면 새 표로: 보던 줄을 따라 화면이 튀지 않게 */}>{rows.length ? rows.map(a => <Row key={a.id} a={a} soloq={soloq} mine={isMine(a)} on={a === picked} onPick={() => { goDetail(); set({ selId: a.id }); }} />)
              : <tr><td colSpan={8} className="ms-none" style={{ textAlign: 'center', padding: 30 }}>해당하는 소환사가 없습니다.</td></tr>}</tbody>
          </table>
        </div>
      </div>
      <aside className="card sq-detail" ref={detail}><Detail a={picked} soloq={soloq} mine={isMine(picked)} onChange={again} /></aside>
    </div>
  );
}

function OurPlayer({ p, a, soloq, onPick, onChange }: { p: Game; a?: Game; soloq: Game; onPick: (id: string) => void; onChange: () => void }) {
  return (
    <div className={cx('card sq2-p', !a && 'out')} data-acc={a ? a.id : ''} onClick={a && (() => onPick(a.id))}>
      <div className="sq2-top"><Face p={p} /><div><b>{p.name}</b><span><RoleIcon role={p.role} /></span></div><div className="sq2-rank">{a ? <><b>{a.rank}</b><small>위</small></> : <small>100위 밖</small>}</div></div>
      <div className="sq2-mid">{a ? <><span>{a.lpNow.toLocaleString() + ' LP'}</span><em className={a.delta > 0 ? 'pos' : a.delta < 0 ? 'neg' : ''}>{moved(a.delta, '–')}</em><span>{soloq.wr(a) + '%'}</span></> : <span>최근 판수가 적습니다</span>}</div>
      <PracticeSlot p={p} onChange={onChange} />
    </div>
  );
}

const moved = (d: number, none: string) => d > 0 ? '▲' + d : d < 0 ? '▼' + -d : none;

function Type({ kind, soloq }: { kind: string; soloq: Game }) { const [label, cls] = soloq.TYPES[kind]; return <i className={'sq-type ' + cls}>{label}</i>; }
const Prodigy = () => <i className="sq-type prodigy">유망주</i>;

function Row({ a, soloq, mine, on, onPick }: { a: Game; soloq: Game; mine: boolean; on: boolean; onPick: () => void }) {
  const wr = soloq.wr(a);
  return (
    <tr data-id={a.id} className={cx(on && 'sel', mine && 'mine')} onClick={onPick}>
      <td className="num"><b className="sq-rank">{a.rank}</b><small className={cx('sq-delta', a.delta > 0 ? 'up' : a.delta < 0 && 'down')}>{moved(a.delta, '-')}</small></td>
      <td><div className="sq-name">{a.team && <TeamLogo team={a.team} size="xs" />}{a.player && <Ovr p={a.player} />}<b>{a.name}</b><Type kind={a.type} soloq={soloq} />{a.prodigy && <Prodigy />}{soloq.offers()[a.id] && <i className="sq-type offered">제의함</i>}</div></td>
      <td><RoleIcon role={a.role} /></td>
      <td><span className="sq-tier ch">챌린저</span></td>
      <td className="num"><b>{a.lpNow.toLocaleString()}</b></td>
      <td><div className="sq-wl"><span>{`${a.w}승 ${a.l}패`}</span><div className="sq-wr"><i style={{ width: wr + '%' }} /></div><b className={wr >= 58 ? 'good' : ''}>{wr + '%'}</b></div></td>
      <td><div className="sq-most">{soloq.topChamps(a, 3).map(([c]: [string]) => <ChampIcon key={c} id={c} />)}</div></td>
      <td><div className="sq-form">{a.history.slice(0, 10).map((h: Game, i: number) => <i key={i} className={h.win ? 'w' : 'l'} />)}</div></td>
    </tr>
  );
}

function Detail({ a, soloq, mine, onChange }: { a: Game; soloq: Game; mine: boolean; onChange: () => void }) {
  const { Attributes, G } = useGame(), name = useChampName(), total = a.w + a.l, offered = soloq.offers()[a.id], tested = offered && offered.status === 'done', who = `${a.age}세 · ${G.ROLE_KO[a.role]} · `;
  return (
    <>
      <div className="sq-d-head">
        {a.player ? <Face p={a.player} /> : <div className="pl-ph pl-ph-empty sq-anon"><RoleIcon role={a.role} /></div>}
        <div>
          <h3>{a.player && <Ovr p={a.player} size="lg" />}{a.name}</h3>
          <div className="sq-d-sub"><Type kind={a.type} soloq={soloq} />{a.team ? <><TeamLogo team={a.team} size="xs" /><span>{a.team.name}</span></> : <span>{a.age + '세'}</span>}{a.prodigy && <Prodigy />}</div>
        </div>
        <div className="sq-d-rank"><b>{a.rank}</b><span>위</span></div>
      </div>
      <div className="sq-d-stats">
        <div><span>LP</span><b className="num">{a.lpNow.toLocaleString()}</b></div>
        <div><span>승률</span><b className="num">{soloq.wr(a) + '%'}</b></div>
        <div><span>{soloq.DAYS + '일 판수'}</span><b className="num">{total}</b></div>
      </div>

      {mine && a.type !== 'acad' && <div className="sq-box"><div className="sq-box-head"><b>연습 챔피언</b><small>바꿀 때까지 솔랭에서 계속 연습합니다</small></div><PracticeSlot p={a.player} onChange={onChange} /></div>}

      {!a.team && a.type !== 'streamer' && <>
        <div className={cx('sq-box', a.prodigy && 'hot')}>
          <div className="sq-box-head"><b>테스트 제의</b><small>{a.prodigy ? '스카우트 팀이 주목하는 유망주입니다' : '프로 경력이 없는 일반 소환사입니다'}</small></div>
          <div className="sq-offer">
            <span>{tested && offered.ca != null ? <>{`${who}현재 기량 `}<Stars n={Attributes.stars(offered.ca)} />{' 잠재력 '}<Stars n={Attributes.stars(offered.pa)} /></> : who + '능력치는 테스트 후 확인'}</span>
            <button className="btn-primary sq-offer-btn" disabled={!!offered} onClick={() => soloq.offerTest(a, onChange)}>{offered ? '제의 완료' : '테스트 제의'}</button>
          </div>
        </div>
        {tested && offered.attrs && <><h4>{'테스트 평가 '}<small>{offered.grade}</small></h4><AttrTable attrs={offered.attrs} role={a.role} /></>}
      </>}

      <h4>라인 분포</h4>
      <div className="sq-roles">{G.ROLES.map((r: string) => { const v = Math.round((a.roles[r] || 0) / total * 100) + '%'; return <div key={r} className={r === a.role ? 'main' : ''}><RoleIcon role={r} /><div className="sq-bar"><i style={{ width: v }} /></div><span className="num">{v}</span></div>; })}</div>

      <h4>{'솔랭 챔피언 '}<small>{soloq.DAYS + '일'}</small></h4>
      <div className="sq-champs">{soloq.topChamps(a, 6).map(([c, s]: [string, Game]) => <div key={c}><ChampIcon id={c} /><b>{name(c)}</b><span className="num">{s.g + '판'}</span><span className={cx('num', s.w / s.g >= .6 && 'good')}>{Math.round(s.w / s.g * 100) + '%'}</span></div>)}</div>

      <h4>{'최근 전적 '}<small>{soloq.HISTORY + '판'}</small></h4>
      <div className="sq-hist">{a.history.map((h: Game, i: number) => (
        <div key={i} className={cx('sq-game', h.win ? 'w' : 'l')}>
          <b className="sq-res">{h.win ? '승' : '패'}</b>
          <ChampIcon id={h.champ} />
          <span className={cx('sq-g-role', h.role !== a.role && 'off')} title={h.role !== a.role ? '라인 튐' : ''}><RoleIcon role={h.role} /></span>
          <span className="sq-kda num">{h.k + ' / '}<em>{h.d}</em>{' / ' + h.a}</span>
          <span className="sq-lp num">{(h.lp > 0 ? '+' : '') + h.lp}</span>
          <span className="sq-when">{`${h.min}분 · ${soloq.dayLabel(h.day)}`}</span>
          {h.practice && <i className="sq-type prac">연습</i>}
        </div>))}
      </div>
    </>
  );
}
