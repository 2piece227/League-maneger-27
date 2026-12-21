// 타입 붙이기 1차: 인자를 덜 넘겨 부르는 곳(TS2554)이 있는 함수는 뒤쪽 매개변수를 ?(선택)로 (실행 결과는 그대로 · 타입만)
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../../next'), ts = require(path.join(root, 'node_modules/typescript'));
for (let round = 0; round < 6; round++) {
  const cfg = ts.getParsedCommandLineOfConfigFile(path.join(root, 'tsconfig.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
  const prog = ts.createProgram(cfg.fileNames, cfg.options), ch = prog.getTypeChecker();
  const ds = ts.getPreEmitDiagnostics(prog).filter(d => d.code === 2554 && d.file && new RegExp(process.env.ONLY || 'src/engine/').test(d.file.fileName));
  if (!ds.length) { console.log('끝', round); break; }
  const E = {};
  for (const d of ds) {
    const sf = d.file; let call = null;
    (function w(n) { if (n.getStart(sf) <= d.start && d.start < n.getEnd()) { if (ts.isCallExpression(n)) call = n; ts.forEachChild(n, w); } })(sf);
    if (!call) continue;
    const sig = ch.getResolvedSignature(call), decl = sig && sig.declaration; if (!decl || !decl.parameters) continue;
    const got = call.arguments.length, dsf = decl.getSourceFile();
    decl.parameters.forEach((p, i) => { if (i >= got && !p.questionToken && !p.initializer && !p.dotDotDotToken) (E[dsf.fileName] ||= new Set()).add(p.name.getEnd()); });
  }
  let n = 0;
  for (const [f, S] of Object.entries(E)) { let s = fs.readFileSync(f, 'utf8'); [...S].sort((a, b) => b - a).forEach(i => { if (s[i] !== '?') { s = s.slice(0, i) + '?' + s.slice(i); n++; } }); fs.writeFileSync(f, s); }
  console.log('라운드', round, n); if (!n) break;
}
