// 경기 › 국제대회 로스터 등록 · 스위스 추첨 · LCK컵 그룹 드래프트. 계산은 game/season.ts Register · Swiss, game/people.ts CupDraft
import { useEffect, useState, type ReactNode } from 'react';
import { useGame, useRedraw, type Game } from '../../game';
import { CardHead, cx, Face, Ovr, PageHead, RoleIcon, Seg, TeamLogo } from '../../common';

// ---------- 국제대회 로스터 등록 ----------
export function RegisterPage({ reg }: { reg: Game }) {
  const { Clock, Fmt, G, UI } = useGame(), redraw = useRedraw(), seen = new Set<string>();
  const list: Game[] = reg.events().filter((e: Game) => { const k = reg.key(e); if (seen.has(k)) return false; seen.add(k); return true; });
  if (!list.length) return <div className="cr-page"><PageHead title="국제대회 로스터 등록" sub="진출이 확정된 국제대회가 없습니다." /></div>;
  const e = list.find(x => x.id === reg.cur) || list[0]; reg.cur = e.id;
  const k = reg.key(e), saved = reg.st()[k], d = reg.draftFor(k, saved), pool: Game[] = reg.pool(), locked = Clock.today() > reg.deadline(e), needSub = reg.needSub(e);
  const subs = pool.filter(p => !Object.values(d.starters).includes(p.id)), ok = G.ROLES.every((r: string) => d.starters[r]) && (!needSub || d.subs.length >= 1) && d.subs.length <= 2 && !reg.over(d);
  const starter = (role: string, id: string) => { d.starters[role] = id || null; d.subs = d.subs.filter((x: string) => x !== id); redraw(); };
  const sub = (id: string, on: boolean) => { d.subs = on ? [...d.subs, id] : d.subs.filter((x: string) => x !== id); redraw(); };
  const save = () => { reg.save(k, d); UI.toast(`${reg.name(e)} 로스터를 등록했습니다`); redraw(); };
  return (
    <div className="cr-page">
      <PageHead title="국제대회 로스터 등록" sub={`${reg.name(e)} · 마감 ${Fmt.dayLabel(reg.deadline(e))}${saved ? (saved.auto ? ' · 자동 등록됨' : ' · 등록 완료') : ''}. 주전 5명 + 후보 최대 2명${needSub ? ' (월즈는 후보 1명 필수)' : ''}. 등록한 선수끼리는 마감 뒤에도 선수단 화면에서 주전을 바꾸면 그대로 출전합니다. 대회 기간에는 등록한 선수만 뛸 수 있습니다.`} />
      {list.length > 1 && <Seg className="rg-ev" data="e" items={list.map(x => [x.id, reg.name(x)])} value={e.id} onPick={id => { reg.cur = id; redraw(); }} />}
      <div className="cr-grid">
        <div className="card"><CardHead title="주전" />
          {G.ROLES.map((r: string) => (
            <label key={r} className="rg-row"><RoleIcon role={r} label /><select className="ch-sort rg-st" data-r={r} disabled={locked} value={pool.some(p => p.role === r && p.id === d.starters[r]) ? d.starters[r] : ''} onChange={x => starter(r, x.target.value)}>
              <option value="">— 선택 —</option>{pool.filter(p => p.role === r).map(p => <option key={p.id} value={p.id}>{`${p.name} · OVR ${p.ovr || '-'}${p.level === 'cl' ? ' (2군)' : ''}`}</option>)}</select></label>))}
        </div>
        <div className="card"><CardHead title="후보" small={d.subs.length + '명'} />
          {subs.length ? subs.map(p => <label key={p.id} className="rg-row rg-sub"><input type="checkbox" value={p.id} checked={d.subs.includes(p.id)} disabled={locked} onChange={x => sub(p.id, x.target.checked)} /><Face p={p} className="pl-ph xs" /><Ovr p={p} /><b>{p.name}</b><RoleIcon role={p.role} />{p.level === 'cl' && <small>2군</small>}</label>)
            : <p className="ms-none">후보로 올릴 선수가 없습니다. 2군에서 올리거나 영입하세요.</p>}
        </div>
      </div>
      <div className="card rg-foot"><span className="cr-dim">{ok ? '등록 요건을 채웠습니다.' : reg.over(d) ? '비거주 선수(용병)는 주전에 2명까지입니다. 거주 선수로 바꿔 주세요.' : needSub && !d.subs.length ? '월즈는 후보 1명 이상을 등록해야 합니다.' : '포지션마다 주전을 고르고, 후보는 2명까지입니다.'}</span>
        {locked ? <b>마감됨</b> : <><button className="btn-ghost rg-auto" onClick={() => { Object.assign(d, JSON.parse(JSON.stringify(reg.autoPick()))); redraw(); }}>지금 주전으로 채우기</button><button className="btn-primary rg-save" disabled={!ok} onClick={save}>등록</button></>}</div>
    </div>
  );
}

// ---------- 스위스 추첨 ----------
/** 라운드를 고르면 추첨을 한 장면씩 다시 보여 준다 */
export function SwissPage({ swiss }: { swiss: Game }) {
  const redraw = useRedraw(), [replays, setReplays] = useState(0), e = swiss.current();
  if (!e) return <div className="cr-page"><PageHead title="스위스 추첨" sub="아직 추첨한 스위스 스테이지가 없습니다. 월즈 · LCS Lock-In이 시작되면 라운드마다 여기서 추첨을 볼 수 있습니다." /></div>;
  const S = swiss.st()[e.id], R = swiss.records(e, S), C = swiss.CFG[e.base], events: Game[] = swiss.drawn(), diff = (t: Game) => R[t.id].w - R[t.id].l;
  const rounds: { k: string; label: string; rd: Game }[] = [...S.rounds.map((rd: Game, i: number) => ({ k: 'r' + (i + 1), label: `${i + 1}라운드`, rd })), ...(S.qf ? [{ k: 'qf', label: '8강', rd: S.qf }] : [])];
  const cur = rounds.find(x => x.k === swiss.sel) || rounds[rounds.length - 1]!; swiss.sel = cur.k;
  const set = (change: Game) => { Object.assign(swiss, change); setReplays(0); redraw(); };
  return (
    <div className="cr-page">
      <PageHead title={`${e.label} · 스위스 추첨`} sub="같은 전적끼리 추첨합니다. 이미 맞붙은 상대(1라운드는 같은 리그)가 뽑히면 무효로 하고 다시 뽑습니다." />
      {events.length > 1 && <Seg className="sw-ev" data="e" items={events.map(x => [x.id, x.label])} value={e.id} onPick={id => set({ cur: id, sel: null })} />}
      <div className="sw-tabs">{rounds.map(x => <button key={x.k} className={x === cur ? 'on' : ''} data-k={x.k} onClick={() => set({ sel: x.k })}>{x.label}</button>)}<button className="btn-ghost btn-sm sw-replay" onClick={() => setReplays(replays + 1)}>↻ 다시 보기</button></div>
      <Draw key={`${e.id}:${cur.k}:${replays}`} swiss={swiss} round={cur.rd} seenKey={`${e.id}:${cur.k}`} replay={replays > 0} />
      <div className="card"><CardHead title="전적" /><div className="sw-rec">{S.teams.slice().sort((a: Game, b: Game) => diff(b) - diff(a) || R[b.id].w - R[a.id].w).map((t: Game) => { const x = R[t.id]; return (
        <span key={t.id} className={cx('sw-r', x.w >= C.W ? 'q' : x.l >= C.L && 'x')}><Logo id={t.id} /><b>{swiss.T(t.id)}</b><i>{`${x.w}-${x.l}`}</i></span>); })}</div></div>
    </div>
  );
}
const Logo = ({ id, big }: { id: string; big?: boolean }) => <TeamLogo team={useGame().Schedule.team(id)} size={big ? 'sm' : 'xs'} />;

/** 연출: 묶음마다 남은 팀(항아리)에서 한 팀 → 상대를 뽑는다. 무효면 빨갛게 표시하고 되돌린다. 한 번 뽑는 데 두 장면(뽑는 중 900ms · 결과 650ms) */
function Draw({ swiss, round, seenKey, replay }: { swiss: Game; round: Game; seenKey: string; replay: boolean }) {
  const { App } = useGame(), seen = (App.state.swissSeen ||= {}), total = round.pools.reduce((n: number, p: Game) => n + p.steps.length * 2, 0);
  const [shown, setShown] = useState(() => replay || !seen[seenKey] ? Math.min(1, total) : total);
  useEffect(() => { seen[seenKey] = 1; }, [seen, seenKey]);
  useEffect(() => { if (shown >= total) return; const id = setTimeout(() => setShown(shown + 1), shown % 2 ? 900 : 650); return () => clearTimeout(id); }, [shown, total]);
  let from = 0;
  return <div className="sw-stage">{round.pools.map((p: Game, i: number) => { const n = Math.max(0, Math.min(shown - from, p.steps.length * 2)); from += p.steps.length * 2; return <Pool key={i} swiss={swiss} pool={p} shown={n} />; })}</div>;
}
function Pool({ swiss, pool, shown }: { swiss: Game; pool: Game; shown: number }) {
  const { App } = useGame(), my = App.state.teamId, made: Game[] = pool.steps.slice(0, Math.floor(shown / 2)).filter((s: Game) => !s.void);
  const out = new Set(made.flatMap(s => [s.a, s.b])), left = [...new Set<string>(pool.pairs.flat())].filter(id => !out.has(id)), now = shown ? pool.steps[Math.ceil(shown / 2) - 1] : null;
  const name = (id: string) => <><Logo id={id} big />{' '}<b>{swiss.T(id)}</b></>;
  return (
    <div className="card sw-pool"><div className="card-head"><h3>{/^\d/.test(pool.key) ? pool.key + ' 묶음' : pool.key}</h3><small>{pool.pairs.length + '경기'}</small></div>
      <div className="sw-pot">{left.length ? left.map(id => <span key={id} className="sw-ball"><Logo id={id} />{swiss.T(id)}</span>) : <small className="cr-dim">추첨 끝</small>}</div>
      <div className="sw-msg">{now && (shown % 2 ? <>{name(now.a)}{' 추첨 …'}</> : <>{name(now.a)}{' vs '}{name(now.b)}{' '}{now.void ? <em className="sw-void">{`무효 — ${pool.why || '이미 맞붙음'}, 다시 추첨`}</em> : <em className="sw-ok">확정</em>}</>)}</div>
      <div className="sw-pairs">{made.map((s, i) => <div key={i} className={cx('sw-pair', [s.a, s.b].includes(my) && 'me')}><Logo id={s.a} /><b>{swiss.T(s.a)}</b><span>vs</span><b>{swiss.T(s.b)}</b><Logo id={s.b} /></div>)}</div></div>
  );
}

// ---------- LCK컵 그룹 드래프트 ----------
const GROUPS: [string, string][] = [['A', '바론 그룹'], ['B', '장로 그룹']];
export function CupDraftPage({ cup }: { cup: Game }) {
  const { App, Clock, Fmt, Nav, Rivalry, Router, Schedule, Sim, UI } = useGame(), redraw = useRedraw();
  const Y = Schedule.season(), ev = cup.ev(Y), D = cup.day(Y), my = App.state.teamId, today = Clock.today(), T = (id: string) => Schedule.team(id), S = cup.st(), ready = ev && D, over = !!(S[Y] && S[Y].done);
  const live = ready && today === D && cup.mineIn(Y) && !over, d = ready && (live || over ? cup.cur(Y) : cup.fresh(Y)), turn = d && cup.turn(d), myTurn = live && turn && turn.by === my;
  // AI 차례는 한 팀씩 보여 준다
  useEffect(() => { if (!live || !turn || myTurn) return; const id = setTimeout(() => { if (Router.current() !== 'match-cupdraft') return; cup.aiStep(Y, d); redraw(); }, 1100); return () => clearTimeout(id); });
  useEffect(() => { if (d && d.done && !live && today === D) Nav.continueLabel(); });
  if (!ready) return <div className="cr-page"><PageHead title="LCK컵 그룹 드래프트" sub="이번 시즌 LCK컵 일정이 아직 없습니다." /></div>;
  const seeds: string[] = cup.seeds(Y), rank = (id: string) => seeds.indexOf(id) + 1, left: string[] = cup.left(Y, d);
  const pick = (id: string) => { cup.pick(Y, d, id); UI.toast(`${Sim.josa(T(id)!.short, '을', '를')} 지목했습니다`, 1600); redraw(); };
  const head: ReactNode = today < D ? `${Fmt.dayLabel(D)}에 열립니다. 주장(전 시즌 1 · 2위)이 먼저 지목하고, 지목된 팀이 그 그룹의 다음 팀을 지목합니다.`
    : live ? (myTurn ? <b className="cd-call">우리 차례입니다 — 다음 팀을 지목해 주세요</b> : `${Sim.josa(T(turn.by)!.short, '이', '가')} 고르는 중…`)
    : d.done ? `드래프트가 끝났습니다${d.by === 'auto' ? ' (사무국이 마무리)' : ''}. 두 그룹은 서로 맞붙고, 승점이 많은 그룹이 승리 그룹이 됩니다.` : '드래프트 진행 중';
  const slot = (g: string, i: number) => {
    const L = d[g], id = L[i], log = d.log.find((x: string[]) => x[1] === id);
    if (!id) return <div key={i} className="cd-slot empty"><span className="cd-n">{i + '픽'}</span><i>{turn && turn.g === g && L.length === i ? `${T(L[L.length - 1])!.short}의 지목 차례` : '—'}</i></div>;
    return <div key={i} className={cx('cd-slot', id === my && 'me')}><span className="cd-n">{i ? i + '픽' : '주장'}</span><TeamLogo team={T(id)} size="xs" /><b>{T(id)!.name}</b><small>{`${rank(id)}시드${log ? ` · ${T(log[0])!.short} 지목` : ''}`}</small></div>;
  };
  return (
    <div className="cr-page">
      <PageHead title={`${Y} LCK컵 그룹 드래프트`} sub={head} />
      <div className="cd-board">{GROUPS.map(([g, name]) => { const L: string[] = d[g]; return (
        <div key={g} className={cx('card cd-group', turn && turn.g === g && !d.done && 'turn')}><CardHead title={name} small={'주장 ' + T(L[0]!)!.short}><span className="cd-pw">평균 전력 <b>{(L.reduce((a, id) => a + cup.pw(id), 0) / L.length).toFixed(1)}</b></span></CardHead>
          {[0, 1, 2, 3, 4].map(i => slot(g, i))}{L.includes(my) && <div className="cd-mine">우리 그룹</div>}</div>); })}</div>
      {left.length > 0 && <div className="card"><CardHead title="남은 팀" small={`${left.length}팀 · 전력순`} />
        <div className="cd-left">{left.slice().sort((a, b) => cup.pw(b) - cup.pw(a)).map(id => { const rival = Rivalry.of(my, id); return (
          <button key={id} className={cx('cd-card', !myTurn && 'off')} data-t={id} disabled={!myTurn} onClick={() => pick(id)}><TeamLogo team={T(id)} size="sm" /><b>{T(id)!.name}</b><small>{`전력 ${cup.pw(id).toFixed(1)} · 지난 시즌 ${rank(id)}위${rival ? ' · ' : ''}`}{rival && <em>{'⚔ ' + rival.name}</em>}</small>{myTurn && <span className="btn-primary btn-sm">지목</span>}</button>); })}</div></div>}
      {d.log.length > 0 && <div className="card"><CardHead title="지목 기록" /><ol className="cd-log">{d.log.map(([a, b, g]: string[]) => { const x = T(a!), y = T(b!), end = (t: Game, u: string, v: string) => Sim.josa(t.short, u, v).slice(t.short.length); return (
        <li key={b}><TeamLogo team={x} size="xs" />{' '}<b>{x!.short}</b>{end(x, '이', '가') + ' '}<TeamLogo team={y} size="xs" />{' '}<b>{y!.short}</b>{end(y, '을', '를') + ' 지목 '}<small>{g === 'A' ? '바론' : '장로'}</small></li>); })}</ol></div>}
    </div>
  );
}

/** 예전 세이브 (cupV2 없음): 정해진 그룹만 */
export function CupGroups({ cup }: { cup: Game }) {
  const { Schedule } = useGame(), Y = Schedule.season(), d = cup.legacyGet(Y);
  return (
    <div className="cr-page"><PageHead title={`${Y} LCK컵 그룹`} sub="이 세이브는 예전 방식의 그룹 배정을 씁니다. 새 드래프트는 새 커리어부터 적용됩니다." />
      <div className="cd-board">{GROUPS.map(([g, name]) => <div key={g} className="card cd-group"><CardHead title={name} />{d[g].map((id: string) => { const t = Schedule.team(id); return <div key={id} className="cd-slot"><TeamLogo team={t} size="xs" /><b>{t!.name}</b></div>; })}</div>)}</div></div>
  );
}
