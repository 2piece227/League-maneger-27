import { describe, expect, it } from 'vitest';
import { fit, imports, isImport, over, room } from '../src/rules/residency';
const R = ['TOP', 'JGL', 'MID', 'BOT', 'SUP'], K = 'South Korea', U = 'United States';
const p = (id: string, role: string, nation: string, ovr = 80) => ({ id, role, nation, ovr });
const line = (n: string[]) => R.map((r, i) => p('p' + i, r, n[i]!, 80 + i));
describe('비거주 선수 규정', () => {
  it('국적 · 예외 · 모르는 국적', () => {
    expect(isImport(p('x', 'TOP', K), 'LCK')).toBe(false); expect(isImport(p('x', 'TOP', K), 'LCS')).toBe(true);
    expect(isImport(p('impact', 'TOP', K), 'LCS')).toBe(false); expect(isImport(p('impact', 'TOP', K), 'LEC')).toBe(true);
    expect(isImport(p('x', 'TOP', ''), 'LPL')).toBe(false);
  });
  it('새 커리어에서만', () => { const l = line([K, K, K, U, U]); expect(over({ impRule: true }, l, 'LCS')).toBe(1); expect(over({}, l, 'LCS')).toBe(0); });
  it('자리: 다른 포지션에 이미 2명이면 없음', () => {
    const t = { league: 'LCS', players: line([K, K, U, U, U]) };
    expect(room(t, p('n', 'MID', K), R)).toBe(false); expect(room(t, p('n', 'TOP', K), R)).toBe(true); expect(room(t, p('n', 'MID', U), R)).toBe(true);
  });
  it('손해가 적은 자리부터 거주 선수로', () => {
    const out = fit(line([K, K, K, U, U]), 'LCS', R, r => [p('r' + r, r, U, r === 'JGL' ? 79 : 60)]);
    expect(imports(out, 'LCS')).toBe(2); expect(out[1]!.id).toBe('rJGL');
  });
});
