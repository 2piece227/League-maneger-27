// 판타지 › 이벤트 › 행운의 퍼즐판: 미션 · 퍼즐판 · 토큰 구매 · 조각 팩 열기. 뽑기 · 보상 · 저장 · 조각 모양 계산은 game/fantasy.ts FzEvent
import { useId, type ReactNode } from 'react';
import { useGame, type Game } from '../game';
import { Coins, cx } from '../common';
import { EventHead, EventTabs, Missions, Until } from './FantasyEvents';
import { PackArt, TierOdds } from './FantasyCard';

const FIT = 'xMidYMid slice', nine = (bi: number) => Array.from({ length: 9 }, (_, i) => `${bi + 1}-${i + 1}`);
/** 퍼즐 토큰: 이벤트 토큰 그림 그대로 파란색 */
const Token = () => <span className="fe-ptk">🎟</span>;
const PackIcon = () => <svg viewBox="0 0 64 64" className="pz-ic"><path d="M10 14h14a6 6 0 1 1 10 0h14v14a6 6 0 1 0 0 10v14H34a6 6 0 1 1-10 0H10V38a6 6 0 1 0 0-10z" /></svg>;
const PuzzlePack = ({ n, className }: { n: number; className?: string }) => <div className={cx('pk-box k-puz', className)}><span className="pk-tag">PUZZLE EVENT</span>{n > 0 && <span className="pk-n">{n + '조각'}</span>}<div className="pk-em"><PackIcon /></div><div className="pk-bn">퍼즐 조각 팩<small>{n ? `조각 ${n}개` : '1개 · 3개 뽑기'}</small></div></div>;

/** 조각 하나: 그 조각 모양 그대로 잘라서 보여 준다 */
function Piece({ k, className }: { k: string; className?: string }) {
  const [b, n] = k.split('-').map(Number) as [number, number], { B, N, W, Hh, cw, ch, m, piece } = useGame().FzEvent.puzGeo(b - 1), r = Math.floor((n - 1) / N), c = (n - 1) % N, pad = m * .25;
  const w = cw + pad * 2, h = ch + pad * 2, id = `pzp${b}${n}${useId().replace(/[^a-z0-9]/gi, '')}`, d = piece(r, c);
  return <svg className={cx('pz-thumb', className)} viewBox={`${c * cw - pad} ${r * ch - pad} ${w} ${h}`} style={{ aspectRatio: `${w} / ${h}` }}><defs><clipPath id={id}><path d={d} /></clipPath></defs><image href={B.img} width={W} height={Hh} preserveAspectRatio={FIT} clipPath={`url(#${id})`} /><path d={d} className="pz-ln" /></svg>;
}

/** 퍼즐판: 뒤에 완성 그림을 흐리게 깔고, 가진 조각은 직소 모양으로 잘라 끼운다. onHole: 빈 칸을 고르는 중일 때 */
function Board({ bi, done, onHole }: { bi: number; done: boolean; onHole?: (k: string) => void }) {
  const { Fantasy, FzEvent } = useGame(), have = Fantasy.F().puzzle.have, { B, N, W, Hh, piece } = FzEvent.puzGeo(bi), cells = Array.from({ length: N * N }, (_, i) => ({ i, k: `${bi + 1}-${i + 1}`, d: piece(Math.floor(i / N), i % N) }));
  return <svg className={cx('pz-grid pz-svg', done && 'done', B.special && 'sp')} viewBox={`0 0 ${W} ${Hh}`} style={{ width: `min(100%, ${Math.round(300 * W / Hh)}px)` }}><defs>{cells.filter(c => have[c.k]).map(c => <clipPath key={c.k} id={`pz${bi}-${c.i}`}><path d={c.d} /></clipPath>)}</defs>
    {!B.special && <image href={B.img} width={W} height={Hh} preserveAspectRatio={FIT} className="pz-ghost" />}{cells.map(({ i, k, d }) => have[k] ? <g key={k} className="pz-pc" data-k={k}><image href={B.img} width={W} height={Hh} preserveAspectRatio={FIT} clipPath={`url(#pz${bi}-${i})`} /><path d={d} className="pz-ln" /></g>
      : <g key={k} className="pz-hole" data-k={k} onClick={onHole && (() => onHole(k))}><path d={d} /></g>)}</svg>;
}

/** 완성 보상 줄. claim: 획득 단추를 누를 때 넘길 값 (판 번호 · 스페셜은 'sp') */
function Reward({ ev, bi, pack, n, got, ready, label, extra, redraw }: { ev: Game; bi: number | 'sp'; pack?: string; n: number; got: boolean; ready: boolean; label: (pk: Game) => string; extra?: ReactNode; redraw: () => void }) {
  const pk = pack && useGame().Packs.mk(pack), left = got && pack ? ev.puzGiftN(pack) : 0;
  return <div className={cx('pz-rw', got && 'got')}><span className="pz-rwl">{'완성 보상' + (got ? ' · 받음 ✓' : '')}</span>{ready ? <button className="btn-primary sm pz-rwo" data-pzclaim={bi} onClick={() => ev.puzClaim(bi, redraw)}>획득</button> : left > 0 && <button className="btn-primary sm pz-rwo" data-pzgift={pack} onClick={() => ev.puzOpenGift(pack, redraw)}>획득</button>}
    {pk && <span className="pz-rwi pz-rwp" data-pzinfo={`${pack}:${n}`} title="눌러서 팩 정보 · 확률 보기" onClick={() => ev.puzPackInfo(pack, n)}><span className="pz-mini"><PackArt pk={pk} /></span><b>{`${label(pk)} ×${n}`}</b></span>}{extra}</div>;
}

function RegularBoard({ ev, B, bi, redraw }: { ev: Game; B: Game; bi: number; redraw: () => void }) {
  const { have, rew } = useGame().Fantasy.F().puzzle, need: number = ev.DUP_FILL, got = nine(bi).filter(k => have[k]).length, d: number = ev.puzDup(have, bi), can = d >= need && got < 9, pick = ev._pzPick === bi && can, [pack, n] = ev.PUZ_RW[bi] || [], taken = !!(rew || {})[bi];
  const choose = (v: number | null) => { ev._pzPick = v; redraw(); };
  return <div className={cx('card pz-board', pick && 'picking')} data-bi={bi}><div className="pz-bh"><b>{B.name}</b><small>{`${got}/9${got === 9 ? ' · 완성!' : ''}`}</small></div><Board bi={bi} done={got === 9} onHole={pick ? k => ev.puzFillAt(bi, k, redraw) : undefined} />
    <div className="pz-bar"><div className="pz-bt"><span>중복 조각</span><b>{`${Math.min(d, need)}/${need}${d > need ? ' ' : ''}`}{d > need && <small>{`(보유 ${d})`}</small>}</b></div><i><u style={{ width: Math.min(100, d / need * 100) + '%' }} /></i>
      <Reward ev={ev} bi={bi} pack={pack} n={n} got={taken} ready={!taken && ev.puzFull(bi)} label={pk => ev.pkLabel(pk)} redraw={redraw} extra={<span className="pz-rwi" title="스페셜 퍼즐 조각 (무엇이 나올지는 비밀)"><Piece k={`4-${bi + 2}`} className="blk" /><b>×1</b></span>} />
      {got === 9 ? <p className="pz-bn">완성한 퍼즐판이에요</p> : pick ? <p className="pz-bn on">채울 빈 칸을 눌러 주세요 <button className="btn-ghost sm" data-pzc="" onClick={() => choose(null)}>취소</button></p> : can ? <button className="btn-primary sm pz-fillb" data-pzf={bi} onClick={() => choose(bi)}>{`중복 ${need}개로 원하는 칸 채우기`}</button> : <p className="pz-bn">{`중복 ${need}개를 모으면 원하는 칸을 골라 채울 수 있어요`}</p>}</div></div>;
}

function SpecialBoard({ ev, B, bi, redraw }: { ev: Game; B: Game; bi: number; redraw: () => void }) {
  const { have, rew } = useGame().Fantasy.F().puzzle, keys = nine(bi).slice(0, 4), got = keys.filter(k => have[k]).length, taken = !!(rew || {}).sp, { pack, n } = ev.PUZ_SP;
  return <div className="card pz-board pz-spb"><div className="pz-bh"><b>{'✦ ' + B.name}</b><small>{`${got}/4${got === 4 ? ' · 완성!' : ''}`}</small></div><div className="pz-spw"><Board bi={bi} done={got === 4} />
    <ul className="pz-src">{['관리자 쿠폰', '퍼즐판 1 완성', '퍼즐판 2 완성', '퍼즐판 3 완성'].map((t, i) => <li key={t} className={have[keys[i]!] ? 'on' : ''}><span>{t}</span><em>{have[keys[i]!] ? '획득 ✓' : '미획득'}</em></li>)}</ul></div>
    <Reward ev={ev} bi="sp" pack={pack} n={n} got={taken} ready={!taken && ev.puzSpFull()} label={pk => pk.name} redraw={redraw} />
    <p className="pz-bn">조각 팩으로는 나오지 않는 스페셜 퍼즐이에요. 조각 하나는 관리자 쿠폰, 나머지 셋은 퍼즐판 1~3을 완성하면 하나씩 확정으로 드려요.</p></div>;
}

/** 뽑은 기록 (조각별 뽑은 횟수) */
function Pulled({ boards }: { boards: Game[] }) {
  const pulled: Record<string, number> = useGame().Fantasy.F().puzzle.pulled || {}, sum = (L: number[]) => L.reduce((a, b) => a + b, 0), total = sum(Object.values(pulled));
  return <div className="card pz-dup"><div className="card-head"><h3>뽑은 조각 <small>{`총 ${total}개 뽑음`}</small></h3></div>{total ? boards.map((B, bi) => <div key={bi} className="pz-pl"><h4>{B.name + ' '}<small>{sum(nine(bi).map(k => pulled[k] || 0)) + '개'}</small></h4><div className="pz-dups">{nine(bi).map(k => <span key={k} className={cx('pz-dchip', !pulled[k] && 'none')}><Piece k={k} /><b>{`×${pulled[k] || 0}`}</b></span>)}</div></div>) : <p className="pk-note">아직 뽑은 조각이 없어요.</p>}</div>;
}

function BuyTokens({ ev, tokens, redraw }: { ev: Game; tokens: number; redraw: () => void }) {
  const F = useGame().Fantasy.F();
  return <div className="card"><div className="card-head"><h3>퍼즐 토큰 추가 구매 <small>코인으로 구매 · 퍼즐 토큰 1개 = 퍼즐 조각 팩 1번</small></h3></div>
    <div className="pz-tbuy pz-tbuy4">{ev.PTK_BUY.map(([n, c]: [number, number]) => <button key={n} className="pz-tb" data-tb={n} disabled={!F.admin && (F.coins || 0) < c} onClick={e => ev.ptkBuy(n, c, e.currentTarget, redraw)}><span className="pz-tbn"><Token /><b>{'×' + n}</b></span><span className="pz-tbc"><Coins text={`🪙 ${c.toLocaleString()}`} /></span></button>)}</div>
    <p className="pk-note pz-tbh"><Coins text="보유 🪙 " /><b>{F.admin ? '∞' : (F.coins || 0).toLocaleString()}</b> · 퍼즐 토큰 <b>{tokens.toLocaleString()}</b><Coins text={` · 이벤트가 끝나면 남은 토큰은 1개당 🪙 ${ev.PUZ_EV.conv}로 바뀌어요`} /></p></div>;
}

export function PuzzlePage({ ev, redraw }: { ev: Game; redraw: () => void }) {
  const { Fantasy } = useGame();
  if (!Fantasy.on()) return <><EventHead title="기간 이벤트" desc="" /><EventTabs ev={ev} now="puzzle" onPick={redraw} /><div className="card"><p className="pk-note">판타지 모드에서 참여할 수 있어요.</p></div></>;
  const E = ev.PUZ_EV, F = Fantasy.F(), st = ev.st('puz'), sub = ev._pzSub || 'board', boards: Game[] = ev.puzReg(), multi: number = ev.PUZ.MULTI;
  const tab = (id: string, name: string, dot?: boolean) => <button data-psub={id} className={sub === id ? 'on' : ''} onClick={() => { ev._pzSub = id; redraw(); }}>{name}{dot && <i className="fe-ndot" />}</button>;
  const list = (kind: 'daily' | 'weekly', title: string, note: string) => <Missions ev={ev} e={E} st={st} kind={kind} title={title} note={note} data="data-pclaim" onClaim={(i, b) => ev.claim(E, kind, i, b, redraw)} reward={m => <span className="fe-rw"><Token />{' ' + m.tok}</span>} />;
  const pull = (n: number) => <button data-pz={n} disabled={!F.admin && st.tok < n} onClick={e => ev.puzDraw(n, e.currentTarget, redraw)}>{`${n}개 뽑기 · `}<Token />{' ' + n}</button>;
  return <>
    <EventHead title="기간 이벤트" desc="행운의 퍼즐판 — 퍼즐 조각을 모아 그림을 완성하고 보상을 받아요." /><EventTabs ev={ev} now="puzzle" onPick={redraw} />
    <div className="card fe-evhero ev-puz"><div><small>LUCKY PUZZLE</small><h2>🧩 행운의 퍼즐판</h2><p>미션으로 퍼즐 토큰을 모아 퍼즐 조각 팩을 열고, 조각을 끼워 그림을 완성하세요! 퍼즐판을 완성할 때마다 보상 팩과 비밀 조각을 드리고, 비밀 조각을 모두 모으면 스페셜 퍼즐판 보상까지.</p></div>
      <div className="fe-evside"><Until ev={ev} e={E} data="data-cd3" /><b className="fe-tok"><Token />{' ' + st.tok.toLocaleString()}</b><small><Coins text={`퍼즐 토큰 · 끝나면 1개당 🪙 ${E.conv}`} /></small></div></div>
    <div className="fe-evsub">{tab('mission', '미션', ev.claimable('puz'))}{tab('board', '퍼즐판')}{tab('buy', '추가 구매')}</div>
    {sub === 'buy' ? <BuyTokens ev={ev} tokens={st.tok} redraw={redraw} /> : sub === 'mission' ? <>{list('daily', '일간 미션', '매일 오전 10시(한국 시간) 초기화')}{list('weekly', '주간 미션', '매주 월요일 오전 10시 초기화')}</> : <>
      <div className="card pz-top"><div><h3>행운의 퍼즐판</h3><p>퍼즐 조각 팩을 열면 퍼즐판 3개의 27조각 중 하나가 <b>같은 확률</b>로 나와요. 새 조각은 퍼즐판 자기 자리에 끼워지고, 이미 가진 조각은 <b>중복</b>{`으로 모여요. 한 퍼즐판의 중복이 ${ev.DUP_FILL}개가 되면 원하는 칸을 골라 채울 수 있어요.`}</p></div></div>
      <div className="pz-packs"><div className="pk-pack pz-pack"><PuzzlePack n={0} />
        <div className="pk-odds pz-eq"><span>{`모든 조각 동일 확률 · 조각당 ${ev.puzPct()}`}</span></div>
        <div className="pk-buy">{pull(1)}{pull(multi)}</div>
        <div className="pk-pf"><span /><button className="pk-ob" data-pzodds="" onClick={() => ev.puzOdds()}>확률</button></div></div></div>
      <div className="pz-boards">{boards.map((B, bi) => <RegularBoard key={bi} ev={ev} B={B} bi={bi} redraw={redraw} />)}</div>
      {ev.PUZ.boards.map((B: Game, bi: number) => B.special && <SpecialBoard key={bi} ev={ev} B={B} bi={bi} redraw={redraw} />)}
      <Pulled boards={boards} />
      <div className="pz-dev"><button className="btn-ghost sm" data-pzreset="" onClick={() => ev.puzReset(redraw)}>퍼즐 초기화 (개발용)</button></div></>}</>;
}

// ---------- 창 · 무대 ----------
/** 확률표: 팩 상점 확률표와 같은 창(.pk-ov) · 같은 줄 모양 */
export function PuzzleOdds({ onClose }: { onClose: () => void }) {
  const { FzEvent: ev } = useGame(), boards: Game[] = ev.puzReg(), pct = ev.puzPct(), each = (100 / boards.length).toFixed(2) + '%';
  return <div className="pk-ovb"><div className="pk-ovh"><div><h3>퍼즐 조각 팩 <small>확률 · 1번 뽑기당</small></h3>
    <p>{`조각 ${ev.puzN()}개 전부 같은 확률(${pct})로 나옵니다. 이미 가진 조각도 다시 나올 수 있고, 3개 뽑기는 1개 뽑기를 3번 한 것과 같아요.`}</p></div><button className="pk-ovx" onClick={onClose}>닫기</button></div>
    <div className="pk-odds">{boards.map(B => <span key={B.name}>{`${B.name} ${each}`}</span>)}</div>
    <div className="pk-ovl">{boards.map((B, bi) => <details key={bi} className="pz-ogrp" open={bi === 0}><summary><b>{B.name}</b><span>{`조각 9개 · 합계 ${each}`}</span></summary>{nine(bi).map(k => <div key={k} className="pk-orow t-star pz-orow"><span className="pz-oth"><Piece k={k} /></span><span>{B.name + ' 조각'}</span><em>{pct}</em></div>)}</details>)}</div></div>;
}

/** 보상 팩 정보: 무슨 팩인지 · 몇 장 · 확률 */
export function PackInfo({ pk, n }: { pk: Game; n: number }) {
  const { FzEvent, G } = useGame();
  return <div className="pz-pinfo"><div className="pz-pia"><PackArt pk={pk} /></div><div>
    <p><b>{FzEvent.pkLabel(pk)}</b>{` ${n}개 — 한 팩에 카드 ${pk.n}장${n > 1 ? ` (총 ${pk.n * n}장)` : ''}`}</p>
    {pk.desc && <p className="pk-note">{pk.desc}</p>}{pk.fixed && pk.role && <p className="pk-note">{`${G.ROLE_KO[pk.role] || pk.role} 포지션 선수만 나와요`}</p>}
    <p className="pk-note">등급별 확률 (1장당)</p><TierOdds pk={pk} /></div></div>;
}

/** 새로 완성한 판 알림. boards: 판 이름 (스페셜 판은 'sp') */
export function BoardsDone({ boards }: { boards: string[] }) {
  return <div className="pz-rwbox">{boards.map(b => <p key={b}>{b === 'sp' ? <>✦ <b>스페셜 퍼즐판 완성!</b> <b>획득</b>을 눌러 보상을 받으세요</> : <>🎉 <b>{b + ' 완성!'}</b> 퍼즐판 아래 <b>획득</b>을 눌러 보상을 받으세요</>}</p>)}</div>;
}

export interface Pull { k: string; isNew?: boolean; reward?: unknown }
/** 조각 팩 열기 무대 (선수 팩과 같은 연출): 0 누르기 전 → 1 흔들림 → 2 결과 */
export function PuzzleStage({ step, n, pulls, coin, done }: { step: number; n: number; pulls: Pull[]; coin: number; done: string[] }) {
  const fresh = pulls.filter(o => o.isNew).length;
  return <><div key={step} className="pk-scene">{step < 2 ? <><PuzzlePack n={n} className={step ? 'big shake' : 'big idle'} />{step ? <div className="pk-whiteout" /> : <p className="pk-tap">팩을 눌러 여세요</p>}</>
    : <><div className="pk-unflash" /><div className="pk-reveal pz-reveal"><h3>{`퍼즐 조각 ${pulls.length}개`}</h3><div className="pz-res">{pulls.map((o, i) => <span key={i} className={cx('pz-rchip', o.isNew && 'new')} style={{ animationDelay: i * .18 + 's' }}><Piece k={o.k} /><em>{o.reward !== undefined ? '완성 보상!' : o.isNew ? 'NEW' : '중복'}</em></span>)}</div><p className="pk-note"><Coins text={`새 조각 ${fresh}개 · 중복 ${pulls.length - fresh}개${coin ? ` — 중복 보상 🪙 +${coin.toLocaleString()}` : ''}`} /></p>{done.length > 0 && <BoardsDone boards={done} />}</div></>}</div>
    <div className="pk-ctl">{step < 2 && <button className="pk-skip">건너뛰기</button>}<button className="pk-close">{step < 2 ? '닫기' : '확인'}</button></div></>;
}
