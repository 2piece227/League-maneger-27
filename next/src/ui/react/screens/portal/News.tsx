// 포털 › 뉴스: 목록과 기사 화면. 기사 모으기(items) · 본문 만들기(article) · 고른 분류 · 열어 둔 기사(open)는 game/world.ts News
import { AwardPoster } from '../career/Awards';
import { cx, Img, LinkText, PageHead, Seg } from '../../common';
import { useGame, useRedraw, type Game } from '../../game';

const FALLBACK: Record<string, string> = { patch: '패치', soloq: '솔랭', league: 'LoL', transfer: 'FA', team: '팀' };
interface Props { news: Game; items: Game[] }

export function NewsPage({ news, items }: Props) {
  const redraw = useRedraw();
  const open = (key: string | null) => { news.open = key; redraw(); };
  const current = news.open && items.find(x => news.key(x) === news.open);
  if (news.open && !current) news.open = null;   // 30일이 지나 내려간 기사
  return current ? <Article key={news.open} news={news} items={items} x={current} open={open} /> : <List news={news} items={items} open={open} redraw={redraw} />;
}

function List({ news, items, open, redraw }: Props & { open: (key: string) => void; redraw: () => void }) {
  const all = items.filter(x => news.cat === 'all' || x.cat === news.cat), [hero, ...rest] = all.slice(0, news.shown), left = all.length - Math.min(all.length, news.shown);
  const card = (x: Game, i: number, big = false) => <Card key={news.key(x) + i} news={news} x={x} big={big} onOpen={() => open(news.key(x))} />;
  return (
    <div className="cr-page">
      <PageHead title="뉴스" sub="e스포츠 소식 · 기사를 누르면 본문과 커뮤니티 반응을 볼 수 있습니다" />
      <div className="ch-bar"><Seg className="nw-cat" data="c" items={Object.entries(news.CATS)} value={news.cat} onPick={cat => { news.cat = cat; news.shown = 40; redraw(); }} /></div>
      {hero ? card(hero, 0, true) : <p className="ms-none">기사가 없습니다.</p>}
      <div className="nw-grid">{rest.map((x, i) => card(x, i))}</div>
      {left > 0 && <div className="nw-more-wrap"><button className="btn-ghost nw-more" onClick={() => { news.shown += 40; redraw(); }}>{`더 보기 (${left}개 남음)`}</button></div>}
    </div>
  );
}

function Card({ news, x, big, onOpen }: { news: Game; x: Game; big: boolean; onOpen: () => void }) {
  const { AwardPost, Fmt } = useGame(), poster = x.aw && AwardPost;
  return (
    <button className={cx('card nw-card', big && 'hero', poster && 'nw-aw-card')} data-k={news.key(x)} onClick={onOpen}>
      {poster ? <AwardPoster aw={x.aw} size={big ? '' : 'sm'} /> : <Visual news={news} x={x} className="nw-ph" />}
      <div className="nw-txt">
        <Tag news={news} cat={x.cat} /><small>{Fmt.dayLabel(x.date)}</small>
        <b>{x.title}</b><p>{x.body}</p><small className="nw-cm">{`💬 댓글 ${news.ncm(x)}`}</small>
      </div>
    </button>
  );
}

const Tag = ({ news, cat }: { news: Game; cat: string }) => <span className={'nw-tag ' + cat}>{news.CATS[cat]}</span>;

/** 카드 · 기사 그림: 선수 사진 → 없으면 팀 로고 → 없으면 분류 글자 */
function Visual({ news, x, className }: { news: Game; x: Game; className: string }) {
  const { photo, team } = news.visual(x);
  const second = team ? <TeamPic team={team} className={className} /> : <div className={cx(className, 'nw-logo')}><b>{FALLBACK[x.cat] || 'LoL'}</b></div>;
  return <Img src={photo} className={className} fallback={second} />;
}
function TeamPic({ team, className }: { team: Game; className: string }) {
  return <div className={cx(className, 'nw-logo')} style={{ '--c': team.color || '#334' } as React.CSSProperties}><Img src={team.logo} fallback={<b>{team.short}</b>} /></div>;
}

/** 기사 화면: 본문 · 핵심 정보 · 관련 바로가기 · 커뮤니티 반응 · 다른 기사 */
function Article({ news, items, x, open }: Props & { x: Game; open: (key: string | null) => void }) {
  const { App, AwardPost, Community, Fmt, Match, Player, Router } = useGame();
  const A = news.article(x), comments = x.hire ? Community.hire() : Community.comments(x), my = App.state.teamId;
  const goTeam = (id: string) => { news.open = null; if (id === my) return Router.go('roster-first-team'); Match.oppId = id; Router.go('match-opponent'); };
  const goLink = () => { news.open = null; location.hash = x.link; };
  return (
    <div className="cr-page nw-read">
      <div className="nw-read-top"><button className="btn-ghost nw-back" onClick={() => open(null)}>← 뉴스 목록</button></div>
      <div className="nw-read-grid">
        <article className="card nw-art">
          <div className="nw-art-meta"><Tag news={news} cat={x.cat} /><small>{`${Fmt.dayLabel(x.date)} · ${A.by}`}</small>{A.rv && <RivalBadge rivalry={A.rv} />}</div>
          <h1><LinkText text={x.title} /></h1>
          <div className="nw-art-hero">
            {x.aw && AwardPost ? <AwardPoster aw={x.aw} />
              : A.teams.length >= 2 && !A.p ? <><TeamPic team={A.teams[0]} className="nw-big" /><b className="nw-vs">VS</b><TeamPic team={A.teams[1]} className="nw-big" /></>
                : <Visual news={news} x={x} className="nw-big" />}
          </div>
          {A.paras.map((t: string, i: number) => <p key={i}><LinkText text={t} /></p>)}
          {A.facts.length > 0 && <dl className="nw-facts">{A.facts.map((f: Game, i: number) => <Fact key={i} name={f[0]} value={f[1]} change={f[2]} />)}</dl>}
          <div className="nw-rel">
            {A.p && <button className="btn-ghost nw-go" data-pp-open={A.p.id} onClick={() => Player.open(A.p.id)}>{`${A.p.name} 프로필`}</button>}
            {A.teams.map((t: Game) => <button key={t.id} className="btn-ghost nw-go" data-team={t.id} onClick={() => goTeam(t.id)}>{`${t.short} ${t.id === my ? '로스터' : '분석'}`}</button>)}
            {x.link && x.link !== '#portal-news' && <button className="btn-ghost nw-go" data-link={x.link} onClick={goLink}>관련 화면</button>}
          </div>
        </article>
        <aside className="card nw-side">
          <h4>다른 기사</h4>
          {items.filter(y => y !== x).slice(0, 8).map((y, i) => <button key={i} className="nw-side-row" data-k={news.key(y)} onClick={() => open(news.key(y))}><Tag news={news} cat={y.cat} /><b>{y.title}</b><small>{Fmt.dayLabel(y.date)}</small></button>)}
        </aside>
      </div>
      <section className="card nw-cm-box">
        <div className="card-head"><h3>커뮤니티 반응 <small>{`댓글 ${Community.count(comments)}`}</small></h3></div>
        <Comments list={comments || []} />
      </section>
    </div>
  );
}

/** 핵심 정보 한 줄. change: 패치 기사의 버프(up) · 너프(dn) */
function Fact({ name, value, change }: { name: string; value: unknown; change?: 'up' | 'dn' }) {
  return <><dt>{name}</dt><dd>{change ? <><em className={change}>{change === 'up' ? '▲ 버프' : '▼ 너프'}</em>{` ${String(value)}`}</> : <LinkText text={value} />}</dd></>;
}

export function RivalBadge({ rivalry }: { rivalry: Game }) {
  const full = Math.floor(rivalry.score), half = rivalry.score - full >= .5;
  return <span className="rv-badge" title={rivalry.desc}>{`⚔ ${rivalry.name} `}<b>{'★'.repeat(full)}{half && <s>★</s>}<i>{'★'.repeat(5 - full - (half ? 1 : 0))}</i></b></span>;
}

function Comments({ list }: { list: Game[] }) {
  return (
    <div className="cm-list">{list.map((c, i) => (
      <div key={i} className="cm-row">
        <div className="cm-top"><span className={'cm-site ' + c.cls}>{c.site}</span><b>{c.nick}</b><small>{c.ago || ''}</small><em>{`▲ ${c.up}`}</em></div>
        <p><LinkText text={c.text} /></p>
        {(c.replies || []).map((r: Game, j: number) => <div key={j} className="cm-reply"><span>ㄴ</span><b>{r.nick}</b><p><LinkText text={r.text} /></p><em>{`▲ ${r.up}`}</em></div>)}
      </div>
    ))}</div>
  );
}
