// 옛 파일의 맨 위 선언 이름 (screens.py가 씀): node tools/port/toplevel.cjs 파일 → {"names":[…]}
//   맨 위 const만 허용 — let · var · function · class · 구조 분해가 있으면 멈춘다 (옛 파일 자리에서 const로 다시 선언하므로: var · function은 window 속성, let은 나중 대입이 따로 논다)
const ts = require('../../next/node_modules/typescript'), fs = require('fs');
const file = process.argv[2], sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
const names = [];
for (const s of sf.statements) {
  const stop = m => { console.error(file + ': ' + m + ' — 손으로 옮길 것'); process.exit(1); };
  if (ts.isVariableStatement(s) && !(s.declarationList.flags & ts.NodeFlags.Const)) stop('맨 위 let · var');
  if (ts.isVariableStatement(s)) s.declarationList.declarations.forEach(d => { if (!ts.isIdentifier(d.name)) { console.error(file + ': 맨 위 구조 분해'); process.exit(1); } names.push(d.name.text); });
  else if (ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s)) stop('맨 위 function · class');
}
console.log(JSON.stringify({ names }));
// 엄격 모드 확인: 선언 없이 대입하는 이름(옛 파일에서는 전역이 생기던 것)이 있으면 알린다 (stderr, 멈추지는 않음)
{
  const host = ts.createCompilerHost({ allowJs: true, noLib: true }), src = sf.text;
  host.getSourceFile = n => n === 'x.js' ? ts.createSourceFile('x.js', src, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS) : undefined;
  host.fileExists = n => n === 'x.js'; host.readFile = n => n === 'x.js' ? src : undefined;
  const prog = ts.createProgram(['x.js'], { allowJs: true, noLib: true, noResolve: true, types: [] }, host), ck = prog.getTypeChecker(), x = prog.getSourceFile('x.js'), bad = new Set();
  const real = d => ts.isVariableDeclaration(d) || ts.isFunctionDeclaration(d) || ts.isClassDeclaration(d) || ts.isParameter(d) || ts.isBindingElement(d) || ts.isFunctionExpression(d) || ts.isClassExpression(d) || ts.isCatchClause(d.parent || {});
  (function v(n) {
    if (ts.isBinaryExpression(n) && n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && n.operatorToken.kind <= ts.SyntaxKind.LastAssignment && ts.isIdentifier(n.left)) {
      const s = ck.getSymbolAtLocation(n.left); if (!s || !(s.declarations || []).some(real)) bad.add(n.left.text);
    }
    ts.forEachChild(n, v);
  })(x);
  if (bad.size) console.error(file + ': 선언 없이 대입 ' + [...bad].join(','));
}
