// AP26 (ALL-PRO 26) 카드 — 2026 올해의 선수 · 라인별 1 · 2 · 3위 (총 15장) + NOMINATED (표를 받은 선수 중 직접 고른 선수)
//   1위: 금 틀 + 금색 사인 · 104 / 2위: 은 틀 · 102 / 3위: 2위와 같은 틀 · 100 / NOMINATED: 85~95
//   이름 · 라인 · 국적 · 팀 · 리그 · 사진은 여기 적지 않는다: 선수 id로 현역(LIVE) 카드에서 그대로 가져온다 → 국기 · 팀 로고 · 리그 로고가 저절로 맞는다
//   packs.js · fantasy.js를 고치지 않고 함수를 감싸서 더한다 (index.html에서 fantasy.js 뒤)
const AP26 = {
  // false: 공개 전 — 팩 · 확률표에 섞이지 않고 컬렉션도 '공개 예정' 그대로. 미리 보기는 콘솔에서 AP26.preview()
  OPEN: false,
  // 라인별 [1위, 2위, 3위] 선수 id (2026-12-22 확정). 순서만 바꾸면 틀 · OVR이 따라간다
  LIST: {
    TOP: ['zeus', 'kiin', 'bin-chen-ze-bin'],
    JGL: ['canyon', 'xun', 'oner'],
    MID: ['chovy', 'knight-zhuo-ding', 'faker'],
    BOT: ['viper-park-do-hyeon', 'ruler', 'peyz'],
    SUP: ['keria', 'on', 'duro'],
  },
  // 2026년 소속팀으로 고정 (선수 데이터가 2027년 팀으로 바뀌어도 카드는 그대로)
  TEAM: { 'hanwha-life-esports': ['zeus'], 'gen-g': ['kiin', 'canyon', 'chovy', 'ruler', 'duro'], 'bilibili-gaming': ['bin-chen-ze-bin', 'xun', 'knight-zhuo-ding', 'viper-park-do-hyeon', 'on'], 't1': ['oner', 'faker', 'peyz', 'keria'] },
  OVR: { 1: 104, 2: 102, 3: 100 },
  // NOMINATED 선수 id (예: ['showmaker', 'gumayusi']). OVR은 NOM_OVR 범위에서 무작위 — 선수 id로 정해져 새로고침 · 기기가 달라도 같은 값
  NOM: [], NOM_OVR: [85, 95],
  nomOvr(pid) { let h = 2166136261; for (const x of 'ap26:' + pid) h = Math.imul(h ^ x.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; const [a, b] = this.NOM_OVR; return a + (h >>> 0) % (b - a + 1); },
  OVR_OF: {},                        // 선수마다 다르게 줄 때: { chovy: 103 }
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
    zeus: 'MSI 결승, 세트 스코어 1:2. 벼랑 끝에 선 한화생명을 창단 첫 MSI 우승으로 끌어올린 건 결승 MVP Zeus였다. 이 우승으로 월즈 · MSI · 퍼스트 스탠드 트로피를 전부 모았다. 스물둘에 더 채울 진열장이 남지 않은 천둥의 신.',
    canyon: '용이 나오는 자리에는 늘 Canyon이 먼저 와 있었다. LCK컵 결승에서는 드래곤을 훔쳐 흐름을 뒤집고 MVP가 됐고, 젠지는 매치 전승으로 대회를 끝냈다. 올해의 정글, 그리고 생애 첫 아시안게임 금메달.',
    chovy: '정규 시즌 MVP, 최다 POM, 퍼스트 팀, 올해의 미드. 여기까지는 익숙했다. 2026년에는 끝내 닿지 않던 \'올해의 선수\'까지 손에 넣어 5관왕을 완성했다. 처음 밟은 월즈 결승은 준우승. 다음 목표는 말하지 않아도 모두가 안다.',
    'viper-park-do-hyeon': '2021년 EDG에서 월즈를 들었던 원딜이 5년 뒤 BLG의 이름으로 다시 같은 컵을 들었다. 퍼스트 스탠드는 팀을 바꿔 가며 2년 연속 우승. 유니폼은 달라져도 마지막에 웃는 사람은 Viper였다.',
    keria: '퍼스트 팀 7회, LCK 역대 최다. 올해의 서포터 6년 연속. 아시안게임 금메달 2개. 숫자만 늘어놓아도 설명이 끝나는 서포터가 있다. \'올해 최고의 서포터는 누구인가\'라는 질문은 6년째 답이 같다.',
    kiin: '첫 LCK 우승까지 7년이 걸렸다. 한번 문이 열리자 2024년, 2025년, 2026년 해마다 정상에 섰고, 올해의 탑도 2년 연속 그의 차지였다. 기다림이 길었던 만큼 쉽게 내려오지 않는다.',
    xun: 'BLG를 떠났다가 1년 만에 돌아왔다. 그리고 그해 BLG는 스플릿 1, 퍼스트 스탠드, 스플릿 2, 월즈를 차례로 쓸어 담았다. 팀에 없던 마지막 조각이 무엇이었는지, 결과가 대신 말해 준다.',
    'knight-zhuo-ding': '2024년, 그는 월즈 결승에서 T1에 막혔다. 2년 뒤 4강에서 그 T1을 꺾었고, 결승에서는 첫 세트를 내주고도 내리 세 세트를 따냈다. 월즈를 제패한 첫 중국인 미드, 그리고 결승 MVP. 가장 완벽한 복수극의 주인공이다.',
    ruler: '2017년 월즈 결승 MVP였던 열여덟 살은 어느덧 데뷔 10년을 넘긴 베테랑이 됐다. 그런데도 2026 LCK 결승의 주인공은 여전히 Ruler였다. 첫 세트를 내준 젠지를 일으켜 세워 2연패를 이끌고 또 한 번 결승 MVP. 전성기의 끝을 아직 아무도 모른다.',
    on: '스포트라이트는 대개 딜러의 몫이다. 하지만 먼저 뛰어들어 길을 여는 사람은 늘 ON이었다. 2023년부터 BLG를 지키며 결승의 패배를 견뎠고, 네 번째 시즌에 마침내 소환사의 컵에 이름을 새겼다.',
    'bin-chen-ze-bin': '"내가 MVP일 줄 알았다." 퍼스트 스탠드 우승 직후 Bin이 한 말이다. BLG의 첫 국제대회 트로피를 안긴 그는 월즈까지 집어삼켰다. 2020년과 2024년, 두 번이나 눈앞에서 놓친 컵이었다. 자신감도 이쯤 되면 실력이다.',
    oner: '월즈 4강, T1이 밀리던 시리즈의 2세트에서 Oner는 바론을 훔쳐 승부를 원점으로 돌렸다. 트로피는 없는 해였지만 T1은 여섯 해 연속 월즈 4강에 섰고, 그 여섯 번 모두 정글에는 그가 있었다. 가을이 오면 어김없이 강해지는 정글러.',
    faker: '데뷔 14년 차. 함께 시작한 이들은 대부분 무대를 떠났지만 그는 올해도 월즈 4강에 있었다. 월즈 우승 여섯 번, 아시안게임 금메달 두 개. Faker를 설명하는 데 \'전성기\'라는 단어는 더 이상 필요 없다.',
    peyz: '디펜딩 챔피언의 원딜 자리를 물려받는다는 건 누구에게나 부담이다. Peyz의 대답은 이적 첫해 LCK 퍼스트 팀이었다. Keria와 함께한 첫 월즈에서 4강. 이 듀오의 이야기는 이제 첫 장을 넘겼다.',
    duro: '3년 전 그는 2군 리그의 서포터였다. 젠지에 온 뒤 2년 동안 LCK 2회, LCK컵, MSI, EWC까지 트로피만 다섯 개. 화려한 이름들 사이에서 묵묵히 제 몫을 해낸, 누구보다 조용히 정상에 오른 서포터.',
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
  BG: 'assets/img/packs/bg-ap26.webp', BGM: '',
  // 관리자 전용 팩: OPEN과 상관없이 AP26 전원(+ NOMINATED)이 같은 확률
  PACK: { id: 'adm-ap26', g: 'admin', apOnly: 1, flat: 1, name: 'AP26 동일 확률 팩', n: 1, price: 1000, mid: 101, k: 3, skin: 'k-ap', desc: '모든 AP26 같은 확률' },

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
  Packs.LIST.splice(Packs.LIST.findIndex(x => x.id === 'adm-icon') + 1, 0, AP26.PACK);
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
    cands(pk) { return pk.apOnly ? this.pool().ap : P.cands.call(this, pk); },
    play(pk, cards, done) {
      const best = pk.scout ? cards.reduce((a, c) => (c.ovr > a.ovr ? c : a), cards[0]) : cards[0], on = !!(best && best.ap);
      AP26._play = on; if (on) this.preImg(AP26.BG);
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
    if (S && AP26.OPEN) { delete S.soon; S.cards = () => Packs.pool().ap; S.key = c => 'AP26:' + c.id; }
  }
}
