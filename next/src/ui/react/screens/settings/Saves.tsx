// 설정 > 게임 설정(머리말 + 공용 설정 칸)과 저장. 저장: 이 커리어의 저장 칸(기본 · 자동 · 따로 남긴 시점)과 구단에서 나가기. 저장 · 불러오기는 game/save.ts SaveSystem
import { CardHead, dots, PageHead } from '../../common';
import { useGame, useRedraw, type Game } from '../../game';
import { Settings } from '../../Settings';

export function SavesPage({ career }: { career: Game }) {
  const { SaveSystem } = useGame(), fz = SaveSystem.fz();
  return (
    <div className="cr-page sv-page">
      <PageHead title="저장" sub="기본 저장은 이 브라우저에 남습니다. 계정으로 로그인하면 클라우드에도 저장돼 다른 기기에서 이어 할 수 있습니다." />
      <div className="card sv-card">{fz ? <FantasySave /> : <CareerSaves />}</div>
      <div className="card sv-card sv-leave">
        <div className="sv-slot"><div className="sv-slot-ic"><span>⏏</span></div>
          <div className="sv-slot-main"><b>구단에서 나가기</b><small>{fz ? '판타지는 바로바로 저장돼 있습니다. 메인 화면으로 나갑니다' : '이 구단을 저장하고 메인 화면으로 나갑니다. 다시 하려면 메인 화면 › 이어하기 · 불러오기'}</small></div>
          <div className="sv-slot-act"><button className="btn-ghost sv-out" onClick={() => career.leave()}>나가기</button></div></div>
      </div>
    </div>
  );
}

function FantasySave() {
  const { SaveSystem } = useGame(), d = SaveSystem.fantasy();
  return <>
    <CardHead title="저장" small="판타지" />
    <p className="sv-note">{'판타지는 저장 칸이 '}<b>하나</b>{'이고, 카드를 뽑거나 강화하는 순간 · 날짜가 넘어갈 때마다 '}<b>바로 저장</b>{'됩니다. 예전 시점으로 되돌리는 불러오기는 없습니다.'}</p>
    <div className="sv-slots"><div className="sv-slot"><div className="sv-slot-ic"><span>F</span></div><div className="sv-slot-main"><b>{`판타지${d ? ` · ${d.label}` : ''}`}</b><small>{d ? saved(d, SaveSystem) : '아직 저장 전'}</small></div></div></div>
  </>;
}
const saved = (d: Game, SaveSystem: Game) => `게임 날짜 ${dots(d.date || '')} · 저장 ${SaveSystem.when(d.savedAt)}`;

function CareerSaves() {
  const { App, SaveSystem, Settings, UI } = useGame(), redraw = useRedraw(), s = App.state.settings;
  const mine = SaveSystem.mine(), by: Record<string, Game> = Object.fromEntries(mine.saves.map((x: Game) => [x.tag, x]));
  const slot = (tag: string) => <Slot key={tag} tag={tag} k={by[tag] ? by[tag].k : SaveSystem.ckey(mine.cid, tag)} data={by[tag] && by[tag].d} redraw={redraw} />;
  const extra: string[] = SaveSystem.EXTRA.filter((t: string) => by[t]), next = SaveSystem.EXTRA.find((t: string) => !by[t]), old = ['s1', 's2', 's3'].filter(t => by[t]);
  return <>
    <CardHead title="저장" small="이 커리어 전용 — 다른 커리어의 저장과 섞이지 않습니다" />
    <div className="sv-slots">{slot('main')}</div>
    <h4 className="sv-h">자동 저장</h4>
    <label className="sv-toggle"><input type="checkbox" id="sv-auto" checked={!!s.autosave} onChange={e => { s.autosave = e.target.checked; Settings.save(s); UI.toast(s.autosave ? '자동 저장 켜짐' : '자동 저장 꺼짐'); redraw(); }} /><span /><div><b>하루마다 자동 저장</b><small>날짜가 넘어갈 때마다 이 커리어의 자동 저장 칸에 덮어씁니다</small></div></label>
    <div className="sv-slots">{slot('auto')}</div>
    <h4 className="sv-h">{'따로 남긴 시점 '}<small>중요한 순간을 최대 3개까지</small></h4>
    <div className="sv-slots">{[...extra, ...old].map(slot)}</div>
    {next && <button className="btn-ghost sv-add" data-tag={next} onClick={() => save(SaveSystem.ckey(SaveSystem.cid(), next), next)}>+ 지금 시점 따로 남기기</button>}
  </>;
  function save(k: string, tag: string) {
    if (!SaveSystem.canSave()) return UI.toast('지금은 저장할 수 없습니다');
    writeSlot(SaveSystem, UI, k, tag, redraw);
  }
}
function writeSlot(SaveSystem: Game, UI: Game, k: string, tag: string, redraw: () => void) {
  if (!SaveSystem.put(k, SaveSystem.snapshot())) return UI.toast('저장하지 못했습니다');
  UI.toast(`${SaveSystem.TAG[tag] || tag}에 저장했습니다`); redraw();
}

/** 저장 칸 한 줄. tag: main · auto · p1~p3(따로 남긴 시점) · s1~s3(예전 칸) */
function Slot({ tag, k, data, redraw }: { tag: string; k: string; data: Game; redraw: () => void }) {
  const { SaveSystem, Sim, UI } = useGame(), name = SaveSystem.TAG[tag] || tag, main = tag === 'main', logo = data && data.team && data.team.logo;
  const ask = (title: string, body: string, label: string, onClick: () => void) => UI.modal({ title, body, actions: [{ label: '취소' }, { label, primary: true, onClick }] });
  const save = () => {
    if (!SaveSystem.canSave()) return UI.toast('지금은 저장할 수 없습니다');
    const write = () => writeSlot(SaveSystem, UI, k, tag, redraw);
    if (data) ask('덮어쓰기', `${Sim.josa(name, '을', '를')} 지금 상태로 덮어씁니다.`, '덮어쓰기', write); else write();
  };
  const load = () => ask('불러오기', `<b>${UI.esc(data.label)}</b> (${dots(data.date || '')} · ${name})을 불러옵니다. 저장하지 않은 진행은 사라집니다.`, '불러오기', () => { SaveSystem.load(k); UI.toast('불러왔습니다'); });
  const remove = () => ask('저장 삭제', `${Sim.josa(name, '을', '를')} 삭제합니다. 되돌릴 수 없습니다.`, '삭제', () => { SaveSystem.remove(k); redraw(); });
  return (
    <div className={'sv-slot' + (data ? '' : ' empty')} data-k={k} data-tag={tag}>
      <div className="sv-slot-ic">{logo ? <img key={logo} src={logo} alt="" referrerPolicy="no-referrer" /> : <span>{tag === 'auto' ? 'A' : main ? 'S' : tag.slice(-1)}</span>}</div>
      <div className="sv-slot-main"><b>{name + (data ? ` · ${data.label}` : '')}</b><small>{data ? saved(data, SaveSystem) : '비어 있음'}</small></div>
      <div className="sv-slot-act">
        {tag !== 'auto' && !/^s/.test(tag) && <button className="btn-ghost sv-save" onClick={save}>{main ? '지금 저장' : '저장'}</button>}
        <button className="btn-ghost sv-load" disabled={!data} onClick={load}>불러오기</button>
        {data && !main && <button className="btn-ghost sv-del" aria-label="삭제" onClick={remove}>삭제</button>}
      </div>
    </div>
  );
}

export function SettingsPage({ settings, toTitle }: { settings: Game; toTitle: () => void }) {
  const redraw = useRedraw();
  return (
    <div className="cr-page st-page">
      <PageHead title="게임 설정" sub="바꾸면 바로 저장돼요. 게임 설정은 이 기기에 적용되고, 계정 · 로그인은 아래에서 관리합니다." />
      <div id="st-set"><Settings game={useGame()} settings={settings} options={{ career: 1, toTitle, redraw }} /></div>
    </div>
  );
}
