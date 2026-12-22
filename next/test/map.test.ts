// 옮긴 맵 · 길찾기(Rift)가 옛 js/matchsim.js의 Rift와 같은 결과를 내는지
//   옛 Rift는 원본 파일에서 그대로 꺼내 돌린다 (옛 코드가 바뀌면 이 시험이 알려 준다)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Rift, type Pt, type LaneName } from '../src/engine/map';
import { RIFT_WALK } from '../src/data/riftwalk';

const js = (f: string) => readFileSync(new URL('../../js/' + f, import.meta.url), 'utf8');
const ms = js('matchsim.js'), i0 = ms.indexOf('const Rift = {'), i1 = ms.indexOf('\n};\n', i0);
const Old: any = new Function('DMath', js('riftwalk.js') + '\n' + ms.slice(i0, i1 + 3) + '\nreturn [Rift, RIFT_WALK];')(createRequire(import.meta.url)('../../js/dmath.js'));
const [OR, OW] = Old;
OR.init();
const R = new Rift();

let h = 777;
const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
const pt = (): Pt => [rnd() * 104 - 2, rnd() * 104 - 2];
const PTS = Array.from({ length: 600 }, pt);

test('지형 자료 = js/riftwalk.js', () => { expect(RIFT_WALK.n).toBe(OW.n); expect([...RIFT_WALK.rows]).toEqual(OW.rows); });

test('노드 · 연결 · 라인 · 그물이 같다', () => {
  expect(R.N).toEqual(OR.N);
  expect(R.adj).toEqual(OR.adj);
  expect(R.L).toEqual(OR.L);
  expect(R.P).toEqual(OR.P);
  expect(R.padj).toEqual(OR.padj);
  expect([...R.bk]).toEqual([...OR.bk]);
  expect([...R.C]).toEqual([...OR.C]);
});

test('벽 · 시야 · 붙이기 · 가운데 · 라인 위치', () => {
  for (let i = 0; i < PTS.length; i++) {
    const p = PTS[i]!, q = PTS[(i * 13 + 5) % PTS.length]!, l = (['top', 'mid', 'bot'] as LaneName[])[i % 3]!;
    expect(R.wall(p)).toBe(OR.wall(p));
    expect(R.los(p, q)).toBe(OR.los(p, q));
    expect(R.snap(p, i % 3)).toEqual(OR.snap(p, i % 3));
    expect(R.center(p, 1 + i % 3)).toEqual(OR.center(p, 1 + i % 3));
    expect(R.proj(l, p)).toEqual(OR.proj(l, p));
    expect(R.twin(i % 2 ? 'B' : 'R', i % 2)).toEqual(OR.twin(i % 2 ? 'B' : 'R', i % 2));
  }
  for (let s = -.1; s <= 1.1; s += .013) for (const l of ['top', 'mid', 'bot'] as LaneName[]) expect(R.lane(l, s)).toEqual(OR.lane(l, s));
});

test('길찾기: nodeNear · path · safePath · wdist', () => {
  const tower = (p: Pt) => (p[0] - 50) ** 2 + (p[1] - 48) ** 2 < 36 || (p[0] - 28) ** 2 + (p[1] - 69) ** 2 < 25;
  for (let i = 0; i < 400; i++) {
    const a = R.snap(PTS[i]!), b = R.snap(PTS[(i * 7 + 11) % PTS.length]!);
    expect(R.nodeNear(PTS[i]!)).toBe(OR.nodeNear(PTS[i]!));
    expect(R.path(a, b)).toEqual(OR.path(a, b));
    expect(R.path(PTS[i]!, b)).toEqual(OR.path(PTS[i]!, b));
    expect(R.safePath(a, b, tower)).toEqual(OR.safePath(a, b, tower));
    expect(R.wdist(a, b)).toBe(OR.wdist(a, b));
  }
});
