// 밴픽 (옛 js/draftui.js)
import { isSanta } from '../xmas';
import type { DraftState } from '../../draft/types';
import type { Dict } from '../../engine/types';
import type { Player } from '../../types/game';
import { showDone, showDraft, showDraftIntro, showReveal } from '../react';
import { $ } from './env';

export function install(): any {
// 밴픽 화면 (개편): 전용 전체 화면 · 픽 순서대로 채우는 칸(선수 이름) · 메타 등급 챔피언 목록 · 정보 카드 · 코치 노트 · 픽 연출 · 로딩 전환
//   진행 규칙(act · aiAct · drive · suggest)은 draft.js 그대로 쓰고, 화면만 바꾼다.
//   포지션은 고르지 않는다. 고를 때마다 Draft.assign이 그럴듯한 포지션에 배치하고, 최종 배치는 전술 화면(픽창 스왑)에서 바꾼다.
//   코치 노트는 S.notes에 쌓아 화면을 다시 그려도 남는다. 상대 포지션은 경기 시작 직전(로딩 화면)에 공개된다.
Object.assign($.Draft, {
  sort: 'meta',
  // ---------- 코치 노트 ----------
  nm(c: string) { return ($.Champions.byId[c] || {}).name || c; },
  J(w: string, a: string, b: string) { return $.Sim.josa(w, a, b).slice(String(w).length); },   // 조사만 (은/는 · 을/를 · 이/가 · 으로/로)
  pick1(S: DraftState, key: string, arr: string[]) { return arr[Math.floor($.G.rand(S.id + ':' + key, 'nt') * arr.length) % arr.length]; },
  // 두 장 연속 차례 (블루 2·3픽 · 레드 1·2픽 등): 실제 대회처럼 두 챔피언을 같이 고르고 한 번에 확정한다
  pairAt(S: DraftState, i: number = S.step) { const a: any = this.ORDER[i], b: any = this.ORDER[i + 1]; return !!(a && b && a[1] === 'pick' && b[1] === 'pick' && a[0] === b[0] && !(this.ORDER[i - 1] && this.ORDER[i - 1][0] === a[0] && this.ORDER[i - 1][1] === 'pick')); },
  // 코치의 두 장 추천: 1순위를 고른 셈 치고 그다음 1순위
  pairSuggest(S: any, k: any) {
    const a: any = this.suggest(S, k, 4); if (!a.length) return null;
    const c1: any = a[0].c, S2: Dict = { ...S, step: S.step + 1, picks: { ...S.picks, [k]: [...S.picks[k], { c: c1, role: a[0].role || this.bestRole(S, k, c1) }] } };
    const b = this.suggest(S2, k, 3).filter((x: any) => x.c !== c1);
    return b.length ? { c1, c2: b[0].c, why1: a[0].why, why2: b[0].why, alt: [...a.slice(1, 3).map((x: any) => x.c), ...b.slice(1, 2).map((x: any) => x.c)].filter((c: any) => c !== b[0].c) } : null;
  },
  addNote(S: DraftState, n: any) { (S.notes ||= []).push(n); if (S.notes.length > 30) S.notes.shift(); },
  opp(S: DraftState) { return S.us === 'B' ? 'R' : 'B'; },
  // 이 팀 선수 중 이 챔피언을 가장 잘 다루는 사람
  bestWho(S: DraftState, k: string, c: string) { let b: any = null; this.lineup(this.side(S, k)).forEach((p: Player, i: number) => { if (!p) return; const m = this.mast(p, c); if (!b || m.m + (m.sig ? 5 : 0) > b.m + (b.sig ? 5 : 0)) b = { p, r: $.G.ROLES[i], ...m }; }); return b; },
  // 픽이 끝날 때마다 (우리 밴픽에서만) 코치가 한마디
  afterAct(S: DraftState, k: string, kind: string, c: string) {
    if (!S.us || kind !== 'pick') return;
    const o = this.opp(S), r20 = this.coachR(S, S.us) / 20, nm = this.nm(c), when = `${k === S.us ? '우리' : '상대'} ${S.picks[k]!.length}픽`;
    if (k === o) {
      const who = this.bestWho(S, o, c), meta = this.metaShow(c);
      let cand = this.roleGuess(S, o, c);
      if (cand.length > 1 && $.G.rand(S.id + c, 'gs') < (1 - r20) * .5) cand = [cand[1], cand[0], ...cand.slice(2)];   // 역량이 낮으면 추측이 틀리기도
      const R = (r: string) => $.G.ROLE_KO[r], pl = (r: string) => { const p = this.lineup(this.side(S, o))[$.G.ROLES.indexOf(r)]; return p ? p.name : R(r); };
      if (meta < .06 && who && who.m >= 10) this.addNote(S, { t: 'react', when, x: this.pick1(S, 'jk' + c, [
        `<b>${nm}</b>? 요즘 대회에서 거의 안 나오는 카드입니다. ${$.UI.esc(who.p.name)} 선수가 개인적으로 많이 연습한 챔피언이라 노림수로 보입니다.`,
        `예상 밖의 <b>${nm}</b>입니다. 메타 밖이지만 ${$.UI.esc(who.p.name)} 선수 숙련이 높아서 가볍게 볼 수는 없습니다.`]) });
      else if (cand.length >= 2) this.addNote(S, { t: 'guess', when, x: this.pick1(S, 'g2' + c, [
        `<b>${nm}</b>${this.J(nm, '은', '는')} 여러 자리에 갈 수 있습니다. <b>${$.UI.esc(pl(cand[0]))} ${R(cand[0])}</b> 쪽이 유력하지만 <b>${$.UI.esc(pl(cand[1]))} ${R(cand[1])}</b>일 수도 있습니다.`,
        `상대가 <b>${nm}</b>${this.J(nm, '으로', '로')} 포지션을 숨겼습니다. 제 생각엔 ${R(cand[0])}, 아니면 ${R(cand[1])}입니다. 다음 픽을 보면 확실해집니다.`]) });
      else if (cand.length === 1) this.addNote(S, { t: 'guess', when, x: this.pick1(S, 'g1' + c, [
        `<b>${nm}</b>${this.J(nm, '은', '는')} ${$.UI.esc(pl(cand[0]))} 선수의 ${R(cand[0])}${this.J(R(cand[0]), '으로', '로')} 보입니다.`,
        `${R(cand[0])} 자리가 정해졌네요. <b>${nm}</b>, ${$.UI.esc(pl(cand[0]))} 선수 차례입니다.`]) });
    } else {
      const meta = this.metaShow(c), x = S.picks[k]!.find((y) => y.c === c), p = x && $.Player.find(x.pid)?.p, m = p ? this.mast(p, c) : { m: 0 };
      if (meta < .06) this.addNote(S, { t: 'react', when, x: m.m >= 10 ? `<b>${nm}</b>, 과감하네요. ${$.UI.esc(p!.name)} 선수가 잘 다루는 챔피언이라 상대가 대비하기 어려울 겁니다.` : `<b>${nm}</b>${this.J(nm, '은', '는')} 연습이 덜 된 카드입니다. 지금이라도 다른 조합으로 받쳐 줘야 합니다.` });
    }
  },
  // 우리 차례가 시작될 때: 추천 (밴 · 픽) · 2차 밴 직전 경고
  turnNotes(S: DraftState) {
    if (!S.us || S.done || S.noteStep === S.step) return; S.noteStep = S.step;
    const [k, kind] = this.ORDER[S.step], prev = this.ORDER[S.step - 1];
    if (S.step === 12) {   // 2차 밴: 상대 남은 포지션 선수의 주력 챔피언
      const o = this.opp(S), taken = this.taken(S), line = this.lineup(this.side(S, o));
      const tg = this.openRoles(S, o).map((r: any) => { const p = line[$.G.ROLES.indexOf(r)]; if (!p) return null; const e = $.Mastery.pool(p.id).filter((x: any) => !taken.has(x.c)).sort((a: any, b: any) => (b.m + (b.sig ? 4 : 0)) - (a.m + (a.sig ? 4 : 0)))[0]; return e ? { p, r, c: e.c, m: e.m } : null; }).filter(Boolean).sort((a: any, b: any) => b.m - a.m).slice(0, 2);
      if (tg.length) this.addNote(S, { t: 'warn', when: '2차 밴 대비', x: (() => { const rs = tg.map((t: any) => $.G.ROLE_KO[t.r]).join('·'), last = this.nm(tg[tg.length - 1].c); return `상대는 ${rs}${this.J(rs, '이', '가')} 남았습니다. ${tg.map((t: any) => `${$.UI.esc(t.p.name)} 선수의 <b>${this.nm(t.c)}</b>`).join(', ')}${this.J(last, '이', '가')} 아직 열려 있습니다.`; })(), chips: tg.map((t: any) => t.c) });
    }
    if (k === S.us && kind === 'pick' && prev && prev[0] === k && prev[1] === 'pick' && this.pairAt(S, S.step - 1)) {   // 연속 픽의 두 번째: 조합 마무리
      const last = (S.notes || []).slice().reverse().find((n: any) => n.pair), followed = last && S.picks[k]!.some((x) => x.c === last.pair[0]), want = followed && last.pair[1], taken = this.taken(S);
      const c2 = want && !taken.has(want) ? want : (this.suggest(S, k, 1)[0] || {}).c; if (!c2) return;
      const nm2 = this.nm(c2), alt = this.suggest(S, k, 3).map((x: any) => x.c).filter((c: any) => c !== c2).slice(0, 2);
      this.addNote(S, { t: 'rec', when: `우리 ${S.picks[k]!.length + 1}픽`, x: want && c2 === want ? `이어서 <b>${nm2}</b>${this.J(nm2, '으로', '로')} 조합을 마무리하죠.` : followed ? `생각했던 카드가 막혔습니다. 대신 <b>${nm2}</b>${this.J(nm2, '을', '를')} 권합니다.` : `두 번째 픽은 <b>${nm2}</b>${this.J(nm2, '이', '가')} 지금 고른 챔피언과 잘 어울립니다.`, chips: [c2, ...alt] });
      return;
    }
    if (k !== S.us || (prev && prev[0] === k && prev[1] === kind)) return;   // 연속 차례의 첫 번째에만
    if (kind === 'pick' && this.pairAt(S)) {
      const P = this.pairSuggest(S, k); if (!P) return;
      const n = S.picks[k]!.length + 1, a = this.nm(P.c1), b = this.nm(P.c2);
      this.addNote(S, { t: 'rec', when: `우리 ${n}·${n + 1}픽`, x: this.pick1(S, 'pp' + S.step, [
        `연속 픽입니다. 먼저 <b>${a}</b>, 이어서 <b>${b}</b>${this.J(b, '을', '를')} 가져오는 조합을 권합니다. ${$.UI.esc(P.why1[0] || '')}${P.why2[0] ? ', ' + $.UI.esc(P.why2[0]) : ''}.`,
        `연속 픽입니다. <b>${a}</b>${this.J(a, '과', '와')} <b>${b}</b>${this.J(b, '을', '를')} 함께 묶는 그림이 좋아 보입니다. ${$.UI.esc(P.why1[0] || '')}.`]),
        pair: [P.c1, P.c2], chips: P.alt });
      return;
    }
    const sug = this.suggest(S, k, 3); if (!sug.length) return;
    const n = kind === 'ban' ? S.bans[k]!.length + 1 : S.picks[k]!.length + 1;
    const f = this.nm(sug[0].c), eul = this.J(f, '을', '를'), ga = this.J(f, '이', '가');
    this.addNote(S, { t: 'rec', when: `우리 ${n}${kind === 'ban' ? '밴' : '픽'}`, x: kind === 'ban'
      ? this.pick1(S, 'rb' + S.step, [`이번 밴은 <b>${f}</b>부터 보겠습니다. ${$.UI.esc(sug[0].why.join(' · '))}.`, `<b>${f}</b>${eul} 지우는 게 좋겠습니다. ${$.UI.esc(sug[0].why.join(' · '))}.`])
      : this.pick1(S, 'rp' + S.step, [`<b>${f}</b>${eul} 권합니다. ${$.UI.esc(sug[0].why.join(' · '))}.`, `지금은 <b>${f}</b>${ga} 가장 좋아 보입니다. ${$.UI.esc(sug[0].why.join(' · '))}.`]),
      chips: sug.map((x: any) => x.c) });
  },
  // ---------- 보드 (그리는 것은 ui/react/screens/match/Draft.tsx) ----------
  board(el: HTMLElement, S: DraftState) {
    this.turnNotes(S); showDraft(el, S);
    if (this._intro) this.overlay((d: HTMLElement) => showDraftIntro(d, S), 2600); else if (this._reveal) this.reveal(S, this._reveal, this._reveal.length > 1 ? 2400 : 1900);
    this._reveal = null; this._intro = null;
    this.drive(el, S);
  },
  stop() { clearInterval(this._tick); clearTimeout(this._ai); },
  lock(el: any, S: any) { if (!this.ourTurn(S) || !this.sel || this.taken(S).has(this.sel)) return; this.act(S, this.sel); this.next(el, S); },
  setTime(el: any, S: any, sec: any) { this.timerOn = sec > 0; if (sec) this.TIME = sec; try { localStorage.setItem('lm27.drtime', String(sec)); } catch (x: any) {} this.left = this.TIME; this.board(el, S); },
  take(el: any, S: any) { clearTimeout(this._ai); S.mode = 'direct'; S.mode0 = 'direct'; this.left = this.TIME; this.next(el, S); },
  quit() { if (!confirm('진행 중인 밴픽을 그만둘까요?')) return; this.stop(); $.App.state.draft = null; $.Router.go('portal-overview'); },
  exit(S: any) { this.stop(); $.Router.go(S.scrim ? (isSanta(S.scrim) ? 'event-more' : 'training-scrims') : 'portal-overview'); },
  // 결과만 보기: 남은 판을 코치가 치른다
  resultOnly(S: any) {
    if (S.scrim) { if (!confirm('남은 판을 코치가 치르고 결과만 볼까요?')) return; this.stop(); const sc2 = $.Scrim.find(S.scrim); $.Scrim.autoPlayAsync(sc2, S.series).then((r: any) => { const w = $.Scrim.finish(S.scrim, r); if (isSanta(S.scrim)) $.App.state.draft = null; $.UI.toast(isSanta(S.scrim) ? (w ? '산타를 이겼습니다!' : '산타에게 졌습니다. 다시 도전해 보세요') : `스크림 ${sc2.result}`, 3500); $.Router.go(isSanta(S.scrim) ? 'event-more' : 'training-scrims'); }); return; }
    const m = $.Schedule.all.find((x) => x.id === S.series.key); if (!m || !confirm('남은 세트를 코치가 치르고 결과만 볼까요?')) return;
    this.stop();
    const my = $.Roster.team(); $.Season.delegateAsync(m).then((s2: any) => { const sc2 = $.Season.seriesScore(s2), op = $.Schedule.opponent(m, my.id);
      $.UI.toast(`${my.short} ${sc2[my.id] || 0} : ${sc2[op!.id] || 0} ${op!.short} — 코치가 치른 결과입니다`, 4000); $.Router.go('match-history'); });
  },
  // 챔피언 목록에 보일 줄: { c 챔피언, t 등급, u 우리 최고 숙련, o 상대 최고 숙련, off 이미 나온 챔피언 }
  gridRows(S: DraftState) {
    const q = this.q.trim().toLowerCase(), taken = this.taken(S), us = S.us || 'B', o = us === 'B' ? 'R' : 'B';
    const lu = this.lineup(this.side(S, us)), lo = this.lineup(this.side(S, o)), TO: Dict = { S: 0, A: 1, B: 2, C: 3 };
    const best = (line: any, c: string) => line.reduce((b: any, p: any) => { if (!p) return b; const m = this.mast(p, c); return m.m + (m.sig ? 5 : 0) > b.m + (b.sig ? 5 : 0) ? m : b; }, { m: 0, sig: false });
    const rows = $.Champions.list.filter((c: any) => (this.roleF === 'ALL' || (this.M ? this.fitsR(c.id, this.roleF) : (c.positions || []).includes(this.roleF))) && (!q || c.name.toLowerCase().includes(q) || c.nameEn.toLowerCase().includes(q)))
      .map((c: any) => ({ c, t: this.tierShow(c.id), u: best(lu, c.id), o: best(lo, c.id), off: taken.has(c.id) }));
    const by: any = ({ meta: (a: any, b: any) => TO[a.t] - TO[b.t] || (this.M ? this.metaShow(b.c.id) - this.metaShow(a.c.id) : 0), us: (a: any, b: any) => b.u.m + (b.u.sig ? 5 : 0) - a.u.m - (a.u.sig ? 5 : 0), opp: (a: any, b: any) => b.o.m + (b.o.sig ? 5 : 0) - a.o.m - (a.o.sig ? 5 : 0), name: () => 0 } as Dict)[this.sort] || (() => 0);
    return rows.sort((a: any, b: any) => (a.off - b.off) || by(a, b) || a.c.name.localeCompare(b.c.name, 'ko'));
  },
  // 전환 화면: 보드를 다시 그려도 끊기지 않게 body에 따로 띄운다. fill: 상자를 받아 채우는 함수
  overlay(fill: any, ms: number) {
    const d = document.createElement('div'); d.className = 'd2-ov'; document.body.appendChild(d); fill(d);
    setTimeout(() => d.remove(), ms + 100);
    const gone = () => { if (!document.querySelector('.d2')) d.remove(); }; setTimeout(gone, 300);
  },
  reveal(S: DraftState, picks: any, ms: number) { this.overlay((d: HTMLElement) => showReveal(d, S, picks), ms); },
  doneScreen(S: DraftState, ms: number, foot: string = '전술 회의로 넘어갑니다…') { this.overlay((d: HTMLElement) => showDone(d, S, foot), ms); },
  // 픽 연출 · 로딩 전환이 떠 있는 동안 AI가 기다린다
  hold(ms: number) { this._holdUntil = Math.max(this._holdUntil || 0, Date.now() + ms); },
} as Dict);

// act를 감싸 픽 연출 · 코치 반응을 붙인다 (AI끼리 치르는 경기는 그대로)
(() => {
  const act0 = $.Draft.act;
  $.Draft.act = function (S: DraftState, c: string, role?: string | null) {
    const st = this.ORDER[S.step]; act0.call(this, S, c, role);
    if (!S.us || !st || S !== this.st()) return;   // 화면에 띄운 밴픽만 (결과만 보기 · AI 경기는 그대로)
    if (st[1] === 'pick') { (this._reveal ||= []).push({ c, k: st[0], n: S.picks[st[0]]!.length }); this.hold(this._reveal.length > 1 ? 2400 : 1900); }
    try { this.afterAct(S, st[0], st[1], c); } catch (e: any) { console.warn(e); }
  };
  // AI(상대 · 위임한 우리 코치)의 두 장 연속 픽도 한 번에 공개한다
  const ai0 = $.Draft.aiAct;
  $.Draft.aiAct = function (S: DraftState) {
    const first = S.us && S === this.st() && this.pairAt(S);
    ai0.call(this, S);
    if (first && !S.done && !this.ourTurn(S)) ai0.call(this, S);
  };
  // 연출이 떠 있는 동안 AI가 기다리도록 drive의 상대 차례 예약을 늦춘다
  const drive0 = $.Draft.drive;
  $.Draft.drive = function (el: HTMLElement, S: DraftState) {
    const wait = (this._holdUntil || 0) - Date.now();
    if (wait > 0 && !this._noDrive && !S.done) { clearInterval(this._tick); clearTimeout(this._ai); this._ai = setTimeout(() => { if (this.st() === S && document.body.contains(el)) drive0.call(this, el, S); }, wait); return; }
    drive0.call(this, el, S);
  };
  // 밴픽 화면에 들어올 때 (세트 첫 화면) 로딩 전환을 띄운다
  const render0 = $.Draft.render;
  $.Draft.render = async function (el: HTMLElement) {
    const S0 = this.st();
    if (S0 && S0.phase === 'draft' && S0.us && S0.step === 0 && S0.intro !== S0.id) { S0.intro = S0.id; this._intro = true; this.hold(2600); }
    return render0.call(this, el);
  };
  // 밴픽이 끝나면 (전술 화면으로 넘어가기 전) 마지막 픽 연출이 끝날 때까지 기다린다
  // 밴픽이 끝나면: 마지막 픽 연출 → 밴픽 완료 화면(양 팀 조합) → 전술 화면
  const next0 = $.Draft.next;
  $.Draft.next = function (el: any, S: any) {
    if (!S.done || !S.us || S.doneShown) return next0.call(this, el, S);
    S.doneShown = true;
    const go = () => { if (this.st() !== S || !document.body.contains(el)) return; this.doneScreen(S, 3000); setTimeout(() => { if (this.st() === S && document.body.contains(el)) next0.call(this, el, S); }, 900); };
    const wait = (this._holdUntil || 0) - Date.now();
    this.board(el, S);
    if (wait > 0) setTimeout(go, wait); else go();
  };
})();
}
