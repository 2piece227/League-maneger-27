// 설정 화면에서 쓰는 작은 부품들 (모양은 css/ranking.css의 .su-*). 다른 화면에서도 가져다 쓸 수 있다
import type { ReactNode } from 'react';

/** 묶음: 아이콘 · 제목 · 한 줄 설명 + 그 아래 줄들 */
export function Section({ icon, title, desc, className = '', children }: { icon: string; title: string; desc: string; className?: string; children: ReactNode }) {
  return (
    <section className={'su-sec ' + className}>
      <header className="su-h"><i>{icon}</i><div><h4>{title}</h4><p>{desc}</p></div></header>
      {children}
    </section>
  );
}

/** 한 줄: 왼쪽 아이콘 · 이름 · 설명, 오른쪽 조작(children) */
export function Row({ icon, title, sub, className = '', children }: { icon: string; title: string; sub?: string; className?: string; children: ReactNode }) {
  return (
    <div className={('su-row ' + className).trim()}>
      <i className="su-ic">{icon}</i>
      <div className="su-t"><b>{title}</b>{sub && <small>{sub}</small>}</div>
      <div className="su-c">{children}</div>
    </div>
  );
}

/** 켜고 끄는 스위치 */
export function Switch({ id, on, onChange }: { id: string; on: boolean; onChange: (on: boolean) => void }) {
  return <label className="su-sw"><input type="checkbox" id={id} checked={on} onChange={e => onChange(e.target.checked)} /><span /></label>;
}

/** 여러 개 중 하나 고르기 (느리게 | 보통 | 빠르게) */
export function Segments({ name, value, items, onPick }: { name: string; value: string; items: [value: string, label: string][]; onPick: (value: string) => void }) {
  return (
    <div className="su-seg" data-su={name}>
      {items.map(([v, label]) => <button key={v} data-v={v} className={v === value ? 'on' : ''} onClick={() => onPick(v)}>{label}</button>)}
    </div>
  );
}
