// 여러 화면이 같이 쓰는 부품: 제목 카드 · 고르기 단추 · 목록 상자 · 표 머리 · 팀 · 포지션 · 선수 · 챔피언 · 이름 링크
//   모양(CSS)은 옛 화면과 같은 클래스를 쓴다. 옛 코드의 짝: G.team · G.pos · UI.img · SoloQ.ic · Links.text · Career.head
//   주의: 글자에 🪙 · 🛡가 들어가면 shell.ts(코인 아이콘)가 글자를 그림으로 바꿔 끼운다 → 그 글자가 나중에 바뀌는 자리면 key를 달아 새로 그리게 한다
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useGame, type Game } from './game';

/** 참인 것만 이어 붙인 class 이름 */
export const cx = (...names: (string | false | null | undefined)[]): string => names.filter(Boolean).join(' ');
export const percent = (v: number): string => Math.round(v * 100) + '%';
/** 득실 · 증감: +3 · 0 · -2 와 색 */
export const signed = (n: number): string => (n > 0 ? '+' : '') + n;
export const goodBad = (n: number): string => n > 0 ? 'good' : n < 0 ? 'bad' : '';

/** 화면 맨 위 제목 카드. children은 오른쪽 칸(요약 숫자) */
export function PageHead({ title, sub, below, children }: { title: ReactNode; sub?: ReactNode; below?: ReactNode; children?: ReactNode }) {
  return <div className="card rs-head"><div className="rs-title"><h2>{title}</h2>{sub != null && <span>{sub}</span>}{below}</div>{children}</div>;
}

/** 요약 숫자들: [이름, 값, 값의 class(경고 색 등)] */
export function HeadStats({ items, className, num }: { items: [string, ReactNode, (string | false)?][]; className?: string; num?: boolean }) {
  return <div className={cx('rs-stats', className)}>{items.map(([k, v, cls]) => <div key={k}><span className="k">{k}</span><b className={cx(num && 'num', cls)}>{v}</b></div>)}</div>;
}

/** 나란히 붙은 고르기 단추 (LCK | LPL …). data: 단추에 붙는 data-이름 (튜토리얼 · 검사 도구가 쓴다) */
export function Seg({ className, items, value, data, onPick, style }: { className?: string; items: [string, string][]; value: string; data: string; onPick: (v: string) => void; style?: React.CSSProperties }) {
  return <div className={cx('seg', className)} style={style}>{items.map(([v, label]) => <button key={v} className={v === value ? 'on' : ''} {...{ ['data-' + data]: v }} onClick={() => onPick(v)}>{label}</button>)}</div>;
}

export const LEAGUES: [string, string][] = ['LCK', 'LPL', 'LEC', 'LCS'].map(l => [l, l]);
export const LEAGUES_INTL: [string, string][] = [...LEAGUES, ['INTL', '국제대회']];

/** 펼쳐서 고르는 상자 */
export function Select({ className, items, value, onPick, ...rest }: { className?: string; items: [string, string][]; value: string; onPick: (v: string) => void; [data: `data-${string}`]: string }) {
  return <select className={cx('ch-sort', className)} value={value} onChange={e => onPick(e.target.value)} {...rest}>{items.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>;
}

export interface SortState { sort: string; desc: boolean }
/** 누르면 정렬되는 표 머리 칸. 같은 칸을 또 누르면 거꾸로 */
export function SortTh({ k, label, state, className, onSort }: { k: string; label: string; state: SortState; className: string; onSort: (k: string) => void }) {
  const on = state.sort === k;
  return <th className={cx('num', className, on && 'on')} data-k={k} onClick={() => onSort(k)}>{label + (on ? (state.desc ? ' ▼' : ' ▲') : '')}</th>;
}

export function Empty({ title, children, padded }: { title: string; children?: ReactNode; padded?: boolean }) {
  return <div className="fx-empty" style={padded ? { padding: 30 } : undefined}><b>{title}</b>{children != null && <span>{children}</span>}</div>;
}

/** 그림. 주소가 없거나 못 불러오면 fallback. key: 주소가 바뀌면 새 그림으로 (깨져서 숨겨 둔 그림을 다시 쓰지 않게 — shell.ts가 깨진 그림을 숨긴다) */
export function Img({ src, className, fallback, lazy = true, ...rest }: { src?: string | null; className?: string; fallback: ReactNode; lazy?: boolean; [data: `data-${string}`]: string | undefined }) {
  const [bad, setBad] = useState<string | null>(null);
  // im.onerror로 단다: '깨진 그림 다시 받기'(shell.ts)는 onerror가 있는 그림을 건드리지 않는다
  const ref = useCallback((im: HTMLImageElement | null) => { if (im) im.onerror = () => setBad(src ?? ''); }, [src]);
  if (!src || bad === src) return <>{fallback}</>;
  return <img key={src} ref={ref} className={className} src={src} alt="" loading={lazy ? 'lazy' : undefined} referrerPolicy="no-referrer" {...rest} />;
}

/** 팀 로고. 로고가 없거나 깨지면 팀 색 원 + 약칭 (누르면 팀 메뉴: data-tt) */
export function TeamLogo({ team, size }: { team: Game; size?: string }) {
  if (!team) return null;
  const tt = team.id && team.id !== 'free' ? team.id : undefined;
  const mono = (id?: string) => <span className={cx('team-badge', size)} data-tt={id} style={{ '--c': team.color || '#555' } as React.CSSProperties}>{(team.short || '?').split('.')[0]!.slice(0, 4)}</span>;
  return team.logo ? <span className={cx('team-logo', size)} data-tt={tt} title={team.name}><Img src={team.logo} className="" fallback={mono()} /></span> : mono(tt);
}

/** 로고 + 이름. className은 경기 줄의 왼쪽 · 오른쪽 · 이긴 팀 표시 */
export function TeamTag({ team, full, className }: { team: Game; full?: boolean; className?: string }) {
  return <span className={cx('fx-team', className)}><TeamLogo team={team} size="xs" /><b>{full ? team.name : team.short}</b></span>;
}

/** 포지션 아이콘 */
export function RoleIcon({ role, label }: { role: string; label?: boolean }) {
  const { G } = useGame(), svg = G.POS_SVG[role];
  if (!svg) return <span className="pos-ic none">{role || '-'}</span>;
  return <span className="pos-ic" title={G.ROLE_KO[role]}><svg viewBox="0 0 34 34" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />{label && <b>{role}</b>}</span>;
}

export function PlayerTag({ player }: { player: Game }) {
  return <span className="ps-pl"><RoleIcon role={player.role} /><b>{player.name}</b></span>;
}

/** 챔피언 얼굴 (모르는 챔피언이면 비움). plain: 크기를 바깥 상자가 정하는 자리 */
export function ChampIcon({ id, plain }: { id: string; plain?: boolean }) {
  const ch = useGame().Champions.byId[id];
  return ch ? <img key={id} className={plain ? undefined : 'sq-ic'} src={ch.icon} alt="" title={plain ? undefined : ch.name} loading="lazy" /> : null;
}
export function useChampName(): (id: string) => string {
  const { Champions } = useGame();
  return id => (Champions.byId[id] || { name: id }).name;
}

/** 선수 · 감독 사진. 없거나 깨지면 이름 첫 글자 (누르면 프로필: data-pp) */
export function Face({ p, className = 'pl-ph' }: { p: Game; className?: string }) {
  const pp = p.id && !(p.name || '').startsWith('?') ? p.id : undefined;
  return <Img src={p.photo} className={className} data-pp={pp} fallback={<div className={cx(className, 'pl-ph-empty')} data-pp={pp}>{(p.name || '?').slice(0, 1)}</div>} />;
}

/** OVR 배지 + 컨디션으로 오르내린 만큼 ▲▼ (코치는 비움) */
export function Ovr({ p, size }: { p: Game; size?: string }) {
  const o = useGame().G.ovrInfo(p);
  return o && <i className={cx('ovr-b', o.c, size)} data-pp={p.id} title={o.tip}>{o.v}{o.d !== 0 && <em className={cx('ovr-d', o.d > 0 ? 'up' : 'dn')}>{(o.d > 0 ? '▲' : '▼') + Math.abs(o.d)}</em>}</i>;
}

export function Flag({ nation }: { nation: string }) {
  const hit = useGame().G.NATION[nation];
  return hit ? <img key={nation} className="flag" src={`https://flagcdn.com/w40/${hit[0]}.png`} alt="" title={hit[1]} loading="lazy" /> : <span className="flag none" />;
}
/** 국기 + 나라 이름 */
export function Nation({ nation }: { nation: string }) {
  return <span className="nat"><Flag nation={nation} />{useGame().G.nationName(nation)}</span>;
}

/** 특성 아이콘들 (이름 옆 작은 것) */
export function TraitIcons({ id }: { id: string }) {
  return <>{useGame().Traits.of(id).map((t: Game, i: number) => <i key={i} className="tr-ic" title={`${t.name}: ${t.desc}`}>{t.icon}</i>)}</>;
}
export function TraitChips({ id, empty }: { id: string; empty?: ReactNode }) {
  const list = useGame().Traits.of(id);
  return list.length ? <div className="tr-chips">{list.map((t: Game, i: number) => <span key={i} className="tr-chip" title={t.desc}><i>{t.icon}</i>{t.name}</span>)}</div> : <>{empty}</>;
}

/** 표의 이름 칸: 사진 · OVR · 이름 · 특성 · 본명 */
export function PlayerCell({ p, real, tag, children }: { p: Game; real?: ReactNode; tag?: ReactNode; children?: ReactNode }) {
  return <div className="pl-cell"><Face p={p} /><div><Ovr p={p} /><b>{p.name}</b>{tag}<TraitIcons id={p.id} />{children}<small className="pl-real">{real ?? (p.nativeName || p.realName || '')}</small></div></div>;
}
export const SubTag = () => <i className="sub-tag">후보</i>;

export function Stars({ n, max = 5 }: { n: number; max?: number }) {
  return <span className="stars">{'★'.repeat(n)}<i>{'★'.repeat(max - n)}</i></span>;
}

/** 0~100 막대 (컨디션 · 피로도). low: 낮을수록 좋은 수치 */
export function Meter({ label, value, low }: { label: string; value: number; low?: boolean }) {
  const g = low ? 100 - value : value;
  return <div className={cx('cr-meter', low && 'inv')}><span>{label}</span><div className="cr-bar"><i className={g >= 70 ? 'good' : g >= 45 ? 'mid' : 'bad'} style={{ width: value + '%' }} /></div><b className="num">{value}</b></div>;
}

/** 사기 한 마디 (매우 좋음 …) */
export function Morale({ value, icon }: { value: number; icon?: boolean }) {
  const { Roster, Icons } = useGame(), [label, cls] = Roster.MORALE[value];
  return <span className={cx('morale', cls)}>{icon && <OldHtml html={Icons.morale} />}{label}</span>;
}

/** 휴가 · 팀 일정 중 표시 (없으면 비움) */
export function AwayTag({ p }: { p: Game }) {
  const r = useGame().Away.why(p);
  return r && <i className={cx('aw-tag', r.kind)} title={r.why || ''}>{r.kind === 'leave' ? '휴가' : '일정'}</i>;
}
/** 평판: 점수 · 이름 · 한 팀에 있은 햇수 */
export function FameLabel({ p }: { p: Game }) {
  const [label, years] = useGame().Fame.label(p);
  return <>{years ? label + ' ' : label}{years && <small className="cr-dim">{years}</small>}</>;
}
/** 병역 상태 */
export function Military({ p }: { p: Game }) {
  const [label, cls] = useGame().Player.military(p) || [];
  return label && <span className={cx('ct-st', cls)}>{label}</span>;
}

/** 능력치 표: 묶음마다 한 칸. 그 포지션 OVR 계산에서 빠지는 능력치는 흐리게 */
export function AttrTable({ attrs, role }: { attrs: Game; role: string }) {
  const { Attributes: A, G } = useGame(), skip: string[] = A.SKIP[role] || [];
  const groups: [string, Record<string, string>, Game][] = [...Object.entries(A.groups as Record<string, Game>).map(([g, d]) => [d.label, d.keys, attrs[g]] as [string, Record<string, string>, Game]), [G.ROLE_KO[role] || '포지션', A.role[role] || {}, attrs.role]];
  return <div className="at-grid">{groups.map(([label, keys, vals], i) => <div key={i} className="at-grp"><h5>{label}</h5>{Object.entries(keys).map(([k, name]) => { const n = Math.round((vals || {})[k] ?? A.DEFAULT), off = skip.includes(k); return (
    <div key={k} className={cx('at-row', off && 'off')}><span>{name}</span><b className={cx('at-v', off ? 'off' : n >= 15 ? 'hi' : n >= 10 ? 'mid' : 'lo')}>{n}</b></div>); })}</div>)}</div>;
}

/** 카드 머리: 제목 + 작은 설명 */
export function CardHead({ title, small, children }: { title: string; small?: ReactNode; children?: ReactNode }) {
  return <div className="card-head"><h3>{small == null ? title : title + ' '}{small != null && <small>{small}</small>}</h3>{children}</div>;
}

export const dots = (ymd: string): string => ymd.replace(/-/g, '.');

const ENTITY: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
const plain = (s: string) => s.replace(/&(amp|lt|gt|quot|#39);/g, m => ENTITY[m]!);
/** 글 속 선수 · 팀 이름을 누를 수 있게 (Links.text와 같은 규칙) */
export function LinkText({ text }: { text: unknown }) {
  const html: string = useGame().Links.text(text), out: ReactNode[] = [], re = /<span class="lk" data-(pp|tt)="([^"]*)">(.*?)<\/span>/g;
  let at = 0;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    if (m.index > at) out.push(plain(html.slice(at, m.index)));
    out.push(<span className="lk" {...{ ['data-' + m[1]]: plain(m[2]!) }}>{plain(m[3]!)}</span>); at = m.index + m[0].length;
  }
  if (at < html.length) out.push(plain(html.slice(at)));
  return <>{out.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</>;
}

/** 아직 React로 옮기지 않은 부품(HTML 글자)을 그대로 끼운다. html은 게임 코드가 만든 것만 (UI.esc를 거친 글자) */
export function OldHtml({ html }: { html: string }) {
  return <span data-html="" style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** 고른 줄의 자세한 칸으로 내려가기: 좁은 화면에서는 그 칸이 표 위(아래)에 붙어 있다. [칸에 다는 ref, 다시 그린 뒤 내려가 달라는 함수] */
export function useScrollTo(): [React.RefObject<HTMLElement | null>, () => void] {
  const box = useRef<HTMLElement | null>(null), want = useRef(false);
  useEffect(() => { if (want.current) { want.current = false; box.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); } });
  return [box, () => { want.current = matchMedia('(max-width: 1023px)').matches; }];
}

/** 긴 표의 줄: 앞 first줄만 그리고, 스크롤이 끝에 다가가면 step줄씩 더 그린다 (수천 줄을 한 번에 그리면 1초 넘게 멈춘다).
 *  목록이 바뀌는 조건(필터 · 정렬)을 바깥 tbody의 key로 주면 처음부터 다시 센다. more: 표 끝에 놓을 '더 있음' 줄 (단추를 누르면 expand) */
export function LazyRows({ items, first = 60, step = 60, slack = 0, row, more }: { items: Game[]; first?: number; step?: number; slack?: number; row: (x: Game, i: number) => ReactNode; more: (shown: number, expand: () => void, ref: (el: Element | null) => void) => ReactNode }) {
  const [shown, setShown] = useState(items.length <= first + slack ? Infinity : first), [all, setAll] = useState(false), end = useRef<Element | null>(null), left = shown < items.length;
  useEffect(() => {
    if (!left) return;
    if (all) { const id = requestAnimationFrame(() => setShown(n => n + 150)); return () => cancelAnimationFrame(id); }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) setShown(n => n + step); }, { rootMargin: '600px' });
    if (end.current) io.observe(end.current);
    return () => io.disconnect();
  }, [shown, left, all, step]);
  return <>{items.slice(0, shown).map(row)}{left && more(shown, () => setAll(true), el => { end.current = el; })}</>;
}
/** LazyRows의 끝 줄: '전체 펼치기' 단추만 (옛 UI.lazyRows) */
export const expandRow = (total: number) => (_: number, expand: () => void, ref: (el: Element | null) => void) => <tr className="lz-sent" ref={ref}><td colSpan={99}><button className="btn-ghost sm lz-all" onClick={e => { e.stopPropagation(); expand(); }}>{`전체 펼치기 (${total}줄)`}</button></td></tr>;

/** 표가 비었을 때 한 줄 */
export function EmptyRow({ span, pad = 30, children }: { span: number; pad?: number; children: ReactNode }) {
  return <tr><td colSpan={span} className="ms-none" style={{ textAlign: 'center', padding: pad }}>{children}</td></tr>;
}

/** 가로 비율 막대 (연봉 · 상한). color를 안 주면 CSS 색 */
export function Bar({ ratio, color }: { ratio: number; color?: string }) {
  return <div className="cr-bar"><i style={{ width: ratio * 100 + '%', background: color }} /></div>;
}

/** 🪙 · 🛡가 든 글: shell.ts가 글자를 그림으로 바꿔 끼우면 React가 놓치므로 처음부터 그림으로 그린다 */
const COIN: Record<string, [string, string]> = { '🪙': ['assets/img/coin.png', '코인'], '🛡': ['assets/img/prot.png?v=2', '강화 보호권'] };
export function Coins({ text }: { text: string }) {
  return <>{text.split(/(🪙|🛡)/).map((s, i) => i % 2 ? <img key={i} src={COIN[s]![0]} alt={COIN[s]![1]} className="coin-i" draggable={false} /> : s)}</>;
}

/** 로그인 단추 줄. after: 로그인하고 돌아왔을 때 다시 열 화면 · before: 떠나기 전에 할 일 */
export function LoginButtons({ after, before }: { after: string; before?: () => void }) {
  const { Cloud } = useGame();
  return <span className="cl-login">{Cloud.PROVIDERS.map(([k, name]: [string, string]) => <button key={k} className={'cl-lg ' + k} data-login={k} data-after={after} onClick={() => { before?.(); Cloud.login(k, after); }}><OldHtml html={Cloud.icon(k)} /><span>{name + '로 로그인'}</span></button>)}</span>;
}
