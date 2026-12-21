// 함수 사용 조사용 계측 (임시): 큰 객체 리터럴의 메서드 맨 앞에 globalThis.__HIT('파일:이름')를 넣는다 / --undo로 되돌린다 (git checkout 권장)
const fs = require('fs'), path = require('path');
const ts = require(path.resolve(__dirname, '../../next/node_modules/typescript'));
for (const file of process.argv.slice(2)) {
  const src = fs.readFileSync(file, 'utf8'), sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true), tag = path.basename(file, '.ts');
  let big = null; (function w(n) { if (ts.isObjectLiteralExpression(n) && ts.isReturnStatement(n.parent) && (!big || n.properties.length > big.properties.length)) big = n; ts.forEachChild(n, w); })(sf);
  const ins = [];
  for (const p of big.properties) {
    const nm = p.name && (p.name.text || p.name.escapedText); let body = null;
    if (ts.isMethodDeclaration(p)) body = p.body;
    else if (ts.isPropertyAssignment(p) && (ts.isArrowFunction(p.initializer) || ts.isFunctionExpression(p.initializer))) body = p.initializer.body;
    if (!body) continue;
    const call = `globalThis.__HIT && globalThis.__HIT(${JSON.stringify(tag + ':' + nm)})`;
    if (ts.isBlock(body)) ins.push([body.getStart() + 1, call + ';']);
    else ins.push([body.getStart(), `(${call}, `], [body.getEnd(), ')']);
  }
  let out = src; ins.sort((a, b) => b[0] - a[0]).forEach(([i, t]) => { out = out.slice(0, i) + t + out.slice(i); });
  fs.writeFileSync(file, out); console.log(file, ins.length);
}
