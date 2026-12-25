// 판타지 › 이벤트: 일일보상 · 쿠폰센터 · 기간 이벤트(미션 · 이벤트 상점) · 교환. 보상 · 구매 · 저장은 game/fantasy/events.ts FzEvent
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useGame, type Game } from '../../game';
import { Coins, cx } from '../../common';
import { Card, PackArt, TierOdds } from './FantasyCard';
import { xmasEvent, xmasLeft, xmasTeaser } from '../../../xmas';

export const EventHead = ({ title, desc }: { title: string; desc: string }) => <><div className="card pk-head"><div><h2>{title + ' '}<small>이벤트</small></h2><p><Coins text={desc} /></p></div></div><XmasSoon /></>;
function XmasSoon() { const t = xmasTeaser(); return t && <div className="card xm-soon"><img src="assets/img/xmas/santa-hat.svg" alt="" /><div><small>COMING SOON</small><b>{t}</b></div></div>; }
export const mmdd = (d: string) => d.slice(5).replace('-', '.');
/** 1초마다 다시 그린다 */
export function useTick(): void { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set(n => n + 1), 1000); return () => clearInterval(t); }, []); }

// ---------- 일일보상 ----------
type Day = 'got' | 'now' | 'miss' | 'soon';
export function DailyPage({ ev, onReset, onClaim }: { ev: Game; onReset: () => void; onClaim: () => void }) {
  useTick();
  const { n, days, bonus } = useGame().Fantasy.F().daily, today: string = ev.rday(), week: string[] = ev.week(), got = week.filter(x => days[x]).length, done = !!days[today], all = bonus[week[0]!];
  const [next] = useState(() => ev.openAt(today) + 864e5), left = ev.left(next - Date.now()), over = Date.now() >= next;
  useEffect(() => { if (over) onReset(); }, [over]);   // 초기화 시각이 지나면 화면을 새로 연다
  const state = (x: string): Day => days[x] ? 'got' : x === today ? 'now' : x < today ? 'miss' : 'soon';
  return <>
    <EventHead title="일일보상" desc={`매일 🪙 ${ev.DAILY} — 실제 시간으로 하루 한 번, 매일 오전 10시(한국 시간)에 초기화돼요. 이번 주 7일을 모두 받으면 🪙 ${ev.WEEK_BONUS} 추가! 달력은 매주 월요일 오전 10시에 새로 시작합니다.`} />
    <div className="card"><div className="card-head"><h3>이번 주 <small>{`${mmdd(week[0]!)} ~ ${mmdd(week[6]!)} · ${got}/7일`}</small></h3></div>
      <div className="fe-days">{week.map((x, i) => { const s = state(x); return <div key={x} className={'fe-day ' + s}><small>{'월화수목금토일'[i]}</small><span className="fe-dt">{+x.slice(8)}</span><b><Coins text={`🪙 ${ev.DAILY}`} /></b><em>{{ got: '받음 ✓', now: '오늘', miss: '놓침', soon: '' }[s]}</em>{s === 'now' ? <span className="fe-cd" data-cd="end" data-d={x}>{left + ' 남음'}</span> : s === 'soon' && <span className="fe-cd soon" data-cd="open" data-d={x}>{`${ev.left(ev.openAt(x) - Date.now())} 후 열림`}</span>}</div>; })}</div>
      <div className={cx('fe-bonus', all && 'got')}><span>주간 개근 보너스</span><b><Coins text={`🪙 ${ev.WEEK_BONUS}`} /></b><i><u style={{ width: got / 7 * 100 + '%' }} /></i><em>{all ? '받음 ✓' : week.some(x => state(x) === 'miss') ? '이번 주는 놓쳤어요' : `${got}/7`}</em></div>
      <div className="fe-act"><button className="btn-primary" data-claim="" disabled={done} onClick={onClaim}>{done ? '오늘 보상을 받았어요 · 내일 오전 10시에 다시 받을 수 있어요' : '오늘 보상 받기'}</button>{done && <p className="fe-next">다음 보상까지 <b data-cd="next">{left}</b></p>}<p className="pk-note">{`지금까지 ${n}일 받음`}</p></div></div></>;
}

// ---------- 쿠폰센터 ----------
/** list: { code 보여 줄 코드(비밀 쿠폰이면 없음), name, desc, used } */
export function CouponPage({ list, onUse }: { list: { code?: string; name: string; desc?: string; used: boolean }[]; onUse: (code: string) => void }) {
  const { UI } = useGame(), [code, setCode] = useState(''), box = useRef<HTMLInputElement>(null);
// 글자를 치는 도중에 값을 바꾸면 휴대폰 키보드에서 코드가 깨진다: 친 그대로 두고 화면에만 대문자로 (맞춰 보기는 Coupon.norm)
  const fill = (c: string) => { setCode(c); box.current!.focus(); box.current!.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  return <>
    <EventHead title="쿠폰센터" desc="받은 쿠폰 코드를 입력하세요. 대소문자 · 띄어쓰기는 상관없고, 쿠폰마다 한 번씩만 받을 수 있어요." />
    <div className="card"><div className="fe-cp"><input id="fe-coupon" ref={box} type="text" maxLength={40} placeholder="쿠폰 코드 입력" autoComplete="off" spellCheck={false} value={code} style={{ textTransform: code ? 'uppercase' : 'none' }} onChange={e => setCode(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') onUse(code); }} /><button className="btn-primary" data-use="" onClick={() => onUse(code)}>사용</button></div></div>
    <h3 className="fe-cps-h">쿠폰 목록 <small>{`${list.length}개 · 사용하기를 누르면 코드가 입력돼요`}</small></h3>{list.length ? <div className="fe-cps">{list.map((c, i) => <div key={i} className={cx('card fe-cpi', c.used && 'used')}><div><b><Coins text={c.name} /></b>{c.code && <small>{c.code}</small>}{c.desc && <p><Coins text={c.desc} /></p>}</div>{c.used ? <em>사용함 ✓</em> : c.code ? <button className="btn-ghost sm" data-fill={c.code} onClick={() => fill(c.code!)}>사용하기</button> : <button className="btn-ghost sm" data-fill="" onClick={() => { fill(''); UI.toast('받은 쿠폰 코드를 위 칸에 입력하고 사용을 누르세요', 3200); }}>코드 입력</button>}</div>)}</div> : <div className="card"><p className="pk-note">지금 받을 수 있는 쿠폰이 없어요.</p></div>}</>;
}

// ---------- 기간 이벤트 ----------
/** 진행 중 이벤트들 + 2026 한 해를 돌아보며 */
export function EventTabs({ ev, now, onPick }: { ev: Game; now: string; onPick: () => void }) {
  const fz: boolean = useGame().Fantasy.on(), tab = (id: string, name: string, key = id) => <button key={id} data-ev={id} className={id === now ? 'on' : ''} onClick={() => { ev._ev = id; onPick(); }}>{name}{fz && (id === 'xmas' ? ev.xmTodo() : ev.claimable(key)) && <i className="fe-ndot" />}</button>;
  return <div className="fe-evtabs">{xmasEvent() && tab('xmas', '크리스마스')}{ev.lives().map((x: Game) => tab(x.id, x.name))}{tab('ap26', 'AP26')}{tab('puzzle', '2026 한 해를 돌아보며', ev.PUZ_EV.id)}</div>;
}
export const Until = ({ ev, e, data }: { ev: Game; e: Game; data: string }) => { useTick(); return <span>{`~ ${mmdd(e.until)} 오전 10시 · `}<b {...{ [data]: '' }}>{ev.left2(e)}</b> 남음</span>; };
/** 미션 묶음. reward: 보상 칸 · onClaim(번호, 단추) */
export function Missions({ ev, e, st, kind, title, note, data, reward, onClaim }: { ev: Game; e: Game; st: Game; kind: 'daily' | 'weekly' | 'once'; title: string; note: string; data: string; reward: (m: Game) => ReactNode; onClaim: (i: number, b: HTMLButtonElement) => void }) {
  return <div className="card"><div className="card-head"><h3>{title + ' '}<small>{note}</small></h3></div><div className="fe-ms">{e[kind].map((m: Game, i: number) => { const s = ev.mState(e, st, kind, i), [a, b] = ev.prog(e, st, kind, i);
    return <div key={i} className={cx('fe-m', s, m.k === 'all' && 'fin')}><div className="fe-mt"><b>{m.lb}</b><i><u style={{ width: (b ? a / b * 100 : 0) + '%' }} /></i><small>{`${a} / ${b}`}</small></div>{reward(m)}<button className={(s === 'ok' ? 'btn-primary' : 'btn-ghost') + ' sm'} {...{ [data]: `${kind}:${i}` }} disabled={s !== 'ok'} onClick={x => onClaim(i, x.currentTarget)}>{s === 'got' ? '받음 ✓' : s === 'ok' ? '받기' : '진행 중'}</button></div>; })}</div></div>;
}

function EventShop({ ev, e, st, redraw }: { ev: Game; e: Game; st: Game; redraw: () => void }) {
  const { Packs } = useGame();
  return <div className="card"><div className="card-head"><h3>이벤트 상점 <small>이벤트 토큰으로 구매 · 팩은 바로 열려요</small></h3><b className="fe-tok sm">{'🎟 ' + st.tok.toLocaleString()}</b></div><div className="fe-shop">{e.shop.map((it: Game) => {
    const pk = it.pack && Packs.mk(it.pack), n = ev.bought(st, it), max = it.once || it.lim, out = n >= max;
    return <div key={it.id} className={cx('fe-it', out && 'out')}>{pk ? <PackArt pk={pk} /> : <div className="pk-box k-mat2"><span className="pk-tag">ITEM</span><div className="pk-em"><b><Coins text="🛡" /></b></div><div className="pk-bn">{it.name}<small>{it.desc || ''}</small></div></div>}
      {pk && <TierOdds pk={pk} />}
      <div className="pk-buy"><button data-buy2={it.id} disabled={out || st.tok < it.tok} onClick={x => ev.buyItem(e, it, x.currentTarget, redraw)}>{'🎟 ' + it.tok}</button>{pk && <button data-odds2={pk.id} onClick={() => Packs.showOdds(Packs.mk(pk.id))}>확률</button>}</div>
      <div className="pk-pf"><span className="pk-lim">{`${it.once ? '이벤트 기간' : '이번 주'} ${n}/${max}`}</span></div></div>; })}</div></div>;
}

export function EventPage({ ev, e, redraw }: { ev: Game; e: Game; redraw: () => void }) {
  const { Fantasy, Packs } = useGame(), fz: boolean = Fantasy.on(), st = fz ? ev.st(e.id) : null, sub = ev._evTab || 'mission';
  const list = (kind: 'daily' | 'weekly', title: string, note: string) => <Missions ev={ev} e={e} st={st} kind={kind} title={title} note={note} data="data-claim" onClaim={(i, b) => ev.claim(e, kind, i, b, redraw)} reward={m => m.pack ? <span className="fe-rw pk">{'🎁 ' + Packs.mk(m.pack).name}</span> : <span className="fe-rw">{'🎟 ' + m.tok}</span>} />;
  const tab = (id: string, name: string, dot?: boolean) => <button data-sub={id} className={sub === id ? 'on' : ''} onClick={() => { ev._evTab = id; redraw(); }}>{name}{dot && <i className="fe-ndot" />}</button>;
  return <>
    <EventHead title="기간 이벤트" desc={fz ? '진행 중인 이벤트 — 미션과 이벤트 상점' : ''} /><EventTabs ev={ev} now={e.id} onPick={redraw} />
    <div className={'card fe-evhero ev-' + e.id}><div><small>{e.title}</small><h2>{e.name + ' 출시 이벤트'}</h2><p>{e.desc}</p></div>
      <div className="fe-evside"><Until ev={ev} e={e} data="data-cd2" />{fz && <><b className="fe-tok">{'🎟 ' + st.tok.toLocaleString()}</b><small><Coins text={`이벤트 토큰 · 끝나면 1개당 🪙 ${e.conv}`} /></small></>}</div></div>
    {!fz ? <div className="card"><p className="pk-note">판타지 모드에서 참여할 수 있어요.</p></div> : <>
      <div className="fe-evsub">{tab('mission', '미션', ev.claimable(e.id))}{tab('shop', '이벤트 상점')}</div>
      {sub === 'mission' ? <>{list('daily', '일간 미션', '매일 오전 10시(한국 시간) 초기화 · 4개를 다 받으면 RS27 팩')}{list('weekly', '주간 미션', '매주 월요일 오전 10시 초기화 · 3개를 다 받으면 RS27 85+ 팩')}</> : <EventShop ev={ev} e={e} st={st} redraw={redraw} />}</>}</>;
}

// ---------- AP26 투표 보상 ----------
/** 투표한 로그인 계정마다 1번 받는 팩. 상태는 서버가 준다 (ev.gift) */
export function ApGiftPage({ ev, redraw }: { ev: Game; redraw: () => void }) {
  const { Fantasy, Packs, Vote, AP26 } = useGame(), fz: boolean = Fantasy.on(), [busy, setBusy] = useState(true), g = ev.gift, pk = Packs.mk('ap26-vote');
  const load = () => { setBusy(true); void ev.giftLoad().then(() => setBusy(false)); };
  useEffect(load, []);
  const [label, act]: [string, (() => void) | null] = busy ? ['확인 중…', null] : ev.giftErr || !g ? ['다시 확인', load] : g.got ? ['받음 ✓', null] : !g.member ? ['로그인이 필요해요', null] : !g.voted ? [Vote.open() ? '투표하러 가기' : '투표에 참여하지 않았어요', Vote.open() ? () => Vote.show() : null]
    : !g.open ? ['출시되면 받을 수 있어요', null] : !fz ? ['판타지 모드에서 받을 수 있어요', null] : ['팩 받고 열기', () => { setBusy(true); void ev.giftOpen(redraw).then(() => setBusy(false)); }];
  const note = busy ? '' : ev.giftErr || !g ? '서버와 연결하지 못했어요. 잠시 뒤 다시 확인해 주세요.' : g.got ? '이 계정은 투표 보상을 받았어요.' : !g.member ? '투표할 때 쓴 디스코드 · 구글 계정으로 로그인하면 받을 수 있어요.' : g.voted ? '투표에 참여해 주셔서 고맙습니다! 받은 카드는 지금 판타지 팀에 들어가요.' : '';
  return <>
    <EventHead title="기간 이벤트" desc="AP26 투표에 참여한 분께 드리는 보상" /><EventTabs ev={ev} now="ap26" onPick={redraw} />
    <div className="card fe-gift"><PackArt pk={pk} /><div><small>AP26 투표 보상</small><h2>AP26 카드 1장</h2><p>AP26 <b>1ST · 2ND · 3RD</b> 15장 중 1장이 <b>같은 확률</b>로 나와요. Nominated 카드는 나오지 않아요. 로그인 계정마다 1번.</p>
      <div className="fe-giftb"><button className="btn-primary" data-gift="" disabled={!act} onClick={() => act?.()}>{label}</button><button className="btn-ghost" data-godds="" onClick={() => Packs.showOdds(pk)}>확률</button></div>{note && <p className="pk-note">{note}</p>}</div></div>
    {[1, 2, 3].map(r => <div key={r} className="card"><div className="card-head"><h3>{AP26.RANK[r]}</h3></div><div className="pk-grid">{Packs.cands(pk).filter((c: Game) => c.ap === r).map((c: Game) => <Card key={c.id} c={c} className="xs" />)}</div></div>)}</>;
}

// ---------- 크리스마스: 선물 받기 · 산타와 승부하기 (game/fantasy/xmas.ts) ----------
function XmasPacks({ list }: { list: [string, number][] }) {
  const { Packs } = useGame();
  return <div className="xe-packs">{list.map(([id, n]) => { const pk = Packs.mk(id); return <div key={id}><PackArt pk={pk} /><b>{`${pk.name}${n > 1 ? ` ×${n}` : ''}`}</b><button className="btn-ghost sm" data-xodds={id} onClick={() => Packs.showOdds(pk)}>확률</button></div>; })}</div>;
}
export function XmasPage({ ev, xm, redraw }: { ev: Game; xm: Game; redraw: () => void }) {
  useTick();
  const { Fantasy, Packs } = useGame(), fz: boolean = Fantasy.on(), [busy, setBusy] = useState(fz), [ready, setReady] = useState(false);
  const load = () => { if (!fz) return; setBusy(true); void xm.load().then(() => { setBusy(false); ev.badge(); }); };
  useEffect(() => { load(); void Packs.load().then(() => setReady(true)); }, []);
  const tab = (id: string, name: string, dot?: boolean) => <button data-xt={id} className={xm.tab === id ? 'on' : ''} onClick={() => { xm.tab = id; redraw(); }}>{name}{dot && <i className="fe-ndot" />}</button>;
  const box: [string, number][] = fz ? xm.save().box || [] : [], got: boolean = fz && xm.gifted(), lv: number = fz ? xm.lv() : 0, last = xm.last;
  return <>
    <EventHead title="기간 이벤트" desc="메리 크리스마스! 선물을 받고 산타 팀에 도전하세요." /><EventTabs ev={ev} now="xmas" onPick={redraw} />
    <div className="card xe-hero"><img src={xm.LOGO} alt="" /><div><small>MERRY CHRISTMAS</small><h2>크리스마스 이벤트</h2><p>12월 28일 자정까지 · <b>{ev.left(xmasLeft())}</b> 남음</p></div></div>
    {!fz ? <div className="card"><p className="pk-note">판타지 모드에서 참여할 수 있어요.</p></div> : <>
      <div className="fe-evsub">{tab('gift', '선물 받기', !got)}{tab('santa', '산타와 승부하기')}</div>
      {box.length > 0 && <div className="card xe-box"><div><b>아직 열지 않은 보상이 있어요</b><p>{box.map(([id, n]) => `${Packs.mk(id).name}${n > 1 ? ` ×${n}` : ''}`).join(' · ')}</p></div><button className="btn-primary" data-xbox="" onClick={() => xm.openBox(redraw)}>팩 열기</button></div>}
      {xm.err && !busy && <div className="card xe-box"><p>서버와 연결하지 못했어요. 잠시 뒤 다시 확인해 주세요.</p><button className="btn-ghost" onClick={load}>다시 확인</button></div>}
      {xm.tab === 'gift' ? <div className="card xe-gift"><XmasPacks list={xm.GIFT} /><div><h3>크리스마스 선물</h3><p>모든 카드 OVR 상위 100장이 <b>같은 확률</b>로 나오는 TOP 100 팩 1개와 프로 팩 10개를 드려요. 계정마다 한 번.</p>
        <button className="btn-primary" data-xgift="" disabled={busy || got || xm.err} onClick={() => { setBusy(true); void xm.gift(redraw).then(() => setBusy(false)); }}>{got ? '받음 ✓' : busy ? '확인 중…' : '선물 받기'}</button></div></div>
      : <>
        <p className="pk-note xe-rule">내 주전 카드로 단판 승부! 이기면 다음 난이도가 열려요. 져도 몇 번이든 다시 도전할 수 있어요 (경기 시작 1분 15초 뒤부터). 보상은 난이도마다 한 번이에요.</p>
        {last && <div className={cx('card xe-last', last.won && 'win')}><b>{last.won ? `${xm.LV[last.n - 1].name} 승리!` : `${xm.LV[last.n - 1].name} 패배`}</b><span>{last.won ? last.first ? '보상 팩을 받았어요.' : '이미 받은 난이도예요.' : '카드를 다듬고 다시 도전해 보세요.'}</span></div>}
        {ready && xm.LV.map((L: Game) => { const done = L.n <= lv, open = L.n <= lv + 1, cards: Game[] = xm.cardsOf(L), pk = Packs.mk(L.pack), sec = open ? Math.ceil(xm.wait(L.n) / 1000) : 0;
          return <div key={L.n} className={cx('card xe-lv', 'l' + L.n, !open && 'lock', done && 'done')}>
            <div className="xe-lh"><div><small>{L.name}</small><h3>{L.team} <em>{`전원 +${L.up}강`}</em></h3><p>{`감독 ${L.staff[0][0]} · 코치 ${L.staff.slice(1).map((s: Game) => s[0]).join(' · ')}`}</p></div>
              <div className="xe-rw"><small>승리 보상</small><b>{`${pk.name}${L.cnt > 1 ? ` ×${L.cnt}` : ''}`}</b><button className="btn-ghost sm" onClick={() => Packs.showOdds(pk)}>확률</button></div></div>
            <div className="pk-grid xe-five">{cards.map(c => <Card key={c.uid} c={Fantasy.view(c)} className="xs" />)}</div>
            <button className={done ? 'btn-ghost' : 'btn-primary'} data-xlv={L.n} disabled={!open || busy || sec > 0} onClick={() => void xm.start(L.n)}>{!open ? `🔒 ${xm.LV[L.n - 2].name}을 이기면 열려요` : done ? '이김 ✓ · 다시 붙기' : sec ? `⏳ ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} 뒤 다시 도전` : '도전하기'}</button></div>; })}</>}</>}</>;
}

// ---------- 교환 ----------
/** RS27 카드 → 이벤트 토큰(진행 중일 때) 또는 강화 보호권. 한 번 누르면 확인, 두 번째에 바꾼다 */
export function TradePage({ ev, redraw }: { ev: Game; redraw: () => void }) {
  const { Fantasy } = useGame(), [armed, setArmed] = useState<string | null>(null);
  if (!Fantasy.on()) return <><EventHead title="교환" desc="RS27 카드를 이벤트 토큰이나 강화 보호권으로 바꿀 수 있어요." /><div className="card"><p className="pk-note">판타지 모드에서 쓸 수 있어요.</p></div></>;
  const F = Fantasy.F(), live = ev.live('rs27'), busy: number[] = Object.values(F.lineup || {}), list: Game[] = F.cards.filter((c: Game) => c.rs).sort((a: Game, b: Game) => b.ovr - a.ovr || a.uid - b.uid);
  const press = (c: Game, how: string) => { const key = `${c.uid}:${how}`; if (ev._arm !== key) { ev._arm = key; setArmed(key); } else ev.exchange(c, how, redraw); };
  const button = (c: Game, how: string, text: string) => { const key = `${c.uid}:${how}`; return <button className={cx('btn-ghost sm', armed === key && 'arm')} data-tr={key} onClick={() => press(c, how)}>{armed === key ? '한 번 더 누르면 교환' : <Coins text={text} />}</button>; };
  return <>
    <EventHead title="교환" desc={`RS27 카드 1장을 ${live ? '이벤트 토큰이나 ' : ''}강화 보호권(OVR 85 이상)으로 바꿀 수 있어요. 주전으로 뛰는 카드는 교환할 수 없어요.`} />
    <div className="card"><div className="card-head"><h3>RS27 카드 <small>{`${list.length}장${live ? ` · 🎟 ${ev.st('rs27').tok.toLocaleString()} 보유` : ' · 이벤트가 끝나 토큰 교환은 닫혔어요'}`}</small></h3></div>
      <div className="fe-trg">{list.length ? list.map(c => { const [, tok, prot] = ev.tradeOf(c), on = busy.includes(c.uid); return <div key={c.uid} className={cx('fe-tr', on && 'busy')}><div data-uid={c.uid}><Card c={Fantasy.view(c)} className="xs" /></div><div className="fe-tra">{on ? <small>주전 출전 중</small> : <>{live && button(c, 'tok', `🎟 ${tok}`)}{prot > 0 && button(c, 'prot', `🛡 ${prot}`)}</>}{c.lv > 0 && <small>{c.lv + '강'}</small>}</div></div>; })
        : <p className="pk-note" style={{ padding: '20px 0', gridColumn: '1 / -1', maxWidth: 'none' }}>RS27 카드가 없어요. 이벤트 미션 · 이벤트 상점 · 팩에서 얻을 수 있어요.</p>}</div></div></>;
}
