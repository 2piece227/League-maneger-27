// 타입 붙이기 (게임 · 화면 파일): 실행 중에 속성을 더해 가는 객체 상자(const X = { … })에 : Dict를 붙인다 (실행 결과는 그대로 · 타입만)
//   node tools/port/open-dict.cjs next/src/game/a.ts … — 함수 안의 빈 상자({}) · 빈 배열([]) · null로 시작하는 변수도 함께
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../../next'), ts = require(path.join(root, 'node_modules/typescript'));
for (const f of process.argv.slice(2)) {
  let s = fs.readFileSync(f, 'utf8'); const sf = ts.createSourceFile(f, s, 99, true), E = []; let need = false;
  (function w(n) {
    if (ts.isVariableDeclaration(n) && !n.type && ts.isIdentifier(n.name) && !(n.parent.parent && ts.isForInStatement(n.parent.parent))) {
      const i = n.initializer;
      if (i && ts.isObjectLiteralExpression(i)) { E.push([n.name.getEnd(), ': Dict']); need = true; }
      else if (i && ts.isArrayLiteralExpression(i) && !i.elements.length) E.push([n.name.getEnd(), ': any[]']);
      else if ((!i || i.kind === ts.SyntaxKind.NullKeyword) && !ts.isForOfStatement(n.parent.parent)) E.push([n.name.getEnd(), ': any']);
    }
    ts.forEachChild(n, w);
  })(sf);
  E.sort((a, b) => b[0] - a[0]).forEach(([p, t]) => { s = s.slice(0, p) + t + s.slice(p); });
  if (need && !/import type \{[^}]*\bDict\b/.test(s)) {
    const rel = path.relative(path.dirname(path.resolve(f)), path.resolve(path.dirname(f), '..', 'engine/types')).replace(/\\/g, '/');
    const im = sf.statements.filter(ts.isImportDeclaration || (() => false))[0], line = `import type { Dict } from '${rel}';\n`;
    if (im) { const at = s.indexOf(im.getText(sf)); s = s.slice(0, at) + line + s.slice(at); }
    else { const m = s.match(/^(?:\/\/[^\n]*\n|\s*\n)*/)[0].length; s = s.slice(0, m) + line + s.slice(m); }
  }
  fs.writeFileSync(f, s); console.log(path.basename(f), E.length);
}
