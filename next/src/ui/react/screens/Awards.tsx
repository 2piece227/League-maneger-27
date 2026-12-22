// 시상 포스터(뉴스 카드 · 기사) · 올프로 감독 투표 용지 · AP26 선수 투표. 계산과 규칙은 ui/pages.ts AwardPost · Vote
import { useEffect, useRef, type CSSProperties } from 'react';
import { useGame, useRedraw, type Game } from '../game';
import { cx, Img, OldHtml, RoleIcon, TeamLogo } from '../common';

const colored = (t: Game) => ({ '--c': (t && t.color) || '#334' }) as CSSProperties;
const Initial = ({ text }: { text: string }) => <b className="awp-ini">{text}</b>;
const Photo = ({ p }: { p: Game }) => <Img src={p && p.photo} fallback={<Initial text={(p && p.name || '?').slice(0, 1)} />} />;
const Logo = ({ team, className = 'awp-lg' }: { team: Game; className?: string }) => <Img src={team && team.logo} className={className} fallback={null} />;

/** 시상 포스터. aw: { k 종류, y 해, i 올프로 몇 번째 팀, ids 선수, tm 팀, label }. size 'sm': 뉴스 카드 */
export function AwardPoster({ aw, size = '' }: { aw: Game; size?: string }) {
  const { AwardPost, G, Player } = useGame(), [en, ko] = AwardPost.TITLE[aw.k] || ['AWARD', '시상'], year = `${aw.y || ''} LCK`, ids: string[] = aw.ids || [];
  const find = (id: string) => { const h = Player.find(id); return { p: h ? h.p : { name: id }, t: h && h.t }; };
  if (aw.k === 'allpro') {
    const n = aw.i || 0;
    return (
      <div className={cx('awp awp-team r' + (n + 1), size)}>
        <div className="awp-head"><small>{year}</small><b>{`ALL-PRO ${n + 1}${['ST', 'ND', 'RD'][n]} TEAM`}</b></div>
        <div className="awp-row">{ids.map((id, j) => { const { p, t: now } = find(id), t = AwardPost.team(aw.tm && aw.tm[j]) || now; return (
          <div key={id} className="awp-p" style={colored(t)}><div className="awp-ph"><Photo p={p} /></div><i>{G.ROLE_KO[p.role] || ''}</i><b>{p.name}</b><span><Logo team={t} />{t ? t.short : ''}</span></div>); })}</div></div>);
  }
  const team = AwardPost.team(aw.tm && aw.tm[0]);
  if (aw.k === 'coy') return (
    <div className={cx('awp awp-one k-coy', size)} style={colored(team)}><div className="awp-ph awp-tl">{team && team.logo ? <Logo team={team} className="" /> : <Initial text={team ? team.short : '?'} />}</div>
      <div className="awp-txt"><small>{year}</small><b>{en}</b><strong>{aw.label || ''}</strong><span>{team ? team.name : ''}</span></div></div>);
  const { p, t: now } = find(ids[0] || '-'), t = team || now;
  return (
    <div className={cx('awp awp-one k-' + aw.k, size)} style={colored(t)}><div className="awp-ph"><Photo p={p} /></div>
      <div className="awp-txt"><small>{aw.k === 'fmvp' ? aw.label || '' : year}</small><b>{en}</b><em>{ko}</em><strong>{p.name}</strong><span><Logo team={t} />{(t ? t.name : '') + (G.ROLE_KO[p.role] ? ` · ${G.ROLE_KO[p.role]}` : '')}</span></div></div>
  );
}

/** 올프로 감독 투표 용지: 포지션마다 1~3위를 누른 순서대로. picks를 바로 고친다 (제출은 팝업 단추) */
export function Ballot({ year, due, picks, cands }: { year: string; due: string; picks: Record<string, string[]>; cands: Record<string, Game[]> }) {
  const { Awards, Fmt, G, UI } = useGame(), redraw = useRedraw();
  const press = (role: string, id: string) => { const L = picks[role]!, i = L.indexOf(id); if (i >= 0) L.splice(i, 1); else if (L.length < 3) L.push(id); else UI.toast('포지션마다 3명까지 고를 수 있습니다'); redraw(); };
  return (
    <div className="apb">
      <p className="apb-how">{`포지션마다 최대 3명을 순서대로 누르세요 (1위 5점 · 2위 3점 · 3위 1점). 우리 팀 선수에게도 투표할 수 있습니다. 미디어 20표와 LCK 감독 10표를 합쳐 ${Fmt.dayLabel(due)}에 발표합니다.`}</p>
      {G.ROLES.map((role: string) => <section key={role} className="apb-r" data-r={role}><h4>{G.ROLE_KO[role]}</h4><div className="apb-list">{cands[role]!.length ? cands[role]!.map(x => { const n = picks[role]!.indexOf(x.pid) + 1; return (
        <button key={x.pid} type="button" className={cx('apb-c', n > 0 && 'on')} data-p={x.pid} onClick={() => press(role, x.pid)}><i className="apb-n">{n || ''}</i><span className="apb-ph"><Photo p={x.p} /></span><b>{x.p.name}</b><small>{`${x.t.short} · ${Awards.why(x.pid, year)}`}</small></button>); }) : <small className="muted">후보가 없습니다</small>}</div></section>)}
    </div>
  );
}

// ---------- AP26 (ALL-PRO 26) 선수 투표 ----------
const teamName = (c: Game): string => c.team ? c.team.short || c.team.name || '' : '';
/** AP26 카드 시안 (금 테두리 + 누끼 + 사인 + 국기 · 팀 로고 · 리그). 그림은 assets/img/ap26/ */
export function Sample() {
  const { Packs } = useGame(), c = Packs.pool().live.find((x: Game) => x.id === 'chovy') || {}, flag = c.nation ? Packs.flagUrl(c.nation, 80) : '', dir = 'assets/img/ap26/';
  return (
    <div className="ap-card gold" style={{ backgroundImage: `url('${dir}frame-gold.webp')` }}>
      <img className="ap-pl" src={dir + 'chovy.webp'} alt="" /><i className="ap-fade" />
      <img className="ap-sig" src={dir + 'sig-chovy-gold.webp'} alt="" />
      <div className="ap-ovr"><b>102</b><span>{c.role || 'MID'}</span></div>
      <div className="ap-nm">{c.name || 'Chovy'}</div>
      <div className="ap-mt">{flag && <img className="ap-flag" src={flag} alt="" />}<Img src={c.team && c.team.logo} className="ap-logo" lazy={false} fallback={null} /><b>{c.league || 'LCK'}</b><i>AP26</i></div>
    </div>
  );
}

export function VotePopup({ vote, load }: { vote: Game; load: () => Promise<void> }) {
  const { Cloud, Packs, Ranking } = useGame(), redraw = useRedraw(), login = useRef<HTMLDivElement>(null);
  const { ROLES, MAX, sel, role, q } = vote, member = vote.loaded && Cloud.member();
  useEffect(() => { void load().then(redraw); }, []);
  // 로그인하러 가는 동안 고른 선수를 잃지 않게 적어 둔다
  useEffect(() => { login.current?.querySelectorAll<HTMLElement>('[data-login]').forEach(b => { b.onclick = () => { vote.keep(); Cloud.login(b.dataset.login, 'vote'); }; }); });
  if (!vote.loaded) return <div className="vt"><div className="vt-load">불러오는 중…</div></div>;
  const word = q.trim().toLowerCase(), list: Game[] = vote.cands(role).filter((c: Game) => !word || c.name.toLowerCase().includes(word) || teamName(c).toLowerCase().includes(word));
  const pick: string[] = sel[role], empty: string[] = ROLES.filter((r: string) => !sel[r].length), byId = (id: string) => Packs.pool().live.find((c: Game) => c.id === id);
  const toggle = (id: string) => { const i = pick.indexOf(id); if (i >= 0) pick.splice(i, 1); else if (pick.length < MAX) pick.push(id); redraw(); };
  return <div className="vt">
    <div className="vt-hero">
      <div className="vt-card"><Sample /></div>
      <div className="vt-txt">
        <b>2026 시즌, 라인별 최고의 선수는?</b>
        <p>라인마다 <b>1~3명</b>을 골라 주세요. 득표 상위 <b>라인별 3명 · 총 15명</b>이 <b>AP26</b> 카드로 판타지 모드에 나옵니다. 왼쪽은 AP26 카드 시안이에요 (예: Chovy).</p>
        <p className="vt-gift">🎁 투표하신 분께는 AP26 출시 때 <b>AP26 카드 1장을 무작위로</b> 드립니다 (판타지 모드 · 로그인 계정당 1번).</p>
        <small>{`마감 ${vote.END.replace(/-/g, '.')} · 디스코드 · 구글 계정 하나에 한 표 · 마감 전까지 바꿀 수 있습니다${vote.mine && member ? ' · ' : ''}`}{vote.mine && member && <b className="vt-ok">✓ 투표 완료 — 다시 고르면 바뀝니다</b>}</small>
        {vote.mine && !member && <p className="vt-warn">이 브라우저에 로그인 없이 한 예전 투표가 있습니다. 집계에는 로그인한 계정의 투표만 들어갑니다 — 아래에서 로그인하면 예전 투표가 그대로 확정됩니다.</p>}
      </div>
    </div>
    <div className="vt-tabs">{ROLES.map((r: string) => <button key={r} data-vr={r} className={cx(r === role && 'on')} onClick={() => { vote.role = r; vote.q = ''; redraw(); }}><RoleIcon role={r} /><span>{r}</span><em className={cx(sel[r].length > 0 && 'ok')}>{`${sel[r].length}/${MAX}`}</em></button>)}</div>
    <div className="vt-picked">{pick.length ? pick.map(id => { const c = byId(id); return c && <button key={id} data-vx={id} onClick={() => toggle(id)}>{c.name + ' '}<small>{teamName(c)}</small>{' ✕'}</button>; }) : <span>{role + '에서 1~3명을 골라 주세요'}</span>}</div>
    <input className="vt-q" placeholder="선수 · 팀 검색" value={q} autoComplete="off" onChange={e => { vote.q = e.target.value; redraw(); }} />
    <div className="vt-grid">{list.length ? list.map(c => { const on = pick.includes(c.id); return (
      <button key={c.id} className={cx('vt-p', on && 'on')} data-vp={c.id} disabled={!on && pick.length >= MAX} onClick={() => toggle(c.id)}>
        <span className="vt-ph"><Img src={c.photo} fallback={null} /><i>{c.name.slice(0, 1)}</i></span>
        <b>{c.name}</b><small><TeamLogo team={c.team} size="xs" />{`${teamName(c)} · ${c.league}`}</small>{on && <em>✓</em>}</button>); }) : <div className="vt-load">검색 결과가 없습니다</div>}</div>
    <div className="vt-foot" ref={login}><span>{`${ROLES.reduce((n: number, r: string) => n + sel[r].length, 0)}명 선택 · ${empty.length ? empty.join(' · ') + ' 남음' : '모든 라인 선택 완료'}`}</span>
      {!vote.open() ? <button className="btn-primary" disabled>마감되었습니다</button>
        : member ? <><span className="vt-acct">{`${Ranking ? Ranking.name() : Cloud.name()} · ${Cloud.via()}`}</span><button className="btn-primary" data-vs="" disabled={vote.sending || !vote.done()} onClick={() => vote.submit(redraw)}>{vote.sending ? '보내는 중…' : vote.mine ? '투표 바꾸기' : '투표하기'}</button></>
        : <><span className="vt-need">투표는 로그인 후</span><OldHtml html={Cloud.loginBtns('vote')} /></>}</div>
  </div>;
}
