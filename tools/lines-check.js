// node tools/lines-check.js : 중계 데이터 점검 (해설 데이터를 갈아 끼운 뒤 돌린다)
//   · 엔진 코드가 부르는 키 중 데이터에 없는 것 (그 장면은 말이 없어진다)
//   · 데이터에 있지만 엔진이 부르지 않는 키 (안 쓰이는 문장)
//   · who 값이 이상한 항목, 캐스터 문장 묶음(CASTERS)이 빠진 'cast' 항목
//   · --list : 키마다 말하는 사람 · 쓰는 빈칸 목록 (새 데이터를 쓸 때 참고)
// 동적으로 만드는 키(`'lead' + x` 같은)는 못 잡으니 '엔진이 안 부름' 목록은 참고만.
const fs = require('fs'), path = require('path'), vm = require('vm');
const J = path.join(__dirname, '..', 'js');

// 1) 데이터: lines.js + 다른 파일의 Object.assign(Lines.L, {...}) 블록
const ctx = { Sim: {}, console, Math };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(J, 'lines.js'), 'utf8').replace(/^const Lines =/m, 'var Lines ='), ctx);
const files = fs.readdirSync(J).filter(f => f.endsWith('.js'));
for (const f of files) {
  if (f === 'lines.js') continue;
  const src = fs.readFileSync(path.join(J, f), 'utf8');
  let i = 0;
  while ((i = src.indexOf('Object.assign(Lines.L, {', i)) >= 0) {
    let d = 0, j = src.indexOf('{', i);
    for (let k = j; k < src.length; k++) { const ch = src[k]; if (ch === '{') d++; else if (ch === '}' && --d === 0) { j = k; break; } }
    const body = src.slice(src.indexOf('{', i), j + 1);
    try { vm.runInContext('Object.assign(Lines.L, ' + body + ')', ctx); } catch (e) { console.log('읽기 실패', f, e.message); }
    i = j;
  }
}
const L = ctx.Lines.L, have = new Set(Object.keys(L));

// 2) 엔진이 부르는 키: line / lt / reply / crisis / text(g, '키' …), 삼항 안의 '키'도
const used = new Map();
const callRe = /\b(?:line|lt|reply|crisis|text)\(g,\s*([^,)]*(?:\([^)]*\))?[^,)]*)/g;
for (const f of files) {
  const src = fs.readFileSync(path.join(J, f), 'utf8');
  for (const m of src.matchAll(callRe)) for (const k of m[1].matchAll(/'(\w+)'/g)) { if (!used.has(k[1])) used.set(k[1], new Set()); used.get(k[1]).add(f); }
}

const missing = [...used.keys()].filter(k => !have.has(k));
const unused = [...have].filter(k => !used.has(k));
console.log(`데이터 키 ${have.size}개 · 엔진이 부르는 키 ${used.size}개`);
console.log(`\n[없음] 엔진이 부르는데 데이터에 없는 키 ${missing.length}개`);
missing.forEach(k => console.log('  ' + k + '  ← ' + [...used.get(k)].join(', ')));
console.log(`\n[참고] 데이터에만 있는 키 ${unused.length}개 (동적 키일 수 있음)`);
console.log('  ' + unused.join(' '));

// 3) 항목 점검
const CAST = ctx.Lines.CASTERS || [], bad = [];
for (const [k, e] of Object.entries(L)) {
  if (!['cast', 'anal', 'hype'].includes(e.who)) bad.push(`${k}: who='${e.who}'`);
  if (e.who === 'cast' && !e.all && CAST.some(c => !e[c])) bad.push(`${k}: 캐스터 ${CAST.filter(c => !e[c]).join(',')} 문장 없음 (all도 없음)`);
}
console.log(`\n[항목] 확인할 것 ${bad.length}개`);
bad.forEach(x => console.log('  ' + x));

if (process.argv.includes('--list')) {
  console.log('\n[목록] 키 · 말하는 사람 · 빈칸');
  for (const [k, e] of Object.entries(L)) {
    const ph = [...new Set(Object.values(e).filter(Array.isArray).flat().flatMap(s => [...s.matchAll(/\{(\w+)/g)].map(x => x[1])))];
    console.log(`  ${k.padEnd(18)} ${e.who.padEnd(5)} ${ph.map(x => '{' + x + '}').join(' ')}`);
  }
}
