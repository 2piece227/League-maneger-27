// 설정 화면 (React로 옮긴 첫 화면) — 타이틀 설정 창과 커리어 > 설정이 같이 쓴다. 옛 js/setui.js와 같은 모양 · 같은 동작
//   바꾸는 즉시 저장한다. game: 게임 전역 묶음 (Settings · Music · Cloud …), 없는 것은 undefined
import { useLayoutEffect, useRef, useState } from 'react';
import type { Globals } from './game';
import { LoginButtons } from './common';
import { Row, Section, Segments, Switch } from './parts';

export interface SettingsOptions { career?: number; toTitle?: () => void; redraw?: () => void }
interface Props { game: Globals; settings: { simSpeed: string; volume: number; skipIntro?: boolean }; options: SettingsOptions }

/** 다른 기기 저장과 맞출 때 안 쓰게 되어 남겨 둔 저장 (game/save.ts CloudSave.kept) */
interface Kept { slot: string; d: { date: string } }

function askRestore(game: Props['game'], x: Kept) {
  game.UI.modal({
    title: '이 저장으로 되돌릴까요?',
    body: `<p>게임 날짜 <b>${String(x.d.date).replace(/-/g, '.')}</b>의 저장으로 돌아갑니다.</p><p>지금 저장은 이 자리에 남겨 두므로 다시 바꿀 수 있습니다.${x.slot === 'fz' ? '<br>코인과 카드는 서버 기록에 맞춥니다.' : ''}</p>`,
    actions: [{ label: '취소' }, { label: '되돌리기', primary: true, onClick: () => { game.CloudSave.restore(x.slot).then((ok: boolean) => { if (!ok) game.UI.toast('되돌리지 못했습니다'); }); } }],
  });
}

export function Settings({ game, settings, options }: Props) {
  const career = !!options.career;
  return (
    <div className={career ? 'su su-wide' : 'su'}>
      <Account game={game} redraw={options.redraw} />
      <Play game={game} settings={settings} career={career} />
      <Sound game={game} settings={settings} />
      <Section icon="💾" title="데이터" desc="저장 파일 옮기기 · 지키기">
        <Row icon="📦" title="세이브 백업" sub={game.Backup.EXPORT ? '모든 저장을 파일로 내보내거나, 다른 기기 · 주소에서 가져와요' : '예전에 내보낸 백업을 가져와요 · 기기를 바꿀 때는 로그인하면 이어져요'}>
          <button className="btn-ghost sm" data-su="backup" onClick={() => game.Backup.open()}>{game.Backup.EXPORT ? '내보내기 / 가져오기' : '가져오기'}</button>
        </Row>
        {(game.CloudSave.kept() as Kept[]).map((x) => (
          <Row key={x.slot} icon="⏪" title="덮인 저장 되돌리기" sub={`${x.slot === 'fz' ? '판타지' : '커리어'} · 게임 날짜 ${String(x.d.date).replace(/-/g, '.')} · 다른 기기 저장과 맞출 때 남겨 둔 것`}>
            <button className="btn-ghost sm" data-su="restore" onClick={() => askRestore(game, x)}>되돌리기</button>
          </Row>
        ))}
      </Section>
      {career && (
        <Section icon="🚪" title="나가기" desc="저장하지 않은 진행은 사라져요 — 먼저 저장하세요" className="su-exit">
          <Row icon="🏠" title="메인 화면으로">
            <button className="btn-ghost sm su-danger" data-su="title" onClick={() => options.toTitle?.()}>메인 화면으로</button>
          </Row>
        </Section>
      )}
    </div>
  );
}

function Account({ game, redraw }: { game: Globals; redraw?: () => void }) {
  const { Cloud, Ranking } = game;
  if (!Cloud || !Cloud.on()) return null;
  const member = Cloud.member && Cloud.member();
  const logout = async () => { await Cloud.logout(); redraw?.(); };
  return (
    <Section icon="👤" title="계정" desc="로그인하면 세이브가 계정을 따라가요">
      {member ? (
        <Row icon="👤" title={Ranking ? Ranking.name() : Cloud.name()} sub={`${Cloud.via()} 계정으로 로그인 · 세이브가 이 계정을 따라갑니다 (다른 기기에서 로그인하면 이어서) · 투표 · 랭킹`}>
          <button className="btn-ghost sm" data-su="logout" onClick={logout}>로그아웃</button>
        </Row>
      ) : (
        <Row icon="👤" title="로그인하지 않음" className="su-login" sub="디스코드 · 구글로 로그인하면 세이브가 계정에 묶여 어느 기기에서든 이어집니다 · AP26 투표 · 랭킹 참여">
          <LoginButtons after="settings" />
        </Row>
      )}
    </Section>
  );
}

function Play({ game, settings, career }: { game: Globals; settings: Props['settings']; career: boolean }) {
  const { App, Settings: Store, Tutorial, UI } = game;
  const [speed, setSpeed] = useState(settings.simSpeed);
  const [autoRenew, setAutoRenew] = useState(App.state.sxAuto !== false);
  const pickSpeed = (v: string) => { settings.simSpeed = v; Store.save(settings); setSpeed(v); };
  const [skip, setSkip] = useState(!!settings.skipIntro);
  const toggleSkip = (on: boolean) => { settings.skipIntro = on; Store.save(settings); setSkip(on); };
  const toggleRenew = (on: boolean) => {
    App.state.sxAuto = on; setAutoRenew(on);
    UI.toast(on ? '코치 계약 자동 연장 켜짐' : '코치 계약 자동 연장 꺼짐 — 재계약하지 않은 코치는 계약이 끝나면 떠나요');
  };
  return (
    <Section icon="🎮" title="플레이" desc="경기 진행과 안내">
      <Row icon="⏱" title="날짜 넘기는 속도" sub="[계속]을 눌렀을 때 하루하루가 지나가는 빠르기예요. 경기 배속은 경기 화면에서 정해요">
        <Segments name="speed" value={speed} items={[['slow', '느리게'], ['normal', '보통'], ['fast', '빠르게']]} onPick={pickSpeed} />
      </Row>
      <Row icon="⏩" title="인트로 건너뛰기" sub="켜 두면 게임을 열 때 영상 없이 바로 메인 화면이 나와요"><Switch id="su-skip" on={skip} onChange={toggleSkip} /></Row>
      {career && (
        <Row icon="🤝" title="코치 계약 자동 연장" sub="켜 두면 재계약을 정하지 않은 코치는 사무국이 1년 연장해요. 끄면 계약이 끝나는 날 팀을 떠나요">
          <Switch id="su-sxauto" on={autoRenew} onChange={toggleRenew} />
        </Row>
      )}
      {career && (
        <Row icon="🎓" title="튜토리얼 다시 보기" sub="코치진이 화면마다 처음 들어갈 때 안내해요">
          <button className="btn-ghost sm" data-su="tut" onClick={() => Tutorial.reset()}>처음부터</button>
        </Row>
      )}
    </Section>
  );
}

function Sound({ game, settings }: { game: Globals; settings: Props['settings'] }) {
  const { Music, UI } = game, pref = Music ? Music.pref : {};
  const [hidden, setHidden] = useState(!!pref.hide);
  const [music, setMusic] = useState(!!(pref.on && !pref.hide));
  const toggleMusic = (on: boolean) => {
    if (on && hidden) { setHidden(false); Music.setHidden(false); }   // 음악을 켜면 숨긴 재생기도 다시 보인다
    Music.setOn(on); setMusic(on); UI.toast(on ? '배경 음악 켜짐' : '배경 음악 꺼짐');
  };
  const toggleHidden = (hide: boolean) => {
    Music.setHidden(hide); setHidden(hide); setMusic(!hide && !!Music.pref.on);   // 숨기면 음악도 꺼진다
    UI.toast(hide ? '음악 재생기를 숨겼습니다' : '음악 재생기를 다시 보여 줍니다');
  };
  return (
    <Section icon="🔊" title="소리" desc="효과음과 배경 음악">
      <Row icon="🔈" title="효과음 볼륨"><Volume start={settings.volume} onSave={v => { settings.volume = v; game.Settings.save(settings); }} /></Row>
      {Music && <Row icon="🎵" title="배경 음악" sub="밴픽에서는 밴픽 음악, 그 밖에는 월즈 주제가"><Switch id="su-music" on={music} onChange={toggleMusic} /></Row>}
      {Music && <Row icon="🙈" title="음악 재생기 숨기기" sub="화면 아래 음악 버튼을 없애요 (음악도 꺼져요)"><Switch id="su-muhide" on={hidden} onChange={toggleHidden} /></Row>}
    </Section>
  );
}

/** 끄는 동안은 숫자만 바뀌고, 손을 뗐을 때 저장한다 (React의 onChange는 끄는 내내 불려서 브라우저의 change를 직접 듣는다) */
function Volume({ start, onSave }: { start: number; onSave: (v: number) => void }) {
  const [value, setValue] = useState(start), input = useRef<HTMLInputElement>(null), save = useRef(onSave);
  save.current = onSave;
  useLayoutEffect(() => {
    const el = input.current!, done = () => save.current(+el.value);
    el.addEventListener('change', done);
    return () => el.removeEventListener('change', done);
  }, []);
  return <div className="su-vol"><input ref={input} type="range" id="su-vol" min="0" max="100" value={value} onChange={e => setValue(+e.target.value)} /><output>{value}</output></div>;
}
