// 없는 함수를 부르는 곳 찾기: node tools/port/missing.cjs — X.이름(…)인데 소스 어디에도 그 이름을 만드는 곳이 없는 것
//   객체 상자가 Dict라 타입 검사로는 안 잡히는 오타 · 지운 함수 부르기를 본다 (typeof · ?. · && 로 확인하고 부르는 곳은 뺀다)
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), ts = require(path.join(root, 'next/node_modules/typescript'));
const list = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? list(path.join(d, e.name)) : [path.join(d, e.name)]).filter(f => /\.tsx?$/.test(f));
const X = {}, calls = [], base = e => { while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e)) e = e.expression; const t = e.getText().replace(/^\$\./, ''); return /^[A-Z]\w+$/.test(t) ? t : null; };
const made = new Set(), std = new Set([Object, Array, String, Number, Map, Set, Promise, Date, RegExp, Function, WeakMap].flatMap(C => [...Object.getOwnPropertyNames(C), ...Object.getOwnPropertyNames(C.prototype)]));
const add = (o, n) => (X[o] ||= new Set()).add(n), openObj = new Set();
const un = i => { while (i && (ts.isAsExpression(i) || ts.isParenthesizedExpression(i))) i = i.expression; if (i && ts.isCallExpression(i) && i.arguments[0]) i = un(i.arguments[0]); return i; };
const keys = (o, lit) => lit.properties.forEach(p => { if (ts.isSpreadAssignment(p)) openObj.add(o); else if (p.name) add(o, p.name.getText().replace(/['"]/g, '')); });
for (const f of list(path.join(root, 'next/src'))) {
  const sf = ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), 99, true, /x$/.test(f) ? 4 : 3);
  (function w(n, own) {
    if ((ts.isPropertyAssignment(n) || ts.isShorthandPropertyAssignment(n) || ts.isMethodDeclaration(n) || ts.isGetAccessor(n)) && n.name) made.add(n.name.getText().replace(/['"]/g, ''));
    if (ts.isBinaryExpression(n) && ts.isPropertyAccessExpression(n.left) && /=$/.test(n.operatorToken.getText()) && !/^[=!]==?$|^[<>]=$/.test(n.operatorToken.getText())) made.add(n.left.name.text);
    if (ts.isVariableDeclaration(n) && ts.isObjectBindingPattern(n.name)) n.name.elements.forEach(e => made.add(e.name.getText()));
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name)) { const l = un(n.initializer); if (l && ts.isObjectLiteralExpression(l)) { keys(n.name.text, l); own = n.name.text; } }
    if (ts.isBinaryExpression(n) && n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && n.operatorToken.kind <= ts.SyntaxKind.LastAssignment && ts.isPropertyAccessExpression(n.left)) {
      const o = n.left.expression.kind === ts.SyntaxKind.ThisKeyword ? own : base(n.left.expression), l = un(n.right); if (o) add(o, n.left.name.text);
      if (n.left.expression.getText() === '$' && l && ts.isObjectLiteralExpression(l)) { keys(n.left.name.text, l); own = n.left.name.text; } else if (o && l && ts.isFunctionExpression(l)) own = o;
    }
    if (ts.isCallExpression(n)) {
      const a0 = n.arguments[0], c = n.expression.getText();
      if (/^(Object\.assign|def)$/.test(c) && a0) { const o = base(a0); if (o) { n.arguments.slice(1).forEach(a => { const l = un(a); if (l && ts.isObjectLiteralExpression(l)) keys(o, l); else openObj.add(o); }); own = o; } }
      if (ts.isPropertyAccessExpression(n.expression) && !n.expression.questionDotToken && !n.questionDotToken) { const e = n.expression.expression, o = e.kind === ts.SyntaxKind.ThisKeyword ? own : base(e);
        if (o) { let g = false; for (let p = n.parent, i = 0; p && i < 8; p = p.parent, i++) if ((ts.isBinaryExpression(p) || ts.isConditionalExpression(p) || ts.isIfStatement(p)) && p.getText().split(o + '.' + n.expression.name.text).length > 2) g = true;
          calls.push([o, n.expression.name.text, f, sf.getLineAndCharacterOfPosition(n.getStart()).line + 1, g]); } }
    }
    ts.forEachChild(n, c => w(c, own));
  })(sf, null);
}
let n = 0; for (const [o, k, f, l, g] of calls) if (X[o] && !openObj.has(o) && !made.has(k) && !std.has(k) && !g && !['hasOwnProperty', 'toString'].includes(k)) { n++; console.log(`${o}.${k}() 없음 — ${path.relative(root, f)}:${l}`); }
console.log(`객체 ${Object.keys(X).length}개 · 부르는 곳 ${calls.length}곳 · 없는 것 ${n}`);
