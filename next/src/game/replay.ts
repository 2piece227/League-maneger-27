// 경기 입력 남기기 (3.0.0 9단계): 우리 경기(판타지)를 시작할 때 경기 입력(next/src/engine/input.ts의 MatchInput)을 만든다
//   서버는 이 입력을 같은 엔진(tools/server/build-replay.js가 만든 묶음)으로 다시 돌려 승패를 확인한다
//   계산은 tools/golden/record.js의 inputOf와 같다 (정답지 200판에서 옛 Sim.create가 실제로 쓴 값과 같다는 것을 확인한 식)
import type { DraftState } from '../draft/types';
import type { Dict } from '../engine/types';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['App', 'Coach', 'Cond', 'Draft', 'G', 'Mastery', 'Patch', 'Player', 'Rivalry', 'Schedule', 'Season', 'Sim', 'Stats', 'Style', 'Traits'] as const;
export function link(env: Env) { $ = env; }

export function inputOf(S: DraftState, gameNo: number) {
  const { Schedule, Season, Draft, Stats, G, Player, Traits, Mastery, Cond, Patch, Coach, Style, Rivalry } = $;
  const m0 = Schedule.all && S.series && Schedule.all.find((x) => x.id === S.series.key), ev = m0 && Schedule.eventOf(m0);
  const sc = Season.seriesScore(S.series), done = S.series.games.filter((x: DraftState) => x.result).length;
  const sides: Dict = {}, players: any[] = [];
  ['B', 'R'].forEach((k) => {
    const t = Draft.side(S, k), picks = S.picks[k], ins = Draft.insOf(S.tactics[k]);
    let syn = 0; picks!.forEach((a, i: number) => picks!.slice(i + 1).forEach((b) => { const q = Stats.synergy(a.role, a.c, b.role, b.c); if (q) syn += q.wr - .5; }));
    const pl = (k === S.us ? (S.series || {}).plan : S.us ? (S.series || {}).oppPlan : null) || {};
    const real: any[] = [];
    picks!.slice().sort((a, b) => G.ROLES.indexOf(a.role) - G.ROLES.indexOf(b.role)).forEach((x: any) => {
      const hit = x.pid && Player.find(x.pid), p = hit ? hit.p : { id: 'x' + x.role, name: '공석', ovr: 55 }, boost = ((S.series && S.series.boost) || {})[p.id] || 0, ms = Draft.mast(p, x.c);
      const ids = Traits.cfg ? Traits.of(p.id).map((t: any) => t.id) : [], fx: Dict = {}, traitFx: Dict = {}; ids.forEach((id: string) => { Object.assign(fx, Traits.byId[id].fx); traitFx[id] = Traits.byId[id].fx || {}; });
      if (hit) real.push(p);
      players.push({ side: k, role: x.role, c: x.c, pid: hit ? p.id : null, name: p.name, ovr: (p.ovr || 60) + boost + (hit ? Cond.ovr(p) : 0), attributes: p.attributes || {}, traits: ids, traitFx,
        mainTop3: fx.mainOvr ? Mastery.pool(p.id).slice().sort((a: any, b: any) => b.g - a.g).slice(0, 3).map((e: any) => e.c) : [], mastTop4: hit ? Mastery.pool(p.id).slice().sort((a: any, b: any) => b.m - a.m).slice(0, 4).map((e: any) => e.c) : [], cond: hit ? Cond.of(p.id) : 0, m: ms.m, sig: !!ms.sig,
        patch: typeof Patch !== 'undefined' ? (Patch.pow ? Patch.pow(x.c, x.role) : Patch.adj(x.c)) : 0, meta: Draft.meta(x.c), roleTac: ((S.tactics[k] || {}).roles || {})[x.role] });
    });
    sides[k] = { team: { id: t.id, name: t.name, short: t.short, league: t.league }, coach: Coach.tacticFor(t, S.series && S.series.key, S.series && S.series.bo), coachTraits: [...Coach.team(t).traits],
      fit: Draft.fitTotal(S, k) || 50, picks: picks!.map((x) => x.c), syn, tac: (S.tactics[k] || {}).team || 'bal', ins, focus: ins.focus !== 'none' ? ins.focus : pl.focus || null, comp: Style.comp(picks!.map((x) => x.c)), condTeam: Cond.team(t, real) };
  });
  const rv = typeof Rivalry !== 'undefined' && Rivalry.of(sides.B.team.id, sides.R.team.id);
  return { id: S.id, gameNo, big: !!ev && (ev.kind === 'playoffs' || ev.kind === 'intl'), decider: (S.series.bo || 1) === 5 && done === 4 && Object.values(sc).every((v: any) => v === 2),
    rivalry: rv ? { name: rv.name, desc: rv.desc, score: rv.score } : null, patchData: JSON.parse(JSON.stringify(Patch.st().data || {})), bans: { B: (S.bans.B || []).slice(), R: (S.bans.R || []).slice() }, sides, players,
    series: { bo: S.series.bo || 1, score: { ...sc }, done } };
}

// 판타지 경기마다 입력을 남긴다 (경기 번호 → 세트별 입력). 저장에는 넣지 않는다 — 보상을 서버에 보낼 때 함께 보낼 몫
export const Replay: Dict = {
  max: 12, list: [],
  keep(S: DraftState, gameNo: number) {
    if (!$.App.state || !$.App.state.fantasy || !S || !S.us || !S.series || S.scrim) return null;
    let input: any = null; try { input = inputOf(S, gameNo); } catch (e: any) { console.warn('[replay] 입력 만들기 실패', e); return null; }
    const x: Dict = { mid: S.series.key, game: gameNo, us: S.us, input }; this.list.push(x); if (this.list.length > this.max) this.list.shift();
    return x;
  },
  of(mid: any) { return this.list.filter((x: any) => x.mid === mid); },
  // Sim.create 앞에서 남긴다 (만든 뒤에는 S가 바뀔 수 있다)
  //   중계 톤(시즌 순위 · 연승)은 만든 뒤에 계산해 함께 남긴다 (무작위를 쓰지 않고 g.tone에 한 번 계산해 두는 값이라 미리 불러도 경기는 같다)
  install(Sim: any) { const c0 = Sim.create; Sim.create = function (S: DraftState, n: number) { let x: any = null; try { x = Replay.keep(S, n); } catch (e: any) {} const g = c0.apply(this, arguments);
    if (x) try { x.input.tone = JSON.parse(JSON.stringify(Sim.tone(g))); } catch (e: any) { console.warn('[replay] 중계 톤', e); } return g; }; },
};
