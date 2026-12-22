// 구단 > 코칭스태프 · 영입 > 코치. 계산은 game/club.ts Coach · game/staff.ts StaffC(채용) · CoachFind(찾기)
import { useState, type ReactNode } from 'react';
import { useGame, useRedraw, type Game } from '../../game';
import { CardHead, cx, dots, EmptyRow, expandRow, Face, Flag, LazyRows, OldHtml, PageHead, Seg, Select, TeamLogo } from '../../common';

const value = (v: number) => Number.isInteger(+v) ? v : (+v).toFixed(1);

/** 코치 능력치 한 줄: 이름 · 막대 · 값 */
export function StaffStat({ label, v, note, children }: { label: string; v: number; note?: string; children?: ReactNode }) {
  const color = v >= 17 ? 'var(--gold)' : v >= 13 ? '#3fbf7f' : v >= 9 ? '#8aa0c8' : '#e2575c';
  return <div className="co-row"><span>{label}</span><div className="co-bar"><i style={{ width: Math.min(100, v / 20 * 100) + '%', background: color }} /></div><b>{value(v)}{note && <small>{note}</small>}</b>{children}</div>;
}
function TraitTags({ traits }: { traits: string[] }) {
  const { Coach } = useGame();
  return <div className="co-trs">{traits.filter(k => Coach.TRAITS[k]).map(k => <TraitTag key={k} k={k} />)}</div>;
}
export function TraitTag({ k }: { k: string }) {
  const [name, desc, , only] = useGame().Coach.TRAITS[k];
  return <span className={cx('co-tr', only && 'only')} title={desc}>{name}</span>;
}

export function StaffPage({ club }: { club: Game }) {
  const { Career, Coach, Faces, Player } = useGame(), t = club.team(), m = Career.m(), c = Coach.team(t), traits: string[] = [...c.traits];
  return (
    <div className="cr-page">
      <PageHead title="코칭스태프" sub={`${t.name} 스태프 · 능력치마다 가장 뛰어난 코치가 맡습니다 · 특성은 코치 전원 것을 모두 적용`} />
      <div className="card co-team"><CardHead title="팀 코칭" small={Coach.mine(t) ? '분업 · 헤드 코치 자리는 감독(나)이 맡습니다' : `분업 · 헤드 코치 ×${Coach.HEAD}`} />
        <div className="co-st">{Coach.STATS.map(([k, label]: [string, string]) => <StaffStat key={k} label={label} v={c[k]}><small>{c.by[k] ? c.by[k].name : '-'}</small></StaffStat>)}</div>
        {traits.length ? <TraitTags traits={traits} /> : <p className="ms-none">적용 중인 특성 없음</p>}</div>
      <div className="sf-grid">
        <div className="card sf-card me"><div className="sf-av"><OldHtml html={Faces.manager(m)} /></div><b>{m.displayName || m.name}</b><span>감독 (나)</span><small>{dots(Career.contract(m, t).from) + ' 부임'}</small></div>
        {(t.staff || []).map((s: Game) => { const [state, cls] = Player.contractState(s), lead = Coach.STATS.filter(([k]: [string]) => c.by[k] === s).map(([, l]: [string, string]) => l), own = Coach.of(s, t), head = Coach.headOf(t) === s; return (
          <div key={s.id} className="card sf-card" data-pid={s.id} onClick={() => Player.open(s.id)}><Face p={s} className="sf-photo" /><b>{s.name}</b><span>{(head ? '헤드 코치' : '코치') + (lead.length ? ` · ${lead.join('·')} 담당` : '')}</span>
            <div className="co-st">{Coach.STATS.map(([k, label]: [string, string]) => <StaffStat key={k} label={label} v={own[k]} note={head ? '→' + Math.round(own[k] * Coach.HEAD * 10) / 10 : undefined} />)}</div>
            {(own.traits || []).length > 0 && <TraitTags traits={own.traits} />}
            <small><Flag nation={s.nation} />{' ' + (s.nativeName || s.realName || '')}</small>
            <span className={cx('ct-st', cls)}>{state}</span></div>); })}
      </div>
      <Hiring t={t} />
    </div>
  );
}

/** 코치 채용: 자동 연장 · 채용 공고 · 지원자 */
function Hiring({ t }: { t: Game }) {
  const { App, Coach, Fmt, Player, Router, StaffC, UI } = useGame(), redraw = useRedraw(), [focus, setFocus] = useState('any'), s = StaffC.st();
  // 설정 › 코치 계약 자동 연장과 같은 값
  const auto = (on: boolean) => { App.state.sxAuto = on; UI.toast(on ? '코치 계약 자동 연장 켜짐' : '코치 계약 자동 연장 꺼짐 — 재계약하지 않은 코치는 계약이 끝나면 떠나요', 3500); redraw(); };
  return (
    <div className="card sx-hire"><h3>{'코치 채용 '}<small>{`${(t.staff || []).length}/${StaffC.MAX}명`}</small></h3>
      <label className="sx-auto" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0 10px', fontSize: 13, cursor: 'pointer' }}><input type="checkbox" className="sx-auto-cb" checked={App.state.sxAuto !== false} onChange={e => auto(e.target.checked)} /><span>{'코치 계약 자동 연장 '}<small className="cr-dim">(설정과 같은 항목 · 끄면 재계약하지 않은 코치는 계약이 끝나는 날 떠납니다)</small></span></label>
      {s.ad && !s.ad.done ? <p>{`채용 공고 진행 중 (${StaffC.ROLES.find((x: string[]) => x[0] === s.ad.focus)[1]}) · ${Fmt.dayLabel(s.ad.ready)}에 지원자 정리`}</p>
        : <div className="sx-post"><Select className="sx-focus" items={StaffC.ROLES} value={focus} onPick={setFocus} /><button className="btn-primary sx-go" onClick={() => { StaffC.post(focus); Router.go('club-staff'); }}>채용 공고 올리기</button></div>}
      {s.cands.length > 0 && <div className="sx-cands">{s.cands.map((c: Game, i: number) => (
        <div key={c.id} className="sx-cand"><div className="sx-ch"><b>{c.name}</b><span>{`${c.kind} · ${c.age || '-'}세`}</span></div>
          <div className="sx-st">{Coach.STATS.map(([k, label]: [string, string]) => <span key={k}><small>{label}</small><b className={c.stats[k] >= 15 ? 'hi' : ''}>{value(c.stats[k])}</b></span>)}</div>
          {c.stats.traits.length > 0 && <div className="sx-tr"><SmallTraits traits={c.stats.traits} /></div>}
          <div className="sx-ft"><span>{'요구 연봉 '}<b>{Player.money(c.ask)}</b></span><button className="btn-ghost sx-hire-btn" data-i={i} onClick={() => StaffC.hire(i)}>계약</button></div></div>))}</div>}
    </div>
  );
}
function SmallTraits({ traits, className }: { traits: string[]; className?: string }) {
  const { Coach } = useGame();
  return <>{traits.map(k => { const [name, desc] = Coach.TRAITS[k] || [k, '']; return <i key={k} className={className} title={desc}>{name}</i>; })}</>;
}

// ---------- 영입 > 코치 ----------
export function CoachFindPage({ find }: { find: Game }) {
  const { Coach, CoachMkt, Player, Roster, StaffC } = useGame(), redraw = useRedraw(), all: Game[] = find.list(), my = Roster.team(), list: Game[] = find.pick(all);
  return (
    <div className="cr-page">
      <PageHead title="코치 찾기" sub={`FA 코치는 바로 계약합니다. 다른 팀 코치는 계약 만료 ${CoachMkt.PRE_DAYS}일 전부터 사전 계약을 맺어 만료되면 데려올 수 있습니다. 우리 코칭스태프 ${(my.staff || []).length}/${StaffC.MAX}명`} />
      <div className="ch-bar"><Seg className="cf-f" data="f" items={[['all', `전체 ${all.length}`], ['fa', `FA ${all.filter(x => !x.t).length}`], ['team', `다른 팀 ${all.filter(x => x.t).length}`]]} value={find.filter} onPick={v => { find.filter = v; redraw(); }} />
        <Select className="cf-s" items={[['sum', '능력치 합 순'], ...Coach.STATS.map(([k, l]: [string, string]) => [k, l + ' 순'])] as [string, string][]} value={find.sort} onPick={v => { find.sort = v; redraw(); }} /></div>
      <div className="card rs-table-wrap" style={{ padding: 0 }}><table className="rs-table cf-table"><thead><tr><th>코치</th><th>소속</th>{Coach.STATS.map(([k, l]: [string, string]) => <th key={k} className="num">{l}</th>)}<th>특성</th><th className="num">연봉</th><th /></tr></thead>
        <tbody key={find.filter + find.sort}>{list.length ? <LazyRows items={list} slack={20} more={expandRow(list.length)} row={x => (
          <tr key={x.c.id}><td><div className="pl-cell"><Face p={x.c} /><div><b>{x.c.name}</b><small className="pl-real">{x.c.nativeName || x.c.realName || ''}</small></div></div></td>
            <td>{x.t ? <span className="fx-team"><TeamLogo team={x.t} size="xs" /><b>{x.t.short}</b>{x.head && <small className="rc-lv">헤드</small>}</span> : <span className="ct-st ok">FA</span>}</td>
            {Coach.STATS.map(([k]: [string]) => <td key={k} className="num"><b className={x.st[k] >= 16 ? 'cf-hi' : ''}>{value(x.st[k])}</b></td>)}
            <td>{(x.st.traits || []).length ? <SmallTraits className="cf-tr" traits={x.st.traits} /> : <span className="cr-dim">-</span>}</td>
            <td className="num">{Player.money(find.pay(x))}</td>
            <td>{x.t ? <OtherTeam x={x} find={find} onDone={redraw} /> : <button className="btn-primary btn-sm cf-go" data-i={all.indexOf(x)} onClick={() => find.offer(x, redraw)}>계약</button>}</td></tr>)} />
          : <EmptyRow span={9}>해당하는 코치가 없습니다.</EmptyRow>}</tbody></table></div>
    </div>
  );
}
/** 다른 팀 코치 칸: 계약 중 · 만료일 / 만료가 가까우면 사전 계약 단추 / 이미 합의했으면 합류 예정 */
function OtherTeam({ x, find, onDone }: { x: Game; find: Game; onDone: () => void }) {
  const { Fmt } = useGame(), { joins, end, open } = find.pre(x);
  if (joins) return <span className="ct-st ok" style={{ whiteSpace: 'nowrap' }}>{`사전 계약 · ${Fmt.dayLabel(joins)} 합류`}</span>;
  return <><span className="cr-dim" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{`계약 중 · ${end ? Fmt.dayLabel(end) + ' 만료' : '-'}`}</span>{open && <>{' '}<button className="btn-ghost btn-sm cf-pre" onClick={() => find.preOffer(x, onDone)}>사전 계약</button></>}</>;
}
