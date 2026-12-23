// 판타지 › 이벤트 › 2026 한 해를 돌아보며: 퍼즐판 · 퀘스트 · 조각 받기 · 우승 이야기. 퀘스트 · 보상 · 저장 · 조각 모양 계산은 game/fantasy/puzzle.ts
import { useEffect, useId, useRef } from 'react';
import { PZ_SUM, type PuzzleBoard, type PuzzlePrize, type PuzzlePull, type PuzzleQuest } from '../../../../game/fantasy/puzzle';
import { useGame, type Game } from '../../game';
import { Coins, cx } from '../../common';
import { EventHead, EventTabs, Missions, mmdd, useTick } from './FantasyEvents';
import { PackArt, TierOdds } from './FantasyCard';
import { Confetti } from './FantasyPlay';

const FIT = 'xMidYMid slice';
const PieceIcon = () => <svg viewBox="0 0 64 64" className="pz-ic"><path d="M10 14h14a6 6 0 1 1 10 0h14v14a6 6 0 1 0 0 10v14H34a6 6 0 1 1-10 0H10V38a6 6 0 1 0 0-10z" /></svg>;
const PuzzlePack = ({ n, className }: { n: number; className?: string }) => <div className={cx('pk-box k-puz', className)}><span className="pk-tag">CHAMPIONS 2026</span><span className="pk-n">{n + '조각'}</span><div className="pk-em"><PieceIcon /></div><div className="pk-bn">퍼즐 조각<small>{`조각 ${n}개`}</small></div></div>;

/** 조각 하나: 그 조각 모양 그대로 잘라서 보여 준다 */
function Piece({ k, className }: { k: string; className?: string }) {
  const [b, n] = k.split('-').map(Number) as [number, number], { B, W, Hh, cw, ch, m, piece } = useGame().FzEvent.puzGeo(b - 1), r = Math.floor((n - 1) / B.cols), c = (n - 1) % B.cols, pad = m * .25;
  const w = cw + pad * 2, h = ch + pad * 2, id = `pzp${b}${n}${useId().replace(/[^a-z0-9]/gi, '')}`, d = piece(r, c);
  return <svg className={cx('pz-thumb', className)} viewBox={`${c * cw - pad} ${r * ch - pad} ${w} ${h}`} style={{ aspectRatio: `${w} / ${h}` }}><defs><clipPath id={id}><path d={d} /></clipPath></defs><image href={B.img} width={W} height={Hh} preserveAspectRatio={FIT} clipPath={`url(#${id})`} /><path d={d} className="pz-ln" /></svg>;
}

/** 퍼즐판: 뒤에 완성 그림을 흐리게 깔고, 가진 조각은 직소 모양으로 잘라 끼운다. onHole: 빈 칸을 고르는 중 · onOpen: 완성한 판을 누르면 · hide: 아직 안 끼운 것으로 볼 조각 · fly: 지금 날아와 끼워지는 조각 */
function Board({ bi, onHole, onOpen, hide, fly }: { bi: number; onHole?: (k: string) => void; onOpen?: () => void; hide?: string[]; fly?: string }) {
  const { FzEvent } = useGame(), H = FzEvent.puzP().have, uid = useId().replace(/[^a-z0-9]/gi, ''), { B, W, Hh, cw, ch, piece } = FzEvent.puzGeo(bi), at = (i: number): [number, number] => [(i % B.cols + .5) * cw, (Math.floor(i / B.cols) + .5) * ch];
  const cells: Game[] = FzEvent.puzKeys(bi).map((k: string, i: number) => ({ i, k, d: piece(Math.floor(i / B.cols), i % B.cols), on: H[k] && !hide?.includes(k) })).sort((a: Game, b: Game) => +(a.k === fly) - +(b.k === fly));   // 날아오는 조각은 맨 위에
  return <svg className={cx('pz-grid pz-svg', onOpen && 'done', B.special && 'sp')} viewBox={`0 0 ${W} ${Hh}`} style={{ width: fly ? '100%' : `min(100%, ${Math.round(300 * W / Hh)}px)` }} onClick={onOpen} role={onOpen && 'button'} aria-label={onOpen && `${B.name} 우승 이야기 보기`}><defs>{cells.filter(c => c.on).map(c => <clipPath key={c.k} id={`pz${uid}-${c.i}`}><path d={c.d} /></clipPath>)}</defs>
    {!B.special && <image href={B.img} width={W} height={Hh} preserveAspectRatio={FIT} className="pz-ghost" />}{cells.map(({ i, k, d, on }) => { const [x, y] = at(i);
      return on ? <g key={k} className={cx('pz-pc', k === fly && 'fly')} data-k={k} style={{ transformOrigin: `${x}px ${y}px`, '--dx': `${W / 2 - x}px`, '--dy': `${Hh + ch * .7 - y}px` } as React.CSSProperties}><image href={B.img} width={W} height={Hh} preserveAspectRatio={FIT} clipPath={`url(#pz${uid}-${i})`} /><path d={d} className="pz-ln" />{k === fly && <path d={d} className="pz-snap" />}</g>
        : <g key={k} className="pz-hole" data-k={k} onClick={onHole && (() => onHole(k))}><path d={d} /></g>; })}</svg>;
}

/** 완성 보상 줄. bi: 판 번호 · 마지막 판(월즈)은 'sp' */
function Reward({ ev, bi, pack, n, full, redraw }: { ev: Game; bi: number | 'sp'; pack: string; n: number; full: boolean; redraw: () => void }) {
  const pk = useGame().Packs.mk(pack), got = !!ev.puzP().rew[bi], left = got ? ev.puzGiftN(pack) : 0, busy = useRef(false);
  const claim = () => { if (busy.current) return; busy.current = true; ev.puzClaim(bi, () => { busy.current = false; redraw(); }); };
  return <div className={cx('pz-rw', got && 'got')}><span className="pz-rwl">{'완성 보상' + (got ? ' · 받음 ✓' : '')}</span>{full && !got ? <button className="btn-primary sm pz-rwo" data-pzclaim={bi} onClick={claim}>획득</button> : left > 0 && <button className="btn-primary sm pz-rwo" data-pzgift={pack} onClick={() => ev.puzOpenGift(pack, redraw)}>획득</button>}
    {pk && <span className="pz-rwi pz-rwp" data-pzinfo={`${pack}:${n}`} title="눌러서 팩 정보 · 확률 보기" onClick={() => ev.puzPackInfo(pack, n)}><span className="pz-mini"><PackArt pk={pk} /></span><b>{`${ev.pkLabel(pk)} ×${n}`}</b></span>}
    {bi !== 'sp' && <span className="pz-rwi" title="월즈 퍼즐 조각"><Piece k={`${ev.puzSpI() + 1}-${bi + 2}`} className="blk" /><b>월즈 조각 ×1</b></span>}</div>;
}
const StoryButton = ({ ev, bi }: { ev: Game; bi: number }) => <button className="btn-ghost sm pz-fillb" data-pzstory={bi} onClick={() => ev.puzStory(bi)}>📖 우승 이야기 보기</button>;

function RegularBoard({ ev, B, bi, redraw }: { ev: Game; B: PuzzleBoard; bi: number; redraw: () => void }) {
  const have = ev.puzP().have, keys: string[] = ev.puzKeys(bi), need: number = ev.DUP_FILL, got = keys.filter(k => have[k]).length, full = got === keys.length, d: number = ev.puzDup(have, bi), can = d >= need && !full, pick = ev._pzPick === bi && can, [pack, n] = ev.PUZ_RW[bi];
  const choose = (v: number | null) => { ev._pzPick = v; redraw(); };
  return <div className={cx('card pz-board', pick && 'picking')} data-bi={bi}><div className="pz-bh"><b>{B.name}</b><small>{`${got}/${keys.length}${full ? ' · 완성!' : ''}`}</small></div><Board bi={bi} onHole={pick ? k => ev.puzFillAt(bi, k, redraw) : undefined} onOpen={full ? () => ev.puzStory(bi) : undefined} />
    <div className="pz-bar">{!full && <><div className="pz-bt"><span>중복 조각</span><b>{`${Math.min(d, need)}/${need}`}{d > need && <small>{` (보유 ${d})`}</small>}</b></div><i><u style={{ width: Math.min(100, d / need * 100) + '%' }} /></i></>}
      <Reward ev={ev} bi={bi} pack={pack} n={n} full={full} redraw={redraw} />
      {full ? <StoryButton ev={ev} bi={bi} /> : pick ? <p className="pz-bn on">채울 빈 칸을 눌러 주세요 <button className="btn-ghost sm" data-pzc="" onClick={() => choose(null)}>취소</button></p> : can ? <button className="btn-primary sm pz-fillb" data-pzf={bi} onClick={() => choose(bi)}>{`중복 ${need}개로 원하는 칸 채우기`}</button> : <p className="pz-bn">{`중복 ${need}개를 모으면 원하는 칸을 골라 채울 수 있어요`}</p>}</div></div>;
}

function SpecialBoard({ ev, B, bi, redraw }: { ev: Game; B: PuzzleBoard; bi: number; redraw: () => void }) {
  const have = ev.puzP().have, keys: string[] = ev.puzKeys(bi), got = keys.filter(k => have[k]).length, full = got === keys.length, { pack, n } = ev.PUZ_SP;
  return <div className="card pz-board pz-spb"><div className="pz-bh"><b>{'✦ ' + B.name}</b><small>{`${got}/${keys.length}${full ? ' · 완성!' : ''}`}</small></div><div className="pz-spw"><Board bi={bi} onOpen={full ? () => ev.puzStory(bi) : undefined} />
    <ul className="pz-src">{['이벤트 퀘스트 모두 완료', ...ev.puzReg().map((r: PuzzleBoard) => `${r.name} 완성 보상`)].map((t: string, i: number) => <li key={t} className={have[keys[i]!] ? 'on' : ''}><span>{t}</span><em>{have[keys[i]!] ? '획득 ✓' : '미획득'}</em></li>)}</ul></div>
    <Reward ev={ev} bi="sp" pack={pack} n={n} full={full} redraw={redraw} />
    {full ? <StoryButton ev={ev} bi={bi} /> : <p className="pz-bn">위의 네 가지를 하나씩 해낼 때마다 조각 1개와 <b>2022 월즈 우승 팩</b>을 받아요. 무작위로는 나오지 않아요.</p>}</div>;
}

/** 받은 기록 (조각별 받은 횟수) */
function Pulled({ ev, boards }: { ev: Game; boards: PuzzleBoard[] }) {
  const pulled: Record<string, number> = ev.puzP().pulled || {}, sum = (L: string[]) => L.reduce((a, k) => a + (pulled[k] || 0), 0), keys: string[][] = boards.map((_, bi) => ev.puzKeys(bi)), total = sum(keys.flat());
  return <div className="card pz-dup"><div className="card-head"><h3>받은 조각 <small>{`총 ${total}개`}</small></h3></div>{total ? boards.map((B, bi) => <div key={bi} className="pz-pl"><h4>{B.name + ' '}<small>{sum(keys[bi]!) + '개'}</small></h4><div className="pz-dups">{keys[bi]!.map(k => <span key={k} className={cx('pz-dchip', !pulled[k] && 'none')}><Piece k={k} /><b>{`×${pulled[k] || 0}`}</b></span>)}</div></div>) : <p className="pk-note">아직 받은 조각이 없어요.</p>}</div>;
}

/** 이벤트 기간: 시작 전 · 진행 중 · 끝남 */
function Period({ ev }: { ev: Game }) {
  useTick(); const E = ev.PUZ_EV, t: string = ev.rday();
  if (t < E.from) return <span>{`${mmdd(E.from)} 오전 10시 시작 · `}<b data-cd3="">{ev.left(ev.openAt(E.from) - Date.now())}</b> 남음</span>;
  const end: number = ev.openAt(E.until) + 864e5;
  return t > E.until ? <span>끝난 이벤트예요</span> : <span>{`~ ${mmdd(new Date(end).toISOString().slice(0, 10))} 오전 10시 · `}<b data-cd3="">{ev.left(end - Date.now())}</b> 남음</span>;
}

export function PuzzlePage({ ev, redraw }: { ev: Game; redraw: () => void }) {
  const { Fantasy } = useGame(), fz: boolean = Fantasy.on();
  useEffect(() => { if (fz) ev.puzSync(redraw); }, []);
  if (!fz) return <><EventHead title="기간 이벤트" desc="" /><EventTabs ev={ev} now="puzzle" onPick={redraw} /><div className="card"><p className="pk-note">판타지 모드에서 참여할 수 있어요.</p></div></>;
  const E = ev.PUZ_EV, st = ev.st(E.id), sub = ev._pzSub || 'board', boards: PuzzleBoard[] = ev.puzReg(), total: number = ev.puzAll().length, have = ev.puzP().have, got = ev.puzAll().filter((k: string) => have[k]).length;
  const tab = (id: string, name: string, dot?: boolean) => <button data-psub={id} className={sub === id ? 'on' : ''} onClick={() => { ev._pzSub = id; redraw(); }}>{name}{dot && <i className="fe-ndot" />}</button>;
  const reward = (m: PuzzleQuest) => <span className="fe-rw pz-qrw"><PieceIcon />{m.sp ? '월즈 조각' : m.b != null ? `${boards[m.b]!.name} 확정` : `조각 ${m.pc}개`}</span>;
  const list = (kind: 'daily' | 'weekly' | 'once', title: string, note: string) => <Missions ev={ev} e={E} st={st} kind={kind} title={title} note={note} data="data-pclaim" onClaim={(i, b) => ev.puzQuest(kind, i, b, redraw)} reward={reward} />;
  return <>
    <EventHead title="기간 이벤트" desc="2026 한 해를 돌아보며 — 퀘스트로 조각을 모아 2026년 우승팀 그림을 완성해요." /><EventTabs ev={ev} now="puzzle" onPick={redraw} />
    <div className="card fe-evhero ev-puz"><div><small>{E.title}</small><h2>🧩 2026 한 해를 돌아보며</h2><p>올해 정상에 오른 팀들의 그림을 조각으로 맞춰 보세요. 조각을 맞출 때마다 무작위 보상을, 판을 완성하면 보상 팩을 받아요. 완성한 그림을 누르면 우승 이야기가 나와요.</p></div>
      <div className="fe-evside"><Period ev={ev} /><b className="fe-tok">{`${got} / ${total}`}</b><small>모은 조각</small></div></div>
    <div className="fe-evsub">{tab('board', '퍼즐판')}{tab('mission', '퀘스트', ev.claimable(E.id))}</div>
    {sub === 'mission' ? <div className="pz-quest">{list('daily', '일일 퀘스트', '매일 오전 10시(한국 시간) 초기화')}{list('weekly', '주간 퀘스트', '매주 월요일 초기화')}{list('once', '이벤트 퀘스트', '이벤트 기간에 한 번 · 그 대회의 없는 조각을 줘요')}</div> : <>
      <div className="card pz-top"><div><h3>조각 모으는 법</h3><p>{`퀘스트를 완료하면 조각 ${total}개 중 하나가 `}<b>같은 확률</b>{`로 나와요. 새 조각을 맞추면 `}<b>코인이나 팩 중 하나</b>{`를 무작위로 받고, 이미 가진 조각이면 중복으로 모이고 `}<Coins text={`🪙 ${ev.DUP_COIN}`} />{`을 받아요. 한 판의 중복이 ${ev.DUP_FILL}개가 되면 원하는 칸을 채울 수 있어요.`}</p></div><button className="btn-ghost sm" data-pzodds="" onClick={() => ev.puzOdds()}>확률</button></div>
      <div className="pz-boards">{boards.map((B, bi) => <RegularBoard key={bi} ev={ev} B={B} bi={bi} redraw={redraw} />)}</div>
      <SpecialBoard ev={ev} B={ev.PUZ.boards[ev.puzSpI()]} bi={ev.puzSpI()} redraw={redraw} />
      <Pulled ev={ev} boards={boards} /></>}</>;
}

// ---------- 창 · 무대 ----------
/** 우승 이야기 */
export function PuzzleStoryView({ b }: { b: PuzzleBoard }) {
  const s = b.story;
  return <div className={cx('pz-story', b.special && 'sp')}><img src={b.img} alt={b.name} /><h2>{s.title}</h2><p className="pz-swhen">{s.when}{s.mvp && <> · {s.mvpOf || '결승 MVP'} <b>{s.mvp}</b></>}</p>
    {s.text.map(t => <p key={t}>{t}</p>)}
    <h4>{s.pathTitle}</h4><ul className="pz-path">{s.path.map(([round, name, score, win], i) => <li key={i} className={win === false ? 'lose' : ''}><span>{round}</span><b>{name}</b><em>{score}</em></li>)}</ul></div>;
}

/** 확률표: 팩 상점 확률표와 같은 창(.pk-ov) · 같은 줄 모양 */
export function PuzzleOdds({ onClose }: { onClose: () => void }) {
  const { FzEvent: ev } = useGame(), boards: PuzzleBoard[] = ev.puzReg(), pct: string = ev.puzPct(), total: number = ev.puzAll().length, each = (bi: number) => (ev.puzKeys(bi).length / total * 100).toFixed(2) + '%';
  return <div className="pk-ovb"><div className="pk-ovh"><div><h3>퍼즐 조각 <small>확률 · 조각 1개당</small></h3>
    <p>{`조각 ${total}개가 모두 같은 확률(${pct})로 나와요. 이미 가진 조각도 다시 나올 수 있어요. 이벤트 퀘스트는 그 대회의 없는 조각 중 하나를 같은 확률로 줘요 (그 판을 완성했으면 다른 판의 없는 조각).`}</p></div><button className="pk-ovx" onClick={onClose}>닫기</button></div>
    <div className="pk-odds">{boards.map((B, bi) => <span key={B.name}>{`${B.name} ${each(bi)}`}</span>)}</div>
    <div className="pk-ovl">{boards.map((B, bi) => <details key={bi} className="pz-ogrp" open={bi === 0}><summary><b>{B.name}</b><span>{`조각 ${ev.puzKeys(bi).length}개 · 합계 ${each(bi)}`}</span></summary>{ev.puzKeys(bi).map((k: string) => <div key={k} className="pk-orow t-star pz-orow"><span className="pz-oth"><Piece k={k} /></span><span>{B.name + ' 조각'}</span><em>{pct}</em></div>)}</details>)}
      {ev.PUZ_PRIZE.map((L: PuzzlePrize[], i: number) => <details key={'p' + i} className="pz-ogrp"><summary><b>{i ? '월즈 조각 보상' : '조각 보상'}</b><span>새 조각을 맞출 때 하나</span></summary>{L.map((r, j) => <div key={j} className="pk-orow t-star pz-orow"><span /><span><Coins text={ev.puzPrizeName(r)} /></span><em>{r.w!.toFixed(2) + '%'}</em></div>)}</details>)}</div></div>;
}

/** 보상 팩 정보: 무슨 팩인지 · 몇 장 · 확률 */
export function PackInfo({ pk, n }: { pk: Game; n: number }) {
  const { FzEvent, G } = useGame();
  return <div className="pz-pinfo"><div className="pz-pia"><PackArt pk={pk} /></div><div>
    <p><b>{FzEvent.pkLabel(pk)}</b>{` ${n}개 — 한 팩에 카드 ${pk.n}장${n > 1 ? ` (총 ${pk.n * n}장)` : ''}`}</p>
    {pk.desc && <p className="pk-note">{pk.desc}</p>}{pk.fixed && pk.role && <p className="pk-note">{`${G.ROLE_KO[pk.role] || pk.role} 포지션 선수만 나와요`}</p>}
    <p className="pk-note">등급별 확률 (1장당)</p><TierOdds pk={pk} /></div></div>;
}

/** 새로 완성한 판 알림. boards: 판 이름 */
export function BoardsDone({ boards }: { boards: string[] }) {
  return <div className="pz-rwbox">{boards.map(b => <p key={b}>🎉 <b>{b + ' 완성!'}</b> 퍼즐판 아래 <b>획득</b>을 눌러 보상을 받고, 그림을 눌러 우승 이야기를 보세요</p>)}</div>;
}

/** 조각 보상 하나: 코인 또는 팩 */
function Prize({ r }: { r: PuzzlePrize }) {
  const { FzEvent, Packs } = useGame();
  return <span className="pz-rwi">{r.p && <span className="pz-mini"><PackArt pk={Packs.mk(r.p)} /></span>}<b><Coins text={FzEvent.puzPrizeName(r)} /></b></span>;
}

/** 새 조각 하나를 판에 끼우는 장면. r: 이 조각의 보상 · rest: 아직 안 끼운 뒤 조각들 · fin: 이 조각으로 판이 완성된다 */
function Place({ k, r, rest, fin }: { k: string; r?: PuzzlePrize; rest: string[]; fin: boolean }) {
  const { FzEvent: ev } = useGame(), b = +k.split('-')[0]!, B: PuzzleBoard = ev.PUZ.boards[b - 1], have = ev.puzP().have, keys: string[] = ev.puzKeys(b - 1), got = keys.filter(x => have[x] && !rest.includes(x)).length, [w, h] = B.ar.split('/').map(Number) as [number, number];
  return <>{fin && B.special && <Confetti />}<div className={cx('pz-place', fin && 'fin', B.special && 'sp')} style={{ width: `min(92vw, 620px, ${Math.round(w / h * 50)}vh)` }}><h3>{B.name} <small>{`${got} / ${keys.length}`}</small></h3>
    <div className="pz-pbox"><Board bi={b - 1} hide={rest} fly={k} /><i className="pz-shine" /></div>
    {r && <div className="pz-prize"><small>조각 보상</small><Prize r={r} /></div>}
    {fin && <div className="pz-fin"><small>{B.special ? '모든 퍼즐 완성' : '퍼즐 완성'}</small><h2>{B.story.title}</h2></div>}</div></>;
}

/** 조각 받기 무대. step: 0 누르기 전 → 1 흔들림 → 2 조각 공개 → 3~ 새 조각 끼우기 · PZ_SUM 정리 (흐름은 game/fantasy/puzzle.ts puzOpen) */
export function PuzzleStage({ step, pulls, coin, done }: { step: number; pulls: PuzzlePull[]; coin: number; done: string[] }) {
  const ev = useGame().FzEvent, n = pulls.length, new_ = pulls.filter(o => o.isNew), fresh = new_.length, i = step - 3, placing = i >= 0 && i < fresh, end = step === PZ_SUM || step === 2 + fresh;
  return <><div key={step} className="pk-scene">{step < 2 ? <><PuzzlePack n={n} className={step ? 'big shake' : 'big idle'} />{step ? <div className="pk-whiteout" /> : <p className="pk-tap">눌러서 여세요</p>}</>
    : placing ? <Place k={new_[i]!.k} r={new_[i]!.r} rest={new_.slice(i + 1).map(o => o.k)} fin={ev.puzFin(new_, i, done)} />
      : <>{step === 2 && <div className="pk-unflash" />}<div className="pk-reveal pz-reveal"><h3>{`퍼즐 조각 ${n}개`}</h3><div className="pz-res">{pulls.map((o, j) => <span key={j} className={cx('pz-rchip', o.isNew && 'new')} style={{ animationDelay: j * .18 + 's' }}><Piece k={o.k} /><em>{o.isNew ? 'NEW' : '중복'}</em>{o.r && step === PZ_SUM && <Prize r={o.r} />}</span>)}</div><p className="pk-note"><Coins text={`새 조각 ${fresh}개 · 중복 ${n - fresh}개${coin && (step === PZ_SUM || !fresh) ? ` — 🪙 +${coin.toLocaleString()}` : ''}`} /></p>{done.length > 0 && step === PZ_SUM && <BoardsDone boards={done} />}</div></>}</div>
    <div className="pk-ctl">{!end && <button className="pk-skip">건너뛰기</button>}<button className="pk-close">{end ? '확인' : '닫기'}</button>{end && (done.length === 1 ? <button className="pz-get">완성 보상 받기</button> : pulls.some(o => o.r?.p) && <button className="pz-open">받은 팩 열기</button>)}</div></>;
}
