// 선수 · 코치 프로필 창, 은퇴 선수 창. 계산은 game/core.ts Player · game/recruit.ts PPCareer(경력 · 우승) · Retired
import { useEffect, useState, type ReactNode } from 'react';
import { useGame, useRedraw, type Game } from '../../game';
import { AttrTable, AwayTag, cx, dots, Face, FameLabel, Meter, Military, Nation, Ovr, RoleIcon, Stars, TeamLogo } from '../../common';
import { MasteryChip } from './Mastery';
import { StaffStat, TraitTag } from './Staff';

const Line = ({ label, children }: { label: string; children: ReactNode }) => <div className="pp-morale"><span>{label}</span>{children}</div>;

function Head({ color, photo, team, name, sub, tags, value }: { color?: string; photo: ReactNode; team: ReactNode; name: ReactNode; sub: ReactNode; tags: ReactNode; value?: string }) {
  return (
    <div className="pp-head" style={{ '--c': color || '#555' } as React.CSSProperties}>
      <div className="pp-photo-wrap">{photo}</div>
      <div className="pp-id"><div className="pp-team">{team}</div><h2>{name}</h2><div className="pp-sub">{sub}</div><div className="pp-tags">{tags}</div></div>
      {value != null && <div className="pp-val"><span>시장 가치</span><b>{value}</b></div>}
    </div>);
}

/** 탭 단추와 그 내용들. 한 번 연 탭은 그대로 두고 보이기만 바꾼다 */
function Tabs({ tabs, pad }: { tabs: [string, string, number, () => ReactNode][]; pad?: boolean }) {
  const [on, setOn] = useState(tabs[0]![0]), [seen, setSeen] = useState<string[]>(pad ? tabs.map(t => t[0]) : [on]);
  const pick = (k: string) => { setOn(k); setSeen(L => L.includes(k) ? L : [...L, k]); };
  return <>
    <div className="pc-tabs">{tabs.map(([k, label, n]) => <button key={k} className={cx(k === on && 'on')} data-tab={k} onClick={() => pick(k)}>{n ? label + ' ' : label}{n > 0 && <small>{n}</small>}</button>)}</div>
    {tabs.map(([k, , , body]) => <div key={k} className={cx('pc-pane', k === on && 'on')} data-tab={k} style={pad ? { padding: '16px 24px' } : undefined}>{seen.includes(k) && body()}</div>)}
  </>;
}
const cups = (career: Game, p: Game): number => career.titles(p).filter((h: Game) => career.TEAMK.includes(h.k)).length;

// ---------- 현역 ----------
export function PlayerProfile({ player, p, t, solo, close }: { player: Game; p: Game; t: Game; solo: Game; close: () => void }) {
  const { Mastery, PPCareer } = useGame(), redraw = useRedraw(), loaded = !!PPCareer.data, coach = p.role === 'COACH';
  useEffect(() => { if (!loaded) PPCareer.load().then(redraw); }, [loaded]);   // 실제 경력 자료는 처음 한 번 읽는다. 오면 탭이 생긴다
  const cl = p.level === 'cl' && t.clTeam, pool: Game[] = Mastery.pool(p.id), body = (
    <>
      <div className="pp-body">
        <div className="pp-col"><ContractInfo player={player} p={p} t={t} />{!coach && <Condition p={p} mine={player.isMine(t)} />}{solo && <SoloRank rank={solo} league={t.league} />}</div>
        <div className="pp-col">
          <Honors p={p} />
          {coach ? <CoachInfo p={p} t={t} /> : <>
            <h4>특성</h4><TraitList id={p.id} />
            <h4>{'챔피언 폭 '}<small>2024년 이후 프로 경기</small></h4>
            {pool.length ? <div className="ms-sigs pp-pool">{pool.slice(0, 8).map(e => <MasteryChip key={e.c} e={e} big />)}</div> : <p className="ms-none">프로 경기 기록이 없습니다.</p>}
            <a className="pp-link" href="#roster-mastery" onClick={close}>숙련도 자세히 →</a></>}
        </div>
      </div>
      {p.attributes && !coach && <div className="pp-attrs"><h4>{'능력치 '}<small>{`OVR ${p.ovr} · 기술 40% 운영 30% 멘탈 10% 특화 20%`}</small></h4><AttrTable attrs={p.attributes} role={p.role} /></div>}
    </>);
  return (
    <div className="pp" role="dialog" aria-modal="true">
      <button className="pp-x" aria-label="닫기" onClick={close}>×</button>
      <Head color={t.color} value={player.money(player.value(p, t))}
        photo={<><Face p={p} className="pp-photo" /><button className="pp-photo-edit" title="사진 바꾸기 (이미지 주소 · 파일)" onClick={() => player.changePhoto(p, close)}>사진 바꾸기</button></>}
        team={<><TeamLogo team={cl ? { ...cl, color: t.color } : t} size="xs" /><span>{cl ? cl.name : p.level === 'academy' ? t.name + ' 아카데미' : t.name}</span>{p.sub && <i className="sub-tag">후보</i>}</>}
        name={<><Ovr p={p} size="xl" />{p.name}{!coach && <AwayTag p={p} />}</>}
        sub={<>{p.made && <span className="pp-made" title="실제 2군 데이터가 없어 게임이 만든 선수입니다">가상 선수</span>}{(p.made ? ' ' : '') + (p.nativeName || p.realName || '') + (p.realName && p.nativeName ? ` · ${p.realName}` : '')}</>}
        tags={<>{coach ? <span className="ch-tag">코칭스태프</span> : <RoleIcon role={p.role} label />}<Nation nation={p.nation} />{!!p.age && <span>{`${p.age}세`}</span>}</>} />
      {loaded ? <Tabs tabs={[['prof', '프로필', 0, () => body], ['car', '팀 경력', 0, () => <CareerLine rows={PPCareer.rows(p, t)} />], ['cup', '우승 경력', cups(PPCareer, p), () => <Trophies p={p} />]]} /> : body}
      <Buttons player={player} p={p} t={t} close={close} />
    </div>
  );
}

function ContractInfo({ player, p, t }: { player: Game; p: Game; t: Game }) {
  const { Contract, Fame, Persona } = useGame(), c = Contract.of(p, t), [state, cls] = player.contractState(p), coach = p.role === 'COACH', hired = !p.free && !coach;
  const stance = hired && Persona.stance(p, t), days = player.days(p);
  return <>
    <h4>계약</h4>
    <dl className="cr-dl">
      <dt>소속</dt><dd>{t.name + (t.league ? ` (${t.league})` : '')}</dd>
      <dt>계약 만료</dt><dd>{Contract.label(c) + ' '}<span className={cx('ct-st', cls)}>{state}</span></dd>
      <dt>연봉</dt><dd>{player.money(player.salary(p, t)) + ' 원'}</dd>
      {hired && <><dt>계약 종류</dt><dd>{Contract.clauseText(c)}</dd></>}
      {stance && days != null && days <= 365 && <><dt>재계약 입장</dt><dd>{Persona.stanceText(stance)}</dd></>}
      {!coach && <><dt>평판</dt><dd><FameLabel p={p} />{Fame.icon(p) && <>{' '}<span className="ch-tag">종목 간판</span></>}</dd></>}
      <dt>생년월일</dt><dd>{p.birthdate ? dots(p.birthdate) : '-'}</dd>
      {p.military && <><dt>병역</dt><dd><Military p={p} /></dd></>}
    </dl></>;
}

/** 상태 · 평가 · 계약 성향. mine: 우리 선수면 코치진이, 아니면 스카우트가 본 값 */
function Condition({ p, mine }: { p: Game; mine: boolean }) {
  const { Attributes, Persona, Rel, Roster, Squad } = useGame(), st = Roster.status(p), [morale, cls] = Roster.MORALE[st.morale], kind = Persona.of(p).label;
  return <>
    <h4>상태</h4>
    <Meter label="컨디션" value={st.condition} />
    <Line label="사기"><b className={cx('morale', cls)}>{morale}</b></Line>
    {mine && <Line label="감독과의 관계"><b>{Rel.word(p.id)}</b></Line>}
    <Line label="최근 폼"><span className="form-pts">{st.form.map((v: string, i: number) => <i key={i} className={Roster.formCls(v)}>{v}</i>)}</span></Line>
    {p.pa != null && <>
      <h4>{'평가 '}<small>{mine ? '코치진 평가' : '스카우트 추정'}</small></h4>
      <Line label="현재 기량"><b><Stars n={Attributes.stars(p.ca)} />{' '}<small>{`OVR ${p.ovr}`}</small></b></Line>
      <Line label="잠재력"><b><Stars n={Attributes.stars(p.pa)} />{' '}<small>{`최고 OVR ${Squad.potRange(p, !mine)} 예상`}</small></b></Line></>}
    <h4>{'계약 성향 '}<small>{mine ? '코치진 평가' : '스카우트 보고'}</small></h4><p className="pp-line">{kind && <b>{kind}</b>}{(kind ? ' — ' : '') + Persona.line(p)}</p></>;
}
function SoloRank({ rank, league }: { rank: Game; league: string }) {
  const { SoloQ } = useGame();
  return <><h4>솔랭</h4><p className="pp-line">{SoloQ.SERVER[league] + ' 서버 '}<b>{rank.rank + '위'}</b>{` · ${rank.lpNow.toLocaleString()} LP · 승률 ${SoloQ.wr(rank)}%`}</p></>;
}
function Honors({ p }: { p: Game }) {
  const L: Game[] = useGame().Awards.of(p.id);
  return L.length > 0 && <><h4>수상 경력</h4><div className="aw-hon">{L.slice(0, 12).map((h, i) => <span key={i} className={cx('aw-chip', h.k)}>{h.label}</span>)}{L.length > 12 && <small>{`외 ${L.length - 12}개`}</small>}</div></>;
}
function TraitList({ id }: { id: string }) {
  const L: Game[] = useGame().Traits.of(id);
  return L.length ? <ul className="tr-list">{L.map((t, i) => <li key={i}><i>{t.icon}</i><div><b>{t.name}</b><span>{t.desc}</span></div></li>)}</ul> : <p className="ms-none">특별한 특성이 없습니다.</p>;
}
function CoachInfo({ p, t }: { p: Game; t: Game }) {
  const { Coach } = useGame(), c = Coach.of(p, t), head = Coach.headOf(t) === p, traits: string[] = (c.traits || []);
  return <>
    <h4>코칭 정보</h4>
    <div className="co-st">{Coach.STATS.map(([k, label]: [string, string]) => <StaffStat key={k} label={label} v={c[k]} note={head ? '→' + Math.round(c[k] * Coach.HEAD * 10) / 10 : undefined} />)}</div>
    {traits.length ? traits.filter(k => Coach.TRAITS[k]).map(k => <p key={k} className="pp-line"><TraitTag k={k} />{' ' + Coach.TRAITS[k][1]}</p>) : <p className="ms-none">특성 없음</p>}</>;
}

/** 맨 아래 단추: 우리 선수면 휴가 · 이동 · 면담 · 해지 · 재계약, 다른 팀 선수면 문의 · 사전 계약 · 트레이드 · 영입. 다른 창을 열면 프로필은 닫는다 (사인 뒤 예전 정보가 뒤에 남지 않게) */
function Buttons({ player, p, t, close }: { player: Game; p: Game; t: Game; close: () => void }) {
  const { Away, Contract, Fantasy, Fmt, Loan, Meet, Mutual, Neg, Router, Squad, StaffC, Trade } = useGame();
  const mine = player.isMine(t), coach = p.role === 'COACH', academy = p.gen && p.level === 'academy', then = (f: () => void) => () => { close(); f(); }, reopen = then(() => player.open(p.id)), moved = then(() => Router.go(Router.current()));
  const left = !p.free && !coach && !mine && !academy ? Neg.Pre.left(p, t) : null, buyout = Contract.of(p, t).buyout, rest = mine && !coach ? Away.on(p.id) : null;
  return (
    <div className="pp-foot">
      {mine && coach && <button className="btn-ghost" onClick={() => StaffC.fire(p)}>해임</button>}
      {mine && !coach && (rest ? rest.kind === 'leave' && <button className="btn-ghost" title={`${rest.why} · ${Fmt.dayLabel(rest.to)}까지. 복귀시키면 관계가 떨어집니다`} onClick={() => { Away.recall(p.id); reopen(); }}>휴가 중 — 빨리 복귀시키기</button>
        : <button className="btn-ghost" title="이틀 쉬게 합니다 (공식전 전날까지)" onClick={() => { if (Away.rest(p)) reopen(); }}>휴가 주기</button>)}
      {left != null && left <= Neg.Pre.WIN && <button className="btn-primary pp-pre" onClick={then(() => Neg.open(p.id, 'pre'))}>사전 계약 협상</button>}
      {!p.free && !coach && !mine && !academy && <button className="btn-ghost pp-inq" onClick={then(() => Neg.Inq.ask(p.id))}>관심 문의</button>}
      {mine && !coach && <>
        <span className="pp-mv" data-pid={p.id}>{Squad.actions(p).map(([to, label, main]: [string, string, boolean]) => <button key={to} className={cx(main ? 'btn-primary' : 'btn-ghost', 'btn-sm')} data-mv={to} onClick={() => Squad.act(p, to, moved)}>{label}</button>)}{Loan.can(p) && <button className="btn-ghost btn-sm" data-loan={p.id} onClick={() => Loan.ask(p, moved)}>임대</button>}</span>
        <button className="btn-ghost pp-meet" onClick={then(() => Meet.open(p.id))}>면담</button><button className="btn-ghost pp-mutual" title="양쪽이 모두 동의해야 해지됩니다" onClick={then(() => Mutual.ask(p))}>상호 해지</button></>}
      <button className="btn-ghost pp-list" onClick={() => { player.toggleShortlist(p.id); reopen(); }}>{player.shortlist().includes(p.id) ? '관심 목록에서 빼기' : '관심 목록에 추가'}</button>
      {Fantasy.on() ? null
        : !mine && academy ? <button className="btn-primary pp-poach" onClick={then(() => Squad.poach(p.id))}>유망주 영입 제안</button>
          : mine ? <button className="btn-primary pp-talk" onClick={then(() => player.contractModal(p.id))}>재계약 협상</button>
            : p.free || player.days(p) < 0 ? <button className="btn-primary pp-ask" onClick={then(() => player.inquiryModal(p.id))}>계약 협상</button>
              : <>{!coach && <button className="btn-ghost pp-trade" onClick={then(() => Trade.propose(p.id))}>트레이드 제안</button>}
                {buyout ? <button className="btn-primary pp-ask" onClick={then(() => player.inquiryModal(p.id))}>{`바이아웃 영입 (${player.money(buyout)})`}</button> : <button className="btn-ghost pp-ask" title="바이아웃 조항이 없는 선수입니다" onClick={then(() => player.inquiryModal(p.id))}>영입 문의</button>}</>}
    </div>);
}

// ---------- 경력 ----------
function CareerLine({ rows }: { rows: Game[] }) {
  const { PPCareer } = useGame();
  if (!rows.length) return <p className="ms-none">팀 경력이 없습니다.</p>;
  const initials = (name: string) => (name || '?').replace(/[^A-Za-z0-9가-힣 ]/g, '').split(' ').filter(Boolean).map(w => w[0]).join('').slice(0, 3).toUpperCase() || '?';
  return <>
    <div className="pc-tl">{rows.map((r, i) => (
      <div key={i} className={cx('pc-row', r.now && 'now')}><i className="pc-dot" />
        <div className="pc-logo">{r.t ? <TeamLogo team={r.t} size="sm" /> : <span className="team-badge sm" style={{ '--c': '#2a3758' } as React.CSSProperties}>{initials(r.name)}</span>}</div>
        <div className="pc-main"><b>{r.sub || (r.t ? r.t.name : r.name || '알 수 없음')}</b><span>{`${r.from ? PPCareer.ym(r.from) : '게임 시작 전'} ~ ${r.now ? '현재' : PPCareer.ym(r.to)}${r.t && r.t.league ? ` · ${r.t.league}` : ''}`}</span></div>
        <div className="pc-side"><b>{PPCareer.yrs(r.from, r.to)}</b>{r.now ? <em className="g">소속</em> : r.how && <em>{r.how}</em>}</div></div>))}</div>
    <p className="pc-note">게임 시작 전 경력: Leaguepedia 기록 · 2군·아카데미 포함</p></>;
}
/** 우승 경력: 팀 우승은 대회마다 묶어서, 아래에 연도별로 전부 */
function Trophies({ p }: { p: Game }) {
  const { PPCareer: C } = useGame(), L: Game[] = C.titles(p);
  if (!L.length) return <div className="pc-empty"><b>🏆</b><span>아직 우승 기록이 없습니다.</span><small>게임에서 우승하면 여기에 쌓입니다.</small></div>;
  const by = new Map<string, Game[]>(); L.filter(h => C.TEAMK.includes(h.k)).forEach(h => { const k = C.gname(h.label); by.set(k, [...(by.get(k) || []), h]); });
  const cases = [...by].sort((a, b) => C.TEAMK.indexOf(a[1][0].k) - C.TEAMK.indexOf(b[1][0].k) || b[1].length - a[1].length);
  return <>
    {cases.length > 0 && <div className="pc-case">{cases.map(([name, hs]) => <div key={name} className={cx('pc-cup', hs[0].k)}><i>{C.ICON[hs[0].k]}</i><b>{name}</b><span>{'×' + hs.length}</span></div>)}</div>}
    <h4>연도별 기록</h4>
    <div className="pc-list">{L.map((h, i) => { const tt = h.team && C.team(h.team); return <div key={i} className={cx('pc-li', h.k)}><span>{h.y}</span><i>{C.ICON[h.k] || '·'}</i><b>{h.label}</b><em>{tt ? tt.short : h.teamName || ''}</em></div>; })}</div></>;
}

// ---------- 은퇴 ----------
export function RetiredProfile({ x, p, t, why, close }: { x: Game; p: Game; t: Game; why: string; close: () => void }) {
  const { Fmt, PPCareer } = useGame();
  return (
    <div className="pp" role="dialog" aria-modal="true">
      <button className="pp-x" aria-label="닫기" onClick={close}>×</button>
      <Head color={t && t.color} photo={<Face p={p} className="pp-photo" />}
        team={<><span className="ct-st fa">은퇴</span><span>{`${x.date ? Fmt.dayLabel(x.date) : ''} · ${why}`}</span></>}
        name={<>{!!x.ovr && <Ovr p={x} size="xl" />}{x.name}</>} sub={x.nativeName || x.realName || ''}
        tags={<>{x.role && <RoleIcon role={x.role} label />}{x.nation && <Nation nation={x.nation} />}{!!x.age && <span>{`은퇴 때 ${x.age}세`}</span>}</>} />
      <Tabs pad tabs={[['car', '팀 경력', 0, () => <CareerLine rows={PPCareer.rows(p, null)} />], ['cup', '우승 경력', cups(PPCareer, p), () => <Trophies p={p} />]]} />
      <div className="pp-foot"><span className="cr-dim" style={{ fontSize: 12 }}>{`마지막 소속: ${t ? x.sub || t.name : 'FA'}${x.birthdate ? ` · 생년월일 ${dots(x.birthdate)}` : ''}`}</span></div>
    </div>
  );
}
