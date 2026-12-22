// 커리어 > 업적: 감독 티어 · 분야별 점수 · 업적 칸. 계산은 game/recruit.ts Chal
import type { CSSProperties } from 'react';
import { useGame, useRedraw, type Game } from '../game';
import { cx, OldHtml, PageHead } from '../common';

const n = (v: number) => v.toLocaleString(), ko = (v: number) => v.toLocaleString('ko-KR');

export function ChallengesPage({ chal }: { chal: Game }) {
  const { Fantasy, Ranking } = useGame(), redraw = useRedraw();
  if (Fantasy.on()) return <div className="cr-page"><PageHead title="업적" sub="커리어 모드 전용입니다." /><div className="card"><p className="pk-note">업적은 커리어 모드 감독 기록으로 매깁니다. 판타지에는 없습니다.</p></div></div>;
  const R = chal.eval(); if (!R) return <div className="placeholder-view"><p>업적을 불러오지 못했습니다</p></div>;
  const C = Ranking.careerScore() || { trophy: 0, score: R.total }, T = Ranking.tier(C.score), all: Game[] = R.L;   // 감독 티어: 랭킹과 같은 감독 점수로
  const list = all.filter(x => chal._cat === 'all' || x.cat === chal._cat).sort((a, b) => b.t - a.t || +(a.nx < 0) - +(b.nx < 0)), pick = (k: string) => { chal._cat = k; redraw(); };
  const color = { '--tc': T.color } as CSSProperties;
  return (
    <div className="cr-page ch-page">
      <div className="card ch-head">
        <div className="ch-grade" style={color}><OldHtml html={Ranking.emblem(T, 'lg')} /><div><small>감독 티어</small><b style={{ color: T.color }}>{T.short + ' '}<em>{n(T.lp) + 'LP'}</em></b>
          <i className="rk-mt-bar"><u style={{ width: (T.div ? T.lp : 100) + '%', background: T.color }} /></i><span className="ch-nx">{T.next ? `${T.next}까지 ${n(T.need)}점` : '마스터 · 랭킹 10위 안 그랜드마스터 · 3위 안 챌린저'}</span></div></div>
        <div className="ch-sum">{[['감독 점수', n(C.score)], ['업적 포인트', n(R.total)], ['우승 포인트', n(C.trophy)], ['달성한 업적', `${all.filter(x => x.t >= 0).length} / ${all.length}`]].map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
        {R.titles.length > 0 && <div className="ch-titles"><small>칭호</small>{R.titles.map((t: string) => <span key={t}>{t}</span>)}</div>}
        <p className="ch-note">감독 점수 = 우승 포인트 + 업적 포인트 + 국제대회 출전(30) · 승리(1). 이 점수로 감독 티어(아이언 ~ 마스터, 단계마다 IV → I)가 정해지고 커리어 랭킹에 그대로 올라갑니다. 업적은 단계마다 아이언 5 · 브론즈 10 · 실버 20 · 골드 35 · 플래티넘 55 · 다이아 80 · 마스터 120점이 쌓입니다.</p>
      </div>
      <div className="ch-cats"><button data-c="all" className={chal._cat === 'all' ? 'on' : ''} onClick={() => pick('all')}>전체<small>{n(R.total)}</small></button>
        {chal.CATS.map(([k, icon, name]: [string, string, string]) => { const L = all.filter(x => x.cat === k); return <button key={k} data-c={k} className={chal._cat === k ? 'on' : ''} onClick={() => pick(k)}><i>{icon}</i>{name}<small>{`${n(L.reduce((s, x) => s + x.p, 0))} · ${L.filter(x => x.t >= 0).length}/${L.length}`}</small></button>; })}</div>
      <div className="ch-grid">{list.map(x => <Cell key={x.id} x={x} chal={chal} />)}</div>
    </div>
  );
}

function Cell({ x, chal }: { x: Game; chal: Game }) {
  const { Ranking } = useGame(), now = x.t >= 0 ? chal.TIERS[x.t] : null, next = x.nx >= 0 ? chal.TIERS[x.nx] : null, unit = x.id === 'rate' ? '%' : '', shown = ko(x.v) + unit;
  const from = now ? x.th[x.t] : 0, goal = next ? x.th[x.nx] : 0, done = next ? Math.max(0, Math.min(100, (x.v - from) / Math.max(1, goal - from) * 100)) : 100;
  return (
    <div className={cx('ch-c', now ? 't-' + now[0] : 'none')}>
      <div className="ch-badge">{now ? <OldHtml html={Ranking.emblem({ k: now[0], name: now[1], short: now[1] }, 'md')} /> : '·'}</div>
      <div className="ch-main"><b>{x.name}{x.title && <>{' '}<em title="마스터 칭호">{'🎖 ' + x.title}</em></>}</b><small>{x.desc}</small>
        <div className="ch-pbar"><u style={{ width: done.toFixed(0) + '%' }} /></div>
        <div className="ch-foot"><span>{(now ? now[1] : '미달성') + (x.p ? ` · ${x.p}점` : '')}</span><span>{next ? `${shown} / ${ko(goal) + unit} → ${next[1]}` : `${shown} · 최고 단계`}</span></div>
        <div className="ch-steps">{x.th.map((v: number | null, i: number) => v != null && <i key={i} className={cx('t-' + chal.TIERS[i][0], i <= x.t && 'on')} title={`${chal.TIERS[i][1]} ${v}`} />)}</div></div>
    </div>
  );
}
