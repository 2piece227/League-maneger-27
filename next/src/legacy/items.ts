// 그해 아이템 빌드: 시작 아이템 · 그해 기록이 없는 챔피언(이후 출시)의 빌드
import type { Dict } from '../engine/types';

const TANKY = ['TANK', 'VANGUARD', 'WARDEN'];
/** 서폿 퀘스트 완성 아이템 → 첫 단계 */
const SUPPORT: Dict = { 'Shard of True Ice': "Spellthief's Edge", Frostfang: "Spellthief's Edge", 'Bulwark of the Mountain': 'Relic Shield', "Targon's Buckler": 'Relic Shield',
  'Pauldrons of Whiterock': 'Steel Shoulderguards', 'Runesteel Spaulders': 'Steel Shoulderguards', 'Black Mist Scythe': 'Spectral Sickle', 'Harrowing Crescent': 'Spectral Sickle' };

const memo: Dict = {};
/** 같은 포지션에서 가장 비슷한 챔피언 (역할군 → 근접/원거리 → 피해 종류 → 경기 수) */
export function likeChamp(Stats: Dict, Champions: Dict, c: string, role: string): string | null {
  const k = c + '@' + role; if (k in memo) return memo[k];
  const ch = Champions.byId[c] || {}, R = new Set(ch.roles || []);
  let best: string | null = null, top = -1;
  (Champions.list || []).forEach((o: any) => {
    if (o.id === c) return;
    const x = Stats.champs[Stats.name(o.id)]; if (!x || !(x.roles || {})[role]) return;
    const s = (o.roles || []).filter((r: any) => R.has(r)).length * 1000 + (o.attackType === ch.attackType ? 500 : 0) + (o.damageType === ch.damageType ? 300 : 0) + Math.min(299, x.roles[role].g);
    if (s > top) { top = s; best = o.id; }
  });
  return (memo[k] = best);
}
/** 2023년까지의 시작 아이템: 정글 = 잉걸불 칼 · 우박 칼날, 서폿 = 퀘스트 아이템 첫 단계 */
export function startS12(Stats: Dict, B: Dict, champ: any, record: any, role: string): Dict {
  if (role === 'JGL') B.start = Stats.it(((champ || {}).roles || []).some((r: string) => TANKY.includes(r)) ? 'Hailblade' : 'Emberknife') || B.start;
  else if (role === 'SUP') {
    const fin = record && record.items.map(([n]: [string]) => n).find((n: string) => SUPPORT[n]);
    B.sup = (fin && Stats.it(fin)) || Stats.it('Shard of True Ice'); B.start = Stats.it(SUPPORT[B.sup ? B.sup.n : 'Shard of True Ice']) || B.start;
  }
  return B;
}
