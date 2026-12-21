// 옛 전역 이름 → $.이름, 범위를 보고 바꾼다 (3.0.0 1차 옮김): node tools/port/globals.cjs 파일 [뺄이름,…] > 결과
//   js/*.js가 정의하는 전역 중, 이 파일 안에서 선언되지 않은(지역 변수 · 매개변수가 아닌) 이름만 바꾼다. 줄 수는 그대로
//   stderr: 바꾼 이름들 (쉼표)
const ts = require('../../next/node_modules/typescript'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), file = process.argv[2], skip = new Set((process.argv[3] || '').split(',').filter(Boolean));
const defs = new Set();
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) { const s = fs.readFileSync(p, 'utf8'); for (const m of s.matchAll(/^(?:const|var|let|function|class) ([A-Za-z_$][\w$]*)/gm)) defs.add(m[1]); for (const m of s.matchAll(/window\.([A-Za-z_$][\w$]*) =/g)) defs.add(m[1]); } } })(path.join(root, 'js'));
const src = fs.readFileSync(file, 'utf8');
const host = ts.createCompilerHost({ allowJs: true, noLib: true });
const orig = host.getSourceFile; host.getSourceFile = (n, l) => n === 'x.js' ? ts.createSourceFile('x.js', src, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS) : undefined;
host.fileExists = n => n === 'x.js'; host.readFile = n => n === 'x.js' ? src : undefined;
const prog = ts.createProgram(['x.js'], { allowJs: true, noLib: true, noResolve: true, types: [] }, host), sf = prog.getSourceFile('x.js'), ck = prog.getTypeChecker();
const edits = [], used = new Set();
const isRef = id => {
  const p = id.parent;
  if (ts.isPropertyAccessExpression(p) && p.name === id) return false;
  if ((ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p) || ts.isPropertyDeclaration(p) || ts.isGetAccessor(p) || ts.isSetAccessor(p)) && p.name === id) return false;
  if (ts.isVariableDeclaration(p) && p.name === id) return false;
  if ((ts.isFunctionDeclaration(p) || ts.isFunctionExpression(p) || ts.isClassDeclaration(p) || ts.isParameter(p)) && p.name === id) return false;
  if (ts.isBindingElement(p)) return false;
  if (ts.isLabeledStatement(p) || ts.isBreakStatement(p) || ts.isContinueStatement(p)) return false;
  return true;
};
(function visit(n) {
  if (ts.isIdentifier(n) && defs.has(n.text) && !skip.has(n.text) && isRef(n)) {
    const sym = ck.getSymbolAtLocation(n);
    // JS 파일에서는 'X.y = …'만 있어도 X를 선언으로 본다 → 진짜 선언(변수 · 함수 · 클래스 · 매개변수)이 있을 때만 지역
    const real = d => ts.isVariableDeclaration(d) || ts.isFunctionDeclaration(d) || ts.isClassDeclaration(d) || ts.isParameter(d) || ts.isBindingElement(d) || ts.isFunctionExpression(d) || ts.isClassExpression(d);
    if (!sym || !(sym.declarations || []).some(real)) {
      used.add(n.text);
      if (ts.isShorthandPropertyAssignment(n.parent)) edits.push([n.getEnd(), n.getEnd(), ': $.' + n.text]);
      else edits.push([n.getStart(), n.getStart(), '$.']);
    }
  }
  ts.forEachChild(n, visit);
})(sf);
let out = src; edits.sort((a, b) => b[0] - a[0]).forEach(([a, b, t]) => { out = out.slice(0, a) + t + out.slice(b); });
process.stdout.write(out); process.stderr.write([...used].sort().join(',') + '\n');
