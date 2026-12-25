// 커리어: 감독 프로필 · 평판 · 커리어 기록 · 다른 팀 보기(이력서). 계산은 game/core.ts Career · Manager
import type { Team } from '../../../../types/game';
import { Fragment, useState, type ReactNode } from 'react';
import { CardHead, cx, dots, EmptyRow, Face, Flag, Meter, OldHtml, Ovr, PageHead, RoleIcon, Seg, Stars, TeamLogo, useScrollTo } from '../../common';
import { useGame, useRedraw, type Game } from '../../game';
import { PlayTime } from './PlayTime';

/** 이름표 – 값 목록 */
function Facts({ rows }: { rows: (false | [string, ReactNode])[] }) {
  return <dl className="cr-dl">{rows.map(r => r && <Fragment key={r[0]}><dt>{r[0]}</dt><dd>{r[1]}</dd></Fragment>)}</dl>;
}
const NationName = ({ nation }: { nation: string }) => <><Flag nation={nation} />{' ' + useGame().G.nationName(nation)}</>;
const TeamName = ({ team, name }: { team: Game; name: string }) => <span className="fx-team">{team && <TeamLogo team={team} size="xs" />}<b>{name}</b></span>;
const winRate = (w: number, l: number) => w + l ? Math.round(w / (w + l) * 100) + '%' : '-';

// ---------- 감독 프로필 ----------
export function ProfilePage({ career }: { career: Game }) {
  const { App, Club, Draft, Faces, G, Manager, Schedule } = useGame(), redraw = useRedraw();
  const S = career.stats(), year = String(Schedule.season()), cur = S.years.filter((r: Game) => r.y === year).reduce((a: { w: number; l: number }, r: Game) => ({ w: a.w + r.w, l: a.l + r.l }), { w: 0, l: 0 });
  const m = career.m(), t = career.team(), c = career.contract(m, t), bg = Manager.BACKGROUNDS[m.background.type], out = App.state.unemployed;
  const age = Manager.age(m, career.today()), ageText = age != null ? age + '세' : '나이 미상', teamOf = (id: string): Partial<Team> => Schedule.team(id) || {};
  const tactic = (Object.entries(App.state.tacUse || {}) as [string, number][]).sort((a, b) => b[1] - a[1])[0];
  const pickPhoto = () => { const me = App.state.manager; if (me) Faces.pick('감독 사진', me.photo || '', (url: string) => { if (url) me.photo = url; else delete me.photo; redraw(); }); };
  return (
    <div className="cr-page">
      <div className="card cr-id">
        <div className="cr-av" title="눌러서 사진 바꾸기" onClick={pickPhoto}><OldHtml html={Faces.manager(m)} /><button className="cr-av-edit">사진 바꾸기</button></div>
        <div className="cr-id-main"><h2>{m.displayName || m.name}</h2>{m.nick && m.display === 'name' && <span className="cr-nick">{`'${m.nick}'`}</span>}
          <div className="cr-id-meta"><Flag nation={m.nation} />{` ${G.nationName(m.nation)} · ${ageText} · ${bg.label}`}</div>
          <div className="cr-job">{out ? <div><b>무직 — 구직 중</b><small>{`전 ${t.name} 감독 · ${dots(out.since)} ${out.why === 'end' ? '계약 만료' : '해임'}`}</small></div> : <><TeamLogo team={t} size="sm" /><div><b>{t.name + ' 감독'}</b><small>{`${t.league} · ${dots(c.from)} 부임`}</small></div></>}</div></div>
        <div className="cr-id-rep"><span>평판</span><b>{Manager.repLabel(m.reputation)}</b><Stars n={Manager.repStars(m.reputation)} /></div>
      </div>
      <div className="cr-grid">
        <div className="card"><CardHead title="개인 정보" />
          <Facts rows={[['이름', <>{m.nick ? m.name + ' ' : m.name}{m.nick && <small>{`(${m.nick})`}</small>}</>], ['생년월일', `${dots(m.birthdate || '')} (${ageText})`], ['국적', <NationName nation={m.nation} />], ['출생지', m.birthplace || '-'], ['사용 언어', Manager.langs(m).join(', ')]]} />
          <div className="card-head" style={{ marginTop: 16 }}><h3>계약</h3></div>
          <Facts rows={out ? [['소속', '없음 (무직)'], ['이전 소속', `${t.name} · ${dots(out.since)} ${out.why === 'end' ? '계약 만료' : '해임'}`]] : [['소속', t.name], ['직책', '감독 (Head Coach)'], ['계약 기간', `${dots(c.from)} – ${dots(c.to)}`], ['연봉', c.salary], ['이사회 기대', Club.goalOf(t) || '-']]} />
        </div>
        <div className="card"><CardHead title="경력 배경" />
          <p className="cr-bg"><b>{bg.label}</b>{` — ${bg.desc}`}</p>
          {m.background.type === 'ex-pro' && <p className="cr-bg">{`선수 시절 ${[G.ROLE_KO[m.background.role], m.background.years && m.background.years + '년', (Manager.PRO_PEAK[m.background.peak] || ['선수 출신'])[0]].filter(Boolean).join(' · ')}${m.background.formerTeam ? ' · ' + (teamOf(m.background.formerTeam).name || '') : ''}`}</p>}
          <p className="cr-bg">{`지도자 경력 ${m.coachYears ? m.coachYears + '년' : '없음'}`}</p>
          {tactic && <p className="cr-bg">{'즐겨 쓰는 전술: '}<b>{(Draft.TEAM_TAC[tactic[0]] || {}).n || tactic[0]}</b>{` (${tactic[1]}경기)`}</p>}
        </div>
        <div className="card"><CardHead title="감독 성적"><a href="#career-record">커리어 기록</a></CardHead>
          <Facts rows={[
            [`${year} 시즌`, `${cur.w}승 ${cur.l}패${cur.w + cur.l ? ` (${winRate(cur.w, cur.l)})` : ''}`], ['통산', `${S.won.length}승 ${S.games.length - S.won.length}패 · 세트 ${S.sets.w}-${S.sets.l}`],
            ['우승', S.titles.map((x: Game) => x.e.label).join(', ') || '아직 없음'], ['국제대회', [...new Set(S.intl.map((e: Game) => e.label))].join(', ') || '출전 기록 없음'], ['맡은 팀', S.ten.map((x: Game) => teamOf(x.team).short || x.team).join(' → ')]]} />
        </div>
        <div className="card"><CardHead title="관계"><a href="#career-reputation">평판 자세히</a></CardHead><Relations career={career} m={m} /></div>
      </div>
    </div>
  );
}
const Relations = ({ career, m }: { career: Game; m: Game }) => <>{career.relations(m).map(([label, v]: [string, number]) => <Meter key={label} label={label} value={v} />)}</>;

// ---------- 평판 ----------
export function ReputationPage({ career }: { career: Game }) {
  const { Manager } = useGame(), m = career.m(), region = Manager.regionRep(m), home = career.team().league, levels: [number, string][] = Manager.REP_LEVELS, next = levels.find(([min]) => min > m.reputation);
  return (
    <div className="cr-page">
      <PageHead title="평판" sub="구단·선수·미디어가 보는 감독의 이름값. 구인 시장에서 지원할 수 있는 팀의 수준이 달라집니다." />
      <div className="cr-grid">
        <div className="card cr-rep-main"><span className="cr-rep-k">현재 평판</span><b className="cr-rep-l">{Manager.repLabel(m.reputation)}</b><Stars n={Manager.repStars(m.reputation)} />
          <div className="cr-ladder"><div className="cr-ladder-bar"><i style={{ width: m.reputation + '%' }} /></div><div className="cr-ladder-ticks">{levels.slice(1).map(([min, label]) => <span key={min} style={{ left: min + '%' }} className={m.reputation >= min ? 'on' : ''} title={label} />)}</div></div>
          <small>{next ? <>{'다음 단계 '}<b>{next[1]}</b>{`까지 ${next[0] - m.reputation}`}</> : '최고 단계'}</small></div>
        <div className="card"><CardHead title="지역별 평판" />{['LCK', 'LPL', 'LEC', 'LCS'].map(l => <div key={l} className={cx('cr-meter', l === home && 'cur')}><MeterInner label={l} value={region[l]} /></div>)}
          <p className="cr-note">출신 지역과 현재 리그에서 가장 높습니다. 국제대회 성적이 오르면 다른 지역 평판도 함께 오릅니다.</p></div>
        <div className="card"><CardHead title="관계" /><Relations career={career} m={m} /></div>
        <div className="card"><CardHead title="평판 기록" /><div className="cr-log">{career.repLog().map(([day, text, v]: [string, string, number], i: number) => <div key={i}><span>{day.includes('-') ? dots(day) : day}</span><b>{text}</b><i className={v >= 0 ? 'up' : 'down'}>{(v >= 0 ? '+' : '') + v}</i></div>)}</div></div>
      </div>
    </div>
  );
}
const MeterInner = ({ label, value }: { label: string; value: number }) => <><span>{label}</span><div className="cr-bar"><i className={value >= 70 ? 'good' : value >= 45 ? 'mid' : 'bad'} style={{ width: value + '%' }} /></div><b className="num">{value}</b></>;

// ---------- 커리어 기록 ----------
export function RecordPage({ career, play }: { career: Game; play: Game }) {
  const { Schedule } = useGame(), S = career.stats(), t = career.team();
  const tiles: [string, string][] = [['감독 경기', `${S.games.length}`], ['승률', winRate(S.won.length, S.games.length - S.won.length)], ['우승', `${S.titles.length}`], ['국제대회 출전', `${new Set(S.intl.map((e: Game) => e.year + ':' + e.base.replace('-playin', ''))).size}`], ['감독 경력', `${S.seasons}시즌`]];
  return (
    <div className="cr-page">
      <PageHead title="커리어 기록" sub="감독으로서의 모든 기록. 경기마다 쌓이고, 시즌이 끝나면 시즌 기록으로 정리됩니다." />
      <div className="cr-tiles">{tiles.map(([k, v]) => <div key={k} className="card"><span>{k}</span><b>{v}</b></div>)}</div>
      <div className="card"><CardHead title="트로피 진열장" />
        <div className="cr-trophies">{career.trophyNames(t.league).map(([kind, label]: [string, string]) => { const won = S.titles.filter((x: Game) => x.kind === kind); return <div key={kind} className={cx('cr-trophy', !won.length && 'locked')}><i>🏆</i><b>{label}</b><small>{won.map((x: Game) => x.e.year).join(' · ') || '아직 없음'}</small></div>; })}</div></div>
      <div className="card"><CardHead title="경력 이력" />
        <table className="rs-table cr-table"><thead><tr><th>시기</th><th>소속</th><th>역할</th><th>기간</th><th>주요 성과</th></tr></thead>
          <tbody>{career.historyRows(S).map(([when, team, role, len, note]: [string, Game, string, string, string], i: number) => <tr key={i}><td>{when}</td><td>{team ? <TeamName team={team} name={team.name} /> : <span className="cr-dim">-</span>}</td><td>{role}</td><td>{len}</td><td>{note}</td></tr>)}</tbody></table></div>
      <div className="card"><CardHead title="시즌별 기록" />
        {S.years.length ? <table className="rs-table cr-table"><thead><tr><th>시즌</th><th>팀</th><th className="num">승</th><th className="num">패</th><th className="num">승률</th><th>우승</th></tr></thead>
          <tbody>{S.years.map((r: Game) => { const team = Schedule.team(r.team); return <tr key={r.y + r.team}><td>{r.y}</td><td><TeamName team={team} name={team ? team.short : '-'} /></td><td className="num">{r.w}</td><td className="num">{r.l}</td><td className="num">{winRate(r.w, r.l)}</td><td>{r.titles.join(', ') || '-'}</td></tr>; })}</tbody></table>
          : <p className="ms-none">{`아직 치른 경기가 없습니다. ${Schedule.season()} 시즌 경기를 치르면 여기에 쌓입니다.`}</p>}</div>
      <div className="card"><CardHead title="플레이 기록" small="이 기기에서 플레이한 시간 · 자리를 비운 시간은 빠집니다" /><div id="st-play"><PlayTime play={play} /></div></div>
    </div>
  );
}

// ---------- 다른 팀 보기 ----------
interface Row { t: Game; st: string }
export function OtherTeamsPage({ career, list }: { career: Game; list: Row[] }) {
  const { Club, Fantasy, Manager } = useGame(), fz = Fantasy.on(), redraw = useRedraw(), [side, scrollToSide] = useScrollTo(), apps = career.apps(), open = (st: string) => Manager.canApply(st), m = career.m();
  const rows = list.filter(({ t, st }) => (career.league === 'ALL' || t.league === career.league) && (career.filter === 'all' || (career.filter === 'open' ? open(st) : career.filter === 'applied' ? apps[t.id] : st === career.filter)));
  const hit = list.find(x => x.t.id === career.selTeam);
  return (
    <div className="fx-page">
      <div className="fx-main">
        <div className="card rs-head"><div className="rs-title"><h2>다른 팀 보기</h2><span>{fz ? '다른 팀 전력 · 감독 현황을 봅니다.' : '다른 팀 전력 · 감독 현황. 감독 자리가 빈 팀에는 이력서를 보낼 수 있습니다.'}</span></div>
          <div className="rs-stats"><div><span className="k">구인 중</span><b>{list.filter(x => open(x.st)).length}</b></div>{!fz && <div><span className="k">보낸 이력서</span><b>{Object.keys(apps).length}</b></div>}</div></div>
        <div className="ch-bar">
          <Seg className="ot-filter" data="f" items={[['all', '전체'], ['open', '구인 중'], ['unstable', '경질설'], ...(fz ? [] : [['applied', '지원함'] as [string, string]])]} value={career.filter} onPick={v => { career.filter = v; redraw(); }} />
          <Seg className="ot-league" data="l" items={['ALL', 'LCK', 'LPL', 'LEC', 'LCS'].map(l => [l, l === 'ALL' ? '모든 리그' : l] as [string, string])} value={career.league} onPick={v => { career.league = v; redraw(); }} />
        </div>
        <div className="card rs-table-wrap" style={{ padding: 0 }}>
          <table className="rs-table ot-table"><thead><tr><th>팀</th><th>리그</th><th>감독</th><th>상태</th><th>구단 평판</th><th>이사회 기대</th>{!fz && <th>내 가능성</th>}</tr></thead>
            <tbody key={career.filter + career.league}>{rows.length ? rows.map(({ t, st }) => {
              const coach = Manager.headCoach(t), mine = st === 'mine';
              return (
                <tr key={t.id} data-id={t.id} className={cx(t.id === career.selTeam && 'sel', mine && 'mine')} onClick={() => { career.selTeam = t.id; scrollToSide(); redraw(); }}>
                  <td><TeamName team={t} name={t.name} /></td><td>{t.league}</td>
                  <td>{mine ? <b>나</b> : coach ? <>{coach.contractEnd ? coach.name + ' ' : coach.name}{coach.contractEnd && <small className="cr-dim">{`~${coach.contractEnd.slice(0, 7).replace('-', '.')}`}</small>}</> : <span className="cr-dim">공석</span>}</td>
                  <td><JobStatus st={st} />{apps[t.id] && <i className="sq-type offered">지원함</i>}</td><td><Stars n={t.rep || 2} /></td><td className="ot-goal">{Club.goalOf(t) || '-'}</td>{!fz && <td>{mine ? '-' : <Chance m={m} t={t} />}</td>}
                </tr>
              );
            }) : <EmptyRow span={fz ? 6 : 7}>조건에 맞는 팀이 없습니다.</EmptyRow>}</tbody></table>
        </div>
      </div>
      <aside className="card fx-side ot-side" ref={side}>{hit && <TeamJob career={career} m={m} t={hit.t} st={hit.st} redraw={redraw} />}</aside>
    </div>
  );
}
function JobStatus({ st }: { st: string }) { const [label, cls] = useGame().Manager.JOB[st]; return <span className={'ot-st ' + cls}>{label}</span>; }
function Chance({ m, t }: { m: Game; t: Game }) { const [label, cls] = useGame().Manager.chance(m, t); return <span className={'ot-ch ' + cls}>{label}</span>; }

/** 고른 팀: 감독 자리 상황 · 주전 · 이력서 보내기 */
function TeamJob({ career, m, t, st, redraw }: { career: Game; m: Game; t: Game; st: string; redraw: () => void }) {
  const { Club, Fantasy, Manager } = useGame(), fz = Fantasy.on(), coach = Manager.headCoach(t), app = career.apps()[t.id], mine = st === 'mine', can = Manager.canApply(st);
  const why: Record<string, string> = {
    vacant: '감독 자리가 비어 있습니다. 구단이 새 감독을 찾고 있습니다.',
    seeking: coach && coach.contractEnd ? `현 감독 ${coach.name}의 계약이 ${dots(coach.contractEnd)}에 끝납니다. 구단이 후임을 알아보고 있습니다.` : '구단이 새 감독 후보를 찾고 있습니다.',
    unstable: '성적 부진으로 감독 교체설이 돌고 있습니다. 아직 공식 구인은 없습니다.', stable: '현 감독 체제가 안정적입니다. 지금은 지원할 수 없습니다.', mine: '현재 지휘하고 있는 팀입니다.',
  };
  return <>
    <div className="ot-head"><TeamLogo team={t} size="lg" /><div><h3>{t.name}</h3><span>{t.league + ' · '}<Stars n={t.rep || 2} /></span></div></div>
    <div className="ot-status"><JobStatus st={st} /><p>{why[st]}</p></div>
    <Facts rows={[['현 감독', mine ? '나' : coach ? coach.name : '공석'], ['이사회 기대', Club.goalOf(t) || '-'], ['구단 자본', t.budget || '-'], ...(fz ? [] : [['내 가능성', mine ? '-' : <><Chance m={m} t={t} />{' '}<small className="cr-dim">{`${t.league} 평판 ${Manager.regionRep(m)[t.league]}`}</small></>] as [string, ReactNode]])]} />
    <h4>주전 로스터</h4>
    <div className="ot-roster">{[...t.players].sort((a: Game, b: Game) => a.sub - b.sub).slice(0, 5).map((p: Game) => <div key={p.id}><Face p={p} /><Ovr p={p} /><b>{p.name}</b><RoleIcon role={p.role} /></div>)}</div>
    {!mine && !fz && <div className="ot-apply">{app ? <div className="ot-applied"><b>이력서 제출 완료</b><span>{`${dots(app.date)} 제출 · ${app.status}`}</span></div>
      : <><button className="btn-primary ot-apply-btn" disabled={!can} onClick={() => career.applyModal(t, redraw)}>이력서 보내기</button>{!can && <small className="cr-dim">구인 중인 팀에만 보낼 수 있습니다</small>}</>}</div>}
  </>;
}

const MOTIVES = ['우승에 도전하고 싶습니다', '팀을 재건할 자신이 있습니다', '유망주를 키워 강팀으로 만들겠습니다', '이 리그에서 새로운 도전을 하고 싶습니다'];
const PITCHES: [string, string][] = [['career', '경력·이력'], ['rep', '평판'], ['vision', '팀 운영 비전'], ['youth', '유망주 육성 계획']];
/** 이력서 팝업 내용. cv에 고른 값을 적어 둔다 */
export function Resume({ career, t, cv }: { career: Game; t: Game; cv: Game }) {
  const { Faces, G, Manager } = useGame(), m = career.m(), [, set] = useState(0), pick = (k: string) => (e: React.ChangeEvent<HTMLSelectElement>) => { cv[k] = e.target.value; set(n => n + 1); };
  cv.motive ??= MOTIVES[0]; cv.pitch ??= 'career';
  return (
    <div className="ot-cv">
      <div className="ot-cv-head"><div className="mini-av"><OldHtml html={Faces.manager(m)} /></div><div><b>{m.displayName || m.name}</b><small>{`${G.nationName(m.nation)} · ${Manager.age(m, career.today())}세 · ${Manager.BACKGROUNDS[m.background.type].label} · 평판 ${Manager.repLabel(m.reputation)}`}</small></div></div>
      <label className="field"><span>지원 동기</span>{' '}<select id="cv-motive" value={cv.motive} onChange={pick('motive')}>{MOTIVES.map(x => <option key={x}>{x}</option>)}</select></label>
      <label className="field"><span>강조할 점</span>{' '}<select id="cv-pitch" value={cv.pitch} onChange={pick('pitch')}>{PITCHES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
      <p className="cr-note">{'예상 가능성: '}<b>{Manager.chance(m, t)[0]}</b>{' · 답변은 메시지로 옵니다. 지원 사실은 현 구단에 알려질 수 있습니다.'}</p>
    </div>
  );
}
