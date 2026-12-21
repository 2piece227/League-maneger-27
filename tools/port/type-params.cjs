// 타입 붙이기 1차 (4단계 정리): 타입이 없는 매개변수에 이름으로 타입을 붙이고, 파트가 돌려주는 객체를 part()로 감싸 this를 느슨하게 한다
//   g → Game · p, q → MatchPlayer · env → Dict · 나머지 → any (다음 정리에서 좁힌다). 실행 결과는 바뀌지 않는다 (타입만)
const fs = require('fs'), path = require('path');
const ts = require(path.resolve(__dirname, '../../next/node_modules/typescript'));
const TYPE = process.env.TYPES ? JSON.parse(process.env.TYPES) : { g: 'Game', p: 'MatchPlayer', q: 'MatchPlayer', env: 'Dict' };   // TYPES='{"S":"DraftState"}'로 바꿀 수 있다
for (const file of process.argv.slice(2)) {
  const src = fs.readFileSync(file, 'utf8'), sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true);
  const ins = [];
  (function w(n) {
    if ((ts.isFunctionLike(n)) && n.parameters) for (const pr of n.parameters) {
      if (pr.type) continue;
      const nm = ts.isIdentifier(pr.name) ? pr.name.text : null;
      const ty = nm && TYPE[nm] ? TYPE[nm] : 'any';
      const end = pr.name.getEnd();
      // (x) => 꼴의 괄호 없는 화살표는 괄호를 씌운다
      if (ts.isArrowFunction(n) && n.parameters.length === 1 && !src.slice(n.getStart(sf), pr.getStart(sf)).includes('(')) { ins.push([pr.getStart(sf), '(']); ins.push([end, `: ${pr.dotDotDotToken ? 'any[]' : ty})`]); }
      else ins.push([end, pr.dotDotDotToken ? ': any[]' : (pr.questionToken ? '' : '') + `: ${ty}`]);
    }
    if (!process.env.NOPART && ts.isReturnStatement(n) && n.expression && ts.isObjectLiteralExpression(n.expression) && n.expression.properties.length > 3) {
      ins.push([n.expression.getStart(sf), 'part(']); ins.push([n.expression.getEnd(), ')']);
    }
    // def(X, { … }) · Object.assign(X, { … })의 객체도 part()로 (this를 느슨하게)
    if (!process.env.NOPART && ts.isCallExpression(n) && /^(def|Object\.assign)$/.test(n.expression.getText(sf)) && n.arguments[1] && ts.isObjectLiteralExpression(n.arguments[1]) && n.arguments[1].properties.some(p => ts.isMethodDeclaration(p))) {
      ins.push([n.arguments[1].getStart(sf), 'part(']); ins.push([n.arguments[1].getEnd(), ')']);
    }
    ts.forEachChild(n, w);
  })(sf);
  let out = src; ins.sort((a, b) => b[0] - a[0] || 0).forEach(([i, t]) => { out = out.slice(0, i) + t + out.slice(i); });
  fs.writeFileSync(file, out);
  console.log(path.basename(file), ins.length);
}
