// 큰 엔진 파트 파일을 '// ---------- 제목 ----------' 구역마다 파일로 나눈다 (4단계 정리)
//   node tools/port/split-part.cjs <파일.ts> <출력 폴더> <파트 함수 이름> 구역시작줄:파일이름,…
//   각 파일은 같은 env를 받아 그 구역의 속성만 돌려준다. 원래 파일은 그 파일들을 순서대로 펼쳐 합친다 → 속성 순서 · 값이 그대로
const fs = require('fs'), path = require('path');
const ts = require(path.resolve(__dirname, '../../next/node_modules/typescript'));
const [file, outDir, partName, spec] = process.argv.slice(2);
const src = fs.readFileSync(file, 'utf8'), sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true);
let big = null; (function w(n) { if (ts.isObjectLiteralExpression(n) && ts.isReturnStatement(n.parent) && (!big || n.properties.length > big.properties.length)) big = n; ts.forEachChild(n, w); })(sf);
const line = pos => sf.getLineAndCharacterOfPosition(pos).line + 1;
const cuts = spec.split(',').map(x => { const [l, f] = x.split(':'); return { l: +l, f }; });
// 파트 함수 머리 (export const X = (env) => { ... return {) 와 꼬리
const fn = (() => { let n = big.parent; while (n && !ts.isArrowFunction(n)) n = n.parent; return n; })();
const preamble = src.slice(fn.body.getStart() + 1, big.parent.getStart()).replace(/^\n/, '');   // return 앞 (env 꺼내기 등)
const stmt = (() => { let n = fn; while (n && !ts.isVariableStatement(n)) n = n.parent; return n; })(); const fileHead = src.slice(0, stmt.getStart());   // 파일 맨 위 (주석 · import)
const imports = sf.statements.filter(s => ts.isImportDeclaration(s)).map(s => s.getText(sf).replace("'../../core/", "'../../../core/")).join('\n');
const groups = cuts.map(c => ({ ...c, props: [] }));
for (const p of big.properties) { const L = line(p.getStart()); let g = groups[0]; for (const c of groups) if (L >= c.l) g = c; g.props.push(p); }
const dir = path.join(path.dirname(file), outDir); fs.mkdirSync(dir, { recursive: true });
const names = [];
for (const g of groups) {
  const first = g.props[0], last = g.props[g.props.length - 1];
  const body = src.slice(first.getFullStart(), last.getEnd()).replace(/^\n/, '');
  const fnName = g.f.replace(/-([a-z])/g, (_, c) => c.toUpperCase()) + 'Part';
  names.push([g.f, fnName]);
  fs.writeFileSync(path.join(dir, g.f + '.ts'),
`// @ts-nocheck — ${path.basename(file)}에서 나눈 구역 (4단계 정리). 속성 순서는 ${path.basename(file)}의 ${partName}이 정한다
${imports}

export const ${fnName} = (env) => {
${preamble}  return {
${body},
  };
};
`);
}
const keepHead = fileHead.replace(/^import .*\n/gm, '');
fs.writeFileSync(file, keepHead + names.map(([f, n]) => `import { ${n} } from './${outDir}/${f}';`).join('\n') +
`\n\nexport const ${partName} = (env) => ({\n${names.map(([, n]) => `  ...${n}(env),`).join('\n')}\n});\n`);
console.log(names.map(([f]) => f).join(' '));
