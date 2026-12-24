// 레거시: 챔피언 기본 능력치 · 재사용 대기 · 마나 · 피해량 · 스킬 이름과 설명 · 스킬 동작 · 아이콘 · 포지션을 게임 날짜의 실제 패치에 맞춘다
//   수치 자료 data/past/champ-patches.json (tools/past-patches.py) — 칸마다 [날짜, 값]의 목록. 마지막 값 = 지금 값
//   피해량 data/past/champ-damage.json (tools/past-damage.py, '='가 붙은 칸은 엔진 명세의 dm) · 그림 data/past/champ-icons.json (tools/past-icons.py)
//   스킬 동작이 달랐던 챔피언은 engine/combat/kits-past.ts (Kit3.VER)의 그 시절 칸을 지금 명세 위에 얹는다
//   포지션은 그해 프로 경기 비율(draft-model.json의 roles, tools/past-roles.py)에서 10% 이상
//   완전히 리메이크된 챔피언(reworks.ts)이 옛 모습인 동안은 건드리지 않는다. 날마다 불러도 같다
import type { Dict } from '../engine/types';
import { legacyYear } from './mode';
import { past } from './source';

import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['App', 'CStats', 'Champions', 'Draft', 'Kit3', 'Skills', 'Stats'] as const;
export function link(env: Env) { $ = env; }

type Step = [string, unknown];
/** 그날의 값 */
export const at = (steps: Step[], today: string): unknown => { let v = steps[0]![1]; for (const [d, x] of steps) if (d <= today) v = x; return v; };
const SHOW: Record<string, string> = { hp: 'hp', hpL: 'hpPerLevel', mp: 'mp', mpL: 'mpPerLevel', arm: 'armor', armL: 'armorPerLevel', mr: 'mr', mrL: 'mrPerLevel', ad: 'ad', adL: 'adPerLevel', as: 'as', asL: 'asPerLevel', range: 'range', ms: 'ms' };
const seen = new WeakMap<object, string>();   // 챔피언 자료 → 마지막으로 맞춘 값의 표시
const kit0: Dict = {};                        // 지금 스킬 명세
const pic0: Record<string, string> = {};      // 지금 그림
const pos0: Dict = {};                        // 지금(2026) 포지션
let roles: unknown = null;

/** 바뀐 것이 있으면 true. skip: 지금 옛 모습인 챔피언 */
export function syncPatches(today: string, skip: Set<string>): boolean {
  if (!legacyYear()) return false;
  const S = $.CStats, C = $.Champions.byId; let ch = false;
  pics(today);
  for (const c of new Set([...Object.keys(past.patches), ...Object.keys(past.damage), ...Object.keys($.Kit3.VER)])) {
    const F: Record<string, Step[]> = past.patches[c] || {}, H: Record<string, Step[]> = past.damage[c] || {}, V = ($.Kit3.VER[c] || []).filter((v: Dict) => today < v.until);
    const b = S.base[c], o = C[c]; if (!b || !o || skip.has(c)) continue;
    const mark = [...Object.values(F), ...Object.values(H)].map(v => v.filter(([d]) => d <= today).length).join() + '/' + V.length; if (seen.get(b) === mark) continue;
    seen.set(b, mark); ch = true;
    if (S._o && S._o.b[c]) { Object.assign(b, S._o.b[c]); delete S._o.b[c]; }   // 게임 안 패치가 덮어쓴 값은 되돌리고, 끝나고 다시 얹는다
    if (S._o && S._o.d[c]) { Object.entries(S._o.d[c]).forEach(([k, v]) => { const x = (S.dmg[c] || {})[k]; if (x) x.b = v; }); delete S._o.d[c]; }
    const K = $.Kit3.S[c] && (kit0[c] ||= $.Kit3.S[c]), kit = K && { ...K };
    if (kit) { V.forEach((v: Dict) => Object.assign(kit, v.kit({ ...kit }))); kit.dm = { ...kit.dm }; $.Kit3.S[c] = kit; }
    for (const [k, v] of Object.entries(H)) {
      const n = v.filter(([d]) => d <= today).length, [, B, R] = v[Math.max(0, n - 1)] as unknown as [string, number[], unknown[]], M = k[0] === '=' ? kit && kit.dm : S.dmg[c], q = k.replace('=', '');
      if (M && M[q] && !(k[0] === '=' && V.some((x: Dict) => (x.kit(K).dm || {})[q] && x.kit(K).dm[q] !== (K.dm || {})[q]))) M[q] = { ...M[q], b: B, r: R };
    }
    for (const [k, v] of Object.entries(F)) {
      const x = at(v, today), [q, f] = k.split('.') as [string, string?];
      if (!f) { b[k] = x; if (SHOW[k]) o.stats[SHOW[k]!] = x; continue; }
      if (f === 'text') { const sp = q === 'P' ? o.passive : o.spells.find((s: Dict) => s.key === q); if (sp) [sp.name, sp.desc] = x as [string, string]; continue; }
      b.sk[q] = { ...b.sk[q], [f]: x };
      const sp = o.spells.find((s: Dict) => s.key === q); if (sp) sp[f === 'cd' ? 'cooldown' : 'cost'] = new Set(x as number[]).size === 1 ? String((x as number[])[0]) : (x as number[]).join('/');
    }
    delete $.Skills.cache[c];
  }
  return ch;
}

/** 아이콘 · 큰 그림 (완전히 리메이크된 챔피언도) */
function pics(today: string): void {
  for (const [c, F] of Object.entries(past.icons) as [string, Record<string, Step[]>][]) {
    const o = $.Champions.byId[c]; if (!o) continue;
    for (const [k, v] of Object.entries(F)) {
      const t = k === 'icon' || k === 'splash' ? o : k === 'P' ? o.passive : o.spells.find((s: Dict) => s.key === k), f = k === 'splash' ? 'splash' : 'icon'; if (!t) continue;
      const p0 = (pic0[c + k] ||= t[f]); t[f] = at(v, today) || p0;
    }
  }
}

/** 챔피언 포지션을 그해 프로 경기에 맞춘다 (문도 = 서폿처럼 지금 · 예외 픽 기준으로 나오지 않게) */
export function syncRoles(today: string, skip: Set<string>): void {
  const M = $.Draft.M; if (!legacyYear() || !M || !M.roles || !$.Champions.all || M === roles) return;
  roles = M; const old = +today.slice(0, 4) >= 2026;
  $.Champions.all.forEach((c: Dict) => {
    pos0[c.id] ||= c.positions; if (skip.has(c.id)) return;
    const r: Record<string, number> = M.roles[$.Stats.name(c.id)] || {}, L = Object.keys(r).filter(k => r[k]! >= .1).sort((a, b) => r[b]! - r[a]!);
    c.positions = old || !L.length ? pos0[c.id] : L;
  });
}
