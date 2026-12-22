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
  // 카드 뒷면 문구 (나중에 적기). 비어 있으면 '문구 준비 중'
  BACK: { desc: '', fx: ['결승전에서 OVR +3'] },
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
    ov.querySelectorAll('.ip-icon').forEach(x => { x.textContent = 'AP 26'; });
    const d = ov.querySelector('.ip-desc'), s = ov.querySelector('.ip-sfx'), b = ov.querySelector('.ip-bio');
    if (d) { d.textContent = this.BACK.desc || '문구 준비 중'; d.classList.toggle('ap-todo', !this.BACK.desc); }
    if (b) b.textContent = `${G.nationName(c.nation)} · ${c.league} · OVR ${c.ovr} · ${c.ap === 4 ? 'NOMINATED' : `${c.role} ${c.ap}위`}`;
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
