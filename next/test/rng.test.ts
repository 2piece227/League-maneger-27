// 옮긴 무작위 함수가 옛 코드(js/matchsim.js Sim.rng · js/gameui.js G.rand)와 똑같은 값을 내는지
//   옛 함수는 원본 파일에서 그대로 읽어 와 비교한다 (옛 코드가 바뀌면 이 시험이 바로 알려 준다)
import { readFileSync } from 'node:fs';
import { seeded, hash01 } from '../src/core/rng';

const old = (file: string, re: RegExp, wrap: (body: string) => string) => {
  const src = readFileSync(new URL('../../js/' + file, import.meta.url), 'utf8'), m = src.match(re);
  if (!m) throw new Error(file + '에서 옛 함수를 찾지 못했습니다');
  return new Function('return ' + wrap(m[0]))();
};
const oldRng = old('matchsim.js', /rng\(seed\) \{.*?return \(\(h \^= h >>> 16\) >>> 0\) \/ 4294967296; \}; \}/, b => '{ ' + b + ' }.rng') as (s: string) => () => number;
const oldRand = old('gameui.js', /rand\(key, salt = ''\) \{[\s\S]*?\n  \},/, b => '{ ' + b + ' }.rand') as (k: string, s?: string) => number;

const SEEDS = ['gm0:1:sim', 'gm199:1:sim', '', '한글 시드', 'emoji🙂seed', 'x'.repeat(300)];

test('seeded = 옛 Sim.rng (시드마다 1000개)', () => {
  for (const s of SEEDS) {
    const a = seeded(s), b = oldRng(s);
    for (let i = 0; i < 1000; i++) expect(a()).toBe(b());
  }
});

test('hash01 = 옛 G.rand', () => {
  for (const s of SEEDS) for (const salt of ['', 'mt', 'ai', 'cn', '🙂']) expect(hash01(s, salt)).toBe(oldRand(s, salt));
});
