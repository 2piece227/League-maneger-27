// 구단 > 재정 · 샐러리캡 · 스폰서. 계산은 game/club.ts Club · game/finance.ts Fin
import { Fragment, useState, type ReactNode } from 'react';
import { useGame, useRedraw, type Game } from '../../game';
import { Bar, CardHead, cx, dots, Face, HeadStats, Ovr, PageHead, RoleIcon } from '../../common';

const minus = (v: number, text: string) => (v >= 0 ? '+' : '−') + text;

// ---------- 재정 ----------
//   위: 잔고(큰 숫자) · 연봉 예산 사용률 · 영입 예산 · 감독 계약 / 가운데: 수입 · 지출 구성(비중) · 잔고 추이 / 아래: 월별 수지 · 주요 스폰서 · 최근 큰 거래(장부)
export function FinancePage({ club }: { club: Game }) {
  const { Fin } = useGame(), d = club.financeData(), { t, year, bal, hist, net, lastNet, wage, wageLim, transfer, contract: c } = d, short = (v: number) => Fin.money(Math.round(v * 10) / 10);
  return (
    <div className="cr-page fn2">
      <div className="fn2-top">
        <div className="card fn2-hero"><small>{`구단 잔고 · ${Fin.OWNER_KO[Fin.owner(t)]}`}</small><b className={bal < 0 ? 'neg' : ''}>{Fin.money(bal)}</b>
          <span className={lastNet < 0 ? 'neg' : 'pos'}>{`${lastNet >= 0 ? '▲' : '▼'} ${short(Math.abs(lastNet))} ${hist.length ? `지난달(${hist.at(-1).m.slice(5)}월) 정산` : '한 달 예상'}`}</span>
          <p>{'연 예상 수지 '}<b className={net < 0 ? 'neg' : 'pos'}>{minus(net, short(Math.abs(net)))}</b>{d.redMonths > 0 && <>{' · '}<em className="neg">{`적자 ${d.redMonths}개월째`}</em></>}</p></div>
        <div className="card fn2-kpi"><small>선수 연봉 예산</small><b>{short(wage) + ' '}<i>{'/ ' + short(wageLim)}</i></b><Gauge value={wage} max={wageLim} warn={wage > wageLim} /><p>{wage > wageLim ? `예산보다 ${short(wage - wageLim)} 많습니다` : `여유 ${short(wageLim - wage)}`}{d.ending > 0 && <>{' '}<small className="cr-dim">{`· 오늘 계약이 끝나는 ${d.ending}명 제외`}</small></>}</p></div>
        <div className="card fn2-kpi"><small>{'이번 시즌 영입 예산 '}<span>바이아웃 · 이적</span></small>{transfer ? <><b>{short(Math.max(0, transfer.left)) + ' '}<i>{'남음 / ' + short(transfer.total)}</i></b><Gauge value={transfer.total - Math.max(0, transfer.left)} max={transfer.total} warn={transfer.left < 0} /><p>스토브리그마다 이사회가 새로 정합니다</p></> : <><b>-</b><p>이사회 미팅 뒤 정해집니다</p></>}</div>
        <div className="card fn2-kpi"><small>감독 계약 · 시즌 목표</small><b>{c && c.to ? dots(c.to) : '-'}<i>까지</i></b><p>{c && c.goal ? `${c.goal.text} (리그 ${c.goal.rank}위${c.goal.rank > 1 ? ' 안' : ''})` : '목표 미정'}</p><p>{'이사회 신뢰 '}<b>{d.trust}</b></p></div>
      </div>
      <div className="fn2-mid">
        <div className="card fn2-split">
          <div><h3>{'수입 '}<small>{'연 ' + short(year.ti)}</small></h3><Parts parts={year.inc} total={year.ti} names={Fin.INC_KO} kind="inc" />
            {d.goods.length > 0 && <p className="fn2-goods"><small>선수 굿즈 상위</small>{' '}{d.goods.map(([p, v]: Game, i: number) => <Fragment key={p.id}><b>{p.name}</b>{` ${short(v)}${i < d.goods.length - 1 ? ' · ' : ''}`}</Fragment>)}</p>}</div>
          <div><h3>{'지출 '}<small>{'연 ' + short(year.te)}</small></h3><Parts parts={year.exp} total={year.te} names={Fin.EXP_KO} kind="exp" /></div>
        </div>
        <Trend data={d} />
      </div>
      <div className="fn2-bot">
        <Months hist={hist} net={net} month={d.month} short={short} />
        <div className="card"><h3>{'주요 스폰서 '}<a className="fn2-link" href="#club-sponsors">전체 →</a></h3>{d.sponsors.length ? d.sponsors.map((x: Game) => <div key={x.slot} className="fn2-sp"><b>{Fin.label(t, x)}</b><span>{Fin.SLOTS[x.slot][0]}</span><em>{'연 ' + Fin.money(x.value)}</em></div>) : <p className="cr-dim">스폰서가 없습니다</p>}</div>
        <div className="card"><h3>{'최근 큰 거래 '}<small>이적료 · 바이아웃 · 계약금 · 추가 예산</small></h3>{d.ledger.length ? d.ledger.map((x: Game, i: number) => <div key={i} className="fn2-led"><span>{dots(x.date || '').slice(2)}</span><b>{x.label || '기타 지출입'}</b><em className={x.amount < 0 ? 'neg' : 'pos'}>{minus(x.amount, Fin.money(Math.abs(x.amount) / 1e8))}</em></div>) : <p className="cr-dim">아직 기록이 없습니다</p>}</div>
      </div>
    </div>
  );
}

const Gauge = ({ value, max, warn }: { value: number; max: number; warn: boolean }) => <div className={cx('fn2-gauge', warn && 'warn')}><i style={{ width: Math.min(100, value / (max || 1) * 100) + '%' }} /></div>;

/** 수입 · 지출 구성: 큰 것부터 막대 + 비중 */
function Parts({ parts, total, names, kind }: { parts: Record<string, number>; total: number; names: Record<string, string>; kind: string }) {
  const { Fin } = useGame();
  return <>{Object.entries(parts).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => <div key={k} className="fn2-row"><span>{names[k] || k}</span><div className={'fn2-bar ' + kind}><i style={{ width: Math.max(1.5, v / total * 100) + '%' }} /></div><b>{Fin.money(Math.round(v * 10) / 10)}</b><em>{Math.round(v / total * 100) + '%'}</em></div>)}</>;
}

/** 잔고 추이 그림: 정산 기록(실선) + 앞으로 12개월 예상(점선). 세로 영역 전체가 마우스 자리 (선이 얇아도 잡히게) */
function Trend({ data }: { data: Game }) {
  const { Fin } = useGame(), [hit, setHit] = useState<{ i: number; w: number; h: number } | null>(null), pts: { m: string; v: number; real: boolean }[] = data.trend, realN = pts.filter(x => x.real).length;
  const W = 600, H = 170, P = 8, lo = Math.min(0, ...pts.map(x => x.v)), hi = Math.max(1, ...pts.map(x => x.v)), end = pts[pts.length - 1]!, step = W / pts.length;
  const X = (i: number) => (P + i / Math.max(1, pts.length - 1) * (W - P * 2)).toFixed(1), Y = (v: number) => (P + (hi - v) / (hi - lo || 1) * (H - P * 2)).toFixed(1);
  const line = (a: number, b: number) => pts.slice(a, b).map((x, k) => `${k ? 'L' : 'M'}${X(a + k)},${Y(x.v)}`).join(' '), zero = Y(0), at = hit && pts[hit.i];
  return (
    <div className="card fn2-trend"><h3>{'잔고 추이 '}<small>{`${data.hist.length ? `실제 정산 ${data.hist.length}개월` : '첫 정산 전'} · 점선은 지금 수지 그대로 갈 때 12개월 예상`}</small></h3>
      <div className="fn2-svgw"><svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="fn2-svg" onMouseLeave={() => setHit(null)}>
        <line x1={P} x2={W - P} y1={zero} y2={zero} className="zero" />
        {realN > 1 && <path d={line(0, realN)} className="real" />}
        <path d={line(realN - 1, pts.length)} className={cx('proj', end.v < 0 && 'neg')} />
        {pts.map((x, i) => <rect key={x.m} x={(P + i / Math.max(1, pts.length - 1) * (W - P * 2) - step / 2).toFixed(1)} y="0" width={step.toFixed(1)} height={H} className="hit" onMouseMove={e => { const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect(); setHit({ i, w: box.width, h: box.height }); }} />)}
        <circle className="dot" r="4" cx={hit ? X(hit.i) : -10} cy={at ? Y(at.v) : -10} />
      </svg><div className={cx('fn2-tip', at && 'on')} style={at && hit ? { left: Math.min(hit.w - 150, Math.max(0, +X(hit.i) / W * hit.w - 70)), top: Math.max(0, +Y(at.v) / H * hit.h - 34) } : undefined}>{at && `${at.m.replace('-', '.')} ${at.real ? '잔고' : '예상'} ${Fin.money(Math.round(at.v * 10) / 10)}`}</div></div>
      <div className="fn2-axis"><span>{pts[0]!.m.replace('-', '.')}</span><span>0억 선</span><span>{`${end.m.replace('-', '.')} 예상 ${Fin.money(Math.round(end.v))}`}</span></div>
    </div>
  );
}

function Months({ hist, net, month, short }: { hist: Game[]; net: number; month: string; short: (v: number) => string }) {
  const { Fin } = useGame(), months: Game[] = hist.length ? hist : [{ m: month, net: net / 12, est: true }], max = Math.max(...months.map(x => Math.abs(x.net))) || 1;
  const bar = (v: number, sign: string) => <i style={{ height: v / max * 80 + '%' }}><em>{sign + short(v)}</em></i>;
  return (
    <div className="card"><h3>{'월별 수지 '}<small>{hist.length ? `최근 ${hist.length}개월 정산` : '첫 정산 전 · 예상'}</small></h3>
      <div className="fn2-months">{months.map(x => <div key={x.m} className="fn2-mo" title={`${x.m} ${Fin.money(Math.round(x.net * 10) / 10)}`}><div className="up">{x.net >= 0 && bar(x.net, '+')}</div><div className="dn">{x.net < 0 && bar(-x.net, '−')}</div><small>{x.est ? '예상' : x.m.slice(5) + '월'}</small></div>)}</div></div>
  );
}

// ---------- 샐러리캡 ----------
export function SalaryCap({ club }: { club: Game }) {
  const { Player } = useGame(), { t, rules, cap, pays, used, tax } = club.capData(), money = Player.money.bind(Player), lck = t.league === 'LCK' && !!cap, over = cap && used > cap.cap;
  return (
    <div className="cr-page">
      <PageHead title={<>{'샐러리캡 '}<small>{t.league}</small></>} sub={rules.join(' · ')}>
        <HeadStats items={[[cap ? cap.rule : '선수단 연봉 합계', money(used)], ['상한', cap ? money(cap.cap) : '없음'], ['여유', cap ? (over ? '초과 ' : '') + money(Math.abs(cap.cap - used)) : '-', over && 'warn'],
          ...(lck ? [['예상 부담금 (11월 1일)', money(tax), tax > 0 && 'warn'] as [string, ReactNode, string | false]] : [])]} />
      </PageHead>
      {cap ? <div className="card"><CardHead title="상한 사용률" />
        <div className="cap-bar"><i style={{ width: Math.min(100, used / cap.cap * 100) + '%' }} className={over ? 'over' : ''} /><span style={{ left: '100%' }}>상한</span></div>
        {cap.tiers.length > 1 && <div className="cap-tiers">{cap.tiers.map(([a, b, r]: [number, number, string]) => <div key={a} className={used > a ? 'on' : ''}><b>{`${a}억 초과${b < 999 ? ` ~ ${b}억` : ''}`}</b><span>{'사치세 ' + r}</span></div>)}</div>}
      </div> : <div className="card fx-empty"><b>이 리그는 연봉 상한이 없습니다</b><span>예산 안에서 자유롭게 계약할 수 있습니다.</span></div>}
      <div className="card"><CardHead title="선수 연봉" />
        {pays.map(({ p, v }: Game, i: number) => <div key={p.id} className={cx('cap-row', lck && i < 5 && 'top')} data-pid={p.id} onClick={() => Player.open(p.id)}><Face p={p} /><Ovr p={p} /><b>{p.name}</b><RoleIcon role={p.role} /><Bar ratio={v / pays[0].v} color="var(--gold)" /><span className="num">{money(v)}</span></div>)}
        {lck && <p className="cr-note">금색 표시 5명이 샐러리캡 계산에 들어갑니다.</p>}
      </div>
    </div>
  );
}

// ---------- 스폰서 ----------
const STATE: Record<string, [string, string]> = { ok: ['계약 중', 'stable'], talk: ['올해 만료', 'unstable'], vacant: ['공석', 'vacant'] };
export function Sponsors({ club, onFind }: { club: Game; onFind: (slot: number, redraw: () => void) => void }) {
  const { Fin, Player } = useGame(), redraw = useRedraw(), t = club.team(), rows: Game[] = club.sponsorRows(t), pending = Fin.st().pend || {}, money = Player.money.bind(Player);
  return (
    <div className="cr-page">
      <PageHead title="스폰서" sub="금액은 구단 명성 · 성적에 따라 정해지고, 국제대회 진출 · 우승 때 성과 보너스가 나옵니다"><HeadStats items={[['연간 스폰서 수입', money(Fin.sponsorIncome(t))], ['스폰서', `${rows.filter(x => x.st !== 'vacant').length}/${rows.length}`]]} /></PageHead>
      <div className="sp-grid">{rows.map((x, i) => { const [label, cls] = STATE[x.st]!, vacant = x.st === 'vacant'; return (
        <div key={i} className={'card sp-card ' + x.st}>
          <span className={'ot-st ' + cls}>{pending[i] ? '재계약 제안 도착' : label}</span>
          <b>{vacant ? x.slot : x.name}</b><span className="sp-cat">{vacant ? x.cat : x.slot}</span>
          {vacant ? <button className="btn-ghost sp-btn" data-slot={i} onClick={() => onFind(i, redraw)}>스폰서 찾기</button>
            : <div className="sp-val"><b>{money(x.value)}</b><small>{`연 · ${x.end.slice(0, 4)}년 말까지`}</small><small>{`보너스 국제대회 ${money(x.d.bonus.intl)} · 우승 ${money(x.d.bonus.won)}`}</small></div>}
        </div>); })}</div>
    </div>
  );
}
/** 스폰서 제안 고르기 (팝업) */
export function SponsorOffers({ slot, offers, onPick }: { slot: number; offers: Game[]; onPick: (i: number) => void }) {
  const { Fin, Player } = useGame(), [at, setAt] = useState(0), money = Player.money.bind(Player);
  return <><p className="cr-dim">{`${Fin.SLOTS[slot][1]} 업계에서 제안 ${offers.length}건이 왔습니다. 하나를 고르세요.`}</p>
    <div className="ln-list">{offers.map((d, i) => <label key={i} className="ln-row"><input type="radio" name="sp" value={i} checked={at === i} onChange={() => { setAt(i); onPick(i); }} /><b>{'연 ' + money(d.value)}</b><small>{`${d.end.slice(0, 4)}년 말까지 · 보너스 국제대회 ${money(d.bonus.intl)} · 우승 ${money(d.bonus.won)}`}</small></label>)}</div></>;
}
