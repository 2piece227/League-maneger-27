// 업데이트 노트 창과 타이틀 공지 창. 내용은 ui/updates.ts Updates.LIST · NOTICE (글에 <b> 같은 꾸밈이 들어 있어 HTML로 넣는다)
import { useEffect, useRef } from 'react';
import { OldHtml } from '../common';
import { useGame, type Game } from '../game';

const Html = ({ as: Tag = 'p', className, html }: { as?: 'p' | 'li'; className?: string; html: string }) => <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />;

/** beta: 판타지 항목까지 보인다 */
export function UpdateList({ list, beta }: { list: Game[]; beta: boolean }) {
  return <>{list.map((u, i) => (
    <details key={u.v} className={'upd' + (i ? ' old' : '')} open={!i}>
      <summary><b>{'v' + u.v}</b>{' '}<span>{u.date}</span><h3>{beta ? u.title : u.title.replace(/ · 판타지 팩 미리보기| \(베타\)/g, '')}</h3></summary>
      <div className="upd-bd">{u.intro && <Html className="upd-intro" html={u.intro} />}
        {u.sections.filter((s: Game) => beta || !/판타지/.test(s.h)).map((s: Game, j: number) => <section key={j}><h4>{s.h}</h4><ul>{s.items.map((x: string, k: number) => <Html key={k} as="li" html={x.replace(/^\[버그\]\s*/, '<i class="upd-bug">버그 수정</i> ')} />)}</ul></section>)}</div>
    </details>
  ))}</>;
}

/** 타이틀 공지. login: 서버가 켜져 있으면 지금 로그인 상태나 로그인 단추 */
export function Notice({ items, login, vote }: { items: [string, string, string][]; login: boolean; vote: boolean }) {
  const { Cloud } = useGame(), member = login && Cloud.member && Cloud.member(), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (login && Cloud.bindLogin) Cloud.bindLogin(box.current); }, []);
  return (
    <div className="ntc" ref={box}>{items.map(([icon, title, text]) => <div key={title} className="ntc-i"><i>{icon}</i><div><b>{title}</b><Html html={text} /></div></div>)}
      {login && (member ? <p className="ntc-me">{`✅ ${Cloud.via()} 계정으로 로그인되어 있습니다 — 세이브가 이미 계정을 따라갑니다.`}</p> : <div className="ntc-lg"><span>지금 로그인하기</span><OldHtml html={Cloud.loginBtns(vote ? 'vote' : '')} /></div>)}</div>
  );
}
