// 전술 회의(d3): 승리 공식 · 핵심 선수 · 공격성 · 세부 설정. 계산과 누름 처리(tacAct)는 ui/pages/tactics.ts Draft
import { useGame, type Game } from '../../game';
import { ChampIcon, cx, Face, RoleIcon } from '../../common';
import { DraftTop, LiveText, splash } from './Draft';

/** 온라인 대련에서 다르게 보이는 것: 남은 시간 · 확정 뒤 기다리기 · 확정 단추 (game/fantasy/online-match.ts Online.tacInfo) */
export interface OnlineTactics { left: number; low: boolean; limit: number; sent: boolean; ready: boolean; opp: string; send: () => void }

export function Tactics({ S, act, online }: { S: Game; act: (kind: string, v?: string, key?: string) => void; online?: OnlineTactics }) {
  const { Champions, Draft, G, MatchLock, Player, Schedule, Season, Sim, Style } = useGame(), us = S.us, opp = us === 'B' ? 'R' : 'B', my = Draft.side(S, us), ot = Draft.side(S, opp);
  const T = S.tactics[us], I = T.ins, R = Draft.insOf(S.rec), P = T.plan, RP = S.rec.plan, played = Draft.setResult(S), lock = S.phase === 'ready' || !!played, off = lock || !!online?.sent;
  const sc = Season.seriesScore(S.series), fits = Draft.winFits(S, us), ct = Draft.coach(my), mine: Game[] = S.picks[us].slice().sort((a: Game, b: Game) => G.ROLES.indexOf(a.role) - G.ROLES.indexOf(b.role));
  const cU = Style.comp(S.picks[us].map((x: Game) => x.c)), cO = Style.comp(S.picks[opp].map((x: Game) => x.c)), star = (on: boolean) => on && <i className="t3-star" title="코치 추천">★</i>;
  const pick = (kind: string, v: string, on: boolean, rec: boolean, label: string, cls = '', key?: string, title?: string) => <button key={v} className={cx(cls, on && 'on')} {...(kind === 'ins' ? { 'data-ins': key, 'data-v': v } : kind === 'role' ? { 'data-role': key, 'data-v': v } : { ['data-' + kind]: v })} title={title} disabled={off} onClick={() => act(kind, v, key)}>{label}{star(rec)}</button>;
  const unit = S.series.fixed ? '판' : '세트', over = played && Season.seriesOver(S.series), real = S.official || S.scrim;
  return (
    <div className="d2 d3 dr-tac">
      <DraftTop S={S} title={S.series.bo > 1 ? Season.tag(S.series, S.game) : '단판'} phase={<><span>전술 회의</span>{online && <LiveText className={cx('dr-timer od-tac-time on', online.low && 'low')} text={online.left} />}</>} />
      <main className="t3-main">
        <section className="t3-left dr-tac-top">
          <h4>{my.short + ' 조합 '}<small>{lock ? '' : '두 장을 눌러 서로 바꾸기'}</small></h4>
          {mine.map(x => { const ch = Champions.byId[x.c] || {}, p = Player.find(x.pid)?.p, ms = p ? Draft.mast(p, x.c) : { m: 0 }, odd = !Draft.fits(x.c, x.role); return (
            <button key={x.role} className={cx('t3-pc', Draft._swap === x.role && 'on', P.key === x.pid && 'key', odd && 'off-role')} data-swap={x.role} disabled={off} style={splash(ch)} onClick={() => act('swap', x.role)}>
              <span className="t3-pos"><RoleIcon role={x.role} />{p ? p.name : '공석'}{P.key === x.pid && <em>핵심</em>}</span><b>{ch.name || x.c}</b><small>{(ms.m ? `숙련 ${ms.m}${ms.sig ? ' · SIG' : ''}` : '기록 없음') + (odd ? ' · 주 포지션 아님' : '')}</small></button>); })}
        </section>
        <section className="t3-center">
          <div className="t3-step"><h3><i>1</i>{'승리 공식 '}<small>이 경기를 어떻게 이길지 하나만 고르세요</small></h3>
            <div className="t3-wins">{(Object.entries(Draft.WIN) as [string, Game][]).sort((a, b) => fits[b[0]] - fits[a[0]]).map(([id, w]) => (
              <button key={id} className={cx('t3-win', P.win === id && 'on', fits[id] < 42 && 'bad')} data-win={id} disabled={off} onClick={() => act('win', id)}>
                <b>{w.n}{star(RP.win === id)}</b><p>{w.d}</p><div className="t3-fit"><span>조합 적합</span><div><i style={{ width: fits[id] + '%' }} /></div><em>{fits[id] >= 60 ? '잘 맞음' : fits[id] >= 42 ? '보통' : '무리'}</em></div></button>))}</div></div>
          <div className="t3-row2">
            <div className="t3-step"><h3><i>2</i>{'핵심 선수 '}<small>정글 동선과 공략 라인이 이 선수 쪽으로</small></h3>
              <div className="t3-keys">{mine.map(x => { const p = Player.find(x.pid)?.p; return p && <button key={x.role} className={cx(P.key === x.pid && 'on')} data-key={x.pid} disabled={off} onClick={() => act('key', x.pid)}><RoleIcon role={x.role} />{p.name}{star(RP.key === x.pid)}</button>; })}</div></div>
            <div className="t3-step"><h3><i>3</i>공격성</h3>
              <div className="seg t3-aggr">{Draft.AGGR.map(([v, n, d]: string[]) => pick('aggr', v!, I.aggr === v, RP.aggr === v, n!, '', undefined, d))}</div></div>
          </div>
          <details className="t3-detail" open={!!Draft._detailOpen} onToggle={e => { Draft._detailOpen = e.currentTarget.open; }}><summary>{'세부 설정 '}<small>{P.custom ? '직접 바꾼 내용이 있습니다 · 승리 공식을 다시 고르면 초기화' : '승리 공식이 채워 둔 값입니다. 필요할 때만 바꾸세요'}</small></summary>
            <div className="dr-ins">{(Object.entries(Draft.INS) as [string, Game][]).map(([key, [label, opts]]) => <div key={key} className="dr-ins-row"><span>{label}</span><div className="seg">{opts.map(([v, n, d]: string[]) => pick('ins', v!, I[key] === v, R[key] === v, n!, '', key, d || ''))}</div></div>)}</div>
            <div className="dr-rt">{G.ROLES.map((r: string) => { const x = S.picks[us].find((y: Game) => y.role === r), p = x && Player.find(x.pid)?.p; return (
              <div key={r} className="dr-rt-row"><div className="dr-rt-who"><RoleIcon role={r} /><b>{p ? p.name : '공석'}</b></div><div className="dr-rt-opts">{Draft.ROLE_TAC[r].map(([id, n]: string[]) => pick('role', id!, T.roles[r] === id, S.rec.roles[r] === id, n!, 'dr-opt sm', r))}</div></div>); })}</div>
          </details>
        </section>
        <aside className="t3-right">
          <div className="d2-ch-h">{online ? <div><b>전술 분석</b><small>두 조합을 비교한 조언입니다</small></div> : <>{ct.p ? <Face p={ct.p} /> : <div className="pl-ph pl-ph-empty">?</div>}<div><b>{ct.name + ' 코치'}</b><small>{`밴픽 ${ct.r}/20 · ${Draft.grade(ct.r)}`}</small></div></>}</div>
          <div className="t3-coach dr-advice">
            <p className="t3-say">{Draft.tacLine(S, us, P)}</p>
            {Draft.advice(S, us).map(([t, x]: string[], i: number) => <p key={i} className={'adv ' + t}>{x}</p>)}
          </div>
          <div className="t3-cmp"><h5>{'조합 비교 '}<span><i className="u" />{my.short + ' '}<i className="o" />{ot.short}</span></h5>
            {(Object.entries(Style.DIMS) as [string, string][]).map(([d, l]) => <div key={d} className="t3-dim"><span>{l}</span><div><i className="u" style={{ width: Math.round(cU[d] * 100) + '%' }} /><i className="o" style={{ width: Math.round(cO[d] * 100) + '%' }} /></div></div>)}</div>
          <div className="t3-opp"><h5>{ot.short + ' 조합 '}<small>포지션은 경기 시작 때 공개</small></h5><div>{S.picks[opp].map((x: Game) => <span key={x.c} title={(Champions.byId[x.c] || {}).name || ''}><ChampIcon id={x.c} /></span>)}</div>
            <div className="t3-bans">{[...S.bans[us], ...S.bans[opp]].map((c: string, i: number) => { const ch = Champions.byId[c]; return ch && <img key={i} className="sq-ic ban" src={ch.icon} alt="" title={ch.name} loading="lazy" />; })}</div></div>
        </aside>
      </main>
      <footer className="t3-foot dr-tac-foot">
        {online ? online.sent
          ? <><span className="cr-dim">{'전술을 확정했습니다. ' + (online.ready ? '' : `${online.opp} 님의 전술을 기다리는 중…`)}</span><button className="btn-primary" disabled>확정 완료</button></>
          : <><span className="cr-dim">{`★ 추천 · ${online.limit}초 안에 확정하지 않으면 지금 고른 전술로 시작합니다${online.ready ? ' · 상대는 확정했습니다' : ''}`}</span><button className="btn-ghost dr-rec" onClick={() => act('rec')}>추천대로</button><button className="btn-primary od-tac-ok" onClick={online.send}>전술 확정 ▶</button></>
        : <>
          <span className="cr-dim">{played ? `${S.game}${Sim.josa(unit, '은', '는')} ${Schedule.team(played.win)!.short} 승리로 끝났습니다 (${Sim.clock(played.t)} · 킬 ${played.kills.B}:${played.kills.R}).` : `★ 코치 추천 · ${my.short} ${sc[my.id] || 0} : ${sc[ot.id] || 0} ${ot.short}`}</span>
          {S.phase !== 'ready' ? <><button className="btn-ghost dr-rec" onClick={() => act('rec')}>코치 추천대로</button><button className="btn-primary dr-ok" onClick={() => act('ok')}>전술 확정 · 경기 시작 ▶</button></>
            : over ? <button className="btn-primary dr-done" onClick={() => act('done')}>{real ? '계속' : '밴픽 마치기'}</button>
            : played ? <button className="btn-primary dr-nextset" onClick={() => act('nextset')}>{`${S.game + 1}${unit} 밴픽 →`}</button>
            : <><button className="btn-primary dr-watch" onClick={() => act('watch')}>{S.game + '세트 경기 시작'}</button>{!MatchLock.on() && <button className="btn-ghost dr-done" onClick={() => act('done')}>밴픽 마치기</button>}</>}
        </>}
      </footer>
    </div>
  );
}
