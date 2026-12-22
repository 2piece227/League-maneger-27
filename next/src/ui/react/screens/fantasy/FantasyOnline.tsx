// 판타지 › 온라인 대련: 방 만들기 · 대기실 화면과 경기 무대(위 줄 · 입장 연출 · 메타 · 밴픽 완료 · 세트 결과 · 채팅).
//   연결 · 규칙 · 시간 재기는 game/fantasy/online.ts Online. 밴픽판 · 전술 회의 · 중계는 커리어 화면(Draft · Live)을 무대 가운데 칸에 그대로 넣는다
import { Fragment, useEffect, useLayoutEffect, useRef, type CSSProperties, type MouseEvent, type RefObject } from 'react';
import { useGame, useRedraw, type Game } from '../../game';
import { ChampIcon, cx, RoleIcon, TeamLogo, useChampName } from '../../common';
import { BanRow, ChampGrid, LiveText, PickCard, PickSlot, type Side } from '../match/Draft';
import { Card } from './FantasyCard';
import { AccountBox } from '../career/Ranking';

const delay = (i: number, step: number) => ({ '--d': i * step + 'ms' }) as CSSProperties;
const average = (s: Game): string => (s.cards.length ? s.cards.reduce((a: number, c: Game) => a + (c.ovr || 0), 0) / s.cards.length : 0).toFixed(1);

// ---------- 채팅 ----------
/** 글 목록. 새로 그릴 때마다 맨 아래로 · 글이 오면(Online.chatDraw) 떠 있는 목록이 모두 다시 그린다 */
function ChatLog({ ol, className }: { ol: Game; className?: string }) {
  const box = useRef<HTMLDivElement>(null), redraw = useRedraw();
  useEffect(() => { ol.logs.add(redraw); return () => { ol.logs.delete(redraw); }; }, []);
  useLayoutEffect(() => { box.current!.scrollTop = box.current!.scrollHeight; });
  return <div className={cx('ol-log', className)} ref={box}>{ol.chat.length ? ol.chat.map((m: Game, i: number) => <p key={i} className={m.slot === ol.slot ? 'me' : ''}><b>{`${m.slot}P ${m.name}`}</b>{m.text}</p>) : <p className="pk-note">아직 메시지가 없습니다.</p>}</div>;
}
function ChatInput({ ol, className, inputClass, button = 'btn-ghost', o = 'say', input }: { ol: Game; className: string; inputClass?: string; button?: string; o?: string; input?: RefObject<HTMLInputElement | null> }) {
  const own = useRef<HTMLInputElement>(null), ref = input || own;
  const say = () => { const i = ref.current!, v = i.value.trim(); if (!v) return; ol.send({ t: 'chat', text: v }); i.value = ''; i.focus(); };
  return <div className={className}><input id="ol-msg" ref={ref} className={inputClass} maxLength={200} placeholder="메시지 입력 (Enter)" autoComplete="off" onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) say(); }} /><button className={button} data-o={o} onClick={say}>보내기</button></div>;
}
/** 밴픽판 옆 채팅 (커리어의 코치 노트 자리) */
const DraftChat = ({ ol }: { ol: Game }) => <><div className="d2-ch-h"><div><b>채팅</b><small>{`${ol.seatName('B')} vs ${ol.seatName('R')}`}</small></div></div><ChatLog ol={ol} className="od-log" /><ChatInput ol={ol} className="od-say" inputClass="od-msg" button="btn-primary" o="say2" /></>;

// ---------- 화면 ----------
function Entry({ ol }: { ol: Game }) {
  const { Fantasy } = useGame(), F = Fantasy.F(), server = !!ol.server(), ready = Fantasy.ROLES.every((r: string) => Fantasy.card(F.lineup[r])), can = server && ready, code = useRef<HTMLInputElement>(null);
  return <>
    <div className="card pk-head"><div><h2>온라인 대련 <small>베타</small></h2><p>친구와 방 코드로 만나 내 판타지 팀끼리 겨룹니다. 방장이 룰을 정하고, 둘 다 준비하면 메타 확인 → 밴픽 → 경기를 같이 봅니다. 승패는 코인 보상 없이 전적만 남습니다.</p></div></div>
    <AccountBox />
    {!server ? <div className="card ol-warn">온라인 대련은 <b>lm27.party</b>에서만 할 수 있습니다.</div> : !ready && <div className="card ol-warn">주전 다섯 자리를 모두 채워야 대련에 나갈 수 있습니다 (<a href="#fantasy-club">내 카드</a>).</div>}
    <div className="ol-entry">
      <div className="card"><h3>방 만들기</h3><p className="pk-note">코드를 친구에게 알려 주세요. 방을 만든 사람이 1P(방장)입니다.</p><button className="btn-primary" data-o="make" disabled={!can} onClick={() => ol.join(ol.newCode())}>방 만들기</button></div>
      <div className="card"><h3>코드로 입장</h3><div className="ol-join"><input id="ol-code" ref={code} maxLength={6} placeholder="6자리 코드" autoComplete="off" onKeyDown={e => { if (e.key === 'Enter') ol.join(e.currentTarget.value); }} /><button className="btn-primary" data-o="join" disabled={!can} onClick={() => ol.join(code.current!.value)}>입장</button></div></div>
    </div></>;
}

function Seat({ ol, n }: { ol: Game; n: 1 | 2 }) {
  const s = ol.room.seats[n], me = s && s.id === ol.me();
  if (!s) return <div className="ol-seat empty"><b className="ol-tag">{n + 'P'}</b><p>상대를 기다리는 중…<br /><small>코드 <b>{ol.code}</b>를 알려 주세요</small></p></div>;
  return <div className={cx('ol-seat', s.ready && 'ready', me && 'me')}><div className="ol-sh"><b className="ol-tag">{`${n}P${n === 1 ? ' · 방장' : ''}`}</b><i className={cx('ol-dot', s.on && 'on')} title={s.on ? '접속 중' : '연결 끊김'} />
    <div><b>{s.name}</b>{me && <>{' '}<small>(나)</small></>}<small>{`${s.team} · 주전 평균 OVR ${average(s)}`}</small></div><span className="ol-rd">{s.ready ? '준비 완료' : '대기 중'}</span></div>
    <div className="pk-grid ol-cards">{s.cards.map((c: Game, i: number) => <Card key={i} c={c} className="xs" />)}</div></div>;
}

function Lobby({ ol }: { ol: Game }) {
  const { UI } = useGame(), R = ol.room, host: boolean = ol.host(), mine = R.seats[ol.slot], both = [1, 2].every(i => R.seats[i] && R.seats[i].ready);
  const copy = () => { try { navigator.clipboard.writeText(ol.code); UI.toast('방 코드를 복사했습니다'); } catch { UI.toast('코드: ' + ol.code); } };
  const rule = ([k, d]: [string, Game]) => { const now = R.rules[k], name = (d.opts.find((o: Game) => o[0] === now) || [0, '-'])[1];
    return <label key={k} className="ol-rule"><span>{d.label}</span>{host ? <select data-rule={k} key={String(now)} defaultValue={String(now)} onChange={e => { const o = d.opts.find((x: Game) => String(x[0]) === e.target.value); if (o) ol.send({ t: 'rules', rules: { [k]: o[0] } }); }}>{d.opts.map(([v, t]: Game) => <option key={String(v)} value={String(v)}>{t}</option>)}</select> : <b>{name}</b>}</label>; };
  return <>
    <div className="card ol-top"><div><small>방 코드</small><b className="ol-code">{ol.code}</b></div><button className="btn-ghost" data-o="copy" onClick={copy}>코드 복사</button><div className="ol-sp" /><button className="btn-ghost" data-o="leave" onClick={() => ol.close()}>나가기</button></div>
    <div className="ol-seats"><Seat ol={ol} n={1} /><b className="ol-vs">VS</b><Seat ol={ol} n={2} /></div>
    <div className="ol-cols">
      <div className="card"><div className="card-head"><h3>룰 <small>{host ? '방장이 정합니다 — 바꾸면 둘 다 준비를 다시 합니다' : '방장이 정합니다'}</small></h3></div><div className="ol-rules">{Object.entries<Game>(ol.RULES).map(rule)}</div>
        <p className="pk-note">진영: 1세트는 1P가 블루, 다음 세트부터는 앞 세트에서 진 쪽이 블루입니다.</p>
        <div className="ol-act"><button className={mine && mine.ready ? 'btn-ghost' : 'btn-primary'} data-o="ready" onClick={() => ol.send({ t: 'ready', v: !(mine && mine.ready) })}>{mine && mine.ready ? '준비 취소' : '준비'}</button>{host && <button className="btn-primary" data-o="start" disabled={!both} onClick={() => ol.send({ t: 'start' })}>시작</button>}</div></div>
      <div className="card ol-chat"><div className="card-head"><h3>채팅</h3></div><ChatLog ol={ol} /><ChatInput ol={ol} className="ol-say" /></div>
    </div></>;
}

export function OnlinePage({ ol }: { ol: Game }) {
  const redraw = useRedraw(); useLayoutEffect(() => { ol.paint = redraw; }, []);
  const R = ol.room;
  return <div className="cr-page ol-page">{!ol.code ? <Entry ol={ol} /> : !R ? <div className="card ol-wait"><h2>{'방 ' + ol.code}</h2><p>{ol.ws ? '연결하는 중…' : '연결이 끊겼습니다. 다시 연결하는 중…'}</p><button className="btn-ghost" data-o="leave" onClick={() => ol.close()}>나가기</button></div>
    : R.phase !== 'lobby' ? <div className="card ol-wait"><h2>대련 진행 중</h2></div> : <Lobby ol={ol} />}</div>;
}

// ---------- 무대 ----------
function VersusSide({ ol, n }: { ol: Game; n: 1 | 2 }) {
  const s = ol.room.seats[n]; if (!s) return null;
  return <div className={'ols-team ' + (n === 1 ? 'b' : 'r')}><small>{n === 1 ? '1P · BLUE' : '2P · RED'}</small><h2>{s.name}</h2><p>{`${s.team} · 평균 OVR `}<b>{average(s)}</b></p><div className="ols-cards">{s.cards.map((c: Game, i: number) => <div key={i} style={delay(i, 90)}><Card c={c} className="xs" /></div>)}</div></div>;
}
function MetaLeft({ ol }: { ol: Game }) { const redraw = useRedraw(); useEffect(() => { const t = setInterval(redraw, 200); return () => clearInterval(t); }, []); return <b className="ols-left">{ol._left ?? 12}</b>; }
/** 메타 확인: 방장이 보낸 포지션별 상위 챔피언 */
function MetaBody({ ol }: { ol: Game }) {
  const { G } = useGame(), name = useChampName(), M = ol.meta;
  return <div className="ols-meta"><div className="ols-mh"><div><small>PRE-GAME</small><h2>메타를 확인하세요</h2></div><div className="ols-cd"><MetaLeft ol={ol} /><small>초 뒤 밴픽</small></div></div>
    {M ? <div className="ol-mgrid">{G.ROLES.map((r: string) => <div key={r} className="ols-role"><h4><RoleIcon role={r} />{' ' + G.ROLE_KO[r]}</h4>{(M[r] || []).map(([c, t]: [string, string], i: number) => <div key={c} className={'ol-mc t-' + t} style={delay(i, 50)}><ChampIcon id={c} plain /><span>{name(c)}</span><b>{t}</b></div>)}</div>)}</div> : <p className="ols-wait">방장 화면에서 메타를 받는 중…</p>}</div>;
}
function ReadyBody({ ol }: { ol: Game }) {
  const { Champions, G, Player } = useGame(), S = ol.M.S;
  const side = (k: 'B' | 'R') => <div className={'od-sum ' + (k === 'B' ? 'b' : 'r')}><h4>{ol.seatName(k) + ' '}<small>{k === 'B' ? 'BLUE' : 'RED'}</small></h4><div>{[...S.picks[k]].sort((a, b) => G.ROLES.indexOf(a.role) - G.ROLES.indexOf(b.role)).map(x => { const ch = Champions.byId[x.c] || {}, p = Player.find(x.pid); return <span key={x.c}><img src={ch.icon} alt="" /><b>{ch.name || x.c}</b><small>{p ? p.p.name : ''}</small></span>; })}</div></div>;
  return <div className="ols-title od-ready"><small>{'SET ' + ol.M.set}</small><h1>밴픽 완료</h1>{side('B')}{side('R')}<p className="ols-wait">곧 경기가 시작됩니다…</p></div>;
}
/** 세트 결과: 중계 화면의 끝 창(.lv-over) 자리에 들어간다 */
export function SetResult({ ol }: { ol: Game }) {
  const M = ol.M, game = M.series.games.find((x: Game) => x.game === M.set), won = game && game.result ? +String(game.result.win).slice(3) : 0, sc = ol.score(), fin = ol.over(), me = ol.slot, name = (n: number) => (ol.room.seats[n] || {}).name || n + 'P';
  return <div className={'od-res ' + (won === me ? 'win' : 'lose')}><small>{`SET ${M.set}${fin ? ' · 대련 종료' : ''}`}</small><b>{fin ? (fin === me ? '대련 승리' : '대련 패배') : won === me ? 'VICTORY' : 'DEFEAT'}</b>
    <div className="od-sc"><span>{name(1)}</span><em>{`${sc[1]} : ${sc[2]}`}</em><span>{name(2)}</span></div>
    {M.diff && <p className="od-diff">두 화면의 경기 계산이 달라 방장 화면 결과로 기록했습니다.</p>}
    {fin ? <BackToLobby ol={ol} /> : <><button className="btn-primary" data-o="nx" disabled={!!M.nx[me]} onClick={() => ol.send({ t: 'relay', kind: 'nx', data: { set: M.set } })}>{M.nx[me] ? '상대를 기다리는 중…' : '다음 세트'}</button>
      <small className="od-nx">{[1, 2].map(n => <Fragment key={n}>{(n === 2 ? ' · ' : '') + name(n) + ' '}{M.nx[n] ? <b className="ok">준비 ✓</b> : n === me || (M.seen || {})[n] ? '결과 보는 중' : <b className="wt">아직 경기 보는 중…</b>}</Fragment>)}</small></>}</div>;
}
const BackToLobby = ({ ol }: { ol: Game }) => ol.host() ? <button className="btn-primary" data-o="lobby" onClick={() => ol.send({ t: 'phase', v: 'lobby' })}>대기실로</button> : <p className="ols-wait">방장이 대기실로 돌아가면 함께 돌아갑니다.</p>;

/** 무대 가운데 칸에 React로 그리는 단계. 나머지(draft · tac · live · res)는 칸을 비워 두고 Online이 채운다 */
function Scene({ ol, sub }: { ol: Game; sub: string }) {
  if (sub === 'vs') return <div className="ols-vs"><VersusSide ol={ol} n={1} /><div className="ols-vsm"><b>VS</b><small>SET 1</small></div><VersusSide ol={ol} n={2} /></div>;
  if (sub === 'title') return <div className="ols-title"><small>PRE-GAME</small><h1>메타를 확인하세요</h1><p>방장 패치 기준 · 포지션별 상위 챔피언</p></div>;
  if (sub === 'meta') return <MetaBody ol={ol} />;
  if (sub === 'ready') return <ReadyBody ol={ol} />;
  if (sub === 'draft' && !ol.M) return <div className="ols-title"><small>BAN / PICK</small><h1>밴픽 준비 중…</h1></div>;
  return null;
}

/** 밴픽판(d2): 커리어의 칸 · 밴 줄 · 정보 카드 · 챔피언 목록을 같이 쓰고, 코치 노트 자리에 채팅. 확정은 두 화면이 같이 두도록 서버로 보낸다 */
const SORTS: [string, string][] = [['meta', '메타 등급'], ['us', '내 숙련도'], ['opp', '상대 숙련도'], ['name', '이름']];
const seat = (t: Game) => +t.id.slice(3), logo = (t: Game) => ({ ...t, id: undefined });
export function OnlineDraft({ ol, S }: { ol: Game; S: Game }) {
  const { Draft, G } = useGame(), M = ol.M, step = Draft.ORDER[Math.min(S.step, Draft.ORDER.length - 1)], k: Side = step[0], mine: boolean = ol.myTurn(), us = S.us, sc = ol.score(), limit = +ol.room.rules.timer || 0;
  const many = M.series.bo > 1, fearless = (S.fearless || []).length, B = Draft.side(S, 'B'), R = Draft.side(S, 'R'), redraw = () => ol.draftDraw();
  const score = (t: Game) => many && <span className="d2-sc">{sc[seat(t)] || 0}</span>;
  const side = (s: Side) => (
    <section className={'d2-team ' + s.toLowerCase()}><h4><span>{s === 'B' ? `${ol.seatName('B')} · 블루` : `레드 · ${ol.seatName('R')}`}</span></h4>{[0, 1, 2, 3, 4].map(i => <PickSlot key={i} S={S} k={s} i={i} />)}
      <p className="d2-hint">{s === us ? '포지션은 고른 챔피언에 맞춰 자동으로 배치됩니다.' : '상대 픽은 순서대로 놓입니다.'}</p></section>);
  const pick = (e: MouseEvent) => { const c = (e.target as Element).closest<HTMLElement>('[data-c]'); return c && !c.classList.contains('off') ? c.dataset.c : null; };
  return (
    <div className="d2 od2">
      <header className="d2-top">
        <div className="d2-tm"><TeamLogo team={logo(B)} size="lg" /><b>{ol.seatName('B')}</b><small>{'블루' + (us === 'B' ? ' · 나' : '')}</small>{score(B)}</div>
        <div className="d2-mid">
          <div className="d2-ev">{`SET ${M.set}${many ? ` · ${M.series.bo}판 ${ol.need()}선승` : ' · 단판'}${fearless ? ' · 피어리스' : ''}`}</div>
          <div className="d2-ph"><span>{Draft.PHASE(S.step)}</span><b className={cx(k.toLowerCase(), mine && 'od-me')}>{`${mine ? '▶ 내 차례' : ol.seatName(k) + ' 차례 · 기다리는 중'} · ${step[1] === 'ban' ? '밴' : '픽'}`}</b><LiveText className={cx('dr-timer od-time', mine && 'on')} text={limit || '∞'} /></div>
          <div className="d2-steps">{Draft.ORDER.map(([s, kind]: [string, string], i: number) => <i key={i} className={cx(i < S.step ? s.toLowerCase() : i === S.step && 'now', kind)} />)}</div>
        </div>
        <div className="d2-tm r">{score(R)}<small>{(us === 'R' ? '나 · ' : '') + '레드'}</small><b>{ol.seatName('R')}</b><TeamLogo team={logo(R)} size="lg" /></div>
      </header>
      <div className="d2-bans"><div className="d2-bside"><BanRow S={S} k="B" /></div><div className="d2-lock">{fearless > 0 && <><b>{fearless}</b>피어리스로 잠김</>}</div><div className="d2-bside r"><BanRow S={S} k="R" /></div></div>
      <main className="d2-main">
        {side('B')}
        <section className="d2-pool">
          <div className="d2-bar">
            <div className="d2-tabs">{['ALL', ...G.ROLES].map((r: string) => <button key={r} className={cx(Draft.roleF === r && 'on')} data-r={r} onClick={() => { Draft.roleF = r; redraw(); }}>{r === 'ALL' ? '전체' : <><RoleIcon role={r} />{G.ROLE_KO[r]}</>}</button>)}</div>
            <input className="d2-q" type="search" placeholder="챔피언 검색" value={Draft.q} autoComplete="off" onChange={e => { Draft.q = e.target.value; redraw(); }} />
            <select className="d2-sort" value={Draft.sort} onChange={e => { Draft.sort = e.target.value; redraw(); }}>{SORTS.map(([v, l]) => <option key={v} value={v}>{'정렬: ' + l}</option>)}</select>
          </div>
          <div className="d2-legend"><span><i className="d2-t S">S</i> 메타 등급 (방장 패치)</span><span><i className="d2-s">SIG</i> 내 시그니처</span><span><i className="d2-o" /> 상대가 잘함</span><span>두 번 누르면 바로 확정</span></div>
          {/* 상대 차례에도 눌러서 정보를 볼 수 있다. 확정은 내 차례에만 */}
          <div className="d2-grid" onClick={e => { const c = pick(e); if (c) ol.choose(c); }} onDoubleClick={e => { const c = pick(e); if (c && ol.myTurn()) { Draft.sel = c; ol.lockSel(); } }}><ChampGrid key={[M.set, S.step, Draft.roleF, Draft.sort, Draft.q].join('|')} S={S} /></div>
          <PickCard S={S} onLock={() => ol.lockSel()} />
        </section>
        {side('R')}
        <aside className="d2-coach od-chat"><DraftChat ol={ol} /></aside>
      </main>
    </div>
  );
}
/** 세트 시작 전환 화면 */
export function OnlineIntro({ ol, S }: { ol: Game; S: Game }) {
  const { Draft } = useGame(), M = ol.M, B = Draft.side(S, 'B'), R = Draft.side(S, 'R'), sc = ol.score();
  return (
    <div className="d2-intro"><div className="d2-vs">
      <div className="d2-vsd"><TeamLogo team={logo(B)} size="xl" /><b>{ol.seatName('B')}</b><small>{'블루 진영' + (S.us === 'B' ? ' · 나' : '')}</small></div>
      <div className="d2-vsc"><small>{`온라인 대련 · SET ${M.set}`}</small>{M.series.bo > 1 ? <><b>{`${sc[seat(B)] || 0} : ${sc[seat(R)] || 0}`}</b><em>{`${M.series.bo}판 ${ol.need()}선승`}</em></> : <><b>VS</b><em>단판</em></>}</div>
      <div className="d2-vsd r"><TeamLogo team={logo(R)} size="xl" /><b>{ol.seatName('R')}</b><small>{'레드 진영' + (S.us === 'R' ? ' · 나' : '')}</small></div>
    </div><div className="d2-lt">밴픽 준비 중…</div><div className="d2-lbar"><i /></div></div>
  );
}

/** bodyKey: 단계 · 세트가 바뀌면 가운데 칸을 새로 만든다 */
export function OnlineStage({ ol, sub, bodyKey }: { ol: Game; sub: string; bodyKey: string }) {
  const R = ol.room, name = (n: number) => R.seats[n] ? R.seats[n].name : '-', sc = ol.M ? ol.score() : { 1: 0, 2: 0 }, msg = useRef<HTMLInputElement>(null);
  const sets = (ol.RULES.sets.opts.find((o: Game) => o[0] === R.rules.sets) || [0, ''])[1];
  return <><div className="ols-top"><b className="ols-brand">LM 27<span>RANKED DUEL</span></b>
    <div className="ols-score"><span className="b">{name(1)}</span><b>{`${sc[1]} : ${sc[2]}`}</b><span className="r">{name(2)}</span></div>
    <div className="ols-info">{ol.M && `SET ${ol.M.set} · ${sets}${R.rules.fearless ? ' · 피어리스' : ''}`}</div><button className="ols-x" data-o="forfeit" onClick={() => { if (confirm('대련에서 나갈까요? 진행 중인 대련은 끝나고 방에서 나갑니다.')) ol.close(); }}>나가기</button></div>
    <div className="ols-body" key={bodyKey}><Scene ol={ol} sub={sub} /></div>
    <div className={cx('ols-chat', ol.chatOpen && 'open')}><button className="ols-ct" data-o="chat" onClick={() => { ol.toggleChat(); if (ol.chatOpen) msg.current!.focus(); }}>채팅 <b className="ols-unread" hidden={!ol.unread}>{ol.unread}</b></button>
      <div className="ols-cb"><ChatLog ol={ol} /><ChatInput ol={ol} className="ol-say" input={msg} /></div></div></>;
}
