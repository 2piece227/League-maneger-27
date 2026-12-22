// 로스터 > 선수 비교: 두 명을 골라 나란히 · 능력치 막대 비교 (강화 단계 반영). 계산은 game/core.ts Player.cmp…
import { Fragment, useCallback, type ReactNode } from 'react';
import { useGame, useRedraw, type Game } from '../game';
import { cx, dots, Face, Flag, Meter, OldHtml, Ovr, RoleIcon, TeamLogo, TraitChips } from '../common';
import { Card as PackCard } from './FantasyCard';
import { MasteryChip } from './Mastery';

export function Compare({ player }: { player: Game }) {
  const { App, G, UI } = useGame(), redraw = useRedraw();
  const all: Game[] = App.db.teams.flatMap((t: Game) => t.players.map((p: Game) => ({ p, t })));
  const label = (x: Game) => `${x.p.name} · ${x.t.short} ${G.ROLE_KO[x.p.role] || x.p.role}`;
  const pick = (i: number, id: string | null) => { player.cmp[i] = id; redraw(); };
  // 이름 검색: 목록에서 고르거나 이름만 쳐도 (정확히 같은 이름 → 앞부분이 같은 이름 → 포함) 찾는다
  const search = (i: number, text: string) => {
    const q = text.trim().toLowerCase(); if (!q) return;
    const n = (x: Game): string => x.p.name.toLowerCase();
    const hit = all.find(x => label(x).toLowerCase() === q) || all.find(x => n(x) === q) || all.find(x => n(x).startsWith(q)) || all.find(x => n(x).includes(q) || (x.p.realName || '').toLowerCase().includes(q));
    if (!hit) return UI.toast('그 이름의 선수를 찾지 못했습니다');
    pick(i, hit.p.id);
  };
  const side = (i: 0 | 1) => {
    const id = player.cmp[i], hit = player.find(id), lv = player.cmpLv[i] || 0;
    const picker = (
      <div className="cmp-pick">
        <select className="ch-sort cmp-sel" data-i={i} value={(hit && id) || ''} onChange={e => pick(i, e.target.value || null)}>
          <option value="">선수 선택 (목록)</option>
          {App.db.teams.map((t: Game) => <optgroup key={t.id} label={t.name}>{t.players.map((p: Game) => <option key={p.id} value={p.id}>{`${p.name} (${G.ROLE_KO[p.role] || p.role})`}</option>)}</optgroup>)}
        </select>
        {hit && <><select className="ch-sort cmp-lv" data-i={i} title="강화 단계" value={lv} onChange={e => { player.cmpLv[i] = +e.target.value; redraw(); }}>{player.cmpUP.map((_: number, n: number) => <option key={n} value={n}>{'+' + n}</option>)}</select>
          <button className="btn-ghost sm cmp-x" data-i={i} title="선택 지우기" onClick={() => { player.cmpLv[i] = 0; pick(i, null); }}>✕</button></>}
      </div>);
    return hit ? <Card key={i} p={hit.p} t={hit.t} lv={lv} player={player}>{picker}</Card>
      : <div key={i} className="cmp-card empty">{picker}<SearchBox i={i} onSearch={text => search(i, text)} /><p className="cmp-empty">비교할 선수를 목록에서 고르거나 이름으로 검색하세요.</p></div>;
  };
  return (
    <div className="cr-page">
      <datalist id="cmp-names">{all.map((x, i) => <option key={i} value={label(x)} />)}</datalist>
      <div className="card cmp-one">
        <div className="cmp-title"><h2>선수 비교</h2><span>리그 전체 선수 중 두 명을 골라 비교합니다. 강화 단계를 바꾸면 능력치 비교표에 바로 반영됩니다.</span></div>
        <div className="cmp-grid">{side(0)}<div className="cmp-vs">VS</div>{side(1)}</div>
        <Table player={player} A={player.find(player.cmp[0])} B={player.find(player.cmp[1])} la={player.cmpLv[0]} lb={player.cmpLv[1]} />
      </div>
    </div>
  );
}

function SearchBox({ i, onSearch }: { i: number; onSearch: (text: string) => void }) {
  // 브라우저의 change(다 치고 나갔을 때 · 목록에서 골랐을 때)를 그대로 쓴다: React의 onChange는 글자마다 불린다
  const ref = useCallback((el: HTMLInputElement | null) => { if (el) el.onchange = () => onSearch(el.value); }, [onSearch]);
  return <input ref={ref} className="cmp-q" data-i={i} list="cmp-names" placeholder="또는 선수 이름 검색" autoComplete="off" spellCheck={false} onKeyDown={e => { if (e.key === 'Enter') onSearch(e.currentTarget.value); }} onFocus={e => e.currentTarget.select()} />;
}

function Card({ p, t, lv, player, children }: { p: Game; t: Game; lv: number; player: Game; children: ReactNode }) {
  const { Fame, G, Growth, Mastery, Roster, SoloQ } = useGame();
  const pool: Game[] = Mastery.pool(p.id), rank = (SoloQ.cache || SoloQ.build()).ladder.find((a: Game) => a.player && a.player.id === p.id);
  const spark = Growth.spark(p.id), card: Game = player.cmpCard(p, t, lv);
  const row = (k: string, v: ReactNode) => <><dt>{k}</dt><dd>{v}</dd></>;
  return (
    <div className="cmp-card">
      {children}
      <div className="cmp-head"><Face p={p} /><div><span className="ovr-b"><Ovr p={{ ...p, ovr: player.cmpOvr(p, lv) }} />{lv > 0 && <small className="cmp-lvb">{`+${lv}강`}</small>}</span><b>{p.name}</b><span><TeamLogo team={t} size="xs" />{` ${t.short} · `}<RoleIcon role={p.role} label /></span></div></div>
      <div className="cmp-info">
        <dl className="cr-dl">
          {row('나이', `${p.age || '-'}세`)}
          {spark && row('OVR 추이', <OldHtml html={spark} />)}
          {row('국적', <><Flag nation={p.nation} />{' ' + G.nationName(p.nation)}</>)}
          {p.military && row('병역', <OldHtml html={player.military(p)} />)}
          {row('계약 만료', p.contractEnd ? dots(p.contractEnd) : '-')}
          {row('연봉', player.money(player.salary(p, t)))}
          {row('평판', <OldHtml html={Fame.label(p)} />)}
          {row('시장 가치', player.money(player.value(p, t)))}
          {row('솔랭', rank ? `${rank.rank}위 · ${SoloQ.wr(rank)}%` : '100위 밖')}
        </dl>
        <div className="cmp-pc"><PackCard c={card} /></div>
      </div>
      <Meter label="컨디션" value={Roster.status(p).condition} />
      <h4>특성</h4><TraitChips id={p.id} empty={<span className="ms-none">없음</span>} />
      <h4>시그니처·주력 챔피언</h4>
      <div className="ms-chips">{pool.length ? pool.slice(0, 6).map(e => <MasteryChip key={e.c} e={e} />) : <span className="ms-none">기록 없음</span>}</div>
      <div className="cmp-stats">
        <div><span>챔피언 폭 (9+)</span><b>{pool.filter(e => e.m >= 9).length}</b></div>
        <div><span>시그니처</span><b>{pool.filter(e => e.sig).length}</b></div>
        <div><span>3시즌 판수</span><b>{pool.reduce((s, e) => s + e.g, 0)}</b></div>
      </div>
    </div>
  );
}

const one = (v: number) => (Math.round(v * 10) / 10).toFixed(1);

// 능력치 비교표: 가운데 이름, 양쪽 값, 높은 쪽에 ▲차이 (막대로 크기도)
function Table({ player, A, B, la, lb }: { player: Game; A: Game; B: Game; la: number; lb: number }) {
  const { Attributes } = useGame();
  if (!A || !B) return null;
  const pa = A.p, pb = B.p, a = player.cmpAttr(pa, la), b = player.cmpAttr(pb, lb);
  const ra: Game = Attributes.role[pa.role] || {}, rb: Game = Attributes.role[pb.role] || {}, ka = Object.entries(ra), kb = Object.entries(rb);
  const rows = (names: Game, g: string) => Object.entries(names).map(([k, name]) => <Row key={g + k} name={name as string} a={(a[g] || {})[k] || 0} b={(b[g] || {})[k] || 0} />);
  return (
    <div className="cmp-table"><h3>{'능력치 비교 '}<small>강화 단계 반영 · 높은 쪽에 ▲ 차이</small></h3>
      <Row name="OVR" a={player.cmpOvr(pa, la)} b={player.cmpOvr(pb, lb)} ovr />
      {Object.entries(Attributes.groups as Game).map(([g, group]: [string, Game]) => <Fragment key={g}><div className="cmp-gh">{group.label}</div>{rows(group.keys, g)}</Fragment>)}
      <div className="cmp-gh">{pa.role === pb.role ? '특화' : <>{'특화 '}<small>(포지션이 달라 항목이 다릅니다)</small></>}</div>
      {pa.role === pb.role ? rows(ra, 'role')
        : Array.from({ length: Math.max(ka.length, kb.length) }, (_, i) => <RoleRow key={i} x={ka[i]} y={kb[i]} a={a.role || {}} b={b.role || {}} />)}
    </div>
  );
}

function Row({ name, a, b, ovr }: { name: string; a: number; b: number; ovr?: boolean }) {
  const d = Math.round((a - b) * 10) / 10, width = (v: number) => ({ width: Math.max(4, Math.min(100, v / (ovr ? 120 : 20) * 100)) + '%' });
  const up = <em className="cmp-up">{`▲ ${ovr ? Math.abs(Math.round(d)) : one(Math.abs(d))}`}</em>, show = (v: number) => ovr ? String(v) : one(v);
  return <div className={cx('cmp-tr', ovr && 'ovr')}><span className="cmp-dl">{d > 0 && up}</span><b className={d > 0 ? 'win' : d < 0 ? 'lose' : ''}>{show(a)}</b><i className="cmp-bar l"><u style={width(a)} /></i>
    <span className="cmp-n">{name}</span><i className="cmp-bar r"><u style={width(b)} /></i><b className={d < 0 ? 'win' : d > 0 ? 'lose' : ''}>{show(b)}</b><span className="cmp-dr">{d < 0 && up}</span></div>;
}

// 포지션이 다를 때의 특화 줄: 양쪽 항목이 달라 차이는 보여 주지 않는다
function RoleRow({ x, y, a, b }: { x?: [string, Game]; y?: [string, Game]; a: Game; b: Game }) {
  const width = (v: number) => ({ width: Math.min(100, v * 5) + '%' }), va = x ? a[x[0]] || 0 : null, vb = y ? b[y[0]] || 0 : null;
  return <div className="cmp-tr"><span className="cmp-dl" /><b>{va == null ? '-' : one(va)}</b><i className="cmp-bar l"><u style={width(va || 0)} /></i><span className="cmp-n">{`${x ? x[1] : ''} · ${y ? y[1] : ''}`}</span><i className="cmp-bar r"><u style={width(vb || 0)} /></i><b>{vb == null ? '-' : one(vb)}</b><span className="cmp-dr" /></div>;
}
