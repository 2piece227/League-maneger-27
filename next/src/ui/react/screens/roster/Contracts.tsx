// 로스터 > 계약 현황: 요약 · 처리할 일 · 만료 타임라인 · 계약 표 · 유망주 보호 · 약속. 자료는 ui/pages/contracts.ts CView.data
import { useGame, useRedraw, type Game } from '../../game';
import { CardHead, cx, dots, Face, Ovr, RoleIcon, Seg } from '../../common';

export function Contracts({ view }: { view: Game }) {
  const { Contract, Neg, Player, Prospect } = useGame(), redraw = useRedraw(), d = view.data(), { t, k } = d, money = Player.money.bind(Player);
  const act = (kind: string, pid: string) => {
    if (kind === 'neg') return Neg.open(pid, 'renew');
    if (kind === 're') return Neg.open(pid, 'fa');
    const S = Contract.st().neg[pid], h = Player.find(pid);
    if (S && h && Neg.finish(h.p, h.t, S, S.mode)) redraw();
  };
  const sort = (key: string) => { if (view.sort === key) view.dir *= -1; else { view.sort = key; view.dir = 1; } redraw(); };
  const th = (key: string, label: string, cls?: string) => <th className={cx(cls, view.sort === key && 'on')} data-sort={key} onClick={() => sort(key)}>{label + (view.sort === key ? (view.dir > 0 ? ' ▾' : ' ▴') : '')}</th>;
  const max = Math.max(1, ...d.years.map((y: Game) => y.sum));
  return (
    <div className="cr-page cv">
      <div className="card cv-head">
        <div className="cv-title"><h2>{'계약 현황 '}<small>{t.name}</small></h2><span>계약은 계약서대로 — 핵심 플랜은 바이아웃이 없고, 로테이션 · 유망주 보호의 바이아웃은 재계약 전까지 그대로입니다.</span></div>
        <div className="cv-kpi">
          <div><small>1군 연봉 / 한도</small><b className={k.total > k.limit ? 'warn' : ''}>{money(Contract.r1(k.total))}</b><em>{`/ ${money(Math.round(k.limit))}`}</em><i><b style={{ width: Math.min(100, k.total / k.limit * 100) + '%' }} /></i></div>
          <div><small>60일 내 만료</small><b className={k.soon ? 'warn' : ''}>{k.soon}</b></div>
          <div><small>바이아웃 노출 주전</small><b className={k.exposed ? 'warn' : ''}>{k.exposed}</b></div>
          <div><small>유망주 보호</small><b>{k.protected}<em>/2</em></b></div>
          <div><small>사전 계약</small><b>{k.preIn}<em> 들어옴</em>{' · '}<span className={k.preOut ? 'warn' : ''}>{k.preOut}</span><em> 나감</em></b></div>
        </div>
      </div>
      <div className="cv-top">
        <div className="card cv-todo"><CardHead title="처리할 일" small={d.todo.length ? d.todo.length + '건' : '없음'} />
          {d.todo.length ? d.todo.slice(0, 10).map((x: Game, i: number) => (
            <div key={i} className={cx('cv-td', x.cls)}><Face p={x.p} /><div><b>{x.p.name}</b><span>{x.text}</span></div>
              {x.act && <button className="btn-primary btn-sm" {...{ ['data-' + x.act]: x.p.id }} onClick={() => act(x.act, x.p.id)}>{x.act === 'sign' ? '사인' : '재계약'}</button>}
              {x.act === 're' && <button className="btn-ghost btn-sm" data-ty={x.p.id} onClick={() => { view.thank(x.p.id); redraw(); }}>Thank you</button>}</div>))
            : <p className="cr-dim cv-none">지금 급한 계약 일은 없습니다.</p>}
        </div>
        <div className="card cv-time"><CardHead title="만료 타임라인" small="시즌별로 풀리는 연봉" />
          <div className="cv-bars">{d.years.map((y: Game) => <div key={y.year}><i style={{ height: Math.max(4, y.sum / max * 100) + '%' }} /><b>{money(Contract.r1(y.sum))}</b><small>{`${y.year} · ${y.count}명`}</small></div>)}</div>
        </div>
      </div>
      <div className="card cv-table">
        <CardHead title="계약"><Seg className="cv-f" data="f" items={[['all', '전체'], ['first', '1군'], ['cl', '2군'], ['staff', '코치']]} value={view.f} onPick={f => { view.f = f; redraw(); }} /></CardHead>
        <div className="rs-table-wrap"><table className="rs-table"><thead><tr>{th('name', '이름')}<th>위치</th><th>종류</th>{th('sal', '연봉', 'num')}{th('end', '만료')}<th className="num">바이아웃</th>{th('risk', '입장')}<th /></tr></thead>
          <tbody key={view.f}>{d.list.map((x: Game) => <Row key={x.p.id} x={x} level={view.lvl(x.p)} onRenew={() => act('neg', x.p.id)} />)}</tbody></table></div>
      </div>
      {(d.guarded.length > 0 || d.candidates.length > 0) && (
        <div className="card cv-prom"><CardHead title="유망주 보호" small={`${d.guarded.length}/${Prospect.MAX} · 만 20세 이하 · 예상 최고 OVR 85 이상 · 2군 · 아카데미 · 1군 후보. 재계약 때 '유망주 보호'를 고르면 고액 보호 바이아웃이 붙습니다 (요구 연봉 +10%)`} />
          {d.guarded.map((p: Game) => <div key={p.id} className="cv-pr"><Face p={p} /><b>{p.name}</b><span>{`${view.lvl(p)} · ${p.age}세 · 예상 최고 OVR ${Prospect.top(p)} · 보호 바이아웃 `}<b>{money(Contract.of(p, t).buyout!)}</b></span><small>보호 중 — 재계약 · 만료 · 이적 때까지</small></div>)}
          {d.candidates.map((p: Game) => <div key={p.id} className="cv-pr"><Face p={p} /><b>{p.name}</b><span>{`${view.lvl(p)} · ${p.age}세 · 예상 최고 OVR ${Prospect.top(p)}`}</span><button className="btn-primary btn-sm" data-prot={p.id} disabled={d.guarded.length >= Prospect.MAX} onClick={() => { Neg._preProt = p.id; act('neg', p.id); }}>보호 계약</button></div>)}
        </div>)}
      <div className="card cv-prom"><CardHead title="지켜야 할 약속" small="계약 때 한 약속 · 비전 제시" />
        {d.promises.length ? d.promises.map((x: Game, i: number) => { const h = Player.find(x.pid); return (
          <div key={i} className={cx('cv-pr', x.strikes && 'warn')}>{h && <Face p={h.p} />}<b>{h ? h.p.name : x.pid}</b><span>{x.text}</span><small>{x.until + (x.strikes ? ` · 경고 ${x.strikes}회` : '')}</small></div>); })
          : <p className="cr-dim cv-none">지금 지켜야 할 약속이 없습니다.</p>}
      </div>
    </div>
  );
}

function Row({ x, level, onRenew }: { x: Game; level: string; onRenew: () => void }) {
  const { Bonus, Contract, Persona, Player } = useGame(), money = Player.money.bind(Player), { p, c, d: days, st } = x, coach = p.role === 'COACH', bonus: string[] = c.bonus || [];
  const [kind, kindCls] = coach ? ['코치', ''] : x.prot ? ['유망주 보호', 'prot'] : c.core ? ['핵심 플랜', 'core'] : ['로테이션', 'rot'];
  return (
    <tr className={'r' + x.risk} data-id={p.id} onClick={e => { if (!(e.target as Element).closest('button')) Player.open(p.id); }}>
      <td><div className="cv-p"><Face p={p} /><Ovr p={p} /><b>{p.name}</b>{!coach && <RoleIcon role={p.role} />}</div></td>
      <td>{level}</td><td><span className={cx('cv-k', kindCls)}>{kind}</span></td><td className="num">{money(x.sal)}</td>
      <td><div className="cv-end"><span>{c.end ? dots(c.end) : '-'}{c.option && <>{' '}<small>{`+1 ${Contract.OPT[c.option]}`}</small></>}{bonus.length > 0 && <>{' '}<small title={bonus.map(b => `${Contract.BONUS[b]} ${money(Bonus.amount(c.salary, b))}`).join(' · ')}>{`보너스 ${bonus.length}`}</small></>}</span>
        <i><b className={days != null && days <= 60 ? 'warn' : ''} style={{ width: (days == null ? 0 : Math.max(2, Math.min(100, days / 1095 * 100))) + '%' }} /></i></div></td>
      <td className="num">{coach || c.core ? <small className="cr-dim">없음</small> : c.buyout ? money(c.buyout) : '-'}</td>
      <td>{x.pre ? <span className="cv-st b">사전 계약 · 떠남</span> : st && <><span className={cx('cv-st', st.cls)} title={Persona.stanceText(st)}>{st.label}</span><small>{st.why.slice(0, 2).join(' · ')}</small></>}</td>
      <td><button className="btn-ghost btn-sm" data-neg={p.id} disabled={!!x.pre} onClick={onRenew}>재계약</button></td>
    </tr>
  );
}
