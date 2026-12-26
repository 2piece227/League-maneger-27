// 판타지 › 팩 상점. 사기 · 뽑기는 game/fantasy/packs.ts Packs (buy · openGift)
import { useGame, type Game } from '../../game';
import { Coins, cx, RoleIcon } from '../../common';
import { Card, LeagueLogo, PackArt, TierOdds } from './FantasyCard';

function Pity({ value, max, label }: { value: number; max: number; label: string }) {
  return <div className="pk-pity"><span>{label}</span><div><i style={{ width: Math.min(100, value / max * 100) + '%' }} /></div><b>{max - value}</b></div>;
}

function Chooser({ pk, onSel }: { pk: Game; onSel: (v: string) => void }) {
  const { Packs } = useGame(); if (!pk.choose) return null;
  const list: string[] = pk.choose === 'role' ? Object.keys(Packs.RK) : pk.choose === 'field' ? Object.keys(Packs.FIELD) : Packs.LGS;
  return <div className="pk-roles">{list.map(v => <button key={v} data-sel={pk.id} data-v={v} className={pk.role === v || pk.league === v || pk.field === v ? 'on' : ''} title={Packs.RK[v] || Packs.FIELD[v] || v} onClick={() => onSel(v)}>{pk.choose === 'role' ? <RoleIcon role={v} /> : pk.choose === 'field' ? <b>{Packs.FIELD[v]}</b> : <LeagueLogo league={v} />}</button>)}</div>;
}

const md = (d: string): string => `${+d.slice(5, 7)}.${+d.slice(8)}`;   // 2026-12-24 → 12.24

function PackCard({ base, redraw }: { base: Game; redraw: () => void }) {
  const { Packs } = useGame(), pk = Packs.mk(base.id) || base, used = pk.limit ? Packs.usedN(pk) : 0, total = pk.total ? Packs.totN(pk) : 0;
  const out = (pk.limit && used >= Packs.limN(pk)) || (pk.total && total >= pk.total), bonus = typeof pk.bulk === 'string' ? Packs.LIST.find((x: Game) => x.id === pk.bulk) : null, role = pk.g === 'start' ? pk.role : undefined;
  return (
    <div className={cx('pk-pack', out && 'out')}><PackArt pk={pk} /><Chooser pk={pk} onSel={v => { Packs.sel[pk.id] = v; redraw(); }} />
      <TierOdds pk={pk} />
      <div className="pk-buy"><button data-buy={pk.id} data-x="1" data-role={role} disabled={!!out} onClick={e => Packs.buy(e.currentTarget, pk.id, 1, redraw)}><Coins text={pk.price ? '🪙 ' + pk.price.toLocaleString() : '무료'} /></button>
        {pk.bulk && <button data-buy={pk.id} data-x="10" onClick={e => Packs.buy(e.currentTarget, pk.id, 10, redraw)}><Coins text={`10개 🪙 ${(pk.price * 9).toLocaleString()}`} />{bonus && <small>{'+ ' + bonus.name}</small>}</button>}</div>
      <div className="pk-pf">{pk.total ? <span className="pk-lim">{`${pk.ev ? '이벤트 기간' : '계정당'} ${total}/${pk.total}`}</span> : pk.limit ? <span className="pk-lim">{`${Packs.byDay ? '오늘' : '이번 주'} ${used}/${Packs.limN(pk)}`}</span> : <span />}{pk.until && <span className="pk-lim">{`~ ${md(pk.until)}`}</span>}<button className="pk-ob" data-odds={pk.id} data-role={role} onClick={() => Packs.showOdds(Packs.mk(pk.id))}>확률</button></div></div>
  );
}

export function ShopPage({ packs, redraw }: { packs: Game; redraw: () => void }) {
  const { Fantasy, FzEvent, Schedule } = useGame(), fz: boolean = Fantasy.on(), admin = fz && Fantasy.admin();
  const live: Game[] = packs.pool().live, now = packs.pickNow(), ups = packs.pickups().map((id: string) => packs.pool().icon.find((c: Game) => c.id === id) || live.find(c => c.id === id)).filter(Boolean), pickup = packs.LIST.find((x: Game) => x.id === 'pickup'), got: string[] = packs.gotIds(), once: boolean = packs.once(), gifts: string[] = fz ? Fantasy.F().gift || [] : [];
  const days = 7 - ((new Date((Schedule.today ? Schedule.today() : '2027-01-04') + 'T00:00:00Z').getUTCDay() + 6) % 7);
  const evs: Game[] = packs.LIST.filter((pk: Game) => pk.g === 'evshop' && (!fz || FzEvent.live(pk.ev))), ev = FzEvent.ev('rs27');   // 맨 위: 진행 중인 이벤트의 기간 한정 팩
  const shop = (list: Game[]) => <div className="pk-shop">{list.map(pk => <PackCard key={pk.id + (pk.role || '')} base={pk} redraw={redraw} />)}</div>;
  return (
    <div className="cr-page pk-page">
      <div className="card pk-head"><div>{fz ? <h2>팩 상점 <small>판타지</small></h2> : <h2>판타지 팩 <small>미리보기</small></h2>}<p>{fz ? <>경기에서 번 코인으로 팩을 삽니다. 뽑은 카드는 <a href="#fantasy-club">내 카드</a>에 쌓이고, 빈 라인은 바로 주전이 됩니다.</> : '판타지 모드 본편 전에 팩깡 · 전광판 연출을 먼저 체험하는 화면입니다. 코인은 무제한이고 뽑은 카드는 저장되지 않습니다.'}<br />모든 팩은 조건에 맞는 선수가 <b>전부</b> 후보에 있고, OVR이 높을수록 확률이 급격히 낮아집니다. <b>확률</b>을 누르면 선수별 확률이 나옵니다.</p></div><div className="pk-coins">{admin && <b className="fz-adm">관리자</b>}<Coins text={admin ? ' 🪙 ∞' : `🪙 ${packs.coins.toLocaleString()}`} /></div></div>
      <div className="pk-top">
        <div className="card pk-banner"><div className="pk-bh"><b>PICK UP</b><span>{now ? `${md(now.from)} ~ ${md(now.until)}` : `이번 주 픽업 · ${days}일 남음`}</span></div>
          <div className="pk-bbody"><div className="pk-grid">{ups.map((c: Game) => <Card key={c.id} c={c} className="sm" />)}</div>
            <div className="pk-binfo"><p>{now ? <>카드 1장당 {ups.map((c: Game, i: number) => <span key={c.id}>{i ? ' · ' : ''}{c.name + (c.icon ? ' ICON ' : ' ')}<b>{got.includes(c.id) ? '획득' : packs.pct(now.fix[c.id])}</b></span>)}{ups.some((c: Game) => c.icon) && ' · 픽업 천장은 현역 선수로 나옵니다'}</> : <>픽업 팩에서 픽업 선수 확률 <b>{'×' + packs.mk('pickup').pickup}</b></>}{once && <><br />{got.length < ups.length ? '한 번 뽑은 픽업 선수는 이번 픽업 동안 일반 확률로 돌아갑니다.' : '이번 픽업 선수를 모두 뽑았습니다. 다음 픽업까지 일반 확률이고, 천장은 멈춥니다.'}{got.length > 0 && !now && <> 획득: <b>{ups.filter((c: Game) => got.includes(c.id)).map((c: Game) => c.name).join(' · ')}</b></>}</>}</p><Pity value={packs.pity.p} max={packs.PITY.p} label="픽업 천장 (팩)" /><div className="pk-shop one"><PackCard base={pickup} redraw={redraw} /></div></div></div></div>
        <div className="card pk-side"><h3>천장 <small>80+ 이상 팩의 카드 장수</small></h3><Pity value={packs.pity.e} max={packs.PITY.e} label="ELITE (90+)" /><Pity value={packs.pity.i} max={packs.PITY.i} label="ICON (픽업 팩)" />
          <p className="pk-note">남은 장수 안에 반드시 나옵니다. ELITE는 천장 80%부터 확률이 조금씩 오릅니다.</p>
          {fz ? <><h3>코인 버는 법</h3><p className="pk-note"><Coins text={`공식 경기 승리 🪙 ${Fantasy.WIN.toLocaleString()} + 재료 카드 1장 · 패배 🪙 ${Fantasy.LOSS.toLocaleString()} · 남는 카드는 `} /><a href="#fantasy-club">내 카드</a>에서 판매</p>
            <p className="pk-note"><b>대회 순위 보상</b><Coins text=" (코인 · 🛡 강화 보호권) — 정규 시즌 1위 🪙 50,000 + 🛡2 · 플레이오프 우승 🪙 80,000 + 🛡3 · 국제대회 우승 🪙 150,000 + 🛡5 · 예선(플레이-인 · Road to MSI · 월즈 선발전 · Road to EWC)은 우승이 아니라 1위 🪙 30,000 + 🛡1, 보상 팩 없음. 꼴찌여도 🪙 8,000" /></p>
            <p className="pk-note"><b>우승 보상 팩</b> — 월즈: 월즈 우승 팩 (모든 카드 OVR 상위 50장) · MSI: MSI 우승 팩 (상위 100장) · 퍼스트 스탠드 · EWC: ELITE 선택 팩 · 리그 최종 플레이오프: ICON 확정 팩 · 다른 플레이오프: 하이라이트 팩 · 정규 시즌 · 컵: 프로 플러스 팩</p></>
            : <><h3>판타지 리그 승급 보상 <small>첫 승급 1회 · 판타지 모드에서</small></h3><div className="pk-promo">{packs.PROMO.map(([t, r]: [string, string]) => <div key={t}><b>{t}</b><span>{r}</span></div>)}</div></>}</div>
      </div>
      {evs.length > 0 && <div className="pk-sec pk-evsec"><h3>RS27 이벤트 <small>{`기간 한정${ev ? ` · ~ ${ev.until.slice(5).replace('-', '.')}까지` : ''} · 이벤트 기간 동안 ${evs[0]!.total}번까지 · RS27 카드는 다른 팩에서도 나옵니다`}</small></h3>{shop(evs)}</div>}
      {packs.GROUPS.filter(([g]: [string]) => g === 'admin' ? admin : !fz || !['start', 'special', 'event'].includes(g)).filter(([g]: [string]) => g !== 'time' || packs.LIST.some((pk: Game) => pk.g === g && packs.open4(pk))).map(([g, h, d]: [string, string, string]) => <div key={g} className="pk-sec"><h3>{h + ' '}<small>{d}</small></h3>{shop(packs.LIST.filter((pk: Game) => pk.g === g && (pk.price || !fz) && packs.open4(pk)))}</div>)}
      {gifts.length > 0 && <div className="pk-sec pk-gifts"><h3>받은 보상 팩 <small>대회 우승 · 이벤트 보상 — 눌러서 여세요</small></h3><div className="pk-shop">{gifts.map((id, i) => { const pk = packs.mk(id); return pk && <div key={i} className="pk-pack"><PackArt pk={pk} /><TierOdds pk={pk} /><div className="pk-buy"><button data-gift={i} onClick={e => packs.openGift(e.currentTarget, i, redraw)}>열기</button><button data-odds={pk.id} onClick={() => packs.showOdds(packs.mk(pk.id))}>확률</button></div></div>; })}</div></div>}
      {packs.opened.length > 0 && <div className="card"><div className="card-head"><h3>방금 뽑은 카드 <small>{packs.opened.length + '장'}</small></h3></div><div className="pk-grid">{packs.opened.slice(0, 40).map((c: Game, i: number) => <Card key={i} c={c} className="sm" />)}</div></div>}
    </div>
  );
}
