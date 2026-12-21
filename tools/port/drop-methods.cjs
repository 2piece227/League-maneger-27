// 큰 객체 리터럴(엔진 파트가 돌려주는 객체)에서 이름으로 메서드 · 속성을 지운다 (4단계 정리 · 안 쓰는 함수)
//   사용: node tools/port/drop-methods.cjs <파일.ts> 이름1,이름2,…   → 지운 이름 · 못 찾은 이름을 알려 준다
const fs = require('fs'), path = require('path');
const ts = require(path.resolve(__dirname, '../../next/node_modules/typescript'));
const [file, names] = process.argv.slice(2), want = new Set(names.split(','));
const src = fs.readFileSync(file, 'utf8'), sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true);
let big = null;   // 속성이 가장 많은 객체 리터럴
(function walk(n) { if (ts.isObjectLiteralExpression(n) && (ts.isReturnStatement(n.parent) || ts.isVariableDeclaration(n.parent) || (ts.isCallExpression(n.parent) && n.parent.arguments[1] === n && /^(Object\.assign|def)$/.test(n.parent.expression.getText(sf)))) && (!big || n.properties.length > big.properties.length)) big = n; ts.forEachChild(n, walk); })(sf);
const cut = [], found = new Set();
for (const p of big.properties) {
  const nm = p.name && (p.name.text || p.name.escapedText); if (!want.has(nm)) continue;
  found.add(nm);
  let s = p.getFullStart(), e = p.getEnd();
  if (src[e] === ',') e++;
  cut.push([s, e]);
}
let out = src; cut.sort((a, b) => b[0] - a[0]).forEach(([s, e]) => { out = out.slice(0, s) + out.slice(e); });
fs.writeFileSync(file, out);
console.log('지움', [...found].join(','), '| 못 찾음', [...want].filter(x => !found.has(x)).join(',') || '-');
