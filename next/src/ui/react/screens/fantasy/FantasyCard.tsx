// 판타지 카드 · 팩 그림: 상점 · 내 카드 · 팩 열기 · 강화 · 온라인 대전이 같이 쓴다. 계산(등급 · 확률 · 카드 풀)은 game/fantasy/packs.ts Packs
import { Fragment, useState, type CSSProperties, type ReactNode } from 'react';
import { useGame, type Game } from '../../game';
import { cx, RoleIcon, TeamLogo } from '../../common';

const LazyImg = ({ src, className, pf }: { src: string; className?: string; pf?: string }) => <img key={src} className={className} data-src={src} alt="" decoding={pf ? 'async' : undefined} data-pf={pf} />;   // 화면 가까이 오면 받는다 (fantasy.ts 「카드 사진 미리 받기」)
const CardFlag = ({ nation }: { nation: string }) => { const f = useGame().Packs.flagUrl(nation, 80); return f && <LazyImg className="pk-flag" src={f} />; };
const Initial = ({ name }: { name: string }) => <i data-n={name.slice(0, 1)}>{name.slice(0, 1)}</i>;

/** 리그 로고 (LCK · LPL · LEC · LCS), 그 밖은 글자 */
export function LeagueLogo({ league, className }: { league: string; className?: string }) {
  const lg = (league || '').toLowerCase();
  return useGame().Packs.LGS.includes(league) ? <img key={lg} className={cx('lg-logo', 'lg-' + lg, className)} src={`assets/leagues/${lg}.png`} alt={league} title={league} /> : <b>{league || ''}</b>;
}
const LeagueMark = ({ league }: { league: string }) => useGame().Packs.LGS.includes(league) ? <LeagueLogo league={league} className="sm pk-lgi" /> : <span className="pk-lg">{league || ''}</span>;

/** 선수 · ICON · RS · 코치 · 재료 카드 */
export function Card({ c, className }: { c: Game; className?: string }) {
  const { Packs } = useGame();
  if (c.staff) return <StaffCard c={c} className={className} />;
  if (c.mat) return <MatCard c={c} className={className} />;
  if (c.ap || c.lc) return <SeasonCard c={c} className={className} />;
  const tier = Packs.tierOf(c.ovr), full = c.icon && c.photo, yy = Packs.yy();   // ICON 사진은 카드 전체 배경으로
  const look = c.icon ? 't-icon' : c.rs ? cx('t-rs rs-sv live sz3', c.ovr >= 94 && 'rs-top') : `t-${tier} live sz${yy % 4}`;
  return (
    <div className={cx('pk-card', look, className, full && 'art', full && c.photoFit === 'head' && 'head')} data-icon={c.icon ? c.id : undefined} data-live={c.icon ? undefined : c.id} style={full ? { '--art': `url('${new URL(c.photo, location.href).href}')` } as CSSProperties : undefined}>
      {!c.icon && <span className="pk-wm">{c.rs ? 27 : yy % 100}</span>}
      {full && <i className="pk-photo" />}{c.rs && c.ovr >= 94 && <i className="rs-fx"><s /><b /></i>}
      <div className="pk-ovr" title={c.tmp ? 'OVR 미정 (임시)' : undefined}><b>{c.ovr}{c.tmp && <sup>*</sup>}</b><span className="pk-pos">{c.role}</span>{c.lv > 0 && <em className={`pk-lv l${c.lv >= 8 ? 3 : c.lv >= 5 ? 2 : 1}`}>{c.lv}</em>}</div>
      <div key={c.photo} className="pk-art">{full ? null : c.photo ? <LazyImg src={c.photo} pf={c.name.slice(0, 1)} /> : <Initial name={c.name} />}</div>
      <div className="pk-name">{c.season && !c.rs && <small className="pk-yy">{c.season}</small>}{c.name}</div>
      {!c.icon && c.trait && c.trait.name && <div className="pk-trait" title={c.trait.desc || ''}>{'✦ ' + c.trait.name}</div>}
      <div className="pk-meta"><CardFlag nation={c.nation} />{c.icon ? <><LeagueLogo league={c.league} className="sm" /><span className="pk-ictag">ICON</span></> : <><TeamLogo team={c.team} size="xs" /><LeagueMark league={c.league} /></>}</div>
    </div>
  );
}

/** AP26 · LC22: 전용 틀 그림 위에 (js/ap26.js · js/lc22.js의 card()와 같은 모양 · css/ap26.css · lc22.css) */
function SeasonCard({ c, className }: { c: Game; className?: string }) {
  const lc = !!c.lc, t = c.team || {};
  return (
    <div className={cx('pk-card', lc ? 't-lc' : `t-ap ap${c.ap}`, className)} data-live={c.id}>
      <div key={c.photo} className="pk-art">{c.photo ? <LazyImg src={c.photo} pf={c.name.slice(0, 1)} /> : <Initial name={c.name} />}</div><i className={lc ? 'lc-shade' : 'ap-shade'} />
      {c.sig && <img className="ap-sign" src={c.sig} alt="" />}
      <div className="pk-ovr"><b>{c.ovr}</b><span className="pk-pos">{c.role}</span>{c.lv > 0 && <em className={`pk-lv l${c.lv >= 8 ? 3 : c.lv >= 5 ? 2 : 1}`}>{c.lv}</em>}</div>
      <div className="pk-name">{c.name}</div>
      <div className="pk-meta"><CardFlag nation={c.nation} />{t.logo ? <TeamLogo team={t} size="xs" /> : <b>{t.short || ''}</b>}<LeagueMark league={c.league} /></div>
    </div>
  );
}

/** 재료 카드: OVR 대신 등급 보석 · '강화 재료' 띠 — 한눈에 선수 카드와 다르게 */
function MatCard({ c, className }: { c: Game; className?: string }) {
  const [name] = useGame().Packs.MAT[c.mat] || ['재료'];
  return (
    <div className={cx('pk-card pk-mat', 'm-' + c.mat, className)} data-mat={c.id} title={`강화 재료 · ${name} (게이지 기준 OVR ${c.ovr})`}>
      <div className="pm-gem"><i /><b>{name}</b></div><span className="pm-pos">{c.role}</span>
      <div className="pm-mono">{c.name.slice(0, 1).toUpperCase()}</div>
      <div className="pk-name">{c.name}</div>
      <div className="pk-meta"><CardFlag nation={c.nation} /><LeagueMark league={c.league} /></div>
      <div className="pm-band">강화 재료</div>
    </div>
  );
}

function StaffCard({ c, className }: { c: Game; className?: string }) {
  const { Packs } = useGame(), yy = Packs.yy();
  return (
    <div className={cx('pk-card', 't-' + Packs.tierOf(c.ovr), 'live staff', 'sz' + yy % 4, className)} data-staff={c.id}><span className="pk-wm">{yy % 100}</span>
      <div className="pk-ovr"><b>{c.ovr}</b><span className="pk-pos">{c.head ? 'HEAD' : 'COACH'}</span></div>
      <div key={c.photo} className="pk-art">{c.photo ? <img ref={im => { if (im) im.onerror = () => im.remove(); }} data-src={c.photo} alt="" /> : <Initial name={c.name} />}</div>
      <div className="pk-name">{c.name}</div>
      <div className="pk-cst">{Object.entries<string>(Packs.FIELD).map(([k, v]) => <span key={k}><small>{v}</small><b>{Number.isInteger(+c.st[k]) ? c.st[k] : (+c.st[k]).toFixed(1)}</b></span>)}</div>
      {c.traits.length > 0 && <div className="pk-trait">{'✦ ' + c.traits[0] + (c.traits.length > 1 ? ` +${c.traits.length - 1}` : '')}</div>}
      <div className="pk-meta"><CardFlag nation={c.nation} /><TeamLogo team={c.team} size="xs" /><LeagueMark league={c.league} /></div>
    </div>
  );
}

// ---------- 팩 ----------
const PACK_MARK: Record<string, string> = { rookie: 'ROOKIE', pro: 'PRO', plus: 'PRO+', highlight: 'HL', mega: 'MEGA', pickup: 'PICK|UP', 'adm-top50': 'TOP|50', 'adm-top100': 'TOP|100', 'adm-top200': 'TOP|200', 'adm-top1000': 'TOP|1000', 'adm-ap26': 'AP|26', 'ap26-vote': 'AP|26', 'elite-pick': 'ELITE|PICK', rs27: 'RS|27', 'rs27-85': 'RS|85+', 'rs27-pick': 'RS|PICK', 'rs-up': 'RS|UP', star: 'STAR', super: 'SUPER|STAR', elite: 'ELITE', xmas26: 'X|MAS', lc22: 'LC|22', 'ap26-mix': 'AP|26', top1000: 'TOP|1000' };
const PACK_TAG: Record<string, string> = { start: 'STARTER', shop: 'SEASON 27', prem: 'PREMIUM', pickup: 'PICK UP', time: 'LIMITED', special: 'REWARD', staff: 'COACHING STAFF', admin: 'ADMIN TEST', gift: 'ALL-PRO 26', event: 'RISING STAR 27', evshop: 'RISING STAR 27' };
const lines = (s: string): ReactNode => s.split('|').map((x, i) => <Fragment key={i}>{i > 0 && <br />}{x}</Fragment>);

export function PackArt({ pk, className }: { pk: Game; className?: string }) {
  const { Packs } = useGame();
  const mark = pk.logo ? <img key={pk.logo} className="pk-trophy" src={`assets/img/trophy/${pk.logo}.png`} alt="" />
    : pk.staff ? <b>{pk.field ? Packs.FIELD[pk.field] : pk.id === 'staff-prem' ? lines('STAFF|PRE') : 'STAFF'}</b>
    : pk.iconOnly ? (pk.league ? <LeagueLogo league={pk.league} /> : <b>ICON</b>)
    : pk.role ? <RoleIcon role={pk.role} /> : pk.league ? <LeagueLogo league={pk.league} /> : <b>{lines(PACK_MARK[pk.id] || 'LM')}</b>;
  return (
    <div className={cx('pk-box', Packs.skin(pk), className)}><span className="pk-tag">{PACK_TAG[pk.g] || ''}</span><span className="pk-n">{pk.n + '장'}</span><div className="pk-em">{mark}</div>
      <div className="pk-bn">{(pk.role || pk.g === 'start' ? Packs.RK[pk.role] + ' ' : '') + (pk.league && !pk.iconOnly ? pk.league + ' ' : '') + pk.name}{pk.desc && <small>{pk.desc}</small>}</div></div>
  );
}

/** 등급별 확률 줄 */
export function TierOdds({ pk }: { pk: Game }) {
  const { Packs } = useGame();
  return <div className="pk-odds">{Packs.tierP(pk).map(([t, p]: [string, number]) => <span key={t} className={'t-' + t}>{`${Packs.TIER_KO[t]} ${Packs.pct(p)}`}</span>)}</div>;
}

/** 확률표 창 (화면을 덮는 상자 .pk-ov 안). 패키지는 안에 든 팩마다 */
export function OddsSheet(p: { pk: Game; onPick: (v: string) => void; onClose: () => void }) {
  const { Packs } = useGame(), [i, setI] = useState(0), L: string[] | undefined = p.pk.bundle;
  return L ? <Odds {...p} pk={Packs.mk(L[i])} tabs2={L.map((id, j) => <button key={id} className={i === j ? 'on' : ''} onClick={() => setI(j)}>{Packs.mk(id).name}</button>)} /> : <Odds {...p} />;
}
function Odds({ pk, onPick, onClose, tabs2 }: { pk: Game; onPick: (v: string) => void; onClose: () => void; tabs2?: ReactNode }) {
  const { G, Packs } = useGame(), up: string[] = pk.pickup ? Packs.ups() : Packs.pickups();
  const list: { c: Game; p: number }[] = Packs.odds(pk), best = list.reduce((m, o) => o.c.ovr > m.c.ovr ? o : m, list[0]!);
  const tabs: string[] | null = pk.choose ? (pk.choose === 'role' ? Object.keys(Packs.RK) : pk.choose === 'field' ? Object.keys(Packs.FIELD) : Packs.LGS) : null;
  const seasons: Record<string, [string, number]> = {}; list.forEach(({ c, p }) => { const [n, k] = Packs.seaOf(c); (seasons[n] ||= [k, 0])[1] += p; });
  return (
    <div className="pk-ovb"><div className="pk-ovh"><div><h3>{(pk.g === 'start' ? Packs.RK[pk.role] + ' ' : '') + pk.name + ' '}<small>{`확률 · 1장당${pk.sure ? ' · 확정 칸 제외' : ''}`}</small></h3>
      <p>{(pk.mat ? `재료 카드 ${Packs.MAT_P.length}명 × 등급 — 등급이 강화 게이지 기준값입니다 (${Object.values<Game>(Packs.MAT).map(([k, v]) => k + ' ' + v).join(' · ')})` : `후보 ${list.length}명 전부 나올 수 있습니다.`) + (!pk.mat && best ? ` 최고 OVR ${best.c.name} (${best.c.ovr}) ${Packs.pct(best.p)}` : '')}</p></div><button className="pk-ovx" onClick={onClose}>닫기</button></div>
      {tabs2 && <div className="pk-ovr-tabs">{tabs2}</div>}
      {tabs && <div className="pk-ovr-tabs">{tabs.map(r => <button key={r} data-r={r} className={r === pk.role || r === pk.league || r === pk.field ? 'on' : ''} onClick={() => onPick(r)}>{Packs.RK[r] || Packs.FIELD[r] || r}</button>)}</div>}
      <TierOdds pk={pk} />
      <div className="pk-odds pk-seas">{Object.entries(seasons).map(([n, [k, p]]) => <span key={n}><q className={'pk-sea ' + k}>{n}</q>{' ' + Packs.pct(p)}</span>)}</div>
      <div className="pk-ovl">{list.map(({ c, p }, i) => { const [season, sk] = Packs.seaOf(c), isUp = up.includes(c.id); return (
        <div key={i} className={cx('pk-orow', 't-' + (c.mat ? 'm-' + c.mat : c.icon ? 'icon' : Packs.tierOf(c.ovr)), isUp && !tabs2 && 'up')}><b>{c.mat ? Packs.MAT[c.mat][0] : c.ovr}</b><span>{c.staff ? (c.head ? '헤드' : '코치') + (pk.field ? ' · ' + c.st[pk.field] : '') : G.ROLE_KO[c.role]}</span><em>{c.name + (isUp ? ' ' : '')}{isUp && <u>PICK UP</u>}</em><q className={'pk-sea ' + sk}>{season}</q><small>{c.mat ? c.league : c.icon ? 'ICON · ' + c.league : c.team.short}</small><i>{Packs.pct(p)}</i></div>); })}</div></div>
  );
}

/** 경기 전 라인별 카드 비교 (내 팀 · 예상 승률 · 상대). 계산은 game/fantasy/ai.ts FzAI */
export function CardVersus({ my, opp }: { my: Game; opp: Game }) {
  const { FzAI, G } = useGame(), { L, R, ma, oa, pct } = FzAI.versus(my, opp);
  const side = (p: Game, t: Game) => <div className="vs-c">{p ? <Card c={FzAI.cardOf(p, t)} className="xs" /> : <div className="vs-empty">공석</div>}</div>;
  const top = (t: Game, avg: number) => <div><TeamLogo team={t} size="md" /><b>{t.short || t.name}</b><small>{'평균 ' + avg.toFixed(1)}</small></div>;
  return <div className="vs">
    <div className="vs-top">{top(my, ma)}<div className="vs-odds"><small>예상 승률</small><b>{pct + '%'}</b><i><u style={{ width: pct + '%' }} /></i></div>{top(opp, oa)}</div>
    {G.ROLES.map((r: string, i: number) => { const a = L[i], b = R[i], d = (a ? a.ovr : 0) - (b ? b.ovr : 0); return <div key={r} className="vs-row">{side(a, my)}<div className="vs-mid"><span className="vs-role"><RoleIcon role={r} /></span><b className={d > 0 ? 'up' : d < 0 ? 'dn' : ''}>{(d > 0 ? '+' : '') + d}</b></div>{side(b, opp)}</div>; })}
    <p className="vs-note">상대 카드의 <b>+숫자</b>는 강화 단계입니다. 내 팀이 강해질수록 상대도 매주 강화합니다 (리그 난이도: LCK 최상 · LPL 상 · LEC 중 · LCS 하).</p></div>;
}
