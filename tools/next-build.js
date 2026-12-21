// 관리자 빌드용 새 구조 내보내기 (3.0.0 · 배포 방식 A): node tools/next-build.js [출력 폴더=.]
//   next/src/game(게임 계산 · 밴픽)을 한 파일(next-build/game.js)로 묶고, index.html에서 옮긴 옛 파일 자리를 새 모듈 설치로 바꾼 next.html을 만든다
//   바꾸는 표는 정답지 대조와 같은 것(tools/golden/career-next.js TABLE) — 400일 커리어가 옛 게임과 같은 것을 확인한 조합
//   관리자 빌드(깃허브 숨김 경로)에서는 index.html 맨 앞의 짧은 줄이 next.html로 보낸다 (?old 를 붙이면 옛 구조 그대로)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(__dirname, '..'), out = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) || root);
const { TABLE } = require('./golden/career-next.js');
const SKIP = (process.argv.find(a => a.startsWith('--skip=')) || '').slice(7).split(',').filter(Boolean);   // 조사용: 표의 모듈을 빼고 만든다 (--skip=pages,title)
const names = Object.keys(TABLE).filter(n => !SKIP.includes(n));
const esbuild = require(path.join(root, 'next/node_modules/esbuild'));
const bundle = esbuild.buildSync({ entryPoints: [path.join(root, 'next/src/game/index.ts')], bundle: true, format: 'iife', globalName: '__GAME', write: false, target: 'es2020', minify: true, legalComments: 'none' }).outputFiles[0].text;
const js = '// LM27 새 구조 (자동 생성: node tools/next-build.js — 직접 고치지 말 것)\n' + bundle + '\n' + names.map(n => TABLE[n].link).join('\n') + '\n';
const ver = crypto.createHash('sha256').update(js).digest('hex').slice(0, 10);
fs.mkdirSync(path.join(out, 'next-build'), { recursive: true });
fs.writeFileSync(path.join(out, 'next-build/game.js'), js);
let html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
html = html.replace(/<script>\/\* next-redirect \*\/.*?<\/script>\n?/, '');
const files = Object.assign({}, ...names.map(n => TABLE[n].files));
SKIP.filter(k => k.startsWith('/js/')).forEach(k => delete files[k]);   // --skip=/js/nav.js: 그 파일만 옛 것으로
// 경기 엔진 (5단계 createEngine): 옛 엔진 파일을 읽지 않고, 엔진이 읽는 게임 객체가 다 생긴 뒤(patch.js 다음)에 한 번에 조립한다
//   CStats는 엔진 것을 쓴다 (core 모듈의 champstats 자리는 비운다) · kits3/hud.js(화면 표)는 Kit3가 생긴 뒤로 옮긴다
//   patch.js의 감싸기는 그때 엔진이 없어 건너뛴다: Sim.create 쪽 패치 덮어쓰기는 엔진의 Sim.create가 하고, CStats.load 쪽(엔진 자료를 읽은 뒤 덮어쓰기)은 조립 줄에서 같은 것을 한다
const NO_ENGINE = process.argv.includes('--old-engine');
const ENGINE_FILES = ['champstats', 'lines', 'matchsim', 'waves', 'vision', 'skills', 'kits', 'spells', 'engine2', 'combat3', 'items3', 'champs3', 'kit3',
  ...fs.readdirSync(path.join(out, 'js/kits3')).filter(f => f.endsWith('.js') && f !== 'hud.js').map(f => 'kits3/' + f.slice(0, -3)), 'objcall', 'commentary2', 'commentary3'];
const ENGINE_VARS = ['Sim', 'Sim2', 'Sim3', 'Vision', 'Skills', 'JunglePet', 'Kits', 'Spells', 'Items3', 'Champs3', 'CStats', 'Lines', 'Rift', 'Kit3'];
const GAME_FOR_ENGINE = ['Champions', 'Stats', 'Draft', 'Patch', 'Player', 'Cond', 'Coach', 'Style', 'Rivalry', 'Schedule', 'Season', 'Traits', 'Mastery', 'G'];
const tag = f => new RegExp(`<script src="js/${f.replace(/[.]/g, '\\.')}\\.js(\\?v=[^"]*)?"></script>\n?`, 'g');
const one = (h, f, to) => { const re = tag(f), n = (h.match(re) || []).length; if (n !== 1) throw new Error(`js/${f}.js: index.html에 ${n}번`); return h.replace(re, to); };
if (!NO_ENGINE) {
  delete files['/js/champstats.js'];
  for (const f of ENGINE_FILES) html = one(html, f, `<script>/* js/${f}.js → 새 엔진 (아래 patch.js 다음에서 조립) */</script>\n`);
  const hud = (html.match(tag('kits3/hud')) || [])[0]; if (!hud) throw new Error('kits3/hud.js 자리 없음');
  html = one(html, 'kits3/hud', '');
  html = one(html, 'patch', m => `${m.trimEnd()}\n<script>/* 새 엔진 조립 */ var __E = __GAME.engine.createEngine(__GAME.lazyGlobals(${JSON.stringify(GAME_FOR_ENGINE)}), { fetch: u => fetch(u) }); var { ${ENGINE_VARS.join(', ')} } = __E; { const l0 = CStats.load.bind(CStats); CStats.load = function () { return l0().then(r => { try { Patch.overlay(); } catch (e) { console.warn('[patch]', e); } return r; }); }; }</script>\n${hud.trimEnd()}\n`);
}
for (const [f, code] of Object.entries(files)) {
  const re = new RegExp(`<script src="${f.slice(1).replace(/[.]/g, '\\.')}(\\?v=[^"]*)?"></script>`, 'g');
  const n = (html.match(re) || []).length; if (n !== 1) throw new Error(`${f}: index.html에 ${n}번`);
  html = html.replace(re, `<script>/* ${f.slice(1)} → 새 구조 */ ${code}</script>`);
}
const anchor = '<script src="js/mock-data.js'; if (!html.includes(anchor)) throw new Error('mock-data.js 자리 없음');
html = html.replace(anchor, `<script src="next-build/game.js?v=${ver}"></script>\n${anchor}`);
html = html.replace('<head>', '<head><meta name="robots" content="noindex,nofollow"><script>window.LM_NEXT = 1</script>');
// 판타지 경기 입력 남기기 (서버가 같은 엔진으로 다시 돌려 승패 확인 — next/src/game/replay.ts). 모든 파일이 Sim.create를 감싼 뒤에
if (!html.includes('</body>')) throw new Error('</body> 없음');
html = html.replace('</body>', '<script>/* 경기 입력 남기기 */ __GAME.replay.link(__GAME.lazyGlobals(__GAME.replay.ENV)); __GAME.replay.Replay.install(Sim);</script>\n</body>');
fs.writeFileSync(path.join(out, 'next.html'), html);
// 옮긴 옛 파일이 옮긴 뒤 바뀌었는지 (tools/port/sources.json: 옮길 때의 해시). 바뀌었으면 그 변경을 next/src에 옮겨야 관리자 빌드에 들어간다
//   --stamp: 지금 파일로 해시를 다시 적는다 (변경을 next/src에 옮기고 정답지로 확인한 뒤에)
{
  const crypto = require('crypto'), SRC = path.join(root, 'tools/port/sources.json'), H = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(out, f))).digest('hex').slice(0, 16);
  const list = [...Object.keys(files).map(f => f.slice(1)), ...(NO_ENGINE ? [] : ENGINE_FILES.map(f => `js/${f}.js`))].filter(f => fs.existsSync(path.join(out, f)));
  if (process.argv.includes('--stamp')) { fs.writeFileSync(SRC, JSON.stringify(Object.fromEntries(list.sort().map(f => [f, H(f)])), null, 1) + '\n'); console.log(`옮긴 옛 파일 해시 ${list.length}개 다시 적음`); }
  else { const S = fs.existsSync(SRC) ? JSON.parse(fs.readFileSync(SRC, 'utf8')) : {}, ch = list.filter(f => S[f] && S[f] !== H(f)), none = list.filter(f => !S[f]);
    if (ch.length) console.warn(`⚠ 옮긴 뒤 바뀐 옛 파일 ${ch.length}개 — next/src에 옮겨야 관리자 빌드에 들어감: ${ch.join(' ')}`);
    if (none.length) console.warn(`⚠ 해시 기록 없는 옛 파일 ${none.length}개 (--stamp로 적기): ${none.slice(0, 8).join(' ')}${none.length > 8 ? ' …' : ''}`); }
}
console.log(`next-build/game.js ${(js.length / 1024).toFixed(0)}KB · next.html (옛 파일 ${Object.keys(files).length}개 + ${NO_ENGINE ? '엔진은 옛 것' : '엔진 ' + ENGINE_FILES.length + '개'}를 새 구조로) · v=${ver}`);
