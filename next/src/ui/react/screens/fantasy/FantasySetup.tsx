// 판타지 시작: 팀 선택 → 창단(스타터 팩) → 시즌 준비. 고른 것(fz.S) · 팩 열기 · 저장은 game/fantasy/club.ts Fantasy
import type { CSSProperties, ReactNode } from 'react';
import { useGame, type Game } from '../../game';
import { Coins, cx, RoleIcon, TeamLogo } from '../../common';
import { Card, LeagueLogo, PackArt } from './FantasyCard';

const color = (t: Game) => ({ '--c': t.color || '#888' }) as CSSProperties;

function TeamDetail({ fz, t }: { fz: Game; t: Game }) {
  const { Sim } = useGame(), gone: { p: Game }[] = fz.departures(t), [level, stars] = fz.diff(t.league) as [string, number], rivals: number = fz.avg(fz.teams(t.league).filter((x: Game) => x.id !== t.id).flatMap((x: Game) => fz.starters(x)));
  return <>
    <div className="fz-th" style={color(t)}><TeamLogo team={t} size="fz-biglogo" /><div><small>{t.league}</small><h2>{t.name}</h2>
      <p>{`난이도 ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)} `}<b>{level}</b>{` · 상대 팀 주전 평균 OVR ${rivals.toFixed(1)}`}</p></div></div>
    <h4>떠나는 선수 · 코칭스태프 <small>{`${gone.length}명 — 전원 FA`}</small></h4>
    <div className="fz-leave">{gone.map(({ p }, i) => <div key={i}><span className="fz-r">{p.role === 'COACH' ? '코치' : p.role}</span><b>{p.name}</b><em>{p.ovr || null}</em><i>→</i><small className="fz-fa">FA</small></div>)}</div>
    <button className="fz-go" data-a="found" onClick={e => fz.found(e.currentTarget)}>{Sim.josa(t.short, '으로', '로') + ' 창단하기'}</button></>;
}

function PickTeam({ fz }: { fz: Game }) {
  const S = fz.S, teams: Game[] = fz.teams(S.lg), t = teams.find(x => x.id === S.team), set = (x: Game) => { Object.assign(S, x); fz.draw(); };
  return (
    <div className="fz-pick"><div className="fz-left">
      <div className="fz-lgs">{fz.LGS.map((l: string) => <button key={l} data-lg={l} className={l === S.lg ? 'on' : ''} onClick={() => set({ lg: l, team: null })}><LeagueLogo league={l} /><span>{l}</span><small>{'난이도 ' + fz.diff(l)[0]}</small></button>)}</div>
      <div className="fz-teams">{teams.map(x => <button key={x.id} data-team={x.id} className={x.id === S.team ? 'on' : ''} style={color(x)} onClick={() => { set({ team: x.id }); if (innerWidth <= 900) setTimeout(() => document.querySelector('.fz-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }}><TeamLogo team={x} size="fz-tlogo" /><b>{x.short}</b><small>{x.name}</small></button>)}</div>
    </div>
      <div className="fz-detail">{t ? <TeamDetail fz={fz} t={t} /> : <div className="fz-empty"><b>어느 팀으로 시작할까요?</b><p>고른 팀의 선수와 코칭스태프는 <b>전원 FA가 됩니다.</b><br />팀 이름 · 로고 · 리그 자리만 남고, 카드로 새 로스터를 꾸립니다.<br /><br />내 카드는 실제 선수와 별개인 <b>클론</b>이라, FA가 된 Faker가 다른 팀과 계약하면 내 Faker 카드와 맞붙을 수도 있습니다.</p></div>}</div></div>
  );
}

function Summary({ fz, t }: { fz: Game; t: Game }) {
  const S = fz.S, my: number = fz.avg(fz.ROLES.map((r: string) => S.slots[r])), others: Game[] = fz.teams(t.league).filter((x: Game) => x.id !== t.id);
  const rank = 1 + others.filter(x => fz.avg(fz.starters(x)) > my).length, n = others.length + 1;
  const goal = rank <= 2 ? '정규 시즌 우승' : rank <= Math.ceil(n / 2) ? '플레이오프 진출' : rank < n ? '꼴찌 탈출 · 플레이오프 경쟁' : '첫 승 · 꼴찌 탈출';
  return <div className="fz-sum"><div><small>팀 평균 OVR</small><b>{my.toFixed(1)}</b></div><div><small>예상 순위</small><b>{`${t.league} ${rank}위`}</b><em>{`/ ${n}팀`}</em></div>
    <div><small>구단 목표</small><b>{goal}</b></div><div><small>시작 코인</small><b><Coins text="🪙 50,000" /></b></div>
    <label className="fz-name"><small>감독 이름</small><input id="fz-mname" maxLength={16} defaultValue={S.mname || ''} placeholder="이름을 입력하세요" /></label>
    <button className="fz-go" data-a="season" onClick={() => fz.ready(() => fz.begin())}>첫 시즌 시작</button></div>;
}

function Build({ fz }: { fz: Game }) {
  const { App, G, Packs } = useGame(), S = fz.S, t = App.db.teams.find((x: Game) => x.id === S.team), done = fz.ROLES.every((r: string) => S.slots[r]) && S.staff;
  const slot = (key: string, card: Game, pack: string, icon: ReactNode, name: string) => <div key={key} className={cx('fz-slot', card && 'got')}>{card ? <Card c={card} className="sm in" /> : <><div className="fz-ph">{icon}<span>{name}</span></div><button data-open={pack} onClick={() => fz.ready(() => fz.open(pack))}><PackArt pk={Packs.mk(pack)} className="mini" /><span>열기</span></button></>}</div>;
  return (
    <div className="fz-build"><div className="fz-bh"><TeamLogo team={t} size="fz-tlogo" /><div><h2>{t!.name + ' 창단'}</h2><p>빈 자리마다 스타터 팩을 열어 채우세요. 스타터 팩은 그 라인 현역 선수만 나오고, <b>다섯 라인 중 한 곳은 OVR 80+ 확정</b>입니다. 스태프 스타터에서는 코치 3명이 나옵니다.</p></div>
      {!done && <button className="fz-all" data-a="all" onClick={() => fz.ready(() => fz.openAll())}>남은 팩 모두 열기</button>}</div>
      <div className="fz-slots">{fz.ROLES.map((r: string) => slot(r, S.slots[r], 'start-' + r, <RoleIcon role={r} />, G.ROLE_KO[r]!))}<div className="fz-sep" />{S.staff ? <div className="fz-slot got fz-staff3">{S.staff.map((c: Game, i: number) => <Card key={i} c={c} className="xs in" />)}</div> : slot('STAFF', null, 'staff-start', <b>COACH</b>, '코칭스태프 3명')}</div>
      {done && <Summary fz={fz} t={t} />}</div>
  );
}

export function FantasySetup({ fz }: { fz: Game }) {
  const { step } = fz.S;
  return <>
    <div className="fz-top"><div className="fz-brand"><b>FANTASY</b><span>판타지 모드</span></div>
      <div className="fz-steps">{['팀 선택', '창단', '시즌 준비'].map((s, i) => <span key={s} className={step === i + 1 ? 'on' : step > i + 1 ? 'done' : ''}><i>{i + 1}</i>{s}</span>)}</div>
      <button className="fz-x" data-a="close" onClick={() => fz.close()}>닫기</button></div>
    <div className="fz-body">{step === 1 ? <PickTeam fz={fz} /> : <Build fz={fz} />}</div></>;
}
