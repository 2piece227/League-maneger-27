// 경기 관전 화면: 지도 그림판(canvas) 둘레의 점수판 · 타이머 · 선수 카드 · 정보 카드 · 해설 · 결과. 지도 · 카메라 · 미니맵은 ui/pages/live.ts Live가 프레임마다 직접 그린다
//   경기 진행 중에는 초당 최대 10번 다시 그리므로, Live가 자리(칸)별로 신호를 보내면 그 칸만 다시 그린다: draw 경기 상태 · ctl 단추 · cap 자막 · feed 가운데 알림
//   .lv-zoom · .lv-map · canvas의 크기와 .lv4 · .lv-view에 붙는 class(lv-fight · lv-manual)는 Live가 직접 바꾼다 → 여기서는 고정된 값만 준다
import { isSanta } from '../../../xmas';
import { memo, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { useGame, type Game } from '../../game';
import { ChampIcon, cx, Img, PageHead, RoleIcon, TeamLogo } from '../../common';

type Channel = 'draw' | 'ctl' | 'cap' | 'feed';
type SideKey = 'B' | 'R';
const SIDES: SideKey[] = ['B', 'R'], LANES = ['top', 'mid', 'bot'];
/** 이 신호가 올 때마다 다시 그린다 */
function useLive(channel: Channel): { live: Game; g: Game; Sim: Game } {
  const { Live, Sim } = useGame(), redraw = useReducer((n: number) => n + 1, 0)[1];
  useLayoutEffect(() => Live.listen(channel, redraw), [Live, channel]);
  return { live: Live, g: Live.g, Sim };
}
const Ob = ({ n, cls }: { n: string; cls?: string }) => <img className={cx('ob-ic', cls)} src={`assets/obj/${n}.png`} alt="" />;
const low = (k: SideKey) => k.toLowerCase();
const pct = (v: number, d = 1) => v.toFixed(d) + '%';
const atPos = ([x, y]: number[]) => ({ left: x + '%', top: y + '%' });

// ---------- 위: 점수판 · 시계 ----------
function Pips({ n, need, side }: { n: number; need: number; side: string }) {
  return need > 1 && <span className={'lv-pips ' + side}>{Array.from({ length: need }, (_, i) => <i key={i} className={cx(i < n && 'on')} />)}</span>;
}
function Score() {
  const { live, g, Sim } = useLive('draw'), sc = live.sc;
  const team = (k: SideKey) => { const t = g.side[k].t, sp = <span key="sp" className={`lv-sp ${low(k)}`} title="세트 승리"><Pips n={sc[k]} need={sc.need} side={low(k)} /></span>, parts = [<TeamLogo key="t" team={t} size="sm" />, <b key="n">{t.short}</b>, sp]; return <div className={'lv-tm ' + low(k)}>{k === 'B' ? parts : parts.reverse()}</div>; };
  const stat = (k: SideKey) => { const s = g.side[k], parts = [
    <span key="dr" className="dr" title="드래곤"><Ob n="dragon_infernal" />{s.drag.length}</span>, <span key="bn" className="bn" title="바론"><Ob n="baron" />{s.baron || 0}</span>, <span key="tw" className="tw" title="부순 포탑"><Ob n="tower" />{g.side[Sim.other(k)].down}</span>,
    <span key="gd" className="gd" title="팀 골드"><Ob n="icon_gold" />{(Sim.gold(g, k) / 1000).toFixed(1) + 'K'}</span>, <b key="k" className="lv-k">{s.kills}</b>]; return <div className={'lv-st ' + low(k)}>{k === 'B' ? parts : parts.reverse()}</div>; };
  const drakes = (k: SideKey) => { const L: string[][] = g.side[k].drag; return <span className={'lv-dr ' + low(k)}>{(k === 'B' ? L : L.slice().reverse()).map(([n, ic], i) => <i key={i} title={n + ' 드래곤'}><Ob n={ic!} /></i>)}{L.length >= 4 && <b className="soul" title="드래곤 영혼">영혼</b>}</span>; };
  return (
    <div className="lv-top">
      <div className="lv-sb">{team('B')}{stat('B')}<div className="lv-vs"><Ob n="kills" cls="sw" /></div>{stat('R')}{team('R')}</div>
      <div className="lv-sb2">{drakes('B')}<em className="lv-clock">{Sim.clock(g.t)}</em>{drakes('R')}</div>
    </div>
  );
}

/** 오브젝트 타이머: 없으면 null, 살아 있으면 LIVE */
const timer = (Sim: Game, g: Game, o: string): string | null => { const ob = g.obj[o]; if (!ob || !ob.at || (ob.until && g.t >= ob.until)) return null; return Sim.objUp(g, o) ? 'LIVE' : Sim.clock(Math.max(0, ob.at - g.t)); };
/** 왼쪽: 위쪽 둥지(유충 → 전령 → 바론). 바론 버프 중이면 파워플레이 */
function TopTimer() {
  const { live, g, Sim } = useLive('draw'), pp = live.pp;
  if (pp) return <div className="lv-otm top"><div className={'lv-pp ' + low(pp.k)}><b>{g.side[pp.k].t.short}</b><em>{Sim.clock(Math.max(0, pp.until - g.t))}</em><Ob n="baron" /><span>{`+${Math.round(Sim.gold(g, pp.k) - pp.g0).toLocaleString()} G`}</span></div><small className="lv-pps">BARON POWER PLAY</small></div>;
  const ups = [...(g.t < 1185 ? ['grubs', 'herald'] : []), ...(g.t >= 840 ? ['baron'] : [])];
  return <div className="lv-otm top">{ups.map(o => { const t = timer(Sim, g, o); return t && <span key={o} className={cx('lv-ot', t === 'LIVE' && 'live')} title={Sim.OBJ[o]}><Ob n={Sim.ICON[o]} /><b>{t}</b></span>; })}</div>;
}
/** 지금(다음) 드래곤: [그림, 이름] */
const drake = (Sim: Game, g: Game): [string, string] => { const d = g.dragSeq[Math.min(g.side.B.drag.length + g.side.R.drag.length, 2)]; return Sim.elder(g) ? ['dragon_elder', '장로 드래곤'] : [d[1], d[0] + ' 드래곤']; };
function DragTimer() {
  const { g, Sim } = useLive('draw'), t = timer(Sim, g, 'drag'), [ic, name] = drake(Sim, g);
  return <div className="lv-otm drag">{t && <span className={cx('lv-ot', t === 'LIVE' && 'live')} title={name}><b>{t}</b><Ob n={ic} /></span>}</div>;
}

// ---------- 지도 위 ----------
/** 정글 캠프 아이콘 (그림 파일 없이 작은 SVG): 블루 · 레드는 버프 색 문장, 일반 캠프는 마리 수만큼 점, 바위게는 청록 */
const DOTS: Record<string, number[][]> = { JG: [[12, 12, 5]], JW: [[8, 13, 3.6], [16, 13, 3.6], [12, 7, 2.6]], JR: [[12, 9, 3.4], [7, 15, 2.4], [12, 16.5, 2.4], [17, 15, 2.4]], JK: [[9, 12, 4.4], [16, 13, 3.2]] };
const CampIcon = memo(({ n }: { n: string }) => (
  <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="currentColor" />{n === 'JB' || n === 'JD' ? <><path d="M12 4 L18 12 L12 20 L6 12 Z" fill="#fff" opacity=".9" /><circle cx="12" cy="12" r="2.6" fill="currentColor" /></>
    : n === 'crab' ? <path d="M6 14 Q12 6 18 14 Z" fill="#fff" opacity=".85" /> : DOTS[n]!.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity=".85" />)}</svg>));
function Camps() {
  const { live, g, Sim } = useLive('draw'), { Rift } = useGame();
  return <div className="lv-camps">{g.camps && (Object.entries(g.camps) as [string, Game][]).map(([k, c]) => { const left = Math.ceil(c.at - g.t), up = left <= 0; return (
    <div key={k} className={`lv-camp ${c.n} ${up ? 'up' : 'dn'}`} style={atPos(Rift.pos(k))} title={live.CAMP_KO[c.n] + (up ? '' : ` · ${Sim.clock(left)} 뒤`)}><CampIcon n={c.n} />{!up && <em>{left >= 60 ? Sim.clock(left) : left}</em>}</div>); })}</div>;
}
function Objects() {
  const { g, Sim } = useLive('draw'), { Rift } = useGame();
  return <div className="lv-objs">{['drag', 'grubs', 'herald', 'baron'].filter(o => Sim.objUp(g, o)).map(o => {
    const ob = g.obj[o], pr = ob.prog || {}, hp = Math.max(0, 1 - Math.max(pr.B || 0, pr.R || 0) / Sim.objNeed(g, o)), [ic, name] = o === 'drag' ? drake(Sim, g) : [Sim.ICON[o], Sim.OBJ[o]];
    return <div key={o} className={'lv-obj ' + o} style={atPos(Rift.pos(Sim.PIT[o]))} title={name}><Ob n={ic} /><i className={cx('lv-ohp', hp < 1 && ((pr.B || 0) >= (pr.R || 0) ? 'b' : 'r'))}><b style={{ width: pct(hp * 100, 0) }} /></i>{o === 'grubs' && <em className="lv-ogn">{ob.left ?? 3}</em>}</div>; })}</div>;
}
/** 포탑 · 억제기 · 쌍둥이 포탑. 무너지면 down */
function Structures() {
  const { g } = useLive('draw'), { Rift } = useGame();
  const state = SIDES.flatMap(k => [...LANES.flatMap(l => [...Rift.TOWER[k][l].map((_: string, i: number) => g.side[k].thp[l][i] <= 0), !g.side[k].inhib[l]]), ...[0, 1].map(i => g.side[k].ntp[i] <= 0)]).map(Number).join('');
  return useMemo(() => <svg className="lv-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
    {SIDES.flatMap(k => LANES.map(l => { const [ix, iy] = Rift.INHIB[k][l]; return [...Rift.TOWER[k][l].map((n: string, i: number) => { const [x, y] = Rift.pos(n); return <circle key={k + l + i} className={cx('tw', low(k), g.side[k].thp[l][i] <= 0 && 'down')} data-tw={`${k}-${l}-${i}`} cx={x} cy={y} r="1.25" />; }),
      <circle key={k + l} className={cx('ih', low(k), !g.side[k].inhib[l] && 'down')} data-ih={`${k}-${l}`} cx={ix} cy={iy} r="1.4" />]; }))}
    {SIDES.flatMap(k => [0, 1].map(i => { const [x, y] = Rift.twin(k, i); return <circle key={k + i} className={cx('tw', low(k), g.side[k].ntp[i] <= 0 && 'down')} data-nt={`${k}-${i}`} cx={x} cy={y} r="1.1" />; }))}
  </svg>, [g, state]);
}

// ---------- 양옆 선수 카드 ----------
/** 소환사 주문 · 스킬 칸의 남은 시간 */
const left = (g: Game, at?: number) => Math.max(0, Math.ceil((at || 0) - g.t));
/** 자원 막대 [비율, 종류, 이름]. 없는 챔피언은 null */
const share = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100) + '%';
function PlayerCard({ p, g }: { p: Game; g: Game }) {
  const { Champions, Live, Spells } = useGame(), sh = p.sh && p.sh.until > g.t ? p.sh.v : 0, hs = Math.max(1, p.hp + sh), rs = Live.res(g, p), pic = Live.picOf(p), ch = Champions.byId[p.c];
  const ult = p.lvl < 6 ? 'no' : g.t >= Math.max(p.ultAt || 0, (p.cd2 || {}).R || 0) && 'up';
  return (
    <div className={cx('lv-pc', p.dead && 'dead', ch && pic !== ch.icon && 'mega')}>
      <small className="nm"><em>{g.side[p.side].t.short}</em>{' ' + p.name}</small>
      <div className="row"><div className="ss">{p.ss && p.ss.map((s: string) => { const r = left(g, (p.ssCd || {})[s]); return <span key={s} className={cx(r > 0 && 'cd')} title={Spells.KO[s]}><img src={Spells.icon(s)} alt="" />{r > 0 && <b>{r}</b>}</span>; })}</div>
        <div className="pic">{ch && <img className="sq-ic" src={pic} alt="" title={ch.name} loading="lazy" />}<i className="lv">{p.lvl}</i><em className="rs">{p.dead ? left(g, p.dead) : ''}</em><b className={cx('ult', ult)} title="궁극기" /></div></div>
      <div className="bar hp"><i style={{ width: pct(Math.max(0, p.hp) / hs * 100) }} /><b style={{ width: pct(sh / hs * 100) }} /></div>
      <div className={'bar mp' + (rs ? ' ' + rs[1] : '')} style={rs ? undefined : { visibility: 'hidden' }} title={rs ? rs[2] : undefined}><i style={rs ? { width: share(rs[0]) } : undefined} /></div>
    </div>
  );
}
function SideCards({ k }: { k: SideKey }) {
  const { g } = useLive('draw');
  return <div className={'lv-side ' + low(k)}>{g.pl.filter((p: Game) => p.side === k).map((p: Game) => <PlayerCard key={p.role} p={p} g={g} />)}</div>;
}
/** 억제기 재생성 타이머: 억제기를 잃은 팀 쪽 */
function Inhibs({ k }: { k: SideKey }) {
  const { g, Sim } = useLive('draw'), s = g.side[k], ire = s.ire || {};
  return <div className={'lv-inh ' + low(k)}>{LANES.some(l => !s.inhib[l]) && <><b>INHIBITOR</b>{LANES.map(l => { const t = !s.inhib[l] && ire[l] ? Math.max(0, ire[l] - g.t) : 0; return <div key={l} className={cx(t > 0 && 'on')}><span>{Sim.laneKo(l)}</span><em>{Sim.clock(t)}</em></div>; })}</>}</div>;
}
/** 킬 피드: 최근 사건 몇 개 (경기 시간 25초 동안) */
function KillFeed() {
  const { g } = useLive('draw'), L: Game[] = g.feed.filter((f: Game) => g.t - f.t <= 25).slice(-4);
  return <div className="lv-kfeed">{L.map(f => f.obj
    ? <div key={g.feed.indexOf(f)} className={'lv-kf ' + low(f.side)}><TeamLogo team={g.side[f.side].t} size="xs" /><b>{g.side[f.side].t.short}</b><Ob n={f.icon} /><em>{f.txt || ''}</em></div>
    : <div key={g.feed.indexOf(f)} className={'lv-kf ' + low(f.killer.side)}><ChampIcon id={f.killer.c} /><b>{f.killer.name}</b><Ob n="kills" cls="sw" /><ChampIcon id={f.victim.c} /><em>{f.victim.name}</em></div>)}</div>;
}

// ---------- 점수표 ----------
const Item = ({ it }: { it: Game }) => it && <img className="it-ic" src={`assets/items/${it.id}.png`} alt="" title={it.ko || it.n} />;
/** 아이템 6칸(제어 와드 포함) + 장신구. 정글 펫 아이템은 자란 단계(●●○)와 강타 강화 표시 */
function Inventory({ p }: { p: Game }) {
  const { JunglePet } = useGame(), isPet = (it: Game) => p.role === 'JGL' && p.build.start && it.n === p.build.start.n && p.pet;
  return <>{p.inv.map((it: Game, i: number) => isPet(it) ? <span key={i} className={'it-pet s' + p.pet} title={`정글 펫 · ${JunglePet.NAME[p.pet - 1]}${p.pet === 3 ? ' (강타 강화)' : ''}`}><Item it={it} /><b>{'●'.repeat(p.pet) + '○'.repeat(3 - p.pet)}</b></span> : <Item key={i} it={it} />)}
    {p.wards > 0 && <span className="it-w"><Item it={p.build.ward} /><b>{p.wards}</b></span>}{p.trinket && <span className="it-t"><Item it={p.trinket} /></span>}{p.smite2 && p.petItem && <span className="it-smite" title="강타 강화 (정글 펫 완전 성장)"><Item it={p.petItem} /></span>}</>;
}
function Board({ g }: { g: Game }) {
  const { G } = useGame();
  return <div className="lv-board">{G.ROLES.map((r: string) => { const [a, b] = SIDES.map(k => g.pl.find((p: Game) => p.side === k && p.role === r)), up = a.gold >= b.gold; return (
    <div key={r} className="br"><span className="its"><Inventory p={a} /></span><em className="lvl">{a.lvl}</em><span className="kda">{`${a.k}/${a.d}/${a.a}`}</span><span className="cs">{Math.round(a.cs)}</span><ChampIcon id={a.c} /><i className={up ? 'b' : 'r'}>{`${up ? '◀' : '▶'} ${(Math.abs(a.gold - b.gold) / 1000).toFixed(1)}K`}</i><ChampIcon id={b.c} /><span className="cs">{Math.round(b.cs)}</span><span className="kda">{`${b.k}/${b.d}/${b.a}`}</span><em className="lvl">{b.lvl}</em><span className="its r"><Inventory p={b} /></span></div>); })}</div>;
}
/** KDA 단추(Tab)로 여는 점수표 */
function KdaBox() {
  const { live, g } = useLive('draw'); useLive('ctl');
  return <div className={cx('lv-kdabox', live.kdaOn && 'on')} onClick={() => live.setKda(false)}>{live.kdaOn && <><div className="hd"><b>점수표</b><small>KDA · CS · 골드 차이 · 아이템 — 누르면 닫힘</small></div><Board g={g} /></>}</div>;
}

// ---------- 아래 띠 ----------
/** 카메라가 보는 선수의 자세한 상태 */
function Selected() {
  const { live, g, Sim } = useLive('draw'), { Champions, CStats, Sim3, Spells } = useGame(), p = live.selP;
  if (!p) return <div className="lv-sel" />;
  const cs = CStats.now(p), max = cs ? cs.maxHP : 0, rs = live.res(g, p), ch = Champions.byId[p.c] || {}, kit: Game[] = g.v3 ? Sim3.kit(p) : [], cd = p.cd2 || {}, by = (L: Game[], k: string) => L.find(x => x.key === k);
  const stat = (title: string, text: string) => <span title={title}>{text}</span>;
  return (
    <div className="lv-sel" key={g.pl.indexOf(p)}><div className={'hd ' + low(p.side)}><em>{g.side[p.side].t.short}</em><b>{p.name}</b><span>{Sim.cn(p)}</span></div>
      <div className="mid"><div className="pic"><ChampIcon id={p.c} /><i className="lv">{p.lvl}</i></div><div className="bars"><div className="bar hp"><i style={{ width: pct(Math.max(0, p.hp) * 100) }} /><span>{max ? `${Math.round(Math.max(0, p.hp) * max)} / ${Math.round(max)}` : Math.round(p.hp * 100) + '%'}</span></div><div className={'bar mp' + (rs ? ' ' + rs[1] : '')}><i style={{ width: rs ? share(rs[0]) : '0%' }} /><span>{rs ? rs[1] === 'mp' ? `${Math.round(p.mpCur)} / ${Math.round(p.mpMax)}` : rs[2] : ''}</span></div></div></div>
      <div className="sts">{cs && <>{stat('공격력', '⚔ ' + Math.round(cs.ad))}{stat('방어력', '🛡 ' + Math.round(cs.arm))}{stat('공격 속도', '» ' + cs.as.toFixed(2))}{stat('주문력', '✦ ' + Math.round(cs.ap))}{stat('마법 저항력', '◈ ' + Math.round(cs.mr))}{stat('이동 속도', '➜ ' + Math.round(cs.ms * (p.msF || 1)))}</>}</div>
      <div className="sk">{['Q', 'W', 'E', 'R'].map(k => { const sp = by(ch.spells || [], k) || {}, ic = (by(kit, k) || {}).icon || sp.icon, t = left(g, k === 'R' ? Math.max(cd.R || 0, p.ultAt || 0) : cd[k]), off = k === 'R' && p.lvl < 6; return (
        <span key={k} className={cx(off ? 'off' : t > 0 && 'cd')} title={sp.name || k}>{ic && <img src={ic} alt="" />}<i>{k}</i>{t > 0 && !off && <b>{t}</b>}</span>); })}
        {(p.ss || []).map((s: string) => { const t = left(g, (p.ssCd || {})[s]); return <span key={s} className={cx('ss', t > 0 && 'cd')} title={Spells.KO[s]}><img src={Spells.icon(s)} alt="" />{t > 0 && <b>{t}</b>}</span>; })}</div></div>
  );
}
/** 선수 캠: 지금 보는 라인의 맞상대 (선수 사진, 없으면 이니셜) */
function Cam({ k }: { k: SideKey }) {
  const { live, g, Sim } = useLive('draw'), sel = live.selP, p = sel && g.pl.find((q: Game) => q.side === k && q.role === sel.role);
  return <div className={'lv-pcam ' + low(k)}>{p && <><Img src={p.p.photo} lazy={false} fallback={<div className="lv-cam-empty">{(p.name || '?')[0]}</div>} /><b>{p.name.toUpperCase()}</b><small><RoleIcon role={p.role} />{Sim.cn(p)}</small></>}</div>;
}
/** 이야깃거리: 선수가 주인공이면 선수 사진, 챔피언 이야기면 챔피언 그림 (사진이 없거나 안 뜨면 챔피언 그림) */
function Story({ s }: { s: Game }) {
  const { Champions } = useGame();
  const photo = s.pp && s.pp.p && s.pp.p.photo, art = <img className="sp" src={(Champions.byId[s.c] || {}).splash || `assets/champions/splash/${s.c}.webp`} alt="" referrerPolicy={photo ? 'no-referrer' : undefined} />;
  return <div className={cx('lv-story', s.side)}><div className="art"><Img src={photo} className="ph" lazy={false} fallback={art} /></div><div className="tx"><em>{s.tag}</em><b>{s.main}</b>{s.rec && <strong className="rec">{s.rec[0]}<small>승</small>{' ' + s.rec[1]}<small>패</small></strong>}{s.sub && <span>{s.sub}</span>}</div></div>;
}
/** 골드 흐름. gr: { t 그린 때, lead 골드 차이, lh [[시각, 차이]], ev 오브젝트 } (Live.draw가 10초마다 새로 만든다) */
const Graph = memo(({ gr, names }: { gr: Game; names: Record<SideKey, string> }) => {
  const lh: number[][] = gr.lh, T = Math.max(1500, gr.t), M = Math.max(3000, ...lh.map(x => Math.abs(x[1]!))), px = (t: number) => (t / T * 100).toFixed(1), py = (v: number) => (20 - v / M * 18).toFixed(1);
  const pts = lh.map(([t, v]) => `${px(t!)},${py(v!)}`).join(' '), area = `0,20 ${pts} ${px(lh[lh.length - 1]![0]!)},20`, up = gr.lead >= 0;
  return (
    <div className="lv-graph"><div className="lv-graph-h"><span>골드 차이</span><b className={up ? 'b' : 'r'}>{`${names[up ? 'B' : 'R']} +${(Math.abs(gr.lead) / 1000).toFixed(1)}K`}</b></div><svg viewBox="0 0 100 40" preserveAspectRatio="none"><line x1="0" y1="20" x2="100" y2="20" className="mid" /><clipPath id="lvgB"><rect x="0" y="0" width="100" height="20" /></clipPath><clipPath id="lvgR"><rect x="0" y="20" width="100" height="20" /></clipPath><polygon points={area} className="ab" clipPath="url(#lvgB)" /><polygon points={area} className="ar" clipPath="url(#lvgR)" /><polyline points={pts} className="ln" />
      {gr.ev.map((e: Game, i: number) => <circle key={i} cx={px(e.t)} cy={e.side === 'B' ? 3 : 37} r="1.6" className={low(e.side)} />)}</svg></div>
  );
});
/** 가운데 정보 카드: 점수표 → 이야깃거리 → 골드 흐름 (12초씩, Live.draw가 고른다) */
function InfoCard() {
  const { live, g } = useLive('draw'), mode = ['board', 'story', 'graph'][live.cardN]!, names = useMemo(() => ({ B: g.side.B.t.short, R: g.side.R.t.short }), [g]);
  return <div className={'lv-card ' + mode}>{mode === 'board' ? <Board g={g} /> : mode === 'story' ? <Story key={live.story.main} s={live.story} /> : <Graph gr={live.graph} names={names} />}</div>;
}

// ---------- 해설 · 알림 ----------
/** 자막 해설 한 줄: 선수 이름이 나오면 그 선수 사진, 아니면 중계진 표시 */
function Caption() {
  const { live } = useLive('cap'), x = live.capShow;
  if (!x) return <div className="lv-cap" />;
  const ini = <i className={x.c.who}>{x.who.slice(0, 1)}</i>, side = x.p && low(x.p.side);
  return <div className="lv-cap"><div key={x.n} className={cx('lv-cap-in', x.c.who, x.out && 'out')}>{x.p ? x.p.p.photo ? <Img src={x.p.p.photo} className={side} lazy={false} fallback={ini} /> : <span className={side}><ChampIcon id={x.p.c} /></span> : ini}<div><b>{x.who}</b><p>{x.c.text}</p></div></div></div>;
}
/** 지나간 해설 몇 줄 (휴대폰에서만 보인다: 자막 아래 빈 자리) */
function PastCaptions() {
  const { live, g } = useLive('cap'), x = live.capShow, now = x ? g.comm.indexOf(x.c) : live.capSeen;
  return <div className="lv-past">{g.comm.slice(Math.max(0, now - 4), Math.max(0, now)).reverse().map((c: Game) => <p key={c.t + c.text}>{c.text}</p>)}</div>;
}
/** 가운데 알림: 처치 · 오브젝트 */
function Banner() {
  const { live, g } = useLive('feed'), f = live.kill, name = (p: Game) => `${g.side[p.side].t.short} ${p.name}`;
  return <div className="lv-feed">{f && (f.obj
    ? <div key={live.killN} className={'lv-kill obj ' + low(f.side)}><TeamLogo team={g.side[f.side].t} size="sm" /><span><b>{g.side[f.side].t.short}</b>{' ' + f.txt}</span><Ob n={f.icon} cls="lg" /></div>
    : <div key={live.killN} className={'lv-kill ' + low(f.killer.side)}><ChampIcon id={f.killer.c} /><span><b>{name(f.killer)}</b>{f.first ? ' 퍼스트 블러드! ' : ' 처치 '}<b>{name(f.victim)}</b></span><ChampIcon id={f.victim.c} /></div>)}</div>;
}
/** 지난 해설 · 오브젝트 기록 서랍 */
function Drawer() {
  const { live, g, Sim } = useLive('draw'), comm = useRef<HTMLDivElement>(null), tab = live.tab || 'comm', open = !!live.drawer; useLive('ctl');
  useLayoutEffect(() => { const c = comm.current!; c.scrollTop = c.scrollHeight; }, [g.comm.length, tab, open]);
  const lines = useMemo(() => g.comm.slice(-30).map((c: Game, i: number) => <div key={Math.max(0, g.comm.length - 30) + i} className={'lv-line ' + c.who}><span>{Sim.clock(c.t)}</span><b>{c.by || Sim.voice(g, c.who)}</b><p>{c.text}</p></div>), [g, g.comm.length]);
  const evs = useMemo(() => g.ev.slice(-7).map((e: Game, i: number) => <div key={Math.max(0, g.ev.length - 7) + i} className={'lv-ev ' + low(e.side)}><span>{Sim.clock(e.t)}</span><Ob n={e.icon} /><b>{g.side[e.side].t.short}</b>{' ' + e.txt}</div>).reverse(), [g, g.ev.length]);
  return (
    <div className={cx('lv-drawer', open && 'on')}>
      <div className="seg lv-tabs">{[['comm', '해설'], ['evs', '기록']].map(([v, n]) => <button key={v} className={cx(tab === v && 'on')} data-tab={v} onClick={() => live.pickTab(v)}>{n}</button>)}<button className="lv-dclose" title="닫기" onClick={() => live.setDrawer(false)}>✕</button></div>
      <div className={'lv-feedbox t-' + tab}><div className="lv-evs">{evs.length ? evs : <p className="cr-dim">오브젝트·포탑 기록</p>}</div><div className="lv-comm" ref={comm}>{lines}</div></div>
    </div>
  );
}

// ---------- 조작 ----------
function VisShare() {
  const { g } = useLive('draw'), vis = g.vis || {}, n = (k: SideKey) => (g.wards || []).filter((w: Game) => w.side === k).length, sh = (k: SideKey) => `${g.side[k].t.short} ${vis[k] || 0}%`;
  return <span className="lv-vispct">{'시야 장악 '}<b className="b">{sh('B')}</b>{' · '}<b className="r">{sh('R')}</b>{` · 와드 ${n('B')}:${n('R')}`}</span>;
}
function Controls() {
  const { live, g } = useLive('ctl');
  const pick = (cls: string, data: string, items: [string | number, ReactNode][], now: unknown, set: (v: string) => void, title?: string) => <div className={'seg ' + cls} title={title}>{items.map(([v, n]) => <button key={v} className={cx(now === v && 'on')} {...{ ['data-' + data]: v }} onClick={() => set(String(v))}>{n}</button>)}</div>;
  return (
    <div className="lv-cbar">
      <button className={cx('lv-btn lv-pause', live.paused && 'on')} title={live.paused ? '계속' : '일시정지'} onClick={() => live.togglePause()}>{live.pauseText || (live.paused ? '▶' : '❚❚')}</button>
      {pick('lv-speed', 's', live.SPEEDS.map((s: number) => [s, s + 'x']), live.speed, v => live.setSpeed(+v))}
      <button className="lv-btn lv-skip" title="남은 경기를 바로 계산" disabled={!!live.skipping} onClick={() => live.skip()}>{live.skipping ? '계산 중…' : '결과로'}</button>
      <button className={cx('lv-btn lv-kda', live.kdaOn && 'on')} title="점수표: KDA · CS · 골드 · 아이템 (단축키 Tab)" onClick={() => live.setKda(!live.kdaOn)}>KDA</button>
      <details className="lv-opt"><summary className="lv-btn" title="보기 설정">보기 ▾</summary><div className="lv-optbox">
        <label>화면</label>{pick('lv-camm', 'c', [['auto', '자동 카메라'], ['manual', '수동'], ['map', '전체 지도']], live.camMode, v => live.setCam(v), '자동 카메라: 싸움 · 오브젝트 · 선수를 따라가며 확대합니다. 전체 지도: 협곡 전체를 한 화면에')}
        <label>배율</label>{pick('lv-zf', 'z', live.ZF, live.zf, v => live.setOpt('zf', +v, 'lm27.lvzoom'), '카메라 확대 배율 (자동 · 수동 카메라). 수동 카메라는 끌어서 옮기고, 휠 · 두 손가락으로 확대합니다')}
        <label>진행</label>{pick('lv-mode', 'm', [['hl', '하이라이트'], ['full', '전체 보기']], live.mode, v => live.setOpt('mode', v, 'lm27.lvmode'), '하이라이트: 평소에는 빠르게 넘기고, 교전 · 오브젝트 · 순간이동 때는 느리게 보여 줍니다')}
        <label>시야</label>{pick('lv-vis', 'v', [['off', '끄기'], ['all', '양 팀'], ['B', g.side.B.t.short], ['R', g.side.R.t.short]], live.vmode, v => live.setOpt('vmode', v, 'lm27.lvvis'), '시야 보기: 와드와 시야가 닿는 곳. 한 팀을 고르면 그 팀이 못 보는 곳은 어둡게, 안 보이는 상대는 숨깁니다')}
        <VisShare />
      </div></details>
    </div>
  );
}

export function LiveScreen({ g }: { g: Game }) {
  const { Live, MatchLock, Season } = useGame(), S = g.S;
  return (
    <div className="lv-full lv4"><div className="lv-wrap"><div className="lv-bc">
      <div className="lv-view"><div className="lv-map"><div className="lv-zoom"><img className="lv-bg" src="assets/map/rift.webp" alt="" /><Structures /><Camps /><Objects /></div></div><canvas className="lv-cv" /><Banner /></div>
      <Score />
      <div className="lv-corner l"><TopTimer /><div className="lv-cbar">{!MatchLock.on() && !S.online && <button className="lv-btn lv-exit" title="밴픽 화면으로" onClick={() => Live.exit()}>✕</button>}<small className="lv-info">{`${S.series.bo > 1 ? Season.tag(S.series, S.game) : '단판'} · ${S.official ? '공식 경기' : S.scrim ? (isSanta(S.scrim) ? '산타와 승부하기' : '스크림') : '연습 경기'}`}</small></div></div>
      <div className="lv-corner r"><DragTimer /><Controls /></div>
      <SideCards k="B" /><SideCards k="R" />
      <Inhibs k="B" /><Inhibs k="R" />
      <KillFeed />
      <div className="lv-capbar"><Caption /><button className="lv-btn lv-dopen" title="지난 해설 · 오브젝트 기록" onClick={() => Live.setDrawer(!Live.drawer)}>해설 기록</button></div>
      <PastCaptions />
      <Drawer />
      <div className="lv-bot"><Selected /><Cam k="B" /><InfoCard /><Cam k="R" /><div className="lv-mini"><canvas onClick={e => Live.miniTap(e)} /></div></div>
      <KdaBox />
      <div className="lv-over" />
    </div></div></div>
  );
}

// ---------- 결과 ----------
/** 경기 끝 결과 창. 다음 세트가 있으면 8초 뒤 라커룸으로 (결과 더 보기를 누르면 멈춘다) */
export function LiveResult({ g, over, next, back }: { g: Game; over: boolean; next: () => void; back: () => void }) {
  const { App, Live, Sim } = useGame(), S = g.S, my = App.state.teamId, w = g.side[g.over.win], sc = Live.score(S), mine = w.t.id === my, us: SideKey = S.teams.B === my ? 'B' : 'R', them: SideKey = us === 'B' ? 'R' : 'B', mvp = g.over.mvp, unit = S.series.fixed ? '판' : '세트';
  const [stay, setStay] = useState(false), [wait, setWait] = useState(8), box = useRef<HTMLDivElement>(null), run = !over && !stay;
  useLayoutEffect(() => { if (!run) return; let n = 8; const id = setInterval(() => { if (!box.current?.isConnected) { clearInterval(id); return; } setWait(--n); if (n <= 0) { clearInterval(id); next(); } }, 1000); return () => clearInterval(id); }, [run]);
  return (
    <div className={'lv-res ' + (mine ? 'win' : 'lose')} ref={box}><small>{Sim.clock(g.t) + (S.series.bo > 1 ? ` · ${S.game}${unit}` : '')}</small><b>{mine ? 'VICTORY' : 'DEFEAT'}</b><span><TeamLogo team={w.t} size="sm" />{` ${w.t.name} 승리 · 킬 ${g.side.B.kills} : ${g.side.R.kills}`}</span>
      {S.series.fixed ? <span className="lv-series">{`스크림 ${S.game}/${S.series.fixed}판 · ${g.side[us].t.short} ${sc[us]}승 ${sc[them]}패${over ? ` · 스크림 종료 — ${sc[us] > sc[them] ? '우세' : sc[us] < sc[them] ? '열세' : '동률'}` : ''}`}</span>
        : S.series.bo > 1 && <span className="lv-series">{`매치 스코어 ${g.side[us].t.short} ${sc[us]} : ${sc[them]} ${g.side[them].t.short}${over ? ' · 경기 종료' : ''}`}</span>}
      <div className="lv-mvp"><ChampIcon id={mvp.c} /><div><small>POG</small><b>{mvp.name}</b><span>{`${mvp.k}/${mvp.d}/${mvp.a}`}</span></div></div>
      <div className="lv-res-btn">{over ? <button className="btn-primary lv-back" onClick={back}>{S.official || S.scrim ? '계속' : '닫기'}</button> : <><button className="btn-primary lv-next" onClick={next}>{'라커룸으로 → '}<small className="lv-cd">{stay ? '' : `(${wait})`}</small></button>{!stay && <button className="btn-ghost lv-stay" onClick={() => setStay(true)}>결과 더 보기</button>}</>}</div></div>
  );
}

/** 볼 경기가 없을 때. ready: 밴픽 · 전술까지 끝나 바로 시작할 수 있는 밴픽 */
export function NoLive({ ready, start, quick }: { ready: Game | null; start: () => void; quick: () => void }) {
  const { Draft } = useGame();
  return (
    <div className="cr-page"><PageHead title="경기 관전" sub="밴픽과 전술을 확정하면 경기를 옵저버 화면으로 볼 수 있습니다." />
      <div className="card fx-empty"><b>{ready ? `${Draft.side(ready, 'B').short} vs ${Draft.side(ready, 'R').short} ${ready.game}세트 준비 완료` : '관전할 경기가 없습니다'}</b><span>{ready ? '밴픽과 전술이 확정돼 있습니다.' : '경기날에는 계속 버튼이 경기로 바뀝니다. 연습으로 한 판 보려면 아래 버튼을 누르세요.'}</span>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 12, flexWrap: 'wrap' }}>{ready && <button className="btn-primary lv-go" onClick={start}>경기 시작</button>}<button className={cx(ready ? 'btn-ghost' : 'btn-primary', 'lv-quick')} onClick={quick}>빠른 연습 경기 (양 팀 코치 밴픽)</button></div></div></div>
  );
}
