// AP26 (ALL-PRO 26) 카드 — 2026 올해의 선수 · 라인별 1 · 2 · 3위 (총 15장) + NOMINATED (표를 받은 선수 중 직접 고른 선수)
//   1위: 금 틀 + 금색 사인 · 104 / 2위: 은 틀 · 102 / 3위: 2위와 같은 틀 · 100 / NOMINATED: 85~95
//   이름 · 라인 · 국적 · 팀 · 리그 · 사진은 여기 적지 않는다: 선수 id로 현역(LIVE) 카드에서 그대로 가져온다 → 국기 · 팀 로고 · 리그 로고가 저절로 맞는다
//   packs.js · fantasy.js를 고치지 않고 함수를 감싸서 더한다 (index.html에서 fantasy.js 뒤)
const AP26 = {
  // false: 공개 전 — 팩 · 확률표에 섞이지 않고 컬렉션도 '공개 예정' 그대로. 미리 보기는 콘솔에서 AP26.preview()
  OPEN: false,
  // true: 컬렉션에만 연다 (팩 · 확률표에는 그대로 섞이지 않는다). 새 구조(3.0.0)에서만
  COL: true,
  // 라인별 [1위, 2위, 3위] 선수 id (2026-12-22 확정). 순서만 바꾸면 틀 · OVR이 따라간다
  LIST: {
    TOP: ['zeus', 'kiin', 'bin-chen-ze-bin'],
    JGL: ['canyon', 'xun', 'oner'],
    MID: ['chovy', 'knight-zhuo-ding', 'faker'],
    BOT: ['viper-park-do-hyeon', 'ruler', 'peyz'],
    SUP: ['keria', 'on', 'duro'],
  },
  // 2026년 소속팀으로 고정 (선수 데이터가 2027년 팀으로 바뀌어도 카드는 그대로)
  TEAM: { 'hanwha-life-esports': ['zeus', 'kanavi', 'zeka-kim-geon-woo', 'gumayusi', 'delight'], 'gen-g': ['kiin', 'canyon', 'chovy', 'ruler', 'duro'], 'bilibili-gaming': ['bin-chen-ze-bin', 'xun', 'knight-zhuo-ding', 'viper-park-do-hyeon', 'on'], 't1': ['oner', 'faker', 'peyz', 'keria'],
    'dplus-kia': ['siwoo', 'showmaker', 'smash-shin-geum-jae', 'career'], 'kt-rolster': ['perfect-lee-seung-min'], 'anyone-s-legend': ['tarzan-lee-seung-yong'] },
  OVR: { 1: 104, 2: 102, 3: 100 },
  // NOMINATED 선수 id (예: ['showmaker', 'gumayusi']). OVR은 NOM_OVR 범위에서 무작위 — 선수 id로 정해져 새로고침 · 기기가 달라도 같은 값
  NOM: ['siwoo', 'perfect-lee-seung-min', 'kanavi', 'tarzan-lee-seung-yong', 'zeka-kim-geon-woo', 'showmaker', 'gumayusi', 'smash-shin-geum-jae', 'delight', 'career'], NOM_OVR: [85, 95],
  nomOvr(pid) { let h = 2166136261; for (const x of 'ap26:' + pid) h = Math.imul(h ^ x.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; const [a, b] = this.NOM_OVR; return a + (h >>> 0) % (b - a + 1); },
  // 선수마다 직접 정한 OVR (여기 없는 NOMINATED만 위 범위에서 무작위) — 2026-12-22 확정
  OVR_OF: { siwoo: 95, 'perfect-lee-seung-min': 94, kanavi: 95, 'tarzan-lee-seung-yong': 94, 'zeka-kim-geon-woo': 95, showmaker: 94, gumayusi: 95, 'smash-shin-geum-jae': 94, delight: 95, career: 94 },
  // 1 ~ 3위: 전용 미니페이스온 (assets/img/ap26, 배경 투명). 파일을 넣고 여기 한 줄 적으면 된다 — 아직 없으면 현역 카드 사진으로 대신한다
  // NOMINATED: 항상 현역(LIVE) 카드 사진 그대로
  PHOTO: { zeus: 'zeus.webp', canyon: 'canyon.webp', chovy: 'chovy.webp', 'viper-park-do-hyeon': 'viper.webp', keria: 'keria.webp',
    kiin: 'kiin.webp', xun: 'xun.webp', 'knight-zhuo-ding': 'knight.webp?v=2', ruler: 'ruler.webp', on: 'on.webp',
    'bin-chen-ze-bin': 'bin.webp', oner: 'oner.webp', faker: 'faker.webp', peyz: 'peyz.webp', duro: 'duro.webp' },
  SIG: { zeus: 'sig-zeus-gold.webp', canyon: 'sig-canyon-gold.webp', chovy: 'sig-chovy-gold.webp', 'viper-park-do-hyeon': 'sig-viper-gold.webp', keria: 'sig-keria-gold.webp' },   // 금색 사인 — 1위 카드에만 나온다
  // 카드 뒷면: 등급 이름 · 시즌 설명 · 약력 (2026년 성적 · 수상은 2026-12-22 확인)
  RANK: { 1: 'AP26 1ST', 2: 'AP26 2ND', 3: 'AP26 3RD', 4: 'AP26 Nominated' },
  BACK: {
    desc: { 1: '2026년 한 해, 이 포지션에서 가장 빛난 선수에게 주어지는 카드입니다.', 2: '2026년 한 해, 정상을 두고 끝까지 다툰 선수를 기리는 카드입니다.', 3: '2026년 한 해, 포지션을 대표한 세 명 중 한 명을 기리는 카드입니다.' },
    fx: ['결승전에서 OVR +3'],
  },
  BIO: {
    zeus: 'Zeus는 2026 MSI에서 한화생명e스포츠의 창단 첫 MSI 우승을 이끌고 결승 MVP에 올랐다. 이 우승으로 월즈 · MSI · 퍼스트 스탠드를 모두 들어 올린 선수가 됐다. 아시안게임 2연속 금메달과 올 LCK 퍼스트 팀까지 더하며, 큰 무대일수록 강하다는 것을 다시 증명했다.',
    canyon: 'Canyon은 2026 LCK컵 결승 MVP를 차지하며 젠지의 LCK컵 · LCK 우승을 이끌었다. 올해의 정글에 선정됐고, 처음 나선 아시안게임에서 금메달을 목에 걸었다. 월즈에서는 준우승을 거뒀다. 오브젝트 싸움에서 그의 존재감은 여전히 압도적이다.',
    chovy: 'Chovy는 2026년 젠지의 LCK컵 · LCK 우승을 이끌며 올해의 선수, 정규 시즌 MVP, 올해의 미드, 퍼스트 팀, 최다 POM까지 5관왕을 휩쓸었다. 올해의 선수는 데뷔 후 처음이다. 생애 첫 월즈 결승에도 올라 준우승을 거두며, 자신의 커리어에서 가장 빛나는 한 해를 보냈다.',
    'viper-park-do-hyeon': 'Viper는 LPL로 돌아온 첫해에 스플릿 1 · 2와 퍼스트 스탠드, 월즈까지 네 번 우승했다. 퍼스트 스탠드는 2년 연속, 월즈는 2021년에 이은 두 번째 우승이다. 한국과 중국 리그를 모두 제패한 원딜로, 팀을 옮겨도 우승은 그를 따라다닌다.',
    keria: 'Keria는 2026년 올 LCK 퍼스트 팀에 7번째로 뽑혀 역대 최다 기록을 세웠고, 6년 연속 올해의 서포터에 올랐다. 아시안게임에서는 2연속 금메달을 땄고, T1과 함께 월즈 4강에 진출했다. 서포터라는 포지션의 한계를 해마다 새로 쓰고 있다.',
    kiin: 'Kiin은 2026년 젠지의 LCK컵 · LCK 우승을 함께하며 2년 연속 올해의 탑에 선정됐다. 월즈에서는 결승에 올라 준우승을 거뒀다. 화려함보다 단단함으로 팀을 지탱하는, 누구보다 믿을 수 있는 탑 라이너다.',
    xun: 'Xun은 BLG로 돌아온 첫해에 LPL 스플릿 1 · 2와 퍼스트 스탠드, 월즈를 모두 우승했다. MSI에서도 결승까지 올랐다. 1년 만에 다시 만난 팀을 세계 정상에 올려놓으며, 완벽한 귀환을 알렸다.',
    'knight-zhuo-ding': 'Knight는 2026 월즈에서 BLG의 첫 우승을 이끌고 결승 MVP에 올랐다. 중국인 미드 라이너가 월즈를 우승한 것은 그가 처음이다. LPL 스플릿 1 · 2와 퍼스트 스탠드 우승까지 더해, 오랜 기다림을 가장 큰 무대에서 끝냈다.',
    ruler: 'Ruler는 2026 LCK 결승 MVP로 젠지의 2년 연속 우승을 이끌었다. LCK컵 우승과 올해의 바텀까지 차지했고, 월즈에서는 준우승을 거뒀다. 데뷔 10년이 넘어도 결승에서 가장 빛나는 원딜이다.',
    on: 'ON은 2026년 BLG의 LPL 스플릿 1 · 2, 퍼스트 스탠드, 월즈 우승을 함께했다. 바텀에서 Viper와 호흡을 맞추며 팀의 교전을 열었다. 2023년부터 한 팀을 지킨 그는 네 번째 시즌에 마침내 소환사의 컵을 들어 올렸다.',
    'bin-chen-ze-bin': 'Bin은 2026 퍼스트 스탠드 결승 MVP로 BLG에 창단 첫 국제대회 우승을 안겼다. 이어 LPL 스플릿 1 · 2와 월즈까지 우승하며, 2020년과 2024년 결승에서 놓쳤던 소환사의 컵을 마침내 들어 올렸다. 누구를 만나도 물러서지 않는 탑 라이너다.',
    oner: 'Oner는 2026년에도 T1의 정글을 지키며 팀을 월즈 4강으로 이끌었다. T1은 6년 연속 월즈 4강에 올랐고, 그는 그 모든 해를 함께했다. 2023년부터 월즈를 3연속 우승한, 가을에 유독 강한 정글러다.',
    faker: 'Faker는 데뷔 14년 차인 2026년에도 T1과 함께 월즈 4강에 올랐고, 아시안게임에서 2연속 금메달을 땄다. 월즈 6회 우승은 누구도 넘지 못한 기록이다. 세월이 흘러도 정상에서 경쟁하는, 살아 있는 전설이다.',
    peyz: 'Peyz는 T1 유니폼을 입은 첫해인 2026년 올 LCK 퍼스트 팀에 선정됐다. Keria와 새 바텀 듀오를 이뤄 월즈 4강에 올랐다. 새 팀에서도 단숨에 자리를 잡으며, 앞으로가 더 기대되는 원딜로 떠올랐다.',
    duro: 'Duro는 2026년 젠지의 LCK컵 · LCK 우승을 함께하며 2년 연속 LCK 정상에 올랐다. 월즈에서는 결승에 진출해 준우승을 거뒀다. 젠지에서 보낸 두 시즌 동안 Ruler의 곁을 지키며 조용히 승리를 만들었다.',
  },
  // 카드 효과: 대회 결승전에서 OVR +3 (1 ~ 3위 · NOMINATED 모두). 예선 대회(플레이-인 · Road to MSI · 선발전)의 마지막 경기는 결승이 아니다
  FINAL_UP: 3,
  isFinal(S) {
    const m = S && S.series && Schedule.all && Schedule.all.find(x => x.id === S.series.key), e = m && Schedule.eventOf(m);
    return !!e && /^(grand )?finals?$/i.test(m.tab || '') && !Season.qual(e.base);
  },
  DIR: 'assets/img/ap26/',
  // 팩 연출: 가장 좋은 카드가 AP26이면 전광판 뒷배경 · 색 · 음악이 AP26으로 바뀐다 (css/ap26.css .pk-stage.ap)
  //   BGM: 음악 파일 경로 또는 'sc:사운드클라우드 곡@시작 초'. 비어 있으면 상점 음악
  BG: 'assets/img/packs/bg-ap26.webp', BGM: 'assets/sfx/packs/ap26-know-my-name.mp3',   // Know My Name ft. True Damage — 25초부터 80초
  // 관리자 전용 팩: OPEN과 상관없이 AP26 전원(+ NOMINATED)이 같은 확률
  PACK: { id: 'adm-ap26', g: 'admin', apOnly: 1, flat: 1, name: 'AP26 동일 확률 팩', n: 1, price: 1000, mid: 101, k: 3, skin: 'k-ap', desc: '모든 AP26 같은 확률' },
  // 투표 보상 팩: 1ST ~ 3RD 15장만 같은 확률 (Nominated 제외). 상점에는 없고 이벤트 › 기간 이벤트 › AP26에서 받는다. 실제 뽑기는 서버(ap26_gift)
  GIFT: { id: 'ap26-vote', g: 'gift', apOnly: 1, apMax: 3, flat: 1, name: 'AP26 투표 보상 팩', n: 1, mid: 101, k: 3, skin: 'k-ap', desc: 'AP26 1ST · 2ND · 3RD 같은 확률' },

  list() {
    const live = Packs.pool().live;
    const top = Object.values(this.LIST).flatMap(ids => ids.map((pid, i) => [pid, i + 1])), used = new Set(top.map(x => x[0]));
    return [...top, ...this.NOM.filter(pid => !used.has(pid)).map(pid => [pid, 4])].map(([pid, rank]) => {   // ap: 1 · 2 · 3 = 순위, 4 = NOMINATED
      const c = live.find(x => x.id === pid); if (!c) { console.warn('AP26: 선수를 찾지 못함', pid); return null; }
      const tm = (Object.entries(this.TEAM).find(x => x[1].includes(pid)) || [])[0], team = (tm && App.db.teams.find(t => t.id === tm)) || c.team;
      return { id: 'ap26-' + pid, pid, ap: rank, season: 'AP26', yy: 26, ...(rank === 1 && this.SIG[pid] ? { sig: this.DIR + this.SIG[pid] } : {}), name: c.name, role: c.role, nation: c.nation, team, league: team.league || c.league,
        ovr: this.OVR_OF[pid] || this.OVR[rank] || this.nomOvr(pid), photo: rank < 4 && this.PHOTO[pid] ? this.DIR + this.PHOTO[pid] : c.photo };
    }).filter(Boolean);
  },
  // 아직 전용 사진 · 사인이 없는 선수 (콘솔에서 AP26.todo())
  todo() { const T = Packs.pool().ap.filter(c => c.ap < 4), n = L => L.map(c => `${c.role} ${c.name}`); return { '전용 사진': n(T.filter(c => !this.PHOTO[c.pid])), '금색 사인': n(T.filter(c => c.ap === 1 && !this.SIG[c.pid])) }; },
  find(id) { return (Packs.pool().ap || []).find(c => c.id === id) || null; },
  card(c, cls = '') {
    const e = UI.esc, f = Packs.flagUrl(c.nation, 80), n = e(c.name.slice(0, 1)), sig = c.sig;
    return `<div class="pk-card t-ap ap${c.ap} ${cls}" data-live="${e(c.id)}">
      <div class="pk-art">${c.photo ? `<img src="${e(c.photo)}" alt="" decoding="async" data-pf="${n}">` : `<i data-n="${n}">${n}</i>`}</div><i class="ap-shade"></i>
      ${sig ? `<img class="ap-sign" src="${e(sig)}" alt="">` : ''}
      <div class="pk-ovr"><b>${c.ovr}</b><span class="pk-pos">${c.role}</span>${c.lv ? `<em class="pk-lv l${c.lv >= 8 ? 3 : c.lv >= 5 ? 2 : 1}">${c.lv}</em>` : ''}</div>
      <div class="pk-name">${e(c.name)}</div>
      <div class="pk-meta">${f ? `<img class="pk-flag" src="${f}" alt="${e(G.nationName(c.nation))}">` : ''}${G.team(c.team, 'xs')}${Packs.lgMark(c.league)}</div>
    </div>`;
  },
  // 프로필 창: 현역 카드 창을 그대로 쓰고 시즌 이름 · 뒷면만 AP26으로
  dress(ov, c) {
    ov.classList.add('ap', 'ap' + c.ap);
    ov.querySelectorAll('.ip-icon').forEach(x => { x.textContent = this.RANK[c.ap]; });
    const d = ov.querySelector('.ip-desc'), s = ov.querySelector('.ip-sfx'), b = ov.querySelector('.ip-bio');
    if (d) { if (this.BACK.desc[c.ap]) d.textContent = this.BACK.desc[c.ap]; else d.remove(); }   // NOMINATED는 한 줄 설명 없이
    if (b) b.textContent = this.BIO[c.pid] || `${G.nationName(c.nation)} · ${c.league} · OVR ${c.ovr}`;   // NOMINATED는 BIO에 한 줄 더하면 약력이 나온다
    if (s) { if (this.BACK.fx.length) s.innerHTML = '<b>카드 시즌 효과</b>' + this.BACK.fx.map(t => `<span>${UI.esc(t)}</span>`).join(''); else s.remove(); }
  },
  // 개발용 미리 보기: 15장을 한 화면에 (카드를 누르면 프로필)
  preview() {
    const ov = document.createElement('div'); ov.className = 'ap-prev';
    ov.innerHTML = `<button class="btn-ghost sm">닫기</button>${[1, 2, 3, 4].filter(r => r < 4 || this.NOM.length).map(r => `<h3>${r === 4 ? 'NOMINATED' : r + '위'}</h3><div class="pk-grid">${Packs.pool().ap.filter(c => c.ap === r).map(c => this.card(c)).join('')}</div>`).join('')}`;
    ov.onclick = e => { if (e.target.closest('button')) return ov.remove(); const k = e.target.closest('[data-live]'); if (k) { e.stopPropagation(); Packs.profile(this.find(k.dataset.live)); } };
    document.body.appendChild(ov); return ov;
  },
};
{
  const P = { pool: Packs.pool, card: Packs.card, profile: Packs.profile, openAny: Packs.openAny, seaOf: Packs.seaOf, cands: Packs.cands, play: Packs.play };
  Packs.LIST.splice(Packs.LIST.findIndex(x => x.id === 'adm-icon') + 1, 0, AP26.PACK, AP26.GIFT);
  Object.assign(Packs, {
    pool() { const o = P.pool.call(this); if (!o.ap) { o.ap = []; o.ap = AP26.list(); if (AP26.OPEN) o.all = [...o.all, ...o.ap]; } return o; },
    card(c, cls) { return c && c.ap ? AP26.card(c, cls) : P.card.call(this, c, cls); },
    profile(x, o = {}) {
      if (!x || !x.ap) return P.profile.call(this, x, o);
      const n = document.querySelectorAll('.ip-stage').length;
      const r = P.profile.call(this, x, { ...o, attr: o.attr || this.rsAttrs(x) });   // 능력치: 실제 선수 능력치를 카드 OVR에 맞춰 키운다 (RS27과 같은 식)
      const L = document.querySelectorAll('.ip-stage'); if (L.length > n) AP26.dress(L[L.length - 1], x);
      return r;
    },
    openAny(el) { const c = el.dataset.live && AP26.find(el.dataset.live); return c ? this.profile(c) : P.openAny.call(this, el); },
    cands(pk) { return pk.apOnly ? this.pool().ap.filter(c => c.ap <= (pk.apMax || 9)) : P.cands.call(this, pk); },
    play(pk, cards, done) {
      const best = pk.scout ? cards.reduce((a, c) => (c.ovr > a.ovr ? c : a), cards[0]) : cards[0], on = !!(best && best.ap);
      AP26._play = on; if (on) { this.preImg(AP26.BG); if (AP26.BGM && !AP26.BGM.startsWith('sc:') && !AP26._pre && !PackFX.muted()) { AP26._pre = new Audio(); AP26._pre.preload = 'auto'; AP26._pre.src = AP26.BGM; } }   // 음악은 처음 열 때 미리 받아 둔다
      const r = P.play.call(this, pk, cards, done);
      if (on) { const L = document.querySelectorAll('.pk-stage'); if (L.length) L[L.length - 1].classList.add('ap'); }
      return r;
    },
    seaOf(c) { return c.ap ? ['AP26', 's-icon'] : P.seaOf.call(this, c); },
  });
  if (typeof PackFX !== 'undefined') {
    const B = PackFX.bgm; PackFX.BGM.ap = AP26.BGM;
    PackFX.bgm = function (k) { return B.call(this, k === 'shop' && AP26._play && document.querySelector('.pk-stage.ap') && this.BGM.ap ? 'ap' : k); };
  }
  if (typeof Fantasy !== 'undefined') {
    const F = { snap: Fantasy.snap, findCard: Fantasy.findCard, clone: Fantasy.clone };
    Object.assign(Fantasy, {
      // 내 카드로 저장할 때 순위 · 원래 선수 · 능력치를 함께 고정
      snap(c) { if (!c.ap) return F.snap.call(this, c); const [p] = this.src(c.pid);
        return { id: c.id, pid: c.pid, ap: c.ap, ...(c.sig ? { sig: c.sig } : {}), season: 'AP26', name: c.name, role: c.role, nation: c.nation, photo: c.photo, league: c.league, tm: c.team && c.team.id, ovr: c.ovr, yy: 26, attr: Packs.rsAttrs(c), birthdate: p && p.birthdate }; },
      // 경기 OVR이 능력치 반올림으로 카드 OVR보다 낮아지지 않게 (ICON · RS27과 같은 규칙)
      clone(c) { const p = F.clone.call(this, c); if (c.ap) p.ovr = Math.max(p.ovr, c.ovr + this.UP[c.lv || 0]); return p; },
      findCard(x) { return x && String(x.id).startsWith('ap26-') ? AP26.find(x.id) : F.findCard.call(this, x); },
    });
    if (typeof Sim !== 'undefined' && Sim.traitsIn) {
      const T = Sim.traitsIn;
      Sim.traitsIn = function (g, S) {
        const r = T.call(this, g, S);
        if (AP26.isFinal(S)) g.pl.forEach(p => { const c = p.p && p.p.fz && Fantasy.card(p.p.fz); if (c && c.ap) p.ovr += AP26.FINAL_UP; });
        return r;
      };
    }
    const S = Fantasy.SEASONS.find(x => x.id === 'allpro26');
    if (S) S.slots = 15 + AP26.NOM.length;
    if (S && (AP26.OPEN || (AP26.COL && typeof __GAME !== 'undefined'))) { delete S.soon; S.desc = 'ALL-PRO 26 — 2026 올해의 선수 · 라인별 3명과 Nominated'; S.group = c => AP26.RANK[c.ap]; S.cards = () => Packs.pool().ap; S.key = c => 'AP26:' + c.id; }
  }
}
