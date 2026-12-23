// 서버용 경기 다시 돌리기 묶음 (3.0.0 9단계): node tools/server/build-replay.js [출력=next-build/replay.mjs]
//   새 엔진(next/src/engine) + 엔진이 읽는 옛 데이터 파일(champions · stats · draft · patch) + 고정 데이터(data/*.json)를 ES 모듈 하나로 묶는다
//   eval · new Function을 쓰지 않는다 (엣지 함수 · 워커처럼 동적 코드를 막는 곳에서도 돈다). 바깥 파일 · 네트워크도 읽지 않는다
//   쓰임: const { createReplay } = await import('./replay.mjs'); const R = await createReplay(); R.run(경기 입력) → { win, mvp, t, side, pl }
//   경기 입력은 next/src/engine/input.ts의 MatchInput — 브라우저에서 같은 값으로 만든다
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(__dirname, '../..'), out = process.argv[2] || path.join(root, 'next-build/replay.mjs');
const NE = require(path.join(root, 'tools/golden/node-engine.js'));
const DATA_FILES = ['champions', 'champ-stats', 'champ-base', 'champ-shields', 'champ-clear', 'items', 'item-stats', 'draft-model', 'skill-fx', 'skill-dmg', 'soloq-meta', 'item-builds', 'soloq-casts', 'soloq-skillorder', 'ward-spots'].map(f => 'data/' + f + '.json');
const { src, seasonPerf } = NE.source({ next: ['engine'] });
const DATA = {}; DATA_FILES.forEach(f => { DATA[f] = JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); });
const ver = crypto.createHash('sha256').update(src + JSON.stringify(DATA)).digest('hex').slice(0, 12);
const code = `// LM27 경기 다시 돌리기 (자동 생성: node tools/server/build-replay.js — 직접 고치지 말 것) · ${ver}
export const VERSION = ${JSON.stringify(ver)};
const DATA = JSON.parse(${JSON.stringify(JSON.stringify(DATA))});
const missing = new Set();
const fetch = async u => { const k = String(u).split('?')[0].replace(/^\\.?\\//, ''); if (k in DATA) return { ok: true, json: async () => DATA[k] }; missing.add(k); return { ok: false, json: async () => null }; };
function __engine(__H, fetch, localStorage, setInterval, clearInterval) {
${src}
}
const makeRun = ${NE.makeRun.toString()};
export async function createReplay() {
  const store = new Map(), localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  const H = { seasonPerf: (${seasonPerf}) }, ctx = __engine(H, fetch, localStorage, () => 0, () => {});
  ctx.__H = H;
  await Promise.all([ctx.Champions.load(), ctx.Stats.load(), ctx.CStats.load ? ctx.CStats.load() : null, ctx.__ready]);
  ctx.Sim.V3 = true;
  return { run: makeRun(ctx), missing: [...missing], version: VERSION };
}
`;
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, code);
console.log(`${path.relative(root, out)} ${(code.length / 1024).toFixed(0)}KB · ${ver}`);
