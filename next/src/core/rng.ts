// 시드 무작위 — 옛 코드와 같은 값을 내야 한다 (같은 시드 → 같은 경기)
//   seeded: 옛 Sim.rng(seed)  (js/matchsim.js) — 경기 하나의 무작위 흐름
//   hash01: 옛 G.rand(key, salt) (js/gameui.js) — 문자열 하나로 0~1 값 (밴픽 AI · 패치 · 성장 등)

export type Rng = () => number;

/** 옛 Sim.rng와 같은 수열 (0 이상 1 미만) */
export function seeded(seed: string): Rng {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** 옛 G.rand와 같은 값: 0.0000 ~ 0.9999 (1만 단계). 두 칸 글자(이모지)는 앞 칸만 섞는다 */
export function hash01(key: string, salt = ''): number {
  const s = key + '|' + salt, L = s.length;
  let h = 2166136261;
  for (let i = 0; i < L; i++) {
    const c = s.charCodeAt(i);
    h ^= c;
    h = Math.imul(h, 16777619);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < L) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) i++;
    }
  }
  return ((h >>> 0) % 10000) / 10000;
}
