// 로스터 > 컨디션·폼: 선수마다 컨디션 · 경기 오버롤 보정 · 피로도 · 최근 폼
import { useGame, type Game } from '../../game';
import { Face, Meter, Morale, Ovr, PageHead, RoleIcon, SubTag } from '../../common';

const plus = (v: number) => (v >= 0 ? '+' : '') + v.toFixed(1);

export function Condition({ player }: { player: Game }) {
  const t = player.team();
  return (
    <div className="cr-page">
      <PageHead title="컨디션·폼" sub={`${t.name} 선수단 상태. 최근 폼은 공식전 최근 5경기 평점(10점 만점). 경기 오버롤 = 오버롤 + 컨디션 · 사기 · 감독 관계 보정 (오버롤 옆 ▲▼).`} />
      <div className="cd-grid">{t.players.map((p: Game) => <Card key={p.id} p={p} player={player} />)}</div>
    </div>
  );
}

function Card({ p, player }: { p: Game; player: Game }) {
  const { Cond, Roster } = useGame(), st = Roster.status(p), x = player.load(p);
  const parts = Cond.parts(p), history: number[] = Cond.hist(p.id), max = Cond.amp(p);
  const form = (st.form.reduce((s: number, v: string) => s + +v, 0) / st.form.length).toFixed(1);
  return (
    <div className="card cd-card" data-id={p.id} onClick={() => player.open(p.id)}>
      <div className="cd-head"><Face p={p} /><div><Ovr p={p} /><b>{p.name}</b><RoleIcon role={p.role} label />{p.sub && <SubTag />}</div><span className="cd-mo"><small>사기</small><Morale value={st.morale} /></span></div>
      <Meter label="컨디션" value={st.condition} />
      <div className="cd-eff"><span>경기 오버롤</span><b className="num">{`${p.ovr} → ${Math.round(p.ovr + parts.total)}`}</b><small>{`컨디션 ${plus(parts.form)} · 사기 ${plus(parts.morale)} · 관계 ${plus(parts.rel)}`}</small></div>
      <div className="cd-form"><span>컨디션 흐름</span>
        {history.length > 1 ? <Line color="#7fb0ff" middle points={history.map((v, i) => `${(i / (history.length - 1) * 100).toFixed(1)},${(15 - v / max * 13).toFixed(1)}`)} />
          : <small className="cr-dim">경기를 치르면 쌓입니다</small>}
        <b className="num">{Cond.word(p)}</b></div>
      <Meter label="피로도" value={x.fatigue} low />
      <div className="cd-form"><span>최근 폼</span><Line color="var(--gold)" points={st.form.map((v: string, i: number) => `${i * 25},${30 - (+v - 3) * 4}`)} /><b className="num">{form}</b></div>
      <div className="cd-meta"><span>{'훈련 부하 '}<b>{x.load}</b></span><span>{'평균 수면 '}<b>{x.sleep + 'h'}</b></span><span>{'부상 '}<b>없음</b></span></div>
    </div>
  );
}

function Line({ points, color, middle }: { points: string[]; color: string; middle?: boolean }) {
  return <svg viewBox="0 0 100 30" preserveAspectRatio="none">{middle && <line x1="0" y1="15" x2="100" y2="15" stroke="#2a3550" />}<polyline fill="none" stroke={color} strokeWidth="2" points={points.join(' ')} /></svg>;
}
