// 카드 강화 창과 강화 연출. 성공 여부 · 저장 · 연출의 시간은 game/fantasy/club.ts Fantasy.upgrade · ugPlay
import { Fragment, useRef, type CSSProperties } from 'react';
import { useGame, type Game } from '../../game';
import { Coins, cx } from '../../common';
import { Card } from './FantasyCard';

/** 강화 결과: ok 성공 · kept 보호권으로 유지 · no 실패. rows: 바뀐 능력치 [{ n 이름, a 전, b 후, d 차이 }] */
export interface UpResult { res: 'ok' | 'kept' | 'no'; nx: number; lv0: number; lv: number; o0: number; o1: number; rows: { n: string; a: number; b: number; d: number }[] }
/** 강화 연출의 지금 모습. cls: feed · charge · reveal · fast · done */
export interface UpAnim { last: UpResult; pre: Game; post: Game; mats: Game[]; cls: string[]; cap: string; shown: boolean; ended: boolean }
export interface UpView {
  c: Game; sel: number[]; pool: Game[]; busy: boolean; res: UpResult['res'] | null; last: UpResult | null; guard: boolean; skip: boolean; noWarn: boolean; warn: Game[] | null; sort: string; sorts: [string, string][]; anim: UpAnim | null;
  close: () => void; toggle: (uid: number) => void; setGuard: (on: boolean) => void; setSkip: (on: boolean) => void; setNoWarn: (on: boolean) => void; setSort: (v: string) => void; go: () => void; unwarn: () => void; goAnyway: (noMore: boolean) => void; skipAnim: () => void;
}
const css = (o: Record<string, string | number>) => o as CSSProperties, f1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1), upDn = (d: number) => d > 0 ? 'up' : d < 0 ? 'dn' : '';

function Last({ last: L }: { last: UpResult }) {
  return <div className={'ug-last ' + L.res}><b>{L.res === 'ok' ? `성공 · ${L.lv}강` : L.res === 'kept' ? `실패 · 보호권으로 ${L.lv}강 유지` : `실패 · ${L.lv0}강 → ${L.lv}강`}</b>{' '}<span>{`OVR ${L.o0} → ${L.o1}`}</span>{L.rows.length > 0 && <div>{L.rows.slice(0, 8).map(r => <i key={r.n} className={r.d > 0 ? 'up' : 'dn'}>{`${r.n} ${r.d > 0 ? '+' : ''}${f1(r.d)}`}</i>)}{L.rows.length > 8 && <i>{`외 ${L.rows.length - 8}개`}</i>}</div>}</div>;
}

function Anim({ a, onSkip }: { a: UpAnim; onSkip: () => void }) {
  const L = a.last, k = a.mats.length, d = L.o1 - L.o0;
  return (
    <div className={cx('ug-anim', ...a.cls, a.shown && L.res)}><div className="ua-sky" /><div className="ua-core"><i className="ua-ring" /><i className="ua-ring r2" /><i className="ua-rays" />
      <div className="ua-card" key={a.shown ? 'post' : 'pre'}><Card c={a.shown ? a.post : a.pre} className="in" />{a.shown && L.res === 'no' && <i className="ug-boom" />}</div>{a.mats.map((m, i) => <div key={i} className="ua-mat" style={css({ '--a': Math.round(i * 360 / k + (k === 2 ? 0 : -90)) + 'deg', '--d': i * .12 + 's' })}><Card c={m} className="xs" /></div>)}
      {Array.from({ length: 14 }, (_, i) => <i key={i} className="ua-spark" style={css({ '--a': i * 360 / 14 + 'deg', '--l': 90 + (i % 3) * 40 + 'px' })} />)}</div>
      <p className="ua-cap">{a.cap}</p><div className="ua-out">{a.ended && <><div className="ua-row ovr" style={css({ '--i': 0 })}><span>OVR</span><b>{L.o0}</b><em>→</em><b>{L.o1}</b><small className={upDn(d)}>{d === 0 ? '±0' : (d > 0 ? '+' : '') + d}</small></div>
        {L.rows.length ? L.rows.map((r, i) => <div key={r.n} className="ua-row" style={css({ '--i': i + 1 })}><span>{r.n}</span><b>{f1(r.a)}</b><em>→</em><b>{f1(r.b)}</b><small className={r.d > 0 ? 'up' : 'dn'}>{(r.d > 0 ? '+' : '') + f1(r.d)}</small></div>) : <p className="ua-none">능력치 변화 없음</p>}</>}</div><button className="ua-skip" onClick={onSkip}>{a.ended ? '확인' : '건너뛰기 ▶▶'}</button></div>
  );
}

function Info({ v }: { v: UpView }) {
  const { Fantasy: fz } = useGame(), { c, guard } = v, F = fz.F(), lv: number = c.lv || 0, nx = lv + 1; if (lv >= fz.MAXLV) return <p className="ug-big">최대 강화 (10강)</p>;
  const g = fz.gauge(c, v.sel.map(u => fz.card(u))), p: number = fz.chance(c, v.sel), safe = guard && F.prot;
  return <>
    <p className="ug-big">{lv + '강 → '}<b>{nx + '강'}</b></p>
    <p>OVR <b>{fz.cur(c)}</b> → <b className="up">{c.ovr + fz.UP[nx]}</b>{' '}<small>{`(+${fz.UP[nx] - fz.UP[lv]})`}</small></p>
    <div className="ug-gauge"><i style={{ width: g + '%' }} /><span>{`게이지 ${g}%`}</span></div>
    <p>성공 확률 <b className="ug-p">{p.toFixed(p < 10 ? 1 : 0) + '%'}</b>{' '}<small>{`· 풀게이지 ${fz.RATE[nx]}%${fz.coachDev() ? ` · 코치 육성 보너스 ×${fz.coachMul().toFixed(2)}` : ''}`}</small></p>
    {lv > 0 && <label className={cx('ug-prot', !F.prot && 'off')}><input type="checkbox" data-u="prot" checked={!!safe} disabled={!F.prot} onChange={e => v.setGuard(e.target.checked)} /><Coins text=" 🛡 강화 보호권 사용 " /><small>{`보유 ${F.prot || 0}장 · 실패해도 단계 유지 · 쓰면 성공 · 실패 모두 1장 소모`}</small></label>}
    <p className="ug-note">{lv ? (safe ? <>실패해도 <b>단계가 그대로</b>입니다 (보호권).</> : <>실패하면 <b>{lv - 1 + '강'}</b>으로 떨어집니다.</>) : '실패하면 재료만 사라집니다.'} 재료는 성공 · 실패 모두 사라집니다.<br />재료 기본 OVR이 <b>{fz.need(c)}</b>{`${fz.STEP[nx] ? ` (기본 ${Math.min(fz.REF, c.ovr)} + ${nx}강 도전 +${fz.STEP[nx]})` : ''}${c.ovr > fz.REF ? ` · 기본 OVR ${c.ovr}이지만 기준은 ${fz.REF}까지만` : ''} 이상이면 1장에 34% 이상 — 3장이면 풀게이지. 1 낮을 때마다 20%씩 줄고 11 낮은 데서 멈춥니다. 같은 선수 카드는 +${fz.SAME}로 칩니다. 강화로 오른 OVR은 보지 않습니다.`}</p>
    <button className="ug-go" data-u="go" disabled={!v.sel.length || v.busy} onClick={v.go}>강화하기</button>
    <label className="ug-skipc"><input type="checkbox" data-u="skip" checked={v.skip} onChange={e => v.setSkip(e.target.checked)} /> 애니메이션 스킵 <small>결과와 오른 능력치만 바로 봅니다</small></label></>;
}

function Warn({ list, onNo, onYes }: { list: Game[]; onNo: () => void; onYes: (noMore: boolean) => void }) {
  const { Fantasy } = useGame(), noMore = useRef<HTMLInputElement>(null);
  return <div className="ug-warn"><div><h4>⚠ 중요 카드가 재료에 있습니다</h4>
    <p>{list.map((x, i) => <Fragment key={x.uid}>{i > 0 && <br />}<b>{(x.icon ? 'ICON ' : '') + (x.name || x.nick || '')}</b>{' '}<small>{`OVR ${Fantasy.cur(x)}${x.lv ? ` · ${x.lv}강` : ''}`}</small></Fragment>)}</p>
    <p className="ug-note">재료로 쓴 카드는 성공 · 실패와 상관없이 사라집니다.</p>
    <label><input type="checkbox" data-u="nowarn" ref={noMore} /> 다시 묻지 않기 <small>(설정은 이 창에서 바꿀 수 있습니다)</small></label>
    <div className="ug-warn-b"><button data-u="wno" onClick={onNo}>취소</button><button className="ug-go" data-u="wyes" onClick={() => onYes(!!noMore.current?.checked)}>그래도 강화</button></div></div></div>;
}

export function Upgrade({ v }: { v: UpView }) {
  const { Fantasy: fz } = useGame(), { c, res } = v, lv = c.lv || 0;
  return <>
    <div className="ug-box">
      <div className="ug-top"><h3>카드 강화</h3><button className="ug-x" data-u="close" onClick={v.close}>닫기</button></div>
      <div className="ug-main">
        <div className={cx('ug-card', res)} key={`${res}${lv}`}><Card c={fz.view(c)} className="in" />{res === 'no' && <i className="ug-boom" />}{res && <b className="ug-res">{res === 'ok' ? `성공! ${c.lv}강` : res === 'kept' ? `실패 · 보호권으로 ${lv}강 유지` : `강화 실패 → ${lv}강`}</b>}</div>
        <div className="ug-info">{res && v.last && <Last last={v.last} />}<Info v={v} /></div>
      </div>
      <div className="ug-mh"><h4>재료 <small>{`${v.sel.length}/${fz.MATS} · 주전 · 배치된 카드는 쓸 수 없습니다`}</small></h4>
        <select className="ug-sort" data-u="sort" aria-label="재료 정렬" value={v.sort} onChange={e => v.setSort(e.target.value)}>{v.sorts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      <div className="ug-pool">{v.pool.length ? v.pool.map(x => <div key={x.uid} data-m={x.uid} className={v.sel.includes(x.uid) ? 'on' : ''} onClick={() => v.toggle(x.uid)}><Card c={fz.view(x)} className="xs" /><small>{fz.precious(x) && <b className="ug-warn-i" title="중요 카드">⚠</b>}{fz.fill(x, c) + '%'}</small></div>) : <p className="pk-note">재료로 쓸 카드가 없습니다. 팩에서 카드를 더 모으세요.</p>}</div>
      {v.warn && <Warn list={v.warn} onNo={v.unwarn} onYes={v.goAnyway} />}
      <label className="ug-skipc"><input type="checkbox" data-u="warnopt" checked={!v.noWarn} onChange={e => v.setNoWarn(!e.target.checked)} /> 중요 카드(ICON · 강화된 카드 · OVR 80+)를 재료로 쓸 때 경고</label>
    </div>
    {v.anim && <Anim a={v.anim} onSkip={v.skipAnim} />}
  </>;
}
