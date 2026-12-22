// 겹 합치기 (4단계 정리): 기본 판 메서드(…Base)를 부르는 곳에 본문을 그대로 넣고 기본 판을 지운다
//   node tools/port/inline-base.cjs <기본 판이 있는 파일> <부르는 파일> 이름1,이름2,…
//   this.이름(인자)            → ((매개변수) => { 본문 })(인자)      — 화살표라 this · return이 그대로
//   (...x) => this.이름(...x)   → (매개변수) => { 본문 }
//   부르는 곳이 정확히 한 군데일 때만 바꾼다. 본문이 쓰는 바깥 이름이 부르는 파일의 맨 위 이름과 겹치면 멈춘다
const fs = require('fs'), path = require('path');
const ts = require(path.resolve(__dirname, '../../next/node_modules/typescript'));
const [baseFile, useFile, names] = process.argv.slice(2);
const parse = f => { const s = fs.readFileSync(f, 'utf8'); return { s, sf: ts.createSourceFile(f, s, ts.ScriptTarget.Latest, true) }; };
const bigOf = sf => { let big = null; (function w(n) { if (ts.isObjectLiteralExpression(n) && ts.isReturnStatement(n.parent) && (!big || n.properties.length > big.properties.length)) big = n; ts.forEachChild(n, w); })(sf); return big; };
const nm = p => p.name && (p.name.text || p.name.escapedText);
// 부르는 파일의 위쪽(모듈 · 파트 함수) 이름: 본문의 자유 이름과 겹치면 뜻이 바뀐다
function scopeNames(sf, big) {
  const out = new Set();
  const add = d => { if (d.name && ts.isIdentifier(d.name)) out.add(d.name.text); else if (d.name && ts.isObjectBindingPattern(d.name)) d.name.elements.forEach(e => out.add(e.name.text)); };
  sf.statements.forEach(st => { if (ts.isVariableStatement(st)) st.declarationList.declarations.forEach(add); if (ts.isFunctionDeclaration(st) && st.name) out.add(st.name.text); });
  let fn = big.parent; while (fn && !ts.isArrowFunction(fn) && !ts.isFunctionDeclaration(fn)) fn = fn.parent;
  if (fn && fn.body && ts.isBlock(fn.body)) fn.body.statements.forEach(st => { if (ts.isVariableStatement(st)) st.declarationList.declarations.forEach(add); });
  if (fn) fn.parameters.forEach(add);
  return out;
}
function freeNames(node) {
  const declared = new Set(), used = new Set();
  (function w(n) {
    if ((ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isFunctionDeclaration(n) || ts.isBindingElement(n)) && n.name && ts.isIdentifier(n.name)) declared.add(n.name.text);
    if (ts.isIdentifier(n)) {
      const p = n.parent;
      const isProp = (ts.isPropertyAccessExpression(p) && p.name === n) || (ts.isPropertyAssignment(p) && p.name === n) || (ts.isMethodDeclaration(p) && p.name === n) || ts.isShorthandPropertyAssignment(p) && false;
      if (!isProp) used.add(n.text);
    }
    ts.forEachChild(n, w);
  })(node);
  return [...used].filter(x => !declared.has(x));
}
const want = names.split(',');
let B = parse(baseFile), U = baseFile === useFile ? B : parse(useFile);
for (const name of want) {
  B = parse(baseFile); U = baseFile === useFile ? B : parse(useFile);
  const bp = bigOf(B.sf).properties.find(p => nm(p) === name); if (!bp) { console.log('없음', name); process.exit(1); }
  let params, body;
  if (ts.isMethodDeclaration(bp)) { params = bp.parameters; body = bp.body; }
  else if (ts.isPropertyAssignment(bp) && (ts.isArrowFunction(bp.initializer) || ts.isFunctionExpression(bp.initializer))) { params = bp.initializer.parameters; body = bp.initializer.body; }
  else { console.log('함수가 아님', name); process.exit(1); }
  const ptxt = params.map(p => p.getText(B.sf)).join(', ');
  const btxt = ts.isBlock(body) ? body.getText(B.sf) : `{ return ${body.getText(B.sf)}; }`;
  // 부르는 곳
  const calls = [];
  (function w(n) {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.expression.kind === ts.SyntaxKind.ThisKeyword && n.expression.name.text === name) calls.push(n);
    ts.forEachChild(n, w);
  })(U.sf);
  if (calls.length !== 1) { console.log('부르는 곳이 한 군데가 아님', name, calls.length); process.exit(1); }
  if (baseFile !== useFile) {
    const clash = freeNames(bp).filter(x => scopeNames(U.sf, bigOf(U.sf)).has(x) && !scopeNames(B.sf, bigOf(B.sf)).has(x));
    const clash2 = freeNames(bp).filter(x => scopeNames(U.sf, bigOf(U.sf)).has(x) && scopeNames(B.sf, bigOf(B.sf)).has(x));
    if (clash.length) { console.log('이름 겹침 (부르는 파일에만 있는 이름)', name, clash); process.exit(1); }
    var needEnv = freeNames(bp).filter(x => scopeNames(B.sf, bigOf(B.sf)).has(x) && !scopeNames(U.sf, bigOf(U.sf)).has(x));
  }
  const c = calls[0], par = c.parent;
  let s0, e0, rep;
  if (ts.isArrowFunction(par) && par.body === c && par.parameters.length === 1 && par.parameters[0].dotDotDotToken) { s0 = par.getStart(U.sf); e0 = par.getEnd(); rep = `(${ptxt}) => ${btxt}`; }
  else { s0 = c.getStart(U.sf); e0 = c.getEnd(); rep = `((${ptxt}) => ${btxt})(${c.arguments.map(a => a.getText(U.sf)).join(', ')})`; }
  let us = U.s.slice(0, s0) + rep + U.s.slice(e0);
  if (baseFile === useFile) {
    // 같은 파일: 바꾼 뒤 다시 읽어 기본 판을 지운다
    fs.writeFileSync(useFile, us); B = parse(baseFile);
    const bp2 = bigOf(B.sf).properties.find(p => nm(p) === name); let s = bp2.getFullStart(), e = bp2.getEnd(); if (B.s[e] === ',') e++;
    fs.writeFileSync(baseFile, B.s.slice(0, s) + B.s.slice(e));
  } else {
    fs.writeFileSync(useFile, us);
    let s = bp.getFullStart(), e = bp.getEnd(); if (B.s[e] === ',') e++;
    fs.writeFileSync(baseFile, B.s.slice(0, s) + B.s.slice(e));
    if (needEnv.length) console.log('  부르는 파일에 필요한 이름', name, needEnv.join(','));
  }
  console.log('합침', name);
}
