// 덮어쓰기 표: 엔진 객체(Sim · Sim2 · Sim3 …)의 함수를 어느 파일이 만들고 어느 파일이 덮는지 + v3 경기에서 몇 번 불리는지
//   node tools/golden/overrides.js [판 수=3] → tools/golden/overrides.md
//   4단계(경기 흐름)를 옮길 때 함수마다 'v3에서 최종으로 불리는 한 벌'을 찾는 지도
const fs = require('fs'), path = require('path');
const { ENGINE } = require('./node-engine');
const OBJS = ['Sim', 'Sim2', 'Sim3', 'Vision', 'Skills', 'JunglePet', 'Kits', 'Spells', 'Items3', 'Champs3', 'Kit3', 'Lines', 'CStats', 'Rift'];
const FILES = ['dmath.js', 'champions.js', 'stats.js', 'draft.js', ...ENGINE];
(async () => {
  const N = +(process.argv[2] || 3), TR = globalThis.__TR = {}; globalThis.__TP = new WeakSet();
  const E = await require('./node-engine').load({
    after: f => `
      globalThis.__TF = ${JSON.stringify(FILES[FILES.indexOf(f) + 1] || '(끝)')};
      ${OBJS.map(o => `if (typeof ${o} !== 'undefined' && !__TP.has(${o})) { const raw = ${o};
        Object.keys(raw).forEach(k => { if (typeof raw[k] === 'function') (__TR['${o}.' + k] ||= []).push(${JSON.stringify(f)}); });
        ${o} = new Proxy(raw, { set(t, k, v, rc) { if (rc === ${o} && typeof v === 'function' && globalThis.__TF) (__TR['${o}.' + String(k)] ||= []).push(globalThis.__TF); return Reflect.set(t, k, v, rc); } }); __TP.add(${o}); }`).join('\n')}`,
  });
  globalThis.__TF = null;
  // 부르는 횟수: 지금(모든 덮어쓰기가 끝난) 함수를 세는 함수로 감싼다
  const C = {};
  for (const o of OBJS) { const ob = E.ctx[o]; if (!ob) continue; for (const k of Object.keys(ob)) { const f = ob[k]; if (typeof f !== 'function') continue; const key = o + '.' + k; C[key] = 0; ob[k] = function (...a) { C[key]++; return f.apply(this, a); }; } }
  const G = require('./v3-golden.json');
  for (const x of G.games.slice(0, N)) E.run(x.input);
  const keys = [...new Set([...Object.keys(TR), ...Object.keys(C)])].sort();
  const rows = keys.map(k => ({ k, files: TR[k] || [], n: C[k] ?? '-' }));
  const over = rows.filter(r => r.files.length > 1), dead = rows.filter(r => r.n === 0);
  let md = `# 덮어쓰기 표 (tools/golden/overrides.js · 정답지 ${N}판)\n\n함수 이름 · 만든 파일 → 덮은 파일 · v3 경기에서 부른 횟수\n\n주의: 횟수 0이어도 다른 파일이 감싸면서 원래 함수를 잡아 두고 부르는 경우(예: kit3.js가 감싼 Sim2.act)는 세지 못한다. 지우기 전에 확인할 것\n\n`;
  md += `## 덮어쓴 함수 ${over.length}개\n\n| 함수 | 파일 (만든 → 덮은 순) | 부름 |\n|---|---|---|\n` + over.map(r => `| ${r.k} | ${r.files.join(' → ')} | ${r.n} |`).join('\n');
  md += `\n\n## v3에서 안 불린 함수 ${dead.length}개\n\n` + dead.map(r => `${r.k} (${r.files.join(' → ')})`).join(' · ');
  md += `\n\n## 전체 ${rows.length}개\n\n| 함수 | 파일 | 부름 |\n|---|---|---|\n` + rows.map(r => `| ${r.k} | ${r.files.join(' → ')} | ${r.n} |`).join('\n') + '\n';
  fs.writeFileSync(path.join(__dirname, 'overrides.md'), md);
  console.log(`함수 ${rows.length}개 · 덮어쓴 것 ${over.length} · v3에서 안 불린 것 ${dead.length} → tools/golden/overrides.md`);
})().catch(e => { console.error(e); process.exit(1); });
