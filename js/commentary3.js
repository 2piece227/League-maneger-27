// 중계 (2026-12 개편): 실제 LCK 중계처럼 한 장면을 한 줄이 아니라 '묶음'으로 말한다.
//   - 경기 성격: 큰 경기(플레이오프 · 국제전) / 풀세트 / 정규 시즌 순위 · 연승을 시작 멘트에 붙인다
//   - 예측 콜: 한타가 열리면 구름 해설이 결과보다 먼저 외치고(predict) 캐스터가 받는다. 맞으면 "말하기 무섭게", 틀리면 솔직하게
//   - 비상: 위협 인식 → 반복 질문 → 캐스터 → "비상" → 해법 찾기(부활 시간 · 누가 해야 하나)
//   - 스틸 뒤 정리, 퍼스트 블러드 꼬리말, 현상금 활성화 · 회수, 무실점 진행, 연승 기록 위기
//   - 세트 끝: 넥서스 콜 → 한 줄 총평 → 세트 스코어 · 다음 세트 / 큰 경기 시리즈는 독백 / 압승 · 잔잔한 경기 마무리
// 대사는 아래 Object.assign(Lines.L, …) 블록에 있다 (js/lines.js와 같은 규칙).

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

(() => {
  const S = Sim, ch = (g, p) => g.r() < p;
  // 경기 성격: 이벤트 종류 · 시리즈 상황 · 정규 시즌 순위 · 이번 대회 연승
  const tone = g => {
    if (g.tone) return g.tone;
    const T = g.tone = { big: false, decider: false, ev: '', rank: null, streak: {} };
    try {
      const ser = g.S && g.S.series; if (!ser || typeof Schedule === 'undefined' || !Schedule.all) return T;
      const m0 = Schedule.all.find(x => x.id === ser.key), ev = m0 && Schedule.eventOf(m0); if (!ev) return T;
      T.big = ev.kind === 'playoffs' || ev.kind === 'intl';
      T.final = /결승|final/i.test(JSON.stringify(m0));
      T.ev = (ev.short || ev.name || '') + (T.final ? ' 결승' : '');
      const sc = Season.seriesScore(ser), bo = ser.bo || 1, vals = Object.values(sc);
      T.decider = bo > 1 && vals.length === 2 && vals.every(v => v === Math.floor(bo / 2));
      const ids = { B: g.side.B.t.id, R: g.side.R.t.id };
      const ms = Season.evMatches(ev.id).filter(m => !m.dead && Season.rec(m) && m.t < m0.t).sort((a, b) => (a.t < b.t ? -1 : 1));
      if (ev.kind === 'regular' && ms.length >= 4) {
        const ord = Season.standings(ms, ev.league === 'INTL' ? null : ev.league), r = k => ord.indexOf(ids[k]) + 1;
        if (r('B') && r('R')) T.rank = { B: r('B'), R: r('R') };
      }
      ['B', 'R'].forEach(k => {
        let n = 0;
        for (const m of ms.slice().reverse()) {
          const pr = Season.pair(m); if (!pr.includes(ids[k])) continue;
          const won = pr[Season.rec(m).w - 1] === ids[k]; if (!won) break; n++;
        }
        T.streak[k] = n;
      });
    } catch (e) { /* 일정 데이터가 없는 경기(친선 · 테스트)는 기본 톤 */ }
    return T;
  };
  S.tone = tone;

  const line0 = S.line;
  S.line = function (g, key, v = {}) {
    if (key === 'start') {
      const T = S.tone(g), set = v.set;
      const t = T.big && T.ev ? line0.call(this, g, 'startBig', { ...v, ev: T.ev }) : line0.call(this, g, key, v);
      if (T.decider) line0.call(this, g, 'stakeDecider', { set });
      else if (T.rank && ch(g, .7)) line0.call(this, g, 'startRank', { a: v.Bs, ar: T.rank.B, b: v.Rs, br: T.rank.R });
      const sk = ['B', 'R'].filter(k => (T.streak[k] || 0) >= 3).sort((a, b) => T.streak[b] - T.streak[a])[0];
      if (sk) line0.call(this, g, 'startStreak', { t: g.side[sk].t.short, n: T.streak[sk] });
      return t;
    }
    if ((key === 'nexus' || key === 'series') && g.over) return endTalk.call(this, g, key, v);
    if (key === 'steal') g._steal = v;
    const t = line0.call(this, g, key, v);
    if (key === 'stealHype' && g._steal) {
      const th = g.pl.find(p => p.name === g._steal.p);
      if (th && ch(g, .8)) this.line(g, 'stealWhy', { o: g._steal.o, t: g.side[this.other(th.side)].t.short });
      g._steal = null;
    }
    return t;
  };

  // 세트 끝: 넥서스 콜 → 총평 → 스코어 · 다음 세트 (시리즈를 끝내는 큰 경기는 독백)
  function endTalk(g, key, v) {
    const T = S.tone(g), k = g.over.win, o = this.other(k), W = g.side[k].t.short, L = g.side[o].t.short, m = Math.max(1, Math.round(g.t / 60));
    const kw = g.side[k].kills, kl = g.side[o].kills;
    let t;
    if (key === 'series' && T.big && T.ev) t = line0.call(this, g, 'seriesBig', { ...v, ev: T.ev });
    else t = line0.call(this, g, key, v);
    if (key === 'nexus' || !T.big) if (ch(g, .65)) line0.call(this, g, 'nexusSum', { W, L, m });
    if (kl <= 3 && kw >= 15) line0.call(this, g, 'stompEnd', { W, L });
    else if (kw + kl <= 14 && m >= 28 && ch(g, .7)) line0.call(this, g, 'calmEnd', { W });
    const ser = g.S && g.S.series;
    if (key === 'nexus' && ser && (ser.bo || 1) > 1 && typeof Season !== 'undefined') {
      const sc = Season.seriesScore(ser), a = (sc[g.side[k].t.id] || 0) + 1, b = sc[g.side[o].t.id] || 0, need = Math.ceil(ser.bo / 2), n = a + b + 1;
      line0.call(this, g, 'setNext', { W, a, b, n });
      if (a === need - 1) line0.call(this, g, 'matchPoint', { W });
    }
    return t;
  }

  // 예측 콜: 한타가 열리면 구름 해설이 먼저 외치고, 캐스터가 받는다
  const open0 = S.sayOpen;
  S.sayOpen = function (g, f, A, Bp) {
    const r = open0.call(this, g, f, A, Bp);
    if (A.length + Bp.length < 5 || g.t - (g.predT ?? -999) < 120 || !ch(g, .55)) return r;
    const d = this.tpow(g, 'B', A) - this.tpow(g, 'R', Bp) + (A.length - Bp.length) * 6;
    if (Math.abs(d) < 5) return r;
    const k = d > 0 ? 'B' : 'R', ps = (k === 'B' ? A : Bp).filter(p => !p.dead).sort((a, b) => b.gold - a.gold), p = ps[0];
    if (!p) return r;
    g.predT = g.t; g.pred = { k, t: g.t };
    this.line(g, 'predict', { p: p.name, t: g.side[k].t.short });
    if (ch(g, .4)) this.line(g, 'predictEcho', { p: p.name });
    return r;
  };
  const fight0 = S.sayFight;
  S.sayFight = function (g, res, where) {
    const r = fight0.call(this, g, res, where), P = g.pred;
    if (P && res && g.t - P.t <= 45 && res.n + res.t >= 2) {
      g.pred = null;
      if (res.wk === P.k && res.n > res.t && ch(g, .5)) this.line(g, 'predictHit', { t: g.side[P.k].t.short });
      else if (res.wk !== P.k && res.n > res.t && ch(g, .6)) this.line(g, 'predictMiss', { t: g.side[res.wk].t.short });
    }
    return r;
  };

  // 비상: 위협 인식 → 반복 질문 → 캐스터 → 비상 → 해법 찾기
  const crisis0 = S.crisis;
  S.crisis = function (g, key, v) {
    if ((g.bisang || 0) >= 2) return;
    this.line(g, 'crisisPre', v);
    this.line(g, 'crisisCast', v);
    crisis0.call(this, g, key, v);
    const ds = g.side.B.t.short === v.d ? 'B' : 'R', mine = g.pl.filter(p => p.side === ds);
    const dead = mine.filter(p => p.dead && p.dead > g.t), live = mine.filter(p => !(p.dead && p.dead > g.t));
    const s = dead.length ? Math.max(1, Math.round(Math.min(...dead.map(p => p.dead - g.t)))) : 30;
    const hero = (live.length ? live : mine).slice().sort((a, b) => b.gold - a.gold)[0];
    if (hero && ch(g, .8)) this.line(g, 'crisisPost', { d: v.d, s, p: hero.name });
  };

  // 처치: 퍼스트 블러드 꼬리말 · 현상금 회수 / 활성화 · 무실점 진행
  const kill0 = S.kill;
  S.kill = function (g, killer, victim, assists, far) {
    if (victim.dead) return kill0.call(this, g, killer, victim, assists, far);
    const first = !g.kills.length, bv = Math.min(700, Math.max(0, victim.k - (victim.d + 1) - 1) * 100), d0 = victim.d;
    const r = kill0.call(this, g, killer, victim, assists, far);
    if (victim.d === d0) return r;
    const m = this.min(g);
    if (first && ch(g, .55)) this.line(g, 'fbTail', { k: killer.name, v: victim.name, t: g.side[killer.side].t.short });
    if (bv >= 400 && ch(g, .8)) this.line(g, 'shutdown', { k: killer.name, v: victim.name, g: bv });
    const kb = Math.min(700, Math.max(0, killer.k - killer.d - 1) * 100), on = (g.btyOn ||= {});
    if (kb >= 300 && !on[killer.name] && ch(g, .6)) { on[killer.name] = 1; this.line(g, 'bountyOn', { p: killer.name, v: kb }); }
    const ks = killer.side, os = this.other(ks), a = g.side[ks].kills;
    if (g.side[os].kills === 0 && m >= 11) {
      const ws = g.side[ks].t.short, ls = g.side[os].t.short;
      if (a >= 7 && !g.shut1) { g.shut1 = 1; this.line(g, 'shutout', { t: ls, a, w: ws }); if (ch(g, .7)) this.line(g, 'shutoutHype', { t: ls, n: Math.max(a + 5, Math.ceil(a * 1.8 / 5) * 5) }); }
      else if (a >= 14 && !g.shut2) { g.shut2 = 1; this.line(g, 'shutout2', { t: ls, a }); }
    }
    return r;
  };

  // 연승 기록 위기: 연승 중인 팀이 크게 지고 있을 때 한 번
  const filler0 = S.filler;
  S.filler = function (g, m) {
    const r = filler0.call(this, g, m);
    if (g.t % 60 === 0 && m >= 18 && !g.over && !g.strSaid) {
      const T = S.tone(g);
      for (const k of ['B', 'R']) if ((T.streak[k] || 0) >= 3 && this.lead(g, k) < -6000) { g.strSaid = 1; this.line(g, 'streakRisk', { t: g.side[k].t.short, n: T.streak[k] }); break; }
    }
    return r;
  };
})();
