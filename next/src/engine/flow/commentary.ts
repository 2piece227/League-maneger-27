// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — 4단계 1차 옮김: 옛 js/commentary2.js · commentary3.js(중계)를 한 파일로. 옛 파일은 Sim의 말하기 함수를 두 겹으로 감쌌다
//   4단계 정리: 엔진 기본 판(core.ts의 lineBase · sayBase · sayFightBase · sayOpenBase · killBase · crisisBase · fightEndBase)을 감싸던 함수 안에 합쳤다
//   남은 두 이름: line2(옛 commentary2 + 엔진 기본, 해설 꾸밈 없이 바로 말하기) · line(옛 commentary3, 묶음 말하기) — 부르는 곳이 골라 쓴다
//   중계는 중계 전용 무작위(g.tr())만 쓴다 — 문구를 바꾸거나 늘려도 경기 결과는 그대로다. 여기서 g.r()을 쓰지 말 것 (싸움 승패를 정하는 fightEnd의 wk만 예외)
//
// ---- commentary2.js ----
// 중계 (개편): 시간마다 나오던 일반론을 줄이고, 조용할 때만 실제 경기 숫자로 말한다. 작은 싸움은 누가 누구를 잡았는지 말한다.
//   - 흐름 해설(filler): 90초마다 무조건 → 직전 35초 동안 아무 말이 없을 때만. 소재는 노데스 · 딜량 1위 · 와드 차이 · 드래곤 영혼 경쟁 · 라인 CS 차이
//   - 작은 싸움(킬 1~2개): '{팀}이 1킬 챙깁니다' 대신 선수 이름으로
//   - 앞뒤 안 맞는 말 막기: 크게 뒤진 팀에게 '밀어요 · 계속 싸움 걸어요' 금지, 같은 선수 얘기를 해설이 연달아 두 번 하지 않기
// ---- commentary3.js ----
// 중계 (2026-12 개편): 실제 LCK 중계처럼 한 장면을 한 줄이 아니라 '묶음'으로 말한다.
//   - 경기 성격: 큰 경기(플레이오프 · 국제전) / 풀세트 / 정규 시즌 순위 · 연승을 시작 멘트에 붙인다
//   - 예측 콜: 한타가 열리면 구름 해설이 결과보다 먼저 외치고(predict) 캐스터가 받는다. 맞으면 "말하기 무섭게", 틀리면 솔직하게
//   - 비상: 위협 인식 → 반복 질문 → 캐스터 → "비상" → 해법 찾기(부활 시간 · 누가 해야 하나)
//   - 스틸 뒤 정리, 퍼스트 블러드 꼬리말, 현상금 활성화 · 회수, 무실점 진행, 연승 기록 위기
//   - 세트 끝: 넥서스 콜 → 한 줄 총평 → 세트 스코어 · 다음 세트 / 큰 경기 시리즈는 독백 / 압승 · 잔잔한 경기 마무리
// 대사는 아래 Object.assign(Lines.L, …) 블록에 있다 (js/lines.js와 같은 규칙).
import type { ScheduledMatch } from '../../types/game';
import { DMath } from '../../core/dmath';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const commentaryPart = (env: Dict) => {
  const { Sim, Sim3, Lines, Schedule, Season } = env, S = Sim;
  Object.assign(Lines.L, {
    kill1: { who: 'cast', jin: ['{k}, {v}! 잡습니다, 잡습니다!', '{v}, 잡혔습니다! {k}!', '{k}! {v} 끊어 냅니다!'], castle: ['{k:이} {v:을} 잡아냅니다!', '{v}, 빠질 수 있나요? 못 빠집니다! {k}!', '{k}, {v:을} 끊어 냅니다!'] },
    kill1At: { who: 'cast', jin: ['{where}! {k}! {v} 잡습니다!', '{where}에서 {v}, 잡혔습니다! {k}!'], castle: ['{where}에서 {k:이} {v:을} 잡아냅니다!', '{where}, {v} 빠질 수 있나요? 못 빠집니다! {k}!', '{where}, {k:이} {v:을} 끊어 냅니다!'] },
    trade11: { who: 'cast', jin: ['{v1} 잡히고, {v2}! 1대1! 1대1!', '{k1:이} {v1:을}, 바로 {k2:이} {v2:을}! 1대1!'], castle: ['{k1:이} {v1:을} 잡지만, {k2:이} 바로 갚아 줍니다!', '{v1} 잡히고 {v2}도 쓰러집니다! 하나씩 주고받습니다!'] },
    kill2: { who: 'cast', jin: ['{t}! {v1}, {v2}! 둘! 둘!', '{v1}에 {v2}까지! {t}, 더블!'], castle: ['칠 수 있나요? 잡아냅니다! {v1}, 그리고 {v2}! {t}!', '{t:이} 둘을 잡아냅니다! {v1}, {v2}!'] },
    noDeath: { who: 'anal', all: ['{p}, 아직 한 번도 안 죽었어요. {k}킬 0데스로 판을 끌고 가고 있다고 보시면 될 것 같고요.', '{p:은} 지금 {k}킬 0데스입니다. 결국 이 선수를 못 잡으면 한타가 쉽지 않아 보여요.'], cloud: ['{p} 노데스! {k}킬 0데스예요! 이 선수 못 잡으면 못 이겨요!', '{p}, {k}킬 0데스! 상대 지금 \'쟤 어떻게 잡아?\' 이거예요!'] },
    dmgLead: { who: 'anal', all: ['지금 딜량 1위는 {p}, {c:으로} 벌써 {d}을 넣었습니다.', '딜량 보시면 {p:이} 제일 많아요. {c:으로} {d}, 한타마다 제 몫을 하고 있는 것 같습니다.'], cloud: ['{p} 딜 보세요! {c:으로} 벌써 {d}! 혼자 다 하고 있어요!', '{c} 딜이 좀 이상합니다! {p}, 벌써 {d}!'] },
    wardGap: { who: 'anal', all: ['와드 수 {a} 대 {b}. {t:이} 시야를 훨씬 많이 잡고 있어요. 다음 오브젝트는 {t} 쪽이 편해 보입니다.', '시야 점수를 보시면 {a} 대 {b}예요. 사실 이런 차이가 오브젝트 앞에서 크게 나오거든요.'], cloud: ['와드 {a} 대 {b}! {t:이} 맵을 다 보고 있어요! 상대는 들어갈 데가 없어요!'] },
    dragRace: { who: 'anal', all: ['드래곤 {a} 대 {b}. {t:은} 영혼까지 {n}마리 남았습니다.', '드래곤 스코어 {a} 대 {b}예요. 결국 다음 드래곤 싸움이 꽤 중요해 보입니다.'], cloud: ['드래곤 {a} 대 {b}! {t}, 영혼까지 {n}마리! 다음 용은 무조건 싸워야 돼요!', '이번 턴은 용 먹어야 돼요! {a} 대 {b}, 또 주면 크게 흔들려요!'] },
    goldPlayer: { who: 'anal', all: ['골드 1위는 {p}. {c:으로} 아이템이 상대보다 한 단계 앞서 있는 것 같고요.'], cloud: ['{p}, 골드 제일 많아요! {c} 템 보세요, 상대보다 훨씬 빨라요!'] },
  });
  Object.assign(Lines.L, {
    startBig: { who: 'cast',
      jin: ['{ev}. {Bs} 대 {Rs}. {set}. 시작합니다.', '{ev}, {set}입니다. 경기 보시죠.'],
      castle: ['자, {ev}입니다. 이 무대까지 오는 길, 어느 팀에게도 쉽지 않았습니다. 이제 남은 건 단 하나의 승부. {B:과} {R}의 {set}, 경기 만나 보겠습니다.', '자, {ev}. 수많은 팀이 이 자리를 꿈꿨고, 지금 여기 서 있는 건 두 팀뿐입니다. {Bs} 블루, {Rs} 레드. {set}, 시작합니다.'] },
    stakeDecider: { who: 'cast',
      jin: ['마지막입니다. {set}. 이기면 올라갑니다.', '풀세트. 풀세트입니다. 한 세트에 다 걸렸습니다.'],
      castle: ['자, 마지막 {set}입니다. 여기서 이기는 팀만 다음 무대로 갑니다.', '자, 풀세트까지 왔습니다. 모든 것이 이 한 세트에 걸려 있습니다.'] },
    startRank: { who: 'anal',
      all: ['순위표를 보시면 {a:이} {ar}위, {b:이} {br}위예요. 오늘 결과에 따라 순위가 꽤 흔들릴 수 있을 것 같고요.', '{a} {ar}위, {b} {br}위의 맞대결입니다. 양 팀 서로에게 정말 중요한 경기로 보입니다.'],
      cloud: ['{a} {ar}위, {b} {br}위! 오늘 이거 지면 순위 확 떨어져요!', '{ar}위 대 {br}위! 서로 \'얘네는 잡아야 돼\' 이런 경기예요!'] },
    startStreak: { who: 'anal',
      all: ['{t:은} 이번 대회 {n}연승 중이에요. 그 흐름을 이어 갈 수 있을지가 관전 포인트라고 보시면 될 것 같습니다.'],
      cloud: ['{t}, {n}연승 중이에요! 지금 분위기 진짜 좋거든요!'] },

    predict: { who: 'hype', all: ['여기서 {p} 딜각 나왔어요!', '{t}, 가야 돼요, 가야 돼요! {p} 각 나왔어요!', '이거 {t:이} 이겨요! {p}, 지금이야!', '{p}, 그냥 가요, 그냥 가요!'] },
    predictEcho: { who: 'cast', jin: ['{p}! {p}! 각 나왔습니다!'], castle: ['{p}, 각 나왔습니다!', '네, {p}! 각이 보입니다!'] },
    predictHit: { who: 'anal',
      all: ['저희가 말하기 무섭게 바로 {t:이} 쏟아부었네요. 딱 그 각이었던 것 같습니다.'],
      cloud: ['봤죠? 봤죠? 말하자마자 {t}, 그대로 쏟아부어요!', '제가 뭐랬어요! {t}, 그 각 그대로예요!'] },
    predictMiss: { who: 'hype', all: ['어? 이걸 {t:이} 받아쳐요? 저 틀렸어요!', '아, 제 예측 틀렸어요! {t}, 이걸 이겨요?'] },

    crisisPre: { who: 'hype', all: ['{d}, 이거 무섭지 않나요? 어떻게 되죠? 어떻게 되죠?', '어떻게 되죠, 어떻게 되죠? 저 무서워요, 진짜!'] },
    crisisCast: { who: 'cast', jin: ['어디까지 가겠습니까! 어디까지!', '끝까지! 끝까지! 끝까지!'], castle: ['자, {d}의 본진이 흔들립니다! 버틸 수 있나요?', '{d}, 막을 수 있나요?'] },
    crisisPost: { who: 'anal',
      all: ['{d} 입장에서는 웨이브부터 정리해야 할 것 같아요. 부활까지 {s}초 정도 버텨야 하거든요.'],
      cloud: ['{s}초! 웨이브 오거든요, 웨이브 오거든요! {p:이} 해야 돼요!', '{d}, {p}! 네가 해야 돼, 네가! {s}초만 버텨!'] },

    fbTail: { who: 'anal',
      all: ['{k:이} 첫 킬을 챙기면서 라인전이 조금 편해질 것 같고요.', '첫 킬 골드가 {t} 쪽으로 갑니다. 사실 초반엔 이 골드도 꽤 크거든요.'],
      cloud: ['{v}, 아 이건 아파요! {k} 이제 신났어요!', '{k}, 첫 킬! 이제 라인전 그냥 자기 거예요!'] },
    bountyOn: { who: 'anal',
      all: ['{p}에게 현상금이 붙었어요. 지금 잡으면 {v}골드가 나오는 것 같고요.'],
      cloud: ['현상금 활성화! {p} 잡으면 {v}골드예요! 끊어 보자, 끊어 보자!'] },
    shutdown: { who: 'cast', jin: ['현상금! {k}! {v}, {g}골드!'], castle: ['{v}의 현상금, {g}골드! {k:이} 챙깁니다!', '{k:이} {v:을} 잡아내면서 현상금 {g}골드를 가져갑니다!'] },
    shutout: { who: 'cast', jin: ['{t}, 1킬이 없습니다. {a} 대 0입니다. {a} 대 0.'], castle: ['천하의 {t:이} 지금 1킬을 못 먹고 있습니다. {a} 대 0입니다.', '자, {t:이} 아직 1킬도 내지 못하고 있습니다. {w} {a}킬, {t} 0킬.'] },
    shutoutHype: { who: 'hype', all: ['이러면 {n} 대 0 나올 것 같은데요?', '{t}, 뭐라도 해야 돼요! 이대로면 {n} 대 0이에요!'] },
    shutout2: { who: 'cast', jin: ['{a} 대 0. 아직도 0. {t}.'], castle: ['{a} 대 0. {t:이} 아무것도 하지 못하고 있습니다.'] },
    streakRisk: { who: 'cast', jin: ['{t}의 {n}연승. 깨지기 직전입니다. 직전.'], castle: ['{t}의 {n}연승 행진, 깨지기 일보 직전입니다.'] },
    stealWhy: { who: 'anal',
      all: ['이 장면까지만 보면 {o:은} 당연히 {t} 거거든요. {t} 벤치는 어떤 모습이었을까요.', '딱딱 잘 정리했는데요, 결과는 {o:을} 뺏긴 겁니다. {t} 입장에서는 정말 허탈할 것 같아요.'],
      cloud: ['{t}, 이거 다 먹은 거였잖아요! 지금 벤치 머리 감싸고 있을 거예요!'] },

    nexusSum: { who: 'cast',
      jin: ['{m}분. {W}, 승리. 그렇습니다.', '{W}, {m}분 만에 끝냅니다. {L}, 여기까지.'],
      castle: ['{m}분의 결전. {W}에게 필요했던 건 한 걸음, {L:은} 한 걸음만 실수해도 끝나는 게임이었습니다.', '{m}분의 결전이 끝났습니다. {W:은} 끝까지 침착했고, {L:은} 끝내 실마리를 찾지 못했습니다.', '외줄 타기에서 먼저 미끄러진 쪽은 {L}. {W}, {m}분 만에 승리합니다.'] },
    setNext: { who: 'cast',
      jin: ['그렇습니다. {a} 대 {b}입니다. 현재.', '{a} 대 {b}. {n}세트, 곧 이어집니다.'],
      castle: ['{W:이} 가져가면서 세트 스코어 {a} 대 {b}. 잠시 후 {n}세트로 돌아오겠습니다.', '자, {a} 대 {b}. 이 기세를 이어 {n}세트까지 가져올 수 있을지 함께 지켜보시죠.'] },
    matchPoint: { who: 'cast', jin: ['매치 포인트. {W}, 한 세트 남았습니다.'], castle: ['{W}, 한 세트만 더 이기면 되는 매치 포인트에 도달합니다.'] },
    seriesBig: { who: 'cast',
      jin: ['{T:이} 이 길고 긴 이야기를 {w} 대 {l}의 승리로 완성시킵니다! {T}!', '{T}! {w} 대 {l}! {ev}, {T:이} 끝냅니다!'],
      castle: ['넥서스가 무너집니다. 수없이 넘어지고, 다시 일어섰던 {T}. 하지만 이제 이야기할 수 있습니다. {T:이} {w} 대 {l:으로} {ev}의 주인공이 됩니다.', '시간이 멈춥니다. 하나둘씩 멈추면서 넥서스가 파괴됩니다. {T}, {w} 대 {l}. 이 무대의 마지막 장을 직접 써 내려갑니다.'] },
    stompEnd: { who: 'hype', all: ['그야말로 초초 압승이에요! {L}, 아무것도 못 했어요!', '{L:이} 뭘 하기도 전에 끝났어요! {W}, 오늘 진짜 무서웠어요!'] },
    calmEnd: { who: 'anal',
      all: ['정말 잔잔하게 흘러가다가, 결국 {W:이} 운영으로 가져간 경기였던 것 같습니다.'],
      cloud: ['조용하다, 조용하다 하다가 {W:이} 그냥 가져가요! 이런 게 더 무서운 거예요!'] },
  });
  const ch = (g: Game, p: number) => g.tr() < p;
  // 경기 성격: 이벤트 종류 · 시리즈 상황 · 정규 시즌 순위 · 이번 대회 연승
  const tone = (g: Game) => {
    if (g.tone) return g.tone;
    const T: Dict = g.tone = { big: false, decider: false, ev: '', rank: null, streak: {} };
    try {
      const ser = g.S && g.S.series; if (!ser || typeof Schedule === 'undefined' || !Schedule.all) return T;
      const m0 = Schedule.all.find((x: ScheduledMatch) => x.id === ser.key), ev = m0 && Schedule.eventOf(m0); if (!ev) return T;
      T.big = ev.kind === 'playoffs' || ev.kind === 'intl';
      T.final = /결승|final/i.test(JSON.stringify(m0));
      T.ev = (ev.short || ev.name || '') + (T.final ? ' 결승' : '');
      const sc = Season.seriesScore(ser), bo = ser.bo || 1, vals = Object.values(sc);
      T.decider = bo > 1 && vals.length === 2 && vals.every((v: any) => v === Math.floor(bo / 2));
      const ids = { B: g.side.B!.t.id, R: g.side.R!.t.id };
      const ms = Season.evMatches(ev.id).filter((m: ScheduledMatch) => !m.dead && Season.rec(m) && m.t < m0.t).sort((a: ScheduledMatch, b: ScheduledMatch) => (a.t < b.t ? -1 : 1));
      if (ev.kind === 'regular' && ms.length >= 4) {
        const ord = Season.standings(ms, ev.league === 'INTL' ? null : ev.league), r = (k: string) => ord.indexOf((ids as Dict)[k]) + 1;
        if (r('B') && r('R')) T.rank = { B: r('B'), R: r('R') };
      }
      ['B', 'R'].forEach((k) => {
        let n = 0;
        for (const m of ms.slice().reverse()) {
          const pr = Season.pair(m); if (!pr.includes((ids as Dict)[k])) continue;
          const won = pr[Season.rec(m).w - 1] === (ids as Dict)[k]; if (!won) break; n++;
        }
        T.streak[k] = n;
      });
    } catch (e) { /* 일정 데이터가 없는 경기(친선 · 테스트)는 기본 톤 */ }
    return T;
  };
  // 세트 끝: 넥서스 콜 → 총평 → 스코어 · 다음 세트 (시리즈를 끝내는 큰 경기는 독백)
  function endTalk(this: any, g: Game, key: string, v: any) {
    const T = S.tone(g), k = g.over.win, o = this.other(k), W = g.side[k]!.t.short, L = g.side[o]!.t.short, m = Math.max(1, Math.round(g.t / 60));
    const kw = g.side[k]!.kills, kl = g.side[o]!.kills;
    let t;
    if (key === 'series' && T.big && T.ev) t = this.line2(g, 'seriesBig', { ...v, ev: T.ev });
    else t = this.line2(g, key, v);
    if (key === 'nexus' || !T.big) if (ch(g, .65)) this.line2(g, 'nexusSum', { W, L, m });
    if (kl <= 3 && kw >= 15) this.line2(g, 'stompEnd', { W, L });
    else if (kw + kl <= 14 && m >= 28 && ch(g, .7)) this.line2(g, 'calmEnd', { W });
    const ser = g.S && g.S.series;
    if (key === 'nexus' && ser && (ser.bo || 1) > 1 && typeof Season !== 'undefined') {
      const sc = Season.seriesScore(ser), a = (sc[g.side[k]!.t.id] || 0) + 1, b = sc[g.side[o]!.t.id] || 0, need = Math.ceil(ser.bo / 2), n = a + b + 1;
      this.line2(g, 'setNext', { W, a, b, n });
      if (a === need - 1) this.line2(g, 'matchPoint', { W });
    }
    return t;
  }
  return part({
    // ---- commentary2.js: 조용할 때 실제 숫자로 (filler2 = commentary3가 감싸는 판) ----
    // 조용할 때 하는 말: 실제 숫자로. 말했으면 true
    statTalk(g: Game, m: number) {
      const S = (g.stat ||= {}), C: any[] = [], p2 = (p: MatchPlayer) => p.name;
      ['B', 'R'].forEach((k) => {
        g.pl.filter((p: MatchPlayer) => p.side === k && p.k >= 4 && p.d === 0 && m >= 12 && !(S.nd || {})[p.name]).forEach((p: MatchPlayer) => C.push(['noDeath', { p: p2(p), k: p.k }, () => { (S.nd ||= {})[p.name] = 1; }]));
      });
      if (m >= 15 && (!S.dmgT || g.t - S.dmgT > 600)) { const p = g.pl.slice().sort((a, b) => (b.dmg || 0) - (a.dmg || 0))[0]; if (p && p.dmg > 6000) C.push(['dmgLead', { p: p.name, c: this.cn(p), d: p.dmg >= 10000 ? (p.dmg / 10000).toFixed(1) + '만' : Math.round(p.dmg / 1000) + '천' }, () => { S.dmgT = g.t; }]); }
      if (m >= 14 && (!S.wardT || g.t - S.wardT > 480)) { const w = g.wards || [], a = w.filter((x: any) => x.side === 'B').length, b = w.filter((x: any) => x.side === 'R').length; if (Math.abs(a - b) >= 4) C.push(['wardGap', { a, b, t: g.side[a > b ? 'B' : 'R']!.t.short }, () => { S.wardT = g.t; }]); }
      { const a = g.side.B!.drag.length, b = g.side.R!.drag.length, key = a + ':' + b; if (Math.max(a, b) >= 2 && a !== b && Math.max(a, b) < 4 && S.drag !== key && !this.elder(g)) C.push(['dragRace', { a, b, t: g.side[a > b ? 'B' : 'R']!.t.short, n: 4 - Math.max(a, b) }, () => { S.drag = key; }]); }
      if (m >= 18 && (!S.goldT || g.t - S.goldT > 720)) { const p = g.pl.slice().sort((a, b) => b.gold - a.gold)[0]; if (p) C.push(['goldPlayer', { p: p.name, c: this.cn(p) }, () => { S.goldT = g.t; }]); }
      if (m < 12) { const lp = g.pl.filter((p: MatchPlayer) => p.side === 'B' && p.role !== 'JGL' && p.role !== 'SUP').sort((a, b) => Math.abs(b.mu.gd) - Math.abs(a.mu.gd))[0], o = lp && g.pl.find((q: MatchPlayer) => q.side === 'R' && q.role === lp.role);
        if (lp && Math.abs(lp.mu.gd) > 40 && !(S.cs || {})[lp.role]) C.push(['csLead', { role: G.ROLE_KO[lp.role], p: lp.mu.gd > 0 ? lp.name : o!.name }, () => { (S.cs ||= {})[lp.role] = 1; }]); }
      if (!C.length) return false;
      const [key, v, done] = C[Math.floor(g.tr() * C.length)];
      if (this.line(g, key, v)) { done(); return true; }
      return false;
    },
    // 흐름 해설: 3분 사이 격차 급변(역전 · 추격)은 언제든, 나머지는 조용할 때만
    filler2(g: Game, m: number) {
      if (g.t % 60 === 0) {
        (g.leadHist ||= []).push(this.lead(g, 'B'));
        const h = g.leadHist, now = h[h.length - 1], before = h[h.length - 4];
        if (before != null && Math.abs(before) > 3000) {
          const k = before > 0 ? 'B' : 'R', o = this.other(k), ks = g.side[k]!.t.short, os = g.side[o]!.t.short, cur = k === 'B' ? now : -now, was = Math.abs(before);
          if (cur < 0) { this.line(g, 'leadFlip', { t: os }); g.leadHist = [now]; return; }
          if (was - cur > 2500) { this.line(g, 'leadCut', { t: ks, was: (was / 1000).toFixed(1), cur: (cur / 1000).toFixed(1) }); g.leadHist = [now]; return; }
        }
      }
      if (g.t % 30 || g.over) return;
      const last = g.comm[g.comm.length - 1], quiet = !last || g.t - last.t >= 35;
      const dg = this.lead(g, 'B'), s = g.side[dg > 0 ? 'B' : 'R'], lastL = g.leadSaid;
      const big = Math.abs(dg) > 3000 && (lastL == null || Math.sign(lastL) !== Math.sign(dg) || Math.abs(dg - lastL) >= 2500);
      if (big && g.t % 90 === 0) { g.leadSaid = dg; return this.line(g, m > 25 ? 'leadBigLate' : 'leadBig', { t: s!.t.short, o: g.side[dg > 0 ? 'R' : 'B']!.t.short, gk: (Math.abs(dg) / 1000).toFixed(1) }); }
      if (!quiet) return;
      const ultDown = (k: string) => g.pl.filter((p: MatchPlayer) => p.side === k && !p.dead && p.lvl >= 6 && (p.ultAt || 0) > g.t).length, uB = ultDown('B'), uR = ultDown('R');
      if (m >= 8 && Math.abs(uB - uR) >= 2 && g.tr() < .5) { const dn = uB > uR ? 'B' : 'R'; return this.line(g, 'ultTurn', { d: g.side[dn]!.t.short, n: Math.max(uB, uR), u: g.side[this.other(dn)]!.t.short }); }
      if (this.statTalk(g, m)) return;
      if (m < 10) { if ((g.earlyN || 0) < 2 && g.t >= 150) { g.earlyN = (g.earlyN || 0) + 1; this.line(g, 'early'); } return; }   // 라인전 일반론은 한 경기 두 번까지
      if (g.tr() < .5) this.flow(g, m);
      else if (m >= 20 && !g.fights.length && !(g.lateSaid)) { g.lateSaid = 1; Math.abs(dg) < 3000 ? this.line(g, 'lateClose') : this.line(g, 'lateBig', { t: s!.t.short, o: g.side[dg > 0 ? 'R' : 'B']!.t.short }); }
    },
    // 운영 해설: 크게 뒤진 팀에는 '적극적으로 싸운다'를 붙이지 않고, 아무 데나 붙는 일반론(사이드 · 시야)은 뺐다
    flow(g: Game, m: number) {
      const out: any = [];
      ['B', 'R'].forEach((k) => {
        const s = g.side[k], t = s!.t.short, top = g.pl.find((p: MatchPlayer) => p.side === k && p.role === 'TOP'), bot = g.pl.find((p: MatchPlayer) => p.side === k && p.role === 'BOT'), o = g.side[this.other(k)], ld = this.lead(g, k);
        if (s!.ins.setup === '131' && !top!.dead && !bot!.dead) out.push(['split131', { t, a: top!.name, b: bot!.name }]);
        if (s!.ins.setup === 'five' && m >= 18) out.push(['five', { t }]);
        if (top!.tac === 'split' && !top!.dead && ld > -4000) out.push(['topSplit', { p: top!.name }]);
        if (s!.comp.late - o!.comp.late > .12 && ld < 2000 && ld > -6000) out.push(['lateComp', { t }]);
        if (s!.comp.early - o!.comp.early > .12 && m >= 18 && ld < 2000) out.push(['earlyStall', { t }]);
        if (s!.ins.vision === 'deep' && ld > -3000) out.push(['deepWard', { t }]);
        if (s!.ins.aggr === 'aggr' && ld > -2500) out.push(['aggr', { t }]);
        const carry = g.pl.filter((p: MatchPlayer) => p.side === k && this.isCarry(p)).sort((a, b) => b.gold - a.gold)[0];
        if (carry && carry.k >= 4 && carry.d <= 1 && !(g.fedSaid || {})[carry.name]) out.push(['fed', { p: carry.name, k: carry.k, d: carry.d, c: this.cn(carry) }]);
      });
      const fresh: any = out.filter(([k, v]: any) => !(g.said || {})[this.lt(g, k, v)]); if (!fresh.length) return;
      const [key, v] = this.pick(g, fresh);
      if (key === 'fed') (g.fedSaid ||= {})[v.p] = 1;
      this.line(g, key, v);
    },
    // ---- commentary2.js: 작은 싸움은 선수 이름으로 · 앞뒤 안 맞는 말 막기 ----
    // 작은 싸움은 선수 이름으로
    fightEnd(g: Game, f: Fight) { g._fx = f; try { return ((g: Game, f: Fight) => {
      g.pl.forEach((p: MatchPlayer) => { if (p.fled === f.id) p.fled = 0; });
      const nB = f.kills.B, nR = f.kills.R;
      const aB = this.alive(g, 'B').filter((p: MatchPlayer) => this.dist(p.pos, f.at) < f.r + 6).length, aR = this.alive(g, 'R').filter((p: MatchPlayer) => this.dist(p.pos, f.at) < f.r + 6).length;
      const wk = nB !== nR ? (nB > nR ? 'B' : 'R') : aB !== aR ? (aB > aR ? 'B' : 'R') : g.r() < .5 ? 'B' : 'R';
      const ace = (nB || nR) && this.alive(g, this.other(wk)).length === 0;
      const res = { wk, n: f.kills[wk], t: f.kills[this.other(wk)], ace, big: f.size >= 6, size: f.size, at: f.at };
      // 이긴 쪽이 숫자가 남으면 가장 가까운 라인으로 밀고 들어간다
      const wl = this.alive(g, wk).filter((p: MatchPlayer) => this.dist(p.pos, f.at) < 30).length, deadL = g.pl.filter((p: MatchPlayer) => p.side !== wk && p.dead).length;
      if (wl >= 3 && deadL >= 2 && this.min(g) >= 10) { const lane = ['top', 'mid', 'bot'].sort((a, b) => this.distLane(f.at, a) - this.distLane(f.at, b))[0]; g.side[wk]!.push = { lane, until: g.t + (ace ? 110 : 70) }; }
      if (f.onEnd) f.onEnd(res); else this.sayFight(g, res, f.where);
      this.sayWhy(g, f, res);
      if (f.size >= 6 && res.n + res.t >= 2 && g.tr() < .25) this.line(g, 'killScore', { Bs: g.side.B!.t.short, bk: g.side.B!.kills, Rs: g.side.R!.t.short, rk: g.side.R!.kills });
      if (f.dang && !f.dang.dead && f.dang.fled !== f.id && g.tr() < .7) this.line(g, 'survived', { p: f.dang.name });
      // 궁극기 장면: 그 싸움에서 가장 많이 잡은 선수
      const star = f.kb && [...f.kb.entries()].filter(([p]: any) => p.side === wk).sort((a: any, b: any) => b[1] - a[1])[0];
      if (star && star[1] >= 2 && g.tr() < .8) {
        const [p] = star, R = this.rName(p);
        this.line(g, res.big ? 'mvpBig' : 'mvpSmall', { p: p.name, c: this.cn(p), u: R });
        if (res.big && g.tr() < .45) this.line(g, 'mvpHype', { p: p.name, u: R });
      }
    })(g, f); } finally { g._fx = null; } },
    sayFight2(g: Game, res: any, where: string | null) {
      const f = g._fx || (res && res.at ? { t0: g.t - 15, at: res.at } : null);   // 싸움 객체 없이 결과만 오는 경우: 그 자리 근처 최근 15초 킬
      if (res && f && !res.ace && !(res.big && res.n + res.t >= 3) && res.n + res.t >= 1 && res.n + res.t <= 2) {
        const ks = g.kills.filter((x: any) => x.t >= f.t0 && (!f.mem || f.mem.has(x.v) || Sim.dist(x.at, f.at) < 20));
        if (ks.length === 1) { const x = ks[0]; return this.line(g, where ? 'kill1At' : 'kill1', { k: x.k.name, v: x.v.name, where }); }
        if (ks.length === 2 && ks[0].k.side !== ks[1].k.side) return this.line(g, 'trade11', { k1: ks[0].k.name, v1: ks[0].v.name, k2: ks[1].k.name, v2: ks[1].v.name });
        if (ks.length === 2) return this.line(g, 'kill2', { t: g.side[ks[0].k.side]!.t.short, v1: ks[0].v.name, v2: ks[1].v.name });
      }
      return ((g: Game, f: any, where: string | null) => {
      if (!f) return;
      const ws = g.side[f.wk]!.t.short;
      if (!f.n && !f.t) { if (f.size >= 4 && g.tr() < .4) this.line(g, 'fightNone', { where: where ? where + '에서 ' : '' }); return; }
      if (f.ace) {
        this.line(g, 'ace', { t: ws });
        // 억제기가 깨진 채로 전멸하면 본진이 빈다: 경기가 끝날 수 있는 위기
        const ls = g.side[this.other(f.wk)];
        if (Object.values(ls!.inhib).some((v: any) => !v) && this.min(g) >= 20) this.crisis(g, 'baseOpenAce', { d: ls!.t.short }); else this.line(g, 'aceHype');
      }
      // '대규모 교전'은 킬이 4개 이상 오간 한타에만 (킬 2~3개짜리에 붙던 문제)
      else if (f.big && f.n + f.t >= 4) (f.n === f.t ? this.line(g, 'bigTrade', { n: f.n }) : this.line(g, f.n - f.t >= 3 ? 'bigWin' : 'bigEdge', { t: ws, n: f.n, l: f.t }));
      else if (f.big && f.n + f.t >= 3) this.line(g, f.n === f.t ? 'bigTrade' : f.n - f.t >= 3 ? 'bigWin' : 'bigEdge', { t: ws, n: f.n, l: f.t });
      else if (where === '정글' && f.n && !f.t && f.size <= 4 && g.tr() < .6) this.line(g, 'jungleCut', { l: g.side[this.other(f.wk)]!.t.short });
      else if (where) this.line(g, !f.t ? 'fightWin' : f.n === f.t ? 'fightTrade' : 'fightEdge', { where, t: ws, n: f.n, l: f.t });
    })(g, res, where);
    },
    // 크게 뒤진 팀에는 '포탑 무시하고 밀어요'를 붙이지 않는다
    line2(g: Game, key: string, v: any) {
      if (key === 'siegeDive' && v && v.t) { const k = g.side.B!.t.short === v.t ? 'B' : 'R'; if (this.lead(g, k) < -3000) return null; }
      return ((g: Game, key: string, v: any) => { const who = Lines.voice(g, key), t = Lines.text(g, key, v, who); if (t) { this.say(g, who, t); if (Lines.L[key].who === 'anal') g.lastAn = who; } return t; })(g, key, v);
    },
    // 해설이 같은 선수 얘기를 3초 안에 두 번 하지 않는다 (갱킹 계획 + 갱킹 각 같은 겹침)
    say(g: Game, who: string, text: string) {
      const last = g.comm[g.comm.length - 1];
      const an = (w: string) => w === 'anal' || w === 'hype';   // 해설 두 명 (왕자 · 구름)
      if (an(who) && last && an(last.who) && g.t - last.t <= 3 && g.pl.some((p: MatchPlayer) => p.name.length >= 2 && text.includes(p.name) && last.text.includes(p.name))) return;
      return ((g: Game, who: string, text: string) => { if (Lines.OFF) return; const S = (g.said ||= {}), n = S[text] || 0, last = (g.saidT ||= {})[text]; if (n >= (who === 'cast' ? 2 : 1) || (last != null && g.t - last < 90)) return; S[text] = n + 1; g.saidT[text] = g.t; g.comm.push({ t: g.t, who, text, by: this.voice(g, who), key: g.ltKey || null }); g.ltKey = null; })(g, who, text);
    },
    // ---- commentary3.js ----
    tone,

    line(g: Game, key: string, v: Dict = {}) {
      if (key === 'start') {
        const T = S.tone(g), set = v.set;
        const t = T.big && T.ev ? this.line2(g, 'startBig', { ...v, ev: T.ev }) : this.line2(g, key, v);
        if (T.decider) this.line2(g, 'stakeDecider', { set });
        else if (T.rank && ch(g, .7)) this.line2(g, 'startRank', { a: v.Bs, ar: T.rank.B, b: v.Rs, br: T.rank.R });
        const sk = ['B', 'R'].filter((k) => (T.streak[k] || 0) >= 3).sort((a, b) => T.streak[b] - T.streak[a])[0];
        if (sk) this.line2(g, 'startStreak', { t: g.side[sk]!.t.short, n: T.streak[sk] });
        return t;
      }
      if ((key === 'nexus' || key === 'series') && g.over) return endTalk.call(this, g, key, v);
      if (key === 'steal') g._steal = v;
      const t = this.line2(g, key, v);
      if (key === 'stealHype' && g._steal) {
        const th = g.pl.find((p: MatchPlayer) => p.name === g._steal.p);
        if (th && ch(g, .8)) this.line(g, 'stealWhy', { o: g._steal.o, t: g.side[this.other(th.side)]!.t.short });
        g._steal = null;
      }
      return t;
    },


    // 예측 콜: 한타가 열리면 구름 해설이 먼저 외치고, 캐스터가 받는다
    sayOpen(g: Game, f: Fight, A: MatchPlayer[], Bp: MatchPlayer[]) {
      const r = ((g: Game, f: Fight, A: MatchPlayer[], Bp: MatchPlayer[]) => {
      const where = f.where ? f.where + '에서 ' : '', all = [...A, ...Bp], E = (k: string) => { const ps = k === 'B' ? Bp : A; return [ps.reduce((a: number, p: MatchPlayer) => a + p.pos[0], 0) / ps.length, ps.reduce((a: number, p: MatchPlayer) => a + p.pos[1], 0) / ps.length]; };
      const ini = all.filter((p: MatchPlayer) => p.kind === 'tank' || p.kind === 'dive').sort((a: MatchPlayer, b: MatchPlayer) => this.dist(a.pos, E(a.side)) - this.dist(b.pos, E(b.side)))[0];
      const nm = f.size >= 7 ? '한타가' : '교전이';
      const cn = ini && this.cn(ini);
      (ini ? this.line(g, 'fightOpen', { where, nm: nm.slice(0, 2), p: ini.name }) : this.line(g, 'fightPoke', { where }));
      if (A.length === Bp.length || Math.max(A.length, Bp.length) < 4) return;   // 3대2 같은 작은 싸움은 인원 설명을 하지 않는다
      const big = A.length > Bp.length ? 'B' : 'R', small = this.other(big), ins = small === 'B' ? A : Bp;
      const ms = g.pl.filter((p: MatchPlayer) => p.side === small && !ins.includes(p));
      if (ms.length && g.tr() < .55 && g.t - (g.outT ?? -999) > 120 && (g.outT = g.t)) this.reply(g, 'outnumber', { big: g.side[big]!.t.short, small: g.side[small]!.t.short, n1: Math.max(A.length, Bp.length), n2: Math.min(A.length, Bp.length), miss: ms.map((p: MatchPlayer) => p.name).join(' · ') });
    })(g, f, A, Bp);
      if (A.length + Bp.length < 5 || g.t - (g.predT ?? -999) < 120 || !ch(g, .55)) return r;
      const d = this.tpow(g, 'B', A) - this.tpow(g, 'R', Bp) + (A.length - Bp.length) * 6;
      if (Math.abs(d) < 5) return r;
      const k = d > 0 ? 'B' : 'R', ps = (k === 'B' ? A : Bp).filter((p: MatchPlayer) => !p.dead).sort((a: MatchPlayer, b: MatchPlayer) => b.gold - a.gold), p = ps[0];
      if (!p) return r;
      g.predT = g.t; g.pred = { k, t: g.t };
      this.line(g, 'predict', { p: p.name, t: g.side[k]!.t.short });
      if (ch(g, .4)) this.line(g, 'predictEcho', { p: p.name });
      return r;
    },
    sayFight(g: Game, res: any, where: string | null) {
      const r = this.sayFight2(g, res, where), P = g.pred;
      if (P && res && g.t - P.t <= 45 && res.n + res.t >= 2) {
        g.pred = null;
        if (res.wk === P.k && res.n > res.t && ch(g, .5)) this.line(g, 'predictHit', { t: g.side[P.k]!.t.short });
        else if (res.wk !== P.k && res.n > res.t && ch(g, .6)) this.line(g, 'predictMiss', { t: g.side[res.wk]!.t.short });
      }
      return r;
    },

    // 비상: 위협 인식 → 반복 질문 → 캐스터 → 비상 → 해법 찾기
    crisis(g: Game, key: string, v: any) {
      if ((g.bisang || 0) >= 2) return;
      this.line(g, 'crisisPre', v);
      this.line(g, 'crisisCast', v);
      ((g: Game, key: string, v: any) => { if ((g.bisang || 0) >= 2) return; g.bisang = (g.bisang || 0) + 1; this.line(g, key, v); })(g, key, v);
      const ds = g.side.B!.t.short === v.d ? 'B' : 'R', mine = g.pl.filter((p: MatchPlayer) => p.side === ds);
      const dead = mine.filter((p: MatchPlayer) => p.dead && p.dead > g.t), live = mine.filter((p: MatchPlayer) => !(p.dead && p.dead > g.t));
      const s = dead.length ? Math.max(1, Math.round(Math.min(...dead.map((p: MatchPlayer) => p.dead - g.t)))) : 30;
      const hero = (live.length ? live : mine).slice().sort((a, b) => b.gold - a.gold)[0];
      if (hero && ch(g, .8)) this.line(g, 'crisisPost', { d: v.d, s, p: hero.name });
    },

    // 처치: 퍼스트 블러드 꼬리말 · 현상금 회수 / 활성화 · 무실점 진행
    kill(g: Game, killer: MatchPlayer, victim: MatchPlayer, assists: MatchPlayer[], far: boolean) {
      const dead0 = victim.dead, first = !g.kills.length, bv = Math.min(700, Math.max(0, victim.k - (victim.d + 1) - 1) * 100), d0 = victim.d;
      const r = ((g: Game, killer: MatchPlayer, victim: MatchPlayer, assists: MatchPlayer[] = [], far: boolean = false) => {
      if (victim.dead) return;
      if (this.audit && !far && this.dist(killer.pos, victim.pos) > 22) this.audit.push(`${this.clock(g.t)} 먼 거리 처치 ${killer.name}(${killer.pos.map(Math.round)}) → ${victim.name}(${victim.pos.map(Math.round)})`);
      const first = !g.kills.length;
      victim.baronUntil = 0;   // 죽으면 바론 버프가 사라진다
      Sim3.buffDrop(g, killer, victim);   // 레드 · 블루는 처치한 쪽으로
      victim.dead = g.t + Math.round(Sim3.respawn(g, victim)); victim.d++; victim.hp = 0; victim.recall = 0; victim.jq = []; victim.tpCh = null; victim.hold = null; victim.fled = 0;
      // 처치 골드 (실제 규칙): 300 + 현상금(2킬 이상 앞서 있던 상대부터, 최대 700) + 첫 킬 100. 어시스트는 150을 나눠 갖는다 (예전에는 한 명당 120이라 초반 골드가 실제의 약 2배로 벌어졌다 — 베타 피드백)
      killer.k++; killer.gold += 300 + Math.min(700, Math.max(0, victim.k - victim.d - 1) * 100) + (first ? 100 : 0);
      { const as = assists.filter((a: MatchPlayer) => a !== killer && !a.dead); as.forEach((a: MatchPlayer) => { a.a++; a.gold += Math.max(50, 150 / as.length); }); }
      { const kx = 90 + victim.lvl * 28 + Math.max(0, victim.lvl - killer.lvl) * 35, as = assists.filter((a: MatchPlayer) => a !== killer && !a.dead); this.gainXp(killer, kx); as.forEach((a: MatchPlayer) => this.gainXp(a, kx * .55 / Math.max(1, as.length) + 25)); }   // 처치 경험치 (레벨이 높은 상대일수록)
      g.side[killer.side]!.kills++;
      g.kills.push({ t: g.t, k: killer, v: victim, at: [...victim.pos] });
      g.feed.push({ t: g.t, killer, victim, first });
      if (first) this.line(g, 'firstBlood', { k: killer.name, v: victim.name, t: g.side[killer.side]!.t.short });
    })(g, killer, victim, assists, far);
      if (dead0 || victim.d === d0) return r;
      const m = this.min(g);
      if (first && ch(g, .55)) this.line(g, 'fbTail', { k: killer.name, v: victim.name, t: g.side[killer.side]!.t.short });
      if (bv >= 400 && ch(g, .8)) this.line(g, 'shutdown', { k: killer.name, v: victim.name, g: bv });
      const kb = Math.min(700, Math.max(0, killer.k - killer.d - 1) * 100), on = (g.btyOn ||= {});
      if (kb >= 300 && !on[killer.name] && ch(g, .6)) { on[killer.name] = 1; this.line(g, 'bountyOn', { p: killer.name, v: kb }); }
      const ks = killer.side, os = this.other(ks), a = g.side[ks]!.kills;
      if (g.side[os]!.kills === 0 && m >= 11) {
        const ws = g.side[ks]!.t.short, ls = g.side[os]!.t.short;
        if (a >= 7 && !g.shut1) { g.shut1 = 1; this.line(g, 'shutout', { t: ls, a, w: ws }); if (ch(g, .7)) this.line(g, 'shutoutHype', { t: ls, n: Math.max(a + 5, Math.ceil(a * 1.8 / 5) * 5) }); }
        else if (a >= 14 && !g.shut2) { g.shut2 = 1; this.line(g, 'shutout2', { t: ls, a }); }
      }
      return r;
    },

    // 연승 기록 위기: 연승 중인 팀이 크게 지고 있을 때 한 번
    filler(g: Game, m: number) {
      const r = this.filler2(g, m);
      if (g.t % 60 === 0 && m >= 18 && !g.over && !g.strSaid) {
        const T = S.tone(g);
        for (const k of ['B', 'R']) if ((T.streak[k] || 0) >= 3 && this.lead(g, k) < -6000) { g.strSaid = 1; this.line(g, 'streakRisk', { t: g.side[k]!.t.short, n: T.streak[k] }); break; }
      }
      return r;
    },
  });
};
