// 판타지 › 내 카드 · 컬렉션, 그리고 거기서 뜨는 팝업(일괄 판매 · 최적 팀 · 재료 카드). 계산 · 저장은 game/fantasy/club.ts Fantasy
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useGame, useRedraw, type Game } from '../../game';
import { Coins, cx, RoleIcon, TeamLogo } from '../../common';
import { Sample } from '../career/Awards';
import { Card, LeagueLogo } from './FantasyCard';

const n = (v: number) => v.toLocaleString();

// ---------- 내 카드 ----------
const FOLD = 'lm27.fzFold';   // 접은 묶음 (이 기기에 기억)
const folds = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(FOLD) || '{}'); } catch { return {}; } };
/** 선수 · 코치 · 재료 카드 묶음: 제목 줄을 누르면 접힌다 */
function Pile({ id, kind, title, small, children }: { id: string; kind: 'pl' | 'co' | 'mat'; title: string; small: string; children: ReactNode }) {
  const { Fantasy: fz } = useGame(), [folded, setFolded] = useState(() => !!folds()[id]);
  const toggle = (e: React.MouseEvent) => { if ((e.target as Element).closest('button')) return; setFolded(!folded); try { localStorage.setItem(FOLD, JSON.stringify({ ...folds(), [id]: folded ? 0 : 1 })); } catch { /* 저장 공간이 막힌 브라우저 */ } };
  return <div className={cx('card fz-fold', folded && 'folded')}><div className="card-head" onClick={toggle}><h3>{title + ' '}<small>{small}</small></h3><button className="btn-ghost sm" data-bulk={kind === 'pl' ? '' : kind} onClick={() => fz.bulkSell(kind)}>일괄 판매</button></div><div className="pk-grid fc-grid">{children}</div></div>;
}
/** 누르면 카드 프로필(주전 · 배치 · 판매)이 뜨는 카드 */
function OwnCard({ c, className }: { c: Game; className?: string }) {
  const { Fantasy } = useGame();
  return <div data-uid={c.uid} className={className} onClick={() => { const now = Fantasy.card(c.uid); if (now) Fantasy.show(now); }}><Card c={c.mat ? c : Fantasy.view(c)} className="sm" /></div>;
}
const Slot = ({ c, name, empty }: { c?: Game; name: string; empty: ReactNode }) => <div className="fc-slot">{c ? <OwnCard c={c} /> : <div className="fz-ph">{empty}<small>빈 자리</small></div>}<b>{name}</b></div>;

export function ClubPage({ fz, el }: { fz: Game; el: Element }) {
  const { App, G, Packs } = useGame(), F = fz.F(), team = App.db.teams.find((x: Game) => x.id === F.team), cards: Game[] = F.cards;
  const mine = cards.filter(c => !c.staff && !c.mat).sort((a, b) => fz.cur(b) - fz.cur(a)), staff = cards.filter(c => c.staff).sort((a, b) => b.ovr - a.ovr), mats = cards.filter(c => c.mat).sort((a, b) => b.ovr - a.ovr || b.uid - a.uid);
  const used = (c: Game) => Object.values(F.lineup).includes(c.uid) || F.staff.includes(c.uid) ? 'fc-on' : '', line: Game[] = fz.ROLES.map((r: string) => fz.card(F.lineup[r]));
  const avg: number = fz.avg(line.filter(Boolean).map(c => ({ ovr: fz.cur(c) })));
  return (
    <div className="cr-page fc-page">
      <div className="card fc-head"><TeamLogo team={team} size="fz-tlogo" /><div><h2>{team!.name + ' '}<small>판타지</small></h2><p>{`${F.W}승 ${F.L}패 · 카드 ${mine.length}장 · 스태프 ${staff.length}장 · 주전 평균 OVR `}<b>{avg.toFixed(1)}</b></p></div>
        <div className="pk-coins">{F.admin && <b className="fz-adm">관리자</b>}<Coins text={F.admin ? ' 🪙 ∞ ' : `🪙 ${n(F.coins)} `} /><small><Coins text={F.admin ? '🛡 ∞' : `🛡 ${F.prot || 0}`} /></small></div><a className="btn-primary" href="#fantasy-shop">팩 상점</a></div>
      <div className="card"><div className="card-head"><h3>주전 라인업 <small>카드를 누르면 카드 프로필 · 주전 지정 · 판매</small></h3><button className="btn-primary sm" data-best="" title="선수 · 코치를 기준을 골라 자동으로 구성합니다" onClick={() => fz.bestTeam(el)}>최적 팀 자동 구성</button></div>
        <div className="fc-line">{fz.ROLES.map((r: string, i: number) => <Slot key={r} c={line[i]} name={G.ROLE_KO[r]!} empty={<><RoleIcon role={r} /><span>{G.ROLE_KO[r]}</span></>} />)}<div className="fz-sep" />{[0, 1, 2].map(i => <Slot key={i} c={fz.card(F.staff[i])} name={`코치 ${i + 1}`} empty={<b>COACH</b>} />)}</div></div>
      <Pile id="선수" kind="pl" title="🎮 선수 카드" small={`${mine.length}장`}>{mine.map(c => <OwnCard key={c.uid} c={c} className={used(c)} />)}</Pile>
      <Pile id="코치" kind="co" title="🧑‍🏫 코치 카드" small={`${staff.length}장 · 최대 3명 배치 · 배치한 코치의 육성 능력치가 강화 성공 확률을 올립니다: 지금 ×${fz.coachMul().toFixed(2)}`}>{staff.length ? staff.map(c => <OwnCard key={c.uid} c={c} className={used(c)} />) : <p className="pk-note">스태프 팩에서 코치 카드를 뽑을 수 있습니다.</p>}</Pile>
      <Pile id="재료" kind="mat" title="재료 카드" small={`${mats.length}장 · 강화 전용 (경기 출전 불가) · ${Object.entries<Game>(Packs.MAT).map(([k, [name]]) => `${name} ${mats.filter(c => c.mat === k).length}`).join(' · ')}`}>{mats.length ? mats.map(c => <OwnCard key={c.uid} c={c} />) : <p className="pk-note">팩 상점의 재료 팩 · 경기 승리로 얻습니다. 강화할 때 재료로 쓰세요.</p>}</Pile>
    </div>
  );
}

/** 1군 화면 아래: 배치한 코치 · 후보 카드 */
export function FantasyBench() {
  const { Fantasy } = useGame(), F = Fantasy.F(), on: number[] = Object.values(F.lineup);
  const bench: Game[] = F.cards.filter((c: Game) => !c.staff && !c.mat && !on.includes(c.uid)).sort((a: Game, b: Game) => Fantasy.cur(b) - Fantasy.cur(a)), staff: Game[] = F.staff.map((u: number) => Fantasy.card(u)).filter(Boolean);
  const grid = (list: Game[], none: string) => <div className="pk-grid fc-grid">{list.length ? list.map(c => <OwnCard key={c.uid} c={c} />) : <p className="pk-note">{none}</p>}</div>;
  return (
    <div className="panel fz-bench">
      <div className="panel-title">코칭스태프 <small>{`${staff.length}/3`}</small></div>{grid(staff, '배치된 코치가 없습니다.')}
      <div className="panel-title">후보 카드 <small>{`${bench.length}장 · 누르면 주전 지정 · 강화 · 판매`}</small></div>{grid(bench, '후보 카드가 없습니다.')}
    </div>
  );
}

// ---------- 컬렉션 ----------
const Unknown = ({ label }: { label?: string }) => <div className="pk-card xs fz-unk"><b>?</b>{label && <small>{label}</small>}</div>;

function LeagueShelf({ league, cards, season }: { league: string; cards: Game[]; season: Game }) {
  const { Fantasy } = useGame(), seen = (c: Game): boolean => !!Fantasy.F().seen[season.key(c)], second = cards.filter(c => c.cl);
  const grid = (list: Game[]) => <div className="pk-grid fz-colg">{list.map(c => seen(c) ? <Card key={c.id} c={c} className="xs" /> : <Unknown key={c.id} />)}</div>;
  return <div className="fz-collg"><div className="fz-colh"><LeagueLogo league={league} className="big" /><b>{league}</b><small>{`${cards.filter(seen).length} / ${cards.length}`}</small></div>{second.length ? <><h4 className="fz-colsub">1군</h4>{grid(cards.filter(c => !c.cl))}<h4 className="fz-colsub">2군 · 아카데미</h4>{grid(second)}</> : grid(cards)}</div>;
}

export function CollectionPage({ fz }: { fz: Game }) {
  const { Packs, Vote } = useGame(), redraw = useRedraw(), seasons: Game[] = fz.SEASONS, S = seasons.find(x => x.id === fz._col) || seasons[0], { seen } = fz.F();
  const count = (s: Game): [number, number] => { const L: Game[] = s.cards ? s.cards() : []; return [L.filter(c => seen[s.key(c)]).length, L.length || s.slots || 0]; }, [got, all] = count(S);
  const cards: Game[] = S.soon ? [] : S.cards().slice().sort((a: Game, b: Game) => b.ovr - a.ovr || (a.name < b.name ? -1 : 1));
  const wait = !!S.load && !cards.length;   // 데이터를 탭을 열 때 받는 시즌 (LC22)
  useEffect(() => { if (wait) void S.load().then(redraw); }, [S.id]);
  const groups: string[] = S.group ? [...new Set<string>(cards.slice().sort((a, b) => (a.ap || 0) - (b.ap || 0)).map(c => S.group(c)))] : [];
  const inGroup = (g: string) => cards.filter(c => S.group(c) === g).sort((a, b) => fz.ROLES.indexOf(a.role) - fz.ROLES.indexOf(b.role));   // 라인 순서
  return (
    <div className="cr-page pk-page">
      <div className="card pk-head"><div><h2>컬렉션 <small>판타지</small></h2><p>한 번이라도 뽑은 카드가 시즌별로 채워집니다. 판매하거나 강화 재료로 써도 기록은 남아요. 아직 못 뽑은 카드는 <b>?</b>로 보입니다.</p></div></div>
      <div className="fz-coltabs">{seasons.map(s => <button key={s.id} data-col={s.id} className={s === S ? 'on' : ''} onClick={() => { fz._col = s.id; redraw(); }}><b>{s.name}</b><small>{s.soon ? '공개 예정' : count(s).join(' / ')}</small></button>)}</div>
      <div className="card"><div className="card-head"><h3>{S.name + ' '}<small>{S.desc}</small></h3></div>
        {S.soon ? <><p className="fz-colsoon">공개 예정 — 시즌이 열리면 여기에 카드가 채워집니다.</p>
          {S.id === 'allpro26' && Vote.on() && Vote.open() && <div className="fz-vote"><Sample /><div><b>AP26 선수는 투표로 정합니다</b><p>라인별 1~3명을 골라 주세요. 투표하면 출시 때 AP26 카드 1장을 무작위로 드립니다.</p><button className="btn-primary" data-vote="" onClick={() => Vote.show()}>투표하러 가기</button></div></div>}
          <div className="pk-grid fz-colg">{Array.from({ length: S.slots }, (_, i) => <Unknown key={i} label={['TOP', 'JGL', 'MID', 'BOT', 'SUP'][i % 5]!} />)}</div></>
          : <><div className="fz-colbar"><i style={{ width: (all ? got / all * 100 : 0) + '%' }} /><span>{`${got} / ${all} · ${all ? Math.floor(got / all * 100) : 0}%`}</span></div>
            {wait ? <p className="fz-colsoon">카드를 불러오는 중…</p> : S.group ? groups.map(g => <div key={g} className="fz-collg"><div className="fz-colh"><b>{g}</b><small>{`${inGroup(g).filter(c => seen[S.key(c)]).length} / ${inGroup(g).length}`}</small></div><div className="pk-grid fz-colg">{inGroup(g).map(c => seen[S.key(c)] ? <Card key={c.id} c={c} className="xs" /> : <Unknown key={c.id} label={c.role} />)}</div></div>) : Packs.LGS.map((lg: string) => { const L = cards.filter(c => c.league === lg); return L.length > 0 && <LeagueShelf key={S.id + lg} league={lg} cards={L} season={S} />; })}</>}</div></div>
  );
}

// ---------- 팝업 ----------
export function MatInfo({ c, power }: { c: Game; power: number }) {
  const { G } = useGame();
  return <div className="fz-matinfo"><Card c={c} /><div><p><b>{c.name}</b>{' '}<small>{`${c.league} · ${G.ROLE_KO[c.role] || c.role}`}</small></p>
    <p>강화 재료 전용 카드입니다. 경기에는 나갈 수 없습니다.</p><p>강화 게이지에서 <b>{'OVR ' + power}</b>{` 카드로 칩니다 (기준 OVR ${power} 이상인 강화라면 1장에 34%+).`}</p></div></div>;
}

export interface BulkSale { kind: 'pl' | 'co' | 'mat'; o: Game; off: Set<number>; list: () => Game[] }
/** 일괄 판매: 조건으로 고른 뒤 카드를 눌러 빼거나 넣는다. 고른 것(o · off)은 판매 단추가 읽는다 */
export function BulkSell({ sale: { kind, o, off, list } }: { sale: BulkSale }) {
  const { Fantasy } = useGame(), redraw = useRedraw(), box = useRef<HTMLDivElement>(null), [drag, setDrag] = useState<number | null>(null);
  const L = list(), on = L.filter(c => !off.has(c.uid)), sum: number = on.reduce((a, c) => a + Fantasy.SELL(c), 0), max = drag ?? o.max;
  const set = (k: string, v: number | boolean) => { o[k] = v; off.clear(); setDrag(null); redraw(); }, label = on.length ? `${on.length}장 판매 · 🪙 ${n(sum)}` : '판매';
  useLayoutEffect(() => { const pop = box.current!.closest('.modal')!, b = pop.querySelector<HTMLButtonElement>('.modal-foot .btn-primary')!; pop.classList.add('bk-modal'); b.textContent = label; b.disabled = !on.length; }, [label, on.length]);
  const check = (k: string, text: string) => <label><input type="checkbox" data-k={k} checked={!!o[k]} onChange={e => set(k, e.target.checked)} />{' ' + text}</label>;
  return (
    <div className="bk-sell" ref={box}>{kind !== 'mat' && <div className="bk-f">
      <label className="bk-ovr">OVR <b>{max >= 999 || (drag != null && drag >= 100) ? '전부' : max + ' 이하'}</b><input type="range" min="60" max="100" step="1" defaultValue={Math.min(100, o.max)} data-k="max" onChange={e => setDrag(+e.target.value)}
        ref={i => { if (i) i.onchange = () => set('max', +i.value >= 100 ? 999 : +i.value); }} /></label>
      {check('dup', `중복만 (같은 ${kind === 'co' ? '코치' : '선수'}는 가장 좋은 1장 남김)`)}
      {kind === 'pl' && <>{check('mat', '재료 카드 포함')}{check('lv', '강화한 카드 포함')}{check('icon', 'ICON 포함')}</>}
    </div>}
      <p className="bk-sum">선택 <b>{on.length + '장'}</b> · 받는 코인 <b><Coins text={`🪙 ${n(sum)}`} /></b>{off.size > 0 && <>{' '}<small>{`(${L.length - on.length}장 뺌)`}</small></>}<small> · 주전 · 배치한 코치는 팔지 않습니다 · 카드를 눌러 빼거나 다시 넣기</small></p>
      <div className="pk-grid fc-grid bk-grid">{L.length ? L.map(c => <div key={c.uid} data-u={c.uid} className={off.has(c.uid) ? 'bk-off' : 'fc-sel'} onClick={() => { if (!off.delete(c.uid)) off.add(c.uid); redraw(); }}><Card c={Fantasy.view(c)} className="xs" /><span className="bk-pr"><Coins text={`🪙 ${n(Fantasy.SELL(c))}`} /></span></div>) : <p className="pk-note">조건에 맞는 카드가 없습니다.</p>}</div></div>
  );
}

export interface BestPick { pl: string; co: string }
type Option = [value: string, label: string, desc: string];
/** 최적 팀 자동 구성: 선수 · 코치 기준을 고르면 구성 후 평균 OVR을 보여 준다 */
export function BestTeam({ players, coaches, pick }: { players: Option[]; coaches: Option[] | null; pick: BestPick }) {
  const { Fantasy } = useGame(), redraw = useRedraw(), F = Fantasy.F(), f1 = (x: number) => x ? x.toFixed(1) : '-', ovr = (pl: string, co: string) => Fantasy.bestOvr(Fantasy.bestPick(pl, co));
  const now = Fantasy.bestOvr({ lineup: F.lineup, staff: F.staff }), then = ovr(pick.pl, pick.co);
  const diff = (a: number, b: number) => { const x = b - a; return Math.abs(x) >= .05 && <>{' '}<i className={x > 0 ? 'up' : 'dn'}>{(x > 0 ? '+' : '') + x.toFixed(1)}</i></>; };
  const list = (k: keyof BestPick, name: string, L: Option[], text: (v: string) => string) => L.map(([v, l, d]) => <label key={v} className="bt-opt"><input type="radio" name={name} value={v} checked={v === pick[k]} onChange={() => { pick[k] = v; redraw(); }} /><span><b>{l + ' '}<em className="bt-ovr">{text(v)}</em></b><small>{d}</small></span></label>);
  return (
    <div className="bt-set"><p className="bt-sum">구성 후 — 주전 평균 OVR <b>{f1(then.pl)}</b>{diff(now.pl, then.pl)}{coaches && <> · 코치 평균 OVR <b>{f1(then.co)}</b>{diff(now.co, then.co)}</>}{' '}<small>{`(지금 ${f1(now.pl)}${coaches ? ` · ${f1(now.co)}` : ''})`}</small></p><h4>선수 — 어떤 기준으로 고를까요?</h4><div className="bt-list">{list('pl', 'btp', players, v => `주전 평균 OVR ${f1(ovr(v, 'keep').pl)}`)}</div>
      <h4>코치 — 어떤 특성으로 3명을 고를까요?</h4>{coaches ? <><div className="bt-list bt-co">{list('co', 'btc', coaches, v => `코치 평균 OVR ${f1(ovr('keep', v).co)}`)}</div><p className="pk-note">특성을 고르면 그 특성을 가진 코치를 OVR 높은 순으로 넣고, 3명이 안 되면 남은 자리는 다른 코치 중 OVR 높은 순으로 채워요.</p></> : <p className="pk-note">가진 코치 카드가 없어요.</p>}</div>
  );
}
