// 레거시 모드: 시작할 시즌 고르기. 고를 때마다 배경이 그해 인상적인 팀 사진으로 바뀐다
//   아직 안 연 시즌은 연도를 가리고(????) 배경도 알아볼 수 없게 흐려 둔다
import { useState } from 'react';
import { SCENARIOS } from '../../../../legacy/scenarios';
import { cx } from '../../common';

export function LegacyYears({ onStart, onClose }: { onStart: (year: number) => void; onClose: () => void }) {
  const [at, setAt] = useState(() => SCENARIOS.findIndex(s => s.open)), now = SCENARIOS[at]!;
  return <>
    <div className="lgy-bg" aria-hidden="true">
      {SCENARIOS.map((s, i) => <div key={s.photo} className={cx(i === at && 'on', !s.open && 'shut')} style={{ backgroundImage: `url('assets/ceremony/${s.photo}.webp')` }} />)}
    </div>
    <div className="lgy" role="dialog" aria-modal="true" aria-label="레거시 모드 시즌 선택">
      <header><button className="lgy-back" onClick={onClose}>← 메인 화면</button><b>레거시 모드 <em>BETA</em></b></header>
      <div className="lgy-info" key={at} aria-live="polite">
        {now.open ? <>
          <h2>{now.year}</h2>
          <p>{now.year}년 1월, 실제 선수와 실제 일정으로 시작합니다. 어느 팀이든 맡을 수 있습니다.</p>
          <p className="lgy-rec"><i>추천</i><span><b>{now.teamName}</b>{now.why}</span></p>
        </> : <>
          <h2 className="shut">COMING SOON</h2>
          <p>아직 준비 중인 시즌입니다.</p>
        </>}
      </div>
      <div className="lgy-years" role="radiogroup" aria-label="시작 시즌">
        {SCENARIOS.map((s, i) => <button key={s.photo} role="radio" aria-checked={i === at} className={cx(i === at && 'on', !s.open && 'shut')} onClick={() => setAt(i)}>
          <b>{s.open ? s.year : '????'}</b><small>{s.open ? '시작 가능' : 'COMING SOON'}</small>
        </button>)}
      </div>
      <button className="lgy-go" disabled={!now.open} onClick={() => onStart(now.year)}>{now.open ? `${now.year} 시즌 시작` : '준비 중'}</button>
    </div>
  </>;
}
