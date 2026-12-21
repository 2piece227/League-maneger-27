// 설정 화면 (React로 옮긴 첫 화면) — 타이틀 설정 창과 커리어 > 설정이 같이 쓴다. 옛 js/setui.js와 같은 모양 · 같은 동작
//   바꾸는 즉시 저장한다. game: 게임 전역 묶음 (Settings · Music · Cloud …), 없는 것은 undefined
import { useLayoutEffect, useRef, useState } from 'react';
import { Row, Section, Segments, Switch } from './parts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Game = any;
export interface SettingsOptions { career?: number; toTitle?: () => void; redraw?: () => void }
interface Props { game: Game; settings: { simSpeed: string; volume: number }; options: SettingsOptions }

export function Settings({ game, settings, options }: Props) {
  const career = !!options.career;
  return (
    <div className={career ? 'su su-wide' : 'su'}>
      <Account game={game} redraw={options.redraw} />
      <Play game={game} settings={settings} career={career} />
      <Sound game={game} settings={settings} />
      <Section icon="💾" title="데이터" desc="저장 파일 옮기기 · 지키기">
        <Row icon="📦" title="세이브 백업" sub="모든 저장을 파일로 내보내거나, 다른 기기 · 주소에서 가져와요">
          <button className="btn-ghost sm" data-su="backup" onClick={() => game.Backup.open()}>내보내기 / 가져오기</button>
        </Row>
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

function Account({ game, redraw }: { game: Game; redraw?: () => void }) {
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
          <LoginButtons cloud={Cloud} />
        </Row>
      )}
    </Section>
  );
}

/** 로그인 버튼은 투표 · 랭킹 화면도 같이 쓰는 옛 HTML(Cloud.loginBtns)을 그대로 넣는다 */
function LoginButtons({ cloud }: { cloud: Game }) {
  const box = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => { if (box.current && cloud.bindLogin) cloud.bindLogin(box.current); }, [cloud]);
  return cloud.loginBtns ? <span ref={box} style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: cloud.loginBtns('settings') }} /> : null;
}

function Play({ game, settings, career }: { game: Game; settings: Props['settings']; career: boolean }) {
  const { App, Settings: Store, Sim3, Tutorial, UI } = game;
  const [speed, setSpeed] = useState(settings.simSpeed);
  const [autoRenew, setAutoRenew] = useState(App.state.sxAuto !== false);
  const [engine, setEngine] = useState<string>(Sim3 ? Sim3.pref() : 'v3');
  const pickSpeed = (v: string) => { settings.simSpeed = v; Store.save(settings); setSpeed(v); };
  const pickEngine = (v: string) => { Sim3.setPref(v); setEngine(v); UI.toast(`경기 엔진 ${v} — 다음 경기부터`); };
  const toggleRenew = (on: boolean) => {
    App.state.sxAuto = on; setAutoRenew(on);
    UI.toast(on ? '코치 계약 자동 연장 켜짐' : '코치 계약 자동 연장 꺼짐 — 재계약하지 않은 코치는 계약이 끝나면 떠나요');
  };
  return (
    <Section icon="🎮" title="플레이" desc="경기 진행과 안내">
      <Row icon="⏱" title="기본 시뮬레이션 속도" sub="경기 화면에서도 언제든 바꿀 수 있어요">
        <Segments name="speed" value={speed} items={[['slow', '느리게'], ['normal', '보통'], ['fast', '빠르게']]} onPick={pickSpeed} />
      </Row>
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
      {Sim3 && Sim3.beta() && (
        <Row icon="⚙" title="경기 엔진 (베타)" sub="v3: 새 전투 · 운영 엔진 · v2: 예전 엔진. 다음 경기부터 적용돼요">
          <Segments name="engine" value={engine} items={[['v3', 'v3'], ['v2', 'v2']]} onPick={pickEngine} />
        </Row>
      )}
    </Section>
  );
}

function Sound({ game, settings }: { game: Game; settings: Props['settings'] }) {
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
