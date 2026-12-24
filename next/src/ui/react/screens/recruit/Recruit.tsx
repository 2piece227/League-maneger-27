// 영입: 전체 선수 · 관심 목록 · FA 시장 · 팀별 · 이적 제안 · 유망주 · 은퇴 선수. 목록과 계산은 game/recruit.ts
import { useMemo, type ReactNode } from 'react';
import { useGame, useRedraw, type Game } from '../../game';
import { CardHead, cx, dots, EmptyRow, expandRow, Face, Flag, HeadStats, LazyRows, LEAGUES, Ovr, PageHead, RoleIcon, Seg, Select, Stars, TeamLogo } from '../../common';

type Options = [string, string][];
const ALL_LEAGUES: Options = [['ALL', '모든 리그'], ...LEAGUES];
const LEVELS: Options = [['ALL', '모든 소속'], ['first', '1군'], ['cl', '2군 (CL)'], ['academy', '아카데미']];
const useRoles = (): Options => { const { G } = useGame(); return [['ALL', '모든 포지션'], ...G.ROLES.map((r: string) => [r, G.ROLE_KO[r]])] as Options; };

/** 고르기 상자들: filter[이름]을 고친다. data: 상자에 붙는 data-이름 */
function Filters({ filter, fields, data, onChange }: { filter: Game; fields: [string, Options][]; data: string; onChange: () => void }) {
  return <>{fields.map(([k, items]) => <Select key={k} items={items} value={filter[k]} onPick={v => { filter[k] = v; onChange(); }} {...{ ['data-' + data]: k }} />)}</>;
}
function Search({ className, placeholder = '이름 검색', filter, onChange }: { className: string; placeholder?: string; filter: Game; onChange: () => void }) {
  return <input className={cx('ch-search', className)} type="search" placeholder={placeholder} value={filter.q} onChange={e => { filter.q = e.target.value; onChange(); }} />;
}

/** 관심 목록 ★ */
function Star({ id, onToggle }: { id: string; onToggle: () => void }) {
  const { Player } = useGame();
  return <button className={cx('rc-star', Player.shortlist().includes(id) && 'on')} data-star={id} title="관심 목록" onClick={e => { e.stopPropagation(); Player.toggleShortlist(id); onToggle(); }}>★</button>;
}

const Heads = ({ who = '선수', team = '팀', children }: { who?: string; team?: string; children?: ReactNode }) => <thead><tr><th /><th>{who}</th><th>{team}</th><th>포지션</th><th className="num">나이</th><th>국적</th><th>계약</th><th className="num">가치</th>{children}</tr></thead>;

/** 선수 한 줄. level: 소속 단계(2군 · 아카데미면 표시), children: 뒤에 붙는 칸 */
function PlayerRow({ p, t, level, onStar, children }: { p: Game; t: Game; level?: string; onStar: () => void; children?: ReactNode }) {
  const { Mastery, Player, Recruit } = useGame(), [state, cls] = Player.contractState(p), sig = Mastery.signatures(p.id).length, lv = level && Recruit.LV[level];
  return (
    <tr data-pid={p.id} onClick={() => Player.open(p.id)}>
      <td><Star id={p.id} onToggle={onStar} /></td>
      <td><div className="pl-cell"><Face p={p} /><div><Ovr p={p} /><b>{p.name}</b>{sig > 0 && <i className="ms-sig static">{'SIG ' + sig}</i>}<small className="pl-real">{p.made ? '가상 선수' : p.nativeName || p.realName || ''}</small></div></div></td>
      <td><span className="fx-team"><TeamLogo team={t} size="xs" /><b>{t.short}</b>{lv && <small className="rc-lv">{lv}</small>}</span></td>
      <td>{p.role === 'COACH' ? '코치' : <RoleIcon role={p.role} />}</td>
      <td className="num">{p.age || '-'}</td>
      <td><span className="nat"><Flag nation={p.nation} /></span></td>
      <td><span className={cx('ct-st', cls)}>{state}</span></td>
      <td className="num">{Player.money(Player.value(p, t))}</td>
      {children}
    </tr>
  );
}

// ---------- 전체 선수 ----------
export function SearchPage({ recruit }: { recruit: Game }) {
  const redraw = useRedraw(), roles = useRoles(), f = recruit.f, key = JSON.stringify(f), rows: Game[] = useMemo(() => recruit.found(), [recruit, key]);
  return (
    <div className="cr-page">
      <PageHead title="전체 선수" sub="4개 리그 1군 · 2군(CL) · 아카데미 선수 전체. 행을 누르면 선수 프로필, ★로 관심 목록에 추가합니다." />
      <div className="ch-bar">
        <Search className="rc-q" filter={f} onChange={redraw} />
        <Filters filter={f} data="f" onChange={redraw} fields={[['league', ALL_LEAGUES], ['lv', LEVELS], ['role', roles],
          ['age', [['ALL', '모든 나이'], ['u21', '21세 이하'], ['22-25', '22~25세'], ['26+', '26세 이상']]],
          ['nat', [['ALL', '모든 선수'], ['home', '자국 선수'], ['foreign', '외국 선수']]],
          ['contract', [['ALL', '모든 계약'], ['soon', '1년 이내 만료'], ['fa', '만료 임박·FA']]], ['sort', recruit.SORTS]]} />
        <span className="ch-count rc-count">{rows.length + '명'}</span>
      </div>
      <div className="card rs-table-wrap" style={{ padding: 0 }}>
        <table className="rs-table rc-table"><Heads />
          <tbody key={key}>
            {rows.length ? <LazyRows items={rows} row={({ p, t, lv }) => <PlayerRow key={p.id} p={p} t={t} level={lv} onStar={redraw} />}
              more={(shown, expand, ref) => <tr className="rc-more" ref={ref}><td colSpan={8} style={{ textAlign: 'center', padding: 14 }}><span style={{ opacity: .6 }}>{`${shown} / ${rows.length}명 · 스크롤하면 이어서 나와요`}</span>{' '}<button className="btn-ghost sm rc-all" onClick={expand}>전체 펼치기</button></td></tr>} />
              : <EmptyRow span={8}>조건에 맞는 선수가 없습니다.</EmptyRow>}
          </tbody></table>
      </div>
    </div>
  );
}

// ---------- 관심 목록 ----------
export function ShortlistPage({ recruit }: { recruit: Game }) {
  const { Player } = useGame(), redraw = useRedraw(), roles = useRoles(), { all, list, level } = recruit.starred();
  return (
    <div className="cr-page">
      <PageHead title="관심 목록" sub="전체 선수 · FA 시장 · 팀별 · 선수 프로필에서 ★로 추가한 선수" />
      {all.length > 0 && <div className="ch-bar">
        <Filters filter={recruit.sf} data="sf" onChange={redraw} fields={[['role', roles], ['lv', LEVELS], ['league', ALL_LEAGUES], ['sort', [['added', '최근 추가 순'], ...recruit.SORTS] as Options]]} />
        <span className="ch-count">{`${list.length} / ${all.length}명`}</span>
      </div>}
      {all.length ? <div className="card rs-table-wrap" style={{ padding: 0 }}>
        <table className="rs-table rc-table"><Heads><th /></Heads>
          <tbody>{list.length ? list.map(({ p, t }: Game) => <PlayerRow key={p.id} p={p} t={t} level={level.get(p.id)} onStar={redraw}><td><button className="btn-ghost ct-btn" data-ask={p.id} onClick={e => { e.stopPropagation(); Player.inquiryModal(p.id); }}>영입 문의</button></td></PlayerRow>)
            : <EmptyRow span={9} pad={24}>조건에 맞는 선수가 없습니다.</EmptyRow>}</tbody></table>
      </div> : <div className="card fx-empty"><b>관심 목록이 비어 있습니다</b><span>스카우트 검색이나 FA 시장에서 ★를 눌러 선수를 추가하세요.</span><a className="btn-primary rc-go" href="#recruit-search">스카우트 검색으로</a></div>}
    </div>
  );
}

// ---------- FA 시장 ----------
export function FreeAgents({ recruit }: { recruit: Game }) {
  const { Player } = useGame(), redraw = useRedraw(), rows: Game[] = recruit.freeAgents();
  return (
    <div className="cr-page">
      <PageHead title="FA 시장" sub={`계약이 끝났거나 30일 안에 끝나는 선수 · FA 개장 ${recruit.faOpen()}`}><HeadStats items={[['FA·FA 예정', rows.length], ['관심 목록', Player.shortlist().length]]} /></PageHead>
      <div className="ch-bar"><Seg className="fa-seg" data="s" items={[['0', '선수'], ['1', '코칭스태프']]} value={recruit.faStaff ? '1' : '0'} onPick={v => { recruit.faStaff = v === '1'; redraw(); }} /></div>
      <div className="card rs-table-wrap" style={{ padding: 0 }}>
        <table className="rs-table rc-table"><Heads who="이름" team="현 소속"><th className="num">요구 연봉</th><th className="num">관심 팀</th></Heads>
          <tbody key={String(recruit.faStaff)}>
            {rows.length ? <LazyRows items={rows} slack={20} more={expandRow(rows.length)} row={({ p, t }) => <PlayerRow key={p.id} p={p} t={t} onStar={redraw}><td className="num">{Player.money(recruit.faAsk(p, t))}</td><td className="num">{recruit.faRivals(p)}</td></PlayerRow>} />
              : <EmptyRow span={10}>해당하는 FA가 없습니다.</EmptyRow>}
          </tbody></table>
      </div>
    </div>
  );
}

// ---------- 팀별 ----------
export function TeamsPage({ recruit }: { recruit: Game }) {
  const { Fame, G, Match, Player, Router } = useGame(), redraw = useRedraw(), my = Player.team(), f = recruit.tf;
  const { rank, inLeague } = useMemo(() => recruit.powerRanks(), [recruit]), rows: Game[] = recruit.teamRows(), money = Player.money.bind(Player);
  const open = (id: string) => { if (id === my.id) return Router.go('roster-first-team'); Match.oppId = id; Router.go('match-opponent'); };
  return (
    <div className="cr-page">
      <PageHead title="팀 검색" sub="모든 팀의 주전 전력. 전력은 주전 5명의 평균 OVR입니다. 순위는 전체 팀 중 전력 순위이고, 리그 안 순위도 함께 보여 줍니다. 행을 누르면 상대 분석, 선수를 누르면 프로필로 갑니다." />
      <div className="ch-bar">
        <Search className="tf-q" placeholder="팀·선수 이름 검색" filter={f} onChange={redraw} />
        <Filters filter={f} data="tf" onChange={redraw} fields={[['league', ALL_LEAGUES], ['sort', [['power', '전력순 (평균 OVR)'], ['value', '선수단 가치순'], ['pay', '연봉 총액순'], ['sig', '시그니처순'], ['rep', '명성순']]]]} />
        <span className="ch-count tf-count">{rows.length + '팀'}</span>
      </div>
      <div className="card rs-table-wrap" style={{ padding: 0 }}>
        <table className="rs-table tf-table"><thead><tr><th className="num">#</th><th className="num" title="전체 전력 순위 · 리그 안 순위">전력 순위</th><th>팀</th><th className="num">평균 OVR</th>{G.ROLES.map((r: string) => <th key={r}><RoleIcon role={r} /></th>)}<th className="num">가치</th><th className="num">연봉</th><th className="num">SIG</th><th className="num">명성</th></tr></thead>
          <tbody>{rows.length ? rows.map((x, i) => { const { t } = x, me = t.id === my.id, fame = Fame.team(t); return (
            <tr key={t.id} data-tid={t.id} className={me ? 'tf-me' : ''} onClick={() => open(t.id)}>
              <td className="num">{i + 1}</td>
              <td className="num"><b>{rank[t.id] + '위'}</b><small className="cr-dim">{` · ${t.league} ${inLeague[t.id]}위`}</small></td>
              <td><div className="pl-cell"><TeamLogo team={t} size="sm" /><div><b>{t.name}</b><small className="pl-real">{t.league + (me ? ' · 우리 팀' : '')}</small></div></div></td>
              <td className="num"><b className={cx('tf-pow ovr-b lg', x.power >= 90 ? 'top' : x.power >= 80 ? 'hi' : x.power >= 70 ? 'mid' : 'lo')}>{x.power.toFixed(1)}</b></td>
              {x.line.map(({ r, p }: Game) => <td key={r}>{p ? <div className="tf-pl" data-pid={p.id} onClick={e => { e.stopPropagation(); Player.open(p.id); }}><Face p={p} /><div><Ovr p={p} /><b>{p.name}</b></div></div> : <span className="cr-dim">공석</span>}</td>)}
              <td className="num">{money(x.value)}</td><td className="num">{money(x.pay)}</td><td className="num">{x.sig}</td><td className="num" title={Fame.teamTitle(fame)}>{fame}</td>
            </tr>); }) : <EmptyRow span={14}>해당하는 팀이 없습니다.</EmptyRow>}</tbody></table>
      </div>
    </div>
  );
}

// ---------- 이적 제안 ----------
const OFFER: Record<string, [string, string]> = { talk: ['협상 중', 'seeking'], agreed: ['구단 합의 · 개인 조건 남음', 'stable'], pending: ['답변 대기', 'seeking'], rejected: ['결렬', 'vacant'], done: ['완료', 'stable'], void: ['무효', 'vacant'] };
export function OffersPage() {
  const { Transfer } = useGame(), all: Game[] = Transfer.bids().slice().reverse(), received = all.filter(b => b.dir === 'out'), sent = all.filter(b => b.dir === 'in');
  return (
    <div className="cr-page">
      <PageHead title="이적 제안" sub="받은 제안은 메시지함에서 답합니다. 보낸 제안은 눌러서 협상을 이어갈 수 있습니다." />
      <div className="cr-grid">
        <OfferCard title="받은 제안" list={received}>받은 제안이 없습니다.</OfferCard>
        <OfferCard title="보낸 제안" list={sent}>보낸 제안이 없습니다. 선수 프로필에서 "영입 문의"를 누르면 원 소속 구단과 이적료 협상을 시작합니다.</OfferCard>
      </div>
    </div>
  );
}
function OfferCard({ title, list, children }: { title: string; list: Game[]; children: ReactNode }) {
  const known = useGame().Player, rows = list.filter(b => known.find(b.pid));
  return <div className="card"><CardHead title={title} small={list.length} />{rows.length ? rows.map((b, i) => <Offer key={i} b={b} />) : <p className="ms-none">{children}</p>}</div>;
}
function Offer({ b }: { b: Game }) {
  const { App, Player, Router, Transfer } = useGame(), { p } = Player.find(b.pid)!, id = b.dir === 'in' ? b.from : b.to, other = App.db.teams.find((t: Game) => t.id === id) || { short: id, name: id };
  // 바이아웃 제안을 선수가 거절하면 '결렬'이 아니라 선수가 남기로 한 것
  const [label, cls] = b.status === 'void' ? [`무효 · ${b.why || '선수 이적'}`, 'vacant'] : b.status === 'rejected' && b.dir === 'out' && b.buyout ? ['선수 잔류 선택', 'stable'] : OFFER[b.status] || [b.status, ''];
  const open = () => { if (b.dir === 'out') Router.go('portal-messages'); else if (Transfer.open$(b.pid)) Transfer.open(b.pid); else Player.open(b.pid); };
  return (
    <div className="of-row" data-pid={b.pid} data-dir={b.dir} onClick={open}><Face p={p} /><div><Ovr p={p} /><b>{p.name}</b><span><TeamLogo team={other} size="xs" />{` ${other.name} · ${dots(b.date)}`}</span></div>
      <div className="of-fee"><b>{b.fee || b.ask ? Player.money(b.fee || b.ask) : '-'}</b><small>{b.fee ? '이적료' : '구단 요구'}</small></div><span className={cx('ot-st', cls)}>{label}</span></div>
  );
}

// ---------- 유망주 ----------
export function YouthPage({ view }: { view: Game }) {
  const { Attributes, G, Player, Squad } = useGame(), redraw = useRedraw(), list: Game[] = view.list();
  return (
    <div className="cr-page">
      <PageHead title={<>유망주 <small>다른 LCK 팀 아카데미</small></>} sub="다른 팀 아카데미 선수입니다. 육성 보상금을 내고 데려올 수 있어요. 잠재력은 스카우트 추정이라 범위가 넓습니다. 각 팀은 1월 · 7월에 새 유스를 받고, 크지 않는 선수는 내보냅니다."><HeadStats items={[['유망주', list.length]]} /></PageHead>
      <div className="seg yt-rf">{['ALL', ...G.ROLES].map((r: string) => <button key={r} className={view.role === r ? 'on' : ''} data-r={r} onClick={() => { view.role = r; redraw(); }}>{r === 'ALL' ? '전체' : <RoleIcon role={r} />}</button>)}</div>
      <div className="card" style={{ padding: 0 }}><table className="rs-table yt-table"><thead><tr><th>선수</th><th>팀</th><th>포지션</th><th className="num">나이</th><th>현재 기량</th><th>잠재력</th><th className="num">보상금</th><th /></tr></thead>
        <tbody key={view.role}>{list.length ? list.map(({ g, t, I }) => (
          <tr key={g.id} className="sq-click" data-pid={g.id} onClick={() => Player.open(g.id)}>
            <td><div className="pl-cell"><Face p={g} /><div><Ovr p={g} /><b>{g.name}</b></div></div></td><td><TeamLogo team={t} size="xs" />{' ' + t.short}</td><td><RoleIcon role={g.role} /></td><td className="num">{g.age}</td>
            <td><Stars n={Attributes.stars(g.ca)} /></td><td><span className="sq-pot"><Stars n={Attributes.stars(g.pa)} /><small>{'최고 ' + Squad.potRange(g, true)}</small></span></td><td className="num">{Player.money(I.fee)}</td>
            <td>{I.locked ? <span className="cr-dim">핵심 유망주</span> : <button className="btn-ghost btn-sm" data-poach={g.id} onClick={e => { e.stopPropagation(); Squad.poach(g.id); }}>영입 제안</button>}</td></tr>))
          : <tr><td colSpan={8} className="cr-dim">유망주가 없습니다.</td></tr>}</tbody></table></div>
    </div>
  );
}

// ---------- 은퇴 선수 ----------
export function RetiredPage({ view }: { view: Game }) {
  const redraw = useRedraw(), roles = useRoles(), f = view.f, { years, list } = view.found() as { years: string[]; list: Game[] };
  return (
    <div className="cr-page">
      <PageHead title="은퇴 선수" sub="이 커리어에서 은퇴한 선수들. 행을 누르면 팀 경력 · 우승 경력을 볼 수 있습니다." />
      <div className="ch-bar">
        <Search className="rt-q" filter={f} onChange={redraw} />
        <Filters filter={f} data="f" onChange={redraw} fields={[['role', roles], ['year', [['ALL', '모든 해'], ...years.map(y => [y, y + '년'])] as Options], ['sort', [['date', '최근 은퇴 순'], ['ovr', '은퇴 때 OVR 순'], ['titles', '우승 많은 순']]]]} />
        <span className="ch-count">{list.length + '명'}</span>
      </div>
      <div className="card rs-table-wrap" style={{ padding: 0 }}><table className="rs-table rt-table"><thead><tr><th>선수</th><th>마지막 팀</th><th>포지션</th><th className="num">은퇴 나이</th><th className="num">OVR</th><th>은퇴</th><th className="num">우승</th></tr></thead>
        <tbody key={JSON.stringify(f)}>{list.length ? <LazyRows items={list} slack={20} more={expandRow(list.length)} row={x => { const last = view.last(x), t = last && last.t, cups = view.cups(x); return (
          <tr key={x.id} data-rid={x.id} style={{ cursor: 'pointer' }} onClick={() => view.open(x.id)}>
            <td><div className="pl-cell"><Face p={view.p(x)} /><div><b>{x.name}</b><small className="pl-real">{x.nativeName || x.realName || ''}</small></div></div></td>
            <td>{t ? <span className="fx-team"><TeamLogo team={t} size="xs" /><b>{last.name || t.short}</b></span> : <span className="cr-dim">{(last && last.name) || 'FA'}</span>}</td>
            <td><RoleIcon role={x.role} /></td><td className="num">{x.age || '-'}</td><td className="num">{x.ovr ? <Ovr p={x} /> : '-'}</td>
            <td><small>{`${x.date ? x.date.slice(0, 7).replace('-', '.') : '-'} · ${view.WHY[x.why] || '은퇴'}`}</small></td><td className="num">{cups || <span className="cr-dim">-</span>}</td></tr>); }} />
          : <EmptyRow span={7}>아직 은퇴한 선수가 없습니다. 시즌이 끝나면(월즈 결승 다음 날) 은퇴하는 선수가 생깁니다.</EmptyRow>}</tbody></table></div>
    </div>
  );
}
