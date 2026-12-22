// 라커룸: 왼쪽 세트 리포트 · 가운데 팀 토크 · 오른쪽 기록 · 진영 · 선수 교체. 상태 · 반응 · 효과 계산은 game/world.ts · ui/pages/locker.ts Locker (L: 저장에 남는 방금 세트 요약, T: 팀 토크)
import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { useGame, useRedraw, type Game } from '../../game';
import { ChampIcon, cx, Face, PageHead, RoleIcon, TeamLogo } from '../../common';

const byRole = (G: Game) => (a: Game, b: Game) => G.ROLES.indexOf(a.role) - G.ROLES.indexOf(b.role);

function Report({ locker, L }: { locker: Game; L: Game }) {
  const { G, Roster, Schedule } = useGame(), my = Roster.team(), opp = Schedule.team(L.oppTeam), best = (side: string): Game[] => L.pl.filter((x: Game) => x.side === side).sort((a: Game, b: Game) => b.r - a.r);
  const mine: Game[] = L.pl.filter((x: Game) => x.side === L.us).sort(byRole(G)), mvp = mine.slice().sort((a, b) => b.r - a.r)[0], star = best(L.them)[0], P = locker.usedPlan(L), pc = P && locker.planCheck(L, P);
  const stat = (label: string, a: number, b: number) => <div className="l4-st"><b className={cx(a > b && 'w')}>{a}</b><span>{label}</span><b className={cx(b > a && 'w')}>{b}</b></div>;
  return <>
    <div className={'l4-res ' + (L.won ? 'win' : 'lose')}><small>{`${L.game}${L.scrim ? '판' : '세트'} · ${Math.floor(L.t / 60)}:${String(L.t % 60).padStart(2, '0')}`}</small><b>{L.won ? '승리' : '패배'}</b><span>{`${my.short} ${L.kills.us} : ${L.kills.them} ${opp!.short}`}</span></div>
    <div className="l4-sts">{stat('드래곤', L.drag.us, L.drag.them)}{stat('바론', L.baron.us, L.baron.them)}{stat('포탑', L.towers.us, L.towers.them)}{stat('15분 전 킬', L.early.us, L.early.them)}</div>
    {pc && <div className={cx('l4-plan', pc.v > 0 ? 'good' : pc.v < 0 && 'bad')}><h5>{`승리 공식 · ${pc.n}${pc.custom ? ' (세부 수정)' : ''} `}<em>{pc.v > 0 ? '먹혔다' : pc.v < 0 ? '안 먹혔다' : '반반'}</em></h5><p>{pc.txt}</p>{pc.kt && <p>{pc.kt}</p>}</div>}
    <h5 className="l4-h">라인 골드 차이</h5>{G.ROLES.map((r: string) => { const v = L.lanes[r] || 0, sign = v >= 0 ? 'p' : 'n'; return (
      <div key={r} className="l4-ln"><span><RoleIcon role={r} /></span><div><i className={sign} style={{ width: Math.min(50, Math.abs(v) / 120) + '%', [v >= 0 ? 'left' : 'right']: '50%' }} /></div><em className={sign}>{`${v >= 0 ? '+' : '−'}${(Math.abs(v) / 1000).toFixed(1)}K`}</em></div>); })}
    <h5 className="l4-h">선수 평점</h5>
    <div className="l4-pls">{mine.map(x => <div key={x.id} className={cx('l4-pl', x === mvp && 'mvp')}><ChampIcon id={x.c} /><span><RoleIcon role={x.role} />{x.name}{x === mvp && <em>{L.won ? 'MVP' : '팀 최고'}</em>}</span><small>{`${x.k}/${x.d}/${x.a}`}</small><b className={cx(x.r >= 7.5 ? 'hi' : x.r < 5.5 && 'lo')}>{x.r.toFixed(1)}</b></div>)}</div>
    {star && <div className="l4-star">{'상대 최고: '}<ChampIcon id={star.c} />{' '}<b>{star.name}</b>{` ${star.k}/${star.d}/${star.a} · 평점 ${star.r.toFixed(1)}`}</div>}
  </>;
}

const GROUPS: [string, string][] = [['team', '팀 전체'], ['top', '탑 · 정글'], ['mid', '미드'], ['bot', '바텀']];
/** 대상 · 톤 · 할 말을 고른다. act: 고친 뒤 다시 그리기 */
function Talk({ locker, L, act }: { locker: Game; L: Game; act: (f: () => void) => void }) {
  const { G, Player } = useGame(), T = locker.tt(L), A = locker.advise(L), mine: Game[] = L.pl.filter((x: Game) => x.side === L.us).sort(byRole(G)), ST = locker.ST;
  const solo = !GROUPS.some(g => g[0] === T.target) && T.target, coach = locker.coach(), say: string[] = [L.sc.say[0], ...L.sc.say.filter((x: string[]) => x[0] === 'coach').slice(1, 2)].filter(Boolean).map((x: string[]) => x[1]!);
  const aim = (v: string) => act(() => { T.target = T.target === v && !GROUPS.some(g => g[0] === v) ? 'team' : v; }), tone = locker.TONES.find((t: string[]) => t[0] === A.best.tone)[1];
  return <>
    <div className="t4-coach"><div className="lk-av">{(coach.name || '코')[0]}</div><div><small>{coach.name + ' 코치'}</small>
      {say.map((t, i) => <p key={i}>{t}</p>)}
      <p className="adv">{`${A.mood}. 팀 전체에는 `}<b>{tone}</b>{` “${locker.MSG[A.best.msg][0]}” 쪽을 권합니다.${A.worry ? ` ${A.worry.name} 선수는 ${ST[T.st[A.worry.id]][0]} 상태라 따로 챙기는 게 좋겠습니다.` : ''}`}</p></div></div>
    <div className="t4-cards">{mine.map(x => { const s = T.st[x.id], st = ST[s], hit = Player.find(x.id); return (
      <button key={x.id} className={cx('t4-pc', T.target === x.id && 'on')} data-tg={x.id} onClick={() => aim(x.id)}>{hit ? <Face p={hit.p} className="lk-av" /> : <div className="lk-av">?</div>}
        <div className="t4-nm"><RoleIcon role={x.role} /><b>{x.name}</b><small>{'평점 ' + x.r.toFixed(1)}</small></div>
        <span className={'t4-st ' + st[2]}>{s !== T.st0[x.id] && <s>{ST[T.st0[x.id]][0]}</s>}{(s !== T.st0[x.id] ? ' → ' : '') + st[0]}</span>
        {T.line[x.id] ? <p>{`“${T.line[x.id]}”`}</p> : <p className="e">아직 아무 말도 안 했습니다</p>}<i className="t4-n">{'●'.repeat(Math.min(3, T.n[x.id] || 0))}</i></button>); })}</div>
    <div className="t4-comp">
      <div className="t4-row"><span>누구에게</span><div className="seg t4-tg">{GROUPS.map(([v, n]) => <button key={v} className={cx(T.target === v && 'on')} data-tg={v} onClick={() => aim(v)}>{n}</button>)}{solo ? <button className="on" data-tg={solo} onClick={() => aim(solo)}>{(mine.find(x => x.id === solo) || { name: '' }).name}</button> : <button disabled>선수 카드를 눌러 한 명에게</button>}</div></div>
      <div className="t4-row"><span>어떻게</span><div className="seg t4-tone">{locker.TONES.map(([v, n]: string[]) => <button key={v} className={cx(T.tone === v && 'on')} data-tone={v} onClick={() => act(() => { T.tone = v; })}>{n}</button>)}</div></div>
      <div className="t4-row"><span>무슨 말을</span><div className="t4-msgs">{locker.msgsFor(L, solo).map((m: string) => <button key={m} className={cx(T.target === 'team' && A.best.msg === m && A.best.tone === T.tone && 'rec')} data-msg={m} onClick={() => act(() => locker.apply(L, m))}>{locker.MSG[m][solo ? 1 : 0]}</button>)}</div></div>
    </div>
  </>;
}

function Log({ locker, L }: { locker: Game; L: Game }) {
  const log: Game[] = locker.tt(L).log, ST = locker.ST;
  if (!log.length) return <p className="cr-dim">아직 한 말이 없습니다. 말을 하지 않아도 다음 세트로 넘어갈 수 있습니다.</p>;
  return <>{log.map((x, i) => x.who === 'me' ? <div key={i} className="t4-lg me"><small>{`감독 → ${x.to} · ${x.tone || ''}`}</small><p>{x.text}</p></div>
    : <div key={i} className="t4-lg"><small>{((L.pl.find((p: Game) => p.id === x.who) || {}).name || '') + ' · '}<i className={'t4-st ' + ST[x.st][2]}>{ST[x.st][0]}</i></small><p>{x.text}</p></div>)}</>;
}

const SUB_ROW: CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', margin: '6px 0' };
export function LockerRoom({ locker, L }: { locker: Game; L: Game }) {
  const { App, Roster, Schedule, Season } = useGame(), redraw = useRedraw(), logBox = useRef<HTMLDivElement>(null), down = useRef(false);
  const act = (f: () => void) => { f(); down.current = true; redraw(); };
  useLayoutEffect(() => { if (down.current && logBox.current) logBox.current.scrollTop = logBox.current.scrollHeight; down.current = false; });
  const my = Roster.team(), opp = Schedule.team(L.oppTeam), S = App.state.draft, sc = S && S.series ? Season.seriesScore(S.series) : {}, u = L.scrim ? '판' : '세트', subs = locker.subRows(my);
  return (
    <div className="d2 l4">
      <header className="d2-top">
        <div className="d2-tm"><TeamLogo team={my} size="lg" /><b>{my.name}</b><small>우리</small>{L.bo > 1 && <span className="d2-sc">{sc[my.id] || 0}</span>}</div>
        <div className="d2-mid"><div className="d2-ev">{`${L.game}${u} ${L.won ? '승리' : '패배'} 후`}</div><div className="d2-ph"><span>라커룸 · 팀 토크</span></div></div>
        <div className="d2-tm r">{L.bo > 1 && <span className="d2-sc">{sc[opp!.id] || 0}</span>}<b>{opp!.name}</b><TeamLogo team={opp} size="lg" /></div>
      </header>
      <main className="l4-main">
        <section className="l4-left"><Report locker={locker} L={L} /></section>
        <section className="l4-mid t4"><Talk locker={locker} L={L} act={act} /></section>
        <aside className="l4-right"><h4>회의 기록</h4><div className="t4-log" ref={logBox}><Log locker={locker} L={L} /></div>
          {!L.won && !L.scrim && <div className="t4-side"><h5>{`다음 ${u} 진영 (진 팀이 고릅니다)`}</h5><div className="seg">{[['B', '블루 · 첫 픽'], ['R', '레드 · 마지막 픽']].map(([v, n]) => <button key={v} className={cx((L.picks.side || 'B') === v && 'on')} data-side={v} onClick={() => act(() => { L.picks.side = v; })}>{n}</button>)}</div></div>}
          {subs.length > 0 && <div className="t4-side l4-sub"><h5>{'선수 교체 '}<small>{`다음 ${u}에 뛸 선수 · 이 시리즈에만`}</small></h5>{subs.map(([r, cur, alt]: [string, Game, Game[]]) => (
            <div key={r} style={SUB_ROW}><RoleIcon role={r} /><b style={{ fontSize: 13 }}>{cur ? cur.name : '공석'}</b><span className="cr-dim" style={{ fontSize: 12 }}>→</span>{alt.map(p => <button key={p.id} className="btn-ghost sm" data-subin={p.id} title={'OVR ' + (p.ovr || '-')} onClick={() => act(() => locker.swapIn(p.id, L, u))}>{p.name + ' '}<small>{p.ovr || ''}</small></button>)}</div>))}</div>}
          <p className="l4-note">{`한 말은 숫자로 보이지 않고 다음 ${u} 집중과 사기에 작게 반영됩니다. 같은 선수에게 세 번 넘게 말하면 잔소리로 듣습니다. 다음 ${u} 작전은 전술 화면의 승리 공식에서 정합니다.`}</p>
          <div className="t4-go"><button className="btn-ghost lk-skip" onClick={() => locker.finish(true)}>코치에게 맡기기</button><button className="btn-primary lk-go" onClick={() => locker.finish(false)}>{`${L.game + 1}${u} 밴픽으로 →`}</button></div></aside>
      </main>
    </div>
  );
}

/** 라커룸에 들어왔는데 회의가 없을 때 */
export const NoLocker = () => <div className="cr-page"><PageHead title="라커룸" sub="경기 전 라커룸 토크가 없습니다." /></div>;
