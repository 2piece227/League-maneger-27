// 옮긴 DMath가 옛 js/dmath.js와 비트까지 같은 값을 내는지 (Object.is: -0 · NaN까지 구분)
import { createRequire } from 'node:module';
import { DMath } from '../src/core/dmath';

const Old = createRequire(import.meta.url)('../../js/dmath.js') as typeof DMath;

// 고정 시드 수열로 넓은 범위의 값
let h = 12345;
const r = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
const SPECIAL = [0, -0, 1, -1, 0.5, 2, Math.PI, -Math.PI, 1e-300, 1e300, NaN, Infinity, -Infinity, 709.8, -745.2, 1e-9];
const vals = [...SPECIAL, ...Array.from({ length: 3000 }, (_, i) => (r() - 0.5) * (i % 3 === 0 ? 20 : i % 3 === 1 ? 2000 : 2))];

test('한 값 함수 (exp · log · sin · cos · tan · atan)', () => {
  for (const f of ['exp', 'log', 'sin', 'cos', 'tan', 'atan'] as const)
    for (const x of vals) expect(Object.is(DMath[f](x), Old[f](x)), `${f}(${x})`).toBe(true);
});

test('두 값 함수 (pow · atan2 · hypot)', () => {
  const ex = [0, 0.5, 1, 2, 3, 1.5, -1, -2, 0.3, 2.7, 64, 65];
  for (let i = 0; i < vals.length; i++) {
    const a = vals[i]!, b = vals[(i * 7 + 3) % vals.length]!;
    expect(Object.is(DMath.pow(Math.abs(a), ex[i % ex.length]!), Old.pow(Math.abs(a), ex[i % ex.length]!)), `pow(${a})`).toBe(true);
    expect(Object.is(DMath.pow(Math.abs(a), b / 100), Old.pow(Math.abs(a), b / 100))).toBe(true);
    expect(Object.is(DMath.atan2(a, b), Old.atan2(a, b))).toBe(true);
    expect(Object.is(DMath.hypot(a, b), Old.hypot(a, b))).toBe(true);
    expect(Object.is(DMath.hypot(a, b, a - b), Old.hypot(a, b, a - b))).toBe(true);
  }
  expect(DMath.PI).toBe(Old.PI);
});
