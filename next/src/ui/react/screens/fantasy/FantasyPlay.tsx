// 팩 열기 무대의 장면들. 언제 다음 장면으로 넘어가는지 · 소리 · 누르기는 game/fantasy/packs.ts Packs.play가 정한다
import { useLayoutEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useGame, type Game } from '../../game';
import { cx, RoleIcon, TeamLogo } from '../../common';
import { Card, LeagueLogo, PackArt } from './FantasyCard';

export type PackStep = 'idle' | 'shake' | 'monitor' | 'nation' | 'role' | 'team' | 'reveal' | 'rest';
export interface PackSceneProps { step: PackStep; pk: Game; cards: Game[]; best: Game; walk: boolean; pick: number; last: boolean }

const Arena = () => <div className="pk-arena"><i className="sl l" /><i className="sl r" /><div className="pk-crowd" /></div>;
/** 전광판: 뽑힌 카드 디자인을 따라간다 (시즌 무늬 · 등급 색 · 연도 · LIVE YY / ICON 칩) */
function Board({ best, children }: { best: Game; children: ReactNode }) {
  const yy = useGame().Packs.yy() % 100;
  return <><Arena /><div className="pk-board"><i className="pb-pat" /><span className="pb-wm">{best.icon ? 'ICON' : best.rs ? 27 : best.lc ? 22 : best.ap ? 26 : yy}</span><span className="pb-ed">{best.icon ? 'ICON' : best.staff ? <>STAFF <b>{yy}</b></> : best.rs ? <>RS <b>27</b></> : best.lc ? <>LC <b>22</b></> : best.ap ? <>AP <b>26</b></> : <>LIVE <b>{yy}</b></>}</span><div className="pk-step in">{children}</div></div></>;
}
export const Confetti = () => <div className="pk-conf">{Array.from({ length: 34 }, (_, i) => <i key={i} style={{ left: (i * 37) % 100 + '%', animationDelay: (i % 9) * .12 + 's', animationDuration: 2.2 + (i % 5) * .35 + 's', '--r': (i * 53) % 360 + 'deg' } as CSSProperties} />)}</div>;

/** 나머지 카드: 한 프레임에 다 그리지 않고 6장씩 나눠 붙인다 (느린 기기에서 결과 화면으로 넘어갈 때 끊기지 않게) */
function Rest({ pk, cards }: { pk: Game; cards: Game[] }) {
  const [shown, setShown] = useState(6);
  useLayoutEffect(() => { if (shown >= cards.length) return; const f = requestAnimationFrame(() => setShown(shown + 6)); return () => cancelAnimationFrame(f); }, [shown, cards.length]);
  return <div className="pk-rest"><h3>{`${useGame().Packs.title(pk)} — ${cards.length}장`}</h3><div className="pk-grid">{cards.slice(0, shown).map((c, i) => <Card key={i} c={c} className={`sm in d${i % 6}`} />)}</div></div>;
}

function Pick({ pk, cards, pick }: { pk: Game; cards: Game[]; pick: number }) {
  return <div className="pk-rest"><h3>{`${useGame().Packs.title(pk)} — ${pick < 0 ? '1장을 고르세요' : '선택 완료'}`}</h3>
    <div className="pk-grid pk-scout">{cards.map((c, i) => <div key={i} className={cx('pk-sc', pick === i ? 'on' : pick >= 0 && 'off')} data-pick={i}><Card c={c} className={'in d' + i} />{pick < 0 && <button>이 카드 선택</button>}</div>)}</div></div>;
}

function Scene({ step, pk, cards, best, walk, pick }: PackSceneProps) {
  const { G, Packs } = useGame(), flag = Packs.flagUrl(best.nation);
  switch (step) {
    case 'idle': return <><PackArt pk={pk} className="big idle" /><p className="pk-tap">팩을 눌러 여세요</p></>;
    case 'shake': return <><PackArt pk={pk} className="big shake" />{!walk && <div className="pk-whiteout" />}</>;
    case 'monitor': return <><div className="pk-mon"><div className="pk-mon-scr"><b>LM 27</b><small>LIVE</small></div><div className="pk-mon-stand" /></div><div className="pk-flash" /></>;
    case 'nation': return <><div className="pk-unflash" /><Board best={best}>{flag && <img className="pk-bflag" src={flag} alt="" />}<b>{G.nationName(best.nation)}</b></Board></>;
    case 'role': return <Board best={best}>{best.staff ? <><b className="pk-role">COACH</b><small>{best.head ? '헤드 코치' : '코칭스태프'}</small></> : <><RoleIcon role={best.role} /><b className="pk-role">{best.role}</b><small>{G.ROLE_KO[best.role]}</small></>}</Board>;
    case 'team': return <Board best={best}>{best.icon ? <><LeagueLogo league={best.league} className="board" /><small className="pk-ic">ICON</small></> : <><TeamLogo team={best.team} size="pk-logo" /><b>{best.team.short}</b><small>{best.league}</small></>}</Board>;
    case 'reveal': return walk ? <><div className="pk-burst" /><div className="pk-ring" /><Arena /><Confetti /><div className="pk-reveal"><Card c={best} className="big in" /></div></> : <><div className="pk-unflash" /><div className="pk-reveal"><Card c={best} className="big in" /></div></>;
    case 'rest': return pk.scout ? <Pick pk={pk} cards={cards} pick={pick} /> : <Rest pk={pk} cards={cards} />;
  }
}

/** key: 장면이 바뀔 때마다 새로 그려 등장 연출이 처음부터 돈다 */
export function PackStage(p: PackSceneProps) {
  return <><div key={p.step + p.pick} className="pk-scene"><Scene {...p} /></div><div className="pk-ctl">{!p.last && <button className="pk-skip">건너뛰기</button>}{!(p.pk.scout && p.pick < 0) && <button className="pk-close">{p.last ? '확인' : '닫기'}</button>}</div></>;
}
