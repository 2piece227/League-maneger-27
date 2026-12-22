// 로스터 > 1군: 표(일반 · 능력치 · 계약) + 고른 선수 요약. 자료 · 정렬 값은 game/core.ts Roster
import { useGame, useRedraw, type Game } from '../../game';
import { AwayTag, cx, dots, Face, HeadStats, Morale, Nation, OldHtml, Ovr, PlayerCell, RoleIcon, Seg, SubTag, TeamLogo, useScrollTo } from '../../common';
import { FantasyBench } from '../fantasy/FantasyClub';

export function Roster({ roster }: { roster: Game }) {
  const { Fantasy, G } = useGame(), redraw = useRedraw(), [side, goSide] = useScrollTo();
  const t = roster.team(), S = roster.summary(t), fz = S.fantasy, cols: [string, string, string?][] = roster.COLS[roster.view];
  const set = (x: Game) => { Object.assign(roster, x); redraw(); };
  const select = (id: string) => { const next = roster.selId === id ? null : id; if (next) goSide(); set({ selId: next }); };
  const picked = t.players.find((p: Game) => p.id === roster.selId);
  return (
    <div className={cx('roster-page', picked && 'has-sel')}>
      <div className="rs-main">
        <div className="rs-head panel">
          <TeamLogo team={t} size="lg" />
          <div className="rs-title"><h2>{t.name + ' '}<small>1군</small></h2><span>{`${t.league} · ${G.country(t)}`}</span></div>
          <HeadStats num items={[['선수', S.count], ['평균 나이', S.age], ['평균 OVR', S.ovr], S.imports ? ['비거주 선발', `${S.imports[0]} / ${S.imports[1]}`, S.imports[0] > S.imports[1] && 'warn'] : ['외국인', S.foreign],
            fz ? ['카드', Fantasy.F().cards.length] : ['FA 예정 (60일 내)', S.expiring, S.expiring > 0 && 'warn']]} />
        </div>

        <div className="rs-bar">
          <Seg data="view" items={[['general', '일반'], ['attrs', '능력치'], ...(fz ? [] : [['contract', '계약']] as [string, string][])]} value={roster.view} onPick={view => set({ view })} />
          {fz ? <div className="chips"><span className="chip on">주전 5</span></div>
            : <div className="chips">{[['all', `전체 ${S.count}`], ['starters', `주전 ${S.starters}`], ['subs', `후보 ${S.subs}`]].map(([k, l]) => <button key={k} className={cx('chip', roster.filter === k && 'on')} data-filter={k} onClick={() => set({ filter: k })}>{l}</button>)}</div>}
        </div>

        <div className="panel rs-table-wrap">
          <table className={'rs-table view-' + roster.view}>
            <thead><tr>{cols.map(([k, label, cls]) => <th key={k} data-sort={k} className={cx('c-' + k, cls, k !== 'act' && 'sortable', roster.sort.key === k && (roster.sort.dir > 0 ? 'asc' : 'desc'))}
              onClick={k === 'act' ? undefined : () => set({ sort: { key: k, dir: roster.sort.key === k ? -roster.sort.dir : 1 } })}>{label}</th>)}</tr></thead>
            <tbody key={roster.filter}>{roster.rows(t).map((p: Game) => (
              <tr key={p.id} data-id={p.id} className={cx(p.sub && 'sub', p.id === roster.selId && 'sel')} onClick={() => select(p.id)}>
                {cols.map(([k, , cls]) => <td key={k} className={cx('c-' + k, cls)}><Cell p={p} k={k} roster={roster} /></td>)}
              </tr>))}</tbody>
          </table>
        </div>

        {fz && <FantasyBench />}
        {!fz && (t.staff || []).length > 0 && (
          <div className="panel rs-staff">
            <div className="panel-title">코칭스태프</div>
            <div className="staff-grid">{t.staff.map((s: Game) => (
              <div key={s.id} className="staff-card"><Face p={s} className="pl-ph md" /><div><b>{s.name}</b><small>{s.nativeName || s.realName || ''}</small><Nation nation={s.nation} /></div></div>))}</div>
          </div>)}
      </div>
      <aside className="rs-side" id="rs-side" ref={side}>{picked ? <Summary p={picked} team={t} roster={roster} onClose={() => set({ selId: null })} /> : <NoOne />}</aside>
    </div>
  );
}

function Cell({ p, k, roster }: { p: Game; k: string; roster: Game }) {
  const s = roster.status(p);
  switch (k) {
    case 'pos': return <RoleIcon role={p.role} label />;
    case 'name': return <PlayerCell p={p} tag={<AwayTag p={p} />}>{p.sub && <SubTag />}</PlayerCell>;
    case 'nation': return <><Nation nation={p.nation} />{roster.isImport(p) && <small className="cr-dim" title="비거주 선수(용병): 선발 2명까지">{" 비거주"}</small>}</>;
    case 'age': return p.age ?? '-';
    case 'ovr': return <b className="ovr-v">{p.ovr}</b>;
    case 'condition': return <span className="cond"><span className="cond-bar"><i style={{ width: s.condition + '%' }} className={s.condition < 85 ? 'warn' : ''} /></span><span className="num">{s.condition + '%'}</span></span>;
    case 'form': return <span className="form-pts">{s.form.map((f: string, i: number) => <i key={i} className={roster.formCls(f).replace('mid', 'md')} title={`평점 ${f} / 10`}>{f}</i>)}</span>;
    case 'morale': return <Morale value={s.morale} icon />;
    case 'contractEnd': return p.contractEnd ? <span className="num">{dots(p.contractEnd)}</span> : '-';
    case 'left': return <TimeLeft p={p} roster={roster} />;
    case 'act': return <RenewButton p={p} className="btn-ghost btn-xs">재계약</RenewButton>;
    default: return <AttrValue v={roster.groupAvg(p, k)} />;
  }
}

function TimeLeft({ p, roster }: { p: Game; roster: Game }) {
  const m = roster.months(p), d = roster.days(p);
  if (m == null) return <span className="ct none">정보 없음</span>;
  if (d < 0) return <span className="ct exp">만료 (FA)</span>;
  if (d <= 60) return <span className="ct exp">{`D-${d} · FA 예정`}</span>;
  return <span className={cx('ct', m <= 12 && 'soon')}>{(m >= 12 ? Math.floor(m / 12) + '년 ' : '') + (m % 12 ? (m % 12) + '개월' : '')}</span>;
}

/** 능력치 숫자 (1~20, 높을수록 진한 색) */
export function AttrValue({ v }: { v: number | null }) {
  if (v == null) return <span className="attr-v">-</span>;
  return <span className={cx('attr-v', v >= 16 ? 'a4' : v >= 11 ? 'a3' : v >= 6 ? 'a2' : 'a1')}>{Number.isInteger(+v) ? v : (+v).toFixed(1)}</span>;
}

function RenewButton({ p, className, children }: { p: Game; className: string; children: string }) {
  const { GameStubs } = useGame();
  return <button className={className} data-renew={p.id} onClick={e => { e.stopPropagation(); GameStubs.openContractTalks(p.id); }}>{children}</button>;
}

function NoOne() {
  return <div className="rs-side-empty"><OldHtml html={useGame().Icons.role.player} /><p>선수를 선택하면<br />요약 정보가 여기에 표시됩니다.</p></div>;
}

function Summary({ p, team, roster, onClose }: { p: Game; team: Game; roster: Game; onClose: () => void }) {
  const { Attributes, GameStubs } = useGame(), s = roster.status(p), a = p.attributes || {}, groups = Attributes.groups;
  const [mood, moodCls] = roster.MORALE[s.morale];
  const block = (label: string, values: Game, names: Game) => <div className="attr-grp"><h4>{label}</h4>{Object.entries(values || {}).map(([k, v]) => <div key={k} className="attr-row"><span>{names[k] || k}</span><AttrValue v={v as number} /></div>)}</div>;
  return (
    <div className="rs-card" style={{ '--c': team.color } as React.CSSProperties}>
      <button className="icon-btn rs-x" id="rs-close" title="닫기" onClick={onClose}>✕</button>
      <div className="rs-hero">
        <Face p={p} className="rs-photo" />
        <div className="rs-id">
          <div className="rs-pos"><RoleIcon role={p.role} label />{p.sub && <SubTag />}</div>
          <h3><Ovr p={p} size="xl" />{p.name}</h3>
          <small>{`${p.nativeName || ''} ${p.realName ? '· ' + p.realName : ''}`}</small>{' '}
          <Nation nation={p.nation} />
        </div>
      </div>
      <div className="rs-facts">
        <div><span className="k">나이</span><b>{p.age ?? '-'}</b><small>{p.birthdate ? dots(p.birthdate) : ''}</small></div>
        <div><span className="k">OVR</span><b>{p.ovr}</b><small>1–99</small></div>
        <div><span className="k">컨디션</span><b>{s.condition + '%'}</b></div>
        <div><span className="k">사기</span><b className={'morale ' + moodCls}>{mood}</b></div>
        <div className="wide"><span className="k">계약 만료</span><b>{p.contractEnd ? dots(p.contractEnd) : '정보 없음'}</b><small><TimeLeft p={p} roster={roster} /></small></div>
      </div>
      <div className="rs-attrs">
        {block(groups.physical.label, a.physical, groups.physical.keys)}
        {block(groups.macro.label, a.macro, groups.macro.keys)}
        {block(groups.mental.label, a.mental, groups.mental.keys)}
        {block('포지션 특화', a.role, Attributes.role[p.role] || {})}
      </div>
      <div className="rs-actions">
        <button className="btn-primary btn-sm" id="rs-profile" onClick={() => GameStubs.openPlayerProfile(p.id)}>선수 프로필</button>{' '}
        <RenewButton p={p} className="btn-ghost btn-sm">재계약 협상</RenewButton>
      </div>
    </div>
  );
}
