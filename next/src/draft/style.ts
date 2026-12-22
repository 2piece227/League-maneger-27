// 타입 검사 켬 (6단계 정리: 밴픽 상태 DraftState는 draft/types.ts, 나머지 인자는 아직 any)
// 챔피언 · 조합 성향 (js/draft.js의 Style 1차 옮김)
import { part } from '../engine/types';
import type { Dict } from '../engine/types';
import type { Env } from '../core/env';
let $ = {} as Env;
export function link(env: Env) { $ = env; }
export const style = part({
  DIMS: { early: '초반', late: '후반', fight: '한타', pick: '끊기', split: '스플릿', poke: '포킹', engage: '이니시', peel: '보호' },
  ROLE_W: {
    ASSASSIN: { early: .7, pick: .9, split: .3 }, BURST: { pick: .7, poke: .3, fight: .4 }, BATTLEMAGE: { fight: .9, late: .4 },
    ARTILLERY: { poke: 1, late: .4 }, MAGE: { fight: .5, late: .5, poke: .3 }, MARKSMAN: { late: .9, fight: .6 },
    FIGHTER: { early: .5, split: .5, fight: .4 }, JUGGERNAUT: { split: .5, fight: .6, early: .4 }, DIVER: { engage: .7, pick: .5, early: .5 },
    SKIRMISHER: { split: .8, late: .5, early: .2 }, TANK: { engage: .6, fight: .7, peel: .3 }, VANGUARD: { engage: 1, fight: .8 },
    WARDEN: { peel: 1, fight: .4 }, CATCHER: { pick: 1, engage: .6, early: .4 }, ENCHANTER: { peel: .9, late: .5 },
    SUPPORT: { peel: .3 }, SPECIALIST: { late: .4, split: .3, poke: .3 },
  },
  FIX: {
    Kassadin: { late: 1, early: .1 }, Kayle: { late: 1, early: 0 }, Vayne: { late: 1, early: .2 }, Jinx: { late: 1, early: .2 }, KogMaw: { late: 1, early: .1 },
    Azir: { late: .9, early: .3 }, Ryze: { late: .8 }, Smolder: { late: 1, early: .1 }, Aphelios: { late: .9 }, Zeri: { late: .9 }, Viktor: { late: .8 },
    Gwen: { late: .8, split: .7 }, Fiora: { split: 1, late: .7 }, Jax: { split: .9, late: .8 }, Camille: { split: .9, pick: .7 }, Yorick: { split: 1 }, Tryndamere: { split: 1 },
    Draven: { early: 1, late: .5 }, Lucian: { early: .9 }, Kalista: { early: .9, engage: .4 }, Renekton: { early: 1 }, Pantheon: { early: 1, pick: .7 },
    LeeSin: { early: .9, pick: .8 }, Elise: { early: 1, pick: .8 }, Nidalee: { early: .9, poke: .6 }, Xinzhao: { early: .9, engage: .6 }, Jayce: { early: .8, poke: .9 },
    Leblanc: { early: .8, pick: 1 }, Rumble: { early: .7, fight: 1 }, Rell: { engage: 1, fight: .9 }, Nautilus: { engage: 1, pick: .8 }, Leona: { engage: 1, early: .7 },
    Ashe: { pick: .7, engage: .6, late: .6 }, Varus: { poke: .9 }, Ezreal: { poke: .9, late: .7 }, Xerath: { poke: 1 }, Ziggs: { poke: 1, late: .5 },
    Maokai: { engage: .9, peel: .6 }, Sejuani: { engage: 1, fight: .9 }, Orianna: { fight: 1, late: .7 }, Galio: { engage: .8, pick: .6, fight: .8 },
    Taliyah: { pick: .7, early: .6 }, Sylas: { fight: .8, pick: .6 }, Corki: { late: .8, poke: .7 }, Lulu: { peel: 1, late: .6 }, Braum: { peel: 1, engage: .5 },
  },
  cache: {},
  of(c: string) {
    if (this.cache[c]) return this.cache[c];
    const ch = $.Champions.byId[c] || { roles: [] }, s = Object.fromEntries(Object.keys(this.DIMS).map((k: any) => [k, 0]));
    (ch.roles || []).forEach((r: string) => Object.entries(this.ROLE_W[r] || {}).forEach(([k, v]: any) => { s[k] = Math.max(s[k], v); }));
    Object.assign(s, this.FIX[c] || {});
    // 실데이터: 짧은 경기(27분 미만) 승률과 긴 경기(33분 이상) 승률 차이로 초반/후반 성향을 보정
    if (typeof $.Stats !== 'undefined' && $.Stats.of(c) && $.Stats.of(c).g >= 15) {
      const [e, , l] = $.Stats.curve(c), d = Math.max(-.5, Math.min(.5, (e - l) * 3));
      s.early = s.early * .5 + (.5 + d) * .5; s.late = s.late * .5 + (.5 - d) * .5;
      s.real = true;
    }
    const roles = ch.roles || [];
    s.front = roles.some((r: string) => ['TANK', 'VANGUARD', 'WARDEN', 'JUGGERNAUT'].includes(r)) ? 1 : 0;
    s.ap = ch.damageType === 'MAGIC_DAMAGE' ? 1 : ch.damageType === 'MIXED_DAMAGE' ? .5 : 0;
    s.ranged = ch.attackType === 'RANGED' ? 1 : 0;
    return (this.cache[c] = s);
  },
  // 조합 성향: 다섯 챔피언 평균 (이니시·보호는 가장 강한 챔피언 기준을 섞는다)
  comp(cs: string[]) {
    const list = cs.filter(Boolean).map((c: string) => this.of(c)), n = list.length || 1, o: Dict = {};
    Object.keys(this.DIMS).forEach((k) => { const avg = list.reduce((a: number, s: any) => a + s[k], 0) / n, mx = Math.max(0, ...list.map((s: any) => s[k])); (o as Dict)[k] = ['engage', 'peel'].includes(k) ? avg * .5 + mx * .5 : avg; });
    o.front = list.reduce((a: number, s: any) => a + s.front, 0); o.ap = list.reduce((a: number, s: any) => a + s.ap, 0) / n; o.n = list.length;
    return o;
  },
});
