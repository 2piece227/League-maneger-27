// 옛 경기 엔진을 브라우저 없이 Node에서 돌린다 (3.0.0 구조 개편 · 서버 검증 준비)
//   입력: 경기 입력(next/src/engine/input.ts의 MatchInput) 하나 + 고정 데이터(data/*.json)
//   하는 일: 엔진 파일(js/matchsim.js · engine2.js · combat3.js · kits3/* …)을 그대로 읽고, 엔진이 찾는 게임 전역(Player · Cond · Coach · Traits · Draft …)을
//           경기 입력에서 답하는 작은 대역으로 채운다. 엔진 코드는 한 글자도 바꾸지 않는다
//   쓰임: 1) 경기 입력이 빠짐없다는 증명 (정답지와 결과가 같아야 한다)  2) 새 TS 엔진의 함수별 비교 시험  3) 서버에서 경기를 다시 돌려 검증
//   사용: const E = await require('./node-engine').load(); E.run(input) → 정답지와 같은 모양의 결과
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), js = f => fs.readFileSync(path.join(root, 'js', f), 'utf8');
const ENGINE = ['riftwalk.js', 'champstats.js', 'lines.js', 'matchsim.js', 'waves.js', 'vision.js', 'skills.js', 'kits.js', 'spells.js', 'engine2.js', 'combat3.js', 'items3.js', 'champs3.js', 'kit3.js',
  ...fs.readdirSync(path.join(root, 'js/kits3')).filter(f => f !== 'hud.js').sort().map(f => 'kits3/' + f), 'objcall.js',
  // 엔진 밖에 있지만 경기 결과에 닿는 파일: 중계 멘트(경기 무작위 g.r()를 쓴다) · 패치 보정(경기 시작 때 챔피언 수치를 덮어쓴다)
  'commentary2.js', 'commentary3.js', 'patch.js'];
// 엔진 파일 순서는 index.html과 같아야 한다 (뒤 파일이 앞 파일을 감싼다)
const order = (() => { const s = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), L = [...s.matchAll(/src="js\/([^"?]+)/g)].map(m => m[1]); return f => L.indexOf(f); })();
ENGINE.sort((a, b) => order(a) - order(b));

// 새 구조(next/src)로 옮긴 모듈을 옛 엔진에 끼워 돌린다: load({ next: ['map'] }) — 결과가 정답지와 같으면 옮긴 것이 맞다
//   각 모듈은 옛 전역 하나를 대신한다. 끼우는 자리 = 그 전역을 만드는 옛 파일 바로 뒤
const NEXT = {
  map: { after: 'matchsim.js', code: 'Rift = __NEXT.map();', entry: `import { Rift, MAP } from './src/engine/map';
    export const map = () => { const r = new Rift(); Object.assign(r, MAP); r.init = () => {}; return r; };` },
  vision: { after: 'vision.js', code: 'Vision = __NEXT.vision({ Sim, Rift, Stats }); Sim.wardOn = (g, k, l) => Vision.wardOn(g, k, l);', entry: `import { Vision } from './src/engine/vision';
    export const vision = env => { const v = new Vision(env); for (const k of ['RIVER', 'OWN', 'LANE_PTS', 'LIMIT', 'BUSH0']) v[k] = Vision[k]; return v; };` },
  // 4단계: 옛 Sim 본체(matchsim.js) + 덮던 파일들을 v3 한 벌로. 함수는 덮고, 값(설정 · 상태)은 다른 파일이 바꿔 둔 것을 지킨다
  core: { after: '(끝)', code: `{ const P = __NEXT.core({ Sim: typeof Sim !== 'undefined' ? Sim : undefined, Sim2: typeof Sim2 !== 'undefined' ? Sim2 : undefined, Sim3: typeof Sim3 !== 'undefined' ? Sim3 : undefined, Rift: typeof Rift !== 'undefined' ? Rift : undefined, Vision: typeof Vision !== 'undefined' ? Vision : undefined, JunglePet: typeof JunglePet !== 'undefined' ? JunglePet : undefined, Spells: typeof Spells !== 'undefined' ? Spells : undefined, Kits: typeof Kits !== 'undefined' ? Kits : undefined, Skills: typeof Skills !== 'undefined' ? Skills : undefined, Patch: typeof Patch !== 'undefined' ? Patch : undefined, CStats: typeof CStats !== 'undefined' ? CStats : undefined, Draft: typeof Draft !== 'undefined' ? Draft : undefined, Stats: typeof Stats !== 'undefined' ? Stats : undefined, Coach: typeof Coach !== 'undefined' ? Coach : undefined, Style: typeof Style !== 'undefined' ? Style : undefined, Player: typeof Player !== 'undefined' ? Player : undefined, Cond: typeof Cond !== 'undefined' ? Cond : undefined, Lines: typeof Lines !== 'undefined' ? Lines : undefined, Rivalry: typeof Rivalry !== 'undefined' ? Rivalry : undefined, Schedule: typeof Schedule !== 'undefined' ? Schedule : undefined, Season: typeof Season !== 'undefined' ? Season : undefined, Traits: typeof Traits !== 'undefined' ? Traits : undefined, Mastery: typeof Mastery !== 'undefined' ? Mastery : undefined, Champions: typeof Champions !== 'undefined' ? Champions : undefined }); for (const k of Object.keys(P)) if (typeof P[k] === 'function' || !(k in Sim)) Sim[k] = P[k]; }`, entry: `import { corePart } from './src/engine/flow/core';
    export const core = corePart;` },
  objcall: { after: '(끝)', code: `Object.assign(Sim, __NEXT.objcall({ Sim, Sim2, Sim3, Rift, Lines }));`, entry: `import { objcallPart } from './src/engine/flow/objcall';
    export const objcall = objcallPart;` },
  // 4단계: 옛 Sim에 붙은 파일을 v3 한 벌로 합친 것 — 모든 덮어쓰기가 끝난 뒤(맨 끝)에 덮는다
  commentary: { after: '(끝)', code: `Object.assign(Sim, __NEXT.commentary({ Sim, Lines, Schedule: typeof Schedule !== 'undefined' ? Schedule : undefined, Season: typeof Season !== 'undefined' ? Season : undefined }));`, entry: `import { commentaryPart } from './src/engine/flow/commentary';
    export const commentary = commentaryPart;` },
  sim2: { after: '(끝)', code: `{ const P = __NEXT.sim2({ Sim: typeof Sim !== 'undefined' ? Sim : undefined, CStats: typeof CStats !== 'undefined' ? CStats : undefined, Skills: typeof Skills !== 'undefined' ? Skills : undefined, Kits: typeof Kits !== 'undefined' ? Kits : undefined, Vision: typeof Vision !== 'undefined' ? Vision : undefined, Rift: typeof Rift !== 'undefined' ? Rift : undefined, Spells: typeof Spells !== 'undefined' ? Spells : undefined, Style: typeof Style !== 'undefined' ? Style : undefined, JunglePet: typeof JunglePet !== 'undefined' ? JunglePet : undefined }); for (const k of Object.keys(P)) if (typeof P[k] === 'function' || !(k in Sim2)) Sim2[k] = P[k]; }`, entry: `import { sim2Part } from './src/engine/flow/sim2';
    export const sim2 = sim2Part;` },
  // 새 엔진만: 옛 엔진 파일을 하나도 읽지 않고 next/src/engine/index.ts의 createEngine으로 조립한다 (patch.js는 게임 쪽 파일이라 읽는다)
  engine: { entry: `import { createEngine } from './src/engine/index';
    export const engine = { createEngine };` },
  // 5단계: 엔진 기본 객체 5개 파일을 옛 파일 대신. 옛 파일이 하던 Sim 감싸기는 core에 있으므로 core와 같이 써야 한다
  base: { replace: true, entry: `import { ORDER as BASE_ORDER, createShells as baseShells } from './src/engine/base/index';
    export const base = { ORDER: BASE_ORDER, createShells: baseShells };` },
  // 5단계: 전투 v3 파일 13개를 옛 파일 대신 (옛 파일은 읽지 않는다). 빈 객체를 먼저 만들고 옛 자리마다 설치 함수를 부른다
  combat: { replace: true, entry: `import { ORDER, createShells } from './src/engine/combat/index';
    export const combat = { ORDER, createShells };` },
  waves: { after: '(끝)', code: 'Object.assign(Sim, __NEXT.waves({ Sim, Rift, Sim3, Kits }));', entry: `import { wavesPart } from './src/engine/flow/waves';
    export const waves = wavesPart;` },
};
function buildNext(names) {
  if (!names.length) return '';
  names = names.filter(n => NEXT[n].entry);
  const esbuild = require(path.join(root, 'next/node_modules/esbuild'));
  const r = esbuild.buildSync({ stdin: { contents: names.map(n => NEXT[n].entry).join('\n'), resolveDir: path.join(root, 'next'), loader: 'ts' }, bundle: true, format: 'iife', globalName: '__NEXT', write: false, target: 'es2022' });
  return r.outputFiles[0].text;
}

// 옛 파일 대신 끼우는 묶음: 파일 목록 · 먼저 만들 빈 객체
const __REP = {
  base: { files: ['champstats.js', 'lines.js', 'skills.js', 'kits.js', 'spells.js'], shells: 'var { CStats, Lines, Skills, JunglePet, Kits, Spells } = __NEXT.base.createShells();' },
  combat: { files: ['combat3.js', 'items3.js', 'champs3.js', 'kit3.js', 'kits3/a.js', 'kits3/bcde.js', 'kits3/fghij.js', 'kits3/kl.js', 'kits3/mno.js', 'kits3/pqr.js', 'kits3/s.js', 'kits3/tuv.js', 'kits3/wxyz.js'], shells: 'var { Sim3, Kit3, Items3, Champs3 } = __NEXT.combat.createShells(Sim2);' },
};
// 엔진 원본 한 덩어리 (함수 본문): 인자 (__H, fetch, localStorage, setInterval, clearInterval) → 엔진 객체들. tools/server/build-replay.js도 이것을 쓴다
function source(opt = {}) {
  const next = opt.next || [];
  // 모든 파일을 함수 하나 안에 이어 붙인다: 파일끼리 나누는 전역(Sim · Rift · Kit3 …)이 함수 지역 변수가 되어 찾기가 빠르다 (vm 격리 전역보다 3배쯤)
  const part = (src, file) => '\n// ---- ' + file + ' ----\n' + src.replace(/^(const|let) ([A-Za-z_$][\w$]*) =/gm, 'var $2 =');
  let src = part(`var window = {}, Views = {}, Router = { on() {} }, UI = { esc: s => String(s) }, App = { state: {} }, Engine = { on() {}, once() { return false; } };
    var G = { ROLES: ['TOP', 'JGL', 'MID', 'BOT', 'SUP'], ROLE_KO: { TOP: '탑', JGL: '정글', MID: '미드', BOT: '원딜', SUP: '서포터' } };`, '공용');
  // 고정 데이터를 읽는 원래 파일 (화면 코드 없이 객체만 쓴다) → 엔진 파일 (index.html 순서)
  src += buildNext(next);
  if (next.includes('base') && !next.includes('core')) throw new Error('base는 core와 같이 써야 합니다 (Sim 감싸기가 core에 있다)');
  const FULL = next.includes('engine');
  if (FULL && next.length > 1) throw new Error('engine은 혼자 쓴다 (나머지를 다 포함)');
  const groups = Object.entries(__REP).filter(([n]) => next.includes(n));
  const ENVOF = "Object.fromEntries(M.ENV.map(n => [n, (() => { try { return eval(n); } catch (e) { return undefined; } })()]))";
  ['dmath.js', 'champions.js', 'stats.js', 'draft.js', ...ENGINE].forEach(f => {
    if (FULL && ENGINE.includes(f) && f !== 'patch.js') return;   // 새 엔진만: 옛 엔진 파일은 읽지 않는다
    const gr = groups.find(([, g]) => g.files.includes(f));
    if (gr) {   // 옛 파일 대신 새 구조의 설치 함수
      const [n, g] = gr;
      if (f === g.files[0]) src += part(g.shells, '새 구조: ' + n + ' 빈 객체');
      src += part(`{ const M = __NEXT.${n}.ORDER.find(x => x[0] === ${JSON.stringify(f)})[1]; M.install(${ENVOF}); }`, '새 구조: ' + f);
    } else src += part(js(f), f); Object.keys(NEXT).filter(n => next.includes(n) && NEXT[n].after === f).forEach(n => { src += part(NEXT[n].code, '새 구조: ' + n); }); if (opt.after) src += opt.after(f); });   // opt.after: 조사 도구가 파일마다 끼울 코드
  // 게임 전역 대역: 경기 입력(__H.in)에서 답한다
  src += part(`
    var Traits = { cfg: 1, byId: {}, load: async () => {}, of: () => [] };
    var Player = { find: id => __H.ix.pid[id] ? { p: __H.P[id] } : null };
    var Cond = { ovr: () => 0, of: id => (__H.ix.pid[id] || {}).cond || 0, team: t => __H.in.sides[t.__k].condTeam };
    var Coach = { tacticFor: t => __H.in.sides[t.__k].coach, team: t => ({ by: {}, draft: 6, traits: new Set(__H.in.sides[t.__k].coachTraits) }) };
    // 숙련도 목록: 판수(g) 순으로 앞 3개 = mainTop3, 점수(m) 순으로 앞 4개 = mastTop4가 되게 만든다 (엔진은 이 두 가지로만 쓴다)
    var Mastery = { pool: id => { const p = __H.ix.pid[id]; if (!p) return []; const cs = [...new Set([...p.mainTop3, ...p.mastTop4])];
      return cs.map(c => ({ c, g: p.mainTop3.includes(c) ? 1000 - p.mainTop3.indexOf(c) : 0, m: p.mastTop4.includes(c) ? 1000 - p.mastTop4.indexOf(c) : 0 })); } };
    Patch.pow = (c, r) => (__H.ix.cr[c + '|' + r] || {}).patch || 0;
    // 다전제 입력(series)이 있으면 그 경기 하나만 있는 일정으로 (중요 경기 여부 · 시리즈 점수). 없으면 일정 없음 (정답지 단판)
    var Schedule = { get all() { return __H.in && __H.in.series ? [{ id: 'node' }] : []; }, eventOf: () => __H.in && __H.in.series ? { id: 'node', kind: __H.in.big ? 'playoffs' : 'regular' } : null };
    // 시즌 객체 중 경기 엔진이 쓰는 것: 시리즈 점수(입력에서는 단판) · MVP 평점 식(next/src/game/season.ts의 PB · PW · perfR를 그대로 꺼내 쓴다)
    var Season = { seriesScore: () => (__H.in && __H.in.series && __H.in.series.score) || {}, ...__H.seasonPerf };
    var Rivalry = { of: () => __H.in.rivalry };
    Draft.side = (S, k) => S.__t[k];
    Draft.fitTotal = (S, k) => __H.in.sides[k].fit;
    Draft.insOf = tac => tac.ins;
    Draft.mast = (p, c) => { const x = __H.ix.pid[p.id]; return x && x.c === c ? { m: x.m, sig: x.sig } : { m: 0, sig: false }; };
    Draft.meta = c => (__H.ix.c[c] || {}).meta || 0;
`, '대역');
  // 4단계 모듈은 게임 전역 대역까지 생긴 뒤(맨 끝)에 끼운다
  if (next.includes('base')) src += part(`__NEXT.base.ORDER.forEach(([, M]) => M.link(${ENVOF}));`, '새 구조: base 다시 잇기');
  Object.keys(NEXT).filter(n => next.includes(n) && NEXT[n].after === '(끝)').forEach(n => { src += part(NEXT[n].code, '새 구조: ' + n); });
  if (FULL) src += part(`var __E = __NEXT.engine.createEngine({ Champions, Stats, Draft, Patch, Player, Cond, Coach, Style: typeof Style !== 'undefined' ? Style : undefined, Rivalry, Schedule, Season, Traits, Mastery, G }, { fetch });
    var { Sim, Sim2, Sim3, Vision, Skills, JunglePet, Kits, Spells, Items3, Champs3, CStats, Lines, Rift, Kit3 } = __E;`, '새 엔진 조립');
  src += '\n    return { Sim, Sim2, Sim3, Vision, Skills, JunglePet, Kits, Spells, Items3, Champs3, Traits, App, Champions, Stats, CStats, Lines, Draft, Rift, Kit3' + (FULL ? ', __ready: __E.ready' : '') + ' };';
  // MVP 평점 식은 게임이 쓰는 next/src/game/season.ts에서 그대로 꺼낸다 (파일 전체는 화면 · 일정 코드라 읽지 않는다)
  const sea = fs.readFileSync(path.join(root, 'next/src/game/season.ts'), 'utf8'), grab = re => { const m = sea.match(re); if (!m) throw new Error('season.ts에서 ' + re + '를 찾지 못했습니다'); return m[0].replace(/^  perfR\([^)]*\)/, h => h.replace(/: \w+/g, '')); };
  const seasonPerf = '{' + grab(/  PB: \{[^\n]*\n/) + grab(/  PW: \{[^\n]*\n/) + grab(/  perfR\(role[\s\S]*?\n  \},/) + '}';
  return { src, seasonPerf };
}
async function load(opt = {}) {
  const store = new Map();
  const localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  const fetch = async u => { const f = path.join(root, String(u).split('?')[0]); return fs.existsSync(f) ? { ok: true, json: async () => JSON.parse(fs.readFileSync(f, 'utf8')) } : { ok: false, json: async () => null }; };
  const { src, seasonPerf } = source(opt);
  const H = { seasonPerf: new Function('return ' + seasonPerf)() }, ctx = new Function('__H', 'fetch', 'localStorage', 'setInterval', 'clearInterval', src)(H, fetch, localStorage, () => 0, () => {});
  ctx.__H = H;
  await Promise.all([ctx.Champions.load(), ctx.Stats.load(), ctx.CStats.load ? ctx.CStats.load() : null, ctx.__ready]);
  ctx.Sim.V3 = true; ctx.Sim.V35 = !!opt.v35;   // v35: 새 규칙으로 (기본은 끔 — 정답지는 v3 결과)
  return { ctx, run: makeRun(ctx) };
}
// 경기 입력 하나 → 결과 (ctx: 위에서 만든 엔진 객체 묶음). 바깥 변수를 쓰지 않는다 (build-replay.js가 이 함수 글자를 그대로 옮겨 쓴다)
function makeRun(ctx) {
  return function run(input, dbg) {   // dbg: 조사용 — 넘기면 dbg.g에 경기 객체를 둔다
      const P = {}; input.players.forEach(p => { if (p.pid) P[p.pid] = { id: p.pid, name: p.name, ovr: p.ovr, attributes: p.attributes }; });
      const tf = {}; input.players.forEach(p => Object.entries(p.traitFx).forEach(([id, fx]) => { tf[id] = { id, fx }; }));
      ctx.Traits.byId = tf; ctx.Traits.of = id => { const p = input.players.find(q => q.pid === id); return p ? p.traits.map(t => ({ id: t })) : []; };
      const ix = { pid: {}, c: {}, cr: {} }; input.players.forEach(p => { if (p.pid) ix.pid[p.pid] = p; ix.c[p.c] ??= p; ix.cr[p.c + '|' + p.role] ??= p; });
      Object.assign(ctx.__H, { ix, in: input, P }); ctx.App.state = { patch: { list: [], adj: {}, data: JSON.parse(JSON.stringify(input.patchData || {})) } };
      const team = k => ({ ...input.sides[k].team, __k: k });
      const tactics = {}; ['B', 'R'].forEach(k => { const roles = {}; input.players.filter(p => p.side === k).forEach(p => { if (p.roleTac !== undefined) roles[p.role] = p.roleTac; }); tactics[k] = { team: input.sides[k].tac, roles, ins: input.sides[k].ins }; });
      const picks = {}; ['B', 'R'].forEach(k => { picks[k] = input.sides[k].picks.map(c => { const p = input.players.find(q => q.side === k && q.c === c); return { c, role: p.role, pid: p.pid }; }); });
      const ser = input.series, S = { id: input.id, series: { key: 'node', bo: ser ? ser.bo : 1, games: ser ? Array.from({ length: ser.done }, () => ({ result: 1 })) : [] }, game: input.gameNo, teams: { B: input.sides.B.team.id, R: input.sides.R.team.id }, __t: { B: team('B'), R: team('R') }, bans: { B: input.bans.B.slice(), R: input.bans.R.slice() }, picks, tactics, us: null, done: true };
      if (input.tone) S.tone0 = JSON.parse(JSON.stringify(input.tone));   // 중계 톤은 브라우저가 시즌 기록으로 계산한 값 — 시작 중계 전에 넣는다
      const Sim = ctx.Sim, g = Sim.create(S, input.gameNo);
      // 시너지 · 조합 성향은 고정 데이터로 다시 계산된다 — 입력과 다르면 데이터가 어긋난 것
      ['B', 'R'].forEach(k => { const I = input.sides[k], s = g.side[k]; if (Math.abs(s.syn - I.syn) > 1e-12 || JSON.stringify(s.comp) !== JSON.stringify(I.comp)) throw new Error('고정 데이터 불일치 ' + input.id + ' ' + k + ' syn ' + s.syn + '≠' + I.syn + ' comp ' + JSON.stringify(s.comp) + '≠' + JSON.stringify(I.comp)); s.focus = I.focus; });
      if (dbg) dbg.g = g;
      let c = 0; while (!g.over && c++ < 4000) Sim.step(g);
      const R = v => Math.round(v * 100) / 100, sd = k => ({ kills: g.side[k].kills, drag: g.side[k].drag.length, baron: g.side[k].baron, herald: g.side[k].herald, towers: g.side[k].down, gold: Math.round(Sim.gold(g, k)) });
      return { win: g.over ? g.over.win : null, mvp: g.over ? g.pl.indexOf(g.over.mvp) : null, t: g.t, side: { B: sd('B'), R: sd('R') }, pl: g.pl.map(p => [p.c, p.role, p.k, p.d, p.a, R(p.cs || 0), Math.round(p.dmg || 0), Math.round(p.gold || 0)]) };
  };
}
module.exports = { load, source, makeRun, ENGINE, NEXT };
