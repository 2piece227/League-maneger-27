// 설정 화면 비교 (React로 옮긴 화면): 옛 구조(index.html)와 새 구조(next.html)에서 같은 버튼을 누르고 모양 · 저장값 · 알림이 같은지
//   node tools/golden/check-settings.js [--shots 폴더]   (휴대폰 390×844와 PC 1280×800, 타이틀 설정 창 · 커리어 설정, 로그인 전 · 후)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), si = process.argv.indexOf('--shots'), SHOTS = si > 0 ? process.argv[si + 1] : null, MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const serve = P => http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, u === '/' ? 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/html' }); fs.createReadStream(f).pipe(r); }).listen(P);
async function drive(b, page, P, vp, tag) {
  const pg = await b.newPage({ viewport: vp }), out = [], errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/Failed to load|WebSocket/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await pg.route('**/*', r => r.request().url().startsWith('http://localhost:' + P) ? r.continue() : r.abort());
  await pg.goto(`http://localhost:${P}/${page}`, { waitUntil: 'load' }); await pg.waitForTimeout(2000);
  await pg.evaluate(async () => {
    window.__log = []; const t0 = UI.toast; UI.toast = m => { __log.push('알림: ' + m); return t0.call(UI, m); };
    [['Backup', 'open'], ['Tutorial', 'reset'], ['Cloud', 'login'], ['Cloud', 'logout']].forEach(([o, f]) => { const O = eval(o); O[f] = async (...a) => { __log.push(`${o}.${f}(${a.join(',')})`); if (f === 'logout') __mem = null; }; });
    const sv = Settings.save; Settings.save = function (s) { __log.push('저장: ' + JSON.stringify(s)); return sv.apply(this, arguments); };
    window.__mem = null; Cloud.on = () => true; Cloud.member = () => __mem; Cloud.via = () => '디<b>스코드'; Ranking.name = () => '이름&<i>'; Sim3.beta = () => true;
    await import('/tools/bench.js'); await LMBench.setup();
  });
  const snap = (name, sel) => pg.evaluate(([name, sel]) => {   // 태그 · 속성(순서 무시) · 글자만 뽑는다. React가 끼운 상자는 건너뛴다
    const f = n => { if (n.nodeType === 3) return n.data.trim() ? [n.data.trim()] : []; if (n.nodeType !== 1) return []; const kids = [...n.childNodes].flatMap(f); if (n.style.display === 'contents') return kids;
      const at = [...n.attributes].filter(a => !['checked', 'value'].includes(a.name)).map(a => a.name + '=' + a.value.trim()).sort(); if (n.tagName === 'INPUT') at.push('값=' + (n.type === 'checkbox' ? n.checked : n.value)); return [[n.tagName, at.join('|'), kids]]; };
    return [name, JSON.stringify(f(document.querySelector(sel))), { music: Music.pref, sx: App.state.sxAuto, set: App.state.settings, engine: Sim3.pref() }, __log.splice(0)];
  }, [name, sel]).then(x => out.push(x));
  const click = async (sel, i = 0) => { await pg.locator(sel).nth(i).click({ force: true }); await pg.waitForTimeout(60); };
  const sweep = async (where, box, career) => {
    const S = box + ' '; await snap(where + ' 처음', box);
    if (SHOTS) { await pg.waitForTimeout(500); fs.mkdirSync(SHOTS, { recursive: true }); await pg.locator(box).first().screenshot({ path: path.join(SHOTS, `${tag}-${where}-${page ? 'new' : 'old'}.png`), animations: 'disabled' }); }
    for (const i of [2, 0, 1]) { await click(S + '[data-su=speed] button', i); await snap(where + ' 속도' + i, box); }
    for (const i of [1, 0]) { await click(S + '[data-su=engine] button', i); await snap(where + ' 엔진' + i, box); }
    for (const id of ['music', 'music', 'muhide', 'music', 'muhide', 'muhide']) { await click(S + `label:has(#su-${id})`); await snap(where + ' ' + id, box); }
    if (career) for (let k = 0; k < 2; k++) { await click(S + 'label:has(#su-sxauto)'); await snap(where + ' 자동 연장', box); }
    const v = pg.locator(S + '#su-vol'); await v.scrollIntoViewIfNeeded(); const r = await v.boundingBox();
    await pg.mouse.move(r.x + r.width * .5, r.y + r.height / 2); await pg.mouse.down(); await pg.mouse.move(r.x + r.width * .2, r.y + r.height / 2, { steps: 4 }); await snap(where + ' 볼륨 끄는 중', box); await pg.mouse.up(); await snap(where + ' 볼륨 놓음', box);
    await v.focus(); await pg.keyboard.press('ArrowRight'); await snap(where + ' 볼륨 키보드', box);
    await click(S + '[data-login]'); await click(S + '[data-su=backup]'); if (career) await click(S + '[data-su=tut]'); await snap(where + ' 버튼', box);
  };
  await pg.evaluate(() => Router.go('settings-game')); await pg.waitForTimeout(400); await sweep('커리어', '#st-set', true);
  await click('#st-set [data-su=title]'); out.push(['메인 화면 확인 창', await pg.evaluate(() => { const t = document.querySelector('.modal').innerText; document.querySelector('.modal-foot button').click(); return t; })]);
  await pg.evaluate(() => { __mem = { id: 1 }; Router.go('portal-overview'); }); await pg.waitForTimeout(300); await pg.evaluate(() => Router.go('settings-game')); await pg.waitForTimeout(400);
  await snap('로그인 상태', '#st-set'); await click('#st-set [data-su=logout]'); await snap('로그아웃 뒤', '#st-set');
  await pg.evaluate(() => { Screens.title.actions.settings(); }); await pg.waitForTimeout(300); await sweep('타이틀', '.su-body', false);
  for (let k = 0; k < 3; k++) { await click('.su-tabs button', 1); await click('.su-tabs button', 0); } await snap('탭 오간 뒤', '.su-body');
  out.push(['남은 React 상자', page ? await pg.evaluate(() => document.querySelectorAll('.su-body [data-react]').length) : 1]);
  await pg.close(); return { out, errs };
}
(async () => {
  const s1 = serve(5581), s2 = serve(5582), b = await chromium.launch(); let bad = 0, n = 0;
  await Promise.all([['휴대폰', { width: 390, height: 844 }], ['PC', { width: 1280, height: 800 }]].map(async ([tag, vp]) => {
    const [A, B] = await Promise.all([drive(b, '', 5581, vp, tag), drive(b, 'next.html', 5582, vp, tag)]);
    A.out.forEach((a, i) => { n++; const c = B.out[i]; for (let k = 1; k < a.length; k++) { const x = JSON.stringify(a[k]), y = JSON.stringify(c[k]); if (x !== y) { bad++; let j = 0; while (x[j] === y[j]) j++; console.log(`다름 ${tag} · ${a[0]} [${k}]\n  옛 …${x.slice(Math.max(0, j - 80), j + 120)}\n  새 …${y.slice(Math.max(0, j - 80), j + 120)}`); } } });
    console.log(tag, '페이지 오류 — 옛', A.errs, '새', B.errs); if (process.env.DUMP) fs.writeFileSync(process.env.DUMP + tag, JSON.stringify([A, B], null, 1));
  }));
  console.log(`설정 화면 ${n}개 시점 · 다름 ${bad}`); await b.close(); s1.close(); s2.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
