// 타입 붙이기 마무리 (실행 결과는 그대로 · 타입만): ONLY='src/(game|ui)/' node tools/port/fix-loose.cjs
//   this에 없는 속성: 그 객체 상자에 as Dict · 화면 요소 등 나머지: (식 as any) · 'null일 수 있다': ! · 이름 없음(TS2304)은 손으로 본다 (진짜 실수일 수 있다)
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../../next'), ts = require(path.join(root, 'node_modules/typescript'));
for (let round = 0; round < 5; round++) {
  const cfg = ts.getParsedCommandLineOfConfigFile(path.join(root, 'tsconfig.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
  const prog = ts.createProgram(cfg.fileNames, cfg.options), E = {};
  const ds = ts.getPreEmitDiagnostics(prog).filter(d => d.file && new RegExp(process.env.ONLY || 'src/(game|ui)/[a-z0-9]+\\.ts$').test(d.file.fileName) && d.code !== 2304);
  if (!ds.length) { console.log('끝', round); break; }
  for (const d of ds) {
    const sf = d.file, T = (E[sf.fileName] ||= new Map()), put = (p, t) => T.set(p + '|' + t, [p, t]);
    let exact = null, inner = null; (function w(n) { if (n.getStart(sf) <= d.start && d.start < n.getEnd()) { inner = n; if (n.getStart(sf) === d.start && n.getEnd() === d.start + d.length && !exact) exact = n; ts.forEachChild(n, w); } })(sf);
    const cast = e => { put(e.getStart(sf), '('); put(e.getEnd(), ' as any)'); };
    if ([18047, 2531, 2532, 18048, 2721].includes(d.code)) { put(d.start + d.length, '!'); continue; }
    if ([2339, 2551].includes(d.code)) {
      const pa = inner.parent; if (!ts.isPropertyAccessExpression(pa)) continue; const e = pa.expression;
      if (e.kind === ts.SyntaxKind.ThisKeyword) {
        let o = e; while (o && !((ts.isMethodDeclaration(o) || ts.isFunctionExpression(o)) && (ts.isObjectLiteralExpression(o.parent) || ts.isPropertyAssignment(o.parent)))) o = o.parent;   // this의 주인 상자
        while (o && !(ts.isObjectLiteralExpression(o) && !ts.isPropertyAssignment(o.parent))) o = o.parent;
        if (o && !ts.isAsExpression(o.parent) && !ts.isVariableDeclaration(o.parent)) { put(o.getEnd(), ' as Dict'); continue; }
      }
      cast(e); continue;
    }
    if (d.code === 2683) { let fn = inner; while (fn && !(ts.isFunctionExpression(fn) || ts.isFunctionDeclaration(fn) || ts.isMethodDeclaration(fn))) fn = fn.parent; if (fn && !(fn.parameters[0] && fn.parameters[0].name.getText(sf) === 'this')) put(fn.parameters.pos, fn.parameters.length ? 'this: any, ' : 'this: any'); continue; }
    if (exact && ts.isSpreadElement(exact)) exact = exact.expression;
    if (exact && / as any$/.test(exact.getText(sf))) exact = null;
    if (exact && ts.isExpression(exact) && [2538, 2571, 18046, 2345, 2362, 2363, 2488, 2769].includes(d.code)) cast(exact); else if (round) console.log('손으로:', path.basename(sf.fileName), sf.getLineAndCharacterOfPosition(d.start).line + 1, d.code, ts.flattenDiagnosticMessageText(d.messageText, ' ').slice(0, 120));
  }
  let n = 0; for (const [f, M] of Object.entries(E)) { let s = fs.readFileSync(f, 'utf8'); [...M.values()].sort((a, b) => b[0] - a[0] || (a[1] === '(' ? -1 : 1)).forEach(([p, t]) => { s = s.slice(0, p) + t + s.slice(p); n++; }); if (/ as Dict/.test(s) && !/import type \{[^}]*Dict/.test(s)) s = s.replace(/^(?=(export|import|const) )/m, `import type { Dict } from '../engine/types';\n`); fs.writeFileSync(f, s); }
  console.log('라운드', round, n); if (!n) break;
}
