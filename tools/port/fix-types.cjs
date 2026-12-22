// 타입 붙이기 1차 (남은 오류 자동 정리, 실행 결과는 그대로 · 타입만)
//   TS2683(this가 any): 감싼 function에 this: any 매개변수 · TS7053(리터럴 객체를 아무 키로 읽기): (객체 as Dict)[키]
//   TS7005 · 7034 · 7022 · 7023(타입 없는 변수 · 함수): 선언에 : any
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../../next'), ts = require(path.join(root, 'node_modules/typescript'));
for (let round = 0; round < 6; round++) {
  const cfg = ts.getParsedCommandLineOfConfigFile(path.join(root, 'tsconfig.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
  const prog = ts.createProgram(cfg.fileNames, cfg.options);
  const ds = ts.getPreEmitDiagnostics(prog).filter(d => d.file && new RegExp(process.env.ONLY || 'src/engine/flow/').test(d.file.fileName) && [2683, 7053, 7005, 7034, 7022, 7023].includes(d.code));
  if (!ds.length) { console.log('끝', round); break; }
  const edits = {};
  const at = (sf, pos, test) => { let hit = null; (function w(n) { if (n.getStart(sf) <= pos && pos < n.getEnd()) { if (test(n)) hit = n; ts.forEachChild(n, w); } })(sf); return hit; };
  for (const d of ds) {
    const sf = prog.getSourceFile(d.file.fileName), E = (edits[d.file.fileName] ||= new Map());
    if (d.code === 2683) {
      let fn = at(sf, d.start, n => ts.isFunctionExpression(n) || ts.isFunctionDeclaration(n));
      if (fn && !(fn.parameters[0] && fn.parameters[0].name.getText(sf) === 'this')) { const open = fn.parameters.pos; E.set(open, fn.parameters.length ? 'this: any, ' : 'this: any'); }
    } else if (d.code === 7053) {
      const ea = at(sf, d.start, n => ts.isElementAccessExpression(n) && n.getStart(sf) === d.start);
      if (ea) { E.set(ea.expression.getStart(sf), '('); E.set(ea.expression.getEnd(), ' as Dict)'); }
    } else {
      const v = at(sf, d.start, n => (ts.isVariableDeclaration(n) && !n.type) || ts.isFunctionDeclaration(n));
      if (v && ts.isVariableDeclaration(v)) E.set(v.name.getEnd(), ': any');
      else if (v && ts.isFunctionDeclaration(v)) E.set(v.parameters.end + 1, ': any');
    }
  }
  let n = 0;
  for (const [f, M] of Object.entries(edits)) { let s = fs.readFileSync(f, 'utf8'); [...M.entries()].sort((a, b) => b[0] - a[0]).forEach(([i, t]) => { s = s.slice(0, i) + t + s.slice(i); n++; }); fs.writeFileSync(f, s); }
  console.log('라운드', round, n); if (!n) break;
}
