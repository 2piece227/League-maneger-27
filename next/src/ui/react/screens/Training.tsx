// 훈련 > 팀 훈련 · 개인 훈련 · 스크림. 규칙은 game/growth.ts Training · Practice
import { useRef, useState } from 'react';
import { useGame, useRedraw, type Game } from '../game';
import { CardHead, cx, dots, Face, OldHtml, Ovr, PageHead, RoleIcon, Stars, TeamLogo } from '../common';

const color = (c: string) => ({ '--c': c }) as React.CSSProperties;

// ---------- 팀 훈련 ----------
export function TeamTraining({ training }: { training: Game }) {
  const { UI } = useGame(), redraw = useRedraw(), painting = useRef(false);
  const s = training.plan(), F = training.st(), week = training.weekFx(s.grid), days: Game[] = training.weekInfo(), keys = Object.keys(training.ACT), used: string[] = s.grid.flat();
  const usePreset = (k: string) => { s.preset = k; s.touched = true; s.grid = training.PRESETS[k].grid.map((r: string) => r.split(',')); redraw(); };
  const toggleAuto = () => { s.auto = !s.auto; if (s.auto) { s.preset = null; s.touched = false; training.plan(); training.autoInd(); } UI.toast(s.auto ? '코치가 팀 훈련 · 개인 훈련을 맡습니다' : '훈련을 직접 정합니다'); redraw(); };
  // 고른 활동으로 칸을 칠한다. 누른 채 끌면 지나간 칸도 (코치에게 맡겼으면 안 된다)
  const paint = (e: React.PointerEvent) => {
    const c = (e.target as Element).closest<HTMLElement>('.tr2-cell'); if (!c || s.auto) return false;
    const row = s.grid[+c.dataset.d!], i = +c.dataset.s!;
    if (row[i] !== training.brush) { row[i] = training.brush; s.touched = true; redraw(); }
    return true;
  };
  const stop = () => { painting.current = false; };
  return (
    <div className="cr-page tr2">
      <div className="card tr2-head">
        <div><h2>팀 훈련</h2><span>{s.auto ? `코치가 맡고 있습니다 · ${s.why || ''}` : '활동을 고른 뒤 칸을 눌러 칠하세요 · 매일 그날 요일 계획대로 효과가 납니다'}</span></div>
        <div className="tr2-tools">
          <select className="ch-sort tr-preset" disabled={!!s.auto} value={s.preset || ''} onChange={e => usePreset(e.target.value)}>{Object.entries(training.PRESETS as Game).map(([k, p]: [string, Game]) => <option key={k} value={k}>{p.label}</option>)}</select>
          <AutoButton on={s.auto} onClick={toggleAuto} />
        </div>
      </div>
      <div className="tr2-main">
        <div className={cx('card tr2-board', s.auto && 'locked')}>
          <div className="tr2-pal">{keys.map(k => <button key={k} data-a={k} className={training.brush === k ? 'on' : ''} style={color(training.ACT[k][1])} onClick={() => { training.brush = k; redraw(); }}><i />{training.ACT[k][0]}<small>{used.filter(a => a === k).length}</small></button>)}</div>
          <div className="tr2-grid" onPointerDown={e => { if (paint(e)) { painting.current = true; e.preventDefault(); } }} onPointerOver={e => { if (painting.current) paint(e); }} onPointerUp={stop} onPointerLeave={stop}>
            <div />{days.map((x, j) => <div key={j} className={cx('tr2-day', x.today && 'today')}><b>{training.DAYS[j]}</b><small>{x.day.slice(5).replace('-', '.')}</small><i className={x.tag ? x.kind : undefined}>{x.tag}</i></div>)}
            {training.SLOTS.map((slot: string, i: number) => [<div key={slot} className="tr2-slot">{slot}</div>, ...s.grid.map((day: string[], j: number) => { const [label, c] = training.ACT[day[i]!]; return <button key={slot + j} className={cx('tr2-cell', days[j]!.today && 'today')} data-d={j} data-s={i} style={color(c)}>{label}</button>; })])}
          </div>
          <p className="tr2-hint">{s.auto ? '직접 고치려면 "코치에게 맡기기"를 끄세요.' : '팁: 칸을 누른 채 옆으로 끌면 여러 칸을 한 번에 칠합니다.'}</p>
        </div>
        <div className="tr2-side">
          <div className="card"><h3>지금 상태</h3>
            <div className="tr2-kv"><span>팀워크</span><b>{F.tw.toFixed(1) + ' '}<small>/ 10</small></b><Delta v={Math.max(0, Math.min(10, F.tw + week.tw)) - F.tw} /></div>
            <div className="tr2-bar"><i style={{ width: F.tw * 10 + '%' }} /></div>
            <div className="tr2-kv"><span>피로</span><b>{Math.round(F.fat) + ' '}<small>/ 100</small></b><Delta v={Math.max(0, Math.min(100, F.fat + week.fat)) - F.fat} upIsBad /></div>
            <div className={cx('tr2-bar fat', F.fat > 60 && 'hot')}><i style={{ width: F.fat + '%' }} /></div>
            <p>{`${F.fat > 60 ? '피로가 60을 넘어 매일 컨디션이 깎입니다. 휴식을 늘리세요.' : '피로가 60을 넘으면 매일 컨디션이 깎입니다.'} 팀워크는 6이 평균이고 경기력에 더해집니다.`}</p></div>
          <div className="card"><h3>{'활동 효과 '}<small>(1칸마다)</small></h3>
            {EFFECTS.map(([k, extra]) => <div key={k} className="tr2-fx"><i style={{ background: training.ACT[k][1] }} /><b>{training.ACT[k][0]}</b><span>{effect(training.EFF[k] || {}, extra)}</span></div>)}
            <p className="tr2-fxn">활동과 상관없이 하루마다 팀워크 −0.03 · 피로 −3</p></div>
        </div>
      </div>
    </div>
  );
}

const EFFECTS: [string, string?][] = [['scrim'], ['review'], ['soloq', '연습 챔피언 숙련도'], ['ind', '개인 훈련 효과'], ['meet'], ['media'], ['rest']];
const effect = (E: Game, extra?: string) => [extra, ...[['tw', '팀워크'], ['mor', '사기'], ['cond', '컨디션'], ['fat', '피로']].map(([k, label]) => { const v = E[k!]; return v && `${label} ${v > 0 ? '+' : '−'}${Math.abs(v)}`; })].filter(Boolean).join(' · ');

function Delta({ v, upIsBad }: { v: number; upIsBad?: boolean }) {
  if (Math.abs(v) <= .05) return <em>–</em>;
  return <em className={v > 0 === !upIsBad ? 'pos' : 'neg'}>{`${v > 0 ? '▲' : '▼'} ${Math.abs(v).toFixed(1)} · 1주 뒤`}</em>;
}

function AutoButton({ on, onClick }: { on: boolean; onClick: () => void }) {
  return <button className={cx('tr2-auto', on && 'on')} onClick={onClick}><i />코치에게 맡기기</button>;
}

// ---------- 개인 훈련 ----------
export function PersonalTraining({ training }: { training: Game }) {
  const { App, Away, Roster, UI } = useGame(), redraw = useRedraw(), auto = training.plan().auto, goals = App.state.individual;
  const toggleAuto = () => { const S = training.plan(); S.auto = !S.auto; if (S.auto) { S.preset = null; S.touched = false; training.plan(); training.autoInd(); } redraw(); };
  const set = (id: string, k: 'focus' | 'int', v: string) => { const S = training.plan(); if (S.auto) { S.auto = false; UI.toast('직접 바꿔서 코치 맡기기를 껐습니다'); } goals[id][k] = v; redraw(); };
  return (
    <div className="cr-page pc2">
      <div className="card tr2-head"><div><h2>개인 훈련</h2><span>집중 분야 · 강도 · 연습 챔피언을 선수마다 정합니다. 연습 챔피언은 바꿀 때까지 계속 솔랭에서 연습합니다.</span></div><AutoButton on={auto} onClick={toggleAuto} /></div>
      {auto && <p className="pc2-auto">코치가 매주 월요일 선수별로 가장 약한 분야를 집중 훈련하고 컨디션에 맞춰 강도를 정합니다. 연습 챔피언은 직접 정할 수 있습니다.</p>}
      <div className="pc2-cards">{Roster.team().players.filter((p: Game) => p.role !== 'COACH').map((p: Game) => {
        const cur = training.goal(p), cond = Roster.status(p).condition;
        const picks = (k: 'focus' | 'int', items: [string, string][]) => items.map(([v, label]) => <button key={v} data-k={k} data-v={v} className={cur[k] === v ? 'on' : ''} onClick={() => set(p.id, k, v)}>{label}</button>);
        return (
          <div key={p.id} className="card pc2-card" data-id={p.id}>
            <div className="pc2-who"><Face p={p} /><div><b><Ovr p={p} />{p.name}</b><span><RoleIcon role={p.role} /><OldHtml html={Away.tag(p)} /></span></div><div className="pc2-cond"><small>컨디션</small><b className={cond < 40 ? 'neg' : ''}>{cond}</b></div></div>
            <div className="pc2-row"><span>집중 분야</span><div className={cx('pc2-chips', auto && 'dis')}>{picks('focus', training.FOCUS)}</div></div>
            <div className="pc2-row"><span>강도</span><div className={cx('seg pc2-int', auto && 'dis')}>{picks('int', training.INT)}</div><small className="pc2-intnote">{cur.int === 'high' ? '성장 ↑ · 컨디션 매일 조금 ↓' : cur.int === 'low' ? '컨디션 회복 · 성장 ↓' : ''}</small></div>
            <div className="pc2-row"><span>연습 챔피언</span><PracticeSlot p={p} onChange={redraw} /></div>
          </div>);
      })}</div>
    </div>
  );
}

/** 연습 챔피언 칸 (아이콘 · 숙련도 · 진행). 누르면 고르기 창 */
export function PracticeSlot({ p, onChange }: { p: Game; onChange: () => void }) {
  const { Champions, Clock, Mastery, MasteryModel, Practice, SoloQ } = useGame(), x = SoloQ.practice()[p.id], c = x && Champions.byId[x.c];
  const pick = (e: React.MouseEvent) => { e.stopPropagation(); Practice.pick(p, onChange); };
  if (!c) return <button className="pc2-slot empty" data-pick={p.id} onClick={pick}><i>＋</i><span>연습 챔피언 정하기</span></button>;
  const I = Practice.info(p.id, x.c);
  return (
    <button className="pc2-slot" data-pick={p.id} onClick={pick}><img src={c.icon} alt="" />
      <div><b>{c.name + ' '}<i className={Mastery.tier(I.m)}>{I.m}</i></b><div className="pc2-prog"><i style={{ width: Math.round(I.next * 100) + '%' }} /></div>
        <small>{x.from >= Clock.today() ? '내일부터 연습' : I.m >= MasteryModel.MAX ? '최고 숙련도' : `다음 단계까지 약 ${I.days}일${Practice.focus(p.id) ? ' · 집중 연습' : ''}`}</small></div></button>
  );
}

/** 연습 챔피언 고르기 창: 포지션 챔피언 → 나머지, 검색 */
export function PracticePicker({ p, onPick }: { p: Game; onPick: (champ: string) => void }) {
  const { Champions, G, Mastery, SoloQ } = useGame(), [q, setQ] = useState(''), cur = (SoloQ.practice()[p.id] || {}).c, find = q.trim().toLowerCase();
  const level: Record<string, number> = Object.fromEntries(Mastery.pool(p.id).map((e: Game) => [e.c, e.m])), fits = (c: Game): boolean => c.positions.includes(p.role);
  const list: Game[] = Champions.list.slice().sort((a: Game, b: Game) => (+fits(b) - +fits(a)) || (level[b.id] || 0) - (level[a.id] || 0) || a.name.localeCompare(b.name, 'ko'));
  return (
    <>
      <input className="ch-search pc2-q" type="search" placeholder="챔피언 검색" autoFocus value={q} onChange={e => setQ(e.target.value)} />
      <p className="cr-dim pc2-note">{`${G.ROLE_KO[p.role] || ''} 챔피언이 먼저 나옵니다. 다른 포지션 챔피언도 연습할 수 있습니다. 숫자는 지금 숙련도.`}</p>
      <div className="pc2-grid">{list.map(c => (
        <button key={c.id} className={cx('pc2-ch', c.id === cur && 'on', !fits(c) && 'off')} data-c={c.id} style={{ display: `${c.name} ${c.nameEn || ''}`.toLowerCase().includes(find) ? undefined : 'none' }} onClick={() => onPick(c.id)}>
          <img src={c.icon} alt="" loading="lazy" /><b>{c.name}</b>{level[c.id] ? <i className={Mastery.tier(level[c.id])}>{level[c.id]}</i> : null}</button>))}</div>
    </>
  );
}

// ---------- 스크림 ----------
export function Scrims({ training }: { training: Game }) {
  const { Schedule, Scrim, Sim } = useGame(), redraw = useRedraw(), d = training.scrimData(), today = Scrim.today();
  const row = (x: Game) => (
    <div key={x.id} className="sm-row"><TeamLogo team={x} size="sm" /><div><b>{x.name}</b><span>{x.league + ' · '}<Stars n={x.rep || 2} /></span></div>{' '}
      <span className={cx('sm-av', d.free(x) ? 'ok' : 'no')}>{d.free(x) ? '이번 주 가능' : '일정 꽉 참'}</span>{' '}
      <button className="btn-ghost sm-btn" data-t={x.id} disabled={!d.free(x) || d.asked(x)} onClick={() => training.askScrim(x, redraw)}>{d.asked(x) ? '신청함' : '신청'}</button></div>);
  return (
    <div className="cr-page">
      <PageHead title="스크림" sub={'날짜와 판수를 정해 신청합니다. 상대가 수락하면 그날 계속 버튼이 "스크림으로"가 되고, 실제 경기처럼 밴픽 → 전술 → 관전으로 치릅니다. 공식 기록에는 남지 않습니다.'} />
      {today && <div className="card nx-draft"><span>{`오늘 ${Sim.josa(Schedule.team(today.team).name, '과', '와')} 스크림이 있습니다.`}</span><button className="btn-primary sm-go" onClick={() => Scrim.go()}>스크림 시작</button></div>}
      <div className="cr-grid">
        <div className="card"><CardHead title="같은 리그 팀" />{d.home.map(row)}</div>
        <div className="card"><CardHead title="해외 팀 (온라인·부트캠프)" />{d.abroad.map(row)}
          <h4 className="sv-h">신청한 스크림</h4>
          {d.booked.length ? d.booked.slice(-12).reverse().map((s: Game, i: number) => <Booked key={s.id || i} s={s} />) : <p className="ms-none">아직 신청한 스크림이 없습니다.</p>}
        </div>
      </div>
    </div>
  );
}

function Booked({ s }: { s: Game }) {
  const { Clock, Fmt, Schedule } = useGame(), x = Schedule.team(s.team);
  const [label, cls] = !s.status ? ['답변 대기', 'seeking'] : s.status === 'declined' ? ['거절됨', 'stable'] : s.status === 'cancelled' ? ['취소됨 (공식전)', 'stable'] : s.result ? [`결과 ${s.result}`, 'mine'] : [`${Fmt.dayLabel(s.on)} 확정${s.on === Clock.today() ? ' · 오늘' : ''}`, 'vacant'];
  return <div className="sm-row"><TeamLogo team={x} size="xs" /><div><b>{x.name}</b><span>{`${s.on ? Fmt.dayLabel(s.on) : dots(s.date)} · ${s.incoming ? '요청받음' : '신청'} · ${s.sets}판`}</span></div><span className={cx('ot-st', cls)}>{label}</span></div>;
}
