// 홈(대시보드)와 메시지함. 자료 모으기 · 메시지 처리는 game/base.ts Portal, 메시지에 답하기는 game/world.ts Inbox
import { Fragment, useEffect, useRef } from 'react';
import { cx, Face, Img, LinkText, OldHtml, Ovr, RoleIcon, TeamLogo } from '../../common';
import { useGame, useRedraw, type Game } from '../../game';
import { snow } from '../../../xmas';

/** 홈: 왼쪽 메시지, 오른쪽 카드들 */
export function HomePage({ portal, d }: { portal: Game; d: Game }) {
  const { App, BoardMeet, Fmt } = useGame(), out = App.state.unemployed;
  return (
    <div className="portal">
      <div className="xm-home" ref={el => snow(el, 36)} />
      {BoardMeet.pending() && <MeetingCall />}
      {out && <div className="card un-banner"><b>무직 — 구직 중</b><span>{`${Fmt.dayLabel(out.since)} ${(out as Game).why === 'end' ? '계약 만료' : '해임'}. 커리어 › 다른 팀 보기에서 이력서를 낼 수 있습니다.`}</span><a className="btn-primary" href="#career-other-teams">다른 팀 보기</a></div>}
      <Messages portal={portal} />
      <aside className="portal-cards">
        {d.nextMatch && <NextMatch n={d.nextMatch} today={d.date} />}
        <LeagueTable standings={d.standings} myTeam={portal.myTeamId} />
        <SoloRank rows={d.soloRank} />
        {d.challengers && <SecondTeamNews c={d.challengers} />}
        <Week days={d.week} today={d.date} />
      </aside>
    </div>
  );
}
export const MessagesPage = ({ portal }: { portal: Game }) => <div className="portal portal-full"><Messages portal={portal} /></div>;

/** 이사회 회의가 남아 있을 때 맨 위 안내 */
function MeetingCall() {
  const { BoardMeet, Router } = useGame();
  return <div className="card bm-banner on bm-home"><div><b>{BoardMeet.CALL}</b><span>{BoardMeet.why()}</span></div><button className="btn-primary" onClick={() => Router.go('club-meeting')}>회의실로</button></div>;
}

// ---------- 메시지 ----------
function Messages({ portal }: { portal: Game }) {
  const redraw = useRedraw();
  // 투표 창처럼 화면 밖에서 답이 바뀌면 게임 쪽(Portal.renderMessages)이 다시 그리라고 부른다
  useEffect(() => { portal.redraw = redraw; return () => { if (portal.redraw === redraw) portal.redraw = null; }; }, [portal, redraw]);
  const open = portal.openId && portal.data.messages.find((m: Game) => m.id === portal.openId);
  return <section className="msg-panel panel" id="msg-panel">{open ? <Message key={open.id} portal={portal} m={open} redraw={redraw} /> : <MessageList portal={portal} redraw={redraw} />}</section>;
}

function MessageList({ portal, redraw }: { portal: Game; redraw: () => void }) {
  const { Fmt, GameStubs, Icons } = useGame(), input = useRef<HTMLInputElement>(null), want = useRef(false), c = portal.counts();
  useEffect(() => { if (want.current) { want.current = false; input.current?.focus(); } });
  const chips: [string, string][] = [['all', '전체'], ['new', '새 메시지'], ['todo', `할 일 (${c.todo})`], ['unread', `안 읽음 (${c.unread})`]];
  const groups = Object.entries(portal.visibleMessages().reduce((g: Record<string, Game[]>, m: Game) => { (g[m.date] ||= []).push(m); return g; }, {})) as [string, Game[]][];
  return <>
    <div className="msg-head"><h2>메시지</h2>
      <div className="chips">{chips.map(([k, label]) => <button key={k} className={cx('chip', portal.filter === k && 'on')} data-filter={k} onClick={() => { portal.filter = k; redraw(); }}>{label}</button>)}</div>
      <div className="msg-tools">
        <IconButton id="msg-search-btn" title="검색" icon={Icons.search} onClick={() => { portal.searchOpen = !portal.searchOpen; want.current = portal.searchOpen; redraw(); }} />
        <IconButton id="msg-readall" title="모두 읽음" icon={Icons.checks} onClick={() => { portal.data.messages.forEach((m: Game) => m.read = true); GameStubs.markAllRead(); redraw(); }} />
      </div>
    </div>
    <div className={cx('msg-search', portal.searchOpen && 'open')}><input ref={input} id="msg-search" placeholder="제목·보낸 사람 검색" value={portal.query} onChange={e => { portal.query = e.target.value; redraw(); }} /></div>
    <div className="msg-list">
      {groups.length ? groups.map(([date, list]) => <Fragment key={date}>
        <div className="msg-day">{Fmt.dayLabel(date)}</div>
        {list.map(m => (
          <button key={m.id} className={cx('msg-row', 'pr-' + (m.done ? 'normal' : m.priority), !m.read && 'unread')} data-id={m.id} onClick={() => portal.open(m.id)}>
            <span className="msg-dot" /><span className="msg-icon"><SenderIcon m={m} /></span>
            <span className="msg-text"><small>{m.from.name}</small><b>{m.subject}</b></span>
            <span className="msg-meta">{m.priority === 'urgent' && <i className="flag">!</i>}<time>{m.time}</time></span>
          </button>
        ))}
      </Fragment>) : <p className="msg-empty">{portal.data.messages.length ? '해당하는 메시지가 없습니다.' : '아직 받은 메시지가 없습니다.'}</p>}
    </div>
  </>;
}
const IconButton = ({ id, title, icon, onClick }: { id: string; title: string; icon: string; onClick: () => void }) => <button className="icon-btn" id={id} title={title} onClick={onClick} dangerouslySetInnerHTML={{ __html: icon }} />;

function SenderIcon({ m }: { m: Game }) {
  const { Icons } = useGame(), icon = <OldHtml html={Icons.role[m.from.role] || Icons.role.coach} />;
  return m.from.photo ? <Img src={m.from.photo} className="msg-face" fallback={icon} /> : icon;
}

/** 메시지 한 통 */
function Message({ portal, m, redraw }: { portal: Game; m: Game; redraw: () => void }) {
  const { Fmt } = useGame(), paras: string[] = String(m.body).split('\n\n');
  return (
    <div className={'msg-detail pr-' + m.priority}>
      <button className="btn-ghost btn-sm" id="msg-back" onClick={() => { portal.openId = null; redraw(); }}>← 목록으로</button>
      <div className="md-head"><span className="msg-icon lg"><SenderIcon m={m} /></span><div><h2>{m.subject}</h2><div className="md-from">{`${m.from.name} · ${Fmt.dayLabel(m.date)} ${m.time}`}</div></div></div>
      {m.done ? <div className="md-badge done">처리함</div> : m.priority !== 'normal' && <div className="md-badge">{m.priority === 'urgent' ? '긴급' : '할 일'}</div>}
      <div className="md-body">{paras.map((p, i) => <p key={i}>{p.split('\n').map((line, j) => <Fragment key={j}>{j > 0 && <br />}<LinkText text={line} /></Fragment>)}</p>)}</div>
      <Reply m={m} redraw={redraw} />
    </div>
  );
}

/** 선택지 / 고른 결과 / 처리하기 / 바로가기 */
function Reply({ m, redraw }: { m: Game; redraw: () => void }) {
  const { Clock, GameStubs, Inbox, Router } = useGame();
  const link = m.link && <div className="md-actions"><button className="btn-ghost btn-sm" id="msg-go" onClick={() => Router.go(m.link === 'club' ? 'club-history' : m.link)}>관련 화면으로</button></div>;
  if (m.expired) return <div className="md-answer"><small>지나간 제안</small><b>{m.gone ? '선수가 이미 팀을 떠났습니다' : '답하지 않아 기한이 지났습니다'}</b></div>;
  if (m.choices && m.answered == null) {
    const due = !m.required && m.ctx && m.ctx.on;
    return <>
      {due && <small className="md-due">{`답변 기한: ${+due.slice(5, 7)}월 ${+due.slice(8)}일까지${due === Clock.today() ? ' (오늘)' : ''}`}</small>}
      <div className="md-choices">{m.choices.map((c: Game, i: number) => <button key={i} className="md-choice" data-i={i} onClick={() => { Inbox.answer(m.id, i); redraw(); }}>{c.label}</button>)}</div>
    </>;
  }
  if (m.choices) return <><div className="md-answer"><small>내 선택</small><b>{m.choices[m.answered].label}</b>{m.reply && <p>{m.reply}</p>}{m.fxText && <span className="md-fx">{m.fxText}</span>}</div>{link}</>;
  if (m.priority === 'todo' && !m.done) return <div className="md-actions"><button className="btn-primary btn-sm" id="msg-act" onClick={() => GameStubs.handleMessageTask(m.id)}>처리하기</button></div>;
  return link || null;
}

// ---------- 오른쪽 카드 ----------
const Head = ({ title, small, link, label, dday }: { title: string; small?: string; link: string; label: string; dday?: string | false }) =>
  <div className="card-head"><h3>{small == null ? title : title + ' '}{small != null && <small>{small}</small>}</h3>{dday && <span className="dday num">{dday}</span>}<a href={link}>{label}</a></div>;

function NextMatch({ n, today }: { n: Game; today: string }) {
  const { Fmt } = useGame();
  if (n.pending) {
    const { event: e, release: r } = n.pending;
    return (
      <div className="card"><Head title="다음 경기" dday={e && `개막 D-${Fmt.daysBetween(today, e.start)}`} link="#portal-fixtures" label="일정" />
        <div className="nm-pending"><b>일정 발표 전</b>{e && <span>{`${e.label} · ${Fmt.dayLabel(e.start)} 개막`}</span>}{r && <small>{`${r.short} 대진·일정은 ${Fmt.dayLabel(r.pub)}경 발표 예정`}</small>}</div></div>
    );
  }
  return (
    <div className="card"><Head title="다음 경기" dday={Fmt.daysBetween(today, n.datetime) > 0 ? `D-${Fmt.daysBetween(today, n.datetime)}` : 'D-DAY'} link="#match-next" label="자세히" />
      <div className="nm-body"><TeamLogo team={n.opponent} size="lg" /><div className="nm-info"><b>{`vs ${n.opponent.name}`}</b><small>{n.competition}</small><small className="num">{Fmt.dateTime(n.datetime)}</small></div></div>
      <div className="nm-foot">
        <div><span className="k">상대 최근 5경기</span><span className="form">{n.form.map((r: string, i: number) => <i key={i} className={r === 'W' ? 'w' : 'l'} title={r === 'W' ? '승' : '패'} />)}{!n.form.length && '-'}</span></div>
        <div><span className="k">상대 순위</span><b className="num">{n.opponent.rank ? n.opponent.rank + '위' : '-'}</b></div>
      </div></div>
  );
}

function LeagueTable({ standings, myTeam }: { standings: Game; myTeam: string }) {
  const rows: Game[] = standings.rows, top = rows.slice(0, 5), mine = rows.find(r => r.team.id === myTeam), list = mine && !top.includes(mine) ? [...top, null, mine] : top;
  return (
    <div className="card"><Head title="리그 순위" small={standings.competition || ''} link="#match-standings" label="전체 보기" />
      <table className="mini-table"><thead><tr><th>#</th><th>팀</th><th>승</th><th>패</th><th>득실</th></tr></thead>
        <tbody>{list.map(r => r ? <tr key={r.team.id} className={r === mine ? 'me' : ''}><td className="num">{r.rank}</td><td><span className="tm-cell"><TeamLogo team={r.team} size="sm" /><span>{r.team.name}</span></span></td><td className="num">{r.w}</td><td className="num">{r.l}</td><td className="num">{(r.setDiff > 0 ? '+' : '') + r.setDiff}</td></tr>
          : <tr key="gap" className="gap"><td colSpan={5}>⋯</td></tr>)}</tbody></table></div>
  );
}

const MiniFace = ({ p }: { p: Game }) => <><Face p={p} className="pl-ph xs" /><Ovr p={p} /></>;
function SoloRank({ rows }: { rows: Game[] }) {
  return (
    <div className="card"><Head title="소속 선수 솔랭 순위" link="#training-soloq" label="전체" />
      <table className="mini-table"><tbody>
        {!rows.length && <tr><td className="ms-none">서버 100위 안에 든 소속 선수가 없습니다</td></tr>}
        {rows.map((r, i) => <tr key={i}><td><span className="tm-cell">{r.p && <MiniFace p={r.p} />}<b>{r.player}</b></span></td><td><RoleIcon role={r.role} /></td><td className="tier">{r.tier + ' '}<span className="num">{r.lp.toLocaleString() + ' LP'}</span></td>
          <td className={cx('num delta', r.change > 0 ? 'up' : r.change < 0 && 'down')}>{r.change > 0 ? '▲' + r.change : r.change < 0 ? '▼' + -r.change : '–'}</td></tr>)}
      </tbody></table></div>
  );
}

function SecondTeamNews({ c }: { c: Game }) {
  const r = c.lastResult, up = c.callUp;
  return (
    <div className="card"><Head title="챌린저스 소식" link="#roster-challengers" label="2군 보기" />
      {r ? <div className="cl-line"><span className={'res ' + (r.win ? 'w' : 'l')}>{r.win ? '승' : '패'}</span>{` ${r.competition} vs ${r.opponent} `}<b className="num">{r.score}</b></div> : <div className="cl-line"><small>올해 치른 2군 경기가 아직 없습니다</small></div>}
      <div className="cl-line"><span className="k">콜업 추천</span>{up.p && <MiniFace p={up.p} />}<b>{up.player}</b>{' '}{up.role && <RoleIcon role={up.role} />}{' '}<small>{up.reason}</small></div></div>
  );
}

const EVENTS: [string, string][] = [['match', '경기'], ['scrim', '스크림'], ['training', '훈련'], ['event', '이벤트']];
function Week({ days, today }: { days: Game[]; today: string }) {
  const { Fmt, Icons } = useGame(), icon = (type: string, title?: string, key?: number) => <i key={key} className={'ev ev-' + type} title={title} dangerouslySetInnerHTML={{ __html: Icons.event[type] || '' }} />;
  return (
    <div className="card"><Head title="이번 주" link="#portal-calendar" label="캘린더" />
      <div className="week">{days.map(day => <div key={day.date} className={cx('wk-day', day.date === today && 'today')}><div className="wk-dow">{Fmt.dow(day.date)}</div><div className="wk-num num">{+day.date.slice(8)}</div><div className="wk-ev">{day.events.map((e: Game, i: number) => icon(e.type, e.label, i))}</div></div>)}</div>
      <div className="wk-legend">{EVENTS.map(([type, label]) => <span key={type}>{icon(type)}{label}</span>)}</div></div>
  );
}
