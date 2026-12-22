// 카드 프로필 (판타지 카드를 누르면 뜨는 큰 카드): 선수 · ICON · RS · 코치. 계산은 game/fantasy/packs.ts Packs.profile
import { useState, type ReactNode } from 'react';
import { useGame, type Game } from '../../game';
import { ChampIcon, Coins, cx } from '../../common';
import { Card } from './FantasyCard';

/** 프로필 아래 할 일 단추. key가 없으면 글자만 (예: 주전) */
export interface CardAct { key?: string; label: string; primary?: boolean }

function Attr({ label, value, base, max }: { label: string; value: number; base: number; max: number }) {
  const b0 = Math.min(value, base), up = Math.round(value) - Math.round(b0), w = (x: number) => Math.min(100, x / max * 100);   // 강화 · 진화 전 기본값 + 오른 만큼 초록
  return <div className="ip-attr"><span>{label}</span><i><b style={{ width: w(b0) + '%' }} />{up > 0 && <b className="ip-up" style={{ left: w(b0) + '%', width: Math.max(0, w(value) - w(b0)) + '%' }} />}</i><em>{Math.round(b0)}{up > 0 && <u className="ip-plus">{'+' + up}</u>}</em></div>;
}
const Trait = ({ icon, name, desc }: { icon: string; name: string; desc: string }) => <div className="ip-tr"><span>{icon}</span><div><b>{name}</b><p>{desc}</p></div></div>;
const BigFlag = ({ nation }: { nation: string }) => { const f = useGame().Packs.flagUrl(nation, 80); return f && <img key={f} src={f} alt="" />; };

function Foot({ acts, onAct, onClose }: { acts?: CardAct[]; onAct: (key: string) => void; onClose: () => void }) {
  return <div className="ip-foot"><button className="ip-close" onClick={onClose}>닫기</button>{acts && <div className="ip-acts">{acts.map((a, i) => a.key ? <button key={i} data-ipa={a.key} className={a.primary ? 'pri' : ''} onClick={() => onAct(a.key!)}><Coins text={a.label} /></button> : <em key={i}>{a.label}</em>)}</div>}<span>LM 27 · 판타지 카드</span></div>;
}
function Head({ badge, league, x, sub, small }: { badge: string; league: string; x: Game; sub: string; small: string }) {
  return <div className="ip-head"><div><span className="ip-icon">{badge}</span><span className="ip-lg">{league}</span>
    <h2>{x.name}</h2><p><BigFlag nation={x.nation} />{`${useGame().G.nationName(x.nation)} · ${sub}`}</p></div>
    <div className="ip-ovr"><b>{x.ovr}</b><small>{small}</small></div></div>;
}

export interface ProfileData { x: Game; card: Game; attrs: Game; base: Game; max: number; yy: number; traits: Game[]; pool: Game[]; acts?: CardAct[] }
export function CardProfile({ data: { x, card, attrs, base, max, yy, traits, pool, acts }, onAct, onClose }: { data: ProfileData; onAct: (key: string) => void; onClose: () => void }) {
  const { Attributes, Champions, G, Packs } = useGame(), [flip, setFlip] = useState(false);
  const icon = !!x.icon, rs = !!x.rs, badge = icon ? 'ICON' : rs ? 'RS 27' : `LIVE ${yy}`, skip: string[] = Attributes.SKIP[x.role] || [], groups = Attributes.groups;
  const group = (g: string, label: string, keys: Record<string, string>) => <div className="ip-grp"><h4>{label}</h4>{Object.entries(keys).filter(([k]) => !skip.includes(k)).map(([k, l]) => <Attr key={k} label={l} value={attrs[g][k]} base={(base[g] || {})[k] ?? attrs[g][k]} max={max} />)}</div>;
  return (
    <div className="ip-box">
      <div className="ip-left"><div className={cx('ip-flip', flip && 'flip')} title="카드를 눌러 뒤집기" onClick={() => setFlip(!flip)}><div className="ip-in">
        <div className="ip-front"><Card c={card} className="big2 in" /></div>
        <div className="ip-back"><div className="ip-bk" data-yy={icon ? undefined : yy}><span className="ip-icon">{badge}</span><h3>{x.name}</h3><small>{`${icon ? `${x.league} 레전드` : (x.team || {}).name || x.league || ''} · ${G.ROLE_KO[x.role]}`}</small>
          <p className="ip-desc">{icon ? 'ICON — 각 리그를 빛낸 레전드들. 한 시즌이 아니라 커리어 전체를 기리는 카드입니다.' : rs ? 'RS 27 — 라이징 스타 27. 2027 시즌 떠오르는 신인을 기리는 카드로, 실제보다 높은 특별 OVR이 고정됩니다.' : `LIVE ${yy} — 20${yy} 시즌 능력치를 담은 카드입니다. 판타지 카드는 뽑은 날 능력치 그대로 고정됩니다.`}</p>
          <p className="ip-bio">{icon ? x.bio || '약력 준비 중' : `${G.nationName(x.nation)} · ${x.league || ''} · OVR ${x.ovr} · ${Packs.TIER_KO[Packs.tierOf(x.ovr)]}`}</p>
          <div className="ip-sfx"><b>카드 시즌 효과</b>{(icon ? Packs.SEASON_FX.icon : rs ? Packs.SEASON_FX.rs : Packs.SEASON_FX.live).map((t: string) => <span key={t}>{t}</span>)}</div></div></div>
      </div></div><p className="ip-tag">카드를 눌러 뒤집기</p></div>
      <div className="ip-right">
        <Head badge={badge} league={icon ? `${x.league} 레전드` : `${(x.team || {}).short || ''} · ${x.league || ''}`} x={x} sub={G.ROLE_KO[x.role]!} small={x.lv ? `${x.lv}강` : 'OVR'} />
        <div className="ip-attrs">{['physical', 'macro', 'mental'].map(g => <Group key={g}>{group(g, groups[g].label, groups[g].keys)}</Group>)}{group('role', '포지션 특화', Attributes.role[x.role])}</div>
        <h4 className="ip-h">특성</h4>
        <div className="ip-traits">{traits.map((t, i) => <Trait key={i} icon={t.icon || '★'} name={t.name} desc={t.desc} />)}{x.trait && <Trait icon={x.trait.icon || '✦'} name={x.trait.name} desc={x.trait.desc || ''} />}</div>
        {pool.length > 0 && <><h4 className="ip-h">대표 챔피언</h4><div className="ip-champs">{pool.map((e, i) => <div key={i}><ChampIcon id={e.c} /><small>{(Champions.byId[e.c] || {}).name || e.c}</small></div>)}</div></>}
      </div>
      <Foot acts={acts} onAct={onAct} onClose={onClose} />
    </div>
  );
}
const Group = ({ children }: { children: ReactNode }) => <>{children}</>;

export function StaffProfile({ x, yy, traits, acts, onAct, onClose }: { x: Game; yy: number; traits: [string, string][]; acts?: CardAct[]; onAct: (key: string) => void; onClose: () => void }) {
  const { Packs } = useGame(), st = x.st || {};
  return (
    <div className="ip-box"><div className="ip-left"><div className="ip-front"><Card c={x} className="big2 in" /></div></div>
      <div className="ip-right"><Head badge={`STAFF ${yy}`} league={`${(x.team || {}).short || ''} · ${x.league || ''}`} x={x} sub={x.head ? '헤드 코치' : '코치'} small="OVR" />
        <div className="ip-attrs"><div className="ip-grp"><h4>코칭 능력치</h4>{Object.entries<string>(Packs.FIELD).map(([k, l]) => <div key={k} className="ip-attr"><span>{l}</span><i><b style={{ width: Math.min(100, (st[k] || 0) / 20 * 100) + '%' }} /></i><em>{st[k] ?? '-'}</em></div>)}</div></div>
        <h4 className="ip-h">특성</h4><div className="ip-traits">{traits.length ? traits.map(t => <Trait key={t[0]} icon="✦" name={t[0]} desc={t[1] || ''} />) : <p className="pk-note">특성 없음</p>}</div></div>
      <Foot acts={acts} onAct={onAct} onClose={onClose} /></div>
  );
}
