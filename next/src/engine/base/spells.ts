// 타입 검사 켬 (5단계 정리: 경기 상태 Game · 선수 MatchPlayer는 engine/types.ts, 나머지 인자는 아직 any) — 5단계 1차 옮김: 옛 js/spells.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Spells)를 채운다
//   옛 파일 끝의 '엔진에 붙이기'(Sim 함수 감싸기)는 flow/core.ts의 'v3 한 벌'로 옮겼다
// 소환사 주문: 챔피언별 실제 프로 경기 선택 비율(data/champ-stats.json spells)로 두 개를 든다 (정글은 강타, 텔레포트는 엔진의 기존 순간이동)
//  점멸은 도주만이 아니다 — 점멸 이니시(반응 못 하는 궁) · 점멸 마무리(특히 상대 점멸이 빠졌을 때) · 벽 넘어 도주
//  나머지: 회복 · 방어막 · 정화 · 유체화 · 점화 · 탈진. 재사용 대기는 실제 초(게임 시계 기준)
//  선수 실력(OVR · 챔피언 숙련)이 높을수록 각을 잘 본다
import type { Pt } from '../types';
import { DMath } from '../../core/dmath';
import { def } from '../combat/def';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const ENV = ["Sim", "Rift", "Spells", "Kits", "Skills", "CStats", "Lines", "Stats"] as const;

// 옛 코드가 부르는 다른 엔진 객체. 이 파일이 설치될 때 아직 없는 것(뒤 파일이 만드는 Sim 등)은 나중에 link()로 다시 잇는다
let Sim: any, Rift: any, Spells: any, Kits, Skills, CStats: any, Lines: any, Stats: any;
export const link = (env: Dict) => { ({ Sim, Rift, Spells, Kits, Skills, CStats, Lines, Stats } = env); };

export const install: any = (env: Dict) => {
  link(env);
  def(Spells, part({
    CD: { Flash: 300, Heal: 240, Barrier: 180, Cleanse: 210, Ghost: 210, Ignite: 180, Exhaust: 210, Teleport: 300, Smite: 90 },
    IC: { Flash: 'SummonerFlash', Teleport: 'SummonerTeleport', Smite: 'SummonerSmite', Heal: 'SummonerHeal', Barrier: 'SummonerBarrier', Cleanse: 'SummonerBoost', Ghost: 'SummonerHaste', Ignite: 'SummonerDot', Exhaust: 'SummonerExhaust' },
    KO: { Flash: '점멸', Teleport: '순간이동', Smite: '강타', Heal: '회복', Barrier: '방어막', Cleanse: '정화', Ghost: '유체화', Ignite: '점화', Exhaust: '탈진' },
    FLASH: 2.7,                         // 400 유닛
    icon(s: string) { return `assets/spells/${this.IC[s]}.png`; },
    // 챔피언의 실제 선택 비율에서 두 번째 주문을 뽑는다 (점멸은 거의 모두)
    pick(g: Game, p: MatchPlayer) {
      const x: any = typeof Stats !== 'undefined' && Stats.of(p.c), L = x && x.spells ? x.spells.filter(([s]: any) => this.CD[s]) : [];
      const ss = ['Flash'];
      if (p.role === 'JGL') ss.push('Smite');
      else {
        const pool = L.filter(([s]: any) => s !== 'Flash' && s !== 'Smite');
        const tot = pool.reduce((a: number, [, n]: any) => a + n, 0);
        let s2 = null;
        if (tot > 0) { let r = g.r() * tot; for (const [s, n] of pool) { r -= n; if (r <= 0) { s2 = s; break; } } }
        ss.push(s2 || (({ TOP: 'Teleport', MID: 'Teleport', BOT: 'Heal', SUP: 'Ignite' }) as Dict)[p.role] || 'Ignite');
      }
      p.ss = ss; p.ssCd = {}; p.tp = ss.includes('Teleport');
    },
    has(p: MatchPlayer, s: string) { return p.ss && p.ss.includes(s); },
    ready(g: Game, p: MatchPlayer, s: string) { return this.has(p, s) && g.t >= (p.ssCd[s] || 0) && !p.dead; },
    use(g: Game, p: MatchPlayer, s: string, to: number[] | null | undefined, say?: string | null) {
      p.ssCd[s] = g.t + this.CD[s];
      (g.sk ||= []).push({ t: Sim.fxT(g), i: g.pl.indexOf(p), key: s === 'Flash' ? 'F' : 'D', kind: s === 'Flash' ? 'dash' : 'self', shape: '', cc: '', name: this.KO[s], icon: this.icon(s), from: [...p.pos], to: to ? [...to] : [...p.pos], hit: [], miss: [], ally: [], big: false, col: '255,236,150', kit: true, ss: s });
      // 점멸 도주 · 추격 같은 흔한 장면은 30초에 한 번, 절반만 부른다 (한 경기에 열 번 넘게 나오던 것). 점멸 이니시 · 마무리 같은 큰 장면은 그대로
      const minor: any = say && Lines.MINOR.includes(g.ltKey);   // 어떤 대사인지는 키로 (문장이 바뀌어도 그대로)
      if (say && g.tr() < .7 && (!minor || (g.t - (g.ssSay ?? -99) >= 30 && g.tr() < .5))) { Sim.say(g, 'cast', say); if (minor) g.ssSay = g.t; }
    },
    // 점멸: from에서 dir 쪽으로 2.7. 벽이면 넘어간 자리(벽 너머 걸을 수 있는 곳)로, 아니면 갈 수 있는 만큼
    blinkTo(this: any, from: Pt, dir: Pt, d: number = this.FLASH) {
      const L = DMath.hypot(dir[0], dir[1]) || 1, u = [dir[0] / L, dir[1] / L];
      for (let s = d; s >= .8; s -= .3) { const q: any = Sim.clampP([from[0] + u[0]! * s, from[1] + u[1]! * s]); if (!Rift.wall(q)) return Rift.snap(q, 1); }
      return null;
    },
    flash(g: Game, p: MatchPlayer, to: number[], say: string) {
      const from = [...p.pos]; p.pos = to as Pt; p.warp = g.t; p.trail = [to]; p.hold = { to: [...to], until: g.t + 1 };
      this.use(g, p, 'Flash', to, say);
      g.sk[g.sk.length - 1].from = from;
    },
    maxHP(p: MatchPlayer) { const A: any = typeof CStats !== 'undefined' && CStats.now(p); return A ? A.maxHP : 2000; },
    tick(g: Game) {
      for (const p of g.pl) {
        if (!p.ss) this.pick(g, p);
        if (p.ghost && p.ghost <= g.t) { p.ghost = 0; Sim.refresh(p); }
      }
    },
  }));
};
