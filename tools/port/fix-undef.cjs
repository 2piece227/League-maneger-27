// 타입 붙이기 1차: noUncheckedIndexedAccess 때문에 '없을 수도 있다'(TS2532 · TS18048)로 나온 값 바로 뒤에 !를 붙인다 (실행 결과는 그대로 · 타입만)
//   node tools/port/fix-undef.cjs — next/tsconfig.json으로 검사해 오류 범위(시작 · 길이)를 그대로 쓴다, 없어질 때까지 반복
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../../next'), ts = require(path.join(root, 'node_modules/typescript'));
const cfgPath = path.join(root, 'tsconfig.json');
for (let round = 0; round < 10; round++) {
  const cfg = ts.getParsedCommandLineOfConfigFile(cfgPath, {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
  const prog = ts.createProgram(cfg.fileNames, cfg.options);
  const ds = ts.getPreEmitDiagnostics(prog).filter(d => d.file && new RegExp(process.env.ONLY || 'src/engine/flow/').test(d.file.fileName) && (d.code === 2532 || d.code === 18048));
  if (!ds.length) { console.log('끝', round); break; }
  const by = {}; for (const d of ds) (by[d.file.fileName] ||= new Set()).add(d.start + d.length);
  let n = 0;
  for (const [f, set] of Object.entries(by)) { let s = fs.readFileSync(f, 'utf8'); [...set].sort((a, b) => b - a).forEach(i => { if (s[i] !== '!') { s = s.slice(0, i) + '!' + s.slice(i); n++; } }); fs.writeFileSync(f, s); }
  console.log('라운드', round, n);
}
