// 랭킹 화면 · 랭킹 창 · 감독 티어 문장 · 온라인 계정 줄. 점수 계산 · 올리기 · 읽기는 game/fantasy/ranking.ts Ranking, 로그인은 ui/shell.ts Cloud
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { useGame, type Game } from '../../game';
import { openRankTeam } from '../..';
import { Coins, cx, Img, LoginButtons, PageHead } from '../../common';

const n = (v: number) => v.toLocaleString('ko-KR'), color = (c: string) => ({ '--tc': c }) as CSSProperties;
const ORDER = ['iron', 'bronze', 'silver', 'gold', 'plat', 'emerald', 'dia', 'master', 'gm', 'chal'];

/** 티어 문장: 날개 모양. 티어가 오를수록 뿔 · 가운데 창 · 큰 날개가 붙는다 */
export function Emblem({ tier: t, size = 'sm' }: { tier: { k: string; name?: string; short?: string }; size?: 'sm' | 'md' | 'lg' }) {
  const { EMB } = useGame().Ranking, k = EMB[t.k] ? t.k : 'iron', [hi, mid, lo] = EMB[k], lv = ORDER.indexOf(k), id = 'rke' + k, top = lv >= 7, blue = k === 'chal' ? '#7fc4ff' : null;
  const wing = top ? 'M50 66 L33 52 L12 46 L0 12 L20 24 L34 18 L50 32 L66 18 L80 24 L100 12 L88 46 L67 52 Z' : 'M50 64 L35 50 L13 43 L4 18 L22 27 L36 23 L50 35 L64 23 L78 27 L96 18 L87 43 L65 50 Z';
  return <i className={`rk-emb ${size} t-${k}`} title={t.short || t.name}><svg viewBox="0 -2 100 70" aria-hidden="true">
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={hi} /><stop offset=".55" stopColor={mid} /><stop offset="1" stopColor={lo} /></linearGradient>
      <linearGradient id={id + 'h'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor={blue || hi} /></linearGradient></defs>
    {top && <path d="M12 46 L-4 30 L8 34 Z M88 46 L104 30 L92 34 Z" fill={`url(#${id})`} stroke={lo} strokeWidth="1" />}
    {lv >= 4 && <path d={`M39 27 L${top ? 24 : 29} ${top ? -2 : 2} L46 22 Z M61 27 L${top ? 76 : 71} ${top ? -2 : 2} L54 22 Z`} fill={`url(#${id})`} stroke={lo} strokeWidth="1.2" strokeLinejoin="round" />}
    {lv >= 6 && <path d="M50 30 L45 14 L50 0 L55 14 Z" fill={`url(#${id}h)`} stroke={lo} strokeWidth="1" />}
    <path d={wing} fill={`url(#${id})`} stroke={lo} strokeWidth="1.6" strokeLinejoin="round" />{blue && <path d={wing} fill="none" stroke={blue} strokeWidth="1.6" opacity=".9" />}
    <path d="M50 60 L39 49 L24 44 L19 31 L34 35 L50 45 L66 35 L81 31 L76 44 L61 49 Z" fill={lo} opacity=".45" />
    <path d="M20 34 L36 38 M23 41 L38 44 M80 34 L64 38 M77 41 L62 44" stroke={hi} strokeWidth="1" opacity=".55" fill="none" />
    <path d="M50 58 L40 47 L50 38 L60 47 Z" fill={`url(#${id}h)`} stroke={lo} strokeWidth="1.2" /><path d="M50 52 L45 47 L50 42 L55 47 Z" fill={blue || '#fff'} opacity=".75" />
    <path d="M14 40 L9 24 L24 31 M86 40 L91 24 L76 31" fill="none" stroke={hi} strokeWidth="1.2" opacity=".7" /></svg></i>;
}

function Avatar({ name, url }: { name: string; url?: string }) {
  return <Img className="rk-av" src={url} lazy={false} fallback={<i className="rk-av">{String(name || '?').slice(0, 1)}</i>} />;
}

function Account({ rk, onChange }: { rk: Game; onChange: () => void }) {
  const { Cloud } = useGame(), [busy, setBusy] = useState('');
  if (!Cloud.member()) return <div className="rk-ac out"><div><b>로그인하면 내 기록이 자동으로 올라갑니다</b><small>디스코드 · 구글 계정 하나에 한 자리 · 구글 실명은 올라가지 않고 이름은 직접 정할 수 있음</small></div><LoginButtons after="rank" /></div>;
  const on = rk.joined(), avatar = ((Cloud.user() || {}).user_metadata || {}).avatar_url;
  const button = (k: string, label: string, act: () => Promise<unknown>, cls = 'btn-ghost') => <button className={cls + ' sm'} data-rf={k} disabled={busy === k} onClick={async () => { setBusy(k); const ok = await act(); setBusy(''); if (ok) onChange(); }}>{label}</button>;
  return <div className="rk-ac"><Avatar name={rk.name()} url={avatar} /><div><b>{rk.name()}</b><small>{`${Cloud.via()} 계정 · 랭킹 이름${rk.chosen() ? '' : ' (기본)'} · `}{on ? <em className="on">랭킹 참여 중 · 자동으로 올라갑니다</em> : <em>랭킹에서 빠져 있음</em>}</small></div>
    <span className="rk-btns">{on ? <>{button('name', '이름', () => rk.rename())}{button('leave', '빠지기', () => rk.leave())}</> : button('join', '다시 참여', () => rk.join(), 'btn-primary')}{button('out', '로그아웃', async () => { await Cloud.logout(); return true; })}</span></div>;
}

// 커리어: 내 티어 카드 (지금 저장 점수 → 다음 단계까지)
function MyTier({ rk, me, total }: { rk: Game; me: Game; total: number }) {
  const C = rk.careerScore(), score: number | null = C ? C.score : me ? Number(me.score) : null; if (score == null) return null;
  const t = rk.tier(score, me && me.rank);
  return <div className="rk-mt" style={color(t.color)}><Emblem tier={t} size="lg" /><div className="rk-mt-in"><small>내 감독 티어</small><b>{t.short + ' '}<em>{n(t.lp) + 'LP'}</em></b>
    <i className="rk-mt-bar"><u style={{ width: (t.div ? t.lp : 100) + '%' }} /></i><span>{`${t.next ? `${t.next}까지 ${n(t.need)}점` : t.k === 'master' ? '10위 안에 들면 그랜드마스터 · 3위 안은 챌린저' : '최상위 티어'} · 감독 점수 ${n(score)}${me ? ` · ${me.rank}위 / ${n(total)}명` : ''}`}</span></div></div>;
}
function Legend({ rk }: { rk: Game }) {
  const cell = ([k, name]: Game, text: string) => <span key={k}><Emblem tier={{ k, name }} /><small>{text}</small></span>;
  return <div className="rk-leg">{rk.TIERS.map((x: Game) => cell(x, x[2] >= 10000 ? `${x[2] / 10000}만` : n(x[2])))}{rk.TOP.map((x: Game) => cell(x, x[2] + '위'))}</div>;
}

type Loaded = { rows: Game[]; total: number; me: Game } | { error: string } | null;
function Standing({ rk, board, data }: { rk: Game; board: Game; data: Loaded }) {
  const { Cloud } = useGame(), [id, , desc] = board, cr = id === 'career', member = Cloud.member();
  const note = member && !rk.mine().some((r: Game) => r.board === id) && <p className="rk-note">{`${cr ? '커리어 저장을 플레이하는 동안' : '판타지 저장을 플레이하는 동안'} 이 랭킹에 기록이 올라갑니다.`}</p>;
  if (!data) return <><p className="rk-desc">{desc}</p>{note}<div className="rk-load">불러오는 중…</div></>;
  if ('error' in data) return <><p className="rk-desc">{desc}</p><div className="rk-load">{'랭킹을 불러오지 못했습니다: ' + data.error}</div></>;
  const { rows, total, me } = data, uid = (Cloud.user() || {}).id;
  const team = (r: Game): string => { const d = r.detail || {}; return cr ? [d.tt && `🎖 ${d.tt}`, d.s && `감독 ${d.s}시즌`].filter(Boolean).join(' · ') : d.tn || (rk.team(r.team) || {}).short || ''; };
  const tap = (r: Game, i: number) => cr ? {} : { role: 'button', tabIndex: 0, title: '팀 보기', onClick: () => openRankTeam(rk, r, i + 1), onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter') openRankTeam(rk, r, i + 1); } };   // 판타지: 누르면 그 구단의 주전
  const tag = (t: Game) => <span className="rk-tg" style={color(t.color)}>{t.short}</span>;
  const pod = (r: Game, i: number) => { if (!r) return <div key={i} className="rk-pd empty" />; const [a, b] = rk.fmt(id, r), t = cr && rk.tier(r.score, i + 1);
    return <div key={i} className={cx(`rk-pd p${i + 1}`, r.user_id === uid && 'me', t && `t-${t.k}`, !cr && 'tap')} style={t ? color(t.color) : undefined} {...tap(r, i)}><span className="rk-medal">{i + 1}</span><Avatar name={r.name} /><b>{r.name}</b>{t && tag(t)}<small>{team(r)}</small><em><Coins text={a} /></em><span className="rk-sub">{b}</span></div>; };
  const row = (r: Game, i: number) => { const [a, b] = rk.fmt(id, r), t = cr && rk.tier(r.score, i + 1);
    return <li key={r.user_id} className={cx(r.user_id === uid && 'me', !cr && 'tap')} {...tap(r, i)}><b className="rk-n">{i + 1}</b>{t && <Emblem tier={t} />}<span className="rk-name">{r.name}{t && tag(t)}<small>{team(r)}</small></span><span className="rk-sc"><b><Coins text={a} /></b><small>{b}</small></span></li>; };
  return <><p className="rk-desc">{`${desc} · 참여 ${n(total)}명`}</p>{note}
    {cr ? <MyTier rk={rk} me={me} total={total} /> : me && <div className="rk-me"><span>내 순위</span><b>{me.rank}<small>위</small></b><span><Coins text={`${rk.fmt(id, me)[0]} · 참여 ${n(total)}명 중`} /></span></div>}{cr && <Legend rk={rk} />}
    {rows.length ? <><div className="rk-podium">{pod(rows[1], 1)}{pod(rows[0], 0)}{pod(rows[2], 2)}</div>{rows.length > 3 && <ol className="rk-list" start={4}>{rows.slice(3).map((r, i) => row(r, i + 3))}</ol>}</>
      : <div className="rk-load">{`아직 기록이 없습니다. ${member ? '게임을 진행하면 첫 번째로 올라갑니다!' : '로그인하고 첫 번째로 올라가 보세요!'}`}</div>}</>;
}

/** 순위표에서 누른 구단: 소속 구단 · 순위 · 주전 5명 */
export function RankTeam({ rk, row, rank }: { rk: Game; row: Game; rank: number }) {
  const { G } = useGame(), d = row.detail || {}, t = rk.team(row.team), line: Game[] | null = rk.lineOf(row);
  return <div className="rk-team">
    <div className="rk-team-top">{t && t.logo && <Img src={t.logo} lazy={false} fallback={null} />}<div><b>{t ? t.name : d.tn || '-'}</b><small>{`${rank}위${d.w != null ? ` · 대련 ${d.w}승 ${d.l}패` : ` · 카드 ${d.n || 0}장`}`}</small></div>{d.ovr != null && <span><small>주전 평균</small><b>{Number(d.ovr).toFixed(1)}</b></span>}</div>
    {line ? <ul>{line.map(p => <li key={p.role} className={cx(p.icon && 'icon', !p.name && 'none')}><em>{G.ROLE_KO[p.role] || p.role}</em><Avatar name={p.name || '-'} url={p.photo} /><b>{p.name || '빈 자리'}{p.lv > 0 && <i>{'+' + p.lv}</i>}</b><small>{p.icon ? 'ICON' : (p.team || {}).short || ''}</small>{p.name && <strong>{p.ovr}</strong>}</li>)}</ul>
      : <p className="rk-note">아직 주전 명단이 올라오지 않았어요. 이 감독이 새 버전으로 게임을 하면 보여요.</p>}
  </div>;
}

/** 계정 줄 + 순위표 고르기 + 순위표. popup: 랭킹 창 — 미뤘다 올린 뒤(Ranking.tick) 다시 읽는다 */
export function RankingBoard({ rk, def, popup }: { rk: Game; def: string; popup?: boolean }) {
  const { Cloud } = useGame(), boards: Game[] = rk.boards(), [board, setBoard] = useState(def), [ready, setReady] = useState(false), [data, setData] = useState<Loaded>(null), now = useRef(def);
  const open = async (b: string) => {
    now.current = b; setBoard(b); setReady(true); setData(null);
    const got = await rk.load(b); if (now.current === b) setData(got);
  };
  useEffect(() => { Cloud.sb().then(() => open(def)); if (popup) rk._again = () => open(now.current); }, []);
  return <div className="rk" data-board={ready ? board : undefined}><div className="rk-acct">{ready && <Account rk={rk} onChange={() => open(now.current)} />}</div>
    <div className="rk-tabs">{boards.map(([k, name]) => { const [, mode, rest] = /^(판타지 |커리어 )?(.*)$/.exec(name)!; return <button key={k} data-rk={k} className={k === board ? 'on' : ''} onClick={() => open(k)}><i><Coins text={rk.ICON[k]} /></i><span>{mode && <small>{mode}</small>}{rest}</span></button>; })}</div>
    <div className="rk-body">{ready && <Standing rk={rk} board={boards.find(b => b[0] === board)!} data={data} />}</div></div>;
}

export function RankingPage({ rk, def }: { rk: Game; def: string }) {
  return <div className="cr-page rk-page"><PageHead title="랭킹" sub={`${rk.fz() ? '주전 평균 OVR · 대련 순위를 비교해요. 이름을 누르면 그 구단의 주전을 볼 수 있어요.' : '다른 감독들과 순위를 비교해요.'} 디스코드 · 구글로 로그인하면 자동으로 참여합니다.`} />
    {rk.on() ? <div className="card rk-inline"><RankingBoard rk={rk} def={def} /></div> : <div className="card"><p>랭킹 서버가 아직 연결되지 않았습니다</p></div>}</div>;
}

/** 온라인 대련 화면 맨 위 한 줄: 온라인 계정(디스코드 로그인을 켠 때만) 또는 대련 전적 */
export function AccountBox() {
  const { Cloud, Fantasy, Ranking } = useGame(), line = (cls: string, text: ReactNode, button: ReactNode) => <div className={'card cl-acct' + cls}><span>{text}</span>{button}</div>;
  if (Cloud.on() && Cloud.DISCORD) return Cloud.user() ? line('', <>온라인 계정 <b>{Cloud.name()}</b></>, <button className="btn-ghost sm" data-cl="out" onClick={() => Cloud.logout()}>로그아웃</button>)
    : line('', '온라인 계정으로 로그인하면 토큰 · 온라인 카드 · 이적시장을 쓸 수 있습니다 (준비 중)', <button className="btn-primary sm" data-cl="in" onClick={() => Cloud.login()}>디스코드로 로그인</button>);
  if (!Ranking.on()) return null;
  const d = (Ranking.fz() && Fantasy.F().duel) || { w: 0, l: 0 };
  return line(' rk-box', <>🏆 대련 전적 <b>{`${d.w}승 ${d.l}패`}</b>{Ranking.joined() ? ' · 랭킹 참여 중' : Cloud.member() ? '' : ' · 로그인하면 랭킹에 자동 등록'}</>, <button className="btn-ghost sm" data-rk-open="fz_duel" onClick={() => Ranking.open('fz_duel')}>랭킹 보기</button>);
}
