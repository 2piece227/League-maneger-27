// React로 옮긴 화면 비교: 옛 구조(index.html) ↔ 새 구조(next.html)에서 같은 곳을 누르며 모양(태그 · 글자 · class) · 그림(픽셀) · 이동한 주소가 같은지
//   node tools/golden/check-react.js [--only 이름 일부] [--days 75 (순위표까지 채워 보려면 150)] [--shots 폴더] [--pages 옛,새 (기본 ,next.html)] — 휴대폰 390×844 · PC 1280×800 동시에 (약 1분 30초)
//   화면을 React로 옮기면 아래 SCENES에 그 화면에서 누를 것을 더한다. [누를 곳, 몇 번째] · [선택 상자, '=값 순서' ('#둘째=값')] · [입력칸, '~글자'] · [칸, '!순서'](누른 채 두 칸 끌기) · '↩'(원래 화면으로) · '✕'(팝업 닫기)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), domShape = require('./domshape.js');
const root = path.resolve(__dirname, '../..'), arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; }, DAYS = +(arg('--days') || 75), SHOTS = arg('--shots'), ONLY = arg('--only'), PORT = +(arg('--port') || 5591), PAGES = (arg('--pages') || ',next.html').split(',');
const SCENES = {
  'career-play': [['.pl-share input', 0], ['.pl-share input', 0]],
  'career-record': [['.pl-share input', 0], ['.pl-share input', 0]],
  'match-stats': [['.ps-h', 5], ['.ps-h', 5], ['.ps-h', 3], ['.ps-lg button', 1], ['.ps-lg button', 4], ['.ps-lg button', 0], ['select[data-ps=role]', '=2'], ['select[data-ps=min]', '=1'], ['select[data-ps=ev]', '=1'], ['.ps-table tbody tr', 3], '↩', ['.ps-table .team-logo', 1], '↩'],
  'match-champ-stats': [['.cs-h', 3], ['.cs-h', 3], ['.cs-users span', 2], '↩', ['.cs-md button', 1], ['.cs-h', 2], ['select[data-cs=team]', '=2'], ['.cs-table tbody tr', 1], '↩', ['.cs-lg button', 2], ['.cs-lg button', 4], ['.cs-md button', 0], ['.cs-lg button', 0], ['select[data-cs=ev]', '=1'], ['select[data-cs=ev]', '=2']],
  'match-standings': [['.st-lg button', 1], ['.st-lg button', 3], ['.st-lg button', 0], ['.st-ev', '=1'], ['.st-ev', '=0']],
  'match-history': [['.mh-row', 0], '✕', ['.mh-season button', 1], ['.mh-season button', 0]],
  'match-results': [['.cr-list [data-mid]', 0], '✕', ['.cr-side [data-mid]', 0], '✕', ['.cr-st button', 1], ['.cr-st button', 2], ['.cr-tm', '=2'], ['.cr-lg button', 1], ['.cr-ev', '=0'], ['.cr-lg button', 4], ['.cr-lg button', 0], ['.cr-st button', 0], ['.cr-pog', 0], '↩', ['.cr-side .ev-link', 0], '↩'],
  'portal-news': [['.nw-more', 0], ['.nw-cat button', 1], ['.nw-cat button', 5], ['.nw-card', 0], ['.nw-side-row', 0], ['.nw-side-row', 3], ['.nw-back', 0], ['.nw-cat button', 2], ['.nw-card', 1], ['.nw-back', 0], ['.nw-cat button', 1], ['.nw-card', 2], ['.nw-go[data-link]', 0], '↩', ['.nw-cat button', 0], ['.nw-card', 0], ['.nw-go[data-team]', 0], '↩', ['.nw-aw-card', 0], ['.nw-back', 0], ['.nw-aw-card', 1], ['.nw-back', 0]],
  'roster-first-team': [['.rs-table tbody tr', 2], ['th[data-sort=ovr]', 0], ['th[data-sort=ovr]', 0], ['[data-view=attrs]', 0], ['th[data-sort=physical]', 0], ['[data-view=contract]', 0], ['[data-filter=subs]', 0], ['.rs-table tbody tr', 0], ['.rs-table tbody tr', 0], ['[data-filter=all]', 0], ['.rs-table tbody tr', 1], ['#rs-profile', 0], '✕', ['#rs-close', 0], ['.rs-table [data-renew]', 0], '✕', ['[data-view=general]', 0], ['[data-filter=starters]', 0], ['.rs-table tbody [data-pp]', 0], '✕'],
  'roster-condition': [['.cd-card', 1], '✕'],
  'roster-contracts': [['[data-f=first]', 0], ['[data-sort=sal]', 0], ['[data-sort=sal]', 0], ['[data-f=staff]', 0], ['[data-sort=name]', 0], ['[data-f=cl]', 0], ['[data-f=all]', 0], ['[data-sort=end]', 0], ['.cv-table [data-neg]', 0], '✕', ['.cv-table tbody tr', 3], '✕', ['[data-sort=risk]', 0], ['.cv-todo [data-neg]', 0], '✕', ['[data-ty]', 0]],
  'roster-compare': [['.cmp-sel', '=1'], ['.cmp-sel', '#1=8'], ['.cmp-lv', '=5'], ['.cmp-lv', '#1=9'], ['.cmp-x', 0], ['.cmp-sel', '=2'], ['.cmp-sel', '#1=2'], ['.cmp-x', 1], ['.cmp-q', '~faker'], ['.cmp-x', 0], ['.cmp-q', '~없는이름']],
  'roster-mastery': [['.ms-row', 2], ['[data-sort=g]', 0], ['[data-sort=wr]', 0], ['[data-sort=g26]', 0], ['.ms-row', 0], ['[data-sort=m]', 0]],
  'roster-relations': [['[data-meet]', 0], '✕'],
  'roster-challengers': [['.sq-click', 1], '✕', ['[data-mv=out]', 0], '✕', ['[data-mv=academy]', 0], ['.rs-title button', 0], ['.rs-title button', 0]],
  'roster-academy': [['.sq-click', 0], '✕', ['[data-mv=out]', 0], '✕', ['[data-mv=cl]', 0]],
  'training-schedule': [['.tr2-auto', 0], ['.tr2-pal button', 6], ['.tr2-cell', '!4'], ['.tr2-cell', '!9'], ['.tr-preset', '=1'], ['.tr2-pal button', 1], ['.tr-preset', '=0'], ['.tr2-auto', 0], ['.tr2-cell', '!3']],
  'training-individual': [['[data-k=focus]', 2], ['[data-k=int]', 2], ['[data-k=int]', 3], ['.tr2-auto', 0], ['[data-pick]', 0], ['.pc2-q', '~아'], ['.pc2-ch', 3], ['[data-pick]', 0], '✕', ['.tr2-auto', 0]],
  'training-scrims': [['.sm-btn:not([disabled])', 0], ['.modal-foot .btn-primary', 0], ['.sm-btn:not([disabled])', 0], '✕'],
  'training-soloq': [['[data-f=mine]', 0], ['.sq-table tbody tr', 0], ['[data-f=pro]', 0], ['.sq-table tbody tr', 5], ['[data-f=prodigy]', 0], ['.sq-table tbody tr', 0], ['.sq-offer-btn', 0], ['.modal-foot .btn-primary', 0], ['[data-f=all]', 0], ['.sq-search', '~a'], ['.sq-search', '~'], ['.sq2-p[data-acc^="p"], .sq2-p:not(.out)', 0], ['.sq-detail [data-pick]', 0], ['.pc2-ch', 2], ['.sq2-mine [data-pick]', 1], '✕'],
};
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const type = f => ({ '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' })[path.extname(f)] || 'text/html';
const serve = P => http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, u === '/' ? 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': type(f) }); fs.createReadStream(f).pipe(r); }).listen(P);
async function open(b, page, P, vp) {
  const pg = await b.newPage({ viewport: vp }), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/Failed to load|WebSocket/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await pg.addInitScript(() => { const into = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = function (o) { into.call(this, o && typeof o === 'object' ? { ...o, behavior: 'auto' } : o); }; let s = 20261221; window.__seed = v => { s = v; }; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const T = Date.UTC(2026, 11, 21, 3), D = Date; window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [T])); } static now() { return T; } }; window.__fixedPlay = 1;
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) (n.tagName === 'IMG' ? [n] : n.querySelectorAll('img[loading]')).forEach(im => { im.loading = 'eager'; }); }))).observe(document, { childList: true, subtree: true });   // 화면 밖 그림도 바로 받게 (받는 때가 달라 깨진 그림 대신 표시가 어긋나지 않게)
    localStorage.setItem('lm27.play', JSON.stringify({ first: '2026-11-02', total: 98765, sess: 4, m: { career: 60000, fantasy: 30000, menu: 8765 }, d: { '2026-12-21': 4000, '2026-12-19': 7200, '2026-12-16': 60 }, r: { 'match-live': 9000, title: 800, 'portal-news': 700, 'fantasy-club': 650, 'x&<y': 40, 'roster-first-team': 30 }, t: {} })); });
  // 바깥 그림은 주소에 따라 절반은 보내 주고 절반은 실패시킨다 (그림이 있을 때 · 깨졌을 때 둘 다 본다)
  await pg.route('**/*', r => { const u = r.request().url(); if (u.startsWith('http://localhost:' + P)) return r.continue(); const n = [...u.split(/[?]/)[0]].reduce((h, c) => h + c.charCodeAt(0), 0); return r.request().resourceType() === 'image' && n % 2 ? r.fulfill({ contentType: 'image/png', body: PNG }) : r.abort(); });
  await pg.goto(`http://localhost:${P}/${page}`, { waitUntil: 'load' }); await pg.waitForTimeout(2000);
  await pg.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}.toast,.tut,.tut-ask,#player-bg{display:none!important}' });
  await pg.evaluate(async D => { Play.tick = () => {}; for (const k of Object.keys(Tutorial)) if (typeof Tutorial[k] === 'function' && /^(ask|offer|start|run|auto|show|page)/.test(k)) Tutorial[k] = () => {}; await import('/tools/bench.js'); __seed(20261221); await LMBench.setup(); App.state.seed = 'screens'; Sim.V3 = true;
    for (let d = 0; d < D; d++) { let g = 0; while (g++ < 20) { const blk = Inbox.blocking()[0]; if (blk) { Inbox.answer(blk.id, 0); continue; } const m = Season.today(); if (m) { Season.delegate(m); continue; } const sc = Scrim.today(); if (sc) { sc.status = 'cancelled'; continue; } break; } Engine.step(); }
    await Results.load(); const me = App.state.teamId, ft = Results.forTeam; Results.forTeam = function (id) { const L = ft.call(this, id), x = L[0]; return id === me && x ? [...L, { ...x, id: null, e: '2025:LCK', t1: me, t2: 'none', n1: me, n2: '옛 <팀>', tab: 'Finals', s1: 2, s2: 1, w: 1 }] : L; };   // 지난 시즌 탭 · 없어진 팀
    const ids = Roster.team().players.filter(p => p.role !== 'COACH').slice(0, 5).map(p => p.id), M = (App.state.market ||= {}), N = (M.news ||= []), day = Clock.today(), tm = ids.map(() => me);
    N.push({ date: day, title: '[올프로] 시험 & <수상>', body: '세 팀 발표', aw: { k: 'allpro', i: 0, y: 2027, ids, tm } }, { date: day, title: '[LCK 어워드] 올해의 선수', body: '한 명', pid: ids[2], aw: { k: 'mvp', y: 2027, ids: [ids[2]], tm: [me], label: 'MVP' } }); News.shown = 12;
    // 드문 상황도 화면에 나오게: 1군 후보 · 만료 임박 · 만료된 선수 · 사전 계약 · 약속
    const team = Squad.team(), [a, b, c] = team.cl, C = Contract.st().contracts, soon = Store.addDays(day, 40); Squad.move(a.id, 'first'); [b, c].forEach(p => { Contract.put(p.id, { ...Contract.of(p, team), end: soon }, 'test', true); p.contractEnd = soon; });
    (App.state.preAI ||= {})[c.id] = { team: App.db.teams.find(t => t.id !== me).id }; const fa = App.db.free.players[0]; if (fa) Contract.st().lapsed = { ...(Contract.st().lapsed || {}), [fa.id]: { team: me, date: day } };
    (App.state.promises ||= []).push({ pid: ids[0], kind: 'title', due: 2028 }, { pid: ids[1], kind: 'partners', mates: [ids[2]], due: soon, strikes: 1 }, { pid: ids[2], kind: 'starter', due: soon }); __seed(7); SoloQ.cache = null; await Mastery.load(); SoloQ.build(); }, DAYS);
  return { pg, errs };
}
const settle = pg => pg.evaluate(async () => { for (let i = 0; i < 40; i++) { const busy = [...document.images].some(im => !im.complete && im.getBoundingClientRect().top < innerHeight * 3); await new Promise(r => setTimeout(r, 50)); if (!busy && i > 2) break; } });
// 그림 비교: 값 차이가 32를 넘는 점의 수 (그 아래와 20점 이하는 옛 ↔ 옛에서도 나오는 그리기 잡음)
const pixels = (pg, a, b) => a.equals(b) ? 0 : pg.evaluate(async ([a, b]) => { const px = async s => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, im.width, im.height).data; }; const A = await px(a), B = await px(b); if (A.length !== B.length) return -1; let n = 0; for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) > 32 || Math.abs(A[i + 1] - B[i + 1]) > 32 || Math.abs(A[i + 2] - B[i + 2]) > 32) n++; return n; }, [a.toString('base64'), b.toString('base64')]);
async function run(S, scene, out, tag, side) {
  const { pg } = S, snap = async name => { await settle(pg); await pg.evaluate(() => { for (let e = document.querySelector('#game-body'); e; e = e.parentElement) if (e.scrollTop) e.scrollTop = Math.round(e.scrollTop / 60) * 60; }); const s = await pg.evaluate(`[(${domShape})('#game-body .gb-host') , JSON.stringify([...document.querySelectorAll('.modal-back, .pp-back')].map(x => (${domShape})(x))), location.hash]`); out.push([name, ...s, await pg.screenshot({ animations: 'disabled' })]); if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, `${tag}-${scene}-${out.length}-${side}.png`), out[out.length - 1][4]); } };
  const go = async () => { await pg.evaluate(r => { document.querySelectorAll('.modal-back, .pp-back').forEach(x => x.remove()); document.querySelector('#modal-root').replaceChildren(); Router.go('portal-overview'); Router.go(r); }, scene); await pg.waitForTimeout(250); };
  await go(); await snap(`${scene} 처음`); const covered = () => { if (out[out.length - 1][2] !== '[]') throw new Error(`${scene}: 앞 팝업이 남아 화면을 가린다`); }; covered();
  for (const st of SCENES[scene]) {
    if (st === '↩') { await go(); await snap(`${scene} 돌아옴`); covered(); continue; }
    if (st === '✕') { await pg.evaluate(() => { const f = document.querySelector('.modal-foot button'); f ? f.click() : document.querySelectorAll('.pp-back').forEach(x => x.remove()); }); continue; }
    // 누를 곳은 화면 안에서 찾고, 없으면 떠 있는 팝업에서
    const [sel, i] = st; const ok = await pg.evaluate(([sel, i]) => {
      const L = document.querySelectorAll('.modal-back ' + sel).length ? document.querySelectorAll('.modal-back ' + sel) : document.querySelectorAll('#game-body ' + sel); const m = typeof i === 'string' && i.match(/^(?:#(\d+))?([=~!])(.*)$/), el = L[m ? m[2] === '!' ? +m[3] : +(m[1] || 0) : i]; if (!el) return false;
      const fire = (t, e, o = {}) => e.dispatchEvent(new (/^pointer/.test(t) ? PointerEvent : Event)(t, { bubbles: true, cancelable: true, ...o }));
      if (!m) { if (el.disabled) return false; el.click(); }
      else if (m[2] === '=') { el.selectedIndex = +m[3]; fire('change', el); }
      else if (m[2] === '~') { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, m[3]); fire('input', el); fire('change', el); }
      else { fire('pointerdown', el); [1, 2].forEach(k => fire('pointerover', L[+m[3] + k])); fire('pointerup', L[+m[3] + 2]); }
      return true; }, [sel, i]);
    await pg.waitForTimeout(150); if (await pg.evaluate(() => !!document.querySelector('.modal-back, .pp-back'))) await pg.waitForTimeout(250); await snap(`${scene} ${sel} ${i}${ok ? '' : ' (없음)'}`);
  }
}
(async () => {
  const t0 = Date.now(), s1 = serve(PORT), s2 = serve(PORT + 1), b = await chromium.launch(), names = Object.keys(SCENES).filter(k => !ONLY || ONLY.split('|').some(x => k.includes(x))); let n = 0, bad = 0, none = 0, pops = 0;
  await Promise.all([['휴대폰', { width: 390, height: 844 }], ['PC', { width: 1280, height: 800 }]].map(async ([tag, vp]) => {
    const [A, B] = await Promise.all([[open(b, PAGES[0], PORT, vp), 'old'], [open(b, PAGES[1], PORT + 1, vp), 'new']].map(async ([p, side]) => { const S = await p, out = []; for (const k of names) await run(S, k, out, tag, side); return { out, errs: S.errs }; }));
    const cmp = await b.newPage(); for (const [i, a] of A.out.entries()) { n++; if (a[2] !== '[]') pops++; const c = B.out[i]; if (/\(없음\)$/.test(a[0])) { none++; console.log('누를 곳 없음', tag, a[0]); } const d = ['화면', '팝업', '주소'].filter((_, k) => a[k + 1] !== c[k + 1]); const px = await pixels(cmp, a[4], c[4]); if (px < 0 || px > 20) d.push(`그림 ${px}점`); if (a[0] !== c[0]) d.push('단계');
      if (d.length) { bad++; console.log(`다름 ${tag} · ${a[0]} — ${d.join(' · ')}`); const k = [1, 2, 3].find(k => a[k] !== c[k]); if (k && bad < 12) { let j = 0; while (a[k][j] === c[k][j]) j++; console.log(`   옛 …${a[k].slice(Math.max(0, j - 80), j + 120)}\n   새 …${c[k].slice(Math.max(0, j - 80), j + 120)}`); } } }
    if (A.errs.length || B.errs.length) { bad += B.errs.length; console.log(tag, '페이지 오류 — 옛', [...new Set(A.errs)], '새', [...new Set(B.errs)]); }
  }));
  console.log(`React 화면 ${names.length}개 · ${n}개 시점 (팝업 ${pops}) · 다름 ${bad} · 누를 곳 없음 ${none} (${((Date.now() - t0) / 1000).toFixed(0)}초)`); await b.close(); s1.close(); s2.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
