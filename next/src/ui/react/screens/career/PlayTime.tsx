// 플레이 기록 카드 — 커리어 › 플레이 기록 · 커리어 기록 맨 아래 · 타이틀 설정 창의 '플레이 기록' 탭이 같이 쓴다. 숫자는 shell.ts Play가 센다
import { useState } from 'react';
import { PageHead } from '../../common';
import { useGame, type Game } from '../../game';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

export function PlayTimePage({ play }: { play: Game }) {
  return (
    <div className="cr-page st-page">
      <PageHead title="플레이 기록" sub="이 기기에서 플레이한 시간입니다. 화면을 켜 두고 자리를 비운 시간은 빠집니다." />
      <div className="card"><div id="st-play"><PlayTime play={play} /></div></div>
    </div>
  );
}

export function PlayTime({ play }: { play: Game }) {
  const s = play.get(), total: number = s.total || 0;
  const modes = play.MODES.map(([key, label, color]: string[]) => ({ key, label, color, sec: s.m[key!] || 0 })).filter((x: Game) => x.sec > 0);
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.now() + 9 * 3600e3 - (6 - i) * 86400e3).toISOString().slice(0, 10)).map(day => ({ day, sec: s.d[day] || 0 }));   // 한국 날짜로 최근 7일
  const max = Math.max(60, ...days.map(d => d.sec));
  const top = (Object.entries(s.r) as [string, number][]).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return (
    <div className="pl-card">
      <div className="pl-sum">
        <div><small>총 플레이</small><b>{play.fmt(total)}</b></div>
        <div><small>오늘</small><b>{play.fmt(s.d[play.today()] || 0)}</b></div>
        <div><small>처음 시작</small><b>{s.first.replace(/-/g, '.')}</b></div>
      </div>
      {total ? <>
        <div className="pl-bar">{modes.map((x: Game) => <i key={x.key} style={{ width: (x.sec / total * 100).toFixed(1) + '%', background: x.color }} title={x.label} />)}</div>
        <ul className="pl-modes">{modes.map((x: Game) => <li key={x.key}><i style={{ background: x.color }} />{x.label}<b>{play.fmt(x.sec, 1)}</b><small>{`${Math.round(x.sec / total * 100)}%`}</small></li>)}</ul>
      </> : <p className="pl-none">아직 기록이 없습니다. 플레이한 시간이 여기 쌓입니다.</p>}
      <h5>최근 7일</h5>
      <div className="pl-week">{days.map(d => (
        <div key={d.day} title={`${d.day} · ${play.fmt(d.sec)}`}><i style={{ height: Math.max(d.sec ? 6 : 2, d.sec / max * 100) + '%' }} /><small>{WEEK[new Date(d.day + 'T00:00:00').getDay()]}</small></div>
      ))}</div>
      {top.length > 0 && <>
        <h5>많이 본 화면</h5>
        <ol className="pl-top">{top.map(([route, sec]) => <li key={route}><span>{play.label(route)}</span><b>{play.fmt(sec, 1)}</b></li>)}</ol>
      </>}
      <ShareSwitch play={play} />
    </div>
  );
}

/** 익명 통계를 보낼지 (바꾸는 즉시 저장) */
function ShareSwitch({ play }: { play: Game }) {
  const { App, Settings, UI } = useGame(), [on, setOn] = useState<boolean>(play.share());
  const change = (v: boolean) => {
    setOn(v);
    const s = Settings.load(); s.shareStats = v; Settings.save(s);
    if (App.state && App.state.settings) App.state.settings.shareStats = v;
    UI.toast(v ? '익명 통계를 보냅니다' : '익명 통계를 보내지 않습니다');
  };
  return (
    <label className="pl-share">
      <input type="checkbox" className="pl-share-in" checked={on} onChange={e => change(e.target.checked)} />
      <span><b>익명 플레이 통계 보내기</b><small>모드 · 화면별 플레이 시간만 이름 없이 보냅니다. 어떤 기능을 더 다듬을지 정하는 데 씁니다.</small></span>
    </label>
  );
}
