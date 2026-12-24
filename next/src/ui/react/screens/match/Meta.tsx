// 경기 › 메타: 상태 바 · 티어 / 기록 / 패치 노트 탭 · 주목할 흐름. 계산과 고른 값(tab · lg · scope · role · sort · sel)은 ui/pages/meta.ts MetaView
//   티어는 '우리 팀이 인식하는 메타'(분석력에 따라 실제보다 늦다), 기록은 실제 공식전 픽 · 밴 · 승률
import { Component, type ReactNode } from 'react';
import { useGame, useRedraw, type Game } from '../../game';
import { ChampIcon, cx, RoleIcon, useChampName } from '../../common';

const TABS: [string, string][] = [['tier', '티어'], ['rec', '기록'], ['notes', '패치 노트']];

/** 한 부분이 오류가 나도 화면 전체가 멈추지 않게 (예전: 이전 화면이 그대로 남았음) */
class Safe extends Component<{ what: string; children: ReactNode }, { bad: boolean }> {
  override state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  override componentDidCatch(e: unknown) { console.error('[meta] ' + this.props.what, e); }
  override render() { return this.state.bad ? <p className="ms-none">{`'${this.props.what}' 부분을 불러오지 못했습니다.`}</p> : this.props.children; }
}

export function MetaPage({ meta }: { meta: Game }) {
  const redraw = useRedraw(), set = (change: Game) => { Object.assign(meta, change); redraw(); };
  return (
    <div className="cr-page mv-page"><Safe what="상태 바"><Status onPreview={v => set({ tab: 'notes', sel: v })} /></Safe>
      <div className="mv-grid"><div className="card mv-main"><div className="mv-tabs">{TABS.map(([k, label]) => <button key={k} className={meta.tab === k ? 'on' : ''} data-tab={k} onClick={() => set({ tab: k })}>{label}</button>)}</div>
        <div className="mv-body"><Safe key={meta.tab} what="내용">{meta.tab === 'rec' ? <Records meta={meta} set={set} /> : meta.tab === 'notes' ? <Notes meta={meta} set={set} /> : <Tiers meta={meta} />}</Safe></div></div><Safe what="주목할 흐름"><Trends meta={meta} /></Safe></div></div>
  );
}

function Status({ onPreview }: { onPreview: (v: string) => void }) {
  const { Clock, Fmt, Meta2, Patch, Roster } = useGame(), S = Patch.st(), st = Patch.state(), last = S.list.at(-1), since = last ? Fmt.daysBetween(last.date, Clock.today()) : null, next = S.next;
  const chip = (cls: string, text: string) => <span className={'mv-chip ' + cls}>{text}</span>;
  return (
    <div className="card mv-bar">
      <div className="mv-cur"><small>현재 패치</small><b>{Patch.cur()}</b><span>{last ? `${Fmt.dayLabel(last.date)} 적용${last.big ? ' · 프리시즌' : ''}` : '시즌 기본 메타'}</span></div>
      <div className="mv-chips">
        {since != null && since < 12 ? chip('warm', `메타 정립 중 · ${since}일째`) : chip('', '메타 안정')}
        {st.wLock ? chip('lock', `월즈 패치 — ${st.wLock.name} 종료까지 고정`) : st.lock ? chip('lock', `${st.lock.short || st.lock.name} 기간 패치 고정`) : null}
        {next ? <button className="mv-chip next" data-pv="1" onClick={() => onPreview(next.v)}>{`다음 패치 ${next.v} · D-${Fmt.daysBetween(Clock.today(), next.date)} · 예고 보기`}</button>
          : st.next && !st.wLock ? chip('', `다음 패치 D-${st.days}${st.next.worlds ? ' (월즈 패치)' : ''}`) : st.wLock ? null : chip('', '올해 패치 끝')}
        {chip('iq', `분석력 ${Math.round(Meta2.iq(Roster.team()) * 100)}`)}
      </div>
    </div>
  );
}

const RANK: Record<string, number> = { S: 0, A: 1, B: 2, C: 3 };
function Tiers({ meta }: { meta: Game }) {
  const { Champions, G, Meta2 } = useGame(), name = useChampName(), all = meta.roleTiers(), before = Meta2.st().snap || {};
  return <>
    <p className="mv-note">우리 팀(코칭스태프 · 분석관)이 보는 지금 메타입니다. 실제 강도보다 늦게 따라가며, 분석력이 높을수록 빨리 맞춥니다.</p><p className="mv-note"><small>▲▼: 지난 패치 직전과 비교</small></p>
    <div className="mv-tiers">{G.ROLES.map((r: string) => (
      <div key={r} className="mv-role"><h4><RoleIcon role={r} label />{' ' + G.ROLE_KO[r]}</h4>{Object.keys(RANK).map(tier => {
        const list: Game[] = all[r].filter((x: Game) => x.t === tier);
        return list.length > 0 && (
          <div key={tier} className="mv-trow"><i className={'mt-tier t' + tier}>{tier}</i><div className="mv-ics">{list.map(x => {
            const old = before[x.c + '@' + r], move = old ? RANK[old]! - RANK[tier]! : 0, ch = Champions.byId[x.c];
            return <span key={x.c} className={cx('mv-ic', x.hot && 'hot', x.sec && 'sec')} title={name(x.c) + (x.sec ? ' — 우리만 아는 숨은 카드' : x.hot ? ' — 떠오르는 픽' : '')}>{ch && <img src={ch.icon} alt="" loading="lazy" />}{move !== 0 && <em className={move > 0 ? 'up' : 'dn'}>{move > 0 ? '▲' : '▼'}</em>}{x.hot && <em className="fire">🔥</em>}{x.sec && <em className="fire">🔒</em>}</span>;
          })}</div></div>);
      })}</div>))}</div>
  </>;
}

const pct = (a: number, b: number) => b ? Math.round(a / b * 1000) / 10 + '%' : '-';
const SORT: Record<string, (x: Game) => number> = { pb: x => x.p + x.b, p: x => x.p, b: x => x.b, w: x => x.p >= 3 ? x.w / x.p : -1 };
type TabProps = { meta: Game; set: (change: Game) => void };
function Records({ meta, set }: TabProps) {
  const { G, Meta2, Patch, Roster } = useGame(), name = useChampName(), my = Roster.team();
  meta.lg ||= ['LCK', 'LPL', 'LEC', 'LCS'].includes(my && my.league) ? my.league : 'LCK';
  const { games, list } = Meta2.table(meta.lg, meta.scope), key = SORT[meta.sort]!;
  const rows: Game[] = list.filter((x: Game) => meta.role === 'ALL' || x.role === meta.role).sort((a: Game, b: Game) => key(b) - key(a)).slice(0, 40);
  const seg = (k: string, items: [string, string][]) => <div className="mv-seg">{items.map(([v, label]) => <button key={v} className={meta[k] === v ? 'on' : ''} {...{ ['data-' + k]: v }} onClick={() => set({ [k]: v })}>{label}</button>)}</div>;
  const th = (k: string, label: string) => <th className={cx('num mv-sort', meta.sort === k && 'on')} data-sort={k} onClick={() => set({ sort: k })}>{label}</th>;
  return <>
    <div className="mv-filters">
      {seg('lg', [...['LCK', 'LPL', 'LEC', 'LCS'].map((l): [string, string] => [l, l]), ['INTL', '국제전'], ['ALL', '전체']])}
      {seg('scope', [['patch', `이번 패치 ${Patch.cur()}`], ['season', '이번 시즌']])}
      {seg('role', [['ALL', '전체'], ...G.ROLES.map((r: string) => [r, G.ROLE_KO[r]!] as [string, string])])}
    </div>
    <p className="mv-note">{`공식전 ${games}세트 기록${games < 10 ? ' — 아직 표본이 적습니다' : ''}. 픽밴률 = (픽 + 밴) ÷ 세트 수.`}</p>
    {rows.length ? <div className="rs-table-wrap"><table className="rs-table mv-table"><thead><tr><th>챔피언</th><th>포지션</th>{th('pb', '픽밴률')}{th('p', '픽')}{th('b', '밴')}{th('w', '승률')}</tr></thead><tbody>
      {rows.map(x => { const won = x.w / x.p; return (
        <tr key={x.c + '@' + x.role}><td><div className="ms-c"><ChampIcon id={x.c} />{name(x.c)}{Meta2.sl(x.c, x.role) && <>{' '}<small className="mv-hot">🔥</small></>}</div></td><td>{x.role && <RoleIcon role={x.role} />}</td><td className="num"><b>{pct(x.p + x.b, games)}</b></td>
          <td className="num">{x.p + ' '}<small>{pct(x.p, games)}</small></td><td className="num">{x.b + ' '}<small>{pct(x.b, games)}</small></td><td className={cx('num', x.p >= 3 && (won >= .55 ? 'mv-g' : won <= .45 && 'mv-r'))}>{x.p ? pct(x.w, x.p) : '-'}</td></tr>); })}
    </tbody></table></div> : <p className="ms-none">아직 이 조건의 공식전 기록이 없습니다.</p>}
  </>;
}

function Tags({ x }: { x: Game }) {
  return <>{x.pre && <i className="mv-tag pre">예고</i>}{x.big && <i className="mv-tag big">프리시즌</i>}{x.worlds && <i className="mv-tag w">월즈</i>}</>;
}
function Notes({ meta, set }: TabProps) {
  const { Fmt, Patch } = useGame(), S = Patch.st(), list: Game[] = [...(S.next ? [{ ...S.next, pre: true }] : []), ...S.list.slice().reverse()];
  if (!list.length) return <p className="ms-none">아직 패치가 없습니다. {Patch.real() ? '곧 첫 패치가 나옵니다.' : '첫 패치는 프리시즌(스토브리그 4주 차)에 나옵니다.'}</p>;
  const cur = list.find(x => x.v === meta.sel) || list[0], CH: Game[] = Patch.changesOf(cur), down = CH.filter(x => x.d < 0), up = CH.filter(x => x.d > 0), mid = CH.filter(x => !x.d);
  return (
    <div className="mv-notes">
      <div className="mv-plist">{list.map(x => <button key={x.v} className={x === cur ? 'on' : ''} data-sel={x.v} onClick={() => set({ sel: x.v })}><b>{x.v}</b><Tags x={x} /><small>{`${Fmt.dayLabel(x.date)} · ${Patch.changesOf(x).length}건`}</small></button>)}</div>
      <div className="mv-pdet"><h3>{`패치 ${cur.v} `}<Tags x={cur} /></h3><p className="mv-note">{(cur.pre ? `${Fmt.dayLabel(cur.date)} 적용 예정입니다. 내용은 바뀌지 않습니다.` : `${Fmt.dayLabel(cur.date)} 적용`) + (cur.worlds ? ' · 월드 챔피언십이 이 패치로 치러집니다.' : '')}</p>
        {down.length > 0 && <><h4 className="mv-h dn">{`하향 ${down.length}`}</h4>{down.map((x: Game, i: number) => <Change key={cur.v + i} x={x} />)}</>}
        {up.length > 0 && <><h4 className="mv-h up">{`상향 ${up.length}`}</h4>{up.map((x: Game, i: number) => <Change key={cur.v + i} x={x} />)}</>}
        {mid.length > 0 && <><h4 className="mv-h">{`조정 ${mid.length}`}</h4>{mid.map((x: Game, i: number) => <Change key={cur.v + i} x={x} />)}</>}</div>
    </div>
  );
}
function Change({ x }: { x: Game }) {
  const { G, Patch } = useGame(), name = useChampName(), lines: Game[] = x.lines || (x.txt ? [{ txt: x.txt }] : []);
  return (
    <div className={cx('mv-chg', x.d > 0 ? 'up' : x.d < 0 && 'dn')}><ChampIcon id={x.c} /><div><b>{name(x.c) + ' '}<span>{(x.d > 0 ? '상향' : x.d < 0 ? '하향' : '조정') + (x.big ? ' (대폭)' : '') + (x.sleeper ? ` · ${G.ROLE_KO[x.sleeper]}` : '')}</span></b>
      <ul>{lines.map((l, i) => <li key={i}>{l.txt}</li>)}</ul><p>{Patch.noteOf(x)}</p></div></div>
  );
}

function Trends({ meta }: { meta: Game }) {
  const { G } = useGame(), name = useChampName(), { rising, hint, last, impact } = meta.trends();
  const row = (key: string | number, c: string, title: string, small: ReactNode, cls?: string) => <div key={key} className="mv-ris"><ChampIcon id={c} /><b>{title}</b><small className={cls}>{small}</small></div>;
  return (
    <div className="card mv-side"><div className="card-head"><h3>주목할 흐름</h3></div>
      <h4>떠오르는 픽</h4>{rising.length ? rising.map((x: Game, i: number) => row(i, x.c, (x.role ? G.ROLE_KO[x.role] + ' ' : '') + name(x.c), (x.hot ? '🔥 ' : '') + x.why)) : <p className="mv-note">아직 눈에 띄는 변화가 없습니다.</p>}
      <h4>분석관 리포트</h4>
      {hint === 'low' ? <p className="mv-note">분석력이 낮아 리포트가 없습니다. 통찰력 코치를 영입하거나 분석관 출신 감독이면 받아볼 수 있습니다.</p>
        : hint === 'none' ? <p className="mv-note">특이 동향 없음 — 지금 메타는 대부분 드러나 있습니다.</p>
        : <p className="mv-rep">"솔랭 상위권과 해외 스크림에서 <b>{`${G.ROLE_KO[hint.r]} ${name(hint.c)}`}</b> 얘기가 조금씩 나옵니다. 확실하진 않지만 지켜볼 만합니다."</p>}
      <h4>{'우리 팀 영향 '}<small>{last ? '패치 ' + last.v : ''}</small></h4>{impact.length ? impact.slice(0, 6).map(({ p, x }: Game, i: number) => row(i, x.c, p.name, `${name(x.c)} ${x.d > 0 ? '▲ 상향' : x.d < 0 ? '▼ 하향' : '조정'}`, x.d > 0 ? 'mv-g' : x.d < 0 ? 'mv-r' : undefined)) : <p className="mv-note">주전의 주력 챔피언은 이번 패치에서 바뀌지 않았습니다.</p>}
    </div>
  );
}
