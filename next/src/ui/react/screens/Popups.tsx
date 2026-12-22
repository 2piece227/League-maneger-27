// 작은 팝업들의 내용: 이적 · 코치 · 스크림 · 해지 · 면담 · 검색 · 사진 · 이력서.
//   여는 곳은 ui/react/index.tsx의 openXxx, 규칙과 결과 처리는 부른 game 모듈. 고른 값은 form에 담아 돌려준다
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useGame, type Game } from '../game';
import { cx, Face, OldHtml, Ovr, RoleIcon, Select, Stars, TeamLogo } from '../common';

type Items = [string, string][];
/** 이름 붙은 고르기 한 줄. 고르면 form[k]가 바뀐다 */
function PickRow<F extends Record<string, string>>({ label, className, items, form, k }: { label: string; className: string; items: Items; form: F; k: keyof F }) {
  const [v, setV] = useState(form[k] as string);
  return <label className="rg-row"><span>{label}</span><Select className={className} items={items} value={v} onPick={x => { (form as Record<string, string>)[k as string] = x; setV(x); }} /></label>;
}
const YEARS: Items = [['1', '1년'], ['2', '2년'], ['3', '3년']];
const Dim = ({ children }: { children: ReactNode }) => <p className="cr-dim">{children}</p>;

// ---------- 이적 ----------
/** 바이아웃 조항이 없는 선수 */
export function NoBuyout({ p, t, c }: { p: Game; t: Game; c: Game }) {
  const { Fmt, Sim } = useGame();
  return <><p><b>{p.name}</b>{`${Sim.josa(p.name, '은', '는').slice(p.name.length)} 바이아웃 조항이 없습니다.`}</p>
    <Dim>{`${c.core ? `${t.short}의 핵심 플랜 계약 선수입니다. ` : ''}계약이 끝나는 ${c.end ? Fmt.dayLabel(c.end) : '-'} 이후 FA가 되면 영입할 수 있습니다.`}</Dim></>;
}
/** 바이아웃은 스토브리그에만. next: 다음 스토브리그 */
export function StoveOnly({ next }: { next: { start: string; end: string } | null }) {
  const { Fmt } = useGame();
  return <><p>{'바이아웃은 '}<b>스토브리그 기간</b>(월즈 결승 다음 날 ~ 새 시즌 개막 전)에만 지급할 수 있습니다.</p>{next && <Dim>{`다음 스토브리그: ${Fmt.dayLabel(next.start)} ~ ${Fmt.dayLabel(next.end)}`}</Dim>}</>;
}
/** 다른 구단 아카데미 선수 영입 제안. info: Squad.poachInfo */
export function YouthOffer({ g, info }: { g: Game; info: Game }) {
  const { Attributes, G, Player, Squad } = useGame();
  return <><p>{`${info.from.name} 아카데미의 ${G.ROLE_KO[g.role]} ${g.name}(${g.age}세)를 데려옵니다.`}</p>
    <dl className="cr-dl"><dt>스카우트 평가</dt><dd>{'현재 '}<Stars n={Attributes.stars(g.ca)} />{' · 잠재력 '}<Stars n={Attributes.stars(g.pa)} />{` (최고 OVR ${Squad.potRange(g, true)})`}</dd>
      <dt>육성 보상금</dt><dd>{Player.money(info.fee) + ' 원'}</dd></dl>
    {info.locked && <Dim>{`${info.from.short}는 이 선수를 핵심 유망주로 보고 있어 보내지 않을 가능성이 큽니다.`}</Dim>}</>;
}
/** 보호 유망주: 보호 바이아웃을 내야만 데려올 수 있다 */
export function ProtectedYouth({ g, from, buyout }: { g: Game; from: Game; buyout: number }) {
  const { Player, Sim } = useGame();
  return <><p>{`${Sim.josa(from.short, '은', '는')} ${g.name}(${g.age}세)를 `}<b>구단의 미래</b>로 보고 있어 팔 생각이 없다고 합니다.</p>
    <p>{'다만 계약서에 '}<b>{`유망주 보호 바이아웃 ${Player.money(buyout)} 원`}</b>이 있습니다. 이 금액을 지급하면 구단은 막을 수 없습니다 (선수와 개인 조건 합의가 필요합니다).</p></>;
}
/** 1:1 맞교환 제안: 보낼 선수 고르기 */
export function TradeOffer({ p, t, mine, stove, form }: { p: Game; t: Game; mine: Game[]; stove: boolean; form: { out: string } }) {
  const { G } = useGame();
  return <><p>{`${t.name}에 우리 선수 한 명과 ${p.name}의 맞교환을 제안합니다.`}</p>
    {!stove && <Dim>시즌 중입니다. 상대 구단은 시즌 도중 전력이 흔들리는 트레이드를 꺼려, 훨씬 좋은 조건이어야 받아들입니다. 이적은 대부분 스토브리그에 이뤄집니다.</Dim>}
    <PickRow label="보낼 선수" className="tr-out" items={mine.map(x => [x.id, `${x.name} · ${G.ROLE_KO[x.role]} · OVR ${x.ovr || '-'}`])} form={form} k="out" />
    <Dim>거절당하면 트레이드설이 퍼질 수 있습니다.</Dim></>;
}
/** 방출 확인. pay: 남은 연봉, gone: 명단에서 사라지는 선수 */
export function ReleaseConfirm({ p, pay, gone }: { p: Game; pay: number; gone: boolean }) {
  const { Player, Squad } = useGame(), some = pay >= .1;
  return <><p><b>{p.name}</b> 선수와의 계약을 구단이 일방적으로 끝냅니다. 되돌릴 수 없습니다.</p>
    <p>{'남은 연봉 '}<b>{some ? '약 ' + Player.money(pay) + ' 원' : '거의 없음'}</b>을 모두 지급합니다.</p>
    <p className="muted">{(gone ? `OVR ${Squad.GONE_OVR} 이하 선수라 방출하면 명단에서 사라집니다.` : 'FA 시장에 나가 다른 팀과 계약할 수 있습니다.') + (some ? ' 정산을 줄이고 싶다면 선수 프로필의 ' : '')}{some && <><b>상호 해지</b>로 동의를 구해 보세요.</>}</p></>;
}
/** 상호 해지: 정산 비율 고르기 */
export function MutualOffer({ p, mutual, form }: { p: Game; mutual: Game; form: { pct: number } }) {
  const { Contract, G, Player } = useGame(), [pct, setPct] = useState(form.pct), left = mutual.left(p), bench = p.sub || (p.level || 'first') !== 'first';
  return <><p className="cr-dim">{'양쪽이 모두 동의해야 해지됩니다. 선수가 거절하면 관계가 조금 나빠지고 30일 동안 다시 제안할 수 없습니다. 해지되면 선수는 FA가 됩니다. (동의 없이 바로 끝내려면 '}<b>방출</b> — 남은 연봉을 모두 지급합니다)</p>
    <div className="mu-info"><span>{'계약 ' + Contract.label(Contract.of(p, mutual.team()))}</span><span>{'남은 연봉 약 ' + Player.money(left)}</span><span>{bench ? '최근 출전 ' + (mutual.played(p) ? '있음' : '없음') : '주전'}</span></div>
    <div className="ln-list">{(mutual.OPTIONS as [number, string][]).map(([v, label]) => { const [hint, cls] = mutual.hint(mutual.odds(p, v) + (G.rand(p.id + v, 'mh') - .5) * .15); return (
      <label key={v} className="ln-row"><input type="radio" name="mu" value={v} checked={v === pct} onChange={() => { form.pct = v; setPct(v); }} /><b>{label}</b><small>{v ? '약 ' + Player.money(left * v) : '0원'}</small><em className={cx('ln-c', cls)} title="코치진 예상">{hint}</em></label>); })}</div></>;
}

/** 임대 보내기: 행선지와 기간 고르기 (임대는 잠정 중단 — Loan.OFF) */
export function LoanOffer({ p, loan, dests, terms, form }: { p: Game; loan: Game; dests: Game[]; terms: Items; form: { to: string; until: string } }) {
  const { G } = useGame(), [to, setTo] = useState(form.to);
  return <><Dim>출전 시간을 얻으면 성장이 빨라집니다. 임대 기간에는 우리 팀에서 쓸 수 없고, 연봉은 임대 팀이 부담합니다.</Dim>
    <PickRow label="기간" className="ln-term" items={terms} form={form} k="until" />
    <div className="ln-list">{dests.map(x => { const [chance, cls] = loan.chance(x.d); return (
      <label key={x.t.id} className="ln-row"><input type="radio" name="ln" value={x.t.id} checked={x.t.id === to} onChange={() => { form.to = x.t.id; setTo(x.t.id); }} /><TeamLogo team={x.t} size="xs" /><b>{x.t.name}</b><small>{`${x.t.league} · ${G.ROLE_KO[p.role]} 주전 ${x.ovr ? 'OVR ' + x.ovr : '없음'} (이 선수 ${p.ovr})`}</small><em className={cx('ln-c', cls)}>{chance}</em></label>); })}</div></>;
}

// ---------- 코치 ----------
/** 코치와 바로 계약: 기간만 고른다. pre: 고르기 class 앞 글자 (검증 · 꾸밈용) */
export function CoachTerms({ kind, ask, note, pre, form }: { kind: string; ask: number; note?: string; pre: string; form: { years: string } }) {
  const { Player } = useGame();
  return <><p>{kind + ' · 요구 연봉 '}<b>{Player.money(ask) + ' 원'}</b></p><PickRow label="계약 기간" className={pre + '-yrs'} items={YEARS} form={form} k="years" />{note && <Dim>{note}</Dim>}</>;
}
export function CoachFire({ pay, inSeason }: { pay: number; inSeason: boolean }) {
  const { Player } = useGame();
  return <><p>{'남은 계약 연봉의 절반인 '}<b>{Player.money(pay) + ' 원'}</b>을 위약금으로 내고 바로 내보냅니다.</p>{inSeason && <Dim>시즌 중이라 선수단 분위기가 조금 흔들립니다.</Dim>}</>;
}
/** 다른 팀 코치와 사전 계약: 연봉을 얼마나 얹을지 · 기간. chance(up): 수락 가능성 0~1 */
export function CoachPreOffer({ x, end, joins, base, chance, form }: { x: Game; end: string; joins: string; base: number; chance: (up: number) => number; form: { up: string; years: string } }) {
  const { Contract, Fmt, Player } = useGame();
  return <><p>{`${x.t.name} 소속${x.head ? ' 헤드 코치' : ''} · 계약 ${Fmt.dayLabel(end)} 만료 → `}<b>{Fmt.dayLabel(joins) + ' 합류'}</b> · 보상금 없음</p>
    <PickRow label="연봉" className="cf-pay" items={[0, .1, .2, .35].map(u => [String(u), `${Player.money(Contract.r1(base * (1 + u)))} 원${u ? ` (+${Math.round(u * 100)}%)` : ''} · 수락 가능성 ${Math.round(chance(u) * 100)}%`])} form={form} k="up" />
    <PickRow label="계약 기간" className="cf-yrs" items={YEARS} form={form} k="years" />
    <Dim>합의하면 지금 소속 팀과의 계약이 끝나는 다음 날 우리 팀에 합류합니다 (그 사이 다른 팀과 재계약하지 않습니다). 거절하면 30일 동안 다시 제안할 수 없습니다.</Dim></>;
}

// ---------- 훈련 ----------
export function ScrimRequest({ days, form }: { days: string[]; form: { on: string; sets: string } }) {
  const { Fmt } = useGame();
  return <><PickRow label="날짜" className="sm-day" items={days.map(d => [d, Fmt.dayLabel(d)])} form={form} k="on" />
    <PickRow label="판수" className="sm-sets" items={[['3', '3판'], ['5', '5판'], ['2', '2판']]} form={form} k="sets" /><Dim>공식전이 있는 날은 고를 수 없습니다.</Dim></>;
}
export function TestOffer({ a }: { a: Game }) {
  const { G } = useGame();
  return <><p><b>{a.name}</b>{` (${a.age}세 · ${G.ROLE_KO[a.role]})에게 입단 테스트를 제의합니다.`}</p><p style={{ color: 'var(--muted)', fontSize: 12 }}>수락하면 챌린저스 팀과 함께 일주일간 테스트를 진행합니다. 결과는 메시지로 전달됩니다.</p></>;
}

// ---------- 면담 ----------
/** 선수 면담: 이야기를 고르면 그 자리에 반응이 나온다. onDone: 이야기가 끝났을 때 */
export function MeetingTalk({ meet, p, onDone }: { meet: Game; p: Game; onDone: () => void }) {
  const { Fmt, G, Rel, Roster } = useGame(), [topics] = useState<Game[]>(() => meet.topics(p)), [res, setRes] = useState<Game | null>(null), promise = meet.st().promise[p.id];
  const head = (sub: string) => <div className="mt-head"><Face p={p} className="pl-ph" /><div><b>{p.name}</b><small>{sub}</small></div></div>;
  if (res) return <>{head(res.label)}
    <blockquote className="mt-say">{`${res.face} “${res.line}”`}</blockquote>
    <p className="mt-res">{'감독과의 관계: '}<b>{res.before}</b>{res.after !== res.before ? <>{' → '}<b>{res.after}</b></> : ' (그대로)'}</p></>;
  return <>{head(`${G.ROLE_KO[p.role] || ''} · ${p.age || '-'}세 · 관계 ${Rel.word(p.id)} · 사기 ${Roster.MORALE[Roster.status(p).morale][0]}`)}
    {promise && <p className="mt-note">{`지킬 약속: ${promise.kind === 'starter' ? '주전 기회' : '1군 콜업'} (${Fmt.dayLabel(promise.until)}까지)`}</p>}
    <p className="mt-ask">무슨 이야기를 할까요?</p>
    <div className="mt-list">{topics.map(t => <button key={t.k} className="mt-opt" data-k={t.k} onClick={() => { setRes(meet.talk(p, t.k, t.label)); onDone(); }}><b>{t.label}</b><small>{t.desc}</small></button>)}</div></>;
}

// ---------- 단축키 · 검색 ----------
/** 선수 · 팀 검색. Enter면 맨 위 결과를 연다 */
export function SearchBox({ keys, onOpen }: { keys: Game; onOpen: (hit: { pid?: string; tid?: string }) => void }) {
  const [q, setQ] = useState(''), input = useRef<HTMLInputElement>(null), hit = keys.find(q) as { teams: Game[]; players: Game[] } | null;
  useEffect(() => { const t = setTimeout(() => input.current?.focus(), 30); return () => clearTimeout(t); }, []);
  const first = hit && (hit.teams[0] ? { tid: hit.teams[0].id } : hit.players[0] && { pid: hit.players[0].p.id });
  return <>
    <input ref={input} className="ch-search hk-q" type="search" placeholder="이름 · 팀 약칭 (예: Faker, T1)" autoComplete="off" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (first) onOpen(first); } }} />
    <div className="hk-res">{!hit ? <Dim>두 글자 이상 입력하세요</Dim> : !first ? <Dim>결과 없음</Dim> : <>
      {hit.teams.map(t => <button key={t.id} className="hk-row" data-tid={t.id} onClick={() => onOpen({ tid: t.id })}><TeamLogo team={t} size="xs" /><b>{t.name}</b><small>{t.league}</small></button>)}
      {hit.players.map(({ p, t }) => <button key={p.id} className="hk-row" data-pid={p.id} onClick={() => onOpen({ pid: p.id })}><RoleIcon role={p.role} /><b>{p.name}</b><small>{`${t.short || ''} · OVR ${p.ovr || '-'}`}</small></button>)}</>}</div></>;
}
export function HotkeyHelp({ keys }: { keys: Game }) {
  return <>
    <label className="hk-toggle"><input type="checkbox" className="hk-on" defaultChecked={keys.on()} onChange={e => keys.set(e.target.checked)} />{' 단축키 사용 '}<small>(PC · 글 입력 중에는 꺼짐)</small></label>
    {(keys.HELP as [string, Items][]).map(([title, rows]) => [<h4 key={title} className="hk-h">{title}</h4>, <table key={title + '표'} className="hk-t"><tbody>{rows.map(([key, what]) => <tr key={key}><td><kbd>{key}</kbd></td><td>{what}</td></tr>)}</tbody></table>])}</>;
}

// ---------- 사진 · 이력서 ----------
/** 이미지 주소나 파일로 사진 고르기 */
export function PhotoPick({ faces, form }: { faces: Game; form: { url: string } }) {
  const { UI } = useGame(), [url, setUrl] = useState(form.url), start = form.url.startsWith('data:') ? '' : form.url, pick = (u: string) => { form.url = u; setUrl(u); };
  const [first] = useState(start);
  const file = async (f?: File) => { if (!f) return; try { pick(await faces.shrink(f)); } catch { UI.toast('이미지를 읽지 못했습니다'); } };
  return (
    <div className="fc-pick">
      <div className="fc-prev">{url ? <img key={url} src={url} alt="" referrerPolicy="no-referrer" /> : <span>사진 없음</span>}</div>
      <label className="field"><span>이미지 주소 (https://…)</span><input className="fc-url" type="url" placeholder="https://example.com/photo.png" defaultValue={first} onChange={e => pick(e.target.value.trim())} /></label>
      <label className="btn-ghost fc-file">파일에서 고르기<input type="file" accept="image/*" hidden onChange={e => { void file(e.target.files?.[0]); }} /></label>
      <p className="cr-note">사진은 이 브라우저의 저장 파일에만 남습니다. 정사각형으로 잘려 보입니다.</p>
    </div>);
}
/** 다른 팀에 이력서 보내기 */
export const MOTIVES = ['우승에 도전하고 싶습니다', '팀을 재건할 자신이 있습니다', '유망주를 키워 강팀으로 만들겠습니다', '이 리그에서 새로운 도전을 하고 싶습니다'];
export function ResumeForm({ m, about, chance, form }: { m: Game; about: string; chance: string; form: { motive: string; pitch: string } }) {
  const { Faces } = useGame();
  return (
    <div className="ot-cv">
      <div className="ot-cv-head"><div className="mini-av"><OldHtml html={Faces.manager(m)} /></div><div><b>{m.displayName || m.name}</b><small>{about}</small></div></div>
      <label className="field"><span>지원 동기</span><select id="cv-motive" defaultValue={form.motive} onChange={e => { form.motive = e.target.value; }}>{MOTIVES.map(x => <option key={x}>{x}</option>)}</select></label>
      <label className="field"><span>강조할 점</span><select id="cv-pitch" defaultValue={form.pitch} onChange={e => { form.pitch = e.target.value; }}><option value="career">경력·이력</option><option value="rep">평판</option><option value="vision">팀 운영 비전</option><option value="youth">유망주 육성 계획</option></select></label>
      <p className="cr-note">{'예상 가능성: '}<b>{chance}</b> · 답변은 메시지로 옵니다. 지원 사실은 현 구단에 알려질 수 있습니다.</p>
    </div>);
}
