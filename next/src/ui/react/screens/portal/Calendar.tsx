// 홈 > 경기 일정 · 캘린더. 일정 자료는 game/core.ts Schedule, 고른 값(범위 · 대회 · 달 · 날짜)은 Fixtures에 남는다
import { useState } from 'react';
import { cx, Seg, Select, TeamLogo, useScrollTo } from '../../common';
import { useGame, useRedraw, type Game } from '../../game';

const md = (ymd: string) => ymd.slice(5).replace('-', '.');
const span = (e: Game) => `${md(e.start)} – ${md(e.end)}`;

// ---------- 경기 줄에 쓰는 부품 ----------
function Side({ id, cls, m }: { id: string; cls: string; m: Game }) {
  const t = useGame().Schedule.team(id);
  if (t) return <span className={'fx-team ' + cls}><TeamLogo team={t} size="xs" /><b>{t.short}</b></span>;
  return <span className={'fx-team tbd ' + cls} title={m.group ? '앞 단계 순위가 정해지면 배정' : '진출팀 확정 후 배정'}><i className="fx-tbd">?</i><b>{m.group || '미정'}</b></span>;
}
function MatchRow({ m, className, before, after, badge }: { m: Game; className: string; before?: React.ReactNode; badge?: React.ReactNode; after?: React.ReactNode }) {
  const { App, CompResults, Schedule } = useGame(), r = (App.state.season || {})[m.id], order = Schedule.orderLabel(m);
  return (
    <div className={cx('fx-row', className, r && 'cr-row played')} data-mid={r ? m.id : undefined} onClick={r ? e => { e.stopPropagation(); CompResults.report(m.id); } : undefined}>
      {before}
      <span className="fx-time num">{m.t.slice(11, 16)}{order && <span className="fx-ord">{order}</span>}</span>
      {badge}
      <div className="fx-vs"><Side id={m.t1} cls="l" m={m} />{r ? <b className="fx-score">{`${r.s1} : ${r.s2}`}</b> : <i>vs</i>}<Side id={m.t2} cls="r" m={m} /></div>
      {after}
    </div>
  );
}
function EventBadge({ ev }: { ev: Game }) {
  return <span className={cx('fx-ev', useGame().Schedule.KIND[ev.kind][1], 'ev-link')} data-ev={ev.id} title="대회 페이지">{ev.short}</span>;
}

// ---------- 경기 일정 ----------
export function FixturesPage({ fx }: { fx: Game }) {
  const { Fmt, G, Schedule } = useGame(), redraw = useRedraw(), t = fx.team(), today = fx.today();
  const next = Schedule.upcoming(t.id, today), release = Schedule.nextRelease(t.league, today), events = Schedule.eventsFor(t.league).filter((e: Game) => e.league !== 'ALL' && !e.past && Schedule.released(e)).sort((a: Game, b: Game) => b.year - a.year);
  const cup = Schedule.nextEvent(t.league, today), soon = cup && (!next || cup.start < next.t.slice(0, 10)) ? cup : null;   // 대진은 아직이지만 먼저 열리는 대회 (진출한 국제대회 등)
  // 두 주 넘게 지난 경기는 접어 둔다 (6월에 열면 1월 경기부터 보이던 것). 대회를 골라 보면 모두 보인다
  const [past, setPast] = useState(false), all: Game[] = fx.list(), old = fx.eventId === 'all' && !past ? all.filter(m => Fmt.daysBetween(m.t.slice(0, 10), today) > 14).length : 0, list = old < all.length ? all.slice(old) : all;
  let month = '', day = '';
  return (
    <div className="fx-page">
      <div className="fx-main">
        <div className="card rs-head">
          <div className="rs-title"><h2>{'경기 일정 '}<small>{`${t.name} · ${Schedule.season()} 시즌`}</small></h2><span>{`${Schedule.realYear()} 실제 ${t.league} 일정 틀 · 한국 시간 · 일정은 실제와 비슷한 시기에 단계별로 발표됩니다`}</span></div>
          <div className="rs-stats">{[['확정 경기', Schedule.forTeam(t.id).filter((m: Game) => String(m.event).slice(0, 4) === String(Schedule.season())).length], soon ? [`다음 대회 (${soon.short})`, 'D-' + Fmt.daysBetween(today, soon.start)] : ['다음 경기', next ? 'D-' + Fmt.daysBetween(today, next.t) : '-'], ['다음 일정 발표', release ? md(release.pub) : '-']].map(([k, v]) => <div key={k}><span className="k">{k}</span><b>{v}</b></div>)}</div>
        </div>
        <div className="ch-bar">
          <Seg className="fx-scope" data="s" items={[['mine', '우리 팀'], ['league', `${t.league} 전체`]]} value={fx.scope} onPick={v => { fx.scope = v; redraw(); }} />
          <Select className="fx-ev-sel" items={[['all', '모든 대회'], ...events.map((e: Game) => [e.id, e.label] as [string, string])]} value={fx.eventId} onPick={v => { fx.eventId = v; redraw(); }} />
          <span className="ch-count fx-count">{`${all.length}경기`}</span>
        </div>
        {old > 0 && old < all.length && <button className="btn-ghost btn-sm fx-old" onClick={() => setPast(true)}>{`지난 경기 ${old}개 보기`}</button>}
        <div className="fx-list">{list.length ? list.map(m => {
          const ym = m.t.slice(0, 7), d = m.t.slice(0, 10), newMonth = ym !== month, newDay = d !== day, isNext = next && next.id === m.id;
          month = ym; day = d;
          return [
            newMonth && <h3 key={ym} className="fx-month">{`${+ym.slice(0, 4)}년 ${+ym.slice(5, 7)}월`}</h3>,
            <MatchRow key={m.id} m={m} className={cx((m.t1 === t.id || m.t2 === t.id) && 'mine', isNext && 'next')} badge={<EventBadge ev={Schedule.eventOf(m)} />}
              before={<div className="fx-day">{newDay && <><b>{+d.slice(8)}</b><span>{Fmt.dow(d)}</span></>}</div>}
              after={<><span className="fx-tab">{G.tab(m.tab)}</span><span className="fx-bo">{`Bo${m.bo}`}</span>{isNext && <span className="fx-next">다음 경기</span>}</>} />,
          ];
        }) : <NoFixtures league={t.league} release={release} />}</div>
      </div>
      <aside className="card fx-side"><SeasonFlow league={t.league} today={today} /></aside>
    </div>
  );
}

function NoFixtures({ league, release }: { league: string; release: Game }) {
  const { Fmt, Schedule, Sim } = useGame(), first = Schedule.firstEvent(league);
  return (
    <div className="card fx-empty"><b>아직 발표된 경기 일정이 없습니다</b>
      {first && <span>{`${Sim.josa(first.label, '은', '는')} ${Fmt.dayLabel(first.start)} 개막합니다.`}</span>}
      {release && <span>{`${release.short} 대진·일정은 `}<em>{Fmt.dayLabel(release.pub) + '경'}</em>{` 발표 예정입니다. (실제 ${Schedule.BASE}년에는 개막 ${release.lead}일 전에 공개)`}</span>}
      <small>멀리 있는 대회는 기간만 정해져 있고, 대진은 발표일이 되어야 나옵니다.</small></div>
  );
}

/** 시즌 흐름: 리그 단계 + 국제대회 */
function SeasonFlow({ league, today }: { league: string; today: string }) {
  const { Schedule } = useGame();
  const events: Game[] = Schedule.seasonEvents(league).filter((e: Game) => e.kind !== 'event' || e.league === league).sort((a: Game, b: Game) => a.start.localeCompare(b.start));
  return <>
    <h3 className="fx-side-h">{`${Schedule.season()} 시즌 흐름`}</h3>
    <div className="fx-tl">{events.map(e => {
      const now = e.start <= today && e.end >= today, [kind, cls] = Schedule.KIND[e.kind], text = Schedule.releaseText(e);
      return (
        <div key={e.id} className={cx('fx-tl-row', e.end < today ? 'done' : now && 'now')}><i className={'fx-dot ' + cls} />
          <div><b className="ev-link" data-ev={e.id}>{e.label}</b><span>{`${span(e)} · ${kind}${now ? ' · ' : ''}`}{now && <em>진행 중</em>}</span>{text && <small className={Schedule.released(e) ? 'rel' : 'unrel'}>{text}</small>}</div></div>
      );
    })}</div>
  </>;
}

// ---------- 캘린더 ----------
export function CalendarPage({ fx }: { fx: Game }) {
  const { Schedule } = useGame(), redraw = useRedraw(), [side, scrollToSide] = useScrollTo(), [y, m] = fx.month.split('-').map(Number);
  const move = (n: number) => { fx.month = fx.shiftMonth(fx.month, n); redraw(); };
  return (
    <div className="fx-page cal-page">
      <div className="fx-main">
        <div className="card cal-head">
          <button className="cal-nav" data-d="-1" aria-label="이전 달" onClick={() => move(-1)}>‹</button><h2 className="cal-title">{`${y}년 ${m}월`}</h2><button className="cal-nav" data-d="1" aria-label="다음 달" onClick={() => move(1)}>›</button>
          <button className="btn-ghost cal-today" onClick={() => { fx.month = fx.today().slice(0, 7); fx.selDay = fx.today(); redraw(); }}>오늘</button>
          <div className="cal-legend">{['stove', 'regular', 'playoffs', 'intl'].map(k => <span key={k}><i className={'fx-dot ' + Schedule.KIND[k][1]} />{Schedule.KIND[k][0]}</span>)}<span><i className="cal-my-dot" />우리 팀 경기</span></div>
        </div>
        <div className="card cal-grid-wrap"><div className="cal-grid"><Month fx={fx} y={y!} m={m!} onPick={day => { fx.selDay = day; scrollToSide(); redraw(); }} /></div></div>
      </div>
      <aside className="card fx-side cal-side" ref={side}><Day fx={fx} day={fx.selDay} /></aside>
    </div>
  );
}

function Month({ fx, y, m, onPick }: { fx: Game; y: number; m: number; onPick: (day: string) => void }) {
  const { Schedule } = useGame(), t = fx.team(), today = fx.today(), mine: Game[] = Schedule.forTeam(t.id), pad = (n: number) => String(n).padStart(2, '0');
  const league: Game[] = [...Schedule.forLeague(t.league), ...Schedule.matches.filter((x: Game) => x.league === 'INTL')];
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, days = new Date(y, m, 0).getDate();   // 월요일 시작
  return <>
    {['월', '화', '수', '목', '금', '토', '일'].map(d => <div key={d} className="cal-dow">{d}</div>)}
    {Array.from({ length: lead }, (_, i) => <div key={'e' + i} className="cal-cell empty" />)}
    {Array.from({ length: days }, (_, i) => {
      const day = `${y}-${pad(m)}-${pad(i + 1)}`, my = mine.filter(x => x.t.startsWith(day)), others = my.length ? 0 : league.filter(x => x.t.startsWith(day)).length;
      const events: Game[] = Schedule.eventsOn(t.league, day).filter((e: Game) => e.kind !== 'event' || e.league === t.league);
      const news: Game[] = Schedule.eventsFor(t.league).filter((e: Game) => e.pub === day && e.kind !== 'stove' && !e.past && (e.league === t.league || e.league === 'INTL'));
      return (
        <div key={day} className={cx('cal-cell', day === today && 'today', day === fx.selDay && 'sel', day < today && 'past')} data-day={day} onClick={() => onPick(day)}>
          <span className="cal-d">{i + 1}</span>
          <div className="cal-bars">{events.map(e => { const out = Schedule.released(e); return <i key={e.id} className={cx('fx-bar', Schedule.KIND[e.kind][1], !out && 'unrel')} title={e.label + (out ? '' : ' · 일정 미발표')} />; })}</div>
          {news.map(e => <span key={e.id} className="cal-pub" title={`${e.label} 일정 발표`}>{`📢 ${e.short}`}</span>)}
          {my.map(x => { const o = Schedule.opponent(x, t.id); return <div key={x.id} className="cal-my">{o && <TeamLogo team={o} size="xs" />}<span>{o ? o.short : '미정'}</span><small>{x.t.slice(11, 16)}</small></div>; })}
          {others > 0 && <span className="cal-lg">{`경기 ${others}`}</span>}
        </div>
      );
    })}
  </>;
}

/** 고른 날: 대회 · 일정 발표 · 경기 */
function Day({ fx, day }: { fx: Game; day: string }) {
  const { Fmt, Schedule } = useGame(), t = fx.team(), events: Game[] = Schedule.eventsOn(t.league, day), news: Game[] = Schedule.eventsFor(t.league).filter((e: Game) => e.pub === day && e.kind !== 'stove' && !e.past);
  const matches: Game[] = Schedule.matches.filter((m: Game) => m.t.startsWith(day) && (m.league === t.league || m.league === 'INTL'));
  return <>
    <h3 className="fx-side-h">{Fmt.date(day)}</h3>
    {events.length ? <div className="cal-evs">{events.map(e => <div key={e.id}><EventBadge ev={e} /><span>{span(e) + (Schedule.released(e) ? '' : ' · 일정 미발표')}</span></div>)}</div> : <p className="ms-none">공식 일정 없음</p>}
    {news.length > 0 && <div className="cal-evs">{news.map(e => <div key={e.id}>{'📢 '}<span>{`${e.label} 대진·일정 발표`}</span></div>)}</div>}
    <h4>{'경기 '}<small>{matches.length}</small></h4>
    {matches.length ? matches.map(m => <MatchRow key={m.id} m={m} className={cx('compact', (m.t1 === t.id || m.t2 === t.id) && 'mine')} after={<span className="fx-bo">{`Bo${m.bo}`}</span>} />) : <p className="ms-none">이 날은 경기가 없습니다.</p>}
  </>;
}
