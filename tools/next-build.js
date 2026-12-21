// 관리자 빌드용 새 구조 내보내기 (3.0.0 · 배포 방식 A): node tools/next-build.js [출력 폴더=.]
//   next/src/game(게임 계산 · 밴픽)을 한 파일(next-build/game.js)로 묶고, index.html에서 옮긴 옛 파일 자리를 새 모듈 설치로 바꾼 next.html을 만든다
//   바꾸는 표는 정답지 대조와 같은 것(tools/golden/career-next.js TABLE) — 400일 커리어가 옛 게임과 같은 것을 확인한 조합
//   관리자 빌드(깃허브 숨김 경로)에서는 index.html 맨 앞의 짧은 줄이 next.html로 보낸다 (?old 를 붙이면 옛 구조 그대로)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(__dirname, '..'), out = path.resolve(process.argv[2] || root);
const { TABLE } = require('./golden/career-next.js');
const names = Object.keys(TABLE);
const esbuild = require(path.join(root, 'next/node_modules/esbuild'));
const bundle = esbuild.buildSync({ entryPoints: [path.join(root, 'next/src/game/index.ts')], bundle: true, format: 'iife', globalName: '__GAME', write: false, target: 'es2020', minify: true, legalComments: 'none' }).outputFiles[0].text;
const js = '// LM27 새 구조 (자동 생성: node tools/next-build.js — 직접 고치지 말 것)\n' + bundle + '\n' + names.map(n => TABLE[n].link).join('\n') + '\n';
const ver = crypto.createHash('sha256').update(js).digest('hex').slice(0, 10);
fs.mkdirSync(path.join(out, 'next-build'), { recursive: true });
fs.writeFileSync(path.join(out, 'next-build/game.js'), js);
let html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
html = html.replace(/<script>\/\* next-redirect \*\/.*?<\/script>\n?/, '');
const files = Object.assign({}, ...names.map(n => TABLE[n].files));
for (const [f, code] of Object.entries(files)) {
  const re = new RegExp(`<script src="${f.slice(1).replace(/[.]/g, '\\.')}(\\?v=[^"]*)?"></script>`, 'g');
  const n = (html.match(re) || []).length; if (n !== 1) throw new Error(`${f}: index.html에 ${n}번`);
  html = html.replace(re, `<script>/* ${f.slice(1)} → 새 구조 */ ${code}</script>`);
}
const anchor = '<script src="js/mock-data.js'; if (!html.includes(anchor)) throw new Error('mock-data.js 자리 없음');
html = html.replace(anchor, `<script src="next-build/game.js?v=${ver}"></script>\n${anchor}`);
html = html.replace('<head>', '<head><meta name="robots" content="noindex,nofollow"><script>window.LM_NEXT = 1</script>');
fs.writeFileSync(path.join(out, 'next.html'), html);
console.log(`next-build/game.js ${(js.length / 1024).toFixed(0)}KB · next.html (옛 파일 ${Object.keys(files).length}개를 새 구조로) · v=${ver}`);
