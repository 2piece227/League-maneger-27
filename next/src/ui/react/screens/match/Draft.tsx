// 밴픽 보드(d2)와 전환 화면(세트 시작 · 픽 공개 · 밴픽 완료). 규칙 · 코치 노트 문장 · 고른 챔피언(sel) · 필터는 ui/pages/draft.ts Draft (밴픽 상태 S는 저장에 남는다)
//   온라인 대련(game/fantasy/online-match.ts Online)도 칸 · 밴 줄 · 정보 카드 · 챔피언 목록을 같이 쓴다
import { isSanta } from '../../../xmas';
import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { useGame, type Game } from '../../game';
import { ChampIcon, cx, Face, RoleIcon, TeamLogo } from '../../common';

export type Side = 'B' | 'R';
/** 챔피언 큰 그림을 바탕으로 */
export const splash = (ch: Game): CSSProperties => ({ backgroundImage: `url('${new URL(ch.splash || '', location.href).href}')` });
const byRole = (G: Game) => (a: Game, b: Game) => G.ROLES.indexOf(a.role) - G.ROLES.indexOf(b.role);
const useChamps = (): Record<string, Game> => useGame().Champions.byId;

/** 글자를 바깥(타이머)에서 바꾸는 자리: 다시 그릴 때마다 지금 값을 써넣는다 */
export function LiveText({ className, text }: { className: string; text: string | number }) {
  const el = useRef<HTMLElement>(null);
  useLayoutEffect(() => { el.current!.textContent = String(text); });
  return <em ref={el} className={className} />;
}

/** 위쪽 띠: 두 팀 · 가운데 칸. me: 우리 진영에 붙는 말 */
export function DraftTop({ S, title, phase, steps, exit }: { S: Game; title: string; phase: React.ReactNode; steps?: React.ReactNode; exit?: React.ReactNode }) {
  const { Draft, Season } = useGame(), B = Draft.side(S, 'B'), R = Draft.side(S, 'R'), sc = Season.seriesScore(S.series);
  const score = (t: Game) => S.series.bo > 1 && <span className="d2-sc">{sc[t.id] || 0}</span>, logo = (t: Game) => <TeamLogo team={S.online ? { ...t, id: undefined } : t} size="lg" />;
  return (
    <header className="d2-top">
      <div className="d2-tm">{logo(B)}<b>{B.name}</b><small>{'블루' + (S.us === 'B' ? ' · 우리' : '')}</small>{score(B)}</div>
      <div className="d2-mid"><div className="d2-ev">{title}</div><div className="d2-ph">{phase}</div>{steps}</div>
      <div className="d2-tm r">{score(R)}<small>{(S.us === 'R' ? '우리 · ' : '') + '레드'}</small><b>{R.name}</b>{logo(R)}</div>
      {exit}
    </header>
  );
}

/** 픽 한 칸: 고른 챔피언 · 지금 누른 챔피언(미리보기, 두 장 연속 픽 차례에는 안 보인다) · 선수 */
export function PickSlot({ S, k, i }: { S: Game; k: Side; i: number }) {
  const { Draft, Player } = useGame(), champs = useChamps(), x = S.picks[k][i], p = Draft.lineup(Draft.side(S, k))[i];
  const st = Draft.ORDER[S.step], len = S.picks[k].length, pair = !S.done && Draft.pairAt(S);
  const cur = !S.done && st[0] === k && st[1] === 'pick' && (len === i || (pair && len + 1 === i));
  const hover = (cur && !pair && k === S.us && Draft.ourTurn(S) && Draft.sel) || null, ch = champs[x ? x.c : hover];
  const who = x && Player.find(x.pid)?.p, ms = x && who ? Draft.mast(who, x.c) : null;
  return (
    <div className={cx('d2-slot', cur && 'cur', !x && 'empty', hover && 'hover')}>{ch && <div className="d2-art" style={splash(ch)} />}
      {x && k === S.us && ms && <span className={cx('d2-m', ms.sig && 'sig')} title={who.name + ' 숙련'}>{ms.sig ? 'SIG' : '숙련 ' + ms.m}</span>}
      <div className="d2-in"><span className="d2-pl">{p ? p.name : '공석'}</span><b className="d2-ch">{ch ? ch.name : cur ? '고르는 중…' : '대기'}</b></div></div>
  );
}

export function BanRow({ S, k }: { S: Game; k: Side }) {
  const { Draft } = useGame(), at = !S.done && Draft.ORDER[S.step][0] === k && Draft.ORDER[S.step][1] === 'ban' ? S.bans[k].length : -1;
  return <>{[0, 1, 2, 3, 4].map(i => { const c = S.bans[k][i], id = c || (i === at && k === S.us && Draft.sel); return <div key={i} className={cx('d2-ban', c && 'x', i === at && 'cur', i === 2 && 'gap')}>{id && <ChampIcon id={id} />}</div>; })}</>;
}

/** 고른 챔피언(없으면 코치 1순위)의 정보와 확정 단추.  */
export function PickCard({ S, onLock }: { S: Game; onLock: () => void }) {
  const { Draft, G, Stats } = useGame(), champs = useChamps(), us = S.us, step = Draft.ORDER[S.step];
  const c = Draft.sel || (us && step && step[0] === us ? (Draft.suggest(S, us, 1)[0] || {}).c : null), ch = c && champs[c];
  if (!ch) return <div className="d2-card empty"><p>챔피언을 누르면 메타 · 숙련 정보가 여기에 나옵니다.</p></div>;
  const pr = Math.round(Draft.metaShow(c) * 100), wr = Math.round(Stats.wr(c) * 100), tier = Draft.tierShow(c), worth = (x: Game) => x.m + (x.sig ? 5 : 0);
  const roles = (Object.entries(Draft.share(c)) as [string, number][]).filter(([, v]) => v >= .15).sort((a, b) => b[1] - a[1]).map(([r]) => G.ROLE_KO[r]).join(' · ') || '-';
  const list = (k: Side): Game[] => Draft.lineup(Draft.side(S, k)).map((p: Game, i: number) => p ? { p, r: G.ROLES[i], ...Draft.mast(p, c) } : null).filter(Boolean).sort((a: Game, b: Game) => worth(b) - worth(a));
  const row = (x: Game, threat: boolean, third: boolean) => <div key={x.r} className={cx('d2-who', threat && 'th', third && 'x3')}><span className="d2-ps">{G.ROLE_KO[x.r]}</span><span>{x.p.name}<div className="d2-mb"><i style={{ width: x.m * 5 + '%' }} /></div></span><b className={cx(x.sig && 'sig')}>{(x.sig ? 'SIG ' : '') + x.m}</b></div>;
  const mine = Draft.ourTurn(S), kind = step ? step[1] : 'pick', avail = !Draft.taken(S).has(c);
  return (
    <div className="d2-card">
      <div className="d2-cart" style={splash(ch)}><div><b>{ch.name}</b><em>{`${tier !== 'C' ? tier + '급 메타' : '비주류'} · 프로 승률 ${wr}%`}</em></div></div>
      <div className="d2-col"><h5>메타 · 이번 패치</h5>
        <div className="d2-rate">밴픽률<div className="d2-bb"><i style={{ width: pr + '%' }} /></div><b>{pr + '%'}</b></div>
        <div className="d2-rate">승률<div className="d2-bb wr"><i style={{ width: wr + '%' }} /></div><b>{wr + '%'}</b></div>
        <h5>갈 수 있는 포지션</h5><div className="d2-roles">{roles}</div></div>
      <div className="d2-col"><h5>우리 팀 — 누가 할 수 있나</h5>{us && list(us).slice(0, 3).map((x, i) => row(x, false, i === 2))}
        <h5>상대 — 위협</h5>{us && list(Draft.opp(S)).slice(0, 2).map(x => row(x, true, false))}</div>
      <div className="d2-go"><button className="btn-primary dr-lockin" disabled={!(mine && Draft.sel && avail)} onClick={onLock}>{kind === 'ban' ? '밴 확정' : '픽 확정'}</button>
        <small>{mine ? (Draft.sel ? (avail ? '확정하면 되돌릴 수 없습니다' : '이미 나온 챔피언입니다') : '추천 챔피언입니다. 목록에서 고르세요') : S.mode === 'delegate' && us ? '코치에게 맡긴 상태입니다' : '상대 차례입니다'}</small></div></div>
  );
}

/** 챔피언 목록 단추들 (필터 · 검색 · 정렬은 Draft.gridRows). onPick이 없으면(온라인) 목록 상자가 누름을 받는다 */
export function ChampGrid({ S, onPick }: { S: Game; onPick?: (c: string) => void }) {
  const { Draft } = useGame();
  return <>{Draft.gridRows(S).map(({ c, t, u, o, off }: Game) => (
    <button key={c.id} className={cx('d2-c', off && 'off', Draft.sel === c.id && 'sel')} data-c={c.id} title={`${c.name} · ${t}등급${u.m ? ` · 우리 최고 숙련 ${u.m}` : ''}${o.m ? ` · 상대 최고 숙련 ${o.m}` : ''}`} onClick={onPick && !off ? () => onPick(c.id) : undefined}>
      <img src={c.icon} alt="" loading="lazy" />{t !== 'C' && <i className={'d2-t ' + t}>{t}</i>}{S.us && u.sig && <i className="d2-s">SIG</i>}{S.us && (o.sig || o.m >= 14) && <i className="d2-o" />}<span>{c.name}</span></button>))}</>;
}

const NOTE: Record<string, string> = { guess: '추측', rec: '추천', react: '반응', warn: '주의' };
/** 코치 노트 (최근 것부터). 문장(x)은 코치 코드가 만든 글로 <b>가 들어 있다 */
function Notes({ S, onPick, onPair }: { S: Game; onPick: (c: string) => void; onPair: (pair: string[]) => void }) {
  const { Draft } = useGame(), champs = useChamps(), taken: Set<string> = Draft.taken(S), all: Game[] = S.notes || [];
  if (!all.length) return <p className="dn-empty">밴픽이 시작되면 코치가 상대 의도와 추천을 여기에 적습니다.</p>;
  return <>{all.map((n, i) => (
    <div key={S.id + i} className="dn-note"><div className={'dn-k ' + n.t}><i>{NOTE[n.t]}</i><small>{n.when || ''}</small></div><p dangerouslySetInnerHTML={{ __html: n.x }} />
      {n.pair && <button className={cx('dn-pair', n.pair.some((c: string) => taken.has(c)) && 'off')} data-pair={n.pair.join(',')} onClick={() => onPair(n.pair)}><ChampIcon id={n.pair[0]} />{Draft.nm(n.pair[0])}<i>+</i><ChampIcon id={n.pair[1]} />{Draft.nm(n.pair[1])}<em>{S.picks[S.us] && Draft.ourTurn(S) ? '첫 장 고르기' : '추천 조합'}</em></button>}
      {n.chips && <div className="dn-chips">{n.chips.map((c: string) => champs[c] && <button key={c} className={cx('dn-chip', taken.has(c) && 'off')} data-c={c} onClick={() => { if (!taken.has(c)) onPick(c); }}><ChampIcon id={c} />{Draft.nm(c)}</button>)}</div>}</div>)).reverse()}</>;
}

const SORTS: [string, string][] = [['meta', '메타 등급'], ['us', '우리 숙련도'], ['opp', '상대 숙련도'], ['name', '이름']];
/** el: 이 보드가 든 화면 상자 (다음 차례로 넘어갈 때 Draft가 다시 그린다) */
export function DraftBoard({ el, S }: { el: HTMLElement; S: Game }) {
  const { Draft, G, MatchLock, Season } = useGame(), step = Draft.ORDER[Math.min(S.step, Draft.ORDER.length - 1)], mine = Draft.ourTurn(S), us = S.us, actK: Side = step[0];
  const ct = Draft.coach(Draft.side(S, us || 'B')), redraw = () => Draft.reboard(el, S), choose = (c: string) => { Draft.sel = c; redraw(); };
  const side = (k: Side) => (
    <section className={'d2-team ' + k.toLowerCase()}><h4><span>{k === 'B' ? `${Draft.side(S, 'B').short} · 블루` : `레드 · ${Draft.side(S, 'R').short}`}</span></h4>{[0, 1, 2, 3, 4].map(i => <PickSlot key={i} S={S} k={k} i={i} />)}
      <p className="d2-hint">{k === us ? '포지션은 밴픽이 끝난 뒤 전술 화면에서 바꿀 수 있습니다.' : us ? '상대 포지션은 경기 시작 직전에 공개됩니다. 지금은 픽 순서대로 놓여 있습니다.' : ''}</p></section>);
  return (
    <div className="d2 dr-board">
      <DraftTop S={S} title={(S.series.bo > 1 ? Season.tag(S.series, S.game) : '단판') + (S.fearless.length ? ' · 피어리스' : '') + (S.official ? '' : S.scrim ? (isSanta(S.scrim) ? ' · 산타와 승부하기' : ' · 스크림') : ' · 연습')}
        phase={<><span>{Draft.PHASE(S.step)}</span><b className={actK.toLowerCase()}>{`${Draft.side(S, actK).short} ${step[1] === 'ban' ? '밴' : '픽'}${S.mode === 'delegate' && actK === us ? ' · 코치' : ''}`}</b><LiveText className={cx('dr-timer', !(mine && Draft.timerOn) && 'off')} text={mine ? Draft.timerOn ? Draft.left : '시간 제한 없음' : ''} /></>}
        steps={<div className="d2-steps">{Draft.ORDER.map(([k, kind]: [string, string], i: number) => <i key={i} className={cx(i < S.step ? k.toLowerCase() : i === S.step && 'now', kind)} />)}</div>}
        exit={!MatchLock.on() && <button className="d2-exit" title="밴픽 화면 닫기" onClick={() => Draft.exit(S)}>✕</button>} />
      <div className="d2-bans"><div className="d2-bside"><BanRow S={S} k="B" /></div><div className="d2-lock">{S.fearless.length > 0 && <><b>{S.fearless.length}</b>피어리스로 잠김</>}</div><div className="d2-bside r"><BanRow S={S} k="R" /></div></div>
      <main className="d2-main">
        {side('B')}
        <section className="d2-pool">
          <div className="d2-bar">
            <div className="d2-tabs">{['ALL', ...G.ROLES].map((r: string) => <button key={r} className={cx(Draft.roleF === r && 'on')} data-r={r} onClick={() => { Draft.roleF = r; redraw(); }}>{r === 'ALL' ? '전체' : <><RoleIcon role={r} />{G.ROLE_KO[r]}</>}</button>)}</div>
            <input className="d2-q" type="search" placeholder="챔피언 검색" value={Draft.q} onChange={e => { Draft.q = e.target.value; redraw(); }} />
            <select className="d2-sort" value={Draft.sort} onChange={e => { Draft.sort = e.target.value; redraw(); }}>{SORTS.map(([v, l]) => <option key={v} value={v}>{'정렬: ' + l}</option>)}</select>
          </div>
          <div className="d2-legend"><span><i className="d2-t S">S</i> 메타 등급</span><span><i className="d2-s">SIG</i> 우리 시그니처</span><span><i className="d2-o" /> 상대가 잘함</span><span>어두운 칸 = 밴 · 픽 · 피어리스</span></div>
          <div className="d2-grid"><ChampGrid key={[S.id, S.step, Draft.roleF, Draft.sort, Draft.q].join('|')} S={S} onPick={choose} /></div>
          <PickCard S={S} onLock={() => Draft.lock(el, S)} />
        </section>
        {side('R')}
        <aside className="d2-coach">
          <div className="d2-ch-h">{ct.p ? <Face p={ct.p} /> : <div className="pl-ph pl-ph-empty">?</div>}<div><b>{ct.name + ' 코치의 노트'}</b><small>{`밴픽 ${ct.r}/20 · ${Draft.grade(ct.r)}`}</small></div></div>
          {S.mode === 'delegate' && us && <div className="d2-dg">{`위임 중 · ${ct.name} 코치가 우리 차례를 고르고 전술도 추천대로 채워 둡니다.`}</div>}
          <div className="d2-feed"><Notes S={S} onPick={choose} onPair={pair => { const c = mine && pair.find(x => !Draft.taken(S).has(x)); if (c) choose(c); }} /></div>
          <div className="d2-ft">
            <div className="d2-tools">밴픽 타이머<div className="seg d2-tseg">{Draft.TIMES.map((v: number) => <button key={v} className={cx((Draft.timerOn ? Draft.TIME : 0) === v && 'on')} data-v={v} onClick={() => Draft.setTime(el, S, v)}>{v ? v + '초' : '없음'}</button>)}</div></div>
            <div className="d2-dgb">{S.mode === 'direct' ? <button className="pri dr-deleg" onClick={() => { S.mode = 'delegate'; Draft.next(el, S); }}>{ct.name + ' 코치에게 맡기기'}</button> : us && <button className="pri dr-take" onClick={() => Draft.take(el, S)}>직접 하기</button>}
              {S.official || S.scrim ? <button className="dr-result" onClick={() => Draft.resultOnly(S)}>결과만 보기</button> : <button className="dr-quit" onClick={() => Draft.quit()}>밴픽 그만두기</button>}</div>
            <p className="d2-note">{S.mode === 'delegate' && us ? '언제든 직접 하기로 돌아올 수 있습니다.' : '추천 칩을 누르면 그 챔피언을 고릅니다. 코치의 밴픽 역량이 낮을수록 추측이 틀릴 때가 많습니다.'}</p>
          </div>
        </aside>
      </main>
    </div>
  );
}

// ---------- 전환 화면 (Draft.overlay가 잠깐 띄운다) ----------
export function DraftIntro({ S }: { S: Game }) {
  const { Draft, Schedule, Season } = useGame(), B = Draft.side(S, 'B'), R = Draft.side(S, 'R'), sc = Season.seriesScore(S.series), m = S.official && Schedule.all.find((x: Game) => x.id === S.series.key), ev = m && Schedule.eventOf(m);
  return (
    <div className="d2-intro"><div className="d2-vs">
      <div className="d2-vsd"><TeamLogo team={B} size="xl" /><b>{B.name}</b><small>블루 진영</small></div>
      <div className="d2-vsc"><small>{ev ? ev.label : S.scrim ? (isSanta(S.scrim) ? '산타와 승부하기' : '스크림') : '연습 밴픽'}</small>{S.series.bo > 1 ? <><b>{`${sc[B.id] || 0} : ${sc[R.id] || 0}`}</b><em>{Season.tag(S.series, S.game)}</em></> : <><b>VS</b><em>단판</em></>}</div>
      <div className="d2-vsd r"><TeamLogo team={R} size="xl" /><b>{R.name}</b><small>레드 진영</small></div>
    </div><div className="d2-lt">밴픽 준비 중…</div><div className="d2-lbar"><i /></div></div>
  );
}
/** 방금 고른 챔피언 공개. picks: { c 챔피언, k 진영, n 몇 번째 픽 } 하나 또는 둘 */
export function PickReveal({ S, picks }: { S: Game; picks: Game[] }) {
  const { Draft, Stats } = useGame(), champs = useChamps();
  const rate = (label: string, v: number, wr?: boolean) => <div className="d2-rr">{label}<div className={cx('d2-rbb', wr && 'wr')}><i style={{ '--w': v + '%' } as CSSProperties} /></div><span>{v + '%'}</span></div>;
  return (
    <div className={cx('d2-reveal', picks.length > 1 && 'two')}>{picks.map(({ c, k, n }) => { const ch = champs[c]; return ch && (
      <div key={c} className={'d2-rv ' + k.toLowerCase()} style={splash(ch)}><div className="d2-rvt"><small>{`${Draft.side(S, k).short} ${n}픽`}</small><b>{ch.name}</b>
        {rate('밴픽률', Math.round(Draft.metaShow(c) * 100))}{rate('프로 승률', Math.round(Stats.wr(c) * 100), true)}</div></div>); })}</div>
  );
}
/** 밴픽 완료: 두 팀 조합. 상대 포지션은 숨긴다 */
export function DraftDone({ S, foot }: { S: Game; foot: string }) {
  const { Draft, G, Player, Season } = useGame(), champs = useChamps();
  const row = (k: Side) => { const t = Draft.side(S, k), mine = k === S.us, L: Game[] = mine ? S.picks[k].slice().sort(byRole(G)) : S.picks[k]; return (
    <div className={'d2-dn-row ' + k.toLowerCase()}><div className="d2-dn-tm"><TeamLogo team={t} size="lg" /><b>{t.name}</b><small>{(k === 'B' ? '블루' : '레드') + (mine ? ' · 우리' : '')}</small></div>
      <div className="d2-dn-cards">{L.map((x, i) => { const ch = champs[x.c] || {}, p = mine && Player.find(x.pid)?.p; return (
        <div key={x.c} className="d2-dn-c" style={{ ...splash(ch), animationDelay: (k === 'B' ? 0 : .35) + i * .08 + 's' }}><span>{mine ? <><RoleIcon role={x.role} />{p ? p.name : ''}</> : '포지션 비공개'}</span><b>{ch.name || x.c}</b></div>); })}</div></div>); };
  return <div className="d2-done"><div className="d2-dn-h"><small>{S.series.bo > 1 ? Season.tag(S.series, S.game) : '단판'}</small><b>밴픽 완료</b></div>{row('B')}{row('R')}<div className="d2-dn-f">{foot}</div></div>;
}
