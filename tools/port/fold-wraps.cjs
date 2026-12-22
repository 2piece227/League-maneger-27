// 겹 합치기 (5단계 정리): kit3.ts의 W('이름', function (old, …) { … }) 감싸기를 combat3.ts의 Sim3 메서드 한 벌로 합친다
//   old.call(this, 인자) → combat3에 그 메서드가 있으면 ((매개변수) => { 원래 본문 })(인자), 없으면(Sim2에서 물려받음) Sim2.이름.call(this, 인자)
//   W 문장은 kit3.ts에서 지운다. 실행 결과는 그대로 (감싸는 순서: combat3 정의 → kit3 감싸기 — 사이에 같은 이름을 바꾸는 파일 없음)
const fs = require('fs'), path = require('path');
const ts = require(path.resolve(__dirname, '../../next/node_modules/typescript'));
const dir = path.resolve(__dirname, '../../next/src/engine/combat');
const kf = path.join(dir, 'kit3.ts'), cf = path.join(dir, 'combat3.ts');
let ks = fs.readFileSync(kf, 'utf8'), cs = fs.readFileSync(cf, 'utf8');
const kt = ts.createSourceFile(kf, ks, 99, true), ct = ts.createSourceFile(cf, cs, 99, true);
let obj = null; (function w(n) { if (ts.isObjectLiteralExpression(n) && ts.isCallExpression(n.parent) && /^(def|Object\.assign)$/.test(n.parent.expression.getText(ct)) && n.parent.arguments[0].getText(ct) === 'Sim3') obj = n; ts.forEachChild(n, w); })(ct);
const props = new Map(obj.properties.map(p => [p.name && p.name.text, p]));
const ws = []; (function w(n) { if (ts.isExpressionStatement(n) && ts.isCallExpression(n.expression) && n.expression.expression.getText(kt) === 'W' && n.expression.arguments.length === 2) ws.push(n); ts.forEachChild(n, w); })(kt);
const cEdits = [], kEdits = [], add = [];
for (const st of ws) {
  const [nmN, fn] = st.expression.arguments, name = nmN.text;
  const params = fn.parameters.slice(1).map(p => p.getText(kt)).join(', ');
  const orig = props.get(name);
  let body = fn.body.getText(kt);
  // old.call(this, …) 바꾸기 (본문 안의 위치를 뒤에서부터)
  const reps = [];
  (function w(n) { if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.expression.getText(kt) === 'old' && n.expression.name.text === 'call') reps.push(n); ts.forEachChild(n, w); })(fn.body);
  const off = fn.body.getStart(kt);
  reps.sort((a, b) => b.getStart(kt) - a.getStart(kt)).forEach(c => {
    const args = c.arguments.slice(1).map(a => a.getText(kt)).join(', ');
    let r;
    if (orig) { const op = (orig.parameters || orig.initializer.parameters).map(p => p.getText(ct)).join(', '); const ob = (orig.body || orig.initializer.body); r = `((${op}) => ${ts.isBlock(ob) ? ob.getText(ct) : '(' + ob.getText(ct) + ')'})(${args})`; }
    else r = `Sim2.${name}.call(this${args ? ', ' + args : ''})`;
    body = body.slice(0, c.getStart(kt) - off) + r + body.slice(c.getEnd() - off);
  });
  const method = `    // ${name}: 전투 기본 + Kit3 명세 (옛 kit3.js가 감싸던 것을 한 곳에 — 5단계 정리)\n    ${name}(${params}) ${body}`;
  if (orig) cEdits.push([orig.getFullStart(), orig.getEnd(), '\n' + method]);
  else add.push(method);
  kEdits.push([st.getFullStart(), st.getEnd(), '']);
}
// combat3: 바꾸고 · 없던 것은 객체 끝에 더한다
const last = obj.properties[obj.properties.length - 1];
{ const at = cs[last.getEnd()] === ',' ? last.getEnd() + 1 : last.getEnd(); cEdits.push([at, at, (cs[last.getEnd()] === ',' ? '' : ',') + '\n' + add.join(',\n') + (add.length ? ',' : '')]); }
cEdits.sort((a, b) => b[0] - a[0]).forEach(([s, e, t]) => { cs = cs.slice(0, s) + t + cs.slice(e); });
kEdits.sort((a, b) => b[0] - a[0]).forEach(([s, e, t]) => { ks = ks.slice(0, s) + t + ks.slice(e); });
fs.writeFileSync(cf, cs); fs.writeFileSync(kf, ks);
console.log('합침', ws.map(s => s.expression.arguments[0].text).join(' '), '| combat3에 새로', add.length);
