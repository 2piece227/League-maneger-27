// 안 쓰는 이름 찾기 (정리용): node tools/port/dead.cjs [--cut] [--keep 이름,…]
//   next/src의 객체 메서드 · 속성 · 지역 함수/상수 중, 정의한 자리 말고는 새 구조 · next.html이 읽는 옛 파일 · 도구 어디에도 그 이름(글자)이 없는 것
//   문자열 안에 있어도 '쓰는 것'으로 친다 (onclick="X.y()" · 이름으로 부르기). 이름을 이어 붙여 부르는 곳('a' + b)은 못 찾으니 표를 눈으로 본다
//   --cut: 찾은 것을 지운다 (함수 · 메서드만). 지운 뒤 다시 돌리면 그것만 쓰던 것이 또 나온다
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const root = path.resolve(__dirname, '../..'), ts = require(path.join(root, 'next/node_modules/typescript'));
const CUT = process.argv.includes('--cut'), ki = process.argv.indexOf('--keep'), KEEP = new Set(ki > 0 ? process.argv[ki + 1].split(',') : []);
const list = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? list(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = list(path.join(root, 'next/src')).filter(f => /\.tsx?$/.test(f) && !/kits-|main\.ts$/.test(f));
const html = fs.readFileSync(path.join(root, 'next.html'), 'utf8');   // 먼저 node tools/next-build.js
const old = [...html.matchAll(/<script[^>]*src="(js\/[^"?]+)/g)].map(m => path.join(root, m[1])).filter(f => fs.existsSync(f));
const extra = [...list(path.join(root, 'next/src')).filter(f => /kits-|main\.ts$/.test(f)), ...list(path.join(root, 'next/test')), ...list(path.join(root, 'tools/golden')).filter(f => /\.js$/.test(f)), path.join(root, 'tools/bench.js'), path.join(root, 'tools/next-build.js'), ...(process.env.ALSO || '').split(',').filter(Boolean)];
const count = new Map(), add = t => { for (const m of t.matchAll(/[A-Za-z_$가-힣][\w$가-힣]*/g)) count.set(m[0], (count.get(m[0]) || 0) + 1); };
const code = f => { const s = fs.readFileSync(f, 'utf8'); if (!/\.(m?js|cjs|tsx?)$/.test(f)) return s;   // 주석은 뺀다
  const sf = ts.createSourceFile(f, s, ts.ScriptTarget.Latest, true, /x$/.test(f) ? ts.ScriptKind.TSX : undefined), cut = []; (function w(n) { if (n.getChildCount(sf) === 0) { for (const r of [...(ts.getLeadingCommentRanges(s, n.getFullStart()) || [])]) cut.push([r.pos, r.end]); } n.getChildren(sf).forEach(w); })(sf);
  let o = '', at = 0; cut.sort((a, b) => a[0] - b[0]).forEach(([a, b]) => { if (a >= at) { o += s.slice(at, a) + ' '; at = b; } }); return o + s.slice(at); };
add(html.replace(/<script[^>]*src=[^>]*><\/script>/g, '')); [...files, ...old, ...extra].forEach(f => add(code(f)));

// ---------- 객체까지 따지기 (--qual): X.name은 X의 것만 쓰는 것으로 친다. 받는 쪽을 모르면(변수 · 별명) 모든 객체의 것으로 친다 ----------
const QUAL = process.argv.includes('--qual'), refs = new Map(), GL = new Set(), ref = (o, n) => { (refs.get(n) || refs.set(n, new Set()).get(n)).add(o); };
const parse = (f, t) => ts.createSourceFile(f, t ?? fs.readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, /x$/.test(f) ? ts.ScriptKind.TSX : /\.(m?js|cjs)$/.test(f) ? ts.ScriptKind.JS : undefined);
// 객체 리터럴의 이름: const X = {…} · $.X = {…} · window.X = {…} · $.Views.y = {…}는 null
const own = o => { let p = o.parent; while (p && (ts.isParenthesizedExpression(p) || ts.isAsExpression(p))) p = p.parent; if (p && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return p.name.text;
  if (p && ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(p.left) && /^(\$|window)$/.test(p.left.expression.getText())) return p.left.name.text; return null; };
const strip = e => { const t = e.getText(); return /^(\$\.|window\.)?[A-Za-z_$][\w$]*$/.test(t) ? t.replace(/^(\$|window)\./, '') : null; };
const holder = n => { for (let p = n.parent, q = n; p; q = p, p = p.parent) {   // this가 가리키는 객체 이름 (모르면 null)
  if (ts.isFunctionExpression(p) || ts.isFunctionDeclaration(p)) { const b = p.parent; if (ts.isBinaryExpression(b) && ts.isPropertyAccessExpression(b.left)) return strip(b.left.expression); if (ts.isPropertyAssignment(b) && ts.isObjectLiteralExpression(b.parent)) return own(b.parent); return null; }
  if (ts.isMethodDeclaration(p) || ts.isGetAccessor(p)) return ts.isObjectLiteralExpression(p.parent) ? own(p.parent) : null; } return null; };
const defs = [];
const scan = (f, mine) => { const sf = parse(f); (function w(n) {
  if (ts.isObjectLiteralExpression(n)) { const X = own(n); if (X) { GL.add(X); if (mine) for (const p of n.properties) if ((ts.isMethodDeclaration(p) || (ts.isPropertyAssignment(p) && (ts.isArrowFunction(p.initializer) || ts.isFunctionExpression(p.initializer)))) && ts.isIdentifier(p.name)) defs.push({ f, X, n: p.name.text, a: p.getFullStart(), b: p.getEnd(), line: sf.getLineAndCharacterOfPosition(p.getStart(sf)).line + 1, top: !(function () { for (let q = n.parent; q; q = q.parent) if (ts.isObjectLiteralExpression(q)) return true; return false; })() }); } }
  if (ts.isPropertyAccessExpression(n)) { const nm = n.name.text, e = n.expression, X = e.kind === ts.SyntaxKind.ThisKeyword ? holder(n) : strip(e); const w8 = ts.isBinaryExpression(n.parent) && n.parent.left === n && n.parent.operatorToken.kind === ts.SyntaxKind.EqualsToken; if (!w8) ref(X || '*', nm); }
  if (ts.isBindingElement(n)) ref('*', (n.propertyName || n.name).getText());
  if (ts.isIdentifier(n) && !ts.isPropertyAccessExpression(n.parent) && !ts.isMethodDeclaration(n.parent) && !ts.isPropertyAssignment(n.parent)) ref('*id', n.text);
  if (ts.isStringLiteralLike(n) || n.kind === ts.SyntaxKind.TemplateHead || n.kind === ts.SyntaxKind.TemplateMiddle || n.kind === ts.SyntaxKind.TemplateTail) { const t = n.text; if (/^[\w$]+$/.test(t)) ref('*', t); for (const m of t.matchAll(/([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)/g)) ref(m[1], m[2]); }
  ts.forEachChild(n, w); })(sf); };
if (QUAL) {
  files.forEach(f => scan(f, true)); [...old, ...extra].filter(f => /\.(m?js|cjs|ts)$/.test(f)).forEach(f => scan(f, false));
  for (const m of html.matchAll(/([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)/g)) ref(m[1], m[2]);
  const alive = d => { const r = refs.get(d.n); if (!r) return false; if (r.has(d.X) || r.has('*')) return true; for (const o of r) if (o !== '*id' && !GL.has(o)) return true; return false; };   // 모르는 이름이 받으면 쓰는 것으로
  const dead = defs.filter(d => d.top && !alive(d) && !KEEP.has(d.n) && !KEEP.has(d.X + '.' + d.n));
  fs.writeFileSync(process.env.OUT || '/dev/null', JSON.stringify(dead.map(({ f, ...d }) => ({ ...d, f: path.relative(root, f) }))));
  const by = {}; dead.forEach(d => (by[path.relative(root, d.f)] ||= []).push(`${d.X}.${d.n}:${d.line}(${d.b - d.a})`)); for (const [f, L] of Object.entries(by)) console.log(f, L.join(' '));
  console.log(`객체 함수 ${defs.length}개 중 ${dead.length}개 · ${(dead.reduce((s, d) => s + d.b - d.a, 0) / 1024).toFixed(1)}KB`);
  if (CUT) { const g = {}; dead.forEach(d => (g[d.f] ||= []).push(d)); for (const [f, L] of Object.entries(g)) { let o = fs.readFileSync(f, 'utf8'); L.sort((x, y) => y.a - x.a).forEach(d => { o = o.slice(0, d.a) + o.slice(d.b + (o[d.b] === ',' ? 1 : 0)); }); fs.writeFileSync(f, o); } console.log('지움'); }
  process.exit();
}
let total = 0, bytes = 0;
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8'), sf = ts.createSourceFile(f, s, ts.ScriptTarget.Latest, true, /x$/.test(f) ? ts.ScriptKind.TSX : undefined), hit = [];
  (function w(n) {
    let nm = null, a = 0, b = 0;
    if ((ts.isMethodDeclaration(n) || ts.isPropertyAssignment(n) || ts.isGetAccessor(n)) && ts.isObjectLiteralExpression(n.parent) && ts.isIdentifier(n.name) && n.parent.properties.length > 3) { nm = n.name.text; const fn = ts.isMethodDeclaration(n) || ts.isGetAccessor(n) || (n.initializer && (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer))); if (!fn) nm = null; a = n.getFullStart(); b = n.getEnd(); if (s[b] === ',') b++; }
    else if (ts.isFunctionDeclaration(n) && n.name) { nm = n.name.text; a = n.getFullStart(); b = n.getEnd(); }
    if (nm && count.get(nm) === 1 && !KEEP.has(nm)) { hit.push([nm, a, b, sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1]); return; }
    ts.forEachChild(n, w);
  })(sf);
  if (!hit.length) continue;
  total += hit.length; hit.forEach(h => bytes += h[2] - h[1]); console.log(path.relative(root, f), hit.map(h => `${h[0]}:${h[3]}(${h[2] - h[1]})`).join(' '));
  if (CUT) { let o = s; hit.sort((x, y) => y[1] - x[1]).forEach(([, a, b]) => { o = o.slice(0, a) + o.slice(b); }); fs.writeFileSync(f, o); }
}
console.log(`${total}개 · ${(bytes / 1024).toFixed(1)}KB${CUT ? ' 지움' : ''}`);
