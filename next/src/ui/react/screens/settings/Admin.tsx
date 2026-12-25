// 관리자 메뉴: 통계 · 그래프 · 코인/쿠폰 · 로그 · 관리. 서버에서 불러오기와 계산은 ui/pages/admin-log.ts AdminLog
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../../common';
import { useGame, useRedraw, type Game } from '../../game';
import { openModal } from '../../mount';

export type AdminTab = 'log' | 'graph' | 'events' | 'access' | 'ban';
const TITLE: Record<AdminTab, string> = { log: '통계', graph: '그래프', events: '코인 · 쿠폰', access: '로그', ban: '관리' };
const NEED: Record<AdminTab, string> = { log: 'dash', graph: 'dash', events: 'dash', access: 'logs', ban: 'bans' };

export function AdminPage({ log, tab }: { log: Game; tab: AdminTab }) {
  const redraw = useRedraw(), [ready, setReady] = useState(false), alive = useRef(true), track = useRef<HTMLDivElement>(null), need = NEED[tab], place = (log.days - 1) / 90 * 100 + '%';
  // 불러온 뒤 그린다. 불러오는 동안에는 앞의 내용을 그대로 둔다. 기간을 빨리 바꾸면 마지막 것만 쓴다
  const refresh = async (force = false) => {
    redraw();
    if (force || (need === 'dash' && (!log.data || log._d !== log.days))) {
      const my = log._req = (log._req || 0) + 1;
      await log.load(need); if (need === 'dash') log._d = log.days;
      if (my !== log._req || !alive.current) return;
    }
    setReady(true); redraw();
  };
  useEffect(() => { alive.current = true; void refresh(true); return () => { alive.current = false; }; }, []);
  const setDays = (d: number) => { d = Math.max(1, Math.min(91, Math.round(d))); if (d !== log.days) { log.days = d; void refresh(); } };
  const drag = (x: number) => { const r = track.current!.getBoundingClientRect(); setDays(1 + (x - r.left) / r.width * 90); };
  const Body = { log: Usage, graph: Graph, events: CoinsAndCoupons, access: Activity, ban: Bans }[tab];
  return (
    <div className="cr-page al-page">
      <div className="al-head"><h2>{TITLE[tab]}</h2><div className="al-hr"><span className="al-now-pill">{'현재 접속 '}<b className="al-now-n">{ready && log.data ? log.N((log.data.online || {}).all) : '—'}</b>명</span>
        <button className="al-ref" title="새로고침" aria-label="새로고침" onClick={e => { const b = e.currentTarget; b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin'); void refresh(true); }}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 4v5h-5" /></svg></button></div></div>
      <div className="al-range" hidden={need !== 'dash'}>
        <div className="al-rtop"><span>기간</span><b className="al-rv">{log.label(log.days)}</b></div>
        <div className="al-track" ref={track} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag(e.clientX); }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e.clientX); }}><div className="al-fill" style={{ width: place }} /><div className="al-knob" tabIndex={0} style={{ left: place }} onKeyDown={e => { if (e.key === 'ArrowRight') setDays(log.days + 1); if (e.key === 'ArrowLeft') setDays(log.days - 1); }} /></div>
        <div className="al-ticks"><span>1일</span><span>30일</span><span>60일</span><span>90일</span><span>전체</span></div>
      </div>
      <div className="al-body">{!ready ? <p className="al-empty">불러오는 중…</p> : log.err ? <div className="al-err">{'⚠ ' + log.err}</div> : <Body log={log} redraw={redraw} />}</div>
      <p className="al-note">{ready && !log.err && log.data && log.data.at ? `불러온 시각 ${log.ts(log.data.at)}` : ''}</p>
    </div>
  );
}
interface Part { log: Game; redraw: () => void }

// ---------- 부품 ----------
function Table({ head, children }: { head: string[]; children: ReactNode[] }) {
  return <table className="al-table al-t2"><thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{children.length ? children : <tr><td colSpan={head.length} className="al-empty-td">아직 기록이 없어요</td></tr>}</tbody></table>;
}
const Num = ({ bold, children }: { bold?: boolean; children: ReactNode }) => <td className={cx('al-n', bold && 'al-b')}>{children}</td>;
/** 터미널 모양 칸 */
function Terminal({ title, className, bodyClass, bodyRef, cursor = true, children }: { title: string; className?: string; bodyClass?: string; bodyRef?: React.Ref<HTMLDivElement>; cursor?: boolean; children: ReactNode }) {
  return <div className={cx('al-term', className)}><div className="al-term-bar"><i /><i /><i /><span>{title}</span></div><div className={cx('al-term-body', bodyClass)} ref={bodyRef}>{children}{cursor && <div className="al-tl al-cur">{'$ '}<span className="al-blink">▍</span></div>}</div></div>;
}
/** 한 줄 안의 칸들을 / 로 나눈다 */
const Slashed = ({ parts }: { parts: [string | undefined, ReactNode][] }) => <>{parts.map(([cls, x], i) => <Fragment key={i}>{i > 0 && <span className="s">/</span>}<span className={cls}>{x}</span></Fragment>)}</>;
const NoRows = () => <div className="al-tl t">아직 기록이 없어요</div>;

function Rank({ log, list, value, text }: { log: Game; list: Game[] | undefined; value: (x: Game) => number; text: (v: number) => string }) {
  if (!list || !list.length) return <p className="al-empty">아직 기록이 없어요</p>;
  const max = Math.max(1, ...list.map(value));
  return <ol className="al-rank">{list.map((x, i) => <li key={`${log.days}:${i}:${value(x)}`}><span className={'al-rk r' + (i + 1)}>{i + 1}</span><b>{x.who}</b><em className={x.member ? 'm' : 'g'}>{x.member ? '로그인' : '비로그인'}</em><small /><span className="al-rbar"><i style={{ width: value(x) / max * 100 + '%' }} /></span><b className="al-rt">{text(value(x))}</b></li>)}</ol>;
}

// ---------- 통계 ----------
function Usage({ log, redraw }: Part) {
  const T = log.T(), H = (s: number) => log.hms(s), N = (v: number) => log.N(v) + '대';
  return <>
    <section className="al-mode"><h3>전체</h3>
      <Table head={['전체 기기', '비로그인 기기', '로그인 기기', '총 사용 시간 (커리어 + 판타지)', '비로그인 사용 시간', '로그인 사용 시간']}>{[<tr key="t" className="al-live"><Num>{N(T.gd + T.md)}</Num><Num>{N(T.gd)}</Num><Num>{N(T.md)}</Num><Num>{H(T.gs + T.ms)}</Num><Num>{H(T.gs)}</Num><Num>{H(T.ms)}</Num></tr>]}</Table></section>
    <Mode log={log} redraw={redraw} id="career" title="커리어 모드" nav={log.CAREER_NAV} />
    <Mode log={log} redraw={redraw} id="fantasy" title="판타지 모드" nav={log.FANTASY_NAV} />
  </>;
}
function Mode({ log, redraw, id, title, nav }: Part & { id: 'career' | 'fantasy'; title: string; nav: Game[] }) {
  const M = log.M(id), H = (s: number) => log.hms(s), boxes = (log.openBox ||= {}), career = id === 'career', lg = log.tabTime('mode', 'legacy');
  return (
    <section className="al-mode"><h3>{title}</h3>
      <Table head={['비로그인 기기', '로그인 기기', '총 사용 시간', '비로그인 사용 시간', '로그인 사용 시간']}>{[<tr key="s"><Num>{log.N(M.gd) + '대'}</Num><Num>{log.N(M.md) + '대'}</Num><Num bold>{H(M.gs + M.ms)}</Num><Num>{H(M.gs)}</Num><Num>{H(M.ms)}</Num></tr>]}</Table>
      {career && <div className="al-sub">{'그중 레거시 모드 '}<small>{`${H(lg.gs + lg.ms)} (비로그인 ${H(lg.gs)} · 로그인 ${H(lg.ms)}) · 2026.12.25 업데이트부터 셈`}</small></div>}
      <details className="al-fold" data-k={id} open={!!boxes[id]} onToggle={e => { if (boxes[id] !== e.currentTarget.open) { boxes[id] = e.currentTarget.open; redraw(); } }}>
        <summary>{(career ? '경기 판 수 · ' : '경기 · 온라인 대련 · 팩 · 강화 · ') + '메뉴 · 탭별 이용 시간 '}<small>펼치기</small></summary>
        {log.kinds(id).map((k: Game) => <Kinds key={k.title} log={log} {...k} />)}
        {!career && <div className="al-sub">{'교환 '}<small>{log.N((log.data || {}).trades) + '회'}</small></div>}
        <div className="al-sub">{'메뉴 · 탭별 이용 시간 '}<small>화면별 합계 (두 모드에 같은 화면이 있으면 같은 값)</small></div>
        <Table head={['메뉴', '탭', '비로그인 시간', '로그인 시간', '총 시간']}>{nav.flatMap(m => m.tabs.map((t: Game, i: number) => { const r = log.tabTime(m.id, t.id); return <tr key={m.id + t.id} className={i ? '' : 'al-mtop'}><th>{i ? '' : m.label}</th><td>{t.label}</td><Num>{H(r.gs)}</Num><Num>{H(r.ms)}</Num><Num bold>{H(r.gs + r.ms)}</Num></tr>; }))}</Table>
      </details></section>
  );
}
/** 종류별 표. data: {종류: {n, memberDev, guestDev, memberSec, guestSec}}, names에 없는 종류도 뒤에 붙인다 */
function Kinds({ log, title, data, names, unit, time }: { log: Game; title: string; data: Game; names: [string, string][]; unit: string; time: boolean }) {
  const D = data || {}, order = names.map(x => x[0]), label = Object.fromEntries(names), H = (s: number) => log.hms(s);
  const rows = [...order.filter(k => D[k]), ...Object.keys(D).filter(k => !order.includes(k))].map(k => { const x = D[k] || {}; return { k, n: +x.n || 0, gd: +x.guestDev || 0, md: +x.memberDev || 0, gs: +x.guestSec || 0, ms: +x.memberSec || 0 }; });
  const sum = (f: 'n' | 'gs' | 'ms') => rows.reduce((a, r) => a + r[f], 0), times = (gs: number, ms: number) => time && <><Num>{H(gs)}</Num><Num>{H(ms)}</Num><Num bold>{H(gs + ms)}</Num></>;
  return <>
    <div className="al-sub">{title}</div>
    <Table head={['종류', unit === '판' ? '판 수' : '횟수', '비로그인 기기', '로그인 기기', ...(time ? ['비로그인 시간', '로그인 시간', '총 시간'] : [])]}>{[
      ...rows.map(r => <tr key={r.k}><th>{label[r.k] || r.k || '기타'}</th><Num bold>{log.N(r.n) + unit}</Num><Num>{log.N(r.gd) + '대'}</Num><Num>{log.N(r.md) + '대'}</Num>{times(r.gs, r.ms)}</tr>),
      ...(rows.length ? [<tr key="합계" className="al-sum"><th>합계</th><Num bold>{log.N(sum('n')) + unit}</Num><Num>—</Num><Num>—</Num>{times(sum('gs'), sum('ms'))}</tr>] : []),
    ]}</Table>
  </>;
}

// ---------- 그래프 ----------
function Graph({ log }: Part) {
  const C = log.M('career'), F = log.M('fantasy'), T = log.T(), cs = C.ms + C.gs, fs = F.ms + F.gs, all = T.md + T.gd, days = Math.min(90, log.days);
  const cp = cs + fs ? Math.round(cs / (cs + fs) * 1000) / 10 : 50, mp = all ? Math.round(T.md / all * 1000) / 10 : 0, rest = (v: number) => Math.round((100 - v) * 10) / 10;
  return (
    <div className="al-charts al-charts-g">
      <div className="al-chart"><h4>{'모드 비율 '}<small>커리어 · 판타지 (접속 시간 기준)</small></h4>
        <div className="al-bar"><div className="al-seg-c" style={{ width: cp + '%' }}><span>{'커리어 ' + (cs + fs ? cp + '%' : '—')}</span></div><div className="al-seg-f" style={{ width: 100 - cp + '%' }}><span>{'판타지 ' + (cs + fs ? rest(cp) + '%' : '—')}</span></div></div>
        <div className="al-legend"><i className="c" />{`커리어 모드 ${log.hms(cs)} `}<i className="f" />{`판타지 모드 ${log.hms(fs)}`}</div></div>
      <div className="al-chart al-pie-box"><h4>{'기기 비율 '}<small>로그인 · 비로그인</small></h4>
        <div className="al-pie-wrap"><div className="al-pie" style={{ '--a': mp + '%' } as React.CSSProperties}><div className="al-pie-in"><b>{log.N(all)}</b><small>전체 기기</small></div></div>
          <div className="al-legend al-legend-v"><div><i className="m" />{'로그인 '}<b>{mp + '%'}</b>{' '}<small>{log.N(T.md) + '대'}</small></div><div><i className="g" />{'비로그인 '}<b>{(all ? rest(mp) : 0) + '%'}</b>{' '}<small>{log.N(T.gd) + '대'}</small></div></div></div></div>
      <Visits log={log} />
      <div className="al-chart al-trend"><h4>{'이용 시간 TOP 5 '}<small>{log.label(log.days)}</small></h4><Rank log={log} list={(log.data || {}).top} value={x => +x.sec || 0} text={v => log.hms(v)} /></div>
      <div className="al-chart al-trend"><h4>{'시간대별 사용량 '}<small>{`${days === 1 ? '오늘' : `최근 ${days}일 합계`} · 한 시간마다 접속 기기 (한국 시간)`}</small></h4><Hours log={log} /></div>
    </div>
  );
}

/** 접속 기록 선 그래프: 1일이면 시간마다, 그 밖엔 하루마다 (전체 = 최근 90일) */
function Visits({ log }: { log: Game }) {
  const one = log.days === 1, pts: { l: string; v: number }[] = log.visits(), W = 760, H = 220, L = 40, R = 12, T = 14, B = 26, n = pts.length, top = Math.max(...pts.map(p => p.v)), max = Math.max(10, Math.ceil(top * 1.1 / 10) * 10);
  const x = (i: number) => L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)), y = (v: number) => T + (1 - v / max) * (H - T - B), step = Math.max(1, Math.ceil(n / 8)), sum = pts.reduce((a, p) => a + p.v, 0);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  return (
    <div className="al-chart al-trend"><h4>{'접속 기록 '}<small>{`${one ? '오늘 · 시간마다' : `${log.label(log.days)} · 하루마다`} · 로그인 + 비로그인 기기`}</small></h4>
      <div className="al-lc-sum">{one ? '오늘 접속 ' : '기간 합계 '}<b>{sum.toLocaleString()}</b>{'대 · 평균 '}<b>{Math.round(sum / n).toLocaleString()}</b>{(one ? '/시간' : '/일') + ' · 최고 '}<b>{top.toLocaleString()}</b></div>
      <svg className="al-lc" viewBox={`0 0 ${W} ${H}`}>
        <defs><linearGradient id="alLg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff3a8" stopOpacity=".35" /><stop offset="1" stopColor="#fff3a8" stopOpacity="0" /></linearGradient></defs>
        {[0, .25, .5, .75, 1].map(f => <Fragment key={f}><line x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} className="g" /><text x={L - 6} y={y(max * f) + 4} textAnchor="end">{Math.round(max * f)}</text></Fragment>)}
        {pts.map((p, i) => ((i % step === 0 && n - 1 - i >= step * .6) || i === n - 1) && <text key={i} x={x(i)} y={H - 6} textAnchor={i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'}>{p.l}</text>)}
        <path d={`${line}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill="url(#alLg)" /><path d={line} className="ln" />
        {pts.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.v)} r={n > 40 ? 2 : 3.2} className="pt"><title>{`${p.l} · ${p.v.toLocaleString()}대`}</title></circle>)}
      </svg></div>
  );
}

/** 0~23시 막대. 누르면 그 시간대 자세히 */
function Hours({ log }: { log: Game }) {
  const redraw = useRedraw(), D: Game[] = log.hourData(), max = Math.max(10, Math.ceil(Math.max(...D.map(x => Math.max(x.m, x.g))) / 10) * 10), avg = Math.round(D.reduce((a, x) => a + x.m + x.g, 0) / D.length / 2), now = new Date().getHours();
  const pct = (n: number) => n / max * 100, bar = (n: number) => ({ height: Math.max(3, pct(n)) + '%' }), at = log.selH != null && D[log.selH];
  return <>
    <div className="al-hc">
      <div className="al-hc-plot">{D.map(x => <div key={x.h} className={cx('al-hc-col', x.h % 2 === 1 && 'odd', log.selH === x.h && 'sel')} data-h={x.h} title={`${x.h}시 · 로그인 ${x.m}대 · 비로그인 ${x.g}대`} onClick={() => { log.selH = x.h; redraw(); }}><div className={cx('al-hc-bar m', x.h === now && 'now')} style={bar(x.m)} /><div className="al-hc-bar g" style={bar(x.g)} /></div>)}<div className="al-hc-avg" style={{ bottom: pct(avg) + '%' }} /></div>
      <div className="al-hc-axis"><span style={{ bottom: '100%' }}>{max}</span><span style={{ bottom: pct(avg) + '%' }}>{avg}<em>평균</em></span><span style={{ bottom: 0 }}>0</span></div>
      <div className="al-hc-x">{D.map(x => <span key={x.h}>{x.h === now ? <b className="al-hc-now">{x.h}</b> : x.h}</span>)}</div>
      <div className="al-hc-unit">(시)</div>
    </div>
    <div className="al-legend"><i className="m" />{'로그인 기기 '}<i className="g" />비로그인 기기</div>
    <div className="al-hd-box">{at ? <div className="al-hd"><b className="al-hd-t">{`${at.h}시 ~ ${at.h + 1}시`}</b>
      <span><i className="m" />{'로그인 '}<b>{log.N(at.m) + '대'}</b>{` · ${log.hms(at.ms)}`}</span><span><i className="g" />{'비로그인 '}<b>{log.N(at.g) + '대'}</b>{` · ${log.hms(at.gs)}`}</span><span className="al-hd-sum">{'합계 '}<b>{log.N(at.m + at.g) + '대'}</b>{` · ${log.hms(at.ms + at.gs)}`}</span></div>
      : <div className="al-hd al-hd-empty">막대를 누르면 그 시간대의 로그인 · 비로그인 사용 기기와 사용 시간이 나와요</div>}</div>
  </>;
}

// ---------- 코인 · 쿠폰 ----------
function CoinsAndCoupons({ log, redraw }: Part) {
  const C = (log.data || {}).coins || {}, held: Game[] = C.topHeld || [], given = +C.given || 0, event = +C.event || 0, period = log.label(log.days), coin = (v: number) => '🪙 ' + log.N(v);
  const card = (title: string, value: string, note: string) => <div className="al-cc" key={title + value + note}><span>{title}</span><b>{value}</b><small>{note}</small></div>;
  const cp = log.couponPage();
  return <>
    <div className="al-coin-cards">
      {card('전체 지급 코인', coin(given), `${period} · 보상 · 경기 · 이벤트 · 쿠폰 합계`)}
      {card('이벤트 코인', coin(event), `일일보상 · 기간 이벤트 · 쿠폰${given ? ` · 전체의 ${Math.round(event / given * 100)}%` : ''}`)}
      {card('가장 많이 가진 사람', held[0] ? held[0].who : '—', held[0] ? `보유 ${coin(held[0].coins)}` : '아직 기록이 없어요')}
    </div>
    <div className="al-charts">
      <div className="al-chart"><h4>{'코인 많이 번 TOP 5 '}<small>{period}</small></h4><Rank log={log} list={C.topEarned} value={x => +x.coins || 0} text={coin} /></div>
      <div className="al-chart"><h4>{'코인 많이 가진 TOP 5 '}<small>지금 보유</small></h4><Rank log={log} list={held} value={x => +x.coins || 0} text={coin} /></div>
    </div>
    <div className="al-chart al-cp"><h4>{'쿠폰 '}<small>{`지금까지 만든 쿠폰 ${cp.total}개`}</small></h4>
      <div className="al-seg2 al-cps">{[['new', '최신순'], ['admin', '관리자 권한순'], ['live', '유효한 순']].map(([k, label]) => <button key={k} data-so={k} className={cp.sort === k ? 'on' : ''} onClick={() => { log.cpSort = k; log.cpPage = 1; redraw(); }}>{label}</button>)}</div>
      <div className="al-ev-wrap"><Table head={['코드', '이름', '종류', '보상', '기간', '상태', '표시', '사용']}>{cp.rows.map((c: Game) => (
        <tr key={c.key}><td><code className="al-code">{c.code}</code></td><td>{c.name}</td><td><em className={'al-tag ' + c.kind[1]}>{c.kind[0]}</em></td><td>{c.reward}</td><td className="al-ev-t">{c.period}</td><td><span className={'al-ev ' + c.state[1]}>{c.state[0]}</span></td>
          <td>{c.hidden ? <em className="al-tag g">숨김</em> : <em className="al-tag m">공개</em>}{c.infinite && <>{' '}<em className="al-tag g">무제한</em></>}</td><td className="al-n">{c.used}</td></tr>
      ))}</Table></div>
      {cp.pages > 1 && <div className="al-pager">{Array.from({ length: cp.pages }, (_, i) => <button key={i} data-pg={i + 1} className={i + 1 === cp.page ? 'on' : ''} onClick={() => { log.cpPage = i + 1; redraw(); }}>{i + 1}</button>)}</div>}</div>
  </>;
}

// ---------- 로그 ----------
const KIND: Record<string, string> = { in: 'in', out: 'out', coupon: 'in', gain: 'in' };
function Activity({ log }: Part) {
  const L: Game[] = log.logs || [], box = useRef<HTMLDivElement>(null), sus: Game[] = log.suspects(L), two = (v: number) => String(v).padStart(2, '0');
  // 창 높이는 30줄까지 (휴대폰에서 줄이 접혀도 30번째 줄 끝에서 자른다)
  useLayoutEffect(() => { const b = box.current!, rows = b.querySelectorAll('.al-tl'); if (rows.length > 30) b.style.maxHeight = Math.ceil(rows[29]!.getBoundingClientRect().bottom - b.getBoundingClientRect().top + parseFloat(getComputedStyle(b).paddingBottom)) + 'px'; }, [L]);
  const time = (at: string) => { const d = new Date(at); return `[${d.getMonth() + 1}/${d.getDate()} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}]`; };
  return <>
    <Terminal key={L.length} title={`활동 로그 — 최근 ${L.length}건 (최대 100줄, 이전 기록 자동 삭제 · 30줄 넘으면 아래로 스크롤) · 형식: [시간] 유저 이름/로그인 유무/IP/모드/내용`} bodyClass="al-log-main" bodyRef={box}>
      {L.length ? L.map((r, i) => <div key={i} className="al-tl"><span className="t">{time(r.at)}</span>{' '}<Slashed parts={[['u', r.who || '?'], [r.member ? 'lm' : 'lg', r.member ? '로그인' : '비로그인'], ['ip', r.ip || '—'], ['md', r.mode || '—'], ['al-ev ' + (KIND[r.kind] || 'mv'), r.content || r.kind]]} /></div>) : <NoRows />}
    </Terminal>
    <Terminal className="al-ban-term al-sus" cursor={false} title={`의심스러운 명단 — 위 로그 ${L.length}줄에서 자동 검사 · 밴은 관리 탭에서 (IP 복사)`}>
      {sus.length ? sus.map((x, i) => <div key={i} className="al-tl"><Slashed parts={[[x.lv > 1 ? 'al-sus-hi' : 'al-sus-lo', x.lv > 1 ? '⚠ 높음' : '△ 확인'], ['u', x.who], ['ip', x.ip || '—'], [undefined, x.why]]} /></div>) : <div className="al-tl t">의심스러운 기록이 없어요</div>}
    </Terminal>
  </>;
}

// ---------- 관리: IP 밴 / 해제 ----------
function Bans({ log, redraw }: Part) {
  const [ip, setIp] = useState(''), [msg, setMsg] = useState(''), [round, setRound] = useState(0), input = useRef<HTMLInputElement>(null), ask = useReason();
  const b = log.bans || { list: [], hist: [] }, un = log.banMode === 'unban';
  const send = async (fn: string, args: Game) => {
    try {
      const r = await log.call(fn, args); if (r && r.ok === false) return setMsg(r.msg || '실패했어요');
      await log.load('bans'); if (log.err) return setMsg(log.err);
      setIp(''); setMsg(''); setRound(n => n + 1); redraw();
    } catch (e) { setMsg((e as Error).message); }
  };
  const go = () => {
    const v = ip.trim();
    if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(v) && !/^[0-9a-f:]+$/i.test(v)) return setMsg('IP 형식이 올바르지 않아요');
    if (!un) return ask.open(v, reason => void send('admin_ban', { p_ip: v, p_reason: reason }));
    if (confirm(`${v} 밴을 풀까요?`)) void send('admin_unban', { p_ip: v });
  };
  const mode = (m: string) => { log.banMode = m; setMsg(''); redraw(); input.current?.focus(); };
  return <>
    <div className="al-ban-form"><div className="al-seg2">{[['ban', '밴'], ['unban', '해제']].map(([m, label]) => <button key={m} data-m={m} className={(m === 'unban') === un ? 'on' : ''} onClick={() => mode(m!)}>{label}</button>)}</div><input ref={input} className="al-ban-ip" placeholder="IP 주소 입력 (예: 118.205.63.248)" inputMode="decimal" autoComplete="off" value={ip} onChange={e => setIp(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') go(); }} /><button className={cx('al-ban-go', un && 'un')} onClick={go}>{un ? '해제' : '밴'}</button></div>
    <p className="al-ban-msg">{msg}</p>
    <Terminal className="al-ban-term" title={`밴 · 해제 내역 — ${b.hist.length}건 · 형식: [시간] 구분/IP/사유`}>{b.hist.length ? b.hist.map((h: Game, i: number) => <div key={i} className="al-tl"><span className="t">{`[${log.ts(h.at)}]`}</span>{' '}<Slashed parts={[[h.type === 'ban' ? 'out' : 'in', h.type === 'ban' ? '밴' : '해제'], ['ip', h.ip], [undefined, h.reason || '—']]} /></div>) : <NoRows />}</Terminal>
    <h4 className="al-sub">{'현재 밴된 IP '}<small>{b.list.length + '개'}</small></h4>
    {b.list.length ? <table className="al-table al-ban-t"><thead><tr><th>IP</th><th>밴한 시간</th><th>사유</th></tr></thead><tbody>{b.list.map((x: Game) => <tr key={x.ip}><td className="al-mono">{x.ip}</td><td className="al-mono">{log.ts(x.at)}</td><td>{x.reason}</td></tr>)}</tbody></table> : <p className="al-empty">밴된 IP가 없어요</p>}
    <h4 className="al-sub">{'조작 의심 기록 '}<small>랭킹 · 코인 확인 · 게임이 찾은 흔적</small></h4>
    <div className="al-sec"><Cheats key={round} log={log} /></div>
    {ask.box}
  </>;
}

/** 사유를 적는 창 */
function useReason() {
  const [who, setWho] = useState<{ name: string; done: (reason: string) => void } | null>(null);
  return { open: (name: string, done: (reason: string) => void) => setWho({ name, done }), box: who && createPortal(<ReasonBox name={who.name} onClose={() => setWho(null)} onDone={who.done} />, document.body) };
}
function ReasonBox({ name, onClose, onDone }: { name: string; onClose: () => void; onDone: (reason: string) => void }) {
  const [text, setText] = useState(''), [warn, setWarn] = useState(''), input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  const ok = () => { const r = text.trim(); if (!r) return setWarn('사유를 입력해야 밴할 수 있어요'); onClose(); onDone(r); };
  return <div className="al-modal" onClick={e => { if (e.target === e.currentTarget) onClose(); }}><div className="al-modal-c"><h4>{name + ' 밴'}</h4><textarea ref={input} className="al-reason" rows={3} maxLength={200} placeholder="밴 사유를 적어주세요" value={text} onChange={e => setText(e.target.value)} /><p className="al-ban-msg">{warn}</p><div className="al-modal-b"><button className="al-cancel" onClick={onClose}>취소</button><button className="al-ok" onClick={ok}>밴하기</button></div></div></div>;
}

const MISSING = /does not exist|Could not find/i;
/** 조작 의심 기록 · 숨긴 랭킹 · 랭킹 참여 금지 (눌러서 불러온다) */
function Cheats({ log }: { log: Game }) {
  const game = useGame(), [d, setD] = useState<Game>(null), [state, setState] = useState<'' | 'loading' | { error: string }>(''), [msg, setMsg] = useState(''), ask = useReason();
  const load = async () => { setState('loading'); try { setD(await log.call('admin_flags')); setMsg(''); setState(''); } catch (e) { const m = (e as Error).message; setState({ error: MISSING.test(m) ? '서버에 조작 방지 SQL(20261220000000_anticheat.sql)을 먼저 실행해 주세요' : m }); } };
  const send = async (fn: string, args: Game) => { try { const r = await log.call(fn, args); if (r && r.ok === false) return setMsg(r.msg || '실패했어요'); void load(); } catch (e) { setMsg((e as Error).message); } };
  const hide = (uid: string, board: string, on: boolean) => { if (!on || confirm('이 랭킹 줄을 숨길까요? (다시 보이기로 되돌릴 수 있습니다)')) void send('admin_rank_hide', { p_uid: uid, p_board: board, p_hide: on }); };
  const wallet = async (uid: string) => {
    let w: Game; try { w = await log.call('admin_wallet', { p_uid: uid }); } catch (e) { const m = (e as Error).message; return setMsg(MISSING.test(m) ? '서버에 지갑 SQL(20261221000000_fz_wallet.sql)을 먼저 실행해 주세요' : m); }
    openModal(game, { title: `${w.name || '계정'} 코인 장부`, body: <Ledger log={log} w={w} />, actions: [{ label: '닫기', primary: true }] });
  };
  if (state === 'loading') return <p className="al-empty">불러오는 중…</p>;
  if (state) return <p className="al-ban-msg">{state.error}</p>;
  if (!d) return <button className="btn-ghost sm al-sec-load" onClick={() => void load()}>불러오기</button>;
  const F: Game[] = d.flags || [], H: Game[] = d.hidden || [], B: Game[] = d.bans || [], small = (label: string, onClick: () => void) => <>{' '}<button className="btn-ghost sm" onClick={onClick}>{label}</button></>;
  return <>
    <Terminal className="al-ban-term" title={`의심 기록 — ${F.length}건 · 형식: [시간] 종류/누구/내용`}>{F.map((x, i) => <div key={i} className="al-tl"><span className="t">{`[${log.ts(x.at)}]`}</span>{' '}<span className={x.level >= 2 ? 'out' : 'mv'}>{log.SEC_KO[x.kind] || x.kind}</span>{` / ${x.who || '-'}${x.ip ? ` (${x.ip})` : ''} / ${log.flagText(x)}`}
      {x.uid && (x.detail || {}).board && small('랭킹에서 숨기기', () => hide(x.uid, x.detail.board, true))}{x.uid && <>{small('코인 장부', () => void wallet(x.uid))}{small('랭킹 금지', () => ask.open('이 계정', reason => void send('admin_rank_ban', { p_uid: x.uid, p_reason: reason, p_ban: true })))}</>}</div>)}</Terminal>
    <h4 className="al-sub">{'숨긴 랭킹 '}<small>{H.length + '줄'}</small></h4>
    {H.length ? <table className="al-table"><thead><tr><th>이름</th><th>랭킹</th><th>점수</th><th>이유</th><th /></tr></thead><tbody>{H.map((x, i) => <tr key={i}><td>{x.name}</td><td>{log.boardName(x.board)}</td><td className="al-mono">{Number(x.score).toLocaleString()}</td><td>{log.WHY_KO[x.flag] || log.SEC_KO[x.flag] || x.flag}</td><td><button className="btn-ghost sm" onClick={() => hide(x.uid, x.board, false)}>다시 보이기</button></td></tr>)}</tbody></table> : <p className="al-empty">숨긴 랭킹이 없어요</p>}
    <h4 className="al-sub">{'랭킹 참여 금지 '}<small>{B.length + '명'}</small></h4>
    {B.length ? <table className="al-table"><thead><tr><th>이름</th><th>사유</th><th>시간</th><th /></tr></thead><tbody>{B.map((x, i) => <tr key={i}><td>{x.name || '-'}</td><td>{x.reason}</td><td className="al-mono">{log.ts(x.at)}</td><td><button className="btn-ghost sm" onClick={() => { if (confirm('랭킹 참여 금지를 풀까요? (숨긴 랭킹은 따로 다시 보이기를 눌러야 합니다)')) void send('admin_rank_ban', { p_uid: x.uid, p_reason: '', p_ban: false }); }}>해제</button></td></tr>)}</tbody></table> : <p className="al-empty">랭킹 참여 금지가 없어요</p>}
    <p className="al-ban-msg al-sec-msg">{msg}</p>
    {ask.box}
  </>;
}

const REASON: Record<string, string> = { migrate: '처음 옮김', reset: '새 판타지', match: '경기 보상', prize: '대회 상금', scrim: '스크림', daily: '일일보상', coupon: '쿠폰', event: '이벤트 전환', sell: '카드 판매', dup: '중복 조각', pack: '팩 구매', token: '토큰 구매' };
function Ledger({ log, w }: { log: Game; w: Game }) {
  return <>
    <p>{'서버 잔액 🪙 '}<b>{w.coins == null ? '지갑 없음' : Number(w.coins).toLocaleString()}</b>{` · 최근 ${w.ledger.length}줄`}</p>
    <Terminal className="al-ban-term" title="형식: [시간] 이유 근거 / 금액 → 잔액">{w.ledger.map((x: Game, i: number) => <div key={i} className="al-tl"><span className="t">{`[${log.ts(x.at)}]`}</span>{` ${REASON[x.reason] || x.reason} ${String(x.ref).slice(0, 24)} / `}<span className={x.amount < 0 ? 'out' : 'in'}>{(x.amount > 0 ? '+' : '') + Number(x.amount).toLocaleString()}</span>{` → ${Number(x.bal).toLocaleString()}`}</div>)}</Terminal>
  </>;
}
