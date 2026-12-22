// 타입 검사 켬 (5단계 정리: 경기 상태 Game · 선수 MatchPlayer는 engine/types.ts, 나머지 인자는 아직 any) — 5단계 1차 옮김: 옛 js/kits.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Kits)를 채운다
//   옛 파일 끝의 '엔진에 붙이기'(Sim 함수 감싸기)는 flow/core.ts의 'v3 한 벌'로 옮겼다
// 챔피언 키트: 사용자가 직접 정한 스킬 운용 (언제 쓰는지 · 색 · 관통 · 고유 자원 · 콤보 · 폼 체인지)
//  수치(피해 · 사거리 · 재사용 · 보호막)는 데이터(js/champstats.js, data/champ-*.json)에서, 운용만 여기서 정한다.
//  (직접 설계 키트 · 한타 스킬 고르기는 v3의 Kit3로 바뀌어 3.0.0에서 지웠다. 남은 것: 라인 클리어 속도 · 체력 상한 · 흡혈)
import { DMath } from '../../core/dmath';
import { def } from '../combat/def';
import { part } from '../types';
import type { Game, MatchPlayer, Fight, Dict } from '../types';

export const ENV = ["Sim", "Sim2", "Rift", "Kits", "Skills", "CStats", "G"] as const;

// 옛 코드가 부르는 다른 엔진 객체. 이 파일이 설치될 때 아직 없는 것(뒤 파일이 만드는 Sim 등)은 나중에 link()로 다시 잇는다
let Sim: any, Sim2, Rift, Kits: any, Skills, CStats: any, G;
export const link = (env: Dict) => { ({ Sim, Sim2, Rift, Kits, Skills, CStats, G } = env); };

export const install: any = (env: Dict) => {
  link(env);
  def(Kits, part({
    // 챔피언별 라인 클리어 속도 (평타 · 스킬로 웨이브를 정리하는 빠르기, 1 = 보통 · 0.62 ~ 1.4). 스킬 하나의 클리어량은 각 스킬의 clr
    //   값: data/champ-clear.json (tools/clear-auto.py — 광역 범위 · 피해 · 재사용 · 마나를 종합한 등급, 시비르 1.4 최고 · 베인 · 쉔 .62)
    //   데이터를 못 받았을 때만 아래 CLEAR
    CLEAR: { Rumble: 1.2, Ambessa: .95, KSante: .72 },
    clearOf(c: string, m: number = 14) {
      // 데이터: [초반(4레벨 · ~6분), 중반(14분), 후반(25분~)] — 사이는 이어서. 메이지 · 성장형은 초반이 느리고 후반이 빠르다
      const d: any = typeof CStats !== 'undefined' && CStats.clear && CStats.clear[c];
      if (!d) return this.CLEAR[c] ?? 1;
      if (!Array.isArray(d)) return d;
      return m <= 6 ? d[0] : m <= 14 ? d[0] + (d[1] - d[0]) * (m - 6) / 8 : m <= 25 ? d[1] + (d[2] - d[1]) * (m - 14) / 11 : d[2];
    },
    allout(p: MatchPlayer) { return !!(p.kit && p.kit.allout > (Sim.T ?? 0)); },
    hpCap(p: MatchPlayer, g: Game) { return p.kit && p.kit.allout > g.t ? .65 : 1; },
    vamp(g: Game, a: MatchPlayer, v: MatchPlayer, dmg: number) {
      if (!this.allout(a) || a.dead || typeof CStats === 'undefined') return;
      const A = CStats.now(a), V = CStats.now(v); if (!A || !V) return;
      a.hp = Math.min(.65, a.hp + dmg * V.maxHP / A.maxHP * .2);
    },   // 탈진: 주는 피해 40% 감소
  }));
};
