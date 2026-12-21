// 세이브 버전 + 변환 (3.0.0 8단계)
//   저장 파일 = { version, savedAt, date, label, fantasy, team, state }. version은 저장 형식의 번호
//   형식을 바꿀 때: SAVE_VERSION을 올리고 STEPS에 '그 전 번호 → 다음 번호' 변환을 하나 더한다 (지난 변환은 고치지 않는다)
//   불러올 때(SaveSystem.load · resume) upgrade로 지금 번호까지 차례로 올린다
//   지금 게임보다 새 번호의 저장(새 버전에서 만든 것)은 불러오지 않는다 — 모르는 형식을 옛 코드가 읽고 다시 저장하면 망가진다
export const SAVE_VERSION = 1;

export type SaveFile = { version?: number; state?: Record<string, unknown>; [k: string]: unknown };
export type Upgrade = { ok: true; save: SaveFile; from: number } | { ok: false; reason: 'broken' | 'newer'; from: number };

// STEPS[n]: 번호 n의 저장을 n + 1로 (제자리에서 고친다)
export const STEPS: Record<number, (d: SaveFile) => void> = {
  // 0 → 1: 번호가 없던 아주 예전 저장 (0.5 이전). 내용은 그대로, 번호만 붙인다
  0: () => {},
};

export function versionOf(d: SaveFile): number {
  const v = d.version;
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0;
}

export function upgrade(d: SaveFile | null | undefined, steps: Record<number, (d: SaveFile) => void> = STEPS, target = SAVE_VERSION): Upgrade {
  if (!d || typeof d !== 'object' || !d.state || typeof d.state !== 'object') return { ok: false, reason: 'broken', from: d ? versionOf(d) : 0 };
  const from = versionOf(d);
  if (from > target) return { ok: false, reason: 'newer', from };
  for (let v = from; v < target; v++) {
    const f = steps[v]; if (!f) return { ok: false, reason: 'broken', from };
    f(d); d.version = v + 1;
  }
  return { ok: true, save: d, from };
}
