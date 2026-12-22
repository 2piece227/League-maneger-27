// 여러 화면이 같이 쓰는 부품: 제목 카드 · 고르기 단추 · 목록 상자 · 표 머리 · 팀 · 포지션 · 선수 · 챔피언 · 이름 링크
//   모양(CSS)은 옛 화면과 같은 클래스를 쓴다. 옛 코드의 짝: G.team · G.pos · UI.img · SoloQ.ic · Links.text · Career.head
//   주의: 글자에 🪙 · 🛡가 들어가면 shell.ts(코인 아이콘)가 글자를 그림으로 바꿔 끼운다 → 그 글자가 나중에 바뀌는 자리면 key를 달아 새로 그리게 한다
import { Fragment, useCallback, useState, type ReactNode } from 'react';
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

/** 요약 숫자들: [이름, 값] */
export function HeadStats({ items, className }: { items: [string, ReactNode][]; className?: string }) {
  return <div className={cx('rs-stats', className)}>{items.map(([k, v]) => <div key={k}><span className="k">{k}</span><b>{v}</b></div>)}</div>;
}

/** 나란히 붙은 고르기 단추 (LCK | LPL …). data: 단추에 붙는 data-이름 (튜토리얼 · 검사 도구가 쓴다) */
export function Seg({ className, items, value, data, onPick, style }: { className: string; items: [string, string][]; value: string; data: string; onPick: (v: string) => void; style?: React.CSSProperties }) {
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

/** 그림. 주소가 없거나 못 불러오면 fallback */
export function Img({ src, className, fallback, lazy = true, ...rest }: { src?: string | null; className?: string; fallback: ReactNode; lazy?: boolean; [data: `data-${string}`]: string | undefined }) {
  const [bad, setBad] = useState<string | null>(null);
  // im.onerror로 단다: '깨진 그림 다시 받기'(shell.ts)는 onerror가 있는 그림을 건드리지 않는다
  const ref = useCallback((im: HTMLImageElement | null) => { if (im) im.onerror = () => setBad(src ?? ''); }, [src]);
  if (!src || bad === src) return <>{fallback}</>;
  return <img ref={ref} className={className} src={src} alt="" loading={lazy ? 'lazy' : undefined} referrerPolicy="no-referrer" {...rest} />;
}

/** 팀 로고. 로고가 없거나 깨지면 팀 색 원 + 약칭 (누르면 팀 메뉴: data-tt) */
export function TeamLogo({ team, size }: { team: Game; size?: string }) {
  if (!team) return null;
  const tt = team.id && team.id !== 'free' ? team.id : undefined;
  const mono = (id?: string) => <span className={cx('team-badge', size)} data-tt={id} style={{ '--c': team.color || '#555' } as React.CSSProperties}>{team.short || '?'}</span>;
  return team.logo ? <span className={cx('team-logo', size)} data-tt={tt} title={team.name}><Img src={team.logo} className="" fallback={mono()} /></span> : mono(tt);
}

/** 로고 + 이름. className은 경기 줄의 왼쪽 · 오른쪽 · 이긴 팀 표시 */
export function TeamTag({ team, full, className }: { team: Game; full?: boolean; className?: string }) {
  return <span className={cx('fx-team', className)}><TeamLogo team={team} size="xs" /><b>{full ? team.name : team.short}</b></span>;
}

/** 포지션 아이콘 */
export function RoleIcon({ role }: { role: string }) {
  const { G } = useGame(), svg = G.POS_SVG[role];
  if (!svg) return <span className="pos-ic none">{role || '-'}</span>;
  return <span className="pos-ic" title={G.ROLE_KO[role]}><svg viewBox="0 0 34 34" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} /></span>;
}

export function PlayerTag({ player }: { player: Game }) {
  return <span className="ps-pl"><RoleIcon role={player.role} /><b>{player.name}</b></span>;
}

/** 챔피언 얼굴 (모르는 챔피언이면 비움) */
export function ChampIcon({ id }: { id: string }) {
  const ch = useGame().Champions.byId[id];
  return ch ? <img className="sq-ic" src={ch.icon} alt="" title={ch.name} loading="lazy" /> : null;
}
export function useChampName(): (id: string) => string {
  const { Champions } = useGame();
  return id => (Champions.byId[id] || { name: id }).name;
}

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
