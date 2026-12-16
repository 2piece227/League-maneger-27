// Kit3 화면 표 (v3): 명세가 자기 칸(K.st(a).xxx)에만 두는 상태를 화면에 그리는 법
//  챔피언마다 (k, a, t, g) → { grey(회색 체력, 최대 체력 대비), n, nMax, nKey, res: [값, 최대, 색], form, emp, on: [{ q, key, n }], ground: [{ p, r, kind, key, until }] }
//   n · nMax: 얼굴 오른쪽 아래 중첩 숫자 (nKey 스킬 아이콘)        res: 체력 막대 아래 자원 막대
//   form: 체력 막대 위 작은 글자 (폼 · 무기)                        emp: 강화 평타 준비 (금빛 고리, 값이 스킬 키면 그 아이콘)
//   on: 상대에게 붙은 고유 표식 (표식 아이콘과 같게)                  ground: 바닥 설치물 · 분신 (kind: dot · ball · face · smoke · ring)
(() => {
  const K = Kit3, live = (x, t) => x && (x.until == null || x.until > t), S = (k, n) => (k.stk && k.stk[n] && (k.stk[n].until == null || !k.stk[n].until || k.stk[n].until > (K.g ? K.t(K.g) : 0)) ? k.stk[n].n : 0);
  const onAll = (g, a, fld, key, n) => g.pl.filter(q => q.side !== a.side && !q.dead && q.k3 && q.k3[fld] && q.k3[fld].a === a && live(q.k3[fld], K.t(g))).map(q => ({ q, key, n: typeof n === 'function' ? n(q.k3[fld]) : n || 1 }));
  K.HUD = {
    // ----- 상대에게 붙는 고유 표식 -----
    Zed: (k, a, t, g) => ({ on: onAll(g, a, 'zm', 'R') }),
    Zilean: (k, a, t, g) => ({ on: onAll(g, a, 'zb', 'Q') }),
    Tristana: (k, a, t, g) => ({ on: g.pl.filter(q => q.side !== a.side && !q.dead && q.k3 && q.k3.tb && q.k3.tb.a === a).map(q => ({ q, key: 'E', n: q.k3.tb.n || 1, max: 4 })) }),
    Evelynn: (k, a, t, g) => ({ on: onAll(g, a, 'evW', 'W') }),
    Fiora: (k, a, t, g) => ({ on: g.pl.filter(q => q.side !== a.side && !q.dead && q.k3).flatMap(q => { const V = q.k3.fioV && q.k3.fioV[a.c + a.side], R = q.k3.fioR; return R && R.a === a && R.until > t ? [{ q, key: 'R', n: R.left.length }] : V && V.until > t ? [{ q, key: 'P', n: 1 }] : []; }) }),
    Mordekaiser: (k, a, t, g) => ({ on: k.realm && k.realm.until > t && k.realm.w ? [{ q: k.realm.w, key: 'R', n: 1 }] : [] }),
    Ornn: (k, a, t, g) => ({ on: g.pl.filter(q => q.side !== a.side && !q.dead && q.k3 && K.live(q, t).some(x => x.type === 'brittle' && x.src === a)).map(q => ({ q, key: 'P', n: 1 })) }),
    // ----- 회색 체력 (체력 막대 뒤에 회색으로: 회복될 수 있는 몫) -----
    Pyke: k => ({ grey: k.grey || 0 }),
    DrMundo: (k, a, t) => ({ grey: k.wOn && k.wOn > t ? k.grey || 0 : 0 }),
    TahmKench: k => ({ grey: k.grey || 0 }),
    Sett: (k, a) => ({ grey: k.grit ? k.grit / Sim3.maxHP(a) : 0 }),   // 투지(절대량) → 최대 체력 대비
    // ----- 바닥 설치물 · 분신 -----
    Orianna: (k, a) => { const b = k.ball; if (!b) return {}; return { ground: [{ p: b.on ? b.on.pos : b.pos, kind: 'ball', on: !!b.on }] }; },
    Xayah: (k, a, t) => ({ ground: (k.fea || []).filter(x => x.until > t).map(x => ({ p: x.pos, kind: 'dot', col: '200,120,255' })), n: (k.fea || []).filter(x => x.until > t).length || null, nKey: 'E' }),
    Yorick: (k, a, t) => ({ ground: (k.gr || []).filter(x => !x.until || x.until > t).map(p => ({ p, kind: 'dot', col: '160,200,150' })) }),
    Zac: (k, a, t) => ({ ground: (k.goo || []).filter(x => x.until > t).map(x => ({ p: x.pos, kind: 'dot', col: '90,210,90' })) }),
    Shen: k => ({ ground: k.blade ? [{ p: k.blade, kind: 'ring', key: 'Q', r: .55 }] : [] }),
    Gwen: (k, a, t) => ({ ground: k.gwM && k.gwM.until > t ? [{ p: k.gwM.at, kind: 'smoke', r: 480 / 150 }] : [] }),
    Viego: (k, a, t) => ({ ground: k.mist && k.mist.until > t && k.mist.f0 ? [{ p: k.mist.f0, kind: 'smoke', r: 2.2 }] : [] }),
    Ekko: (k, a, t) => { const H = k.hist || [], x = H.filter(h => h.t <= t - 4 + 1e-6).slice(-1)[0] || H[0]; return { ground: x && x.pos && a.lvl >= 6 && !a.dead ? [{ p: x.pos, kind: 'face', faint: 1 }] : [] }; },
    Yone: (k, a, t) => ({ ground: k.yE && k.yE.until > t ? [{ p: k.yE.body, kind: 'face' }] : [] }),
    Illaoi: (k, a, t) => ({ ground: k.spirit && k.spirit.until > t && k.spirit.q ? [{ p: k.spirit.pos, kind: 'face', c: k.spirit.q.c }] : [] }),
    Belveth: (k, a, t) => ({ ground: k.coral && k.coral.until > t ? [{ p: k.coral.pos, kind: 'dot', col: '190,110,255', r: .5 }] : [] }),
    Poppy: k => ({ ground: k.buck && k.buck.at ? [{ p: k.buck.at, kind: 'ring', key: 'P', r: .45 }] : [] }),
    // ----- 중첩 · 자원 · 폼 · 강화 평타 -----
    Nasus: k => ({ n: Math.round(S(k, 'q')) || null, nKey: 'Q' }),
    Smolder: k => ({ n: Math.round(S(k, 'drag')) || null, nKey: 'Q' }),
    Senna: k => ({ n: S(k, 'soul') || null, nKey: 'P' }),
    Thresh: k => ({ n: S(k, 'soul') || null, nKey: 'P' }),
    Veigar: k => ({ n: S(k, 'evil') || null, nKey: 'P' }),
    Samira: k => ({ n: S(k, 'style') || null, nMax: 6, nKey: 'P' }),
    Kindred: k => ({ n: k.marks || null, nKey: 'P' }),
    Bard: k => ({ n: k.meep || null, nKey: 'P', emp: k.meep >= 1 ? 'P' : 0 }),
    Jhin: (k, a, t) => ({ n: t - (k.shT ?? -99) <= 10 ? k.sh || null : null, nMax: 4, nKey: 'P', emp: k.sh === 3 && t - (k.shT ?? -99) <= 10 ? 'P' : 0 }),
    Caitlyn: k => ({ n: k.hsN || null, nMax: 6, nKey: 'P', emp: k.hsN >= 5 ? 'P' : 0 }),
    Annie: k => ({ n: S(k, 'pyro') || null, nMax: 4, nKey: 'P', emp: S(k, 'pyro') >= 4 ? 'P' : 0 }),
    Pantheon: k => ({ n: S(k, 'mw') || null, nMax: 5, nKey: 'P', emp: S(k, 'mw') >= 5 ? 'P' : 0 }),
    Sona: k => ({ n: S(k, 'chord') || null, nMax: 3, nKey: 'P', emp: S(k, 'chord') >= 3 ? 'P' : 0 }),
    Diana: k => ({ n: k.mb || null, nMax: 3, nKey: 'P', emp: k.mb === 2 ? 'P' : 0 }),
    Lucian: (k, a, t) => ({ emp: (k.ls || 0) > t ? 'P' : 0 }),
    Taric: (k, a, t) => ({ emp: k.brav > 0 && (k.bravT || 0) > t ? 'P' : 0, n: k.brav > 0 && (k.bravT || 0) > t ? k.brav : null, nKey: 'P' }),
    Renekton: (k, a, t) => ({ res: [k.res || 0, 100, '230,70,60'], emp: k.rnW && k.rnW.until > t ? 'W' : 0 }),
    Zoe: (k, a, t) => ({ emp: (k.zp || 0) > t ? 'P' : 0 }),
    Zeri: (k, a, t) => ({ emp: t >= (k.zc || 0) ? 'Q' : 0 }),
    Ziggs: (k, a, t) => ({ emp: t >= (k.pAt || 0) ? 'P' : 0 }),
    Alistar: (k, a, t) => ({ emp: (k.eRdy || 0) > t ? 'E' : 0 }),
    Corki: k => ({ form: k.pkg ? '배달' : '' }),
    Jinx: k => ({ form: k.rkt ? '로켓' : '미니건' }),
    Jayce: k => ({ form: k.form === 'C' ? '캐논' : '해머', emp: k.jNext != null ? 'P' : 0 }),
    Gnar: (k, a, t) => ({ res: k.form === 'M' ? null : [k.res || 0, 100, '230,150,60'], form: k.form === 'M' ? '메가' : '' }),
    Kled: k => ({ form: k.form === 'U' ? '도보' : '', res: k.form === 'U' ? [k.cour || 0, 100, '240,200,80'] : null }),
    Rengar: k => ({ res: [k.res || 0, 4, '240,240,240'], emp: (k.res || 0) >= 4 ? 'P' : 0 }),
    Tryndamere: k => ({ res: [k.res || 0, 100, '230,70,60'] }),
    Rumble: (k, a, t) => ({ res: [k.res || 0, 150, (k.oh || 0) > t ? '255,80,40' : (k.res || 0) >= 50 ? '255,180,60' : '200,200,200'], form: (k.oh || 0) > t ? '과열' : '' }),
    Shyvana: k => ({ res: [k.res || 0, 100, '255,140,60'], form: k.form === 'D' ? '용' : '' }),
    Elise: k => ({ form: k.form === 'S' ? '거미' : '인간' }),
    Nidalee: k => ({ form: k.form === 'K' ? '퓨마' : '' }),
    RekSai: k => ({ form: k.form === 'B' ? '땅속' : '', res: [k.res || 0, 100, '230,70,60'] }),
    Rell: k => ({ form: k.form === 'D' ? '하마' : '' }),
    Yunara: k => ({ form: k.form === 'T' ? '초월' : '' }),
    Udyr: k => ({ form: ({ Q: '야수', W: '거북', E: '피닉스', R: '폭풍' })[k.form] || '' }),
    Aphelios: k => { const w = k.aw; if (!w) return {}; const N = { C: '칼리버', S: '세베룸', G: '그라비툼', I: '인페르눔', Cr: '크레센덤' }; return { form: N[w.main] || '', n: w.am ? w.am[w.main] : null, nKey: 'Q' }; },
  };
})();
