// 경기 › 대회: 개요 · 순위(스위스) · 대진표 · 일정과 결과 · 선수 통계. 계산과 고른 값(id · tab)은 ui/pages/event.ts EventPage
import { Fragment } from 'react';
import { useGame, useRedraw, type Game } from '../../game';
import { CardHead, cx, goodBad, HeadStats, Seg, signed, TeamLogo, TeamTag } from '../../common';

const md = (t: string) => t.slice(5, 10).replace('-', '.');
type Props = { page: Game; ev: Game; d: Game };

export function EventPage({ page }: { page: Game }) {
  const { Clock, Schedule } = useGame(), redraw = useRedraw();
  if (!page.ev()) page.id = page.pick();
  const ev = page.ev(); if (!ev) return <div className="card fx-empty"><b>대회를 찾을 수 없습니다</b></div>;
  const d = page.data(ev), { ms, done, ko, group } = d, champ = page.champion(ev);
  const tabs: [string, string][] = [['over', '개요'], ...(group.length ? [['table', page.swiss(ev) ? '스위스' : '순위'] as [string, string]] : []), ...(ko.length ? [['bracket', '대진표'] as [string, string]] : []), ['games', '일정 · 결과'], ['stats', '선수 통계']];
  if (!tabs.some(t => t[0] === page.tab)) page.tab = 'over';
  const [from, to] = page.span(ev, ms), state = to < Clock.today() || (done.length && done.length === ms.length) ? '종료' : from <= Clock.today() ? '진행 중' : '예정';
  const Body = { over: Overview, table: page.swiss(ev) ? Swiss : Tables, bracket: Bracket, games: Games, stats: Tops }[page.tab as 'over']!;
  return (
    <div className="cr-page">
      <div className="card rs-head ev-head">
        <div className="rs-title"><h2>{ev.label + ' '}<small className={cx('ev-st', state === '진행 중' && 'on')}>{state}</small></h2><span>{`${Schedule.KIND[ev.kind][0]} · ${md(from)} – ${md(to)} · ${page.format(ev, ms)}`}</span></div>
        <HeadStats items={[['치른 경기', `${done.length} / ${ms.length}`], ...(champ ? [['우승', page.T(champ).short] as [string, string]] : [])]} />
      </div>
      <div className="ch-bar"><Seg className="ev-tabs" data="k" items={tabs} value={page.tab} onPick={k => { page.tab = k; redraw(); }} /><Picker page={page} ev={ev} onPick={id => { page.id = id; page.tab = 'over'; redraw(); }} /></div>
      <div className="ev-body"><Body key={ev.id + page.tab} page={page} ev={ev} d={d} /></div>
    </div>
  );
}

/** 대회 고르기: 이번 · 지난 시즌, 리그별로 */
function Picker({ page, ev, onPick }: { page: Game; ev: Game; onPick: (id: string) => void }) {
  return <select className="ch-sort ev-pick" aria-label="대회 선택" value={ev.id} onChange={e => onPick(e.target.value)}>{page.choices().map(([label, list]: [string, Game[]]) => <optgroup key={label} label={label}>{list.map(e => <option key={e.id} value={e.id}>{e.label}</option>)}</optgroup>)}</select>;
}

function Team({ page, id, className }: { page: Game; id?: string | null; className?: string }) {
  const t = page.T(id);
  return t ? <TeamTag team={t} className={className} /> : <Unknown className={className}>미정</Unknown>;
}
const Unknown = ({ className, children }: { className?: string; children: string }) => <span className={cx('fx-team tbd', className)}><i className="fx-tbd">?</i><b>{children}</b></span>;

/** 경기 한 줄. 치른 경기를 누르면 세트별 리포트 */
function Match({ page, m }: { page: Game; m: Game }) {
  const { CompResults } = useGame(), r = page.rec(m), side = (k: 1 | 2) => cx(k === 1 ? 'l' : 'r', r && (r.w === k ? 'cr-win' : 'cr-lose'));
  return (
    <div className={cx('fx-row compact cr-row', r && 'played')} data-mid={r ? m.id : undefined} onClick={r ? () => CompResults.report(m.id) : undefined}><span className="fx-time num">{md(m.t)}</span>
      <div className="fx-vs"><Team page={page} id={r ? r.t1 : m.t1} className={side(1)} />{r ? <b className="fx-score">{`${r.s1} : ${r.s2}`}</b> : <i>vs</i>}<Team page={page} id={r ? r.t2 : m.t2} className={side(2)} /></div></div>
  );
}

function Overview({ page, ev, d: { ms, done, my } }: Props) {
  const { Fmt } = useGame(), teams = [...new Set<string>(ms.flatMap((m: Game) => [m.t1, m.t2]).filter(Boolean))], groups: Record<string, string[]> | null = page.cupGroups(ev);
  const next = ms.find((m: Game) => !page.rec(m) && m.t1 && m.t2), last: Game[] = [...done].reverse().slice(0, 5), past = page.past(ev).slice(0, 4), champ = page.champion(ev);
  const list = (ids: string[]) => <div className="ev-teams">{ids.map(id => <Team key={id} page={page} id={id} />)}</div>;
  return (
    <div className="cr-grid">
      <div className="card"><CardHead title="대회 정보" /><ul className="op-notes">
        <li>기간 <b>{page.span(ev, ms).map((d: string) => Fmt.dayLabel(d)).join(' ~ ')}</b></li>
        <li>방식 <b>{page.format(ev, ms)}</b></li>
        <li>참가 팀 <b>{teams.length || '미정'}</b>{teams.includes(my) && <>{' · '}<em className="ev-mine">우리 팀 참가</em></>}</li>
        {champ && <li>우승 <Team page={page} id={champ} /></li>}
        {past.length > 0 && <li>역대 우승 (이 커리어) {past.map(([y, id]: [number, string], i: number) => <Fragment key={y}>{(i ? ' · ' : '') + y + ' '}<Team page={page} id={id} /></Fragment>)}</li>}
      </ul>{groups ? Object.entries(groups).map(([name, ids]) => <Fragment key={name}><h4 className="op-cap">{name + ' '}<small>{'주장 ' + ((page.T(ids[0]) || {}).short || '')}</small></h4>{list(ids)}</Fragment>) : teams.length > 0 && list(teams)}</div>
      <div className="card"><CardHead title="최근 결과 · 다음 경기" />
        {last.length ? last.map(m => <Match key={m.id} page={page} m={m} />) : <p className="ms-none">아직 치른 경기가 없습니다.</p>}
        {next && <><h4 className="op-cap">다음 경기</h4><Match page={page} m={next} /></>}
      </div>
    </div>
  );
}

/** 스위스: 전적별 묶음 */
function Swiss({ page, d: { group, my } }: Props) {
  const by: Record<string, Game[]> = {}; page.rows(group).forEach((x: Game) => (by[`${x.w}-${x.l}`] ||= []).push(x));
  const list = Object.entries(by).map(([k, l]) => ({ k, l, w: l[0].w, lost: l[0].l })).sort((a, b) => b.w - a.w || a.lost - b.lost);
  return <div className="ev-swiss">{list.map(({ k, l, w, lost }) => <div key={k} className={cx('card ev-sw', w >= 3 ? 'up' : lost >= 3 && 'out')}><CardHead title={k} small={w >= 3 ? '진출' : lost >= 3 ? '탈락' : ''} />{l.map(x => <div key={x.id} className={cx('ev-swr', x.id === my && 'mine')}><Team page={page} id={x.id} /></div>)}</div>)}</div>;
}

/** 풀리그 · 그룹 순위 */
function Tables({ page, ev, d: { group, my } }: Props) {
  const all: Game[] = page.rows(group), cup: Record<string, string[]> | null = page.cupGroups(ev);
  const of = (x: Game) => cup && Object.keys(cup).find(name => cup[name]!.includes(x.id)) || x.g;   // LCK컵: 그룹 드래프트로 나뉜 바론 · 장로 그룹
  const groups = [...new Set<string>(all.map(of).filter(Boolean))];
  const table = (list: Game[]) => (
    <div className="card rs-table-wrap" style={{ padding: 0 }}><table className="rs-table st-table"><thead><tr><th className="num">#</th><th>팀</th><th className="num">승</th><th className="num">패</th><th className="num">세트 득실</th></tr></thead>
      <tbody>{list.map((x, i) => <tr key={x.id} className={cx(x.id === my && 'mine')}><td className="num"><b>{i + 1}</b></td><td><Team page={page} id={x.id} /></td><td className="num">{x.w}</td><td className="num">{x.l}</td><td className={cx('num', goodBad(x.sw - x.sl))}>{signed(x.sw - x.sl)}</td></tr>)}</tbody></table></div>);
  const stages: [string, Game[]][] | null = page.stages(ev, group);   // 레거시 국제대회: 조별 · 럼블 순위를 따로
  if (stages) return <>{stages.map(([name, list]) => <Fragment key={name}><h4 className="op-cap">{name}</h4>{table(list)}</Fragment>)}</>;
  return groups.length > 1 ? <>{groups.map(name => <Fragment key={name}><h4 className="op-cap">{name}</h4>{table(all.filter(x => of(x) === name))}</Fragment>)}</> : table(all);
}

/** 대진표: 라운드마다 한 열, 날짜순 */
function Bracket({ page, ev, d: { ko, my } }: Props) {
  const { CompResults, G } = useGame(), { cols, side } = page.bracket(ev, ko);
  return <div className="ev-bracket">{cols.map((c: Game) => <div key={c.tab} className="ev-col"><h4>{G.tab(c.tab)}</h4>{c.ms.map((m: Game) => {
    const r = page.rec(m), won = page.win(m), seeds = (m.seeds || []).length ? m.seeds : null, low = side.get(m.id);
    const line = (id: string | null, score: number, k: number) => <div className={cx('ev-bt', won && (won === id ? 'w' : 'l'), id && id === my && 'mine')}>{id ? <Team page={page} id={id} /> : <Unknown>{seeds ? `${seeds[k]}번 시드` : '미정'}</Unknown>}<b className="num">{r ? score : ''}</b></div>;
    return (
      <div key={m.id} className={cx('ev-match cr-row', r && 'played')} data-mid={r ? m.id : undefined} onClick={r ? () => CompResults.report(m.id) : undefined}><small>{`${md(m.t)} · Bo${m.bo}${low ? ' · ' : ''}`}{low && <b className={cx('ev-side', low === '패자조' ? 'lo' : 'up')}>{low}</b>}</small>
        {line(r ? r.t1 : m.t1, r && r.s1, 0)}{line(r ? r.t2 : m.t2, r && r.s2, 1)}</div>);
  })}</div>)}</div>;
}

function Games({ page, d: { ms } }: Props) {
  const { Fmt, G } = useGame(), day = (i: number) => i < 0 ? '' : ms[i].t.slice(0, 10);
  return <div className="fx-list">{ms.map((m: Game, i: number) => <Fragment key={m.id}>{day(i) !== day(i - 1) && <h3 className="fx-month">{`${Fmt.dayLabel(day(i))} · ${G.tab(m.tab)}`}</h3>}<Match page={page} m={m} /></Fragment>)}</div>;
}

const one = (v: number) => v.toFixed(1);
const TOPS: [string, string, (v: number) => string][] = [['rat', '평점', one], ['kda', 'KDA', one], ['pog', 'POG', v => v + '회'], ['dpm', 'DPM', v => String(Math.round(v))], ['kp', '킬 관여', v => Math.round(v * 100) + '%'], ['cspm', 'CS/분', one]];
function Tops({ ev }: Props) {
  const { Player, PStats } = useGame(), rows: Game[] = PStats.rows([ev.id]), most = Math.max(0, ...rows.map(r => r.g)), list = rows.filter(r => r.g >= Math.max(1, most * .4));
  if (!list.length) return <div className="card fx-empty"><b>아직 기록이 없습니다</b></div>;
  return <>
    <div className="ev-tops">{TOPS.map(([k, label, text]) => <div key={k} className="card"><CardHead title={label} />{[...list].sort((a, b) => b[k] - a[k]).slice(0, 5).map((r, i) => (
      <div key={r.pid} className="cr-pog" data-pid={r.pid} onClick={() => Player.open(r.pid)}><span className="num">{i + 1}</span>{r.t && <TeamLogo team={r.t} size="xs" />}<b>{r.p.name}</b><span className="num">{text(r[k])}</span></div>))}</div>)}</div>
    <p className="cr-dim" style={{ marginTop: 8 }}>전체 순위는 <a href="#match-stats">경기 → 선수 통계</a>에서 볼 수 있습니다.</p>
  </>;
}
